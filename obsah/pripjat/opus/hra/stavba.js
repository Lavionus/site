// Pripjať, 4. kapitola – stavění ve scéně: vykreslení bloků, náhled před položením, kladivo, dveře, pasti a trosky. Pravidla jsou v bloky.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as B from './bloky.js';
import {kolik,uber,pridej,zran,VECI} from '../boj/pravidla.js';
import {latka,Dily} from '../mesto/latky.js';
import {napajeno,DRAT_DMG} from './elektrina.js';
const {floor,min,max,abs,hypot,sin,cos,PI,round,exp,random}=Math,ZEM=B.ZEM,X=B.T,$=s=>document.querySelector(s);
export const DOSAH=4.2;

// ---------- tvary ---------- blok 1 × 1 × 1 m, počátek uprostřed podstavy; barva vrcholu: 1 = materiál bloku, .3 = kování
const M1=0xffffff,KOV=0x4d4d4d;
const ramKostky=(h=1)=>{const d=new Dily(),t=.075,o=.5-t/2,nah=h-t/2;for(const x of [-o,o])for(const z of [-o,o])d.box(t,h,t,M1,x,h/2,z);for(const y of [t/2,nah])for(const s of [-o,o]){d.box(1-2*t,t,t*.92,M1,0,y,s);d.box(t*.92,t,1-2*t,M1,s,y,0)}const u=Math.atan2(h-2*t,1-2*t),l=hypot(h-2*t,1-2*t);for(const s of [-1,1]){d.box(l,.055,.028,M1,0,h/2,s*(o),0,0,u*s);d.box(.028,.055,l,M1,s*o,h/2,0,0,u*s,0)}return d};
const TVAR={
  kostka0:()=>ramKostky(1),pul0:()=>ramKostky(.5),
  kostka1:()=>new Dily().box(1,1,1,M1,0,.5,0),pul1:()=>new Dily().box(1,.5,1,M1,0,.25,0),
  schody0(){const d=new Dily();for(let i=0;i<4;i++){d.box(1,.045,.27,M1,0,(i+1)*.25-.022,.375-i*.25);for(const x of [-.44,.44])d.box(.06,(i+1)*.25-.04,.06,M1,x,((i+1)*.25-.04)/2,.40-i*.25)}for(const x of [-.47,.47])d.box(.04,.10,1.34,M1,x,.46,0,0,PI/4);return d},
  schody1(){const d=new Dily();for(let i=0;i<4;i++)d.box(1,.25,1-i*.25,M1,0,.125+i*.25,-i*.125);return d},
  strilna0(){const d=ramKostky(1);for(const y of [.56,.80])for(const s of [-.46,.46]){d.box(.86,.05,.05,M1,0,y,s);d.box(.05,.05,.86,M1,s,y,0)}return d},
  strilna1(){const d=new Dily();d.box(1,.56,1,M1,0,.28,0).box(1,.20,1,M1,0,.90,0);for(const x of [-.41,.41])for(const z of [-.41,.41])d.box(.18,.24,.18,M1,x,.68,z);return d},
  zarube(){const d=new Dily();for(const x of [-.46,.46])d.box(.08,2,.17,M1,x,1,0);return d.box(.84,.07,.17,M1,0,1.965,0)},
  kridlo(){const d=new Dily();d.box(.83,1.91,.055,M1,.415,.965,0);for(const y of [.35,1.0,1.62])d.box(.80,.11,.095,M1,.415,y,0);for(const y of [.35,1.62])d.box(.34,.05,.108,KOV,.17,y,0);for(const s of [-1,1]){d.box(.025,.17,.012,KOV,.755,1.02,s*.053);d.tyc([.755,1.05,s*.055],[.755,1.05,s*.10],.009,KOV,8).tyc([.755,1.05,s*.10],[.655,1.05,s*.10],.009,KOV,8)}return d},
  poklop1(){const d=new Dily();d.box(.98,.07,.98,M1,0,.965,-.0);for(const z of [-.32,.32])d.box(.96,.05,.13,M1,0,.905,z);for(const z of [-.32,.32])d.box(.22,.012,.06,KOV,-.37,1.004,z);d.pridej(new T.TorusGeometry(.055,.009,8,20),KOV,new T.Matrix4().makeRotationX(PI/2).setPosition(.34,1.006,0));return d},
  zebrik1(){const d=new Dily();for(const x of [-.27,.27])d.box(.055,1,.045,M1,x,.5,-.45);for(let i=0;i<4;i++)d.tyc([-.27,.125+i*.25,-.45],[.27,.125+i*.25,-.45],.020,M1,8);return d},
  hroty1(){const d=new Dily();for(const z of [-.33,.33])d.box(.96,.09,.10,M1,0,.045,z);for(const x of [-.33,.33])d.box(.10,.08,.90,M1,x,.115,0);for(let i=0;i<13;i++){const x=(i%4-1.5)*.24+(i>11?.36:0),z=((i>>2)-1)*.27,a=i*2.4,k=.10+.05*(i%3);d.tyc([x,.08,z],[x+cos(a)*k,.72+.11*((i*7)%4)/3,z+sin(a)*k],.034,M1,7,.004)}return d},
  eldrat1(){const d=TVAR.drat1();for(const x of [-.46,.46])for(const s of [-1,1])d.pridej(new T.CylinderGeometry(.030,.036,.06,10),0xd8d4c6,new T.Matrix4().makeTranslation(x,.80,s*-.20));d.box(.16,.11,.10,0x3a3d3e,.46,.30,.22).box(.05,.012,.04,0xc8a020,.46,.358,.22);return d},
  drat1(){const d=new Dily();for(const x of [-.46,.46])for(const s of [-1,1])d.tyc([x,0,s*.26],[x,.78,-s*.20],.028,M1,7);d.tyc([-.48,.42,.02],[.48,.42,.02],.016,M1,7);let p=null;for(let i=0;i<=86;i++){const t=i/86,a=t*PI*2*6.5,q=[-.49+.98*t,.40+.29*sin(a),.02+.29*cos(a)];if(p)d.tyc(p,q,.0055,KOV,4);if(i%4===1)d.tyc([q[0]-.02,q[1]-.022,q[2]-.012],[q[0]+.02,q[1]+.022,q[2]+.012],.004,KOV,4,.001);p=q}return d}};
