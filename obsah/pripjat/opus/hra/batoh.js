// Pripjať, 4. kapitola „Přežití“ – pravidla batohu: roztřídění a popisy věcí, odkládání na zem, rychlé sloty, výstroj na sobě, kapsy, rozebírání a ukryté zásoby.
// Bez DOM a bez 3D. Váha a nosnost jsou v boj/pravidla.js. Stav je v s.pz (sloty, zem, mapky) a s.boj (nosi, kapsy, stavZ, filtr). Testuje _test/pripjat_batoh_test.js.
import {VECI,kolik,uber,pridej,semeno,nahodne,nosi,KAPSY,ZBRANE,odeberZbran,vratZbran,jakostNalezu,MISTA_TELA} from '../boj/pravidla.js';
const {min,max,hypot}=Math;

// ---------- roztřídění a popisy ----------
export const SEKCE=[['zbrane','Zbraně'],['jidlo','Jídlo a pití'],['leky','Léky'],['uprava','Úpravy zbraní'],['vystroj','Výstroj'],['vybava','Vybavení'],['stavba','K postavení'],['stavivo','Stavba z bloků'],['surovina','K vaření a na záhon'],['material','Materiál'],['munice','Náboje'],['penize','Peníze']];
export const sekce=j=>{const V=VECI[j];return {zbran:'zbrane',leceni:V.jidlo||V.voda?'jidlo':'leky'}[V.druh]||V.druh};
export const PORADI_VECI=Object.keys(VECI);
export const TELO=[['tvar','Obličej'],['telo','Tělo'],['boty','Boty'],['zada','Záda']];
export const POPIS={
  nuz:'Tichý a rychlý. Zezadu zabije na jednu ránu.',sekera:'Silná rána a prorazí i zatlučené dveře.',pacidlo:'Vydrží nejdéle ze všech a prkna na dveřích vypáčí skoro bez hluku.',kopi:'Dosáhne dál než sekera, ale brzy se zlomí.',
  pistole:'Rána do hlavy stačí. Výstřel je ale slyšet přes celou ulici.',brokovnice:'Zblízka srazí i toho největšího.',naboje:'Do pistole.',patrony:'Do brokovnice.',
  obvaz:'Zastaví menší ránu.',lekarnicka:'Na velké rány.',jod:'Sníží dávku o 30 %.',antibiotika:'Jediná věc, která zastaví nákazu.',prasky:'Tři hodiny tě rány bolí o čtvrtinu míň.',
  konzerva:'Zasytí nejvíc. Ohřátá na vařiči ještě víc.',suchary:'Lehké a nekazí se.',kompot:'Zasytí i napije.',cokolada:'Trocha jídla a hned víc síly.',voda:'Prázdná láhev ti zůstane.',kalna:'Může tě nakazit a zvedne dávku. Převař ji, nebo do ní dej tabletu.',
  lahev:'Naplníš ji v řece nebo ze sudu.',plechovka:'Na vařič, tlumič a plechovky na provázku.',prkna:'Na zatloukání vchodů a na výrobu.',hrebiky:'Na zatloukání vchodů a na výrobu.',latka:'Na obvazy, kapsy a oblečení.',lih:'Palivo do vařiče a lampy, základ zápalné láhve.',
  caj:'Uvaříš ho na vařiči. Zažene žízeň i únavu.',provaz:'Na kapsy, kopí a spacák.',soucastky:'Z nich sestavíš budík.',
  cistici:'Jedna tableta vyčistí dvě láhve vody z řeky.',sada:'Nabrousí nebo vyčistí jednu zbraň.',svetlice:'Hoří červeně tři čtvrtě minuty. Osvětlí okolí a přiláká je k sobě.',filtr:'Na čtyři minuty v zamoření. Maska si ho vymění sama.',
  dalekohled:'Stačí ho mít v batohu. Přiblížení je pak mnohem silnější.',spacak:'Vyspíš se kdekoli v domě a taky ve vlastní uzavřené stavbě.',prirucka:'Přečti si ji a získáš bod zkušeností.',plan:'Někdo si označil úkryt. Rozlušti ji a místo uvidíš na mapě města.',
  maska:'S filtrem propustí jen třetinu dávky.',bunda:'Rány zraní o pětinu míň a hůř se zanítí.',vesta:'Rány zraní o třetinu míň, kroky jsou ale víc slyšet.',tenisky:'Kroky jsou slyšet o třetinu míň.',krosna:'Na zádech unese o 8 kg víc.',
  tlumic:'Ztiší 14 výstřelů z pistole.',budik:'Po hodu zvoní a odláká je k sobě.',molotov:'Podlaha hoří devět sekund.',past:'Kdo na ně šlápne, zůstane ležet.',alarm:'Zachrastí, když je někdo překročí, a probudí tě včas.',
  truhla:'Uložíš do ní zásoby, které neuneseš.',varic:'Převaří vodu z řeky, uvaří čaj a ohřeje konzervu.',lampa:'Osvětlí místnost. V přízemí ji ale zvenku zahlédnou.',sud:'Patří ven. Za deště se plní čistou vodou.',
  sekerka:'Kácí stromy, štípe kámen a rozebírá, co najdeš.',krumpac:'Láme beton a rozebere auto za pár ran.',lopata:'Kope hlínu a zakopané bedny.',kladivo:'V ruce opravuje a vylepšuje bloky. Klepni jím na blok.',palka:'Nejsilnější rána zblízka.',kuse:'Skoro tichá a silná. Nabíjí se po jednom šípu.',
  drevo:'Ze stromů, laviček a nábytku. Základ každé stavby.',kamen:'Z betonu, zdí a z hlíny. Na zdivo a cement.',srot:'Z aut, plechu a trubek. Ve výhni z něj bude ocel.',cement:'Na betonové bloky.',ocel:'Na nejpevnější bloky.',prach:'Na ponku z něj a ze šrotu uděláš náboje.',
  ram:'Dej ho do rychlého slotu a stav. Kladivem ho vylepšíš.',hroty:'Kdo na ně vleze, zraní se. Časem se zničí.',drat:'Zpomalí každého, kdo jím leze.',dvereb:'Dveře do vlastní stavby.',poklop:'Uzavře díru v podlaze nebo ve stropě.',zebrik:'Dá se po něm vylézt. Oni to neumí.',
  ohniste:'Vaří na dřevo místo lihu. Patří ven.',ponk:'Vyrobíš na něm lepší nářadí, šípy a náboje.',vyhen:'Taví šrot na ocel a pálí cement.',sipy:'Do kuše.',rubly:'Bere je obchodník v obchodním domě.',
  brambory:'Upečeš je na ohništi, nebo zasadíš na záhon. Syrové se nejedí.',mrkev:'Dá se jíst syrová, ale v polévce zasytí víc.',hermanek:'Na čaj, který trochu zpomalí nákazu.',houby:'Rostou v lese u stromů. Syrové nejez, uvař z nich polévku.',jablko:'Padá pod stromy mezi domy. Trochu zvedne dávku.',semmrkev:'Zaseješ je na záhon.',semher:'Zaseješ je na záhon.',
  maso:'Syrové tě může nakazit. Upeč ho na ohništi.',kuze:'Z ulovené zvěře. Na koženou bundu a na sedlo kola.',pecene:'Zasytí líp než konzerva.',peceneb:'Zasytí a nic víc nepotřebuješ.',polevka:'Zasytí i napije.',houbovka:'Zasytí i napije, ale trochu zvedne dávku.',gulas:'Nejvydatnější jídlo, co se tu dá uvařit.',susene:'Lehké na cestu a nekazí se.',bylinkovy:'Zažene žízeň a trochu zpomalí nákazu.',
  zahon:'Vypěstuješ v něm brambory, mrkev nebo heřmánek. Patří ven.',oko:'Nastraž ho mezi stromy. Zajíc se do něj chytí nejspíš v noci.',kozenka:'Rány zraní o čtvrtinu míň a hůř se zanítí.',kolo:'Postav ho ven a nasedni. Na nosiči má brašnu na 25 kg.',benzin:'Do elektrocentrály. Najdeš ho ve vracích.',
  sperhak:'Otevře zámek bez hluku. Někdy se přitom zlomí.',hledi:'Při míření je rána dvakrát přesnější.',zasobnikv:'Do pistole se vejde dvanáct nábojů.',rychlo:'Střelnou zbraň nabiješ o třetinu rychleji.',pazba:'Střelná zbraň kope o polovinu míň.',zavazi:'Rána je o čtvrtinu silnější, ale trochu pomalejší.',omotavka:'Zbraň líp drží v ruce a máchneš rychleji.',brit:'Ostří vydrží dvakrát déle.',siroky:'Nářadím těžíš o třetinu rychleji.',
  generator:'Vyrábí proud z benzinu pro všechno do 16 metrů. Motor je slyšet.',reflektor:'Svítí na proud z centrály.',samostril:'Hlídá sám a střílí tvoje náboje do pistole. Potřebuje proud.',eldrat:'S proudem omráčí a popálí každého, kdo do něj vleze.'};
