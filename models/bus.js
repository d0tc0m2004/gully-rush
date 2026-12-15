// City bus (BMTC / BEST style). Footprint 11.0 x 2.5 m. Owner: Opus.
import { THREE, mat, mesh, roundBox, shapeSolid, archedBottom, wheel, lampMat, plate, canvasTexture, glassDecal, pick, hash } from './kit.js'

// Dot-matrix LED route board (amber on black); emissive so it reads in any light.
function ledBoard(route, dest, w, h) {
  const tex = canvasTexture(w, h, (c, W, H) => {
    c.fillStyle = '#080706'; c.fillRect(0, 0, W, H)
    c.fillStyle = '#ffab2e'; c.textBaseline = 'middle'
    c.font = `bold ${Math.round(H * 0.78)}px "Arial Black", Arial, sans-serif`; c.textAlign = 'left'
    c.fillText(route, W * 0.03, H * 0.54)
    if (dest) { c.font = `bold ${Math.round(H * 0.42)}px Arial, sans-serif`; c.textAlign = 'right'; c.fillText(dest, W * 0.97, H * 0.54, W * 0.55) }
    c.fillStyle = 'rgba(8,7,6,0.55)'   // LED grid
    for (let x = 0; x < W; x += 4) c.fillRect(x, 0, 1.4, H)
    for (let y = 0; y < H; y += 4) c.fillRect(0, y, W, 1.4)
  })
  return tex ? new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.1, roughness: 0.3 }) : mat.dark()
}
function textPanel(lines, { bg, fg, w = 1024, h = 128, font = 'bold 72px Arial' }) {
  const tex = canvasTexture(w, h, (c, W, H) => {
    if (bg) { c.fillStyle = bg; c.fillRect(0, 0, W, H) }
    c.fillStyle = fg; c.textBaseline = 'middle'; c.textAlign = 'center'
    lines.forEach((t, i) => { c.font = i ? font.replace(/\d+px/, m => Math.round(parseInt(m) * 0.6) + 'px') : font; c.fillText(t, W / 2, (H / (lines.length + 1)) * (i + 1), W - 20) })
  })
  return new THREE.MeshStandardMaterial({ map: tex, transparent: !bg, roughness: 0.5 })
}
function chevrons() {
  const tex = canvasTexture(512, 64, (c, W, H) => {
    c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, W, H)
    c.fillStyle = '#d0141e'
    for (let x = -H; x < W + H; x += 64) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + 32, H); c.lineTo(x + 32 + H, 0); c.lineTo(x + H, 0); c.fill() }
  })
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.2 })
}

const L = 11, W = 2.5, H = 3.1, R = 0.5, FA = 3.7, RA = -2.7   // axle positions as "forward" coordinates

