// Pripjať, 4. kapitola – těžba ve scéně: do čeho hráč udeřil, co z toho odlétlo a co ve městě přestane stát. Čísla jsou v tezba.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as G from './tezba.js';
import {ZBRANE,VECI} from '../boj/pravidla.js';
import {latkaVeci} from '../boj/modely.js';
const {floor,min,max,abs,hypot,sin,cos,round,random,PI}=Math,$=s=>document.querySelector(s);
const BARVY={drevo:[.30,.19,.09],kov:[.20,.13,.09],kamen:[.30,.29,.26],latka:[.26,.25,.27],zem:[.13,.09,.055]},ZVUK={drevo:'sekani',kov:'plechRana',kamen:'kamenRana',latka:'hrabani',zem:'kopani'};
const KOPE=new Set(['lopata','krumpac','sekerka','sekera']);          // čím jde kopat do země

// k = {c,ui,stav,uloz,nep(),boj(),nosic(),stavba(),xp(n),stopa(n)}
export function vytvorKopani(k){
  const {c,ui}=k,S=k.stav,mesto=c.mesto,domy=c.domy,poz=c.poz,ko=new T.Group();ko.name='kopani';c.svet.add(ko);
  // ---------- odlétající kousky ----------
  const N=48,gk=new T.TetrahedronGeometry(.019,0),svit={value:.8};gk.setAttribute('color',new T.BufferAttribute(new Float32Array(gk.attributes.position.count*3).fill(1),3));const kousky=new T.InstancedMesh(gk,latkaVeci({svit}),N),leti=[];kousky.frustumCulled=false;kousky.renderOrder=1;kousky.count=0;for(let i=0;i<N;i++)kousky.setColorAt(i,new T.Color(1,1,1));ko.add(kousky);
  const Mx=new T.Matrix4(),Q=new T.Quaternion(),E=new T.Euler(),V=new T.Vector3(),W=new T.Vector3(),BA=new T.Color();
  function chips(x,y,z,mat,n=7){const b=BARVY[mat]||BARVY.drevo;for(let i=0;i<n;i++){if(leti.length>=N)leti.shift();const j=.7+random()*.7;leti.push({x,y,z,vx:(random()-.5)*2.6+(poz.x-x)*.8,vy:1+random()*2.2,vz:(random()-.5)*2.6+(poz.z-z)*.8,t:0,s:.5+random()*1.5,a:random()*6,w:random()*14-7,b:[b[0]*j,b[1]*j,b[2]*j]})}}
  function krokKousku(dt){if(!leti.length){if(kousky.count){kousky.count=0;kousky.visible=false}return}for(const q of [...leti]){q.t+=dt;q.vy-=9.8*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt;q.a+=q.w*dt;if(q.t>.9)leti.splice(leti.indexOf(q),1)}
    leti.forEach((q,i)=>{const s=q.s*min(1,(.9-q.t)*4);kousky.setMatrixAt(i,Mx.compose(V.set(q.x,q.y,q.z),Q.setFromEuler(E.set(q.a,q.a*1.3,0)),W.set(s,s,s)));kousky.setColorAt(i,BA.setRGB(...q.b))});svit.value=domy.D?.35:.8;kousky.count=leti.length;kousky.visible=true;kousky.instanceMatrix.needsUpdate=true;kousky.instanceColor.needsUpdate=true}

  // ---------- co je před očima ----------
  const smer=()=>new T.Vector3(0,0,-1).applyQuaternion(c.kam.quaternion);
  function najdi(dosah,z){const s=S(),o=c.kam.position,d=smer(),D=domy.D;let nej=null,m=dosah;const dej=(t,q)=>{if(t<m){m=t;nej={d:t,x:o.x+d.x*t,y:o.y+d.y*t,z:o.z+d.z*t,...q}}};
    if(c.strecha?.()||c.vSkole(poz.x,poz.z))return null;
    if(D){const y0=D.y0+domy.n*D.fh,P=domy.patroP(domy.n);for(let t=.2;t<m;t+=.08){const y=o.y+d.y*t-y0;if(y<0||y>D.fh)break;const [a,b]=D.mistni(o.x+d.x*t,o.z+d.z*t),u=P.kusy.find(u=>G.NABYTEK[u.typ]&&u.x&&a>u.x[0]-.03&&a<u.x[1]+.03&&b>u.x[2]-.03&&b<u.x[3]+.03&&y<(u.h||1)+.05&&y>(u.y||0)-.05);if(u){dej(t,{id:'n_'+u.id,D:G.NABYTEK[u.typ],kus:u});break}}
      if(nej&&!domy.vidi(poz.x,poz.z,nej.x,nej.z)&&nej.d>.7)return null;return nej}
    // stromy: svislý válec
    for(const q of mesto.porost.kmeny){const e=q[0]-o.x,f=q[1]-o.z,h=hypot(d.x,d.z);if(h<.15)continue;const t=(e*d.x+f*d.z)/h,u=abs(e*d.z-f*d.x)/h;if(t<0||t>m+.5||u>q[2]+.12)continue;const id=`t_${round(q[0]*10)}_${round(q[1]*10)}`;if(!G.pryc(s,id))dej(max(.15,(t-q[2])/h),{id,D:G.strom(q.v),strom:q})}
    // věci v ulicích: krok po paprsku nad půdorysem kusu
    for(const q of mesto.ulice?.okolo(o.x,o.z,dosah+1)||[]){const Z=G.zUlice(q.k);if(!Z)continue;const h=mesto.ulice.vyskaKusu(q);for(let t=.15;t<m;t+=.08){const y=o.y+d.y*t-q.y;if(y>h+.05||y<-.1)continue;if(mesto.ulice.uvnitr(q,o.x+d.x*t,o.z+d.z*t,.08)){dej(t,{id:q.id,D:Z,ulice:q});break}}}
    if(KOPE.has(z)&&d.y<-.2){const zem=mesto.vyska(poz.x,poz.z),t=(zem-o.y)/d.y;if(t<m+.6&&(!nej||t<nej.d)){const x=o.x+d.x*t,w=o.z+d.z*t,i=floor(x),j=floor(w);if(mesto.vodaV(x,w)>1&&mesto.dum(x,w)>.05){const be=mesto.povrch(x,w)==='beton',id=`z_${i}_${j}`;nej={d:t,x,y:zem,z:w,id,D:be?G.PUDA.beton:G.PUDA.trava,zem:be?'beton':'trava'}}}}
    return nej}

  // ---------- rána ---------- true = rána něco zasáhla
  function kopni(z){const s=S(),Z=ZBRANE[z],sb=k.stavba(),dosah=max(2.35,Z.dosah+.5),b=sb.pred(dosah),q=najdi(b?min(dosah,b.d):dosah,z);
    if(b&&!(q&&!q.zem&&q.d<b.d)){const B=s.pz.bloky[b.k];if(!B)return false;if(z==='kladivo'){sb.kladivem(b.k);return true}const m=B[1]===4?'kov':B[1]>1?'kamen':'drevo',o=c.kam.position,d=smer();c.zvuk[ZVUK[m]](.9);k.nep().hluk(14);chips(o.x+d.x*b.d,o.y+d.y*b.d,o.z+d.z*b.d,m,4);sb.rana(b.k,G.sila(s.boj,z,m)*1.4);k.opotrebuj(z,.5);ukaz(s.pz.bloky[b.k]?{jm:'blok',podil:s.pz.bloky[b.k][2]/sb.maxHp(b.k)}:null);return true}
    if(!q)return false;const r=G.kopni(s,q.id,q.D,z),m=q.D.mat;if(!r){if(q.zem)ui.hlaska('Tady už je vykopáno. Kousek vedle to půjde.',2);return !!q.zem}
    c.zvuk[ZVUK[m]](1);k.nep().hluk(m==='zem'||m==='latka'?9:m==='kov'?24:18);k.stopa(m==='kov'?.9:.5);chips(q.x,q.y,q.z,m,r.dmg>12?8:4);k.xp(r.dmg*.085);k.opotrebuj(z,m==='zem'?.25:.45);
    if(r.zisk.length)k.boj().ukazNalez(r.zisk,[],true);if(r.navic.length){k.nosic().polozZbytek(r.navic,{x:poz.x+.3,y:domy.D?domy.D.y0+domy.n*domy.D.fh:sb.podlaha(poz.x,poz.z,poz.y),z:poz.z+.2,bi:domy.D?domy.D.bi:null,n:domy.D?domy.n:0});ui.hlaska('Víc neuneseš. Zbytek padá na zem.',3)}
    ukaz(r.pryc?null:{jm:m,podil:r.zbyva});if(r.pryc){hotovo(q);k.uloz()}return true}
  let zaUkaz=0;function ukaz(o){const e=$('#pevnost');zaUkaz=o?2.2:0;e.hidden=!o;if(o)e.querySelector('i').style.width=round(o.podil*100)+'%'}

  // ---------- co zmizí ----------
  function hotovo(q){if(q.strom){const l=mesto.porost.skacej(q.strom);if(l)kacene.push({...l,t:0,u:c.kde().uhel});parezy();c.zvuk.trisk();k.nep().hluk(30)}
    else if(q.ulice){mesto.ulice.odeber(q.ulice);c.zvuk.trisk();c.stin()}else if(q.kus){domy.odeberKus(domy.n,[q.kus.id]);c.zvuk.trisk()}
    if(q.zem){jamy();if(random()<.10)poklad(q)}k.stavba().zapomenMisto(q.x,q.z)}
  // v hlíně občas něco zůstalo zakopané
  function poklad(q){const l=[['konzerva',1],['naboje',5],['soucastky',1],['lahev',2],['rubly',20]];k.nosic().polozZbytek([l[random()*l.length|0]],{x:q.x,y:q.y,z:q.z,bi:null,n:0});ui.hlaska('Něco tu bylo zakopané!',3)}
  // kácený strom se svalí směrem od hráče
  let kacene=[];function krokKaceni(dt){for(const q of [...kacene]){q.t+=dt;const a=min(1.45,.35*q.t*q.t*1.9),s=q.t>2.6?max(.001,1-(q.t-2.6)*1.6):1;for(const m of q.site){m.setMatrixAt(0,Mx.makeTranslation(q.x,q.y-(q.t>2.6?(q.t-2.6)*.8:0),q.z).multiply(W4.makeRotationAxis(V.set(cos(q.u),0,-sin(q.u)),-a)).multiply(q.M).scale(W.set(s,s,s)));m.instanceMatrix.needsUpdate=true}if(!q.rana&&a>=1.45){q.rana=1;c.zvuk.dopadStromu();c.trhni(0,.012);k.nep().hluk(34,q.x-sin(q.u)*4,q.z-cos(q.u)*4)}c.stin();if(q.t>3.3){for(const m of q.site){m.removeFromParent();m.dispose()}kacene.splice(kacene.indexOf(q),1)}}}
  const W4=new T.Matrix4();
  // vykopané jámy: tmavé skvrny hlíny na zemi
  const jamG=(()=>{const g=new T.CircleGeometry(.62,14);g.rotateX(-PI/2);const p=g.attributes.position;for(let i=1;i<p.count;i++){const a=i*2.7;p.setXYZ(i,p.getX(i)*(.82+.22*sin(a)),.012,p.getZ(i)*(.82+.22*cos(a*1.3)))}p.setY(0,.004);g.computeVertexNormals();g.setAttribute('color',new T.BufferAttribute(new Float32Array(p.count*3).fill(.05),3));const c0=g.attributes.color;for(let i=0;i<p.count;i++)c0.setXYZ(i,.050,.034,.020);return g})();let jamM=null;
  function jamy(){if(jamM){jamM.removeFromParent();jamM.dispose();jamM=null}const l=Object.keys(S().pz.tez).filter(j=>j[0]==='z'&&S().pz.tez[j]<.6);if(!l.length)return;jamM=new T.InstancedMesh(jamG,latkaVeci({svit:{value:.85}}),l.length);l.forEach((j,i)=>{const [,x,z]=/^z_(-?\d+)_(-?\d+)$/.exec(j)||[0,0,0],X=+x+.5,Z=+z+.5,a=1-S().pz.tez[j]*.5;jamM.setMatrixAt(i,Mx.compose(V.set(X,mesto.vyska(X,Z)+.004,Z),Q.setFromEuler(E.set(0,X*7+Z,0)),W.set(a,1,a)))});jamM.receiveShadow=true;jamM.renderOrder=1;jamM.computeBoundingSphere();ko.add(jamM)}

  // pařezy po skácených stromech
  const parG=(()=>{const g=new T.CylinderGeometry(.155,.20,.26,11,1);g.translate(0,.10,0);const p=g.attributes.position,n=g.attributes.normal,f=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const v=n.getY(i)>.7;f.set(v?[.42,.27,.13]:[.085,.062,.045],i*3);if(p.getY(i)>.15)p.setY(i,p.getY(i)+.05*sin(p.getX(i)*17+p.getZ(i)*9))}g.computeVertexNormals();g.setAttribute('color',new T.BufferAttribute(f,3));return g})();let parM=null;
  function parezy(){if(parM){parM.removeFromParent();parM.dispose();parM=null}const l=Object.keys(S().pz.tez).filter(j=>j[0]==='t'&&!S().pz.tez[j]);if(!l.length)return;parM=new T.InstancedMesh(parG,latkaVeci({svit:{value:.85}}),l.length);l.forEach((j,i)=>{const m=/^t_(-?\d+)_(-?\d+)$/.exec(j),x=(m?.[1]||0)/10,z=(m?.[2]||0)/10,a=.85+.4*abs(sin(x*3+z));parM.setMatrixAt(i,Mx.compose(V.set(x,mesto.vyska(x,z)-.03,z),Q.setFromEuler(E.set(0,x*5,0)),W.set(a,1,a)))});parM.castShadow=parM.receiveShadow=true;parM.renderOrder=1;parM.computeBoundingSphere();ko.add(parM)}

  return {kopni,najdi,chips,ukaz,
    // stav z uložené hry: co je vytěžené, ve městě nestojí
    obnov(){const t=S().pz.tez,s=new Set(Object.keys(t).filter(j=>!t[j]));mesto.porost.vykacet(s);mesto.ulice?.odebrane(s);jamy();parezy();c.stin()},
    patro(n){const id=domy.patroP(n).kusy.filter(u=>G.pryc(S(),'n_'+u.id)).map(u=>u.id);if(id.length)domy.odeberKus(n,id)},
    vzorky(){const m=new T.InstancedMesh(gk,kousky.material,1);m.setColorAt(0,new T.Color(1,1,1));return m},
    krok(dt){krokKousku(dt);krokKaceni(dt);if(zaUkaz>0&&(zaUkaz-=dt)<=0)$('#pevnost').hidden=true},
    zrus(){$('#pevnost').hidden=true;c.svet.remove(ko);for(const q of kacene)for(const m of q.site)m.removeFromParent();mesto.porost.vykacet(new Set());mesto.ulice?.odebrane(new Set())},_test:{get kacene(){return kacene}}}}
