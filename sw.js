// Home phone app: lets the page open with no signal. Always tries the internet first (so updates arrive at once),
// and uses the saved copy only when there is no connection or it takes more than 4 seconds.
const CACHE = 'home-v3';
const FILES = ['./', './manifest.json', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;   // the data (cloud) is never cached here
  const key = req.mode === 'navigate' ? './' : req;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = (req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache' }) : fetch(req)).then(r => { if (r.ok) cache.put(key, r.clone()); return r; });
    const slow = new Promise(res => setTimeout(res, 4000));
    try {
      const r = await Promise.race([net, slow.then(() => null)]);
      if (r) return r;
      return (await cache.match(key, { ignoreSearch: true })) || await net;
    } catch (err) {
      const hit = await cache.match(key, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
// Reminders sent by the cloud: shown even when the app is closed. A tap opens the right screen.
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch (_) { /* show something anyway */ }
  e.waitUntil(self.registration.showNotification(m.title || 'Home App', { body: m.body || '', tag: m.tag || 'home', renotify: true, icon: 'icon-192.png?v=2', data: { go: m.go || 'today' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const go = (e.notification.data || {}).go || 'today';
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find(c => c.url.startsWith(self.registration.scope));
    if (open) { open.postMessage({ go }); return open.focus(); }
    return self.clients.openWindow('./?go=' + go);
  })());
});
