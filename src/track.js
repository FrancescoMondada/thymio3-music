// Where things are in the one big picture of the page (components/Track.jsx): lines of music, each with its staff, under it the strip of
// colours as it lies on the floor, and under that what the robot has read. Along a line, left to right is both the time of the music and
// the distance on the floor: a note is exactly above its stripe. Pure functions, no import of the browser: Node can test them.
import { LEAD_MM, TAIL_MM, STOP_BAR_MM } from './spec.js';

// All sizes are those of the drawing, which is then enlarged to the screen (zoomFor, below): the music is written large.
// ---- the heights of a line ------------------------------------------------------------------------------------
export const STRIP_Y = 90;                   // the top of the strip (the staff and its Do, on a short line under it, are above)
export const STRIP_H = 40;
export const MARK_Y = STRIP_Y + STRIP_H + 18;       // the middle of what was read
export const ROW_H = MARK_Y + 23;

// ---- the pastilles of the chosen note (components/Track.jsx) ----------------------------------------------------
export const PASTILLE_R = 15.5;                      // "erase" and "done", under its colour
export const PASTILLE_APART = 19;                    // their middles, left and right of the middle of its place
export const FOOT_W = 2 * (PASTILLE_APART + PASTILLE_R + 3);      // the chosen place is at least this wide where they are
export const PASTILLE_Y = STRIP_Y + STRIP_H + 5 + PASTILLE_R;
export const PLUS_R = 11.5;                          // "add a note", on the strip at both sides

// ---- how much the drawing is enlarged --------------------------------------------------------------------------
export const ZOOM_MIN = 1.25;                // on a small screen
export const ZOOM_MOST = 2.6;                // on a very large one

// ---- the widths -------------------------------------------------------------------------------------------------
export const LEFT = 62;                      // the clef, the time signature; on the floor, the white before the first colour
export const LEAD_PPM = 0.6;                 // that white is drawn shorter than it is, so that the robot at the start fits in the picture
export const RIGHT = 8;
export const BEAT_MIN = 58;                  // a beat is never drawn narrower than this...
export const BEAT_MAX = 84;                  // ...nor wider
export const BEAT_SQUEEZED = 46;             // unless it is to keep the end of the strip on the line of the last notes
export const BEATS_PER_BAR = 4;
export const MIN_WIDTH = 260;

// The events of a score in groups that end on a bar line (a note that crosses the line closes the group after it).
function barGroups(events) {
  const groups = [];
  let group = [];
  let beats = 0;
  events.forEach((e, i) => {
    beats += e.d;
    const ends = beats >= BEATS_PER_BAR;
    group.push({ i, d: e.d, bar: ends });
    if (ends) { groups.push(group); group = []; beats %= BEATS_PER_BAR; }
  });
  if (group.length) groups.push(group);
  return groups;
}

// `events` [{ n, d }], the width of the picture in px and the length of a beat on the floor in mm give:
//   rows     [{ mm0, mm1, items }]: the part of the floor each line shows, from mm0 to mm1, and the events on it
//   items    [{ i, row, x, w, bar }]: each event, in the order of the score
//   beatPx, ppm (px for a mm), width, height, end { row, x }: where the end of the strip (white, then black) begins
export function layoutTrack(events, width, unit) {
  const w = Math.max(MIN_WIDTH, Math.floor(width));
  const usable = w - LEFT - RIGHT;
  const bars = Math.max(1, Math.floor(usable / (BEATS_PER_BAR * BEAT_MIN)));
  const beatPx = Math.min(BEAT_MAX, usable / (bars * BEATS_PER_BAR));
  const layout = fill(events, w, unit, beatPx);
  // the end of the strip alone on a line: draw everything a little narrower, if that brings it back beside the last notes
  const [before, last] = [layout.rows[layout.rows.length - 2], layout.rows[layout.rows.length - 1]];
  if (before && !last.items.length) {
    const beats = (before.mm1 - before.mm0 + TAIL_MM + STOP_BAR_MM) / unit;
    const narrower = (usable - 0.5) / beats;
    if (narrower >= Math.max(BEAT_SQUEEZED, 0.8 * beatPx)) {        // (not much narrower: the notes stay large)
      const again = fill(events, w, unit, narrower);
      if (again.rows[again.rows.length - 1].items.length) return again;
    }
  }
  return layout;
}

function fill(events, w, unit, beatPx) {
  const usable = w - LEFT - RIGHT;
  const ppm = beatPx / unit;
  const rows = [{ mm0: 0, mm1: 0, items: [] }];
  const items = [];
  let used = 0;                              // px taken on the last line
  let mm = 0;                                // the distance on the floor
  const room = (px) => rows[rows.length - 1].items.length > 0 && used + px > usable + 0.5;
  const newRow = () => { rows.push({ mm0: mm, mm1: mm, items: [] }); used = 0; };
  for (const group of barGroups(events)) {
    if (room(group.reduce((s, e) => s + e.d, 0) * beatPx)) newRow();
    for (const e of group) {
      if (room(e.d * beatPx)) newRow();                                   // a group wider than a line is cut between two notes
      const row = rows[rows.length - 1];
      const item = { i: e.i, row: rows.length - 1, x: LEFT + used, w: e.d * beatPx, bar: e.bar };
      row.items.push(item);
      items.push(item);
      used += item.w;
      mm += e.d * unit;
      row.mm1 = mm;
    }
  }
  let end = null;
  if (events.length) {
    const tail = TAIL_MM + STOP_BAR_MM;
    if (room(tail * ppm)) newRow();
    end = { row: rows.length - 1, x: LEFT + used };
    rows[rows.length - 1].mm1 = mm + tail;
  }
  return { rows, items, beatPx, ppm, width: w, height: rows.length * ROW_H, end };
}

