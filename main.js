const params=new URLSearchParams(location.search)
if(params.has('s')||params.get('view')==='2d'){
  await import('./practice.js')
}else{
  try{
    if(params.get('mode')==='town')await import('./free.js')
    else await import('./motorway.js')
  }catch(error){
    console.error(error)
    document.documentElement.className='town'
    document.querySelector('#townTitle').hidden=false
    document.querySelector('#townText').textContent='3D could not start. Enable hardware acceleration or open the lightweight market ride.'
    const go=document.querySelector('#startTown')
    go.disabled=false
    go.textContent='Market ride'
    go.onclick=()=>location.search='?s=market_road&view=2d'
  }
}
