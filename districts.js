import * as T from 'three'
import {links,nodes,vertical,horizontal,signal,randomStream,west,east,south,north} from './town.js'

const brands=[
 ['श्री बालाजी','BALAJI    SWEETS','#af3220','#ffdd96'],
 ['संगम','SANGAM   CINEMA','#143441','#ffbe50'],
 ['इरानी चाय','CAFE   IRANI','#1d6458','#ffe7b7'],
 ['साइकिल स्टोर','CITY    CYCLES','#ebad35','#26252e'],
 ['अपना बाजार','APNA   BAZAAR','#ac3a31','#fff2cc'],
 ['रंगोली','RANGOLI    SILKS','#7a2744','#ffe2b1'],
 ['मरीन','MARINE   LODGE','#105775','#f0eac9'],
 ['जनता मेडिकल','+   JANATA   MEDICAL','#137763','#ffefc4'],
 ['भारत मोटर्स','BHARAT     MOTORS','#273e62','#f8db8e'],
 ['उडुपी','UDUPI     HOTEL','#98331d','#ffcc55'],
 ['लक्ष्मी','LAXMI    JEWELLERS','#184941','#fdd68e'],
 ['किताब घर','BOOK   CORNER','#c36932','#251f2c'],
 ['राजू ढाबा','RAJU    DHABA','#9b2820','#fff2c9'],
 ['पंजाब','PUNJAB    TYRES','#df9f2b','#311f23'],
 ['चाय वाला','CHAI    POINT','#703236','#f5e2a8'],
 ['मोबाइल रिपेयर','STAR    MOBILE','#225786','#f3eee0']
]
const walls=['#dfb076','#d47851','#e4c69e','#82b1ab','#e4a55d','#dba488','#afa18e','#6b8b94']
function paint(w,h,fn){
  const el=document.createElement('canvas');el.width=w;el.height=h
  fn(el.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(el)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  return tex
}
export function facade(r){
  return paint(2048,2048,c=>{
    const fill=(col,...args)=>{c.fillStyle=col;c.fillRect(...args)}
    const shade=(y,h,alpha=.4)=>{
      const g=c.createLinearGradient(0,y,0,y+h)
      g.addColorStop(0,'rgba(25,20,31,'+alpha+')');g.addColorStop(1,'rgba(23,31,40,0)')
      fill(g,0,y,512,h)
    }
    brands.forEach(([hi,en,bg,fg],i)=>{
      c.save();c.translate(i%4*512,Math.floor(i/4)*512)
      c.beginPath();c.rect(0,0,512,512);c.clip()
      const wall=walls[i%8]
      fill(wall,0,0,512,512)
      for(let j=0;j<1200;j++)fill('rgba(78,48,27,.052)',r()*512,r()*512,r()*6,4+r()*65)
      const bays=i%3+3
      for(let floor=0;floor<3;floor++){
        const y=13+floor*98
        fill('#fff1cc',0,y-9,512,5);shade(y-4,30)
        for(let b=0;b<bays;b++){
          const w=512/bays,x=b*w+w*.2
          fill('#624e45',x-5,y+6,w*.6+10,66)
          fill('#edd9b2',x-3,y+7,w*.6+6,62)
          const glass=r()<.18?'#ffe3a3':r()<.6?'#254355':'#182a38'
          fill(glass,x,y+9,w*.6,59)
          fill('rgba(250,245,231,.17)',x,y+10,w*.6,24)
          fill('#bcad96',x+w*.29,y+9,3,61)
          fill('#c1b398',x,y+33,w*.6,2)
          fill('#eee3c7',x-8,y,w*.6+16,5)
          if(i%3===1)for(let n=0;n<9;n++)fill('#362f32',x+n*w*.07,y+9,1,59)
          if(r()<.33){
            fill('#beae98',x-21,y+40,40,24)
            fill('#605951',x-18,y+43,21,18)
            for(let n=0;n<6;n++)fill('#ded4bf',x-17,y+44+n*3,20,1)
          }
        }
        if(i%2){
          for(let k=0;k<55;k++)fill('#302d2d',k*9.5,y+49,1.5,30)
          fill('#241f28',0,y+46,512,4);fill('#ffebcc',0,y+80,512,5)
        }
      }
      fill('#252732',0,300,512,212)
      fill(bg,0,305,512,68)
      c.strokeStyle=fg;c.lineWidth=2;c.strokeRect(5,308,502,62)
      c.textAlign='center';c.fillStyle=fg
      c.font='bold 27px Nirmala UI,sans-serif';c.fillText(hi,256,337,458)
      c.font='900 27px Arial';c.fillText(en,256,363,470)
      for(let k=0;k<3;k++){
        let x=6+k*169
        if(r()<.22){
          fill('#6d827e',x,381,160,128)
          for(let j=0;j<26;j++)fill('#414547',x,383+j*5,160,1)
        }else{
          fill('#483631',x,381,160,128)
          fill('#ffc473',x+6,385,148,10)
          for(let u=0;u<4;u++){
            for(let f=0;f<16;f++)fill(walls[Math.floor(r()*8)],x+7+9*f,404+u*23,6,9+r()*10)
            fill('#261c19',x+3,423+u*23,155,4)
          }
          fill('rgba(23,48,61,.36)',x+3,399,154,112)
          fill('#151e24',x+75,396,5,116)
        }
        fill('#dbb079',x-6,375,8,137)
      }
      shade(373,58,.84);shade(0,44,.48)
      fill('rgba(49,31,34,.45)',0,500,512,12)
      c.restore()
    })
  })
}

export function neighbourhood(scene){
  const r=randomStream(1248)
  const map=facade(r)
  const atlas=new T.MeshLambertMaterial({map,side:T.DoubleSide})
  const concrete=new T.MeshLambertMaterial()
  const cube=new T.BoxGeometry(),sphere=new T.IcosahedronGeometry(1,1)
  const leaves=new T.PlaneGeometry()
  const crown=paint(384,384,c=>{
    const leafRand=randomStream(928)
    for(let i=0;i<2700;i++){
      const a=leafRand()*Math.PI*2,d=Math.sqrt(leafRand())*171
      const x=192+d*Math.cos(a),y=192+d*Math.sin(a)
      c.fillStyle=['#f8eeab','#abc786','#86b761','#b5c37e','#d5e28c'][i%5]
      c.beginPath();c.ellipse(x,y,5+leafRand()*15,3+leafRand()*6,a+leafRand(),0,Math.PI*2);c.fill()
    }
  })
  const leafMat=new T.MeshLambertMaterial({map:crown,side:T.DoubleSide,alphaTest:.48})
  const drum=new T.CylinderGeometry(1,1,1,10),taper=new T.CylinderGeometry(.11,1,1,8)
  const temp=new T.Object3D(),parts=new Map(),sectors=new Map(),lights=[]
  const key=(x,z)=>Math.floor(x/96)+':'+Math.floor(z/96)
  function cell(x,z){
    const k=key(x,z)
    if(!sectors.has(k))sectors.set(k,{x:Math.floor(x/96)*96+48,z:Math.floor(z/96)*96+48,group:new T.Group(),faces:[],uv:[]})
    return sectors.get(k)
  }
  function add(geo,col,x,y,z,w,h,d,yaw=0,roll=0,pitch=0){
    const k=geo.id+'_'+key(x,z)
    if(!parts.has(k))parts.set(k,{geo,cell:cell(x,z),items:[]})
    temp.position.set(x,y,-z);temp.rotation.set(pitch,-yaw,roll,'YXZ');temp.scale.set(w,h,d)
    temp.updateMatrix()
    parts.get(k).items.push([temp.matrix.clone(),new T.Color(col)])
  }
  const box=(...a)=>add(cube,...a)
  function front(x,z,yaw,distance,y,w,h,i,top=0,bottom=1){
    const batch=cell(x,z),fx=Math.sin(yaw),fz=Math.cos(yaw)
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      batch.faces.push(x+fx*(u-.5)*w-fz*distance,y+(v-.5)*h,-z-fz*(u-.5)*w-fx*distance)
      batch.uv.push((i%4+.003+u*.994)/4,1-(Math.floor(i/4)+top+(1-v)*(bottom-top))/4)
    }
  }
  const tex=paint(1024,1024,(c,w,h)=>{
    const pix=c.createImageData(w,h)
    for(let i=0;i<w*h;i++){
      const n=86+(r()+r()-1)*36+4*Math.sin(i*.035)
      pix.data.set([n,n+1,n+4,255],i*4)
    }
    c.putImageData(pix,0,0)
    for(let i=0;i<18;i++){
      let x=r()*w,y=r()*h
      c.strokeStyle='rgba(32,27,29,.39)';c.lineWidth=r()*3;c.beginPath();c.moveTo(x,y)
      for(let j=0;j<18;j++)c.lineTo(x+=r()*22-12,y+=r()*13)
      c.stroke()
    }
    for(let i=0;i<55;i++){
      c.fillStyle=r()>.5?'#77797824':'#312e3026'
      c.fillRect(r()*1024,r()*1024,4+r()*90,7+r()*80)
    }
  })
  tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(144,144)
  const ground=new T.Mesh(new T.PlaneGeometry(2400,2400,120,120),new T.MeshStandardMaterial({map:tex,roughness:.85,
    polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:2}))
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)
  const sea=new T.Mesh(new T.PlaneGeometry(620,2200),new T.MeshStandardMaterial({color:0x40938f,roughness:.3}))
  sea.rotation.x=-Math.PI/2;sea.position.set(west-323,.018,0);scene.add(sea)
  const cream=0xf2dfad,ink=0x313642,iron=0x344044
  function tree(x,z,palm=false){
    const h=palm?7+4*r():3.4+r()*2
    add(drum,0x685042,x,h*.5,z,.15,h,.15)
    if(palm){
      for(let j=0;j<9;j++){
        const a=j*.698
        add(sphere,j%2?0x427046:0x587535,x+1.27*Math.sin(a),h+r()*.76,z+1.27*Math.cos(a),.52,.24,1.88,a,0,.65-r())
      }
    }else for(let j=0;j<7;j++){
      const m=1.14+r()*1.42
      const px=x+r()*2.6-1.3,py=h+r()*2,pz=z+r()*3.2-1.6
      add(sphere,[0x608043,0x748e41,0x80953e,0x647f41][j%4],px,py,pz,m*.53,m*.46,m*.53,r()*6,r())
      for(let k=0;k<4;k++){
        const a=k*1.57+j*1.243
        add(leaves,j%2?0xaece78:0x80a357,px+.58*m*Math.sin(a),py+(k-1.4)*.24,pz+.58*m*Math.cos(a),
          m*1.86,m*1.67,1,a,.51*j,.28*k-.53)
      }
    }
  }
  function tower(x,z,h){
    for(const a of [-1,1])for(const b of [-1,1])box(0xd1ba90,x+a*2,h/2,z+b*2,.48,h,.48)
    add(drum,0xad6341,x,h+2.5,z,4.8,5,4.8)
    for(const y of [0,4.7])add(drum,cream,x,h+y,z,5,.36,5)
    add(taper,0x986145,x,h+5.8,z,5.1,1.8,5.1)
  }
  function pavilion(x,z){
    for(let i=0;i<7;i++){
      const d=10-i*1.21
      box(i%2?0xd68035:0xffb950,x,5.8+i*1.52,z,d,1.42,d)
      box(cream,x,5.23+i*1.52,z,d+.4,.26,d+.4)
      for(const a of [-1,1])for(const b of [-1,1])add(drum,0xd98536,x+a*d*.485,6.1+i*1.52,z+b*d*.485,.41,1.6,.41)
    }
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)add(drum,0xecd29e,x+a*4.42,2.7,z+b*4.42,.39,5.4,.39)
    add(taper,0xfcca60,x,16.5,z,1.8,2.25,1.8)
    box(0x9e753d,x,18.4,z,.09,2,.09)
    box(0xff5527,x+.82,19,z,1.68,.81,.06)
  }
  const lamps=[0xdc3925,0xffbe3c,0x53eb98].map(color=>new T.MeshBasicMaterial({color}))
  const lens=new T.SphereGeometry(.171,8,6)
  const detail=randomStream(327)
  const boards=new Map()
  function direction(label){
    if(!boards.has(label)){
      const map=paint(768,192,c=>{
        c.fillStyle='#085a45';c.fillRect(0,0,768,192)
        c.lineWidth=6;c.strokeStyle='#fffce2';c.strokeRect(9,9,750,174)
        c.fillStyle='#fffce2';c.textAlign='center';c.font='bold 77px Segoe UI, Arial'
        c.fillText(label,384,119,690)
      })
      boards.set(label,new T.MeshBasicMaterial({map,fog:true,toneMapped:false}))
    }
    return boards.get(label)
  }
  const signGeo=new T.PlaneGeometry(5.6,1.4)
  // Close each outer T-junction with a planted verge or promenade.
  for(const node of nodes){
    const {x,z,i,j}=node
    const alongX=vertical[i]+1.12,alongZ=horizontal[j]+1.12
    for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
      if(node.ways.some(e=>e.dx===dx&&e.dz===dz))continue
      const yaw=Math.atan2(dx,dz),span=2*(dx?alongZ:alongX)+3
      const distance=(dx?alongX:alongZ)-1
      box(0xba9f83,x+dx*(distance+2),.08,z+dz*(distance+2),span,.16,4.15,yaw)
      box(0xc58148,x+dx*(distance+3),.59,z+dz*(distance+3),span,1.17,.45,yaw)
      if(x!==west)box(0x808748,x+dx*(distance+21),.06,z+dz*(distance+21),span,.12,34,yaw)
      for(let a=-3;a<=3;a++){
        box(a%2?0xe9a93b:ink,x+dx*(distance+.18)+a*dz*1.32,.42,z+dz*(distance+.18)-a*dx*1.32,1.32,.84,.36,yaw)
      }
    }
    for(const way of node.ways){
      const {dx,dz}=way
      const px=x+dz*(alongX-.32)+dx*alongX,pz=z-dx*(alongZ-.32)+dz*alongZ
      box(iron,px,2.36,pz,.13,4.72,.13)
      box(ink,px,4.02,pz,.54,1.44,.4,way.yaw)
      const light=new T.Mesh(lens,lamps[0])
      light.position.set(px+.22*dx,4.48,-pz-.22*dz)
      cell(px,pz).group.add(light)
      lights.push({node,light,z:dz!==0})
    }
    if((i+3*j)%5===2)tower(x+24,z+25,14+8*r())
    if(i===4&&j===5||i===2&&j===1||i===6&&j===6)pavilion(x-20,z+22)
  }
  for(const link of links){
    const {a,dx,dz,yaw,length,width}=link
    const at=(m,l)=>[a.x+m*dx-l*dz,a.z+m*dz+l*dx]
    const bar=(color,m,l,y,w,h,d,tilt=0)=>{
      const [x,z]=at(m,l);box(color,x,y,z,w,h,d,yaw,tilt)
    }
    const start=dx?vertical[a.i]:horizontal[a.j],end=length-(dx?vertical[link.b.i]:horizontal[link.b.j])
    const center=(start+end)/2,span=end-start
    const blocks=Math.max(1,Math.round((span-5)/14)),lot=(span-5)/blocks
    const market=Math.abs(a.x)<350&&Math.abs(a.z)<400
    // Strings of market flags sag between opposite shopfronts.
    if(market){
      for(let m=start+26;m<end-10;m+=58+detail()*39){
        const span=width+3.8,n=Math.ceil(span*2/.6),step=2*span/n
        const colors=[0xc44729,0xf69e23,0x18847d,0xfde093,0xd83751]
        for(let i=0;i<n;i++){
          const l=-span+step*(i+.5),y=6.27+1.55*(l/span)**2
          const tilt=-Math.atan(3.1*l/(span*span))
          bar(0x493731,m,l,y,step+.035,.024,.025,tilt)
          bar(colors[i%5],m,l,y-.197,step*.57,.4,.034,tilt)
        }
      }
    }
    for(const side of [-1,1]){
      const water=dz&&a.x===west&&side===1
      const garden=water||(!dz&&a.z===south&&side===-1)||((a.i*11+a.j*7+side*3+dx)%13===0)
      bar(0xb9a38e,center,side*(width+2.4),.075,4.8,.15,span)
      bar(0xe7dcc3,center,side*(width-.26),.007,.095,.011,span)
      bar(0xfbc45b,center,side*.084,.008,.078,.012,span-5)
      for(let s=start+.5;s<end;s+=1.6)bar(Math.floor((s-start)/1.6)%2?0x383739:0xe4a948,s,side*(width+.12),.12,.24,.24,1.6)
      if(width>=6.5)for(let m=start+6;m<end-4;m+=8)bar(0xe9e1d3,m,side*width*.5,.01,.115,.012,3.4)
      const stop=side===1?end-3.9:start+3.9
      if(width>=7){
        const target=side===1?link.b:a
        const turn=dz?(side===1?'←  Marine Drive':'←  Depot Road'):(side===1?'←  Hill Colony':'←  South Gardens')
        const straight=dz?(side===1?'↑  Hill Colony':'↑  South Gardens'):(side===1?'↑  Depot Road':'↑  Marine Drive')
        const left=target.ways.some(e=>e.dx===-side*dz&&e.dz===side*dx)
        const label=left?turn:target.ways.some(e=>e.dx===side*dx&&e.dz===side*dz)?straight:
          dz?(side===1?'Depot Road  →':'Marine Drive  →'):(side===1?'South Gardens  →':'Hill Colony  →')
        const m=stop-side*24,mid=side*(width-2.94)
        bar(iron,m,side*(width+.43),3.375,.18,6.75,.18)
        bar(iron,m+side*.095,side*(width-2.51),6.27,5.95,.15,.2)
        bar(iron,m,mid,6.27,5.68,1.49,.14)
        const [x,z]=at(m-side*.13,mid)
        const board=new T.Mesh(signGeo,direction(label))
        board.position.set(x,6.27,-z);board.rotation.y=-yaw+(side<0?Math.PI:0)
        cell(x,z).group.add(board)
      }
      bar(cream,stop,side*width*.5,.011,width-.64,.009,.28)
      for(let l=.46;l<width-.2;l+=.97)bar(0xd5cebc,stop+side*1.85,side*l,.01,.45,.009,2.12)
      if(garden){
        if(!water)bar(0x849448,center,side*(width+17),.047,28,.09,span)
        bar(water?0xfad398:0xbd7554,center,side*(width+3.1),.46,.45,.84,span)
        for(let m=start+4;m<end;m+=6+r()*5){
          tree(...at(m,side*(width+(water?2.28:5+r()*3))),water)
          bar(cream,m,side*(width+3.1),.6,.63,1.2,.62)
        }
      }else{
        for(let j=0;j<blocks;j++){
          const m=start+2.5+(j+.5)*lot,dist=3.3+r()*1.85
          const [x,z]=at(m,side*(width+dist))
          const index=Math.floor(r()*16),col=walls[Math.floor(r()*8)]
          const h=8+r()*6+(a.x>400?5:0)
          bar(col,m,side*(width+dist+6.07),h/2,12,h,lot-.22)
          front(x,z,yaw,0,h/2,(lot-.21)*side,h,index)
          bar(cream,m,side*(width+dist+5.92),h,12.44,.26,lot-.06)
          bar(0x322c29,m,side*(width+dist-.07),h*.335,.36,.15,lot-.17)
          if(r()<.68){
            bar(brands[index][2],m,side*(width+dist-.84),h*.254,1.82,.105,lot-.31,.16*side)
            bar(brands[index][2],m,side*(width+dist-1.66),h*.254-.27,.07,.33,lot-.32)
          }
          if(r()<.78)for(const y of [.427,.613,.802]){
            bar(0xe2c99f,m,side*(width+dist-.32),h*y,.83,.13,lot-.27)
            if(index%2){
              bar(iron,m,side*(width+dist-.69),h*y+.64,.06,.06,lot-.28)
              for(let q=-2;q<3;q++)bar(iron,m+q*2.6,side*(width+dist-.69),h*y+.35,.05,.68,.05)
            }
          }
          if(index%3!==0){
            const [tx,tz]=at(m-2,side*(width+dist+2))
            add(drum,0x384047,tx,h+.89,tz,1.24,1.74,1.24)
            add(drum,0x292e38,tx,h+1.82,tz,1.31,.13,1.31)
          }
          if(r()<.56)tree(...at(m+lot*.37,side*(width+1.14)),a.x< -465)
          if(detail()<(market?.42:.13)){
            const u=m-lot*.14,l=side*(width+1.5)
            const trim=[0xcc4331,0x11948b,0xf3ae35,0x275788][Math.floor(detail()*4)]
            bar(0x814d33,u,l,.83,1.23,.41,2.58)
            for(const k of [-1,1]){
              bar(0x54342c,u+k*1.08,l,1.43,.07,2.54,.07)
              bar(ink,u+k*.87,l,.44,1.06,.59,.33)
            }
            for(let p=-4;p<=4;p++)bar(p%2?0xffefd4:trim,u+p*.34,l,2.64,1.86,.15,.345,-side*.17)
            bar(trim,u,l-side*.88,2.37,.077,.31,3.08)
            for(let p=-3;p<=3;p++){
              const [tx,tz]=at(u+p*.346,l-side*.19)
              add(sphere,[0xfdb638,0xbbde48,0xc34922][Math.abs(p)%3],tx,1.12,tz,.42,.21,.18,yaw)
            }
          }
          if(index%2===1){
            const [sx,sz]=at(m-lot*.4,side*(width+dist-1.52))
            bar(0x4a3f30,m-lot*.4,side*(width+dist-1.52),4.64,3.25,1.24,.17)
            front(sx,sz,yaw+Math.PI/2,.1,4.64,-3.16,1.18,index,.595,.73)
            front(sx,sz,yaw+Math.PI/2,-.1,4.64,3.16,1.18,index,.595,.73)
          }
        }
      }
      for(let m=start+4;m<end-2;m+=32){
        bar(0x514e47,m,side*(width+.61),3.89,.13,7.78,.13)
        bar(0x424149,m,side*(width-.52),7.52,2.56,.087,.12,.19*side)
        bar(cream,m,side*(width-1.78),7.76,.83,.11,.29)
        if(m+32<end){
          for(let k=0;k<3;k++)for(let n=0;n<4;n++){
            const height=6.83-k*.31
            const [x,z]=at(m+4+n*8,side*(width+.61))
            add(cube,ink,x,height-.57*Math.sin((n+.5)*.785),z,.031,.031,8.12,yaw,0,-.055*Math.cos((n+.5)*.785))
          }
        }
      }
    }
    // Elevated railway on the eastern avenue, clear of the junctions.
    if(dz&&a.x===405){
      bar(0xa09685,length/2,0,8.5,7.4,1.28,length)
      for(const sign of [-1,1])bar(0xd6c6a5,length/2,sign*3.72,9.04,.35,1.5,length)
      for(let n=22;n<length-13;n+=34){
        bar(0xb4a994,n,0,4.1,1.12,8.2,1.92)
        bar(0xc4ae8d,n,0,7.62,5.29,.78,2.16)
        bar(0xe5a330,n,0,.34,1.33,.68,2.3)
      }
    }
  }
  // Visible beyond the last cross street even at rider eye height.
  for(const node of nodes){
    for(const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1]]){
      if(node.ways.some(e=>e.dx===dx&&e.dz===dz))continue
      const yaw=Math.atan2(dx,dz)
      const verge=dx?vertical[node.i]:horizontal[node.j]
      const point=(depth,l)=>[node.x+dx*(verge+depth)+dz*l,node.z+dz*(verge+depth)-dx*l]
      const post=(col,depth,l,y,w,h,d,roll=0)=>{
        const [x,z]=point(depth,l)
        box(col,x,y,z,w,h,d,yaw,roll)
      }
      for(const side of [-1,1]){
        const exits=node.ways.some(e=>e.dx===side*dz&&e.dz===-side*dx)
        const arrow=exits?side:-side
        post(iron,2.88,side*3.64,1.53,.14,3.06,.14)
        post(0x282729,2.8,side*3.64,2.67,3.1,1.26,.1)
        for(let j=-1;j<=1;j++)for(const k of [-1,1]){
          post(0xffc72d,2.72,side*3.64+j*.86,2.67+k*.24,.21,.74,.06,k*arrow*.74)
        }
        const [x,z]=point(6.8,side*7.9)
        tree(x,z,node.x===west)
      }
      if(dx===-1)continue
      for(let j=-2;j<=2;j++){
        const [x,z]=point(8+detail()*7,j*3.5)
        tree(x,z)
      }
      for(let j=-1;j<=1;j++){
        const [x,z]=point(67+detail()*30,j*36)
        add(sphere,j===0?0x476154:0x59764a,x,-4,z,45,19+detail()*24,41,yaw)
      }
    }
  }
  for(const {geo,cell,items} of parts.values()){
    const m=new T.InstancedMesh(geo,geo===leaves?leafMat:concrete,items.length)
    items.forEach(([matrix,color],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,color)})
    m.castShadow=m.receiveShadow=true
    cell.group.add(m)
  }
  parts.clear()
  for(const sector of sectors.values()){
    if(sector.faces.length){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(sector.faces,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(sector.uv,2));g.computeVertexNormals()
      const m=new T.Mesh(g,atlas);m.receiveShadow=true;sector.group.add(m)
    }
    sector.faces=sector.uv=null
    scene.add(sector.group)
  }
  return (bike,t)=>{
    for(const s of sectors.values())s.group.visible=(s.x-bike.x)**2+(s.z-bike.z)**2<257**2
    for(const {node,light,z} of lights)if(light.parent.visible){
      const phase=signal(node,z,t)
      const which=phase==='green'?2:phase==='amber'?1:0
      light.material=lamps[which];light.position.y=4.48-which*.44
    }
  }
}
