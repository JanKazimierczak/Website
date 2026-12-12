// Render one continuous stereo take after opt-in. All cue times are in video seconds.
const video = document.querySelector("[data-engine]");
const toggles = document.querySelectorAll("[data-sound]");
const AudioEngine = window.AudioContext || window.webkitAudioContext;

function rise(t, width) {
  const x = Math.min(1, Math.max(0, t / width));
  return x * x * (3 - 2 * x);
}

// Each impact drops rapidly in pitch. Its second harmonic carries the hit on small speakers.
function impact(t, fundamental) {
  if (t <= 0 || t > 1.6) return 0;
  const phase = 2 * Math.PI * (fundamental * t + 7.6 * (1 - Math.exp(-14 * t)));
  const envelope = rise(t, 0.007) * Math.exp(-3.8 * t);
  return envelope * (Math.sin(phase) + 0.38 * Math.sin(phase * 2.01));
}

async function designSound(context, duration, ignition, surge) {
  const rate = 32000;
  const buffer = context.createBuffer(2, Math.round(duration * rate), rate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const radians = 2 * Math.PI / rate;
  const earlyL = Math.round(rate * 0.021);
  const earlyR = Math.round(rate * 0.033);
  const lateL = Math.round(rate * 0.147);
  const lateR = Math.round(rate * 0.193);

  // Fixed seed keeps the wisps and crackles consistent across devices.
  let seed = 728931;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return seed / 2147483648;
  }

  let sub = 0, bass = 0, mid = 0, high = 0, flutter = 0, crackle = 0;
  let airL = 0, airR = 0, lowL = 0, lowR = 0, jetL = 0, jetR = 0;
  let whinePhase = 0, motorPhase = 0, tailL = 0, tailR = 0;
  let lastYield = performance.now();

  for (let i = 0; i < left.length; i++) {
    // Keep the page responsive during synthesis.
    if (i % 8192 === 0 && performance.now() - lastYield > 5) {
      await new Promise(resolve => setTimeout(resolve, 0));
      lastYield = performance.now();
    }

    const t = i / rate;
    const mix = rise(t, ignition);
    const lit = rise(t - ignition, 0.045);
    const build = rise(t - ignition, surge - ignition);
    const blast = rise(t - surge, 0.034);
    const pass = rise(t - 7.48, 0.66);
    const flyby = Math.exp(-(((t - 7.8) / 0.38) ** 2));
    const plume = rise(t - 8.25, 0.95);
    const shadow = rise(t - 7.94, 0.34) * (1 - plume);
    const distance = rise(t - 12.5, 2.45);
    const fade = rise(t, 0.12) * rise(duration - t - 0.035, 2.465);

    // Fast pressure transients over a slower, billowing bed of correlated low frequencies.
    const first = lit * Math.exp(-7 * Math.max(0, t - ignition));
    const second = blast * Math.exp(-5 * Math.max(0, t - surge));
    const pressure = noise();
    sub += 0.0046 * (pressure - sub);
    bass += 0.015 * (pressure - bass);
    mid += 0.052 * (pressure - mid);
    high += 0.24 * (pressure - high);
    flutter += 0.0011 * (pressure - flutter);
    crackle *= 0.984;
    if (pressure > 0.995) crackle += noise() ** 4;

    const rumble = 2.45 * (bass - sub) + 0.56 * (mid - bass);
    const grit = (high - mid) * (0.16 + crackle * (0.44 + 0.62 * plume));
    const drive = 0.07 + 0.08 * mix + lit * 0.17 + 0.25 * build + 0.43 * blast;
    const swell = drive + 0.69 * first + 0.86 * second + 0.16 * flyby - 0.49 * shadow;
    const roar = (rumble + grit * (1 - distance)) * swell * (1 + 12 * flutter);
    const hit = 0.20 * impact(t - ignition, 52) + 0.32 * impact(t - surge, 35);

    // The rising whine gives way to a low shudder, then bends down as the camera passes.
    const doppler = 1 + 0.31 * flyby - 0.42 * pass;
    whinePhase += radians * (168 + 254 * mix + 190 * build) * doppler * (1 + flutter);
    motorPhase += radians * (73 + 25 * mix - 36 * lit - 16 * blast + 11 * flyby + 65 * flutter);
    const whine = Math.sin(whinePhase) * (0.012 * mix * (1 - blast) + 0.024 * flyby);
    const motor = Math.sin(motorPhase) + 0.47 * Math.sin(motorPhase * 2.035);
    const body = roar + hit + whine + motor * (0.008 + 0.026 * build + 0.013 * plume);

    // Two independently resonant streams converge, then spread out in the exterior shot.
    const l = noise();
    const r = noise();
    airL += 0.56 * (l - airL);
    airR += 0.56 * (r - airR);
    const frequency = (0.12 + 0.21 * mix - 0.15 * lit + 0.22 * flyby) * doppler;
    jetL += frequency * (l - lowL - 0.33 * jetL);
    jetR += frequency * 1.21 * (r - lowR - 0.33 * jetR);
    lowL += frequency * jetL;
    lowR += frequency * 1.21 * jetR;
    const jets = (0.015 + 0.024 * mix) * (1 - lit);
    const air = 0.009 + 0.026 * mix + 0.05 * first + 0.078 * second + 0.039 * plume;
    const pan = flyby * (1 - 2 * pass);
    const width = 0.012 * lit + 0.105 * flyby + 0.026 * plume;
    const sideL = jetL * (jets * rise(t, 0.68) + width * (1 + pan)) + airL * air;
    const sideR = jetR * (jets * rise(t - 0.47, 0.75) + width * (1 - pan)) + airR * air;

    // Trade tight chamber reflections for distant tails. Soft saturation leaves headroom.
    const close = 0.24 - 0.18 * pass;
    const far = 0.09 + 0.17 * pass;
    tailL += 0.28 * ((left[i - lateL] || 0) - tailL);
    tailR += 0.28 * ((right[i - lateR] || 0) - tailR);
    const echoL = (right[i - earlyL] || 0) * close + tailL * far;
    const echoR = (left[i - earlyR] || 0) * close + tailR * far;
    left[i] = fade * 0.51 * Math.tanh(1.86 * (body + sideL * (1 - distance) + echoL));
    right[i] = fade * 0.51 * Math.tanh(1.86 * (body + sideR * (1 - distance) + echoR));
  }
  return buffer;
}

