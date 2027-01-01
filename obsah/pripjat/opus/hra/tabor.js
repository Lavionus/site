// Pripjať, 4. kapitola „Přežití“ – pravidla útočiště a dní: vybavení, truhla, vaření, počasí, noci hordy, zkušenosti, vysílačka a Věra. Bez DOM a bez 3D.
// Stav je v s.pz (vec, truhla, domov, body, slysel, vera), zkušenosti v s.boj.um. Testuje _test/pripjat_tabor_test.js.
import {VECI,kolik,uber,pridej,lepsiKus,semeno,nahodne,HP,UMY} from '../boj/pravidla.js';
import {VYSILANI,VERA_RECI} from './pribeh.js';
import {pridejXp,XP,jakostVyrobku} from './uroven.js';
import {novyZahon,opravZahon,noveOko,opravOko,tikZahrady} from './zahrada.js';
import {novaElektro,opravElektro,tikElektriny,ELEKTRICKE} from './elektrina.js';
import {noveKolo,opravKolo} from './kolo.js';
const {min,max,floor,round}=Math;

// ---------- vybavení, které jde postavit ---------- kde: d = jen v domě, v = jen venku, null = kdekoli
export const STAVBY={truhla:{kde:null,max:1},varic:{kde:null,max:2},lampa:{kde:null,max:4},ohniste:{kde:'v',max:2},ponk:{kde:null,max:2},vyhen:{kde:null,max:3},sud:{kde:'v',max:3},alarm:{kde:null,max:12},
  zahon:{kde:'v',max:8},oko:{kde:'v',max:6},kolo:{kde:'v',max:1},generator:{kde:'v',max:1},reflektor:{kde:null,max:6},samostril:{kde:'v',max:3}};
export const PRACE=['ponk','vyhen'],S_FRONTOU=[...PRACE,'ohniste'],FRONTA=6;                      // pracoviště s frontou výroby
export const SUD_MAX=8,PALIVO=4,LAMPA_H=11;                    // láhví ve sudu, dávek vaření z jednoho lihu, hodin svícení z jednoho lihu
export const novyTabor=()=>({vec:[],truhla:{},domov:null,body:0,slysel:[],vera:{stav:0,pomoc:0}});
const cis=(v,d,a,b)=>Number.isFinite(v)?max(a,min(b,v)):d;
export function opravTabor(p,o){const n=novyTabor();
  if(Array.isArray(o.vec))n.vec=o.vec.filter(q=>q&&q.typ in STAVBY&&['x','y','z'].every(k=>Number.isFinite(q[k]))).slice(0,60).map(q=>({typ:q.typ,x:q.x,y:q.y,z:q.z,u:cis(q.u,0,-99,99),bi:Number.isInteger(q.bi)?q.bi:null,n:q.n|0,...(q.typ==='sud'?{voda:cis(q.voda,0,0,SUD_MAX)}:q.typ==='varic'||q.typ==='ohniste'?{palivo:cis(q.palivo,0,0,PALIVO*2)|0,...(q.typ==='ohniste'?opravFrontu(q):{})}:q.typ==='zahon'?opravZahon(q):q.typ==='oko'?opravOko(q):q.typ==='kolo'?opravKolo(q):ELEKTRICKE.includes(q.typ)?opravElektro(q):PRACE.includes(q.typ)?opravFrontu(q):q.typ==='lampa'?{palivo:cis(q.palivo,0,0,LAMPA_H*2),sviti:!!q.sviti}:{})}));
  if(o.truhla&&typeof o.truhla==='object')for(const [k,v] of Object.entries(o.truhla))if(VECI[k]&&VECI[k].druh!=='zbran'&&v>0)n.truhla[k]=cis(v,0,0,TRUHLA_M)|0;
  const d=o.domov;if(d&&Number.isInteger(d.bi)&&Number.isFinite(d.x)&&Number.isFinite(d.z))n.domov={bi:d.bi,n:d.n|0,x:d.x,z:d.z};
  n.body=cis(o.body,0,0,99)|0;if(Array.isArray(o.slysel))n.slysel=o.slysel.filter(k=>VYSILANI.some(v=>v.id===k));if(o.vera&&typeof o.vera==='object')n.vera={stav:cis(o.vera.stav,0,0,3)|0,pomoc:cis(o.vera.pomoc,0,0,9999)|0};return Object.assign(p,n)}
