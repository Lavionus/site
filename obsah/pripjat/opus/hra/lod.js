// Pripjať (Opus 5.6) – loď v přístavu: příjezd, nastoupení a závěrečná plavba. Společné pro 3. a 4. kapitolu.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {PRISTAV} from './pribeh.js';
import {latka,Dily as Sit,zaslost} from '../mesto/latky.js';
import {nactiPostavy,Postava} from '../boj/postavy.js';
const {hypot,sin,cos,min,max,PI}=Math;
const HL=-2.35;
// k = {c,ui,stav(),nep(),vlny():[[zbývá s, druh, počet],…],trvani():s,nastoupil()}
export function vytvorLod(k){
  const {c,ui}=k,mesto=c.mesto,domy=c.domy,poz=c.poz;let lod=null,zbyva=0,vlny=[];
  // Přistání: nejbližší hlubší voda před molem a směr s nejdelší volnou hladinou
  const cesta=(()=>{const [x0,z0]=PRISTAV;let P=null,m=1e9;for(let u=0;u<6.28;u+=.1)for(let r=2;r<70;r+=1){const x=x0+sin(u)*r,z=z0+cos(u)*r,v=mesto.vodaV(x,z);if(v<-2.6&&v>-6&&r<m){m=r;P=[x,z]}}P=P||[x0+30,z0+30];let nu=0,nd=0;for(let u=0;u<6.28;u+=.06){let r=3;while(r<230&&mesto.vodaV(P[0]+sin(u)*r,P[1]+cos(u)*r)<-1.6)r+=3;if(r>nd){nd=r;nu=u}}return {P,u:nu,d:min(210,nd-4)}})();
  function modelLodi(){const g=new T.Group(),d=new Sit(),tv=[[-2.5,.95],[-1.2,1.08],[.4,1.02],[1.7,.72],[2.6,.28],[3.0,.03]],P=[],I=[];for(const [z,s] of tv)P.push([-s,.62+max(0,z)*.07,z],[-s*.72,-.12+max(0,z-1)*.09,z],[s*.72,-.12+max(0,z-1)*.09,z],[s,.62+max(0,z)*.07,z]);
    for(let i=0;i<tv.length-1;i++)for(let j=0;j<3;j++){const a=i*4+j;I.push(a,a+4,a+1,a+1,a+4,a+5)}I.push(0,1,2,0,2,3);const b=new T.BufferGeometry();b.setAttribute('position',new T.Float32BufferAttribute(P.flat(),3));b.setIndex(I);const h=b.toNonIndexed();h.computeVertexNormals();d.pridej(h,0x4f6470);
    d.box(1.5,.04,4.2,0x6b5a40,0,.06,-.2).box(1.9,.05,.4,0x7a5a36,0,.36,-1.5).box(1.9,.05,.4,0x7a5a36,0,.36,.1).box(.36,.5,.3,0x2a2c2d,0,.72,-2.62).box(.12,.7,.14,0x2a2c2d,0,.1,-2.7).tyc([0,.78,-2.5],[.12,.80,-1.9],.02,0x1b1b1b,6);for(const s of [-1,1])for(let i=0;i<tv.length-1;i++)d.tyc([s*tv[i][1],.64+max(0,tv[i][0])*.07,tv[i][0]],[s*tv[i+1][1],.64+max(0,tv[i+1][0])*.07,tv[i+1][0]],.028,0x8a5a34,5);
    const m=new T.Mesh(d.hotovo(),latka('kusy',{kvalita:c.Q,vertexColors:true,dvoj:true,telo:zaslost}));m.castShadow=m.receiveShadow=true;m.renderOrder=3;g.add(m);return g}
  function poloha(q){const [x,z]=cesta.P,e=1-q,d=cesta.d*e*e*(e*.4+.6),t=c.cas();lod.x=x+sin(cesta.u)*d;lod.z=z+cos(cesta.u)*d;lod.g.position.set(lod.x,HL+.12+sin(t*1.3)*.05,lod.z);lod.g.rotation.set(sin(t*1.1)*.025-(e>.02&&e<1?.05:0),cesta.u+PI,sin(t*.9)*.035)}
  const nastup={p:[0,0,0],dosah:9,uhel:.6,popis:()=>lod?.je&&!lod.konci?'Nastoupit do lodi':null,akce(){lod.konci=true;k.nastoupil()}};
  return {get je(){return !!lod},get konci(){return !!lod?.konci},
    uPristavu:r=>!domy.D&&hypot(poz.x-PRISTAV[0],poz.z-PRISTAV[1])<r,
    zacni(){if(!lod){const l=lod={g:modelLodi()};c.svet.add(l.g);nactiPostavy().then(data=>{if(lod!==l)return;const t=l.taras=new Postava(data,'clovek',{ton:[1.05,1,.8]});t.sedi=true;t.ko.position.set(0,.50-t.k.panev.y0,-1.52);t.hybej(.1);l.g.add(t.ko);const v=k.pasazer?.();if(v){l.vera=v;v.sedi=2;t.ko.position.x=.40;v.ko.position.set(-.40,.50-v.k.panev.y0,-1.46);v.ko.rotation.y=.12;v.hybej(.1);l.g.add(v.ko)}}).catch(()=>{})}lod.konci=false;lod.t=0;lod.celkem=zbyva=k.trvani();lod.je=false;vlny=k.vlny();poloha(0)},
    cil(o){if(lod){nastup.p=[lod.x,HL+1,lod.z];o.lod=nastup}return o},
    krok(dt){if(!lod||lod.konci)return;lod.taras?.hybej(dt);lod.vera?.hybej(dt);const blizko=hypot(poz.x-PRISTAV[0],poz.z-PRISTAV[1])<75;if(blizko&&zbyva>0){zbyva-=dt;for(const v of vlny)if(!v.bylo&&zbyva<v[0]){v.bylo=1;k.nep().prijdi(v[1],v[2],28,60,true)}if(zbyva<=0){lod.je=true;c.zvuk.klakson();ui.hlaska('Loď je u břehu. Nastup!',6)}}
      poloha(min(1,1-max(0,zbyva)/lod.celkem));if((lod.zv=(lod.zv||0)-dt)<0){lod.zv=.17;const d=hypot(poz.x-lod.x,poz.z-lod.z);if(d<170&&!domy.D)c.zvuk.motor(1/(1+d*.05),!lod.je)}},
    // závěrečná plavba: kamera stojí na odplouvající lodi a dívá se na město
    odpluj(t){lod.taras?.hybej(.016);lod.vera?.hybej(.016);const q=min(1,t/16),d=q*q*min(95,cesta.d*.6)+0,[x,z]=cesta.P;lod.x=x+sin(cesta.u)*d;lod.z=z+cos(cesta.u)*d;const ca=c.cas();lod.g.position.set(lod.x,HL+.12+sin(ca*1.3)*.05,lod.z);lod.g.rotation.set(0,cesta.u,sin(ca*.9)*.03);const K=c.kam;K.position.set(lod.x-sin(cesta.u)*-.9,HL+1.75+sin(ca*1.3)*.05,lod.z-cos(cesta.u)*-.9);K.rotation.set(.05,cesta.u+Math.sin(ca*.25)*.05,sin(ca*.9)*.012)},
    zrus(){if(lod){lod.taras?.zrus();lod.vera?.zrus();c.svet.remove(lod.g);lod.g.traverse(m=>m.geometry?.dispose());lod=null}}}}
