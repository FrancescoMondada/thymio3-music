import React from 'react';
import { Note } from './Staff.jsx';
import { PRINT_CSS, ON_COLOUR, colourOfNote } from '../spec.js';

// The note that is carried, drawn above the finger so that it stays in sight: the note on its staff height and its name on its colour.
export default function DragGhost({ t, drag }) {
  const colour = drag.n < 0 ? 'w' : colourOfNote(drag.n);
  return (
    <div className={drag.eraser ? 'drag-ghost over-eraser' : 'drag-ghost'} style={{ left: drag.x, top: drag.y, '--c': PRINT_CSS[colour], '--on': ON_COLOUR[colour] }} aria-hidden="true">
      <svg viewBox="0 12 40 66" focusable="false"><Note n={drag.n} d={drag.d} x={14} /></svg>
      <b>{drag.n < 0 ? '–' : t.notes[`n${drag.n}`]}</b>
    </div>
  );
}
