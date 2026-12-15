// Vehicle models for the 3D renderer. Owner: Opus. Contract agreed in HANDOFF 012/013/015:
//   build(type, id)                 -> THREE.Group (root). Astra sets root position + yaw.
//   update(group, vehicleSnapshot, dt)  animates the children from a sim snapshot entry.
// Frame: Y up, +X rider right, -Z forward, origin on the road under the footprint centre.
import { THREE, mat, roundBox, setLamp, mergeStatic, addHalos } from './kit.js'
import { VEHICLES } from '../shared/vehicles.js'
import * as car from './car.js'
import * as auto from './auto.js'
import * as bus from './bus.js'
import * as truck from './truck.js'
import * as bike from './twowheeler.js'
import * as cow from './cow.js'
import * as pedestrian from './pedestrian.js'

const MAKERS = { car, auto, bus, truck, bike, cow, pedestrian }
export const TYPES = Object.keys(MAKERS)
export async function loadAll() { return TYPES }   // kept for the preview page

const DIMS = {
  bike: [2.0, 0.8, 1.3], auto: [2.7, 1.4, 1.8], car: [4.2, 1.75, 1.5], bus: [11, 2.5, 3.1],
  truck: [8, 2.4, 3.3], cow: [2.2, 0.8, 1.4], pedestrian: [0.8, 0.6, 1.7]
}
// Unfinished or unknown types: a rounded box of the right footprint so nothing ever crashes.
function placeholder(type) {
  const [l, w, h] = DIMS[type] ?? [2, 1, 1.5]
  const root = new THREE.Group()
  root.add(roundBox(w, h, l, 0.12, mat.plastic(0x8a8f96), { y: h / 2 }))
  return { root, wheels: [], steer: [], lamps: {} }
}

const STEER_GAIN = 3        // the sim's wheel angles are physically small; exaggerate so tells read
const STEER_MAX = 0.62

export function build(type, id = type) {
  const maker = MAKERS[type]
  const parts = maker ? maker.make(id) : placeholder(type)
  const model = mergeStatic(parts.root)
  // Fit inside the collision footprint so what the player sees is exactly what they can hit.
  // Width is squeezed on its own (wheels stay round); length and height share one scale.
  const dim = VEHICLES[type], fit = { x: 1, zy: 1 }
  if (dim) {
    model.updateMatrixWorld(true)
    const b = new THREE.Box3().setFromObject(model, true)
    const slack = type === 'pedestrian' ? 0.93 : 1      // limbs move after build: leave room for the arm swing
    fit.x = Math.min(1, slack * dim.width / 2 / Math.max(b.max.x, -b.min.x))
    fit.zy = Math.min(1, dim.length / 2 / Math.max(b.max.z, -b.min.z))
    model.scale.set(fit.x, fit.zy, fit.zy)
  }
  // Glows for the lamps a rider reads: brake and indicators. Sized by vehicle.
  const L = parts.lamps, big = type === 'bus' || type === 'truck' ? 1.3 : type === 'bike' ? 0.75 : 1
  const brake = (L.brake ?? []).filter(m => !(L.indL ?? []).includes(m))
  if (brake.length) addHalos(model, brake, 0xff1a0a, 0.8 * big)
  if (L.indL) addHalos(model, [...L.indL, ...(L.indR ?? [])], 0xffa000, 0.78 * big, 3)   // drawn over a lit brake lamp
  const group = new THREE.Group()
  group.add(model)
  group.userData.fit = fit
  group.name = `${type}:${id}`
  group.userData = { ...group.userData, type, id, t: 0, parts }
  return group
}

export function update(group, v, dt) {
  const u = group.userData, p = u.parts
  u.t += dt
  const speed = v.speed ?? 0
  for (const w of p.wheels) w.spin.rotation.x -= (speed * dt) / w.r
  const wa = v.wheelAngle ?? 0
  const steer = -Math.sign(wa) * Math.min(STEER_MAX, Math.abs(wa) * STEER_GAIN)
  for (const s of p.steer) s.rotation.y = steer
  const L = p.lamps
  if (L.brake) setLamp(L.brake, !!v.brake)
  const blink = u.t % 0.64 < 0.32
  if (L.indL) setLamp(L.indL, v.indicator === 'L' && blink, 3)
  if (L.indR) setLamp(L.indR, v.indicator === 'R' && blink, 3)
  if (L.head) setLamp(L.head, (!!v.horn || !!v.flash) && u.t % 0.2 < 0.1, 2.5)     // flash with the horn, or to warn off a head-on
  if (p.animate) p.animate(v, dt, u.t)
}

export function dispose(group) {
  group.traverse(o => { if (o.isMesh && o.material?.userData?.base !== undefined) o.material.dispose() })
}
