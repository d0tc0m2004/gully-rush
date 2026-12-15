import {DT} from './shared/vehicles.js'
import {clearance} from './sim/geometry.js'

const names={bike:'Two-wheeler',car:'Car',auto:'Auto',cow:'Cow',bus:'Bus',truck:'Truck',pedestrian:'Pedestrian'}
const cues={indicator:'signal',wheel:'wheel turn',drift:'drift',horn:'horn',head:'head turn'}
export function blend(a,b,f){
  // Step discrete states (lamps, brakes, horn) exactly at the recorded boundary.
  const v={...(f<1?a:b)}
  for(const k of ['x','z','heading','speed','lean','wheelAngle','lateralVel']) if(k in a && k in b)v[k]=a[k]+(b[k]-a[k])*f
  return v
}
export function contactHint(hit,vehicle){
  const who=names[vehicle?.type]?.toLowerCase()||'vehicle'
  if(hit?.tell){
    const e=hit.tell, side=e.side==='L'?'left':'right'
    const action=e.cues.includes('indicator')?'signalled '+side:e.cues.includes('horn')?'sounded its horn':
      e.cues.includes('head')?'turned its head':'began drifting '+side
    return 'The '+who+' '+action+' '+e.secondsBefore.toFixed(1)+' s before contact.'
  }
  if(hit?.where==='rear' && hit.closing>0){
    return 'You closed on the '+who+' at '+Math.max(1,Math.round(hit.closing*3.6))+' km/h. Ease off or pick a side earlier.'
  }
}
function describe(e,snap){
  const v=snap.vehicles.find(v=>v.id===e.id)
  const who=names[v?.type]||'Vehicle'
  if(e.type==='tell')return who+' · '+e.cues.map(c=>cues[c]||c).join(' + ')+' · '+(e.side==='L'?'left':'right')
  if(e.type==='act')return who+({swerve:' changes line',pullOut:' pulls out',cross:' steps into the road'}[e.kind]||' moves')
  if(e.type==='gapThread')return 'Cleared a '+e.gapWidth.toFixed(2)+' m gap'
  if(e.type==='nearMiss')return 'Passed within '+Math.round(e.clearance*100)+' cm'
  if(e.type==='collision')return 'Contact · '+who
}

// Pair each warning with the subsequent move before filtering traffic behind the rider.
function timeline(first,end,sample){
  const entries=[],pending=new Map()
  for(let frame=first;frame<=end;frame++){
    const {snap}=sample(frame)
    for(const e of snap.events){
      const label=describe(e,snap)
      if(!label)continue
      const entry={frame,label,...e}
      entries.push(entry)
      if(e.type==='tell')pending.set(e.id,entry)
      if(e.type==='act'){
        const tell=pending.get(e.id)
        if(tell && tell.kind===e.kind){
          tell.actFrame=frame
          entry.side=tell.side
          pending.delete(e.id)
        }
      }
    }
  }
  const markers=entries.filter(e=>{
    if(e.type!=='tell'&&e.type!=='act')return true
    const {snap,bike}=sample(e.actFrame??e.frame)
    const v=snap.vehicles.find(v=>v.id===e.id)
    return v && v.z+v.length/2>=bike.z-bike.length/2
  })
  for(const entry of markers){
    if(entry.type!=='tell')continue
    // Stop briefly after onset, once the wheel has turned and the lamp is lit.
    const limit=Math.min(end-1,(entry.actFrame??end)-1)
    let frame=entry.frame+7
    if(entry.cues.includes('indicator')){
      while(frame<limit && (frame*DT)%.64>=.32)frame++
    }
    if(frame<=limit)entry.holdFrame=frame
  }
  if(markers.at(-1)?.frame!==end)markers.push({frame:end,label:'End of ride'})
  return markers
}

