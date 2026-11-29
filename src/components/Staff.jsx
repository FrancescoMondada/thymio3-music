import React from 'react';
import { PRINT_CSS, colourOfNote } from '../spec.js';
import { useSize } from '../util.js';
import { fmt, beatsText } from '../i18n.js';

// A score on staves (treble clef, four beats to a bar), as many lines as the width asks for. Each note head has the colour that plays it;
// under the staff, a band shows the same colours (the strip, in small) and the names of the notes. With `marks`, a sign under each note
// says how it compares with the wanted score.
const GAP = 11;                      // between two lines of the staff
const TOP = 22;                      // the top line
const BOTTOM = TOP + 4 * GAP;        // the bottom line: Mi
const BAND_Y = BOTTOM + 23;
const BAND_H = 15;
const NAME_Y = BAND_Y + BAND_H + 16;
const MARK_Y = NAME_Y + 17;
const CLEF_W = 36;
const TIME_W = 18;
const BAR_W = 12;
const WIDTHS = [0, 40, 52, 64, 76];  // the room of an event, by its beats
const BEATS_PER_BAR = 4;

// the height of a note: Do sits on a short line under the staff, each note half a gap higher
export const noteY = (n) => BOTTOM - (n - 2) * (GAP / 2);

export function Clef({ x = 6 }) {
  return (
    <g className="clef" transform={`translate(${x} ${TOP}) scale(1.1)`}>
      <path d="M13.5 31 C10.5 31 10 26.5 13.5 25 C18.5 23 23 27 22 32 C21 38 15 40.5 10 38.5 C3.5 36 2.5 28 6 22.5 C9.5 17 16.500 13.5 19 7 C21 2 21 -8 17.5 -9.5 C14 -10.5 11.5 -3 12.5 4 L18.5 45 C19.500 52 15 55.500 11 53.500" />
      <circle cx="11.3" cy="51" r="3" />
    </g>
  );
}

export function Note({ n, d, x }) {
  if (n < 0) return <Rest d={d} x={x} />;
  const y = noteY(n);
  const colour = PRINT_CSS[colourOfNote(n)];
  const whole = d === 4;
  return (
    <g className="note">
      {n === 0 && <path className="ledger" d={`M${x - 13} ${y} H${x + 13}`} />}
      {d < 4 && <path className="stem" d={`M${x + 7} ${y - 1.5} V${y - 36}`} />}
      <ellipse className="head" cx={x} cy={y} rx={whole ? 9.5 : 8} ry={whole ? 6.4 : 5.8} fill={colour} transform={whole ? undefined : `rotate(-20 ${x} ${y})`} />
      {d > 1 && <ellipse className="hole" cx={x} cy={y} rx={whole ? 4.4 : 4.2} ry={whole ? 3.5 : 2.3} transform={`rotate(${whole ? 35 : -35} ${x} ${y})`} />}
      {d === 3 && <circle className="dot-mark" cx={x + 14} cy={n % 2 === 0 ? y - 3 : y} r="2.4" />}
    </g>
  );
}

function Rest({ d, x }) {
  const middle = TOP + 2 * GAP;
  return (
    <g className="rest">
      {d === 1 && <path className="rest-quarter" d={`M${x - 4} ${middle - 15} L${x + 4} ${middle - 6} L${x - 2} ${middle + 1} L${x + 4} ${middle + 9} C${x - 4} ${middle + 5} ${x - 7} ${middle + 12} ${x + 1} ${middle + 16}`} />}
      {(d === 2 || d === 3) && <rect x={x - 8} y={middle - 6} width="16" height="6" />}
      {d === 3 && <circle cx={x + 14} cy={middle - 4} r="2.4" />}
      {d === 4 && <rect x={x - 8} y={TOP + GAP} width="16" height="6" />}
    </g>
  );
}

const MARK = {
  ok: 'M-4.5 0.5 L-1.5 3.5 L4.5 -3', wrong: 'M-3.5 -3.5 L3.5 3.5 M3.5 -3.5 L-3.5 3.5', extra: 'M-4.5 0 H4.5 M0 -4.5 V4.5', rhythm: 'M-4.5 1.5 Q-2.2 -3 0 0 T4.5 -1.5',
};

