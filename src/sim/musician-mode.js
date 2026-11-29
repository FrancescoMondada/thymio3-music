// The JavaScript twin of src/py/musician_mode.py, for the virtual robot (and the demonstration robot): the same mode, tick by tick,
// line by line. tests/golden-music.json holds what the Python one did on a few scenarios; tests/musician.test.js compares the two.
// Change both together.
import {
  TICK_MS, MIN_SPEED, MAX_SPEED, SPEED_STEP, NEW_COLOR_TICKS, EDGE_THRESHOLD, MAXB, NOTES, INSTRUMENTS, STATES,
} from '../spec.js';

export { TICK_MS };

const NOTE_COLOURS = NOTES.map((x) => x.colour).join('');
const HEARTBEAT_TICKS = 150;
const LATE_TICKS = 10;
const NET_TICKS = 5;
export const ST_IDLE = 0;
export const ST_DRIVE = 1;
export const ST_HAND = 2;
const KEY_COMMAND = 0;
const KEY_INSTRUMENT = 1;
const KEY_SPEED = 2;
const CMD_DRIVE = 1;
const CMD_HAND = 2;
const CMD_STOP = 3;
const CMD_QUIT = 4;
const CMD_REPORT = 5;
export const BODY_LIGHT = { r: [1, 0, 0], y: [1, 1, 0], g: [0, 1, 0], c: [0, 1, 1], b: [0, 0, 1], p: [1, 0, 1], w: [1, 1, 1], '-': [0, 0, 0] };
const MENU_LIGHT = [[0, 0, 1], [0, 1, 0], [1, 0, 0], [1, 1, 0]];

const clampSpeed = (v) => (v < MIN_SPEED ? MIN_SPEED : v > MAX_SPEED ? MAX_SPEED : v);

class Edge {
  constructor() { this.prev = 0; }
  hit(cond) {
    const c = cond ? 1 : 0;
    const r = c && !this.prev;
    this.prev = c;
    return Boolean(r);
  }
}

// `body`: { setSpeed(l, r), ground(i), colour(), nowMs }. `say(text)` receives the "@@" lines; `snd`: { stop(), playTone(freq, d),
// playOnboard(id) }, which may throw when a sound cannot start.
export class MusicianMode {
  constructor(body, { speed = 100, instrument = 0, go = 0, say = () => {}, snd = null } = {}) {
    this.robot = body;
    this.out = say;
    this.snd = snd || { stop() {}, playTone() {}, playOnboard() {} };
    this.speed = clampSpeed(speed);
    this.instr = instrument >= 0 && instrument < INSTRUMENTS.length ? instrument : 0;
    this.go = go;
    this.state = ST_IDLE;
    this.quit = false;
    this.ticks = 0;
    this.beat = 0;
    this.t0 = body.nowMs;
    this.tLast = this.t0;
    this.seen = '?';
    this.prev = null;
    this.count = 0;
    this.shown = '-';
    this.reading = 0;
    this.seq = 0;
    this.onset = 0;
    this.dist = 0;
    this.target = 0;
    this.onEdge = 0;
    this.lightsDirty = true;
    this.legoDirty = true;
    this.eLeft = new Edge();
    this.eRight = new Edge();
    this.eFwd = new Edge();
    this.eBack = new Edge();
    this.eCenter = new Edge();
    this.rxMsg = -1;
    this.rxGot = new Map();
    this.rxLast = -1;
    this.frame = null;
    // the lights, as the page draws them: four body LEDs [r, g, b] (0..16) and the front Lego LEDs
    this.rgb = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
    this.legoF = new Array(8).fill(0);
  }

  say(...parts) { this.out(`@@${parts.join(' ')}`); }

  stopSound() { try { this.snd.stop(); } catch { /* nothing to stop */ } }

  // the start of run(): what the mode says first
  start() {
    this.stopSound();
    this.say('hello', 1);
    this.say('cal', this.robot.cal?.fw ?? 9000000, this.robot.cal?.bw ?? 9000000);
    this.say('bat', 3900);
    this.reportAll();
  }

  // the end of run(): cleanup()
  stop() {
    this.robot.setSpeed(0, 0);
    this.stopSound();
    this.rgb = this.rgb.map(() => [0, 0, 0]);
    this.legoF.fill(0);
    this.say('bye');
  }

  // ---- reports ---------------------------------------------------------------
  reportAll() {
    this.say('instr', this.instr);
    this.say('speed', this.speed);
    this.say('state', STATES[this.state]);
    this.beat = 0;
  }

  reportN() {
    this.say('n', this.robot.nowMs - this.t0, this.state, this.instr, this.speed, this.seen, this.shown || '-', this.reading, this.seq, this.onset, this.dist, this.onEdge);
  }

  // ---- the instrument and the speed ------------------------------------------
  setInstrument(i) {
    if (i >= 0 && i < INSTRUMENTS.length && i !== this.instr) {
      this.instr = i;
      this.legoDirty = true;
      this.say('instr', i);
    }
  }

  setSpeed(v) {
    const s = clampSpeed(v);
    if (s !== this.speed) {
      this.speed = s;
      this.say('speed', s);
    }
  }

  // ---- starting and stopping ---------------------------------------------------------
  begin(state) {
    this.stopSound();
    this.state = state;
    this.reading += 1;
    this.seq = 0;
    this.onset = 0;
    this.dist = 0;
    this.prev = null;
    this.count = 0;
    this.shown = '-';
    this.lightsDirty = true;
    this.say('state', STATES[state]);
  }

  halt() {
    this.robot.setSpeed(0, 0);
    this.target = 0;
    this.stopSound();
    this.state = ST_IDLE;
    this.shown = '-';
    this.onEdge = 0;
    this.lightsDirty = true;
    this.say('state', 'idle');
  }

