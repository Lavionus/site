// Pripjať, 4. kapitola „Přežití“ – pravidla stavění z bloků: tvary a materiály, opora a zřícení, srážky, paprsek a cesta nemrtvých ke hráči.
// Bez DOM a bez 3D. Mřížka po metru rovnoběžně s osami světa, patro 0 stojí na zemi (ZEM). Stav je s.pz.bloky: {"x,y,z":[tvar,materiál,zbývá,otočení,otevřeno]}.
// Testuje _test/pripjat_bloky_test.js.
import {kolik,uber} from '../boj/pravidla.js';
const {min,max,floor,abs,hypot,round}=Math;
export const ZEM=-.86,PATER=12,MAX_BLOKU=1400;
// nos = kolik bloků vodorovně unese bez podpory zespodu
export const MATERIALY=[{jm:'ram',nazev:'Rám',hp:50,nos:3},{jm:'drevo',nazev:'Dřevo',hp:240,nos:4,cena:{drevo:2}},{jm:'zdivo',nazev:'Zdivo',hp:600,nos:5,cena:{kamen:3}},{jm:'beton',nazev:'Beton',hp:1200,nos:7,cena:{cement:2,kamen:1}},{jm:'ocel',nazev:'Ocel',hp:2600,nos:10,cena:{ocel:2}}];
// vec = co se na položení spotřebuje; plny = tělo neprojde; nese = dá se na něm stavět výš
export const TVARY=[
  {jm:'kostka',nazev:'Kostka',vec:'ram',plny:1,nese:1},{jm:'pul',nazev:'Nízký blok',vec:'ram',plny:1,v:.5},{jm:'schody',nazev:'Schody',vec:'ram',nese:1},{jm:'strilna',nazev:'Střílna',vec:'ram',plny:1,nese:1,pruhled:1},
  {jm:'dvere',nazev:'Dveře',vec:'dvereb',vys:2,plny:1,nese:1,hp:.9,otvira:1,od:1},{jm:'poklop',nazev:'Poklop',vec:'poklop',plny:1,hp:.7,otvira:1,od:1},{jm:'zebrik',nazev:'Žebřík',vec:'zebrik',hp:.4,od:1,do:1},
  {jm:'hroty',nazev:'Hroty',vec:'hroty',hp:.7,od:1,do:1,zem:1},{jm:'drat',nazev:'Ostnatý drát',vec:'drat',hp:.5,od:1,do:1,zem:1},{jm:'eldrat',nazev:'Elektrický drát',vec:'eldrat',hp:.6,od:1,do:1,zem:1}];
export const T=Object.fromEntries(TVARY.map((t,i)=>[t.jm,i]));
export const TVARY_RAMU=[0,1,2,3];
export const klic=(x,y,z)=>x+','+y+','+z,rozklic=k=>k.split(',').map(Number);
export const maxHp=b=>round(MATERIALY[b[1]].hp*(TVARY[b[0]].hp||1));
export const novyBlok=(t,r=0)=>{const b=[t,TVARY[t].od||0,0,r&3,0];b[2]=maxHp(b);return b};
export function opravBloky(o){const n={};if(!o||typeof o!=='object')return n;let i=0;for(const [k,b] of Object.entries(o)){if(i>=MAX_BLOKU||!/^-?\d+,\d+,-?\d+$/.test(k)||!Array.isArray(b)||!TVARY[b[0]]||!MATERIALY[b[1]])continue;const q=[b[0],b[1],0,(b[3]|0)&3,b[4]?1:0],m=maxHp(q);q[2]=Number.isFinite(b[2])?max(1,min(m,b[2])):m;if(rozklic(k)[1]<PATER){n[k]=q;i++}}return n}

