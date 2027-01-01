import { matchPrecache, precacheAndRoute } from 'workbox-precaching';
import { clientsClaim } from 'workbox-core';
import { flushQueue } from './flushQueue.js';

self.skipWaiting();
clientsClaim();

const entry = html => html?.match(/assets\/index-[\w-]+\.js/)?.[0];

/** La version qu'un onglet affiche. Les plus anciennes ne savent pas répondre. */
const versionOf = client => new Promise(done => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = event => done(event.data);
  setTimeout(done, 500);
  client.postMessage('version', [port2]);
});

// Une nouvelle version vient d'arriver : l'accueil et la salle d'attente la
// prennent tout de suite, une partie en cours jamais (voir version.js).
let updating = false;
self.addEventListener('install', () => { updating = Boolean(self.registration.active); });
self.addEventListener('activate', event => {
  if (!updating) return;
  event.waitUntil((async () => {
    await self.clients.claim();
    const latest = entry(await (await matchPrecache('/index.html'))?.text());
    await Promise.all((await self.clients.matchAll({ type: 'window' })).map(async client => {
      if (!/^\/($|lobby\/)/.test(new URL(client.url).pathname)) return;
      if (latest && await versionOf(client) === latest) return; // déjà à jour
      // Sans l'attendre : la page a besoin de ce service worker, qui n'est actif qu'après.
      client.navigate?.(client.url).catch(() => {});
    }));
  })());
});

// Ouvrir le compteur (« Jouer » sur le site, un favori, l'icône) donne la version en
// ligne, avec son code. Pas de réponse en une seconde et demie, comme au sous-sol :
// la copie gardée s'ouvre, et la nouvelle version arrive derrière.
async function latestPage() {
  const signal = AbortSignal.timeout(1500);
  const page = await fetch('/', { cache: 'no-cache', signal });
  if (!page.ok) throw new Error(`HTTP ${page.status}`);
  const files = (await page.clone().text()).match(/\/assets\/index-[\w-]+\.(?:js|css)/g) ?? [];
  await Promise.all(files.map(async file => {
    if (await matchPrecache(file)) return;
    const res = await fetch(file, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await res.arrayBuffer(); // en entier dans le cache du navigateur
  }));
  return page;
}
self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(latestPage().catch(async () => await matchPrecache('/index.html') ?? fetch(event.request)));
});

// App shell, injected by vite-plugin-pwa at build time.
precacheAndRoute(self.__WB_MANIFEST);

// Les looks et poses des persos : gardés dès qu'on les a vus une fois. Le nom
// du fichier change avec son contenu, une copie est donc toujours la bonne.
const FIGHTERS = 'fighters';
self.addEventListener('fetch', event => {
  const tinted = /\/fighters\/[\w.~-]+\.webp$/.test(event.request.url); // aux couleurs du joueur, dessiné par le serveur
  if (!tinted && !/\/assets\/[\w-]+\.[1-4]{2}-[\w-]+\.webp$/.test(event.request.url)) return;
  event.respondWith(caches.open(FIGHTERS).then(async cache => {
    const kept = await cache.match(event.request);
    if (kept) return kept;
    const fresh = await (tinted ? fetch(event.request.url, { mode: 'cors' }) : fetch(event.request));
    if (fresh.ok) event.waitUntil(cache.put(event.request, fresh.clone()));
    return fresh;
  }));
});

const SYNC_TAG = 'flush-games-queue';

// Background Sync: fires when connectivity returns, even if no tab is open.
self.addEventListener('sync', event => {
  if (event.tag === SYNC_TAG) event.waitUntil(flushQueue());
});
