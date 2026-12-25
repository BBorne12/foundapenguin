// Everything the screens show. It's always the server's last answer plus whatever this phone hasn't sent yet,
// so a tap shows straight away, with or without signal.
import { kv, keep, outbox, add, drop, reload } from './store.js';
import { rpc, upload, placeName, tidy, fileUrl, off, No, Later } from './api.js';

export const events = { changed() {}, refused() {}, sent() {} };

/* ---------- who's who: the name and style of every penguin we've heard of ---------- */
const people = new Map();
const meet = w => { if (w?.num) people.set(w.num, { num: w.num, name: w.name ?? null, style: w.style || people.get(w.num)?.style || '' }); };
const learn = v => {
  for (const x of Array.isArray(v) ? v : v?.mine || v?.stops || []) {
    if (!x || typeof x !== 'object') continue;
    if ('style' in x) meet(x);
    if (Array.isArray(x.with)) x.with.forEach(meet);
  }
  if (v && 'style' in v) meet(v);
  v?.news?.forEach(x => meet(x.who));
};
export const knows = num => people.has(num);
export const who = num => mineOf(num) || people.get(num) || { num, name: null, style: '' };
export const nameOf = num => who(num).name || 'Penguin ' + num;
export const introduce = meet;

/* ---------- asking for things: show what we had, fetch what's new, say so if it's different ---------- */
const asked = new Map();
const ASK = {
  me: () => rpc('me'), find: () => rpc('find'), map: () => rpc('map'), fols: () => rpc('follows'), marks: () => rpc('landmarks'), board: () => rpc('board'),
  'feed:all': () => rpc('feed', { p_limit: 20 }), 'feed:fol': () => rpc('feed', { p_limit: 20, p_following: true }),
};
export function wakeUp() { for (const v of kv.values()) if (v && typeof v === 'object') learn(v); }
export async function need(k, fresh = 20000) {
  if (asked.get(k) > Date.now() - fresh) return kv.get(k);
  asked.set(k, Date.now());
  try {
    const v = await (ASK[k] || (k.startsWith('spot:') ? () => rpc('spot', { p_id: +k.slice(5) }) : () => rpc('page', { p_num: k.slice(5) })))();
    const same = JSON.stringify(v) === JSON.stringify(kv.get(k)) && kv.has(k);
    if (!same) { learn(v); keep(k, v); if (k === 'feed:all' || k === 'feed:fol') older[k] = null; tick(); events.changed(k); }
    if (/^(page|feed|spot)/.test(k)) nameTowns(v?.stops || v || []);
    return v;
  } catch (e) { if (!(e instanceof Later || e instanceof No)) console.error(e); asked.delete(k); if (!kv.has(k)) events.changed(k); return kv.get(k); }
}
export const stale = () => asked.clear();
// a stop can arrive before its town has been looked up. Whoever sees it first asks
const looked = new Set();
async function nameTowns(list) {
  const l = list.filter(x => !x.city && !looked.has(x.id)).slice(0, 3); l.forEach(x => looked.add(x.id));
  let any = false; for (const x of l) if (await placeName(x.lat, x.lng)) any = true;
  if (any) refresh();
}
// older adventures, only kept while the page is open
const older = {};
export async function moreFeed(k) {
  const l = [...(kv.get(k) || []), ...(older[k]?.list || [])];
  if (!l.length || older[k]?.end) return;
  try { const m = await rpc('feed', { p_limit: 20, p_following: k === 'feed:fol', p_before: l.at(-1).at }); learn(m); older[k] = { list: [...(older[k]?.list || []), ...m], end: m.length < 20 }; } catch {}
}
export const feedEnded = k => older[k] ? older[k].end : (kv.get(k) || []).length < 20;

/* ---------- things done on this phone ---------- */
const uuid = () => crypto.randomUUID?.() || '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
const ids = () => kv.get('ids') || {};       // our own name for a stop -> the server's number for it
const real = ref => typeof ref === 'number' ? ref : ids()[ref];
let sent = [];                               // sent, but the server's next answer hasn't come back yet
let sending = 0;
const all = () => [...sent, ...outbox];
const same = (a, b) => a === b || (real(a) !== undefined && real(a) === real(b));
export const waiting = () => outbox.filter(o => !['photo', 'take', 'news'].includes(o.do) && !o.quiet).length;

