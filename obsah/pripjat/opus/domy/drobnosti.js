// Pripjať (Opus 5.6) – co po lidech zůstalo: věci na podlaze, koberce, obrazy a hodiny na zdech, potrhané závěsy.
// Vše jen na pohled: nepřekáží v chůzi, neprohledává se a stojí mimo nábytek, dveře a okna. Rozmístění závisí jen na domu, patru a místnosti.
import {nahoda} from './plan.js';
import {KUSY} from './vybaveni.js';
import {maModel} from './nabytek.js';

const {min,max,abs,floor,PI}=Math;
const NA_ZEM={ // [věc, pravděpodobnost]; ve velkých místnostech se losuje vícekrát
  kuchyn:[['d_hrnce',.6],['d_lahve',.55],['d_papiry',.3]],obyvak:[['d_knihy',.6],['d_radio',.35],['d_papiry',.35],['d_boty',.2],['d_lahve',.3],['d_maska',.05]],
  loznice:[['d_medved',.2],['d_panenka',.2],['d_hracky',.35],['d_boty',.35],['d_kufr',.4],['d_knihy',.3]],predsin:[['d_boty',.8],['d_kufr',.25]],koupelna:[['d_lahve',.3]],
  komora:[['d_lahve',.4],['d_hrnce',.3],['d_kufr',.2]],sklad:[['d_lahve',.4],['d_maska',.2],['d_papiry',.4]],dilna:[['d_lahve',.4],['d_boty',.2],['d_maska',.15]],
  pokoj:[['d_boty',.4],['d_lahve',.45],['d_papiry',.4],['d_maska',.1]],ordinace:[['d_lahve',.6],['d_papiry',.7],['d_maska',.2]],hotelovy:[['d_kufr',.5],['d_boty',.35],['d_lahve',.35]],
  trida:[['d_knihy',.85],['d_papiry',.9],['d_knihy',.6],['d_maska',.45],['d_papiry',.5],['d_medved',.08]],kabinet:[['d_papiry',.9],['d_knihy',.75],['d_maska',.2]],kancelar:[['d_papiry',.9],['d_knihy',.6],['d_radio',.2],['d_lahve',.2]],
  satna:[['d_boty',.8],['d_papiry',.3]],prodejna:[['d_papiry',.6],['d_lahve',.6],['d_hracky',.25]],vestibul:[['d_papiry',.7],['d_mech',.3]],chodba:[['d_papiry',.4],['d_mech',.15],['d_boty',.06]],
  ustredna:[['d_papiry',.8]],kinosal:[['d_papiry',.6],['d_lahve',.3]],sal:[['d_papiry',.7],['d_lahve',.2],['d_mech',.3]]};
const VEL={d_papiry:.62,d_mech:.38,d_knihy:.4,d_kufr:.34,d_hracky:.32,d_hrnce:.3,d_lahve:.3,d_maska:.25,d_radio:.24,d_boty:.2,d_medved:.14,d_panenka:.14};
const OSA={b0:0,a0:1,b1:2,a1:3},DOMA=['obyvak','loznice','hotelovy'];

