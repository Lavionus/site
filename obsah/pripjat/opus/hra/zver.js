// Pripjať, 4. kapitola – zvěř a sběr ve scéně: srny, divočáci a zajíci kolem hráče, stažení úlovku, houby, jablka a heřmánek u stromů. Čísla jsou v zahrada.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as B from '../boj/pravidla.js';
import * as Z from './zahrada.js';
import {pryc} from './tezba.js';
import {Postava,nactiPostavy} from '../boj/postavy.js';
import {tvarVeci,latkaVeci} from '../boj/modely.js';
const {hypot,sin,cos,atan2,min,max,abs,PI,random,exp,round}=Math,uhl=a=>atan2(sin(a),cos(a));
const SKUPIN=2,DALEKO=135,SBER={houby:'Sebrat houby',jablko:'Sebrat jablka',hermanek:'Utrhnout heřmánek'};

// k = {c,ui,stav,uloz,nep(),boj(),nosic(),xp(n),tisk,strana,zraneni(dmg,q)}
export function vytvorZver(k){
  const {c,ui}=k,S=k.stav,mesto=c.mesto,domy=c.domy,poz=c.poz,ko=new T.Group();ko.name='zver';c.svet.add(ko);
  let data=null,l=[],za=12,cas=0,hrac={telo:0,rychlost:0},noc=false,rada=false;
  const venku=()=>!domy.D&&!c.strecha?.()&&!c.vSkole(poz.x,poz.z),smi=(x,z)=>mesto.dum(x,z)>.9&&mesto.smiVen(x,z)&&mesto.vodaV(x,z)>1.2&&!c.vSkole(x,z)&&mesto.volno(x,z,.35);
  const TONY={srna:[1,1,1],divocak:[1,1,1],zajic:[1,1,1]};

  // ---------- příchod ----------
  function novy(typ,x,z,sk){const D=Z.ZVER[typ],q={typ,T:{...D,velikost:1},p:new T.Vector3(x,mesto.vyska(x,z),z),u:random()*6.28,v:0,hp:D.hp,stav:'klid',cinnost:'pase',t:2+random()*6,vim:0,cil:null,sk,n:0,bi:null,plazi:typ==='zajic',post:new Postava(data,typ,{ton:TONY[typ].map(v=>v*(.88+random()*.24)),velikost:.92+random()*.14}),d:99,zaV:random()*.3,ut:0};
    q.post.ko.position.copy(q.p);ko.add(q.post.ko);l.push(q);return q}
  function prijdou(typ,m){m=m||k.nep().misto(52,98);if(!m)return null;typ=typ||Z.druhZvere(mesto.divoko(m[0],m[1]));const sk={x:m[0],z:m[1]},n=1+(random()*Z.ZVER[typ].stado|0),o=[];for(let i=0;i<n;i++)for(let j=0;j<8;j++){const u=random()*6.28,r=i?1.5+random()*4:0,x=m[0]+sin(u)*r,z=m[1]+cos(u)*r;if(smi(x,z)){o.push(novy(typ,x,z,sk));break}}return o}
  function zrusJedno(q){q.post.zrus();l=l.filter(w=>w!==q)}

  // ---------- smysly ----------
  const volnaCesta=(x0,z0,x1,z1)=>{const d=hypot(x1-x0,z1-z0);for(let t=2;t<d-1;t+=2)if(mesto.dum(x0+(x1-x0)*t/d,z0+(z1-z0)*t/d)<0)return false;return !mesto.clona?.(x0,z0,x1,z1,1.2)};
  // uteče od bodu x,z i s ostatními ze skupiny
  function splasi(q,x,z,jak=1){if(q.mrtev)return;for(const w of l)if(w.sk===q.sk&&!w.mrtev&&(w===q||hypot(w.p.x-q.p.x,w.p.z-q.p.z)<16)){if(w.stav==='utok')continue;if(w.stav!=='utek')w.pauza=w===q?0:random()*.35;w.stav='utek';w.t=(7+random()*6)*jak;w.od=[x,z];w.zaS=0}}
  function zautoc(q){q.stav='utok';q.t=4.5;q.ut=0;k.zvuk('vrceni',q)}
  function vnima(q){const d=q.d,Zv=q.T,r=Z.vsimne(Zv,{...hrac,noc});
    if(q.typ==='divocak'&&q.stav!=='utek'&&d<(hrac.telo?4.5:7)&&volnaCesta(q.p.x,q.p.z,poz.x,poz.z)){zautoc(q);return}
    if(d<r&&volnaCesta(q.p.x,q.p.z,poz.x,poz.z)){q.vim=min(1,q.vim+(1.15-d/r)*.34);if(q.stav==='klid'&&q.vim>.3){q.stav='podezreni';q.t=2+random()*2}if(q.vim>=1||d<r*.32)splasi(q,poz.x,poz.z)}else q.vim=max(0,q.vim-.05);
    for(const w of k.nep().seznam)if(!w.mrtev&&w.bi==null&&hypot(w.p.x-q.p.x,w.p.z-q.p.z)<(w.stav==='klid'?7:11)){if(q.typ!=='divocak'||random()<.3)splasi(q,w.p.x,w.p.z,.7);break}}
  function hluk(r,x=poz.x,z=poz.z){if(r<7)return;const um=S()?.boj.um.includes('lovec')?.7:1;for(const q of l){if(q.mrtev||q.stav==='utek')continue;const d=hypot(q.p.x-x,q.p.z-z),R=r*q.T.sluch*um;if(d<R*.62)splasi(q,x,z);else if(d<R&&q.stav==='klid'){q.stav='podezreni';q.t=2+random()*2;q.vim=max(q.vim,.35)}}}

  // ---------- pohyb ----------
  // směr, kterým se dá běžet: nejbližší k žádanému, kde chvíli nic nestojí
  function smer(q,u,dal=7){for(const o of [0,.45,-.45,.9,-.9,1.4,-1.4,2.1,-2.1,2.8]){const a=u+o;let ok=true;for(const t of [1.5,3.5,dal])if(!smi(q.p.x+sin(a)*t,q.p.z+cos(a)*t)){ok=false;break}if(ok)return a}return u+PI}
  function krokZvirete(q,dt){const D=q.T;q.d=hypot(q.p.x-poz.x,q.p.z-poz.z);if((q.zaV-=dt)<0){q.zaV=.22+random()*.08;if(q.stav!=='utok')vnima(q)}q.t-=dt;let cv=0,poza='chod';
    if(q.pauza>0){q.pauza-=dt;poza='rozhled'}
    else if(q.stav==='klid'){if(q.cinnost==='pase'){poza='mir';if(q.t<0){q.t=2+random()*4;if(random()<.6){q.cinnost='jde';const u=random()*6.28,r=2+random()*6;q.cil=[q.sk.x+sin(u)*r,q.sk.z+cos(u)*r];if(!smi(...q.cil))q.cil=null}else q.cinnost='kouka'}}
      else if(q.cinnost==='kouka'){poza='rozhled';if(q.t<0){q.cinnost='pase';q.t=4+random()*7}}
      else{const e=q.cil?hypot(q.cil[0]-q.p.x,q.cil[1]-q.p.z):0;if(e<.5||q.t<-8){q.cinnost='pase';q.t=4+random()*7}else{cv=D.chuze;q.cu=atan2(q.cil[0]-q.p.x,q.cil[1]-q.p.z)}}}
    else if(q.stav==='podezreni'){poza='rozhled';q.cu=atan2(poz.x-q.p.x,poz.z-q.p.z);if(q.t<0){if(q.vim<.3){q.stav='klid';q.cinnost='pase';q.t=3}else q.t=.8}}
    else if(q.stav==='utek'){cv=D.rychlost*(.85+.15*sin(cas*2+q.u));if((q.zaS=(q.zaS||0)-dt)<0){q.zaS=.35+random()*.3;q.cu=smer(q,atan2(q.p.x-q.od[0],q.p.z-q.od[1])+(random()-.5)*(q.typ==='zajic'?1.5:.5))}if(q.t<0){q.stav='klid';q.cinnost='kouka';q.t=4;q.vim=.2;q.sk.x=q.p.x;q.sk.z=q.p.z}}
    else if(q.stav==='utok'){ // výpad: rozběh přímo na hráče, po ráně proběhne dál a uteče
      cv=D.rychlost;if(!q.minul)q.cu=atan2(poz.x-q.p.x,poz.z-q.p.z);if(q.d<1.35&&!q.minul&&abs(q.p.y-poz.y)<1.1){q.minul=1;q.t=min(q.t,1.1);q.ut=.35;k.zraneni(D.dmg,q)}if(q.t<0){q.minul=0;if(random()<.35&&q.d<14){q.t=4}else{q.stav='klid';splasi(q,poz.x,poz.z)}}}
    q.ut=max(0,q.ut-dt);q.v+=(cv-q.v)*(1-exp(-dt*(cv>q.v?3.2:5)));
    if(q.cu!=null){const o=uhl(q.cu-q.u);q.u+=max(-1,min(1,o))*min(1,dt*(q.v>3?4.2:2.4))*1.4}
    if(q.v>.05){const x0=q.p.x,z0=q.p.z;q.p.x+=sin(q.u)*q.v*dt;q.p.z+=cos(q.u)*q.v*dt;mesto.vytlac(q.p,D.polomer,false);if(mesto.vodaV(q.p.x,q.p.z)<.4||!mesto.smiVen(q.p.x,q.p.z)){q.p.x=x0;q.p.z=z0;q.zaS=0}const s=hypot(q.p.x-x0,q.p.z-z0)/max(1e-4,q.v*dt);if(s<.4){q.zaS=0;q.cil=null;if(q.stav==='klid'){q.cinnost='pase';q.t=3}}
      if(q.v>3&&q.d<26&&(q.zaK=(q.zaK||0)-dt)<0){q.zaK=.24;k.zvuk('krok',q)}}
    for(const w of l)if(w!==q&&!w.mrtev&&w.sk===q.sk){const a=q.p.x-w.p.x,b=q.p.z-w.p.z,e=hypot(a,b),m=D.polomer*2.4;if(e<m&&e>.01){q.p.x+=a/e*(m-e)*dt*3;q.p.z+=b/e*(m-e)*dt*3}}
    q.p.y+=(mesto.vyska(q.p.x,q.p.z)-q.p.y)*(1-exp(-dt*14));q.post.hybej(dt,{rychlost:q.v,poza,utok:q.ut>0?q.ut/.35:null})}

  // ---------- zásahy ---------- stejné rozhraní jako nepratele.js
  function paprsek(oX,s,dal,sir=0){let nej=null,m=dal;const v=new T.Vector3();for(const q of l){if(q.mrtev||!q.post.ko.visible)continue;const f=[sin(q.u),cos(q.u)],kou=(z,y,r,hlava)=>{v.set(q.p.x+f[0]*z,q.p.y+y,q.p.z+f[1]*z).sub(oX);const t=v.dot(s);if(t<0||t>m+r)return;const e=v.lengthSq()-t*t,R=r+sir+(hlava?.01:max(0,.08-t*.03));if(e>R*R)return;const d=max(0,t-Math.sqrt(R*R-e));if(d<m){m=d;nej={q,d,hlava,noha:false}}};for(const [z,y,r] of q.T.telo)kou(z,y,r,false);kou(...(q.stav==='klid'&&q.cinnost==='pase'&&q.typ==='srna'?[.62,.32,.11]:q.T.hlava),true)}return nej}
  function uTela(u,dosah,mez){let nej=null,m=dosah+.25;for(const q of l){if(q.mrtev||abs(q.p.y-poz.y)>1.1)continue;const x=q.p.x-poz.x,z=q.p.z-poz.z,d=max(0,hypot(x,z)-q.T.polomer*.6);if(d<m&&abs(uhl(atan2(x,z)-u-PI))<mez){m=d;nej={q,d,hlava:false}}}return nej}
  function zran(q,dmg){if(q.mrtev)return false;q.hp-=dmg;q.post.zasah.value=1;if(q.hp<=0){q.mrtev=.001;q.stav='mrtvy';q.v=0;k.zvuk('pad',q);k.xp(q.T.xp);splasi({...q,mrtev:0},poz.x,poz.z);return true}
    k.zvuk('knuceni',q);if(q.typ==='divocak'&&q.d<16&&random()<.75){q.minul=0;zautoc(q);q.pauza=0}else splasi(q,poz.x,poz.z,1.3);return false}

  // ---------- sběr u stromů ----------
  const MAX=26,mesh={},Mx=new T.Matrix4(),Q=new T.Quaternion(),E=new T.Euler(),V=new T.Vector3(),W=new T.Vector3(1,1,1);let roste=[],kdeS=[1e9,0],zaS=0;
  for(const j of Object.keys(SBER)){const m=new T.InstancedMesh(tvarVeci(j),latkaVeci({svit:{value:.85}}),MAX);m.count=0;m.receiveShadow=true;m.renderOrder=1;m.frustumCulled=false;m.name='sber_'+j;mesh[j]=m;ko.add(m)}
  function obnovSber(){const s=S();kdeS=[poz.x,poz.z];roste=[];for(const q of mesto.porost.stromy(poz.x,poz.z,42)){if(pryc(s,`t_${round(q[0]*10)}_${round(q[1]*10)}`))continue;const o=Z.sber(s,q[0],q[1],mesto.divoko(q[0],q[1]));if(o&&mesto.dum(o.x,o.z)>.3&&mesto.vodaV(o.x,o.z)>1){o.y=mesto.vyska(o.x,o.z);roste.push(o)}}
    for(const [j,m] of Object.entries(mesh)){const a=roste.filter(o=>o.co===j).sort((u,w)=>hypot(u.x-poz.x,u.z-poz.z)-hypot(w.x-poz.x,w.z-poz.z)).slice(0,MAX);m.count=a.length;m.visible=a.length>0;a.forEach((o,i)=>m.setMatrixAt(i,Mx.compose(V.set(o.x,o.y-.004,o.z),Q.setFromEuler(E.set(0,o.u,0)),W.setScalar(j==='houby'?1.9+.4*sin(o.u*3):j==='hermanek'?2.1:1.5))));m.instanceMatrix.needsUpdate=true}}

  return {prijdou,hluk,paprsek,uTela,zran,obnovSber,patri:q=>l.includes(q),get seznam(){return l},get roste(){return roste},get data(){return data},
    async nacti(){data=await nactiPostavy('zver');const g=new T.Group();for(const j of ['srna'])g.add(new Postava(data,j).ko);for(const j of Object.keys(mesh))g.add(new T.InstancedMesh(mesh[j].geometry,mesh[j].material,1));return g},
    cile(o){if(!venku())return;for(const [i,q] of l.entries()){if(!(q.mrtev>1)||q.stazeno||hypot(q.p.x-poz.x,q.p.z-poz.z)>3.6)continue;let t=0;const v=max(.25,q.T.polomer);o['k_'+i+q.typ]={p:[q.p.x,q.p.y+v*.5,q.p.z],vys:[q.p.y+.02,q.p.y+v*1.4+.1],dosah:2.6,doba:(q.typ==='zajic'?1.4:2.8)*B.rychleHleda(S().boj),popis:()=>q.stazeno?null:'Stáhnout úlovek',drzet:()=>true,akce(){},toc(dt){if((t-=dt)<0){t=.4;c.zvuk.hrabani();k.nep().hluk(5)}},
        hotovo(){const s=S(),r=Z.stahni(s,q.typ);q.stazeno=1;k.boj().ukazNalez(r.nalez,[]);if(r.zbylo.length){k.nosic().polozZbytek(r.zbylo,{x:q.p.x+.5,y:q.p.y,z:q.p.z,bi:null,n:0});ui.hlaska('Víc neuneseš. Zbytek leží na zemi.',3)}else if(!rada&&Z.cimStahnout(s.boj)<1){rada=true;ui.hlaska('Nožem by toho z úlovku bylo víc.',4)}zrusJedno(q);k.uloz()}}}
      for(const w of roste){if(hypot(w.x-poz.x,w.z-poz.z)>3.2)continue;o[w.id]={p:[w.x,w.y+.1,w.z],vys:[w.y,w.y+.35],dosah:2.5,popis:()=>S().pz.tez[w.id]===0?null:SBER[w.co],akce(){const n=Z.utrhni(S(),w);if(!n){ui.hlaska('Víc neuneseš.',2);return}c.zvuk.hrabani();k.nep().hluk(4);k.boj().ukazNalez([[w.co,n]],[]);k.xp(2);obnovSber();k.uloz()}}}},
    krok(dt,h,jeNoc){const v=venku();ko.visible=v;if(!v||!data)return;cas+=dt;hrac=h;noc=jeNoc;
      if((zaS-=dt)<0){zaS=.7;if(hypot(poz.x-kdeS[0],poz.z-kdeS[1])>7)obnovSber()}
      if((za-=dt)<0){za=9+random()*10;const zivi=new Set(l.filter(q=>!q.mrtev).map(q=>q.sk)).size;if(zivi<SKUPIN&&!k.vlna()&&random()<(noc?.45:.8))prijdou()}
      for(const q of [...l]){if(q.mrtev){q.mrtev+=dt;q.d=hypot(q.p.x-poz.x,q.p.z-poz.z);if(q.mrtev>420||q.d>DALEKO){zrusJedno(q);continue}q.post.ko.position.copy(q.p);if(q.mrtev<2.5)q.post.hybej(dt,{poza:'mrtvy'});q.post.podrobne(q.d);continue}
        krokZvirete(q,dt);if(q.d>DALEKO){zrusJedno(q);continue}const K=q.post.ko;K.position.copy(q.p);K.rotation.y=q.u;K.visible=q.d<DALEKO-10;q.post.podrobne(q.d*(q.typ==='zajic'?1.6:.8))}},
    // ulovený zajíc v oku
    zajicVOku(){if(!data)return null;const p=new Postava(data,'zajic');p.hybej(.01,{poza:'mrtvy'});for(let i=0;i<30;i++)p.hybej(.05,{poza:'mrtvy'});return p},
    zrus(){for(const q of [...l])q.post.zrus();l=[];c.svet.remove(ko);for(const m of Object.values(mesh))m.dispose()}}}