let version = 0, cache = null;
const tick = () => { version++; };
const queue = async op => { const saved = add(op); tick(); events.changed('mine'); try { op = await saved; } catch { /* storage is full: it stays in memory and sends now */ } flush(); return op; };
// changing your mind before it's sent just cancels the first one
const swap = async (key, op, already) => {
  const old = outbox.filter(o => o.key === key && o.id !== sending);
  if (old.length) drop(old.map(o => o.id)).catch(() => {});
  tick();
  if (already()) { events.changed('mine'); return flush(); }
  return queue({ ...op, key });
};

export const act = {
  take: (num, how) => queue({ do: 'take', num, how }),
  name: (num, name) => queue({ do: 'name', num, name }),
  mineNow: num => queue({ do: 'mineNow', num }),
  letGo: (num, how) => queue({ do: 'letGo', num, how }),
  async stop(s) { const cid = uuid(); await queue({ do: 'stop', cid, kind: 'stop', note: '', met: [], ...s }); return cid; },
  photo: (on, buf, spot) => queue({ do: 'photo', ...on, buf, lat: spot?.lat, lng: spot?.lng }),
  edit: (stop, note) => queue({ do: 'edit', stop, note }),
  // place: {id, name}, or null for "none of these"
  landmark: (stop, place) => swap('landmark' + (real(stop) ?? stop), { do: 'landmark', stop, place }, () => false),
  async hide(h) { const cid = uuid(); await queue({ do: 'hide', cid, note: '', ...h }); return cid; },
  async stillHave(num) {
    const i = outbox.findLastIndex(o => o.num === num && ['letGo', 'hide'].includes(o.do)), o = outbox[i];
    if (o && o.id !== sending) { drop([o.id, ...outbox.filter(p => p.do === 'photo' && p.hide === o.cid && o.cid).map(p => p.id)]).catch(() => {}); tick(); return events.changed('mine'); }
    return queue({ do: 'stillHave', num });
  },
  async remove(stop, num) {
    const o = outbox.find(o => o.do === 'stop' && o.cid === stop);
    if (o && o.id !== sending && !num) { drop(outbox.filter(p => p === o || p.stop === stop).map(p => p.id)).catch(() => {}); tick(); return events.changed('mine'); }
    return queue({ do: 'remove', stop, num: num || null });
  },
  follow: (num, on) => swap('follow' + num, { do: 'follow', num, on }, () => me().follows.has(num) === on),
  pebble: (stop, on) => swap('pebble' + stop, { do: 'pebble', stop, on }, () => me().pebbled.has(stop) === on),
  looked: (hide, seen) => swap('looked' + hide, { do: 'looked', hide, seen }, () => (me().looked.get(hide) ?? null) === seen),
  report: r => swap('report' + repKey(r), { do: 'report', ...r }, () => false),
  unreport: r => swap('report' + repKey(r), { do: 'unreport', ...r }, () => !me().reported.has(repKey(r))),
  write: l => queue({ do: 'write', cid: uuid(), ...l }),
  newsRead: () => queue({ do: 'news' }),
  // way: phone, email, wait (installing first), off, or left out to change only the boxes
  messages: o => queue({ do: 'messages', ...o }),
};
// a photo and its words are one thing to the person reporting it
export const repKey = r => r.kind === 'name' ? 'name' + r.num : r.kind === 'hint' ? 'hint' + r.hide : 'stop' + r.stop;

