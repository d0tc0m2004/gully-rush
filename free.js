import {createFlow} from './town-flow.js'
import {start,links,west,east,north,south,district,onRoad,randomStream} from './town.js'
import {rideBike} from './bike.js'
import {overlaps,clearance} from './sim/geometry.js'
import {start3D} from './ride3d.js'
import {roadSound} from './sound.js'
import {DT} from './shared/vehicles.js'

const $=s=>document.querySelector(s)
const hud=$('#townHud'),title=$('#townTitle'),go=$('#startTown'),event=$('#event')
const radar=$('#radar'),ctx=radar.getContext('2d')
const flow=createFlow()
const keys=new Set(),stick={x:0,gas:0,brake:0,full:0}
let touchFull=false
let bike={...start},time=0,distance=0,live=false,opened=false,full=false,back=0
let audio,sound,enabled=true,last=0,lag=0,frame=0,announceUntil=0,impact=0
let closePass=null,previous={...bike},dirty=true
// Keep one group of roadside actors per active stretch of pavement. Groups
// retain their models as the rider passes, even when their distance order changes.
const frontage=[],random=randomStream(321)
for(const e of links){
  for(let d=19;d<e.length-18;d+=20+random()*12){
    const side=random()<.5?1:-1
    const x=e.a.x+e.dx*d,z=e.a.z+e.dz*d
    const at=(s,offset,yaw)=>({x:x+e.dx*s-e.dz*offset,z:z+e.dz*s+e.dx*offset,yaw})
    const pavement=k=>k*(e.width+(e.a.x===west&&e.dz&&k===1?1.6:2.53))
    const parked=at(0,side*(e.width+1.11),e.yaw+side*.32)
    const shopper=at(3,pavement(side),e.yaw+side*(random()<.6?1.5:-1.38))
    const origin=at(0,pavement(-side),e.yaw)
    frontage.push({e,x,z,parked,shopper,origin,walker:{},side,phase:random()*6.28,rate:.16+random()*.062})
  }
}
const crowd=Array(6).fill(null),poses=[]
let crowdAt=-1,crowdX=0,crowdZ=0
function props(b){
  if(time-crowdAt>.25||(b.x-crowdX)**2+(b.z-crowdZ)**2>100){
    crowdAt=time;crowdX=b.x;crowdZ=b.z
    const candidates=[]
    for(const p of frontage){
      const d=(b.x-p.x)**2+(b.z-p.z)**2
      if(d>85*85)continue
      p.priority=d*(crowd.includes(p)?.72:1)
      candidates.push(p)
    }
    const keep=candidates.sort((a,b)=>a.priority-b.priority).slice(0,crowd.length)
    for(let i=0;i<crowd.length;i++)if(!keep.includes(crowd[i]))crowd[i]=null
    for(const p of keep)if(!crowd.includes(p))crowd[crowd.indexOf(null)]=p
  }
  poses.length=0
  for(const p of crowd){
    if(!p){poses.push(null,null,null);continue}
    const a=time*p.rate+p.phase,u=6.7*Math.sin(a),c=Math.cos(a)
    p.walker.x=p.origin.x+p.e.dx*u;p.walker.z=p.origin.z+p.e.dz*u
    p.walker.yaw=p.e.yaw+Math.atan2(-p.side*.075,c)
    p.walker.speed=Math.abs(6.7*p.rate*c)
    poses.push(p.parked,p.shopper,p.walker)
  }
  return poses
}

const world=start3D({town:true,props,groupCount:crowd.length})
// The traffic clock runs at half the bike rate. Move between the last two
// traffic samples, taking the short arc when a junction crosses +/- pi.
const near=(b,mix=1)=>flow.nearby(b,126).map(v=>{
  const x=v.x+((v.prevX??v.x)-v.x)*(1-mix),z=v.z+((v.prevZ??v.z)-v.z)*(1-mix)
  const delta=(v.prevHeading??v.heading)-v.heading
  const heading=v.heading+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-mix)
  return {id:v.id,type:v.type,x,z,width:v.width,length:v.length,heading,
    speed:v.speed,wheelAngle:v.wheelAngle,lean:v.lean,indicator:v.indicator,
    brake:v.brake,horn:v.horn,range:(x-b.x)**2+(z-b.z)**2}
})
const traffic=near(bike)
await world.prepare(traffic,bike)
world.draw(bike,traffic,0)
const flat=$('canvas')
flat.before(world.canvas);flat.hidden=true
$('#view').hidden=false
$('#view').addEventListener('click',()=>dirty=true)

