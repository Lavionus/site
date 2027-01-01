// Pripjať, 4. kapitola „Přežití“ – pravidla bez DOM a bez 3D: den a noc, potřeby, nákaza, výroba, barikády, spánek a počty nemrtvých.
// Testuje _test/pripjat_preziti_test.js. Stav je v s.pz, zásoby a zbraně v s.boj (boj/pravidla.js).
import {VECI,kolik,uber,pridej,semeno,nahodne,HP,uzitek,pretizeni,nosi} from '../boj/pravidla.js';
import {novyTabor,opravTabor,tikTabor,ranoTabor,jeHorda,jeKrvava,jeVlna,veraDoma} from './tabor.js';
import {opravBloky} from './bloky.js';
import {novaUroven,opravUroven,stupen,jakostVyrobku} from './uroven.js';
import {novaTezba,opravTezbu,obnovTezbu} from './tezba.js';
import {novyObchod,opravObchod,OBCHOD} from './obchod.js';
import {novyBatoh,opravBatoh} from './batoh.js';
import {noveZamky,opravZamky} from './zamky.js';
const {min,max,floor,round}=Math;

export const CIL_NOCI=7;                       // po tolika nocích připluje loď; sedmá je krvavá
export const RANO=6.5,VECER=19.5,SVITANI=6;    // noc = od večera do rána; den se počítá od svítání
export const DEN_S=540,NOC_S=300;              // kolik sekund hry trvá den a noc
export const START=9;
export const jeNoc=h=>h>=VECER||h<RANO;
export const rychlostCasu=h=>jeNoc(h)?(24-VECER+RANO)/NOC_S:(VECER-RANO)/DEN_S;   // herních hodin za sekundu
export const POTREBY={jidlo:3.4,voda:4.8,sily:4.6,beh:9,spanek:12.5,nakaza:.9};   // úbytek (spánek: přírůstek) za herní hodinu; beh = navíc
export const POPIS_DOBY=h=>jeNoc(h)?'noc':h>=VECER-1.5?'soumrak':'den';

export const novePreziti=()=>({den:1,noci:0,jidlo:85,voda:80,sily:100,nakaza:0,zabito:0,barikady:{},pasti:[],shoz:null,spal:0,vyrobeno:0,bloky:{},teplo:0,...novyTabor(),...novyBatoh(),...novaUroven(),...novaTezba(),...novyObchod(),...noveZamky()});
const cis=(v,d,a,b)=>Number.isFinite(v)?max(a,min(b,v)):d;
export function opravPreziti(o){const p=novePreziti();if(!o||typeof o!=='object')return p;for(const k of ['jidlo','voda','sily','nakaza'])p[k]=cis(o[k],p[k],0,100);p.den=cis(o.den,1,1,9999)|0;for(const k of ['noci','zabito','spal','vyrobeno'])p[k]=cis(o[k],0,0,1e6)|0;
  if(o.barikady&&typeof o.barikady==='object')for(const [k,v] of Object.entries(o.barikady))if(v>0)p.barikady[k]=cis(v,0,0,BARIKADA.max);
  if(Array.isArray(o.pasti))p.pasti=o.pasti.filter(q=>q&&['x','y','z'].every(k=>Number.isFinite(q[k]))).slice(0,30).map(q=>({x:q.x,y:q.y,z:q.z,bi:Number.isInteger(q.bi)?q.bi:null,n:q.n|0}));
  if(o.shoz&&Number.isFinite(o.shoz.x)&&Number.isFinite(o.shoz.z))p.shoz={x:o.shoz.x,z:o.shoz.z,den:o.shoz.den|0,vybrano:!!o.shoz.vybrano};if(o.maska)p.maska=true;p.bloky=opravBloky(o.bloky);p.teplo=cis(o.teplo,0,0,140);opravUroven(p,o);opravTezbu(p,o);opravObchod(p,o);opravZamky(p,o);return opravTabor(opravBatoh(p,o),o)}