// fronta pracoviště: {fronta:[{j,zb}], hotovo:{věc:kusů}}; zb = zbývající herní hodiny
function opravFrontu(q){const o={fronta:[],hotovo:{}};if(Array.isArray(q.fronta))o.fronta=q.fronta.filter(w=>w&&VECI[w.j]&&Number.isFinite(w.zb)).slice(0,FRONTA).map(w=>({j:w.j,n:cis(w.n,1,1,99)|0,zb:cis(w.zb,1,0,24)}));for(const [k,v] of Object.entries(q.hotovo||{}))if(VECI[k]&&v>0)o.hotovo[k]=cis(v,0,0,999)|0;return o}
export function zadej(s,q,j,R){const oh=q.typ==='ohniste';if(!S_FRONTOU.includes(q.typ)||oh&&q.palivo<1||q.fronta.length>=FRONTA||!R||R.u!==q.typ||!Object.entries(R.z).every(([k,n])=>kolik(s.boj,k)>=n))return false;for(const [k,n] of Object.entries(R.z))uber(s.boj,k,n);q.fronta.push({j,n:R.n,zb:R.cas*(!oh&&ma(s,'kutil')?.5:1)});if(oh)q.palivo--;if(R.lahev)pridej(s.boj,'lahev',R.lahev,true);return true}
export function vyzvedni(s,q){const nalez=[],zbylo=[];for(const [j,n] of Object.entries(q.hotovo)){if(VECI[j].druh==='zbran'){if(!lepsiKus(s.boj,j,jakostVyrobku(s))){zbylo.push([j,n]);continue}pridej(s.boj,j,1,true,jakostVyrobku(s));nalez.push([j,1]);delete q.hotovo[j];continue}const k=pridej(s.boj,j,n);if(k)nalez.push([j,k]);if(k<n){q.hotovo[j]-=k;zbylo.push([j,n-k])}else delete q.hotovo[j]}return {nalez,zbylo}}
export const pocetStaveb=(s,typ)=>s.pz.vec.filter(q=>q.typ===typ).length;
export function postav(s,typ,kde){if(!STAVBY[typ]||!kolik(s.boj,typ)||pocetStaveb(s,typ)>=STAVBY[typ].max)return null;uber(s.boj,typ);const q={typ,...kde,...(typ==='sud'?{voda:0}:typ==='varic'?{palivo:0}:typ==='ohniste'?{palivo:0,fronta:[],hotovo:{}}:typ==='zahon'?novyZahon():typ==='oko'?noveOko(kde.les):typ==='kolo'?noveKolo():ELEKTRICKE.includes(typ)?novaElektro(typ):PRACE.includes(typ)?{fronta:[],hotovo:{}}:typ==='lampa'?{palivo:LAMPA_H,sviti:true}:{})};s.pz.vec.push(q);return q}
// sbalit jde jen prázdná truhla; vrátí, jestli se povedlo
export function sbal(s,q){const i=s.pz.vec.indexOf(q);if(i<0||q.typ==='truhla'&&Object.keys(s.pz.truhla).length||q.fronta?.length||q.hotovo&&Object.keys(q.hotovo).length||q.zas&&Object.keys(q.zas).length||q.naboje>0||!pridej(s.boj,q.typ))return false;s.pz.vec.splice(i,1);return true}

