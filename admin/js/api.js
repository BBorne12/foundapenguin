// Talking to the server as Ben. The sign-in lasts until he signs out on that phone.
const { api, key } = window.PENGUINS, SAVED = 'penguin-admin';
export class No extends Error {}     // the server said no, and why
export class Later extends Error {}  // no signal, or the server is having trouble
export class SignIn extends Error {} // the sign-in has run out

let me = null; // { access, refresh, until }
try { me = JSON.parse(localStorage.getItem(SAVED)); } catch {}
const keep = v => { me = v; try { v ? localStorage.setItem(SAVED, JSON.stringify(v)) : localStorage.removeItem(SAVED); } catch {} };
export const signedIn = () => !!me;

async function ask(path, { method = 'POST', body, type = 'application/json', bearer = key, raw, wait = 20000 } = {}) {
  let r;
  try {
    r = await fetch(api + path, { method, body, signal: AbortSignal.timeout(wait), headers: { apikey: key, authorization: 'Bearer ' + bearer, ...(body ? { 'content-type': type } : {}) } });
    if (raw && r.ok) return { status: r.status, body: await r.blob() };
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
    if (r.status >= 500 || r.status === 429) throw new Later('server');
    return { status: r.status, body: j };
  } catch (e) { throw e instanceof Later ? e : new Later('signal'); }
}
const take = b => keep({ access: b.access_token, refresh: b.refresh_token, until: Date.now() + (b.expires_in - 60) * 1000 });

export async function signIn(email, password) {
  const r = await ask('/auth/v1/token?grant_type=password', { body: JSON.stringify({ email, password }) });
  if (r.status !== 200) throw new No('wrong');
  take(r.body);
}
export async function signOut() {
  const old = me; keep(null);
  if (old) await ask('/auth/v1/logout?scope=local', { bearer: old.access }).catch(() => {});
}
let renewing = null;
// another tab may have renewed it first, so look again before asking
const renew = () => renewing ||= (async () => {
  let now = null; try { now = JSON.parse(localStorage.getItem(SAVED)); } catch {}
  if (now && now.refresh !== me?.refresh && now.until > Date.now()) { me = now; return; }
  const r = await ask('/auth/v1/token?grant_type=refresh_token', { body: JSON.stringify({ refresh_token: me.refresh }) });
  if (r.status !== 200) { keep(null); throw new SignIn(); }
  take(r.body);
})().finally(() => { renewing = null; });

async function asBen(path, o = {}) {
  if (!me) throw new SignIn();
  if (me.until < Date.now()) await renew();
  let r = await ask(path, { ...o, bearer: me.access });
  if (r.status === 401) { await renew(); r = await ask(path, { ...o, bearer: me.access }); }
  if (r.status === 401) { keep(null); throw new SignIn(); }
  if (r.status >= 400) throw new No(r.body?.message || 'http ' + r.status);
  return r.body;
}
export const rpc = (fn, args = {}) => asBen('/rest/v1/rpc/adm_' + fn, { body: JSON.stringify(args) });
export const upload = (bucket, file, blob) => asBen(`/storage/v1/object/${bucket}/${file}`, { body: blob, type: blob.type, wait: 90000 });
export const secretFile = path => asBen('/storage/v1/object/authenticated/' + path, { method: 'GET', raw: true });
export const fileUrl = f => `${api}/storage/v1/object/public/${f.split('/').map(encodeURIComponent).join('/')}`;
// looking up the town also fills it in on whatever was just hidden there
export const placeName = (lat, lng) => ask('/functions/v1/helper', { body: JSON.stringify({ do: 'place', lat, lng }) }).then(r => r.body?.city ? r.body : null, () => null);
export const tidy = () => ask('/functions/v1/helper', { body: '{"do":"tidy"}' }).catch(() => {});