// How much a window of `width` x `height` px enlarges the drawing, so that the notes are large: in a wide window, about two bars across
// and a line and a third down; in a tall one, a bar across and two lines down. It depends on the window only: the music does not change
// size while it is written.
export function zoomFor(width, height) {
  const widest = width / MIN_WIDTH;                                       // beyond that a line would not fit
  const least = Math.max(1, Math.min(ZOOM_MIN, height / ROW_H));          // (a very low window: a whole line still has to be seen)
  const wide = Math.min(width / 560, height / (1.35 * ROW_H));
  const tall = Math.min(width / 390, height / (2.2 * ROW_H));
  return Math.min(widest, Math.max(least, Math.min(ZOOM_MOST, Math.max(wide, tall))));
}

// The line that shows the distance `mm`, and where it is on it.
export function rowOfMm(layout, mm) {
  let r = 0;
  while (r + 1 < layout.rows.length && mm >= layout.rows[r + 1].mm0) r += 1;
  return r;
}
export const xOfMm = (layout, row, mm) => LEFT + (mm - layout.rows[row].mm0) * (mm < 0 ? LEAD_PPM : layout.ppm);

// Where the robot (the mm under its colour sensor) is drawn: it stays inside the picture even when it is far before or after the strip.
export function robotSpot(layout, mm) {
  const row = rowOfMm(layout, mm);
  return { row, x: Math.max(6, Math.min(layout.width - 6, xOfMm(layout, row, mm))) };
}

// The other way round, for a robot that is dragged: the point (px, py) of the picture is how far along the strip?
export function mmAtPoint(layout, px, py) {
  const r = Math.max(0, Math.min(layout.rows.length - 1, Math.floor(py / ROW_H)));
  const row = layout.rows[r];
  if (r === 0 && px < LEFT) return Math.max(-LEAD_MM, (px - LEFT) / LEAD_PPM);
  const mm = row.mm0 + Math.max(0, px - LEFT) / layout.ppm;
  return r === layout.rows.length - 1 ? mm : Math.min(row.mm1 - 0.5, mm);
}

// Where a note carried to the point (px, py) of the picture would go: before the event `at` (the number of events: after the last one);
// `row` and `x` say where to show it.
export function gapAt(layout, px, py) {
  const { items, rows } = layout;
  if (!items.length) return { at: 0, row: 0, x: LEFT };
  const r = Math.max(0, Math.min(rows.length - 1, Math.floor(py / ROW_H)));
  const here = rows[r].items;
  if (!here.length) return { at: items.length, row: r, x: LEFT };        // the line that has only the end of the strip
  const next = here.find((it) => px < it.x + it.w / 2);
  if (next) return { at: next.i, row: r, x: next.x };
  const last = here[here.length - 1];
  return { at: last.i + 1, row: r, x: last.x + last.w };
}

// Where the pastilles of a chosen place are: their middle, kept inside the picture, and the two sides where a note can be added.
export function pastilleSpots(layout, item) {
  const within = (x, half) => Math.max(half, Math.min(layout.width - half, x));
  return {
    x: within(item.x + item.w / 2, FOOT_W / 2),
    before: within(item.x, PLUS_R + 1),
    after: within(item.x + item.w, PLUS_R + 1),
  };
}

// The pieces of the strip on each line: [{ row, c, x, w, mm, sep, from, label }]. A stripe cut by the end of a line is in two pieces; its
// length is written on the longer one (`label`).
export function stripPieces(layout, stripes) {
  const out = [];
  let at = 0;
  const all = layout.end ? [...stripes, { c: 'w', mm: TAIL_MM, from: -1, tail: true }, { c: 'k', mm: STOP_BAR_MM, from: -1, tail: true }] : stripes;
  for (const s of all) {
    const from = at;
    at += s.mm;
    const pieces = [];
    layout.rows.forEach((row, r) => {
      const a = Math.max(from, row.mm0);
      const b = Math.min(at, row.mm1);
      if (b - a > 0.01) pieces.push({ row: r, c: s.c, x: xOfMm(layout, r, a), w: (b - a) * layout.ppm, mm: s.mm, sep: !!s.sep, tail: !!s.tail, from: s.from, label: false });
    });
    if (pieces.length) pieces.reduce((best, p) => (p.w > best.w ? p : best)).label = true;
    out.push(...pieces);
  }
  return out;
}

// What was read, set against the score: `at[i]` for the event i of the score that something was read for, `extra` what was read beyond
// its end. `result` is what compare() says (score.js).
export function readingMarks(result, read) {
  const at = {};
  const extra = [];
  read.forEach((r, k) => {
    const wanted = result.target[k];
    const entry = { mark: result.marks[k], n: r.n, d: r.d, open: !!r.open };
    if (wanted) at[wanted.from] = entry;
    else extra.push(entry);
  });
  return { at, extra };
}
