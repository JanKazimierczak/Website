// Seeded positions keep the sky stable through layout changes and still frames.
function randomSequence(seed) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223;
    return (seed >>> 0) / 4294967296;
  };
}

const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const random = randomSequence(461);
const grains = Float32Array.from({ length: 65536 }, random);

function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  const u = smooth(x - i), v = smooth(y - j);
  const a = (i + j * 256) & 65535;
  return mix(
    mix(grains[a], grains[(a + 1) & 65535], u),
    mix(grains[(a + 256) & 65535], grains[(a + 257) & 65535], u), v
  );
}

// Paint the faint, irregular band of dust at low resolution only on resize.
function paintDust(ctx, width, height, slope) {
  const dust = document.createElement("canvas");
  const scale = Math.min(1, 530 / Math.max(width, height));
  dust.width = Math.ceil(width * scale);
  dust.height = Math.ceil(height * scale);
  const brush = dust.getContext("2d");
  const image = brush.createImageData(dust.width, dust.height);
  const aspect = width / height;
  for (let y = 0, p = 0; y < dust.height; y++) {
    const v = y / dust.height;
    for (let x = 0; x < dust.width; x++) {
      const u = x / dust.width;
      const east = smooth(u);
      const light = east * (1 - .56 * (v - .45) ** 2);
      const s = 7 * u * aspect, t = 7 * v;
      const drift = noise(s, t) - .5;
      const axis = v - .45 + (u - .7) * slope + .16 * drift;
      const band = Math.exp(-19 * axis ** 2) - .47 * Math.exp(-280 * axis ** 2);
      const cloud = .5 + drift + .55 * noise(s * 3, t * 3) + .3 * noise(s * 9, t * 9)
        + .18 * noise(s * 21, t * 21);
      const dustLight = band * light * cloud ** 2;
      image.data[p++] = 6 + light + 4 * dustLight;
      image.data[p++] = 7 + 5 * light + 8 * dustLight;
      image.data[p++] = 10 + 13 * light + 12 * dustLight;
      image.data[p++] = 255;
    }
  }
  brush.putImageData(image, 0, 0);
  ctx.drawImage(dust, 0, 0, width, height);
}

const colors = ["#f9fbff", "#e8efff", "#fffaf5", "#bdd8ff", "#ffe1c4"];

function point(ctx, x, y, radius, color, brightness) {
  ctx.globalAlpha = Math.min(1, brightness);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function createStars(canvas) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const sky = document.createElement("canvas");
  const far = sky.getContext("2d", { alpha: false });
  const near = [];
  const flight = [];
  const rand = randomSequence(440);
  for (let n = 0; n < 790; n++) {
    const phi = rand() * Math.PI * 2;
    const d = .02 + .49 * rand();
    flight.push([Math.cos(phi) * d, Math.sin(phi) * d, rand(), rand()]);
  }
  let width, height, ratio, lastTime, lastX, lastY, lastScroll, lastInspect;

  function resize(w, h, dpr) {
    width = w;
    height = h;
    ratio = dpr;
    sky.width = canvas.width = Math.round(w * dpr);
    sky.height = canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    far.setTransform(dpr, 0, 0, dpr, 0, 0);
    const slope = Math.min(1.45, Math.max(.45, .64 * w / h));
    paintDust(far, w, h, slope);

    // A dense layer of distant stars follows the dust. The brighter, nearer
    // points are kept separate for depth-dependent parallax and scintillation.
    const count = Math.min(6000, w * h / 520);
    const rand = randomSequence(37);
    for (let i = 0; i < count; i++) {
      const u = rand();
      const v = rand() < .6 ? rand() : .45 - (u - .7) * slope + (rand() + rand() + rand() - 1.5) * .25;
      const strength = (.39 + .61 * smooth(u)) * (.19 + .66 * rand() ** 3);
      point(far, w * u, h * v, .3 + .45 * rand() ** 2, colors[Math.floor(rand() * 4)], strength);
    }
    near.length = 0;
    const next = randomSequence(105);
    for (let i = 0; i < Math.min(260, w * h / 6900); i++) {
      const u = next();
      const depth = .25 + .75 * next();
      const glow = i % 11 === 0;
      near.push({
        x: u * w, y: (next() * 1.16 - .14) * h, depth,
        radius: glow ? 1.12 : .48 + .46 * depth,
        brightness: (.29 + .71 * smooth(u)) * (glow ? 1 : .46 + next() * .49),
        phase: next() * Math.PI * 2, speed: .55 + next() * 1.25,
        color: colors[Math.floor(next() * colors.length)], glow
      });
    }
  }

  function update(time, scroll = 0, pointerX = 0, pointerY = 0, inspect = 0) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(3800000 / (w * h)));
    if (w !== width || h !== height || ratio !== dpr) resize(w, h, dpr);
    else if (time >= lastTime && time - lastTime < 1 / 24 && lastX === pointerX &&
      lastY === pointerY && lastScroll === scroll && lastInspect === inspect) return;
    lastTime = time;
    lastX = pointerX;
    lastY = pointerY;
    lastScroll = scroll;
    lastInspect = inspect;

    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0, w, h);
    const dx = -pointerX * 9 - inspect * Math.min(72, w * .07) + 3 * Math.sin(time * .09);
    const dy = pointerY * 7 + scroll * h * .16 + 2 * Math.sin(time * .11);
    for (const star of near) {
      const x = star.x + dx * star.depth;
      const y = star.y + dy * star.depth;
      const brightness = star.brightness * (.85 + .24 * Math.sin(time * star.speed + star.phase));
      if (star.glow) {
        const halo = ctx.createRadialGradient(x, y, 0, x, y, 10);
        halo.addColorStop(0, star.color);
        halo.addColorStop(.26, star.color + "38");
        halo.addColorStop(1, star.color + "00");
        ctx.globalAlpha = brightness * .54;
        ctx.fillStyle = halo;
        ctx.fillRect(x - 10, y - 10, 20, 20);
      }
      point(ctx, x, y, star.radius, star.color, brightness);
    }
  }
  // Project a short exposure along the camera's path through the stars.
  // Only drawn as a scene changes or the user scrolls out of the sky.
  function fly(cx, cy, distance, strength) {
    if (strength < .01) return;
    const radius = Math.min(width, height) * .77;
    for (const [u,v,offset,lum] of flight) {
      const z = 1 - ((offset + distance) % 1);
      const scale = radius / Math.max(z,.03);
      const x = cx + u * scale, y = cy + v * scale;
      if (x < 0 || x > width || y < 0 || y > height) continue;
      const last = radius / (z + strength*.036);
      ctx.globalAlpha = strength * Math.min(1, z*11) * (.15 + .52*lum) * (1-z);
      ctx.strokeStyle = lum < .45 ? "#8ba3ff" : "#fff1ff";
      ctx.lineWidth = .38 + lum*.88;
      ctx.beginPath();
      ctx.moveTo(cx+u*last,cy+v*last);
      ctx.lineTo(x,y);
      ctx.stroke();
    }
    lastScroll = -1;
  }
  return { update, fly };
}
