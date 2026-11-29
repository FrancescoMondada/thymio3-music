// The configuration of the page as a short text, for a QR code, and back. A teacher shows the code, the students scan it and end up with
// the same page: the language, the score, the length of a beat on the floor, the speed, the instrument and, when the virtual floor was
// changed by hand, its stripes.
//
//   T3M1;l=fr;p=0;s=cccde2d2ceddc4;u=40;v=100;i=0
//   T3M1;l=fr;p=0;s=ccd;u=40;v=100;i=1;f=r25w15r40y40
//
// The first word names the format and its version (the cards application writes T3C1, the learning one T3L1, the drawing one T3D1: their
// codes are not ours). A field is `letter=value`; the order does not matter, a field that is missing leaves that part of the page as it
// is, and a field that is not valid is dropped: what comes from a scan is data, read strictly, never run. `s` is the score (c d e f g a:
// Do..La, z a rest, followed by the beats when more than one; `s=` an empty score), `u` the length of a beat in mm, `v` the robot's
// speed, `i` the instrument (0..6), `f` the stripes of the virtual floor (colour letter and mm) when they are not simply the score's: a
// code with a score and no `f` puts the floor back to following the score. `p` is the setting "show the pseudonym under the QR code"
// (1 yes, 0 no): the setting travels, the pseudonym itself does not (it is text written on the page of each device).
import { LANGS } from './i18n.js';
import { UNIT_MIN, UNIT_MAX, UNIT_STEP, MIN_SPEED, MAX_SPEED, INSTRUMENTS, clampSpeed, clampUnit, clampInstrument } from './spec.js';
import { scoreText, parseScore, stripesText, parseStripes } from './score.js';

export const PREFIX = 'T3M1';
export const APP_URL = 'https://francescomondada.github.io/thymio3-music/';   // the demo, for the QR code that opens it on the other screens of a class
// What the QR code of the application can hold, by the browser it should open in. `web`: the plain address, opened by the camera's own choice
// of browser (Chrome or Samsung Internet on Android, both with Web Bluetooth). `ios`: the custom scheme of Bluefy, the browser with Web
// Bluetooth for iPhone and iPad, that must be installed; Bluefy's own documentation does not give the form of its link, so `open?url=` with
// the encoded address is the usual one and the thing to check on an iPad first. There is no code for Chrome on Android: an `intent://` link is
// not opened by the camera of a Samsung (it takes anything that is not a web link for text).
export const APP_LINKS = {
  web: APP_URL,
  ios: `bluefy://open?url=${encodeURIComponent(APP_URL)}`,
};
export const MAX_TEXT = 700;                                   // a longer text is not ours (ours is about 690 characters at most)

const INT = /^\d{1,4}$/;
const int = (s) => (INT.test(s) ? Number(s) : NaN);
const within = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;

// What the page holds -> the text. `c`: { lang, showName, score, unit, speed, instrument, floor }; a part that is missing is left out.
export function encodeConfig(c) {
  const out = [PREFIX];
  if (LANGS.some((l) => l.id === c.lang)) out.push(`l=${c.lang}`);
  if (c.showName != null) out.push(`p=${c.showName ? 1 : 0}`);
  if (Array.isArray(c.score)) out.push(`s=${scoreText(c.score)}`);
  if (c.unit != null) out.push(`u=${clampUnit(c.unit)}`);
  if (c.speed != null) out.push(`v=${clampSpeed(c.speed)}`);
  if (c.instrument != null) out.push(`i=${clampInstrument(c.instrument)}`);
  if (Array.isArray(c.floor)) out.push(`f=${stripesText(c.floor)}`);
  return out.join(';');
}

// The text of a code -> what it holds, field by field (only the valid ones, in the page's units), or null when it is not one of ours.
export function decodeConfig(text) {
  if (typeof text !== 'string' || text.length > MAX_TEXT) return null;
  const [head, ...fields] = text.trim().split(';');
  if (head !== PREFIX) return null;
  const out = {};
  for (const field of fields) {
    const i = field.indexOf('=');
    if (i < 1) continue;
    const key = field.slice(0, i), v = field.slice(i + 1);
    switch (key) {
      case 'l': if (LANGS.some((l) => l.id === v)) out.lang = v; break;
      case 'p': if (v === '1' || v === '0') out.showName = v === '1'; break;
      case 's': { const score = parseScore(v); if (score) out.score = score; break; }
      case 'u': { const n = int(v); if (within(n, UNIT_MIN, UNIT_MAX) && n % UNIT_STEP === 0) out.unit = n; break; }
      case 'v': { const n = int(v); if (within(n, MIN_SPEED, MAX_SPEED)) out.speed = n; break; }
      case 'i': { const n = int(v); if (within(n, 0, INSTRUMENTS.length - 1)) out.instrument = n; break; }
      case 'f': { const floor = parseStripes(v); if (floor) out.floor = floor; break; }
      default: break;                                 // a field of a later version: ignored
    }
  }
  return Object.keys(out).length ? out : null;
}

// A decoded configuration set up in the page's store. Returns what the robot is to be told ({ speed, instrument }, for the parts the
// code held), and nothing is done while the robot reads (null).
export function applyConfig(store, cfg) {
  if (!cfg || store.s.state !== 'idle') return null;
  if (cfg.score) {
    store.s.selected = -1;
    store.setScore(cfg.score);
    store.setFloor(cfg.floor ?? null);
    store.forgetReading();
  } else if (cfg.floor) store.setFloor(cfg.floor);
  if (cfg.unit != null) store.setUnit(cfg.unit);
  if (cfg.speed != null) store.chooseSpeed(cfg.speed);
  if (cfg.instrument != null) store.chooseInstrument(cfg.instrument);
  return { ...(cfg.speed != null ? { speed: store.s.speed } : {}), ...(cfg.instrument != null ? { instrument: store.s.instrument } : {}) };
}
