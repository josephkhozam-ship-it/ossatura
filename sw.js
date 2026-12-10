/* Ossatura — cache-first service worker, versioned cache */
const VERSION = 'oss-v0.2.2';
const FILES = ['./', 'index.html', 'styles.css', 'store.js', 'sync.js', 'app.js', 'content.js', 'content-a1.js', 'figs.js', 'engine.js', 'study.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('oss-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function heal() {                     // re-add any missing shell file while online
  try { const c = await caches.open(VERSION); for (const f of FILES) if (!(await c.match(f))) { const r = await fetch(f, { cache: 'reload' }); if (r.ok) await c.put(f, r); } } catch (_) {}
}
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;      // Firestore & external images: network
  if (req.mode === 'navigate') {
    e.respondWith(caches.open(VERSION).then(c => c.match('index.html')).then(r => r || fetch(req)));
    e.waitUntil(heal());                       // another app on this origin may have wiped our cache
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)); }
    return res;
  })));
});
