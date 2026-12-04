/* Harmonograf a elipsograf – jádro generátoru (bez DOM a bez three.js, spustitelné v node).

   Druhy (dlaždice):
   ▸ elipsograf (Archimédova trammel): kulatá deska se dvěma kolmými rybinovými drážkami, dva kluzáky, rameno s perem.
     Pero P, kluzák X (drážka v ose x) ve vzdálenosti b od pera, kluzák Y (drážka v ose y) ve vzdálenosti a od pera:
       P = (a·cos θ, b·sin θ),  X = ((a − b)·cos θ, 0),  Y = (0, (b − a)·sin θ)  →  x²/a² + y²/b² = 1.
     Kluzáky jsou od sebe a − b; oba projíždějí středem kříže, nesmí se v něm potkat: a − b ≥ √2 · (délka/2 + šířka drážky/2).
   ▸ harmonograf (stolní, 2 nebo 3 kyvadla): kyvadlová tyč (dřevěná kulatina) zavěšená v kardanu (2 osy, 4 ložiska 608)
     nebo na ose (1 osa, 2 ložiska 608), nahoře stolek s papírem nebo kloub ramene s perem, dole miska se závažím.
     Fyzické kyvadlo: T = 2π √(I / (m·g·d)), I = Σ m·z² (+ vlastní momenty tyče a závaží), m·d = −Σ m·z (z nahoru od osy).
     Matematické kyvadlo: T = 2π √(s / g). Obrazec x(t) = Σ Aᵢ sin(ωᵢ t + φᵢ) e^(−dᵢ t), y(t) obdobně, d = ln 2 / poločas.
   ▸ kalibrace: vzorek vůle kluzáku v drážce, čepu v otvoru a uložení ložiska 608.

   Souřadnice: mm, kg, s; g = 9810 mm/s². Rozměry ložisek, šroubů a hustoty dřeva jsou typické – ověřit měřením (12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt, kopie = G.kopie;
  const RAD = Math.PI / 180, GRAV = 9810;

  /* ---------------- tabulky (typické – ověřit měřením, 12/2026) ---------------- */
  /** Hustota (g/cm³) tištěných dílů. */
  const MATERIALY = {
    PETG: { nazev: 'PETG', hustota: 1.27 },
    PLA: { nazev: 'PLA', hustota: 1.24 },
    ABS: { nazev: 'ABS', hustota: 1.04 },
    ASA: { nazev: 'ASA', hustota: 1.07 },
    PA: { nazev: 'PA (nylon)', hustota: 1.14 },
  };
  /** Šrouby: d, průchozí otvor (ISO 273 střední), předvrt do plastu (samořezný / závit), matice ISO 4032 (klíč s, výška m), podložka DIN 125 (Ø, tl.). */
  const SROUBY = {
    M3: { d: 3, otvor: 3.4, predvrt: 2.6, s: 5.5, m: 2.4, podlozkaD: 7, podlozka: 0.5 },
    M4: { d: 4, otvor: 4.5, predvrt: 3.4, s: 7, m: 3.2, podlozkaD: 9, podlozka: 0.8 },
    M5: { d: 5, otvor: 5.5, predvrt: 4.2, s: 8, m: 4.7, podlozkaD: 10, podlozka: 1.0 },
    M6: { d: 6, otvor: 6.6, predvrt: 5.0, s: 10, m: 5.2, podlozkaD: 12, podlozka: 1.6 },
    M8: { d: 8, otvor: 8.4, predvrt: 6.8, s: 13, m: 6.8, podlozkaD: 16, podlozka: 1.6 },
  };
  const DELKY_SROUBU = [6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80];
  const delkaSroubu = L => DELKY_SROUBU.find(x => x >= L - 0.3) || Math.ceil(L / 10) * 10;
  /** Kuličkové ložisko 608-2RS (skateboardové): vnitřní Ø 8, vnější Ø 22, šířka 7 – typické, ověřit. */
  const LOZISKO = { oznaceni: '608-2RS', d: 8, D: 22, B: 7, hmotnost: 0.012 };
  /** Dřevo kyvadlových tyčí, stolku a rámu – hustoty typické (g/cm³), ověřit vážením. */
  const DREVA = {
    buk: { nazev: 'buk', hustota: 0.72 },
    dub: { nazev: 'dub', hustota: 0.70 },
    borovice: { nazev: 'borovice', hustota: 0.52 },
    smrk: { nazev: 'smrk', hustota: 0.45 },
  };
  const HUSTOTA_PREKLIZKY = 0.68;
  /** Náplň misky závaží (sypná hustota g/cm³, typické – ověřit vážením). */
  const NAPLNE = {
    pisek: { nazev: 'suchý písek', hustota: 1.6 },
    sterk: { nazev: 'drobný štěrk', hustota: 1.5 },
    broky: { nazev: 'ocelové broky', hustota: 4.6 },
    matice: { nazev: 'matice / podložky', hustota: 3.0 },
  };
  /** Formáty papíru (delší × kratší strana, mm). */
  const FORMATY = { A5: [210, 148], A4: [297, 210], A3: [420, 297] };
  const NAZVY = {
    druh: { harmonograf: 'harmonograf', elipsograf: 'elipsograf', kalibrace: 'kalibrační vzorek' },
    nastaveni: { otvory: 'řada otvorů', stupnice: 'drážka se stupnicí' },
    sestava: { dve: '2 kyvadla (stolek + pero)', tri: '3 kyvadla (rotační stolek + 2 laterální)' },
    zaves: { kardan: 'kardan – 2 osy, 4 ložiska', osa: 'osa – 1 osa, 2 ložiska' },
    role: { 1: 'stolek s papírem', 2: 'rameno s perem', 3: 'druhé rameno (osa y)' },
    laser: { rez: 'otvory vyříznout', vrtani: 'otvory jen označit a vrtat' },
  };
  /** Barvy vrstev obrazce. */
  const BARVY = ['#1f5fbf', '#c2185b', '#2e7d32', '#6a1b9a', '#00838f', '#ad1457', '#37474f', '#4e342e'];

  const vrstvaH = (barva, k1, k2, k3) => ({ barva, skryta: false, k1, k2, k3 });
  const komp = (ax, ay, px, py, roz) => ({ ax, ay, px, py, roz });
  const VYCHOZI = {
    verze: 1, nazev: 'Harmonograf 3 : 2', druh: 'harmonograf', diry: 'kapka',
    el: {
      a: 130, b: 90, nastaveni: 'otvory', krok: 5, aMax: 145,
      deska: 150, tloustka: 12, krk: 10, lem: 2, hloubka: 8, kluzak: 30, vule: 0.4,
      cep: 6, vuleCepu: 0.3, sroub: 'M3', sirka: 18, tl: 6, pero: 10, stena: 3, pripinacky: true,
      uhel: 40,
    },
    hg: {
      sestava: 'dve', tyc: 25, drevo: 'buk', roztec: 420, uhel: 15,
      stolek: 300, stolekTl: 9, listaS: 20, listaV: 10, pero: 10, noha: 40, deska: 18,
      miskaD: 160, miskaH: 90, napln: 'pisek',
      pomer: '3:2', pomer3: '1:1', ladit: true,
      k1: { zaves: 'kardan', nad: 150, pod: 650, m: 2.0, s: 600, utlum: 150 },
      k2: { zaves: 'kardan', nad: 200, pod: 500, m: 1.5, s: 300, utlum: 120 },
      k3: { zaves: 'osa', nad: 230, pod: 650, m: 1.5, s: 560, utlum: 120 },
    },
    sim: {
      tloustka: 0.4, papir: 'A4', cas: 0, aktH: 0, aktE: 0,
      harm: [vrstvaH(BARVY[0], komp(35, 35, 0, 90, 0), komp(40, 30, 40, 0, 0.4), komp(30, 30, 90, 0, 0.3))],
      elips: [{ barva: BARVY[0], skryta: false, a: 130, b: 90, uhel: 0 }],
    },
    tisk: { material: 'PETG', vrstva: 0.2, uhel: 45, podlozkaX: 220, podlozkaY: 220, krok: 0.1, uloz608: 0.1, kalibrace: false, popisky: true, hloubka: 0.6 },
    vyroba: { format: 'A4', laser: 'rez', preklizka: 6 },
  };
  const MEZE = {
    'el.a': [20, 400], 'el.b': [15, 400], 'el.krok': [2, 20], 'el.aMax': [40, 450],
    'el.deska': [50, 220], 'el.tloustka': [5, 30], 'el.krk': [4, 20], 'el.lem': [0, 5], 'el.hloubka': [3, 20], 'el.kluzak': [10, 80], 'el.vule': [0, 1.5],
    'el.cep': [3, 12], 'el.vuleCepu': [0, 1], 'el.sirka': [10, 40], 'el.tl': [3, 12], 'el.pero': [3, 20], 'el.stena': [1.6, 6], 'el.uhel': [0, 360],
    'hg.tyc': [12, 40], 'hg.roztec': [200, 900], 'hg.uhel': [3, 30], 'hg.stolek': [150, 500], 'hg.stolekTl': [4, 20],
    'hg.listaS': [10, 40], 'hg.listaV': [5, 25], 'hg.pero': [5, 20], 'hg.noha': [25, 80], 'hg.deska': [10, 40], 'hg.miskaD': [60, 200], 'hg.miskaH': [30, 150],
    'sim.tloustka': [0.05, 3], 'sim.cas': [0, 3600], 'sim.aktH': [0, 7, 1], 'sim.aktE': [0, 7, 1],
    'tisk.vrstva': [0.05, 0.5], 'tisk.uhel': [20, 75], 'tisk.podlozkaX': [80, 1000], 'tisk.podlozkaY': [80, 1000], 'tisk.krok': [0.02, 0.3],
    'tisk.uloz608': [-0.3, 0.5], 'tisk.hloubka': [0.2, 2], 'vyroba.preklizka': [3, 18],
  };
  for (const j of [1, 2, 3]) Object.assign(MEZE, { [`hg.k${j}.nad`]: [30, 600], [`hg.k${j}.pod`]: [150, 1500], [`hg.k${j}.m`]: [0.2, 20], [`hg.k${j}.s`]: [20, 1500], [`hg.k${j}.utlum`]: [5, 3000] });
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), diry: ['kapka', 'kruh'], 'el.nastaveni': Object.keys(NAZVY.nastaveni), 'el.sroub': ['M3', 'M4'],
    'hg.sestava': Object.keys(NAZVY.sestava), 'hg.drevo': Object.keys(DREVA), 'hg.napln': Object.keys(NAPLNE),
    'hg.k1.zaves': ['kardan', 'osa'], 'hg.k2.zaves': ['kardan', 'osa'], 'hg.k3.zaves': ['kardan', 'osa'],
    'sim.papir': Object.keys(FORMATY), 'tisk.material': Object.keys(MATERIALY), 'vyroba.format': ['A4', 'A3'], 'vyroba.laser': Object.keys(NAZVY.laser),
  };

  /** Předvolby: druhy (dlaždice, první skupina), pak typické použití – jen odchylky od výchozího projektu. */
  const PREDVOLBY = [
    { id: 'harmonograf', skupina: 'druh', nazev: 'Harmonograf', popis: '2 kyvadla na kardanu, poměr 3 : 2, stolek a rameno s perem', p: {} },
    { id: 'elipsograf', skupina: 'druh', nazev: 'Elipsograf', popis: 'křížová deska s rybinovými drážkami, rameno s řadou otvorů', p: { nazev: 'Elipsograf A4', druh: 'elipsograf' } },
    { id: 'kalibrace', skupina: 'druh', nazev: 'Kalibrace', popis: 'vůle kluzáku v drážce, čepu v otvoru a uložení ložiska 608', p: { nazev: 'Kalibrace vůlí', druh: 'kalibrace' } },
    { id: 'elA4', nazev: 'Elipsograf A4', popis: 'elipsa až 290 × 200 mm, deska Ø 150, otvory po 5 mm', p: { nazev: 'Elipsograf A4', druh: 'elipsograf' } },
    { id: 'elMaly', nazev: 'Elipsograf malý se stupnicí', popis: 'deska Ø 80, drážka v rameni se stupnicí a aretačním šroubem',
      p: { nazev: 'Elipsograf malý', druh: 'elipsograf', el: { a: 75, b: 50, nastaveni: 'stupnice', aMax: 100, deska: 80, tloustka: 9, krk: 8.5, lem: 1.5, hloubka: 6, kluzak: 20, cep: 5, sirka: 16, tl: 5, pero: 8, stena: 2.6 } } },
    { id: 'hg2', nazev: 'Harmonograf 2 kyvadla 3 : 2', popis: 'stolek a pero na kardanu, ladění závaží na poměr 3 : 2', p: {} },
    { id: 'hg2oktava', nazev: 'Harmonograf 2 kyvadla 2 : 1', popis: 'oktáva – listy a srdíčka', p: { nazev: 'Harmonograf 2 : 1', hg: { pomer: '2:1', k1: { pod: 1100, s: 1040 }, k2: { pod: 400 } },
      sim: { harm: [vrstvaH(BARVY[1], komp(35, 35, 0, 90, 0), komp(40, 35, 30, 0, 0.3), komp(20, 20, 90, 0, 0.3))] } } },
    { id: 'hg3', nazev: 'Harmonograf 3 kyvadla (rotační stolek)', popis: 'stolek na kardanu + dvě laterální kyvadla s rameny k peru',
      p: { nazev: 'Harmonograf 3 kyvadla', hg: { sestava: 'tri', pomer: '1:1', pomer3: '1:1', roztec: 400, k1: { s: 480 }, k2: { zaves: 'osa', nad: 230, pod: 650 }, k3: { zaves: 'osa', nad: 260, pod: 650 } },
        sim: { harm: [vrstvaH(BARVY[0], komp(35, 35, 0, 90, 0.6), komp(45, 0, 30, 0, -0.4), komp(0, 45, 0, 60, 0.9))] } } },
    { id: 'kalibrace2', nazev: 'Kalibrační vzorek', popis: 'tiskne se zvlášť – drážky, otvory a uložení ložiska', akce: 'kalibrace', p: { nazev: 'Kalibrace vůlí', druh: 'kalibrace' } },
  ];

  /* ---------------- pomocné ---------------- */
  /** „3:2“, „3/2“, „1,5“ → [p, q] (f₂ : f₁). */
  function ctiPomer(t) {
    const s = String(t || '').trim().replace(',', '.');
    let m = s.match(/^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/);
    if (m) { const a = Number(m[1]), b = Number(m[2]); if (a > 0 && b > 0) return [a, b]; }
    m = s.match(/^\d+(?:\.\d+)?$/);
    if (m && Number(s) > 0) return [Number(s), 1];
    return null;
  }
  const textPomeru = pq => `${fmt(pq[0], 3)}:${fmt(pq[1], 3)}`.replace(/,/g, '.');
  const sroub = id => SROUBY[id] || SROUBY.M3;

  /* ---------------- elipsograf ---------------- */
  /** Odvozené rozměry elipsografu. */
  function rozmeryEl(p) {
    const e = p.el, o = { e };
    o.R = e.deska / 2; o.T = e.tloustka;
    o.w1 = e.krk; o.lem = e.lem; o.w2 = e.krk + 2 * e.lem; o.H = e.hloubka;
    o.h1 = Math.min(3, Math.max(1.2, e.hloubka / 3));            // hrdlo drážky (svisle pod horní plochou)
    o.h2 = o.H - o.h1 - o.lem;                                    // spodní kanál (plná šířka)
    o.hp = 1;                                                      // kluzák přečnívá nad desku
    o.Hs = o.H + o.hp;                                             // výška kluzáku
    o.Ls = e.kluzak; o.v = e.vule;
    o.ws1 = o.w1 - e.vule; o.ws2 = o.w2 - e.vule;                 // šířky kluzáku (vůle celkem na šířku)
    o.S = sroub(e.sroub);
    o.dc = e.cep; o.dcO = e.cep + e.vuleCepu;                      // čep a otvor v kluzáku
    o.Dk = e.cep + 6; o.hk = 3;                                    // límec čepu (mezi kluzákem a ramenem)
    o.Lcep = o.Hs - 0.6;                                           // dřík čepu v kluzáku
    o.zR = o.T + o.hp + o.hk;                                      // spodek ramene nad papírem
    o.dP = e.pero + 0.4; o.Rr = o.dP / 2 + e.stena;                // držák pera (kroužek)
    o.Hr = Math.max(e.tl, 14);                                     // výška kroužku pera
    o.wA = e.sirka; o.tA = e.tl;
    o.dOtvor = o.S.otvor;                                          // otvory / drážka ramene pro šroub
    // první poloha na rameni: pero musí obejít desku (R + kroužek + 2 mm)
    o.bStart = Math.ceil((o.R + o.Rr + 2) / e.krok - 1e-9) * e.krok;
    if (e.nastaveni === 'stupnice') o.bStart = Math.ceil(o.R + o.Rr + 2);
    o.aMax = e.aMax;
    o.poz = [];                                                    // polohy otvorů (od středu pera)
    if (e.nastaveni === 'otvory') for (let x = o.bStart; x <= o.aMax + 1e-9; x += e.krok) o.poz.push(Math.round(x * 1000) / 1000);
    o.konec = o.aMax + o.wA / 2 + (e.nastaveni === 'stupnice' ? o.dOtvor / 2 + 2 : 0);   // konec ramene
    o.delkaRamene = o.konec + o.Rr;
    o.rozdilMin = Math.SQRT2 * (o.Ls / 2 + o.w2 / 2) + 1;          // nejmenší a − b (kluzáky se nesrazí v kříži)
    o.rozdilMax = o.R - o.Ls / 2 - 3;                             // největší a − b (kluzák zůstane v desce)
    return o;
  }
  /** Poloha elipsografu pro úhel θ (rad): pero P, kluzák X (osa x), kluzák Y (osa y), směr ramene u (od pera ke kluzákům). */
  function polohaEl(a, b, th) {
    const c = Math.cos(th), s = Math.sin(th);
    return { P: [a * c, b * s], X: [(a - b) * c, 0], Y: [0, (b - a) * s], u: [-c, -s], th };
  }
  /** Nejmenší vzdálenost elipsy od středu desky (pro kontrolu pera) = b (a ≥ b). */
  const nejblizeEl = (a, b) => Math.min(a, b);

  /* ---------------- harmonograf – kyvadla ---------------- */
  /** Rozměry tištěných dílů harmonografu (sdílí jádro, geometrie i výroba). */
  function rozmeryHg(p) {
    const h = p.hg, L = LOZISKO, o = {};
    o.D = h.tyc; o.dT = h.tyc + 0.4;                                // otvor pro kulatinu
    o.M8 = SROUBY.M8; o.M5 = SROUBY.M5; o.M4 = SROUBY.M4; o.M6 = SROUBY.M6; o.M3 = SROUBY.M3;
    // ložiskový domek: profil v rovině kolmé na osu (x vodorovně, y nahoru), tloušťka Bz podél osy
    o.Dl = L.D + p.tisk.uloz608;                                   // sedlo ložiska
    o.Ru = L.D / 2 + 4;                                            // poloměr hlavy domku
    o.Bz = 12; o.tf = 6; o.Lf = 2 * o.Ru + 24;                     // tloušťka, patka
    // náboj: kvádr kolem kulatiny, dvě boční osy M8 (čepy) s maticí v kapse, svěrka M5
    o.Lh = o.dT + 2 * 18; o.Wh = o.dT + 2 * 8; o.Hh = Math.max(32, o.D + 8);
    // výška osy domku nad patkou: náboj se při výkyvu nesmí dotknout podkladu
    const tg = Math.tan(h.uhel * RAD);
    o.Hd = Math.max(o.Ru + o.tf + 1, o.Hh / 2 + o.Wh / 2 * Math.sin(h.uhel * RAD) + 3);
    // kardanový rámeček (naplocho): domky osy X nahoře na bočnicích, osa Y = šrouby M8 v bočnicích
    o.Tf = 18; o.ws = 14;
    o.LiX = o.Lh + 4;                                              // otvor rámečku podél osy X
    o.LiY = Math.max(o.Wh + 2 * (o.Hd + o.Hh / 2) * tg + 6, o.Lf - 2 * 10);
    o.LoX = o.LiX + 2 * o.Bz; o.LoY = Math.max(o.LiY + 2 * o.ws, o.Lf);
    o.LiY = o.LoY - 2 * o.ws;
    o.xDomX = o.LiX / 2 + o.Bz / 2;                                 // střed domku na bočnici
    // výška rámu nad deskou: spodek rámečku musí při výkyvu kolem osy Y projít nad deskou
    o.HdB = Math.max(o.LoX / 2 * Math.sin(h.uhel * RAD) + 3, 3) + o.Tf / 2;   // osa rámečku: spodek rámečku při výkyvu nad deskou
    o.HdD = Math.max(o.Hd, o.HdB);                                  // jeden domek pro všechny osy
    o.zRamB = o.HdD - o.Tf / 2;                                     // spodek rámečku nad deskou
    o.Delta = o.Tf / 2 + o.HdD;                                     // osa X (náboj) nad osou Y (rámeček)
    // výška osy kyvadla nad deskou rámu
    o.osaKardan = o.HdD + o.Delta;                                  // náboj nad deskou
    o.osaOsa = o.HdD;
    // příruba stolku, hlava ramene, miska, svěrky
    o.Rtr = o.dT / 2 + 4;                                           // trubka svěrky
    o.hTr = 36;                                                     // výška trubky svěrky
    o.Df = 90; o.tFl = 6;                                           // příruba stolku
    o.Dhl = 64; o.tHl = 10;                                         // deska hlavy ramene
    o.zKloub = 22; o.xKloub = 17;                                   // kloub vidlice nad hlavou a před osou kyvadla
    o.Rm = h.miskaD / 2; o.Hm = h.miskaH; o.sm = 2.4; o.dnoM = 3;  // miska
    o.trM = o.dT / 2 + 3;                                           // trubka misky
    o.objemMisky = Math.PI * ((o.Rm - o.sm) ** 2 - o.trM ** 2) * (o.Hm - o.dnoM);   // mm³
    // rameno pera (dřevěná lišta) a objímky
    o.ls = h.listaS; o.lv = h.listaV; o.so = 3;                    // lišta, stěna objímky
    o.dPero = h.pero + 0.4; o.Rpero = o.dPero / 2 + 3; o.Hpero = 2 * (o.lv + 2 * o.so) + 2;
    o.tab = 8;                                                      // šířka ucha objímky (kloub ve vidlici)
    o.Lobj = 32;                                                    // délka objímky
    o.zKanal = o.so + 0.2 + o.lv / 2;                               // osa lišty v držáku pera nad jeho spodkem
    o.hRukav = o.so + o.lv + 0.4 + (p.diry === 'kruh' ? 0 : o.ls / 2 + 0.2) + o.so;   // výška rukávu držáku (stříška kanálu)
    o.Hpero = Math.max(o.Hpero, o.hRukav + (p.hg.sestava === 'tri' ? 14 : 8));
    o.noha = h.noha;
    return o;
  }
  /** Hmotnost a poloha prvků kyvadla j (kg, mm od osy, z nahoru). posun = osa níž o posun (kardan – osa Y). */
  function prvkyKyvadla(p, j, s) {
    const h = p.hg, k = h['k' + j], o = rozmeryHg(p), rho = DREVA[h.drevo].hustota * 1e-6;
    s = s === undefined ? k.s : s;
    const A = Math.PI * h.tyc * h.tyc / 4;
    const tyc = { m: rho * A * (k.nad + k.pod), z0: -k.pod, z1: k.nad };
    const body = [];
    // horní díl: stolek s přírubou (k1), nebo kloub ramene + polovina ramene (k2, k3)
    if (j === 1) {
      const ms = HUSTOTA_PREKLIZKY * 1e-6 * h.stolek * h.stolek * h.stolekTl + 0.09;
      body.push({ jmeno: 'stolek', m: ms, z: k.nad + o.tFl + h.stolekTl / 2 });
    } else {
      const mr = 0.6e-6 * h.listaS * h.listaV * h.roztec / 2 + 0.12;
      body.push({ jmeno: 'rameno', m: mr, z: k.nad + 20 });
    }
    body.push({ jmeno: 'náboj', m: 0.07 + 2 * LOZISKO.hmotnost, z: 0 });
    const Rm = h.miskaD / 2, Hm = h.miskaH;
    const zav = { jmeno: 'závaží', m: k.m, z: -s, Icm: k.m * (3 * Rm * Rm + Hm * Hm) / 12 };
    return { tyc, body, zav };
  }
  /** Fyzické kyvadlo j: perioda kolem osy (posun = osa o tolik níž – druhá osa kardanu). */
  function kyvadlo(p, j, s, posun = 0) {
    const k = p.hg['k' + j], P = prvkyKyvadla(p, j, s);
    const { tyc, body, zav } = P;
    const a = tyc.z0 + posun, b = tyc.z1 + posun;
    let I = tyc.m * (b ** 3 - a ** 3) / (3 * (b - a)), S = tyc.m * (a + b) / 2, m = tyc.m;
    for (const x of body) { const z = x.z + posun; I += x.m * z * z; S += x.m * z; m += x.m; }
    { const z = zav.z + posun; I += zav.m * z * z + zav.Icm; S += zav.m * z; m += zav.m; }
    const md = -S;                                                  // m·d (kg·mm), kladné = těžiště pod osou
    const sz = s === undefined ? k.s : s;
    const Tmat = 2 * Math.PI * Math.sqrt(Math.max(sz + posun, 1e-6) / GRAV);
    if (md <= 1e-9) return { ok: false, I, md, m, d: md / m, T: Infinity, Tmat, Leff: Infinity, f: 0, s: sz };
    const Leff = I / md, T = 2 * Math.PI * Math.sqrt(Leff / GRAV);
    return { ok: true, I, md, m, d: md / m, T, Tmat, Leff, f: 1 / T, w: 2 * Math.PI / T, s: sz };
  }
  /** Rozsah polohy závaží (mm pod osou): miska nesmí sjet z tyče, nahoře nesmí narazit do desky rámu. */
  function rozsahZavazi(p, j) {
    const k = p.hg['k' + j], o = rozmeryHg(p), osa = k.zaves === 'kardan' ? o.osaKardan : o.osaOsa;
    return [Math.ceil(osa + p.hg.deska + o.Hm / 2 + 30), Math.floor(k.pod - o.Hm / 2 - 5)];
  }
  /** Poloha závaží s, při které má kyvadlo j periodu T (nejbližší řešení k současné poloze), nebo null. */
  function naladZavazi(p, j, T, smer = 0) {
    const [s0, s1] = rozsahZavazi(p, j), k = p.hg['k' + j];
    if (!(s1 > s0)) return null;
    const pos = k.zaves === 'kardan' ? smer : 0;
    const f = s => { const r = kyvadlo(p, j, s, pos); return r.ok ? r.T - T : Infinity; };
    const res = [];
    const n = Math.max(40, Math.ceil((s1 - s0) / 2));
    let sa = s0, fa = f(sa);
    for (let i = 1; i <= n; i++) {
      const sb = s0 + (s1 - s0) * i / n, fb = f(sb);
      if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb <= 0) {
        let lo = sa, hi = sb, flo = fa;
        for (let it = 0; it < 60; it++) { const m = (lo + hi) / 2, fm = f(m); if (flo * fm <= 0) hi = m; else { lo = m; flo = fm; } }
        res.push((lo + hi) / 2);
      }
      sa = sb; fa = fb;
    }
    if (!res.length) return null;
    res.sort((x, y) => Math.abs(x - k.s) - Math.abs(y - k.s));
    return res[0];
  }
  /** Kyvadla v sestavě: role, závěs, osa výkyvu ('xy' kardan, 'x' / 'y' osa) a frekvence ve směru x a y. */
  function kyvadlaSestavy(p) {
    const h = p.hg, o = rozmeryHg(p), js = h.sestava === 'tri' ? [1, 2, 3] : [1, 2], out = [];
    for (const j of js) {
      const k = h['k' + j], kard = k.zaves === 'kardan';
      // kardan: výkyv ve směru y = otáčení kolem osy X (náboj, osa nahoře), ve směru x = kolem osy Y (rámeček, o Δ níž)
      const Ty = kyvadlo(p, j), Tx = kard ? kyvadlo(p, j, undefined, o.Delta) : Ty;
      const smer = kard ? 'xy' : (j === 3 ? 'y' : 'x');
      const amax = k.nad * Math.sin(h.uhel * RAD);
      out.push({ j, k, kard, smer, Tx, Ty, amax, role: NAZVY.role[j], znam: j === 1 ? -1 : 1 });
    }
    return out;
  }

  /* ---------------- normalizace ---------------- */
  const BARVA = /^#[0-9a-fA-F]{6}$/;
  const cislo = (x, d, a, b) => { const v = G.ctiCislo(x); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
  function normKomp(x, d) {
    x = x && typeof x === 'object' ? x : {};
    return { ax: cislo(x.ax, d.ax, 0, 300), ay: cislo(x.ay, d.ay, 0, 300), px: cislo(x.px, d.px, -720, 720), py: cislo(x.py, d.py, -720, 720), roz: cislo(x.roz, d.roz, -20, 20) };
  }
  function normVrstvaH(v, i) {
    v = v && typeof v === 'object' ? v : {};
    const d = VYCHOZI.sim.harm[0];
    return { barva: BARVA.test(v.barva) ? v.barva : BARVY[i % BARVY.length], skryta: !!v.skryta, k1: normKomp(v.k1, d.k1), k2: normKomp(v.k2, d.k2), k3: normKomp(v.k3, d.k3) };
  }
  function normVrstvaE(v, i) {
    v = v && typeof v === 'object' ? v : {};
    return { barva: BARVA.test(v.barva) ? v.barva : BARVY[i % BARVY.length], skryta: !!v.skryta, a: cislo(v.a, 120, 5, 600), b: cislo(v.b, 80, 5, 600), uhel: cislo(v.uhel, 0, -360, 360) };
  }
  function normalizuj(vstup) {
    const r = G.normalizuj(vstup, { VYCHOZI, MEZE, VYCTY });
    const p = r.p;
    // vrstvy obrazce (pole – G3D.normalizuj je jen kopíruje)
    const vh = Array.isArray(p.sim.harm) ? p.sim.harm.slice(0, 8) : [];
    p.sim.harm = vh.length ? vh.map(normVrstvaH) : kopie(VYCHOZI.sim.harm);
    const ve = Array.isArray(p.sim.elips) ? p.sim.elips.slice(0, 8) : [];
    p.sim.elips = ve.length ? ve.map(normVrstvaE) : [normVrstvaE({ a: p.el.a, b: p.el.b }, 0)];
    p.sim.aktH = Math.min(p.sim.aktH, p.sim.harm.length - 1); p.sim.aktE = Math.min(p.sim.aktE, p.sim.elips.length - 1);
    // elipsograf: a ≥ b, poloosy na řadě otvorů
    const e = p.el;
    if (e.a < e.b) { const x = e.a; e.a = e.b; e.b = x; }
    if (e.aMax < e.a) e.aMax = e.a;
    if (e.nastaveni === 'otvory') {
      const zaok = x => Math.round(x / e.krok) * e.krok;
      e.a = zaok(e.a); e.b = zaok(e.b);
      e.aMax = Math.ceil(e.aMax / e.krok - 1e-9) * e.krok;
    }
    // harmonograf: poměry, ladění závaží
    for (const c of ['pomer', 'pomer3']) {
      const pq = ctiPomer(p.hg[c]);
      if (!pq) { r.hlaseni.push(`hg.${c}: neplatný poměr „${p.hg[c]}“ → ${VYCHOZI.hg[c]}`); p.hg[c] = VYCHOZI.hg[c]; }
      else p.hg[c] = textPomeru(pq);
    }
    for (const j of [1, 2, 3]) {
      const k = p.hg['k' + j], [s0, s1] = rozsahZavazi(p, j);
      if (s1 > s0) k.s = Math.min(s1, Math.max(s0, k.s));
    }
    if (p.hg.ladit) laditPomer(p);
    return r;
  }
  /** Naladí závaží kyvadel 2 (a 3) na zvolené poměry k prvnímu (frekvence ve směru y – osa náboje). */
  function laditPomer(p) {
    const T1 = kyvadlo(p, 1);
    if (!T1.ok) return false;
    let ok = true;
    const js = p.hg.sestava === 'tri' ? [2, 3] : [2];
    for (const j of js) {
      const pq = ctiPomer(j === 2 ? p.hg.pomer : p.hg.pomer3);
      const s = naladZavazi(p, j, T1.T * pq[1] / pq[0]);
      if (s === null) { ok = false; continue; }
      p.hg['k' + j].s = Math.round(s * 10) / 10;
    }
    return ok;
  }
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    const q = G.slij(kopie(VYCHOZI), v.p);
    if (!(v.p.sim && v.p.sim.elips)) q.sim.elips = [normVrstvaE({ a: q.el.a, b: q.el.b }, 0)];
    return normalizuj(q).p;
  }

  /* ---------------- kontroly (bez sítě) ---------------- */
  const POPISKY = {
    'el.a': h => `a = ${fmt(h, 1)} mm`, 'el.b': h => `b = ${fmt(h, 1)} mm`, 'el.deska': h => `deska Ø ${fmt(h, 0)} mm`, 'el.kluzak': h => `kluzák ${fmt(h, 0)} mm`,
    'el.aMax': h => `rameno do ${fmt(h, 0)} mm`, 'el.krk': h => `drážka ${fmt(h, 1)} mm`, 'el.hloubka': h => `hloubka ${fmt(h, 1)} mm`, 'el.tloustka': h => `deska ${fmt(h, 1)} mm`,
    'el.vule': h => `vůle drážky ${fmt(h, 2)} mm`, 'el.vuleCepu': h => `vůle čepu ${fmt(h, 2)} mm`, 'el.krok': h => `rozteč ${fmt(h, 1)} mm`, 'el.sirka': h => `rameno ${fmt(h, 0)} mm`,
    'hg.ladit': () => 'ladit závaží na poměr', 'hg.uhel': h => `výkyv ${fmt(h, 0)}°`, 'tisk.uloz608': h => `uložení ${fmt(h, 2)} mm`, 'hg.miskaH': h => `miska ${fmt(h, 0)} mm`,
  };
  for (const j of [1, 2, 3]) Object.assign(POPISKY, { [`hg.k${j}.s`]: h => `závaží ${j} v ${fmt(h, 0)} mm`, [`hg.k${j}.pod`]: h => `tyč ${j} pod osou ${fmt(h, 0)} mm`, [`hg.k${j}.nad`]: h => `tyč ${j} nad osou ${fmt(h, 0)} mm` });
  const textOpravy = zmeny => Object.entries(zmeny).map(([c, h]) => (POPISKY[c] ? POPISKY[c](h) : `${c} ${h}`)).join(', ');
  const oprava = zmeny => ({ zmeny, text: textOpravy(zmeny) });
  const zaokr = (x, k = 0.5) => Math.ceil(x / k - 1e-9) * k;

  function kontrolyEl(p, H) {
    const o = rozmeryEl(p), e = p.el;
    const ch = (pole, text, opr) => H.push({ uroven: 'chyba', pole, text, oprava: opr });
    const va = (pole, text, opr) => H.push({ uroven: 'varovani', pole, text, oprava: opr });
    const inf = (pole, text) => H.push({ uroven: 'info', pole, text });
    if (o.T - o.H < 2) ch(['el.hloubka', 'el.tloustka'], `Pod drážkou zbude jen ${fmt(o.T - o.H, 1)} mm desky (potřeba 2) – deska praskne.`, oprava({ 'el.tloustka': zaokr(o.H + 2.5) }));
    if (o.h2 < 1.5) ch(['el.hloubka', 'el.lem'], `Spodní kanál drážky má jen ${fmt(o.h2, 1)} mm – zvětšete hloubku drážky.`, oprava({ 'el.hloubka': zaokr(o.h1 + o.lem + 2) }));
    if (o.ws1 - o.dcO < 2.4) ch(['el.krk', 'el.cep'], `Kluzák (krk ${fmt(o.ws1, 1)} mm) je pro čep Ø ${fmt(o.dc, 1)} úzký – stěna by měla ${fmt((o.ws1 - o.dcO) / 2, 2)} mm.`, oprava({ 'el.krk': zaokr(o.dcO + 2.4 + e.vule + 0.2) }));
    if (o.dc - o.S.predvrt < 2.4) ch(['el.cep', 'el.sroub'], `Čep Ø ${fmt(o.dc, 1)} je pro šroub ${e.sroub} (předvrt Ø ${fmt(o.S.predvrt, 1)}) tenký – stěna ${fmt((o.dc - o.S.predvrt) / 2, 2)} mm.`, oprava({ 'el.cep': zaokr(o.S.predvrt + 2.4) }));
    if (o.Ls < o.w2 + 6) ch(['el.kluzak'], `Kluzák ${fmt(o.Ls, 0)} mm je v kříži drážek krátký – propadl by se (potřeba ≥ ${fmt(o.w2 + 6, 0)} mm).`, oprava({ 'el.kluzak': Math.ceil(o.w2 + 6) }));
    if (o.lem < 0.6) va(['el.lem'], 'Drážka bez rybiny (lem < 0,6 mm) – kluzáky půjdou vytáhnout nahoru, rameno je drží jen vahou.');
    const rozdil = e.a - e.b;
    if (rozdil < o.rozdilMin) ch(['el.a', 'el.b', 'el.kluzak'], `a − b = ${fmt(rozdil, 1)} mm: kluzáky by se srazily ve středu kříže (potřeba ≥ ${fmt(o.rozdilMin, 1)} mm). Elipsograf neumí kružnici ani elipsy blízké kružnici.`,
      oprava({ 'el.a': e.nastaveni === 'otvory' ? Math.ceil((e.b + o.rozdilMin) / e.krok) * e.krok : zaokr(e.b + o.rozdilMin) }));
    if (rozdil > o.rozdilMax) ch(['el.a', 'el.b', 'el.deska'], `a − b = ${fmt(rozdil, 1)} mm: kluzák by vyjel z desky Ø ${fmt(e.deska, 0)} (nejvýš ${fmt(o.rozdilMax, 1)} mm).`, oprava({ 'el.deska': Math.min(220, Math.ceil(2 * (rozdil + o.Ls / 2 + 3))) }));
    if (e.b < o.R + o.Rr + 2 - 1e-6) ch(['el.b', 'el.deska'], `b = ${fmt(e.b, 1)} mm: držák pera (Ø ${fmt(2 * o.Rr, 1)}) by narazil do desky Ø ${fmt(e.deska, 0)} – b musí být ≥ ${fmt(o.R + o.Rr + 2, 1)} mm.`,
      oprava({ 'el.b': e.nastaveni === 'otvory' ? o.bStart : Math.ceil(o.R + o.Rr + 2) }));
    if (e.a > o.aMax + 1e-6) ch(['el.a', 'el.aMax'], `a = ${fmt(e.a, 1)} mm je za koncem řady na rameni (${fmt(o.aMax, 0)} mm).`, oprava({ 'el.aMax': e.a }));
    if (e.nastaveni === 'otvory') {
      if (e.krok < o.dOtvor + 1.2) ch(['el.krok'], `Otvory po ${fmt(e.krok, 1)} mm jsou pro šroub ${e.sroub} (Ø ${fmt(o.dOtvor, 1)}) příliš blízko – mezi nimi zbude ${fmt(e.krok - o.dOtvor, 2)} mm (potřeba 1,2).`, oprava({ 'el.krok': zaokr(o.dOtvor + 1.2) }));
      if (o.poz.length > 60) va(['el.krok'], `Na rameni je ${o.poz.length} otvorů – zvažte větší rozteč nebo drážku se stupnicí.`);
    }
    if (o.wA < Math.max(o.dOtvor + 6, o.dOtvor + 2 * 2.4)) ch(['el.sirka'], `Rameno ${fmt(o.wA, 0)} mm je pro otvory Ø ${fmt(o.dOtvor, 1)} úzké.`, oprava({ 'el.sirka': Math.ceil(o.dOtvor + 8) }));
    const L = o.delkaRamene, Pd = Math.hypot(p.tisk.podlozkaX, p.tisk.podlozkaY) - 8;
    if (L > Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY) - 4 && L > Pd) ch(['el.aMax', 'tisk.podlozkaX'], `Rameno (${fmt(L, 0)} mm) se nevejde na podložku ani úhlopříčně – zkraťte rozsah, nebo ho vyrobte z dřevěné lišty (🛠 Výroba).`);
    else if (L > Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY) - 4) inf(['el.aMax'], `Rameno (${fmt(L, 0)} mm) se tiskne úhlopříčně přes podložku.`);
    if (e.deska > Math.min(p.tisk.podlozkaX, p.tisk.podlozkaY) - 4) ch(['el.deska'], `Deska Ø ${fmt(e.deska, 0)} se nevejde na podložku.`);
    if (e.vule < 0.15) va(['el.vule'], `Vůle drážky ${fmt(e.vule, 2)} mm je malá – kluzák se zadře. Vylaďte kalibračním vzorkem.`, oprava({ 'el.vule': 0.4 }));
    if (e.vule > 1) va(['el.vule'], `Vůle drážky ${fmt(e.vule, 2)} mm je velká – elipsa bude „roztřesená“ o ${fmt(e.vule, 1)} mm.`, oprava({ 'el.vule': 0.4 }));
    if (e.vuleCepu < 0.1) va(['el.vuleCepu'], `Vůle čepu ${fmt(e.vuleCepu, 2)} mm je malá – čep se nebude točit.`, oprava({ 'el.vuleCepu': 0.3 }));
    // simulované elipsy
    p.sim.elips.forEach((v, i) => {
      if (v.skryta) return;
      const a = Math.max(v.a, v.b), b = Math.min(v.a, v.b);
      const zle = [];
      if (a - b < o.rozdilMin) zle.push('kluzáky se srazí');
      if (a - b > o.rozdilMax) zle.push('kluzák vyjede z desky');
      if (b < o.R + o.Rr + 2) zle.push('pero narazí do desky');
      if (a > o.aMax) zle.push('a je za koncem ramene');
      if (zle.length) va(['sim.elips'], `Elipsa ${i + 1} (${fmt(a, 0)} × ${fmt(b, 0)}) – tímto elipsografem nejde: ${zle.join(', ')}.`);
    });
  }
  function kontrolyHg(p, H) {
    const o = rozmeryHg(p), h = p.hg;
    const ch = (pole, text, opr) => H.push({ uroven: 'chyba', pole, text, oprava: opr });
    const va = (pole, text, opr) => H.push({ uroven: 'varovani', pole, text, oprava: opr });
    const inf = (pole, text) => H.push({ uroven: 'info', pole, text });
    const ky = kyvadlaSestavy(p);
    for (const x of ky) {
      const j = x.j, k = x.k, [s0, s1] = rozsahZavazi(p, j);
      if (!(s1 > s0)) ch([`hg.k${j}.pod`], `Kyvadlo ${j}: tyč pod osou (${fmt(k.pod, 0)} mm) je na misku krátká.`, oprava({ [`hg.k${j}.pod`]: Math.ceil(s0 + o.Hm / 2 + 60) }));
      if (!x.Ty.ok) ch([`hg.k${j}.s`, `hg.k${j}.m`], `Kyvadlo ${j} je nestabilní – těžiště je nad osou (horní díl je těžší než závaží dole). Posuňte závaží níž nebo ho zvětšete.`, oprava({ [`hg.k${j}.s`]: s1 }));
      else if (x.Ty.T > 12) va([`hg.k${j}.s`], `Kyvadlo ${j} má periodu ${fmt(x.Ty.T, 1)} s – je skoro v rovnováze, citlivé na každé ťuknutí. Posuňte závaží níž.`);
      if (k.s > k.pod - o.Hm / 2 - 5 + 1e-6) ch([`hg.k${j}.s`], `Závaží ${j} by sjelo z tyče (střed ${fmt(k.s, 0)} mm, tyč pod osou ${fmt(k.pod, 0)} mm).`, oprava({ [`hg.k${j}.s`]: s1 }));
      if (j > 1 && h.ladit) {
        const pq = ctiPomer(j === 2 ? h.pomer : h.pomer3), T1 = kyvadlo(p, 1);
        if (T1.ok && x.Ty.ok && Math.abs(T1.T / x.Ty.T - pq[0] / pq[1]) > 1e-3) {
          ch([`hg.k${j}.s`, j === 2 ? 'hg.pomer' : 'hg.pomer3'], `Kyvadlo ${j} nejde naladit na poměr ${(j === 2 ? h.pomer : h.pomer3).replace('.', ',')} – posunem závaží se perioda ${fmt(T1.T * pq[1] / pq[0], 2)} s nedá dosáhnout. Změňte délku tyče, nebo poměr.`);
        }
      }
      if (x.kard) {
        const dT = Math.abs(x.Tx.T - x.Ty.T) / x.Ty.T * 100;
        inf([`hg.k${j}.zaves`], `Kyvadlo ${j} (kardan): osa náboje je o ${fmt(o.Delta, 1)} mm výš než osa rámečku – perioda ve směru x ${fmt(x.Tx.T, 3)} s, ve směru y ${fmt(x.Ty.T, 3)} s (rozladění ${fmt(dT, 2)} %).`);
      }
    }
    // amplitudy vrstev proti výkyvu
    p.sim.harm.forEach((v, i) => {
      if (v.skryta) return;
      for (const x of ky) {
        const c = v['k' + x.j], a = Math.max(x.smer === 'y' ? 0 : c.ax, x.smer === 'x' ? 0 : c.ay);
        if (a > x.amax + 1e-6) va(['hg.uhel', 'sim.harm'], `Vrstva ${i + 1}: amplituda kyvadla ${x.j} ${fmt(a, 0)} mm je větší, než dovolí výkyv ${fmt(h.uhel, 0)}° (${fmt(x.amax, 0)} mm v ${fmt(x.k.nad, 0)} mm nad osou).`);
      }
    });
    // rameno nad stolkem: lišta nad hranou vychýleného stolku, držák pera nad papírem
    const V = vyskyHg(p), sinU = Math.sin(h.uhel * RAD);
    for (const x of ky) {
      if (x.j === 1) continue;
      const v = V[x.j], hrana = V.zPapir + h.stolek / 2 * sinU + 3, lista = v.zH - o.lv / 2;
      if (lista < hrana) ch([`hg.k${x.j}.nad`, 'hg.k1.nad'], `Rameno kyvadla ${x.j} je nízko – lišta (${fmt(lista - V.Zb, 0)} mm nad deskou rámu) by při výkyvu ${fmt(h.uhel, 0)}° narazila do hrany stolku (${fmt(hrana - V.Zb, 0)} mm). Prodlužte tyč ${x.j} nad osou, nebo zkraťte tyč 1.`,
        oprava({ [`hg.k${x.j}.nad`]: Math.ceil((x.k.nad + hrana - lista) / 5) * 5 }));
    }
    if (h.sestava === 'tri' && V[3] && V[2] && V[3].zBoss < V[2].zBoss + o.hRukav + 1 - 1e-6)
      ch(['hg.k3.nad'], `Oko ramene 3 musí na držáku pera ležet nad rukávem ramene 2 – tyč 3 musí být nad osou o ${fmt(V[2].zBoss + o.hRukav + 1 - V[3].zBoss, 0)} mm delší.`,
        oprava({ 'hg.k3.nad': Math.ceil((h.k3.nad + V[2].zBoss + o.hRukav + 1 - V[3].zBoss) / 5) * 5 }));
    // stolek a papír, rameno
    const [Wp, Hp] = FORMATY[p.sim.papir];
    if (h.stolek < Math.max(Wp, Hp) - 20) inf(['hg.stolek', 'sim.papir'], `Papír ${p.sim.papir} přesahuje stolek ${fmt(h.stolek, 0)} mm – připněte ho sponami, nebo zvětšete stolek.`);
    if (h.roztec < h.stolek / 2 + o.Lf / 2 + 40) ch(['hg.roztec', 'hg.stolek'], `Kyvadla jsou blízko u sebe – stolek ${fmt(h.stolek, 0)} mm by narazil do závěsu druhého kyvadla.`, oprava({ 'hg.roztec': Math.ceil((h.stolek / 2 + o.Lf / 2 + 40) / 10) * 10 }));
    if (o.LoX > p.tisk.podlozkaX - 4 || o.LoY > p.tisk.podlozkaY - 4) ch(['hg.tyc'], `Kardanový rámeček ${fmt(o.LoX, 0)} × ${fmt(o.LoY, 0)} mm se nevejde na podložku.`);
    if (2 * o.Rm > Math.min(p.tisk.podlozkaX, p.tisk.podlozkaY) - 4) ch(['hg.miskaD'], `Miska Ø ${fmt(2 * o.Rm, 0)} mm se nevejde na podložku.`, oprava({ 'hg.miskaD': Math.floor(Math.min(p.tisk.podlozkaX, p.tisk.podlozkaY) - 10) }));
    const Vm = o.objemMisky / 1e6, mMax = Vm * NAPLNE[h.napln].hustota;
    for (const x of ky) if (x.k.m > mMax * 1.05) va([`hg.k${x.j}.m`, 'hg.miskaH', 'hg.napln'], `Závaží ${x.j} ${fmt(x.k.m, 2)} kg se do misky (${fmt(Vm, 2)} l, ${NAPLNE[h.napln].nazev}) nevejde – pojme ${fmt(mMax, 2)} kg. Zvětšete misku nebo použijte těžší náplň.`);
    if (p.tisk.uloz608 < -0.05 || p.tisk.uloz608 > 0.3) va(['tisk.uloz608'], `Uložení ložiska ${fmt(p.tisk.uloz608, 2)} mm je mimo obvyklých 0–0,2 mm – ověřte kalibračním kroužkem.`);
    inf(['hg.sestava'], `Rám: deska ${fmt(ramHg(p).L, 0)} × ${fmt(ramHg(p).W, 0)} mm ve výšce ${fmt(ramHg(p).Hdesky, 0)} mm nad podlahou – dřevo podle kusovníku (🛠 Výroba).`);
  }
  function kontrolyKal(p, H) {
    H.push({ uroven: 'info', pole: [], text: `Kalibrace: drážky mají vůli ${fmt(p.el.vule - 2 * p.tisk.krok, 2)} až ${fmt(p.el.vule + 2 * p.tisk.krok, 2)} mm, otvory čepu ${fmt(p.el.vuleCepu - 2 * p.tisk.krok, 2)} až ${fmt(p.el.vuleCepu + 2 * p.tisk.krok, 2)} mm, ložisko 608 uložení ${fmt(p.tisk.uloz608 - 0.1, 2)} až ${fmt(p.tisk.uloz608 + 0.1, 2)} mm.` });
  }
  function kontroly(p) {
    const H = [];
    if (p.druh === 'elipsograf') kontrolyEl(p, H);
    else if (p.druh === 'harmonograf') kontrolyHg(p, H);
    else kontrolyKal(p, H);
    if (p.tisk.vrstva > 0.28) H.push({ uroven: 'info', pole: ['tisk.vrstva'], text: `Vrstva ${fmt(p.tisk.vrstva, 2)} mm je na drážky a čepy hrubá – doporučeno 0,15–0,2 mm.` });
    if (p.diry === 'kruh') H.push({ uroven: 'info', pole: ['diry'], text: 'Vodorovné díry jsou kruhové – jejich strop převisá (Převisy ho ukážou), tiskárna ho musí přemostit. Kapka se tiskne bez podpor.' });
    return H;
  }

  /* ---------------- rám harmonografu (dřevo) ---------------- */
  /** Rozmístění kyvadel na desce rámu a rozměry rámu. */
  function ramHg(p) {
    const h = p.hg, o = rozmeryHg(p), R = h.roztec;
    const poz = { 1: [0, 0], 2: [-R, 0], 3: [0, -R] };
    const js = h.sestava === 'tri' ? [1, 2, 3] : [1, 2];
    const okraj = Math.max(h.stolek / 2 + 30, o.Lf + 40);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const j of js) { const [x, y] = poz[j]; x0 = Math.min(x0, x - okraj); x1 = Math.max(x1, x + okraj); y0 = Math.min(y0, y - okraj); y1 = Math.max(y1, y + okraj); }
    const osa = j => (h['k' + j].zaves === 'kardan' ? o.osaKardan : o.osaOsa);
    // výška desky: nejníž visící konec tyče / misky 40 mm nad podlahou
    let dole = 0;
    for (const j of js) { const k = h['k' + j]; dole = Math.max(dole, k.pod - osa(j), k.s + o.Hm / 2 - osa(j)); }
    const Hdesky = Math.ceil((dole + 50) / 10) * 10 + h.deska;
    // díra v desce pro tyč: tyč se vychýlí o (výška osy nad spodkem desky)·tg(úhel)
    const dira = j => 2 * Math.ceil(((osa(j) + h.deska) * Math.tan(h.uhel * RAD) + o.dT / 2 + 4) / 1) ;
    const vs = (h.noha + 34) / 2 + 3;                                // střed nohy: příruba spojky celá pod deskou
    const rohy = [[x0 + vs, y0 + vs], [x1 - vs, y0 + vs], [x1 - vs, y1 - vs], [x0 + vs, y1 - vs]];
    return { poz, js, x0, x1, y0, y1, rohy, L: x1 - x0, W: y1 - y0, Hdesky, noha: Hdesky - h.deska, osa, dira, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }

  /* ---------------- kusovník (kupované a dřevěné díly) ---------------- */
  /** Položky {oznaceni, popis, kusu, druh: 'drevo'|'sroub'|'jine'}. */
  function nakup(p) {
    const out = [], pridej = (oznaceni, popis, kusu, druh = 'sroub') => { if (kusu > 0) out.push({ oznaceni, popis, kusu, druh }); };
    if (p.druh === 'elipsograf') {
      const o = rozmeryEl(p), S = o.S, L = delkaSroubu(o.tA + o.hk + Math.min(o.Lcep, 3 * S.d) - 1);
      pridej(`Šroub ISO 7380 ${p.el.sroub} × ${L} + podložka DIN 125`, `přes rameno do čepu (samořezně do předvrtu Ø ${fmt(S.predvrt, 1)})`, 2);
      pridej('Šroub ISO 4762 M3 × 10', 'stavěcí šroub pera v kroužku (samořezně)', 1);
      if (p.el.pripinacky) pridej('Připínáček / špendlík', 'drží desku na papíře (nebo protiskluzová podložka)', 4, 'jine');
      pridej('Pero, fix nebo tužka Ø ' + fmt(p.el.pero, 1) + ' mm', 'kreslí vlastní vahou', 1, 'jine');
      return out;
    }
    if (p.druh !== 'harmonograf') return out;
    const h = p.hg, o = rozmeryHg(p), ram = ramHg(p), ky = kyvadlaSestavy(p), drevo = DREVA[h.drevo].nazev;
    const nK = ky.filter(x => x.kard).length, nO = ky.length - nK;
    const nDom = 4 * nK + 2 * nO;
    pridej(`Kuličkové ložisko ${LOZISKO.oznaceni} (${LOZISKO.d} × ${LOZISKO.D} × ${LOZISKO.B})`, 'v ložiskových domcích (typické – ověřit)', nDom);
    const Lc = delkaSroubu(o.Bz + 2 * SROUBY.M8.podlozka + 16);
    pridej(`Šroub ISO 4017 M8 × ${Lc} (plný závit)`, 'čepy os – přes ložisko do matice v náboji / bočnici rámečku', nDom);
    pridej('Matice ISO 4032 M8', 'v kapse náboje a uvnitř rámečku', nDom);
    pridej('Podložka DIN 125 – M8', 'mezi ložisko a díl (vnitřní kroužek se nesmí dřít o domek)', 2 * nDom);
    pridej('Šroub do plastu / vrut 4 × 20', `domky na desku rámu a na rámeček`, 2 * nDom);
    const svorek = 2 * ky.length + ky.length + 1 + (ky.length - 1);
    pridej(`Šroub ISO 4762 M5 × ${delkaSroubu(2 * 6 + 6 + 4)} + matice ISO 4032 M5`, 'svěrky na kulatinu (náboj 2×, miska, příruba, hlava ramene)', svorek);
    pridej('Šroub ISO 4762 M6 × 30 + pojistná matice DIN 985 M6', 'otočný čep vidlice na hlavě ramene', ky.length - 1);
    pridej('Šroub ISO 4762 M5 × 30 + pojistná matice DIN 985 M5', 'kloub ramene ve vidlici (pero se zvedá)', ky.length - 1);
    if (h.sestava === 'dve') pridej('Šroub ISO 4762 M4 × 16', 'aretace vidlice (rameno se nesmí stáčet)', 1);
    pridej('Vrut 3 × 12', 'lišta v objímkách', 2 * (ky.length - 1) + (h.sestava === 'tri' ? 1 : 0));
    pridej('Šroub ISO 4762 M3 × 10', 'stavěcí šroub pera', 1);
    pridej('Vrut 4 × 20', 'příruba na stolek (4×), spojky nohou na desku (4 × 4)', 4 + 16);
    pridej('Vrut 4 × 30', 'nohy ve spojkách (2 na nohu)', 8);
    // dřevo
    for (const x of ky) pridej(`Kulatina Ø ${fmt(h.tyc, 0)} × ${fmt(x.k.nad + x.k.pod, 0)} mm (${drevo})`, `tyč kyvadla ${x.j} – ${fmt(x.k.nad, 0)} nad osou, ${fmt(x.k.pod, 0)} pod`, 1, 'drevo');
    pridej(`Deska rámu ${fmt(ram.L, 0)} × ${fmt(ram.W, 0)} × ${fmt(h.deska, 0)} mm (překližka / spárovka)`, 'díry pro tyče a domky podle šablony', 1, 'drevo');
    pridej(`Noha ${fmt(h.noha, 0)} × ${fmt(h.noha, 0)} × ${fmt(ram.noha, 0)} mm (hranol)`, 've spojkách pod deskou; doporučeno zavětrovat příčkami', 4, 'drevo');
    pridej(`Příčka ${fmt(h.noha, 0)} × 20 × ${fmt(ram.L - 2 * h.noha, 0)} mm`, 'zavětrování nohou (podélně, 15 cm nad podlahou)', 2, 'drevo');
    pridej(`Stolek ${fmt(h.stolek, 0)} × ${fmt(h.stolek, 0)} × ${fmt(h.stolekTl, 0)} mm (překližka)`, 'papír připnout sponami / páskou', 1, 'drevo');
    pridej(`Lišta ${fmt(h.listaS, 0)} × ${fmt(h.listaV, 0)} × ${fmt(delkaRamenePera(p), 0)} mm`, 'rameno pera' + (h.sestava === 'tri' ? ' (2 kusy)' : ''), ky.length - 1, 'drevo');
    const mMax = o.objemMisky / 1e6 * NAPLNE[h.napln].hustota;
    for (const x of ky) pridej(`Závaží ${fmt(x.k.m, 2)} kg – ${NAPLNE[h.napln].nazev}`, `do misky kyvadla ${x.j} (pojme až ${fmt(mMax, 2)} kg)`, 1, 'jine');
    pridej('Pero (fineliner, gelové) Ø ' + fmt(h.pero, 1) + ' mm', 'kreslí vlastní vahou; zvedá se za rameno', 1, 'jine');
    return out;
  }
  /** Délka lišty ramene pera: od kloubu na kyvadle 2 (3) ke středu stolku. */
  const delkaRamenePera = p => { const o = rozmeryHg(p); return Math.round(p.hg.roztec - o.xKloub - o.Rpero - 1 - 10); };
  /** Výšky sestavy nad podlahou: osa a vrchol tyče každého kyvadla, papír, kloub a lišta ramene. */
  function vyskyHg(p) {
    const o = rozmeryHg(p), ram = ramHg(p), h = p.hg, out = { Zb: ram.Hdesky };
    for (const j of ram.js) { const k = h['k' + j], Z = ram.Hdesky + ram.osa(j); out[j] = { Z, top: Z + k.nad }; }
    out.zPapir = out[1].top + o.tFl + h.stolekTl;
    for (const j of ram.js) if (j > 1) { const v = out[j]; v.zH = v.top + o.tHl + o.zKloub; v.zBoss = v.zH - o.zKanal; }
    return out;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    if (p.druh === 'elipsograf') return `elipsograf · a ${fmt(p.el.a, 0)} × b ${fmt(p.el.b, 0)} mm · deska Ø ${fmt(p.el.deska, 0)} · ${NAZVY.nastaveni[p.el.nastaveni]}`;
    if (p.druh === 'kalibrace') return `kalibrace · drážka ${fmt(p.el.krk, 1)} · čep Ø ${fmt(p.el.cep, 1)} · ložisko 608`;
    return `harmonograf · ${p.hg.sestava === 'tri' ? '3 kyvadla' : '2 kyvadla'} · ${p.hg.pomer.replace('.', ',')}${p.hg.sestava === 'tri' ? ' / ' + p.hg.pomer3.replace('.', ',') : ''} · tyč Ø ${fmt(p.hg.tyc, 0)}`;
  }
  const TYP = 'harmonograf';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Harmonograf');
  /** Matice 4×4 po sloupcích (jako manifold / three.js). */
  const matice = (x, y, z, t = [0, 0, 0]) => [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, t[0], t[1], t[2], 1];

  const API = {
    MATERIALY, SROUBY, LOZISKO, DREVA, NAPLNE, FORMATY, NAZVY, BARVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, GRAV, RAD, HUSTOTA_PREKLIZKY,
    ctiPomer, textPomeru, normalizuj, normVrstvaH, normVrstvaE, predvolba, laditPomer,
    rozmeryEl, polohaEl, nejblizeEl, rozmeryHg, vyskyHg, prvkyKyvadla, kyvadlo, rozsahZavazi, naladZavazi, kyvadlaSestavy, ramHg, delkaRamenePera,
    kontroly, nakup, delkaSroubu, popis, ulozProjekt, nactiProjekt, textOpravy, matice,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt,
  };
  if (uzel) module.exports = API; else window.HARMO = API;
})();
