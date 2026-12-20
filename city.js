import * as T from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js'
import {common} from './shaders.js'

const haze=common+`
varying vec3 point;
vec3 fog(vec3 col){
  float distanceToEye=length(point-cameraPosition);
  vec3 air=mix(vec3(.26,.35,.55),vec3(.69,.33,.23),world);
  return mix(col,air,1.-exp(-distanceToEye*.0105));
}`

const road=haze+`
void main(){
  vec2 p=point.xz;
  vec3 ray=normalize(point-cameraPosition);
  float grain=noise2(p*110.);
  float rough=fbm(p*vec2(4.,24.))-.5;
  float puddle=smoothstep(.22,.62,fbm(p*1.3));
  vec3 col=vec3(.029,.039,.059)*(.48+grain);
  float x=abs(p.x);
  float line=1.-smoothstep(.043,.058,abs(x-.115));
  float stripe=step(.49,fract(p.x*.92))*step(x,5.75)*step(abs(abs(p.y)-6.),1.16);
  vec3 paint=vec3(.66,.43,.09)*line*step(7.5,abs(p.y));
  paint+=vec3(.5,.52,.56)*max(stripe,step(abs(x-5.68),.054));
  col+=paint*(.48+rough)*smoothstep(.06,.3,grain);
  vec3 reflectRay=reflect(ray,vec3(0.,1.,0.));
  vec3 hit=point+reflectRay*(2.17/max(.01,reflectRay.y));
  float wet=.42+.65*puddle;
  float spec=length(normalize(vec3(0.,-2.17,0.)-point)-ray);
  float halo=exp(-length(p)*.41);
  float ripple=abs(spec-.49+rough*.61);
  col+=tint(vec3(.035,.39,1.)*(halo*(.48+rough)+exp(-ripple*8.)*wet*.82));
  col+=vec3(.58,.93,1.)*exp(-ripple*36.)*wet*(.42+rough);
  vec2 lamp=vec2(5.9,mod(p.y+12.,14.)-7.);
  // Mirror the circular opening at the point where the reflected ray meets it.
  float z=-point.z/(reflectRay.z+.00001);
  vec2 mirror=(point+reflectRay*z).xy-vec2(0.,2.17);
  float ring=abs(length(mirror)-2.+rough*.97);
  if(z>0.)col+=tint(vec3(.09,.49,1.))*wet*(.21+grain)*exp(-ring*2.7)*exp(-z*.09);
  float lampDist=length(vec2(x-lamp.x,lamp.y));
  col+=vec3(.33,.19,.09)*exp(-lampDist*.49)*(.65+rough);
  vec2 image=(hit.xz-p)*2.4+p;
  float streak=abs(abs(image.x)-5.9+rough*3.);
  float light=exp(-streak*1.9-abs(mod(image.y+12.,14.)-7.)*.28);
  col+=vec3(1.,.61,.3)*light*wet;
  col+=vec3(.16,.18,.27)*pow(1.+ray.y,5.)*wet;
  gl_FragColor=vec4(fog(col),1.);
}`

const buildings=haze+`
void main(){
  vec3 n=normalize(cross(dFdx(point),dFdy(point)));
  vec2 uv=vec2(abs(n.x)>.5?point.z:point.x,point.y-4.);
  vec2 st=uv/vec2(2.55,3.2);
  vec2 id=floor(st);
  vec2 q=fract(st);
  float rand=noise2(id+floor(point.xz*.011)*38.+.5);
  float lit=smoothstep(.59,.67,rand);
  float edge=min(min(q.x,1.-q.x),min(q.y,1.-q.y));
  vec3 col=vec3(.058,.068,.099)*(.64+.62*noise2(uv*16.));
  col*=.52+.48*step(.024,fract(uv.y*3.));
  col+=vec3(.054,.065,.09)*step(q.y,.06);
  if(edge>.135){
    vec3 glass=vec3(.027,.047,.09)+vec3(.06,.09,.16)*q.y;
    vec3 lamp=mix(vec3(1.,.64,.34),vec3(.51,.76,1.),step(.88,rand));
    float blinds=.52+.48*step(.17,fract(uv.y*5.));
    float curtain=.34+.66*step(rand*.43,q.x);
    glass=mix(glass,lamp*blinds*curtain*(.32+.76*q.y),lit);
    if(abs(q.x-.5)<.013 || abs(q.y-.68)<.012)glass*=.14;
    col=mix(vec3(.016,.022,.042),glass,smoothstep(.16,.19,edge));
  }
  if(point.y<4.){
    vec2 grid=fract(uv*vec2(.72,.31));
    float pane=step(.07,grid.x)*step(.42,point.y)*step(point.y,3.18);
    float shop=noise2(vec2(floor(uv.x/9.)+51.5,sign(point.x)+21.5));
    vec3 interior=mix(vec3(.13,.21,.3),vec3(.95,.56,.27),shop);
    col=mix(vec3(.037,.042,.063),interior*(.18+.79*shop)*(.32+grid.y)*(.66+.51*noise2(uv*vec2(2.,.44))),pane);
    col*=.6+.4*step(.034,grid.y);
    col+=vec3(.67,.54,.35)*step(abs(point.y-3.04),.038);
  }
  col+=tint(vec3(.02,.16,.41))*exp(-length(point.zy-vec2(0.,2.))*.28);
  gl_FragColor=vec4(fog(col),1.);
}`

