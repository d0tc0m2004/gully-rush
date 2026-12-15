// Traffic simulation. Owner: Opus. Renderer-free, deterministic, fixed step.
//
//   const sim = createSim({ scenario, seed })
//   sim.snapshot()          -> frame 0 (initial traffic, before any step)
//   sim.step(player)        -> next frame; player = { x, z, heading, speed, width, length }
//
// Determinism: same scenario + seed + sequence of player states => identical snapshots.
import { DT, VEHICLES } from '../shared/vehicles.js'
import { mulberry32 } from './rng.js'
import { overlaps, clearance } from './geometry.js'

const IDM = { s0: 2.0, T: 1.1, a: 1.6, b: 2.8, maxBrake: 7 }
const MAX_WHEEL = 0.45     // rad
const WHEEL_RATE = 1.2     // rad/s; the lag here is what makes the wheel "tell" visible
const HEADING_TAU = 0.35   // s
const SIDE_GAP = 0.15      // m drivers leave to vehicles beside them (not to the player)
const NEAR_MISS = 0.3      // m
const GAP_MAX = 2.0        // m; wider than this is open road, not a gap
const CLEARANCE_RANGE = 20 // m; per-vehicle clearance reported inside this distance

export const DEFAULT_DRIVER = Object.freeze({
  triggerDist: 30,      // m to a slow vehicle ahead before deciding to go round it
  tellTime: 0.6,        // s of small drift + wheel turn before committing
  latSpeed: 0.9,        // m/s sideways when committed
  margin: 0.4,          // m kept from the vehicle being passed
  indicatorChance: 0.15,
  hornChance: 0.5,
  returnGap: 4,         // m past the obstacle before drifting back
  weave: 0,             // m; two-wheelers wander side to side around their line
  weavePeriod: 4,       // s
  weavePhase: 0         // rad
})

// behavior "amble" (cows): stands until the rider is within `trigger` m behind it and no traffic is
// close, then turns its body toward `turnTo` (the tell), walks `walkTime` s at `walkSpeed`, stands.
// It pauses mid-walk if traffic comes within 1 m.
export const DEFAULT_AMBLE = Object.freeze({
  trigger: 40, turnTo: -1.4, turnRate: 0.8, walkSpeed: 0.7, walkTime: 3
})

// behavior "pullout": stopped at the kerb until the rider is within `trigger` m behind it,
// then shows its tells (front wheels turned out, indicator, sometimes a horn) for `tellTime` s,
// then pulls away toward `mergeX` and becomes an ordinary driver at `cruise` m/s.
export const DEFAULT_PULLOUT = Object.freeze({
  trigger: 45, tellTime: 1.4, mergeX: 3.4, indicatorChance: 0.8, wheelOut: 0.3
})

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
// axis-aligned width/length of a possibly rotated box (a cow standing across the road is wide)
const ew = o => o.width * Math.abs(Math.cos(o.heading)) + o.length * Math.abs(Math.sin(o.heading))
const el = o => o.length * Math.abs(Math.cos(o.heading)) + o.width * Math.abs(Math.sin(o.heading))

function sample(v, rng) {
  if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'number' && typeof v[1] === 'number') {
    return v[0] + rng() * (v[1] - v[0])
  }
  if (Array.isArray(v)) return v.map(x => sample(x, rng))
  if (v && typeof v === 'object') {
    const o = {}
    for (const k of Object.keys(v)) o[k] = sample(v[k], rng)
    return o
  }
  return v
}