function showDistance($,bike,vehicles){
  let distance=6,nearest
  for(const v of vehicles){
    if(Math.abs(v.z-bike.z)>distance+(v.length+bike.length)/2+1)continue
    const d=clearance(bike,v)
    if(d<distance){nearest=v;distance=d}
  }
  const chip=$('#clearance')
  chip.hidden=!nearest
  if(!nearest)return
  const amount=distance===0?'Contact':distance<1?Math.max(1,Math.round(distance*100))+' cm':distance.toFixed(1)+' m'
  chip.textContent=(names[nearest.type]||'Vehicle')+' · '+amount
  chip.style?.setProperty('--room',Math.min(100,distance/3*100)+'%')
  chip.style?.setProperty('--ink',distance<.3?'#ff705b':distance<1?'#ffcf53':'#9de5ca')
}

// Retain a rolling window so a stopped bike cannot grow the replay indefinitely.
export function createReview($,exit){
  const capacity=Math.round(45/DT)
  const ring=new Array(capacity)
  let end=0,first=0,playhead=0,playing=false,rate=.5,last=0,markers=[]
  let holdUntil=0,prior=''
  const sample=frame=>ring[frame%capacity]
  const seek=$('#seek'),toggle=$('#toggle')
  function save(bike,snap){
    end=snap.frame
    first=Math.max(0,end-capacity+1)
    ring[end%capacity]={bike,snap}
  }
  function pause(){
    playing=false
    holdUntil=0
    toggle.textContent=playhead>=end?'Replay':'Play'
  }
  function play(){
    if(playhead>=end)playhead=first
    playing=true
    toggle.textContent='Pause'
    last=performance.now()
  }
  function open(){
    prior=''
    holdUntil=0
    markers=timeline(first,end,sample)
    let focus=Math.max(first,end-300)
    const hit=markers.findLast(m=>m.type==='collision')
    if(hit?.tell)focus=Math.max(first,end-Math.round((hit.tell.secondsBefore+1)/DT))
    $('#ticks').innerHTML=markers.filter(m=>m.type==='tell'||m.type==='act'||m.type==='gapThread')
      .map(m=>'<i class="'+m.type+'" style="left:'+100*(m.frame-first)/Math.max(1,end-first)+'%"></i>').join('')
    seek.min=first;seek.max=end
    playhead=focus
    $('#review').hidden=false
    play()
  }
  function jump(frame){
    playhead=frame;pause()
  }
  seek.oninput=()=>jump(Number(seek.value))
  toggle.onclick=()=>playing?pause():play()
  $('#rate').onclick=()=>{
    rate=rate===.5?1:rate===1?.25:.5
    $('#rate').textContent=rate===1?'1×':rate===.5?'½×':'¼×'
  }
  $('#earlier').onclick=()=>jump(markers.findLast(m=>m.frame<Math.floor(playhead))?.frame??first)
  $('#later').onclick=()=>jump(markers.find(m=>m.frame>playhead)?.frame??end)
  $('#done').onclick=()=>{
    pause()
    $('#target').hidden=$('#detail').hidden=true
    exit()
  }
  function render(now,draw){
    if(playing && now>=holdUntil){
      const next=Math.min(end,playhead+Math.max(0,Math.min(120,now-last))*.001*rate/DT)
      const cue=markers.find(m=>m.holdFrame>playhead && m.holdFrame<=next)
      if(cue)holdUntil=now+850
      playhead=cue?.holdFrame??next
    }
    last=now
    if(playhead>=end)pause()
    const key=[playhead,innerWidth,innerHeight,$('#view').textContent].join('/')
    if(key===prior)return
    prior=key
    const frame=Math.floor(playhead)
    const a=sample(frame),b=sample(Math.min(end,frame+1)),fraction=playhead-frame
    const bike=blend(a.bike,b.bike,fraction)
    const vehicles=a.snap.vehicles.map((v,i)=>blend(v,b.snap.vehicles[i],fraction))
    const event=markers.findLast(m=>m.frame<=frame && (frame<m.actFrame || frame-m.frame<105))
    $('#caption').textContent=event?.label||'Ride replay · '+Math.round(bike.speed*3.6)+' km/h'
    $('#stamp').textContent=(playhead*DT).toFixed(1)+' / '+(end*DT).toFixed(1)+' s'
    seek.value=frame
    showDistance($,bike,vehicles)
    const cue=event?.type==='tell'||event?.type==='act'?event:null
    $('#detail').hidden=$('#target').hidden=true
    draw(bike,vehicles,playhead*DT,cue)
  }
  return {save,open,pause,render}
}
