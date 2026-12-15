// Pedestrians: shirt-and-trousers, kurta-pyjama, sari, salwar-kameez with dupatta. Walk cycle from speed;
// at speed 0 they idle naturally (weight shifts, breathing, looking around, phone calls, hands behind the back).
// Footprint 0.6 wide x 0.8 long. Owner: Opus.
import { THREE, person, pick, hash, mat, roundBox } from './kit.js'

const SKIN = [0x8d5a3b, 0x7a4b31, 0xa36b45, 0x5e3a26, 0xb57c52]
const BRIGHT = [0xc2185b, 0x00897b, 0xf9a825, 0x6a1b9a, 0xd84315, 0x1565c0, 0x2e7d32]

function outfitFor(id, h) {
  const skin = pick(id, SKIN, 1), hair = pick(id, [0x161210, 0x1e1612, 0x2a221c, 0x6b6560], 9)
  switch (h % 4) {
    case 0: return { look: 'shirt', p: { shirt: pick(id, [0x2b4c7e, 0x7a1f2b, 0xd9d4c5, 0x3c5a2e, 0xc48a14, 0xf0efe8], 2), pants: pick(id, [0x2b2f3a, 0x3e3a32, 0x23324a, 0x6b6356], 3), skin, hair, moustache: h % 7 < 4, sleeves: pick(id, ['short', 'long'], 4) } }
    case 1: return { look: 'kurta', p: { outfit: 'kurta', shirt: pick(id, [0xf3efe4, 0x9fb8d6, 0xe3c58f, 0xd8cbb0], 2), pants: 0xf0ece0, skin, hair, moustache: true, sleeves: 'long', shoes: 0x5a3a22 } }
    case 2: return { look: 'sari', p: { outfit: 'sari', shirt: pick(id, BRIGHT, 5), drape: pick(id, BRIGHT, 2), border: pick(id, [0xd4a82a, 0xd4a82a, 0xb3241e], 6), pants: 0x3a2a20, skin, hair: 0x120d0b, hairStyle: 'long', bindi: true, slim: true, shoes: 0x6b4a2a } }
    default: return { look: 'salwar', p: { outfit: 'salwar', shirt: pick(id, BRIGHT, 3), dress: pick(id, [0xf3efe4, 0xf9a825, 0xd84315, 0x00897b], 7), pants: pick(id, [0xf3efe4, 0x2b2f3a], 8), skin, hair: 0x120d0b, hairStyle: 'long', bindi: h % 3 === 0, slim: true, sleeves: 'long', shoes: 0x6b4a2a } }
  }
}

