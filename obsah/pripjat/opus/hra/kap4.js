// Pripjať, 4. kapitola „Přežití“ – scéna: nemrtví kolem hráče, obléhání domu, barikády, spánek, oheň, pasti, shozy zásob a odjezd lodí.
// Čísla a rozhodování jsou v preziti.js, protivníci v boj/nepratele.js.
import * as T from '../../../lib/three-0.160/three.module.min.js';
import * as B from '../boj/pravidla.js';
import * as P from './preziti.js';
import * as U from './tabor.js';
import {vytvorUtociste} from './utociste.js';
import {vytvorNosic} from './nosic.js';
import {vytvorVeru,vytvorVeru3D,POSTA} from './vera.js';
import {vytvorPocasi} from './pocasi.js';
import {vytvorStavbu} from './stavba.js';
import {vytvorKopani} from './kopani.js';
import {vytvorObchodnika} from './obchodnik.js';
import {razBloku,ZEM} from './bloky.js';
import {pridejXp,podil,XP} from './uroven.js';
import {OBCHOD} from './obchod.js';
import * as Y from './zamky.js';
import {vytvorZver} from './zver.js';
import {vytvorJizdu} from './jizda.js';
import {vytvorProud} from './proud.js';
import {ZVER} from './zahrada.js';
import {nactiPostavy} from '../boj/postavy.js';
import {vytvorBoj,NAZVY} from '../boj/boj.js';
import {vec,latkaVeci} from '../boj/modely.js';
import {Dily} from '../mesto/latky.js';
import {vytvorLod} from './lod.js';
import {castice} from './castice.js';
import {PRISTAV} from './pribeh.js';
const {hypot,sin,cos,atan2,min,max,PI,random,ceil,floor,round}=Math,$=s=>document.querySelector(s);
const LUZKA=['postel','pohovka','nemocnicni','lehatko'];
export const OHEN={polomer:2.2,cas:9,rana:9};

