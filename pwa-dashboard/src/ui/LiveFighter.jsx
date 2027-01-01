import { useEffect, useRef, useState } from 'react';
import { parseFighter } from '../../../shared/ui/fighters.js';
import { isReducedAnimations } from '../lib/performanceMode.js';
import { fighterImage } from './fighters.js';

const LIVELY = 3600; // la durée du geste vivant
const calm = () => isReducedAnimations() || matchMedia('(prefers-reduced-motion: reduce)').matches;
const noHover = () => matchMedia('(hover: none)').matches;

/** Le perso qui bouge : il respire, et s'anime quand la souris passe ou qu'on le touche.
 *  L'image fixe s'affiche d'abord, et reste sans 3D ou avec « Moins d'animations ».
 *  `turn` : sur un podium (0, 1, 2), toucher ouvre la page du joueur ; au doigt, chacun
 *  s'anime donc tout seul, à son tour. */
export default function LiveFighter({ fighter, turn }) {
  const canvas = useRef(null);
  const alive = useRef(null);
  const latest = useRef(fighter);
  const [shown, setShown] = useState(false);
  const [image, setImage] = useState(fighter);
  const { id } = parseFighter(fighter);

  // Pendant qu'on cherche une couleur, l'image attend qu'on s'arrête.
  useEffect(() => {
    latest.current = fighter;
    alive.current?.wear(fighter).catch(() => {});
    if (shown) return undefined;
    const timer = setTimeout(() => setImage(fighter), 250);
    return () => clearTimeout(timer);
  }, [fighter, shown]);

  useEffect(() => {
    if (calm()) return undefined;
    const el = canvas.current, zone = el.parentElement;
    let stopped = false, frame = 0, seen = true, started = null, last = 0, since = null;
    const wake = () => { started ??= performance.now(); };
    const enter = e => { if (e.pointerType === 'mouse') wake(); };
    const touch = () => { if (turn === undefined) wake(); };
    const sight = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; loop(); });
    const loop = () => { cancelAnimationFrame(frame); if (!stopped && seen && alive.current) frame = requestAnimationFrame(tick); };
    function tick(now) {
      frame = requestAnimationFrame(tick);
      if (started === null && turn !== undefined && noHover() && Math.floor(now / 5000) % 4 === turn && now % 5000 < 100) started = now;
      if (started === null && now - last < 30) return; // au calme, trente images par seconde suffisent
      last = now;
      since ??= now;
      const lively = started === null ? null : (now - started) / LIVELY;
      try { alive.current.draw((now - since) / 1000 + (turn ?? 0) * 1.1, lively !== null && lively < 1 ? lively : null); } catch { stopped = true; cancelAnimationFrame(frame); setShown(false); return; }
      if (lively >= 1) started = null;
      setShown(true);
    }
    (async () => {
      const { createFighter } = await import('./fighter3d.js');
      if (stopped) return;
      el.width = el.height = Math.min(1100, Math.round(el.offsetHeight * Math.min(2, devicePixelRatio))) || 600;
      const made = await createFighter(el, latest.current);
      if (stopped) { made.free(); return; }
      alive.current = made;
      await made.wear(latest.current);
      sight.observe(el);
      zone.addEventListener('pointerenter', enter);
      zone.addEventListener('click', touch);
    })().catch(() => {}); // pas de 3D ici : l'image suffit
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      sight.disconnect();
      zone.removeEventListener('pointerenter', enter);
      zone.removeEventListener('click', touch);
      alive.current?.free();
      alive.current = null;
      setShown(false);
    };
  }, [id, turn]);

  return (
    <>
      <img alt="" src={fighterImage(image)} style={shown ? { visibility: 'hidden' } : undefined} />
      <canvas ref={canvas} width="600" height="600" aria-hidden="true" style={shown ? undefined : { visibility: 'hidden' }} />
    </>
  );
}