export function make(id) {
  const root = new THREE.Group()
  const h = hash(id)
  const { look, p: opts } = outfitFor(id, h)
  const p = person(opts)
  p.root.scale.setScalar((look === 'sari' || look === 'salwar' ? 0.93 : 0.98) + ((h >>> 5) % 7) * 0.012)
  root.add(p.root)
  const q = p.parts
  const habit = (h >>> 8) % 5          // 0: texting, 1: hands behind back, else relaxed
  if (habit === 0) q.wristR.add(roundBox(0.012, 0.13, 0.065, 0.006, mat.plastic(0x111214), { x: 0.02, y: -0.06, z: -0.01 }))
  const cadence = look === 'sari' ? 6.4 : 6
  const stride = look === 'sari' ? 0.22 : 0.24   // stride sized so the feet stay inside the 0.8 m footprint
  const ph = (h % 1000) / 159
  let gait = ph, amp = 0

  const animate = (v, dt, t) => {
    const sp = v.speed ?? 0
    gait += sp * dt * cadence   // quicker cadence for the shorter step
    amp += (Math.min(1, sp / 1.2) - amp) * Math.min(1, dt * 4)      // ease between idle and walk
    const idle = 1 - amp, s = Math.sin(gait), c = Math.cos(gait)
    // idle signals: slow weight shift, breathing, glances
    const shift = Math.sin(t * 0.42 + ph) + 0.35 * Math.sin(t * 1.13 + ph * 2)
    const breath = Math.sin(t * 1.7 + ph)
    const look = Math.sin(t * 0.31 + ph) * 0.6 + Math.sin(t * 0.83 + ph * 3) * 0.3 + (Math.sin(t * 0.17 + ph) > 0.7 ? 0.5 : 0)

    // legs: stride when walking; one leg relaxed and bent when standing
    const relaxL = Math.max(0, shift) * 0.16 * idle, relaxR = Math.max(0, -shift) * 0.16 * idle
    q.legL.rotation.set(s * stride * amp + relaxL * 0.6, 0, -0.03 * idle + 0.03 * amp)
    q.legR.rotation.set(-s * stride * amp + relaxR * 0.6, 0, 0.03 * idle - 0.03 * amp)
    q.kneeL.rotation.x = -Math.max(0, c) * 0.45 * amp - relaxL
    q.kneeR.rotation.x = -Math.max(0, -c) * 0.45 * amp - relaxR
    q.ankleL.rotation.x = -q.legL.rotation.x - q.kneeL.rotation.x
    q.ankleR.rotation.x = -q.legR.rotation.x - q.kneeR.rotation.x
    p.root.position.set(shift * 0.006 * idle, Math.abs(c) * 0.03 * amp - (relaxL + relaxR) * 0.04, 0)
    q.spine.rotation.set(0.04 * amp, Math.sin(gait) * 0.06 * amp, -shift * 0.035 * idle)
    q.spine.scale.set(1 + breath * 0.006, 1 + breath * 0.004, 1 + breath * 0.012)
    if (habit === 0) q.head.rotation.set(0.42 - 0.2 * amp + Math.sin(t * 0.7 + ph) * 0.03, Math.sin(t * 0.23 + ph) * 0.1, 0)   // eyes on the phone
    else q.head.rotation.set(Math.sin(t * 0.5 + ph) * 0.06 * idle - 0.03, look * 0.55 * idle + Math.sin(t * 0.4 + ph) * 0.08 * amp, 0)

    // arms
    if (habit === 0) {          // phone held up in front; left arm swings or hangs
      q.armR.rotation.set(-0.35, 0, 0.04); q.elbowR.rotation.set(2.15, -0.45, 0); q.wristR.rotation.set(-0.5, 0.6, 0)
      q.armL.rotation.set(-s * 0.22 * amp, 0, 0.04 * idle); q.elbowL.rotation.set(0.2 + 0.1 * idle, 0, 0)
    } else if (habit === 1 && amp < 0.5) {   // hands clasped behind the back while standing
      q.armL.rotation.set(-0.42, 0, 0.03); q.armR.rotation.set(-0.42, 0, -0.03)
      q.elbowL.rotation.set(0.5, 0, 0); q.elbowR.rotation.set(0.5, 0, 0)
      q.wristL.rotation.set(0, 0, 0.6); q.wristR.rotation.set(0, 0, -0.6)
    } else {
      const sway = Math.sin(t * 0.9 + ph) * 0.04 * idle
      q.armL.rotation.set(-s * 0.25 * amp + sway, 0, 0.02 * idle + Math.max(0, -shift) * 0.03 * idle)
      q.armR.rotation.set(s * 0.25 * amp - sway, 0, -0.02 * idle - Math.max(0, shift) * 0.03 * idle)
      q.elbowL.rotation.set(0.25 * amp + 0.18 * idle, 0, 0); q.elbowR.rotation.set(0.25 * amp + 0.18 * idle, 0, 0)
      q.wristL.rotation.set(0, 0, 0); q.wristR.rotation.set(0, 0, 0)
    }
  }
  animate({ speed: 0 }, 0, 0)
  return { root, wheels: [], steer: [], animate, lamps: {} }
}
