// Two-wheelers (type 'bike'): scooter (Activa class) or commuter motorcycle, with rider. Footprint 2.0 x 0.8 m.
// id 'player' always gets the red motorcycle with the jacketed rider. Owner: Opus.
// Bike-local frame: +Z is backward, so `front` is negative.
import { THREE, mat, mesh, roundBox, profileSolid, wheel, lampMat, plate, person, solveLimb, pick, hash } from './kit.js'

const PAINTS = [0x1c1c1c, 0xb3241e, 0x1f4e8c, 0xe8e6e0, 0x8a8f96, 0x2d6b5a, 0x5a1424]
const SHIRTS = [0x2b4c7e, 0x7a1f2b, 0xd9d4c5, 0x3c5a2e, 0x5b4a8a, 0xc48a14, 0x333840]

function scooter(frame, steerG, paint, back) {
  const dark = mat.plastic(0x1a1b1d)
  frame.add(roundBox(0.34, 0.07, 0.62, 0.03, dark, { y: 0.3, z: -0.02 }))                                  // floorboard
  for (let i = 0; i < 4; i++) frame.add(mesh(new THREE.BoxGeometry(0.3, 0.008, 0.02), mat.rubber(), { y: 0.338, z: -0.25 + i * 0.13 }))   // mat ribs
  frame.add(profileSolid([[-0.92, 0.36], [-0.97, 0.6], [-0.72, 0.8], [-0.02, 0.82], [0.06, 0.5], [-0.2, 0.28], [-0.72, 0.3]], 0.44, paint, { bevel: 0.06, round: 0.6 }))
  frame.add(profileSolid([[-0.82, 0.8], [-0.76, 0.9], [-0.02, 0.92], [0.04, 0.84]], 0.32, mat.plastic(0x231b17), { bevel: 0.04, round: 0.7 }))
  frame.add(profileSolid([[0.3, 0.28], [0.42, 0.3], [0.62, 0.92], [0.52, 0.98], [0.42, 0.95], [0.3, 0.42]], 0.42, paint, { bevel: 0.05, round: 0.6 }))   // leg shield
  frame.add(roundBox(0.09, 0.3, 0.42, 0.04, mat.dark(), { x: 0.16, y: 0.32, z: back - 0.2 }))                        // engine/CVT case
  frame.add(mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.38, 12), mat.chrome(), { x: -0.14, y: 0.3, z: back - 0.08, rx: Math.PI / 2 }))   // silencer
  steerG.add(profileSolid([[-0.08, 0.92], [-0.02, 1.08], [0.12, 1.1], [0.16, 0.98], [0.08, 0.9]], 0.5, paint, { bevel: 0.04, round: 0.6 }))  // handlebar cowl
  steerG.add(mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.13, 16, 1, true, Math.PI * 0.3, Math.PI * 0.72), paint, { y: 0.24, rz: Math.PI / 2 }))
  return { seatY: 0.92, seatZ: 0.3, barY: 1.06, barZ: -0.6, ankle: [0.13, 0.43, -0.12], wheelR: 0.24, base: 1.26, tailY: 0.72, tailZ: back + 0.34 }
}

