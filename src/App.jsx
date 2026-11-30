import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Paper from './components/Paper.jsx';
import Track from './components/Track.jsx';
import Bubble from './components/Bubble.jsx';
import Dock from './components/Dock.jsx';
import DragGhost from './components/DragGhost.jsx';
import Panel from './components/Panel.jsx';
import Songs from './components/Songs.jsx';
import Prepare from './components/Prepare.jsx';
import RobotPanel from './components/RobotPanel.jsx';
import LinkInfo from './components/LinkInfo.jsx';
import QrShow from './components/QrShow.jsx';
import QrScan from './components/QrScan.jsx';
import Settings from './components/Settings.jsx';
import Help from './components/Help.jsx';
import Manual from './components/Manual.jsx';
import { BluetoothIcon, HelpIcon, MusicIcon, QrIcon, RobotIcon, ScanIcon, ScissorsIcon, WarnIcon } from './icons.jsx';
import { I18N, detectLang } from './i18n.js';
import { Telemetry } from './store.js';
import { SimBackend } from './sim/sim-backend.js';
import { RobotBackend } from './robot/robot-backend.js';
import { supportsBluetooth } from './api.js';
import { CMD } from './protocol.js';
import { APP_LINKS, applyConfig, decodeConfig, encodeConfig } from './share.js';
import { cleanName, formatWhen, randomName } from './names.js';
import { REST, DEFAULT_SPEED, UNIT_DEFAULT, NOTES, SCORE_MAX, mmPerUnit } from './spec.js';
import { EXAMPLES, parseScore, scoreText, stripesFromScore, stripLength, floorColourAt, startX, compare, speedCheck, beatSeconds, tempo } from './score.js';
import { readingMarks } from './track.js';
import { useDrag } from './useDrag.js';
import { playNote, playScore, robotSound, silence, wakeSound } from './sound.js';

