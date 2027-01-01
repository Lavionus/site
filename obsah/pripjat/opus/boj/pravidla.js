// Pripjať (Opus 5.6) – pravidla výpravy s batohem: věci, zbraně, léčení, skrýše a smysly protivníků. Bez DOM a bez 3D, testuje _test/pripjat_boj_test.js.
const {min,max,floor,hypot,round}=Math;
// místo v batohu: zbraně, náboje a baterie se nepočítají
export const STROP_M=4.3,rychlostM=(zaklad,tempo,noc=1)=>Math.min(STROP_M,zaklad*tempo*noc);
export const VECI={
  nuz:{nazev:'Nůž',kg:.2,druh:'zbran'},sekera:{nazev:'Sekera',kg:1.6,druh:'zbran'},pistole:{nazev:'Pistole',kg:.9,druh:'zbran'},brokovnice:{nazev:'Brokovnice',kg:3.2,druh:'zbran'},
  naboje:{nazev:'Náboje do pistole',kg:.012,druh:'munice',max:64},patrony:{nazev:'Patrony do brokovnice',kg:.045,druh:'munice',max:24},baterie:{nazev:'Baterie',kg:.05,druh:'baterie'},
  obvaz:{nazev:'Obvaz',kg:.05,druh:'leceni',hp:30,cas:1.6},lekarnicka:{nazev:'Lékárnička',kg:.6,druh:'leceni',hp:70,cas:2.6},jod:{nazev:'Jódové tablety',kg:.03,druh:'leceni',davka:30,cas:.9},
  konzerva:{nazev:'Konzerva',kg:.45,druh:'leceni',hp:15,cas:1.4,jidlo:35},voda:{nazev:'Láhev vody',kg:.8,druh:'leceni',hp:10,cas:1.1,voda:42},
  // jen ve 4. kapitole (hra/preziti.js)
  suchary:{nazev:'Suchary',kg:.2,druh:'leceni',cas:1.2,jidlo:20},antibiotika:{nazev:'Antibiotika',kg:.03,druh:'leceni',cas:.9,nakaza:60},
  prkna:{nazev:'Prkna',kg:.9,druh:'material',max:20},hrebiky:{nazev:'Hřebíky',kg:.008,druh:'material',max:40},latka:{nazev:'Látka',kg:.2,druh:'material',max:20},lih:{nazev:'Líh',kg:.5,druh:'material',max:10},
  molotov:{nazev:'Zápalná láhev',kg:.65,druh:'vybava',max:5},past:{nazev:'Prkno s hřebíky',kg:.9,druh:'vybava',max:6},
  // útočiště a vylepšení (hra/tabor.js); riziko = pití může nakazit
  kalna:{nazev:'Voda z řeky',kg:.8,druh:'leceni',cas:1.1,voda:34,riziko:1},lahev:{nazev:'Prázdná láhev',kg:.3,druh:'material',max:8},plechovka:{nazev:'Prázdná plechovka',kg:.06,druh:'material',max:12},
  tlumic:{nazev:'Tlumič',kg:.4,druh:'vybava',max:3},budik:{nazev:'Budík',kg:.3,druh:'vybava',max:3},alarm:{nazev:'Plechovky na provázku',kg:.35,druh:'stavba',max:4},
  truhla:{nazev:'Truhla',kg:4.5,druh:'stavba',max:1},varic:{nazev:'Lihový vařič',kg:.19,druh:'stavba',max:1},lampa:{nazev:'Lihová lampa',kg:.9,druh:'stavba',max:2},sud:{nazev:'Sud na dešťovku',kg:3.6,druh:'stavba',max:1},
  // jídlo, léky, výstroj na sebe (kam = na které místo těla) a nářadí
  cokolada:{nazev:'Čokoláda',kg:.1,druh:'leceni',cas:.9,jidlo:14,sily:12},kompot:{nazev:'Kompot',kg:.7,druh:'leceni',cas:1.3,jidlo:22,voda:18},prasky:{nazev:'Prášky na bolest',kg:.02,druh:'leceni',cas:.7,bolest:3},
  caj:{nazev:'Čaj',kg:.05,druh:'material',max:10},provaz:{nazev:'Provaz',kg:.25,druh:'material',max:8},soucastky:{nazev:'Součástky',kg:.15,druh:'material',max:20},
  cistici:{nazev:'Tablety do vody',kg:.02,druh:'vybava',max:6},sada:{nazev:'Sada na údržbu',kg:.5,druh:'vybava',max:4},svetlice:{nazev:'Světlice',kg:.2,druh:'vybava',max:5},filtr:{nazev:'Filtr do masky',kg:.25,druh:'vybava',max:6},
  dalekohled:{nazev:'Dalekohled',kg:.8,druh:'vybava',max:1},spacak:{nazev:'Spacák',kg:1.4,druh:'vybava',max:1},prirucka:{nazev:'Příručka přežití',kg:.3,druh:'vybava',max:1},plan:{nazev:'Mapka s křížkem',kg:.02,druh:'vybava',max:3},
  maska:{nazev:'Plynová maska',kg:.9,druh:'vystroj',max:1,kam:'tvar'},bunda:{nazev:'Vatovaná bunda',kg:1.4,druh:'vystroj',max:1,kam:'telo'},vesta:{nazev:'Vojenská vesta',kg:5.5,druh:'vystroj',max:1,kam:'telo'},tenisky:{nazev:'Tenisky',kg:.5,druh:'vystroj',max:1,kam:'boty'},krosna:{nazev:'Turistická krosna',kg:1.2,druh:'vystroj',max:1,kam:'zada'},
  pacidlo:{nazev:'Páčidlo',kg:1.8,druh:'zbran'},kopi:{nazev:'Kopí',kg:1.1,druh:'zbran'},
  // těžba, stavění a obchod (hra/tezba.js, hra/bloky.js, hra/obchod.js)
  sekerka:{nazev:'Kamenná sekerka',kg:1,druh:'zbran'},krumpac:{nazev:'Krumpáč',kg:2,druh:'zbran'},lopata:{nazev:'Lopata',kg:1.4,druh:'zbran'},kladivo:{nazev:'Kladivo',kg:.9,druh:'zbran'},palka:{nazev:'Palice s hřeby',kg:.9,druh:'zbran'},kuse:{nazev:'Kuše',kg:2.4,druh:'zbran'},
  drevo:{nazev:'Polena',kg:.3,druh:'material',max:200},kamen:{nazev:'Kámen',kg:.3,druh:'material',max:200},srot:{nazev:'Železný šrot',kg:.3,druh:'material',max:200},cement:{nazev:'Cement',kg:.3,druh:'material',max:200},ocel:{nazev:'Ocel',kg:.5,druh:'material',max:100},prach:{nazev:'Střelný prach',kg:.05,druh:'material',max:60},
  ram:{nazev:'Dřevěný rám',kg:.2,druh:'stavivo',max:150},hroty:{nazev:'Dřevěné hroty',kg:.8,druh:'stavivo',max:30},drat:{nazev:'Ostnatý drát',kg:.4,druh:'stavivo',max:30},dvereb:{nazev:'Dveře se zárubní',kg:2.6,druh:'stavivo',max:6},poklop:{nazev:'Poklop',kg:1.7,druh:'stavivo',max:6},zebrik:{nazev:'Žebřík',kg:.3,druh:'stavivo',max:30},
  // zahrádka, lov a vaření (hra/zahrada.js); zareni = přidá dávku, varene = z ohniště
  brambory:{nazev:'Brambory',kg:.15,druh:'surovina',max:60},mrkev:{nazev:'Mrkev',kg:.08,druh:'leceni',cas:.9,jidlo:9,voda:3},hermanek:{nazev:'Heřmánek',kg:.02,druh:'surovina',max:40},houby:{nazev:'Houby',kg:.1,druh:'surovina',max:40},jablko:{nazev:'Plané jablko',kg:.12,druh:'leceni',cas:.9,jidlo:9,voda:6,zareni:3},
  semmrkev:{nazev:'Semínka mrkve',kg:.005,druh:'surovina',max:30},semher:{nazev:'Semínka heřmánku',kg:.005,druh:'surovina',max:30},maso:{nazev:'Syrové maso',kg:.4,druh:'leceni',cas:1.4,jidlo:16,riziko:1},kuze:{nazev:'Kůže',kg:.5,druh:'material',max:30},
  pecene:{nazev:'Pečené maso',kg:.35,druh:'leceni',cas:1.4,jidlo:38,sily:6,varene:1},peceneb:{nazev:'Pečené brambory',kg:.3,druh:'leceni',cas:1.2,jidlo:26,varene:1},polevka:{nazev:'Zeleninová polévka',kg:.55,druh:'leceni',cas:1.6,jidlo:34,voda:26,sily:8,varene:1},houbovka:{nazev:'Houbová polévka',kg:.6,druh:'leceni',cas:1.6,jidlo:30,voda:24,zareni:5,varene:1},
  gulas:{nazev:'Guláš',kg:.6,druh:'leceni',cas:1.8,jidlo:62,voda:12,sily:16,varene:1},susene:{nazev:'Sušené maso',kg:.12,druh:'leceni',cas:1.1,jidlo:24,varene:1},bylinkovy:{nazev:'Heřmánkový čaj',kg:.8,druh:'leceni',cas:1.1,voda:42,nakaza:14,sily:8},
  zahon:{nazev:'Záhon v bedně',kg:2.7,druh:'stavba',max:2},oko:{nazev:'Oko na zajíce',kg:.25,druh:'stavba',max:6},kozenka:{nazev:'Kožená bunda',kg:2.4,druh:'vystroj',max:1,kam:'telo'},
  // kolo a elektřina (hra/kolo.js, hra/elektrina.js)
  kolo:{nazev:'Jízdní kolo',kg:8,druh:'stavba',max:1},benzin:{nazev:'Benzin',kg:.75,druh:'material',max:20},generator:{nazev:'Elektrocentrála',kg:11,druh:'stavba',max:1},reflektor:{nazev:'Reflektor',kg:1.5,druh:'stavba',max:4},samostril:{nazev:'Samostříl',kg:5,druh:'stavba',max:2},eldrat:{nazev:'Elektrický drát',kg:.45,druh:'stavivo',max:30},
  // úpravy zbraní; účinky jsou v UPRAVY
  hledi:{nazev:'Hledí s čočkou',kg:.25,druh:'uprava',max:3},zasobnikv:{nazev:'Větší zásobník',kg:.3,druh:'uprava',max:3},rychlo:{nazev:'Pás na náboje',kg:.5,druh:'uprava',max:3},pazba:{nazev:'Tlumená pažba',kg:.5,druh:'uprava',max:3},
  zavazi:{nazev:'Závaží na hlavici',kg:.6,druh:'uprava',max:3},omotavka:{nazev:'Kožená omotávka',kg:.2,druh:'uprava',max:3},brit:{nazev:'Kalené ostří',kg:.5,druh:'uprava',max:3},siroky:{nazev:'Široký břit',kg:.5,druh:'uprava',max:3},
  sperhak:{nazev:'Šperhák',kg:.05,druh:'vybava',max:12},
  ohniste:{nazev:'Ohniště',kg:1.7,druh:'stavba',max:1},ponk:{nazev:'Ponk',kg:6,druh:'stavba',max:1},vyhen:{nazev:'Výheň',kg:6.5,druh:'stavba',max:1},sipy:{nazev:'Šípy do kuše',kg:.05,druh:'munice',max:60},rubly:{nazev:'Rubly',kg:.001,druh:'penize',max:5000}};
