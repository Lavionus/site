// Pripjať (Opus 5.6) – pravidla výpravy s batohem: věci, zbraně, léčení, skrýše a smysly protivníků. Bez DOM a bez 3D, testuje _test/pripjat_boj_test.js.
const {min,max,floor,hypot,round}=Math;
// místo v batohu: zbraně, náboje a baterie se nepočítají
export const STROP_M=4.3,rychlostM=(zaklad,tempo,noc=1)=>Math.min(STROP_M,zaklad*tempo*noc);
export const VECI={
  nuz:{nazev:'Nůž',druh:'zbran'},sekera:{nazev:'Sekera',druh:'zbran'},pistole:{nazev:'Pistole',druh:'zbran'},brokovnice:{nazev:'Brokovnice',druh:'zbran'},
  naboje:{nazev:'Náboje do pistole',druh:'munice',max:64},patrony:{nazev:'Patrony do brokovnice',druh:'munice',max:24},baterie:{nazev:'Baterie',druh:'baterie'},
  obvaz:{nazev:'Obvaz',druh:'leceni',hp:30,cas:1.6},lekarnicka:{nazev:'Lékárnička',druh:'leceni',hp:70,cas:2.6},jod:{nazev:'Jódové tablety',druh:'leceni',davka:30,cas:.9},
  konzerva:{nazev:'Konzerva',druh:'leceni',hp:15,cas:1.4,jidlo:35},voda:{nazev:'Láhev vody',druh:'leceni',hp:10,cas:1.1,voda:42},
  // jen ve 4. kapitole (hra/preziti.js)
  suchary:{nazev:'Suchary',druh:'leceni',cas:1.2,jidlo:20},antibiotika:{nazev:'Antibiotika',druh:'leceni',cas:.9,nakaza:60},
  prkna:{nazev:'Prkna',druh:'material',max:20},hrebiky:{nazev:'Hřebíky',druh:'material',max:40},latka:{nazev:'Látka',druh:'material',max:20},lih:{nazev:'Líh',druh:'material',max:10},
  molotov:{nazev:'Zápalná láhev',druh:'vybava',max:5},past:{nazev:'Prkno s hřebíky',druh:'vybava',max:6}};
// dosah v metrech, cas = jedna rána, zasah = kdy v ráně dopadne, hluk = na kolik metrů je slyšet
export const ZBRANE={
  nuz:{dmg:34,dosah:1.55,cas:.46,zasah:.45,hluk:2.5,uhel:.75},sekera:{dmg:60,dosah:1.8,cas:.86,zasah:.52,hluk:4,uhel:.8},
  pistole:{dmg:42,zasobnik:8,naboj:'naboje',cas:.27,dobit:1.7,hluk:65,rozptyl:.022,mireni:.006,dalka:70,trh:.030},
  brokovnice:{dmg:96,zasobnik:2,naboj:'patrony',cas:.5,dobit:2.1,hluk:85,rozptyl:.03,mireni:.018,dalka:28,broky:1,trh:.075}};
export const PORADI=['nuz','sekera','pistole','brokovnice'];
export const MIST={bez:4,batoh:12,preziti:16};
export const HP=100;

