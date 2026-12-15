// Shared building blocks for the vehicle models. Owner: Opus.
// Frame (agreed in HANDOFF 015): Y up, +X = rider's right, -Z = forward,
// origin on the road under the centre of the footprint.
import * as THREE from 'three'

export { THREE }

// ---------- deterministic variety from an id ----------
export function hash(str) {
  let h = 2166136261
  for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}
export const pick = (id, list, salt = 0) => list[(hash(id) + salt * 7919) % list.length]

// ---------- materials ----------
const cache = new Map()
const once = (key, make) => cache.get(key) ?? (cache.set(key, make()), cache.get(key))

export const mat = {
  paint: (hex, { rough = 0.32, metal = 0.35, coat = 1 } = {}) => once('paint' + hex + rough + metal + coat, () =>
    new THREE.MeshPhysicalMaterial({ color: hex, roughness: rough, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.12 })),
  matte: hex => once('matte' + hex, () => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, metalness: 0 })),
  plastic: hex => once('plastic' + hex, () => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55, metalness: 0.05 })),
  glass: () => once('glass', () => new THREE.MeshPhysicalMaterial({
    color: 0x0f1a22, roughness: 0.06, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03, reflectivity: 0.9 })),
  chrome: () => once('chrome', () => new THREE.MeshStandardMaterial({ color: 0xd9dde0, roughness: 0.18, metalness: 1 })),
  rubber: () => once('rubber', () => new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.92, metalness: 0 })),
  dark: () => once('dark', () => new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.7, metalness: 0.1 })),
  skin: hex => once('skin' + hex, () => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75 })),
  cloth: hex => once('cloth' + hex, () => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.95 }))
}

// Lamps get their own material per vehicle so each can switch on and off.
export function lampMat(hex, base = 0.25) {
  const c = new THREE.Color(hex)
  const lens = c.r > 0.9 && c.g > 0.85 ? c : c.clone().multiplyScalar(0.42)
  const m = new THREE.MeshPhysicalMaterial({ color: lens, emissive: hex, emissiveIntensity: base, roughness: 0.12, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 })
  m.userData.base = base
  return m
}
export function setLamp(list, on, high = 3.2) {
  for (const m of list) {
    m.emissiveIntensity = on ? high : m.userData.base
    if (m.userData.halos) for (const h of m.userData.halos) h.visible = on
  }
}

// A soft additive glow over a lit lamp. A lens a few pixels wide is lost in
// daylight at 25 m; the glow is what the eye actually catches.
let glowTex = null
function glowTexture() {
  if (glowTex || typeof document === 'undefined') return glowTex
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.22, 'rgba(255,255,255,0.75)')
  r.addColorStop(0.5, 'rgba(255,255,255,0.18)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 64, 64)
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace
  return glowTex
}
const glowMats = new Map()
export function glowMat(hex) {
  if (!glowMats.has(hex)) glowMats.set(hex, new THREE.SpriteMaterial({ map: glowTexture(), color: hex,
    transparent: true, depthWrite: false, toneMapped: false, opacity: 0.85 }))
  return glowMats.get(hex)
}
// Add glows to every lamp lens of the given materials, one per separate lens.
export function addHalos(model, materials, hex, size, order = 2) {
  const v = new THREE.Vector3(), meshes = []
  model.traverse(o => { if (o.isMesh && materials.includes(o.material)) meshes.push(o) })
  // Each glow hangs off the lamp's own parent, so it leans and steers with it.
  for (const m of meshes) {
    m.updateMatrix()
    const pos = m.geometry.attributes.position, to = m.matrix
    // Group vertices into lenses: points within 0.3 m of a lens belong to it.
    const lenses = []
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(to)
      const hit = lenses.find(b => b.distanceToPoint(v) < 0.3)
      if (hit) hit.expandByPoint(v); else lenses.push(new THREE.Box3(v.clone(), v.clone()))
    }
    for (const box of lenses) {
      const c = box.getCenter(new THREE.Vector3()), s = new THREE.Sprite(glowMat(hex))
      // Sit just proud of the lens, facing out of the end or side it is on.
      const side = Math.abs(c.x) > 0.3 && box.max.z - box.min.z < 0.25 && Math.abs(c.z) < 1.2 * Math.abs(c.x) + 0.6 ? 0 : 1
      if (side) c.z += Math.sign(c.z) * 0.08; else c.x += Math.sign(c.x) * 0.08
      s.position.copy(c); s.scale.setScalar(size); s.visible = false; s.renderOrder = order
      m.parent.add(s)
      ;(m.material.userData.halos ??= []).push(s)
    }
  }
}

