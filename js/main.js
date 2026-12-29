// Starts the app, moves between screens, and does what the buttons say.
import { openStore, kv, keep, forget, token, outbox } from './store.js';
import { rpc, net, off, placeName, tidy } from './api.js';
import { act, events, me, mineOf, held, who, nameOf, need, wakeUp, introduce, stops, page, feed, moreFeed, hidden, repKey, flush, stale } from './data.js';
import * as phone from './phone.js';
import { drawStyles, esc } from './art.js';
import { learnStyles } from './penguins.js';
import { makeMap } from './map.js';
import { S, V, N, both, msgWay, boxes, viewer, popCard, hiddenNow, strip, tabs, pebble, pengLink, folBtn, reported, dist, rough } from './screens.js';

const $ = (q, e = document) => e.querySelector(q), app = $('#app'), nav = $('#nav'), root = $('#phone');
const BROWSE = ['home', 'map', 'find', 'board', 'page', 'about', 'privacy', 'fols', 'spot'], TABS = ['home', 'map', 'find', 'board', 'page'];

/* ---------- drawing the screen ---------- */
let maps = {}, next = '', stopCamera = null, leaving = false;
const say = t => { next = t; };                 // a line for the top of the next screen
const val = i => $('#' + i)?.value.trim() || '';
const fail = (i, t) => { const e = $('#err'); if (t) e.textContent = t; e.hidden = false; $('#' + i)?.focus(); return false; };

function render(top, views = {}) {
  if (S.me && !mineOf(S.me)) S.me = '';
  if (!S.me || (S.at === 'home' && !mineOf(S.me)?.has)) S.me = held()[0]?.num || me().mine[0]?.num || '';
  app.innerHTML = V[S.at]();
  const show = [...TABS, 'about', 'fols', 'spot'].includes(S.at) && !(S.at === 'about' && S.trail.at(-1)?.at !== 'home');
  nav.hidden = !show; if (show) nav.innerHTML = tabs();
  mount(views);
  app.scrollTop = top;
  if (S.jump && S.at === 'page') { const e = $(`[data-stop="${S.jump}"]`); if (e) { stayOn(S.jump); S.jump = 0; } }
  drawStrip(); remember();
}
// photos further up arrive late and push everything down, so hold on to the stop for a few seconds, or until they move
function stayOn(id) {
  let left = 20; const stop = () => { left = 0; }, put = () => { const e = $(`[data-stop="${id}"]`); if (!e || S.at !== 'page') return stop(); const t = Math.min(e.offsetTop - 70, app.scrollHeight - app.clientHeight); if (Math.abs(app.scrollTop - t) > 2) app.scrollTop = t; };
  put(); const t = setInterval(() => left-- > 0 ? put() : clearInterval(t), 200);
  ['pointerdown', 'wheel', 'keydown'].forEach(k => addEventListener(k, stop, { once: true, passive: true }));
}
function drawStrip() { const e = $('#net'), t = strip(); e.hidden = !t || ['loading', 'later'].includes(S.at); e.textContent = t; drawBen(); }
// only on a device where Ben has signed in to the admin app. Nobody else ever sees it
function drawBen() {
  let on = false, a = $('#ben'); try { on = !!(localStorage.getItem('penguin-ben') || localStorage.getItem('penguin-admin')); } catch {}
  if (!on) return a?.remove();
  if (!a) { a = Object.assign(document.createElement('a'), { id: 'ben' }); $('#net').before(a); }
  const one = S.at === 'page' && S.num; a.href = 'admin/' + (one ? '?see=' + S.num : ''); a.textContent = one ? `Open ${who(S.num).name || 'penguin ' + S.num} in admin` : 'Go to admin';
}
function show(v, top = 0, views) {
  $('#flash')?.remove(); stopCamera?.(); stopCamera = null;
  if (S.at === 'install' && v !== 'install') clean();
  if (S.at === 'page' && (v !== 'page')) S.rm = '';
  if (v !== S.at) S.fols = [];
  S.at = v; S.toast = next; next = '';
  render(top, views);
  app.focus({ preventScroll: true });
  guard(); ask(); arrive(v);
}
// the same screen again, keeping your place on it
function again() { if (next) { S.toast = next; next = ''; } const views = Object.fromEntries(Object.entries(maps).map(([k, m]) => [k, m.view()])); render(app.scrollTop, views); }
const WANT = { home: () => ['me', ...(S.who === 'fol' ? ['feed:fol', 'fols'] : ['feed:all'])], fols: () => ['me', 'fols'], spot: () => ['spot:' + S.spot], map: () => S.mapNum ? ['page:' + S.mapNum] : ['map', 'board'], find: () => ['find'], board: () => ['board', 'find', 'marks'], page: () => ['page:' + S.num], about: () => ['feed:all'], account: () => ['me'], edit: () => ['page:' + S.f.num], log: () => ['page:' + S.f.num] };
const ask = () => { (WANT[S.at]?.() || []).forEach(k => need(k)); if (S.at === 'map') reach(); };
// how many countries and states they've been to, for the line above the map
let reached = 0;
const reach = () => { if (off() || Date.now() - reached < 6e4) return; reached = Date.now(); rpc('reach').then(v => { const old = kv.get('reach'); keep('reach', v); if (S.at === 'map' && (old?.countries !== v.countries || old?.states !== v.states)) again(); }).catch(() => { reached = 0; }); };

