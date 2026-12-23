// Poslední zvonění, 2. kapitola „Šest snímků“ – hra ve skutečném městě: focení ze stejných míst, zámek, střecha a vzpomínky venku.
// k = kontext z hra.js (c = main.js, ui, stav(), uloz, hotovo, po)
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as J from './jadro.js';
import {SNIMKY,MISTA2,VZPOMINKY2,FOTO,PISNICKA} from './pribeh.js';
import {MISTA_MESTA,nejblizsi} from '../mesto/mista.js';
import {latka,Dily,mx,zaslost,ZEM} from '../mesto/latky.js';

const {PI,sin,cos,min,max,hypot,abs}=Math;
export const DUM='erb1';                                              // dům se zámkem a sedmým snímkem
// Dveře se zámkem: střed nejdelší stěny otočené k hlavní třídě, posunutý mimo balkony
export function dvereDomu(mesto){
  const s=mesto.strechy.filter(q=>q.jmeno===DUM).sort((a,b)=>b.y-a.y)[0],P=s.P;let nej=null;
  P.forEach(([x0,z0],i)=>{const [x1,z1]=P[(i+1)%P.length],L=hypot(x1-x0,z1-z0),nx=(z1-z0)/L,nz=-(x1-x0)/L;if(!(L>1.8))return;
    for(let t=.08;t<.95;t+=.06){const x=x0+(x1-x0)*t,z=z0+(z1-z0)*t,p={x:x+nx*1.3,z:z+nz*1.3},q={...p};mesto.vytlac(q);if(hypot(p.x-q.x,p.z-q.z)>.02||mesto.vDome(p.x,p.z))continue;const b=nx*3+L*.05-abs(t-.5);if(!nej||b>nej.b)nej={b,x,z,nx,nz}}});return nej}

