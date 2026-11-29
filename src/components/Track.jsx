import React, { useEffect, useRef, useState } from 'react';
import RobotBody from './RobotBody.jsx';
import { Clef, Note, TOP, GAP, BOTTOM } from './Staff.jsx';
import { PRINT_CSS, ON_COLOUR, LED_CSS, MENU_LIGHTS, GROUND_AHEAD_MM, colourOfNote, noteOfColour } from '../spec.js';
import { layoutTrack, zoomFor, stripPieces, robotSpot, mmAtPoint, ROW_H, STRIP_Y, STRIP_H, MARK_Y, LEFT, RIGHT } from '../track.js';
import { cm, useSize } from '../util.js';
import { fmt, beatsText } from '../i18n.js';

const MARK = {
  ok: 'M-4.5 0.5 L-1.5 3.5 L4.5 -3', rhythm: 'M-4.5 1.5 Q-2.2 -3 0 0 T4.5 -1.5',
};
const SENSOR_IN_BODY = -23;      // where the colour sensor is in the drawing of the robot (front up)
const ROBOT_SCALE = 0.4;         // the robot is drawn as wide as the strip
const FOOT = 76;                 // px at the bottom of the window of the score where a message may cover it
// The four body lights as the robot shows them, in the order front left, front right, back left, back right
const LIGHTS = [[-34, -24], [34, -24], [-31, 46], [31, 46]];

const nameOf = (t, n) => (n < 0 ? t.notes.rest : t.notes[`n${n}`]);

// What the robot read at a place: a tick (right), a wave (not the right length), or, when it is not the wanted note, the note it read.
function Mark({ t, entry, x, y }) {
  const { mark, n, open } = entry;
  const label = t.reading[`mark${mark[0].toUpperCase()}${mark.slice(1)}`];
  const c = colourOfNote(n);
  return (
    <g className={`mark ${mark}${open ? ' open' : ''}`} transform={`translate(${x} ${y})`}>
      <title>{mark === 'ok' ? label : `${label}: ${nameOf(t, n)}, ${beatsText(t, entry.d)}`}</title>
      {MARK[mark] ? <><circle r="11" /><path d={MARK[mark]} /></> : (
        <>
          <rect x="-17" y="-12" width="34" height="24" rx="7" fill={PRINT_CSS[c]} />
          <text y="4.5" textAnchor="middle" fill={ON_COLOUR[c]}>{n < 0 ? '–' : nameOf(t, n)}</text>
        </>
      )}
    </g>
  );
}