export function createSim({ scenario, seed = 1 }) {
  const rng = mulberry32(seed)
  const roadWidth = scenario.roadWidth
  const vehicles = scenario.vehicles.map(spec => {
    const s = sample(spec, rng)
    const dim = VEHICLES[s.type]
    if (!dim) throw new Error(`unknown vehicle type "${s.type}"`)
    const speed = s.speed ?? 0
    return {
      id: s.id, type: s.type, length: dim.length, width: dim.width,
      x: s.x, z: s.z, heading: s.heading ?? 0, speed, wheelAngle: 0, lateralVel: 0,
      behavior: s.behavior ?? 'driver',
      driver: { ...DEFAULT_DRIVER, cruise: s.cruise ?? speed, ...(s.driver || {}) },
      pull: s.behavior === 'pullout' ? { ...DEFAULT_PULLOUT, ...(s.pullout || {}) } : null,
      amble: s.behavior === 'amble' ? { ...DEFAULT_AMBLE, ...(s.amble || {}) } : null,
      lean: 0,
      homeX: s.x, mode: s.behavior === 'pullout' || s.behavior === 'amble' ? 'waiting' : 'cruise', modeT: 0, targetX: s.x, passX: s.x, avoidId: null,
      brake: false, indicator: null, horn: false, hornT: 0, hornCool: 0, clearance: null
    }
  })
  const byId = new Map(vehicles.map(v => [v.id, v]))
  const sampled = Object.fromEntries(vehicles.map(v => [v.id, { x: v.x, z: v.z, speed: v.speed, ...v.driver }]))

  let frame = 0
  let events = []
  const contact = new Set()          // ids currently overlapping the player
  const lastMode = new Map()         // id -> behavior:mode last frame, for tell/act events
  const recentTell = new Map()       // id -> latest tell event, attached to a collision with that vehicle
  const nearEp = new Map()           // id -> { min, hit }
  let gapEp = null                   // { min, ids, speed, hit }

  // ---------- driver helpers ----------
  const alongside = (a, b, extra = 0) => Math.abs(a.z - b.z) < (el(a) + el(b)) / 2 + extra

  function leadOf(v, others, x = v.x) {
    let best = null, bestGap = Infinity
    for (const o of others) {
      if (o === v) continue
      const dz = o.z - v.z
      if (dz <= 0) continue
      const gap = dz - (el(o) + v.length) / 2
      // a stopped vehicle v is already beside isn't "ahead" unless it is really in v's path:
      // lateralLimits lets drivers squeeze to SIDE_GAP, and the wider margin wedged them there for good
      const margin = gap < 0 && o.speed < 0.5 ? SIDE_GAP / 2 : 0.2
      if (Math.abs(o.x - x) >= (ew(o) + v.width) / 2 + margin) continue
      if (gap < bestGap) { bestGap = gap; best = o }
    }
    return best ? { o: best, gap: bestGap } : null
  }

  // How far left/right v may sit without touching traffic beside it.
  // The player is deliberately ignored: drivers here squeeze bikes.
  function lateralLimits(v) {
    let lo = v.width / 2 + 0.1, hi = roadWidth - v.width / 2 - 0.1
    for (const o of vehicles) {
      // only what is beside v or just ahead of it; traffic behind is its own driver's problem
      if (o === v || !alongside(v, o, 3)) continue
      if (o.z < v.z && !alongside(v, o, 0.3)) continue
      if (o.x > v.x) hi = Math.min(hi, o.x - ew(o) / 2 - SIDE_GAP - v.width / 2)
      else lo = Math.max(lo, o.x + ew(o) / 2 + SIDE_GAP + v.width / 2)
    }
    return [lo, hi]
  }

  function stepDriver(v, player) {
    const d = v.driver
    const traffic = vehicles
    const all = [...vehicles, player]
    const [lo, hi] = lateralLimits(v)
    const boxed = lo > hi           // no legal lateral position: hold the line and slow down
    let vlat = 0

    if (v.mode === 'cruise') {
      const lead = leadOf(v, traffic)
      if (lead && lead.o.speed < 0.5 * d.cruise && lead.gap < d.triggerDist) {
        // go round on the right if there's room, otherwise squeeze by on the left
        const ob = lead.o
        const ow = ew(ob) / 2
        const rightX = ob.x + ow + d.margin + v.width / 2
        const leftX = ob.x - ow - d.margin - v.width / 2
        const rightFits = lo <= hi && Math.min(rightX, hi) >= ob.x + ow + v.width / 2 + 0.1
        const leftFits = lo <= hi && Math.max(leftX, lo) <= ob.x - ow - v.width / 2 - 0.1
        const side = rightFits ? 'R' : leftFits ? 'L' : null
        const passX = side === 'R' ? rightX : leftX
        if (side && Math.abs(passX - v.x) > 0.1) {
          v.mode = 'tell'; v.modeT = 0; v.avoidId = ob.id; v.passX = passX
          v.indicator = rng() < d.indicatorChance ? side : null
        }
      }
      // drift back toward home line only when that line is clear ahead
      let target = v.homeX + d.weave * Math.sin((2 * Math.PI * frame * DT) / d.weavePeriod + d.weavePhase)
      if (Math.abs(target - v.x) > 0.05) {
        const ahead = leadOf(v, traffic, target)
        if (ahead && ahead.gap < 15 && ahead.o.speed < v.speed) target = v.x
      }
      v.targetX = clamp(target, lo, hi)
      vlat = clamp(0.8 * (v.targetX - v.x), -0.5, 0.5)
    }

    if (v.mode === 'tell') {
      v.modeT += DT
      v.targetX = clamp(v.passX, lo, hi)
      vlat = Math.sign(v.targetX - v.x) * 0.18
      if (v.modeT >= d.tellTime) { v.mode = 'commit'; v.modeT = 0 }
    } else if (v.mode === 'commit') {
      v.modeT += DT
      v.targetX = clamp(v.passX, lo, hi)
      vlat = clamp(1.6 * (v.targetX - v.x), -d.latSpeed, d.latSpeed)
      const ob = byId.get(v.avoidId)
      // give up the pass once what it was going round has driven off: otherwise it keeps aiming for
      // the pass line for ever, even into a parked car (seen in slow rides)
      const gone = ob && ob.speed > 0.6 * d.cruise && ob.z - v.z - (ob.length + v.length) / 2 > d.triggerDist
      if (!ob || gone || v.z - v.length / 2 > ob.z + ob.length / 2 + d.returnGap) {
        v.mode = 'cruise'; v.indicator = null; v.avoidId = null
      }
    }

    if (boxed) { vlat = 0; v.targetX = v.x }

    // ---- lateral: desired sideways speed -> heading -> rate-limited wheel ----
    const wb = v.length * 0.6
    const hd = Math.asin(clamp(vlat / Math.max(v.speed, 1), -0.35, 0.35))
    const rateDes = (hd - v.heading) / HEADING_TAU
    // below walking pace the wheels stay where they are (a bus pulling away keeps its lock)
    const wt = v.speed > 0.5 ? clamp(Math.atan(rateDes * wb / v.speed), -MAX_WHEEL, MAX_WHEEL) : v.wheelAngle
    v.wheelAngle += clamp(wt - v.wheelAngle, -WHEEL_RATE * DT, WHEEL_RATE * DT)

    // ---- longitudinal: IDM against whatever is in front, bike included ----
    // Drivers here don't brake early for something they mean to go round:
    // a stopped obstacle only counts once it is close, or while it is still in the way at short range.
    const others = all.filter(o => {
      if (o.speed > 0.5 || o === v) return true
      const gap = o.z - v.z - (o.length + v.length) / 2
      if (o.id === v.avoidId) return gap < 6
      return gap < Math.max(d.triggerDist, v.speed * 2.5)
    })
    const lead = leadOf(v, others)
    let acc = IDM.a * (1 - (v.speed / Math.max(d.cruise, 0.1)) ** 4)
    if (lead) {
      const dv = v.speed - lead.o.speed
      const s0 = lead.o.id === 'player' ? 1.0 : IDM.s0
      const sStar = s0 + v.speed * IDM.T + (v.speed * dv) / (2 * Math.sqrt(IDM.a * IDM.b))
      acc -= IDM.a * (Math.max(sStar, 0) / Math.max(lead.gap, 0.1)) ** 2
    }
    acc = clamp(acc, -IDM.maxBrake, IDM.a)
    const v0 = v.speed
    v.speed = Math.max(0, v.speed + acc * DT)
    v.brake = acc < -1.0

    // ---- integrate (midpoint) ----
    const before = { x: v.x, z: v.z, heading: v.heading }
    const h0 = v.heading
    v.heading += (((v0 + v.speed) / 2) / wb) * Math.tan(v.wheelAngle) * DT
    const vm = (v0 + v.speed) / 2, hm = (h0 + v.heading) / 2
    v.x += Math.sin(hm) * vm * DT
    v.z += Math.cos(hm) * vm * DT
    const xl = v.width / 2 + 0.05, xh = roadWidth - v.width / 2 - 0.05
    if (v.x < xl || v.x > xh) { v.x = clamp(v.x, xl, xh); v.heading *= 0.5 }
    if (blockedByTraffic(v)) {           // traffic never drives into traffic
      // A nose angled into a stopped vehicle would block every frame for ever: straighten up and
      // creep forward along the road instead, if that is clear; otherwise stop short.
      Object.assign(v, before)
      const h = v.heading
      v.heading = h * 0.85
      v.z += Math.min(vm, 1.5) * DT
      if (Math.abs(h) > 0.02 && !blockedByTraffic(v)) {
        v.speed = Math.min(v.speed, 1.5); v.wheelAngle *= 0.9
      } else {
        Object.assign(v, before); v.speed = 0; v.brake = true
        if (Math.abs(h) > 0.02) {         // can't creep yet: at least swing the nose back toward straight
          v.wheelAngle *= 0.9
          // straighten in place, or back off a few cm while straightening (nose wedged on a corner)
          let freed = false
          for (const back of [0, 0.03]) {
            v.heading = h * 0.95; v.z = before.z - back
            v.x = before.x - Math.sin(h) * back
            if (!blockedByTraffic(v)) { freed = true; break }
          }
          if (!freed) Object.assign(v, before)
        }
      }
    }
    // Unwedge: held up for 3 s by a stopped vehicle that isn't the player, a driver shuffles sideways
    // toward its line at walking pace (stopped traffic only builds up when the rider dawdles far behind).
    const heldUp = v.speed < 0.05 && lead && lead.o.id !== 'player' && lead.o.speed < 0.5
    v.stuckT = heldUp ? (v.stuckT ?? 0) + DT : 0
    if (v.stuckT > 3 && lo <= hi) {
      // step out from behind the blocker: just clear of it on the side v already leans to
      const o = lead.o, need = (ew(o) + v.width) / 2 + 0.25
      const tx = clamp(v.x <= o.x ? o.x - need : o.x + need, lo, hi), step = clamp(tx - v.x, -0.4 * DT, 0.4 * DT)
      const at = { x: v.x, heading: v.heading }
      v.x += step
      if (Math.abs(step) < 1e-4 || blockedByTraffic(v)) Object.assign(v, at)
      else { v.heading *= 0.97; if (blockedByTraffic(v)) v.heading = at.heading }   // square up when there's room
    }
    v.lateralVel = Math.sin(v.heading) * v.speed
    if (v.type === 'bike') {
      const yawRate = (v.heading - h0) / DT
      v.lean += (Math.atan2(yawRate * v.speed, 9.81) - v.lean) * 0.15
    }
  }

  function blockedByTraffic(v) {
    for (const o of vehicles) if (o !== v && overlaps(v, o)) return true
    return false
  }

  function stepAmble(v, player) {
    const a = v.amble
    v.speed = 0; v.brake = false
    const crowded = r => vehicles.some(o => o !== v && clearance(v, o) < r)
    if (v.mode === 'waiting') {
      const behind = v.z - player.z
      if (behind > 0 && behind < a.trigger && !crowded(6)) { v.mode = 'turn'; v.modeT = 0 }
    } else if (v.mode === 'turn') {
      const dh = a.turnTo - v.heading
      if (!crowded(1.0)) {
        const h = v.heading
        v.heading += clamp(dh, -a.turnRate * DT, a.turnRate * DT)
        if (blockedByTraffic(v)) v.heading = h
      }
      if (Math.abs(dh) < 0.02) { v.mode = 'walk'; v.modeT = 0 }
    } else if (v.mode === 'walk') {
      if (!crowded(1.0)) {
        const { x, z } = v
        v.modeT += DT
        v.speed = a.walkSpeed
        v.x = clamp(v.x + Math.sin(v.heading) * v.speed * DT, 0.5, roadWidth - 0.5)
        v.z += Math.cos(v.heading) * v.speed * DT
        if (blockedByTraffic(v)) { v.x = x; v.z = z; v.speed = 0 }
      }
      if (v.modeT >= a.walkTime) v.mode = 'stand'
    }
    v.lateralVel = Math.sin(v.heading) * v.speed
  }

  function stepPullout(v, player) {
    const p = v.pull
    v.speed = 0; v.lateralVel = 0; v.brake = v.mode === 'waiting'
    if (v.mode === 'waiting') {
      const behind = v.z - player.z
      if (behind > 0 && behind < p.trigger) {
        v.mode = 'tell'; v.modeT = 0
        v.indicator = rng() < p.indicatorChance ? 'R' : null
        // no indicator => always a horn, so every pull-out has a cue besides the wheels
        if (!v.indicator || rng() < v.driver.hornChance) v.hornT = 0.9
      }
      return
    }
    // tell: wheels swing out while still stationary
    v.modeT += DT
    v.wheelAngle += clamp(p.wheelOut - v.wheelAngle, -WHEEL_RATE * DT, WHEEL_RATE * DT)
    if (v.modeT >= p.tellTime) {
      v.behavior = 'driver'; v.mode = 'cruise'; v.modeT = 0
      v.homeX = p.mergeX
    }
  }

  function updateHorns(player) {
    const all = [...vehicles, player]
    for (const v of vehicles) {
      if (v.behavior !== 'driver') {   // parked / pull-out: horn timer only
        if (v.hornT > 0) v.hornT -= DT
        v.horn = v.hornT > 0
        continue
      }
      if (v.hornT > 0) v.hornT -= DT
      if (v.hornCool > 0) v.hornCool -= DT
      if (v.hornCool <= 0) {
        for (const o of all) {
          if (o === v || !alongside(v, o)) continue
          const toward = Math.sign(v.x - o.x) * (o.lateralVel ?? Math.sin(o.heading) * o.speed)
          const cutIn = o.z > v.z && o.z - v.z < v.length / 2 + o.length / 2 + 4
          if (clearance(v, o) < 0.45 && (toward > 0.1 || cutIn)) {
            v.hornCool = 2.5
            if (rng() < v.driver.hornChance) v.hornT = 0.6
            break
          }
        }
      }
      v.horn = v.hornT > 0
    }
  }

  // Tells and acts, derived from behaviour mode changes (no randomness, so replays are unaffected).
  // tell: a vehicle starts signalling what it is about to do; act: it starts doing it.
  function tellEvents(out) {
    for (const v of vehicles) {
      const now = v.behavior + ':' + v.mode, was = lastMode.get(v.id)
      lastMode.set(v.id, now)
      if (was === undefined || was === now) continue
      let ev = null
      if (now === 'driver:tell') {
        const cues = ['wheel', 'drift']; if (v.indicator) cues.unshift('indicator')
        ev = { type: 'tell', id: v.id, kind: 'swerve', side: v.passX > v.x ? 'R' : 'L', around: v.avoidId, cues }
      } else if (now === 'driver:commit') ev = { type: 'act', id: v.id, kind: 'swerve' }
      else if (now === 'pullout:tell') {
        const cues = ['wheel']; if (v.indicator) cues.unshift('indicator'); if (v.hornT > 0) cues.push('horn')
        ev = { type: 'tell', id: v.id, kind: 'pullOut', side: 'R', cues }
      } else if (was === 'pullout:tell' && v.behavior === 'driver') ev = { type: 'act', id: v.id, kind: 'pullOut' }
      else if (now === 'amble:turn') ev = { type: 'tell', id: v.id, kind: 'cross', side: Math.sin(v.amble.turnTo) > 0 ? 'R' : 'L', cues: ['head'] }
      else if (now === 'amble:walk') ev = { type: 'act', id: v.id, kind: 'cross' }
      if (!ev) continue
      if (ev.type === 'tell') recentTell.set(v.id, { ...ev, frame })
      out.push(ev)
    }
  }

  function detectEvents(player) {
    const out = []
    tellEvents(out)
    // collisions (edge-triggered) and near misses (reported when the pass ends)
    for (const v of vehicles) {
      const near = Math.hypot(v.x - player.x, v.z - player.z) < CLEARANCE_RANGE
      const c = near ? clearance(v, player) : Infinity
      v.clearance = near ? c : null
      const hit = near && overlaps(v, player)
      if (hit && !contact.has(v.id)) { contact.add(v.id); const t = recentTell.get(v.id)
        // where the player touched it, and how fast they were closing along the road
        const dx = player.x - v.x, dz = player.z - v.z
        const where = Math.abs(dz) - el(v) / 2 > Math.abs(dx) - ew(v) / 2 ? (dz < 0 ? 'rear' : 'front') : (dx < 0 ? 'left' : 'right')
        const closing = +((player.speed ?? 0) * Math.cos(player.heading ?? 0) - v.speed * Math.cos(v.heading)).toFixed(2)
        const ev = { type: 'collision', id: v.id, where, closing }
        if (t && frame - t.frame < 10 / DT) ev.tell = { kind: t.kind, cues: t.cues, side: t.side, secondsBefore: +((frame - t.frame) * DT).toFixed(2) }
        out.push(ev) }
      if (!hit) contact.delete(v.id)

      const ep = nearEp.get(v.id)
      if (alongside(v, player, 1.0)) {
        if (ep) { ep.min = Math.min(ep.min, c); ep.hit ||= hit }
        else nearEp.set(v.id, { min: c, hit })
      } else if (ep) {
        nearEp.delete(v.id)
        // only a pass that ends with the bike ahead counts; dropping back doesn't
        const passed = player.z > v.z
        if (passed && !ep.hit && ep.min < NEAR_MISS) out.push({ type: 'nearMiss', id: v.id, clearance: ep.min })
      }
    }

    // threading a gap: bike alongside one vehicle on its left and one on its right
    let L = null, R = null, cl = Infinity, cr = Infinity
    for (const v of vehicles) {
      if (!alongside(v, player) || v.clearance == null) continue
      if (v.x < player.x) { if (v.clearance < cl) { cl = v.clearance; L = v } }
      else if (v.clearance < cr) { cr = v.clearance; R = v }
    }
    // The episode stays open until the bike has cleared every vehicle that formed the gap
    // forwards (success), dropped behind any of them, or left the gap sideways (no score).
    const hitNow = contact.size > 0
    const front = player.z + player.length / 2, rear = player.z - player.length / 2
    if (L && R) {
      const w = (R.x - ew(R) / 2) - (L.x + ew(L) / 2)   // lateral room the bike rides through
      if (!gapEp) gapEp = { min: w, ids: [L.id, R.id], members: new Set([L.id, R.id]), speed: player.speed, hit: hitNow }
      else {
        if (w < gapEp.min) { gapEp.min = w; gapEp.ids = [L.id, R.id] }
        gapEp.members.add(L.id); gapEp.members.add(R.id)
        gapEp.hit ||= hitNow
      }
    } else if (gapEp) {
      gapEp.hit ||= hitNow
      const ms = [...gapEp.members].map(id => byId.get(id))
      const [l, r] = gapEp.ids.map(id => byId.get(id))
      const passedAll = ms.every(v => rear > v.z + v.length / 2)
      const fellBehind = ms.some(v => front < v.z - v.length / 2)
      const leftSideways = player.x < l.x || player.x > r.x
      if (passedAll) {
        if (!gapEp.hit && gapEp.min < GAP_MAX) {
          out.push({ type: 'gapThread', ids: gapEp.ids, gapWidth: gapEp.min, speed: gapEp.speed })
        }
        gapEp = null
      } else if (fellBehind || leftSideways || gapEp.hit) {
        gapEp = null
      }
    }
    return out
  }

  function snapshot() {
    return {
      frame, t: frame * DT,
      vehicles: vehicles.map(v => ({
        id: v.id, type: v.type, length: v.length, width: v.width,
        x: v.x, z: v.z, heading: v.heading, speed: v.speed,
        wheelAngle: v.wheelAngle, lateralVel: v.lateralVel,
        brake: v.brake, indicator: v.indicator, horn: v.horn, lean: v.lean,
        clearance: v.clearance
      })),
      events
    }
  }

  function step(p) {
    const player = {
      id: 'player', type: 'bike', x: p.x, z: p.z, heading: p.heading ?? 0, speed: p.speed ?? 0,
      width: p.width ?? VEHICLES.bike.width, length: p.length ?? VEHICLES.bike.length
    }
    player.lateralVel = Math.sin(player.heading) * player.speed
    frame++
    for (const v of vehicles) {
      if (v.behavior === 'driver') stepDriver(v, player)
      else if (v.behavior === 'pullout') stepPullout(v, player)
      else if (v.behavior === 'amble') stepAmble(v, player)
      else { v.speed = 0; v.brake = false; v.lateralVel = 0 }
    }
    updateHorns(player)
    events = detectEvents(player)
    return snapshot()
  }

  return { step, snapshot, params: sampled, seed }
}
