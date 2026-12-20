import * as T from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js'
import {touchesBack} from './portal.js'
import {crateSound,shearSound} from './audio.js'

function panelTexture(){
  const c=document.createElement('canvas')
  c.width=c.height=512
  const g=c.getContext('2d')
  function rect(color,x,y,w,h){
    g.fillStyle=color
    g.fillRect(x,y,w,h)
  }
  rect('#111825',0,0,512,512)
  rect('#88909a',10,10,492,492)
  rect('#283348',15,15,482,482)
  rect('#101823',37,37,438,438)
  rect('#b26e34',48,48,416,416)
  rect('#e6a054',55,55,402,402)
  for(let i=0;i<5;i++){
    rect('#86502f',132,85+i*72,248,13)
    rect('#f1bd76',132,98+i*72,248,5)
  }
  for(const x of [65,391]){
    rect('#161e2d',x,0,56,512)
    rect('#536373',x+5,0,46,512)
    rect('#263041',x+12,0,32,512)
    for(const y of [26,456]){
      rect('#abb4be',x-4,y,64,30)
      rect('#111926',x+5,y+5,46,20)
    }
  }
  rect('#1a2331',147,153,218,162)
  rect('#ebe8d8',158,164,196,140)
  g.fillStyle='#192031'
  g.font='900 57px monospace'
  g.fillText('R–07',184,230)
  for(let i=0;i<40;i++)rect('#192031',175+i*4,247,i%3+1,36)
  const map=new T.CanvasTexture(c)
  map.anisotropy=4
  return map
}

