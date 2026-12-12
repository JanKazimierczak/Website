import * as T from "./three.module.min.js";

const gasVertex = `
  varying vec2 plane;
  void main() {
    plane = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

const gasFragment = `
  uniform highp sampler3D field;
  uniform mat3 viewToCloud;
  uniform float time;
  varying vec2 plane;

  vec3 noise3(vec3 p) {
    return textureLod(field, p * (1./64.), 0.).xyz - .5;
  }

  void main() {
    float edge = dot(plane, plane);
    if (edge > .207) discard;
    vec3 ray = viewToCloud[2];
    vec3 origin = viewToCloud * vec3(plane, 0.);
    vec3 color = vec3(0.);
    float transmit = 1.;
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.0058388)))) - .5;
    // Walk from the observer toward the far edge of a turbulent volume.
    // A slight per-pixel offset breaks up coherent sampling along the ray.
    for (int i = 0; i < 15; i++) {
      float z = float(7-i) * .048 + .00067 * grain;
      float shell = edge + z*z;
      if (shell > .207) continue;
      vec3 p = origin + ray * z;
      // Each eddy bends the next octave, down to the finest filaments.
      vec3 a = noise3(p * 5.8 + vec3(12.,3.12,time));
      vec3 q = p + a * .172;
      vec3 b = noise3(q * 14.8);
      q += .052 * b;
      vec3 c = noise3(q * 41.);
      q += .016 * c;
      vec3 f = c + noise3(q * 103. + 1.4*c) * .71 + noise3(q * 262. + 3.*c) * .51;
      float wisps = .101 * b.x + .077 * f.y;
      vec3 shape = q;
      shape.y = 1.23 * q.y - .52 * q.x;
      shape.z += .24 * q.x;
      float radius = length(shape);
      float inner = length(shape * vec3(1.,.95,.41) - vec3(-.032,.018,0.));
      float mass = .3 - radius + wisps + .17 * a.y;
      // A cluster of hot stars has cleared a cavity. Bright ionized gas
      // outlines each wall while denser dust absorbs light from beyond it.
      float wall = inner - .137 + wisps;
      float gas = min(mass, wall);
      float veil = smoothstep(-.18,.075, mass) * (1. - smoothstep(.125,.207,shell));
      float ion = exp(-abs(gas) * 58.);
      float heat = clamp(1.24 - radius * 2.6 + b.z * .82 - a.z, 0., 1.);
      vec3 hue = mix(vec3(.21,.16,.58), vec3(.025,.97,.83), heat);
      float lum = max(0., .22 + .97 * ion + .53 * b.y + .46 * f.z) * veil;
      vec3 lit = (hue + vec3(.85,.45,.27) * ion * heat) * lum;
      float dust = smoothstep(.009,.08,gas + .048 * f.x + .106 * a.y) * veil;
      float cloud = smoothstep(-.075,.057, gas) * veil;
      float opacity = max(cloud * .32, dust * .94) + veil * .024;
      color += transmit * (lit * (cloud * .55 + .015) * (1. - .96 * dust));
      transmit *= 1. - opacity;
      if (transmit < .018) break;
    }
    float fade = 1. - smoothstep(.1,.245,edge);
    color = 1. - exp(-pow(color,vec3(1.23)) * (2.35 + .23 * grain));
    float alpha = max(1. - transmit, max(color.r, max(color.g, color.b)));
    gl_FragColor = vec4(color, alpha) * fade;
  }`;

const starVertex = `
  uniform float diameter, time, pixelRatio;
  attribute vec4 light;
  varying vec4 glow;
  varying float flare;
  void main() {
    flare = smoothstep(.03, .055, light.w);
    float shimmer = .88 + .12 * sin(time * light.z + position.x * 112.);
    float size = mix(light.w * .21, light.w, flare) * diameter;
    glow = vec4(light.rgb, shimmer * mix(.6, 1., flare) * min(1., size / 2.));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
    gl_PointSize = max(2.5 * pixelRatio, size);
  }`;

const starFragment = `
  varying vec4 glow;
  varying float flare;
  void main() {
    vec2 p = abs(gl_PointCoord * 2. - 1.);
    float r = length(p);
    float star = exp(-22. * r) + .3 * exp(-6. * r);
    float spike = exp(-min(p.x,p.y)*130. - r*4.);
    float core = 1. - smoothstep(0., .035, r);
    vec3 bright = glow.rgb * star + core + .64 * spike;
    vec3 color = mix(glow.rgb * exp(-r*r*3.4), bright, flare) * glow.a;
    gl_FragColor = vec4(color, min(1., max(color.r, max(color.g, color.b))));
  }`;

export function createNebula(scene, renderer) {
  let seed = 24;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // One reusable cubic noise lattice, about 1 MB.
  const samples = new Uint8Array(64 ** 3 * 4);
  for (let i = 0; i < samples.length; i++) samples[i] = random() * 256;
  const field = new T.Data3DTexture(samples, 64, 64, 64);
  field.wrapS = field.wrapT = field.wrapR = T.RepeatWrapping;
  field.minFilter = field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  const uniforms = {
    field: { value: field },
    viewToCloud: { value: new T.Matrix3() },
    time: { value: 0 }
  };
  const gas = new T.Mesh(new T.PlaneGeometry(), new T.ShaderMaterial({
    vertexShader: gasVertex, fragmentShader: gasFragment, uniforms,
    transparent: true, depthWrite: false, depthTest: false, premultipliedAlpha: true
  }));

  const positions = [], lights = [];
  function star(x, y, z, intensity, warm = false) {
    positions.push(x, y, z);
    lights.push(...(warm ? [1, .67, .37] : [.54, .8, 1]), intensity);
  }
  star(-.025, .003, .01, .264);
  star(.021, .032, -.008, .11);
  star(-.083, .029, .044, .064, true);
  star(-.052, -.034, .005, .09);
  star(.059, -.042, .038, .057);
  star(.186, .085, -.084, .12);
  for (let i = 0; i < 2100; i++) {
    const radius = .42 * Math.sqrt(random());
    const z = 2 * random() - 1, theta = Math.PI * 2 * random();
    const x = Math.sqrt(1 - z * z) * Math.cos(theta);
    const y = Math.sqrt(1 - z * z) * Math.sin(theta);
    star(radius * x, radius * (y * .66 + .35 * x), radius * z * .77,
      .006 + random() ** 12 * .018, random() < .27);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("light", new T.Float32BufferAttribute(lights, 4));
  const spark = { diameter: { value: 1 }, time: { value: 0 }, pixelRatio: { value: 1 } };
  const stars = new T.Points(geometry, new T.ShaderMaterial({
    uniforms: spark, vertexShader: starVertex, fragmentShader: starFragment,
    transparent: true, depthWrite: false, depthTest: false, blending: T.CustomBlending,
    blendSrc: T.OneFactor, blendDst: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor
  }));
  stars.renderOrder = 1;
  scene.add(gas, stars);

  const rotation = new T.Matrix4();
  function update({ time, x, y, size, w, h, yaw, pitch, motion }) {
    const span = size * 1.23;
    const t = motion ? time : 0;
    gas.position.set(x - w / 2, h / 2 - y, 0);
    stars.position.copy(gas.position);
    stars.scale.setScalar(span);
    gas.scale.setScalar(span);
    // Stars rotate in world space. Transform the sampling ray by the inverse
    // rotation so the clouds turn as a single volume around the cluster.
    stars.rotation.set(.32 + pitch, .52 + yaw + .16 * Math.sin(t * .067), 0, "YXZ");
    rotation.makeRotationFromEuler(stars.rotation);
    uniforms.viewToCloud.value.setFromMatrix4(rotation).transpose();
    uniforms.time.value = .052 * Math.sin(.07 * t);
    spark.time.value = t;
    spark.pixelRatio.value = renderer.getPixelRatio();
    spark.diameter.value = span * spark.pixelRatio.value;
  }

  function dispose() {
    scene.remove(gas, stars);
    gas.geometry.dispose();
    gas.material.dispose();
    field.dispose();
    geometry.dispose();
    stars.material.dispose();
  }
  return { update, dispose };
}
