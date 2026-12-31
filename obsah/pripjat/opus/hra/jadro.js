// Poslední zvonění – pravidla hry bez DOM a bez 3D, aby šla testovat v node (_test/pripjat_hra_test.js).
import {UKOLY,VZPOMINKY,PISNICKA,KOD,VECI,UKOLY2,VZPOMINKY2,SNIMKY,KOD2,VECI2,FOTO,UKOLY3,VECI3,UKOLY4,VECI4} from './pribeh.js';
import {novyBoj,oprav} from '../boj/pravidla.js';
import {novePreziti,opravPreziti,tikPreziti,START} from './preziti.js';
import {filtruj} from './batoh.js';

export const VERZE=1;
export const NAST={
  start:15.6, konec:21,          // herní hodiny; hra časem netlačí, jen se stmívá
  zrychleni:10/3600,             // 1 s hry = 10 s herního času
  vydrz:420,                     // s svícení na jednu baterii
  prah:.6, davkaKoef:.18,        // nad prahem [µSv/h] přibývá % denního limitu za sekundu
  zaraznaDavka:55,               // na tolik se srovná dávka po návratu z omdlení
  start2:10, konec2:17.6,        // 2. kapitola: město za světla
  start3:13, konec3:19.2,        // 3. kapitola: končí za soumraku
};
export const OBTIZNOSTI=['klid','vyprava'];   // klid = bez dávky a bez vybíjení

// Obsah podle kapitoly: 1 = škola, 2 = město, 3 = výprava domy, 4 = Přežití (hra/preziti.js)
const KAP=k=>[1,2,3,4].includes(k)?k:1;
export const ukoly=s=>s.kap===4?UKOLY4:s.kap===3?UKOLY3:s.kap===2?UKOLY2:UKOLY;
export const vzpominky=s=>s.kap>=3?{}:s.kap===2?VZPOMINKY2:VZPOMINKY;
export const veci=s=>s.kap===4?VECI4:s.kap===3?VECI3:s.kap===2?VECI2:VECI;

const vybava4=()=>({...novyBoj(1+Math.floor(Math.random()*2147483000)),preziti:true,batoh:true,zbrane:['nuz','sekerka'],ruka:'nuz',veci:{obvaz:1,voda:1,konzerva:1,latka:1}});
export const novaHra=(obt='vyprava',kap=1)=>({v:VERZE,kap:KAP(kap),...(kap===3?{boj:novyBoj(1+Math.floor(Math.random()*2147483000))}:kap===4?{boj:vybava4(),pz:novePreziti()}:{}),obt:OBTIZNOSTI.includes(obt)?obt:'vyprava',fakta:{},vzpominky:[],sebrane:[],foto:[],mista:[],nahradni:kap===4?2:kap===3?1:kap===2?2:0,baterie:100,davka:0,hodina:kap===4?START:kap===3?NAST.start3:kap===2?NAST.start2:NAST.start,cas:0,zazvoneno:0,tony:[],rady:{},mapa:{},navraty:0,kde:null});

export function nacti(text){                  // uložená hra; cokoli poškozeného se zahodí
  try{const s=typeof text==='string'?JSON.parse(text):text;if(!s||s.v!==VERZE||typeof s.fakta!=='object')return null;
    const n={...novaHra(s.obt,s.kap),...s};n.kap=KAP(s.kap);if(n.kap>=3)n.boj=oprav(s.boj);else delete n.boj;if(n.kap===4){n.pz=opravPreziti(s.pz);n.boj.preziti=n.boj.batoh=true}else delete n.pz;for(const k of ['baterie','davka','hodina','cas','nahradni','zazvoneno','navraty'])if(!Number.isFinite(n[k]))return null;
    if(!Array.isArray(n.vzpominky)||!Array.isArray(n.sebrane))return null;n.vzpominky=n.vzpominky.filter(k=>k in vzpominky(n));n.foto=(Array.isArray(n.foto)?n.foto:[]).filter((q,i,l)=>q&&q.id in SNIMKY&&Number.isFinite(q.h)&&l.findIndex(w=>w?.id===q.id)===i);n.mista=(Array.isArray(n.mista)?n.mista:[]).filter(q=>typeof q==='string');if(!n.rady||typeof n.rady!=='object')n.rady={};if(!n.mapa||typeof n.mapa!=='object')n.mapa={};n.tony=[];return n}catch{return null}}

