// Drawings: the penguins' faces, the snowy scenes, and making text safe to show.
import { STYLES, pengArt, esc } from './penguins.js';
import { who } from './data.js';
export { esc };
let drawn=0;
export const drawStyles=()=>{document.querySelector('#defs').insertAdjacentHTML('beforeend',STYLES.slice(drawn).map((s,i)=>`<symbol id="p${i+=drawn}" viewBox="-6 0 212 206">${pengArt(s,'s'+i)}</symbol>`).join(''));drawn=STYLES.length};
const plain=STYLES.findIndex(s=>s[0]==='Black/White/Orange'); // for a penguin whose style nobody recorded
export const art=num=>{const i=STYLES.findIndex(s=>s[0]===who(num).style);return i<0?plain:i};
export const face=num=>`<svg viewBox="0 0 100 100" aria-hidden="true"><use href="#p${art(num)}" width="100" height="100"/></svg>`;
const bird=(x,y,w,num)=>`<ellipse cx="${x+w/2}" cy="${y+w*.95}" rx="${w*.5}" ry="${w*.07}" fill="#000" opacity=".25"/><use href="#p${art(num)}" x="${x}" y="${y}" width="${w}" height="${w*.97}"/>`;
export const sky=(h,inner)=>`<svg viewBox="0 0 390 ${h}" aria-hidden="true"><rect width="390" height="${h}" fill="url(#night)"/><path d="M-10 60C70 10 120 130 210 70S340 20 400 70V150C330 100 280 170 200 150S60 110-10 170Z" fill="url(#au)"/>${[[18,14],[84,18],[150,44],[232,22],[300,48],[356,20],[372,140],[330,104],[270,80],[196,12]].map((s,i)=>`<circle cx="${s[0]}" cy="${s[1]}" r="${i%3?1.6:2.6}" fill="#fff"/>`).join('')}${inner}</svg>`;
export const hero=(num,h=250)=>sky(h,`<path d="M0 ${h-90}L80 ${h-150}L140 ${h-104}L220 ${h-168}L300 ${h-100}L390 ${h-140}V${h}H0Z" fill="#2f7788"/><path d="M0 ${h-42}Q190 ${h-86} 390 ${h-44}V${h}H0Z" fill="#a8d3dc"/><path d="M0 ${h-14}Q190 ${h-46} 390 ${h-16}V${h}H0Z" fill="#e3f2f5"/>${num?bird(195-h*.27,h*.33,h*.54,num):''}`);
export const pageSky=num=>sky(270,`<path d="M0 200L90 140L150 186L230 120L310 186L390 150V270H0Z" fill="#2f7788"/><path d="M0 232Q190 194 390 226V270H0Z" fill="#a8d3dc"/><path d="M0 256Q190 232 390 250V271H0Z" fill="#0b2b3a"/>${bird(206,80,160,num)}`);
