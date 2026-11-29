import React from 'react';
import { useSize } from '../util.js';

// The sheet of music: all the room the window leaves between the buttons. The score (`children`, a function of the height that can be
// seen) scrolls in it when it is longer; `over` is laid on its bottom edge (a message, the tools of the chosen note).
const MARGIN = 84;          // px kept free above and under the score (under it: the room of the message), as in the styles

export default function Paper({ label, over, children }) {
  const [ref, size] = useSize({ width: 800, height: 400 });
  return (
    <section className="paper" aria-label={label} ref={ref}>
      <div className="score-scroll">
        <div className="score-sheet">{children(Math.max(0, size.height - MARGIN))}</div>
      </div>
      {over}
    </section>
  );
}
