// Pripjať (Opus 5.6) – vnitřky domů: z půdorysu a počtu podlaží spočítá místnosti, dveře, schodiště a vchody.
// Obvod, okna a výšky podlaží odpovídají fasádě (mesto/pudorys.js), rozdělení uvnitř je odhad podle druhu domu. Čistá data bez three.js,
// testuje _test/pripjat_domy_test.js. Souřadnice a, b jsou místní (dům natočený podle nejdelší stěny), výšky absolutní ve scéně.
import {naBody,uvnitr,semeno,okna,VELKE} from '../mesto/pudorys.js';

const {min,max,abs,hypot,floor,round,ceil,cos,sin,PI}=Math;
const NEMOCNICE=[324,576];                                       // čísla budov nemocnice v mesto.json.gz
export const ZDI=.25, PRICKA=.07, TELO=.24, KROK=1.1;          // tloušťka obvodové zdi a půl příčky, poloměr chodce, hloubka podesty
const G=.5;
export const nahoda=s=>{s=(floor(abs(s))%2147483646)+1;return ()=>(s=s*16807%2147483647)/2147483647};
export const DRUHY={byty:'Bytový dům',urad:'Úřad',skola:'Škola',nemocnice:'Nemocnice',hotel:'Hotel',obchod:'Obchod',dilna:'Dílna',kino:'Kino',kultura:'Palác kultury',posta:'Pošta'};
const UCEL={polissja:'hotel',posta:'posta',skola3:'skola',obchod:'obchod',restaurace:'obchod',kavarna:'obchod',prometeus:'kino',energetik:'kultura',vybor:'urad',jubilejni:'urad',nadrazi:'urad'};
const NEJDE=['lod','lazurnyj'];

const plochaP=P=>abs(P.reduce((a,p,i)=>{const q=P[(i+1)%P.length];return a+p[0]*q[1]-q[0]*p[1]},0)/2);
export function natoceni(P){ // úhel nejdelšího směru stěn
  const k=new Map();P.forEach((p,i)=>{const q=P[(i+1)%P.length],L=hypot(q[0]-p[0],q[1]-p[1]);let u=Math.atan2(q[1]-p[1],q[0]-p[0]);u-=floor(u/PI)*PI;const j=round(u/.02)%157;k.set(j,(k.get(j)||0)+L)});
  const j=[...k].sort((a,b)=>b[1]-a[1])[0][0];let nej=[0,0];P.forEach((p,i)=>{const q=P[(i+1)%P.length],L=hypot(q[0]-p[0],q[1]-p[1]);let u=Math.atan2(q[1]-p[1],q[0]-p[0]);u-=floor(u/PI)*PI;if((abs(u-j*.02)<.03||abs(u-j*.02)>PI-.03)&&L>nej[0])nej=[L,u]});return nej[1]}

// Největší obdélník z volných polí mřížky
function obdelnik(M,na,nb){
  const v=new Int32Array(na);let nej=null;for(let j=0;j<nb;j++){const z=[];for(let i=0;i<=na;i++){const h=i<na?(v[i]=M[j*na+i]?v[i]+1:0):0;let s=i;while(z.length&&z.at(-1)[1]>=h){const [i0,h0]=z.pop();s=i0;const w=i-i0,p=w*h0;if(min(w,h0)>=5&&(!nej||p>nej.p))nej={p,i0,i1:i,j0:j-h0+1,j1:j+1}}z.push([s,h])}}
  return nej}