// ---------- plynutí času ---------- vrací události: rano, noc, soumrak, hlad, zizen, unava, nakaza50, nakaza80, smrt:<příčina>
export function tikPreziti(s,dt,{beh=false,klid=s.obt==='klid',spi=false}={}){
  const p=s.pz,b=s.boj,ud=[],h0=s.hodina,dh=spi?dt:dt*rychlostCasu(h0);s.hodina=(h0+dh)%24;const h=s.hodina,pres=x=>h0<x&&h0+dh>=x||h0+dh>=24+x&&h0<24+x;
  if(pres(SVITANI)){p.den++;p.noci++;s.davka=max(0,s.davka-50);ranoTabor(s,BARIKADA.max);doplnMesto(s);ud.push('rano')}if(pres(VECER))ud.push('noc');if(pres(VECER-1.5))ud.push('soumrak');tikTabor(s,dh,ud);if(b.bolest>0)b.bolest=max(0,b.bolest-dh);const um=j=>b.um.includes(j);
  const k=(klid?.55:1)*(spi?.55:1),ub=(j,o)=>{const a=p[j];p[j]=max(0,a-o*k*dh);return a>25&&p[j]<=25};
  const sk=um('skromny')?.75:1;if(ub('jidlo',POTREBY.jidlo*sk))ud.push('hlad');if(ub('voda',POTREBY.voda*sk))ud.push('zizen');
  if(spi)p.sily=min(100,p.sily+POTREBY.spanek*dh);else if(ub('sily',POTREBY.sily+(beh?POTREBY.beh*(um('vytrvalec')?.5:1):0)+min(.3,pretizeni(b))*18))ud.push('unava');
  if(p.nakaza>0){const a=p.nakaza;p.nakaza=min(100,a+POTREBY.nakaza*(klid?.5:1)*dh);for(const m of [50,80])if(a<m&&p.nakaza>=m)ud.push('nakaza'+m)}
  // zdraví: hlad, žízeň a nákaza ubírají, najezený se pomalu zotavuje (jen do 70)
  const ub2=(p.jidlo<=0?3.2:0)+(p.voda<=0?4.6:0)+(p.nakaza>=60?(p.nakaza-50)*.09:0);if(ub2){b.hp=max(0,b.hp-ub2*dh*(klid?.5:1));if(b.hp<=0)ud.push('smrt:'+(p.voda<=0?'zizen':p.jidlo<=0?'hlad':'nakaza'))}
  else if(p.jidlo>45&&p.voda>45&&b.hp<70)b.hp=min(70,b.hp+dh*(spi?7:4));if(p.nakaza>=100&&!ud.some(u=>u.startsWith('smrt'))){b.hp=0;ud.push('smrt:nakaza')}
  return ud}
// každé čtvrté ráno se město doplní: prázdné skrýše mají nový obsah a část stromů a odpadu se vrátí
export const DOPLNENI=4;
export function doplnMesto(s){const b=s.boj;b.stupen=stupen(s);if((s.pz.den-1)%DOPLNENI)return false;b.kolo=(b.kolo||0)+1;const dm=s.pz.domov?s.pz.domov.bi+'.':null;for(const [k,l] of Object.entries(b.prohledane))if(!l.length&&!(dm&&k.startsWith(dm)))delete b.prohledane[k];s.pz.zamky={};obnovTezbu(s,.35);return true}
export const smiBezet=s=>s.pz.sily>12&&pretizeni(s.boj)<=0;
export const tempoChuze=s=>(1-min(.42,pretizeni(s.boj)*1.25))*(s.boj.um.includes('lehkonohy')?1.1:1);                // přetížený batoh zpomaluje
// kousnutí a škrábnutí: ne každá rána nakazí
export function nakaz(s,R=Math.random){if(R()>(s.obt==='klid'?.2:.42)*(s.boj.um.includes('odolny')?.5:1)*(nosi(s.boj,'bunda')||nosi(s.boj,'kozenka')||nosi(s.boj,'vesta')?.75:1))return 0;const v=round(8+R()*10);s.pz.nakaza=min(100,s.pz.nakaza+v);return v}
// Co teď nejvíc pomůže (klávesa V)
export function nejVec(s){const b=s.boj,p=s.pz,ma=j=>kolik(b,j)>0&&uzitek(b,j,s),ch=HP-b.hp,l=[];
  if(p.nakaza>=20&&ma('antibiotika'))l.push(['antibiotika',p.nakaza*1.3]);if(ch>=55&&ma('lekarnicka'))l.push(['lekarnicka',ch*1.2]);if(ch>=8&&ma('obvaz'))l.push(['obvaz',ch*1.05]);if(ch>=30&&ma('lekarnicka'))l.push(['lekarnicka',ch]);
  if(p.nakaza>=8&&p.nakaza<20&&ma('bylinkovy'))l.push(['bylinkovy',40+p.nakaza]);if(p.voda<60&&!kolik(b,'voda')&&ma('bylinkovy'))l.push(['bylinkovy',95-p.voda]);if(p.voda<85&&ma('voda'))l.push(['voda',100-p.voda]);for(const [j,m,o] of [['gulas',52,-6],['pecene',70,-4],['polevka',70,-3],['houbovka',72,-2],['peceneb',78,-1],['susene',80,0],['mrkev',92,4],['jablko',92,5],['konzerva',75,0],['suchary',88,1],['kompot',80,2],['cokolada',88,3]])if(p.jidlo<m&&ma(j))l.push([j,100-p.jidlo-o]);if(p.voda<60&&!kolik(b,'voda')&&ma('kompot'))l.push(['kompot',90-p.voda]);
  if(p.voda<22&&!kolik(b,'voda')&&ma('kalna'))l.push(['kalna',60]);if(!l.length&&p.sily<30&&ma('cokolada'))return 'cokolada';if(!l.length&&s.davka>=25&&ma('jod'))return 'jod';return l.sort((x,y)=>y[1]-x[1])[0]?.[0]||null}

