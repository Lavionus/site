/* Lakovací a sušicí podpěry k 3D tisku – jádro generátoru (bez DOM a bez three.js, spustitelné v node).
   Druhy: hrotové podpěry (kužel, pyramida, jehla, hřebík nebo vrut jako špička), stohovatelné duté podpěry (kužel / pyramida,
   vnoří se do sebe), hřebenové lišty pro desky na hraně, otočný talíř (ložisko / kluzný čep), držák figurek s rukojetí a stojanem,
   háčky (S, do otvoru – úchytka, miska pantu), stojan na lišty (V podpěra, hrot do čela), trojnožka pro oboustranné lakování,
   kalibrační vzorek hrotu.
   Souřadnice: každý díl je postavený v TISKOVÉ POLOZE (z = 0 na podložce, hroty nahoru), jen talíř otočného stojánku má otocit = true
   (staví se v poloze použití, tiskne se horní plochou dolů). Sestava (deska na podpěrách) se skládá funkcí sestava().
   Rozměry ložisek ISO 15, matic ISO 4032, hřebíků a vrutů, misek pantů: typické – ověřit měřením (stav 12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const V = uzel ? require('./vypocty.js') : window.LAKP_VYP;
  const PISMO = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const fmt = G.fmt, kopie = G.kopie;
  const rad = s => s * Math.PI / 180;
  const TAU = 2 * Math.PI;
  const AKTUALIZACE = '12/2026';

  /* ---------------- tabulky ---------------- */
  /** Materiál tisku: hustota g/cm³, E (MPa), vtisková tvrdost hrotu (MPa ≈ 2,5–3 × mez kluzu), dovolené ohybové napětí háčku (MPa). Typické – ověřit. */
  const MATERIALY = {
    PLA: { nazev: 'PLA', hustota: 1.24, E: 3500, tvrdost: 150, sigma: 20, teplota: 55 },
    PETG: { nazev: 'PETG', hustota: 1.27, E: 2100, tvrdost: 110, sigma: 16, teplota: 70 },
    ABS: { nazev: 'ABS / ASA', hustota: 1.05, E: 2200, tvrdost: 100, sigma: 15, teplota: 90 },
  };
  /** Kuličková ložiska (ISO 15): d × D × B mm. */
  const LOZISKA = {
    625: { d: 5, D: 16, B: 5 }, 626: { d: 6, D: 19, B: 6 }, 608: { d: 8, D: 22, B: 7 },
    6000: { d: 10, D: 26, B: 8 }, 6001: { d: 12, D: 28, B: 8 }, 6200: { d: 10, D: 30, B: 9 }, 6202: { d: 15, D: 35, B: 11 },
  };
  /** Šestihranné matice ISO 4032: s = otvor klíče, m = výška, d = závit. */
  const MATICE = { M2: { d: 2, s: 4, m: 1.6 }, M3: { d: 3, s: 5.5, m: 2.4 }, M4: { d: 4, s: 7, m: 3.2 }, M5: { d: 5, s: 8, m: 4.7 } };
  /** Otvory pro háček: Ø a hloubka (mm) – typické, ověřit měřením. */
  const OTVORY = {
    uchytka: { nazev: 'otvor pro šroub úchytky (M4)', D: 4.5, hloubka: 10 },
    pant35: { nazev: 'miska pantu Ø 35', D: 35, hloubka: 11 },
    pant26: { nazev: 'miska pantu Ø 26', D: 26, hloubka: 10 },
    kolik8: { nazev: 'otvor pro kolík Ø 8', D: 8, hloubka: 10 },
    vlastni: { nazev: 'vlastní rozměr', D: 0, hloubka: 0 },
  };
  const NAZVY = {
    druh: { hrot: 'hrotové podpěry', stoh: 'stohovatelné podpěry', hreben: 'hřebenová lišta', talir: 'otočný talíř', figurka: 'držák figurek',
      hacek: 'háčky', listy: 'stojan na lišty', oboustranne: 'trojnožka (oboustranné lakování)', kalibrace: 'kalibrační vzorek hrotu' },
    tvarHrotu: { kuzel: 'kužel', pyramida: 'pyramida', jehla: 'kužel s jehlou', hrebik: 'hřebík jako špička', vrut: 'vrut jako špička' },
    tvarPodstavy: { kruh: 'kruhová', ctverec: 'čtvercová' },
    protiskluz: { nic: 'bez úpravy', kapsa: 'kapsa na pryžovou podložku', drazka: 'drážka na pryžový O-kroužek' },
    tvarStohu: { kuzel: 'kužel', pyramida: 'pyramida (4 hrany)' },
    talir: { lozisko: 'kuličkové ložisko', cep: 'kluzný čep' },
    horni: { magnet: 'kapsa na magnet', kolik: 'kolík', matice: 'matice / šroub', plocha: 'rovná plocha (lepicí guma)' },
    hacek: { S: 'S háček', otvor: 'háček do otvoru' },
    listy: { v: 'V podpěra', celo: 'hrot do čela' },
    celoHrot: { tisteny: 'tištěný hrot', vrut: 'vrut skrz sloupek' },
    rezim: { auto: 'automaticky (doporučení)', rucne: 'ručně' },
  };
  /** Barvy dílů – odlišné od legendy převisů (žlutá = strop/most, červená = převis). */
  const BARVY = { hrot: '#4F86D9', stoh: '#2FA58F', hreben: '#7E6BC9', podstava: '#5E8F5A', talir: '#4F86D9', rukojet: '#B455B6',
    stojan: '#6C7A89', hacek: '#2E8FC4', listy: '#7E6BC9', pavouk: '#2FA58F', kalibrace: '#6C7A89', deska: '#C9B79C' };

  const VYCHOZI = {
    verze: 1, nazev: 'Podpěry pod dvířka', druh: 'hrot', diry: 'kapka',
    hrot: { tvar: 'kuzel', hran: 4, D: 16, vyska: 30, spicka: 0.4, jehlaD: 2.4, jehlaL: 8, presah: 6 },
    kolik: { prumer: 2.5, hlava: 5.5, hlavaH: 1.4, vule: 0, vrutD: 3.5, vrutHlava: 7 },
    podstava: { tvar: 'kruh', D: 36, tl: 2.4, protiskluz: 'nic', podlozka: 10, hloubka: 0.8 },
    stoh: { tvar: 'kuzel', D: 34, vyska: 26, stena: 1.6, spicka: 0.5, vule: 0.3, lem: 4, lemTl: 1.2, vStohu: 8 },
    hreben: { pocet: 6, roztec: 30, deska: 18, zapust: 5, hloubka: 10, ukos: 15, sirka: 20, zaklad: 5 },
    talir: { typ: 'lozisko', lozisko: '608', D: 160, tl: 3, podstavaD: 110, podstavaTl: 3, cepD: 8, vule: 0.15, lic: 0, stena: 4, venec: true },
    figurka: { horni: 'magnet', D: 26, vyska: 70, hlavaD: 32, kolikD: 3, kolikL: 6, magnetD: 10, magnetH: 3, matice: 'M3', vule: 0.2, stojan: true, hloubka: 15 },
    hacek: { tvar: 'S', horni: 26, dolni: 14, rovna: 20, sirka: 5, tl: 5, otvor: 'uchytka', otvorD: 4.5, hloubka: 10, vule: 0.3 },
    listy: { typ: 'v', sirka: 40, patka: 60, delka: 30, vyska: 40, uhelV: 90, hloubkaV: 12, celoHrot: 'tisteny', hrotL: 12, hrotS: 8, tl: 30, vrutD: 3.5 },
    oboustranne: { ramen: 3, rozpeti: 70, vyska: 20, spicka: 0.4, D: 10, sirka: 8, tl: 3 },
    kalibrace: { spicky: '0,2; 0,3; 0,4; 0,6; 0,8; 1', D: 8, vyska: 12, popisky: true },
    sada: { auto: true, kusu: 4 },
    deska: { material: 'mdf', L: 716, B: 396, t: 18, hmotnost: 0, hustota: 700, E: 3000, Ep: 2500, tvrdost: 25 },
    rozmisteni: { rezim: 'auto', nx: 2, ny: 2, ax: 0, ay: 0, limit: 0.3, maxSila: 15 },
    tisk: { material: 'PLA', vrstva: 0.2, uhel: 45, podlozka: 220, mezera: 6 },
  };
  const MEZE = {
    'hrot.hran': [3, 8, 1], 'hrot.D': [4, 80], 'hrot.vyska': [5, 150], 'hrot.spicka': [0.2, 1], 'hrot.jehlaD': [1, 6], 'hrot.jehlaL': [1, 40], 'hrot.presah': [1, 30],
    'kolik.prumer': [1, 6], 'kolik.hlava': [2, 14], 'kolik.hlavaH': [0.4, 5], 'kolik.vule': [-0.4, 0.8], 'kolik.vrutD': [2, 6], 'kolik.vrutHlava': [3.5, 12],
    'podstava.D': [6, 150], 'podstava.tl': [0.8, 10], 'podstava.podlozka': [4, 40], 'podstava.hloubka': [0.3, 3],
    'stoh.D': [8, 150], 'stoh.vyska': [5, 150], 'stoh.stena': [0.6, 6], 'stoh.spicka': [0.2, 1], 'stoh.vule': [0, 1.5], 'stoh.lem': [0, 30], 'stoh.lemTl': [0.6, 5], 'stoh.vStohu': [2, 50, 1],
    'hreben.pocet': [1, 40, 1], 'hreben.roztec': [6, 120], 'hreben.deska': [2, 60], 'hreben.zapust': [0.5, 40], 'hreben.hloubka': [2, 60], 'hreben.ukos': [0, 40],
    'hreben.sirka': [4, 80], 'hreben.zaklad': [1.2, 30],
    'talir.D': [40, 400], 'talir.tl': [1.6, 12], 'talir.podstavaD': [30, 400], 'talir.podstavaTl': [1.6, 12], 'talir.cepD': [3, 20], 'talir.vule': [0, 1], 'talir.lic': [-0.3, 0.3], 'talir.stena': [1.6, 12],
    'figurka.D': [10, 60], 'figurka.vyska': [20, 200], 'figurka.hlavaD': [6, 100], 'figurka.kolikD': [1.5, 10], 'figurka.kolikL': [2, 30], 'figurka.magnetD': [3, 30], 'figurka.magnetH': [1, 10],
    'figurka.vule': [0, 1], 'figurka.hloubka': [5, 60],
    'hacek.horni': [4, 120], 'hacek.dolni': [4, 120], 'hacek.rovna': [0, 200], 'hacek.sirka': [2, 30], 'hacek.tl': [2, 30], 'hacek.otvorD': [2, 60], 'hacek.hloubka': [2, 40], 'hacek.vule': [0, 1],
    'listy.sirka': [10, 200], 'listy.patka': [10, 250], 'listy.delka': [5, 200], 'listy.vyska': [10, 200], 'listy.uhelV': [60, 150], 'listy.hloubkaV': [2, 80],
    'listy.hrotL': [3, 40], 'listy.hrotS': [3, 30], 'listy.tl': [8, 120], 'listy.vrutD': [2, 6],
    'oboustranne.ramen': [3, 6, 1], 'oboustranne.rozpeti': [15, 250], 'oboustranne.vyska': [4, 120], 'oboustranne.spicka': [0.2, 1], 'oboustranne.D': [3, 40],
    'oboustranne.sirka': [3, 40], 'oboustranne.tl': [1.2, 12],
    'kalibrace.D': [3, 30], 'kalibrace.vyska': [3, 60],
    'sada.kusu': [1, 64, 1],
    'deska.L': [10, 4000], 'deska.B': [5, 3000], 'deska.t': [0.5, 120], 'deska.hmotnost': [0, 500], 'deska.hustota': [50, 8000], 'deska.E': [10, 300000], 'deska.Ep': [10, 300000], 'deska.tvrdost': [1, 10000],
    'rozmisteni.nx': [2, 20, 1], 'rozmisteni.ny': [1, 12, 1], 'rozmisteni.ax': [0, 2000], 'rozmisteni.ay': [0, 1500], 'rozmisteni.limit': [0.02, 20], 'rozmisteni.maxSila': [0.5, 5000],
    'tisk.vrstva': [0.05, 0.4], 'tisk.uhel': [20, 75], 'tisk.podlozka': [100, 500], 'tisk.mezera': [2, 30],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), diry: ['kapka', 'kruh'], 'hrot.tvar': Object.keys(NAZVY.tvarHrotu), 'podstava.tvar': Object.keys(NAZVY.tvarPodstavy),
    'podstava.protiskluz': Object.keys(NAZVY.protiskluz), 'stoh.tvar': Object.keys(NAZVY.tvarStohu), 'talir.typ': Object.keys(NAZVY.talir),
    'talir.lozisko': Object.keys(LOZISKA), 'figurka.horni': Object.keys(NAZVY.horni), 'figurka.matice': Object.keys(MATICE),
    'hacek.tvar': Object.keys(NAZVY.hacek), 'hacek.otvor': Object.keys(OTVORY), 'listy.typ': Object.keys(NAZVY.listy), 'listy.celoHrot': Object.keys(NAZVY.celoHrot),
    'deska.material': Object.keys(V.DESKY), 'rozmisteni.rezim': Object.keys(NAZVY.rezim), 'tisk.material': Object.keys(MATERIALY),
  };

  /** Předvolby: jen odchylky od výchozího projektu. Skupina = druh (první skupina Předvoleb). */
  const PREDVOLBY = [
    { id: 'dvirka', skupina: 'Hrotové podpěry', nazev: 'Dvířka kuchyňské linky', popis: 'MDF 716 × 396 × 18, 4 kuželové hroty r 0,4',
      p: {} },
    { id: 'velka_deska', skupina: 'Hrotové podpěry', nazev: 'Velká deska – nábytkový bok', popis: 'DTD 2000 × 600 × 18, hroty podle průhybu',
      p: { nazev: 'Podpěry pod bok skříně', deska: { material: 'dtd', L: 2000, B: 600, t: 18 }, hrot: { vyska: 35, D: 18 }, podstava: { D: 40 } } },
    { id: 'pyramidy', skupina: 'Hrotové podpěry', nazev: 'Pyramidy pod 3D výtisky', popis: 'malé čtyřboké pyramidy, výtisk 200 × 150',
      p: { nazev: 'Pyramidy pod výtisky', hrot: { tvar: 'pyramida', D: 12, vyska: 18, spicka: 0.3 }, podstava: { tvar: 'ctverec', D: 22, tl: 1.6 },
        deska: { material: 'vlastni', L: 200, B: 150, t: 3, hmotnost: 0.12, hustota: 1240, E: 3500, Ep: 3500, tvrdost: 150 } } },
    { id: 'hrebiky', skupina: 'Hrotové podpěry', nazev: 'Hřebík jako vyměnitelná špička', popis: 'hřebík Ø 2,5 zespodu, kapsa na pryžovou podložku',
      p: { nazev: 'Podpěry s hřebíkem', hrot: { tvar: 'hrebik', D: 16, vyska: 32, presah: 6, spicka: 0.5 }, podstava: { protiskluz: 'kapsa' } } },
    { id: 'jehly', skupina: 'Hrotové podpěry', nazev: 'Jehly pod keramiku (glazura)', popis: 'kužel s jehlou, malý dotek na nevypálené glazuře',
      p: { nazev: 'Jehly pod keramiku', hrot: { tvar: 'jehla', D: 14, vyska: 26, jehlaD: 2.4, jehlaL: 8, spicka: 0.3 }, podstava: { D: 30 },
        deska: { material: 'keramika', L: 250, B: 250, t: 8 } } },
    { id: 'stoh', skupina: 'Stohovatelné podpěry', nazev: 'Stohovatelné kužely', popis: '8 kusů do sebe, lem pro stabilitu',
      p: { nazev: 'Stohovatelné podpěry', druh: 'stoh' } },
    { id: 'stoh_pyramidy', skupina: 'Stohovatelné podpěry', nazev: 'Stohovatelné pyramidy', popis: 'čtyřboké, bez lemu',
      p: { nazev: 'Stohovatelné pyramidy', druh: 'stoh', stoh: { tvar: 'pyramida', D: 30, vyska: 24, lem: 0 } } },
    { id: 'hreben', skupina: 'Hřebenové lišty', nazev: 'Hřeben na dvířka na hraně', popis: '6 štěrbin pro desky 18 mm, 2 lišty',
      p: { nazev: 'Hřeben na dvířka', druh: 'hreben', sada: { auto: false, kusu: 2 } } },
    { id: 'hreben_tenke', skupina: 'Hřebenové lišty', nazev: 'Hřeben na tenké desky 4 mm', popis: 'překližka, HDF, plexisklo – 10 štěrbin',
      p: { nazev: 'Hřeben na tenké desky', druh: 'hreben', hreben: { pocet: 10, roztec: 16, deska: 4, zapust: 3, hloubka: 7, ukos: 12, sirka: 16, zaklad: 4 }, sada: { auto: false, kusu: 2 },
        deska: { material: 'hdf', L: 400, B: 300, t: 4 } } },
    { id: 'talir', skupina: 'Otočný talíř', nazev: 'Lakovací talíř s ložiskem 608', popis: 'Ø 160, podstava Ø 110, opěrný věnec',
      p: { nazev: 'Otočný talíř 608', druh: 'talir', sada: { auto: false, kusu: 1 } } },
    { id: 'talir_cep', skupina: 'Otočný talíř', nazev: 'Malý talíř s kluzným čepem', popis: 'Ø 120 bez ložiska – figurky, modely',
      p: { nazev: 'Otočný talíř malý', druh: 'talir', talir: { typ: 'cep', D: 120, podstavaD: 90, cepD: 8, vule: 0.3 }, sada: { auto: false, kusu: 1 } } },
    { id: 'figurka', skupina: 'Držák figurek', nazev: 'Rukojeti s magnetem + stojan', popis: '6 rukojetí Ø 26, magnet 10 × 3',
      p: { nazev: 'Držáky figurek', druh: 'figurka', sada: { auto: false, kusu: 6 } } },
    { id: 'figurka_kolik', skupina: 'Držák figurek', nazev: 'Rukojeť s kolíkem', popis: 'kolík Ø 3 do vyvrtaného otvoru v podstavci',
      p: { nazev: 'Rukojeť s kolíkem', druh: 'figurka', figurka: { horni: 'kolik', stojan: false }, sada: { auto: false, kusu: 2 } } },
    { id: 'hacek_s', skupina: 'Háčky', nazev: 'S háček na tyč', popis: 'tyč Ø 26, dole Ø 14',
      p: { nazev: 'S háčky', druh: 'hacek', sada: { auto: false, kusu: 4 } } },
    { id: 'hacek_pant', skupina: 'Háčky', nazev: 'Háček do misky pantu', popis: 'dvířka visí za misky Ø 35',
      p: { nazev: 'Háčky do pantů', druh: 'hacek', hacek: { tvar: 'otvor', otvor: 'pant35', otvorD: 35, hloubka: 10, sirka: 7, tl: 6, rovna: 40 }, sada: { auto: false, kusu: 2 } } },
    { id: 'hacek_uchytka', skupina: 'Háčky', nazev: 'Háček do otvoru úchytky', popis: 'kolík do otvoru Ø 4,5 po šroubu úchytky',
      p: { nazev: 'Háčky do úchytek', druh: 'hacek', hacek: { tvar: 'otvor', otvor: 'uchytka', otvorD: 4.5, hloubka: 10, rovna: 30 }, sada: { auto: false, kusu: 2 } } },
    { id: 'lista', skupina: 'Stojan na lišty', nazev: 'Lišta na V podpěrách', popis: 'kulatá nebo profilovaná lišta 1 200 mm',
      p: { nazev: 'V podpěry na lišty', druh: 'listy', sada: { auto: false, kusu: 2 }, deska: { material: 'smrk', L: 1200, B: 40, t: 20 } } },
    { id: 'lista_celo', skupina: 'Stojan na lišty', nazev: 'Lišta na hrotech do čel', popis: 'lakování ze všech stran naráz',
      p: { nazev: 'Stojánky s hrotem do čela', druh: 'listy', listy: { typ: 'celo' }, sada: { auto: false, kusu: 2 }, deska: { material: 'smrk', L: 1200, B: 40, t: 20 } } },
    { id: 'oboustranne', skupina: 'Oboustranné lakování', nazev: 'Trojnožka pro otočení mokrého dílu', popis: '3 jehlové body, rozpětí 70 mm',
      p: { nazev: 'Trojnožka', druh: 'oboustranne', deska: { L: 300, B: 200, t: 12, material: 'preklizka' }, sada: { auto: false, kusu: 2 } } },
    { id: 'kalibrace', skupina: 'Kalibrace', nazev: 'Kalibrační vzorek hrotu', popis: 'hroty r 0,2–1 mm s popisky',
      p: { nazev: 'Kalibrace hrotu', druh: 'kalibrace', sada: { auto: false, kusu: 1 } } },
  ];

  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }

  /** Seznam poloměrů hrotů kalibračního vzorku „0,2; 0,4 0.6“ → [0.2, 0.4, 0.6] (0,2–1, nejvýš 10). */
  function ctiSpicky(t) {
    const out = [], chyby = [];
    for (const x0 of String(t || '').split(/[;\s]+/).filter(Boolean)) {
      const x = x0.replace(/,$/, ''), n = G.ctiCislo(x);
      if (!x) continue;
      if (!Number.isFinite(n) || n < 0.2 - 1e-9 || n > 1 + 1e-9) { chyby.push(x0); continue; }
      if (!out.includes(n)) out.push(n);
    }
    return { seznam: out.slice(0, 10), chyby, navic: Math.max(0, out.length - 10) };
  }

  /* ---------------- odvozené rozměry ---------------- */
  /** Kužel se špičkou zaoblenou koulí poloměru rt (vrchol v H), pata kužele R0 ve výšce z0.
      → {beta (poloviční úhel), Hc (výška myšleného vrcholu), s = tan beta, T: [r, z] bod dotyku koule, zc} */
  function kuzelSpicky(R0, z0, H, rt) {
    const zc = H - rt;
    let beta = Math.atan(R0 / Math.max(1e-6, H - z0));
    let Hc = H;
    for (let i = 0; i < 60; i++) { Hc = zc + rt / Math.sin(beta); beta = Math.atan(R0 / (Hc - z0)); }
    Hc = zc + rt / Math.sin(beta);
    return { beta, Hc, s: Math.tan(beta), zc, T: [rt * Math.cos(beta), zc + rt * Math.sin(beta)] };
  }
  /** Body profilu (r, z) od paty kužele (R0, z0) po vrchol (0, H) po oblouku špičky. */
  function profilSpicky(R0, z0, H, rt) {
    const k = kuzelSpicky(R0, z0, H, rt), body = [[R0, z0]];
    const n = Math.max(4, Math.ceil((Math.PI / 2 - k.beta) * rt / 0.04));
    for (let i = 0; i <= n; i++) { const a = k.beta + (Math.PI / 2 - k.beta) * i / n; body.push([i === n ? 0 : rt * Math.cos(a), k.zc + rt * Math.sin(a)]); }
    return body;
  }
  /** Nejkratší vzdálenost osy od hrany základny (rameno proti převrhnutí). */
  const ramenoZakladny = (tvar, D) => D / 2;

  /** Geometrie stohovatelné podpěry: R, s (sklon stěny – vodorovně na 1 mm výšky), Hc, krok stohu dz, výška stohu. */
  function geometrieStohu(p) {
    const S = p.stoh;
    if (S.tvar === 'pyramida') {
      const n = 4, A0 = S.D / 2, At = S.spicka, s = (A0 - At) / S.vyska;
      const dz = (S.stena + S.vule) / s;
      return { tvar: 'pyramida', n, A0, At, s, Hc: A0 / s, dz, vrcholDutiny: (A0 - S.stena) / s, uhel: Math.atan(s) * 180 / Math.PI,
        vyskaStohu: S.vyska + (S.vStohu - 1) * dz, rameno: A0 + S.lem };
    }
    const k = kuzelSpicky(S.D / 2, 0, S.vyska, S.spicka), s = k.s;
    const dz = (S.stena + S.vule) / s;
    return { tvar: 'kuzel', R: S.D / 2, s, Hc: k.Hc, dz, vrcholDutiny: (S.D / 2 - S.stena) / s, uhel: k.beta * 180 / Math.PI,
      vyskaStohu: S.vyska + (S.vStohu - 1) * dz, rameno: S.D / 2 + S.lem };
  }
  /** Geometrie štěrbiny hřebenu: šířka nahoře Wt, dole Wb, hloubka uložení desky, délka lišty, výška. */
  function geometrieHrebene(p) {
    const h = p.hreben, tg = Math.tan(rad(h.ukos));
    const Wt = h.deska + 2 * h.zapust * tg;
    const Wb = Math.max(1, Math.min(Wt, h.deska - 2 * (h.hloubka - h.zapust) * tg));
    const zap = Wt - Wb > 1e-9 ? h.hloubka * (Wt - h.deska) / (Wt - Wb) : h.hloubka;
    return { Wt, Wb, zapust: Math.min(zap, h.hloubka), delka: h.pocet * h.roztec, vyska: h.zaklad + h.hloubka, zub: h.roztec - Wt,
      naklon: Math.atan((Wt - h.deska) / Math.max(1, zap)) * 180 / Math.PI };
  }
  /** Geometrie otočného talíře. */
  function geometrieTaliru(p) {
    const t = p.talir, L = LOZISKA[t.lozisko];
    if (t.typ === 'lozisko') {
      return { lozisko: L, cep: L.d + t.lic, kapsa: L.D + t.vule, naboj: L.D + t.vule + 2 * t.stena, nabojH: L.B, distanc: Math.max(L.d + 2, L.d + 0.25 * (L.D - L.d)),
        cepH: 1 + L.B - 0.3, vyska: t.podstavaTl + 1 + L.B + t.tl };
    }
    const nabojH = Math.max(6, t.cepD * 1.2);
    return { cep: t.cepD, kapsa: t.cepD + t.vule, naboj: t.cepD + t.vule + 2 * t.stena, nabojH, distanc: t.cepD + 2 * t.stena + 6, cepH: 1 + nabojH - 0.5,
      vyska: t.podstavaTl + 1 + nabojH + t.tl };
  }
  /** Rozměry háčku: poloměry střednic, výška. */
  function geometrieHacku(p) {
    const h = p.hacek, r1 = h.horni / 2 + h.sirka / 2, r2 = h.dolni / 2 + h.sirka / 2;
    const ot = h.otvor === 'vlastni' ? { D: h.otvorD, hloubka: h.hloubka } : OTVORY[h.otvor];
    const rp = (ot.D - h.vule) / 2;
    return { r1, r2, rp, ap: rp * Math.cos(Math.PI / 8), otvor: ot, hloubka: h.otvor === 'vlastni' ? h.hloubka : ot.hloubka };
  }

  /** Deska z projektu (pro výpočty). */
  const deska = p => V.deska(p.deska);
  /** Rozmístění podpěr pod deskou podle druhu (null u druhů bez desky). */
  function rozmisteni(p) {
    const D = deska(p);
    if (p.druh === 'hrot' || p.druh === 'stoh') {
      const patka = p.druh === 'stoh' ? p.stoh.D + 2 * p.stoh.lem : Math.max(p.podstava.D, p.hrot.D);
      return Object.assign({ typ: 'mrizka', D }, V.rozmisteni(D, p.rozmisteni, patka));
    }
    if (p.druh === 'oboustranne') {
      const o = p.oboustranne, body = [];
      for (let i = 0; i < o.ramen; i++) { const a = rad(90 + 360 * i / o.ramen); body.push({ x: D.L / 2 + o.rozpeti * Math.cos(a), y: D.B / 2 + o.rozpeti * Math.sin(a) }); }
      const r = V.rozborBodu(D, body);
      return { typ: 'body', D, body: r.F, rozbor: r, nx: o.ramen, ny: 1, xs: body.map(b => b.x), ys: [], poznamky: [] };
    }
    if (p.druh === 'listy' || p.druh === 'hreben') {
      // dvě podpěry (lišty / hřebeny) pod délkou dílu v bodech minimálního průhybu
      const a = V.optimalniOdsazeni(2) * D.L, xs = [a, D.L - a];
      const EI = p.druh === 'hreben' ? D.E * D.t * D.B ** 3 / 12 : D.E * D.B * D.t ** 3 / 12;
      const b = V.nosnik(D.L, EI, D.W / D.L, xs);
      return { typ: 'osa', D, nx: 2, ny: 1, xs, ys: [D.B / 2], ax: a, body: xs.map((x, i) => ({ x, y: D.B / 2, F: b.reakce[i] })),
        rozbor: { bx: b, wMax: Math.abs(b.wMax), Fmax: Math.max(...b.reakce) }, poznamky: [] };
    }
    return null;
  }
  /** Počet kusů hlavního dílu. */
  function pocetKusu(p, roz) {
    if (p.sada.auto && (p.druh === 'hrot' || p.druh === 'stoh')) { const r = roz || rozmisteni(p); return r ? r.body.length : p.sada.kusu; }
    return p.sada.kusu;
  }

  /** Seznam dílů (specifikace pro postav). */
  function seznamDilu(p, roz) {
    const ks = pocetKusu(p, roz), out = [];
    const dil = (typ, jmeno, nazev, k = ks, extra = {}) => out.push(Object.assign({ typ, jmeno, nazev, ks: k }, extra));
    const H = p.hrot;
    switch (p.druh) {
      case 'hrot': dil('hrot', 'podpera_' + H.tvar, `Podpěra – ${NAZVY.tvarHrotu[H.tvar]} ${fmt(H.vyska)} mm`); break;
      case 'stoh': dil('stoh', 'stoh_' + p.stoh.tvar, `Stohovatelná podpěra – ${NAZVY.tvarStohu[p.stoh.tvar].split(' ')[0]}`); break;
      case 'hreben': dil('hreben', 'hreben', `Hřebenová lišta ${p.hreben.pocet} × ${fmt(p.hreben.deska)} mm`); break;
      case 'talir': dil('podstava', 'talir_podstava', 'Podstava talíře', ks); dil('talir', 'talir', `Talíř Ø ${fmt(p.talir.D, 0)}`, ks); break;
      case 'figurka':
        dil('rukojet', 'rukojet', `Rukojeť – ${NAZVY.horni[p.figurka.horni].split(' (')[0]}`);
        if (p.figurka.stojan) dil('stojan', 'stojan', `Stojan na ${ks} ${ks === 1 ? 'rukojeť' : ks < 5 ? 'rukojeti' : 'rukojetí'}`, 1);
        break;
      case 'hacek': dil('hacek', 'hacek_' + p.hacek.tvar, p.hacek.tvar === 'S' ? 'S háček' : `Háček do otvoru Ø ${fmt(geometrieHacku(p).otvor.D, 1)}`); break;
      case 'listy': dil('listy', 'listy_' + p.listy.typ, p.listy.typ === 'v' ? 'V podpěra' : 'Stojánek s hrotem do čela'); break;
      case 'oboustranne': dil('pavouk', 'trojnozka', `${p.oboustranne.ramen === 3 ? 'Trojnožka' : p.oboustranne.ramen + 'ramenný pavouk'} – rozpětí ${fmt(p.oboustranne.rozpeti, 0)}`); break;
      default: dil('kalibrace', 'kalibrace_hrotu', 'Kalibrační vzorek hrotu', ks);
    }
    return out;
  }

  /** Odvozené hodnoty projektu (bez manifoldu). */
  function odvozene(p) {
    const roz = rozmisteni(p);
    return { roz, dily: seznamDilu(p, roz), stoh: geometrieStohu(p), hreben: geometrieHrebene(p), talir: geometrieTaliru(p), hacek: geometrieHacku(p),
      spicky: ctiSpicky(p.kalibrace.spicky), deska: deska(p) };
  }

  /* ---------------- stavba přes manifold ---------------- */
  const segmenty = r => Math.max(24, Math.min(160, Math.ceil(TAU * r / 0.5 / 4) * 4));

  function postav(w, p, volby = {}) {
    const t0 = Date.now(), o = odvozene(p);
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const poly = body => kk(new CS([body], 'Positive'));
    const kruh = (r, x = 0, y = 0, n) => kk(kk(CS.circle(r, n || segmenty(r))).translate([x, y]));
    const kruhDira = (r, x = 0, y = 0) => { const n = segmenty(r); return kk(kk(CS.circle(r / Math.cos(Math.PI / n), n)).translate([x, y])); };
    const obdelnik = (x0, y0, x1, y1) => kk(kk(CS.square([x1 - x0, y1 - y0])).translate([x0, y0]));
    const vysun = (cs, za, zb) => kk(kk(cs.extrude(zb - za)).translate([0, 0, za]));
    const valec = (r, za, zb, x = 0, y = 0) => kk(kk(M.cylinder(zb - za, r, r, segmenty(r))).translate([x, y, za]));
    const valecDira = (r, za, zb, x = 0, y = 0) => { const n = segmenty(r); return kk(kk(M.cylinder(zb - za, r / Math.cos(Math.PI / n), r / Math.cos(Math.PI / n), n)).translate([x, y, za])); };
    const kuzelM = (r0, r1, za, zb, x = 0, y = 0) => { const n = segmenty(Math.max(r0, r1)); return kk(kk(M.cylinder(zb - za, r0, r1, n)).translate([x, y, za])); };
    /** Rotační těleso z profilu [[r, z]…] (r ≥ 0, uzavřený obrys proti směru hodinek), osa = z. */
    const rotace = (profil, rmax) => kk(poly(profil).revolve(segmenty(rmax)));
    const presun = (m, x, y, z = 0) => kk(m.translate([x, y, z]));
    const unie = a => (a.length === 1 ? a[0] : kk(M.union(a)));
    const rozdil = (a, b) => (b.length ? kk(M.difference([a].concat(b))) : a);
    const mnohouhelnik = (n, R, natoc = 0) => Array.from({ length: n }, (_, i) => { const a = natoc + TAU * i / n; return [R * Math.cos(a), R * Math.sin(a)]; });
    /** Konvexní obal bodů [x, y, z]. */
    const obal3 = body => kk(M.hull(body));

    /** Kužel se zaoblenou špičkou od výšky z0 (pata poloměru R0) – rotační těleso včetně kousku pod z0 (překryv). */
    const kuzelSeSpickou = (R0, z0, H, rt) => rotace([[0, z0 - 0.01], [R0, z0 - 0.01]].concat(profilSpicky(R0, z0, H, rt)), R0);
    /** Podstava (kruh / čtverec), z 0 do tl, s protiskluzovou úpravou zespodu. */
    function podstava(P) {
      let m = P.tvar === 'ctverec' ? kk(kk(M.cube([P.D, P.D, P.tl])).translate([-P.D / 2, -P.D / 2, 0])) : valec(P.D / 2, 0, P.tl);
      return m;
    }
    function protiskluz(P, telo) {
      if (P.protiskluz === 'kapsa') return rozdil(telo, [valec(P.podlozka / 2 + 0.2, -0.01, P.hloubka)]);
      if (P.protiskluz === 'drazka') {      // drážka pod O-kroužek: obdélníkový žlábek dole (strop přemostí)
        const r = P.D / 2 - 2 - P.podlozka / 4, s = Math.min(1.8, P.podlozka / 4);
        if (r - s / 2 < 2) return telo;
        return rozdil(telo, [kk(M.difference([valec(r + s / 2, -0.01, P.hloubka), valec(r - s / 2, -0.02, P.hloubka + 0.01)]))]);
      }
      return telo;
    }

    /* ---------- jednotlivé druhy ---------- */
    function hrot() {
      const H = p.hrot, P = p.podstava, R = H.D / 2, zt = P.tl, info = {};
      let telo;
      const zaklad = podstava(P);
      if (H.tvar === 'kuzel') telo = unie([zaklad, kuzelSeSpickou(R, zt, H.vyska, H.spicka)]);
      else if (H.tvar === 'pyramida') {
        const n = H.hran, nat = n === 4 ? Math.PI / 4 : Math.PI / 2, Rt = H.spicka / Math.cos(Math.PI / n);
        const body = mnohouhelnik(n, R, nat).map(([x, y]) => [x, y, zt - 0.01]).concat(mnohouhelnik(n, Rt, nat).map(([x, y]) => [x, y, H.vyska]));
        telo = unie([zaklad, obal3(body)]);
      } else if (H.tvar === 'jehla') {
        const rn = H.jehlaD / 2, zk = H.vyska - 2.5 * rn, zj = Math.max(zt + 0.5, Math.min(H.vyska - H.jehlaL, zk - 0.5));
        info.rn = rn; info.zj = zj;
        const prof = [[0, zt - 0.01], [R, zt - 0.01], [R, zt], [rn, zj], [rn, zk]].concat(profilSpicky(rn, zk, H.vyska, H.spicka).slice(1));
        telo = unie([zaklad, rotace(prof, R)]);
      } else {      // hřebík nebo vrut zespodu jako špička
        const K = p.kolik, vrut = H.tvar === 'vrut';
        const d = vrut ? K.vrutD : K.prumer, dira = vrut ? 0.7 * K.vrutD + K.vule : K.prumer + K.vule;
        const Hb = H.vyska - H.presah, rTop = Math.max(dira / 2 + 1.6, 2);
        info.dira = dira; info.Hb = Hb; info.d = d;
        telo = unie([zaklad, rotace([[0, zt - 0.01], [R, zt - 0.01], [R, zt], [rTop, Hb], [0, Hb]], R)]);
        const od = [valecDira(dira / 2, -0.01, Hb + 0.01)];
        if (vrut) { const rh = K.vrutHlava / 2 + 0.2; od.push(kuzelM(rh, dira / 2, -0.01, Math.max(0.1, rh - dira / 2) - 0.01)); info.zahloubeni = rh - dira / 2; }
        else { od.push(valecDira(K.hlava / 2 + 0.3, -0.01, K.hlavaH + 0.1)); info.zahloubeni = K.hlavaH + 0.1; }
        telo = rozdil(telo, od);
      }
      telo = protiskluz(P, telo);
      return { m: telo, info };
    }
    function stoh() {
      const S = p.stoh, g = o.stoh;
      let m;
      if (g.tvar === 'pyramida') {
        const n = 4, nat = Math.PI / 4, c = Math.cos(Math.PI / n), A0 = g.A0, At = g.At;
        const vnejsi = [obal3(mnohouhelnik(n, A0 / c, nat).map(([x, y]) => [x, y, 0]).concat(mnohouhelnik(n, At / c, nat).map(([x, y]) => [x, y, S.vyska])))];
        if (S.lem > 0) vnejsi.push(kk(kk(poly(mnohouhelnik(n, (A0 + S.lem) / c, nat)).extrude(S.lemTl))));
        const Ai = A0 - S.stena;
        const dutina = obal3(mnohouhelnik(n, Ai / c, nat).map(([x, y]) => [x, y, -0.01]).concat([[0, 0, g.vrcholDutiny]]));
        m = rozdil(unie(vnejsi), [dutina]);
      } else {
        const R = g.R, Ri = R - S.stena, prof = [[Ri, 0]];
        if (S.lem > 0) prof.push([R + S.lem, 0], [R + S.lem, S.lemTl], [R - g.s * S.lemTl, S.lemTl]);
        else prof.push([R, 0]);
        const sp = profilSpicky(R, 0, S.vyska, S.spicka);
        if (S.lem > 0) sp.shift(); else sp.shift();
        prof.push(...sp);
        prof.push([0, g.vrcholDutiny]);
        m = rotace(prof, R + S.lem);
      }
      return { m, info: {} };
    }
    function hreben() {
      const h = p.hreben, g = o.hreben, L = g.delka, Ht = g.vyska, body = [[0, 0], [L, 0], [L, Ht]];
      for (let i = h.pocet - 1; i >= 0; i--) {
        const xc = h.roztec / 2 + i * h.roztec;
        body.push([xc + g.Wt / 2, Ht], [xc + g.Wb / 2, Ht - h.hloubka], [xc - g.Wb / 2, Ht - h.hloubka], [xc - g.Wt / 2, Ht]);
      }
      body.push([0, Ht]);
      const m = kk(kk(kk(poly(body).extrude(h.sirka)).rotate([90, 0, 0])).translate([-L / 2, h.sirka / 2, 0]));
      return { m, info: {} };
    }
    function talirPodstava() {
      const t = p.talir, g = o.talir, zt = t.podstavaTl, cast = [valec(t.podstavaD / 2, 0, zt)];
      cast.push(valec(g.distanc / 2, zt - 0.01, zt + 1));
      const rc = g.cep / 2, zc = zt + g.cepH, sr = Math.min(0.5, rc * 0.3);
      cast.push(rotace([[0, zt + 0.5], [rc, zt + 0.5], [rc, zc - sr], [rc - sr, zc], [0, zc]], rc));
      if (t.venec) {
        const Rv = Math.min(t.podstavaD, t.D) / 2 - 5, hv = zt + 1 + g.nabojH - 0.8;
        if (Rv - 1.5 > g.distanc / 2 + 4) cast.push(kk(M.difference([valec(Rv + 1.5, zt - 0.01, hv), valec(Rv - 1.5, zt - 0.02, hv + 0.01)])));
      }
      return { m: unie(cast), info: {} };
    }
    function talir() {
      const t = p.talir, g = o.talir;
      const m = rozdil(unie([valec(g.naboj / 2, 0, g.nabojH + 0.01), valec(t.D / 2, g.nabojH, g.nabojH + t.tl)]), [valecDira(g.kapsa / 2, -0.01, g.nabojH)]);
      return { m, info: {}, otocit: true };
    }
    function rukojet() {
      const f = p.figurka, R = f.D / 2, Rh = Math.max(R, f.hlavaD / 2), Hn = f.vyska - 2 - (Rh - R), z = Math.min(0.6, R * 0.1);
      const prof = [[0, 0], [R - z, 0], [R, z], [R, Hn], [Rh, Hn + (Rh - R)], [Rh, f.vyska], [0, f.vyska]];
      let m = rotace(prof, Rh);
      const info = {};
      if (f.horni === 'magnet') { const hl = f.magnetH + 0.1; m = rozdil(m, [valecDira(f.magnetD / 2 + f.vule / 2, f.vyska - hl, f.vyska + 0.01)]); info.kapsa = hl; }
      else if (f.horni === 'kolik') {
        const rk = f.kolikD / 2, sr = Math.min(0.4, rk * 0.3), zt = f.vyska + f.kolikL;
        m = unie([m, rotace([[0, f.vyska - 0.01], [rk, f.vyska - 0.01], [rk, zt - sr], [rk - sr, zt], [0, zt]], rk)]);
      } else if (f.horni === 'matice') {
        const mt = MATICE[f.matice], s = mt.s + f.vule, hm = mt.m + 0.3, Rm = s / 2 / Math.cos(Math.PI / 6);
        const sest = kk(kk(poly(mnohouhelnik(6, Rm, 0)).extrude(hm + 0.01)).translate([0, 0, f.vyska - hm]));
        m = rozdil(m, [sest, valecDira(mt.d / 2 + 0.15, Math.max(1, f.vyska - hm - 12), f.vyska - hm + 0.01)]);
        info.matice = { s, hm };
      }
      return { m, info };
    }
    function stojan(ks) {
      const f = p.figurka, d = f.D + 2 * 0.4, bunka = d + 8, sl = Math.ceil(Math.sqrt(ks)), ra = Math.ceil(ks / sl);
      const X = sl * bunka + 4, Y = ra * bunka + 4, Hs = f.hloubka + 4, r = 4;
      const obrys = kk(CS.hull([kruh(r, -X / 2 + r, -Y / 2 + r), kruh(r, X / 2 - r, -Y / 2 + r), kruh(r, X / 2 - r, Y / 2 - r), kruh(r, -X / 2 + r, Y / 2 - r)]));
      const diry = [];
      for (let i = 0; i < ks; i++) { const c = i % sl, rr = Math.floor(i / sl); diry.push(valecDira(d / 2, 4, Hs + 0.01, -X / 2 + 2 + bunka * (c + 0.5), -Y / 2 + 2 + bunka * (rr + 0.5))); }
      return { m: rozdil(vysun(obrys, 0, Hs), diry), info: { X, Y, Hs, diry: ks, d } };
    }
    /** Mezikruží jako obrys: střed (cx, cy), poloměr střednice r, šířka w, úhly a0 → a1 (rad, proti směru hodinek). */
    function oblouk(cx, cy, r, w, a0, a1) {
      const n = Math.max(12, Math.ceil(Math.abs(a1 - a0) * (r + w / 2) / 0.5)), ven = [], dov = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; ven.push([cx + (r + w / 2) * Math.cos(a), cy + (r + w / 2) * Math.sin(a)]); dov.push([cx + (r - w / 2) * Math.cos(a), cy + (r - w / 2) * Math.sin(a)]); }
      return poly(ven.concat(dov.reverse()));
    }
    function hacek() {
      const h = p.hacek, g = o.hacek, w = h.sirka, r1 = g.r1, casti = [], vychyl = rad(50);
      // horní háček: střed (0, 0), oblouk od 0° přes vrchol k 180° + 50° (špička vlevo dole), dřík svisle dolů v x = r1
      casti.push(oblouk(0, 0, r1, w, 0, Math.PI + vychyl));
      const spicka = [r1 * Math.cos(Math.PI + vychyl), r1 * Math.sin(Math.PI + vychyl)];
      casti.push(kruh(w / 2, spicka[0], spicka[1]));
      const yd = -h.rovna;
      casti.push(obdelnik(r1 - w / 2, yd, r1 + w / 2, 0.01));
      const info = { r1, spicka };
      if (h.tvar === 'S') {
        const r2 = g.r2, cx = r1 + r2, cy = yd;
        casti.push(oblouk(cx, cy, r2, w, Math.PI, 2 * Math.PI + vychyl));
        casti.push(kruh(w / 2, cx + r2 * Math.cos(vychyl), cy + r2 * Math.sin(vychyl)));
        const cs = kk(CS.union(casti));
        return { m: vysun(cs, 0, h.tl), info: Object.assign(info, { r2, dolni: [cx, cy] }) };
      }
      // háček do otvoru: patka na konci dříku + osmiboký kolík ležící podél +x (spodní plocha na podložce)
      const ap = g.ap, yp = yd - Math.max(ap, w / 2);
      casti.push(obdelnik(r1 - w / 2, yp - ap, r1 + w / 2, yd + 0.01));
      const telo = vysun(kk(CS.union(casti)), 0, h.tl);
      const okt = kk(kk(CS.circle(g.rp, 8)).rotate(22.5));
      const kolik = kk(kk(kk(okt.extrude(g.hloubka + 0.5)).rotate([0, 90, 0])).translate([r1 + w / 2 - 0.5, yp, ap]));
      return { m: unie([telo, kolik]), info: Object.assign(info, { kolik: [r1 + w / 2, yp, ap] }) };
    }
    function listy() {
      const l = p.listy;
      if (l.typ === 'v') {
        const wv = 2 * l.hloubkaV * Math.tan(rad(l.uhelV / 2)), Bb = Math.max(l.patka, l.sirka), H = l.vyska;
        const body = [[-Bb / 2, 0], [Bb / 2, 0], [l.sirka / 2, H], [wv / 2, H], [0, H - l.hloubkaV], [-wv / 2, H], [-l.sirka / 2, H]];
        const m = kk(kk(kk(poly(body).extrude(l.delka)).rotate([90, 0, 0])).translate([0, l.delka / 2, 0]));
        return { m, info: { wv, dno: H - l.hloubkaV } };
      }
      // hrot do čela – staví se v tiskové poloze (leží na boku): profil v XY, tloušťka tl v z
      const wp = 12, hf = 6, H = l.vyska, s = l.hrotS, a = wp + l.hrotL + 25;
      const profil = kk(CS.union([obdelnik(0, 0, a, hf), obdelnik(0, 0, wp, H + s / 2 + 5)]));
      let m = vysun(profil, 0, l.tl);
      const info = { wp, hf, a, H };
      if (l.celoHrot === 'tisteny') {
        const zs = Math.min(l.tl, s), rt = 0.3, xt = wp + l.hrotL;
        m = unie([m, obal3([[wp - 0.5, H - s / 2, 0], [wp - 0.5, H + s / 2, 0], [wp - 0.5, H - s / 2, zs], [wp - 0.5, H + s / 2, zs], [xt, H, 0], [xt, H, 2 * rt]])]);
        info.spicka = [xt, H, rt];
      } else {
        const r = 0.7 * l.vrutD / 2 + 0.1, ob = G.obrysDiry(r, 32, p.diry !== 'kruh').map(([x, y]) => [-y, x]);
        const dira = kk(kk(kk(poly(ob).extrude(wp + 2)).rotate([0, 90, 0])).translate([-1, H, l.tl / 2]));
        m = rozdil(m, [dira]);
        info.dira = r;
      }
      return { m, info };
    }
    function pavouk() {
      const b = p.oboustranne, casti = [valec(Math.max(b.sirka, 6), 0, b.tl)];
      const konce = [];
      for (let i = 0; i < b.ramen; i++) {
        const a = rad(90 + 360 * i / b.ramen), x = b.rozpeti * Math.cos(a), y = b.rozpeti * Math.sin(a);
        casti.push(kk(kk(kk(M.cube([b.rozpeti, b.sirka, b.tl])).translate([0, -b.sirka / 2, 0])).rotate([0, 0, 90 + 360 * i / b.ramen])));
        casti.push(valec(b.D / 2, 0, b.tl, x, y));
        casti.push(presun(kuzelSeSpickou(b.D / 2, b.tl, b.vyska, b.spicka), x, y));
        konce.push([x, y]);
      }
      return { m: unie(casti), info: { konce } };
    }
    function kalibrace() {
      const k = p.kalibrace, sp = o.spicky.seznam.length ? o.spicky.seznam : [0.4], bunka = k.D + 4, n = sp.length;
      const X = n * bunka + 4, ypop = k.popisky ? 7 : 0, Y = k.D + 6 + ypop, tl = 2;
      const pas = kk(kk(M.cube([X, Y, tl])).translate([-X / 2, -k.D / 2 - 3 - ypop, 0]));
      const cast = [pas], odeber = [], hroty = [];
      sp.forEach((r, i) => {
        const x = -X / 2 + 2 + bunka * (i + 0.5);
        cast.push(presun(kuzelSeSpickou(k.D / 2, tl, k.vyska, r), x, 0));
        hroty.push({ x, r });
        if (k.popisky) odeber.push(popisekM(fmt(r, 2), x, -k.D / 2 - 3 - ypop / 2, tl, Math.min(3.4, (bunka - 2) / 2.6)));
      });
      return { m: rozdil(unie(cast), odeber.filter(Boolean)), info: { hroty, X, Y } };
    }
    /** Ražený popisek jednotahovým písmem (pantograf/pismo.js), střed (x, y), na ploše z = zt, hloubka 0,4 mm. */
    function popisekM(text, x, y, zt, vys) {
      if (!PISMO) return null;
      const t = PISMO.text(text, vys), lw = 0.6, kusy = [];
      const sx = t.sirka / 2, sy = vys / 2;
      for (const c of t.cary) for (let i = 1; i < c.length; i++) {
        const [x0, y0] = c[i - 1], [x1, y1] = c[i];
        kusy.push(kk(CS.hull([kruh(lw / 2, x0 - sx, y0 - sy, 12), kruh(lw / 2, x1 - sx, y1 - sy, 12)])));
      }
      if (!kusy.length) return null;
      return presun(vysun(kk(CS.union(kusy)), zt - 0.4, zt + 0.01), x, y);
    }

    try {
      const specs = volby.dily || o.dily, dily = [];
      for (const spec of specs) {
        let r;
        switch (spec.typ) {
          case 'hrot': r = hrot(); break;
          case 'stoh': r = stoh(); break;
          case 'hreben': r = hreben(); break;
          case 'podstava': r = talirPodstava(); break;
          case 'talir': r = talir(); break;
          case 'rukojet': r = rukojet(); break;
          case 'stojan': r = stojan(pocetKusu(p, o.roz)); break;
          case 'hacek': r = hacek(); break;
          case 'listy': r = listy(); break;
          case 'pavouk': r = pavouk(); break;
          default: r = kalibrace();
        }
        const barva = BARVY[spec.typ] || BARVY.hrot;
        const s = sit(kk, r.m, spec.jmeno, spec.nazev, barva, r.otocit);
        dily.push(Object.assign(s, { spec, ks: spec.ks, info: r.info || {} }));
      }
      return { dily, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Manifold → síť pro náhled a export (svaření shodných vrcholů ve float32, kontrola těles). */
  function sit(kk, m0, jmeno, nazev, barva, otocit) {
    const m = kk(m0.simplify(1e-4));
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
    const casti = m.decompose(), teles = casti.filter(c => c.volume() > 1e-6).length;
    for (const c of casti) c.delete();
    const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
    const f32 = new Float32Array(3), mapa = new Map(), novy = new Int32Array(vp.length / np), poz0 = [];
    for (let i = 0, v = 0; i < vp.length; i += np, v++) {
      f32[0] = vp[i]; f32[1] = vp[i + 1]; f32[2] = vp[i + 2];
      const kl = f32[0] + ',' + f32[1] + ',' + f32[2];
      let j = mapa.get(kl);
      if (j === undefined) { j = poz0.length / 3; mapa.set(kl, j); poz0.push(f32[0], f32[1], f32[2]); }
      novy[v] = j;
    }
    const idx = [];
    for (let t = 0; t < tv.length; t += 3) {
      const a = novy[tv[t]], b = novy[tv[t + 1]], c = novy[tv[t + 2]];
      if (a !== b && b !== c && a !== c) idx.push(a, b, c);
    }
    let poz = new Float32Array(poz0), ix = new Uint32Array(idx);
    if (!KRAB.kontrolaSite(poz, ix).uzavrena) {
      poz = new Float32Array(vp.length / np * 3);
      for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
      ix = new Uint32Array(tv);
    }
    return { jmeno, nazev, poz, idx: ix, objem: m.volume(), barva, otocit: !!otocit, teles };
  }

  /* ---------------- tisk a sestava ---------------- */
  /** Díly na podložce: každý díl ks krát, v tiskové poloze. */
  function kusy(model, p) {
    const vse = [];
    for (const d of model.dily) for (let i = 0; i < d.ks; i++) vse.push(Object.assign({}, d, { nazev: d.nazev + (d.ks > 1 ? ` (${i + 1})` : '') }));
    return G.tiskoveRozlozeni(vse, 1, p.tisk.mezera, p.tisk.podlozka);
  }
  /** Jeden díl v tiskové poloze (pro rozbor převisů). */
  const tiskovaPoloha = d => G.tiskoveRozlozeni([d], 1, 6, 1000)[0];

  /** Transformace sítě: otočení kolem osy x (stupně), z, pak posun. */
  function transformuj(d, { rx = 0, rz = 0, dx = 0, dy = 0, dz = 0, barva } = {}) {
    const P = new Float32Array(d.poz.length), cx = Math.cos(rad(rx)), sx = Math.sin(rad(rx)), cz = Math.cos(rad(rz)), sz = Math.sin(rad(rz));
    for (let i = 0; i < P.length; i += 3) {
      let x = d.poz[i], y = d.poz[i + 1], z = d.poz[i + 2];
      const y1 = y * cx - z * sx, z1 = y * sx + z * cx; y = y1; z = z1;
      const x2 = x * cz - y * sz, y2 = x * sz + y * cz; x = x2; y = y2;
      P[i] = x + dx; P[i + 1] = y + dy; P[i + 2] = z + dz;
    }
    return Object.assign({}, d, { poz: P }, barva ? { barva } : {});
  }
  const vyskaDilu = d => G.obal(d.poz)[5];
  /** Sestava pro náhled: díly v poloze použití + krabice (deska, lišty) jako {x0,y0,z0,x1,y1,z1}. */
  function sestava(p, model) {
    const o = model.o, D = o.deska, out = [], boxy = [];
    const d0 = model.dily[0];
    const deskaNa = (z, roz) => boxy.push({ x0: -D.L / 2, y0: -D.B / 2, z0: z, x1: D.L / 2, y1: D.B / 2, z1: z + D.t, roz });
    if (p.druh === 'hrot' || p.druh === 'stoh') {
      const roz = o.roz, H = vyskaDilu(d0);
      for (const b of roz.body.slice(0, 64)) out.push(transformuj(d0, { dx: b.x - D.L / 2, dy: b.y - D.B / 2 }));
      deskaNa(H);
      if (p.druh === 'stoh') {
        const g = o.stoh, x = D.L / 2 + p.stoh.D + 20;
        for (let i = 0; i < Math.min(p.stoh.vStohu, 12); i++) out.push(transformuj(d0, { dx: x, dy: 0, dz: i * g.dz, barva: i % 2 ? '#26897A' : d0.barva }));
      }
    } else if (p.druh === 'oboustranne') {
      out.push(d0); deskaNa(vyskaDilu(d0));
    } else if (p.druh === 'hreben') {
      const g = o.hreben, h = p.hreben, Lb = D.L, y = Lb / 2 - V.optimalniOdsazeni(2) * Lb, Ht = g.vyska;
      for (const s of [-1, 1]) out.push(transformuj(d0, { dx: 0, dy: s * y }));
      const zDesky = Ht - g.zapust;
      for (let i = 0; i < Math.min(h.pocet, 8); i++) {
        const xc = -g.delka / 2 + h.roztec / 2 + i * h.roztec;
        boxy.push({ x0: xc - h.deska / 2, y0: -Lb / 2, z0: zDesky, x1: xc + h.deska / 2, y1: Lb / 2, z1: zDesky + Math.min(D.B, 600) });
      }
    } else if (p.druh === 'talir') {
      const g = o.talir, pod = model.dily.find(d => d.spec.typ === 'podstava'), tal = model.dily.find(d => d.spec.typ === 'talir');
      out.push(pod, transformuj(tal, { dz: p.talir.podstavaTl + 1 }));
      if (g.lozisko) {
        const Lz = g.lozisko, z = p.talir.podstavaTl + 1;
        boxy.push({ valec: true, r: Lz.D / 2, ri: Lz.d / 2, z0: z, z1: z + Lz.B, barva: '#9aa4ae' });
      }
    } else if (p.druh === 'figurka') {
      const ruk = model.dily.find(d => d.spec.typ === 'rukojet'), st = model.dily.find(d => d.spec.typ === 'stojan');
      if (st) {
        const f = p.figurka, ks = pocetKusu(p, o.roz), bunka = f.D + 0.8 + 8, sl = Math.ceil(Math.sqrt(ks)), X = st.info.X, Y = st.info.Y;
        out.push(st);
        for (let i = 0; i < ks; i++) { const c = i % sl, r = Math.floor(i / sl); out.push(transformuj(ruk, { dx: -X / 2 + 2 + bunka * (c + 0.5), dy: -Y / 2 + 2 + bunka * (r + 0.5), dz: 4 })); }
      } else out.push(ruk);
    } else if (p.druh === 'listy') {
      const l = p.listy, Lb = Math.min(D.L, 1500), a = V.optimalniOdsazeni(2) * Lb;
      if (l.typ === 'v') {
        const dno = d0.info.dno, s = Math.sin(rad(l.uhelV / 2)), r = D.t / 2, zc = dno + r / s;     // kulatá lišta Ø t opřená o boky V
        for (const x of [-Lb / 2 + a, Lb / 2 - a]) out.push(transformuj(d0, { rz: 90, dx: x }));
        boxy.push({ x0: -Lb / 2, y0: -r, z0: zc - r, x1: Lb / 2, y1: r, z1: zc + r, roz: true });
      } else {
        const H = l.vyska, xs = 12 + l.hrotL;
        const zSp = l.celoHrot === 'tisteny' ? 0.3 : l.tl / 2;
        out.push(transformuj(d0, { rx: 90, dx: -Lb / 2 - xs + 4, dy: zSp }));
        out.push(transformuj(d0, { rx: 90, rz: 180, dx: Lb / 2 + xs - 4, dy: -zSp }));
        boxy.push({ x0: -Lb / 2, y0: -D.B / 2, z0: H - D.t / 2, x1: Lb / 2, y1: D.B / 2, z1: H + D.t / 2, roz: true });
      }
    } else out.push(...model.dily);
    return { dily: out, boxy };
  }

  /* ---------------- kontroly ---------------- */
  function kontroly(p) {
    const H = [], o = odvozene(p), mat = MATERIALY[p.tisk.material];
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    const P = p.podstava, h = p.hrot;
    if (p.druh === 'hrot') {
      const R = h.D / 2;
      if (h.D > P.D + 0.01) hl('varovani', `Kužel (Ø ${fmt(h.D)}) je širší než podstava (Ø ${fmt(P.D)}) – podstava nic nepřidá ke stabilitě.`, 'podstava.D', { text: `podstava Ø ${fmt(h.D + 12)}`, pole: 'podstava.D', hodnota: h.D + 12 });
      const st = V.stabilita(ramenoZakladny(P.tvar, Math.max(P.D, h.D)), h.vyska);
      if (st.pomer < 0.45) hl('varovani', `Úzká základna: podpěra se převrhne už při vodorovné síle ${fmt(100 * st.pomer, 0)} % zatížení (náklon ${fmt(st.uhel, 0)}°). Doporučeno Ø základny ≥ výška.`, ['podstava.D', 'hrot.vyska'],
        { text: `podstava Ø ${fmt(Math.ceil(h.vyska))}`, pole: 'podstava.D', hodnota: Math.min(150, Math.ceil(h.vyska)) });
      if (h.vyska - P.tl < 3 * h.spicka + 2) hl('chyba', 'Hrot je nižší než podstava – zvětšete výšku.', 'hrot.vyska', { text: `výška ${fmt(P.tl + 10)}`, pole: 'hrot.vyska', hodnota: P.tl + 10 });
      if (h.tvar === 'jehla') {
        if (h.jehlaD / 2 >= R - 0.5) hl('chyba', 'Jehla je širší než kužel.', 'hrot.jehlaD', { text: `jehla Ø ${fmt(Math.max(1, h.D / 4), 1)}`, pole: 'hrot.jehlaD', hodnota: Math.max(1, h.D / 4) });
        if (h.jehlaD < 1.6) hl('varovani', `Jehla Ø ${fmt(h.jehlaD, 1)} mm je na trysku 0,4 tenká – vytiskne se jako samotná stěna a ulomí se; doporučeno ≥ 2 mm.`, 'hrot.jehlaD', { text: 'jehla Ø 2,4', pole: 'hrot.jehlaD', hodnota: 2.4 });
        if (h.jehlaL > 5 * h.jehlaD) hl('varovani', `Jehla ${fmt(h.jehlaL)} × Ø ${fmt(h.jehlaD, 1)} je štíhlá (> 5 : 1) – bude se při tisku kývat; zkraťte ji nebo zesilte.`, 'hrot.jehlaL', { text: `délka ${fmt(5 * h.jehlaD, 1)}`, pole: 'hrot.jehlaL', hodnota: 5 * h.jehlaD });
        if (h.vyska - h.jehlaL < P.tl + 1) hl('chyba', 'Jehla je delší než celá podpěra.', 'hrot.jehlaL');
      }
      if (h.tvar === 'hrebik' || h.tvar === 'vrut') {
        const K = p.kolik, vrut = h.tvar === 'vrut', d = vrut ? K.vrutD : K.prumer, hlava = vrut ? K.vrutHlava : K.hlava;
        const Hb = h.vyska - h.presah;
        if (hlava <= d) hl('chyba', `Hlava ${vrut ? 'vrutu' : 'hřebíku'} musí být větší než dřík.`, vrut ? 'kolik.vrutHlava' : 'kolik.hlava');
        if (hlava / 2 + 1.2 > R) hl('chyba', `Hlava Ø ${fmt(hlava, 1)} se do kužele Ø ${fmt(h.D)} nevejde.`, 'hrot.D', { text: `kužel Ø ${fmt(hlava + 6)}`, pole: 'hrot.D', hodnota: hlava + 6 });
        if (Hb < (vrut ? (hlava - d) / 2 : K.hlavaH) + 3) hl('chyba', `Tělo podpěry (${fmt(Hb, 1)} mm pod špičkou) je na zahloubení hlavy nízké.`, ['hrot.vyska', 'hrot.presah'], { text: `přesah ${fmt(Math.max(1, h.vyska - (hlava + 8)), 0)}`, pole: 'hrot.presah', hodnota: Math.max(1, Math.round(h.vyska - (hlava + 8))) });
        if (!vrut) hl('info', 'Zahloubení hlavy hřebíku zespodu má strop – tiskárna ho přemostí (otvor uprostřed nevadí).', 'kolik.hlavaH');
        if (h.presah > 4 * d) hl('varovani', `Špička vyčnívá ${fmt(h.presah)} mm (> 4 × Ø) – pod těžkou deskou se ohne.`, 'hrot.presah', { text: `přesah ${fmt(3 * d, 0)}`, pole: 'hrot.presah', hodnota: Math.round(3 * d) });
      }
      if (h.spicka < 0.3 && h.tvar !== 'hrebik' && h.tvar !== 'vrut') hl('info', `Špička r ${fmt(h.spicka, 2)} mm je menší než stopa trysky 0,4 – vytiskne se přibližně (pomalu, s chlazením); skutečný poloměr ověří kalibrační vzorek.`, 'hrot.spicka');
      if (P.protiskluz !== 'nic') {
        if (P.protiskluz === 'kapsa' && P.podlozka + 3 > P.D) hl('varovani', `Kapsa Ø ${fmt(P.podlozka)} se do podstavy Ø ${fmt(P.D)} nevejde.`, 'podstava.podlozka', { text: `podložka Ø ${fmt(Math.max(4, P.D - 8))}`, pole: 'podstava.podlozka', hodnota: Math.max(4, P.D - 8) });
        if (P.hloubka > P.tl - 0.6) hl('varovani', `Kapsa / drážka ${fmt(P.hloubka, 1)} mm je hlubší než podstava ${fmt(P.tl, 1)} mm.`, 'podstava.hloubka', { text: `hloubka ${fmt(Math.max(0.3, P.tl - 0.8), 1)}`, pole: 'podstava.hloubka', hodnota: Math.max(0.3, P.tl - 0.8) });
        hl('info', 'Protiskluzová úprava zespodu má strop – tiskárna ho přemostí.', 'podstava.protiskluz');
      }
    }
    if (p.druh === 'stoh') {
      const S = p.stoh, g = o.stoh;
      if (g.uhel > 45 + 1e-6) {
        const Hmin = Math.ceil(g.tvar === 'pyramida' ? (g.A0 - g.At) : S.D / 2) + 1;
        hl('chyba', `Stěna svírá se svislicí ${fmt(g.uhel, 1)}° (> 45°) – dutina zespodu by převisala. Zvyšte podpěru nebo zužte základnu.`, ['stoh.vyska', 'stoh.D'], { text: `výška ${fmt(Hmin)}`, pole: 'stoh.vyska', hodnota: Math.min(150, Hmin) });
      }
      if (S.stena < 1.2) hl('varovani', `Stěna ${fmt(S.stena, 1)} mm je tenká (méně než 3 perimetry) – podpěra pruží.`, 'stoh.stena', { text: 'stěna 1,6', pole: 'stoh.stena', hodnota: 1.6 });
      if (S.lem > 0 && g.dz < S.lemTl + 0.2) hl('chyba', `Krok stohu ${fmt(g.dz, 2)} mm je menší než tloušťka lemu – lemy by do sebe narážely.`, 'stoh.lemTl', { text: `lem ${fmt(Math.max(0.6, g.dz - 0.4), 1)}`, pole: 'stoh.lemTl', hodnota: Math.max(0.6, Math.floor((g.dz - 0.4) * 10) / 10) });
      if (S.vule < 0.15) hl('varovani', 'Bez vůle se stohované kusy zaklíní – nastavte aspoň 0,2 mm.', 'stoh.vule', { text: 'vůle 0,3', pole: 'stoh.vule', hodnota: 0.3 });
      if (S.stena < S.spicka + 0.4) hl('chyba', 'Stěna musí být silnější než poloměr špičky + 0,4 mm (nad dutinou by nezbyl materiál).', 'stoh.stena', { text: `stěna ${fmt(S.spicka + 1, 1)}`, pole: 'stoh.stena', hodnota: S.spicka + 1 });
      const st = V.stabilita(g.rameno, S.vyska);
      if (st.pomer < 0.45) hl('varovani', `Úzká základna: převrhne se při vodorovné síle ${fmt(100 * st.pomer, 0)} % zatížení – přidejte lem.`, 'stoh.lem', { text: `lem ${fmt(Math.ceil(0.5 * S.vyska - S.D / 2))}`, pole: 'stoh.lem', hodnota: Math.max(0, Math.min(30, Math.ceil(0.5 * S.vyska - S.D / 2))) });
      if (S.spicka < 0.3) hl('info', `Špička r ${fmt(S.spicka, 2)} mm je menší než stopa trysky – vytiskne se přibližně.`, 'stoh.spicka');
    }
    if (p.druh === 'hreben') {
      const R = p.hreben, g = o.hreben;
      if (g.zub < 2.4) hl('chyba', `Mezi štěrbinami zbývá ${fmt(g.zub, 1)} mm – zub se ulomí (nejméně 2,4 mm).`, ['hreben.roztec', 'hreben.zapust'], { text: `rozteč ${fmt(Math.ceil(g.Wt + 3))}`, pole: 'hreben.roztec', hodnota: Math.ceil(g.Wt + 3) });
      if (R.zapust > R.hloubka) hl('chyba', 'Deska nemůže sedět hlouběji než je štěrbina.', 'hreben.zapust', { text: `uložení ${fmt(R.hloubka / 2)}`, pole: 'hreben.zapust', hodnota: R.hloubka / 2 });
      if (g.Wb >= R.deska - 0.05) hl('info', 'Štěrbina je dole širší než deska – deska dosedne hranou na dno (ne jen rohy).', 'hreben.ukos');
      if (R.ukos < 5) hl('info', 'Bez úkosu se deska dotýká celou plochou bočnic – úkos 10–20° nechá dotek jen na hranách.', 'hreben.ukos');
      if (g.delka > p.tisk.podlozka * Math.SQRT2 - 5) hl('varovani', `Lišta ${fmt(g.delka, 0)} mm se na podložku nevejde ani úhlopříčně – snižte počet štěrbin a tiskněte dvě.`, 'hreben.pocet',
        { text: `${Math.max(1, Math.floor((p.tisk.podlozka - 5) / R.roztec))} štěrbin`, pole: 'hreben.pocet', hodnota: Math.max(1, Math.floor((p.tisk.podlozka - 5) / R.roztec)) });
      else if (g.delka > p.tisk.podlozka) hl('info', `Lišta je delší než podložka – ve sliceru ji natočte úhlopříčně.`, 'tisk.podlozka');
    }
    if (p.druh === 'talir') {
      const t = p.talir, g = o.talir;
      if (t.D < g.naboj + 20) hl('chyba', 'Talíř je menší než náboj.', 'talir.D', { text: `Ø ${fmt(g.naboj + 40, 0)}`, pole: 'talir.D', hodnota: Math.ceil(g.naboj + 40) });
      if (t.podstavaD < g.distanc + 10) hl('chyba', 'Podstava je menší než čep s distančním kroužkem.', 'talir.podstavaD', { text: `Ø ${fmt(g.distanc + 30, 0)}`, pole: 'talir.podstavaD', hodnota: Math.ceil(g.distanc + 30) });
      if (t.podstavaD < 0.5 * t.D) hl('varovani', `Podstava Ø ${fmt(t.podstavaD, 0)} je menší než polovina talíře – při zatížení okraje se stojánek překlopí.`, 'talir.podstavaD', { text: `Ø ${fmt(Math.ceil(0.6 * t.D), 0)}`, pole: 'talir.podstavaD', hodnota: Math.ceil(0.6 * t.D) });
      if (t.typ === 'cep' && t.vule < 0.15) hl('varovani', 'Kluzný čep bez vůle se zadře – nastavte 0,2–0,4 mm (kalibrační vzorek).', 'talir.vule', { text: 'vůle 0,3', pole: 'talir.vule', hodnota: 0.3 });
      if (t.tl < 2.4 && t.D > 150) hl('info', 'Tenký velký talíř se pod tíhou prohne – zvažte 3–4 mm.', 'talir.tl');
      if (t.typ === 'lozisko') hl('info', `Ložisko ${t.lozisko} (${g.lozisko.d} × ${g.lozisko.D} × ${g.lozisko.B} mm, ISO 15) – lícování vyzkoušejte na čepu a kapse (vůle ${fmt(t.vule, 2)}, přesah čepu ${fmt(t.lic, 2)}).`, 'talir.vule');
    }
    if (p.druh === 'figurka') {
      const f = p.figurka;
      if (f.horni === 'magnet' && f.magnetD + f.vule > Math.max(f.D, f.hlavaD) - 2.4) hl('chyba', `Magnet Ø ${fmt(f.magnetD)} se do hlavy Ø ${fmt(Math.max(f.D, f.hlavaD))} nevejde (stěna ≥ 1,2 mm).`, 'figurka.magnetD', { text: `hlava Ø ${fmt(f.magnetD + 6)}`, pole: 'figurka.hlavaD', hodnota: f.magnetD + 6 });
      if (f.horni === 'magnet' && f.magnetH + 1 > f.vyska / 3) hl('varovani', 'Kapsa na magnet je vzhledem k rukojeti hluboká.', 'figurka.magnetH');
      if (f.horni === 'kolik' && f.kolikD < 2) hl('varovani', `Kolík Ø ${fmt(f.kolikD, 1)} mm se snadno ulomí – doporučeno ≥ 2,5 mm (nebo kovový drát).`, 'figurka.kolikD', { text: 'kolík Ø 3', pole: 'figurka.kolikD', hodnota: 3 });
      if (f.horni === 'kolik' && f.kolikL > 3 * f.kolikD) hl('varovani', 'Dlouhý tenký kolík se při tisku kývá – zkraťte ho.', 'figurka.kolikL', { text: `délka ${fmt(3 * f.kolikD, 1)}`, pole: 'figurka.kolikL', hodnota: 3 * f.kolikD });
      if (f.horni === 'matice' && MATICE[f.matice].s / Math.cos(Math.PI / 6) + 2.4 > Math.max(f.D, f.hlavaD)) hl('chyba', `Matice ${f.matice} se do hlavy nevejde.`, 'figurka.matice');
      if (f.hlavaD > f.D && f.hlavaD - f.D > f.vyska / 2) hl('varovani', 'Rozšíření hlavy je vyšší než polovina rukojeti.', 'figurka.hlavaD');
      if (f.D < 16) hl('info', 'Tenká rukojeť se špatně drží – pohodlné je Ø 22–30 mm.', 'figurka.D');
      if (f.stojan) {
        const ks = pocetKusu(p), d = f.D + 0.8, bunka = d + 8, sl = Math.ceil(Math.sqrt(ks)), X = sl * bunka + 4;
        if (X > p.tisk.podlozka) hl('varovani', `Stojan ${fmt(X, 0)} mm se na podložku nevejde – méně rukojetí na stojan.`, 'sada.kusu');
        if (f.vyska < f.hloubka * 2) hl('varovani', 'Rukojeť je v otvoru stojanu zasunutá víc než do poloviny.', 'figurka.hloubka');
      }
    }
    if (p.druh === 'hacek') {
      const k = p.hacek, g = o.hacek;
      if (k.sirka < 3 || k.tl < 3) hl('varovani', 'Háček tenčí než 3 mm se snadno ohne.', ['hacek.sirka', 'hacek.tl'], { text: 'průřez 5 × 5', zmeny: { 'hacek.sirka': 5, 'hacek.tl': 5 } });
      if (k.tvar === 'otvor') {
        if (g.otvor.D < 2) hl('chyba', 'Zadejte průměr otvoru.', 'hacek.otvorD');
        if (g.rp < 1.2) hl('varovani', `Kolík Ø ${fmt(2 * g.rp, 1)} mm je na tisk tenký – vylomí se.`, 'hacek.vule');
        if (2 * g.ap > 3 * k.tl && g.otvor.D > 15) hl('info', `Kolík Ø ${fmt(g.otvor.D)} je mnohem silnější než háček – zesilte dřík (šířka/tloušťka).`, 'hacek.tl');
      }
      if (k.rovna < k.sirka && k.tvar === 'S') hl('info', 'Bez rovné části se oba oblouky téměř dotýkají.', 'hacek.rovna');
      const u = unosnostHacku(p, o), naHacek = o.deska.m / Math.max(1, pocetKusu(p));
      if (naHacek > u.kg) {
        const w2 = Math.min(30, Math.ceil(k.sirka * Math.sqrt(naHacek / u.kg) * 1.15 * 2) / 2);
        hl('varovani', `Na jeden háček připadá ${fmt(naHacek, 2)} kg, ${u.cast} unese ≈ ${fmt(u.kg, 2)} kg (${mat.nazev}, orientačně) – zesilte průřez nebo přidejte háčky.`, ['hacek.sirka', 'sada.kusu', 'deska.hmotnost'],
          u.cast === 'oblouk' && !(u.kolik < naHacek) ? { text: `šířka ${fmt(w2, 1)} mm`, pole: 'hacek.sirka', hodnota: w2 } : undefined);
      }
    }
    if (p.druh === 'listy') {
      const l = p.listy;
      if (l.typ === 'v') {
        const wv = 2 * l.hloubkaV * Math.tan(rad(l.uhelV / 2));
        if (wv > l.sirka - 3) hl('chyba', `Výřez V (${fmt(wv, 1)} mm) je širší než podpěra (${fmt(l.sirka)} mm).`, ['listy.hloubkaV', 'listy.sirka'], { text: `šířka ${fmt(Math.ceil(wv + 8))}`, pole: 'listy.sirka', hodnota: Math.ceil(wv + 8) });
        if (l.hloubkaV > l.vyska - 3) hl('chyba', 'Výřez V je hlubší než podpěra.', 'listy.hloubkaV', { text: `hloubka ${fmt(l.vyska / 3, 0)}`, pole: 'listy.hloubkaV', hodnota: Math.round(l.vyska / 3) });
        const st = V.stabilita(Math.max(l.patka, l.sirka) / 2, l.vyska);
        if (st.pomer < 0.45) hl('varovani', `Úzká patka: převrhne se při vodorovné síle ${fmt(100 * st.pomer, 0)} % zatížení.`, 'listy.patka', { text: `patka ${fmt(Math.ceil(l.vyska))}`, pole: 'listy.patka', hodnota: Math.ceil(l.vyska) });
        if (l.delka < 10) hl('info', 'Krátká podpěra (< 10 mm) se pod lištou snadno překlopí podél.', 'listy.delka');
      } else {
        const st = V.stabilita(l.tl / 2, l.vyska);
        if (st.pomer < 0.3) hl('varovani', `Stojánek je úzký (${fmt(l.tl)} mm) vůči výšce ${fmt(l.vyska)} mm – do strany se snadno převrhne; přišroubujte ho nebo rozšiřte.`, 'listy.tl', { text: `šířka ${fmt(Math.ceil(0.6 * l.vyska))}`, pole: 'listy.tl', hodnota: Math.min(120, Math.ceil(0.6 * l.vyska)) });
        if (l.celoHrot === 'tisteny' && l.hrotS > l.tl) hl('info', 'Hrot je vyšší než tloušťka stojánku – omezen na tloušťku.', 'listy.hrotS');
        if (l.celoHrot === 'vrut' && p.diry === 'kruh') hl('info', 'Vodorovná díra pro vrut jako kruh převisá stropem – zapněte 💧 Díry jako kapka.', null);
      }
    }
    if (p.druh === 'oboustranne') {
      const b = p.oboustranne;
      if (b.D < b.sirka) hl('info', 'Kužel hrotu je užší než rameno.', 'oboustranne.D');
      if (b.vyska < b.tl + 3 * b.spicka + 2) hl('chyba', 'Hroty jsou nižší než ramena.', 'oboustranne.vyska', { text: `výška ${fmt(b.tl + 10)}`, pole: 'oboustranne.vyska', hodnota: b.tl + 10 });
      if (2 * b.rozpeti + b.D > p.tisk.podlozka) hl('varovani', `Trojnožka ${fmt(2 * b.rozpeti + b.D, 0)} mm se na podložku nevejde.`, 'oboustranne.rozpeti');
      const D = o.deska, rMin = Math.min(D.L, D.B) / 2;
      if (b.rozpeti > rMin - 5) hl('varovani', `Rozpětí ${fmt(b.rozpeti, 0)} mm je větší než polovina dílu (${fmt(rMin, 0)} mm) – hroty vyčnívají mimo díl.`, 'oboustranne.rozpeti', { text: `rozpětí ${fmt(Math.floor(0.6 * rMin), 0)}`, pole: 'oboustranne.rozpeti', hodnota: Math.max(15, Math.floor(0.6 * rMin)) });
      else if (b.rozpeti < 0.3 * rMin) hl('info', `Rozpětí je malé vůči dílu – díl se na trojnožce snadno naklopí (doporučeno ${fmt(0.5 * rMin, 0)}–${fmt(0.7 * rMin, 0)} mm).`, 'oboustranne.rozpeti');
    }
    if (p.druh === 'kalibrace') {
      const s = o.spicky;
      if (s.chyby.length) hl('varovani', `Neplatné poloměry „${s.chyby.join('“, „')}“ (0,2–1 mm) – vynechány.`, 'kalibrace.spicky');
      if (!s.seznam.length) hl('chyba', 'Zadejte aspoň jeden poloměr špičky.', 'kalibrace.spicky', { text: 'výchozí řada', pole: 'kalibrace.spicky', hodnota: VYCHOZI.kalibrace.spicky });
      if (s.navic) hl('info', `Vzorek má nejvýš 10 hrotů – ${s.navic} vynecháno.`, 'kalibrace.spicky');
      const X = s.seznam.length * (p.kalibrace.D + 4) + 4;
      if (X > p.tisk.podlozka) hl('varovani', 'Vzorek je delší než podložka.', 'kalibrace.D');
    }

    /* deska a rozmístění */
    const roz = o.roz, D = o.deska;
    if (roz) {
      if (D.E <= 0 || D.hustota <= 0 && !(p.deska.hmotnost > 0)) hl('chyba', 'Zadejte vlastní modul pružnosti a hustotu (nebo hmotnost) dílu.', ['deska.E', 'deska.hustota']);
      for (const t of roz.poznamky || []) hl('info', t, 'deska.B');
      const r = roz.rozbor, F = r.Fmax;
      if (roz.typ === 'mrizka' && p.rozmisteni.rezim === 'rucne') {
        if (r.wMax > p.rozmisteni.limit) hl('varovani', `Díl se mezi podpěrami prohne o ${fmt(r.wMax, 2)} mm (limit ${fmt(p.rozmisteni.limit, 2)}) – přidejte řadu podpěr.`, ['rozmisteni.nx', 'rozmisteni.limit'], { text: 'rozmístit automaticky', pole: 'rozmisteni.rezim', hodnota: 'auto' });
        if (F > p.rozmisteni.maxSila) hl('varovani', `Na nejzatíženější hrot připadá ${fmt(F, 1)} N (${fmt(F / V.g * 1000, 0)} g) – víc než ${fmt(p.rozmisteni.maxSila, 1)} N.`, ['rozmisteni.nx', 'rozmisteni.maxSila'], { text: 'rozmístit automaticky', pole: 'rozmisteni.rezim', hodnota: 'auto' });
      } else if (roz.typ === 'mrizka' && F > p.rozmisteni.maxSila * 1.01) hl('varovani', `Ani ${roz.body.length} podpěr nesnese díl pod limitem ${fmt(p.rozmisteni.maxSila, 1)} N na hrot (vychází ${fmt(F, 1)} N).`, 'rozmisteni.maxSila');
      if (roz.typ === 'mrizka' && p.druh !== 'kalibrace' && !p.sada.auto && p.sada.kusu < roz.body.length) hl('varovani', `Rozmístění potřebuje ${roz.body.length} podpěr, sada má ${p.sada.kusu}.`, 'sada.kusu', { text: `sada ${roz.body.length} ks`, pole: 'sada.kusu', hodnota: roz.body.length });
      const k = kontaktDilu(p, o);
      if (k && k.riziko === 'vysoke') hl('varovani', `Riziko otisku: hrot r ${fmt(k.r, 2)} pod ${fmt(F, 1)} N zanechá v povrchu „${D.nazev}“ stopu Ø ≈ ${fmt(k.stopa, 2)} mm (orientačně) – zvětšete poloměr špičky nebo počet podpěr.`, ['hrot.spicka', 'rozmisteni.maxSila']);
      if (roz.typ === 'mrizka' && roz.body.some(b => b.x < 0 || b.x > D.L || b.y < 0 || b.y > D.B)) hl('chyba', 'Některá podpěra leží mimo díl.', ['rozmisteni.ax', 'rozmisteni.ay']);
    }
    if (p.deska.hmotnost > 0 && roz) {
      const odch = D.mVypoctena > 0 ? p.deska.hmotnost / D.mVypoctena : 1;
      if (odch > 3 || odch < 0.3) hl('info', `Zadaná hmotnost ${fmt(p.deska.hmotnost, 2)} kg se liší od hmotnosti podle rozměrů (${fmt(D.mVypoctena, 2)} kg) – zkontrolujte rozměry.`, 'deska.hmotnost');
    }
    // velikost dílů vůči podložce (orientačně před stavbou)
    const ob = obrysy(p, o);
    for (const x of ob) if (Math.min(x.sx, x.sy) > p.tisk.podlozka + 0.01) hl('varovani', `${x.nazev} (${fmt(x.sx, 0)} × ${fmt(x.sy, 0)} mm) se na podložku ${fmt(p.tisk.podlozka, 0)} mm nevejde.`, 'tisk.podlozka');
    if (MATERIALY[p.tisk.material] && p.druh === 'talir' && mat.nazev === 'PLA') hl('info', 'PLA měkne nad ~55 °C – talíř nenechávejte v sušárně ani na slunci za sklem.', 'tisk.material');
    return H;
  }
  /** Únosnost háčku (kg): oblouk jako zakřivený prut, u háčku do otvoru i kolík v ohybu (síla uprostřed). */
  function unosnostHacku(p, o) {
    const k = p.hacek, g = (o || odvozene(p)).hacek, mat = MATERIALY[p.tisk.material];
    const ob = V.unosnostHacku(g.r1, k.sirka, k.tl, mat.sigma);
    let r = { kg: ob.kg, F: ob.F, cast: 'oblouk', oblouk: ob.kg };
    if (k.tvar === 'otvor') {
      const d = 2 * g.ap, W = Math.PI * d ** 3 / 32, F = mat.sigma * W / Math.max(1, g.hloubka / 2);
      r.kolik = F / V.g;
      if (r.kolik < r.kg) r = Object.assign(r, { kg: r.kolik, F, cast: 'kolík' });
    }
    return r;
  }
  /** Přibližné půdorysné rozměry hlavních dílů (bez manifoldu). */
  function obrysy(p, o) {
    const out = [];
    switch (p.druh) {
      case 'hreben': out.push({ nazev: 'Hřebenová lišta', sx: o.hreben.delka, sy: p.hreben.sirka }); break;
      case 'talir': out.push({ nazev: 'Talíř', sx: p.talir.D, sy: p.talir.D }, { nazev: 'Podstava', sx: p.talir.podstavaD, sy: p.talir.podstavaD }); break;
      case 'oboustranne': out.push({ nazev: 'Trojnožka', sx: 2 * p.oboustranne.rozpeti + p.oboustranne.D, sy: 2 * p.oboustranne.rozpeti + p.oboustranne.D }); break;
      default: break;
    }
    return out;
  }
  /** Kontakt nejzatíženějšího hrotu s dílem (null u druhů bez hrotu). */
  function kontaktDilu(p, o) {
    o = o || odvozene(p);
    const roz = o.roz;
    if (!roz || !['hrot', 'stoh', 'oboustranne', 'kalibrace'].includes(p.druh)) return null;
    const r = p.druh === 'stoh' ? p.stoh.spicka : p.druh === 'oboustranne' ? p.oboustranne.spicka : p.druh === 'kalibrace' ? Math.min(...(o.spicky.seznam.length ? o.spicky.seznam : [0.4])) : (p.hrot.tvar === 'hrebik' || p.hrot.tvar === 'vrut' ? 0.3 : p.hrot.spicka);
    const mat = MATERIALY[p.tisk.material], D = o.deska, kovovy = p.druh === 'hrot' && (p.hrot.tvar === 'hrebik' || p.hrot.tvar === 'vrut');
    const k = V.kontakt(roz.rozbor.Fmax, r, kovovy ? 200000 : mat.E, D.Ep, kovovy ? 2000 : mat.tvrdost, D.tvrdost);
    return Object.assign(k, { r, F: roz.rozbor.Fmax, kovovy });
  }

  /** Rozbor převisů každého dílu v tiskové poloze. */
  function rozborDilu(p, model) {
    return model.dily.map(d => Object.assign({ d }, G.rozborTisku(tiskovaPoloha(d), p.tisk.uhel)));
  }
  function kontrolyModelu(p, model) {
    const H = [];
    for (const { d, previs, most } of rozborDilu(p, model)) {
      if (previs > 3) H.push({ uroven: 'varovani', pole: [], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(previs, 0)} mm² – potřebuje podpory.` });
      if (most > 0.5) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy ${fmt(most, 0)} mm² – tiskárna je přemostí.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa.` });
      const b = G.obal(tiskovaPoloha(d).poz);
      if (Math.min(b[3] - b[0], b[4] - b[1]) > p.tisk.podlozka + 0.01) H.push({ uroven: 'varovani', pole: ['tisk.podlozka'], text: `${d.nazev} (${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} mm) se na podložku nevejde.` });
    }
    return H;
  }

  /* ---------------- kusovník ---------------- */
  function kusovnik(p, model) {
    const r = [], mat = MATERIALY[p.tisk.material];
    for (const d of model.dily) {
      const b = G.obal(d.poz);
      r.push({ druh: 'tisk', nazev: d.nazev, ks: d.ks, g: d.objem * mat.hustota / 1000, rozmer: `${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} × ${fmt(b[5] - b[2], 1)}`, pozn: d.otocit ? 'tiskne se horní plochou dolů' : '' });
    }
    const ks = pocetKusu(p), o = model.o;
    if (p.druh === 'hrot' && (p.hrot.tvar === 'hrebik' || p.hrot.tvar === 'vrut')) {
      const K = p.kolik, vrut = p.hrot.tvar === 'vrut', d = vrut ? K.vrutD : K.prumer;
      const L = p.hrot.vyska - (vrut ? 0 : K.hlavaH);
      const nab = [16, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 100].find(x => x >= L - 0.5) || Math.ceil(L);
      r.push({ druh: 'nakup', nazev: vrut ? `Vrut Ø ${fmt(d, 1)} se zápustnou hlavou Ø ${fmt(K.vrutHlava, 1)}` : `Hřebík Ø ${fmt(d, 1)} s hlavou Ø ${fmt(K.hlava, 1)}`, ks,
        pozn: `délka ${nab} mm (špička vyčnívá ${fmt(p.hrot.presah + nab - L, 1)} mm)` });
    }
    if (p.druh === 'hrot' && p.podstava.protiskluz === 'kapsa') r.push({ druh: 'nakup', nazev: `Pryžová samolepicí podložka Ø ${fmt(p.podstava.podlozka, 0)}`, ks, pozn: `silnější než ${fmt(p.podstava.hloubka, 1)} mm` });
    if (p.druh === 'hrot' && p.podstava.protiskluz === 'drazka') { const rr = p.podstava.D / 2 - 2 - p.podstava.podlozka / 4; r.push({ druh: 'nakup', nazev: `O-kroužek Ø ${fmt(2 * rr, 0)} × ${fmt(Math.min(1.8, p.podstava.podlozka / 4) + 0.2, 1)}`, ks, pozn: 'pryž (NBR)' }); }
    if (p.druh === 'talir' && p.talir.typ === 'lozisko') { const L = o.talir.lozisko; r.push({ druh: 'nakup', nazev: `Kuličkové ložisko ${p.talir.lozisko}`, ks, pozn: `${L.d} × ${L.D} × ${L.B} mm (ISO 15)` }); }
    if (p.druh === 'figurka') {
      const f = p.figurka;
      if (f.horni === 'magnet') r.push({ druh: 'nakup', nazev: `Neodymový magnet Ø ${fmt(f.magnetD)} × ${fmt(f.magnetH)}`, ks, pozn: 'vlepit vteřinovým lepidlem; do figurky podložka z plechu / druhý magnet' });
      if (f.horni === 'matice') r.push({ druh: 'nakup', nazev: `Matice ${f.matice} (ISO 4032) + šroub ${f.matice}`, ks, pozn: 'šroub skrz podstavec figurky' });
      if (f.horni === 'plocha') r.push({ druh: 'nakup', nazev: 'Lepicí guma (modelářská)', ks: 1, pozn: 'figurka se přilepí na plochu' });
    }
    if (p.druh === 'listy' && p.listy.typ === 'celo' && p.listy.celoHrot === 'vrut') r.push({ druh: 'nakup', nazev: `Vrut Ø ${fmt(p.listy.vrutD, 1)} × ${Math.ceil((12 + p.listy.hrotL) / 5) * 5} mm`, ks, pozn: 'zašroubovat zezadu, špička vyčnívá' });
    return r;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const n = NAZVY, o = odvozene(p), ks = pocetKusu(p, o.roz);
    let t = n.druh[p.druh];
    if (p.druh === 'hrot') t += ` · ${n.tvarHrotu[p.hrot.tvar]} ${fmt(p.hrot.vyska)} mm · r ${fmt(p.hrot.spicka, 2)}`;
    if (p.druh === 'stoh') t += ` · ${n.tvarStohu[p.stoh.tvar]} ${fmt(p.stoh.vyska)} mm`;
    if (['hrot', 'stoh', 'oboustranne', 'listy', 'hreben'].includes(p.druh)) t += ` · díl ${fmt(p.deska.L, 0)} × ${fmt(p.deska.B, 0)} × ${fmt(p.deska.t, 1)}`;
    return `${t} · ${ks} ks`;
  }
  const TYP = 'lakovaci_podpery';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Lakovací podpěry');

  const API = {
    AKTUALIZACE, MATERIALY, LOZISKA, MATICE, OTVORY, NAZVY, BARVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, V,
    normalizuj, predvolba, ctiSpicky, kuzelSpicky, profilSpicky, geometrieStohu, geometrieHrebene, geometrieTaliru, geometrieHacku,
    deska, rozmisteni, pocetKusu, seznamDilu, odvozene, postav, sit, kusy, tiskovaPoloha, transformuj, sestava,
    kontroly, kontrolyModelu, rozborDilu, kontaktDilu, unosnostHacku, kusovnik, popis, ulozProjekt, nactiProjekt, segmenty,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal,
  };
  if (uzel) module.exports = API; else window.LAKP = API;
})();
