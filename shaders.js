export const common = `
uniform float collapse, absorption, lead, t, world, flight, crossing, rush, impact, gust, shellFade;
uniform sampler2D noiseMap;
uniform vec4 contact;
uniform vec3 pulse;
uniform float portalSign,viewSide;

// The nearest sector buckles first. A damped rebound then travels down the neck.
float lipMotion(vec2 radial,float delay){
    float age=t-contact.z-delay;
    if(age<0. || age>1.3)return 0.;
    vec2 axis=radial/max(.001,length(radial));
    float reach=length(2.*axis-contact.xy);
    float phase=max(0.,age-.047*reach);
    float weight=.29+.71*exp(-abs(reach-1.1)*1.25);
    float pulse=-sin(phase*16.)*exp(-phase*4.3);
    return .52*weight*pulse*contact.w*(1.-smoothstep(.85,1.1,phase));
}
float noise2(vec2 p){return texture2D(noiseMap,p/256.).r;}
float fbm(vec2 p){
    mat2 m=mat2(1.63,1.21,-1.21,1.63);
    float v=0., a=.5;
    for(int i=0;i<5;i++){
        v+=a*noise2(p);
        p=m*p;
        a*=.52;
    }
    return v;
}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 tint(vec3 c){return mix(c,c.bgr*vec3(1.12,.84,.83),world);}
`

export const vertex = `
varying vec3 point;
void main(){
    vec4 local=vec4(position,1.);
    #ifdef USE_INSTANCING
        local=instanceMatrix*local;
    #endif
    point=(modelMatrix*local).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`

export const sky=common+`
varying vec3 point;
float stars(vec2 p){
    vec2 s=texture2D(noiseMap,(floor(p)+.5)/256.).rg;
    float b=length(fract(p)-.08-.84*s);
    return smoothstep(.91,1.,s.x)*exp(-b*17.)*(.92+.25*sin(t*2.+s.y*242.));
}
void main(){
    vec3 d=normalize(point-cameraPosition);
    float h=max(0.,d.y);
    vec2 c=d.xz/(h+.19);
    float nebula=fbm(c*.95+t*.012);
    vec3 col=vec3(.009,.013,.047)+vec3(.06,.1,.23)*exp(-h*2.);
    col+=vec3(.38,.34,.52)*exp(-h*8.)*(.52+nebula);
    col+=vec3(.34,.18,.54)*pow(nebula,4.)*2.;
    vec2 p=d.xz/(h+1.);
    col+=vec3(.74,.87,1.)*(stars(p*135.)+stars(p*261.)*.58+stars(p*65.))*smoothstep(.01,.25,h);
    col+=vec3(.22,.17,.22)*smoothstep(.34,.79,nebula);
    gl_FragColor=vec4(tint(col),1.);
}`