// blok zabírající buňku (dveře jsou přes dvě patra); vrací klíč, nebo null
export const vBunce=(B,x,y,z)=>{const k=klic(x,y,z);if(B[k])return k;const d=klic(x,y-1,z);return y>0&&B[d]&&TVARY[B[d][0]].vys===2?d:null};
const plna=b=>!!TVARY[b[0]].plny&&!b[4];
export const jePlny=(B,x,y,z)=>{const k=vBunce(B,x,y,z);return !!k&&plna(B[k])};
// jak vysoko je schod v místě lx, lz uvnitř buňky; otočení r = kam se stoupá: 0 −z, 1 −x, 2 +z, 3 +x
export const rampa=(r,lx,lz)=>max(0,min(1,[1-lz,1-lx,lz,lx][r]));

// ---------- opora ---------- hodnota = kolik dalších bloků může viset vodorovně; bez hodnoty blok spadne
export function opory(B){
  const S=new Map(),vedra=Array.from({length:12},()=>[]),nos=b=>MATERIALY[b[1]].nos,dej=(k,v)=>{if(v>0&&!(S.get(k)>=v)){S.set(k,v);vedra[v].push(k)}};
  for(const k in B){const y=rozklic(k)[1];if(!y)dej(k,nos(B[k]))}
  for(let v=11;v>0;v--){const l=vedra[v];for(let i=0;i<l.length;i++){const k=l[i];if(S.get(k)!==v)continue;const [x,y,z]=rozklic(k),b=B[k],D=TVARY[b[0]];
      if(D.nese){const h=klic(x,y+(D.vys||1),z),c=B[h];if(c){const w=nos(c);if(!(S.get(h)>=w)){S.set(h,w);if(w>v){vedra[w].push(h);v=w+1;break}l.length&&w===v?l.push(h):vedra[w].push(h)}}}
      else if(b[0]===T.zebrik){const h=klic(x,y+1,z),c=B[h];if(c&&c[0]===T.zebrik)dej(h,v)}
      if(D.zem||b[0]===T.zebrik)continue;for(const [e,f] of [[1,0],[-1,0],[0,1],[0,-1]])for(let j=0;j<(D.vys||1);j++){const h=klic(x+e,y+j,z+f),c=B[h];if(!c||TVARY[c[0]].zem)continue;dej(h,min(nos(c),v-1||(c[0]===T.zebrik?1:0)))}}}
  return S}
export function spadne(B){const S=opory(B);return Object.keys(B).filter(k=>!S.has(k))}

// ---------- stavba ----------
export const naBlok=(b,t)=>kolik(b,TVARY[t].vec)>0;
export function jdePolozit(B,x,y,z,t){const D=TVARY[t];if(y<0||y+(D.vys||1)>PATER||Object.keys(B).length>=MAX_BLOKU)return false;for(let j=0;j<(D.vys||1);j++)if(vBunce(B,x,y+j,z))return false;
  const k=klic(x,y,z);B[k]=novyBlok(t);const o=opory(B).has(k);delete B[k];return o}
export function poloz(s,x,y,z,t,r=0){const B=s.pz.bloky,D=TVARY[t];if(!naBlok(s.boj,t)||!jdePolozit(B,x,y,z,t))return null;uber(s.boj,D.vec);const k=klic(x,y,z);B[k]=novyBlok(t,r);return k}
// rána do bloku: {zniceno, spadlo:[klíče]}; co ztratí oporu, spadne s ním
export function poskod(B,k,dmg){const b=B[k];if(!b)return {zniceno:false,spadlo:[]};b[2]-=dmg;if(b[2]>0)return {zniceno:false,spadlo:[]};const o=[[k,b]];delete B[k];const sp=spadne(B);for(const q of sp){o.push([q,B[q]]);delete B[q]}return {zniceno:true,spadlo:sp,pryc:o}}
// kladivo: poškozený blok spraví, celý vylepší. Vrací {co:'oprava'|'lepsi'|'chybi'|'max', cena}
const plati=(b,c)=>Object.entries(c).every(([j,n])=>kolik(b,j)>=n);
export const cenaOpravy=b=>b[1]?{[Object.keys(MATERIALY[b[1]].cena)[0]]:1}:{drevo:1};
export function dalsi(b){const D=TVARY[b[0]];return b[1]<(D.do??4)?b[1]+1:null}
export function kladivem(s,k,sila=1){const b=s.pz.bloky[k];if(!b)return null;const m=maxHp(b);if(b[2]<m-.5){const c=cenaOpravy(b);if(!plati(s.boj,c))return {co:'chybi',cena:c};for(const [j,n] of Object.entries(c))uber(s.boj,j,n);b[2]=min(m,b[2]+max(60,m*.34)*sila);return {co:'oprava',cena:c}}
  const d=dalsi(b);if(d==null)return {co:'max'};const c=MATERIALY[d].cena;if(!plati(s.boj,c))return {co:'chybi',cena:c};for(const [j,n] of Object.entries(c))uber(s.boj,j,n);b[1]=d;b[2]=maxHp(b);return {co:'lepsi',cena:c}}