// Jeden dům: vrací null, když se do něj dovnitř nejde
export function planDomu(data,bi,{ZEM=-.86,mimo=()=>false}={}){
  const [druh0,pat,h10,z10,,sem,kruhy,odk,jmeno]=data.budovy[bi];if(z10||druh0>3||NEJDE.includes(jmeno))return null;
  const K=kruhy.map(naBody);if(plochaP(K[0])<70||K[0].some(p=>mimo(p[0],p[1])))return null;
  const H=h10/10,sd=semeno(sem,bi),uhel=natoceni(K[0]),c=cos(uhel),s=sin(uhel),[ox,oz]=K[0].reduce((a,p)=>[a[0]+p[0]/K[0].length,a[1]+p[1]/K[0].length],[0,0]);
  let L=K.map(P=>P.map(([x,z])=>[(x-ox)*c+(z-oz)*s,-(x-ox)*s+(z-oz)*c]));
  const a0=min(...L[0].map(p=>p[0])),b0=min(...L[0].map(p=>p[1])),a1=max(...L[0].map(p=>p[0])),b1=max(...L[0].map(p=>p[1]));
  const D={bi,druh:druh0,ucel:UCEL[jmeno]||['byty','urad','obchod','dilna'][druh0],jmeno,sem,sd,H,pat,uhel,c,s,ox,oz,
    mistni:(x,z)=>[(x-ox)*c+(z-oz)*s,-(x-ox)*s+(z-oz)*c],svet:(a,b)=>[ox+a*c-b*s,oz+a*s+b*c]};
  if((data.znacne?.nemocnice_bi||NEMOCNICE).includes(bi))D.ucel='nemocnice';
  const [fh,zak]=druh0===0?[2.8,1]:druh0===1?[3.4,.75]:druh0===2?[3.6,.2]:[4.4,.9];Object.assign(D,{fh,y0:ZEM+zak,zak});
  D.patra=max(1,min(pat,floor((H-zak+.35)/fh)));
  // ---------- obvod a okna ----------
  const velke=VELKE.includes(jmeno);
  D.hrany=[];L.forEach((P,ki)=>P.forEach((p,i)=>{const q=P[(i+1)%P.length],W=hypot(q[0]-p[0],q[1]-p[1]);if(W<.3)return;const o=odk[ki][i],t=[(q[0]-p[0])/W,(q[1]-p[1])/W];
    // místní normála ven: ve světě n=(dz,-dx)
    D.hrany.push({p,q,W,t,n:[t[1],-t[0]],o,ok:okna(velke&&W>9?8:druh0,W,H,pat,sd),osa:abs(t[1])<.03?'a':abs(t[0])<.03?'b':null})}));
  // ---------- křídla: největší obdélníky uvnitř půdorysu ----------
  const na=ceil((a1-a0)/G),nb=ceil((b1-b0)/G);if(na*nb>90000)return null;const M=new Uint8Array(na*nb),IN=(a,b)=>uvnitr(L[0],a,b)&&!L.slice(1).some(Q=>uvnitr(Q,a,b));
  for(let j=0;j<nb;j++)for(let i=0;i<na;i++){const a=a0+i*G,b=b0+j*G,e=.06;M[j*na+i]=IN(a+e,b+e)&&IN(a+G-e,b+e)&&IN(a+e,b+G-e)&&IN(a+G-e,b+G-e)?1:0}
  const kridla=[];for(let n=0;n<14;n++){const r=obdelnik(M,na,nb);if(!r||r.p*G*G<14)break;for(let j=r.j0;j<r.j1;j++)M.fill(0,j*na+r.i0,j*na+r.i1);
    kridla.push({a0:a0+r.i0*G,a1:a0+r.i1*G,b0:b0+r.j0*G,b1:b0+r.j1*G})}
  if(!kridla.length)return null;
  // strany křídel přitáhnout k obvodové zdi
  for(const r of kridla)for(const [k,osa,sm] of [['a0','b',-1],['a1','b',1],['b0','a',-1],['b1','a',1]]){const v=r[k],[u0,u1]=osa==='b'?[r.b0,r.b1]:[r.a0,r.a1];let nej=null;
    for(const h of D.hrany){if(h.osa!==osa)continue;const x=osa==='b'?h.p[0]:h.p[1],[m0,m1]=osa==='b'?[h.p[1],h.q[1]].sort((x,y)=>x-y):[h.p[0],h.q[0]].sort((x,y)=>x-y),pr=min(u1,m1)-max(u0,m0);if((osa==='b'?h.n[0]:h.n[1])*sm<.9||abs(x-v)>.8||pr<(u1-u0)*.4)continue;if(!nej||pr>nej[1])nej=[x,pr]}
    r['s'+k]=nej?nej[1]:0;if(nej)r[k]=nej[0]}
  // přitažením se křídla nesmí překrýt: ustoupí strana, která leží na obvodu kratším kusem
  for(let i=0;i<kridla.length;i++)for(let j=0;j<kridla.length;j++){const p=kridla[i],q=kridla[j];if(i===j)continue;const x=min(p.a1,q.a1)-max(p.a0,q.a0),y=min(p.b1,q.b1)-max(p.b0,q.b0);if(x<=.001||y<=.001)continue;const o=x<y?'a':'b';if(p[o+0]>q[o+0])continue;if(p['s'+o+1]>q['s'+o+0])q[o+0]=p[o+1];else p[o+1]=q[o+0]}
  for(let i=kridla.length-1;i>=0;i--)if(min(kridla[i].a1-kridla[i].a0,kridla[i].b1-kridla[i].b0)<2)kridla.splice(i,1);
  D.kridla=kridla;
  // ---------- místnosti ----------
  const R=nahoda(sem*31+bi*7919+11),mist=[];D.mist=mist;let sekce=0;
  const jeVen=(r,k)=>{const osa=k[0]==='a'?'b':'a',v=r[k],[u0,u1]=osa==='b'?[r.b0,r.b1]:[r.a0,r.a1];return D.hrany.filter(h=>h.osa===osa&&abs((osa==='b'?h.p[0]:h.p[1])-v)<.02&&(osa==='b'?h.n[0]:h.n[1])*(k[1]==='1'?1:-1)>.9).map(h=>{const [m0,m1]=osa==='b'?[h.p[1],h.q[1]].sort((x,y)=>x-y):[h.p[0],h.q[0]].sort((x,y)=>x-y);return {h,u0:max(u0,m0),u1:min(u1,m1)}}).filter(q=>q.u1-q.u0>.6)};
  D.jeVen=jeVen;
  kridla.forEach((r,ri)=>{
    const delkou=r.a1-r.a0>=r.b1-r.b0,LL=delkou?r.a1-r.a0:r.b1-r.b0,S=delkou?r.b1-r.b0:r.a1-r.a0;
    const dej=(u0,u1,v0,v1,typ,o={})=>{if(u1-u0<1.1||v1-v0<1.1)return null;const q=delkou?{a0:r.a0+u0,a1:r.a0+u1,b0:r.b0+v0,b1:r.b0+v1}:{a0:r.a0+v0,a1:r.a0+v1,b0:r.b0+u0,b1:r.b0+u1};Object.assign(q,{typ,id:mist.length,...o});mist.push(q);return q};
    const strana=v=>delkou?(v?'b1':'b0'):(v?'a1':'a0'),ven=[0,1].map(v=>jeVen(r,strana(v))),dole=[0,1].map(v=>ven[v].some(q=>!q.h.o&&q.u1-q.u0>2.4));
    // dělicí čáry na hranicích okenních polí
    const deleni=[];for(const v of [0,1])for(const {h} of ven[v])for(let i=0;i<=h.ok.n;i++){const w=i*h.ok.bw,x=(h.osa==='a'?h.p[0]+h.t[0]*w:h.p[1]+h.t[1]*w)-(delkou?r.a0:r.b0);deleni.push(x)}
    const chyt=(u,t=1.25)=>{let q=u,m=t;for(const x of deleni)if(abs(x-u)<m){m=abs(x-u);q=x}return q};
    const uc=D.ucel;
    // ---- byty: schodišťová sekce s byty po stranách ----
    const byty=(v0,v1,dolu,sch)=>{const d=v1-v0,n=max(1,round(LL/14)),X=[0];for(let i=1;i<n;i++)X.push(chyt(LL*i/n));X.push(LL);
      for(let i=0;i<n;i++){const u0=X[i],u1=X[i+1],A=u1-u0,cw=3;sekce++;const o={sekce,byt:0};
        const V=(x,y)=>dolu?[v0+x,v0+y]:[v1-y,v1-x];                                    // x = 0 u chodby
        if(d<5.6||A<5){let x=u0;const m=max(1,round(A/4.2));for(let k=0;k<m;k++){const y=k===m-1?u1:chyt(u0+A*(k+1)/m);dej(x,y,v0,v1,k===0?'kuchyn':k%2?'obyvak':'loznice',{...o,byt:sekce*10+1});x=y}continue}
        let lob=d>8.4?d-5.9:1.75;const sl=d-lob,stred=A<8.4?u0:(u0+u1)/2-cw/2;let s0=max(u0,stred),s1=s0+cw;
        if(sch&&sl>=3.9){dej(s0,s1,...V(lob,d),'schody',{...o,od:delkou?(dolu?'b0':'b1'):(dolu?'a0':'a1')});dej(s0,s1,...V(0,lob),'chodba',o)}else dej(s0,s1,...V(0,d),'chodba',o);
        for(const [x0,x1,kd] of [[u0,s0,1],[s1,u1,2]]){const w=x1-x0;if(w<2.2){if(w>1.1)dej(x0,x1,...V(0,d),'komora',{...o,byt:sekce*10+kd});continue}const b={...o,byt:sekce*10+kd},uJ=kd===1?1:0;   // uJ: schodiště je napravo
          const deli=(ya,yb,ta,tb)=>{if(w>5.4){const m=chyt((x0+x1)/2,.9);dej(x0,m,...V(ya,yb),uJ?tb:ta,b);dej(m,x1,...V(ya,yb),uJ?ta:tb,b)}else dej(x0,x1,...V(ya,yb),ta,b)};
          if(d>=9.2){const m0=lob-1.5,m1=m0+2.1;deli(0,m0,'kuchyn','loznice');const kw=min(2.2,w*.42);if(uJ){dej(x0,x0+kw,...V(m0,m1),'koupelna',b);dej(x0+kw,x1,...V(m0,m1),'predsin',b)}else{dej(x0,x1-kw,...V(m0,m1),'predsin',b);dej(x1-kw,x1,...V(m0,m1),'koupelna',b)}deli(m1,d,'obyvak','loznice')}
          else{const m=max(2.6,d*.45);deli(0,m,'kuchyn','koupelna');deli(m,d,'obyvak','loznice')}}}};
    // ---- chodba s místnostmi ----
    const chodby=(v0,v1,dv,sch,vst)=>{const d=v1-v0,typy={urad:['kancelar','kancelar','kancelar','sklad'],skola:['trida','trida','kabinet','trida'],nemocnice:['pokoj','pokoj','ordinace','sklad'],hotel:['hotelovy','hotelovy','hotelovy','koupelna'],posta:['kancelar','sklad','ustredna','kancelar'],kultura:['kancelar','sal','satna','sklad'],kino:['kancelar','sklad','satna','kancelar'],obchod:['sklad','kancelar','prodejna','sklad'],dilna:['dilna','sklad','kancelar','dilna'],byty:['loznice','obyvak','kuchyn','koupelna']}[uc];
      const sir={skola:7.2,nemocnice:5,hotel:3.6,kultura:7,dilna:7}[uc]||4.8,o={sekce:++sekce};
      if(d<5.8){let x=0;const m=max(1,round(LL/5));let hs=!sch;for(let k=0;k<m;k++){const y=k===m-1?LL:chyt(LL*(k+1)/m);if(!hs&&y-x>=4.9&&d>=4.3){dej(x,y,v0,v0+2.8,'schody',{...o,od:delkou?'a0':'b0'});dej(x,y,v0+2.8,v1,'chodba',o);hs=true}else dej(x,y,v0,v1,k===0||m<2?'vestibul':typy[k%4],o);x=y}return}
      const jedna=d<9.2,cw=jedna?1.9:2.3,cv=jedna?(dv[1]&&!dv[0]?v1-cw:v0):(v0+v1)/2-cw/2;dej(0,LL,cv,cv+cw,'chodba',o);
      const radky=jedna?[cv===v0?[v0+cw,v1,0]:[v0,v1-cw,1]]:[[v0,cv,1],[cv+cw,v1,0]];let schodu=0;
      radky.forEach(([q0,q1,uChodbyVpravo],rk)=>{const dd=q1-q0,n=max(1,round(LL/sir)),X=[0];for(let i=1;i<n;i++)X.push(chyt(LL*i/n));X.push(LL);const kSch=new Set();if(sch&&dd>=3.9&&(rk===radky.length-1||!schodu)&&(rk===0||!schodu)){const m=max(1,round(LL/30));for(let q=0;q<m;q++)kSch.add(min(n-1,floor(n*(q+.5)/m)))}
        let vs=vst&&dv[uChodbyVpravo?0:1]?floor(n/2)+(kSch.has(floor(n/2))?(n>1?(floor(n/2)?-1:1):0):0):-1;if(jedna&&!dv[uChodbyVpravo?0:1])vs=-1;
        for(let i=0;i<n;i++){let x=X[i];const y=X[i+1];if(y-x<1.2)continue;if(kSch.has(i)&&i!==vs){const sl=min(dd,6.2),w=min(3.2,y-x),z=uChodbyVpravo?[q1-sl,q1]:[q0,q0+sl];if(w>=2.4){dej(x,x+w,...z,'schody',{...o,od:delkou?(uChodbyVpravo?'b1':'b0'):(uChodbyVpravo?'a1':'a0')});schodu++;x+=w;if(y-x<1.4)continue}}
          dej(x,y,q0,q1,i===vs?'vestibul':typy[(i*3+rk+ri)%4],o)}})};
    // ---- hala s kancelářemi na konci ----
    const haly=(sch)=>{const o={sekce:++sekce},pas=LL>18?min(6,LL*.28):0,typ={obchod:'prodejna',dilna:'dilna',kino:'kinosal',kultura:'sal'}[uc]||'prodejna';let x=0;if(pas){const n=max(2,round(S/5));let hs=!sch;for(let i=0;i<n;i++){let y0=S*i/n,y1=S*(i+1)/n;if(!hs&&pas>=4.6&&y1-y0>=2.6){const w=min(3.2,y1-y0);dej(0,pas,y0,y0+w,'schody',{...o,od:delkou?'a1':'b1'});hs=true;y0+=w;if(y1-y0<1.4)continue}dej(0,pas,y0,y1,['kancelar','sklad','satna','sklad'][i%4],o)}x=pas}
      const n=max(1,round((LL-x)/38));for(let i=0;i<n;i++)dej(x+(LL-x)*i/n,x+(LL-x)*(i+1)/n,0,S,typ,o)};
    const sch=D.patra>1;
    if(['obchod','dilna','kino','kultura'].includes(uc)&&S>=9)haly(sch);
    else if(uc==='byty'){const n=S>15.5?max(2,round(S/11.5)):1;for(let i=0;i<n;i++)byty(S*i/n,S*(i+1)/n,n===1?dole[0]||!dole[1]:i===0,sch)}
    else{const n=S>21?round(S/14):1;for(let i=0;i<n;i++)chodby(S*i/n,S*(i+1)/n,[i===0&&dole[0],i===n-1&&dole[1]],sch,ri===0||kridla.length<3)}
  });
  if(!mist.some(m=>m.typ==='schody'))D.patra=1;
  // čisté rozměry: ustoupit o zeď nebo půl příčky
  for(const m of mist){m.ven={};m.cis={};for(const k of ['a0','a1','b0','b1']){const v=jeVen(m,k);m.ven[k]=v;m.cis[k]=m[k]+(k[1]==='0'?1:-1)*(v.length?ZDI:PRICKA)}}
  // ---------- dveře ----------
  const sous=[];for(let i=0;i<mist.length;i++)for(let j=i+1;j<mist.length;j++){const p=mist[i],q=mist[j];for(const [k,l,o] of [['a1','a0','b'],['a0','a1','b'],['b1','b0','a'],['b0','b1','a']]){if(abs(p[k]-q[l])>.03)continue;const u0=max(p.cis[o+0],q.cis[o+0]),u1=min(p.cis[o+1],q.cis[o+1]);if(u1-u0>1.05)sous.push({i,j,ki:k,kj:l,osa:o,v:p[k],u0,u1})}}
  const typ=i=>mist[i].typ,CH=['chodba','vestibul','predsin'],velka=t=>['prodejna','dilna','sal','kinosal'].includes(t);
  const vaha=e=>{const [p,q]=[typ(e.i),typ(e.j)],[P,Q]=[mist[e.i],mist[e.j]],je=t=>p===t||q===t,jine=P.byt&&Q.byt&&P.byt!==Q.byt;
    if(je('schody')){const s=p==='schody'?P:Q,k=p==='schody'?e.ki:e.kj;if(k!==s.od)return -1;return p===q?-1:CH.includes(p)||CH.includes(q)?0:9}
    if(p==='chodba'&&q==='chodba')return 1;if(je('chodba')&&je('vestibul'))return 1;if(velka(p)&&velka(q))return 1;if(jine)return 40;
    if(je('chodba')&&je('predsin'))return 2;if(je('predsin'))return 3;if(je('koupelna'))return je('kuchyn')||je('loznice')?14:20;if(je('chodba')||je('vestibul'))return P.byt||Q.byt?je('kuchyn')?5:18:4;if(velka(p)||velka(q))return 4;return 16};
  const kor=mist.map((_,i)=>i),naj=i=>{while(kor[i]!==i)i=kor[i]=kor[kor[i]];return i};D.dvere=[];const uz=new Set();
  const otevri=(e,w)=>{const sirka=w<=1&&e.u1-e.u0>2?min(velka(typ(e.i))&&velka(typ(e.j))?5:1.9,e.u1-e.u0-.2):w===0?1.6:.92,s0=min(sirka,e.u1-e.u0-.1);let st=(e.u0+e.u1)/2;if(w>1){const vol=e.u1-e.u0-s0-.24;st=e.u0+.12+s0/2+vol*(R()<.5?.12*R():1-.12*R())}
    D.dvere.push({i:e.i,j:e.j,osa:e.osa,v:e.v,t0:st-s0/2,t1:st+s0/2,w,druh:w<=1?'otvor':'dvere',id:D.dvere.length});uz.add(e.i+','+e.j)};
  sous.map(e=>[vaha(e),R(),e]).filter(q=>q[0]>=0).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).forEach(([w,,e])=>{const A=naj(e.i),B=naj(e.j);if(A!==B){kor[A]=B;otevri(e,w)}else if(!uz.has(e.i+','+e.j)&&(w===0||w===3||w===1&&R()<.7||w===4&&R()<.12))otevri(e,w);
    else if(!uz.has(e.i+','+e.j)&&w>=16&&e.u1-e.u0>1.6&&R()<.16){const st=e.u0+.7+(e.u1-e.u0-1.4)*R();D.dvere.push({i:e.i,j:e.j,osa:e.osa,v:e.v,t0:st-.5,t1:st+.5,w,druh:'dira',id:D.dvere.length});uz.add(e.i+','+e.j)}});
  // ostění: od čistého líce jedné místnosti k líci druhé (mezi křídly bývá tlustší zeď)
  for(const q of D.dvere){const l=[q.i,q.j].map(i=>{const m=mist[i];return abs(m[q.osa==='a'?'b0':'a0']-q.v)<.04?m.cis[q.osa==='a'?'b0':'a0']:m.cis[q.osa==='a'?'b1':'a1']});q.o0=min(...l);q.o1=max(...l)}
  // ---------- vchody ----------
  D.vchody=[];const poradi={vestibul:0,chodba:1,prodejna:1,dilna:1,sal:1,kinosal:1,predsin:3,kancelar:4,kuchyn:5,obyvak:5,trida:5,sklad:5};
  const kand=[];for(const m of mist)for(const k of ['a0','a1','b0','b1'])for(const q of m.ven[k]){if(q.h.o||q.u1-q.u0<1.9||!(m.typ in poradi))continue;const V=m[k],L=q.u1-q.u0;for(const f of L>7?[.5,.25,.75,.12,.88]:L>4?[.5,.25,.75]:[.5])kand.push({m:m.id,k,osa:q.h.osa,u:q.u0+L*f,v:V,n:q.h.n,p:poradi[m.typ]+(f===.5?0:.3),delka:L,kor:naj(m.id)})}
  D.kand=kand;D.koren=naj;D.obvod=L;D.rozsah=[a0,a1,b0,b1];return D}