export const mouth=common+`
uniform sampler2D tunnel;
uniform mat4 projectionMatrix;
varying vec3 point;
void main(){
    vec2 p=(point.xy-vec2(0.,2.17))*.5;
    float age=t-contact.z;
    vec2 delta=p-contact.xy*.5;
    float dist=length(delta);
    float front=dist-age*2.35;
    float envelope=contact.w*smoothstep(0.,.065,age)*(1.-smoothstep(.24,.78,age));
    float ripple=envelope*exp(-abs(front)*6.);
    float strain=lipMotion(p,0.);
    p/=1.+strain;
    float r=length(p);
    vec2 q=rot(t*.73+r*2.+strain)*p;
    float cloud=fbm(q*3.1+t*.15);
    float edge=r-.99+.19*(cloud-.5);
    float f=fbm(rot(2.*edge)*q*8.+t*.36);
    float w=edge+.08*(f-.5);
    float energy=.39+1.08*f*f;
    energy+=absorption*(.35+.46*cloud);
    vec3 c=vec3(.024,.23,.69)*exp(-abs(w)*5.);
    c+=vec3(.04,.66,1.)*exp(-abs(w)*21.);
    c+=vec3(.89,1.32,1.48)*exp(-abs(w)*77.);
    for(int i=0;i<3;i++){
        float k=float(i);
        float s=w+.082*sin(k*8.+q.x*4.+q.y*2.+t*.9)+.14*(f-.4)+.034*(k-2.);
        c+=vec3(.46,.79,1.)*exp(-abs(s)*231.)*smoothstep(.27,.65,cloud+sin(k+q.y*3.)*.25);
    }
    // Refraction is projected in the plane of the portal, including side views.
    vec2 push=delta/max(.001,dist)*ripple*sin(front*22.)*.28;
    vec2 tangent=vec2(-delta.y,delta.x);
    vec2 displacement=push+tangent*.17*ripple;
    displacement-=strain*(point.xy-vec2(0.,2.17));
    displacement*=1.-smoothstep(.48,.88,r);
    vec4 bent=projectionMatrix*viewMatrix*vec4(point+vec3(displacement,0.),1.);
    vec2 refracted=bent.xy/max(.01,bent.w)*.5+.5;
    vec3 base=texture2D(tunnel,refracted+p*(f-.5)*.045*smoothstep(.35,.97,r)*(1.-envelope)).rgb;
    float crest=exp(-abs(front+.045*(f-.5))*61.);
    base+=tint(vec3(.18,.58,.84))*ripple*(.18+crest*.69);
    if(viewSide!=portalSign){
        base=base*.08+vec3(.48,.025,.008)*cloud*cloud;
        c=vec3(1.,.08,.015)*c.b;
    }
    float a=1.-smoothstep(.94,1.025,r);
    float facing=abs(normalize(cameraPosition-vec3(0.,2.17,0.)).z);
    float glow=smoothstep(.06,.68,facing);
    a*=smoothstep(.0,.13,facing);
    a*=1.-smoothstep(.8+.2*glow,.93+.13*glow,r);
    gl_FragColor=vec4(base*a+tint(c*energy)*glow*(1.-smoothstep(1.55,1.95,r)),a);
}`

// The throat and the interior use the same flowing plasma field.
const plasma=common+`
vec3 plasma(vec2 dir,float d){
    // Shear the noise along streamlines, keeping the cross-section legible.
    vec2 q=rot(.81*d+.53*t)*dir;
    float cloud=fbm(q*2.35+vec2(.41*d,-.16*t));
    vec2 flow=rot(.63*(cloud-.5)+.37*d)*q;
    float density=fbm(flow*vec2(4.,8.)+vec2(d*.14,t*.12));
    float silk=fbm(flow*vec2(9.,42.)+vec2(.28*d,density*2.));
    float fold=abs(flow.y+.14*(density-.5));
    float veil=exp(-fold*3.)*(.33+density);
    vec3 col=vec3(.008,.015,.045)+vec3(.045,.1,.22)*cloud*cloud;
    col+=mix(vec3(.085,.19,.4),vec3(.19,.46,.58),.5+.5*flow.x)*veil*(.34+silk*1.52);
    col+=vec3(.22,.51,.73)*exp(-fold*26.)*(.13+silk);
    col+=vec3(.14,.125,.31)*smoothstep(.32,.76,density)*(.52+silk);
    float strand=abs(flow.y+.19*(density-.5)+.07*sin(d*1.6+t*.43));
    col+=vec3(.28,.39,.45)*exp(-strand*115.)*smoothstep(.22,.85,cloud);
    return col;
}
`