export function vytvorKap2(k){
  const {c,ui}=k,mesto=c.mesto,S=k.stav,ko=new T.Group();ko.name='kap2';
  // ---------- rekvizity ----------
  const lat=latka('kusy',{kvalita:c.Q,vertexColors:true,dvoj:true,telo:zaslost}),polozit=(d,x,z,ry=0,y=ZEM)=>{const m=new T.Mesh(d.hotovo(),lat);m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=m.receiveShadow=true;m.renderOrder=3;ko.add(m);return m};
  const dv=dvereDomu(mesto);MISTA2.vchod=[dv.x+dv.nx*.12,1.35,dv.z+dv.nz*.12];
  {const d=new Dily();d.box(1.25,2.2,.12,0x4b5a50,0,1.1,.03).box(1.5,.12,.5,0x8d8a80,0,2.36,.22).box(1.46,.14,.9,0x8d8a80,0,.02,.4);for(const x of [-.3,.3])d.box(.46,.8,.03,0x2b2f2c,x,1.62,.1);d.box(.34,.14,.05,0xb9a24a,.02,1.12,.12);for(let i=0;i<6;i++)d.pridej(new T.CylinderGeometry(.021,.021,.05,12),0x24221e,mx(-.115+i*.054,1.12,.14,PI/2));polozit(d,dv.x,dv.z,Math.atan2(dv.nx,dv.nz))}
  const medved=(d,x,y,z,b=0x9a6b3f)=>{for(const [r,a,e,f,sy=1] of [[.12,0,.12,0,1.15],[.09,0,.32,0],[.035,-.07,.40,0],[.035,.07,.40,0],[.045,-.12,.17,.06],[.045,.12,.17,.06],[.052,-.08,.03,.12],[.052,.08,.03,.12]])d.pridej(new T.SphereGeometry(r,12,9),b,mx(x+a,y+e,z+f,0,0,0,1,sy,1));d.pridej(new T.SphereGeometry(.036,10,7),0xcbb08a,mx(x,y+.305,z+.075)).pridej(new T.SphereGeometry(.012,8,6),0x1d1a17,mx(x,y+.315,z+.11));for(const s of [-1,1])d.pridej(new T.SphereGeometry(.011,8,6),0x1d1a17,mx(x+s*.035,y+.35,z+.078))};
  {const d=new Dily(),[x,,z]=MISTA2.kufr;d.box(.72,.46,.2,0x6b3f27,0,.25,0,0,-.1).box(.74,.03,.215,0x3f2618,0,.36,.01,0,-.1).box(.74,.03,.215,0x3f2618,0,.14,-.01,0,-.1).tyc([-.09,.49,-.02],[-.09,.55,-.02],.012,0x2b211a,5).tyc([.09,.49,-.02],[.09,.55,-.02],.012,0x2b211a,5).tyc([-.09,.55,-.02],[.09,.55,-.02],.014,0x2b211a,5).box(.5,.34,.16,0x46606b,.75,.18,.12,.5);for(const q of [-1.5,1.2])d.tyc([q,0,-.6],[q,2.5,-.6],.04,0x8b8d86,6);d.box(.7,.5,.03,0xc9a12c,1.2,2.35,-.57).box(.5,.06,.035,0x22201c,1.2,2.4,-.565).box(.5,.06,.035,0x22201c,1.2,2.28,-.565);polozit(d,x,z,.5)}
  {const d=new Dily(),[x,,z]=MISTA2.skolka;for(const q of [-.13,.13])for(const w of [-.13,.13])d.tyc([q,0,w],[q,.3,w],.014,0x7f8e93,5);d.box(.33,.025,.33,0xb58a3c,0,.31,0).box(.33,.18,.02,0xb58a3c,0,.52,-.15);for(const q of [-.13,.13])d.tyc([q,.3,-.15],[q,.6,-.15],.012,0x7f8e93,5);medved(d,0,.32,0);d.pridej(new T.SphereGeometry(.13,14,10),0xa8402c,mx(.55,.13,.3));for(let i=0;i<3;i++)d.box(.16,.16,.16,[0x3f7a86,0xc9a12c,0x9c3b2b][i],-.6+i*.19,.08,.35+.1*i,i*.7);polozit(d,x,z,-2.2)}
  {const d=new Dily(),[x,,z]=MISTA2.nemocnice;d.box(.62,.04,1.9,0xb9b7aa,0,.62,0).box(.58,.1,1.8,0x8f9a86,0,.69,0,0,.02);for(const q of [-.26,.26])for(const w of [-.7,.7])d.tyc([q,.08,w],[q,.62,w],.018,0x9b9d97,5).pridej(new T.CylinderGeometry(.07,.07,.03,10),0x2a2825,mx(q,.07,w,0,0,PI/2));d.tyc([-.31,.62,-.95],[-.31,1.05,-.95],.015,0x9b9d97,5).tyc([.31,.62,-.95],[.31,1.05,-.95],.015,0x9b9d97,5).tyc([-.31,1.05,-.95],[.31,1.05,-.95],.015,0x9b9d97,5);polozit(d,x,z,1.1)}
  c.svet.add(ko);
  const A=mesto.znacne.automaty;MISTA2.sodovka=[A[0],1.3,A[1]];

  // ---------- fotky ----------
  const f86={},f26={};let vybrany=null,duch=false,stav=null,za=0;
  const el=q=>document.querySelector(q),karta=el('#fotoKarta'),duchE=el('#duch');
  const rub=id=>`${SNIMKY[id].cas} · ${SNIMKY[id].nazev} · ${SNIMKY[id].cislo}`;
  const vyber=id=>{vybrany=id;stav=null;za=0;duch=duch&&!!id;ukaz()};
  function ukaz(){const s=S(),v=!!vybrany&&!s.fakta.snimky&&!!s.fakta.ven;karta.hidden=!v;duchE.hidden=!(v&&duch);if(!v)return;const u=f86[vybrany];if(u){const i=karta.querySelector('img');if(i.src!==u)i.src=u;if(duchE.src!==u)duchE.src=u}karta.querySelector('b').textContent=`${s.foto.length} / ${Object.keys(SNIMKY).length}`}
  const RADY={daleko:'Tohle místo je jinde ve městě',poblizku:'Je to někde poblízku',blizko:'Už jsi blízko',smer:'Otoč se stejně jako na snímku',dopredu:'Popojdi dopředu',dozadu:'Couvni',doprava:'Popojdi doprava',doleva:'Popojdi doleva',natocVlevo:'Natoč se trochu doleva',natocVpravo:'Natoč se trochu doprava',vys:'Podívej se trochu výš',niz:'Podívej se trochu níž',ted:'Teď! Vyfoť to'};
  const pohled=()=>{const q=c.kde();return {x:q.x,z:q.z,u:q.uhel,s:q.sklon}};
  async function vyvolej(prubeh){let i=0;for(const [id,o] of Object.entries(SNIMKY)){if(!S())return;prubeh?.(i++,6);f86[id]=await c.vyfotMisto({k:o.k,rok:1,h:+o.cas.slice(0,2)+o.cas.slice(3)/60,stary:true});const q=S()?.foto.find(w=>w.id===id);if(q)f26[id]=await c.vyfotMisto({k:o.k,rok:0,h:q.h})}}
  async function cvakni(){const s=S(),id=vybrany;if(!id)return;c.zvuk.spoust();c.blesk();f26[id]=await c.vyfotMisto({k:SNIMKY[id].k,rok:0,h:s.hodina});if(S()!==s)return;if(!J.vyfot(s,id))return;duch=false;vyber(J.dalsiFoto(s,id));k.uloz();
    ui.snimek(id,f86[id],f26[id],rub(id),()=>{if(s.fakta.snimky&&!s.fakta.vchod){c.zvuk.papir();ui.dokument('radek')}})}

  // ---------- cíle ----------
  const vz=q=>({p:null,m:q,dosah:q==='drapak'?4.6:q==='stadion'?7:q==='kino'?3.6:q==='nemocnice'?3.4:3,popis:()=>S().vzpominky.includes(q)?null:'Prohlédnout',akce(){J.vzpominka(S(),q);c.zvuk.ozvena(VZPOMINKY2[q].zvuk,PISNICKA);c.filtr('ozvena');ui.vzpominka(q,S().vzpominky.length);k.uloz()}});
  const CILE={
    vchod:{m:'vchod',dosah:2.8,popis:()=>S().fakta.vchod?'Vyjít na střechu':'Prohlédnout zámek',akce(){const s=S();if(s.fakta.vchod){vyjdi();return}if(!s.fakta.snimky){c.zvuk.nejde();ui.hlaska('Zámek na šest číslic. Zatím nevím, co na něm nastavit.');return}
      const z=q=>{if(!J.kod2(s,q)){c.zvuk.nejde();return false}c.zvuk.zamek();ui.zavri();k.hotovo('Zámek povolil. Schody vedou až nahoru.',4);k.po(900,vyjdi);return true};z.klik=()=>c.zvuk.klik();ui.zamek(z,6)}},
    ...Object.fromEntries(Object.keys(VZPOMINKY2).map(q=>['v_'+q,vz(q)])),
  };
  for(const o of Object.values(CILE)){const [x,y,z]=MISTA2[o.m];o.p=[x,ZEM+y,z]}
  CILE.v_kino.p[1]+=.4;
  function vyjdi(){c.naStrechu(DUM,c.kElektrarne());c.zvuk.krok('beton');ui.hlaska('Šestnáct pater pěšky. Nahoře fouká.',5);k.uloz()}
  // Cíle, které nemají jeden bod: snímek a poslední fotka ze střechy
  const foto={popis:()=>'Vyfotit',akce:cvakni};
  const posledni={popis:()=>'Vyfotit sedmý snímek',akce(){const s=S();c.zvuk.spoust();c.blesk();const q=pohled();c.vyfotMisto({odsud:q,rok:0,h:s.hodina}).then(u=>{if(S()!==s)return;f26.sedmy=u;J.pouzij(s,'posledni');k.finale()})}};
  const miri=()=>{const s=S(),q=pohled();if(c.strecha()!==DUM||!s.fakta.vchod||s.fakta.konec)return false;const e=c.kElektrarne();return abs(Math.atan2(sin(e-q.u),cos(e-q.u)))<.2&&abs(q.s)<.35};
  return {
    CILE,ko,vyvolej,f86,f26,rub,ukaz,vyber,get vybrany(){return vybrany},
    volny(){const s=S();if(miri())return posledni;return stav?.stav==='ted'&&!karta.hidden?foto:null},
    klavesa(kod){const s=S();if(s.fakta.snimky||!s.fakta.ven)return false;if(kod==='KeyQ'){duch=!duch;ukaz();return true}if(kod==='KeyR'){vyber(J.dalsiFoto(s,vybrany));c.zvuk.papir();return true}return false},
    prepniDucha(){duch=!duch;ukaz()},dalsi(){vyber(J.dalsiFoto(S(),vybrany))},
    start(){const s=S();duch=false;vyber(s.fakta.snimky?null:J.dalsiFoto(s,null))},
    krok(dt){
      const s=S(),q=pohled();if(!s.fakta.ven&&c.venku()){J.pouzij(s,'ven');k.uloz();ukaz();ui.hlaska('Vpravo nahoře je Mykolův snímek. Najdi místo, odkud ho vyfotil.',7)}
      if((za-=dt)<0){za=.12;if(vybrany&&!s.fakta.snimky&&s.fakta.ven){const n=c.venku()&&!c.strecha()?J.shoda(vybrany,q):{stav:'daleko',mira:0};if(n.stav!==stav?.stav){karta.querySelector('small').textContent=RADY[n.stav];karta.classList.toggle('ted',n.stav==='ted');if(n.stav==='ted')c.zvuk.klik()}karta.querySelector('i').style.width=Math.round(n.mira*100)+'%';stav=n}
        if(c.venku()&&!c.strecha()){const m=nejblizsi(q.x,q.z,38);if(m&&J.objev(s,m)){ui.hlaska('Nové místo v mapě:',3.5,MISTA_MESTA[m].nazev);k.uloz()}}}
      if(duch&&vybrany){const h=Math.tan(FOTO.zorne*PI/360)/Math.tan(c.kam.fov*PI/360)*100;duchE.style.height=h.toFixed(2)+'%'}},
    znacky:()=>Object.entries(SNIMKY).filter(([id])=>!J.jeFoto(S(),id)&&(S().rady['f_'+id]||0)>=3).map(([,o])=>({x:o.k[0],z:o.k[1]})).concat(S().fakta.snimky&&!S().fakta.konec&&(S().rady.vchod||0)>=2?[{x:dv.x,z:dv.z}]:[]),
    zrus(){karta.hidden=duchE.hidden=true;c.svet.remove(ko);ko.traverse(m=>m.geometry?.dispose())}};
}
