import { makeMoon } from "./moon.js";
import { makeProbe } from "./probe.js";

// All distances in the assembly use lunar radii. The ellipse on screen is the
// projection of a circular trajectory, so the Moon occludes its far side.
const radius = 1.43;

export async function makeOrbit(THREE) {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, .5, -.5, .1, 10);
  camera.position.z = 4;
  const assembly = new THREE.Group();
  const track = new THREE.Group();
  const moon = await makeMoon(THREE);
  const probe = makeProbe(THREE);
  const uniforms = {
    pathRadius: { value: radius },
    clock: { value: 0 },
    pixelRatio: { value: 1 }
  };
  track.add(trajectory(THREE, uniforms), glints(THREE, uniforms));
  assembly.add(moon, track, probe);
  const sun = new THREE.DirectionalLight(0xfff5e7, 3.65);
  sun.position.set(-.79, .51, .54);
  const rim = new THREE.DirectionalLight(0xd9e6ff, 2.3);
  rim.position.set(.75, .18, -.72);
  scene.add(assembly, sun, rim, new THREE.HemisphereLight(0xf0f6ff, 0xaba4bb, .76));

  let entered = 0;
  let lastProgress = 0;
  function render(renderer, aspect, time, progress, spinX, spinY, pointer) {
    // Start each approach in the foreground, even after a long stay in wave mode.
    if (progress > lastProgress && lastProgress < .99) entered = time;
    lastProgress = progress;
    if (!progress) return;
    const elapsed = time - entered;
    const approach = 1 - progress;
    const portrait = aspect <= 1.1;
    const scale = portrait ? Math.min(.295 * aspect, .175) : Math.min(.18 * aspect, .30);
    const center = portrait ? 0 : .24 * aspect;
    camera.left = -aspect / 2;
    camera.right = aspect / 2;
    camera.updateProjectionMatrix();
    assembly.scale.setScalar(scale * (1 - .22 * approach));
    assembly.position.set(
      center + approach * (aspect / 2 - center + 1.7 * scale),
      (portrait ? -.12 : .01) + .09 * approach,
      0
    );
    moon.rotation.set(
      spinX - .047 * pointer.y,
      spinY + .045 * pointer.x + .024 * elapsed - .72 * approach,
      0,
      "YXZ"
    );
    track.rotation.set(-1.22 + .037 * pointer.y, 0, .75 + .038 * pointer.x - .21 * approach, "ZXY");

    // Linger on the near pass. The spacecraft attitude is independent of the
    // orbital plane, keeping the solar panels facing the light as it banks.
    const phase = 3.32 + .235 * elapsed;
    const angle = phase - .34 * Math.cos(phase) - .75 * approach;
    const x = Math.cos(angle), y = Math.sin(angle);
    probe.position.set(radius * x, radius * y, 0).applyQuaternion(track.quaternion);
    probe.scale.setScalar(.375 - .04 * y - .024 * x);
    probe.rotation.set(.09 + .21 * y, -.23 - .14 * x, -.66 - .31 * x + .10 * y);

    uniforms.clock.value = elapsed;
    uniforms.pixelRatio.value = renderer.getPixelRatio();
    renderer.clearDepth();
    renderer.render(scene, camera);
  }
  return { render };
}

function trajectory(THREE, uniforms) {
  // One transparent strip carries both the main track and the calibration
  // marks. Screen-space derivatives keep the stroke fine at any inclination.
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 point;
      void main() {
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float pathRadius, clock, pixelRatio;
      varying vec2 point;
      void main() {
        float offset = length(point) - pathRadius;
        float pixel = length(vec2(dFdx(offset), dFdy(offset)));
        float d = abs(offset) / pixel;
        float phase = atan(point.y, point.x);
        float dash = smoothstep(.40, .60, cos(phase * 120. - clock));
        float line = 1. - smoothstep(.0, 1.25, d / pixelRatio);
        float glow = exp(-.55 * d / pixelRatio);
        float parallel = abs(offset - .06) / pixel;
        float marks = 1. - smoothstep(.0, 1., parallel / pixelRatio);
        float specular = pow(max(0., cos(phase - clock * .42 - .42)), 28.);
        float strength = .68 - .17 * sin(phase) + .18 * specular;
        float alpha = strength * (.86 * line + .25 * dash * marks + (.14 + .3 * specular) * glow);
        gl_FragColor = vec4(1., .51 + .33 * specular, .295 + .26 * specular, alpha);
        #include <colorspace_fragment>
      }
    `
  });
  return new THREE.Mesh(new THREE.RingGeometry(radius - .2, radius + .2, 192), material);
}

function glints(THREE, uniforms) {
  // Phase, angular velocity and relative brightness of each registration light.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([
    .42, .42, 1, 2.96, 0, .63, 4.97, 0, .74, 6.08, 0, .51
  ], 3));
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float pathRadius, clock, pixelRatio;
      void main() {
        float angle = position.x + clock * position.y;
        vec2 point = pathRadius * vec2(cos(angle), sin(angle));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 0., 1.);
        gl_PointSize = 34. * pixelRatio * position.z;
      }
    `,
    fragmentShader: `
      void main() {
        vec2 p = abs(2. * gl_PointCoord - 1.);
        float r = length(p);
        float core = 1. - smoothstep(.06, .13, r);
        float rays = exp(-min(25. * p.x, 40. * p.y)) * (1. - smoothstep(.0, 1., r));
        gl_FragColor = vec4(1., .41 + .38 * core, .16 + .52 * core, core + .38 * rays + .8 * exp(-5. * r));
        #include <colorspace_fragment>
      }
    `
  });
  const lights = new THREE.Points(geometry, material);
  lights.frustumCulled = false;
  return lights;
}
