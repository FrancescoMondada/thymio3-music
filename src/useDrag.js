// Carrying a note with the pointer, as the cards are carried in thymio3-cards (HTML5 drag and drop does not work with a finger).
//
//   payload { kind: 'new', n, d }              a bar of the xylophone, to be put somewhere in the score
//   payload { kind: 'move', n, d, index }      a note of the score, to be put elsewhere or on the eraser
//
// Only carrying is done here: a press that does not move stays an ordinary click of what is pressed. Mouse: the note follows after a few
// pixels. Touch: a bar follows at once (the buttons do not scroll); a note of the score must be held for a moment first, so that a swipe
// on it still scrolls the music.
import { useCallback, useEffect, useRef, useState } from 'react';

const MOVE_THRESHOLD = 8;     // px before a press becomes a drag
const HOLD_MS = 220;          // a finger must rest this long on a note of the score to lift it
const EDGE = 44;              // px from the top and bottom of the score where it scrolls by itself

// The click the browser makes after a note has been put down is not a click on what is there.
function swallowClick() {
  const stop = (e) => { e.stopPropagation(); e.preventDefault(); };
  window.addEventListener('click', stop, true);
  setTimeout(() => window.removeEventListener('click', stop, true), 0);
}

const inside = (el, x, y, pad = 0) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
};

//   dropRef     what the score says of a point: { box(), at(x, y) -> { at, row, x } | null } (components/Track.jsx)
//   eraserRef   the button on which a note of the score is dropped to be erased
//   onDrop(payload, at), onErase(index), onTap(payload)    (a tap: carried a little, and put back where it was taken)
export function useDrag({ dropRef, eraserRef, onDrop, onErase, onTap }) {
  const [drag, setDrag] = useState(null);
  const latest = useRef({});
  latest.current = { onDrop, onErase, onTap };
  const gesture = useRef(null);

  // Registered once and never passive: the browser must be allowed to cancel the scroll of a finger that has just lifted a note.
  useEffect(() => {
    const block = (e) => { if (gesture.current?.started && e.cancelable) e.preventDefault(); };
    window.addEventListener('touchmove', block, { passive: false });
    return () => { window.removeEventListener('touchmove', block); gesture.current?.cleanup(); };
  }, []);

  const onPointerDown = useCallback((e, payload) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // A gesture that never got its pointerup (button released outside the window, lost focus) must not block the next press.
    gesture.current?.cleanup();
    const origin = e.currentTarget;
    const g = {
      id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse',
      started: false, moved: false, timer: 0, raf: 0, scrollRaf: 0, cleanup: null,
    };
    gesture.current = g;

    const aim = () => {
      const eraser = payload.kind === 'move' && inside(eraserRef.current, g.x, g.y, 10);
      return { eraser, target: eraser ? null : dropRef.current?.at(g.x, g.y) ?? null };
    };
    const publish = () => {
      g.raf = 0;
      if (g.started) setDrag({ ...payload, x: g.x, y: g.y, ...aim() });
    };
    const schedule = () => { if (!g.raf) g.raf = requestAnimationFrame(publish); };

    const autoscroll = () => {
      if (!g.started) return;
      const box = dropRef.current?.box();
      if (box && g.moved) {
        const r = box.getBoundingClientRect();
        const before = box.scrollTop;
        if (g.y < r.top + EDGE && g.y > r.top - 30) box.scrollTop -= 8;
        else if (g.y > r.bottom - EDGE && g.y < r.bottom + 12) box.scrollTop += 8;
        if (box.scrollTop !== before) schedule();
      }
      g.scrollRaf = requestAnimationFrame(autoscroll);
    };

    const start = () => {
      if (g.started) return;
      g.started = true;
      clearTimeout(g.timer);
      try { navigator.vibrate?.(12); } catch { /* not everywhere */ }
      publish();
      g.scrollRaf = requestAnimationFrame(autoscroll);
    };

    const cleanup = () => {
      clearTimeout(g.timer);
      cancelAnimationFrame(g.raf);
      cancelAnimationFrame(g.scrollRaf);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', abort);
      window.removeEventListener('keydown', abortOnEscape);
      document.removeEventListener('visibilitychange', abort);
      if (gesture.current === g) gesture.current = null;
      setDrag(null);
    };
    g.cleanup = cleanup;

    function abort() { cleanup(); }
    function abortOnEscape(ev) { if (ev.key === 'Escape') cleanup(); }

    function move(ev) {
      if (ev.pointerId !== g.id) return;
      // the mouse is back with no button down: the release happened somewhere we never heard of
      if (ev.pointerType === 'mouse' && ev.buttons === 0) { cleanup(); return; }
      g.x = ev.clientX;
      g.y = ev.clientY;
      if (!g.moved) {
        if (Math.hypot(g.x - g.x0, g.y - g.y0) < MOVE_THRESHOLD) return;
        if (g.touch && payload.kind === 'move' && !g.started) { cleanup(); return; }   // a swipe: let it scroll
        g.moved = true;
        start();
      }
      schedule();
    }

    function up(ev) {
      if (ev.pointerId !== g.id) return;
      g.x = ev.clientX;
      g.y = ev.clientY;
      const carried = g.moved;
      const { eraser, target } = carried ? aim() : {};
      // put back where it was taken (a bar on itself, a note on its own place): a clumsy press, which counts as a press
      const stays = !target || (payload.kind === 'move' && (target.at === payload.index || target.at === payload.index + 1));
      const back = carried && !eraser && stays && inside(origin, g.x, g.y);
      cleanup();
      if (!carried) return;                           // a press: the click of what was pressed does it
      swallowClick();
      const h = latest.current;
      if (eraser) h.onErase?.(payload.index);
      else if (back) h.onTap?.(payload);
      else if (target) h.onDrop?.(payload, target.at);
    }

    function cancel(ev) {
      if (ev.pointerId === g.id) cleanup();
    }

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('blur', abort);
    window.addEventListener('keydown', abortOnEscape);
    document.addEventListener('visibilitychange', abort);
    if (g.touch && payload.kind === 'move') g.timer = setTimeout(start, HOLD_MS);
  }, [dropRef, eraserRef]);

  return { drag, onPointerDown };
}
