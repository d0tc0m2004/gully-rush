import {nodes,signal,randomStream} from './town.js'
import {VEHICLES} from './shared/vehicles.js'
import {overlaps} from './sim/geometry.js'

// Town traffic. Every carriageway is measured by `offset`, metres from the
// centre line towards the left kerb (traffic keeps left). Drivers do not keep
// to lanes: each one picks the line across the road with the most room ahead,
// shows a tell first (indicator, front wheels, brake lamps), then moves. A move
// that closes a gap makes the drivers around it brake, swing out or hoot, and
// those reactions are themselves new moves for others to read.

const radius=15
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))
const lane=(edge,k)=>edge.width>=6.5?edge.width*(k===0?.705:.295):edge.width*.53
const sides=e=>e.width>=6.5?2:1
const lateral=(e,v)=>-(v.x-e.a.x)*e.dz+(v.z-e.a.z)*e.dx
const along=(e,v)=>(v.x-e.a.x)*e.dx+(v.z-e.a.z)*e.dz
// Per type: lateral speed m/s, tell seconds [min,max], chance of indicating,
// cost per metre away from the preferred line, how far from home they wander.
const LAT={bike:1.5,auto:1.0,car:.85,bus:.55,truck:.55}
const TELL={bike:[.35,.6],auto:[.6,1],car:[.85,1.35],bus:[1.2,1.7],truck:[1.1,1.6]}
const SIGNALS={bike:.3,auto:.55,car:.85,bus:1,truck:.9}
const STAY={bike:.35,auto:.75,car:1.1,bus:2.6,truck:2.4}
const WANDER={bike:1.1,auto:.7,car:.55,bus:.2,truck:.2}
const PUSHY={bike:.75,auto:.6,car:1,bus:.55,truck:.7}
const bounds=(e,v)=>[v.width/2+.32,e.width-v.width/2-.3]