// ---------- výroba ----------
export const RECEPTY={
  obvaz:{z:{latka:2},n:1},molotov:{z:{lih:1,latka:1},n:1},past:{z:{prkna:1,hrebiky:3},n:1},lekarnicka:{z:{obvaz:2,lih:1},n:1},tlumic:{z:{plechovka:1,latka:2},n:1},alarm:{z:{plechovka:3,latka:1},n:1},
  lampa:{z:{lahev:1,latka:1,lih:1},n:1},varic:{z:{plechovka:3,hrebiky:2},n:1},sud:{z:{prkna:4,hrebiky:4,plechovka:1},n:1},truhla:{z:{prkna:5,hrebiky:6},n:1},
  sada:{z:{latka:1,lih:1,plechovka:1},n:1},kopi:{z:{prkna:1,hrebiky:2,provaz:1},n:1},budik:{z:{soucastky:2,plechovka:1},n:1},spacak:{z:{latka:6,provaz:1},n:1},bunda:{z:{latka:6,provaz:1},n:1},
  // těžba a stavění; u = pracoviště, cas = herních hodin práce (hodina je asi 41 sekund)
  sekerka:{z:{kamen:2,drevo:1,latka:1},n:1,sk:'n'},ram:{z:{drevo:2},n:3,sk:'s'},prkna:{z:{drevo:3},n:1,sk:'s'},hroty:{z:{drevo:3},n:1,sk:'s'},zebrik:{z:{drevo:2,hrebiky:2},n:2,sk:'s'},dvereb:{z:{prkna:3,hrebiky:4},n:1,sk:'s'},poklop:{z:{prkna:2,hrebiky:3},n:1,sk:'s'},
  kladivo:{z:{drevo:1,srot:2},n:1,sk:'n'},palka:{z:{prkna:1,hrebiky:4},n:1,sk:'n'},ohniste:{z:{kamen:4,drevo:2},n:1,sk:'t'},ponk:{z:{prkna:6,hrebiky:8,srot:4},n:1,sk:'t'},
  vyhen:{z:{kamen:12,srot:6,drevo:4},n:1,u:'ponk',cas:1,sk:'t'},krumpac:{z:{srot:5,drevo:2},n:1,u:'ponk',cas:.7,sk:'n'},lopata:{z:{srot:3,drevo:2},n:1,u:'ponk',cas:.6,sk:'n'},kuse:{z:{prkna:2,soucastky:3,provaz:2},n:1,u:'ponk',cas:1,sk:'n'},
  sipy:{z:{drevo:1,srot:1},n:6,u:'ponk',cas:.25,sk:'n'},drat:{z:{srot:3},n:2,u:'ponk',cas:.3,sk:'s'},naboje:{z:{srot:1,prach:2},n:6,u:'ponk',cas:.4,sk:'n'},patrony:{z:{srot:1,prach:2},n:3,u:'ponk',cas:.4,sk:'n'},
  ocel:{z:{srot:4,drevo:1},n:1,u:'vyhen',cas:.35,sk:'s'},cement:{z:{kamen:4,drevo:1},n:2,u:'vyhen',cas:.25,sk:'s'}};