export const mezVeci=j=>max(99,VECI[j]?.max||0);
export const UMY=['nosic','tichy','tesar','skromny','zdravotnik','odolny','vytrvalec','strelec','reznik','hledac','horal','stavitel','kutil','pastar','smlouvac','ucenlivy','lehkonohy','kuchar','lovec','zahradnik','elektrikar','zbrojir','zamecnik'];      // zkušenosti z Přežití, popisy v hra/tabor.js
export const TLUMIC=14;                                                    // kolik výstřelů tlumič vydrží
const um=(b,j)=>!!b?.um?.includes(j);
// vydrz = kolik ran nebo výstřelů, než je zbraň na nule (jen Přežití); zlom = pak se zlomí
// dosah v metrech, cas = jedna rána, zasah = kdy v ráně dopadne, hluk = na kolik metrů je slyšet
export const ZBRANE={
  nuz:{dmg:34,dosah:1.55,cas:.46,zasah:.45,hluk:2.5,uhel:.75,vydrz:80},sekera:{dmg:60,dosah:1.8,cas:.86,zasah:.52,hluk:4,uhel:.8,vydrz:130},
  pacidlo:{dmg:46,dosah:1.75,cas:.64,zasah:.5,hluk:3.5,uhel:.8,vydrz:260},kopi:{dmg:52,dosah:2.5,cas:.8,zasah:.42,hluk:2.5,uhel:.42,vydrz:34,zlom:1},
  pistole:{dmg:42,zasobnik:8,naboj:'naboje',cas:.27,dobit:1.7,hluk:65,rozptyl:.022,mireni:.006,dalka:70,trh:.030,vydrz:150},
  brokovnice:{dmg:96,zasobnik:2,naboj:'patrony',cas:.5,dobit:2.1,hluk:85,rozptyl:.03,mireni:.018,dalka:28,broky:1,trh:.075,vydrz:90}};
