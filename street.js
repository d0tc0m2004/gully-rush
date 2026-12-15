const canvas=document.querySelector('canvas'), c=canvas.getContext('2d')
const ink='#162434', cream='#fff1cc', gold='#ffc044'
const signs=['शर्मा चाय','MOBILE POINT','नगर मेडिकल','BEST TYRES','भारत स्टोर्स','SILK HOUSE','राज होटल','DAILY FRESH']
const paint=['#c86540','#328683','#e7a94d','#677e94','#b15444','#367075']
function poly(col,...p){
  c.fillStyle=col;c.beginPath()
  for(const [x,y] of p)c.lineTo(x,y)
  c.closePath();c.fill()
}
function rect(col,x,y,w,h){c.fillStyle=col;c.fillRect(x,y,w,h)}
function oval(col,x,y,w,h){
  c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,7);c.fill()
}
function label(str,x,y,size,color=cream,width=900){
  c.font='900 '+size+'px Arial, sans-serif';c.fillStyle=color;c.textAlign='center'
  c.fillText(str,x,y,width)
}
function line(col,w,...points){
  c.lineWidth=w;c.strokeStyle=col;c.beginPath()
  for(const p of points)c.lineTo(...p)
  c.stroke()
}
function rand(i){const n=Math.sin(i*34.121)*4321;return n-Math.floor(n)}