function motorcycle(frame, steerG, paint, back) {
  const chrome = mat.chrome(), dark = mat.dark(), white = mat.paint(0xf2f2ee, { rough: 0.3 })
  frame.add(roundBox(0.26, 0.3, 0.42, 0.06, mat.paint(0x6b7076, { rough: 0.35, metal: 0.8, coat: 0 }), { y: 0.45, z: 0.0 }))   // engine
  for (let i = 0; i < 4; i++) frame.add(mesh(new THREE.BoxGeometry(0.3, 0.015, 0.3), dark, { y: 0.52 + i * 0.045, z: 0.02 }))  // fins
  frame.add(profileSolid([[-0.12, 0.8], [-0.06, 0.97], [0.34, 1.02], [0.46, 0.92], [0.36, 0.78]], 0.34, paint, { bevel: 0.07, round: 0.7 }))  // tank
  for (const sx of [-1, 1]) {
    frame.add(mesh(new THREE.BoxGeometry(0.01, 0.025, 0.4), white, { x: sx * 0.178, y: 0.9, z: -0.17, rx: -0.12 }))           // tank stripe
    frame.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.01, 16), chrome, { x: sx * 0.18, y: 0.86, z: -0.22, rz: Math.PI / 2 }))  // badge
  }
  frame.add(profileSolid([[-0.78, 0.84], [-0.72, 0.93], [-0.1, 0.96], [-0.07, 0.86]], 0.28, mat.plastic(0x18130f), { bevel: 0.05, round: 0.7 }))   // seat
  frame.add(profileSolid([[-0.98, 0.8], [-0.94, 0.9], [-0.62, 0.88], [-0.55, 0.76], [-0.3, 0.62], [-0.2, 0.7]], 0.22, paint, { bevel: 0.04, round: 0.5 }))  // tail
  frame.add(roundBox(0.3, 0.2, 0.32, 0.05, paint, { y: 0.66, z: 0.35 }))                                                  // side panels
  frame.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 10), dark, { y: 0.62, z: -0.35, rx: 1.05 }))               // frame tube
  for (const sx of [-1, 1]) frame.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.62), dark, { x: sx * 0.11, y: 0.36, z: 0.38, rx: -0.12 }))   // swing arm
  frame.add(mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.85, 14), chrome, { x: 0.17, y: 0.34, z: 0.42, rx: Math.PI / 2 - 0.12 }))   // silencer
  frame.add(mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.3, 14, 1, true, -Math.PI * 0.1, Math.PI * 0.7), dark, { x: 0.17, y: 0.34, z: 0.25, rx: Math.PI / 2 - 0.12 }))  // heat shield
  frame.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 10), chrome, { x: 0.15, y: 0.36, z: -0.08, rx: 0.9 }))
  frame.add(roundBox(0.04, 0.12, 0.6, 0.02, dark, { x: -0.13, y: 0.4, z: 0.36, rx: -0.12 }))                             // chain guard
  for (const sx of [-1, 1]) {
    frame.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.48, 8), mat.paint(0xc0262d, { rough: 0.4 }), { x: sx * 0.12, y: 0.56, z: 0.7, rx: -0.35 }))  // rear shocks
    frame.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), chrome, { x: sx * 0.12, y: 0.56, z: 0.7, rx: -0.35 }))
  }
  frame.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.15, 18, 1, true, -Math.PI * 0.02, Math.PI * 0.62), dark, { y: 0.3, z: 0.66, rz: Math.PI / 2 }))   // rear mudguard
  const sari = new THREE.TorusGeometry(0.3, 0.008, 5, 18, Math.PI * 0.8)   // the sari guard every Indian bike carries on the left
  sari.rotateY(Math.PI / 2)
  frame.add(mesh(sari, chrome, { x: -0.19, y: 0.3, z: 0.66, rx: -0.2 }))
  for (const sx of [-1, 1]) {   // foot pegs
    frame.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), mat.rubber(), { x: sx * 0.2, y: 0.36, z: 0.02, rz: Math.PI / 2 }))
  }
  for (const sx of [-1, 1]) {
    steerG.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.82, 10), chrome, { x: sx * 0.1, y: 0.67, z: 0.17, rx: 0.42 }))
    steerG.add(mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.3, 10), dark, { x: sx * 0.1, y: 0.42, z: 0.07, rx: 0.42 }))   // fork gaiters
  }
  steerG.add(mesh(new THREE.CylinderGeometry(0.335, 0.335, 0.11, 18, 1, true, Math.PI * 0.32, Math.PI * 0.5), paint, { y: 0.3, rz: Math.PI / 2 }))
  return { seatY: 0.96, seatZ: 0.32, barY: 1.1, barZ: -0.5, ankle: [0.2, 0.42, 0.06], wheelR: 0.3, base: 1.32, tailY: 0.84, tailZ: back + 0.33 }
}

