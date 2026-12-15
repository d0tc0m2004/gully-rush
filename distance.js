import * as T from 'three'

// Bake the distant silhouette from the actual assembled model. Weld vertices
// to a small grid in model space and discard collapsed faces. The compact mesh
// shares the original roll pivot. Lamps and their halos stay live at all ranges.
const paint=new T.MeshLambertMaterial({vertexColors:true})
export function distanceModel(group){
  const {type,parts}=group.userData
  const root=parts.root
  const pivot=type==='bike'?root.children[0]:root
  const detail=[],xyz=[],colors=[],normals=[]
  const scale=type==='pedestrian'||type==='bike'?36:24
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),normal=new T.Vector3()
  const matrix=new T.Matrix4(),normalMatrix=new T.Matrix3()
  group.updateMatrixWorld(true)
  const inv=pivot.matrixWorld.clone().invert()
  root.traverse(o=>{
    if(!o.isMesh)return
    const {geometry:g,material:m}=o
    if(!g.boundingSphere)g.computeBoundingSphere()
    if(g.boundingSphere.radius<.15||m.userData.base!==undefined)o.castShadow=false
    if(m.userData.base!==undefined)return
    detail.push(o)
    if(m.transparent||m.map||g.boundingSphere.radius<.062)return
    matrix.multiplyMatrices(inv,o.matrixWorld)
    normalMatrix.getNormalMatrix(matrix)
    const pos=g.attributes.position,n=g.attributes.normal,idx=g.index
    const count=idx?idx.count:pos.count
    const vertex=(v,i)=>v.fromBufferAttribute(pos,i).applyMatrix4(matrix).multiplyScalar(scale).round()
    function emit(v,i){
      normal.fromBufferAttribute(n,i).applyNormalMatrix(normalMatrix)
      xyz.push(v.x/scale,v.y/scale,v.z/scale)
      normals.push(normal.x,normal.y,normal.z)
      colors.push(m.color.r,m.color.g,m.color.b)
    }
    for(let i=0;i<count;i+=3){
      const ia=idx?idx.getX(i):i,ib=idx?idx.getX(i+1):i+1,ic=idx?idx.getX(i+2):i+2
      vertex(a,ia);vertex(b,ib)
      if(a.equals(b))continue
      vertex(c,ic)
      if(a.equals(c)||b.equals(c))continue
      emit(a,ia);emit(b,ib);emit(c,ic)
    }
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const distant=new T.Mesh(geo,paint)
  distant.castShadow=distant.receiveShadow=true
  distant.visible=false
  pivot.add(distant)
  const cutoff=type==='pedestrian'?25:type==='bike'?30:36
  return range=>{
    // Hysteresis prevents rapid swaps around the boundary.
    const far=range>(cutoff+(distant.visible?-2:2))**2
    if(far===distant.visible)return
    distant.visible=far
    for(const o of detail)o.visible=!far
  }
}