// ---------- meshes ----------
export function mesh(geo, material, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = true } = {}) {
  const m = new THREE.Mesh(geo, material)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  m.castShadow = shadow
  m.receiveShadow = true
  return m
}

// Rounded box (cheap): a box with bevelled edges via ExtrudeGeometry.
export function roundBox(w0, h0, d, r, material, opts) {
  // the extrude bevel grows the outline by bevelSize, so draw the outline that much smaller: final size is exact
  const bev0 = Math.min(r, d / 2 - 1e-3), bs = bev0 * 0.6
  const w = Math.max(0.004, w0 - 2 * bs), h = Math.max(0.004, h0 - 2 * bs)
  const s = new THREE.Shape()
  const x = -w / 2, y = -h / 2
  r = Math.max(0.001, Math.min(r - bs, w / 2 - 1e-3, h / 2 - 1e-3))
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y)
  const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * bev0, bevelEnabled: true, bevelThickness: bev0, bevelSize: bs, bevelSegments: 3, curveSegments: 4 })
  g.translate(0, 0, -(d - 2 * bev0) / 2)
  return mesh(g, material, opts)
}

// Side profile → solid. `pts` are [forward, up] pairs (forward = toward -Z), traced around the outline.
// `round` softens corners with quadratic curves. The solid is `width` wide, centred on x = 0.
export function profileSolid(pts, width, material, { bevel = 0.06, round = 0.5, x = 0, opts = {} } = {}) {
  const s = new THREE.Shape()
  const n = pts.length
  const mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  // start halfway along the last edge, then curve through each corner
  let start = mid(pts[n - 1], pts[0], 0.5)
  s.moveTo(start[0], start[1])
  for (let i = 0; i < n; i++) {
    const p = pts[i], prev = pts[(i - 1 + n) % n], next = pts[(i + 1) % n]
    const a = mid(p, prev, round / 2), b = mid(p, next, round / 2)
    s.lineTo(a[0], a[1])
    s.quadraticCurveTo(p[0], p[1], b[0], b[1])
  }
  s.closePath()
  const depth = Math.max(0.01, width - 2 * bevel)
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 3, curveSegments: 6 })
  // shape (u, v, w) → world: x = w, y = v, z = -u
  g.rotateY(Math.PI / 2)
  g.translate(-depth / 2 + x, 0, 0)
  return mesh(g, material, opts)
}

// ---------- wheels ----------
const wheelGeo = new Map()
function wheelParts(r, w) {
  const key = r + ':' + w
  if (!wheelGeo.has(key)) {
    const tyre = new THREE.CylinderGeometry(r, r, w, 28, 1)
    tyre.rotateZ(Math.PI / 2)
    const side = new THREE.TorusGeometry(r * 0.82, r * 0.17, 8, 28)
    side.rotateY(Math.PI / 2)
    const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, w * 1.02, 20, 1)
    rim.rotateZ(Math.PI / 2)
    const hub = new THREE.CylinderGeometry(r * 0.2, r * 0.2, w * 1.1, 10, 1)
    hub.rotateZ(Math.PI / 2)
    const spoke = new THREE.BoxGeometry(w * 1.04, r * 1.1, r * 0.12)
    wheelGeo.set(key, { tyre, side, rim, hub, spoke })
  }
  return wheelGeo.get(key)
}

// A wheel = steer pivot (rotation.y) > spin group (rotation.x) > tyre + rim.
// Returns { pivot, spin, r }. Position the pivot at the wheel centre.
export function wheel(r, w, { rimColor = 0xb9bec4, spokes = 5, x = 0, y = r, z = 0 } = {}) {
  const g = wheelParts(r, w)
  const pivot = new THREE.Group()
  pivot.position.set(x, y, z)
  const spin = new THREE.Group()
  pivot.add(spin)
  spin.add(mesh(g.tyre, mat.rubber()))
  const side = mesh(g.side, mat.rubber())
  side.scale.set(1, 1, 1)
  spin.add(side)
  const rimM = mat.paint(rimColor, { rough: 0.3, metal: 0.8, coat: 0.3 })
  spin.add(mesh(g.rim, rimM))
  spin.add(mesh(g.hub, mat.chrome()))
  for (let i = 0; i < spokes; i++) spin.add(mesh(g.spoke, rimM, { rx: (i / spokes) * Math.PI }))
  return { pivot, spin, r }
}

