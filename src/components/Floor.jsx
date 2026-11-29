import React, { useEffect, useRef, useState } from 'react';
import RobotBody from './RobotBody.jsx';
import { MinusIcon, PlusIcon, CloseIcon, CheckIcon, ResetIcon, TargetIcon } from '../icons.jsx';
import { PRINT_CSS, ON_COLOUR, LED_CSS, MENU_LIGHTS, COLOUR_CODES, LEAD_MM, TAIL_MM, STOP_BAR_MM, GROUND_AHEAD_MM, UNIT_STEP, noteOfColour } from '../spec.js';
import { stripLength, startX } from '../score.js';
import { cm } from '../util.js';
import { fmt } from '../i18n.js';

const HEIGHT = 150;              // mm seen across the strip
const MID = HEIGHT / 2;
const STRIP = 62;                // the width of the printed strip, mm
const SEEN_MIN = 300;
const SEEN_MAX = 520;
const SENSOR_IN_BODY = -23;      // where the colour sensor is in the drawing of the robot (front up)

// The four body lights as the robot shows them, in the order front left, front right, back left, back right
const LIGHTS = [[-34, -24], [34, -24], [-31, 46], [31, 46]];

// The floor of the virtual robot: the strip of colours seen from above, the robot on it, going to the right. The robot can be dragged
// along the strip; a stripe can be touched to change it.
export default function Floor({ t, lang, stripes, changed, x, state, shown, seen, onPlace, onColour, onResize, onRemove, onAdd, onFromScore }) {
  const svg = useRef(null);
  const [drag, setDrag] = useState(null);            // while the robot is dragged: { view, offset }
  const [chosen, setChosen] = useState(-1);
  const length = stripLength(stripes);
  const lo = -LEAD_MM;
  const hi = length + TAIL_MM + STOP_BAR_MM;
  const seenMm = Math.max(SEEN_MIN, Math.min(SEEN_MAX, hi - lo + 90));
  // the view follows the robot, and stays still while it is dragged
  const follow = Math.max(lo - 70, Math.min(x - seenMm * 0.4, hi + 30 - seenMm));
  const view = drag ? drag.view : Math.max(lo - 70, follow);
  useEffect(() => { if (chosen >= stripes.length) setChosen(-1); }, [chosen, stripes.length]);

  const at = (e) => {
    const m = svg.current?.getScreenCTM();
    return m ? (e.clientX - m.e) / m.a : 0;
  };
  const grab = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({ view, offset: x - at(e) });
  };
  const move = (e) => { if (drag) onPlace(at(e) + drag.offset); };
  const drop = () => setDrag(null);
  const key = (e) => {
    const d = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    onPlace(x + d);
  };

  let from = 0;
  const bars = stripes.map((s) => { const b = { ...s, x: from }; from += s.mm; return b; });
  const lights = state === 'idle' ? MENU_LIGHTS : LIGHTS.map(() => (LED_CSS[shown] || null));
  const picked = stripes[chosen];

  return (
    <div className="floor">
      <svg ref={svg} className="floor-svg" viewBox={`${view} 0 ${seenMm} ${HEIGHT}`} preserveAspectRatio="xMidYMid meet" role="group" aria-label={t.floor.title}>
        <rect className="table" x={view - 400} y="0" width={seenMm + 800} height={HEIGHT} />
        <rect className="paper" x={lo - 20} y={MID - STRIP / 2} width={hi - lo + 40} height={STRIP} rx="2" />
        <rect x={length + TAIL_MM} y={MID - STRIP / 2} width={STOP_BAR_MM} height={STRIP} fill={PRINT_CSS.k} />
        {bars.map((b, i) => {
          const n = noteOfColour(b.c);
          return (
            <g
              key={i} className={i === chosen ? 'stripe chosen' : 'stripe'} role="button" tabIndex={0} data-colour={b.c} data-mm={b.mm}
              aria-label={fmt(t.floor.stripe, { i: i + 1, colour: t.colours[b.c], cm: cm(b.mm, lang) })} aria-pressed={i === chosen}
              onClick={() => setChosen((v) => (v === i ? -1 : i))}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setChosen((v) => (v === i ? -1 : i)); } }}
            >
              <rect x={b.x} y={MID - STRIP / 2} width={b.mm} height={STRIP} fill={PRINT_CSS[b.c]} />
              {n >= 0 && b.mm >= 18 && <text x={b.x + b.mm / 2} y={MID + STRIP / 2 - 5} textAnchor="middle" fill={ON_COLOUR[b.c]}>{t.notes[`n${n}`]}</text>}
            </g>
          );
        })}
        {chosen >= 0 && bars[chosen] && <rect className="stripe-frame" x={bars[chosen].x} y={MID - STRIP / 2 - 3} width={bars[chosen].mm} height={STRIP + 6} rx="3" />}
        <path className="start-mark" d={`M${startX()} ${MID + STRIP / 2 + 4} l-5 10 h10 z`} />
        <g
          className={drag ? 'robot dragging' : 'robot'} transform={`translate(${x + SENSOR_IN_BODY} ${MID}) rotate(90)`} role="slider" tabIndex={0}
          aria-label={t.floor.robot} aria-valuemin={lo} aria-valuemax={hi} aria-valuenow={Math.round(x)}
          onPointerDown={grab} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onKeyDown={key}
        >
          <RobotBody />
          {lights.map((c, i) => c && <circle key={i} className="led" cx={LIGHTS[i][0]} cy={LIGHTS[i][1]} r="8.5" fill={c} />)}
        </g>
        {/* what the sensors under the robot look at, drawn over it: the colour sensor (filled with what it sees) and the two ground sensors */}
        <g className="sensors" aria-hidden="true">
          <circle className="eye" cx={x} cy={MID} r="7.5" fill={PRINT_CSS[seen] || '#9a978d'} />
          {[-10, 10].map((dy) => <circle key={dy} className="ground-eye" cx={x + GROUND_AHEAD_MM} cy={MID + dy} r="3" />)}
        </g>
      </svg>

      {picked ? (
        <div className="stripe-tools" role="group" aria-label={fmt(t.floor.colour, { i: chosen + 1 })}>
          <div className="swatches">
            {COLOUR_CODES.map((c) => <button key={c} type="button" className="swatch" style={{ background: PRINT_CSS[c] }} aria-label={t.colours[c]} title={t.colours[c]} aria-pressed={picked.c === c} onClick={() => onColour(chosen, c)} data-colour={c} />)}
          </div>
          <div className="stepper">
            <button type="button" className="icon-btn bordered" onClick={() => onResize(chosen, -UNIT_STEP)} aria-label={t.floor.shorter} title={t.floor.shorter}><MinusIcon size={16} /></button>
            <output className="value">{fmt(t.strip.cm, { cm: cm(picked.mm, lang) })}</output>
            <button type="button" className="icon-btn bordered" onClick={() => onResize(chosen, UNIT_STEP)} aria-label={t.floor.longer} title={t.floor.longer}><PlusIcon size={16} /></button>
          </div>
          <button type="button" className="icon-btn bordered" onClick={() => { onRemove(chosen); setChosen(-1); }} aria-label={t.floor.remove} title={t.floor.remove}><CloseIcon size={18} /></button>
          <button type="button" className="btn small" onClick={() => setChosen(-1)}><CheckIcon size={15} />{t.floor.done}</button>
        </div>
      ) : (
        <div className="btn-row tight">
          <button type="button" className="btn small" onClick={() => onPlace(startX())}><TargetIcon size={15} />{t.floor.home}</button>
          <button type="button" className="btn small" onClick={() => { onAdd('r'); setChosen(stripes.length); }}><PlusIcon size={15} />{t.floor.add}</button>
          {changed && <button type="button" className="btn small" onClick={onFromScore}><ResetIcon size={15} />{t.floor.fromScore}</button>}
        </div>
      )}
      <p className="muted small">{changed ? t.floor.changed : t.floor.hint}</p>
    </div>
  );
}