// ---------- truhla ---------- jídlo a léky 40 kusů, materiálu od každého druhu 99
export const TRUHLA=40,TRUHLA_M=600;
export const vTruhle=s=>Object.entries(s.pz.truhla).reduce((a,[k,n])=>a+(VECI[k].druh==='leceni'?n:0),0);
export const mezTruhly=j=>max(99,min(TRUHLA_M,(VECI[j]?.max||0)*3));
export function uloz(s,j,n=1){const T=s.pz.truhla,V=VECI[j];if(!V||V.druh==='zbran')return 0;const k=min(n,kolik(s.boj,j),V.druh==='leceni'?TRUHLA-vTruhle(s):mezTruhly(j)-(T[j]||0));if(k<=0)return 0;uber(s.boj,j,k);T[j]=(T[j]||0)+k;return k}
export function vyndej(s,j,n=1){const T=s.pz.truhla,m=min(n,T[j]||0),k=m>0?pridej(s.boj,j,m):0;if(!k)return 0;T[j]-=k;if(!T[j])delete T[j];return k}
export const jeMaterial=j=>['material','surovina','munice','vybava','uprava','stavba','stavivo','penize'].includes(VECI[j]?.druh);

// ---------- voda, vaření a svícení ----------
// ohniště hoří na dřevo: poleno na jedno vaření
export function prilej(s,q){if(q.typ==='ohniste'){if(q.palivo>PALIVO||kolik(s.boj,'drevo')<2)return false;uber(s.boj,'drevo',2);q.palivo+=2;return true}if(!kolik(s.boj,'lih'))return false;const [o,m]=q.typ==='lampa'?[LAMPA_H,LAMPA_H*2]:[PALIVO,PALIVO*2];if(q.palivo>m-o)return false;uber(s.boj,'lih');q.palivo+=o;return true}
export function prevar(s,q){const n=min(q.palivo,kolik(s.boj,'kalna'));if(n<=0)return 0;uber(s.boj,'kalna',n);q.palivo-=n;pridej(s.boj,'voda',n,true);return n}
export function uvarCaj(s,q){const p=s.pz;if(q.palivo<1||!kolik(s.boj,'caj')||!kolik(s.boj,'voda')||p.voda>=97&&p.sily>=97)return false;q.palivo--;uber(s.boj,'caj');uber(s.boj,'voda');pridej(s.boj,'lahev',1,true);p.voda=min(100,p.voda+45);p.sily=min(100,p.sily+28);return true}
export function ohrej(s,q){const p=s.pz;if(q.palivo<1||!kolik(s.boj,'konzerva')||p.jidlo>=97)return false;q.palivo--;uber(s.boj,'konzerva');pridej(s.boj,'plechovka',1,true);p.jidlo=min(100,p.jidlo+55);p.sily=min(100,p.sily+14);s.boj.hp=min(HP,s.boj.hp+8);return true}
export function naberZeSudu(s,q){const n=min(floor(q.voda),kolik(s.boj,'lahev')),k=n>0?pridej(s.boj,'voda',n):0;if(k){q.voda-=k;uber(s.boj,'lahev',k)}return k}
export const napijSe=(s,q)=>{if(q.voda<1||s.pz.voda>=97)return false;q.voda--;s.pz.voda=min(100,s.pz.voda+42);return true};
export function naberZReky(s){const n=kolik(s.boj,'lahev');if(!n)return 0;const k=pridej(s.boj,'kalna',n);uber(s.boj,'lahev',k);return k}

// ---------- počasí ---------- mrak a mlha 0–1 řídí obraz, zrak a sluch násobí smysly nemrtvých
export const POCASI={
  jasno:{nazev:'Jasno',ikona:'☀️',mrak:0,mlha:0,dest:0,zrak:1,sluch:1},zatazeno:{nazev:'Zataženo',ikona:'☁️',mrak:.85,mlha:.06,dest:0,zrak:.95,sluch:1},
  mlha:{nazev:'Mlha',ikona:'🌫️',mrak:.75,mlha:1,dest:0,zrak:.5,sluch:1.1},dest:{nazev:'Déšť',ikona:'🌧️',mrak:1,mlha:.22,dest:.65,zrak:.8,sluch:.6},bourka:{nazev:'Bouřka',ikona:'⛈️',mrak:1,mlha:.28,dest:1,zrak:.7,sluch:.45}};
