import { useEffect, useRef, useState } from 'react';
import './Decor.css';

const still = () => localStorage.getItem('reduce_animations') === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Le décor gagné, vivant derrière le perso, à la couleur de --seat. Sans carte graphique,
 *  on ne voit que le fond de la brique. */
export default function Decor({ id }) {
  const canvas = useRef(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!id) return undefined;
    let stop, gone = false;
    import('./decorEngine.js').then(({ showDecor }) => {
      if (!gone) stop = showDecor(canvas.current, id, { moving: !still(), ready: () => setReady(true) });
    }).catch(() => {});
    return () => { gone = true; stop?.(); };
  }, [id]);
  return id ? <canvas ref={canvas} className={`decor${ready ? ' decor--on' : ''}`} aria-hidden="true" /> : null;
}