// co věc udělá, v číslech: [popisek, hodnota]
export function ucinky(j){const V=VECI[j],o=[],p=(k,v,z='+')=>o.push([k,`${z}${v} %`]);if(V.hp&&!V.jidlo&&!V.voda)p('Zdraví',V.hp);if(V.jidlo)p('Jídlo',V.jidlo);if(V.voda)p('Voda',V.voda);if(V.sily)p('Síly',V.sily);if(V.nakaza)p('Nákaza',V.nakaza,'−');if(V.davka)p('Dávka',V.davka,'−');if(V.zareni)p('Dávka',V.zareni);return o}

// ---------- stav ----------
export const SLOTU=5,PRVNI_SLOT=5;                              // klávesy 5–9
export const novyBatoh=()=>({sloty:['ram','hroty','molotov','past','budik'],zem:[],mapky:0});
const cis=(v,d,a,b)=>Number.isFinite(v)?max(a,min(b,v)):d,ZEM_MAX=60;
export const doSlotuJde=j=>VECI[j]?.druh==='leceni'||VECI[j]?.druh==='stavba'||VECI[j]?.druh==='stavivo'||['molotov','past','budik','svetlice','spacak','cistici'].includes(j);
export function opravBatoh(p,o){const n=novyBatoh();if(Array.isArray(o.sloty))n.sloty=Array.from({length:SLOTU},(_,i)=>{const j=o.sloty[i];return doSlotuJde(j)&&o.sloty.indexOf(j)===i?j:null});n.mapky=cis(o.mapky,0,0,999)|0;
  if(Array.isArray(o.zem))n.zem=o.zem.filter(q=>q&&['x','y','z'].every(k=>Number.isFinite(q[k]))&&q.veci&&typeof q.veci==='object').slice(0,ZEM_MAX).map(q=>{const h={x:q.x,y:q.y,z:q.z,bi:Number.isInteger(q.bi)?q.bi:null,n:q.n|0,veci:{}};for(const [k,v] of Object.entries(q.veci))if(VECI[k]&&v>0)h.veci[k]=VECI[k].druh==='zbran'?1:cis(v,1,1,999)|0;if(q.poklad)h.poklad=true;const st={};for(const [k,v] of Object.entries(q.stav||{}))if(ZBRANE[k])st[k]=cis(v,100,0,100);if(Object.keys(st).length)h.stav=st;const zb={};for(const [k,v] of Object.entries(q.zbr||{}))if(ZBRANE[k]&&h.veci[k]&&v&&typeof v==='object')zb[k]={jak:cis(v.jak,2,1,5)|0,mody:Array.isArray(v.mody)?v.mody.filter(m=>VECI[m]?.druh==='uprava').slice(0,3):[]};if(Object.keys(zb).length)h.zbr=zb;return h}).filter(h=>Object.keys(h.veci).length);
  return Object.assign(p,n)}