// první týden je daný příběhem, další losuje semínko; od–do v hodinách, po půlnoci se počítá dál přes 24
const DNY={1:['jasno',0,0],2:['dest',10,17.5],3:['mlha',5,13],4:['mlha',21,30],5:['bourka',16,29.5],6:['zatazeno',7,20],7:['jasno',0,0]};
export function denPocasi(s,den=s.pz.den){if(DNY[den])return DNY[den];const R=nahodne(semeno(s.boj.seme,'pocasi',den));R();R();const r=R(),od=6+R()*12,d=5+R()*9;return r<.28?['jasno',0,0]:r<.42?['zatazeno',6,30]:r<.62?['mlha',od,od+d]:r<.84?['dest',od,od+d]:['bourka',od,od+d]}
const RAMPA=.8;
export function pocasi(s){ // {druh, sila}; přechod trvá necelou hodinu
  const h=s.hodina<6?s.hodina+24:s.hodina,[druh,od,do_]=denPocasi(s),sila=max(0,min(1,(h-od)/RAMPA,(do_-h)/RAMPA));return sila>0?{druh,sila}:{druh:'jasno',sila:1}}
export function vliv(s){const {druh,sila}=pocasi(s),P=POCASI[druh],o={};for(const k of ['mrak','mlha','dest'])o[k]=P[k]*sila;for(const k of ['zrak','sluch'])o[k]=1+(P[k]-1)*sila;return o}

// ---------- noc hordy ----------
// každá sedmá noc je krvavá: rudé nebe a vlny až do čtyř ráno. Mezi tím chodí menší davy
export const jeKrvava=den=>den>0&&den%7===0;
export const jeHorda=den=>jeKrvava(den)||den%7===3||den%7===5;
export const KRVAVA_OD=22,KRVAVA_DO=4;
// 0–1: jak moc je noc krvavá, hodinu předem začíná rudnout
export function krvavost(s){if(!jeKrvava(s.pz.den))return 0;const h=s.hodina<6?s.hodina+24:s.hodina;return max(0,min(1,h-KRVAVA_OD+1,KRVAVA_DO+24-h+.5))}
export const jeVlna=s=>jeKrvava(s.pz.den)&&(s.hodina>=KRVAVA_OD||s.hodina<KRVAVA_DO);

