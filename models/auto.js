// Auto-rickshaw (Bajaj RE class), green body + yellow canopy. Footprint 2.7 x 1.4 m. Owner: Opus.
import { THREE, mat, mesh, roundBox, profileSolid, wheel, lampMat, plate, person, pose, pick, canvasTexture, hash } from './kit.js'

// Hand-painted lettering: transparent plane facing +Z.
function paintText(lines, w, h, { color = '#111', stroke = null, px = 96, font = 'Arial Black, Arial' } = {}) {
  const tex = canvasTexture(1024, Math.round(1024 * h / w), (c, W, H) => {
    c.textAlign = 'center'; c.textBaseline = 'middle'
    lines.forEach((t, i) => {
      const size = i ? px * 0.62 : px
      c.font = `bold ${size}px ${font}`
      const y = H * (i + 0.5) / lines.length
      if (stroke) { c.lineWidth = size * 0.14; c.strokeStyle = stroke; c.strokeText(t, W / 2, y, W - 30) }
      c.fillStyle = color; c.fillText(t, W / 2, y, W - 30)
    })
  })
  return mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }), { shadow: false })
}
const SAYINGS = [['मां का आशीर्वाद', 'HORN PLEASE'], ['जय माता दी', 'HORN OK PLEASE'], ['बुरी नज़र वाले', 'तेरा मुँह काला'], ['सब्र का फल मीठा', 'USE DIPPER AT NIGHT']]

const W = 1.4

function canopyShell(width, top, low, depth, material) {
  const hw = width / 2, t = 0.035
  const s = new THREE.Shape()
  s.moveTo(-hw, low)
  s.lineTo(-hw, top - 0.22)
  s.quadraticCurveTo(-hw, top, 0, top)
  s.quadraticCurveTo(hw, top, hw, top - 0.22)
  s.lineTo(hw, low)
  s.lineTo(hw - t, low)
  s.lineTo(hw - t, top - 0.22)
  s.quadraticCurveTo(hw - t, top - t, 0, top - t)
  s.quadraticCurveTo(-hw + t, top - t, -hw + t, top - 0.22)
  s.lineTo(-hw + t, low)
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 })
  g.translate(0, 0, -depth / 2)
  return mesh(g, material)
}

