// Pripjať, 4. kapitola – Věra: čeká v telefonní ústředně na poště, po záchraně bydlí tam, kde má hráč postel. Pravidla v tabor.js, řeč v pribeh.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as U from './tabor.js';
import {VERA_RECI} from './pribeh.js';
import {nactiPostavy,Postava} from '../boj/postavy.js';
import {vec} from '../boj/modely.js';
const {hypot,sin,cos,atan2,abs,min,max,exp,PI}=Math,uhl=a=>atan2(sin(a),cos(a));
export const POSTA={bi:412,n:0,misto:[207,270]};
export const vytvorVeru3D=data=>{const p=new Postava(data,'vera',{ton:[.95,.93,.88],zivy:true});return p};

// volné místo v síti patra: co nejblíž cíli, s rezervou kolem sebe
export function volneMisto(domy,n,x,z,{od=0,mist=null,vidi=null,rezerva=1}={}){const D=domy.D,s=domy.sit(n),[a0,b0]=D.mistni(x,z);let nej=null,m=1e9;for(let i=0;i<s.V.length;i++){if(s.V[i])continue;const [a,b]=s.bod(i),d=hypot(a-a0,b-b0);if(d<od||d>=m)continue;if(mist&&(a<mist.a0+.4||a>mist.a1-.4||b<mist.b0+.4||b>mist.b1-.4))continue;let ok=true;for(let r=1;r<=rezerva&&ok;r++)ok=![r,-r,s.na*r,-s.na*r].some(o=>s.V[i+o]!==0);if(!ok)continue;const q=D.svet(a,b);if(vidi&&!domy.vidi(vidi.x,vidi.z,...q))continue;m=d;nej=q}return nej}
export function vytvorVeru(k){
  const {c,ui}=k,S=k.stav,domy=c.domy,poz=c.poz;let post=null,data=null,kde=null,bedna=null,zaSvit=0,zrusena=false;
  async function nacti(){data=await nactiPostavy('vera');if(zrusena)return;post=vytvorVeru3D(data);post.ko.visible=false;c.svet.add(post.ko);bedna=vec('bedna',{value:.4});bedna.scale.set(.62,.80,.70);bedna.visible=false;c.svet.add(bedna)}
  const volno=(...a)=>volneMisto(domy,...a);
  function obnov(){kde=null;const D=domy.D,s=S();if(!post||!D){skryj();return}
    if(U.veraCeka(s)&&D.bi===POSTA.bi){const l=D.mist.filter(m=>m.typ==='ustredna');if(l.length){const pl=m=>(m.cis.a1-m.cis.a0)*(m.cis.b1-m.cis.b0),m=l.sort((p,q)=>pl(q)-pl(p))[0],[x,z]=D.svet((m.cis.a0+m.cis.a1)/2,(m.cis.b0+m.cis.b1)/2),q=volno(POSTA.n,x,z,{mist:m.cis});if(q)kde={x:q[0],z:q[1],n:POSTA.n,sedi:true}}}
    else if(U.veraDoma(s,D.bi)){const d=s.pz.domov,q=volno(d.n,d.x,d.z,{od:1.5,vidi:d.n===domy.n?d:null})||volno(d.n,d.x,d.z,{od:1});if(q)kde={x:q[0],z:q[1],n:d.n}}
    if(!kde){skryj();return}kde.y=D.y0+kde.n*D.fh;post.sedi=kde.sedi?2:0;post.ko.position.set(kde.x,kde.y+(kde.sedi?.50-post.k.panev.y0:0),kde.z);post.ko.rotation.y=kde.u=atan2(poz.x-kde.x,poz.z-kde.z);bedna.position.set(kde.x,kde.y,kde.z);zaSvit=0}
  const skryj=()=>{if(post)post.ko.visible=bedna.visible=false};
  function mluv(){const s=S(),p=s.pz;c.zvuk.papir();
    if(U.veraCeka(s)){if(p.vera.stav===0)p.vera.stav=1;ui.vera(()=>({reci:VERA_RECI.prosba,ceny:U.VERA_CENA,ma:Object.entries(U.VERA_CENA).every(([j,n])=>(s.boj.veci[j]||0)>=n),dej(){if(!U.zachran(s))return;c.zvuk.leceni('obvaz');k.uloz();ui.vera(()=>({reci:VERA_RECI.dik,pozn:p.domov?'Najdeš ji tam, kde máš postel.':'Přijde za tebou, až si najdeš postel.'}),()=>{obnov();ui.hlaska('Získáváš bod zkušeností.',4)})}}),null,k.obrazky());return}
    ui.vera(()=>{const lze=p.vera.pomoc<p.den&&(s.boj.hp<100||p.nakaza>0);return {reci:[p.vera.pomoc>=p.den&&(s.boj.hp<60||p.nakaza>=20)?VERA_RECI.zitra:U.recVery(s)],osetri:lze?()=>{if(U.osetri(s)){c.zvuk.leceni('obvaz');ui.hlaska('Rány jsou ošetřené.',3);k.uloz()}}:null}},null)}
  const cil={dosah:2.7,uhel:.5,popis:()=>S().pz.vera.stav<2?'Promluvit se ženou':'Promluvit s Věrou',akce:mluv};
  return {nacti,obnov,skryj,get kde(){return kde},get postava(){return post},get data(){return data},
    cile(o){if(!kde||domy.n!==kde.n||hypot(kde.x-poz.x,kde.z-poz.z)>4)return;const v=kde.sedi?1.0:1.35;cil.p=[kde.x,kde.y+v,kde.z];cil.vys=[kde.y+.4,kde.y+v+.35];o.vera=cil},
    krok(dt){if(!kde)return;const D=domy.D;if(!D)return skryj();const g=D.patraV.get(kde.n)?.ko,v=!!g?.visible&&abs(kde.n-domy.n)<2;post.ko.visible=v;bedna.visible=v&&!!kde.sedi;if(!v)return;const dx=poz.x-kde.x,dz=poz.z-kde.z,d=hypot(dx,dz);post.podrobne(d);
      if(!kde.sedi&&d<5&&domy.n===kde.n)kde.u+=uhl(atan2(dx,dz)-kde.u)*(1-exp(-dt*2.2));post.ko.rotation.y=kde.u;post.pohled=d<6&&domy.n===kde.n?max(-.9,min(.9,uhl(atan2(dx,dz)-kde.u))):0;if((zaSvit-=dt)<0){zaSvit=.3;kde.sv=domy.n===kde.n?min(1.1,domy.svit(kde.x,kde.y+1,kde.z)*1.4+.05):.2;const L=k.svetlo?.();if(L?.lampa)kde.sv=min(1.1,kde.sv+.4*max(0,1-hypot(L.x-kde.x,L.z-kde.z)/7))}post.svit.value+=(kde.sv-post.svit.value)*(1-exp(-dt*6));bedna.svit.value=post.svit.value*.9;post.hybej(dt,{strazi:kde.sedi?0:.35});
      if(domy.n===kde.n&&d<.62&&d>.01){const [a,b]=D.mistni(kde.x+dx/d*.62,kde.z+dz/d*.62),p={a,b};domy.patroP(domy.n).vytlac(p);[poz.x,poz.z]=D.svet(p.a,p.b)}},
    zrus(){zrusena=true;if(post){post.zrus();bedna.removeFromParent()}post=null;kde=null}}}
