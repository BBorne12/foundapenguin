// The admin app: what every button does, and moving between screens.
import { rpc, signIn, signOut, signedIn, upload, secretFile, placeName, tidy, No, Later, SignIn } from './api.js';
import { S, D, V, maker, drawStyles, pengList, range, goodQty, justNow, spots, spotCard, look, autoName, twin, address, name } from './screens.js';
import { STYLES, PAINT, pengArt, learnStyles, esc } from '../../js/penguins.js';
import * as phone from '../../js/phone.js';
import { makeMap } from '../../js/map.js';
import { FILAMENT, guess, sample, hex } from './colors.js';
import { LAYOUT, drawLabel } from './labels.js';

const $ = q => document.querySelector(q), m = $('#m'), nav = $('nav'), add = (tag, o, to) => to.appendChild(Object.assign(document.createElement(tag), o)), view = $('#view') || add('dialog', { id: 'view' }, document.body), game = $('#game') || add('a', { id: 'game', className: 'sec', textContent: 'Go to the game' }, $('#app')), val = id => $('#' + id).value.trim();
const NAV = [['today', 'Today'], ['scan', 'Scan'], ['penguins', 'Penguins'], ['labels', 'Labels'], ['styles', 'Styles']];
const TAB = { report: 'today', done: 'today', inbox: 'today', letter: 'today', places: 'today', photos: 'today', ready: 'labels', make: 'styles', photo: 'styles' };
nav.innerHTML = '<b>Penguin admin</b>' + NAV.map(([v, t]) => `<button data-go="${v}">${t}</button>`).join('');

/* ---------- getting things ---------- */
const ASK = {
  home: async () => { const h = await rpc('home'); const s = await Promise.race([phone.subscribed().catch(() => null), new Promise(ok => setTimeout(ok, 1500, null))]); h.here = !!s && h.phones.includes(await phone.fingerprint(s.endpoint)); return h; },
  feed: async () => { const l = await rpc('activity', { p_kind: S.feed || null }); D.feedMore = l.length === 30; return l; },
  photos: async () => { const l = await rpc('photos', { p_limit: Math.min(100, Math.max(24, D.photos?.length || 0)) }); D.photosMore = l.length >= 24; return l; },
  reports: () => rpc('reports'), letters: () => rpc('letters'), penguins: () => rpc('penguins'), page: () => rpc('page', { p_num: S.num }), hides: () => rpc('hides'), places: () => rpc('places'),
  styles: async () => {
    const s = await rpc('styles');
    for (const p of s.paints) FILAMENT[p.id] = p.name;
    learnStyles({ paints: s.paints, styles: s.styles.filter(x => x.look).map(x => ({ name: x.name, ...x.look })) }); drawStyles();
    return s;
  },
};
const WANT = { today: ['home', 'feed', 'styles'], report: ['reports'], done: ['reports'], inbox: ['letters'], letter: ['letters'], places: ['places'], photos: ['photos'], labels: ['home', 'styles'], styles: ['styles'], make: ['styles'] };
const wanted = () => S.v === 'scan' ? S.mode === 'map' ? ['hides', 'styles'] : ['styles'] : S.v === 'penguins' ? S.num ? ['page', 'styles'] : ['penguins', 'styles'] : WANT[S.v] || [];
let turn = 0;
async function load(keys = wanted()) {
  const mine = ++turn;
  try {
    await Promise.all(keys.map(async k => { const feed = S.feed, num = S.num, v = await ASK[k](); if ((k === 'feed' && feed !== S.feed) || (k === 'page' && num !== S.num)) return; D[k] = v; }));
    if (mine === turn) draw(true, true);
  } catch (e) { if (mine === turn) trouble(e); }
}

