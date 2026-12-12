// Hadaf phone app: works fully offline. App files come from the cache first
// and are refreshed in the background; data never passes through here.
const CACHE = 'hadaf-v025cad7141';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'local-api.js', 'mode.js', 'icon.svg', 'manifest.webmanifest',
  'icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-180.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== 'hadaf-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.hostname === 'cdn.jsdelivr.net') { // the Vazirmatn font: keep it for offline use
    e.respondWith(caches.open('hadaf-fonts').then(async c => (await c.match(e.request)) ||
      fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; })));
    return;
  }
  if (u.origin !== location.origin) return; // GitHub API calls go straight to the network
  e.respondWith(caches.open(CACHE).then(async c => {
    const key = u.pathname.endsWith('/') ? './' : e.request;
    const hit = await c.match(key, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(key, r.clone()); return r; }).catch(() => null);
    return hit || (await net) || new Response('offline', { status: 503 });
  }));
});
