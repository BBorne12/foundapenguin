// The parts that touch the phone itself: where it is, its camera, its home screen, and the links that open the app.
const ua = navigator.userAgent;
export const kind = /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1) ? 'iphone' : 'android';
export const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/* ---------- where are we? ---------- */
let last = null;
// why it failed: 'denied' (turned off) or 'lost' (on, but no answer)
export const locate = (fresh = 60000) => last && Date.now() - last.time < fresh ? Promise.resolve(last) : new Promise((ok, no) => {
  if (!navigator.geolocation) return no('denied');
  // some phones never answer at all, so give up by ourselves. Longer while the person may still be reading the question
  let timer; const giveUp = ms => { clearTimeout(timer); timer = setTimeout(() => no('lost'), ms); };
  giveUp(60000);
  navigator.permissions?.query({ name: 'geolocation' }).then(p => p.state === 'granted' && giveUp(20000)).catch(() => {});
  navigator.geolocation.getCurrentPosition(
    p => ok(last = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy), time: Date.now() }),
    e => no(e.code === 1 ? 'denied' : 'lost'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
});

/* ---------- photos: from the camera or the phone's own album, made smaller, with the hidden location taken out ---------- */
// or one already on the phone, when pick is true
export const takePhoto = pick => new Promise((ok, no) => {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
  if (!pick) i.setAttribute('capture', 'environment');
  i.style.display = 'none';
  document.body.append(i); // some iPhones forget the answer if it isn't on the page
  i.onchange = async () => { i.remove(); try { ok(i.files[0] ? await shrink(i.files[0]) : null); } catch (e) { no(e); } };
  i.oncancel = () => { i.remove(); ok(null); };
  i.click();
});
// drawing it afresh keeps the picture and nothing else
export async function shrink(file, most = 1600) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url;
    await img.decode();
    const k = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .82));
    return { buf: await b.arrayBuffer(), url: URL.createObjectURL(b) };
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- links: new stickers, old stickers, shared pages ---------- */
const num = v => { const m = /^(?:penguin-)?(\d{1,6})$/i.exec((v || '').trim()); return m ? m[1].padStart(3, '0') : ''; };
export function readLink(url) {
  let u;
  try { u = new URL(url, location.href); } catch { return {}; }
  // a new sticker says /P/1204-ABCD2345, with nothing after a question mark, so its code can be bigger and tougher
  const q = u.searchParams, short = /\/p\/(\d{1,6})(?:-([a-z0-9]+))?\/?$/i.exec(u.pathname), id = num(q.get('id') || short?.[1]), back = num(q.get('returnId')), mine = num(q.get('viewer') || q.get('returnViewer'));
  return {
    see: num(q.get('see')),
    scan: id && { num: id, key: q.get('tag') || short?.[2] || '' },
    // the old app kept "whose phone this is" in the address. The key in it is as good as a scan
    old: back ? { num: back, key: q.get('returnTag') || '' } : mine ? { num: mine, key: q.get('vtag') || q.get('returnVtag') || '' } : null,
    go: ['find', 'have', 'home', 'fol', 'log', 'hide', 'gone'].includes(q.get('go')) ? q.get('go') : '',
    // from a notification or an email
    n: num(q.get('n')), stop: /^\d{1,15}$/.test(q.get('stop') || '') ? +q.get('stop') : 0, take: q.get('do') === 'remove',
    mail: /^[0-9a-f]{32}$/.test(q.get('mail') || '') ? { code: q.get('mail'), do: ['yes', 'stop'].includes(q.get('do')) ? q.get('do') : 'look' } : null,
    carry: q.get('carry') || '',
  };
}

