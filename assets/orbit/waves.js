// Both the luminous threads and the free particles sample this same moving
// height field. z runs from the distant horizon (0) toward the viewer (1).
const surface = `
  uniform float time, aspect, orbit, scroll, density;
  uniform vec2 pointer;
  uniform vec3 ripple;
  float bell(float x) { return exp(-x*x); }
  float peak(float x, float z) {
    float t = time * .65;
    float span = clamp(aspect * .49, .43, 1.02);
    float u = x * span;
    float a = 5.4*u - 5.1*z + .61*t + .7*sin(8.*z - .43*t);
    float b = 8.9*u + 6.8*z - .66*t + 1.05*sin(3.7*u - .44*t);
    float c = 4.5*u - 27.*z + 1.45*sin(3.7*u + t*.42 + z*8.);
    float hills = .050*sin(a) + .036*cos(b) + .061*sin(c + t*.86)
      + .023*cos(16.*u - 11.*z + t*.68 + sin(a))
      + .013*sin(22.*u + 18.*z + .81*t + .6*sin(b))
      + .006*cos(31.*u - 28.*z - 1.3*t + .8*sin(c));
    float edge = smoothstep(.17, 1.1, abs(x));
    float falloff = 1. - smoothstep(.0, .92, z);
    float format = smoothstep(.5,1.3,aspect);
    float y = .315 - .56*z + ((.085+.104*format)*edge + .012*x)*falloff
      + hills * (.52+.18*format+1.05*z) - .23*exp(-z*60.);
    vec2 delta = (vec2(x,2.*y-1.)-pointer)*vec2(aspect,1.);
    y += .065 * exp(-5.2*dot(delta,delta)) + pointer.y * .018*(1.-z);
    float d = length((vec2(x,2.*y-1.)-ripple.xy)*vec2(aspect,1.));
    float age = time-ripple.z;
    y += .045 * bell(5.5*(d-age*.72))*cos(d*19.-age*14.)*exp(-age*1.35);
    return y + scroll*(.11 + .13*z) - .96*orbit;
  }
  vec3 tint(float x, float z) {
    float color = smoothstep(-.56,.47,x + .17*sin(7.*z + .23*time) - z*.45);
    return mix(vec3(.59,.46,1.),vec3(1.,.56,.32),color);
  }
  vec4 project(float x, float y, float z) {
    return vec4(x, 2.*y-1., .85-1.7*z, 1.);
  }
`;

const sky = `
  varying vec2 pos;
  uniform float time, aspect, orbit, scroll;
  uniform vec2 pointer;
  float glow(vec2 p, vec2 size) {
    vec2 v = p / size;
    return exp(-dot(v, v));
  }
  void main() {
    vec2 p = pos;
    p.y -= scroll*.11;
    vec3 violet = vec3(.49,.30,.95);
    vec3 apricot = vec3(1.,.44,.23);
    vec3 col = vec3(.031,.031,.065);
    vec2 s = p - pointer*.016;
    float y = s.y - .29 - (.08+.08*smoothstep(.5,1.3,aspect))*s.x*s.x + orbit*.6;
    float phase = .035*sin(s.x*4.5+time*.45)+.02*sin(s.x*12.-time*.42);
    vec2 left = vec2(s.x+.59,y-phase);
    vec2 right = vec2(s.x-.63,y+phase);
    col += violet*(.23*glow(left,vec2(.74,.28))+.7*glow(left,vec2(.66,.105)));
    col += apricot*(.25*glow(right,vec2(.77,.27))+.9*glow(right,vec2(.56,.104)));
    col += vec3(1.,.69,.72)*(.55*glow(vec2(s.x-.24,y+phase),vec2(.31,.074))+.18*glow(left,vec2(.6,.083)));
    if(orbit>0.) {
      vec2 center = aspect > 1.1 ? vec2(.48,.51) : vec2(0.,.38);
      vec2 d = (s-center) * vec2(.5*aspect,1.);
      col += orbit*(violet*glow(d+.13,vec2(.38))*.24 + apricot*glow(d-.15,vec2(.35))*.12);
    }
    // A short meteor pass, well above the horizon.
    float age = mod(time + 5., 9.);
    if (age < 1.4) {
      float side = mod(floor((time+5.)/9.),2.)*2.-1.;
      vec2 d = vec2((p.x*side-.4-age*.61)*aspect*.5, p.y-.99+age*.265);
      vec2 axis = normalize(vec2(.305*aspect, -.265));
      float tail = dot(d,axis), across = dot(d,vec2(-axis.y,axis.x));
      float streak = exp(-abs(across)*935.-abs(tail)*14.)*step(tail,0.);
      col += vec3(.97,.84,.80) * (streak*.48 + glow(d,vec2(.0027)))*sin(age*2.24);
    }
    // Dither the low-light gradients to reduce visible banding.
    col += (fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/155.;
    gl_FragColor = vec4(col,1.);
  }
`;

