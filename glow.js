import * as T from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js'

// Successive downsampling spreads the bright cores over several angular scales.
export function createGlow(renderer,uniforms,type){
  const layers=[2,4,8,16,32].map(()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false}))
  const sample=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    depthTest:false,depthWrite:false,
    uniforms:{source:{value:null},threshold:{value:0}},
    vertexShader:`
      varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      uniform sampler2D source;
      uniform float threshold;
      varying vec2 v;
      void main(){
        vec2 s=1./vec2(textureSize(source,0));
        vec3 c=texture2D(source,v).rgb*.25;
        for(int i=0;i<4;i++){
          vec2 offset=vec2(i<2?-1.:1.,i%2==0?1.:-1.);
          c+=texture2D(source,v+offset*s).rgb*.1875;
        }
        c*=smoothstep(threshold,threshold+.47,max(c.r,max(c.g,c.b)));
        gl_FragColor=vec4(c,1.);
      }
    `
  }))
  sample.frustumCulled=false
  uniforms.glow={value:layers.map(layer=>layer.texture)}
  return (source,camera)=>{
    const u=sample.material.uniforms
    for(const layer of layers){
      layer.setSize(Math.max(1,source.width>>1),Math.max(1,source.height>>1))
      u.source.value=source.texture
      u.threshold.value=layer===layers[0] ? .61 : -1
      renderer.setRenderTarget(layer)
      renderer.render(sample,camera)
      source=layer
    }
  }
}
