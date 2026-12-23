/* Real QR codes, drawn as tight labels in one strip.
   Labels get knocked about, so the first choice is 29 squares with a quarter of the data repairable.
   Longer addresses fall back to less repair. */
function qr(text) {
  const AN = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:', an = [...text].every(c => AN.includes(c));
  const need = an ? 13 + Math.floor(text.length/2)*11 + (text.length%2)*6 : 12 + text.length*8;
  const pick = [[3,'Q',34,18,2],[3,'M',44,26,1],[3,'L',55,15,1],[4,'L',80,20,1]].find(p => p[2]*8 >= need);
  if (!pick) throw Error('Address too long');
  const [ver, level, dc, ec, nb] = pick, N = ver*4+17, bits = [];
  const put = (v, n) => { for (let i=n-1;i>=0;i--) bits.push(v>>i&1); };
  put(an?2:4,4); put(text.length, an?9:8);
  if (an) for (let i=0;i<text.length;i+=2) i+1<text.length ? put(AN.indexOf(text[i])*45+AN.indexOf(text[i+1]),11) : put(AN.indexOf(text[i]),6);
  else for (const c of text) put(c.charCodeAt(0),8);
  put(0, Math.min(4, dc*8-bits.length)); while (bits.length%8) bits.push(0);
  const data = []; for (let i=0;i<bits.length;i+=8) data.push(parseInt(bits.slice(i,i+8).join(''),2));
  for (let p=0;data.length<dc;p^=1) data.push(p?17:236);
  const E=[],G=[]; for (let i=0,x=1;i<255;i++){E[i]=x;G[x]=i;x<<=1;if(x>255)x^=285;}
  const mul=(a,b)=>a&&b?E[(G[a]+G[b])%255]:0;
  let gen=[1]; for (let i=0;i<ec;i++){const n=Array(gen.length+1).fill(0);gen.forEach((g,j)=>{n[j]^=g;n[j+1]^=mul(g,E[i]);});gen=n;}
  const size=dc/nb, blocks=Array.from({length:nb},(_,b)=>{const D=data.slice(b*size,(b+1)*size),rem=[...D,...Array(ec).fill(0)];
    for (let i=0;i<size;i++){const f=rem[i];if(f)gen.forEach((g,j)=>rem[i+j]^=mul(g,f));} return [D,rem.slice(size)];});
  const all=[]; for (let i=0;i<size;i++) blocks.forEach(b=>all.push(b[0][i])); for (let i=0;i<ec;i++) blocks.forEach(b=>all.push(b[1][i]));
  const stream=all.flatMap(b=>[7,6,5,4,3,2,1,0].map(i=>b>>i&1));
  const M=Array.from({length:N},()=>Array(N).fill(null)), set=(r,c,v)=>{if(r>=0&&c>=0&&r<N&&c<N)M[r][c]=v;};
  for (const [r0,c0] of [[0,0],[0,N-7],[N-7,0]]) for (let r=-1;r<8;r++) for (let c=-1;c<8;c++) set(r0+r,c0+c,(r>=0&&r<7&&(c===0||c===6)||c>=0&&c<7&&(r===0||r===6)||r>1&&r<5&&c>1&&c<5)?1:0);
  for (let i=8;i<N-8;i++) M[6][i]=M[i][6]=i%2?0:1;
  const a=4*ver+10; for (let r=-2;r<3;r++) for (let c=-2;c<3;c++) M[a+r][a+c]=Math.max(Math.abs(r),Math.abs(c))!==1?1:0;
  const fixed=M.map(r=>r.map(v=>v!==null));
  for (let i=0;i<9;i++){fixed[8][i]=fixed[i][8]=true;if(i<8){fixed[8][N-1-i]=fixed[N-1-i][8]=true;}}
  let k=0; const order=[]; for (let c=N-1,up=true;c>0;c-=2,up=!up){if(c===6)c--;for(let i=0;i<N;i++){const r=up?N-1-i:i;for(const cc of[c,c-1])if(!fixed[r][cc])order.push([r,cc,stream[k++]||0]);}}
  const MASK=[(r,c)=>(r+c)%2,(r)=>r%2,(r,c)=>c%3,(r,c)=>(r+c)%3,(r,c)=>((r>>1)+Math.floor(c/3))%2,(r,c)=>r*c%2+r*c%3,(r,c)=>(r*c%2+r*c%3)%2,(r,c)=>((r+c)%2+r*c%3)%2];
  let best=null;
  MASK.forEach((f,m)=>{const Q=M.map(r=>r.slice());order.forEach(([r,c,b])=>Q[r][c]=b^(f(r,c)===0?1:0));
    let d=(({L:1,M:0,Q:3})[level]<<3|m),v=d<<10;for(let i=14;i>9;i--)if(v>>i&1)v^=1335<<(i-10);const F=((d<<10)|v)^21522,g=i=>F>>i&1;
    for(let i=0;i<15;i++){Q[i<6?i:i<8?i+1:N-15+i][8]=g(i);Q[8][i<8?N-1-i:i<9?7:14-i]=g(i);}Q[N-8][8]=1;
    let s=0,dark=0;const line=q=>{for(let i=0,j;i<N;i=j){for(j=i;j<N&&q[j]===q[i];j++);if(j-i>4)s+=j-i-2;}const t=q.join('');for(const p of['10111010000','00001011101'])for(let i=t.indexOf(p);i>=0;i=t.indexOf(p,i+1))s+=40;};
    for(let r=0;r<N;r++){line(Q[r]);line(Q.map(x=>x[r]));for(let c=0;c<N;c++){dark+=Q[r][c];if(r<N-1&&c<N-1&&Q[r][c]===Q[r+1][c]&&Q[r][c]===Q[r][c+1]&&Q[r][c]===Q[r+1][c+1])s+=3;}}
    s+=Math.floor(Math.abs(dark/N/N*20-10))*10;if(!best||s<best.s)best={s,Q};});
  return {N, level, Q: best.Q};
}
/* Sizes are for a label 1200 tall. cell = one square of the code. */
const LAYOUT = {
  below: {w:1394, cell:42, qx:172, qy:14, letter:116, edge:24, id:{size:142, y:1187}},
  side:  {w:1519, cell:47, qx:172, qy:12, letter:116, edge:24}
};
function drawLabel(x, left, n, address, layout, k = 1) {
  const L = LAYOUT[layout], code = qr(address), side = L.cell*25, cell = side/code.N, H = 1200;
  x.save(); x.translate(left, 0); x.scale(k, k); x.fillStyle = '#fff'; x.fillRect(0,0,L.w,H); x.fillStyle = '#000';
  const snap = v => Math.round(v*k)/k, X = i => snap(L.qx+i*cell), Y = i => snap(L.qy+i*cell);
  for (let r=0;r<code.N;r++) for (let c=0;c<code.N;c++) if (code.Q[r][c]) x.fillRect(X(c), Y(r), X(c+1)-X(c), Y(r+1)-Y(r));
  const word = (t, cx, turn) => { x.save(); x.translate(cx, H/2); x.rotate(turn); x.font = `900 ${L.letter/.716}px "Arial Black", Arial, sans-serif`; x.textAlign='left'; x.textBaseline='alphabetic';
    x.scale((H-28)/x.measureText(t).width,1); x.fillText(t,-x.measureText(t).width/2,L.letter/2); x.restore(); };
  word('FOUND ME?', L.edge+L.letter/2, -Math.PI/2); word(L.id ? 'SCAN ME!' : 'SCAN ME! '+n, L.w-L.edge-L.letter/2, Math.PI/2);
  if (L.id) { x.font = `700 ${L.id.size}px Arial, sans-serif`; x.textAlign='center'; x.textBaseline='alphabetic'; x.fillText('ID '+n, L.w/2, L.id.y); }
  x.restore(); return code;
}
export { qr, LAYOUT, drawLabel };
