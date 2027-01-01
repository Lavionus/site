// Pripjať, 4. kapitola – zahrádka a lov: plodiny na záhonech, oka na zajíce, sběr v lese a co je z ulovené zvěře. Bez DOM a bez 3D.
// Záhony a oka jsou obyčejné stavby v s.pz.vec (hra/tabor.js), sběr si pamatuje s.pz.tez pod klíčem s_x_z. Testuje _test/pripjat_zahrada_test.js.
import {kolik,uber,pridej,semeno} from '../boj/pravidla.js';
const {min,max,round,floor}=Math;
const cis=(v,d,a,b)=>Number.isFinite(v)?max(a,min(b,v)):d,um=(s,j)=>s.boj.um.includes(j);

// ---------- záhony ---------- doba = herních hodin s vláhou; osivo = co se zasadí; da = kolik se sklidí; zpet = kolik osiva z toho zbude
export const PLODINY={
  brambory:{nazev:'Brambory',osivo:'brambory',sadit:'Zasadit brambory',doba:38,da:4,zpet:0},
  mrkev:{nazev:'Mrkev',osivo:'semmrkev',sadit:'Zasít mrkev',doba:28,da:4,zpet:1},
  hermanek:{nazev:'Heřmánek',osivo:'semher',sadit:'Zasít heřmánek',doba:20,da:4,zpet:1}};
export const VYSCHNE=22;                                        // za kolik hodin bez deště vyschne zalitý záhon
export const SUCHO=.12;                                         // jak rychle roste bez vláhy
export const novyZahon=()=>({co:null,rust:0,vlaha:.5});
export const opravZahon=q=>PLODINY[q.co]?{co:q.co,rust:cis(q.rust,0,0,1),vlaha:cis(q.vlaha,0,0,1)}:{...novyZahon(),vlaha:cis(q.vlaha,0,0,1)};
export const zraly=q=>!!q.co&&q.rust>=1;
export const stupenRustu=q=>!q.co?0:q.rust>=1?4:1+floor(q.rust*3);      // 0 prázdný, 1–3 roste, 4 zralý
export function zasad(s,q,co){const P=PLODINY[co];if(!P||q.co||!uber(s.boj,P.osivo))return false;q.co=co;q.rust=0;return true}
// zalít jde vodou z řeky i čistou; láhev zůstane
export const cimZalit=s=>kolik(s.boj,'kalna')?'kalna':kolik(s.boj,'voda')?'voda':null;
export function zalij(s,q){const j=cimZalit(s);if(!j||q.vlaha>.85)return false;uber(s.boj,j);pridej(s.boj,'lahev',1,true);q.vlaha=1;return true}
// sklidí, co unese: {nalez,zbylo} nebo null; zbytek patří na zem
export function sklid(s,q){if(!zraly(q))return null;const P=PLODINY[q.co],n=round(P.da*(um(s,'zahradnik')?1.5:1)),nalez=[],zbylo=[];for(const [j,m] of [[q.co,n],...(P.zpet?[[P.osivo,P.zpet]]:[])]){const k=pridej(s.boj,j,m);if(k)nalez.push([j,k]);if(k<m)zbylo.push([j,m-k])}q.co=null;q.rust=0;return {nalez,zbylo}}

// ---------- oka ---------- les = jak moc je kolem porostlo (0–1); zajíc se chytí spíš v noci
export const noveOko=(les=.5)=>({chyceno:false,les:cis(les,.5,0,1)});
export const opravOko=q=>({chyceno:!!q.chyceno,les:cis(q.les,.5,0,1)});
export const sanceOka=(s,q)=>(s.hodina<6||s.hodina>=19?.085:.032)*(.35+.65*q.les)*(um(s,'lovec')?1.4:1);
// vybere úlovek; oko občas praskne. Vrací {nalez,zbylo,prasklo}
export function vyberOko(s,q,R=Math.random){if(!q.chyceno)return null;q.chyceno=false;return {...stahni(s,'zajic'),prasklo:R()<.25}}

