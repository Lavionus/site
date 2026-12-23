// Poslední zvonění – řízení hry: spojuje pravidla (jadro.js), předměty (svet.js) a okna (ui.js) se scénou z main.js.
// Přidat věc = místo v pribeh.js (MISTA_VECI), model ve svet.js a řádek v CILE níže.
import * as J from './jadro.js';
import {MISTA_VECI as MV,VZPOMINKY,PISNICKA} from './pribeh.js';
import {vytvorSvet} from './svet.js';
import {vytvorUi} from './ui.js';
import {vytvorKap2} from './kap2.js';
import {stanoviste} from '../mesto/mista.js';

const KLICE={1:'webapp_hra_pripjat',2:'webapp_hra_pripjat_2'}, {min,max,hypot,exp}=Math;
const uloziste={cti(kap){try{return J.nacti(localStorage.getItem(KLICE[kap]))}catch{return null}},pis(s){try{localStorage.setItem(KLICE[s.kap],JSON.stringify({...s,tony:[],kdy:Date.now()}))}catch{}},smaz(kap){try{localStorage.removeItem(KLICE[kap])}catch{}}};
// Ve 2. kapitole je škola ve stavu po dohrání první
const PO_PRVNI={fakta:Object.fromEntries(['sesit','klic','mriz','kolo','ventil','vypusteno','klicek','srdce','nasazeno','konec'].map(k=>[k,true])),sebrane:['b1','b2','b3','b4']};
const HLASKY={chybiKlic:'Mříž je zamčená. Klíč tu nikde není.',chybiKolo:'Na ventilu chybí kolo. Holou rukou s ním nikdo nehne.',kalnaVoda:'Voda je tu kalná a není v ní nic vidět.',chybiKlicek:'Krabička je zamčená na malý klíček.',chybiSrdce:'Zvonu chybí srdce. Takhle nezazvoní.',
  slabaBaterie:'Baterka slábne. Poohlédni se po náhradní baterii.',vymenaBaterie:'Vyměnil se článek v baterce.',prazdnaBaterie:'Baterka je skoro mrtvá.',davka50:'Polovina denního limitu je pryč.',davka80:'Dozimetr varuje: do limitu zbývá málo.'};