export function draw(b,vehicles,t,road,cue){
  const res=Math.min(devicePixelRatio,1.6)
  const W=Math.round((canvas.clientWidth||innerWidth)*res), H=Math.round((canvas.clientHeight||innerHeight)*res)
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  const F=Math.min(W*1.05,Math.max(W*.62,H*.79)), Y=H*.425
  const X=W/2-b.heading*F*.36, eye=1.34+Math.sin(t*22)*b.speed*.0005
  const camera=b.z-.45
  const project=(x,y,z)=>[X+(x-b.x)*F/z,Y+(eye-y)*F/z]
  c.save()
  c.translate(W/2,Y);c.rotate(-b.lean*.105);c.translate(-W/2,-Y)
  const sky=c.createLinearGradient(0,0,0,Y)
  sky.addColorStop(0,'#64b3d2');sky.addColorStop(.7,'#ffe5b7');sky.addColorStop(1,'#ffd09b')
  rect(sky,-W,-H,W*3,H*2)
  oval('#fff6cf',X+F*.133,Y*.61,H*.068,H*.068)
  for(let i=-18;i<19;i++){
    const h=(.024+rand(i)*.084)*F
    rect('#bda998',X+i*F*.032,Y-h,F*.035,h+2)
  }
  rect('#73685e',-W,Y,W*3,H*2)
  const surface=c.createLinearGradient(0,Y,0,H)
  surface.addColorStop(0,'#9c9085');surface.addColorStop(.45,'#5f6064');surface.addColorStop(1,'#393f47')
  const ground=(color,x1,x2,z1,z2,h=0)=>{
    if(z2<=.12)return
    z1=Math.max(.12,z1)
    poly(color,project(x1,h,z1),project(x2,h,z1),project(x2,h,z2),project(x1,h,z2))
  }
  const width=road.roadWidth
  ground(surface,0,width,.1,400)
  for(const x of [.17,width-.24])ground(cream,x,x+.07,.1,250)
  for(let i=Math.floor(camera/4);i<camera/4+38;i++){
    const z=i*4-camera
    ground('#ede2ca',3.45,3.55,z,z+1.8)
    for(let j=0;j<14;j++){
      const a=i*14+j,x=rand(a)*width,d=z+rand(a+71)*4
      ground(j%2?'#151c281c':'#fff8dd20',x,x+.025,d,d+.18)
    }
    if(i%3===0)poly('#24334132',project(0,0,Math.max(.1,z)),project(5,0,Math.max(.1,z+3)),project(4,0,Math.max(.1,z+4)),project(0,0,Math.max(.1,z+2)))
  }
  for(let i=0;i<14;i++)for(let j=0;j<2;j++)ground((i+j)%2?cream:ink,i*.5,i*.5+.5,road.length-camera+j*.5,road.length-camera+j*.5+.5)
  const queue=[]
  function scenery(i,s,z){
    const edge=s<0?0:width
    const p=(x,y,d=0)=>project(edge+s*x,y,Math.max(.1,z+d))
    const wall=(col,x,y,w,h,d=0)=>poly(col,p(x,y,d),p(x+w,y,d),p(x+w,y+h,d),p(x,y+h,d))
    const side=(col,x,y,h,d,len)=>poly(col,p(x,y,d),p(x,y+h,d),p(x,y+h,d+len),p(x,y,d+len))
    const n=i*2+(s+1)/2+100
    const col=paint[n%6],h=5+Math.floor(rand(n)*4)*2.3
    wall('#dcb892',2.3,0,7,h)
    side(['#ffd697','#dec9ac','#94b5ae','#da9b75'][n%4],2.3,0,h,0,10)
    side('#614f49',2.26,.2,2.6,.4,9.2)
    for(let k=0;k<4;k++){
      side('#293e47',2.23,.25,2.32,.55+k*2.3,2)
      for(let j=4;j<h-1;j+=2.3){
        side('#374f57',2.25,j,1.25,k*2.4+.5,1.35)
        side(cream,2.21,j-.14,.14,k*2.4+.4,1.58)
      }
      side(k%2?cream:col,1.44,2.4,.46,k*2.5,2.5)
    }
    side(col,2.15,2.85,.98,0,10)
    wall(ink,.98,2.94,2.68,1.05)
    wall(col,1.04,3,2.56,.93)
    const [tx,ty]=p(2.32,3.32)
    label(signs[n%8],tx,ty,.37*F/z,cream,2.35*F/z)
    if(n%3!==1){
      const [x,y]=p(.74,0),u=F/z
      rect('#57483c',x-u*.09,y-4.7*u,.18*u,4.7*u)
      for(let j=0;j<11;j++)oval(['#305949','#527344','#739144'][j%3],x+u*(rand(n+j)-.5)*2.9,y-u*(3.4+rand(n-j)*2),u*.93,u*.85)
    }
    line('#454045',Math.max(.7,F/z*.054),p(.39,0),p(.39,6.4))
    for(let j=0;j<3;j++)line('#393537',Math.max(.5,F/z*.009),p(.39,5.6+j*.28),p(.4,5+j*.23,4),p(.39,5.6+j*.28,10))
    line(ink,Math.max(.6,F/z*.05),p(.39,6),p(-.8,6.66),p(-1.5,6.66))
    wall(cream,-1.56,6.54,.76,.1)
  }
  for(let i=Math.floor(camera/10)-1;i<=camera/10+15;i++){
    const z=i*10-camera
    for(const s of [-1,1]){
      const x=s<0?0:width
      for(let j=0;j<10;j++){
        const d=z+j
        if(d+1<=.1)continue
        const l=Math.max(.1,d)
        poly(j%2?ink:gold,project(x,0,l),project(x,.17,l),project(x,.17,d+1),project(x,0,d+1))
        ground(j%2?'#525358':'#ffcf67',Math.min(x,x+s*.34),Math.max(x,x+s*.34),l,d+1,.17)
      }
      if(z>.15)queue.push([z,()=>scenery(i,s,z)])
    }
  }
  function vehicle(v){
    const d=v.z-camera,w=v.width/2,l=v.length/2
    const sin=Math.sin(v.heading),cos=Math.cos(v.heading)
    const p=(x,y,z=-l)=>project(v.x+x*cos+z*sin,y,Math.max(.07,d+z*cos-x*sin))
    const bus=v.type==='bus',auto=v.type==='auto',truck=v.type==='truck'
    const body=auto?'#208160':truck?'#bc532f':v.id==='carA'?'#eee9df':'#2883b8'
    const side=auto?'#155945':truck?'#873e29':v.id==='carA'?'#bcb9af':'#20517c'
    const h=truck?3.35:auto?1.9:1.48
    const face=(color,x,y,a,b,z=-l)=>poly(color,p(x,y,z),p(x+a,y,z),p(x+a,y+b,z),p(x,y+b,z))
    poly('#13192577',p(-w-.12,0),p(w+.15,0),p(w+.15,0,l),p(-w-.12,0,l))
    const s=(b.x-v.x)*cos+d*sin>0?1:-1
    const blink=v.indicator && t%.64<.32
    const signal=v.indicator==='L'?-1:1
    function blob(color,x,y,z,rx,ry){
      const depth=d+z*cos-x*sin
      if(depth>.1)oval(color,...p(x,y,z),rx*F/depth,ry*F/depth)
    }
    if(v.type==='cow'){
      const tan='#ad663c',dark='#663723',hide='#eed5a5'
      const u=F/Math.max(.2,d)
      const gait=v.speed>.05?Math.sin(7*t):0
      for(const side of [-s,s])for(const end of [-1,1]){
        const x=side*.22,z=end*.52-.14,step=gait*side*end
        const hoof=z+.18*step
        line(side===s?tan:dark,.113*u,p(x,.87,z),p(x,.38,z-.08+.11*step),p(x,.09,hoof))
        blob('#382827',x,.064,hoof,.084,.069)
      }
      for(let i=-3;i<=2;i++)blob(i===0||i===1?hide:tan,0,.9,i*.2,.37,.43)
      blob(tan,0,1.23,.39,.28,.25)
      line('#91452a',u*.25,p(0,.92,.48),p(0,1.24,.82))
      for(const a of [-1,1]){
        line('#574636',u*.044,p(a*.12,1.37,.84),p(a*.23,1.51,.81),p(a*.22,1.64,.78))
        blob(dark,a*.21,1.29,.83,.14,.065)
      }
      blob(hide,0,1.24,.86,.2,.23)
      blob(dark,0,1.09,1.03,.17,.09)
      for(const a of [-1,1])blob(ink,.155*a,1.29,.93,.032,.03)
      if(cos>.45)blob(tan,0,.9,-.59,.36,.42)
      const swish=.11*Math.sin(t*3)
      line(dark,.04*u,p(0,1.12,-.89),p(swish,.51,-.97),p(2*swish,.36,-.98))
      blob(dark,2*swish,.32,-.98,.05,.1)
      return
    }
    if(v.type==='bike'){
      const lean=Math.sin(v.lean||0),shirt=v.id==='scooter1'?'#ed963d':'#287e85'
      const u=F/Math.max(.1,d)
      for(const z of [-.72,.7])blob('#161821',0,.23,z,.103,.23)
      for(const a of [-1,1]){
        line(ink,.125*u,p(.13*a,.73,-.12),p(.28*a,.46,.2),p(.29*a,.24,.05))
        line(shirt,.13*u,p(.2*a+lean*.55,1.27,-.1),p(.32*a+lean*.29,1.04,.1),p(.34*a,1.01,.54))
        line(ink,.023*u,p(.34*a,1,.54),p(.37*a,1.17,.58))
        blob(ink,.37*a,1.18,.58,.067,.045)
      }
      poly(shirt,p(-.18,.75,-.23),p(.18,.75,-.23),p(.27+.55*lean,1.33,-.13),p(-.27+.55*lean,1.33,-.13))
      blob(ink,.76*lean,1.51,-.12,.19,.215)
      blob('#455768',.76*lean,1.6,-.12,.146,.074)
      blob('#aa3130',0,.54,-.78,.31,.23)
      blob(ink,0,.74,-.66,.29,.084)
      face(cream,-.145,.34,.29,.107)
      face(v.brake?'#ffb18b':'#fe483d',-.163,.53,.326,.124)
      if(blink)face(gold,.24*signal-.056,.54,.112,.08)
      return
    }
    function flank(color,x,y,a,b,z1=-l,z2=l){
      poly(color,p(s*x,y,z1),p(s*x,y,z2),p(s*a,b,z2),p(s*a,b,z1))
    }
    if(bus){
      flank('#a33429',w,.33,w,3.15)
      flank('#f4cc8c',w,1.27,w,3.07)
      flank('#552d2a',w,.55,w,.63)
      flank('#ec7546',w,1.05,w,1.17)
      for(let j=0;j<9;j++){
        const z=-l+.19+j*1.18
        flank('#193140',w,1.67,w,2.92,z,z+1.08)
        flank('#446775',w,2.14,w,2.84,z+.04,z+1.04)
        flank('#132534',w,2.35,w,2.39,z,z+1.08)
      }
      if(blink && s===signal)for(const z of [-5,3,5])flank('#ffdb3d',w,.96,w,1.16,z,z+.33)
    }else flank(side,w,.27,w,truck?h:1.01)
    if(!truck&&!bus){
      flank(auto?gold:side,w,1,w*.79,h,-l+.28,l-.86)
      for(let j=0;j<2;j++)flank('#243c50',w,1.04,w*.81,h-.08,-l+.36+j*l*.72,-l+.28+(j+1)*l*.72)
      flank('#faf4dc99',w,.84,w,.88)
    }
    for(const a of [-1,1]){
      if(d>l)face('#171b24',a*w*.81-.12,0,.24,.48,-l+.16)
      const z=l*a*.65,r=bus?.52:truck?.46:.31
      const turn=a>0?v.wheelAngle*(bus?1.65:3):0
      if(bus && a>0 && v.wheelAngle>.01){
        const protrusion=Math.sin(turn)*r
        const tyre=(k,y)=>p(s*w+k*protrusion,y,z+k*r*Math.cos(turn))
        poly('#10151b',tyre(-1,.2),tyre(1,.2),tyre(1,.88),tyre(-1,.88))
        for(const y of [.35,.5,.65])line('#57585a',1,tyre(-1,y),tyre(1,y))
      }
      const ring=(rad,color)=>poly(color,...Array.from({length:16},(_,i)=>{
        const angle=i*Math.PI/8,k=rad*Math.cos(angle)
        return p(s*(w+.015)+k*Math.sin(turn),r+rad*Math.sin(angle),z+k*Math.cos(turn))
      }))
      ring(r,'#161921');ring(r*.56,bus?'#d4c4a1':'#8b9397');ring(r*.26,ink)
    }
    if(d<l-.3)return
    if(bus){
      if(d<=l)return
      const unit=F/(d-l)
      face('#cd4233',-w,.29,2*w,2.88)
      face('#ffdda2',-w,1.39,2*w,1.7)
      face(ink,-1.11,1.75,2.22,1.19)
      face('#365566',-1.02,1.83,2.04,.65)
      face('#668591',-.99,2.24,1.97,.2)
      face(ink,-.035,1.8,.07,.72)
      label('335E   MARKET',...p(0,2.61),unit*.265,gold,unit*1.94)
      label('नगर परिवहन',...p(0,1.46),unit*.22,ink,unit*1.78)
      for(let j=0;j<5;j++)face('#662a27',-.67,.83+j*.095,1.34,.047)
      face(ink,-w,.29,2*w,.19)
      face(gold,-.32,.53,.64,.19)
      for(const a of [-1,1]){
        const x=a*.994
        face(ink,x-.17,.57,.34,.8)
        face(v.brake?'#ff3321':'#711e27',x-.135,.62,.27,.38)
        if(v.brake)face('#ffb381',x-.105,.73,.21,.13)
        face('#8f4620',x-.135,1.04,.27,.27)
        if(a===signal&&blink){
          oval('#ffae0066',...p(x,1.18),unit*.38,unit*.38)
          face('#ffdf28',x-.16,1.02,.32,.32)
          face('#fffab4',x-.11,1.11,.22,.15)
          face('#ffbd10',a*1.1-.13,2.78,.26,.26)
        }
      }
      if(v.brake)face('#ff3b21',-.46,2.98,.92,.086)
      return
    }
    face(body,-w,.24,2*w,.79)
    if(truck){
      face(body,-w,.78,2*w,h-.78)
      for(let i=0;i<7;i++)face('#84361f',-w,1.1+i*.31,2*w,.03)
      face('#14665f',-w,1.32,2*w,.69)
      label('HORN  OK  PLEASE',...p(0,1.56),.21*F/Math.max(.1,d-l),cream,2.2*F/Math.max(.1,d-l))
    }else{
      poly(auto?gold:body,p(-w,.96),p(w,.96),p(w*.8,h,-l+.36),p(-w*.8,h,-l+.36))
      poly('#233c4d',p(-w*.86,1.02),p(w*.86,1.02),p(w*.73,h-.07,-l+.31),p(-w*.73,h-.07,-l+.31))
      face('#91aeb9',-w*.75,1.06,w*1.5,.036)
      if(auto)face(gold,-w,.8,w*2,.14)
    }
    face(ink,-w,.24,2*w,.14)
    face(auto||truck?gold:cream,-.23,.46,.46,.145)
    if(d-l<14)label(v.id==='carA'?'KA 03 7621':'KA 05 4128',...p(0,.49),.076*F/Math.max(.1,d-l),ink,.42*F/Math.max(.1,d-l))
    for(const a of [-1,1]){
      face('#961e28',a*w*.77-w*.21,.665,w*.42,.17)
      face(v.brake?'#ffffaa':'#ff5746',a*w*.77-w*.18,.72,w*.36,v.brake?.1:.045)
      if(a===signal&&blink)face(gold,a*w*.855-w*.135,.64,w*.27,.21)
    }
    if(v.brake)face('#ff3824',-.25,.96,.5,.06)
  }
  queue.sort((a,b)=>b[0]-a[0]).forEach(item=>item[1]())
  // A shop spans ten metres. Its near corner must not mask a kerbside rider.
  for(const v of [...vehicles].sort((a,b)=>b.z-a.z)){
    if(v.z-camera+v.length/2>.1&&v.z-camera<150)vehicle(v)
  }
  if(cue){
    const v=vehicles.find(v=>v.id===cue.id)
    if(v && v.z>camera){
      const [x,y]=project(v.x,v.type==='bus'?3.4:2,v.z-camera)
      poly(gold,[x-10*res,y-15*res],[x+10*res,y-15*res],[x,y-2*res])
    }
  }
  c.restore()
  cockpit(W,H,b)
}