/* ---------- showing things ---------- */
let stopCamera = null, map = null, held = null; // held: what Undo would do
function draw(stay, news) {
  // don't wipe out something half typed when fresh news arrives
  const typing = news && document.activeElement?.closest?.('#m input, #m select') ? document.activeElement : null, kept = typing && [...m.querySelectorAll('input:not([type=checkbox]):not([type=file]):not([type=color])')].filter(i => i.id).map(i => [i.id, i.value]), sel = typing?.type === 'text' || typing?.type === 'search' ? typing.selectionStart : null;
  const view = map?.view(); map?.stop(); map = null;
  const cam = stopCamera && S.v === 'scan' && S.mode !== 'map' && $('#cam');
  if (!cam) { stopCamera?.(); stopCamera = null; }
  m.innerHTML = V[S.v]();
  if (cam && $('#cam')) { $('#cam').replaceWith(cam); cam.play().catch(() => {}); } else if (cam) { stopCamera(); stopCamera = null; }
  if (kept) { kept.forEach(([id, v]) => { const e = document.getElementById(id); if (e) e.value = v; }); const e = typing.id && document.getElementById(typing.id); if (e) { e.focus({ preventScroll: true }); if (sel !== null) e.setSelectionRange(sel, sel); } }
  nav.hidden = S.v === 'signin'; game.hidden = S.v === 'signin'; game.href = '../' + (S.v === 'penguins' && S.num ? '?see=' + S.num : ''); $('#app').classList.toggle('out', S.v === 'signin');
  nav.querySelectorAll('button').forEach(b => b.dataset.go === (TAB[S.v] || S.v) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if ($('#map')) map = makeMap($('#map'), { items: spots(), nameOf: num => { const x = D.hides.find(h => h.num === num); return name(x || { num }); }, card: spotCard, detail: x => x, load: async () => {}, view, you: S.near && [S.near.lng, S.near.lat] });
  if ($('#cam') && !stopCamera) stopCamera = phone.watch($('#cam'), scanned, why => camSay(why === 'reader' ? 'The scanner couldn’t load. Check your signal, then come back to this page.' : 'The camera is off. Check that this app is allowed to use it.'), () => camSay('Move back a little and hold still'));
  if (S.v === 'make') paintPhoto();
  if (!stay) { scrollTo(0, 0); m.focus({ preventScroll: true }); }
}
const camSay = t => { const e = $('#camsay'); if (e) e.textContent = t; };
function tell(t, { bad = false, undo = null } = {}) { S.msg = t; S.bad = bad; held = undo; S.undo = !!undo; }
const quiet = () => { S.msg = ''; S.undo = false; held = null; };
const WHY = { changed_since: 'Something has happened to it since, so that can’t be done.', unknown: 'That penguin isn’t in your records.', key: 'That sticker’s code doesn’t match its number.', same_name: 'You already have a style with that name.', in_use: 'Some penguins have that style, so it can’t be removed.', bad_name: 'That name won’t work. Use 24 letters or fewer.', no_place: 'That isn’t a real place on the map.', bad_push: 'This browser’s alerts aren’t supported.' };
function trouble(e) {
  if (e instanceof SignIn || e?.message === 'not_admin') {
    if (e?.message === 'not_admin') signOut();
    for (const k in D) delete D[k];
    S.v = 'signin'; tell(e?.message === 'not_admin' ? 'That login isn’t the admin’s.' : 'Please sign in again.', { bad: true });
    return draw();
  }
  if (!(e instanceof No || e instanceof Later)) console.error(e);
  tell(e instanceof Later ? e.message === 'signal' ? 'No signal, so that didn’t go through. Try again in a moment.' : 'The server is having trouble. Try again in a minute.' : WHY[e?.message] || 'That didn’t work. Try again.', { bad: true });
  draw(true); if (scrollY > 0) $('.toast')?.scrollIntoView({ block: 'center' });
}
const where = () => ({ v: S.v, num: S.num, id: S.id });
function go(v, more = {}, how = 'push') {
  if (view.open) view.close();
  if (v !== 'penguins') more = { num: '', ...more };
  Object.assign(S, { v, more: 20, shown: 60 }, more);
  if (v === 'make' && !more.keep) S.k = maker(), picture = null;
  if (v === 'penguins' && S.num && D.page?.num !== S.num) D.page = null;
  if (how) history[how + 'State'](where(), '');
  draw(); if (v !== 'signin') load();
}
addEventListener('popstate', e => { if (skip) { skip = false; return; } if (view.open) return view.close(); if (!signedIn()) return; quiet(); const s = e.state || { v: 'today', num: '', id: 0 }; go(['ready', 'photo', 'signin'].includes(s.v) && !(s.v === 'ready' && S.made) ? 'today' : s.v, { num: s.num, id: s.id }, ''); });
/* ---------- a photo, full screen ---------- */
let pics = [], pi = 0, opener = null, skip = false;
function drawPic() {
  const x = pics[pi], more = pics.length > 1;
  view.innerHTML = `<button class="x" data-do="shut" aria-label="Close photo">×</button><img src="${esc(x.src)}" alt="${esc(x.alt)}"><div class="info"><p>${x.words}</p>${more ? `<div class="row"><button class="sec" data-do="turn" data-v="-1" ${pi ? '' : 'disabled'}>Previous</button><button class="sec" data-do="turn" data-v="1" ${pi < pics.length - 1 ? '' : 'disabled'}>Next</button></div>` : ''}</div>`;
}
const turnPic = d => { if (pics[pi + d]) { pi += d; drawPic(); } };
view.addEventListener('keydown', e => { if (e.key === 'ArrowRight') turnPic(1); if (e.key === 'ArrowLeft') turnPic(-1); });
{ let x0 = null; view.addEventListener('pointerdown', e => { x0 = e.isPrimary ? e.clientX : null; }); view.addEventListener('pointerup', e => { if (x0 !== null && !(visualViewport?.scale > 1.05) && Math.abs(e.clientX - x0) > 50) turnPic(e.clientX < x0 ? 1 : -1); x0 = null; }); view.addEventListener('pointercancel', () => { x0 = null; }); }
view.addEventListener('close', () => { view.innerHTML = ''; opener?.focus({ preventScroll: true }); if (history.state?.pic) { skip = true; history.back(); } }); // the phone's Back button closes it too
const again = async (...keys) => { await load(keys.length ? keys : undefined); };

/* ---------- scanning ---------- */
const QUEUE = 'penguin-hides';
let queue = []; try { queue = JSON.parse(localStorage.getItem(QUEUE)) || []; } catch {}
const keepQueue = () => { try { localStorage.setItem(QUEUE, JSON.stringify(queue)); } catch {} };
S.scans = queue.map(h => ({ num: h.num, client: h.client, text: 'Hidden. Waiting for signal' })).reverse();
const drawJust = () => { const e = $('#just'); if (e) e.innerHTML = justNow(); };
let flushing = null;
const flush = () => flushing ||= (async () => {
  for (const h of [...queue]) {
    const x = S.scans.find(s => s.client === h.client), done = () => { queue = queue.filter(q => q !== h); keepQueue(); };
    try {
      const r = await rpc('hide', { p_client: h.client, p_num: h.num, p_key: h.key, p_lat: h.lat, p_lng: h.lng, p_accuracy: h.accuracy, p_at: h.at }); done();
      if (h.gone) await rpc('unhide', { p_id: r.id });
      else { if (x) Object.assign(x, r, { text: 'Hidden here' }); placeName(h.lat, h.lng).then(p => { if (p && x) { x.text = `Hidden ${/^Near /.test(p.city) ? 'n' + esc(p.city).slice(1) : 'in ' + esc(p.city)}`; drawJust(); } }); }
    } catch (e) {
      if (e instanceof Later) break;
      if (e instanceof SignIn || e.message === 'not_admin') { trouble(e); break; }
      done(); if (x) { x.text = 'Not hidden. ' + (WHY[e.message] || 'That didn’t work. Scan it again.'); x.failed = true; } h.why = e.message;
    }
    drawJust();
  }
})().finally(() => { flushing = null; });
addEventListener('online', () => queue.length && flush()); setInterval(() => queue.length && signedIn() && navigator.onLine && flush(), 30000);

async function scanned(s) {
  if (!s) return camSay('That isn’t one of our stickers');
  const num = s.num, done = S.scans.find(x => x.num === num && x.mode === S.mode && !x.failed && Date.now() - x.when < 6e5);
  if (S.mode === 'hide') {
    if (done) return camSay(`Penguin ${num} is already hidden here`);
    camSay(`Penguin ${num}. Finding where you are…`);
    let p; try { p = await phone.locate(15000); } catch (e) { return camSay(e === 'denied' ? 'Turn on location for this app, then scan it again.' : 'Your phone couldn’t tell where you are. Move somewhere open and scan it again.'); }
    if (S.v !== 'scan' || S.mode !== 'hide') return;
    const h = { client: crypto.randomUUID(), num, key: s.key, lat: p.lat, lng: p.lng, accuracy: p.accuracy, at: new Date().toISOString() }, x = { num, client: h.client, mode: 'hide', when: Date.now(), text: 'Saved on this phone. It’ll send when you have signal' };
    queue.push(h); keepQueue(); S.scans.unshift(x); drawJust(); await flushing; await flush();
    navigator.vibrate?.(60);
    return camSay(x.failed ? `${name(x)}: ${WHY[h.why] || 'that didn’t work. Scan it again.'}` : `${name(x)} is hidden here.${p.accuracy > 100 ? ' Your phone is only sure to within a few streets, so check the map later.' : ''}`);
  }
  if (!S.style) return camSay('Choose a style first');
  if (done && done.set === S.style) return camSay(`Penguin ${num} already has it`);
  try {
    const st = D.styles.styles.find(x => x.id === S.style), r = await rpc('style', { p_num: num, p_style: S.style });
    S.scans.unshift({ num, mode: 'style', when: Date.now(), set: S.style, was: r.was, style: st.name, text: `Style set to ${esc(st.name)}` }); drawJust(); navigator.vibrate?.(60); camSay(`Penguin ${num} is ${st.name}`);
  } catch (e) { if (e instanceof SignIn || e.message === 'not_admin') return trouble(e); camSay(e instanceof Later ? 'No signal. Scan it again in a moment.' : `Penguin ${num}: ${WHY[e.message] || 'that didn’t work.'}`); }
}

/* ---------- labels ---------- */
async function build(list, again) {
  if (S.made?.url) URL.revokeObjectURL(S.made.url);
  const mine = S.made = { list, again, url: '', blob: null }; go('ready');
  await new Promise(ok => setTimeout(ok, 30));
  const c = document.createElement('canvas'), w = LAYOUT[S.shape].w, z = list.length > 10 ? Math.min(.5, 60000 / (w * list.length)) : 1;
  c.width = Math.round(w * list.length * z); c.height = Math.round(1200 * z);
  try { const x = c.getContext('2d'); list.forEach((l, i) => drawLabel(x, Math.round(i * w * z), +l.num, address(l), S.shape, z)); mine.blob = await new Promise(ok => c.toBlob(ok, 'image/png')); } catch (e) { console.error(e); }
  if (mine.blob) mine.url = URL.createObjectURL(mine.blob); else mine.fail = true;
  if (S.made === mine && S.v === 'ready') draw(true);
}

/* ---------- making a style ---------- */
let picture = null;
function paintPhoto() { const c = $('#cv'); if (!c || !picture) return null; const x = c.getContext('2d', { willReadFrequently: true }), s = Math.min(picture.width, picture.height); x.drawImage(picture, (picture.width - s) / 2, (picture.height - s) / 2, s, s, 0, 0, 300, 300); return x; }
async function usePhoto(file) {
  const i = new Image(); let p;
  try { p = await phone.shrink(file, 1000); i.src = p.url; await i.decode(); } catch { const e = $('#serr'); e.hidden = false; e.textContent = 'That photo wouldn’t open. Try a JPG or PNG.'; return; }
  picture = i; const k = S.k; k.photo = new Blob([p.buf], { type: 'image/jpeg' }); k.has = true;
  const x = paintPhoto(); k.g = guess(x, 300); k.one = false; for (const a in k.pick) k.pick[a] = k.g[a].top[0]; draw(true);
}
// the small picture that emails and notifications use, like the ones in ../birds
async function smallPicture(s) {
  const i = new Image(), c = document.createElement('canvas'); c.width = c.height = 192;
  i.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="-20 -14 240 234"><rect x="-20" y="-14" width="240" height="234" fill="#1d6273"/>${pengArt(s, 'x')}</svg>`); await i.decode();
  c.getContext('2d').drawImage(i, 0, 0, 192, 192); return new Promise(ok => c.toBlob(ok, 'image/png'));
}
const paintOut = f => { const [c, finish, e] = PAINT[f]; return { id: f, name: FILAMENT[f], finish: finish || 'plain', colors: e || [c] }; };
const send = async (...a) => { try { await upload(...a); } catch (e) { if (!/exist/i.test(e.message)) throw e; } }; // it arrived the first time

/* ---------- buttons ---------- */
const spotOf = id => D.hides.find(x => x.id === +id);
const undoing = fn => async () => { await fn(); tell('Undone.'); };
const DO = {
  back() { history.length > 1 && history.state && history.state.v !== 'today' ? history.back() : go('today', {}, 'replace'); },
  async undo() { const f = held; quiet(); if (f) { await f(); await again(); } },
  async signout() { const s = await phone.subscribed().catch(() => null); if (s) await rpc('phone_off', { p_endpoint: s.endpoint }).catch(() => {}); await phone.unsubscribe(); await signOut(); ben(false); for (const k in D) delete D[k]; S.scans = []; tell('You’re signed out.'); go('signin', {}, 'replace'); },
  skipplain(b) { let no = {}; try { no = JSON.parse(localStorage.getItem('penguin-skip')) || {}; } catch {} no[b.dataset.v] = b.dataset.at; localStorage.setItem('penguin-skip', JSON.stringify(no)); draw(true); },
  peng(b) { go('penguins', { num: b.dataset.v }); },
  // today
  async older() { const l = await rpc('activity', { p_kind: S.feed || null, p_before: D.feed.at(-1).at }); D.feed.push(...l); D.feedMore = l.length === 30; draw(true); },
  async olderpics() { const l = await rpc('photos', { p_before: D.photos.at(-1).at, p_limit: 24 }); D.photos.push(...l); D.photosMore = l.length === 24; draw(true); },
  async stray(b) { const x = D.home.strays[b.dataset.i]; await rpc('stray', { p_num: x.num, p_key: x.key, p_add: !!b.dataset.v }); tell(b.dataset.v ? `Penguin ${x.num} is added. Its sticker works now.` : 'Ignored.'); await again('home'); },
  async alertson() { let s; try { s = await phone.subscribe(window.PENGUINS.push); } catch (e) { tell(Notification.permission === 'denied' ? 'Alerts are blocked for this app. Allow notifications in your device’s settings.' : 'Alerts couldn’t be turned on. Try again.', { bad: true }); return draw(true); } await rpc('phone', { p_push: s, p_tz: phone.zone() }); tell('Alerts are on for this device.'); await again('home'); },
  async alertsoff() { const s = await phone.subscribed(); if (s) await rpc('phone_off', { p_endpoint: s.endpoint }); await phone.unsubscribe(); tell('Alerts are off on this device.'); await again('home'); },
  async alerttest() { const s = await phone.subscribed(); await rpc('test_alert', { p_endpoint: s.endpoint }); tell('A test is on its way. It can take a minute.'); draw(true); },
  // reports
  async decide(b) {
    const x = D.reports.open[0], v = b.dataset.v, nm = v === 'rename' ? val('rn') : null, K = { photo: 'Photo', note: 'Note', hint: 'Hint', name: 'Name' }[x.kind];
    if (v === 'rename' && !nm) { $('#rerr').hidden = false; return; }
    await rpc('decide', { p_kind: x.kind, p_num: x.num, p_entry: x.entry, p_hide: x.hide, p_do: v, p_name: nm });
    D.reports = await rpc('reports'); const id = D.reports.done[0]?.id;
    tell({ hide: `${K} hidden. Players can’t see it.`, keep: `${K} kept.`, rename: 'Name changed.', unname: 'Name removed. The next finder can choose one.' }[v], { undo: undoing(() => rpc('undecide', { p_id: id })) });
    if (D.reports.open.length) draw(); else go('today', {}, 'replace');
  },
  async reopen(b) { await rpc('undecide', { p_id: +b.dataset.id }); tell('Undone. It’s back in your reports.'); await again(); },
  // messages
  async reply(b) { rpc('letter', { p_id: +b.dataset.id, p_do: 'replied' }).then(() => again()).catch(trouble); return 'link'; },
  async unread(b) { await rpc('letter', { p_id: +b.dataset.id, p_do: 'new' }); tell('Marked as new.'); go('inbox', {}, 'replace'); },
  async bin(b) { const id = +b.dataset.id; await rpc('letter', { p_id: id, p_do: 'delete' }); tell('Message deleted.', { undo: async () => { await rpc('letter', { p_id: id, p_do: 'back' }); tell('Message is back.'); } }); go('inbox', {}, 'replace'); },
  // scanning and the hiding map
  async unscan(b) {
    const x = S.scans[b.dataset.v], h = queue.find(q => q.client === x.client);
    if (x.mode === 'style') await rpc('style', { p_num: x.num, p_style: x.was });
    else if (h) { if (flushing) { h.gone = true; await flushing; } queue = queue.filter(q => q !== h); keepQueue(); if (x.id) await rpc('unhide', { p_id: x.id }); }
    else if (x.id) await rpc('unhide', { p_id: x.id });
    S.scans.splice(S.scans.indexOf(x), 1); drawJust(); camSay(x.failed ? 'Point the camera at a sticker' : `Undone for ${name(x)}`);
  },
  // a photo, full screen
  pic(b) { const l = [...m.querySelectorAll('[data-do=pic]')]; pics = l.map(x => ({ src: x.querySelector('img').src, alt: x.querySelector('img').alt, words: x.dataset.words ? esc(x.dataset.words) : '' })); pi = l.indexOf(b); opener = b; drawPic(); history.pushState({ ...where(), pic: true }, ''); view.showModal(); },
  shut() { view.close(); }, turn(b) { turnPic(+b.dataset.v); },
  show(b) { map?.show(+b.dataset.id); $('#map').scrollIntoView({ block: 'center', behavior: 'smooth' }); },
  async spot(b) {
    const x = spotOf(b.dataset.id), v = b.dataset.v, r = await rpc('spot', { p_id: x.id, p_do: v });
    tell({ there: `${esc(name(x))} is still there.`, found: `${esc(name(x))} is marked as found.`, missing: `${esc(name(x))} is marked as missing. If someone scans it, it comes back by itself.` }[v], { undo: undoing(() => rpc('spot', { p_id: x.id, p_do: r.was })) }); await again();
  },
  async move(b) {
    const x = spotOf(b.dataset.id); let p; try { p = await phone.locate(15000); } catch (e) { tell(e === 'denied' ? 'Turn on location for this app first.' : 'Your phone couldn’t tell where you are. Try again somewhere open.', { bad: true }); return draw(true); }
    const r = await rpc('spot', { p_id: x.id, p_do: 'move', p_lat: p.lat, p_lng: p.lng, p_accuracy: p.accuracy }); await placeName(p.lat, p.lng);
    tell(`${esc(name(x))} is moved to where you are now.`, { undo: undoing(() => rpc('spot', { p_id: x.id, p_do: 'move', p_lat: r.lat, p_lng: r.lng, p_accuracy: r.accuracy })) }); await again();
  },
  async nearest() { if (!S.near_on) try { S.near = await phone.locate(); } catch { tell('Your phone couldn’t tell where you are.', { bad: true }); return draw(true); } S.near_on = !S.near_on; S.more = 20; draw(true); },
  more() { S.more += 30; draw(true); }, shown() { S.shown += 100; $('#plist').innerHTML = pengList(); },
  // one penguin
  async rename() { const old = D.page.name, r = await rpc('name', { p_num: S.num, p_name: val('pn') }), num = S.num; tell(r.name ? 'Name saved.' : 'Name removed.', { undo: undoing(() => rpc('name', { p_num: num, p_name: old || '' })) }); $('#pn').blur(); await again('page'); },
  async toggle(b) { const { what, id, v } = b.dataset; await rpc('show', { p_what: what, p_id: +id, p_on: !!v }); const w = { stop: 'stop', photo: 'photo', hint: S.v === 'photos' ? 'photo and its hint' : 'hint' }[what]; tell(v ? `Players can see that ${w} again.` : `${w[0].toUpperCase() + w.slice(1)} hidden. You can show it again any time.`); if (S.v !== 'photos') return again('page'); D.photos.filter(x => x.what === what && x.id === +id).forEach(x => { x.hidden = !v; }); draw(true); },
  async again1() { S.lab = 'again'; S.from = S.to = +S.num; build(await rpc('labels', { p_from: +S.num, p_to: +S.num }), true); },
  // labels
  async make() { if (!goodQty()) { $('#lerr').hidden = false; return; } const r = await rpc('make', { p_count: S.qty, p_style: S.labStyle || null }); build(await rpc('labels', { p_from: r.from, p_to: r.to }), false); },
  async reprint() { const a = +val('fr'), b = +val('to'); if (!(a >= 1 && b >= a && b - a < 100)) { $('#lerr').hidden = false; return; } const l = await rpc('labels', { p_from: a, p_to: b }); if (!l.length) { $('#lerr').hidden = false; return; } S.from = a; S.to = b; const no = Array.from({ length: b - a + 1 }, (_, i) => a + i).filter(i => !l.some(x => +x.num === i)); if (no.length) tell(`Left out, because ${no.length === 1 ? 'it isn’t' : 'they aren’t'} in your records: ${no.join(', ')}.`, { bad: true }); build(l, true); },
  copy() { const no = () => { $('#cmsg').textContent = 'Copying is blocked here. Right-click the labels and choose Copy image. On a phone, press and hold them.'; }; try { navigator.clipboard.write([new ClipboardItem({ 'image/png': S.made.blob })]).then(() => { $('#cmsg').textContent = 'Copied. Now paste it into your printer software.'; }, no); } catch { no(); } },
  saveimg() { const a = document.createElement('a'), l = S.made.list; a.href = S.made.url; a.download = `labels-${+l[0].num}-${+l.at(-1).num}.png`; a.click(); $('#cmsg').textContent = 'Saved to your downloads.'; },
  // styles
  async ownphoto(b) { S.shot = ''; go('photo'); S.shot = URL.createObjectURL(await secretFile(`style-photos/${b.dataset.v}.jpg`)); draw(true); },
  async dropstyle(b) { const s = D.styles.styles.find(x => x.id === b.dataset.v); await rpc('style_drop', { p_id: s.id }); tidy(); const i = STYLES.findIndex(x => x[0] === s.name); if (i >= 0) STYLES[i][0] = ' '; tell(`${esc(s.name)} is removed.`); await again(); },
  pick(b) { S.k.pick[b.dataset.a] = b.dataset.v; S.k.adding = ''; draw(true); }, nocolor() { S.k.adding = ''; draw(true); },
  addcolor() { const k = S.k, c = k.nc, nm = val('nn'); if (!nm) { $('#nerr').hidden = false; return; } const f = 'x' + Date.now().toString(36); FILAMENT[f] = nm; PAINT[f] = c.f === 'plain' ? [c.c] : c.f === 'shifting' ? [c.c, 'shifting', [c.c2, c.c, c.c3]] : [c.c, c.f]; k.pick[k.adding] = f; k.adding = ''; k.nc = maker().nc; draw(true); },
  async save() {
    const k = S.k, nm = val('sn'), s = look(k), bad = !nm ? 'Give the style a name.' : STYLES.some(x => x[0].toLowerCase() === nm.toLowerCase()) ? 'You already have a style with that name.' : twin(k) ? 'You already have this one, so there’s nothing to save.' : '';
    if (bad) { const e = $('#serr'); e.textContent = bad; e.hidden = false; return; }
    k.named = true; k.name = nm; s[0] = nm;
    await send('birds', k.id + '.png', await smallPicture(s)); if (k.photo) await send('style-photos', k.id + '.jpg', k.photo);
    await rpc('style_save', { p_id: k.id, p_name: nm, p_look: { body: s[1], front: s[2], trim: s[3] }, p_paints: [...new Set(s.slice(1))].filter(f => f.startsWith('x')).map(paintOut), p_photo: !!k.photo });
    D.styles = await ASK.styles(); tell(`${esc(nm)} is saved and ready to use on labels.`); go('styles', {}, 'replace');
  },
  // famous places
  async placehere() { let p; try { p = await phone.locate(15000); } catch { const e = $('#perr'); e.textContent = 'Your phone couldn’t tell where you are.'; e.hidden = false; return; } $('#plat').value = `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`; },
  async placeadd() {
    const nm = val('plname'), g = /^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/.exec(val('plat')), e = $('#perr');
    if (!nm || !g) { e.textContent = !nm ? 'Give it a name.' : 'Type the two numbers with a comma between them.'; e.hidden = false; return; }
    const r = await rpc('place_add', { p_name: nm, p_lat: +g[1], p_lng: +g[2], p_reach: +val('plreach') }); document.activeElement?.blur(); tell(`${esc(nm)} is added.`, { undo: undoing(() => rpc('place_on', { p_id: r.id, p_on: false })) }); await again();
  },
  async placefind() { S.find = val('plfind'); D.found = S.find ? await rpc('places', { p_find: S.find }) : null; draw(true); },
  async placeon(b) { await rpc('place_on', { p_id: +b.dataset.id, p_on: !!b.dataset.v }); if (D.found) D.found = await rpc('places', { p_find: S.find }); await again(); },
  async visit(b) { const id = +b.dataset.id, v = b.dataset.v; await rpc('visit', { p_entry: id, p_landmark: v ? +v : null }); tell(v ? `Added: ${esc(b.textContent)}.` : 'No landmark, then.', { undo: undoing(() => rpc('visit', { p_entry: id, p_undo: true })) }); await again(); },
};
document.addEventListener('click', async e => {
  if (e.target.id === 'cv' && S.k?.adding) { const r = e.target.getBoundingClientRect(); S.k.nc.n = val('nn'); S.k.nc.c = hex(sample(paintPhoto(), 300, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height])); return draw(true); }
  const b = e.target.closest('[data-go],[data-set],[data-do]'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.go) { quiet(); if (d.go === 'letter') { const x = D.letters.find(l => l.id === +d.id); go('letter', { id: x.id }); if (x.new) { x.new = false; rpc('letter', { p_id: x.id, p_do: 'read' }).catch(trouble); } return; } if (d.go === 'penguins') S.num = ''; return go(d.go); }
  if (d.set) { quiet(); S[d.set] = d.v; if (d.set === 'feed') D.feed = null; S.more = 20; S.shown = 60; draw(true); if (['feed', 'mode'].includes(d.set)) load(); return; }
  if (d.do !== 'undo' && d.do !== 'show') quiet();
  if (b.tagName === 'BUTTON') b.disabled = true;
  try { await DO[d.do](b); } catch (x) { trouble(x); } finally { b.disabled = false; }
});
document.addEventListener('submit', async e => {
  e.preventDefault(); const b = e.target.querySelector('button'); S.mail = val('em'); b.disabled = true;
  try { await signIn(S.mail, $('#pw').value); await rpc('home'); quiet(); S.mail = ''; start(); }
  catch (x) { if (x instanceof No && x.message === 'wrong') { tell('That email and password don’t match.', { bad: true }); draw(); } else trouble(x); } finally { b.disabled = false; }
});
document.addEventListener('input', e => { const t = e.target;
  if (t.id === 'qty') { S.qty = +t.value; $('#lerr').hidden = true; $('#range').innerHTML = range(); }
  if (t.id === 'q') { S.q = t.value; S.shown = 60; if (D.penguins) $('#plist').innerHTML = pengList(); }
  if (t.id === 'sn') { S.k.named = true; S.k.name = t.value; } if (t.id === 'nn') S.k.nc.n = t.value; if (t.id === 'fr') S.from = t.value; if (t.id === 'to') S.to = t.value;
});
document.addEventListener('change', async e => { const t = e.target, d = t.dataset;
  try {
    if (d.ch) { S[d.ch] = t.value; if (d.ch === 'style') camSay('Point the camera at a sticker'); }
    if (d.alert) { try { D.home.alerts = await rpc('alerts', { p_key: d.alert, p_on: t.checked }); } catch (x) { t.checked = !t.checked; throw x; } }
    if (d.plain && t.value) { const num = d.plain, st = t.selectedOptions[0].textContent, r = await rpc('style', { p_num: num, p_style: t.value }); t.blur(); tell(`Penguin ${num} is ${esc(st)}.`, { undo: undoing(() => rpc('style', { p_num: num, p_style: r.was })) }); await again(); }
    if ('pst' in d) { const num = S.num, r = await rpc('style', { p_num: num, p_style: t.value || null }); t.blur(); tell('Style saved.', { undo: undoing(() => rpc('style', { p_num: num, p_style: r.was })) }); await again('page'); }
    if (t.id === 'one') { S.k.one = t.checked; S.k.adding = ''; draw(true); }
    if (d.area) { const k = S.k; if (t.value === '+') { k.adding = d.area; if (k.g) k.nc.c = k.g[d.area].seen; } else if (t.value) { k.pick[d.area] = t.value; k.adding = ''; } t.blur(); draw(true); }
    if (t.id === 'nf') { S.k.nc.f = t.value; t.blur(); draw(true); } if (['nc', 'nc2', 'nc3'].includes(t.id)) S.k.nc[{ nc: 'c', nc2: 'c2', nc3: 'c3' }[t.id]] = t.value;
    if (t.id === 'file' && t.files[0]) await usePhoto(t.files[0]);
  } catch (x) { trouble(x); }
});

/* ---------- starting, and opening from an alert ---------- */
// tells the players' app to show Ben the way back here, even after his sign-in has run out
const ben = on => { try { on ? localStorage.setItem('penguin-ben', '1') : localStorage.removeItem('penguin-ben'); } catch {} };
function open(search) {
  const q = new URLSearchParams(search), num = /^\d{1,6}$/.test(q.get('see') || '') ? q.get('see').padStart(3, '0') : '';
  if (num) return go('penguins', { num }); const v = q.get('go'); quiet();
  if (v === 'letter' && +q.get('id')) { go('letter', { id: +q.get('id') }); return rpc('letter', { p_id: +q.get('id'), p_do: 'read' }).catch(trouble); }
  go(['report', 'inbox', 'scan', 'penguins', 'labels', 'styles', 'places', 'photos'].includes(v) ? v : 'today');
}
let first = location.search;
function start() { const was = history.state; if (first || !was?.v) history.replaceState({ v: 'today', num: '', id: 0 }, '', location.pathname); if (!signedIn()) { S.v = 'signin'; return draw(); } const q = first; first = ''; ben(true); if (q) { S.v = 'today'; open(q); } else if (was?.v && !['ready', 'photo', 'make', 'signin'].includes(was.v)) go(was.v, { num: was.num, id: was.id }, 'replace'); else go('today', {}, 'replace'); if (queue.length) flush(); }
navigator.serviceWorker?.addEventListener('message', e => { if (typeof e.data?.open === 'string' && signedIn()) open(e.data.open); });
// fresh news when you come back to it
let away = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) away = Date.now(); else if (signedIn() && Date.now() - away > 30000 && ['today', 'inbox', 'report'].includes(S.v)) load(); });
// Chrome on Android takes this page for part of the installed game, and would offer to rename that to Penguin admin. So there it's one app, with a button each way
if (!/Android/.test(navigator.userAgent)) document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: 'app.webmanifest' }));
drawStyles(); start();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.test = { S, D, go, rpc, scanned, queue: () => queue, map: () => map };