if (toggles.length && video && AudioEngine) {
  let enabled = false, away = false, waking = false;
  let context, buffer, active, idle, rendering;

  function stop() {
    if (!context) return;
    if (active) {
      const now = context.currentTime;
      active.gain.gain.setTargetAtTime(0, now, 0.008);
      active.source.stop(now + (away || document.hidden ? 0 : 0.05));
      active = null;
    }
    if (away || document.hidden) {
      clearTimeout(idle);
      idle = null;
      context.suspend();
    } else if (!idle && context.state !== "suspended") {
      idle = setTimeout(() => {
        idle = null;
        context.suspend();
      }, 100);
    }
  }

  function setEnabled(on) {
    enabled = on;
    for (const toggle of toggles) {
      toggle.setAttribute("aria-pressed", String(on));
      const label = toggle.querySelector("[data-sound-label]");
      if (label) label.textContent = on ? "Sound on" : "Sound off";
    }
    sync();
  }

  // Resume can take several frames. Read the video clock only after the audio clock starts.
  async function wake() {
    if (waking || context.state === "running") return;
    waking = true;
    try {
      await context.resume();
    } catch {
      setEnabled(false);
    } finally {
      waking = false;
    }
    if (context.state === "running") sync();
  }

  // Anchor the buffer to the current frame, including after a tab switch.
  function sync() {
    for (const toggle of toggles) toggle.hidden = Boolean(video.error);
    if (!enabled || video.error || document.hidden || away ||
        !Number.isFinite(video.duration) || video.duration <= 0) {
      stop();
      return;
    }
    if (!buffer && !rendering) {
      const ignition = Number(video.dataset.ignition ?? 2.8);
      const surge = Number(video.dataset.surge ?? 5.3);
      const take = designSound(context, video.duration, ignition, surge);
      rendering = take;
      take.then(result => {
        if (take !== rendering) return;
        buffer = result;
        sync();
      }).catch(() => {
        if (take !== rendering) return;
        rendering = null;
        setEnabled(false);
      });
    }
    if (video.paused || video.ended || video.seeking || video.readyState < 3 ||
        video.playbackRate <= 0 || video.currentTime >= video.duration) {
      stop();
      return;
    }
    if (!buffer) return;

    const rate = video.playbackRate;
    if (active) {
      const elapsed = (context.currentTime - active.start) * active.rate;
      const drift = Math.abs(active.offset + elapsed - video.currentTime);
      // Correct startup latency within one frame. Allow more clock jitter during long takes.
      if (active.rate === rate && drift < (elapsed < 0.5 ? 0.032 : 0.08)) return;
      stop();
    }

    clearTimeout(idle);
    idle = null;
    if (context.state !== "running") return wake();
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(gain).connect(context.destination);
    const start = context.currentTime;
    const offset = video.currentTime;
    gain.gain.setValueAtTime(0, start);
    gain.gain.setTargetAtTime(1, start, 0.016);
    source.start(start, offset);
    active = { source, gain, start, offset, rate };
  }

  for (const toggle of toggles) {
    toggle.addEventListener("click", () => {
      // Unlock audio within the gesture even when the video is waiting or paused.
      context ??= new AudioEngine();
      if (!enabled) wake();
      setEnabled(!enabled);
    });
  }
  for (const event of ["loadedmetadata", "playing", "pause", "ended", "seeked", "ratechange", "timeupdate", "error"]) {
    video.addEventListener(event, sync);
  }
  video.addEventListener("waiting", stop);
  video.addEventListener("seeking", stop);
  video.addEventListener("emptied", () => {
    buffer = rendering = null;
    stop();
  });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => { away = true; stop(); });
  window.addEventListener("pageshow", () => { away = false; sync(); });
  sync();
} else {
  for (const toggle of toggles) toggle.hidden = true;
}
