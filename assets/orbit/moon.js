// NASA Goddard CGI Moon Kit, LROC albedo and LOLA elevation.
// The 4K height map stores 60 metres per grey level, centred at 128.
export async function makeMoon(THREE) {
  const loader = new THREE.TextureLoader();
  const [albedo, relief] = await Promise.all(["albedo", "relief"].map(async (name) => {
    const texture = await loader.loadAsync(new URL(`./moon-${name}.webp`, import.meta.url).href);
    texture.wrapS = THREE.RepeatWrapping;
    texture.format = THREE.RedFormat;
    return texture;
  }));

  // Centre the prime meridian on the camera, keeping the orbit controller's rotation at zero.
  const sphere = new THREE.SphereGeometry(1, 256, 128, -Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: { albedo: { value: albedo }, relief: { value: relief } },
    vertexShader: `
      uniform sampler2D relief;
      varying vec2 coord;
      varying vec3 radial, east;

      void main() {
        coord = uv;
        radial = normalMatrix * normal;
        east = normalMatrix * cross(vec3(0, 1, 0), normal);
        float altitude = (texture2D(relief, uv).r * 255.0 - 128.0) * 60.0;
        vec3 point = position * (1.0 + altitude / 1737400.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(point, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D albedo, relief;
      varying vec2 coord;
      varying vec3 radial, east;

      float terrain(vec2 uv) {
        return texture2D(relief, uv, -0.65).r;
      }

      void main() {
        vec3 n = normalize(radial);
        vec3 u = normalize(east);
        vec3 v = cross(n, u);

        // Estimate the slope in local metres, compensating for meridian convergence.
        const vec2 pixel = vec2(1.0/4096.0, 1.0/2048.0);
        float stepSize = clamp(length(fwidth(coord) / pixel) * 0.55, 1.0, 6.0);
        vec2 d = pixel * stepSize;
        float dx = terrain(coord + vec2(d.x, 0)) - terrain(coord - vec2(d.x, 0));
        float dy = terrain(coord + vec2(0, d.y)) - terrain(coord - vec2(0, d.y));
        float latitudeScale = max(0.12, sin(3.14159265 * coord.y));
        float slope = (60.0 * 255.0) / (2.0 * 2665.0 * stepSize);
        vec3 normal = normalize(n - 2.1 * slope * (u * dx / latitudeScale + v * dy));

        // A distant sun. Suppress direct illumination beyond the geometric horizon.
        vec3 sun = normalize(vec3(-0.79, 0.51, 0.38));
        float incidence = max(dot(normal, sun), 0.0);
        float horizon = smoothstep(-0.105, 0.10, dot(n, sun));
        float light = horizon * incidence * (0.60 + 0.68 / (incidence + max(n.z, 0.14)));
        float rock = texture2D(albedo, coord, -0.6).r;
        vec3 day = vec3(0.955, 0.967, 1.0) * light * rock * rock * 1.86;
        vec3 night = vec3(0.012, 0.014, 0.025) * rock * (0.62 + 0.38 * normal.z);
        gl_FragColor = vec4(day + night, 1.0);
        #include <colorspace_fragment>
      }
    `
  });
  return new THREE.Mesh(sphere, material);
}