export function prepni(B,k){const b=B[k];if(!b||!TVARY[b[0]].otvira)return false;b[4]=b[4]?0:1;return true}

// ---------- srážky ----------
// kvádry bloku v místních souřadnicích [x0,x1,y0,y1,z0,z1]; schody řeší rampa
const PUL=[0,1,0,.5,0,1],CELY=[0,1,0,1,0,1],POKLOP=[0,1,.88,1,0,1],DVERE=[[0,1,0,2,.42,.58],[.42,.58,0,2,0,1]];
export const kvadr=b=>!plna(b)?null:b[0]===T.pul?PUL:b[0]===T.poklop?POKLOP:b[0]===T.dvere?DVERE[b[3]&1]:CELY;
// sloupce kolem bodu: f(kvádr ve světě) a rampy
function okolo(B,x,z,r,f,g){for(let i=floor(x-r);i<=floor(x+r);i++)for(let j=floor(z-r);j<=floor(z+r);j++)for(let y=0;y<PATER;y++){const b=B[klic(i,y,j)];if(!b)continue;if(b[0]===T.schody){g?.(ZEM+y+rampa(b[3],max(0,min(1,x-i)),max(0,min(1,z-j))),ZEM+y,b,i,j);continue}const k=kvadr(b);if(k&&x>i+k[0]-r&&x<i+k[1]+r&&z>j+k[4]-r&&z<j+k[5]+r)f(ZEM+y+k[2],ZEM+y+k[3],b,i,y,j)}}
// plochy v bodě pro tělo s nohama ve výšce y: [vršek | undefined = nedá se tam být]; co je celé nad hlavou, se vynechá
// kdo stojí na schodech, tomu nepřekáží další stupeň, na který ho schody samy donesou
export function plochy(B,x,z,y,telo=1.72,r=.23){const l=[],o=[];let s=null;okolo(B,x,z,r,(a,b)=>l.push([a,b]),(h,dno,b,i,j)=>{l.push([dno,h]);if(i===floor(x)&&j===floor(z)&&h>y-.3&&h<y+.3)s=h});for(const [a,b] of l){if(a>=y+telo-.02&&b>y+.24||s!==null&&b>s+.01&&b<=s+r+.03)continue;o.push(b>y+.24&&l.some(([c,d])=>d>b+.01&&c<b+telo-.05)?undefined:b)}return o}
// podlaha pod nohama nemrtvého
export function podlaha(B,x,z,y,zem=ZEM){let h=zem;for(const t of plochy(B,x,z,y,1.6,.05))if(t!==undefined&&t>h&&t<=y+.6)h=t;return h}
// vytlačí kruh z plných bloků ve výšce těla
export function vytlac(B,p,y,ro=.28,telo=1.5){let h=false;for(let it=0;it<2;it++)okolo(B,p.x,p.z,ro,(a,b,_,i,yy,j)=>{if(b<=y+.45||a>=y+telo)return;const k=kvadr(_),x0=i+k[0],x1=i+k[1],z0=j+k[4],z1=j+k[5],nx=max(x0,min(x1,p.x)),nz=max(z0,min(z1,p.z)),dx=p.x-nx,dz=p.z-nz,d=hypot(dx,dz);
    if(d>1e-5){if(d<ro){p.x=nx+dx/d*ro;p.z=nz+dz/d*ro;h=true}}else{const s=[[p.x-x0+ro,-1,0],[x1-p.x+ro,1,0],[p.z-z0+ro,0,-1],[z1-p.z+ro,0,1]].sort((u,v)=>u[0]-v[0])[0];p.x+=s[1]*s[0];p.z+=s[2]*s[0];h=true}});return h}

