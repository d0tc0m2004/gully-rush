import * as T from 'three'
import {rng} from './highway.js'
import {facade} from './districts.js'

const SIZE=96
const tan=0xd9c195,iron=0x484d51,black=0x272627,yellow=0xfcb622,white=0xfff7d2
function texture(w,h,draw){
  const c=document.createElement('canvas')
  c.width=w;c.height=h;draw(c.getContext('2d'))
  const t=new T.CanvasTexture(c)
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  return t
}
function asphalt(){
  const rand=rng(239)
  const map=texture(512,1024,c=>{
    const img=c.createImageData(512,1024)
    for(let i=0;i<img.data.length;i+=4){
      const x=(i/4)%512
      const shade=82+28*(rand()+rand()-1)-9*Math.cos(x/512*4*Math.PI+Math.PI)
      img.data.set([shade,shade+2,shade+6,255],i)
    }
    c.putImageData(img,0,0)
    for(let i=0;i<72;i++){
      c.fillStyle=rand()<.5?'#20222a1b':'#c8c2b715'
      c.fillRect(rand()*512,rand()*1024,1+rand()*38,10+rand()*144)
    }
    for(let i=0;i<8;i++){
      let x=rand()*512,y=rand()*980
      c.strokeStyle='#26262a67';c.beginPath();c.moveTo(x,y)
      for(let j=0;j<25;j++)c.lineTo(x+=rand()*12-5,y+=rand()*9)
      c.stroke()
    }
  })
  map.wrapS=map.wrapT=T.RepeatWrapping
  return new T.MeshLambertMaterial({map,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})
}

const words=[
  ['कोल्हापुर','KOLHAPUR','48'],['पुणे','PUNE','48'],['सातारा','SATARA','48'],
  ['मुंबई','MUMBAI','48'],['पंजाबी ढाबा','PUNJABI DHABA',''],['चाय नाश्ता','CHAI  •  SNACKS',''],
  ['घाट शुरू','SHARP BENDS',''],['आगे संकरा रास्ता','LANES MERGE','']
]
function signs(){
  return words.map(([hi,en,num],i)=>{
    const map=texture(640,200,c=>{
      c.fillStyle=num?'#00664e':i<6?'#aa2d20':'#ffbf32';c.fillRect(0,0,640,200)
      c.fillStyle=c.strokeStyle=i<6?'#fffada':'#201e1b'
      c.lineWidth=5;c.strokeRect(7,7,626,186)
      c.textAlign='center';c.font='bold 58px Nirmala UI, sans-serif'
      c.fillText(hi,320,82,num?370:570)
      c.font='bold 59px Arial';c.fillText(en,320,160,num?370:580)
      if(num){
        c.fillStyle='#ffd547';c.fillRect(28,42,87,108)
        c.fillStyle='#242424';c.font='900 34px Arial';c.fillText('NH',71,79)
        c.font='900 54px Arial';c.fillText(num,71,135)
        c.fillStyle='white';c.beginPath();c.moveTo(565,40);c.lineTo(606,93);c.lineTo(524,93);c.fill();c.fillRect(555,83,20,73)
      }
    })
    return new T.MeshBasicMaterial({map,toneMapped:false})
  })
}