// Vybrat vchody, ke kterým se zvenku dá dojít (volno(x,z) = místo před dveřmi), a vyřadit odříznuté části domu
export function vyberVchody(D,volno){
  const max_=D.ucel==='byty'?16:9,vz=[],l=D.kand.map(e=>{const [a,b]=e.osa==='a'?[e.u,e.v]:[e.v,e.u],o=1.05,ven=D.svet(a+e.n[0]*o,b+e.n[1]*o),dov=[a-e.n[0]*(ZDI+.5),b-e.n[1]*(ZDI+.5)],[x,z]=D.svet(a,b);return {...e,a,b,ven,dov,nx:e.n[0]*D.c-e.n[1]*D.s,nz:e.n[0]*D.s+e.n[1]*D.c,x,z}}).sort((p,q)=>p.p-q.p||q.delka-p.delka);
  // nejdřív jeden vchod do každé oddělené části, potom další do chodeb
  for(const dalsi of [false,true])for(const e of l){if(vz.length>=max_)break;const uz=vz.some(q=>q.kor===e.kor);if(uz!==dalsi||dalsi&&e.p>1||vz.some(q=>hypot(q.a-e.a,q.b-e.b)<(uz?10:3))||!volno(e.ven[0],e.ven[1]))continue;vz.push(e)}
  D.vchody=vz.map((e,i)=>({...e,id:i}));const k=new Set(vz.map(e=>e.kor));D.pristupne=new Set(D.mist.filter(m=>k.has(D.koren(m.id))).map(m=>m.id));
  if(D.patra>1&&!D.mist.some(m=>m.typ==='schody'&&D.pristupne.has(m.id)))D.patra=1;
  // do pater vedou jen části domu se schodištěm
  const n=new Set(D.mist.filter(m=>m.typ==='schody'&&D.pristupne.has(m.id)).map(m=>D.koren(m.id)));D.nahore=new Set(D.mist.filter(m=>n.has(D.koren(m.id))).map(m=>m.id));D.dosah=p=>p?D.nahore:D.pristupne;return D}

