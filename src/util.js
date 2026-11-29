import { useLayoutEffect, useState } from 'react';

// A length in centimetres for the screen, in the way of the language: "4", "1,5".
export const cm = (mm, lang) => {
  try { return new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(mm / 10); } catch { return String(Math.round(mm) / 10); }
};

// The size of an element, kept up to date.
export function useSize(initial = { width: 600, height: 300 }) {
  // a callback ref: the box may leave the page and come back, and the new box has to be measured
  const [el, setEl] = useState(null);
  const [size, setSize] = useState(initial);
  useLayoutEffect(() => {
    if (!el) return undefined;
    const read = () => {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) return;                       // not on screen: keep the last size
      setSize((s) => (Math.abs(s.width - r.width) < 0.5 && Math.abs(s.height - r.height) < 0.5 ? s : { width: r.width, height: r.height }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, size];
}
