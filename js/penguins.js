// The drawn penguins: one drawing, three painted areas, one finish per area. Add a style here and it works everywhere.
const PAINT = {
  black:['#1d2024'], white:['#ffffff'], beige:['#efe6d3'], orange:['#f57f2c'], wood:['#b67a3c'],
  royal:['#2440d8'], acid:['#8fe01e'], blue:['#1f78b8'], sky:['#1690e0'], red:['#d3202a'], green:['#2e8b3d'],
  marble:['#eceef0','speckled'], silver:['#c3cbd2','shiny'], copper:['#c56a50','shiny'],
  cosmic:['#3a2b45','sparkly'], titanium:['#2b3040','sparkly'],
  bluegreen:['#2fbf7c','shifting',['#1b6fae','#2fbf7c','#86eda6']],
  sunset:['#b03a86','shifting',['#3b86ad','#b03a86','#d9925a']]
};
const STYLES = [
  ['Black/Marble/Orange','black','marble','orange'],
  ['BlueGreen','bluegreen','bluegreen','bluegreen'],
  ['Titanium/White/Orange','titanium','white','orange'],
  ['Cosmic/Wood/Copper','cosmic','wood','copper'],
  ['Marble','marble','marble','marble'],
  ['RedBlueYellow','sunset','sunset','sunset'],
  ['Christmas','red','white','green'],
  ['Blue/White/Orange','blue','white','orange'],
  ['Cosmic/Silver/Orange','cosmic','silver','orange'],
  ['Titanium/Marble/Orange','titanium','marble','orange'],
  ['Black/Blue/Acid Green','black','royal','acid'],
  ['Copper','copper','copper','copper'],
  ['Black/Beige/Copper','black','beige','copper'],
  ['Black/White/Orange','black','white','orange'],
  ['Rivers','sky','silver','orange'],
  ['Black/Silver/Copper','black','silver','copper']
];
const mix = (a, b, k) => '#' + [1,3,5].map(i => Math.round(parseInt(a.slice(i,i+2),16)*(1-k) + parseInt(b.slice(i,i+2),16)*k).toString(16).padStart(2,'0')).join('');
const light = h => (parseInt(h.slice(1,3),16)*.3 + parseInt(h.slice(3,5),16)*.59 + parseInt(h.slice(5,7),16)*.11) / 255;
function pengArt([, body, front, trim], id) {
  const stops = a => a.map((c,i) => `<stop offset="${i/(a.length-1)}" stop-color="${c}"/>`).join('');
  const U = 'gradientUnits="userSpaceOnUse"';
  const dots = (n, seed, r, fills) => { let s = seed, o = ''; const rnd = () => (s = (s*16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) o += `<circle cx="${(rnd()*200).toFixed(1)}" cy="${(rnd()*200).toFixed(1)}" r="${(r*(.6+rnd()*.7)).toFixed(1)}" fill="${fills[i % fills.length]}"/>`; return o; };
  let defs = '';
  const paint = (slot, name) => {
    const [c, finish, extra] = PAINT[name], k = id + slot;
    if (finish === 'shiny') defs += `<linearGradient id="${k}" ${U} x1="10" y1="0" x2="190" y2="30">${stops([mix(c,'#000000',.28), c, mix(c,'#ffffff',.62), c, mix(c,'#000000',.12), mix(c,'#ffffff',.4), mix(c,'#000000',.22)])}</linearGradient>`;
    if (finish === 'shifting') defs += `<linearGradient id="${k}" ${U} x1="20" y1="10" x2="170" y2="190">${stops(extra)}</linearGradient>`;
    return { c, finish, fill: finish === 'shiny' || finish === 'shifting' ? `url(#${k})` : c, edge: light(c) < .3 ? mix(c,'#cfe9f2',.3) : mix(c,'#0b2b3a',.34) };
  };
  const B = paint('b', body), F = paint('f', front), T = paint('t', trim), one = body === front;
  const eye = light(B.c) < .3 ? mix(B.c,'#000000',.25) : mix(B.c,'#0b1a2a', one ? .72 : .5);
  const skin = p => p.finish === 'speckled' ? dots(90, 7, 1.1, ['#7d868e','#a9b0b6']) : p.finish === 'sparkly' ? dots(46, 11, .9, ['#8d86b8','#c9d3e8','#5f6a92']) : '';
  const BODY = 'M100 4C150 4 170 46 176 82C186 130 186 192 138 196H62C14 192 14 130 24 82C30 46 50 4 100 4Z';
  const WINGS = 'M30 78C6 94-6 128 0 144C6 158 30 150 36 136ZM170 78C194 94 206 128 200 144C194 158 170 150 164 136Z';
  const FACE = 'M100 86C97 60 86 47 69 47C52 47 43 61 43 76C31 72 24 83 26 96C30 116 62 126 100 126C138 126 170 116 174 96C176 83 169 72 157 76C157 61 148 47 131 47C114 47 103 60 100 86Z';
  const BELLY = 'M32 118H168C186 150 172 196 138 197H62C28 196 14 150 32 118Z';
  const feet = `<ellipse cx="46" cy="183" rx="26" ry="16" transform="rotate(16 46 183)"/><ellipse cx="154" cy="183" rx="26" ry="16" transform="rotate(-16 154 183)"/>`;
  const line = `stroke="${B.edge}" stroke-width="2.4" stroke-linejoin="round"`;
  const face = one ? `stroke="${F.edge}" stroke-width="2.4"` : '';
  return `<defs>${defs}<clipPath id="${id}x"><path d="${BODY}"/></clipPath><clipPath id="${id}y"><path d="${FACE}${BELLY}"/></clipPath><clipPath id="${id}w"><path d="${WINGS}${BODY}"/></clipPath></defs>
<path d="${WINGS}" fill="${B.fill}" ${line}/><path d="${BODY}" fill="${B.fill}" ${line}/>
<g clip-path="url(#${id}w)">${skin(B)}</g>
<g clip-path="url(#${id}x)"><path d="${BELLY}" fill="${F.fill}"/><path fill="#0b2b3a" opacity=".13" d="M34 116C60 134 140 134 166 116L168 126C140 142 60 142 32 126Z"/><path d="${FACE}" fill="${F.fill}" ${face}/>${one ? `<path d="${FACE}${BELLY}" fill="#fff" opacity=".14"/>` : ''}
<g clip-path="url(#${id}y)">${one ? '' : skin(F)}</g><path fill="#0b1a2a" opacity=".1" d="M150 0H200V200H128C168 160 172 60 150 0Z"/></g>
<g fill="${eye}"><circle cx="67" cy="84" r="12.5"/><circle cx="133" cy="84" r="12.5"/></g><g fill="#fff"><circle cx="63" cy="79" r="3.6"/><circle cx="129" cy="79" r="3.6"/></g>
<g fill="${T.fill}" ${one ? `stroke="${T.edge}" stroke-width="2.4"` : ''}><path d="M80 90C84 80 92 78 100 78S117 80 121 90C116 100 108 105 100 105S86 100 80 90Z"/>${feet}</g>
<path fill="#000" opacity=".14" d="M80 90C94 95 108 95 121 90C116 100 108 105 100 105S86 100 80 90Z"/>
<g fill="none" stroke="#000" stroke-opacity=".14" stroke-width="2"><path d="M28 184Q46 178 64 192M136 192Q154 178 172 184"/></g>`;
}
// styles Ben added after this was written: { styles: [{name, body, front, trim}], paints: [{id, finish, colors}] }
const learnStyles = v => {
  for (const p of v?.paints || []) PAINT[p.id] ||= p.finish === 'shifting' ? [p.colors[1], 'shifting', p.colors] : p.finish === 'plain' ? [p.colors[0]] : [p.colors[0], p.finish];
  const add = (v?.styles || []).filter(s => !STYLES.some(x => x[0] === s.name) && PAINT[s.body] && PAINT[s.front] && PAINT[s.trim]);
  STYLES.push(...add.map(s => [s.name, s.body, s.front, s.trim]));
  return add.length;
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export { PAINT, STYLES, pengArt, learnStyles, esc };
