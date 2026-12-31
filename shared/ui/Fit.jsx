import { useLayoutEffect, useRef } from 'react';
import './Fit.css';

const FLOOR = 7; // px : en dessous, illisible

/** Un pseudo sur une ligne, jamais coupé : le texte rétrécit jusqu'à tenir, et
 *  passe à la ligne si même le plus petit corps ne suffit pas. */
export default function Fit({ className, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    function fit() {
      el.style.fontSize = '';
      el.classList.remove('fit--wrap');
      const ratio = el.clientWidth / el.scrollWidth;
      if (ratio >= 1) return;
      const size = Math.floor(parseFloat(getComputedStyle(el).fontSize) * ratio * 10) / 10;
      el.style.fontSize = `${Math.max(FLOOR, size)}px`;
      el.classList.toggle('fit--wrap', size < FLOOR);
    }
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement);
    // La vraie police arrive souvent après le premier calcul, avec d'autres largeurs.
    document.fonts?.addEventListener('loadingdone', fit);
    return () => { ro.disconnect(); document.fonts?.removeEventListener('loadingdone', fit); };
  }, [children]);
  return <span ref={ref} className={`fit${className ? ` ${className}` : ''}`}>{children}</span>;
}
