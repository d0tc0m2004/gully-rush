import {createHighway} from './highway.js'
import {createHighwayFlow} from './highway-flow.js'
import {DT} from './shared/vehicles.js'

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const redline=[39,65,93,118,146,172]
export const startS=96
export const initialRoute=1026

export function roadPreview(road,s){
  const points=road.sample(s,s+190,5),here=points[0]
  // The usable lane count drops at the start of the taper. Keep the
  // warning while the paint is still converging, including on a curve.
  const merge=points[1].lanes<here.lanes?here:points.find(p=>p.n<here.n)
  const turn=points.find(p=>Math.abs(p.curvature)>.0023)
  return {points,merge,turn}
}

export function highwayBike(road,s=startS,d=4.5){
  return {...road.toWorld(s,d),s,d,width:.8,length:2,speed:23,gear:4,rpm:6300,
    load:0,pitch:0,lean:0,turn:0,drift:0,slip:0,wheelAngle:0,brake:false}
}

// Direction of travel is independent of the tail's slide angle. The rider
// controls curvature. The road supplies no force towards a lane or heading.
export function accelerate(b,controls){
  const gas=clamp(controls.gas,0,1),brake=clamp(controls.brake,0,1)
  const steer=clamp(controls.steer,-1,1)
  const slide=controls.drift?clamp((b.speed-4)/8,0,1):0
  const drift=b.drift+(slide-b.drift)*(slide?.23:.135)
  const limit=controls.full?47:38.3
  const drag=.65+.0027*b.speed**2
  const drive=gas*clamp(drag+1.1*(limit-b.speed),0,10-.065*b.speed)*(1-brake)*(1-.87*drift)
  const speed=Math.max(0,b.speed+(drive-drag-brake*12.6-drift*6.3)*DT)
  const v=(speed+b.speed)*.5
  const turn=b.turn+(steer-b.turn)*.31
  const yaw=turn*Math.min(v/2.3,1.7,(15.6+drift*7.7)/Math.max(v,1))
  const slip=b.slip+(.205*drift*turn-b.slip)*.21
  const course=b.heading-b.slip+yaw*DT
  const mid=course-yaw*DT*.5
  const lean=b.lean+(clamp(Math.atan(v*yaw/12),-.9,.9)-b.lean)*.21
  let gear=b.gear
  while(gear<6&&speed*3.6>redline[gear-1]*.89)gear++
  while(gear>1&&speed*3.6<redline[gear-2]*.75)gear--
  const rpm=b.rpm+(Math.max(1550+drive*225,9000*speed*3.6/redline[gear-1])-b.rpm)*.18
  return {...b,x:b.x+v*DT*Math.sin(mid),z:b.z+v*DT*Math.cos(mid),heading:course+slip,
    drift,turn,lean,slip,speed,rpm,gear,brake:brake>.1||slide>.3,load:drive*.105,
    wheelAngle:Math.atan2(yaw*1.36,Math.max(.7,v))-slip*.8,
    pitch:b.pitch*.82+clamp((speed-b.speed)*.041,-.011,.006)}
}

export function edgeHit(road,b,p){
  // Project the oriented footprint onto the road normal. At the tightest
  // bend the tangent approximation over one metre is within a centimetre.
  const yaw=b.heading-p.heading
  const reach=Math.abs(Math.sin(yaw))+.4*Math.abs(Math.cos(yaw))
  const side=p.d<0?-1:1
  if(road.surface(p.s,p.d+reach*side)==='off')return 'Road edge'
  if(p.road.median>.5&&Math.abs(p.d)<p.road.median+reach)return 'Median barrier'
  return null
}

