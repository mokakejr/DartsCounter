import { useEffect, useRef } from 'react';
import './Sheet.css';

/** Un panneau par-dessus la page : il monte du bas sur téléphone. Échap, l'arrière-plan
 *  ou la croix le ferment ; `tall` : plein écran sur téléphone. */
export default function Sheet({ title, onClose, tall, className = 'sheet__in', children, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    document.documentElement.classList.add('is-locked');
    return () => { document.documentElement.classList.remove('is-locked'); el.close(); };
  }, []);
  return (
    <dialog ref={ref} className={`sheet${tall ? ' sheet--tall' : ''}`} aria-label={title}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === ref.current) onClose(); }}>
      <div className={className} {...rest}>
        <button type="button" className="sheet__close" onClick={onClose} aria-label="Fermer">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
        {children}
      </div>
    </dialog>
  );
}
