import React from 'react';
import { PlayIcon, StopIcon, HandIcon, MinusIcon, PlusIcon, SoundIcon, MuteIcon, WarnIcon } from '../icons.jsx';
import { INSTRUMENTS, MIN_SPEED, MAX_SPEED, SPEED_STEP, PRINT_CSS, legoOfInstrument, noteOfColour } from '../spec.js';
import { fmt } from '../i18n.js';

export const SIM_SPEEDS = [1, 2, 4];

// The buttons that make the robot read, and what it says of itself.
export function ReadBar({ t, snap, online, live, sending, check, onDrive, onHand, onStop, simSpeed, onSimSpeed, sound, onSound }) {
  const busy = snap.state !== 'idle';
  const state = !online ? 'offline' : sending ? 'sending' : snap.state === 'drive' && snap.edge ? 'edge' : snap.state;
  const heard = noteOfColour(snap.shown);
  return (
    <div className="readbar">
      <div className="drawbar-main">
        {busy ? (
          <button type="button" className="btn big stop" onClick={onStop} disabled={!online}><StopIcon size={20} />{t.robot.stop}</button>
        ) : (
          <>
            <button type="button" className="btn big primary" onClick={onDrive} disabled={!online || sending}><PlayIcon size={20} />{t.robot.drive}</button>
            <button type="button" className="btn big" onClick={onHand} disabled={!online || sending}><HandIcon size={20} />{t.robot.hand}</button>
          </>
        )}
      </div>
      <div className="status-row">
        <b className={`state ${state}`} role="status">{t.robot.state[state]}</b>
        <span className="chip" title={t.robot.seen}><i className={snap.seen === '?' ? 'swatch-dot none' : 'swatch-dot'} style={snap.seen === '?' ? undefined : { background: PRINT_CSS[snap.seen] }} />{t.robot.seen} : {t.colours[snap.seen]}</span>
        {busy && <span className="chip heard">{t.robot.heard} : <b>{heard >= 0 ? t.notes[`n${heard}`] : '–'}</b></span>}
        <span className="status-tools">
          {!live && (
            <>
              <span className="seg" role="group" aria-label={t.robot.simSpeed} title={t.robot.simSpeed}>
                {SIM_SPEEDS.map((v) => <button key={v} type="button" className={simSpeed === v ? 'on' : ''} aria-pressed={simSpeed === v} onClick={() => onSimSpeed(v)}>×{v}</button>)}
              </span>
              <button type="button" className="icon-btn bordered" onClick={() => onSound(!sound)} aria-label={sound ? t.robot.mute : t.robot.unmute} title={sound ? t.robot.mute : t.robot.unmute} aria-pressed={!sound}>
                {sound ? <SoundIcon size={18} /> : <MuteIcon size={18} />}
              </button>
            </>
          )}
        </span>
      </div>
      {/* said here, next to the button that starts the reading: a robot too fast misses the short stripes */}
      {check.tooFast && <p className="warn small" role="alert"><WarnIcon size={15} /> {fmt(t.robot.tooFast, { n: check.safe })}</p>}
    </div>
  );
}

// The instrument and the speed: the arrows of the robot change them too.
export function RobotSettings({ t, snap, online, tempo, onInstrument, onSpeed }) {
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
          <div className="stepper" role="group" aria-labelledby="speed-label">
            <button type="button" className="icon-btn bordered" onClick={() => onSpeed(snap.speed - SPEED_STEP)} disabled={!online || snap.speed <= MIN_SPEED} aria-label={t.robot.slower} title={t.robot.slower}><MinusIcon size={16} /></button>
            <output className="value">{snap.speed}</output>
            <button type="button" className="icon-btn bordered" onClick={() => onSpeed(snap.speed + SPEED_STEP)} disabled={!online || snap.speed >= MAX_SPEED} aria-label={t.robot.faster} title={t.robot.faster}><PlusIcon size={16} /></button>
          </div>
          <span className="muted small">{fmt(t.robot.tempo, { n: tempo })}</span>
        </div>
      </div>
      <p className="muted small">{t.robot.buttons}</p>
    </div>
  );
}