// zahrádka, lov a vaření; na ohništi stojí každé jídlo jedno přiložené dřevo, lahev = prázdná láhev se hned vrátí
Object.assign(RECEPTY,{provaz:{z:{latka:2},n:1},kozenka:{z:{kuze:6,provaz:1},n:1},zahon:{z:{prkna:3,hrebiky:4},n:1,sk:'t'},oko:{z:{provaz:1,drevo:1},n:2,sk:'t'},
  pecene:{z:{maso:1},n:1,u:'ohniste',cas:.35,sk:'j'},peceneb:{z:{brambory:2},n:1,u:'ohniste',cas:.35,sk:'j'},polevka:{z:{brambory:1,mrkev:2,voda:1},n:2,u:'ohniste',cas:.6,sk:'j',lahev:1},houbovka:{z:{houby:3,voda:1},n:1,u:'ohniste',cas:.5,sk:'j',lahev:1},
  gulas:{z:{maso:2,brambory:2,voda:1},n:2,u:'ohniste',cas:.9,sk:'j',lahev:1},susene:{z:{maso:3},n:4,u:'ohniste',cas:1.6,sk:'j'},bylinkovy:{z:{hermanek:2,voda:1},n:1,u:'ohniste',cas:.2,sk:'j'},
  // kolo a elektřina
  kolo:{z:{srot:20,soucastky:8,kuze:2},n:1,u:'ponk',cas:1.5,sk:'t'},generator:{z:{srot:20,soucastky:14,ocel:6},n:1,u:'ponk',cas:2,sk:'t'},reflektor:{z:{srot:3,soucastky:2,lahev:1},n:1,u:'ponk',cas:.5,sk:'t'},samostril:{z:{ocel:5,soucastky:6,srot:6},n:1,u:'ponk',cas:1.5,sk:'t'},eldrat:{z:{drat:2,soucastky:1},n:2,u:'ponk',cas:.3,sk:'s'}});
// hřebíky se kují ve výhni z odpadu; jsou i surovinou, proto zvlášť
// úpravy zbraní
Object.assign(RECEPTY,{omotavka:{z:{kuze:1,latka:1},n:1,sk:'u'},rychlo:{z:{kuze:2,provaz:1},n:1,sk:'u'},zavazi:{z:{srot:6},n:1,u:'ponk',cas:.4,sk:'u'},pazba:{z:{prkna:1,kuze:1,soucastky:2},n:1,u:'ponk',cas:.6,sk:'u'},
  hledi:{z:{soucastky:4,lahev:1,srot:2},n:1,u:'ponk',cas:.7,sk:'u'},zasobnikv:{z:{srot:4,soucastky:3},n:1,u:'ponk',cas:.6,sk:'u'},brit:{z:{ocel:3,drevo:2},n:1,u:'vyhen',cas:.6,sk:'u'},siroky:{z:{ocel:3,srot:3},n:1,u:'vyhen',cas:.6,sk:'u'}});
