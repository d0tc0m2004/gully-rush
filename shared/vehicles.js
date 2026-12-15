// Shared contract (D: HANDOFF 004/005). Change only after an AGREED in HANDOFF.md.
// Units: metres, seconds, radians. Road frame: z = distance along road (+ forward),
// x = lateral from the left kerb (+ toward the centre / rider's right). Traffic keeps left.
// heading 0 = facing +z; positive heading / steer / wheelAngle turn right (+x).
// Every position (x, z) is the CENTRE of the vehicle's footprint box.

export const DT = 1 / 60

// length x width in metres. Used for both drawing and collision.
export const VEHICLES = Object.freeze({
  bike:       Object.freeze({ length: 2.0,  width: 0.8 }),
  auto:       Object.freeze({ length: 2.7,  width: 1.4 }),
  car:        Object.freeze({ length: 4.2,  width: 1.75 }),
  bus:        Object.freeze({ length: 11.0, width: 2.5 }),
  truck:      Object.freeze({ length: 8.0,  width: 2.4 }),
  cow:        Object.freeze({ length: 2.2,  width: 0.8 }),
  pedestrian: Object.freeze({ length: 0.8,  width: 0.6 })
})
