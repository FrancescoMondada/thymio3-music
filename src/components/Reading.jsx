import React from 'react';
import Staff from './Staff.jsx';
import { CopyIcon } from '../icons.jsx';
import { compare } from '../score.js';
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

// What the robot reads, written on a staff as it comes, compared with the score; it can become the score.
export default function Reading({ t, score, read, mode, active, onCopy }) {
  const result = compare(score, read, { mode, active });
  const marks = result.target.length ? result.marks : null;
  return (
    <div className="reading">
      <div className="reading-head">
        <h3>{t.reading.title}</h3>
        <button type="button" className="btn small" onClick={onCopy} disabled={!read.length || active}><CopyIcon size={15} />{t.reading.copy}</button>
      </div>
      {read.length > 0 && <Staff t={t} events={read} label={t.reading.title} marks={marks} current={active ? read.length - 1 : -1} ghost />}
      <p className={`verdict ${result.status}`} role="status" aria-live="polite" data-status={result.status}>{verdict(t, result, read)}</p>
      {mode === 'hand' && read.length > 0 && <p className="muted small">{t.reading.byHand}</p>}
    </div>
  );
}