// where the map opens: the part of the world the phone's clock is set to, as west, south, east, north. Nobody has to share where they are for this
const PART = (() => {
  let z = ''; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
  const NA = [-131, 5, -61, 62], SA = [-85, -56, -33, 14], EU = [-12, 34, 42, 64], AF = [-20, -36, 52, 38], ASIA = [68, -10, 148, 54], MID = [24, 10, 78, 45], OC = [112, -48, 180, 2];
  if (/Honolulu|Hawaii|Alaska|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Aleutian/.test(z)) return [-162, 0, -68, 68];
  if (/^(Brazil|Chile)\/|^America\/(Argentina|Buenos_Aires|Catamarca|Cordoba|Jujuy|Mendoza|Rosario|Araguaina|Asuncion|Bahia$|Belem|Boa_Vista|Bogota|Campo_Grande|Caracas|Cayenne|Coyhaique|Cuiaba|Eirunepe|Fortaleza|Guayaquil|Guyana|La_Paz|Lima|Maceio|Manaus|Montevideo|Noronha|Paramaribo|Porto_|Punta_Arenas|Recife|Rio_Branco|Santarem|Santiago|Sao_Paulo)|^Atlantic\/(Stanley|South_Georgia)/.test(z)) return SA;
  if (/^(America|US|Canada|Mexico)\/|^Atlantic\/Bermuda/.test(z)) return NA;
  if (/Istanbul|Dubai|Riyadh|Kuwait|Qatar|Bahrain|Aden|Muscat|Baghdad|Tehran|Jerusalem|Tel_Aviv|Gaza|Hebron|Beirut|Damascus|Amman|Nicosia|Famagusta|Baku|Tbilisi|Yerevan/.test(z)) return MID;
  if (/^Africa\/|^Indian\/(Antananarivo|Comoro|Mahe|Mauritius|Mayotte|Reunion)|^Atlantic\/(Cape_Verde|St_Helena)/.test(z)) return AF;
  return /^(Europe|Atlantic|Arctic)\//.test(z) ? EU : /^(Asia|Indian)\//.test(z) ? ASIA : /^(Australia|Pacific)\//.test(z) ? OC : [];
})();
let toured = false; // the first look at the map starts wide, to show they're everywhere, then moves in
function mount(views) {
  Object.values(maps).forEach(m => m.stop()); maps = {};
  const put = (id, o) => { const e = $('#' + id); if (e) maps[id] = makeMap(e, { nameOf, card: popCard, detail: x => x, load: async () => {}, view: views[id], ...o }); return e; };
  const at = x => ({ ...x, ll: [x.lng, x.lat] });
  if ($('#pagemap')) put('pagemap', { items: stops(S.num).map(at), single: true, paths: true });
  if ($('#spotmap')) { const l = stops('spot:' + S.spot).filter(x => !reported(x)).map(at); if (l.length) put('spotmap', { items: l }); }
  if ($('#findmap')) { const l = hiddenNow(), e = put('findmap', { items: l, focus: S.pick, you: S.near && [S.near.lng, S.near.lat], fit: S.near ? l.slice(0, 3) : null }); if (!l.length) e.insertAdjacentHTML('beforeend', '<p class="pop plain">None were hidden in that time.</p>'); }
  if ($('#bigmap')) {
    const f = me().follows, items = S.mapNum ? stops(S.mapNum).map(at) : (kv.get('map') || []).filter(x => S.mapWho === 'all' || f.has(x[1])).map(([id, num, lng, lat]) => ({ id, num, ll: [lng, lat] })).reverse();
    const e = put('bigmap', { items, single: !!S.mapNum, paths: S.paths || !!S.mapNum, focus: S.focus, detail: S.mapNum ? x => x : x => { const d = page(x.num) && stops(x.num).find(y => y.id === x.id); return d && at(d); }, load: n => need('page:' + n), you: S.here, start: S.mapNum ? null : PART, intro: !toured && !S.mapNum && S.mapWho === 'all',
      here: async () => { try { const p = await phone.locate(); return S.here = [p.lng, p.lat]; } catch (why) { flash(why === 'denied' ? 'Your phone isn’t sharing where you are. Turn on location for this game, then try again.' : 'Your phone couldn’t work out where you are. Try again somewhere more open.'); return null; } } });
    if (items.length && !S.mapNum && S.mapWho === 'all') toured = true;
    if (!items.length) e.insertAdjacentHTML('beforeend', `<p class="pop plain">${S.mapWho === 'fol' && !f.size ? 'You’re not following anyone yet. Tap Follow on any penguin you like, and its travels will show up here.' : off() ? 'You’ll see the pins once you have signal.' : 'Loading…'}</p>`);
  }
  if ($('#cam') && !stopCamera) stopCamera = phone.watch($('#cam'), read, why => { const e = $('#camsay'); if (e) e.textContent = why === 'reader' ? 'The scanner couldn’t load. Check your signal, then come back to this page.' : 'The camera is off. Check that this app is allowed to use it.'; if ($('#own')) $('#own').open = true; }, () => { const e = $('#camsay'); if (e) e.textContent = 'Move back a little and hold still'; });
}
let flashing = 0;
function flash(t) {
  $('#flash')?.remove();
  root.insertAdjacentHTML('beforeend', `<p class="toast" id="flash" role="status">${t}</p>`);
  clearTimeout(flashing); flashing = setTimeout(() => $('#flash')?.remove(), 4500);
}

// new information came in: redraw, unless someone is in the middle of typing or answering
let soon = 0;
const quietly = () => { clearTimeout(soon); soon = setTimeout(() => {
  if (!BROWSE.includes(S.at)) return drawStrip();
  const typing = document.activeElement?.id === 'find' && $('#find').selectionStart; again();
  if (typing !== false) { const f = $('#find'); f?.focus(); f?.setSelectionRange(typing, typing); }
}, 60); };
events.changed = quietly;
events.sent = n => { if (wasOff) flash(n === 1 ? 'You’re back online. What you saved has been sent.' : 'You’re back online. Everything you saved has been sent.'); wasOff = false; ask(); };
events.refused = (o, why) => {
  if (o.do === 'messages') return o.quiet ? null : flash({ too_many: 'We’ve already sent that address a few emails today. Look in its spam folder, or try again tomorrow.', bad_email: 'That email address didn’t work. Please try another.' }[why] || 'Your message settings couldn’t be saved. Please try again.');
  const n = N(o.num || o.nums?.[0] || ''), what = { stop: 'That stop couldn’t be saved', hide: `${n} couldn’t be marked as hidden`, photo: 'That photo couldn’t be added', take: `${n} couldn’t be added to this phone`, name: `${n} already has a new name` }[o.do];
  if (!what) return;
  flash(what + ({ too_far: ', because you’re not at that spot anymore.', too_late: ', because it’s from an earlier day.', taken_since: ', because someone else has scanned it since.', not_yours: ', because someone else has it now.', scan_first: '. Scan its sticker again first.' }[why] || '.'));
};
let wasOff = false;
net.onchange = () => { if (off()) wasOff = true; quietly(); if (net.bad === '') { stale(); ask(); flush(); } };

