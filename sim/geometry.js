// Oriented-box helpers. A box is { x, z, heading, length, width } with (x, z) at its centre.

export function corners(o) {
  const s = Math.sin(o.heading), c = Math.cos(o.heading)
  const fx = s, fz = c        // forward
  const rx = c, rz = -s       // right
  const hl = o.length / 2, hw = o.width / 2
  return [
    [o.x + fx * hl + rx * hw, o.z + fz * hl + rz * hw],
    [o.x + fx * hl - rx * hw, o.z + fz * hl - rz * hw],
    [o.x - fx * hl - rx * hw, o.z - fz * hl - rz * hw],
    [o.x - fx * hl + rx * hw, o.z - fz * hl + rz * hw]
  ]
}

function project(poly, ax, az) {
  let lo = Infinity, hi = -Infinity
  for (const [x, z] of poly) {
    const d = x * ax + z * az
    if (d < lo) lo = d
    if (d > hi) hi = d
  }
  return [lo, hi]
}

function polysOverlap(pa, pb) {
  for (const poly of [pa, pb]) {
    for (let i = 0; i < 2; i++) {
      const ax = -(poly[i + 1][1] - poly[i][1]), az = poly[i + 1][0] - poly[i][0]
      const [a0, a1] = project(pa, ax, az)
      const [b0, b1] = project(pb, ax, az)
      if (a1 <= b0 || b1 <= a0) return false
    }
  }
  return true
}

function pointSegDist(px, pz, [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az
  const len2 = dx * dx + dz * dz
  let t = len2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / len2 : 0
  t = Math.max(0, Math.min(1, t))
  const qx = ax + t * dx - px, qz = az + t * dz - pz
  return Math.sqrt(qx * qx + qz * qz)
}

export function overlaps(a, b) {
  const reach = (Math.hypot(a.length, a.width) + Math.hypot(b.length, b.width)) / 2
  if (Math.abs(a.x - b.x) > reach || Math.abs(a.z - b.z) > reach) return false
  return polysOverlap(corners(a), corners(b))
}

// Shortest distance between the two footprints; 0 when they overlap.
export function clearance(a, b) {
  const pa = corners(a), pb = corners(b)
  if (polysOverlap(pa, pb)) return 0
  let best = Infinity
  for (const [P, Q] of [[pa, pb], [pb, pa]]) {
    for (const [px, pz] of P) {
      for (let i = 0; i < 4; i++) {
        const d = pointSegDist(px, pz, Q[i], Q[(i + 1) % 4])
        if (d < best) best = d
      }
    }
  }
  return best
}
