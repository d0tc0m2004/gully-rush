// Riding with friends. Every player has a road code. Whoever's code is entered
// becomes the host: their game runs the traffic for everyone and streams it out.
// Guests ride their own bike locally (so steering feels instant) and draw the
// host's traffic, smoothed a moment behind real time.
import { hostRoad, joinRoad, newCode, cleanCode } from './net.js'
import { createRun, placeNear } from './highway-ride.js'
import { overlaps } from './sim/geometry.js'
import { VEHICLES, DT } from './shared/vehicles.js'

const TYPES = ['car', 'truck', 'bike', 'bus', 'auto']
const now = () => performance.now() / 1000
const r2 = x => Math.round(x * 100) / 100
const r3 = x => Math.round(x * 1000) / 1000
const lerpAngle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
export const COLOURS = ['#2f7bff', '#29b45a', '#f2b51c', '#9b4dff']

// Samples stamped in the sender's clock, replayed a fixed delay behind it.
// The offset between clocks is the smallest seen (the least-delayed packet).
class Track {
  constructor() { this.samples = []; this.base = Infinity }
  push(time, data) {
    const local = now()
    this.base = Math.min(this.base + 1e-4, local - time)
    const s = this.samples
    if (s.length && time <= s[s.length - 1].time) return
    s.push({ time, ...data })
    if (s.length > 40) s.shift()
  }
  get latest() { return this.samples[this.samples.length - 1] }
  // State at local time minus delay; moves on along the heading when the stream stalls.
  at(delay) {
    const s = this.samples
    if (!s.length) return null
    const target = now() - this.base - delay
    let i = s.length - 1
    while (i > 0 && s[i - 1].time > target) i--
    const a = s[Math.max(0, i - 1)], b = s[i]
    if (target >= b.time || a === b) {
      const dt = Math.min(.35, Math.max(0, target - b.time))
      return { ...b, x: b.x + Math.sin(b.h) * b.v * dt, z: b.z + Math.cos(b.h) * b.v * dt, s: (b.s ?? 0) + b.v * dt }
    }
    const t = Math.max(0, Math.min(1, (target - a.time) / (b.time - a.time)))
    const out = { ...b }
    for (const k of ['x', 'z', 'v', 'l', 'tu', 'w', 's']) if (typeof a[k] === 'number') out[k] = a[k] + (b[k] - a[k]) * t
    out.h = lerpAngle(a.h, b.h, t)
    return out
  }
}

// Bike state as sent over the wire.
function pack(b, live, extra) {
  return { x: r2(b.x), z: r2(b.z), h: r3(b.heading), v: r2(b.speed), l: r3(b.lean), tu: r3(b.turn), w: r3(b.wheelAngle), b: !!b.brake, s: r2(b.s), live, ...extra }
}

