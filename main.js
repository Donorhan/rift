import {touchesBack} from './portal.js'
import {createCrates} from './crates.js'
import {createGlow} from './glow.js'
import {createCanyon,sunset} from './canyon.js'
import {createCity} from './city.js'
import {createWind} from './wind.js'
import {updateSound,footstep,footfalls,gateTimes,shearSound} from './audio.js'
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js'
import {common, vertex, sky, mouth, threshold, funnel, throat, velocityLens} from './shaders.js'

const renderer = new T.WebGLRenderer({antialias:true})
const canvas=renderer.domElement
document.body.prepend(canvas)
const scene=new T.Scene(), tunnel=new T.Scene()
const camera=new T.PerspectiveCamera(70,1,.012,320)
const type=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
const interior=camera.clone(), target=new T.WebGLRenderTarget(1,1,{type})
const frame=new T.WebGLRenderTarget(1,1,{type})
const data=new Uint8Array(256*256*4)
for(let i=0;i<data.length;i++) data[i]=Math.random()*256
const noiseMap=new T.DataTexture(data,256,256)
noiseMap.wrapS=noiseMap.wrapT=T.RepeatWrapping
noiseMap.magFilter=noiseMap.minFilter=T.LinearFilter
noiseMap.needsUpdate=true
const lead=126
const uniforms={}
const contact=new T.Vector4(0,0,-10,0)
for(const [key,value] of Object.entries({lead,contact,pulse:new T.Vector3(),viewSide:1,portalSign:1,noiseMap,street:frame.texture,tunnel:target.texture,resolution:new T.Vector2(),
  collapse:-1,t:0,absorption:0,world:0,flight:0,crossing:-10,rush:0,impact:0,gust:0,shellFade:1})) uniforms[key]={value}

function material(fragmentShader,options={}){
  return new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader,...options})
}

const dome=new T.Mesh(new T.SphereGeometry(160,48,32),material(sky,{side:T.BackSide,depthWrite:false}))
dome.renderOrder=-1
scene.add(dome)
const city=new T.Group(),canyon=new T.Group()
scene.add(city,canyon)
createCity(city,material)
createCanyon(canyon,material)
const skies=[dome.material,material(sunset,{side:T.BackSide,depthWrite:false})]

const eye=2.17
const portal=new T.Group()
portal.position.y=eye
scene.add(portal)
const wind=createWind(portal,uniforms,eye)
const disc=new T.Mesh(new T.PlaneGeometry(8,8),material(mouth,{
  side:T.DoubleSide,transparent:true,premultipliedAlpha:true,depthWrite:false
}))
disc.renderOrder=1
portal.add(disc)

// A single asymmetric funnel trails away from the aperture.
const profile=[]
for(let i=0;i<=100;i++){
  const u=i/100
  profile.push(new T.Vector2(.055+1.96*(1-u)**1.37,-3.45*u))
}
const deformation=common+`
vec3 deform(vec3 p){
  float u=max(0.,-p.z/3.45);
  float a=atan(p.y,p.x);
  float wave=sin(3.*a+2.*t-9.*u)+.58*sin(7.*a-3.*t-12.*u);
  p.xy*=1.+(.05+.065*u)*wave+.095*sin(18.*u-6.*t)*u;
  p.xy+=u*u*vec2(.52*sin(2.4*t-5.*u),.42*cos(3.1*t-6.*u));
  p.z+=.13*wave*(1.-u)+u*(.29*sin(2.1*t)+.18*gust);
  float strain=lipMotion(p.xy*vec2(portalSign,1.),u*.37);
  p.xy*=1.+strain;
  p.z+=strain*1.35;
  return p;
}`
const collar=new T.LatheGeometry(profile,144)
collar.rotateX(Math.PI/2)
const shell=new T.Mesh(collar,material(throat,{
  side:T.DoubleSide,transparent:true,depthWrite:false,
  vertexShader:deformation+`
    varying vec3 shell;
    void main(){
      shell=position;
      vec3 p=deform(position);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`
}))
shell.renderOrder=0
portal.add(shell)