// ---------- plynutí času ---------- dh = herní hodiny, dest = déšť 0–1; volá tikTabor
export function tikZahrady(s,dh,dest,ud,R=Math.random){const rych=um(s,'zahradnik')?1.33:1;
  for(const q of s.pz.vec){if(q.typ==='zahon'){if(q.co&&q.rust<1){const mokro=min(dh,dest>0?dh:q.vlaha*VYSCHNE);q.rust=min(1,q.rust+(mokro+(dh-mokro)*SUCHO)*rych/PLODINY[q.co].doba);if(q.rust>=1)ud.push('zraje:'+q.co)}q.vlaha=max(0,min(1,q.vlaha+(dest>0?dh*dest*1.2:-dh/VYSCHNE)))}
    else if(q.typ==='oko'&&!q.chyceno&&R()<1-(1-sanceOka(s,q))**dh)q.chyceno=true}}

// ---------- sběr ---------- co roste u kmene na [x,z]; les 0–1. Místa jsou daná semínkem, po doplnění města jsou jinde
export const klicSberu=(x,z)=>`s_${round(x*10)}_${round(z*10)}`;
export function sber(s,x,z,les){const id=klicSberu(x,z);if(s.pz.tez[id]===0)return null;const a=semeno(s.boj.seme,'sber',id,s.boj.kolo||0),r=(a%9973)/9973,n=1+(a>>8)%3,[h,j,k]=les>.35?[.105,0,.03]:[.02,.06,.045];
  const co=r<h?'houby':r<h+j?'jablko':r<h+j+k?'hermanek':null;if(!co)return null;const u=(a>>11)%628/100,d=.55+((a>>4)%40)/100;return {id,co,n,x:x+Math.sin(u)*d,z:z+Math.cos(u)*d,u}}
export function utrhni(s,o){if(s.pz.tez[o.id]===0)return 0;const n=pridej(s.boj,o.co,o.n);if(n)s.pz.tez[o.id]=0;return n}

// ---------- zvěř ---------- vidi = na kolik metrů si všimne stojícího člověka; sluch násobí dosah hluku
export const ZVER={
  srna:{nazev:'Srna',hp:72,rychlost:9.4,chuze:.9,vidi:30,sluch:1.15,maso:5,kuze:3,xp:34,stado:3,polomer:.32,telo:[[-.22,.60,.16],[.02,.61,.16],[.22,.63,.16],[.34,.82,.12]],hlava:[.52,1.0,.11]},
  divocak:{nazev:'Divočák',hp:155,rychlost:7.0,chuze:.8,vidi:17,sluch:.9,maso:8,kuze:4,xp:60,stado:2,polomer:.42,dmg:18,telo:[[-.30,.52,.23],[.02,.55,.26],[.30,.55,.24]],hlava:[.68,.46,.14]},
  zajic:{nazev:'Zajíc',hp:14,rychlost:8.8,chuze:1.1,vidi:16,sluch:1.1,maso:2,kuze:1,xp:12,stado:1,polomer:.16,telo:[[-.09,.16,.10],[.06,.15,.09]],hlava:[.17,.25,.07]}};
// kdo se v místě objeví: v lese spíš vysoká a divočáci, mezi domy zajíci
export function druhZvere(les,R=Math.random){const r=R();return les>.35?r<.52?'srna':r<.80?'divocak':'zajic':r<.24?'srna':r<.32?'divocak':'zajic'}
// čím se stahuje: nůž vezme všechno, sekera část, holé ruce polovinu
export const cimStahnout=b=>b.zbrane.includes('nuz')?1:b.zbrane.some(j=>j==='sekera'||j==='sekerka')?.75:.5;
export function stahni(s,druh){const Z=ZVER[druh],k=cimStahnout(s.boj)*(um(s,'lovec')?1.5:1),nalez=[],zbylo=[];for(const j of ['maso','kuze']){const n=max(1,round(Z[j]*k)),v=pridej(s.boj,j,n);if(v)nalez.push([j,v]);if(v<n)zbylo.push([j,n-v])}return {nalez,zbylo}}
// na kolik metrů si zvíře hráče všimne
export const vsimne=(Z,{telo=0,rychlost=0,noc=false}={})=>Z.vidi*[1,.52,.28][telo]*(rychlost<.25?.7:rychlost>3.4?1.45:1)*(noc?.75:1);
