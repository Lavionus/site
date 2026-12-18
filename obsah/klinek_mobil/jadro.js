/* Klínek pod mobil a tablet – jádro generátoru (bez DOM a bez three.js, spustitelné v node).
   Telefon leží na stole a je podepřený, displej skloněný k uživateli. Druhy dílu:
   klínek pod horní část (spodní hrana telefonu na stole, volitelně zadní hrana proti sjetí dozadu),
   rampa se zarážkou (celý telefon na šikmé ploše, výřez a žlab pro konektor, kapsa na bezdrátovou nabíječku),
   víceúhlový otočný klín (průřez mnohoúhelník, každá dvojice protilehlých čel dává jiný úhel, čísla na čele),
   stupňovitý klín (horní hrana telefonu se opře o stupeň, každý stupeň má svůj sklon),
   vlastní profil (obrys zboku zadaný úseky „úhel×délka“ od přední spodní hrany; polohy zařízení se z něj dopočítají:
   opřené o stěnu, v zarážce, horní hranou v zářezu – i z druhé strany dílu).

   Souřadnice „sestavy“ (mm): stůl z = 0, osa X od uživatele dozadu (spodní hrana telefonu vpředu), Y napříč přes šířku
   telefonu (díl souměrně kolem y = 0), Z nahoru. Profil dílu (pohled z boku) je mnohoúhelník v rovině (x, z),
   vytažený přes šířku – tiskne se na boku (profil na podložce): otvory odlehčení jsou svislé, bez převisů.
   Otočný klín má profil kolem počátku a do sestavy se natočí podle zvolené polohy.
   Databáze telefonů, konektorů a nabíječek: typické rozměry 12/2026 – ověřit měřením. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt;
  const rad = s => s * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const AKTUALIZACE = '12/2026';

  /* ---------------- databáze (typické – ověřit měřením) ---------------- */
  /** Telefony, tablety a čtečky: délka × šířka × tloušťka (mm, bez obalu), hmotnost (g).
      kam = fotomodul při pohledu na displej (horní hrana nahoře): [od horní hrany, od boku, délka podél telefonu,
      šířka napříč, kolik vyčnívá nad záda, strana vlevo/stred/vpravo] – hrubě odhadnuté, VŽDY ověřit měřením; null = bez fotoaparátu. */
  const TELEFONY = [
    { id: 'obecny61', nazev: 'Obecný telefon 6,1″', d: 147, s: 71.5, t: 8, m: 175, sk: 'Obecné', kam: [6, 6, 34, 34, 2.5, 'vpravo'] },
    { id: 'obecny67', nazev: 'Obecný telefon 6,7″', d: 162, s: 77, t: 8.3, m: 205, sk: 'Obecné', kam: [6, 6, 38, 38, 3, 'vpravo'] },
    { id: 'obecny54', nazev: 'Malý telefon 5,4″', d: 132, s: 64.5, t: 7.7, m: 140, sk: 'Obecné', kam: [5, 5, 28, 28, 2, 'vpravo'] },
    { id: 'ip16', nazev: 'iPhone 16 / 15', d: 147.6, s: 71.6, t: 7.8, m: 170, sk: 'Apple', kam: [6, 6, 36, 20, 2.5, 'vpravo'] },
    { id: 'ip16plus', nazev: 'iPhone 16 Plus', d: 160.9, s: 77.8, t: 7.8, m: 199, sk: 'Apple', kam: [6, 6, 36, 20, 2.5, 'vpravo'] },
    { id: 'ip16pro', nazev: 'iPhone 16 Pro', d: 149.6, s: 71.5, t: 8.25, m: 199, sk: 'Apple', kam: [5, 5, 38, 38, 4.2, 'vpravo'] },
    { id: 'ip16promax', nazev: 'iPhone 16 Pro Max', d: 163, s: 77.6, t: 8.25, m: 227, sk: 'Apple', kam: [5, 5, 41, 41, 4.3, 'vpravo'] },
    { id: 'ip13mini', nazev: 'iPhone 13 mini', d: 131.5, s: 64.2, t: 7.65, m: 141, sk: 'Apple', kam: [5, 5, 29, 29, 2.4, 'vpravo'] },
    { id: 'ipse', nazev: 'iPhone SE (2022)', d: 138.4, s: 67.3, t: 7.3, m: 144, sk: 'Apple', kam: [7, 7, 11, 11, 1.3, 'vpravo'] },
    { id: 's24', nazev: 'Samsung Galaxy S24', d: 147, s: 70.6, t: 7.6, m: 167, sk: 'Samsung', kam: [9, 10, 38, 12, 1.6, 'vpravo'] },
    { id: 's24plus', nazev: 'Samsung Galaxy S24+', d: 158.5, s: 75.9, t: 7.7, m: 196, sk: 'Samsung', kam: [9, 10, 40, 13, 1.6, 'vpravo'] },
    { id: 's24ultra', nazev: 'Samsung Galaxy S24 Ultra', d: 162.3, s: 79, t: 8.6, m: 232, sk: 'Samsung', kam: [8, 9, 52, 30, 1.8, 'vpravo'] },
    { id: 'a55', nazev: 'Samsung Galaxy A55', d: 161.1, s: 77.4, t: 8.2, m: 213, sk: 'Samsung', kam: [10, 10, 40, 14, 1.8, 'vpravo'] },
    { id: 'a35', nazev: 'Samsung Galaxy A35', d: 161.7, s: 78, t: 8.2, m: 209, sk: 'Samsung', kam: [10, 10, 40, 14, 1.8, 'vpravo'] },
    { id: 'pixel9', nazev: 'Google Pixel 9', d: 152.8, s: 72, t: 8.5, m: 198, sk: 'Google', kam: [10, 8, 20, 50, 3.4, 'vpravo'] },
    { id: 'pixel9xl', nazev: 'Google Pixel 9 Pro XL', d: 162.8, s: 76.6, t: 8.5, m: 221, sk: 'Google', kam: [10, 8, 22, 56, 3.8, 'vpravo'] },
    { id: 'pixel8a', nazev: 'Google Pixel 8a', d: 152.1, s: 72.7, t: 8.9, m: 188, sk: 'Google', kam: [12, 0, 15, 72.7, 1.6, 'stred'] },
    { id: 'x14', nazev: 'Xiaomi 14', d: 152.8, s: 71.5, t: 8.2, m: 193, sk: 'Xiaomi', kam: [6, 6, 40, 40, 3, 'vpravo'] },
    { id: 'rn13', nazev: 'Xiaomi Redmi Note 13', d: 162.2, s: 75.6, t: 8, m: 188, sk: 'Xiaomi', kam: [7, 7, 42, 22, 2, 'vpravo'] },
    { id: 'ipadmini', nazev: 'iPad mini (6./7. gen.)', d: 195.4, s: 134.8, t: 6.3, m: 293, sk: 'Tablety', kam: [5, 5, 10, 10, 0.8, 'vpravo'] },
    { id: 'ipad', nazev: 'iPad 10,9″ / 11″ (10./11. gen.)', d: 248.6, s: 179.5, t: 7, m: 477, sk: 'Tablety', kam: [6, 6, 11, 11, 1, 'vpravo'] },
    { id: 'ipadair11', nazev: 'iPad Air 11″ (M2/M3)', d: 247.6, s: 178.5, t: 6.1, m: 462, sk: 'Tablety', kam: [6, 6, 12, 12, 1, 'vpravo'] },
    { id: 'ipadair13', nazev: 'iPad Air 13″ (M2/M3)', d: 280.6, s: 214.9, t: 6.1, m: 617, sk: 'Tablety', kam: [6, 6, 12, 12, 1, 'vpravo'] },
    { id: 'ipadpro11', nazev: 'iPad Pro 11″ (M4)', d: 249.7, s: 177.5, t: 5.3, m: 444, sk: 'Tablety', kam: [6, 6, 26, 14, 1.3, 'vpravo'] },
    { id: 'ipadpro13', nazev: 'iPad Pro 13″ (M4)', d: 281.6, s: 215.5, t: 5.1, m: 579, sk: 'Tablety', kam: [6, 6, 26, 14, 1.3, 'vpravo'] },
    { id: 'tabA9', nazev: 'Samsung Galaxy Tab A9', d: 211, s: 124.7, t: 8, m: 332, sk: 'Tablety', kam: [6, 6, 9, 9, 0, 'vpravo'] },
    { id: 'tabA9plus', nazev: 'Samsung Galaxy Tab A9+', d: 257.1, s: 168.7, t: 6.9, m: 480, sk: 'Tablety', kam: [7, 7, 10, 10, 0.5, 'vpravo'] },
    { id: 'tabS9', nazev: 'Samsung Galaxy Tab S9 / S9 FE', d: 254.3, s: 165.8, t: 6.5, m: 523, sk: 'Tablety', kam: [8, 8, 24, 11, 0.8, 'vpravo'] },
    { id: 'tabS10plus', nazev: 'Samsung Galaxy Tab S10+', d: 285.4, s: 185.4, t: 5.6, m: 571, sk: 'Tablety', kam: [8, 8, 24, 11, 0.8, 'vpravo'] },
    { id: 'tabS10ultra', nazev: 'Samsung Galaxy Tab S10 Ultra', d: 326.4, s: 208.6, t: 5.4, m: 718, sk: 'Tablety', kam: [8, 8, 24, 11, 0.8, 'vpravo'] },
    { id: 'xpad', nazev: 'Xiaomi Pad 6 / 7', d: 253.9, s: 165.2, t: 6.5, m: 490, sk: 'Tablety', kam: [8, 8, 22, 22, 1.2, 'vpravo'] },
    { id: 'lenovom11', nazev: 'Lenovo Tab M11', d: 255.3, s: 166.3, t: 7.2, m: 465, sk: 'Tablety', kam: [7, 7, 10, 10, 0.5, 'vpravo'] },
    { id: 'kindlepw', nazev: 'Kindle Paperwhite (2024)', d: 176.7, s: 127.6, t: 7.8, m: 211, sk: 'Čtečky', kam: null },
    { id: 'kindle', nazev: 'Kindle (2024)', d: 157.8, s: 108.6, t: 8, m: 158, sk: 'Čtečky', kam: null },
    { id: 'koboclara', nazev: 'Kobo Clara BW', d: 159.7, s: 112.1, t: 9.2, m: 174, sk: 'Čtečky', kam: null },
    { id: 'kindlescribe', nazev: 'Kindle Scribe', d: 230, s: 196, t: 5.8, m: 433, sk: 'Čtečky', kam: null },
    { id: 'remarkable2', nazev: 'reMarkable 2', d: 246.9, s: 187.8, t: 4.7, m: 404, sk: 'Čtečky', kam: null },
  ];
  /** Konektory kabelu: tělo (šířka × tloušťka × délka i s ohybovou ochranou), úhlový 90° – délka od telefonu po ohyb. */
  const KONEKTORY = {
    usbc: { nazev: 'USB-C', konW: 12.5, konT: 6.5, konL: 24, uhlL: 10 },
    lightning: { nazev: 'Lightning', konW: 8.5, konT: 5.5, konL: 22, uhlL: 9 },
    microusb: { nazev: 'micro-USB', konW: 11, konT: 6.5, konL: 22, uhlL: 9 },
  };
  /** Bezdrátové nabíječky a kroužky (typické – ověřit měřením). */
  const NABIJECKY = {
    magsafe: { nazev: 'Magnetická nabíječka Ø 56 × 5,6 (MagSafe)', typ: 'puk', D: 56, tl: 5.6 },
    qi60: { nazev: 'Qi puk Ø 60 × 7', typ: 'puk', D: 60, tl: 7 },
    qi70: { nazev: 'Qi puk Ø 70 × 8', typ: 'puk', D: 70, tl: 8 },
    kruzek: { nazev: 'Magnetický kroužek Ø 56/44 × 1,2', typ: 'kruzek', D: 56, Dvnitr: 44, tl: 1.2 },
  };
  /** Gumové samolepicí nožičky: průměr × výška (typické). */
  const NOZICKY = [[8, 2.2], [10, 2.5], [12.7, 3.5], [16, 4]];
  const MATERIALY = {
    PETG: { nazev: 'PETG', hustota: 1.27 },
    PLA: { nazev: 'PLA', hustota: 1.24 },
    ASA: { nazev: 'ASA', hustota: 1.07 },
    ABS: { nazev: 'ABS', hustota: 1.04 },
    TPU: { nazev: 'TPU 95A', hustota: 1.21 },
  };
  /** Tření (statické, orientační – ověřit): telefon (záda / spodní hrana) × povrch. */
  const TRENI = {
    zada: { bez: { hladky: 0.25, drazky: 0.3, tpu: 0.55 }, silikon: { hladky: 0.6, drazky: 0.65, tpu: 0.9 }, plast: { hladky: 0.35, drazky: 0.4, tpu: 0.65 } },
    hrana: { bez: { drevo: 0.3, sklo: 0.2, kamen: 0.25, latka: 0.45 }, silikon: { drevo: 0.8, sklo: 0.7, kamen: 0.75, latka: 0.9 }, plast: { drevo: 0.4, sklo: 0.3, kamen: 0.35, latka: 0.55 } },
    dil: { tisk: { drevo: 0.35, sklo: 0.25, kamen: 0.3, latka: 0.5 }, guma: { drevo: 0.8, sklo: 0.6, kamen: 0.7, latka: 0.9 } },
  };
  const NAZVY = {
    druh: { klinek: 'Klínek pod horní část', rampa: 'Rampa se zarážkou', otocny: 'Víceúhlový otočný klín', stupne: 'Stupňovitý klín', vlastni: 'Vlastní profil' },
    druhKratce: { klinek: 'klínek', rampa: 'rampa', otocny: 'otočný klín', stupne: 'stupňovitý klín', vlastni: 'vlastní profil' },
    zpusob: { plocha: 'opřené o stěnu', hrany: 'opřené o dvě hrany', zarazka: 'v zarážce', zarez: 'horní hranou v zářezu' },
    orientace: { vyska: 'na výšku', sirka: 'na šířku' },
    zadani: { uhel: 'úhel → výška', vyska: 'výška → úhel' },
    rezim: { auto: 'automaticky', cela: 'přes celou šířku telefonu', zadana: 'zadaná šířka', dve: 'dvě podložky' },
    vzor: { plny: 'plný', kruhy: 'kruhy', sestiuhelniky: 'šestiúhelníky', sterbiny: 'štěrbiny', kosoctverce: 'kosočtverce', trojuhelniky: 'trojúhelníky (příhrada)', voronoi: 'voronoi' },
    konektor: { zadny: 'žádný', rovny: 'rovný konektor – výřez v zarážce', uhlovy: 'úhlový konektor 90° – kanál do boku' },
    typKon: { usbc: 'USB-C', lightning: 'Lightning', microusb: 'micro-USB', vlastni: 'vlastní rozměr' },
    strana: { vpravo: 'vpravo', vlevo: 'vlevo' },
    drazka: { zadna: 'žádná', podelna: 'podélná (zepředu dozadu)', pricna: 'příčná (zboku na bok)' },
    nabijecka: { zadna: 'žádná', puk: 'kruhový puk', kruzek: 'magnetický kroužek' },
    povrch: { hladky: 'hladký', drazky: 'drážkovaný', tpu: 'TPU vložka (2. díl)' },
    styl: { vyrazeny: 'vyražený (do hloubky)', vystouply: 'vystouplý' },
    poloha: { auto: 'automaticky', bok: 'na boku (profil na podložce)', zakladna: 'na základně (spodkem dolů)' },
    obal: { bez: 'bez obalu (sklo, kov)', silikon: 'silikonový obal', plast: 'plastový / TPU obal' },
    stul: { drevo: 'dřevo, lamino', sklo: 'sklo', kamen: 'kámen, keramika', latka: 'látková podložka' },
    otoceni: { vlevo: 'horní hrana vlevo', vpravo: 'horní hrana vpravo' },
    reseniKamery: { kapsa: 'kapsa v opoře', zadne: 'neřešit' },
    stranaKamery: { vlevo: 'vlevo', stred: 'uprostřed', vpravo: 'vpravo' },
    zarazkaTvar: { cela: 'přes celou šířku', rohy: 'jen v rozích (volný střed)' },
  };

  const VYCHOZI = {
    verze: 1, nazev: 'Klínek pod mobil', druh: 'klinek',
    telefon: { model: 'obecny61', delka: 147, sirka: 71.5, tloustka: 8, hmotnost: 175, obal: 1.2, orientace: 'vyska', otoceni: 'vlevo' },
    kamera: { reseni: 'kapsa', strana: 'vpravo', u: 6, v: 6, a: 34, b: 34, h: 2.5, vule: 1.5, vuleH: 0.8 },
    geom: {
      zadani: 'uhel', uhel: 15, vyska: 25, podepreni: 65, hloubka: 30, hmin: 2.5, zarazka: false, zarH: 3, zarT: 4,
      rampaCela: true, delkaRampy: 100, podRampou: 4, stopH: 5, stopT: 5, zarazkaTvar: 'cela', zarazkaRoh: 14, prst: true, prstR: 12, prstHl: 6, prstPoloha: 50,
      uhly: '10; 15; 20', velikost: 0, stupne: '10; 15; 20', stupenD: 14, stupenR: 3, profil: '',
    },
    sirka: { rezim: 'auto', W: 60, podlozka: 18, pricka: true, prickaH: 4, prickaD: 8 },
    tvar: { zaobleni: 1.5, zkoseni: 0.6 },
    vypln: { vzor: 'voronoi', okraj: 3, kuze: 3, bunka: 10, zebro: 2.4, zaobleni: 1.2, seed: 7, relaxace: 6 },
    kabel: { konektor: 'zadny', typ: 'usbc', konW: 12.5, konT: 6.5, konL: 24, uhlL: 10, strana: 'vpravo', drazka: 'zadna', zacvak: false, spona: false,
      d: 4, posun: 0, vule: 0.3, presahZacvaku: 0.5, polohaPricne: 50 },
    nabijecka: { typ: 'zadna', model: 'magsafe', D: 56, tl: 5.6, Dvnitr: 44, s: 0, vycnivani: 0, kabel: true, kabelD: 4 },
    protiskluz: { nozicky: 0, nD: 10, nT: 2.5, nH: 1.8, povrch: 'hladky', tpuTl: 1.2, tpuVule: 0.2 },
    text: { pouzit: false, obsah: '', vyska: 6, hloubka: 0.6, styl: 'vyrazeny' },
    ergo: { oci: 420, vzdalenost: 380 },
    treni: { obal: 'plast', stul: 'drevo' },
    nahled: { poloha: 1 },
    tisk: { material: 'PETG', vypln: 15, steny: 3, uhel: 45, poloha: 'auto', kusu: 1, plochaX: 220, plochaY: 220, plochaZ: 250, stopa: 0.45, krokKalibrace: 0.15 },
    diry: 'kapka',
  };
  const MEZE = {
    'telefon.delka': [40, 360], 'telefon.sirka': [30, 260], 'telefon.tloustka': [4, 25], 'telefon.hmotnost': [30, 1500], 'telefon.obal': [0, 8],
    'geom.uhel': [3, 45], 'geom.vyska': [2, 150], 'geom.podepreni': [45, 100], 'geom.hloubka': [8, 250], 'geom.hmin': [1.2, 25], 'geom.zarH': [1, 15], 'geom.zarT': [2, 20],
    'geom.delkaRampy': [20, 360], 'geom.zarazkaRoh': [4, 80], 'geom.prstR': [6, 30], 'geom.prstHl': [2, 15], 'geom.prstPoloha': [15, 85],
    'tisk.vypln': [0, 100], 'tisk.steny': [1, 10, 1],
    'kamera.u': [0, 200], 'kamera.v': [0, 250], 'kamera.a': [3, 200], 'kamera.b': [3, 250], 'kamera.h': [0, 10], 'kamera.vule': [0, 5], 'kamera.vuleH': [0.2, 3], 'geom.podRampou': [1.5, 30], 'geom.stopH': [1.5, 25], 'geom.stopT': [2, 40],
    'geom.velikost': [0, 120], 'geom.stupenD': [6, 60], 'geom.stupenR': [1.5, 20],
    'sirka.W': [8, 370], 'sirka.podlozka': [8, 80], 'sirka.prickaH': [2, 20], 'sirka.prickaD': [4, 40],
    'tvar.zaobleni': [0, 10], 'tvar.zkoseni': [0, 2],
    'vypln.okraj': [1.2, 20], 'vypln.kuze': [1.2, 20], 'vypln.bunka': [5, 60], 'vypln.zebro': [1.2, 10], 'vypln.zaobleni': [0, 10], 'vypln.seed': [1, 99999, 1], 'vypln.relaxace': [0, 10, 1],
    'kabel.konW': [3, 30], 'kabel.konT': [2, 15], 'kabel.konL': [5, 60], 'kabel.uhlL': [4, 30], 'kabel.d': [1.5, 12], 'kabel.posun': [-150, 150], 'kabel.vule': [0, 2],
    'kabel.presahZacvaku': [0, 2], 'kabel.polohaPricne': [0, 100],
    'nabijecka.D': [15, 120], 'nabijecka.tl': [0.4, 20], 'nabijecka.Dvnitr': [8, 110], 'nabijecka.s': [0, 300], 'nabijecka.vycnivani': [-1, 2], 'nabijecka.kabelD': [2, 8],
    'protiskluz.nozicky': [0, 4, 1], 'protiskluz.nD': [4, 25], 'protiskluz.nT': [0.5, 6], 'protiskluz.nH': [0.3, 5], 'protiskluz.tpuTl': [0.8, 4], 'protiskluz.tpuVule': [0, 1],
    'text.vyska': [3, 20], 'text.hloubka': [0.2, 2],
    'ergo.oci': [50, 900], 'ergo.vzdalenost': [80, 1200],
    'nahled.poloha': [1, 8, 1],
    'tisk.uhel': [20, 75], 'tisk.kusu': [1, 20, 1], 'tisk.plochaX': [80, 1000], 'tisk.plochaY': [80, 1000], 'tisk.plochaZ': [50, 1000], 'tisk.stopa': [0.25, 1], 'tisk.krokKalibrace': [0.05, 0.5],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), diry: ['kapka', 'kruh'],
    'telefon.model': TELEFONY.map(t => t.id).concat(['vlastni']), 'telefon.orientace': Object.keys(NAZVY.orientace), 'telefon.otoceni': Object.keys(NAZVY.otoceni),
    'kamera.reseni': Object.keys(NAZVY.reseniKamery), 'kamera.strana': Object.keys(NAZVY.stranaKamery), 'geom.zarazkaTvar': Object.keys(NAZVY.zarazkaTvar),
    'geom.zadani': Object.keys(NAZVY.zadani), 'sirka.rezim': Object.keys(NAZVY.rezim), 'vypln.vzor': Object.keys(NAZVY.vzor),
    'kabel.konektor': Object.keys(NAZVY.konektor), 'kabel.typ': Object.keys(NAZVY.typKon), 'kabel.strana': Object.keys(NAZVY.strana), 'kabel.drazka': Object.keys(NAZVY.drazka),
    'nabijecka.typ': Object.keys(NAZVY.nabijecka), 'nabijecka.model': Object.keys(NABIJECKY).concat(['vlastni']),
    'protiskluz.povrch': Object.keys(NAZVY.povrch), 'text.styl': Object.keys(NAZVY.styl),
    'treni.obal': Object.keys(NAZVY.obal), 'treni.stul': Object.keys(NAZVY.stul),
    'tisk.material': Object.keys(MATERIALY), 'tisk.poloha': Object.keys(NAZVY.poloha),
  };

  /** Hmotnost i s obalem: telefon +25 g, tablet (od 250 g) pouzdro zhruba +35 % (typické – ověřit vážením). */
  const hmotnostSObalem = (m, obal) => (obal > 0 ? m + (m >= 250 ? Math.round(0.35 * m) : 25) : m);
  /** Telefon předvolby z databáze (s obalem 1,5 mm). */
  function tablet(id, orientace) {
    const t = TELEFONY.find(x => x.id === id);
    return { model: id, delka: t.d, sirka: t.s, tloustka: t.t, hmotnost: hmotnostSObalem(t.m, 1.5), obal: 1.5, orientace: orientace || 'vyska' };
  }
  /** Předvolby: jen odchylky od výchozího projektu (telefon, tření, ergonomie a tisk zůstávají uživatelovy). */
  const P = (id, skupina, nazev, popis, p) => ({ id, skupina, nazev, popis, p });
  const PREDVOLBY = [
    P('cteni', 'Klínek', 'Čtení na stole', 'klínek 15° pod horní část, voronoi, podepřeno v 65 % délky', {}),
    P('psani', 'Rampa', 'Psaní na displeji – nízký úhel', 'rampa 8° pod celým telefonem, zarážka, TPU vložka – nepruží při ťukání',
      { nazev: 'Rampa 8° na psaní', druh: 'rampa', geom: { uhel: 8, podRampou: 5, stopH: 5, stopT: 5 }, vypln: { vzor: 'sestiuhelniky', bunka: 11 }, protiskluz: { povrch: 'tpu', nozicky: 4 } }),
    P('video', 'Rampa', 'Video na šířku', 'rampa 30° pro telefon na šířku, zarážka 6 mm, štěrbiny',
      { nazev: 'Video na šířku 30°', druh: 'rampa', telefon: { orientace: 'sirka' }, geom: { uhel: 30, podRampou: 4, stopH: 6, stopT: 5 }, sirka: { rezim: 'zadana', W: 100 }, vypln: { vzor: 'sterbiny', bunka: 9 } }),
    P('usbc', 'S kabelem', 'S nabíjením USB-C', 'rampa 15°, výřez v zarážce pro rovný konektor, kabel drážkou pod rampou dozadu',
      { nazev: 'Rampa s USB-C', druh: 'rampa', geom: { uhel: 15, podRampou: 8, stopH: 5, stopT: 5 }, kabel: { konektor: 'rovny', drazka: 'podelna', zacvak: true }, vypln: { vzor: 'kosoctverce', bunka: 11 } }),
    P('usbc90', 'S kabelem', 'Úhlový konektor 90° do boku', 'rampa 12°, kanál pro úhlový konektor vede kabel do boku',
      { nazev: 'Rampa s úhlovým konektorem', druh: 'rampa', geom: { uhel: 12, podRampou: 4, stopH: 5, stopT: 6 }, kabel: { konektor: 'uhlovy', strana: 'vpravo' }, vypln: { vzor: 'kruhy', bunka: 10 } }),
    P('qi', 'S kabelem', 'S bezdrátovou nabíječkou', 'rampa 15°, kapsa na magnetickou nabíječku Ø 56, kabel dozadu',
      { nazev: 'Rampa s bezdrátovou nabíječkou', druh: 'rampa', geom: { uhel: 15, podRampou: 4, stopH: 5, stopT: 5 }, nabijecka: { typ: 'puk', model: 'magsafe', D: 56, tl: 5.6, kabel: true }, vypln: { vzor: 'voronoi', bunka: 11 } }),
    P('krouzek', 'S kabelem', 'Magnetický kroužek', 'rampa 18° s vybráním na kroužek – telefon s magnety drží na místě',
      { nazev: 'Rampa s magnetickým kroužkem', druh: 'rampa', geom: { uhel: 18, podRampou: 4, stopH: 5, stopT: 4 }, nabijecka: { typ: 'kruzek', model: 'kruzek', D: 56, Dvnitr: 44, tl: 1.2, kabel: false }, vypln: { vzor: 'sestiuhelniky', bunka: 10 } }),
    P('spona', 'S kabelem', 'Klínek s drážkou na kabel', 'kabel ležící na stole se zacvakne do podélné drážky – klínek ho nezvedá',
      { nazev: 'Klínek s drážkou na kabel', geom: { uhel: 14, podepreni: 68, hloubka: 32 }, kabel: { drazka: 'podelna', zacvak: true, d: 4 }, vypln: { vzor: 'kruhy', bunka: 9 } }),
    P('kapesni', 'Klínek', 'Kapesní klínek', 'malý plný klínek 12° široký 40 mm se zaoblením',
      { nazev: 'Kapesní klínek', geom: { uhel: 12, podepreni: 62, hloubka: 22, hmin: 2 }, sirka: { rezim: 'zadana', W: 40 }, tvar: { zaobleni: 2.5, zkoseni: 0.8 }, vypln: { vzor: 'plny' } }),
    P('voronoi', 'Klínek', 'Voronoi dekorativní', 'vysoký klínek 20° s jemným voronoi a jménem na boku',
      { nazev: 'Voronoi 20°', geom: { uhel: 20, podepreni: 75, hloubka: 44 }, vypln: { vzor: 'voronoi', bunka: 8, zebro: 2.2, zaobleni: 1.5, seed: 21 }, text: { pouzit: true, obsah: '', vyska: 5 } }),
    P('zarazka', 'Klínek', 'Klínek se zadní hranou', 'podepřeno na konci telefonu, nízká hrana nedovolí telefonu sjet dozadu při přejetí prstem nahoru',
      { nazev: 'Klínek se zadní hranou', geom: { uhel: 10, zarazka: true, zarH: 3, zarT: 4, hloubka: 28 }, vypln: { vzor: 'trojuhelniky', bunka: 11 } }),
    P('dve', 'Klínek', 'Dvě podložky s příčkou', 'dva úzké klínky pod okraje telefonu spojené příčkou – tiskne se spodkem dolů',
      { nazev: 'Dvě podložky', geom: { uhel: 15, podepreni: 70, hloubka: 30 }, sirka: { rezim: 'dve', podlozka: 16, pricka: true }, vypln: { vzor: 'plny' }, protiskluz: { nozicky: 4, nD: 8, nT: 2.2, nH: 1.6 } }),
    P('otocny', 'Víc úhlů', 'Víceúhlový cestovní', 'otočný hranol 10°, 15° a 20° – položí se na čelo s číslem úhlu',
      { nazev: 'Cestovní 10/15/20', druh: 'otocny', geom: { uhly: '10; 15; 20' }, sirka: { rezim: 'zadana', W: 50 }, vypln: { vzor: 'plny' }, tvar: { zaobleni: 2 }, text: { pouzit: true, vyska: 4 } }),
    P('otocny2', 'Víc úhlů', 'Otočný se dvěma úhly', 'čtyřboký hranol 8° a 16° do kapsy',
      { nazev: 'Otočný 8/16', druh: 'otocny', geom: { uhly: '8; 16' }, sirka: { rezim: 'zadana', W: 45 }, vypln: { vzor: 'plny' }, tvar: { zaobleni: 2 }, text: { pouzit: true, vyska: 4.5 } }),
    P('stupne', 'Víc úhlů', 'Stupňovitý 10° / 15° / 20°', 'horní hrana telefonu dosedne na stupeň – úhel podle stupně',
      { nazev: 'Stupně 10/15/20', druh: 'stupne', geom: { stupne: '10; 15; 20', stupenD: 14, stupenR: 3, zarT: 4 }, vypln: { vzor: 'voronoi', bunka: 10 }, text: { pouzit: true, vyska: 5 } }),
    P('stupne_video', 'Víc úhlů', 'Stupně na šířku pro video', 'telefon na šířku, stupně 15°, 25° a 35°',
      { nazev: 'Stupně pro video', druh: 'stupne', telefon: { orientace: 'sirka' }, geom: { stupne: '15; 25; 35', stupenD: 10, stupenR: 3, zarT: 4 }, sirka: { rezim: 'zadana', W: 100 }, vypln: { vzor: 'kosoctverce', bunka: 10 }, text: { pouzit: true, vyska: 5 } }),
    P('vl_sklony', 'Vlastní profil', 'Dva sklony posunutím', 'lomený klín: telefon těsně u dílu stojí ve 20°, o 33 mm dál leží v 15° – bez otáčení dílu',
      { nazev: 'Dva sklony 20°/15°', druh: 'vlastni', geom: { profil: '90×3; 20×90; 15×20' }, vypln: { vzor: 'voronoi', bunka: 10 } }),
    P('vl_stojanek', 'Vlastní profil', 'Stojánek 60° se zářezem', 'telefon stojí spodní hranou v zářezu a opírá se o vysokou stěnu – na video a hovory',
      { nazev: 'Stojánek 60°', druh: 'vlastni', geom: { profil: '90×9; 0×4; -90×5; 0×13; 60×100; 0×4' }, vypln: { vzor: 'sestiuhelniky', bunka: 11 }, nahled: { poloha: 2 } }),
    P('vl_zebra', 'Vlastní profil', 'Dvě žebra 15°', 'tenká deska se dvěma žebry – telefon leží na jejich hranách, málo materiálu',
      { nazev: 'Dvě žebra 15°', druh: 'vlastni', geom: { profil: '90×8; 0×4; -90×5; 0×66; 90×23,76; 0×4' }, vypln: { vzor: 'plny' } }),
    P('tablet', 'Tablet', 'Mini tablet / čtečka', 'rampa 18° pro iPad mini, zarážka 6 mm, šestiúhelníky',
      { nazev: 'Rampa pro mini tablet', druh: 'rampa', telefon: { model: 'ipadmini', delka: 195.4, sirka: 134.8, tloustka: 6.3, hmotnost: 293, obal: 1.5 },
        geom: { uhel: 18, podRampou: 4, stopH: 6, stopT: 5 }, sirka: { rezim: 'zadana', W: 110 }, vypln: { vzor: 'sestiuhelniky', bunka: 13 }, protiskluz: { nozicky: 4 } }),
    P('tablet_cteni', 'Tablet', 'Tablet na čtení na výšku', 'klínek 20° – dvě podložky spojené příčkou v jednom kuse, nožičky',
      { nazev: 'Tablet na čtení 20°', telefon: tablet('ipad'), geom: { uhel: 20, podepreni: 65, hloubka: 40, hmin: 3 }, vypln: { vzor: 'voronoi', bunka: 12 }, protiskluz: { nozicky: 4 } }),
    P('tablet_kresleni', 'Tablet', 'Kreslení perem na šířku', 'nízký klínek 15° pod tablet na šířku, podepřený až do 70 % – nepruží pod perem',
      { nazev: 'Tablet na kreslení 15°', telefon: tablet('ipadair11', 'sirka'), geom: { uhel: 15, podepreni: 70, hloubka: 42, hmin: 3 }, vypln: { vzor: 'sestiuhelniky', bunka: 12 }, protiskluz: { nozicky: 4 } }),
    P('tablet_psani', 'Tablet', 'Rampa pro tablet na psaní', 'nízká rampa 10° se zarážkou – dvě lyžiny spojené příčkou, tablet na šířku',
      { nazev: 'Rampa pro tablet 10°', druh: 'rampa', telefon: tablet('ipadair11', 'sirka'), geom: { uhel: 10, podRampou: 4, stopH: 4, stopT: 5 }, vypln: { vzor: 'sestiuhelniky', bunka: 13 }, protiskluz: { nozicky: 4 } }),
    P('tablet_video', 'Tablet', 'Tablet na video – stupně', 'stupně 20°, 30° a 40° pod tablet na šířku, obě strany spojené příčkou',
      { nazev: 'Stupně pro tablet', druh: 'stupne', telefon: tablet('tabS9', 'sirka'), geom: { stupne: '20; 30; 40', stupenD: 12, stupenR: 3, zarT: 4 }, vypln: { vzor: 'kosoctverce', bunka: 12 }, text: { pouzit: true, vyska: 6 } }),
    P('tablet_velky', 'Tablet', 'Velký tablet 13″', 'klínek 18° pro iPad Pro 13″ na výšku, větší nožičky – šířka se sama zkrátí na tiskárnu',
      { nazev: 'Velký tablet 18°', telefon: tablet('ipadpro13'), geom: { uhel: 18, podepreni: 65, hloubka: 45, hmin: 3 }, vypln: { vzor: 'voronoi', bunka: 12 }, protiskluz: { nozicky: 4, nD: 12.7, nT: 3.5, nH: 2.4 } }),
  ];

  const kopie = G.kopie;
  /** Seznam úhlů z textu („10; 15; 20“, „10 15 20“, desetinná čárka) → čísla. */
  function seznamUhlu(t) {
    return String(t || '').split(/[;\s/|]+/).map(s => s.trim()).filter(Boolean).map(G.ctiCislo);
  }
  const textUhlu = a => a.map(x => fmt(x, x % 1 ? 1 : 0)).join('; ');
  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    const q = r.p;
    for (const c of ['uhly', 'stupne']) {
      const a = seznamUhlu(q.geom[c]).filter(Number.isFinite);
      q.geom[c] = a.length ? textUhlu(a.slice(0, 6)) : VYCHOZI.geom[c];
    }
    q.geom.profil = textProfilu(ctiProfil(q.geom.profil));
    q.text.obsah = String(q.text.obsah).slice(0, 24);
    if (q.nabijecka.Dvnitr >= q.nabijecka.D) q.nabijecka.Dvnitr = Math.max(8, q.nabijecka.D - 6);
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    const q = G.slij(kopie(VYCHOZI), pv ? pv.p : {});
    const t = TELEFONY.find(x => x.id === q.telefon.model);
    if (pv && pv.p.telefon && pv.p.telefon.model && t) Object.assign(q.kamera, kameraZDb(t));
    return normalizuj(q).p;
  }
  /** Fotomodul z databáze → pole `kamera` (bez fotoaparátu: vyčnívání 0). */
  function kameraZDb(t) {
    const k = t && t.kam;
    if (!k) return { h: 0 };
    return { u: k[0], v: k[1], a: k[2], b: k[3], h: k[4], strana: k[5] };
  }

  /* ---------------- 2D pomocníci ---------------- */
  const plochaPoly = b => { let s = 0; for (let i = 0; i < b.length; i++) { const a = b[i], c = b[(i + 1) % b.length]; s += a[0] * c[1] - c[0] * a[1]; } return s / 2; };
  /** Ořez mnohoúhelníku polorovinou n·p ≤ d (Sutherland–Hodgman). */
  function orizni(poly, nx, nz, d) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const da = nx * a[0] + nz * a[1] - d, db = nx * b[0] + nz * b[1] - d;
      if (da <= 0) out.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
    }
    return out;
  }
  const otoc = (b, th) => { const c = Math.cos(th), s = Math.sin(th); return b.map(([x, z]) => [x * c - z * s, x * s + z * c]); };
  /** Výška profilu (horní obrys) v místě x – průsečíky svislice s obrysem. */
  function horniZ(poly, x) {
    let z = -Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if ((a[0] <= x && b[0] >= x) || (b[0] <= x && a[0] >= x)) {
        const zz = Math.abs(b[0] - a[0]) < 1e-9 ? Math.max(a[1], b[1]) : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
        if (zz > z) z = zz;
      }
    }
    return z;
  }


  /* ---------------- vlastní profil ---------------- */
  const MAX_USEKU = 16, UHEL_MIN = 3, UHEL_MAX = 80, MAX_POLOH = 8;
  const zaokr = (x, d) => { const k = 10 ** d; return Math.round(x * k) / k; };
  /** Zápis profilu „úhel×délka; úhel×délka…“ → [{u, d}]: úhel ve stupních od stolu směrem dozadu (90 = kolmo nahoru,
      záporný = dolů, nad 90 = zpět k uživateli), délka úseku v mm. Úseky jdou za sebou od přední spodní hrany dílu. */
  function ctiProfil(t) {
    const out = [];
    for (const kus of String(t || '').split(/[;\n]+/)) {
      const c = kus.trim().split(/\s*[×xX*]\s*|\s+/).filter(Boolean).map(G.ctiCislo);
      if (c.length !== 2 || !c.every(Number.isFinite)) continue;
      let u = ((c[0] + 180) % 360 + 360) % 360 - 180;
      if (u === -180) u = 180;
      const d = Math.min(400, c[1]);
      if (!(d >= 0.05)) continue;
      out.push({ u: zaokr(u, 2), d: zaokr(d, 2) });
      if (out.length >= MAX_USEKU) break;
    }
    return out;
  }
  const textProfilu = a => a.map(s => `${fmt(s.u, 2)}×${fmt(s.d, 2)}`).join('; ');
  /** Vrcholy lomené čáry profilu od [0, zD]. */
  function bodyProfilu(useky, zD = 0) {
    const V = [[0, zD]];
    for (const s of useky) { const a = rad(s.u), q = V[V.length - 1]; V.push([zaokr(q[0] + s.d * Math.cos(a), 6), zaokr(q[1] + s.d * Math.sin(a), 6)]); }
    return V;
  }
  /** Lomená čára → úseky (úhel na setiny stupně, délka na setiny mm). */
  function usekyZBodu(V) {
    const out = [];
    for (let i = 1; i < V.length; i++) {
      const dx = V[i][0] - V[i - 1][0], dz = V[i][1] - V[i - 1][1], d = Math.hypot(dx, dz);
      if (d >= 0.05) out.push({ u: zaokr(deg(Math.atan2(dz, dx)), 2), d: zaokr(d, 2) });
    }
    return out;
  }
  /** Zápis profilu s délkami vynásobenými k (předvolba přepočtená na jinak dlouhé zařízení). */
  const profilMeritko = (t, k) => textProfilu(ctiProfil(t).map(s => ({ u: s.u, d: zaokr(s.d * k, 1) })));
  /** Tvar jiného druhu (klínek, rampa, stupně) se současnými parametry jako úseky vlastního profilu. → {useky} | {chyba} */
  function profilZDruhu(p, druh) {
    const q = kopie(p);
    q.druh = druh || p.druh;
    if (q.druh === 'vlastni' || q.druh === 'otocny') q.druh = 'klinek';
    const o = odvozene(q);
    if (o.chyba) return { chyba: o.chyba, chybaPole: o.chybaPole };
    const x0 = o.P[0][0];
    return { useky: usekyZBodu([o.P[0]].concat(o.P.slice(2).reverse()).map(b => [b[0] - x0, b[1]])) };
  }
  const orient = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  /** Protínají se (nebo dotýkají) úsečky ab a cd? */
  function useckyKolize(a, b, c, d) {
    const e = 1e-7, d1 = orient(c, d, a), d2 = orient(c, d, b), d3 = orient(a, b, c), d4 = orient(a, b, d);
    if (((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e))) return true;
    const na = (p, q, r) => Math.min(p[0], q[0]) - 1e-6 <= r[0] && r[0] <= Math.max(p[0], q[0]) + 1e-6 && Math.min(p[1], q[1]) - 1e-6 <= r[1] && r[1] <= Math.max(p[1], q[1]) + 1e-6;
    return (Math.abs(d1) <= e && na(c, d, a)) || (Math.abs(d2) <= e && na(c, d, b)) || (Math.abs(d3) <= e && na(a, b, c)) || (Math.abs(d4) <= e && na(a, b, d));
  }
  /** Uzavřený obrys vlastního profilu: lomená čára V od [0, zD], z jejího konce svisle dolů na základnu a po ní zpět.
      Prázdný zápis = klínek odvozený ze zařízení (auto). → {useky, V, P, us, auto, zkraceno} | {chyba, chybaPole, useky, V};
      us[k] = číslo úseku hrany P[k]→P[k+1] (0 = základna a zadní čelo). */
  function vlastniProfil(p, zD) {
    let useky = ctiProfil(p.geom.profil), auto = false;
    if (!useky.length) {
      const r = profilZDruhu(p, 'klinek');
      if (r.chyba) return { chyba: r.chyba, chybaPole: r.chybaPole };
      useky = r.useky; auto = true;
    }
    const V = bodyProfilu(useky, zD), n = V.length - 1;
    const ch = t => ({ chyba: t, chybaPole: ['geom.profil'], useky, V, auto });
    let zkraceno = false;
    // poslední úsek pod základnu: zkrátit na ni
    if (V[n][1] < zD - 1e-6 && V[n - 1][1] > zD + 1e-6) {
      const k = (V[n - 1][1] - zD) / (V[n - 1][1] - V[n][1]);
      V[n] = [zaokr(V[n - 1][0] + k * (V[n][0] - V[n - 1][0]), 6), zD]; zkraceno = true;
    }
    for (let i = 1; i <= n; i++) {
      if (V[i][1] < zD + (i < n ? 0.8 : -1e-6)) return ch(`Bod za úsekem ${i} je ${fmt(V[i][1] - zD, 1)} mm nad základnou – profil musí zůstat aspoň 0,8 mm nad ní (jen poslední úsek smí na základně skončit).`);
    }
    const xe = V[n][0];
    if (xe < 8) return ch(`Profil končí ${fmt(xe, 1)} mm od začátku – základna (od prvního bodu po konec posledního úseku) musí mít aspoň 8 mm.`);
    for (let i = 1; i < n; i++) {
      if (V[i][0] < -0.05) return ch(`Bod za úsekem ${i} přesahuje ${fmt(-V[i][0], 1)} mm před základnu – díl musí stát celou spodní plochou na stole.`);
      if (V[i][0] > xe + 0.05) return ch(`Bod za úsekem ${i} přesahuje ${fmt(V[i][0] - xe, 1)} mm za konec základny – ukončete profil dál vzadu.`);
    }
    const P = [V[0]], us = [0];
    if (V[n][1] > zD + 1e-6) { P.push([xe, zD]); us.push(0); }
    for (let i = n; i >= 1; i--) { P.push(V[i]); us.push(i); }
    const m = P.length, jm = k => (us[k] ? `úsek ${us[k]}` : 'základna nebo zadní čelo');
    if (m < 3) return ch('Profil potřebuje aspoň jeden úsek, který stoupá nad základnu.');
    for (let i = 0; i < m; i++) {
      const a = P[i], b = P[(i + 1) % m], c = P[(i + 2) % m];
      const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1];
      if (ux * vx + uz * vz < -0.99985 * Math.hypot(ux, uz) * Math.hypot(vx, vz)) return ch(`Profil se vrací po sobě (${jm(i)} a ${jm((i + 1) % m)}) – stěna by neměla žádnou tloušťku. Vložte mezi ně krátký úsek.`);
    }
    for (let i = 0; i < m; i++) {
      const a = P[i], b = P[(i + 1) % m];
      for (let j = i + 2; j < m; j++) {
        if (i === 0 && j === m - 1) continue;
        if (useckyKolize(a, b, P[j], P[(j + 1) % m])) return ch(`Profil se kříží sám se sebou (${jm(i)} a ${jm(j)}).`);
      }
    }
    if (plochaPoly(P) < 20) return ch('Profil nemá skoro žádnou plochu.');
    return { useky, V, P, us, auto, zkraceno };
  }
  /** Polohy zařízení (zboku obdélník L × T) na obrysu P (proti směru hodin, stůl z = 0, uživatel na straně −x):
      A) spodní hrana na stole, záda na stěně nebo na dvou hranách (hrana horního obalu profilu),
      B) celé na stěně, spodní hranou v zarážce (zařízení sjede po stěně, až se čelem opře),
      C) spodní hrana na stole, horní hrana zad v zářezu (koutě) profilu.
      Každý návrh se ověří na vzorcích obrysu po 0,25 mm: nic nesmí být uvnitř zařízení, dotyk určuje oporu,
      těžiště musí být před koncem opory. → {konfig, zamitnute: [{usek, uhel, duvod, s0}]} */
  function polohyNaProfilu(P, us, L, T) {
    const m = P.length, EPS = 0.06, KR = 0.25, S = [];
    for (let i = 0; i < m; i++) {
      const a = P[i], b = P[(i + 1) % m], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / KR));
      for (let j = 0; j < k; j++) S.push(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k);
    }
    const xMin = Math.min(...P.map(q => q[0])), aMin = rad(UHEL_MIN), aMax = rad(UHEL_MAX);
    /** Zařízení se spodní zadní hranou v Q a sklonem al: kolize, rozsah dotyku zad s0…s1, zarážka pod čelem, stěna za horní hranou. */
    const zkus = (Qx, Qz, al) => {
      const ca = Math.cos(al), sa = Math.sin(al);
      let kolize = false, s0 = Infinity, s1 = -Infinity, nK = 0, zar = 0, ris = false;
      for (let i = 0; i < S.length; i += 2) {
        const dx = S[i] - Qx, dz = S[i + 1] - Qz, t = dx * ca + dz * sa, nn = dz * ca - dx * sa;
        if (nn > EPS && nn < T - EPS) {
          if (t > 0.12 && t < L - 0.12) { kolize = true; break; }
          if (t <= 0.12 && t >= -3 && nn > zar) zar = nn;
          if (t >= L - 0.12 && t <= L + 3 && nn >= 1.5) ris = true;
        } else if (nn >= -EPS && nn <= EPS && t >= -0.05 && t <= L + 0.05) { nK++; if (t < s0) s0 = t; if (t > s1) s1 = t; }
      }
      return { kolize, s0, s1, nK, zar, ris };
    };
    // těžiště před koncem opory; u opřeného zařízení navíc stejně přísně jako fyzika.js (výslednice opory ve 3/4 dotyku
    // nesmí odlehčit spodní hranu ani při plném tření o stěnu) – jinak by Kontrola hlásila polohu, která se překlopí
    const stabilni = (al, s0, s1, naStene) => {
      const ca = Math.cos(al), xT = (L / 2) * ca - (T / 2) * Math.sin(al), sK = Math.min(s1, L);
      return sK * ca >= xT + 1 && (naStene || (0.25 * Math.max(0, s0) + 0.75 * sK) * ca >= 1.02 * xT);
    };
    const lezi = r => r.nK >= 2 && Math.min(r.s1, L) - r.s0 >= 4;
    const konfig = [], videno = new Set(), stav = new Map();
    const pridej = (zpusob, Qx, Qz, al, r, usek) => {
      const kl = `${Math.round(deg(al) * 20)}|${Math.round(Qx * 5)}|${Math.round(Qz * 5)}`;
      if (videno.has(kl)) return;
      videno.add(kl);
      const s0 = Math.max(0, r.s0), s1 = Math.min(L, r.s1), sa = Math.sin(al), ca = Math.cos(al), naStole = zpusob !== 'zarazka';
      const c = { uhel: deg(al), alfa: al, zpusob, opora: zpusob === 'zarazka' ? 'rampa' : zpusob === 'zarez' ? 'stupen' : 'plocha',
        pivot: naStole ? Qx : null, s0, s1, vyska: Qz + s1 * sa, polozit: naStole ? xMin - Qx : 0, kontaktX: [Qx + s0 * ca, Qx + s1 * ca], usek: usek || 0 };
      if (!naStole) { c.C = [Qx, Qz]; c.Lr = s1; }
      konfig.push(c);
      // úseky ležící v rovině zad jsou touto polohou využité
      for (let k = 0; k < m; k++) {
        if (!us[k]) continue;
        const na = q => Math.abs((q[1] - Qz) * ca - (q[0] - Qx) * sa) <= EPS;
        if (na(P[k]) && na(P[(k + 1) % m])) stav.set(us[k], '');
      }
    };
    const zamitni = (usek, duvod, al, s0) => { if (usek && !stav.has(usek)) stav.set(usek, { usek, uhel: deg(al), duvod, s0 }); };
    // A) hrany horního obalu
    const H = [];
    for (const q of P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
      while (H.length >= 2 && orient(H[H.length - 2], H[H.length - 1], q) >= -1e-9) H.pop();
      H.push(q);
    }
    for (let i = 0; i + 1 < H.length; i++) {
      const h1 = H[i], h2 = H[i + 1], al = Math.atan2(h2[1] - h1[1], h2[0] - h1[0]);
      if (!(h2[0] - h1[0] > 1e-6) || al < aMin || al > aMax) continue;
      const Qx = h1[0] - h1[1] / Math.tan(al), r = zkus(Qx, 0, al);
      let usek = 0;
      for (let k = 0; k < m; k++) if (P[k] === h2 && P[(k + 1) % m] === h1) usek = us[k];
      if (r.kolize) zamitni(usek, 'kolize', al);
      else if (!lezi(r) || r.s0 > L - 8) zamitni(usek, 'nedosahne', al, r.s0);
      else if (!stabilni(al, r.s0, r.s1)) zamitni(usek, 'preklopi', al);
      else pridej(usek ? 'plocha' : 'hrany', Qx, 0, al, r, usek);
    }
    // B) stěna se zarážkou dole (hrany obrácené nahoru běží v obrysu zezadu dopředu: a = dolní konec stěny)
    for (let k = 0; k < m; k++) {
      const b = P[k], a = P[(k + 1) % m], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (!us[k] || !(dx > 1e-6) || l < 4) continue;
      const al = Math.atan2(dz, dx);
      if (al < aMin || al > aMax) continue;
      const ca = Math.cos(al), sa = Math.sin(al);
      let sq = -Infinity;
      for (let i = 0; i < S.length; i += 2) {
        const ex = S[i] - a[0], ez = S[i + 1] - a[1], t = ex * ca + ez * sa, nn = ez * ca - ex * sa;
        if (nn > EPS && nn < T - EPS && t < l - 1 && t > sq) sq = t;
      }
      if (sq > -Infinity) {
        if (sq > -1 && sq < 0.15) sq = 0;
        const Qx = a[0] + sq * ca, Qz = a[1] + sq * sa, r = Qz >= -0.01 ? zkus(Qx, Qz, al) : null;
        if (r && !r.kolize && r.zar >= 1.5 && r.s0 <= 1 && lezi(r)) {
          if (stabilni(al, r.s0, r.s1, true)) pridej('zarazka', Qx, Qz, al, r, us[k]); else zamitni(us[k], 'preklopi', al);
          continue;
        }
      }
      zamitni(us[k], 'kolize', al);
    }
    // C) horní hrana zad v koutě profilu
    for (let k = 0; k < m; k++) {
      const v = P[k];
      if (!(v[1] > 1 && v[1] < L * Math.sin(aMax))) continue;
      const al = Math.asin(v[1] / L);
      if (al < aMin) continue;
      const Qx = v[0] - L * Math.cos(al);
      if (Qx > xMin - 1) continue;
      const r = zkus(Qx, 0, al);
      if (!r.kolize && r.ris && r.nK >= 1) pridej('zarez', Qx, 0, al, r, 0);
    }
    return { konfig, zamitnute: [...stav.values()].filter(Boolean) };
  }

  /* ---------------- odvozená geometrie ---------------- */
  /** Rozměry telefonu ve směru sklonu (i s obalem): L podél sklonu, Wt napříč, T tloušťka, m kg. */
  function telefon(p) {
    const t = p.telefon, c = t.obal;
    const d = t.delka + 2 * c, s = t.sirka + 2 * c, T = t.tloustka + 2 * c;
    return t.orientace === 'sirka' ? { L: s, Wt: d, T, m: t.hmotnost / 1000 } : { L: d, Wt: s, T, m: t.hmotnost / 1000 };
  }
  /** Fotomodul v souřadnicích opory: s podél sklonu od spodní hrany telefonu, y napříč (+y = vlevo od uživatele),
      h = kolik vyčnívá pod záda. Zadává se při pohledu na displej (horní hrana nahoře), měřeno od okraje telefonu bez obalu.
      Na šířku: horní hrana vlevo = telefon otočený proti směru hodinových ručiček. null = bez fotoaparátu. */
  function kamera(p) {
    const k = p.kamera, t = p.telefon, c = t.obal;
    if (!(k.h > 0.05)) return null;
    const Wp = t.sirka + 2 * c, Dp = t.delka + 2 * c;
    const X0 = c + k.u, X1 = X0 + k.a;   // od horní hrany
    let Y0, Y1;                           // od levého okraje (pohled na displej)
    if (k.strana === 'stred') { Y0 = (Wp - k.b) / 2; Y1 = Y0 + k.b; } else if (k.strana === 'vlevo') { Y0 = c + k.v; Y1 = Y0 + k.b; } else { Y1 = Wp - c - k.v; Y0 = Y1 - k.b; }
    if (t.orientace !== 'sirka') return { s0: Dp - X1, s1: Dp - X0, y0: Wp / 2 - Y1, y1: Wp / 2 - Y0, h: k.h };
    if (t.otoceni === 'vlevo') return { s0: Y0, s1: Y1, y0: Dp / 2 - X1, y1: Dp / 2 - X0, h: k.h };
    return { s0: Wp - Y1, s1: Wp - Y0, y0: -Dp / 2 + X0, y1: -Dp / 2 + X1, h: k.h };
  }
  /** Tisková poloha: auto = na boku, kromě dvou podložek spojených příčkou (ty spodkem dolů). */
  function poloha(p) {
    if (p.tisk.poloha !== 'auto') return p.tisk.poloha;
    const s = sirka(p);
    return s.rezim === 'dve' && s.pricka && p.druh !== 'otocny' ? 'zakladna' : 'bok';
  }
  /** Šířka dílu po rozvinutí volby „automaticky“: {rezim cela/zadana/dve, W, podlozka, pricka, prickaH, prickaD, auto}.
      Automaticky: do AUTO_CELA mm šířky zařízení jeden díl přes celou šířku (telefon i na šířku, malá čtečka); širší zařízení (tablet)
      dostane dvě podložky spojené příčkou v jednom kuse – lehké, tisknou se naplocho a rozteč se zkrátí na tiskovou plochu.
      Otočný hranol je vždy vcelku (nejvýš AUTO_OTOCNY mm), rampa s nabíječkou zůstává plná. */
  const AUTO_CELA = 175, AUTO_OTOCNY = 150;
  function sirka(p) {
    const s = p.sirka, Wt = telefon(p).Wt, t = p.tisk;
    if (s.rezim !== 'auto') {
      const rez = p.druh === 'otocny' && s.rezim === 'dve' ? 'zadana' : s.rezim;
      return { rezim: rez, W: rez === 'zadana' ? s.W : Wt, podlozka: s.podlozka, pricka: rez === 'dve' && s.pricka, prickaH: s.prickaH, prickaD: s.prickaD, auto: false };
    }
    const naBoku = Math.floor(t.plochaZ - 2), zaklad = { podlozka: s.podlozka, pricka: false, prickaH: s.prickaH, prickaD: s.prickaD, auto: true };
    if (p.druh === 'otocny') { const W = Math.min(Wt, AUTO_OTOCNY, naBoku); return Object.assign(zaklad, W < Wt ? { rezim: 'zadana', W } : { rezim: 'cela', W: Wt }); }
    const plna = p.druh === 'rampa' && p.nabijecka.typ !== 'zadna';
    if (plna || (Wt <= AUTO_CELA && Wt <= naBoku)) { const W = Math.min(Wt, naBoku); return Object.assign(zaklad, W < Wt ? { rezim: 'zadana', W } : { rezim: 'cela', W: Wt }); }
    const W = Math.min(Wt, Math.floor((t.poloha === 'bok' ? t.plochaZ : t.plochaY) - 4));
    return Object.assign(zaklad, { rezim: 'dve', W, podlozka: Math.max(14, Math.min(32, Math.round(0.12 * W), Math.floor((W - 12) / 4))), pricka: true, prickaH: 5, prickaD: 10 });
  }

  /** Otočný klín: mnohoúhelník se 2n čely (tečný ke kružnici o poloměru R), dvojice protilehlých čel svírají úhel α_k. */
  function otocnyPolygon(uhly, roz) {
    const n = uhly.length, cela = [];
    for (let k = 0; k < n; k++) {
      const phi = -Math.PI / 2 + k * Math.PI / n, sg = k % 2 ? -1 : 1, d = Array.isArray(roz) ? roz[k] / 2 : roz;
      cela.push({ k, par: k, dole: true, u: phi, d });
      cela.push({ k: n + k, par: k, dole: false, u: phi + Math.PI + sg * rad(uhly[k]), d });
    }
    let poly = [[-1e4, -1e4], [1e4, -1e4], [1e4, 1e4], [-1e4, 1e4]];
    for (const c of cela) poly = orizni(poly, Math.cos(c.u), Math.sin(c.u), c.d);
    // hrany → čela (podle normály)
    const hrany = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
      if (l < 1e-6) continue;
      const nu = Math.atan2(-dx, dz);   // vnější normála (CCW obrys)
      let nej = null, ch = Infinity;
      for (const c of cela) { const d = Math.abs(Math.atan2(Math.sin(nu - c.u), Math.cos(nu - c.u))); if (d < ch) { ch = d; nej = c; } }
      hrany.push({ a, b, l, celo: nej.k, par: nej.par });
    }
    return { poly, cela, hrany };
  }
  /** Poloha otočného klínu ležícího na čele `dole` (index hrany) s telefonem na čele `nahore`. */
  function otocnyPoloha(op, iDole, iNahore, uhel, zDno) {
    const hd = op.hrany[iDole];
    const ex = hd.b[0] - hd.a[0], ez = hd.b[1] - hd.a[1], l = Math.hypot(ex, ez);
    const nu = Math.atan2(-ex / l, ez / l);
    const theta = -Math.PI / 2 - nu;
    let poly = otoc(op.poly, theta);
    let A = otoc([op.hrany[iNahore].a, op.hrany[iNahore].b], theta);
    // čelo telefonu musí stoupat dozadu (+x) – jinak zrcadlit (v 3D otočení o 180° kolem svislice)
    let flip = false;
    const [P1, P2] = A[0][0] < A[1][0] ? A : [A[1], A[0]];
    if (P2[1] < P1[1]) { flip = true; poly = poly.map(([x, z]) => [-x, z]); A = A.map(([x, z]) => [-x, z]); }
    const minX = Math.min(...poly.map(q => q[0])), minZ = Math.min(...poly.map(q => q[1]));
    const dx = -minX, dz = zDno - minZ;
    poly = poly.map(([x, z]) => [x + dx, z + dz]);
    A = A.map(([x, z]) => [x + dx, z + dz]).sort((a, b) => a[0] - b[0]);
    const a = rad(uhel), sa = Math.sin(a), ta = Math.tan(a);
    const [Aa, Bb] = A;
    const xp = Aa[0] - Aa[1] / ta;
    const dno = poly.filter(q => q[1] < zDno + 1e-6).map(q => q[0]);
    const b0 = Math.min(...dno), b1 = Math.max(...dno);
    const prekryv = Math.min(Bb[0] + Bb[1] * ta, b1) - Math.max(Aa[0] + Aa[1] * ta, b0);
    return { theta, flip, dx, dz, poly, A: Aa, B: Bb, pivot: xp, s0: Aa[1] / sa, s1: Bb[1] / sa, vyska: Bb[1], polozit: -xp, dno: [b0, b1], prekryv, delkaCela: op.hrany[iNahore].l, delkaDna: hd.l };
  }

  /** Proč zařízení na stěně (úseku vlastního profilu) neleží – věta pro Kontrolu. */
  function textZamitnuti(z, L) {
    // celé věty v jedné šabloně (překlad neumí vnořené ani prázdné parametry); „z druhé strany“ jede s číslem úseku
    const uhel = fmt(z.uhel, 1), usek = z.usek + (z.flip ? ', z druhé strany' : ''), delka = fmt(L, 0);
    if (z.duvod === 'preklopi') return `Stěna ${uhel}° (úsek ${usek}): zařízení by se na ní překlopilo dozadu – opora končí před jeho těžištěm. Prodlužte ji.`;
    if (z.duvod === 'nedosahne') {
      return Number.isFinite(z.s0) ? `Stěna ${uhel}° (úsek ${usek}): zařízení dlouhé ${delka} mm na ni ze stolu nedosáhne (stěna začíná ${fmt(z.s0, 0)} mm od jeho spodní hrany).`
        : `Stěna ${uhel}° (úsek ${usek}): zařízení dlouhé ${delka} mm na ni ze stolu nedosáhne.`;
    }
    return `Stěna ${uhel}° (úsek ${usek}): zařízení na ni nedolehne – dřív se opře o jinou část profilu.`;
  }
  /** Vše odvozené z parametrů (bez manifoldu): profil, polohy telefonu, prvky. o.chyba = zadání nejde postavit. */
  function odvozene(p) {
    const tf = telefon(p), g = p.geom, L = tf.L;
    const o = { druh: p.druh, L, Wt: tf.Wt, T: tf.T, m: tf.m, poloha: poloha(p), konfig: [], kapsy: [], kameraOpora: [], chyba: '', info: [] };
    // šířka a podložky
    const sir = o.sir = sirka(p), rez = sir.rezim;
    if (rez === 'dve') {
      const w = sir.podlozka;
      o.W = sir.W; o.pady = [[-sir.W / 2, -sir.W / 2 + w], [sir.W / 2 - w, sir.W / 2]];
      o.pricka = sir.pricka;
    } else {
      o.W = sir.W;
      o.pady = [[-o.W / 2, o.W / 2]];
      o.pricka = false;
    }
    o.rezim = rez;
    // nožičky zvednou díl – profil začíná nad stolem
    const noz = p.druh !== 'otocny' && p.protiskluz.nozicky > 0;
    o.zDno = noz ? Math.max(0, p.protiskluz.nT - p.protiskluz.nH) : 0;
    o.noz = noz;
    const tpu = (p.druh === 'klinek' || p.druh === 'rampa') && p.protiskluz.povrch === 'tpu';
    o.dTop = tpu ? 0.3 : 0;   // TPU vložka vyčnívá 0,3 mm nad tištěnou plochu – plocha se o to sníží
    const zD = o.zDno;

    if (p.druh === 'klinek') {
      const s1 = g.zarazka ? L : L * g.podepreni / 100;
      let a = rad(g.uhel);
      if (g.zadani === 'vyska') {
        if (g.vyska >= s1) { o.chyba = `Výška ${fmt(g.vyska)} mm je větší, než dovolí délka telefonu po místo podepření (${fmt(s1, 0)} mm).`; o.chybaPole = ['geom.vyska', 'geom.podepreni']; return o; }
        a = Math.asin(g.vyska / s1);
      }
      const ca = Math.cos(a), sa = Math.sin(a), ta = Math.tan(a);
      o.alfa = a; o.uhel = deg(a);
      const pod = o.dTop / ca;   // snížení horní plochy pod TPU
      const top = x => x * ta - pod;
      const lipT = g.zarazka ? g.zarT : 0, vz = 0.8;
      const xE = g.zarazka ? (s1 + vz) * ca : s1 * ca;   // konec kontaktu (u zadní hrany i s mezerou)
      let x0 = xE - (g.hloubka - lipT);
      o.zkraceno = false;
      if (top(x0) < zD + g.hmin) { x0 = (zD + g.hmin + pod) / ta; o.zkraceno = true; }
      if (x0 > xE - 4) { o.chyba = `Klínek je příliš krátký – na plochu pod telefonem zbývá ${fmt(Math.max(0, xE - x0), 1)} mm. Zvětšete hloubku, úhel nebo podepření.`; o.chybaPole = ['geom.hloubka', 'geom.hmin', 'geom.uhel']; return o; }
      const E = [xE, top(xE)], h0 = top(x0);
      let Pr, horni;
      if (g.zarazka) {
        const P2 = [E[0] - g.zarH * sa, E[1] + g.zarH * ca], xb = E[0] + lipT;
        Pr = [[x0, zD], [xb, zD], [xb, P2[1]], P2, E, [x0, h0]];
        horni = [[x0, h0], E, P2, [xb, P2[1]]];
        o.lip = { E, P2, xb };
      } else {
        Pr = [[x0, zD], [xE, zD], E, [x0, h0]];
        horni = [[x0, h0], E];
      }
      o.P = Pr; o.horni = horni;
      o.x0 = x0; o.x1 = Pr[1][0]; o.h0 = h0; o.h1 = g.zarazka ? o.lip.P2[1] : E[1];
      o.vyska = Math.max(...Pr.map(q => q[1])); o.hloubka = o.x1 - x0;
      o.kontakt = { s0: (x0 / ca), s1: Math.min(s1, xE / ca), xa: x0, xb: xE };
      o.konfig.push({ uhel: o.uhel, alfa: a, pivot: 0, s0: o.kontakt.s0, s1: o.kontakt.s1, vyska: E[1] + pod, polozit: x0, kontaktX: [x0, xE], opora: g.zarazka ? 'hrana' : 'plocha' });
      o.hMin = h0 - zD;
    } else if (p.druh === 'rampa') {
      const uhl = p.kabel.konektor === 'uhlovy';
      const stopT = uhl ? Math.max(g.stopT, p.kabel.uhlL + p.kabel.d + 2 * p.kabel.vule + 2.5) : g.stopT;
      let Lr = g.rampaCela ? L : g.delkaRampy, a = rad(g.uhel);
      const dh = g.vyska - g.podRampou - zD;
      for (let kolo = 0; kolo < 4; kolo++) {
        if (g.zadani === 'vyska') {
          if (dh <= 0 || dh >= Lr) { o.chyba = `Výšku ${fmt(g.vyska)} mm nelze s rampou dlouhou ${fmt(Lr)} mm a podstavou ${fmt(g.podRampou)} mm dosáhnout.`; o.chybaPole = ['geom.vyska', 'geom.delkaRampy']; return o; }
          a = Math.asin(dh / Lr);
        }
        // rampa „přes celou délku“ delší než tisková plocha (tablet) se sama zkrátí – zařízení pak přečnívá
        const vejde = (p.tisk.plochaX - 1 - (g.stopH + o.dTop) * Math.sin(a) - stopT * Math.cos(a)) / Math.cos(a);
        if (!g.rampaCela || vejde >= Lr - 1e-9 || vejde < 20) break;
        Lr = Math.floor(vejde); o.rampaZkracena = true;
      }
      const ca = Math.cos(a), sa = Math.sin(a), n = [-sa, ca], t = [ca, sa];
      o.alfa = a; o.uhel = deg(a);
      o.stopT = stopT; o.stopTZvetseno = stopT > g.stopT + 1e-9;
      const zb = zD + g.podRampou;
      const Cp = [g.stopH * sa + stopT * ca, zb];        // roh zarážky – sem dosedne spodní hrana telefonu (rovina telefonu)
      const C = [Cp[0] - o.dTop * n[0], Cp[1] - o.dTop * n[1]];   // tištěná plocha (pod TPU o 0,3 níž)
      const S1 = [C[0] + (g.stopH + o.dTop) * n[0], C[1] + (g.stopH + o.dTop) * n[1]];
      const F = [S1[0] - stopT * t[0], S1[1] - stopT * t[1]];
      if (F[1] < zD + 1.2) { o.chyba = `Čelo zarážky vpředu by mělo jen ${fmt(F[1] - zD, 1)} mm – zvyšte podstavu pod rampou nebo zmenšete tloušťku zarážky.`; o.chybaPole = ['geom.podRampou', 'geom.stopT']; return o; }
      const B = [C[0] + Lr * t[0], C[1] + Lr * t[1]];
      const F0 = [F[0], zD];
      o.P = [[F[0], zD], [B[0], zD], B, C, S1, F];
      void F0;
      o.horni = [F, S1, C, B];
      o.C = C; o.Cp = Cp; o.S1 = S1; o.F = F; o.B = B; o.Lr = Lr; o.zb = zb;
      o.x0 = F[0]; o.x1 = B[0]; o.vyska = B[1]; o.hloubka = B[0] - F[0];
      o.t = t; o.n = n;
      const s1 = Math.min(L, Lr);
      o.kontakt = { s0: 0, s1 };
      o.konfig.push({ uhel: o.uhel, alfa: a, pivot: null, s0: 0, s1, vyska: B[1], polozit: 0, opora: 'rampa', C: Cp });
      o.hMin = Math.min(F[1], zb) - zD;
    } else if (p.druh === 'stupne') {
      const uh = seznamUhlu(g.stupne);
      if (uh.length < 2 || uh.length > 5 || uh.some(x => !Number.isFinite(x) || x < 3 || x > 50)) {
        o.chyba = 'Stupně: zadejte 2 až 5 úhlů mezi 3° a 50° oddělených středníkem (např. 10; 15; 20).'; o.chybaPole = ['geom.stupne']; return o;
      }
      const D = g.stupenD, st = [];
      for (let i = 0; i < uh.length; i++) {
        const a = rad(uh[i]), b = D * (i + 1), hB = zD + L * Math.sin(a) - zD;   // horní hrana telefonu (záda) dosedne v x = b
        void hB;
        const H = L * Math.sin(a);   // výška opory nad stolem (telefon stojí spodní hranou na stole)
        st.push({ uhel: uh[i], alfa: a, a: D * i, b, hB: H, hA: H - D * Math.tan(a), pivot: b - L * Math.cos(a) });
      }
      o.stupne = st;
      // kontrola stupňů: čelo, výšky stupňů (zarážka horní hrany), srážka s nižšími stupni
      o.stupneVady = [];
      if (st[0].hA < zD + g.hmin) o.stupneVady.push({ druh: 'celo', i: 0, h: st[0].hA - zD });
      for (let i = 1; i < st.length; i++) {
        const r = st[i].hA - st[i - 1].hB;
        st[i].stupen = r;
        if (r < g.stupenR - 1e-9) o.stupneVady.push({ druh: 'stupen', i, r });
      }
      for (let i = 0; i < st.length; i++) {
        const ta = Math.tan(st[i].alfa), rov = x => st[i].hB - (st[i].b - x) * ta;
        for (let j = 0; j < i; j++) {
          const pre = Math.max(st[j].hA - rov(st[j].a), st[j].hB - rov(st[j].b));
          if (pre > -0.3) o.stupneVady.push({ druh: 'srazka', i, j, pre });
        }
      }
      const last = st[st.length - 1], hLip = last.hB + g.stupenR, xb = last.b + g.zarT;
      const Pr = [[0, zD], [xb, zD], [xb, hLip], [last.b, hLip]];
      for (let i = st.length - 1; i >= 0; i--) {
        Pr.push([st[i].b, st[i].hB], [st[i].a, st[i].hA]);
        if (i > 0) Pr.push([st[i].a, st[i - 1].hB]);
      }
      // stupně se srážkou nebo zápornou výškou se postaví i tak (kontrola je ohlásí), obrys čistíme od opakovaných bodů
      o.P = Pr.filter((q, i) => i === 0 || Math.hypot(q[0] - Pr[i - 1][0], q[1] - Pr[i - 1][1]) > 1e-6);
      if (st[0].hA <= zD + 0.4) { o.chyba = `První stupeň by vpředu neměl žádnou výšku (${fmt(st[0].hA - zD, 1)} mm) – zmenšete hloubku stupně nebo zvětšete nejmenší úhel.`; o.chybaPole = ['geom.stupenD', 'geom.stupne']; return o; }
      o.horni = o.P.slice(2).concat([]).reverse();
      o.x0 = 0; o.x1 = xb; o.vyska = hLip; o.hloubka = xb; o.lipStupne = { xb, hLip };
      for (const s of st) o.konfig.push({ uhel: s.uhel, alfa: s.alfa, pivot: s.pivot, s0: (s.a - s.pivot) / Math.cos(s.alfa), s1: L, vyska: s.hB, polozit: -s.pivot, kontaktX: [s.a, s.b], opora: 'stupen' });
      o.alfa = st[0].alfa; o.uhel = st[0].uhel;
      o.hMin = st[0].hA - zD;
    } else if (p.druh === 'vlastni') {
      const vp = vlastniProfil(p, zD);
      o.useky = vp.useky; o.V = vp.V; o.profilAuto = !!vp.auto;
      if (vp.chyba) { o.chyba = vp.chyba; o.chybaPole = vp.chybaPole; return o; }
      o.P = vp.P; o.us = vp.us; o.profilZkracen = vp.zkraceno; o.horni = null;
      o.x0 = 0; o.x1 = vp.V[vp.V.length - 1][0]; o.vyska = Math.max(...vp.P.map(q => q[1])); o.hloubka = o.x1;
      // polohy zepředu a z druhé strany (díl otočený o 180° kolem svislice: x → x0 + x1 − x)
      const m = vp.P.length, dx = o.x0 + o.x1;
      const r1 = polohyNaProfilu(vp.P, vp.us, L, tf.T);
      const r2 = polohyNaProfilu(vp.P.map(q => [dx - q[0], q[1]]).reverse(), vp.us.map((_, j) => vp.us[((m - 2 - j) % m + m) % m]), L, tf.T);
      for (const c of r2.konfig) Object.assign(c, { theta: 0, flip: true, dx, dz: 0 });
      const vse = r1.konfig.concat(r2.konfig).sort((a, b) => (a.flip ? 1 : 0) - (b.flip ? 1 : 0) || a.uhel - b.uhel);
      o.polohVse = vse.length; o.konfig = vse.slice(0, MAX_POLOH);
      // krátké stěny (vršek zarážky, čelo) se nehlásí – na těch zařízení ležet nemá
      o.zamitnute = r1.zamitnute.concat(r2.zamitnute.map(z => Object.assign(z, { flip: true }))).filter(z => vp.useky[z.usek - 1].d >= 10).sort((a, b) => a.usek - b.usek);
      if (!o.konfig.length) {
        const z = o.zamitnute[0];
        const proc = z ? textZamitnuti(z, L) : `Potřebuje stěnu se sklonem ${UHEL_MIN}–${UHEL_MAX}°, o kterou se ze stolu opře až za svou polovinou.`;
        o.chyba = `Na tomto profilu zařízení nikde nedrží. ${proc}`;
        o.chybaPole = ['geom.profil']; return o;
      }
      o.alfa = o.konfig[0].alfa; o.uhel = o.konfig[0].uhel;
      let hm = Infinity;
      for (let x = Math.min(1.5, o.x1 / 2); x <= o.x1 - 1.5; x += 1) hm = Math.min(hm, horniZ(vp.P, x) - zD);
      o.hMin = Number.isFinite(hm) ? Math.max(0, hm) : 0;
    } else {   // otočný
      const uh = seznamUhlu(g.uhly);
      if (uh.length < 2 || uh.length > 4 || uh.some(x => !Number.isFinite(x) || x < 3 || x > 40)) {
        o.chyba = 'Otočný klín: zadejte 2 až 4 úhly mezi 3° a 40° oddělené středníkem (např. 8; 15; 22).'; o.chybaPole = ['geom.uhly']; return o;
      }
      // rozestup každé dvojice čel tak, aby horní konec opory byl ve výšce Hk: telefon musí ležet na čele
      // (dotyk začne před koncem telefonu) a opora musí sahat za těžiště (aspoň 56 % délky); výšky co nejpodobnější
      const lo = uh.map(u => 0.66 * L * Math.sin(rad(u))), hi = uh.map(u => (L - 14) * Math.sin(rad(u)));
      const Hc = g.velikost > 0 ? g.velikost : Math.max(...lo);
      const Hk = uh.map((u, k) => Math.max(lo[k], Math.min(Hc, hi[k])));
      let roz = Hk.slice(), op = null, zanik = false;
      const dvojice = (q, k) => [q.hrany.findIndex(h => h.celo === k), q.hrany.findIndex(h => h.celo === uh.length + k)];
      for (let it = 0; it < 80; it++) {
        op = otocnyPolygon(uh, roz);
        zanik = uh.some((_, k) => dvojice(op, k).some(i => i < 0));
        if (zanik) {   // čelo zaniklo – rozestupy přiblížit k průměru (hranol bude pravidelnější, kontrola ohlásí úhly mimo meze)
          const pr = roz.reduce((x, y) => x + y, 0) / roz.length;
          roz = roz.map(d => d * 0.85 + pr * 0.15);
          continue;
        }
        let zmena = 0;
        roz = roz.map((d, k) => {
          const [a, b] = dvojice(op, k);
          const v = Math.min(otocnyPoloha(op, a, b, uh[k], 0).vyska, otocnyPoloha(op, b, a, uh[k], 0).vyska), dd = (Hk[k] - v) * 0.8;
          zmena = Math.max(zmena, Math.abs(dd));
          return Math.max(4, d + dd);
        });
        if (zmena < 0.01) break;
      }
      op = otocnyPolygon(uh, roz);
      zanik = uh.some((_, k) => dvojice(op, k).some(i => i < 0));
      if (zanik) { o.chyba = 'Úhly jsou příliš rozdílné nebo velké – některé čelo hranolu zaniklo. Zmenšete rozdíl úhlů nebo použijte méně úhlů.'; o.chybaPole = ['geom.uhly', 'geom.velikost']; return o; }
      const R = Math.min(...roz) / 2;
      const dvojice2 = k => dvojice(op, k);
      o.R = R; o.op = op; o.P = op.poly; o.uhly = uh;
      o.horni = null;
      const konf = [];
      uh.forEach((u, k) => {
        const [a, b] = dvojice2(k);
        const v1 = otocnyPoloha(op, a, b, u, 0), v2 = otocnyPoloha(op, b, a, u, 0);
        const ok = v => v.prekryv >= 1.5 && Math.min(v.s1, L) >= 0.52 * L && v.s0 <= L - 8;
        v1.dole = a; v1.nahore = b; v2.dole = b; v2.nahore = a;
        v1.platna = ok(v1); v2.platna = ok(v2);
        const lepsi = (v1.platna && !v2.platna) || (v1.platna === v2.platna && v1.prekryv >= v2.prekryv) ? v1 : v2;
        konf.push(Object.assign(lepsi, { uhel: u, alfa: rad(u), opora: 'plocha', druha: lepsi === v1 ? v2 : v1 }));
      });
      o.konfig = konf;
      o.alfa = rad(uh[0]); o.uhel = uh[0];
      const xs = op.poly.map(q => q[0]), zs = op.poly.map(q => q[1]);
      o.x0 = Math.min(...xs); o.x1 = Math.max(...xs); o.vyska = Math.max(...zs) - Math.min(...zs); o.hloubka = o.x1 - o.x0;
      o.hMin = 2 * R; o.roz = roz;
    }

    // automatická příčka roste s dílem: vysoké stupně pod tabletem nesmí držet jen proužek u země
    if (sir.auto && o.pricka) {
      sir.prickaH = Math.max(5, Math.min(24, Math.round(0.2 * o.vyska)));
      sir.prickaD = Math.max(8, Math.min(14, Math.round(0.3 * o.hloubka)));
    }
    /* ----- fotoaparát: kde fotomodul leží na opoře → kapsa (pro každou polohu telefonu) ----- */
    o.kamera = kamera(p);
    o.kapsy = []; o.kameraOpora = [];
    if (o.kamera) {
      const km = o.kamera, vl = p.kamera.vule, d = km.h + p.kamera.vuleH;
      const yOk = o.pady.some(([a, b]) => km.y1 + vl > a && km.y0 - vl < b);
      const konfs = p.druh === 'otocny'
        ? o.konfig.flatMap(c => [c].concat(c.druha && c.druha.platna ? [Object.assign(c.druha, { uhel: c.uhel, alfa: c.alfa, opora: 'plocha' })] : []))
        : o.konfig;
      for (const c of konfs) {
        if (!(yOk && km.s1 + vl > c.s0 && km.s0 - vl < Math.min(c.s1, L))) continue;
        o.kameraOpora.push(c);
        if (p.kamera.reseni === 'kapsa') o.kapsy.push({ c, O: c.C ? [c.C[0], c.C[1]] : [c.pivot, 0], alfa: c.alfa, uhel: c.uhel, s0: km.s0 - vl, s1: km.s1 + vl, y0: km.y0 - vl, y1: km.y1 + vl, d });
      }
    }
    // výřez na prst po stranách rampy (telefon leží celou plochou – bez výřezu se špatně bere); jen když telefon nepřečnívá do stran
    o.prst = null;
    if (p.druh === 'rampa' && g.prst && o.W >= o.Wt - 4) {
      const R = g.prstR, sMax = Math.min(o.Lr, L) - R - 2, sc = Math.min(sMax, Math.max(R + 2, L * g.prstPoloha / 100));
      if (sMax >= R + 2) o.prst = { s: sc, R, hl: g.prstHl };
    }
    // zarážka rampy jen v rozích – střed volný pro konektor, reproduktor a mikrofon
    o.rohy = null;
    if (p.druh === 'rampa' && g.zarazkaTvar === 'rohy' && o.rezim !== 'dve' && o.W - 2 * g.zarazkaRoh >= 6) o.rohy = { y0: -o.W / 2 + g.zarazkaRoh, y1: o.W / 2 - g.zarazkaRoh };

    /* ----- prvky ----- */
    const k = p.kabel, x0 = o.x0, x1 = o.x1;
    o.kabel = null;
    if (p.druh !== 'otocny') {
      const r = k.d / 2 + k.vule;
      const kab = { r, y: k.posun, zacvak: k.zacvak, usti: Math.max(0.8, k.d - k.presahZacvaku), lem: 1.2 };
      kab.h = k.zacvak ? 2 * r + kab.lem : 2 * r;   // výška drážky nad dnem
      if (k.drazka === 'podelna') kab.podelna = true;
      if (k.drazka === 'pricna') { kab.pricna = true; kab.x = x0 + 2 + (x1 - x0 - 4) * k.polohaPricne / 100; }
      if (k.spona) kab.spona = { x: x1, w: 8, t: 1.8 };
      if (p.druh === 'rampa' && k.konektor !== 'zadny') {
        const kon = k.typ !== 'vlastni' ? KONEKTORY[k.typ] : { konW: k.konW, konT: k.konT, konL: k.konL, uhlL: k.uhlL };
        kab.kon = { druh: k.konektor, w: kon.konW + 2 * k.vule, tl: kon.konT + 2 * k.vule, delka: k.konektor === 'uhlovy' ? kon.uhlL : kon.konL, nb: o.T / 2 - kon.konT / 2 - k.vule, strana: k.strana === 'vlevo' ? -1 : 1 };
      }
      if (kab.podelna || kab.pricna || kab.spona || kab.kon) o.kabel = kab;
    }
    // bezdrátová nabíječka (jen rampa)
    o.nab = null;
    if (p.druh === 'rampa' && p.nabijecka.typ !== 'zadna') {
      const nb = p.nabijecka, s = nb.s > 0 ? nb.s : L / 2;
      const hl = nb.tl - nb.vycnivani + o.dTop;
      o.nab = { typ: nb.typ, s, R: nb.D / 2 + 0.3, Rv: nb.typ === 'kruzek' ? nb.Dvnitr / 2 - 0.3 : 0, hl, kabel: nb.typ === 'puk' && nb.kabel, rk: nb.kabelD / 2 + 0.3 };
      // nejnižší bod dna kapsy nad stolem
      const ca = Math.cos(o.alfa), sa = Math.sin(o.alfa);
      const zs = o.C[1] + s * sa - hl * ca;
      o.nab.zDna = zs - o.nab.R * sa;
    }
    // nožičky (spodní plocha)
    o.nozicky = [];
    if (noz) {
      const n = p.protiskluz.nozicky, rN = p.protiskluz.nD / 2 + 0.25, m = rN + 2.5;
      for (const [ya, yb] of o.pady) {
        const xs = [x0 + m, x1 - m], ys = o.pady.length > 1 ? [(ya + yb) / 2] : [ya + m, yb - m];
        const body = [];
        if (o.pady.length > 1) { body.push([xs[0], ys[0]], [xs[1], ys[0]]); }
        else if (n === 1) body.push([(xs[0] + xs[1]) / 2, 0]);
        else if (n === 2) body.push([(xs[0] + xs[1]) / 2, ys[0]], [(xs[0] + xs[1]) / 2, ys[1]]);
        else if (n === 3) body.push([xs[1], ys[0]], [xs[1], ys[1]], [xs[0], (ys[0] + ys[1]) / 2]);
        else body.push([xs[0], ys[0]], [xs[1], ys[0]], [xs[0], ys[1]], [xs[1], ys[1]]);
        for (const b of body) o.nozicky.push({ x: b[0], y: b[1], r: rN });
      }
      o.nozR = rN;
    }
    // TPU vložka v horní ploše (klínek, rampa)
    o.tpu = null;
    if (tpu) {
      const m = 3, ca = Math.cos(o.alfa);
      const sA = p.druh === 'rampa' ? 1.5 : (o.kontakt.xa / ca) + m, sB = p.druh === 'rampa' ? Math.min(o.kontakt.s1, o.Lr) - m : o.kontakt.s1 - m;
      // vložka má otvor nad kapsou fotoaparátu (jinak by ji fotomodul zatlačil do kapsy)
      const kap = o.kapsy[0], otvor = !!(kap && kap.s1 > sA && kap.s0 < sB);
      o.tpu = { sA, sB, m, hl: p.protiskluz.tpuTl - 0.3, tl: p.protiskluz.tpuTl, vule: p.protiskluz.tpuVule, otvor };
    }
    // text na boku (+Y) – štítek v plné zóně
    o.text = null;
    if (p.text.pouzit && p.druh !== 'otocny' && p.druh !== 'stupne') {
      const obsah = (p.text.obsah || '').trim() || `${fmt(o.uhel, o.uhel % 1 > 0.05 ? 1 : 0)}°`;
      o.text = { obsah, h: p.text.vyska };
    }
    o.stitky = p.text.pouzit && (p.druh === 'otocny' || p.druh === 'stupne');
    return o;
  }

  /* ---------------- kontroly zadání ---------------- */
  function kontroly(p) {
    const H = [], o = odvozene(p), g = p.geom;
    const pridej = (uroven, pole, text, extra) => H.push(Object.assign({ uroven, pole: Array.isArray(pole) ? pole : [pole], text }, extra || {}));
    if (o.chyba) { pridej('chyba', o.chybaPole || [], o.chyba); return H; }
    const L = o.L;
    if (p.druh === 'klinek') {
      if (o.zkraceno) pridej('info', ['geom.hloubka', 'geom.hmin'], `Klínek začíná ${fmt(o.x0, 0)} mm od spodní hrany telefonu – vpředu je zkrácený na výšku čela ${fmt(g.hmin, 1)} mm.`);
      const kl = o.kontakt.s1 - o.kontakt.s0;
      if (kl < 10) pridej('varovani', ['geom.hloubka'], `Telefon se klínku dotýká jen na ${fmt(kl, 1)} mm – podepření je skoro na hraně. Zvětšete hloubku klínku.`, { navrhy: [{ text: 'hloubka 30 mm', zmeny: { 'geom.hloubka': Math.max(g.hloubka, 30) } }] });
      if (g.zarazka && g.zarH > o.T) pridej('varovani', ['geom.zarH'], `Zadní hrana ${fmt(g.zarH, 1)} mm je vyšší než telefon (${fmt(o.T, 1)} mm) – zakryje okraj displeje.`);
    }
    if (p.druh === 'rampa') {
      if (g.stopH > o.T - 0.8) pridej('varovani', ['geom.stopH'], `Zarážka ${fmt(g.stopH, 1)} mm je skoro tak vysoká jako telefon s obalem (${fmt(o.T, 1)} mm) – zakryje spodní okraj displeje.`, { navrhy: [{ text: '', zmeny: { 'geom.stopH': Math.round(o.T * 0.55 * 2) / 2 } }] });
      if (g.stopH < 0.35 * o.T) pridej('varovani', ['geom.stopH'], `Zarážka ${fmt(g.stopH, 1)} mm je nízká proti tloušťce telefonu ${fmt(o.T, 1)} mm – telefon ji může přeskočit.`, { navrhy: [{ text: '', zmeny: { 'geom.stopH': Math.round(o.T * 0.55 * 2) / 2 } }] });
      if (o.Lr > L + 15) pridej('info', ['geom.delkaRampy'], `Rampa je o ${fmt(o.Lr - L, 0)} mm delší než telefon.`);
      if (o.rampaZkracena) pridej('info', ['geom.rampaCela', 'tisk.plochaX'], `Rampa je zkrácená na ${fmt(o.Lr, 0)} mm, aby se vešla na tiskárnu – zařízení přečnívá ${fmt(L - o.Lr, 0)} mm.`);
      if (o.stopTZvetseno) pridej('info', ['geom.stopT'], `Zarážka je kvůli úhlovému konektoru zesílená na ${fmt(o.stopT, 1)} mm.`);
    }
    if (p.druh === 'stupne') {
      for (const v of o.stupneVady) {
        if (v.druh === 'celo') pridej('chyba', ['geom.stupenD', 'geom.hmin'], `První stupeň má vpředu jen ${fmt(v.h, 1)} mm (nejméně ${fmt(g.hmin, 1)}). Zmenšete hloubku stupně.`);
        if (v.druh === 'stupen') pridej('chyba', ['geom.stupne', 'geom.stupenD'], `Stupeň ${v.i + 1} je nad předchozím jen ${fmt(v.r, 1)} mm (nejméně ${fmt(g.stupenR, 1)}) – horní hrana telefonu by ho přejela. Zvětšete rozdíl úhlů nebo zmenšete hloubku stupně.`);
        if (v.druh === 'srazka') pridej('chyba', ['geom.stupne', 'geom.stupenD'], `Telefon na stupni ${v.i + 1} by narazil na stupeň ${v.j + 1}. Seřaďte úhly od nejmenšího nebo zmenšete hloubku stupně.`,
          { navrhy: [{ text: 'seřadit úhly vzestupně', zmeny: { 'geom.stupne': textUhlu(seznamUhlu(g.stupne).sort((a, b) => a - b)) } }] });
      }
      const uh = seznamUhlu(g.stupne);
      if (uh.some((x, i) => i && Math.abs(x - uh[i - 1]) < 2)) pridej('varovani', ['geom.stupne'], 'Dva sousední úhly se liší méně než o 2° – stupně téměř splývají.');
    }
    if (p.druh === 'otocny') {
      for (const c of o.konfig) {
        if (c.prekryv < 1.5) pridej('varovani', ['geom.uhly', 'geom.velikost'], `Úhel ${fmt(c.uhel, 0)}°: tlak telefonu míří mimo spodní čelo – hranol se může převalit. Zmenšete úhel nebo použijte méně úhlů.`);
        if (c.s0 > L - 8) pridej('chyba', ['geom.velikost', 'geom.podepreni'], `Úhel ${fmt(c.uhel, 0)}°: čelo je na telefon příliš vysoko (dotyk by začínal ${fmt(c.s0, 0)} mm od spodní hrany, telefon má ${fmt(L, 0)} mm).`,
          { navrhy: [{ text: 'velikost automaticky', zmeny: { 'geom.velikost': 0 } }] });
        if (Math.min(c.s1, L) < 0.5 * L) pridej('chyba', ['geom.velikost', 'geom.podepreni'], `Úhel ${fmt(c.uhel, 0)}°: hranol podepře telefon jen do ${fmt(c.s1 / L * 100, 0)} % délky – těžiště je za oporou, telefon se překlopí dozadu. Zvětšete hranol.`,
          { navrhy: [{ text: 'velikost automaticky', zmeny: { 'geom.velikost': 0 } }] });
        if (c.delkaCela < 8) pridej('varovani', ['geom.uhly', 'geom.velikost'], `Čelo pro úhel ${fmt(c.uhel, 0)}° je dlouhé jen ${fmt(c.delkaCela, 1)} mm – telefon leží skoro na hraně.`);
      }
      if (p.sirka.rezim === 'dve') pridej('info', ['sirka.rezim'], 'Otočný klín se dělá vcelku – dvě podložky se u něj nepoužijí.');
    }
    if (p.druh === 'vlastni') {
      if (o.profilAuto) pridej('info', ['geom.profil'], 'Profil je zatím klínek odvozený ze zařízení – upravte úseky v tabulce nebo táhněte body v náčrtu.');
      if (o.profilZkracen) pridej('info', ['geom.profil'], 'Poslední úsek profilu končí na základně – zbytek pod ní se nepoužije.');
      for (const z of o.zamitnute) pridej('info', ['geom.profil'], textZamitnuti(z, L));
      if (o.polohVse > o.konfig.length) pridej('info', ['geom.profil'], `Profil dává ${o.polohVse} poloh zařízení – ukazuje se prvních ${o.konfig.length}.`);
    }
    // fotoaparát
    const km = p.kamera;
    if (o.kameraOpora.length && km.reseni === 'zadne' && km.h > 0.2) {
      pridej('varovani', ['kamera.reseni', 'kamera.h'], `Fotoaparát vyčnívá ${fmt(km.h, 1)} mm a leží na opoře${o.kameraOpora.length > 1 || p.druh === 'otocny' || p.druh === 'stupne' ? ` (${o.kameraOpora.map(c => fmt(c.uhel, 0) + '°').join(', ')})` : ''} – telefon se bude kolébat a úhel nebude sedět.`,
        { navrhy: [{ text: 'kapsa v opoře', zmeny: { 'kamera.reseni': 'kapsa' } }] });
    }
    if (o.kapsy.length) {
      const k0 = o.kapsy[0];
      pridej('info', ['kamera.reseni'], `Kapsa pro fotoaparát ${fmt(k0.s1 - k0.s0, 0)} × ${fmt(k0.y1 - k0.y0, 0)} mm, hloubka ${fmt(k0.d, 1)} mm${o.kapsy.length > 1 ? ` – ${o.kapsy.length}× (pro každý úhel)` : ''}.`);
      if (p.druh === 'klinek' || p.druh === 'rampa') {
        const sa = Math.sin(o.alfa), ca = Math.cos(o.alfa), sLo = Math.max(k0.s0, p.druh === 'rampa' ? 0 : o.kontakt.s0);
        const dno = k0.O[1] + sLo * sa - k0.d * ca - o.zDno - (o.noz ? p.protiskluz.nH : 0);
        if (dno < 1.2) pridej('chyba', ['kamera.vuleH', 'geom.podRampou', 'geom.hmin'], `Pod kapsou fotoaparátu by zbylo jen ${fmt(Math.max(0, dno), 1)} mm materiálu.`,
          { navrhy: p.druh === 'rampa' ? [{ text: '', zmeny: { 'geom.podRampou': Math.ceil(g.podRampou + 1.5 - dno) } }] : [{ text: '', zmeny: { 'geom.hmin': Math.ceil(g.hmin + 1.5 - dno) } }] });
      }
      if (o.tpu && o.tpu.otvor) pridej('info', ['protiskluz.povrch'], 'TPU vložka má otvor nad kapsou fotoaparátu.');
    }
    if (km.h > 0.05 && o.kamera && !o.pady.some(([a, b]) => o.kamera.y1 > a && o.kamera.y0 < b) && p.druh !== 'otocny') pridej('info', ['kamera.v'], 'Fotoaparát je mimo šířku dílu – kapsa není potřeba.');
    // výřez na prst
    if (o.prst) {
      const sa = Math.sin(o.alfa), ca = Math.cos(o.alfa), pr = o.prst;
      const dno = o.Cp[1] + (pr.s - pr.R) * sa - pr.hl * ca - o.zDno - (o.noz ? p.protiskluz.nH : 0);
      if (dno < 1.2) pridej('chyba', ['geom.prstHl', 'geom.prstPoloha'], `Pod výřezem na prst by zbylo jen ${fmt(Math.max(0, dno), 1)} mm materiálu – posuňte ho dozadu nebo změlčete.`,
        { navrhy: [{ text: '', zmeny: { 'geom.prstHl': Math.max(2, Math.floor((pr.hl - (1.5 - dno) / ca) * 2) / 2) } }, { text: 'bez výřezu', zmeny: { 'geom.prst': false } }] });
      const km2 = o.kamera, vl = p.kamera.vule;
      if (km2 && km2.s1 + vl > pr.s - pr.R && km2.s0 - vl < pr.s + pr.R && (km2.y0 < -o.W / 2 + pr.R || km2.y1 > o.W / 2 - pr.R)) pridej('info', ['geom.prstPoloha'], 'Výřez na prst zasahuje do kapsy fotoaparátu.');
    } else if (p.druh === 'rampa' && g.prst && o.W < o.Wt - 4) pridej('info', ['geom.prst'], 'Telefon přečnívá rampu do stran – výřez na prst není potřeba.');
    // zarážka v rozích
    if (p.druh === 'rampa' && g.zarazkaTvar === 'rohy') {
      if (!o.rohy) pridej('varovani', ['geom.zarazkaRoh', 'geom.zarazkaTvar'], o.rezim === 'dve' ? 'Dvě podložky mají zarážku jen pod okraji telefonu – volba „v rozích“ se nepoužije.' : `Rohy zarážky po ${fmt(g.zarazkaRoh)} mm zaberou celou šířku rampy.`);
      else {
        if (g.zarazkaRoh < g.stopH + 3) pridej('varovani', ['geom.zarazkaRoh'], `Roh zarážky ${fmt(g.zarazkaRoh)} mm je úzký proti výšce zarážky ${fmt(g.stopH, 1)} mm – snadno se ulomí.`, { navrhy: [{ text: '', zmeny: { 'geom.zarazkaRoh': Math.ceil(g.stopH + 5) } }] });
        if (p.kabel.konektor === 'rovny') pridej('info', ['kabel.konektor'], 'Rovný konektor projde volným středem zarážky – výřez v zarážce už nic nemění.');
      }
    }
    // šířka
    if (o.rezim === 'dve') {
      if (2 * o.sir.podlozka > o.W - 10) pridej('chyba', ['sirka.podlozka'], `Dvě podložky po ${fmt(o.sir.podlozka)} mm se na šířku telefonu ${fmt(o.W, 0)} mm nevejdou s mezerou.`, { navrhy: [{ text: '', zmeny: { 'sirka.podlozka': Math.floor((o.W - 12) / 4) } }] });
      if (o.pricka && !o.sir.auto && o.sir.prickaD > o.hloubka - 4) pridej('varovani', ['sirka.prickaD'], 'Příčka je hlubší než klínek.');
    }
    if (o.sir.auto && o.W < o.Wt - 1 && p.druh !== 'otocny') pridej('info', ['sirka.rezim', 'tisk.plochaY'], o.rezim === 'dve'
      ? `Šířka automaticky: dvě podložky po ${fmt(o.sir.podlozka)} mm spojené příčkou, celkem ${fmt(o.W, 0)} mm podle tiskárny – zařízení přesahuje ${fmt((o.Wt - o.W) / 2, 0)} mm na každé straně.`
      : `Šířka automaticky: díl ${fmt(o.W, 0)} mm podle tiskárny – zařízení přesahuje ${fmt((o.Wt - o.W) / 2, 0)} mm na každé straně.`);
    if (o.rezim === 'zadana' && !o.sir.auto && p.sirka.W > o.Wt + 20 && p.druh !== 'otocny') pridej('info', ['sirka.W'], `Klínek je o ${fmt(p.sirka.W - o.Wt, 0)} mm širší než telefon.`);
    // výplň
    const v = p.vypln, plny = v.vzor === 'plny';
    if (!plny) {
      if (v.zebro < 2) pridej('varovani', ['vypln.zebro'], `Žebra ${fmt(v.zebro, 1)} mm jsou tenká – tiskárna je udělá z ${fmt(v.zebro / p.tisk.stopa, 1)} stop a mohou se lámat. Doporučeno aspoň 2 mm.`, { navrhy: [{ text: '', zmeny: { 'vypln.zebro': 2.4 } }] });
      if (v.okraj < 2) pridej('varovani', ['vypln.okraj'], `Okrajový rám ${fmt(v.okraj, 1)} mm je tenký – doporučeno aspoň 2 mm.`, { navrhy: [{ text: '', zmeny: { 'vypln.okraj': 3 } }] });
      if (v.kuze < 2) pridej('varovani', ['vypln.kuze'], `Plocha pod telefonem ${fmt(v.kuze, 1)} mm je tenká – při tlaku na displej se prohne.`, { navrhy: [{ text: '', zmeny: { 'vypln.kuze': 3 } }] });
      if (v.bunka < 2 * v.zebro + 3) pridej('varovani', ['vypln.bunka', 'vypln.zebro'], `Buňka ${fmt(v.bunka)} mm je malá proti žebru ${fmt(v.zebro, 1)} mm – otvory budou drobné.`);
      if (o.hMin < 2 * v.okraj + 3 && p.druh !== 'otocny') pridej('info', ['vypln.vzor'], 'Nejnižší část dílu je na otvory příliš tenká – zůstane plná.');
      if (o.poloha === 'zakladna') pridej('info', ['tisk.poloha'], 'Tisk spodkem dolů: otvory odlehčení dostanou stříšku 45°, aby šly vytisknout bez podpor.');
    }
    // kabel
    const kb = o.kabel, k = p.kabel;
    if (kb) {
      const hPod = o.hMin;
      if ((kb.podelna || kb.pricna) && kb.h + 1.5 > hPod) pridej('chyba', ['kabel.d', 'geom.hmin', 'geom.podRampou'], `Drážka na kabel (${fmt(kb.h, 1)} mm) je vyšší, než dovolí nejnižší místo dílu (${fmt(hPod, 1)} mm).`,
        { navrhy: p.druh === 'rampa' ? [{ text: '', zmeny: { 'geom.podRampou': Math.ceil(kb.h + 2.5) } }] : p.druh === 'klinek' ? [{ text: '', zmeny: { 'geom.hmin': Math.ceil(kb.h + 2.5) } }] : [] });
      if (kb.zacvak && k.presahZacvaku > 0.35 * k.d) pridej('varovani', ['kabel.presahZacvaku'], `Přesah zacvaknutí ${fmt(k.presahZacvaku, 2)} mm je na kabel Ø ${fmt(k.d)} příliš velký – kabel nepůjde zacvaknout.`, { navrhy: [{ text: '', zmeny: { 'kabel.presahZacvaku': Math.round(0.15 * k.d * 20) / 20 } }] });
      if (kb.zacvak && k.presahZacvaku < 0.15) pridej('info', ['kabel.presahZacvaku'], 'Přesah zacvaknutí je malý – kabel v drážce nebude držet. Ověřte kalibračním vzorkem.');
      const naDile = o.pady.some(([a, b]) => k.posun >= a + kb.r && k.posun <= b - kb.r);
      if ((kb.podelna || kb.kon || kb.spona) && !naDile) pridej(o.rezim === 'dve' ? 'info' : 'varovani', ['kabel.posun'], o.rezim === 'dve' ? 'Kabel vede mezerou mezi podložkami – drážka ani výřez nejsou potřeba.' : `Poloha kabelu ${fmt(k.posun)} mm je mimo šířku dílu.`);
      if (kb.kon) {
        if (kb.kon.w > o.W - 6 && o.rezim !== 'dve') pridej('chyba', ['kabel.konW', 'sirka.W'], 'Výřez pro konektor je širší než rampa.');
        if (kb.kon.druh === 'rovny' && kb.kon.delka > o.stopT + 2) pridej('info', ['kabel.konL'], `Konektor s ohybovou ochranou přečnívá ${fmt(kb.kon.delka - o.stopT, 0)} mm před rampu – kabel pak vede dolů a drážkou pod rampou.`);
      }
      if (kb.pricna && (kb.x - kb.r < o.x0 + 2 || kb.x + kb.r > o.x1 - 2)) pridej('varovani', ['kabel.polohaPricne'], 'Příčná drážka je u okraje dílu.');
    }
    // nabíječka
    if (o.nab) {
      const nb = o.nab;
      if (2 * nb.R + 4 > o.W && o.rezim !== 'dve') pridej('chyba', ['nabijecka.D', 'sirka.W'], `Nabíječka Ø ${fmt(2 * nb.R - 0.6, 0)} mm se nevejde do rampy široké ${fmt(o.W, 0)} mm.`);
      if (o.rezim === 'dve') pridej('chyba', ['sirka.rezim'], 'Kapsa na nabíječku potřebuje rampu přes celou šířku, ne dvě podložky.', { navrhy: [{ text: '', zmeny: { 'sirka.rezim': 'cela' } }] });
      if (nb.s - nb.R < 2 || nb.s + nb.R > o.Lr - 2) pridej('chyba', ['nabijecka.s', 'geom.delkaRampy'], `Kapsa nabíječky (střed ${fmt(nb.s, 0)} mm od zarážky) přesahuje rampu dlouhou ${fmt(o.Lr, 0)} mm.`,
        { navrhy: [{ text: '', zmeny: { 'geom.delkaRampy': Math.ceil(nb.s + nb.R + 6) } }] });
      if (nb.zDna < o.zDno + 1.6) pridej('chyba', ['nabijecka.tl', 'geom.podRampou'], `Pod kapsou nabíječky by zbylo jen ${fmt(nb.zDna - o.zDno, 1)} mm materiálu.`, { navrhy: [{ text: '', zmeny: { 'geom.podRampou': Math.ceil(p.geom.podRampou + o.zDno + 2 - nb.zDna) } }] });
      if (p.nabijecka.vycnivani > 0.6) pridej('varovani', ['nabijecka.vycnivani'], 'Nabíječka vyčnívá nad plochu víc než 0,6 mm – telefon se na ní bude kolébat.');
    }
    // nožičky
    if (o.noz) {
      const pr = p.protiskluz;
      if (pr.nT - pr.nH < 0.2) pridej('varovani', ['protiskluz.nH', 'protiskluz.nT'], 'Kapsa je hlubší než nožička – nožička nebude vyčnívat a díl se smýkne.', { navrhy: [{ text: '', zmeny: { 'protiskluz.nH': Math.max(0.3, Math.round((pr.nT - 0.6) * 10) / 10) } }] });
      const sirPad = o.pady[0][1] - o.pady[0][0];
      if (2 * o.nozR + 2 > Math.min(sirPad, o.hloubka)) pridej('varovani', ['protiskluz.nD'], `Nožička Ø ${fmt(pr.nD)} se na spodek dílu nevejde.`);
      const shora = o.tpu ? o.tpu.hl + 0.3 : 0;
      if (pr.nH + shora + 1.2 > o.hMin) pridej('chyba', ['protiskluz.nH', 'geom.podRampou', 'geom.hmin'], `Kapsa nožičky${o.tpu ? ' s vybráním pro TPU' : ''} je hlubší, než dovolí nejtenčí místo dílu (${fmt(o.hMin, 1)} mm).`,
        { navrhy: p.druh === 'rampa' ? [{ text: '', zmeny: { 'geom.podRampou': Math.ceil(p.geom.podRampou + pr.nH + shora + 1.5 - o.hMin) } }] : p.druh === 'klinek' ? [{ text: '', zmeny: { 'geom.hmin': Math.ceil(p.geom.hmin + pr.nH + shora + 1.5 - o.hMin) } }] : [] });
    }
    if (p.druh === 'otocny' && p.protiskluz.nozicky > 0) pridej('info', ['protiskluz.nozicky'], 'Otočný klín leží pokaždé na jiném čele – nožičky se nepoužijí.');
    if (o.tpu && o.tpu.sB - o.tpu.sA < 8) pridej('varovani', ['protiskluz.povrch'], 'Plocha pro TPU vložku je moc krátká.');
    // text
    if (o.text) {
      const sir = textSirka(o.text.obsah, o.text.h);
      if (sir > o.hloubka - 2 * p.vypln.okraj || o.text.h + 2 * p.vypln.okraj + 1 > o.hMin + (p.druh === 'rampa' ? 10 : 0)) pridej('varovani', ['text.vyska', 'text.obsah'], `Text „${o.text.obsah}“ (${fmt(sir, 0)} × ${fmt(o.text.h, 0)} mm) se na bok nevejde.`);
    }
    if (p.text.pouzit && p.text.vyska < 4) pridej('info', ['text.vyska'], 'Písmo menší než 4 mm bude na tisku hůř čitelné.');
    // tisk – rozměry na podložce
    const rozm = rozmeryTisku(p, o);
    if (rozm.some(r => r.x > p.tisk.plochaX + 1e-6 || r.y > p.tisk.plochaY + 1e-6 || r.z > p.tisk.plochaZ + 1e-6)) pridej('chyba', ['tisk.plochaX', 'tisk.poloha', 'sirka.rezim', 'geom.delkaRampy'], `Díl ${rozm.map(r => `${fmt(r.x, 0)} × ${fmt(r.y, 0)} × ${fmt(r.z, 0)}`).join(', ')} mm se nevejde na tiskárnu.`, { navrhy: navrhyNaTiskarnu(p, o, rozm) });
    if (o.rezim === 'dve' && !o.pricka) pridej('info', ['sirka.pricka'], 'Dvě samostatné podložky – tisknou se jako dva díly.');
    return H;
  }
  /** Díl větší než tisková plocha (typicky tablet): dvě podložky pod okraje, užší díl, kratší rampa, bez příčky.
      Opravy každou variantu přepočítají – nabídne se jen ta, po které se díl opravdu vejde. */
  function navrhyNaTiskarnu(p, o, rozm) {
    const t = p.tisk, N = [], r0 = rozm[0];
    const bok = o.poloha === 'bok', sirMax = Math.floor((bok ? t.plochaZ : t.plochaY) - 2);
    const prilisSiroky = rozm.some(r => (bok ? r.z > t.plochaZ : r.y > t.plochaY));
    if (!o.sir.auto) N.push({ text: 'šířka automaticky podle tiskárny', zmeny: { 'sirka.rezim': 'auto' } });
    if (prilisSiroky && p.druh !== 'otocny') {
      if (o.rezim !== 'dve') N.push({ text: 'dvě podložky pod okraje', zmeny: { 'sirka.rezim': 'dve', 'sirka.pricka': false, 'sirka.podlozka': Math.max(16, Math.min(40, Math.floor((o.Wt - 12) / 4))) } });
      else if (o.pricka) N.push({ text: 'podložky bez příčky (dva díly)', zmeny: { 'sirka.pricka': false } });
    }
    if (prilisSiroky && o.rezim !== 'dve') N.push({ text: `šířka dílu ${sirMax} mm`, zmeny: { 'sirka.rezim': 'zadana', 'sirka.W': Math.min(sirMax, Math.floor(o.Wt)) } });
    const kratsi = p.druh === 'rampa' && r0.x > t.plochaX ? { 'geom.rampaCela': false, 'geom.delkaRampy': Math.floor(o.Lr - (r0.x - t.plochaX + 2) / Math.cos(o.alfa || 0)) } : null;
    if (kratsi) N.push({ text: 'kratší rampa', zmeny: kratsi });
    if (kratsi && prilisSiroky) {
      const z = kratsi;
      N.push({ text: 'kratší rampa, dvě podložky', zmeny: Object.assign({ 'sirka.rezim': 'dve', 'sirka.pricka': false, 'sirka.podlozka': Math.max(16, Math.min(40, Math.floor((o.Wt - 12) / 4))) }, z) });
      N.push({ text: `kratší a užší rampa (${sirMax} mm)`, zmeny: Object.assign({ 'sirka.rezim': 'zadana', 'sirka.W': sirMax }, z) });
    }
    return N;
  }
  /** Přibližné rozměry dílu v tiskové poloze (bez sražení). */
  function rozmeryTisku(p, o) {
    const zvys = Math.max(...o.P.map(q => q[1])) - Math.min(...o.P.map(q => q[1]));
    return o.pady.map(([a, b]) => (o.poloha === 'bok' ? { x: o.hloubka, y: zvys, z: (o.pricka ? o.W : b - a) } : { x: o.hloubka, y: o.pricka ? o.W : b - a, z: zvys }))
      .slice(0, o.pricka ? 1 : o.pady.length);
  }

  /* ---------------- odhad tisku podle nastavení sliceru ---------------- */
  /** dily = [{objem mm³, plocha mm²}] → {g, metru, minut, gPlny, plny: {g, metru, minut}}. Skořepina = plocha × (stěny × stopa)
      (nejvýš celý objem), zbytek s výplní v %. Rychlost jako G3D.odhadTisku (~6 mm³/s + 90 s na díl). Hrubý odhad. */
  function odhadSlicer(dily, p) {
    const mat = MATERIALY[p.tisk.material], ks = p.tisk.kusu, tl = p.tisk.steny * p.tisk.stopa;
    let V = 0, Vp = 0;
    for (const d of dily) {
      const sk = Math.min(d.objem, (d.plocha || 0) * tl);
      V += sk + (d.objem - sk) * p.tisk.vypln / 100; Vp += d.objem;
    }
    V *= ks; Vp *= ks;
    const od = G.odhadTisku(V, mat.hustota, { dilu: dily.length * ks }), plny = G.odhadTisku(Vp, mat.hustota, { dilu: dily.length * ks });
    return Object.assign(od, { V, gPlny: plny.g, plny });
  }

  /* ---------------- písmo ---------------- */
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  /** Polylinie textu (včetně znaku °): výška velkého písmene h, x od 0, účaří 0. */
  function textCary(s, h) {
    const P2 = PISMO();
    const cary = [];
    let x = 0;
    const m = h / 6;
    for (const kus of String(s).split(/(°)/)) {
      if (!kus) continue;
      if (kus === '°') {
        const r = 0.9 * m, cx = x + r + 0.2 * m, cy = 6 * m - r, kr = [];
        for (let i = 0; i <= 12; i++) { const a = 2 * Math.PI * i / 12; kr.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
        cary.push(kr); x += 2 * r + 1.5 * m; continue;
      }
      const t = P2.text(kus, h);
      for (const l of t.cary) cary.push(l.map(([a, b]) => [a + x, b]));
      x += t.sirka + 1.3 * m;
    }
    return { cary, sirka: Math.max(0, x - 1.3 * m) };
  }
  const textSirka = (s, h) => textCary(s, h).sirka;

  /* ---------------- kusovník a projekt ---------------- */
  function kusovnik(p, model) {
    const o = model ? model.o : odvozene(p), r = [], ks = p.tisk.kusu;
    if (model) for (const d of model.dily) r.push({ druh: 'tisk', nazev: d.nazev, ks, d, pozn: d.pozn || '' });
    if (o.noz) r.push({ druh: 'nakup', nazev: `Gumová samolepicí nožička Ø ${fmt(p.protiskluz.nD)} × ${fmt(p.protiskluz.nT, 1)} mm`, ks: o.nozicky.length * ks, pozn: `do kapes hloubky ${fmt(p.protiskluz.nH, 1)} mm` });
    if (o.nab) r.push({ druh: 'nakup', nazev: o.nab.typ === 'kruzek' ? `Magnetický kroužek Ø ${fmt(p.nabijecka.D)}/${fmt(p.nabijecka.Dvnitr)} × ${fmt(p.nabijecka.tl, 1)} mm` : `Bezdrátová nabíječka Ø ${fmt(p.nabijecka.D)} × ${fmt(p.nabijecka.tl, 1)} mm`, ks, pozn: 'typické rozměry – změřte svůj kus' });
    if (o.kabel && (o.kabel.kon || o.kabel.podelna || o.kabel.pricna || o.kabel.spona)) r.push({ druh: 'nakup', nazev: o.kabel.kon ? `Kabel ${o.kabel.kon.druh === 'uhlovy' ? 's úhlovým konektorem 90°' : 's rovným konektorem'} Ø ${fmt(p.kabel.d)} mm` : `Kabel Ø ${fmt(p.kabel.d)} mm`, ks, pozn: 'změřte průměr posuvkou' });
    return r;
  }
  function popis(p) {
    const o = odvozene(p), N = NAZVY;
    const u = p.druh === 'otocny' ? seznamUhlu(p.geom.uhly).map(x => fmt(x, 0) + '°').join('/') : p.druh === 'stupne' ? seznamUhlu(p.geom.stupne).map(x => fmt(x, 0) + '°').join('/')
      : p.druh === 'vlastni' ? (o.konfig || []).map(x => fmt(x.uhel, 1) + '°').join('/') : o.uhel ? fmt(o.uhel, 1) + '°' : '';
    return `${N.druh[p.druh]} · ${u} · ${N.vzor[p.vypln.vzor]}${o.vyska ? ` · výška ${fmt(o.vyska, 0)} mm` : ''}`;
  }
  const TYP = 'klinek_mobil';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Klínek pod mobil');

  const API = {
    AKTUALIZACE, TELEFONY, KONEKTORY, NABIJECKY, NOZICKY, MATERIALY, TRENI, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    normalizuj, predvolba, hmotnostSObalem, sirka, AUTO_CELA, odhadSlicer, seznamUhlu, textUhlu, telefon, poloha, odvozene, kontroly, rozmeryTisku, kusovnik, popis, ulozProjekt, nactiProjekt,
    ctiProfil, textProfilu, bodyProfilu, usekyZBodu, profilMeritko, profilZDruhu, vlastniProfil, polohyNaProfilu, textZamitnuti, UHEL_MIN, UHEL_MAX,
    otocnyPolygon, otocnyPoloha, kamera, kameraZDb, textCary, textSirka, plochaPoly, orizni, otoc, horniZ,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, rad, deg, obal: G.obal,
  };
  /** Stavba přes manifold (stavba.js). */
  API.postav = (w, p, volby) => (uzel ? require('./stavba.js') : window.KLIN_STAVBA).postav(w, p, volby, API);
  if (uzel) module.exports = API; else window.KLIN = API;
})();
