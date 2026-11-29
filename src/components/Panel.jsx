import React, { useEffect } from 'react';
import { CloseIcon } from '../icons.jsx';

// What is kept behind a button: a window over the page, closed by its cross, by a touch beside it or by Escape.
export default function Panel({ t, title, onClose, children }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="modal-back" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal panel" role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t.diag.close}><CloseIcon /></button>
        </header>
        {children}
      </section>
    </div>
  );
}
