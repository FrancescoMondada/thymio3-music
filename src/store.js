// What the page holds: the score being written (and so the strip of colours on the virtual floor), what the robot reads, and what it says of
// itself, built from the events of a backend (robot or virtual). Plain JavaScript with no React: React reads it with
// useSyncExternalStore (see App.jsx) and Node can test it.
import {
  REST, BEATS, SCORE_MAX, NOTES, DEFAULT_SPEED, UNIT_DEFAULT, FACTORY_15CM_TICKS, mmPerUnit,
  clampSpeed, clampInstrument, clampUnit, noteOfColour,
} from './spec.js';
import { cleanScore, stripesFromScore, readScore, startX } from './score.js';

const HOLD_MS = 1500;                  // a choice the person has just made is not taken back by the robot's older word
export const HISTORY_MAX = 40;

const noReading = (ignore = null) => ({ run: null, ignore, segments: [], dist: 0, mode: 'drive', active: false });

function fresh() {
  return {
    version: 0,
    link: { status: 'idle', device: '', firmware: null, error: '' },
    running: false,                       // the mode has said hello and not goodbye
    state: 'idle',                        // 'idle' | 'drive' | 'hand'
    instrument: 0,
    speed: DEFAULT_SPEED,
    seen: '?',                            // the colour under the robot
    shown: '-',                           // the colour heard
    edge: false,                          // a ground sensor sees the edge: the wheels wait
    reading: noReading(),
    score: [],                            // the score being written: [{ n, d }]
    selected: -1,                         // the event of the score that is chosen (-1: none, new notes go at the end)
    beats: 1,                             // the length a new note gets
    history: [],                          // earlier scores, for "undo"
    taken: false,                         // what was read has just been written into the score: the page says so
    unit: UNIT_DEFAULT,                   // the length of a beat on the floor, mm
    x: startX(),                          // where the virtual robot's colour sensor is on the strip, mm
    cal: { fw: FACTORY_15CM_TICKS, bw: FACTORY_15CM_TICKS, known: false },
    t: 0,
    live: { failures: 0, lastMs: 0, sending: 0, giveUp: false },
    battery: 0,
    error: '',
  };
}

export class Telemetry {
  constructor({ score = [], unit = UNIT_DEFAULT, speed = DEFAULT_SPEED, instrument = 0, beats = 1 } = {}) {
    this.s = {
      ...fresh(), score: cleanScore(score), unit: clampUnit(unit), speed: clampSpeed(speed),
      instrument: clampInstrument(instrument), beats: BEATS.includes(beats) ? beats : 1,
    };
    this.hold = { speed: 0, instrument: 0 };
    this.cache = null;
    this.listeners = new Set();
    this.snap = { ...this.s };
    this.queued = false;
    this.subscribe = (fn) => { this.listeners.add(fn); return () => this.listeners.delete(fn); };
    this.getSnapshot = () => this.snap;
  }

  // Forget everything the robot said (a new run: the other robot), keep what the person made and chose.
  clear() {
    const { link, score, unit, speed, instrument, beats, history, selected } = this.s;
    this.s = { ...fresh(), link, score, unit, speed, instrument, beats, history, selected };
    this.hold = { speed: 0, instrument: 0 };
    this.publish();
  }

  setLink(link) { this.s.link = { ...this.s.link, ...link }; this.publish(); }

  // ---- the strip -------------------------------------------------------------------------------
  // The strip to lay on the floor: the score's. Cached, so that the same score gives the same array.
  stripes(s = this.s) {
    if (!this.cache || this.cache.score !== s.score || this.cache.unit !== s.unit) this.cache = { score: s.score, unit: s.unit, out: stripesFromScore(s.score, s.unit) };
    return this.cache.out;
  }

  // ---- the score -------------------------------------------------------------------------------
  setScore(score, { remember = true } = {}) {
    const next = cleanScore(score);
    if (remember) this.s.history = [...this.s.history.slice(-(HISTORY_MAX - 1)), this.s.score];
    this.s.score = next;
    this.s.taken = false;
    if (this.s.selected >= next.length) this.s.selected = next.length - 1;
    // an erased score takes what was read with it: an old reading must not come back into the empty page
    if (!next.length) this.s.reading = noReading(this.s.reading.run ?? this.s.reading.ignore);
    this.publish();
  }

  // A note (or a rest: n = -1), after the chosen one, which it then becomes; at the end when none is chosen. False when the score is full.
  addNote(n) {
    if (this.s.score.length >= SCORE_MAX || !(n === REST || NOTES[n])) return false;
    const score = [...this.s.score];
    const at = this.s.selected >= 0 ? this.s.selected + 1 : score.length;
    score.splice(at, 0, { n, d: this.s.beats });
    if (this.s.selected >= 0) this.s.selected = at;
    this.setScore(score);
    return true;
  }

