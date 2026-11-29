// The sounds of the page: what the virtual robot plays, and "listen to the score". Made with WebAudio: they imitate the robot's
// instruments (which are recordings in its memory), they are not those recordings. The first instrument is the robot's own tone, with
// the same waveform (codec.c: a sine and its third and fifth harmonics).
import { NOTES, INSTRUMENTS } from './spec.js';

let ctx = null;
let tone = null;                    // the held tone: { osc, gain }
const voices = new Set();           // the nodes that are sounding or planned, to be cut

// A browser lets a page make sound only after a click: called from the buttons.
export function wakeSound() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
  return ctx;
}

// partials: [harmonic, amplitude]; attack and decay in seconds; `hold`: stays until cut (a bowed or blown note)
const VOICES = {
  tone: { partials: [[1, 1], [3, 1 / 3], [5, 1 / 5]], attack: 0.01, length: 0, gain: 0.16 },
  piano: { partials: [[1, 1], [2, 0.5], [3, 0.2], [4, 0.1]], attack: 0.005, length: 1.4, gain: 0.26 },
  flute: { partials: [[1, 1], [2, 0.18], [3, 0.06]], attack: 0.08, length: 1.1, gain: 0.24, hold: true },
  orchestra: { partials: [[1, 1], [2, 0.7], [3, 0.5], [4, 0.35], [5, 0.2]], attack: 0.1, length: 1.4, gain: 0.12, hold: true, detune: 9 },
  guitar: { partials: [[1, 1], [2, 0.7], [3, 0.45], [4, 0.25], [5, 0.18], [6, 0.1]], attack: 0.003, length: 1.0, gain: 0.18 },
  violin: { partials: [[1, 1], [2, 0.6], [3, 0.55], [4, 0.3], [5, 0.25], [6, 0.15]], attack: 0.09, length: 1.3, gain: 0.13, hold: true, vibrato: 5.5 },
  balafon: { partials: [[1, 1], [4, 0.35], [9.2, 0.12]], attack: 0.002, length: 0.55, gain: 0.3 },
};

function wave(partials) {
  const n = Math.max(...partials.map(([h]) => Math.round(h))) + 1;
  const real = new Float32Array(n);
  const imag = new Float32Array(n);
  for (const [h, a] of partials) imag[Math.round(h)] += a;
  return ctx.createPeriodicWave(real, imag);
}

// One note at `when` (seconds of the audio clock). A tone without a length is held until stopTone().
function voice(note, instrument, when, seconds) {
  const v = VOICES[INSTRUMENTS[instrument]?.key] || VOICES.tone;
  const out = ctx.createGain();
  out.connect(ctx.destination);
  const length = seconds ?? (v.length || null);
  out.gain.setValueAtTime(0.0001, when);
  out.gain.linearRampToValueAtTime(v.gain, when + v.attack);
  if (length != null) {
    if (v.hold || INSTRUMENTS[instrument]?.key === 'tone') out.gain.setValueAtTime(v.gain, when + Math.max(v.attack, length - 0.06));
    out.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(v.attack + 0.05, length));
  }
  const oscs = (v.detune ? [-v.detune, v.detune] : [0]).map((cents) => {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(wave(v.partials));
    osc.frequency.value = NOTES[note].freq;
    osc.detune.value = cents;
    if (v.vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = v.vibrato;
      depth.gain.value = 9;
      lfo.connect(depth);
      depth.connect(osc.detune);
      lfo.start(when);
      if (length != null) lfo.stop(when + length + 0.1);
      voices.add(lfo);
      lfo.onended = () => voices.delete(lfo);
    }
    osc.connect(out);
    osc.start(when);
    if (length != null) osc.stop(when + length + 0.05);
    voices.add(osc);
    osc.onended = () => voices.delete(osc);
    return osc;
  });
  return { oscs, out };
}

export function stopTone() {
  if (!tone || !ctx) { tone = null; return; }
  const t = ctx.currentTime;
  tone.out.gain.cancelScheduledValues(t);
  tone.out.gain.setTargetAtTime(0.0001, t, 0.015);
  for (const o of tone.oscs) { try { o.stop(t + 0.1); } catch { /* already stopped */ } }
  tone = null;
}

export function silence() {
  stopTone();
  for (const o of voices) { try { o.stop(); } catch { /* already stopped */ } }
  voices.clear();
}

// A short note, when one is put in the score or a bar is touched.
export function playNote(note, instrument, seconds = 0.5) {
  if (!wakeSound() || !NOTES[note]) return;
  voice(note, instrument, ctx.currentTime + 0.01, seconds);
}

// What the virtual robot plays: ['stop'] | ['tone', freq] | ['onboard', id].
export function robotSound([kind, value]) {
  if (!ctx) return;
  if (kind === 'stop') { silence(); return; }
  if (kind === 'tone') {
    stopTone();
    const note = NOTES.findIndex((n) => n.freq === value);
    if (note >= 0) tone = voice(note, 0, ctx.currentTime, null);
    return;
  }
  const instrument = INSTRUMENTS.findIndex((i) => i.id > 0 && value >= i.first && value < i.first + NOTES.length);
  if (instrument > 0) voice(value - INSTRUMENTS[instrument].first, instrument, ctx.currentTime, null);
}

// The whole score, one note after the other; `onStep(i)` tells which event sounds (-1 at the end). Returns a function that stops it.
export function playScore(score, instrument, beatSeconds, { onStep = () => {}, sound = true } = {}) {
  silence();
  if (sound) wakeSound();
  const timers = [];
  let at = 0.05;
  score.forEach((e, i) => {
    const seconds = e.d * beatSeconds;
    if (sound && ctx && e.n >= 0) voice(e.n, instrument, ctx.currentTime + at, seconds * 0.95);
    timers.push(setTimeout(() => onStep(i), at * 1000));
    at += seconds;
  });
  timers.push(setTimeout(() => onStep(-1), at * 1000));
  return () => { timers.forEach(clearTimeout); silence(); };
}
