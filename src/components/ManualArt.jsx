import React from 'react';
import RobotBody from './RobotBody.jsx';
import { Note } from './Staff.jsx';
import { NOTES, PRINT_CSS, ON_COLOUR, INSTRUMENTS } from '../spec.js';

// The drawings of the robot's manual (see Manual.jsx): the musician mode of the firmware, with no tablet (main/mode.c and
// main/musician.c). Each scene is an SVG of 320 x 200 that scales to its card; the few words come in as props, the rest is shapes. The
// robot is the one of the floor (RobotBody.jsx), in its own millimetres around the middle of its body.
const INK = '#23232b', PINK = '#e0357a', MUTED = '#6f6d78';
const BLUE = '#1d5fe0', GREEN = '#148f3f', RED = '#d6382f', YELLOW = '#f2b900';
const BUTTON = { F: [0, -38.5], B: [0, -13.5], L: [-12.5, -26], R: [12.5, -26], C: [0, -26] };       // the pad of five touch buttons

// A ripple around what is touched
function Ripple({ x, y, r = 8 }) {
  return (
    <g fill="none" stroke={PINK} strokeLinecap="round">
      <circle cx={x} cy={y} r={r} strokeWidth="2.8" />
      <circle cx={x} cy={y} r={r + 5} strokeWidth="1.8" opacity=".5" />
    </g>
  );
}

// A straight or bent arrow, with a head that follows the way it goes at its tip
function Arrow({ from, via, to, color = PINK, width = 3.2, head = 9 }) {
  const [x0, y0] = from, [x1, y1] = to;
  const [cx, cy] = via || [(x0 + x1) / 2, (y0 + y1) / 2];
  const len = Math.hypot(x1 - cx, y1 - cy) || 1;
  const ux = (x1 - cx) / len, uy = (y1 - cy) / len;
  const bx = x1 - ux * head, by = y1 - uy * head, hw = head * 0.62;
  return (
    <g stroke={color} strokeLinecap="round" strokeLinejoin="round">
      <path d={`M${x0} ${y0} Q${cx} ${cy} ${bx} ${by}`} fill="none" strokeWidth={width} />
      <path d={`M${x1} ${y1} L${bx - uy * hw} ${by + ux * hw} L${bx + uy * hw} ${by - ux * hw} Z`} fill={color} strokeWidth="1.6" />
    </g>
  );
}

