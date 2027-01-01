// Pripjať, 4. kapitola – těžba: co se kterým nářadím dá rozebrat a kolik z toho je. Bez DOM a bez 3D, testuje _test/pripjat_hospodarstvi_test.js.
// Stav je s.pz.tez: {id: kolik ze zdroje zbývá 0–1}; vytěžené má 0 a ve scéně už nestojí.
import {pridej,stavZbrane,silaTezby} from '../boj/pravidla.js';
const {min,max,floor,round}=Math;

// poškození jednou ranou podle materiálu; co tu není, dá 2
export const UCINEK={
  sekerka:{drevo:17,kamen:10,kov:8,latka:18,zem:8},sekera:{drevo:38,kamen:4,kov:8,latka:26,zem:4},krumpac:{drevo:11,kamen:40,kov:32,latka:10,zem:20},lopata:{drevo:9,kamen:8,kov:7,latka:10,zem:46},
  pacidlo:{drevo:15,kamen:6,kov:26,latka:14,zem:5},kladivo:{drevo:10,kamen:14,kov:18,latka:6,zem:3},nuz:{drevo:4,kamen:1,kov:1,latka:22,zem:2},palka:{drevo:5,kamen:2,kov:4,latka:6,zem:1},kopi:{drevo:3,kamen:1,kov:1,latka:8,zem:3}};
const Z=(mat,hp,z)=>({mat,hp,z});
// věci v ulicích (mesto/ulice_druhy.js)
export const ULICE={
  auto:Z('kov',270,{srot:15,soucastky:3,latka:2,benzin:1}),dodavka:Z('kov',420,{srot:24,soucastky:5,benzin:2}),nakladak:Z('kov',480,{srot:28,soucastky:5,prkna:3,benzin:3}),autobus:Z('kov',760,{srot:44,soucastky:7,latka:8,benzin:3}),kvas:Z('kov',210,{srot:13}),kiosek:Z('kov',380,{srot:20,prkna:3}),zastavka:Z('kamen',330,{kamen:18,srot:6}),
  znacka:Z('kov',60,{srot:4}),hriste:Z('kov',170,{srot:10}),tabule:Z('kov',170,{srot:9}),sport0:Z('kov',90,{srot:5}),sport1:Z('kov',90,{srot:5}),
  dvur0:Z('kov',90,{srot:5}),dvur1:Z('kov',80,{srot:4}),dvur2:Z('drevo',75,{drevo:6,hrebiky:3}),dvur3:Z('kamen',80,{kamen:6}),dvur4:Z('kov',170,{srot:10}),dvur5:Z('kov',170,{srot:10}),dvur6:Z('kamen',130,{kamen:9}),
  zataras0:Z('drevo',90,{prkna:3,hrebiky:4}),zataras1:Z('kamen',260,{kamen:18,srot:3}),zataras2:Z('drevo',90,{drevo:6}),zataras3:Z('kov',420,{srot:20}),zataras4:Z('kov',190,{srot:12}),
  prumysl0:Z('kov',110,{srot:7}),prumysl1:Z('kov',140,{srot:9}),prumysl2:Z('kov',120,{srot:7}),prumysl3:Z('drevo',110,{prkna:4,hrebiky:6,drevo:3}),prumysl4:Z('kov',220,{srot:13,soucastky:2}),prumysl5:Z('kov',190,{srot:11,soucastky:2}),
  nepor0:Z('drevo',110,{drevo:6,latka:3,hrebiky:4}),nepor1:Z('drevo',110,{drevo:5,srot:4,latka:2}),nepor2:Z('drevo',110,{drevo:5,srot:4,latka:1}),nepor3:Z('latka',50,{latka:5}),nepor4:Z('latka',36,{latka:2}),nepor6:Z('drevo',40,{drevo:2}),
  strom0:Z('drevo',190,{drevo:18}),strom1:Z('drevo',150,{drevo:14}),strom2:Z('drevo',80,{drevo:6}),strom3:Z('drevo',70,{drevo:5}),tabor0:Z('latka',70,{latka:7,provaz:1}),tabor1:Z('kamen',50,{kamen:5}),tabor2:Z('drevo',110,{drevo:9})};
