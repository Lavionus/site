// Pripjať (Opus 5.6) – do kterých místností patra je z daného místa vidět. Bez three.js, jen půdorys.
// Pohled prochází otevřenými dveřmi a dírami ve zdi, každý otvor zúží výseč. Zavřené dveře nepustí nic.
const {hypot,min,max}=Math,PRUCHOD=new Set(['otvor','pryc','dokoran']);
const otevreny=q=>q.druh==='dira'||PRUCHOD.has(q.stav);
// Otvory podle místností: Map id → [{q, kam}]; nechává se u patra, po otevření dveří se počítá znovu
export function otvory(P){const o=new Map(),dej=(i,q,kam)=>{let l=o.get(i);if(!l)o.set(i,l=[]);l.push({q,kam})};for(const q of P.dvere)if(otevreny(q)||q.uhel>.03&&q.stav!=='zatlucene'&&q.stav!=='zabedneno'){dej(q.i,q,q.j);dej(q.j,q,q.i)}return o}
// ořez úsečky A–B polorovinou „vlevo od paprsku r“ (z = 1) nebo vpravo (z = −1); body jsou vůči oku
function orez(A,B,r,z){const f=p=>(r[0]*p[1]-r[1]*p[0])*z,a=f(A),b=f(B);if(a<0&&b<0)return null;if(a>=0&&b>=0)return [A,B];const t=a/(a-b),C=[A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t];return a<0?[C,B]:[A,C]}
// Vrátí množinu id místností viditelných z bodu (a, b) v místnosti start. rezerva = o kolik metrů jsou otvory větší (pohupování hlavy)
export function viditelne(P,start,a,b,{rezerva=.18,hloubka=14}={}){
  const O=P.otvory||(P.otvory=otvory(P)),V=new Set([start]),cesta=new Set([start]);let kroku=0;
  const jdi=(id,vys,h)=>{if(h>=hloubka||kroku>3000)return;for(const {q,kam} of O.get(id)||[]){if(cesta.has(kam))continue;kroku++;
      const t0=q.t0-rezerva,t1=q.t1+rezerva;let A=q.osa==='a'?[t0-a,q.v-b]:[q.v-a,t0-b],B=q.osa==='a'?[t1-a,q.v-b]:[q.v-a,t1-b],dal=vys;
      const kolmo=q.osa==='a'?A[1]:A[0],podel=q.osa==='a'?a:b,uvnitr=Math.abs(kolmo)<.45&&podel>t0-.3&&podel<t1+.3;          // oko mezi futry: výseč se nezužuje
      if(!uvnitr){if(A[0]*B[1]-A[1]*B[0]<0)[A,B]=[B,A];if(vys){let s=orez(A,B,vys[0],1);if(!s)continue;s=orez(s[0],s[1],vys[1],-1);if(!s)continue;[A,B]=s}dal=[A,B]}
      V.add(kam);cesta.add(kam);jdi(kam,dal,h+1);cesta.delete(kam)}};
  jdi(start,null,0);return V}
// Křídla domu proti sobě: oknem je vidět do oken druhého křídla. Přidá místnosti, jejichž okna se s okny viditelných „vidí“.
const VEN={a0:[-1,0],a1:[1,0],b0:[0,-1],b1:[0,1]};
export function pridejOkna(D,V){const l=D.oknaVen||(D.oknaVen=D.mist.flatMap(m=>Object.keys(VEN).filter(s=>m.okna?.[s]?.length).map(s=>({id:m.id,n:VEN[s],a:s[0]==='a'?m[s]:(m.a0+m.a1)/2,b:s[0]==='b'?m[s]:(m.b0+m.b1)/2,w:(s[0]==='a'?m.b1-m.b0:m.a1-m.a0)/2}))));
  const vid=l.filter(o=>V.has(o.id));for(const x of l){if(V.has(x.id))continue;for(const o of vid){const e=x.a-o.a,f=x.b-o.b;if(e*o.n[0]+f*o.n[1]>-max(x.w,o.w)*(o.n[0]*x.n[0]+o.n[1]*x.n[1]===0?1:0)+.1&&-(e*x.n[0]+f*x.n[1])>-max(x.w,o.w)*(o.n[0]*x.n[0]+o.n[1]*x.n[1]===0?1:0)+.1&&hypot(e,f)<90&&(o.n[0]!==x.n[0]||o.n[1]!==x.n[1])){V.add(x.id);break}}}return V}
