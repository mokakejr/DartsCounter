import { lazy, useEffect, useRef } from 'react';

// Le site reste ouvert des heures : ses données vieillissent, et chaque mise en
// ligne remplace ses fichiers. On rafraîchit donc sans que personne recharge.

const KEY = 'dartsReloadedAt';
let outdated = false;

/** Recharge le site, sauf hors ligne ou si on vient de le faire (sinon ça bouclerait). */
function reload() {
  if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 20_000) return false;
  sessionStorage.setItem(KEY, String(Date.now()));
  window.location.reload();
  return true;
}

/** Une page chargée à la demande. Son fichier n'existe plus après une mise en
 *  ligne : on recharge le site, qui rouvre au même endroit. */
export const page = load => lazy(() => load().catch(error => {
  if (reload()) return new Promise(() => {}); // on attend le rechargement
  throw error;
}));

const script = html => html.match(/assets\/index-[\w-]+\.js/)?.[0];

/** Au retour sur l'onglet, on regarde si le site a changé ; si oui, il se
 *  recharge à la prochaine page, jamais au milieu d'une saisie. */
export function useLatestSite(pathname) {
  useReturn(async () => {
    const mine = script(document.head.innerHTML);
    const res = await fetch('/', { cache: 'no-store' });
    const latest = res.ok && script(await res.text());
    outdated = Boolean(mine && latest && latest !== mine);
  });
  useEffect(() => { if (outdated) reload(); }, [pathname]);
}

const AWAY = 30_000;

/** Rappelle `run` quand on revient sur l'onglet après l'avoir quitté un moment,
 *  ou quand le réseau revient. */
export function useReturn(run) {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    let left = document.hidden ? Date.now() : null;
    const call = () => Promise.resolve(latest.current()).catch(() => {});
    const onVisible = () => {
      if (document.hidden) { left = Date.now(); return; }
      if (left !== null && Date.now() - left > AWAY) call();
      left = null;
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', call);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', call);
    };
  }, []);
}