export const zUlice=k=>ULICE[k]||ULICE[k.replace(/\d+$/,'')]||null;
// nábytek v domech (domy/vybaveni.js)
export const NABYTEK={
  linka:Z('drevo',100,{prkna:2,srot:2,hrebiky:3}),sporak:Z('kov',110,{srot:7}),lednice:Z('kov',120,{srot:8,soucastky:1}),stul:Z('drevo',60,{drevo:4,hrebiky:2}),zidle:Z('drevo',26,{drevo:2}),stena:Z('drevo',120,{prkna:4,hrebiky:5}),pohovka:Z('latka',80,{latka:4,drevo:3}),
  televize:Z('kov',50,{srot:2,soucastky:2}),stolek:Z('drevo',45,{drevo:3}),kreslo:Z('latka',55,{latka:2,drevo:2}),postel:Z('drevo',80,{drevo:3,latka:3,hrebiky:2}),skrin:Z('drevo',100,{prkna:3,hrebiky:5}),nocni:Z('drevo',40,{drevo:3}),postylka:Z('drevo',45,{drevo:4}),
  vana:Z('kov',160,{srot:10}),zachod:Z('kamen',50,{kamen:3}),umyvadlo:Z('kamen',45,{kamen:2,srot:1}),botnik:Z('drevo',60,{prkna:1,drevo:2}),regal:Z('drevo',80,{prkna:3,hrebiky:3}),bedna:Z('drevo',60,{prkna:2,hrebiky:3}),psaci:Z('drevo',80,{prkna:2,drevo:2,hrebiky:3}),kartoteka:Z('kov',100,{srot:7}),
  lavice:Z('drevo',55,{drevo:3,srot:1}),nemocnicni:Z('kov',90,{srot:6,latka:2}),lekarska:Z('kov',90,{srot:5}),lehatko:Z('latka',60,{latka:3,srot:2}),pult:Z('drevo',110,{prkna:3,hrebiky:4}),gondola:Z('kov',140,{srot:10}),vozik:Z('kov',60,{srot:4}),ponk:Z('drevo',130,{prkna:3,srot:3,hrebiky:4}),stroj:Z('kov',260,{srot:14,soucastky:5}),
  sedacky:Z('drevo',90,{drevo:4,latka:2}),skrinky:Z('kov',110,{srot:8}),lavicka:Z('drevo',55,{drevo:4}),ustredna:Z('kov',150,{srot:6,soucastky:6}),radiator:Z('kov',90,{srot:7}),nastenka:Z('drevo',35,{drevo:2})};
export const strom=v=>Z('drevo',round(75+130*v),{drevo:round(6+15*v)});      // v = velikost stromu 0,5–1,5
export const PUDA={trava:Z('zem',90,{kamen:4}),beton:Z('kamen',190,{kamen:12})};

export const novaTezba=()=>({tez:{}});
const MEZ=2500;
export function opravTezbu(p,o){const t={};let i=0;if(o.tez&&typeof o.tez==='object')for(const [k,v] of Object.entries(o.tez)){if(++i>MEZ)break;if(Number.isFinite(v)&&v>=0&&v<1&&/^[tunzs]_[\w.\-]+$/.test(k))t[k]=v}p.tez=t;return p}
export const zbyva=(s,id)=>s.pz.tez[id]??1;
export const pryc=(s,id)=>s.pz.tez[id]===0;
// síla rány nářadím do materiálu; tupé nářadí a neznalost ubírá
export function sila(b,z,mat){const u=UCINEK[z]?.[mat]??2;return u*(.5+.5*min(1,stavZbrane(b,z)/45))*(b.um.includes('horal')?1.3:1)*silaTezby(b,z)}
// jedna rána do zdroje: {zisk:[[věc,kusů]], navic:[[věc, co se nevešlo]], pryc, zbyva, dmg}
export function kopni(s,id,D,z){const b=s.boj,a=zbyva(s,id);if(a<=0)return null;const dmg=min(a*D.hp,sila(b,z,D.mat)),n0=a-dmg/D.hp,n=n0<.004?0:n0,k=b.um.includes('horal')?1.25:1,zisk=[],navic=[],kus=(m,x)=>floor(m*k*(1-x)+1e-6);
  for(const [j,m] of Object.entries(D.z)){const q=kus(m,n)-kus(m,a);if(q<=0)continue;const v=pridej(b,j,q);if(v)zisk.push([j,v]);if(v<q)navic.push([j,q-v])}
  s.pz.tez[id]=n;return {zisk,navic,pryc:!n,zbyva:n,dmg}}
// po čase dorostou stromy a odpad se zase najde; jen co je daleko od hráče
export function obnovTezbu(s,podil,R=Math.random){for(const k of Object.keys(s.pz.tez))if(k[0]==='z'||k[0]==='s'||R()<podil&&k[0]!=='n')delete s.pz.tez[k]}
export const MATERIAL={drevo:'dřevo',kov:'kov',kamen:'kámen',latka:'látka',zem:'hlína'};
