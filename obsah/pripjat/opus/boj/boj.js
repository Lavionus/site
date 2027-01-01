// Pripjať (Opus 5.6) – výprava s batohem: spojuje pravidla, zbraň v ruce, protivníky a skrýše v domech s hrou (hra/kap3.js).
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as B from './pravidla.js';
import {vytvorNepratele} from './nepratele.js';
import {vytvorRuku} from './ruka.js';
import {vec,nahledy,latkaVeci,nactiZbrane} from './modely.js';

const {sin,cos,atan2,hypot,min,max,abs,PI,random,round}=Math,$=s=>document.querySelector(s);
export const NAZVY={kuchyn:'Prohledat kuchyň',skrin:'Prohledat skříň',supliky:'Prohledat zásuvky',sklad:'Prohledat regál',bedna:'Prohledat bednu',lekarna:'Prohledat skříň s léky',pult:'Prohledat pult',naradi:'Prohledat pracovní stůl',skrinky:'Prohledat šatní skříňky',stit:'Vzít sekeru ze štítu',lekarnicka:'Otevřít lékárničku na zdi',
  trezor:'Otevřít trezor',vrak:'Prohledat vrak',autobus:'Prohledat autobus',nakladak:'Prohledat náklaďák',sanitka:'Prohledat sanitku',kiosek:'Prohledat kiosek',kontejner:'Prohledat kontejner',sudy:'Prohledat sudy',palety:'Prohledat palety',hromada:'Prohledat hromadu',kufry:'Prohledat zavazadla',stan:'Prohledat stan'};
