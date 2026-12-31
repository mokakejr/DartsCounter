import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';

let outdated = false;

/** Installe le service worker et cherche une nouvelle version à chaque retour dans l'app. */
export function installUpdates() {
  // registerSW (not a hand-rolled navigator.serviceWorker.register) because
  // vite-plugin-pwa serves the service worker from a different URL in dev
  // (an on-the-fly built /dev-sw.js) than in prod (the precompiled /sw.js).
  registerSW({
    immediate: true,
    onRegisteredSW: (_, registration) => document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration?.update().catch(() => {});
    }),
  });
  if (navigator.serviceWorker?.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => { outdated = true; });
  }
}

/** Mise à jour arrivée pendant une partie : on la prend en revenant à l'accueil. */
export function useLatestVersion(pathname) {
  useEffect(() => { if (outdated && pathname === '/') window.location.reload(); }, [pathname]);
}