/* ---------- this phone's penguins ---------- */
const DO = {
  take(m, o) {
    let x = m.mine.find(x => x.num === o.num);
    if (!x) m.mine.push(x = { ...(people.get(o.num) || { num: o.num, name: null }), stops: 0 });
    const kept = x.has && !x.buddy;
    Object.assign(x, { has: true, buddy: o.how === 'traveling', gone: null, moved: false, hide: null });
    if (!kept) Object.assign(x, { since: o.at, chapter: ['found', 'given'].includes(o.how) ? 'new' : x.chapter ?? 'now', can_name: o.how !== 'traveling' && (!x.name || o.how !== 'back') });
  },
  name(m, o) { const x = m.mine.find(x => x.num === o.num); if (x) { x.can_name = !x.name && x.chapter === 'new'; x.name = o.name; } },
  letGo(m, o) { const x = m.mine.find(x => x.num === o.num); if (x) Object.assign(x, { has: false, gone: o.how, can_undo: true, can_name: false }); },
  hide(m, o) { const x = m.mine.find(x => x.num === o.num); if (x) Object.assign(x, { has: false, gone: 'hid', can_undo: true, can_name: false, hide: { id: o.cid, city: o.place?.city, region: o.place?.region, country: o.place?.country, state: 'out', wait: !real(o.cid) } }); },
  stillHave(m, o) { const x = m.mine.find(x => x.num === o.num); if (x) Object.assign(x, { has: true, buddy: x.gone === 'away', gone: null, hide: null }); },
  mineNow(m, o) { const x = m.mine.find(x => x.num === o.num); if (x) x.buddy = false; },
  stop(m, o) { for (const n of o.nums) { const x = m.mine.find(x => x.num === n); if (x) x.stops++; } },
  landmark(m, o) { m.asks = m.asks.filter(a => !same(a.stop, o.stop)); },
  remove(m, o) { m.asks = m.asks.filter(a => !same(a.stop, o.stop) || (o.num && a.nums.length > 1)); },
  follow(m, o) { m.follows[o.on ? 'add' : 'delete'](o.num); },
  pebble(m, o) { m.pebbled[o.on ? 'add' : 'delete'](o.stop); },
  looked(m, o) { o.seen === null ? m.looked.delete(o.hide) : m.looked.set(o.hide, o.seen); },
  report(m, o) { m.reported.add(repKey(o)); },
  unreport(m, o) { m.reported.delete(repKey(o)); },
  news(m) { m.news = []; },
  messages(m, o) {
    const c = m.messages, flags = { reminders: o.reminders ?? c?.reminders ?? false, weekly: o.weekly ?? c?.weekly ?? false };
    if (o.way === 'off') m.messages = null;
    else if (!o.way || (o.way === 'wait' && c)) { if (c) m.messages = { ...c, ...flags }; }
    else m.messages = { ...c, ...flags, way: o.way, email: o.email || null, confirmed: o.way === 'phone' || (m.account && m.account.toLowerCase() === o.email?.toLowerCase()) || (c?.way === 'email' && c.confirmed && c.email?.toLowerCase() === o.email?.toLowerCase()) };
  },
};
export function me() {
  if (cache?.version === version) return cache.m;
  const b = kv.get('me') || {};
  const m = {
    mine: (b.mine || []).map(x => ({ ...x })), follows: new Set(b.follows), pebbled: new Set(b.pebbled), news: b.news || [], asks: b.asks || [], messages: b.messages || null, account: b.account || null,
    looked: new Map((b.looked || []).map(l => [l.hide, l.seen])),
    reported: new Set((b.reported || []).map(r => repKey({ ...r, stop: r.entry }))),
  };
  cache = { version, m };
  for (const o of all()) DO[o.do]?.(m, o);
  m.mine.sort((a, b) => b.has - a.has || (a.has ? a.since < b.since ? -1 : 1 : a.since < b.since ? 1 : -1));
  return m;
}
export const mineOf = num => me().mine.find(x => x.num === num);
export const held = () => me().mine.filter(x => x.has);

