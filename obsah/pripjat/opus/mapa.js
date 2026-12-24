// Pripjať (Opus 5.6) – plán města kreslený z dat OpenStreetMap, sever nahoře. Používá ho hra (deník) i volná prohlídka.
import {MISTA_MESTA,ULICE} from './mesto/mista.js';
const A=55*Math.PI/180,SA=Math.sin(A),CA=Math.cos(A),{min,max,hypot,PI}=Math;
export const naMapu=(x,z)=>[x*SA+z*CA,z*SA-x*CA];                          // metry scény → východ, jih
const SIR=[9,7,6.5,5.5,4.4,3.6,2.4,2.4,1.6,2.6,5];
let cesty=null;
function priprav(data){ // geometrie se převede jednou
  const P=(b,zav,rozdil)=>{const p=new Path2D();let X=0,Z=0;for(let i=0;i<b.length;i+=2){if(rozdil){X+=b[i];Z+=b[i+1]}else{X=b[i];Z=b[i+1]}const [x,y]=naMapu(X/10,Z/10);i?p.lineTo(x,y):p.moveTo(x,y)}if(zav)p.closePath();return p};
  const domy=new Path2D(),voda=new Path2D(),hr=new Path2D();for(const b of data.budovy)for(const r of b[6])domy.addPath(P(r,1,1));for(const v of data.voda)voda.addPath(P(v,1));for(const v of data.hriste)hr.addPath(P(v,1));
  const ul=data.ulice.map(([k,n,b])=>({k,p:P(b)})),jm=new Map();for(const [k,n,b] of data.ulice){if(!ULICE[n]||k>5)continue;let L=0;const u=[];for(let i=0;i<b.length-2;i+=2){const a=naMapu(b[i]/10,b[i+1]/10),c=naMapu(b[i+2]/10,b[i+3]/10),d=hypot(c[0]-a[0],c[1]-a[1]);u.push([a,c,d]);L+=d}
    let s=L/2;for(const [a,c,d] of u){if(s<=d){const t=s/d;let r=Math.atan2(c[1]-a[1],c[0]-a[0]);if(r>PI/2)r-=PI;if(r<-PI/2)r+=PI;const st=jm.get(n);if(!st||st.L<L)jm.set(n,{t:ULICE[n],x:a[0]+(c[0]-a[0])*t,y:a[1]+(c[1]-a[1])*t,r,L});break}s-=d}}
  cesty={domy,voda,hr,ul,jm:[...jm.values()],data}}

