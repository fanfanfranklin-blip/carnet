// Mode hors connexion : réseau d'abord (3 s au plus si une copie existe), copie locale sinon.
const CACHE = 'carnet-v28';
const SHELL = ['./', './index.html', './css/carnet.css', './js/app.js', './js/engine.js', './js/foods.js', './js/store.js', './js/ideas.js', './js/montre.js', './js/rappels.js', './js/photos.js', './js/scan.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon.svg'];
// Photos des idées : mises de côté après l'installation, sans bloquer l'appli si l'une manque.
const PHOTOS = ['i-bagel', 'i-basquaise', 'i-bibimbap', 'i-boeuf-brocolis', 'i-boeuf-thai', 'i-bolo', 'i-boulettes', 'i-brandade', 'i-buddha', 'i-burger-maison', 'i-burrito-bowl', 'i-cabillaud', 'i-cabillaud-curry', 'i-cabillaud-miso', 'i-cesar', 'i-chicken-burger', 'i-chili', 'i-chili-seitan', 'i-chirashi', 'i-classique', 'i-cottage-pates', 'i-couscous', 'i-crevettes', 'i-crevettes-ail', 'i-croque', 'i-cuisses', 'i-curry', 'i-curry-tofu', 'i-dhal', 'i-dinde-champi', 'i-dinde-moutarde', 'i-dorade', 'i-fajitas', 'i-fish-chips', 'i-fish-tacos', 'i-frittata', 'i-gnocchis', 'i-gyros', 'i-gyudon', 'i-hachis', 'i-hotdog', 'i-katsu', 'i-kebab', 'i-keftas', 'i-lasagnes', 'i-lentilles', 'i-magret', 'i-maquereau', 'i-merlu', 'i-nouilles', 'i-omelette', 'i-omelette-feta', 'i-oyakodon', 'i-pad-thai', 'i-paella', 'i-pates-thon', 'i-pesto-pates', 'i-pizza-maison', 'i-pizza-poulet', 'i-poke', 'i-polenta', 'i-porc', 'i-porc-caramel', 'i-porc-moutarde', 'i-poulet-citron', 'i-quesadilla', 'i-ramen', 'i-salade-thon', 'i-sardines', 'i-satay', 'i-saumon', 'i-saumon-fume', 'i-saumon-papillote', 'i-saumon-teriyaki', 'i-shakshuka', 'i-skyr-bowl', 'i-soba', 'i-st-jacques', 'i-steak', 'i-surimi', 'i-tacos', 'i-tajine', 'i-tempeh', 'i-teriyaki', 'i-tikka', 'i-tofu', 'i-tofu-miso', 'i-truite', 'i-veau', 'i-veau-tomate', 'i-wok', 'i-wrap', 'i-wrap-thon', 'i-yaki-udon', 'i-yakitori'].map((id) => `./photos/${id}.jpg`);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
  // Photos mises de côté après coup, sans retarder l'appli.
  caches.open(CACHE).then((c) => Promise.all(PHOTOS.map((u) => c.match(u).then((hit) => hit || c.add(u).catch(() => {})))));
});

const fromCache = (req) => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  const req = e.request;
  // Les photos changent peu : copie locale d'abord.
  if (req.url.includes('/photos/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; })));
    return;
  }
  // no-cache : toujours vérifier auprès du serveur (GitHub autorise 10 min de cache, sinon une mise à jour arrive en retard).
  const net = (req.mode === 'navigate' ? fetch(req) : fetch(req, { cache: 'no-cache' })).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  });
  e.respondWith(caches.match(req).then((hit) => {
    // Erreur réseau ou serveur : la copie locale si elle existe.
    const safe = net.then((r) => (r.ok || !hit ? r : hit)).catch(() => hit || fromCache(req));
    // Ouverture de l'appli sur un réseau lent : au bout de 3 s, la page locale.
    // Seulement pour la page : les modules suivent le réseau, pour ne jamais mélanger deux versions.
    if (!hit || req.mode !== 'navigate') return safe;
    return Promise.race([safe, new Promise((res) => setTimeout(() => res(hit), 3000))]);
  }));
});
