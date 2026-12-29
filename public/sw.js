// App shell: network first so a new deploy shows on the next open; the cache answers only when there is no signal.
const CACHE = 'runfast-shell-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('runfast-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.pathname.endsWith('/version.json')) return; // always the live one
  if (req.method !== 'GET' || (url.origin !== self.location.origin && !font)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (font) { const hit = await cache.match(req); if (hit) return hit; }
    try {
      const res = req.mode === 'navigate' ? await fetch(req.url, { cache: 'no-cache' }) : await fetch(req);
      if (res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch (err) {
      const hit = (await cache.match(req)) || (req.mode === 'navigate' ? await cache.match(new URL('./', self.location).href) : null);
      if (hit) return hit;
      throw err;
    }
  })());
});
