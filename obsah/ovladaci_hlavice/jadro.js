/* Ovládací hlavice – jádro generátoru (bez DOM a bez three.js, spustitelné v node).
   Upínací a ovládací hlavice pro přípravky, svěráky, víka a stroje: hvězdicová (styl DIN 6336), vroubkovaná
   (DIN 6303 / 464), laločnatá-tulipánová, ergonomická hřibová / kulová (DIN 319) s pouzdrem pro spojovací prvek –
   šestihranná matice (ISO 4032), hlava šroubu (ISO 4017, ISO 4762), vratový šroub (DIN 603), zatavovací vložka,
   tištěný závit. Matice zespodu, shora, bokem (štěrbina) nebo zachycená pauzou tisku.

   Souřadnice „montážní“: osa Z = osa hlavice, z = 0 je dosedací čelo (ke šroubovanému dílu), nahoře úchop.
   Laloky hvězdice a tulipánu míří k +Y (a dál po 360/n), výřez mezi laloky leží v úhlu 90 + 180/n.
   Boční štěrbina matice a příčný otvor míří do výřezu (u kruhových tvarů k +X a −X).
   Kontrola rozměrů norem: stav 11/2026, z paměti – „typické, ověřit měřením“ (ZPRAVA). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const ZG = uzel ? require('../ibc/geometrie.js') : window.IBC_GEOM;      // zavitovaTyc (tištěný závit)
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;      // kontrola sítě
  const fmt = G.fmt;
  const S2 = Math.SQRT1_2, rad = s => s * Math.PI / 180;
  const AKTUALIZACE = '11/2026';

  /* ---------------- tabulky (typické hodnoty – ověřit měřením) ---------------- */
  const VELIKOSTI = ['M3', 'M4', 'M5', 'M6', 'M8', 'M10', 'M12'];
  /** Metrický závit hrubý: d jmenovitý průměr, P stoupání. */
  const ZAVITY = { M3: { d: 3, P: 0.5 }, M4: { d: 4, P: 0.7 }, M5: { d: 5, P: 0.8 }, M6: { d: 6, P: 1 }, M8: { d: 8, P: 1.25 }, M10: { d: 10, P: 1.5 }, M12: { d: 12, P: 1.75 } };
  /** Šestihranná matice ISO 4032: s otvor klíče, m výška. */
  const MATICE = { M3: { s: 5.5, m: 2.4 }, M4: { s: 7, m: 3.2 }, M5: { s: 8, m: 4.7 }, M6: { s: 10, m: 5.2 }, M8: { s: 13, m: 6.8 }, M10: { s: 16, m: 8.4 }, M12: { s: 18, m: 10.8 } };
  /** Šestihranná hlava ISO 4017: s, k výška hlavy. */
  const HLAVY6 = { M3: { s: 5.5, k: 2 }, M4: { s: 7, k: 2.8 }, M5: { s: 8, k: 3.5 }, M6: { s: 10, k: 4 }, M8: { s: 13, k: 5.3 }, M10: { s: 16, k: 6.4 }, M12: { s: 18, k: 7.5 } };
  /** Válcová hlava s vnitřním šestihranem ISO 4762: dk průměr hlavy, k výška, sk klíč, t hloubka šestihranu. */
  const INBUS = {
    M3: { dk: 5.5, k: 3, sk: 2.5, t: 1.3 }, M4: { dk: 7, k: 4, sk: 3, t: 2 }, M5: { dk: 8.5, k: 5, sk: 4, t: 2.5 }, M6: { dk: 10, k: 6, sk: 5, t: 3 },
    M8: { dk: 13, k: 8, sk: 6, t: 4 }, M10: { dk: 16, k: 10, sk: 8, t: 5 }, M12: { dk: 18, k: 12, sk: 10, t: 6 },
  };
  /** Vratový šroub DIN 603 (typické – ověřit): dk hlava, k výška hlavy, f výška čtyřhranu (strana = d). */
  const VRATY = { M5: { dk: 13.5, k: 3.3, f: 4.1 }, M6: { dk: 16.5, k: 3.9, f: 4.6 }, M8: { dk: 20.5, k: 4.9, f: 5.6 }, M10: { dk: 24.5, k: 5.4, f: 6.6 }, M12: { dk: 30.5, k: 6.9, f: 8.8 } };
  /** Zatavovací (tepelná) závitová vložka – otvor D a délka vložky L (typické pro vložky do plastu, ověřit u výrobce). */
  const VLOZKY = { M3: { D: 4, L: 5.7 }, M4: { D: 5.6, L: 8.1 }, M5: { D: 6.4, L: 9.5 }, M6: { D: 8, L: 12.7 }, M8: { D: 9.7, L: 12.7 }, M10: { D: 12, L: 15 }, M12: { D: 14.5, L: 18 } };
  /** sigma = pevnost v tahu tištěného dílu podél vrstev, sigmaZ = přes vrstvy (MPa, orientační). */
  const MATERIALY = {
    PETG: { nazev: 'PETG', hustota: 1.27, sigma: 45, sigmaZ: 25 },
    PLA: { nazev: 'PLA', hustota: 1.24, sigma: 50, sigmaZ: 28 },
    ABS: { nazev: 'ABS', hustota: 1.04, sigma: 38, sigmaZ: 20 },
    ASA: { nazev: 'ASA', hustota: 1.07, sigma: 40, sigmaZ: 22 },
    PA: { nazev: 'PA (nylon)', hustota: 1.14, sigma: 55, sigmaZ: 32 },
  };
  const NAZVY = {
    druh: { hvezdice: 'hvězdicová', vroubek: 'vroubkovaná', tulipan: 'tulipánová', hrib: 'ergonomická' },
    pouzdro: { matice: 'šestihranná matice', hlava6: 'šestihranná hlava šroubu', inbus: 'válcová hlava s inbusem', vrat: 'vratový šroub', vlozka: 'zatavovací vložka', zavit: 'tištěný závit' },
    vlozeni: { zespodu: 'zespodu', shora: 'shora', bok: 'bokem (štěrbina)', pauza: 'zachycená pauzou tisku' },
    vroubek: { primy: 'přímé vroubkování', sikmy: 'šikmé vroubkování', krizovy: 'křížové vroubkování', drazky: 'podélné drážky' },
    hrib: { dlan: 'hřib do dlaně', koule: 'koule' },
    pojistka: { zadna: 'bez pojistky', zebra: 'drtivá žebra', kolik: 'šestihranný kolík v krytce' },
    spodek: { kuzel: 'kužel 45°', rovny: 'rovný' },
  };
  /** Které vložení dovoluje který spojovací prvek (první = výchozí). */
  const VLOZENI = { matice: ['zespodu', 'shora', 'bok', 'pauza'], hlava6: ['shora', 'pauza'], inbus: ['shora', 'pauza'], vrat: ['shora', 'pauza'], vlozka: ['zespodu'], zavit: ['zespodu'] };

  const VYCHOZI = {
    verze: 1, nazev: 'Hvězdicová hlavice M8', druh: 'hvezdice',
    telo: { prumer: 40, vyska: 16, horni: 2, horniTyp: 'zaobleni', dolni: 0.6, dolniTyp: 'srazeni', spodek: 'kuzel', vrch: 0 },
    hvezdice: { laloku: 5, pomer: 0.5, hloubka: 7, zaobLaloku: 2.5, zaobUvnitr: 4.5 },
    vroubek: { typ: 'primy', pocet: 30, hloubka: 0.8, uhel: 30 },
    tulipan: { laloku: 3, sirka: 0.9, jadro: 0.5, zaobUvnitr: 5, rozevreni: 8 },
    hrib: { tvar: 'dlan', lem: 4, prohlubni: 0, prumerProhl: 16, hloubkaProhl: 2.5 },
    naboj: { prumer: 20, vyska: 4 },
    podlozka: { pouzit: false, prumer: 24, vyska: 1 },
    miska: { pouzit: false, prumer: 22, hloubka: 2, krytka: false },
    pricny: { pouzit: false, prumer: 2.5, vyska: 0 },
    pouzdro: { typ: 'matice', velikost: 'M8', vlozeni: 'zespodu', pruchozi: true, hloubka: 20, odsazeni: 0, pojistka: 'zadna', s: 0, m: 0, vlozkaD: 0, vlozkaL: 0 },
    vule: { matice: 0.25, sroub: 0.4, vlozka: 0, zavit: 0.35, krytka: 0.15 },
    tisk: { poloha: 'auto', mostek: 'mustkova', vrstva: 0.2, uhel: 45, material: 'PETG', kusu: 1, krokKalibrace: 0.1 },
    mech: { moment: 0, k: 0.2 },
    diry: 'kapka',
  };
  const MEZE = {
    'telo.prumer': [10, 160], 'telo.vyska': [3, 120], 'telo.horni': [0, 30], 'telo.dolni': [0, 10], 'telo.vrch': [0, 40],
    'hvezdice.laloku': [3, 10, 1], 'hvezdice.pomer': [0.2, 0.8], 'hvezdice.hloubka': [0.5, 60], 'hvezdice.zaobLaloku': [0, 20], 'hvezdice.zaobUvnitr': [0.5, 40],
    'vroubek.pocet': [6, 120, 1], 'vroubek.hloubka': [0.2, 5], 'vroubek.uhel': [5, 45],
    'tulipan.laloku': [3, 5, 1], 'tulipan.sirka': [0.4, 1.5], 'tulipan.jadro': [0.2, 0.8], 'tulipan.zaobUvnitr': [0, 30], 'tulipan.rozevreni': [0, 30],
    'hrib.lem': [0, 40], 'hrib.prohlubni': [0, 8, 1], 'hrib.prumerProhl': [4, 60], 'hrib.hloubkaProhl': [0.3, 15],
    'naboj.prumer': [4, 120], 'naboj.vyska': [0, 80],
    'podlozka.prumer': [4, 160], 'podlozka.vyska': [0.4, 10],
    'miska.prumer': [3, 150], 'miska.hloubka': [0.4, 20],
    'pricny.prumer': [1, 8], 'pricny.vyska': [0, 120],
    'pouzdro.hloubka': [2, 150], 'pouzdro.odsazeni': [0, 60], 'pouzdro.s': [0, 60], 'pouzdro.m': [0, 40], 'pouzdro.vlozkaD': [0, 30], 'pouzdro.vlozkaL': [0, 40],
    'vule.matice': [-0.3, 1.5], 'vule.sroub': [-0.3, 2], 'vule.vlozka': [-0.6, 1], 'vule.zavit': [0, 1.2], 'vule.krytka': [-0.3, 1],
    'tisk.vrstva': [0.05, 0.5], 'tisk.uhel': [20, 75], 'tisk.kusu': [1, 30, 1], 'tisk.krokKalibrace': [0.02, 0.3],
    'mech.moment': [0, 100], 'mech.k': [0.08, 0.4],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), diry: ['kapka', 'kruh'],
    'telo.horniTyp': ['zaobleni', 'srazeni'], 'telo.dolniTyp': ['srazeni', 'zaobleni'], 'telo.spodek': ['kuzel', 'rovny'],
    'vroubek.typ': Object.keys(NAZVY.vroubek), 'hrib.tvar': Object.keys(NAZVY.hrib),
    'pouzdro.typ': Object.keys(NAZVY.pouzdro), 'pouzdro.velikost': VELIKOSTI, 'pouzdro.vlozeni': Object.keys(NAZVY.vlozeni), 'pouzdro.pojistka': Object.keys(NAZVY.pojistka),
    'tisk.poloha': ['auto', 'spodek', 'vrch'], 'tisk.mostek': ['mustkova', 'obetovana', 'zadny'], 'tisk.material': Object.keys(MATERIALY),
  };

  /** Předvolby: jen odchylky od výchozího projektu (tisk, vůle a výpočty zůstávají uživatelovy). Skupina = druh. */
  const PREDVOLBY = [
    { id: 'hvezda_m8', skupina: 'Hvězdicové', nazev: 'Hvězdice Ø 40 – matice M8 zespodu', popis: '5 laloků, kužel pod úchopem, tisk dnem dolů s můstkem', p: {} },
    { id: 'hvezda_m6_inbus', skupina: 'Hvězdicové', nazev: 'Hvězdice Ø 32 – šroub M6 s inbusem', popis: 'ISO 4762 shora, drtivá žebra, krytka v misce',
      p: { nazev: 'Hvězdice M6 inbus', telo: { prumer: 32, vyska: 18, horni: 1.5 }, hvezdice: { laloku: 5, hloubka: 5.5, zaobLaloku: 2, zaobUvnitr: 3.5 },
        naboj: { prumer: 16, vyska: 4 }, miska: { pouzit: true, prumer: 14, hloubka: 2, krytka: true },
        pouzdro: { typ: 'inbus', velikost: 'M6', vlozeni: 'shora', pojistka: 'zebra' } } },
    { id: 'hvezda_m10_t', skupina: 'Hvězdicové', nazev: 'Hvězdice Ø 50 na T-drážku – M10', popis: '6 laloků, zachycená matice (pauza tisku), dosedací podložka',
      p: { nazev: 'Hvězdice M10 T-drážka', telo: { prumer: 50, vyska: 22, horni: 2.5 }, hvezdice: { laloku: 6, pomer: 0.5, hloubka: 8, zaobLaloku: 3, zaobUvnitr: 4.5 },
        naboj: { prumer: 26, vyska: 6 }, podlozka: { pouzit: true, prumer: 30, vyska: 1.2 },
        pouzdro: { typ: 'matice', velikost: 'M10', vlozeni: 'pauza', pruchozi: true } } },
    { id: 'hvezda_m12', skupina: 'Hvězdicové', nazev: 'Hvězdice Ø 63 – matice M12', popis: '8 laloků, matice bokem do štěrbiny',
      p: { nazev: 'Hvězdice M12', telo: { prumer: 63, vyska: 24, horni: 3 }, hvezdice: { laloku: 8, pomer: 0.55, hloubka: 8, zaobLaloku: 3, zaobUvnitr: 4.5 },
        naboj: { prumer: 32, vyska: 6 }, pouzdro: { typ: 'matice', velikost: 'M12', vlozeni: 'bok', pruchozi: true } } },
    { id: 'vroubek_m5_vlozka', skupina: 'Vroubkované', nazev: 'Vroubkovaná Ø 25 – vložka M5', popis: 'přímé vroubkování, zatavovací vložka zespodu',
      p: { nazev: 'Vroubkovaná M5 vložka', druh: 'vroubek', telo: { prumer: 25, vyska: 14, horni: 1, horniTyp: 'srazeni', spodek: 'rovny' },
        vroubek: { typ: 'primy', pocet: 30, hloubka: 0.7 }, naboj: { prumer: 14, vyska: 0 },
        pouzdro: { typ: 'vlozka', velikost: 'M5', vlozeni: 'zespodu', pruchozi: false, hloubka: 11 } } },
    { id: 'vroubek_m4_kriz', skupina: 'Vroubkované', nazev: 'Křížové vroubkování Ø 22 – M4', popis: 'matice bokem, příčný otvor pro kolík',
      p: { nazev: 'Vroubkovaná M4', druh: 'vroubek', telo: { prumer: 22, vyska: 12, horni: 0.8, horniTyp: 'srazeni', spodek: 'rovny' },
        vroubek: { typ: 'krizovy', pocet: 24, hloubka: 0.7, uhel: 30 }, naboj: { prumer: 12, vyska: 0 },
        pouzdro: { typ: 'matice', velikost: 'M4', vlozeni: 'bok', pruchozi: false, hloubka: 10 } } },
    { id: 'vroubek_m6_vrat', skupina: 'Vroubkované', nazev: 'Drážkovaná Ø 36 – vratový šroub M6', popis: 'hlava DIN 603 shora, čtyřhran proti protočení',
      p: { nazev: 'Hlavice na vratový šroub M6', druh: 'vroubek', telo: { prumer: 36, vyska: 14, horni: 1.5, horniTyp: 'srazeni', spodek: 'kuzel' },
        vroubek: { typ: 'drazky', pocet: 18, hloubka: 1.2 }, naboj: { prumer: 20, vyska: 4 }, miska: { pouzit: true, prumer: 20, hloubka: 1.5, krytka: true },
        pouzdro: { typ: 'vrat', velikost: 'M6', vlozeni: 'shora' } } },
    { id: 'vroubek_m3_mini', skupina: 'Vroubkované', nazev: 'Mini Ø 16 – matice M3', popis: 'šikmé vroubkování, matice zespodu',
      p: { nazev: 'Mini M3', druh: 'vroubek', telo: { prumer: 16, vyska: 10, horni: 0.8, horniTyp: 'srazeni', spodek: 'rovny' },
        vroubek: { typ: 'sikmy', pocet: 20, hloubka: 0.6, uhel: 25 }, naboj: { prumer: 10, vyska: 0 },
        pouzdro: { typ: 'matice', velikost: 'M3', vlozeni: 'zespodu', pruchozi: true } } },
    { id: 'tulipan_m8', skupina: 'Laločnaté', nazev: 'Tulipán 3 laloky Ø 45 – M8', popis: 'rozevřené laloky, šestihranná hlava ISO 4017 shora',
      p: { nazev: 'Tulipán M8', druh: 'tulipan', telo: { prumer: 45, vyska: 20, horni: 2 }, naboj: { prumer: 20, vyska: 4 },
        miska: { pouzit: true, prumer: 18, hloubka: 2, krytka: true }, pouzdro: { typ: 'hlava6', velikost: 'M8', vlozeni: 'shora' } } },
    { id: 'tulipan4_m6', skupina: 'Laločnaté', nazev: 'Čtyřlist Ø 40 – matice M6', popis: '4 laloky, matice zespodu, neprůchozí',
      p: { nazev: 'Čtyřlist M6', druh: 'tulipan', telo: { prumer: 40, vyska: 16, horni: 2 }, tulipan: { laloku: 4, sirka: 0.9, jadro: 0.5, zaobUvnitr: 4, rozevreni: 0 },
        naboj: { prumer: 16, vyska: 4 }, pouzdro: { typ: 'matice', velikost: 'M6', vlozeni: 'zespodu', pruchozi: false, hloubka: 14 } } },
    { id: 'koule_m8', skupina: 'Ergonomické', nazev: 'Kulová Ø 32 – tištěný závit M8', popis: 've stylu DIN 319, závit přímo v plastu',
      p: { nazev: 'Koule M8', druh: 'hrib', telo: { prumer: 32, dolni: 0.5 }, hrib: { tvar: 'koule' }, naboj: { prumer: 16, vyska: 3 },
        pouzdro: { typ: 'zavit', velikost: 'M8', pruchozi: false, hloubka: 16 } } },
    { id: 'dlan_m10', skupina: 'Ergonomické', nazev: 'Hřib do dlaně Ø 55 – matice M10', popis: '5 prohlubní pro prsty, matice zespodu',
      p: { nazev: 'Hřib M10', druh: 'hrib', telo: { prumer: 55, vyska: 16 }, hrib: { tvar: 'dlan', lem: 8, prohlubni: 5, prumerProhl: 18, hloubkaProhl: 2.5 },
        naboj: { prumer: 26, vyska: 4 }, pouzdro: { typ: 'matice', velikost: 'M10', vlozeni: 'zespodu', pruchozi: false, hloubka: 22 } } },
  ];

  const kopie = G.kopie;
  /** Normalizace + vložení podle druhu spojovacího prvku, vratové šrouby až od M5. */
  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    const pz = r.p.pouzdro, moz = VLOZENI[pz.typ];
    if (!moz.includes(pz.vlozeni)) {
      if (v && v.pouzdro && v.pouzdro.vlozeni !== undefined) r.hlaseni.push(`pouzdro.vlozeni: „${v.pouzdro.vlozeni}“ u tohoto prvku není → ${moz[0]}`);
      pz.vlozeni = moz[0];
    }
    if (pz.typ === 'vrat' && !VRATY[pz.velikost]) { r.hlaseni.push(`pouzdro.velikost: vratový šroub ${pz.velikost} není v tabulce → M5`); pz.velikost = 'M5'; }
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }

  /* ---------------- obrysové profily (r, z) ---------------- */
  /** Horní hrana od (R, H − c) do (R − c, H). */
  function hranaNahore(R, H, c, typ) {
    if (c < 0.01) return [[R, H]];
    if (typ === 'srazeni') return [[R, H - c], [R - c, H]];
    const n = Math.max(4, Math.ceil(c * 4)), b = [];
    for (let i = 0; i <= n; i++) { const a = Math.PI / 2 * i / n; b.push([R - c + c * Math.cos(a), H - c + c * Math.sin(a)]); }
    return b;
  }
  /** Spodní hrana od (R − c, z) do (R, z + c). */
  function hranaDole(R, z, c, typ) {
    if (c < 0.01) return [[R, z]];
    if (typ === 'srazeni') return [[R - c, z], [R, z + c]];
    const n = Math.max(4, Math.ceil(c * 4)), b = [];
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI / 2 * i / n; b.push([R - c + c * Math.cos(a), z + c + c * Math.sin(a)]); }
    return b;
  }
  /** Největší poloměr profilu ve výšce z (obálka). */
  function polomerProfilu(body, z) {
    let r = 0;
    for (let i = 1; i < body.length; i++) {
      const [r0, z0] = body[i - 1], [r1, z1] = body[i];
      if (z >= Math.min(z0, z1) - 1e-9 && z <= Math.max(z0, z1) + 1e-9) {
        const t = Math.abs(z1 - z0) < 1e-9 ? 1 : (z - z0) / (z1 - z0);
        r = Math.max(r, r0 + (r1 - r0) * t);
      }
    }
    return r;
  }
  /** Výška horní plochy nad poloměrem r (nejvyšší průsečík profilu). */
  function vyskaNad(body, r) {
    let z = -Infinity;
    for (let i = 1; i < body.length; i++) {
      const [r0, z0] = body[i - 1], [r1, z1] = body[i];
      if (r >= Math.min(r0, r1) - 1e-9 && r <= Math.max(r0, r1) + 1e-9) {
        const t = Math.abs(r1 - r0) < 1e-9 ? 1 : (r - r0) / (r1 - r0);
        z = Math.max(z, z0 + (z1 - z0) * t);
      }
    }
    return z;
  }

  /* ---------------- odvozené rozměry ---------------- */
  function polohaTisku(p, o) {
    if (p.tisk.poloha !== 'auto') return p.tisk.poloha;
    if (p.druh === 'hrib' || o.kv > 0) return 'spodek';
    // spodek, který se tiskne sám (bez náboje a podložky, nebo kužel 45° pod úchopem), jinak plochý vrch na podložku
    if (!o.hub && !o.pod) return 'spodek';
    if (o.kuzel) return 'spodek';
    return 'vrch';
  }

  function odvozene(p) {
    const t = p.telo, R = t.prumer / 2, o = { R, druh: p.druh };
    const hrib = p.druh === 'hrib';
    o.hub = p.naboj.vyska > 0 || hrib;
    o.rn = p.naboj.prumer / 2; o.hn = p.naboj.vyska;
    o.pod = p.podlozka.pouzit; o.rp = p.podlozka.prumer / 2; o.hp = o.pod ? p.podlozka.vyska : 0;
    o.zP = o.hp; o.zG = o.hp + (o.hub ? o.hn : 0);
    const rb = o.hub ? o.rn : o.pod ? o.rp : R;
    o.rb = rb;
    o.Rob = p.druh === 'vroubek' || hrib ? R : R + 0.05;
    o.kuzel = !hrib && t.spodek === 'kuzel' && (o.hub || o.pod) && rb < R - 0.5;
    o.chyby = [];
    const b = [[0, 0]];
    let rCur = 0, zCur = 0;
    o.cDno = 0;   // výška zkosení dna (stěny pouzdra se měří nad ním)
    const dno = (r, c) => { b.push(...hranaDole(r, 0, c, t.dolniTyp)); rCur = r; zCur = c; o.cDno = c; };
    if (o.pod) { dno(o.rp, Math.min(t.dolni, o.rp * 0.3, o.hp * 0.6)); b.push([o.rp, o.hp]); rCur = o.rp; zCur = o.hp; }
    if (o.hub) {
      if (!o.pod) dno(o.rn, Math.min(t.dolni, o.rn * 0.3, o.hn * 0.6));
      else if (o.rn > rCur + 0.01) {   // kužel 45° od podložky k náboji
        const dz = Math.min(o.rn - rCur, o.hn);
        if (o.rn - rCur > o.hn + 1e-6) o.chyby.push('podlozkaKuzel');
        b.push([rCur + dz, zCur + dz]);
      } else b.push([o.rn, zCur]);
      if (o.zG > zCur + 1e-6) b.push([b[b.length - 1][0], o.zG]);
      rCur = b[b.length - 1][0]; zCur = o.zG;
    }
    if (!hrib) {
      const Rob = o.Rob;
      if (!o.hub && !o.pod) { const c = Math.min(t.dolni, R * 0.3, t.vyska * 0.3); dno(Rob, c); }
      else if (o.kuzel) { b.push([Rob, zCur + (Rob - rCur)]); zCur += Rob - rCur; }
      else { const c = Math.min(t.dolni, t.vyska * 0.3, (Rob - rCur) * 0.8); b.push(...hranaDole(Rob, zCur, c, t.dolniTyp)); zCur += c; }
      o.zK = zCur;                                   // od této výšky má obálka plný poloměr
      o.H = t.vyska; o.Zr = o.zG + o.H; o.kv = t.vrch;
      o.ct = Math.max(0, Math.min(t.horni, R * 0.45, (o.Zr - o.zK) * 0.9));
      if (o.Zr - o.zK < 0.6) o.chyby.push('nizky');
      b.push(...hranaNahore(Rob, Math.max(o.Zr, o.zK + 0.6), o.ct, t.horniTyp));
      o.Ztop = Math.max(o.Zr, o.zK + 0.6) + o.kv;
      b.push([0, o.Ztop]);
    } else {
      const h = p.hrib;
      o.kv = 0; o.zk = zCur;
      if (h.tvar === 'koule') {
        o.zc = o.zk + (R * S2 - o.rn) + R * S2; o.Ztop = o.zc + R; o.Zr = o.zc;
        b.push([R * S2, o.zc - R * S2]);
        const n = Math.max(16, Math.ceil(R * 1.2));
        for (let i = 1; i <= n; i++) { const a = -Math.PI / 4 + 0.75 * Math.PI * i / n; b.push([R * Math.cos(a), o.zc + R * Math.sin(a)]); }
        b[b.length - 1] = [0, o.Ztop];
        o.zd = o.zc;
      } else {
        o.zr0 = o.zk + (R - o.rn); o.zr1 = o.zr0 + h.lem;
        o.hk = Math.max(0.5, t.vyska - h.lem); o.Ztop = o.zr1 + o.hk; o.Zr = o.zr1;
        b.push([R, o.zr0]); if (h.lem > 0.01) b.push([R, o.zr1]);
        const Rs = (R * R + o.hk * o.hk) / (2 * o.hk), zs = o.Ztop - Rs, a0 = Math.atan2(o.zr1 - zs, R), n = Math.max(12, Math.ceil(R * 0.9));
        for (let i = 1; i <= n; i++) { const a = a0 + (Math.PI / 2 - a0) * i / n; b.push([Rs * Math.cos(a), zs + Rs * Math.sin(a)]); }
        b[b.length - 1] = [0, o.Ztop];
        o.zd = h.lem >= 4 ? (o.zr0 + o.zr1) / 2 : o.zr1;
      }
      o.zK = hrib && h.tvar === 'koule' ? o.zc - R * S2 : o.zr0;
      o.ct = 0;
    }
    // vypustit téměř shodné sousední body
    o.profil = b.filter((q, i) => i === 0 || Math.hypot(q[0] - b[i - 1][0], q[1] - b[i - 1][1]) > 1e-4);
    o.poloha = polohaTisku(p, o);

    /* ---- obrys úchopu ---- */
    if (p.druh === 'hvezdice') {
      const hv = p.hvezdice, n = hv.laloku, phi = (1 - hv.pomer) * Math.PI / n;
      let h = Math.min(hv.hloubka, R * 0.9);
      // výřez = obal kruhu rv (dno) a bodů na obvodu ±phi; rv omezené, aby výřez nebyl širší než mezera
      const psi = rv => { const c = R - h + rv; if (c + rv <= R) return 0; const x = (R * R + c * c - rv * rv) / (2 * R * c); return Math.acos(Math.max(-1, Math.min(1, x))); };
      let rv = hv.zaobUvnitr;
      if (psi(rv) > phi) { let a = 0.05, z = rv; for (let i = 0; i < 40; i++) { const m = (a + z) / 2; if (psi(m) > phi) z = m; else a = m; } rv = a; }
      const c = R - h + rv;
      o.hv = { n, phi, h, rv, c, rvOrez: rv < hv.zaobUvnitr - 0.01 };
      o.hv.koren = 2 * c * Math.sin(Math.PI / n) - 2 * rv;                 // šířka laloku u kořene (mezi dny výřezů)
      o.hv.spicka = 2 * R * Math.sin(hv.pomer * Math.PI / n);              // šířka laloku na obvodu
      o.hv.zl = Math.max(0, Math.min(hv.zaobLaloku, Math.min(o.hv.spicka, o.hv.koren) * 0.45));   // kruh zaoblení musí projít krkem laloku
      o.rUchop = R - h;
      o.uhelVyrezu = 90 + 180 / n;
    } else if (p.druh === 'vroubek') {
      o.rUchop = R - p.vroubek.hloubka;
      o.uhelVyrezu = 0;
    } else if (p.druh === 'tulipan') {
      const tu = p.tulipan, n = tu.laloku, sn = Math.sin(Math.PI / n);
      const rl = tu.sirka * R * sn / (1 + sn), rc = tu.jadro * R;
      const tg = Math.tan(rad(tu.rozevreni));
      o.tu = { n, rl, rc, tg, zu: tu.zaobUvnitr };
      // laloky se k vrchu rozevírají: měřítko obrysu v z = 1 − (zs − z)·tg / R, plný průměr pod horní hranou (zs)
      o.tu.zs = o.Zr - o.ct;
      o.tu.meritko = z => Math.max(0.2, 1 - (o.tu.zs - z) * tg / R);
      o.rUchop = rc * o.tu.meritko(o.zG);
      o.uhelVyrezu = 90 + 180 / n;
    } else {
      o.rUchop = R;
      o.uhelVyrezu = 0;
      const h = p.hrib;
      if (h.prohlubni > 0) {
        const rd = h.prumerProhl / 2, dd = Math.min(h.hloubkaProhl, rd * 0.95);
        o.prohl = { n: h.prohlubni, rd, dd, z: o.zd, x: R + rd - dd, sirka: 2 * Math.sqrt(Math.max(0, 2 * rd * dd - dd * dd)) };
      }
      o.uhelVyrezu = h.prohlubni > 0 ? 90 + 180 / h.prohlubni : 0;
    }
    /** Nejmenší vzdálenost vnějšího obrysu od osy ve výšce z. */
    o.rObrys = z => {
      let r = polomerProfilu(o.profil, z);
      if (z >= o.zG - 1e-9 && p.druh !== 'hrib') {
        const ru = p.druh === 'tulipan' ? o.tu.rc * o.tu.meritko(z) : o.rUchop;
        r = Math.min(r, Math.max(ru, o.rb < R - 0.5 ? o.rb + 0.3 : 0));   // sloup náboje prochází úchopem
      }
      if (o.prohl && Math.abs(z - o.prohl.z) < o.prohl.sirka / 2) r = Math.min(r, o.R - o.prohl.dd);
      return r;
    };
    o.rObrysMin = (za, zb) => {
      let r = Infinity;
      const a = Math.max(o.cDno + 0.01, za), bz = Math.min(o.Ztop - 0.01, zb);
      for (let i = 0; i <= 24; i++) r = Math.min(r, o.rObrys(a + (bz - a) * i / 24));
      return r;
    };

    /* ---- miska nahoře ---- */
    const mi = p.miska;
    o.miska = mi.pouzit ? { r: mi.prumer / 2, h: mi.hloubka } : null;
    if (o.miska) { o.miska.zHorni = vyskaNad(o.profil, o.miska.r); o.miska.z0 = o.miska.zHorni - mi.hloubka; }

    /* ---- pouzdro ---- */
    pouzdro(p, o);
    return o;
  }

  /** Rozměry spojovacího prvku a poloha kapsy, otvorů a stropů. */
  function pouzdro(p, o) {
    const pz = p.pouzdro, V = p.vule, typ = pz.typ, vel = pz.velikost, Z = ZAVITY[vel];
    const k = { typ, vel, d: Z.d, P: Z.P, vlozeni: pz.vlozeni };
    o.kapsa = k;
    k.dS = Z.d + V.sroub;                                       // otvor pro dřík
    const zNad = r => (o.miska && r <= o.miska.r + 1e-9 ? o.miska.z0 : vyskaNad(o.profil, r));
    k.uhel = pz.vlozeni === 'bok' ? o.uhelVyrezu : 0;          // natočení šestihranu (plochy rovnoběžně se štěrbinou)
    if (typ === 'matice' || typ === 'hlava6') {
      const t = typ === 'matice' ? MATICE[vel] : HLAVY6[vel];
      k.s = pz.s > 0 ? pz.s : t.s; k.h = pz.m > 0 ? pz.m : (typ === 'matice' ? t.m : t.k);
      k.S = k.s + V.matice; k.E = k.S * 2 / Math.sqrt(3); k.Hk = k.h + V.matice; k.rK = k.E / 2; k.tvar = 'hex';
    } else if (typ === 'inbus' || typ === 'vrat') {
      const t = typ === 'inbus' ? INBUS[vel] : VRATY[vel];
      k.s = pz.s > 0 ? pz.s : t.dk; k.h = pz.m > 0 ? pz.m : t.k;
      k.D = k.s + V.matice; k.Hk = k.h + V.matice; k.rK = k.D / 2; k.tvar = 'kruh';
      if (typ === 'inbus') { k.sk = t.sk; k.t = t.t; }
      else { k.a = Z.d + V.matice; k.f = t.f + V.matice / 2; }
    } else if (typ === 'vlozka') {
      const t = VLOZKY[vel];
      k.Dv0 = pz.vlozkaD > 0 ? pz.vlozkaD : t.D; k.Lv0 = pz.vlozkaL > 0 ? pz.vlozkaL : t.L;
      k.D = k.Dv0 + V.vlozka; k.Lv = k.Lv0 + 1; k.rK = k.D / 2; k.tvar = 'kruh';
    } else {
      // tištěný vnitřní závit: nástroj = vnější závit s vůlí (hloubka profilu 0,6134 P jako u šroubu)
      k.rMaj = Z.d / 2 + V.zavit / 2; k.hT = 0.6134 * Z.P; k.rMin = k.rMaj - k.hT; k.rK = k.rMaj; k.tvar = 'zavit';
    }
    const Zt = o.Ztop, vl = pz.vlozeni, kryt = 1.2;
    k.otvory = [];   // {r | a, z0, z1, tvar, strop}
    k.stropy = [];   // {z, smer (+1 = otvor pokračuje nahoru), sirka, predchozi: 'kapsa'|'ctverec'}
    /** Otvor navazující na strop kapsy (smer +1 = nad kapsou, −1 = pod ní). */
    const otvor = (ot, smer, predchozi = 'kapsa') => {
      ot.tvar = ot.a ? 'ctverec' : 'kruh';
      ot.strop = { z: smer > 0 ? ot.z0 : ot.z1, smer, sirka: ot.a || 2 * ot.r, predchozi };
      k.otvory.push(ot); k.stropy.push(ot.strop);
    };
    if (k.tvar === 'hex' || ((typ === 'inbus' || typ === 'vrat'))) {
      if (vl === 'zespodu') {
        k.z0 = -1; k.dno = pz.odsazeni; k.z1 = pz.odsazeni + k.Hk; k.otvira = 'dole';
        const kon = pz.pruchozi ? Zt + 1 : Math.min(pz.hloubka, Zt - kryt);
        if (kon > k.z1 + 0.05) otvor({ r: k.dS / 2, z0: k.z1, z1: kon }, 1);
        k.konec = Math.max(kon, k.z1); k.pruchozi = pz.pruchozi;
      } else if (vl === 'shora') {
        k.zRef = zNad(k.rK); k.z1 = Zt + 1; k.z0 = k.zRef - pz.odsazeni - k.Hk; k.dno = k.z0; k.otvira = 'nahore';
        let zd = k.z0;
        if (typ === 'vrat') { otvor({ a: k.a, z0: k.z0 - k.f, z1: k.z0 }, -1); zd = k.z0 - k.f; }
        otvor({ r: k.dS / 2, z0: -1, z1: zd }, -1, typ === 'vrat' ? 'ctverec' : 'kapsa');
        k.pruchozi = true; k.konec = Zt + 1;
      } else {
        // bokem nebo pauzou: kapsa uvnitř, pod ní otvor ke dnu
        const zNahore = zNad(k.rK);
        let z0 = pz.odsazeni > 0 ? pz.odsazeni : Math.max(1.6, (zNahore - k.Hk) / 2);
        if (vl === 'pauza') {
          // horní plocha kapsy v tiskové poloze na hranici vrstvy, aby matice nevyčnívala nad vrstvu po pauze
          const v = p.tisk.vrstva;
          if (o.poloha === 'vrch') { const top = Math.ceil((Zt - z0) / v - 1e-6) * v; z0 = Zt - top; }
          else { const z1 = Math.ceil((z0 + k.Hk) / v - 1e-6) * v; z0 = z1 - k.Hk; }
        }
        k.z0 = z0; k.z1 = z0 + k.Hk; k.dno = z0; k.otvira = vl === 'bok' ? 'bok' : 'zadne';
        if (typ === 'vrat') otvor({ a: k.a, z0: k.z0 - k.f, z1: k.z0 }, -1);
        const zd = typ === 'vrat' ? k.z0 - k.f : k.z0;
        otvor({ r: k.dS / 2, z0: -1, z1: zd }, -1, typ === 'vrat' ? 'ctverec' : 'kapsa');
        if (typ === 'matice') {
          const kon = pz.pruchozi ? Zt + 1 : Math.min(pz.hloubka, Zt - kryt);
          if (kon > k.z1 + 0.05) otvor({ r: k.dS / 2, z0: k.z1, z1: kon }, 1);
          k.konec = Math.max(kon, k.z1); k.pruchozi = pz.pruchozi;
        } else { k.konec = k.z1; k.pruchozi = false; }
        if (vl === 'pauza') {
          // výška pauzy v tiskové poloze: vrstva, která kapsu poprvé zakryje
          const v = p.tisk.vrstva, zp = o.poloha === 'vrch' ? Zt - k.z0 : k.z1;
          k.pauza = { z: zp, vrstva: Math.round(zp / v) + 1 };
        }
      }
    } else if (typ === 'vlozka') {
      k.z0 = -1; k.dno = 0; k.z1 = k.Lv; k.otvira = 'dole';
      const kon = pz.pruchozi ? Zt + 1 : Math.min(pz.hloubka, Zt - kryt);
      if (kon > k.z1 + 0.05) otvor({ r: k.dS / 2, z0: k.z1, z1: kon }, 1);
      k.konec = Math.max(kon, k.z1); k.pruchozi = pz.pruchozi;
    } else {
      k.z0 = -1; k.dno = 0; k.z1 = pz.pruchozi ? Zt + 1 : Math.min(pz.hloubka, Zt - kryt); k.otvira = 'dole';
      k.Lz = Math.min(k.z1, Zt); k.konec = k.z1; k.pruchozi = pz.pruchozi;
    }
    // rozsah výšek, kde se měří stěna kolem kapsy (u kapsy shora po ústí, ne po vrchol klenby)
    k.stena = k.tvar === 'zavit' ? [0, Math.min(k.Lz, vyskaNad(o.profil, k.rMaj) - 1.5)] : k.otvira === 'dole' ? [Math.max(0, k.dno), k.z1] : k.otvira === 'nahore' ? [k.z0, k.zRef - 1.5] : [k.z0, k.z1];
    // stropy, které v tiskové poloze míří dolů, potřebují můstek (s pokračujícím otvorem)
    for (const s of k.stropy) {
      s.dolu = (s.smer > 0 && o.poloha === 'spodek') || (s.smer < 0 && o.poloha === 'vrch');
      s.mostek = s.dolu ? p.tisk.mostek : 'zadny';
    }
    // otvor nahoře (krytka ho zakryje)
    k.rNahore = k.otvira === 'nahore' ? k.rK : (k.konec >= Zt ? (k.tvar === 'zavit' ? k.rMaj : k.dS / 2) : 0);
    // krytka v misce, kolík do inbusu
    if (o.miska && p.miska.krytka) {
      const mi = o.miska;
      o.krytka = { r: mi.r - p.vule.krytka / 2, h: mi.h, z0: mi.z0 };
      if (typ === 'inbus' && pz.pojistka === 'kolik' && vl === 'shora') {
        const vrchHlavy = k.z0 + V.matice / 2 + k.h;
        o.krytka.kolik = { s: k.sk - p.vule.krytka, delka: mi.z0 - vrchHlavy + 0.6 * k.t, zKonec: vrchHlavy - 0.6 * k.t };
      }
    }
    // příčný otvor (stavěcí šroub / kolík napříč závitovou tyčí)
    if (p.pricny.pouzit) {
      let zp = p.pricny.vyska;
      if (!(zp > 0)) {
        // automaticky: uprostřed volného úseku tyče (mimo kapsu)
        if (k.tvar === 'zavit') zp = Math.min(k.Lz, o.Ztop) / 2;
        else if (typ === 'vlozka') zp = k.konec > k.Lv + 2 ? (k.Lv + Math.min(k.konec, Zt)) / 2 : k.Lv / 2;
        else if (vl === 'zespodu') zp = (k.z1 + Math.min(k.konec, Zt)) / 2;
        else zp = Math.max(0.5, (k.dno - (typ === 'vrat' ? k.f : 0))) / 2;
        const r = p.pricny.prumer / 2;
        zp = Math.max(r + 0.8, Math.min(zp, o.Ztop - 0.8 - 1.42 * r));
      }
      o.pricny = { r: p.pricny.prumer / 2, z: zp, uhel: o.uhelVyrezu + (pz.vlozeni === 'bok' ? 180 : 0) };
    }
  }

  /* ---------------- kontroly zadání ---------------- */
  /** → [{uroven: 'chyba'|'varovani'|'info', text, pole: [cesta], oprava?}] */
  function kontroly(p) {
    const H = [], o = odvozene(p), k = o.kapsa, R = o.R, t = p.telo, pz = p.pouzdro;
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    const nahoru = x => Math.ceil(x);

    /* tělo */
    if (o.hub && o.rn > R - 1) hl('chyba', `${p.druh === 'hrib' ? 'Krk' : 'Náboj'} Ø ${fmt(p.naboj.prumer)} je skoro stejně velký jako hlavice Ø ${fmt(t.prumer)}.`, 'naboj.prumer',
      { text: `Ø ${fmt(Math.floor(R))}`, pole: 'naboj.prumer', hodnota: Math.floor(R) });
    if (o.chyby.includes('podlozkaKuzel')) hl('chyba', `Náboj je nižší než kužel 45° od podložky k náboji (${fmt(o.rn - o.rp, 1)} mm).`, 'naboj.vyska',
      { text: `výška ${fmt(nahoru(o.rn - o.rp))} mm`, pole: 'naboj.vyska', hodnota: nahoru(o.rn - o.rp) });
    if (p.druh !== 'hrib') {
      if (o.chyby.includes('nizky') || o.Zr - o.zK < o.ct + 0.6) {
        const tr = o.kuzel ? 'kužel 45° pod úchopem' : 'spodní hrana';
        const nav = nahoru(o.zK - o.zG + Math.min(t.horni, R * 0.45) + 2);
        hl('chyba', `Úchop je nižší, než zabere ${tr} (${fmt(o.zK - o.zG, 1)} mm) a horní hrana.`, ['telo.vyska', 'telo.spodek'], { text: `výška ${fmt(nav)} mm`, pole: 'telo.vyska', hodnota: nav });
      }
      if (t.horni > o.ct + 0.01) hl('info', `Horní hrana omezena na ${fmt(o.ct, 2)} mm (nejvýš 45 % poloměru a výšky úchopu).`, 'telo.horni');
      if (o.kv > 0 && o.poloha === 'vrch') hl('varovani', 'Vrch s kuželem neleží na podložce – tiskněte dnem dolů.', 'tisk.poloha', { text: 'tisk dnem dolů', pole: 'tisk.poloha', hodnota: 'spodek' });
    }
    if (o.pod) {
      if (o.rp > R + 0.01) hl('chyba', 'Dosedací podložka je širší než hlavice.', 'podlozka.prumer', { text: `Ø ${fmt(Math.floor(2 * R - 2))}`, pole: 'podlozka.prumer', hodnota: Math.floor(2 * R - 2) });
      if (o.rp < k.rK + 1.2) hl('chyba', `Dosedací podložka Ø ${fmt(p.podlozka.prumer)} je užší než kapsa (Ø ${fmt(2 * k.rK, 1)}) – nezbyla by plocha.`, 'podlozka.prumer',
        { text: `Ø ${fmt(nahoru(2 * k.rK + 4))}`, pole: 'podlozka.prumer', hodnota: nahoru(2 * k.rK + 4) });
      if (o.hub && o.rp > o.rn + 0.5 && o.poloha === 'vrch') hl('varovani', 'Podložka širší než náboj visí při tisku vrchem dolů ve vzduchu.', 'podlozka.prumer');
    }

    /* úchop */
    if (p.druh === 'hvezdice') {
      const hv = o.hv, n = hv.n;
      if (p.hvezdice.hloubka > 0.6 * R) hl('chyba', `Výřezy ${fmt(p.hvezdice.hloubka)} mm jsou hlubší než 60 % poloměru – laloky by se ulomily.`, 'hvezdice.hloubka',
        { text: `hloubka ${fmt(0.4 * R)} mm`, pole: 'hvezdice.hloubka', hodnota: Math.round(4 * R) / 10 });
      if (hv.koren < 2) {
        const rvMax = Math.floor((hv.c * Math.sin(Math.PI / n) - 1.5) * 10) / 10;
        hl('chyba', `Výřezy se u kořene laloků skoro slévají (šířka ${fmt(hv.koren, 2)} mm) – laloky by se oddělily.`, ['hvezdice.zaobUvnitr', 'hvezdice.laloku'],
          rvMax > 0.5 ? { text: `zaoblení výřezu ${fmt(rvMax)} mm`, pole: 'hvezdice.zaobUvnitr', hodnota: rvMax } : undefined);
      } else if (hv.koren < 0.35 * Math.min(o.H, 20)) hl('varovani', `Lalok je u kořene úzký (${fmt(hv.koren, 1)} mm) – při velké síle se může ulomit (viz Mechanika).`, ['hvezdice.zaobUvnitr', 'hvezdice.hloubka']);
      if (hv.rvOrez) hl('info', `Zaoblení výřezu omezeno na ${fmt(hv.rv, 2)} mm, aby výřez nebyl širší než mezera mezi laloky.`, 'hvezdice.zaobUvnitr');
      if (hv.spicka < 3) hl('varovani', `Lalok na obvodu je jen ${fmt(hv.spicka, 1)} mm široký – zvětšete poměr laloku.`, 'hvezdice.pomer');
      if (p.hvezdice.zaobLaloku > hv.zl + 0.01) hl('info', `Zaoblení laloků omezeno na ${fmt(hv.zl, 2)} mm (necelá polovina šířky laloku).`, 'hvezdice.zaobLaloku');
    }
    if (p.druh === 'vroubek') {
      const v = p.vroubek, rozt = 2 * Math.PI * R / v.pocet;
      if (v.typ !== 'drazky' && 2 * v.hloubka > 0.9 * rozt) hl('varovani', `Vroubky splývají: šířka drážky ${fmt(2 * v.hloubka, 2)} mm, rozteč ${fmt(rozt, 2)} mm – uberte počet nebo hloubku.`, ['vroubek.pocet', 'vroubek.hloubka']);
      if (rozt < 1.2) hl('varovani', `Rozteč vroubků ${fmt(rozt, 2)} mm je pod možnostmi trysky 0,4 mm – vroubky se slijí.`, 'vroubek.pocet');
      if (v.typ === 'drazky' && rozt < 2.2 * v.hloubka + 0.8) hl('varovani', `Drážky se dotýkají (rozteč ${fmt(rozt, 2)} mm) – uberte počet.`, 'vroubek.pocet');
      if (v.hloubka > R * 0.25) hl('chyba', 'Vroubky jsou hlubší než čtvrtina poloměru.', 'vroubek.hloubka');
    }
    if (p.druh === 'tulipan') {
      const tu = o.tu;
      if (R - 2 * tu.rl > tu.rc - 0.5) hl('chyba', 'Laloky nedosáhnou na jádro – zvětšete šířku laloků nebo jádro.', ['tulipan.sirka', 'tulipan.jadro'],
        { text: 'jádro 0,6', pole: 'tulipan.jadro', hodnota: 0.6 });
      if (tu.rc * tu.meritko(o.zG) < (o.hub ? o.rn : k.rK + 1.6) - 0.01 && !o.hub) hl('varovani', 'Jádro tulipánu je u spodku užší než pouzdro.', 'tulipan.jadro');
      if (p.tulipan.rozevreni > 0 && o.poloha === 'spodek' && p.tulipan.rozevreni > p.tisk.uhel) hl('varovani', 'Rozevření laloků je při tisku dnem dolů převis.', 'tulipan.rozevreni');
    }
    if (p.druh === 'hrib') {
      if (p.hrib.tvar === 'koule' && o.rn > R * S2 - 0.5) hl('chyba', `Krk Ø ${fmt(p.naboj.prumer)} je na kouli Ø ${fmt(t.prumer)} moc široký – kužel 45° pod koulí potřebuje krk užší než ${fmt(2 * R * S2 - 1, 1)} mm.`, 'naboj.prumer',
        { text: `Ø ${fmt(Math.floor(R))}`, pole: 'naboj.prumer', hodnota: Math.floor(R) });
      if (p.hrib.tvar === 'dlan' && t.vyska <= p.hrib.lem + 0.5) hl('chyba', 'Výška hlavy musí být větší než lem.', ['telo.vyska', 'hrib.lem'],
        { text: `výška ${fmt(p.hrib.lem + 6)} mm`, pole: 'telo.vyska', hodnota: p.hrib.lem + 6 });
      if (o.prohl) {
        const pr = o.prohl;
        if (pr.dd > 0.29 * pr.rd + 1e-6) hl('varovani', `Prohlubně ${fmt(pr.dd, 1)} mm hluboké mají horní okraj převislý přes 45° – nejvýš ${fmt(0.29 * pr.rd, 1)} mm pro tisk bez podpor.`, 'hrib.hloubkaProhl',
          { text: `hloubka ${fmt(Math.floor(2.9 * pr.rd) / 10)} mm`, pole: 'hrib.hloubkaProhl', hodnota: Math.floor(2.9 * pr.rd) / 10 });
        if (pr.n * pr.sirka > 2 * Math.PI * R * 0.92) hl('varovani', 'Prohlubně se po obvodu překrývají – uberte počet nebo průměr.', ['hrib.prohlubni', 'hrib.prumerProhl']);
        if (pr.dd > R - Math.max(k.rK, o.rn) - 2) hl('chyba', 'Prohlubně jsou hlubší, než dovolí stěna.', 'hrib.hloubkaProhl');
      }
    }

    /* pouzdro */
    const jm = { matice: 'matice', hlava6: 'hlavy šroubu', inbus: 'hlavy šroubu', vrat: 'hlavy vratového šroubu', vlozka: 'vložky', zavit: 'závitu' }[k.typ];
    if (k.s && k.s < 1.2 * k.d) hl('chyba', `Vlastní rozměr ${jm} (${fmt(k.s, 2)} mm) je menší než závit ${k.vel} – zadejte skutečnou velikost, nebo 0 pro rozměr podle normy.`, 'pouzdro.s',
      { text: 'podle normy', pole: 'pouzdro.s', hodnota: 0 });
    const zA = k.stena[0], zB = Math.min(o.Ztop, k.stena[1]);
    const stena = o.rObrysMin(zA, zB) - k.rK;
    const kde = o.hub && zA < o.zG ? 'naboj.prumer' : 'telo.prumer';
    const nav = nahoru(2 * (k.rK + 2.4 + (kde === 'telo.prumer' ? R - o.rUchop : 0)));
    if (stena < 0.8) hl('chyba', `Stěna kolem ${jm} jen ${fmt(stena, 2)} mm (${k.tvar === 'hex' ? `rohy šestihranu ${fmt(k.E, 2)} mm` : `Ø ${fmt(2 * k.rK, 2)} mm`}).`, kde, { text: `Ø ${fmt(nav)}`, pole: kde, hodnota: nav });
    else if (stena < 2) hl('varovani', `Stěna kolem ${jm} ${fmt(stena, 2)} mm – doporučeno aspoň 2 mm (5 perimetrů).`, kde, { text: `Ø ${fmt(nav)}`, pole: kde, hodnota: nav });
    for (const ot of k.otvory) {
      const r = ot.tvar === 'ctverec' ? ot.a / Math.SQRT2 : ot.r, za = Math.max(0, ot.z0), zb = Math.min(ot.z1, vyskaNad(o.profil, r) - 1.5);
      if (zb - za < 0.2) continue;
      const st2 = o.rObrysMin(za, zb) - r;
      if (st2 < 0.8) {
        const kde2 = o.hub && za < o.zG ? 'naboj.prumer' : 'telo.prumer', nav2 = nahoru(2 * (r + 2.4 + (kde2 === 'telo.prumer' ? R - o.rUchop : 0)));
        hl('chyba', `Stěna kolem ${ot.tvar === 'ctverec' ? 'čtyřhranu' : 'otvoru dříku'} jen ${fmt(st2, 2)} mm.`, kde2, { text: `Ø ${fmt(nav2)}`, pole: kde2, hodnota: nav2 });
      }
    }
    if (k.otvira === 'dole' && k.z1 > o.Ztop - 1.2 && k.tvar !== 'zavit')
      hl('chyba', `Kapsa ${jm} (${fmt(k.z1, 1)} mm) je vyšší než hlavice – nad ní nezbývá materiál.`, ['pouzdro.odsazeni', 'telo.vyska']);
    if (k.otvira === 'nahore' && k.z0 < 1.6) hl('chyba', k.typ === 'matice' ? `Pod maticí zbývá jen ${fmt(k.z0, 2)} mm – dno ponese upínací sílu.` : `Pod hlavou šroubu zbývá jen ${fmt(k.z0, 2)} mm – dno ponese upínací sílu.`, ['pouzdro.odsazeni', 'telo.vyska'],
      pz.odsazeni > 0 ? { text: 'odsazení 0', pole: 'pouzdro.odsazeni', hodnota: 0 } : undefined);
    if ((k.otvira === 'bok' || k.otvira === 'zadne') && k.z0 < 1) hl('chyba', `Pod kapsou zbývá jen ${fmt(k.z0, 2)} mm.`, 'pouzdro.odsazeni', { text: 'odsazení 0 (auto)', pole: 'pouzdro.odsazeni', hodnota: 0 });
    if ((k.otvira === 'bok' || k.otvira === 'zadne') && k.z1 > vyskaNad(o.profil, k.rK) - 1.2 - (o.miska ? o.miska.h : 0)) hl('chyba', 'Nad kapsou nezbývá materiál – snižte odsazení nebo zvyšte hlavici.', ['pouzdro.odsazeni', 'telo.vyska']);
    if (k.otvira === 'nahore' && o.miska && o.miska.r < k.rK + 0.8) hl('chyba', `Miska Ø ${fmt(p.miska.prumer)} je užší než otvor ${jm} Ø ${fmt(2 * k.rK, 1)} – krytka by neměla o co se opřít.`, 'miska.prumer',
      { text: `Ø ${fmt(nahoru(2 * k.rK + 3))}`, pole: 'miska.prumer', hodnota: nahoru(2 * k.rK + 3) });
    if (k.typ === 'vrat' && k.z0 - k.f < 1.2) hl('chyba', 'Čtyřhran vratového šroubu je delší, než dovolí výška pod hlavou.', ['telo.vyska', 'naboj.vyska']);
    if (k.typ === 'inbus' && pz.pojistka === 'zadna') hl('info', 'Válcová hlava se v kulaté kapse protočí – zvolte drtivá žebra, kolík v krytce, nebo hlavu zalepte.', 'pouzdro.pojistka',
      { text: 'drtivá žebra', pole: 'pouzdro.pojistka', hodnota: 'zebra' });
    if (k.typ === 'inbus' && pz.pojistka === 'kolik' && !o.krytka?.kolik) hl('chyba', 'Kolík proti protočení je na krytce – zapněte misku s krytkou (vložení shora).', ['miska.krytka', 'pouzdro.pojistka'],
      { text: 'miska s krytkou', zmeny: { 'miska.pouzit': true, 'miska.krytka': true, 'miska.prumer': nahoru(2 * k.rK + 4) } });
    if (o.krytka && o.krytka.kolik && o.krytka.kolik.delka > 25) hl('varovani', `Kolík krytky je dlouhý ${fmt(o.krytka.kolik.delka, 1)} mm – snižte odsazení hlavy.`, 'pouzdro.odsazeni');
    if (k.typ === 'zavit') {
      if (k.d < 6) hl('varovani', `Tištěný závit ${k.vel} je jemný a málo pevný – spolehlivější je zatavovací vložka nebo matice.`, 'pouzdro.typ', { text: 'zatavovací vložka', pole: 'pouzdro.typ', hodnota: 'vlozka' });
      if (k.Lz < 1.5 * k.d) hl('varovani', `Závit je krátký (${fmt(k.Lz, 1)} mm) – doporučeno aspoň 1,5 × d = ${fmt(1.5 * k.d, 1)} mm.`, ['pouzdro.hloubka', 'pouzdro.pruchozi']);
      hl('info', `Tištěný závit ${k.vel} × ${fmt(k.P, 2)} s vůlí ${fmt(p.vule.zavit, 2)} mm na průměru – boky závitu (30°) se tisknou bez podpor; ověřte kalibračním vzorkem.`, 'vule.zavit');
    }
    if (k.typ === 'vlozka') {
      hl('info', `Vložka ${k.vel}: otvor Ø ${fmt(k.D, 2)} × ${fmt(k.Lv, 1)} mm (typické – ověřte podle výrobce vložky), zatavte páječkou s hrotem na vložky.`, 'pouzdro.vlozkaD');
      if (stena < 2.5 && stena >= 0.8) hl('varovani', `Stěna kolem vložky ${fmt(stena, 2)} mm – roztavený plast potřebuje aspoň 2,5 mm.`, kde, { text: `Ø ${fmt(nav + 2)}`, pole: kde, hodnota: nav + 2 });
    }
    if (k.otvira === 'dole' && k.pruchozi === false && k.konec > o.Ztop - 1.2 - 1e-6 && k.tvar !== 'zavit') hl('info', 'Otvor pro šroub je omezen tak, aby nahoře zůstalo 1,2 mm.', 'pouzdro.hloubka');
    if (!k.pruchozi && k.otvira === 'dole' && pz.hloubka <= k.z1 && k.tvar !== 'zavit') hl('info', 'Šroub skončí v kapse – otvor nad ní se nevytvoří.', 'pouzdro.hloubka');
    for (const s of k.stropy) {
      if (s.mostek === 'zadny' && s.dolu) hl('varovani', `Strop kapsy ve výšce ${fmt(s.z, 1)} mm s otvorem visí při tisku ve vzduchu – zapněte můstkovou vrstvu.`, 'tisk.mostek',
        { text: 'můstková vrstva', pole: 'tisk.mostek', hodnota: 'mustkova' });
    }
    if (k.stropy.some(s => s.dolu && s.mostek === 'mustkova')) hl('info', `Můstková vrstva: 2 × ${fmt(p.tisk.vrstva, 2)} mm nad kapsou (štěrbina a čtverec) – strop se tiskne bez podpor.`, 'tisk.vrstva');
    if (k.stropy.some(s => s.dolu && s.mostek === 'obetovana')) hl('info', `Obětovaná vrstva ${fmt(p.tisk.vrstva, 2)} mm zakryje otvor nad kapsou – po tisku ji propíchněte vrtákem Ø ${fmt(k.d)}.`, 'tisk.mostek');
    if (k.pauza) hl('info', `Pauza tisku ve výšce ${fmt(k.pauza.z, 2)} mm (před vrstvou č. ${k.pauza.vrstva} při vrstvě ${fmt(p.tisk.vrstva, 2)} mm a stejné první vrstvě) – vložte ${k.typ === 'matice' ? 'matici' : 'šroub hlavou'} a pokračujte.`, 'tisk.vrstva');
    if (k.otvira === 'bok') hl('info', `Matice se zasune do štěrbiny z boku ${p.druh === 'hvezdice' || p.druh === 'tulipan' ? '(ve výřezu mezi laloky)' : ''}; strop štěrbiny se přemostí.`, 'pouzdro.vlozeni');
    if (k.rNahore > 0 && !o.krytka && p.druh !== 'hrib') hl('info', 'Otvor nahoře zůstane vidět – miska s krytkou ho zakryje.', 'miska.krytka',
      { text: 'miska s krytkou', zmeny: { 'miska.pouzit': true, 'miska.krytka': true, 'miska.prumer': nahoru(Math.max(2 * k.rNahore + 4, p.miska.prumer)) } });

    /* miska a krytka */
    if (o.miska) {
      const m = o.miska;
      if (m.r > R - (p.druh === 'hrib' ? 2 : o.ct + 1.5)) hl('chyba', `Miska Ø ${fmt(p.miska.prumer)} je skoro široká jako vrch hlavice.`, 'miska.prumer',
        { text: `Ø ${fmt(Math.floor(2 * (R - o.ct - 3)))}`, pole: 'miska.prumer', hodnota: Math.floor(2 * (R - o.ct - 3)) });
      const podMiskou = k.otvira === 'nahore' || k.konec >= o.Ztop ? Infinity : m.z0 - (k.otvira === 'dole' ? Math.max(k.z1, k.konec) : k.z1);
      if (podMiskou < 1.2) hl('chyba', `Pod miskou zbývá jen ${fmt(podMiskou, 2)} mm nad kapsou.`, ['miska.hloubka', 'pouzdro.hloubka']);
      if (k.rNahore > 0 && k.otvira !== 'nahore' && m.r < k.rNahore + 0.8) hl('chyba', 'Miska je užší než otvor nahoře.', 'miska.prumer');
      if (p.miska.krytka && m.h < 1) hl('varovani', 'Krytka tenčí než 1 mm se snadno zlomí.', 'miska.hloubka');
      if (p.druh === 'hrib' && p.hrib.tvar === 'koule') hl('info', 'Miska na kouli: okraj misky je šikmý, krytka zůstane rovná.', 'miska.pouzit');
    }
    if (o.krytka && o.poloha === 'vrch') hl('info', 'Při tisku vrchem dolů je dno misky strop (most) – tiskárna ho přemostí.', 'tisk.poloha');

    /* příčný otvor */
    if (o.pricny) {
      const q = o.pricny, rr = q.r;
      if (q.z - rr < 0.8 || q.z + rr * 1.42 > o.Ztop - 0.8) hl('chyba', 'Příčný otvor leží mimo hlavici.', 'pricny.vyska');
      const vKapse = k.tvar !== 'zavit' && k.typ !== 'vlozka' && q.z + rr > (k.otvira === 'dole' ? k.dno : k.z0) - 0.4 && q.z - rr < k.z1 + 0.4 && k.otvira !== 'nahore'
        || (k.otvira === 'nahore' && q.z + rr > k.z0 - (k.typ === 'vrat' ? k.f : 0) - 0.4);
      if (vKapse) hl('chyba', `Příčný otvor ve výšce ${fmt(q.z, 1)} mm narazí do kapsy ${jm} – posuňte ho nebo nechte automaticky.`, 'pricny.vyska', { text: 'výška automaticky', pole: 'pricny.vyska', hodnota: 0 });
      if (k.typ === 'vlozka' && q.z - rr < k.Lv && q.z + rr > 0) hl('varovani', 'Příčný otvor prochází vložkou – vložku by poškodil.', 'pricny.vyska', { text: 'výška automaticky', pole: 'pricny.vyska', hodnota: 0 });
      hl('info', `Příčný otvor Ø ${fmt(2 * rr, 1)} ve výšce ${fmt(q.z, 1)} mm – pro závitořezný stavěcí šroub ${fmt(2 * rr + 0.5, 1)}–${fmt(2 * rr + 0.8, 1)} mm nebo kolík; ${p.diry === 'kruh' ? 'kruhový (strop převisá)' : 'kapkovitý (tisk bez podpor)'}.`, 'pricny.prumer');
      if (p.diry === 'kruh') hl('info', 'Kruhové vodorovné díry mají převislý strop – tiskněte s podporami nebo zvolte kapku.', null, { text: 'díry jako kapka', pole: 'diry', hodnota: 'kapka' });
    }

    /* tisk */
    if (o.poloha === 'vrch' && p.druh !== 'hrib' && o.ct > 0.8 && t.horniTyp === 'zaobleni')
      hl('varovani', `Zaoblená horní hrana ${fmt(o.ct, 1)} mm leží na podložce – první vrstvy pod ní visí. Sražení 45° se tiskne čistě.`, 'telo.horniTyp',
        { text: 'sražení 45°', pole: 'telo.horniTyp', hodnota: 'srazeni' });
    if (o.poloha === 'spodek' && t.dolniTyp === 'zaobleni' && t.dolni > 0.8)
      hl('varovani', `Zaoblená spodní hrana leží na podložce – první vrstvy pod ní visí. Sražení 45° se tiskne čistě.`, 'telo.dolniTyp', { text: 'sražení 45°', pole: 'telo.dolniTyp', hodnota: 'srazeni' });
    if (o.poloha === 'vrch' && o.kuzel) hl('info', 'Kužel pod úchopem je při tisku vrchem dolů zbytečný – stačí rovný spodek (nižší hlavice).', 'telo.spodek');
    if (o.poloha === 'spodek' && !o.kuzel && (o.hub || o.pod) && p.druh !== 'hrib')
      hl('varovani', 'Úchop přečnívá přes náboj a při tisku dnem dolů visí ve vzduchu – zvolte kužel 45° pod úchopem, nebo tisk vrchem dolů.', 'telo.spodek',
        { text: 'kužel 45°', pole: 'telo.spodek', hodnota: 'kuzel' });
    return H;
  }

  /* ---------------- stavba přes manifold ---------------- */
  const segmenty = r => Math.max(24, Math.min(160, Math.ceil(2 * Math.PI * r / 0.35 / 4) * 4));

  /** Postaví díly. w = inicializovaný manifold; volby.kalibrace = i kalibrační vzorek, volby.obrysy = obrysy pro výkres.
      → {dily: [{jmeno, nazev, poz, idx, objem, barva, otocit, teles}], kontext: [...], sestava: [...], kalibrace: [...], obrysy, o, cas} */
  function postav(w, p, volby = {}) {
    const t0 = Date.now();
    const o = odvozene(p), k = o.kapsa;
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const kruh = (r, x = 0, y = 0, n) => kk(kk(CS.circle(r, n || segmenty(r))).translate([x, y]));
    const kruhDira = (r, x = 0, y = 0) => { const n = segmenty(r); return kk(kk(CS.circle(r / Math.cos(Math.PI / n), n)).translate([x, y])); };
    const obdelnik = (x0, y0, x1, y1) => kk(kk(CS.square([x1 - x0, y1 - y0])).translate([x0, y0]));
    const poly = body => kk(new CS([body], 'NonZero'));
    const vysun = (cs, za, zb) => kk(kk(cs.extrude(Math.abs(zb - za))).translate([0, 0, Math.min(za, zb)]));
    const otoc = (profil, r) => kk(poly(profil).revolve(segmenty(r)));
    const rotZ = (cs, uhel) => kk(cs.rotate(uhel));
    const R = o.R;

    try {
      /* ---- tělo: obálka (rotace profilu) ∩ (vysunutý obrys úchopu ∪ válec pod úchopem) ---- */
      let telo = otoc(o.profil, R);
      const zA = o.zG - 0.02, zB = o.Ztop + 0.01;
      let hranol = null;
      if (p.druh === 'hvezdice') {
        const hv = o.hv, n = hv.n, ph = hv.phi, Rv = R + 3;
        const vyrez = kk(CS.hull([kruh(hv.rv, hv.c, 0), poly([[R * Math.cos(ph), -R * Math.sin(ph)], [Rv * Math.cos(ph), -Rv * Math.sin(ph)], [Rv * Math.cos(ph), Rv * Math.sin(ph)], [R * Math.cos(ph), R * Math.sin(ph)]])]));
        const vyrezy = [];
        for (let i = 0; i < n; i++) vyrezy.push(rotZ(vyrez, o.uhelVyrezu + 360 * i / n));
        let cs = kk(kruh(R).subtract(kk(CS.union(vyrezy))));
        if (hv.zl > 0.05) cs = kk(kk(cs.offset(-hv.zl, 'Round', 2, segmenty(hv.zl))).offset(hv.zl, 'Round', 2, segmenty(hv.zl)));
        hranol = vysun(cs, zA, zB);
      } else if (p.druh === 'vroubek') {
        const v = p.vroubek, n = v.pocet, h = v.hloubka, Rz = R;
        let cs;
        if (v.typ === 'drazky') {
          const rf = Math.max(h, 0.3 * 2 * Math.PI * Rz / n), d = kruh(rf, Rz + rf - h, 0, 32);
          const rr = []; for (let i = 0; i < n; i++) rr.push(rotZ(d, 360 * i / n));
          cs = kk(kruh(Rz + 1).subtract(kk(CS.union(rr))));
        } else {
          const z = poly([[Rz - h, 0], [Rz + 2, h + 2], [Rz + 2, -(h + 2)]]);
          const rr = []; for (let i = 0; i < n; i++) rr.push(rotZ(z, 360 * i / n));
          cs = kk(kruh(Rz + 1).subtract(kk(CS.union(rr))));
        }
        const L = zB - zA;
        if (v.typ === 'sikmy' || v.typ === 'krizovy') {
          const tw = L * Math.tan(rad(v.uhel)) / Rz * 180 / Math.PI, dil = Math.max(4, Math.ceil(Math.abs(tw) / 2));
          const a = kk(kk(cs.extrude(L, dil, tw)).translate([0, 0, zA]));
          hranol = v.typ === 'sikmy' ? a : kk(a.intersect(kk(kk(cs.extrude(L, dil, -tw)).translate([0, 0, zA]))));
        } else hranol = vysun(cs, zA, zB);
      } else if (p.druh === 'tulipan') {
        const tu = o.tu, n = tu.n, kr = [kruh(tu.rc)];
        for (let i = 0; i < n; i++) { const a = rad(90 + 360 * i / n); kr.push(kruh(tu.rl, (R - tu.rl) * Math.cos(a), (R - tu.rl) * Math.sin(a))); }
        let cs = kk(CS.union(kr));
        if (tu.zu > 0.05) cs = kk(kk(cs.offset(tu.zu, 'Round', 2, segmenty(tu.zu))).offset(-tu.zu, 'Round', 2, segmenty(tu.zu)));
        const fA = tu.meritko(zA), fB = 1 + (zB - tu.zs) * tu.tg / R;
        cs = kk(cs.scale([fA, fA]));
        hranol = kk(kk(cs.extrude(zB - zA, tu.tg > 0 ? 8 : 0, 0, [fB / fA, fB / fA])).translate([0, 0, zA]));
      }
      if (hranol) {
        // pod úchopem nic neořezávat; sloup náboje (+0,3) projde úchopem – výřezy nezasáhnou do náboje.
        // Žádná plocha nesmí ležet v rovině spodku úchopu (z = zG) – shodné plochy dávají v booleanech třísky.
        const casti = [hranol, vysun(kruh(R + 3), -1, o.zG - 0.01)];
        if (o.rb < R - 0.5) casti.push(vysun(kruh(o.rb + 0.3), o.zG - 0.02, o.Ztop + 0.02));
        telo = kk(telo.intersect(kk(M.union(casti))));
      }
      const odebrat = [];
      if (o.prohl) {
        const pr = o.prohl;
        for (let i = 0; i < pr.n; i++) { const a = rad(o.uhelVyrezu + 360 * i / pr.n); odebrat.push(kk(kk(M.sphere(pr.rd, segmenty(pr.rd))).translate([pr.x * Math.cos(a), pr.x * Math.sin(a), pr.z]))); }
      }

      /* ---- pouzdro ---- */
      const V = p.vule, vr = p.tisk.vrstva;
      const tvarKapsy = () => {
        if (k.tvar === 'hex') return rotZ(kk(CS.circle(k.E / 2, 6)), k.uhel);
        let c = kruhDira(k.D / 2);
        if (k.typ === 'inbus' && p.pouzdro.pojistka === 'zebra') {
          const rr = 0.6, pr = 0.35, z = [];
          for (let i = 0; i < 6; i++) { const a = rad(30 + 60 * i), x = k.D / 2 + rr - pr; z.push(kruh(rr, x * Math.cos(a), x * Math.sin(a), 16)); }
          c = kk(c.subtract(kk(CS.union(z))));
        }
        return c;
      };
      if (k.tvar === 'zavit') {
        const L = k.z1 + 1;
        const nz = Math.max(48, Math.min(120, Math.ceil(2 * Math.PI * k.rMaj / 0.9 / 4) * 4));
        odebrat.push(kk(ZG.zavitovaTyc(w, kk, { p: k.P, h: k.hT, bok: 30, rMaj: k.rMaj }, L, nz, null).translate([0, 0, -1])));
        // náběh závitu – kužel 45° u ústí (a nahoře u průchozího)
        // kužel přesně 45° – u ústí na podložce je to právě ještě přípustný převis
        const c = Math.min(k.hT + 0.6, 1.4), e = c + 1 + 0.5 * k.hT;
        odebrat.push(otoc([[0, -1], [k.rMaj + c + 1, -1], [k.rMaj - 0.5 * k.hT, -1 + e], [0, -1 + e]], k.rMaj + 2));
        if (k.pruchozi) { const zt = o.Ztop; odebrat.push(otoc([[0, zt + 1 - e], [k.rMaj - 0.5 * k.hT, zt + 1 - e], [k.rMaj + c + 1, zt + 1], [0, zt + 1]], k.rMaj + 2)); }
      } else {
        odebrat.push(vysun(tvarKapsy(), k.z0, k.z1));
        if (k.otvira === 'bok') {
          const sl = obdelnik(0, -k.S / 2, R + 4, k.S / 2);
          odebrat.push(vysun(rotZ(sl, k.uhel), k.z0, k.z1));
        }
        // otvory navazující na kapsu, s můstkovou / obětovanou vrstvou na stropech mířících při tisku dolů
        for (const ot of k.otvory) {
          const s = ot.strop, sm = s.smer, z = s.z;
          const cs = ot.tvar === 'ctverec' ? obdelnik(-ot.a / 2, -ot.a / 2, ot.a / 2, ot.a / 2) : kruhDira(ot.r);
          let z0 = ot.z0, z1 = ot.z1;
          if (s.mostek === 'obetovana') { if (sm > 0) z0 = z + vr; else z1 = z - vr; }
          else if (s.mostek === 'mustkova') {
            // 1. vrstva: štěrbina šířky otvoru přes celou předchozí kapsu, 2. vrstva: čtverec, pak otvor
            const predchozi = s.predchozi === 'ctverec' ? obdelnik(-k.a / 2, -k.a / 2, k.a / 2, k.a / 2) : tvarKapsy();
            const w2 = s.sirka / 2, big = 2 * R + 10;
            const sterbina = kk(predchozi.intersect(obdelnik(-big, -w2, big, w2)));
            odebrat.push(vysun(sterbina, z - sm * 0.01, z + sm * vr));
            if (ot.tvar === 'ctverec') { if (sm > 0) z0 = z + vr - 0.01; else z1 = z - vr + 0.01; }
            else {
              odebrat.push(vysun(obdelnik(-w2, -w2, w2, w2), z + sm * (vr - 0.01), z + sm * 2 * vr));
              if (sm > 0) z0 = z + 2 * vr - 0.01; else z1 = z - 2 * vr + 0.01;
            }
          } else { if (sm > 0) z0 -= 0.01; else z1 += 0.01; }
          if (z1 - z0 > 0.02) odebrat.push(vysun(cs, z0, z1));
        }
      }
      if (o.miska) odebrat.push(vysun(kruhDira(o.miska.r), o.miska.z0, o.Ztop + 1));
      if (o.pricny) {
        const q = o.pricny, nahoru = o.poloha !== 'vrch';
        let b = G.obrysDiry(q.r, Math.max(16, segmenty(q.r)), p.diry !== 'kruh');
        if (!nahoru) b = b.map(([x, y]) => [x, -y]).reverse();   // špička kapky nahoru v tiskové poloze
        const d = kk(kk(poly(b).extrude(R + 4)).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, q.z, 1]));
        odebrat.push(kk(d.rotate([0, 0, q.uhel])));
      }
      if (odebrat.length) telo = kk(M.difference([telo, ...odebrat]));

      const nazevHl = (p.nazev || 'Hlavice').trim() || 'Hlavice';
      const dily = [sit(kk, telo, 'hlavice', nazevHl, '#4F86D9', o.poloha === 'vrch')];
      let krytkaM = null;
      if (o.krytka) {
        const kr = o.krytka, c = Math.min(0.4, kr.h / 3);
        krytkaM = otoc([[0, 0], [kr.r, 0], [kr.r, kr.h - c], [kr.r - c, kr.h], [0, kr.h]], kr.r);
        if (kr.kolik && kr.kolik.delka > 0.3) {
          const E = kr.kolik.s * 2 / Math.sqrt(3);
          krytkaM = kk(krytkaM.add(vysun(kk(CS.circle(E / 2, 6)), -kr.kolik.delka, 0.01)));
        }
        dily.push(sit(kk, krytkaM, 'krytka', 'Krytka', '#E0A040', true));
      }

      /* ---- sestava a kontext (spojovací prvek – jen náhled) ---- */
      const presun = (d, dz) => { const P = new Float32Array(d.poz); for (let i = 2; i < P.length; i += 3) P[i] += dz; return Object.assign({}, d, { poz: P }); };
      const sestava = [dily[0]];
      if (o.krytka) sestava.push(presun(dily[1], o.krytka.z0));
      const kontext = [];
      const ctx = (m, jmeno, nazev) => { const d = sit(kk, m, jmeno, nazev, '#9AA3AD', false); d.kontext = true; kontext.push(d); };
      const valec = (r, z0, z1, n = 48) => vysun(kruh(r, 0, 0, n), z0, z1);
      const tyc = (z0, z1) => valec(k.d / 2 - 0.05, z0, z1, 32);
      if (k.typ === 'matice') {
        const zN = (k.otvira === 'dole' ? k.dno : k.z0) + V.matice / 2;
        const E = k.s * 2 / Math.sqrt(3);
        const mat = kk(vysun(rotZ(kk(CS.circle(E / 2, 6)), k.uhel), zN, zN + k.h).subtract(valec(k.d / 2, zN - 1, zN + k.h + 1, 32)));
        ctx(mat, 'matice', `Matice ${k.vel}`);
        const ob = k.stropy.find(x => x.smer > 0 && x.mostek === 'obetovana');   // obětovanou vrstvu tyč neprorazí
        ctx(tyc(-14, ob ? ob.z - 0.05 : Math.min(k.konec, o.Ztop) - 0.6), 'tyc', `Závitová tyč ${k.vel}`);
      } else if (k.typ === 'hlava6' || k.typ === 'inbus' || k.typ === 'vrat') {
        const zH = k.z0 + V.matice / 2;
        let hl;
        if (k.typ === 'hlava6') hl = vysun(kk(CS.circle(k.s / Math.sqrt(3), 6)), zH, zH + k.h);
        else if (k.typ === 'inbus') {
          const rr = p.pouzdro.pojistka === 'zebra' ? k.s / 2 - 0.4 : k.s / 2;
          hl = kk(valec(rr, zH, zH + k.h).subtract(vysun(kk(CS.circle(k.sk / Math.sqrt(3), 6)), zH + k.h - k.t, zH + k.h + 1)));
        } else hl = kk(otoc([[0, zH], [k.s / 2 - 0.05, zH], [k.s / 2 - 0.05, zH + 0.6], [0, zH + k.h]], k.s / 2).add(vysun(obdelnik(-k.d / 2 + 0.03, -k.d / 2 + 0.03, k.d / 2 - 0.03, k.d / 2 - 0.03), zH - k.f + V.matice / 2, zH + 0.01)));
        ctx(kk(hl.add(tyc(-16, zH + 0.01))), 'sroub', `Šroub ${k.vel}`);
      } else if (k.typ === 'vlozka') {
        ctx(kk(valec(k.D / 2 - 0.05, 0.01, k.Lv0).subtract(valec(k.d / 2, -1, k.Lv0 + 1, 32))), 'vlozka', `Vložka ${k.vel}`);
        ctx(tyc(-14, Math.min(k.Lv0, k.konec) - 0.3), 'sroub', `Šroub ${k.vel}`);
      } else ctx(valec(k.rMin - 0.1, -14, k.Lz - 0.6, 32), 'tyc', `Závitová tyč ${k.vel}`);

      /* ---- kalibrační vzorek ---- */
      const kalibrace = volby.kalibrace ? [kalibracniVzorek()] : [];
      function kalibracniVzorek() {
        const krok = p.tisk.krokKalibrace, n = 5;
        const zak = k.tvar === 'hex' ? V.matice : k.typ === 'vlozka' ? V.vlozka : k.tvar === 'zavit' ? V.zavit : V.matice;
        const jmen = k.tvar === 'hex' ? k.s : k.typ === 'vlozka' ? k.Dv0 : k.tvar === 'zavit' ? k.d : k.typ === 'vrat' ? k.d : k.s;
        const vule = Array.from({ length: n }, (_, i) => Math.round((zak + (i - 2) * krok) * 1000) / 1000);
        const rozm = vule.map(v => (k.tvar === 'zavit' ? k.d / 2 + Math.max(0, v) / 2 : (jmen + v) / 2 * (k.tvar === 'hex' ? 2 / Math.sqrt(3) : k.typ === 'vrat' ? Math.SQRT2 : 1)));
        const roztec = Math.max(...rozm) * 2 + 4;
        const hl = k.tvar === 'zavit' ? Math.max(6, 1.2 * k.d) : k.typ === 'vlozka' ? k.Lv : (k.typ === 'vrat' ? k.f : k.Hk);
        const hs = k.tvar === 'zavit' ? hl : hl + 1.6, sirka = roztec, delka = n * roztec + 2;
        let pas = kk(M.cube([delka, sirka, hs]).translate([-delka / 2, -sirka / 2, 0]));
        const ven = [], stredy = [];
        for (let i = 0; i < n; i++) {
          const x = -delka / 2 + 1 + roztec * (i + 0.5);
          stredy.push([x, 0]);
          if (k.tvar === 'zavit') {
            const nz = Math.max(48, Math.min(120, Math.ceil(2 * Math.PI * k.d / 2 / 0.9 / 4) * 4));
            ven.push(kk(ZG.zavitovaTyc(w, kk, { p: k.P, h: k.hT, bok: 30, rMaj: k.d / 2 + Math.max(0, vule[i]) / 2 }, hs + 2, nz, null).translate([x, 0, -1])));
          } else {
            let cs;
            if (k.tvar === 'hex') cs = kk(kk(CS.circle(rozm[i], 6)).translate([x, 0]));
            else if (k.typ === 'vrat') { const a = jmen + vule[i]; cs = obdelnik(x - a / 2, -a / 2, x + a / 2, a / 2); }
            else cs = kruhDira((jmen + vule[i]) / 2, x, 0);
            ven.push(vysun(cs, hs - hl, hs + 1));
            ven.push(vysun(kruhDira(Math.min(k.dS, (jmen + vule[i]) * 0.8) / 2, x, 0), -1, hs - hl + 0.01));
          }
          // značka: i + 1 zářezů na přední hraně
          for (let j = 0; j <= i; j++) ven.push(vysun(poly([[x + (j - i / 2) * 1.6 - 0.5, -sirka / 2 - 0.1], [x + (j - i / 2) * 1.6 + 0.5, -sirka / 2 - 0.1], [x + (j - i / 2) * 1.6, -sirka / 2 + 0.8]]), -1, hs + 1));
        }
        pas = kk(M.difference([pas, ...ven]));
        const d = sit(kk, pas, 'kalibrace', `Kalibrační vzorek – ${NAZVY.pouzdro[k.typ]}`, '#2EAD5B', false);
        return Object.assign(d, { vule, stredy, jmen, rozm, hloubka: hl });
      }

      /* ---- obrysy pro výkres: řez rovinou štěrbiny / XZ, půdorys ---- */
      let obrysy = null;
      if (volby.obrysy) {
        const natoc = kk(telo.rotate([0, 0, -(k.otvira === 'bok' ? k.uhel : o.pricny ? o.pricny.uhel : 0)]));
        const rez = kk(kk(natoc.rotate([-90, 0, 0])).slice(0)).toPolygons();
        const pudorys = kk(telo.project()).toPolygons();
        const ks = krytkaM ? kk(kk(krytkaM.translate([0, 0, o.krytka.z0])).rotate([-90, 0, 0])).slice(0).toPolygons() : [];
        obrysy = { rez, pudorys, krytka: ks, uhelRezu: k.otvira === 'bok' ? k.uhel : o.pricny ? o.pricny.uhel : 0 };
      }
      return { dily, sestava: sestava.concat(kontext), kontext, kalibrace, obrysy, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Manifold → síť pro náhled a export (svaření shodných vrcholů ve float32, kontrola těles). */
  function sit(kk, m0, jmeno, nazev, barva, otocit) {
    const m = kk(m0.simplify(1e-3));
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
    // tělesa = komponenty s kladným objemem (uzavřená dutina – zachycená kapsa za obětovanou vrstvou – je jen vnitřní plocha)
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
    return { jmeno, nazev, poz, idx: ix, objem: m.volume(), barva, otocit, teles };
  }

  /* ---------------- tisk a rozbor převisů ---------------- */
  /** Převisy dílů v tiskové poloze; boky tištěného závitu (30° k vodorovné) se nepočítají – tisknou se běžně dobře. */
  function rozborDilu(p, model) {
    const o = model.o, k = o.kapsa, out = [];
    for (const d of model.dily.concat(model.kalibrace)) {
      const P = new Float32Array(d.poz.length);
      for (let i = 0; i < P.length; i += 3) { P[i] = d.poz[i]; P[i + 1] = d.otocit ? -d.poz[i + 1] : d.poz[i + 1]; P[i + 2] = d.otocit ? -d.poz[i + 2] : d.poz[i + 2]; }
      const T = G.tridyPrevisu(P, d.idx, p.tisk.uhel), I = d.idx;
      const zavit = k.tvar === 'zavit' ? (d.jmeno === 'hlavice' ? [[0, 0]] : d.jmeno === 'kalibrace' ? d.stredy : []) : [];
      const rZ = k.tvar === 'zavit' ? k.rMaj + 0.6 : 0;
      let previs = 0, most = 0;
      for (let t = 0; t < T.length; t++) {
        if (T[t] !== 1 && T[t] !== 2) continue;
        const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2];
        if (zavit.length) {
          const cx = (P[a] + P[b] + P[c]) / 3, cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3;
          if (zavit.some(([x, y]) => Math.hypot(cx - x, (d.otocit ? -1 : 1) * cy - y) < rZ)) continue;
        }
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const A = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
        if (T[t] === 1) most += A; else previs += A;
      }
      out.push({ d, previs, most });
    }
    return out;
  }
  function kontrolyModelu(p, model) {
    const H = [];
    for (const { d, previs, most } of rozborDilu(p, model)) {
      if (previs > 3) H.push({ uroven: 'varovani', pole: ['tisk.poloha'], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(previs, 0)} mm² – v této poloze potřebuje podpory.` });
      if (most > 0.5) H.push({ uroven: 'info', pole: ['tisk.mostek'], text: `${d.nazev}: vodorovné stropy (mosty) ${fmt(most, 0)} mm² – tiskárna je přemostí.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa.` });
    }
    return H;
  }
  /** Díly k tisku (kusu = sady). */
  const dilyKTisku = (model, kalibrace) => model.dily.concat(kalibrace ? model.kalibrace : []);

  /** Kusovník: tištěné díly a nakupované spojovací prvky. */
  function kusovnik(p, model) {
    const o = model.o, k = o.kapsa, r = [], ks = p.tisk.kusu;
    for (const d of model.dily) r.push({ druh: 'tisk', nazev: d.nazev, ks, d, pozn: d.jmeno === 'krytka' ? 'zalisovat nebo zalepit' : (o.poloha === 'vrch' ? `${p.tisk.material}, vrchem dolů` : `${p.tisk.material}, dnem dolů`) });
    const L = k.konec >= o.Ztop ? Math.ceil(o.Ztop + 10) : Math.ceil(Math.max(k.konec, 0) + 10);
    const nk = {
      matice: `Matice ${k.vel} ISO 4032${p.pouzdro.s > 0 ? ` (s ${fmt(k.s, 1)})` : ''}`,
      hlava6: `Šroub ${k.vel} × L ISO 4017 (šestihranná hlava)`,
      inbus: `Šroub ${k.vel} × L ISO 4762 (válcová hlava s inbusem)`,
      vrat: `Vratový šroub ${k.vel} × L DIN 603`,
      vlozka: `Zatavovací vložka ${k.vel}, Ø otvoru ${fmt(k.Dv0, 1)} × ${fmt(k.Lv0, 1)} mm`,
      zavit: `Závitová tyč nebo šroub ${k.vel}`,
    }[k.typ];
    r.push({ druh: 'nakup', nazev: nk, ks, pozn: k.typ === 'matice' ? `závitová tyč / šroub ${k.vel} × ≥ ${L} mm` : k.typ === 'vlozka' ? `+ šroub ${k.vel}` : '' });
    if (o.pricny) r.push({ druh: 'nakup', nazev: `Stavěcí šroub / kolík Ø ${fmt(2 * o.pricny.r + 0.6, 1)}`, ks, pozn: 'příčný otvor' });
    if (o.krytka) r.push({ druh: 'nakup', nazev: 'Lepidlo (kyanoakrylát) na krytku', ks: 1, pozn: 'volitelně' });
    return r;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const n = NAZVY, k = p.pouzdro;
    return `${n.druh[p.druh]} Ø ${fmt(p.telo.prumer)} · ${n.pouzdro[k.typ]} ${k.velikost}${VLOZENI[k.typ].length > 1 ? ` ${n.vlozeni[k.vlozeni]}` : ''}`;
  }
  const TYP = 'ovladaci_hlavice';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Ovládací hlavice');

  const API = {
    AKTUALIZACE, VELIKOSTI, ZAVITY, MATICE, HLAVY6, INBUS, VRATY, VLOZKY, MATERIALY, NAZVY, VLOZENI, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    normalizuj, predvolba, odvozene, kontroly, postav, kontrolyModelu, rozborDilu, dilyKTisku, kusovnik, polohaTisku,
    hranaNahore, hranaDole, polomerProfilu, vyskaNad, segmenty, popis, ulozProjekt, nactiProjekt,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal,
  };
  if (uzel) module.exports = API; else window.OVH = API;
})();