// nářadí: na boj slabší, zato se jím těží (hra/tezba.js) a staví
Object.assign(ZBRANE,{sekerka:{dmg:28,dosah:1.65,cas:.62,zasah:.48,hluk:4,uhel:.75,vydrz:240},krumpac:{dmg:44,dosah:1.85,cas:.92,zasah:.52,hluk:5,uhel:.75,vydrz:320},lopata:{dmg:36,dosah:1.95,cas:.8,zasah:.5,hluk:4.5,uhel:.8,vydrz:280},kladivo:{dmg:26,dosah:1.55,cas:.52,zasah:.45,hluk:4,uhel:.75,vydrz:500},palka:{dmg:56,dosah:1.8,cas:.74,zasah:.5,hluk:3.5,uhel:.85,vydrz:170},
  kuse:{dmg:78,zasobnik:1,naboj:'sipy',cas:.35,dobit:1.8,hluk:7,rozptyl:.02,mireni:.004,dalka:48,trh:.018,vydrz:120}});
export const NARADI=['sekerka','krumpac','lopata','kladivo'],STRELNE=['pistole','brokovnice','kuse'];
export const PORADI=['nuz','sekera','pistole','brokovnice','pacidlo','kopi','sekerka','krumpac','lopata','kladivo','palka','kuse'];
export const SKUPINY=[['nuz','sekerka','krumpac','lopata','kladivo'],['sekera','palka','pacidlo','kopi'],['pistole','kuse'],['brokovnice']];              // klávesy 1–4; když je zbraní víc, střídají se
export const klavesaZ=j=>SKUPINY.findIndex(l=>l.includes(j))+1;
export const naKlavese=(b,n)=>{const l=(SKUPINY[n-1]||[]).filter(j=>b.zbrane.includes(j)),i=l.indexOf(b.ruka);return !l.length?undefined:i<0?l[0]:l[i+1]||null};   // undefined = nemá, null = schovat
export const MIST={bez:4,batoh:12};
// Přežití: místo počtu věcí rozhoduje váha v kilech. Přes nosnost se dá nést ještě kousek navíc, ale pomaleji a bez běhu
export const NOSNOST={zaklad:20,nosic:5,kapsy:2.5,krosna:8,strop:1.3},KAPSY=2;
export const MISTA_TELA=['tvar','telo','boty','zada'];
export const HP=100;

export const novyBoj=(seme=1)=>({seme,hp:HP,batoh:false,zbrane:[],ruka:null,nabito:{pistole:0,brokovnice:0,kuse:0},tlumic:0,um:[],kapsy:0,zdatnost:0,kolo:0,stupen:0,nosi:{},stavZ:{},jakZ:{},modyZ:{},bolest:0,filtr:0,veci:{},prohledane:{},mrtvi:[],dvere:{},smula:0,hledano:0,porazeno:0,byl:{}});
const cis=(v,d,a=0,b=1e6)=>Number.isFinite(v)?max(a,min(b,v)):d;
export function oprav(o){ // poškozené uložení se srovná, nikdy nespadne
  const b=novyBoj(cis(o?.seme,1,1,2147483646)|0||1);if(!o||typeof o!=='object')return b;b.hp=cis(o.hp,HP,1,HP);b.batoh=!!o.batoh;b.tlumic=cis(o.tlumic,0,0,TLUMIC)|0;b.um=UMY.filter(j=>Array.isArray(o.um)&&o.um.includes(j));b.zbrane=PORADI.filter(z=>Array.isArray(o.zbrane)&&o.zbrane.includes(z));b.ruka=b.zbrane.includes(o.ruka)?o.ruka:null;
  if(o.preziti){b.preziti=true;for(const z of b.zbrane){if(Number.isInteger(o.jakZ?.[z]))b.jakZ[z]=cis(o.jakZ[z],BEZNA,1,MISTROVSKA);if(Array.isArray(o.modyZ?.[z])){const l=opravMody(z,o.modyZ[z],jakost(b,z));if(l.length)b.modyZ[z]=l}}}
  for(const z of STRELNE)b.nabito[z]=cis(o.nabito?.[z],0,0,zasobnik(b,z))|0;for(const [k,v] of Object.entries(o.veci||{}))if(VECI[k]&&VECI[k].druh!=='zbran'&&v>0)b.veci[k]=cis(v,0,0,mezVeci(k))|0;
  if(o.prohledane&&typeof o.prohledane==='object')for(const [k,l] of Object.entries(o.prohledane))if(Array.isArray(l))b.prohledane[k]=l.filter(q=>Array.isArray(q)&&VECI[q[0]]&&q[1]>0).map(q=>q[2]>0?[q[0],q[1],cis(q[2],BEZNA,1,MISTROVSKA)|0]:[q[0],q[1]]);
  if(Array.isArray(o.mrtvi))b.mrtvi=o.mrtvi.filter(q=>typeof q==='string');if(o.dvere&&typeof o.dvere==='object')for(const [k,d] of Object.entries(o.dvere))if(d&&typeof d==='object')b.dvere[k]=d;if(o.byl&&typeof o.byl==='object')for(const [k,l] of Object.entries(o.byl))if(Array.isArray(l))b.byl[k]=l.filter(Number.isInteger);for(const k of ['smula','hledano','porazeno'])b[k]=cis(o[k],0)|0;
  b.kapsy=cis(o.kapsy,0,0,KAPSY)|0;b.zdatnost=cis(o.zdatnost,0,0,99)|0;b.kolo=cis(o.kolo,0,0,9999)|0;b.stupen=cis(o.stupen,0,0,6)|0;b.bolest=cis(o.bolest,0,0,24);b.filtr=cis(o.filtr,0,0,100);for(const k of MISTA_TELA)if(VECI[o.nosi?.[k]]?.kam===k)b.nosi[k]=o.nosi[k];for(const z of b.zbrane)if(Number.isFinite(o.stavZ?.[z]))b.stavZ[z]=cis(o.stavZ[z],100,0,100);return b}

