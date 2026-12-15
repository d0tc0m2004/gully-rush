// Indian goods truck (Tata LPT style): painted cab, wooden body, tarp, "HORN OK PLEASE". Footprint 8.0 x 2.4 m. Owner: Opus.
import { THREE, mat, mesh, roundBox, profileSolid, wheel, lampMat, plate, canvasTexture, signTexture, pick } from './kit.js'

const W = 2.4, R = 0.5

function woodTexture() {
  return canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#8a5a2b'; c.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 32) {
      c.fillStyle = y % 64 ? '#7a4d22' : '#94622f'; c.fillRect(0, y, w, 30)
      c.fillStyle = '#3d2410'; c.fillRect(0, y + 30, w, 2)
    }
    for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(40,20,5,0.18)'; c.fillRect(Math.random() * w, Math.random() * h, 30 + Math.random() * 60, 1) }
    c.fillStyle = '#c8a01a'; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6)
  })
}
function rearArt() {
  return canvasTexture(512, 256, (c, w, h) => {
    c.fillStyle = '#f2c21b'; c.fillRect(0, 0, w, h)
    c.strokeStyle = '#c41e3a'; c.lineWidth = 14; c.strokeRect(10, 10, w - 20, h - 20)
    c.fillStyle = '#1b5e20'; c.beginPath()
    for (let i = 0; i < 12; i++) { c.moveTo(30 + i * 40, 26); c.arc(30 + i * 40, 26, 9, 0, Math.PI * 2) }
    c.fill()
    c.fillStyle = '#c41e3a'; c.font = 'bold 66px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText('HORN OK', w / 2, 100); c.fillText('PLEASE', w / 2, 170)
    c.fillStyle = '#1a237e'; c.font = 'bold 24px Arial'; c.fillText('USE DIPPER AT NIGHT', w / 2, 222)
  })
}

