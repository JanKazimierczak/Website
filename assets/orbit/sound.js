// The context, synthesis graph and scheduler exist only after a listener opts in.
const toggle = document.querySelector("[data-sound]");
const AudioEngine = window.AudioContext || window.webkitAudioContext;

if (toggle && AudioEngine) {
  toggle.hidden = false;
  const label = toggle.querySelector("[data-sound-label]");
  let context, master, padWave, timer;
  let enabled = false;
  let nextBar = 0;
  let bar = 0;

  function initialize() {
    context = new AudioEngine();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    padWave = context.createPeriodicWave([0, 0, 0, 0], [0, 1, 0.23, 0.065]);

    // Independent, band-limited air in each ear.
    const air = context.createBufferSource();
    air.buffer = context.createBuffer(2, context.sampleRate * 3, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = air.buffer.getChannelData(channel);
      for (let i = 0; i < samples.length; i++) samples[i] = (Math.random() - 0.5) * 0.022;
    }
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1400;
    filter.Q.value = 0.6;
    air.loop = true;
    air.connect(filter).connect(master);
    air.start();
  }

  function tone(hz, time, level, attack, decay, pan, wave) {
    const oscillator = context.createOscillator();
    const volume = context.createGain();
    const stereo = context.createStereoPanner();
    if (wave) oscillator.setPeriodicWave(wave);
    oscillator.frequency.value = hz;
    stereo.pan.value = pan;
    volume.gain.setValueAtTime(0, time);
    volume.gain.linearRampToValueAtTime(level, time + attack);
    volume.gain.setTargetAtTime(0, time + attack, decay);
    oscillator.connect(volume).connect(stereo).connect(master);
    oscillator.start(time);
    oscillator.stop(time + attack + decay * 7);
  }

  // Interlocking open voicings in D. Paired detuned voices drift across the stereo field.
  const chords = [[0, 7, 14, 19], [-3, 4, 12, 19], [5, 12, 16, 21], [-5, 7, 12, 14]];
  function score() {
    const now = context.currentTime;
    if (nextBar < now + 0.5) {
      const start = Math.max(nextBar, now);
      const chord = chords[bar % chords.length];
      chord.forEach((step, i) => {
        const hz = 73.416 * 2 ** (step / 12);
        for (const side of [-1, 1]) {
          tone(hz * (1 + side * 0.0018), start, 0.094 - i * 0.016, 3 + i, 3.8, side * 0.65, padWave);
        }
      });
      const bell = 293.664 * 2 ** (chord[bar % 3 + 1] / 12);
      const pan = bar % 2 ? 0.48 : -0.48;
      tone(bell, start + 2, 0.046, 0.075, 1.55, pan);
      tone(bell * 2.01, start + 2, 0.007, 0.025, 0.4, pan);
      tone(bell, start + 2.55, 0.018, 0.12, 1.8, -pan);
      bar++;
      nextBar = start + 9;
    }
    timer = setTimeout(score, (nextBar - now - 0.35) * 1000);
  }

  function sync() {
    if (!context) return;
    clearTimeout(timer);
    if (document.hidden) {
      context.suspend();
      return;
    }
    master.gain.setTargetAtTime(enabled ? 0.36 : 0, context.currentTime, 0.025);
    if (enabled) {
      context.resume().catch(() => setEnabled(false));
      score();
    } else {
      timer = setTimeout(() => context.suspend(), 180);
    }
  }

  function setEnabled(on) {
    enabled = on;
    toggle.setAttribute("aria-pressed", String(on));
    if (label) label.textContent = on ? "Sound on" : "Sound off";
    sync();
  }

  toggle.addEventListener("click", () => {
    if (!context) initialize();
    setEnabled(!enabled);
    if (enabled) {
      tone(440, context.currentTime, 0.1, 0.012, 0.19, -0.25);
      tone(660, context.currentTime + 0.09, 0.08, 0.02, 0.32, 0.25);
    }
  });
  document.addEventListener("click", (event) => {
    if (!enabled || toggle.contains(event.target) || !event.target.closest("a, button")) return;
    tone(880, context.currentTime, 0.08, 0.003, 0.035, 0);
  });
  window.addEventListener("orbit:change", () => {
    if (!enabled || document.hidden) return;
    [110, 220, 330, 440].forEach((hz, i) => {
      tone(hz, context.currentTime + 0.055 * i, 0.1 - 0.016 * i, 0.16, 0.34, i * 0.5 - 0.75, padWave);
    });
  });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => {
    clearTimeout(timer);
    context?.suspend();
  });
  window.addEventListener("pageshow", sync);
} else if (toggle) {
  toggle.hidden = true;
}
