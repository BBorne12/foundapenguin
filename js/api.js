// Talking to the server. Three things can go wrong: no signal, the server is having trouble, or it said no.
import { token } from './store.js';
const { api, key } = window.PENGUINS;

export const net = { bad: '', onchange() {} };
export const off = () => !navigator.onLine || !!net.bad;
const now = why => { if (net.bad !== why) { net.bad = why; net.onchange(); } };

export class No extends Error {} // the server said no, and why: 'not_yours', 'too_far'...
export class Later extends Error {} // try again in a while

async function send(path, body, type = 'application/json', wait = 15000) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), wait);
  let r, text;
  try {
    r = await fetch(api + path, { method: 'POST', body, signal: stop.signal, headers: { apikey: key, authorization: 'Bearer ' + key, 'content-type': type } });
    text = await r.text();
  } catch { now('signal'); throw new Later('signal'); } finally { clearTimeout(t); }
  if (r.status >= 500 || r.status === 429) { now('server'); throw new Later('server'); }
  now('');
  let j = null;
  try { j = text ? JSON.parse(text) : null; } catch {}
  if (!r.ok) { if (j?.message === 'slow_down') throw new Later('slow_down'); throw new No(j?.message || 'http ' + r.status); }
  return j;
}

const OPEN = ['find', 'map', 'reach', 'board', 'landmarks', 'mail', 'styles']; // the same for everyone, so they don't ask which phone it is
export const rpc = (fn, args = {}) => send('/rest/v1/rpc/app_' + fn, JSON.stringify(OPEN.includes(fn) ? args : { p_token: token(), ...args }));
export const upload = (where, bytes) => send(`/storage/v1/object/${where.bucket}/${where.file}`, new Blob([bytes], { type: 'image/jpeg' }), 'image/jpeg', 90000);
export const fileUrl = f => `${api}/storage/v1/object/public/${f.split('/').map(encodeURIComponent).join('/')}`;

// the name of the town. Never worth holding anything up for
export async function placeName(lat, lng) {
  try {
    const r = await fetch(api + '/rest/v1/rpc/app_place', { method: 'POST', body: JSON.stringify({ p_lat: lat, p_lng: lng }), headers: { apikey: key, authorization: 'Bearer ' + key, 'content-type': 'application/json' } });
    const p = await r.json();
    return p?.city ? p : null;
  } catch { return null; }
}
// tidy: delete the files of removed photos. codes: send the code someone just asked for
export const tidy = (what = 'tidy') => fetch(api + '/functions/v1/helper', { method: 'POST', body: JSON.stringify({ do: what }), headers: { apikey: key, authorization: 'Bearer ' + key, 'content-type': 'application/json' } }).catch(() => {});
