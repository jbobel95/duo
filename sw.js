// Service worker : l'app s'ouvre instantanément, même sans réseau.
// Stratégie « stale-while-revalidate » : on sert la version en cache tout de suite
// et on télécharge la nouvelle en arrière-plan (visible au lancement suivant).
// Les appels à api.github.com ne passent jamais par le cache.

const CACHE = 'duo-v29';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './sync.js',
  './nous.js',
  './jeux.js',
  './live.js',
  './dessin.js',
  './dessin.css',
  './bataille.js',
  './bataille.css',
  './blocus.js',
  './blocus.css',
  './paysville.js',
  './paysville.css',
  './duel.js',
  './duel.css',
  './gl3d.js',
  './air.js',
  './air.css',
  './course.js',
  './course.css',
  './party.js',
  './party.css',
  './party-cases.js', './party-ile.js', './party-espace-plan.js', './party-espace.js', './party-maison-plan.js', './party-maison.js',
  './party-anim.js',
  './party-heros.js',
  './minis.js',
  './mini-pluie.js',
  './mini-sumo.js',
  './mini-corde.js',
  './mini-compte.js',
  './mini-course.js',
  './mini-adresse.js',
  './mini-tete.js',
  './mini-face.js',
  './mini-ciel.js',
  './questions.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-64.png',
  './icons/badge-96.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/widget-iphone.js')) return; // toujours la dernière version, jamais la copie gardée

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = req.mode === 'navigate' ? './index.html' : req;
    const cached = await cache.match(key, { ignoreSearch: true });
    const network = fetch(req)
      .then(res => { if (res.ok) cache.put(key, res.clone()); return res; })
      .catch(() => null);
    if (cached) { e.waitUntil(network); return cached; }
    return (await network) || new Response('Hors ligne', { status: 503 });
  })());
});

// ------------------------------------------------------------------ notifications push
// Charge utile envoyée par la tâche GitHub : { title, body, tag, url, items? }
// Pour les courses, les articles des notifications successives sont regroupés en une seule.
// Duo ouvert à l'écran : pas de notification, l'app se met à jour et affiche la nouveauté elle-même.
// Safari (iPhone) exige quand même une notification à chaque push, sinon il coupe l'abonnement après 3 :
// on l'affiche sans bruit et on la retire aussitôt.
const STRICT = /AppleWebKit/.test(self.navigator.userAgent) && !/Chrome|Chromium|Android/.test(self.navigator.userAgent);
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let d = {};
    try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
    let body = d.body || '';
    if (d.items && d.tag) {
      const prev = await self.registration.getNotifications({ tag: d.tag });
      const old = prev[0]?.data?.items || [];
      const items = [...new Set([...old, ...d.items])];
      d.items = items;
      body = items.length > 6 ? items.slice(0, 6).join(', ') + ` et ${items.length - 6} autres` : items.join(', ');
    }
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.some(c => c.visibilityState === 'visible' && c.focused !== false)) {
      for (const c of wins) c.postMessage({ type: 'push' });
      if (!STRICT) return;
      await self.registration.showNotification(d.title || 'Duo', { body, tag: d.tag || 'duo', silent: true });
      for (const n of await self.registration.getNotifications()) n.close();
      return;
    }
    await self.registration.showNotification(d.title || 'Duo', {
      body,
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      tag: d.tag || 'duo',
      renotify: true,
      data: { url: d.url || './', tab: d.tab || null, items: d.items || null },
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { url = './', tab = null } = e.notification.data || {};
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of wins) {
      c.postMessage({ type: 'open', tab, url });
      if ('focus' in c) return c.focus();
    }
    return self.clients.openWindow(url);
  })());
});