// ---------- batoh ----------
export const kapacita=b=>b.batoh?MIST.batoh:MIST.bez;
export const nosi=(b,j)=>b.nosi?.[VECI[j]?.kam]===j;
export const nosnost=b=>NOSNOST.zaklad+(um(b,'nosic')?NOSNOST.nosic:0)+b.kapsy*NOSNOST.kapsy+(nosi(b,'krosna')?NOSNOST.krosna:0)+(b.zdatnost||0);
export const vaha=b=>round((Object.entries(b.veci).reduce((a,[k,n])=>a+VECI[k].kg*n,0)+b.zbrane.reduce((a,z)=>a+VECI[z].kg,0))*1000)/1000;      // co je na sobě, se nepočítá
export const pretizeni=b=>b.preziti?max(0,vaha(b)/nosnost(b)-1):0;
export const vejdeSe=(b,j)=>max(0,floor((nosnost(b)*NOSNOST.strop-vaha(b))/VECI[j].kg+1e-6));
export const obsazeno=b=>Object.entries(b.veci).reduce((a,[k,n])=>a+(VECI[k].druh==='leceni'?n:0),0);
export const kolik=(b,j)=>b.veci[j]||0;
// Vrátí, kolik kusů se vešlo; volne = výměna jedné věci za jinou, váha se nehlídá
// jak = jakost zbraně; lepší kus (nebo stejně dobrý za skoro rozbitý) ten starý nahradí
export function pridej(b,j,n=1,volne=false,jak=BEZNA){const V=VECI[j];if(!V||n<=0)return 0;
  if(V.druh==='zbran'){if(b.zbrane.includes(j)){if(!lepsiKus(b,j,jak))return 0;if(jak>jakost(b,j)&&ZE_STARE[j])pridej(b,'srot',ZE_STARE[j],true);delete b.stavZ[j];b.jakZ[j]=jak;return 1}if(b.preziti)b.jakZ[j]=jak;b.zbrane=PORADI.filter(z=>z===j||b.zbrane.includes(z));if(!b.ruka)b.ruka=j;delete b.stavZ[j];return 1}
  const jde=b.preziti?min(n,(volne?mezVeci(j):V.max||99)-kolik(b,j),volne?1e4:vejdeSe(b,j)):V.druh==='leceni'?min(n,kapacita(b)-obsazeno(b)):min(n,(V.max||99)-kolik(b,j));if(jde<=0)return 0;b.veci[j]=kolik(b,j)+jde;return jde}
export function uber(b,j,n=1){const k=min(n,kolik(b,j));b.veci[j]=kolik(b,j)-k;if(!b.veci[j])delete b.veci[j];return k}
// co se hodí nejvíc: malé zranění nejdřív obvazem, velké lékárničkou
export function nejLek(b){const ch=HP-b.hp;if(ch<1)return null;const l=['obvaz','lekarnicka','konzerva','voda'].filter(k=>kolik(b,k));if(!l.length)return null;return ch>=55&&kolik(b,'lekarnicka')?'lekarnicka':l.sort((p,q)=>Math.abs(VECI[p].hp-ch)-Math.abs(VECI[q].hp-ch))[0]}
// má smysl to teď použít? V Přežití (stav.pz) jídlo a pití nehojí rány přímo, zaženou hlad a žízeň
export function uzitek(b,j,stav){const V=VECI[j],p=stav?.pz;if(V?.druh!=='leceni')return false;if(p&&(V.jidlo||V.voda))return !!(V.jidlo&&p.jidlo<97||V.voda&&p.voda<97||V.sily&&p.sily<90||V.nakaza&&p.nakaza>0);if(V.bolest)return !!p&&b.bolest<.5;return !!(V.hp&&b.hp<HP||V.davka&&stav?.davka>0||V.nakaza&&p?.nakaza>0)}
export function pouzijLek(b,j,stav){const V=VECI[j],p=stav?.pz;if(!kolik(b,j)||!uzitek(b,j,stav))return false;uber(b,j);if(p){for(const k of ['jidlo','voda','sily'])if(V[k])p[k]=min(100,p[k]+V[k]*(k==='jidlo'&&V.varene&&um(b,'kuchar')?1.25:1));if(V.zareni)stav.davka=min(99,stav.davka+V.zareni);if(V.bolest)b.bolest=V.bolest;if(j==='voda'||j==='kalna'||j==='bylinkovy')pridej(b,'lahev',1,true);if(j==='konzerva')pridej(b,'plechovka',1,true);if(V.riziko){stav.davka=min(99,stav.davka+7);if(Math.random()<.5)p.nakaza=min(100,p.nakaza+9)}if(V.nakaza)p.nakaza=max(0,p.nakaza-V.nakaza)}if(V.hp)b.hp=min(HP,b.hp+(p&&(V.jidlo||V.voda)?4:V.hp*(um(b,'zdravotnik')?1.5:1)));if(V.davka)stav.davka=max(0,stav.davka-V.davka);return true}

