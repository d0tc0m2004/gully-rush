// Multiplayer transport for Gully Rush, using free public services only.
// Players find each other through public MQTT brokers (a message board keyed by
// road code). Game data then flows browser to browser over WebRTC. If a direct
// link cannot be made, the same messages travel through the brokers instead.

const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt']
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]
const ROOT = 'gullyrush/v1/'
export const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const MAX_GUESTS = 3

const enc = new TextEncoder(), dec = new TextDecoder()
const rid = (n = 10) => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => (x % 36).toString(36)).join('')
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), x => CODE_CHARS[x % CODE_CHARS.length]).join('')
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)

// ---- Minimal MQTT 3.1.1 client over WebSocket (QoS 0) ----
function str(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b] }
function remaining(n) { const o = []; do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; o.push(d) } while (n); return o }
function packet(head, body) { return new Uint8Array([head, ...remaining(body.length), ...body]) }

function mqtt(url, onPublish) {
  const ws = new WebSocket(url, ['mqtt'])
  ws.binaryType = 'arraybuffer'
  let buf = new Uint8Array(0), ping = 0, pid = 1, alive = false
  const subs = new Set()
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 7000)
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('gr' + rid(12))]))
    ws.onerror = () => { clearTimeout(timer); reject(new Error('error')) }
    ws.onclose = () => { alive = false; clearInterval(ping); clearTimeout(timer); reject(new Error('closed')) }
    ws.onmessage = e => {
      const add = new Uint8Array(e.data), next = new Uint8Array(buf.length + add.length)
      next.set(buf); next.set(add, buf.length); buf = next
      for (;;) {
        if (buf.length < 2) break
        let i = 1, mult = 1, len = 0, c
        do { if (i >= buf.length) return; c = buf[i++]; len += (c & 127) * mult; mult *= 128 } while (c & 128)
        if (buf.length < i + len) break
        const type = buf[0] & 0xf0, body = buf.subarray(i, i + len)
        if (type === 0x20) {
          clearTimeout(timer)
          if (body[1] !== 0) { reject(new Error('refused')); ws.close(); return }
          alive = true
          ping = setInterval(() => ws.readyState === 1 && ws.send(new Uint8Array([0xc0, 0])), 25000)
          for (const t of subs) subscribe(t)
          resolve()
        } else if (type === 0x30) {
          const tl = body[0] << 8 | body[1]
          try { onPublish(dec.decode(body.subarray(2, 2 + tl)), dec.decode(body.subarray(2 + tl))) } catch (err) { console.warn(err) }
        }
        buf = buf.slice(i + len)
      }
    }
  })
  ready.catch(() => {})
  function subscribe(topic) {
    pid = pid % 65000 + 1
    ws.send(packet(0x82, [pid >> 8, pid & 255, ...str(topic), 0]))
  }
  return {
    ready,
    get alive() { return alive && ws.readyState === 1 },
    sub(topic) { subs.add(topic); if (alive) subscribe(topic) },
    pub(topic, text) { if (alive && ws.readyState === 1) ws.send(packet(0x30, [...str(topic), ...enc.encode(text)])) },
    close() { alive = false; clearInterval(ping); try { ws.close() } catch {} }
  }
}

// All brokers at once: a message goes out on each, duplicates are dropped.
function bus(onMessage) {
  const seen = new Set(), order = []
  const clients = BROKERS.map(url => mqtt(url, (topic, text) => {
    const msg = JSON.parse(text)
    if (!msg.m || seen.has(msg.m)) return
    seen.add(msg.m); order.push(msg.m)
    if (order.length > 600) seen.delete(order.shift())
    onMessage(topic, msg)
  }))
  const ready = Promise.any(clients.map(c => c.ready))
  return {
    ready,
    sub(topic) { for (const c of clients) c.sub(topic) },
    pub(topic, msg) { const text = JSON.stringify({ ...msg, m: rid(8) }); for (const c of clients) c.pub(topic, text) },
    close() { for (const c of clients) c.close() }
  }
}

// Gather every candidate before sending, so one message carries the whole offer.
function gathered(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise(resolve => {
    const done = () => { if (pc.iceGatheringState === 'complete') resolve() }
    pc.addEventListener('icegatheringstatechange', done)
    setTimeout(resolve, 2500)
  })
}

