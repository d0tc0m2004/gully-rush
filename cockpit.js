import * as T from 'three'

// Local camera space, with a single wide rear camera shared by both mirrors.
export function cockpit(scene,camera,renderer){
  const root=new T.Group()
  camera.add(root)
  scene.add(camera)
  const plastic=new T.MeshStandardMaterial({color:0x16191e,roughness:.51})
  const rubber=new T.MeshStandardMaterial({color:0x0d0e11,roughness:.9})
  const leather=new T.MeshStandardMaterial({color:0x24252a,roughness:.72})
  const piping=new T.MeshStandardMaterial({color:0xe5d9c2,roughness:.69})
  const alloy=new T.MeshStandardMaterial({color:0xb3b6bb,metalness:.83,roughness:.24})
  const paint=new T.MeshPhysicalMaterial({color:0xa70e18,clearcoat:1,roughness:.31})
  const ball=new T.SphereGeometry(1,24,14)
  const block=new T.BoxGeometry()
  function part(geometry,mat,x,y,z,w,h,d){
    const m=new T.Mesh(geometry,mat)
    m.position.set(x,y,z);m.scale.set(w,h,d)
    root.add(m)
    return m
  }
  function rod(mat,r,a,b){
    const v=new T.Vector3(...a),end=new T.Vector3(...b)
    const mid=v.clone().lerp(end,.5)
    const m=part(new T.CylinderGeometry(r,r,v.distanceTo(end),12),mat,...mid,1,1,1)
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(v).normalize())
  }
  const rear=new T.PerspectiveCamera(55,3,.12,96)
  const target=new T.WebGLRenderTarget(576,192)
  const glass=new T.MeshBasicMaterial({map:target.texture,toneMapped:false})
  const grips=[]
  for(const s of [-1,1]){
    rod(alloy,.016,[0,-.42,-.78],[s*.24,-.337,-.79])
    rod(alloy,.016,[s*.23,-.337,-.79],[s*.48,-.36,-.77])
    rod(rubber,.027,[s*.29,-.34,-.79],[s*.48,-.36,-.77])
    rod(plastic,.009,[s*.26,-.34,-.79],[s*.36,-.225,-.89])
    rod(plastic,.009,[s*.36,-.225,-.89],[s*.46,-.195,-.94])
    part(ball,plastic,s*.48,-.181,-.95,.115,.067,.031)
    const mirror=new T.CircleGeometry(1,40),uv=mirror.attributes.uv
    for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i)*.48-(s>0?.52:0))
    part(mirror,glass,s*.464,-.175,-.918,.098,.053,1)
    part(block,plastic,s*.27,-.338,-.78,.068,.069,.072).rotation.z=-s*.08
    part(block,s>0?paint:alloy,s*.27,-.324,-.74,.033,.015,.01)
    part(block,rubber,s*.27,-.351,-.74,.043,.017,.012)
    rod(alloy,.007,[s*.29,-.321,-.825],[s*.49,-.312,-.84])
    part(ball,alloy,s*.49,-.312,-.84,.012,.012,.012)
    rod(alloy,.022,[s*.48,-.36,-.77],[s*.502,-.362,-.768])
    // A glove rotates about its grip as the rider opens the throttle.
    const grip=new T.Group()
    grip.position.set(s*.381,-.35,-.78);grips.push(grip);root.add(grip)
    const glove=(mat,x,y,z,w,h,d)=>{
      const m=part(ball,mat,x*s,y,z,w,h,d)
      grip.add(m)
      return m
    }
    glove(leather,0,.006,.018,.071,.055,.078)
    glove(rubber,-.046,-.012,.024,.039,.029,.053).rotation.y=s*-.47
    for(let j=0;j<4;j++){
      const x=j*.029-.043
      glove(rubber,x,.036,-.022,.016,.024,.045)
      glove(plastic,x,.051,.001,.014,.014,.025)
    }
    glove(paint,0,.049,.032,.053,.01,.015)
    glove(piping,0,.041,.047,.044,.008,.007)
    glove(rubber,.014,-.015,.071,.062,.045,.037)
    rod(rubber,.056,[s*.394,-.36,-.742],[s*.46,-.5,-.47])
    rod(paint,.059,[s*.41,-.39,-.69],[s*.416,-.402,-.667])
    rod(piping,.058,[s*.417,-.405,-.662],[s*.419,-.41,-.653])
    part(ball,alloy,s*.17,-.406,-.77,.026,.016,.026)
    rod(plastic,.007,[s*.256,-.319,-.803],[s*.225,-.283,-.85])
    rod(plastic,.007,[s*.225,-.283,-.85],[s*.091,-.387,-.859])
  }
  part(ball,paint,0,-.485,-.62,.21,.17,.212)
  // Fuel cap and recessed trim follow the curved tank surface.
  const trim=part(ball,rubber,0,-.321,-.574,.071,.012,.071)
  trim.rotation.x=.19
  const cap=part(new T.CylinderGeometry(.061,.061,.013,32),alloy,0,-.312,-.574,1,1,1)
  cap.rotation.x=.19
  part(block,plastic,0,-.302,-.574,.044,.009,.028).rotation.x=.19
  for(let n=0;n<6;n++){
    const x=.05*Math.cos(Math.PI*n/3),z=.05*Math.sin(Math.PI*n/3)
    part(ball,rubber,x,-.305-z*.19,-.574+z,.004,.003,.004)
  }
  part(ball,rubber,0,-.36,-.88,.209,.123,.069)
  part(block,plastic,0,-.314,-.846,.302,.146,.065)
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=224
  const c=canvas.getContext('2d'),tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  part(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:tex,toneMapped:false}),0,-.314,-.81,.27,.117,1)
  let prior=-1,stamp=-1
  return (visible,b,t)=>{
    root.visible=visible
    if(!visible)return
    const km=Math.round(b.speed*3.6)
    const gear=b.gear??Math.min(5,1+Math.floor(km/16))
    const ticks=Math.min(32,Math.round(b.rpm?b.rpm*32/9000:km*.41))
    const reading=(km*10+gear)*40+ticks
    if(reading!==prior){
      prior=reading
      c.fillStyle='#0c1822';c.fillRect(0,0,512,224)
      for(let j=0;j<32;j++){
        c.fillStyle=j<ticks?(j>26?'#ff6446':'#fbc44c'):j>26?'#622e2e':'#354452'
        c.fillRect(18+15*j,15,11,j%4===0?26:19)
      }
      c.fillStyle='#243646';c.fillRect(354,51,134,104)
      c.fillStyle='#eaffff';c.textAlign='right'
      c.font='italic 900 170px Arial';c.fillText(km,309,190)
      c.font='bold 36px Arial';c.fillText('km/h',466,198)
      c.fillStyle='#fbc44c';c.font='bold 96px Arial';c.fillText(gear,447,138)
      tex.needsUpdate=true
    }
    const narrow=camera.aspect<1
    // Keep both mirror edges in frame and the instruments above the touch controls.
    const halfHeight=Math.tan(camera.fov*Math.PI/360)
    const fit=Math.min(1,halfHeight*camera.aspect/.64)
    root.scale.set(fit,fit,1)
    const dive=b.pitch??0
    root.position.set(0,(narrow?-.81*halfHeight*.48+.338*fit:-.338*(1-fit))+dive*.27*fit,0)
    root.rotation.z=-b.lean*.22
    grips[1].rotation.x=(b.load??0)*.34
    if(Math.abs(t-stamp)<1/18)return
    stamp=t
    root.visible=false
    rear.position.copy(camera.position)
    rear.rotation.set(-.08,Math.PI-b.heading,0,'YXZ')
    renderer.setRenderTarget(target)
    renderer.shadowMap.autoUpdate=false
    renderer.render(scene,rear)
    renderer.shadowMap.autoUpdate=true
    renderer.setRenderTarget(null)
    root.visible=true
  }
}