// ---------- zkušenosti ---------- bod za každou úroveň (hra/uroven.js); od = od které úrovně se dá vybrat
export const ZKUSENOSTI={
  nosic:{nazev:'Nosič',ikona:'🎒',popis:'Uneseš o 5 kg víc.'},tichy:{nazev:'Tichý krok',ikona:'🐾',popis:'Tvoje kroky jsou slyšet na poloviční vzdálenost.'},
  tesar:{nazev:'Tesař',ikona:'🔨',popis:'Zatlučené vchody vydrží o polovinu déle.'},skromny:{nazev:'Skromný',ikona:'🥄',popis:'Hlad a žízeň přicházejí o čtvrtinu pomaleji.'},
  zdravotnik:{nazev:'Zdravotník',ikona:'🩺',popis:'Obvazy a lékárničky vyléčí o polovinu víc.'},odolny:{nazev:'Odolný',ikona:'🛡️',popis:'Rány tě nakazí jen v polovině případů.'},
  vytrvalec:{nazev:'Vytrvalec',ikona:'🏃',popis:'Běh unavuje o polovinu méně.'},strelec:{nazev:'Střelec',ikona:'🎯',popis:'Rychleji dobíjíš a máš přesnější ruku.'},
  reznik:{nazev:'Řezník',ikona:'🪓',popis:'Zbraně nablízko zraňují o třetinu víc.'},hledac:{nazev:'Hledač',ikona:'🔦',popis:'Skrýše prohledáš dvakrát rychleji.'},
  horal:{nazev:'Dřevorubec a horník',ikona:'⛏️',popis:'Z těžby máš o čtvrtinu víc a jde ti rychleji.'},stavitel:{nazev:'Stavitel',ikona:'🧱',od:3,popis:'Jedna oprava kladivem spraví dvakrát tolik.'},
  kutil:{nazev:'Kutil',ikona:'⚙️',od:3,popis:'Ponk a výheň pracují dvakrát rychleji.'},pastar:{nazev:'Pastičkář',ikona:'🪤',od:4,popis:'Hroty zraňují o polovinu víc a vydrží déle.'},
  smlouvac:{nazev:'Smlouvač',ikona:'🤝',od:2,popis:'Obchodník ti prodává levněji a kupuje dráž.'},ucenlivy:{nazev:'Učenlivý',ikona:'🎓',od:2,popis:'Všechny zkušenosti jsou o pětinu vyšší.'},lehkonohy:{nazev:'Lehkonohý',ikona:'👟',od:4,popis:'Chodíš i běháš o desetinu rychleji.'},
  kuchar:{nazev:'Kuchař',ikona:'🍲',popis:'Jídlo z ohniště zasytí o čtvrtinu víc.'},lovec:{nazev:'Lovec',ikona:'🦌',od:2,popis:'Z úlovku máš o polovinu víc masa a kůže a oka chytají častěji.'},
  zahradnik:{nazev:'Zahradník',ikona:'🌱',od:2,popis:'Na záhonech roste o třetinu rychleji a sklidíš o polovinu víc.'},elektrikar:{nazev:'Elektrikář',ikona:'💡',od:5,popis:'Centrála vydrží na litr o polovinu déle a samostříl střílí rychleji.'},
  zbrojir:{nazev:'Zbrojíř',ikona:'🛠️',od:4,popis:'Vyrobené zbraně a nářadí jsou o stupeň lepší a opravy na ponku stojí polovinu.'},
  zamecnik:{nazev:'Zámečník',ikona:'🗝️',od:2,popis:'Zámky odemykáš dvakrát rychleji a šperhák se zlomí jen zřídka.'}};
export const ma=(s,j)=>s.boj.um.includes(j);
// co si hráč může vybrat a co se odemkne později; když umí všechno, zbývá zdatnost (kilo nosnosti za bod)
export const nabidka=s=>UMY.filter(j=>!ma(s,j)&&(ZKUSENOSTI[j].od||1)<=s.pz.uroven);
export const zamcene=s=>UMY.filter(j=>!ma(s,j)&&(ZKUSENOSTI[j].od||1)>s.pz.uroven);
export const ZDATNOST={nazev:'Zdatnost',ikona:'💪',popis:'Uneseš o další kilo víc.'};
export function nauc(s,j){if(s.pz.body<1)return false;if(j==='zdatnost'){if(nabidka(s).length)return false;s.pz.body--;s.pz.zdatnost++;s.boj.zdatnost=s.pz.zdatnost;return true}if(ma(s,j)||!nabidka(s).includes(j))return false;s.pz.body--;s.boj.um.push(j);return true}

// ---------- vysílačka ---------- co zrovna přišlo a hráč to ještě neslyšel; jedna zpráva naráz
export const casHry=s=>s.pz.den*24+(s.hodina<6?s.hodina+24:s.hodina);
// co už neplatí (hráč to prospal), se přeskočí
export function novaZprava(s){const t=casHry(s),v=VYSILANI.find(v=>{const kdy=v.den*24+v.h;return !s.pz.slysel.includes(v.id)&&kdy<=t&&t<=kdy+v.plati&&(!v.kdyz||v.kdyz(s))});if(!v)return null;s.pz.slysel.push(v.id);if(v.vera!=null&&s.pz.vera.stav<v.vera)s.pz.vera.stav=v.vera;return v}
export const slyseno=s=>s.pz.slysel.map(id=>VYSILANI.find(v=>v.id===id)).filter(Boolean);