function place(v){
  const e=v.edge
  v.x=e.a.x+e.dx*v.s-e.dz*v.offset
  v.z=e.a.z+e.dz*v.s+e.dx*v.offset
  v.heading=e.yaw+Math.atan2(-v.slide,Math.max(4.5,v.speed))
}
// Through a junction the rear axle follows the curve and the body pivots on
// it, so a long bus sweeps its nose wide instead of swinging its tail across
// whoever waits beside it.
function junction(v){
  const e=v.edge,n=v.next,p=e.b,d=v.length*.2,[lo,hi]=bounds(n,v)
  // Straight on keeps its line; a turn ends on the side it turned from, and a
  // long vehicle turning left hugs the kerb so its nose stays on its own side.
  const exit=!v.turn?clamp(v.offset,lo,hi):v.turn<0&&v.length>6?hi:lane(n,Math.min(v.lane,sides(n)-1))
  const x=p.x+n.dx*(radius-d)-n.dz*exit,z=p.z+n.dz*(radius-d)+n.dx*exit
  const x0=v.x-e.dx*d,z0=v.z-e.dz*d
  const cx=v.turn?p.x-e.dz*v.offset-n.dz*exit:(x0+x)/2
  const cz=v.turn?p.z+e.dx*v.offset+n.dx*exit:(z0+z)/2
  v.curve={x0,z0,cx,cz,x,z,u:0,exit,d}
}
function driveCurve(v,dt){
  const c=v.curve
  const ax=c.cx-c.x0,az=c.cz-c.z0,bx=c.x-c.cx,bz=c.z-c.cz
  const distance=2*Math.hypot(ax*(1-c.u)+bx*c.u,az*(1-c.u)+bz*c.u)
  const u=c.u=Math.min(1,c.u+v.speed*dt/Math.max(1,distance)),k=1-u
  v.heading=Math.atan2(ax*k+bx*u,az*k+bz*u)
  v.x=k*k*c.x0+2*k*u*c.cx+u*u*c.x+Math.sin(v.heading)*c.d
  v.z=k*k*c.z0+2*k*u*c.cz+u*u*c.z+Math.cos(v.heading)*c.d
  v.wheelAngle=v.turn*.094
}
export function createFlow(seed=731){
  const rand=randomStream(seed),style=randomStream(seed^0xc1a0),all=[],edges=nodes.flatMap(p=>p.ways)
  const bucket=new Map(edges.map(e=>[e,[]]))
  const inBox=new Map(nodes.map(p=>[p,[]]))
  let serial=0
  // Each driver has a habit: where across the carriageway they like to sit.
  // Spread over the whole width, so the middle of the road is not a free
  // corridor. Buses and trucks keep towards the kerb.
  function home(v){
    const e=v.edge,[lo,hi]=bounds(e,v),f=(v.line+1)/2
    v.home=lo+(hi-lo)*(v.type==='bus'||v.type==='truck'?.6+.4*f:f)
  }
  function plan(v){
    const e=v.edge,choices=e.b.ways.filter(n=>n.b!==e.a)
    const straight=choices.find(n=>n.dx===e.dx&&n.dz===e.dz)
    v.next=straight&&rand()<.55?straight:choices[Math.floor(rand()*choices.length)]
    v.turn=e.dz*v.next.dx-e.dx*v.next.dz
    // Buses call at a stop; autos pick up or drop a fare at the kerb.
    const r=rand()
    v.stop=v.type==='bus'&&r<.42&&e.length>90?e.length*.61:
      v.type==='auto'&&r<.3&&e.length>110?40+rand()*(e.length-110):0
    v.dwell=v.type==='bus'?3.8+rand()*2.5:2.2+rand()*4
    v.wait=0;v.leaving=0
    home(v)
  }
  function add(e,s,k,type,cruise){
    const id=++serial
    const v={id,type,...VEHICLES[type],edge:e,s,lane:k,offset:lane(e,k),slide:0,heading:0,
      wheelAngle:0,brake:false,indicator:null,horn:false,lean:0,speed:cruise*.82,cruise,
      patience:.78+rand()*.91,cool:0,blink:0,curve:null,
      line:style()*2-1,phase:style()*6.28,signals:style()<SIGNALS[type],
      think:style(),tell:null,hoot:0,hootCool:0,hesitate:0,tellSide:0,yielded:0,replanned:false,player:false,
      home:0,target:0,next:null,turn:0,stop:0,dwell:0,wait:0,leaving:0,prevX:0,prevZ:0,prevHeading:0}
    plan(v);v.target=v.offset;place(v)
    bucket.get(e).push(v);all.push(v)
    return v
  }
  for(const e of edges){
    const central=e.a.x===0&&e.a.z===-67&&e.dz===1
    if(central){
      // The opening: a two-car squeeze, then an auto stopping for a fare with
      // a car close behind it that has to swing out, and traffic beside that
      // has to answer the swing. None of it is scripted past the start.
      for(const [d,k,type,spd,line] of [[26,0,'car',10,0],[28,1,'car',10.6,0],
        [70,0,'auto',6.4,.3],[56,0,'car',9.6,.1],[60,1,'auto',8.2,-.2],[96,1,'bike',9,.4]]){
        const v=add(e,67+d,k,type,spd)
        v.line=line;v.home=lane(e,k)+line*.5;v.offset=v.target=v.home;place(v)
        v.cool=d<30?4.5:1.5
        if(type==='auto'&&k===0){v.stop=67+90;v.dwell=6}
        else v.stop=0
      }
      continue
    }
    for(let k=0;k<sides(e);k++){
      for(let s=22+rand()*33;s<e.length-21;s+=31+rand()*55){
        const a=rand()
        const type=a<.26?'bike':a<.48?'auto':a<.89?'car':a<.945?'bus':'truck'
        const speed=({auto:7,bus:8,truck:8,car:10,bike:10}[type])+rand()*4.3+k*2
        add(e,s,k,type,speed)
      }
    }
  }
  // A driver turning across someone stopped beside it lets them go first,
  // unless both cut across each other; then the lower id goes.
  const across=(a,b)=>a.turn!==0&&(a.turn>0?b.offset<a.offset:b.offset>a.offset)
  function occupied(v){
    const e=v.edge
    const beside=()=>v.turn&&v.s>e.length-radius-2&&bucket.get(e).some(o=>o!==v&&o.s+o.length/2>e.length-radius-3.5&&o.s-v.s<(o.length+v.length)/2+1.5&&
      across(v,o)&&!(across(o,v)&&o.id>v.id))
    if(beside()){
      if(v.yielded<2.5)return true
      // Boxed in for a whole green: give up the turn and take another way.
      const ways=e.b.ways.filter(n=>n.b!==e.a&&n!==v.next)
      const alt=ways.find(n=>n.dx===e.dx&&n.dz===e.dz)||ways[0]
      // At a corner there is no other way: go after the wait.
      if(alt&&!v.replanned){
        v.next=alt;v.turn=e.dz*alt.dx-e.dx*alt.dz;v.yielded=0;v.replanned=true
        if(beside())return true
      }
    }
    return inBox.get(e.b).some(o=>{
      if(o.edge===e){
        // From the same street, paths cross only if one turns across the
        // other's line; otherwise just keep the gap to whoever is ahead.
        if(sides(e)>sides(v.next)||across(v,o)||across(o,v))return true
        if(o.turn!==v.turn&&(o.turn||v.turn)&&Math.abs(o.offset-v.offset)<(o.width+v.width)/2+.6)return true
        return Math.abs(o.offset-v.offset)<(o.width+v.width)/2+.3&&Math.hypot(o.x-v.x,o.z-v.z)<(o.length+v.length)/2+7
      }
      if(o.edge.dz*e.dx!==o.edge.dx*e.dz)return true
      if(!(o.turn>0||v.turn>0))return false
      // After a long wait a right-turner noses into any gap in oncoming traffic.
      return true
    })
  }
  // Everyone sharing this carriageway, the rider included, as {s,offset,...}.
  // Callers skip the driver itself.
  function others(v,player){
    const e=v.edge,road=bucket.get(e)
    if(Math.abs(player.x-v.x)+Math.abs(player.z-v.z)<80){
      const off=lateral(e,player)
      if(off>-1){
        const speed=Math.max(0,player.speed*Math.cos(player.heading-e.yaw))
        return [...road,{s:along(e,player),offset:off,width:player.width,length:player.length,speed,player:true,slide:0}]
      }
    }
    return road
  }
  // Effective room ahead on a line, counting how far the leader will move.
  function room(v,off,list){
    let best=70
    for(const o of list){
      if(o===v)continue
      const ds=o.s-v.s
      if(ds>72||ds<-(v.length+o.length)/2)continue
      if(Math.abs(o.offset-off)>(v.width+o.width)/2+.3)continue
      const eff=ds-(v.length+o.length)/2+Math.max(0,o.speed)*2.2
      if(eff<best)best=eff
    }
    return best
  }
  // Is the strip between two lines clear alongside, with time for anyone
  // closing from behind? Pushy drivers accept less.
  function sweep(v,from,to,list){
    const a=Math.min(from,to),b=Math.max(from,to),push=PUSHY[v.type]
    for(const o of list){
      if(o===v)continue
      if(o.offset+o.width/2<a-v.width/2-.22||o.offset-o.width/2>b+v.width/2+.22)continue
      if(Math.abs(o.offset-from)<(o.width+v.width)/2+.05&&o.s>v.s)continue // already the leader
      const ds=o.s-v.s,half=(v.length+o.length)/2
      const front=half+1+Math.max(0,v.speed-o.speed)*.9
      // Two-wheelers closing from behind barely register in a mirror.
      const back=half+(o.player?.6:1.2)+Math.max(0,o.speed-v.speed)*(o.player?.45:1.8)*push
      if(ds<front&&ds>-back)return false
    }
    return true
  }
  function speedFor(v,eff){
    return Math.min(v.cruise,Math.sqrt(Math.max(0,6*(eff-2))))
  }
  function decide(v,list,want){
    const e=v.edge,[lo,hi]=bounds(e,v)
    const pick=want??null
    let best=v.target,score=-Infinity
    if(pick===null){
      const wander=.25*WANDER[v.type]*Math.sin(v.phase+v.s*.05)
      const pref=clamp(v.home+wander,lo,hi)
      for(const d of [0,-.6,.6,-1.2,1.2,-1.9,1.9,-2.7,2.7]){
        const off=clamp(v.target+d,lo,hi)
        if(d&&!sweep(v,v.offset,off,list))continue
        const sc=speedFor(v,room(v,off,list))-STAY[v.type]*Math.abs(off-pref)-(Math.abs(off-v.target)>.25?.25+.3*Math.abs(off-v.target):0)
        if(sc>score+.05){score=sc;best=off}
      }
    }else best=clamp(pick,lo,hi)
    if(Math.abs(best-v.target)<.3)return
    const [t0,t1]=TELL[v.type]
    // Small drifts just happen; a real change of line gets a tell.
    const big=Math.abs(best-v.offset)>1||Math.abs(best-v.offset)>.4&&room(v,v.target,list)<15
    v.tell={to:best,t:big||want!=null?t0+(t1-t0)*style():.15,signal:big&&v.signals||want!=null&&v.type!=='bike'}
  }
  function approach(v,player,time,dt){
    const e=v.edge,remain=e.length-v.s,list=others(v,player)
    let desired=v.cruise
    v.cool=Math.max(0,v.cool-dt);v.blink=Math.max(0,v.blink-dt)
    v.hoot=Math.max(0,v.hoot-dt);v.hootCool=Math.max(0,v.hootCool-dt)
    v.hesitate=Math.max(0,v.hesitate-dt)
    let cut=null
    // Followers match the leader's speed plus a correction for headway. A
    // driver already committed to a new line may creep up to an obstacle that
    // only blocks the old one, so it can nose out around it.
    for(const o of list){
      const dz=o.s-v.s
      if(o===v||dz<=0||dz>50)continue
      const reach=(v.width+o.width)*.5+.27
      const here=Math.abs(o.offset-v.offset)<reach
      if(!here)continue
      const gap=dz-(v.length+o.length)*.5,speed=o.speed
      let cap=Math.min(Math.sqrt(Math.max(0,speed*speed+9*(gap-1.5))),Math.max(0,(gap-1.35+.65*speed)/(v.patience+.65)))
      const around=Math.abs(o.offset-v.target)>=reach&&Math.abs(v.target-v.offset)>.2
      if(around)cap=Math.max(cap,gap>.45?Math.min(1.7,gap):0)
      else if(gap<1.3)cap=0
      if(cap<desired)desired=cap
      if(gap<6&&Math.abs(o.slide)>.2&&!o.player&&!around)cut=o
      if(o.player&&gap<5&&speed<v.speed-1)v.horn=true
    }
    if(cut&&v.hootCool===0&&style()<(v.type==='car'?.35:.6)){v.hoot=.55;v.hootCool=4+3*style()}
    // Bus stops and auto fares: pull to the kerb, stop, then pull back out.
    if(v.stop){
      const d=v.stop-v.s
      if(d<45&&!v.tell&&v.hesitate===0&&v.target<bounds(e,v)[1]-.2)decide(v,list,bounds(e,v)[1])
      if(d<1){
        v.wait+=dt;desired=0
        if(v.wait>v.dwell){v.stop=0;v.leaving=1}
      }else desired=Math.min(desired,Math.sqrt(Math.max(0,d)*4.2))
    }
    // Lining up for the junction: turners take the side they turn from.
    const lining=remain<radius+22
    if(lining&&!v.tell&&v.hesitate===0&&v.type!=='bike'&&sides(e)>1){
      const k=v.turn>0?1:v.turn<0?0:v.lane,[lo,hi]=bounds(e,v)
      // Scooters slip to the very edge they turn from.
      const to=lane(e,k)
      if(Math.abs(to-v.target)>.5)decide(v,list,to)
    }
    // Pulling out from a stop waits for a gap, wheels turned, indicator on.
    if(v.leaving&&!v.tell){
      v.leaving+=dt
      if(sweep(v,v.offset,v.home,list)||v.leaving>4.5){decide(v,list,v.home);v.leaving=0}
      else{desired=0;v.indicator='R';v.wheelAngle=.16}
    }
    v.think-=dt
    if(v.think<=0&&!v.tell&&!(v.stop&&v.stop-v.s<45)&&!v.leaving&&!lining&&v.cool===0&&v.hesitate===0){
      v.think=.45+.7*v.patience*style()
      decide(v,list)
    }
    // A tell runs its course, then the move goes if the strip is still clear.
    // If not, the driver hesitates: indicator on, then gives up for a while.
    if(v.tell){
      v.tell.t-=dt
      const side=v.tell.to<v.offset?1:-1
      if(v.tell.signal)v.blink=Math.max(v.blink,.3)
      v.wheelAngle=v.tell.t<.45?side*.13:v.wheelAngle*.8
      if(v.tell.t<=0){
        if(sweep(v,v.offset,v.tell.to,list)){v.target=v.tell.to;v.cool=.8+v.patience}
        else{v.hesitate=1.2+style()*1.5;v.blink=v.tell.signal?1:0}
        v.tellSide=side;v.tell=null
      }
    }
    // Abort a move half-made if someone has come alongside.
    if(!v.tell&&Math.abs(v.target-v.offset)>.15&&!sweep(v,v.offset,v.offset+Math.sign(v.target-v.offset)*.5,list)){
      v.target=v.offset;v.hesitate=.8
    }
    const shift=v.target-v.offset
    const crawl=Math.abs(shift)>.15&&v.speed<1?.3:Math.min(1,v.speed/3)
    const slide=clamp(shift*1.6,-LAT[v.type],LAT[v.type])*crawl
    v.slide+=(slide-v.slide)*Math.min(1,dt*5)
    v.offset+=v.slide*dt
    v.lane=sides(e)>1?(v.offset>e.width/2?0:1):0
    if(!v.tell&&!v.leaving)v.wheelAngle=-v.slide*.09
    const moving=Math.abs(shift)>1?(shift<0?'R':'L'):null
    v.indicator=v.leaving||v.tell?.signal?(v.leaving||(v.tell&&v.tell.to<v.offset)?'R':'L'):
      v.blink>0?(v.tellSide>0?'R':'L'):
      moving&&v.signals?moving:
      remain<42&&v.turn?(v.turn>0?'R':'L'):null
    if(v.stop&&v.stop-v.s<45)v.indicator='L'
    if(remain<58){
      const stopLine=remain-radius-v.length*.5-1.2
      const light=signal(e.b,e.dz!==0,time)
      if(light==='green'&&v.speed<.3&&stopLine<1)v.yielded+=dt
      const exitOff=lane(v.next,Math.min(v.lane,sides(v.next)-1))
      const blockedExit=bucket.get(v.next).some(o=>o.s<radius+v.length+5 &&
        Math.abs(o.offset-exitOff)<(o.width+v.width)*.5+.25)
      const conflict=occupied(v)
      if(stopLine>-.4&&((light==='red'||light==='amber'&&stopLine>v.speed*.9)||blockedExit||conflict))
        desired=Math.min(desired,Math.sqrt(6*Math.max(0,stopLine-.22)))
      if(v.turn)desired=Math.min(desired,Math.sqrt(36+5*Math.max(0,stopLine)))
    }
    return desired
  }
  function step(player,time,dt){
    for(const v of all){
      v.prevX=v.x;v.prevZ=v.z;v.prevHeading=v.heading
      const before=v.speed
      let desired
      v.horn=false
      if(v.curve){
        desired=v.turn?6.7:v.cruise
        const dx=player.x-v.x,dz=player.z-v.z,front=dx*Math.sin(v.heading)+dz*Math.cos(v.heading)
        if(front>0&&front<v.length*.5+4&&Math.abs(dx*Math.cos(v.heading)-dz*Math.sin(v.heading))<v.width*.5+.65)desired=0
      }else desired=approach(v,player,time,dt)
      if(v.hoot>0)v.horn=true
      v.speed+=clamp(desired-v.speed,-7.7*dt,(v.type==='bike'?3.6:2.4)*dt)
      v.brake=v.speed<before-.035||v.speed<.4
      const x=v.x,z=v.z,heading=v.heading,offset=v.offset,s=v.s,u=v.curve?.u
      if(v.curve)driveCurve(v,dt)
      else{v.s+=v.speed*dt;place(v)}
      const e=v.edge,region=v.curve?inBox.get(e.b):bucket.get(e)
      const touches=o=>o!==v&&Math.abs(o.x-v.x)<8&&Math.abs(o.z-v.z)<12&&overlaps(o,v)
      const crossingBlocked=!v.curve&&v.s>=e.length-radius&&occupied(v)
      // Near either end of a street, the turning vehicles in the junction
      // boxes are neighbours too.
      const boxes=o=>!v.curve&&((v.s<radius+12&&inBox.get(e.a).some(o))||(v.s>e.length-radius-12&&inBox.get(e.b).some(o)))
      if(crossingBlocked||region.some(touches)||boxes(touches)||(v.curve&&(bucket.get(v.next).some(touches)||v.curve.u<.7&&bucket.get(e).some(o=>(o.x-v.x)*Math.sin(v.heading)+(o.z-v.z)*Math.cos(v.heading)>0&&touches(o))))||touches(player)){
        // Undo the sideways part first, so a driver squeezed by a neighbour
        // still rolls forward; only if that also touches does it stop.
        if(!v.curve){
          v.offset=offset;v.slide=0;v.target=offset
          place(v)
        }
        if(v.curve||crossingBlocked||region.some(touches)||boxes(touches)||touches(player)){
          v.x=x;v.z=z;v.heading=heading;v.s=s
          if(v.curve)v.curve.u=u
          v.speed=0;v.brake=true
          continue
        }
      }
      // Riders lean into a move a moment before it starts: a tell of its own.
      if(v.type==='bike'){
        const cue=v.tell&&v.tell.t<.45?(v.tell.to<v.offset?.12:-.12):0
        const lean=clamp(-v.slide*.17+cue+(v.curve?v.turn*.3:0),-.5,.5)
        v.lean+=(lean-v.lean)*Math.min(1,dt*6)
      }
      if(v.curve?.u===1){
        inBox.get(e.b).splice(inBox.get(e.b).indexOf(v),1)
        v.edge=v.next;v.s=radius;v.offset=v.target=v.curve.exit;v.lane=Math.min(v.lane,sides(v.edge)-1)
        v.curve=null;v.slide=0;v.indicator=null;v.wheelAngle=0;v.tell=null
        bucket.get(v.edge).push(v);plan(v);v.yielded=0;v.replanned=false
      }else if(!v.curve&&v.s>=e.length-radius){
        region.splice(region.indexOf(v),1)
        v.tell=null;v.stop=0;v.leaving=0
        inBox.get(e.b).push(v);junction(v)
      }
    }
  }
  function nearby(b,range=122){
    return all.filter(v=>(v.x-b.x)**2+(v.z-b.z)**2<range*range)
  }
  return {step,nearby,all}
}
