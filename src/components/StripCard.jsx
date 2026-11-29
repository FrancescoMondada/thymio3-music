import React from 'react';
import { MinusIcon, PlusIcon } from '../icons.jsx';
import { PRINT_CSS, ON_COLOUR, UNIT_MIN, UNIT_MAX, UNIT_STEP, TAIL_MM, STOP_BAR_MM, noteOfColour } from '../spec.js';
import { stripesFromScore, shoppingList, stripLength } from '../score.js';
import { cm } from '../util.js';
import { fmt } from '../i18n.js';

const PX_PER_MM = 1.35;          // how wide a stripe is drawn: a beat of 4 cm is a block of 54 px

function Block({ t, lang, c, mm, i, sep, now }) {
  const n = noteOfColour(c);
  return (
    <li
      className={`block${sep ? ' sep' : ''}${now ? ' now' : ''}`} data-colour={c} data-mm={mm}
      style={{ '--c': PRINT_CSS[c], '--on': ON_COLOUR[c], width: Math.max(sep ? 40 : 58, mm * PX_PER_MM) }}
    >
      {i != null && <i>{i}</i>}
      {n >= 0 && <b>{t.notes[`n${n}`]}</b>}
      {!sep && <span>{t.colours[c]}</span>}
      <small>{fmt(t.strip.cm, { cm: cm(mm, lang) })}</small>
    </li>
  );
}

// What to lay on the floor for the robot to play the score: the colours in order with their lengths, the end, and what to cut.
export default function StripCard({ t, lang, score, unit, current, onUnit }) {
  const stripes = stripesFromScore(score, unit);
  let place = 0;
  return (
    <section className="card strip-card" aria-label={t.strip.title}>
      <header className="card-head">
        <div>
          <h2>{t.strip.title}</h2>
          <p className="muted small">{t.strip.hint}</p>
        </div>
        <div className="extra-group">
          <span className="extra-label" id="unit-label">{t.strip.unit}</span>
          <div className="stepper" role="group" aria-labelledby="unit-label">
            <button type="button" className="icon-btn bordered" onClick={() => onUnit(unit - UNIT_STEP)} disabled={unit <= UNIT_MIN} aria-label={t.strip.shorter} title={t.strip.shorter}><MinusIcon size={16} /></button>
            <output className="value">{fmt(t.strip.cm, { cm: cm(unit, lang) })}</output>
            <button type="button" className="icon-btn bordered" onClick={() => onUnit(unit + UNIT_STEP)} disabled={unit >= UNIT_MAX} aria-label={t.strip.longer} title={t.strip.longer}><PlusIcon size={16} /></button>
          </div>
        </div>
      </header>

      {stripes.length === 0 ? <p className="muted empty">{t.strip.empty}</p> : (
        <>
          <ol className="sequence">
            <li className="cap">{t.strip.start} →</li>
            {stripes.map((s, i) => {
              if (!s.sep) place += 1;
              return <Block key={i} t={t} lang={lang} c={s.c} mm={s.mm} sep={s.sep} i={s.sep ? null : place} now={s.from >= 0 && s.from === current} />;
            })}
            <li className="cap">{t.strip.end} →</li>
            <Block t={t} lang={lang} c="w" mm={TAIL_MM} />
            <Block t={t} lang={lang} c="k" mm={STOP_BAR_MM} />
          </ol>
          <p className="muted small">{fmt(t.strip.total, { cm: cm(stripLength(stripes) + TAIL_MM + STOP_BAR_MM, lang) })}</p>
          <h3>{t.strip.cut}</h3>
          <ul className="cut">
            {shoppingList([...stripes, { c: 'w', mm: TAIL_MM }, { c: 'k', mm: STOP_BAR_MM }]).map((x) => (
              <li key={`${x.c}${x.mm}`}><i style={{ background: PRINT_CSS[x.c] }} />{fmt(t.strip.item, { n: x.count, colour: t.colours[x.c], cm: cm(x.mm, lang) })}</li>
            ))}
          </ul>
        </>
      )}
      <p className="muted small">{t.strip.leds}</p>
      <p className="muted small">{t.strip.paper}</p>
    </section>
  );
}
