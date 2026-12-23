// Pripjať (Opus 5.6) – pojmenovaná místa ve městě: společná pro mapu, nabídku míst, popisek vlevo dole i hru. Polohy jsou z OpenStreetMap.
// na = bod na mapě (a kam se dívat), stoj = kde se člověk objeví [x, z] nebo [x, z, natočení, sklon]
export const MISTA_MESTA={
  skola:    {nazev:'Škola',ikona:'🏫',na:[11,0],stoj:[13.5,-27]},
  lazurnyj: {nazev:'Bazén Lazurnyj',ikona:'🏊',na:[-50,-27],stoj:[-22,-14,1.15,.12]},
  kolo:     {nazev:'Ruské kolo',ikona:'🎡',na:[413,83],stoj:[432,132,.32,.16]},
  autodrom: {nazev:'Autodrom',ikona:'🚗',na:[330,127],stoj:[347,143]},
  energetik:{nazev:'Palác kultury Energetik',ikona:'🎭',na:[346,261],stoj:[356,330,.18,.16]},
  polissja: {nazev:'Hotel Polissja',ikona:'🏨',na:[476,307],stoj:[418,322,-1.35,.2]},
  obchod:   {nazev:'Obchodní dům a restaurace',ikona:'🛒',na:[262,338],stoj:[318,372]},
  posta:    {nazev:'Pošta',ikona:'✉️',na:[207,270],stoj:[238,296]},
  erb2:     {nazev:'Dům se znakem u parku',ikona:'🏢',na:[112,185],stoj:[184,227,1.05,.34]},
  erb1:     {nazev:'Dům se znakem u hlavní třídy',ikona:'🏢',na:[110,401],stoj:[168,424]},
  atom:     {nazev:'Dům s nápisem o atomu',ikona:'🏢',na:[127,309],stoj:[196,318]},
  prometeus:{nazev:'Kino Prométheus',ikona:'🎬',na:[707,353],stoj:[755,384]},
  kavarna:  {nazev:'Kavárna Pripjať',ikona:'☕',na:[918,485],stoj:[923,471]},
  pristav:  {nazev:'Přístav',ikona:'⚓',na:[935,475],stoj:[905,420,3.6,.04]},
  stadion:  {nazev:'Stadion Avangard',ikona:'🏟️',na:[500,-125],stoj:[488,-128,-.564,.05]},
  nemocnice:{nazev:'Nemocnice č. 126',ikona:'🏥',na:[882,638],stoj:[858,612]},
  skolka:   {nazev:'Školka Zlatý klíček',ikona:'🧸',na:[20,340],stoj:[52,300]},
  fudzijama:{nazev:'Dům Fudžijama',ikona:'🏢',na:[-555,-504],stoj:[-520,-466]},
  jubilejni:{nazev:'Dům služeb Jubilejnyj',ikona:'💈',na:[137,-51],stoj:[176,-20]},
  drapak:   {nazev:'Drapák',ikona:'☢️',na:[-522.8,405],stoj:[-512,396]},
  jupiter:  {nazev:'Závod Jupiter',ikona:'🏭',na:[-560,60],stoj:[-500,30]},
  s_erb1:   {nazev:'Střecha domu se znakem',ikona:'🌆',strecha:'erb1',na:[110,401]},
  s_polissja:{nazev:'Střecha hotelu Polissja',ikona:'🌆',strecha:'polissja',na:[476,307]},
  s_fudzijama:{nazev:'Střecha domu Fudžijama',ikona:'🌆',strecha:'fudzijama',na:[-555,-504]},
};
export const ULICE={'Спортивна вулиця':'Sportovní ulice','Центральний проспект':'Hlavní třída','Набережна вулиця':'Nábřežní ulice','вулиця Лесі Українки':'Ulice Lesji Ukrajinky','проспект Будівельників':'Třída Stavbařů','вулиця Будівельників':'Ulice Stavbařů','вулиця Ентузіастів':'Ulice Nadšenců','Заводська вулиця':'Tovární ulice','Київська вулиця':'Kyjevská ulice',
  'вулиця Соборності України':'Ulice Sjednocené Ukrajiny','вулиця Захисників України':'Ulice Obránců Ukrajiny','Гідропроектовська вулиця':'Hydroprojektová ulice','Янівська вулиця':'Janivská ulice','Семіходська вулиця':'Semychodská ulice','алея імені Ленінського Комсомолу':'Alej Komsomolu','Вогнева вулиця':'Ohnivá ulice'};

const doUsecky=(x,z,a,b,e,f)=>{const ex=e-a,ez=f-b,t=Math.max(0,Math.min(1,((x-a)*ex+(z-b)*ez)/(ex*ex+ez*ez||1)));return Math.hypot(a+ex*t-x,b+ez*t-z)};
export const nejblizsi=(x,z,do_=45)=>{let q=null,m=do_;for(const [k,o] of Object.entries(MISTA_MESTA)){if(o.strecha)continue;const d=Math.min(Math.hypot(o.na[0]-x,o.na[1]-z),Math.hypot(o.stoj[0]-x,o.stoj[1]-z)*2.4);if(d<m){m=d;q=k}}return q};
export function nazevMista(data,x,z){ // nejbližší místo, jinak ulice, jinak město
  const k=nejblizsi(x,z);if(k)return MISTA_MESTA[k].nazev;let j='Pripjať',m=30;
  for(const [,n,b] of data.ulice){if(!ULICE[n])continue;for(let i=0;i<b.length-2;i+=2){const d=doUsecky(x,z,b[i]/10,b[i+1]/10,b[i+2]/10,b[i+3]/10);if(d<m){m=d;j=ULICE[n]}}}return j}
export const stanoviste=k=>{const o=MISTA_MESTA[k],[x,z,u,s]=o.stoj;return {x,z,u:u??Math.atan2(x-o.na[0],z-o.na[1]),s:s??.08}};
