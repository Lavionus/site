// Pripjať, 4. kapitola – obchodník a jeho úkoly: ceny, nabídka na dny, odměny. Bez DOM a bez 3D, testuje _test/pripjat_hospodarstvi_test.js.
// Stav je s.pz.obchod: {nakup:{den,veci:{věc:kusů}}, ukol:{…}|null, hotovo, potkal}. Platí se rubly (věc 'rubly').
import {VECI,kolik,uber,pridej,semeno,nahodne} from '../boj/pravidla.js';
const {min,max,round,ceil,floor,hypot}=Math;
export const OBCHOD={bi:432,n:0,misto:[262,338],od:6,do:21.5,jmeno:'Hryhorij'};
export const CENY={
  konzerva:14,voda:12,suchary:9,kompot:13,cokolada:9,caj:6,obvaz:12,lekarnicka:46,antibiotika:38,prasky:14,jod:12,cistici:10,lih:12,naboje:3,patrony:7,sipy:3,baterie:8,prach:5,
  prkna:4,hrebiky:1,latka:3,drevo:1,kamen:1,srot:2,soucastky:7,provaz:6,cement:4,ocel:11,ram:1,drat:7,hroty:4,plechovka:1,lahev:2,
  sada:22,svetlice:14,filtr:20,budik:16,tlumic:34,molotov:18,past:8,alarm:8,dalekohled:60,spacak:44,prirucka:120,plan:40,maska:90,bunda:52,vesta:150,tenisky:34,krosna:110,truhla:30,varic:18,lampa:16,sud:24,ponk:40,vyhen:55,ohniste:10,dvereb:18,poklop:12,zebrik:4,
  nuz:18,sekera:50,sekerka:8,krumpac:48,lopata:32,kladivo:26,palka:24,pacidlo:44,kopi:14,pistole:140,brokovnice:230,kuse:90};
export const cenaKoupit=(s,j)=>max(1,ceil(CENY[j]*(s.boj.um.includes('smlouvac')?.85:1)*(s.obt==='klid'?.85:1)));
export const cenaProdat=(s,j)=>floor(CENY[j]*(s.boj.um.includes('smlouvac')?.5:.4));     // co stojí rubl nebo dva, se prodává po víc kusech
export const PO=j=>CENY[j]<=2?10:CENY[j]<=4?5:1;                             // kolik kusů naráz
export const cena=(s,j,smer)=>smer==='koupit'?cenaKoupit(s,j)*PO(j):max(1,floor(CENY[j]*PO(j)*(s.boj.um.includes('smlouvac')?.5:.4)));
export const otevreno=h=>h>=OBCHOD.od&&h<OBCHOD.do;

