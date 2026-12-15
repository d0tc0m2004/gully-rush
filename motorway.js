import {start3D} from './ride3d.js'
import {buildHighway} from './highway-scene.js'
import {createRun,newRoute,roadPreview,placeNear} from './highway-ride.js'
import {roadSound} from './sound.js'
import {DT} from './shared/vehicles.js'
import {multiplayer,COLOURS} from './multiplayer.js'

const $=q=>document.querySelector(q)
const format=v=>Math.floor(v).toLocaleString('en-US')
const km=m=>m<1000?Math.floor(m)+' m':(m/1000).toFixed(2)+' km'
const names={ghat:'Ghat bends',fields:'Farmland',village:'Village',expressway:'Expressway',town:'Town bypass'}
const canvas=$('#ahead'),pen=canvas.getContext('2d')
const keys=new Set(),pressed=new Set(),storage='gully-rush:highway:1'
let run=createRun(),mode='menu',enabled=true,context,sound,best=0,dirty=true,lag=0,last=0
let wasHorn=false,touchFull=false,lastBlip=-1,until=0,previewAt=-1,mp=null
try{best=Number(localStorage.getItem(storage))||0}catch{}
const world=start3D({highway:true,groupCount:0,scenery:scene=>buildHighway(scene,()=>run)})
function frame(alpha){
  const b={...run.bike,hero:mode==='menu'}
  for(const k of ['s','x','z','speed','turn','pitch','lean','slip','heading','wheelAngle','rpm','load']){
    b[k]=run.prev[k]+(b[k]-run.prev[k])*alpha
  }
  const origin=run.road.at(Math.floor(b.s/128)*128)
  b.ox=origin.x;b.oz=origin.z
  const vehicles=run.flow.nearby(b,202).map(v=>{
    const x=v.prevX+(v.x-v.prevX)*alpha,z=v.prevZ+(v.z-v.prevZ)*alpha
    return {id:v.id,type:v.type,x:x-b.ox,z:z-b.oz,speed:v.speed,length:v.length,width:v.width,
      heading:v.prevHeading+(v.heading-v.prevHeading)*alpha,lean:v.lean,wheelAngle:v.wheelAngle,
      brake:v.brake,indicator:v.indicator,horn:v.horn,flash:v.flash,range:(x-b.x)**2+(z-b.z)**2}
  })
  for(const f of mp?.bikes()??[]){
    if(!f.live)continue
    vehicles.push({...f,x:f.x-b.ox,z:f.z-b.oz,range:(f.x-b.x)**2+(f.z-b.z)**2})
  }
  b.x-=b.ox;b.z-=b.oz
  return {b,vehicles}
}
const initial=frame(1)
initial.b.hero=false
await world.prepare(initial.vehicles,initial.b)
const flat=$('canvas')
flat.before(world.canvas);flat.hidden=true

// Riding with friends: see multiplayer.js
mp=multiplayer({
  run:()=>run,
  live:()=>mode==='live'&&!run.crash,
  replace(next){run=next;world.resetTraffic();previewAt=-1;change('menu')},
  ended(message){crewNote(message)},
  changed(){crew()}
})
let rosterAt=0
function crewNote(text){$('#crewStatus').textContent=text||''}
function crew(){
  const active=mp.active,guest=mp.role==='guest'
  $('#roadCode').textContent=mp.code
  $('#joinForm').hidden=guest||mp.joining
  $('#leaveRoad').hidden=!(guest||mp.joining||mp.role==='host'&&active)
  $('#leaveRoad').textContent=guest||mp.joining?'Leave road':'End session'
  $('#myCode').hidden=guest
  crewNote(mp.status)
  $('#shuffle').hidden=mode==='paused'||active
  $('#stopRun').hidden=mode!=='live'||active
  if(guest&&mode==='menu')$('#rideOut span').textContent='Join ride'
  roster()
  backgroundTicks(active)
}
function roster(){
  const list=$('#roster')
  list.hidden=!mp.active
  if(!mp.active)return
  const me=run.bike.s
  list.replaceChildren(...mp.roster().map(r=>{
    const row=document.createElement('div'),dot=document.createElement('i'),label=document.createElement('span'),gap=document.createElement('b')
    dot.style.background=r.me?'#d8362c':COLOURS[r.c]
    label.textContent=r.name
    const ahead=r.s-me
    gap.textContent=r.me?'':!r.live?'out':Math.abs(ahead)<15?'beside you':(ahead>0?'+':'−')+km(Math.abs(ahead))
    row.append(dot,label,gap)
    return row
  }))
}
$('#riderName').value=mp.name==='Rider'?'':mp.name
$('#copyCode').onclick=async()=>{
  try{await navigator.clipboard.writeText(mp.code);$('#copyCode').textContent='Copied'}
  catch{$('#copyCode').textContent=mp.code}
  setTimeout(()=>$('#copyCode').textContent='Copy',1600)
}
$('#joinCode').oninput=e=>{e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5)}
$('#joinForm').onsubmit=async e=>{
  e.preventDefault()
  document.activeElement?.blur()
  const name=$('#riderName').value.trim()
  if(name)mp.setName(name)
  try{
    const w=await mp.join($('#joinCode').value,name||undefined)
    crewNote('Connected to '+w.name+'. Press Join ride.')
  }catch(err){crewNote(err.message)}
  crew()
}
$('#riderName').onchange=e=>mp.setName(e.target.value)
$('#leaveRoad').onclick=()=>{mp.leave();crew()}

