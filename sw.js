// Opens with no signal, and opens fast with bad signal: the page is asked for first, but only for 3 seconds.
// Everything the page needs is saved with it, so a saved page always has its own scripts.
const CACHE = 'runfast-shell-v2', HOME = new URL('./', self.location).href;
const parts = (html) => [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => new URL(m[1], HOME).href);
async function keep(res) {
  const cache = await caches.open(CACHE), need = parts(await res.clone().text());
  if (!need.some((u) => u.includes('/assets/'))) return; // a wifi sign-in page, not the app
  for (const u of need) if (!(await cache.match(u))) await cache.add(u);
  await cache.put(HOME, res);
  for (const k of await cache.keys()) if (k.url.includes('/assets/') && !need.includes(k.url)) await cache.delete(k);
}
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(fetch(HOME, { cache: 'no-cache' }).then((r) => r.ok && keep(r)).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('runfast-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url), font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (req.method !== 'GET' || req.cache === 'no-store' || (url.origin !== self.location.origin && !font)) return;
  if (req.mode === 'navigate') {
    const live = fetch(HOME, { cache: 'no-cache' });
    e.waitUntil(live.then((r) => r.ok && keep(r.clone())).catch(() => {}));
    e.respondWith((async () => {
      const hit = await (await caches.open(CACHE)).match(HOME);
      if (!hit) return live;
      const slow = new Promise((go) => setTimeout(go, 3000, hit));
      return Promise.race([live.then((r) => (r.ok ? r : hit), () => hit), slow]);
    })());
    return;
  }
  e.respondWith((async () => { // scripts, fonts and the coach's voice never change under the same name; icons and the rest do
    const cache = await caches.open(CACHE), hit = await cache.match(req);
    if (hit && (font || url.pathname.includes('/assets/') || url.pathname.includes('/voice/'))) return hit;
    try { const res = await fetch(req); if (res.ok) cache.put(req, res.clone()).catch(() => {}); return res; } catch (err) { if (hit) return hit; throw err; }
  })());
});