/* ---------- going somewhere, and coming back ---------- */
const looking = () => Object.fromEntries(Object.entries(maps).map(([k, m]) => { const v = m.view(); return [k, v && { ...v, go: null }]; }));
const step = () => { S.trail.push({ views: looking(), at: S.at, f: S.f, num: S.num, all: S.all, mapNum: S.mapNum, focus: S.focus, spot: S.spot, top: app.scrollTop }); S.f = { ...S.f }; };
const go = v => { step(); show(v); };
function back() {
  if ($('.view')) return shut();
  const p = S.trail.pop();
  if (!p) { if (S.at !== 'home') show('home'); return; }
  Object.assign(S, { num: p.num, all: p.all, mapNum: p.mapNum, focus: p.focus, spot: p.spot, rm: '' });
  S.f = p.f; show(p.at, p.top, p.views);
}
// the phone's own Back button does the same as ours
let armed = false;
function guard() { if (!armed && (S.trail.length || S.at !== 'home' || $('.view'))) { history.pushState({ armed: true }, ''); armed = true; } }
addEventListener('popstate', () => { armed = false; back(); guard(); });
const clean = () => history.replaceState(history.state, '', location.pathname);
// once something is saved, Back doesn't return to the question that saved it
const settled = (...at) => { S.trail = S.trail.filter(t => !['hello', 'rename', 'where', ...at].includes(t.at)); };

// phones sometimes close the page while the camera is open, so keep the half-finished answer
function remember() {
  if (leaving) return;
  const slim = ({ photo, finding, ...f }) => f;
  try { sessionStorage.setItem('place', JSON.stringify({ time: Date.now(), at: S.at, num: S.num, me: S.me, f: slim(S.f), trail: S.trail.map(t => ({ ...t, f: slim(t.f) })) })); } catch {}
}
function resume() {
  try {
    const p = JSON.parse(sessionStorage.getItem('place'));
    if (!p || Date.now() - p.time > 18e5 || !['rename', 'where', 'photo', 'next', 'hide', 'log', 'edit', 'write', 'name', 'account'].includes(p.at)) return false;
    Object.assign(S, { num: p.num, me: p.me, f: p.f, trail: p.trail }); if (p.f.scan) introduce(p.f.scan);
    if (['log', 'hide'].includes(p.at)) findSpot();
    show(p.at); return true;
  } catch { return false; }
}

/* ---------- where are we? ---------- */
let tags = 0;
function findSpot() {
  const tag = S.f.tag = ++tags, set = o => [S.f, ...S.trail.map(t => t.f)].filter(f => f.tag === tag).forEach(f => Object.assign(f, o));
  S.f.spot = null;
  S.f.finding = phone.locate(30000).then(async p => {
    keep('located', true); set({ spot: p }); drawBox();
    const place = await placeName(p.lat, p.lng);
    if (place) { p.place = place; drawBox(); }
    return p;
  }, why => { if (S.f.tag === tag && ['log', 'hide'].includes(S.at)) lost(S.at, why); });
}
const drawBox = () => { const e = $('#spot'); if (e && boxes[S.at]) { e.outerHTML = boxes[S.at](); const t = $('#twice'), p = S.f.spot; if (t && p) t.hidden = !stops(S.f.num).some(x => x.mine && Date.now() - Date.parse(x.at) < 432e5 && dist(x, p) < .1); } };
const lost = (f, why) => { if (S.at === 'noloc') { S.f.loc = { for: f, why, still: true }; again(); } else { step(); S.f.loc = { for: f, why }; show('noloc'); } return false; };
// the spot for something about to be saved: what we found when the screen opened, or a fresh look if that was a while ago
async function spotNow(age = 90000) { const p = await phone.locate(age); keep('located', true); if (S.f.spot?.place && !p.place && dist(S.f.spot, p) < .2) p.place = S.f.spot.place; return p; }