// ---------- paprsek ---------- první zasažený blok {k,d,n:[nx,ny,nz],x,y,z}; pohled = střílnami, žebříky a dráty je vidět
const POHLED=new Set([T.strilna,T.zebrik,T.hroty,T.drat,T.eldrat]);
export function paprsek(B,o,s,dal,{pohled=false}={}){
  let x=floor(o.x),y=floor(o.y-ZEM),z=floor(o.z),t=0,n=[0,0,0];const O=[o.x,o.y-ZEM,o.z],S=[s.x,s.y,s.z],K=S.map(v=>v>0?1:-1),de=S.map(v=>abs(v)<1e-9?1e9:abs(1/v)),tm=S.map((v,i)=>abs(v)<1e-9?1e9:((v>0?floor(O[i])+1:floor(O[i]))-O[i])/v);const P=[x,y,z];
  for(let g=0;g<200&&t<=dal;g++){const k=vBunce(B,...P);if(k){const b=B[k],[bx,by,bz]=rozklic(k);if(!(pohled&&POHLED.has(b[0]))){const q=b[0]===T.dvere?(b[4]?null:DVERE[b[3]&1]):b[0]===T.poklop?(b[4]?null:POKLOP):b[0]===T.pul?PUL:CELY;const w=q&&kvadrem(O,S,[bx+q[0],bx+q[1],by+q[2],by+q[3],bz+q[4],bz+q[5]]);if(w&&w.t<=dal)return {k,d:w.t,n:w.n,x:bx,y:by,z:bz};if(!q&&!pohled){const w=kvadrem(O,S,[bx,bx+1,by,by+(TVARY[b[0]].vys||1),bz,bz+1]);if(w&&w.t<=dal&&w.t>.35)return {k,d:w.t,n:w.n,x:bx,y:by,z:bz,otevreno:1}}}}
    const i=tm[0]<tm[1]?tm[0]<tm[2]?0:2:tm[1]<tm[2]?1:2;t=tm[i];tm[i]+=de[i];P[i]+=K[i];if(P[1]<0||P[1]>PATER+4&&S[1]>0)break}
  return null}
function kvadrem(O,S,q){let a=0,b=1e9,n=[0,0,0];for(let i=0;i<3;i++){const lo=q[i*2],hi=q[i*2+1];if(abs(S[i])<1e-9){if(O[i]<lo||O[i]>hi)return null;continue}let u=(lo-O[i])/S[i],v=(hi-O[i])/S[i],z=-1;if(u>v){[u,v]=[v,u];z=1}if(u>a){a=u;n=[0,0,0];n[i]=z}b=min(b,v);if(a>b)return null}return {t:a,n}}
// kam položit: na bok zasaženého bloku, nebo na zem {x,y,z}
export function kam(B,o,s,dal=4.2,t=0){const r=paprsek(B,o,s,dal);if(r){if(TVARY[B[r.k][0]].zem)return null;const vy=r.n[1]>0?(TVARY[B[r.k][0]].vys||1):r.n[1]<0?(TVARY[t].vys||1):1,yy=r.n[1]?r.y+r.n[1]*vy:min(r.y+(TVARY[B[r.k][0]].vys||1)-1,max(r.y,floor(o.y+s.y*r.d-ZEM)));return {x:r.x+r.n[0],y:yy,z:r.z+r.n[2],na:r.k}}
  if(s.y>=-.02)return null;const d=(ZEM-o.y)/s.y;if(d>dal+1)return null;return {x:floor(o.x+s.x*d),y:0,z:floor(o.z+s.z*d),na:null}}