export function vytvorHru(c){
  const {T}=c;let s=null,sv=null,k2=null,cil=null,drzeno=0,ulozZa=15,zmerZa=0,casZa=0,odtekaZa=0,udalost=0,smery=[],atlas=null,volny=null;
  const ui=vytvorUi({priZavreni(){c.filtr('');c.poZavreni()}});
  const uloz=()=>{if(!s||s.fakta.konec)return;s.kde=c.kde();uloziste.pis(s)};
  const po=(ms,f)=>{const moje=s;setTimeout(()=>{if(s===moje&&s)f()},ms)};
  const skola=()=>s.kap===2?PO_PRVNI:s;
  const hotovo=(text,sek)=>{sv.podleStavu(skola());c.stin();if(text)ui.hlaska(text,sek);uloz()};

  // ---------- co jde použít ----------
  const vzpom=k=>({p:MV['v_'+k],popis:()=>s.vzpominky.includes(k)?null:'Prohlédnout',tajne:!(['bryle','trida','diplom','rozhlas','lodka'].includes(k)),akce(){J.vzpominka(s,k);c.zvuk.ozvena(VZPOMINKY[k].zvuk,PISNICKA);c.filtr('ozvena');ui.vzpominka(k,s.vzpominky.length);uloz()}});
  const bat=k=>({p:MV[k],popis:()=>s.sebrane.includes(k)||s.obt==='klid'?null:'Vzít baterie',akce(){J.seberBaterii(s,k);c.zvuk.sebrat();hotovo('Máš náhradní baterie. Vymění se samy.')}});
  const potrebuje=(co,dal)=>{const o=J.pouzij(s,co);if(!o.ok){c.zvuk.nejde();ui.hlaska(HLASKY[o.proc]);return false}dal();return true};
  const CILE={
    sesit:{p:MV.sesit,popis:()=>s.fakta.sesit?null:'Vzít sešit',akce(){J.pouzij(s,'sesit');c.zvuk.papir();hotovo();ui.dokument('sesit')}},
    klavir:{p:MV.klavir,dosah:2.1,popis:()=>s.fakta.klic?'Zahrát si na klavír':'Hrát na klavír',akce(){ui.klavir(s,n=>{c.zvuk.klavir(n);if(J.ton(s,n))po(700,()=>{c.zvuk.zamek();c.zvuk.sebrat();ui.zavri();hotovo('V klavíru cvaklo a pod klávesami vypadl klíč. Bereš si ho.',6)})})}},
    mriz:{p:MV.mriz,dosah:2.2,popis:()=>s.fakta.mriz?null:s.fakta.klic?'Odemknout mříž':'Zkusit mříž',akce(){potrebuje('mriz',()=>{c.zvuk.zamek();po(500,()=>c.zvuk.mriz());hotovo('Mříž se se skřípěním otevřela.')})}},
    bedna:{p:MV.bedna,dosah:2.6,popis:()=>s.fakta.kolo?null:'Prohlédnout zámek bedny',akce(){const z=k=>{if(!J.kod(s,k)){c.zvuk.nejde();return false}c.zvuk.zamek();ui.zavri();hotovo('V bedně leží litinové kolo od ventilu. Bereš si ho.',5);return true};z.klik=()=>c.zvuk.klik();ui.zamek(z)}},
    ventil:{p:MV.ventil,dosah:2.3,popis:()=>s.fakta.vypusteno?null:s.fakta.ventil?'Držet a otáčet ventilem':'Nasadit kolo',drzet:()=>!!s.fakta.ventil,
      akce(){potrebuje('ventil',()=>{c.zvuk.zamek();hotovo('Kolo sedí. Teď s ním otočit.')})},toc(dt){sv.tocKolem(dt*2.2);if((udalost-=dt)<0){udalost=.42;c.zvuk.ventil()}c.stin()},hotovo(){J.pouzij(s,'ventil');odtekaZa=14;c.zvuk.odtok(true);hotovo('V potrubí zahučelo a voda začala klesat.',5)}},
    klicek:{p:MV.klicek,dosah:2.7,popis:()=>s.fakta.klicek||odtekaZa>4?null:s.fakta.vypusteno?'Vzít klíček':'Sáhnout do vody',akce(){potrebuje('klicek',()=>{c.zvuk.sebrat();hotovo('Klíček na modré stužce. Přesně jak psal.')})}},
    krabicka:{p:MV.krabicka,dosah:2.7,jen:'vez',popis:()=>s.fakta.srdce?null:s.fakta.klicek?'Odemknout krabičku':'Prohlédnout krabičku',akce(){potrebuje('krabicka',()=>{c.zvuk.zamek();hotovo();po(700,()=>{c.zvuk.skrinka(PISNICKA,.04);ui.dokument('vzkaz',()=>ui.hlaska('V krabičce zůstalo srdce školního zvonu.',5))})})}},
    zvon:{p:MV.zvon,dosah:2.3,popis:()=>s.fakta.konec?'Zazvonit':s.fakta.nasazeno?'Zazvonit':s.fakta.srdce?'Nasadit srdce zvonu':'Prohlédnout zvon',akce(){
      if(s.fakta.konec){sv.zhoupni();c.zvuk.zvon(.8);return}const uz=!!s.fakta.nasazeno;potrebuje('zvon',()=>{if(!uz){c.zvuk.zamek();hotovo('Srdce je zpátky na svém místě. Zatáhni za provázek.');return}
        sv.zhoupni();c.zvuk.zvon(.7+.15*s.zazvoneno);if(s.fakta.konec)finale();else uloz()})}},
    ...Object.fromEntries(Object.keys(VZPOMINKY).map(k=>['v_'+k,vzpom(k)])),b1:bat('b1'),b2:bat('b2'),b3:bat('b3'),b4:bat('b4'),
  };
  CILE.v_hodiny.dosah=9;CILE.v_hodiny.uhel=.07;CILE.v_masky.dosah=2.6;CILE.v_kresba.dosah=2.4;CILE.v_rozhlas.dosah=2.3;CILE.v_diplom.dosah=2.3;CILE.v_lodka.dosah=2.8;
  const cile=()=>k2?k2.CILE:CILE;
  const mist=(x,z)=>!c.vSkole(x,z)||c.strecha()?4:x<8.16?0:x<12.12?1:z>0?2:3;

  // Nejlepší cíl před očima: nejdřív ten, na který se hráč dívá nejpřesněji
  const vp=new T.Vector3(),vs=new T.Vector3(),pc=new T.Vector3();
  function najdi(){
    const k=c.kam;vs.set(0,0,-1).applyQuaternion(k.quaternion);const odM=mist(k.position.x,k.position.z);let nej=null,m=9;smery=[];
    for(const [jm,o] of Object.entries(cile())){
      pc.fromArray(o.p);if(jm==='v_lodka')pc.copy(sv.v.v_lodka.position);if(jm==='klicek'&&!s.fakta.vypusteno)pc.y=c.H.hladina;
      vp.copy(pc).sub(k.position);const d=vp.length();if(d>(o.dosah||2.4)+2.2||mist(pc.x,pc.z)!==odM&&jm!=='mriz')continue;if(o.jen==='vez'&&!c.naVezi())continue;const t=o.popis();if(!t)continue;
      const u=vp.dot(vs)/d,meze=o.uhel||min(.75,.16+.42/max(.6,d)),uh=Math.acos(min(1,u));
      if(d<=(o.dosah||2.4)&&uh<meze&&uh/meze<m){m=uh/meze;nej=jm}
      if(!o.tajne&&d<4.2&&u>.2){vp.copy(pc).project(k);const w=c.sirka(),h=c.vyskaOkna();smery.push({jm,x:(vp.x*.5+.5)*w,y:(-.5*vp.y+.5)*h,a:min(1,(4.4-d)*.8)})}}
    volny=nej?null:k2?.volny()||null;if(volny)nej='volny';if(nej!==cil){cil=nej;drzeno=0;ui.drzeni(null)}
    ui.znacky(smery.map(q=>({...q,cil:q.jm===cil})))}

  const co=()=>cil==='volny'?volny:cile()[cil];
  function finale2(){ // sedmý snímek: krátká ozvěna a společný list všech fotek
    uloziste.smaz(2);k2.ukaz();ui.hud(s,0);ui.znacky([]);ui.hlaska('');let t=0;c.presun={krok(dt){t+=dt;if(t>1.2&&!this.a){this.a=1;c.zvuk.ozvena('vitr',PISNICKA);c.zvuk.zvon(.35);c.filtr('ozvena')}
      if(t>6.5){c.presun=null;ui.zaver2(s,k2,{znovu:()=>c.nova(s.obt,2),volne:()=>ui.hlaska('Město je teď tvoje. Můžeš dohledat zbylé vzpomínky.',6)})}}}}
  function finale(){
    if(s.kap===2){finale2();return}
    uloziste.smaz(1);ui.hud(s,0);ui.znacky([]);ui.hlaska('');c.zvuk.odtok(false);const h0=s.hodina;let t=0;c.presun={krok(dt){t+=dt;const q=min(1,t/7),e=q*q*(3-2*q);const h=h0+(9.75-h0)*e;c.cas0(h);if(t>2.2&&!this.a){this.a=1;c.zvuk.ozvena('voda',PISNICKA);c.filtr('ozvena')}
      if(t>9){c.presun=null;s.hodina=9.75;ui.zaver(s,{znovu:()=>c.nova(s.obt,1),dal:()=>c.nova(s.obt,2),volne:()=>ui.hlaska('Škola je teď tvoje. Můžeš dohledat zbylé vzpomínky.',6)})}}}}

  const api={
    ui,get bezi(){return !!s},get stav(){return s},
    ulozena:kap=>uloziste.cti(kap),
    posledniUlozena(){const a=uloziste.cti(1),b=uloziste.cti(2);return !a?b&&2:!b?1:(b.kdy||0)>(a.kdy||0)?2:1},
    blokuje:()=>!!s&&(!!ui.otevreno||!!c.presun),
    async start(obt,pokracuj,kap=1){
      if(!atlas)atlas=await c.obrazek('hra/atlas.webp');if(s)api.konec(true);s=(pokracuj&&uloziste.cti(kap))||J.novaHra(obt,kap);odtekaZa=0;cil=null;sv=vytvorSvet(c,atlas);sv.podleStavu(skola(),true);
      if(s.kap===2){const moje=s;k2=vytvorKap2({c,ui,stav:()=>s,uloz,hotovo,po,finale});c.presun={krok(){}};c.cekej(true);try{await k2.vyvolej(c.prubeh)}finally{c.cekej(false);c.presun=null}if(s!==moje)return;k2.start()}
      ui.ukazHud(true);ui._u=null;ui.hud(s,0);c.cas0(s.hodina);if(s.kde)c.postav(s.kde);else if(k2)c.postav({x:10.1,z:2.4,u:.0,s:-.03});else c.postav({x:4.4,z:10.6,u:.53,s:-.1});k2?.ukaz();if(!pokracuj)ui.dokument(k2?'dopis2':'dopis',()=>ui.hlaska(k2?'Dveře ven jsou na konci chodby.':'Rozhlédni se kolem. Co jde použít, ukáže tečka.',6));uloz()},
    konec(tise){if(!s)return;uloz();c.presun=null;c.zvuk.odtok(false);sv.zrus();k2?.zrus();s=sv=k2=null;cil=null;if(ui.otevreno)ui.zavri();ui.ukazHud(false);ui.drzeni(null);c.filtr('');if(!tise)c.poKonci()},
    uloz,
    denik(z){if(!s||c.presun)return;if(ui.otevreno==='denik'){ui.zavri();return}if(ui.otevreno)return;c.zvuk.papir();ui.denik(s,{napoved(){J.rada(s);uloz()},poz:c.kde(),zalozka:z,k2,mesto:c.mesto,uloz,prejdi(m){ui.zavri();c.zvuk.krok('beton');const q=stanoviste(m);c.postav(q);uloz()},vyber(id){k2.vyber(id);ui.zavri()}})},
    klavesa(e){                                               // vrací true, když ji hra spotřebovala
      if(!s)return false;if(e.code==='Escape'&&ui.otevreno){if(ui.otevreno!=='zaver')ui.zavri();return true}
      if(ui.otevreno==='klavir'){const n=/^(?:Digit|Numpad)([1-8])$/.exec(e.code);if(n&&!e.repeat){document.querySelectorAll('.klaviatura button')[n[1]-1]?.click();return true}}
      if(e.code==='KeyJ'&&!e.repeat){api.denik();return true}
      if(e.code==='KeyN'&&!e.repeat&&k2&&(!ui.otevreno||ui.otevreno==='denik')){api.denik('mapa');return true}
      if(k2&&!e.repeat&&!api.blokuje()&&k2.klavesa(e.code))return true;
      return !!ui.otevreno||!!c.presun},
    popisek:()=>s&&cil&&!api.blokuje()&&co()?co().popis():null,
    foto:{duch(){if(k2&&!api.blokuje())k2.prepniDucha()},dalsi(){if(k2&&!api.blokuje())k2.dalsi()}},
    akce(){if(!s||!cil||api.blokuje())return false;const o=co();if(!o)return false;if(o.drzet?.())return true;o.akce();return true},
    svetlo:()=>s&&!s.fakta.konec?J.jasBaterky(s):1,
    krok(dt,{drzi,sviti,uroven,rychlost}){
      if(!s)return;sv.animuj(dt,skola());sv.krokMice(dt,c.poz,rychlost);
      if(odtekaZa>0){odtekaZa=max(0,odtekaZa-dt);const q=1-odtekaZa/14;c.hladina(c.HLADINA+(c.DNO-c.HLADINA)*q*(2-q));if(!odtekaZa){c.hladina(c.DNO);c.zvuk.odtok(false);ui.hlaska('Bazén je prázdný. U výpusti se něco modrá.',6);c.stin()}}
      if(c.presun){ui.znacky([]);c.presun.krok(dt);return}
      if(ui.otevreno){ui.znacky([]);return}
      for(const u of J.tik(s,dt,{sviti,uroven})){if(u==='limit'){c.zvuk.varovani();J.poLimitu(s);ui.limit(()=>{c.postav(k2?{x:10.8,z:-18,u:0,s:0}:{x:10.1,z:9.2,u:.02,s:-.04});uloz()},!!k2);return}if(u.startsWith('davka'))c.zvuk.varovani();if(u==='vymenaBaterie')c.zvuk.klik();ui.hlaska(HLASKY[u],5)}
      if(!s.fakta.konec&&(casZa-=dt)<0){casZa=c.krokSvetla;c.cas0(s.hodina)}
      if((zmerZa-=dt)<0){zmerZa=.4;if(c.vSkole(c.poz.x,c.poz.z)&&!c.strecha())J.zmer(s,c.poz.x,c.poz.z,uroven)}
      k2?.krok(dt);najdi();const o=cil&&co();if(o?.drzet?.()){if(drzi){drzeno+=dt/3;o.toc(dt);if(drzeno>=1){drzeno=0;ui.drzeni(null);o.hotovo()}else ui.drzeni(drzeno)}else if(drzeno){drzeno=max(0,drzeno-dt);ui.drzeni(drzeno||null)}}
      ui.hud(s,uroven);if((ulozZa-=dt)<0){ulozZa=15;uloz()}},
    _test:{CILE,get k2(){return k2},get cil(){return cil},get sv(){return sv}}};
  return api;
}