// ---------- rychlé sloty ---------- jedna věc je nejvýš v jednom; prázdné j slot uvolní
export function doSlotu(s,i,j){const l=s.pz.sloty;if(!(i>=0&&i<SLOTU)||j&&!doSlotuJde(j))return false;const k=j?l.indexOf(j):-1;if(k===i){l[i]=null;return true}if(k>=0)l[k]=l[i];l[i]=j||null;return true}
export const vSlotu=(s,j)=>{const i=s.pz.sloty.indexOf(j);return i<0?null:i+PRVNI_SLOT};

// ---------- na zemi ---------- kde = {x,y,z,bi,n}; co se odloží blízko sebe, leží na jedné hromádce
const tatez=(h,q)=>h.bi===q.bi&&h.n===q.n;
export const hromadka=(s,kde,r=1.1)=>s.pz.zem.filter(h=>!h.poklad&&tatez(h,kde)&&hypot(h.x-kde.x,h.z-kde.z)<r)[0]||null;
export function polozNaZem(s,j,n,kde,stav){if(!VECI[j]||n<=0)return null;let h=hromadka(s,kde);if(!h&&s.pz.zem.length>=ZEM_MAX)h=s.pz.zem.find(q=>!q.poklad&&tatez(q,kde))||null;if(!h){if(s.pz.zem.length>=ZEM_MAX)return null;h={x:kde.x,y:kde.y,z:kde.z,bi:kde.bi??null,n:kde.n|0,veci:{}};s.pz.zem.push(h)}h.veci[j]=VECI[j].druh==='zbran'?1:(h.veci[j]||0)+n;if(stav!=null)(h.stav=h.stav||{})[j]=stav;return h}
export function odloz(s,j,n,kde){const b=s.boj,V=VECI[j];if(!V)return 0;
  if(V.druh==='zbran'){if(!b.zbrane.includes(j)||hromadka(s,kde)?.veci[j]||!polozNaZem(s,j,1,kde))return 0;const o=odeberZbran(b,j),h=hromadka(s,kde);(h.stav=h.stav||{})[j]=o.stav;(h.zbr=h.zbr||{})[j]={jak:o.jak,mody:o.mody};return 1}
  const k=min(n,kolik(b,j));if(k<=0||!polozNaZem(s,j,k,kde))return 0;uber(b,j,k);return k}