RECEPTY.hrebiky={z:{srot:1},n:8,u:'vyhen',cas:.15,sk:'s'};
export const SKUPINY_V=[['',  'Přežití'],['n','Nářadí a zbraně'],['s','Stavění'],['t','Tábor'],['j','Jídlo'],['u','Úpravy zbraní']];
for(const j of ['truhla','varic','lampa','sud','alarm','spacak'])RECEPTY[j].sk='t';for(const j of ['kopi','tlumic','molotov','past','sada'])RECEPTY[j].sk='n';
// k čemu výrobek je (ukazuje se ve výrobě)
export const K_CEMU={obvaz:'Zastaví menší ránu.',molotov:'Hodíš ji z rychlého slotu. Podlaha hoří devět sekund.',past:'Položíš ho před sebe. Kdo na ně šlápne, zůstane ležet.',lekarnicka:'Na velké rány.',tlumic:'Nasadíš ho v batohu na pistoli. Ztiší 14 výstřelů.',alarm:'Natáhni je ke vchodu. Zachrastí, když je někdo překročí, a probudí tě včas.',lampa:'Osvětlí místnost. V přízemí ji ale zvenku zahlédnou.',varic:'Převaří vodu z řeky, uvaří čaj a ohřeje konzervu.',sud:'Postav ho venku. Za deště se plní čistou vodou.',truhla:'Uložíš do ní zásoby, které neuneseš.',sada:'Nabrousí nebo vyčistí jednu zbraň.',kopi:'Dosáhne dál než sekera, ale brzy se zlomí.',budik:'Po hodu zvoní a odláká je k sobě.',spacak:'Vyspíš se kdekoli v domě a taky ve vlastní uzavřené stavbě.',bunda:'Rány zraní o pětinu míň a hůř se zanítí.',
  sekerka:'Kácí stromy, štípe kámen a rozebírá, co najdeš. Pomalu, ale udělá ji každý.',ram:'Základ každé stavby. Kladivem ho vylepšíš na dřevo, zdivo, beton a ocel.',prkna:'Na zatloukání vchodů a na lepší výrobky.',hroty:'Postav je kolem domu. Kdo na ně vleze, zraní se.',zebrik:'Dá se po něm vylézt. Oni to neumí.',dvereb:'Dveře do vlastní stavby. Vylepší se jako blok.',poklop:'Uzavře díru v podlaze nebo ve stropě.',
  kladivo:'V ruce opravuje a vylepšuje bloky.',palka:'Nejsilnější rána zblízka.',ohniste:'Vaří na dřevo místo lihu. Patří ven.',ponk:'Vyrobíš na něm lepší nářadí, šípy a náboje.',vyhen:'Taví šrot na ocel a pálí cement.',krumpac:'Láme beton a rozebere auto za pár ran.',lopata:'Kope hlínu a zakopané bedny.',kuse:'Skoro tichá a silná. Šípy jsou z dřeva a šrotu.',sipy:'Do kuše.',drat:'Zpomalí každého, kdo jím leze.',naboje:'Do pistole.',patrony:'Do brokovnice.',ocel:'Nejpevnější bloky.',cement:'Na betonové bloky.',hrebiky:'Na zatloukání vchodů a na výrobu.'};
Object.assign(K_CEMU,{provaz:'Na oka, kopí, kapsy a spacák.',kozenka:'Rány zraní o čtvrtinu míň. Je lehčí než vesta a nedělá hluk.',zahon:'Vypěstuješ v něm brambory, mrkev nebo heřmánek. Patří ven.',oko:'Nastraž ho mezi stromy. Zajíc se do něj chytí nejspíš v noci.',
  pecene:'Zasytí líp než konzerva.',peceneb:'Zasytí a nic víc nepotřebuješ.',polevka:'Zasytí i napije. Láhev od vody ti zůstane.',houbovka:'Zasytí i napije. Houby ale trochu zvednou dávku.',gulas:'Nejvydatnější jídlo, co se tu dá uvařit.',susene:'Lehké na cestu a nekazí se.',bylinkovy:'Zažene žízeň a trochu zpomalí nákazu.',
  kolo:'Jede dvakrát rychleji, než běžíš, a na nosiči má brašnu na 25 kg.',generator:'Vyrábí proud z benzinu pro všechno do 16 metrů. Motor je slyšet.',reflektor:'Svítí na proud z centrály. Vejde se i do domu.',samostril:'Hlídá sám a střílí tvoje náboje do pistole. Potřebuje proud.',eldrat:'S proudem omráčí a popálí každého, kdo do něj vleze. Bez proudu jen zpomalí.'});