export function make(id) {
  const root = new THREE.Group()
  const cabPaint = mat.paint(pick(id, [0xe96a12, 0xf2c21b, 0x1d4e9e, 0xc41e3a]), { rough: 0.45, metal: 0.15, coat: 0.6 })
  const trim = mat.plastic(0x16181b)

  // chassis
  root.add(mesh(new THREE.BoxGeometry(0.9, 0.22, 7.7), mat.dark(), { y: 0.78, z: 0.1 }))
  // cab
  root.add(profileSolid([[1.9, 0.75], [1.9, 2.8], [2.25, 2.98], [3.55, 2.98], [3.82, 2.7], [3.95, 1.55], [4.0, 0.75]], W - 0.05, cabPaint, { bevel: 0.1, round: 0.35 }))
  root.add(roundBox(W - 0.1, 0.22, 0.5, 0.08, mat.paint(0xf2c21b, { rough: 0.4 }), { y: 3.06, z: -3.3 }))   // painted crest
  root.add(roundBox(W - 0.35, 0.78, 0.05, 0.08, mat.glass(), { y: 2.2, z: -3.98, rx: 0.1 }))                 // windscreen
  root.add(mesh(new THREE.BoxGeometry(0.05, 0.8, 0.04), cabPaint, { y: 2.2, z: -4.0, rx: 0.1 }))
  for (const sx of [-1, 1]) {
    root.add(mesh(new THREE.PlaneGeometry(1.0, 0.62), mat.glass(), { x: sx * (W / 2 + 0.008), y: 2.28, z: -2.95, ry: sx * Math.PI / 2, shadow: false }))
    root.add(mesh(new THREE.BoxGeometry(0.01, 1.4, 0.01), mat.plastic(0x101010), { x: sx * (W / 2 + 0.008), y: 1.55, z: -2.35 }))   // door seam
    const m = new THREE.Group(); m.position.set(sx * (W / 2 + 0.08), 2.25, -3.75)
    m.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 6), trim, { x: -sx * 0.05, rz: sx * Math.PI / 2 }))
    m.add(roundBox(0.1, 0.34, 0.05, 0.03, trim))
    root.add(m)
    // fuel / battery box and steps
    root.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.9, 18), mat.chrome(), { x: sx * 0.95, y: 0.82, z: -0.9, rx: Math.PI / 2 }))
    root.add(roundBox(0.3, 0.08, 0.45, 0.02, trim, { x: sx * (W / 2 - 0.12), y: 0.55, z: -2.6 }))
  }
  // grille, bumper, lamps
  root.add(roundBox(1.3, 0.55, 0.06, 0.04, trim, { y: 1.18, z: -4.06 }))
  for (let i = 0; i < 5; i++) root.add(mesh(new THREE.BoxGeometry(1.2, 0.03, 0.03), mat.chrome(), { y: 0.98 + i * 0.1, z: -4.1 }))
  root.add(roundBox(W, 0.28, 0.2, 0.06, mat.paint(0x1a1a1a, { rough: 0.5, metal: 0.4 }), { y: 0.68, z: -4.02 }))
  const head = lampMat(0xfff2d4, 0.35), tail = lampMat(0xff1f1f, 0.05)
  const indL = lampMat(0xffa21a, 0.06), indR = lampMat(0xffa21a, 0.06)
  for (const sx of [-1, 1]) {
    root.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 20), head, { x: sx * 0.92, y: 1.2, z: -4.07, rx: Math.PI / 2 }))
    root.add(mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 20), mat.chrome(), { x: sx * 0.92, y: 1.2, z: -4.11 }))
    root.add(roundBox(0.14, 0.1, 0.05, 0.03, sx < 0 ? indL : indR, { x: sx * 0.92, y: 0.95, z: -4.07 }))
  }

  // wooden load body and tarp
  const wood = woodTexture()
  const woodM = wood ? new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85 }) : mat.matte(0x8a5a2b)
  root.add(mesh(new THREE.BoxGeometry(W, 0.14, 5.85), mat.dark(), { y: 1.0, z: 1.0 }))
  for (const sx of [-1, 1]) root.add(mesh(new THREE.BoxGeometry(0.07, 1.25, 5.85), woodM, { x: sx * (W / 2 - 0.035), y: 1.7, z: 1.0 }))
  root.add(mesh(new THREE.BoxGeometry(W, 1.4, 0.07), woodM, { y: 1.75, z: -1.88 }))
  const tarp = mesh(new THREE.CylinderGeometry(1.2, 1.2, 5.6, 24, 1, false, Math.PI / 2, Math.PI), mat.cloth(pick(id, [0x2e6b3f, 0x24508a, 0x3a3f46], 2)), { y: 2.3, z: 1.0, rx: Math.PI / 2 })
  tarp.scale.set(1, 1, 0.55)
  root.add(tarp)
  for (let i = 0; i < 6; i++) {   // tie-down ropes over the tarp
    const rope = mesh(new THREE.TorusGeometry(1.205, 0.012, 4, 24, Math.PI), mat.matte(0xd8c9a0), { y: 2.3, z: -1.4 + i * 0.95 })
    rope.scale.set(1, 0.55, 1)
    root.add(rope)
  }
  // rear tailgate art
  const art = rearArt()
  root.add(mesh(new THREE.BoxGeometry(W, 1.25, 0.07), woodM, { y: 1.7, z: 3.94 }))
  root.add(mesh(new THREE.PlaneGeometry(1.7, 0.85), art ? new THREE.MeshStandardMaterial({ map: art, roughness: 0.7 }) : mat.matte(0xf2c21b), { y: 1.75, z: 3.98, shadow: false }))
  root.add(roundBox(W, 0.16, 0.14, 0.04, mat.paint(0x1a1a1a, { rough: 0.5, metal: 0.4 }), { y: 0.72, z: 3.98 }))
  for (const sx of [-1, 1]) {
    root.add(roundBox(0.2, 0.14, 0.05, 0.04, tail, { x: sx * 0.95, y: 0.95, z: 4.0 }))
    root.add(roundBox(0.14, 0.1, 0.05, 0.03, sx < 0 ? indL : indR, { x: sx * 0.68, y: 0.95, z: 4.0 }))
    root.add(mesh(new THREE.BoxGeometry(0.4, 0.5, 0.02), mat.rubber(), { x: sx * 0.85, y: 0.4, z: 2.95 }))   // mud flaps
  }
  const pr = plate(id, { commercial: true }); pr.position.set(0, 0.95, 4.0); root.add(pr)
  const pf = plate(id, { commercial: true }); pf.position.set(0, 0.68, -4.13); pf.rotation.y = Math.PI; root.add(pf)

  const wheels = [], steer = []
  for (const sx of [-1, 1]) {
    const f = wheel(R, 0.28, { x: sx * 1.02, z: -2.85, rimColor: 0xb43a2a, spokes: 6 })
    root.add(f.pivot); wheels.push(f); steer.push(f.pivot)
    for (const dx of [1.02, 0.72]) { const r = wheel(R, 0.28, { x: sx * dx, z: 2.3, rimColor: 0xb43a2a, spokes: 6 }); root.add(r.pivot); wheels.push(r) }
  }
  return { root, wheels, steer, lamps: { head: [head], tail: [tail], brake: [tail], indL: [indL], indR: [indR] } }
}
