import * as T from 'three'

// Surface maps are generated once per load, separate from the traffic RNG.
function texture(w,h,paint){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  paint(canvas.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
const shops=[
  ['सरस्वती स्वीट्स','SARASWATI SWEETS','#a0261c','#ffde7b'],
  ['जनता मेडिकल','+  JANATA MEDICAL','#086454','#e6fff2'],
  ['भारत टायर्स','BHARAT TYRES','#f6b129','#211f25'],
  ['मोबाइल रिपेयर','CITY MOBILE','#184275','#f7f3da'],
  ['राजू चाय','RAJU TEA STALL','#932e15','#ffe2aa'],
  ['कपड़ा भंडार','BOMBAY SILKS','#602145','#fddc88'],
  ['श्री गणेश','GANESH STORES','#105d6a','#faf1da'],
  ['उडुपी होटल','UDUPI CAFE','#bd3d16','#fff7db'],
  ['ताज़ा फल','FRESH FRUIT','#426430','#ffed7e'],
  ['न्यू स्टार','STAR FOOTWEAR','#23374a','#fffced'],
  ['पुस्तक भंडार','METRO BOOKS','#964d27','#ffedce'],
  ['साइकिल सेंटर','CYCLE WORKS','#173d49','#ffb639']
]
function board([hi,en,bg,fg]){
  return texture(768,160,(c,w,h)=>{
    c.fillStyle=bg;c.fillRect(0,0,w,h)
    c.strokeStyle=fg;c.lineWidth=3;c.strokeRect(7,7,w-14,h-14)
    c.fillStyle=fg;c.textAlign='center'
    c.font='bold 64px Nirmala UI, sans-serif';c.fillText(hi,w/2,79,w-54)
    c.font='900 46px Arial';c.fillText(en,w/2,136,w-40)
  })
}

export function buildMarket(scene,road){
  let seed=531
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const cube=new T.BoxGeometry(), leaf=new T.DodecahedronGeometry(1,0)
  const plane=new T.PlaneGeometry()
  const boards=shops.map(shop=>new T.MeshLambertMaterial({map:board(shop)}))
  const foliage=texture(256,256,(c,w,h)=>{
    c.fillStyle='#a0a49a';c.fillRect(0,0,w,h)
    for(let i=0;i<2400;i++){
      c.fillStyle=['#dfe8b7','#707767','#535953','#f4f4d2'][i%4]
      c.beginPath();c.ellipse(r()*w,r()*h,2+r()*6,2+r()*2,r()*6,0,Math.PI*2);c.fill()
    }
  })
  const canopy=new T.MeshLambertMaterial({map:foliage})
  const masonry=texture(256,512,(c,w,h)=>{
    c.fillStyle='#f3eee6';c.fillRect(0,0,w,h)
    for(let j=0;j<1100;j++){
      c.fillStyle='rgba(85,61,45,.045)'
      c.fillRect(r()*w,r()*h,r()*5,r()*68)
    }
  })
  const stucco=new T.MeshLambertMaterial({map:masonry})
  const matte=new T.MeshLambertMaterial()
  const temp=new T.Object3D()
  const batches=new Map()
  // Cull shop blocks together instead of submitting the entire street each frame.
  function add(geo,material,col,x,y,z,w,h,d,ry=0,rz=0,rx=0){
    const k=[geo.id,material.id,Math.floor(-z/55)].join('/')
    if(!batches.has(k))batches.set(k,{geo,material,items:[]})
    temp.position.set(x,y,z);temp.rotation.set(rx,ry,rz);temp.scale.set(w,h,d);temp.updateMatrix()
    batches.get(k).items.push([temp.matrix.clone(),new T.Color(col)])
  }
  const box=(...args)=>add(cube,matte,...args)
  const sign=(i,...args)=>add(plane,boards[i],0xffffff,...args)
  const asphalt=texture(1024,2048,(c,w,h)=>{
    const pic=c.createImageData(w,h)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const edge=Math.abs(x/w-.5)*2
      const tire=Math.pow(Math.sin(x*Math.PI/256),6)
      const dust=36*edge**12
      const m=92+27*(r()+r()-1)-tire*7+dust+3*Math.cos(x/23)
      const i=(y*w+x)*4
      pic.data[i]=m+dust*.31;pic.data[i+1]=m;pic.data[i+2]=m+3-dust*.32;pic.data[i+3]=255
    }
    c.putImageData(pic,0,0)
    for(let n=0;n<16;n++){
      let x=r()*w,y=r()*h
      c.strokeStyle='rgba(28,25,23,.43)';c.lineWidth=1+r()*3;c.beginPath();c.moveTo(x,y)
      for(let j=0;j<22;j++){x+=r()*34-16;y+=r()*14;c.lineTo(x,y)}
      c.stroke()
    }
    c.fillStyle='#e7dcbd'
    for(const x of [27,979])c.fillRect(x,0,15,h)
    for(let y=0;y<h;y+=1024)c.fillRect(504,y,16,430)
    for(let j=0;j<8000;j++){
      c.fillStyle='rgba(75,68,60,.42)'
      c.fillRect([27,504,979][j%3]+r()*18,r()*h,r()*4,r()*12)
    }
  })
  asphalt.wrapT=T.RepeatWrapping;asphalt.repeat.y=36
  const ground=new T.Mesh(new T.PlaneGeometry(road.roadWidth,504),new T.MeshStandardMaterial({map:asphalt,roughness:.93}))
  ground.rotation.x=-Math.PI/2;ground.position.set(road.roadWidth/2,0,-230)
  ground.receiveShadow=true;scene.add(ground)
  const colors=[0xd9b791,0xf2d9a2,0x82aca7,0xe0ab8f,0xb4bfb7,0xffe4bc,0xc0b9aa]
  const wires=[]
  const tyre=new T.TorusGeometry(.327,.087,7,20)
  const fruit=new T.IcosahedronGeometry(1,0)
  const flag=new T.BufferGeometry()
  flag.setAttribute('position',new T.Float32BufferAttribute([-.17,0,0,0,-.45,.09,.17,0,0],3))
  flag.computeVertexNormals()
  const cloth=new T.MeshLambertMaterial({side:T.DoubleSide})
  const stop=road.name==='market_road'?320:road.name==='bus_pullout'?160:null
  const panel=(data,...args)=>add(plane,new T.MeshLambertMaterial({map:board(data)}),0xffffff,...args)
  if(stop){
    const z=-stop,red=0x982a1c,steel=0x36424a
    // A recessed bus bay and shaded waiting area, entirely behind the kerb.
    box(0xb4a28b,-6,.04,z,12,.17,9.9)
    box(0xc6976d,-6,1.28,z,.32,2.56,10)
    for(const dz of [-3.62,0,3.62]){
      box(steel,-2.67,1.46,z+dz,.135,2.8,.14)
      box(steel,-1.58,2.78,z+dz,2.74,.115,.14)
      box(steel,-2.25,2.37,z+dz,.11,1.24,.1,0,-.82)
    }
    box(0x99b2ad,-2.78,1.58,z,.08,2.17,7.25)
    box(red,-1.63,2.93,z,2.98,.2,7.77)
    box(steel,-.15,2.75,z,.09,.62,7.77)
    panel(['नगर बस सेवा','MARKET ROAD     •     335E','#13584f','#fff9d1'],-.09,2.75,z,7.62,.58,1,Math.PI/2)
    panel(['बस स्टॉप','BUS STOP','#a1231d','#fff6da'],-1.62,2.77,z+3.91,2.94,.74,1,0)
    for(const dz of [-2.7,-1.4,1.4,2.7]){
      box(steel,-2.13,.37,z+dz,.12,.5,.1)
      box(0xdb972b,-2.13,.65,z+dz,.62,.09,1.26)
      box(0xe8a333,-2.39,.96,z+dz,.1,.42,1.26)
    }
    for(const dz of [-4,4]){
      box(0x594637,-4.33,3,z+dz,.38,6,.38)
      for(let m=0;m<9;m++)add(leaf,canopy,0x73994e,-4.3+Math.sin(m),5.4+Math.sin(m*2),z+dz+Math.cos(m),2,1.66,2,m)
    }
  }
  for(const x of [-.32,road.roadWidth+.32]){
    box(0x34414a,x,2.89,-road.length,.14,5.78,.14)
    for(let j=0;j<7;j++)box(j%2?0xffc343:0x151b24,x,.24+j*.42,-road.length,.21,.42,.21)
  }
  box(0x292e39,road.roadWidth/2,5.32,-road.length,road.roadWidth+1,1.09,.16)
  panel(['गली रश','F I N I S H','#182534','#ffcc4f'],road.roadWidth/2,5.32,-road.length+.087,road.roadWidth+.86,1.03,1,0)
  for(const d of [13,17,21,97,101,173,181,281,359,365,390]){
    for(let n=0;n<25;n++){
      const x=n*.42-1.54,y=6.08-.95*Math.sin(Math.PI*n/24)
      add(flag,cloth,[0xd13124,0xf6af20,0x159b97,0xffecd2,0xe9621d][n%5],x,y,-d,1,1,1,0,Math.cos(n*.26)*.19)
      if(n)wires.push(x-.42,6.08-.95*Math.sin(Math.PI*(n-1)/24),-d,x,y,-d)
    }
  }
  for(const side of [-1,1]){
    const edge=side===-1?0:road.roadWidth
    const x=a=>edge+side*a, turn=-side*Math.PI/2
    let previous=-1
    for(let j=-2;j<47;j++){
      const z=-10*j
      let i=Math.floor(r()*shops.length)
      if(i===previous)i=(i+3)%shops.length
      previous=i
      const wall=colors[Math.floor(r()*colors.length)]
      const floors=1+Math.floor(r()*4), height=3.85+floors*3
      const offset=2.6+r()
      box(0xb2a38e,x(2.5),.04,z,5,.17,10)
      for(let k=0;k<10;k++)box(k%2?0x363532:0xe4b753,x(.1),.105,z+k-4.5,.2,.21,1)
      if(side<0 && stop && -z===stop)continue
      const alley=(j+side*2)%9===0
      if(alley){
        // Side streets open up the street wall without changing the playable road.
        box(0x827971,x(10),.02,z,19,.12,9.98)
        add(cube,stucco,wall,x(21),6,z,4,12,12)
        for(const a of [-1,1]){
          add(cube,stucco,wall,x(12),4.4,z+a*4.55,14,8.8,.85)
          for(let m=0;m<4;m++)box(0x414548,x(7+m*3),4.8,z+a*4.08,1.6,1.9,.12)
        }
      }else{
        add(cube,stucco,wall,x(offset+4),height/2,z,8,height,9.98)
        box(0x746d60,x(offset+3.5),height+.44,z,7,.9,9.8)
        box(wall,x(offset-.13),height,z,.4,.22,10)
        for(let f=0;f<floors;f++){
          const y=5.27+f*3
          for(let k=-1;k<=1;k++){
            const mid=z+3.04*k
            box(0x66584d,x(offset-.085),y,mid,.18,1.95,1.87)
            box(0x32454a,x(offset-.19),y,mid,.05,1.73,1.67)
            box(0xb9aa92,x(offset-.23),y,mid,.08,1.8,.07)
            box(wall,x(offset-.33),y+1,mid,.77,.11,2.17)
            if(r()<.28){
              box(0xd1c8ae,x(offset-.42),y-.38,mid+1.06,.63,.55,.72)
              box(0x4b5150,x(offset-.746),y-.38,mid+1.06,.025,.39,.51)
            }
          }
          if(r()<.66){
            box(wall,x(offset-.55),y-1.18,z,1.17,.18,9.7)
            for(let k=0;k<3;k++)box(0x393b36,x(offset-1.05),y-.93+k*.32,z,.05,.055,9.55)
            for(let k=-5;k<=5;k++)box(0x393b36,x(offset-1.05),y-.72,z+k*.94,.046,.9,.046)
          }
        }
        const paint=new T.Color(shops[i][2])
        box(0x282721,x(offset-.06),1.54,z,.14,2.95,9.2)
        box(0x342e26,x(offset-.28),3.4,z,.58,1.45,9.52)
        sign(i,x(offset-.58),3.4,z,9.35,1.39,1,turn)
        for(const k of [-1,1]){
          const mid=z+k*2.28
          if(r()<.23){
            box(0x777c74,x(offset-.19),1.38,mid,.18,2.56,4.47)
            for(let a=0;a<14;a++)box(0x57584e,x(offset-.3),.23+a*.17,mid,.04,.034,4.45)
          }else if(i===2||i===11){
            for(let a=0;a<5;a++){
              add(tyre,matte,0x1c2022,x(offset-.42),1.92,mid+(a-2)*.84,1,1,1,turn)
              for(let n=0;n<3+a%3;n++)add(tyre,matte,0x212326,x(offset-.61),.23+n*.18,mid+(a-2)*.84,1,1,1,0,0,Math.PI/2)
            }
          }else if(i===5||i===9){
            box(0xb1a18c,x(offset-.57),2.33,mid,.07,.07,4)
            for(let n=0;n<13;n++){
              const clothColor=[0xd97624,0xad2747,0xe6b64a,0x258083,0x4a4c85,0xd0b190][n%6]
              box(clothColor,x(offset-.57),1.63,mid-1.8+n*.3,.56,1.37,.21,0,0,.06)
              box(0xf9cf81,x(offset-.57),1.04,mid-1.8+n*.3,.57,.07,.22,0,0,.06)
            }
          }else{
            box(0x564332,x(offset-.6),.6,mid,1,.94,3.98)
            for(let a=0;a<6;a++){
              const col=[0xc63a16,0xe5ac24,0x89ae33,0xd47826][Math.floor(r()*4)]
              const at=mid-1.6+a*.64
              box(0x996034,x(offset-.68),1.15,at,.76,.19,.6)
              if(i===8||i===6||i===0){
                for(let n=0;n<12;n++)add(fruit,matte,col,x(offset-.91+(n%3)*.2),1.29,at-.21+Math.floor(n/3)*.14,.098,.1,.079)
              }else box(col,x(offset-.65),1.26,at,.46,.2,.44)
              for(let row=0;row<3;row++){
                box(0x6c5442,x(offset-.22),1.405+row*.3,at,.34,.04,.64)
                for(let p=0;p<3;p++)box(colors[(a+row+p*2)%7],x(offset-.19),1.54+row*.3,at+(p-1)*.19,.26,.19+.035*p,.168)
              }
            }
            box(0xffdfa4,x(offset-.38),2.47,mid,.18,.08,2.56)
          }
        }
        for(let k=0;k<14;k++){
          const tint=i%3===1?0x635c54:i%3===2||k%2?paint:0xefe3c8
          box(tint,x(offset-.91),2.65,z-4.55+k*.7,1.86,.1,.7,0,side*.22)
          if(i%3!==1)box(tint,x(offset-1.8),2.34,z-4.55+k*.7,.05,.24,.7)
        }
        if(j%2===0){
          const ax=x(1.41)
          box(0x413b32,ax,3.69,z+4.76,2.36,.09,.08)
          for(const face of [-1,1])sign(i,ax,3.24,z+4.76+face*.06,2.32,.83,1,face===1?0:Math.PI)
        }
      }
      if(j%2!==0){
        box(0x594637,x(.78),2.95,z,.26,5.75,.28,0,-side*.04)
        for(let a=0;a<24;a++){
          const radius=.67+r()*1.47
          add(leaf,canopy,[0x657f3a,0x7e9b4f,0x90ac58,0xb8c666][a%4],x(.87+r()*4-2),4.95+2.85*r(),z+r()*5-2.5,radius,radius*.78,radius,r()*6,r())
        }
      }
      if(j%2===0){
        box(0x807767,x(.5),3.92,z,.16,7.84,.16)
        box(0x343735,x(.5),7.12,z,1.18,.09,.13)
        box(0x525356,x(-.31),6.5,z,2.1,.081,.1,0,-side*.29)
        box(0x30312d,x(-1.45),6.82,z,.83,.12,.26)
        for(let k=0;k<5;k++){
          const h=7.26-k*.37, xx=x(.11+k*.19)
          for(let n=0;n<12;n++){
            for(const m of [n,n+1])wires.push(xx,h-Math.sin(m*Math.PI/12)*(.55+k*.14),z-m*20/12)
          }
        }
      }
    }
  }
  for(let a=0;a<14;a++)for(let b=0;b<2;b++)box((a+b)%2?0xe4d8c6:0x242424,.25+a*.5,.002,-road.length-b*.5,.5,.003,.5)
  for(const {geo,material,items} of batches.values()){
    const mesh=new T.InstancedMesh(geo,material,items.length)
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
    mesh.castShadow=geo!==plane;mesh.receiveShadow=true;scene.add(mesh)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(wires,3))
  scene.add(new T.LineSegments(geometry,new T.LineBasicMaterial({color:0x342e29,transparent:true,opacity:.64})))
  return stop
}
