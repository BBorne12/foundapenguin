// Lets the admin app open with no signal, and shows its alerts. It's separate from the players' app
const FILES = 'admin-1', SHELL = ['./', 'admin.css', ...['main', 'api', 'screens', 'labels', 'colors'].map(f => `js/${f}.js`), ...['config', 'phone', 'map', 'penguins'].map(f => `../js/${f}.js`), '../icon-192.png', '../fonts/figtree-latin.woff2', '../fonts/fredoka-latin.woff2', ...('BarcodeDetector' in self ? [] : ['../vendor/jsqr.js'])];
self.addEventListener('install', e => e.waitUntil(caches.open(FILES).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('admin') && n !== FILES).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(FILES), key = e.request.mode === 'navigate' ? './' : e.request, had = await c.match(key, { ignoreSearch: true });
    const got = fetch(e.request).then(async r => { if (!r.ok) return had || r; const whole = new Response(await r.arrayBuffer(), { headers: r.headers }); c.put(key, whole.clone()).catch(() => {}); return whole; });
    if (!had) return got;
    return Promise.race([got.catch(() => had), new Promise(ok => setTimeout(() => ok(had), 2500))]);
  })());
});
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.title || 'Penguin admin', { body: m.body || 'Something happened. Open the app to see.', icon: m.icon || '../icon-192.png', tag: m.tag, data: { url: m.url || '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const at = new URL(e.notification.data?.url || '', self.registration.scope);
  if (!at.href.startsWith(self.registration.scope)) return;
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (open) try { await open.focus(); return open.postMessage({ open: at.search }); } catch {}
    return self.clients.openWindow(at.href);
  })());
});