// Geometry is local to a 96 m stretch. Only a moving window is retained.
export function buildHighway(scene,getRun){
  const surface=asphalt(),buildings=new T.MeshLambertMaterial({map:facade(rng(804)),side:T.DoubleSide})
  const boards=signs(),signShape=new T.PlaneGeometry()
  const foliage=new T.MeshLambertMaterial({side:T.DoubleSide,alphaTest:.52,map:texture(256,256,c=>{
    const rand=rng(277)
    for(let i=0;i<1100;i++){
      const a=rand()*6.283,d=Math.sqrt(rand())*112
      c.fillStyle=['#e7ea99','#b9d96f','#6ca360','#96b75a','#fff0ba'][i%5]
      c.beginPath();c.ellipse(128+Math.cos(a)*d,128+Math.sin(a)*d,5+rand()*12,3+rand()*6,a,0,6.284);c.fill()
    }
  })})
  const chevron=new T.MeshBasicMaterial({map:texture(128,128,c=>{
    c.fillStyle='#ffbf13';c.fillRect(0,0,128,128)
    c.fillStyle='#161925';c.beginPath();c.moveTo(4,2);c.lineTo(66,2);c.lineTo(126,64)
    c.lineTo(66,126);c.lineTo(4,126);c.lineTo(64,64);c.fill()
  }),side:T.DoubleSide,toneMapped:false})
  const cube=new T.BoxGeometry(),pole=new T.CylinderGeometry(.82,1,1,7)
  const stone=new T.DodecahedronGeometry(1,0),top=new T.IcosahedronGeometry(1,0)
  const matte=new T.MeshLambertMaterial({flatShading:true}),temp=new T.Object3D()
  const chunks=new Map()
  let current=null
  function make(r,number){
    const begin=number*SIZE,rand=rng((number*65537)^getRun().seed)
    const points=r.sample(begin,begin+SIZE,2),anchor=points[0]
    const root=new T.Group(),parts=new Map(),lane=[],uv=[],faces=[],windows=[]
    const owned=[]
    const here=(p,d,y=0)=>[p.x-anchor.x-Math.cos(p.heading)*d,y,anchor.z-p.z-Math.sin(p.heading)*d]
    function add(geo,col,p,d,y,w,h,l,roll=0,angle=0,pitch=0){
      const part=parts.get(geo)??[]
      parts.set(geo,part)
      temp.position.set(...here(p,d,y));temp.rotation.set(pitch,-p.heading+angle,roll,'YXZ');temp.scale.set(w,h,l)
      temp.updateMatrix()
      part.push([temp.matrix.clone(),new T.Color(col)])
    }
    function box(col,...data){add(cube,col,...data)}
    // Connect two road-relative points. The edge moves sideways through a
    // taper, and the two sides travel different distances around a bend.
    function strip(col,a,d0,b,d1,y,w,h,overlap=.025){
      const x0=a.x-Math.cos(a.heading)*d0,z0=a.z+Math.sin(a.heading)*d0
      const x1=b.x-Math.cos(b.heading)*d1,z1=b.z+Math.sin(b.heading)*d1
      const mid={x:(x0+x1)/2,z:(z0+z1)/2,heading:Math.atan2(x1-x0,z1-z0)}
      box(col,mid,0,y,w,h,Math.hypot(x1-x0,z1-z0)+overlap)
    }
    function mergeArrow(s){
      const start=r.at(s),mid=r.at(s+2.5),tip=r.at(s+4)
      const left=p=>p.median+1.75
      strip(white,start,left(start)-.76,tip,left(tip)+.76,.016,.22,.014)
      strip(white,mid,left(mid)-.57,tip,left(tip)+.76,.016,.23,.014)
      strip(white,mid,left(mid)+.97,tip,left(tip)+.76,.016,.23,.014)
    }
    function board(p,d,y,w,i){
      const b=new T.Mesh(signShape,boards[i])
      b.scale.set(w,w/3.2,1);b.position.set(...here(p,d,y));b.rotation.y=-p.heading
      root.add(b)
      box(iron,p,d,y,w+.12,w/3.2+.12,.085)
      b.translateZ(.072)
    }
    function tree(p,d,kind){
      const h=3+rand()*4.3
      add(pole,0x694734,p,d,h*.49,.17,h,.17,.08*(rand()-.5))
      if(kind==='palm'){
        for(let n=0;n<10;n++){
          const a=n*.628
          add(top,n%2?0x467534:0x72873c,r.at(p.s+1.1*Math.cos(a)),d+1.1*Math.sin(a),h+.2+rand()*.6,.64,.24,2.14,0,a,.27-rand()*.57)
        }
      }else{
        const pick=[0x326442,0x466f35,0x6d8c31,0x93a13a,0x4f7432]
        for(let n=0;n<8;n++){
          const sz=1.2+rand()*1.55
          const center=r.at(p.s+rand()*3-1.5),off=d+rand()*3-1.5,y=h+rand()*2
          add(stone,pick[n%5],center,off,y,sz*.8,sz*.7,sz*.8,.2,rand()*6,.4)
          for(let k=0;k<3;k++){
            const angle=n+k*2.094
            add(signShape,n%3===0?0xa2bc6e:0x82a159,r.at(center.s+Math.cos(angle)*sz*.55),
              off+Math.sin(angle)*sz*.55,y,sz*1.93,sz*1.73,1,n*.7,-angle,k*.33-.22)
          }
        }
      }
    }
    function shop(p,side,d,small){
      const h=small?4.1:7+rand()*10,w=12.8
      box([0xe7ac79,0xebcb94,0xbd7c54,0x93afa4][Math.floor(rand()*4)],p,side*(d+4),h/2,8,h,w)
      box(tan,p,side*(d+4),h,8.4,.24,w+.35)
      const tile=Math.floor(rand()*16)
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
        const a=here(p,side*(d-.045),h*v),q=(u-.5)*w*side
        faces.push(a[0]+Math.sin(p.heading)*q,a[1],a[2]-Math.cos(p.heading)*q)
        windows.push((tile%4+.004+.992*u)/4,1-(Math.floor(tile/4)+(1-v)*(small?.41:.998)+(small?.585:0))/4)
      }
      box(tile%2?0xde5b2a:0x205961,p,side*(d-.91),small?2.7:h*.26,2,.18,12.94,.14*side)
      if(!small){
        for(const k of [.41,.61,.81])box(white,p,side*(d-.24),h*k,.61,.11,12.85)
        add(pole,iron,p,side*(d+3),h+.77,.94,1.5,.94)
      }else{
        const signD=side*(d-2.3)
        box(iron,p,signD,2.5,.1,5,.1)
        board(p,signD,4.7,4.6,tile%2+4)
        for(let j=-1;j<2;j++)box(0xd56c2a,r.at(p.s+j*2.5),side*(d-1.2),.45,.64,.8,1.85)
      }
    }
    for(let i=0;i<points.length-1;i++){
      const a=points[i],b=points[i+1],p=r.at(a.s+1),s=a.s
      const local=p.zone,ghat=local==='ghat',fast=local==='expressway'
      const len=Math.hypot(b.x-a.x,b.z-a.z)
      for(const [q,sgn] of [[a,1],[a,-1],[b,-1],[a,1],[b,-1],[b,1]]){
        lane.push(...here(q,q.edge*sgn))
        uv.push(q.edge*sgn/3.5,(q.s-begin)/12)
      }
      for(const side of [-1,1]){
        const at=d=>side*d
        const span=distance=>len*(1+side*distance*p.curvature)+.04
        const edge=p.edge
        // Yellow and black safety kerb, interrupted in the two-lane sections.
        if(p.median>.5){
          strip(s%4?black:yellow,a,at(a.median-.13),b,at(b.median-.13),.205,.26,.41,.005)
          strip(white,a,at(a.median+.17),b,at(b.median+.17),.011,.11,.015)
          if(s%8===0)box(white,p,at(p.median-.13),.43,.13,.08,.14)
        }
        strip(white,a,at(a.outer),b,at(b.outer),.011,.124,.014)
        if(s%8<4)for(let j=1;j<p.lanes-.1;j++){
          strip(0xf6f3de,a,at(a.outer-j*r.LANE),b,at(b.outer-j*r.LANE),.011,.127,.013)
        }
        strip(0xbb925d,a,at(a.edge+.83),b,at(b.edge+.83),-.054,1.82,.094,.12)
        const drop=ghat&&side<0
        if(!drop){
          box(ghat?0x89704c:fast?0x919350:0xa3a448,p,at(edge+12.2),-.19,21.5,.32,span(edge+22)+.8)
          if(i%4===0)box(rand()>.45?0x789035:0xacaa43,p,at(edge+39),-.73,37,1,12+Math.abs(p.curvature)*700)
          if(local==='fields'){
            for(let k=0;k<5;k++)box(k%2?0x899c31:0xa9b84a,p,at(edge+8+k*2.9),.04,1.84,.26,span(edge+22)+.13)
          }
          if(i%3===0)for(let k=0;k<5;k++){
            const a=k*.68+p.s,dist=edge+2.21+Math.cos(a)*.68
            add(top,k%2?0x8f9d41:0x5f7c37,r.at(s+k*.69),at(dist),.16,.48,.31+.18*Math.cos(a),.76,a*.14)
          }
        }else if(i%4===0){
          // Stagger the visible tree line down the outside of the cutting.
          for(let j=0;j<3;j++){
            const distance=edge+10+j*19
            add(stone,[0x295a44,0x41694d,0x4d7960][j],p,-distance,-14-j*4,13+j*5,10+j*4,15+j*4,.08)
            for(let m=0;m<4;m++)add(top,[0x507d37,0x396549,0x345743][j],
              r.at(s+m*2),-distance+Math.cos(s+m)*4,-6-j*2,6,4.4+Math.cos(s*m),6,.1,m)
          }
        }
        if(fast||ghat||s%210<86){
          strip(0xa7afb0,a,at(a.edge+.32),b,at(b.edge+.32),.67,.12,.23)
          if(s%4===0)box(iron,p,at(edge+.35),.39,.11,.79,.095)
        }else if(s%12===0){
          box(white,p,at(edge+.38),.44,.16,.88,.18)
          box(black,p,at(edge+.38),.68,.17,.19,.19)
          box(yellow,p,at(edge+.38),.7,.14,.09,.21)
        }
        if(i%6===0&&Math.abs(p.curvature)>.004&&side===Math.sign(p.curvature)){
          box(iron,p,at(edge+.8),.89,.09,1.78,.09)
          const arrow=new T.Mesh(signShape,chevron)
          arrow.position.set(...here(p,at(edge+.8),1.63));arrow.rotation.y=-p.heading+side*.26
          arrow.scale.set(side*1.04,1.04,1);arrow.translateZ(.1);root.add(arrow)
        }
        if(i%4===2&&ghat&&side===1){
          const h=4.5+rand()*6.5
          add(stone,rand()>.6?0x925e45:0xa87c57,p,edge+10.4,h*.22,6.24,h,8.5,.11,rand()*.12,.14)
          for(let j=0;j<6;j++){
            const slope=Math.cos(s*.12+j)
            add(stone,[0x875c48,0xa87759,0x724f3f][j%3],r.at(s+j),edge+6.5+slope,1+j*.73,1.86,1+slope*.6,3.4,.15,j*.32,.2)
          }
          tree(p,edge+4)
        }
        if(i%8===4){
          if(local==='town'||local==='village'&&rand()<.72)shop(p,side,edge+5.2+rand()*1.5,local==='village')
          if(!ghat&&(local==='fields'||rand()>.34))tree(p,at(edge+2.5+rand()*2.2),rand()<.34?'palm':'')
          if(!ghat&&local!=='town'){
            tree(p,at(edge+12+rand()*10))
            if(rand()<.27)shop(p,side,edge+24,true)
          }
        }
        if(fast&&side===-1){
          strip(s%8?0x919b98:0x586b73,a,at(a.edge+2.6),b,at(b.edge+2.6),1.6,.26,3.4)
          strip(0x467888,a,at(a.edge+2.6),b,at(b.edge+2.6),3.54,.26,.6)
        }
      }
      if(p.median>.5){
        box(0x9b915d,p,0,.078,2*p.median-.22,.145,2.09)
        if(s%6===0&&p.median>.77){
          add(stone,0x678037,p,0,.54,.65,.58,2.04,0,0,.09)
          add(top,0xe9594e,p,.37,.92,.26,.2,.44)
        }
      }else if(s%6<4)box(yellow,p,0,.013,.16,.014,2.01)
      if(s%32===0&&p.median>.74){
        add(pole,iron,p,0,4.8,.09,9.6,.09)
        for(const side of [-1,1]){
          box(iron,p,side*1.43,9.59,3.12,.085,.11,-side*.17)
          box(tan,p,side*2.85,9.8,1.08,.14,.44)
        }
      }
      if(s%32===0&&!ghat){
        const d=p.edge+6.5
        add(pole,0x64584d,p,d,4.6,.115,9.2,.115)
        box(iron,p,d,8.6,2.42,.115,.16)
        const q=r.at(p.s+32)
        if(q.zone!=='ghat')for(const side of [-1,0,1]){
          const from=here(p,d+side,8.71),to=here(q,q.edge+6.5+side,8.71)
          const dx=to[0]-from[0],dz=to[2]-from[2]
          const a={x:anchor.x+(from[0]+to[0])*.5,z:anchor.z-(from[2]+to[2])*.5,heading:Math.atan2(dx,-dz)}
          box(black,a,0,8.71,.03,.031,Math.hypot(dx,dz))
        }
      }
      if(s%384===164){
        const d=p.outer*.52
        box(iron,p,p.edge+.47,3.94,.24,7.88,.24)
        box(iron,p,(p.edge+.47+d)*.5,6.86,p.edge+.48-d,.24,.24)
        board(r.at(s+.82),d,6.91,7.45,Math.floor(s/384)%4)
      }
      // Warn twice in the disappearing lane. A fixed sign interval could
      // skip a merge entirely when the change fell between two signs.
      const narrowsIn=m=>r.at(s+m).n<p.n&&r.at(s+m-2).n===p.n
      if(p.n>1&&(narrowsIn(86)||narrowsIn(34)))mergeArrow(s)
      const merge=p.n>1&&narrowsIn(130)
      if(merge||s%192===36&&r.at(p.s+160).zone==='ghat'&&!ghat){
        box(iron,p,p.edge+1.57,1.5,.095,3,.095)
        board(p,p.edge+1.57,2.7,3.18,merge?7:6)
      }
    }
    function mesh(pos,coords,material){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
      g.computeVertexNormals();owned.push(g)
      const m=new T.Mesh(g,material);m.receiveShadow=true;root.add(m)
    }
    mesh(lane,uv,surface)
    if(faces.length)mesh(faces,windows,buildings)
    for(const [g,items] of parts){
      const m=new T.InstancedMesh(g,g===signShape?foliage:matte,items.length)
      items.forEach(([matrix,color],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,color)})
      m.castShadow=m.receiveShadow=true;root.add(m);owned.push(m)
    }
    scene.add(root)
    return {root,anchor,dispose(){scene.remove(root);owned.forEach(o=>o.dispose())}}
  }
  return b=>{
    const run=getRun(),key=Math.floor(b.s/SIZE)
    for(const [n,chunk] of chunks){
      if(current!==run.road||n<key-2||n>key+4){chunk.dispose();chunks.delete(n)}
    }
    current=run.road
    for(let n=Math.max(0,key-2);n<=key+4;n++){
      if(!chunks.has(n))chunks.set(n,make(current,n))
      const {root,anchor}=chunks.get(n)
      root.position.set(anchor.x-b.ox,0,b.oz-anchor.z)
    }
  }
}

