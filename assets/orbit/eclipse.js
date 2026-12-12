import * as T from "./three.module.min.js";

// Tabulate null geodesics once, in units of the critical impact parameter.
// u is reciprocal distance. Along the ray, u'' + u = u² / sqrt(3).
// Each texel records u at the direct, once-bent and twice-bent intersections
// with a plane through the origin. This avoids per-pixel ray marching.
function lightPaths() {
  const angles = 224, rays = 1024;
  const table = new Uint16Array(angles * rays * 4);
  const step = Math.PI / (angles - 1);
  for (let j = 0; j < rays; j++) {
    const impact = Math.max(.001, 4.8 * j / (rays - 1));
    let u = 0, speed = 1 / impact, out = false;
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < angles; i++) {
        if (i && !out) {
          u += speed * step * .5;
          speed += (u * .577350269 - 1) * u * step;
          u += speed * step * .5;
          if (u <= 0 || u >= 2.59807621) {
            out = true;
            u = u <= 0 ? 0 : 2.59807621;
          }
        }
        table[(j * angles + i) * 4 + k] = T.DataUtils.toHalfFloat(u);
      }
    }
  }
  const texture = new T.DataTexture(table, angles, rays, T.RGBAFormat, T.HalfFloatType);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// A small repeatable grain field. The shader stretches it along the plasma