// ---------- canvas textures (number plates, signwriting) ----------
export function canvasTexture(w, h, draw) {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

const STATES = ['KA', 'MH', 'DL', 'TN', 'KL', 'TS', 'GJ', 'UP', 'WB', 'RJ']
export function plateText(id) {
  const h = hash(id)
  const st = STATES[h % STATES.length]
  const dist = String(1 + (h >>> 4) % 59).padStart(2, '0')
  const letters = String.fromCharCode(65 + (h >>> 9) % 26) + String.fromCharCode(65 + (h >>> 14) % 26)
  const num = String(1000 + (h >>> 3) % 9000)
  return `${st} ${dist} ${letters} ${num}`
}

// Indian plates: white for private, yellow for commercial; black lettering.
export function plate(id, { commercial = false, w = 0.52, h = 0.12 } = {}) {
  const tex = canvasTexture(512, 118, (c, W, H) => {
    c.fillStyle = commercial ? '#f5c518' : '#f4f4ef'
    c.fillRect(0, 0, W, H)
    c.strokeStyle = '#111'; c.lineWidth = 6; c.strokeRect(5, 5, W - 10, H - 10)
    c.fillStyle = '#121212'
    c.font = 'bold 74px "Arial Narrow", Arial, sans-serif'
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText(plateText(id), W / 2, H / 2 + 4, W - 30)
  })
  const m = tex ? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 })
                : mat.plastic(commercial ? 0xf5c518 : 0xf4f4ef)
  return mesh(new THREE.PlaneGeometry(w, h), m, { shadow: false })
}

export function signTexture(lines, { bg = '#1b1b1b', fg = '#ffb000', w = 512, h = 96, font = 'bold 64px Arial' } = {}) {
  return canvasTexture(w, h, (c, W, H) => {
    c.fillStyle = bg; c.fillRect(0, 0, W, H)
    c.fillStyle = fg; c.font = font; c.textAlign = 'center'; c.textBaseline = 'middle'
    lines.forEach((t, i) => c.fillText(t, W / 2, (H / (lines.length + 1)) * (i + 1), W - 20))
  })
}