export const throat=plasma+`
varying vec3 shell;
void main(){
    float u=-shell.z/3.45;
    vec2 dir=normalize(shell.xy);
    float f=fbm(rot(t+u)*dir*5.+u*4.);
    float rim=abs(u-.044+.085*(f-.5));
    vec3 col=plasma(dir,-u*2.2);
    col+=vec3(.04,.47,.86)*exp(-rim*18.);
    col+=vec3(.62,1.,1.)*exp(-rim*87.);
    float coil=abs(sin(u*14.+atan(dir.y,dir.x)*2.+f*2.-t*3.));
    col+=vec3(.23,.82,1.)*exp(-coil*14.)*(.6+gust);
    col+=vec3(.04,.56,1.)*u*u;
    float a=(1.-smoothstep(.88,1.,u))*(.68+.26*f);
    vec3 surface=tint(col);
    float rear=smoothstep(.02,1.3,-cameraPosition.z*portalSign);
    if(rear>0.){
        vec2 axis=rot(2.4*u+.35*t)*dir;
        float flicker=floor(12.*t);
        float jag=fbm(vec2(u*19.,flicker)+axis*4.)-.5;
        float arc=abs(axis.y+.44*jag+.095*sin(u*37.+t*6.));
        float fork=abs(axis.x+.82*jag+.21*sin(u*12.+t));
        float spark=exp(-arc*62.)+.55*exp(-fork*88.);
        vec3 danger=surface*.22+vec3(.68,.021,.005)*(f+coil*.27);
        danger+=vec3(1.,.09,.018)*(exp(-arc*9.)+.52*exp(-fork*12.));
        danger+=vec3(2.8,1.42,.79)*spark;
        surface=mix(surface,danger,rear);
        a=mix(a,.96,rear);
    }
    gl_FragColor=vec4(surface,a*shellFade);
}`

export const funnel=plasma+`
uniform sampler2D street;
varying vec3 pos;
void main(){
    float z=-pos.z;
    vec2 dir=normalize(pos.xy);
    float travel=max(0.,z+lead);
    float d=-1.52*log(1.+travel)-.088*travel;
    float depth=max(0.,z+cameraPosition.z);
    vec3 col=plasma(dir,d);
    col+=vec3(.045,.24,.47)*exp(-travel*1.31);
    col+=vec3(.13,.5,.75)*absorption*exp(-travel*.26);
    // Faint contours bend around the throat, falling away toward the exit.
    float field=.31*dir.x+.14*dir.y+noise2(dir*1.8+t*.07)*.31;
    float phase=1.86*z+field*2.7+t*.74+sin(z*.81-t*.4);
    float contour=pow(.5+.5*cos(phase),26.);
    col+=vec3(.04,.095,.16)*contour*(1.-smoothstep(.6,2.,fwidth(phase)));
    // Ripples and short discharges stay attached to the wall as it rushes past.
    vec2 arc=rot(z*.37+t*.61)*dir;
    float eddy=fbm(arc*4.1+vec2(z*.38,t*.42));
    float fold=abs(arc.y+.65*(eddy-.5)+.22*sin(z*1.4-t));
    float spark=pow(.5+.5*cos(z*1.07+t*3.6+arc.x*3.),7.);
    float strand=exp(-fold*54.)+.24*exp(-fold*9.);
    float textureFlow=fbm(rot(.39*eddy)*arc*vec2(13.,24.)+vec2(eddy*2.,z*.48+t*.23));
    // Shallow folds carry broken highlights along the same flow as the wall.
    vec2 stria=rot(.28*(eddy-.5))*arc;
    float ridges=fbm(stria*vec2(23.,54.)+vec2(z*1.45+t*.46,textureFlow*4.));
    float relief=1.-abs(2.*ridges-1.);
    col*=.5+.72*textureFlow+.27*relief;
    col+=vec3(.055,.105,.15)*pow(relief,7.)*smoothstep(.34,.72,textureFlow);
    col+=vec3(.29,.64,.92)*strand*(.29+1.47*spark);
    col+=vec3(.12,.23,.47)*smoothstep(.4,.8,textureFlow)*(.38+contour);
    float compression=exp(-abs(z-34.+.54*(eddy-.5))*1.12);
    col+=vec3(.18,.58,.96)*compression*(.23+eddy)*flight;
    col*=.36+.64*exp(-depth*.17);
    col+=vec3(.016,.095,.16)*exp(-abs(depth-6.)*.42);
    vec3 source=tint(col);
    vec3 destination=mix(col.bgr*vec3(1.12,.84,.83),col,world);
    // The dim throat picks up cold caustics between the two warm and cool mouths.
    float core=smoothstep(6.,29.,travel)*(1.-smoothstep(13.,35.,z));
    float sheen=smoothstep(.22,.96,col.b);
    vec3 abyss=vec3(.003,.007,.015)+vec3(.016,.095,.135)*col.b;
    abyss+=vec3(.02,.24,.25)*sheen*sheen;
    abyss+=vec3(.11,.39,.39)*strand*(.32+.58*spark);
    abyss+=vec3(.48,.69,.74)*pow(sheen,6.)*(.23+.46*textureFlow);
    abyss+=vec3(.015,.083,.086)*contour*(.28+eddy);
    col=mix(mix(source,destination,smoothstep(-2.,13.,z)),abyss,core);
    // Long ridges catch light at grazing angles along the dark section.
    float vein=abs(stria.x+.19*sin(z*.58+2.*eddy)+.13*(textureFlow-.5));
    float filament=exp(-vein*56.)+.17*exp(-vein*9.);
    col+=vec3(.12,.43,.55)*filament*core*(.28+relief)*exp(-depth*.11);
    float side=smoothstep(-.55,.65,dir.x*pulse.y);
    float flash=pulse.x*(.32+.68*side)*exp(-abs(depth-1.6)*.44);
    vec3 light=mix(tint(vec3(.32,.54,1.)),vec3(.32,.85,.82),core);
    light=mix(light,tint(vec3(1.,.53,.22)),smoothstep(8.,29.,z));
    float bolt=abs(dir.y+.26*sin(z*2.7+t)+.7*(eddy-.5));
    col+=light*flash*(.5+exp(-bolt*36.)*2.6);
    // Grazing rays pick up an elongated, curved reflection of the far street.
    if(flight>0.){
        float grazing=1.-exp(-depth*.3);
        vec2 uv=.5+rot(.45*sin(z*.44+t*.26)+.17*field)*dir*(.12+.35*grazing);
        vec3 reflection=texture2D(street,uv).rgb;
        float fresnel=smoothstep(.15,.95,grazing);
        col+=reflection*flight*fresnel*(1.-.86*core)*(.14+.62*exp((z-42.)*.145));
    }
    float rim=exp((z-42.)*.88);
    float edgeLight=exp(-abs(crossing+.16)*6.);
    col+=vec3(.34,.54,.67)*rim*(1.+edgeLight*1.52);
    gl_FragColor=vec4(col,1.);
}`