// ---------- jakost a úpravy ---------- jen Přežití; sila a vydrz jsou násobky, mist = kolik úprav se na zbraň vejde
export const JAKOST=[null,{nazev:'mizerná',sila:.87,vydrz:.7,mist:0},{nazev:'běžná',sila:1,vydrz:1,mist:1},{nazev:'dobrá',sila:1.1,vydrz:1.35,mist:1},{nazev:'výborná',sila:1.2,vydrz:1.75,mist:2},{nazev:'mistrovská',sila:1.32,vydrz:2.3,mist:3}];
export const BEZNA=2,MISTROVSKA=5;
const ZE_STARE={nuz:1,sekera:2,sekerka:0,krumpac:3,lopata:2,kladivo:1,pacidlo:2,pistole:2,brokovnice:3,kuse:1};      // šrot z vyměněného kusu
const NABLIZKO=['nuz','sekera','pacidlo','kopi','sekerka','krumpac','lopata','kladivo','palka'];
// na = na které zbraně patří; ostatní čísla jsou násobky
export const UPRAVY={
  hledi:{na:['pistole','brokovnice','kuse'],mireni:.45,rozptyl:.8,popis:['Přesnost při míření','×2']},zasobnikv:{na:['pistole'],zasobnik:1.5,popis:['Nábojů v zásobníku','+50 %']},
  rychlo:{na:['pistole','brokovnice','kuse'],dobit:.65,popis:['Doba nabíjení','−35 %']},pazba:{na:['pistole','brokovnice','kuse'],trh:.5,rozptyl:.7,popis:['Zpětný ráz','−50 %']},
  zavazi:{na:['sekera','palka','pacidlo','kladivo'],sila:1.25,cas:1.08,popis:['Síla rány','+25 %']},omotavka:{na:NABLIZKO,cas:.84,popis:['Doba rány','−16 %']},
  brit:{na:['nuz','sekera','kopi','sekerka','krumpac','lopata'],vydrz:2,sila:1.08,popis:['Výdrž','×2']},siroky:{na:['sekera','sekerka','krumpac','lopata'],tezba:1.35,popis:['Těžba','+35 %']}};
export const jakost=(b,z)=>b?.preziti?b.jakZ?.[z]??BEZNA:BEZNA;
export const mody=(b,z)=>b?.preziti&&b.modyZ?.[z]||[];
const krat=(b,z,k)=>mody(b,z).reduce((a,m)=>a*(UPRAVY[m][k]||1),1);
const opravMody=(z,l,jak)=>l.filter((m,i)=>UPRAVY[m]?.na.includes(z)&&l.indexOf(m)===i).slice(0,JAKOST[jak].mist);
export const lepsiKus=(b,z,jak=BEZNA)=>!b.zbrane.includes(z)||!!b.preziti&&(jak>jakost(b,z)||jak===jakost(b,z)&&stavZbrane(b,z)<TUPA);
export const silaZbrane=(b,z)=>JAKOST[jakost(b,z)].sila*krat(b,z,'sila');
export const vydrzZbrane=(b,z)=>ZBRANE[z].vydrz*JAKOST[jakost(b,z)].vydrz*krat(b,z,'vydrz');
export const zasobnik=(b,z)=>round((ZBRANE[z].zasobnik||0)*krat(b,z,'zasobnik'));
export const casRany=(b,z)=>ZBRANE[z].cas*krat(b,z,'cas');
export const trhnuti=(b,z)=>(ZBRANE[z].trh||0)*krat(b,z,'trh');
export const silaTezby=(b,z)=>(1+(JAKOST[jakost(b,z)].sila-1)*.8)*krat(b,z,'tezba');
export const mistNaUpravy=(b,z)=>JAKOST[jakost(b,z)].mist-mody(b,z).length;
export const jdeNasadit=(b,z,m)=>!!b.preziti&&b.zbrane.includes(z)&&!!UPRAVY[m]?.na.includes(z)&&!mody(b,z).includes(m)&&mistNaUpravy(b,z)>0&&kolik(b,m)>0;
export function nasadUpravu(b,z,m){if(!jdeNasadit(b,z,m))return false;uber(b,m);b.modyZ[z]=[...mody(b,z),m];return true}
export function sundejUpravu(b,z,m){if(!mody(b,z).includes(m))return false;b.modyZ[z]=b.modyZ[z].filter(q=>q!==m);if(!b.modyZ[z].length)delete b.modyZ[z];pridej(b,m,1,true);if(ZBRANE[z].zasobnik&&b.nabito[z]>zasobnik(b,z)){pridej(b,ZBRANE[z].naboj,b.nabito[z]-zasobnik(b,z),true);b.nabito[z]=zasobnik(b,z)}return true}
// zbraň odchází z batohu i s úpravami: na zem, obchodníkovi nebo se zlomila. Náboje nad běžný zásobník zůstanou
export function odeberZbran(b,z){if(!b.zbrane.includes(z))return null;const o={stav:stavZbrane(b,z),jak:jakost(b,z),mody:[...mody(b,z)]};b.zbrane=b.zbrane.filter(q=>q!==z);delete b.stavZ[z];delete b.jakZ[z];delete b.modyZ[z];if(ZBRANE[z].zasobnik&&b.nabito[z]>ZBRANE[z].zasobnik){pridej(b,ZBRANE[z].naboj,b.nabito[z]-ZBRANE[z].zasobnik,true);b.nabito[z]=ZBRANE[z].zasobnik}if(b.ruka===z)b.ruka=null;return o}
export function vratZbran(b,z,o){if(!pridej(b,z,1,true,o.jak??BEZNA))return 0;if(o.stav!=null)b.stavZ[z]=o.stav;const l=opravMody(z,[...(o.mody||[]),...mody(b,z)],jakost(b,z));for(const m of [...(o.mody||[]),...mody(b,z)])if(!l.includes(m))pridej(b,m,1,true);if(l.length)b.modyZ[z]=l;return 1}
// jak dobrá je nalezená zbraň; stupen 0–6 roste s úrovní a dny
export const jakostNalezu=(R,stupen=0)=>{const r=R()+stupen*.055;return r<.26?1:r<.68?2:r<.90?3:r<1.08?4:5};
// oprava na ponku spraví zbraň úplně
const KOV={srot:2,soucastky:1},DREVENA={prkna:1,hrebiky:3};
export function cenaOpravy(b,z){const o={...(['kopi','palka'].includes(z)?DREVENA:z==='sekerka'?{drevo:1,kamen:2}:z==='kuse'?{prkna:1,provaz:1}:KOV)},k=um(b,'zbrojir')?.5:1;if(jakost(b,z)>=4)o.ocel=1;for(const j in o)o[j]=max(1,floor(o[j]*k));return o}
export const jdeOpravit=(b,z)=>b.zbrane.includes(z)&&stavZbrane(b,z)<95&&Object.entries(cenaOpravy(b,z)).every(([j,n])=>kolik(b,j)>=n);
export function opravZbran(b,z){if(!jdeOpravit(b,z))return false;for(const [j,n] of Object.entries(cenaOpravy(b,z)))uber(b,j,n);b.stavZ[z]=100;return true}

