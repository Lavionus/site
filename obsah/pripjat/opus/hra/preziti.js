// Pripjať, 4. kapitola „Přežití“ – pravidla bez DOM a bez 3D: den a noc, potřeby, nákaza, výroba, barikády, spánek a počty nemrtvých.
// Testuje _test/pripjat_preziti_test.js. Stav je v s.pz, zásoby a zbraně v s.boj (boj/pravidla.js).
import {kolik,uber,pridej,semeno,nahodne,HP,uzitek} from '../boj/pravidla.js';
const {min,max,floor,round}=Math;

export const CIL_NOCI=5;                       // po tolika nocích připluje loď
export const RANO=6.5,VECER=19.5,SVITANI=6;    // noc = od večera do rána; den se počítá od svítání
export const DEN_S=540,NOC_S=300;              // kolik sekund hry trvá den a noc
export const START=9;
export const jeNoc=h=>h>=VECER||h<RANO;
export const rychlostCasu=h=>jeNoc(h)?(24-VECER+RANO)/NOC_S:(VECER-RANO)/DEN_S;   // herních hodin za sekundu
export const POTREBY={jidlo:3.4,voda:4.8,sily:4.6,beh:9,spanek:12.5,nakaza:.9};   // úbytek (spánek: přírůstek) za herní hodinu; beh = navíc
export const POPIS_DOBY=h=>jeNoc(h)?'noc':h>=VECER-1.5?'soumrak':'den';

export const novePreziti=()=>({den:1,noci:0,jidlo:85,voda:80,sily:100,nakaza:0,zabito:0,barikady:{},pasti:[],shoz:null,spal:0,vyrobeno:0});
const cis=(v,d,a,b)=>Number.isFinite(v)?max(a,min(b,v)):d;
export function opravPreziti(o){const p=novePreziti();if(!o||typeof o!=='object')return p;for(const k of ['jidlo','voda','sily','nakaza'])p[k]=cis(o[k],p[k],0,100);p.den=cis(o.den,1,1,9999)|0;for(const k of ['noci','zabito','spal','vyrobeno'])p[k]=cis(o[k],0,0,1e6)|0;
  if(o.barikady&&typeof o.barikady==='object')for(const [k,v] of Object.entries(o.barikady))if(v>0)p.barikady[k]=cis(v,0,0,BARIKADA.max);
  if(Array.isArray(o.pasti))p.pasti=o.pasti.filter(q=>q&&['x','y','z'].every(k=>Number.isFinite(q[k]))).slice(0,30).map(q=>({x:q.x,y:q.y,z:q.z,bi:Number.isInteger(q.bi)?q.bi:null,n:q.n|0}));
  if(o.shoz&&Number.isFinite(o.shoz.x)&&Number.isFinite(o.shoz.z))p.shoz={x:o.shoz.x,z:o.shoz.z,den:o.shoz.den|0,vybrano:!!o.shoz.vybrano};return p}

// ---------- plynutí času ---------- vrací události: rano, noc, soumrak, hlad, zizen, unava, nakaza50, nakaza80, smrt:<příčina>
export function tikPreziti(s,dt,{beh=false,klid=s.obt==='klid',spi=false}={}){
  const p=s.pz,b=s.boj,ud=[],h0=s.hodina,dh=spi?dt:dt*rychlostCasu(h0);s.hodina=(h0+dh)%24;const h=s.hodina,pres=x=>h0<x&&h0+dh>=x||h0+dh>=24+x&&h0<24+x;
  if(pres(SVITANI)){p.den++;p.noci++;s.davka=max(0,s.davka-50);ud.push('rano')}if(pres(VECER))ud.push('noc');if(pres(VECER-1.5))ud.push('soumrak');
  const k=(klid?.55:1)*(spi?.55:1),ub=(j,o)=>{const a=p[j];p[j]=max(0,a-o*k*dh);return a>25&&p[j]<=25};
  if(ub('jidlo',POTREBY.jidlo))ud.push('hlad');if(ub('voda',POTREBY.voda))ud.push('zizen');
  if(spi)p.sily=min(100,p.sily+POTREBY.spanek*dh);else if(ub('sily',POTREBY.sily+(beh?POTREBY.beh:0)))ud.push('unava');
  if(p.nakaza>0){const a=p.nakaza;p.nakaza=min(100,a+POTREBY.nakaza*(klid?.5:1)*dh);for(const m of [50,80])if(a<m&&p.nakaza>=m)ud.push('nakaza'+m)}
  // zdraví: hlad, žízeň a nákaza ubírají, najezený se pomalu zotavuje (jen do 70)
  const ub2=(p.jidlo<=0?3.2:0)+(p.voda<=0?4.6:0)+(p.nakaza>=60?(p.nakaza-50)*.09:0);if(ub2){b.hp=max(0,b.hp-ub2*dh*(klid?.5:1));if(b.hp<=0)ud.push('smrt:'+(p.voda<=0?'zizen':p.jidlo<=0?'hlad':'nakaza'))}
  else if(p.jidlo>45&&p.voda>45&&b.hp<70)b.hp=min(70,b.hp+dh*(spi?7:4));if(p.nakaza>=100&&!ud.some(u=>u.startsWith('smrt'))){b.hp=0;ud.push('smrt:nakaza')}
  return ud}
