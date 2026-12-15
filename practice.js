import { createBike, stepBike } from './bike.js'
import { VEHICLES, DT } from './shared/vehicles.js'
import { createSim } from './sim/index.js'
import { draw as fallback } from './street.js'
import { roadSound } from './sound.js'
import { createReview, blend, contactHint } from './review.js'

const $ = s => document.querySelector(s)
const params = new URLSearchParams(location.search)
const routes = [
  ['market_road','Market Road','Slip between the cars for 500 points. Watch the scooters ahead and leave room for the bus.'],
  ['bus_stop_auto','Car gap','Slip between the cars before the gap closes. Watch the left car as it approaches the parked auto.'],
  ['bus_pullout','Bus stop','Watch the bus lights and front wheel. Check the car on your right before you commit to the pass.']
]
const route=routes.find(([id])=>id===params.get('s')) || routes[0]
const filename = route[0]+'.json'
const scenario = document.querySelector('#scenarios')?.textContent
  ? JSON.parse($('#scenarios').textContent)[filename]
  : await (await fetch('./sim/scenarios/'+filename)).json()
let draw=fallback, lastView=''
$('#info').textContent=route[2]
$('#route').innerHTML='<a href="?">Free ride ↗</a>'+routes.filter(r=>r!==route).map(([id,name])=>'<a href="?s='+id+'">'+name+' ↗</a>').join('')
const keys = new Set()
const market=route===routes[0]
const ladder=[24,46,89,82,79]
let seed = /^\d{1,10}$/.test(params.get('seed')) ? Number(params.get('seed')) >>> 0 : market?ladder[0]:1
function nextSeed(){
  if(!market)return (seed+1)>>>0
  const i=ladder.indexOf(seed)
  if(i>=0 && i+1<ladder.length)return ladder[i+1]
  // Keep the shuffled rides outside the introductory sequence.
  let candidate=crypto.getRandomValues(new Uint32Array(1))[0]
  while(candidate===seed || ladder.includes(candidate))candidate=(candidate+1)>>>0
  return candidate
}
let bike, old, sim, snap, prev, score, state, streak, audio, sound, enabled = true
let last = 0, lag = 0
let gaps, closest, best, storageKey
let passes,minClearance
const review=createReview($,()=>{
  state='end'
  $('#review').hidden=true
  $('#panel').hidden=false
  lastView=''
})
$('#watch').onclick=()=>{
  if(state!=='end')return
  state='review'
  $('#panel').hidden=true
  review.open()
}
function recordText(){
  $('#record').textContent=best?'Best finish   ·   '+best.score+' pts   ·   '+best.time.toFixed(1)+' s':''
}
function results(finished){
  const metrics=[['SCORE',score],['TIME',snap.t.toFixed(1)+' s'],['GAPS',gaps],['TIGHTEST GAP',closest===Infinity?'—':closest.toFixed(2)+' m']]
  $('#result').innerHTML=metrics.map(([k,v])=>'<span>'+k+'<strong>'+v+'</strong></span>').join('')
  if(passes)$('#info').textContent+=' '+passes+' close '+(passes===1?'pass':'passes')+' · '+Math.max(1,Math.round(minClearance*100))+' cm closest.'
  if(finished && (!best||score>best.score||(score===best.score&&snap.t<best.time))){
    best={score,time:snap.t}
    try{localStorage.setItem(storageKey,JSON.stringify(best))}catch{}
    $('#record').textContent='Personal best on this ride'
  }else recordText()
}
function crashHint(hit){
  const vehicle=snap.vehicles.find(v=>v.id===hit?.id)
  const hint=contactHint(hit,vehicle)
  if(hint)return hint
  switch(vehicle?.type){
    case 'bike':return 'Watch the two-wheeler’s lean. Give it space to drift before you pass.'
    case 'auto':return vehicle.speed<.1?'The auto is stopped. Look for a way around it before you reach the kerb.':'Leave room for the moving auto.'
    case 'pedestrian':return 'Slow down and leave room for the pedestrian to cross.'
    case 'bus':return 'Watch for the bus indicator or listen for its horn. Brake if the gap is closing.'
    case 'cow':return 'The cow turns before it steps out. Ease off when you see it turn.'
    case 'truck':return 'Set up your pass earlier. Leave room for the back of the truck.'
    case 'car':return vehicle.speed<.1?'Leave room for the parked car as the bus pulls out.':'Watch the car’s sideways drift. Back off if the gap starts to close.'
    default:return 'Try a shorter steering tap to stay clear of the kerb.'
  }
}
function reset() {
  bike = old = createBike(scenario.playerStart, VEHICLES.bike)
  sim = createSim({scenario, seed})
  snap = prev = sim.snapshot()
  review.save(bike,snap)
  passes=0
  minClearance=Infinity
  score = lag = gaps = 0
  streak=null
  closest=Infinity
  storageKey='gully-rush:v1:'+filename+':'+seed
  best=null
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey))
    if(Number.isFinite(saved?.time)&&Number.isFinite(saved.score))best=saved
  }catch{}
  recordText()
  $('#toast').textContent = ''
  window.rideReplay = {scenario:filename, seed, inputs:[]}
  const stage=market?ladder.indexOf(seed)+1:0
  const label=stage?'RIDE '+stage+'/'+ladder.length:'#'+seed
  $('#panel small').textContent=route[1].toUpperCase()+'  •  '+scenario.length+' M  •  '+label
  $('#next').textContent=stage && stage<ladder.length?'Next ride':'New traffic'
}
function tone(hz, duration, end, level=.06, direction=0) {
  if(!enabled || !audio) return
  const osc=audio.createOscillator(), gain=audio.createGain(), now=audio.currentTime
  osc.type='sawtooth'
  osc.frequency.value=hz
  osc.frequency.exponentialRampToValueAtTime(end,now+duration)
  gain.gain.value=level
  gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
  const pan=audio.createStereoPanner()
  pan.pan.value=direction
  osc.connect(gain).connect(pan).connect(audio.destination)
  osc.start(); osc.stop(now+duration)
}
function startAudio(){
  if(!window.AudioContext || !enabled) return
  if(!audio){
    audio=new AudioContext()
    sound=roadSound(audio)
  }
  audio.resume()
}
function mode(name, title, msg){
  state=name
  const live=name==='ride'
  document.body.classList.toggle('riding',live)
  document.body.classList.toggle('summary',!live)
  $('#result').hidden=name!=='end'
  $('#watch').hidden=name!=='end'
  $('#review').hidden=true
  $('#panel').hidden=live
  $('#pause').hidden=!live
  $('#next').hidden=live || name==='pause'
  $('#go').textContent=name==='pause'?'Resume  ↗':'Retry  ↗'
  if(!live){
    keys.clear()
    $('#panel h1').innerHTML=title
    $('#info').textContent=msg
    $('#toast').textContent=''
    sound?.quiet()
  }
}
function play(retry=false){
  if($('#go').disabled)return
  if(retry || state==='end') reset()
  startAudio()
  mode('ride')
  last=performance.now()
}
function pause(){
  if(state==='review')review.pause()
  if(state==='ride') mode('pause','Ride<br><b>paused</b>','Resume when ready.')
}
$('#go').onclick=()=>play()
$('#next').onclick=()=>{
  seed=nextSeed()
  params.set('seed',seed)
  // A file:// page cannot rewrite its query string in some browsers.
  if(location.protocol!=='file:')history.replaceState(null,'','?'+params)
  play(true)
}
$('#pause').onclick=pause
$('#sound').onclick=()=>{
  enabled=!enabled
  if(enabled) startAudio()
  else if(audio){sound.quiet();audio.suspend()}
  $('#sound').textContent=enabled?'Sound on':'Sound off'
}
const key=e=>({ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d'}[e.key]||e.key.toLowerCase())
onkeydown=e=>{
  if(e.repeat || $('#go').disabled) return
  const k=key(e)
  if(state==='review'){
    if(k==='escape')$('#done').onclick()
    if(k===' '){e.preventDefault();$('#toggle').onclick()}
    return
  }
  if(k==='r') play(true)
  if(k==='p'||k==='escape') state==='pause'?play():pause()
  if(k===' '|| k==='enter'){e.preventDefault();if(state!=='ride') play()}
  if(k==='w'&&!state) play()
  if(state==='ride') keys.add(k)
}
onkeyup=e=>keys.delete(key(e))
onblur=pause
for(const b of document.querySelectorAll('[data-key]')){
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId); keys.add(b.dataset.key);b.classList.add('down')}
  b.onlostpointercapture=()=>{keys.delete(b.dataset.key);b.classList.remove('down')}
}
export function passMessage(previous,e,frame){
  // One squeeze can produce close passes on either side of a gap event.
  const sequence=previous && frame-previous.frame<=42 ? previous : null
  const gap=e.type==='gapThread'
  const bonus=gap?500:100
  const points=(sequence?.points||0)+bonus
  const label=gap
    ? e.gapWidth.toFixed(2)+' M GAP  ·  '+Math.round(e.speed*3.6)+' KM/H'
    : sequence?.gapLabel || Math.max(1,Math.round(e.clearance*100))+' CM CLOSE PASS'
  return {frame,points,bonus,gapLabel:gap?label:sequence?.gapLabel,text:label+'  +'+points}
}
function tick(){
  const throttle=+keys.has('w'), brake=+keys.has('s'), steer=keys.has('d')-keys.has('a')
  const inputs=window.rideReplay.inputs, prior=inputs.at(-1)
  if(!prior||prior.steer!==steer||prior.throttle!==throttle||prior.brake!==brake)
    inputs.push({frame:snap.frame+1,throttle,brake,steer})
  old=bike;prev=snap
  bike=stepBike(bike,{throttle,brake,steer})
  bike.brake=!!brake
  snap=sim.step(bike)
  review.save(bike,snap)
  window.rideReplay.frames=snap.frame
  const side=Math.abs(Math.sin(bike.heading))*bike.length/2+Math.cos(bike.heading)*bike.width/2
  const kerb=bike.x<side||bike.x>scenario.roadWidth-side
  const hit=snap.events.find(e=>e.type==='collision')
  if(kerb||hit){
    tone(120,.55,22,.2)
    mode('end',kerb?'Kerb<br><b>hit</b>':'Too<br><b>close</b>',Math.floor(bike.z)+' m ridden. '+crashHint(hit))
    results(false)
    return
  }
  for(const [i,v] of snap.vehicles.entries()){
    if(v.horn&&!prev.vehicles[i].horn){
      const dx=v.x-bike.x, dz=v.z-bike.z
      const pan=dx/Math.hypot(dx,dz*.18,1)
      const freq=v.type==='bus'?273:v.type==='auto'?510:390
      const gain=.075/(1+Math.abs(dz)/45)
      tone(freq,.52,freq*.99,gain,pan)
      tone(freq*1.24,.45,freq*1.23,gain,pan)
    }
  }
  for(const e of snap.events){
    if(e.type==='gapThread'||e.type==='nearMiss'){
      const gap=e.type==='gapThread'
      if(gap){gaps++;closest=Math.min(closest,e.gapWidth)}
      else {passes++;minClearance=Math.min(minClearance,e.clearance)}
      streak=passMessage(streak,e,snap.frame)
      score+=streak.bonus
      $('#toast').textContent=streak.text
      if(gap||streak.points===100)tone(gap?450:280,.32,920,.035)
    }
  }
  if(streak && snap.frame-streak.frame>=80){
    streak=null
    $('#toast').textContent=''
  }
  if(bike.z>=scenario.length){
    tone(330,.7,990)
    mode('end','Ride<br><b>clear</b>',scenario.length+' m complete. '+(gaps?'You threaded '+gaps+(gaps===1?' gap.':' gaps.'):'Try a clean pass between two vehicles for a 500-point bonus.'))
    results(true)
  }
}
function render(now){
  if(state==='review'){
    review.render(now,(b,traffic,time,cue)=>draw(b,traffic,time,scenario,cue))
    requestAnimationFrame(render)
    return
  }
  const currentView=[state,seed,innerWidth,innerHeight,$('#view').textContent].join('/')
  if(state!=='ride' && currentView===lastView){
    requestAnimationFrame(render)
    return
  }
  lastView=currentView
  if(state==='ride'){
    lag+=Math.min(.15,(now-last)/1000)
    while(lag>=DT && state==='ride'){tick();lag-=DT}
  }
  last=now
  if(enabled && state==='ride')sound?.ride(bike,snap.vehicles,keys.has('w'))
  const f=state==='ride'?lag/DT:1
  draw(blend(old,bike,f),snap.vehicles.map((v,i)=>blend(prev.vehicles[i],v,f)),prev.t+(snap.t-prev.t)*f,scenario)
  $('#stats').textContent=Math.min(scenario.length,Math.floor(bike.z))+' / '+scenario.length+' m   •   '+score+' pts'
  $('#stats').style?.setProperty('--distance',Math.min(100,100*bike.z/scenario.length)+'%')
  requestAnimationFrame(render)
}
reset()
if(window.WebGL2RenderingContext && params.get('view')!=='2d'){
  try{
    const {start3D}=await import('./ride3d.js')
    const world=start3D(scenario)
    await world.prepare(snap.vehicles,bike)
    world.draw(bike,snap.vehicles,0)
    const flat=$('canvas')
    flat.before(world.canvas)
    flat.hidden=true
    world.view.hidden=false
    draw=world.draw
    world.canvas.addEventListener('webglcontextlost',()=>{
      world.canvas.hidden=world.view.hidden=world.speed.hidden=true
      flat.hidden=false
      $('#detail').hidden=$('#target').hidden=true
      draw=fallback
      lastView=''
    })
  }catch(error){console.warn('Using 2D fallback',error)}
}
$('#go').textContent='Ride  ↗'
$('#go').disabled=false
requestAnimationFrame(render)
