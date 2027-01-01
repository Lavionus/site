// Pripjať, 4. kapitola – jízdní kolo: fyzika jízdy a brašna. Bez DOM a bez 3D, scénu dělá jizda.js. Testuje _test/pripjat_zahrada_test.js.
// Kolo je stavba v s.pz.vec (typ 'kolo'), veze {zas:{věc:kusů}}.
import {VECI,kolik,uber,pridej} from '../boj/pravidla.js';
const {min,max,abs,exp,atan2,sin,cos,floor}=Math,uhl=a=>atan2(sin(a),cos(a));
export const KOLO={klid:5.2,sprint:9.2,zrych:2.6,brzda:7,odpor:.45,brasna:25,rejd:2.3};
export const noveKolo=()=>({zas:{}});
export function opravKolo(q){const zas={};let kg=0;if(q.zas&&typeof q.zas==='object')for(const [k,v] of Object.entries(q.zas)){if(!VECI[k]||VECI[k].druh==='zbran'||!(v>0))continue;const n=min(999,floor(v));if(n<1||kg+n*VECI[k].kg>KOLO.brasna+1e-6)continue;zas[k]=n;kg+=n*VECI[k].kg}return {zas}}
export const vBrasne=q=>Object.entries(q.zas).reduce((a,[k,n])=>a+VECI[k].kg*n,0);
export function doBrasny(s,q,j,n=1){const V=VECI[j];if(!V||V.druh==='zbran')return 0;const k=min(n,kolik(s.boj,j),floor((KOLO.brasna-vBrasne(q))/V.kg+1e-6));if(k<=0)return 0;uber(s.boj,j,k);q.zas[j]=(q.zas[j]||0)+k;return k}
export function zBrasny(s,q,j,n=1){const m=min(n,q.zas[j]||0),k=m>0?pridej(s.boj,j,m):0;if(!k)return 0;q.zas[j]-=k;if(!q.zas[j])delete q.zas[j];return k}
// krok jízdy: j = {v rychlost, u směr kola, rid natočení řídítek, nak náklon}; kam = kam se hráč dívá, trava a svah brzdí
export function jed(j,dt,{plyn=0,sprint=false,kam=0,trava=false,voda=false,svah=0,naklad=0}={}){
  const strop=(sprint?KOLO.sprint:KOLO.klid)*(voda?.3:trava?.72:1)*(1-min(.3,naklad)),brzdi=plyn<0;
  if(brzdi)j.v=j.v>.05?max(0,j.v-KOLO.brzda*dt):max(-1.1,j.v-1.6*dt);
  else if(plyn>0&&j.v<strop)j.v=min(strop,j.v+KOLO.zrych*(1-.72*max(0,j.v)/KOLO.sprint)*plyn*dt*(j.v<0?3:1));
  else if(!plyn||j.v>strop)j.v=abs(j.v)<.06?0:j.v-Math.sign(j.v)*min(abs(j.v),(KOLO.odpor+(trava?.9:0)+(voda?4:0)+j.v*j.v*.012)*dt);
  if(j.v>.2)j.v=max(0,min(KOLO.sprint*1.25,j.v-svah*6*dt));                // do kopce ubírá, z kopce přidá
  // kolo se stáčí za pohledem; ve větší rychlosti zatáčí pozvolna, na místě skoro vůbec
  const ro=uhl(kam-j.u),cil=max(-.62,min(.62,ro*1.5)),t=1-exp(-dt*9);j.rid+=(cil-j.rid)*t;const ot=KOLO.rejd*min(1,abs(j.v)/1.6)/(1+max(0,j.v-3)*.10);j.u+=max(-abs(ro),min(abs(ro),j.rid/.62*ot*dt*(j.v<0?-1:1)));
  j.nak+=(max(-.30,min(.30,j.rid*j.v*.075))-j.nak)*(1-exp(-dt*6));return j}
export const noveJizda=u=>({v:0,u,rid:0,nak:0});
