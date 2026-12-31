import { useEffect } from 'react';
import './Sheet.css';

/** Le panneau qui monte du bas ; un tap à côté le referme. */
export default function Sheet({ title, action, onClose, children }) {
  useEffect(() => {
    const esc = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="sheet" onClick={onClose}>
      <section className="sheet__panel" role="dialog" aria-label={title} onClick={e => e.stopPropagation()}>
        <header className="sheet__head">
          <h2>{title}</h2>
          {action}
          <button className="sheet__close" aria-label="Fermer" onClick={onClose}>✕</button>
        </header>
        {children}
      </section>
    </div>
  );
}