export const novyBoj=(seme=1)=>({seme,hp:HP,batoh:false,zbrane:[],ruka:null,nabito:{pistole:0,brokovnice:0},veci:{},prohledane:{},mrtvi:[],dvere:{},smula:0,hledano:0,porazeno:0,byl:{}});
const cis=(v,d,a=0,b=1e6)=>Number.isFinite(v)?max(a,min(b,v)):d;
export function oprav(o){ // poškozené uložení se srovná, nikdy nespadne
  const b=novyBoj(cis(o?.seme,1,1,2147483646)|0||1);if(!o||typeof o!=='object')return b;b.hp=cis(o.hp,HP,1,HP);b.batoh=!!o.batoh;b.zbrane=PORADI.filter(z=>Array.isArray(o.zbrane)&&o.zbrane.includes(z));b.ruka=b.zbrane.includes(o.ruka)?o.ruka:null;
  for(const z of ['pistole','brokovnice'])b.nabito[z]=cis(o.nabito?.[z],0,0,ZBRANE[z].zasobnik)|0;for(const [k,v] of Object.entries(o.veci||{}))if(VECI[k]&&VECI[k].druh!=='zbran'&&v>0)b.veci[k]=cis(v,0,0,99)|0;
  if(o.prohledane&&typeof o.prohledane==='object')for(const [k,l] of Object.entries(o.prohledane))if(Array.isArray(l))b.prohledane[k]=l.filter(q=>Array.isArray(q)&&VECI[q[0]]&&q[1]>0);
  if(Array.isArray(o.mrtvi))b.mrtvi=o.mrtvi.filter(q=>typeof q==='string');if(o.dvere&&typeof o.dvere==='object')for(const [k,d] of Object.entries(o.dvere))if(d&&typeof d==='object')b.dvere[k]=d;if(o.byl&&typeof o.byl==='object')for(const [k,l] of Object.entries(o.byl))if(Array.isArray(l))b.byl[k]=l.filter(Number.isInteger);for(const k of ['smula','hledano','porazeno'])b[k]=cis(o[k],0)|0;if(o.preziti)b.preziti=true;return b}

// ---------- batoh ----------
export const kapacita=b=>b.preziti?MIST.preziti:b.batoh?MIST.batoh:MIST.bez;
export const obsazeno=b=>Object.entries(b.veci).reduce((a,[k,n])=>a+(VECI[k].druh==='leceni'?n:0),0);
export const kolik=(b,j)=>b.veci[j]||0;
// Vrátí, kolik kusů se vešlo
export function pridej(b,j,n=1){const V=VECI[j];if(!V||n<=0)return 0;
  if(V.druh==='zbran'){if(b.zbrane.includes(j))return 0;b.zbrane=PORADI.filter(z=>z===j||b.zbrane.includes(z));if(!b.ruka)b.ruka=j;return 1}
  const jde=V.druh==='leceni'?min(n,kapacita(b)-obsazeno(b)):min(n,(V.max||99)-kolik(b,j));if(jde<=0)return 0;b.veci[j]=kolik(b,j)+jde;return jde}
export function uber(b,j,n=1){const k=min(n,kolik(b,j));b.veci[j]=kolik(b,j)-k;if(!b.veci[j])delete b.veci[j];return k}
// co se hodí nejvíc: malé zranění nejdřív obvazem, velké lékárničkou
export function nejLek(b){const ch=HP-b.hp;if(ch<1)return null;const l=['obvaz','lekarnicka','konzerva','voda'].filter(k=>kolik(b,k));if(!l.length)return null;return ch>=55&&kolik(b,'lekarnicka')?'lekarnicka':l.sort((p,q)=>Math.abs(VECI[p].hp-ch)-Math.abs(VECI[q].hp-ch))[0]}
// má smysl to teď použít? V Přežití (stav.pz) jídlo a pití nehojí rány přímo, zaženou hlad a žízeň
export function uzitek(b,j,stav){const V=VECI[j],p=stav?.pz;if(V?.druh!=='leceni')return false;if(p&&(V.jidlo||V.voda))return !!(V.jidlo&&p.jidlo<97||V.voda&&p.voda<97);return !!(V.hp&&b.hp<HP||V.davka&&stav?.davka>0||V.nakaza&&p?.nakaza>0)}
export function pouzijLek(b,j,stav){const V=VECI[j],p=stav?.pz;if(!kolik(b,j)||!uzitek(b,j,stav))return false;uber(b,j);if(p){for(const k of ['jidlo','voda'])if(V[k])p[k]=min(100,p[k]+V[k]);if(V.nakaza)p.nakaza=max(0,p.nakaza-V.nakaza)}if(V.hp)b.hp=min(HP,b.hp+(p&&(V.jidlo||V.voda)?4:V.hp));if(V.davka)stav.davka=max(0,stav.davka-V.davka);return true}

