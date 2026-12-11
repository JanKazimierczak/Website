// Synthesize one stereo take only after opt-in. The video supplies all cue times.
const video = document.querySelector("[data-engine]");
const toggle = document.querySelector("[data-sound]");
const AudioEngine = window.AudioContext || window.webkitAudioContext;

function rise(t, width) {
  const x = Math.min(1, Math.max(0, t / width));
  return x * x * (3 - 2 * x);
}

function designSound(context) {
  const rate = 24000;
  const { duration, dataset } = video;
  const ignition = Number(dataset.ignition ?? duration * 0.3);
  const surge = Number(dataset.surge ?? duration * 0.55);
  const buffer = context.createBuffer(2, Math.round(duration * rate), rate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const echoL = Math.round(rate * 0.109);
  const echoR = Math.round(rate * 0.173);
  let sub = 0, low = 0, mid = 0, high = 0, airL = 0, airR = 0;
  let flutter = 0, crackle = 0, phase = 0;

  for (let i = 0; i < left.length; i++) {
    const time = i / rate;
    const age = time - ignition;
    const opening = rise(age + 1.15, 1.08);
    const lit = rise(age, 0.046);
    const power = rise(age, Math.max(0.06, surge - ignition));
    const hit = Math.max(0, age);
    const boom = lit * Math.exp(-5.5 * hit);
    const thrust = lit * (0.3 + 0.7 * power);
    const fade = rise(time, 0.06) * rise(duration - time, 0.42);

    // Split a shared, turbulent pressure signal into bass, growl and broadband roar.
    const white = Math.random() * 2 - 1;
    sub += 0.007 * (white - sub);
    low += 0.024 * (white - low);
    mid += 0.078 * (white - mid);
    high += 0.25 * (white - high);
    flutter += 0.002 * (white - flutter);
    crackle *= 0.981;
    if (Math.random() < 0.004) crackle += Math.random() ** 3;
    const rumble = 1.05 * (low - sub) + 0.39 * (mid - low);
    const exhaust = (high - mid) * (0.12 + 0.19 * crackle);
    const pressure = (rumble + exhaust) * (1 + 5 * flutter);
    const roar = pressure * (0.065 + 0.05 * opening + 0.85 * thrust + 0.94 * boom);

    // A rising whine gives way to a short descending ignition thump.
    phase += 2 * Math.PI * (128 + 203 * opening + 190 * power) / rate;
    const whine = Math.sin(phase) * opening * (1 - power) * 0.005;
    const thump = boom * 0.13 * Math.sin(2 * Math.PI * (48 * hit + 5 * (1 - Math.exp(-12 * hit))));
    const body = 0.28 * Math.tanh((roar + thump + whine) * 3.4);

    // Independent high-frequency steam, with asymmetric reflections for width.
    const hiss = 0.006 + 0.032 * opening * (1 - lit) + 0.018 * thrust + 0.045 * boom;
    const l = Math.random() * 2 - 1;
    const r = Math.random() * 2 - 1;
    airL += 0.39 * (l - airL);
    airR += 0.39 * (r - airR);
    left[i] = fade * (body + hiss * (l - airL) + (i >= echoL ? right[i - echoL] * 0.24 : 0));
    right[i] = fade * (body + hiss * (r - airR) + (i >= echoR ? left[i - echoR] * 0.2 : 0));
  }
  return buffer;
}

if (toggle && video && AudioEngine) {
  const label = toggle.querySelector("[data-sound-label]");
  let enabled = false, away = false;
  let context, buffer, active, idle;

  function stop() {
    if (!context) return;
    if (active) {
      const now = context.currentTime;
      active.gain.gain.setTargetAtTime(0, now, 0.009);
      active.source.stop(now + (away || document.hidden ? 0 : 0.06));
      active = null;
    }
    clearTimeout(idle);
    if (away || document.hidden) context.suspend();
    else if (context.state === "running") idle = setTimeout(() => context.suspend(), 100);
  }

  // Re-anchor on seeks and rate changes, and correct clock drift after buffering.
  function sync() {
    const ready = !video.error && Number.isFinite(video.duration) && video.duration > 0;
    toggle.hidden = !ready;
    if (!enabled || !ready || video.readyState < 3 || video.paused || video.ended ||
        video.seeking || video.playbackRate <= 0 || document.hidden || away) {
      stop();
      return;
    }
    const rate = video.playbackRate;
    if (active) {
      const elapsed = (context.currentTime - active.start) * active.rate;
      const drift = Math.abs((active.offset + elapsed) % buffer.duration - video.currentTime);
      if (active.rate === rate && drift < 0.09) return;
      stop();
    }

    clearTimeout(idle);
    context.resume().catch(() => setEnabled(false));
    buffer ??= designSound(context);
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.loop = video.loop;
    source.connect(gain).connect(context.destination);
    const start = context.currentTime;
    const offset = video.currentTime;
    gain.gain.setValueAtTime(0, start);
    gain.gain.setTargetAtTime(1, start, 0.028);
    source.start(start, offset);
    active = { source, gain, start, offset, rate };
  }

  function setEnabled(on) {
    enabled = on;
    toggle.setAttribute("aria-pressed", String(on));
    if (label) label.textContent = on ? "Sound on" : "Sound off";
    sync();
  }

  toggle.addEventListener("click", () => {
    context ??= new AudioEngine();
    setEnabled(!enabled);
  });
  for (const event of ["loadedmetadata", "playing", "pause", "ended", "seeked", "ratechange", "timeupdate", "error"]) {
    video.addEventListener(event, sync);
  }
  video.addEventListener("waiting", stop);
  video.addEventListener("seeking", stop);
  video.addEventListener("emptied", () => {
    buffer = null;
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => { away = true; stop(); });
  window.addEventListener("pageshow", () => { away = false; sync(); });
  sync();
} else if (toggle) {
  toggle.hidden = true;
}