const load = (key, fallback) => { try { const v = localStorage.getItem(key); return v == null ? fallback : v; } catch { return fallback; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };
// What the person is making now (the score) is kept for this tab only: a reload finds it again, a new visit starts with an
// empty score (a tune from another day, played again by a robot, would be a surprise).
const loadTab = (key, fallback) => { try { const v = sessionStorage.getItem(key); return v == null ? fallback : v; } catch { return fallback; } };
const saveTab = (key, value) => { try { sessionStorage.setItem(key, value); } catch { /* private mode */ } };

export default function App() {
  const [lang, setLang] = useState(detectLang);
  const t = I18N[lang] || I18N.fr;
  const [theme, setTheme] = useState(() => load('music.theme', 'auto'));
  const [source, setSource] = useState('virtual');                  // 'virtual' | 'robot'
  const [simSpeed, setSimSpeed] = useState(1);
  const [sound, setSound] = useState(() => load('music.sound', '1') === '1');
  const [settings, setSettings] = useState(false);
  const [manual, setManual] = useState(false);                      // the manual of the robot on its own, over the page, for the class
  const [panel, setPanel] = useState(null);                         // what is kept behind a button: 'songs' | 'prepare' | 'robot'
  const closePanel = useCallback(() => setPanel(null), []);
  const [lengths, setLengths] = useState(() => load('music.lengths', '0') === '1');   // the lengths of the stripes under the score
  const [help, setHelp] = useState(() => load('music.help', '') !== '1');
  const [log, setLog] = useState([]);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);                    // a start is being told to the robot
  const [playhead, setPlayhead] = useState(-1);                     // the event that "Listen" is playing
  const [listening, setListening] = useState(false);
  const stopListening = useRef(null);
  const [qr, setQr] = useState(null);                                 // the QR code shown ({ show, caption }) or the scanner ({ scan })
  const [showName, setShowName] = useState(() => load('music.pseudo.show', '0') === '1');   // the pseudonym is written under the QR code only when the adult turns it on (kept only once chosen)
  const chooseShowName = (v) => { setShowName(v); save('music.pseudo.show', v ? '1' : '0'); };
  const [name, setName] = useState(() => { const kept = load('music.name', null); return kept === null ? randomName() : cleanName(kept); });   // under the QR code, drawn at random the first time
  const bluetooth = supportsBluetooth();

  const tele = useRef(null);
  if (!tele.current) {
    tele.current = new Telemetry({
      score: parseScore(loadTab('music.score', '')) || [],
      unit: Number(load('music.unit', UNIT_DEFAULT)),
      speed: Number(load('music.speed', DEFAULT_SPEED)),
      instrument: Number(load('music.instrument', 0)),
    });
  }
  const snap = useSyncExternalStore(tele.current.subscribe, tele.current.getSnapshot);

  const sim = useRef(null);
  const robot = useRef(null);
  const sourceRef = useRef('virtual');
  const started = useRef(false);                                    // the mode was started on the current connection
  const connecting = useRef(false);
  const soundRef = useRef(sound);
  soundRef.current = sound;
  const dragged = useRef(false);                                    // the person put the virtual robot somewhere: it reads from there
  if (!sim.current) sim.current = new SimBackend((ev) => tele.current.push(ev), { onSound: (s) => { if (soundRef.current) robotSound(s); } });

  const settingsNow = () => ({ speed: tele.current.s.speed, instrument: tele.current.s.instrument });
  const startSim = () => {
    sim.current.setFloor(tele.current.stripes());
    sim.current.start(settingsNow());
    sim.current.place(startX());
  };

  // (a handle for the console and the tests: window.__music.sim.advance(ms) moves the virtual robot without waiting)
  useEffect(() => {
    if (import.meta.env?.DEV) window.__music = { tele: tele.current, sim: sim.current, get robot() { return robot.current; } };
  }, []);

  // ---- theme, language, memory ---------------------------------------------------------------------
  useEffect(() => {
    if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
    save('music.theme', theme);
  }, [theme]);
  useEffect(() => { document.documentElement.lang = lang; save('music.lang', lang); document.title = t.app.title; }, [lang, t.app.title]);
  useEffect(() => { save('music.name', name); }, [name]);
  useEffect(() => { save('music.lengths', lengths ? '1' : '0'); }, [lengths]);
  useEffect(() => { save('music.sound', sound ? '1' : '0'); if (!sound) silence(); }, [sound]);
  useEffect(() => { save('music.unit', String(snap.unit)); }, [snap.unit]);
  useEffect(() => { save('music.speed', String(snap.speed)); }, [snap.speed]);
  useEffect(() => { save('music.instrument', String(snap.instrument)); }, [snap.instrument]);
  useEffect(() => { saveTab('music.score', scoreText(snap.score)); }, [snap.score]);

  // a page that goes to the background stops the virtual robot's clock: its held tone must not go on alone
  useEffect(() => {
    const hide = () => { if (document.hidden) silence(); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  // ---- the virtual robot's clock ---------------------------------------------------------------------
  useEffect(() => { sim.current.speed = simSpeed; }, [simSpeed]);
  useEffect(() => {
    startSim();
    let raf = 0;
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(100, now - last);
      last = now;
      if (sourceRef.current === 'virtual') sim.current.advance(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); sim.current.stop(); silence(); };
  }, []);

  // the virtual floor is the strip of the score
  const stripes = tele.current.stripes(snap);
  useEffect(() => { if (sourceRef.current === 'virtual') sim.current.setFloor(stripes); }, [stripes]);

  // ---- the real robot ------------------------------------------------------------------------------------
  const onLog = useCallback((kind, text) => setLog((l) => [...l.slice(-500), { at: Date.now(), kind, text }]), []);

  const backToVirtual = useCallback((reason = '') => {
    sourceRef.current = 'virtual';
    setSource('virtual');
    started.current = false;
    connecting.current = false;
    tele.current.clear();
    tele.current.setLink({ status: 'idle', device: '', firmware: null });
    startSim();
    setNotice(reason);
  }, []);

  const startRobot = useCallback(() => {
    started.current = true;
    return robot.current.start(settingsNow()).catch((err) => {
      started.current = false;
      tele.current.push({ type: 'error', message: err?.message || String(err) });
    });
  }, []);

  const onRobotEvent = useCallback((ev) => {
    if (sourceRef.current !== 'robot') return;
    tele.current.push(ev);
    if (ev.type === 'conn') {
      if (ev.status === 'connected' && !started.current) startRobot();
      if (ev.status === 'disconnected' || ev.status === 'reconnect') {
        started.current = false;
        if (connecting.current && ev.error) backToVirtual(ev.error);
      }
    }
  }, [backToVirtual, startRobot]);

  const connect = useCallback(async () => {
    if (!bluetooth) { setSettings(true); return; }
    setNotice('');
    if (!robot.current) {
      robot.current = new RobotBackend((ev) => onRobotEvent(ev), { onLog });
      robot.current.attach();
    }
    sim.current.stop();
    silence();
    sourceRef.current = 'robot';
    setSource('robot');
    started.current = false;
    connecting.current = true;
    tele.current.clear();
    tele.current.setLink({ status: 'connecting' });
    try { await robot.current.connect(); } finally { connecting.current = false; }
  }, [bluetooth, onLog, onRobotEvent]);

  const disconnect = useCallback(async () => {
    try { await robot.current?.disconnect(); } catch { /* ignore */ }
    backToVirtual('');
  }, [backToVirtual]);

  const restartMode = useCallback(() => {
    if (sourceRef.current === 'robot') startRobot();
    else { tele.current.clear(); startSim(); }
  }, [startRobot]);

  // ---- what the person asks of the robot ----------------------------------------------------------------------
  const send = useCallback(async (change) => {
    if (sourceRef.current === 'robot') {
      const b = robot.current;
      if (!b) return;
      tele.current.sending(1);
      try { await b.apply(change); } finally { tele.current.sending(-1); }
    } else {
      sim.current.apply(change);
    }
  }, []);

  const endListening = useCallback(() => {
    stopListening.current?.();
    stopListening.current = null;
    setListening(false);
    setPlayhead(-1);
  }, []);

  const read = useCallback((mode) => {
    endListening();
    if (soundRef.current) wakeSound();
    const s = tele.current.s;
    // the virtual robot reads from the start of the strip, unless the person has put it somewhere before its end
    if (sourceRef.current === 'virtual' && mode === 'drive') {
      if (!dragged.current || s.x >= stripLength(tele.current.stripes())) sim.current.place(startX());
      dragged.current = false;
    }
    tele.current.startReading(mode);
    setSending(true);
    send({ speed: s.speed, instrument: s.instrument, command: mode === 'drive' ? CMD.DRIVE : CMD.HAND }).finally(() => setSending(false));
  }, [send, endListening]);
  const stop = useCallback(() => send({ command: CMD.STOP }), [send]);
  const setSpeed = useCallback((v) => { tele.current.chooseSpeed(v); send({ speed: tele.current.s.speed }); }, [send]);
  const setInstrument = useCallback((i) => {
    tele.current.chooseInstrument(i);
    send({ instrument: tele.current.s.instrument });
    if (sourceRef.current === 'virtual' && soundRef.current && tele.current.s.state === 'idle') playNote(0, tele.current.s.instrument, 0.5);
  }, [send]);
  const place = useCallback((x) => { if (sourceRef.current === 'virtual') { if (soundRef.current) wakeSound(); dragged.current = true; sim.current.place(x); } }, []);

  // ---- the score ---------------------------------------------------------------------------------------------------
  const edit = useCallback((change) => { endListening(); change(tele.current); }, [endListening]);
  // Touching the music while the robot reads stops it; what it has read with nothing written is written down first, to be changed.
  const change = useCallback((fn) => {
    const s = tele.current.s;
    if (s.state !== 'idle') {
      if (!s.score.length) tele.current.copyReading();
      stop();
    }
    edit(fn);
  }, [stop, edit]);
  const add = useCallback((n) => change((store) => {
    if (store.writeNote(n) && n !== REST && soundRef.current) playNote(n, store.s.instrument, 0.4);
  }), [change]);
  // ---- notes that are carried: from the xylophone to a place of the score, from a place to another, to the eraser -------------
  const dropRef = useRef(null);
  const eraserRef = useRef(null);
  const { drag, onPointerDown: grab } = useDrag({
    dropRef,
    eraserRef,
    onDrop: ({ kind, n, index }, at) => change((store) => {
      if (kind === 'move') store.moveTo(index, at);
      else if (store.dropNote(n, at) && n !== REST && soundRef.current) playNote(n, store.s.instrument, 0.4);
    }),
    onErase: (index) => change((store) => store.eraseNote(index)),
    onTap: ({ kind, n, index }) => { if (kind === 'move') change((store) => store.select(index)); else add(n); },
  });
  // a touch on the sheet beside the notes: done with the chosen one
  const touchSheet = (e) => {
    if (tele.current.s.selected >= 0 && !e.target.closest('.event, .pastille, .robot, button')) edit((s) => s.select(-1));
  };
  // how a button works, said for a moment
  const [hint, setHint] = useState(0);
  useEffect(() => {
    if (!hint) return undefined;
    const id = setTimeout(() => setHint(0), 2500);
    return () => clearTimeout(id);
  }, [hint]);

  const listen = useCallback(() => {
    if (stopListening.current) { endListening(); return; }
    const s = tele.current.s;
    setListening(true);
    stopListening.current = playScore(s.score, s.instrument, beatSeconds(s.unit, s.speed, mmPerUnit(s.cal.fw)), {
      sound: soundRef.current,
      onStep: (i) => { setPlayhead(i); if (i < 0) { stopListening.current = null; setListening(false); } },
    });
  }, [endListening]);
  const example = useCallback((id) => {
    const found = EXAMPLES.find((x) => x.id === id);
    if (found) edit((store) => { store.s.selected = -1; store.setScore(parseScore(found.text)); store.forgetReading(); });
  }, [edit]);

  // ---- the QR code of the configuration: what it shows, and what a scanned one sets up (share.js) -------------------
  const showQr = () => setQr({
    show: encodeConfig({ lang, showName, score: snap.score, unit: snap.unit, speed: snap.speed, instrument: snap.instrument }),
    caption: { name: showName ? name.trim() : '', when: formatWhen(new Date(), lang) },
  });
  const scanQr = () => setQr({ scan: true });
  const showManual = useCallback(() => { setSettings(false); setManual(true); }, []);
  const showLink = useCallback((kind) => { if (APP_LINKS[kind]) { setSettings(false); setQr({ show: APP_LINKS[kind], link: kind }); } }, []);   // from the settings: the link to the app, for the tablets of the class
  const applyScanned = useCallback((text) => {
    const cfg = decodeConfig(text);
    const change = applyConfig(tele.current, cfg);                // (null: not one of ours, or the robot is reading)
    if (!change) return false;
    endListening();
    if (cfg.lang) setLang(cfg.lang);
    if (cfg.showName != null) { setShowName(cfg.showName); save('music.pseudo.show', cfg.showName ? '1' : '0'); }      // the setting travels, the pseudonym does not
    if (Object.keys(change).length) send(change);
    if (sourceRef.current === 'virtual') { sim.current.setFloor(tele.current.stripes()); sim.current.place(startX()); }
    setTimeout(() => setQr(null), 700);                           // the frame goes green for a moment
    return true;
  }, [send, endListening]);

  const selfTest = useCallback(async () => {
    if (!robot.current) return;
    setTesting(true);
    try { await robot.current.selfTest(); } finally { setTesting(false); }
  }, []);

  // ---- keys ---------------------------------------------------------------------------------------------------
  const live = source === 'robot';
  const online = snap.running && (!live || snap.link.status === 'connected');
  const keyState = useRef({});
  keyState.current = { snap, online, add, change, listen, read, stop, settings, covered: manual || help || !!qr || !!panel };
  useEffect(() => {
    const on = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      if (e.target?.closest?.('[role="slider"], .modal-back, .qr-back')) return;                   // the virtual robot has its own arrows
      const k = keyState.current;
      if (k.covered) return;                                                                        // something is over the page
      if (e.key === 'd' || e.key === 'D') { setSettings((v) => !v); return; }
      if (k.settings) return;
      const digit = /^[0-6]$/.test(e.key) ? Number(e.key) : null;
      if (digit != null) k.add(digit === 0 ? REST : NOTES[digit - 1].n);
      else if (e.key === 'l' || e.key === 'L') k.listen();
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); k.change((s) => s.removeNote()); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const n = k.snap.score.length;
        if (!n) return;
        e.preventDefault();
        const from = k.snap.selected;
        if (e.shiftKey && from >= 0) { k.change((s) => s.moveNote(e.key === 'ArrowLeft' ? -1 : 1)); return; }
        const to = from < 0 ? (e.key === 'ArrowLeft' ? n - 1 : 0) : Math.max(0, Math.min(n - 1, from + (e.key === 'ArrowLeft' ? -1 : 1)));
        if (to !== from) k.change((s) => s.select(to));
      } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && k.snap.selected >= 0) { e.preventDefault(); k.change((s) => s.shiftPitch(e.key === 'ArrowUp' ? 1 : -1)); }
      else if (e.key === 'Escape' && k.snap.selected >= 0) k.change((s) => s.select(-1));
      else if (e.key === ' ' && tag !== 'BUTTON' && !e.target?.closest?.('[role="button"]') && k.online) {
        e.preventDefault();
        if (k.snap.state !== 'idle') k.stop(); else if (sourceRef.current === 'robot' || k.snap.score.length) k.read('drive');
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const link = snap.link;
  const lost = live && (link.status === 'disconnected' || link.status === 'reconnect') && !connecting.current;
  const starting = live && link.status === 'connected' && !snap.running && !snap.error && started.current && snap.t === 0;
  const modeEnded = live && link.status === 'connected' && !snap.running && snap.t > 0;
  const k = mmPerUnit(snap.cal.fw);
  const check = speedCheck(stripes, snap.speed, k);
  const heardRead = tele.current.read(snap);
  const active = tele.current.readingGoesOn(snap);
  const result = compare(snap.score, heardRead, { mode: snap.reading.mode, active });
  // with no score written, what the robot reads is what the picture shows
  const ghost = !snap.score.length && heardRead.length > 0;
  const shownEvents = ghost ? heardRead : snap.score;
  const marks = result.target.length && heardRead.length ? readingMarks(result, heardRead) : null;
  // the place the music is at, to light it up: the one that is being played, or the one the robot is reading
  const readingAt = active ? heardRead.length - 1 : -1;
  const readingPlace = readingAt < 0 ? -1 : ghost ? readingAt : result.target[readingAt]?.from ?? -1;
  const current = listening ? playhead : readingPlace;
  // the page scrolls after the music, but not under the finger of someone who moves the virtual robot by hand
  const follow = listening || snap.state === 'drive' || (live && snap.state === 'hand');

  // A robot that rolls and has come to the black after the last colour has read everything: it is stopped (after a moment, in case it
  // goes on), so that the buttons and the notes are free again.
  const readAll = snap.state === 'drive' && snap.reading.active && !active && heardRead.length > 0;
  useEffect(() => {
    if (!readAll) return undefined;
    const id = setTimeout(stop, 800);
    return () => clearTimeout(id);
  }, [readAll, stop]);
  // with nothing written, what has been read is then the score: its notes are changed and erased like any others
  const toTake = ghost && snap.state === 'idle' && !snap.reading.active;
  useEffect(() => { if (toTake) tele.current.takeReading(); }, [toTake]);

  // the pastilles of the chosen note (the notes shown while the score is empty are not yet the score: none is chosen)
  const noteTools = !ghost && snap.selected >= 0 ? {
    onErase: () => change((s) => s.eraseNote(s.s.selected)),
    onDone: () => edit((s) => s.select(-1)),
    onInsert: snap.score.length < SCORE_MAX ? (side) => change((s) => s.insertNote(side)) : null,
  } : null;

  const tools = [['songs', MusicIcon, t.tools.songs], ['prepare', ScissorsIcon, t.tools.prepare], ['robot', RobotIcon, t.tools.robot]];

  return (
    <div className="app">
      <div className="topbar">
        <header className="top">
          <div className="brand">
            <button type="button" className="app-icon" onClick={() => setSettings(true)} aria-label={t.head.diag} title={`${t.head.diag} (D)`} aria-haspopup="dialog">
              <img src="icon.svg" alt="" width="32" height="32" />
            </button>
            <h1>{t.app.title}</h1>
          </div>
          <nav className="tools" aria-label={t.tools.title}>
            {tools.map(([id, Icon, label]) => (
              <button key={id} type="button" className="tool" onClick={() => setPanel(id)} aria-haspopup="dialog" data-panel={id}><Icon size={22} /><span>{label}</span></button>
            ))}
          </nav>
          <div className="top-mid">
            <div className="seg source" role="group" aria-label={t.head.source}>
              <button type="button" className={!live ? 'on' : ''} aria-pressed={!live} onClick={() => live && disconnect()}>{t.head.virtual}</button>
              <button type="button" className={live ? 'on' : ''} aria-pressed={live} onClick={() => !live && connect()}>{t.head.real}</button>
            </div>
            {live && <LinkInfo t={t} link={link} battery={snap.battery} />}
          </div>
          <div className="top-end">
            {live && link.status === 'connected' && <button type="button" className="btn small" onClick={disconnect}>{t.head.disconnect}</button>}
            {!live && bluetooth && <button type="button" className="btn small hide-medium" onClick={connect}><BluetoothIcon size={16} />{t.head.connect}</button>}
            <button type="button" className="icon-btn bar-btn" onClick={showQr} aria-label={t.qr.show} title={t.qr.show}><QrIcon /></button>
            <button type="button" className="icon-btn bar-btn scan" onClick={scanQr} disabled={!online || snap.state !== 'idle'} aria-label={t.qr.scan} title={t.qr.scan}><ScanIcon /></button>
            <button type="button" className="icon-btn bar-btn" onClick={() => setHelp(true)} aria-label={t.head.help} title={t.head.help}><HelpIcon /></button>
          </div>
        </header>
      </div>

      {(lost || modeEnded || notice || snap.error || starting || snap.live.giveUp) && (
        <div className="banner" role="alert">
          <WarnIcon size={18} />
          <span>
            {lost ? t.head.lost : modeEnded ? t.head.ended : starting ? t.head.starting : snap.live.giveUp ? t.ctl.gaveUp : notice || snap.error}
          </span>
          {lost && <button type="button" className="btn small" onClick={connect}>{t.head.retry}</button>}
          {(modeEnded || snap.live.giveUp) && <button type="button" className="btn small" onClick={restartMode}>{t.head.restart}</button>}
          {!lost && !modeEnded && !starting && (notice || snap.error) && <button type="button" className="btn small" onClick={() => { setNotice(''); tele.current.push({ type: 'error', message: '' }); }}>OK</button>}
        </div>
      )}

      <main className="stage">
        <Paper
          label={t.score.title}
          onClick={touchSheet}
          over={(
            <Bubble
              t={t} chosen={!!noteTools} check={check} onSpeed={() => setPanel('robot')} taken={snap.taken} hint={hint ? t.score.clearHint : ''}
              onCopy={() => edit((s) => s.copyReading())}
              online={online} sending={sending} state={snap.state} edge={snap.edge} live={live} result={result} read={heardRead} mode={snap.reading.mode} active={active}
            />
          )}
        >
          {(height) => (
            <>
              <Track
                t={t} lang={lang} height={height} lengths={lengths} events={shownEvents} stripes={ghost ? stripesFromScore(heardRead, snap.unit) : stripes} unit={snap.unit} ghost={ghost}
                selected={ghost ? -1 : snap.selected} current={current} marks={marks} onSelect={(i) => change((s) => s.select(i))}
                robot={live ? null : { x: snap.x, state: snap.state, shown: snap.shown, seen: floorColourAt(stripes, snap.x), edge: snap.edge, onPlace: place }}
                follow={follow} tools={noteTools} onGrab={grab} drag={drag} dropRef={dropRef}
              />
              {!shownEvents.length && (
                <div className="welcome">
                  <p>{t.score.empty}</p>
                  <button type="button" className="btn big" onClick={() => setPanel('songs')}><MusicIcon size={22} />{t.tools.songs}</button>
                </div>
              )}
            </>
          )}
        </Paper>
        <Dock
          t={t} count={snap.score.length} chosen={snap.score[snap.selected]?.n ?? null} beats={snap.beats} busy={snap.state !== 'idle'} online={online} sending={sending} virtual={!live} listening={listening} canUndo={snap.history.length > 0}
          onAdd={add} onBeats={(d) => edit((s) => s.setBeats(d))} onListen={listen} onDrive={() => read('drive')} onHand={() => read('hand')} onStop={stop}
          onHome={() => place(startX())} onUndo={() => edit((s) => s.undo())} onErase={() => change((s) => s.removeNote())}
          onClear={() => { setHint(0); change((s) => s.clearScore()); }} onClearHint={() => setHint((h) => h + 1)}
          onGrab={grab} eraserRef={eraserRef} erasing={!!drag?.eraser}
        />
      </main>

      {drag && <DragGhost t={t} drag={drag} />}

      {panel === 'songs' && (
        <Panel t={t} title={t.tools.songs} onClose={closePanel}>
          <Songs t={t} onSong={(id) => { example(id); closePanel(); }} />
        </Panel>
      )}
      {panel === 'prepare' && (
        <Panel t={t} title={t.strip.title} onClose={closePanel}>
          <Prepare t={t} lang={lang} stripes={stripes} unit={snap.unit} lengths={lengths} onUnit={(mm) => edit((s) => s.setUnit(mm))} onLengths={setLengths} />
        </Panel>
      )}
      {panel === 'robot' && (
        <Panel t={t} title={t.robot.title} onClose={closePanel}>
          <RobotPanel
            t={t} snap={snap} online={online} live={live} tempo={tempo(snap.unit, snap.speed, k)} check={check} simSpeed={simSpeed} onSimSpeed={setSimSpeed}
            sound={sound} onSound={(v) => { setSound(v); if (v) wakeSound(); }} onInstrument={setInstrument} onSpeed={setSpeed}
          />
        </Panel>
      )}

      {qr && qr.show !== undefined && <QrShow text={qr.show} t={t} label={qr.link ? { web: t.qr.link, ios: t.qr.linkIos }[qr.link] : t.qr.show} caption={qr.caption} onClose={() => setQr(null)} />}
      {qr && qr.scan && <QrScan t={t} onText={applyScanned} onClose={() => setQr(null)} />}
      {manual && <Manual t={t} onClose={() => setManual(false)} />}
      {help && <Help t={t} onClose={() => { setHelp(false); save('music.help', '1'); }} />}
      {settings && (
        <Settings
          t={t} onShowLink={showLink} onShowManual={showManual} lang={lang} onLang={setLang} theme={theme} onTheme={setTheme} link={link} battery={snap.battery} running={snap.running} lastError={snap.error}
          name={name} onName={(v) => setName(cleanName(v))} onNewName={() => setName(randomName())} showName={showName} onShowName={chooseShowName} sound={sound} onSound={setSound}
          log={log} onClearLog={() => setLog([])} onTest={selfTest} testing={testing} canTest={live && link.status === 'connected'} onClose={() => setSettings(false)} bluetooth={bluetooth}
        />
      )}
    </div>
  );
}