export const ukol=s=>ukoly(s).find(u=>!s.fakta[u.fakt])||null;
export const postup=s=>ukoly(s).filter(u=>s.fakta[u.fakt]).length;
export const ma=(s,v)=>!!s.fakta[v];
// Co je v kapse: věc zmizí, jakmile splnila účel
export function kapsa(s){if(s.kap===4)return ['vzkaz4','navod4'];if(s.kap===3)return s.fakta.batoh?['vzkaz3','navod']:['vzkaz3'];if(s.kap===2)return s.fakta.snimky?['dopis2','radek']:['dopis2'];const f=s.fakta,k=['dopis'];if(f.sesit)k.push('sesit');if(f.klic&&!f.mriz)k.push('klic');if(f.kolo&&!f.ventil)k.push('kolo');if(f.klicek&&!f.srdce)k.push('klicek');if(f.srdce){k.push('vzkaz');if(!f.nasazeno)k.push('srdce')}return k.filter(v=>v in VECI)}

export function ton(s,n){s.tony.push(n);if(s.tony.length>PISNICKA.length)s.tony.shift();if(s.fakta.klic)return false;
  if(s.tony.length===PISNICKA.length&&s.tony.every((t,i)=>t===PISNICKA[i])){s.fakta.klic=true;return true}return false}
export const kod=(s,c)=>{if(c.length===KOD.length&&c.every((x,i)=>x===KOD[i])){s.fakta.kolo=true;return true}return false};

// ---------- 2. kapitola: focení ----------
export const jeFoto=(s,id)=>s.foto.some(q=>q.id===id);
export const dalsiFoto=(s,od)=>{const l=Object.keys(SNIMKY),i=l.indexOf(od);for(let k=1;k<=l.length;k++){const j=l[(i+k+l.length)%l.length];if(!jeFoto(s,j))return j}return null};
export function vyfot(s,id){if(!(id in SNIMKY)||jeFoto(s,id))return false;s.foto.push({id,h:Math.round(s.hodina*100)/100});if(s.foto.length===Object.keys(SNIMKY).length)s.fakta.snimky=true;return true}
export const kod2=(s,c)=>{if(s.fakta.snimky&&c.length===KOD2.length&&c.every((x,i)=>x===KOD2[i])){s.fakta.vchod=true;return true}return false};
export function objev(s,k){if(!k||s.mista.includes(k))return false;s.mista.push(k);return true}
const uhl=a=>Math.atan2(Math.sin(a),Math.cos(a));
// Porovnání pohledu se snímkem: stav + kam se pohnout z pohledu fotografa
export function shoda(id,{x,z,u,s}){
  const [X,Z,U,S]=SNIMKY[id].k,dx=X-x,dz=Z-z,d=Math.hypot(dx,dz),du=uhl(U-u),ds=S-s,vp=-dx*Math.sin(U)-dz*Math.cos(U),st=dx*Math.cos(U)-dz*Math.sin(U);
  const mira=Math.max(0,1-d/14)*.6+(d<14?Math.max(0,1-Math.abs(du)/1.2)*.25+Math.max(0,1-Math.abs(ds)/.6)*.15:0);let stav;
  if(d>170)stav='daleko';else if(d>60)stav='poblizku';else if(d>14)stav='blizko';else if(Math.abs(du)>.7)stav='smer';
  else if(d>FOTO.vzdalenost)stav=Math.abs(vp)>Math.abs(st)?(vp>0?'dopredu':'dozadu'):st>0?'doprava':'doleva';
  else if(Math.abs(du)>FOTO.uhel)stav=du>0?'natocVlevo':'natocVpravo';else if(Math.abs(ds)>FOTO.sklon)stav=ds>0?'vys':'niz';else stav='ted';
  return {stav,mira:stav==='ted'?1:Math.min(.97,mira),d}}
export function radaFoto(s,id){const k='f_'+id,n=Math.min(3,(s.rady[k]||0)+1);s.rady[k]=n;return SNIMKY[id].rady.slice(0,n)}
export const radyFoto=(s,id)=>SNIMKY[id].rady.slice(0,s.rady['f_'+id]||0);