let obrazky=null;
// k = {ui,stav,uloz,porazka(q),zvlast:{obsazeni(D,n),vec(D,n,kus)→{popis,akce}|null},klid()}
// Přežití navíc: mrtvi (viz nepratele.js), nejVec(stav), zasazen(q), rozbila(p) = dopad zápalné láhve, cile(o) doplní vlastní cíle
export function vytvorBoj(c,k){
  const {ui}=k,S=k.stav,b=()=>S().boj,ruka=vytvorRuku(c),domy=c.domy,poz=c.poz,obt=()=>S().obt;
  let cile={},zaCil=0,utocim=false,zaRana=0,ceka=null,dobijim=null,leci=null,zaZasah=0,zran=0,zraneniU=0,zaRegen=0,hracH={telo:0,sviti:false,rychlost:0,svetlo:1,trava:false},vystavene=new Map(),zmenaHud='';
  const nep=vytvorNepratele({c,boj:b,obt,hrac:()=>hracH,klid:k.klid,mrtvi:k.mrtvi,zvlast:(D,n)=>k.zvlast.obsazeni(D,n),
    zasah(dmg,q){if(q.typ!=='strelec'&&zaZasah>0)return;zaZasah=.65;const u=atan2(q.p.x-poz.x,q.p.z-poz.z);zraneniU=u;zran=1;zaRegen=9;c.zvuk.bolest();c.trhni((random()-.5)*.05,.03);leci=null;ui.drzeni(null);if(B.zran(b(),dmg,obt()))k.porazka(q);else k.zasazen?.(q)},
    mimo(q){if(q.typ==='strelec')c.zvuk.hvizd(strana(q))},
    hlas(q,j){const d=q.p.distanceTo(poz),s=1/(1+d*d*.012)*(q.n!==domy.n&&q.bi!=null?.5:1);if(j==='krok'){if(d<16)c.zvuk.krokCizi(s*.8*(q.typ==='pes'?.4:q.typ==='obr'?1.5:1),strana(q));return}if(j==='vystrel'){c.zvuk.vystrel('pistole',.35+.65*s,strana(q));nep.hluk(45,q.p.x,q.p.z,q.p.y);return}if(q.T.mrtvak){if(j==='jekot'||j==='nadech'){c.zvuk[j](j==='jekot'?max(.5,s):s,strana(q));return}if(j==='pad'||j==='svih'){c.zvuk.tvor(j,s,strana(q));return}c.zvuk.mrtvy(j,s,strana(q));return}c.zvuk.tvor(j,s,strana(q))}});
  const strana=q=>{const u=atan2(q.p.x-poz.x,q.p.z-poz.z),h=c.kde().uhel;return max(-.9,min(.9,-sin(u-h-PI)))};
  const mist=j=>B.VECI[j];

  // ---------- skrýše ----------
  function najdiCile(){
    cile={};const s=S(),D=domy.D,bb=b();if(D){const P=domy.P,y=D.y0+domy.n*D.fh,[a,q]=D.mistni(poz.x,poz.z);for(const u of P.kusy){if(!u.hledat||abs(u.a-a)>4.5||abs(u.b-q)>4.5)continue;const zv=k.zvlast.vec(D,domy.n,u);if(!zv&&(u.hledat==='batoh'||B.jePrazdna(bb,u.id)))continue;const [x,z]=D.svet(...u.cil);if(!domy.vidi(poz.x,poz.z,x,z))continue;const vy=u.zed?u.hledat==='batoh'?.25:1.25:min(1.15,(u.h||.8)*.75);
        cile['s_'+u.id]=zv?{p:[x,y+vy,z],dosah:2.3,...zv}:{...hledani([x,y+vy,z],NAZVY[u.hledat],u.id,u.hledat,u.id),vys:u.zed?[y+.95,y+1.6]:[y+.12,y+max(.4,u.h||.8)]}}}
    for(const q of nep.seznam)if(q.mrtev>1.1&&q.korist?.length&&(D?q.bi===D.bi&&q.n===domy.n:q.bi==null)&&hypot(q.p.x-poz.x,q.p.z-poz.z)<4.5)cile['m_'+nep.seznam.indexOf(q)]={p:[q.p.x-sin(q.u)*.5,q.p.y+.25,q.p.z-cos(q.u)*.5],dosah:2.6,popis:()=>q.korist.length?q.T.mrtvak?'Prohledat mrtvého':'Prohledat maroděra':null,akce(){const nalez=[];q.korist=q.korist.filter(([j,n])=>{const v=B.pridej(bb,j,n);if(v)nalez.push([j,v]);return v<n&&mist(j).druh!=='zbran'});c.zvuk.hrabani();ukazNalez(nalez,q.korist)}}
    k.cile?.(cile);return cile}
  function hledani(p,popis,id,druh,kus,plus=k.plus?.()||0){let t=0;return {p,dosah:2.2,doba:(B.DOBA[druh]||1.2)*B.rychleHleda(b()),popis:()=>B.jePrazdna(b(),id)?null:popis,drzet:()=>true,akce(){},toc(dt){if((t-=dt)<0){t=.45;c.zvuk.hrabani();nep.hluk(B.HLUK.hledani)}},
    hotovo(){const r=B.prohledej(b(),id,druh,plus);if(druh==='stit'&&vystavene.has(kus)){vystavene.get(kus).visible=false}ukazNalez(r.nalez,r.zbylo);zaCil=0;k.prohledano?.(druh);k.uloz()}}}
  const posledni=new Map();
  // tise = drobný zisk z těžby: bez zvuku, stejná věc se jen přičte
  function ukazNalez(nalez,zbylo,tise=false){
    const l=$('#nalez');for(const [j,n] of nalez){const p=posledni.get(j),t0=performance.now();if(p&&p.x.isConnected&&t0-p.t<3000){p.n+=n;p.t=t0;p.x.textContent='×'+p.n;clearTimeout(p.c);p.c=setTimeout(()=>p.x.parentNode?.remove(),4200);continue}const e=document.createElement('div'),i=document.createElement('img'),t=document.createElement('span'),x=document.createElement('b');i.src=obrazky[j];i.alt='';t.textContent=mist(j).nazev;x.textContent=n>1?'×'+n:'';e.append(i,t,x);if(b().preziti&&mist(j).druh==='zbran'){const q=document.createElement('small'),J=B.jakost(b(),j);q.className='jak jak'+J;const w=document.createElement('span');w.textContent='jakost';q.append(w,' '+J);t.append(q)}l.append(e);posledni.set(j,{x,n,t:t0,c:setTimeout(()=>e.remove(),4200)})}while(l.children.length>6)l.firstChild.remove();
    if(tise)return;if(nalez.length){c.zvuk.sebrat();for(const [j] of nalez)if(mist(j).druh==='zbran'){b().ruka=j;ruka.vyber(j);const p=B.klavesaZ(j);if(!matchMedia('(pointer:coarse)').matches)ui.hlaska('Zbraň si vezmeš do ruky klávesou:',4,String(p));if(B.ZBRANE[j].zasobnik&&!b().nabito[j])zacniDobijet()}}
    if(zbylo.length)ui.hlaska(b().preziti?'Víc neuneseš. Zbytek tu počká, nebo něco odlož z batohu.':b().batoh?'Batoh je plný. Zbytek tu na tebe počká.':'Do kapes se víc nevejde. Chce to batoh.',4);else if(!nalez.length)ui.hlaska('Nic užitečného.',2)}
  // sekery na hasicích štítech a věci z příběhu jsou ve scéně vidět
  function vystav(n){for(const m of vystavene.values())m.parent?.remove(m);vystavene.clear();const D=domy.D;if(!D)return;for(const i of [n-1,n,n+1]){const P=D.patraV.get(i);if(!P?.ko)continue;for(const u of P.kusy){let j=null,z2=null;if(u.hledat==='stit'&&!B.jePrazdna(b(),u.id)&&!b().zbrane.includes('sekera'))j='sekera';const zv=k.zvlast.model?.(D,i,u);if(zv?.naPredku){j=zv.j;z2=zv}else if(zv)j=zv;if(!j)continue;
      const m=vec(j,{value:.5}),na=u.r*PI/2;if(j==='sekera'){m.rotation.set(-PI/2,0,PI/2+na,'YXZ');m.position.set(u.cil[0],D.y0+i*D.fh+1.32,u.cil[1]);m.rotation.set(0,na+PI/2,0,'YXZ');m.position.x-=[0,1,0,-1][u.r]*.12;m.position.z-=[1,0,-1,0][u.r]*.12}else if(z2){const dx=[0,1,0,-1][u.r],dy=[1,0,-1,0][u.r],h=(u.r%2?u.x[1]-u.x[0]:u.x[3]-u.x[2])/2+.012;m.position.set(u.a+dx*h,D.y0+i*D.fh+(z2.y||min(1.05,(u.h||.8)*.62)),u.b+dy*h);m.rotation.y=na}else{m.position.set(u.a,D.y0+i*D.fh,u.b);m.rotation.y=na}const [x,z]=D.svet(m.position.x,m.position.z);m.svit.value=min(1,.12+(i===domy.n?domy.svit(x,m.position.y+.4,z):.3));P.ko.add(m);vystavene.set(u.id,m)}}}

  // ---------- útok ----------
  const smer=(roz=0)=>{const s=new T.Vector3(0,0,-1).applyQuaternion(c.kam.quaternion);if(roz){s.x+=(random()+random()-1)*roz;s.y+=(random()+random()-1)*roz;s.z+=(random()+random()-1)*roz;s.normalize()}return s};
  function volnaRana(q,d){const D=domy.D;if(!D&&k.pohled&&!k.pohled(c.kam.position,{x:q.p.x,y:q.p.y+(q.plazi?.4:1.25),z:q.p.z}))return false;if(D)return q.n!==domy.n||domy.vidi(poz.x,poz.z,q.p.x,q.p.z)||d<1.2;for(let t=1;t<d;t+=.8){const x=poz.x+(q.p.x-poz.x)*t/d,z=poz.z+(q.p.z-poz.z)*t/d;if(c.mesto.dum(x,z)<-.2)return false}return !c.mesto.clona?.(poz.x,poz.z,q.p.x,q.p.z,2)}
  function znacka(kill){const t=$('#terc');t.classList.remove('trefa','konec');void t.offsetWidth;t.classList.add(kill?'konec':'trefa')}
  function dopadla(r,z){const nevi=r.q.stav==='klid'||r.q.stav==='podezreni',za=abs(atan2(sin(r.q.u-c.kde().uhel-PI),cos(r.q.u-c.kde().uhel-PI)))<1.1,kill=nep.zran(r.q,round(B.rana(z,{hlava:r.hlava,nevi,zezadu:za,d:r.d,boj:b()})*(r.hlava&&r.q.T.prilba||1)),{noha:r.noha});znacka(kill);if(!B.ZBRANE[z].zasobnik)opotrebuj(z);c.zvuk.zasahTela(1/(1+r.d*.05));if(kill)k.uloz()}
  // zbraň se opotřebuje; zlomená zmizí z ruky
  function opotrebuj(z){const u=B.opotrebuj(b(),z);if(u==='zlom'){c.zvuk.trisk();ui.hlaska(z==='kopi'?'Kopí se zlomilo.':'Zbraň se rozbila.',3);ruka.vyber(b().ruka);k.uloz()}else if(u)ui.hlaska(B.ZBRANE[z].zasobnik?'Zbraň je zanesená a bude se zasekávat. Vyčistíš ji sadou na údržbu nebo na ponku.':'Ostří je tupé. Nabrousíš ho sadou na údržbu nebo na ponku.',4)}
  function sekni(z){const Z=B.ZBRANE[z],o=c.kam.position,s=smer();const r=nep.paprsek(o,s,Z.dosah+.15,.24)||nep.uTela(c.kde().uhel,Z.dosah,Z.uhel*.7);if(r&&volnaRana(r.q,r.d)){dopadla(r,z);return}
    if(domy.D){const q=domy.dvereU(poz.x,poz.z,c.kde().uhel,1.7);if(q&&q.stav==='zatlucene'){const pa=z==='pacidlo';c.zvuk[pa?'dvere':'sekani']();nep.hluk(pa?8:20);c.trhni(0,.01);if(z!=='sekera'&&!pa){ui.hlaska('Na prkna je potřeba sekera. Dole se dá podlézt.',3);return}opotrebuj(z);q.rany=(q.rany||0)+1;if(q.rany>=(pa?2:3)){domy.otevri(q,'pryc');c.zvuk.trisk();ui.hlaska('Prkna povolila.',2.5)}return}}
    if(k.kopni?.(z))return;
    if(c.zasah(s)<Z.dosah){c.zvuk.narazDo();nep.hluk(6)}}
  function vystrel(z){const Z=B.ZBRANE[z],m=c.miri();if(!B.vystrel(b())){c.zvuk.prazdno();zaRana=.35;zacniDobijet();return}
    if(random()<B.zasekSance(b(),z)){b().nabito[z]++;zaRana=1.15;c.zvuk.prazdno();ruka.dobij(1.1);ui.hlaska('Zbraň se zasekla!',1.6);return}opotrebuj(z);
    zaRana=Z.cas;const trh=B.trhnuti(b(),z);ruka.vystrel((z==='brokovnice'?1.3:.7)*(trh<Z.trh?.6:1));c.trhni((random()-.5)*trh*.5,trh);{const ti=z==='pistole'&&b().tlumic>0,ks=z==='kuse';if(!ks)c.zablesk(ti?.15:1);if(ks){c.zvuk.svih(true);c.zvuk.klik()}else if(ti)c.zvuk.tlumeny();else c.zvuk.vystrel(z,1,0);nep.hluk(B.hlukRany(b(),z));if(ti&&!--b().tlumic)ui.hlaska('Tlumič dosloužil.',3)}const h=hracH,roz=B.rozptyl(b(),z,m)*(1+min(1.5,h.rychlost*.35))*(h.telo?.7:1),r=nep.paprsek(c.kam.position,smer(roz),Z.dalka,Z.broky?.10:.015);if(r&&volnaRana(r.q,r.d))dopadla(r,z);if(!b().nabito[z])setTimeout(()=>S()&&!leci&&zacniDobijet(),Z.cas*1000+120)}
  function zacniDobijet(){const z=b()?.ruka;if(!z||dobijim||leci||!B.jdeDobit(b(),z))return false;{const t=B.casDobiti(b(),z);dobijim={z,t};ruka.dobij(t)}c.zvuk.dobij(z);return true}
  function utok(){const z=b().ruka;if(!z||zaRana>0||leci||dobijim||ruka.drzi!==z)return;const Z=B.ZBRANE[z];if(Z.zasobnik){vystrel(z);utocim=false;return}const cas=B.casRany(b(),z);zaRana=cas;ruka.svihni(cas);c.zvuk.svih(z!=='nuz');nep.hluk(Z.hluk);ceka={z,t:cas*Z.zasah}}
  function vezmi(j){const bb=b();if(j&&!bb.zbrane.includes(j))return false;k.vypniStavbu?.();bb.ruka=bb.ruka===j?null:j;dobijim=null;ruka.prerus();ceka=null;ruka.vyber(bb.ruka);c.zvuk.sebrat();return true}
  function dalsiZbran(s){k.vypniStavbu?.();const bb=b(),l=[null,...bb.zbrane];bb.ruka=l[(l.indexOf(bb.ruka)+s+l.length)%l.length];dobijim=null;ruka.prerus();ruka.vyber(bb.ruka)}
  function lec(j){const bb=b(),P=S().pz;if(leci)return false;j=j||(k.nejVec?k.nejVec(S()):B.nejLek(bb));if(!j){ui.hlaska(P?'Teď není co použít.':bb.hp>=B.HP?'Nic ti není.':'Nemáš se čím ošetřit.',2.5);return false}const V=mist(j);if(P&&!B.uzitek(bb,j,S())){ui.hlaska(V.jidlo?'Nemáš hlad.':V.voda?'Nemáš žízeň.':V.bolest?'Ještě působí ty předchozí.':V.hp?'Nic ti není.':'Zatím je nepotřebuješ.',2.5);return false}if(!P&&V.hp&&bb.hp>=B.HP){ui.hlaska('Nic ti není.',2.5);return false}if(V.davka&&!(S().davka>0)){ui.hlaska('Zatím je nepotřebuješ.',2.5);return false}dobijim=null;ruka.prerus();leci={j,t:0,cas:V.cas};c.zvuk.leceni(j);return true}

  // ---------- kámen: hluk jinde, než je hráč ----------
  let kameny=[],zaHod=0;const tvarK=new T.IcosahedronGeometry(.042,1);tvarK.setAttribute('color',new T.BufferAttribute(new Float32Array(tvarK.attributes.position.count*3).fill(.16),3));
  function hod(co){if(zaHod>0||leci)return false;zaHod=1.1;const s=smer(),m=co?vec(co,{value:.6}):new T.Mesh(tvarK,latkaVeci({svit:{value:.5}}));m.position.copy(c.kam.position).addScaledVector(s,.3);m.position.y-=.06;c.svet.add(m);kameny.push({m,co,v:s.multiplyScalar(11.5).add(new T.Vector3(0,2.1,0)),t:0,hit:0});c.zvuk.svih(!!co);return true}
  function letKamenu(dt){for(const k of [...kameny]){k.t+=dt;if(k.t>7||k.lezi&&k.t>k.lezi+3){k.m.removeFromParent();kameny=kameny.filter(q=>q!==k);continue}if(k.lezi)continue;const D=domy.D;for(let i=0;i<3;i++){const h=dt/3,p=k.m.position,x=p.x+k.v.x*h,z=p.z+k.v.z*h;k.v.y-=9.81*h;
      if(D?!domy.vidi(p.x,p.z,x,z):c.mesto.dum(x,z)<.05){k.v.x*=-.28;k.v.z*=-.28;dopad(k,.7);if(k.co)break}else{p.x=x;p.z=z}p.y+=k.v.y*h;const zem=(D?D.y0+domy.n*D.fh:c.mesto.vyska(p.x,p.z))+.035,st=D?zem+D.fh-.35:1e9;if(p.y>st){p.y=st;k.v.y=-abs(k.v.y)*.3}
      if(p.y<zem){p.y=zem;dopad(k,k.hit?.35:1);if(k.co)break;k.v.y*=-.32;k.v.x*=.5;k.v.z*=.5;if(k.v.length()<.9){k.lezi=k.t;break}}}
      k.m.rotation.x+=dt*9}}
  function dopad(k,s){const p=k.m.position,d=p.distanceTo(poz);if(k.co){k.m.removeFromParent();kameny=kameny.filter(q=>q!==k);k.lezi=1;k.v.set(0,0,0);rozbila(p.clone(),k.co);return}if(s>.3&&k.v.length()>1.2)c.zvuk.kamen(s/(1+d*.07),max(-.9,min(.9,-sin(atan2(p.x-poz.x,p.z-poz.z)-c.kde().uhel-PI))));if(!k.hit){k.hit=1;nep.hluk(B.HLUK.kamen,p.x,p.z,p.y)}}

  const rozbila=(p,co)=>k.rozbila?.(p,co);
  // ---------- ukazatele ----------
  function hud(){const bb=b(),z=bb.ruka,Z=B.ZBRANE[z],kl=[Math.ceil(bb.hp),z,B.jakost(bb,z)+B.mody(bb,z).join(),Z?.zasobnik?bb.nabito[z]:'',Z?.zasobnik?B.kolik(bb,Z.naboj):'',(S().pz?['obvaz','lekarnicka']:['obvaz','lekarnicka','konzerva','voda']).reduce((a,j)=>a+B.kolik(bb,j),0)],klic=kl.join('|');
    if(klic!==zmenaHud){zmenaHud=klic;if(z)ruka.uprav(z,B.mody(bb,z));$('#ukZdravi i').style.width=bb.hp+'%';$('#ukZdravi').classList.toggle('malo',bb.hp<=30);$('#ukZdravi b').textContent=Math.ceil(bb.hp);const e=$('#ukZbran');e.hidden=!z;e.dataset.jak=bb.preziti&&z?B.jakost(bb,z):'';if(z){const i=e.querySelector('img');i.src=obrazky[z];i.alt=mist(z).nazev;e.querySelector('b').textContent=Z.zasobnik?`${bb.nabito[z]} / ${B.kolik(bb,Z.naboj)}`:'';e.classList.toggle('malo',!!Z.zasobnik&&!bb.nabito[z])}$('#ukLeky b').textContent=kl[5];$('#terc').classList.toggle('strelna',!!Z?.zasobnik)}
    const o=$('#oko'),p=nep.pozornost;o.style.opacity=p>.04?1:0;o.style.setProperty('--p',p.toFixed(2));o.classList.toggle('vidi',nep.utoci);const v=$('#zraneni');v.style.opacity=max(zran*.9,bb.hp<30?.35+.12*sin(performance.now()*.005):0).toFixed(3);v.style.setProperty('--u',((c.kde().uhel-zraneniU+PI)*180/PI).toFixed(0)+'deg');v.style.setProperty('--s',zran>.05?1:0)}

  const api={nep,ruka,hod,hledani,znovuVyber(){ruka.prerus();dobijim=null;ceka=null;ruka.vyber(b().ruka)},get cile(){return cile},get obrazky(){return obrazky},vezmi,lec,dalsiZbran,ukazNalez,vystav,
    async nacti(){if(await nactiZbrane())ruka.obleci();obrazky=obrazky||nahledy(c.r);const g=await nep.nacti();for(const j of ['sekera','batoh'])g.add(vec(j));const v=ruka.g.visible;ruka.g.visible=true;await c.preloz(g);ruka.g.visible=v},
    start(){const bb=b();ruka.vyber(bb.ruka);zmenaHud='';document.body.classList.add('sBojem');domy.poPatre=n=>{nep.osad(n);vystav(n)};domy.stavy=(D,n)=>b()?.dvere[D.bi+'.'+n]||null;domy.otevreno=(D,n,q,st)=>{const o=b();if(o)(o.dvere[D.bi+'.'+n]||={})[q.id]=st};domy.bylo=(D,n)=>b()?.byl[D.bi+'.'+n];domy.navstiveno=(D,n,l)=>{const o=b();if(o)o.byl[D.bi+'.'+n]=[...l]}},
    hluk:(r)=>nep.hluk(r),vesel(D){nep.vesel(D);zaCil=0},vysel(){nep.vysel();vystavene.clear();zaCil=0},
    utok(v){if(v&&k.stavim?.()){utocim=false;return}utocim=v;if(v)utok()},opotrebuj,
    klavesa(kod){const n=/^(?:Digit|Numpad)([1-4])$/.exec(kod);if(n){const j=B.naKlavese(b(),+n[1]);if(j===undefined)ui.hlaska('Tuhle zbraň nemáš.',2);else vezmi(j||b().ruka);return true}if(kod==='KeyV'){lec();return true}if(kod==='KeyR'){zacniDobijet();return true}return false},
    pevne(){return !!leci},get zanepr(){return !!leci||!!dobijim},
    krok(dt,{sviti,rychlost,telo,beh}){
      const s=S(),bb=b(),ven=c.venku()&&!domy.D;hracH={telo,sviti,rychlost,svetlo:ven?max(.22,min(1,(c.den().v+5)/13)):domy.D?min(1,max(domy.svit(poz.x,poz.y+1.2,poz.z)*2.2+.12,(k.lampa?.()||0)*.75)):.5,trava:ven&&c.mesto.povrch(poz.x,poz.z)==='trava'};
      if(rychlost>.5&&(hracH.kr=(api._kr=(api._kr||0)+dt))>.4){api._kr=0;nep.hluk((telo===2?B.HLUK.leh:telo?B.HLUK.drep:rychlost>3.2?B.HLUK.beh:B.HLUK.chuze)*B.hlukKroku(bb))}
      nep.krok(dt,hracH);if(S()!==s)return;zaRana-=dt;zaZasah-=dt;zaHod-=dt;letKamenu(dt);if(ceka&&(ceka.t-=dt)<0){const z=ceka.z;ceka=null;sekni(z)}if(utocim&&!B.ZBRANE[bb.ruka]?.zasobnik)utok();
      if(dobijim&&(dobijim.t-=dt)<0){B.dobij(bb,dobijim.z);dobijim=null}
      if(leci){leci.t+=dt;ui.drzeni(min(1,leci.t/leci.cas));if(leci.t>=leci.cas){B.pouzijLek(bb,leci.j,s);leci=null;ui.drzeni(null);k.uloz()}}
      zran=max(0,zran-dt*1.3);if((zaRegen-=dt)<0&&bb.hp<35&&!nep.utoci&&!s.pz)bb.hp=min(35,bb.hp+dt*.8);
      if((zaCil-=dt)<0){zaCil=.25;najdiCile()}
      const mi=c.miri();ruka.krok(dt,{rychlost,miri:mi,telo,svetlo:ven?.95:max(.05,hracH.svetlo*.55),slunce:ven?.55:0,baterka:sviti?1:min(.42,(k.lampa?.()||0)*.6),fov:c.kam.fov,zaklad:c.zaklad(),beh:beh&&rychlost>3.4&&!mi,leci:!!leci});hud()},
    popisZbrane:()=>mist(b().ruka)?.nazev,
    zrus(){nep.zrus();ruka.zrus();for(const m of vystavene.values())m.parent?.remove(m);document.body.classList.remove('sBojem');domy.poPatre=()=>{};domy.stavy=()=>null;domy.zvlast=()=>null;domy.otevreno=domy.bylo=domy.navstiveno=null;for(const k of kameny)k.m.removeFromParent();kameny=[];$('#nalez').replaceChildren();$('#oko').style.opacity=$('#zraneni').style.opacity=0;$('#terc').classList.remove('strelna','trefa','konec')}};
  return api}
