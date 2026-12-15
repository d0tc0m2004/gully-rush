// Endless highway (Opus). A seeded road generated ahead of the rider in
// 2 m samples. The road changes between 2, 4 and 6 lanes with tapered
// transitions, and mixes straights, sweepers and deep ghat bends.
// Conventions match shared/vehicles.js: heading 0 faces +z, positive heading
// turns right (+x). Road frame: s = metres along the centre line, d = metres
// LEFT of the centre line. Traffic keeps left, so the rider's direction of
// travel (increasing s) uses d > 0 and oncoming traffic uses d < 0.

export const LANE = 3.5
const STEP = 2, TAPER = 140, MAX_HEADING = 80 * Math.PI / 180

export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = a + 0x6d2b79f5 >>> 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)
const ZONES = { 1: ['village', 'ghat', 'fields'], 2: ['fields', 'town', 'ghat'], 3: ['expressway', 'town'] }

export function createHighway(seed = 2024) {
  const rand = rng(seed)
  // Sample arrays: index i is s = (base + i) * STEP
  let base = 0
  const X = [], Z = [], H = [], K = [], N = [], NI = [], M = [], SH = [], ZONE = [], DEN = []
  // Generator state
  let x = 0, z = 0, h = 0
  let sec = null, prev = { n: 2, med: 1, sh: 1.8, zone: 'fields', density: 1 }, secLeft = 0, secDone = 0
  let curve = [], curveLeft = 0, k = 0, kFrom = 0, kTo = 0, kRamp = 0, kT = 0
  const sections = []   // { s0, s1, n, zone } for scenery and HUD

  function newSection(s) {
    let n
    if (sections.length === 0) n = 2
    else {
      // Change by one lane pair at a time: 2 <-> 4 <-> 6 lanes
      const was = sections[sections.length - 1].n
      n = was === 2 ? (rand() < .5 ? 1 : 3) : 2
    }
    const zones = ZONES[n], zone = sections.length === 0 ? 'fields' : zones[Math.floor(rand() * zones.length)]
    const len = zone === 'ghat' ? 700 + rand() * 600 : 450 + rand() * 750
    const density = zone === 'town' ? 1.45 : zone === 'expressway' ? 1.15 : zone === 'ghat' ? .8 : 1
    sec = { s0: s, s1: s + len, n, zone, density, med: n === 1 ? 0 : n === 3 ? 1.3 : 1, sh: n === 1 ? 1.2 : 2 }
    sections.push(sec)
    secLeft = len; secDone = 0
  }

  // A curve plan: straight, ramp in, hold, ramp out. Curvature > 0 bends right.
  function newCurve() {
    const ghat = sec.zone === 'ghat'
    const straight = ghat ? 40 + rand() * 120 : 120 + rand() * 380
    const deep = rand() < (ghat ? .7 : .28)
    const R = deep ? 85 + rand() * 75 : 220 + rand() * 520
    let angle = (deep ? 55 + rand() * 95 : 12 + rand() * 50) * Math.PI / 180
    let sign = rand() < .5 ? 1 : -1
    // Keep the road heading within +-80 degrees so it never folds back on itself
    if (Math.abs(h + sign * angle) > MAX_HEADING) sign = -sign
    if (Math.abs(h + sign * angle) > MAX_HEADING) angle = Math.max(.1, MAX_HEADING - Math.abs(h)) * .95
    const ramp = deep ? 35 + rand() * 20 : 60 + rand() * 40
    // Turned angle is kc * (hold + ramp); a short bend uses a gentler curvature
    const kc = Math.min(1 / R, angle / ramp), hold = angle / kc - ramp
    curve = [[straight, 0, 0], [ramp, 0, sign * kc], [hold, sign * kc, sign * kc], [ramp, sign * kc, 0]]
  }

  function nextCurvature() {
    while (kT >= kRamp) {
      if (!curve.length) newCurve()
      const [len, a, b] = curve.shift()
      kFrom = a; kTo = b; kRamp = len; kT = 0
      if (len > 0) break
    }
    const t = (kT + STEP / 2) / kRamp
    kT += STEP
    return kFrom + (kTo - kFrom) * t
  }

  function grow() {
    const s = (base + X.length) * STEP
    if (secLeft <= 0) { prev = sec ?? prev; newSection(s) }
    const t = smooth(secDone / TAPER)
    const from = sections.length > 1 ? sections[sections.length - 2] : sec
    // Lane count and median ease across the taper; the median-side lane drops or appears
    const n = from.n + (sec.n - from.n) * t
    const med = from.med + (sec.med - from.med) * t
    const sh = from.sh + (sec.sh - from.sh) * t
    const den = from.density + (sec.density - from.density) * t
    X.push(x); Z.push(z); H.push(h); K.push(k); N.push(n); NI.push(secDone < TAPER ? Math.min(from.n, sec.n) : sec.n); M.push(med); SH.push(sh); ZONE.push(sec.zone); DEN.push(den)
    k = nextCurvature()
    const mid = h + k * STEP / 2
    x += Math.sin(mid) * STEP; z += Math.cos(mid) * STEP; h += k * STEP
    secLeft -= STEP; secDone += STEP
  }

  function ensure(s) { while ((base + X.length) * STEP < s + 4) grow() }
  // Drop samples well behind the rider; never needed again.
  function trim(s) {
    const cut = Math.floor(s / STEP) - base
    if (cut > 4000) {
      for (const a of [X, Z, H, K, N, NI, M, SH, ZONE, DEN]) a.splice(0, cut)
      base += cut
      while (sections.length > 2 && sections[1].s1 < s) sections.shift()
    }
  }

  function index(s) {
    ensure(s + STEP)
    const f = Math.max(0, s / STEP - base)
    const i = Math.min(Math.floor(f), X.length - 2)
    return [i, f - i]
  }

  // Road geometry at s. lanes is fractional inside a taper; n is the count of
  // usable lanes per direction (inside a taper, the smaller side's count). outer is the kerb-side lane edge, edge the shoulder edge.
  function at(s) {
    const [i, t] = index(s)
    const ds = t * STEP, h0 = H[i], k0 = K[i]
    const mid = h0 + k0 * ds / 2
    const lanes = N[i] + (N[i + 1] - N[i]) * t, median = M[i] + (M[i + 1] - M[i]) * t
    const shoulder = SH[i] + (SH[i + 1] - SH[i]) * t
    const outer = median + lanes * LANE
    return {
      s, x: X[i] + Math.sin(mid) * ds, z: Z[i] + Math.cos(mid) * ds, heading: h0 + k0 * ds, curvature: k0,
      lanes, n: t < .5 ? NI[i] : NI[i + 1], median, shoulder, outer, edge: outer + shoulder,
      laneWidth: LANE, zone: ZONE[i], density: DEN[i] + (DEN[i + 1] - DEN[i]) * t
    }
  }

  function toWorld(s, d) {
    const g = at(s)
    return { x: g.x - Math.cos(g.heading) * d, z: g.z + Math.sin(g.heading) * d, heading: g.heading }
  }

  // Nearest road position to (x, z). hint is a nearby s (the last known one).
  function project(x, z, hint = 0) {
    let s = Math.max(base * STEP, hint), g
    for (let it = 0; it < 6; it++) {
      g = at(s)
      const step = (x - g.x) * Math.sin(g.heading) + (z - g.z) * Math.cos(g.heading)
      s = Math.max(base * STEP, s + step)
      if (Math.abs(step) < .005) break
    }
    g = at(s)
    const d = -(x - g.x) * Math.cos(g.heading) + (z - g.z) * Math.sin(g.heading)
    return { s, d, heading: g.heading, road: g }
  }

  // Centre of lane i for a direction (+1 with the rider, -1 oncoming), counted
  // from the kerb: 0 is the slow kerb-side lane. -1 is the shoulder. On a
  // two-lane road, lane 1 is the oncoming lane used for overtaking.
  function laneD(s, dir, i) {
    const g = at(s)
    if (i < 0) return dir * (g.outer + Math.max(.6, g.shoulder / 2))
    return dir * (g.outer - (i + .5) * LANE)
  }

  // Fewest usable lanes met going from s0 to s1 (either direction), and the
  // first place that count begins.
  function lanesAhead(s0, s1) {
    let n = 9, where = s1
    const step = s1 >= s0 ? 10 : -10
    for (let s = s0; step > 0 ? s <= s1 : s >= s1; s += step) {
      const m = at(Math.max(0, s)).n
      if (m < n) { n = m; where = s }
    }
    return { n, where }
  }

  // Tightest curvature in [s0, s1], for speed choice.
  function maxCurvature(s0, s1) {
    const [i0] = index(Math.min(s0, s1)), [i1] = index(Math.max(s0, s1))
    let m = 0
    for (let i = i0; i <= i1; i++) { const a = Math.abs(K[i]); if (a > m) m = a }
    return m
  }

  // What is under a point: lane, shoulder, median (barrier when the median is
  // wide enough to hold one) or off the road.
  function surface(s, d) {
    const g = at(s), a = Math.abs(d)
    if (a < g.median) return g.median > .5 ? 'barrier' : 'lane'
    if (a <= g.outer) return 'lane'
    if (a <= g.edge) return 'shoulder'
    return 'off'
  }

  // Samples for mesh building: every step metres from s0 to s1.
  function sample(s0, s1, step = 4) {
    const out = []
    for (let s = s0; s <= s1 + 1e-6; s += step) out.push(at(s))
    return out
  }

  function sectionAt(s) { ensure(s); return sections.find(q => s >= q.s0 && s < q.s1) ?? sections[sections.length - 1] }

  ensure(1200)
  return { at, toWorld, project, laneD, lanesAhead, maxCurvature, surface, sample, ensure, trim, sectionAt, sections, LANE }
}
