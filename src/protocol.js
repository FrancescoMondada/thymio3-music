// The words between the page and the mode that runs on the robot (src/py/musician_mode.py).
// Pure helpers, no import of the browser: Node can test them.
import { STATES, COLOUR_CODES, INSTRUMENTS, MIN_SPEED, MAX_SPEED, clampSpeed, clampInstrument, legoOfInstrument } from './spec.js';

// ---- robot -> page: "@@word ..." lines on stdout -------------------------------------------------
// stdout arrives in BLE notifications cut anywhere: rebuild complete lines. A line ends with a newline,
// or with \x1e (record separator): the mode pads its lines to 100 bytes and ends them that way so that
// the firmware sends them at once (see say() in musician_mode.py).
export class LineAssembler {
  constructor() { this.rest = ''; }
  push(text) {
    const parts = (this.rest + text).split(/[\r\n\x1e]+/);
    this.rest = parts.pop();
    return parts.filter((l) => l.trim());           // blank lines go; the others keep their indentation (a Traceback has some)
  }
}

const ints = (a) => a.map(Number);
const counts = (a) => a.every((v) => Number.isInteger(v) && v >= 0);
const SEEN = [...COLOUR_CODES, '?'];
const SHOWN = ['r', 'y', 'g', 'c', 'b', 'p', 'w', '-'];
const speedOk = (v) => Number.isInteger(v) && v >= MIN_SPEED && v <= MAX_SPEED;
const instrumentOk = (v) => Number.isInteger(v) && v >= 0 && v < INSTRUMENTS.length;

// One line of stdout -> an event, or null for anything else (print() of other scripts, noise).
//   @@n ms state instrument speed seen shown run seq onset dist edge   every 100 ms: the time since the mode began, 0 at rest / 1 rolling /
//                                      2 by hand, the instrument (0..6), the speed, the colour seen (r y g c b p w k, or ?), the colour
//                                      heard (or "-": silence), the number of the reading, the number of the thing heard in it, the
//                                      distance at which it began and the distance now (speed x ms since the reading began), 1 when a
//                                      ground sensor sees the edge (the wheels wait)
//   @@p run seq colour onset           something new is heard (also in the next @@n)
//   @@instr n      @@speed v           chosen from the robot's arrows or by the page, and every 3 s
//   @@state idle|drive|hand
//   @@cal fw bw                        the robot's own calibration: timer ticks for 15 cm forward and backward
//   @@ack msg                          the message of the page was applied
export function parseRobotLine(line) {
  const l = line.trim();
  // (a Traceback is several lines: the robot backend reads it as a whole)
  if (/^\w*(Error|Exception)\b/.test(l)) return { type: 'error', message: l };
  const m = /^@@(\w+)\s*(.*)$/.exec(l);
  if (!m) return null;
  const [, word, rest] = m;
  const a = rest.split(/\s+/).filter(Boolean);
  switch (word) {
    case 'hello': return { type: 'hello', version: Number(a[0]) || 1 };
    case 'bat': { const v = Number(a[0]); return { type: 'battery', volts: v > 100 ? v / 1000 : v }; }
    case 'cal': { const [fw, bw] = ints(a.slice(0, 2)); return Number.isFinite(fw) && Number.isFinite(bw) && fw > 0 ? { type: 'cal', fw, bw } : null; }
    case 'state': return STATES.includes(a[0]) ? { type: 'state', state: a[0] } : null;
    case 'n': {
      if (a.length < 11) return null;
      const [ms, state, instrument, speed] = ints(a.slice(0, 4));
      const [seen, shown] = [a[4], a[5]];
      const [run, seq, onset, dist, edge] = ints(a.slice(6, 11));
      if (!counts([ms, state, run, seq, onset, dist, edge]) || !STATES[state] || !instrumentOk(instrument) || !speedOk(speed) || !SEEN.includes(seen) || !SHOWN.includes(shown)) return null;
      return { type: 'n', ms, state: STATES[state], instrument, speed, seen, shown, run, seq, onset, dist, edge: edge === 1 };
    }
    case 'p': {
      const [run, seq] = ints(a.slice(0, 2));
      const onset = Number(a[3]);
      return counts([run, seq, onset]) && SHOWN.includes(a[2]) ? { type: 'p', run, seq, shown: a[2], onset } : null;
    }
    case 'instr': { const v = Number(a[0]); return instrumentOk(v) ? { type: 'instr', instrument: v } : null; }
    case 'speed': { const v = Number(a[0]); return speedOk(v) ? { type: 'speed', speed: v } : null; }
    case 'ack': return { type: 'ack', msg: Number(a[0]) };
    case 'exit': return { type: 'exit' };
    case 'bye': return { type: 'bye' };
    default: return null;
  }
}

