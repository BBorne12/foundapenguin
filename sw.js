// Lets the app open with no signal. Fresh files when we can get them quickly, saved ones when we can't.
const FILES = 'files-1', PHOTOS = 'photos-1', SHELL = ['./', 'style.css', 'js/config.js', 'js/start.js', ...['main', 'store', 'api', 'data', 'phone', 'art', 'map', 'screens', 'penguins'].map(f => `js/${f}.js`), ...['finder', 'scan', 'admin'].flatMap(f => [`${f}.html`, `js/${f}.js`]), 'icon-192.png', 'icon-180.png', 'fonts/figtree-latin.woff2', 'fonts/fredoka-latin.woff2',
  ...('BarcodeDetector' in self ? [] : ['vendor/jsqr.js'])]; // iPhones can't read stickers by themselves
self.addEventListener('install', e => e.waitUntil(caches.open(FILES).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => !n.startsWith('admin') && ![FILES, PHOTOS].includes(n)).map(n => caches.delete(n)))).then(() => self.clients.claim())));

const ROOT = new URL(self.registration.scope).pathname, HOME = [ROOT, ROOT + 'index.html'];
let slowUntil = 0; // after one slow answer, stop waiting for the rest
async function fresh(q) {
  const c = await caches.open(FILES), key = q.mode === 'navigate' && HOME.includes(new URL(q.url).pathname) ? './' : q, had = await c.match(key, { ignoreSearch: true });
  // wait for all of it: with a weak signal, a file can start arriving and never finish
  const got = fetch(q).then(async r => { if (!r.ok) return had || r; const whole = new Response(await r.arrayBuffer(), { headers: r.headers }); c.put(key, whole.clone()).catch(() => {}); return whole; });
  if (!had) return got;
  got.catch(() => {});
  if (Date.now() < slowUntil) return had;
  return Promise.race([got.catch(() => had), new Promise(ok => setTimeout(() => { slowUntil = Date.now() + 20000; ok(had); }, 2500))]);
}
async function photo(q) {
  const c = await caches.open(PHOTOS), had = await c.match(q.url);
  if (had) return had;
  const r = await fetch(q.url, { mode: 'cors', credentials: 'omit' });
  if (r.ok) c.put(q.url, r.clone()).then(async () => { const k = await c.keys(); if (k.length > 120) k.slice(0, k.length - 120).forEach(x => c.delete(x)); }).catch(() => {});
  return r;
}
/* ---------- notifications ---------- */
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(m.title || 'Found a Penguin', { body: m.body || 'There’s news from the penguins.', icon: m.icon || 'icon-192.png', tag: m.tag, data: { url: m.url || '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const at = new URL(e.notification.data?.url || '', self.registration.scope);
  if (!at.href.startsWith(self.registration.scope)) return;
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (open) try { await open.focus(); return open.postMessage({ open: at.href }); } catch {}
    return self.clients.openWindow(at.href);
  })());
});
/* ---------- files ---------- */
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || (u.origin === location.origin && u.pathname.startsWith(ROOT + 'admin/'))) return; // Ben's admin app looks after itself
  // a new sticker, scanned with the phone's own camera. This way it opens with no signal too
  const sticker = e.request.mode === 'navigate' && /^p\/(\d{1,6})(?:-([a-z0-9]+))?\/?$/i.exec(u.pathname.slice(ROOT.length));
  if (sticker) return e.respondWith(Response.redirect(`${self.registration.scope}?id=${sticker[1]}${sticker[2] ? '&tag=' + sticker[2] : ''}`));
  if (u.origin === location.origin) e.respondWith(fresh(e.request));
  else if (u.pathname.startsWith('/storage/v1/object/public/')) e.respondWith(photo(e.request));
});
