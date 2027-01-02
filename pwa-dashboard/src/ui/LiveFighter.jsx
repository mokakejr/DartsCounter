import { useEffect, useRef, useState } from 'react';
import { parseFighter } from '../../../shared/ui/fighters.js';
import { fighterImage } from './fighters.js';
import { stillOnly } from './live.js';

const LIVELY = 3600; // la durée du geste vivant
const PATIENCE = 4000; // au-delà, réseau ou téléphone trop lent : l'image fixe
const noHover = () => matchMedia('(hover: none)').matches;

/** Le perso qui bouge : il respire, et s'anime quand la souris passe ou qu'on le touche.
 *  Il apparaît déjà en mouvement : l'image fixe n'a pas la même lumière, la montrer d'abord
 *  ferait un saut. Elle ne sert que sans 3D ou avec « Moins d'animations ».
 *  `turn` : sur un podium (0, 1, 2), toucher ouvre la page du joueur ; au doigt, chacun
 *  s'anime donc tout seul, à son tour.
 *  `auto` : sur la télé, personne ne le touche ; il s'anime à son tour, et quand `cue` change.
 *  L'image fixe l'attend, sinon la tranche serait vide le temps de charger.
 *  Un écran qui peine reçoit des dessins plus petits, jamais un mouvement haché. */
export default function LiveFighter({ fighter, turn, auto = false, cue }) {
  const canvas = useRef(null);
  const alive = useRef(null);
  const latest = useRef(fighter);
  const play = useRef(null);
  // wait : rien encore ; live : la 3D ; still : l'image fixe, et on n'en bouge plus.
  const [mode, setMode] = useState(() => (stillOnly() ? 'still' : 'wait'));
  const [image, setImage] = useState(fighter);
  const { id } = parseFighter(fighter);

  // Pendant qu'on cherche une couleur, l'image attend qu'on s'arrête.
  useEffect(() => {
    latest.current = fighter;
    alive.current?.wear(fighter).catch(() => {});
    const timer = setTimeout(() => setImage(fighter), 250);
    return () => clearTimeout(timer);
  }, [fighter]);

  useEffect(() => { if (cue) play.current?.(); }, [cue]);

  useEffect(() => {
    if (stillOnly()) return undefined;
    const el = canvas.current, zone = el.parentElement;
    let stopped = false, frame = 0, seen = true, started = null, last = 0, since = null, slow = 0;
    const wake = () => { started ??= performance.now(); };
    play.current = wake;
    const enter = e => { if (e.pointerType === 'mouse') wake(); };
    const touch = () => { if (turn === undefined) wake(); };
    const sight = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; loop(); });
    const loop = () => { cancelAnimationFrame(frame); if (!stopped && seen && alive.current) frame = requestAnimationFrame(tick); };
    function tick(now) {
      frame = requestAnimationFrame(tick);
      if (started === null && turn !== undefined && (auto || noHover()) && Math.floor(now / 5000) % 4 === turn && now % 5000 < 100) started = now;
      if (!auto && started === null && now - last < 30) return; // au calme, trente images par seconde suffisent
      if (auto) {
        slow = Math.max(0, slow + (now - last > 28 && now - last < 1000 ? 1 : -0.5));
        if (slow > 20 && el.width > 360) { el.width = el.height = Math.round(el.width * 0.75); slow = 0; }
      }
      last = now;
      since ??= now;
      const lively = started === null ? null : (now - started) / LIVELY;
      try { alive.current.draw((now - since) / 1000 + (turn ?? 0) * 1.1, lively !== null && lively < 1 ? lively : null); } catch { stopped = true; cancelAnimationFrame(frame); setMode('still'); return; }
      if (lively >= 1) started = null;
    }
    const giveUp = () => { if (!stopped && !alive.current) { stopped = true; setMode('still'); } };
    const late = setTimeout(giveUp, PATIENCE);
    (async () => {
      const { createFighter } = await import('./fighter3d.js');
      if (stopped) return;
      const made = await createFighter(latest.current);
      if (stopped) { made.free(); return; }
      el.width = el.height = Math.min(1100, Math.round(el.offsetHeight * Math.min(2, devicePixelRatio))) || 600;
      made.show(el);
      alive.current = made;
      made.draw((turn ?? 0) * 1.1);
      setMode('live');
      made.wear(latest.current).catch(() => {});
      sight.observe(el);
      zone.addEventListener('pointerenter', enter);
      zone.addEventListener('click', touch);
    })().catch(() => { alive.current = null; giveUp(); }); // pas de 3D ici : l'image suffit
    return () => {
      stopped = true;
      clearTimeout(late);
      cancelAnimationFrame(frame);
      sight.disconnect();
      zone.removeEventListener('pointerenter', enter);
      zone.removeEventListener('click', touch);
      alive.current?.free();
      alive.current = null; // son dernier dessin reste à l'écran jusqu'au perso suivant
    };
  }, [id, turn, auto]);

  return (
    <>
      {(mode === 'still' || (auto && mode === 'wait')) && <img alt="" src={fighterImage(image)} />}
      <canvas ref={canvas} width="600" height="600" aria-hidden="true" style={{ opacity: mode === 'live' ? 1 : 0, transition: 'opacity .18s' }} />
    </>
  );
}
