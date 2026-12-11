import { makeWaves } from "./waves.js";

const launch = document.querySelector(".launch");
const sky = launch.querySelector(".sky");
const pause = launch.querySelector("[data-pause]");
const switcher = launch.querySelector("[data-scene]");
const drag = launch.querySelector(".moon-control");
const intro = launch.querySelector(".intro");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const clock = launch.querySelector("time");
const local = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Toronto", hourCycle: "h23", hour: "2-digit", minute: "2-digit",
  second: "2-digit", timeZoneName: "short"
});
function updateClock() {
  const now = new Date();
  clock.textContent = local.format(now);
  clock.dateTime = now.toISOString();
}
updateClock();
setInterval(updateClock, 1000);

// The poster and all links work independently of WebGL.
async function start() {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!context) return;
  const THREE = await import("./three.module.min.js");
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.autoClear = false;
  const waves = makeWaves(THREE);
  const { time, aspect, orbit, pointer, ripple, scroll, density } = waves.uniforms;
  const target = new THREE.Vector2();
  let paused = motion.matches;
  let visible = true, frame = 0, last = 0;
  let quality = 1, slowFrames = 0;
  let lunar, preparation;
  let spinX = 0, spinY = 0, grabbed = false, x, y;
  let transition = 0, destination = 0;
  let lost = false;
  sky.append(canvas);

  function schedule() {
    if (frame || !visible || document.hidden || lost) return;
    frame = requestAnimationFrame(render);
  }
  function render(now) {
    frame = 0;
    if (!visible || lost) return;
    const elapsed = last ? (now - last) / 1000 : 0;
    if (elapsed > 0 && elapsed < .015 && !paused) return schedule();
    const dt = Math.min(.08, elapsed);
    // Reduce fill cost on older GPUs without changing the layout or pace.
    if (!paused && quality > .55) {
      slowFrames = elapsed > .043 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames >= 16) {
        quality *= .74;
        slowFrames = 0;
        resize();
      }
    }
    last = now;
    if (!paused) {
      time.value += dt;
      pointer.value.lerp(target, 1 - Math.exp(-4.5 * dt));
      scroll.value = Math.min(1, Math.max(0, -launch.getBoundingClientRect().top / launch.clientHeight));
    }
    if (destination !== transition) {
      const step = paused ? 1 : Math.min(.5, elapsed / 1.06);
      transition = destination ? Math.min(1, transition + step) : Math.max(0, transition - step);
      orbit.value = transition * transition * (3 - 2 * transition);
    }
    waves.render(renderer);
    lunar?.render(renderer, aspect.value, time.value, orbit.value, spinX, spinY, pointer.value);
    sky.classList.add("ready");
    if (!paused || transition !== destination) schedule();
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = launch;
    aspect.value = width / height;
    const ratio = quality * Math.min(devicePixelRatio, 2, Math.sqrt(3100000 / (width * height)));
    density.value = ratio * THREE.MathUtils.clamp(width/1450, .8, 1.55);
    renderer.setDrawingBufferSize(width, height, ratio);
    schedule();
  }
  new ResizeObserver(resize).observe(launch);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    if (visible) schedule();
  }).observe(launch);
  document.addEventListener("visibilitychange", schedule);
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    sky.classList.remove("ready");
    launch.classList.remove("is-orbit");
    drag.hidden = pause.hidden = switcher.hidden = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    lost = false;
    pause.hidden = switcher.hidden = false;
    changeScene(false);
    transition = orbit.value = 0;
    resize();
  });

  function setPause(state) {
    last = 0;
    paused = state;
    pause.setAttribute("aria-label", paused ? "Play animation" : "Pause animation");
    launch.classList.toggle("paused", paused);
    schedule();
  }
  motion.addEventListener("change", () => setPause(motion.matches));
  pause.addEventListener("click", () => setPause(!paused));
  function locate(event) {
    const box = sky.getBoundingClientRect();
    target.set(2*(event.clientX-box.left)/box.width-1, 1-2*(event.clientY-box.top)/box.height);
  }
  launch.addEventListener("pointermove", locate);
  launch.addEventListener("pointerleave", () => target.set(0,0));
  launch.addEventListener("pointerdown", event => {
    if (paused || destination || event.target.closest("a,button")) return;
    locate(event);
    ripple.value.set(target.x, target.y, time.value);
  });
  drag.addEventListener("pointerdown", event => {
    if (!event.isPrimary) return;
    drag.setPointerCapture(event.pointerId);
    grabbed = true;
    x = event.clientX;
    y = event.clientY;
  });
  drag.addEventListener("lostpointercapture", () => { grabbed = false; });
  drag.addEventListener("pointermove", event => {
    if (!event.isPrimary || !grabbed) return;
    spinY += (event.clientX - x) * 4 / drag.clientWidth;
    spinX += (event.clientY - y) * 4 / drag.clientHeight;
    x = event.clientX;
    y = event.clientY;
    schedule();
  });
  drag.addEventListener("keydown", event => {
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault();
    if (event.key === "ArrowLeft") spinY -= .2;
    if (event.key === "ArrowRight") spinY += .2;
    if (event.key === "ArrowUp") spinX -= .2;
    if (event.key === "ArrowDown") spinX += .2;
    schedule();
  });
  function changeScene(enter) {
    destination = Number(enter);
    last = 0;
    if (paused) transition = orbit.value = destination;
    if (enter) spinX = spinY = 0;
    launch.classList.toggle("is-orbit", enter);
    drag.hidden = !enter;
    switcher.querySelector("span").textContent = enter ? "Back to waves" : "Enter orbit";
    if (!paused) {
      intro.animate([
        { opacity: 0, filter: "blur(12px)", translate: "0 18px" },
        { opacity: 1, filter: "blur(0)", translate: "0" }
      ], { duration: 780, delay: 120, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" });
    }
    window.dispatchEvent(new Event("orbit:change"));
    schedule();
  }
  // Fetch the terrain only if the visitor shows interest in this scene.
  function prepare() {
    preparation ??= import("./lunar.js").then(module => module.makeOrbit(THREE));
    return preparation;
  }
  for (const event of ["pointerenter", "focus"]) {
    switcher.addEventListener(event, () => prepare().catch(() => { preparation = null; }));
  }
  switcher.addEventListener("click", async () => {
    if (switcher.getAttribute("aria-busy") === "true") return;
    if (!lunar) {
      switcher.setAttribute("aria-busy", "true");
      switcher.querySelector("span").textContent = "Loading…";
      try {
        lunar = await prepare();
      } catch {
        preparation = null;
        switcher.querySelector("span").textContent = "Retry orbit";
        return;
      } finally {
        switcher.removeAttribute("aria-busy");
      }
    }
    if (!lost) changeScene(!destination);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && destination && !document.querySelector(".mobile-nav.is-open")) {
      if (document.activeElement === drag) switcher.focus({ preventScroll: true });
      changeScene(false);
    }
  });
  pause.hidden = switcher.hidden = false;
  setPause(paused);
  resize();
}

start().catch(error => console.warn("Static wave scene in use.", error));

for (const link of document.querySelectorAll(".featured-project-media")) {
  link.addEventListener("pointermove", event => {
    if (motion.matches || event.pointerType !== "mouse") return;
    const box = link.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    link.style.setProperty("--pitch", (0.5 - y)*7 + "deg");
    link.style.setProperty("--yaw", (x - 0.5)*8 + "deg");
    link.style.setProperty("--light-x", x*100 + "%");
    link.style.setProperty("--light-y", y*100 + "%");
  });
  link.addEventListener("pointerleave", () => {
    link.style.removeProperty("--pitch");
    link.style.removeProperty("--yaw");
  });
}
