// Pripjať, 4. kapitola – úrovně: za co se dostávají zkušenosti, kolik jich je potřeba a co se dá naučit. Bez DOM a bez 3D.
// Stav: s.pz.xp (od poslední úrovně), s.pz.uroven, s.pz.body (nevybrané body), s.boj.um (co hráč umí), s.pz.zdatnost (opakovaný bod). Testuje _test/pripjat_hospodarstvi_test.js.
const {min,max,round,floor}=Math;
export const MAX_UROVEN=60;
export const potreba=u=>round(110*1.13**(min(u,30)-1));                      // zkušenosti na další úroveň
export const XP={chodec:22,bezec:34,krikloun:36,obr:95,skryse:4,blok:2,lepsi:4,vyroba:5,noc:90,krvava:260,tezba:.085,den:1};
export const novaUroven=()=>({xp:0,uroven:1,zdatnost:0});
const cis=(v,d,a,b)=>Number.isFinite(v)?max(a,min(b,v)):d;
export const opravUroven=(p,o)=>Object.assign(p,{uroven:cis(o.uroven,1,1,MAX_UROVEN)|0,xp:cis(o.xp,0,0,1e6),zdatnost:cis(o.zdatnost,0,0,99)|0});
// přidá zkušenosti; vrátí, o kolik úrovní hráč postoupil. Každá úroveň = jeden bod
export function pridejXp(s,n){const p=s.pz;if(!(n>0))return 0;p.xp+=n*(s.boj.um.includes('ucenlivy')?1.2:1);let k=0;while(p.uroven<MAX_UROVEN&&p.xp>=potreba(p.uroven)){p.xp-=potreba(p.uroven);p.uroven++;p.body++;k++}if(p.uroven>=MAX_UROVEN)p.xp=min(p.xp,potreba(MAX_UROVEN)-1);return k}
export const podil=s=>min(1,s.pz.xp/potreba(s.pz.uroven));
// jakost zbraně, kterou hráč vyrobí: každých sedm úrovní o stupeň lepší, zbrojíř přidá další
export const jakostVyrobku=s=>min(5,2+floor((s.pz.uroven-1)/7)+(s.boj.um.includes('zbrojir')?1:0));
// kolikátá třída kořisti: s úrovní a dny jsou v nálezech lepší věci
export const stupen=s=>min(6,floor((s.pz.uroven-1)/3+(s.pz.den-1)/5));