// Použití místa. Vrací {ok, proc}; proc = klíč hlášky, když něco chybí.
const PODMINKY={mriz:['klic','chybiKlic'],ventil:['kolo','chybiKolo'],klicek:['vypusteno','kalnaVoda'],krabicka:['klicek','chybiKlicek'],zvon:['srdce','chybiSrdce'],posledni:['vchod','nic']};
export function pouzij(s,co){
  const p=PODMINKY[co];if(p&&!s.fakta[p[0]])return {ok:false,proc:p[1]};
  switch(co){
    case 'sesit':s.fakta.sesit=true;break;
    case 'mriz':s.fakta.mriz=true;break;
    case 'ventil':if(!s.fakta.ventil)s.fakta.ventil=true;else s.fakta.vypusteno=true;break;         // nejdřív nasadit kolo, pak otevřít
    case 'klicek':s.fakta.klicek=true;break;
    case 'krabicka':s.fakta.srdce=true;break;
    case 'ven':s.fakta.ven=true;break;
    case 'posledni':s.fakta.konec=true;break;
    case 'zvon':if(!s.fakta.nasazeno)s.fakta.nasazeno=true;else if(++s.zazvoneno>=3)s.fakta.konec=true;break;
    default:return {ok:false,proc:'nic'}}
  return {ok:true}}
export function vzpominka(s,k){if(!(k in vzpominky(s))||s.vzpominky.includes(k))return false;s.vzpominky.push(k);return true}
export function seberBaterii(s,k){if(s.sebrane.includes(k))return false;s.sebrane.push(k);s.nahradni++;return true}
export function rada(s){const u=ukol(s);if(!u)return null;const n=Math.min(u.rady.length,(s.rady[u.fakt]||0)+1);s.rady[u.fakt]=n;return u.rady.slice(0,n)}
export const rady=s=>{const u=ukol(s);return u?u.rady.slice(0,s.rady[u.fakt]||0):[]};

// Jeden krok času. Vrací seznam událostí pro zvuk a hlášky.
export function tik(s,dt,{sviti=false,uroven=.24,beh=false}={}){
  const ud=[];if(s.kap===4){s.cas+=dt;ud.push(...tikPreziti(s,dt,{beh}))}else{if(s.fakta.konec)return ud;s.cas+=dt;s.hodina=Math.min(s.kap===3?NAST.konec3:s.kap===2?NAST.konec2:NAST.konec,s.hodina+dt*NAST.zrychleni)}
  if(s.obt==='klid')return ud;
  if(sviti){const b=s.baterie;s.baterie=Math.max(0,b-dt*100/NAST.vydrz);if(b>20&&s.baterie<=20&&!s.nahradni)ud.push('slabaBaterie');
    if(s.baterie<=0){if(s.nahradni){s.nahradni--;s.baterie=100;ud.push('vymenaBaterie')}else if(b>0)ud.push('prazdnaBaterie')}}
  if(uroven>NAST.prah){const d=s.davka,F=s.pz?filtruj(s.boj,dt):{k:1};if(F.ud)ud.push(F.ud);s.davka=Math.min(100,d+dt*(uroven-NAST.prah)*NAST.davkaKoef*F.k);for(const m of [50,80])if(d<m&&s.davka>=m)ud.push('davka'+m);if(d<100&&s.davka>=100)ud.push('limit')}
  return ud}
export function poLimitu(s){s.davka=NAST.zaraznaDavka;s.navraty++;return s}
// Jas baterky podle nabití: poslední pětina slábne, úplně nezhasne nikdy
export const jasBaterky=s=>s.obt==='klid'?1:s.baterie<=0?.12:Math.min(1,.3+.7*s.baterie/20);
// Naměřená mapa: čtverce po 1 m, největší naměřená hodnota
export function zmer(s,x,z,h){const k=Math.round(x)+','+Math.round(z),v=Math.round(h*10)/10;if(!(s.mapa[k]>=v)){s.mapa[k]=v;return true}return false}
export const vysledek=s=>({cas:Math.round(s.cas),vzpominek:s.vzpominky.length,zVzpominek:Object.keys(vzpominky(s)).length,davka:Math.round(s.davka),navraty:s.navraty,rad:Object.values(s.rady).reduce((a,b)=>a+b,0)});