/* ---------- what each button does before moving on ---------- */
const N0 = () => S.f.num;
const mineToo = () => { if (S.f.how && !S.f.taken) { S.f.taken = true; act.take(N0(), S.f.how); S.me = N0(); settled(); navigator.storage?.persist?.(); } };
const answer = how => () => { S.f.how = how; };
const letGo = how => n => { mineToo(); S.f = { ...S.f, num: n, how: '' }; act.letGo(n, how); };
const focused = b => b.closest('[data-for]')?.dataset.for || (S.at === 'page' ? S.num : S.at === 'home' ? S.me : S.f.num || S.me);
const spotFields = p => ({ lat: p.lat, lng: p.lng, accuracy: p.accuracy, place: p.place || null });
const SET = {
  found: answer('found'), given: answer('given'),
  buddy() { act.take(N0(), 'traveling'); S.me = N0(); },
  back() { act.take(N0(), 'back'); S.me = N0(); },
  look() { S.num = N0(); rpc('look', { p_num: S.num }).catch(() => {}); if (!me().mine.length) S.link = S.num; say(`You’re just looking, so ${N(S.num)} stays with whoever has it. If you get it one day, scan the sticker again.`); },
  about(n) { S.f = { num: n }; },
  name(n) {
    const v = val('name').replace(/\s+/g, ' '), old = who(n).name;
    if (!v) return fail('name');
    if (S.at === 'hello' && !S.f.how) S.f.how = 'found';
    mineToo();
    if (v !== old) { act.name(n, v); say(S.f.how ? old ? `I’m ${esc(v)} now!` : `Nice to meet you! I’m ${esc(v)}.` : `I’m ${esc(v)}${old ? ' now' : ''}!`); }
    S.f.named = true; S.f.name = ''; S.num = n; settled('name');
  },
  async place(n) {
    let p; try { p = await spotNow(S.at === 'noloc' && !S.f.roughOk ? 0 : 90000); } catch (why) { return lost('where', why); }
    if (rough(p) && !S.f.roughOk) return lost('where', 'rough');
    mineToo();
    if (!S.f.stop) S.f.stop = await act.stop({ nums: [n], kind: S.f.how, ...spotFields(p) });
    S.f.note = ''; settled('noloc');
  },
  placeRough(n) { S.f.roughOk = true; return SET.place(n); },
  async keepPhoto() { const { photo, stop } = S.f, t = val('note'); if (t) act.edit(stop, t); act.photo({ stop }, photo.buf); S.f.photo = null; S.f.note = ''; settled('photo'); },
  take(n) { const many = held().filter(p => p.num !== n).length; mineToo(); S.me = n; say(`${N(n)} is coming with you${many ? ' too' : ''}!`); },
  async hiding(n) { if (S.at === 'noloc') { if (!await retry('hide')) return false; } else S.f = { how: S.f.num === n ? S.f.how : '', taken: S.f.taken, scan: S.f.scan, num: n, note: '' }; findSpot(); },
  async hide(n) {
    let p; try { p = await spotNow(); } catch (why) { return lost('hide', why); }
    if (rough(p)) return lost('hide', 'rough'); // Find would send people to the wrong place
    mineToo();
    const hide = await act.hide({ num: n, note: val('note'), ...spotFields(p) });
    if (S.f.photo) act.photo({ hide }, S.f.photo.buf);
    S.f = { num: n }; settled('gone', 'next', 'hide');
  },
  left: letGo('left'), gave: letGo('gave'), away: letGo('away'),
  still(n) { const was = mineOf(n)?.gone; act.stillHave(n); S.me = n; say(was === 'away' ? `You’re back with ${N(n)}.` : `${N(n)} is still with you.`); },
  mine(n) { act.mineNow(n); say(`${N(n)} is yours to look after now.`); },
  follow(n) { act.follow(n, true); },
  async log(n) { if (S.at === 'noloc') { if (!await retry('log')) return false; } else S.f = { num: n, along: [], met: [], note: '' }; findSpot(); },
  async stop() {
    const f = S.f;
    let p; try { p = await spotNow(); } catch (why) { return lost('log', why); }
    const nums = [f.num, ...f.along.filter(n => mineOf(n)?.has)], id = await act.stop({ nums, met: f.met, note: val('note'), ...spotFields(p) });
    if (f.photo) act.photo({ stop: id }, f.photo.buf);
    const names = both(nums.map(N)), met = f.met.length ? ` ${names} met ${both(f.met.map(m => pengLink(m.num)))}!` : '';
    say(`${off() ? 'Saved on this phone' : 'Stop saved'}${nums.length > 1 ? ' for ' + names : ''}${off() || met ? '.' : '!'}${met}${off() ? ' Open the app when you have signal, and it’ll send.' : ''} <button class="link" style="padding:0 6px" data-rmyes="${id}" data-only="">Undo</button>`);
    S.num = f.num; S.all = false; S.f = {};
  },
  async edit(n) {
    const f = S.f, x = stops(n).find(x => x.id === f.stop), t = val('note');
    let p = null;
    if (f.photo && !x.photo && Date.now() - Date.parse(x.at) > 15e5) {
      try { p = await phone.locate(); } catch { return fail('note', 'To add a photo later, your phone needs to share its location, so we know you’re still there.'); }
      if (dist(p, x) > 1) return fail('note', 'You’ve moved on from that spot, so the photo can’t go on this stop. You can log a new one here.');
    }
    if (t !== x.note) act.edit(f.stop, t);
    if (f.mark !== undefined && f.mark !== (x.landmark?.id ?? 0)) act.landmark(f.stop, [x.landmark, ...(x.near || [])].find(p => p?.id === f.mark) || null);
    if (f.photo && !x.photo) act.photo({ stop: f.stop }, f.photo.buf, p);
    S.num = n; S.f = {}; say('Stop updated.');
  },
  write() {
    const m = val('mail'), t = val('note');
    if (!t) return fail('note', 'Write a message first.');
    if (m && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return fail('mail', 'Check that address, or leave it empty.');
    act.write({ body: t, email: m, num: S.me });
    say(`${off() ? 'Saved. It’ll send once you’re back online.' : 'Sent! Thanks for writing.'}${m ? ' Any reply will come by email.' : ''}`); S.f = {};
  },
  // messages: S.f.why remembers which question brought them here
  msgs() { S.f = { why: 'msgs' }; }, nudge() { S.f = { num: S.me, why: 'nudge' }; },
  remind() { act.messages({ reminders: true }); say(`All set! ${both(held().filter(p => !p.buddy).map(p => N(p.num)))} will check in now and then.`); },
  noNudge() { keep('noNudge', true); S.asked = true; }, noFol() { keep('noFol', true); },
  folPhone(n) { act.follow(n, true); return turnOn(); },
  async nudgePhone() { if (!await turnOn({ reminders: true, weekly: S.f.weekly })) return false; say(`All set! ${N(S.me)} will check in now and then.`); },
  async msgsOn() { if (!await turnOn({ reminders: held().some(p => !p.buddy) || undefined, weekly: S.f.weekly })) return false; S.f = { why: 'msgs' }; },
  async msgsReady() { if (!await turnOn()) return false; S.f = { why: 'msgs' }; },
  msgsOff() { act.messages({ way: 'off' }); forget('push'); phone.unsubscribe(); keep('noNudge', true); keep('noFol', true); S.f = { why: 'msgs' }; },
  mailAgain() { const c = me().messages; act.messages({ way: 'email', email: c.email, num: held()[0]?.num, tz: phone.zone() }); say(off() ? 'We’ll send it once you’re back online.' : 'We’ve sent it again. It can take a minute.'); },
  mailNew() { S.f = { why: 'home' }; }, mailNo() { act.messages({ way: 'off' }); keep('noNudge', true); keep('noFol', true); S.asked = true; say('OK, no emails. We’ve deleted your address.'); },
  askMail() { S.f.why ||= S.at; S.f.oops = ''; },
  wait() { S.f.why ||= S.at; S.f.wait = true; if (S.f.why === 'follow') act.follow(S.f.num, true); act.messages({ way: 'wait', ...asked(), tz: phone.zone() }); },
  mail(n) {
    const m = val('mail');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return fail('mail');
    if (S.f.why === 'follow') act.follow(S.f.num, true);
    act.messages({ way: 'email', email: m, num: S.f.why === 'msgs' ? held()[0]?.num : n, ...asked(), tz: phone.zone() }); forget('push');
    const known = m.toLowerCase() === me().account?.toLowerCase();
    if (S.f.why !== 'follow') say(known && !off() ? 'Your messages will come by email.' : off() ? 'We’ll email you a link once you’re back online.' : 'Check your email for a link to confirm.');
    if (S.f.why === 'msgs') S.f = { why: 'msgs' };
  },
  mailLook() { S.f.mail.do = 'look'; },
  mailSave: () => mailLink({ code: S.f.mail.code, do: 'look' }, { p_reminders: $('#mremind').checked, p_weekly: $('#mweekly').checked }).then(() => { if (S.f.mail.r?.ok) say('Saved.'); }),
  mailStop: () => mailLink({ code: S.f.mail.code, do: 'stop' }),
  news() { act.newsRead(); }, noInst() { keep('noInst', true); },
  async remember() { const r = { num: S.f.num, key: S.f.key }; keep('later', r); try { keep('later', { ...r, spot: await phone.locate() }); } catch {} S.f = {}; },
  forget() { forget('later'); },
  meetLater() { const r = kv.get('later'); forget('later'); open(r); return false; },
  retry() { open({ num: S.f.num, key: S.f.key }); return false; },
  async near() { S.hid = 8; S.pick = ''; if (S.near) { S.near = null; return; } try { S.near = await phone.locate(); } catch (why) { return lost('find', why); } if (S.at === 'noloc') S.trail = []; },
  noMove() { keep('noMove', true); },
  async moveCode() {
    if (off()) { S.f.oops = 'You’ll need signal for this.'; return; }
    try { S.f.code = await rpc('move'); S.f.oops = ''; } catch (e) { S.f.oops = e.message === 'slow_down' ? 'That’s a lot of codes. Wait an hour, then try again.' : 'That didn’t work. Try again in a minute.'; }
  },
  async moveUse() {
    const c = val('code').replace(/[^0-9a-z]/gi, ''); S.f.typed = val('code');
    if (c.length !== 8) return fail('code', 'The code has 8 letters and numbers.');
    if (off()) return fail('code', 'You’ll need signal for this.');
    await flush(); // anything saved here goes along too
    let r; try { r = await rpc('move_use', { p_code: c }); } catch (e) { return fail('code', e.message === 'slow_down' ? 'That’s a lot of tries. Wait an hour, then try again.' : 'That didn’t work. Try again in a minute.'); }
    if (!r.ok) return fail('code', r.why === 'same' ? 'That’s this phone’s own code. Type it on the other one.' : r.why === 'accounts' ? 'These phones use two different accounts. Sign out on one of them first, then try again.' : 'That code didn’t work. Check it, or get a new one on the other phone.');
    await joined();
    say(me().mine.length || me().follows.size ? 'Your penguins are here too now.' : 'The two are joined up now.');
  },
  // the optional account. S.f.step says which question it's on
  acct() { const c = kv.get('codeTo'), on = !me().account && c && Date.now() - c.at < 9e5; S.f = on ? { step: 'code', mail: c.mail } : {}; },
  signin() { SET.acct(); if (!S.f.step) S.f = { signin: true }; },
  acctNew() { S.f = { step: 'mail' }; return acctAt(); }, acctBye() { S.f = { step: 'out' }; return acctAt(); }, acctEnd() { S.f = { step: 'drop' }; return acctAt(); },
  acctMail() { forget('codeTo'); S.f = { step: me().account ? 'mail' : '', signin: true, mail: S.f.mail }; return acctAt(); },
  async acctCode() {
    const m = val('mail');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return fail('mail', 'Check that address. It needs an @.');
    const no = await sendCode(m); if (no) return fail('mail', no);
    S.f = { step: 'code', mail: m }; return acctAt();
  },
  async acctAgain() { const no = await sendCode(S.f.mail); if (no) return fail('acode', no); flash('We’ve sent a new code. The old one won’t work anymore.'); return false; },
  async acctUse() {
    const c = val('acode').replace(/\D/g, '');
    if (c.length !== 6) return fail('acode', 'The code has 6 numbers.');
    if (off()) return fail('acode', 'You’ll need signal for this.');
    await flush(); // anything saved here goes along too
    let r; try { r = await rpc('account_use', { p_code: c }); } catch (e) { return fail('acode', e.message === 'slow_down' ? 'That’s a lot of tries. Wait an hour, then try again.' : 'That didn’t work. Try again in a minute.'); }
    if (!r.ok) return fail('acode', { code: 'That’s not the code. Check the email, and try again.', other: 'That address has an account of its own. To use it on this phone, sign out of this one first.' }[r.why] || 'That code has run out. Ask for a new one.');
    forget('codeTo');
    if (r.how === 'back') { await joined(); S.trail = []; say(`Welcome back!${me().mine.length || me().follows.size ? ' Your penguins are here.' : ''}`); show('home'); return false; }
    stale(); await need('me', 0); S.f = {}; say(r.how === 'changed' ? 'Your email is changed.' : r.how === 'same' ? 'You’re already signed in with that one.' : 'All set! Your penguins are backed up.'); return acctAt();
  },
  async acctDrop() {
    if (off()) return fail('phone', 'You’ll need signal for this.');
    try { await rpc('account_drop'); } catch { return fail('phone', 'That didn’t work. Try again in a minute.'); }
    stale(); await need('me', 0); S.f = {}; S.trail = []; say('Your account is deleted. Your penguins are still on this phone.'); show('home'); return false;
  },
  async acctOut() {
    if (!off()) await flush();
    if (off() || outbox.length) return fail('phone', off() ? 'You’ll need signal for this.' : 'Something is still being sent from this phone. Try again in a minute.');
    const p = kv.get('push') && await phone.subscribed().catch(() => null);
    try { await rpc('account_out', { p_mark: p ? await phone.fingerprint(p.endpoint) : null }); } catch (e) { if (e.message !== 'no_account') return fail('phone', 'That didn’t work. Try again in a minute.'); }
    if (p) await phone.unsubscribe();
    // a fresh start: a new secret, and nothing remembered
    await Promise.all([...kv.keys()].map(forget));
    try { localStorage.removeItem('phone'); sessionStorage.removeItem('place'); sessionStorage.setItem('said', 'You’re signed out. This phone has forgotten your penguins, but your account still has them.'); } catch {}
    leaving = true; location.replace(location.pathname); return false;
  },
  pick() { S.pick = mineOf(S.num)?.hide?.id ?? page(S.num)?.hidden?.id; S.near = null; },
};
async function retry(f) { try { const p = await phone.locate(0); if (rough(p) && (f === 'hide' || S.f.loc?.why === 'rough')) return lost(f, 'rough'); S.trail.pop(); return true; } catch (why) { return lost(f, why); } }

/* ---------- the optional account ---------- */
const acctAt = () => { show('account'); return false; };
// says what went wrong, or nothing
async function sendCode(m) {
  if (off()) return 'You’ll need signal for this.';
  try { await rpc('account_code', { p_email: m }); } catch (e) { return { bad_email: 'That email address didn’t work. Please try another.', too_many: 'We’ve sent a lot of codes today. Look in your spam folder, or try again tomorrow.', slow_down: 'That’s a lot of tries. Wait an hour, then try again.' }[e.message] || 'That didn’t work. Try again in a minute.'; }
  tidy('codes'); keep('codeTo', { mail: m, at: Date.now() }); return '';
}
// this phone now shares another one's memory
async function joined() {
  keep('noMove', true); stale(); await need('me', 0);
  if (kv.get('push') && me().messages?.way === 'phone') { const p = await phone.subscribed().catch(() => null); if (!p || await phone.fingerprint(p.endpoint) !== me().messages.mark) { forget('push'); forget('pushMark'); } }
  S.f = {}; S.me = ''; S.num = '';
}

/* ---------- messages ---------- */
// what they said yes to, by the question they were answering
const asked = () => ({ reminders: S.f.why === 'nudge' || (S.f.why === 'msgs' && held().some(p => !p.buddy)) || undefined, weekly: S.f.weekly });
async function turnOn(more = {}) {
  const sorry = t => { S.f.oops = t; again(); return false; };
  if (off()) return sorry('You’ll need signal to turn on notifications.');
  let push; try { push = await phone.subscribe(window.PENGUINS.push); } catch (e) { return sorry(phone.canNotify() === 'blocked' ? '' : 'Your phone didn’t turn them on. Try again, or use email.'); }
  S.f.oops = ''; keep('push', true); forget('pushMark');
  act.messages({ way: 'phone', push, tz: phone.zone(), ...more }); return true;
}
// browsers sometimes change their delivery address, or lose it. Check now and then, and follow the person's clock when they travel
async function checkMessages() {
  const c = me().messages, z = phone.zone(); if (off()) return;
  if (c && c.way !== 'wait' && z && c.tz !== z) act.messages({ tz: z, quiet: true });
  if (c) keep('boxes', { reminders: c.reminders, weekly: c.weekly });
  if (!kv.get('push') || (c && c.way !== 'phone')) return;
  // two phones can share one memory, but messages go to one of them. If the other took over, this one stops trying
  if (c && kv.get('pushMark') && c.mark !== kv.get('pushMark')) { forget('push'); forget('pushMark'); return; }
  let p; try { p = await phone.subscribed(); } catch { return; }
  if (!p) { if (c) { act.messages({ way: 'off', quiet: true }); forget('push'); } return; }
  const now = await phone.fingerprint(p.endpoint);
  if (now === c?.mark) { if (kv.get('pushMark') !== now) keep('pushMark', now); return; }
  forget('pushMark'); act.messages({ way: 'phone', push: p, tz: z, quiet: true, ...(c ? {} : kv.get('boxes')) });
}
async function mailLink(link, change = {}) {
  let r = null; try { r = await rpc('mail', { p_code: link.code, p_do: link.do, ...change }); } catch {}
  S.f = { mail: { ...link, r, trouble: !r } };
  if (r?.ok) need('me', 0);
}

/* ---------- things that happen on arriving at a screen ---------- */
async function arrive(v) {
  // an iPhone's home-screen app starts with no memory, so the address it saves carries a code that hands ours over, once
  if (v === 'install' && phone.kind === 'iphone' && !phone.installed()) try { const c = await rpc('carry'); if (S.at === 'install') history.replaceState(history.state, '', '?carry=' + c); } catch {}
}

/* ---------- opening a penguin from its sticker ---------- */
V.loading = () => '<div class="ask" style="place-content:center;text-align:center"><p role="status">Looking up this penguin…</p></div>';
async function open({ num, key }) {
  S.f = { num, key }; S.trail = []; show('loading');
  let r;
  try { r = await rpc('scan', { p_num: num, p_key: key }); } catch (e) { return show(e.message === 'slow_down' ? 'slow' : 'later'); }
  if (!r.ok && r.why === 'unknown') return show('unknown');
  introduce(r); r.last?.with.forEach(introduce);
  if (!r.ok) {
    if (key) say('That code doesn’t match, so this is just for looking. Try scanning the sticker again.');
    else if (!me().mine.length) S.link = num;
    return look(num);
  }
  if (r.has) { await need('me', 0); S.me = num; return show('home'); }
  S.f = { num, key, scan: r }; show('hello');
}
const look = num => { S.num = num; S.all = false; show('page'); };

// a sticker read with the camera inside the app
async function read(found) {
  const note = t => { const e = $('#camsay'); if (e) e.textContent = t; };
  if (!found) return note('That isn’t one of our stickers');
  if (['have', 'gotit', 'scan'].includes(S.at)) return open(found);
  const { num } = found, f = S.f;
  if (num === f.num) return note(`That’s ${who(num).name || 'penguin ' + num}. Try the other one`);
  if (f.met.some(m => m.num === num)) return note('You’ve already added that one');
  if (mineOf(num)?.has) { f.along = [...new Set([...f.along, num])]; } else {
    let r = null;
    if (!off()) try { r = await rpc('scan', { p_num: num, p_key: found.key }); } catch {}
    if (S.at !== 'meet') return;
    if (r && !r.ok) return note('That sticker didn’t match. Try again');
    if (r && !r.started) return note('Nobody has met that one yet. Scan it with your phone’s camera first');
    if (r) introduce(r);
    f.met = [...f.met, { num, key: found.key }];
  }
  const t = S.trail.pop(); S.f = { ...t.f, met: f.met, along: f.along }; show('log', t.top);
}

/* ---------- photos, full screen ---------- */
let vl = [], vi = 0;
function drawView() {
  $('#flash')?.remove();
  let v = $('.view', root);
  if (!v) {
    v = Object.assign(document.createElement('div'), { className: 'view' }); v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', 'Photo'); root.append(v);
    let x0 = null; v.addEventListener('pointerdown', e => { x0 = e.clientX; }); v.addEventListener('pointerup', e => { if (x0 !== null && Math.abs(e.clientX - x0) > 50) turn(e.clientX < x0 ? 1 : -1); x0 = null; });
  }
  v.innerHTML = viewer(vl[vi], vi, vl.length); guard();
}
const turn = d => { if (vl[vi + d]) { vi += d; drawView(); } }, shut = () => $('.view', root)?.remove();
document.addEventListener('keydown', e => { if ($('.view', root)) { if (e.key === 'Escape') shut(); if (e.key === 'ArrowRight') turn(1); if (e.key === 'ArrowLeft') turn(-1); } });

/* ---------- typing, ticking and tapping ---------- */
app.addEventListener('input', e => {
  const i = e.target.id, x = $('#err'); if (x) x.hidden = true;
  if (['name', 'note', 'mail'].includes(i)) { S.f[i] = e.target.value; remember(); }
  if (i === 'find') { S.find = e.target.value; S.ranks = 10; const p = e.target.selectionStart; again(); const f = $('#find'); f.focus(); f.setSelectionRange(p, p); }
});
app.addEventListener('change', e => {
  const t = e.target, al = t.dataset.along;
  if (t.id === 'weekly' || t.id === 'remind') { const k = t.id === 'weekly' ? 'weekly' : 'reminders'; if (S.at === 'msgs' && msgWay()) act.messages({ [k]: t.checked }); else S.f[k] = t.checked; return; }
  if (t.name === 'mark') { S.f.mark = +t.value; return remember(); }
  if (al) { S.f.along = t.checked ? [...S.f.along, al] : S.f.along.filter(n => n !== al); return; }
  if (t.id === 'days' || t.id === 'foundtoo') { S.pick = ''; S.hid = 8; if (t.id === 'days') S.days = t.value; else S.found = t.checked; render(app.scrollTop); $('#' + t.id).focus(); }
  if (t.id === 'paths') { S.paths = t.checked; Object.values(maps).forEach(m => m.set(S.paths)); }
});
const id = v => /^\d+$/.test(v) ? +v : v; // the server's number, or our own name for something not sent yet
const target = d => d.report ?? d.unrep ? { kind: d.report ?? d.unrep, num: d.n, ...((d.report ?? d.unrep) === 'hint' ? { hide: id(d.id) } : (d.report ?? d.unrep) === 'name' ? {} : { stop: id(d.id) }) } : null;

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.dataset.busy) return;
  const d = b.dataset;
  if (d.for || b.closest('[data-for]')) S.me = b.closest('[data-for]').dataset.for;
  if ('shut' in d) return shut();
  if (d.turn) return turn(+d.turn);
  if ('back' in d) return back();
  if (d.tab) { shut(); S.trail = []; S.pick = ''; S.f = {}; if (d.tab === 'page') { S.num = S.me; S.all = false; } if (d.tab === 'map') { S.mapNum = ''; S.focus = 0; } return show(d.tab); }
  if (d.hid) { app.scrollTo({ top: $('#findmap').offsetTop - 12 }); return maps.findmap.show(id(d.hid)); }
  if ('looked' in d) { const h = id(d.id); S.pick = h; await act.looked(h, d.looked === '' ? null : d.looked === '1'); return again(); }
  if (d.report) { const f = target(d); shut(); step(); S.f = { ...f, back: S.f }; return show('report'); }
  if (d.unrep) { await act.unreport(target(d)); return again(); }
  if (d.why) {
    if (d.why === 'more') { S.f.more = true; again(); return $('#why').focus(); }
    const w = val('why'); if (d.why === 'other' && !w) return fail('why');
    const { kind, num, stop, hide } = S.f; await act.report({ kind, num, stop, hide, reason: d.why, words: w });
    back(); return flash(`Thanks. Ben will take a look${off() ? ' once this sends' : ''}.${kind === 'name' ? '' : ' It’s hidden on this phone.'}`);
  }
  if (d.peb) {
    const s = id(d.peb), on = !me().pebbled.has(s); await act.pebble(s, on);
    const x = { ...([...stops(d.n), ...feed(), ...feed(true), ...stops('spot:' + S.spot)].find(x => x.id === s) || { id: s, num: d.n, pebbles: 0 }) };
    document.querySelectorAll(`[data-peb="${d.peb}"]`).forEach(n => { n.outerHTML = pebble(x); });
    if (on && !kv.get('pebbled')) { keep('pebbled', true); flash(`${N(d.n)} got your pebble! It’s how you say you like a stop.`); }
    return;
  }
  if (d.mine) { S.num = S.me = d.mine; S.all = false; return show('page'); }
  if (d.fol) {
    const n = d.fol, on = !me().follows.has(n); await act.follow(n, on);
    document.querySelectorAll(`[data-fol="${n}"]`).forEach(x => { x.outerHTML = folBtn(n, x.className); });
    return flash(on ? `You’re following ${N(n)}. New stops will show under Following.` : `You stopped following ${N(n)}.`);
  }
  if (d.chip) { S[d.chip] = d.v; if (d.chip === 'who') S.feed = 10; if (d.chip === 'board') S.ranks = 10; if (d.chip === 'mapWho') { S.mapNum = ''; S.focus = 0; S.trail = []; } render(app.scrollTop); return ask(); }
  if ('mark' in d) {
    const s = id(d.id), a = me().asks.find(a => a.stop === s), p = a?.places.find(p => p.id === +d.mark) || null;
    await act.landmark(s, p); again();
    return p ? flash(`${esc(p.name)} is on ${a.nums.length > 1 ? 'their pages' : N(a.nums[0]) + '’s page'} now. <button class="link" style="padding:0 6px" data-unmark="${s}">Undo</button>`) : undefined;
  }
  if (d.unmark) { await act.landmark(id(d.unmark), null); $('#flash')?.remove(); return again(); }
  if (d.unmet) { S.f.met = S.f.met.filter(m => m.num !== d.unmet); return again(); }
  if ('rough' in d) return void lost(S.at, 'rough');
  if ('mailagain' in d) { await mailLink(S.f.mail); return again(); }
  if ('rm' in d) { S.rm = d.rm; return again(); }
  if (d.edit) { go('edit'); S.f = { num: S.num, stop: id(d.edit) }; return again(); }
  if (d.rmyes) { S.rm = ''; await act.remove(id(d.rmyes), d.only || null); say('Stop removed.'); return again(); }
  if (d.more) { S[d.more] += 10; again(); if (d.more === 'feed') { await moreFeed(S.who === 'fol' ? 'feed:fol' : 'feed:all'); again(); } return; }
  if ('all' in d) { S.all = true; return again(); }
  if ('note' in d) { const t = `Meet ${who(S.f.num).name || 'penguin ' + S.f.num}! Scan the sticker on the bottom to see its travels and add your own.`; b.textContent = await phone.copy(t) ? 'Note copied' : 'Here’s the note:'; b.insertAdjacentHTML('afterend', `<span style="display:block;font-size:16px">“${esc(t)}”</span>`); return; }
  if ('share' in d) { const n = d.n || S.num, t = await phone.share(document.title = nameTitle(n), `${location.origin}${location.pathname}?see=${n}${d.share ? '&stop=' + d.share : ''}`); document.title = 'Found a Penguin'; if (t) flash(esc(t)); return; }
  if (d.hint) { const x = hiddenNow().find(x => String(x.id) === d.hint); if (x?.photo) { vl = [x]; vi = 0; drawView(); } return; }
  if (d.view) { const all = S.at === 'home' || S.at === 'about' ? feed(S.at === 'home' && S.who === 'fol') : S.at === 'spot' ? stops('spot:' + S.spot) : stops(d.n); vl = all.filter(x => x.photo && !reported(x)); vi = Math.max(0, vl.findIndex(x => String(x.id) === d.view)); if (vl.length) drawView(); return; }
  if (d.onmap || d.full) { step(); S.mapNum = d.n || d.full; S.focus = d.onmap ? id(d.onmap) : 0; return show('map'); }
  if (d.peng) { shut(); step(); return look(d.peng); }
  if (d.spot) { shut(); if (S.at === 'spot' && S.spot === d.spot) return; step(); S.spot = d.spot; S.seen = 10; return show('spot'); }
  if ('install' in d) { if (await phone.install()) { say('The game is on your home screen.'); S.trail = []; show('home'); } return; }
  if ('camera' in d) { try { const p = await phone.takePhoto(d.camera === 'pick'); if (p) { S.f.photo = p; again(); } } catch { flash('That photo didn’t work. Please try again.'); } return; }
  if (!d.go) return;

  // answer first, then move. The button waits while the phone finds the spot
  const from = S.at, n = focused(b), here = { at: S.at, f: { ...S.f }, num: S.num, all: S.all, mapNum: S.mapNum, focus: S.focus, spot: S.spot, top: app.scrollTop };
  if (d.set) {
    const text = b.innerHTML, slow = setTimeout(() => { if (['place', 'stop', 'hide', 'near', 'log', 'hiding', 'remember'].includes(d.set)) b.textContent = 'Finding this spot…'; }, 250);
    d.busy = 1;
    let ok; try { ok = await SET[d.set](n); } finally { clearTimeout(slow); delete d.busy; if (b.isConnected) b.innerHTML = text; }
    if (ok === false || S.at !== from) return;
  }
  if (d.go === from) { if (d.set) return show(from, app.scrollTop); return; }
  if (['log', 'edit', 'name', 'rename', 'look'].includes(from) && d.go === 'page') S.trail = [];
  else if (d.go === 'home' || (d.go === 'find' && from === 'noloc')) S.trail = [];
  else if (d.go === 'page' && from === 'hello') S.trail = [];
  else if (d.go === 'msgs' && S.trail.some(t => t.at === 'msgs')) S.trail = S.trail.slice(0, S.trail.findIndex(t => t.at === 'msgs'));
  else if (from === 'write') { const i = S.trail.findLastIndex(t => ['about', 'privacy'].includes(t.at)); if (i < 0) { S.trail = []; return show('home'); } const to = S.trail[i].at; S.trail = S.trail.slice(0, i); return show(to); }
  else if (from !== 'noloc') {
    // questions that were just settled aren't somewhere to go back to
    const saved = { name: ['name', 'hello', 'rename'], place: ['where'], keepPhoto: ['photo'], hide: ['hide'], left: ['gone', 'hide'], gave: ['gone'], away: ['home'] }[d.set] || [];
    if (!saved.includes(from) && (!['follow', 'left'].includes(from) || ['email', 'install'].includes(d.go))) S.trail.push(here);
    if (['follow', 'left'].includes(d.go)) S.trail = [];
  }
  show(d.go);
});
const nameTitle = n => `${who(n).name ? who(n).name + '’s adventures' : 'Penguin ' + n} | Found a Penguin`;