function say(text,seconds=1.4){
  event.textContent=text;announceUntil=time+seconds
}
function audioOn(){
  if(!enabled||!window.AudioContext)return
  if(!audio){audio=new AudioContext();sound=roadSound(audio)}
  audio.resume()
}
function note(f,hz,duration,volume,side=0){
  if(!audio||!enabled)return
  const osc=audio.createOscillator(),gain=audio.createGain(),pan=audio.createStereoPanner(),now=audio.currentTime
  osc.type='triangle';osc.frequency.value=f;pan.pan.value=side
  osc.frequency.exponentialRampToValueAtTime(hz,now+duration)
  gain.gain.value=volume;gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
  osc.connect(gain).connect(pan).connect(audio.destination);osc.start();osc.stop(now+duration)
}
function horn(side=0,vehicle){
  if(!vehicle){
    note(370,365,.42,.12,side);note(476,472,.36,.1,side)
    return
  }
  const hz=({truck:245,bus:273,car:385,auto:470,bike:522}[vehicle.type]||385)+vehicle.id%29
  const volume=.11/(1+.11*Math.sqrt(vehicle.range))
  note(hz,hz*.98,.29,volume,side)
  note(hz*1.23,hz*1.21,.23,volume*.8,side)
}
function resetKeys(){
  keys.clear()
  stick.x=stick.brake=stick.gas=stick.full=0
  touchFull=false
  $('#touch [data-key="w"]').classList.remove('fullGas')
  for(const b of document.querySelectorAll('[data-key]'))b.classList.remove('down')
}
function setLive(on){
  live=on
  document.body.classList.toggle('riding',live)
  title.hidden=live||full;hud.hidden=!live&&!full
  $('#pause').hidden=!live
  if(live){
    opened=true;audioOn();last=performance.now();lag=0;dirty=true
  }else{
    resetKeys();sound?.quiet()
    $('#townTitle h1').innerHTML='Ride<br><b>paused</b>'
    $('#townText').textContent=district(bike.x,bike.z)+'  •  '+(distance/1000).toFixed(2)+' km ridden'
    $('#recover').hidden=false;$('#townMap').hidden=false;go.textContent='Resume  ↗'
  }
}
function toggleMap(){
  if(!opened)return
  full=!full
  hud.classList.toggle('full',full)
  setLive(!full)
  say(full?'Tap the map or press M to ride':'',0)
  dirty=true
}
function recover(){
  let pick=Infinity,next
  for(const e of links){
    const pos=(bike.x-e.a.x)*e.dx+(bike.z-e.a.z)*e.dz
    const dir=Math.cos(bike.heading-e.yaw)>=0?1:-1
    for(const adjust of [0,-7,7,-15,15]){
      const s=Math.max(20,Math.min(e.length-20,pos+adjust))
      const x=e.a.x+s*e.dx-dir*e.dz*e.width*.5,z=e.a.z+s*e.dz+dir*e.dx*e.width*.5
      const d=Math.hypot(x-bike.x,z-bike.z)
      if(d<pick&&flow.nearby({x,z},7).length===0){
        pick=d;next={...start,x,z,heading:e.yaw+(dir<0?Math.PI:0),speed:0,gear:1,rpm:1450}
      }
    }
  }
  if(next){previous=bike=next;crowdAt=-1;closePass=null;dirty=true}
  setLive(true)
}
go.textContent='Ride  ↗';go.disabled=false
go.onclick=()=>setLive(true)
$('#pause').onclick=()=>setLive(false)
radar.onclick=toggleMap
$('#townMap').onclick=e=>{e.preventDefault();toggleMap()}
$('#recover').onclick=e=>{e.preventDefault();recover()}
$('#sound').onclick=()=>{
  enabled=!enabled
  if(enabled)audioOn()
  else if(audio){sound.quiet();audio.suspend()}
  $('#sound').textContent=enabled?'Sound on':'Sound off'
}
const key=e=>({ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d'}[e.key]||e.key.toLowerCase())
onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  const k=key(e)
  if(['w','a','s','d',' ','enter'].includes(k))e.preventDefault()
  if(e.repeat)return
  if(k==='m'||(full&&k==='escape')){toggleMap();return}
  if(full)return
  if(k==='c')$('#view').click()
  if(k==='p'||k==='escape'){setLive(!live);return}
  if(!live&&['w','enter',' '].includes(k))setLive(true)
  if(live){
    keys.add(k)
    if(e.shiftKey)keys.add('shift')
    if(k==='h')horn()
  }
}
onkeyup=e=>keys.delete(key(e))
onblur=()=>{if(live)setLive(false)}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&live)setLive(false)})
for(const button of document.querySelectorAll('[data-key]')){
  const k=button.dataset.key
  let startY=0,pointer=null
  button.onpointerdown=e=>{
    if(pointer!==null)return
    pointer=e.pointerId;startY=e.clientY
    button.setPointerCapture(pointer);keys.add(k);button.classList.add('down')
  }
  button.onpointermove=e=>{
    if(k!=='w'||pointer!==e.pointerId||!live)return
    touchFull=startY-e.clientY>(touchFull?15:31)
    button.classList.toggle('fullGas',touchFull)
  }
  button.onlostpointercapture=e=>{
    if(pointer!==e.pointerId)return
    pointer=null;keys.delete(k);button.classList.remove('down','fullGas')
    if(k==='w')touchFull=false
  }
}
function pad(){
  const p=navigator.getGamepads?.()[0]
  if(!p){stick.x=stick.gas=stick.brake=stick.full=0;return}
  const a=p.axes[0]||0
  stick.x=Math.sign(a)*Math.max(0,(Math.abs(a)-.09)/.91)
  const trigger=p.buttons[7]?.value||0
  stick.brake=p.buttons[6]?.value||0
  stick.gas=Math.min(1,trigger/.75)
  stick.full=Math.max(0,(trigger-.75)*4)
}
function drawMap(b){
  const size=full?960:340
  if(radar.width!==size)radar.width=radar.height=size
  const k=full?size/2080:size/375,ox=full?(west+east)*.5:b.x,oz=full?(south+north)*.5:b.z
  ctx.fillStyle=full?'#142a32':'#091823df';ctx.fillRect(0,0,size,size)
  ctx.save()
  ctx.translate(size*.5,size*(full?.5:.61))
  if(!full)ctx.rotate(-b.heading)
  ctx.scale(k,k);ctx.translate(-ox,oz)
  ctx.fillStyle='#215b72';ctx.fillRect(west-1500,-north-500,1486,2800)
  ctx.lineCap='round'
  for(const e of links){
    ctx.lineWidth=full?9:e.width*1.9
    ctx.strokeStyle=e.width>6?'#a8bac2':'#607582'
    ctx.beginPath();ctx.moveTo(e.a.x,-e.a.z);ctx.lineTo(e.b.x,-e.b.z);ctx.stroke()
  }
  if(full){
    ctx.font='bold 43px system-ui';ctx.textAlign='center';ctx.fillStyle='#ffe4a4'
    ctx.strokeStyle='#142a32';ctx.lineWidth=12;ctx.lineJoin='round'
    for(const [x,z] of [[-725,210],[-420,60],[105,39],[110,429],[508,221],[826,487],[283,709],[120,-587]]){
      ctx.strokeText(district(x,z),x,-z);ctx.fillText(district(x,z),x,-z)
    }
  }else{
    for(const v of flow.nearby(b,175)){
      ctx.fillStyle=v.brake?'#ff7658':'#f5f4db';ctx.beginPath();ctx.arc(v.x,-v.z,2.9,0,7);ctx.fill()
    }
  }
  ctx.translate(b.x,-b.z);if(full)ctx.rotate(b.heading)
  const f=1/k
  ctx.fillStyle='#ffbe45';ctx.strokeStyle='#102633';ctx.lineWidth=4*f
  ctx.beginPath();ctx.moveTo(0,-21*f);ctx.lineTo(15*f,15*f);ctx.lineTo(0,9*f);ctx.lineTo(-15*f,15*f);ctx.closePath();ctx.stroke();ctx.fill()
  ctx.restore()
  $('#district').textContent=district(b.x,b.z)
  $('#mileage').textContent=(distance/1000).toFixed(2)+' km  ·  '+Math.round(b.speed*3.6)+' km/h'
}
function bump(){
  if(time>impact){note(127,31,.31,.27);impact=time+.48}
}
function step(){
  previous=bike;time+=DT;frame++
  const throttle=Math.max(+keys.has('w'),stick.gas)
  const steer=(keys.has('d')-keys.has('a'))||stick.x
  const drift=keys.has(' ')&&Math.abs(steer)>.1
  const brake=Math.max(+keys.has('s'),drift?.47:+keys.has(' '),stick.brake)
  const full=(touchFull||keys.has('shift'))?1:stick.full
  let next=rideBike(bike,{throttle,brake,steer,full,drift})
  back=(keys.has('s')||stick.brake>.5)&&bike.speed===0?back+DT:0
  if(back>.45){
    next.heading=bike.heading-steer*.011
    next.x=bike.x-.036*Math.sin(next.heading);next.z=bike.z-.036*Math.cos(next.heading)
  }
  if(!onRoad(next)){
    if(bike.speed>3)bump()
    next={...next,x:bike.x,z:bike.z,heading:bike.heading,speed:0}
  }
  let left=null,right=null
  const sin=Math.sin(next.heading),cos=Math.cos(next.heading)
  for(const v of flow.nearby(bike,15)){
    if(overlaps(next,v)){
      if(bike.speed>2)bump()
      next={...next,x:bike.x,z:bike.z,heading:bike.heading,speed:0}
      closePass=null;break
    }
    const x=v.x-next.x,z=v.z-next.z
    if(Math.abs(x*sin+z*cos)>v.length*.5+.7||Math.abs(v.speed)>next.speed-.2||Math.cos(v.heading-next.heading)<.7)continue
    const gap=clearance(next,v)
    if(gap<1.4){
      if(x*cos-z*sin<0){if(!left||left.gap>gap)left={v,gap}}
      else if(!right||right.gap>gap)right={v,gap}
    }
  }
  if(left&&right&&next.speed>6&&left.gap+right.gap<1.2){
    if(!closePass)closePass={a:left.v,b:right.v,width:Infinity,t:time}
    closePass.width=Math.min(closePass.width,left.gap+right.gap+next.width)
  }
  if(closePass){
    const ahead=v=>(next.x-v.x)*sin+(next.z-v.z)*cos>1+v.length*.5
    if(ahead(closePass.a)&&ahead(closePass.b)){
      say(closePass.width.toFixed(2)+' m gap  •  '+Math.round(next.speed*3.6)+' km/h')
      note(320,720,.22,.065);closePass=null
    }else if(time-closePass.t>4||next.speed<2)closePass=null
  }
  distance+=Math.hypot(bike.x-next.x,bike.z-next.z)
  bike=next
  if(frame%2===0)flow.step(bike,time,DT*2)
  if(time>announceUntil)event.textContent=''
}
let lastHorn=0
function render(now){
  if(live){
    pad()
    lag+=Math.max(0,Math.min(.16,(now-last)*.001))
    while(lag>=DT){step();lag-=DT}
  }
  last=now
  if(live||dirty){
    dirty=false
    const alpha=live?lag/DT:1,b={...bike}
    for(const k of ['x','z','heading','speed','turn','lean','pitch','wheelAngle','rpm','load'])b[k]=previous[k]+(bike[k]-previous[k])*alpha
    const nearby=near(b,live?(frame%2+alpha)*.5:1)
    if(enabled&&live){
      sound?.ride(b,nearby,keys.has('w')||stick.gas>.2)
      const alert=nearby.find(v=>v.horn&&v.range<75)
      if(alert&&time-lastHorn>2){
        const side=(alert.x-b.x)*Math.cos(b.heading)-(alert.z-b.z)*Math.sin(b.heading)
        horn(Math.max(-.85,Math.min(.85,side*.2)),alert);lastHorn=time
      }
    }
    world.draw(b,nearby,time)
    drawMap(b)
  }
  requestAnimationFrame(render)
}
onresize=()=>dirty=true
requestAnimationFrame(render)
