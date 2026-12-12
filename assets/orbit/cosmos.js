import { createStars } from "./stars.js";
import { setupAmbient } from "./ambient.js";

const home = document.querySelector(".launch");
const intro = home.querySelector(".intro");
const world = home.querySelector(".cosmos");
const target = world.querySelector(".orbit-control");
const sky = createStars(world.querySelector(".sky"));
const canvas = world.querySelector(".universe");
const viewer = document.querySelector("#viewer");
const sound = document.querySelector("[data-sound]");
const soundHome = sound.parentElement;
const pause = world.querySelector("[data-pause]");
const expand = world.querySelector("[data-expand]");
const close = world.querySelector("[data-close]");
const zoomButtons = world.querySelectorAll("[data-zoom]");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const stacked = matchMedia("(max-aspect-ratio: 11/10), (max-width: 760px) and (min-height: 600px)");
const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const mix = (a, b, t) => a + (b - a) * t;
const cue = detail => window.dispatchEvent(new CustomEvent("orbital-cue", { detail }));
const spaces = [
  { name: "Spiral Galaxy", scale: 1, load: () => import("./galaxy.js").then(m => m.createGalaxy) },
  { name: "Black Hole", scale: .85, load: () => import("./eclipse.js").then(m => m.createEclipse) },
  { name: "Stellar Nebula", scale: .755, load: () => import("./nebula.js").then(m => m.createNebula) }
];

setupAmbient(sound);
let renderer, camera, Scene, scene;
let transitionStart = -Infinity;
let index = 0, wanted = 0, busy = false, active = false;
let w = 0, h = 0, level = 0, running = !reduced.matches;
let visible = true, request = 0, last = 0, time = 0, scroll = 0;
const pointer = { x: 0, y: 0 }, hand = { x: 0, y: 0 };
const view = { yaw: 0, pitch: 0, zoom: 1 };
const goal = { ...view };
const pointers = new Map();
let distance = 0;

function measure() {
  w = world.clientWidth;
  h = world.clientHeight;
  if (!renderer || !w || !h) return;
  const budget = index === 2 ? 1450000 : 2400000;
  const ratio = Math.min(2, devicePixelRatio, Math.sqrt(budget/(w*h)));
  renderer.setDrawingBufferSize(w, h, ratio);
  Object.assign(camera, { left: -w/2, right: w/2, top: h/2, bottom: -h/2 });
  camera.updateProjectionMatrix();
}

function wake() {
  if (!request && !document.hidden && (visible || viewer.open)) request = requestAnimationFrame(paint);
}
function paint(now) {
  request = 0;
  if (!visible && !viewer.open) return;
  const dt = clamp((now - last)/1000, 0, .064);
  last = now;
  const motion = running && !reduced.matches;
  if (running) time += dt;
  const damp = reduced.matches ? 1 : 1 - Math.exp(-dt*(pointers.size ? 26 : 9));
  const follow = (a,b) => Math.abs(b-a)<.0002 ? b : mix(a,b,damp);
  level = follow(level, Number(viewer.open));
  pointer.x = follow(pointer.x, motion ? hand.x : 0);
  pointer.y = follow(pointer.y, motion ? hand.y : 0);
  for (const k of Object.keys(view)) view[k] = follow(view[k],goal[k]);

  const travel = motion ? scroll*(1-level) : 0;
  sky.update(time,travel,pointer.x,pointer.y,level);
  if (active && w && h) {
    const portrait = stacked.matches;
    const cx = portrait ? .5 : .735;
    const cy = portrait ? .688 : .477;
    const base = portrait ? Math.min(w*1.23,h*.78) : Math.min(w*.736,h*1.30);
    const max = Math.min(w*(portrait ? 1.62 : 1.04),h*1.47);
    const x = w*mix(cx,.50,level) - travel*w*.15 + pointer.x*w*.009;
    const y = h*mix(cy,.49,level) + travel*h*.46 + pointer.y*h*.011;
    const size = mix(base,max,level)*spaces[index].scale*view.zoom*(1+travel*travel*2.25);
    const yaw = view.yaw + pointer.x*.069 + travel*.74;
    const pitch = clamp(view.pitch - pointer.y*.089 - travel*.7,-1,1);
    const jump = motion ? clamp((now-transitionStart)/670) : 0;
    sky.fly(x,y,.98*travel+.89*jump,Math.max(Math.sin(jump*Math.PI),.83*Math.sin(travel*Math.PI)));
    spaces[index].model.update({time,dt,x,y,size,w,h,yaw,pitch,motion: running || time>0});
    renderer.render(scene,camera);
  }
  if (running || level !== Number(viewer.open) || Object.keys(view).some(k=>view[k]!==goal[k])) wake();
}