// Výška podlahy: nejbližší plocha pod nohama. y = výška nohou
export function schodiste(m){const o=m.od,podelA=o[0]==='a',c=m.cis,sir=podelA?c.b1-c.b0:c.a1-c.a0,del=podelA?c.a1-c.a0:c.b1-c.b0;
  return {podelA,sir,del,beh:del-2*KROK,mist:(a,b)=>{const t=podelA?(o==='a0'?a-c.a0:c.a1-a):(o==='b0'?b-c.b0:c.b1-b),w=podelA?b-c.b0:a-c.a0;return [w,t]},svet:(w,t)=>podelA?[o==='a0'?c.a0+t:c.a1-t,c.b0+w]:[c.a0+w,o==='b0'?c.b0+t:c.b1-t]}}
export const patroZ=(D,y)=>max(0,min(D.patra-1,floor((y-D.y0+.55)/D.fh)));
export function mistnost(D,a,b){for(const m of D.mist)if(a>=m.a0&&a<=m.a1&&b>=m.b0&&b<=m.b1)return m;return null}
export function vyskaV(D,a,b,y){
  const m=mistnost(D,a,b),n=patroZ(D,y);if(!m||m.typ!=='schody'||D.patra<2)return D.y0+n*D.fh;
  const S=m.sch||(m.sch=schodiste(m)),[w,t]=S.mist(a,b),r=(y-D.y0)/D.fh;if(t<KROK)return D.y0+n*D.fh;
  let f;if(t>S.del-KROK)f=.5;else{const q=(t-KROK)/S.beh*.5;f=w<S.sir/2?q:1-q}
  const k=max(0,min(D.patra-2,floor(r+.55/D.fh-f)));return D.y0+(k+f)*D.fh}