export const smiBezet=s=>s.pz.sily>12;
// kousnutí a škrábnutí: ne každá rána nakazí
export function nakaz(s,R=Math.random){if(R()>(s.obt==='klid'?.2:.42))return 0;const v=round(8+R()*10);s.pz.nakaza=min(100,s.pz.nakaza+v);return v}
// Co teď nejvíc pomůže (klávesa V)
export function nejVec(s){const b=s.boj,p=s.pz,ma=j=>kolik(b,j)>0&&uzitek(b,j,s),ch=HP-b.hp,l=[];
  if(p.nakaza>=20&&ma('antibiotika'))l.push(['antibiotika',p.nakaza*1.3]);if(ch>=55&&ma('lekarnicka'))l.push(['lekarnicka',ch*1.2]);if(ch>=8&&ma('obvaz'))l.push(['obvaz',ch*1.05]);if(ch>=30&&ma('lekarnicka'))l.push(['lekarnicka',ch]);
  if(p.voda<85&&ma('voda'))l.push(['voda',100-p.voda]);for(const j of ['konzerva','suchary'])if(p.jidlo<(j==='konzerva'?75:88)&&ma(j))l.push([j,100-p.jidlo-(j==='suchary'?1:0)]);
  if(!l.length&&s.davka>=25&&ma('jod'))return 'jod';return l.sort((x,y)=>y[1]-x[1])[0]?.[0]||null}

// ---------- výroba ----------
export const RECEPTY={
  obvaz:{z:{latka:2},n:1},molotov:{z:{lih:1,latka:1},n:1},past:{z:{prkna:1,hrebiky:3},n:1},lekarnicka:{z:{obvaz:2,lih:1},n:1}};
export const jdeVyrobit=(b,j)=>Object.entries(RECEPTY[j].z).every(([k,n])=>kolik(b,k)>=n);
export function vyrob(s,j){const b=s.boj,R=RECEPTY[j];if(!R||!jdeVyrobit(b,j))return false;for(const [k,n] of Object.entries(R.z))uber(b,k,n);if(!pridej(b,j,R.n)){for(const [k,n] of Object.entries(R.z))pridej(b,k,n);return false}s.pz.vyrobeno++;return true}

// ---------- barikády ---------- klíč: v|dům.vchod nebo d|dům.patro.dveře
export const BARIKADA={cena:{prkna:2,hrebiky:2},kus:100,max:300,cas:2.2};
export const klicV=(bi,id)=>`v|${bi}.${id}`,klicD=(bi,n,id)=>`d|${bi}.${n}.${id}`;
export const pevnost=(s,k)=>s.pz.barikady[k]||0;
export const maNaBarikadu=b=>Object.entries(BARIKADA.cena).every(([k,n])=>kolik(b,k)>=n);
export function zatluc(s,k){if(!maNaBarikadu(s.boj)||pevnost(s,k)>BARIKADA.max-25)return false;for(const [j,n] of Object.entries(BARIKADA.cena))uber(s.boj,j,n);s.pz.barikady[k]=min(BARIKADA.max,pevnost(s,k)+BARIKADA.kus);return true}
export function rozeber(s,k){const v=pevnost(s,k);if(!v)return 0;delete s.pz.barikady[k];const n=max(1,round(v/BARIKADA.kus));return pridej(s.boj,'prkna',n)}
// rána do barikády; true = povolila
export function buch(s,k,dmg){const v=pevnost(s,k);if(!v)return true;if(v-dmg>0){s.pz.barikady[k]=v-dmg;return false}delete s.pz.barikady[k];return true}

