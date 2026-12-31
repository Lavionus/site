// Pripjať (Opus 5.6) – druhy věcí v ulicích: překážka, dohled a skrýš. Bez three.js, sdílí ji stránka, tools/pripjat/ulice_data.mjs i testy.
// o = překážka [x0,x1,z0,z1] v souřadnicích modelu, r = kruhová překážka, d = z jaké dálky se kreslí [m], s = druh skrýše (Přežití), dnes = v roce 1986 tu ještě není, lak = paleta slotu 1
const AUTO={d:210,s:'vrak',lak:'auto'},MALY={d:75},HRA={d:110};
export const DRUHY={
  auto0:{...AUTO,o:[-2.05,2.05,-.78,.78]},auto1:{...AUTO,o:[-2.08,2.08,-.76,.76]},auto2:{...AUTO,o:[-2.38,2.38,-.88,.88]},auto3:{...AUTO,o:[-2.05,2.05,-.78,.78],dnes:1},auto4:{d:210,s:'vrak',o:[-2.08,2.08,-.76,.76],dnes:1},auto5:{...AUTO,o:[-2.38,2.38,-.88,.88],dnes:1},auto6:{...AUTO,o:[-2.05,2.05,-.78,.78],dnes:1},
  autobus0:{d:330,s:'autobus',lak:'bus',o:[-4.72,4.72,-1.26,1.30]},autobus1:{d:330,s:'autobus',o:[-4.72,4.72,-1.26,1.26],dnes:1},nakladak0:{d:280,s:'nakladak',lak:'nakladni',o:[-3.32,3.18,-1.2,1.2]},nakladak1:{d:280,s:'nakladak',lak:'nakladni',o:[-3.32,3.18,-1.2,1.2],dnes:1},
  dodavka0:{d:240,s:'sanitka',o:[-2.2,2.25,-.95,.95]},dodavka1:{d:240,s:'nakladak',lak:'nakladni',o:[-2.3,2.25,-.95,.95],dnes:1},kvas0:{d:130,o:[-1.2,1.7,-.65,.65]},
  kiosek0:{d:190,s:'kiosek',o:[-1.45,1.45,-1.05,1.05]},kiosek1:{d:190,s:'kiosek',o:[-1.45,1.45,-1.05,1.05]},zastavka0:{d:220,steny:[[-2.2,-.78,2.2,-.78],[-2.12,-.78,-2.12,.45],[2.12,-.78,2.12,.45],[-1.6,-.42,1.6,-.42]]},
  znacka0:{...HRA,r:.06},znacka1:{...HRA,r:.06},znacka2:{...HRA,r:.06},znacka3:{...MALY,r:.05,dnes:1},znacka4:{...HRA,r:.06},
  hriste0:{d:170,r:1.05},hriste1:{...HRA,o:[-1.5,2,-.27,.27]},hriste2:{...HRA,r:1.25},hriste3:{...HRA,steny:[[-1.6,-.7,-1.6,.7],[1.6,-.7,1.6,.7]]},hriste4:{...HRA,o:[-1.42,1.42,-1.42,1.42]},hriste5:{...HRA,o:[-1.4,1.4,-.08,.08]},hriste6:{d:190,o:[-1.6,3.4,-.6,.6]},hriste7:{...HRA,steny:[[-1.6,-.35,-1.6,.35],[1.6,-.35,1.6,.35]]},
  dvur0:{...HRA,steny:[[-1.25,0,1.25,0]]},dvur1:{...HRA,steny:[[-2.4,-.1,-2.4,.1],[2.4,-.1,2.4,.1]]},dvur2:{...MALY,o:[-.85,.85,-.18,.15]},dvur3:{...MALY,r:.26},dvur4:{d:120,s:'kontejner',o:[-.76,.76,-.58,.58]},dvur5:{d:120,s:'kontejner',o:[-.78,.78,.02,1.1],dnes:1},dvur6:{d:120,r:.72},
  tabule0:{d:190,steny:[[-1.95,0,1.95,0]]},tabule1:{d:240,steny:[[-2.3,-.1,2.3,-.1]]},tabule2:{...HRA,steny:[[-.98,0,.98,0]]},tabule3:{d:190,r:.9},
  zataras0:{d:120,steny:[[-1.35,0,1.35,0]],dnes:1},zataras1:{d:120,o:[-1.17,1.17,-.23,.23],dnes:1},zataras2:{d:120,o:[-1.8,1.8,-.14,.14],dnes:1},zataras3:{d:220,steny:[[-3.8,-.6,-2.6,-.6],[-3.8,.6,-2.6,.6],[-3.8,-.6,-3.8,.6],[-2.6,-.6,-2.6,.6],[-2.6,.1,3.45,.1]],dnes:1},zataras4:{d:110,r:.55,dnes:1},
  prumysl0:{...MALY,s:'sudy',o:[-.26,.92,-.26,.40],lak:'nakladni'},prumysl1:{...MALY,o:[-1.05,.62,-.26,1.2],dnes:1},prumysl2:{...MALY,o:[-.75,1.05,-.32,.5],dnes:1},prumysl3:{d:90,s:'palety',o:[-.58,.8,-.4,.95],dnes:1},prumysl4:{d:140,o:[-.9,.9,-.55,1.69]},prumysl5:{d:120,o:[-.8,.8,-.42,.42]},
  nepor0:{d:95,s:'hromada',o:[-1.3,1.3,-.8,.75],dnes:1},nepor1:{d:95,s:'hromada',o:[-1.0,1.2,-.7,1.3],dnes:1},nepor2:{d:95,s:'hromada',o:[-1.1,1.3,-.6,.6],dnes:1},nepor3:{...MALY,s:'kufry',o:[-.6,.75,-.12,.75],dnes:1},nepor4:{...MALY,r:.42,dnes:1},nepor5:{d:60,dnes:1},nepor6:{...MALY,r:.36,dnes:1},nepor7:{d:60,dnes:1},nepor8:{...MALY,dnes:1},nepor9:{d:45,dnes:1},
  strom0:{d:150,steny:[[-4.9,0,1.5,0]],kmen:1,dnes:1},strom1:{d:150,steny:[[-3.9,0,1.2,0]],kmen:1,dnes:1},strom2:{...MALY,r:.32,dnes:1},strom3:{...MALY,r:.7,dnes:1},
  sport0:{d:130,r:.09,posun:[0,-.9]},sport1:{d:150,steny:[[-3.66,-1.6,3.66,-1.6],[-3.66,0,-3.66,-1.6],[3.66,0,3.66,-1.6]]},sport2:{d:45,dnes:1},
  tabor0:{d:120,s:'stan',o:[-1.2,1.2,-.95,.95],lak:'drevo',dnes:1},tabor1:{d:80,r:.6,dnes:1},tabor2:{d:120,o:[-1.95,1.9,-.65,.65],lak:'drevo'},tabor3:{d:170,r:.13},
};
export const PALETY={auto:[0xb9b3a0,0x8f2f22,0x2f5f7a,0x5f7a4a,0xc0912c,0x6a7f88,0xa8632c,0x3a4a5a,0xcbc7b8],bus:[0xb5452c,0xc49a34,0x7f9aa4,0xb9b3a0],nakladni:[0x5a6a4a,0x6a7f88,0x8a8f84,0x4f6a7a],drevo:[0x6b4526,0x7d5530,0x59361f,0x8a6338]};
// kolem kusu: svět = poloha + otočení (three.js rotation.y)
export const naSvet=(x,z,u,a,b)=>[x+Math.cos(u)*a+Math.sin(u)*b,z-Math.sin(u)*a+Math.cos(u)*b];
// překážky kusu ve světě: {usecky:[[x0,z0,x1,z1]], kruhy:[[x,z,r]]}
export function prekazky(k,x,z,u){const D=DRUHY[k],us=[],kr=[],P=(a,b)=>naSvet(x,z,u,a,b),us4=(a,b,c,d)=>us.push([...P(a,b),...P(c,d)]);if(D.r){const [e,f]=D.posun||[0,0];kr.push([...P(e,f),D.r])}if(D.o){const [a,b,c,d]=D.o;us4(a,c,b,c);us4(b,c,b,d);us4(b,d,a,d);us4(a,d,a,c);const s=Math.min(b-a,d-c);if(s>1)us4(a+s/2,(c+d)/2,b-s/2,(c+d)/2)}for(const q of D.steny||[])us4(...q);return {usecky:us,kruhy:kr}}
export const polomer=k=>{const D=DRUHY[k],l=[];if(D.r)l.push(D.r+Math.hypot(...(D.posun||[0,0])));if(D.o)l.push(Math.hypot(Math.max(-D.o[0],D.o[1]),Math.max(-D.o[2],D.o[3])));for(const q of D.steny||[])l.push(Math.hypot(q[0],q[1]),Math.hypot(q[2],q[3]));return Math.max(.3,...l)};