// ---------- zbraně ----------
export function vystrel(b){const Z=ZBRANE[b.ruka];if(!Z?.zasobnik||b.nabito[b.ruka]<=0)return false;b.nabito[b.ruka]--;return true}
export const jdeDobit=(b,z=b.ruka)=>!!ZBRANE[z]?.zasobnik&&b.nabito[z]<ZBRANE[z].zasobnik&&kolik(b,ZBRANE[z].naboj)>0;
export function dobij(b,z=b.ruka){if(!jdeDobit(b,z))return 0;const n=uber(b,ZBRANE[z].naboj,ZBRANE[z].zasobnik-b.nabito[z]);b.nabito[z]+=n;return n}
// poškození: hlava dvojnásob, nůž zezadu na nic netušícího trojnásob, broky slábnou se vzdáleností
export function rana(z,{hlava=false,nevi=false,zezadu=false,d=0}={}){const Z=ZBRANE[z];let q=Z.dmg;if(Z.broky)q*=max(.12,1-max(0,d-5)/24);if(hlava)q*=Z.broky?1.3:2.3;if(!Z.zasobnik&&nevi)q*=zezadu?3:1.6;return round(q)}
export function zran(b,dmg,obt){b.hp=max(0,b.hp-round(dmg*(obt==='klid'?.4:1)));return b.hp<=0}
export function porazka(b){b.hp=55;b.porazeno++;for(const k of ['naboje','patrony'])if(kolik(b,k)>4)b.veci[k]=Math.ceil(b.veci[k]/2);return b}

// ---------- náhoda, která vyjde pokaždé stejně ----------
export function semeno(...a){let h=2166136261;for(const c of a.join('|')){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}h^=h>>>15;h=Math.imul(h,2246822519);h^=h>>>13;return (h>>>0)%2147483645+1}
export const nahodne=s=>()=>(s=s*16807%2147483647)/2147483647;
// ---------- skrýše ---------- [věc, pravděpodobnost, od, do]
const SKRYS={
  kuchyn:[['konzerva',.34,1,2],['voda',.24,1,1],['nuz',.20,1,1]],skrin:[['obvaz',.16,1,1],['patrony',.07,2,4],['naboje',.08,3,6],['brokovnice',.018,1,1],['baterie',.08,1,1]],
  supliky:[['naboje',.13,3,7],['baterie',.16,1,1],['obvaz',.13,1,1],['jod',.14,1,1],['pistole',.03,1,1]],sklad:[['konzerva',.24,1,2],['voda',.24,1,2],['patrony',.10,2,4],['baterie',.14,1,2],['sekera',.05,1,1]],
  bedna:[['patrony',.14,2,5],['naboje',.18,4,8],['konzerva',.2,1,2],['brokovnice',.03,1,1]],lekarna:[['obvaz',.75,1,2],['jod',.5,1,1],['lekarnicka',.30,1,1]],pult:[['baterie',.2,1,2],['voda',.24,1,1],['konzerva',.2,1,1],['naboje',.08,3,6]],
  naradi:[['sekera',.22,1,1],['baterie',.2,1,1],['nuz',.12,1,1],['patrony',.10,2,3]],skrinky:[['obvaz',.2,1,1],['naboje',.14,3,6],['voda',.18,1,1],['pistole',.04,1,1],['jod',.12,1,1]],
  stit:[['sekera',1,1,1]],lekarnicka:[['obvaz',.85,1,2],['lekarnicka',.42,1,1],['jod',.3,1,1]],batoh:[]};
