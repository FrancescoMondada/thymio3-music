import React, { useEffect, useRef, useState } from 'react';
import { Note } from './Staff.jsx';
import { PlayIcon, StopIcon, HandIcon, SoundIcon, ToStartIcon, UndoIcon, BackspaceIcon, TrashIcon } from '../icons.jsx';
import { NOTES, REST, BEATS, SCORE_MAX, PRINT_CSS, ON_COLOUR } from '../spec.js';
import { fmt, beatsText } from '../i18n.js';

// A little picture of a note of a length, for the buttons that choose it
const LengthIcon = ({ d }) => (
  <svg className="length-icon" viewBox="0 12 40 66" aria-hidden="true" focusable="false"><Note n={2} d={d} x={14} /></svg>
);

// "Keep your finger down": erasing everything must not happen by accident (as in thymio3-cards). The button fills while the finger
// stays; letting go early does nothing but say how it works.
function HoldButton({ onHold, onShort, disabled, className, label, children, ms = 900 }) {
  const [holding, setHolding] = useState(false);
  const [wobble, setWobble] = useState(false);
  const timer = useRef(0);
  const down = useRef(false);
  const wobbling = useRef(0);
  useEffect(() => () => { clearTimeout(timer.current); clearTimeout(wobbling.current); }, []);
  const drop = () => { clearTimeout(timer.current); down.current = false; setHolding(false); };
  const begin = (e) => {
    if (e.button > 0) return;
    drop();
    down.current = true;
    setHolding(true);
    timer.current = setTimeout(() => { drop(); onHold(); }, ms);
  };
  const end = () => {
    if (!down.current) return;
    drop();
    onShort();
    setWobble(true);
    clearTimeout(wobbling.current);
    wobbling.current = setTimeout(() => setWobble(false), 500);
  };
  return (
    <button
      type="button" className={`${className} hold${holding ? ' holding' : ''}${wobble ? ' wobble' : ''}`} disabled={disabled} aria-label={label} title={label}
      onPointerDown={begin} onPointerUp={end} onPointerLeave={drop} onPointerCancel={drop} onContextMenu={(e) => e.preventDefault()}
      // (a keyboard, or a reader of the screen, cannot hold: its press does it)
      onClick={(e) => { if (e.detail === 0) onHold(); }}
    >
      <i className="fill" style={{ animationDuration: `${ms}ms` }} aria-hidden="true" />
      {children}
    </button>
  );
}

// What the children touch, at the bottom of the window: on top the big buttons (listen, let the robot play; undo, erase one, erase all),
// under them the notes laid out like the bars of a xylophone (the lowest is the longest), each in the colour that plays it, and the length
// of the note. When a note of the score is chosen (`chosen`: its note, -1 a rest, null none), the bars change it. A bar can also be
// carried to its place in the score (`onGrab`), and a note of the score carried to the eraser (`eraserRef`, lit when `erasing`).
export default function Dock({
  t, count, chosen, beats, busy, online, sending, virtual, listening, canUndo, onAdd, onBeats, onListen, onDrive, onHand, onStop, onHome,
  onUndo, onErase, onClear, onClearHint, onGrab, eraserRef, erasing,
}) {
  const changing = chosen !== null;
  const full = count >= SCORE_MAX && !changing;
  const nothing = virtual && !count;            // the virtual robot has only the colours of the score to read; a real one any strip
  return (
    <div className="dock">
      <div className="actions">
        {busy ? (
          <button type="button" className="act stop" onClick={onStop} disabled={!online}><StopIcon size={26} /><span>{t.robot.stop}</span></button>
        ) : (
          <>
            <button type="button" className={listening ? 'act listen on' : 'act listen'} onClick={onListen} disabled={!count}>
              {listening ? <StopIcon size={26} /> : <SoundIcon size={26} />}<span>{listening ? t.score.stopListen : t.score.listen}</span>
            </button>
            <button type="button" className="act drive" onClick={onDrive} disabled={!online || sending || nothing}><PlayIcon size={26} /><span>{t.robot.drive}</span></button>
            <button type="button" className="act hand" onClick={onHand} disabled={!online || sending || nothing}><HandIcon size={26} /><span>{t.robot.hand}</span></button>
          </>
        )}
        {virtual && <button type="button" className="act home" onClick={onHome} disabled={!count} aria-label={t.floor.home} title={t.floor.home}><ToStartIcon size={30} /><span>{t.floor.toStart}</span></button>}
      </div>
      <div className="edits">
        <button type="button" className="act edit undo" onClick={onUndo} disabled={!canUndo}><UndoIcon size={26} /><span>{t.score.undo}</span></button>
        <button type="button" ref={eraserRef} className={erasing ? 'act edit erase ready' : 'act edit erase'} onClick={onErase} disabled={!count}><BackspaceIcon size={26} /><span>{t.score.erase}</span></button>
        <HoldButton className="act edit clear" onHold={onClear} onShort={onClearHint} disabled={!count} label={`${t.score.clear} — ${t.score.clearHint}`}><TrashIcon size={26} /><span>{t.score.clear}</span></HoldButton>
      </div>

      <div className="xylophone" role="group" aria-label={changing ? t.score.change : t.score.add}>
        {NOTES.map((note) => (
          <button
            key={note.n} type="button" className={chosen === note.n ? 'bar is-chosen' : 'bar'} style={{ '--c': PRINT_CSS[note.colour], '--on': ON_COLOUR[note.colour], '--size': `${100 - note.n * 6}%` }}
            onClick={() => onAdd(note.n)} onPointerDown={(e) => onGrab(e, { kind: 'new', n: note.n, d: beats })} onContextMenu={(e) => e.preventDefault()} disabled={full} aria-label={fmt(changing ? t.score.changeNote : t.score.addNote, { note: t.notes[`n${note.n}`], colour: t.colours[note.colour] })} data-note={note.n}
          >
            <b>{t.notes[`n${note.n}`]}</b><span>{t.colours[note.colour]}</span>
          </button>
        ))}
        <button type="button" className={chosen === REST ? 'bar rest is-chosen' : 'bar rest'} style={{ '--c': PRINT_CSS.w, '--on': ON_COLOUR.w }} onClick={() => onAdd(REST)} onPointerDown={(e) => onGrab(e, { kind: 'new', n: REST, d: beats })} onContextMenu={(e) => e.preventDefault()} disabled={full} aria-label={changing ? t.score.changeRest : t.score.addRest} data-note={REST}>
          <b>{t.notes.rest}</b><span>{t.colours.w}</span>
        </button>
      </div>
      <div className="durations" role="group" aria-label={t.score.length}>
        {BEATS.map((d) => (
          <button key={d} type="button" className="duration" aria-pressed={beats === d} onClick={() => onBeats(d)} aria-label={`${t.score[`d${d}`]}, ${beatsText(t, d)}`} title={`${t.score[`d${d}`]}, ${beatsText(t, d)}`} data-beats={d}>
            <LengthIcon d={d} />
            <small>{t.score[`d${d}`]}</small>
            <span className="pips" aria-hidden="true">{Array.from({ length: d }, (_, i) => <i key={i} />)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
