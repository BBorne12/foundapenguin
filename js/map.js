// The map: drag, pinch, wheel, tap. It draws OpenStreetMap's tiles with our own pins on top.
import { esc } from './penguins.js';
const $=(q,e=document)=>e.querySelector(q),rad=x=>x*Math.PI/180;
const wx=o=>(o+180)/360,wy=l=>{const r=rad(Math.max(-84,Math.min(84,l)));return(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2};
/* very rough land shapes, only seen while the street map is loading or if there is no signal */
const LAND=[[[-168,66],[-156,71],[-128,70],[-95,72],[-82,68],[-94,59],[-82,55],[-79,51],[-77,60],[-65,59],[-56,52],[-66,45],[-70,42],[-76,36],[-81,31],[-80,25],[-83,30],[-90,29],[-97,26],[-97,21],[-90,21],[-87,16],[-83,10],[-78,8],[-85,11],[-95,16],[-105,20],[-112,29],[-118,34],[-124,41],[-124,48],[-134,58],[-150,60],[-164,55],[-158,59]],[[-78,8],[-72,12],[-60,9],[-50,0],[-35,-7],[-40,-20],[-48,-27],[-58,-36],[-65,-43],[-69,-54],[-74,-50],[-72,-30],[-71,-18],[-81,-5]],[[-10,37],[-9,43],[-2,44],[-4,48],[3,51],[8,54],[10,57],[20,55],[28,60],[24,66],[14,60],[6,58],[14,68],[28,71],[60,69],[80,73],[105,77],[140,73],[180,68],[163,60],[156,51],[143,59],[135,44],[129,37],[126,35],[122,39],[122,31],[118,24],[108,20],[109,12],[104,9],[104,1],[98,9],[92,22],[88,22],[80,10],[73,20],[66,25],[57,26],[50,30],[59,22],[45,13],[35,28],[36,36],[27,37],[23,37],[19,42],[13,45],[18,40],[12,42],[3,43],[0,39]],[[-6,36],[10,37],[20,32],[32,31],[43,12],[51,12],[40,-3],[40,-15],[33,-27],[26,-34],[18,-34],[12,-17],[9,4],[-8,5],[-17,14],[-13,27]],[[114,-22],[130,-12],[137,-12],[142,-11],[146,-19],[153,-27],[150,-37],[140,-38],[131,-32],[116,-35]],[[-5,50],[1,51],[0,54],[-3,58],[-6,57],[-3,54]],[[130,31],[136,34],[140,35],[142,40],[145,44],[141,45],[139,38],[132,35]],[[-52,60],[-22,70],[-20,80],[-60,81],[-68,76]],[[95,5],[106,-6],[104,-3]],[[109,1],[117,6],[116,-4]],[[131,-1],[147,-6],[150,-10],[138,-8]],[[44,-25],[49,-13],[50,-16],[47,-25]]];
let goNear=null; // the newest map with a Near me button. The screen can be drawn again while the phone is still finding itself
export function makeMap(el,{items,single,paths,focus,you,fit,view,card,detail,load,nameOf,here,start,intro}){
 el.innerHTML='<svg class="under"><path fill="#1b4a5d"/></svg><div class="tiles"></div><svg class="over"></svg><div class="dots"></div><div class="zoom"><button aria-label="Zoom in">+</button><button aria-label="Zoom out">−</button>'+(start?'<button aria-label="Show the world" style="font-size:12px">World</button>':'<button aria-label="Show all stops" style="font-size:14px">All</button>')+(here?'<button aria-label="Near me" style="font-size:13px;line-height:1.1">Near<br>me</button>':'')+'</div><span class="credit">© OpenStreetMap contributors</span>';
 const tilesEl=$('.tiles',el),dots=$('.dots',el),over=$('.over',el),land=$('.under path',el),tiles=new Map;
 const pts=items.map(x=>({x,X:wx(x.ll[0]),Y:wy(x.ll[1])}));let W=el.clientWidth,H=el.clientHeight,c={X:.5,Y:.4,z:2},on=null,group=null,raf=0,anim=0,purge=0,dead=false,goal=null;
 land.setAttribute('d',LAND.map(p=>'M'+p.map(q=>(wx(q[0])*1000).toFixed(1)+' '+(wy(q[1])*1000).toFixed(1)).join('L')+'Z').join(''));
 // the map always covers the whole box, so there are never bars around it. The empty ends of the world, above 83 north and below 72 south, are left off
 const TOP=.03,LOW=.93,minZ=()=>Math.log2(Math.max(W,120,H/(LOW-TOP))/256),sc=()=>256*2**c.z,sx=X=>(X-c.X)*sc()+W/2,sy=Y=>(Y-c.Y)*sc()+H/2;
 const clamp=()=>{c.z=Math.max(minZ(),Math.min(18,c.z));const a=Math.min(.5,W/2/sc()),b=Math.min((LOW-TOP)/2,H/2/sc());c.X=Math.max(a,Math.min(1-a,c.X));c.Y=Math.max(TOP+b,Math.min(LOW-b,c.Y))};
 const draw=()=>{raf=0;if(dead)return;clamp();const S=sc(),tz=Math.max(0,Math.min(18,Math.round(c.z))),n=2**tz,size=S/n,x0=Math.max(0,Math.floor((c.X-W/2/S)*n)),x1=Math.min(n-1,Math.floor((c.X+W/2/S)*n)),y0=Math.max(0,Math.floor((c.Y-H/2/S)*n)),y1=Math.min(n-1,Math.floor((c.Y+H/2/S)*n)),want=new Set;
  for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const k=tz+'/'+x+'/'+y;want.add(k);if(!tiles.has(k)){const i=new Image;i.alt='';i.draggable=false;i.onerror=()=>{i.style.display='none';if(![...tiles.values()].some(t=>t.naturalWidth))$('.credit',el).textContent='The street map can’t load here. Pins still work.'};i.onload=()=>$('.credit',el).textContent='© OpenStreetMap contributors';if(navigator.onLine)i.src=`https://tile.openstreetmap.org/${k}.png`;tilesEl.append(i);tiles.set(k,i)}}
  tiles.forEach((i,k)=>{const[z,x,y]=k.split('/').map(Number),m=2**z,w=S/m;i.style.cssText+=`;left:${sx(x/m)}px;top:${sy(y/m)}px;width:${w+.5}px;height:${w+.5}px;z-index:${z===tz?2:1}`});
  clearTimeout(purge);purge=setTimeout(()=>tiles.forEach((i,k)=>{if(!want.has(k)){i.remove();tiles.delete(k)}}),700);
  land.setAttribute('transform',`translate(${sx(0)} ${sy(0)}) scale(${S/1000})`);
  // paths
  const by={};if(P.paths)pts.forEach(p=>(by[p.x.num]=by[p.x.num]||[]).push(p));
  const tint=['#8fe3c4','#ffd27a','#9fc9ff','#f7a8c4','#d6b8ff'];
  over.innerHTML=Object.values(by).map((l,i)=>l.length<2?'':`<path d="M${l.map(p=>sx(p.X).toFixed(1)+' '+sy(p.Y).toFixed(1)).join('L')}" fill="none" stroke="${single?tint[0]:tint[i%5]}" stroke-width="${single?2.4:1.6}" stroke-opacity="${single?.8:.6}" stroke-linejoin="round"/>`).join('');
  if(on?.accuracy>300||(detail&&on&&detail(on)?.accuracy>300)){const k=on.accuracy||detail(on).accuracy,r=k/(40075017*Math.cos(rad(on.ll[1])))*S;if(r>16)over.innerHTML+=`<circle cx="${sx(wx(on.ll[0]))}" cy="${sy(wy(on.ll[1]))}" r="${r}" fill="#ff8a2b22" stroke="#ff8a2b" stroke-dasharray="4 5"/>`}
  // stops that would overlap share one bubble
  const cl=[];for(const p of pts){const a=sx(p.X),b=sy(p.Y);if(a<-60||b<-60||a>W+60||b>H+60)continue;let q=cl.find(q=>Math.abs(q.a-a)<30&&Math.abs(q.b-b)<30);if(q)q.l.push(p);else cl.push({a,b,l:[p]})}
  dots.innerHTML=cl.map((q,i)=>{const hit=on&&q.l.some(p=>p.x.id===on.id),m=q.l.length>1,x=q.l[0].x;return `<button data-i="${i}" class="${m?'many':''}${q.l.every(p=>p.x.hid&&p.x.state!=='out')?' gone':''}${hit&&!m?' on':''}${single&&!m&&x.id===items[0].id?' latest':''}" style="left:${q.a.toFixed(1)}px;top:${q.b.toFixed(1)}px${hit?';z-index:2':''}" aria-label="${m?q.l.length+(x.hid?' penguins':' stops')+(x.city?' near '+esc(x.city):' here'):esc(nameOf(x.num))+(x.city?' in '+esc(x.city):'')}"><i${hit&&m?' style="background:#fff"':''}>${m?q.l.length:''}</i></button>`}).join('');dots.cl=cl;if(you)dots.insertAdjacentHTML('beforeend',`<span class="you" role="img" aria-label="You are here" style="left:${sx(wx(you[0])).toFixed(1)}px;top:${sy(wy(you[1])).toFixed(1)}px"></span>`)};
 const redraw=()=>{if(!raf)raf=requestAnimationFrame(draw)};
 const fitOf=(l,pad=46,max=13)=>{const R=30; // room for the zoom buttons
  const a=l.map(p=>p.X),b=l.map(p=>p.Y),x0=Math.min(...a),x1=Math.max(...a),y0=Math.min(...b),y1=Math.max(...b);const z=Math.max(minZ(),Math.min(max,Math.log2(Math.min((W-pad*2-R)/Math.max(x1-x0,1e-9),(H-pad*2)/Math.max(y1-y0,1e-9))/256)));return{X:(x0+x1)/2+(x1>x0?R/2/(256*2**z):0),Y:(y0+y1)/2,z}};
 // as far out as it goes. A tall phone can't show the whole world at once, so this picks the part with penguins in the most places
 const wide=()=>{const z=minZ(),S=256*2**z,w=(W-100)/S;let best=null;for(const p of pts){const l=p.X-1e-6,q=pts.filter(o=>o.X>=l&&o.X<=l+w),v=new Set(q.map(o=>Math.round(o.X*40)+'/'+Math.round(o.Y*40))).size;if(!best||v>best.v)best={v,q}}
  const a=best?.q.map(p=>p.X)||[.5],b=best?.q.map(p=>p.Y)||[.4];return{X:(Math.min(...a)+Math.max(...a))/2+15/S,Y:(Math.min(...b)+Math.max(...b))/2,z}};
 const fits=l=>{const a=l.map(p=>p.X),b=l.map(p=>p.Y);return Math.log2(Math.min((W-122)/Math.max(Math.max(...a)-Math.min(...a),1e-9),(H-92)/Math.max(Math.max(...b)-Math.min(...b),1e-9))/256)},all=()=>fits(pts)<minZ()?wide():fitOf(pts);
 // the first look: every pin if they're close together, or else the part of the world this person is in, if any penguin has been there
 const first=()=>{if(!start)return all();const[w,s,e,n]=start.length?[wx(start[0]),wy(start[1]),wx(start[2]),wy(start[3])]:[];if(!start.length)return all();const z=Math.max(minZ(),Math.log2(Math.min(W/(e-w),H/(s-n))/256));
  return fits(pts)>=z?all():pts.some(p=>p.X>w&&p.X<e&&p.Y>n&&p.Y<s)?{X:(w+e)/2,Y:(n+s)/2,z}:wide()};
 let t0=0,len=0;const fly=(t,ms=650,wait=0)=>{cancelAnimationFrame(anim);goal=null;if(matchMedia('(prefers-reduced-motion:reduce)').matches||document.hidden){Object.assign(c,t);return redraw()}
  goal=t;const a={...c},d=Math.hypot(t.X-a.X,t.Y-a.Y),dip=d>0?Math.max(0,Math.min(a.z,t.z)-Math.log2(W*.8/(d*256))):0;t0=performance.now()+wait;len=ms;
  const step=now=>{if(now<t0&&!dead)return anim=requestAnimationFrame(step);const k=Math.min(1,Math.max(0,(now-t0)/ms)),e=k<.5?2*k*k:1-(2-2*k)**2/2;c.X=a.X+(t.X-a.X)*e;c.Y=a.Y+(t.Y-a.Y)*e;c.z=a.z+(t.z-a.z)*e-dip*Math.sin(Math.PI*e);draw();if(k<1&&!dead)anim=requestAnimationFrame(step);else goal=null};anim=requestAnimationFrame(step)};
 const zoomAt=(f,x=W/2,y=H/2)=>{const S=sc(),X=c.X+(x-W/2)/S,Y=c.Y+(y-H/2)/S;c.z=Math.max(minZ(),Math.min(18,c.z+f));const T=sc();c.X=X-(x-W/2)/T;c.Y=Y-(y-H/2)/T;redraw()};
 const open=(x,list,move=true)=>{on=x;group=list;$('.pop',el)?.remove();const full=x.hid?x:detail(x),h=document.createElement('div');
  if(!full){load(x.num).then(()=>{if(!dead&&on===x&&detail(x))open(x,list,false)})}
  h.className='pop'+(full?.photo||x.hid?'':' plain');h.innerHTML=card(full||x,{list,i:list.findIndex(y=>y.id===x.id),single,loading:!full});
  el.append(h);const z=Math.max(c.z,x.hid?13:single?8:Math.min(c.z+1,8));if(move){const S=256*2**z;fly({X:wx(x.ll[0]),Y:wy(x.ll[1])+Math.min(h.offsetHeight/2,H*(x.hid?.4:.24))/S,z},900)}else redraw()};
 const close=()=>{on=null;$('.pop',el)?.remove();redraw()};
 const tap=q=>{const l=q.l;if(l.length===1)return open(l[0].x,single?items:items.filter(y=>y.num===l[0].x.num));const f=fitOf(l,60,17.5);if(c.z>=17||f.z<=c.z+.15)return open(l[0].x,l.map(p=>p.x));close();fly(f)};
 // the middle of the map goes to where you are, close enough in to see the few pins nearest you
 const nearMe=async b=>{b.disabled=true;let q=null;try{q=await here()}finally{b.disabled=false}if(q)goNear?.(q)};
 const nearTo=q=>{if(dead)return;you=q;close();const X=wx(q[0]),Y=wy(q[1]),d=pts.map(p=>Math.max(Math.abs(p.X-X),Math.abs(p.Y-Y))).sort((a,b)=>a-b)[Math.min(2,pts.length-1)]||0;
  fly({X,Y,z:Math.max(7,Math.min(13,Math.log2(Math.min(W,H)*.4/Math.max(d,1e-9)/256)))},900)};
 if(here)goNear=nearTo;
 const ptr=new Map;let moved=0,gap=0,from=null,just=0;
 // the tap that opens a card must not also press something on it
 el.addEventListener('click',e=>{if(performance.now()-just<450&&e.target.closest('.pop')&&e.detail){e.stopPropagation();e.preventDefault()}},true);
 el.addEventListener('pointerdown',e=>{if(e.target.closest('.pop,.zoom'))return;cancelAnimationFrame(anim);goal=null;ptr.set(e.pointerId,[e.clientX,e.clientY]);moved=0;from=e.target.closest('.dots button');gap=0;try{el.setPointerCapture(e.pointerId)}catch{}el.classList.add('drag')});
 el.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p)return;const k=el.getBoundingClientRect(),f=k.width/W||1,dx=(e.clientX-p[0])/f,dy=(e.clientY-p[1])/f;ptr.set(e.pointerId,[e.clientX,e.clientY]);moved+=Math.abs(dx)+Math.abs(dy);if(moved<5&&ptr.size===1)return;const S=sc();c.X-=dx/S/ptr.size;c.Y-=dy/S/ptr.size;
  if(ptr.size===2){const[a,b]=[...ptr.values()],g=Math.hypot(a[0]-b[0],a[1]-b[1]);if(gap)zoomAt(Math.log2(g/gap),((a[0]+b[0])/2-k.left)/f,((a[1]+b[1])/2-k.top)/f);gap=g}redraw()});
 const up=e=>{if(!ptr.delete(e.pointerId))return;gap=0;if(ptr.size)return;el.classList.remove('drag');if(e.type==='pointerup'&&moved<5){if(from)just=performance.now();if(from)tap(dots.cl[from.dataset.i]);else close()}from=null};
 el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
 el.addEventListener('wheel',e=>{if(e.target.closest('.pop'))return;e.preventDefault();cancelAnimationFrame(anim);goal=null;const k=el.getBoundingClientRect(),f=k.width/W||1;zoomAt(-e.deltaY*(e.deltaMode?.05:.0022),(e.clientX-k.left)/f,(e.clientY-k.top)/f)},{passive:false});
 el.addEventListener('dblclick',e=>{if(e.target.closest('.pop,.zoom,.dots'))return;const k=el.getBoundingClientRect(),f=k.width/W||1;zoomAt(1,(e.clientX-k.left)/f,(e.clientY-k.top)/f)});
 el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.closest('.zoom')){const i=[...b.parentNode.children].indexOf(b);if(i===3)nearMe(b);else if(i===2){close();if(pts.length)fly(start?wide():all(),900)}else fly({...c,z:Math.max(minZ(),Math.min(18,c.z+(i?-1:1)))},250)}
  else if(b.classList.contains('x'))close();else if(b.dataset.s){const i=group.findIndex(y=>y.id===on.id)+ +b.dataset.s;if(group[i])open(group[i],group)}
  else if(b.closest('.dots')&&e.detail===0)tap(dots.cl[b.dataset.i])});
 const ro=new ResizeObserver(()=>{if(!el.clientWidth)return;W=el.clientWidth;H=el.clientHeight;redraw()});ro.observe(el);
 const P={paths,set(k){P.paths=k;redraw()},stop(){dead=true;ro.disconnect();clearTimeout(purge)},view:()=>!pts.length?null:({...c,...goal,go:goal&&{...c,ms:Math.min(len,t0+len-performance.now()),wait:Math.max(0,t0-performance.now())},open:on&&on.id,group:(group||[]).map(x=>x.id)})};
 if(!navigator.onLine)($('.credit',el).textContent='The street map needs signal. Pins still work.');const near=fit&&fit.length?[...fit,...(you?[{ll:you}]:[])].map(x=>({X:wx(x.ll[0]),Y:wy(x.ll[1])})):pts;if(view)Object.assign(c,{X:view.X,Y:view.Y,z:view.z});else if(near.length)Object.assign(c,fit?.length?fitOf(near,78):first());
 // new information can arrive halfway through a move. The map is drawn again then, and carries on from where it was
 if(view?.go&&view.go.ms>30){const{ms,wait,...at}=view.go,to={X:c.X,Y:c.Y,z:c.z};Object.assign(c,at);draw();fly(to,ms,wait)}
 else if(intro&&!view&&!focus&&pts.length){const to={...c};Object.assign(c,wide());if(to.z>c.z+.3){draw();fly(to,1200,600)}else{Object.assign(c,to);draw()}}
 else draw();
 if(view?.open){const x=items.find(x=>x.id===view.open);if(x)open(x,view.group.map(g=>items.find(y=>y.id===g)).filter(Boolean),false)}
 const f=!view&&focus&&items.find(x=>x.id==focus);if(f){Object.assign(c,{X:wx(f.ll[0]),Y:wy(f.ll[1]),z:f.hid?13:9});open(f,items.filter(y=>y.num===f.num))}
 P.show=id=>{const x=items.find(x=>x.id===id);if(x)open(x,[x])};
 return P}
