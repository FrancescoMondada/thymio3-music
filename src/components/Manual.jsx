import React, { useEffect } from 'react';
import { CloseIcon } from '../icons.jsx';
import { ModeArt, ColoursArt, PlayArt, InstrumentArt } from './ManualArt.jsx';
import { NOTES } from '../spec.js';

// The manual of the robot on its own (no tablet), for the pupils, like those of the cards and drawing applications: the musician mode of
// the firmware. How to choose the mode, which colour plays which note, how it rolls, how to change the instrument. Over the whole
// application, ONE page that fits the screen (no scrolling) and can be shown to a class: four drawings, almost no words. Opened from the
// settings; Esc or the cross puts it away.
function Card({ title, art }) {
  return (
    <section className="m-card">
      <h3>{title}</h3>
      <div className="m-art">{art}</div>
    </section>
  );
}

export default function Manual({ t, onClose }) {
  const m = t.manual;
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const notes = NOTES.map((n) => t.notes[`n${n.n}`]);
  return (
    <div className="manual-back" role="dialog" aria-modal="true" aria-label={m.title}>
      <div className="manual">
        <header>
          <h2>{m.title}</h2>
          <button type="button" className="manual-close" onClick={onClose} aria-label={m.close}><CloseIcon /></button>
        </header>
        <div className="manual-grid">
          <Card title={m.mode.title} art={<ModeArt labels={m.mode} />} />
          <Card title={m.colours.title} art={<ColoursArt labels={m.colours} notes={notes} colours={t.colours} />} />
          <Card title={m.play.title} art={<PlayArt labels={m.play} />} />
          <Card title={m.instrument.title} art={<InstrumentArt labels={m.instrument} names={t.instruments} />} />
        </div>
      </div>
    </div>
  );
}
