// Hatchback (Swift / i20 class). Footprint 4.2 x 1.75 m. Owner: Opus.
import { THREE, mat, mesh, roundBox, profileSolid, shapeSolid, archedBottom, wheel, lampMat, plate, pick, pinchEnds, glassDecal } from './kit.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const round = m => pinchEnds(m, 1.5, 2.28, 0.82)   // rounds the corners in plan view
import { make as crossover } from './crossover.js'
// Body by id: 'carB' and ids starting with 'suv' are the compact crossover; everything else the hatchback.
export const isCrossover = id => id === 'carB' || /^suv/i.test(id)

const PAINTS = [0xf2f2ee, 0xf2f2ee, 0xb7bcc2, 0xb7bcc2, 0x9c1b1f, 0x1f4e8c, 0x52575d, 0x5a1424, 0xc9b593, 0x2d6b5a]
const L = 4.2, W = 1.75, R = 0.31, AXLE = 1.3

export function make(id) {
  if (isCrossover(id)) return crossover(id)
  const root = new THREE.Group()
  const paintHex = pick(id, PAINTS)
  const paint = mat.paint(paintHex)
  const trim = mat.plastic(0x16181b)

  // --- body: side profile, rear → roof line of the lower body → nose → arched bottom
  const s = new THREE.Shape()
  s.moveTo(-2.06, 0.34)
  s.quadraticCurveTo(-2.13, 0.50, -2.11, 0.70)
  s.lineTo(-2.07, 1.00)
  s.quadraticCurveTo(-2.0, 1.05, -1.75, 1.05)
  s.lineTo(0.88, 1.00)
  s.quadraticCurveTo(1.25, 0.97, 1.62, 0.90)
  s.quadraticCurveTo(2.02, 0.82, 2.09, 0.66)
  s.quadraticCurveTo(2.14, 0.48, 2.04, 0.33)
  archedBottom(s, 1.95, -1.98, 0.30, [AXLE, -AXLE], R + 0.06)
  s.quadraticCurveTo(-2.04, 0.30, -2.06, 0.34)
  root.add(round(shapeSolid(s, W, paint, { bevel: 0.1 })))

  // --- greenhouse (dark glass) and roof
  root.add(round(profileSolid([[-1.98, 0.99], [-1.84, 1.34], [-1.52, 1.46], [0.08, 1.48], [0.95, 0.99]], W - 0.34, mat.glass(), { bevel: 0.05, round: 0.5 })))
  root.add(round(profileSolid([[-1.86, 1.33], [-1.54, 1.50], [0.06, 1.52], [0.16, 1.48], [-1.5, 1.455], [-1.79, 1.31]], W - 0.3, paint, { bevel: 0.05, round: 0.7 })))
  // sky reflections on the rear glass and windscreen
  root.add(glassDecal(1.08, 0.3, V(0, 1.175, 1.965), V(0, 0.37, 0.93), V(0, 0.93, -0.37), 0.55))
  root.add(glassDecal(1.2, 0.86, V(0, 1.26, -0.54), V(0, 0.87, -0.49), V(0, 0.49, 0.87), 0.4))
  root.add(roundBox(W - 0.42, 0.05, 0.24, 0.02, paint, { y: 1.47, z: 1.8, rx: 0.12 }))                       // roof spoiler
  const wiper = new THREE.Group(); wiper.position.set(0, 1.03, 2.03); wiper.rotation.set(-0.38, 0, 0.5); root.add(wiper)
  wiper.add(mesh(new THREE.BoxGeometry(0.02, 0.32, 0.015), trim, { y: 0.16 }))
  // pillars (B and C) break the glass up so it reads as windows
  for (const u of [-0.42, -1.6]) root.add(roundBox(W - 0.31, 0.46, u < -1 ? 0.22 : 0.09, 0.02, paint, { y: 1.22, z: -u, rx: u < -1 ? -0.3 : 0 }))
  // A-pillars follow the windscreen rake
  for (const sx of [-1, 1]) root.add(mesh(new THREE.BoxGeometry(0.06, 0.95, 0.07), paint, { x: sx * (W / 2 - 0.175), y: 1.235, z: -0.52, rx: 1.02 }))
  // wipers
  for (const sx of [-0.25, 0.3]) root.add(mesh(new THREE.BoxGeometry(0.42, 0.015, 0.02), trim, { x: sx, y: 1.02, z: -0.95, rz: 0.12 }))

  // --- bumpers, grille, sills, mirrors, handles
  root.add(round(roundBox(W + 0.02, 0.24, 0.4, 0.1, paint, { y: 0.42, z: -2.03 })))                       // front bumper (body colour, wraps)
  root.add(round(roundBox(W + 0.02, 0.27, 0.4, 0.1, paint, { y: 0.43, z: 2.04 })))                         // rear bumper
  root.add(round(roundBox(W - 0.2, 0.1, 0.3, 0.04, trim, { y: 0.3, z: 2.08 })))                             // diffuser
  root.add(round(roundBox(W - 0.2, 0.1, 0.3, 0.04, trim, { y: 0.29, z: -2.06 })))                           // front lip
  root.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 14), mat.chrome(), { x: -0.5, y: 0.29, z: 2.2, rx: Math.PI / 2 }))   // exhaust tip
  // hatch: shut-lines, plate surround, chrome garnish with badge
  const seam = mat.plastic(0x0a0a0a)
  root.add(mesh(new THREE.BoxGeometry(0.98, 0.008, 0.01), seam, { y: 0.575, z: 2.205 }))
  for (const sx of [-1, 1]) root.add(mesh(new THREE.BoxGeometry(0.008, 0.43, 0.01), seam, { x: sx * 0.49, y: 0.79, z: 2.19, rx: 0.08 }))   // inboard of the lamp clusters
  root.add(roundBox(0.6, 0.17, 0.03, 0.02, trim, { y: 0.66, z: 2.2 }))
  root.add(roundBox(0.7, 0.04, 0.03, 0.015, mat.chrome(), { y: 0.84, z: 2.18 }))
  root.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.015, 20), mat.chrome(), { y: 0.93, z: 2.17, rx: Math.PI / 2 }))
  for (const sx of [-1, 1]) root.add(roundBox(0.14, 0.035, 0.02, 0.01, lampMat(0xff2a2a, 0.02), { x: sx * 0.68, y: 0.4, z: 2.245 }))   // bumper reflectors
  root.add(roundBox(0.8, 0.17, 0.08, 0.05, mat.plastic(0x0b0c0e), { y: 0.61, z: -2.17 }))
  for (let i = 0; i < 3; i++) root.add(mesh(new THREE.BoxGeometry(0.66, 0.012, 0.02), mat.plastic(0x30343a), { y: 0.57 + i * 0.04, z: -2.215 }))
  root.add(mesh(new THREE.BoxGeometry(0.62, 0.025, 0.03), mat.chrome(), { y: 0.69, z: -2.215 }))
  root.add(roundBox(0.5, 0.06, 0.05, 0.02, mat.plastic(0x0b0c0e), { y: 0.33, z: -2.21 }))
  for (const sx of [-1, 1]) {
    root.add(roundBox(0.05, 0.1, 2.0, 0.02, trim, { x: sx * (W / 2 + 0.005), y: 0.36, z: 0 }))
    const mirror = roundBox(0.14, 0.12, 0.09, 0.04, paint, { x: sx * (W / 2 + 0.05), y: 1.06, z: -0.78 })
    root.add(mirror)
    root.add(mesh(new THREE.BoxGeometry(0.12, 0.03, 0.03), trim, { x: sx * (W / 2 + 0.01), y: 1.06, z: -0.72 }))
    for (const z of [-0.1, 0.95]) root.add(mesh(new THREE.BoxGeometry(0.02, 0.03, 0.16), mat.chrome(), { x: sx * (W / 2 + 0.012), y: 0.9, z }))
    // door seams
    for (const z of [0.42, -0.9]) root.add(mesh(new THREE.BoxGeometry(0.005, 0.6, 0.008), mat.plastic(0x0c0c0c), { x: sx * (W / 2 + 0.002), y: 0.68, z }))
  }

  // --- lamps
  const head = lampMat(0xfff3d6, 0.35)
  const tail = lampMat(0xff1d1d, 0.05)
  const brakeOnly = lampMat(0xff2a2a, 0.0)
  const indL = lampMat(0xffa21a, 0.06), indR = lampMat(0xffa21a, 0.06)
  for (const sx of [-1, 1]) {
    root.add(roundBox(0.4, 0.15, 0.12, 0.05, mat.chrome(), { x: sx * 0.54, y: 0.76, z: -2.07, rx: 0.45, ry: -sx * 0.25 }))
    root.add(roundBox(0.36, 0.12, 0.1, 0.05, head, { x: sx * 0.54, y: 0.765, z: -2.1, rx: 0.45, ry: -sx * 0.25 }))
    root.add(roundBox(0.12, 0.07, 0.1, 0.03, sx < 0 ? indL : indR, { x: sx * 0.8, y: 0.72, z: -2.03 }))
    // tail lamp cluster wraps the corner: red lens, amber indicator, clear reverse lamp, chrome bezel
    root.add(roundBox(0.24, 0.36, 0.1, 0.05, mat.chrome(), { x: sx * 0.64, y: 0.88, z: 2.105, ry: sx * 0.2 }))
    root.add(roundBox(0.22, 0.2, 0.1, 0.05, tail, { x: sx * 0.64, y: 0.96, z: 2.125, ry: sx * 0.2 }))
    root.add(roundBox(0.2, 0.07, 0.1, 0.03, sx < 0 ? indL : indR, { x: sx * 0.64, y: 0.815, z: 2.12, ry: sx * 0.2 }))
    root.add(roundBox(0.2, 0.06, 0.1, 0.03, lampMat(0xffffff, 0.02), { x: sx * 0.64, y: 0.75, z: 2.115, ry: sx * 0.2 }))
    root.add(roundBox(0.1, 0.24, 0.14, 0.04, tail, { x: sx * 0.765, y: 0.92, z: 1.98, ry: sx * 0.9 }))      // side wrap
    root.add(roundBox(0.06, 0.03, 0.1, 0.01, sx < 0 ? indL : indR, { x: sx * (W / 2 + 0.01), y: 0.8, z: -1.45 }))   // side repeater
  }
  root.add(roundBox(0.36, 0.04, 0.05, 0.015, brakeOnly, { y: 1.41, z: 1.86 }))  // high-mount stop lamp

  // --- plates
  const pf = plate(id); pf.position.set(0, 0.43, -2.24); pf.rotation.y = Math.PI; root.add(pf)
  const pr = plate(id); pr.position.set(0, 0.66, 2.218); root.add(pr)

  // --- wheels (front ones steer)
  const wheels = [], steer = []
  for (const [z, front] of [[-AXLE, true], [AXLE, false]]) {
    for (const sx of [-1, 1]) {
      const w = wheel(R, 0.2, { x: sx * (W / 2 - 0.16), z, rimColor: pick(id, [0xb9bec4, 0x8c9197, 0x2b2d30], 3) })
      root.add(w.pivot)
      wheels.push(w)
      if (front) steer.push(w.pivot)
    }
  }
  // wheel-well shadows so the arches read as openings
  for (const z of [-AXLE, AXLE]) root.add(mesh(new THREE.CylinderGeometry(R + 0.05, R + 0.05, W - 0.3, 20, 1, false, 0, Math.PI), mat.matte(0x0a0a0a), { y: 0.30, z, rz: Math.PI / 2, shadow: false }))

  return { root, wheels, steer, lamps: { head: [head], tail: [tail], brake: [tail, brakeOnly], indL: [indL], indR: [indR] } }
}