// Person: pelvis + spine (pivot at the hips) carrying torso, shoulders, head and arms; legs hang from the pelvis.
// Joint rotation.x > 0 swings a limb forward (toward -Z). Riders use solveLimb (two-bone IK) for hands and feet.
const DOWN = new THREE.Vector3(0, -1, 0)
export function person({ shirt = 0x3b6ea5, pants = 0x2b2f3a, skin = 0x8d5a3b, helmet = null, accent = 0xb3241e, hair = 0x161210,
                         seated = false, sleeves = 'short', dress = null, shoes = 0x1d1a18, jacket = false, gloves = null,
                         outfit = 'shirt', drape = 0xc2185b, border = 0xd4a82a, hairStyle = 'short', moustache = false, bindi = false, slim = false } = {}) {
  const root = new THREE.Group()
  const hipY = seated ? 0.62 : 0.95
  const clothM = mat.cloth(shirt), skinM = mat.skin(skin), legM = mat.cloth(pants)
  const pelvis = mesh(new THREE.SphereGeometry(0.17, 16, 12), mat.cloth(outfit === 'sari' ? drape : outfit === 'kurta' || outfit === 'salwar' ? shirt : dress ?? pants), { y: hipY })
  pelvis.scale.set(1.0, 0.72, 0.78)
  root.add(pelvis)
  const spine = new THREE.Group(); spine.position.y = hipY; root.add(spine)
  const prof = [[0.001, 0], [0.15, 0], [0.152, 0.08], [0.16, 0.2], [0.18, 0.34], [0.188, 0.43], [0.165, 0.49], [0.1, 0.525], [0.001, 0.535]]
  const torso = mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 22), clothM)
  torso.scale.set(slim ? 0.98 : 1.08, slim ? 0.97 : 1, slim ? 0.64 : 0.66)
  spine.add(torso)
  for (const sx of [-1, 1]) {   // deltoids round the shoulders off
    const d = mesh(new THREE.SphereGeometry(0.072, 14, 10), clothM, { x: sx * 0.19, y: 0.44 })
    d.scale.set(1, 0.92, 1.05); spine.add(d)
  }
  if (jacket) {
    const panel = mat.cloth(0x14171c)
    const band = (y0, y1, m, grow = 0.006, phi0 = 0, phiL = Math.PI * 2) => {
      const pts = prof.filter(([, y]) => y >= y0 && y <= y1)
      const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r + grow, y)), 22, phi0, phiL)
      const b = mesh(g, m); b.scale.set(1.08, 1, 0.66); spine.add(b)
    }
    band(0.34, 0.535, panel, 0.007, -1.25, 2.5)                                        // dark shoulder yoke across the back
    band(0.0, 0.2, panel, 0.006)                                                        // waist band
    const refl = new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.3, metalness: 0.6, emissive: 0x30343a })
    band(0.2, 0.34, mat.cloth(accent), 0.008, -0.9, 1.8)                                // accent panel on the back
    spine.add(mesh(new THREE.BoxGeometry(0.3, 0.018, 0.01), refl, { y: 0.3, z: 0.128 }))   // reflective strip
    spine.add(mesh(new THREE.BoxGeometry(0.012, 0.32, 0.01), panel, { y: 0.3, z: 0.13 }))   // centre seam
    spine.add(mesh(new THREE.TorusGeometry(0.08, 0.034, 8, 18), panel, { y: 0.54, rx: Math.PI / 2 }))  // collar
  }
  spine.add(mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.12, 10), skinM, { y: 0.57 }))
  const head = new THREE.Group(); head.position.y = 0.6; spine.add(head)
  if (helmet != null) helmetOn(head, helmet, accent)   // the shell hides the skull
  else {
    const skull = mesh(new THREE.SphereGeometry(0.105, 22, 16), skinM, { y: 0.1 })
    skull.scale.set(0.95, 1.12, 1.05); head.add(skull)
    face(head, skin, hair, { moustache, bindi })
    hairOn(head, hair, hairStyle)
  }
  const limb = (len, r0, r1, m) => { const g = new THREE.CylinderGeometry(r0, r1, len, 12); g.translate(0, -len / 2, 0); return mesh(g, m) }
  const sleeve = clothM, fore = sleeves === 'long' ? clothM : skinM
  const handM = gloves != null ? mat.plastic(gloves) : skinM
  const arm = sx => {
    const top = new THREE.Group(); top.position.set(sx * 0.2, 0.43, 0); spine.add(top)
    top.add(limb(0.29, 0.055, 0.045, sleeve))
    const mid = new THREE.Group(); mid.position.y = -0.29; top.add(mid)
    mid.add(mesh(new THREE.SphereGeometry(jacket ? 0.056 : 0.046, 12, 8), jacket ? mat.cloth(0x14171c) : sleeve))   // elbow (pad on jackets)
    mid.add(limb(0.26, 0.045, 0.036, fore))
    const wrist = new THREE.Group(); wrist.position.y = -0.26; mid.add(wrist)
    if (gloves != null) wrist.add(roundBox(0.075, 0.095, 0.1, 0.03, handM, { y: -0.04 }))
    else {   // relaxed hand: flat palm facing the thigh, curled fingers, thumb forward
      wrist.add(roundBox(0.036, 0.08, 0.072, 0.014, skinM, { y: -0.04 }))
      wrist.add(roundBox(0.03, 0.06, 0.066, 0.012, skinM, { x: sx * 0.006, y: -0.098, rz: -sx * 0.35 }))
      wrist.add(mesh(new THREE.CylinderGeometry(0.011, 0.009, 0.05, 8), skinM, { x: sx * 0.008, y: -0.05, z: -0.042, rx: 0.55 }))
    }
    if (gloves != null) wrist.add(mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.06, 10), handM, { y: 0.01 }))   // gauntlet
    return [top, mid, wrist]
  }
  const leg = sx => {
    const top = new THREE.Group(); top.position.set(sx * 0.1, hipY - 0.04, 0); root.add(top)
    top.add(limb(0.45, 0.085, 0.062, legM))
    const mid = new THREE.Group(); mid.position.y = -0.45; top.add(mid)
    mid.add(mesh(new THREE.SphereGeometry(0.064, 12, 8), legM))
    mid.add(limb(0.43, 0.062, 0.048, legM))
    const ankle = new THREE.Group(); ankle.position.y = -0.43; mid.add(ankle)
    ankle.add(roundBox(0.1, 0.08, 0.26, 0.035, mat.plastic(shoes), { y: -0.035, z: -0.06 }))
    ankle.add(mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.08, 10), mat.plastic(shoes), { y: 0.0 }))   // shoe collar / boot top
    return [top, mid, ankle]
  }
  const [armL, elbowL, wristL] = arm(-1), [armR, elbowR, wristR] = arm(1)
  const [legL, kneeL, ankleL] = leg(-1), [legR, kneeR, ankleR] = leg(1)
  if (!seated) dressUp(root, spine, hipY, { outfit, drape, border, shirt, dress })
  return { root, parts: { spine, torso: spine, head, armL, armR, elbowL, elbowR, wristL, wristR, legL, legR, kneeL, kneeR, ankleL, ankleR } }
}