export function seber(s,h,j,n=1e3){const b=s.boj,m=min(n,h.veci[j]||0),k=m>0?VECI[j].druh==='zbran'?vratZbran(b,j,{stav:h.stav?.[j],...h.zbr?.[j]}):pridej(b,j,m):0;if(!k)return 0;if(h.stav)delete h.stav[j];if(h.zbr)delete h.zbr[j];h.veci[j]-=k;if(h.veci[j]<=0)delete h.veci[j];if(!Object.keys(h.veci).length)s.pz.zem=s.pz.zem.filter(q=>q!==h);return k}
export function seberVse(s,h){const nalez=[];for(const j of PORADI_VECI)if(h.veci[j]){const k=seber(s,h,j);if(k)nalez.push([j,k])}return {nalez,zbylo:Object.entries(h.veci)}}

// ---------- výstroj na sobě ----------
export function oblec(s,j){const b=s.boj,kam=VECI[j]?.kam;if(!kam||!uber(b,j))return false;const st=b.nosi[kam];if(st)pridej(b,st,1,true);b.nosi[kam]=j;if(j==='maska'&&!b.filtr)b.filtr=s.pz.maska?0:100;if(j==='maska')s.pz.maska=true;return true}
export function svlec(s,kam){const b=s.boj,j=b.nosi[kam];if(!j)return false;delete b.nosi[kam];pridej(b,j,1,true);return true}
export const naSobe=b=>MISTA_TELA.map(k=>b.nosi[k]).filter(Boolean);
export function vymenFiltr(s){const b=s.boj;if(b.filtr>85||!uber(b,'filtr'))return false;b.filtr=100;return true}
// zamoření ukrajuje z filtru; vrátí násobek dávky a událost
export const FILTR_S=240;
export function filtruj(b,dt){if(!nosi(b,'maska'))return {k:1};if(b.filtr<=0){if(!uber(b,'filtr'))return {k:1};b.filtr=100;return {k:.33,ud:'filtr'}}b.filtr=max(0,b.filtr-100*dt/FILTR_S);return {k:.33,ud:b.filtr<=0&&!kolik(b,'filtr')?'filtrKonec':null}}

