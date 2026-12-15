// Coordinates are in metres. +z points north, +x east. Each road is two-way.
export const avenues=[-816,-546,-320,-178,0,216,405,708,994]
export const streets=[-702,-478,-265,-67,146,331,579,862]
export const vertical=[8,5,7,5,8,6,8,5,7]
export const horizontal=[7,6,8,5,8,5,7,8]
export const west=avenues[0], east=avenues.at(-1), south=streets[0], north=streets.at(-1)
export const nodes=streets.flatMap((z,j)=>avenues.map((x,i)=>({x,z,i,j,ways:[],phase:(i*7+j*11+4)%30})))
export const links=[]
function join(a,b,width){
  const length=Math.hypot(b.x-a.x,b.z-a.z)
  const dx=(b.x-a.x)/length,dz=(b.z-a.z)/length
  const path={a,b,dx,dz,length,width,yaw:Math.atan2(dx,dz)}
  a.ways.push(path)
  if(dx+dz===1)links.push(path)
}
for(const node of nodes){
  const {i,j}=node
  for(const other of nodes){
    if(Math.abs(i-other.i)+Math.abs(j-other.j)===1)join(node,other,i===other.i?vertical[i]:horizontal[j])
  }
}
export function signal(node,alongZ,time){
  const phase=(time+node.phase+(alongZ?0:15))%30
  return phase<11?'green':phase<13?'amber':'red'
}
export function district(x,z){
  if(x<-668)return 'Marine Drive'
  if(z>635)return 'Hill Colony'
  if(x>596)return 'Depot Road'
  if(z< -400)return 'South Gardens'
  if(x>260)return 'Station Quarter'
  if(x< -204)return 'Palm Bazaar'
  if(z>220)return 'Temple Square'
  return 'Old Market'
}
export const start={x:-4,z:0,heading:0,speed:11,width:.8,length:2,lean:0,turn:0,wheelAngle:0,
  gear:3,rpm:5241,load:0,pitch:0}
export function onStreet(x,z,pad=.42){
  if(x<west-8+pad||x>east+7-pad||z<south-7+pad||z>north+8-pad)return false
  if(Math.abs(x-405)<.665+pad){
    for(let i=0;i<streets.length-1;i++){
      const n=Math.round((z-streets[i]-22)/34)
      const column=streets[i]+22+n*34
      if(n>=0&&column<streets[i+1]-13&&Math.abs(z-column)<1.15+pad)return false
    }
  }
  return avenues.some((a,i)=>Math.abs(a-x)<=vertical[i]-pad)||
    streets.some((b,j)=>Math.abs(b-z)<=horizontal[j]-pad)
}
export function onRoad(b){
  const x=.76*Math.sin(b.heading),z=.76*Math.cos(b.heading)
  return onStreet(b.x+x,b.z+z)&&onStreet(b.x-x,b.z-z)
}
export function randomStream(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