// The page's one picture: the score on its staff, under each note the stripe that is laid on the floor (as long as it lasts), the virtual
// robot rolling on the stripes, and under them what the robot reads. It is written large, and long scores go on to further lines, like
// written music. It lives in a box that scrolls (".score-scroll"), `height` px high.
//   events, stripes, unit   what is shown
//   lengths                 the length of each stripe is written on it
//   selected, current       the event chosen, and the one being played or read
//   marks                   { at, extra }: what was read (track.js, readingMarks)
//   robot                   the virtual robot { x, state, shown, seen, edge, onPlace }, or null
//   follow                  the box scrolls to keep what goes on in sight
export default function Track({ t, lang, events, stripes, unit, height, lengths = false, selected = -1, current = -1, onSelect = null, marks = null, robot = null, follow = false, ghost = false }) {
  const [ref, size] = useSize({ width: 800, height: ROW_H });
  const svg = useRef(null);
  const [drag, setDrag] = useState(null);            // while the robot is dragged: { offset }
  const zoom = zoomFor(size.width || 800, height);       // (a box measured with no width yet: a pane that is just opening)
  const layout = layoutTrack(events, size.width / zoom, unit);
  const pieces = stripPieces(layout, stripes);
  const spot = robot && events.length ? robotSpot(layout, robot.x) : null;

  const show = (row) => {
    const box = svg.current?.closest('.score-scroll');
    if (!box || row == null || row < 0) return;
    const view = box.getBoundingClientRect();
    const top = svg.current.getBoundingClientRect().top + row * ROW_H * zoom;
    const under = top + ROW_H * zoom - (view.bottom - FOOT);
    if (under > 0) box.scrollBy({ top: Math.min(under, top - view.top), behavior: 'smooth' });
    else if (top < view.top) box.scrollBy({ top: top - view.top, behavior: 'smooth' });
  };
  // the line where something goes on
  const busyRow = spot && robot.state === 'drive' ? spot.row : layout.items[current]?.row ?? -1;
  useEffect(() => { if (follow && !drag) show(busyRow); }, [follow, busyRow]);
  // a note just written, or chosen, is brought into sight; another tune is shown from its beginning
  const count = useRef(events.length);
  useEffect(() => {
    const before = count.current;
    count.current = events.length;
    if (events.length === before + 1) show(layout.items[selected >= 0 ? selected : events.length - 1]?.row);
    else if (Math.abs(events.length - before) > 1) svg.current?.closest('.score-scroll')?.scrollTo({ top: 0 });
  }, [events.length]);
  useEffect(() => { if (selected >= 0) show(layout.items[selected]?.row); }, [selected]);

  const pointAt = (e) => {
    const r = svg.current.getBoundingClientRect();
    return mmAtPoint(layout, (e.clientX - r.left) * (layout.width / r.width), (e.clientY - r.top) * (layout.height / r.height));
  };
  const grab = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({ offset: robot.x - pointAt(e) });
  };
  const move = (e) => { if (drag) robot.onPlace(pointAt(e) + drag.offset); };
  const drop = () => setDrag(null);
  const key = (e) => {
    const d = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    robot.onPlace(robot.x + d);
  };

  const staffEnd = (row) => {
    const r = layout.rows[row];
    if (layout.end?.row === row) return layout.end.x;
    const last = r.items[r.items.length - 1];
    return last ? last.x + last.w : layout.width - RIGHT;
  };
  const rowY = (row) => row * ROW_H;
  const lights = robot && (robot.state === 'idle' ? MENU_LIGHTS : LIGHTS.map(() => LED_CSS[robot.shown] || null));
  const chosen = layout.items[selected];
  const deep = events.length ? layout.height : STRIP_Y;         // an empty sheet is only its staff

  return (
    <div className={ghost ? 'track ghost' : 'track'} ref={ref}>
      <svg ref={svg} width={layout.width * zoom} height={deep * zoom} viewBox={`0 0 ${layout.width} ${deep}`} role="group" aria-label={t.score.staff} data-zoom={zoom.toFixed(2)}>
        {/* behind everything: the place that is chosen, the one being played */}
        {layout.items.map((it) => (it.i === selected || it.i === current) && (
          <rect key={it.i} className={`column${it.i === selected ? ' selected' : ''}${it.i === current ? ' current' : ''}`} x={it.x + 1} y={rowY(it.row) + 2} width={it.w - 2} height={ROW_H - 6} rx="9" />
        ))}

        {layout.rows.map((row, r) => (
          <g key={r} transform={`translate(0 ${rowY(r)})`}>
            <g className="lines">{[0, 1, 2, 3, 4].map((j) => <path key={j} d={`M2 ${TOP + j * GAP} H${staffEnd(r)}`} />)}</g>
            <Clef />
            {r === 0 && <g className="time" aria-hidden="true"><text x={LEFT - 14} y={TOP + 2 * GAP - 2}>4</text><text x={LEFT - 14} y={BOTTOM - 2}>4</text></g>}
          </g>
        ))}
        {layout.end && (
          <g className="end" transform={`translate(${layout.end.x} ${rowY(layout.end.row)})`}>
            <path className="final thin" d={`M-5 ${TOP} V${BOTTOM}`} />
            <path className="final" d={`M-1.5 ${TOP} V${BOTTOM}`} />
            <text x="6" y={STRIP_Y - 7}>{t.strip.end}</text>
          </g>
        )}

        {/* the floor */}
        {events.length > 0 && (
          <g className="strip">
            <g className="lead">
              <rect x="1" y={STRIP_Y} width={LEFT - 1} height={STRIP_H} />
              <text x="2" y={STRIP_Y + STRIP_H + 14}>{t.strip.start}</text>
            </g>
            {pieces.map((p, k) => {
              const n = noteOfColour(p.c);
              const middle = p.x + p.w / 2;
              const y = rowY(p.row) + STRIP_Y;
              const named = p.label && n >= 0 && p.w >= 24;
              return (
                <g key={k} data-colour={p.c} data-mm={p.mm}>
                  <rect className="piece" x={p.x} y={y} width={p.w} height={STRIP_H} fill={PRINT_CSS[p.c]} />
                  {named && <text className="piece-name" x={middle} y={y + (lengths ? 19 : 26)} textAnchor="middle" fill={ON_COLOUR[p.c]}>{t.notes[`n${n}`]}</text>}
                  {lengths && p.label && p.w >= 17 && <text className="piece-cm" x={middle} y={y + STRIP_H - 7} textAnchor="middle" fill={ON_COLOUR[p.c]}>{p.w >= 36 ? fmt(t.strip.cm, { cm: cm(p.mm, lang) }) : cm(p.mm, lang)}</text>}
                </g>
              );
            })}
          </g>
        )}
        {chosen && <rect className="frame" x={chosen.x + 1} y={rowY(chosen.row) + STRIP_Y - 3} width={chosen.w - 2} height={STRIP_H + 6} rx="4" />}

        {/* the notes, each with the whole of its column to touch, and what was read under it */}
        {layout.items.map((it) => {
          const e = events[it.i];
          const mid = it.x + Math.min(it.w / 2, 26);
          const read = marks?.at[it.i];
          const aria = `${fmt(t.score.event, { i: it.i + 1, what: nameOf(t, e.n), beats: beatsText(t, e.d) })}${read ? `, ${t.reading[`mark${read.mark[0].toUpperCase()}${read.mark.slice(1)}`]}` : ''}`;
          return (
            <g
              key={it.i} transform={`translate(0 ${rowY(it.row)})`}
              className={`event${e.open ? ' open' : ''}${it.i === current ? ' current' : ''}${onSelect ? ' pickable' : ''}`}
              role={onSelect ? 'button' : 'img'} tabIndex={onSelect ? 0 : undefined} aria-label={aria} aria-pressed={onSelect ? it.i === selected : undefined}
              onClick={onSelect ? () => onSelect(it.i) : undefined}
              onKeyDown={onSelect ? (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); onSelect(it.i); } } : undefined}
              data-note={e.n} data-beats={e.d} data-mark={read?.mark}
            >
              <rect className="hit" x={it.x + 1} y="2" width={it.w - 2} height={ROW_H - 6} rx="9" />
              <Note n={e.n} d={e.d} x={mid} />
              {it.bar && <path className="barline" d={`M${it.x + it.w} ${TOP} V${BOTTOM}`} />}
              {read && <Mark t={t} entry={read} x={it.x + it.w / 2} y={MARK_Y} />}
            </g>
          );
        })}
        {layout.end && marks?.extra.map((entry, k) => {
          const x = layout.end.x + 20 + k * 38;
          return x < layout.width - 12 && <Mark key={k} t={t} entry={entry} x={x} y={rowY(layout.end.row) + MARK_Y} />;
        })}

        {spot && (
          <g
            className={drag ? 'robot dragging' : 'robot'} role="slider" tabIndex={0} aria-label={t.floor.robot} aria-valuenow={Math.round(robot.x)}
            aria-valuemin={-60} aria-valuemax={Math.round(layout.rows[layout.rows.length - 1].mm1)} data-row={spot.row}
            onPointerDown={grab} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onKeyDown={key}
          >
            <g transform={`translate(${spot.x + SENSOR_IN_BODY * ROBOT_SCALE} ${rowY(spot.row) + STRIP_Y + STRIP_H / 2}) rotate(90) scale(${ROBOT_SCALE})`}>
              <RobotBody />
              {lights.map((c, i) => c && <circle key={i} className="led" cx={LIGHTS[i][0]} cy={LIGHTS[i][1]} r="10" fill={c} />)}
            </g>
            {/* what the colour sensor under the robot sees; when it waits, also where the two ground sensors ahead have found black or the edge */}
            <g className="sensors" aria-hidden="true" transform={`translate(${spot.x} ${rowY(spot.row) + STRIP_Y + STRIP_H / 2})`}>
              {robot.edge && [-7, 7].map((dy) => <circle key={dy} className="ground-eye" cx={GROUND_AHEAD_MM * layout.ppm} cy={dy} r="3" />)}
              <circle className="eye" r="5.5" fill={PRINT_CSS[robot.seen] || '#9a978d'} />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