// ---------- kapsy, rozebírání a drobnosti ----------
export const KAPSY_CENA={latka:4,provaz:1};
export const jdePrisit=b=>b.kapsy<KAPSY&&Object.entries(KAPSY_CENA).every(([k,n])=>kolik(b,k)>=n);
export function prisij(s){const b=s.boj;if(!jdePrisit(b))return false;for(const [k,n] of Object.entries(KAPSY_CENA))uber(b,k,n);b.kapsy++;return true}
export const ROZBOR={budik:{soucastky:1},bunda:{latka:3},spacak:{latka:4},tenisky:{latka:1},truhla:{prkna:3,hrebiky:3},sud:{prkna:2,hrebiky:2},past:{prkna:1},alarm:{plechovka:2},varic:{plechovka:2},tlumic:{plechovka:1},lampa:{lahev:1},dalekohled:{soucastky:2},kozenka:{kuze:3},zahon:{prkna:2},oko:{provaz:1},kolo:{srot:8,soucastky:3},generator:{srot:10,soucastky:5},reflektor:{soucastky:1},samostril:{ocel:3,soucastky:3},hledi:{soucastky:1},zasobnikv:{srot:1},rychlo:{kuze:1},pazba:{kuze:1},zavazi:{srot:2},omotavka:{latka:1},brit:{ocel:1},siroky:{ocel:1}};
export function rozloz(s,j){const b=s.boj;if(!ROZBOR[j]||!uber(b,j))return null;const o=[];for(const [k,n] of Object.entries(ROZBOR[j])){const v=pridej(b,k,n,true);if(v)o.push([k,v])}return o}
export function vycisti(s){const b=s.boj,n=min(2,kolik(b,'kalna'));if(!n||!uber(b,'cistici'))return 0;uber(b,'kalna',n);pridej(b,'voda',n,true);return n}
export function precti(s){if(!uber(s.boj,'prirucka'))return false;s.pz.body++;return true}

// ---------- ukryté zásoby podle mapky ---------- jeden vzácný kus, který hráč ještě nemá, a k němu zásoby
const VZACNE=['krosna','vesta','maska','dalekohled','spacak','pacidlo','bunda'];
export function obsahPokladu(s){const b=s.boj,R=nahodne(semeno(b.seme,'mapka',s.pz.mapky));for(let i=0;i<4;i++)R();const l=VZACNE.filter(j=>!b.zbrane.includes(j)&&!kolik(b,j)&&!nosi(b,j)),o={};o[l.length?l[R()*l.length|0]:'lekarnicka']=1;const z=[['konzerva',2],['kompot',2],['cokolada',3],['naboje',10],['patrony',5],['sada',1],['svetlice',2],['antibiotika',2],['filtr',2],['lih',2],['hledi',1],['pazba',1],['brit',1]];while(Object.keys(o).length<5){const [j,n]=z.splice(R()*z.length|0,1)[0];o[j]=(o[j]||0)+n}return o}
// kde = místo venku; false = není mapka
export function rozlusti(s,kde){if(!kde||!kolik(s.boj,'plan')||s.pz.zem.length>=ZEM_MAX)return null;uber(s.boj,'plan');s.pz.mapky++;const h={x:kde.x,y:kde.y,z:kde.z,bi:null,n:0,veci:obsahPokladu(s),poklad:true};if(h.veci.pacidlo)h.zbr={pacidlo:{jak:4,mody:[]}};s.pz.zem.push(h);return h}