function onScroll() {
  const bounds = home.getBoundingClientRect();
  scroll = clamp(-bounds.top / bounds.height);
  const amount = reduced.matches ? 0 : scroll;
  intro.style.setProperty("--offset", (amount * bounds.height * .16) + "px");
  intro.style.setProperty("--visibility", 1-clamp((amount-.06)*2.5));
  wake();
}

async function load(i) {
  const space = spaces[i];
  if (!space.pending) {
    space.pending = space.load().then(async make => {
      space.scene = new Scene();
      space.model = make(space.scene,renderer);
      await space.model.ready;
    });
  }
  return space.pending;
}

function reset() {
  goal.yaw = goal.pitch = 0;
  setZoom(1);
  world.classList.remove("has-turned");
  wake();
}

async function showScene(step) {
  wanted = (wanted + step + spaces.length) % spaces.length;
  if (busy) return;
  busy = true;
  world.setAttribute("aria-busy","true");
  try {
    while (wanted !== index) {
      const next = wanted;
      await load(next);
      if (next !== wanted) continue;
      const duration = reduced.matches || !running ? 0 : 260;
      transitionStart = performance.now();
      const out = canvas.animate([{opacity:1,transform:"scale(1)"},{opacity:0,transform:"scale(1.18)"}],
        {duration,fill:"forwards",easing:"ease-in"});
      await out.finished;
      index = next;
      scene = spaces[index].scene;
      reset();
      Object.assign(view,goal);
      measure();
      world.style.setProperty("--progress", ((index+1)/spaces.length*100)+"%");
      world.querySelector("[data-name]").textContent = spaces[index].name;
      world.querySelector("[data-index]").textContent = String(index+1).padStart(2,"0");
      cue("part");
      out.cancel();
      await canvas.animate([{opacity:0,transform:"scale(.82)"},{opacity:1,transform:"scale(1)"}],
        {duration:duration*1.55,easing:"cubic-bezier(.1,.65,.25,1)"}).finished;
    }
  } catch (error) {
    spaces[wanted].pending = null;
    wanted = index;
    console.warn("Could not switch scenes", error);
  } finally {
    busy = false;
    world.removeAttribute("aria-busy");
  }
}

function setZoom(value) {
  goal.zoom = clamp(value,.6,3.6);
  for (const button of zoomButtons) {
    const limit = Number(button.dataset.zoom)>0 ? goal.zoom>=3.6 : goal.zoom<=.6;
    // Keep keyboard focus on the control even at the end of its range.
    button.setAttribute("aria-disabled", String(limit));
  }
  wake();
}
function openViewer() {
  if (viewer.open || !active) return;
  if (!history.state?.cosmos) history.pushState({cosmos:true}, "", location.href);
  viewer.append(world);
  close.before(sound);
  viewer.showModal();
  close.focus({preventScroll:true});
  cue("open");
  measure();
  wake();
}
function exitViewer(){
  if (!viewer.open) return;
  pointers.clear();
  viewer.close();
  home.prepend(world);
  soundHome.prepend(sound);
  setZoom(1);
  measure();
  expand.focus({preventScroll:true});
  if (history.state?.cosmos) history.back();
  cue("close");
}
window.addEventListener("popstate", event => {
  if (event.state?.cosmos) openViewer();
  else exitViewer();
});
viewer.addEventListener("cancel",e => { e.preventDefault(); exitViewer(); });
close.onclick = exitViewer;
expand.onclick = openViewer;
world.querySelector("[data-prev]").onclick = () => showScene(-1);
world.querySelector("[data-next]").onclick = () => showScene(1);
world.querySelector("[data-reset]").onclick = () => { reset(); cue("deploy"); };
for (const button of zoomButtons) button.onclick = () => setZoom(goal.zoom*Math.pow(1.32,+button.dataset.zoom));

