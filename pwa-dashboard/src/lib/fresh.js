import { lazy, useEffect, useRef } from 'react';

// Le site reste ouvert des heures : ses données vieillissent, et chaque mise en
// ligne remplace ses fichiers. On rafraîchit donc sans que personne recharge.

const KEY = 'dartsReloadedAt';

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

// Une version se reconnaît à ses deux fichiers d'entrée, dont le nom change avec le contenu.
const version = html => [/assets\/index-[\w-]+\.js/, /assets\/index-[\w-]+\.css/].map(file => html.match(file)?.[0]).join();
const mine = version(document.head.innerHTML);
const DONE = 'dartsReloadedFor';
const CHECK = 60_000; // on regarde toutes les minutes, même onglet visible
const CALM = 3_000; // et on recharge dès que plus personne ne touche à rien

/** Le site prend tout seul la dernière version, onglet ouvert ou non : tout de suite s'il
 *  est caché, après trois secondes de calme s'il est à l'écran. Jamais pendant une saisie
 *  ni sous un panneau ouvert : ce sera à la page suivante. */
export function useLatestSite(pathname) {
  const state = useRef({ latest: mine, checked: 0, touched: 0, editing: false }).current;
  const update = () => {
    if (state.latest === mine || sessionStorage.getItem(DONE) === state.latest) return;
    if (reload()) sessionStorage.setItem(DONE, state.latest); // une fois par version : jamais de boucle
  };
  useEffect(() => {
    if (!mine.includes('index-')) return undefined; // serveur de développement
    const check = async () => {
      if (Date.now() - state.checked < 3_000) return;
      state.checked = Date.now();
      const res = await fetch('/', { cache: 'no-store' }).catch(() => null);
      const found = res?.ok ? version(await res.text()) : '';
      if (found.includes('index-')) state.latest = found;
      calm();
    };
    const calm = () => {
      if (state.editing || document.querySelector('dialog[open]')) return;
      if (document.hidden || Date.now() - state.touched > CALM) update();
    };
    const touch = event => {
      state.touched = Date.now();
      if (event.type === 'input' || (event.type === 'click' && event.target.closest?.('form'))) state.editing = true;
    };
    const touches = ['pointerdown', 'click', 'input', 'keydown', 'wheel', 'touchmove'];
    const returns = [[document, 'visibilitychange'], [window, 'focus'], [window, 'pageshow'], [window, 'online']];
    const timers = [setInterval(check, CHECK), setInterval(calm, 1_000)];
    touches.forEach(type => document.addEventListener(type, touch, { capture: true, passive: true }));
    returns.forEach(([target, type]) => target.addEventListener(type, check));
    return () => {
      timers.forEach(clearInterval);
      touches.forEach(type => document.removeEventListener(type, touch, { capture: true }));
      returns.forEach(([target, type]) => target.removeEventListener(type, check));
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { state.editing = false; update(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
}

const AWAY = 30_000;

/** Rappelle `run` quand on revient sur le site après l'avoir quitté un moment (autre
 *  onglet, ou autre fenêtre sur un ordinateur), ou quand le réseau revient. */
export function useReturn(run) {
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => {
    let left = document.hidden ? Date.now() : null;
    const call = () => Promise.resolve(latest.current()).catch(() => {});
    const leave = () => { left ??= Date.now(); };
    const back = () => {
      if (left !== null && Date.now() - left > AWAY) call();
      left = null;
    };
    const onVisible = () => (document.hidden ? leave() : back());
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('blur', leave);
    window.addEventListener('focus', back);
    window.addEventListener('online', call);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('blur', leave);
      window.removeEventListener('focus', back);
      window.removeEventListener('online', call);
    };
  }, []);
}