export function vytvorKap4(k){
  const {c,ui}=k,S=k.stav,mesto=c.mesto,domy=c.domy,poz=c.poz,f=()=>S().fakta,pz=()=>S().pz,ko=new T.Group();ko.name='preziti';c.svet.add(ko);
  let zaVenku=3,zaTah=6,zaVpad=20,zat=null,zatCo=null,zaCo=0,ohne=[],zaOhen=0,mrtev=false,vrt=0,zaVrt=0,hudZa=0,zaRadio=5,sirenaDen=-1,strazeno=false,bedna=null,barM=[],pastM=[];
  const noc=()=>P.jeNoc(S().hodina),strana=(x,z)=>max(-.9,min(.9,-sin(atan2(x-poz.x,z-poz.z)-c.kde().uhel-PI))),tisk=(x,z,y=poz.y)=>1/(1+(hypot(x-poz.x,z-poz.z)+Math.abs(y-poz.y)*1.5)*.055);

  const mrtvi={
    stavba:()=>stavba,vlna:()=>U.jeVlna(S()),
    ranaBloku(q,kl){const [x,y,z]=kl.split(',').map(Number),b=S().pz.bloky[kl];if(!b)return;const t=tisk(x+.5,z+.5,ZEM+y);c.zvuk.bouchani(t,strana(x+.5,z+.5),b[1]<2);if(b[1]>1)c.zvuk.kamen(t*.7,strana(x+.5,z+.5));stavba.rana(kl,razBloku(q.typ,pz().den,U.jeVlna(S())),true);k.neulozeno=1},
    tempo:()=>P.tempo(S()),osazeni:(D,n,pl)=>obchodnik.osazeni(D.bi,n)||P.osazeniM(S(),D.bi,n,{ucel:D.ucel,plocha:pl,st:Y.stupenDomu(D)}),
    venku(dt,nep){ if(U.jeVlna(S())){ // krvavá noc: vlny jdou najisto za hráčem
        if((zaVenku-=dt)<0){zaVenku=2.2+random()*3.4;const zivi=nep.seznam.filter(q=>q.bi==null&&!q.mrtev).length,m=P.kolikVenku(S());if(zivi<m)nep.prijdi(P.druh(S()),min(m-zivi,1+(random()*3|0)),26,48,true)}return}
      // venku se drží počet podle denní doby; v noci je to k hráči táhne
      if((zaVenku-=dt)<0){zaVenku=(noc()?1.6:4)+random()*3;const zivi=nep.seznam.filter(q=>q.bi==null&&!q.mrtev).length;if(zivi<P.kolikVenku(S())){const s=random()<.3&&!noc()?2:1;nep.prijdi(P.druh(S()),s,noc()?30:44,noc()?58:82,noc()&&random()<.45)}}
      if((zaTah-=dt)<0){zaTah=noc()?5+random()*5:22;const l=nep.seznam.filter(q=>q.bi==null&&!q.mrtev&&q.stav==='klid');if(l.length){const q=l[random()*l.length|0],r=noc()?6:22;q.naposled=[poz.x+(random()-.5)*r,poz.z+(random()-.5)*r];q.stav='podezreni';q.hled=16;q.cekej=.3}}},
    // kdo stojí za vchodem: do prken buší, dokud nepovolí
    vchod(p){const s=S(),key=P.klicV(p.bi,p.e.id),typ=p.q?.typ||p.typ,y=domy.D.y0;if(!P.pevnost(s,key)){c.zvuk.dvere();return 'dovnitr'}
      p.za=1.25+random()*.5;p.r=(p.r||0)+1;if(!noc()&&p.r>26){p.za=1e9;return 'cekej'}const pred=ceil(P.pevnost(s,key)/P.BARIKADA.kus);c.zvuk.bouchani(tisk(p.e.x,p.e.z,y),strana(p.e.x,p.e.z),true);if(random()<.3)c.zvuk.mrtvy('sten',tisk(p.e.x,p.e.z,y)*.7,strana(p.e.x,p.e.z));
      if(P.buch(s,key,P.BUCHANI[typ])){c.zvuk.trisk();obnovBarikady();ui.hlaska('Vchod povolil!',4);k.uloz();return 'dovnitr'}
      if(p.r===1)ui.hlaska('Někdo buší do zatlučeného vchodu.',4);if(ceil(P.pevnost(s,key)/P.BARIKADA.kus)!==pred)obnovBarikady();return 'cekej'},
    dvere(q,w){const D=domy.D,s=S(),mid=(w.t0+w.t1)/2,[x,z]=D.svet(...(w.osa==='a'?[mid,w.v]:[w.v,mid]));c.zvuk.bouchani(tisk(x,z,q.p.y)*.8,strana(x,z),w.stav==='zabedneno');
      if(w.stav==='zabedneno')return P.buch(s,P.klicD(D.bi,q.n,w.id),P.BUCHANI[q.typ]||1);w.drzi=(w.drzi??P.DVERE_HP)-(P.BUCHANI[q.typ]||1);return w.drzi<=0},
    zabit(q){pz().zabito++;zkus(XP[q.typ]||XP.chodec);obchodnik.zabit(q)},vliv:()=>U.vliv(S()),
    krik(q){ui.hlaska('Křik svolal další.',3);if(q.bi!=null){zaVpad-=noc()?20:34;return}if(nep.seznam.filter(w=>w.bi==null&&!w.mrtev).length<9)nep.prijdi('chodec',S().obt==='klid'?1:2,28,52,true)},
    nejVchod(x,z){const D=domy.D;if(!D)return null;let nej=null,m=1e9;for(const e of vchodyKe()){const d=hypot(e.x-x,e.z-z);if(d<m){m=d;nej=e}}return nej}};
  // ---------- zamčené skrýše a trezory ----------
  const pokusy=new Map();let varoval=null;
  const zamekU=(D,n,u)=>{if(D.bi===OBCHOD.bi)return null;const P=D.patraV.get(n);return P&&(!S().boj.prohledane[u.id]||Y.odemceno(S(),u.id))?Y.zamek(D,n,u,P.kusy):null};
  function zamcena(D,n,u){const Z=zamekU(D,n,u),s=S();if(!Z)return null;const y=D.y0+n*D.fh,vys=[y+.12,y+max(.4,u.h||.8)];
    if(Y.odemceno(s,Z.id)){if(B.jePrazdna(s.boj,Z.id))return {popis:()=>null,akce(){}};const {p,...h}=boj.hledani(null,Z.trezor?NAZVY.trezor:NAZVY[u.hledat],Z.id,Z.druh,Z.id);return {...h,vys}}
    const M=Y.cimOdemknout(s,Z);if(!M)return {vys,popis:()=>Z.trezor?'Zamčený trezor':'Zamčeno',akce(){c.zvuk.zamek();ui.hlaska('Chce to šperhák, nebo páčidlo, sekeru či kladivo v ruce.',4)}};let t=.25;
    return {vys,doba:M.cas,popis:()=>Y.odemceno(S(),Z.id)?null:M.jak==='silou'?Z.trezor?'Vypáčit trezor':'Vyrazit zámek':Z.trezor?'Odemknout trezor šperhákem':'Odemknout šperhákem',drzet:()=>true,akce(){},toc(dt){if((zaZam-=dt)<0){zaZam=M.jak==='silou'?.62:.5;if(M.jak==='silou'){c.zvuk[s.boj.ruka==='pacidlo'?'dvere':'narazDo']();c.trhni((random()-.5)*.01,.008)}else c.zvuk.klik();nep.hluk(M.hluk)}},
      hotovo(){const s=S(),w=pokusy.get(Z.id)||0;if(Y.otevri(s,Z,M.jak,{pokusu:w})){c.zvuk.zamek();if(M.jak==='silou'){c.zvuk.trisk();for(let i=0;i<5&&s.boj.ruka;i++)boj.opotrebuj(s.boj.ruka)}zkus(Y.XP_ZAMEK(Z));ui.hlaska(Z.trezor?'Trezor je otevřený.':'Zámek povolil.',2);boj.vystav(domy.n);k.uloz()}else{pokusy.set(Z.id,w+1);c.zvuk.prazdno();ui.hlaska(B.kolik(s.boj,'sperhak')?'Šperhák se zlomil. Zkus další.':'Zlomil se ti poslední šperhák.',3);k.uloz()}}}}
  let zaZam=0;
  const boj=vytvorBoj(c,{ui,stav:S,uloz:k.uloz,klid:()=>mrtev||lod.konci,mrtvi,nejVec:P.nejVec,
    porazka(){smrt('mrtvi')},lampa:()=>{const L=uto.svetlo;return L?L.j*max(0,1-hypot(L.x-poz.x,L.z-poz.z)/9):0},zasazen(q){if(zat)zrusZat();if(jizda.jede&&random()<.45){jizda.sesedni(true);ui.hlaska('Shodili tě z kola.',3)}if(P.nakaz(S()))ui.hlaska(pz().nakaza>40?'Další kousnutí. Nákaza postupuje.':'Rána pálí. Mohla by se zanítit.',4)},
    stavim:()=>jizda.jede?(jizda.zazvon(),true):stavba.rezim?stavba.poloz():false,vypniStavbu:()=>stavba.vypni(),kopni:z=>domy.D?.bi===OBCHOD.bi?(ui.hlaska('Tady se nic nerozbíjí.',2),true):kopani.kopni(z),pohled:(a,b)=>stavba.pohled(a,b),prohledano:()=>zkus(XP.skryse),
    rozbila,cile:pridejCile,plus:()=>domy.D?Y.stupenDomu(domy.D)-1:0,zvlast:{obsazeni:()=>null,vec:zamcena,model:(D,n,u)=>{const Z=zamekU(D,n,u);return Z&&!Y.odemceno(S(),Z.id)?{j:(Z.trezor?'_trezor':'_zamek')+(u.typ==='regal'?'R':''),y:u.typ==='regal'?1.195:0,naPredku:1}:null}}});
  const nep=boj.nep,uto=vytvorUtociste({c,ui,stav:S,uloz:k.uloz,nep:()=>nep,obrazky:()=>boj.obrazky,kg:v=>nosic.kg(v),tisk:(x,z,y)=>tisk(x,z,y),strana,podlaha:(x,z,y)=>stavba.podlaha(x,z,y),plno:(x,z,y)=>stavba.plochy(x,z,y,1).some(t=>t===undefined||t>y+.1),stopa:n=>stopa(n),nalez:l=>boj.ukazNalez(l,[]),xp:l=>zkus(l.reduce((a,[,n])=>a+min(4,n),0)*XP.vyroba*.5),zkus:n=>zkus(n),naZem:(l,q,jak)=>{nosic.polozZbytek(l,{x:q.x+.6,y:q.y,z:q.z+.3,bi:q.bi,n:q.n},jak);ui.hlaska(jak?'Lepší už máš. Tahle leží vedle na zemi.':'Víc neuneseš. Zbytek leží na zemi.',3)},nasedni:q=>jizda.nasedni(q),jedu:()=>jizda.kolo,zajic:()=>zver.zajicVOku(),postaveno:()=>proud.obnov()}),nosic=vytvorNosic({c,ui,stav:S,uloz:k.uloz,nep:()=>nep,boj:()=>boj,tisk:(x,z,y)=>tisk(x,z,y),strana,lampa:()=>uto.svetlo,lehni:()=>lehni(),hod:j=>j==='molotov'?hodLahev():j==='budik'?hodBudik():hodSvetlici(),past:()=>polozPast(),postav:j=>uto.postav(j),tlumic:()=>nasadTlumic(),stavivo:j=>domy.D?(ui.hlaska('Bloky patří ven. V domě zatluč vchody.',3),false):stavba.zapni(j)}),vera=vytvorVeru({c,ui,stav:S,uloz:k.uloz,obrazky:()=>boj.obrazky,svetlo:()=>uto.svetlo}),pocasi=vytvorPocasi({c,stav:S});
  const stavba=vytvorStavbu({c,ui,stav:S,uloz:k.uloz,nep:()=>nep,boj:()=>boj,obrazky:()=>boj.obrazky,xp:t=>zkus(XP[t]),tisk,strana,chips:(...a)=>kopani.chips(...a),krvava:()=>U.jeVlna(S()),smrt:()=>smrt('mrtvi'),jiskra:(x,y,z)=>proud.jiskra(x,y,z),
      trava(){const o=[];for(const q of pz().vec)if(q.bi==null&&q.typ!=='kolo')o.push(q.typ==='zahon'?[q.x,q.z,.7,.97]:q.typ==='oko'?[q.x,q.z,.3,.6]:[q.x,q.z,.4,.85]);for(const w of zver.roste)o.push([w.x,w.z,.35,.75]);return o}}),
    kopani=vytvorKopani({c,ui,stav:S,uloz:()=>{zaUloz=min(zaUloz,1.5)},nep:()=>nep,boj:()=>boj,nosic:()=>nosic,stavba:()=>stavba,xp:n=>zkus(n),stopa:n=>stopa(n),opotrebuj:(z,n)=>{if(random()<n)boj.opotrebuj(z)}}),
    obchodnik=vytvorObchodnika({c,ui,stav:S,uloz:k.uloz,nep:()=>nep,boj:()=>boj,nosic:()=>nosic,xp:n=>zkus(n),druh:()=>P.druh(S(),random,false),chips:(...a)=>kopani.chips(...a)});
  const zver=vytvorZver({c,ui,stav:S,uloz:k.uloz,nep:()=>nep,boj:()=>boj,nosic:()=>nosic,xp:n=>zkus(n),vlna:()=>U.jeVlna(S()),
      zvuk(j,q){const d=q.d,t=1/(1+d*d*.012),p=strana(q.p.x,q.p.z);if(j==='krok')c.zvuk.krokCizi(t*(q.typ==='zajic'?.25:.8),p);else c.zvuk.tvor(j,q.typ==='zajic'?t*.5:t,p)},
      zraneni(dmg,q){c.zvuk.bolest();c.trhni((random()-.5)*.14,.05);if(jizda.jede)jizda.sesedni(true);if(B.zran(S().boj,dmg,S().obt))smrt('zver');else ui.hlaska('Divočák! Uhni mu z cesty.',3)}}),
    jizda=vytvorJizdu({c,ui,stav:S,uloz:k.uloz,nep:()=>nep,boj:()=>boj,uto:()=>uto,stavba:()=>stavba,sviti:()=>sviti}),proud=vytvorProud({c,ui,stav:S,uloz:k.uloz,nep:()=>nep,stavba:()=>stavba,tisk:(x,z,y)=>tisk(x,z,y),strana});let sviti=false;
  // zvěř zasahují stejné rány jako protivníky
  {const {paprsek,uTela,zran}=nep,bliz=(a,b)=>!a?b:!b?a:b.d<a.d?b:a;nep.paprsek=(...a)=>bliz(paprsek(...a),domy.D?null:zver.paprsek(...a));nep.uTela=(...a)=>bliz(uTela(...a),domy.D?null:zver.uTela(...a));nep.zran=(q,...a)=>ZVER[q.typ]?zver.zran(q,...a):zran(q,...a)}
  let zaUloz=1e9,zaStopa=0,zaVyhnat=0;
  // zkušenosti: každá úroveň = bod
  function zkus(n){if(!(n>0))return;const v=pridejXp(S(),n);if(v){c.zvuk.urovenVys();ui.hlaska('Nová úroveň:',5,String(pz().uroven));hudZa=0}}
  // hluk a kouř na jednom místě časem přilákají křiklouna
  function stopa(n){if(!U.stopa(S(),n)||zaStopa>0)return;zaStopa=70;ui.hlaska('Hluk a kouř někoho přilákaly.',4);if(domy.D)zaVpad=min(zaVpad,5);else nep.prijdi(random()<.65?'krikloun':P.druh(S()),1,34,56,true)}
  const hluk0=nep.hluk;nep.hluk=(r,...a)=>{hluk0(r,...a);if(!domy.D)zver.hluk(r,...a);if(r>40&&domy.D)zaVpad-=r*(noc()?.16:.07)};
  // vchody, kterými se dá dojít k hráči
  function vchodyKe(){const D=domy.D;if(!D)return [];const m=domy.mistnostZ(),l=m?D.vchody.filter(e=>D.koren(e.m)===D.koren(m.id)):[];return l.length?l:D.vchody}

  // ---------- obléhání ----------
  function oblehani(dt){
    if((zaVpad-=dt*(noc()&&uto.vidno()?1.35:1))>0)return;const s=S(),D=domy.D;const vl=U.jeVlna(s);zaVpad=P.zaKolikPrijdou(s)*(vl?.5:1);if(!noc()&&random()<.45)return;const uvnitr=nep.seznam.filter(q=>q.bi===D.bi&&!q.mrtev&&!q.id).length,ceka=nep.fronta.filter(p=>p.e&&p.za<1e8).length;if(uvnitr+ceka>=(s.obt==='klid'?2:3+min(3,s.pz.den>>1))+(vl?3:0))return;
    const l=vchodyKe();if(!l.length)return;const e=l[random()*l.length|0],n=s.obt==='klid'?1:1+(random()<.08*s.pz.den?1:0)+(noc()&&random()<.03*s.pz.den?1:0);for(let i=0;i<n;i++)nep.uVchodu({typ:P.druh(s),za:.6+i*1.7+random(),e,bi:D.bi,n:0,x:e.x,y:D.y0,z:e.z});
    if(!P.pevnost(s,P.klicV(D.bi,e.id))&&hypot(e.x-poz.x,e.z-poz.z)>7)ui.hlaska('Dole skřípl vchod.',3)}

  // ---------- barikády ----------
  function najdiZat(){const D=domy.D;if(!D||mrtev)return null;const u=c.kde().uhel,e=domy.vyjitU(poz.x,poz.z,u);if(e)return {key:P.klicV(D.bi,e.id),e,co:'vchod'};const w=domy.dvereU(poz.x,poz.z,u,1.7);return w&&(w.stav==='zavrene'||w.stav==='zabedneno')?{key:P.klicD(D.bi,domy.n,w.id),w,co:'dveře'}:null}
  function ukazZat(){const e=$('#zatluc'),q=zatCo;if(!q||ui.otevreno||zat){e.hidden=true;return}const v=P.pevnost(S(),q.key),plno=v>P.BARIKADA.max-25,ma=P.maNaBarikadu(S().boj);e.hidden=false;e.disabled=plno||!ma;
    e.querySelector('span').textContent=plno?'Pevnější už to nebude':q.co==='vchod'?v?'Přidat prkna na vchod':'Zatlouct vchod':v?'Přidat prkna na dveře':'Zatlouct dveře';e.querySelector('small').textContent=plno?'':ma?'2 prkna, 2 hřebíky':'Chybí 2 prkna a 2 hřebíky'}
  function zacniZat(){if(zat||boj.zanepr||!zatCo)return false;const s=S(),v=P.pevnost(s,zatCo.key);if(v>P.BARIKADA.max-25){ui.hlaska('Pevnější už to nebude.',2.5);return false}if(!P.maNaBarikadu(s.boj)){ui.hlaska('Chybí 2 prkna a 2 hřebíky.',3);return false}
    if(zatCo.w&&nep.vPruchodu(zatCo.w))return false;zat={...zatCo,t:0,za:0,x:poz.x,z:poz.z};return true}
  const zrusZat=()=>{zat=null;ui.drzeni(null)};
  function krokZat(dt){if((zaCo-=dt)<0){zaCo=.15;zatCo=najdiZat();ukazZat()}if(!zat)return;if(hypot(poz.x-zat.x,poz.z-zat.z)>.7||!domy.D){zrusZat();return}zat.t+=dt;ui.drzeni(min(1,zat.t/P.BARIKADA.cas));if((zat.za-=dt)<0){zat.za=.42;c.zvuk.kladivo();nep.hluk(12)}
    if(zat.t>=P.BARIKADA.cas){const q=zat;zrusZat();if(!P.zatluc(S(),q.key))return;if(q.w)domy.zabedni(q.w);else obnovBarikady();const n=ceil(P.pevnost(S(),q.key)/P.BARIKADA.kus),zb=q.e?vchodyKe().filter(e=>!P.pevnost(S(),P.klicV(domy.D.bi,e.id))).length:0;
      ui.hlaska(q.e?zb?'Vchod drží. Do téhle části domu vede ještě jiný.':n<3?'Vchod drží. Další vrstva vydrží déle.':'Vchod drží, co to dá.':'Dveře drží.',4);k.uloz()}}
  function obnovBarikady(){for(const m of barM){m.removeFromParent();m.geometry.dispose()}barM=[];const D=domy.D;if(!D)return;for(const e of D.vchody){const v=P.pevnost(S(),P.klicV(D.bi,e.id));if(!v)continue;const d=new Dily(),n=ceil(v/P.BARIKADA.kus),h=(i,j)=>((e.id*13+i*7+j*5)%10)*.022-.10;
      for(let i=0;i<n*2;i++)d.box(2.15,.16,.032,[0xa08658,0x8a7048,0x9a8058,0x7a6240][i%4],h(i,1)*.6,.42+(i*.46)%1.62+(i>3?.2:0),i*.018,0,0,h(i,2));for(const x of [-.92,.92])for(let i=0;i<n*2;i++)d.box(.016,.016,.012,0x3a3c3c,x,.42+(i*.46)%1.62+(i>3?.2:0),i*.018+.02);if(v%P.BARIKADA.kus&&v%P.BARIKADA.kus<45)d.box(1.1,.15,.03,0x8a7048,-.3,.14,.10,.1,0,.32);
      const m=new T.Mesh(d.hotovo(),latkaVeci({svit:{value:.42}}));m.position.set(e.x-e.nx*.30,D.y0,e.z-e.nz*.30);m.rotation.y=atan2(-e.nx,-e.nz);m.castShadow=m.receiveShadow=true;m.renderOrder=1;c.svet.add(m);barM.push(m)}}
  // strhnout vlastní prkna: vchod e, nebo dveře w
  function odbedni({e,w}){const D=domy.D,s=S(),key=e?P.klicV(D.bi,e.id):P.klicD(D.bi,domy.n,w.id),n=P.rozeber(s,key);if(w)domy.odbedni(w);obnovBarikady();c.zvuk.trisk();nep.hluk(14);if(n)boj.ukazNalez([['prkna',n]],[]);k.uloz()}

  // ---------- spánek ----------
  function pridejCile(o){if(jizda.jede){for(const j in o)delete o[j];return o}const D=domy.D;if(D){const y=D.y0+domy.n*D.fh,[a,b]=D.mistni(poz.x,poz.z);for(const u of domy.P.kusy){if(!LUZKA.includes(u.typ)||Math.abs(u.a-a)>3.6||Math.abs(u.b-b)>3.6)continue;const [x,z]=D.svet(u.a,u.b);if(!domy.vidi(poz.x,poz.z,x,z)&&hypot(u.a-a,u.b-b)>1.6)continue;o['l_'+u.id]={p:[x,y+.5,z],vys:[y+.1,y+.75],dosah:2.3,popis:()=>'Lehnout si a spát',akce:lehni}}}
    const q=pz().shoz;if(!D&&q&&!q.vybrano&&hypot(q.x-poz.x,q.z-poz.z)<6){const y=mesto.vyska(q.x,q.z);o.shoz={p:[q.x,y+.4,q.z],vys:[y+.1,y+.6],dosah:2.7,doba:1.6,popis:()=>q.vybrano?null:'Otevřít bednu',drzet:()=>true,akce(){},toc(dt){if((zaOhen-=dt)<0){zaOhen=.4;c.zvuk.hrabani();nep.hluk(6)}},hotovo:vyberShoz}}
    // vraky, kiosky a odpad venku
    if(!D&&!c.strecha?.())mesto.ulice?.blizko(poz.x,poz.z,2.6,u=>{if(B.jePrazdna(S().boj,u.id))return;const [x,z,d]=mesto.ulice.okraj(u,poz.x,poz.z);if(d>2)return;const y=mesto.vyska(x,z),nizke=/^(kufry|hromada|palety|stan)$/.test(u.D.s);o[u.id]={...boj.hledani([x,y+(nizke?.35:.85),z],NAZVY[u.D.s],u.id,u.D.s),vys:nizke?[y+.05,y+.7]:[y+.35,y+1.35]}});
    uto.cile(o);vera.cile(o);nosic.cile(o);obchodnik.cile(o);if(!D){stavba.cile(o);zver.cile(o)}return o}
  // spaní ve vlastní stavbě: musí být krytá a nemrtví by se k hráči museli probourat
  function lehniVenku(){const s=S();if(nep.utoci||nep.seznam.some(q=>!q.mrtev&&q.bi==null&&q.p.distanceTo(poz)<16)){ui.hlaska('Teď ne. Někdo je blízko.',3);return}if(U.jeVlna(s)){ui.hlaska('Dnes v noci se spát nedá.',3);return}if(!stavba.kryto()){ui.hlaska('Spát jde v domě, nebo ve stavbě se stropem a bez otevřené cesty dovnitř.',4);return}if(!noc()&&s.pz.sily>85){ui.hlaska('Na spaní je brzy.',3);return}
    ui.spanek({venku:true,vchodu:1,zatluceno:1,noc:noc(),pozde:noc()||s.hodina>17},h=>{c.presun={krok(){}};c.tma(true);k.po(900,()=>{const r=P.spanek(s,{doHodin:h,vchody:[]});nep.odstran(q=>q.bi==null);c.presun=null;pocasi.nastav();c.hned();c.cas0(s.hodina,true);c.tma(false);if(r.proc==='smrt'){smrt(r.ud.find(u=>u.startsWith('smrt:'))?.slice(5)||'hlad');return}for(const u of r.ud)if(u==='rano')rano();ui.hlaska(r.ud.includes('rano')?`Den ${s.pz.den}. Noc je za tebou.`:'Pár hodin spánku pomohlo.',5);k.zaloha();k.uloz()})})}
  function lehni(){if(!domy.D){lehniVenku();return}const s=S(),p=s.pz;if(nep.utoci||nep.seznam.some(q=>!q.mrtev&&nep.tady(q)&&q.n===domy.n&&q.p.distanceTo(poz)<13)){ui.hlaska('Teď ne. Někdo je blízko.',3);return}if(!noc()&&p.sily>85){ui.hlaska('Na spaní je brzy.',3);return}
    const l=vchodyKe(),z=l.filter(e=>P.pevnost(s,P.klicV(domy.D.bi,e.id))).length;ui.spanek({vchodu:l.length,zatluceno:z,noc:noc(),pozde:noc()||s.hodina>17},(h)=>spi(h))}
  function spi(h){const s=S(),D=domy.D;s.pz.domov={bi:D.bi,n:domy.n,x:poz.x,z:poz.z};c.presun={krok(){}};c.tma(true);k.po(900,()=>{const r=P.spanek(s,{doHodin:h,vchody:vchodyKe().map(e=>P.klicV(D.bi,e.id))});nep.odstran(q=>q.bi==null);nep.fronta.length=0;c.presun=null;pocasi.nastav();c.hned();c.cas0(s.hodina,true);c.tma(false);obnovBarikady();vera.obnov();if(r.proc==='smrt'){smrt(r.ud.find(u=>u.startsWith('smrt:'))?.slice(5)||'hlad');return}for(const u of r.ud)if(u==='rano')rano();
      if(r.proc==='vpad'){const vcas=U.veraDoma(s,D.bi)||uto.alarmDole(D.bi),e=D.vchody.find(e=>P.klicV(D.bi,e.id)===r.vchod);for(let i=0;i<(s.obt==='klid'?1:1+min(2,s.pz.den>>1));i++)nep.uVchodu({typ:P.druh(s),za:(vcas?7:.4)+i*2.2,e,bi:D.bi,n:0,x:e.x,y:D.y0,z:e.z});c.zvuk.trisk();zaVpad=P.zaKolikPrijdou(s);if(vcas&&!U.veraDoma(s,D.bi))c.zvuk.plechovky(.6);ui.hlaska(U.veraDoma(s,D.bi)?'Věra tě budí. Někdo se dobývá dovnitř!':vcas?'Probudily tě plechovky. Někdo se dobývá dovnitř!':'Probudila tě rána. Někdo je v domě!',5)}
      else{ui.hlaska(r.proc==='hlad'?s.pz.voda<=3?'Probudila tě žízeň.':'Probudil tě hlad.':r.ud.includes('rano')?`Den ${s.pz.den}. Noc je za tebou.`:noc()?'Je ještě tma.':'Pár hodin spánku pomohlo.',5);k.zaloha();if(r.proc==='vyspal'&&s.pz.body&&U.nabidka(s).length)k.po(900,()=>{if(!ui.otevreno&&!mrtev&&!nep.utoci)ui.zkusenost(s,nauc)})}k.uloz()})}
  function nauc(j){if(!U.nauc(S(),j))return false;c.zvuk.sebrat();k.uloz();return true}

  // ---------- oheň a pasti ----------
  function rozbila(p,co){if(co==='budik'){uto.zazvon(p);return}if(co==='svetlice'){nosic.zapal(p);return}const D=domy.D,y=D?D.y0+domy.n*D.fh:mesto.vyska(p.x,p.z),g=castice('ohen');g.position.set(p.x,y+.05,p.z);ko.add(g);ohne.push({g,x:p.x,z:p.z,t:0,za:0,bi:D?D.bi:null,n:D?domy.n:0});c.zvuk.sklo();c.zvuk.vzplanuti();c.zablesk(.8);nep.hluk(26,p.x,p.z)}
  function krokOhne(dt){let sv=null,mv=1e9;for(const o of [...ohne]){o.t+=dt;const tu=(domy.D?.bi??null)===o.bi;o.g.visible=tu;o.g.jas.value=min(1,(P0.cas-o.t)*.6,o.t*3)*(.9+.1*sin(o.t*23));if(tu){const d=hypot(o.x-poz.x,o.z-poz.z);if(d<mv){mv=d;sv={x:o.x,y:o.g.position.y,z:o.z,j:o.g.jas.value}}}if(o.t>P0.cas){o.g.removeFromParent();o.g.geometry.dispose();o.g.material.dispose();ohne=ohne.filter(q=>q!==o);continue}
      if((o.za-=dt)<0){o.za=.25;if(tu)c.zvuk.ohen(tisk(o.x,o.z));for(const q of nep.okolo(o.x,o.z,P0.polomer,o.bi,o.n)){q.hori=3.2;nep.zran(q,P0.rana,{ohen:true})}
        if(tu&&(o.bi==null||o.n===domy.n)&&hypot(poz.x-o.x,poz.z-o.z)<P0.polomer*.75){c.zvuk.bolest();if(B.zran(S().boj,4,S().obt)){smrt('mrtvi');return}}}}
    c.zar(sv||nosic.svetlo||uto.svetlo);if((zaOhen2-=dt)<0){zaOhen2=.3;for(const q of nep.seznam)if(q.hori>0&&!q.mrtev){q.hori-=.3;nep.zran(q,4,{ohen:true})}}}
  const P0=OHEN;let zaOhen2=0;
  function hodLahev(){const b=S().boj;if(!B.kolik(b,'molotov')){ui.hlaska('Nemáš zápalnou láhev. Vyrobíš ji v batohu.',3);return}if(boj.zanepr||zat)return;if(boj.hod('molotov'))B.uber(b,'molotov')}
  function hodBudik(){const b=S().boj;if(!B.kolik(b,'budik')){ui.hlaska('Nemáš budík. Hledej ve skříních a v zásuvkách.',3);return}if(boj.zanepr||zat)return;if(boj.hod('budik'))B.uber(b,'budik')}
  function hodSvetlici(){const b=S().boj;if(!B.kolik(b,'svetlice')){ui.hlaska('Nemáš světlici. Hledej v bednách.',3);return}if(boj.zanepr||zat)return;if(boj.hod('svetlice'))B.uber(b,'svetlice')}
  function nasadTlumic(){const b=S().boj;if(!b.zbrane.includes('pistole')){ui.hlaska('Tlumič patří na pistoli a tu nemáš.',3);return false}if(!B.nasadTlumic(b)){ui.hlaska('Tlumič na pistoli ještě drží.',3);return false}c.zvuk.zamek();k.uloz();return true}
  function polozPast(){const b=S().boj,D=domy.D,u=c.kde().uhel;if(!B.kolik(b,'past')){ui.hlaska('Nemáš prkno s hřebíky. Vyrobíš ho v batohu.',3);return}const x=poz.x-sin(u)*.95,z=poz.z-cos(u)*.95;if(D&&!domy.vidi(poz.x,poz.z,x,z)||!D&&mesto.dum(x,z)<.2){ui.hlaska('Tady není místo.',2);return}
    B.uber(b,'past');pz().pasti.push({x,z,y:D?D.y0+domy.n*D.fh:mesto.vyska(x,z),bi:D?D.bi:null,n:D?domy.n:0,u});c.zvuk.narazDo();obnovPasti();k.uloz()}
  function obnovPasti(){for(const m of pastM)m.removeFromParent();pastM=pz().pasti.map(q=>{const m=vec('past',{value:q.bi==null?.8:.4});m.position.set(q.x,q.y+.004,q.z);m.rotation.y=(q.u||0)+PI/2;m.past=q;ko.add(m);return m})}
  function krokPasti(){const l=pz().pasti;if(!l.length)return;const bi=domy.D?.bi??null;for(const m of pastM)m.visible=m.past.bi===bi;for(const q of [...l])for(const w of nep.okolo(q.x,q.z,.55,q.bi,q.n)){nep.zran(w,60,{noha:true});w.pauza=1.4;w.otres=.9;c.zvuk.trisk();l.splice(l.indexOf(q),1);obnovPasti();break}}

  // ---------- shoz zásob ----------
  function novyShoz(){const m=nep.misto(105,190)||nep.misto(60,230);if(!m)return;pz().shoz={x:m[0],z:m[1],den:pz().den,vybrano:false};strazeno=false;vrt=11;obnovShoz();ui.hlaska('Nad městem přeletěl vrtulník. Bedna je označená na mapě.',7)}
  function obnovShoz(){if(bedna){bedna.removeFromParent();bedna=null}const q=pz().shoz;if(!q)return;bedna=new T.Group();const b=vec('bedna',{value:.9}),y=mesto.vyska(q.x,q.z);b.rotation.y=.6;bedna.add(b);
    const s=new T.SphereGeometry(1.7,18,6,0,PI*2,0,PI*.5),A=s.attributes.position;for(let i=0;i<A.count;i++){const x=A.getX(i),z=A.getZ(i),h=A.getY(i);A.setXYZ(i,x*1.25,max(.03,h*.16+.10*sin(x*4.1+z*2.7)+.07*sin(z*6.3-x*3)),z*.95)}s.computeVertexNormals();const d=new Dily();d.pridej(s,0xb9b3a0);for(const [x,z] of [[.4,.3],[.4,-.25],[-.35,.1]])d.tyc([x-1.9,.45,z],[-.5+x,.10,z*2.4],.008,0x9a927c,5);const p=new T.Mesh(d.hotovo(),latkaVeci({svit:{value:.95}}));p.material.side=T.DoubleSide;p.position.x=2.5;p.receiveShadow=true;p.renderOrder=1;bedna.add(p);
    if(!q.vybrano){const w=castice('kour');w.position.y=.5;w.position.x=-.6;bedna.add(w)}bedna.position.set(q.x,y,q.z);ko.add(bedna)}
  function vyberShoz(){const s=S(),q=pz().shoz,nalez=[],b=s.boj,zb=[];q.vybrano=true;for(const [j,n] of P.obsahShozu(s)){if(j==='baterie'){s.nahradni+=n;nalez.push([j,n]);continue}const v=B.pridej(b,j,n);if(v)nalez.push([j,v]);if(v<n&&B.VECI[j].druh!=='zbran')zb.push([j,n-v])}s.nahradni++;nalez.push(['baterie',1]);boj.ukazNalez(nalez,[]);if(zb.length){nosic.polozZbytek(zb,{x:q.x+1.1,y:mesto.vyska(q.x+1.1,q.z),z:q.z,bi:null,n:0});ui.hlaska('Víc neuneseš. Zbytek leží vedle bedny.',5)}obnovShoz();splneno();k.zaloha();k.uloz()}
  function krokShoz(dt){const q=pz().shoz;if(vrt>0){vrt-=dt;if((zaVrt-=dt)<0){zaVrt=.082;const t=11-vrt;c.zvuk.vrtulnik(max(0,sin(min(1,t/11)*PI))*(domy.D?.35:1),sin(t*.5-2)*.7)}}
    if(q&&!q.vybrano&&!strazeno&&!domy.D&&hypot(q.x-poz.x,q.z-poz.z)<62){strazeno=true;const n=S().obt==='klid'?1:2+min(3,pz().den>>1);for(let i=0;i<n;i++){const u=random()*6.28,r=2.5+random()*6,m={x:q.x+sin(u)*r,z:q.z+cos(u)*r};mesto.vytlac(m);const w=nep.novy(P.druh(S()),m.x,mesto.vyska(m.x,m.z),m.z);w.cekej=6+random()*8}}}

  // ---------- loď a konec ----------
  const lod=vytvorLod({c,ui,nep:()=>nep,trvani:()=>S().obt==='klid'?25:66,pasazer:()=>pz().vera.stav===2&&vera?.data?vytvorVeru3D(vera.data):null,vlny:()=>S().obt==='klid'?[[14,'chodec',2]]:[[62,'chodec',3],[47,'bezec',2],[35,'chodec',3],[24,'obr',1],[13,'bezec',3]],nastoupil(){jizda.sesedni();f().konec=true;nep.zakaz=true;nep.vycisti();k.finale()}});
  const splneno=()=>{for(const j of P.splnene(S()))if(j==='vydrz')ui.hlaska('Sedm nocí je pryč. Loď čeká na znamení z přístavu.',6)};
  function rano(){const s=S();kopani.obnov();zver.obnovSber();c.zvuk.budik();splneno();if(s.pz.den>=2&&!(s.fakta.vydrz&&!s.fakta.konec&&lod.je))novyShoz()}
  function smrt(proc){if(mrtev)return;jizda.sesedni();mrtev=true;pz().mrtev=true;zrusZat();nep.zakaz=true;c.zvuk.varovani();boj.ruka.g.visible=false;k.smrt(proc)}
  function hud(){const s=S(),p=s.pz,d=(id,v,malo)=>{const e=$(id);e.querySelector('i').style.width=v+'%';e.querySelector('b').textContent=round(v)+' %';e.classList.toggle('malo',malo)};d('#ukJidlo',p.jidlo,p.jidlo<=25);d('#ukVoda',p.voda,p.voda<=25);d('#ukSily',p.sily,p.sily<=25);$('#ukNakaza').hidden=p.nakaza<=0;d('#ukNakaza',p.nakaza,p.nakaza>=50);
    const h=floor(s.hodina),m=floor((s.hodina-h)*60/10)*10,e=$('#denHry');e.querySelector('b').textContent=p.den;e.querySelector('span').textContent=`${h}:${String(m).padStart(2,'0')}`;{const w=U.pocasi(s),W=U.POCASI[w.sila>.25?w.druh:'jasno'],doba={den:'',soumrak:'🌆',noc:'🌙'}[P.POPIS_DOBY(s.hodina)];e.querySelector('i').textContent=doba+(W===U.POCASI.jasno&&doba?'':W.ikona)+(U.jeHorda(p.den)&&s.hodina>=12?'⚠️':'');e.title=W.nazev}e.classList.toggle('noc',noc());e.classList.toggle('krvava',U.krvavost(s)>.3);{const q=$('#ukUroven');q.querySelector('b').textContent=p.uroven;q.querySelector('.pruh i').style.width=podil(s)*100+'%';q.classList.toggle('novy',p.body>0)}$('#ukMrtvi b').textContent=p.zabito}

  // co zrovna přišlo ve vysílačce; mezi zprávami je pauza a při útoku mlčí
  function krokRadio(dt){if((zaRadio-=dt)>0)return;zaRadio=1.5;if(ui.otevreno||nep.utoci)return;const v=U.novaZprava(S());if(!v)return;zaRadio=16;ui.vysilacka(v);c.zvuk.vysilacka(v.kdo!=='Šum');k.uloz()}
  function krokHorda(){const s=S(),d=s.pz.den;if(!U.jeHorda(d)||sirenaDen===d||s.hodina<19||s.hodina>19.5)return;sirenaDen=d;c.zvuk.sirena();ui.hlaska(U.jeKrvava(d)?'Siréna. Dnes v deset večer zrudne nebe a půjdou všichni po tobě.':'Siréna. Jde sem dav a dnes jich bude mnohem víc.',U.jeKrvava(d)?9:6)}
  let bylaVlna=false;function krokVlny(){const v=U.jeVlna(S());if(v===bylaVlna)return;bylaVlna=v;if(v){c.zvuk.sirena();zaVenku=1;zaVpad=min(zaVpad,6);ui.hlaska('Nebe zrudlo. Do čtyř do rána vědí, kde jsi.',7)}else ui.hlaska('Nebe bledne. Vlna je pryč.',6)}
  // zavírací doba: kdo zůstal v obchodě, jde ven
  function krokObchodu(dt){if(!obchodnik.zavirame()){zaVyhnat=0;return}if(!zaVyhnat){zaVyhnat=12;ui.hlaska('Hryhorij zavírá. Máš chvilku, pak tě vyvede ven.',5)}if((zaVyhnat-=dt)<=0){const D=domy.D,e=D.vchody.reduce((a,b)=>hypot(b.x-poz.x,b.z-poz.z)<hypot(a.x-poz.x,a.z-poz.z)?b:a);zaVyhnat=0;c.zvuk.dvere();c.postav({x:e.ven[0],z:e.ven[1],u:atan2(-e.nx,-e.nz),s:0});api.vysel();ui.hlaska('Obchod je do šesti ráno zavřený.',4)}}

  const api={boj,uto,vera,nosic,stavba,kopani,obchodnik,zver,jizda,proud,pravidla:P,get CILE(){return lod.cil(boj.cile)},volny:()=>jizda.jede?jizda.slez:uto.reka(),
    async nacti(){domy.vyjdi();domy.zapomen();domy.zvlast=()=>null;await boj.nacti();await nactiPostavy('mrtvi');await vera.nacti();await obchodnik.nacti();const g=new T.Group();g.add(vec('bedna'),castice('ohen'),castice('kour'),castice('plamen'),castice('svetlice'),castice('vyfuk'),stavba.vzorky(),kopani.vzorky(),await zver.nacti());await c.preloz(g)},
    start(){boj.start();{const f0=domy.poPatre;domy.poPatre=n=>{kopani.patro(n);f0(n)}}stavba.obnov();kopani.obnov();bylaVlna=U.jeVlna(S());document.body.classList.add('preziti');obnovPasti();obnovShoz();uto.obnov();nosic.obnov();nosic.masky();pocasi.nastav();splneno();if(f().pristav&&!f().konec)lod.zacni();hud()},
    klavesa(kod){if(jizda.jede&&/^(?:Digit[1-4]|Numpad[1-4]|KeyR|KeyQ)$/.test(kod)){if(kod==='KeyR')jizda.zazvon();else ui.hlaska('Na kole na to nemáš volné ruce.',2);return true}if(stavba.rezim){if(kod==='KeyR'){stavba.otoc();return true}if(kod==='KeyQ'){if(!stavba.dalsi(1))ui.hlaska('Tahle věc má jen jeden tvar.',2);return true}}if(kod==='KeyQ'){if(!zatCo)ui.hlaska('Zatlouct jde vchod nebo zavřené dveře, a to zevnitř.',3);else zacniZat();return true}const m=/^(?:Digit|Numpad)([5-9])$/.exec(kod);if(m){nosic.slot(m[1]-5);return true}if(/^(?:Digit|Numpad)[1-4]$/.test(kod))stavba.vypni();return boj.klavesa(kod)},
    kolecko:s=>!!stavba.rezim&&stavba.dalsi(s),pad(v){if(v<8.4)return;c.zvuk.bolest();if(B.zran(S().boj,(v-7.6)*11,S().obt))smrt('mrtvi')},obchodZavreny:bi=>bi===OBCHOD.bi&&!obchodnik.otevreno(),
    zatluc:zacniZat,hodLahev,polozPast,hodBudik,nasadTlumic,nauc,postavVec:j=>uto.postav(j),odbedni,zabedneno:(e)=>!!domy.D&&P.pevnost(S(),P.klicV(domy.D.bi,e.id))>0,zavreno:(bi,e)=>P.pevnost(S(),P.klicV(bi,e.id))>0,
    vyrob(j){const r=S().boj.ruka;if(!P.vyrob(S(),j))return false;c.zvuk.sebrat();zkus(XP.vyroba);if(r!==S().boj.ruka)boj.znovuVyber();k.uloz();return true},smiBezet:()=>P.smiBezet(S()),tempo:()=>P.tempoChuze(S()),
    nebezpeci:D=>D.bi===OBCHOD.bi?0:Y.stupenDomu(D),
    vesel(D){const st=D.bi===OBCHOD.bi?0:Y.stupenDomu(D);if(st>=3&&!(D.bi===varoval))ui.hlaska('Tady jich bude víc. Nebezpečí:',5,'☠'.repeat(st));varoval=D.bi;jizda.sesedni();stavba.vypni();kopani.patro(domy.n);boj.vesel(D);obchodnik.obnov();obnovBarikady();vera.obnov();zaVpad=noc()?10+random()*12:P.zaKolikPrijdou(S())},vysel(){boj.vysel();obchodnik.obnov();obnovBarikady();vera.skryj();zrusZat();zaVenku=2},
    znacky(){const o=[],s=S(),q=s.pz.shoz;if(q&&!q.vybrano)o.push({x:q.x,z:q.z,znak:'📦'});{const w=s.pz.vec.find(w=>w.typ==='kolo');if(w&&!jizda.jede)o.push({x:w.x,z:w.z,znak:'🚲'})}o.push(...nosic.znacky(),...obchodnik.znacky());if(s.pz.vec.some(w=>w.bi==null&&(U.PRACE.includes(w.typ)||w.typ==='ohniste'))){const w=s.pz.vec.find(w=>w.bi==null&&(U.PRACE.includes(w.typ)||w.typ==='ohniste'));o.push({x:w.x,z:w.z,znak:'🏕️'})}if(s.pz.vera.stav===1)o.push({x:POSTA.misto[0],z:POSTA.misto[1],znak:'🩺'});if(s.fakta.vydrz&&!s.fakta.konec)o.push({x:PRISTAV[0],z:PRISTAV[1],znak:'⚓'});const uz=new Set();for(const key of Object.keys(s.pz.barikady)){const m=/^v\|(\d+)\./.exec(key);if(!m||uz.has(m[1]))continue;uz.add(m[1]);const d=domy.stredy[+m[1]];if(d)o.push({x:d.x,z:d.z,znak:'🏠'})}return o},
    // události z pravidel; true = vyřízeno tady
    udalost(u){if(u.startsWith('smrt:')){smrt(u.slice(5));return true}if(u.startsWith('hotovo:')){const j=u.slice(7);ui.hlaska(P.RECEPTY[j]?.u==='ohniste'?'Uvařeno:':'Pracoviště dokončilo:',3,B.VECI[j]?.nazev);return true}if(u.startsWith('zraje:')){ui.hlaska('Na záhonu dozrálo:',4,B.VECI[u.slice(6)]?.nazev);return true}if(u==='benzin'){ui.hlaska('Elektrocentrále došel benzin.',5);return true}
      switch(u){case 'rano':rano();vera.obnov();ui.hlaska(`Den ${pz().den}. Noc je za tebou.`,5);if(pz().body)k.po(5600,()=>ui.hlaska('Máš bod zkušeností. Vybereš si v deníku.',5));k.zaloha();return true;case 'lampa':ui.hlaska('Lampa dohořela.',3);return true;case 'filtr':ui.hlaska('V masce se vyměnil filtr.',3);return true;case 'filtrKonec':c.zvuk.varovani();ui.hlaska('Filtr v masce je pryč. Další v batohu nemáš.',5);return true;case 'noc':c.zvuk.budik();ui.hlaska('Padla tma. Teď jsou rychlejší a je jich víc.',5);return true;case 'soumrak':ui.hlaska('Za chvíli se setmí. Najdi úkryt a zatluč vchod.',6);return true;
        case 'hlad':ui.hlaska('Máš hlad.',4);return true;case 'zizen':ui.hlaska('Máš žízeň.',4);return true;case 'unava':ui.hlaska('Docházejí ti síly. Chce to spánek.',4);return true;case 'nakaza50':ui.hlaska('Třese tě zimnice. Bez antibiotik se to nezlepší.',5);return true;case 'nakaza80':c.zvuk.varovani();ui.hlaska('Horečka je zlá. Antibiotika, a hned.',6);return true;
        case 'limit':S().davka=55;c.zvuk.varovani();if(B.zran(S().boj,30,S().obt))smrt('mrtvi');else ui.hlaska('Dávka je moc vysoká a dělá se ti zle. Pryč odsud.',5);return true}return false},
    krok(dt,h){const s=S();if(mrtev)return;sviti=h.sviti;boj.krok(dt,h);if(S()!==s||mrtev)return;zver.krok(dt,h,noc());if(mrtev)return;jizda.krok(dt);proud.krok(dt);krokZat(dt);pocasi.krok(dt);uto.krok(dt);nosic.krok(dt);vera.krok(dt);krokRadio(dt);krokHorda();krokVlny();stavba.krok(dt);if(mrtev)return;kopani.krok(dt);obchodnik.krok(dt);krokObchodu(dt);zaStopa-=dt;if((zaUloz-=dt)<0){zaUloz=1e9;k.uloz()}if(domy.D&&domy.D.bi!==OBCHOD.bi)oblehani(dt);krokOhne(dt);if(mrtev)return;krokPasti();krokShoz(dt);if((hudZa-=dt)<0){hudZa=.25;hud();nosic.hud();splneno()}
      if(s.fakta.vydrz&&!s.fakta.pristav&&!s.fakta.konec&&lod.uPristavu(20)){s.fakta.pristav=true;lod.zacni();k.hotovo('Na obzoru je loď. Vydrž, než přirazí.',6)}lod.krok(dt)},
    odpluj:t=>lod.odpluj(t),
    zrus(){c.zar(null);zver.zrus();jizda.zrus();proud.zrus();stavba.zrus();kopani.zrus();obchodnik.zrus();boj.zrus();lod.zrus();uto.zrus();nosic.zrus();vera.zrus();pocasi.zrus();$('#vysilacka').hidden=true;c.svet.remove(ko);for(const m of barM)m.removeFromParent();document.body.classList.remove('preziti');$('#zatluc').hidden=true;domy.vyjdi();domy.zapomen()},
    _test:{pocasi,smrt,spi,rano,novyShoz,oblehani,zkus,stopa,get zatCo(){return zatCo},set zaVpad(v){zaVpad=v},vchodyKe,get ohne(){return ohne}}};
  return api}