// A guest's stand-in for the traffic: the host's vehicles, smoothed.
function remoteFlow(send) {
  const all = [], byId = new Map(), snaps = [], queued = []
  let base = Infinity, delay = .12
  function receive(time, list) {
    base = Math.min(base + 1e-4, now() - time)
    if (snaps.length && time <= snaps[snaps.length - 1].time) return
    const map = new Map()
    for (const a of list) map.set(a[0], a)
    snaps.push({ time, map })
    if (snaps.length > 30) snaps.shift()
  }
  function pull() {
    if (!snaps.length) return
    const target = now() - base - delay
    let i = snaps.length - 1
    while (i > 0 && snaps[i - 1].time > target) i--
    const B = snaps[i], A = snaps[Math.max(0, i - 1)]
    const t = A === B ? 1 : Math.max(0, Math.min(1.3, (target - A.time) / (B.time - A.time)))
    for (const [id, b] of B.map) {
      const a = A.map.get(id) ?? b
      let v = byId.get(id)
      const type = TYPES[b[1]], dim = VEHICLES[type]
      if (!v) {
        v = { id, type, length: dim.length, width: dim.width, x: a[2], z: a[3], heading: a[4] }
        byId.set(id, v); all.push(v)
      }
      v.prevX = v.x; v.prevZ = v.z; v.prevHeading = v.heading
      v.x = a[2] + (b[2] - a[2]) * t; v.z = a[3] + (b[3] - a[3]) * t
      v.heading = lerpAngle(a[4], b[4], t)
      v.speed = b[5]; v.lean = b[6]; v.wheelAngle = b[7]
      const f = b[8]
      v.brake = !!(f & 1); v.indicator = f & 2 ? 'L' : f & 4 ? 'R' : null; v.horn = !!(f & 8); v.flash = !!(f & 16)
      v.dir = f & 32 ? -1 : 1
      v.s = a[9] + (b[9] - a[9]) * t; v.d = a[10] + (b[10] - a[10]) * t
    }
    for (let k = all.length - 1; k >= 0; k--) {
      if (!B.map.has(all[k].id)) { byId.delete(all[k].id); all.splice(k, 1) }
    }
  }
  return {
    all, stats: {}, remote: true,
    receive, pull,
    set delay(d) { delay = d },
    queue(e) {
      const v = byId.get(e.id)
      if (!v) return
      if (e.t === 'p') queued.push({ type: 'pass', v, clearance: e.c, speed: e.v })
      else queued.push({ type: 'horn', v, long: e.long, length: e.len })
    },
    step() { pull(); return queued.splice(0) },
    honk() { send({ t: 'honk' }); return 0 },
    nearby(b, range = 150) { return all.filter(v => Math.abs(v.x - b.x) < range && Math.abs(v.z - b.z) < range) },
    contact(player, length = 2, width = .8) {
      const box = { x: player.x, z: player.z, heading: player.heading, length, width }
      for (const v of all) if (Math.abs(v.s - player.s) < 16 && overlaps(box, v)) return v
      return null
    }
  }
}