// ---------- faces, hair, clothes ----------
function face(head, skin, hair, { moustache, bindi }) {
  const skinM = mat.skin(skin), dark = mat.matte(0x120c0a), hairM = mat.matte(hair)
  const lip = mat.skin(new THREE.Color(skin).multiplyScalar(0.68).getHex())
  for (const sx of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.017, 12, 8), mat.skin(0xefe8dc), { x: sx * 0.037, y: 0.112, z: -0.097, shadow: false })
    eye.scale.set(1, 0.72, 0.6); head.add(eye)
    head.add(mesh(new THREE.SphereGeometry(0.0095, 10, 8), dark, { x: sx * 0.037, y: 0.112, z: -0.105, shadow: false }))
    head.add(roundBox(0.042, 0.01, 0.014, 0.004, hairM, { x: sx * 0.038, y: 0.141, z: -0.104, rz: sx * 0.12, shadow: false }))
    const ear = mesh(new THREE.SphereGeometry(0.028, 10, 8), skinM, { x: sx * 0.099, y: 0.1, z: 0.005 })
    ear.scale.set(0.42, 1, 0.75); head.add(ear)
  }
  const nose = mesh(new THREE.SphereGeometry(0.019, 10, 8), skinM, { y: 0.085, z: -0.113 }); nose.scale.set(0.85, 1.25, 1); head.add(nose)
  const chin = mesh(new THREE.SphereGeometry(0.058, 14, 10), skinM, { y: 0.035, z: -0.052 }); chin.scale.set(1.05, 0.9, 1); head.add(chin)
  head.add(roundBox(0.04, 0.011, 0.012, 0.004, lip, { y: 0.054, z: -0.102, shadow: false }))
  if (moustache) head.add(roundBox(0.056, 0.014, 0.016, 0.006, hairM, { y: 0.069, z: -0.107, shadow: false }))
  if (bindi) head.add(mesh(new THREE.CircleGeometry(0.0075, 12), mat.paint(0xc0102a, { rough: 0.4 }), { y: 0.142, z: -0.1065, ry: Math.PI, shadow: false }))
}

function hairOn(head, hair, style) {
  const hm = mat.matte(hair)
  if (style === 'long') {
    const cap = mesh(new THREE.SphereGeometry(0.114, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hm, { y: 0.115, rx: 0.5 })
    cap.scale.set(0.97, 1.08, 1.08); head.add(cap)
    const back = mesh(new THREE.SphereGeometry(0.113, 18, 12, Math.PI * -0.35, Math.PI * 0.7, Math.PI * 0.4, Math.PI * 0.4), hm, { y: 0.11 })
    back.scale.set(0.97, 1.12, 1.08); head.add(back)                                               // covers the back of the head
    head.add(mesh(new THREE.SphereGeometry(0.052, 14, 10), hm, { y: 0.055, z: 0.115 }))              // bun at the nape
    const jasmine = mat.matte(0xf6f3ea)
    for (let i = 0; i < 9; i++) {   // jasmine flowers strung under the bun, a few trailing down
      const a = Math.PI * (1.15 + i * 0.09)
      head.add(mesh(new THREE.SphereGeometry(0.011, 6, 5), jasmine, { x: Math.cos(a) * 0.05, y: 0.055 + Math.sin(a) * 0.045, z: 0.15 }))
    }
    for (let i = 0; i < 4; i++) head.add(mesh(new THREE.SphereGeometry(0.01, 6, 5), jasmine, { x: 0.035, y: 0.0 - i * 0.022, z: 0.14 - i * 0.004 }))
    head.add(mesh(new THREE.BoxGeometry(0.004, 0.003, 0.1), mat.skin(0x9a6a48), { y: 0.232, z: -0.02, shadow: false }))   // parting
  } else {
    const cap = mesh(new THREE.SphereGeometry(0.113, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hm, { y: 0.122, rx: 0.42 })
    cap.scale.set(0.97, 1.06, 1.08); head.add(cap)
    for (const sx of [-1, 1]) head.add(roundBox(0.012, 0.05, 0.03, 0.005, hm, { x: sx * 0.1, y: 0.135, z: -0.015 }))   // sideburns
  }
}

// A flat cloth strip along a curve, its width laid across the body surface.
export function ribbon(points, width, material, offset = 0) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)))
  const N = 48, pos = [], uv = [], idx = []
  const out = new THREE.Vector3(), side = new THREE.Vector3()
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = curve.getPoint(t), tan = curve.getTangent(t)
    out.set(p.x, Math.max(0, p.y - 0.42) * 6, p.z).normalize()   // over the shoulders "outward" turns upward
    side.crossVectors(tan, out).normalize()
    for (const k of [offset + width / 2, offset - width / 2]) pos.push(p.x + side.x * k, p.y + side.y * k, p.z + side.z * k)
    uv.push(0, t, 1, t)
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx); g.computeVertexNormals()
  return mesh(g, material)
}
const clothDS = hex => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.78, side: THREE.DoubleSide })
const silk = hex => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.5, sheen: 1, sheenColor: 0xffffff, sheenRoughness: 0.4, side: THREE.DoubleSide })

