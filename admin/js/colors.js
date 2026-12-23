import { PAINT } from '../../js/penguins.js';
/* Guess which saved colors a photo shows. The photo never leaves the device. */
const FILAMENT = {black:'Black',white:'White',beige:'Beige',orange:'Orange',wood:'Wood',royal:'Blue, bright',acid:'Acid Green',blue:'Blue, deep',sky:'Blue, sky',red:'Red',green:'Green',marble:'Marble',silver:'Silver',copper:'Copper',cosmic:'Cosmic',titanium:'Titanium',bluegreen:'BlueGreen',sunset:'RedBlueYellow'};
const SPOTS = {body:[[.5,.13],[.4,.17],[.6,.17],[.07,.6],[.93,.6]], front:[[.5,.62],[.4,.7],[.6,.7],[.5,.78]], trim:[[.52,.4],[.2,.88],[.26,.9],[.76,.9],[.82,.88]]};
const lab = ([r,g,b]) => { const f = v => { v /= 255; return v > .04045 ? ((v+.055)/1.055)**2.4 : v/12.92; }; const R=f(r),G=f(g),B=f(b);
  const h = t => t > .008856 ? Math.cbrt(t) : 7.787*t+16/116; const x=h((.4124*R+.3576*G+.1805*B)/.9505), y=h(.2126*R+.7152*G+.0722*B), z=h((.0193*R+.1192*G+.9505*B)/1.089);
  return [116*y-16, 500*(x-y), 200*(y-z)]; };
const rgb = h => [1,3,5].map(i => parseInt(h.slice(i,i+2),16));
const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2,'0')).join('');
function sample(ctx, size, [u,v]) { const w = Math.max(5, Math.round(size*.05)), d = ctx.getImageData(Math.max(0,Math.round(u*size-w/2)), Math.max(0,Math.round(v*size-w/2)), w, w).data, ch = [[],[],[]];
  for (let i=0;i<d.length;i+=4) for (let k=0;k<3;k++) ch[k].push(d[i+k]);
  return ch.map(a => a.sort((p,q)=>p-q)[a.length>>1]); }
function guess(ctx, size) {
  const out = {};
  for (const [area, pts] of Object.entries(SPOTS)) {
    const seen = pts.map(p => sample(ctx, size, p));
    const rank = Object.entries(PAINT).map(([k,[c,,extra]]) => { const refs = (extra || [c]).map(h => lab(rgb(h)));
      const ds = seen.map(s => { const a = lab(s); return Math.min(...refs.map(b => { const ca=Math.hypot(a[1],a[2]), cb=Math.hypot(b[1],b[2]); return Math.hypot((a[0]-b[0])*.45, a[1]-b[1], (a[2]-b[2])*(cb<12&&ca<34?.45:1)); })); }).sort((p,q)=>p-q);
      return [k, ds[ds.length>>1]]; }).sort((p,q) => p[1]-q[1]);
    const mid = seen.map(s => [s, lab(s)[0]]).sort((p,q)=>p[1]-q[1])[seen.length>>1][0];
    out[area] = {top: rank.slice(0,3).map(r=>r[0]), seen: hex(mid)};
  }
  return out;
}
export { FILAMENT, sample, guess, hex };
