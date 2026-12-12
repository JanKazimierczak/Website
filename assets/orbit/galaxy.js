import * as T from "./three.module.min.js";

const diskShader = /* glsl */`
  uniform sampler2D field;
  uniform float lean, angle, time;
  varying vec2 v;
  mat2 rotation(float a) {
    float c=cos(a), s=sin(a);
    return mat2(c,s,-s,c);
  }
  float bell(float r) {return exp(-r*r);}
  float rand(vec2 p) {
    vec3 q=fract(p.xyx*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  void main() {
    float t=sin(lean), f=cos(lean);
    float d=length(v);
    float b=length(vec2(v.x,v.y/(.27+.73*f)));
    if(d>1.56) discard;
    // Diffuse halo and the older stars near the nucleus.
    float light=exp(-b*3.85);
    vec3 col=vec3(.12,.10,.32)*light+vec3(.082,.058,.19)*bell(d*1.82);
    col+=vec3(1.25,.66,.38)*exp(-b*8.0);
    float bulge=length(vec2(v.x,v.y/(.49+.51*f)));
    col+=vec3(1.67,1.17,.83)*bell(bulge*10.4);
    float glow=0.;
    // Composite consecutive slices along the line of sight from the far
    // face of the disk. Fine clouds obscure both the bulge and the far arms.
    float density=0.;
    for(int i=-4;i<=4;i++){
      float z=float(i)*.0065;
      vec2 p=vec2(v.x,(v.y-z*t)/f);
      float r=length(p);
      vec2 coord=rotation(-angle+.032*exp(-r*2.)*sin(.21*time))*p;
      vec3 gas=texture2D(field,.5+coord*.43).rgb;
      gas*=gas;
      float warp=sin(coord.x*13.-1.)*sin(coord.y*8.)*.009*r;
      float depth=bell((z-warp)/(.006+.011*r));
      float fade=(1.-smoothstep(.51,1.14,r));
      float fog=fade*exp(-1.05*r);
      float ice=smoothstep(.035,.48,r+.11*gas.b);
      float young=smoothstep(.13,.30,r);
      float emission=(gas.r*3.85+.041)*fog*depth;
      vec3 nebula=mix(vec3(1.,.58,.37),vec3(.44,.38,1.25),ice);
      nebula=mix(nebula,vec3(.065,.66,1.86),young*(.16+.84*gas.b));
      vec3 stars=emission*nebula;
      float pink=smoothstep(.24,.88,gas.b)*emission*young;
      stars+=pink*vec3(2.2,.15,.31);
      float soot=pow(gas.g,1.32)*depth*fade*smoothstep(.028,.195,r);
      col+=stars*.58;
      col*=exp(-soot*vec3(1.42,1.99,2.25));
      density+=soot*.75+emission*.66;
      glow+=emission;
    }
    col*=.94+.24*(1.-f);
    col+=vec3(1.8,.87,.52)*bell(bulge*17.);
    col+=vec3(4.,3.2,2.23)*bell(d*34.);
    // Atmospheric bloom and delicate diffraction through the white center.
    col+=vec3(.95,.61,.44)*exp(-13.*d);
    col+=vec3(.74,.61,.67)*exp(-abs(v.y)*158.-abs(v.x)*9.);
    col+=vec3(.61,.51,.48)*exp(-abs(v.x)*590.-abs(v.y)*26.);
    float grain=rand(gl_FragCoord.xy)-.5;
    col*=1.+grain*.24;
    col=1.-exp(-col);
    col+=grain*.018*smoothstep(.01,.48,glow);
    float alpha=clamp(density+light+.19*bell(d*1.8),.0,1.);
    gl_FragColor=vec4(col,alpha);
  }`;

const glints = /* glsl */`
  attribute float weight;
  attribute float sparkle;
  attribute vec3 tint;
  uniform float px, time, size;
  varying vec3 color;
  varying float rays;
  void main() {
    vec4 world=modelViewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*world;
    float lum=.85+.15*sin(time*(1.+fract(sparkle*42.))*1.52+sparkle*77.);
    rays=smoothstep(.87,1.,weight);
    float scale=clamp(size/810.,.55,1.75);
    float star=(.72+1.86*weight+pow(weight,19.)*45.)*scale;
    gl_PointSize=max(1.,star*px);
    color=tint*(.19+weight*.69)*lum*min(1.,star*px)*(.72+.5*smoothstep(0.,.3,position.z));
  }`;