// ---------- cesta nemrtvých ---------- vlna od hráče: projít, vylézt o blok výš, seskočit, nebo probourat; vybírá se to nejlevnější
// cil = {x,z,k} buňka a patro, pevne(x,z) = na zemi tu něco stojí, raz = kolik poškození za čas jednoho kroku
export function pole(B,cil,{R=18,pevne=()=>false,raz=14,K=8,mez=260}={}){
  const W=2*R+1,x0=cil.x-R,z0=cil.z-R,N=W*W*K,D=new Float64Array(N).fill(1e9),dal=new Int32Array(N).fill(-1),hp=new Float32Array(W*W*(K+2)),dno=new Uint8Array(W*W*(K+2)),id=(x,z,k)=>((z-z0)*W+x-x0)*K+k,bu=(x,z,k)=>((z-z0)*W+x-x0)*(K+2)+k;
  // dno: 1 = v buňce se dá stát na bloku pod ní, 2 = schody, 3 = nízký blok
  for(const k in B){const [x,y,z]=rozklic(k),b=B[k],V=TVARY[b[0]];if(x<x0||z<z0||x>=x0+W||z>=z0+W)continue;for(let j=0;j<(V.vys||1);j++)if(y+j<K+2){if(plna(b)&&b[0]!==T.pul)hp[bu(x,z,y+j)]=max(1,b[2])}if(b[0]===T.schody&&y<K)dno[bu(x,z,y)]=2;else if(b[0]===T.pul&&y<K)dno[bu(x,z,y)]=3;else if(V.zem){if(y<K)dno[bu(x,z,y)]=dno[bu(x,z,y)]||4}if((plna(b)&&V.nese||b[0]===T.poklop&&plna(b)||b[0]===T.schody)&&y+(V.vys||1)<K){const q=bu(x,z,y+(V.vys||1));if(!dno[q]||dno[q]===4)dno[q]=1}}
  const stoj=(x,z,k)=>k===0?!pevne(x,z):!!dno[bu(x,z,k)]&&dno[bu(x,z,k)]<4,tvrd=(x,z,k)=>hp[bu(x,z,k)]+hp[bu(x,z,k+1)],h=[],vloz=(d,i)=>{let c=h.length;h.push([d,i]);while(c){const p=(c-1)>>1;if(h[p][0]<=d)break;h[c]=h[p];c=p}h[c]=[d,i]},vyjmi=()=>{const r=h[0],e=h.pop();if(h.length){let c=0;for(;;){let a=2*c+1;if(a>=h.length)break;if(a+1<h.length&&h[a+1][0]<h[a][0])a++;if(h[a][0]>=e[0])break;h[c]=h[a];c=a}h[c]=e}return r};
  const zk=(d,i,z)=>{if(d<D[i]-1e-6&&d<mez){D[i]=d;dal[i]=z;vloz(d,i)}};
  const ck=max(0,min(K-1,cil.k));zk(0,id(cil.x,cil.z,ck),-1);{let c=0;for(let j=ck-1;j>=0;j--){c+=hp[bu(cil.x,cil.z,j)];if(stoj(cil.x,cil.z,j))zk(4+3*(ck-j)+.5*c/raz,id(cil.x,cil.z,j),-1)}}   // pod hráčem: strhnout, co ho drží
  while(h.length){const [d,i]=vyjmi();if(d>D[i]+1e-6)continue;const k=i%K,q=(i-k)/K,x=x0+q%W,z=z0+floor(q/W),vst=1+tvrd(x,z,k)/raz+(k===0&&dno[bu(x,z,0)]===4?1.5:0);
    for(const [e,f] of [[1,0],[-1,0],[0,1],[0,-1]]){const u=x+e,v=z+f;if(u<x0||v<z0||u>=x0+W||v>=z0+W)continue;
      if(stoj(u,v,k))zk(d+vst,id(u,v,k),i);
      if(k>0&&stoj(u,v,k-1)){const s=dno[bu(u,v,k-1)];zk(d+vst+(s===2?.1:s===3?.3:1.4)+hp[bu(u,v,k+1)]/raz,id(u,v,k-1),i)}
      let c=0;for(let j=k+1;j<K;j++){c+=hp[bu(x,z,j+1)];if(c)break;if(stoj(u,v,j))zk(d+vst+.25*(j-k),id(u,v,j),i)}}}
  // nemrtvý stojí pod hráčem a výš to nejde: strop nad sebou, sousední blok, jinak nejbližší blok v dosahu rukou
  const pamet=new Map(),podpera=(i,x,k,z)=>{if(pamet.has(i))return pamet.get(i);const je=(a,y,b)=>{const q=vBunce(B,a,y,b);return q&&plna(B[q])?q:null};let r=null;for(const y of [k+2,k+3,k+1,k])if(r=je(x,y,z))break;
    if(!r){let m=1e9;for(let e=-7;e<=7;e++)for(let f=-7;f<=7;f++){const d=e*e+f*f;if(d>=m)continue;const q=je(x+e,k+1,z+f)||je(x+e,k,z+f);if(q){m=d;r=q}}}pamet.set(i,r);return r};
  return {x0,z0,W,K,cil,D,uzel(x,z,y){const i=floor(x),j=floor(z);if(i<x0||j<z0||i>=x0+W||j>=z0+W)return -1;let k=max(0,min(K-1,floor(y-ZEM+.3)));for(;k>0&&D[id(i,j,k)]>=1e9;k--);return id(i,j,k)},
    // další krok z uzlu: {x,z,k,boura:klíč|null,tady} nebo null, když odsud cesta nevede
    krok(i){if(i<0||D[i]>=1e9)return null;const roz=i=>{const k=i%K,q=(i-k)/K;return [x0+q%W,k,z0+floor(q/W)]},n=dal[i],[ax,ak,az]=roz(i);
      if(n<0)return {x:ax,z:az,k:ak,boura:ak<ck?podpera(i,ax,ak,az):null,tady:1};if(dal[n]<0&&n%K===ak&&ak<ck){const b=podpera(i,ax,ak,az);if(b)return {x:ax,z:az,k:ak,boura:b,tady:1}}
      const [x,k,z]=roz(n);let nej=null;for(const y of k>ak?[k,k+1,ak+2]:[k,k+1]){const b=vBunce(B,y===ak+2&&k>ak?ax:x,y,y===ak+2&&k>ak?az:z);if(b&&plna(B[b])&&B[b][0]!==T.pul&&(!nej||B[b][2]<B[nej][2]))nej=b}return {x,z,k,boura:nej}}}}

// ---------- pasti ---------- co udělá buňka, ve které někdo stojí
export const HROTY={chodec:26,bezec:22,krikloun:20,obr:34},OBNOVA=.8;
export const ucinekPasti=(B,x,z,y)=>{const k=klic(floor(x),max(0,floor(y-ZEM+.3)),floor(z)),b=B[k];return b&&TVARY[b[0]].zem?{k,b,co:TVARY[b[0]].jm}:null};
export const DMG_BLOKU={chodec:11,bezec:9,krikloun:5,obr:42};
export const razBloku=(typ,den,krvava)=>DMG_BLOKU[typ]*(1+.05*min(20,den))*(krvava?1.25:1);