/* ---------- starting up ---------- */
addEventListener('online', () => { net.bad = ''; net.onchange(); });
addEventListener('offline', () => { wasOff = true; quietly(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (['rename', 'where', 'next'].includes(S.at)) mineToo(); return; } // they said how they met, so it counts even if they stop here
  stale(); ask(); flush();
});
setInterval(() => { if (off() && navigator.onLine && !document.hidden) need('me', 0).then(() => { if (!off()) flush(); }); }, 15000); // is it back yet?

/* ---------- links that open the app at one spot: from notifications, emails and shared pages ---------- */
async function openLink(link) {
  if (link.mail) { S.trail = []; show('loading'); await mailLink(link.mail); show('mail'); return true; }
  if (link.see) {
    if (!me().mine.length && (!link.stop || !me().follows.size)) S.link = link.see;
    Object.assign(S, { num: link.see, jump: link.stop, rm: link.take ? String(link.stop) : '' });
    S.all = !!link.stop; show('page');
    if (link.stop) need('page:' + link.see, 0).then(() => setTimeout(() => { if (S.jump === link.stop && S.at === 'page' && !off()) { S.jump = 0; flash('That stop has been taken down. Here’s the rest of the story.'); } }, 400));
    return true;
  }
  if (!link.go) return false;
  if (link.n && link.go !== 'home') {
    if (!mineOf(link.n)) await need('me', 0);
    if (!mineOf(link.n)?.has) return openLink({ see: link.n });
    S.me = link.n; S.trail = []; show('home'); step(); S.f = { num: link.n };
    if (link.go === 'log') await SET.log(link.n); if (link.go === 'hide') await SET.hiding(link.n);
    show(link.go); return true;
  }
  if (link.go === 'fol') S.who = 'fol'; if (link.n) S.me = S.first = link.n;
  show(link.go === 'fol' ? 'home' : link.go); return true;
}
// a notification was tapped while the app was open. Back returns to whatever they were in the middle of
navigator.serviceWorker?.addEventListener('message', e => { if (typeof e.data?.open !== 'string') return; shut(); stale(); if (BROWSE.includes(S.at)) S.trail = []; else step(); openLink(phone.readLink(e.data.open)); });

