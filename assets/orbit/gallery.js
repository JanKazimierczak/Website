const gallery = document.querySelector(".selected-work .featured-project-grid");
const cards = [...gallery.querySelectorAll(".featured-project")];
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const number = value => String(value).padStart(2, "0");

for (const [index, card] of cards.entries()) {
  const marker = document.createElement("div");
  marker.className = "work-index";
  marker.setAttribute("aria-hidden", "true");
  marker.innerHTML = `<b>${number(index + 1)}</b><i></i>${number(cards.length)}`;
  marker.style.setProperty("--fraction", (index + 1) / cards.length);
  card.querySelector(".featured-project-copy").prepend(marker);
  card.style.setProperty("--order", index);
  card.style.setProperty("--remaining", cards.length - index - 1);

  const photo = card.querySelector(".featured-project-media");
  photo.addEventListener("pointermove", event => {
    if (!motion.matches || event.pointerType !== "mouse") return;
    const box = photo.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - .5;
    const y = (event.clientY - box.top) / box.height - .5;
    photo.style.setProperty("--pan-x", -x * 4 + "%");
    photo.style.setProperty("--pan-y", -y * 4 + "%");
    photo.style.setProperty("--tilt-x", -y * 10 + "deg");
    photo.style.setProperty("--tilt-y", x * 10 + "deg");
  });
  photo.addEventListener("pointerleave", () => {
    for (const axis of ["pan-x", "pan-y", "tilt-x", "tilt-y"]) photo.style.removeProperty("--" + axis);
  });
}

// Equal grid rows let us read one untransformed box per frame. The last
// sheet ends the stack naturally, with no spacer, snap, or scroll capture.
let step = 0;
let pin = 0;
let frame = 0;
let visible = !("IntersectionObserver" in window);
function paint() {
  frame = 0;
  const travel = (pin - gallery.getBoundingClientRect().top) / step;
  gallery.style.setProperty("--travel", Math.max(0, Math.min(cards.length - 1, travel)).toFixed(4));
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(paint);
}
function measure() {
  const first = cards[0];
  pin = parseFloat(getComputedStyle(gallery).scrollMarginTop);
  const height = first.offsetHeight;
  step = (gallery.offsetHeight - height) / (cards.length - 1);
  const stack = motion.matches && cards.length > 1 && step > 0 && height + pin + 16 <= window.innerHeight;
  gallery.classList.toggle("is-stacking", stack);
  if (stack && visible) {
    window.addEventListener("scroll", schedule, { passive: true });
    schedule();
  } else {
    window.removeEventListener("scroll", schedule);
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

// Tab and Shift+Tab expose the flat list so a covered link can't receive focus.
gallery.addEventListener("focusin", event => {
  if (!event.target.matches(":focus-visible")) return;
  const card = event.target.closest(".featured-project");
  if (card.offsetHeight + pin <= window.innerHeight) {
    card.scrollIntoView({ block: "nearest", behavior: "instant" });
  } else {
    event.target.scrollIntoView({ block: "center", behavior: "instant" });
  }
});
if ("IntersectionObserver" in window) {
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    measure();
  }, { rootMargin: "200px" }).observe(gallery);
}
if ("ResizeObserver" in window) new ResizeObserver(measure).observe(gallery);
window.addEventListener("resize", measure);
window.addEventListener("pageshow", measure);
motion.addEventListener("change", measure);
measure();