RECEPTY.sperhak={z:{soucastky:1,srot:1},n:2,sk:'n'};K_CEMU.sperhak='Otevře zamčenou skrýš nebo trezor bez hluku. Někdy se zlomí.';
Object.assign(K_CEMU,{hledi:'Na pistoli, brokovnici a kuši. Při míření je rána dvakrát přesnější.',zasobnikv:'Na pistoli. Vejde se do něj dvanáct nábojů.',rychlo:'Na pistoli, brokovnici a kuši. Nabiješ o třetinu rychleji.',pazba:'Na pistoli, brokovnici a kuši. Zbraň kope o polovinu míň.',
  zavazi:'Na sekeru, palici, páčidlo a kladivo. Rána je o čtvrtinu silnější.',omotavka:'Na všechno, čím se tluče nebo bodá. Máchneš rychleji.',brit:'Na nůž, sekeru, kopí a nářadí. Vydrží dvakrát déle.',siroky:'Na sekeru, sekerku, krumpáč a lopatu. Těžíš o třetinu rychleji.'});
// zbraň má smysl vyrobit znovu, jen když bude lepší než ta v batohu (nebo ta je skoro rozbitá)
export const jdeVyrobit=(b,j)=>Object.entries(RECEPTY[j].z).every(([k,n])=>kolik(b,k)>=n);
export function vyrob(s,j){const b=s.boj,R=RECEPTY[j];if(!R||R.u||!jdeVyrobit(b,j)||kolik(b,j)+R.n>(VECI[j].max||99))return false;for(const [k,n] of Object.entries(R.z))uber(b,k,n);if(!pridej(b,j,R.n,true,jakostVyrobku(s))){for(const [k,n] of Object.entries(R.z))pridej(b,k,n,true);return false}s.pz.vyrobeno++;return true}

// ---------- barikády ---------- klíč: v|dům.vchod nebo d|dům.patro.dveře
export const BARIKADA={cena:{prkna:2,hrebiky:2},kus:100,max:300,cas:2.2};
export const klicV=(bi,id)=>`v|${bi}.${id}`,klicD=(bi,n,id)=>`d|${bi}.${n}.${id}`;
export const pevnost=(s,k)=>s.pz.barikady[k]||0;
export const maNaBarikadu=b=>Object.entries(BARIKADA.cena).every(([k,n])=>kolik(b,k)>=n);
export function zatluc(s,k){if(!maNaBarikadu(s.boj)||pevnost(s,k)>BARIKADA.max-25)return false;for(const [j,n] of Object.entries(BARIKADA.cena))uber(s.boj,j,n);s.pz.barikady[k]=min(BARIKADA.max,pevnost(s,k)+BARIKADA.kus);return true}
export function rozeber(s,k){const v=pevnost(s,k);if(!v)return 0;delete s.pz.barikady[k];const n=max(1,round(v/BARIKADA.kus));return pridej(s.boj,'prkna',n,true)}
// rána do barikády; true = povolila
export function buch(s,k,dmg){if(s.boj.um.includes('tesar'))dmg/=1.5;const v=pevnost(s,k);if(!v)return true;if(v-dmg>0){s.pz.barikady[k]=v-dmg;return false}delete s.pz.barikady[k];return true}

// ---------- spánek ---------- po půlhodinách; vchody = klíče vchodů, kudy se k hráči dá dojít
export function spanek(s,{vchody=[],R=Math.random,doHodin=10,hlida=veraDoma(s)}={}){
  const od=s.hodina,noc=jeNoc(od),ud=[];let h=0;for(;h<doHodin;h+=.5){const u=tikPreziti(s,.5,{spi:true});ud.push(...u.filter(x=>x!=='soumrak'));if(u.some(x=>x.startsWith('smrt')))return {h:h+.5,proc:'smrt',ud};
    if(jeNoc(s.hodina)&&vchody.length&&R()<(s.obt==='klid'?.05:min(.30,.13+.02*s.pz.den))*(hlida?.5:1)*(jeKrvava(s.pz.den)?1.8:jeHorda(s.pz.den)?1.35:1)){const k=vchody[floor(R()*vchody.length)];if(buch(s,k,16+4*s.pz.den))return {h:h+.5,proc:'vpad',vchod:k,ud}}
    if(s.pz.voda<=3||s.pz.jidlo<=3)return {h:h+.5,proc:'hlad',ud};if(!jeNoc(s.hodina)&&(noc||s.pz.sily>=100)){h+=.5;break}}
  s.pz.spal++;return {h,proc:'vyspal',ud}}