// ---------- zbraně ----------
// nasadit tlumič na pistoli
export function nasadTlumic(b){if(!b.zbrane.includes('pistole')||b.tlumic>=TLUMIC||!uber(b,'tlumic'))return false;b.tlumic=TLUMIC;return true}
export const hlukRany=(b,z)=>z==='pistole'&&b.tlumic>0?15:ZBRANE[z].hluk;
export const casDobiti=(b,z)=>ZBRANE[z].dobit*(um(b,'strelec')?.62:1)*krat(b,z,'dobit');
export const rozptyl=(b,z,miri)=>(miri?ZBRANE[z].mireni:ZBRANE[z].rozptyl)*(um(b,'strelec')?.65:1)*krat(b,z,miri?'mireni':'rozptyl');
export const hlukKroku=b=>(um(b,'tichy')?.5:1)*(nosi(b,'tenisky')?.65:1)*(nosi(b,'vesta')?1.2:1);
// opotřebení: ostří se tupí, střelná zbraň se zanáší a začne se zasekávat
export const stavZbrane=(b,z)=>b.stavZ?.[z]??100;
export const TUPA=40;
export function opotrebuj(b,z){const V=ZBRANE[z]?.vydrz;if(!b.preziti||!V)return null;const a=stavZbrane(b,z),n=max(0,a-100/vydrzZbrane(b,z));b.stavZ[z]=n;if(n<=0&&ZBRANE[z].zlom){const r=b.ruka;for(const m of odeberZbran(b,z).mody)pridej(b,m,1,true);b.ruka=r===z?b.zbrane[0]||null:r;return 'zlom'}return a>=TUPA&&n<TUPA?'tupa':null}
export const zasekSance=(b,z)=>b.preziti&&ZBRANE[z]?.zasobnik&&z!=='kuse'?max(0,1-stavZbrane(b,z)/TUPA)*.28:0;
export function udrzuj(b,z){if(!b.zbrane.includes(z)||stavZbrane(b,z)>90||!uber(b,'sada'))return false;b.stavZ[z]=min(100,stavZbrane(b,z)+65);return true}
export const ochrana=b=>b.preziti?(nosi(b,'vesta')?.62:nosi(b,'kozenka')?.74:nosi(b,'bunda')?.82:1)*(b.bolest>0?.75:1):1;
export const maskaChrani=b=>!!b?.preziti&&nosi(b,'maska')&&b.filtr>0;
export const rychleHleda=b=>um(b,'hledac')?.5:1;
export function vystrel(b){const Z=ZBRANE[b.ruka];if(!Z?.zasobnik||b.nabito[b.ruka]<=0)return false;b.nabito[b.ruka]--;return true}
export const jdeDobit=(b,z=b.ruka)=>!!ZBRANE[z]?.zasobnik&&b.nabito[z]<zasobnik(b,z)&&kolik(b,ZBRANE[z].naboj)>0;
export function dobij(b,z=b.ruka){if(!jdeDobit(b,z))return 0;const n=uber(b,ZBRANE[z].naboj,zasobnik(b,z)-b.nabito[z]);b.nabito[z]+=n;return n}
// poškození: hlava dvojnásob, nůž zezadu na nic netušícího trojnásob, broky slábnou se vzdáleností
export function rana(z,{hlava=false,nevi=false,zezadu=false,d=0,boj=null}={}){const Z=ZBRANE[z];let q=Z.dmg*(!Z.zasobnik&&um(boj,'reznik')?4/3:1);if(boj?.preziti)q*=silaZbrane(boj,z);if(boj?.preziti&&!Z.zasobnik)q*=.55+.45*min(1,stavZbrane(boj,z)/50);if(Z.broky)q*=max(.12,1-max(0,d-5)/24);if(hlava)q*=Z.broky?1.3:2.3;if(!Z.zasobnik&&nevi)q*=zezadu?3:1.6;return round(q)}
export function zran(b,dmg,obt){b.hp=max(0,b.hp-round(dmg*(obt==='klid'?.4:1)*ochrana(b)));return b.hp<=0}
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
  kuchyn:[['konzerva',.40,1,2],['voda',.36,1,2],['suchary',.30,1,2],['nuz',.15,1,1],['lih',.18,1,1],['lahev',.28,1,2],['plechovka',.22,1,3],['kompot',.18,1,2],['caj',.18,1,2],['cokolada',.10,1,1],['brambory',.15,1,3],['semmrkev',.06,1,1]],skrin:[['latka',.46,1,3],['obvaz',.14,1,1],['suchary',.10,1,1],['patrony',.08,2,4],['naboje',.09,3,6],['brokovnice',.02,1,1],['baterie',.08,1,1],['budik',.07,1,1],['provaz',.08,1,1],['bunda',.07,1,1],['tenisky',.05,1,1],['spacak',.03,1,1],['krosna',.025,1,1]],
  supliky:[['hrebiky',.20,3,7],['naboje',.14,3,7],['latka',.18,1,2],['baterie',.15,1,1],['antibiotika',.09,1,1],['jod',.08,1,1],['pistole',.035,1,1],['budik',.06,1,1],['prasky',.12,1,1],['cokolada',.09,1,1],['soucastky',.08,1,2],['plan',.045,1,1],['prirucka',.025,1,1],['dalekohled',.025,1,1],['semmrkev',.05,1,2],['semher',.06,1,2]],sklad:[['prkna',.42,2,4],['hrebiky',.34,4,9],['konzerva',.30,1,3],['voda',.30,1,2],['patrony',.10,2,4],['sekera',.06,1,1],['plechovka',.18,1,3],['lahev',.15,1,2],['provaz',.22,1,2],['soucastky',.15,1,3],['kompot',.12,1,2],['sada',.10,1,1],['pacidlo',.07,1,1],['filtr',.06,1,1],['svetlice',.06,1,2],['cement',.10,4,9],['palka',.05,1,1],['brambory',.16,2,4],['benzin',.08,1,2]],
  bedna:[['prkna',.36,2,4],['hrebiky',.30,4,8],['konzerva',.24,1,2],['naboje',.18,4,8],['patrony',.14,2,5],['brokovnice',.035,1,1],['svetlice',.18,1,2],['filtr',.14,1,2],['sada',.12,1,1],['maska',.09,1,1],['vesta',.03,1,1],['prach',.14,3,7],['cement',.12,4,8]],lekarna:[['obvaz',.70,1,2],['antibiotika',.50,1,2],['lih',.55,1,2],['lekarnicka',.28,1,1],['jod',.35,1,1],['prasky',.42,1,2],['cistici',.28,1,2],['maska',.05,1,1]],
  pult:[['voda',.35,1,2],['suchary',.35,1,2],['konzerva',.28,1,2],['baterie',.18,1,2],['naboje',.10,3,6],['lahev',.24,1,2],['cokolada',.24,1,2],['caj',.16,1,2],['cistici',.08,1,1]],naradi:[['hrebiky',.62,5,12],['prkna',.50,2,4],['sekera',.24,1,1],['lih',.16,1,1],['patrony',.10,2,3],['soucastky',.42,1,4],['provaz',.26,1,2],['sada',.22,1,1],['pacidlo',.20,1,1],['srot',.30,2,6],['kladivo',.18,1,1],['krumpac',.07,1,1],['lopata',.09,1,1],['prach',.10,3,6],['semmrkev',.10,1,2],['semher',.08,1,2],['benzin',.10,1,2]],
  skrinky:[['latka',.36,1,2],['voda',.20,1,1],['obvaz',.20,1,1],['naboje',.14,3,6],['suchary',.18,1,1],['pistole',.045,1,1],['tenisky',.16,1,1],['bunda',.12,1,1],['cokolada',.10,1,1],['krosna',.05,1,1],['plan',.04,1,1],['prirucka',.03,1,1]],
  // venku mezi domy (mesto/ulice.js): spíš materiál než jídlo, zbraň skoro nikdy
  vrak:[['soucastky',.34,1,2],['latka',.16,1,1],['plechovka',.14,1,2],['baterie',.07,1,1],['provaz',.08,1,1],['pacidlo',.03,1,1],['sada',.03,1,1],['lekarnicka',.02,1,1],['voda',.05,1,1],['benzin',.24,1,2]],autobus:[['latka',.40,1,2],['cokolada',.14,1,1],['voda',.16,1,1],['suchary',.14,1,1],['obvaz',.14,1,1],['bunda',.06,1,1],['lahev',.22,1,2],['lekarnicka',.05,1,1],['benzin',.20,1,2]],
  nakladak:[['prkna',.34,1,3],['provaz',.24,1,2],['soucastky',.34,1,3],['hrebiky',.20,3,6],['sada',.07,1,1],['pacidlo',.06,1,1],['lih',.10,1,1],['naboje',.05,3,5],['benzin',.34,1,3]],sanitka:[['obvaz',.60,1,2],['prasky',.30,1,1],['antibiotika',.24,1,1],['lih',.24,1,1],['cistici',.12,1,1],['lekarnicka',.14,1,1]],
  kiosek:[['cokolada',.30,1,2],['suchary',.26,1,1],['voda',.26,1,1],['baterie',.14,1,1],['plechovka',.30,1,3],['lahev',.30,1,2],['caj',.14,1,1]],kontejner:[['plechovka',.42,1,3],['lahev',.34,1,2],['latka',.20,1,1],['prkna',.10,1,1],['hrebiky',.08,2,4],['tenisky',.02,1,1]],
  sudy:[['lih',.10,1,1],['soucastky',.18,1,1],['plechovka',.16,1,2],['provaz',.10,1,1],['benzin',.22,1,2]],palety:[['prkna',.62,1,3],['hrebiky',.38,2,6],['provaz',.06,1,1]],hromada:[['prkna',.40,1,2],['latka',.32,1,2],['hrebiky',.22,2,5],['budik',.03,1,1]],
  kufry:[['latka',.56,1,2],['obvaz',.12,1,1],['prasky',.10,1,1],['cokolada',.10,1,1],['bunda',.07,1,1],['tenisky',.06,1,1],['plan',.05,1,1],['budik',.06,1,1]],stan:[['konzerva',.40,1,1],['spacak',.18,1,1],['voda',.34,1,1],['svetlice',.22,1,1],['caj',.22,1,1],['dalekohled',.08,1,1],['naboje',.16,3,6],['plan',.14,1,1]],
  stit:[['sekera',1,1,1]],lekarnicka:[['obvaz',.80,1,2],['antibiotika',.34,1,1],['lih',.30,1,1],['lekarnicka',.38,1,1],['prasky',.34,1,1],['cistici',.18,1,1]],batoh:[]};
