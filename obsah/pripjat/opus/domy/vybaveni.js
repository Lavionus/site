// Pripjať (Opus 5.6) – co je v místnostech: nábytek, stav dveří, zatlučené průchody a místa k prohledání. Čistá data (test _test/pripjat_domy_test.js).
// Přidat kus nábytku = řádek v KUSY, tvar v nabytek.js a zmínka v POKOJE.
import {nahoda,stenyDomu,schodiste,PRICKA,TELO,KROK} from './plan.js';

const {min,max,abs,hypot,floor,ceil,PI}=Math;
// w podél zdi, d hloubka, h výška horní plochy, s = světlá výška pod kusem (dá se podlézt), vrch = nedá se na něj vylézt, hledat = druh skrýše, zed = visí na zdi bez kolize
export const KUSY={
  linka:{w:1.8,d:.6,h:.88,hledat:'kuchyn'},sporak:{w:.55,d:.58,h:.87},lednice:{w:.6,d:.62,h:1.45,vrch:1,hledat:'kuchyn'},stul:{w:1.1,d:.7,h:.76,s:.68},zidle:{w:.42,d:.42,h:.46},
  stena:{w:2.4,d:.45,h:2.05,vrch:1,hledat:'skrin'},pohovka:{w:1.9,d:.85,h:.45},televize:{w:.75,d:.5,h:.95,vrch:1},stolek:{w:1,d:.52,h:.5},kreslo:{w:.75,d:.75,h:.45},
  postel:{w:.95,d:2,h:.48},skrin:{w:1.15,d:.56,h:1.95,vrch:1,hledat:'skrin'},nocni:{w:.45,d:.4,h:.55,hledat:'supliky'},postylka:{w:.65,d:1.2,h:.9,vrch:1},
  vana:{w:1.6,d:.7,h:.56},zachod:{w:.4,d:.65,h:.42},umyvadlo:{w:.52,d:.42,h:.85,vrch:1},botnik:{w:.8,d:.34,h:.95,vrch:1,hledat:'supliky'},
  regal:{w:1.4,d:.45,h:1.9,vrch:1,hledat:'sklad'},bedna:{w:.75,d:.5,h:.48,hledat:'bedna'},psaci:{w:1.3,d:.65,h:.76,s:.66,hledat:'supliky'},kartoteka:{w:.48,d:.6,h:1.32,vrch:1,hledat:'supliky'},
  lavice:{w:1.2,d:.5,h:.76,s:.68},tabule:{w:3,d:.06,zed:1},nemocnicni:{w:.9,d:2,h:.62,s:.42},lekarska:{w:.8,d:.38,h:1.7,vrch:1,hledat:'lekarna'},lehatko:{w:.65,d:1.85,h:.72,s:.5},
  pult:{w:1.9,d:.6,h:1,hledat:'pult'},gondola:{w:3,d:.9,h:1.55,vrch:1},vozik:{w:.55,d:.85,h:.95,vrch:1},ponk:{w:1.8,d:.7,h:.86,s:.6,hledat:'naradi'},stroj:{w:1.2,d:.95,h:1.4,vrch:1},
  sedacky:{w:3.3,d:.55,h:.46},skrinky:{w:.95,d:.45,h:1.85,vrch:1,hledat:'skrinky'},lavicka:{w:1.6,d:.36,h:.45,s:.36},ustredna:{w:.8,d:.42,h:2.05,vrch:1},
  stit:{w:.95,d:.14,zed:1,hledat:'stit'},lekarnicka:{w:.42,d:.15,zed:1,hledat:'lekarnicka'},nastenka:{w:1.4,d:.05,zed:1},radiator:{w:1.1,d:.12,zed:1},sut:{w:1.1,d:.9,zed:1},sloup:{w:.42,d:.42,h:9,vrch:1},batoh:{w:.42,d:.3,zed:1,hledat:'batoh'},
};
const POKOJE={ // [kus, pravděpodobnost, počet]
  kuchyn:[['linka',.95],['sporak',.9],['lednice',.75],['stul',.8,1,'volne'],['zidle',.7,2,'volne']],
  obyvak:[['stena',.9],['pohovka',.8],['televize',.6],['kreslo',.55],['stolek',.6,1,'volne']],
  loznice:[['skrin',.85],['postel',.95],['postel',.4],['nocni',.7],['postylka',.2]],
  koupelna:[['vana',.8],['zachod',.9],['umyvadlo',.9]],predsin:[['botnik',.7],['skrin',.25]],komora:[['regal',.8],['bedna',.6]],
  sklad:[['regal',.95],['regal',.7],['regal',.5],['bedna',.8],['bedna',.5]],kancelar:[['psaci',.95],['kartoteka',.8],['skrin',.55],['psaci',.4],['zidle',.8,2,'volne']],
  kabinet:[['psaci',.9],['skrin',.8],['regal',.6],['zidle',.6,1,'volne']],pokoj:[['nemocnicni',1],['nemocnicni',.9],['nocni',.8],['nemocnicni',.6],['umyvadlo',.5]],
  ordinace:[['lekarska',1],['lehatko',.85],['psaci',.8],['lekarska',.4],['zidle',.6,1,'volne']],hotelovy:[['postel',.95],['skrin',.8],['nocni',.7],['kreslo',.5],['postel',.4]],
  satna:[['skrinky',1],['skrinky',.9],['skrinky',.7],['lavicka',.8,1,'volne']],ustredna:[['ustredna',1],['ustredna',1],['ustredna',.9],['ustredna',.8],['ustredna',.7],['psaci',.8]],
  vestibul:[['pult',.6],['lavicka',.7],['nastenka',.8]],chodba:[],schody:[],
};
export const VYSKA_TELA={stoj:1.72,drep:1.08,leh:.48};