const SIT=['kostka0','kostka1','pul0','pul1','schody0','schody1','strilna0','strilna1','zarube','kridlo','poklop1','zebrik1','hroty1','drat1','eldrat1'];
const jmSite=b=>{const j=B.TVARY[b[0]].jm;return j==='dvere'?'zarube':j==='poklop'||j==='zebrik'||j==='hroty'||j==='drat'||j==='eldrat'?j+'1':j+(b[1]?1:0)};

// ---------- látky ---------- 0 rám, 1 dřevo, 2 zdivo, 3 beton, 4 ocel; aB = [látka, poškození, náhoda]
const TELO=`vec3 q=vSvet;vec2 pp=naPlochu();float m=vB.x,sk=vB.y,rn=vB.z,w=max(fwidth(q.x)+fwidth(q.z),fwidth(q.y)),vy=0.,kov=step(vColor.r,.6),bok=step(abs(gN.y),.7);vec3 c;vec4 n1=S1(pp*.37+rn),n2=S1(pp*1.7+rn*3.);
vec2 f0=vec2(bok>.5?(abs(gN.x)>.5?vL.z:vL.x)+.5:vL.x+.5,bok>.5?vL.y:vL.z+.5),kr=min(f0,1.-f0);float hr=min(kr.x,kr.y);
if(kov>.5||m>3.5){vec4 r=FO(F_REZ,pp/1.2);vec3 pl=vec3(.135,.140,.145)*(.65+.8*r.g);if(kov<.5){vec2 g=abs(fract(f0*2.)-.5);float ny=smoothstep(.055,.030,length(abs(fract(f0*4.)-.5)-vec2(0.))*step(hr,.13));pl*=1.-.55*smoothstep(.022,.006,hr);pl+=.05*ny;vy=ny*.004-.004*smoothstep(.03,.0,hr);}
  float rz=smoothstep(.56,.74,n1.r*.6+r.r*.35+.12*(1.-min(1.,q.y+.86)));c=mix(pl,r.rgb*vec3(.95,.68,.48),rz*.75);vec3 V=normalize(cameraPosition-q);gEm+=obloha(reflect(-V,gN))*(1.-rz)*(.05+.30*pow(1.-max(0.,dot(V,gN)),4.));}
else if(m>2.5){vec4 b=FO(F_BETON,pp/1.9);c=b.rgb*2.35*vec3(1.,.99,.96)*(.80+.35*n1.b);float de=abs(fract(f0.y*3.)-.5);c*=1.-.20*smoothstep(.47,.5,de)-.32*smoothstep(.016,.004,hr);vec2 sp=abs(f0-.5)-.27;c*=1.-.45*smoothstep(.030,.018,length(sp));vy=b.a*.0022;}
else if(m>1.5){vec4 b=FO(F_CIHLY,pp/1.25);float s=dot(b.rgb,vec3(.4,.4,.2));c=mix(b.rgb,vec3(s)*vec3(1.05,1.,.90),.72)*2.0*(.75+.45*n2.b);c*=1.-.25*smoothstep(.02,.004,hr);vy=b.a*.007;}
else{float ra=step(m,.5);vec2 u=ra>.5?vec2(q.x+q.z,q.y+q.x*.7)/vec2(.5,.9):vec2(pp.y/.62,pp.x/1.7);vec4 b=FO(F_DREVO,u);c=b.rgb*mix(vec3(1.9,1.62,1.28),vec3(2.6,2.25,1.75),ra)*(.72+.45*n1.b);
  if(ra<.5){float pr=f0.y*5.,id=floor(pr);vec2 e=vec2(f0.x,fract(pr));float t=hash(vec2(id,rn*91.));c*=.74+.46*t;float sp=min(e.y,1.-e.y);c*=1.-.72*smoothstep(.055+2.*w,.0,sp);vy=-.006*smoothstep(.06,.0,sp)+b.a*.0015;vec2 hv=vec2(min(abs(e.x-.07),abs(e.x-.93)),e.y-.5)*vec2(1.,.2);c=mix(c,vec3(.05,.045,.04),smoothstep(.013,.008,length(hv)));}
  c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),.18);}
// poškození: praskliny a olámané kusy
float pu=FO(F_BETON,pp/.8+rn).a;float pras=smoothstep(.05,.0,abs(n1.g*.55+n2.r*.45-.5)-.05*sk)*step(.12,sk);c*=1.-pras*min(1.,sk*1.3)*.85;c=mix(c,c*.45,sk*smoothstep(.45,.75,n2.g)*.8);vy-=pras*.012*sk;
c=mix(c,vec3(.10,.085,.06),.40*smoothstep(.32,.0,q.y+.86+n2.g*.15)*bok);c*=mix(1.,.70,uMokro*(1.-.4*max(0.,gN.y)));
#if KVALITA>0
relief(vy,w);
#endif
diffuseColor.rgb=c;`;
const V_PARS='attribute vec3 aB;varying vec3 vB,vL;',V_TELO='vB=aB;vL=position;';
// dveře, žebříky a pasti mají vlastní kresbu dřeva, vylepšené jsou z plechu
const latkaB=b=>B.TVARY[b[0]].od?b[1]>1?4:.3:b[1];