function lathe(profile, material, { segs = 40, phi0 = 0, phiL = Math.PI * 2, zScale = 0.78, pleats = 0, top, bottom } = {}) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs, phi0, phiL)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i)
    if (pleats) {   // knife pleats down the front, deeper toward the hem
      const phi = Math.atan2(x, z), t = THREE.MathUtils.clamp((top - p.getY(i)) / (top - bottom), 0, 1)
      if (Math.cos(phi) < -0.55) { const f = 1 + pleats * t * Math.abs(Math.sin(phi * 18)); x *= f; z *= f }
    }
    p.setXYZ(i, x, p.getY(i), z * zScale)
  }
  g.computeVertexNormals()
  return mesh(g, material)
}

function dressUp(root, spine, hipY, { outfit, drape, border, shirt, dress }) {
  if (outfit === 'sari') {
    const m = silk(drape), b = silk(border)
    const top = hipY + 0.07
    root.add(lathe([[0.168, top], [0.172, hipY - 0.1], [0.195, 0.55], [0.225, 0.18], [0.235, 0.05], [0.232, 0.035]], m, { pleats: 0.09, top, bottom: 0.05 }))
    const hem = mesh(new THREE.TorusGeometry(0.236, 0.014, 6, 40), b, { y: 0.06, rx: Math.PI / 2 }); hem.scale.set(1, 0.78, 1); root.add(hem)
    // pallu: from the right hip across the chest, over the left shoulder, down the back
    const path = [[0.13, 0.02, -0.125], [0.03, 0.22, -0.13], [-0.1, 0.4, -0.115], [-0.17, 0.53, -0.02], [-0.15, 0.45, 0.115], [-0.12, 0.15, 0.14], [-0.1, -0.3, 0.165]]
    spine.add(ribbon(path, 0.2, m))
    spine.add(ribbon(path, 0.03, b, -0.11))
    spine.add(ribbon(path.map(([x, y, z]) => [x * 1.01, y, z * 1.01]), 0.025, b, 0.1))
  } else if (outfit === 'kurta' || outfit === 'salwar') {
    const k = clothDS(shirt), len = outfit === 'salwar' ? 0.62 : 0.5
    const prof = [[0.165, hipY + 0.06], [0.175, hipY - 0.1], [0.2, hipY - len * 0.6], [0.225, hipY - len]]
    root.add(lathe(prof, k, { phi0: Math.PI * 0.6, phiL: Math.PI * 0.8, zScale: 0.75 }))   // front panel
    root.add(lathe(prof, k, { phi0: -Math.PI * 0.4, phiL: Math.PI * 0.8, zScale: 0.75 }))  // back panel (side slits between)
    if (outfit === 'salwar') {   // dupatta round the neck, both ends hanging behind
      const d = silk(dress ?? drape)
      spine.add(ribbon([[-0.15, -0.05, 0.14], [-0.165, 0.3, 0.125], [-0.15, 0.51, 0.03], [-0.07, 0.46, -0.105], [0, 0.4, -0.125], [0.07, 0.46, -0.105], [0.15, 0.51, 0.03], [0.165, 0.3, 0.125], [0.15, -0.05, 0.14]], 0.13, d))
    }
  } else {   // shirt: belt, placket, pocket
    const belt = new THREE.TorusGeometry(0.151, 0.014, 6, 28); belt.rotateX(Math.PI / 2)
    const bm = mesh(belt, mat.plastic(0x2a1d14), { y: 0.02 }); bm.scale.set(1.08, 1, 0.66); spine.add(bm)
    spine.add(roundBox(0.035, 0.03, 0.01, 0.004, mat.chrome(), { y: 0.02, z: -0.104, shadow: false }))
    spine.add(mesh(new THREE.BoxGeometry(0.018, 0.42, 0.006), mat.cloth(new THREE.Color(shirt).multiplyScalar(0.8).getHex()), { y: 0.27, z: -0.116, rx: -0.06, shadow: false }))
    spine.add(roundBox(0.07, 0.07, 0.008, 0.004, mat.cloth(new THREE.Color(shirt).multiplyScalar(0.85).getHex()), { x: -0.08, y: 0.36, z: -0.12, rx: -0.12, shadow: false }))
  }
}

