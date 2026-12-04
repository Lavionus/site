/* Sloup → krabice – jádro generátoru (bez DOM a bez three.js, spustitelné v node).
   Díl mezi sloupem a zády elektrikářské krabice, kamery, čidla, vypínače či DIN lišty. Druhy dílu:
   podložka (sedlo + deska), dvoudílná objímka (půlky stažené šrouby v uších, volitelně deska i na dolní půlce),
   zacvakávací klip (opásání přes 180°), konzola s odstupem / bočním posunem, skloněná deska (kamera, PIR, panel).
   Tvar sloupu: kulatý, kuželový (stožár VO), hranatý (jekl, i na roh), mnohoboký, dřevěný (zubaté sedlo).
   Sedlo u kulatého: válcové, V pro rozsah průměrů, stupňovité. Ke sloupu: spony / nerez / suchý zip / lanko v tunelech,
   stahovací pásky, U-třmen, vruty, šroub do nýtovací matice, magnety, VHB. Krabice na desku: matice v šachtě,
   zatavovací vložka, samořez, průchozí, klíčová dírka; vzory a × b, 2, kružnice, střed, mřížka, DIN; rychloupínací
   rybina s adaptérem, tištěná DIN lišta, stříška, drážka těsnění, štítek, dělení velké desky.

   Souřadnice „montážní“ (mm): osa sloupu = osa Y, deska nahoře, líc v z = Zt; z = 0 je vrchol dutiny sedla,
   osa sloupu leží pod ním (o.zOsa < 0). Deska Lx napříč sloupem, Ly podél (otočení 0° → Lx = W).
   Skloněná deska: deska se staví v rámu desky (líc vodorovně v z = Zt) a otočí kolem osy X (o.doP).
   Geometrie (manifold) je v stavba.js. Tabulky: typické hodnoty 12/2026 – ověřit měřením. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt;
  const rad = s => s * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const AKTUALIZACE = '12/2026';

  /* ---------------- databáze (typické – ověřit měřením) ---------------- */
  /** Sloupy: tvar, D (kulatý: průměr, mnohoboký: přes plochy), a × b (hranatý), povrch → tření. */
  const SLOUPY = [
    { id: 'p38', D: 38, nazev: 'Plotový sloupek Ø 38', povrch: 'ocel' },
    { id: 'p40', D: 40, nazev: 'Plotový sloupek Ø 40', povrch: 'ocel' },
    { id: 'p48', D: 48, nazev: 'Plotový sloupek Ø 48', povrch: 'ocel' },
    { id: 'p60', D: 60, nazev: 'Plotový sloupek Ø 60', povrch: 'ocel' },
    { id: 'p76', D: 76, nazev: 'Sloupek branky Ø 76', povrch: 'ocel' },
    { id: 't27', D: 26.9, nazev: 'Trubka 26,9 (DN 20)', povrch: 'ocel' },
    { id: 't34', D: 33.7, nazev: 'Zábradlí – trubka 33,7 (DN 25)', povrch: 'ocel' },
    { id: 't42', D: 42.4, nazev: 'Zábradlí – trubka 42,4 (DN 32)', povrch: 'ocel' },
    { id: 't48', D: 48.3, nazev: 'Trubka 48,3 (lešení, DN 40)', povrch: 'ocel' },
    { id: 't60', D: 60.3, nazev: 'Trubka 60,3 (DN 50)', povrch: 'ocel' },
    { id: 'a28', D: 28, nazev: 'Anténní stožárek Ø 28', povrch: 'ocel' },
    { id: 'a35', D: 35, nazev: 'Anténní stožárek Ø 35', povrch: 'ocel' },
    { id: 'pv32', D: 32, nazev: 'Plastová trubka Ø 32', povrch: 'plast' },
    { id: 'pv50', D: 50, nazev: 'Plastová trubka Ø 50', povrch: 'plast' },
    { id: 'vo76', D: 76, nazev: 'Stožár VO – vrchol Ø 76', povrch: 'ocel', tvar: 'kuzel' },
    { id: 'vo89', D: 89, nazev: 'Stožár VO – nástavec Ø 89', povrch: 'ocel', tvar: 'kuzel' },
    { id: 'vo114', D: 114, nazev: 'Stožár VO – dřík Ø 114', povrch: 'ocel', tvar: 'kuzel' },
    { id: 'vo133', D: 133, nazev: 'Stožár VO – dřík Ø 133', povrch: 'ocel', tvar: 'kuzel' },
    { id: 'vo159', D: 159, nazev: 'Stožár VO – dřík Ø 159', povrch: 'ocel', tvar: 'kuzel' },
    { id: 'oct120', D: 120, nazev: 'Osmiboký stožár 120 přes plochy', povrch: 'ocel', tvar: 'polygon', n: 8 },
    { id: 'oct150', D: 150, nazev: 'Osmiboký stožár 150 přes plochy', povrch: 'ocel', tvar: 'polygon', n: 8 },
    { id: 'j40', nazev: 'Jekl 40 × 40', povrch: 'ocel', tvar: 'hranol', a: 40, b: 40, r: 3 },
    { id: 'j50', nazev: 'Jekl 50 × 50', povrch: 'ocel', tvar: 'hranol', a: 50, b: 50, r: 4 },
    { id: 'j60', nazev: 'Jekl 60 × 60', povrch: 'ocel', tvar: 'hranol', a: 60, b: 60, r: 4 },
    { id: 'j80', nazev: 'Jekl 80 × 80', povrch: 'ocel', tvar: 'hranol', a: 80, b: 80, r: 5 },
    { id: 'j6040', nazev: 'Jekl 60 × 40', povrch: 'ocel', tvar: 'hranol', a: 60, b: 40, r: 4 },
    { id: 'h100', nazev: 'Dřevěný hranol 100 × 100', povrch: 'drevo', tvar: 'hranol', a: 100, b: 100, r: 2 },
    { id: 'h120', nazev: 'Dřevěný hranol 120 × 120', povrch: 'drevo', tvar: 'hranol', a: 120, b: 120, r: 2 },
    { id: 'd100', D: 100, nazev: 'Dřevěný kůl Ø 100', povrch: 'drevo', tvar: 'drevo' },
    { id: 'd120', D: 120, nazev: 'Dřevěný sloup Ø 120', povrch: 'drevo', tvar: 'drevo' },
    { id: 'd160', D: 160, nazev: 'Dřevěný sloup Ø 160', povrch: 'drevo', tvar: 'drevo' },
  ];
  /** Krabice a přístroje: W × H záda, otvory (vzor, rozteč a × b, n, natočení), šroub. */
  const KRABICE = [
    { id: 'k80', nazev: 'Krabice na povrch 80 × 80', W: 80, H: 80, vzor: 'obdelnik', a: 60, b: 60, zavit: 'M4' },
    { id: 'k100', nazev: 'Krabice na povrch 100 × 100', W: 100, H: 100, vzor: 'obdelnik', a: 80, b: 80, zavit: 'M4' },
    { id: 'k120', nazev: 'Krabice na povrch 120 × 80', W: 120, H: 80, vzor: 'obdelnik', a: 100, b: 60, zavit: 'M4' },
    { id: 'k150', nazev: 'Krabice na povrch 150 × 110', W: 150, H: 110, vzor: 'obdelnik', a: 128, b: 88, zavit: 'M4' },
    { id: 'r4', nazev: 'Rozvodnice na povrch 4 moduly (≈ 130 × 200)', W: 130, H: 200, vzor: 'dvaSvisle', a: 0, b: 170, zavit: 'M5' },
    { id: 'r8', nazev: 'Rozvodnice na povrch 8 modulů (≈ 200 × 220)', W: 200, H: 220, vzor: 'obdelnik', a: 170, b: 190, zavit: 'M5' },
    { id: 'z80', nazev: 'Zásuvka / vypínač na povrch (venkovní)', W: 80, H: 80, vzor: 'dvaSvisle', a: 0, b: 60, zavit: 'M4' },
    { id: 'kam3', nazev: 'Kamera – patice se 3 šrouby na Ø 70', W: 100, H: 100, vzor: 'kruh', a: 70, b: 0, n: 3, natoceni: 90, zavit: 'M4' },
    { id: 'kam4', nazev: 'Kamera – patice se 4 šrouby na Ø 75', W: 100, H: 100, vzor: 'kruh', a: 75, b: 0, n: 4, natoceni: 45, zavit: 'M4' },
    { id: 'pir', nazev: 'Pohybové čidlo / světlo', W: 60, H: 60, vzor: 'dvaSvisle', a: 0, b: 45, zavit: 'M3' },
    { id: 'st6', nazev: 'Držák se středovým šroubem M6', W: 60, H: 60, vzor: 'stred', a: 0, b: 0, zavit: 'M6' },
    { id: 'tri', nazev: 'Kamera / světlo na stativový závit 1/4"', W: 60, H: 60, vzor: 'stred', a: 0, b: 0, zavit: '1/4"' },
    { id: 'vesa75', nazev: 'VESA 75', W: 100, H: 100, vzor: 'obdelnik', a: 75, b: 75, zavit: 'M4' },
    { id: 'vesa100', nazev: 'VESA 100', W: 120, H: 120, vzor: 'obdelnik', a: 100, b: 100, zavit: 'M4' },
    { id: 'din', nazev: 'DIN lišta TS35 (2 šrouby)', W: 120, H: 60, vzor: 'din', a: 90, b: 0, zavit: 'M5' },
  ];
  /** Pásky: druh, w šířka, t tloušťka (mm), Tdov použitelná síla (N), kulaty = lanko (kruhový tunel). Typické – ověřit. */
  const PASKY = {
    spona9: { druh: 'spona', nazev: 'Hadicová spona 9 mm', w: 9, t: 0.8, Tdov: 800 },
    spona12: { druh: 'spona', nazev: 'Hadicová spona 12 mm', w: 12, t: 0.8, Tdov: 1200 },
    paska10: { druh: 'spona', nazev: 'Nerezová páska 10 mm', w: 10, t: 0.5, Tdov: 1000 },
    paska20: { druh: 'spona', nazev: 'Nerezová páska 20 mm (stožárová)', w: 20, t: 0.7, Tdov: 2500 },
    zip20: { druh: 'spona', nazev: 'Suchý zip (pásek) 20 mm', w: 20, t: 3, Tdov: 120 },
    zip25: { druh: 'spona', nazev: 'Suchý zip (pásek) 25 mm', w: 25, t: 3, Tdov: 150 },
    lanko2: { druh: 'spona', nazev: 'Ocelové lanko Ø 2 + svorka', w: 2, t: 2, Tdov: 600, kulaty: true },
    lanko3: { druh: 'spona', nazev: 'Ocelové lanko Ø 3 + svorka', w: 3, t: 3, Tdov: 1500, kulaty: true },
    stah25: { druh: 'stahovaci', nazev: 'Stahovací páska 2,5 mm', w: 2.5, t: 1.0, Tdov: 40 },
    stah36: { druh: 'stahovaci', nazev: 'Stahovací páska 3,6 mm', w: 3.6, t: 1.1, Tdov: 90 },
    stah48: { druh: 'stahovaci', nazev: 'Stahovací páska 4,8 mm', w: 4.8, t: 1.3, Tdov: 110 },
    stah76: { druh: 'stahovaci', nazev: 'Stahovací páska 7,6 mm', w: 7.6, t: 1.8, Tdov: 270 },
    stah9: { druh: 'stahovaci', nazev: 'Stahovací páska 9 mm', w: 9, t: 2.0, Tdov: 390 },
  };
  const ZAVITY = ['M3', 'M4', 'M5', 'M6', '1/4"'];
  const ZAVITY_TRMEN = ['M6', 'M8', 'M10'];
  const ZAVITY_OBJ = ['M5', 'M6', 'M8', 'M10'];
  const ZAVITY_NYT = ['M5', 'M6', 'M8'];
  /** Šestihranná matice ISO 4032 (1/4"-20 UNC: 7/16" × 7/32"): s, m. */
  const MATICE = { M3: { s: 5.5, m: 2.4 }, M4: { s: 7, m: 3.2 }, M5: { s: 8, m: 4.7 }, M6: { s: 10, m: 5.2 }, M8: { s: 13, m: 6.8 }, M10: { s: 16, m: 8.4 }, '1/4"': { s: 11.11, m: 5.56 } };
  /** Zatavovací vložka – otvor D a délka L (typické, ověřit u výrobce). */
  const VLOZKY = { M3: { D: 4, L: 5.7 }, M4: { D: 5.6, L: 8.1 }, M5: { D: 6.4, L: 9.5 }, M6: { D: 8, L: 12.7 }, M8: { D: 9.7, L: 12.7 }, M10: { D: 12, L: 15 }, '1/4"': { D: 8, L: 12.7 } };
  /** Válcová hlava ISO 4762 dk × k a hlava čočková / půlkulatá (klíčové dírky) dc × kc. */
  const HLAVY = {
    M3: { dk: 5.5, k: 3, dc: 6, kc: 1.8 }, M4: { dk: 7, k: 4, dc: 8, kc: 2.4 }, M5: { dk: 8.5, k: 5, dc: 9.5, kc: 3 }, M6: { dk: 10, k: 6, dc: 12, kc: 3.6 },
    M8: { dk: 13, k: 8, dc: 16, kc: 4.8 }, M10: { dk: 16, k: 10, dc: 20, kc: 6 }, '1/4"': { dk: 9.5, k: 6.4, dc: 12, kc: 3.6 },
  };
  const dZ = M => (M === '1/4"' ? 6.35 : Number(M.slice(1)));
  /** Přídržná síla magnetu (N) na silnou ocel bez mezery – typické pro N42–N52, ověřit u výrobce; mezera g (mm) ji sníží. */
  const silaMagnetu = (D, h, g = 0) => 20 * Math.pow(D / 10, 1.44) * Math.pow(h / 3, 0.77) / Math.pow(1 + g / (0.05 * D), 2);
  /** Materiály: hustota, pevnost podél / přes vrstvy (MPa), E (MPa), dovolené přetvoření klipu, teplota měknutí (°C), venku. */
  const MATERIALY = {
    PETG: { nazev: 'PETG', hustota: 1.27, sigma: 45, sigmaZ: 25, E: 2000, eps: 0.04, tmax: 70, venku: 'dobrá, UV střední' },
    ASA: { nazev: 'ASA', hustota: 1.07, sigma: 40, sigmaZ: 22, E: 2000, eps: 0.03, tmax: 90, venku: 'nejlepší – UV stálé' },
    ABS: { nazev: 'ABS', hustota: 1.04, sigma: 38, sigmaZ: 20, E: 2000, eps: 0.035, tmax: 90, venku: 'na slunci křehne' },
    PLA: { nazev: 'PLA', hustota: 1.24, sigma: 50, sigmaZ: 28, E: 3000, eps: 0.025, tmax: 55, venku: 'nevhodné – měkne a teče' },
    PA: { nazev: 'PA (nylon)', hustota: 1.14, sigma: 55, sigmaZ: 32, E: 1500, eps: 0.06, tmax: 80, venku: 'dobrá, nasává vodu' },
    PC: { nazev: 'PC', hustota: 1.2, sigma: 55, sigmaZ: 30, E: 2300, eps: 0.045, tmax: 110, venku: 'dobrá, UV střední' },
    TPU: { nazev: 'TPU 95A', hustota: 1.21, sigma: 25, sigmaZ: 15, E: 30, eps: 0.3, tmax: 60, venku: 'dobrá, pružný' },
  };
  /** Součinitel tření podložky na sloupu (orientační – ověřit). */
  const TRENI = {
    plast_ocel: { nazev: 'plast – ocel (lak, zinek)', mu: 0.25 },
    plast_nerez: { nazev: 'plast – nerez (hladká)', mu: 0.18 },
    plast_drevo: { nazev: 'plast – dřevo', mu: 0.35 },
    plast_plast: { nazev: 'plast – plastová trubka', mu: 0.3 },
    pryz_ocel: { nazev: 'pryž – ocel', mu: 0.6 },
    pryz_drevo: { nazev: 'pryž – dřevo', mu: 0.6 },
    pryz_plast: { nazev: 'pryž – plast', mu: 0.5 },
  };
  const NAZVY = {
    dil: { podlozka: 'podložka', objimka: 'dvoudílná objímka', klip: 'zacvakávací klip', konzola: 'konzola s odstupem', sklon: 'skloněná deska' },
    tvar: { kruh: 'kulatý', kuzel: 'kuželový', hranol: 'hranatý', polygon: 'mnohoboký', drevo: 'dřevěný' },
    druh: { valec: 'válcové sedlo', v: 'V-sedlo', stupne: 'stupňovité sedlo', tvar: 'sedlo podle tvaru' },
    boky: { plne: 'plné boky', zebra: 'žebra (dutá)' },
    upev: { spona: 'hadicová spona / páska', stahovaci: 'stahovací pásky', trmen: 'U-třmen', vruty: 'vruty do dřeva', nyt: 'šroub do nýtovací matice', magnety: 'magnety', vhb: 'lepicí páska VHB', zadne: 'bez upevnění' },
    vzor: { obdelnik: '4 otvory a × b', dvaSvisle: '2 otvory nad sebou (b)', dvaVodor: '2 otvory vedle sebe (a)', kruh: 'n otvorů na kružnici Ø a', stred: '1 otvor uprostřed', mrizka: 'děrovaná deska (mřížka)', din: 'DIN lišta TS35', zadne: 'bez otvorů / lepení' },
    prvek: { matice: 'matice v šachtě', vlozka: 'zatavovací vložka', samorez: 'samořezný šroub', pruchozi: 'průchozí otvor', keyhole: 'klíčová dírka' },
    drazky: { zadne: 'bez drážek', pricne: 'příčné (proti sesunutí)', podelne: 'podélné (proti pootočení)' },
    sloup: { svisly: 'svislý sloup', vodorovny: 'vodorovné zábradlí' },
    smer: { dolu: 'ke spodnímu konci', nahoru: 'k hornímu konci' },
    tvarDesky: { obdelnik: 'obdélník', kruh: 'kruh / elipsa', ovál: 'ovál', sestiuhelnik: 'šestiúhelník', osmiuhelnik: 'osmiúhelník' },
    maticeObj: { bok: 'matice bokem do kapsy', vlozka: 'zatavovací vložka' },
  };

  const VYCHOZI = {
    verze: 2, nazev: 'Podložka Ø 48 – krabice 100 × 100', dil: 'podlozka', druh: 'valec',
    sloup: { tvar: 'kruh', ubytek: 12, a: 60, b: 60, rRohu: 4, n: 8, naRoh: false, hObj: 8, zuby: 2 },
    sedlo: { D: 48, Dmin: 38, Dmax: 76, s1: 40, s2: 48, s3: 60, uhel: 50, uhelV: 90, okraj: 3, vlozka: 0, vlozkaTisk: false, drazky: 'zadne', hlDrazky: 0.6 },
    deska: { W: 100, H: 100, r: 6, tl: 4, nad: 11, tvar: 'obdelnik', sklon: 20, zkoseni: 0.4 },
    telo: { boky: 'zebra', zeber: 3, tlZebra: 3 },
    orient: { sloup: 'svisly', otoceni: 0 },
    objimka: { tl: 4, usi: 15, zavit: 'M6', sroubu: 2, matice: 'bok', mezera: 1.5, deskaDole: false },
    klip: { uhel: 115, tl: 3.5, nabeh: 1.5 },
    konzola: { odstup: 40, bocne: 0 },
    upev: { druh: 'spona', paska: 'spona12', sirka: 12, tl: 0.8, rad: 2, roztec: 50, skin: 1.6, zavit: 'M8', d: 5, zapust: true, nytZavit: 'M6', magnetD: 12, magnetH: 3, magnetu: 2, vhbTl: 1.1 },
    krab: { vzor: 'obdelnik', a: 80, b: 80, n: 4, natoceni: 45, prvek: 'matice', zavit: 'M4', drazka: 0, stena: 3, hloubka: 0, pilot: 0, hloubkaBox: 60,
      pocet: 1, rozestup: 0, posun: 0, sirka: 0, vyska: 0, mrizka: 20, dinTisk: false },
    rychlo: { pouzit: false, sirka: 22, hloubka: 5, adapterTl: 0 },
    tesneni: { pouzit: false, okraj: 5, sirka: 2.5, hloubka: 1.2 },
    stitek: { pouzit: false, text: 'OKRUH 1', vyska: 7, u: 0, v: 0, hloubka: 0.6 },
    striska: { pouzit: false, hloubka: 80, sklon: 10, tl: 2.5, priruba: 22 },
    deleni: { pouzit: false },
    kabel: { pouzit: true, d: 9, u: 0, v: 0, kanal: false, smer: 'dolu' },
    vule: { sedlo: 0.6, matice: 0.25, sroub: 0.4, vlozka: 0, spoj: 0.3, krok: 0.4 },
    tisk: { material: 'PETG', uhel: 45, kusu: 1, venku: true, plochaX: 220, plochaY: 220, plochaZ: 250, perimetru: 4, vypln: 30 },
    mech: { hmotnost: 1.5, vylozeni: 40, bocni: 30, vitr: 0, treni: 'plast_ocel', bezpecnost: 2, napnuti: 0, nater: 0.1 },
    diry: 'kapka',
  };
  const MEZE = {
    'sloup.ubytek': [0, 40], 'sloup.a': [10, 300], 'sloup.b': [10, 300], 'sloup.rRohu': [0, 30], 'sloup.n': [5, 16, 1], 'sloup.hObj': [2, 60], 'sloup.zuby': [0.8, 5],
    'sedlo.D': [10, 400], 'sedlo.Dmin': [10, 400], 'sedlo.Dmax': [10, 400], 'sedlo.s1': [10, 400], 'sedlo.s2': [0, 400], 'sedlo.s3': [0, 400],
    'sedlo.uhel': [10, 85], 'sedlo.uhelV': [60, 140], 'sedlo.okraj': [1.2, 20], 'sedlo.vlozka': [0, 6], 'sedlo.hlDrazky': [0.3, 2],
    'deska.W': [20, 400], 'deska.H': [20, 400], 'deska.r': [0, 200], 'deska.tl': [2, 20], 'deska.nad': [2, 120], 'deska.sklon': [0, 40], 'deska.zkoseni': [0, 1.5],
    'telo.zeber': [2, 9, 1], 'telo.tlZebra': [1.2, 10],
    'objimka.tl': [2, 15], 'objimka.usi': [8, 40], 'objimka.sroubu': [1, 4, 1], 'objimka.mezera': [0.5, 5],
    'klip.uhel': [95, 135], 'klip.tl': [1.6, 8], 'klip.nabeh': [0, 4],
    'konzola.odstup': [5, 250], 'konzola.bocne': [-200, 200],
    'upev.sirka': [2, 40], 'upev.tl': [0.3, 4], 'upev.rad': [1, 6, 1], 'upev.roztec': [0, 300], 'upev.skin': [0.8, 6], 'upev.d': [3, 8],
    'upev.magnetD': [5, 40], 'upev.magnetH': [1, 10], 'upev.magnetu': [1, 3, 1], 'upev.vhbTl': [0.4, 3],
    'krab.a': [0, 380], 'krab.b': [0, 380], 'krab.n': [2, 8, 1], 'krab.natoceni': [-180, 180], 'krab.drazka': [0, 60], 'krab.stena': [1, 10],
    'krab.hloubka': [0, 40], 'krab.pilot': [0, 8], 'krab.hloubkaBox': [10, 250], 'krab.pocet': [1, 3, 1], 'krab.rozestup': [0, 300], 'krab.posun': [-200, 200],
    'krab.sirka': [0, 400], 'krab.vyska': [0, 400], 'krab.mrizka': [8, 60],
    'rychlo.sirka': [10, 60], 'rychlo.hloubka': [3, 10], 'rychlo.adapterTl': [0, 12],
    'tesneni.okraj': [2, 40], 'tesneni.sirka': [1, 6], 'tesneni.hloubka': [0.4, 4],
    'stitek.vyska': [3, 40], 'stitek.u': [-200, 200], 'stitek.v': [-200, 200], 'stitek.hloubka': [0.2, 2],
    'striska.hloubka': [20, 250], 'striska.sklon': [0, 40], 'striska.tl': [1.6, 6], 'striska.priruba': [12, 60],
    'kabel.d': [3, 40], 'kabel.u': [-200, 200], 'kabel.v': [-200, 200],
    'vule.sedlo': [-0.5, 6], 'vule.matice': [-0.3, 1.5], 'vule.sroub': [-0.3, 2], 'vule.vlozka': [-0.6, 1], 'vule.spoj': [0, 1.5], 'vule.krok': [0.1, 1.5],
    'tisk.uhel': [20, 75], 'tisk.kusu': [1, 20, 1], 'tisk.plochaX': [80, 1000], 'tisk.plochaY': [80, 1000], 'tisk.plochaZ': [50, 1000],
    'tisk.perimetru': [1, 12, 1], 'tisk.vypln': [5, 100],
    'mech.hmotnost': [0, 100], 'mech.vylozeni': [0, 500], 'mech.bocni': [0, 2000], 'mech.vitr': [0, 60], 'mech.bezpecnost': [1, 5], 'mech.napnuti': [0, 20000], 'mech.nater': [0, 2],
  };
  const VYCTY = {
    dil: Object.keys(NAZVY.dil), druh: ['valec', 'v', 'stupne'], diry: ['kapka', 'kruh'],
    'sloup.tvar': Object.keys(NAZVY.tvar),
    'sedlo.drazky': Object.keys(NAZVY.drazky), 'telo.boky': Object.keys(NAZVY.boky), 'deska.tvar': Object.keys(NAZVY.tvarDesky),
    'orient.sloup': Object.keys(NAZVY.sloup), 'orient.otoceni': [0, 90],
    'objimka.zavit': ZAVITY_OBJ, 'objimka.matice': Object.keys(NAZVY.maticeObj),
    'upev.druh': Object.keys(NAZVY.upev), 'upev.paska': Object.keys(PASKY).concat(['vlastni']), 'upev.zavit': ZAVITY_TRMEN, 'upev.nytZavit': ZAVITY_NYT,
    'krab.vzor': Object.keys(NAZVY.vzor), 'krab.prvek': Object.keys(NAZVY.prvek), 'krab.zavit': ZAVITY,
    'kabel.smer': Object.keys(NAZVY.smer), 'tisk.material': Object.keys(MATERIALY), 'mech.treni': Object.keys(TRENI),
  };

  /** Předvolby: jen odchylky od výchozího projektu (vůle, tisk a mechanika zůstávají uživatelovy). */
  const P = (id, skupina, nazev, popis, p) => ({ id, skupina, nazev, popis, p });
  const PREDVOLBY = [
    P('plot48_100', 'Podložka', 'Plotový sloupek Ø 48 – krabice 100 × 100', '2 hadicové spony 12 mm, matice M4, žebra', {}),
    P('plot38_80', 'Podložka', 'Sloupek Ø 38 – krabice 80 × 80', '2 stahovací pásky 4,8, zatavovací vložky, plné boky',
      { nazev: 'Podložka Ø 38 – krabice 80 × 80', sedlo: { D: 38, uhel: 55 }, deska: { W: 80, H: 80, r: 5, tl: 4, nad: 11 }, telo: { boky: 'plne' },
        upev: { druh: 'stahovaci', paska: 'stah48', sirka: 4.8, tl: 1.3, rad: 2, roztec: 34 }, krab: { a: 60, b: 60, prvek: 'vlozka' } }),
    P('plot60_zasuvka', 'Podložka', 'Sloupek Ø 60 – venkovní zásuvka', '2 otvory nad sebou 60 mm, samořezné šrouby, kanálek kabelu',
      { nazev: 'Podložka Ø 60 – zásuvka', sedlo: { D: 60, uhel: 45 }, deska: { W: 80, H: 110, r: 6, tl: 4, nad: 22 }, telo: { boky: 'plne' },
        upev: { rad: 2, roztec: 84 }, krab: { vzor: 'dvaSvisle', a: 0, b: 60, prvek: 'samorez', zavit: 'M4', hloubka: 9 }, kabel: { d: 9, u: 0, v: 0, kanal: true, smer: 'dolu' } }),
    P('plot76_150', 'Podložka', 'Sloupek Ø 76 – krabice 150 × 110', '2 nerezové pásky 20 mm, krabice naležato, žebra',
      { nazev: 'Podložka Ø 76 – krabice 150 × 110', sedlo: { D: 76, uhel: 45 }, deska: { W: 150, H: 110, r: 8, tl: 4, nad: 12 },
        upev: { druh: 'spona', paska: 'paska20', sirka: 20, tl: 0.7, rad: 2, roztec: 50 }, krab: { a: 128, b: 88 } }),
    P('lesen_rozvodnice', 'Podložka', 'Trubka 48,3 – rozvodnice 4 moduly', '2 U-třmeny M8 se zapuštěnými maticemi, deska 130 × 200',
      { nazev: 'Podložka 48,3 – rozvodnice', sedlo: { D: 48.3, uhel: 50 }, deska: { W: 130, H: 200, r: 8, tl: 5, nad: 12 }, telo: { boky: 'zebra', zeber: 4 },
        upev: { druh: 'trmen', zavit: 'M8', rad: 2, roztec: 120 }, krab: { vzor: 'dvaSvisle', a: 0, b: 170, zavit: 'M5', prvek: 'matice' } }),
    P('zabradli42', 'Podložka', 'Zábradlí 42,4 – krabice 80 × 80 (vodorovně)', 'vodorovná trubka, deska otočená o 90°, stahovací pásky 7,6',
      { nazev: 'Zábradlí 42,4 – krabice 80 × 80', sedlo: { D: 42.4, uhel: 55 }, deska: { W: 80, H: 80, r: 5, nad: 12 }, telo: { boky: 'plne' }, orient: { sloup: 'vodorovny', otoceni: 90 },
        upev: { druh: 'stahovaci', paska: 'stah76', sirka: 7.6, tl: 1.8, rad: 2, roztec: 40 }, krab: { a: 60, b: 60, prvek: 'vlozka' }, mech: { treni: 'plast_nerez' } }),
    P('v_38_76', 'Podložka', 'V-sedlo Ø 38–76 – krabice 100 × 100', 'univerzální pro plotové sloupky, 2 spony 12 mm',
      { nazev: 'V-sedlo 38–76 – krabice 100 × 100', druh: 'v', sedlo: { D: 48, Dmin: 38, Dmax: 76, uhelV: 90 }, deska: { nad: 11 } }),
    P('v_60_114', 'Podložka', 'V-sedlo Ø 60–114 – krabice 150 × 110', 'stožáry a silné trubky, nerezová páska 20 mm',
      { nazev: 'V-sedlo 60–114 – krabice 150 × 110', druh: 'v', sedlo: { D: 89, Dmin: 60, Dmax: 114, uhelV: 120 }, deska: { W: 150, H: 110, r: 8, tl: 4, nad: 12 },
        upev: { druh: 'spona', paska: 'paska20', sirka: 20, tl: 0.7, rad: 2, roztec: 50 }, krab: { a: 128, b: 88 } }),
    P('stozar159', 'Podložka', 'Stožár VO Ø 159 – krabice 150 × 110', 'mělká výseč sedla, pryžová vložka 2 mm, nerezová páska',
      { nazev: 'Stožár Ø 159 – krabice 150 × 110', sedlo: { D: 159, uhel: 50, vlozka: 2 }, deska: { W: 150, H: 110, r: 8, tl: 4, nad: 12 },
        upev: { druh: 'spona', paska: 'paska20', sirka: 20, tl: 0.7, rad: 2, roztec: 50 }, krab: { a: 128, b: 88 }, mech: { treni: 'pryz_ocel' } }),
    P('stupne_40_60', 'Podložka', 'Stupně Ø 40 / 48 / 60 – krabice 90 × 90', 'jedna podložka na tři běžné sloupky, spony 9 mm',
      { nazev: 'Stupně 40 / 48 / 60 – krabice 90 × 90', druh: 'stupne', sedlo: { D: 48, s1: 40, s2: 48, s3: 60, uhel: 40 }, deska: { W: 90, H: 90, nad: 11 },
        upev: { paska: 'spona9', sirka: 9, tl: 0.8, roztec: 40 }, krab: { a: 70, b: 70 } }),
    P('kamera60', 'Podložka', 'Sloupek Ø 60 – patice kamery (3 šrouby)', '3 samořezné šrouby na Ø 70, kabel sloupem do patice',
      { nazev: 'Sloupek Ø 60 – kamera', sedlo: { D: 60, uhel: 45 }, deska: { W: 100, H: 100, r: 50, nad: 11, tvar: 'kruh' }, telo: { boky: 'plne' },
        upev: { rad: 2, roztec: 80 }, krab: { vzor: 'kruh', a: 70, n: 3, natoceni: 0, prvek: 'samorez' }, kabel: { d: 12 } }),
    P('pir32', 'Podložka', 'Trubka Ø 32 – pohybové čidlo', 'malá deska 60 × 60, 2 stahovací pásky 3,6, samořezné šrouby M3',
      { nazev: 'Trubka Ø 32 – čidlo', sedlo: { D: 32, uhel: 60 }, deska: { W: 60, H: 60, r: 5, tl: 3, nad: 9 }, telo: { boky: 'plne' },
        upev: { druh: 'stahovaci', paska: 'stah36', sirka: 3.6, tl: 1.1, rad: 2, roztec: 34 }, krab: { vzor: 'dvaSvisle', a: 0, b: 45, prvek: 'samorez', zavit: 'M3', hloubka: 6 },
        kabel: { d: 6 }, mech: { hmotnost: 0.3, vylozeni: 25, treni: 'plast_plast' } }),
    P('vesa100', 'Podložka', 'VESA 100 na sloup Ø 60 – drážky pro VESA 75', 'deska 120 × 120, matice M4, drážky 75–100',
      { nazev: 'VESA 75/100 – sloup Ø 60', sedlo: { D: 60, uhel: 45 }, deska: { W: 120, H: 120, r: 8, nad: 12 }, upev: { roztec: 40 },
        krab: { a: 87.5, b: 87.5, drazka: 18 }, kabel: { pouzit: false }, mech: { hmotnost: 3, vylozeni: 50 } }),
    P('mrizka', 'Podložka', 'Univerzální děrovaná deska 120 × 120 na Ø 48', 'mřížka průchozích otvorů po 20 mm',
      { nazev: 'Děrovaná deska – sloup Ø 48', deska: { W: 120, H: 120, r: 8, nad: 12 }, upev: { roztec: 60 },
        krab: { vzor: 'mrizka', mrizka: 20, prvek: 'pruchozi' }, kabel: { pouzit: false } }),
    P('dve_nad_sebou', 'Podložka', 'Dvě krabice 80 × 80 nad sebou – Ø 48', 'deska 80 × 180, 2 sady otvorů, 3 spony',
      { nazev: 'Dvě krabice nad sebou – Ø 48', deska: { W: 80, H: 180, r: 6, nad: 11 }, upev: { rad: 3, roztec: 45 },
        krab: { a: 60, b: 60, pocet: 2, rozestup: 90 }, kabel: { pouzit: false } }),
    P('rychlo', 'Podložka', 'Rychloupínací rybina – krabice 100 × 100 na Ø 48', 'zasouvací adaptér na záda krabice se západkou',
      { nazev: 'Rychloupínací – krabice 100 × 100', deska: { nad: 12 }, rychlo: { pouzit: true }, kabel: { u: 30, v: 0 } }),
    P('striska', 'Podložka', 'Krabice se stříškou a těsněním – Ø 48', 'deska 100 × 130, stříška 80 mm, drážka těsnění, štítek',
      { nazev: 'Krabice se stříškou – Ø 48', deska: { W: 100, H: 130, nad: 11 }, upev: { rad: 2, roztec: 80 },
        krab: { vyska: 100, posun: -15 }, striska: { pouzit: true }, tesneni: { pouzit: true, okraj: 2 }, kabel: { v: -15 } }),
    P('deleni', 'Podložka', 'Dvě krabice 150 × 110 nad sebou – deska dělená na 2 díly', 'deska 150 × 300 pro tiskárnu 220 mm, rybiny a kolíky',
      { nazev: 'Dvě krabice 150 × 110 – dělená deska', sedlo: { D: 60, uhel: 45 }, deska: { W: 150, H: 300, r: 8, tl: 5, nad: 12 },
        upev: { druh: 'spona', paska: 'paska20', sirka: 20, tl: 0.7, rad: 2, roztec: 140 }, krab: { a: 128, b: 88, zavit: 'M5', pocet: 2, rozestup: 140 }, deleni: { pouzit: true },
        kabel: { pouzit: false }, mech: { hmotnost: 4 } }),
    P('kuzel_din', 'Tvar sloupu', 'Kuželový stožár VO Ø 114 – DIN lišta', 'úbytek 12 mm/m, nerezová páska, tištěná lišta TS35',
      { nazev: 'Stožár VO Ø 114 – DIN lišta', sloup: { tvar: 'kuzel', ubytek: 12 }, sedlo: { D: 114, uhel: 40, vlozka: 1.5 }, deska: { W: 130, H: 100, r: 6, nad: 12 },
        upev: { druh: 'spona', paska: 'paska20', sirka: 20, tl: 0.7, rad: 2, roztec: 60 }, krab: { vzor: 'din', a: 90, prvek: 'matice', zavit: 'M5', dinTisk: true }, kabel: { pouzit: false }, mech: { treni: 'pryz_ocel' } }),
    P('jekl60', 'Tvar sloupu', 'Jekl 60 × 60 – rozvodnice 4 moduly', 'hranatý U-třmen M8, deska 130 × 200',
      { nazev: 'Jekl 60 × 60 – rozvodnice', sloup: { tvar: 'hranol', a: 60, b: 60, rRohu: 4, hObj: 10 }, deska: { W: 130, H: 200, r: 8, tl: 5, nad: 10 }, telo: { boky: 'zebra', zeber: 4 },
        upev: { druh: 'trmen', zavit: 'M8', rad: 2, roztec: 120 }, krab: { vzor: 'dvaSvisle', a: 0, b: 170, zavit: 'M5' } }),
    P('jekl40_roh', 'Tvar sloupu', 'Jekl 40 × 40 na roh – čidlo PIR', 'deska na hraně jeklu (45°), stahovací pásky',
      { nazev: 'Jekl 40 na roh – PIR', sloup: { tvar: 'hranol', a: 40, b: 40, rRohu: 3, naRoh: true, hObj: 14 }, deska: { W: 70, H: 90, r: 6, nad: 11 }, telo: { boky: 'plne' },
        upev: { druh: 'stahovaci', paska: 'stah48', sirka: 4.8, tl: 1.3, rad: 2, roztec: 66 }, krab: { vzor: 'dvaSvisle', b: 45, prvek: 'samorez', zavit: 'M3', hloubka: 6 }, kabel: { d: 6 }, mech: { hmotnost: 0.3 } }),
    P('osmiuhelnik', 'Tvar sloupu', 'Osmiboký stožár 120 – krabice 150 × 110', 'sedlo na plochy mnohoúhelníku, nerezová páska',
      { nazev: 'Osmiboký stožár 120 – krabice', sloup: { tvar: 'polygon', n: 8 }, sedlo: { D: 120, uhel: 50 }, deska: { W: 150, H: 110, r: 8, nad: 12 },
        upev: { druh: 'spona', paska: 'paska20', sirka: 20, tl: 0.7, rad: 2, roztec: 50 }, krab: { a: 128, b: 88 } }),
    P('drevo120', 'Tvar sloupu', 'Dřevěný sloup Ø 120 – krabice 100 × 100', 'zubaté sedlo s velkou vůlí, 2 vruty 5 mm, vložky',
      { nazev: 'Dřevěný sloup Ø 120 – krabice', sloup: { tvar: 'drevo', zuby: 2 }, sedlo: { D: 120, uhel: 40 }, deska: { nad: 10 }, upev: { druh: 'vruty', d: 5, rad: 2, roztec: 30 },
        krab: { prvek: 'vlozka' }, kabel: { u: 0, v: 0 }, vule: { sedlo: 4 }, mech: { treni: 'plast_drevo' } }),
    P('objimka48_dve', 'Objímka', 'Objímka Ø 48 – dvě krabice 80 × 80 proti sobě', 'desky na obou půlkách, 2 závitové tyče M6 s maticemi',
      { nazev: 'Objímka Ø 48 – dvě krabice', dil: 'objimka', deska: { W: 90, H: 80, r: 6, nad: 9 }, telo: { boky: 'plne' }, objimka: { deskaDole: true, zavit: 'M6', sroubu: 1 },
        krab: { a: 60, b: 60 }, kabel: { pouzit: false } }),
    P('objimka60', 'Objímka', 'Objímka Ø 60 – krabice 100 × 100', 'dvě půlky, 4 šrouby M6, matice v kapsách',
      { nazev: 'Objímka Ø 60 – krabice 100 × 100', dil: 'objimka', sedlo: { D: 60 }, deska: { nad: 10 }, telo: { boky: 'plne' }, kabel: { pouzit: false }, mech: { treni: 'plast_ocel' } }),
    P('objimka_jekl', 'Objímka', 'Objímka na jekl 50 × 50 – krabice 100 × 100', 'hranatá objímka, šrouby M6',
      { nazev: 'Objímka jekl 50 – krabice', dil: 'objimka', sloup: { tvar: 'hranol', a: 50, b: 50, rRohu: 4 }, deska: { nad: 9 }, telo: { boky: 'plne' }, kabel: { pouzit: false } }),
    P('klip25', 'Klip', 'Klip Ø 25 – malé světlo / čidlo', 'zacvakne se na trubku, deska 50 × 50, samořez M3',
      { nazev: 'Klip Ø 25 – čidlo', dil: 'klip', sedlo: { D: 25 }, deska: { W: 50, H: 50, r: 5, tl: 3, nad: 8 }, telo: { boky: 'plne' }, upev: { druh: 'zadne' },
        krab: { vzor: 'stred', prvek: 'samorez', zavit: 'M3', hloubka: 5 }, kabel: { pouzit: false }, mech: { hmotnost: 0.15, vylozeni: 20, bocni: 5 } }),
    P('klip32', 'Klip', 'Klip Ø 32 s páskou – krabička 60 × 60', 'zacvakne se a pojistí stahovací páskou 7,6',
      { nazev: 'Klip Ø 32 – krabička', dil: 'klip', sedlo: { D: 32 }, deska: { W: 60, H: 60, r: 5, tl: 3, nad: 11 }, telo: { boky: 'plne' },
        upev: { druh: 'stahovaci', paska: 'stah76', sirka: 7.6, tl: 1.8, rad: 1, roztec: 0 }, krab: { vzor: 'dvaSvisle', b: 45, prvek: 'samorez', zavit: 'M3', hloubka: 5 },
        kabel: { pouzit: false }, mech: { hmotnost: 0.3, vylozeni: 25 } }),
    P('konzola60', 'Konzola', 'Konzola 60 mm od sloupu Ø 48 – krabice 100 × 100', 'krabice dál od sloupu, aby šlo otevřít víko',
      { nazev: 'Konzola 60 mm – krabice 100 × 100', dil: 'konzola', konzola: { odstup: 60 }, deska: { nad: 11 }, kabel: { pouzit: false }, mech: { hmotnost: 1 } }),
    P('konzola_bok', 'Konzola', 'Konzola s bočním posunem 30 mm – Ø 48', 'krabice vedle sloupu (obejde jinou krabici)',
      { nazev: 'Konzola s posunem – Ø 48', dil: 'konzola', konzola: { odstup: 50, bocne: 25 }, deska: { nad: 11 }, kabel: { pouzit: false }, mech: { hmotnost: 1 } }),
    P('sklon_kamera', 'Skloněná', 'Kamera na sloupku Ø 60 – sklon 20° dolů', 'patice 3 šrouby, deska skloněná podél sloupu',
      { nazev: 'Kamera skloněná 20° – Ø 60', dil: 'sklon', sedlo: { D: 60, uhel: 45 }, deska: { W: 100, H: 100, r: 50, nad: 11, tvar: 'kruh', sklon: 20 }, telo: { boky: 'plne' },
        upev: { druh: 'stahovaci', paska: 'stah48', sirka: 4.8, tl: 1.3, rad: 2, roztec: 52 }, krab: { vzor: 'kruh', a: 70, n: 3, natoceni: 90, prvek: 'vlozka' }, kabel: { d: 10 }, mech: { hmotnost: 0.8 } }),
    P('sklon_panel', 'Skloněná', 'Malý solární panel na Ø 42 – sklon 35°', 'deska 120 × 120, 4 matice M5',
      { nazev: 'Solární panel 35° – Ø 42', dil: 'sklon', sedlo: { D: 42.4, uhel: 55 }, deska: { W: 120, H: 120, r: 6, nad: 11, sklon: 35 }, telo: { boky: 'plne' },
        upev: { druh: 'spona', paska: 'spona12', rad: 2, roztec: 50 }, krab: { a: 100, b: 100, zavit: 'M5' }, kabel: { pouzit: false }, mech: { hmotnost: 1, vitr: 20 } }),
    P('magnety', 'Uchycení', 'Magnety na ocelový sloup Ø 76 – krabice 80 × 80', '2 × 2 magnety 15 × 5 v kapsách, bez vrtání',
      { nazev: 'Magnety – Ø 76 – krabice 80 × 80', sedlo: { D: 76, uhel: 50 }, deska: { W: 80, H: 80, r: 6, nad: 11 }, upev: { druh: 'magnety', magnetD: 15, magnetH: 5, magnetu: 2, rad: 2, roztec: 40 },
        krab: { a: 60, b: 60 }, kabel: { pouzit: false }, mech: { hmotnost: 0.6, bocni: 10 } }),
    P('vhb_jekl', 'Uchycení', 'Lepicí páska VHB na jekl 40 × 40 – čidlo', 'vybrání pro pásku 1,1 mm',
      { nazev: 'VHB – jekl 40 – čidlo', sloup: { tvar: 'hranol', a: 40, b: 40, rRohu: 3, hObj: 6 }, deska: { W: 60, H: 60, r: 5, tl: 3, nad: 8 }, telo: { boky: 'plne' },
        upev: { druh: 'vhb' }, krab: { vzor: 'dvaSvisle', b: 45, prvek: 'samorez', zavit: 'M3', hloubka: 5 }, kabel: { pouzit: false }, mech: { hmotnost: 0.2, vylozeni: 20, bocni: 5 } }),
    P('nyt89', 'Uchycení', 'Šrouby do nýtovacích matic – stožár Ø 89', '2 šrouby M6 do nýtovacích matic, krabice 100 × 100',
      { nazev: 'Nýtovací matice – Ø 89', sedlo: { D: 89, uhel: 40 }, deska: { nad: 12 }, upev: { druh: 'nyt', nytZavit: 'M6', rad: 2, roztec: 30 }, kabel: { pouzit: false } }),
    P('lanko', 'Uchycení', 'Ocelové lanko Ø 3 – sloup Ø 60', 'kruhové průvlaky pro lanko se svorkou',
      { nazev: 'Lanko – sloup Ø 60', sedlo: { D: 60, uhel: 45 }, deska: { nad: 11 }, upev: { druh: 'spona', paska: 'lanko3', sirka: 3, tl: 3, rad: 2, roztec: 50 } }),
    P('tripod', 'Uchycení', 'Stativový závit 1/4" – kamera na Ø 32', 'matice 1/4" v šachtě, klip na trubku',
      { nazev: 'Stativ 1/4" – klip Ø 32', dil: 'klip', sedlo: { D: 32 }, deska: { W: 50, H: 50, r: 25, tl: 3, nad: 10, tvar: 'kruh' }, telo: { boky: 'plne' }, upev: { druh: 'zadne' },
        krab: { vzor: 'stred', prvek: 'matice', zavit: '1/4"' }, kabel: { pouzit: false }, mech: { hmotnost: 0.2, vylozeni: 30, bocni: 5 } }),
  ];

  const kopie = G.kopie;
  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    const q = r.p;
    if (q.upev.paska !== 'vlastni' && PASKY[q.upev.paska] && PASKY[q.upev.paska].druh !== q.upev.druh && (q.upev.druh === 'spona' || q.upev.druh === 'stahovaci')) q.upev.paska = 'vlastni';
    q.stitek.text = String(q.stitek.text).slice(0, 40);
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }

  /* ---------------- 2D pomocníci (body [x, z] proti směru hodinových ručiček) ---------------- */
  const stupneSedla = s => [...new Set([s.s1, s.s2, s.s3].filter(x => x > 0))].sort((a, b) => a - b);
  function dutinaStupne(Rs, th) {
    const kr = [{ c: -Rs[0], r: Rs[0] }], hrany = [];
    for (let i = 1; i < Rs.length; i++) {
      const p = kr[i - 1], x = p.r * Math.sin(th), z = p.c + p.r * Math.cos(th);
      hrany.push({ x, z });
      kr.push({ c: z - Math.sqrt(Math.max(0, Rs[i] * Rs[i] - x * x)), r: Rs[i] });
    }
    const n = kr[kr.length - 1];
    return { kruhy: kr, hrany, xe: n.r * Math.sin(th), ze: n.c + n.r * Math.cos(th) };
  }
  /** Zaoblený obdélník A × B (střed 0, 0), poloměr rohů r. */
  function zaoblenyObdelnik(A, B, r, n = 8) {
    r = Math.max(0, Math.min(r, A / 2 - 0.01, B / 2 - 0.01));
    const b = [];
    for (const [cx, cy, a0] of [[A / 2 - r, B / 2 - r, 0], [-A / 2 + r, B / 2 - r, 90], [-A / 2 + r, -B / 2 + r, 180], [A / 2 - r, -B / 2 + r, 270]]) {
      if (r < 0.01) { b.push([cx, cy]); continue; }
      for (let i = 0; i <= n; i++) { const a = rad(a0 + 90 * i / n); b.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    }
    return b;
  }
  /** Pravidelný n-úhelník, apotéma ap, vrchol v úhlu a0 (rad, od +x). */
  const mnohouhelnik = (n, ap, a0) => Array.from({ length: n }, (_, i) => { const R = ap / Math.cos(Math.PI / n), a = a0 + 2 * Math.PI * i / n; return [R * Math.cos(a), R * Math.sin(a)]; });
  const otocBody = (b, a) => b.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
  const posunBody = (b, dx, dy) => b.map(([x, y]) => [x + dx, y + dy]);
  /** Horní hranice polygonu nad x (max z průsečíků hran), −∞ mimo. */
  function horniZ(b, x) {
    let z = -Infinity;
    for (let i = 0; i < b.length; i++) {
      const [x0, z0] = b[i], [x1, z1] = b[(i + 1) % b.length];
      if ((x >= Math.min(x0, x1) - 1e-9) && (x <= Math.max(x0, x1) + 1e-9)) {
        const t = Math.abs(x1 - x0) < 1e-12 ? 0 : (x - x0) / (x1 - x0);
        z = Math.max(z, Math.abs(x1 - x0) < 1e-12 ? Math.max(z0, z1) : z0 + (z1 - z0) * t);
      }
    }
    return z;
  }
  /** Poloviční šířka (max |x|) polygonu ve výšce z. */
  function polosirka(b, z) {
    let x = 0;
    for (let i = 0; i < b.length; i++) {
      const [x0, z0] = b[i], [x1, z1] = b[(i + 1) % b.length];
      if (z >= Math.min(z0, z1) - 1e-9 && z <= Math.max(z0, z1) + 1e-9) {
        const t = Math.abs(z1 - z0) < 1e-12 ? 0 : (z - z0) / (z1 - z0);
        x = Math.max(x, Math.abs(x0 + (x1 - x0) * t), Math.abs(z1 - z0) < 1e-12 ? Math.max(Math.abs(x0), Math.abs(x1)) : 0);
      }
    }
    return x;
  }
  /** Bod polygonu na paprsku ze středu (0, zc) pod úhlem a od +z (doprava kladně). */
  function paprsek(b, zc, a) {
    const dx = Math.sin(a), dz = Math.cos(a);
    let best = null;
    for (let i = 0; i < b.length; i++) {
      const [x0, z0] = b[i], [x1, z1] = b[(i + 1) % b.length];
      const ex = x1 - x0, ez = z1 - z0, det = dx * (-ez) - dz * (-ex);
      if (Math.abs(det) < 1e-12) continue;
      const qx = x0, qz = z0 - zc;
      const t = (qx * (-ez) - qz * (-ex)) / det, s = (dx * qz - dz * qx) / det;
      if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9 && (!best || t < best.t)) best = { t, x: t * dx, z: zc + t * dz };
    }
    return best;
  }
  /** Obrys desky (souřadnice desky u, v kolem středu), konvexní. */
  function obrysDesky(tvar, W, H, r) {
    if (tvar === 'kruh') return Array.from({ length: 96 }, (_, i) => { const a = 2 * Math.PI * i / 96; return [W / 2 * Math.cos(a), H / 2 * Math.sin(a)]; });
    if (tvar === 'oval') return zaoblenyObdelnik(W, H, Math.min(W, H) / 2, 16);
    if (tvar === 'sestiuhelnik' || tvar === 'osmiuhelnik') {
      const n = tvar === 'sestiuhelnik' ? 6 : 8;
      const b = mnohouhelnik(n, 1, n === 6 ? 0 : Math.PI / 8);
      const mx = Math.max(...b.map(q => Math.abs(q[0]))), my = Math.max(...b.map(q => Math.abs(q[1])));
      return b.map(([x, y]) => [x / mx * W / 2, y / my * H / 2]);
    }
    return zaoblenyObdelnik(W, H, r);
  }
  /** Leží bod (u, v) v obrysu aspoň `okraj` od hrany? (obrys konvexní, proti směru ručiček) */
  function vObrysu(b, u, v, okraj = 0) {
    for (let i = 0; i < b.length; i++) {
      const [x0, y0] = b[i], [x1, y1] = b[(i + 1) % b.length];
      const ex = x1 - x0, ey = y1 - y0, l = Math.hypot(ex, ey);
      if (l < 1e-12) continue;
      if ((ex * (v - y0) - ey * (u - x0)) / l < okraj - 1e-9) return false;
    }
    return true;
  }

  /* ---------------- odvozené rozměry ---------------- */
  function odvozene(p) {
    const s = p.sedlo, d = p.deska, sl = p.sloup, o = { dil: p.dil, tvar: sl.tvar };
    const rot = p.orient.otoceni === 90;
    o.Lx = rot ? d.H : d.W; o.Ly = rot ? d.W : d.H;
    o.td = Math.min(d.tl, d.nad);
    o.Zt = d.nad + (p.dil === 'konzola' ? p.konzola.odstup : 0);
    o.bx = p.dil === 'konzola' ? p.konzola.bocne : 0;
    o.sklon = p.dil === 'sklon' ? rad(d.sklon) : 0;
    o.rDesky = Math.max(0, Math.min(d.r, o.Lx / 2 - 0.5, o.Ly / 2 - 0.5));
    o.chyby = [];
    const kulaty = sl.tvar === 'kruh' || sl.tvar === 'kuzel' || sl.tvar === 'drevo';
    let druh = kulaty ? p.druh : 'tvar';
    if (kulaty && (p.dil === 'objimka' || p.dil === 'klip') && druh !== 'valec') druh = 'valec';
    o.druh = druh;
    o.boky = p.dil === 'sklon' ? 'plne' : p.telo.boky;
    const vhb = p.upev.druh === 'vhb' && p.dil !== 'objimka' && p.dil !== 'klip' ? p.upev.vhbTl : 0;
    const tp = s.vlozka + vhb, v = p.vule.sedlo / 2;
    o.tp = tp; o.vhb = vhb;
    const ob = p.objimka;
    o.okraj = p.dil === 'objimka' ? ob.tl + ob.usi : p.dil === 'klip' ? p.klip.tl : s.okraj;
    const xMax = o.Lx / 2 - o.okraj;
    /** Plocha desky (u, v) → model (x, y); u konzoly s bočním posunem. U skloněné desky v rámu desky. */
    o.naModel = (u, w) => (rot ? [-w + o.bx, u] : [u + o.bx, w]);
    o.smerModel = (du, dv) => (rot ? [-dv, du] : [du, dv]);
    o.gObj = p.dil === 'objimka' ? ob.mezera / 2 + v : 0;
    const hz = sl.tvar === 'drevo' && druh === 'valec' ? sl.zuby : 0;
    o.hz = hz;

    if (druh === 'valec') {
      const Rs = s.D / 2 + tp + v + hz;
      const aU = rad(s.uhel), aMax = xMax >= Rs ? Math.PI / 2 : xMax > 0 ? Math.asin(xMax / Rs) : 0;
      let a = Math.min(aU, aMax);
      if (p.dil === 'objimka') a = Math.acos(Math.min(1, o.gObj / Rs));
      if (p.dil === 'klip') a = Math.PI / 2;
      o.Rs = Rs; o.alfa = a; o.oriznuto = p.dil !== 'objimka' && p.dil !== 'klip' && a < aU - 1e-6;
      o.dutina = { typ: 'kruhy', kruhy: [{ c: -Rs, r: Rs }] };
      o.xe = Rs * Math.sin(a); o.ze = -Rs * (1 - Math.cos(a));
      o.zOsa = -(s.D / 2 + tp + hz);
      o.kSedla = a > 1e-3 ? a / Math.sin(a) : 1;
      o.xSloup = s.D / 2 + tp; o.obvod = Math.PI * s.D; o.zc = -Rs;
      if (hz > 0) {
        // zuby (hroty do dřeva) podél sloupu, lichý počet – jeden ve vrcholu; jen do ±35° (tisk bez převisu)
        const krok = 2 * Math.asin(Math.min(1, 1.3 * hz / Rs)) * 1.6, nz = Math.floor(Math.min(rad(35), a - rad(6)) / krok);
        o.zuby = []; for (let i = -nz; i <= nz; i++) o.zuby.push(i * krok);
      }
    } else if (druh === 'v') {
      const b = rad(s.uhelV / 2), rmax = s.Dmax / 2 + tp;
      o.beta = b;
      o.xe = rmax * Math.cos(b) + Math.max(3, 0.12 * rmax);
      o.ze = -o.xe / Math.tan(b);
      o.dutina = { typ: 'v', beta: b };
      o.osaPro = D => -(D / 2 + tp) / Math.sin(b);
      o.zOsa = o.osaPro(s.D);
      o.kSedla = 1 / Math.sin(b);
      if (o.xe > xMax + 1e-6) o.chyby.push('vSirka');
      o.xSloup = s.D / 2 + tp; o.obvod = Math.PI * s.D; o.zc = o.zOsa;
    } else if (druh === 'stupne') {
      const st = stupneSedla(s);
      o.stupne = st;
      const Rs = st.map(x => x / 2 + tp + v);
      const tU = rad(s.uhel), Rn = Rs[Rs.length - 1];
      const tMax = xMax >= Rn ? Math.PI / 2 : xMax > 0 ? Math.asin(xMax / Rn) : 0;
      const th = Math.min(tU, tMax);
      o.alfa = th; o.oriznuto = th < tU - 1e-6;
      const ds = dutinaStupne(Rs, th);
      o.dutina = { typ: 'kruhy', kruhy: ds.kruhy };
      o.hranyStupnu = ds.hrany;
      o.xe = ds.xe; o.ze = ds.ze;
      o.osaStupne = i => {
        const rc = st[i] / 2 + tp;
        if (i === 0) return -rc;
        const h = ds.hrany[i - 1];
        return h.z - Math.sqrt(Math.max(0, rc * rc - h.x * h.x));
      };
      let iD = st.findIndex(x => Math.abs(x - s.D) < 1);
      o.stupenD = iD;
      if (iD < 0) { iD = 0; for (let i = 0; i < st.length; i++) if (Math.abs(st[i] - s.D) < Math.abs(st[iD] - s.D)) iD = i; }
      o.zOsa = o.osaStupne(iD);
      o.kSedla = th > 1e-3 ? th / Math.sin(th) : 1;
      o.xSloup = s.D / 2 + tp; o.obvod = Math.PI * s.D; o.zc = o.zOsa;
    } else {
      // hranatý / mnohoboký: dutina = obrys sloupu + vůle (+ vložka), horní bod v z = 0
      let dut, sloupB;
      if (sl.tvar === 'hranol') {
        dut = zaoblenyObdelnik(sl.a + 2 * (v + tp), sl.b + 2 * (v + tp), sl.rRohu + v + tp);
        sloupB = zaoblenyObdelnik(sl.a + 2 * tp, sl.b + 2 * tp, sl.rRohu + tp);
        if (sl.naRoh) { dut = otocBody(dut, Math.PI / 4); sloupB = otocBody(sloupB, Math.PI / 4); }
        o.obvod = 2 * (sl.a + sl.b) - (8 - 2 * Math.PI) * sl.rRohu;
        o.kSedla = sl.naRoh ? Math.SQRT2 : 1;
      } else {
        const n = sl.n, a0 = sl.naRoh ? Math.PI / 2 : Math.PI / 2 + Math.PI / n;
        dut = mnohouhelnik(n, s.D / 2 + v + tp, a0);
        sloupB = mnohouhelnik(n, s.D / 2 + tp, a0);
        o.obvod = n * s.D * Math.tan(Math.PI / n);
        o.kSedla = 1.15;
      }
      const top = Math.max(...dut.map(q => q[1]));
      dut = posunBody(dut, 0, -top);
      o.zc = -top;
      const topS = Math.max(...sloupB.map(q => q[1]));
      o.zOsa = -topS;                                        // sloup se opře o horní bod dutiny
      o.sloupBody = sloupB;                                  // kolem středu sloupu
      o.dutina = { typ: 'poly', body: dut };
      o.xSloup = Math.max(...sloupB.map(q => Math.abs(q[0])));
      let ze;
      if (p.dil === 'objimka') ze = o.zc + o.gObj;
      else if (sl.tvar === 'hranol') ze = -Math.min(sl.hObj, (top - Math.min(...dut.map(q => q[1]))) * 0.95);
      else { const pr = paprsek(dut, o.zc, rad(s.uhel)); ze = pr ? pr.z : o.zc; }
      // šířka desky omezí obejmutí
      let xe = polosirka(dut, ze);
      o.oriznuto = false;
      if (p.dil !== 'objimka' && xe > xMax) {
        let a = ze, b = 0;
        for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (polosirka(dut, m) > xMax) a = m; else b = m; }
        ze = b; xe = polosirka(dut, ze); o.oriznuto = true;
      }
      o.ze = ze; o.xe = xe;
      o.alfa = Math.atan2(xe, ze - o.zc);
    }
    o.Rekv = o.obvod / (2 * Math.PI);
    o.R = o.druh === 'tvar' ? o.Rekv : s.D / 2;

    /* kuželový sloup: dutina se škáluje kolem vrcholu sedla (z = 0) podél osy Y */
    o.kuzel = null;
    if (sl.tvar === 'kuzel') {
      const Rp = s.D / 2 + tp, k = sl.ubytek / 2000;
      const sc = y => Math.max(0.2, (Rp - k * y) / Rp);
      o.kuzel = { k, sc, s0: sc(-o.Ly / 2 - 2), s1: sc(o.Ly / 2 + 2) };
      o.kuzel.smax = Math.max(o.kuzel.s0, o.kuzel.s1);
    }

    /* tělo */
    if (p.dil === 'klip') {
      const a = rad(p.klip.uhel), Rs = o.Rs || o.xe;
      const aN = a - Math.min(0.5, p.klip.nabeh / Rs);   // konec vnitřního oblouku před náběhem = nejužší místo
      o.klip = { alfa: a, aN, tl: p.klip.tl, Rs, otvor: 2 * (Rs + 0.15) * Math.sin(aN), zOtvor: o.zc + (Rs + 0.15) * Math.cos(aN), zMin: o.zc + (Rs + p.klip.tl) * Math.cos(a), nabeh: p.klip.nabeh };
      o.klip.zMinVnitrni = o.zc + Rs * Math.cos(a);
      const kl = o.klip;
      kl.delta = Math.max(0, (s.D - kl.otvor) / 2);
      kl.L = Math.max(2, Rs * (a - Math.PI / 2) + Rs * 0.8);
      kl.eps = 1.5 * kl.tl * kl.delta / (kl.L * kl.L);
    }
    o.xo = p.dil === 'objimka' ? o.xe + o.okraj : o.xe + o.okraj;
    const hR = o.Lx / 2 + o.bx, hL = o.Lx / 2 - o.bx;
    o.hR = hR; o.hL = hL;
    if (o.xo > Math.min(hR, hL) + 1e-6 && !o.bx) o.chyby.push('uzka');
    o.hNadOsou = o.Zt - o.zOsa;
    o.zSpodek = p.dil === 'klip' ? Math.min(o.ze, o.klip.zMin) : o.ze;
    o.vyska = o.Zt - o.zSpodek;

    /* bok: přímka z hrany sedla (±xo, ze) k okraji desky (hR / −hL, Zt − td) */
    const zB = o.Zt - o.td;
    o.zB = zB;
    const hS = x => (x >= 0 ? hR : hL);
    o.zBok = x => {
      const ax = Math.abs(x), h = hS(x);
      if (ax <= o.xo || Math.abs(h - o.xo) < 1e-6) return o.ze;
      if (h < o.xo) return o.ze;
      return o.ze + (zB - o.ze) * Math.min(1, (ax - o.xo) / (h - o.xo));
    };
    o.xBoku = (z, strana = 1) => {
      const h = strana > 0 ? hR : hL;
      if (Math.abs(h - o.xo) < 1e-6 || z <= o.ze) return o.xo;
      if (z >= zB) return h;
      return o.xo + (h - o.xo) * (z - o.ze) / (zB - o.ze);
    };
    /** Spodní hranice dutiny (strop sedla) v místě x – nad ní je materiál; u kužele nejvyšší (nejširší konec). */
    const zDut0 = x => {
      const ax = Math.abs(x);
      if (o.dutina.typ === 'v') return -ax / Math.tan(o.dutina.beta);
      if (o.dutina.typ === 'poly') return horniZ(o.dutina.body, x);
      let z = -Infinity;
      for (const k of o.dutina.kruhy) if (ax < k.r) z = Math.max(z, k.c + Math.sqrt(k.r * k.r - ax * ax));
      return z;
    };
    o.zDutiny = x => (o.kuzel ? o.kuzel.smax * zDut0(x / o.kuzel.smax) : zDut0(x));
    o.zDna = x => {
      const ax = Math.abs(x);
      if (o.boky === 'zebra' && ax <= o.xo && o.strecha && o.strecha.c - o.strecha.k * ax < zB - 0.01) return zB;
      if (ax <= o.xe) return Math.max(o.ze, o.zDutiny(x));
      if (ax <= o.xo) return o.ze;
      return o.boky === 'zebra' ? zB : o.zBok(x);
    };

    /* skloněná deska: rám desky (líc v z = Zt) → model; zvedá se, aby nejnižší spodek desky zůstal v Zt − td */
    if (o.sklon) {
      const t = o.sklon, c = Math.cos(t), sn = Math.sin(t), Zt = o.Zt;
      o.zdvih = (o.Ly / 2) * sn + o.td * c - o.td;
      o.doP = (x, y, z) => [x, y * c - (z - Zt) * sn, y * sn + (z - Zt) * c + Zt + o.zdvih];
      // matice pro manifold (sloupcově 4 × 4)
      o.Tm = [1, 0, 0, 0, 0, c, sn, 0, 0, -sn, c, 0, 0, Zt * sn, Zt - Zt * c + o.zdvih, 1];
      // inverze: transponovaná rotace a −Rᵀ·t
      const m = o.Tm, tx = m[12], ty = m[13], tz = m[14];
      o.TmInv = [1, 0, 0, 0, 0, c, -sn, 0, 0, sn, c, 0, -tx, -(c * ty + sn * tz), -(-sn * ty + c * tz), 1];
      o.zDeskySpodek = y => y * Math.tan(t) - o.td / c + Zt + o.zdvih;   // spodek desky (rovina) v modelu nad souřadnicí y
      o.hNadOsou = o.Zt + o.zdvih - o.zOsa;
      const rohy = [[-o.Lx / 2, -o.Ly / 2], [o.Lx / 2, o.Ly / 2]].flatMap(([x, y]) => [o.doP(x, y, Zt), o.doP(x, y, Zt - o.td)]);
      o.ySklon = [Math.min(...rohy.map(q => q[1])), Math.max(...rohy.map(q => q[1]))];
    } else {
      o.doP = (x, y, z) => [x, y, z];
    }

    /* ---- kabel ---- */
    const kb = p.kabel;
    o.kabel = null;
    if (kb.pouzit) {
      const [x, y] = o.naModel(kb.u, kb.v);
      o.kabel = { x, y, r: (kb.d + 0.5) / 2, kanal: kb.kanal && p.dil !== 'objimka' };
      if (o.kabel.kanal) {
        o.kabel.zKanal = 2 * o.kabel.r;
        o.kabel.yKonec = kb.smer === 'nahoru' ? o.Ly / 2 + 1 : -o.Ly / 2 - 1;
      }
    }

    /* ---- objímka: půlky, uši, šrouby ---- */
    o.obj = null;
    if (p.dil === 'objimka') {
      const z = ob.zavit, M = MATICE[z], Hh = HLAVY[z], dd = dZ(z);
      const xs = o.xe + ob.tl + ob.usi / 2;
      const nS = ob.sroubu, okr = Math.max(8, Hh.dk);
      const ys = Array.from({ length: nS }, (_, j) => (j + 0.5) * o.Ly / nS - o.Ly / 2);   // uprostřed stejných úseků (mezi otvory krabice)
      void okr;
      const zDel = o.ze;                                      // spodek horní půlky (dělicí rovina)
      // dolní dutina: obrys sloupu + vůle, dole se sloupu dotýká (u dřeva bez zubů)
      const dPos = p.vule.sedlo;
      const dutDol = o.dutina.typ === 'kruhy' ? { typ: 'kruhy', c: o.zOsa + p.vule.sedlo / 2, r: o.Rs - hz } : { typ: 'poly', dz: dPos };
      const cDol = dutDol.typ === 'kruhy' ? dutDol.c : o.zc + dPos;
      const zTop2 = cDol - o.gObj;                            // vršek dolní půlky
      const hM = 3 + M.m + 0.4 + 3;                           // výška ucha horní půlky (pod maticí, matice, nad ní)
      const hU2 = ob.deskaDole ? hM : Math.max(Hh.k + 4, 7);
      o.obj = { zavit: z, d: dd, dOtv: dd + 0.5, M, H: Hh, xs, ys, zDel, zTop2, dPos, dutDol, cDol, hM, hU2, S: M.s + p.vule.matice, mezeraSkut: zDel - zTop2,
        nutZ0: zDel + 3, deskaDole: ob.deskaDole, matice: ob.matice, vl: VLOZKY[z] };
      o.obj.zSpod2 = dutDol.typ === 'kruhy' ? dutDol.c - dutDol.r - ob.tl - dutDol.r * 0.42 : Math.min(...o.dutina.body.map(q => q[1])) + dPos - ob.tl - 8;
      o.obj.vyska2 = ob.deskaDole ? o.vyska : zTop2 - o.obj.zSpod2;
      o.obj.zZrc = (zDel + zTop2) / 2;                        // rovina zrcadlení (deska i dole)
    }

    /* ---- duté jádro (žebra) ---- */
    if (o.boky === 'zebra') {
      const t = Math.max(2, p.telo.tlZebra), k = 1 / Math.tan(rad(44)), q = Math.sqrt(1 + k * k);
      let c;
      if (o.dutina.typ === 'v') { const b = o.dutina.beta, zad = x => t / Math.sin(b) - x / Math.tan(b) + k * x; c = Math.max(zad(0), zad(o.xe), zad(o.xo)); }
      else if (o.dutina.typ === 'poly') c = Math.max(...o.dutina.body.map(([x, z]) => z + k * Math.abs(x))) + t * q + 0.05;
      else c = Math.max(...o.dutina.kruhy.map(kr => kr.c + (kr.r + t) * q));
      if (o.kabel && o.kabel.kanal) c = Math.max(c, o.kabel.zKanal + t + 0.5);
      if (o.obj) c = Math.max(c, o.ze + o.obj.hM + k * o.xo);
      if (o.kuzel) c = c * o.kuzel.smax;
      o.strecha = { c, k, t, duto: c - k * o.xo < zB - 0.5 };
    }

    /* ---- upevnění ke sloupu ---- */
    const u = p.upev;
    const druhU = p.dil === 'objimka' ? 'objimka' : u.druh;
    o.upev = { druh: druhU, rady: [] };
    const nr = u.rad, ys = Array.from({ length: nr }, (_, j) => (j - (nr - 1) / 2) * u.roztec);
    if (druhU === 'spona' || druhU === 'stahovaci') {
      const pas = PASKY[u.paska] || null, kulatyT = !!(pas && pas.kulaty);
      const w = u.sirka, t = u.tl;
      const wt = kulatyT ? w + 1 : w + (druhU === 'spona' ? 0.8 : 0.6), ht = kulatyT ? w + 1 : t + 0.6;
      const c = kulatyT ? (p.diry === 'kapka' ? (Math.SQRT2 - 1) * wt / 2 : 0) : p.diry === 'kapka' ? Math.min(wt / 2, 3) : 0;
      let zt0 = Math.max(u.skin, o.kabel && o.kabel.kanal ? o.kabel.zKanal + 1.2 : 0);
      if (o.kuzel) zt0 = Math.max(zt0, u.skin * o.kuzel.smax);
      const zt1 = zt0 + c + ht;
      Object.assign(o.upev, { w, t, wt, ht, c, zt0, zt1, pas, kulaty: kulatyT, Tdov: pas ? pas.Tdov : (druhU === 'spona' ? 100 * w : 55 * w) });
      o.upev.xVen = Math.min(Math.max(hR, hL) + 1, Math.max(o.xBoku(zt1, 1), o.xBoku(zt1, -1)) + 0.6);
      if (o.sklon) o.upev.xVen = Math.max(hR, hL) + 2;
      o.upev.rady = ys.map(y => ({ y }));
      o.upev.nadMin = zt1 + o.td + 0.4;
      if (o.sklon) {
        // spodek skloněné desky nad řadami musí zůstat nad tunelem
        const zmin = Math.min(...ys.map(y => o.zDeskySpodek(y)));
        o.upev.nadMin = o.Zt - (zmin - (zt1 + 0.4));
      }
    } else if (druhU === 'trmen') {
      const M = MATICE[u.zavit], dd = dZ(u.zavit);
      const xL = o.xSloup + dd / 2 + 0.5;
      Object.assign(o.upev, { d: dd, dOtv: dd + 1, xL, rZap: (2.1 * dd + 1.5) / 2, hZap: u.zapust ? M.m + 1.6 : 0, m: M.m, s: M.s, hranaty: sl.tvar === 'hranol' });
      o.upev.rady = ys.map(y => ({ y }));
      o.upev.nadMin = 0;
    } else if (druhU === 'vruty') {
      const dd = u.d;
      Object.assign(o.upev, { d: dd, dOtv: dd + 0.5, rHlavy: dd, hZap: u.zapust ? dd + 0.3 : 0, zapustna: true });
      o.upev.rady = ys.map(y => ({ y }));
      o.upev.nadMin = 0;
    } else if (druhU === 'nyt') {
      const z = u.nytZavit, dd = dZ(z), Hh = HLAVY[z];
      Object.assign(o.upev, { zavit: z, d: dd, dOtv: dd + 0.4, rHlavy: (Hh.dk + 1) / 2, hZap: Hh.k + 0.5, zapustna: false });
      o.upev.rady = ys.map(y => ({ y }));
      o.upev.nadMin = Hh.k + 0.5 + 3;
    } else if (druhU === 'magnety') {
      const Dm = u.magnetD, hm = u.magnetH, nx = u.magnetu;
      // kapsy kolmo na stěnu sedla (u kulatého radiálně, do ±35°), u hranatého kolmo nahoru
      const pozice = [];
      if (o.dutina.typ === 'kruhy' && !o.zuby) {
        const k0 = o.dutina.kruhy[0], R0 = k0.r;                       // u stupňů nejmenší (horní) oblouk
        const aK = o.druh === 'stupne' && o.hranyStupnu.length ? Math.asin(Math.min(1, o.hranyStupnu[0].x / R0)) : o.alfa;
        const amax = Math.max(0, Math.min(rad(35), aK - Math.asin(Math.min(1, (Dm / 2 + 1.5) / R0))));
        const ang = nx === 1 ? [0] : nx === 2 ? [-amax / 2, amax / 2] : [-amax, 0, amax];
        // sag = o kolik klesne oblouk sedla na okraji kapsy – kapsa začne až pod ním, jinak by nad ní visel lem sedla
        const rKm = (Dm + 0.3) / 2, sag = R0 - Math.sqrt(Math.max(0, R0 * R0 - rKm * rKm));
        for (const a of ang) pozice.push({ a, x: R0 * Math.sin(a), z: k0.c + R0 * Math.cos(a), sag });
        o.upev.sirkaSedla = R0 * Math.sin(Math.min(aK, Math.PI / 2));
      } else {
        o.upev.sirkaSedla = o.xe;
        const xm = Math.max(0, o.xe - Dm / 2 - 1.5);
        const xs = nx === 1 ? [0] : nx === 2 ? [-xm / 2, xm / 2] : [-xm, 0, xm];
        const rKm = (Dm + 0.3) / 2;
        for (const x of xs) {
          const z = o.zDutiny(x);
          let sag = 0; for (let i = 0; i <= 16; i++) { const zz = o.zDutiny(x - rKm + i * rKm / 8); if (isFinite(zz)) sag = Math.max(sag, z - zz); }
          pozice.push({ a: 0, x, z, sag });
        }
      }
      Object.assign(o.upev, { Dm, hm, rK: (Dm + 0.3) / 2, hK: hm, pozice });
      o.upev.rady = ys.map(y => ({ y }));
      o.upev.nadMin = hm + 2 + o.td * 0;
      if (o.sklon) {
        // skloněná deska: líc nad kapsami (na nižším kraji kapsy) musí zůstat aspoň 2 mm nad dnem kapsy
        const zTop = Math.max(...pozice.map(m => m.z + hm * Math.cos(m.a)));
        const zFace = Math.min(...o.upev.rady.flatMap(r => [r.y - Dm / 2, r.y + Dm / 2].map(y => o.zDeskySpodek(y) + o.td / Math.cos(o.sklon))));
        o.upev.nadMin = Math.max(o.upev.nadMin, o.Zt - zFace + zTop + 2);
      }
    } else if (druhU === 'vhb') {
      o.upev.nadMin = 0;
    }

    /* ---- otvory krabice (souřadnice desky; u skloněné v rámu desky) ---- */
    const k = p.krab;
    o.krab = { prvek: k.prvek, zavit: k.zavit, d: dZ(k.zavit), otvory: [], naAdapteru: !!p.rychlo.pouzit };
    const Wb = k.sirka > 0 ? k.sirka : d.W, Hb = k.vyska > 0 ? k.vyska : d.H;
    o.krab.Wb = Wb; o.krab.Hb = Hb;
    o.obrysU = obrysDesky(d.tvar, d.W, d.H, o.rDesky);          // v souřadnicích desky (u, v)
    const pridejOtvor = (uu, vv, du, dv, role = 'krabice') => {
      const [x, y] = o.naModel(uu, vv), [dx, dy] = o.smerModel(du, dv);
      o.krab.otvory.push({ u: uu, v: vv, x, y, dx, dy, role });
    };
    if (k.vzor !== 'zadne' && k.vzor !== 'mrizka') {
      const n = k.pocet;
      for (let i = 0; i < n; i++) {
        const v0 = k.posun + (i - (n - 1) / 2) * k.rozestup;
        const pl = [];
        if (k.vzor === 'obdelnik') for (const su of [-1, 1]) for (const sv of [-1, 1]) { const l = Math.hypot(k.a, k.b) || 1; pl.push([su * k.a / 2, sv * k.b / 2, su * k.a / l, sv * k.b / l]); }
        else if (k.vzor === 'dvaSvisle') for (const sv of [-1, 1]) pl.push([0, sv * k.b / 2, 0, sv]);
        else if (k.vzor === 'dvaVodor' || k.vzor === 'din') for (const su of [-1, 1]) pl.push([su * k.a / 2, 0, su, 0]);
        else if (k.vzor === 'kruh') for (let j = 0; j < k.n; j++) { const f = rad(k.natoceni + 360 * j / k.n); pl.push([k.a / 2 * Math.cos(f), k.a / 2 * Math.sin(f), Math.cos(f), Math.sin(f)]); }
        else pl.push([0, 0, 0, 0]);
        for (const [uu, vv, du, dv] of pl) pridejOtvor(uu, vv + v0, du, dv);
      }
    }
    const kb2 = o.krab, dd = kb2.d, V = p.vule;
    kb2.dS = dd + V.sroub;
    kb2.drazka = k.vzor === 'stred' || k.vzor === 'mrizka' || k.prvek === 'keyhole' ? 0 : k.drazka;
    if (k.prvek === 'matice') {
      const M = MATICE[k.zavit];
      kb2.s = M.s; kb2.m = M.m; kb2.S = M.s + V.matice; kb2.E = kb2.S * 2 / Math.sqrt(3);
      kb2.z1 = o.Zt - k.stena; kb2.hloubka = k.stena + kb2.m + 0.5; kb2.rN = kb2.E / 2 + 2.4; kb2.rStopa = kb2.E / 2;
    } else if (k.prvek === 'vlozka') {
      const L = VLOZKY[k.zavit];
      kb2.Dv0 = L.D; kb2.Lv0 = L.L; kb2.D = L.D + V.vlozka;
      kb2.hl = k.hloubka > 0 ? k.hloubka : L.L + 1; kb2.hloubka = kb2.hl + kb2.D / 2 + 0.8; kb2.rN = kb2.D / 2 + 2.4; kb2.rStopa = kb2.D / 2;
    } else if (k.prvek === 'samorez') {
      kb2.D = k.pilot > 0 ? k.pilot : Math.round(0.8 * dd * 10) / 10;
      kb2.hl = k.hloubka > 0 ? k.hloubka : Math.ceil(2.5 * dd); kb2.hloubka = kb2.hl + kb2.D / 2 + 0.8; kb2.rN = kb2.D / 2 + 2.4; kb2.rStopa = kb2.D / 2;
    } else if (k.prvek === 'keyhole') {
      const Hh = HLAVY[k.zavit];
      kb2.dc = Hh.dc + 0.6; kb2.kc = Hh.kc; kb2.Lk = Hh.dc + 2; kb2.wk = dd + 0.6;
      kb2.hloubka = k.stena + Hh.kc + 0.6 + 1.6; kb2.rN = kb2.dc / 2 + 2.4; kb2.rStopa = kb2.dc / 2;
      kb2.smerK = o.smerModel(0, -1);
    } else { kb2.hloubka = 0; kb2.rN = 0; kb2.rStopa = kb2.dS / 2; }
    kb2.zDolu = k.prvek === 'matice' || k.prvek === 'pruchozi' ? -Infinity : o.Zt - kb2.hloubka;

    /* stříška: dva úchyty v pásu nad krabicí (stejný prvek jako krabice, klíčová dírka → matice) */
    o.striska = null;
    if (p.striska.pouzit) {
      const S = p.striska, vS = d.H / 2 - S.priruba / 2, uS = Math.min(d.W / 2 - 10, Math.max(15, d.W * 0.3));
      o.striska = { vS, uS, Ws: d.W, ...S, vKrabiceVrch: k.posun + Hb / 2 };
      for (const su of [-1, 1]) pridejOtvor(su * uS, vS, 0, 0, 'striska');
    }

    /* mřížka (děrovaná deska) */
    if (k.vzor === 'mrizka') {
      const pk = k.mrizka, nu = Math.floor((d.W - 12) / pk), nv = Math.floor((d.H - 12) / pk);
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const uu = (i - nu / 2) * pk, vv = (j - nv / 2) * pk;
        const rr = Math.max(kb2.rStopa, kb2.dS / 2) + 2;
        // vynechá místa, kde už je otvor stříšky
        if (vObrysu(o.obrysU, uu, vv, rr) && !kb2.otvory.some(h => h.role === 'striska' && Math.hypot(h.u - uu, h.v - vv) < 2 * rr)) pridejOtvor(uu, vv, 0, 0, 'mrizka');
      }
    }

    // svislé prvky (pro kolize a výkres)
    o.svisle = [];
    const vruty = druhU === 'vruty' || druhU === 'nyt';
    if (druhU === 'trmen') for (const r of o.upev.rady) for (const sx of [-1, 1]) o.svisle.push({ x: sx * o.upev.xL, y: r.y, r: o.upev.dOtv / 2, rStopa: u.zapust ? o.upev.rZap : o.upev.dOtv / 2, druh: 'trmen' });
    if (vruty) for (const r of o.upev.rady) o.svisle.push({ x: 0, y: r.y, r: o.upev.dOtv / 2, rStopa: (u.zapust || druhU === 'nyt') ? o.upev.rHlavy : o.upev.dOtv / 2, druh: druhU === 'nyt' ? 'nyt' : 'vrut' });
    if (o.kabel) o.svisle.push({ x: o.kabel.x, y: o.kabel.y, r: o.kabel.r, rStopa: o.kabel.r, druh: 'kabel' });
    if (o.obj) for (const y of o.obj.ys) for (const sx of [-1, 1]) o.svisle.push({ x: sx * o.obj.xs, y, r: o.obj.dOtv / 2, rStopa: o.obj.S / Math.sqrt(3) + 0.5, druh: 'objimka', jenDole: true });
    // mřížka: vynechat otvory, které kolidují s jinými prvky nebo tunely
    if (k.vzor === 'mrizka') {
      const rr = Math.max(kb2.rStopa, kb2.dS / 2);
      kb2.otvory = kb2.otvory.filter(h => h.role !== 'mrizka' || (
        !o.svisle.some(s2 => Math.hypot(h.x - s2.x, h.y - s2.y) < s2.rStopa + rr + 1.5)
        && !(o.upev.zt0 !== undefined && kb2.zDolu < o.upev.zt1 && Math.abs(h.x) - rr < o.upev.xVen && o.upev.rady.some(r => Math.abs(h.y - r.y) < o.upev.wt / 2 + rr + 0.6))
        && !(o.upev.druh === 'magnety')));
    }
    for (const h of kb2.otvory) o.svisle.push({ x: h.x, y: h.y, r: kb2.dS / 2, rStopa: Math.max(kb2.rStopa, kb2.dS / 2) + kb2.drazka / 2 + (k.prvek === 'keyhole' ? kb2.Lk / 2 : 0), druh: h.role === 'striska' ? 'striska' : 'krabice' });

    /* nálitky tam, kde materiál pod deskou nestačí; nad sedlem rozhoduje materiál nad dutinou (zSedla) */
    o.nalitky = [];
    const pruzkum = (x0, dx, sl2, rr) => {
      let zd = -Infinity, zs = -Infinity;
      for (const t of [-1, 0, 1]) for (const q of [-1, -0.5, 0, 0.5, 1]) {
        const x = x0 + t * dx * sl2 + q * rr;
        zd = Math.max(zd, o.zDna(x));
        if (Math.abs(x) <= o.xe) zs = Math.max(zs, o.ze, o.zDutiny(x));
      }
      return { zd, zs };
    };
    o.pruzkum = pruzkum;
    for (const h of kb2.otvory) {
      if (o.krab.naAdapteru && h.role !== 'striska') { h.nalitek = false; h.zSedla = -Infinity; h.potreba = o.Zt; continue; }
      const sl2 = k.prvek === 'keyhole' ? kb2.Lk / 2 : kb2.drazka / 2, rr = kb2.rStopa;
      const dxx = k.prvek === 'keyhole' ? kb2.smerK[0] : h.dx;
      h.potreba = o.Zt - kb2.hloubka;
      h.zNal = h.potreba - 0.4;
      if (o.sklon) {
        // skloněná deska: nálitek pod každým otvorem (staví stavba.js v rámu desky); kontroly v modelu
        h.nalitek = k.prvek !== 'pruchozi';
        h.P0 = o.doP(h.x, h.y, h.nalitek ? h.zNal : (k.prvek === 'matice' ? o.Zt - kb2.hloubka : o.zSpodek));
        h.P1 = o.doP(h.x, h.y, o.Zt);
        h.zDna = Infinity;
        h.zSedla = Math.abs(h.P0[0]) <= o.xe ? Math.max(o.ze, o.zDutiny(h.P0[0])) - (h.P0[2] - h.potreba) : -Infinity;
        continue;
      }
      const { zd, zs } = pruzkum(h.x + (k.prvek === 'keyhole' ? dxx * sl2 : 0), dxx, sl2, rr);
      h.zDna = zd; h.zSedla = zs;
      h.nalitek = k.prvek !== 'pruchozi' && zd > h.potreba + 1e-6;
      if (h.nalitek) {
        const sm = k.prvek === 'keyhole' ? kb2.smerK : [h.dx, h.dy];
        const xc = k.prvek === 'keyhole' ? h.x + sm[0] * sl2 : h.x, yc = k.prvek === 'keyhole' ? h.y + sm[1] * sl2 : h.y;
        o.nalitky.push({ x: xc, y: yc, dx: sm[0], dy: sm[1], sl: sl2, r: kb2.rN, z0: h.zNal, druh: 'krabice' });
      }
    }
    if (druhU === 'trmen' && u.zapust) for (const r of o.upev.rady) for (const sx of [-1, 1]) {
      const x = sx * o.upev.xL, potreba = o.Zt - o.upev.hZap - 3;
      const { zd } = pruzkum(x, 0, 0, o.upev.rZap);
      if (zd > potreba + 1e-6) o.nalitky.push({ x, y: r.y, dx: 0, dy: 0, sl: 0, r: o.upev.rZap + 2.4, z0: potreba - 0.4, druh: 'trmen' });
    }

    /* rychloupínací rybina: drážka v líci desky podél v (otevřená nahoře), adaptér na záda krabice */
    o.rychlo = null;
    if (p.rychlo.pouzit) {
      const R = p.rychlo, h = R.hloubka, w0 = R.sirka, w1 = w0 + 2 * h * Math.tan(rad(30));
      const vDo = -d.H / 2 + 8, vOd = d.H / 2 + 1, sp = V.spoj;
      const M = MATICE[k.zavit];
      o.rychlo = { h, w0, w1, vOd, vDo, delka: vOd - vDo - 1, sp, tlA: R.adapterTl > 0 ? R.adapterTl : Math.max(4, M.m + 2), vZapadka: d.H / 2 - 12,
        Wa: Math.min(Wb, d.W) - 2, Ha: d.H / 2 - vDo - 1 };
    }
    /* těsnění: drážka kolem krabice; štítek */
    o.tesneni = p.tesneni.pouzit ? { ...p.tesneni, W: Wb - 2 * p.tesneni.okraj, H: Hb - 2 * p.tesneni.okraj, v0: k.posun } : null;
    o.stitek = p.stitek.pouzit && String(p.stitek.text).trim() ? { ...p.stitek } : null;
    /* dělení desky rovinou y = 0 (napříč osou sloupu) – rybiny v desce, kolíky v těle */
    o.deleni = p.deleni.pouzit && p.dil !== 'objimka' && p.dil !== 'klip' && !o.sklon ? { y: 0, rybiny: [-o.Lx / 4, o.Lx / 4], kolik: 4.2, koliky: [-Math.max(1, o.xo - 4), Math.max(1, o.xo - 4)].filter((x, i, a) => a.indexOf(x) === i), zKolik: o.ze + 3.5 } : null;
    /* DIN lišta tištěná */
    o.din = k.vzor === 'din' && k.dinTisk ? { delka: Math.min(d.W - 4, k.a + 30), a: k.a } : null;

    o.nadMin = Math.max(o.td, o.upev.nadMin || 0, o.rychlo ? Math.max(o.rychlo.h + 3, (o.upev.zt1 || 0) + o.rychlo.h + 1) : 0);
    if (o.sklon && o.upev.druh !== 'spona' && o.upev.druh !== 'stahovaci') o.nadMin = Math.max(o.nadMin, o.td);
    o.tiskX = o.Lx; o.tiskY = o.Ly;
    return o;
  }

  /** Výška desky nad osou a dosedání pro sloup průměru D (V-sedlo a stupně: tabulka). */
  function dosedani(p, o, D) {
    const tp = o.tp;
    if (o.druh === 'v') {
      const r = D / 2 + tp, b = o.beta;
      const zO = -r / Math.sin(b), xK = r * Math.cos(b), zK = zO + r * Math.sin(b);
      const sedi = D >= p.sedlo.Dmin - 1e-6 && D <= p.sedlo.Dmax + 1e-6;
      return { D, sedi, h: o.Zt - zO, xK, zK, vuleVrchol: -zO - r };
    }
    if (o.druh === 'stupne') {
      const i = o.stupne.findIndex(x => Math.abs(x - D) < 1);
      if (i < 0) return { D, sedi: false };
      const zO = o.osaStupne(i);
      return { D, sedi: true, h: o.Zt - zO, stupen: i + 1, vuleVrchol: -zO - (D / 2 + tp) };
    }
    return { D, sedi: Math.abs(D - p.sedlo.D) < 0.6, h: o.hNadOsou, vuleVrchol: 0 };
  }

  /* ---------------- kontroly zadání ---------------- */
  /** → [{uroven: 'chyba'|'varovani'|'info', text, pole: [cesta], oprava?}] */
  function kontroly(p) {
    const H = [], o = odvozene(p), s = p.sedlo, d = p.deska, u = p.upev, k = p.krab, sl = p.sloup;
    const hl = (uroven, text, pole, oprava, misto) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava: Array.isArray(oprava) ? oprava[0] : oprava, navrhy: oprava ? [].concat(oprava) : [], misto });
    const mistoOtvoru = h => (h.P1 ? h.P1 : [h.x, h.y, o.Zt]);
    const nahoru = (x, q = 1) => Math.ceil(x / q - 1e-9) * q;
    const rot = p.orient.otoceni === 90, poleW = rot ? 'deska.H' : 'deska.W', poleH = rot ? 'deska.W' : 'deska.H';
    const kulaty = sl.tvar === 'kruh' || sl.tvar === 'kuzel' || sl.tvar === 'drevo';

    /* druh dílu × tvar sloupu */
    if (p.dil === 'klip' && !kulaty) hl('chyba', 'Zacvakávací klip je jen pro kulaté sloupy a trubky.', ['dil', 'sloup.tvar'], { text: 'podložka', pole: 'dil', hodnota: 'podlozka' });
    if ((p.dil === 'objimka' || p.dil === 'klip') && kulaty && p.druh !== 'valec') hl('info', `${p.dil === 'klip' ? 'Klip' : 'Objímka'} má vždy válcové sedlo – V-sedlo a stupně platí jen pro podložku.`, 'druh');
    if (!kulaty && p.druh !== 'valec' && p.dil !== 'objimka') hl('info', 'U hranatého a mnohobokého sloupu se sedlo tvaruje podle sloupu (V-sedlo a stupně jen u kulatého).', 'druh');
    if (p.dil === 'klip') {
      if (s.D > 70) hl('varovani', `Klip na Ø ${fmt(s.D)} je velký – pružnost i síla nasazení rostou s průměrem; zvažte objímku.`, 'sedlo.D', { text: 'objímka', pole: 'dil', hodnota: 'objimka' });
      if (s.vlozka > 0) hl('info', 'U klipu je pryžová vložka zbytečná – sevře se pružností.', 'sedlo.vlozka');
    }
    if (p.dil === 'sklon' && p.telo.boky === 'zebra') hl('info', 'Skloněná deska má vždy plné tělo (spojnice desky a sedla).', 'telo.boky');
    if (p.dil === 'sklon' && d.sklon < 0.5) hl('info', 'Sklon 0° – stačí obyčejná podložka.', 'deska.sklon', { text: 'podložka', pole: 'dil', hodnota: 'podlozka' });
    if (p.dil === 'sklon' && p.orient.sloup === 'vodorovny') hl('info', 'Na vodorovné trubce se deska nakloní pootočením kolem trubky – sklon zde naklání podél trubky.', 'deska.sklon');
    if (sl.tvar === 'kuzel') {
      if (sl.ubytek <= 0) hl('info', 'Úbytek 0 – kuželový sloup je válec.', 'sloup.ubytek');
      const dD = sl.ubytek * o.Ly / 1000;
      hl('info', `Kuželový sloup: na délce desky ${fmt(o.Ly, 0)} mm se průměr změní o ${fmt(dD, 1)} mm – sedlo je kuželové, tenčí konec nahoře.`, 'sloup.ubytek');
      if (o.kuzel && (o.kuzel.smax - 1) * o.xe > s.okraj * 0.7) hl('varovani', 'Silnější konec kuželového sedla zasahuje do okraje – zvětšete okraj sedla.', 'sedlo.okraj', { text: `okraj ${fmt(nahoru((o.kuzel.smax - 1) * o.xe / 0.6, 0.5))} mm`, pole: 'sedlo.okraj', hodnota: nahoru((o.kuzel.smax - 1) * o.xe / 0.6, 0.5) });
    }
    if (sl.tvar === 'drevo') {
      if (p.vule.sedlo < 2) hl('info', 'Dřevěný sloup není přesně kulatý – dejte vůli sedla aspoň 2–4 mm, zuby ho stejně vycentrují.', 'vule.sedlo', { text: 'vůle 3 mm', pole: 'vule.sedlo', hodnota: 3 });
      if (o.druh === 'valec' && o.zuby) hl('info', `Zubaté sedlo: ${o.zuby.length} hrotů výšky ${fmt(o.hz, 1)} mm se zaboří do dřeva a brání pootočení.`, 'sloup.zuby');
    }
    if (sl.tvar === 'hranol') {
      if (sl.rRohu * 2 >= Math.min(sl.a, sl.b)) hl('chyba', 'Poloměr rohů je větší než polovina strany hranolu.', 'sloup.rRohu', { text: `R ${fmt(Math.floor(Math.min(sl.a, sl.b) / 4))}`, pole: 'sloup.rRohu', hodnota: Math.floor(Math.min(sl.a, sl.b) / 4) });
      if (sl.naRoh) hl('info', 'Hranol na roh: deska sedí na hraně (45°) – sloup se opře o dvě plochy jako ve V-sedle.', 'sloup.naRoh');
    }

    /* sedlo */
    if (o.druh === 'valec') {
      if (o.oriznuto) {
        hl(deg(o.alfa) < 15 ? 'varovani' : 'info', `Sedlo je mělká výseč: deska ${fmt(o.Lx, 0)} mm napříč sloupem dovolí opásání jen ±${fmt(deg(o.alfa), 0)}° (zadáno ±${fmt(s.uhel, 0)}°), hloubka sedla ${fmt(-o.ze, 1)} mm.`
          + (deg(o.alfa) < 15 ? ' Na velkém průměru se může kolébat – pomůže pryžová vložka nebo širší deska.' : ''), ['sedlo.uhel', poleW],
          deg(o.alfa) < 15 ? { text: `šířka ${fmt(nahoru(2 * (o.Rs * Math.sin(rad(20)) + s.okraj)))} mm`, pole: poleW, hodnota: nahoru(2 * (o.Rs * Math.sin(rad(20)) + s.okraj)) } : undefined);
      }
    } else if (o.druh === 'v') {
      if (s.Dmin >= s.Dmax) hl('chyba', `V-sedlo: nejmenší průměr ${fmt(s.Dmin)} musí být menší než největší ${fmt(s.Dmax)}.`, ['sedlo.Dmin', 'sedlo.Dmax'], { text: `Dmax ${fmt(s.Dmin + 20)}`, pole: 'sedlo.Dmax', hodnota: s.Dmin + 20 });
      if (s.D < s.Dmin - 1e-6 || s.D > s.Dmax + 1e-6) hl('varovani', `Sloup Ø ${fmt(s.D)} je mimo rozsah V-sedla ${fmt(s.Dmin)}–${fmt(s.Dmax)} mm.`, ['sedlo.D', 'sedlo.Dmin', 'sedlo.Dmax'],
        { text: `rozsah ${fmt(Math.min(s.Dmin, s.D))}–${fmt(Math.max(s.Dmax, s.D))}`, zmeny: { 'sedlo.Dmin': Math.min(s.Dmin, s.D), 'sedlo.Dmax': Math.max(s.Dmax, s.D) } });
      if (o.chyby.includes('vSirka')) {
        const W2 = nahoru(2 * (o.xe + s.okraj));
        hl('chyba', `V-sedlo pro Ø ${fmt(s.Dmax)} je široké ${fmt(2 * o.xe, 0)} mm – na desku ${fmt(o.Lx, 0)} mm napříč sloupem se nevejde.`, [poleW, 'sedlo.Dmax', 'sedlo.uhelV'], { text: `šířka ${fmt(W2)} mm`, pole: poleW, hodnota: W2 });
      }
      if (s.Dmax / s.Dmin > 2.2) hl('info', `Velký rozsah ${fmt(s.Dmin)}–${fmt(s.Dmax)}: výška desky nad osou se liší o ${fmt((s.Dmax - s.Dmin) / 2 / Math.sin(o.beta), 0)} mm a tenký sloup se opírá jen u hrotu.`, 'sedlo.Dmin');
      hl('info', `V-sedlo ${fmt(s.uhelV, 0)}° vystředí sloup Ø ${fmt(s.Dmin)}–${fmt(s.Dmax)}; dotyk je ve dvou přímkách – na hladkém povrchu pomůže pryžová vložka.`, 'sedlo.uhelV');
    } else if (o.druh === 'stupne') {
      const st = o.stupne;
      if (st.length < 2) hl('chyba', 'Stupňovité sedlo potřebuje aspoň dva různé průměry.', ['sedlo.s2', 'sedlo.s3'], { text: `Ø ${fmt(st[0] + 10)}`, pole: 'sedlo.s2', hodnota: st[0] + 10 });
      for (let i = 1; i < st.length; i++) if (st[i] - st[i - 1] < 4) hl('chyba', `Stupně Ø ${fmt(st[i - 1])} a Ø ${fmt(st[i])} jsou příliš blízko (rozdíl pod 4 mm) – stupeň by neměl plochu.`, ['sedlo.s1', 'sedlo.s2', 'sedlo.s3']);
      if (o.stupenD < 0) hl('varovani', `Sloup Ø ${fmt(s.D)} neodpovídá žádnému stupni (${st.map(x => fmt(x)).join(' / ')}).`, 'sedlo.D', { text: `Ø ${fmt(st[0])}`, pole: 'sedlo.D', hodnota: st[0] });
      if (o.oriznuto) hl('info', `Opásání stupňů omezila šířka desky na ±${fmt(deg(o.alfa), 0)}°.`, ['sedlo.uhel', poleW]);
    } else if (o.oriznuto) hl('info', `Obejmutí sloupu omezila šířka desky – sedlo je hluboké jen ${fmt(-o.ze, 1)} mm.`, ['sloup.hObj', poleW]);
    if (s.vlozkaTisk && (o.druh === 'stupne' || o.druh === 'tvar')) hl('info', 'Tištěná pryžová vložka se dělá jen pro válcové a V-sedlo – jinak podložte pásem pryže.', 'sedlo.vlozkaTisk');
    if (o.chyby.includes('uzka')) {
      const W2 = nahoru(2 * o.xo);
      hl('chyba', p.dil === 'objimka' ? `Objímka s ušima je široká ${fmt(2 * o.xo, 1)} mm, deska napříč sloupem jen ${fmt(o.Lx, 0)} mm.` : `Sedlo s okrajem je široké ${fmt(2 * o.xo, 1)} mm, deska napříč sloupem jen ${fmt(o.Lx, 0)} mm.`,
        [poleW, p.dil === 'objimka' ? 'objimka.usi' : 'sedlo.okraj'], { text: `šířka ${fmt(W2)} mm`, pole: poleW, hodnota: W2 });
    }
    if (s.vlozka > 0 && /^plast_/.test(p.mech.treni)) hl('info', 'S pryžovou vložkou počítejte v Mechanice tření pryže.', 'mech.treni',
      { text: 'pryž – ' + (p.mech.treni === 'plast_drevo' ? 'dřevo' : p.mech.treni === 'plast_plast' ? 'plast' : 'ocel'), pole: 'mech.treni', hodnota: p.mech.treni === 'plast_drevo' ? 'pryz_drevo' : p.mech.treni === 'plast_plast' ? 'pryz_plast' : 'pryz_ocel' });
    if (s.drazky !== 'zadne' && (s.vlozka > 0 || o.vhb > 0)) hl('info', 'Protiskluzové drážky pod pryží nebo páskou VHB nemají smysl.', 'sedlo.drazky', { text: 'bez drážek', pole: 'sedlo.drazky', hodnota: 'zadne' });

    /* klip */
    if (o.klip) {
      const m = MATERIALY[p.tisk.material], kl = o.klip;
      const delta = kl.delta, eps = kl.eps;
      if (eps > m.eps) {
        let uhel = p.klip.uhel;
        for (; uhel > 96; uhel -= 1) { const a = rad(uhel), dl = Math.max(0, s.D / 2 - kl.Rs * Math.sin(a)), Lx = Math.max(2, kl.Rs * (a - Math.PI / 2) + kl.Rs * 0.8); if (1.5 * kl.tl * dl / (Lx * Lx) <= m.eps * 0.9) break; }
        hl('varovani', `Klip se při nasazení prohne o ${fmt(delta, 1)} mm na každé straně – přetvoření ${fmt(eps * 100, 1)} % je víc, než ${m.nazev} snese (≈ ${fmt(m.eps * 100, 1)} %). Praskne.`, ['klip.uhel', 'klip.tl', 'tisk.material'],
          { text: `opásání ${fmt(uhel)}°`, pole: 'klip.uhel', hodnota: uhel });
      } else hl('info', `Klip: otvor ${fmt(kl.otvor, 1)} mm na Ø ${fmt(s.D)}, ramena se rozevřou o ${fmt(delta, 1)} mm, přetvoření ${fmt(eps * 100, 1)} % (${m.nazev} snese ≈ ${fmt(m.eps * 100, 1)} %).`, 'klip.uhel');
      if (p.tisk.uhel < 45 + 0.01 && p.klip.uhel > 135) hl('chyba', 'Opásání klipu nad 135° by mělo převis.', 'klip.uhel', { text: '130°', pole: 'klip.uhel', hodnota: 130 });
    }

    /* objímka */
    if (o.obj) {
      const ob = o.obj;
      if (o.xo > o.Lx / 2 + 1e-6 && !o.chyby.includes('uzka')) hl('chyba', 'Uši objímky přesahují desku.', [poleW, 'objimka.usi'], { text: `šířka ${fmt(nahoru(2 * o.xo))} mm`, pole: poleW, hodnota: nahoru(2 * o.xo) });
      if (p.objimka.usi < 2 * (ob.S / Math.sqrt(3)) + 2) hl('chyba', `Ucho ${fmt(p.objimka.usi)} mm je na matici ${ob.zavit} úzké.`, 'objimka.usi', { text: `ucho ${fmt(nahoru(2 * ob.S / Math.sqrt(3) + 3))} mm`, pole: 'objimka.usi', hodnota: nahoru(2 * ob.S / Math.sqrt(3) + 3) });
      if (ob.ys.length > 1 && o.Ly / ob.ys.length < ob.H.dk + 4) hl('chyba', 'Šrouby objímky jsou příliš blízko u sebe.', 'objimka.sroubu', { text: '2 šrouby', pole: 'objimka.sroubu', hodnota: 2 });
      if (ob.mezeraSkut < 0.3) hl('chyba', 'Půlky objímky by se dotkly dřív, než sevřou sloup.', 'objimka.mezera', { text: 'mezera 1,5 mm', pole: 'objimka.mezera', hodnota: 1.5 });
      {
        const n = ob.ys.length * 2, z = ob.zavit, m = fmt(ob.mezeraSkut, 1), bok = p.objimka.matice === 'bok';
        hl('info', ob.deskaDole
          ? (bok ? `Objímka: ${n} závitové tyče ${z}, matice se zasunou bokem do kapes; mezi půlkami zůstane ${m} mm na dotažení.` : `Objímka: ${n} závitové tyče ${z}, zatavovací vložky v horní půlce; mezi půlkami zůstane ${m} mm na dotažení.`)
          : (bok ? `Objímka: ${n} šrouby ${z}, matice se zasunou bokem do kapes; mezi půlkami zůstane ${m} mm na dotažení.` : `Objímka: ${n} šrouby ${z}, zatavovací vložky v horní půlce; mezi půlkami zůstane ${m} mm na dotažení.`), 'objimka.zavit');
      }
      if (ob.deskaDole) hl('info', 'Desky na obou půlkách: dvě krabice proti sobě, půlky stáhnou závitové tyče s maticemi v bočních kapsách.', 'objimka.deskaDole');
      if (o.boky === 'zebra') hl('info', 'Objímka se žebry: uši nese šikmá stěna 44° – tiskne se bez podpor.', 'telo.boky');
    }

    /* konzola */
    if (p.dil === 'konzola') {
      const bMax = Math.max(0, Math.floor(o.Lx / 2 - o.xo));
      if (Math.abs(o.bx) > bMax + 1e-6) hl('chyba', `Boční posun ${fmt(o.bx)} mm: sedlo by vyšlo mimo desku a bok konzoly by visel – nejvýš ${fmt(bMax)} mm.`, ['konzola.bocne', poleW],
        { text: `posun ${fmt(Math.sign(o.bx) * bMax)} mm`, pole: 'konzola.bocne', hodnota: Math.sign(o.bx) * bMax });
      hl('info', o.bx ? `Konzola: líc desky ${fmt(o.hNadOsou, 0)} mm od osy sloupu, posun ${fmt(o.bx)} mm do strany.` : `Konzola: líc desky ${fmt(o.hNadOsou, 0)} mm od osy sloupu.`, 'konzola.odstup');
    }

    /* deska a tělo */
    if (d.nad < o.nadMin - 1e-6) {
      const n2 = nahoru(o.nadMin, 0.5);
      hl('chyba', o.upev.zt1 ? `Materiál nad vrcholem sedla ${fmt(d.nad)} mm nestačí – tunel pásky sahá do ${fmt(o.upev.zt1, 1)} mm a nad ním musí zůstat deska ${fmt(o.td, 1)} mm.`
        : `Materiál nad vrcholem sedla ${fmt(d.nad)} mm nestačí na desku ${fmt(d.tl)} mm.`,
        ['deska.nad', 'deska.tl'], { text: `nad sedlem ${fmt(n2)} mm`, pole: 'deska.nad', hodnota: n2 });
    }
    if (d.tvar === 'obdelnik' && d.r > Math.min(o.Lx, o.Ly) / 2 - 0.5) hl('info', `Zaoblení rohů omezeno na ${fmt(o.rDesky, 1)} mm.`, 'deska.r');
    if (p.telo.boky === 'zebra' && o.boky === 'zebra' && o.Lx / 2 - o.xo < 4 && !o.bx) hl('info', 'Deska je skoro stejně široká jako sedlo – žebra nemají kam; plné boky vyjdou stejně.', 'telo.boky', { text: 'plné boky', pole: 'telo.boky', hodnota: 'plne' });

    /* upevnění ke sloupu */
    const ups = o.upev;
    if (ups.druh === 'spona' || ups.druh === 'stahovaci') {
      for (const r of ups.rady) if (Math.abs(r.y) + ups.wt / 2 + 2 > o.Ly / 2 * (o.sklon ? Math.cos(o.sklon) : 1)) {
        const nr = Math.max(0, Math.floor((o.Ly - ups.wt - 4) / Math.max(1, u.rad - 1) * 2) / 2);
        hl('chyba', `Tunel pásky v ${fmt(r.y, 1)} mm vychází za okraj desky (${fmt(o.Ly / 2, 1)} mm od středu).`, ['upev.roztec', 'upev.rad', poleH, 'upev.paska'], u.rad > 1 ? { text: `rozteč ${fmt(nr)} mm`, pole: 'upev.roztec', hodnota: nr } : undefined, [0, r.y, ups.zt0]);
        break;
      }
      if (u.rad > 1 && u.roztec < ups.wt + 4) hl('chyba', `Řady pásek jsou blíž než šířka tunelu (${fmt(ups.wt, 1)} mm).`, 'upev.roztec', { text: `rozteč ${fmt(nahoru(ups.wt + 6))} mm`, pole: 'upev.roztec', hodnota: nahoru(ups.wt + 6) });
      if (u.rad === 1 && p.dil !== 'klip') hl('info', 'Jedna páska drží podložku jen uprostřed – proti překlopení vahou krabice pomohou dvě řady.', 'upev.rad', { text: '2 řady', zmeny: { 'upev.rad': 2, 'upev.roztec': Math.max(ups.wt + 6, Math.floor(o.Ly / 2)) } });
      if (o.kabel && o.kabel.kanal) hl('info', `Tunely pásek jsou zvednuté nad kanálek kabelu (spodek ${fmt(ups.zt0, 1)} mm nad vrcholem sedla), aby páska kabel nemačkala.`, 'kabel.kanal');
      if (p.sedlo.drazky !== 'zadne' && ups.zt0 - p.sedlo.hlDrazky < 0.8) hl('varovani', `Nad drážkami sedla zůstane pod tunelem jen ${fmt(ups.zt0 - p.sedlo.hlDrazky, 1)} mm.`, ['upev.skin', 'sedlo.hlDrazky'], { text: `stěna ${fmt(p.sedlo.hlDrazky + 1)} mm`, pole: 'upev.skin', hodnota: p.sedlo.hlDrazky + 1 });
      if (ups.kulaty) hl('info', p.diry === 'kapka' ? `Kruhové průvlaky Ø ${fmt(ups.wt, 1)} mm pro lanko (kapka – bez podpor); konce lanka spojte lanovou svorkou.` : `Kruhové průvlaky Ø ${fmt(ups.wt, 1)} mm pro lanko; konce lanka spojte lanovou svorkou.`, 'upev.paska');
      else if (p.diry === 'kruh') hl('info', `Tunely mají rovný strop ${fmt(ups.wt, 1)} mm – tiskárna ho přemostí; se stropem 45° (díry jako kapka) je most užší.`, null, { text: 'díry jako kapka', pole: 'diry', hodnota: 'kapka' });
      else if (ups.wt > 2 * ups.c + 0.1) hl('info', `Strop tunelu: zkosení 45° po ${fmt(ups.c, 1)} mm, uprostřed most ${fmt(ups.wt - 2 * ups.c, 1)} mm – tiskne se bez podpor.`, 'upev.sirka');
      if (u.paska === 'vlastni') hl('info', `Vlastní páska ${fmt(u.sirka, 1)} × ${fmt(u.tl, 1)} mm – použitelnou sílu zadejte v Mechanice (jinak odhad ${fmt(ups.Tdov, 0)} N).`, 'mech.napnuti');
      if (/^zip/.test(u.paska)) hl('info', 'Suchý zip drží jen lehké přístroje a venku stárne – na krabice raději spony nebo nerezovou pásku.', 'upev.paska');
    } else if (ups.druh === 'trmen') {
      const xMax = ups.xL + Math.max(ups.rZap * (u.zapust ? 1 : 0), ups.dOtv / 2) + 2;
      if (xMax > o.Lx / 2) hl('chyba', `Nohy U-třmenu (rozteč ${fmt(2 * ups.xL, 1)} mm) se nevejdou na desku ${fmt(o.Lx, 0)} mm.`, [poleW, 'upev.zavit'], { text: `šířka ${fmt(nahoru(2 * xMax))} mm`, pole: poleW, hodnota: nahoru(2 * xMax) });
      if (u.zapust && ups.hZap > o.Zt - 1.5) hl('chyba', `Zapuštění matice třmenu (${fmt(ups.hZap, 1)} mm) je hlubší než deska.`, ['upev.zapust', 'deska.nad'], { text: `${fmt(Math.ceil(ups.hZap + 3))} mm nad sedlem`, pole: 'deska.nad', hodnota: Math.ceil(ups.hZap + 3) });
      if (u.zapust) hl('info', `Matice třmenu jsou zapuštěné ${fmt(ups.hZap, 1)} mm pod líc desky – krabice dosedne rovně; dno zahloubení se tiskne jako most.`, 'upev.zapust');
      for (const r of ups.rady) if (Math.abs(r.y) + ups.dOtv / 2 + 2 > o.Ly / 2) { hl('chyba', 'U-třmen leží mimo desku podél sloupu.', ['upev.roztec', poleH]); break; }
      hl('info', ups.hranaty ? `Hranatý U-třmen ${u.zavit} pro jekl ${fmt(sl.a)} × ${fmt(sl.b)} – rozteč nohou ${fmt(2 * ups.xL, 1)} mm.` : `U-třmen ${u.zavit} pro trubku Ø ${fmt(s.D)} – vnitřní šířka ${fmt(2 * o.xSloup + 1, 0)} mm, rozteč nohou ${fmt(2 * ups.xL, 1)} mm.`, 'upev.zavit');
    } else if (ups.druh === 'vruty') {
      if (!/drevo/.test(p.mech.treni)) hl('varovani', 'Vruty se hodí jen do dřevěného sloupu.', 'upev.druh', { text: 'tření plast – dřevo', pole: 'mech.treni', hodnota: 'plast_drevo' });
      for (const r of ups.rady) if (Math.abs(r.y) + ups.rHlavy + 2 > o.Ly / 2) { hl('chyba', 'Vrut leží mimo desku.', ['upev.roztec', poleH]); break; }
      if (o.kabel && o.kabel.kanal) hl('varovani', 'Vruty v ose sedla procházejí kanálkem kabelu – mohou kabel poškodit.', ['upev.druh', 'kabel.kanal'], { text: 'bez kanálku', pole: 'kabel.kanal', hodnota: false });
    } else if (ups.druh === 'nyt') {
      if (/drevo/.test(p.mech.treni)) hl('varovani', 'Nýtovací matice jsou pro kovový sloup – do dřeva vruty.', 'upev.druh', { text: 'vruty', pole: 'upev.druh', hodnota: 'vruty' });
      for (const r of ups.rady) if (Math.abs(r.y) + ups.rHlavy + 2 > o.Ly / 2) { hl('chyba', 'Šroub do nýtovací matice leží mimo desku.', ['upev.roztec', poleH]); break; }
      hl('info', `Do sloupu vyvrtejte otvory pro nýtovací matice ${ups.zavit} (podle výrobce, typicky Ø ${fmt(ups.d + (ups.d >= 8 ? 3 : 2), 0)} mm) v rozteči ${fmt(u.roztec)} mm; podložka slouží jako šablona.`, 'upev.nytZavit');
      if (o.kabel && o.kabel.kanal) hl('varovani', 'Šrouby v ose sedla procházejí kanálkem kabelu.', ['upev.druh', 'kabel.kanal'], { text: 'bez kanálku', pole: 'kabel.kanal', hodnota: false });
    } else if (ups.druh === 'magnety') {
      if (/(drevo|plast)$/.test(p.mech.treni)) hl('chyba', 'Magnety drží jen na ocelovém sloupu.', ['upev.druh', 'mech.treni'], { text: 'tření plast – ocel', pole: 'mech.treni', hodnota: 'plast_ocel' });
      for (const r of ups.rady) if (Math.abs(r.y) + ups.rK + 2 > o.Ly / 2) { hl('chyba', 'Kapsa magnetu leží mimo desku.', ['upev.roztec', poleH]); break; }
      if (u.rad > 1 && u.roztec < 2 * ups.rK + 3) hl('chyba', 'Řady magnetů se překrývají.', 'upev.roztec', { text: `rozteč ${fmt(nahoru(2 * ups.rK + 4))} mm`, pole: 'upev.roztec', hodnota: nahoru(2 * ups.rK + 4) });
      if (ups.Dm / 2 + 1 > ups.sirkaSedla) { const dm = Math.floor(2 * (ups.sirkaSedla - 1)); hl('chyba', `Magnet Ø ${fmt(ups.Dm)} mm je širší než sedlo (${fmt(2 * ups.sirkaSedla, 0)} mm) – kapsa by visela pod okrajem sedla.`, ['upev.magnetD'], dm >= 5 ? { text: `magnet Ø ${dm} mm`, pole: 'upev.magnetD', hodnota: dm } : undefined); }
      if (ups.pozice.length > 1 && Math.abs(ups.pozice[1].x - ups.pozice[0].x) < 2 * ups.rK + 2) hl('chyba', 'Magnety vedle sebe se nevejdou do sedla – zmenšete počet nebo průměr.', ['upev.magnetu', 'upev.magnetD'], { text: '1 magnet v řadě', pole: 'upev.magnetu', hodnota: 1 });
      if (o.zuby) hl('info', 'Magnety v zubatém sedle nesedí – jen na hladký sloup.', 'upev.druh');
      hl('info', `Magnety Ø ${fmt(ups.Dm)} × ${fmt(ups.hm)} mm (${ups.pozice.length * ups.rady.length} ks) se vlepí do kapes lícem k sloupu – polaritu všech stejně.`, 'upev.magnetD');
    } else if (ups.druh === 'vhb') {
      hl('info', `Sedlo je o ${fmt(o.vhb, 1)} mm větší pro lepicí pásku VHB. Plochu odmastěte (izopropanol), přitlačte a nechte 24 h vytvrdit; pod 15 °C lepte jen s primerem.`, 'upev.vhbTl');
      if (kulaty && s.D < 40) hl('varovani', 'Na tenké trubce má VHB malou plochu a pásku ohyb namáhá – raději páska nebo klip.', 'upev.druh');
    } else if (ups.druh === 'zadne' && p.dil !== 'klip') hl('varovani', 'Bez upevnění ke sloupu – podložku je třeba přilepit nebo stáhnout jinak.', 'upev.druh');

    /* krabice */
    const kb = o.krab;
    const vDesce = h => {
      const rr = Math.max(kb.rStopa, kb.dS / 2) + kb.drazka / 2;
      if (k.prvek === 'keyhole' && h.role !== 'striska') return vObrysu(o.obrysU, h.u, h.v, rr + 2) && vObrysu(o.obrysU, h.u, h.v - kb.Lk, rr + 2);
      return vObrysu(o.obrysU, h.u, h.v, rr + 2);
    };
    for (const h of kb.otvory) if (!vDesce(h)) {
      hl('chyba', `Otvor ${h.role === 'striska' ? 'stříšky' : 'krabice'} (${fmt(h.u, 1)}; ${fmt(h.v, 1)}) leží mimo desku nebo u samého okraje.`,
        h.role === 'striska' ? ['striska.priruba', 'deska.W', 'deska.H'] : ['krab.posun', 'krab.rozestup', 'krab.pocet', 'krab.drazka', 'deska.W', 'deska.H', 'deska.tvar', 'deska.r', 'krab.mrizka', 'krab.a', 'krab.b'], undefined, mistoOtvoru(h));
      break;
    }
    if (k.vzor === 'mrizka') hl('info', `Mřížka: ${kb.otvory.filter(h => h.role === 'mrizka').length} otvorů po ${fmt(k.mrizka)} mm (otvory u tunelů, kabelu a třmenů vynechány).`, 'krab.mrizka');
    if (k.vzor === 'din') hl('info', `DIN lišta TS35: ${k.dinTisk ? 'tištěná lišta se přišroubuje' : 'kovová lišta se přišroubuje'} dvěma šrouby ${k.zavit} v rozteči ${fmt(k.a)} mm.`, 'krab.dinTisk');
    if (k.pocet > 1 && k.rozestup < (k.vzor === 'dvaSvisle' || k.vzor === 'obdelnik' ? k.b : 0) + 2 * kb.rStopa + 4) hl('varovani', 'Sady otvorů nad sebou se překrývají – zvětšete rozestup.', 'krab.rozestup');
    if (kb.otvory.length) {
      if ((k.prvek === 'matice' || k.prvek === 'keyhole') && k.stena < 1.5) hl('varovani', `Stěna před maticí ${fmt(k.stena, 1)} mm je tenká – šroub ji může protrhnout.`, 'krab.stena', { text: '3 mm', pole: 'krab.stena', hodnota: 3 });
      let nadSedlem = false;
      for (const h of kb.otvory) {
        if (k.prvek === 'pruchozi' || (kb.naAdapteru && h.role !== 'striska')) continue;
        if (h.zSedla > h.potreba - (k.prvek === 'matice' ? 0 : 0.6) + 1e-6) nadSedlem = true;
      }
      if (nadSedlem) {
        const n2 = nahoru(o.Zt + Math.max(...kb.otvory.map(h => h.zSedla - h.potreba)) + (k.prvek === 'matice' ? 0.2 : 0.8), 0.5) - (o.Zt - d.nad);
        hl('chyba', k.prvek === 'matice' ? 'Matice nad sedlem by vyčnívala do dutiny a tlačila na sloup – zvětšete materiál nad sedlem, nebo dejte otvory dál od osy.'
          : `Otvor pro ${k.prvek === 'vlozka' ? 'vložku' : k.prvek === 'keyhole' ? 'klíčovou dírku' : 'samořezný šroub'} nad sedlem je hlubší, než kolik je materiálu.`, ['deska.nad', 'krab.prvek', 'krab.a'], { text: `${fmt(n2)} mm nad sedlem`, pole: 'deska.nad', hodnota: n2 });
      }
      if (o.kabel && o.kabel.kanal) {
        const kb3 = o.kabel, ya = Math.min(kb3.y, kb3.yKonec), yb = Math.max(kb3.y, kb3.yKonec);
        const zasah = kb.otvory.filter(h => Math.abs(h.x) < kb3.r + kb.rStopa + kb.drazka / 2 + 0.5 && h.y > ya - kb.rStopa && h.y < yb + kb.rStopa);
        if (zasah.length && k.prvek !== 'pruchozi' && o.Zt - kb.hloubka < kb3.zKanal + 0.3) {
          const n2 = nahoru(kb3.zKanal + kb.hloubka + 0.5, 0.5) - (o.Zt - d.nad);
          hl('chyba', `Otvor krabice (${fmt(zasah[0].u, 0)}; ${fmt(zasah[0].v, 0)}) leží nad kanálkem kabelu a prorazil by do něj.`, ['deska.nad', 'krab.hloubka', 'kabel.kanal'], { text: `${fmt(n2)} mm nad sedlem`, pole: 'deska.nad', hodnota: n2 });
        }
      }
      const nal = o.nalitky.slice();
      if (o.sklon) for (const h of kb.otvory) if (h.nalitek && h.P0) nal.push({ x: h.P0[0], y: h.P0[1], z0: h.P0[2], r: kb.rN, sl: 0 });
      for (const n of nal) {
        let z = -Infinity;
        for (let q = -1; q <= 1; q += 0.25) { const x = n.x + q * (n.r + n.sl); if (Math.abs(x) < o.xSloup) z = Math.max(z, o.zOsa + Math.sqrt(Math.max(0, o.xSloup * o.xSloup - x * x))); }
        if (n.z0 < z + 0.5) { hl('chyba', `Nálitek pod otvorem (${fmt(n.x, 0)}; ${fmt(n.y, 0)}) by narážel do sloupu – zvětšete materiál nad sedlem nebo dejte otvory dál od osy.`, ['deska.nad', 'krab.a', 'krab.b', 'krab.prvek', 'krab.hloubka'], undefined, [n.x, n.y, n.z0]); break; }
      }
      if (kb.otvory.some(h => h.nalitek)) hl('info', `Pod otvory krabice jsou nálitky (Ø ${fmt(2 * kb.rN, 1)} mm) – deska sama je na ${k.prvek === 'matice' || k.prvek === 'keyhole' ? 'matici' : k.prvek === 'vlozka' ? 'vložku' : 'šroub'} tenká.`, 'krab.prvek');
      if (k.prvek === 'matice') hl('info', `Matice ${k.zavit} se zasune zespodu do šestihranné šachty (s ${fmt(kb.S, 2)} mm) a opře se o stěnu ${fmt(k.stena, 1)} mm pod lícem desky.`, 'krab.prvek');
      if (k.prvek === 'pruchozi' && k.vzor !== 'mrizka') hl('info', 'Průchozí otvory: šroub projde a matici je třeba přidržet zespodu (u křídel desky).', 'krab.prvek');
      if (k.prvek === 'keyhole') hl('info', `Klíčové dírky: hlava Ø ${fmt(kb.dc - 0.6, 1)} projde velkým otvorem a posune se ${fmt(kb.Lk, 1)} mm dolů pod stěnu ${fmt(k.stena, 1)} mm – přístroj se zavěsí.`, 'krab.prvek');
      if (k.zavit === '1/4"') hl('info', 'Stativový závit 1/4"-20 UNC: matice 7/16" (11,1 mm), vložka typicky Ø 8 mm – ověřit.', 'krab.zavit');
      if (kb.drazka > 0) {
        const r0 = Math.hypot(kb.otvory[0].u, kb.otvory[0].v - k.posun);
        if (r0 > 0) {
          const f0 = (r0 - kb.drazka / 2) / r0, f1 = (r0 + kb.drazka / 2) / r0;
          const r1 = k.vzor === 'dvaSvisle' ? k.b : k.a;
          hl('info', k.vzor === 'obdelnik' ? `Drážky ${fmt(kb.drazka)} mm dovolí rozteč od ${fmt(k.a * f0, 0)} × ${fmt(k.b * f0, 0)} do ${fmt(k.a * f1, 0)} × ${fmt(k.b * f1, 0)} mm.`
            : `Drážky ${fmt(kb.drazka)} mm dovolí rozteč od ${fmt(r1 * f0, 0)} do ${fmt(r1 * f1, 0)} mm.`, 'krab.drazka');
        }
      }
      // otvory krabice (a nálitky) × tunely pásek
      if (ups.zt0 !== undefined) {
        const koliduje = ys => kb.otvory.find(h => {
          if (kb.naAdapteru && h.role !== 'striska') return false;
          const r = h.nalitek ? kb.rN + kb.drazka / 2 : kb.rStopa + kb.drazka / 2;
          if (h.P0) {   // skloněná deska: spodek otvoru / nálitku v modelu
            if (h.P0[2] >= ups.zt1) return false;
            const y0 = Math.min(h.P0[1], h.P1[1]), y1 = Math.max(h.P0[1], h.P1[1]);
            return ys.some(y => y > y0 - ups.wt / 2 - r - 0.6 && y < y1 + ups.wt / 2 + r + 0.6);
          }
          const zd = h.nalitek ? Math.min(kb.zDolu, h.zNal) : kb.zDolu;
          // klíčová dírka: celá drážka (od otvoru po konec)
          const body = k.prvek === 'keyhole' && h.role !== 'striska' ? [[h.x, h.y], [h.x + kb.smerK[0] * kb.Lk, h.y + kb.smerK[1] * kb.Lk]] : [[h.x, h.y]];
          return body.some(([bx, by]) => Math.abs(bx) - r < ups.xVen && zd < ups.zt1 && ys.some(y => Math.abs(by - y) < ups.wt / 2 + r + 0.6));
        });
        const rady = (n2, rz) => Array.from({ length: n2 }, (_, j) => (j - (n2 - 1) / 2) * rz);
        const vejde = (n2, rz) => (n2 - 1) * rz / 2 + ups.wt / 2 + 2 <= o.Ly / 2 && (n2 === 1 || rz >= ups.wt + 4);
        const h0 = koliduje(ups.rady.map(r => r.y));
        if (h0) {
          let opr;
          const n2 = Math.max(2, u.rad);
          for (let dd = 0; dd <= o.Ly && !opr; dd += 0.5) for (const rz of [u.roztec + dd, u.roztec - dd]) {
            if (rz > 0 && vejde(n2, rz) && !koliduje(rady(n2, rz))) { opr = n2 === u.rad ? { text: `rozteč ${fmt(rz)} mm`, pole: 'upev.roztec', hodnota: rz } : { text: `${n2} řady po ${fmt(rz)} mm`, zmeny: { 'upev.rad': n2, 'upev.roztec': rz } }; break; }
          }
          hl('chyba', `Otvor krabice (${fmt(h0.u, 0)}; ${fmt(h0.v, 0)}) ${h0.nalitek ? 's nálitkem ' : ''}protíná tunel pásky – páska by tlačila na ${k.prvek === 'matice' ? 'matici' : 'šroub'}. Posuňte řady pásek nebo otvory.`, ['upev.roztec', 'upev.rad', 'deska.nad', 'krab.prvek', 'krab.hloubka', 'krab.posun', 'upev.paska'], opr, mistoOtvoru(h0));
        }
      }
      // otvory krabice × kapsy magnetů (šachty matic jdou až dolů)
      if (ups.druh === 'magnety') {
        const h0 = kb.otvory.find(h => (!kb.naAdapteru || h.role === 'striska') && kb.zDolu < ups.hm + 1 && ups.rady.some(r => ups.pozice.some(m => Math.hypot(h.x - m.x, h.y - r.y) < ups.rK + kb.rStopa + 1)));
        if (h0) hl('chyba', `Otvor krabice (${fmt(h0.u, 0)}; ${fmt(h0.v, 0)}) zasahuje do kapsy magnetu.`, ['upev.roztec', 'upev.magnetu', 'krab.prvek', 'krab.posun', 'krab.a', 'krab.b'], undefined, mistoOtvoru(h0));
      }
    }
    // svislé otvory mezi sebou
    const sv = o.svisle.filter(x => !x.jenDole);
    const jm = { trmen: 'třmen', vrut: 'vrut', nyt: 'šroub do nýtu', krabice: 'otvor krabice', striska: 'úchyt stříšky', kabel: 'průchod kabelu' };
    outer: for (let i = 0; i < sv.length; i++) for (let j = i + 1; j < sv.length; j++) {
      const a = sv[i], b = sv[j];
      if (a.druh === 'krabice' && b.druh === 'krabice' && k.vzor === 'mrizka') continue;
      if (Math.hypot(a.x - b.x, a.y - b.y) < a.rStopa + b.rStopa + 1.2) {
        const pole = [];
        for (const dr of [a.druh, b.druh]) {
          if (dr === 'kabel') pole.push('kabel.u', 'kabel.v', 'kabel.pouzit');
          else if (dr === 'trmen' || dr === 'vrut' || dr === 'nyt') pole.push('upev.roztec', 'upev.rad');
          else if (dr === 'striska') pole.push('striska.priruba', 'krab.posun');
          else pole.push('krab.rozestup', 'krab.drazka', 'krab.posun', 'krab.pocet', 'krab.a', 'krab.b', 'krab.zavit');
        }
        hl('varovani', `${jm[a.druh][0].toUpperCase() + jm[a.druh].slice(1)} a ${jm[b.druh]} se překrývají (${fmt(a.x, 0)}; ${fmt(a.y, 0)}).`, [...new Set(pole)]);
        break outer;
      }
    }
    if (o.obj && kb.otvory.length) {
      const h0 = kb.otvory.find(h => kb.zDolu < o.obj.zDel + o.obj.hM && o.obj.ys.some(y => [-1, 1].some(sx => Math.hypot(h.x - sx * o.obj.xs, h.y - y) < kb.rStopa + o.obj.S / Math.sqrt(3) + 1.5)));
      if (h0) hl('chyba', `Otvor krabice (${fmt(h0.u, 0)}; ${fmt(h0.v, 0)}) koliduje se šroubem objímky.`, ['objimka.sroubu', 'objimka.usi', 'krab.prvek', 'krab.posun', 'krab.a', 'krab.b'], undefined, mistoOtvoru(h0));
    }

    /* kabel */
    if (o.kabel) {
      const kb3 = o.kabel;
      if (ups.zt0 !== undefined && Math.abs(kb3.x) - kb3.r < ups.xVen && ups.rady.some(r => Math.abs(kb3.y - r.y) < ups.wt / 2 + kb3.r + 0.6)) {
        const volne = y => !ups.rady.some(r => Math.abs(y - r.y) < ups.wt / 2 + kb3.r + 0.6) && Math.abs(y) + kb3.r + 2 <= o.Ly / 2;
        const kand = ups.rady.flatMap(r => [r.y - ups.wt / 2 - kb3.r - 1.5, r.y + ups.wt / 2 + kb3.r + 1.5]).filter(volne).sort((a, b) => Math.abs(a - kb3.y) - Math.abs(b - kb3.y));
        const y = kand.length ? Math.round(kand[0] * 2) / 2 : null;
        hl('varovani', 'Průchod kabelu protíná tunel pásky – páska by kabel odírala. Posuňte průchod nebo řady pásek.', ['kabel.v', 'kabel.u', 'upev.roztec', 'upev.rad', 'kabel.pouzit'],
          y === null ? undefined : { text: `průchod do ${fmt(y)} mm`, pole: p.orient.otoceni === 90 ? 'kabel.u' : 'kabel.v', hodnota: y }, [kb3.x, kb3.y, o.Zt]);
      }
      if (ups.druh === 'magnety' && ups.rady.some(r => ups.pozice.some(m => Math.hypot(kb3.x - m.x, kb3.y - r.y) < ups.rK + kb3.r + 1))) hl('varovani', 'Průchod kabelu prochází kapsou magnetu.', ['kabel.u', 'kabel.v']);
      const [ku, kv] = [p.kabel.u, p.kabel.v];
      if (!vObrysu(o.obrysU, ku, kv, kb3.r + 1.5)) hl('chyba', 'Průchod kabelu leží mimo desku.', ['kabel.u', 'kabel.v'], { text: 'na střed', zmeny: { 'kabel.u': 0, 'kabel.v': 0 } });
      if (kb3.kanal && Math.abs(kb3.x) > 0.5) hl('varovani', 'Kanálek vede osou sedla – průchod kabelu mimo osu do něj neústí.', ['kabel.u', 'kabel.v'], { text: 'průchod do osy', pole: p.orient.otoceni === 90 ? 'kabel.v' : 'kabel.u', hodnota: 0 });
      if (kb3.kanal && p.orient.sloup === 'svisly' && p.kabel.smer === 'nahoru') hl('varovani', 'Kabel přichází shora – voda po něm steče kanálkem až ke krabici. Veďte ho zespodu (s odkapovou smyčkou).', 'kabel.smer', { text: 'kabel zespodu', pole: 'kabel.smer', hodnota: 'dolu' });
      if (!kb3.kanal && Math.abs(kb3.x) <= o.xe - kb3.r) hl('info', 'Kabel projde podložkou do sedla – vede-li sloupem, vyvrtejte do sloupu otvor s průchodkou; jinak zapněte kanálek podél sedla.', 'kabel.kanal');
      if (o.rychlo) hl('info', 'S rychloupínacím adaptérem veďte kabel mimo drážku (adaptér ho jinak zakryje) – průchod v adaptéru udělejte vrtákem.', 'kabel.u');
    }
    if (p.orient.sloup === 'svisly' && kb.otvory.length) hl('info', 'Venku: otvory krabice dole utěsněte, průchodku dávejte zespodu; nahoře nic nevrtat.', null);

    /* doplňky desky */
    if (o.rychlo) {
      const R = o.rychlo;
      if (R.w1 + 4 > Math.min(d.W, kb.Wb)) hl('chyba', 'Rybina je širší než deska.', 'rychlo.sirka', { text: `šířka ${fmt(Math.max(10, Math.floor(Math.min(d.W, kb.Wb) - 10)))} mm`, pole: 'rychlo.sirka', hodnota: Math.max(10, Math.floor(Math.min(d.W, kb.Wb) - 10)) });
      if (kb.otvory.some(h => h.role !== 'striska' && Math.abs(h.u) < R.w1 / 2 + kb.rStopa + 2)) hl('chyba', 'Otvory krabice na adaptéru leží v rybině – dejte je dál od středu (a).', ['krab.a', 'krab.vzor']);
      hl('info', `Rychloupínací rybina ${fmt(R.w0)}/${fmt(R.w1, 1)} × ${fmt(R.h)} mm: adaptér se přišroubuje na záda krabice a zasune shora do drážky, západka ho zajistí. Vůle spoje ${fmt(R.sp, 2)} mm.`, 'rychlo.sirka');
    }
    if (o.striska) {
      const S = o.striska;
      if (S.vKrabiceVrch > d.H / 2 - S.priruba + 0.01) {
        const Hn = Math.ceil(kb.Hb + S.priruba);
        hl('chyba', `Krabice zasahuje do pásu pro přírubu stříšky (${fmt(S.priruba)} mm nahoře) – posuňte krabici dolů nebo zvětšete desku.`, ['krab.posun', 'striska.priruba', 'deska.H'],
          [{ text: `deska ${fmt(Hn)} mm, krabice dolů`, zmeny: { 'krab.vyska': kb.Hb, 'krab.sirka': kb.Wb, 'deska.H': Hn, 'krab.posun': Hn / 2 - S.priruba - kb.Hb / 2 } },
            { text: `posun ${fmt(Math.floor(d.H / 2 - S.priruba - kb.Hb / 2))} mm`, pole: 'krab.posun', hodnota: Math.floor(d.H / 2 - S.priruba - kb.Hb / 2) }]);
      }
      if (S.hloubka < p.krab.hloubkaBox + 5) hl('varovani', `Stříška ${fmt(S.hloubka)} mm nepřekryje krabici hlubokou ${fmt(p.krab.hloubkaBox)} mm.`, 'striska.hloubka', { text: `stříška ${fmt(p.krab.hloubkaBox + 15)} mm`, pole: 'striska.hloubka', hodnota: p.krab.hloubkaBox + 15 });
      if (o.sklon || p.orient.sloup === 'vodorovny') hl('info', 'Stříška dává smysl hlavně na svislém sloupu.', 'striska.pouzit');
    }
    if (o.tesneni) {
      if (o.tesneni.W < 10 || o.tesneni.H < 10) hl('chyba', 'Drážka těsnění se nevejde.', 'tesneni.okraj');
      if (kb.otvory.some(h => h.role === 'krabice' && Math.abs(Math.abs(h.u) - o.tesneni.W / 2) < kb.rStopa + o.tesneni.sirka / 2 + 0.5 && Math.abs(h.v - o.tesneni.v0) < o.tesneni.H / 2 + 1)) hl('varovani', 'Drážka těsnění protíná otvory krabice.', ['tesneni.okraj', 'krab.a']);
    }
    if (o.stitek) {
      const t = o.stitek, w = String(t.text).length * t.vyska * 0.88;
      if (!vObrysu(o.obrysU, t.u - w / 2, t.v - t.vyska / 2, 1) || !vObrysu(o.obrysU, t.u + w / 2, t.v + t.vyska / 2, 1)) hl('varovani', 'Štítek přesahuje desku.', ['stitek.u', 'stitek.v', 'stitek.vyska']);
      const bx0 = k.sirka > 0 || k.vyska > 0;
      if (bx0 && Math.abs(t.u) < kb.Wb / 2 && Math.abs(t.v - k.posun) < kb.Hb / 2) hl('info', 'Štítek bude pod krabicí – je vidět jen na volném okraji desky.', 'stitek.v');
      if (!bx0) hl('info', 'Štítek je v líci desky – pod krabicí ho neuvidíte; zadejte rozměr krabice menší než deska a štítek dejte vedle.', ['krab.vyska', 'stitek.v']);
    }
    if (o.deleni) {
      hl('info', `Deska se rozdělí napříč sloupem na 2 díly: v desce ${o.deleni.rybiny.length} rybiny, v těle ${o.deleni.koliky.length} kolíky Ø 4 (kus filamentu / ocelový kolík) – slepit.`, 'deleni.pouzit');
      if (o.Ly / 2 > Math.max(p.tisk.plochaX, p.tisk.plochaY)) hl('chyba', 'Ani polovina desky se nevejde na tiskovou plochu.', ['deska.H', 'tisk.plochaY']);
      if (o.upev.rady && o.upev.rady.some(r => Math.abs(r.y) < (o.upev.wt || o.upev.dOtv || 0) / 2 + 8)) hl('chyba', 'Řada upevnění leží v místě dělení desky – dejte sudý počet řad.', ['upev.rad', 'upev.roztec'], { text: '2 řady', pole: 'upev.rad', hodnota: 2 });
      if (o.kabel && Math.abs(o.kabel.y) < o.kabel.r + 10) hl('varovani', 'Průchod kabelu leží v místě dělení desky.', ['kabel.v', 'kabel.u']);
      // rybinová drážka rychloupínání v desce nesmí přetnout spojovací rybiny dělení (napříč při otočení 90°, podél jen když je široká)
      if (o.rychlo && (p.orient.otoceni === 90 || o.rychlo.w1 / 2 + 1 > o.Lx / 4 - 7)) hl('chyba', 'Drážka rychloupínání přetíná spojovací rybiny dělené desky.', ['rychlo.pouzit', 'deleni.pouzit', 'orient.otoceni'],
        [{ text: 'bez dělení desky', pole: 'deleni.pouzit', hodnota: false }, { text: 'bez rychloupínání', pole: 'rychlo.pouzit', hodnota: false }]);
    }
    if (p.deleni.pouzit && !o.deleni) hl('info', 'Dělení desky je jen u podložky a konzoly (ne u objímky, klipu a skloněné).', 'deleni.pouzit');

    /* tisk */
    const mt = MATERIALY[p.tisk.material];
    if (p.tisk.venku && p.tisk.material === 'PLA') hl('varovani', 'PLA venku na slunci měkne a pod stahem teče – zvolte PETG nebo ASA.', 'tisk.material', { text: 'ASA', pole: 'tisk.material', hodnota: 'ASA' });
    else if (p.tisk.venku && p.tisk.material === 'ABS') hl('info', `ABS venku: ${mt.venku} – lépe ASA.`, 'tisk.material', { text: 'ASA', pole: 'tisk.material', hodnota: 'ASA' });
    if (p.tisk.material === 'TPU') hl('varovani', 'Z TPU se tiskne jen pryžová vložka – podložka by byla měkká.', 'tisk.material', { text: 'PETG', pole: 'tisk.material', hodnota: 'PETG' });
    if (p.tisk.venku) hl('info', `${mt.nazev} snese ≈ ${mt.tmax} °C; tmavá krabice na slunci se ohřeje i na 60–70 °C.`, 'tisk.material');
    const T = p.tisk, ok = (a, b) => (a <= T.plochaX && b <= T.plochaY) || (a <= T.plochaY && b <= T.plochaX);
    const LyT = o.deleni ? o.Ly / 2 + 8 : o.Ly;
    if (!ok(o.Lx, LyT)) {
      const diag = Math.hypot(o.Lx, LyT) <= Math.hypot(T.plochaX, T.plochaY) && Math.max(o.Lx, LyT) <= Math.hypot(T.plochaX, T.plochaY) * 0.95;
      hl(diag ? 'varovani' : 'chyba', `Deska ${fmt(o.Lx, 0)} × ${fmt(LyT, 0)} mm přesahuje tiskovou plochu ${fmt(T.plochaX, 0)} × ${fmt(T.plochaY, 0)} mm${diag ? ' – vejde se jen úhlopříčně' : ''}.`, ['deska.W', 'deska.H', 'tisk.plochaX', 'tisk.plochaY'],
        !p.deleni.pouzit && !o.sklon && p.dil !== 'objimka' && p.dil !== 'klip' && ok(o.Lx, o.Ly / 2 + 8) ? { text: 'rozdělit desku', pole: 'deleni.pouzit', hodnota: true } : undefined);
    }
    if (o.vyska > T.plochaZ) hl('chyba', `Výška dílu ${fmt(o.vyska, 0)} mm přesahuje výšku tiskárny ${fmt(T.plochaZ, 0)} mm.`, ['tisk.plochaZ', 'sedlo.uhel']);
    return H;
  }

  /* ---------------- rozbor převisů (síť) ---------------- */
  function rozborDilu(p, model) {
    const out = [];
    for (const d of model.dily.concat(model.kalibrace)) {
      const [t] = G.tiskoveRozlozeni([d], 1);
      const r = G.rozborTisku(t, p.tisk.uhel);
      out.push({ d, previs: r.previs, most: r.most });
    }
    return out;
  }
  function kontrolyModelu(p, model) {
    const H = [];
    for (const { d, previs, most } of rozborDilu(p, model)) {
      if (previs > 3) H.push({ uroven: 'varovani', pole: ['tisk.uhel'], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(previs, 0)} mm² – potřebuje podpory.` });
      if (most > 0.5) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy (mosty) ${fmt(most, 0)} mm² – tiskárna je přemostí.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa.` });
    }
    return H;
  }

  /** Délka pásky kolem sloupu (odhad): zadní půlobvod + dvě ramena k tunelu + tunel. */
  function delkaPasky(o) {
    const u = o.upev, R = o.Rekv + u.t / 2, zt = (u.zt0 + u.zt1) / 2 - o.zOsa, xv = Math.min(u.xVen, o.Lx / 2 + 1);
    const E = Math.hypot(xv, zt), tecna = Math.sqrt(Math.max(0, E * E - R * R));
    const fT = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, Math.atan2(zt, xv) - Math.acos(Math.min(1, R / Math.max(E, R)))));
    return R * (Math.PI + 2 * fT) + 2 * tecna + 2 * xv;
  }

  /** Kusovník: tištěné díly a nakupované prvky. */
  function kusovnik(p, model) {
    const o = model.o, r = [], ks = p.tisk.kusu, u = o.upev, kb = o.krab;
    for (const d of model.dily) r.push({ druh: 'tisk', nazev: d.nazev, ks, d, pozn: d.pozn || (d.jmeno === 'vlozka' ? `TPU, ${fmt(d.vlozka.delka, 0)} × ${fmt(d.vlozka.sirka, 0)} × ${fmt(d.vlozka.tl, 1)} mm` : `${p.tisk.material}, lícem dolů`) });
    if (p.sedlo.vlozka > 0 && !(p.sedlo.vlozkaTisk && (o.druh === 'valec' || o.druh === 'v'))) r.push({ druh: 'nakup', nazev: `Pryžový pás tl. ${fmt(p.sedlo.vlozka, 1)} mm, šířka ${fmt(o.Ly - 2, 0)} mm`, ks, pozn: 'podložit do sedla' });
    if (u.druh === 'spona' || u.druh === 'stahovaci') {
      const L = delkaPasky(o), n = u.rady.length * ks;
      if (u.kulaty) r.push({ druh: 'nakup', nazev: u.pas.nazev, ks: n, pozn: `délka ≥ ${fmt(Math.ceil((L + 120) / 10) * 10, 0)} mm, 2 lanové svorky na kus` });
      else if (u.druh === 'spona') {
        const rozsah = (L - 2 * u.xVen) / Math.PI;
        r.push({ druh: 'nakup', nazev: u.pas ? u.pas.nazev : `Páska / spona ${fmt(u.w, 1)} mm`, ks: n, pozn: /paska|zip/.test(p.upev.paska) ? `délka ≥ ${fmt(Math.ceil((L + 60) / 10) * 10, 0)} mm + spona` : `rozsah spony přes Ø ${fmt(Math.ceil(rozsah), 0)} mm (obvod ${fmt(L, 0)} mm)` });
      } else r.push({ druh: 'nakup', nazev: u.pas ? u.pas.nazev : `Stahovací páska ${fmt(u.w, 1)} mm`, ks: n, pozn: `délka ≥ ${fmt(Math.ceil((L + 50) / 10) * 10, 0)} mm, venku černá (UV)` });
    } else if (u.druh === 'trmen') {
      r.push({ druh: 'nakup', nazev: u.hranaty ? `Hranatý U-třmen ${p.upev.zavit} pro jekl ${fmt(p.sloup.a)} × ${fmt(p.sloup.b)}` : `U-třmen ${p.upev.zavit} pro trubku Ø ${fmt(p.sedlo.D)}`, ks: u.rady.length * ks, pozn: `rozteč nohou ${fmt(2 * u.xL, 1)} mm, závit ≥ ${fmt(Math.ceil(o.hNadOsou + u.m + 4), 0)} mm nad osou` });
      r.push({ druh: 'nakup', nazev: `Matice ${p.upev.zavit} + podložka`, ks: 2 * u.rady.length * ks, pozn: 'nerez nebo zinek' });
    } else if (u.druh === 'vruty') {
      const L = Math.ceil((o.Zt + 6 * u.d) / 5) * 5;
      r.push({ druh: 'nakup', nazev: `Vrut Ø ${fmt(u.d)} × ${L} se zápustnou hlavou`, ks: u.rady.length * ks, pozn: 'nerez nebo zinek, do dřeva ≥ 6 d' });
    } else if (u.druh === 'nyt') {
      const L = Math.ceil((o.Zt - u.hZap + 8) / 2) * 2;
      r.push({ druh: 'nakup', nazev: `Šroub ${u.zavit} × ${L} ISO 4762`, ks: u.rady.length * ks, pozn: 'nerez' });
      r.push({ druh: 'nakup', nazev: `Nýtovací matice ${u.zavit} (ocel / nerez)`, ks: u.rady.length * ks, pozn: 'do sloupu kleštěmi na nýtovací matice' });
    } else if (u.druh === 'magnety') {
      r.push({ druh: 'nakup', nazev: `Neodymový magnet Ø ${fmt(u.Dm)} × ${fmt(u.hm)} mm`, ks: u.pozice.length * u.rady.length * ks, pozn: 'vlepit (epoxid / kyanoakrylát), stejná polarita' });
    } else if (u.druh === 'vhb') {
      r.push({ druh: 'nakup', nazev: `Oboustranná páska VHB tl. ${fmt(o.vhb, 1)} mm`, ks, pozn: `≈ ${fmt(2 * o.xe, 0)} × ${fmt(o.Ly, 0)} mm, odmastit, 24 h vytvrdit` });
    } else if (u.druh === 'objimka') {
      const ob = o.obj, n = ob.ys.length * 2 * ks, L = Math.ceil((ob.deskaDole ? 2 * (ob.zDel - ob.nutZ0) + ob.M.m * 2 + ob.mezeraSkut + 10 : (ob.nutZ0 + ob.M.m + 2) - (ob.zTop2 - ob.hU2) + 3) / 5) * 5;
      if (ob.deskaDole) r.push({ druh: 'nakup', nazev: `Závitová tyč ${ob.zavit} × ${L}`, ks: n, pozn: '+ 2 matice na kus' }, { druh: 'nakup', nazev: `Matice ${ob.zavit} ISO 4032`, ks: 2 * n, pozn: 'do bočních kapes' });
      else {
        r.push({ druh: 'nakup', nazev: `Šroub ${ob.zavit} × ${L} ISO 4762`, ks: n, pozn: 'zespodu dolní půlkou' });
        r.push(ob.matice === 'bok' ? { druh: 'nakup', nazev: `Matice ${ob.zavit} ISO 4032`, ks: n, pozn: 'bokem do kapsy horní půlky' } : { druh: 'nakup', nazev: `Zatavovací vložka ${ob.zavit}`, ks: n, pozn: 'do horní půlky zespodu' });
      }
    }
    const kbK = kb.otvory.filter(h => h.role !== 'striska'), kbS = kb.otvory.filter(h => h.role === 'striska');
    const z = p.krab.zavit;
    const prvky = (n, kde) => {
      if (!n) return;
      if (p.krab.prvek === 'matice') { r.push({ druh: 'nakup', nazev: `Šroub ${z} × ${Math.ceil(p.krab.stena + 3 + kb.m)}–${Math.ceil(p.krab.stena + 8 + kb.m)}`, ks: n, pozn: kde }); r.push({ druh: 'nakup', nazev: `Matice ${z} ${z === '1/4"' ? 'UNC' : 'ISO 4032'}`, ks: n, pozn: 'do šachty zespodu' }); }
      else if (p.krab.prvek === 'vlozka') { r.push({ druh: 'nakup', nazev: `Zatavovací vložka ${z} (Ø ${fmt(kb.Dv0, 1)} × ${fmt(kb.Lv0, 1)})`, ks: n, pozn: 'zatlačit páječkou' }); r.push({ druh: 'nakup', nazev: `Šroub ${z} × ${Math.ceil(kb.Lv0 + 3)}`, ks: n, pozn: kde }); }
      else if (p.krab.prvek === 'samorez') r.push({ druh: 'nakup', nazev: `Samořezný šroub do plastu Ø ${fmt(kb.d)} × ${Math.ceil(kb.hl + 3)}`, ks: n, pozn: `předvrtáno Ø ${fmt(kb.D, 1)}` });
      else if (p.krab.prvek === 'keyhole') r.push({ druh: 'nakup', nazev: `Šroub ${z} s půlkulatou hlavou`, ks: n, pozn: 'v zádech přístroje, hlava 3 mm nad' });
      else if (p.krab.vzor !== 'mrizka') r.push({ druh: 'nakup', nazev: `Šroub ${z} + matice + podložka`, ks: n, pozn: 'průchozí otvory' });
    };
    if (o.rychlo) {
      if (kbK.length) {
        const M = MATICE[z];
        r.push({ druh: 'nakup', nazev: `Šroub ${z} × ${Math.ceil(o.rychlo.tlA + 3)}`, ks: kbK.length * ks, pozn: 'zevnitř krabice do adaptéru' });
        r.push({ druh: 'nakup', nazev: `Matice ${z}`, ks: kbK.length * ks, pozn: `do kapes adaptéru (s ${fmt(M.s, 1)})` });
      }
    } else prvky(kbK.length * ks, 'skrz záda krabice');
    if (kbS.length) {
      const sp = p.krab.prvek;
      if (sp === 'vlozka') r.push({ druh: 'nakup', nazev: `Zatavovací vložka ${z} + šroub`, ks: kbS.length * ks, pozn: 'stříška' });
      else r.push({ druh: 'nakup', nazev: `Šroub ${z} + matice`, ks: kbS.length * ks, pozn: 'stříška' });
    }
    if (p.krab.vzor === 'din' && !p.krab.dinTisk) r.push({ druh: 'nakup', nazev: `DIN lišta TS35 × ${fmt(Math.min(p.deska.W - 4, p.krab.a + 30), 0)} mm`, ks, pozn: 'kovová, přišroubovat' });
    if (o.kabel) r.push({ druh: 'nakup', nazev: `Kabelová průchodka / vývodka pro Ø ${fmt(p.kabel.d)}`, ks, pozn: 'do zad krabice' });
    if (o.tesneni) r.push({ druh: 'nakup', nazev: `Těsnicí šňůra Ø ${fmt(o.tesneni.sirka + 0.5, 1)} mm (EPDM / pěnová)`, ks, pozn: `délka ${fmt(2 * (o.tesneni.W + o.tesneni.H), 0)} mm` });
    if (o.deleni) r.push({ druh: 'nakup', nazev: 'Kolík Ø 4 × 20 (ocel / kus filamentu)', ks: o.deleni.koliky.length * ks, pozn: '+ lepidlo na rybiny' });
    return r;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const n = NAZVY, sl = p.sloup;
    const sed = sl.tvar === 'hranol' ? `jekl ${fmt(sl.a)} × ${fmt(sl.b)}` : sl.tvar === 'polygon' ? `sloup ${sl.n}-boký ${fmt(p.sedlo.D)}`
      : p.druh === 'v' && p.dil !== 'objimka' && p.dil !== 'klip' ? `V-sedlo Ø ${fmt(p.sedlo.Dmin)}–${fmt(p.sedlo.Dmax)}` : p.druh === 'stupne' && p.dil !== 'objimka' && p.dil !== 'klip' ? `stupně Ø ${stupneSedla(p.sedlo).map(x => fmt(x)).join('/')}` : `sloup Ø ${fmt(p.sedlo.D)}`;
    return `${n.dil[p.dil]} · Deska ${fmt(p.deska.W)} × ${fmt(p.deska.H)} · ${sed} · ${p.dil === 'objimka' ? 'šrouby ' + p.objimka.zavit : n.upev[p.upev.druh]}`;
  }
  const TYP = 'sloup_krabice';
  const ulozProjekt = p => G.projektJson(TYP, p, 2);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Sloup → krabice');

  const API = {
    AKTUALIZACE, SLOUPY, KRABICE, PASKY, ZAVITY, ZAVITY_TRMEN, ZAVITY_OBJ, ZAVITY_NYT, MATICE, VLOZKY, HLAVY, MATERIALY, TRENI, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    silaMagnetu, dZ, normalizuj, predvolba, odvozene, dosedani, kontroly, kontrolyModelu, rozborDilu, kusovnik, delkaPasky, stupneSedla, dutinaStupne,
    zaoblenyObdelnik, mnohouhelnik, otocBody, posunBody, horniZ, polosirka, paprsek, obrysDesky, vObrysu,
    popis, ulozProjekt, nactiProjekt, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal, rad, deg,
  };
  /** Stavba přes manifold (stavba.js). */
  API.postav = (w, p, volby) => (uzel ? require('./stavba.js') : window.SLK_STAVBA).postav(w, p, volby, API);
  if (uzel) module.exports = API; else window.SLK = API;
})();