function audio(){
  if(!enabled||!window.AudioContext)return
  if(!context){context=new AudioContext();sound=roadSound(context)}
  context.resume()
}
function tone(start,end,vol,len,pan=0,wave='triangle'){
  if(!enabled||!context)return
  const o=context.createOscillator(),g=context.createGain(),p=context.createStereoPanner(),t=context.currentTime
  o.type=wave;p.pan.value=pan;o.frequency.value=start;o.frequency.exponentialRampToValueAtTime(end,t+len)
  g.gain.value=.0001;g.gain.exponentialRampToValueAtTime(vol,t+.012)
  g.gain.setValueAtTime(vol*.85,t+len*.55);g.gain.exponentialRampToValueAtTime(.0001,t+len)
  o.connect(g).connect(p).connect(context.destination);o.start();o.stop(t+len)
}
function honk(e){
  const b=run.bike,v=e?.v,dx=v?v.x-b.x:0,dz=v?v.z-b.z:0,r=Math.hypot(dx,dz)
  if(r>64||v&&run.t-lastBlip<.18)return
  if(v)lastBlip=run.t
  const f=v?({truck:249,bus:283,car:381,bike:503,auto:439}[v.type])+v.id%29:414
  const vol=.108/(1+r*.083),len=e?.length||.34
  const pan=Math.min(.92,Math.max(-.92,(dx*Math.cos(b.heading)-dz*Math.sin(b.heading))*.22))
  tone(f,f*.99,vol,len,pan)
  tone(f*1.24,f*1.23,vol*.7,len*.93,pan)
}
function change(next){
  mode=next;dirty=true;lag=0;last=performance.now()
  const riding=mode==='live',home=mode==='menu',lost=mode==='over'
  document.body.classList.toggle('riding',riding)
  $('#runHud').hidden=$('#stopRun').hidden=!riding
  $('#crew').hidden=riding
  $('#logo').hidden=!home;$('#runResult').hidden=riding||home
  $('#impact').hidden=!lost
  $('#rideOut span').textContent=lost?'Retry':home?'Start ride':'Resume'
  $('#shuffle').hidden=mode==='paused'||!!mp?.active
  if(mp)crew()
  $('#cameraMode span').textContent=$('#view').textContent==='Chase'?'Rider':'Chase'
  if(riding){audio();return}
  keys.clear();pressed.clear();wasHorn=touchFull=false
  document.querySelectorAll('[data-move]').forEach(el=>el.classList.remove('down','fullGas'))
  sound?.quiet()
  if(home){
    $('#section').textContent='ENDLESS HIGHWAY';$('#distance').textContent='Western Ghats'
  }else{
    $('#reason').textContent=lost?'Game over  /  '+run.crash:'Endless highway'
    $('#headline').textContent=lost?'Wiped out':'Paused'
    $('#total').textContent=format(run.score);$('#lengthRun').textContent=km(run.distance)
    $('#passes').textContent=run.passes
  }
  if(lost){
    tone(130,21,.22,.44,0,'sawtooth')
    tone(65,25,.32,.61)
    if(run.score>best){
      best=run.score
      try{localStorage.setItem(storage,String(best))}catch{}
    }
  }
  $('#recordRun').textContent=format(best)
}
function rejoin(){
  // Back on the road next to a friend who is still riding
  if(!mp.active||!mp.respawn())return false
  keys.clear();pressed.clear();wasHorn=touchFull=false;until=0;lastBlip=previewAt=-1;$('#moment').textContent=''
  change('live')
  return true
}
function restart(shuffle=false){
  if(mp.active&&rejoin())return
  if(mp.role==='guest'){placeNear(run,run.bike.s+40,20);change('live');return}
  const road=run.distance<7600?run.road:undefined
  run=shuffle?newRoute(run.seed):createRun(run.seed,road)
  world.resetTraffic()
  keys.clear();pressed.clear();wasHorn=touchFull=false;until=0;lastBlip=previewAt=-1;$('#moment').textContent=''
  change('live')
}
function start(){
  if((mode==='over'||mode==='menu')&&mp.active&&rejoin())return
  if(mode==='over')restart()
  else change('live')
}
function camera(){
  $('#view').click()
  $('#cameraMode span').textContent=$('#view').textContent==='Chase'?'Rider':'Chase'
  dirty=true
}
function pause(){
  if(mp.active)return   // the road keeps going for friends
  if(mode==='live')change('paused')
  else if(mode==='paused')start()
}
$('#cameraMode').onclick=camera
$('#audioMode').onclick=()=>{
  enabled=!enabled
  $('#audioMode').setAttribute('aria-pressed',enabled)
  $('#soundWaves').setAttribute('d',enabled?'M16 8q4 4 0 8M19 5q7 7 0 14':'M17 9l5 6M22 9l-5 6')
  if(enabled&&mode==='live')audio()
  else if(!enabled)context?.suspend()
}
$('#stopRun').onclick=pause
$('#shuffle').onclick=()=>{if(!mp.active)restart(true)}
$('#rideOut').disabled=false
$('#rideOut').onclick=start
const key=e=>({ArrowLeft:'a',ArrowRight:'d',ArrowUp:'w',ArrowDown:'s'}[e.key]||e.key.toLowerCase())
// A press and release can both arrive before the next physics tick.
// Preserve that tap for one tick, including during a slow render frame.
function press(k){keys.add(k);pressed.add(k)}
onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  if(e.target.closest?.('input,textarea'))return
  const k=key(e)
  if(['w','a','d','s',' ','enter'].includes(k))e.preventDefault()
  if(e.repeat)return
  if(k==='c')return camera()
  if(k==='r')return restart()
  if(k==='n'&&mode!=='live'&&!mp.active)return restart(true)
  if(k==='p'||k==='escape')return pause()
  if(mode!=='live'&&(k==='enter'||k==='w'&&mode!=='over'))start()
  if(mode==='live'){
    press(k)
    if(e.shiftKey)keys.add('shift')
  }
}
onkeyup=e=>keys.delete(key(e))
onblur=()=>{if(mode==='live'&&!mp.active)pause()}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='live'&&!mp.active)pause()})
for(const el of document.querySelectorAll('[data-move]')){
  const k=el.dataset.move
  let from=0
  el.onpointerdown=e=>{
    from=e.clientY;el.setPointerCapture(e.pointerId);press(k);el.classList.add('down')
  }
  el.onpointermove=e=>{
    if(k==='w'&&el.hasPointerCapture(e.pointerId)){
      touchFull=from-e.clientY>28
      el.classList.toggle('fullGas',touchFull)
    }
  }
  el.onlostpointercapture=()=>{keys.delete(k);if(k==='w')touchFull=false;el.classList.remove('down','fullGas')}
}
function controls(){
  const pad=navigator.getGamepads?.()[0],a=pad?.axes[0]||0
  const trigger=pad?.buttons[7]?.value||0
  const held=k=>keys.has(k)||pressed.has(k)
  const input={gas:Math.max(+held('w'),Math.min(1,trigger/.8)),full:held('shift')||touchFull||trigger>.92,
    steer:(held('d')-held('a'))||Math.sign(a)*Math.max(0,(Math.abs(a)-.09)/.91),
    brake:Math.max(+held('s'),pad?.buttons[6]?.value||0),horn:held('h')||pad?.buttons[2]?.pressed,
    drift:held(' ')||pad?.buttons[0]?.pressed}
  pressed.clear()
  return input
}
function advance(input){
  if(input.horn&&!wasHorn){run.flow.honk();honk()}
  wasHorn=input.horn
  const events=run.step(input,mp.role==='host'?mp.others():[])
  mp.afterTick(!run.crash)
  for(const event of events){
    if(event.type==='horn')honk(event)
    if(event.points){
      $('#moment').textContent=event.label+'   +'+format(event.points)
      until=run.t+1.12
      tone(325+run.chain*39,620+run.chain*46,.055,.15)
    }
  }
  if(run.crash)change('over')
}
function navigation(){
  if(run.t<previewAt)return
  previewAt=run.t+.08
  const b=run.bike,{points,merge,turn}=roadPreview(run.road,b.s),g=points[0]
  $('#section').textContent=names[g.zone].toUpperCase()
  $('#distance').textContent=km(run.distance)
  const sin=Math.sin(g.heading),cos=Math.cos(g.heading)
  const route=points.map(p=>{
    const x=p.x-g.x,z=p.z-g.z,yaw=p.heading-g.heading
    const width=p.outer*1.8+2
    return {x:(x*cos-z*sin)*1.16+b.d*1.8,y:276-(x*sin+z*cos)*1.23,
      dx:width*Math.cos(yaw),dy:width*Math.sin(yaw)}
  })
  const c=pen
  c.clearRect(0,0,280,310);c.lineCap='round';c.lineJoin='round'
  const fit=Math.min(1,129/Math.max(...route.map(q=>Math.abs(q.x)+Math.abs(q.dx))))
  c.save();c.translate(140,0);c.scale(fit,1)
  c.beginPath()
  for(const p of route)c.lineTo(p.x-p.dx,p.y-p.dy)
  for(let i=route.length-1;i>=0;i--){
    const p=route[i];c.lineTo(p.x+p.dx,p.y+p.dy)
  }
  c.closePath()
  c.strokeStyle='#10212ee0';c.lineWidth=10;c.stroke()
  c.fillStyle='#283848';c.fill()
  c.strokeStyle='#edf4ef';c.lineWidth=3;c.stroke()
  c.beginPath()
  for(let i=0;i<route.length;i++){
    const p=route[i]
    if(points[i].median<.5&&i%2)c.moveTo(p.x,p.y)
    else c.lineTo(p.x,p.y)
  }
  c.strokeStyle='#ffc349';c.lineWidth=2.3;c.stroke()
  // Friends on the stretch ahead
  for(const f of mp.bikes()){
    if(!f.live||f.s<b.s-25||f.s>points[points.length-1].s)continue
    const p=run.road.project(f.x,f.z,f.s),q=run.road.at(p.s)
    const x=q.x-g.x,z=q.z-g.z,yaw=q.heading-g.heading
    const cx=(x*cos-z*sin)*1.16+b.d*1.8-p.d*1.8*Math.cos(yaw),cy=276-(x*sin+z*cos)*1.23-p.d*1.8*Math.sin(yaw)
    c.beginPath();c.arc(cx,cy,7,0,Math.PI*2)
    c.fillStyle=COLOURS[f.c];c.strokeStyle='#fff';c.lineWidth=2.5;c.fill();c.stroke()
  }
  c.restore()
  const warning=merge||turn
  const distance=warning?Math.round(warning.s-b.s):0
  const label=merge?'LANES MERGE':turn?(turn.curvature<0?'↰ LEFT':'↱ RIGHT'):(g.n*2)+' LANES'
  $('#advisory').textContent=label+(distance?'  '+distance+' m':'')
  $('#advisory').classList.toggle('merge',!!merge)
  c.save();c.translate(140,276);c.rotate(b.heading-g.heading)
  c.beginPath();c.moveTo(0,-23);c.lineTo(16,15);c.lineTo(0,10);c.lineTo(-16,15);c.closePath()
  c.fillStyle='#ffbd25';c.strokeStyle='#131a23';c.lineWidth=4;c.fill();c.stroke();c.restore()
}
function draw(){
  const riding=mode==='live'
  const {b,vehicles}=frame(riding?lag/DT:1)
  world.draw(b,vehicles,run.t)
  if(!riding)return
  if(enabled)sound?.ride(b,vehicles,b.load>.1)
  navigation()
  $('#value').textContent=format(run.score)
  $('#combo').textContent=run.chain>1?'×'+run.chain+' STREAK':''
  if(until<run.t)$('#moment').textContent=b.drift>.45&&Math.abs(b.turn)>.2?'DRIFT':''
  $('#velocity').hidden=$('#view').textContent==='Chase'
  $('#velocity strong').textContent=Math.round(b.speed*3.6)
}
// Browsers stop drawing hidden or covered tabs. With friends on the road, a worker
// timer keeps the simulation (and their traffic) running in the background.
let ticker=null,framed=0
function backgroundTicks(on){
  if(on&&!ticker&&window.Worker){
    ticker=new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),40)'],{type:'text/javascript'})))
    ticker.onmessage=()=>{const now=performance.now();if(now-framed>120)simulate(now)}
  }else if(!on&&ticker){ticker.terminate();ticker=null}
}
function simulate(now){
  if(mode==='live'){
    lag+=Math.min(.18,Math.max(0,(now-last)*.001))
    while(lag>=DT&&mode==='live'){lag-=DT;advance(controls())}
  }else if(mp.active){
    // Not riding, but friends are: their traffic keeps moving
    lag+=Math.min(.18,Math.max(0,(now-last)*.001))
    while(lag>=DT){lag-=DT;mp.idleTick()}
    dirty=true
  }
  last=now
}
function render(now){
  framed=performance.now()
  simulate(now)
  if(now>rosterAt){rosterAt=now+300;roster();backgroundTicks(mp.active)}
  if(mode==='live'||dirty){dirty=false;draw()}
  requestAnimationFrame(render)
}
onresize=()=>dirty=true
change('menu')
draw()
requestAnimationFrame(render)
