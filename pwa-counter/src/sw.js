import { precacheAndRoute } from 'workbox-precaching';
import { clientsClaim } from 'workbox-core';
import { flushQueue } from './flushQueue.js';

self.skipWaiting();
clientsClaim();

// App shell, injected by vite-plugin-pwa at build time.
precacheAndRoute(self.__WB_MANIFEST);

// Les looks et poses des persos : gardés dès qu'on les a vus une fois. Le nom
// du fichier change avec son contenu, une copie est donc toujours la bonne.
const FIGHTERS = 'fighters';
self.addEventListener('fetch', event => {
  if (!/\/assets\/[\w-]+\.[1-4]{2}-[\w-]+\.webp$/.test(event.request.url)) return;
  event.respondWith(caches.open(FIGHTERS).then(async cache => {
    const kept = await cache.match(event.request);
    if (kept) return kept;
    const fresh = await fetch(event.request);
    if (fresh.ok) event.waitUntil(cache.put(event.request, fresh.clone()));
    return fresh;
  }));
});

const SYNC_TAG = 'flush-games-queue';

// Background Sync: fires when connectivity returns, even if no tab is open.
self.addEventListener('sync', event => {
  if (event.tag === SYNC_TAG) event.waitUntil(flushQueue());
});
