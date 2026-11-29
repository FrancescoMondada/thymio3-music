// The score, the strip of colours it asks for, and the score the robot reads on a strip. Pure functions, no import of the browser.
//
// A score is a list of events { n, d }: n is a note (0 Do .. 5 La) or -1 (a rest), d how many beats it lasts (1..4).
// A strip is a list of stripes { c, mm }: a colour letter (r y g c b p w k) and a length on the floor. A stripe made from a score also
// says which event it comes from (`from`, -1 for none) and whether it is only a separator (`sep`).
import {
  REST, NOTES, BEATS, SCORE_MAX, STRIPES_MAX, STRIPE_MIN_MM, STRIPE_MAX_MM, COLOUR_CODES, LEAD_MM, TAIL_MM, STOP_BAR_MM, REST_FRACTION,
  SAFE_MS, SPEED_STEP, MIN_SPEED, MAX_SPEED, colourOfNote, noteOfColour, separatorMm,
} from './spec.js';

export const isEvent = (e) => !!e && Number.isInteger(e.n) && e.n >= REST && e.n < NOTES.length && BEATS.includes(e.d);
export const cleanScore = (list) => (Array.isArray(list) ? list.filter(isEvent).slice(0, SCORE_MAX).map(({ n, d }) => ({ n, d })) : []);
export const beatsOf = (score) => score.reduce((sum, e) => sum + e.d, 0);

// ---- as a short text (QR code, memory of the tab): c d e f g a the notes, z a rest, then the beats when more than one --------
export const scoreText = (score) => cleanScore(score).map((e) => `${e.n < 0 ? 'z' : NOTES[e.n].letter}${e.d > 1 ? e.d : ''}`).join('');
export function parseScore(text) {
  if (typeof text !== 'string' || !/^([cdefgaz][1-4]?)*$/.test(text)) return null;
  const parts = text.match(/[cdefgaz][1-4]?/g) || [];
  if (parts.length > SCORE_MAX) return null;
  return parts.map((p) => ({ n: p[0] === 'z' ? REST : NOTES.findIndex((x) => x.letter === p[0]), d: p[1] ? Number(p[1]) : 1 }));
}

// ---- the tunes proposed as examples (traditional melodies and Beethoven: they use only Do..La) --------------------------------
export const EXAMPLES = [
  { id: 'lune', text: 'cccde2d2ceddc4' },                       // Au clair de la lune
  { id: 'maman', text: 'ccggaag2ffeeddc2' },                    // Ah ! vous dirai-je, maman
  { id: 'joie', text: 'eefggfedccdeedd2' },                     // Ode to joy
];

// ---- score -> strip ------------------------------------------------------------------------------------------
export function stripesFromScore(score, unit) {
  const out = [];
  const sep = separatorMm(unit);
  const list = cleanScore(score);
  list.forEach((e, i) => {
    const next = list[i + 1];
    const again = e.n >= 0 && next && next.n === e.n;           // the same note twice: a bit of white in between
    const mm = e.d * unit - (again ? sep : 0);
    const last = out[out.length - 1];
    if (e.n < 0 && last && last.c === 'w' && !last.sep) last.mm += mm;      // two rests are one white stripe
    else out.push({ c: colourOfNote(e.n), mm, from: i, sep: false });
    if (again) out.push({ c: 'w', mm: sep, from: -1, sep: true });
  });
  return out;
}

export const stripLength = (stripes) => stripes.reduce((sum, s) => sum + s.mm, 0);

// What there is to cut: how many stripes of each colour and length, in the order the colours appear.
export function shoppingList(stripes) {
  const map = new Map();
  for (const s of stripes) {
    const key = `${s.c}:${s.mm}`;
    if (!map.has(key)) map.set(key, { c: s.c, mm: s.mm, count: 0 });
    map.get(key).count += 1;
  }
  return [...map.values()].sort((a, b) => COLOUR_CODES.indexOf(a.c) - COLOUR_CODES.indexOf(b.c) || b.mm - a.mm);
}

// The colour of the floor at x mm (0 is where the first stripe begins): white before, the stripes, white, the black bar, white again.
export function floorColourAt(stripes, x) {
  if (x < 0) return 'w';
  let end = 0;
  for (const s of stripes) { end += s.mm; if (x < end) return s.c; }
  if (x < end + TAIL_MM) return 'w';
  if (x < end + TAIL_MM + STOP_BAR_MM) return 'k';
  return 'w';
}
export const startX = () => -LEAD_MM / 2;                       // where the colour sensor of the virtual robot starts

// ---- a strip as a text, for the QR code: "r40w15y80" -----------------------------------------------------------
export const cleanStripes = (list) => (Array.isArray(list) ? list : [])
  .filter((s) => s && COLOUR_CODES.includes(s.c) && Number.isInteger(s.mm) && s.mm >= STRIPE_MIN_MM && s.mm <= STRIPE_MAX_MM)
  .slice(0, STRIPES_MAX)
  .map(({ c, mm }) => ({ c, mm, from: -1, sep: false }));
