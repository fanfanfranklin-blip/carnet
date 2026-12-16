// Mode hors connexion : réseau d'abord, copie locale si pas de réseau.
const CACHE = 'carnet-v24';
const SHELL = ['./', './index.html', './css/carnet.css', './js/app.js', './js/engine.js', './js/foods.js', './js/store.js', './js/ideas.js', './js/montre.js', './js/photos.js', './js/scan.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon.svg'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  // no-cache : toujours vérifier auprès du serveur (GitHub autorise 10 min de cache, sinon une mise à jour arrive en retard).
  const net = e.request.mode === 'navigate' ? fetch(e.request) : fetch(e.request, { cache: 'no-cache' });
  e.respondWith(net.then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))));
});