/* ---------- stops, with this phone's own unsent ones and changes mixed in ---------- */
const blobs = new Map();
const picture = o => { if (!blobs.has(o.id)) blobs.set(o.id, URL.createObjectURL(new Blob([o.buf], { type: 'image/jpeg' }))); return blobs.get(o.id); };
let mineSent = []; // our own stops from this visit, until the server's list has them
const removed = () => kv.get('removed') || [];
const touch = (list, num) => {
  const ops = all(), stops = [...mineSent, ...outbox.filter(o => o.do === 'stop' && !mineSent.some(s => s.cid === o.cid))];
  const extra = stops.filter(o => !list.some(x => same(x.id, o.cid))).flatMap(o => {
    const ours = o.nums.map(n => ({ num: n, guest: false })), met = o.met.map(n => ({ num: n.num, guest: true })), here = [...ours, ...met];
    return here.filter(h => num ? h.num === num : h.num === o.nums[0]).map(h => ({
      id: real(o.cid) ?? o.cid, num: h.num, kind: o.kind, at: o.at, city: o.place?.city || null, region: o.place?.region, country: o.place?.country, lat: o.lat, lng: o.lng, accuracy: o.accuracy,
      note: o.note, chapter: h.guest ? null : mineOf(h.num)?.chapter, guest: h.guest, mine: true, photo: null, pebbles: 0, with: here.filter(x => x.num !== h.num), wait: !real(o.cid) }));
  });
  const gone = ops.filter(o => o.do === 'remove');
  return [...extra, ...list].filter(x => !removed().includes(x.id) && !gone.some(o => same(o.stop, x.id) && (!o.num || o.num === x.num))).map(x => {
    const off = gone.filter(o => same(o.stop, x.id) && o.num).map(o => o.num);
    if (off.length) x = { ...x, with: x.with.filter(w => !off.includes(w.num)) };
    if (!x.mine) return x;
    for (const o of [...mineSent.flatMap(s => s.after || []), ...ops]) {
      if (!same(o.stop, x.id)) continue;
      if (o.do === 'edit') x = { ...x, note: o.note };
      if (o.do === 'landmark') x = { ...x, landmark: o.place };
      if (o.do === 'photo' && !x.photo) x = { ...x, photo: picture(o) };
    }
    return x;
  }).sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : 0);
};
export const page = num => kv.get('page:' + num);
// a penguin's stops, or everyone's at one landmark: 'spot:12'
export const stops = num => String(num).startsWith('spot:') ? touch(kv.get(num)?.stops || []).filter(x => x.landmark?.id === +num.slice(5)) : touch(page(num)?.stops || [], num);
export function feed(following) {
  const k = following ? 'feed:fol' : 'feed:all', f = me().follows, l = [...(kv.get(k) || []), ...(older[k]?.list || [])];
  if (!following) return touch(l);
  for (const x of kv.get('feed:all') || []) if (!l.some(y => y.id === x.id)) l.push(x);
  return touch(l).filter(x => f.has(x.num));
}
export const pebbles = x => x.pebbles - (x.gave ? 1 : 0) + (me().pebbled.has(x.id) ? 1 : 0);
export const photoUrl = f => f.startsWith('blob:') ? f : fileUrl(f);

/* ---------- hidden penguins ---------- */
export const hidden = () => (kv.get('find') || []).filter(h => !mineOf(h.num)?.has).map(h => {
  const l = me().looked.get(h.id), own = mineOf(h.num)?.hide?.id === h.id;
  return { ...h, own, looked: l, state: h.state === 'found' ? 'found' : l === false ? 'gone' : l === true ? 'out' : h.state, seen_at: l === true ? h.seen_at || new Date().toISOString() : h.seen_at };
});

