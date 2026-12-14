/* Zone Optimale : fonctionnement hors ligne et mises à jour */
const VERSION = '__VERSION__';
const CACHE = 'zone-optimale-__BUILD__';
const FILES = __FILES__;

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('message', ev => {
  if (ev.data === 'skipWaiting') self.skipWaiting();
  else if (ev.data === 'version' && ev.source) ev.source.postMessage({ version: VERSION });
});
self.addEventListener('activate', ev => {
  ev.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('zone-optimale-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    ev.respondWith(caches.open(CACHE).then(c => c.match('./')).then(r => r || fetch(req)).catch(() => fetch(req)));
    return;
  }
  ev.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(r => r || fetch(req)));
});
self.addEventListener('notificationclick', ev => {
  ev.notification.close();
  ev.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => 'focus' in x);
    return c ? c.focus() : self.clients.openWindow('./#muscu');
  }));
});
