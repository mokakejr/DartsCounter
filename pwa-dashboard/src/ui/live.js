import { useEffect } from 'react';
import { isReducedAnimations } from '../lib/performanceMode.js';
import { usePlayers } from '../lib/usePlayers.jsx';

/** Les persos restent des images fixes : « Moins d'animations », ou le réglage du téléphone. */
export const stillOnly = () => isReducedAnimations() || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Charge un perso en 3D avant qu'on en ait besoin, pour qu'il arrive déjà en mouvement. */
export function prepare(fighter) {
  if (!fighter || stillOnly() || navigator.connection?.saveData) return;
  import('./fighter3d.js').then(engine => engine.prepare(fighter)).catch(() => {}); // sans 3D, l'image suffira
}

/** Mon perso se prépare quand la page est calme, celui d'un joueur dès qu'on vise son lien. */
export function usePrepared(mine) {
  const { of } = usePlayers();
  useEffect(() => {
    if (!mine) return undefined;
    const timer = setTimeout(() => prepare(mine), 800);
    return () => clearTimeout(timer);
  }, [mine]);
  useEffect(() => {
    const aim = e => {
      const [, name] = e.target.closest?.('a[href*="/joueur/"]')?.getAttribute('href').match(/\/joueur\/([^/?#]+)/) ?? [];
      if (name) prepare(of(decodeURIComponent(name)).fighter);
    };
    const events = ['pointerover', 'pointerdown', 'focusin'];
    events.forEach(type => document.addEventListener(type, aim, { passive: true }));
    return () => events.forEach(type => document.removeEventListener(type, aim));
  }, [of]);
}
