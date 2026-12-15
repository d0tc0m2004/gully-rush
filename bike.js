const dt = 1 / 60
const cityLimit = 75 / 3.6
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export function createBike(start, dimensions) {
  const { x, z, speed, heading = 0 } = start
  return { x, z, speed, heading, width: dimensions.width, length: dimensions.length, lean: 0 }
}

// Straight-road steering returns to parallel when the rider releases the controls.
// Returns a fresh sample so the camera can interpolate the last two frames.
export function stepBike(bike, input) {
  const gas = clamp(input.throttle, 0, 1)
  const brake = clamp(input.brake, 0, 1)
  const steer = clamp(input.steer, -1, 1)
  const drag = 0.55 + 0.0038 * bike.speed ** 2
  const acceleration = 5.4 * gas * (1 - brake) - 9 * brake - drag
  const speed = clamp(bike.speed + acceleration * dt, 0, cityLimit)
  const v = (bike.speed + speed) / 2
  const target = steer * Math.atan2(4.6, Math.max(9, v))
  const rate = Math.min(1, v / 3) * clamp((target - bike.heading) * 8, -8 / Math.max(v, 5), 8 / Math.max(v, 5))
  const heading = bike.heading + rate * dt
  const mid = (heading + bike.heading) / 2
  const leanTarget = Math.atan2(rate * v, 9.81)
  return {
    ...bike, heading, speed,
    x: bike.x + Math.sin(mid) * v * dt,
    z: bike.z + Math.cos(mid) * v * dt,
    lean: bike.lean + (leanTarget - bike.lean) * 0.14
  }
}

// Approximate road speed at the rev limit in each gear, in km/h.
const redline=[30,49,68,91,112]
export const townPace=58/3.6

// Free riding: hand pressure requests a turn rate, never a world heading.
// At low speeds the fork's steering lock limits curvature. At speed the
// available lateral acceleration limits bank. Release unwinds the bank only.
export function rideBike(b,input){
  const gas=clamp(input.throttle,0,1),brake=clamp(input.brake,0,1)
  const command=clamp(input.steer,-1,1)
  const drag=.46+.0046*b.speed*b.speed
  // Roll off the throttle at town pace. Opening it fully lets the engine
  // pull through the higher gears. Releasing Shift never applies the brakes.
  const extra=clamp(input.full??0,0,1)
  const power=6.9-.065*b.speed
  const normal=clamp(drag+1.35*(townPace-b.speed),0,power)
  const drive=gas*(normal+extra*(power-normal))*(1-brake)
  const acceleration=drive-brake*10.8-drag
  const speed=Math.max(0,b.speed+acceleration*dt)
  const kmh=speed*3.6
  let gear=b.gear??1
  const shiftAt=.74+.17*extra
  while(gear<5&&kmh>shiftAt*redline[gear-1])gear++
  while(gear>1&&kmh<(shiftAt-.14)*redline[gear-2])gear--
  const load=drive/6.9
  const rpmTarget=Math.max(1450+load*2300,9000*kmh/redline[gear-1])
  const rpm=(b.rpm??rpmTarget)*.85+rpmTarget*.15
  // Suspension pitch follows load transfer, including the return to rest.
  const pitch=(b.pitch??0)*.88+clamp((speed-b.speed)/dt*.004,-.046,.021)*.12
  const v=(b.speed+speed)/2
  const push=command===0?0:Math.sign(command)*Math.pow(Math.abs(command),1.36)
  const drift=(b.drift||0)*.78+(input.drift?clamp((v-2)/4,0,1)*.22:0)
  const limit=Math.min(v/2.45,1.38+drift*.42,(9.1+drift*7.6)/Math.max(v,1))
  const turn=b.turn+(push-b.turn)*(1-Math.exp(-dt*(command===0?18:10+drift*10)))
  const rate=limit*turn
  const slip=(b.slip||0)*.8+.045*drift*turn
  const mid=b.heading-(b.slip||0)+rate*dt*.5,heading=mid+rate*dt*.5+slip
  const lean=b.lean+(Math.atan2(v*rate,9.81)-b.lean)*(1-Math.exp(-dt*10))
  return {...b,x:b.x+Math.sin(mid)*v*dt,z:b.z+Math.cos(mid)*v*dt,
    heading,speed,lean,turn,brake:brake>.1,wheelAngle:Math.atan2(rate*1.34,Math.max(v,.5)),
    gear,rpm,load,pitch,slip,drift}
}
