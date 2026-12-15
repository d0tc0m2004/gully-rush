// Compact crossover (Brezza / Venue / Nexon class): same 4.2 x 1.75 m footprint as the hatchback, taller,
// higher ride, bigger wheels, black arch cladding, roof rails, LED light bar across the hatch. Owner: Opus.
import { THREE, mat, mesh, roundBox, profileSolid, shapeSolid, archedBottom, wheel, lampMat, plate, pick, pinchEnds, glassDecal } from './kit.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const round = m => pinchEnds(m, 1.5, 2.28, 0.84)

const PAINTS = [0xf2f2ee, 0x2e3a4a, 0xb7bcc2, 0xa3271f, 0x2f4f3a, 0x1c1d20, 0xd9772b]
const W = 1.75, R = 0.34, AXLE = 1.3, B = 0.4   // B = body bottom (higher ride)

export function make(id) {
  const root = new THREE.Group()
  const paint = mat.paint(pick(id, PAINTS))
  const trim = mat.plastic(0x16181b), clad = mat.plastic(0x202225), silver = mat.paint(0xb8bdc2, { rough: 0.35, metal: 0.7, coat: 0.2 })

  // --- body
  const s = new THREE.Shape()
  s.moveTo(-2.05, B + 0.04)
  s.quadraticCurveTo(-2.12, B + 0.2, -2.1, B + 0.4)
  s.lineTo(-2.08, 1.12)
  s.quadraticCurveTo(-2.02, 1.17, -1.8, 1.17)
  s.lineTo(0.95, 1.12)
  s.quadraticCurveTo(1.4, 1.1, 1.8, 1.03)
  s.quadraticCurveTo(2.08, 0.97, 2.11, 0.8)
  s.quadraticCurveTo(2.14, 0.56, 2.05, B + 0.03)
  archedBottom(s, 1.98, -1.98, B, [AXLE, -AXLE], R + 0.07)
  s.quadraticCurveTo(-2.04, B, -2.05, B + 0.04)
  root.add(round(shapeSolid(s, W, paint, { bevel: 0.1 })))

  // --- greenhouse, roof, pillars, rails
  root.add(round(profileSolid([[-2.0, 1.11], [-1.93, 1.5], [-1.72, 1.6], [0.1, 1.62], [0.98, 1.11]], W - 0.34, mat.glass(), { bevel: 0.05, round: 0.45 })))
  root.add(round(profileSolid([[-1.96, 1.48], [-1.74, 1.64], [0.08, 1.66], [0.18, 1.62], [-1.7, 1.6], [-1.92, 1.46]], W - 0.3, paint, { bevel: 0.05, round: 0.6 })))
  for (const u of [-0.42, -1.68]) root.add(roundBox(W - 0.31, 0.5, u < -1 ? 0.26 : 0.1, 0.02, paint, { y: 1.36, z: -u, rx: u < -1 ? -0.12 : 0 }))
  for (const sx of [-1, 1]) {
    root.add(mesh(new THREE.BoxGeometry(0.06, 1.0, 0.07), paint, { x: sx * (W / 2 - 0.175), y: 1.37, z: -0.54, rx: 1.04 }))   // A-pillars
    root.add(roundBox(0.04, 0.04, 1.75, 0.015, silver, { x: sx * 0.6, y: 1.71, z: 0.85 }))                                       // roof rails
    for (const z of [0.05, 1.65]) root.add(roundBox(0.05, 0.05, 0.12, 0.015, trim, { x: sx * 0.6, y: 1.685, z }))
  }
  root.add(glassDecal(1.1, 0.34, V(0, 1.31, 2.01), V(0, 0.2, 0.98), V(0, 0.98, -0.2), 0.55))
  root.add(glassDecal(1.2, 0.9, V(0, 1.41, -0.57), V(0, 0.866, -0.5), V(0, 0.5, 0.866), 0.4))
  root.add(roundBox(W - 0.4, 0.06, 0.2, 0.02, paint, { y: 1.62, z: 1.92, rx: 0.1 }))     // hatch spoiler
  const wiper = new THREE.Group(); wiper.position.set(0, 1.16, 2.04); wiper.rotation.set(-0.2, 0, 0.55); root.add(wiper)
  wiper.add(mesh(new THREE.BoxGeometry(0.02, 0.34, 0.015), trim, { y: 0.17 }))
  for (const sx of [-0.25, 0.3]) root.add(mesh(new THREE.BoxGeometry(0.42, 0.015, 0.02), trim, { x: sx, y: 1.14, z: -0.98, rz: 0.12 }))

  // --- cladding: arch flares and sills (the crossover look)
  for (const z of [-AXLE, AXLE]) {
    for (const sx of [-1, 1]) {
      const flare = new THREE.TorusGeometry(R + 0.1, 0.045, 6, 22, Math.PI)
      flare.rotateY(Math.PI / 2)
      root.add(mesh(flare, clad, { x: sx * (W / 2 - 0.01), y: B, z }))
    }
  }
  for (const sx of [-1, 1]) root.add(roundBox(0.06, 0.15, 1.75, 0.03, clad, { x: sx * (W / 2 + 0.005), y: B + 0.08, z: 0 }))

  // --- bumpers with silver skid plates
  root.add(round(roundBox(W + 0.02, 0.3, 0.4, 0.1, clad, { y: B + 0.13, z: -2.03 })))
  root.add(round(roundBox(W + 0.02, 0.32, 0.4, 0.1, clad, { y: B + 0.14, z: 2.04 })))
  root.add(roundBox(0.9, 0.07, 0.06, 0.02, silver, { y: B + 0.03, z: -2.22 }))
  root.add(roundBox(0.9, 0.07, 0.06, 0.02, silver, { y: B + 0.03, z: 2.235 }))
  // grille + chrome bar, fog lamps
  root.add(roundBox(1.0, 0.26, 0.08, 0.06, mat.plastic(0x0b0c0e), { y: 0.84, z: -2.13 }))
  for (let i = 0; i < 4; i++) root.add(mesh(new THREE.BoxGeometry(0.9, 0.012, 0.02), mat.plastic(0x30343a), { y: 0.75 + i * 0.055, z: -2.175 }))
  root.add(mesh(new THREE.BoxGeometry(0.95, 0.03, 0.03), mat.chrome(), { y: 0.98, z: -2.12 }))

  // --- lamps
  const head = lampMat(0xfff3d6, 0.35)
  const tail = lampMat(0xff1d1d, 0.05)
  const brakeOnly = lampMat(0xff2a2a, 0.0)
  const indL = lampMat(0xffa21a, 0.06), indR = lampMat(0xffa21a, 0.06)
  for (const sx of [-1, 1]) {
    root.add(roundBox(0.38, 0.13, 0.12, 0.05, mat.chrome(), { x: sx * 0.58, y: 0.98, z: -2.06, rx: 0.3, ry: -sx * 0.25 }))
    root.add(roundBox(0.34, 0.1, 0.1, 0.045, head, { x: sx * 0.58, y: 0.985, z: -2.09, rx: 0.3, ry: -sx * 0.25 }))
    root.add(roundBox(0.3, 0.025, 0.06, 0.01, head, { x: sx * 0.58, y: 1.06, z: -2.03, ry: -sx * 0.25 }))   // DRL strip
    root.add(roundBox(0.12, 0.06, 0.06, 0.02, head, { x: sx * 0.68, y: B + 0.12, z: -2.21 }))               // fog lamp
    root.add(roundBox(0.12, 0.06, 0.1, 0.03, sx < 0 ? indL : indR, { x: sx * 0.82, y: 0.93, z: -2.0 }))
    // tail clusters high on the corners, joined by a light bar
    root.add(roundBox(0.3, 0.17, 0.1, 0.05, mat.chrome(), { x: sx * 0.62, y: 1.05, z: 2.1, ry: sx * 0.2 }))
    root.add(roundBox(0.28, 0.1, 0.1, 0.04, tail, { x: sx * 0.62, y: 1.08, z: 2.12, ry: sx * 0.2 }))
    root.add(roundBox(0.26, 0.045, 0.1, 0.02, sx < 0 ? indL : indR, { x: sx * 0.62, y: 1.0, z: 2.115, ry: sx * 0.2 }))
    root.add(roundBox(0.1, 0.16, 0.16, 0.04, tail, { x: sx * 0.77, y: 1.06, z: 1.98, ry: sx * 0.9 }))      // side wrap
    root.add(roundBox(0.1, 0.035, 0.02, 0.01, lampMat(0xff2a2a, 0.02), { x: sx * 0.7, y: B + 0.17, z: 2.245 }))   // reflectors
    root.add(roundBox(0.06, 0.03, 0.1, 0.01, sx < 0 ? indL : indR, { x: sx * (W / 2 + 0.01), y: 0.95, z: -1.45 }))
    // mirrors, handles, door seams
    root.add(roundBox(0.14, 0.13, 0.1, 0.04, paint, { x: sx * (W / 2 + 0.05), y: 1.2, z: -0.8 }))
    root.add(mesh(new THREE.BoxGeometry(0.12, 0.03, 0.03), trim, { x: sx * (W / 2 + 0.01), y: 1.2, z: -0.74 }))
    for (const z of [-0.1, 0.95]) root.add(mesh(new THREE.BoxGeometry(0.02, 0.03, 0.16), mat.chrome(), { x: sx * (W / 2 + 0.012), y: 1.03, z }))
    for (const z of [0.42, -0.92]) root.add(mesh(new THREE.BoxGeometry(0.005, 0.62, 0.008), mat.plastic(0x0c0c0c), { x: sx * (W / 2 + 0.002), y: 0.85, z }))
  }
  root.add(roundBox(0.66, 0.03, 0.06, 0.012, tail, { y: 1.09, z: 2.165 }))        // light bar across the hatch
  root.add(roundBox(0.3, 0.035, 0.05, 0.012, brakeOnly, { y: 1.6, z: 2.0 }))     // high-mount stop lamp
  // hatch details: shut-line, plate surround, badge
  const seam = mat.plastic(0x0a0a0a)
  root.add(mesh(new THREE.BoxGeometry(0.98, 0.008, 0.01), seam, { y: 0.74, z: 2.205 }))
  root.add(roundBox(0.6, 0.17, 0.03, 0.02, trim, { y: 0.84, z: 2.2 }))
  root.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.015, 20), mat.chrome(), { y: 0.98, z: 2.19, rx: Math.PI / 2 }))
  const pr = plate(id); pr.position.set(0, 0.84, 2.218); root.add(pr)
  const pf = plate(id); pf.position.set(0, B + 0.15, -2.24); pf.rotation.y = Math.PI; root.add(pf)

  // --- wheels
  const wheels = [], steer = []
  for (const [z, front] of [[-AXLE, true], [AXLE, false]]) {
    for (const sx of [-1, 1]) {
      const w = wheel(R, 0.22, { x: sx * (W / 2 - 0.17), z, rimColor: pick(id, [0x8c9197, 0x2b2d30, 0xb9bec4], 3), spokes: 5 })
      root.add(w.pivot); wheels.push(w); if (front) steer.push(w.pivot)
    }
    root.add(mesh(new THREE.CylinderGeometry(R + 0.06, R + 0.06, W - 0.3, 20, 1, false, 0, Math.PI), mat.matte(0x0a0a0a), { y: B, z, rz: Math.PI / 2, shadow: false }))
  }
  return { root, wheels, steer, lamps: { head: [head], tail: [tail], brake: [tail, brakeOnly], indL: [indL], indR: [indR] } }
}
