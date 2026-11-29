import React from 'react';
import { Note } from './Staff.jsx';
import { PlayIcon, StopIcon, UndoIcon, TrashIcon, ArrowUpIcon, ArrowDownIcon, ChevronIcon, CheckIcon, CloseIcon } from '../icons.jsx';
import { NOTES, REST, BEATS, SCORE_MAX, PRINT_CSS, ON_COLOUR } from '../spec.js';
import { EXAMPLES } from '../score.js';
import { fmt, beatsText } from '../i18n.js';

// A little picture of a note of a length, for the buttons that choose it
const LengthIcon = ({ d }) => (
  <svg className="length-icon" viewBox="0 12 40 66" width="22" height="36" aria-hidden="true" focusable="false"><Note n={2} d={d} x={14} /></svg>
);

// The one big card: the buttons that make the robot read (`bar`), the picture of the score and its colours (`children`) with what goes
// under it (`under`), and then what writes the score: the six coloured notes that are added to it, their length, and what can be done
// with the one that is chosen.
export default function ScoreCard({ t, score, selected, beats, canUndo, listening, bar, under, children, onAdd, onSelect, onBeats, onShift, onMove, onRemove, onUndo, onClear, onListen, onExample }) {
  const chosen = score[selected];
  const full = score.length >= SCORE_MAX;
  return (
    <section className="card score-card" aria-label={t.score.title}>
      <header className="card-head">
        <div>
          <h2>{t.score.title}</h2>
          <p className="muted small">{t.score.hint}</p>
        </div>
        <div className="toolbar">
          <button type="button" className={listening ? 'btn small on' : 'btn small'} onClick={onListen} disabled={!score.length}>
            {listening ? <StopIcon size={15} /> : <PlayIcon size={15} />}{listening ? t.score.stopListen : t.score.listen}
          </button>
          <button type="button" className="icon-btn bordered" onClick={onUndo} disabled={!canUndo} aria-label={t.score.undo} title={t.score.undo}><UndoIcon size={18} /></button>
          <button type="button" className="icon-btn bordered" onClick={onClear} disabled={!score.length} aria-label={t.score.clear} title={t.score.clear}><TrashIcon size={18} /></button>
          <select className="examples" value="" aria-label={t.score.examples} onChange={(e) => { if (e.target.value) onExample(e.target.value); e.target.blur(); }}>
            <option value="">{t.score.examples}</option>
            {EXAMPLES.map((x) => <option key={x.id} value={x.id}>{t.examples[x.id]}</option>)}
          </select>
        </div>
      </header>

      {bar}
      {children}
      {under}

      {/* (on a large screen it stays at the bottom of the window while a long score is scrolled) */}
      <div className="editor">
        <div className="palette" role="group" aria-label={t.score.add}>
          {NOTES.map((note) => (
            <button
              key={note.n} type="button" className="note-btn" style={{ '--c': PRINT_CSS[note.colour], '--on': ON_COLOUR[note.colour] }}
              onClick={() => onAdd(note.n)} disabled={full} aria-label={fmt(t.score.addNote, { note: t.notes[`n${note.n}`], colour: t.colours[note.colour] })} data-note={note.n}
            >
              <b>{t.notes[`n${note.n}`]}</b><span>{t.colours[note.colour]}</span>
            </button>
          ))}
          <button type="button" className="note-btn rest" style={{ '--c': PRINT_CSS.w, '--on': ON_COLOUR.w }} onClick={() => onAdd(REST)} disabled={full} aria-label={t.score.addRest} data-note={REST}>
            <b>{t.notes.rest}</b><span>{t.colours.w}</span>
          </button>
        </div>
        {full && <p className="muted small">{fmt(t.score.full, { n: SCORE_MAX })}</p>}

        <div className="note-tools">
          <div className="extra-group">
            <span className="extra-label" id="length-label">{t.score.length}</span>
            <div className="seg lengths" role="group" aria-labelledby="length-label">
              {BEATS.map((d) => (
                <button key={d} type="button" className={beats === d ? 'on' : ''} aria-pressed={beats === d} onClick={() => onBeats(d)} aria-label={beatsText(t, d)} title={beatsText(t, d)} data-beats={d}>
                  <LengthIcon d={d} /><small>{d}</small>
                </button>
              ))}
            </div>
          </div>
          {chosen && (
            <div className="extra-group chosen" role="group" aria-label={fmt(t.score.chosen, { i: selected + 1 })}>
              <span className="extra-label">{fmt(t.score.chosen, { i: selected + 1 })}</span>
              <button type="button" className="icon-btn bordered back" onClick={() => onMove(-1)} disabled={selected === 0} aria-label={t.score.earlier} title={t.score.earlier}><ChevronIcon size={18} /></button>
              <button type="button" className="icon-btn bordered" onClick={() => onMove(1)} disabled={selected === score.length - 1} aria-label={t.score.later} title={t.score.later}><ChevronIcon size={18} /></button>
              <button type="button" className="icon-btn bordered" onClick={() => onShift(1)} disabled={chosen.n < 0 || chosen.n === NOTES.length - 1} aria-label={t.score.higher} title={t.score.higher}><ArrowUpIcon size={18} /></button>
              <button type="button" className="icon-btn bordered" onClick={() => onShift(-1)} disabled={chosen.n <= 0} aria-label={t.score.lower} title={t.score.lower}><ArrowDownIcon size={18} /></button>
              <button type="button" className="icon-btn bordered" onClick={onRemove} aria-label={t.score.remove} title={t.score.remove}><CloseIcon size={18} /></button>
              <button type="button" className="btn small" onClick={() => onSelect(selected)}><CheckIcon size={15} />{t.score.done}</button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
