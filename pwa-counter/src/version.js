import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';

let outdated = false;
const CHECK = 60_000;
const waiting = () => /^\/($|lobby\/)/.test(window.location.pathname);

/** Installe le service worker et cherche une nouvelle version : à chaque retour dans
 *  l'app, et toutes les minutes sur l'accueil (une tablette y reste allumée des heures). */
export function installUpdates() {
  // registerSW (not a hand-rolled navigator.serviceWorker.register) because
  // vite-plugin-pwa serves the service worker from a different URL in dev
  // (an on-the-fly built /dev-sw.js) than in prod (the precompiled /sw.js).
  registerSW({
    immediate: true,
    onRegisteredSW: (_, registration) => {
      const check = () => registration?.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
      window.addEventListener('focus', () => { if (waiting()) check(); });
      setInterval(() => { if (waiting()) check(); }, CHECK);
    },
  });
  // Le service worker demande quelle version cet onglet affiche, pour ne pas le recharger pour rien.
  const mine = document.head.innerHTML.match(/assets\/index-[\w-]+\.js/)?.[0];
  navigator.serviceWorker?.addEventListener('message', event => {
    if (event.data === 'version') event.ports[0]?.postMessage(mine);
  });
  if (navigator.serviceWorker?.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => { outdated = true; });
  }
}

/** Mise à jour arrivée pendant une partie : on la prend en revenant à l'accueil. */
export function useLatestVersion(pathname) {
  useEffect(() => { if (outdated && pathname === '/') window.location.reload(); }, [pathname]);
}
