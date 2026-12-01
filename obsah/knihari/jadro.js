/* Knihařské přípravky – jádro generátoru (bez DOM a bez three.js, spustitelné v node).
   Druhy: děrovací kolébka (sewing cradle) se šablonou stanic, šablona japonské vazby, malý knižní lis (závitové tyče M8/M10
   nebo tištěný závit), bigovací / falcovací vodítko, úhelník / doraz pro zarovnání bloku, šablony rohů s kapsou (R3–R10),
   falcovací kost (bone folder) a kalibrační vzorek (otvory pro šídlo, drážky).
   Souřadnice: každý díl je postavený v TISKOVÉ POLOZE (z = 0 na podložce). Díly, které se při použití obracejí (šablona stanic,
   japonská šablona, šablony rohů, spodní deska lisu), mají popisky vyryté zespodu zrcadlově – po otočení se čtou správně.
   Sestava (poloha použití) se skládá funkcí sestava(). Rozměry papírů, matic a nití: typické – ověřit měřením (stav 12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const V = uzel ? require('./vypocty.js') : window.KNIH_VYP;
  const PISMO = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const ZG = uzel ? require('../ibc/geometrie.js') : window.IBC_GEOM;
  const fmt = G.fmt, kopie = G.kopie;
  const rad = s => s * Math.PI / 180;
  const TAU = 2 * Math.PI;
  const AKTUALIZACE = V.AKTUALIZACE;

  /* ---------------- tabulky ---------------- */
  /** Materiál tisku: hustota g/cm³, E (MPa) pro průhyb desky lisu. Typické – ověřit. */
  const MATERIALY = {
    PLA: { nazev: 'PLA', hustota: 1.24, E: 3500 },
    PETG: { nazev: 'PETG', hustota: 1.27, E: 2100 },
    ABS: { nazev: 'ABS / ASA', hustota: 1.05, E: 2200 },
  };
  /** Šroubení lisu: Ø tyče, matice ISO 4032 (s = klíč, m = výška), tištěný závit (stoupání). Typické – ověřit. */
  const SROUBY = {
    M8: { nazev: 'závitová tyč M8 + matice', d: 8, s: 13, m: 6.8, kov: true },
    M10: { nazev: 'závitová tyč M10 + matice', d: 10, s: 16, m: 8.4, kov: true },
    tisteny: { nazev: 'tištěný šroub s knoflíkem', d: 14, p: 3, kov: false },
  };
  const NAZVY = {
    druh: { kolebka: 'děrovací kolébka a šablona stanic', japonska: 'šablona japonské vazby', lis: 'knižní lis', bigovani: 'bigovací vodítko',
      uhelnik: 'úhelník / doraz', rohy: 'šablony rohů', kost: 'falcovací kost', kalibrace: 'kalibrační vzorek' },
    rada2: { zadna: 'bez druhé řady', mezi: 'mezi otvory hlavní řady', vnitrni: 'u vnitřních otvorů', vsechny: 'u všech otvorů' },
    tyci: { 2: '2 tyče (uprostřed boků)', 4: '4 tyče (v rozích)' },
    tvarKosti: { hrot: 'jeden konec do hrotu', oble: 'oba konce oblé' },
  };
  /** Barvy dílů – odlišné od legendy převisů (žlutá = strop/most, červená = převis). */
  const BARVY = { kolebka: '#4F86D9', sablonaStanic: '#2FA58F', japonska: '#7E6BC9', deskaSpodni: '#5E8F5A', deskaHorni: '#4F86D9',
    sroub: '#6C7A89', bigovani: '#2E8FC4', uhelnik: '#7E6BC9', roh: '#2FA58F', kost: '#C9C3B0', kalibrace: '#6C7A89', blok: '#E8E2D0' };

  const VYCHOZI = {
    verze: 1, nazev: 'Sešit A5 – kettle stitch', druh: 'kolebka',
    blok: { format: 'A5', sirka: 148, vyska: 210, strany: 96, sklad: 'folio', archu: 4, papir: 'kancelar', gramaz: 80, tloustka: 0, vazba: 'kettle', nit: 0.35, desky: 2 },
    stanice: { pocet: 6, okrajH: 15, okrajP: 15, pary: 3, roztec: 12, skupin: 3, vSkupine: 3, pasku: 3, pasek: 12 },
    kolebka: { uhel: 90, hloubka: 35, stena: 2.4, strbina: 1.8, strbinaH: 6, dno: 3, okraj: 9, presah: 15, sablona: true, sablonaV: 10, sidlo: 1.4, vule: 0.3, meritko: true },
    japonska: { vzor: 'yotsume', otvoru: 4, okrajH: 25, okrajP: 25, odHrbetu: 10, rada2: 'mezi', rada2Od: 18, rohy: false, otvor: 2, tl: 2.4, doraz: 5, presah: 15, popisky: true },
    lis: { sroub: 'M8', tyci: 2, tl: 6, zebro: 18, zebroTl: 2.4, rastr: 30, okraj: 6, blokMax: 40, moment: 2, vule: 0.6, knoflik: 34, zavitP: 3 },
    bigovani: { auto: true, odDorazu: 148, hrbet: 10, kloub: 0, karton: 0.3, drazka: 1.2, hloubka: 1, delka: 230, tl: 3, doraz: 5, presah: 20, ram: true, meritko: true },
    uhelnik: { a: 160, b: 110, vyska: 15, stena: 4, deska: 3, pas: 30, vybrani: 2.5, meritko: true },
    rohy: { polomery: '3; 5; 8; 10', tl: 2, kapsa: true, lem: 3, hloubka: 3 },
    kost: { delka: 160, sirka: 26, tl: 5, hrana: 1.2, sraz: 8, tvar: 'hrot', hrotR: 3 },
    kalibrace: { prumer: 1.4, krok: 0.1, drazky: '0,6; 0,8; 1; 1,2; 1,5', popisky: true },
    tisk: { material: 'PLA', vrstva: 0.2, uhel: 45, podlozka: 250, mezera: 6 },
  };
  const MEZE = {
    'blok.sirka': [30, 500], 'blok.vyska': [40, 500], 'blok.strany': [4, 2000, 1], 'blok.archu': [1, 12, 1], 'blok.gramaz': [20, 400],
    'blok.tloustka': [0, 2], 'blok.nit': [0.1, 1.5], 'blok.desky': [0, 6],
    'stanice.pocet': [2, 16, 1], 'stanice.okrajH': [3, 120], 'stanice.okrajP': [3, 120], 'stanice.pary': [1, 8, 1], 'stanice.roztec': [3, 60],
    'stanice.skupin': [1, 8, 1], 'stanice.vSkupine': [2, 6, 1], 'stanice.pasku': [1, 8, 1], 'stanice.pasek': [3, 40],
    'kolebka.uhel': [60, 120], 'kolebka.hloubka': [15, 80], 'kolebka.stena': [1.2, 6], 'kolebka.strbina': [0.8, 5], 'kolebka.strbinaH': [1, 20],
    'kolebka.dno': [1.2, 10], 'kolebka.okraj': [3, 30], 'kolebka.presah': [3, 60], 'kolebka.sablonaV': [4, 25], 'kolebka.sidlo': [0.6, 4], 'kolebka.vule': [0, 1],
    'japonska.otvoru': [2, 10, 1], 'japonska.okrajH': [4, 80], 'japonska.okrajP': [4, 80], 'japonska.odHrbetu': [3, 40], 'japonska.rada2Od': [4, 60],
    'japonska.otvor': [0.8, 5], 'japonska.tl': [1.2, 6], 'japonska.doraz': [1, 20], 'japonska.presah': [6, 60],
    'lis.tl': [3, 15], 'lis.zebro': [0, 30], 'lis.zebroTl': [1.2, 6], 'lis.rastr': [15, 120], 'lis.okraj': [2, 40], 'lis.blokMax': [5, 150], 'lis.moment': [0.2, 20],
    'lis.vule': [0, 2], 'lis.knoflik': [20, 60], 'lis.zavitP': [2, 5],
    'bigovani.odDorazu': [10, 400], 'bigovani.hrbet': [1, 120], 'bigovani.kloub': [0, 20], 'bigovani.karton': [0.05, 2], 'bigovani.drazka': [0.4, 4],
    'bigovani.hloubka': [0.3, 3], 'bigovani.delka': [40, 500], 'bigovani.tl': [2, 10], 'bigovani.doraz': [1, 20], 'bigovani.presah': [8, 80],
    'uhelnik.a': [30, 400], 'uhelnik.b': [30, 400], 'uhelnik.vyska': [4, 60], 'uhelnik.stena': [2, 12], 'uhelnik.deska': [1.6, 10], 'uhelnik.pas': [10, 80], 'uhelnik.vybrani': [0, 8],
    'rohy.tl': [1.2, 5], 'rohy.lem': [1.2, 8], 'rohy.hloubka': [1, 12],
    'kost.delka': [60, 300], 'kost.sirka': [12, 50], 'kost.tl': [2, 12], 'kost.hrana': [0.4, 4], 'kost.sraz': [1, 25], 'kost.hrotR': [1, 12],
    'kalibrace.prumer': [0.6, 5], 'kalibrace.krok': [0.02, 0.5],
    'tisk.vrstva': [0.05, 0.4], 'tisk.uhel': [20, 75], 'tisk.podlozka': [100, 500], 'tisk.mezera': [2, 30],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), 'blok.format': Object.keys(V.FORMATY), 'blok.sklad': Object.keys(V.SKLADY), 'blok.papir': Object.keys(V.PAPIRY),
    'blok.vazba': Object.keys(V.VAZBY), 'japonska.vzor': Object.keys(V.VZORY), 'japonska.rada2': Object.keys(NAZVY.rada2),
    'lis.sroub': Object.keys(SROUBY), 'lis.tyci': [2, 4], 'kost.tvar': Object.keys(NAZVY.tvarKosti), 'tisk.material': Object.keys(MATERIALY),
  };

  /** Předvolby: jen odchylky od výchozího projektu. Skupina = druh (první skupina Předvoleb). */
  const PREDVOLBY = [
    { id: 'a5_kettle', skupina: 'Děrovací kolébka', nazev: 'Sešit A5 – kettle stitch', popis: '6 složek po 4 arších, 6 stanic, kolébka 90°', p: {} },
    { id: 'a6_koptska', skupina: 'Děrovací kolébka', nazev: 'Koptská vazba A6', popis: 'A6, 8 složek, 2 páry stanic, desky 2 mm',
      p: { nazev: 'Koptská vazba A6', blok: { format: 'A6', strany: 128, archu: 4, vazba: 'koptska', desky: 2 }, stanice: { pary: 2, roztec: 12, okrajH: 14, okrajP: 14 } } },
    { id: 'a5_pasky', skupina: 'Děrovací kolébka', nazev: 'Šití na pásky A5', popis: '3 pásky 12 mm + kettle na koncích',
      p: { nazev: 'Šití na pásky A5', blok: { vazba: 'pasky', strany: 160 }, stanice: { pasku: 3, pasek: 12 } } },
    { id: 'a5_dlouhy', skupina: 'Děrovací kolébka', nazev: 'Dlouhý steh A5', popis: '3 skupiny po 3 otvorech, měkká obálka',
      p: { nazev: 'Dlouhý steh A5', blok: { vazba: 'dlouhy', desky: 0.5 }, stanice: { skupin: 3, vSkupine: 3, roztec: 10, okrajH: 20, okrajP: 20 } } },
    { id: 'japonska_a5', skupina: 'Japonská vazba', nazev: 'Japonská vazba A5 (4 stanice)', popis: 'yotsume – 4 otvory 10 mm od hřbetu',
      p: { nazev: 'Japonská vazba A5', druh: 'japonska', blok: { vazba: 'japonska', strany: 60, papir: 'ofset', gramaz: 90, desky: 0.5 }, japonska: { vzor: 'yotsume' } } },
    { id: 'japonska_koki', skupina: 'Japonská vazba', nazev: 'Šlechtická vazba A5 (kōki)', popis: '4 otvory + zpevněné rohy',
      p: { nazev: 'Šlechtická vazba A5', druh: 'japonska', blok: { vazba: 'japonska', strany: 60, desky: 0.5 }, japonska: { vzor: 'koki' } } },
    { id: 'japonska_kikko', skupina: 'Japonská vazba', nazev: 'Želví krunýř A6 (kikkō)', popis: 'A6, druhá řada u vnitřních otvorů',
      p: { nazev: 'Želví krunýř A6', druh: 'japonska', blok: { format: 'A6', vazba: 'japonska', strany: 48, desky: 0.5 }, japonska: { vzor: 'kikko', okrajH: 20, okrajP: 20, odHrbetu: 9, rada2Od: 16 } } },
    { id: 'lis_a5', skupina: 'Knižní lis', nazev: 'Lis A5 – závitové tyče M8', popis: '2 tyče M8 po stranách, křídlové matice, žebra 18 mm',
      p: { nazev: 'Knižní lis A5', druh: 'lis' } },
    { id: 'lis_a6_tisteny', skupina: 'Knižní lis', nazev: 'Lis A6 – tištěné šrouby', popis: 'bez kovu: 4 šrouby s knoflíkem, závit v desce',
      p: { nazev: 'Knižní lis A6', druh: 'lis', blok: { format: 'A6' }, lis: { sroub: 'tisteny', tyci: 4, blokMax: 30 } } },
    { id: 'bigovani', skupina: 'Bigovací vodítko', nazev: 'Falcovací vodítko hřbetu A5', popis: 'drážky podle vypočteného hřbetu, doraz',
      p: { nazev: 'Bigovací vodítko A5', druh: 'bigovani', blok: { desky: 0.3 } } },
    { id: 'bigovani_kloub', skupina: 'Bigovací vodítko', nazev: 'Brožura A6 s kloubovými drážkami', popis: '4 drážky – hřbet + klouby 6 mm',
      p: { nazev: 'Brožura A6 – vodítko', druh: 'bigovani', blok: { format: 'A6', strany: 64, desky: 0.3 }, bigovani: { kloub: 6, delka: 168 } } },
    { id: 'uhelnik', skupina: 'Úhelník a rohy', nazev: 'Rohový doraz pro zarovnání bloku', popis: '160 × 110, stěny 15 mm, měřítko',
      p: { nazev: 'Rohový doraz', druh: 'uhelnik' } },
    { id: 'rohy', skupina: 'Úhelník a rohy', nazev: 'Šablony rohů R3–R10', popis: '4 kapsy na roh bloku nebo desek',
      p: { nazev: 'Šablony rohů', druh: 'rohy' } },
    { id: 'kost', skupina: 'Falcovací kost', nazev: 'Falcovací kost 160 mm', popis: 'hrot a oblý konec, sražené hrany',
      p: { nazev: 'Falcovací kost', druh: 'kost' } },
    { id: 'kalibrace', skupina: 'Kalibrace', nazev: 'Kalibrační vzorek', popis: 'otvory pro šídlo Ø 1,2–1,6 a drážky 0,6–1,5',
      p: { nazev: 'Kalibrace', druh: 'kalibrace' } },
  ];

  function normalizuj(v) { return G.normalizuj(v, { VYCHOZI, MEZE, VYCTY }); }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }

  /** Seznam čísel „3; 5 8,5“ v mezích [a, b] (nejvýš max) → {seznam, chyby, navic}. */
  function ctiSeznam(t, a, b, max = 8) {
    const out = [], chyby = [];
    for (const x0 of String(t || '').split(/[;\s]+/).filter(Boolean)) {
      const x = x0.replace(/,$/, ''), n = G.ctiCislo(x);
      if (!x) continue;
      if (!Number.isFinite(n) || n < a - 1e-9 || n > b + 1e-9) { chyby.push(x0); continue; }
      if (!out.includes(n)) out.push(n);
    }
    return { seznam: out.slice(0, max), chyby, navic: Math.max(0, out.length - max) };
  }

  /* ---------------- odvozené rozměry ---------------- */
  /** Kolébka: profil V (průřez y–z), délka, odlehčení. */
  function geometrieKolebky(p, H) {
    const k = p.kolebka, ta = Math.tan(rad(k.uhel / 2)), s = k.strbina;
    const zV = k.dno + k.strbinaH, Hc = zV + k.hloubka, w = s + 2 * k.hloubka * ta, B = w + 2 * k.okraj, L = H + 2 * k.presah;
    const sinA = Math.sin(rad(k.uhel / 2));
    const strop = y => zV + (y - s / 2) / ta - k.stena / sinA;     // spodní plocha stěny V (odsazená o tloušťku stěny)
    const ya = s / 2 + k.stena, yb = B / 2 - k.stena;
    const odlehceni = k.uhel <= 92 && yb > ya + 2 && strop(ya) > 1.5;
    // šablona stanic: hřbet Λ se stejným úhlem, ploška hrotu 0,8 mm
    const ap = 0.8, wb = ap + 2 * k.sablonaV * ta;
    return { ta, zV, Hc, w, B, L, s, ya, yb, strop, odlehceni, ap, wb, hr: k.sablonaV, dira: k.sidlo + k.vule,
      // poloha hrotu šablony v sestavě: plochy rovnoběžné se stěnami V, mezera 0,1 mm na papír
      zHrotu: zV + (ap + 0.2 - s) / (2 * ta) };
  }
  /** Japonská šablona: rozměry desky a otvory. */
  function geometrieJaponske(p, H) {
    const j = p.japonska, ot = V.japonskeOtvory(H, j), ymax = Math.max(...ot.map(o => o.y)), fd = 3;
    return { otvory: ot, fd, B: ymax + j.presah, H, vyska: j.tl + j.doraz };
  }
  /** Lis: poloha tyčí, velikost desek, žebra. */
  function geometrieLisu(p, s, v) {
    const l = p.lis, S = SROUBY[l.sroub], d = S.d;
    const Rb = S.kov ? Math.max(d / 2 + 6, S.s / Math.sqrt(3) + 3) : d / 2 + 6;
    const rx = s / 2 + l.okraj + d / 2 + 2, ry = v / 2 + l.okraj + d / 2 + 2;
    const tyce = l.tyci === 4 ? [[-rx, -ry], [rx, -ry], [rx, ry], [-rx, ry]] : [[-rx, 0], [rx, 0]];
    const Xp = rx + Rb, Yp = l.tyci === 4 ? ry + Rb : v / 2 + l.okraj + 4, rohR = l.tyci === 4 ? Rb : 6;
    const H = l.tl + l.zebro, dira = S.kov ? d + l.vule : d + 1;
    // délka tyče / šroubu: dvě desky + nejtlustší blok + matice / knoflík
    const delka = 2 * H + l.blokMax + (S.kov ? S.m + 2 * 8 + 6 : 2);
    const rozpeti = l.tyci === 4 ? Math.max(2 * rx, 2 * ry) : 2 * rx;
    return { S, d, Rb, rx, ry, tyce, Xp, Yp, rohR, H, dira, delka, rozpeti, podelX: l.tyci === 2 || rx >= ry };
  }
  /** Bigovací vodítko: polohy drážek od dorazu. */
  function geometrieBigovani(p, h, sirkaBloku) {
    const b = p.bigovani, d0 = b.auto ? sirkaBloku : b.odDorazu, hb = b.auto ? h.obalka : b.hrbet;
    const g = [d0, d0 + hb];
    if (b.kloub > 0) g.push(d0 - b.kloub, d0 + hb + b.kloub);
    g.sort((x, y) => x - y);
    const B = g[g.length - 1] + b.presah, doporuceno = 1.5 * b.karton + 0.7;
    return { drazky: g, d0, hrbet: hb, B, doporuceno, ram: b.ram && g[0] - 15 > 30 };
  }
  /** Rohy: seznam poloměrů a velikost jednoho kusu. */
  function geometrieRohu(p) {
    const r = ctiSeznam(p.rohy.polomery, 2, 20, 8);
    return Object.assign(r, { kusy: r.seznam.map(R => ({ R, s: Math.max(26, R + 18) })) });
  }
  /** Kalibrace: otvory (5 vůlí) a drážky. */
  function geometrieKalibrace(p) {
    const k = p.kalibrace, otvory = [-2, -1, 0, 1, 2].map(i => Math.max(0.3, k.prumer + i * k.krok));
    const dr = ctiSeznam(k.drazky, 0.3, 4, 8);
    return { otvory, drazky: dr.seznam, chybyDrazek: dr.chyby, navic: dr.navic };
  }

  /** Odvozené hodnoty projektu (bez manifoldu). */
  function odvozene(p) {
    const rz = V.rozmer(p.blok), H = rz.v, h = V.hrbet(p.blok), sl = V.slozky(p.blok);
    const st = p.blok.vazba === 'japonska'
      ? { x: V.japonskeOtvory(H, p.japonska).filter(o => o.typ === 'hlavni').map(o => o.x), typ: [], pasky: [] }
      : V.stanice(H, p.stanice, p.blok.vazba);
    if (p.blok.vazba === 'japonska') st.typ = st.x.map(() => 'steh');
    const jap = geometrieJaponske(p, H);
    const nit = V.nit(p, H, st, jap.otvory);
    const lis = geometrieLisu(p, rz.s, rz.v);
    const S = lis.S, K = S.kov ? V.K_ZAVITU.kov : V.K_ZAVITU.tisteny;
    const pr = V.pritlak(p.lis.moment, lis.d, p.lis.tyci, K, rz.s, rz.v);
    const mat = MATERIALY[p.tisk.material];
    const sirkaDesky = lis.podelX ? 2 * lis.Yp : 2 * lis.Xp;
    const nz = Math.max(1, 2 * Math.floor((sirkaDesky / 2 - p.lis.zebroTl) / p.lis.rastr) + 1) + 2;   // žebra podél rozpětí + obvodová
    const prurez = V.prurezDesky(sirkaDesky, p.lis.tl, p.lis.zebro > 0 ? nz : 0, p.lis.zebroTl, Math.max(1e-6, p.lis.zebro));
    const pruhyb = V.pruhyb(pr.F, lis.rozpeti, mat.E, prurez.I);
    return { rz, H, hrbet: h, slozky: sl, stanice: st, nit, kolebka: geometrieKolebky(p, H), japonska: jap, lis: Object.assign(lis, { pritlak: pr, prurez, pruhyb, nz, sirkaDesky, K }),
      bigovani: geometrieBigovani(p, h, rz.s), rohy: geometrieRohu(p), kalibrace: geometrieKalibrace(p), dily: seznamDilu(p) };
  }

  /** Seznam dílů (specifikace pro postav). */
  function seznamDilu(p) {
    const out = [], dil = (typ, jmeno, nazev, ks = 1, extra = {}) => out.push(Object.assign({ typ, jmeno, nazev, ks }, extra));
    switch (p.druh) {
      case 'kolebka': {
        dil('kolebka', 'kolebka', `Děrovací kolébka ${fmt(p.kolebka.uhel, 0)}°`);
        if (p.kolebka.sablona) dil('sablonaStanic', 'sablona_stanic', `Šablona stanic – ${V.VAZBY[p.blok.vazba].nazev.split(' (')[0]}`);
        break;
      }
      case 'japonska': dil('japonska', 'japonska_sablona', `Šablona japonské vazby – ${V.VZORY[p.japonska.vzor].nazev.split(' (')[0]}`); break;
      case 'lis': {
        dil('deskaSpodni', 'lis_spodni', 'Spodní deska lisu'); dil('deskaHorni', 'lis_horni', 'Horní deska lisu');
        if (p.lis.sroub === 'tisteny') dil('sroub', 'lis_sroub', 'Tištěný šroub s knoflíkem', p.lis.tyci);
        break;
      }
      case 'bigovani': dil('bigovani', 'bigovaci_voditko', 'Bigovací vodítko'); break;
      case 'uhelnik': dil('uhelnik', 'uhelnik', `Rohový doraz ${fmt(p.uhelnik.a, 0)} × ${fmt(p.uhelnik.b, 0)}`); break;
      case 'rohy': for (const R of geometrieRohu(p).seznam) dil('roh', 'roh_R' + String(R).replace('.', '_'), `Šablona rohu R ${fmt(R, 1)}`, 1, { R }); break;
      case 'kost': dil('kost', 'falcovaci_kost', `Falcovací kost ${fmt(p.kost.delka, 0)} mm`); break;
      default: dil('kalibrace', 'kalibrace', 'Kalibrační vzorek');
    }
    return out;
  }

  /* ---------------- stavba přes manifold ---------------- */
  const segmenty = r => Math.max(16, Math.min(128, Math.ceil(TAU * r / 0.5 / 4) * 4));

  function postav(w, p, volby = {}) {
    const t0 = Date.now(), o = odvozene(p);
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const poly = body => kk(new CS([body], 'Positive'));
    const kruh = (r, x = 0, y = 0, n) => kk(kk(CS.circle(r, n || segmenty(r))).translate([x, y]));
    const obdelnik = (x0, y0, x1, y1) => kk(kk(CS.square([x1 - x0, y1 - y0])).translate([x0, y0]));
    const vysun = (cs, za, zb) => kk(kk(cs.extrude(zb - za)).translate([0, 0, za]));
    const kvadr = (x0, y0, z0, x1, y1, z1) => kk(kk(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
    const valec = (r, za, zb, x = 0, y = 0) => kk(kk(M.cylinder(zb - za, r, r, segmenty(r))).translate([x, y, za]));
    /** Svislý otvor – opsaný mnohoúhelník (nejužší místo ≥ r). */
    const valecDira = (r, za, zb, x = 0, y = 0) => { const n = segmenty(r); const R = r / Math.cos(Math.PI / n); return kk(kk(M.cylinder(zb - za, R, R, n)).translate([x, y, za])); };
    const unie = a => (a.length === 1 ? a[0] : kk(M.union(a)));
    const rozdil = (a, b) => (b.length ? kk(M.difference([a].concat(b))) : a);
    /** Hranol podél osy x z profilu v rovině (y, z), od x0 do x1. */
    const hranolX = (profil, x0, x1) => kk(kk(kk(poly(profil).extrude(x1 - x0)).rotate([90, 0, 90])).translate([x0, 0, 0]));
    /** Obdélník se zaoblenými rohy jako CrossSection. */
    const zaoblene = (x0, y0, x1, y1, r) => {
      r = Math.max(0.2, Math.min(r, (x1 - x0) / 2 - 0.01, (y1 - y0) / 2 - 0.01));
      return kk(CS.hull([kruh(r, x0 + r, y0 + r), kruh(r, x1 - r, y0 + r), kruh(r, x1 - r, y1 - r), kruh(r, x0 + r, y1 - r)]));
    };
    /** Rytý popisek jednotahovým písmem (pantograf/pismo.js) – střed (x, y), hloubka 0,4 mm.
        naSpodku = vyrytý do plochy z = 0 a zrcadlený v y (čte se po otočení dílu kolem osy x). rot = otočení textu (°). */
    function popisek(text, x, y, z, vys, naSpodku = false, rot = 0) {
      if (!PISMO || !String(text).trim()) return null;
      const t = PISMO.text(text, vys), lw = Math.max(0.45, Math.min(0.7, vys * 0.16)), kusy = [];
      const sx = t.sirka / 2, sy = vys / 2, c = Math.cos(rad(rot)), s = Math.sin(rad(rot));
      const bod = (px, py) => { const u = px - sx, v = py - sy, X = u * c - v * s, Y = u * s + v * c; return [x + X, y + (naSpodku ? -Y : Y)]; };
      for (const l of t.cary) for (let i = 1; i < l.length; i++) {
        const [x0, y0] = bod(...l[i - 1]), [x1, y1] = bod(...l[i]);
        kusy.push(kk(CS.hull([kruh(lw / 2, x0, y0, 10), kruh(lw / 2, x1, y1, 10)])));
      }
      if (!kusy.length) return null;
      return naSpodku ? vysun(kk(CS.union(kusy)), -0.01, 0.4) : vysun(kk(CS.union(kusy)), z - 0.4, z + 0.01);
    }
    /** Závitová tyč (pravý závit) od z = 0 do delka podle profilu IBC_GEOM.profilZavitu. Dělení vysunutí = rozteč vrcholů
        (pootočení o jeden vrchol na vrstvu) – jinak jsou trojúhelníky boků zkosené a Kontrola hlásí falešné převisy.
        srazit 'nahore' = náběh nahoře. */
    function zavit(z, delka, N, srazit) {
      const otacek = delka / z.p, b = [];
      for (let i = 0; i < N; i++) { const t = i / N, a = TAU * t, r = ZG.profilZavitu(t, z); b.push([r * Math.cos(a), r * Math.sin(a)]); }
      const tyc = kk(kk(new CS([b], 'NonZero')).extrude(delka, Math.max(1, Math.ceil(otacek * N)), 360 * otacek));
      if (!srazit) return tyc;
      const c = Math.min(1.2 * z.h, delka / 3), R = z.rMaj + 0.3, hc = 1.2 * (c + 0.3);
      return kk(tyc.intersect(kk(kk(new CS([[[0, 0], [R, 0], [R, delka - hc], [z.rMaj - c, delka], [0, delka]]], 'NonZero')).revolve(N))));
    }
    /** Ryska měřítka: obdélníková drážka hloubky 0,4 mm v horní ploše z. */
    const ryska = (x0, y0, x1, y1, z) => kvadr(x0, y0, z - 0.4, x1, y1, z + 0.01);

    /* ---------- kolébka ---------- */
    function kolebka() {
      const k = p.kolebka, g = o.kolebka, s = g.s, H = o.H;
      const prof = [[-g.B / 2, 0], [g.B / 2, 0], [g.B / 2, g.Hc], [g.w / 2, g.Hc], [s / 2, g.zV], [s / 2, g.zV - k.strbinaH],
        [-s / 2, g.zV - k.strbinaH], [-s / 2, g.zV], [-g.w / 2, g.Hc], [-g.B / 2, g.Hc]];
      let m = hranolX(prof, 0, g.L);
      const od = [];
      if (g.odlehceni) {
        const ec = Math.max(3, k.stena);
        for (const z of [1, -1]) {
          const P = [[g.ya, -1], [g.yb, -1], [g.yb, g.strop(g.yb)], [g.ya, g.strop(g.ya)]].map(([y, zz]) => [z * y, zz]);
          od.push(hranolX(z > 0 ? P : P.reverse(), ec, g.L - ec));
        }
      }
      if (k.meritko) {
        const y0 = g.w / 2 + 0.6, sirka = g.B / 2 - y0;
        for (let mm = 0; mm <= H + 1e-9; mm += 5) {
          const x = k.presah + mm, dl = Math.min(sirka - 0.6, mm === 0 || Math.abs(mm - H) < 1e-9 ? 5 : mm % 10 === 0 ? 3 : 1.8);
          od.push(ryska(x - 0.25, y0, x + 0.25, y0 + dl, g.Hc));
          if (mm > 0 && mm % 50 === 0 && sirka >= 7) od.push(popisek(String(mm / 10), x + 1.6, y0 + 4.8, g.Hc, 2.4));
        }
        const xt = k.presah + H;
        od.push(ryska(xt - 0.25, y0, xt + 0.25, y0 + Math.min(5, sirka - 0.6), g.Hc));
      }
      m = rozdil(m, od.filter(Boolean));
      return { m, info: { L: g.L, B: g.B, Hc: g.Hc, zV: g.zV } };
    }
    function sablonaStanic() {
      const g = o.kolebka, H = o.H, st = o.stanice.x;
      const prof = [[-g.wb / 2, 0], [g.wb / 2, 0], [g.ap / 2, g.hr], [-g.ap / 2, g.hr]];
      const od = [];
      st.forEach((x, i) => {
        od.push(valecDira(g.dira / 2, -0.5, g.hr + 0.5, x, 0));
        const vys = Math.min(3, g.wb / 2 - 2.2);
        if (vys >= 1.6) od.push(popisek(String(i + 1), x, (g.dira / 2 + 0.8 + g.wb / 2) / 2 + 0.2, 0, vys, true));
      });
      return { m: rozdil(hranolX(prof, 0, H), od.filter(Boolean)), info: { stanice: st.slice(), wb: g.wb, hr: g.hr } };
    }

    /* ---------- japonská šablona ---------- */
    function japonska() {
      const j = p.japonska, g = o.japonska, H = o.H, fd = g.fd;
      const deska = vysun(zaoblene(-fd, -fd, H, g.B, 2), 0, j.tl);
      const plotHrbet = kvadr(-fd, -fd, 0, H, 0, j.tl + j.doraz);          // vnitřní plocha lemu přesně v y = 0 (hrana hřbetu)
      const plotHlava = kvadr(-fd, -fd, 0, 0, Math.min(g.B, 40), j.tl + j.doraz);
      const od = [];
      g.otvory.forEach((q, i) => {
        od.push(valecDira(j.otvor / 2, -0.5, j.tl + 0.5, q.x, q.y));
        if (j.popisky) {
          const vys = 2.6, y = q.y + j.otvor / 2 + 2.6;
          if (y + vys / 2 < g.B - 1) od.push(popisek(String(i + 1), q.x, y, 0, vys, true));
        }
      });
      return { m: rozdil(unie([deska, plotHrbet, plotHlava]), od.filter(Boolean)), info: { otvory: g.otvory, B: g.B } };
    }

    /* ---------- lis ---------- */
    function deskaLisu(spodni) {
      const l = p.lis, g = o.lis, Hz = g.H, obrys = zaoblene(-g.Xp, -g.Yp, g.Xp, g.Yp, g.rohR);
      const plne = [vysun(obrys, 0, l.tl)];
      if (l.zebro > 0) {
        const z0 = l.tl - 0.01, z1 = Hz, zt = l.zebroTl, zebra = [];
        const vnitrek = kk(obrys.offset(-zt, 'Round'));
        zebra.push(vysun(kk(obrys.subtract(vnitrek)), z0, z1));
        for (let i = -Math.floor(g.Yp / l.rastr); i <= Math.floor(g.Yp / l.rastr); i++) zebra.push(vysun(obdelnik(-g.Xp, i * l.rastr - zt / 2, g.Xp, i * l.rastr + zt / 2), z0, z1));
        for (let i = -Math.floor(g.Xp / l.rastr); i <= Math.floor(g.Xp / l.rastr); i++) zebra.push(vysun(obdelnik(i * l.rastr - zt / 2, -g.Yp, i * l.rastr + zt / 2, g.Yp), z0, z1));
        plne.push(kk(unie(zebra).intersect(vysun(obrys, z0 - 0.01, z1 + 0.01))));
      }
      for (const [x, y] of g.tyce) plne.push(valec(g.Rb, 0, Math.max(Hz, l.tl), x, y));
      const od = [];
      for (const [x, y] of g.tyce) {
        if (spodni && !g.S.kov) {
          const z = { p: l.zavitP, h: 0.4 * l.zavitP, bok: 50, rMaj: g.d / 2 + l.vule / 4 };
          od.push(kk(zavit(z, Math.max(Hz, l.tl) + 2, 48, null).translate([x, y, -1])));
        } else od.push(valecDira(g.dira / 2, -0.5, Math.max(Hz, l.tl) + 0.5, x, y));
        if (spodni && g.S.kov) {
          const s = g.S.s + 0.3, R6 = s / Math.sqrt(3), hm = g.S.m + 0.3, zt = Math.max(Hz, l.tl);
          const hex = Array.from({ length: 6 }, (_, i) => [x + R6 * Math.cos(i * Math.PI / 3 + Math.PI / 6), y + R6 * Math.sin(i * Math.PI / 3 + Math.PI / 6)]);
          od.push(vysun(poly(hex), zt - hm, zt + 0.01));
        }
      }
      return { m: rozdil(unie(plne), od), info: { Xp: g.Xp, Yp: g.Yp, H: Math.max(Hz, l.tl), tyce: g.tyce } };
    }
    function sroub() {
      const l = p.lis, g = o.lis, Rk = l.knoflik / 2, hk = 10, n = 10;
      let hlava = valec(Rk, 0, hk);
      const zarezy = [];
      for (let i = 0; i < n; i++) { const a = TAU * i / n; zarezy.push(valec(2.2, -0.5, hk + 0.5, Rk * Math.cos(a), Rk * Math.sin(a))); }
      hlava = rozdil(hlava, zarezy);
      const z = { p: l.zavitP, h: 0.4 * l.zavitP, bok: 50, rMaj: g.d / 2 - l.vule / 4 };
      const delka = g.delka - hk;
      const tyc = kk(zavit(z, delka, 48, 'nahore').translate([0, 0, hk - 0.3]));
      const krk = valec(z.rMaj - z.h + 0.05, hk - 0.5, hk + 0.5);
      return { m: unie([hlava, tyc, krk]), info: { delka: g.delka, d: 2 * z.rMaj } };
    }

    /* ---------- bigovací vodítko ---------- */
    function bigovani() {
      const b = p.bigovani, g = o.bigovani, L = b.delka, tl = b.tl, fs = 4;
      const plne = [kvadr(0, -fs, 0, L, 0, tl + b.doraz)];               // doraz: vnitřní plocha přesně v y = 0
      if (g.ram) {
        const yd = g.drazky[0] - 15;
        plne.push(kvadr(0, -fs, 0, L, 15, tl), kvadr(0, yd, 0, L, g.B, tl));
        for (const [a, c] of [[0, 15], [L / 2 - 7.5, L / 2 + 7.5], [L - 15, L]]) plne.push(kvadr(a, 0, 0, c, g.B, tl));
      } else plne.push(kvadr(0, -fs, 0, L, g.B, tl));
      const od = g.drazky.map(y => kvadr(-1, y - b.drazka / 2, tl - b.hloubka, L + 1, y + b.drazka / 2, tl + 1));
      if (b.meritko) {
        for (let mm = 5; mm < g.B - 1; mm += 5) {
          if (g.drazky.some(y => Math.abs(y - mm) < b.drazka / 2 + 0.8)) continue;
          const dl = mm % 10 === 0 ? 4 : 2.5;
          od.push(ryska(2, mm - 0.25, 2 + dl, mm + 0.25, tl));
          if (mm % 50 === 0) od.push(popisek(String(mm / 10), 9.5, mm, tl, 2.6, false, 90));
        }
      }
      return { m: rozdil(unie(plne), od.filter(Boolean)), info: { drazky: g.drazky.slice(), B: g.B } };
    }

    /* ---------- úhelník ---------- */
    function uhelnik() {
      const u = p.uhelnik, t = u.stena, Z = u.deska + u.vyska;
      const plne = [kvadr(-t, -t, 0, u.a, 0, Z), kvadr(-t, -t, 0, 0, u.b, Z), kvadr(-t, -t, 0, u.a, u.pas, u.deska), kvadr(-t, -t, 0, u.pas, u.b, u.deska)];
      const od = [];
      if (u.vybrani > 0) od.push(valecDira(u.vybrani, -0.5, Z + 0.5, 0, 0));
      if (u.meritko) {
        for (let mm = 10; mm < u.a - 2; mm += 5) { const dl = mm % 10 === 0 ? 4 : 2.5; od.push(ryska(mm - 0.25, 1, mm + 0.25, 1 + dl, u.deska)); if (mm % 50 === 0 && u.pas >= 12) od.push(popisek(String(mm / 10), mm, 8, u.deska, 2.6)); }
        for (let mm = 10; mm < u.b - 2; mm += 5) { if (mm < u.pas + 1) continue; const dl = mm % 10 === 0 ? 4 : 2.5; od.push(ryska(1, mm - 0.25, 1 + dl, mm + 0.25, u.deska)); if (mm % 50 === 0 && u.pas >= 12) od.push(popisek(String(mm / 10), 8, mm, u.deska, 2.6, false, 90)); }
      }
      return { m: rozdil(unie(plne), od.filter(Boolean)), info: { Z } };
    }

    /* ---------- šablona rohu ---------- */
    function roh(R) {
      const r = p.rohy, s = Math.max(26, R + 18), lt = r.lem;
      // obrys: čtverec s rohem v počátku zaobleným R (řezná hrana), ostatní rohy R 2
      const n = Math.max(8, Math.ceil(R * Math.PI / 2 / 0.4)), oblouk = [];
      for (let i = 0; i <= n; i++) { const a = Math.PI + Math.PI / 2 * i / n; oblouk.push([R + R * Math.cos(a), R + R * Math.sin(a)]); }
      const ost = (cx, cy, a0) => Array.from({ length: 7 }, (_, i) => { const a = a0 + Math.PI / 2 * i / 6; return [cx + 2 * Math.cos(a), cy + 2 * Math.sin(a)]; });
      const obrys = oblouk.concat(ost(s - 2, 2, -Math.PI / 2), ost(s - 2, s - 2, 0), ost(2, s - 2, Math.PI / 2).slice(0, 7));
      const plne = [vysun(poly(obrys), 0, r.tl)];
      // lemy kapsy s vnitřní plochou přesně v x = 0 / y = 0 (hrana bloku); spoj s deskou překryvem pod její plochou
      if (r.kapsa) plne.push(kvadr(-lt, R, 0, 0, s, r.tl + r.hloubka), kvadr(R, -lt, 0, s, 0, r.tl + r.hloubka),
        kvadr(-lt, R + 0.5, 0, 1, s - 1, r.tl), kvadr(R + 0.5, -lt, 0, s - 1, 1, r.tl));
      const od = [popisek('R' + fmt(R, 1), s / 2 + 3, s / 2 + 3, 0, Math.min(5, s / 5), true)];
      return { m: rozdil(unie(plne), od.filter(Boolean)), info: { R, s } };
    }

    /* ---------- falcovací kost ---------- */
    function kost() {
      const k = p.kost, r1 = k.sirka / 2, r2 = k.tvar === 'hrot' ? Math.min(k.hrotR, r1) : r1;
      const dole = kk(CS.hull([kruh(r1, r1, 0, 64), kruh(r2, k.delka - r2, 0, 48)]));
      const horni = kk(dole.offset(-k.sraz, 'Round', 2, 48));
      const body = [];
      for (const pl of dole.toPolygons()) for (const [x, y] of pl) body.push([x, y, 0], [x, y, k.hrana]);
      const hp = horni.isEmpty() ? [] : horni.toPolygons();
      for (const pl of hp) for (const [x, y] of pl) body.push([x, y, k.tl]);
      if (!hp.length) body.push([k.delka / 2, 0, k.tl]);
      return { m: kk(M.hull(body)), info: { horni: hp.length ? 1 : 0 } };
    }

    /* ---------- kalibrace ---------- */
    function kalibrace() {
      const k = p.kalibrace, g = o.kalibrace, tl = 3, dr = g.drazky, krokX = Math.max(8, Math.max(...g.otvory) + 5);
      const X1 = 5 * krokX + 4, X2 = dr.length ? dr.length * 7 + 6 : 0, X = Math.max(X1, X2, 30), Y = (k.popisky ? 22 : 14) + (dr.length ? 26 : 0);
      const plne = [kvadr(0, 0, 0, X, Y, tl)], od = [];
      g.otvory.forEach((d, i) => {
        const x = 2 + krokX * (i + 0.5);
        od.push(valecDira(d / 2, -0.5, tl + 0.5, x, Y - 6));
        if (k.popisky) od.push(popisek(String(i + 1), x, Y - 13, tl, 3));
      });
      const hloubka = p.bigovani.hloubka;
      dr.forEach((wd, i) => {
        const x = 6 + i * 7;
        od.push(kvadr(x - wd / 2, 3, tl - hloubka, x + wd / 2, 24, tl + 1));
        if (k.popisky) od.push(popisek(String(i + 1), x + 3, 13, tl, 2.4, false, 90));
      });
      return { m: rozdil(unie(plne), od.filter(Boolean)), info: { otvory: g.otvory, drazky: dr, X, Y, krokX } };
    }

    try {
      const specs = volby.dily || o.dily, dily = [];
      for (const spec of specs) {
        let r;
        switch (spec.typ) {
          case 'kolebka': r = kolebka(); break;
          case 'sablonaStanic': r = sablonaStanic(); break;
          case 'japonska': r = japonska(); break;
          case 'deskaSpodni': r = deskaLisu(true); break;
          case 'deskaHorni': r = deskaLisu(false); break;
          case 'sroub': r = sroub(); break;
          case 'bigovani': r = bigovani(); break;
          case 'uhelnik': r = uhelnik(); break;
          case 'roh': r = roh(spec.R); break;
          case 'kost': r = kost(); break;
          default: r = kalibrace();
        }
        const s = sit(kk, r.m, spec.jmeno, spec.nazev, BARVY[spec.typ] || BARVY.kolebka);
        dily.push(Object.assign(s, { spec, ks: spec.ks, info: r.info || {} }));
      }
      return { dily, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Manifold → síť pro náhled a export (svaření shodných vrcholů ve float32, kontrola těles). */
  function sit(kk, m0, jmeno, nazev, barva) {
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
    return { jmeno, nazev, poz, idx: ix, objem: m.volume(), barva, otocit: false, teles };
  }

  /* ---------------- tisk a sestava ---------------- */
  function kusy(model, p) {
    const vse = [];
    for (const d of model.dily) for (let i = 0; i < d.ks; i++) vse.push(Object.assign({}, d, { nazev: d.nazev + (d.ks > 1 ? ` (${i + 1})` : '') }));
    return G.tiskoveRozlozeni(vse, 1, p.tisk.mezera, p.tisk.podlozka);
  }
  const tiskovaPoloha = d => G.tiskoveRozlozeni([d], 1, 6, 1000)[0];

  /** Transformace sítě: otočení kolem x (stupně), pak z, pak posun. Otočení o 180° kolem x převrací orientaci jen souřadnic (síť zůstává správně orientovaná). */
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
  /** Sestava pro náhled: díly v poloze použití + krabice (knižní blok, papír) a válce (tyče lisu). */
  function sestava(p, model) {
    const o = model.o, out = [], boxy = [], najdi = t => model.dily.find(d => d.spec.typ === t);
    const s = o.rz.s, H = o.H, T = Math.max(1, o.hrbet.blok);
    switch (p.druh) {
      case 'kolebka': {
        const k = najdi('kolebka'), sb = najdi('sablonaStanic'), g = o.kolebka;
        out.push(k);
        if (sb) out.push(transformuj(sb, { rx: 180, dx: p.kolebka.presah, dz: g.zHrotu + g.hr }));
        break;
      }
      case 'japonska': {
        const d = model.dily[0], j = p.japonska;
        out.push(transformuj(d, { rx: 180, dz: T + j.tl }));
        boxy.push({ x0: 0, y0: -s, z0: 0, x1: H, y1: 0, z1: T });
        break;
      }
      case 'lis': {
        const sp = najdi('deskaSpodni'), hr = najdi('deskaHorni'), g = o.lis, Hz = Math.max(g.H, p.lis.tl), tb = Math.min(T, p.lis.blokMax);
        out.push(transformuj(sp, { rx: 180, dz: Hz }));
        out.push(transformuj(hr, { dz: Hz + tb }));
        boxy.push({ x0: -s / 2, y0: -H / 2, z0: Hz, x1: s / 2, y1: H / 2, z1: Hz + tb });
        const sr = najdi('sroub');
        for (const [x, y] of g.tyce) {
          if (sr) out.push(transformuj(sr, { rx: 180, dx: x, dy: y, dz: 2 * Hz + tb + 10 }));
          else boxy.push({ valec: true, x, y, r: g.d / 2, ri: 0, z0: -2, z1: 2 * Hz + tb + g.S.m + 4, barva: '#9aa4ae' });
        }
        break;
      }
      case 'bigovani': {
        const d = model.dily[0], g = o.bigovani;
        out.push(d);
        boxy.push({ x0: 5, y0: 0, z0: p.bigovani.tl, x1: p.bigovani.delka - 5, y1: g.drazky[g.drazky.length - 1] + 30, z1: p.bigovani.tl + Math.max(0.3, p.bigovani.karton) });
        break;
      }
      case 'uhelnik': {
        const d = model.dily[0], u = p.uhelnik;
        out.push(d);
        boxy.push({ x0: 0.2, y0: 0.2, z0: u.deska, x1: Math.min(s, u.a + 40), y1: Math.min(H, u.b + 40), z1: u.deska + T });
        break;
      }
      case 'rohy': {
        let x = 0;
        for (const d of model.dily) {
          const S = d.info.s;
          // po otočení kolem x leží šablona nad y ∈ [−s, 0], roh bloku je v počátku šablony
          out.push(transformuj(d, { rx: 180, dx: x, dz: T + p.rohy.tl }));
          boxy.push({ x0: x, y0: -S - 10, z0: 0, x1: x + S + 10, y1: 0, z1: T });
          x += S + 30;
        }
        break;
      }
      default: out.push(...model.dily);
    }
    return { dily: out, boxy };
  }

  /** Vejde se obdélník a × b na čtvercovou podložku S (přímo / natočený)? */
  function vejde(a, b, S) {
    if (a <= S && b <= S) return { primo: true, natocene: true, uhel: 0 };
    for (let u = 0.5; u < 90; u += 0.5) {
      const c = Math.cos(rad(u)), s = Math.sin(rad(u));
      if (a * c + b * s <= S && a * s + b * c <= S) return { primo: false, natocene: true, uhel: u };
    }
    return { primo: false, natocene: false, uhel: 0 };
  }

  /* ---------------- kontroly ---------------- */
  function kontroly(p) {
    const H = [], o = odvozene(p), b = p.blok;
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    const pod = p.tisk.podlozka;
    const velikost = (nazev, sx, sy, pole) => {
      const v = vejde(sx, sy, pod);
      if (!v.natocene) hl('varovani', `${nazev} (${fmt(sx, 0)} × ${fmt(sy, 0)} mm) se na podložku ${fmt(pod, 0)} mm nevejde ani natočený.`, pole || 'tisk.podlozka');
      else if (!v.primo) hl('info', `${nazev} (${fmt(sx, 0)} × ${fmt(sy, 0)} mm) se na podložku vejde jen natočený o ${fmt(v.uhel, 0)}° – natočte ho ve sliceru.`, 'tisk.podlozka');
    };
    /* blok */
    if (b.papir === 'vlastni' && !(b.tloustka > 0)) hl('chyba', 'Zadejte vlastní tloušťku listu.', 'blok.tloustka', { text: 'tloušťka 0,1 mm', pole: 'blok.tloustka', hodnota: 0.1 });
    if (b.format === 'vlastni' && (b.sirka < 30 || b.vyska < 40)) hl('chyba', 'Zadejte rozměr bloku.', ['blok.sirka', 'blok.vyska']);
    const vaz = V.VAZBY[b.vazba];
    if (vaz.slozky && o.slozky.prazdnych > 0) hl('info', `${o.slozky.pocet} složek po ${o.slozky.stranSlozky} stranách = ${o.slozky.stran} stran – ${o.slozky.prazdnych} stran zůstane prázdných (předsádka, poznámky).`, 'blok.strany');
    if (o.hrbet.blok > 60) hl('varovani', `Hřbet ${fmt(o.hrbet.blok, 1)} mm je na ruční vazbu silný – rozdělte do dvou svazků nebo použijte tenčí papír.`, 'blok.strany');
    if (o.nit.nastaveni) hl('info', `Nit vychází ${fmt(o.nit.mm / 1000, 1)} m – víc než ~2,5 m se špatně šije; použijte kratší kusy a napojujte tkalcovským uzlem uvnitř složky.`, 'blok.vazba');
    /* stanice */
    const st = o.stanice.x, Hb = o.H;
    if (p.druh === 'kolebka' && b.vazba !== 'japonska') {
      if (st.some(x => x < 2 || x > Hb - 2)) hl('chyba', 'Některá stanice leží mimo blok nebo na samém okraji – zmenšete okraje nebo rozteč.', ['stanice.okrajH', 'stanice.roztec']);
      const srt = st.slice().sort((x, y) => x - y);
      for (let i = 1; i < srt.length; i++) if (srt[i] - srt[i - 1] < 4) { hl('varovani', `Stanice ${fmt(srt[i - 1], 1)} a ${fmt(srt[i], 1)} mm jsou blíž než 4 mm – papír se mezi nimi protrhne.`, ['stanice.pocet', 'stanice.roztec']); break; }
      if (Math.min(p.stanice.okrajH, p.stanice.okrajP) < 8) hl('varovani', 'Okraj stanic pod 8 mm – kettle stitch by se při ořezu bloku přeřízl.', ['stanice.okrajH', 'stanice.okrajP'], { text: 'okraje 12 mm', zmeny: { 'stanice.okrajH': 12, 'stanice.okrajP': 12 } });
      if (b.vazba === 'pasky') {
        const pk = o.stanice.pasky;
        for (let i = 1; i < pk.length; i++) if (pk[i].od - pk[i - 1].do < 8) { hl('varovani', 'Pásky jsou u sebe blíž než 8 mm – méně pásek nebo užší.', ['stanice.pasku', 'stanice.pasek']); break; }
        if (pk.length && (pk[0].od - p.stanice.okrajH < 8 || Hb - p.stanice.okrajP - pk[pk.length - 1].do < 8)) hl('varovani', 'Krajní páska je u stanice kettle blíž než 8 mm.', ['stanice.pasku', 'stanice.pasek']);
      }
    }
    if (p.druh === 'kolebka') {
      const k = p.kolebka, g = o.kolebka;
      if (k.strbina < k.sidlo + 0.3) hl('chyba', `Štěrbina ${fmt(k.strbina, 1)} mm je pro šídlo Ø ${fmt(k.sidlo, 1)} úzká – hrot se o ni zarazí.`, 'kolebka.strbina', { text: `štěrbina ${fmt(k.sidlo + 0.5, 1)}`, pole: 'kolebka.strbina', hodnota: Math.round((k.sidlo + 0.5) * 10) / 10 });
      if (!g.odlehceni) hl('info', k.uhel > 92 ? `Úhel ${fmt(k.uhel, 0)}° je plošší než 90° – stěny pod V by převisaly, kolébka je proto plná (víc materiálu).` : 'Kolébka je plná (bez odlehčení) – stěna je vůči profilu silná.', 'kolebka.uhel');
      if (k.hloubka < 0.12 * o.rz.s) hl('info', `Mělké V (${fmt(k.hloubka)} mm) – složka šířky ${fmt(o.rz.s, 0)} mm bude přes okraje přečnívat víc; to nevadí, jen ji přidržte.`, 'kolebka.hloubka');
      if (k.sablona && g.wb < 8) hl('varovani', `Šablona stanic je dole jen ${fmt(g.wb, 1)} mm široká – zvyšte ji.`, 'kolebka.sablonaV', { text: 'výška 10', pole: 'kolebka.sablonaV', hodnota: 10 });
      if (k.strbinaH < 3) hl('info', 'Mělká štěrbina – šídlo projde jen kousek pod složku.', 'kolebka.strbinaH');
      velikost('Kolébka', g.L, g.B, ['kolebka.presah', 'tisk.podlozka']);
      if (b.vazba === 'japonska') hl('info', 'Japonská vazba se nešije do složek – použijte druh Japonská šablona.', 'blok.vazba');
    }
    if (p.druh === 'japonska') {
      const j = p.japonska, g = o.japonska, vz = V.vzorJaponske(j);
      if (j.odHrbetu < 5) hl('varovani', `Otvory ${fmt(j.odHrbetu)} mm od hřbetu se vytrhnou – doporučeno 8–12 mm.`, 'japonska.odHrbetu', { text: '10 mm', pole: 'japonska.odHrbetu', hodnota: 10 });
      if (vz.rada2 !== 'zadna' && j.rada2Od < j.odHrbetu + 4) hl('chyba', 'Druhá řada musí být aspoň 4 mm dál od hřbetu než hlavní.', 'japonska.rada2Od', { text: `${fmt(j.odHrbetu + 8)} mm`, pole: 'japonska.rada2Od', hodnota: j.odHrbetu + 8 });
      if (vz.rohy && j.okrajH / 2 < 5) hl('varovani', 'Rohový otvor je u hlavy blíž než 5 mm – zvětšete okraj.', 'japonska.okrajH');
      if (j.okrajH + j.okrajP > Hb - 10) hl('chyba', 'Okraje jsou větší než výška bloku.', ['japonska.okrajH', 'japonska.okrajP']);
      const srt = g.otvory.slice().sort((a, c) => a.x - c.x);
      for (let i = 1; i < srt.length; i++) if (Math.hypot(srt[i].x - srt[i - 1].x, srt[i].y - srt[i - 1].y) < Math.max(4, j.otvor + 2)) { hl('varovani', 'Dva otvory jsou u sebe příliš blízko.', 'japonska.otvoru'); break; }
      if (j.otvor > 3) hl('info', 'Otvor nad 3 mm je na japonskou vazbu velký – nit v něm bude volná.', 'japonska.otvor');
      velikost('Šablona', Hb + g.fd, g.B + g.fd, 'tisk.podlozka');
    }
    if (p.druh === 'lis') {
      const l = p.lis, g = o.lis;
      velikost('Deska lisu', 2 * g.Xp, 2 * g.Yp, ['blok.format', 'tisk.podlozka']);
      if (g.S.kov && Math.max(g.H, l.tl) < g.S.m + 2) hl('chyba', `Žebra (${fmt(g.H, 1)} mm s deskou) jsou nižší než matice ${l.sroub} (${fmt(g.S.m, 1)} mm) – kapsa by prošla deskou.`, 'lis.zebro', { text: `žebra ${fmt(Math.ceil(g.S.m + 3 - l.tl), 0)} mm`, pole: 'lis.zebro', hodnota: Math.ceil(g.S.m + 3 - l.tl) });
      if (!g.S.kov && g.H < 4 * l.zavitP) hl('varovani', `Závit v desce má jen ${fmt(g.H / l.zavitP, 1)} závitu – zvyšte žebra (nejméně 4 závity).`, 'lis.zebro', { text: `žebra ${fmt(4 * l.zavitP - l.tl + 1, 0)} mm`, pole: 'lis.zebro', hodnota: Math.min(30, Math.ceil(4 * l.zavitP - l.tl + 1)) });
      if (g.pruhyb > 1) {
        // nejnižší žebra (po 2 mm), se kterými průhyb klesne pod 0,9 mm; jinak menší moment
        let z = null;
        for (let h = Math.ceil(l.zebro / 2) * 2 + 2; h <= 30; h += 2) { const q = kopie(p); q.lis.zebro = h; if (odvozene(q).lis.pruhyb <= 0.9) { z = h; break; } }
        const M2 = Math.max(0.2, Math.floor(l.moment * 0.9 / g.pruhyb * 10) / 10);
        hl('varovani', `Deska se pod přítlakem ${fmt(g.pritlak.F, 0)} N prohne o ≈ ${fmt(g.pruhyb, 1)} mm (orientačně) – zvyšte žebra nebo zmenšete moment.`, ['lis.zebro', 'lis.moment'],
          z ? { text: `žebra ${z} mm`, pole: 'lis.zebro', hodnota: z } : { text: `moment ${fmt(M2, 1)} N·m`, pole: 'lis.moment', hodnota: M2 });
      }
      if (l.zebro > 0 && l.rastr < 3 * l.zebroTl) hl('info', 'Rastr žeber je hustý – deska bude těžká.', 'lis.rastr');
      if (!g.S.kov && l.moment > 3) hl('varovani', 'Tištěný závit snese jen malý moment – utahujte rukou (do ~2 N·m).', 'lis.moment', { text: '2 N·m', pole: 'lis.moment', hodnota: 2 });
      if (o.hrbet.blok > l.blokMax) hl('varovani', `Blok (${fmt(o.hrbet.blok, 1)} mm) je silnější než rozevření lisu ${fmt(l.blokMax)} mm.`, 'lis.blokMax', { text: `${fmt(Math.ceil(o.hrbet.blok + 10), 0)} mm`, pole: 'lis.blokMax', hodnota: Math.min(150, Math.ceil(o.hrbet.blok + 10)) });
      if (!g.S.kov) velikost('Šroub', l.knoflik, g.delka, 'lis.blokMax');
    }
    if (p.druh === 'bigovani') {
      const bg = p.bigovani, g = o.bigovani;
      if (g.hrbet < bg.drazka + 1) hl('chyba', `Drážky hřbetu (${fmt(g.hrbet, 1)} mm od sebe) by splynuly – hřbet je užší než drážka + 1 mm.`, bg.auto ? 'blok.strany' : 'bigovani.hrbet');
      if (bg.kloub > 0 && bg.kloub < bg.drazka + 1) hl('chyba', 'Kloubová drážka by splynula s drážkou hřbetu.', 'bigovani.kloub');
      if (bg.drazka < 1.5 * bg.karton + 0.3) hl('varovani', `Drážka ${fmt(bg.drazka, 2)} mm je na karton ${fmt(bg.karton, 2)} mm úzká – lom popraská. Doporučeno ≈ ${fmt(g.doporuceno, 2)} mm.`, 'bigovani.drazka', { text: `${fmt(g.doporuceno, 2)} mm`, pole: 'bigovani.drazka', hodnota: Math.round(g.doporuceno * 20) / 20 });
      else if (bg.drazka > 2 * g.doporuceno + 0.3) hl('info', `Drážka je vůči kartonu široká – lom nebude ostrý (doporučeno ≈ ${fmt(g.doporuceno, 2)} mm).`, 'bigovani.drazka');
      if (bg.hloubka >= bg.tl - 0.8) hl('chyba', 'Drážka je hlubší než deska vodítka.', 'bigovani.hloubka', { text: `${fmt(bg.tl - 1.2, 1)} mm`, pole: 'bigovani.hloubka', hodnota: Math.max(0.3, bg.tl - 1.2) });
      if (g.drazky[0] < 8) hl('chyba', 'První drážka je u dorazu blíž než 8 mm.', 'bigovani.odDorazu');
      if (bg.delka < o.H) hl('info', `Vodítko (${fmt(bg.delka, 0)} mm) je kratší než výška obálky ${fmt(o.H, 0)} mm – drážku dotáhněte podle pravítka.`, 'bigovani.delka');
      velikost('Vodítko', bg.delka, g.B + 4, ['bigovani.delka', 'tisk.podlozka']);
    }
    if (p.druh === 'uhelnik') {
      const u = p.uhelnik;
      if (u.pas < u.stena + 6) hl('varovani', 'Úzký pás základny – úhelník se bude viklat.', 'uhelnik.pas');
      velikost('Úhelník', u.a + u.stena, u.b + u.stena, ['uhelnik.a', 'uhelnik.b']);
    }
    if (p.druh === 'rohy') {
      const r = o.rohy;
      if (r.chyby.length) hl('varovani', `Neplatné poloměry „${r.chyby.join('“, „')}“ (2–20 mm) – vynechány.`, 'rohy.polomery');
      if (!r.seznam.length) hl('chyba', 'Zadejte aspoň jeden poloměr rohu.', 'rohy.polomery', { text: 'výchozí řada', pole: 'rohy.polomery', hodnota: VYCHOZI.rohy.polomery });
      if (r.navic) hl('info', `Nejvýš 8 šablon – ${r.navic} vynecháno.`, 'rohy.polomery');
    }
    if (p.druh === 'kost') {
      const k = p.kost;
      if (k.sirka / 2 - k.sraz < 1) hl('chyba', 'Sražení je širší než polovina kosti – nezbude horní plocha.', 'kost.sraz', { text: `sražení ${fmt(Math.floor(k.sirka / 2 - 3), 0)}`, pole: 'kost.sraz', hodnota: Math.max(1, Math.floor(k.sirka / 2 - 3)) });
      if (k.hrana >= k.tl) hl('chyba', 'Hrana musí být tenčí než kost.', 'kost.hrana');
      if (k.hrana < 0.8) hl('varovani', `Hrana ${fmt(k.hrana, 1)} mm je tenčí než dvě vrstvy – vytiskne se roztřepeně; doporučeno ≥ 1 mm a hranu dobrousit.`, 'kost.hrana', { text: 'hrana 1,2', pole: 'kost.hrana', hodnota: 1.2 });
      velikost('Kost', k.delka, k.sirka, 'kost.delka');
    }
    if (p.druh === 'kalibrace') {
      const g = o.kalibrace;
      if (g.chybyDrazek.length) hl('varovani', `Neplatné šířky drážek „${g.chybyDrazek.join('“, „')}“ (0,3–4 mm) – vynechány.`, 'kalibrace.drazky');
      if (g.navic) hl('info', `Nejvýš 8 drážek – ${g.navic} vynecháno.`, 'kalibrace.drazky');
    }
    return H;
  }
  /** Rozbor převisů každého dílu v tiskové poloze. */
  function rozborDilu(p, model) { return model.dily.map(d => Object.assign({ d }, G.rozborTisku(tiskovaPoloha(d), p.tisk.uhel))); }
  function kontrolyModelu(p, model) {
    const H = [];
    for (const { d, previs, most } of rozborDilu(p, model)) {
      if (previs > 3) H.push({ uroven: 'varovani', pole: [], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(previs, 0)} mm² – potřebuje podpory.` });
      if (most > 0.5) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy ${fmt(most, 0)} mm² (rytí zespodu) – tiskárna je přemostí.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa.` });
    }
    return H;
  }

  /* ---------------- kusovník ---------------- */
  function kusovnik(p, model) {
    const r = [], mat = MATERIALY[p.tisk.material], o = model.o;
    for (const d of model.dily) {
      const b = G.obal(d.poz);
      r.push({ druh: 'tisk', nazev: d.nazev, ks: d.ks, g: d.objem * mat.hustota / 1000, rozmer: `${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} × ${fmt(b[5] - b[2], 1)}` });
    }
    const nit = `${fmt(o.nit.mm / 1000, 2)} m (orientačně, vč. rezervy)`;
    if (p.druh === 'kolebka') {
      r.push({ druh: 'nakup', nazev: `Šídlo nebo jehla Ø ${fmt(p.kolebka.sidlo, 1)} mm`, ks: 1, pozn: 'hrot projde otvorem šablony do štěrbiny' });
      r.push({ druh: 'nakup', nazev: `Knihařská nit Ø ≈ ${fmt(p.blok.nit, 2)} mm (len / bavlna, navoskovaná)`, ks: 1, pozn: nit });
      if (p.blok.vazba === 'pasky') r.push({ druh: 'nakup', nazev: `Pásky (tapes) ${fmt(p.stanice.pasek, 0)} mm`, ks: p.stanice.pasku, pozn: `délka ≈ ${fmt(o.hrbet.blok + 60, 0)} mm` });
    }
    if (p.druh === 'japonska') {
      r.push({ druh: 'nakup', nazev: `Šídlo / vrták Ø ${fmt(p.japonska.otvor, 1)} mm`, ks: 1, pozn: 'blok sevřít svěrkami, vrtat kolmo' });
      r.push({ druh: 'nakup', nazev: 'Nit hedvábná / lněná (silnější), jehla', ks: 1, pozn: nit });
    }
    if (p.druh === 'lis') {
      const g = o.lis, n = p.lis.tyci;
      if (g.S.kov) {
        const L = Math.ceil(g.delka / 10) * 10;
        r.push({ druh: 'nakup', nazev: `Závitová tyč ${p.lis.sroub} × ${L} mm`, ks: n, pozn: `celkem ${fmt(n * L / 1000, 2)} m (tyč 1 m rozřezat)` });
        r.push({ druh: 'nakup', nazev: `Matice ${p.lis.sroub} (ISO 4032)`, ks: n, pozn: 'do šestihranné kapsy spodní desky' });
        r.push({ druh: 'nakup', nazev: `Křídlová matice ${p.lis.sroub} (DIN 315)`, ks: n, pozn: 'nahoře, utahovat rukou' });
        r.push({ druh: 'nakup', nazev: `Podložka ${p.lis.sroub} (ISO 7089)`, ks: n, pozn: 'pod křídlovou matici' });
      }
      r.push({ druh: 'nakup', nazev: 'Lepenka / překližka 3 mm jako proklad', ks: 2, pozn: 'chrání blok před otiskem žeber' });
    }
    if (p.druh === 'bigovani') r.push({ druh: 'nakup', nazev: 'Falcovací kost nebo tupý nůž', ks: 1, pozn: 'tlačí obálku do drážky podél pravítka' });
    if (p.druh === 'rohy') r.push({ druh: 'nakup', nazev: 'Skalpel / ostrý nůž, řezací podložka', ks: 1, pozn: 'řezat podél oblouku ve více tazích' });
    if (p.druh === 'kost') r.push({ druh: 'nakup', nazev: 'Brusný papír 240–400', ks: 1, pozn: 'zahladit hranu a hrot' });
    return r;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const o = odvozene(p), b = p.blok;
    let t = NAZVY.druh[p.druh];
    t += ` · ${b.format === 'vlastni' ? `${fmt(o.rz.s, 0)} × ${fmt(o.rz.v, 0)}` : b.format} · ${V.VAZBY[b.vazba].nazev.split(' (')[0]}`;
    if (p.druh === 'kolebka') t += ` · ${o.stanice.x.length} stanic`;
    if (p.druh === 'japonska') t += ` · ${o.japonska.otvory.length} otvorů`;
    if (p.druh === 'lis') t += ` · ${p.lis.tyci} × ${p.lis.sroub === 'tisteny' ? 'tištěný šroub' : p.lis.sroub}`;
    if (p.druh === 'bigovani') t += ` · hřbet ${fmt(o.bigovani.hrbet, 1)} mm`;
    return t;
  }
  const TYP = 'knihari';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Knihařské přípravky');

  const API = {
    AKTUALIZACE, MATERIALY, SROUBY, NAZVY, BARVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, V,
    normalizuj, predvolba, ctiSeznam, geometrieKolebky, geometrieJaponske, geometrieLisu, geometrieBigovani, geometrieRohu, geometrieKalibrace,
    odvozene, seznamDilu, vejde, postav, sit, kusy, tiskovaPoloha, transformuj, sestava, kontroly, kontrolyModelu, rozborDilu, kusovnik, popis,
    ulozProjekt, nactiProjekt, segmenty, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal,
  };
  if (uzel) module.exports = API; else window.KNIH = API;
})();