export function make(id) {
  const root = new THREE.Group()
  const green = mat.paint(pick(id, [0x1d7a4a, 0x1a6d40, 0x23824f]), { rough: 0.38, metal: 0.25 })
  const yellow = mat.paint(0xf2c21b, { rough: 0.5, metal: 0.05, coat: 0.4 })
  const canvas = new THREE.MeshPhysicalMaterial({ color: 0xe8ac00, roughness: 0.85, sheen: 0.25, sheenColor: 0xffe080, sheenRoughness: 0.8 })
  const canvasDark = new THREE.MeshStandardMaterial({ color: 0xc99a0e, roughness: 0.9 })
  const piping = mat.plastic(0x1a1712)
  const h = hash(id)
  const black = mat.plastic(0x141516)

  // passenger tub
  root.add(profileSolid([[-1.33, 0.30], [-1.37, 0.66], [-1.28, 0.80], [0.28, 0.80], [0.32, 0.30]], W, green, { bevel: 0.06, round: 0.45 }))
  root.add(roundBox(W - 0.02, 0.05, 1.62, 0.02, mat.chrome(), { y: 0.62, z: 0.53 }))          // side rubbing strip
  // driver cowl / nose (narrower)
  root.add(profileSolid([[0.18, 0.32], [0.18, 0.86], [0.92, 0.98], [1.3, 0.74], [1.37, 0.44], [1.18, 0.30]], 0.92, green, { bevel: 0.06, round: 0.5 }))
  root.add(profileSolid([[0.95, 0.96], [1.28, 0.76], [1.34, 0.6], [1.1, 0.78]], 0.7, yellow, { bevel: 0.03, round: 0.5 }))  // yellow nose flash

  // canopy: yellow roof shell, rear panel, rear quarter panels
  // canvas hood stretched over steel bows: raised ribs, black piping on every edge, rolled side curtains with straps
  root.add(canopyShell(W + 0.04, 1.82, 1.38, 2.05, canvas).translateZ(0.38))
  for (const z of [-0.6, -0.05, 0.5, 1.05]) root.add(canopyShell(W + 0.05, 1.835, 1.39, 0.05, canvasDark).translateZ(z))
  for (const z of [-0.645, 1.405]) root.add(canopyShell(W + 0.05, 1.835, 1.38, 0.03, piping).translateZ(z))
  for (const sx of [-1, 1]) {
    root.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.05, 8), piping, { x: sx * (W / 2 + 0.02), y: 1.39, z: 0.38, rx: Math.PI / 2 }))
    const roll = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 14), canvasDark, { x: sx * (W / 2 - 0.01), y: 1.62, z: 0.2, rx: Math.PI / 2 })
    root.add(roll)
    for (const z of [-0.2, 0.55]) root.add(mesh(new THREE.TorusGeometry(0.056, 0.01, 6, 16), piping, { x: sx * (W / 2 - 0.01), y: 1.62, z, ry: 0 }))
  }
  root.add(roundBox(W + 0.02, 1.05, 0.05, 0.03, canvas, { y: 1.3, z: 1.38 }))
  root.add(roundBox(0.84, 0.38, 0.035, 0.06, piping, { y: 1.42, z: 1.405 }))                                       // window surround
  root.add(roundBox(0.78, 0.32, 0.03, 0.05, mat.glass(), { y: 1.42, z: 1.415 }))
  for (const sx of [-1, 1]) root.add(roundBox(0.04, 0.6, 0.42, 0.02, canvas, { x: sx * (W / 2 + 0.01), y: 1.1, z: 1.16 }))
  // rear lettering: Hindi blessing over the window, the classic plea below it, fleet number on the tub
  const say = SAYINGS[h % SAYINGS.length]
  const t1 = paintText([say[0]], 1.1, 0.16, { color: '#b3121b', px: 110, font: 'Arial' }); t1.position.set(0, 1.7, 1.41); root.add(t1)
  const t2 = paintText([say[1]], 1.1, 0.14, { color: '#14110c', px: 120 }); t2.position.set(0, 1.08, 1.41); root.add(t2)
  const t3 = paintText([say === SAYINGS[2] ? 'HORN PLEASE' : 'OK TATA'], 0.5, 0.08, { color: '#f2c21b', px: 120 }); t3.position.set(0, 0.62, 1.395); root.add(t3)
  for (const sx of [-1, 1]) {   // permit lettering on the tub sides
    const side = paintText(['PERMIT ' + (1000 + h % 8999), 'मीटर से चलें'], 0.8, 0.16, { color: '#fff8dc', stroke: '#0c3a20', px: 90 })
    side.position.set(sx * (W / 2 + 0.005), 0.48, 0.55); side.rotation.y = sx * Math.PI / 2; root.add(side)
  }
  // windscreen and its frame / roof posts
  root.add(roundBox(0.96, 0.62, 0.025, 0.06, mat.glass(), { y: 1.28, z: -0.66, rx: 0.18 }))
  for (const sx of [-1, 1]) root.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.9, 8), black, { x: sx * 0.5, y: 1.33, z: -0.64, rx: 0.18 }))
  root.add(roundBox(1.0, 0.05, 0.05, 0.02, black, { y: 0.98, z: -0.7 }))
  // fare meter on the dash, front grille bars, mirror
  const meter = new THREE.Group(); meter.position.set(-0.32, 1.06, -0.6); meter.rotation.y = 0.25
  meter.add(roundBox(0.16, 0.11, 0.08, 0.015, black))
  meter.add(mesh(new THREE.PlaneGeometry(0.11, 0.04), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a10, emissiveIntensity: 0.8 }), { y: 0.01, z: -0.041, ry: Math.PI, shadow: false }))
  root.add(meter)
  for (let i = 0; i < 4; i++) root.add(roundBox(0.34, 0.018, 0.02, 0.008, mat.chrome(), { y: 0.5 + i * 0.045, z: -1.39 + i * 0.012, rx: 0.3 }))
  root.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.25, 6), mat.chrome(), { x: -0.5, y: 1.12, z: -0.7, rz: 0.5 }))
  root.add(roundBox(0.1, 0.07, 0.02, 0.02, black, { x: -0.58, y: 1.24, z: -0.7 }))
  // seats
  root.add(roundBox(1.22, 0.16, 0.5, 0.06, mat.plastic(0x2a1c18), { y: 0.86, z: 0.85 }))
  root.add(roundBox(1.22, 0.5, 0.12, 0.06, mat.plastic(0x2a1c18), { y: 1.12, z: 1.12 }))
  root.add(roundBox(0.5, 0.12, 0.36, 0.05, mat.plastic(0x2a1c18), { y: 0.88, z: -0.12 }))

  // driver
  const driver = person({ shirt: 0xb39b6e, pants: 0x3b352c, skin: pick(id, [0x7a4b31, 0x8d5a3b, 0x5e3a26]), seated: true })
  driver.root.position.set(0, 0.06, -0.12)
  pose(driver.parts, { legs: 1.45, knees: -1.35, arms: 0.75, elbows: 0.7 })
  root.add(driver.root)

  // front fork + handlebar + mudguard steer together
  const front = wheel(0.21, 0.12, { rimColor: 0x8a8f95, x: 0, z: -1.02 })
  const steerGroup = new THREE.Group()
  steerGroup.position.set(0, 0, -1.02)
  front.pivot.position.set(0, 0.21, 0)
  steerGroup.add(front.pivot)
  steerGroup.add(mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.16, 16, 1, true, Math.PI * 0.25, Math.PI * 0.75), green, { y: 0.21, rz: Math.PI / 2 }))
  root.add(steerGroup)
  const bar = new THREE.Group(); bar.position.set(0, 1.02, -0.55)
  bar.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.7, 8), mat.chrome(), { rz: Math.PI / 2 }))
  for (const sx of [-1, 1]) bar.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 8), black, { x: sx * 0.38, rz: Math.PI / 2 }))
  root.add(bar)

  const wheels = [front]
  for (const sx of [-1, 1]) {
    const w = wheel(0.21, 0.13, { rimColor: 0x8a8f95, x: sx * 0.6, z: 0.9 })
    root.add(w.pivot); wheels.push(w)
    root.add(mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.16, 16, 1, true, Math.PI * 0.05, Math.PI * 0.9), black, { x: sx * 0.6, y: 0.21, z: 0.9, rz: Math.PI / 2 }))
  }

  // lamps
  const head = lampMat(0xfff1cf, 0.4)
  const tail = lampMat(0xff2020, 0.05), brake = lampMat(0xff2020, 0.02)
  const indL = lampMat(0xffa21a, 0.06), indR = lampMat(0xffa21a, 0.06)
  root.add(mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.08, 18), head, { y: 0.66, z: -1.33, rx: Math.PI / 2 + 0.25 }))
  root.add(mesh(new THREE.TorusGeometry(0.105, 0.015, 6, 18), mat.chrome(), { y: 0.66, z: -1.36, rx: 0.25 }))
  for (const sx of [-1, 1]) {
    root.add(roundBox(0.08, 0.06, 0.05, 0.02, sx < 0 ? indL : indR, { x: sx * 0.3, y: 0.82, z: -1.06 }))
    // rear cluster on a chrome plinth: brake (big), tail ring, amber turn below, reflector
    root.add(roundBox(0.2, 0.32, 0.04, 0.03, mat.chrome(), { x: sx * 0.5, y: 0.55, z: 1.385 }))
    root.add(roundBox(0.17, 0.29, 0.03, 0.025, black, { x: sx * 0.5, y: 0.55, z: 1.4 }))
    root.add(mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 18), brake, { x: sx * 0.5, y: 0.63, z: 1.41, rx: Math.PI / 2 }))
    root.add(mesh(new THREE.TorusGeometry(0.068, 0.012, 6, 20), tail, { x: sx * 0.5, y: 0.63, z: 1.425 }))
    root.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 14), sx < 0 ? indL : indR, { x: sx * 0.5, y: 0.47, z: 1.41, rx: Math.PI / 2 }))
    root.add(roundBox(0.05, 0.11, 0.02, 0.01, mat.paint(0xb0101a, { rough: 0.2, metal: 0.3 }), { x: sx * 0.66, y: 0.42, z: 1.36 }))
    // mudflaps behind the rear wheels
    root.add(roundBox(0.26, 0.24, 0.012, 0.01, mat.rubber(), { x: sx * 0.6, y: 0.2, z: 1.2 }))
  }
  const pr = plate(id, { commercial: true, w: 0.36, h: 0.13 }); pr.position.set(0, 0.42, 1.395); root.add(pr)
  // chrome rear guard rail
  root.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.2, 10), mat.chrome(), { y: 0.33, z: 1.44, rz: Math.PI / 2 }))
  for (const sx of [-1, 1]) root.add(mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 8), mat.chrome(), { x: sx * 0.58, y: 0.33, z: 1.4, rx: Math.PI / 2 }))
  const pf = plate(id, { commercial: true, w: 0.3, h: 0.1 }); pf.position.set(0, 0.47, -1.375); pf.rotation.y = Math.PI; pf.rotation.x = 0.4; root.add(pf)

  return { root, wheels, steer: [steerGroup, bar], lamps: { head: [head], tail: [tail], brake: [brake], indL: [indL], indR: [indR] }, driver: driver.parts }
}
