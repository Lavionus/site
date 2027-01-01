// Pripjať, 4. kapitola – elektřina ve scéně: centrála (zvuk, kouř, chvění), kabely po zemi, samostříl a jiskry na drátu. Čísla jsou v elektrina.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as E from './elektrina.js';
import {vec,latkaVeci} from '../boj/modely.js';
import {Dily} from '../mesto/latky.js';
import {castice} from './castice.js';
const {hypot,sin,cos,atan2,min,max,abs,PI,random,exp}=Math,uhl=a=>atan2(sin(a),cos(a));

// k = {c,ui,stav,uloz,nep(),stavba(),tisk,strana}
export function vytvorProud(k){
  const {c,ui}=k,S=k.stav,poz=c.poz,mesto=c.mesto,ko=new T.Group();ko.name='proud';c.svet.add(ko);
  let kab=null,hlavy=[],gen=null,zaMot=0,jis=[],zaUl=0;
  const bl=new T.Mesh(new T.PlaneGeometry(.42,.42),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{b:{value:new T.Color(9,5.2,2)}},vertexShader:'varying vec2 u;void main(){u=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 b;varying vec2 u;void main(){float a=atan(u.y,u.x),r=length(u)*2.;gl_FragColor=vec4(b*pow(max(0.,1.-r*(1.1-.35*cos(a*5.))),2.),1.);}'}));bl.visible=false;bl.renderOrder=9;let blZa=0;ko.add(bl);
  const zableskni=(x,y,z,barva,t=.05)=>{bl.position.set(x,y,z);bl.quaternion.copy(c.kam.quaternion);bl.rotateZ(random()*6);bl.material.uniforms.b.value.setRGB(...barva);bl.visible=true;blZa=t};
  // kabely: od centrály ke všemu, co je venku a v dosahu; leží na zemi a trochu se kroutí
  function obnov(){if(kab){kab.removeFromParent();kab.geometry.dispose();kab=null}for(const h of hlavy)h.m.removeFromParent();hlavy=[];if(gen){gen.kour.removeFromParent();gen=null}const s=S(),g=E.centrala(s);
    for(const q of s.pz.vec)if(q.typ==='samostril'){const m=vec('_samoHlava',{value:.9});m.position.set(q.x,q.y+.78,q.z);m.rotation.order='YXZ';const u=q.u||0;m.rotation.y=u;ko.add(m);hlavy.push({q,m,u,s:0,za:0,cil:null,zaC:0})}
    if(!g)return;const kour=castice('vyfuk');kour.position.set(g.x-sin(g.u||0)*.33-cos(g.u||0)*.28,g.y+.2,g.z-cos(g.u||0)*.33+sin(g.u||0)*.28);ko.add(kour);gen={q:g,kour};
    const d=new Dily();let n=0;for(const q of s.pz.vec){if(q.bi!=null||q.typ!=='reflektor'&&q.typ!=='samostril'||hypot(q.x-g.x,q.z-g.z)>E.DOSAH_EL)continue;const L=hypot(q.x-g.x,q.z-g.z),N=max(4,Math.ceil(L/.45)),px=-(q.z-g.z)/L,pz=(q.x-g.x)/L;let p=null;for(let i=0;i<=N;i++){const t=i/N,w=sin(t*PI)*(.18*sin(t*L*1.7+n)+.10*sin(t*L*3.9+n*2)),x=g.x+(q.x-g.x)*t+px*w,z=g.z+(q.z-g.z)*t+pz*w,a=[x,mesto.vyska(x,z)+.014+(i===0?.25:0),z];if(p)d.tyc(p,a,.011,0x17181a,5);p=a}n++}
    if(n){kab=new T.Mesh(d.hotovo(),latkaVeci({svit:{value:.85}}));kab.receiveShadow=true;kab.renderOrder=1;ko.add(kab)}}

  function strilej(h,dt){const q=h.q,s=S(),L=E.SAMOSTRIL,zije=q.zap&&q.naboje>0&&E.napajeno(s,q.x,q.z);h.za-=dt;const o={x:q.x,y:q.y+.83,z:q.z};
    if((h.zaC-=dt)<0){h.zaC=.25;h.cil=null;if(zije){let m=L.dosah;for(const w of k.nep().seznam){if(w.mrtev||w.bi!=null||!w.T.mrtvak)continue;const e=hypot(w.p.x-q.x,w.p.z-q.z);if(e<m&&abs(w.p.y-q.y)<5&&k.stavba().pohled(o,{x:w.p.x,y:w.p.y+(w.plazi?.35:1.2),z:w.p.z})&&!mesto.clona?.(q.x,q.z,w.p.x,w.p.z,1)){let zed=false;for(let t=1;t<e;t+=1)if(mesto.dum(q.x+(w.p.x-q.x)*t/e,q.z+(w.p.z-q.z)*t/e)<0){zed=true;break}if(!zed){m=e;h.cil=w}}}}}
    const w=h.cil&&!h.cil.mrtev?h.cil:null;let cu=(q.u||0)+(zije?sin(performance.now()*.0006+q.x)*.9:0),cs=zije?0:-.38;if(w){const dx=w.p.x-q.x,dz=w.p.z-q.z;cu=atan2(-dx,-dz);cs=atan2(w.p.y+(w.plazi?.3:1.15)-o.y,hypot(dx,dz))}
    const od=uhl(cu-h.u),m=L.uhel*dt;h.u+=max(-m,min(m,od));h.s+=(cs-h.s)*(1-exp(-dt*6));h.m.rotation.set(h.s,h.u,0);h.m.position.z=q.z+(h.tr||0)*cos(h.u)*.03;h.m.position.x=q.x+(h.tr||0)*sin(h.u)*.03;h.tr=(h.tr||0)*exp(-dt*14);
    if(w&&h.za<=0&&abs(uhl(cu-h.u))<.07){h.za=E.dobaRany(s);h.tr=1;q.naboje--;zableskni(q.x-sin(h.u)*.5*cos(h.s),q.y+.825+sin(h.s)*.5,q.z-cos(h.u)*.5*cos(h.s),[9,5.2,2]);c.zvuk.vystrel('pistole',.25+.6*k.tisk(q.x,q.z,q.y),k.strana(q.x,q.z));k.nep().zran(w,L.dmg*(.85+random()*.3));k.nep().hluk(L.hluk,q.x,q.z,q.y);zaUl=min(zaUl||9,9);if(!q.naboje)ui.hlaska('Samostříl nemá náboje.',4)}}
  return {obnov,
    // jiskra na elektrickém drátu
    jiskra(x,y,z){zableskni(x,y+.45,z,[2.5,5,11],.09);c.zvuk.jiskra(k.tisk(x,z,y),k.strana(x,z))},
    krok(dt){const v=!c.domy.D;ko.visible=v;if((blZa-=dt)<0)bl.visible=false;if(zaUl>0&&(zaUl-=dt)<=0)k.uloz();const b=E.bezi(S());
      if(gen){gen.kour.visible=b;if(b&&(zaMot-=dt)<0){zaMot=.088;const t=k.tisk(gen.q.x,gen.q.z,gen.q.y);if(t>.28)c.zvuk.centrala((t-.25)*(v?1:.35),k.strana(gen.q.x,gen.q.z))}}
      for(const h of hlavy)strilej(h,dt)},
    zrus(){c.svet.remove(ko);hlavy=[];if(kab)kab.geometry.dispose()}}}