export function drobnosti(D,P,H){
  const o=[],n=P.n,je=D.dosah(n);if(!maModel('d_boty'))return o;
  const mira=min(1,55/je.size);   // rozlehlá patra úřadů a nemocnic mají stovky místností: drobnosti řidčeji, ať síť neroste
  for(const m of D.mist){
    if(!je.has(m.id)||m.typ==='schody')continue;const c=m.cis,A=c.a1-c.a0,B=c.b1-c.b0,R=nahoda(D.sem*23+D.bi*4099+n*389+m.id*61+9),kusy=P.kusy.filter(k=>k.m===m.id),dv=P.dvere.filter(q=>q.i===m.id||q.j===m.id),moje=[];
    const uDveri=(a,b,r)=>dv.some(q=>{const [e,f]=q.osa==='a'?[a,b]:[b,a];return e>q.t0-.1-r&&e<q.t1+.1+r&&abs(f-q.v)<.95+r})||!n&&D.vchody.some(e=>e.m===m.id&&abs(e.dov[0]-a)<.9+r&&abs(e.dov[1]-b)<.9+r);
    const volno=(a,b,r)=>a-r>c.a0&&a+r<c.a1&&b-r>c.b0&&b+r<c.b1&&!kusy.some(k=>a+r>k.x[0]&&a-r<k.x[1]&&b+r>k.x[2]&&b-r<k.x[3])&&!moje.some(q=>Math.hypot(q.a-a,q.b-b)<q.R+r)&&!uDveri(a,b,r);
    const ton=()=>{const x=R();return [.8+.3*x,.8+.28*x,.78+.28*R()]};
    // podlaha: raději u zdí a u nábytku než uprostřed
    const krat=max(1,min(4,Math.round(A*B/28)));for(let i=0;i<krat;i++)for(const [typ,p] of NA_ZEM[m.typ]||[])if(R()<p*mira)for(let t=0;t<16;t++){const r=VEL[typ];let a=c.a0+r+R()*(A-2*r),b=c.b0+r+R()*(B-2*r);if(R()<.6){const s=floor(R()*4),e=r+.03+R()*.35;if(s===0)a=c.a0+e;else if(s===1)a=c.a1-e;else if(s===2)b=c.b0+e;else b=c.b1-e}if(!volno(a,b,r))continue;moje.push({typ,v:floor(R()*9),m:m.id,a,y:0,b,natoc:R()*2*PI,ton:ton(),R:r});break}
    // mech tam, kam oknem prší: v přízemí a pod střechou
    if((!n||n===D.patra-1)&&R()<.4)for(const st in OSA){const w=m.okna[st][0];if(!w||w[4])continue;const u=(w[0]+w[1])/2,e=.5,[a,b]=st==='b0'?[c.a0+u,c.b0+e]:st==='b1'?[c.a0+u,c.b1-e]:st==='a0'?[c.a0+e,c.b0+u]:[c.a1-e,c.b0+u];if(volno(a,b,.38)){moje.push({typ:'d_mech',v:floor(R()*9),m:m.id,a,y:0,b,natoc:R()*6,ton:ton(),R:.38});break}}
    o.push(...moje);
    // zdi: pruh u0..u1, y0..y1 bez oken, dveří a vysokého nábytku
    const visi=[],Lz=st=>st[0]==='b'?A:B,misto=(st,u,e)=>st==='b0'?[c.a0+u,c.b0+e]:st==='b1'?[c.a0+u,c.b1-e]:st==='a0'?[c.a0+e,c.b0+u]:[c.a1-e,c.b0+u],z0=st=>st[0]==='b'?c.a0:c.b0;
    const volnaZed=(st,u0,u1,y0,y1,krom)=>{if(u0<.05||u1>Lz(st)-.05||y1>H-.05)return false;const z=z0(st),osa=st[0]==='b'?'a':'b';if(m.okna[st].some(w=>w[0]<u1+.05&&w[1]>u0-.05&&w[2]<y1&&w[3]>y0))return false;if(dv.some(q=>q.osa===osa&&abs(q.v-m[st])<.3&&q.t0-z<u1+.12&&q.t1-z>u0-.12))return false;
      if(visi.some(q=>q[0]===st&&q[1]<u1+.1&&q[2]>u0-.1))return false;return !kusy.some(k=>{if(k===krom)return false;const K=KUSY[k.typ],vy=K.zed?({radiator:.7,sut:.3,batoh:.4}[k.typ]||2.2):k.typ==='umyvadlo'?1.85:K.h+.02;if(vy<y0)return false;const p=osa==='a'?[k.x[0]-z,k.x[1]-z]:[k.x[2]-z,k.x[3]-z],q=st==='b0'?k.x[2]-c.b0:st==='b1'?c.b1-k.x[3]:st==='a0'?k.x[0]-c.a0:c.a1-k.x[1];return q<.35&&p[0]<u1+.03&&p[1]>u0-.03})};
    const povies=(typ,st,u,y,sir,vys,krom,v=floor(R()*9),t=ton())=>{if(!volnaZed(st,u-sir/2,u+sir/2,y,y+vys,krom))return false;visi.push([st,u-sir/2,u+sir/2]);const [a,b]=misto(st,u,.006);o.push({typ,v,m:m.id,a,y,b,r:OSA[st],ton:t});return true};
    if(DOMA.includes(m.typ)||m.typ==='pokoj'&&0)for(const k of kusy)if((k.typ==='pohovka'||k.typ==='postel')&&R()<(k.typ==='pohovka'?.6:.4)){const st=['b0','a0','b1','a1'][k.r],u=(st[0]==='b'?k.a:k.b)-z0(st);povies('z_koberec',st,max(1.02,min(Lz(st)-1.02,u)),k.typ==='pohovka'?.98:1.05,1.92,1.25,k)}
    const p={obyvak:.75,loznice:.5,kuchyn:.45,predsin:.35,kancelar:.55,kabinet:.55,hotelovy:.6,trida:.5,ordinace:.3,vestibul:.4}[m.typ]||0;let hodiny=0;for(let i=0;i<2;i++)if(R()<p*mira)for(let t=0;t<6;t++){const st=['b0','a0','b1','a1'][floor(R()*4)],L=Lz(st),v=m.typ==='trida'||m.typ==='kancelar'?1+floor(R()*2):m.typ==='kuchyn'?2:floor(R()*3);if(v===2&&hodiny)continue;if(povies('z_obraz',st,.4+R()*(L-.8),1.5+R()*.12,.52,.46,null,v)){hodiny+=v===2;break}}
    // závěsy: po jednom nebo dvou na kraji okna
    if(['obyvak','loznice','kuchyn','hotelovy','pokoj','kabinet'].includes(m.typ)){const v=floor(R()*3),t=ton();for(const st in OSA)for(const w of m.okna[st]){if(w[4]||w[1]-w[0]<.7||w[2]>1.5||R()<.4)continue;const y=min(H-1.80,w[3]-1.66);if(y<.05)continue;for(const s of [0,1]){if(R()<.35)continue;const u=max(.42,min(Lz(st)-.42,s?w[1]-.2:w[0]+.2));if(s&&w[1]-w[0]<1.3)continue;const [a,b]=misto(st,u,.03);if(kusy.some(k=>KUSY[k.typ].h>1.2&&!KUSY[k.typ].zed&&a+.42>k.x[0]&&a-.42<k.x[1]&&b+.12>k.x[2]&&b-.12<k.x[3]&&(st[0]==='b'?true:true)))continue;o.push({typ:'z_zaclona',v,m:m.id,a,y,b,r:OSA[st],ton:t})}}}
  }
  return o}