// flow and samples the mip chain to avoid sparkle in the compressed arcs.
function turbulence() {
  const size = 256;
  const field = new Uint8Array(size * size * 4);
  let seed = 8208;
  // Four angular frequencies, seamlessly wrapped across one revolution.
  for (let c = 0; c < 4; c++) {
    const stride = [32, 16, 4, 1][c];
    for (let y = 0; y < size; y++) {
      const row = y * size;
      for (let x = 0; x < size; x += stride) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        field[4 * (row + x) + c] = seed >>> 24;
      }
      for (let x = 0; x < size; x += stride) {
        const a = field[4 * (row + x) + c];
        const b = field[4 * (row + (x + stride) % size) + c];
        for (let i = 1; i < stride; i++) {
          const u = i / stride;
          field[4 * (row + x + i) + c] = a + (b - a) * (3 - 2*u) * u * u;
        }
      }
    }
  }
  const texture = new T.DataTexture(field, size, size);
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const vertex = `
  varying vec2 p;
  void main(){
    p = position.xy * 11.;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const fragment = `
  uniform sampler2D paths, noiseMap;
  uniform float incline, phase, time;
  varying vec2 p;
  const float PI = 3.14159265;

  // A polar angle jumps by one revolution at its seam. Keep the derivatives
  // periodic too, otherwise the seam samples the coarsest mip level.
  vec4 filament(vec2 uv) {
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    return textureGrad(noiseMap, uv, dx, dy);
  }

  // Additional background stars, seen through the lens close to the shadow.
  float starlight(vec2 point, float b, float pixel) {
    vec2 sky = point * (1. - 1.69 / (b*b));
    vec2 q = 5. * sky + vec2(2. + sin(phase * 2. * PI), incline);
    vec4 star = textureLod(noiseMap, (floor(q) * vec2(43.,17.) + .5) / 256., 0.);
    vec2 d = fract(q) - .1 - .8 * star.ba;
    float radius = clamp(4.1 * pixel,.029,.062) * (.54 + star.g);
    return smoothstep(.38,.95,star.r) * exp(-dot(d,d) / (radius*radius));
  }

  vec3 photon(float r, float theta, float x, float gain) {
    if (r < .81 || r > 4.42) return vec3(0.);
    float rho = log(r);
    float toward = x / (r + .28);
    float flow = theta + phase - time * .037;
    // Unwrap polar coordinates into an annulus. Different angular velocities
    // for the outer gas and the inner filaments create shear.
    vec4 broad = filament(vec2(flow + time * .021, rho * .091));
    float warp = rho + .045 * (broad.r - .5) + .012 * sin(flow * 31.4159 + rho * 9.);
    vec4 knots = filament(vec2(flow, warp * .35));
    float vein = warp + .012 * (knots.b - .5);
    vec4 wisps = filament(vec2(flow + time * .014, vein * .88));
    vec4 threads = filament(vec2(flow + .004 * knots.g, vein * 1.97));
    float gas = dot(vec4(broad.g, knots.g, wisps.b, threads.a), vec4(.69,.87,.93,.77)) - 1.63;
    gas = exp(2.04 * gas);
    float core = smoothstep(.89,1.22, r) * exp(-1.15 * max(0., r - 1.3));
    float edge = 1. - smoothstep(2.55,4.35,r);
    float falloff = (1. + .58 * toward) / (.5 + .5 * r);
    float light = core * edge * falloff * (.23 + .79 * gas);
    vec3 tint = mix(vec3(1.,.116,.024), vec3(1.,.69,.34), clamp((3.1 - r) * .45 + .32 * toward, 0., 1.));
    return tint * light * gain;
  }

  void main(){
    float b = max(.00001,length(p));
    vec2 dir = p / b;
    float aa = length(dFdx(p));
    if (b > 5.45) discard;
    float line = abs(p.y);
    float rim = abs(b - 1.);
    float top = (incline < 0. ? -1. : 1.) * dir.y;
    float elevation = sin(incline);
    float sine = max(.003,abs(elevation));
    float cosine = cos(incline);
    float angle = atan(sine, -top * cosine);
    vec3 invR = texture2D(paths, (vec2(angle / PI, b / 4.8) * vec2(223.,1023.) + .5) / vec2(224.,1024.)).rgb;
    vec3 r = 1. / max(vec3(.001),invR);
    float theta = atan(-top,dir.x * sine) / (2. * PI);

    float shift = p.x * cosine;
    float separation = smoothstep(.0,.13,sine);
    vec3 front = photon(r.x, theta, shift, 1.78 + .53 * separation);
    // An optically thin sheet becomes subpixel when viewed edge-on.
    // Blend to its integrated intensity inside that footprint.
    float projected = abs(p.y + 1.45 * elevation);
    float thickness = max(.016,aa * 1.38);
    float edgeOn = (1. - smoothstep(.008,thickness * 2.,sine)) * (1. - smoothstep(.04,.23,line));
    float streak = exp(-1.1 * projected / thickness) * (1. - smoothstep(.85,3.8,b));
    front = mix(front, vec3(2.4,1.52,.67) * streak, edgeOn);
    vec3 back = photon(r.y, theta + .5, shift, 1.78 - .52 * separation);
    float transmission = exp(-front.x * 1.38);
    vec3 image = front + back * transmission;
    image += vec3(1.,.47,.16) * transmission * .84 * smoothstep(.8,1.16,r.z) * (1. - smoothstep(1.5,4.,r.z));
    float hole = smoothstep(1. - aa, 1. + aa, b);
    float bias = 1. + .44 * dir.x * cosine;
    float ring = exp(-rim / max(.006,aa * .73));
    float corona = exp(-rim * 11.);
    image += vec3(1.,.62,.27) * bias * (2.32 * ring + .13 * corona) * transmission;
    image += vec3(1.,.21,.042) * bias * hole * .27 * exp(-rim * 3.25);

    // Scattering from the compact, hot inner edge and broad outer dust.
    float caustic = length(vec2((p.x - 1.48) * 1.25, p.y + .21 * elevation));
    float flare = exp(-2.94 * caustic) * (1. - smoothstep(.12,.72,sine));
    image += vec3(.83,.494,.224) * flare;
    float spill = exp(-3.4 * abs(line - .8 * sine)) * hole;
    float belt = exp(-3.3 * projected) * (1. - smoothstep(0.,.68,sine));
    float lens = exp(-projected * 31.) * max(0.,1. - 2. * sine);
    float glow = .16 * spill + .31 * belt + .51 * lens;
    image += vec3(1.,.38,.124) * glow * max(.24,1. + .26 * shift) * (1. - smoothstep(1.7,5.3,b));
    image += vec3(1.,.2,.035) * .39 * exp(-abs(b - 1.34) * 2.18) * hole * bias;
    image *= 1. - smoothstep(4.5, 5.4, b);
    vec3 color = 1. - exp(-image * vec3(1.04,.93,.89));
    if (b > 1. && b < 3.) {
      float stars = starlight(p,b,aa) * smoothstep(1.,1.1,b) * (1. - smoothstep(2.,3.,b));
      color += (1. - color) * stars * vec3(.42,.44,.52);
    }
    float alpha = max(1. - hole, max(color.r, max(color.g,color.b)));
    gl_FragColor = vec4(color,alpha);
  }
`;

export function createEclipse(scene, renderer) {
  const uniforms = {
    paths: { value: lightPaths() }, noiseMap: { value: turbulence() },
    incline: { value: .14 }, phase: { value: 0 }, time: { value: 0 },
  };
  const geometry = new T.PlaneGeometry();
  const material = new T.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment,
    transparent: true, premultipliedAlpha: true, depthWrite: false, depthTest: false,
    toneMapped: false,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = "Photon sphere";
  scene.add(mesh);
  function update({ time, x, y, w, h, size, yaw, pitch, motion }) {
    mesh.position.set(x - w / 2, h / 2 - y, 0);
    mesh.scale.setScalar(size * 11 / 8);
    mesh.rotation.z = .19 + .17 * Math.sin(yaw);
    uniforms.incline.value = .145 + pitch;
    uniforms.phase.value = yaw / (Math.PI * 2);
    uniforms.time.value = motion ? time : 0;
  }
  function dispose() {
    mesh.removeFromParent();
    geometry.dispose();
    material.dispose();
    uniforms.paths.value.dispose();
    uniforms.noiseMap.value.dispose();
  }
  return { update, dispose };
}