const glintShader = /* glsl */`
  varying vec3 color;
  varying float rays;
  void main(){
    vec2 q=gl_PointCoord*2.-1.;
    float r=length(q);
    float a=exp(-r*r*3.3);
    float l=1.65*exp(-r*r*234.)+exp(-r*5.8)*.47;
    vec2 u=abs(q);
    l+=.74*exp(-min(u.x,u.y)*51.-r*3.);
    gl_FragColor=vec4(color*mix(a,l,rays),0.);
  }`;

function stars(n) {
  // Stars have independent heights. Their distribution is loosely coupled
  // to the logarithmic arms below, with a spherical older population.
  let seed=1971;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const spread=()=>random()+random()+random()-1.5;
  const positions=[], tint=[], weights=[], phases=[];
  for(let i=0;i<n;i++){
    const outer=random()<.19;
    const r=(.013+Math.pow(random(),1.37))*(outer?1.26:1);
    const wind=4.95*Math.log(1+5.7*r*.86);
    const angle=outer || random()<.32 ? random()*2*Math.PI :
      (i%2)*Math.PI-wind+spread()*.57;
    const high=outer?.23:.017+.043*r;
    positions.push(r*Math.cos(angle),r*Math.sin(angle),spread()*high);
    const type=random();
    tint.push(...(r<.24 || type<.16 ? [1,.81,.62] :
        type<.48 ? [.53,.64,1.] : type<.68 ? [.86,.76,1.] : [1.,.96,.96]));
    const w=i<45 ? .968+.032*random() : Math.pow(random(),5.)*.856;
    weights.push(w*(i<45?1:1-.48*r));
    phases.push(random());
  }
  const geo=new T.BufferGeometry();
  for(const [attr,array,k] of [["position",positions,3],["tint",tint,3],["weight",weights,1],["sparkle",phases,1]]){
    geo.setAttribute(attr,new T.Float32BufferAttribute(array,k));
  }
  return geo;
}

export function createGalaxy(scene, renderer) {
  const maps=new T.TextureLoader();
  let field;
  const ready = new Promise((resolve,reject)=>{
    field=maps.load(new URL("./field.webp",import.meta.url).href, resolve, undefined, reject);
  });
  field.anisotropy=4;
  const uniforms={
    px:{value:1}, size:{value:1}, time:{value:0},
    field:{value:field}, angle:{value:0}, lean:{value:1}
  };
  const disk=new T.Mesh(new T.PlaneGeometry(3.2,3.2),new T.ShaderMaterial({
    uniforms,fragmentShader:diskShader,
    vertexShader:`varying vec2 v;
      void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    depthWrite:false,depthTest:false,transparent:true,premultipliedAlpha:true
  }));
  const particles=new T.Points(stars(89000),new T.ShaderMaterial({
    uniforms,vertexShader:glints,fragmentShader:glintShader,
    depthTest:false,depthWrite:false,transparent:true,premultipliedAlpha:true,blending:T.AdditiveBlending
  }));
  particles.renderOrder=1;
  const system=new T.Group();
  system.add(disk,particles);
  scene.add(system);
  return {
    ready,
    update({time,w,h,x,y,size,yaw,pitch}){
      const tilt=1.075+(pitch>0?.36:1.02)*pitch;
      const spin=-.16+time*.026+yaw;
      uniforms.lean.value=tilt;
      uniforms.angle.value=spin;
      uniforms.time.value=time;
      uniforms.size.value=size;
      uniforms.px.value=renderer.getPixelRatio();
      system.scale.setScalar(size*.5);
      system.position.set(x-w*.5,h*.5-y,0);
      system.rotation.z=.49+.044*Math.sin(time*.11)+.11*pitch;
      particles.rotation.set(-tilt,0,spin,"XYZ");
    },
    dispose(){
      field.dispose();
      for(const item of [disk,particles]){
        item.geometry.dispose();
        item.material.dispose();
      }
      scene.remove(system);
    }
  };
}