// Vybavení jednoho patra. o.zvlast = {mistnost id: [kusy navíc]} (věci pro příběh)
export function vybavPatro(D,n,o={}){
  const R=nahoda(D.sem*17+D.bi*5021+n*977+3),kusy=[],dvere=[];let pid=0;
  const dvereV=D.mist.map(()=>[]);D.dvere.forEach(q=>{dvereV[q.i].push(q);dvereV[q.j].push(q)});
  for(const q of D.dvere){let stav='otvor';if(q.druh==='dira')stav='dira';else if(q.druh==='dvere'){const r=R();stav=r<.33?'pryc':r<.76?'dokoran':r<.89||q.w<3||q.w>=9?'zavrene':'zatlucene'}dvere.push({...q,stav,strana:R()<.5?1:-1,pant:R()<.5?1:-1})}
  for(const m of D.mist){if(!D.dosah(n).has(m.id))continue;const c=m.cis,A=c.a1-c.a0,B=c.b1-c.b0,pl=A*B,moje=[];
    const dz=dvereV[m.id].map(q=>{const p=.95;return q.osa==='a'?[q.t0-.12,q.t1+.12,abs(q.v-m.b0)<.05?c.b0-.1:c.b1-p,abs(q.v-m.b0)<.05?c.b0+p:c.b1+.1]:[abs(q.v-m.a0)<.05?c.a0-.1:c.a1-p,abs(q.v-m.a0)<.05?c.a0+p:c.a1+.1,q.t0-.12,q.t1+.12]});
    if(!n)for(const e of D.vchody)if(e.m===m.id)dz.push([e.dov[0]-.8,e.dov[0]+.8,e.dov[1]-.8,e.dov[1]+.8]);
    const pres=(p,q,o=0)=>p[0]<q[1]+o&&p[1]>q[0]-o&&p[2]<q[3]+o&&p[3]>q[2]-o,volno=(x,mez=0)=>x[0]>=c.a0-.01&&x[1]<=c.a1+.01&&x[2]>=c.b0-.01&&x[3]<=c.b1+.01&&!dz.some(q=>pres(x,q))&&!moje.some(k=>pres(x,k.x,mez));
    // průchodnost: všechny dveře místnosti musí zůstat propojené
    const projde=()=>{const g=.22,na=ceil(A/g),nb=ceil(B/g),V=new Uint8Array(na*nb);for(const k of moje){if(k.zed)continue;const q=k.x,i0=max(0,ceil((q[0]-TELO-c.a0)/g-.5)),i1=min(na-1,floor((q[1]+TELO-c.a0)/g-.5)),j0=max(0,ceil((q[2]-TELO-c.b0)/g-.5)),j1=min(nb-1,floor((q[3]+TELO-c.b0)/g-.5));for(let j=j0;j<=j1;j++)V.fill(1,j*na+i0,j*na+i1+1)}
      const cil=dz.map(q=>[min(na-2,max(1,floor((max(c.a0+.3,min(c.a1-.3,(q[0]+q[1])/2))-c.a0)/g))),min(nb-2,max(1,floor((max(c.b0+.3,min(c.b1-.3,(q[2]+q[3])/2))-c.b0)/g)))]);if(!cil.length)return V;const f=[cil[0][1]*na+cil[0][0]];if(V[f[0]])return null;V[f[0]]=2;while(f.length){const p=f.pop(),i=p%na,j=p/na|0;for(const [e,h] of [[1,0],[-1,0],[0,1],[0,-1]]){const x=i+e,y=j+h;if(x<1||y<1||x>=na-1||y>=nb-1)continue;const q=y*na+x;if(!V[q]){V[q]=2;f.push(q)}}}
      if(cil.some(([i,j])=>V[j*na+i]!==2))return null;V.na=na;V.nb=nb;V.g=g;return V};
    // r = kam je kus otočený čelem: 0 +b, 1 +a, 2 −b, 3 −a
    const poloz=(typ,a,b,r,dal={})=>{const K=KUSY[typ],[w,d]=r%2?[K.d,K.w]:[K.w,K.d],k={typ,a,b,r,x:[a-w/2,a+w/2,b-d/2,b+d/2],h:K.h||0,s:K.s||0,vrch:!!K.vrch,zed:!!K.zed,m:m.id,...dal};moje.push(k);return k};
    const keZdi=(typ,pokusu=16,dal)=>{const K=KUSY[typ];for(let t=0;t<pokusu;t++){const r=floor(R()*4),L=r%2?B:A;if(K.w>L-.1||K.d>(r%2?A:B)-.7&&!K.zed)continue;const u=R()<.45?(R()<.5?K.w/2:L-K.w/2):K.w/2+R()*(L-K.w),o=K.d/2+.015,[a,b]=r===0?[c.a0+u,c.b0+o]:r===2?[c.a0+u,c.b1-o]:r===1?[c.a0+o,c.b0+u]:[c.a1-o,c.b0+u];
        const x=r%2?[a-K.d/2,a+K.d/2,b-K.w/2,b+K.w/2]:[a-K.w/2,a+K.w/2,b-K.d/2,b+K.d/2];if(!volno(x))continue;if(K.h>1.1||typ==='tabule'||typ==='stit'||typ==='lekarnicka'||typ==='nastenka'){const st=r===0?'b0':r===2?'b1':r===1?'a0':'a1';if(oknoV(D,m,st,n,u-K.w/2,u+K.w/2))continue}
        const k=poloz(typ,a,b,r,dal);if(k.zed||pl>120||projde())return k;moje.pop()}return null};
    const volne=(typ)=>{const K=KUSY[typ];for(let t=0;t<10;t++){const r=floor(R()*4),[w,d]=r%2?[K.d,K.w]:[K.w,K.d];if(A<w+1.4||B<d+1.4)return null;const a=c.a0+.6+w/2+R()*(A-w-1.2),b=c.b0+.6+d/2+R()*(B-d-1.2);if(!volno([a-w/2,a+w/2,b-d/2,b+d/2],.12))continue;const k=poloz(typ,a,b,r,{natoc:(R()-.5)*(typ==='zidle'?1.4:.3)});if(projde())return k;moje.pop()}return null};
    for(const t of o.zvlast?.[m.id]||[])keZdi(t,60,{zvlast:1})||keZdi(t,200,{zvlast:1});
    const rady=(typ,krokA,krokB,okA,okB,r,pst=.85)=>{const K=KUSY[typ],[w,d]=r%2?[K.d,K.w]:[K.w,K.d],na=floor((A-2*okA+krokA-w)/krokA),nb=floor((B-2*okB+krokB-d)/krokB);if(na<1||nb<1)return;const sa=(A-((na-1)*krokA+w))/2,sb=(B-((nb-1)*krokB+d))/2;for(let i=0;i<na;i++)for(let j=0;j<nb;j++){const a=c.a0+sa+w/2+i*krokA,b=c.b0+sb+d/2+j*krokB,ja=(R()-.5)*.2;if(R()>pst||!volno([a-w/2+ja,a+w/2+ja,b-d/2,b+d/2],.05))continue;poloz(typ,a+ja,b,r)}};
    const sloupy=()=>{if(min(A,B)<11)return;const na=max(2,Math.round(A/6.5)),nb=max(2,Math.round(B/6.5));for(let i=1;i<na;i++)for(let j=1;j<nb;j++){const a=c.a0+A*i/na,b=c.b0+B*j/nb;if(volno([a-.21,a+.21,b-.21,b+.21]))poloz('sloup',a,b,0)}};
    switch(m.typ){
      case 'trida':{const r=A>=B?1:0;keZdi('tabule',30);keZdi('skrin',12);keZdi('psaci',14);if(r)rady('lavice',1.15,2.1,1.6,.75,1,.8);else rady('lavice',2.1,1.15,.75,1.6,0,.8);for(let i=0;i<5;i++)volne('zidle');break}
      case 'prodejna':sloupy();for(let i=0;i<max(2,pl/90);i++)keZdi('pult');for(let i=0;i<min(6,pl/60);i++)keZdi('regal');A>=B?rady('gondola',4.6,2.9,2.4,2.2,0,.62):rady('gondola',2.9,4.6,2.2,2.4,1,.62);for(let i=0;i<min(4,pl/70);i++)volne('vozik');break;
      case 'dilna':sloupy();for(let i=0;i<max(2,pl/60);i++)keZdi('ponk');for(let i=0;i<min(5,pl/70);i++)keZdi('regal');for(let i=0;i<min(8,pl/40);i++)volne('stroj');for(let i=0;i<min(6,pl/50);i++)volne('bedna');break;
      case 'kinosal':A>=B?rady('sedacky',1.05,3.75,2.2,1.4,1,.92):rady('sedacky',3.75,1.05,1.4,2.2,0,.92);break;
      case 'sal':sloupy();for(let i=0;i<4;i++)keZdi('lavicka');keZdi('pult');for(let i=0;i<min(14,pl/16);i++)volne('zidle');break;
      default:for(const [t,p,k=1,jak] of POKOJE[m.typ]||[])for(let i=0;i<k;i++)if(R()<p)jak==='volne'?volne(t):keZdi(t)}
    if(m.typ==='chodba'&&!m.byt){const dl=max(A,B);if(D.ucel!=='byty'&&dl>9&&R()<.7)keZdi('stit',24);if(D.ucel!=='byty'&&R()<.5)keZdi('lekarnicka',20);if(dl>8)for(let i=0;i<dl/14;i++)R()<.5?keZdi('lavicka',6):keZdi('nastenka',8)}
    if(m.typ==='trida'&&R()<.25||m.typ==='ordinace'||m.typ==='dilna'&&R()<.6)keZdi('lekarnicka',20);
    if(m.typ!=='schody'&&R()<.3)keZdi('sut',5);
    // topení pod okny je jen na pohled
    if(!['schody','koupelna','sklad','komora'].includes(m.typ))for(const [st,r] of [['b0',0],['b1',2],['a0',1],['a1',3]]){if(!m.ven[st]?.length||R()<.35)continue;const L=r%2?B:A;for(const w of oknaMistnosti(D,m,st,n).slice(0,8)){const u=(w[0]+w[1])/2;if(w[2]<.6||u<.6||u>L-.6)continue;const o=.075,[a,b]=r===0?[c.a0+u,c.b0+o]:r===2?[c.a0+u,c.b1-o]:r===1?[c.a0+o,c.b0+u]:[c.a1-o,c.b0+u],x=r%2?[a-.06,a+.06,b-.55,b+.55]:[a-.55,a+.55,b-.06,b+.06];if(!moje.some(k=>pres(x,k.x)))poloz('radiator',a,b,r)}}
    // prohledat jde jen to, k čemu se dá dojít
    let V=projde();while(!V&&moje.length){const i=moje.findLastIndex(k=>!k.zed&&!k.zvlast);if(i<0)break;moje.splice(i,1);V=projde()}
    for(const k of moje){const K=KUSY[k.typ];if(K.hledat){const dx=[0,1,0,-1][k.r],dy=[1,0,-1,0][k.r],v=(k.r%2?k.x[1]-k.x[0]:k.x[3]-k.x[2])/2+TELO+.22,a=k.a+dx*v,b=k.b+dy*v,i=floor((a-c.a0)/(V?.g||1)),j=floor((b-c.b0)/(V?.g||1));const jde=!V||!V.na||[[0,0],[1,0],[-1,0],[0,1],[0,-1],[dx,dy],[2*dx,2*dy]].some(([e,h])=>V[(j+h)*V.na+i+e]===2);if(jde||k.zvlast){k.hledat=K.hledat;k.cil=[k.a+dx*(v-TELO-.2),k.b+dy*(v-TELO-.2)]}}
      k.id=`${D.bi}.${n}.${pid++}`;kusy.push(k)}}
  // zatlučené dveře, díry ve zdi a zavřené dveře jako překážky
  const prek=dvere.map(q=>{const x=q.osa==='a'?[q.t0,q.t1,q.v-.07,q.v+.07]:[q.v-.07,q.v+.07,q.t0,q.t1];return q.stav==='zatlucene'?{x,s:.62,dvere:q}:q.stav==='dira'?{x,s:.8,dvere:q}:q.stav==='zavrene'||q.stav==='zabedneno'?{x,s:0,dvere:q}:null}).filter(Boolean);
  const P={n,kusy,dvere,prek};stavba(D,P);return P}

