// Highway traffic (Opus). Vehicles live in the road frame of highway.js
// (s along the road, d left of the centre line) and are posed into world
// x, z, heading each step with the same fields as town-flow.js, so the
// models and lamps work unchanged.
//
// Drivers follow the car ahead with an intelligent-driver model, slow for
// bends, choose lanes by what they gain, and always show a tell before a
// move: indicator, then a wheel cue, then the move. Trucks and buses blip the
// horn as they pull out. On two-lane stretches drivers overtake through the
// oncoming lane when they judge the gap, and flash and honk when it gets
// tight. Drivers react to the rider: they honk when cut up, brake for a bike
// in their path, edge away from one riding beside them, and some move over
// when the rider honks. Many never check their mirrors for a bike.

import { VEHICLES } from './shared/vehicles.js'
import { overlaps } from './sim/geometry.js'
import { rng } from './highway.js'

const MIX = [['car', .38], ['truck', .19], ['bike', .2], ['bus', .1], ['auto', .13]]
const KMH = { car: [86, 126], truck: [50, 76], bus: [66, 94], auto: [38, 52], bike: [52, 86] }
const ALAT = { car: 3.3, truck: 1.8, bus: 2, auto: 2.3, bike: 3.1 }
const ACCEL = { car: 2.4, truck: 1, bus: 1.1, auto: 1.2, bike: 2.6 }
const LATV = { car: 1.5, truck: .9, bus: .9, auto: 1.2, bike: 2 }
const TELL = { car: [.75, 1.2], truck: [1, 1.5], bus: [1.1, 1.6], auto: [.6, 1], bike: [.35, .65] }
const HEADWAY = { car: 1.1, truck: 1.5, bus: 1.4, auto: 1.2, bike: .8 }
const KERB = { car: .04, truck: .22, bus: .14, auto: .3, bike: .2 }
const YIELD = { car: .55, truck: .7, bus: .45, auto: .8, bike: .75 }
const AHEAD = 900, BEHIND = 260, GAP = 46
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))

