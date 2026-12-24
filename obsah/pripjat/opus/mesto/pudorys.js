// Pripjať (Opus 5.6) – půdorysy domů bez three.js: body z dat, rozvržení oken podle druhu fasády. Stejná čísla používá shader v budovy.js.
export const naBody=r=>{const o=[];let x=0,z=0;for(let i=0;i<r.length;i+=2){x+=r[i];z+=r[i+1];o.push([x/10,z/10])}return o};
export function uvnitr(P,x,z){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const [a,b]=P[i],[e,f]=P[j];if((b>z)!==(f>z)&&x<(e-a)*(z-b)/(f-b)+a)c=!c}return c}
export const semeno=(sem,bi)=>(sem%97)/97+.003*(bi%7);
export const VELKE=['lazurnyj','energetik','obchod','jubilejni'];      // velké prosklené stěny
const fr=v=>v-Math.floor(v);
export function hash(x,y){let a=fr(x*.1031),b=fr(y*.1031),c=fr(x*.1031);const d=a*(b+33.33)+b*(c+33.33)+c*(a+33.33);a+=d;b+=d;c+=d;return fr((a+b)*c)}
// Okna na stěně dlouhé W: šířka pole, výška podlaží, sokl a pro každé pole [u0,u1,y0,y1] nad podlahou patra; null = pole bez okna
export function okna(d,W,H,pat,sd){
  let bt=3.2,fh=2.8,zak=1;if(d===1){bt=3;fh=3.4;zak=.75}else if(d===2){bt=3;fh=3.6;zak=.2}else if(d===3){bt=6;fh=4.4;zak=.9}else if(d===8){bt=1.6;fh=3.6;zak=.2}
  const n=Math.max(1,Math.floor(W/bt+.5)),bw=W/n,h=hash(sd,W);
  const pole=(ci,ri)=>{if(W<=2.2)return null;let o;
    if(d===0){const hc=hash(ci%4+sd*17,3),s=hc<.5?.92:hc<.75?.58:1.05;o=[bw/2-s,bw/2+s,.85,2.32];if(W<16){if(ci!==Math.floor(W/bw*.5)||h<=.45)return null;o=[bw/2-.5,bw/2+.5,.9,2.2]}}
    else if(d===1){if(W<7&&h<=.5)return null;o=[.28,bw-.28,.85,2.85]}
    else if(d===2){if(W<8&&h<=.6)return null;o=ri<1?[.1,bw-.1,.25,2.9]:[.2,bw-.2,.9,2.7]}
    else if(d===3)o=[.35,bw-.35,1.6,3.7];
    else if(d===8)o=[.05,bw-.05,.12,3.2];else return null;
    return [ci*bw+o[0],ci*bw+o[1],o[2],o[3]]};
  return {n,bw,fh,zak,pole}}
