import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { build, update } from './models/index.js'
import { buildMarket } from './market.js'
import { cockpit } from './cockpit.js'
import { neighbourhood } from './districts.js'
import { distanceModel } from './distance.js'
import { VEHICLES } from './shared/vehicles.js'

export function start3D(road){
  const highway=!!road.highway
  const town=road.town||highway
  const canvas=document.createElement('canvas')
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  renderer.setPixelRatio(Math.min(1.5,devicePixelRatio))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.12
  const scene=new T.Scene()
  const env=new RoomEnvironment(),gen=new T.PMREMGenerator(renderer)
  scene.environment=gen.fromScene(env,.04).texture
  scene.environmentIntensity=.45
  gen.dispose();env.dispose()
  scene.background=new T.Color(0xffe3bb)
  scene.fog=new T.FogExp2(town?0xffc18a:0xf6dabe,town?.0126:.0165)
  if(highway)scene.fog=new T.FogExp2(0xffd29c,.0081)
  const sky=new T.Mesh(new T.SphereGeometry(highway?315:190,32,16),new T.ShaderMaterial({
    defines:highway?{HIGHWAY:1}:{},
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 ray;
      void main(){
        vec3 dir=normalize(ray);
        float d=distance(dir,normalize(vec3(.093,.122,-1.)));
        vec3 col=mix(vec3(1.,.58,.31),vec3(.077,.33,.53),smoothstep(.0,.49,dir.y));
        float bands=sin(dir.x*23.+dir.z*9.+dir.y*75.)*.011+sin(dir.z*82.+dir.y*130.)*.004;
        col+=vec3(.52,.33,.2)*(1.-smoothstep(.003,.026,abs(dir.y-.24+bands)))*smoothstep(-.2,.55,dir.x);
        col+=vec3(1.,.69,.31)*(.6/(1.+d*d*68.)+2.-2.*smoothstep(.03,.032,d));
        #ifdef HIGHWAY
        float x=dir.x*1.15+dir.z*.87;
        float y=dir.y;
        float ridge=.115+.044*sin(x*6.7)+.018*sin(x*21.)+.009*sin(x*43.)+.0026*sin(x*185.);
        float hills=.06+.033*sin(11.*x+1.3)+.009*sin(37.*x)+.003*sin(114.*x);
        col=mix(vec3(1.,.72,.40),vec3(.042,.31,.59),smoothstep(-.06,.46,y));
        float streak=sin(150.*y+10.*x)*.007+sin(71.*x)*.003;
        col+=vec3(.38,.29,.22)*(1.-smoothstep(.005,.04,abs(y-.28+streak+.022*sin(x*10.))))*smoothstep(.1,.83,abs(x));
        d=distance(dir,normalize(vec3(.31,.175,-1.)));
        col+=vec3(1.,.58,.23)*(.55/(1.+d*d*97.)+2.-2.*smoothstep(.033,.035,d));
        if(y<ridge)col=mix(vec3(.245,.315,.355),vec3(.87,.62,.405),1.-smoothstep(.0,.175,y));
        if(y<hills)col=mix(vec3(.115,.22,.21),vec3(.48,.50,.32),1.-smoothstep(-.05,.09,y));
        if(y<.018*sin(26.*x)-.008)col=mix(vec3(.08,.21,.145),vec3(.225,.32,.163),1.-smoothstep(-.16,.01,y));
        #endif
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }))
  scene.add(sky)
  const hemi=new T.HemisphereLight(0xc2deff,0xbb8b73,town?1.21:1.5)
  const sun=new T.DirectionalLight(town?0xffce90:0xffe3b4,town?3.65:3.1)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-23,right:23,top:23,bottom:-23,near:1,far:100})
  sun.shadow.normalBias=.026
  sun.shadow.bias=-.00018
  scene.add(hemi,sun,sun.target)
  const stop=town?null:buildMarket(scene,road)
  const city=highway?road.scenery(scene):town?neighbourhood(scene):null
  const camera=new T.PerspectiveCamera(58,1,.06,highway?340:225)
  const dash=cockpit(scene,camera,renderer)
  // The mirror and the main view share a pose. Update the visible city
  // blocks and active vehicles once, after the cockpit sets the grip pose.
  let updatePose=false
  if(town){
    scene.matrixWorldAutoUpdate=false
    scene.onBeforeRender=()=>{
      if(!updatePose)return
      for(const object of scene.children)if(object.visible)object.updateMatrixWorld()
      updatePose=false
    }
  }
  // Isolate the signaller for a replay-only close-up without moving the rider's camera.
  const detailCamera=new T.PerspectiveCamera(32,1.85,.05,45)
  detailCamera.layers.set(1)
  hemi.layers.enable(1)
  sun.layers.enable(1)
  const detail=document.querySelector('#detail')
  const marker=document.querySelector('#target')
  const backdrop=new T.Color(0x1c3043)
  function highlight(v,cue){
    const group=models.get(v.id)
    const roof={bus:3.2,truck:3.4,car:1.75,bike:1.85,auto:1.94,cow:1.43}
    const point=new T.Vector3(v.x,(roof[v.type]??1.9)+.1,-v.z).project(camera)
    if(Math.abs(point.x)<.97 && Math.abs(point.y)<.94 && Math.abs(point.z)<1){
      marker.style.left=(point.x+1)*50+'%'
      marker.style.top=(1-point.y)*50+'%'
      marker.hidden=false
    }
    const side=cue.side==='L'?-1:1
    const wheel=v.type==='bus'||v.type==='car'||v.type==='truck'
    const label=wheel?(side>0?'FRONT RIGHT':'FRONT LEFT'):v.type==='cow'?'COW':'CLOSE-UP'
    document.querySelector('#detailLabel').textContent=label
    detail.hidden=false
    const rect=detail.getBoundingClientRect()
    const sideX=wheel?side*v.width*.42:0
    const distance=wheel?v.width*1.45:3.8
    const focus=new T.Vector3(sideX,wheel?v.width*.31:.88,wheel?-v.length*.345:0)
    const eye=focus.clone().add(new T.Vector3(side*distance,.22*distance,-distance*.52))
    detailCamera.position.copy(group.localToWorld(eye))
    detailCamera.lookAt(group.localToWorld(focus))
    const visible=group.visible,background=scene.background
    group.visible=true
    group.traverse(node=>node.layers.enable(1))
    scene.background=backdrop
    renderer.shadowMap.autoUpdate=false
    renderer.setScissorTest(true)
    renderer.setScissor(rect.left,h-rect.bottom,rect.width,rect.height)
    renderer.setViewport(rect.left,h-rect.bottom,rect.width,rect.height)
    try{
      renderer.render(scene,detailCamera)
    }finally{
      renderer.setScissorTest(false)
      renderer.setViewport(0,0,w,h)
      renderer.shadowMap.autoUpdate=true
      scene.background=background
      group.visible=visible
      group.traverse(node=>node.layers.disable(1))
    }
  }
  const player=build('bike','player')
  scene.add(player)
  const models=new Map()
  const shadowMat=new T.MeshBasicMaterial({color:0x1e1410,opacity:.38,transparent:true,depthWrite:false})
  const disk=new T.CircleGeometry(1,24).rotateX(-Math.PI/2)
  function contact(group,width,length){
    const m=new T.Mesh(disk,shadowMat)
    m.scale.set(width*.63,1,length*.54);m.position.y=.013;group.add(m)
  }
  contact(player,.69,2)
  const queue=[]
  if(stop){
    for(const [id,x,d] of [['ped0',1.1,-2.15],['ped9',1.52,-.84],['ped15',.92,.54],['ped7',1.14,1.64]]){
      const person=build('pedestrian',id)
      person.position.set(-x,.126,-stop+d)
      person.rotation.y=-1.2+d*.18
      contact(person,.44,.4)
      scene.add(person)
      queue.push(person)
    }
  }
  // Reuse roadside actors as the camera travels. They never enter simulation space.
  const roadside=[]
  for(let n=0;n<(town?0:6);n++){
    const bike=build('bike',(n%3?'parked-scooter-':'parked-moto-')+n)
    const customer=build('pedestrian','customer-'+n)
    const vendor=build('pedestrian','vendor-'+n)
    for(const g of [bike,customer,vendor]){
      scene.add(g)
      contact(g,.46,g===bike?1.77:.45)
    }
    roadside.push({bike,customer,vendor})
  }
  function streetLife(z,dt){
    for(const person of queue){
      person.visible=stop-z<76 && stop-z> -30
      if(person.visible)update(person,{speed:0},dt)
    }
    const start=Math.floor((z-26)/20)
    for(let i=start;i<start+roadside.length;i++){
      const {bike,customer,vendor}=roadside[(i%6+6)%6]
      const side=i%2?1:-1
      const x=d=>side<0?-d:road.roadWidth+d
      const far=d=>side<0?road.roadWidth+d:-d
      const pos=i*20
      bike.position.set(x(.91),.126,-pos-3.2)
      bike.rotation.y=side*.32+(i%3===0?Math.PI:0)
      customer.position.set(x(1.06),.126,-pos-6.8)
      customer.rotation.y=-side*1.45
      vendor.position.set(far(.98),.126,-pos-(i%3?13.2:7.4))
      vendor.rotation.y=side*.74
      for(const g of [bike,customer,vendor]){
        const distance=-g.position.z-z
        const shelter=stop && g.position.x<0 && Math.abs(g.position.z+stop)<5
        g.visible=!shelter&&distance<69&&distance> -23
        if(g.visible&&g!==bike)update(g,{speed:0},dt)
      }
    }
  }
  const pool=[],extras=[]
  // Friends' bikes (multiplayer): fixed slots, so each friend keeps a colour.
  function friendSlots(){
    for(const p of pool)if(p.type==='friend'){p.id=p.g.userData.id;models.set(p.id,p.g)}
  }
  function populate(){
    if(highway)for(let i=0;i<4;i++){
      const g=build('bike','friend'+i)
      g.userData.detail=distanceModel(g)
      contact(g,.69,2);g.visible=false
      scene.add(g);pool.push({type:'friend',g,id:null})
    }
    friendSlots()
    for(const [type,count] of Object.entries(highway?{car:16,bike:9,auto:8,bus:6,truck:10}:{car:14,bike:10,auto:9,bus:4,truck:4})){
      for(let i=0;i<count;i++){
        const id=type==='car'&&i===3?'carB':type==='car'&&i%3===1?'suv'+i:type+i
        const g=build(type,id)
        g.userData.detail=distanceModel(g)
        contact(g,VEHICLES[type].width,VEHICLES[type].length)
        scene.add(g);pool.push({type,g,id:null})
      }
    }
    for(let i=0;i<road.groupCount*3;i++){
      const person=i%3!==0
      const g=build(person?'pedestrian':'bike',person?'resident'+i:'parked-scooter-'+i)
      g.userData.detail=distanceModel(g)
      contact(g,.47,person?.44:1.7);scene.add(g);extras.push(g)
    }
  }
  function bindTraffic(traffic,bike,dt){
    const near=traffic.slice().sort((a,b)=>a.range-b.range)
    const selected=new Set()
    for(const v of near){
      const slot=pool.find(p=>p.id===v.id&&p.type===v.type)||pool.find(p=>p.type===v.type&&p.id===null)||
        pool.find(p=>p.type===v.type&&!selected.has(p.id)&&!near.some(u=>u.id===p.id))||
        pool.find(p=>p.type===v.type&&!selected.has(p.id))
      if(!slot)continue
      if(slot.id!==v.id){
        models.delete(slot.id)
        slot.id=v.id;models.set(v.id,slot.g)
      }
      selected.add(v.id)
      slot.g.userData.detail(v.range)
    }
    for(const item of pool)if(!selected.has(item.id))item.g.visible=false
    if(highway)return
    const props=road.props(bike)
    for(let i=0;i<extras.length;i++){
      const g=extras[i],p=props[i]
      g.visible=!!p
      if(!p)continue
      g.userData.detail((p.x-bike.x)**2+(p.z-bike.z)**2)
      g.position.set(p.x,.15,-p.z);g.rotation.y=-p.yaw
      if(i%3)update(g,p,dt)
    }
  }
  async function prepare(traffic,bike){
    if(town)populate()
    else
    for(const v of traffic){
      const group=build(v.type,v.id)
      contact(group,v.width,v.length)
      models.set(v.id,group);scene.add(group)
    }
    await renderer.compileAsync(scene,camera)
    // Render the cockpit and the offscreen rear view while the canvas is detached.
    eyes=true
    if(town){
      if(highway){
        // Preload close-up materials in the main and mirror views.
        const examples=[]
        for(const [i,type] of ['truck','bus','auto','bike','car'].entries()){
          for(const side of [-1,1]){
            const x=bike.x+(i-2)*3.2,z=bike.z+side*13
            examples.push({type,x,z,id:-examples.length-1,range:200,heading:0,
              brake:true,indicator:'R',horn:true,speed:0})
          }
        }
        // Scooters and motorcycles share a pool, but the bare metal engine
        // needs its own shader on the mirror's linear colour target.
        const bikes=pool.filter(p=>p.type==='bike')
        for(let i=2;i<bikes.length;i++){
          examples.push({type:'bike',x:bike.x+i-5,z:bike.z-18,
            id:-examples.length-1,range:324,heading:0,speed:0})
        }
        draw(bike,examples,-1.4)
        for(const v of examples)v.heading=Math.PI
        draw(bike,examples,-1.2)
        resetTraffic()
      }
      // D3D compiles some shader variants at their first draw. Cover the
      // opening stretch (including mirrors, lit lamps and both detail levels)
      // before enabling Ride, without advancing any traffic or rider state.
      for(const d of highway?[7,66,102,156]:[7,38,88]){
        const sample={...bike,z:bike.z+d,s:highway?bike.s+d:bike.s}
        const visible=traffic.map(v=>({...v,brake:true,indicator:'L',
          range:(v.x-sample.x)**2+(v.z-sample.z)**2}))
        draw(sample,visible,-1+d*.005)
      }
      const gl=renderer.getContext(),sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
      if(sync){
        gl.flush()
        const deadline=performance.now()+2000
        while(performance.now()<deadline&&gl.clientWaitSync(sync,0,0)===gl.TIMEOUT_EXPIRED){
          await new Promise(resolve=>setTimeout(resolve,12))
        }
        gl.deleteSync(sync)
      }
      lastTime=0
    }
    draw(bike,traffic,0)
    eyes=!!town
    if(town)view.textContent='Chase'
  }
  const view=document.querySelector('#view')
  let eyes=false,lastTime=0
  view.onclick=()=>{eyes=!eyes;view.textContent=eyes?'Chase':'Rider'}
  const speed=document.querySelector('#speed')
  let w=0,h=0
  function draw(b,traffic,time,course,cue){
    const dt=Math.max(0,Math.min(.15,time-lastTime))
    lastTime=time
    const width=canvas.clientWidth||innerWidth,height=canvas.clientHeight||innerHeight
    const hero=highway&&b.hero
    const fov=hero?(width<height?68:51):(width<height?79:town?64:56)+(highway?Math.min(11,b.speed*.27)-2:town?Math.min(5,b.speed*.29)-3:0)
    const resized=w!==width||h!==height
    if(resized){
      w=width;h=height;renderer.setSize(w,h,false)
      camera.aspect=w/h
    }
    if(resized||Math.abs(camera.fov-fov)>.025){
      camera.fov=fov
      camera.updateProjectionMatrix()
    }
    const rear=hero?3.18:eyes ? .14 : (w<h?4.7:4.54)
    const sway=hero?-Math.min(2.1,.71*w/h):Math.sin(b.lean)*.25
    const yaw=town?b.heading-b.turn*(eyes?.018:.097)-(b.slip||0)*.58:b.heading*.44
    const pitch=town?b.pitch:b.brake?-.012:0
    const bob=town?(.005*Math.sin(time*24)+.009*Math.sin(time*5))*Math.min(1,b.speed/16)+pitch:0
    camera.position.set(b.x+sway*Math.cos(yaw)-rear*Math.sin(yaw),(eyes?1.53:2.42)+bob,
      -b.z+rear*Math.cos(yaw)+sway*Math.sin(yaw))
    camera.rotation.set((eyes?-.088:-.204)+pitch*(eyes?.64:.33),-yaw,-b.lean*(town&&eyes?.28:.115),'YXZ')
    if(hero){
      camera.position.y=1.26
      camera.rotation.set(w<h?.012:-.108,-yaw,0,'YXZ')
    }
    sky.position.copy(camera.position)
    sun.target.position.set(town?b.x+12*Math.sin(yaw):3.5,0,-b.z-12*Math.cos(yaw))
    sun.position.copy(sun.target.position).add(new T.Vector3(10,town?22:32,-28))
    player.position.set(b.x,0,-b.z)
    player.rotation.y=-b.heading
    player.visible=hero||!eyes
    if(city){city(b,time);bindTraffic(traffic,b,dt)}
    else streetLife(b.z,dt)
    update(player,{speed:b.speed,lean:b.lean,wheelAngle:town?b.wheelAngle/3:b.heading*.17,brake:b.brake},dt)
    for(const v of traffic){
      const group=models.get(v.id)
      if(!group)continue
      group.visible=town||v.z-b.z<104&&v.z-b.z> -rear-v.length
      group.position.set(v.x,0,-v.z)
      group.rotation.y=-v.heading
      group.userData.t=time-dt
      update(group,v,dt)
    }
    speed.textContent=Math.round(b.speed*3.6)+' km/h'
    speed.hidden=eyes
    updatePose=town
    dash(eyes&&!hero,b,time)
    renderer.render(scene,camera)
    if(cue){
      const v=traffic.find(v=>v.id===cue.id)
      if(v)highlight(v,cue)
    }
  }
  function resetTraffic(){
    models.clear()
    for(const p of pool){p.id=null;p.g.visible=false}
    friendSlots()
    lastTime=0
  }
  return {draw,canvas,view,speed,prepare,resetTraffic}
}
