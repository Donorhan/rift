import * as T from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js'
import {common} from './shaders.js'

const air=common+`
varying vec3 point;
const vec3 sun=vec3(.22,.21,-1.);
vec3 haze(vec3 col){
  vec3 ray=point-cameraPosition;
  float glow=pow(max(0.,dot(normalize(ray),normalize(sun))),8.);
  vec3 dust=mix(vec3(.74,.39,.33),vec3(1.,.66,.35),glow);
  return mix(col,dust,1.-exp(-length(ray)*.012));
}`

export const sunset=air+`
void main(){
  vec3 d=normalize(point-cameraPosition);
  float h=max(.001,d.y);
  float r=distance(d,normalize(sun));
  vec3 sky=mix(vec3(1.,.52,.23),vec3(.15,.29,.49),smoothstep(.02,.72,h));
  vec2 uv=d.xz/(h+.09);
  float cloud=fbm(uv*vec2(1.6,6.)+t*.009);
  sky=mix(sky,vec3(1.,.7,.5),smoothstep(.48,.78,cloud)*.64);
  sky+=vec3(1.,.67,.22)*(.48*exp(-r*4.)+.7*exp(-r*14.));
  sky+=vec3(3.,2.8,1.9)*(1.-smoothstep(.058,.061,r));
  gl_FragColor=vec4(sky,1.);
}`

const sand=air+`
uniform float shadow;
void main(){
  vec2 p=point.xz;
  float grain=noise2(p*190.);
  float drift=fbm(p*.34);
  float ridge=sin(21.*p.y+8.*p.x+drift*23.);
  float ripple=ridge*(1.-smoothstep(.08,.6,fwidth(p.y)));
  vec3 col=mix(vec3(.53,.225,.13),vec3(1.,.68,.37),drift);
  col*=.84+.21*grain+.07*ripple+.16*noise2(p*14.);
  col*=mix(vec3(1.),vec3(.42,.43,.63),shadow);
  col+=vec3(1.,.44,.09)*exp(-length(p)*.49)*(.65+.4*grain);
  gl_FragColor=vec4(haze(col),1.);
}`

const stone=air+`
void main(){
  vec3 n=normalize(cross(dFdx(point),dFdy(point)));
  vec2 p=vec2(point.x+.71*point.z,point.y);
  float strata=p.y+.14*sin(p.x*.62)+.48*fbm(p*.43);
  float bands=fbm(vec2(p.x*.14,strata*3.));
  float cracks=fbm(p*vec2(3.2,.37));
  float light=max(0.,dot(n,normalize(sun)));
  float dust=smoothstep(.35,.91,n.y);
  vec3 col=mix(vec3(.22,.082,.09),vec3(.59,.22,.11),bands);
  col+=vec3(.91,.42,.14)*light+vec3(.34,.21,.11)*dust;
  col*=.47+.54*cracks+.34*bands+.15*noise2(p*38.);
  col*=.61+.39*smoothstep(-.2,2.,point.y);
  gl_FragColor=vec4(haze(col),1.);
}`

export function createCanyon(group,material){
  const ground=material(sand)
  ground.uniforms={...ground.uniforms,shadow:{value:0}}
  const floor=new T.Mesh(new T.PlaneGeometry(390,390),ground)
  floor.rotation.x=-Math.PI/2
  group.add(floor)

  // Sweep irregular horizontal contours into buttes, talus and a sandstone bridge.
  const vertices=[],indices=[]
  let seed=729
  function random(){
    seed=seed*16807%2147483647
    return seed/2147483647
  }
  const {sin,cos,PI}=Math
  function sweep(rows,sides,sample){
    for(let i=0;i<=rows;i++){
      const start=vertices.length/3
      for(let j=0;j<sides;j++){
        vertices.push(...sample(i/rows,j*2*PI/sides))
        if(!i)continue
        const a=start+j,b=start+(j+1)%sides
        indices.push(a,b,a-sides,b,b-sides,a-sides)
      }
    }
  }
  function mesa(x,z,r,h,rows=22,sides=23){
    const shift=random()*12
    sweep(rows,sides,(u,a)=>{
      const cuts=.09*sin(a*5+shift)+.07*sin(a*9+u*2)+.04*sin(32*u+shift)
      const width=r*(.74+.49*Math.exp(-u*6)+cuts+.07*random())*(u===1?0:1)
      return [x+cos(a)*width,h*(u*1.08-.07+.025*sin(3*a+shift)),z+sin(a)*width*1.21]
    })
  }
  for(const sign of [-1,1]){
    for(let i=0;i<18;i++){
      const r=3+random()*9
      mesa(sign*(10+1.4*r+random()*16),i*9-78,r,6+random()*23)
    }
    for(let i=-6;i<=6;i++)mesa(i*13,sign*(85+random()*16),7+random()*11,5+random()*10)
    for(let i=0;i<10;i++)mesa(sign*(10+random()*4),random()*90-45,1+random()*2,1+random()*5)
    for(let i=0;i<430;i++){
      const r=.035+random()**4*.62
      mesa(sign*(3+random()*12+3*r),random()*84-42,r,r*(.5+random()),4,7)
    }
  }
  sweep(92,30,(u,a)=>{
    const angle=u*PI
    const width=2.1+3.9*cos(angle)**4+.32*sin(u*39)+.24*sin(a*5+u*19)+random()*.32
    return [1+(15+width*cos(a))*cos(angle),-1+(14+width*cos(a))*sin(angle)+.68*sin(u*14),
      -34+4*cos(angle)+width*1.3*sin(a)]
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setIndex(indices)
  group.add(new T.Mesh(geometry,material(stone,{side:T.DoubleSide})))
  // Project the silhouettes onto the level sand, using the same sun as the sky.
  const shade=material(sand,{side:T.DoubleSide,vertexShader:air+`
    void main(){
      point=position-sun*position.y/sun.y;
      point.y=.004;
      gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
    }`})
  shade.uniforms={...shade.uniforms,shadow:{value:1}}
  const shadows=new T.Mesh(geometry,shade)
  shadows.frustumCulled=false
  group.add(shadows)
}