export function make(id) {
  const root = new THREE.Group()
  const lean = new THREE.Group()           // rolls about the tyre contact line
  root.add(lean)
  const frame = new THREE.Group()
  lean.add(frame)
  // 'friend0'..'friend3': riders on the same road in multiplayer, same bike in their own colour
  const friend = /^friend(\d)$/.exec(id)
  const isPlayer = id === 'player' || !!friend
  const FRIEND = [0x1f5fd1, 0x1d9a4a, 0xe0a10b, 0x7b2fc9]
  // 'parked…' ids: riderless, on the side stand. 'parked-moto…' / 'parked-scooter…' pick the body, otherwise by hash.
  const parked = /^parked/i.test(id)
  const isMoto = isPlayer || (parked && /moto/i.test(id)) || (!(parked && /scooter/i.test(id)) && hash(id) % 3 === 0)
  const paint = mat.paint(friend ? FRIEND[+friend[1] % 4] : isPlayer ? 0xb3241e : pick(id, PAINTS), { rough: 0.26, metal: 0.4 })
  const steerG = new THREE.Group()
  const base = isMoto ? 1.32 : 1.26, front = -base / 2, back = base / 2
  const g = (isMoto ? motorcycle : scooter)(frame, steerG, paint, back)
  steerG.position.set(0, 0, front)
  lean.add(steerG)

  // wheels
  const rim = isMoto ? 0x2a2c30 : 0xa0a6ad
  const fw = wheel(g.wheelR, 0.1, { rimColor: rim, spokes: isMoto ? 5 : 3 })
  fw.pivot.position.set(0, g.wheelR, 0); steerG.add(fw.pivot)
  const rw = wheel(g.wheelR, 0.14, { rimColor: rim, spokes: isMoto ? 5 : 3, z: back })
  lean.add(rw.pivot)

  // handlebar with grips, levers, mirrors; headlamp
  const bar = new THREE.Group(); bar.position.set(0, g.barY, g.barZ - front)
  bar.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.68, 8), mat.chrome(), { rz: Math.PI / 2 }))
  const grips = []
  for (const sx of [-1, 1]) {
    bar.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 10), mat.rubber(), { x: sx * 0.3, rz: Math.PI / 2 }))
    bar.add(mesh(new THREE.BoxGeometry(0.14, 0.01, 0.02), mat.chrome(), { x: sx * 0.26, y: 0.01, z: -0.06, ry: sx * 0.25 }))   // levers
    bar.add(roundBox(0.05, 0.04, 0.05, 0.015, mat.dark(), { x: sx * 0.21 }))                                                  // switch pods
    const stalk = mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.3, 6), mat.chrome(), { x: sx * 0.24, y: 0.14, z: 0.02, rz: -sx * 0.45 })
    bar.add(stalk)
    const mirror = new THREE.Group(); mirror.position.set(sx * 0.31, 0.28, 0.03); mirror.rotation.y = sx * 0.15; bar.add(mirror)
    const housing = mesh(new THREE.SphereGeometry(0.06, 16, 10), mat.dark()); housing.scale.set(1.25, 0.8, 0.4); mirror.add(housing)
    mirror.add(mesh(new THREE.CircleGeometry(0.052, 18), mat.glass(), { z: 0.025, shadow: false }))
    const grip = new THREE.Object3D(); grip.position.set(sx * 0.3, 0.0, 0.0); bar.add(grip); grips.push(grip)
  }
  steerG.add(bar)
  const head = lampMat(0xfff3d8, 0.5), tail = lampMat(0xff1f1f, 0.05)
  const indL = lampMat(0xffa21a, 0.04), indR = lampMat(0xffa21a, 0.04)
  const lampZ = isMoto ? 0.12 : -0.02
  steerG.add(mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.1, 18), isMoto ? mat.chrome() : head, { y: g.barY - 0.16, z: lampZ + 0.01, rx: Math.PI / 2 + 0.2 }))
  steerG.add(mesh(new THREE.CircleGeometry(0.075, 18), head, { y: g.barY - 0.15, z: lampZ - 0.045, ry: Math.PI, rx: -0.2 }))
  for (const sx of [-1, 1]) steerG.add(roundBox(0.07, 0.04, 0.05, 0.015, sx < 0 ? indL : indR, { x: sx * 0.17, y: g.barY - 0.1, z: -0.06 }))

  // rear: tail-lamp cluster, indicator stalks, grab rail, plate on a hugger
  frame.add(roundBox(0.2, 0.1, 0.1, 0.035, mat.chrome(), { y: g.tailY, z: g.tailZ - 0.02 }))
  frame.add(roundBox(0.18, 0.08, 0.06, 0.03, tail, { y: g.tailY, z: g.tailZ + 0.02 }))
  for (const sx of [-1, 1]) {
    frame.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), mat.dark(), { x: sx * 0.15, y: g.tailY - 0.05, z: g.tailZ - 0.04, rz: Math.PI / 2 }))
    frame.add(mesh(new THREE.ConeGeometry(0.025, 0.06, 10), sx < 0 ? indL : indR, { x: sx * 0.22, y: g.tailY - 0.05, z: g.tailZ - 0.04, rz: sx * Math.PI / 2 }))
  }
  const rail = new THREE.TorusGeometry(0.12, 0.013, 6, 16, Math.PI)
  rail.rotateX(Math.PI / 2)
  frame.add(mesh(rail, mat.chrome(), { y: g.seatY - 0.02, z: back - 0.12 }))
  frame.add(roundBox(0.22, 0.03, 0.14, 0.01, mat.dark(), { y: g.tailY - 0.13, z: g.tailZ - 0.02, rx: 0.5 }))   // plate hugger
  const pr = plate(id, { w: 0.2, h: 0.12 }); pr.position.set(0, g.tailY - 0.21, g.tailZ + 0.02); pr.rotation.x = -0.12; frame.add(pr)
  frame.add(mesh(new THREE.BoxGeometry(0.16, 0.03, 0.01), mat.plastic(0xc81818), { y: g.tailY - 0.3, z: g.tailZ + 0.03 }))   // reflector

  if (parked) {
    // side stand on the left, bars turned left, leaning onto the stand
    const stand = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), mat.dark(), { x: -0.2, y: 0.17, z: 0.05, rz: -0.55, rx: 0.3 })
    frame.add(stand)
    steerG.rotation.y = 0.45
    const PARK_LEAN = -0.17
    lean.rotation.z = -PARK_LEAN
    const animate = (s) => { lean.rotation.z = -(s.lean ?? PARK_LEAN) }
    return { root, wheels: [fw, rw], steer: [], animate, lamps: { head: [head], tail: [tail], brake: [tail], indL: [indL], indR: [indR] } }
  }

  // rider
  const rider = person(isPlayer
    ? { shirt: 0x2a2f38, pants: 0x2b3a55, skin: 0x8d5a3b, helmet: friend ? FRIEND[+friend[1] % 4] : 0xf2f2ee, accent: friend ? 0xf2f2ee : 0xc0262d, seated: true, sleeves: 'long', jacket: true, gloves: 0x141414, shoes: 0x3a2a1e }
    : { shirt: pick(id, SHIRTS, 1), pants: pick(id, [0x2b2f3a, 0x3e3a32, 0x23324a], 2), skin: pick(id, [0x8d5a3b, 0x7a4b31, 0xa36b45, 0x5e3a26], 3),
        helmet: pick(id, [0x1c1c1c, 0xe8e6e0, 0xb3241e, 0x1f4e8c, 0xf2c21b], 4), accent: pick(id, [0xf2f2ee, 0x1c1c1c, 0xc0262d], 6),
        seated: true, sleeves: pick(id, ['short', 'long'], 5), shoes: pick(id, [0x1d1a18, 0x5a4636], 7) })
  rider.root.position.set(0, g.seatY - 0.62 + 0.04, g.seatZ - 0.12)
  const q = rider.parts
  q.spine.rotation.x = isMoto ? -0.32 : -0.12
  lean.add(rider.root)
  // legs: ankles to pegs / floorboard (static, solved once)
  for (const [sx, top, mid, end] of [[-1, q.legL, q.kneeL, q.ankleL], [1, q.legR, q.kneeR, q.ankleR]]) {
    const t = new THREE.Vector3(sx * g.ankle[0], g.ankle[1], g.ankle[2]).sub(rider.root.position)
    solveLimb(top, mid, end, t, 0.45, 0.43, new THREE.Vector3(sx * 0.35, 0.5, -1))
  }
  // arms follow the grips every frame (the bar turns with the steering)
  const v = new THREE.Vector3()
  const armPoleL = new THREE.Vector3(-0.8, -0.45, 0.5), armPoleR = new THREE.Vector3(0.8, -0.45, 0.5)
  const reach = () => {
    root.updateMatrixWorld(true)
    for (const [i, top, mid, end, pole] of [[0, q.armL, q.elbowL, q.wristL, armPoleL], [1, q.armR, q.elbowR, q.wristR, armPoleR]]) {
      grips[i].getWorldPosition(v); q.spine.worldToLocal(v)
      v.y += 0.03   // hand centre sits just above the bar
      solveLimb(top, mid, end, v, 0.29, 0.3, pole)
    }
  }
  reach()

  const animate = (s) => {
    lean.rotation.z = -(s.lean ?? 0)
    reach()
  }
  return { root, wheels: [fw, rw], steer: [steerG], animate, lamps: { head: [head], tail: [tail], brake: [tail], indL: [indL], indR: [indR] }, rider: q }
}
