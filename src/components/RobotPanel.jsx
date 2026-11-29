import React from 'react';
import { INSTRUMENTS, MIN_SPEED, MAX_SPEED, SPEED_STEP, PRINT_CSS, legoOfInstrument } from '../spec.js';
import { fmt } from '../i18n.js';

export const SIM_SPEEDS = [1, 2, 4];

// The robot's settings: the instrument and the speed (its arrows change them too), what its colour sensor sees, and for the virtual
// robot how fast the simulation goes and whether the page plays its sounds.
export default function RobotPanel({ t, snap, online, live, tempo, check, simSpeed, onSimSpeed, sound, onSound, onInstrument, onSpeed }) {
  const lit = legoOfInstrument(snap.instrument);
  return (
    <div className="robot-settings">
      <div className="setting">
        <span className="extra-label" id="instrument-label">{t.robot.instrument}</span>
        <div className="chips" role="group" aria-labelledby="instrument-label">
          {INSTRUMENTS.map((i) => <button key={i.id} type="button" className="chip-btn" aria-pressed={snap.instrument === i.id} disabled={!online} onClick={() => onInstrument(i.id)} data-instrument={i.id}>{t.instruments[i.key]}</button>)}
        </div>
        <div className="lego-row on" title={t.robot.lego} aria-label={t.robot.lego} role="img">
          <span className="lego-pips">{Array.from({ length: 8 }, (_, i) => <i key={i} className={i === lit ? 'lit' : ''} />)}</span>
        </div>
      </div>
      <div className="setting">
        <span className="extra-label" id="speed-label">{t.robot.speed}</span>
        <div className="speed-row">
          <div className="stepper animals" role="group" aria-labelledby="speed-label">
            <button type="button" className="icon-btn bordered" onClick={() => onSpeed(snap.speed - SPEED_STEP)} disabled={!online || snap.speed <= MIN_SPEED} aria-label={t.robot.slower} title={t.robot.slower}><span aria-hidden="true">🐢</span></button>
            <output className="value">{snap.speed}</output>
            <button type="button" className="icon-btn bordered" onClick={() => onSpeed(snap.speed + SPEED_STEP)} disabled={!online || snap.speed >= MAX_SPEED} aria-label={t.robot.faster} title={t.robot.faster}><span aria-hidden="true">🐇</span></button>
          </div>
          <span className="muted small">{fmt(t.robot.tempo, { n: tempo })}</span>
        </div>
        {check.tooFast && <p className="warn small" role="alert">{fmt(t.robot.tooFast, { n: check.safe })}</p>}
      </div>
      {!live && (
        <>
          <div className="row">
            <span className="row-label" id="sim-label">{t.robot.simSpeed}</span>
            <div className="seg" role="group" aria-labelledby="sim-label">
              {SIM_SPEEDS.map((v) => <button key={v} type="button" className={simSpeed === v ? 'on' : ''} aria-pressed={simSpeed === v} onClick={() => onSimSpeed(v)}>×{v}</button>)}
            </div>
          </div>
          <div className="row">
            <span className="row-label" id="sound-label">{t.diag.sound}</span>
            <div className="seg" role="group" aria-labelledby="sound-label">
              <button type="button" className={sound ? 'on' : ''} aria-pressed={sound} onClick={() => onSound(true)}>{t.qr.yes}</button>
              <button type="button" className={!sound ? 'on' : ''} aria-pressed={!sound} onClick={() => onSound(false)}>{t.qr.no}</button>
            </div>
          </div>
        </>
      )}
      <p className="chip"><i className={snap.seen === '?' ? 'swatch-dot none' : 'swatch-dot'} style={snap.seen === '?' ? undefined : { background: PRINT_CSS[snap.seen] }} />{t.robot.seen} : {t.colours[snap.seen]}</p>
      <p className="muted small">{live ? t.real.floor : t.floor.hint}</p>
      <p className="muted small">{t.robot.buttons}</p>
    </div>
  );
}
