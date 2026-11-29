import React from 'react';
import { MusicIcon, TrashIcon } from '../icons.jsx';
import { PRINT_CSS, colourOfNote } from '../spec.js';
import { EXAMPLES, parseScore } from '../score.js';

// The songs to choose from, each with its first colours, and the empty sheet.
export default function Songs({ t, hasScore, onSong, onClear }) {
  return (
    <>
      <ul className="songs">
        {EXAMPLES.map((x) => (
          <li key={x.id}>
            <button type="button" className="song" onClick={() => onSong(x.id)} data-song={x.id}>
              <MusicIcon size={26} />
              <b>{t.examples[x.id]}</b>
              <span aria-hidden="true">{parseScore(x.text).slice(0, 8).map((e, i) => <i key={i} style={{ background: PRINT_CSS[colourOfNote(e.n)] }} />)}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn clear-all" onClick={onClear} disabled={!hasScore}><TrashIcon size={18} />{t.score.clear}</button>
    </>
  );
}
