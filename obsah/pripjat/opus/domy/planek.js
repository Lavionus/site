// Pripjať (Opus 5.6) – plánek patra, na kterém hráč je. Zakresluje se podle toho, kudy už prošel (domy.byl).
import {schodiste} from './plan.js';
const {min,max,PI,atan2,sin,cos}=Math;
const BARVY={chodba:'#ddd6bd',schody:'#ddd6bd',vestibul:'#ddd6bd',koupelna:'#c3d3d2',kuchyn:'#dcc9a0',ordinace:'#c9d6cd',pokoj:'#c9d6cd'};

// o = {domy, poz:{x,z,uhel}, prazdna(id skrýše)|null (null = skrýše se nekreslí)}
export function vytvorPlanek(o){
  const {domy}=o,D=domy.D,n=domy.n,P=domy.P,byl=domy.byl(n),obal=document.createElement('div');obal.className='mapa';
  const c=document.createElement('canvas'),x=c.getContext('2d'),r=document.createElement('div');r.className='mapaRam patro';r.append(c);c.setAttribute('role','img');c.setAttribute('aria-label','Plánek patra');
  const info=document.createElement('p');info.className='drobne';info.textContent=o.prazdna?'Zakreslené je jen to, kudy už jsi prošel. Žluté tečky jsou neprohledané skrýše.':'Zakreslené je jen to, kudy už jsi prošel.';
  const M=D.mist.filter(m=>D.dosah(n).has(m.id)),[a0,a1,b0,b1]=[min(...M.map(m=>m.a0)),max(...M.map(m=>m.a1)),min(...M.map(m=>m.b0)),max(...M.map(m=>m.b1))];
  // dlouhý dům se položí naležato
  const svisle=()=>{const W=c.clientWidth||600,H=c.clientHeight||380;return (a1-a0>b1-b0)!==(W>H)};
  function kresli(){
    const d=min(2,devicePixelRatio||1),W=c.clientWidth||600,H=c.clientHeight||380;c.width=Math.round(W*d);c.height=Math.round(H*d);x.setTransform(d,0,0,d,0,0);x.fillStyle='#39402f';x.fillRect(0,0,W,H);
    const ot=svisle(),A=ot?b1-b0:a1-a0,B=ot?a1-a0:b1-b0,cele=min((W-36)/A,(H-36)/B),[pa,pb]=D.mistni(o.poz.x,o.poz.z),m=max(cele,7.5),na0=(a,b)=>ot?[b,-a]:[a,b],[sx,sy]=na0((a0+a1)/2,(b0+b1)/2),[hx,hy]=na0(pa,pb);
    // velký dům se nevejde čitelně celý, proto se drží u hráče
    const osa=(L,V,s,h)=>L*m<=V-36?s:max(s-L/2+(V/2-18)/m,min(s+L/2-(V/2-18)/m,h)),cx=osa(A,W,sx,hx),cy=osa(B,H,sy,hy),na=(a,b)=>{const [e,f]=na0(a,b);return [(e-cx)*m+W/2,(f-cy)*m+H/2]};
    const obd=(p,q,s,t)=>{const [e,f]=na(p,s),[g,h]=na(q,t);return [min(e,g),min(f,h),Math.abs(g-e),Math.abs(h-f)]},cara=(p,q,s,t)=>{x.beginPath();x.moveTo(...na(p,q));x.lineTo(...na(s,t));x.stroke()};
    // obrys domu je vidět zvenku, místnosti až po návštěvě
    x.lineWidth=5;x.strokeStyle='#8b9173';for(const q of M)x.strokeRect(...obd(q.a0,q.a1,q.b0,q.b1));x.fillStyle='#4a523d';for(const q of M)x.fillRect(...obd(q.a0,q.a1,q.b0,q.b1));
    for(const q of M)if(byl.has(q.id)){x.fillStyle=BARVY[q.typ]||'#d2c8a8';x.fillRect(...obd(q.a0,q.a1,q.b0,q.b1))}
    for(const q of M)if(q.typ==='schody'&&byl.has(q.id)&&D.patra>1){const s=q.sch||(q.sch=schodiste(q));x.strokeStyle='#8c8264';x.lineWidth=1;for(let t=.9;t<s.del-.9;t+=.32)cara(...s.svet(.1,t),...s.svet(s.sir-.1,t))}
    x.lineCap='square';x.strokeStyle='#4b4536';x.lineWidth=max(2,m*.14);for(const q of M)if(byl.has(q.id))x.strokeRect(...obd(q.a0,q.a1,q.b0,q.b1));
    for(const q of P.dvere){if(!byl.has(q.i)&&!byl.has(q.j))continue;const e=q.osa==='a'?[q.t0,q.v,q.t1,q.v]:[q.v,q.t0,q.v,q.t1];x.lineCap='butt';x.lineWidth=max(3,m*.17);x.strokeStyle={zavrene:'#9a5a2c',zatlucene:'#b3261c',zabedneno:'#5a2f12',dira:'#8a8468'}[q.stav]||'#ece4c8';cara(...e)}
    if(!n)for(const e of D.vchody){const [a,b]=D.mistni(e.x,e.z),[u,v]=na(a,b);x.fillStyle='#3f8a4c';x.beginPath();x.arc(u,v,6,0,7);x.fill();x.strokeStyle='#fff';x.lineWidth=1.5;x.stroke()}
    if(o.prazdna)for(const k of P.kusy){if(!k.hledat||k.hledat==='batoh')continue;const q=M.find(q=>k.a>q.a0&&k.a<q.a1&&k.b>q.b0&&k.b<q.b1);if(!q||!byl.has(q.id)||o.prazdna(k.id))continue;const [u,v]=na(k.a,k.b);x.fillStyle='#e0a81f';x.strokeStyle='#4b3a10';x.lineWidth=1;x.beginPath();x.arc(u,v,3.6,0,7);x.fill();x.stroke()}
    x.textAlign='center';x.textBaseline='middle';x.font='600 11px system-ui';x.fillStyle='#2a2418';for(const q of M){if(!byl.has(q.id))continue;const [u,v,w,h]=obd(q.a0,q.a1,q.b0,q.b1),t=domy.NAZVY[q.typ];if(h<16)continue;if(x.measureText(t).width<w-6)x.fillText(t,u+w/2,v+h/2)}
    const [u,v]=na(pa,pb),[fa,fb]=D.mistni(o.poz.x-sin(o.poz.uhel),o.poz.z-cos(o.poz.uhel)),[u2,v2]=na(fa,fb);x.save();x.translate(u,v);x.rotate(atan2(v2-v,u2-u)+PI/2);x.beginPath();x.moveTo(0,-12);x.lineTo(7.5,8);x.lineTo(0,3.5);x.lineTo(-7.5,8);x.closePath();x.fillStyle='#e0561f';x.strokeStyle='#fff';x.lineWidth=2;x.fill();x.stroke();x.restore();
    x.font='11px system-ui';x.textAlign='left';x.fillStyle='#f3ecd4';x.fillRect(12,H-12,5*m,3);x.fillText('5 m',12,H-20)}
  const nadpis=document.createElement('p');nadpis.className='mapaInfo';const s=document.createElement('strong');s.textContent=domy.popisDomu();const t=document.createElement('span');if(n)t.append(Object.assign(document.createElement('span'),{textContent:'Patro'}),` ${n} / ${D.patra-1}`);else t.textContent='Přízemí';nadpis.append(s,t);
  obal.append(nadpis,r,info);const ro=new ResizeObserver(()=>{if(c.isConnected)kresli();else if(ro.pripojeno)ro.disconnect();ro.pripojeno=c.isConnected});ro.observe(c);return obal}

// Přepínač Patro / Město pro okno s mapou
export function patroMesto(planek,mesto){
  const l=document.createElement('div'),t=document.createElement('div');l.className='zalozky mensi';const b=(n,f)=>{const e=document.createElement('button');e.type='button';e.textContent=n;e.onclick=()=>{for(const q of l.children)q.setAttribute('aria-pressed',String(q===e));t.replaceChildren(f())};l.append(e);return e};
  const p=b('Patro',planek);b('Město',mesto);p.click();return [l,t]}
