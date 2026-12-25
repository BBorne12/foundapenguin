// What this phone remembers: a cupboard for things it has seen (kv), and a list of things waiting to be sent (outbox).
// If the browser won't let us keep anything, it all still works until the page is closed.
let db = null;
export const kv = new Map();
export let outbox = [];

const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finished = t => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); });

export async function openStore() {
  try {
    const r = indexedDB.open('penguins', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('outbox', { keyPath: 'id' }); };
    db = await Promise.race([done(r), new Promise((_, no) => setTimeout(no, 3000))]);
    const s = db.transaction('kv').objectStore('kv'), [keys, values] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]);
    keys.forEach((k, i) => kv.set(k, values[i]));
    await reload();
  } catch { db = null; }
}
// another tab may have added or sent something. What was added or dropped here while we were reading isn't in that answer yet, so it still counts
const saving = new Map(), dropped = new Set();
export async function reload() {
  if (!db) return;
  const l = await done(db.transaction('outbox').objectStore('outbox').getAll());
  outbox = [...l, ...[...saving.values()].filter(o => !l.some(x => x.id === o.id))].filter(o => !dropped.has(o.id)).sort((a, b) => a.id - b.id);
}

export function keep(k, v) {
  kv.set(k, v);
  if (db) try { db.transaction('kv', 'readwrite').objectStore('kv').put(v, k); } catch { /* full, or closed: it's still in memory */ }
}
export function forget(k) { kv.delete(k); if (db) try { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); return finished(t).catch(() => {}); } catch {} }

let last = 0;
export async function add(op) {
  op = { ...op, id: last = Math.max(last + 1, Date.now() * 10), at: op.at || new Date().toISOString() };
  outbox.push(op); saving.set(op.id, op); // if it can't be stored, it stays here until it's sent
  if (db) { const t = db.transaction('outbox', 'readwrite'); t.objectStore('outbox').put(op); await finished(t); saving.delete(op.id); }
  return op;
}
export async function drop(ids) {
  ids = [ids].flat(); ids.forEach(i => { dropped.add(i); saving.delete(i); });
  outbox = outbox.filter(o => !ids.includes(o.id));
  if (db) { const t = db.transaction('outbox', 'readwrite'); ids.forEach(i => t.objectStore('outbox').delete(i)); await finished(t); }
}

// the phone's own secret: a long random word nobody else has. It stands in for an account.
let secret = '';
export function token() {
  if (secret) return secret;
  try { secret = localStorage.getItem('phone') || ''; } catch {}
  if (!secret) {
    secret = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem('phone', secret); } catch {}
  }
  return secret;
}