// nabídka se mění každé tři dny: vždy základ a k tomu pár vzácnějších kusů
const ZAKLAD=[['voda',4],['konzerva',4],['obvaz',4],['antibiotika',2],['hrebiky',40],['prkna',15],['naboje',30],['cement',20]],DALSI=[['sekera',1],['krumpac',1],['lopata',1],['kladivo',1],['palka',1],['pacidlo',1],['pistole',1],['brokovnice',1],['kuse',1],['sipy',20],['patrony',15],['lekarnicka',2],['maska',1],['filtr',3],['vesta',1],['bunda',1],['krosna',1],['dalekohled',1],['spacak',1],['prirucka',1],['svetlice',4],['sada',3],['ocel',14],['drat',6],['soucastky',10],['prach',12],['lih',4],['tlumic',1],['plan',1],['kompot',4],['cokolada',5],['provaz',4]];
export const kolo=den=>floor((den-1)/3);
export function nabidkaObchodu(s){const o=s.pz.obchod,k=kolo(s.pz.den);if(o.nakup.den===k)return o.nakup.veci;const R=nahodne(semeno(s.boj.seme,'obchod',k));for(let i=0;i<4;i++)R();const v={};for(const [j,n] of ZAKLAD)v[j]=n;const l=DALSI.map(q=>[...q]);for(let i=0;i<11;i++){const [j,n]=l.splice(R()*l.length|0,1)[0];v[j]=n}o.nakup={den:k,veci:v};return v}
export function kup(s,j){const v=nabidkaObchodu(s),n=min(PO(j),v[j]||0),b=s.boj;if(!n)return 'neni';const c=max(1,ceil(cenaKoupit(s,j)*n));if(kolik(b,'rubly')<c)return 'penize';const zbran=VECI[j].druh==='zbran';if(zbran&&b.zbrane.includes(j))return 'mas';const k=pridej(b,j,n);if(k<n){if(k)uber(b,j,k);return 'vaha'}uber(b,'rubly',c);v[j]-=n;if(!v[j])delete v[j];return 'ok'}
export function prodej(s,j){const b=s.boj,n=PO(j);if(!CENY[j]||!v(b,j,n))return false;if(VECI[j].druh==='zbran'){b.zbrane=b.zbrane.filter(z=>z!==j);delete b.stavZ[j];if(b.ruka===j)b.ruka=b.zbrane[0]||null}else uber(b,j,n);pridej(b,'rubly',cena(s,j,'prodat'),true);const N=nabidkaObchodu(s);if(VECI[j].druh!=='material')N[j]=min(99,(N[j]||0)+n);return true}
const v=(b,j,n)=>VECI[j].druh==='zbran'?b.zbrane.includes(j):kolik(b,j)>=n;
export const jdeProdat=(s,j)=>!!CENY[j]&&v(s.boj,j,PO(j));

// ---------- úkoly ----------
export const UKOL_TYPY={
  vycisti:{nazev:'Vyčistit dům',ikona:'🧟',popis:'Vejdi do označeného domu a zbav ho nemrtvých.'},
  zasilka:{nazev:'Přinést zásilku',ikona:'🎁',popis:'V označeném domě zůstal balík. Najdi ho a přines.'},
  vykopat:{nazev:'Vykopat bednu',ikona:'⛏️',popis:'Bedna je zakopaná na označeném místě. Kopání je slyšet daleko.'},
  dodat:{nazev:'Dodat materiál',ikona:'📦',popis:'Přines, co potřebuju. Kde to vezmeš, je na tobě.'}};
const DODAT=[['drevo',40],['kamen',40],['srot',30],['latka',12],['cement',20],['ocel',10],['konzerva',6],['voda',8],['soucastky',8],['obvaz',6]];
export const stupenUkolu=s=>1+min(4,floor(s.pz.obchod.hotovo/3));
// domy = [{bi,x,z}] vhodné cíle, venku() → [x,z] volné místo; nabídka je stálá, dokud se nějaký úkol nesplní nebo nezačne další kolo
export function nabidkaUkolu(s,domy,venku){const o=s.pz.obchod,kl=kolo(s.pz.den)+'.'+o.hotovo;if(o.nabidka?.kl===kl&&o.nabidka.l.length)return o.nabidka.l;const R=nahodne(semeno(s.boj.seme,'ukoly',kl));for(let i=0;i<4;i++)R();const st=stupenUkolu(s),l=[],vol=[...domy],dum=()=>vol.splice(R()*vol.length|0,1)[0],typy=['vycisti','zasilka','vykopat','dodat'];typy.splice(R()*4|0,1);
  for(const typ of typy){const u={typ,st,rub:0,xp:0,n:0,m:0,stav:'jde'};if(typ==='vycisti'){const d=dum();if(!d)continue;Object.assign(u,{bi:d.bi,x:d.x,z:d.z,m:2+st});u.rub=30+22*st;u.xp=70+45*st}
    else if(typ==='zasilka'){const d=dum();if(!d)continue;Object.assign(u,{bi:d.bi,x:d.x,z:d.z,m:1});u.rub=24+16*st;u.xp=55+35*st}
    else if(typ==='vykopat'){const m=venku(R);if(!m)continue;Object.assign(u,{x:m[0],z:m[1],m:1});u.rub=28+18*st;u.xp=60+38*st}
    else{const [j,n]=DODAT[R()*DODAT.length|0];u.vec=j;u.m=round(n*(.8+.2*st));u.rub=round(CENY[j]*u.m*.75+14*st);u.xp=40+25*st}
    const V=[['lekarnicka',1],['naboje',14],['patrony',8],['ocel',6],['antibiotika',1],['sada',1],['soucastky',5],['sipy',12],['prach',10]];u.vecO=V[R()*V.length|0];l.push(u)}
  o.nabidka={kl,l};return l}