  // A key of the xylophone: the chosen note (or rest) becomes this one, as long as it was; with none chosen it is added at the end.
  writeNote(n) {
    const i = this.s.selected;
    if (i < 0) return this.addNote(n);
    if (!(n === REST || NOTES[n])) return false;
    if (this.s.score[i].n !== n) this.setScore(this.s.score.map((e, k) => (k === i ? { ...e, n } : e)));
    return true;
  }

  // One more note after the chosen one, the same as it, which is then chosen: the keys change it.
  insertNote() {
    const e = this.s.score[this.s.selected];
    if (!e) return false;
    this.s.beats = e.d;
    return this.addNote(e.n);
  }

  select(i) {
    this.s.taken = false;
    this.s.selected = Number.isInteger(i) && i >= 0 && i < this.s.score.length && i !== this.s.selected ? i : -1;
    if (this.s.selected >= 0) this.s.beats = this.s.score[this.s.selected].d;
    this.publish();
  }

  // The length of the chosen note, and of the notes added from now on.
  setBeats(d) {
    if (!BEATS.includes(d)) return;
    this.s.beats = d;
    const i = this.s.selected;
    if (i >= 0 && this.s.score[i].d !== d) this.setScore(this.s.score.map((e, k) => (k === i ? { ...e, d } : e)));
    else this.publish();
  }

  // The chosen note one higher or lower (Do..La; a rest stays a rest).
  shiftPitch(delta) {
    const i = this.s.selected;
    const e = this.s.score[i];
    if (!e || e.n < 0) return;
    const n = Math.max(0, Math.min(NOTES.length - 1, e.n + delta));
    if (n !== e.n) this.setScore(this.s.score.map((x, k) => (k === i ? { ...x, n } : x)));
  }

  // The chosen note one place earlier or later.
  moveNote(delta) {
    const i = this.s.selected;
    const j = i + delta;
    if (i < 0 || j < 0 || j >= this.s.score.length) return;
    const score = [...this.s.score];
    [score[i], score[j]] = [score[j], score[i]];
    this.s.selected = j;
    this.setScore(score);
  }

  // The chosen note goes (the one before it is then chosen), or the last one when none is chosen.
  removeNote() {
    if (!this.s.score.length) return;
    const i = this.s.selected >= 0 ? this.s.selected : this.s.score.length - 1;
    const score = this.s.score.filter((_, k) => k !== i);
    if (this.s.selected >= 0) this.s.selected = score.length ? Math.max(0, i - 1) : -1;
    if (this.s.selected >= 0) this.s.beats = score[this.s.selected].d;
    this.setScore(score);
  }

  clearScore() {
    if (!this.s.score.length) return;
    this.s.selected = -1;
    this.setScore([]);
  }

  undo() {
    if (!this.s.history.length) return;
    const history = [...this.s.history];
    const score = history.pop();
    this.s.history = history;
    this.s.selected = -1;
    this.setScore(score, { remember: false });
  }

  setUnit(mm) { this.s.unit = clampUnit(mm); this.publish(); }

  // What the robot has read becomes the score being written, to be changed like any other ("undo" brings the earlier one back).
  copyReading() {
    const read = this.read();
    if (!read.length) return false;
    this.s.selected = -1;
    this.forgetReading();
    this.setScore(read);
    this.s.taken = true;
    this.publish();
    return true;
  }

  // A reading that has ended while nothing was written: it is written down without being asked. True when it was.
  takeReading() {
    if (this.s.score.length || this.s.state !== 'idle' || this.s.reading.active) return false;
    return this.copyReading();
  }

  // ---- the instrument and the speed ----------------------------------------------------------------
  chooseSpeed(v, now = Date.now()) { this.s.speed = clampSpeed(v); this.hold.speed = now + HOLD_MS; this.publish(); }
  chooseInstrument(i, now = Date.now()) { this.s.instrument = clampInstrument(i); this.hold.instrument = now + HOLD_MS; this.publish(); }
  sending(delta) { this.s.live = { ...this.s.live, sending: Math.max(0, this.s.live.sending + delta) }; this.publish(); }

  // ---- the reading --------------------------------------------------------------------------------
  // A new reading is asked for: what was read goes, and the lines of the reading that was going on are not taken for it.
  startReading(mode) {
    const r = this.s.reading;
    this.s.reading = { ...noReading(r.run ?? r.ignore), mode };
    this.s.selected = -1;
    this.s.taken = false;
    this.publish();
  }

  forgetReading() { this.startReading('drive'); }

