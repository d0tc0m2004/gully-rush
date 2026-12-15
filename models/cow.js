// Indian zebu cow: hump, dewlap, upswept horns, painted horn tips. Footprint 2.2 x 0.8 m. Owner: Opus.
import { THREE, mat, mesh, pick } from './kit.js'

const COATS = [0xe9e4da, 0xdcd5c8, 0xcfc6b8, 0x9c8f82, 0x7a5a3e]

export function make(id) {
  const root = new THREE.Group()
  const coatHex = pick(id, COATS)
  const coat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.9 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.8 })
  const horn = mat.plastic(0xcbb89a)
  const tipColor = pick(id, [0xd4202a, 0xf28c1a, 0x1f6fd1, 0xcbb89a], 2)

  const body = new THREE.Group(); body.position.set(0, 0.95, 0.05); root.add(body)
  const torso = mesh(new THREE.SphereGeometry(0.5, 24, 18), coat); torso.scale.set(0.74, 0.74, 1.6); body.add(torso)
  const hump = mesh(new THREE.SphereGeometry(0.2, 16, 12), coat, { y: 0.3, z: -0.5 }); hump.scale.set(1, 0.9, 1.3); body.add(hump)
  const rump = mesh(new THREE.SphereGeometry(0.34, 18, 14), coat, { y: 0.05, z: 0.6 }); rump.scale.set(1.05, 1.0, 1.0); body.add(rump)
  const belly = mesh(new THREE.SphereGeometry(0.3, 16, 12), coat, { y: -0.14, z: -0.05 }); belly.scale.set(1.1, 0.9, 1.8); body.add(belly)
  for (const sx of [-1, 1]) {   // hip bones show on thin street cows
    body.add(mesh(new THREE.SphereGeometry(0.07, 10, 8), coat, { x: sx * 0.28, y: 0.25, z: 0.55 }))
  }

  // neck + head pivot so the head can bob and look
  const neck = new THREE.Group(); neck.position.set(0, 0.15, -0.72); body.add(neck)
  const n = mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.55, 14), coat, { y: 0.05, z: -0.18, rx: -1.0 }); neck.add(n)
  const dewlap = mesh(new THREE.SphereGeometry(0.16, 12, 10), coat, { y: -0.2, z: -0.18 }); dewlap.scale.set(0.35, 1.0, 1.2); neck.add(dewlap)
  const head = new THREE.Group(); head.position.set(0, 0.12, -0.45); neck.add(head)
  const skull = mesh(new THREE.SphereGeometry(0.16, 16, 12), coat, { y: 0.02 }); skull.scale.set(0.95, 1.0, 1.1); head.add(skull)
  const muzzle = mesh(new THREE.CylinderGeometry(0.085, 0.13, 0.34, 14), coat, { y: -0.1, z: -0.17, rx: -2.21 }); head.add(muzzle)
  const nose = mesh(new THREE.SphereGeometry(0.088, 14, 10), dark, { y: -0.21, z: -0.3 }); nose.scale.set(1, 0.8, 0.9); head.add(nose)
  for (const sx of [-1, 1]) {
    head.add(mesh(new THREE.SphereGeometry(0.025, 8, 6), mat.plastic(0x0b0908), { x: sx * 0.12, y: 0.05, z: -0.1 }))   // eyes
    const ear = mesh(new THREE.SphereGeometry(0.09, 10, 8), coat, { x: sx * 0.19, y: 0.04, z: 0.04, rz: sx * 0.9 }); ear.scale.set(1.5, 0.35, 0.8); head.add(ear)
    const h = new THREE.Group(); h.position.set(sx * 0.1, 0.13, 0.04); h.rotation.set(0.2, 0, -sx * 0.55); head.add(h)
    h.add(mesh(new THREE.CylinderGeometry(0.018, 0.04, 0.24, 8), horn, { y: 0.12 }))
    h.add(mesh(new THREE.ConeGeometry(0.02, 0.07, 8), mat.paint(tipColor, { rough: 0.4 }), { y: 0.27 }))
  }

  // legs: hip pivot > upper leg > knee pivot > lower leg > hoof
  const legs = []
  for (const [x, z, frontLeg] of [[-0.2, -0.5, true], [0.2, -0.5, true], [-0.2, 0.62, false], [0.2, 0.62, false]]) {
    const hip = new THREE.Group(); hip.position.set(x, 0.78, z + 0.05); root.add(hip)
    const up = mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.42, 10), coat, { y: -0.21 }); hip.add(up)
    const knee = new THREE.Group(); knee.position.y = -0.42; hip.add(knee)
    knee.add(mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.3, 8), coat, { y: -0.15 }))
    knee.add(mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.06, 8), dark, { y: -0.33 }))
    legs.push({ hip, knee, phase: (frontLeg ? 0 : Math.PI) + (x < 0 ? 0 : Math.PI) })
  }
  // tail
  const tail = new THREE.Group(); tail.position.set(0, 1.05, 1.0); root.add(tail)
  tail.add(mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.7, 6), coat, { y: -0.35 }))
  tail.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), dark, { y: -0.72 })).children
  tail.rotation.x = 0.15

  let gait = 0
  const animate = (v, dt, t) => {
    const sp = v.speed ?? 0
    gait += sp * dt * 3.2
    const walking = sp > 0.05
    for (const l of legs) {
      const s = Math.sin(gait + l.phase)
      l.hip.rotation.x = walking ? s * 0.35 : l.hip.rotation.x * 0.9
      l.knee.rotation.x = walking ? Math.max(0, -Math.cos(gait + l.phase)) * -0.5 : l.knee.rotation.x * 0.9
    }
    body.position.y = 0.95 + (walking ? Math.abs(Math.sin(gait)) * 0.02 : 0)
    neck.rotation.x = walking ? -0.15 + Math.sin(gait * 2) * 0.05 : -0.45 + Math.sin(t * 0.6) * 0.12   // head low and grazing when still
    neck.rotation.y = walking ? 0 : Math.sin(t * 0.23) * 0.3
    tail.rotation.z = Math.sin(t * 2.1) * 0.25 + Math.sin(t * 5.3) * 0.08
  }
  return { root, wheels: [], steer: [], animate, lamps: {} }
}
