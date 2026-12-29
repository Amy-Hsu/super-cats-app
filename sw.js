/* Super Cats: keeps a copy of the page on the device, so it opens without internet.
   Only this app's own files are stored.
   The build replaces a version, so phones and tablets pick up the new files after an update. */
const CACHE = 'super-cats-310ea652e342';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
// Only this app's own old copies are removed: other apps at the same address keep theirs.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('super-cats-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

/* The page: the newest copy when the internet answers within 4 seconds, otherwise the stored one. */
async function page(e) {
  const c = await caches.open(CACHE), stored = await c.match('./index.html');
  const net = fetch(e.request.url, { cache: 'no-cache' }).then(async res => {
    if (!res.ok) return null;
    if (res.redirected) return Response.redirect(res.url);
    await Promise.all([c.put('./index.html', res.clone()), c.put('./', res.clone())]);
    return res;
  }).catch(() => null);
  if (!stored) return (await net) || Response.error();
  const first = await Promise.race([net, new Promise(r => setTimeout(() => r(null), 4000))]);
  if (first) return first;
  e.waitUntil(net);
  return stored;
}
/* Everything else: the stored copy at once, refreshed in the background. */
async function asset(e) {
  const c = await caches.open(CACHE), hit = await c.match(e.request);
  const net = fetch(e.request).then(res => { if (res && res.ok) c.put(e.request, res.clone()); return res; }).catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  return (await net) || Response.error();
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(req.mode === 'navigate' ? page(e) : asset(e));
});