function cockpit(W,H,b){
  c.save()
  const portrait=H>W
  const scale=Math.min(W/(portrait?725:1050),H/620)
  c.translate(W/2,portrait?H*.82:H);c.scale(scale,scale)
  if(portrait)rect('#101823',-410,-1,820,H*.2/scale+2)
  c.rotate(b.lean*.07)
  for(const s of [-1,1]){
    c.save();c.scale(s,1)
    line('#131921',16,[55,-48],[195,-97],[347,-85])
    line('#a6b5b9',5,[55,-53],[195,-102],[347,-90])
    line('#21242d',10,[216,-85],[254,-178],[306,-205])
    poly('#101927',[268,-239],[402,-253],[386,-187],[308,-178],[267,-199])
    poly('#89abb7',[277,-231],[392,-244],[379,-195],[310,-187],[276,-204])
    poly('#525860',[280,-209],[343,-218],[383,-211],[379,-195],[310,-187])
    rect('#10141c',181,-118,78,51);rect('#eb5338',198,-112,28,14)
    poly('#121b25',[253,-104],[284,-125],[345,-113],[457,0],[289,0],[247,-72])
    line('#435362',6,[274,-96],[295,-111],[335,-101],[427,0])
    line(gold,5,[257,-56],[318,-65],[382,0])
    c.restore()
  }
  poly('#111923',[-141,0],[-124,-118],[-81,-155],[81,-155],[124,-118],[141,0])
  rect('#324859',-97,-128,194,90);rect('#101d28',-92,-122,184,79)
  for(let i=0;i<24;i++)rect(i<b.speed*.67?gold:'#385061',-82+i*7,-115,5,7)
  label(Math.round(b.speed*3.6),-17,-57,54,'white')
  label('km/h',53,-60,14,gold)
  c.restore()
}