/* ---------- reading a sticker inside the app ---------- */
export const canScan = () => !!navigator.mediaDevices?.getUserMedia;
// Android can read stickers by itself. iPhones can't, so they fetch a small reader the first time (vendor/jsqr.js)
let reader = null;
async function makeReader() {
  try { if ((await window.BarcodeDetector?.getSupportedFormats())?.includes('qr_code')) { const d = new BarcodeDetector({ formats: ['qr_code'] }); return async v => (await d.detect(v))[0]?.rawValue; } } catch {}
  if (!window.jsQR) await new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = new URL('../vendor/jsqr.js', import.meta.url); s.onload = ok; s.onerror = () => { s.remove(); no(); };
    document.head.append(s);
  });
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  let close = false;
  return v => { // the middle square: first all of it, then just the center for a sticker that's further away
    const all = Math.min(v.videoWidth, v.videoHeight), side = (close = !close) ? all : all / 2, n = c.width = c.height = Math.min(640, Math.round(side));
    if (!n) return '';
    g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, n, n);
    return jsQR(g.getImageData(0, 0, n, n).data, n, n, { inversionAttempts: 'dontInvert' })?.data;
  };
}
// phones can't focus up close, and the old stickers have small squares that blur easily. Zooming in lets people hold the phone further away
function sharpen(track) {
  try {
    const c = track.getCapabilities?.() || {}, set = [];
    if (c.focusMode?.includes('continuous')) set.push({ focusMode: 'continuous' });
    if (c.zoom?.max > 1) set.push({ zoom: Math.min(c.zoom.max, Math.max(1, c.zoom.min || 1) * 1.6) });
    if (set.length) track.applyConstraints({ advanced: set }).catch(() => {});
  } catch {}
}
// shows the camera in the box and calls found() with each sticker it reads, or slow() once if nothing reads for a while. Returns a way to stop
export function watch(video, found, failed, slow) {
  let on = true, stream = null, seen = '', when = 0;
  const stop = () => { on = false; stream?.getTracks().forEach(t => t.stop()); };
  (async () => {
    const ready = reader ? null : makeReader().then(r => { reader = r; }, () => 'reader');
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }); } catch { return on && failed('camera'); }
    if (!on) return stop();
    sharpen(stream.getVideoTracks()[0]);
    video.srcObject = stream;
    await video.play().catch(() => {});
    if (await ready) { if (on) failed('reader'); return stop(); }
    let tip = Date.now() + 6000;
    while (on) {
      try {
        const t = await reader(video);
        if (t) tip = 0; else if (on && tip && Date.now() > tip) { tip = 0; slow?.(); }
        // the same sticker counts again after a few seconds, for a second try
        if (t && on && (t !== seen || Date.now() - when > 4000)) { seen = t; await found(readLink(t).scan || null); when = Date.now(); }
      } catch (e) { console.error(e); }
      await new Promise(r => setTimeout(r, 200));
    }
  })();
  return stop;
}

/* ---------- notifications ---------- */
export const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; } };
// the small browsers inside other apps don't allow notifications
const insideApp = /FBAN|FBAV|FB_IAB|Instagram|Snapchat|TikTok|musical_ly|BytedanceWebview|Line\/|Twitter|Pinterest|LinkedInApp|; wv\)/i.test(ua);
// 'yes', or what's in the way
export const canNotify = () => insideApp && !installed() ? 'inside' : kind === 'iphone' && !installed() ? 'install'
  : !('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) ? 'no' : Notification.permission === 'denied' ? 'blocked' : 'yes';
const helper = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(Error('not ready')), 8000))]);
const plainKey = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const parts = s => { const j = s.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }; };
export async function subscribe(key) { // call this straight from a tap, or phones refuse
  if (await Notification.requestPermission() !== 'granted') throw Error('said no');
  const m = (await helper()).pushManager;
  let s = await m.getSubscription();
  if (s?.options?.applicationServerKey && plainKey(s.options.applicationServerKey) !== key) { await s.unsubscribe(); s = null; }
  return parts(s || await m.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
}
export async function subscribed() { if (canNotify() !== 'yes' || Notification.permission !== 'granted') return null; const s = await (await helper()).pushManager.getSubscription(); return s && parts(s); }
export async function unsubscribe() { try { await (await (await helper()).pushManager.getSubscription())?.unsubscribe(); } catch {} }
export const fingerprint = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);

/* ---------- the home screen ---------- */
let offer = null; // Android tells us when it can install
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; });
export const canInstall = () => !!offer;
export async function install() { if (!offer) return false; const o = offer; offer = null; o.prompt(); return (await o.userChoice).outcome === 'accepted'; }

export async function copy(text) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }
export async function share(title, url) {
  if (navigator.share) try { await navigator.share({ title, url }); return ''; } catch (e) { if (e.name === 'AbortError') return ''; }
  return await copy(url) ? 'Link copied' : url;
}