/* ---------- sending, one at a time and in order ---------- */
const SEND = {
  take: o => rpc('take', { p_num: o.num, p_how: o.how, p_at: o.at }),
  name: o => rpc('name', { p_num: o.num, p_name: o.name }),
  letGo: o => rpc('let_go', { p_num: o.num, p_how: o.how }),
  stillHave: o => rpc('still_have', { p_num: o.num }),
  mineNow: o => rpc('mine_now', { p_num: o.num }),
  async stop(o) {
    const r = await rpc('save_stop', { p_client: o.cid, p_nums: o.nums, p_lat: o.lat, p_lng: o.lng, p_accuracy: o.accuracy, p_note: o.note, p_at: o.at, p_kind: o.kind, p_met: o.met.map(({ num, key }) => ({ num, key })) });
    keep('ids', { ...ids(), [o.cid]: r.id });
    mineSent.push({ ...o, after: [] });
    if (!r.stop?.city) placeName(o.lat, o.lng).then(p => p && refresh());
  },
  async hide(o) {
    const r = await rpc('hide', { p_client: o.cid, p_num: o.num, p_lat: o.lat, p_lng: o.lng, p_accuracy: o.accuracy, p_note: o.note, p_at: o.at });
    keep('ids', { ...ids(), [o.cid]: r.id });
    if (!o.place) placeName(o.lat, o.lng).then(p => p && refresh());
  },
  async photo(o) {
    const id = real(o.stop ?? o.hide);
    if (!id) return; // its stop couldn't be saved, or was removed
    try {
      const f = await rpc('photo', { [o.hide ? 'p_hide' : 'p_entry']: id, p_lat: o.lat, p_lng: o.lng, p_at: o.at });
      try { await upload(f, o.buf); } catch (e) { if (e instanceof Later) throw e; /* it may have arrived last time; the next line checks */ }
      await rpc('photo_done', { p_file: f.file });
    } catch (e) { if (e.message !== 'has_photo') throw e; }
  },
  edit: o => real(o.stop) && rpc('edit_stop', { p_id: real(o.stop), p_note: o.note }),
  landmark: o => real(o.stop) && rpc('landmark', { p_id: real(o.stop), p_landmark: o.place?.id ?? null }),
  async remove(o) { const id = real(o.stop); if (!id) return; await rpc('remove_stop', { p_id: id, p_num: o.num }); if (!o.num) keep('removed', [...removed(), id].slice(-200)); tidy(); },
  follow: o => rpc('follow', { p_num: o.num, p_on: o.on }),
  pebble: o => rpc('pebble', { p_id: real(o.stop), p_on: o.on }),
  looked: o => rpc('hide_report', { p_hide: o.hide, p_seen: o.seen }),
  report: o => rpc('report', { p_kind: o.kind, p_num: o.num, p_entry: o.stop ?? null, p_hide: o.hide ?? null, p_reason: o.reason, p_words: o.words || '' }),
  unreport: o => rpc('unreport', { p_kind: o.kind, p_num: o.num, p_entry: o.stop ?? null, p_hide: o.hide ?? null }),
  write: o => rpc('write', { p_client: o.cid, p_body: o.body, p_email: o.email || null, p_num: o.num || null }),
  news: () => rpc('news_read'),
  messages: o => rpc('messages', { p_way: o.way ?? null, p_push: o.push ?? null, p_email: o.email ?? null, p_num: o.num ?? null, p_reminders: o.reminders ?? null, p_weekly: o.weekly ?? null, p_tz: o.tz ?? null }),
};
let busy = false, again = 0, tries = 0;
export async function flush() {
  if (busy || !navigator.onLine) return;
  busy = true;
  let n = 0;
  const go = async () => {
    await reload().catch(() => {});
    while (outbox.length) {
      const o = outbox[0];
      sending = o.id;
      try { await SEND[o.do](o); n++; } catch (e) {
        if (e instanceof Later) throw e;
        if (!(e instanceof No)) console.error(e);
        if (o.do === 'stop') await drop(outbox.filter(p => p.stop === o.cid).map(p => p.id));
        events.refused(o, e.message);
        await drop(o.id); tick(); continue;
      }
      sent.push(o);
      if (['edit', 'photo', 'landmark'].includes(o.do)) mineSent.find(s => same(s.cid, o.stop))?.after.push(o);
      await drop(o.id); tick();
    }
  };
  // only one tab sends at a time
  try { await (navigator.locks ? navigator.locks.request('outbox', go) : go()); tries = 0; }
  catch { clearTimeout(again); again = setTimeout(flush, Math.min(15000 * 2 ** tries++, 300000)); }
  sending = 0; busy = false;
  if (n) { await refresh(); events.sent(n); }
  if (outbox.length && !tries) flush(); // something was added just as we finished
}
async function refresh() {
  stale();
  const was = sent;
  await need('me', 0);
  if (!off()) { sent = sent.filter(o => !was.includes(o)); tick(); }
  events.changed('all');
}