// Přežití: jídlo, pití a materiál na výrobu a barikády
const SKRYS_P={
  kuchyn:[['konzerva',.40,1,2],['voda',.36,1,2],['suchary',.30,1,2],['nuz',.15,1,1],['lih',.18,1,1]],skrin:[['latka',.46,1,3],['obvaz',.14,1,1],['suchary',.10,1,1],['patrony',.08,2,4],['naboje',.09,3,6],['brokovnice',.02,1,1],['baterie',.08,1,1]],
  supliky:[['hrebiky',.20,3,7],['naboje',.14,3,7],['latka',.18,1,2],['baterie',.15,1,1],['antibiotika',.09,1,1],['jod',.08,1,1],['pistole',.035,1,1]],sklad:[['prkna',.42,2,4],['hrebiky',.34,4,9],['konzerva',.30,1,3],['voda',.30,1,2],['patrony',.10,2,4],['sekera',.06,1,1]],
  bedna:[['prkna',.36,2,4],['hrebiky',.30,4,8],['konzerva',.24,1,2],['naboje',.18,4,8],['patrony',.14,2,5],['brokovnice',.035,1,1]],lekarna:[['obvaz',.70,1,2],['antibiotika',.50,1,2],['lih',.55,1,2],['lekarnicka',.28,1,1],['jod',.35,1,1]],
  pult:[['voda',.35,1,2],['suchary',.35,1,2],['konzerva',.28,1,2],['baterie',.18,1,2],['naboje',.10,3,6]],naradi:[['hrebiky',.62,5,12],['prkna',.50,2,4],['sekera',.24,1,1],['lih',.16,1,1],['patrony',.10,2,3]],
  skrinky:[['latka',.36,1,2],['voda',.20,1,1],['obvaz',.20,1,1],['naboje',.14,3,6],['suchary',.18,1,1],['pistole',.045,1,1]],stit:[['sekera',1,1,1]],lekarnicka:[['obvaz',.80,1,2],['antibiotika',.34,1,1],['lih',.30,1,1],['lekarnicka',.38,1,1]],batoh:[]};
export const DOBA={stit:.5,lekarnicka:.8,batoh:.6,supliky:.9};              // jak dlouho se hledá [s], jinak 1,2
export const SMULA=9;                                                      // po tolika skrýších bez zbraně se nějaká najde
const DALSI_ZBRAN=b=>b.zbrane.includes('pistole')?b.zbrane.includes('brokovnice')?null:'brokovnice':b.zbrane.includes('nuz')||b.zbrane.includes('sekera')?'pistole':'nuz';
export function obsahSkryse(b,id,druh){ // co ve skrýši leží; poprvé se vylosuje, zbytek si pamatuje
  if(b.prohledane[id])return b.prohledane[id];const R=nahodne(semeno(b.seme,id,druh));for(let i=0;i<4;i++)R();const o=[];
  for(const [j,p,a,z] of (b.preziti?SKRYS_P:SKRYS)[druh]||[])if(R()<p&&o.length<3){const n=a+floor(R()*(z-a+1));if(VECI[j].druh==='zbran'&&b.zbrane.includes(j))continue;o.push([j,n])}
  const zbr=o.find(q=>VECI[q[0]].druh==='zbran');b.hledano++;b.smula=zbr?0:b.smula+1;const D=DALSI_ZBRAN(b);if(b.smula>=SMULA&&D&&druh!=='kuchyn'&&druh!=='lekarna'&&druh!=='lekarnicka'){o.push([D,1]);b.smula=0}
  // střelná zbraň bez nábojů by nebyla k ničemu
  for(const z of ['pistole','brokovnice'])if(o.some(q=>q[0]===z)&&!o.some(q=>q[0]===ZBRANE[z].naboj))o.push([ZBRANE[z].naboj,z==='pistole'?8:4]);
  return b.prohledane[id]=o}
export function prohledej(b,id,druh){ // vezme, co se vejde: {nalez:[[věc,počet]], zbylo:[…]}
  const o=obsahSkryse(b,id,druh),nalez=[],zbylo=[];for(const [j,n] of o){const k=pridej(b,j,n);if(k)nalez.push([j,k]);if(k<n&&!(VECI[j].druh==='zbran'))zbylo.push([j,n-k])}b.prohledane[id]=zbylo;return {nalez,zbylo}}
export const jePrazdna=(b,id)=>!!b.prohledane[id]&&!b.prohledane[id].length;
export const maDvere=(b,k)=>b.dvere[k]||null;