// ---------- stěny pro pohyb: strany místností bez otvorů, ostění dveří a zábradlí schodišť ----------
export function stenyDomu(D){
  if(D.steny)return D.steny;const o=[],strany=[['a0','b'],['a1','b'],['b0','a'],['b1','a']];
  for(const m of D.mist)for(const [k,osa] of strany){const v=m.cis[k],u0=m.cis[osa+'0'],u1=m.cis[osa+'1'],ot=D.dvere.filter(q=>(q.i===m.id||q.j===m.id)&&q.osa===osa&&abs(q.v-m[k])<.04).sort((x,y)=>x.t0-y.t0);let u=u0;for(const q of [...ot,{t0:u1,t1:u1}]){if(q.t0-u>.02)o.push(osa==='a'?[u,v,q.t0,v]:[v,u,v,q.t0]);u=max(u,q.t1)}}
  for(const q of D.dvere)for(const t of [q.t0,q.t1])o.push(q.osa==='a'?[t,q.o0,t,q.o1]:[q.o0,t,q.o1,t]);
  const jen=[];for(const m of D.mist)if(m.typ==='schody'&&D.patra>1){const S=m.sch||(m.sch=schodiste(m)),h=S.sir/2;o.push([...S.svet(h,KROK),...S.svet(h,S.del-KROK)]);jen.push({p:D.patra-1,s:[...S.svet(0,KROK),...S.svet(h,KROK)]},{p:0,s:[...S.svet(h,KROK),...S.svet(S.sir,KROK)]})}
  // mřížka 2 m pro rychlé hledání
  const [a0,a1,b0]=D.rozsah,C=2,n=ceil((a1-a0)/C)+3,sit=new Map(),dej=s=>{const i0=floor((min(s[0],s[2])-a0-.35)/C),i1=floor((max(s[0],s[2])-a0+.35)/C),j0=floor((min(s[1],s[3])-b0-.35)/C),j1=floor((max(s[1],s[3])-b0+.35)/C);for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const k=(j+1)*n+i+1;let l=sit.get(k);if(!l)sit.set(k,l=[]);l.push(s)}};o.forEach(dej);
  return D.steny={vse:o,jen,u:(a,b)=>sit.get((floor((b-b0)/C)+1)*n+floor((a-a0)/C)+1)||[]}}