// hooks: run() current run; replace(run) swap in a new run; ended(message);
// changed() roster or connection changed.
export function multiplayer(hooks) {
  const store = 'gully-rush:road-code', nameStore = 'gully-rush:name'
  let code = null, name = 'Rider'
  // The code lives with the tab (kept across a reload), so two tabs never share one
  try { code = sessionStorage.getItem(store); name = localStorage.getItem(nameStore) || name } catch {}
  if (!code || code.length !== 5) { code = newCode(); try { sessionStorage.setItem(store, code) } catch {} }

  let role = 'solo', listening = null, joining = null, host = null
  let me = null, colour = 0, tick = 0, status = ''
  const guests = new Map()        // host: id -> { peer, name, c, track, honks }
  const riders = new Map()        // guest: id -> { name, c, track }
  const hornsOut = []
  let flowProxy = null

  function listen() {
    if (listening || role === 'guest') return
    listening = hostRoad(code, {
      join(peer) {
        const used = new Set([...guests.values()].map(g => g.c))
        const c = [1, 2, 3].find(i => !used.has(i)) ?? 1
        guests.set(peer.id, { peer, name: peer.name, c, track: new Track() })
        role = 'host'
        const run = hooks.run(), b = run.bike
        status = peer.name + ' joined your road'
        hooks.changed()
        return { t: 'w', seed: run.seed, you: peer.id, c, name, host: { s: b.s, v: b.speed, live: hooks.live() } }
      },
      data(peer, msg) {
        const g = guests.get(peer.id)
        if (!g) return
        if (msg.t === 'r') g.track.push(msg.time, msg)
        else if (msg.t === 'honk') hooks.run().flow.honk?.(peer.id)
        else if (msg.t === 'bye') peer.close('left')
      },
      leave(peer, reason) {
        const g = guests.get(peer.id)
        guests.delete(peer.id)
        if (!guests.size) role = 'solo'
        status = (g?.name || 'A friend') + (reason === 'timeout' ? ' lost connection' : ' left your road')
        hooks.changed()
      }
    })
    listening.ready.then(() => { if (!status) status = ''; hooks.changed() },
      () => { status = 'Offline: friends cannot join right now'; hooks.changed() })
  }

  async function join(raw, who) {
    const target = cleanCode(raw)
    if (target.length !== 5) throw new Error('Road codes have 5 letters and numbers.')
    if (target === code) throw new Error('That is your own road code.')
    if (who) { name = String(who).slice(0, 14); try { localStorage.setItem(nameStore, name) } catch {} }
    stopHosting()
    joining = joinRoad(target, name, {
      data(msg) { guestData(msg) },
      close(reason) { end(reason === 'timeout' ? 'Lost connection to your friend.' : 'Your friend left the road.') }
    })
    status = 'Looking for ' + target + '…'
    hooks.changed()
    try {
      host = await joining.result
    } catch (err) {
      joining = null; status = ''; listen(); hooks.changed()
      throw err
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { leave(); reject(new Error('Your friend did not answer.')) }, 9000)
      welcomed = w => { clearTimeout(timer); resolve(w) }
    })
  }
  let welcomed = null

  function guestData(msg) {
    if (msg.t === 'w') {
      role = 'guest'; me = msg.you; colour = msg.c
      riders.clear()
      riders.set('host', { name: msg.name, c: 0, track: new Track() })
      flowProxy = remoteFlow(m => host?.send(m))
      const run = createRun(msg.seed, undefined, flowProxy)
      hooks.replace(run)
      status = 'Riding on ' + msg.name + "'s road"
      hooks.changed()
      welcomed?.(msg); welcomed = null
    } else if (msg.t === 's' && flowProxy) {
      flowProxy.delay = host?.direct ? .12 : .32
      flowProxy.receive(msg.time, msg.v)
      const seen = new Set()
      for (const r of msg.r) {
        if (r.id === me) continue
        seen.add(r.id)
        let f = riders.get(r.id)
        if (!f) { f = { name: r.name, c: r.c, track: new Track() }; riders.set(r.id, f); hooks.changed() }
        f.name = r.name; f.c = r.c
        f.track.push(msg.time, r)
      }
      for (const id of riders.keys()) if (!seen.has(id)) { riders.delete(id); hooks.changed() }
      for (const e of msg.e ?? []) flowProxy.queue(e)
    } else if (msg.t === 'p' && flowProxy) flowProxy.queue(msg)
    else if (msg.t === 'bye') end('Your friend left the road.')
  }

  function stopHosting() {
    listening?.close(); listening = null
    guests.clear()
  }

  function end(message) {
    if (role !== 'guest' && !joining) return
    joining?.leave(); joining = null; host = null
    role = 'solo'; riders.clear(); flowProxy = null; me = null
    status = message
    hooks.replace(createRun())
    hooks.ended(message)
    listen()
    hooks.changed()
  }
  function leave() {
    if (role === 'guest' || joining) end('You left your friend\'s road.')
    else {
      for (const g of guests.values()) g.peer.send({ t: 'bye' })
      stopHosting(); role = 'solo'; listen()
      status = 'Session ended. Friends can rejoin with your code.'
      hooks.changed()
    }
  }

  // Host: friends' bikes as the traffic should see them (latest, extrapolated).
  function others() {
    const out = []
    for (const [id, g] of guests) {
      const r = g.track.at(0)
      if (!r || !r.live || now() - g.track.base - r.time > 2.5) continue
      out.push({ id, x: r.x, z: r.z, heading: r.h, speed: r.v, s: r.s })
    }
    return out
  }

  // Called once per physics tick, after the local run has stepped.
  function afterTick(live) {
    tick++
    const run = hooks.run(), b = run.bike
    if (role === 'host') {
      for (const e of run.forward.splice(0)) {
        if (e.type === 'pass') guests.get(e.rider)?.peer.send({ t: 'p', id: e.v.id, c: r2(e.clearance), v: r2(e.speed) })
        else if (e.type === 'horn') hornsOut.push({ t: 'h', id: e.v.id, long: e.long, len: e.length })
      }
      if (hornsOut.length > 20) hornsOut.splice(0, hornsOut.length - 20)
      const direct = [...guests.values()].every(g => g.peer.direct)
      if (tick % (direct ? 3 : 8)) return
      const list = [{ id: 'host', name, c: 0, ...pack(b, live) }]
      for (const [id, g] of guests) {
        const r = g.track.latest
        if (r) list.push({ id, name: g.name, c: g.c, x: r.x, z: r.z, h: r.h, v: r.v, l: r.l, tu: r.tu, w: r.w, b: r.b, s: r.s, live: r.live })
      }
      const time = r3(run.t), horns = hornsOut.splice(0)
      for (const [id, g] of guests) {
        const at = g.track.latest?.s ?? b.s
        const v = run.flow.all.filter(o => Math.abs(o.s - at) < 280).map(o => [o.id, TYPES.indexOf(o.type), r2(o.x), r2(o.z), r3(o.heading),
          r2(o.speed), r3(o.lean || 0), r3(o.wheelAngle || 0),
          (o.brake ? 1 : 0) | (o.indicator === 'L' ? 2 : o.indicator === 'R' ? 4 : 0) | (o.horn ? 8 : 0) | (o.flash ? 16 : 0) | (o.dir < 0 ? 32 : 0),
          r2(o.s), r2(o.d)])
        g.peer.fast({ t: 's', time, r: list, v, e: horns.filter(h => Math.abs((run.flow.all.find(o => o.id === h.id)?.s ?? at) - at) < 150) })
      }
    } else if (role === 'guest' && host) {
      run.forward.length = 0
      if (tick % (host.direct ? 3 : 8)) return
      host.fast({ t: 'r', time: r3(now()), ...pack(b, live) })
    }
  }

  // Keep a friend's world moving while this rider is not riding.
  function idleTick() {
    const run = hooks.run()
    if (role === 'host') run.idle(others())
    else if (role === 'guest') flowProxy?.pull()
    afterTick(false)
  }

  // Back on the road beside a friend who is still riding. False if none is.
  function respawn() {
    const run = hooks.run()
    let best = null
    if (role === 'host') {
      for (const g of guests.values()) { const r = g.track.at(0); if (r?.live) best = r }
    } else if (role === 'guest') {
      for (const f of riders.values()) { const r = f.track.at(.15); if (r && (r.live || !best)) best = r }
    }
    if (!best) return false
    return placeNear(run, best.s, best.v)
  }

  // Friends' bikes to draw this frame.
  function bikes() {
    const out = []
    const list = role === 'host' ? [...guests.values()].map(g => ({ g, r: g.track.at(g.peer.direct ? .12 : .32) }))
      : [...riders.values()].map(g => ({ g, r: g.track.at(host?.direct ? .12 : .32) }))
    for (const { g, r } of list) {
      if (!r) continue
      out.push({ id: 'friend' + g.c, type: 'friend', name: g.name, c: g.c, live: r.live, s: r.s,
        x: r.x, z: r.z, heading: r.h, speed: r.live ? r.v : 0, lean: r.l, turn: r.tu, wheelAngle: r.w, brake: r.b, length: 2, width: .8 })
    }
    return out
  }

  listen()
  const debug = () => ({ role, code, direct: role === 'guest' ? host?.direct : [...guests.values()].map(g => g.peer.direct), riders: riders.size, guests: guests.size, vehicles: flowProxy?.all.length })
  if (new URLSearchParams(location.search).has('mpdebug')) window.gullyDebug = debug
  return {
    get code() { return code },
    get role() { return role },
    get name() { return name },
    get status() { return status },
    get active() { return role === 'host' ? guests.size > 0 : role === 'guest' },
    get joining() { return !!joining && role !== 'guest' },
    get colour() { return role === 'guest' ? colour : 0 },
    setName(n) { name = String(n || 'Rider').trim().slice(0, 14) || 'Rider'; try { localStorage.setItem(nameStore, name) } catch {} },
    join, leave, others, afterTick, idleTick, respawn, bikes,
    honk() { if (role === 'guest') host?.send({ t: 'honk' }) },
    friendsLive() { return bikes().some(b => b.live) },
    roster() {
      const own = { name: name + ' (you)', c: role === 'guest' ? colour : 0, me: true }
      return [own, ...bikes().map(b => ({ name: b.name, c: b.c, live: b.live, s: b.s }))]
    }
  }
}
