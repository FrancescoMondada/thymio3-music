import React from 'react';
import { CopyIcon } from '../icons.jsx';
import { fmt, beatsText } from '../i18n.js';

// The sentence that says how what was read compares with the wanted score
export function verdict(t, result, read) {
  const { status, at, target } = result;
  const name = (e) => (e.n < 0 ? t.notes.rest : t.notes[`n${e.n}`]);
  switch (status) {
    case 'waiting': return t.reading.waiting;
    case 'none': return read.length ? t.reading.free : t.reading.empty;
    case 'sofar': return fmt(t.reading.sofar, { n: read.length, total: target.length });
    case 'done': return t.reading.done;
    case 'wrong': return fmt(t.reading.wrong, { i: at + 1, read: name(read[at]), expected: name(target[at]) });
    case 'extra': return fmt(t.reading.extra, { i: at + 1 });
    case 'rhythm': return fmt(t.reading.rhythm, { i: at + 1, read: beatsText(t, read[at].d), expected: beatsText(t, target[at].d) });
    case 'short': return fmt(t.reading.short, { n: read.length, total: target.length });
    default: return '';
  }
}

// In words, how what the robot reads compares with the score (the signs are in the picture, under the stripes); what was read can become
// the score. Nothing appears here when the first note is read: the picture below must not move under the finger that drags the robot.
export default function Reading({ t, result, read, mode, active, onCopy }) {
  return (
    <div className="reading">
      <p className={`verdict ${result.status}`} role="status" aria-live="polite" data-status={result.status}>{verdict(t, result, read)}</p>
      {(read.length > 0 || (mode === 'hand' && active)) && <button type="button" className="btn small" onClick={onCopy} disabled={active || !read.length}><CopyIcon size={15} />{t.reading.copy}</button>}
      {mode === 'hand' && <p className="muted small">{t.reading.byHand}</p>}
    </div>
  );
}