// Some arcs skim the lip while others spiral down the entire cone.
const strands=new T.PlaneGeometry(1,1,240,1)
const ribbons=new T.InstancedMesh(strands,material(common+`
varying vec2 v;
void main(){
  float x=abs(v.y*2.-1.);
  float light=(.07+.76*pow(1.-x,8.))*sin(v.x*3.14159);
  gl_FragColor=vec4(tint(vec3(.35,.85,1.)),light*shellFade);
}`,{transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:deformation+`
  varying vec2 v;
  void main(){
    v=uv;
    float k=float(gl_InstanceID);
    float u=k<9.?0.:uv.x;
    float a=uv.x*(4.6+7.*u)+k*2.4-t*(1.55+.065*k);
    float r=.09+1.94*pow(1.-u,1.37);
    r+=(.11*sin(5.*a-k-t*2.)+.26*(uv.x-.5))*(1.-u);
    vec3 p=vec3(cos(a),sin(a),0.)*(r+position.y*.126);
    p.z=-3.45*u+.16*sin(a*2.+t+k)*(1.-u)+.085*position.y;
    p=deform(p);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`}),16)
ribbons.frustumCulled=false
ribbons.renderOrder=0
portal.add(ribbons)

// The camera and the tunnel share a centerline with straight ends.
const smooth=T.MathUtils.smoothstep
// Keep the existing path from the middle onward, extending it toward the entrance.
const flightTime=2.85*(42+lead)/70
const initialSpeed=17
function path(d){
  if(d<0){
    const w=smooth(d,-lead,-lead+7)*(1-smooth(d,-9,0))
    return new T.Vector3(.93*w*Math.sin(d*.26),.54*w*Math.sin(d*.31),-d)
  }
  const w=smooth(d,2,12)*(1-smooth(d,29,40))
  return new T.Vector3(1.01*w*Math.sin(d*.196),.55*w*Math.cos(d*.184),-d)
}
const baseDistance=initialSpeed*flightTime
const extraDistance=42+lead-baseDistance
function flightDistance(u){
  return -lead+baseDistance*u+extraDistance*u**2.45
}
// Open the middle into a wider chamber before the final acceleration.
function chamber(d){
  return smooth(d,-94,-69)*(1-smooth(d,-54,-25))
}
for(const [index,when] of gateTimes.entries()){
  const gate=new T.Mesh(new T.PlaneGeometry(2.6,2.6),material(threshold,{
    uniforms:{...uniforms,when:{value:when},gateIndex:{value:index}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 radial;
      void main(){
        radial=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`
  }))
  const distance=flightDistance(1+when/flightTime)
  gate.position.copy(path(distance))
  gate.scale.setScalar(1+.76*chamber(distance))
  gate.renderOrder=2
  tunnel.add(gate)
}
const rings=[]
for(let i=-lead*10;i<=420;i++){
  const d=i*.1
  // The wide mouths taper down to a long, narrow throat.
  const radius=1.16+1.38*chamber(d)+.84*Math.exp(-(d+lead)*.43)+3.3*Math.exp((d-42)*.29)
  rings.push(new T.Vector2(radius,-d))
}
const tube=new T.LatheGeometry(rings,96)
tube.rotateX(Math.PI/2)
const positions=tube.attributes.position
tube.setAttribute('localPoint',positions.clone())
for(let i=0;i<positions.count;i++){
  const offset=path(-positions.getZ(i))
  positions.setXY(i,positions.getX(i)+offset.x,positions.getY(i)+offset.y)
}
tunnel.add(new T.Mesh(tube,material(funnel,{side:T.DoubleSide,transparent:true,forceSinglePass:true,vertexShader:common+`
  attribute vec3 localPoint;

  varying vec3 pos;
  void main(){
    pos=localPoint;
    vec3 p=position;
    float a=atan(pos.y,pos.x);
    float wave=.044*sin(a*2.+pos.z*.68-t)+.023*sin(3.*a+pos.z*.5+t*.6);
    float z=-pos.z;
    float pinch=exp(-.26*(z-34.)*(z-34.));
    float flex=.065*sin(3.*a+z*.87-t*2.)+.07*sin(1.7*z+t*3.+a);
    p.xy+=pos.xy*(wave+flex*(.33+.67*rush)-.26*pinch)*smoothstep(0.,3.,z+lead)*smoothstep(0.,3.,42.-z);
    float delay=(z+lead)*.057;
    if(delay<1.){
      float response=lipMotion(pos.xy*vec2(viewSide,1.),delay);
      p.xy+=pos.xy*response*(1.-smoothstep(.15,1.,delay));
    }
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }` })))

// Twisted sheets inside the chamber give the walls a second layer of parallax.
const stream=new T.PlaneGeometry(1,1,420,1)
const spine=stream.attributes.position
for(let i=0;i<spine.count;i++){
  const d=-94+69*stream.attributes.uv.getX(i)
  const center=path(d)
  spine.setXYZ(i,center.x,center.y,-d)
}
const currents=new T.InstancedMesh(stream,material(common+`
  varying vec2 v;
  varying float phase;
  void main(){
    float x=abs(2.*v.y-1.+.29*sin(phase*6.)+.14*sin(phase*17.));
    float glow=exp(-x*4.)+.64*exp(-x*38.);
    float spark=pow(.5+.5*cos(phase*2.-t*5.),5.);
    vec3 col=mix(vec3(.045,.37,.64),vec3(.39,1.,.84),spark);
    gl_FragColor=vec4(col,glow*smoothstep(0.,.21,min(v.x,1.-v.x)));
  }`,{side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  vertexShader:common+`
    varying vec2 v;
    varying float phase;
    void main(){
      v=uv;
      float k=float(gl_InstanceID);
      vec3 p=position;
      phase=p.z*.43+k*3.1+t*.68;
      float angle=k*2.094+p.z*.22+.26*sin(phase)+t*.51+(uv.y-.5)*.49;
      float r=1.46+.19*sin(phase*1.6)+.17*uv.y;
      p.xy+=r*vec2(cos(angle),sin(angle));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`}),3)
currents.renderOrder=1
currents.frustumCulled=false
tunnel.add(currents)

// The far mouth acts as a curved lens onto the destination street.
const windowMesh=new T.Mesh(new T.PlaneGeometry(10,10),material(common+`
  uniform sampler2D tunnel;
  uniform vec2 resolution;
  varying vec2 aperture;
  void main(){
    vec2 uv=gl_FragCoord.xy/resolution;
    float r=length(aperture);
    float fade=smoothstep(1.,15.,cameraPosition.z+42.);
    vec2 lensed=.5+aperture*vec2(resolution.y/resolution.x,1.)*(.23+.24*r*r);
    vec3 street=texture2D(tunnel,mix(uv,lensed,fade)).rgb;
    gl_FragColor=vec4(street*(1.-fade*.45),1.);
  }`,{vertexShader:`
    varying vec2 aperture;
    void main(){
      aperture=position.xy*.224;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`}))
windowMesh.position.z=-42.01
tunnel.add(windowMesh)

function sparks(inside){
  const count=inside?850:880
  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  geometry.instanceCount=count
  const seeds=Float32Array.from({length:count*4},()=>Math.random())
  geometry.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4))
  const centers=[]
  for(let i=0;i<count;i++) centers.push(...path(seeds[i*4]*(42+lead)-lead).toArray())
  geometry.setAttribute('center',new T.InstancedBufferAttribute(new Float32Array(centers),3))
  const particles=new T.Mesh(geometry,material(common+`
    varying float power;
    varying vec2 local;
    void main(){
      float f=max(0.,1.-length(local));
      #if INSIDE
        f*=1.13;
      #endif
      gl_FragColor=vec4(tint(vec3(.58,.88,1.))+flight*.6,f*f*power*1.65);
    }`,{transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
    defines:{INSIDE:inside?1:0},vertexShader:common+`
    attribute vec4 seed;
    attribute vec3 center;
    varying float power;
    varying vec2 local;
    void main(){
      local=position.xy;
      float age=fract(seed.x+t*(.15+.19*seed.z));
      float angle=seed.y*6.283-age*age*6.7;
      vec2 dir=vec2(cos(angle),sin(angle));
      float radius=(1.-age*age)*(2.2+seed.w*2.);
      vec3 p=vec3(dir*radius,(.23+seed.z*3.)*(1.-age*age));
      float size=.004+pow(seed.w,4.)*.013;
      power=sin(age*3.14159)*(.35+seed.z);
      #if INSIDE
        float a=seed.z*6.283+t*(.4+seed.y);
        p=center;
        p.xy+=rot(a)*vec2(.87+.53*seed.w,position.y*(.003+.005*seed.y));
        if(seed.y<.69){
          // Small billboards form a cloud between the long velocity streaks.
          float size=.003+.011*seed.z*seed.z;
          p.xy+=position.xy*size;
          p.z+=.51*sin(seed.y*42.+t*3.);
        }else{
          p.z+=position.x*(.025+(.08+.94*rush)*seed.w)+.44*sin(seed.y*42.+t*4.);
        }
        p.xy*=1.+.42*smoothstep(36.,42.,-cameraPosition.z);
        vec4 clip=projectionMatrix*modelViewMatrix*vec4(p,1.);
        float radiusOnScreen=length(clip.xy/max(clip.w,.01));
        float visibility=smoothstep(.33,.86,radiusOnScreen)*smoothstep(.1,.85,clip.w);
        power=.65*flight*(.46+seed.y+.22*impact)*visibility;
      #else
        p.xy+=rot(angle)*vec2(position.y,position.x*(1.+seed.z*3.))*size;
        p.z+=position.y*size;
      #endif
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`}))
  particles.renderOrder=4
  particles.frustumCulled=false
  return particles
}
portal.add(sparks(false))
tunnel.add(sparks(true))

const glow=createGlow(renderer,uniforms,type)
uniforms.frame={value:frame.texture}
const lens=new T.Mesh(new T.PlaneGeometry(2,2),material(velocityLens,{
  depthTest:false,depthWrite:false,vertexShader:`
    varying vec2 v;
    void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}
  `
}))
lens.frustumCulled=false

function resize(){
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5,1800/innerWidth))
  renderer.setSize(innerWidth,innerHeight)
  renderer.getDrawingBufferSize(uniforms.resolution.value)
  target.setSize(canvas.width,canvas.height)
  frame.setSize(canvas.width,canvas.height)
}
resize()
addEventListener('resize',resize)
document.querySelector('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()

const player=new T.Vector3(0,eye,Math.max(4.95,3.8/camera.aspect))
const velocity=new T.Vector3(), stick=new T.Vector2()
const keys=new Set()
let death=-1
let yaw=0,pitch=0,trip=null,world=0,walk=Math.PI/2,stride=0
addEventListener('keydown',e=>keys.add(e.code))
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{keys.clear();stick.set(0,0)})
function look(x,y){
  if(trip || death>=0)return
  yaw-=x*.0026
  pitch=T.MathUtils.clamp(pitch-y*.0026,-1.47,1.47)
}
let drag=null
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false}
}
canvas.onpointermove=e=>{
  if(document.pointerLockElement===canvas) look(e.movementX,e.movementY)
  else if(drag?.id===e.pointerId){
    look(e.clientX-drag.x,e.clientY-drag.y)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:true}
  }
}
canvas.onpointerup=e=>{
  if(!drag?.moved){
    const locked=document.pointerLockElement===canvas
    const pointer=locked?new T.Vector2():new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)
    crates.interact(pointer)
    if(e.pointerType==='mouse'&&!locked)canvas.requestPointerLock?.()
  }
  drag=null
}
canvas.onpointercancel=()=>drag=null
const crates=createCrates(scene,tunnel,camera,uniforms,path,eye,velocity)
const pad=document.querySelector('#pad')
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pad.onpointermove(e)}
pad.onpointermove=e=>{
  if(!pad.hasPointerCapture(e.pointerId))return
  const b=pad.getBoundingClientRect()
  stick.set(e.clientX-b.x-b.width/2,e.clientY-b.y-b.height/2).clampLength(0,34)
  pad.firstElementChild.style.transform='translate('+stick.x+'px,'+stick.y+'px)'
}
pad.onlostpointercapture=()=>{stick.set(0,0);pad.firstElementChild.style.transform=''}
const pressed=(...codes)=>Number(codes.some(c=>keys.has(c)))
function move(dt){
  yaw+=dt*1.95*(pressed('ArrowLeft')-pressed('ArrowRight'))
  const input=new T.Vector3(pressed('KeyD')-pressed('KeyA','KeyQ')+stick.x/34,0,
    pressed('KeyS','ArrowDown')-pressed('KeyW','KeyZ','ArrowUp')+stick.y/34)
  input.clampLength(0,1).multiplyScalar(pressed('ShiftLeft','ShiftRight')?7.2:4.45)
  input.applyAxisAngle(new T.Vector3(0,1,0),yaw)
  velocity.lerp(input,1-Math.exp(-12*dt))
  const side=Math.sign(player.z)||1
  const outside=Math.abs(player.x)>=1.65
  const x=player.x,z=player.z
  player.addScaledVector(velocity,dt)
  player.y=0
  player.x=T.MathUtils.clamp(player.x,-6.18,6.18)
  player.z=T.MathUtils.clamp(player.z,-32,32)
  const pace=dt>0?Math.hypot(player.x-x,player.z-z)/dt:0
  const lastStep=Math.floor(walk/Math.PI)
  walk+=pace*dt*(1.59-.079*pace)
  const beat=Math.floor(walk/Math.PI)
  if(beat!==lastStep && pace>.35)footstep(beat%2?1:-1,pace,world)
  stride+=((.7+.3*pace/4.45)*smooth(pace,0,4.45)-stride)*(1-Math.exp(-11*dt))
  player.y=eye-stride*(.043*Math.cos(2*walk)+.009*Math.cos(4*walk))
  if(side!==(world?-1:1)){
    if(touchesBack(player,eye,world,.28) || (side*player.z<=0 && Math.abs(player.x)<2)){
      death=0
      document.body.classList.add('flying')
      walk=Math.PI/2
      stride=0
      velocity.set(0,0,0)
      shearSound(true)
    }
    return
  }
  const speed=-side*velocity.z
  const gap=Math.max(0,side*player.z)
  const entryTime=2*gap/(initialSpeed+Math.max(0,speed))
  const projectedX=player.x+velocity.x*entryTime
  const approaching=speed>.25 && gap<2.22 && Math.abs(projectedX)<1.52
  if(approaching || (gap<.36 && Math.abs(player.x)<1.65 && (outside||speed>0))){
    const facing=side===1?0:Math.PI
    const turn=Math.atan2(Math.sin(yaw-facing),Math.cos(yaw-facing))
    trip={s:0,side,from:player.clone(),turn,pitch,entryTime,speed,lateral:velocity.x}
    document.body.classList.add('flying')
    walk=Math.PI/2
    stride=0
    velocity.set(0,0,0)
  }
}

// Move from the actual entry pose to the centerline, then coast out facing forward.
function transit(dt){
  trip.s+=dt
  const {s,side,from,turn,entryTime}=trip
  const align=smooth(s,0,entryTime+.21)
  const crossing=s-entryTime-flightTime
  const coast=T.MathUtils.clamp(crossing/1.2,0,1)
  const u=T.MathUtils.clamp((s-entryTime)/flightTime,0,1)
  const exitSpeed=initialSpeed+2.45*extraDistance/flightTime
  // Integrate a short burst of exit velocity over a decelerating run.
  const sprint=6.4
  const burst=1-Math.min(1,coast*1.2/.36)
  const d=flightDistance(u)+(exitSpeed-sprint)*.09*(1-burst**4)
    +sprint*1.2*(coast-coast**3+.5*coast**4)
  const offset=path(d), tangent=path(d+2.55).sub(path(d-.85))
  const roll=Math.sin(u*Math.PI)**2*smooth(s,entryTime,entryTime+.5)
  const inside=s>=entryTime
  const fly=smooth(d+lead,0,3)
  uniforms.flight.value=fly
  uniforms.crossing.value=crossing
  const rush=(.58+.42*u**1.45)*(1-coast)**4*smooth(s,.04,entryTime+.16)
  // The nearest gate drives the same shock on the wall, lens and camera.
  const pulse=uniforms.pulse.value
  pulse.set(0,0,0)
  for(const [i,when] of gateTimes.entries()){
    const age=crossing-when
    if(Math.abs(age)<.2){
      pulse.set(Math.exp(-((age/.071)**2)),i%2?1:-1,age)
      break
    }
  }
  const impact=Math.exp(-((s-.45)**2)*26)+Math.exp(-(crossing**2)*47)
  uniforms.rush.value=rush
  uniforms.impact.value=impact
  const rebound=Math.sin(coast*Math.PI*2)*Math.exp(-coast*4)
  camera.fov=70+38*rush-10*rebound+4*pulse.x
  camera.updateProjectionMatrix()
  yaw=(side===1?0:Math.PI)+turn*(1-align)-Math.atan2(tangent.x,-tangent.z)*.72
  pitch=trip.pitch*(1-align)+Math.atan2(tangent.y,-tangent.z)*.69
  // Continue the approach velocity and pull toward the axis across the seam.
  const settle=Math.max(.31,entryTime+.17)
  const blend=smooth(s,0,settle)
  player.x=(from.x+trip.lateral*s)*(1-blend)+offset.x*side
  player.y=eye+(from.y-eye)*(1-blend)+offset.y
  const approach=Math.abs(from.z)-trip.speed*s-.5*(initialSpeed-trip.speed)*s*s/Math.max(.001,entryTime)
  player.z=inside?(42-d)*side:side*Math.max(.015,approach)
  const shake=.003*rush+.006*impact+.006*pulse.x
  camera.rotation.set(pitch+shake*(Math.sin(s*41)+.55*Math.cos(s*63)),
    yaw+shake*(Math.sin(s*47)+.4*Math.sin(s*71)),roll*.12*Math.sin(d*.38)+shake*Math.cos(s*33)+.05*rebound,'YXZ')
  if(crossing>=1.2){
    trip=null
    world=1-world
    // Face the open end toward the landing, keeping the tail behind the player.
    portal.rotation.y=side>0?Math.PI:0
    velocity.set(0,0,0)
    document.querySelector('#number').textContent='WORLD 0'+(world+1)
    document.querySelector('#world').textContent=world?'Sand Arch':'Boreal Street'
    document.body.classList.remove('flying')
  }
  return inside
}

let previous=performance.now()
renderer.autoClear=false
renderer.setAnimationLoop(now=>{
  const dt=T.MathUtils.clamp((now-previous)/1000,0,.1)
  previous=now
  uniforms.t.value=now*.001
  const t=uniforms.t.value
  uniforms.gust.value=.54+.29*Math.sin(t*2.5)+.17*Math.sin(t*5.7)
  uniforms.flight.value=uniforms.rush.value=uniforms.impact.value=0
  uniforms.crossing.value=-10
  const moving=trip===null
  if(death>=0){
    const previousAge=death
    death+=dt
    if(previousAge<.62 && death>=.62){
      player.set(0,eye,(world?-1:1)*Math.max(5.8,3.8/camera.aspect))
      yaw=world?Math.PI:0
      pitch=0
    }
    if(death>=1.35){
      death=-1
      document.body.classList.remove('flying')
    }
  }else if(moving)move(dt)
  uniforms.collapse.value=death
  const side=trip?.side??(player.z>=0?1:-1)
  const inside=trip?transit(moving?0:dt):false
  const proximity=(1-smooth(Math.hypot(player.x,player.z),1,10))*(inside?0:1)
  const streetWorld=inside&&trip?1-world:world
  updateSound(trip?.s??0,uniforms.crossing.value,uniforms.rush.value,uniforms.impact.value,proximity*uniforms.gust.value,streetWorld)
  if(!trip)camera.rotation.set(pitch+.025*crates.recoil(),yaw,-.013*crates.recoil(),'YXZ')
  camera.position.copy(player)
  if(!trip){
    camera.translateX(.047*stride*Math.cos(walk))
    camera.rotateZ(.014*stride*Math.cos(walk+.35))
    camera.rotateX(-.009*stride*Math.cos(2*walk-.48))
  }
  if(death>=0 && death<.62){
    camera.rotateZ(.19*Math.sin(death*13)+.03*Math.sin(death*83))
    camera.rotateX(.05*Math.cos(death*54))
  }
  dome.position.copy(camera.position)
  camera.updateMatrixWorld()
  crates.update(dt,!!trip || inside,streetWorld,death>=0)
  interior.copy(camera)
  interior.position.set(camera.position.x*side,camera.position.y-eye,camera.position.z*side+(inside?-42:lead))
  windowMesh.visible=inside && interior.position.z> -41.99
  uniforms.street.value=inside?target.texture:frame.texture
  if(side<0) interior.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI))
  uniforms.portalSign.value=Math.cos(portal.rotation.y)
  uniforms.viewSide.value=side
  // The rear shell must cover the aperture when viewed from behind.
  shell.renderOrder=side===uniforms.portalSign.value?0:2
  portal.visible=!inside
  if(!inside){
    wind(dt,t,uniforms.gust.value)
    const rear=-player.z*uniforms.portalSign.value
    const clearance=Math.abs(player.x)-2*Math.max(0,1-rear/3.45)**1.37
    uniforms.shellFade.value=1-smooth(rear,0,.7)*(1-smooth(rear,3.55,4.55))*(1-smooth(clearance,.38,1.5))*.22
  }
  uniforms.world.value=world
  if(!inside && new T.Frustum().setFromProjectionMatrix(
    camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse)
  ).intersectsSphere(new T.Sphere(portal.position,4))){
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(tunnel,interior)
    renderer.setRenderTarget(null)
  }
  if(inside){
    const remaining=42+interior.position.z
    camera.position.z=side*(remaining>0?5*Math.tanh(remaining/5):remaining)
    for(const {at,force,foot} of footfalls){
      const age=uniforms.crossing.value-at
      const weight=force*(1-smooth(Math.abs(age-.045),0,age<.045 ? .135 : .19))
      camera.position.y-=.28*weight
      camera.position.x+=side*foot*.12*weight
      camera.rotateX(-.115*weight)
      camera.rotateZ(foot*.083*weight)
    }
    dome.position.copy(camera.position)
  }
  renderer.setRenderTarget(windowMesh.visible?target:frame)
  city.visible=streetWorld===0
  canyon.visible=!city.visible
  dome.material=skies[streetWorld]
  uniforms.world.value=streetWorld
  renderer.clear()
  renderer.render(scene,camera)
  if(windowMesh.visible){
    uniforms.world.value=world
    renderer.setRenderTarget(frame)
    renderer.clear()
    renderer.render(tunnel,interior)
  }
  uniforms.world.value=world
  glow(frame,camera)
  renderer.setRenderTarget(null)
  renderer.render(lens,camera)
})