  // Is the reading still going on? Not once the robot, rolling, has stopped on the black (or the edge) after the last colour: nothing more
  // will come, so the last note is as long as it will ever be.
  readingGoesOn(s = this.s) {
    const r = s.reading;
    if (!r.active) return false;
    const last = r.segments[r.segments.length - 1];
    return !(r.mode === 'drive' && s.edge && last && noteOfColour(last.c) < 0);
  }

  // What has been read, as a score.
  read(s = this.s) {
    const r = s.reading;
    return readScore(r.segments, { dist: r.dist, unit: s.unit, mode: r.mode, active: this.readingGoesOn(s) });
  }

  mm(units) { return (units * mmPerUnit(this.s.cal.fw)) / 1000; }        // speed x ms -> mm

  // A line of the robot about the reading `run`: the reading it belongs to, or null when it is an old one.
  readingFor(run, mode) {
    const r = this.s.reading;
    if (run === r.ignore || run < 1) return null;
    if (r.run === run) return r;
    if (!mode) return null;                            // (a reading begins when its state is known: from "@@n", or the page)
    this.s.reading = { run, ignore: r.ignore, segments: [], dist: 0, mode, active: true };
    return this.s.reading;
  }

  hear(r, seq, c, onset) {
    if (seq < 1 || r.segments.some((x) => x.seq === seq)) return;
    r.segments = [...r.segments, { seq, c, at: this.mm(onset) }].sort((a, b) => a.seq - b.seq);
    r.dist = Math.max(r.dist, this.mm(onset));
  }

  // ---- the events of the backends --------------------------------------------------------------------
  push(ev, now = Date.now()) {
    const s = this.s;
    if (ev.t != null) s.t = ev.t;
    switch (ev.type) {
      case 'conn':
        s.link = { status: ev.status, device: ev.device ?? s.link.device, firmware: ev.firmware ?? s.link.firmware, error: ev.error || '' };
        if (ev.status === 'disconnected' || ev.status === 'reconnect') { s.running = false; s.state = 'idle'; s.reading = { ...s.reading, active: false }; }
        break;
      case 'hello': s.running = true; s.error = ''; s.live = { ...s.live, failures: 0, giveUp: false }; s.reading = { ...s.reading, run: null, ignore: null, active: false }; break;
      case 'bye': case 'exit': case 'script-ended': s.running = false; s.state = 'idle'; s.shown = '-'; s.reading = { ...s.reading, active: false }; break;
      case 'battery': s.battery = ev.volts; break;
      case 'cal': s.cal = { fw: ev.fw, bw: ev.bw, known: true }; break;
      case 'pose': s.x = ev.x; break;
      case 'state':
        s.state = ev.state;
        if (ev.state === 'idle') { s.shown = '-'; s.edge = false; s.reading = { ...s.reading, active: false }; }
        break;
      case 'instr': if (s.live.sending === 0 && now >= this.hold.instrument) s.instrument = ev.instrument; break;
      case 'speed': if (s.live.sending === 0 && now >= this.hold.speed) s.speed = ev.speed; break;
      case 'n': {
        s.state = ev.state;
        s.seen = ev.seen;
        s.shown = ev.shown;
        s.edge = ev.edge;
        if (s.live.sending === 0) {
          if (now >= this.hold.speed) s.speed = ev.speed;
          if (now >= this.hold.instrument) s.instrument = ev.instrument;
        }
        if (ev.state === 'idle') { if (s.reading.active) s.reading = { ...s.reading, active: false }; break; }
        const r = this.readingFor(ev.run, ev.state);
        if (!r) break;
        const next = { ...r, active: true, mode: ev.state };
        this.hear(next, ev.seq, ev.shown, ev.onset);
        next.dist = Math.max(next.dist, this.mm(ev.dist));
        s.reading = next;
        break;
      }
      case 'p': {
        const r = this.readingFor(ev.run, null);
        if (!r) break;
        const next = { ...r };
        this.hear(next, ev.seq, ev.shown, ev.onset);
        s.reading = next;
        break;
      }
      case 'live-ok': s.live = { ...s.live, failures: 0, lastMs: ev.ms, giveUp: false }; break;
      case 'live-failed': s.live = { ...s.live, failures: ev.failures }; break;
      case 'live-giveup': s.live = { ...s.live, giveUp: true }; break;
      case 'error': s.error = ev.message; break;
      default: return;
    }
    this.publish();
  }

  // A new snapshot for React, at most once per microtask: a burst of events draws one picture.
  publish() {
    this.s.version += 1;
    this.snap = { ...this.s };
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => { this.queued = false; for (const fn of this.listeners) fn(); });
  }
}