export const velocityLens=common+`
uniform sampler2D frame,glow[5];
uniform vec2 resolution;
varying vec2 v;
void main(){
    vec2 p=v-.5;
    float r=dot(p,p);
    vec2 metric=p*vec2(resolution.x/resolution.y,1.);
    float radius=length(metric);
    // Expand the last bend across the image, carrying its light past the lens.
    float exitWave=smoothstep(-.36,-.09,crossing)*(1.-smoothstep(.18,.52,crossing));
    vec2 axis=metric/max(.001,radius);
    float tear=exitWave>0. ? fbm(axis*4.+crossing*3.)-.5 : 0.;
    float edge=radius-(.16+1.74*(crossing+.15))+.15*tear*exitWave;
    float wave=exp(-abs(edge)*13.)*exitWave;
    float force=.13*flight+.92*rush+.31*exitWave;
    float pull=force*r*(.27+.064*sin(23.*r-11.*t));
    vec2 uv=.5+rot(.058*exitWave*(1.-r))*p*(1.-pull-.136*wave);
    float periphery=smoothstep(.12,.48,radius);
    vec2 smear=p*(force*(r+.18*periphery*rush)+.69*wave*periphery);
    float shock=0.;
    float compression=pulse.x*periphery;
    uv-=p*compression*.11;
    smear+=p*compression*.5;
    if(collapse>=0.){
        shock=smoothstep(0.,.21,collapse)*(1.-smoothstep(.4,.6,collapse));
        float slice=noise2(vec2(floor(v.y*79.),floor(t*28.)))-.5;
        uv=.5+rot(shock*(2.*r+.24*slice))*p*(1.-.7*shock);
        uv.x+=slice*.18*shock;
        smear+=p*.88*shock;
    }
    vec3 color=texture2D(frame,uv).rgb*.43;
    for(int i=1;i<=9;i++){
        color+=texture2D(frame,uv-smear*(float(i)*.033)).rgb*(.57/9.);
    }
    color.r=mix(color.r,texture2D(frame,uv-smear*.037).r,.47);
    color.b=mix(color.b,texture2D(frame,uv+smear*.022).b,.47);
    vec3 light=texture2D(glow[0],uv).rgb*.11+texture2D(glow[1],uv).rgb*.13
      +texture2D(glow[2],uv).rgb*.16+texture2D(glow[3],uv).rgb*.21+texture2D(glow[4],uv).rgb*.29;
    color+=light*(.34+.16*exitWave);
    if(pulse.x>.001){
        float band=radius-(.49+2.7*pulse.z);
        float glint=exp(-abs(band)*24.)*(.44+.56*noise2(axis*53.));
        vec3 hue=mix(tint(vec3(.27,.64,1.)),tint(vec3(1.,.58,.22)),smoothstep(-1.6,-.6,crossing));
        color+=hue*compression*(.12+glint);
    }
    if(exitWave>.001){
        vec2 dir=metric/max(.001,radius);
        float glints=noise2(dir*98.+vec2(14.,.4*t));
        float spokes=pow(glints,9.)*exp(-abs(edge+.15)*5.);
        float fringe=(.13+.42*glints)*wave+spokes*exitWave;
        vec3 echo=mix(tint(vec3(.32,.68,.94)),tint(vec3(.94,.68,.32)),smoothstep(-.16,.33,crossing));
        float crest=exp(-abs(edge)*68.)*exitWave;
        float rays=pow(noise2(axis*44.+vec2(4.,2.*crossing)),5.);
        float wake=exp(-abs(edge+.12)*7.)*exitWave;
        vec3 corona=mix(echo,vec3(1.),.58)*crest*(1.6+tear);
        corona+=echo*(fringe+2.2*rays*wake+.46*wave);
        color+=corona*smoothstep(.08,.31,radius);
        color+=vec3(.39,.31,.22)*exp(-crossing*crossing*185.);
    }
    if(collapse>=0.){
        float slit=1.-smoothstep(.19,.57,collapse);
        float line=exp(-abs(p.y)*85.);
        color+=vec3(1.,.09,.018)*shock*(line+.24);
        if(collapse<.62){
            color*=1.-smoothstep(.0,.09,abs(p.y)-slit*.56);
            color*=1.-smoothstep(.48,.57,collapse);
        }else color*=smoothstep(.76,1.35,collapse);
    }
    color*=1.-.53*r;
    vec3 bright=max(color-.76,0.);
    color=min(color,vec3(.76))+.24*(1.-exp(-bright*4.17));
    gl_FragColor=vec4(color,1.);
}`