// A connection to one other player. send() is reliable and ordered; fast() may
// drop or reorder, which suits position updates. direct tells whether WebRTC is up.
function makePeer(id, relay, onData, onClose) {
  const pc = new RTCPeerConnection({ iceServers: ICE })
  const ctl = pc.createDataChannel('ctl', { negotiated: true, id: 0 })
  const fastCh = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 })
  const peer = {
    id, pc, heard: performance.now(), closed: false,
    get direct() { return ctl.readyState === 'open' },
    send(msg) { if (peer.direct) ctl.send(JSON.stringify(msg)); else relay(msg) },
    fast(msg) {
      if (fastCh.readyState === 'open' && fastCh.bufferedAmount < 256e3) fastCh.send(JSON.stringify(msg))
      else if (!peer.direct) relay(msg)
    },
    receive(msg) { peer.heard = performance.now(); onData(msg) },
    close(reason) {
      if (peer.closed) return
      peer.closed = true
      try { pc.close() } catch {}
      onClose(reason)
    }
  }
  const take = e => { try { peer.receive(JSON.parse(e.data)) } catch (err) { console.warn(err) } }
  ctl.onmessage = take; fastCh.onmessage = take
  return peer
}

// Listen for friends who enter this road code.
// handlers: join(peer) -> optional reply message, or false when full; data(peer, msg); leave(peer, reason)
export function hostRoad(code, handlers) {
  const peers = new Map(), base = ROOT + code
  const b = bus((topic, msg) => {
    if (topic !== base + '/h' || !msg.f) return
    let peer = peers.get(msg.f)
    if (msg.t === 'hello' && !peer) {
      if (peers.size >= MAX_GUESTS) { b.pub(base + '/g/' + msg.f, { t: 'full' }); return }
      peer = makePeer(msg.f, data => b.pub(base + '/g/' + msg.f, { t: 'd', p: data }),
        data => handlers.data(peer, data), reason => { peers.delete(msg.f); handlers.leave(peer, reason) })
      peer.name = String(msg.name || 'Rider').slice(0, 14)
      peers.set(msg.f, peer)
      const welcome = handlers.join(peer)
      b.pub(base + '/g/' + msg.f, { t: 'hi' })
      peer.send(welcome)
      offer(peer)
    } else if (peer && msg.t === 'answer') {
      peer.pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp }).catch(() => {})
    } else if (peer && msg.t === 'd') {
      peer.receive(msg.p)
    } else if (peer && msg.t === 'bye') {
      peer.close('left')
    }
  })
  async function offer(peer) {
    try {
      await peer.pc.setLocalDescription(await peer.pc.createOffer())
      await gathered(peer.pc)
      b.pub(base + '/g/' + peer.id, { t: 'offer', sdp: peer.pc.localDescription.sdp })
    } catch (err) { console.warn('offer', err) }
  }
  b.sub(base + '/h')
  const watch = setInterval(() => {
    for (const p of peers.values()) if (performance.now() - p.heard > 7000) p.close('timeout')
  }, 1000)
  return {
    ready: b.ready, peers,
    close() {
      clearInterval(watch)
      for (const p of peers.values()) { p.send({ t: 'bye' }); p.close('closed') }
      b.close()
    }
  }
}

// Join a friend's road. handlers: data(msg), close(reason). Resolves with the
// host peer once the host replies, or rejects with a readable reason.
export function joinRoad(code, name, handlers) {
  const me = rid(10), base = ROOT + code, mine = base + '/g/' + me
  let host = null, settle
  const result = new Promise((resolve, reject) => { settle = { resolve, reject } })
  const b = bus((topic, msg) => {
    if (topic !== mine) return
    if (msg.t === 'full') { finish(); settle.reject(new Error('That road already has 4 riders.')) }
    else if (msg.t === 'hi' && !host) {
      host = makePeer('host', data => b.pub(base + '/h', { t: 'd', f: me, p: data }),
        data => handlers.data(data), reason => { finish(); handlers.close(reason) })
      clearInterval(hello)
      settle.resolve(host)
    } else if (host && msg.t === 'offer') answer(msg.sdp)
    else if (host && msg.t === 'd') host.receive(msg.p)
  })
  async function answer(sdp) {
    try {
      await host.pc.setRemoteDescription({ type: 'offer', sdp })
      await host.pc.setLocalDescription(await host.pc.createAnswer())
      await gathered(host.pc)
      b.pub(base + '/h', { t: 'answer', f: me, sdp: host.pc.localDescription.sdp })
    } catch (err) { console.warn('answer', err) }
  }
  b.sub(mine)
  let tries = 0
  const hello = setInterval(() => {
    if (++tries > 12) { finish(); settle.reject(new Error('No one is riding with that code right now.')) }
    else b.pub(base + '/h', { t: 'hello', f: me, name })
  }, 1000)
  b.ready.then(() => b.pub(base + '/h', { t: 'hello', f: me, name }),
    () => { finish(); settle.reject(new Error('Could not reach the internet to find your friend.')) })
  const watch = setInterval(() => { if (host && performance.now() - host.heard > 7000) host.close('timeout') }, 1000)
  function finish() { clearInterval(hello); clearInterval(watch); setTimeout(() => b.close(), 300) }
  return {
    result,
    leave() {
      b.pub(base + '/h', { t: 'bye', f: me })
      host?.send({ t: 'bye' })
      host?.close('left')
      finish()
    }
  }
}
