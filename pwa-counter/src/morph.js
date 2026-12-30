import { flushSync } from 'react-dom';

/** Change d'écran en fondu ; la brique touchée devient l'en-tête du jeu (même
 *  view-transition-name). Sans effet là où le navigateur ne sait pas faire. */
export default function morph(change) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm || !document.startViewTransition) { change(); return; }
  // `ready` échoue si le navigateur saute l'animation : l'écran change quand même.
  document.startViewTransition(() => flushSync(change)).ready.catch(() => {});
}