// flow: optional stand-in for the traffic (a friend's road, mirrored over the network).
export function createRun(seed=initialRoute,existingRoad,remoteFlow){
  const road=existingRoad??createHighway(seed)
  const rider=highwayBike(road)
  const flow=remoteFlow??createHighwayFlow(road,seed)
  flow.step(rider,0,0)
  // forward: events about other riders (and horns) for the multiplayer layer
  const state={seed,road,flow,bike:rider,prev:rider,t:0,distance:0,score:0,bonus:0,passes:0,
    chain:0,until:0,bestChain:0,crash:null,top:0,driftMeters:0,origin:startS,forward:[]}
  let lastPass=null
  const pending=[]
  // others: friends' bikes on the same road, { id, x, z, heading, speed, s }
  state.step=(controls,others=[])=>{
    if(state.crash)return []
    state.t+=DT
    const b=accelerate(state.bike,controls)
    const p=road.project(b.x,b.z,state.bike.s)
    b.s=p.s;b.d=p.d
    state.prev=state.bike;state.bike=b
    state.distance=Math.max(state.distance,p.s-state.origin)
    state.top=Math.max(state.top,b.speed)
    if(b.drift>.5&&Math.abs(b.turn)>.4)state.driftMeters+=b.speed*DT
    const events=flow.step(b,state.t,DT,others)
    const hit=flow.contact(b)
    state.crash=edgeHit(road,b,p)??(hit?({auto:'Auto rickshaw',bike:'Motorcycle',car:'Car',truck:'Truck',bus:'Bus'}[hit.type]):null)
    if(state.t>state.until)state.chain=0
    const effects=[]
    state.score=Math.floor(state.distance)+state.bonus
    if(state.crash)return effects
    for(const event of events){
      if(event.rider!==undefined){state.forward.push(event);continue}
      if(event.type==='horn'){effects.push(event);state.forward.push(event);continue}
      if(event.type!=='pass'||b.speed<8||event.speed<2)continue
      const v=event.v
      if(p.road.median>.5&&v.d*p.d<0)continue
      if(v.dir>0&&v.speed>=b.speed)continue
      pending.push({event,side:Math.sign(v.d-p.d),t:state.t})
    }
    // The traffic event marks centres crossing. Wait for the rear wheel to
    // clear the other vehicle before awarding a pass or extending the streak.
    for(let i=pending.length-1;i>=0;i--){
      const {event,t,side}=pending[i],v=event.v
      if(state.t-t>4||v.s>p.s+.2){pending.splice(i,1);continue}
      if(p.s-v.s<(v.length+b.length)*.5)continue
      pending.splice(i,1)
      const pair=lastPass&&Math.abs(t-lastPass.t)<.64&&side!==lastPass.side&&v.dir>0&&lastPass.dir>0
      lastPass={t,side,dir:v.dir}
      state.passes++
      state.chain=Math.min(8,state.chain+1)
      state.bestChain=Math.max(state.bestChain,state.chain)
      state.until=state.t+5
      const value=(pair?500:event.clearance<.4?200:100)*state.chain
      state.bonus+=value
      event.points=value
      event.label=pair?'Threaded gap':v.dir<0?'Oncoming pass':event.clearance<.4?'Close shave':'Close pass'
      effects.push(event)
    }
    state.score=Math.floor(state.distance)+state.bonus
    return effects
  }
  // This rider is out (crashed or not started) but friends are still riding:
  // keep their traffic moving around them.
  state.idle=others=>{
    if(!others.length)return
    state.t+=DT
    const [main,...rest]=others
    for(const e of flow.step(main,state.t,DT,rest))if(e.rider!==undefined||e.type==='horn')state.forward.push(e)
  }
  return state
}

// Put the rider back on the road just behind s (a friend's position), on the
// shoulder or kerb lane, wherever no vehicle is close. Starts a fresh attempt.
export function placeNear(state,s,speed=24){
  const {road,flow}=state
  for(let back=30;back<500;back+=6){
    const at=Math.max(startS,s-back),g=road.at(at)
    for(const d of [g.outer+Math.min(.55,g.shoulder*.4),road.laneD(at,1,0)]){
      const clear=flow.all.every(v=>Math.abs(v.d-d)>v.width/2+1.3||v.s-at>34||at-v.s>16)
      if(!clear)continue
      const bike={...highwayBike(road,at,d),speed:Math.max(12,Math.min(speed,30))}
      Object.assign(state,{bike,prev:bike,distance:0,score:0,bonus:0,passes:0,chain:0,until:0,
        bestChain:0,crash:null,top:0,driftMeters:0,origin:at})
      return true
    }
    if(at===startS)break
  }
  return false
}

// Prefer a completely clear start. If both lanes are busy, allow vehicles
// out to the sides, leaving a metre either side of the rider's centreline.
export function newRoute(previous=initialRoute,random=Math.random){
  let alternate
  for(let i=0;i<16;i++){
    const seed=1+Math.floor(random()*999999)
    if(seed===previous)continue
    const candidate=createRun(seed)
    const near=candidate.flow.all.filter(v=>v.dir===1&&v.s>startS-18&&v.s<startS+40)
    if(!near.length)return candidate
    if(!alternate&&near.every(v=>Math.abs(v.d-candidate.bike.d)>1+v.width/2))alternate=candidate
  }
  // Two known clear starts keep shuffle distinct even with repeated draws.
  return alternate??createRun(previous===26?38:26)
}

