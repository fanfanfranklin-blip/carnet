// Mode hors connexion : réseau d'abord, copie locale si pas de réseau.
const CACHE = 'carnet-v22';
const SHELL = ['./', './index.html', './css/carnet.css', './js/app.js', './js/engine.js', './js/foods.js', './js/store.js', './js/ideas.js', './js/montre.js', './js/photos.js', './js/scan.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))));
});
