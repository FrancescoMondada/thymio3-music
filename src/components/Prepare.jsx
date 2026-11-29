import React from 'react';
import { MinusIcon, PlusIcon } from '../icons.jsx';
import { PRINT_CSS, UNIT_MIN, UNIT_MAX, UNIT_STEP, TAIL_MM, STOP_BAR_MM } from '../spec.js';
import { shoppingList, stripLength } from '../score.js';
import { cm } from '../util.js';
import { fmt } from '../i18n.js';

// What to get ready before laying the strip of the score on the floor: the length of a beat, how many stripes of each colour and length
// there are to cut, and whether their lengths are written under the score.
export default function Prepare({ t, lang, stripes, unit, lengths, onUnit, onLengths }) {
  return (
    <div className="prepare">
      <div className="row">
        <span className="row-label" id="unit-label">{t.strip.unit}</span>
        <div className="stepper" role="group" aria-labelledby="unit-label">
          <button type="button" className="icon-btn bordered" onClick={() => onUnit(unit - UNIT_STEP)} disabled={unit <= UNIT_MIN} aria-label={t.strip.shorter} title={t.strip.shorter}><MinusIcon size={16} /></button>
          <output className="value">{fmt(t.strip.cm, { cm: cm(unit, lang) })}</output>
          <button type="button" className="icon-btn bordered" onClick={() => onUnit(unit + UNIT_STEP)} disabled={unit >= UNIT_MAX} aria-label={t.strip.longer} title={t.strip.longer}><PlusIcon size={16} /></button>
        </div>
      </div>
      <div className="row">
        <span className="row-label" id="lengths-label">{t.strip.lengths}</span>
        <div className="seg" role="group" aria-labelledby="lengths-label">
          <button type="button" className={lengths ? 'on' : ''} aria-pressed={lengths} onClick={() => onLengths(true)}>{t.qr.yes}</button>
          <button type="button" className={!lengths ? 'on' : ''} aria-pressed={!lengths} onClick={() => onLengths(false)}>{t.qr.no}</button>
        </div>
      </div>

      {stripes.length === 0 ? <p className="muted empty">{t.strip.empty}</p> : (
        <>
          <ul className="cut">
            {shoppingList([...stripes, { c: 'w', mm: TAIL_MM }, { c: 'k', mm: STOP_BAR_MM }]).map((x) => (
              <li key={`${x.c}${x.mm}`}><i style={{ background: PRINT_CSS[x.c] }} />{fmt(t.strip.item, { n: x.count, colour: t.colours[x.c], cm: cm(x.mm, lang) })}</li>
            ))}
          </ul>
          <p className="total">{fmt(t.strip.total, { cm: cm(stripLength(stripes) + TAIL_MM + STOP_BAR_MM, lang) })}</p>
        </>
      )}
      <p className="muted small">{t.strip.hint}</p>
      <p className="muted small">{t.strip.leds}</p>
      <p className="muted small">{t.strip.paper}</p>
    </div>
  );
}
