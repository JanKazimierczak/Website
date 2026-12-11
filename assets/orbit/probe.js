// The complete spacecraft spans two scene units, tip to tip. Its boresight is +Z.
export function makeProbe(THREE) {
  const {
    BoxGeometry, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute,
    Group, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3
  } = THREE;
  const probe = new Group();
  const point = xyz => new Vector3(...xyz);
  const up = point([0, 1, 0]);
  const out = point([0, 0, 1]);
  const frame = (origin, rotation = new Quaternion()) =>
    new Matrix4().makeRotationFromQuaternion(rotation).setPosition(...origin);
  const body = frame([0, -.025, 0], new Quaternion().setFromEuler(new THREE.Euler(.18, -.31, 0, "YXZ")));
  const steel = 0xb3b8bd, graphite = 0x292a31, white = 0xf4f2e8, gold = 0xeea43c;
  const finish = (metalness, roughness, options = {}) =>
    new MeshStandardMaterial({ vertexColors: true, metalness, roughness, ...options });
  const metal = finish(.38, .32);
  const ceramic = finish(.06, .56);
  const foil = finish(.36, .29);
  const solar = finish(.23, .3, { map: solarCells(THREE), side: THREE.DoubleSide });

  // Collapse all the fixed hardware into one indexed mesh per surface finish.
  const batches = new Map();
  function add(basis, shape, surface, tint, center = [0, 0, 0], rotation) {
    if (!batches.has(surface)) batches.set(surface, { xyz: [], normals: [], colors: [], uv: [], indices: [] });
    const data = batches.get(surface);
    const start = data.xyz.length / 3;
    const color = new Color(tint);
    shape.applyMatrix4(frame(center, rotation).premultiply(basis));
    const { position, normal, uv } = shape.attributes;
    for (let i = 0; i < position.count; i++) {
      data.xyz.push(position.getX(i), position.getY(i), position.getZ(i));
      data.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      data.colors.push(color.r, color.g, color.b);
      if (surface.map) data.uv.push(uv.getX(i), uv.getY(i));
    }
    const index = shape.index;
    for (let i = 0; i < (index?.count ?? position.count); i++) {
      data.indices.push(start + (index ? index.getX(i) : i));
    }
  }
  function box(basis, position, size, color, surface = metal) {
    add(basis, new BoxGeometry(...size), surface, color, position);
  }
  function rod(basis, a, b, radius, color, end = radius, sides = 10, surface = metal) {
    const direction = point(b).sub(point(a));
    const mid = point(a).lerp(point(b), .5);
    const shape = new CylinderGeometry(end, radius, direction.length(), sides);
    add(basis, shape, surface, color, mid.toArray(), new Quaternion().setFromUnitVectors(up, direction.normalize()));
  }
  function cable(basis, points, color, radius = .003) {
    const curve = new THREE.CubicBezierCurve3(...points.map(point));
    add(basis, new THREE.TubeGeometry(curve, 14, radius, 5), metal, color);
  }

  // A creased gold blanket. Taper displacements at the seams to keep all six faces closed.
  const blanket = new BoxGeometry(.336, .326, .286, 17, 16, 14);
  const { position, normal, uv } = blanket.attributes;
  let seed = 937;
  for (let i = 0; i < position.count; i++) {
    seed = (seed * 16807) % 2147483647;
    const u = uv.getX(i), v = uv.getY(i);
    const edge = Math.min(u, v, 1 - u, 1 - v);
    const offset = (.014 * seed / 2147483647 - .005) * Math.min(1, 18 * edge);
    const p = new Vector3().fromBufferAttribute(position, i);
    p.addScaledVector(new Vector3().fromBufferAttribute(normal, i), offset);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  const crinkles = blanket.toNonIndexed();
  crinkles.computeVertexNormals();
  add(body, crinkles, foil, 0xf7a437);

  for (const side of [-1, 1]) {
    const x = side * .166;
    box(body, [0, side * .161, 0], [.354, .018, .312], steel);
    box(body, [0, side * .14, 0], [.348, .011, .307], graphite);
    box(body, [x, 0, .145], [.012, .316, .012], white);
    box(body, [x, 0, -.145], [.012, .316, .012], steel);
    box(body, [x * .69, 0, .15], [.007, .313, .008], 0x653720);
    box(body, [x, .018, -.024], [.042, .199, .16], graphite);
    for (let i = 0; i < 7; i++) {
      box(body, [x * 1.14, i * .026 - .06, -.023], [.014, .018, .152], steel);
    }
    box(body, [x * .51, .181, 0], [.136, .036, .23], white, ceramic);
    box(body, [x * .58, -.18, .024], [.096, .031, .19], graphite);
    rod(body, [x * .94, -.163, .07], [x * 1.55, -.322, .068], .003, steel);
    rod(body, [x * 1.55, -.322, .068], [x * 1.59, -.332, .068], .006, white);
  }

  // Multilayer optical baffle, aperture and side-mounted electronics.
  box(body, [-.027, -.016, .15], [.166, .164, .031], graphite);
  function lens(depth, radius, color) {
    rod(body, [-.027, -.016, depth], [-.027, -.016, depth + .019], radius, color, radius, 32);
  }
  lens(.163, .082, white);
  lens(.182, .071, graphite);
  lens(.201, .076, steel);
  lens(.22, .067, 0x15161d);
  lens(.224, .051, 0x1d384c);
  lens(.226, .041, 0x090b13);
  box(body, [.097, -.05, .161], [.043, .11, .027], graphite);
  for (let i = 0; i < 4; i++) box(body, [.097, -.085 + .024 * i, .178], [.034, .012, .011], white);
  cable(body, [[.02, -.14, .155], [.045, -.25, .2], [.156, -.187, .2], [.14, -.048, .125]], gold, .005);
  box(body, [0, 0, -.151], [.217, .241, .026], white, ceramic);
  for (let i = 0; i < 9; i++) box(body, [0, i * .024 - .096, -.167], [.2, .009, .013], steel);
  rod(body, [0, -.167, 0], [0, -.221, 0], .085, steel, .07, 24);
  rod(body, [0, -.221, 0], [0, -.253, 0], .07, graphite, .07, 24);
  rod(body, [0, -.253, 0], [0, -.262, 0], .071, gold, .071, 24);
  rod(body, [.129, .165, -.087], [.212, .403, -.125], .004, white);
  rod(body, [.212, .403, -.125], [.222, .43, -.13], .007, gold);

  // Spun parabolic antenna with a rolled lip, three stays, and a suspended feed.
  const axis = point([-.43, .54, .77]).normalize();
  const dish = frame([-.015, .254, .149], new Quaternion().setFromUnitVectors(out, axis));
  rod(dish, [0, 0, -.19], [0, 0, -.026], .04, graphite, .04, 16);
  rod(dish, [0, 0, -.08], [0, 0, -.003], .043, steel, .079, 16);
  const section = [];
  for (let i = 0; i <= 12; i++) {
    const t = 1 - i / 12;
    section.unshift(new THREE.Vector2(.201 * t, .063 * t * t - .009));
    section.push(new THREE.Vector2(.201 * t, .063 * t * t));
  }
  const surface = new THREE.LatheGeometry(section, 48);
  add(dish, surface.rotateX(Math.PI / 2), ceramic, white);
  add(dish, new THREE.TorusGeometry(.2, .005, 6, 48), metal, steel, [0, 0, .06]);
  for (let i = 0; i < 3; i++) {
    const a = Math.PI * (2 * i / 3 + .5);
    rod(dish, [.194 * Math.cos(a), .194 * Math.sin(a), .06], [0, 0, .161], .0038, graphite);
  }
  rod(dish, [0, 0, .133], [0, 0, .159], .027, gold, .016);
  rod(dish, [0, 0, .159], [0, 0, .199], .021, graphite);
  rod(dish, [0, 0, .199], [0, 0, .209], .022, white);

  // Three independently framed panels on each axle.
  for (const s of [-1, 1]) {
    const wing = frame([0, -.02, 0], new Quaternion().setFromAxisAngle(point([1, 0, 0]), s * .24 - .1));
    rod(wing, [.13 * s, 0, 0], [.36 * s, 0, 0], .016, steel);
    rod(wing, [.201 * s, 0, 0], [.257 * s, 0, 0], .035, graphite);
    rod(wing, [.244 * s, 0, 0], [.27 * s, 0, 0], .036, gold);
    for (const y of [-1, 1]) {
      rod(wing, [.28 * s, 0, 0], [.365 * s, .132 * y, 0], .005, steel);
      box(wing, [.678 * s, .156 * y, 0], [.644, .006, .015], steel);
    }
    cable(wing, [[.166 * s, -.034, .051], [.252 * s, -.132, .03], [.298 * s, -.032, .02], [.359 * s, -.067, 0]], gold);
    for (let i = 0; i < 4; i++) {
      const x = (.36 + .212 * i) * s;
      box(wing, [x, 0, 0], [.008, .312, .014], steel);
      box(wing, [x, 0, .009], [.008, .031, .007], gold);
      if (i === 3) continue;
      add(wing, new THREE.PlaneGeometry(.206, .31), solar, i === 1 ? 0xe4ebff : 0xffffff, [x + .106 * s, 0, 0]);
      box(wing, [x + .106 * s, 0, 0], [.206, .003, .01], steel);
    }
  }
  for (const [material, data] of batches) {
    const mesh = new BufferGeometry();
    mesh.setAttribute("position", new Float32BufferAttribute(data.xyz, 3));
    mesh.setAttribute("normal", new Float32BufferAttribute(data.normals, 3));
    mesh.setAttribute("color", new Float32BufferAttribute(data.colors, 3));
    if (material.map) mesh.setAttribute("uv", new Float32BufferAttribute(data.uv, 2));
    mesh.setIndex(data.indices);
    probe.add(new Mesh(mesh, material));
  }
  return probe;
}

// Mipmapped cell details keep the fine electrical traces stable at orbital scale.
function solarCells(THREE) {
  const w = 256, h = 384;
  const pixels = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = Math.abs(x % 64 - 31.5), v = Math.abs(y % 64 - 31.5);
      const n = 4 * (y * w + x);
      const glare = Math.max(0, 1 - Math.abs(x + .53 * y - 282) / 132);
      const value = 9 * Math.sin(11 * (x >> 6) + 7 * (y >> 6)) + 44 * glare + (y % 4 === 0 ? 12 : 0);
      if (u > 30 || v > 30 || u + v > 55) pixels.set([115, 126, 150], n);
      else if (u < 1) pixels.set([140, 152, 178], n);
      else pixels.set([17 + value, 41 + value, 82 + value * 1.17], n);
      pixels[n + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}