// o = {data, poz:{x,z,uhel}, mista:[klíče, kam jde přejít], znacky:[{x,z,text}], prejdi(klíč), kazde:bool}
export function vytvorMapu(o){
  if(cesty?.data!==o.data)priprav(o.data);
  const obal=document.createElement('div');obal.className='mapa';const c=document.createElement('canvas'),x=c.getContext('2d');c.tabIndex=0;c.setAttribute('role','img');c.setAttribute('aria-label','Plán města');
  const tl=(t,n,f)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.title=n;b.setAttribute('aria-label',n);b.onclick=f;return b};
  const [px,py]=naMapu(o.poz.x,o.poz.z);let mer=.9,sx=px,sy=py,W=600,H=380,ukaz=null;
  const kresli=()=>{const d=min(2,devicePixelRatio||1);W=c.clientWidth||600;H=c.clientHeight||380;if(c.width!==Math.round(W*d)||c.height!==Math.round(H*d)){c.width=Math.round(W*d);c.height=Math.round(H*d)}
    x.setTransform(d,0,0,d,0,0);x.fillStyle='#c9cba6';x.fillRect(0,0,W,H);x.save();x.translate(W/2,H/2);x.scale(mer,mer);x.translate(-sx,-sy);x.lineJoin=x.lineCap='round';
    x.fillStyle='#8fb3bd';x.fill(cesty.voda);x.fillStyle='#b3bd8c';x.fill(cesty.hr);
    for(const tenke of [1,0])for(const {k,p} of cesty.ul){if((k>5&&k<10)!==!!tenke)continue;if(tenke&&mer<.45)continue;x.strokeStyle=tenke?'#e4dcc0':'#a49a7d';x.lineWidth=max(SIR[k],(tenke?.8:1.6)/mer)+(tenke?0:1.4);x.stroke(p)}
    x.strokeStyle='#f6f0dc';for(const {k,p} of cesty.ul)if(!(k>5&&k<10)){x.lineWidth=max(SIR[k],1.6/mer);x.stroke(p)}
    x.fillStyle='#8d8068';x.strokeStyle='#5f5542';x.lineWidth=.8/mer;x.fill(cesty.domy,'evenodd');if(mer>.5)x.stroke(cesty.domy);x.restore();
    const na=(a,b)=>[(a-sx)*mer+W/2,(b-sy)*mer+H/2];
    x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';
    if(mer>.55)for(const u of cesty.jm){const [a,b]=na(u.x,u.y);if(a<-80||b<-30||a>W+80||b>H+30)continue;x.save();x.translate(a,b);x.rotate(u.r);x.font='italic 11px system-ui';x.strokeStyle='#f6f0dcd0';x.lineWidth=3;x.strokeText(u.t,0,0);x.fillStyle='#5a4f39';x.fillText(u.t,0,0);x.restore()}
    const obs=[];for(const [k,m] of Object.entries(MISTA_MESTA)){if(m.strecha)continue;const [a,b]=na(...naMapu(...m.na));if(a<-20||b<-20||a>W+20||b>H+20)continue;const jde=o.mista.includes(k);x.globalAlpha=jde?1:.75;x.beginPath();x.arc(a,b,k===ukaz?13:10,0,7);x.fillStyle=jde?'#1f2a24':'#6d6655';x.fill();if(k===ukaz){x.lineWidth=2.5;x.strokeStyle='#c8641c';x.stroke()}x.globalAlpha=1;x.font='12px system-ui';x.fillStyle='#fff';x.fillText(m.ikona,a,b+1);
      x.font='600 11.5px system-ui';const w=x.measureText(m.nazev).width,r=[a-w/2,b+12,w,13];if(k!==ukaz&&(mer<.3||obs.some(q=>r[0]<q[0]+q[2]&&r[0]+r[2]>q[0]&&r[1]<q[1]+q[3]&&r[1]+r[3]>q[1])))continue;obs.push(r);x.strokeStyle='#f6f0dce0';x.lineWidth=3.5;x.strokeText(m.nazev,a,b+19);x.fillStyle='#2a2418';x.fillText(m.nazev,a,b+19)}
    for(const z of o.znacky||[]){const [a,b]=na(...naMapu(z.x,z.z));x.fillStyle='#b3261c';x.strokeStyle='#fff';x.lineWidth=2;x.beginPath();x.moveTo(a,b);x.lineTo(a-7,b-14);x.arc(a,b-17,z.znak?10:7.6,PI*.85,PI*.15);x.closePath();if(z.znak==='🏠')x.fillStyle='#2f6b46';x.fill();x.stroke();if(z.znak){x.font='11px system-ui';x.fillText(z.znak,a,b-17)}}
    {const [a,b]=na(px,py),f=naMapu(-Math.sin(o.poz.uhel),-Math.cos(o.poz.uhel));x.save();x.translate(a,b);x.rotate(Math.atan2(f[0],-f[1]));x.beginPath();x.moveTo(0,-13);x.lineTo(8,8);x.lineTo(0,3.5);x.lineTo(-8,8);x.closePath();x.fillStyle='#e0561f';x.strokeStyle='#fff';x.lineWidth=2;x.fill();x.stroke();x.restore()}
    const kr=[500,200,100,50,20].find(q=>q*mer<130)||20;x.fillStyle='#2a2418';x.fillRect(12,H-14,kr*mer,3);x.font='11px system-ui';x.textAlign='left';x.fillText(kr+' m',12,H-23);x.textAlign='center';x.font='700 12px system-ui';x.fillText(document.documentElement.lang==='en'?'N':'S',W-18,12);x.beginPath();x.moveTo(W-18,20);x.lineTo(W-13,34);x.lineTo(W-18,30);x.lineTo(W-23,34);x.closePath();x.fill();
    x.font='10px system-ui';x.textAlign='right';x.fillStyle='#4a432f';x.fillText('© OpenStreetMap',W-6,H-8)};
  const zvetsi=(k,a=W/2,b=H/2)=>{const n=max(.16,min(5,mer*k)),q=1/mer-1/n;sx+=(a-W/2)*q;sy+=(b-H/2)*q;mer=n;kresli()};
  const prsty=new Map();let posun=0;
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);prsty.set(e.pointerId,[e.offsetX,e.offsetY]);posun=0};
  c.onpointermove=e=>{const p=prsty.get(e.pointerId);if(!p){return}const n=[e.offsetX,e.offsetY];if(prsty.size===2){const j=[...prsty].find(([k])=>k!==e.pointerId)[1],a=hypot(p[0]-j[0],p[1]-j[1]),b=hypot(n[0]-j[0],n[1]-j[1]);if(a>5)zvetsi(b/a,(n[0]+j[0])/2,(n[1]+j[1])/2);posun=99}else{sx-=(n[0]-p[0])/mer;sy-=(n[1]-p[1])/mer;posun+=hypot(n[0]-p[0],n[1]-p[1]);kresli()}prsty.set(e.pointerId,n)};
  c.onpointerup=c.onpointercancel=e=>{const byl=prsty.delete(e.pointerId);if(!byl||posun>6||e.type!=='pointerup')return;let q=null,m=26;for(const [k,o2] of Object.entries(MISTA_MESTA)){if(o2.strecha)continue;const [a,b]=naMapu(...o2.na),d=hypot((a-sx)*mer+W/2-e.offsetX,(b-sy)*mer+H/2-e.offsetY);if(d<m){m=d;q=k}}vyber(q)};
  c.onwheel=e=>{e.preventDefault();zvetsi(Math.exp(-e.deltaY*(e.deltaMode?.05:.0016)),e.offsetX,e.offsetY)};
  c.onkeydown=e=>{const k=60/mer,p={ArrowLeft:[-k,0],ArrowRight:[k,0],ArrowUp:[0,-k],ArrowDown:[0,k]}[e.key];if(p){sx+=p[0];sy+=p[1];kresli()}else if(e.key==='+')zvetsi(1.3);else if(e.key==='-')zvetsi(1/1.3);else return;e.preventDefault();e.stopPropagation()};
  const info=document.createElement('p');info.className='mapaInfo';info.setAttribute('role','status');
  const sezn=document.createElement('div');sezn.className='mapaMista';
  function vyber(k){ukaz=k;info.replaceChildren();if(k){const b=document.createElement('strong');b.textContent=MISTA_MESTA[k].nazev;info.append(b);if(o.mista.includes(k))info.append(tl('Přejít sem','Přejít sem',()=>o.prejdi(k)));else if(!o.pesky){const s=document.createElement('span');s.textContent='Nejdřív tam dojdi pěšky.';info.append(s)}}else info.textContent=o.pesky?'Červené značky ukazují, kam teď jít.':o.mista.length?'Vyber místo na plánu nebo v seznamu.':'Místa, kam dojdeš, se tu zpřístupní pro rychlý přesun.';for(const b of sezn.children)b.setAttribute('aria-pressed',String(b.dataset.k===k));kresli()}
  for(const k of o.mista){const m=MISTA_MESTA[k],b=document.createElement('button');b.type='button';b.dataset.k=k;const i=document.createElement('span');i.textContent=m.ikona;const t=document.createElement('span');t.textContent=m.nazev;b.append(i,t);b.onclick=()=>{if(ukaz===k){o.prejdi(k);return}const [a,q]=naMapu(...m.na);sx=a;sy=q;vyber(k)};b.ondblclick=()=>o.prejdi(k);sezn.append(b)}
  const ov=document.createElement('div');ov.className='mapaOvl';ov.append(tl('+','Přiblížit',()=>zvetsi(1.4)),tl('−','Oddálit',()=>zvetsi(1/1.4)),tl('◎','Moje poloha',()=>{sx=px;sy=py;kresli()}));
  const r=document.createElement('div');r.className='mapaRam';r.append(c,ov);obal.append(r,info,sezn);const ro=new ResizeObserver(()=>{if(c.isConnected)kresli();else if(ro.pripojeno)ro.disconnect();ro.pripojeno=c.isConnected});ro.observe(c);vyber(null);
  return obal}