// Full-face helmet on a head group (skull centre at y 0.1).
function helmetOn(head, color, accent) {
  const shell = mat.paint(color, { rough: 0.2, metal: 0.05, coat: 1 })
  const acc = mat.paint(accent, { rough: 0.25, metal: 0.1 })
  const blk = mat.plastic(0x15171a)
  const S = (o) => { o.scale.set(1, 1.02, 1.14); return o }
  head.add(S(mesh(new THREE.SphereGeometry(0.152, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.72), shell, { y: 0.115 })))
  const chin = new THREE.TorusGeometry(0.128, 0.042, 10, 24, Math.PI * 0.8)
  chin.rotateZ(-Math.PI / 2 - Math.PI * 0.4); chin.rotateX(Math.PI / 2)
  head.add(S(mesh(chin, shell, { y: 0.03 })))
  head.add(S(mesh(new THREE.SphereGeometry(0.156, 22, 10, Math.PI * 1.2, Math.PI * 0.6, Math.PI * 0.34, Math.PI * 0.24), mat.glass(), { y: 0.115 })))
  const roll = mesh(new THREE.TorusGeometry(0.1, 0.022, 8, 28), blk, { y: 0.025, rx: Math.PI / 2 }); roll.scale.set(1.0, 1.15, 1); head.add(roll)  // neck roll
  head.add(mesh(new THREE.CircleGeometry(0.1, 20), blk, { y: 0.02, rx: Math.PI / 2 }))
  for (const dx of [-0.035, 0, 0.035]) {   // centre stripe + pinstripes front to back over the crown
    const st = new THREE.TorusGeometry(0.1535, dx ? 0.004 : 0.013, 6, 36, Math.PI * 0.95)
    st.rotateZ(Math.PI * 0.03); st.rotateY(Math.PI / 2)
    head.add(S(mesh(st, dx ? mat.paint(0x15171a) : acc, { x: dx * 1.2, y: 0.115 })))
  }
  for (const sx of [-1, 1]) {
    head.add(roundBox(0.03, 0.018, 0.06, 0.008, blk, { x: sx * 0.05, y: 0.265, z: -0.06, rx: -0.3 }))   // top vents
    head.add(roundBox(0.035, 0.016, 0.018, 0.006, blk, { x: sx * 0.05, y: 0.17, z: 0.17, rx: 0.5 }))    // rear exhaust vents
    head.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 12), blk, { x: sx * 0.152, y: 0.105, z: -0.03, rz: Math.PI / 2 }))  // visor pivots
  }
  head.add(roundBox(0.12, 0.025, 0.05, 0.01, acc, { y: 0.215, z: 0.15, rx: 0.9 }))   // rear spoiler
}

// Two-bone IK. `target` and `pole` are in the frame of top.parent; `end` (optional) keeps that frame's orientation.
const _P = new THREE.Vector3(), _d = new THREE.Vector3(), _perp = new THREE.Vector3(), _E = new THREE.Vector3(), _T = new THREE.Vector3(), _q = new THREE.Quaternion()
export function solveLimb(top, mid, end, target, l1, l2, pole) {
  _P.copy(top.position)
  _d.copy(target).sub(_P)
  const dist = THREE.MathUtils.clamp(_d.length(), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3)
  _d.normalize()
  const cosA = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1), sinA = Math.sqrt(1 - cosA * cosA)
  _perp.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize()
  _E.copy(_P).addScaledVector(_d, l1 * cosA).addScaledVector(_perp, l1 * sinA)
  _T.copy(_P).addScaledVector(_d, dist)
  top.quaternion.setFromUnitVectors(DOWN, _E.clone().sub(_P).normalize())
  _q.copy(top.quaternion).invert()
  mid.quaternion.setFromUnitVectors(DOWN, _T.sub(_E).applyQuaternion(_q).normalize())
  if (end) end.quaternion.copy(top.quaternion).multiply(mid.quaternion).invert()
}

