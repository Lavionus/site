// Pripjať, 4. kapitola – obchodník Hryhorij ve scéně: stojí v obchodním domě na náměstí, prodává, vykupuje a zadává práci. Ceny a úkoly jsou v obchod.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as O from './obchod.js';
import {VECI,kolik} from '../boj/pravidla.js';
import {nactiPostavy,Postava} from '../boj/postavy.js';
import {vec,latkaVeci} from '../boj/modely.js';
import {Dily} from '../mesto/latky.js';
import {volneMisto} from './vera.js';
import {POSTA} from './vera.js';
const {hypot,sin,cos,atan2,abs,min,max,exp,round}=Math,uhl=a=>atan2(sin(a),cos(a)),OB=O.OBCHOD;

// k = {c,ui,stav,uloz,nep(),boj(),nosic(),xp(n),druh()}
export function vytvorObchodnika(k){
  const {c,ui}=k,S=k.stav,domy=c.domy,mesto=c.mesto,poz=c.poz;let post=null,kde=null,pult=null,zaSvit=0,zrusena=false,kopec=null,balik=null,zaVen=0,kopu=0;
  const svB={value:.2},ob=()=>S().pz.obchod,ukol=()=>ob().ukol,otevreno=()=>O.otevreno(S().hodina);
  function tvarPultu(){const d=new Dily();d.box(1.7,.05,.62,0x7a5c38,0,.93,0);for(let i=0;i<8;i++)d.box(.205,.86,.03,[0x86683c,0x72552f,0x91723f][i%3],-.735+i*.21,.47,.27);for(const x of [-.78,.78])d.box(.06,.9,.5,0x5b4227,x,.46,0);d.box(.34,.2,.24,0x59452a,.52,1.055,-.05,.2).box(.30,.012,.21,0xb9b3a0,-.42,.962,.05,-.3).box(.16,.10,.12,0x4c5a3a,.05,1.005,-.08,.5);d.tyc([-.02,.955,.12],[-.02,1.17,.12],.034,0x8a8f84,12).tyc([.12,.955,.17],[.12,1.09,.17],.045,0xa8632c,12);return d.hotovo()}
  async function nacti(){const data=await nactiPostavy();if(zrusena)return;post=new Postava(data,'clovek',{ton:[.92,.80,.62],zivy:true,velikost:1.03});post.ko.visible=false;c.svet.add(post.ko);pult=new T.Group();pult.svit={value:.5};const m=new T.Mesh(tvarPultu(),latkaVeci({svit:pult.svit}));m.castShadow=m.receiveShadow=true;m.renderOrder=1;pult.add(m);pult.visible=false;c.svet.add(pult)}
  const skryj=()=>{if(post)post.ko.visible=pult.visible=false};
  function obnov(){kde=null;obnovBalik();const D=domy.D;if(!post||!D||D.bi!==OB.bi||!otevreno()){skryj();return}const [x,z]=OB.misto,q=volneMisto(domy,OB.n,x,z,{od:0,rezerva:3})||volneMisto(domy,OB.n,x,z);if(!q)return;kde={x:q[0],z:q[1],n:OB.n,y:D.y0+OB.n*D.fh,u:0};
    // pult natočit do nejvolnějšího směru, za ním stojí obchodník
    const [a,b]=D.mistni(kde.x,kde.z),s=domy.sit(OB.n);let nej=0,m=-1;for(let i=0;i<8;i++){const u=i*Math.PI/4;let t=.4;while(t<7&&!s.V[s.i(a+sin(u)*t,b+cos(u)*t)])t+=.2;if(t>m){m=t;nej=u}}const [vx,vz]=D.svet(a+sin(nej),b+cos(nej));kde.u=kde.u0=atan2(vx-kde.x,vz-kde.z);post.ko.position.set(kde.x,kde.y,kde.z);pult.position.set(kde.x+sin(kde.u)*.72,kde.y,kde.z+cos(kde.u)*.72);pult.rotation.y=kde.u;zaSvit=0}

  // ---------- okno obchodu ----------
  function otevri(zal){const s=S(),o=ob();o.potkal=true;c.zvuk.papir();const co=()=>({
      zal,nabidka:Object.entries(O.nabidkaObchodu(s)),rubly:kolik(s.boj,'rubly'),cena:(j,w)=>O.cena(s,j,w),po:O.PO,jdeProdat:j=>O.jdeProdat(s,j),jakost:j=>O.jakostZbozi(s,j),ukol:o.ukol,jdeOdevzdat:O.jdeOdevzdat(s),nabidkaU:o.ukol?[]:ukoly(),
      kup(j){const v=O.kup(s,j);if(v==='ok'){c.zvuk.mince();if(VECI[j].druh==='zbran')k.boj().znovuVyber();k.uloz()}else{c.zvuk.nejde();ui.hlaska({neni:'Tohle už nemám.',penize:'Na tohle nemáš dost rublů.',mas:'Stejně dobrou už máš.',vaha:'Víc neuneseš.'}[v],2.5)}},
      prodej(j){if(O.prodej(s,j)){c.zvuk.mince();if(VECI[j].druh==='zbran')k.boj().znovuVyber();k.uloz()}else c.zvuk.nejde()},
      prijmi(u){if(!O.prijmi(s,u))return;c.zvuk.papir();zacni();k.uloz();ui.hlaska('Cíl máš označený na mapě.',4)},
      zahod(){O.zahod(s);obnovBalik();k.uloz()},
      odevzdej(){const r=O.odevzdej(s);if(!r)return;c.zvuk.mince();k.xp(r.xp);k.boj().ukazNalez([['rubly',r.rub],r.vec],[],true);obnovBalik();k.uloz()}});
    ui.obchod(s,co,{obrazky:k.boj().obrazky})}
  const cil={dosah:2.9,uhel:.55,popis:()=>otevreno()?O.jdeOdevzdat(S())?'Odevzdat práci':'Obchodovat':null,akce(){otevri(O.jdeOdevzdat(S())||ob().ukol?'ukoly':'koupit')}};

  // ---------- úkoly ----------
  // cíle: domy, do kterých se dá vejít, 60–420 m od obchodu; pořadí podle semínka a dne
  function domyU(){const s=S(),o=[],hs=bi=>{const v=sin(bi*12.9898+s.boj.seme*.001+O.kolo(s.pz.den)*78.233)*43758.5;return v-Math.floor(v)},l=domy.stredy.map((d,bi)=>d&&{bi,x:d.x,z:d.z,d:hypot(d.x-OB.misto[0],d.z-OB.misto[1])}).filter(d=>d&&d.d>60&&d.d<420&&d.bi!==OB.bi&&d.bi!==POSTA.bi&&d.bi!==s.pz.domov?.bi).sort((a,b)=>hs(a.bi)-hs(b.bi));for(const d of l){if(o.length>=5)break;if(domy.plan(d.bi)?.vchody.length)o.push({bi:d.bi,x:round(d.x),z:round(d.z)})}return o}
  function venku(R){for(let i=0;i<60;i++){const u=R()*6.283,r=60+R()*230,x=OB.misto[0]+sin(u)*r,z=OB.misto[1]+cos(u)*r;if(mesto.povrch(x,z)==='trava'&&mesto.dum(x,z)>3&&mesto.vodaV(x,z)>3&&mesto.smiVen(x,z)&&mesto.volno(x,z,.8)&&!c.vSkole(x,z)&&hypot(x-6,z)>40)return [round(x*10)/10,round(z*10)/10]}return null}
  const ukoly=()=>O.nabidkaUkolu(S(),domyU(),venku);
  function zacni(){const u=ukol(),b=S().boj;if(u?.typ==='vycisti'){b.mrtvi=b.mrtvi.filter(id=>!id.startsWith(u.bi+'.'))}if(u?.bi!=null)for(const id of Object.keys(b.prohledane))if(id.startsWith(u.bi+'.'))delete b.prohledane[id];obnovBalik()}
  function splneno(){c.zvuk.urovenVys();ui.hlaska('Hotovo. Odměna čeká u Hryhorije.',5);obnovBalik();k.uloz()}
  // zásilka v domě a hrouda nad zakopanou bednou
  function obnovBalik(){for(const m of [balik,kopec])m?.removeFromParent();balik=kopec=null;const u=ukol();if(!u||u.stav!=='jde')return;const D=domy.D;
    if(u.typ==='zasilka'&&D?.bi===u.bi){if(!u.p){const n=D.patra>1?1+(u.st+u.bi)%min(3,D.patra-1):0,l=D.mist.filter(m=>D.dosah(n).has(m.id)&&m.typ!=='schody'),m=l[(u.bi*7+u.st*3)%l.length],[x,z]=D.svet((m.cis.a0+m.cis.a1)/2,(m.cis.b0+m.cis.b1)/2),q=volneMisto(domy,n,x,z);if(!q)return;u.p={x:q[0],y:D.y0+n*D.fh,z:q[1],n}}
      balik=vec('truhla',svB);balik.scale.set(.55,.55,.55);balik.position.set(u.p.x,u.p.y+.004,u.p.z);balik.rotation.y=u.bi;c.svet.add(balik)}
    if(u.typ==='vykopat'){const d=new Dily(),g=new T.SphereGeometry(.62,18,7,0,6.2832,0,1.5708),A=g.attributes.position;for(let i=0;i<A.count;i++){const x=A.getX(i),z=A.getZ(i);A.setXYZ(i,x*(1+.10*sin(z*9)),max(0,A.getY(i)*.24+.03*sin(x*17+z*11)),z*(1+.12*cos(x*8)))}g.computeVertexNormals();d.pridej(g,0x4a3a26).box(.05,.72,.05,0x86683c,.34,.34,.1,0,.05,.12).box(.34,.05,.03,0x9a8058,.34,.60,.1,0,0,.08);kopec=new T.Mesh(d.hotovo(),latkaVeci({svit:{value:.85}}));kopec.position.set(u.x,mesto.vyska(u.x,u.z)-.01,u.z);kopec.castShadow=kopec.receiveShadow=true;kopec.renderOrder=1;c.svet.add(kopec)}}
  const nastroj=()=>{const b=S().boj;return b.zbrane.includes('lopata')?5:b.zbrane.includes('krumpac')?8:b.zbrane.includes('sekerka')?11:17};

  return {nacti,obnov,skryj,zacni,otevreno,get kde(){return kde},get postava(){return post},
    // obyvatelé domu, který má hráč vyčistit
    osazeni(bi,n){const u=ukol();if(u?.typ!=='vycisti'||u.bi!==bi||u.stav!=='jde')return null;const pa=domy.D?.patra||1,na=Math.ceil(u.m/min(2,pa))+1;return n<min(2,pa)?Array.from({length:na},()=>k.druh()):[]},
    zabit(q){const u=ukol();if(u?.typ==='vycisti'&&u.stav==='jde'&&(q.bi===u.bi||domy.D?.bi===u.bi)){if(O.postup(S(),'vycisti'))splneno();else ui.hlaska('Ještě jich tu zbývá:',2.5,String(u.m-u.n))}},
    cile(o){const u=ukol();if(kde&&domy.n===kde.n&&domy.D&&hypot(kde.x-poz.x,kde.z-poz.z)<4.5){cil.p=[kde.x,kde.y+1.4,kde.z];cil.vys=[kde.y+.6,kde.y+1.85];o.obchodnik=cil}if(!u||u.stav!=='jde')return;
      if(balik&&u.p&&domy.D?.bi===u.bi&&domy.n===u.p.n&&hypot(u.p.x-poz.x,u.p.z-poz.z)<4&&(hypot(u.p.x-poz.x,u.p.z-poz.z)<.6||domy.vidi(poz.x,poz.z,u.p.x,u.p.z)))o.zasilka={p:[u.p.x,u.p.y+.15,u.p.z],vys:[u.p.y,u.p.y+.45],dosah:2.4,popis:()=>ukol()===u&&u.stav==='jde'?'Vzít zásilku':null,akce(){if(O.postup(S(),'zasilka')){c.zvuk.sebrat();splneno()}}};
      if(kopec&&!domy.D&&hypot(u.x-poz.x,u.z-poz.z)<5){const y=mesto.vyska(u.x,u.z);o.kopec={p:[u.x,y+.1,u.z],vys:[y,y+.8],dosah:2.8,doba:nastroj(),popis:()=>ukol()===u&&u.stav==='jde'?'Vykopat bednu':null,drzet:()=>true,akce(){},toc(dt){if((kopu-=dt)<0){kopu=.62;c.zvuk.kopani();k.nep().hluk(20);k.chips?.(u.x,y+.1,u.z,'zem',5)}},hotovo(){if(O.postup(S(),'vykopat')){c.zvuk.trisk();k.nep().prijdi(k.druh(),1+(u.st>>1),18,34,true);splneno()}}}}},
    znacky(){const o=[],s=S(),u=ukol();if(ob().potkal||s.pz.slysel.includes('t13'))o.push({x:OB.misto[0],z:OB.misto[1],znak:'🛒'});if(u&&u.x!=null&&u.stav==='jde')o.push({x:u.x,z:u.z,znak:'🎯'});return o},
    // zavřeno: ven s každým
    zavirame(){return domy.D?.bi===OB.bi&&!otevreno()},
    krok(dt){const D=domy.D;if(kde&&!otevreno()){kde=null;skryj()}else if(!kde&&D?.bi===OB.bi&&otevreno()&&post)obnov();if(balik){const u=ukol();balik.visible=domy.D?.bi===u?.bi&&abs((u?.p?.n??9)-domy.n)<2;if(balik.visible&&u.p.n===domy.n&&(zaSvit-=dt)<0){zaSvit=.4;svB.value=min(.8,domy.svit(u.p.x,u.p.y+.3,u.p.z)*1.1+.05)}}if(!kde||!D)return skryj();const v=!!D.patraV.get(kde.n)?.ko?.visible&&abs(kde.n-domy.n)<2;post.ko.visible=pult.visible=v;if(!v)return;
      const dx=poz.x-kde.x,dz=poz.z-kde.z,d=hypot(dx,dz);post.podrobne(d);const ch=d<7&&domy.n===kde.n?kde.u0+max(-.7,min(.7,uhl(atan2(dx,dz)-kde.u0))):kde.u0;kde.u+=uhl(ch-kde.u)*(1-exp(-dt*2.4));post.ko.rotation.y=kde.u;post.pohled=d<8&&domy.n===kde.n?max(-.9,min(.9,uhl(atan2(dx,dz)-kde.u))):0;
      if((zaSvit-=dt)<0){zaSvit=.3;kde.sv=domy.n===kde.n?min(1.1,domy.svit(kde.x,kde.y+1,kde.z)*1.4+.12):.2}post.svit.value+=(kde.sv-post.svit.value)*(1-exp(-dt*6));pult.svit.value=post.svit.value*.75;post.hybej(dt,{strazi:.5});
      if(domy.n===kde.n){const px=pult.position.x,pz=pult.position.z,R=.78;for(const [x,z,r] of [[kde.x,kde.z,.62],[px+cos(kde.u0)*.5,pz-sin(kde.u0)*.5,R*.72],[px-cos(kde.u0)*.5,pz+sin(kde.u0)*.5,R*.72]]){const e=poz.x-x,f=poz.z-z,h=hypot(e,f);if(h<r&&h>.01){const [a,b]=D.mistni(x+e/h*r,z+f/h*r),p={a,b};domy.patroP(domy.n).vytlac(p);[poz.x,poz.z]=D.svet(p.a,p.b)}}}},
    zrus(){zrusena=true;post?.zrus();pult?.removeFromParent();balik?.removeFromParent();kopec?.removeFromParent();post=pult=balik=kopec=null;kde=null}}}