// trezor: nejlepší kořist v domě, jeden kus výbavy je v něm vždycky
SKRYS_P.trezor=[['rubly',1,50,140],['naboje',.75,10,22],['patrony',.5,5,12],['pistole',.2,1,1],['brokovnice',.16,1,1],['sekera',.2,1,1],['krumpac',.15,1,1],['kuse',.15,1,1],['ocel',.55,5,10],['antibiotika',.5,1,2],['lekarnicka',.45,1,1],['soucastky',.5,4,9],['prirucka',.3,1,1],['vesta',.15,1,1],['maska',.15,1,1],['kozenka',.1,1,1]];
SKRYS_P.supliky.push(['sperhak',.07,1,1]);SKRYS_P.naradi.push(['sperhak',.12,1,2]);SKRYS_P.kufry.push(['sperhak',.05,1,1]);
export const VENKU=['vrak','autobus','nakladak','sanitka','kiosek','kontejner','sudy','palety','hromada','kufry','stan'];   // odtud smůla na zbraň nevede
// peníze v domácnostech a co navíc nese vyšší úroveň hráče (hra/uroven.js, stupen)
const RUBLY={supliky:.34,skrin:.18,pult:.42,skrinky:.24,kufry:.30,vrak:.10,kiosek:.30,sklad:.08},LEPSI=[['naboje',10],['patrony',6],['prach',6],['ocel',4],['cement',8],['soucastky',4],['hledi',1],['zasobnikv',1],['pazba',1],['brit',1],['siroky',1],['lekarnicka',1],['antibiotika',1],['filtr',1],['sada',1],['sipy',8],['vesta',1],['maska',1],['krosna',1]];
export const DOBA={stit:.5,lekarnicka:.8,batoh:.6,supliky:.9,autobus:1.8,nakladak:1.8,hromada:1.6};              // jak dlouho se hledá [s], jinak 1,2
export const SMULA=9;                                                      // po tolika skrýších bez zbraně se nějaká najde
const DALSI_ZBRAN=b=>b.zbrane.includes('pistole')?b.zbrane.includes('brokovnice')?null:'brokovnice':b.zbrane.some(z=>!ZBRANE[z].zasobnik)?'pistole':'nuz';
const maUz=(b,j)=>b.zbrane.includes(j)||VECI[j].max===1&&(kolik(b,j)>0||nosi(b,j));                    // druhý kus by nebyl k ničemu
// plus = o kolik tříd lepší kořist (nebezpečný dům); 'zam_…' = zamčená skrýš: víc věcí a jedna navíc jistá
export function obsahSkryse(b,id,druh0,plus=0){const zam=druh0.startsWith('zam_'),tr=druh0==='trezor',druh=zam?druh0.slice(4):druh0,st=min(8,(b.stupen||0)+plus),NEJ=tr?6:b.preziti?4:3; // co ve skrýši leží; poprvé se vylosuje, zbytek si pamatuje
  if(b.prohledane[id])return b.prohledane[id];const R=nahodne(b.kolo?semeno(b.seme,id,druh,b.kolo):semeno(b.seme,id,druh));for(let i=0;i<4;i++)R();const o=[];
  for(const [j,p,a,z] of (b.preziti?SKRYS_P:SKRYS)[druh]||[])if(R()<p*(zam?1.5:1)&&o.length<NEJ){const n=a+floor(R()*(z-a+1));if(b.preziti&&VECI[j].druh==='zbran'){const jak=druh==='stit'?BEZNA:jakostNalezu(nahodne(semeno(b.seme,id,j,b.kolo||0)),st+(tr?3:zam?1:0));if(lepsiKus(b,j,jak))o.push([j,n,jak]);continue}if(maUz(b,j))continue;o.push([j,n])}
  if(b.preziti&&o.length<4){if(druh in RUBLY&&R()<RUBLY[druh])o.push(['rubly',3+floor(R()*(9+3*st))]);if(st&&R()<.05*st){const l=LEPSI.filter(q=>!maUz(b,q[0])),q=l[floor(R()*l.length)];if(!o.some(w=>w[0]===q[0]))o.push([...q])}}
  if(zam||tr){const l=(tr?Object.keys(UPRAVY).map(m=>[m,1]):LEPSI).filter(q=>!maUz(b,q[0])&&!o.some(w=>w[0]===q[0]));o.push([...l[floor(R()*l.length)]])}
  const zbr=o.find(q=>VECI[q[0]].druh==='zbran');b.hledano++;const ven=VENKU.includes(druh);if(!ven)b.smula=zbr?0:b.smula+1;const D=DALSI_ZBRAN(b);if(!ven&&b.smula>=SMULA&&D&&druh!=='kuchyn'&&druh!=='lekarna'&&druh!=='lekarnicka'){o.push([D,1]);b.smula=0}
  // střelná zbraň bez nábojů by nebyla k ničemu
  for(const z of ['pistole','brokovnice'])if(o.some(q=>q[0]===z)&&!o.some(q=>q[0]===ZBRANE[z].naboj))o.push([ZBRANE[z].naboj,z==='pistole'?8:4]);
  return b.prohledane[id]=o}