export function createCrates(scene,tunnel,camera,uniforms,path,eye,playerVelocity){
  const panel=panelTexture()
  const geometry=new T.BoxGeometry(.94,.94,.94)
  const center=new T.Vector3(0,eye,0)
  const action=document.querySelector('#action')
  const ray=new T.Raycaster()
  let held=null,nearest=null,active=true,releaseAge=1
  const crates=[[-2.65,1.33],[2.65,1.33],[-3.4,-3.6],[3.4,-3.6]].map(([x,z],index)=>{
    const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
      uniforms:{panel:{value:panel},world:uniforms.world,focus:{value:0}},
      vertexShader:`
        varying vec2 v;
        varying vec3 n;
        void main(){
          v=uv;
          n=normalize(mat3(modelMatrix)*normal);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D panel;
        uniform float world,focus;
        varying vec2 v;
        varying vec3 n;
        void main(){
          vec3 base=texture2D(panel,v).rgb;
          vec3 light=mix(vec3(.23,.72,1.),vec3(1.,.51,.18),world);
          vec3 color=base*(.55+.36*n.y+.15*n.z)+light*(.14+.15*n.x);
          float edge=min(min(v.x,v.y),min(1.-v.x,1.-v.y));
          gl_FragColor=vec4(color+light*focus*exp(-edge*34.),1.);
        }`
    }))
    const shadow=new T.Mesh(new T.PlaneGeometry(1.7,1.7),new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 v;void main(){gl_FragColor=vec4(0.,0.,.015,.82*(1.-smoothstep(.1,.5,length(v-.5))));}`
    }))
    shadow.rotation.x=-Math.PI/2
    mesh.position.set(x,.47,z)
    mesh.rotation.y=.18*x
    scene.add(mesh,shadow)
    const trace=new T.BufferGeometry()
    const history=new T.BufferAttribute(new Float32Array(24*3),3)
    trace.setAttribute('position',history)
    const trail=new T.Points(trace,new T.ShaderMaterial({
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,
      vertexShader:`
        varying float weight;
        void main(){
          weight=1.-float(gl_VertexID)/24.;
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(185.*weight/max(.1,-p.z),1.,80.);
        }`,
      fragmentShader:`
        varying float weight;
        void main(){
          float f=max(0.,1.-length(gl_PointCoord-.5)*2.);
          gl_FragColor=vec4(.19,.62,1.,weight*f*f*.58);
        }`
    }))
    trail.frustumCulled=false
    trail.renderOrder=5
    scene.add(trail)
    return {mesh,shadow,world:0,lane:Math.sign(x)*(index<2?1:3),trail,history,velocity:new T.Vector3(),spin:new T.Vector3(),state:'rest',age:0}
  })
  function launch(){
    const b=held
    held=null
    b.trail.geometry.setDrawRange(0,0)
    b.boosted=false
    b.state='throw'
    b.age=0
    const direction=camera.getWorldDirection(new T.Vector3())
    const aim=camera.position.clone().addScaledVector(direction,7)
    // The hand pushes forward before release. Aim converges on the reticle.
    b.velocity.copy(aim).sub(b.mesh.position).normalize().multiplyScalar(16)
    b.velocity.add(playerVelocity)
    b.spin.set(-1.85,.88,-.43)
    releaseAge=0
    crateSound('throw')
    document.body.classList.remove('holding')
  }
  function interact(pointer){
    if(!active)return
    if(held){launch();return}
    const available=crates.filter(b=>b.mesh.visible && b.state==='rest' && b.mesh.position.distanceTo(camera.position)<5.8)
    let selected=nearest
    if(pointer){
      ray.setFromCamera(pointer,camera)
      const hit=ray.intersectObjects(available.map(b=>b.mesh),false)[0]
      selected=available.find(b=>b.mesh===hit?.object)
    }
    if(!selected?.mesh.visible || selected.state!=='rest')return
    held=selected
    held.state='held'
    document.body.classList.add('holding')
  }
  action.onclick=()=>interact()
  addEventListener('keydown',e=>{
    if(e.code==='KeyE'&&!e.repeat)interact()
  })
  const up=new T.Vector3(0,1,0)
  const half=.47
  function shatter(b){
    if(held===b){
      held=null
      document.body.classList.remove('holding')
    }
    b.state='breaking'
    b.age=0
    shearSound(false)
    // Separate the box into incandescent splinters, then draw them down the cone.
    const shards=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({
      color:new T.Color(2.7,.48,.12),transparent:true,blending:T.AdditiveBlending,depthWrite:false
    }),64)
    shards.position.copy(b.mesh.position)
    shards.frustumCulled=false
    shards.renderOrder=6
    b.shards=shards
    scene.add(shards)
  }
  function breakApart(b){
    const u=Math.min(1,b.age/.76)
    const {mesh,shards}=b
    const stretch=T.MathUtils.smoothstep(u,0,.32)
    mesh.scale.set(1-stretch,1-stretch,(1+stretch*3)*(1-stretch))
    const piece=new T.Object3D()
    const spread=(.26+1.4*Math.sin(Math.PI*u))*(1-u)
    for(let i=0;i<64;i++){
      piece.position.set(i%4-1.5,Math.floor(i/4)%4-1.5,Math.floor(i/16)-1.5)
      piece.position.applyQuaternion(mesh.quaternion).multiplyScalar(spread)
      piece.position.x-=shards.position.x*u
      piece.position.y+=(eye-shards.position.y)*u
      piece.position.z-=shards.position.z*u*u
      piece.rotation.set(i+u*5,i*6+u*9,u*4)
      piece.scale.set(.074,.064,.33).multiplyScalar(1-u)
      piece.updateMatrix()
      shards.setMatrixAt(i,piece.matrix)
    }
    shards.instanceMatrix.needsUpdate=true
    shards.material.opacity=1-u
    if(u>=1){
      scene.remove(shards,mesh,b.shadow)
      b.trail.removeFromParent()
      shards.material.dispose()
      shards.dispose()
      b.state='destroyed'
    }
  }
  function enter(b,side){
    const p=b.mesh.position, v=b.velocity
    b.side=side
    b.state='tunnel'
    b.age=0
    // Change coordinate systems, keeping the offset, orientation and momentum.
    uniforms.contact.value.set(p.x,p.y-eye,uniforms.t.value,Math.min(1,.35+Math.abs(v.z)/42))
    p.sub(center)
    p.x*=side
    p.z=uniforms.lead.value+p.z*side
    v.x*=side
    v.z*=side
    if(side<0)b.mesh.rotateOnWorldAxis(up,Math.PI)
    tunnel.add(b.mesh)
    uniforms.absorption.value=1
    if(!b.boosted)crateSound('capture')
  }
  function advance(b,dt,visibleWorld){
    const {mesh,velocity:v,spin}=b
    const p=mesh.position
    b.age+=dt
    if(b.state==='held'){
      const hand=new T.Vector3(Math.min(.77,.85*camera.aspect),-.58,-1.96).applyQuaternion(camera.quaternion).add(camera.position)
      hand.y=Math.max(.78,hand.y)
      p.lerp(hand,1-Math.exp(-15*dt))
      mesh.quaternion.slerp(camera.quaternion.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(.1,-.38,-.1))),1-Math.exp(-10*dt))
    }else if(b.state==='throw'||b.state==='air'){
      const side=Math.sign(p.z)||1
      const x=p.x,y=p.y-eye
      const pull=1-T.MathUtils.smoothstep(Math.hypot(x,y,p.z),.45,3.15)
      b.pull=pull
      if(b.state==='throw'){
        p.addScaledVector(v,dt*Math.min(1,b.age/.065))
        if(b.age>=.065)b.state='air'
      }else{
        // Gravity never switches off. Suction and swirl increase near the mouth.
        v.y-=9.81*dt
        v.x+=(-16*x+side*5*y)*pull*dt
        v.y+=(-16*y-side*5*x)*pull*dt
        v.z-=side*8*pull*dt
        const inlet=Math.abs(p.z)
        if(inlet<1.15 && Math.hypot(x,y)<1.67 && v.z*side<0){
          if(!b.boosted){
            b.boosted=true
            crateSound('capture')
          }
          // A narrow jet at the lip, after the free ballistic part of the throw.
          v.z-=side*560*(1-inlet/1.15)*dt
        }
        p.addScaledVector(v,dt)
        mesh.rotateX(spin.x*dt).rotateY(spin.y*dt).rotateZ(spin.z*dt)
      }
      if(side===(b.world?1:-1) && (touchesBack(p,eye,b.world,half) ||
          (p.z*side<=0 && Math.hypot(p.x,p.y-eye)<1.76))){
        shatter(b)
        return
      }
      if(p.z*side<=0 && Math.hypot(p.x,p.y-eye)<1.76){
        enter(b,side)
        return
      }
      if(Math.abs(p.x)>6.05){
        p.x=Math.sign(p.x)*6.05
        v.x*=-.38
      }
      // Project all three box axes onto the floor normal for corner contact.
      const m=mesh.matrix
      mesh.updateMatrix()
      const bottom=half*(Math.abs(m.elements[1])+Math.abs(m.elements[5])+Math.abs(m.elements[9]))
      if(p.y<bottom){
        p.y=bottom
        if(b.world===visibleWorld && v.y< -1.15)crateSound('bounce',Math.min(1,-v.y/6))
        if(v.y<0)v.y*=-.24
        v.x*=.76
        v.z*=.76
        spin.multiplyScalar(.52)
        if(v.y<.34 && (pull<.06 || b.age>2)){
          b.state='settle'
          b.age=0
          b.upright=new T.Quaternion().setFromAxisAngle(up,new T.Euler().setFromQuaternion(mesh.quaternion,'YXZ').y)
        }
      }
      if(Math.abs(p.z)>31){
        p.z=Math.sign(p.z)*31
        v.z*=-.38
      }
    }else if(b.state==='settle'){
      v.multiplyScalar(Math.exp(-10*dt))
      p.x+=v.x*dt
      p.z+=v.z*dt
      mesh.quaternion.slerp(b.upright,1-Math.exp(-16*dt))
      p.y=half+(p.y-half)*Math.exp(-14*dt)
      if(b.age>.38){b.state='rest';v.set(0,0,0);p.y=half}
    }else if(b.state==='tunnel'){
      const d=-p.z
      const axis=path(d)
      const x=p.x-axis.x,y=p.y-axis.y
      v.x+=(-42*x+11*y-8*v.x)*dt
      v.y+=(-42*y-11*x-8*v.y)*dt
      v.z-=68*dt
      p.addScaledVector(v,dt)
      p.add(path(-p.z).sub(axis).setZ(0))
      mesh.rotateX(spin.x*dt).rotateZ(-dt*(1.8+4*b.age))
      mesh.scale.setScalar(1-T.MathUtils.smoothstep(d+uniforms.lead.value,9,29))
      if(d>=42){
        // Reuse the same box in the other street. Spread successive throws across the road.
        b.world=1-b.world
        scene.add(mesh)
        p.set(0,eye,-.6*b.side)
        v.set(b.lane,1.3,-11.2*b.side)
        mesh.scale.setScalar(1)
        if(b.side<0)mesh.rotateOnWorldAxis(up,Math.PI)
        b.boosted=false
        b.pull=0
        b.age=0
        b.state='air'
      }
    }
  }
  function update(dt,inside,visibleWorld,dying){
    active=!inside&&!dying
    releaseAge+=dt
    uniforms.absorption.value*=Math.exp(-dt*5)
    if(dying && held)shatter(held)
    if(inside && held)launch()
    nearest=null
    let best=-1
    const direction=camera.getWorldDirection(new T.Vector3())
    for(const b of crates){
      if(b.state==='destroyed')continue
      const steps=Math.ceil(dt*150)
      for(let i=0;i<steps;i++){
        advance(b,dt/steps,visibleWorld)
        if(b.state==='held' && touchesBack(b.mesh.position,eye,b.world,half))shatter(b)
        if((b.state==='air'&&b.pull>.06)||b.state==='tunnel'){
          if(b.trail.parent!==b.mesh.parent){
            b.mesh.parent.add(b.trail)
            b.trail.geometry.setDrawRange(0,0)
          }
          b.history.array.copyWithin(3,0,-3)
          b.mesh.position.toArray(b.history.array)
          b.history.needsUpdate=true
          b.trail.geometry.setDrawRange(0,Math.min(24,b.trail.geometry.drawRange.count+1))
        }
      }
      b.trail.visible=!inside&&b.world===visibleWorld&&((b.state==='air'&&b.pull>.06)||b.state==='tunnel')
      const {mesh,shadow,state}=b
      const p=mesh.position
      if(state==='breaking'){
        b.shards.visible=b.world===visibleWorld
        breakApart(b)
        if(b.state==='destroyed')continue
      }else if(state==='air'||state==='tunnel'){
        const stretch=b.boosted?1+.7*T.MathUtils.smoothstep(Math.abs(b.velocity.z),18,38):1
        mesh.scale.z=mesh.scale.x*stretch
      }else mesh.scale.setScalar(1)
      mesh.visible=state==='tunnel'||b.world===visibleWorld
      shadow.visible=mesh.visible && state!=='tunnel' && p.y<1.6
      shadow.position.set(p.x,.012,p.z)
      mesh.material.uniforms.focus.value=state==='breaking'?3:state==='air'?b.pull:state==='tunnel'?1:0
      if(active && mesh.visible && !held && state==='rest'){
        const delta=p.clone().sub(camera.position)
        const distance=delta.length()
        const aim=delta.normalize().dot(direction)
        const score=aim-distance*.06
        if(aim>.18 && distance<5.8 && score>best){best=score;nearest=b}
      }
    }
    if(nearest)nearest.mesh.material.uniforms.focus.value=.45
    action.hidden=!active||(!held&&!nearest)
    const label=held?'Throw':'Grab'
    if(action.textContent!==label)action.textContent=label
  }
  function recoil(){
    const u=Math.min(1,releaseAge/.22)
    return Math.sin(Math.PI*u)*(1-u)
  }
  return {interact,update,recoil}
}
