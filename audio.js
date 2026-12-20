// Drive the sound from the same time and acceleration as the camera.
export const gateTimes=[-6.03,-4.88,-3.85,-2.93,-2.12,-1.42,-.83,-.36]
export const footfalls=[
  {at:.13,force:1,foot:1},
  {at:.35,force:.59,foot:-1},
  {at:.61,force:.38,foot:1},
  {at:.94,force:.21,foot:-1}
]

function createVortexSound(){
  const ctx=new AudioContext()
  const master=ctx.createGain()
  master.gain.value=.5
  const compressor=ctx.createDynamicsCompressor()
  compressor.threshold.value=-11
  compressor.knee.value=8
  compressor.ratio.value=5
  master.connect(compressor).connect(ctx.destination)

  // Different early reflections in each ear, followed by a diffuse, dark tail.
  const room=ctx.createConvolver()
  const impulse=ctx.createBuffer(2,ctx.sampleRate*2.7,ctx.sampleRate)
  for(let ear=0;ear<2;ear++){
    const channel=impulse.getChannelData(ear)
    let low=0
    for(let i=0;i<channel.length;i++){
      const time=i/ctx.sampleRate
      low=.77*low+.23*(Math.random()*2-1)
      if(time>.028+ear*.007)channel[i]=low*Math.exp(-time*2.35)
    }
  }
  room.buffer=impulse
  const wet=ctx.createGain()
  wet.gain.value=.49
  room.connect(wet).connect(master)
  const noise=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate)
  const samples=noise.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1

  function voice(type,q=1){
    const src=type==='wind'?ctx.createBufferSource():ctx.createOscillator()
    if(type==='wind'){
      src.buffer=noise
      src.loop=true
    }else src.type=type
    const filter=ctx.createBiquadFilter(), level=ctx.createGain(), pan=ctx.createStereoPanner()
    filter.type='bandpass'
    filter.Q.value=q
    level.gain.value=0
    src.connect(filter).connect(level).connect(pan).connect(master)
    pan.connect(room)
    if(type==='wind')src.start(0,Math.random()*4)
    else src.start()
    return (hz,gain,stereo=0)=>{
      const now=ctx.currentTime
      filter.frequency.setTargetAtTime(hz,now,.04)
      if(src.frequency)src.frequency.setTargetAtTime(hz,now,.035)
      level.gain.setTargetAtTime(gain,now,.035)
      pan.pan.setTargetAtTime(stereo,now,.04)
    }
  }
  // One-shot sounds run on the audio clock so impacts stay sharp between frames.
  function hit(exit){
    const now=ctx.currentTime
    const thump=ctx.createOscillator(), envelope=ctx.createGain()
    thump.frequency.setValueAtTime(exit?167:114,now)
    thump.frequency.exponentialRampToValueAtTime(36,now+.29)
    envelope.gain.setValueAtTime(0,now)
    envelope.gain.linearRampToValueAtTime(.68,now+.024)
    envelope.gain.exponentialRampToValueAtTime(.0001,now+1.35)
    thump.connect(envelope).connect(master)
    envelope.connect(room)
    thump.start(now)
    thump.stop(now+1.4)
    if(exit){
      whoosh(.48,6400,.79,1)
      whoosh(1.45,860,.51,-1)
      return
    }
    for(const hz of [110,164.81,220]){
      const ring=ctx.createOscillator(), fade=ctx.createGain()
      ring.frequency.setValueAtTime(hz*1.04,now)
      ring.frequency.exponentialRampToValueAtTime(hz,now+.38)
      fade.gain.setValueAtTime(0,now)
      fade.gain.linearRampToValueAtTime(.069,now+.13)
      fade.gain.exponentialRampToValueAtTime(.0001,now+2.35)
      ring.connect(fade).connect(room)
      fade.connect(master)
      ring.start(now)
      ring.stop(now+2.4)
    }
  }
  // Short, wide-band air displacements, with independent noise in each ear.
  function whoosh(length,peak,level,side=0){
    const now=ctx.currentTime
    for(const ear of [-1,1]){
      const src=ctx.createBufferSource(), band=ctx.createBiquadFilter()
      const gain=ctx.createGain(),pan=ctx.createStereoPanner()
      src.buffer=noise
      band.type='bandpass'
      band.Q.value=.56
      const start=now+(ear+1)*.008
      band.frequency.setValueAtTime(420,start)
      band.frequency.exponentialRampToValueAtTime(peak,start+length*.21)
      band.frequency.exponentialRampToValueAtTime(320,start+length)
      gain.gain.setValueAtTime(.0001,start)
      gain.gain.linearRampToValueAtTime(level,start+length*.15)
      gain.gain.exponentialRampToValueAtTime(level*.38,start+length*.5)
      gain.gain.exponentialRampToValueAtTime(.0001,start+length)
      pan.pan.setValueAtTime(.62*ear-.36*side,start)
      pan.pan.linearRampToValueAtTime(.62*ear+.36*side,start+length*.6)
      src.connect(band).connect(gain).connect(pan).connect(master)
      pan.connect(room)
      src.start(start,Math.random()*3)
      src.stop(start+length)
    }
  }
  function step({force,foot},sand=false){
    const now=ctx.currentTime
    const pitch=.93+Math.random()*.14
    const pan=ctx.createStereoPanner()
    pan.pan.value=foot*.26
    pan.connect(master)
    // A heel strike followed by a longer sole scrape on the first catch.
    for(const heel of [true,false]){
      const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), amp=ctx.createGain()
      src.buffer=noise
      const start=now+(heel?0:.025)
      const end=start+(heel ? .15 : .12+.15*force+(sand ? .14 : 0))
      filter.type='bandpass'
      filter.Q.value=heel?1.6:.74
      filter.frequency.setValueAtTime(pitch*(heel?340:sand?1750:3600),start)
      filter.frequency.exponentialRampToValueAtTime(heel?86:sand?420:790,end)
      amp.gain.setValueAtTime(0,start)
      amp.gain.linearRampToValueAtTime((heel?(sand?1.8:3.1):(sand ? .67 : .46))*Math.sqrt(force),start+.008)
      amp.gain.exponentialRampToValueAtTime(.0001,end)
      src.connect(filter).connect(amp).connect(pan)
      src.start(start,Math.random()*4)
      src.stop(end)
    }
  }
  function gateHit(i){
    const now=ctx.currentTime
    const tone=ctx.createOscillator(), amp=ctx.createGain()
    const pitch=1+.1*i
    tone.frequency.setValueAtTime(255*pitch,now)
    tone.frequency.exponentialRampToValueAtTime(83*pitch,now+.047)
    tone.frequency.exponentialRampToValueAtTime(39,now+.27)
    amp.gain.setValueAtTime(0,now)
    amp.gain.linearRampToValueAtTime(.56,now+.008)
    amp.gain.exponentialRampToValueAtTime(.001,now+.34)
    tone.connect(amp).connect(master)
    amp.connect(room)
    tone.start(now)
    tone.stop(now+.35)
  }
  function shear(player){
    const now=ctx.currentTime
    const duration=player ? .55 : .32
    const source=ctx.createOscillator(), amp=ctx.createGain()
    source.type='triangle'
    source.frequency.setValueAtTime(360,now)
    source.frequency.exponentialRampToValueAtTime(31,now+duration)
    amp.gain.setValueAtTime(.001,now)
    amp.gain.linearRampToValueAtTime(player ? .58 : .28,now+.017)
    amp.gain.exponentialRampToValueAtTime(.001,now+duration)
    source.connect(amp).connect(master)
    amp.connect(room)
    source.start(now)
    source.stop(now+duration)
    for(let i=0;i<6;i++){
      const crack=ctx.createBufferSource(), gain=ctx.createGain()
      const start=now+duration*i*i/48
      crack.buffer=noise
      gain.gain.setValueAtTime(.34*(1-i/7),start)
      gain.gain.exponentialRampToValueAtTime(.001,start+.034)
      crack.connect(gain).connect(master)
      crack.start(start,Math.random()*3)
      crack.stop(start+.04)
    }
    whoosh(duration,5200,.44,-1)
  }
  function crate(kind,force){
    if(kind==='throw')whoosh(.31,3150,.49,1)
    if(kind==='capture')whoosh(.56,5300,.69,-1)
    if(kind==='bounce'){
      const knock=ctx.createOscillator(), amp=ctx.createGain()
      const now=ctx.currentTime
      knock.frequency.setValueAtTime(145,now)
      knock.frequency.exponentialRampToValueAtTime(57,now+.085)
      amp.gain.setValueAtTime(.42*force,now)
      amp.gain.exponentialRampToValueAtTime(.0001,now+.18)
      knock.connect(amp).connect(master)
      knock.start(now)
      knock.stop(now+.2)
      whoosh(.09,980,.32*force)
    }
  }
  const bass=voice('sine'), wind=voice('wind',.62), roar=voice('wind',.85)
  const left=voice('wind',3), right=voice('wind',3)
  const hissL=voice('wind',.59), hissR=voice('wind',.59)
  const chord=[55,82.41,110.3,164.81,246.94].map(hz=>({hz,play:voice('sine')}))
  let previous=-10
  return {ctx,crate,shear,step,update(s,crossing,rush,impact,gust,sand){
    if(previous===-10 && crossing> -10){whoosh(.96,4400,.64);hit(false)}
    for(const [i,when] of gateTimes.entries()){
      const start=when-.08
      if(previous<start && crossing>=start)whoosh(.37-.025*i,3300+520*i,.42+.03*i,i%2?-1:1)
      if(previous<when && crossing>=when)gateHit(i)
    }
    for(const beat of footfalls)if(previous<beat.at && crossing>=beat.at)step(beat,sand)
    if(previous<0 && crossing>=0)hit(true)
    previous=crossing
    const hush=Math.exp(-((s-1.42)**2)*9)
    const pressure=1-.91*Math.exp(-((crossing+.067)**2)*310)
    const air=pressure*Math.min(1,s*1.6,Math.max(0,1.1-crossing))*(1-.78*hush)
    const spin=Math.sin(3*s+5*rush)
    bass(41.2,.045+.11*air+.04*gust)
    wind(180+470*gust+230*air,.052+.16*gust+.16*air,spin*.36)
    roar(110+680*rush+540*impact,(.32+.51*rush)*air+.28*impact*pressure,-spin*.38)
    const hiss=(.095+.135*rush)*air
    hissL(1700+1750*rush+300*spin,hiss,-.86)
    hissR(1800+1850*rush-300*spin,hiss,.86)
    for(const [i,{hz,play}] of chord.entries()){
      const swell=.5+.5*Math.sin(2.4*s+i*1.9)
      play(hz*(1+.004*swell),(air+1.15*hush)*(.046+.036*swell),Math.sin(s*.96+i*2)*.79)
    }
    // Passing jets sweep down in pitch as they cross the listener.
    const phase=s*1.45+.32*s*s
    for(const [i,jet] of [left,right].entries()){
      const p=(phase*.5+.5*i)%1
      const peak=Math.exp(-((p-.5)**2)*44)
      jet(2860*Math.exp(-2.2*p),peak*air*(.19+.44*rush),(i?1:-1)*Math.tanh((p-.5)*7))
    }
  }}
}

const button=document.querySelector('#sound')
let sound
function unlock(){
  if(button.getAttribute('aria-pressed')!=='true')return
  sound??=createVortexSound()
  if(sound.ctx.state==='suspended')sound.ctx.resume()
}
addEventListener('keydown',unlock)
addEventListener('pointerdown',e=>{if(!button.contains(e.target))unlock()})
button.onclick=()=>{
  const enabled=button.getAttribute('aria-pressed')!=='true'
  button.setAttribute('aria-pressed',enabled)
  if(enabled)unlock()
  else sound?.ctx.suspend()
}
export function updateSound(seconds,crossing,rush,impact,gust,sand){
  if(sound?.ctx.state==='running')sound.update(seconds,crossing,rush,impact,gust,sand)
}

export function crateSound(kind,force=1){
  if(sound?.ctx.state==='running')sound.crate(kind,force)
}

export function shearSound(player){
  if(sound?.ctx.state==='running')sound.shear(player)
}

export function footstep(foot,pace,sand){
  if(sound?.ctx.state==='running')sound.step({foot,force:.32+.09*pace},sand)
}