// ---------- Věra ---------- stav 0 = nevíš o ní, 1 = čeká na poště, 2 = je s tebou, 3 = už se neozvala
export const VERA_CENA={antibiotika:1,obvaz:1};
export const veraCeka=s=>s.pz.vera.stav<2;
export const veraDoma=(s,bi)=>s.pz.vera.stav===2&&!!s.pz.domov&&(bi==null||s.pz.domov.bi===bi);
export function zachran(s){if(!veraCeka(s)||!Object.entries(VERA_CENA).every(([j,n])=>kolik(s.boj,j)>=n))return false;for(const [j,n] of Object.entries(VERA_CENA))uber(s.boj,j,n);s.pz.vera={stav:2,pomoc:0};s.pz.body++;return true}
export function osetri(s){const v=s.pz.vera,p=s.pz,b=s.boj;if(v.stav!==2||v.pomoc>=p.den||b.hp>=HP&&p.nakaza<=0)return false;v.pomoc=p.den;b.hp=min(HP,b.hp+65);p.nakaza=max(0,p.nakaza-50);return true}

export function recVery(s){const p=s.pz;return s.boj.hp<60?VERA_RECI.zraneni:p.nakaza>=20?VERA_RECI.nakaza:jeHorda(p.den)&&s.hodina>=12?VERA_RECI.horda:s.hodina>=19.5||s.hodina<6?VERA_RECI.noc:VERA_RECI.den[p.den%VERA_RECI.den.length]}

// ---------- plynutí času ---------- volá tikPreziti; dh = uplynulé herní hodiny
export function tikTabor(s,dh,ud){const d=vliv(s).dest;tikZahrady(s,dh,d,ud);tikElektriny(s,dh,ud);for(const q of s.pz.vec){if(q.typ==='sud'&&d>0)q.voda=min(SUD_MAX,q.voda+dh*d*1.6);if(q.typ==='lampa'&&q.sviti){q.palivo-=dh;if(q.palivo<=0){q.palivo=0;q.sviti=false;ud.push('lampa')}}}
  // pracoviště: co se dělá, dodělá se i bez hráče
  for(const q of s.pz.vec)if(q.fronta?.length){let t=dh;while(t>0&&q.fronta.length){const w=q.fronta[0],k=min(t,w.zb);w.zb-=k;t-=k;if(w.zb<=1e-9){q.hotovo[w.j]=(q.hotovo[w.j]||0)+w.n;q.fronta.shift();ud.push('hotovo:'+w.j)}}s.pz.teplo=min(100,(s.pz.teplo||0)+dh*(q.typ==='vyhen'?5:2.5))}
  const p=s.pz;p.teplo=max(0,(p.teplo||0)-dh*3.2);if(p.vera.stav===1&&(p.den>5||p.den===5&&s.hodina>=20)){p.vera.stav=3}}
// ---------- stopa ---------- hluk, oheň a práce na jednom místě přilákají křiklouna
export const STOPA=100;
export function stopa(s,n){const p=s.pz;p.teplo=min(140,(p.teplo||0)+n);if(p.teplo<STOPA)return false;p.teplo=30;return true}
// ráno po přežité noci: zkušenosti; Věra spraví prkna v domě, kde máte útočiště
export function ranoTabor(s,barMax){const p=s.pz;pridejXp(s,jeKrvava(p.den-1)?XP.krvava:jeHorda(p.den-1)?XP.noc*1.7:XP.noc);if(veraDoma(s))for(const k of Object.keys(p.barikady))if(k.startsWith(`v|${p.domov.bi}.`))p.barikady[k]=min(barMax,round(p.barikady[k]+75))}