export function make(id) {
  const root = new THREE.Group()
  const accent = mat.paint(pick(id, [0x1f5aa6, 0xb3241e, 0x2f7d32, 0x1f5aa6]), { rough: 0.4, metal: 0.2, coat: 0.6 })
  const white = mat.paint(0xeeeae0, { rough: 0.45, metal: 0.1, coat: 0.5 })
  const trim = mat.plastic(0x1a1c1f)
  const xs = W / 2 + 0.03
  const seal = mat.plastic(0x101112)
  const fleet = 4000 + hash(id) % 900

  // lower body with wheel arches
  const s = new THREE.Shape()
  s.moveTo(-5.45, 0.42)
  s.lineTo(-5.5, 0.62); s.lineTo(-5.5, 1.55); s.lineTo(5.52, 1.55); s.lineTo(5.52, 0.62); s.lineTo(5.45, 0.42)
  archedBottom(s, 5.4, -5.4, 0.42, [FA, RA], R + 0.09)
  root.add(shapeSolid(s, W, accent, { bevel: 0.08 }))
  // upper body (white) with a rounded roof
  root.add(roundBox(W + 0.02, H - 1.5, L + 0.12, 0.16, white, { y: 1.5 + (H - 1.5) / 2 }))
  root.add(roundBox(W + 0.04, 0.1, L + 0.16, 0.04, accent, { y: 1.58 }))            // belt stripe
  root.add(roundBox(1.4, 0.24, 2.6, 0.08, mat.plastic(0xc9cdd2), { y: H + 0.1, z: -0.6 }))   // roof AC pod

  // side windows: dark glass band broken by pillars, doors on the left (kerb) side
  for (const sx of [-1, 1]) {
    const glass = mesh(new THREE.PlaneGeometry(L - 1.0, 0.95), mat.glass(), { x: sx * (xs + 0.012), y: 2.3, z: 0.1, ry: sx * Math.PI / 2, shadow: false })
    root.add(glass)
    for (let u = -5.0; u <= 4.8; u += 1.22) root.add(mesh(new THREE.BoxGeometry(0.035, 0.98, 0.09), seal, { x: sx * (xs + 0.02), y: 2.3, z: -u }))   // rubber seals between panes
    for (const y of [1.81, 2.79]) root.add(mesh(new THREE.BoxGeometry(0.035, 0.035, L - 1.0), seal, { x: sx * (xs + 0.02), y, z: 0.1 }))
    root.add(mesh(new THREE.BoxGeometry(0.03, 0.06, L - 1.0), mat.chrome(), { x: sx * (xs + 0.02), y: 1.8, z: 0.1 }))   // window rail
  }
  for (const [u0, u1] of [[4.35, 5.35], [-0.35, 0.75]]) {   // doors: front and middle, left side
    const c = (u0 + u1) / 2, w = u1 - u0
    root.add(mesh(new THREE.BoxGeometry(0.04, 2.35, w), mat.glass(), { x: -(xs + 0.015), y: 1.62, z: -c }))
    root.add(mesh(new THREE.BoxGeometry(0.05, 2.4, 0.06), mat.dark(), { x: -(xs + 0.03), y: 1.62, z: -c }))
    for (const e of [u0, u1]) root.add(mesh(new THREE.BoxGeometry(0.05, 2.4, 0.06), mat.dark(), { x: -(xs + 0.03), y: 1.62, z: -e }))
  }

  // front: big windscreen, route board, bumper, lamps
  const fz = -(L / 2 + 0.07)
  root.add(roundBox(W - 0.22, 1.25, 0.05, 0.1, mat.glass(), { y: 2.1, z: fz - 0.02 }))
  root.add(mesh(new THREE.BoxGeometry(0.06, 1.25, 0.04), trim, { y: 2.1, z: fz - 0.05 }))   // centre divider
root.add(mesh(new THREE.PlaneGeometry(2.0, 0.3), ledBoard('335E', 'MARKET ROAD', 768, 116), { y: 2.88, z: fz - 0.04, ry: Math.PI, shadow: false }))
  root.add(mesh(new THREE.PlaneGeometry(0.9, 0.26), ledBoard('335E', '', 384, 112), { x: -(xs + 0.03), y: 2.95, z: -4.0, ry: -Math.PI / 2, shadow: false }))   // kerb-side route board
  // fleet markings on both sides of the lower panel
  for (const sx of [-1, 1]) {
    root.add(mesh(new THREE.PlaneGeometry(3.4, 0.42), textPanel(['नगर बस सेवा  •  CITY BUS'], { fg: '#fff9e6', w: 1024, h: 128, font: 'bold 70px Arial' }), { x: sx * (W / 2 + 0.006), y: 1.02, z: 0.9, ry: sx * Math.PI / 2, shadow: false }))
    root.add(mesh(new THREE.PlaneGeometry(0.5, 0.2), textPanel([String(fleet)], { fg: '#fff9e6', w: 256, h: 100, font: 'bold 80px Arial' }), { x: sx * (W / 2 + 0.006), y: 1.3, z: -3.0, ry: sx * Math.PI / 2, shadow: false }))
  }
  root.add(roundBox(W + 0.04, 0.3, 0.2, 0.08, trim, { y: 0.55, z: fz }))
  for (const sx of [-1, 1]) {
    const wiper = mesh(new THREE.BoxGeometry(0.7, 0.02, 0.02), trim, { x: sx * 0.45, y: 1.55, z: fz - 0.06, rz: sx * 0.5 })
    root.add(wiper)
    const mirror = new THREE.Group(); mirror.position.set(sx * (W / 2 + 0.07), 2.3, fz + 0.15)
    mirror.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 6), trim, { x: -sx * 0.06, y: 0.12, rz: sx * 1.1 }))
    mirror.add(roundBox(0.1, 0.32, 0.06, 0.03, trim, { y: -0.08 }))
    root.add(mirror)
  }
  const head = lampMat(0xfff2d4, 0.35), tail = lampMat(0xff1f1f, 0.05), brake = lampMat(0xff2020, 0.02), rev = lampMat(0xffffff, 0.02)
  const indL = lampMat(0xffa21a, 0.06), indR = lampMat(0xffa21a, 0.06)
  for (const sx of [-1, 1]) {
    root.add(roundBox(0.34, 0.16, 0.06, 0.06, head, { x: sx * 0.88, y: 0.92, z: fz - 0.02 }))
    root.add(roundBox(0.14, 0.12, 0.06, 0.04, sx < 0 ? indL : indR, { x: sx * 1.12, y: 0.92, z: fz - 0.02 }))
    // rear corner stack in a black housing: amber turn (top), red brake, red tail, white reverse
    const rz = -fz + 0.03, ind = sx < 0 ? indL : indR
    root.add(roundBox(0.3, 1.02, 0.06, 0.06, seal, { x: sx * 1.02, y: 1.14, z: rz }))
    for (const [y, m, r] of [[1.52, ind, 0.115], [1.24, brake, 0.115], [0.98, tail, 0.09], [0.76, rev, 0.07]]) {
      root.add(mesh(new THREE.CylinderGeometry(r, r, 0.05, 24), m, { x: sx * 1.02, y, z: rz + 0.03, rx: Math.PI / 2 }))
      root.add(mesh(new THREE.TorusGeometry(r + 0.008, 0.012, 6, 24), mat.chrome(), { x: sx * 1.02, y, z: rz + 0.055 }))
    }
    // amber side markers along the body flash with the indicator; front corner repeater is large
    for (const z of [-4.6, -1.6, 1.4, 4.4]) root.add(roundBox(0.05, 0.09, 0.2, 0.02, ind, { x: sx * (xs - 0.01), y: 0.72, z }))
    root.add(roundBox(0.06, 0.16, 0.28, 0.03, ind, { x: sx * (xs + 0.02), y: 1.15, z: -4.9 }))
  }
  // rear: sealed two-pane window, LED route board, high brake bar, fleet text, engine louvres, chevron bumper
  const rz0 = -fz + 0.02
  root.add(roundBox(W - 0.5, 0.92, 0.05, 0.1, seal, { y: 2.33, z: rz0 }))
  root.add(roundBox(W - 0.62, 0.8, 0.05, 0.08, mat.glass(), { y: 2.33, z: rz0 + 0.012 }))
  root.add(mesh(new THREE.BoxGeometry(0.05, 0.8, 0.03), seal, { y: 2.33, z: rz0 + 0.04 }))
  root.add(glassDecal(W - 0.7, 0.74, new THREE.Vector3(0, 2.33, rz0 + 0.045), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), 0.45))
  root.add(mesh(new THREE.PlaneGeometry(1.25, 0.22), ledBoard('335E', 'MARKET RD', 640, 112), { y: 2.94, z: rz0 + 0.03, shadow: false }))
  root.add(roundBox(0.9, 0.05, 0.05, 0.02, brake, { y: 3.07, z: rz0 + 0.02 }))                                   // high-level brake bar
  root.add(mesh(new THREE.PlaneGeometry(1.5, 0.22), textPanel(['नगर बस सेवा  ' + fleet], { fg: '#1d2a3a', w: 1024, h: 150, font: 'bold 96px Arial' }), { y: 1.72, z: rz0 + 0.02, shadow: false }))
  root.add(roundBox(1.36, 0.46, 0.04, 0.05, seal, { y: 1.18, z: rz0 }))                                          // engine louvre grille
  for (let i = 0; i < 7; i++) root.add(mesh(new THREE.BoxGeometry(1.24, 0.03, 0.05), mat.paint(0x3a3e44, { rough: 0.5, metal: 0.6 }), { y: 0.99 + i * 0.062, z: rz0 + 0.03, rx: -0.5 }))
  root.add(roundBox(W + 0.04, 0.3, 0.2, 0.08, trim, { y: 0.55, z: -fz }))
  root.add(mesh(new THREE.PlaneGeometry(W - 0.1, 0.16), chevrons(), { y: 0.55, z: -fz + 0.105, shadow: false }))
  const pr = plate(id, { commercial: true }); pr.position.set(0, 0.82, -fz + 0.05); root.add(pr)
  const pf = plate(id, { commercial: true }); pf.position.set(0, 0.56, fz - 0.11); pf.rotation.y = Math.PI; root.add(pf)

  const wheels = [], steer = []
  for (const [u, front] of [[FA, true], [RA, false]]) {
    for (const sx of [-1, 1]) {
      const w = wheel(R, 0.3, { x: sx * (W / 2 - 0.24), z: -u, rimColor: 0x9aa0a6, spokes: 8 })
      root.add(w.pivot); wheels.push(w); if (front) steer.push(w.pivot)
    }
    root.add(mesh(new THREE.CylinderGeometry(R + 0.08, R + 0.08, W - 0.3, 20, 1, false, 0, Math.PI), mat.matte(0x0a0a0a), { y: 0.42, z: -u, rz: Math.PI / 2, shadow: false }))
  }
  return { root, wheels, steer, lamps: { head: [head], tail: [tail], brake: [brake, tail], indL: [indL], indR: [indR] } }
}
