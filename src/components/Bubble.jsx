import React from 'react';
import { ArrowUpIcon, ArrowDownIcon, ChevronIcon, CheckIcon, TrashIcon, PlusIcon, CopyIcon, WarnIcon } from '../icons.jsx';
import { NOTES, SCORE_MAX } from '../spec.js';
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

// Laid on the bottom of the score: what the robot and the reading have to say, or, when a note is chosen, what can be done with it.
export default function Bubble({ t, score, selected, check, onSpeed, onShift, onMove, onRemove, onInsert, onDone, onCopy, ...now }) {
  const { state, read, mode, active, result } = now;
  const chosen = state === 'idle' ? score[selected] : null;
  const [text, kind] = saying(t, now);
  const copy = read.length > 0 && !active && result.status !== 'done';
  return (
    <div className="over">
      {check.tooFast && !chosen && <button type="button" className="bubble warn-bubble" onClick={onSpeed}><WarnIcon size={18} /><span>{fmt(t.robot.tooFast, { n: check.safe })}</span></button>}
      {chosen && (
        <div className="bubble note-tools" role="group" aria-label={fmt(t.score.chosen, { i: selected + 1 })}>
          <p>{t.score.changeHint}</p>
          <div>
            <button type="button" className="tool-round back" onClick={() => onMove(-1)} disabled={selected === 0} aria-label={t.score.earlier} title={t.score.earlier}><ChevronIcon size={26} /></button>
            <button type="button" className="tool-round" onClick={() => onShift(-1)} disabled={chosen.n <= 0} aria-label={t.score.lower} title={t.score.lower}><ArrowDownIcon size={26} /></button>
            <button type="button" className="tool-round" onClick={() => onShift(1)} disabled={chosen.n < 0 || chosen.n === NOTES.length - 1} aria-label={t.score.higher} title={t.score.higher}><ArrowUpIcon size={26} /></button>
            <button type="button" className="tool-round" onClick={() => onMove(1)} disabled={selected === score.length - 1} aria-label={t.score.later} title={t.score.later}><ChevronIcon size={26} /></button>
            <button type="button" className="tool-round insert" onClick={onInsert} disabled={score.length >= SCORE_MAX} aria-label={t.score.insert} title={t.score.insert}><PlusIcon size={26} /></button>
            <button type="button" className="tool-round remove" onClick={onRemove} aria-label={t.score.remove} title={t.score.remove}><TrashIcon size={24} /></button>
            <button type="button" className="tool-round ok" onClick={onDone} aria-label={t.score.done} title={t.score.done}><CheckIcon size={26} /></button>
          </div>
        </div>
      )}
      {/* (always in the page, so that a reader of the screen hears what appears in it) */}
      <div className={`bubble message ${kind}${!text || chosen ? ' silent' : ''}`}>
        <p role="status" aria-live="polite" data-status={result.status}>{text}</p>
        {mode === 'hand' && read.length > 0 && <small>{t.reading.byHand}</small>}
        {copy && <button type="button" className="btn small" onClick={onCopy}><CopyIcon size={15} />{t.reading.copy}</button>}
      </div>
    </div>
  );
}