// The robot seen from above at (x, y), `s` times its millimetres, turned `turn` degrees; `menu`: its body lights as the menu shows the
// musician mode (front left blue, front right green, back right yellow, back left red); `press`: the buttons that are touched.
function Robot({ x, y, s = 0.8, turn = 0, menu = false, press = [], children }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${s})`} className="m-robot">
      <RobotBody />
      {menu && [[-34, -24, BLUE], [34, -24, GREEN], [31, 46, YELLOW], [-31, 46, RED]].map(([px, py, c]) => <circle key={c} cx={px} cy={py} r="8.5" fill={c} />)}
      {press.map((b) => <Ripple key={b} x={BUTTON[b][0]} y={BUTTON[b][1]} r={b === 'C' ? 7.5 : 8} />)}
      {children}
    </g>
  );
}

const Step = ({ x, y, n }) => (
  <g transform={`translate(${x} ${y})`}><circle r="10" fill={INK} /><text y="4.5" textAnchor="middle" fontSize="13" fontWeight="900" fill="#fff">{n}</text></g>
);
const Word = ({ x, y, size = 12.5, color = INK, anchor = 'middle', weight = 800, children }) => (
  <text x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight={weight} fill={color}>{children}</text>
);
const Lines = ({ x, y, a, b }) => (
  <g><Word x={x} y={y} size={11.5}>{a}</Word><Word x={x} y={y + 13} size={11.5}>{b}</Word></g>
);

// The modes of the robot as its menu shows them, in the order the arrows go through them (main/mode.c): the colours of the body lights,
// front left, front right, back right, back left. The musician mode is the rainbow one.
const MAGENTA = '#e040fb', CYAN = '#18c8d6', ORANGE = '#ff9f1c', DARK_BLUE = '#1b2f9e';
const MODES = [
  [MAGENTA, MAGENTA, CYAN, CYAN],                     // the sequence mode
  [GREEN, GREEN, GREEN, GREEN],
  [ORANGE, ORANGE, ORANGE, ORANGE],
  [RED, RED, RED, RED],
  [DARK_BLUE, DARK_BLUE, DARK_BLUE, DARK_BLUE],
  [CYAN, CYAN, CYAN, CYAN],
  [MAGENTA, MAGENTA, MAGENTA, MAGENTA],
  [BLUE, BLUE, YELLOW, YELLOW],                       // the Painter mode
  [BLUE, GREEN, YELLOW, RED],                         // the musician mode
  ['#fff', '#fff', '#fff', '#fff'],
];
const MUSICIAN = 8;

// All the modes in a row, the one of this manual framed
function Modes({ y }) {
  return (
    <g>
      {MODES.map((c, i) => (
        <g key={i} transform={`translate(${6 + i * 31.4} ${y})`}>
          {i === MUSICIAN && <rect x="-3.5" y="-4" width="32" height="34" rx="8" fill="#fde7f0" stroke={PINK} strokeWidth="2.6" />}
          <path d="M2 12 Q2 2 12.5 2 Q23 2 23 12 V22 Q23 24 21 24 H4 Q2 24 2 22 Z" fill="#e4e9f1" stroke="#8896ae" strokeWidth="1.3" />
          {[[7.5, 10], [17.5, 10], [17.5, 18.5], [7.5, 18.5]].map(([x, cy], k) => <circle key={k} cx={x} cy={cy} r="3.5" fill={c[k]} stroke="#6f6d78" strokeWidth=".6" />)}
        </g>
      ))}
    </g>
  );
}

// ---- 1. choose the mode among the others: in the menu, the arrows until the rainbow, then the middle button --------------------------
export function ModeArt({ labels }) {
  return (
    <svg viewBox="0 0 320 200" aria-hidden="true" focusable="false">
      <Step x={14} y={14} n={1} />
      <Robot x={82} y={58} s={0.76} menu press={['L', 'R']} />
      <Arrow from={[56, 38]} to={[26, 38]} />
      <Arrow from={[108, 38]} to={[138, 38]} />
      <Lines x={82} y={114} a={labels.arrows1} b={labels.arrows2} />
      <Arrow from={[148, 62]} to={[176, 62]} color={MUTED} />
      <Step x={190} y={14} n={2} />
      <Robot x={242} y={58} s={0.76} menu press={['C']} />
      <Lines x={242} y={114} a={labels.centre1} b={labels.centre2} />
      <Modes y={141} />
      <Word x={160} y={188} size={11.5}>{labels.choose}</Word>
    </svg>
  );
}

// ---- 2. one colour, one note; white and black are silent; twice the same note: a white between ---------------------------------------
export function ColoursArt({ labels, notes, colours }) {
  return (
    <svg viewBox="0 0 320 200" aria-hidden="true" focusable="false">
      {NOTES.map((note, i) => (
        <g key={note.n} transform={`translate(${4 + i * 52.5} 4)`}>
          <rect width="49" height="112" rx="9" fill="#fffefb" stroke="#c9c7bd" strokeWidth="1.6" />
          {/* a little staff with the note */}
          <g className="m-staff" transform="translate(24.500 -6) scale(0.9)">
            {[0, 1, 2, 3, 4].map((j) => <path key={j} d={`M-25 ${22 + j * 11} H25`} stroke="#8f8d86" strokeWidth="1" />)}
            <Note n={note.n} d={1} x={0} />
          </g>
          <rect x="4" y="76" width="41" height="33" rx="6" fill={PRINT_CSS[note.colour]} />
          <Word x={24.500} y={92.5} size={14} color={ON_COLOUR[note.colour]}>{notes[note.n]}</Word>
          <Word x={24.500} y={104.5} size={colours[note.colour].length > 8 ? 6.8 : 8.5} color={ON_COLOUR[note.colour]}>{colours[note.colour]}</Word>
        </g>
      ))}
      {/* silence */}
      <rect x="40" y="124" width="30" height="26" rx="5" fill="#fff" stroke={INK} strokeWidth="1.6" />
      <rect x="76" y="124" width="30" height="26" rx="5" fill="#1f2937" stroke={INK} strokeWidth="1.6" />
      <Word x={118} y={142} anchor="start" size={12}>{labels.silent}</Word>
      {/* the same note twice */}
      {[[40, PRINT_CSS.r], [84, '#fff'], [102, PRINT_CSS.r]].map(([x, c]) => <rect key={x} x={x} y="158" width={x === 84 ? 18 : 44} height="22" fill={c} stroke={INK} strokeWidth="1.2" />)}
      <Word x={62} y={173} size={11} color="#fff">{notes[0]}</Word>
      <Word x={124} y={173} size={11} color="#fff">{notes[0]}</Word>
      <Word x={160} y={195} size={11}>{labels.same}</Word>
    </svg>
  );
}

// ---- 3. the robot rolls over the colours and plays; forward and backward: faster, slower; it stops on black and at the edge ----------
const Key = ({ x, y, turn }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="-13" y="-13" width="26" height="26" rx="7" fill="#fff" stroke={INK} strokeWidth="2.4" />
    <path d="M0 -7 L7 5 H-7 Z" fill={PINK} transform={`rotate(${turn})`} />
  </g>
);

export function PlayArt({ labels }) {
  return (
    <svg viewBox="0 0 320 200" aria-hidden="true" focusable="false">
      <rect x="4" y="34" width="312" height="50" fill="#fff" stroke="#c9c7bd" strokeWidth="1.6" />
      {[[34, 'r'], [72, 'y'], [110, 'g'], [148, 'b']].map(([x, c]) => <rect key={x} x={x} y="34" width="38" height="50" fill={PRINT_CSS[c]} />)}
      <rect x="272" y="34" width="34" height="50" fill="#1f2937" />
      <g opacity="0.93"><Robot x={205} y={59} s={0.62} turn={90} /></g>
      <Arrow from={[196, 14]} to={[258, 14]} />
      {['♪', '♫', '♪'].map((s, i) => <Word key={i} x={70 + i * 42} y={24 - (i % 2) * 8} size={22} color={PINK}>{s}</Word>)}
      <Key x={46} y={118} turn={0} /><Word x={66} y={123} anchor="start" size={12.5}>{labels.faster}</Word>
      <Key x={46} y={152} turn={180} /><Word x={66} y={157} anchor="start" size={12.5}>{labels.slower}</Word>
      <g transform="translate(278 122)"><circle r="16" fill={RED} /><rect x="-6.5" y="-6.5" width="13" height="13" rx="2.5" fill="#fff" /></g>
      <Arrow from={[286, 90]} via={[290, 98]} to={[283, 104]} color={MUTED} width={2.4} head={7} />
      <Word x={316} y={191} anchor="end" size={11.5}>{labels.edge}</Word>
    </svg>
  );
}

// ---- 4. the instrument: left and right; a front Lego LED says which; the middle button goes back to the modes ------------------------
const Leds = ({ x, y, lit, r = 3.4, gap = 8.4 }) => (
  <g>{Array.from({ length: 8 }, (_, i) => <circle key={i} cx={x + i * gap} cy={y} r={r} fill={i === lit ? INK : '#fff'} stroke={INK} strokeWidth="1.2" />)}</g>
);

export function InstrumentArt({ labels, names }) {
  return (
    <svg viewBox="0 0 320 200" aria-hidden="true" focusable="false">
      <Robot x={58} y={58} s={0.76} press={['L', 'R']} />
      <Arrow from={[32, 38]} to={[8, 38]} />
      <Arrow from={[84, 38]} to={[108, 38]} />
      <Lines x={58} y={116} a={labels.arrows1} b={labels.arrows2} />
      {INSTRUMENTS.map((i, k) => (
        <g key={i.id} transform={`translate(124 ${8 + k * 23})`}>
          <rect width="192" height="20" rx="6" fill="#f6f5f1" />
          <Leds x={10} y={10} lit={7 - i.id} />
          <Word x={80} y={14.500} anchor="start" size={11.5}>{names[i.key]}</Word>
        </g>
      ))}
      <Robot x={58} y={154} s={0.3} press={['C']} />
      <Word x={160} y={188} size={11.5}>{labels.centre}</Word>
    </svg>
  );
}
