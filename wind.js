import * as T from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js'
import {common} from './shaders.js'

// Local coordinates relative to the aperture. Drag couples each body to the
// rotating air, with a slower response for paper scraps than for spray.
export function createWind(portal,uniforms,eye){
  const count=600, papers=38
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      varying float glint;
      varying float spray;
      void main(){
        spray=step(${papers}.0,float(gl_InstanceID));
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        vec4 p=instanceMatrix*vec4(position,1.);
        glint=max(0.,dot(n,normalize(vec3(0.,1.,0.)-p.xyz)));
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader:common+`
      varying float glint;
      varying float spray;
      void main(){
        vec3 paper=vec3(.31,.36,.46)+vec3(.19,.42,.71)*pow(glint,2.);
        vec3 drop=vec3(.26,.64,.98)+glint*.5;
        gl_FragColor=vec4(tint(mix(paper,drop,spray)),mix(1.,.51,spray));
      }`
  }),count)
  mesh.frustumCulled=false
  mesh.renderOrder=5
  portal.add(mesh)
  const transform=new T.Object3D()
  const up=new T.Vector3(0,1,0), direction=new T.Vector3()
  function spawn(b){
    const a=Math.random()*Math.PI*2
    const radius=2.2+Math.random()*5.4
    b.p.set(Math.sin(a)*radius,-eye,Math.cos(a)*radius)
    b.v.set(0,0,0)
    b.spin=Math.random()*6.28
    b.size=b.paper ? .054+.102*Math.random() : .005+.012*Math.random()
    b.age=0
    return b
  }
  const bodies=Array.from({length:count},(_,i)=>spawn({
    paper:i<papers,p:new T.Vector3(),v:new T.Vector3()
  }))

  function integrate(dt,t,gust){
    for(const b of bodies){
      const {p,v,paper}=b
      const r=p.length()
      if(r<.46 || b.age>6){spawn(b);continue}
      const pull=(2.7+2.6*gust)/(r+.65)
      const swirl=(2.8+1.9*gust)/(r+.95)
      const drag=paper?3.5:7
      const lift=(paper?1.7:3.3)*Math.exp(-b.age*2)
      const eddy=Math.sin(t*5+p.z*1.6+b.spin)
      v.x+=drag*(-p.x*pull+p.y*swirl+.45*eddy-v.x)*dt
      v.y+=drag*(-p.y*pull-p.x*swirl+lift-v.y)*dt
      v.z+=drag*(-p.z*pull*1.3+.34*eddy-v.z)*dt
      v.y-=(paper?3.5:1.8)*dt
      p.addScaledVector(v,dt)
      if(p.y< -eye){p.y=-eye;v.y=Math.abs(v.y)*.33}
      b.age+=dt
    }
  }
  for(let i=0;i<120;i++)integrate(1/40,i/40,.55)
  return (dt,t,gust)=>{
    const steps=Math.ceil(dt*60)
    for(let i=0;i<steps;i++)integrate(dt/steps,t,gust)
    for(let i=0;i<count;i++){
      const {p,v,size,paper,spin,age}=bodies[i]
      const s=size*Math.min(1,age*4,T.MathUtils.smoothstep(p.length(),.46,1.3))
      transform.position.copy(p)
      if(paper){
        transform.rotation.set(t*3+spin,spin+t*5,age*4)
        transform.scale.set(s,s*.047,s*1.46)
      }else{
        transform.quaternion.setFromUnitVectors(up,direction.copy(v).normalize())
        transform.scale.set(s,s*(1+v.length()*.95),s)
      }
      transform.updateMatrix()
      mesh.setMatrixAt(i,transform.matrix)
    }
    mesh.instanceMatrix.needsUpdate=true
  }
}