export function prohledej(b,id,druh,plus=0){ // vezme, co se vejde: {nalez:[[věc,počet]], zbylo:[…]}
  const o=obsahSkryse(b,id,druh,plus),nalez=[],zbylo=[];for(const [j,n,jak] of o){const k=pridej(b,j,n,false,jak);if(k)nalez.push([j,k]);if(k<n&&!(VECI[j].druh==='zbran'))zbylo.push([j,n-k])}b.prohledane[id]=zbylo;return {nalez,zbylo}}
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
  // křikloun: slabý, ale jeho řev svolá další. Umlčet, než dokřičí
  krikloun:{postava:'mrtvacka',mrtvak:true,krik:true,hp:58,dmg:8,rychlost:1.25,chuze:.6,dosah:1.2,pauza:1.4,cas:.9,sluch:1.5,zrak:1.05,polomer:.25,vyska:1.7,nohy:45,korist:[['latka',.5,2],['antibiotika',.25,1],['lih',.3,1],['cokolada',.2,1]]},
  obr:{postava:'clovek',mrtvak:true,velikost:1.13,hp:330,dmg:30,rychlost:1.35,chuze:.5,dosah:1.5,pauza:1.7,cas:1.25,sluch:1.1,zrak:.6,polomer:.32,vyska:2.05,nohy:1e9,prilba:.6,korist:[['antibiotika',.5,1],['naboje',.6,8],['jod',.5,1],['lekarnicka',.25,1],['vesta',.22,1],['maska',.22,1],['filtr',.4,1]]}};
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