(async () => {
  document.head.append(Object.assign(document.createElement('link'), { rel: 'manifest', href: phone.kind === 'iphone' ? 'iphone.webmanifest' : 'app.webmanifest' }));
  try { sessionStorage.removeItem('tried'); } catch {}
  await openStore(); learnStyles(kv.get('styles')); drawStyles(); wakeUp(); token();
  S.scanner = phone.canScan();
  const link = phone.readLink(location.href);
  clean(); // the sticker's key shouldn't stay in the address bar, where it could be shared by accident
  if (link.carry && phone.installed()) try { await rpc('carry_use', { p_code: link.carry }); await need('me', 0); } catch {}
  if (link.old?.key && !mineOf(link.old.num)) keep('later', { num: link.old.num, key: link.old.key });
  if (link.scan) await open(link.scan);
  else if (await openLink(link)) ;
  else if (link.carry && phone.installed() && me().messages?.way === 'wait') show('msgs');
  else if (!resume()) { try { say(sessionStorage.getItem('said') || ''); sessionStorage.removeItem('said'); } catch {} show('home'); }
  need('me').then(checkMessages); flush();
  rpc('styles').then(v => { keep('styles', v); if (learnStyles(v)) { drawStyles(); if (BROWSE.includes(S.at)) again(); } }).catch(() => {}); // any styles Ben has added
  let plain = ''; try { plain = localStorage.getItem('noOffline'); } catch {} // for test browsers that can't run the offline helper
  if ('serviceWorker' in navigator && !plain) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.test = { S, again, act, me, stops, feed, hidden, kv, net, maps: () => maps, flush, read, repKey };
