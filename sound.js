// Synthesized motor, tyre and wind layers. Smooth control changes between simulation frames.
export function roadSound(ctx){
  const mix=ctx.createGain()
  mix.gain.value=0
  mix.connect(ctx.destination)
  const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
  const samples=noise.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  function layer(type,hz,level){
    const gain=ctx.createGain(),filter=ctx.createBiquadFilter(),pan=ctx.createStereoPanner()
    const src=type==='noise'?ctx.createBufferSource():ctx.createOscillator()
    if(type==='noise'){src.buffer=noise;src.loop=true}
    else src.type=type
    filter.frequency.value=hz
    gain.gain.value=level
    src.connect(filter).connect(gain).connect(pan).connect(mix)
    src.start()
    return {src,gain:gain.gain,cut:filter.frequency,pan:pan.pan}
  }
  const motor=layer('sawtooth',220,.075),rumble=layer('triangle',170,.065)
  const wind=layer('noise',800,0),pass=layer('noise',1500,0)
  const skid=layer('noise',1150,0)
  skid.src.playbackRate.value=1.31
  skid.cut.value=1150
  pass.src.playbackRate.value=.87
  const ease=(param,value)=>param.setTargetAtTime(value,ctx.currentTime,.045)
  function ride(b,traffic,gas){
    const gear=Math.min(4,Math.floor(b.speed/4.45))
    const pitch=b.rpm?b.rpm/60:32+b.speed*5.8-gear*12+(gas?10:0)
    const load=b.load??(gas?1:0)
    ease(mix.gain,1)
    ease(motor.src.frequency,pitch)
    ease(motor.gain,.041+.055*load)
    ease(motor.cut,145+pitch*.78+load*345)
    ease(rumble.src.frequency,pitch*.501)
    ease(rumble.gain,.064+.036*load)
    ease(wind.gain,Math.min(.32,.18*(b.speed/21)**2))
    ease(skid.gain,(b.drift||0)*(.16+.22*Math.abs(b.turn||0)))
    ease(skid.cut,1300+Math.abs(b.turn||0)*1950)
    let left=0,right=0
    const sin=Math.sin(b.heading),cos=Math.cos(b.heading)
    for(const v of traffic){
      const dx=v.x-b.x,dz=v.z-b.z,side=dx*cos-dz*sin
      const longitudinal=Math.max(0,Math.abs(dx*sin+dz*cos)-v.length*.5)
      const lateral=Math.max(0,Math.abs(side)-v.width*.5)
      const size=v.type==='truck'||v.type==='bus'?1.32:v.type==='bike'?.72:1
      const strength=size*Math.min(1,Math.abs(b.speed-v.speed*Math.cos(v.heading-b.heading))/11)/(1+longitudinal**2*.16+lateral**2)
      if(side<0)left+=strength
      else right+=strength
    }
    ease(pass.gain,.39*Math.min(1.35,left+right))
    ease(pass.pan,(right-left)/(.22+left+right))
    ease(pass.cut,600+1350*Math.min(1,left+right))
  }
  return {ride,quiet:()=>ease(mix.gain,0)}
}
