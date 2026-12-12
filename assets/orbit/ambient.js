// Interlocking voicings and sparse upper notes, in semitones above E2.
const chords = [
  [0, 7, 16, 26], [-3, 4, 12, 19], [5, 12, 16, 19], [2, 7, 14, 21],
  [4, 7, 12, 19], [2, 9, 12, 21], [5, 12, 16, 26], [7, 14, 19, 24]
];
const melody = [31, 28, null, 26, 24, null, 33, 31];
const barLength = 8.8;
const cues = new Map([
  ["open", [24, 31]], ["close", [31, 24]], ["part", [28]], ["deploy", [19, 26, 33]]
]);

export function setupAmbient(button) {
  if (!button) return;
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  button.hidden = !AudioEngine;
  if (!AudioEngine) return;

  let context, master, room, pad, timer;
  let enabled = false, bar = 0, next = 0, lastCue = -1;

  function prepare() {
    context = new AudioEngine();
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    pad = context.createPeriodicWave([0, 0, 0, 0, 0], [0, 1, 0.23, 0.09, 0.025]);

    // A short, diffuse stereo reverb from a locally generated impulse response.
    room = context.createConvolver();
    const tail = context.createBuffer(2, Math.round(context.sampleRate * 2.8), context.sampleRate);
    for (let c = 0; c < 2; c++) {
      const channel = tail.getChannelData(c);
      for (let i = 0; i < channel.length; i++) {
        channel[i] = (Math.random() - 0.5) * (1 - i / channel.length) ** 4;
      }
    }
    room.buffer = tail;
    room.connect(master);
  }

  function voice(step, at, pan, level, attack, length, cents = 0) {
    const tone = context.createOscillator();
    const envelope = context.createGain();
    const stereo = context.createStereoPanner();
    tone.frequency.value = 82.407 * 2 ** (step / 12);
    stereo.pan.setValueAtTime(pan, at);
    const volume = envelope.gain;
    volume.setValueAtTime(0, at);
    volume.linearRampToValueAtTime(level, at + attack);
    if (cents) {
      tone.setPeriodicWave(pad);
      tone.detune.value = cents;
      stereo.pan.linearRampToValueAtTime(pan * 0.4, at + length);
      volume.linearRampToValueAtTime(level * 0.8, at + barLength);
      volume.linearRampToValueAtTime(0, at + length);
    } else {
      volume.exponentialRampToValueAtTime(0.00001, at + length);
    }
    tone.connect(envelope).connect(stereo).connect(master);
    stereo.connect(room);
    tone.start(at);
    tone.stop(at + length);
  }

  function pluck(note, at, pan, level, duration) {
    voice(note, at, pan, level, 0.009, duration);
    voice(note + 12.24, at, pan, level * 0.21, 0.003, duration * 0.31);
    voice(note + 28.6, at, pan, level * 0.09, 0.002, 0.12);
  }

  // Schedule against the audio clock so fades and notes stay aligned across tab switches.
  function schedule() {
    const now = context.currentTime;
    if (next - now < 0.5) {
      const at = Math.max(next, now);
      const index = bar % chords.length;
      const direction = bar % 2 ? -1 : 1;
      chords[index].forEach((note, i) => {
        const attack = bar === 0 ? 0.8 + i * 0.7 : 3.5 + i * 0.45;
        for (const side of [-1, 1]) {
          voice(note, at, side * 0.77, 0.047 - i * 0.007, attack, barLength + 4.6, side * (2 + i * 0.42));
        }
      });
      if (melody[index] !== null) {
        pluck(melody[index], at + (bar ? 2.5 + direction : 0.14), direction * 0.45, 0.048, 5.2);
      }
      next = at + barLength;
      bar++;
    }
    timer = setTimeout(schedule, (next - now - 0.3) * 1000);
  }

  function sync() {
    clearTimeout(timer);
    if (!context) return;
    if (document.hidden) return context.suspend();
    master.gain.setTargetAtTime(enabled ? 0.5 : 0, context.currentTime, enabled ? 0.065 : 0.026);
    if (enabled) {
      context.resume().catch(() => setEnabled(false));
      schedule();
    } else {
      timer = setTimeout(() => context.suspend(), 180);
    }
  }

  function setEnabled(on) {
    enabled = on;
    button.setAttribute("aria-pressed", String(on));
    button.title = on ? "Mute ambient sound" : "Enable ambient sound";
    button.setAttribute("aria-label", button.title);
    sync();
  }

  button.addEventListener("click", () => {
    if (!context) prepare();
    setEnabled(!enabled);
  });
  window.addEventListener("orbital-cue", ({ detail }) => {
    if (!enabled || document.hidden || !cues.has(detail)) return;
    const now = context.currentTime;
    if (now - lastCue < 0.08) return;
    lastCue = now;
    cues.get(detail).forEach((note, i) => {
      pluck(note, now + i * 0.085, i * 0.3 - 0.2, detail === "part" ? 0.055 : 0.082, 1.45);
    });
  });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => {
    clearTimeout(timer);
    context?.suspend();
  });
  window.addEventListener("pageshow", sync);
  setEnabled(false);
}
