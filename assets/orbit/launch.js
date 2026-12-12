const root = document.documentElement;
const intro = document.querySelector("[data-engine]");
const stage = document.querySelector(".launch");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = n => Math.min(1, Math.max(0, n));
const active = () => root.classList.contains("igniting");
let loading, frameCallback, idle, transition;

// This layer only exists for the initial shot. The final rendered frame
// belongs to the page and responds to scroll without a second playback.
function reveal(quick = false) {
  if (!active()) return;
  clearTimeout(loading);
  clearTimeout(window.entranceFallback);
  if (frameCallback) intro.cancelVideoFrameCallback?.(frameCallback);
  intro.pause();
  root.classList.remove("igniting");
  if (!motion.matches && !document.hidden && window.scrollY < stage.clientHeight) {
    root.classList.add("arriving");
    root.classList.toggle("quick", quick);
    transition = setTimeout(finish, 1440);
  } else {
    finish();
  }
}
function finish() {
  root.classList.remove("arriving", "quick");
  clearTimeout(transition);
  // Let the browser discard the decoder and any outstanding requests.
  if (intro.isConnected) {
    intro.parentElement.remove();
    intro.replaceChildren();
    intro.load();
  }
}

function frame() {
  if (!active()) return;
  // Follow the camera pan when the viewport crops the sides of the shot.
  const x = clamp((intro.currentTime - 7.6) / 3.5);
  const settle = clamp((intro.currentTime - 12.3) / 2.68);
  const side = x * x * (3 - 2 * x);
  const landing = settle * settle * (3 - 2 * settle);
  intro.style.setProperty("--framing", 50 + 45 * side - 21.5 * landing + "%");
  intro.style.setProperty("--wide", side - landing);
  frameCallback = intro.requestVideoFrameCallback?.(frame);
}
function watchLoad() {
  clearTimeout(loading);
  if (active() && !document.hidden) loading = setTimeout(() => reveal(true), 4500);
}
function resume() {
  if (!active() || !intro.paused || document.hidden || intro.ended) return;
  watchLoad();
  intro.play().catch(error => {
    if (error.name !== "AbortError") reveal(true);
  });
}

if (active()) {
  clearTimeout(window.entranceFallback);
  intro.muted = true;
  intro.addEventListener("playing", () => clearTimeout(loading));
  intro.addEventListener("waiting", watchLoad);
  intro.addEventListener("ended", () => reveal());
  // An unmatched portrait source can emit an error while the landscape
  // source loads normally. Only abandon the selected animation on failure.
  intro.addEventListener("error", () => reveal(true));
  if (!intro.requestVideoFrameCallback) intro.addEventListener("timeupdate", frame);
  frame();
  resume();
  document.addEventListener("visibilitychange", () => {
    if (!active()) return;
    if (document.hidden) {
      clearTimeout(loading);
      intro.pause();
    } else {
      resume();
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" || event.key === "PageDown") reveal(true);
  });
  document.querySelector(".skip-link").addEventListener("focus", () => reveal(true));
  window.addEventListener("pagehide", () => {
    reveal(true);
    finish();
  });
} else {
  finish();
}

for (const home of document.querySelectorAll('.site-header a[href="index.html"]')) {
  home.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    reveal(true);
    window.scrollTo({ top: 0, behavior: motion.matches ? "instant" : "smooth" });
    if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
  });
}

// Ordinary scrolling carries the engine up and away as the projects move in.
let visible = true;
function moveStage() {
  idle = 0;
  const bounds = stage.getBoundingClientRect();
  if (bounds.top < -6) reveal(true);
  const travel = motion.matches ? 0 : clamp(-bounds.top / bounds.height);
  const flight = travel * (2 - travel);
  stage.style.setProperty("--drift-x", 12 * flight + "%");
  stage.style.setProperty("--drift-y", -28 * flight + "%");
  stage.style.setProperty("--scale", 1 + flight * .40);
  stage.style.setProperty("--roll", -9 * flight + "deg");
  stage.style.setProperty("--copy-y", .135 * travel * bounds.height + "px");
  stage.style.setProperty("--copy-opacity", 1 - clamp((travel - .14) * 1.88));
  stage.style.setProperty("--cue-opacity", 1 - clamp(travel * 3.92));
}
function queueStage() {
  if ((visible || active()) && !idle) idle = requestAnimationFrame(moveStage);
}
window.addEventListener("scroll", queueStage, { passive: true });
window.addEventListener("resize", queueStage);
motion.addEventListener("change", () => {
  if (motion.matches) reveal(true);
  moveStage();
});
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) reveal(true);
    queueStage();
  }).observe(stage);
}
moveStage();