// k = {c,ui,stav,uloz,nep(),boj(),obrazky(),xp(n),stopa(n),tisk,strana,chips(x,y,z,mat,n)}
export function vytvorStavbu(k){
  const {c,ui}=k,S=k.stav,mesto=c.mesto,domy=c.domy,poz=c.poz,ko=new T.Group(),bl=()=>S().pz.bloky;ko.name='stavba';c.svet.add(ko);
  const mat=latka('bloky',{kvalita:c.Q,vertexColors:true,vPars:V_PARS,vTelo:V_TELO,pars:'varying vec3 vB,vL;',telo:TELO}),Mx=new T.Matrix4(),Qa=new T.Quaternion(),P0=new T.Vector3(),J1=new T.Vector3(1,1,1),E=new T.Euler();
  const site={};let verze=0,okoli=new Set(),padaji=[],rezim=null,tvar=0,ot=0,duch=null,duchJ='',kde=null,jdeSem=false,zaDuch=0,pev=new Map(),F=null,Fkl='',zaF=0,zaPast=0,mez=null,hudKl='';
  const tvarSite=j=>site[j]?.geometry||TVAR[j]().hotovo();
  function kapacita(j,n){let m=site[j];if(m&&m.kap>=n)return m;const kap=max(24,Math.ceil(n*1.5)),g=m?m.geometry:TVAR[j]().hotovo();if(m){ko.remove(m);m.dispose()}g.setAttribute('aB',new T.InstancedBufferAttribute(new Float32Array(kap*3),3));m=new T.InstancedMesh(g,mat,kap);m.kap=kap;m.stoji=0;m.castShadow=m.receiveShadow=true;m.renderOrder=2;m.name='blok.'+j;site[j]=m;ko.add(m);return m}
  const matice=(j,b,x,y,z)=>{const u=(b[3]&3)*PI/2;Qa.setFromEuler(E.set(0,u,0));Mx.compose(P0.set(x+.5,ZEM+y,z+.5),Qa,J1);
    if(j==='kridlo'){Mx.multiply(new T.Matrix4().makeTranslation(-.415,0,0));if(b[4])Mx.multiply(new T.Matrix4().makeRotationY(1.52))}else if(j==='poklop1'&&b[4])Mx.multiply(new T.Matrix4().makeTranslation(-.49,.96,0)).multiply(new T.Matrix4().makeRotationZ(1.5)).multiply(new T.Matrix4().makeTranslation(.49,-.96,0));return Mx};
  const naho=(x,y,z)=>{const s=sin(x*12.9+y*78.2+z*37.7)*43758.5;return s-floor(s)};
  const zapis=(j,i,b,x,y,z,M)=>{const m=site[j],a=m.geometry.attributes.aB;m.setMatrixAt(i,M||matice(j,b,x,y,z));a.setXYZ(i,latkaB(b),1-b[2]/B.maxHp(b),naho(x,y,z))};
  // ---------- celé překreslení po změně ----------
  function prekresli(){verze++;const sk={};for(const k in bl()){const b=bl()[k],j=jmSite(b);(sk[j]||=[]).push([b,...B.rozklic(k)]);if(j==='zarube')(sk.kridlo||=[]).push([b,...B.rozklic(k)])}
    const pad={};for(const p of padaji)pad[p.j]=(pad[p.j]||0)+1;for(const j of SIT){const l=sk[j]||[],n=l.length+(pad[j]||0);if(!n){if(site[j]){site[j].count=site[j].stoji=0;site[j].visible=false}continue}const m=kapacita(j,n);l.forEach((q,i)=>zapis(j,i,...q));m.stoji=l.length;m.count=l.length;m.visible=true;m.instanceMatrix.needsUpdate=m.geometry.attributes.aB.needsUpdate=true;m.computeBoundingSphere();m.boundingSphere.radius+=3}
    okoli=new Set();mez=null;for(const k in bl()){const [x,,z]=B.rozklic(k);mez=mez?[min(mez[0],x),max(mez[1],x),min(mez[2],z),max(mez[3],z)]:[x,x,z,z];for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)okoli.add((x+i)*8192+z+j)}
    F=null;stopaBloku();c.stin()}
  // otisk stavby pro trávu a déšť: R = na dlaždici něco stojí nebo je nad ní strop, G = výška nejvyššího plného bloku (20 = 1 m), B = o kolik je tráva nižší (záhony, stroje, sběr); jen 47 m kolem hráče, mřížka se opakuje po 96 m
  let otK=[1e9,1e9],otJe=false,otP='',zaO=0;function stopaBloku(){const t=c.otisk;if(!t)return;otK=[poz.x,poz.z];const d=t.image.data;if(otJe)d.fill(0);otJe=false;for(const k in bl()){const [x,y,z]=B.rozklic(k),b=bl()[k];if(abs(x-poz.x)>47||abs(z-poz.z)>47)continue;const i=(((z%96)+96)%96*96+((x%96)+96)%96)*4;d[i]=255;if(B.TVARY[b[0]].plny||b[0]===X.schody)d[i+1]=max(d[i+1],round((y+(B.TVARY[b[0]].vys||1))*20));otJe=true}
    for(const [x,z,r,v] of k.trava?.()||[]){if(abs(x-poz.x)>46||abs(z-poz.z)>46)continue;for(let a=floor(x-r);a<=floor(x+r);a++)for(let b=floor(z-r);b<=floor(z+r);b++){const i=(((b%96)+96)%96*96+((a%96)+96)%96)*4;d[i+2]=max(d[i+2],round(v*255))}otJe=true}t.needsUpdate=true}
  // co leží v trávě, se mění i beze stavby: dvakrát za vteřinu stačí
  function hlidejTravu(dt){if((zaO-=dt)>0)return;zaO=.5;let p='';for(const [x,z] of k.trava?.()||[])p+=round(x*4)+','+round(z*4)+';';const jine=p!==otP;otP=p;if(jine||(mez||p)&&hypot(poz.x-otK[0],poz.z-otK[1])>12)stopaBloku()}
  const poskozeni=k=>{const b=bl()[k];if(!b)return;const [x,y,z]=B.rozklic(k);for(const j of b[0]===X.dvere?['zarube','kridlo']:[jmSite(b)]){const m=site[j];if(!m)continue;const a=m.geometry.attributes.aB,h=naho(x,y,z);matice(j,b,x,y,z);const e=Mx.elements;for(let i=0;i<m.stoji;i++)if(abs(m.instanceMatrix.array[i*16+12]-e[12])<.01&&abs(m.instanceMatrix.array[i*16+13]-e[13])<.01&&abs(m.instanceMatrix.array[i*16+14]-e[14])<.01){a.setXYZ(i,latkaB(b),1-b[2]/B.maxHp(b),h);a.needsUpdate=true;break}}};
  // ---------- trosky ----------
  function spadni(l){for(const [k,b] of l){if(padaji.length>70)break;const [x,y,z]=B.rozklic(k);padaji.push({j:jmSite(b),b,x:x+.5,y:ZEM+y,z:z+.5,v:.2+random()*.8,rx:0,rz:0,wx:(random()-.5)*3,wz:(random()-.5)*3,u:(b[3]&3)*PI/2,t:0})}}
  function krokTrosek(dt){if(!padaji.length)return;const n={};for(const p of [...padaji]){p.t+=dt;p.v+=9.8*dt;p.y-=p.v*dt;p.rx+=p.wx*dt;p.rz+=p.wz*dt;const dno=ZEM-.15;if(p.y<dno){p.y=dno;if(!p.dopad){p.dopad=p.t;c.zvuk.narazDo();k.chips?.(p.x,ZEM+.2,p.z,p.b[1]>1&&p.b[1]<4?'kamen':p.b[1]===4?'kov':'drevo',5)}}if(p.dopad&&p.t>p.dopad+.35){padaji.splice(padaji.indexOf(p),1);continue}}
    for(const j of SIT)if(site[j])n[j]=site[j].stoji;for(const p of padaji){const m=kapacitaPad(p.j);if(!m)continue;const i=n[p.j]??=0;if(i>=m.kap)continue;Qa.setFromEuler(E.set(p.rx,p.u,p.rz));const s=p.dopad?max(.05,1-(p.t-p.dopad)*2.6):1;zapis(p.j,i,p.b,0,0,0,Mx.compose(P0.set(p.x,p.y,p.z),Qa,new T.Vector3(s,s,s)));n[p.j]++}
    for(const j in n){const m=site[j];if(!m)continue;m.count=n[j];m.visible=n[j]>0;m.instanceMatrix.needsUpdate=m.geometry.attributes.aB.needsUpdate=true}c.stin()}
  const kapacitaPad=j=>site[j]||kapacita(j,24);

  // ---------- změny ----------
  function zmena(){prekresli();k.zmena?.();k.uloz()}
  // rána do bloku od hráče i od nemrtvých; vrací true, když povolil
  function rana(k2,dmg,cizi){const b=bl()[k2];if(!b)return false;const [x,y,z]=B.rozklic(k2),mt=b[1]===4?'kov':b[1]>1?'kamen':'drevo',r=B.poskod(bl(),k2,dmg);k.chips?.(x+.5,ZEM+y+.6,z+.5,mt,cizi?3:0);if(!r.zniceno){poskozeni(k2);return false}spadni(r.pryc);c.zvuk.trisk();if(r.spadlo.length>2)ui.hlaska('Část stavby se zřítila.',4);else if(cizi&&hypot(x-poz.x,z-poz.z)<30)ui.hlaska('Probourali blok!',3);zmena();return true}
  const slovy=o=>Object.entries(o).map(([j,n])=>`${n}× ${jmeno(j)}`).join(', '),jmeno=j=>globalThis.I18N?.t?.(VECI[j].nazev)??VECI[j].nazev;
  function kladivem(k2){const s=S(),um=s.boj.um,r=B.kladivem(s,k2,um.includes('stavitel')?2:1);if(!r)return false;const b=bl()[k2];if(r.co==='max'){ui.hlaska('Víc už to vylepšit nejde.',2);return true}if(r.co==='chybi'){ui.hlaska('Chybí materiál:',3,slovy(r.cena));return true}c.zvuk.kladivo();k.nep().hluk(12);if(r.co==='lepsi'){k.xp('lepsi');ui.hlaska('Vylepšeno:',1.6,B.MATERIALY[b[1]].nazev);zmena()}else{poskozeni(k2);k.uloz()}return true}
  function seberRam(k2){const b=bl()[k2];if(!b||b[1]&&!B.TVARY[b[0]].od||b[2]<B.maxHp(b)-.5)return false;const j=B.TVARY[b[0]].vec;if(!pridej(S().boj,j,1)){ui.hlaska('Víc neuneseš.',2);return false}delete bl()[k2];const sp=B.spadne(bl()),pr=sp.map(q=>[q,bl()[q]]);for(const q of sp)delete bl()[q];spadni(pr);c.zvuk.sebrat();zmena();return true}
  function dvere(k2){if(!B.prepni(bl(),k2))return;const b=bl()[k2];if(!b[4]){const [x,y,z]=B.rozklic(k2);if(teloV(x,y,z,B.TVARY[b[0]].vys||1,.12)){b[4]=1;ui.hlaska('Něco stojí v cestě.',2);return}}c.zvuk.dvere();k.nep().hluk(6);zmena()}
  // stojí v buňce hráč nebo někdo jiný?
  const teloV=(x,y,z,v=1,o=0)=>{const v0=(p,h)=>p.x>x-.26+o&&p.x<x+1.26-o&&p.z>z-.26+o&&p.z<z+1.26-o&&p.y+h>ZEM+y+.05&&p.y<ZEM+y+v-.05;return v0(poz,1.7)||k.nep().seznam.some(q=>!q.mrtev&&q.bi==null&&v0(q.p,1.6))};
  // jde stavět v téhle buňce města? (rovná zem mimo domy, stromy, vraky, vodu a školu)
  function mistoVeMeste(x,z){const kl=x*8192+z;let v=pev.get(kl);if(v==null){const a=x+.5,b=z+.5;v=mesto.vodaV(a,b)<11?2:mesto.dum(a,b)<.75||c.vSkole(a-1.2,b)||c.vSkole(a+1.2,b)||c.vSkole(a,b-1.6)||c.vSkole(a,b+1.2)||!mesto.smiVen(a,b)?1:mesto.volno(a,b,.34)?0:3;pev.set(kl,v)}return v}
  const naStav=()=>S().pz.vec.some(q=>q.bi==null&&kde&&abs(q.x-kde.x-.5)<.6&&abs(q.z-kde.z-.5)<.6&&abs(q.y-ZEM-kde.y)<.7);
  function zjisti(){const t=tvarTed();kde=null;jdeSem=false;if(domy.D||c.strecha?.()||c.vSkole(poz.x,poz.z))return 'Stavět jde jen venku na rovné zemi.';const s=new T.Vector3(0,0,-1).applyQuaternion(c.kam.quaternion);kde=B.kam(bl(),c.kam.position,s,DOSAH,t);if(!kde)return '';const v=B.TVARY[t].vys||1,m=mistoVeMeste(kde.x,kde.z);
    if(m)return m===2?'Tady je svah, blok by neseděl.':m===1?'Moc blízko u domu.':'Něco tu překáží. Zkus to nejdřív rozebrat.';if(!B.naBlok(S().boj,t))return 'Na tohle už nemáš materiál.';if(teloV(kde.x,kde.y,kde.z,v)||naStav())return 'Něco tu překáží.';if(!B.jdePolozit(bl(),kde.x,kde.y,kde.z,t))return 'Bez opory by to spadlo.';jdeSem=true;return ''}
  // ---------- režim stavění ----------
  const tvaryVeci=j=>B.TVARY.map((t,i)=>t.vec===j?i:-1).filter(i=>i>=0),tvarTed=()=>rezim?tvaryVeci(rezim)[tvar%tvaryVeci(rezim).length]:0;
  function zapni(j){if(rezim===j){vypni();return true}if(!kolik(S().boj,j)){ui.hlaska('Tohle nemáš. Vyrobíš to v batohu:',3,VECI[j].nazev);return false}rezim=j;tvar=0;ot=0;k.boj().ruka.vyber(null);c.zvuk.sebrat();document.body.classList.add('stavim');hud();return true}
  function vypni(){if(!rezim)return;rezim=null;if(duch)duch.visible=false;document.body.classList.remove('stavim');$('#stavim').hidden=true;hudKl='';if(S())k.boj().ruka.vyber(S().boj.ruka)}
  function poloz(){if(!rezim)return false;const proc=zjisti(),t=tvarTed();if(!jdeSem){if(proc)ui.hlaska(proc,2.2);c.zvuk.nejde();return true}const u=((round(c.kde().uhel/(PI/2))%4)+4)%4,k2=B.poloz(S(),kde.x,kde.y,kde.z,t,(u+ot)&3);if(!k2)return true;c.zvuk.kladivo();k.nep().hluk(10);k.xp('blok');zmena();if(!kolik(S().boj,rezim))ui.hlaska('Došlo:',2,VECI[rezim].nazev);zaDuch=0;return true}
  function otoc(){ot=(ot+1)&3;c.zvuk.klik();zaDuch=0}
  function dalsi(s=1){const n=tvaryVeci(rezim).length;if(n<2)return false;tvar=(tvar+s+n)%n;c.zvuk.klik();zaDuch=0;return true}
  function hud(){const e=$('#stavim');if(!rezim){e.hidden=true;return}const n=kolik(S().boj,rezim),t=B.TVARY[tvarTed()],kl=rezim+n+t.jm;if(kl===hudKl&&!e.hidden)return;hudKl=kl;e.hidden=false;e.querySelector('img').src=k.obrazky()[rezim];e.querySelector('b').textContent=t.nazev;e.querySelector('i').textContent='×'+n;e.querySelector('[data-tvar]').hidden=tvaryVeci(rezim).length<2}
  const matD=new T.MeshBasicMaterial({color:0x9fd08a,transparent:true,opacity:.34,depthWrite:false,side:T.DoubleSide});
  function nahled(dt){if(!rezim)return;if((zaDuch-=dt)<0){zaDuch=.05;zjisti();hud()}const t=tvarTed(),b=B.novyBlok(t,0),j=jmSite(b)==='zarube'?'kridlo':jmSite([t,t<4?1:b[1]]);if(!duch){duch=new T.Mesh(undefined,matD);duch.renderOrder=7;duch.frustumCulled=false;ko.add(duch)}if(duchJ!==j){duchJ=j;duch.geometry=tvarSite(j)}
    duch.visible=!!kde;if(!kde)return;const u=((round(c.kde().uhel/(PI/2))%4)+4)%4;duch.matrixAutoUpdate=false;duch.matrix.copy(matice(j,[t,1,1,(u+ot)&3,0],kde.x,kde.y,kde.z));duch.matrix.scale(P0.set(1.006,1.006,1.006));duch.matrixWorldNeedsUpdate=true;matD.color.setHex(jdeSem?0x9fd08a:0xe0604a)}

  // ---------- nemrtví ----------
  const blizko=(x,z)=>okoli.has(floor(x)*8192+floor(z)),blizkoR=(x,z,r)=>!!mez&&x>mez[0]-r&&x<mez[1]+1+r&&z>mez[2]-r&&z<mez[3]+1+r;
  // vlna od hráče přes bloky; počítá se znovu, když se hráč nebo stavba pohne, nejvýš dvakrát za sekundu
  function cesta(){if(!blizkoR(poz.x,poz.z,9)||domy.D)return null;const x=floor(poz.x),z=floor(poz.z),K=max(0,min(7,round(poz.y-ZEM))),kl=[x,z,K,verze].join();if(kl!==Fkl||!F){if(F&&zaF>0)return F;zaF=.5;Fkl=kl;F=B.pole(bl(),{x,z,k:K},{R:20,raz:B.razBloku('chodec',S().pz.den,k.krvava?.()),pevne:(a,b)=>{const v=mistoVeMeste(a,b);return v===3||v===1&&mesto.dum(a+.5,b+.5)<.32}})}return F}
  const pohled=(a,b)=>{const d=hypot(b.x-a.x,b.y-a.y,b.z-a.z);if(d<.4||!mez)return true;const s={x:(b.x-a.x)/d,y:(b.y-a.y)/d,z:(b.z-a.z)/d},r=B.paprsek(bl(),a,s,d-.15,{pohled:true});return !r};
  function pasti(dt){if((zaPast-=dt)>0||!mez)return;zaPast=B.OBNOVA;const pa=S().boj.um.includes('pastar');let zm=false;
    for(const q of k.nep().seznam){if(q.mrtev||q.bi!=null)continue;q.brzda=1;if(!blizko(q.p.x,q.p.z))continue;const p=B.ucinekPasti(bl(),q.p.x,q.p.z,q.p.y);if(!p)continue;const el=p.co==='eldrat'&&napajeno(S(),q.p.x,q.p.z),dr=p.co!=='hroty';if(el){q.pauza=max(q.pauza||0,.45);q.otres=.5;k.jiskra?.(q.p.x,q.p.y,q.p.z)}q.brzda=dr?.35:.6;c.zvuk.zasahTela(k.tisk(q.p.x,q.p.z)*.6);k.nep().zran(q,el?DRAT_DMG*(pa?1.5:1):dr?5:B.HROTY[q.typ]*(pa?1.5:1),{noha:random()<.5});p.b[2]-=(dr?5:15)*(pa?.6:1);if(p.b[2]<=0){spadni([[p.k,p.b]]);delete bl()[p.k];c.zvuk.trisk();zm=true}else poskozeni(p.k)}
    if(!domy.D&&blizko(poz.x,poz.z)&&B.ucinekPasti(bl(),poz.x,poz.z,poz.y)){c.zvuk.bolest();const el=B.ucinekPasti(bl(),poz.x,poz.z,poz.y).co==='eldrat'&&napajeno(S(),poz.x,poz.z);if(el)k.jiskra?.(poz.x,poz.y,poz.z);if(zran(S().boj,el?9:5,S().obt))k.smrt()}
    if(zm)zmena()}

  const smer=()=>new T.Vector3(0,0,-1).applyQuaternion(c.kam.quaternion),pred=(dal=3.2)=>domy.D||!mez?null:B.paprsek(bl(),c.kam.position,smer(),dal);
  const api={obnov(){pev.clear();prekresli()},zapomenMisto:(x,z)=>{for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++)pev.delete((floor(x)+i)*8192+floor(z)+j);F=null},vzorky(){const g=new T.Group();for(const j of SIT)kapacita(j,24);const m=new T.InstancedMesh(site.kostka1.geometry,mat,1);m.castShadow=m.receiveShadow=true;m.setMatrixAt(0,new T.Matrix4());g.add(m,new T.Mesh(site.kostka1.geometry,matD));return g},
    blizko,blizkoR,cesta,pohled,rana,kladivem,pred,seberRam,dvere,mistoVeMeste,
    // pohyb hráče po blocích (main.js)
    plochy:(x,z,y,telo)=>B.plochy(bl(),x,z,y,telo),vytlac:(p,y,ro,telo)=>mez&&blizko(p.x,p.z)?B.vytlac(bl(),p,y,ro,telo):false,podlaha:(x,z,y)=>mez&&blizko(x,z)?B.podlaha(bl(),x,z,y,mesto.vyska(x,z)):mesto.vyska(x,z),
    strop(x,z,y){let m=0;const i=floor(x),j=floor(z);for(let q=max(0,floor(y-ZEM+.6));q<B.PATER;q++){const k2=B.vBunce(bl(),i,q,j);if(!k2)continue;const kv=B.kvadr(bl()[k2]);if(!kv)continue;const d=ZEM+q+kv[2];if(d>y+1.2){m=d;break}}return m},
    zebrik(x,z,y){const i=floor(x),j=floor(z);for(const q of [floor(y-ZEM+.12),floor(y-ZEM+.12)-1]){const b=bl()[B.klic(i,q,j)];if(b&&b[0]===X.zebrik&&y-ZEM<q+1.05){let d=q;while(bl()[B.klic(i,d-1,j)]?.[0]===X.zebrik)d--;return {vrch:ZEM+q+1,dno:ZEM+d}}}return null},
    // po čem se chodí: dřevo, nebo tvrdý povrch
    povrch(x,z,y){const k2=B.vBunce(bl(),floor(x),max(0,floor(y-ZEM-.1)),floor(z));return k2&&bl()[k2][1]>1?'beton':'drevo'},maxHp:q=>B.maxHp(bl()[q]),
    // je místo kryté? strop nad hlavou a nemrtví by se k hráči museli probourat
    kryto(){const p=api.strop(poz.x,poz.z,poz.y);if(!p)return false;const f=B.pole(bl(),{x:floor(poz.x),z:floor(poz.z),k:max(0,min(7,round(poz.y-ZEM)))},{R:14,raz:1,mez:60,pevne:()=>false});for(let i=0;i<f.W;i++)for(const [x,z] of [[i,0],[i,f.W-1],[0,i],[f.W-1,i]])if(f.D[(z*f.W+x)*f.K]<60)return false;return true},
    get rezim(){return rezim},zapni,vypni,poloz,otoc,dalsi,get kde(){return kde},get jde(){return jdeSem},zjisti,get pocet(){return Object.keys(bl()).length},get site(){return site},
    cile(o){const r=pred(2.8);if(!r||rezim)return;const b=bl()[r.k],D=B.TVARY[b[0]],s=smer(),p=c.kam.position,q=[p.x+s.x*r.d,p.y+s.y*r.d,p.z+s.z*r.d],zak={p:q,vys:[q[1]-.5,q[1]+.5],dosah:3.2,uhel:.6};
      if(D.otvira)o.blok={...zak,popis:()=>bl()[r.k]?bl()[r.k][4]?'Zavřít':'Otevřít':null,akce(){dvere(r.k)}};else if((!b[1]||D.od)&&b[2]>=B.maxHp(b)-.5)o.blok={...zak,popis:()=>bl()[r.k]?'Sebrat blok':null,akce(){seberRam(r.k)}}},
    krok(dt){zaF-=dt;hlidejTravu(dt);krokTrosek(dt);if(rezim&&(domy.D||c.strecha?.()))vypni();nahled(dt);pasti(dt);for(const j in site)if(site[j].stoji||padaji.length)site[j].visible=!domy.D||true},
    zrus(){if(rezim){rezim=null;document.body.classList.remove('stavim')}$('#stavim').hidden=true;if(c.otisk){c.otisk.image.data.fill(0);c.otisk.needsUpdate=true}c.svet.remove(ko);for(const m of Object.values(site)){m.geometry.dispose();m.dispose()}mat.dispose();matD.dispose()}};
  return api}
export {TVAR as TVARY_3D};