// okna zdi místnosti: [u0,u1,y0,y1] od začátku strany (u roste s a nebo b), výšky nad podlahou patra
export function oknaMistnosti(D,m,st,n){
  const osa=st[0]==='a'?'b':'a',z=m.cis[osa+'0'],k=m.cis[osa+'1'],o=[];for(const {h} of m.ven[st]||[]){if(h.o<0)continue;for(let i=0;i<h.ok.n;i++){const w=h.ok.pole(i,n);if(!w)continue;if(h.o&&D.zak+n*D.fh+w[2]<h.o/10-.3)continue;const f=u=>osa==='a'?h.p[0]+h.t[0]*u:h.p[1]+h.t[1]*u;let u0=f(w[0]),u1=f(w[1]);if(u0>u1)[u0,u1]=[u1,u0];u0=max(u0,z+.06)-z;u1=min(u1,k-.06)-z;if(u1-u0>.28)o.push([u0,u1,w[2],min(w[3],D.fh-.3)])}}
  return o.sort((a,b)=>a[0]-b[0])}
const oknoV=(D,m,st,n,u0,u1)=>oknaMistnosti(D,m,st,n).some(w=>w[0]<u1&&w[1]>u0);

// ---------- pohyb v patře ----------
export function stavba(D,P){
  const st=stenyDomu(D),jen=st.jen.filter(q=>q.p===P.n).map(q=>q.s),C=2,[a0,,b0]=D.rozsah,sit=new Map(),kl=(a,b)=>(floor((b-b0)/C)+1)*4096+floor((a-a0)/C)+1;
  const dej=(o)=>{const [p,q,r,s]=o.x;for(let i=floor((p-a0-.3)/C);i<=floor((q-a0+.3)/C);i++)for(let j=floor((r-b0-.3)/C);j<=floor((s-b0+.3)/C);j++){const k=(j+1)*4096+i+1;let l=sit.get(k);if(!l)sit.set(k,l=[]);l.push(o)}};
  P.prekazky=()=>{sit.clear();for(const k of P.kusy)if(!k.zed)dej({x:k.x,t:k.vrch?undefined:k.h,s:k.s});for(const q of P.prek)dej({x:q.x,t:undefined,s:q.s,uzke:1})};P.prekazky();
  // překážky v bodě pro tělo vysoké v (podlaha patra = 0): [horní plocha | undefined]
  P.kusyV=(a,b,v,r=TELO-.02)=>{const l=sit.get(kl(a,b));if(!l)return [];const o=[];for(const q of l){const e=q.uzke?.2:r;if(a>q.x[0]-(q.uzke?0:e)&&a<q.x[1]+(q.uzke?0:e)&&b>q.x[2]-(q.uzke?0:e)&&b<q.x[3]+(q.uzke?0:e)||q.uzke&&uzke(q.x,a,b)){if(q.s&&v<=q.s)continue;o.push(q.t)}}return o};
  const uzke=(x,a,b)=>x[1]-x[0]>x[3]-x[2]?a>x[0]&&a<x[1]&&abs(b-(x[2]+x[3])/2)<.27:b>x[2]&&b<x[3]&&abs(a-(x[0]+x[1])/2)<.27;
  P.vytlac=(p,r=TELO)=>{let nic=true;for(let it=0;it<3;it++){let h=false;for(const l of [st.u(p.a,p.b),jen])for(const [a,b,c,d] of l){const ex=c-a,ez=d-b,t=max(0,min(1,((p.a-a)*ex+(p.b-b)*ez)/(ex*ex+ez*ez||1))),dx=p.a-a-ex*t,dz=p.b-b-ez*t,q=hypot(dx,dz);if(q<r&&q>1e-6){p.a+=dx/q*(r-q);p.b+=dz/q*(r-q);h=true;nic=false}}if(!h)break}return nic};
  // přímá viditelnost mezi dvěma body patra ve výšce očí (zdi a zavřené dveře)
  P.vidi=(a,b,c,d)=>{const L=hypot(c-a,d-b),n=ceil(L/.5)||1,vid=new Set();for(let i=0;i<=n;i++){const x=a+(c-a)*i/n,z=b+(d-b)*i/n;for(const s of st.u(x,z)){if(vid.has(s))continue;vid.add(s);if(protina(a,b,c,d,...s))return false}}for(const q of P.prek)if(q.dvere.stav!=='zatlucene'){const x=q.x,m=[(x[0]+x[1])/2,(x[2]+x[3])/2];if(x[1]-x[0]>x[3]-x[2]?protina(a,b,c,d,x[0],m[1],x[1],m[1]):protina(a,b,c,d,m[0],x[2],m[0],x[3]))return false}return true}}