// ---- page -> robot: messages written in the four body LEDs ------------------------------------
// The firmware stores the LEDs it is given by the Bluetooth command and the mode reads them back (see
// rx_poll in musician_mode.py, which is the other end of this). A frame is twelve 4-bit values, one per colour
// channel of the four body LEDs: 0 message number, 1 always 15 (the mode never writes 15 on that channel),
// 2 last-frame flag (8) + frame number, 3..10 eight nibbles of the message, 11 checksum. The message: the
// number of items (two nibbles), then the items, five nibbles each: a key (two) and a value (three, signed
// 12 bits). At most eight frames: 12 items. Keys: 0 a command, 1 the instrument, 2 the speed.
export const KEY = { COMMAND: 0, INSTRUMENT: 1, SPEED: 2 };
export const CMD = { DRIVE: 1, HAND: 2, STOP: 3, QUIT: 4, REPORT: 5 };
export const LIVE_MARK = 15;
export const MAX_FRAMES = 8;
export const MAX_ITEMS = 12;

export const frameSum = (n) => { let t = 5; for (let i = 0; i < 11; i++) t += (i + 1) * n[i]; return t & 15; };
export const isFrame = (n) => !!n && n.length === 12 && n[1] === LIVE_MARK && frameSum(n) === n[11];

export const commandItem = (code) => [KEY.COMMAND, code];
export const instrumentItem = (i) => [KEY.INSTRUMENT, clampInstrument(i)];
export const speedItem = (v) => [KEY.SPEED, clampSpeed(v)];

// The frames (1 to 8) that carry these [key, value] items, or null when they do not fit.
export function encodeMessage(items, msg = 1) {
  if (items.length > MAX_ITEMS) return null;
  const stream = [items.length >> 4, items.length & 15];
  for (const [key, value] of items) {
    const v = value & 0xfff;
    stream.push(key >> 4, key & 15, (v >> 8) & 15, (v >> 4) & 15, v & 15);
  }
  const count = Math.max(1, Math.ceil(stream.length / 8));
  if (count > MAX_FRAMES) return null;
  const frames = [];
  for (let i = 0; i < count; i++) {
    const data = stream.slice(i * 8, i * 8 + 8);
    while (data.length < 8) data.push(0);
    const frame = [msg & 15, LIVE_MARK, (i === count - 1 ? 8 : 0) | i, ...data, 0];
    frame[11] = frameSum(frame);
    frames.push(frame);
  }
  return frames;
}

// A frame as the Bluetooth command of the API wants it (thymio.setActuatorState). What the command also carries is set to
// what the mode shows anyway, or to nothing: the mode puts its own lights back at its next tick (20 ms). The motors are the
// exception: the firmware sets them to what the command says, so they are given the speeds the wheels have. Sound 0 leaves
// what is playing alone.
const nib = (v) => Math.max(0, Math.min(15, Math.round(v)));
export const liveActuator = (frame, { motors = [0, 0], instrument = 0 } = {}) => ({
  circleLEDs: new Array(8).fill(0),
  frontLegoLEDs: Array.from({ length: 8 }, (_, i) => (i === legoOfInstrument(instrument) ? 15 : 0)),
  rearLegoLEDs: new Array(8).fill(0),
  flRGB: { r: nib(frame[0]), g: nib(frame[1]), b: nib(frame[2]) },
  frRGB: { r: nib(frame[3]), g: nib(frame[4]), b: nib(frame[5]) },
  blRGB: { r: nib(frame[6]), g: nib(frame[7]), b: nib(frame[8]) },
  brRGB: { r: nib(frame[9]), g: nib(frame[10]), b: nib(frame[11]) },
  motorLeft: Math.round(motors[0]) || 0, motorRight: Math.round(motors[1]) || 0, sound: 0,
  smallBottomRGB: { r: 0, g: 0, b: 0 }, smallBackRGB: { r: 0, g: 0, b: 0 },
  buttonLEDs: [0, 0, 0, 0], receiverLED: 0, microphoneLED: false,
});
export const liveNibbles = (a) => [a.flRGB, a.frRGB, a.blRGB, a.brRGB].flatMap((c) => [c.r, c.g, c.b]);

// What the page asks for, as the items of a message. `change` is { instrument, speed, command }: the instrument and the speed come
// before the command, so that a reading starts with them. Returns arrays of at most MAX_ITEMS items.
export function itemsFor(change) {
  const items = [];
  if (change.instrument != null) items.push(instrumentItem(change.instrument));
  if (change.speed != null) items.push(speedItem(change.speed));
  if (change.command != null) items.push(commandItem(change.command));
  return items.length ? [items] : [];
}