// ---------- nemrtví ----------
export const VLNA_MAX={klid:7,vyprava:15};
export const kolikVenku=s=>{if(jeVlna(s))return min(VLNA_MAX[s.obt]||15,(s.obt==='klid'?4:8)+floor(s.pz.den/7)*3);const n=jeNoc(s.hodina),d=s.pz.den;return s.obt==='klid'?n?3:1:n?min(9,4+d+(jeHorda(d)?2:0)):min(5,2+floor(d/2))};
export function druh(s,R=Math.random,noc=jeNoc(s.hodina)){const d=s.pz.den+(jeVlna(s)?3:0),l=s.obt==='klid',b=l?.04:noc?min(.36,.12+.05*d):min(.16,.04+.02*d),o=d<2||l&&d<4?0:noc?min(.14,.03+.02*d):min(.07,.01*d),k=d<2?0:noc?.07:.05,r=R();return r<o?'obr':r<o+b?'bezec':r>1-k?'krikloun':'chodec'}
export const tempo=s=>jeNoc(s.hodina)?1.3:1;
export function osazeniM(s,bi,n,{ucel='byty',plocha=200,st=1}={}){if(bi===OBCHOD.bi)return []; // u obchodníka je klid
  // kdo je v patře; podle semínka, další dny přibývají
  const R=nahodne(semeno(s.boj.seme,'mrtvi',bi,n));for(let i=0;i<4;i++)R();const l=s.obt==='klid',p=((ucel==='byty'?.40:.62)+.03*min(6,s.pz.den)+.05*(st-1))*(l?.5:1),o=[],a=R(),b=R(),c=R(),t=()=>{const r=R();return r<.05&&s.pz.den>1?'obr':r<.17&&!l?'bezec':r>.93&&s.pz.den>1?'krikloun':'chodec'},T1=t(),T2=t(),T3=t();if(a<p){o.push(T1);if(!l){if(b<.38)o.push(T2);if(plocha>330&&c<.5)o.push(T3);if(st>=3&&s.pz.den>1)for(let i=0;i<st-2;i++)if(R()<.5)o.push(t())}}return o}
// jak brzy se u domu, kde hráč je, objeví další [s]
export const zaKolikPrijdou=(s,R=Math.random)=>(jeNoc(s.hodina)?max(14,34-3*s.pz.den):110)*(s.obt==='klid'?2.2:1)*(jeVlna(s)?.42:jeNoc(s.hodina)&&jeHorda(s.pz.den)?.75:1)*(.7+.6*R());
export const BUCHANI={chodec:.75,bezec:1,obr:2.2,krikloun:.5},DVERE_HP=14;                       // jedna rána do dveří nebo prken

// ---------- shoz zásob ---------- každé ráno od druhého dne
export function obsahShozu(s){const b=s.boj,d=s.pz.den,o=[['prkna',4],['hrebiky',8],['konzerva',2],['voda',2],['antibiotika',1]];if(!b.zbrane.includes('pistole'))o.push(['pistole',1],['naboje',10]);else o.push(b.zbrane.includes('brokovnice')&&d%2?['patrony',7]:['naboje',14]);if(d>=3&&!b.zbrane.includes('brokovnice'))o.push(['brokovnice',1],['patrony',6]);o.push(d%2?['lekarnicka',1]:['molotov',2]);if(jeHorda(d-1))o.push(['molotov',2],['suchary',2],['lih',2]);return o}
// ---------- úkoly ---------- jen ty, které plyne z pravidel; zbytek hlásí scéna
export function splnene(s){const f=s.fakta,p=s.pz,n=[],dej=(k,v)=>{if(v&&!f[k]){f[k]=true;n.push(k)}};dej('material',maNaBarikadu(s.boj)||Object.keys(p.barikady).length>0||p.noci>0);dej('utociste',Object.keys(p.barikady).some(k=>k[0]==='v')||p.noci>0);dej('noc1',p.noci>=1);dej('shoz',!!p.shoz?.vybrano||p.noci>=3);dej('vydrz',p.noci>=CIL_NOCI);return n}
export const lepsi=(a,b)=>!b||a.noci>b.noci||a.noci===b.noci&&a.zabito>b.zabito;
