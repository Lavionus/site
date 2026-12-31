// Pripjať, 4. kapitola – počasí ve scéně: předává sílu mraků, mlhy a deště vykreslení (main.js) a v bouřce hází blesky.
import {pocasi,vliv,krvavost} from './tabor.js';
const {random,sin}=Math;
export function vytvorPocasi({c,stav}){
  let za=4,druhy=0,j2=0,hromy=[];
  const nastav=()=>{const v=vliv(stav());c.pocasi({mrak:v.mrak,mlha:v.mlha,dest:v.dest,krev:krvavost(stav())});return v};
  return {nastav,
    krok(dt){nastav();const {druh,sila}=pocasi(stav());for(const h of [...hromy])if((h.za-=dt)<0){c.zvuk.hrom(h.s*(c.domy.D?.55:1),h.pan);hromy.splice(hromy.indexOf(h),1)}
      if(druhy>0&&(druhy-=dt)<=0)c.hrom(j2*.7);
      if(druh==='bourka'&&sila>.6&&(za-=dt)<0){za=7+random()*19;const s=.35+.65*random();c.hrom(s);j2=s;druhy=random()<.6?.13+random()*.12:0;hromy.push({za:(1.05-s)*4+.15,s,pan:random()*1.4-.7})}},
    zrus(){c.pocasi({mrak:0,mlha:0,dest:0,krev:0})}}}