function setRunning(value) {
  running = value;
  pause.title = value ? "Pause motion" : "Start motion";
  pause.setAttribute("aria-label",pause.title);
  world.classList.toggle("is-paused",!running);
  wake();
}
pause.onclick = () => setRunning(!running);
setRunning(running);

function turn(dx,dy){
  goal.yaw += dx;
  goal.pitch = clamp(goal.pitch + dy,-1,1);
  world.classList.add("has-turned");
  wake();
}
target.addEventListener("pointerdown", e => {
  if (e.button !== 0) return;
  target.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x:e.clientX, y:e.clientY, moved:0 });
  distance = 0;
});
target.addEventListener("pointermove", e => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX-p.x, dy = e.clientY-p.y;
  p.x = e.clientX; p.y = e.clientY;
  p.moved += Math.abs(dx) + Math.abs(dy);
  if (pointers.size>1 && viewer.open) {
    const [a,b] = pointers.values();
    const d = Math.hypot(a.x-b.x,a.y-b.y);
    if (distance) setZoom(goal.zoom*d/distance);
    distance = d;
    return;
  }
  if (p.moved>2) turn(dx*4.8/Math.min(w,h),dy*3.6/Math.min(w,h));
});
target.addEventListener("pointerup",e=>{
  const p = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if (p && p.moved<4 && !viewer.open) openViewer();
});
target.addEventListener("lostpointercapture",e=>pointers.delete(e.pointerId));
target.addEventListener("wheel",e=>{
  if (!viewer.open) return;
  e.preventDefault();
  setZoom(goal.zoom * Math.exp(-clamp(e.deltaY,-130,130)*.0018));
},{passive:false});
world.addEventListener("keydown",e=>{
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key==="Enter" && e.target===target && !viewer.open) openViewer();
  else if (e.key==="ArrowUp") turn(0,-.135);
  else if (e.key==="ArrowDown") turn(0,.135);
  else if (e.key==="ArrowLeft") turn(-.24,0);
  else if (e.key==="ArrowRight") turn(.24,0);
  else if (viewer.open && ["+","=","-"].includes(e.key)) setZoom(goal.zoom*(e.key==="-"?1/1.24:1.24));
  else if (viewer.open && e.key.toLowerCase()==="r") reset();
  else return;
  e.preventDefault();
});
function track(e){
  if (e.pointerType!=="mouse" || pointers.size || !visible) return;
  hand.x = 2*e.clientX/w-1;
  hand.y = 2*e.clientY/h-1;
}
home.addEventListener("pointermove",track);
viewer.addEventListener("pointermove",track);

if ("IntersectionObserver" in window) {
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if (visible) onScroll();
  }).observe(home);
}
window.addEventListener("scroll",()=>{if(visible)onScroll();},{passive:true});
new ResizeObserver(()=>{measure();onScroll();}).observe(world);
document.addEventListener("visibilitychange",wake);
reduced.addEventListener("change",()=>{setRunning(!reduced.matches);onScroll();});

async function init(){
  const T = await import("./three.module.min.js");
  renderer = new T.WebGLRenderer({canvas, alpha:true, antialias:false, powerPreference:"high-performance"});
  camera = new T.OrthographicCamera(-1,1,1,-1,-3000,3000);
  camera.position.z = 1000;
  Scene = T.Scene;
  measure();
  await load(0);
  scene = spaces[0].scene;
  active = true;
  target.tabIndex = 0;
  world.classList.add("is-ready");
  if (history.state?.cosmos) openViewer();
  onScroll();
  canvas.addEventListener("webglcontextlost",()=>{
    if (viewer.open) exitViewer();
    active=false;
    world.classList.remove("is-ready");
    target.tabIndex=-1;
  });
  canvas.addEventListener("webglcontextrestored",()=>{
    active=true;
    world.classList.add("is-ready");
    target.tabIndex=0;
    wake();
  });
}
init().catch(error=>console.warn("Using the still view of the galaxy",error));