export function createHighwayFlow(road, seed = 731) {
  const rand = rng(seed ^ 0x5bd1e995)
  const between = ([a, b]) => a + (b - a) * rand()
  const all = [], events = []
  let ids = 0, list = [], filled = -Infinity, ghost = null, ps = 0, time = 0
  // Every rider on this road (the first is the main one); window spans them all
  let ghosts = [], lo = 0, hi = 0
  const hints = new Map()
  const credit = { front: 0, back: 0, oncoming: 0 }
  const stats = { changes: 0, told: 0, untold: 0, wrongSide: 0, aborted: 0, horns: 0, yields: 0, hesitations: 0, passes: 0 }

  const pick = () => { let r = rand(); for (const [t, p] of MIX) if ((r -= p) < 0) return t; return 'car' }

  function add(type, dir, s, lane, speed) {
    const dim = VEHICLES[type]
    const want = between(KMH[type]) / 3.6
    const v = {
      id: ++ids, type, length: dim.length, width: dim.width, dir, s, lane, d: road.laneD(s, dir, lane), dd: 0,
      speed: speed ?? want * (.85 + rand() * .15), want, acc: 0,
      x: 0, z: 0, heading: 0, prevX: 0, prevZ: 0, prevHeading: 0, wheelAngle: 0, lean: 0,
      indicator: null, brake: false, horn: false, flash: false, hornT: 0, hornCool: 0, flashT: 0, brakeT: 0, indT: 0,
      tell: null, think: rand() * .8, cool: 0, pushy: rand(), blind: rand() < .4, untold: rand() < .05,
      yieldT: 0, nudge: 0, urgent: false, lo: 0, hi: 0, nAhead: 9, dropAt: Infinity, k: 0, player: false, passSide: 0, rel: 0, give: 0
    }
    pose(v); v.prevX = v.x; v.prevZ = v.z; v.prevHeading = v.heading
    strip(v)
    all.push(v)
    return v
  }

  function pose(v) {
    const p = road.toWorld(v.s, v.d)
    v.x = p.x; v.z = p.z
    v.heading = p.heading + (v.dir < 0 ? Math.PI : 0) - v.dir * Math.atan2(v.dd, Math.max(4, v.speed))
  }

  // Lateral overlap of o with the strip [lo, hi], with a small margin. A road
  // user's strip covers where it is, where it is heading, and the lane it is
  // signalling for when its own lane is ending (so others let it in).
  const inBand = (o, lo, hi, m = .25) => o.hi > lo - m && o.lo < hi + m
  function strip(v) {
    if (v.player) { v.lo = v.d - v.width / 2; v.hi = v.d + v.width / 2; return }
    const swing = v.length / 2 * Math.abs(Math.sin(Math.atan2(v.dd, Math.max(4, v.speed)))) + v.width / 2
    let a = v.d, b = road.laneD(v.s, v.dir, v.lane) + v.nudge + v.dir * v.give
    if (v.tell && (v.urgent || v.tell.t > v.tell.need * .5)) { const c = road.laneD(v.s, v.dir, v.tell.to); a = Math.min(a, c); b = Math.max(b, c) }
    v.lo = Math.min(a, b) - swing; v.hi = Math.max(a, b) + swing
  }
  const band = (v, d) => [Math.min(v.d, d) - v.width / 2, Math.max(v.d, d) + v.width / 2]

  // Nearest road user ahead of v (in its direction of travel) inside the strip.
  function leader(v, lo, hi, range = 160) {
    const step = v.dir > 0 ? 1 : -1
    for (let i = v.k + step; i >= 0 && i < list.length; i += step) {
      const o = list[i], ds = (o.s - v.s) * v.dir
      if (ds > range) break
      if (ds <= 0 || !inBand(o, lo, hi)) continue
      return { o, gap: ds - (o.length + v.length) / 2 }
    }
    return null
  }
  // Nearest same-direction road user behind v inside the strip.
  function follower(v, lo, hi, range = 90) {
    const step = v.dir > 0 ? -1 : 1
    for (let i = v.k + step; i >= 0 && i < list.length; i += step) {
      const o = list[i], ds = (v.s - o.s) * v.dir
      if (ds > range) break
      if (ds < 0 || o.dir !== v.dir || !inBand(o, lo, hi)) continue
      return { o, gap: ds - (o.length + v.length) / 2 }
    }
    return null
  }
  // Nearest oncoming vehicle ahead of v inside the strip.
  function oncoming(v, lo, hi, range = 420) {
    const step = v.dir > 0 ? 1 : -1
    for (let i = v.k + step; i >= 0 && i < list.length; i += step) {
      const o = list[i], ds = (o.s - v.s) * v.dir
      if (ds > range) break
      if (ds <= 0 || o.dir === v.dir || !inBand(o, lo, hi)) continue
      return { o, gap: ds - (o.length + v.length) / 2 }
    }
    return null
  }

  function idm(v, want, o, gap) {
    const a = ACCEL[v.type] ?? 2, b = 2.3
    let acc = a * (1 - (Math.max(0, v.speed) / Math.max(1, want)) ** 4)
    if (o) {
      const vl = o.dir === v.dir ? o.speed : -o.speed
      const dv = v.speed - vl
      const need = 2 + v.speed * HEADWAY[v.type] + v.speed * dv / (2 * Math.sqrt(a * b))
      acc -= a * (Math.max(2, need) / Math.max(.3, gap)) ** 2
    }
    return Math.max(-9, acc)
  }

  function wantSpeed(v) {
    const k = road.maxCurvature(v.s, v.s + v.dir * (v.speed * 2.5 + 40))
    return Math.min(v.want, k > 1e-4 ? Math.sqrt(ALAT[v.type] / k) : Infinity)
  }

  // Acceleration v would have in lane L, and whether the lane is safe to enter now.
  function lane(v, L, relaxed = false, brakeOk = relaxed ? -6 : -3.5) {
    const d = road.laneD(v.s, v.dir, L), lo = d - v.width / 2, hi = d + v.width / 2
    const ahead = leader(v, lo, hi)
    const acc = idm(v, v.wantNow, ahead?.o, ahead?.gap ?? Infinity)
    // Room ahead, and no need to brake hard for a slower car there
    let safe = !ahead || (ahead.gap > 2 + v.speed * .35 && acc > brakeOk)
    const behind = follower(v, lo, hi)
    if (behind && safe) {
      const f = behind.o
      if (f.player && v.blind && !relaxed) { /* never looked */ } else {
        const fWant = f.player ? f.speed : f.wantNow ?? f.want
        const brake = f.player ? 0 : idm(f, fWant, v, behind.gap)
        safe = behind.gap > 1.5 + Math.max(0, f.speed - v.speed) * (relaxed ? .4 : .9) && brake > (relaxed ? -6 : -2.5)
      }
    }
    return { acc, safe, d, ahead, lo, hi }
  }

  // Metres ahead where lane L runs into the median (the median-side lane of a
  // taper, or an overtaking lane whose barrier begins). Infinity if it stays clear.
  function clashAhead(s, dir, L, width, range = 220) {
    if (L < 1) return Infinity
    for (let x = 0; x <= range; x += 8) {
      const g = road.at(Math.max(0, s + dir * x))
      if (g.median > .3 && road.laneD(g.s, dir, L) * dir - width / 2 < g.median + .15) return x
    }
    return Infinity
  }

  // Is an overtake through the oncoming lane on now?
  function overtakeClear(v, L, cur) {
    const lead = cur.ahead?.o
    if (!lead || lead.player || cur.ahead.gap > 35 || lead.speed > v.wantNow - 2.5) return false
    if (road.maxCurvature(v.s, v.s + v.dir * 220) > 1 / 320 && v.pushy < .92) return false
    if (clashAhead(v.s, v.dir, L, v.width, 260) < Infinity) return false
    const d = road.laneD(v.s, v.dir, L)
    const on = oncoming(v, d - v.width / 2, d + v.width / 2)
    const pass = cur.ahead.gap + lead.length + v.length + 14
    const tPass = pass / Math.max(2, v.wantNow - lead.speed) + 1.5
    if (!on) return true
    const tMeet = on.gap / Math.max(1, v.speed + on.o.speed)
    return on.gap > 70 && tMeet > tPass * (1.45 - .55 * v.pushy)
  }

  function startMove(v, L, quick = false) {
    const need = quick ? .12 : v.untold ? .15 : between(TELL[v.type])
    v.tell = { to: L, t: 0, need, told: need >= .3 }
    v.indicator = need >= .3 || quick ? (L > v.lane ? 'R' : 'L') : null
    v.indT = 0
    if ((v.type === 'truck' || v.type === 'bus') && L > v.lane && v.hornCool <= 0) honk(v, .3, false)
  }

  function think(v) {
    const g = road.at(v.s), n = g.n
    const ahead = road.lanesAhead(v.s, v.s + v.dir * 260)
    v.nAhead = ahead.n; v.dropAt = ahead.where
    const clash = clashAhead(v.s, v.dir, v.lane, v.width)
    v.clashS = v.s + v.dir * clash; v.clashL = v.lane
    const wrongSide = n === 1 && v.lane >= 1
    const cur = lane(v, v.lane)
    let best = null, gain = .35
    for (const L of [v.lane - 1, v.lane + 1]) {
      if (L < -1 || L > Math.max(n - 1, 1)) continue
      if (L === -1 && v.type !== 'bike' && v.type !== 'auto') continue
      const toWrong = n === 1 && L >= 1
      if (toWrong && (v.type === 'auto' || v.lane !== 0)) continue
      if (L >= n && !toWrong) continue
      if (L > v.lane && clashAhead(v.s, v.dir, L, v.width, 160) < 160) continue
      // Honked at: willing to brake firmly to tuck in behind a slower car
      const o = lane(v, L, false, v.yieldT > 0 && L < v.lane ? -5.5 : -3.5)
      if (!o.safe) continue
      let g2 = o.acc - cur.acc
      g2 -= KERB[v.type] * (L - v.lane) * 1.5
      if (L === -1) g2 -= .45
      if (toWrong) { if (!overtakeClear(v, L, cur)) continue; g2 = g2 - .5 + (v.pushy - .5) }
      if (wrongSide && L < v.lane) g2 += 1.2
      if (v.lane > v.nAhead - 1 && L < v.lane) g2 += 2 + 200 / Math.max(20, Math.abs(v.dropAt - v.s))
      if (clash < 200 && L < v.lane) g2 += 2 + 200 / Math.max(20, clash)
      if (L > v.nAhead - 1 && !toWrong) g2 -= 3
      // Honked at: pull over even if it means slowing a little behind someone
      if (v.yieldT > 0 && L < v.lane) g2 = 1.4 + Math.max(-.8, Math.min(0, o.acc - cur.acc) * .25)
      if (g2 > gain) { gain = g2; best = L }
    }
    // A lane end with no gap: signal anyway, so drivers alongside make room
    const ending = (v.lane >= v.nAhead && g.n > 1 && Math.abs(v.dropAt - v.s) < 160) || clash < 160
    v.urgent = ending
    if (best === null && ending && v.lane > 0) { startMove(v, v.lane - 1); v.tell.need = Math.max(v.tell.need, 1.5); return }
    if (best !== null) {
      if (n === 1 && best >= 1) stats.wrongSide++
      startMove(v, best)
    }
  }

  function honk(v, len, long) {
    v.hornT = len; v.hornCool = long ? 3 : 4; stats.horns++
    events.push({ type: 'horn', v, long, length: len })
  }

  function update(v, dt) {
    v.prevX = v.x; v.prevZ = v.z; v.prevHeading = v.heading
    v.hornCool -= dt; v.cool -= dt; v.yieldT -= dt; v.think -= dt
    if (v.hornT > 0 && (v.hornT -= dt) <= 0) v.hornT = 0
    if (v.flashT > 0) v.flashT -= dt
    v.wantNow = wantSpeed(v)
    const g = road.at(v.s)

    // Tell, then move. If the lane closes while telling, hesitate and stay.
    if (v.tell) {
      v.tell.t += dt
      if (v.tell.t >= v.tell.need) {
        const wrong = g.n === 1 && v.tell.to >= 1 && v.lane === 0
        const relax = v.tell.need < .2 || (v.urgent && v.speed < 6)
        const chk = lane(v, v.tell.to, relax, relax ? -6 : v.yieldT > 0 && v.tell.to < v.lane ? -5.5 : -3.5)
        if (chk.safe && (!wrong || overtakeClear(v, v.tell.to, lane(v, v.lane)))) {
          stats.changes++; v.tell.told ? stats.told++ : stats.untold++
          v.lane = v.tell.to; v.urgent = false; v.clashL = null
          v.tell = null
        } else if (v.urgent) { v.tell.t = v.tell.need - .3 }   // keep signalling, wait for a gap
        else { stats.hesitations++; v.cool = 1.2; v.tell = null }
      }
    } else if (v.think <= 0 && v.cool <= 0) {
      v.think = .45 + rand() * .5
      think(v)
    }

    // An overtaker in the oncoming lane watches the traffic coming at it
    if (g.n === 1 && v.lane >= 1 && !v.tell) {
      const d = road.laneD(v.s, v.dir, v.lane)
      const on = oncoming(v, d - v.width / 2, d + v.width / 2, 260)
      if (on && on.gap / Math.max(1, v.speed + on.o.speed) < 6) {
        if (v.hornCool <= 0) { honk(v, .8, true); v.flashT = 1 }
        const back = lane(v, 0, true)
        if (back.safe) { startMove(v, 0, true); stats.aborted++ }
      }
    }

    // Lateral: track the lane centre, nudged away from a bike riding alongside
    let target = road.laneD(v.s, v.dir, v.lane)
    for (const gh of ghosts) {
      if (Math.abs(gh.s - v.s) >= (v.length + gh.length) / 2 + 1.5) continue
      const side = gh.d - v.d, room = Math.abs(side) - (v.width + gh.width) / 2
      if (room < .7 && room > -.2) v.nudge += (-Math.sign(side) * (.7 - room) * .8 - v.nudge) * Math.min(1, dt * 2)
    }
    v.nudge *= 1 - Math.min(1, dt * .6)
    target += v.nudge
    // Honked at in the kerb lane: hug the kerb, indicator on, to let the rider by
    const giveTo = v.yieldT > 0 && v.lane === 0 && !v.tell ? Math.max(0, Math.min(1, 1.85 - v.width / 2)) : 0
    v.give += (giveTo - v.give) * Math.min(1, dt * 1.5)
    target += v.dir * v.give
    if (giveTo && !v.indicator) { v.indicator = 'L'; v.indT = 0 }
    // Never steer into the median barrier, whatever the lane says
    if (g.median > .3) {
      const inner = g.median + .15 + v.width / 2
      if (target * v.dir < inner) target = v.dir * inner
    }
    // Sideways speed comes from rolling forward: a stopped car cannot slide over
    const lat = Math.min(LATV[v.type], .12 + v.speed * .22)
    const want = clamp((target - v.d) * 1.7, -lat, lat)
    v.dd += (want - v.dd) * Math.min(1, dt * 3.2)
    v.d += v.dd * dt
    if (v.indicator && !v.tell && !giveTo && (v.indT += dt) > .5 && Math.abs(target - v.d) < .3) v.indicator = null

    // Longitudinal: follow whatever is in the strip being used, and a lane end
    const [lo, hi] = band(v, target)
    const ahead = leader(v, lo, hi)
    let acc = idm(v, v.wantNow, ahead?.o, ahead?.gap ?? Infinity)
    if (v.lane >= v.nAhead && g.n > 1) {
      const end = Math.abs(v.dropAt - v.s) + 40
      acc = Math.min(acc, idm(v, v.wantNow, { dir: v.dir, speed: 0 }, end))
    }
    if (v.clashL === v.lane && v.clashS !== undefined && isFinite(v.clashS)) {
      const end = (v.clashS - v.s) * v.dir - v.length / 2
      acc = Math.min(acc, idm(v, v.wantNow, { dir: v.dir, speed: 0 }, Math.max(.3, end)))
    }
    if (ahead?.o.player && acc < -3.2 && v.hornCool <= 0) honk(v, 1.1, true)
    else if (ahead?.o.player && ahead.gap < 30 && v.speed - ahead.o.speed > 2 && v.hornCool <= 0) honk(v, .35, false)
    else if ((v.type === 'auto' || v.type === 'bike') && ahead && ahead.gap < 12 && v.hornCool <= 0 && rand() < dt / 25) honk(v, .2, false)
    v.acc = acc
    v.speed = Math.max(0, v.speed + acc * dt)
    v.s += v.dir * v.speed * dt
    v.brakeT = acc < -.9 || v.speed < .4 ? .35 : v.brakeT - dt
    v.brake = v.brakeT > 0
    v.horn = v.hornT > 0
    v.flash = v.flashT > 0

    // Cues: front wheels turn before the body moves; scooters lean into bends
    const cue = v.tell && v.tell.t > v.tell.need - .35 ? (v.tell.to > v.lane ? .09 : -.09) : 0
    const steer = -v.dir * v.dd / Math.max(4, v.speed) * 2.2 + cue + Math.atan(g.curvature * v.dir * 2.6)
    v.wheelAngle += (clamp(steer, -.4, .4) - v.wheelAngle) * Math.min(1, dt * 8)
    if (v.type === 'bike') {
      const lean = Math.atan(v.speed * v.speed * g.curvature * v.dir / 9.81) - v.dir * v.dd * .12 + cue * 1.4
      v.lean += (clamp(lean, -.6, .6) - v.lean) * Math.min(1, dt * 6)
    }
    pose(v)
  }

  // Spawn speed: no faster than the bend allows or than leaves room behind
  // whoever is ahead in the same strip. Returns -1 when the spot is crowded.
  function spawnSpeed(type, dir, s, d, want) {
    const w = VEHICLES[type].width
    let speed = wantSpeedAt(type, s, dir, want)
    for (const o of all) {
      if (!inBand(o, d - w / 2, d + w / 2, .4)) continue
      const ds = (o.s - s) * dir
      if (Math.abs(ds) < 18) return -1
      if (o.dir !== dir) { if (Math.abs(ds) < 200) return -1; continue }
      if (ds < 0 && ds > -60 && o.speed > speed + 4) return -1
      if (ds > 0 && ds < 160) speed = Math.min(speed, o.speed + Math.max(0, ds - 20) / 5)
    }
    return speed
  }

  // Inflow at the window edges keeps the density steady at any rider speed.
  function inflow(dt, P, PB = P) {
    const g = road.at(hi + AHEAD), gb = road.at(Math.max(5, lo - BEHIND))
    // Feed only what the narrowest stretch in view can carry, so bottlenecks
    // slow traffic without building an endless queue
    const narrow = road.lanesAhead(Math.max(5, lo - BEHIND), hi + AHEAD).n
    const rho = l => l.density * Math.min(l.n, narrow + .5) / GAP
    credit.oncoming += dt * rho(g) * (P + 24)
    credit.front += dt * rho(g) * Math.max(0, P - 20)
    credit.back += dt * rho(gb) * Math.max(0, 27 - PB)
    const tryAdd = (dir, s, fit) => {
      const l = road.at(s)
      for (let tries = 0; tries < 4; tries++) {
        const type = pick(), want = between(KMH[type]) / 3.6
        if (!fit(want)) continue
        const lane = (type === 'bike' || type === 'auto') && rand() < .12 ? -1 : Math.floor(rand() * l.n)
        if (clashAhead(s, dir, lane, 2.2, 120) < Infinity) continue
        const speed = spawnSpeed(type, dir, s, road.laneD(s, dir, lane), want)
        if (speed < 0) return false
        const v = add(type, dir, s, lane, speed)
        v.want = want
        return true
      }
      return false
    }
    if (credit.oncoming >= 1) { credit.oncoming--; tryAdd(-1, hi + AHEAD + 30 * rand(), () => true) }
    if (credit.front >= 1) { credit.front--; tryAdd(1, hi + AHEAD + 30 * rand(), w => w < P + 1) }
    if (credit.back >= 1 && lo - BEHIND > 5) { credit.back--; tryAdd(1, lo - BEHIND + 10 * rand(), w => w > PB + 3) }
  }
  const wantSpeedAt = (type, s, dir, want) => {
    const k = road.maxCurvature(s, s + dir * 80)
    return Math.min(want, k > 1e-4 ? Math.sqrt(ALAT[type] / k) : Infinity)
  }

  // Fill a stretch at the steady density, both directions.
  function fill(s0, s1) {
    for (const dir of [1, -1]) {
      for (let L = -1; L < 3; L++) {
        let s = s0 + rand() * GAP
        while (s < s1) {
          const l = road.at(s)
          if (L < l.n && (L >= 0 || rand() < .25) && clashAhead(s, dir, L, 2.2, 120) === Infinity) {
            let type = pick()
            if (L === -1) type = rand() < .6 ? 'bike' : 'auto'
            const want = between(KMH[type]) / 3.6
            const speed = spawnSpeed(type, dir, s, road.laneD(s, dir, L), want)
            if (speed >= 0) { const v = add(type, dir, s, L, speed * (.85 + rand() * .15)); v.want = want }
          }
          s += (12 + rand() * 2 * GAP) / l.density
        }
      }
    }
  }

  // player: { x, z, heading, speed }. Returns this step's events:
  // { type: 'horn', v, long, length } and { type: 'pass', v, clearance, speed }.
  function rider(player, id) {
    const p = road.project(player.x, player.z, player.s ?? hints.get(id) ?? ps)
    hints.set(id, p.s)
    const along = Math.cos(player.heading - p.heading)
    return { player: true, rider: id, type: 'bike', s: p.s, d: p.d, dir: along >= 0 ? 1 : -1, speed: Math.abs(player.speed * along), length: 2, width: .8, x: player.x, z: player.z, heading: player.heading }
  }

  // player: { x, z, heading, speed }. others: more riders on the same road,
  // each { id, x, z, heading, speed }. Returns this step's events:
  // { type: 'horn', v, long, length } and { type: 'pass', v, clearance, speed, rider }
  // (rider is undefined for the main player, else the other rider's id).
  function step(player, t, dt, others = []) {
    time = t; events.length = 0
    ghost = rider(player, undefined)
    ps = ghost.s
    ghosts = [ghost, ...others.map(o => rider(o, o.id))]
    lo = Math.min(...ghosts.map(g => g.s)); hi = Math.max(...ghosts.map(g => g.s))
    road.ensure(hi + AHEAD + 200)
    road.trim(lo - BEHIND - 200)
    if (filled === -Infinity) { fill(Math.max(5, lo - BEHIND), hi + AHEAD); filled = hi + AHEAD }
    const front = ghosts.reduce((a, b) => b.s > a.s ? b : a), back = ghosts.reduce((a, b) => b.s < a.s ? b : a)
    inflow(dt, front.speed * front.dir, back.speed * back.dir)
    // Despawn outside the window
    for (let i = all.length - 1; i >= 0; i--) {
      const v = all[i]
      if (v.s < lo - BEHIND - 40 || v.s > hi + AHEAD + 120) all.splice(i, 1)
    }
    for (const g of ghosts) strip(g)
    for (const v of all) strip(v)
    list = all.slice(); list.push(...ghosts); list.sort((a, b) => a.s - b.s)
    for (let i = 0; i < list.length; i++) list[i].k = i
    for (const v of all) update(v, dt)
    // Close passes for scoring: a rider overtakes or is overtaken with little room
    for (const g of ghosts) {
      const key = g.rider === undefined ? 'passSide' : 'pass:' + g.rider
      for (const v of all) {
        const ds = v.s - g.s, near = Math.abs(ds) < 30
        if (!near) { v[key] = 0; continue }
        const side = Math.sign(ds)
        if (v[key] && side !== v[key]) {
          const room = Math.abs(v.d - g.d) - (v.width + g.width) / 2
          if (room < 1.1) {
            stats.passes++
            events.push({ type: 'pass', v, rider: g.rider, clearance: Math.max(0, room), speed: Math.abs(g.speed * g.dir - v.speed * v.dir) })
          }
        }
        v[key] = side
      }
    }
    return events
  }

  // The rider sounded the horn: some drivers ahead move toward the kerb.
  function riderHonk(id) {
    const g = id === undefined ? ghost : ghosts.find(o => o.rider === id)
    if (!g) return 0
    let n = 0
    for (const v of all) {
      const ds = (v.s - g.s) * g.dir
      if (v.dir !== g.dir || ds < 2 || ds > 70 || Math.abs(v.d - g.d) > 2.4 || v.yieldT > 0) continue
      if (rand() < YIELD[v.type]) { v.yieldT = 4; v.think = Math.min(v.think, .25 + rand() * .4); n++; stats.yields++ }
      else v.yieldT = -2
    }
    return n
  }

  function nearby(b, range = 150) {
    return all.filter(v => Math.abs(v.x - b.x) < range && Math.abs(v.z - b.z) < range)
  }

  // First vehicle whose footprint overlaps the rider's (length 2, width 0.8).
  function contact(player, length = 2, width = .8) {
    const box = { x: player.x, z: player.z, heading: player.heading, length, width }
    const s = player.s ?? ps
    for (const v of all) if (Math.abs(v.s - s) < 16 && overlaps(box, v)) return v
    return null
  }

  return { step, honk: riderHonk, nearby, contact, all, stats, road, get playerS() { return ps } }
}