// The events laid out on lines: [{ items: [{ i, x, w, bar }], width }]. A bar goes to the next line when it does not fit.
export function layout(events, width) {
  const bars = [];
  let bar = [];
  let beats = 0;
  events.forEach((e, i) => {
    bar.push({ i, w: WIDTHS[e.d] });
    beats += e.d;
    if (beats >= BEATS_PER_BAR) { bars.push(bar); bar = []; beats %= BEATS_PER_BAR; }
  });
  if (bar.length) bars.push(bar);
  const closed = (list) => list.reduce((s, it) => s + events[it.i].d, 0);
  const lines = [{ items: [], x: CLEF_W + TIME_W }];
  let total = 0;
  for (const b of bars) {
    total += closed(b);
    const need = b.reduce((s, it) => s + it.w, 0);
    let line = lines[lines.length - 1];
    if (line.items.length && line.x + need > width - 4) { line = { items: [], x: CLEF_W + 4 }; lines.push(line); }
    for (const it of b) {
      if (line.items.length && line.x + it.w > width - 4) { line = { items: [], x: CLEF_W + 4 }; lines.push(line); }
      line.items.push({ i: it.i, x: line.x, w: it.w, bar: false });
      line.x += it.w;
    }
    if (total % BEATS_PER_BAR === 0 || closed(b) >= BEATS_PER_BAR) { line.items[line.items.length - 1].bar = true; line.x += BAR_W; }
  }
  return lines;
}

export default function Staff({ t, events, label, selected = -1, current = -1, marks = null, onSelect = null, ghost = false }) {
  const [ref, size] = useSize({ width: 600, height: 100 });
  const width = Math.max(220, Math.floor(size.width));
  const lines = layout(events, width);
  const height = marks ? MARK_Y + 14 : NAME_Y + 8;
  const nameOf = (n) => (n < 0 ? t.notes.rest : t.notes[`n${n}`]);
  return (
    <div className={ghost ? 'staff ghost' : 'staff'} ref={ref} role="group" aria-label={label}>
      {lines.map((line, k) => {
        const end = Math.min(width - 2, Math.max(line.x + 6, lines.length > 1 ? width - 2 : 190));
        return (
          <svg key={k} width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="staff-line">
            <g className="lines">{[0, 1, 2, 3, 4].map((j) => <path key={j} d={`M2 ${TOP + j * GAP} H${end}`} />)}</g>
            <Clef />
            {k === 0 && <g className="time" aria-hidden="true"><text x={CLEF_W + 7} y={TOP + 2 * GAP - 2}>4</text><text x={CLEF_W + 7} y={BOTTOM - 2}>4</text></g>}
            {line.items.map(({ i, x, w, bar }) => {
              const e = events[i];
              const mid = x + Math.min(w / 2, 22);
              const c = colourOfNote(e.n);
              const again = e.n >= 0 && events[i + 1]?.n === e.n;
              const mark = marks?.[i];
              const what = nameOf(e.n);
              const aria = `${fmt(t.score.event, { i: i + 1, what, beats: beatsText(t, e.d) })}${mark ? `, ${t.reading[`mark${mark[0].toUpperCase()}${mark.slice(1)}`]}` : ''}`;
              return (
                <g
                  key={i} className={`event${i === selected ? ' selected' : ''}${i === current ? ' current' : ''}${e.open ? ' open' : ''}${onSelect ? ' pickable' : ''}`}
                  role={onSelect ? 'button' : 'img'} tabIndex={onSelect ? 0 : undefined} aria-label={aria} aria-pressed={onSelect ? i === selected : undefined}
                  onClick={onSelect ? () => onSelect(i) : undefined}
                  onKeyDown={onSelect ? (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); onSelect(i); } } : undefined}
                  data-note={e.n} data-beats={e.d} data-mark={mark || undefined}
                >
                  <rect className="back" x={x + 1} y="2" width={w - 2} height={height - 4} rx="8" />
                  <Note n={e.n} d={e.d} x={mid} />
                  <rect className="band" x={x} y={BAND_Y} width={w} height={BAND_H} fill={PRINT_CSS[c]} />
                  {again && <rect className="band sep" x={x + w - 7} y={BAND_Y} width="7" height={BAND_H} fill={PRINT_CSS.w} />}
                  <text className="name" x={mid} y={NAME_Y} textAnchor="middle">{e.n < 0 ? '–' : what}</text>
                  {mark && (
                    <g className={`mark ${mark}`} transform={`translate(${mid} ${MARK_Y})`}>
                      <circle r="9" />
                      <path d={MARK[mark]} />
                    </g>
                  )}
                  {bar && <path className="barline" d={`M${x + w + BAR_W / 2} ${TOP} V${BOTTOM}`} />}
                </g>
              );
            })}
          </svg>
        );
      })}
    </div>
  );
}