export function protina(a,b,c,d,e,f,g,h){const D=(c-a)*(h-f)-(d-b)*(g-e);if(abs(D)<1e-9)return false;const t=((e-a)*(h-f)-(f-b)*(g-e))/D,u=((e-a)*(d-b)-(f-b)*(c-a))/D;return t>=0&&t<=1&&u>=0&&u<=1}

// ---------- hledání cesty: vlna od cíle po mřížce 0,4 m ----------
export function sitPatra(D,P){
  const g=.4,[a0,a1,b0,b1]=D.rozsah,na=ceil((a1-a0)/g),nb=ceil((b1-b0)/g),V=new Uint8Array(na*nb).fill(1),st=stenyDomu(D);
  for(const m of D.mist){if(!D.dosah(P.n).has(m.id))continue;const c=m.cis;for(let j=max(0,ceil((c.b0-b0+.2)/g-.5));(j+.5)*g+b0<c.b1-.2;j++)for(let i=max(0,ceil((c.a0-a0+.2)/g-.5));(i+.5)*g+a0<c.a1-.2;i++){const a=a0+(i+.5)*g,b=b0+(j+.5)*g;if(!P.kusyV(a,b,1.2,.17).length)V[j*na+i]=0}}
  for(const q of P.dvere){if(q.stav!=='otvor'&&q.stav!=='pryc'&&q.stav!=='dokoran')continue;const m=(q.t0+q.t1)/2;for(let e=-.7;e<=.7;e+=.1)for(const o of q.t1-q.t0>1.4?[-.35,0,.35]:[0]){const a=q.osa==='a'?m+o:q.v+e,b=q.osa==='a'?q.v+e:m+o,i=floor((a-a0)/g),j=floor((b-b0)/g);if(!P.kusyV(a,b,1.2,.1).length)V[j*na+i]=0}}
  // zábradlí schodišť
  for(const m of D.mist)if(m.typ==='schody'&&D.patra>1){const S=m.sch||(m.sch=schodiste(m));for(let t=KROK;t<S.del-KROK;t+=.2){const [a,b]=S.svet(S.sir/2,t);V[floor((b-b0)/g)*na+floor((a-a0)/g)]=1}
    if(P.n===D.patra-1||P.n===0)for(let w=.1;w<S.sir/2;w+=.2){const [a,b]=S.svet(P.n?w:S.sir/2+w,KROK+.1);if(!(P.n===0&&D.patra===1))V[floor((b-b0)/g)*na+floor((a-a0)/g)]=1}}
  const N={na,nb,g,V,i:(a,b)=>{const i=floor((a-a0)/g),j=floor((b-b0)/g);return i<0||j<0||i>=na||j>=nb?-1:j*na+i},bod:k=>[a0+(k%na+.5)*g,b0+((k/na|0)+.5)*g],
    blizko(a,b){const k=N.i(a,b);if(k>=0&&!V[k])return k;let nej=-1,m=9;for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){const q=N.i(a+i*g,b+j*g);if(q<0||V[q])continue;const [x,y]=N.bod(q),d=hypot(x-a,y-b);if(d<m){m=d;nej=q}}return nej},
    vlna(a,b,mez=1e9){const Dm=new Int32Array(na*nb).fill(-1),k=N.blizko(a,b);if(k<0)return Dm;const f=[k];Dm[k]=0;for(let q=0;q<f.length;q++){const p=f[q],d=Dm[p];if(d>=mez)break;const i=p%na;for(const [e,x] of [[1,i<na-1],[-1,i>0],[na,1],[-na,1]]){const s=p+e;if(!x||s<0||s>=V.length||V[s]||Dm[s]>=0)continue;Dm[s]=d+1;f.push(s)}}return Dm},
    // další bod po spádu vlny
    dal(Dm,a,b){const k=N.blizko(a,b);if(k<0||Dm[k]<0)return null;let q=k;for(let s=0;s<4;s++){const i=q%na;let nej=q;for(const [e,x] of [[1,i<na-1],[-1,i>0],[na,1],[-na,1]]){const w=q+e;if(x&&w>=0&&w<V.length&&Dm[w]>=0&&Dm[w]<Dm[nej])nej=w}if(nej===q)break;q=nej}return N.bod(q)}};
  return N}