// A thin sheet of plasma peels back from the axis just ahead of the camera.
export const threshold=common+`
uniform float when,gateIndex;
varying vec2 radial;
void main(){
    float gap=when-crossing;
    if(gap<0. || gap>.62)discard;
    float r=length(radial);
    if(r<.36 || r>1.22)discard;
    vec2 dir=radial/r;
    float flow=1.-2.*mod(gateIndex,2.);
    vec2 q=rot(t*flow*.86+r*1.8)*dir;
    float turbulence=fbm(q*5.+vec2(0.,t*2.));
    float phaseAngle=(3.+mod(gateIndex,3.))*atan(q.y,q.x)+t*flow;
    float lip=.52+.042*cos(phaseAngle)+.44*(1.-smoothstep(.01,.22,gap))+.16*(turbulence-.5)+.047*q.x*q.y;
    float d=r-lip;
    float thread=abs(d-.11-.066*sin(9.*q.x+5.*q.y+4.*t));
    float arc=exp(-abs(d)*64.)+exp(-thread*96.)*.58;
    float veil=smoothstep(-.06,.08,d)*(.18+.82*turbulence);
    float glow=exp(-abs(d)*11.)+.53*veil;
    vec3 hue=gateIndex<1.5 ? tint(vec3(.12,.48,1.)) : vec3(.12,.84,.76);
    if(gateIndex>5.5)hue=tint(vec3(1.,.46,.12));
    vec3 color=hue*glow+mix(hue,vec3(1.),.64)*arc*1.65;
    float fade=(1.-smoothstep(.28,.62,gap))*(1.-smoothstep(1.,1.22,r));
    gl_FragColor=vec4(color,fade);
}`