export function pose(p, { legs = 0, knees = 0, arms = 0, elbows = 0, spread = 0 } = {}) {
  p.legL.rotation.set(legs, 0, -spread); p.legR.rotation.set(legs, 0, spread)
  p.kneeL.rotation.set(knees, 0, 0); p.kneeR.rotation.set(knees, 0, 0)
  p.armL.rotation.set(arms, 0, 0); p.armR.rotation.set(arms, 0, 0)
  p.elbowL.rotation.set(elbows, 0, 0); p.elbowR.rotation.set(elbows, 0, 0)
  p.ankleL.rotation.set(-legs - knees, 0, 0); p.ankleR.rotation.set(-legs - knees, 0, 0)
}

// Round the ends of a body in plan view: x shrinks toward ±z ends (|z| beyond `start`), down to `minScale` at `end`.
export function pinchEnds(m, start, end, minScale) {
  const p = m.geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp((Math.abs(p.getZ(i) + m.position.z) - start) / (end - start), 0, 1)
    p.setX(i, p.getX(i) * (1 - (1 - minScale) * t * t))
  }
  p.needsUpdate = true
  m.geometry.computeVertexNormals()
  return m
}

// Fake sky reflection for dark glass: an additive gradient decal. `normal` faces out of the glass, `up` runs up the glass.
let reflTex = null
export function glassDecal(w, h, pos, normal, up, opacity = 0.5) {
  reflTex ??= canvasTexture(64, 256, (c, W, H) => {
    const g = c.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#9fc3e6'); g.addColorStop(0.42, '#e8eef2'); g.addColorStop(0.5, '#fff6e0')
    g.addColorStop(0.53, '#4a4038'); g.addColorStop(1, '#0c0a09')
    c.fillStyle = g; c.fillRect(0, 0, W, H)
  })
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
    map: reflTex, color: 0xffffff, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }))
  const n = normal.clone().normalize(), y = up.clone().addScaledVector(n, -up.dot(n)).normalize(), x = new THREE.Vector3().crossVectors(y, n)
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n))
  m.position.copy(pos)
  m.renderOrder = 2
  return m
}

// Merge every group's direct, childless mesh children that share a material into one mesh (fewer draw calls).
// Materials are kept by identity, so lamp switching still works.
export function mergeStatic(root) {
  const groups = []
  root.traverse(o => { if (!o.isMesh) groups.push(o) })
  for (const g of groups) {
    const buckets = new Map()
    for (const c of g.children) {
      if (!c.isMesh || c.children.length || c.renderOrder || c.material.transparent) continue
      const k = c.material.uuid + (c.castShadow ? 's' : 'n')
      if (!buckets.has(k)) buckets.set(k, [])
      buckets.get(k).push(c)
    }
    for (const list of buckets.values()) {
      if (list.length < 2) continue
      const geos = list.map(m => {
        m.updateMatrix()
        const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
        geo.applyMatrix4(m.matrix)
        return geo
      })
      const hasUv = geos.every(x => x.attributes.uv)
      const out = new THREE.BufferGeometry()
      for (const name of ['position', 'normal', ...(hasUv ? ['uv'] : [])]) {
        const size = geos[0].attributes[name].itemSize
        const arr = new Float32Array(geos.reduce((a, x) => a + x.attributes[name].count * size, 0))
        let off = 0
        for (const x of geos) { arr.set(x.attributes[name].array, off); off += x.attributes[name].array.length }
        out.setAttribute(name, new THREE.BufferAttribute(arr, size))
      }
      geos.forEach(x => x.dispose())
      const merged = new THREE.Mesh(out, list[0].material)
      merged.castShadow = list[0].castShadow; merged.receiveShadow = true
      for (const m of list) g.remove(m)
      g.add(merged)
    }
  }
  return root
}

// Extrude any THREE.Shape drawn in [forward, up] coordinates into a side-profile solid `width` wide.
export function shapeSolid(shape, width, material, { bevel = 0.05, x = 0, opts = {} } = {}) {
  const depth = Math.max(0.01, width - 2 * bevel)
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 3, curveSegments: 10 })
  g.rotateY(Math.PI / 2)
  g.translate(-depth / 2 + x, 0, 0)
  return mesh(g, material, opts)
}

// Bottom edge with wheel arches cut out, for side profiles traced rear → top → front → bottom.
// Call after the outline reaches the front-bottom corner; walks back to the rear along y = `bottom`.
export function archedBottom(shape, front, rear, bottom, arches, archR) {
  shape.lineTo(front, bottom)
  for (const c of [...arches].sort((a, b) => b - a)) {   // front-most arch first
    shape.lineTo(c + archR, bottom)
    shape.absarc(c, bottom, archR, 0, Math.PI, false)
  }
  shape.lineTo(rear, bottom)
}