  // ---- the page's messages -----------------------------------------------------------
  command(code) {
    if (code === CMD_DRIVE) { if (this.state !== ST_DRIVE) this.begin(ST_DRIVE); } else if (code === CMD_HAND) { if (this.state !== ST_HAND) this.begin(ST_HAND); } else if (code === CMD_STOP) { if (this.state !== ST_IDLE) this.halt(); } else if (code === CMD_QUIT) { this.say('exit'); this.quit = true; } else if (code === CMD_REPORT) this.reportAll();
  }

  item(key, v) {
    if (key === KEY_COMMAND) this.command(v);
    else if (key === KEY_INSTRUMENT) this.setInstrument(v);
    else if (key === KEY_SPEED) this.setSpeed(v);
  }

  rxPoll() {
    const n = this.frame;
    if (!n || n[1] !== 15) return;
    let total = 5;
    for (let i = 0; i < 11; i++) total += (i + 1) * n[i];
    if ((total & 15) !== n[11]) return;
    this.lightsDirty = true;
    this.legoDirty = true;
    if (n[0] !== this.rxMsg) { this.rxMsg = n[0]; this.rxGot = new Map(); this.rxLast = -1; }
    this.rxGot.set(n[2] & 7, n.slice(3, 11));
    if (n[2] & 8) this.rxLast = n[2] & 7;
    if (this.rxLast < 0) return;
    let stream = [];
    for (let i = 0; i <= this.rxLast; i++) {
      if (!this.rxGot.has(i)) return;
      stream = stream.concat(this.rxGot.get(i));
    }
    this.rxGot = new Map();
    this.rxLast = -1;
    const count = stream[0] * 16 + stream[1];
    if (stream.length < 2 + 5 * count) return;
    const msg = this.rxMsg;
    for (let k = 0, pos = 2; k < count; k++, pos += 5) {
      const key = stream[pos] * 16 + stream[pos + 1];
      let v = (stream[pos + 2] << 8) | (stream[pos + 3] << 4) | stream[pos + 4];
      if (v >= 2048) v -= 4096;
      this.item(key, v);
    }
    this.say('ack', msg);
    this.beat = HEARTBEAT_TICKS - LATE_TICKS;
  }

  // ---- the sounds ------------------------------------------------------------------------
  play(note) {
    try {
      if (this.instr === 0) this.snd.playTone(NOTES[note].freq, 0);
      else {
        this.stopSound();
        this.snd.playOnboard(INSTRUMENTS[this.instr].first + note);
      }
    } catch {
      return false;
    }
    return true;
  }

  hear(c) {
    this.lightsDirty = true;
    if (c === 'w' || c === '-') this.stopSound();
    else if (!this.play(NOTE_COLOURS.indexOf(c))) {
      this.shown = null;
      this.body(c);
      return;
    }
    this.shown = c;
    this.seq += 1;
    this.onset = this.dist;
    this.say('p', this.reading, this.seq, c, this.onset);
  }

  listen() {
    if (this.seen !== this.prev) this.count = 0;
    this.prev = this.seen;
    if (this.count >= NEW_COLOR_TICKS) {
      const c = BODY_LIGHT[this.seen] ? this.seen : '-';
      if (this.shown !== c) this.hear(c);
    } else this.count += 1;
  }

  // ---- lights ---------------------------------------------------------------------------
  body(c) {
    const [r, g, b] = BODY_LIGHT[c];
    this.rgb = this.rgb.map(() => [r * MAXB, g * MAXB, b * MAXB]);
  }

  lights() {
    if (this.state === ST_IDLE) this.rgb = MENU_LIGHT.map(([r, g, b]) => [r * MAXB, g * MAXB, b * MAXB]);
    else if (this.shown !== null) this.body(this.shown);
    this.lightsDirty = false;
  }

  lego() {
    this.legoF = this.legoF.map((_, i) => (i === 7 - this.instr ? MAXB : 0));
    this.legoDirty = false;
  }

  // ---- one tick of the mode --------------------------------------------------------------
  tick({ buttons = [0, 0, 0, 0, 0], frame = null } = {}) {
    this.frame = frame;
    if (this.eCenter.hit(buttons[2])) {
      this.say('exit');
      this.quit = true;
      return;
    }
    this.rxPoll();
    if (this.quit) return;
    const now = this.robot.nowMs;
    this.dist += this.target * (now - this.tLast);
    this.tLast = now;
    this.seen = this.robot.colour();
    if (this.eFwd.hit(buttons[3])) this.setSpeed(this.speed + SPEED_STEP);
    if (this.eBack.hit(buttons[0])) this.setSpeed(this.speed - SPEED_STEP);
    if (this.eRight.hit(buttons[4])) this.setInstrument((this.instr + 1) % INSTRUMENTS.length);
    if (this.eLeft.hit(buttons[1])) this.setInstrument((this.instr + INSTRUMENTS.length - 1) % INSTRUMENTS.length);
    if (this.go) {
      const state = this.go;
      this.go = 0;
      this.begin(state);
    }
    this.target = 0;
    this.onEdge = 0;
    if (this.state === ST_DRIVE) {
      if (this.robot.ground(0) < EDGE_THRESHOLD || this.robot.ground(1) < EDGE_THRESHOLD) this.onEdge = 1;
      else this.target = this.speed;
    }
    this.robot.setSpeed(this.target, this.target);
    if (this.state !== ST_IDLE) this.listen();
    if (this.lightsDirty) this.lights();
    if (this.legoDirty) this.lego();
    this.ticks += 1;
    if (this.ticks % NET_TICKS === 0) this.reportN();
    this.beat += 1;
    if (this.beat >= HEARTBEAT_TICKS) this.reportAll();
  }
}