// ---------- protivníci ----------
export const TYPY={
  pes:{postava:'pes',hp:40,dmg:12,rychlost:5.3,chuze:1.3,dosah:1.25,skok:2.05,pauza:1.7,cas:.42,sluch:1.25,zrak:.8,polomer:.26,vyska:.75},
  nuz:{postava:'clovek',zbran:'nuz',hp:90,dmg:18,rychlost:3.75,chuze:1.15,dosah:1.55,pauza:1.25,cas:.75,sluch:1,zrak:1,polomer:.27,vyska:1.8,korist:[['konzerva',.3,1],['obvaz',.3,1],['naboje',.25,4]]},
  strelec:{postava:'clovek',zbran:'pistole',hp:80,dmg:13,rychlost:3.1,chuze:1.1,dosah:22,pauza:1.7,cas:.9,sluch:1,zrak:1.1,polomer:.27,vyska:1.8,korist:[['naboje',1,6],['obvaz',.35,1],['pistole',.5,1]]},
  // nemrtví: necouvnou, neotevírají, buší; slyší dobře, vidí špatně. nohy = po kolika ranách do nohou zůstanou ležet a plazí se
  chodec:{postava:'mrtvak',mrtvak:true,hp:90,dmg:13,rychlost:1.55,chuze:.55,dosah:1.25,pauza:1.25,cas:1.0,sluch:1.2,zrak:.62,polomer:.27,vyska:1.8,nohy:70,korist:[['latka',.30,1],['hrebiky',.10,3],['naboje',.08,3],['suchary',.06,1]]},
  // žádný nemrtvý není rychlejší než běžící hráč v domě (4,6 m/s)
  bezec:{postava:'mrtvacka',mrtvak:true,hp:64,dmg:10,rychlost:3.55,chuze:.8,dosah:1.2,pauza:.95,cas:.75,sluch:1.3,zrak:.8,polomer:.25,vyska:1.7,nohy:45,korist:[['latka',.35,1],['obvaz',.10,1]]},
  obr:{postava:'clovek',mrtvak:true,velikost:1.13,hp:330,dmg:30,rychlost:1.35,chuze:.5,dosah:1.5,pauza:1.7,cas:1.25,sluch:1.1,zrak:.6,polomer:.32,vyska:2.05,nohy:1e9,prilba:.6,korist:[['antibiotika',.5,1],['naboje',.6,8],['jod',.5,1],['lekarnicka',.25,1]]}};
export const HLUK={beh:14,chuze:6.5,drep:2.6,leh:1.2,dvere:7,hledani:3.5,kamen:17};
// Jak rychle si protivník všímá hráče [1/s]; 0 = nevidí ho. uhel = odchylka od směru jeho pohledu
export function zrak(T,{d,uhel,telo=0,sviti=false,svetlo=1,trava=false,rychlost=0}){
  let dalka=[26,14,7][telo]*T.zrak*(trava&&telo?.6:1)*(.35+.65*min(1,svetlo*1.4))*(sviti?1.6:1);if(d>dalka)return 0;const mez=d<1.6?3.2:d<4?1.5:1.13;if(uhel>mez)return 0;
  const bl=1-d/dalka;return (.35+3.4*bl*bl+(d<3?3:0))*(rychlost>4?1.4:rychlost<.3?.7:1)*(uhel>.6?.55:1)}
export const slysi=(T,d,hluk)=>d<hluk*T.sluch;
// pravděpodobnost, že rána z pistole hráče trefí
export const trefa=({d,rychlost=0,telo=0,obt})=>max(.06,min(.85,.92-d*.034-(rychlost>3?.22:rychlost>1?.1:0)-[0,.12,.2][telo]))*(obt==='klid'?.6:1);
// kdo je v domě: pevně podle semínka, takže návrat do domu nic nepřidá
export function osazeni(seme,bi,n,{obt,ucel='byty',plocha=200,zvlast=null,vchod=false}={}){
  const R=nahodne(semeno(seme,'npc',bi,n));for(let i=0;i<4;i++)R();const o=[];if(zvlast)o.push(...zvlast);else{const p=(ucel==='byty'?.20:ucel==='sklad'||ucel==='obchod'?.34:.28)*min(1.5,.6+plocha/500);if(R()<p){const r=R();o.push(n===0&&r<.45?'pes':r<.75?'nuz':'strelec');if(plocha>350&&R()<.4)o.push(R()<.5&&n===0?'pes':'nuz')}}
  if(obt==='klid'&&o.length){const q=R();return zvlast?o.slice(0,1):q<.35?o.slice(0,1):[]}return o}
export const idNpc=(bi,n,i)=>`${bi}.${n}.${i}`;
export function koristNpc(typ,R=Math.random){return (TYPY[typ].korist||[]).filter(q=>R()<q[1]).map(q=>[q[0],q[2]])}
