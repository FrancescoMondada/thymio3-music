import React from 'react';
import { PRINT_CSS, colourOfNote } from '../spec.js';

// The signs of music: the treble clef, a note whose head has the colour that plays it, the rests. The staff has five lines (GAP apart,
// the top one at TOP); Do sits on a short line of its own under it.
export const GAP = 11;                      // between two lines of the staff
export const TOP = 22;                      // the top line
export const BOTTOM = TOP + 4 * GAP;        // the bottom line: Mi

// the height of a note: each note half a gap higher than the one before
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