export function makeWaves(THREE) {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const uniforms = {
    time: { value: 0 }, density: { value: 1 }, aspect: { value: 1 },
    scroll: { value: 0 }, orbit: { value: 0 },
    pointer: { value: new THREE.Vector2() },
    ripple: { value: new THREE.Vector3(0, 0, -10) }
  };
  function layer(object, order) {
    object.frustumCulled = false;
    object.renderOrder = order;
    scene.add(object);
    return object;
  }
  layer(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthWrite: false, depthTest: false,
    vertexShader: `varying vec2 pos;
      void main(){ pos=vec2(position.x,uv.y); gl_Position=vec4(position,1.); }`,
    fragmentShader: sky
  })), 0);

  const compact = matchMedia("(max-width:760px)").matches;
  const sheet = layer(new THREE.Mesh(new THREE.PlaneGeometry(2, 1, compact ? 176 : 336, 185), new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: surface + `
      varying vec3 light;
      varying vec2 coord;
      void main() {
        float x=position.x;
        float z=1.-uv.y;
        float y=peak(x,z);
        light=tint(x,z);
        coord=vec2(x,z);
        gl_Position=project(x,y,z);
      }
    `,
    fragmentShader: `
      varying vec3 light;
      varying vec2 coord;
      uniform float time, density;
      void main() {
        float z=coord.y;
        float row = z * 182.;
        float width = fwidth(row);
        float ridge = smoothstep(.095,.99,width*density);
        float line = (1.-smoothstep(0.,max(.06,width*.65),abs(fract(row)-.5)));
        float band = .65 + .35*sin(z*124. + 1.8*sin(coord.x*9.+time*.5));
        vec3 crest = mix(light,vec3(1.),.46);
        vec3 base = vec3(.036,.028,.075)+light*(.11+.07*band)*(1.-z);
        vec3 color=base + light*(.32*ridge+.096*line*band)+crest*(.23*ridge*ridge+.04*line);
        color+=crest*.44*exp(-z*97.);
        gl_FragColor=vec4(color,1.);
      }
    `
  })), 1);

  // A stable per-particle seed makes even a paused or restored frame deterministic.
  let seed = 271828;
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  function points(count, vertexShader, fragmentShader, order) {
    const data = new Float32Array(count * 3);
    for (let i=0; i<data.length; i++) data[i]=rand();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(data,3));
    const material = new THREE.ShaderMaterial({
      uniforms, vertexShader, fragmentShader,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    return layer(new THREE.Points(geo,material),order);
  }

  const glimmer = `
    varying vec3 light;
    void main() {
      vec2 d = gl_PointCoord*2.-1.;
      float r = dot(d,d);
      float strength = exp(-r*15.) + .17*exp(-r*4.);
      gl_FragColor = vec4(light, strength);
    }
  `;
  const dust = points(compact ? 52000 : 132000, surface + `
    varying vec3 light;
    void main() {
      float q = position.z;
      float z = position.y;
      float t = time*.65;
      float x = position.x*2.16-1.08;
      x += .028*sin(t+z*27. + x*4.);
      z = mix(z, (floor(z*182.)+.5)/182., .95*step(.37,q));
      float y = peak(x,z);
      float scatter = pow(fract(q*71.5), 6.) * .042;
      y += scatter * (.6+.4*sin(6.*x+14.*z+t)) + .0018*sin(q*750.);
      float shine = pow(q, 4.);
      float flicker=.7+.3*sin(q*365.+t*(2.+4.*q));
      light = mix(tint(x,z),vec3(1.),.32 + .39*shine) * (.325 + 1.35*shine)*flicker;
      float size = (3.0 + 4.65*shine + 5.*step(.981,q))*(.78+z*.86);
      // A tap lifts a short-lived spray of particles out of the mesh.
      float age = time-ripple.z;
      if (age<2.) {
        float d=length((vec2(x,2.*y-1.)-ripple.xy)*vec2(aspect,1.));
        float wake = bell(7.*(d-age*.72))*exp(-age*1.4);
        y += scatter*wake*2.;
        light += tint(x,z)*wake;
      }
      gl_PointSize = size*density;
      gl_Position=project(x,y,z+.006);
    }
  `, glimmer, 2);

  // A low density second pass integrates light around foreshortened crests.
  const mist = points(compact ? 4100 : 10600, surface + `
    varying vec3 light;
    void main() {
      float x = position.x*2.12-1.06, z = position.y*.94;
      float y = peak(x,z);
      float slope = (peak(x,z+.003)-y)/.003;
      float grazing = exp(-2.6*slope*slope);
      vec3 color = tint(x,z);
      light = (color+vec3(.04))*grazing*(.082+.083*(1.-z));
      if (grazing < .022) { gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; return; }
      gl_PointSize=(36.+51.*position.z)*density;
      gl_Position=project(x,y,z+.012);
    }
  `, `
    varying vec3 light;
    void main() {
      vec2 d=gl_PointCoord*2.-1.;
      float r=dot(d,d);
      gl_FragColor=vec4(light,exp(-r*10.)+.48*exp(-r*4.));
    }
  `, 3);

  points(compact ? 550 : 1550, `
    varying vec3 light;
    uniform vec2 pointer;
    uniform float time, density, orbit;
    void main() {
      float q=position.z;
      vec2 p = position.xy*2.18-1.09 + pointer*q*.021;
      p.y += .017*sin(time*.35+q*132.);
      float flicker=.62+.38*sin(q*343.+time*(.5+q));
      light=mix(vec3(.69,.58,.97),vec3(1.,.84,.7),fract(q*50.));
      light*=(.09+.39*q*q)*flicker*(1.+orbit);
      gl_PointSize = (2.4+q*q*3.2+4.*step(.989,q))*density;
      gl_Position=vec4(p,.96,1.);
    }
  `, glimmer, 3);
  return {
    uniforms,
    render(renderer) {
      sheet.visible = dust.visible = mist.visible = uniforms.orbit.value < .79;
      renderer.clear();
      renderer.render(scene, camera);
    }
  };
}
