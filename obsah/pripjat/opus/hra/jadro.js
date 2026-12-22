// Poslední zvonění – pravidla hry bez DOM a bez 3D, aby šla testovat v node (_test/pripjat_hra_test.js).
import {UKOLY,VZPOMINKY,PISNICKA,KOD,VECI} from './pribeh.js';

export const VERZE=1;
export const NAST={
  start:15.6, konec:21,          // herní hodiny; hra časem netlačí, jen se stmívá
  zrychleni:10/3600,             // 1 s hry = 10 s herního času
  vydrz:420,                     // s svícení na jednu baterii
  prah:.6, davkaKoef:.18,        // nad prahem [µSv/h] přibývá % denního limitu za sekundu
  zaraznaDavka:55,               // na tolik se srovná dávka po návratu z omdlení
};
export const OBTIZNOSTI=['klid','vyprava'];   // klid = bez dávky a bez vybíjení

export const novaHra=(obt='vyprava')=>({v:VERZE,obt:OBTIZNOSTI.includes(obt)?obt:'vyprava',fakta:{},vzpominky:[],sebrane:[],nahradni:0,baterie:100,davka:0,hodina:NAST.start,cas:0,zazvoneno:0,tony:[],rady:{},mapa:{},navraty:0,kde:null});

export function nacti(text){                  // uložená hra; cokoli poškozeného se zahodí
  try{const s=typeof text==='string'?JSON.parse(text):text;if(!s||s.v!==VERZE||typeof s.fakta!=='object')return null;
    const n={...novaHra(s.obt),...s};for(const k of ['baterie','davka','hodina','cas','nahradni','zazvoneno','navraty'])if(!Number.isFinite(n[k]))return null;
    if(!Array.isArray(n.vzpominky)||!Array.isArray(n.sebrane))return null;n.vzpominky=n.vzpominky.filter(k=>k in VZPOMINKY);n.tony=[];return n}catch{return null}}

export const ukol=s=>UKOLY.find(u=>!s.fakta[u.fakt])||null;
export const postup=s=>UKOLY.filter(u=>s.fakta[u.fakt]).length;
export const ma=(s,v)=>!!s.fakta[v];
// Co je v kapse: věc zmizí, jakmile splnila účel
export function kapsa(s){const f=s.fakta,k=['dopis'];if(f.sesit)k.push('sesit');if(f.klic&&!f.mriz)k.push('klic');if(f.kolo&&!f.ventil)k.push('kolo');if(f.klicek&&!f.srdce)k.push('klicek');if(f.srdce){k.push('vzkaz');if(!f.nasazeno)k.push('srdce')}return k.filter(v=>v in VECI)}

export function ton(s,n){s.tony.push(n);if(s.tony.length>PISNICKA.length)s.tony.shift();if(s.fakta.klic)return false;
  if(s.tony.length===PISNICKA.length&&s.tony.every((t,i)=>t===PISNICKA[i])){s.fakta.klic=true;return true}return false}
export const kod=(s,c)=>{if(c.length===KOD.length&&c.every((x,i)=>x===KOD[i])){s.fakta.kolo=true;return true}return false};

// Použití místa. Vrací {ok, proc}; proc = klíč hlášky, když něco chybí.
const PODMINKY={mriz:['klic','chybiKlic'],ventil:['kolo','chybiKolo'],klicek:['vypusteno','kalnaVoda'],krabicka:['klicek','chybiKlicek'],zvon:['srdce','chybiSrdce']};
export function pouzij(s,co){
  const p=PODMINKY[co];if(p&&!s.fakta[p[0]])return {ok:false,proc:p[1]};
  switch(co){
    case 'sesit':s.fakta.sesit=true;break;
    case 'mriz':s.fakta.mriz=true;break;
    case 'ventil':if(!s.fakta.ventil)s.fakta.ventil=true;else s.fakta.vypusteno=true;break;         // nejdřív nasadit kolo, pak otevřít
    case 'klicek':s.fakta.klicek=true;break;
    case 'krabicka':s.fakta.srdce=true;break;
    case 'zvon':if(!s.fakta.nasazeno)s.fakta.nasazeno=true;else if(++s.zazvoneno>=3)s.fakta.konec=true;break;
    default:return {ok:false,proc:'nic'}}
  return {ok:true}}
export function vzpominka(s,k){if(!(k in VZPOMINKY)||s.vzpominky.includes(k))return false;s.vzpominky.push(k);return true}
export function seberBaterii(s,k){if(s.sebrane.includes(k))return false;s.sebrane.push(k);s.nahradni++;return true}
export function rada(s){const u=ukol(s);if(!u)return null;const n=Math.min(u.rady.length,(s.rady[u.fakt]||0)+1);s.rady[u.fakt]=n;return u.rady.slice(0,n)}
export const rady=s=>{const u=ukol(s);return u?u.rady.slice(0,s.rady[u.fakt]||0):[]};

// Jeden krok času. Vrací seznam událostí pro zvuk a hlášky.
export function tik(s,dt,{sviti=false,uroven=.24}={}){
  const ud=[];if(s.fakta.konec)return ud;s.cas+=dt;s.hodina=Math.min(NAST.konec,s.hodina+dt*NAST.zrychleni);
  if(s.obt==='klid')return ud;
  if(sviti){const b=s.baterie;s.baterie=Math.max(0,b-dt*100/NAST.vydrz);if(b>20&&s.baterie<=20&&!s.nahradni)ud.push('slabaBaterie');
    if(s.baterie<=0){if(s.nahradni){s.nahradni--;s.baterie=100;ud.push('vymenaBaterie')}else if(b>0)ud.push('prazdnaBaterie')}}
  if(uroven>NAST.prah){const d=s.davka;s.davka=Math.min(100,d+dt*(uroven-NAST.prah)*NAST.davkaKoef);for(const m of [50,80])if(d<m&&s.davka>=m)ud.push('davka'+m);if(d<100&&s.davka>=100)ud.push('limit')}
  return ud}
export function poLimitu(s){s.davka=NAST.zaraznaDavka;s.navraty++;return s}
// Jas baterky podle nabití: poslední pětina slábne, úplně nezhasne nikdy
export const jasBaterky=s=>s.obt==='klid'?1:s.baterie<=0?.12:Math.min(1,.3+.7*s.baterie/20);
// Naměřená mapa: čtverce po 1 m, největší naměřená hodnota
export function zmer(s,x,z,h){const k=Math.round(x)+','+Math.round(z),v=Math.round(h*10)/10;if(!(s.mapa[k]>=v)){s.mapa[k]=v;return true}return false}
export const vysledek=s=>({cas:Math.round(s.cas),vzpominek:s.vzpominky.length,zVzpominek:Object.keys(VZPOMINKY).length,davka:Math.round(s.davka),navraty:s.navraty,rad:Object.values(s.rady).reduce((a,b)=>a+b,0)});