export function prijmi(s,u){const o=s.pz.obchod;if(o.ukol)return false;o.ukol={...u,stav:'jde',n:0,od:s.pz.den};return true}
export const zahod=s=>{s.pz.obchod.ukol=null};
// postup úkolu mimo dodávku; true = právě splněno
export function postup(s,typ,n=1){const u=s.pz.obchod.ukol;if(!u||u.typ!==typ||u.stav!=='jde')return false;u.n=min(u.m,u.n+n);if(u.n<u.m)return false;u.stav='hotovo';return true}
export const jdeOdevzdat=s=>{const u=s.pz.obchod.ukol;return !!u&&(u.typ==='dodat'?kolik(s.boj,u.vec)>=u.m:u.stav==='hotovo')};
export function odevzdej(s){const o=s.pz.obchod,u=o.ukol;if(!jdeOdevzdat(s))return null;if(u.typ==='dodat')uber(s.boj,u.vec,u.m);const [j,n]=u.vecO||['naboje',10];pridej(s.boj,'rubly',u.rub,true);pridej(s.boj,j,n,true);o.ukol=null;o.nabidka=null;o.hotovo++;return {rub:u.rub,xp:u.xp,vec:[j,n]}}

export const novyObchod=()=>({obchod:{nakup:{den:-1,veci:{}},ukol:null,hotovo:0,potkal:false,nabidka:null}});
const cis=(v,d,a,b)=>Number.isFinite(v)?max(a,min(b,v)):d;
const ukolOk=u=>u&&typeof u==='object'&&UKOL_TYPY[u.typ]&&(u.typ==='dodat'?VECI[u.vec]:Number.isFinite(u.x)&&Number.isFinite(u.z))?{typ:u.typ,st:cis(u.st,1,1,5)|0,rub:cis(u.rub,20,0,999)|0,xp:cis(u.xp,50,0,999)|0,n:cis(u.n,0,0,999)|0,m:cis(u.m,1,1,999)|0,stav:u.stav==='hotovo'?'hotovo':'jde',od:cis(u.od,1,1,9999)|0,...(u.typ==='dodat'?{vec:u.vec}:{x:u.x,z:u.z}),...(Number.isInteger(u.bi)?{bi:u.bi}:{}),...(u.p&&['x','y','z','n'].every(k=>Number.isFinite(u.p[k]))?{p:{x:u.p.x,y:u.p.y,z:u.p.z,n:u.p.n|0}}:{}),vecO:Array.isArray(u.vecO)&&VECI[u.vecO[0]]&&u.vecO[1]>0?[u.vecO[0],cis(u.vecO[1],1,1,99)|0]:['naboje',10]}:null;
export function opravObchod(p,o){const n=novyObchod().obchod,q=o.obchod;if(q&&typeof q==='object'){n.hotovo=cis(q.hotovo,0,0,9999)|0;n.potkal=!!q.potkal;n.ukol=ukolOk(q.ukol);if(q.nakup&&Number.isInteger(q.nakup.den)&&q.nakup.veci&&typeof q.nakup.veci==='object'){n.nakup.den=q.nakup.den;for(const [k,v] of Object.entries(q.nakup.veci))if(CENY[k]&&v>0)n.nakup.veci[k]=cis(v,1,1,200)|0}if(q.nabidka&&typeof q.nabidka.kl==='string'&&Array.isArray(q.nabidka.l)){const l=q.nabidka.l.map(ukolOk).filter(Boolean);if(l.length)n.nabidka={kl:q.nabidka.kl,l}}}p.obchod=n;return p}
// vzdálenost k cíli úkolu
export const kUkolu=(u,p)=>u?.x==null?null:hypot(u.x-p.x,u.z-p.z);