export const stripesText = (stripes) => cleanStripes(stripes).map((s) => `${s.c}${s.mm}`).join('');
export function parseStripes(text) {
  if (typeof text !== 'string' || !/^([rygcbpwk]\d{1,3})*$/.test(text)) return null;
  const out = (text.match(/[rygcbpwk]\d{1,3}/g) || []).map((p) => ({ c: p[0], mm: Number(p.slice(1)) }));
  if (out.length > STRIPES_MAX || !out.every((s) => s.mm >= STRIPE_MIN_MM && s.mm <= STRIPE_MAX_MM)) return null;
  return cleanStripes(out);
}

// ---- what the robot reads -> a score ----------------------------------------------------------------------------
// `segments`: what the robot has said it hears, in order, each { c, at }: a note colour, 'w' or '-' (silence), and the distance in mm at
// which it began. `dist`: where the robot is now. `mode`: 'drive' (the robot rolls: lengths make beats) or 'hand' (it is moved by hand:
// only the notes count). `active`: the reading goes on.
export function readScore(segments, { dist = 0, unit, mode = 'drive', active = false } = {}) {
  if (mode === 'hand') return segments.filter((s) => noteOfColour(s.c) >= 0).slice(0, SCORE_MAX).map((s) => ({ n: noteOfColour(s.c), d: 1, open: false }));
  const out = [];
  let quiet = 0;
  segments.forEach((s, i) => {
    const end = i + 1 < segments.length ? segments[i + 1].at : dist;
    const mm = Math.max(0, end - s.at);
    const n = noteOfColour(s.c);
    if (n < 0) { quiet += mm; return; }
    if (quiet > 0 && out.length) {
      if (quiet < REST_FRACTION * unit) out[out.length - 1].mm += quiet;      // a separator belongs to the note before it
      else out.push({ n: REST, mm: quiet });
    }
    quiet = 0;
    out.push({ n, mm });
  });
  return out.slice(0, SCORE_MAX).map((e, i) => ({
    n: e.n,
    d: Math.max(1, Math.min(BEATS[BEATS.length - 1], Math.round(e.mm / unit))),
    // the last note may still grow: until a silence long enough to be a rest has followed it, or the reading has ended
    open: active && i === out.length - 1 && quiet < REST_FRACTION * unit,
  }));
}

// A score as the robot can tell it: no rest at either end, two rests in a row are one; `notesOnly` (a reading by hand) leaves only the
// notes, one beat each. Each event keeps the index it had (`from`).
export function normalize(score, { notesOnly = false } = {}) {
  const list = cleanScore(score).map((e, from) => ({ ...e, from }));
  if (notesOnly) return list.filter((e) => e.n >= 0).map((e) => ({ ...e, d: 1 }));
  const out = [];
  for (const e of list) {
    const last = out[out.length - 1];
    if (e.n < 0) {
      if (!last) continue;
      if (last.n < 0) { last.d = Math.min(BEATS[BEATS.length - 1], last.d + e.d); continue; }
    }
    out.push(e);
  }
  while (out.length && out[out.length - 1].n < 0) out.pop();
  return out;
}

// The score the robot read against the one that was wanted, place by place.
//   marks[i]     of the i-th event read: 'ok', 'rhythm' (the right note, not the right length), 'wrong' or 'extra'
//   target       the wanted score as the robot can tell it; targetMarks[i] the mark of its i-th event, or undefined (not read yet)
//   status       'none' (no score wanted) | 'waiting' | 'wrong' | 'extra' | 'sofar' (right until here) | 'rhythm' | 'short' (ended too
//                early) | 'done' (all of it, right); `at` the first place that matters for it
export function compare(score, read, { mode = 'drive', active = false } = {}) {
  const target = normalize(score, { notesOnly: mode === 'hand' });
  const marks = read.map((r, i) => {
    const t = target[i];
    if (!t) return 'extra';
    if (r.n !== t.n) return 'wrong';
    return mode === 'drive' && !r.open && r.d !== t.d ? 'rhythm' : 'ok';
  });
  const targetMarks = target.map((_, i) => marks[i]);
  let status = 'sofar';
  let at = read.length;
  const bad = marks.findIndex((m) => m === 'wrong' || m === 'extra');
  const off = marks.indexOf('rhythm');
  const complete = read.length >= target.length && !(read[target.length - 1]?.open);
  if (!target.length) status = 'none';
  else if (bad >= 0) { status = marks[bad]; at = bad; }
  else if (off >= 0) { status = 'rhythm'; at = off; }
  else if (complete) status = 'done';
  else if (!read.length) status = active ? 'waiting' : 'none';
  else if (!active && read.length < target.length) status = 'short';
  return { target, marks, targetMarks, status, at };
}

// ---- is the robot too fast for the strip? ----------------------------------------------------------------------
export function speedCheck(stripes, speed, k) {
  if (!stripes.length) return { tooFast: false, safe: MAX_SPEED };
  const shortest = Math.min(...stripes.map((s) => s.mm));
  const safe = Math.max(MIN_SPEED, Math.min(MAX_SPEED, Math.floor(shortest / ((SAFE_MS / 1000) * k) / SPEED_STEP) * SPEED_STEP));
  return { tooFast: speed > safe, safe };
}

export const beatSeconds = (unit, speed, k) => unit / (speed * k);
export const tempo = (unit, speed, k) => Math.round(60 / beatSeconds(unit, speed, k));      // beats a minute