export function createCity(scene,material){
  const ground=new T.Mesh(new T.PlaneGeometry(340,340),material(road))
  ground.rotation.x=-Math.PI/2
  scene.add(ground)
  const blocks=[], walls=[], bulbs=[]
  function box(x,y,z,w,h,d,color){
    const object=new T.Object3D()
    object.position.set(x,y,z)
    object.scale.set(w,h,d)
    object.updateMatrix()
    const batch=color?blocks:walls
    batch.push({matrix:object.matrix,color})
  }
  const iron=0x141b29
  for(const side of [-1,1]){
    box(side*8,.085,0,3.2,.17,196,0x30374a)
    box(side*6.41,.1,0,.13,.2,196,0x96939a)
    for(let i=-6;i<=6;i++){
      const z=15*i, height=13.6+3.2*((i*i+(side+1)*2)%6)
      const x=side*(9.6+.36*Math.cos(i*13+side))
      box(x+side*7,height/2,z,14,height,14.85)
      box(x+side*5,height+1.35,z+2,6,2.7,7,iron)
      box(x+side*3,height,z,7,.37,15,0x3e4556)
      box(x-side*.46,3.45,z,1.14,.28,14.82,iron)
      for(let j=-1;j<=1;j++){
        box(x-side*.08,1.79,z+5*j,.5,3.4,.48,0x36394a)
        box(x-side*.08,height*.5+2,z+5*j,.33,height-4,.21,0x272d40)
      }
      const lz=i*14-5
      box(side*6.86,2.63,lz,.102,5.26,.102,iron)
      box(side*6.86,.52,lz,.26,1.04,.26,iron)
      box(side*6.43,5.26,lz,1.04,.09,.1,iron)
      box(side*5.9,5.19,lz,.87,.17,.41,iron)
      box(side*5.9,5.08,lz,.8,.07,.37,0xffe6bc)
      bulbs.push([side*5.9,5.04,lz])
      for(let j=0;j<4;j++){
        box(side*6.63,.48,lz+2+j*3,.13,.88,.13,iron)
        box(side*6.63,.82,lz+2+j*3,.14,.08,.14,0xc0ad81)
      }
    }
    for(let i=-5;i<=5;i++){
      const height=26+Math.random()*54
      box(i*9,height/2,side*(105+Math.random()*18),9,height,9)
    }
  }
  // Batch architecture and street furniture separately.
  for(const batch of [walls,blocks]){
    const mat=batch===walls?material(buildings):material(haze+`
      varying vec3 paint;
      void main(){gl_FragColor=vec4(fog(paint),1.);}
    `,{vertexShader:`
      varying vec3 point,paint;
      void main(){
        point=(instanceMatrix*vec4(position,1.)).xyz;
        paint=instanceColor*(.5+.5*max(0.,normal.y));
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`})
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),mat,batch.length)
    batch.forEach(({matrix,color},i)=>{
      mesh.setMatrixAt(i,matrix)
      if(color)mesh.setColorAt(i,new T.Color(color).convertLinearToSRGB())
    })
    scene.add(mesh)
  }
  const lamp=material(`
    varying vec2 v;
    void main(){
      float r=length(v);
      vec3 col=vec3(1.,.59,.23)*(exp(-6.*r)*.58+exp(-32.*r)*4.);
      col+=vec3(1.,.84,.5)*exp(-abs(v.y)*94.-abs(v.x)*5.);
      gl_FragColor=vec4(col,1.-smoothstep(.65,1.,r));
    }`,{transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:`
      varying vec2 v;
      void main(){
        v=position.xy;
        vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
        p.xy+=position.xy*2.35;
        gl_Position=projectionMatrix*p;
      }`})
  const plane=new T.PlaneGeometry(2,2)
  for(const xyz of bulbs){
    const light=new T.Mesh(plane,lamp)
    light.position.set(...xyz)
    scene.add(light)
  }
}
