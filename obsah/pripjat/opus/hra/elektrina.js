// Pripjať, 4. kapitola – elektřina: centrála na benzin, reflektory, samostříly a elektrický drát. Bez DOM a bez 3D.
// Všechno kromě drátu jsou stavby v s.pz.vec (hra/tabor.js), drát je blok (hra/bloky.js). Testuje _test/pripjat_zahrada_test.js.
import {kolik,uber,pridej} from '../boj/pravidla.js';
const {min,max,hypot,floor}=Math,cis=(v,d,a,b)=>Number.isFinite(v)?max(a,min(b,v)):d;
export const NADRZ=10,H_LITR=2.5,DOSAH_EL=16;                    // litrů v nádrži, hodin z litru, metrů od centrály
export const SAMOSTRIL={dosah:15,cas:.75,dmg:32,max:60,hluk:42,uhel:2.6};
export const DRAT_DMG=17;                                       // rána elektrického drátu za OBNOVA pastí; bez proudu řeže jako ostnatý
export const ELEKTRICKE=['generator','reflektor','samostril'];
export const novaElektro=typ=>typ==='generator'?{palivo:0,bezi:false}:typ==='reflektor'?{sviti:true}:{naboje:0,zap:true};
export const opravElektro=q=>q.typ==='generator'?{palivo:cis(q.palivo,0,0,NADRZ),bezi:!!q.bezi&&q.palivo>0}:q.typ==='reflektor'?{sviti:q.sviti!==false}:{naboje:cis(q.naboje,0,0,SAMOSTRIL.max)|0,zap:q.zap!==false};
export const centrala=s=>s.pz.vec.find(q=>q.typ==='generator')||null;
export const bezi=s=>{const g=centrala(s);return !!g&&g.bezi&&g.palivo>0};
// teče proud k místu x,z?
export const napajeno=(s,x,z)=>{const g=centrala(s);return !!g&&g.bezi&&g.palivo>0&&hypot(g.x-x,g.z-z)<=DOSAH_EL};
export const vydrzi=(s,g)=>g.palivo*H_LITR*(s.boj.um.includes('elektrikar')?1.5:1);
export function natankuj(s,g){const n=min(kolik(s.boj,'benzin'),floor(NADRZ-g.palivo+1e-9));if(n<=0)return 0;uber(s.boj,'benzin',n);g.palivo+=n;return n}
export function prepniCentralu(g){if(!g.bezi&&g.palivo<=0)return false;g.bezi=!g.bezi;return true}
export function nabijSamostril(s,q){const n=min(kolik(s.boj,'naboje'),SAMOSTRIL.max-q.naboje);if(n<=0)return 0;uber(s.boj,'naboje',n);q.naboje+=n;return n}
export function vybijSamostril(s,q){const n=pridej(s.boj,'naboje',q.naboje,true);q.naboje-=n;return n}
export const dobaRany=s=>SAMOSTRIL.cas*(s.boj.um.includes('elektrikar')?.75:1);
// spotřeba benzinu a stopa: běžící motor je slyšet
export function tikElektriny(s,dh,ud){const g=centrala(s);if(!g?.bezi)return;g.palivo-=dh/H_LITR/(s.boj.um.includes('elektrikar')?1.5:1);s.pz.teplo=min(100,(s.pz.teplo||0)+dh*5.5);if(g.palivo<=0){g.palivo=0;g.bezi=false;ud.push('benzin')}}
