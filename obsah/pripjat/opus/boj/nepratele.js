// Pripjať (Opus 5.6) – protivníci ve scéně: kdo kde je, co vidí a slyší, kudy jde a kdy útočí. Čísla jsou v pravidla.js, vzhled v postavy.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import {TYPY,zrak,slysi,trefa,osazeni,idNpc,koristNpc,rychlostM} from './pravidla.js';
import {nactiPostavy,Postava} from './postavy.js';
import {vyskaV,schodiste,KROK} from '../domy/plan.js';
import {ZEM as DNO} from '../hra/bloky.js';

const {sin,cos,atan2,hypot,min,max,abs,PI,exp,random}=Math,uhl=a=>atan2(sin(a),cos(a));
const TONY_M=[[1,1,1],[.55,.62,.78],[1.25,1.15,.85],[.8,1,.72],[.45,.42,.42],[1.5,1.45,1.35]];
const TONY=[[1,1,1],[.8,.72,.62],[.75,.85,.95],[1.1,.95,.75]];

// o = {c (main), boj():stav výpravy, obt():obtížnost, hrac():{telo,sviti,rychlost}, zasah(dmg,n,x,z), hlasUtok(n)}
// Přežití navíc: mrtvi {tempo(), osazeni(D,n,plocha), venku(dt), vchod(p) → 'cekej'|'dovnitr', dvere(q,w) → true = povolily, zabit(q), vliv() → {zrak,sluch} podle počasí, krik(q),
// stavba() → bloky hráče (hra/stavba.js) nebo null, vlna() = krvavá noc: všichni vědí, kde hráč je, ranaBloku(q,klíč) = buch do bloku}
export function vytvorNepratele(o){
  const {c}=o,mesto=c.mesto,domy=c.domy,poz=c.poz,ko=new T.Group();ko.name='nepratele';c.svet.add(ko);
  const M=o.mrtvi||null;let data=null,l=[],zaV=20,cas=0,vlnaH=null,vlnaK='',prijdou=[],klidDo=0,zakaz=false,zaPsa=0,pozor=0,utoci=false;
  const novy=(typ,x,y,z,{bi=null,n=0,id=null}={})=>{const Ty={...TYPY[typ]},q={typ,T:Ty,zaklad:Ty.rychlost,tempo:.86+random()*.34,zaSten:2+random()*9,dmgN:0,p:new T.Vector3(x,y,z),u:random()*6.28,hp:Ty.hp,stav:'klid',vim:0,bi,n,id,za:random()*.3,cekej:random()*4,ut:0,pauza:0,v:0,cil:null,vlna:null,naposled:null,hled:0,mrtev:0};
    if(Ty.mrtvak)Ty.rychlost=rychlostM(q.zaklad,q.tempo,M?.tempo());q.post=new Postava(data,typ==='chodec'&&random()<.35?'mrtvacka':typ==='bezec'&&random()<.4?'mrtvak':Ty.postava,{zbran:Ty.zbran,mrtvak:!!Ty.mrtvak,velikost:(Ty.velikost||1)*(Ty.mrtvak?.95+random()*.09:1),ton:Ty.mrtvak?typ==='obr'?[3.1,3.1,2.9]:typ==='krikloun'?[3.6,3.5,3.3]:TONY_M[random()*TONY_M.length|0]:Ty.postava==='pes'?[[1,1,1],[.7,.62,.55],[1.25,1.1,.95]][random()*3|0]:TONY[random()*4|0]});ko.add(q.post.ko);q.post.ko.position.copy(q.p);q.post.hybej(.01,{});l.push(q);return q};
  const zrusJednoho=q=>{q.post.zrus();l=l.filter(w=>w!==q)};
  const uvnitr=()=>!!domy.D,tady=q=>uvnitr()?q.bi===domy.D.bi:q.bi==null;

  // ---------- viditelnost ----------
  function volnyPohled(x0,z0,x1,z1,vys=1.6){const d=hypot(x1-x0,z1-z0);for(let t=.6;t<d;){const v=mesto.dum(x0+(x1-x0)*t/d,z0+(z1-z0)*t/d);if(v<-.25)return false;t+=max(.8,v*.9)}return !mesto.clona?.(x0,z0,x1,z1,vys)}
  function vidiHrace(q,d){if(uvnitr()){if(abs(q.p.y-poz.y)>2.3)return false;if(q.n!==domy.n||q.schody)return d<6;return domy.vidi(q.p.x,q.p.z,poz.x,poz.z)}
    if(c.vSkole(poz.x,poz.z))return false;return volnyPohled(q.p.x,q.p.z,poz.x,poz.z)&&(!SB()||SB().pohled({x:q.p.x,y:q.p.y+(q.plazi?.5:1.5),z:q.p.z},{x:poz.x,y:poz.y+(o.hrac().telo?.8:1.4),z:poz.z}))}
  const SB=()=>M?.stavba?.()||null,zemPod=(q,x,z)=>{const s=SB();return s?s.podlaha(x,z,q.p.y):mesto.vyska(x,z)};

  // ---------- chůze ----------
  function jdi(q,x,z,v,dt){ // krok přímo k bodu; vrací zbývající vzdálenost
    const dx=x-q.p.x,dz=z-q.p.z,d=hypot(dx,dz);if(d<.05)return d;const cu=atan2(dx,dz),du=uhl(cu-q.u);q.u+=du*(1-exp(-dt*(v>2.5?8:5)));const r=v*(q.brzda||1)*max(.15,cos(min(1.5,abs(du)))),k=min(d,r*dt),x0=q.p.x,z0=q.p.z;
    if(uvnitr()){const D=domy.D,[a,b]=D.mistni(x0+dx/d*k,z0+dz/d*k),p={a,b};if(!q.schody)domy.patroP(q.n).vytlac(p);const [X,Z]=D.svet(p.a,p.b);q.p.x=X;q.p.z=Z;q.p.y=vyskaV(D,p.a,p.b,q.p.y)}
    else{const p={x:x0+sin(q.u)*k,z:z0+cos(q.u)*k};mesto.vytlac(p,q.typ==='pes'?.25:.3,q.p.y>.4);const sb=SB();if(sb&&sb.vytlac(p,q.p.y,.27,1.4))q.oBlok=.4;if(!mesto.smiVen(p.x,p.z)||mesto.vodaV(p.x,p.z)<-.1||c.vSkole(p.x,p.z)){q.oklika=1.2;q.oklU=q.u+PI*.6}else{q.p.x=p.x;q.p.z=p.z}{const zy=zemPod(q,q.p.x,q.p.z);if(q.p.y-zy>.35){q.vy=(q.vy||0)+9.8*dt;q.p.y=max(zy,q.p.y-q.vy*dt)}else{q.vy=0;q.p.y+=(zy-q.p.y)*(1-exp(-dt*12))}}}
    q.v=hypot(q.p.x-x0,q.p.z-z0)/dt;return d}
  function venku(q,x,z,v,dt){ // obcházení domů: vybere směr s volnou cestou
    if((q.zaS=(q.zaS||0)-dt)<0){q.zaS=.28;const cu=atan2(x-q.p.x,z-q.p.z),dal=hypot(x-q.p.x,z-q.p.z),dl=min(11,dal),vez=!!mesto.clona?.(q.p.x,q.p.z,q.p.x+sin(cu)*dl,q.p.z+cos(cu)*dl,.3);let nej=cu,m=-9;
      // delší vrak obchází pořád stejnou stranou, po chvíli bez úspěchu zkusí druhou
      if(!vez){if((q.obchVolno=(q.obchVolno||0)+1)>3)q.obch=0}else{q.obchVolno=0;if(q.obch&&cas>q.obchDo){q.obch=-q.obch;q.obchDo=cas+9}}for(const o of [0,.45,-.45,.9,-.9,1.4,-1.4,2,-2]){const u=cu+o;let t=.8;const mez=min(9,dal);for(;t<mez;){const w=mesto.dum(q.p.x+sin(u)*t,q.p.z+cos(u)*t);if(w<.35)break;t+=max(.5,w*.7)}const s=min(1,t/mez)*2-abs(o)*.55-abs(uhl(u-(q.smer??u)))*.25-(mesto.clona?.(q.p.x,q.p.z,q.p.x+sin(u)*min(4,dal),q.p.z+cos(u)*min(4,dal),.3)?1.4:0)+(q.obch&&o*q.obch>0?.9:0);if(s>m){m=s;nej=u;if(vez)q.obchN=o}}if(vez&&!q.obch&&q.obchN){q.obch=Math.sign(q.obchN);q.obchDo=cas+9}q.smer=nej}
    if(q.oklika>0){q.oklika-=dt;return jdi(q,q.p.x+sin(q.oklU)*3,q.p.z+cos(q.oklU)*3,v,dt)}
    const r=jdi(q,q.p.x+sin(q.smer)*3,q.p.z+cos(q.smer)*3,v,dt);if(q.v<v*.25){q.stoji=(q.stoji||0)+dt;if(q.stoji>.9){q.stoji=0;q.oklika=1.1;q.oklU=q.u+(random()<.5?1:-1)*1.7}}else q.stoji=0;return hypot(x-q.p.x,z-q.p.z)}
  function poSchodech(q,v,dt){const S=q.schody,p=S.body[0];if(!p){q.n=S.n;q.schody=null;q.vlna=null;return}const [x,z]=domy.D.svet(...p);if(jdi(q,x,z,v*.8,dt)<.22)S.body.shift()}
  function naPatro(q,kam,v,dt){ // dojít ke schodišti a po něm o patro
    const D=domy.D,dolu=kam<q.n,S0=D.mist.filter(m=>m.typ==='schody'&&D.dosah(q.n).has(m.id));if(!S0.length)return false;const [a,b]=D.mistni(q.p.x,q.p.z);if(!q.kSch){let m=1e9;for(const s of S0){const S=s.sch||(s.sch=schodiste(s)),w=S.svet(S.sir*(dolu?.75:.25),KROK*.45),d=hypot(w[0]-a,w[1]-b);if(d<m){m=d;q.kSch={S,w}}}q.kSch.Dm=domy.sit(q.n).vlna(...q.kSch.w)}
    const {S,w,Dm}=q.kSch;if(hypot(w[0]-a,w[1]-b)<.6){const W=[S.sir*.25,S.sir*.75],body=dolu?[[W[1],KROK*.6],[W[1],S.del-KROK*.5],[W[0],S.del-KROK*.5],[W[0],KROK*.4]]:[[W[0],KROK*.6],[W[0],S.del-KROK*.5],[W[1],S.del-KROK*.5],[W[1],KROK*.4]];q.schody={n:kam,body:body.map(p=>S.svet(...p))};q.kSch=null;return true}
    const k=domy.sit(q.n).dal(Dm,a,b);if(!k)return false;const [x,z]=D.svet(...k);jdi(q,x,z,v,dt);return true}
  function domem(q,Dm,v,dt){const D=domy.D,[a,b]=D.mistni(q.p.x,q.p.z),k=domy.sit(q.n).dal(Dm,a,b);if(!k)return false;const [x,z]=D.svet(...k);return jdi(q,x,z,v,dt)>.02||true}
  const kHraci=()=>{const [a,b]=domy.D.mistni(poz.x,poz.z),s=domy.sit(domy.n),k=domy.D.bi+'|'+domy.n+'|'+s.i(a,b)+'|'+(s.verze||0);if(k!==vlnaK||s!==vlnaH?.s){vlnaK=k;vlnaH={s,Dm:s.vlna(a,b,260)}}return vlnaH.Dm};
  function otevriCestu(q,dt){ // maroděr si otevře zavřené dveře, pes ne
    if(q.typ==='pes')return false;const mr=q.T.mrtvak,ZAV=w=>w.stav==='zavrene'||mr&&w.stav==='zabedneno',D=domy.D,[a,b]=D.mistni(q.p.x,q.p.z);if(!q.dvere||!ZAV(q.dvere)){let m=1e9;q.dvere=null;const g=domy.sit(q.n),od=g.vlna(a,b,160),[pa,pb]=D.mistni(poz.x,poz.z);for(const w of domy.patroP(q.n).dvere){if(!ZAV(w))continue;const s=(w.t0+w.t1)/2;for(const o of [.6,-.6]){const e=w.osa==='a'?[s,w.v+o]:[w.v+o,s],i=g.i(...e);if(i<0||od[i]<0)continue;const d=od[i]*g.g+hypot(e[0]-pa,e[1]-pb);if(d<m){m=d;q.dvere=w;q.kDv=e}}}if(!q.dvere||m>60){q.dvere=null;return false}q.dvV=g.vlna(...q.kDv)}   // jen dveře, ke kterým se dostane ze své strany
    if(hypot(q.kDv[0]-a,q.kDv[1]-b)<.6){if(mr){q.v=0;const w=q.dvere,s=(w.t0+w.t1)/2,[x,z]=D.svet(...(w.osa==='a'?[s,w.v]:[w.v,s]));q.u+=uhl(atan2(x-q.p.x,z-q.p.z)-q.u)*(1-exp(-dt*6));q.busi=.3;if((q.otv=(q.otv||0)+dt)>1.35){q.otv=0;q.ranaB=.6;if(q.n===domy.n&&M?.dvere(q,w)){domy.otevri(w,w.stav==='zabedneno'?'pryc':'dokoran');c.zvuk.trisk();q.dvere=null}}return true}
    if((q.otv=(q.otv||0)+dt)>.7){q.otv=0;if(q.n===domy.n){domy.otevri(q.dvere);c.zvuk.dvere()}q.dvere=null}return true}return domem(q,q.dvV,q.T.rychlost*.8,dt)}
  // k hráči přes jeho stavbu: obejít, vylézt o blok výš, nebo se probourat
  function stavbou(q,v,dt){const sb=SB(),F=sb?.cesta();if(!F)return false;const w=F.krok(F.uzel(q.p.x,q.p.z,q.p.y));if(!w)return false;
    if(w.boura){const [bx,,bz]=w.boura.split(',').map(Number),x=bx+.5,z=bz+.5;q.v=0;q.u+=uhl(atan2(x-q.p.x,z-q.p.z)-q.u)*(1-exp(-dt*6));q.busi=.3;if(hypot(x-q.p.x,z-q.p.z)>1.25)jdi(q,x,z,v*.6,dt);if((q.otv=(q.otv||0)+dt)>1.3){q.otv=random()*.25;q.ranaB=.6;M.ranaBloku(q,w.boura)}return true}
    if(w.tady){if(abs(q.p.y-poz.y)<1.2)jdi(q,poz.x,poz.z,v,dt);else q.v=0;return true}
    const y1=DNO+w.k;if(y1>q.p.y+.62){const z1=sb.podlaha(w.x+.5,w.z+.5,y1+.3);if(z1>q.p.y+.45){q.lez={t:0,T:.75+.45*(z1-q.p.y),x0:q.p.x,y0:q.p.y,z0:q.p.z,x1:w.x+.5,y1:z1,z1:w.z+.5};return true}}
    let x=w.x+.5,z=w.z+.5;const e=F.krok(F.uzel(x,z,y1+.05));if(e&&!e.boura&&!e.tady&&e.k===w.k){x=(x+e.x+.5)/2;z=(z+e.z+.5)/2}jdi(q,x,z,v,dt);return true}
  function polez(q,dt){const l=q.lez;l.t=min(1,l.t+dt/l.T*(q.brzda||1));const h=min(1,l.t/.7),s=max(0,(l.t-.5)/.5);q.p.set(l.x0+(l.x1-l.x0)*s,l.y0+(l.y1-l.y0)*h*h*(3-2*h),l.z0+(l.z1-l.z0)*s);q.u+=uhl(atan2(l.x1-l.x0,l.z1-l.z0)-q.u)*(1-exp(-dt*8));q.v=.9;q.vy=0;if(l.t>=1)q.lez=null;return {poza:'mir'}}
  function kNemu(q,v,dt){if(!uvnitr()){if(stavbou(q,v,dt))return true;venku(q,...(q.vidi?[poz.x,poz.z]:q.naposled||[poz.x,poz.z]),v,dt);return true}
    if(q.n!==domy.n)return abs(q.n-domy.n)<3&&naPatro(q,q.n+Math.sign(domy.n-q.n),v,dt);q.kSch=null;return domem(q,kHraci(),v,dt)||otevriCestu(q,dt)}
  function bloudi(q,dt){ // klidná obchůzka
    if((q.cekej-=dt)>0){q.v=0;return q.cekej>1?'rozhled':'chod'}
    if(!uvnitr()){if(!q.cil||hypot(q.cil[0]-q.p.x,q.cil[1]-q.p.z)<2){const u=random()*6.28,r=8+random()*26,x=(random()<.55?poz.x:q.p.x)+sin(u)*r,z=(random()<.55?poz.z:q.p.z)+cos(u)*r;if(q.cil)q.cekej=2+random()*5;q.cil=mesto.dum(x,z)>.8&&mesto.smiVen(x,z)?[x,z]:null;return 'chod'}venku(q,...q.cil,q.T.chuze,dt);return 'chod'}
    const s=domy.sit(q.n);if(!q.vlna||q.vlnaS!==s){const vol=[],[a,b]=domy.D.mistni(q.p.x,q.p.z),Dm=s.vlna(a,b,45);for(let i=0;i<Dm.length;i++)if(Dm[i]>5)vol.push(i);if(!vol.length){q.cekej=6;return 'rozhled'}q.cilB=s.bod(vol[random()*vol.length|0]);q.vlna=s.vlna(...q.cilB,60);q.vlnaS=s}
    const [a,b]=domy.D.mistni(q.p.x,q.p.z);if(hypot(a-q.cilB[0],b-q.cilB[1])<.5||!domem(q,q.vlna,q.T.chuze,dt)){q.vlna=null;q.cekej=2.5+random()*7}return 'chod'}

  const pokles=q=>q.T.mrtvak?q.stav==='utok'?uvnitr()?.03:.05:.12:q.stav==='utok'?.10:.16;   // nemrtví se nevzdávají tak rychle
  // ---------- stavy ----------
  const poplach=q=>{if(q.stav==='utok'||q.mrtev)return;q.stav='utok';q.vim=1;q.kSch=null;q.vlna=null;q.pauza=.35;o.hlas(q,q.typ==='pes'?'stekot':q.T.mrtvak?'rev':'krik');for(const w of l)if(w!==q&&!w.mrtev&&tady(w)&&w.stav!=='utok'&&w.n===q.n&&w.p.distanceTo(q.p)<15){w.vim=max(w.vim,.75);w.stav='podezreni';w.naposled=[poz.x,poz.z]}};
  function mysli(q,dt,h){
    const dx=poz.x-q.p.x,dz=poz.z-q.p.z,d=hypot(dx,dz),k=atan2(dx,dz);q.d=d;
    if((q.za-=dt)<0){q.za=.16+random()*.06;if(q.T.mrtvak){q.T.rychlost=rychlostM(q.zaklad,q.tempo,q.plazi?.42:M?.tempo());const v=M?.vliv?.();if(v){q.T.zrak=TYPY[q.typ].zrak*(uvnitr()?1:v.zrak);q.T.sluch=TYPY[q.typ].sluch*v.sluch}}q.vidi=!zakaz&&d<44&&vidiHrace(q,d);const r=q.vidi?zrak(q.T,{d,uhel:q.stav==='utok'?0:abs(uhl(k-q.u)),telo:h.telo,sviti:h.sviti,svetlo:h.svetlo,trava:h.trava,rychlost:h.rychlost}):0;q.zr=r;if(q.stav==='utok'&&q.vidi&&d<30)q.zr=max(r,1);if(!uvnitr()&&q.T.mrtvak&&!zakaz&&M?.vlna?.())q.zr=max(q.zr,.7);if(q.zr)q.naposled=[poz.x,poz.z]}
    if(q.zr)q.vim=min(1,q.vim+q.zr*dt*(q.stav==='podezreni'||q.stav==='hledani'?1.7:1));else q.vim=max(0,q.vim-dt*pokles(q));
    if(q.stav==='klid'&&q.vim>.32){q.stav='podezreni';q.hled=5;q.cekej=.8;if(q.typ==='pes')o.hlas(q,'vrceni')}
    if(q.vim>=1&&q.stav!=='utok'&&q.stav!=='utek')poplach(q);
    if(q.stav==='utok'&&q.vim<.25){q.stav='hledani';q.hled=9}
    if((q.stav==='podezreni'||q.stav==='hledani')&&(q.hled-=dt)<0&&q.vim<.3){q.stav='klid';q.cekej=1;q.vlna=null;q.cil=null}
  }
  function kNaposled(q,v,dt){if(!q.naposled)return false;if(!uvnitr())return venku(q,...q.naposled,v,dt)>1.5;if(q.n!==domy.n)return kNemu(q,v,dt);const s=domy.sit(q.n),[a,b]=domy.D.mistni(...q.naposled),i=s.i(a,b);if(q.npI!==i||q.npS!==s){q.npI=i;q.npS=s;q.npV=s.vlna(a,b,200)}const [x,y]=domy.D.mistni(q.p.x,q.p.z);return hypot(a-x,b-y)>.8&&domem(q,q.npV,v,dt)}
  function utok(q,dt){
    const Ty=q.T,k=atan2(poz.x-q.p.x,poz.z-q.p.z),dy=abs(q.p.y-poz.y);q.pauza-=dt;
    if(q.typ==='strelec'){ // zastaví, zamíří, vystřelí; po ráně občas uhne
      if(q.vidi&&q.d<Ty.dosah&&dy<2.4&&!(q.uhyb>0)){q.v=0;q.u+=uhl(k-q.u)*(1-exp(-dt*9));if(q.pauza<0){q.ut+=dt;if(q.ut>=Ty.cas*(o.obt()==='klid'?1.5:1)){q.ut=0;q.pauza=Ty.pauza*(.8+random()*.5);if(random()<.4)q.uhyb=.9;const h=o.hrac();o.hlas(q,'vystrel');api.zablesk(q);if(random()<trefa({d:q.d,rychlost:h.rychlost,telo:h.telo,obt:o.obt()}))o.zasah(Ty.dmg,q);else o.mimo(q)}}return {poza:'mir'}}
      q.ut=max(0,q.ut-dt);if(q.uhyb>0){q.uhyb-=dt;const s=q.strana||(q.strana=random()<.5?1:-1);if(q.uhyb<=0)q.strana=0;if(uvnitr()){const u=k+s*1.5,D=domy.D,[a,b]=D.mistni(q.p.x+sin(u)*.5,q.p.z+cos(u)*.5);if(!domy.sit(q.n).V[domy.sit(q.n).i(a,b)])jdi(q,q.p.x+sin(u),q.p.z+cos(u),1.8,dt)}else jdi(q,q.p.x+sin(k+s*1.5)*2,q.p.z+cos(k+s*1.5)*2,2.2,dt);return {poza:'mir'}}
      if(!kNemu(q,Ty.rychlost,dt))q.v=0;return {}}
    if(Ty.krik){ // nadechne se, a když ho nic nepřeruší, zařve a svolá ostatní
      q.krikZa=(q.krikZa??.3)-dt;if(q.rve>0){q.v=0;q.u+=uhl(k-q.u)*(1-exp(-dt*6));if((q.rve-=dt)<=0){q.krikZa=16+random()*8;q.dorval=1.5;o.hlas(q,'jekot');api.hluk(70,q.p.x,q.p.z,q.p.y);for(const w of l)if(w!==q&&!w.mrtev&&tady(w)&&w.p.distanceTo(q.p)<60){w.naposled=[poz.x,poz.z];w.stav='podezreni';w.vim=max(w.vim,.7);w.hled=20;w.cekej=0}M?.krik?.(q)}return {krik:1}}
      if(q.dorval>0){q.dorval-=dt;q.v=0;return {krik:1}}if(q.krikZa<0&&q.vidi&&q.d<20&&q.d>1.6&&!q.plazi){q.rve=1.5;o.hlas(q,'nadech');return {krik:1}}}
    if(q.krouzi>0&&!(q.ut>0)){q.krouzi-=dt;const s=q.strana||(q.strana=random()<.5?1:-1),w=k+PI+s*.7,x=poz.x+sin(w)*2.7,z=poz.z+cos(w)*2.7;if(q.krouzi<=0)q.strana=0;if(uvnitr()){const [a,b]=domy.D.mistni(q.p.x+(x-q.p.x)*.3,q.p.z+(z-q.p.z)*.3),g=domy.sit(q.n);if(!g.V[g.i(a,b)])jdi(q,x,z,3,dt);else q.v=0}else jdi(q,x,z,3.6,dt);return {}} // pes po kousnutí odskočí a krouží
    if(q.ut>0){q.ut+=dt/Ty.cas;q.u+=uhl(k-q.u)*(1-exp(-dt*7));if(q.typ==='pes'&&q.ut<.6&&q.d>.8)jdi(q,poz.x,poz.z,Ty.rychlost*.9,dt);else q.v=0;if(!q.dal&&q.ut>.6){q.dal=1;if(q.d<Ty.dosah*1.12&&dy<1.1&&(q.vidi||q.d<1))o.zasah(Ty.dmg,q);else o.mimo(q)}const u=min(1,q.ut);if(q.ut>=1){q.ut=0;q.pauza=Ty.pauza*(.75+random()*.5);if(q.typ==='pes')q.krouzi=q.pauza}return {utok:u,poza:q.T.mrtvak?'mir':'chod'}}
    if(q.d<(Ty.skok||Ty.dosah*.82)&&dy<1&&(q.vidi||q.d<.9)){q.v=0;q.u+=uhl(k-q.u)*(1-exp(-dt*9));if(q.pauza<0&&(q.typ!=='pes'||cas>zaPsa)){if(q.typ==='pes')zaPsa=cas+.8;q.ut=.01;q.dal=0;o.hlas(q,q.typ==='pes'?'stekot':q.T.mrtvak?'rev':'svih')}else if(q.typ==='pes')q.krouzi=.4;return {}}
    if(!kNemu(q,Ty.rychlost*(o.obt()==='klid'?.86:1),dt)){q.v=0;q.vim-=dt*(q.T.mrtvak?.02:.12)}return q.T.mrtvak&&(q.d<5||q.busi>0)?{poza:'mir',...(q.ranaB>0?{utok:1-q.ranaB/.6}:{})}:{}}
  function prchej(q,dt){q.hled-=dt;if(!uvnitr()){const k=atan2(q.p.x-poz.x,q.p.z-poz.z);venku(q,q.p.x+sin(k)*12,q.p.z+cos(k)*12,q.T.rychlost,dt)}else if(q.n===domy.n){const s=domy.sit(q.n),[a,b]=domy.D.mistni(q.p.x,q.p.z),Dm=kHraci(),i=s.i(a,b);let nej=-1,m=Dm[i];for(const e of [1,-1,s.na,-s.na])if(Dm[i+e]>m){m=Dm[i+e];nej=i+e}if(nej>=0){const [x,z]=domy.D.svet(...s.bod(nej));jdi(q,x,z,q.T.rychlost,dt)}else q.v=0}if(q.hled<0){q.stav='hledani';q.hled=4;q.vim=.2}}

  // ---------- příchody ----------
  const misto=(rm,rM)=>{for(let t=0;t<30;t++){const u=random()*6.28,r=rm+random()*(rM-rm),x=poz.x+sin(u)*r,z=poz.z+cos(u)*r;if(mesto.dum(x,z)<1.2||!mesto.smiVen(x,z)||mesto.vodaV(x,z)<1||mesto.vDome(x,z)||c.vSkole(x,z)||hypot(x-6,z)<42||mesto.volno?.(x,z,.6)===false)continue;const vp=-sin(c.kde().uhel)*sin(u)-cos(c.kde().uhel)*cos(u);if(vp>.25&&r<75&&volnyPohled(poz.x,poz.z,x,z))continue;return [x,z]}return null};
  function prijdi(typ,pocet=1,rm=42,rM=80,hned=false){const m=misto(rm,rM);if(!m)return [];const r=[];for(let i=0;i<pocet;i++){const p={x:m[0]+i*1.4,z:m[1]+(i%2)*1.6};mesto.vytlac(p);const q=novy(typ,p.x,mesto.vyska(p.x,p.z),p.z);q.cekej=0;if(hned){q.stav='podezreni';q.vim=.6;q.hled=40;q.naposled=[poz.x,poz.z]}r.push(q)}return r}
  function noviVenku(dt){if(M){if(!zakaz&&!o.klid?.())M.venku(dt,api);return}if(zakaz||o.klid?.()||(zaV-=dt)>0)return;const lehka=o.obt()==='klid',ziv=l.filter(q=>q.bi==null&&!q.mrtev).length;zaV=(lehka?95:38)+random()*(lehka?80:42);if(ziv>=(lehka?1:3)||c.vSkole(poz.x,poz.z))return;const r=random();if(r<.45)prijdi('pes',lehka?1:1+(random()*2|0));else prijdi(r<.8?'nuz':'strelec')}
  function osad(n){ // obyvatelé patra: kdo tu byl zabit, už nevstane
    const D=domy.D,b=o.boj();if(!D||zakaz||l.some(q=>q.bi===D.bi&&q.n===n&&q.id)||osazena.has(D.bi+'.'+n))return;osazena.add(D.bi+'.'+n);const s=domy.sit(n);let pl=0;for(const v of s.V)pl+=!v;const kdo=M?M.osazeni(D,n,pl*.16):osazeni(b.seme,D.bi,n,{obt:o.obt(),ucel:D.ucel,plocha:pl*.16,zvlast:o.zvlast?.(D,n)});if(!kdo.length)return;
    const Dm=s.vlna(...D.mistni(poz.x,poz.z)),daleko=[],bliz=[];for(let i=0;i<Dm.length;i++)if(Dm[i]>22)daleko.push(i);else if(Dm[i]>12)bliz.push(i);const kam=daleko.length>10?daleko:bliz;if(!kam.length)return;
    kdo.forEach((typ,i)=>{const id=idNpc(D.bi,n,i);if(b.mrtvi.includes(id))return;const [x,z]=D.svet(...s.bod(kam[random()*kam.length|0]));novy(typ,x,D.y0+n*D.fh,z,{bi:D.bi,n,id})})}
  const osazena=new Set();

  const api={
    get seznam(){return l},get pozornost(){return pozor},get utoci(){return utoci},ko,novy,prijdi,osad,misto,
    odstran(f){for(const q of [...l])if(f(q))zrusJednoho(q)},get fronta(){return prijdou},uVchodu(p){prijdou.push(p)},tady,
    async nacti(){data=M?Object.assign({},...await Promise.all([nactiPostavy(),nactiPostavy('mrtvi')])):await nactiPostavy();const g=new T.Group();for(const [t,z] of [['clovek','pistole'],['pes',null],...(M?[['mrtvak',null],['mrtvacka',null]]:[])]){const p=new Postava(data,t,{zbran:z});g.add(p.ko)}return g},
    set zakaz(v){zakaz=v;if(v)for(const q of l)if(!q.mrtev&&q.stav!=='klid'){q.stav='klid';q.vim=0}},
    vesel(D){prijdou=[];vlnaK='';for(const q of l)if(q.bi==null&&!q.mrtev&&q.stav==='utok'&&q.typ!=='pes'&&q.d<(q.T.mrtvak?38:16))prijdou.push({q,za:1.6+q.d/(q.T.mrtvak?max(.6,q.T.rychlost):3.2),...(M?{e:M.nejVchod?.(q.p.x,q.p.z)}:{}),x:poz.x,y:poz.y,z:poz.z,bi:D.bi,n:domy.n})},
    vysel(){vlnaK='';osazena.clear();const cekali=prijdou.filter(p=>p.e&&p.za<4);prijdou=[];
      for(const p of cekali){const x=p.e.ven[0]+p.e.nx*(1+random()*2)+(random()-.5)*3,z=p.e.ven[1]+p.e.nz*(1+random()*2)+(random()-.5)*3,m={x,z};mesto.vytlac(m);const q=p.q&&l.includes(p.q)?p.q:novy(p.typ,m.x,mesto.vyska(m.x,m.z),m.z);q.bi=null;q.n=0;q.p.set(m.x,mesto.vyska(m.x,m.z),m.z);q.stav='utok';q.vim=1;q.naposled=[poz.x,poz.z]}
      for(const q of [...l])if(q.bi!=null){if(!q.mrtev&&q.stav==='utok'&&!q.schody&&q.d<9&&abs(q.p.y-poz.y)<2.5)prijdou.push({q,za:1.2+q.d/3.2,x:poz.x,z:poz.z,ven:1});else zrusJednoho(q)}},
    hluk(r,x=poz.x,z=poz.z,y=poz.y){if(r>16&&!uvnitr())c.vyplas?.(r,x,z);for(const q of l){if(q.mrtev||!tady(q)||q.stav==='utok'||q.stav==='utek')continue;const d=hypot(q.p.x-x,q.p.z-z)+abs(q.p.y-y)*3;if(!slysi(q.T,d,r))continue;q.naposled=[x,z];if(q.typ==='pes'&&r>50&&random()<.4){q.stav='utek';q.hled=6;continue}q.vim=max(q.vim,min(.85,.3+.5*(1-d/(r*q.T.sluch))));if(q.stav==='klid'){q.stav='podezreni';q.cekej=.7}q.hled=max(q.hled,7)}},
    // budík a jiné vábení: jdou za zvukem i ti, kdo už hráče honí, pokud ho zrovna nevidí
    laka(r,x,z,y){for(const q of l){if(q.mrtev||!tady(q)||!q.T.mrtvak||q.rve>0)continue;const d=hypot(q.p.x-x,q.p.z-z)+abs(q.p.y-y)*3;if(!slysi(q.T,d,r)||q.stav==='utok'&&q.vidi&&q.d<5)continue;if(q.stav==='utok'&&q.vidi&&random()<.45)continue;q.stav='podezreni';q.vim=min(q.vim,.3);q.naposled=[x,z];q.hled=10;q.cekej=.15;q.ut=0}},
    // paprsek od kamery: nejbližší zasažený protivník
    paprsek(oX,s,dal,sir=0){let nej=null,m=dal;const v=new T.Vector3(),koule=(q,x,y,z,r,hlava,noha)=>{v.set(x,y,z).sub(oX);const t=v.dot(s);if(t<0||t>m+r)return;const e=v.lengthSq()-t*t,R=r+sir+(hlava?0:max(0,.16-t*.05));if(e>R*R)return;const d=max(0,t-Math.sqrt(R*R-e));if(d<m){m=d;nej={q,d,hlava,noha}}};
      for(const q of l){if(q.mrtev||!tady(q)||!q.post.ko.visible)continue;const p=q.p,f=[sin(q.u),cos(q.u)];if(q.typ==='pes'){for(const k of [-.3,0,.3])koule(q,p.x+f[0]*k,p.y+.55,p.z+f[1]*k,.20,false);koule(q,p.x+f[0]*.62,p.y+.85,p.z+f[1]*.62,.14,true)}else if(q.plazi){for(const k of [-.55,-.2,.15,.45])koule(q,p.x+f[0]*k,p.y+.22,p.z+f[1]*k,.24,false);koule(q,p.x+f[0]*.78,p.y+.34,p.z+f[1]*.78,.17,true)}
        else{const w=q.T.velikost||1,na=q.T.mrtvak?.16:.04;for(const y of [.3,.6,.9,1.15,1.38])koule(q,p.x,p.y+y*w,p.z,(y<.8?.19:.26)*w,false,y<.8);koule(q,p.x+f[0]*na,p.y+(q.T.mrtvak?1.60:1.66)*w,p.z+f[1]*na,(q.T.mrtvak?.165:.155)*w,true)}}return nej},
    // zápalná láhev, výbuch: všichni v okruhu
    okolo(x,z,r,bi=null,n=0){return l.filter(q=>!q.mrtev&&(q.bi??null)===bi&&(bi==null||q.n===n)&&hypot(q.p.x-x,q.p.z-z)<r)},
    // nablízko sekera ani nůž nepotřebují přesné míření do výšky (pes je u nohou)
    uTela(u,dosah,mez){let nej=null,m=dosah;for(const q of l){if(q.mrtev||!tady(q)||abs(q.p.y-poz.y)>1.1)continue;const x=q.p.x-poz.x,z=q.p.z-poz.z,d=hypot(x,z);if(d<m&&abs(uhl(atan2(x,z)-u-PI))<mez){m=d;nej={q,d,hlava:false}}}return nej},
    zran(q,dmg,{noha=false,ohen=false}={}){if(q.mrtev)return false;q.hp-=dmg;q.post.zasah.value=1;if(q.hp<=0){q.mrtev=.001;q.stav='mrtvy';q.ut=0;if(q.id){const b=o.boj();if(!b.mrtvi.includes(q.id))b.mrtvi.push(q.id)}q.korist=koristNpc(q.typ);o.hlas(q,'pad');M?.zabit(q);return true}
      if(q.rve>0&&dmg>=12){q.rve=0;q.krikZa=7;q.pauza=1}if(q.T.mrtvak){ // necouvne; rána do nohou ho složí na břicho
        if(noha&&!q.plazi&&(q.dmgN+=dmg)>=q.T.nohy){q.plazi=q.post.plazi=true;q.ut=0;q.pauza=1.2}if(ohen){if(q.stav==='klid')q.stav='hledani',q.hled=6;return false}o.hlas(q,'sten');if(dmg>=q.T.hp*.4){q.ut=0;q.pauza=max(q.pauza,.7);q.otres=.45}else q.pauza=max(q.pauza,.2);if(q.stav!=='utok'){q.naposled=[poz.x,poz.z];poplach(q)}return false}
      o.hlas(q,q.typ==='pes'?'knuceni':'bolest');if(q.typ==='pes'||q.typ==='nuz'&&(dmg>=60||q.ut<.3))q.ut=0;q.pauza=max(q.pauza,q.typ==='nuz'&&dmg<60?.15:.45);  // rozmáchlého maroděra zastaví až pořádná rána
     if(q.hp<q.T.hp*.4&&random()<(q.typ==='pes'?.6:.25)){q.stav='utek';q.hled=8;return false}if(q.stav!=='utok'){q.naposled=[poz.x,poz.z];poplach(q)}return false},
    vPruchodu(q){if(!domy.D)return false;const s=(q.t0+q.t1)/2,e=q.osa==='a'?[s,q.v]:[q.v,s];return l.some(w=>{if(!tady(w)||w.n!==domy.n)return false;const [a,b]=domy.D.mistni(w.p.x,w.p.z);return hypot(a-e[0],b-e[1])<(w.mrtev?.9:.6)})},
    // jak zblízka svítí baterka na nejbližší postavu: oko se přizpůsobí, tvář nesmí zbělat
    oslni(){let m=9;const u=c.kde().uhel;for(const q of l)if(!q.mrtev&&tady(q)){const d=q.p.distanceTo(poz);if(d<m&&(poz.x-q.p.x)*sin(u)+(poz.z-q.p.z)*cos(u)>d*.5)m=d}return max(.14,min(1,m*m/9))},
    zablesk(q){if(!bl){bl=new T.Mesh(new T.PlaneGeometry(.34,.34),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:'varying vec2 u;void main(){u=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;void main(){float a=atan(u.y,u.x),r=length(u)*2.;gl_FragColor=vec4(vec3(9.,5.2,2.)*pow(max(0.,1.-r*(1.1-.35*cos(a*5.))),2.),1.);}'}));bl.renderOrder=9;bl.frustumCulled=false;c.svet.add(bl)}const z=q.post.zbran;if(!z)return;z.updateWorldMatrix(true,false);bl.position.set(0,.052,-.2).applyMatrix4(z.matrixWorld);bl.quaternion.copy(c.kam.quaternion);bl.rotateZ(random()*6);bl.visible=true;blZa=.05},
    vycisti(jenZive){for(const q of [...l])if(!jenZive||!q.mrtev)zrusJednoho(q);prijdou=[];osazena.clear();pozor=0;utoci=false;zaV=25},
    krok(dt,h){
      cas+=dt;if(bl&&(blZa-=dt)<0)bl.visible=false;if(!uvnitr())noviVenku(dt);
      for(const p of [...prijdou])if((p.za-=dt)<0){if(p.e&&!p.ven&&domy.D?.bi===p.bi&&(!p.q||l.includes(p.q)&&!p.q.mrtev)){const v=M.vchod(p);if(v==='cekej')continue;prijdou=prijdou.filter(q=>q!==p);const x=p.e.x-p.e.nx*.85,z=p.e.z-p.e.nz*.85,q=p.q||novy(p.typ,x,domy.D.y0,z,{bi:p.bi,n:0});q.p.set(x,domy.D.y0,z);q.bi=p.bi;q.n=0;q.id=null;q.u=atan2(-p.e.nx,-p.e.nz);q.schody=q.kSch=q.vlna=null;q.stav='utok';q.vim=1;q.naposled=[poz.x,poz.z];continue}
        prijdou=prijdou.filter(q=>q!==p);const q=p.q;if(!q||!l.includes(q)||q.mrtev)continue;if(p.ven?uvnitr():domy.D?.bi!==p.bi)continue;q.p.set(p.x,p.ven?mesto.vyska(p.x,p.z):p.y,p.z);q.bi=p.ven?null:p.bi;q.n=p.n||0;q.id=p.ven?null:q.id;q.schody=q.kSch=q.vlna=null;q.vim=1;c.zvuk.dvere()}
      let nej=0;utoci=false;
      for(const q of [...l]){const K=q.post.ko;if(!tady(q)){K.visible=false;continue}
        if(uvnitr()){const g=domy.D.patraV.get(q.n)?.ko;K.visible=!!g?.visible||!!q.schody;if(!q.mrtev&&!q.schody&&q.n!==domy.n&&q.stav!=='utok')continue;if(abs(q.n-domy.n)>2&&!q.mrtev){q.stav='klid';q.vim=0;continue}}else K.visible=true;
        const ven={rychlost:0};
        if(q.mrtev){q.mrtev+=dt;ven.poza='mrtvy';if(!q.lezi){q.post.hybej(dt,ven);if(q.mrtev>1.2)q.lezi=1}if(q.bi==null&&(q.mrtev>120||q.p.distanceTo(poz)>90))zrusJednoho(q);continue}
        if(q.bi==null&&q.p.distanceTo(poz)>(q.T.mrtvak?105:150)){zrusJednoho(q);continue}
        mysli(q,dt,h);q.v=0;q.busi=max(0,(q.busi||0)-dt);q.ranaB=max(0,(q.ranaB||0)-dt);if(q.T.mrtvak&&(q.zaSten-=dt)<0){q.zaSten=(q.stav==='klid'?7:4)+random()*9;o.hlas(q,'sten')}
        if(q.otres>0){q.otres-=dt;q.pauza=max(q.pauza,.3)}else
        if(q.lez)Object.assign(ven,polez(q,dt));else if(q.schody)poSchodech(q,q.stav==='utok'?q.T.rychlost:q.T.chuze,dt);
        else if(q.stav==='utok'){Object.assign(ven,utok(q,dt))}
        else if(q.stav==='utek')prchej(q,dt);
        else if(q.stav==='klid')ven.poza=bloudi(q,dt);
        else{ // podezření a hledání: chvíli poslouchá, pak se jde podívat
          if((q.cekej-=dt)>0){if(q.naposled)q.u+=uhl(atan2(q.naposled[0]-q.p.x,q.naposled[1]-q.p.z)-q.u)*(1-exp(-dt*3.5))}else if(!kNaposled(q,q.stav==='hledani'?q.T.rychlost*.6:q.T.chuze*1.35,dt)){q.v=0;ven.poza='rozhled';if(random()<dt*.5)q.u+=(random()-.5)*2.4}ven.cihat=.45}
        // nestát v sobě ani v hráči
        for(const w of l)if(w!==q&&!w.mrtev&&tady(w)&&w.n===q.n){const dx=q.p.x-w.p.x,dz=q.p.z-w.p.z,d=hypot(dx,dz);if(d<.7&&d>.001&&!q.schody&&!q.lez&&abs(q.p.y-w.p.y)<1){const k=(.7-d)*.5;pomoc(q,dx/d*k,dz/d*k)}}
        {const dx=q.p.x-poz.x,dz=q.p.z-poz.z,d=hypot(dx,dz);const R=q.typ==='pes'?.92:.72;if(q.lez||abs(q.p.y-poz.y)>1.3);else if(d<.01&&!q.schody)pomoc(q,sin(cas*3)*.1,cos(cas*3)*.1);else if(d<R&&abs(q.p.y-poz.y)<1.2&&!q.schody)pomoc(q,dx/d*(R-d),dz/d*(R-d))}
        q.vh=(q.vh||0)+(min(q.v,q.T.rychlost)-(q.vh||0))*(1-exp(-dt*9));ven.rychlost=q.vh;ven.rev=ven.krik||0;ven.strazi=q.stav==='klid'?.6:0;if(q.typ==='pes'&&q.stav==='podezreni')ven.cihat=.8;
        K.position.copy(q.p);K.rotation.y=q.u;q.post.podrobne(q.d);if((q.sv=(q.sv||0)-dt)<0){q.sv=.18;q.svC=uvnitr()?q.n===domy.n?min(1.2,domy.svit(q.p.x,q.p.y+1,q.p.z)*1.45+.03):.25:1}q.post.svit.value+=((q.svC||0)-q.post.svit.value)*(1-exp(-dt*7));q.post.hybej(dt,ven);
        if(q.v>.4&&(q.kr=(q.kr||0)+q.v*dt)>(q.typ==='pes'?1.1:q.v>2.5?1.05:.75)){q.kr=0;o.hlas(q,'krok')}
        if(q.stav==='utok'){utoci=true;nej=1}else nej=max(nej,q.vim)}
      pozor=nej},
    zrus(){api.vycisti();c.svet.remove(ko);if(bl)c.svet.remove(bl)}};
  let bl=null,blZa=0;const pomoc=(q,x,z)=>{if(uvnitr()){const D=domy.D,[a,b]=D.mistni(q.p.x+x,q.p.z+z),p={a,b};domy.patroP(q.n).vytlac(p);[q.p.x,q.p.z]=D.svet(p.a,p.b)}else{const p={x:q.p.x+x,z:q.p.z+z};mesto.vytlac(p,.3,q.p.y>.4);SB()?.vytlac(p,q.p.y,.27,1.4);q.p.x=p.x;q.p.z=p.z}};
  return api}