// ---------- spánek ---------- po půlhodinách; vchody = klíče vchodů, kudy se k hráči dá dojít
export function spanek(s,{vchody=[],R=Math.random,doHodin=10}={}){
  const od=s.hodina,noc=jeNoc(od),ud=[];let h=0;for(;h<doHodin;h+=.5){const u=tikPreziti(s,.5,{spi:true});ud.push(...u.filter(x=>x!=='soumrak'));if(u.some(x=>x.startsWith('smrt')))return {h:h+.5,proc:'smrt',ud};
    if(jeNoc(s.hodina)&&vchody.length&&R()<(s.obt==='klid'?.05:min(.30,.13+.02*s.pz.den))){const k=vchody[floor(R()*vchody.length)];if(buch(s,k,16+4*s.pz.den))return {h:h+.5,proc:'vpad',vchod:k,ud}}
    if(s.pz.voda<=3||s.pz.jidlo<=3)return {h:h+.5,proc:'hlad',ud};if(!jeNoc(s.hodina)&&(noc||s.pz.sily>=100)){h+=.5;break}}
  s.pz.spal++;return {h,proc:'vyspal',ud}}

// ---------- nemrtví ----------
export const kolikVenku=s=>{const n=jeNoc(s.hodina),d=s.pz.den;return s.obt==='klid'?n?3:1:n?min(9,4+d):min(5,2+floor(d/2))};
export function druh(s,R=Math.random,noc=jeNoc(s.hodina)){const d=s.pz.den,l=s.obt==='klid',b=l?.04:noc?min(.40,.12+.05*d):min(.16,.04+.02*d),o=d<2||l&&d<4?0:noc?min(.14,.03+.02*d):min(.07,.01*d),r=R();return r<o?'obr':r<o+b?'bezec':'chodec'}
export const tempo=s=>jeNoc(s.hodina)?1.3:1;
export function osazeniM(s,bi,n,{ucel='byty',plocha=200}={}){ // kdo je v patře; podle semínka, další dny přibývají
  const R=nahodne(semeno(s.boj.seme,'mrtvi',bi,n));for(let i=0;i<4;i++)R();const l=s.obt==='klid',p=((ucel==='byty'?.40:.62)+.03*min(6,s.pz.den))*(l?.5:1),o=[],a=R(),b=R(),c=R(),t=()=>{const r=R();return r<.05&&s.pz.den>1?'obr':r<.17&&!l?'bezec':'chodec'},T1=t(),T2=t(),T3=t();if(a<p){o.push(T1);if(!l){if(b<.38)o.push(T2);if(plocha>330&&c<.5)o.push(T3)}}return o}
// jak brzy se u domu, kde hráč je, objeví další [s]
export const zaKolikPrijdou=(s,R=Math.random)=>(jeNoc(s.hodina)?max(14,34-3*s.pz.den):110)*(s.obt==='klid'?2.2:1)*(.7+.6*R());
export const BUCHANI={chodec:.75,bezec:1,obr:2.2},DVERE_HP=14;                       // jedna rána do dveří nebo prken

// ---------- shoz zásob ---------- každé ráno od druhého dne
export function obsahShozu(s){const b=s.boj,d=s.pz.den,o=[['prkna',4],['hrebiky',8],['konzerva',2],['voda',2],['antibiotika',1]];if(!b.zbrane.includes('pistole'))o.push(['pistole',1],['naboje',10]);else o.push(b.zbrane.includes('brokovnice')&&d%2?['patrony',7]:['naboje',14]);if(d>=3&&!b.zbrane.includes('brokovnice'))o.push(['brokovnice',1],['patrony',6]);o.push(d%2?['lekarnicka',1]:['molotov',2]);return o}
// ---------- úkoly ---------- jen ty, které plyne z pravidel; zbytek hlásí scéna
export function splnene(s){const f=s.fakta,p=s.pz,n=[],dej=(k,v)=>{if(v&&!f[k]){f[k]=true;n.push(k)}};dej('material',maNaBarikadu(s.boj)||Object.keys(p.barikady).length>0||p.noci>0);dej('utociste',Object.keys(p.barikady).some(k=>k[0]==='v')||p.noci>0);dej('noc1',p.noci>=1);dej('shoz',!!p.shoz?.vybrano||p.noci>=3);dej('vydrz',p.noci>=CIL_NOCI);return n}
export const lepsi=(a,b)=>!b||a.noci>b.noci||a.noci===b.noci&&a.zabito>b.zabito;
