import React from 'react';
import { CopyIcon, WarnIcon } from '../icons.jsx';
import { fmt, beatsText } from '../i18n.js';

// The sentence that says how what was read compares with the wanted score
export function verdict(t, result, read) {
  const { status, at, target } = result;
  const name = (e) => (e.n < 0 ? t.notes.rest : t.notes[`n${e.n}`]);
  switch (status) {
    case 'waiting': return t.reading.waiting;
    case 'none': return read.length ? t.reading.free : '';
    case 'sofar': return fmt(t.reading.sofar, { n: read.length, total: target.length });
    case 'done': return t.reading.done;
    case 'wrong': return fmt(t.reading.wrong, { i: at + 1, read: name(read[at]), expected: name(target[at]) });
    case 'extra': return fmt(t.reading.extra, { i: at + 1 });
    case 'rhythm': return fmt(t.reading.rhythm, { i: at + 1, read: beatsText(t, read[at].d), expected: beatsText(t, target[at].d) });
    case 'short': return fmt(t.reading.short, { n: read.length, total: target.length });
    default: return '';
  }
}

// What there is to say now, if anything: [the sentence, its kind]. What the reading shows comes first, then what the robot is doing.
export function saying(t, { online, sending, state, edge, live, result, read, taken }) {
  // (the notes just written down can be changed whatever the robot does)
  if (taken && state === 'idle') return [t.reading.taken, 'taken'];
  if (!online) return [t.robot.state.offline, 'quiet'];
  if (sending) return [t.robot.state.sending, 'quiet'];
  const said = verdict(t, result, read);
  if (said && result.status !== 'waiting' && (state === 'idle' || !(edge && result.status === 'sofar'))) return [said, result.status];
  if (state === 'drive') return [edge ? t.robot.state.edge : t.robot.state.drive, edge ? 'edge' : 'busy'];
  if (state === 'hand') return [t.robot.state.hand, 'busy'];
  return live ? [t.real.floor, 'quiet'] : ['', 'quiet'];
}

// Laid on the bottom of the score: what the robot and the reading have to say. While a note is chosen it keeps quiet, to leave the
// note and its pastilles in sight; a `hint` (how a button works) is said whatever goes on.
export default function Bubble({ t, chosen, check, onSpeed, onCopy, hint, ...now }) {
  const { state, read, mode, active, result } = now;
  const quiet = chosen && state === 'idle';
  const [text, kind] = hint ? [hint, 'hint'] : saying(t, now);
  const silent = !text || (quiet && !hint);
  const copy = !hint && read.length > 0 && !active && result.status !== 'done';
  return (
    <div className="over">
      {check.tooFast && !quiet && !hint && <button type="button" className="bubble warn-bubble" onClick={onSpeed}><WarnIcon size={18} /><span>{fmt(t.robot.tooFast, { n: check.safe })}</span></button>}
      {/* (always in the page, so that a reader of the screen hears what appears in it) */}
      <div className={`bubble message ${kind}${silent ? ' silent' : ''}`}>
        <p role="status" aria-live="polite" data-status={result.status}>{text}</p>
        {!hint && mode === 'hand' && read.length > 0 && <small>{t.reading.byHand}</small>}
        {copy && <button type="button" className="btn small" onClick={onCopy}><CopyIcon size={15} />{t.reading.copy}</button>}
      </div>
    </div>
  );
}
