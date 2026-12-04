/* Ohýbání drátu – přípravky (jigy) – jádro generátoru bez DOM a bez three.js (spustitelné v node).
   Druhy přípravku: deska s kolíky (tištěné kolíky nebo otvory pro ocelové kolíky, vodítko rovných úseků, doraz začátku),
   drážková šablona (drát se vtlačí do drážky Ø + vůle), ohýbací přípravek s pákou (trn, páka s ohýbacím kolíkem, dorazy úhlů
   po 15° / podle tvaru / vlastní – s kompenzací odpružení), navíjecí trn na pružiny a očka (s klikou a držákem do svěráku),
   kalibrační vzorek (drážky několika šířek, kolíky několika poloměrů s úhloměrem odpružení).
   Tvar drátu, odpružení a kolize počítá tvar.js (OHYB_TVAR). Souřadnice desky = souřadnice tvaru (středy kolíků = středy ohybů).
   Každý díl je postavený v TISKOVÉ POLOZE (z = 0 na podložce). Materiálové hodnoty drátů typické – ověřit (12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const T = uzel ? require('./tvar.js') : window.OHYB_TVAR;
  const PISMO = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const fmt = G.fmt, kopie = G.kopie;
  const TAU = 2 * Math.PI, rad = s => s * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const AKTUALIZACE = T.AKTUALIZACE;

  const MATERIALY = {
    PLA: { nazev: 'PLA', hustota: 1.24, sigma: 20 },
    PETG: { nazev: 'PETG', hustota: 1.27, sigma: 16 },
    ABS: { nazev: 'ABS / ASA', hustota: 1.05, sigma: 15 },
  };
  const NAZVY = {
    druh: { deska: 'deska s kolíky', drazka: 'drážková šablona', paka: 'ohýbací přípravek s pákou', trn: 'navíjecí trn', kalibrace: 'kalibrační vzorek' },
    zdroj: { predloha: 'předloha', useky: 'seznam úseků (délka, úhel, poloměr)', body: 'kreslení myší / SVG', text: 'nápis jednotahem' },
    kompenzace: { vypocet: 'výpočtem z materiálu', rucne: 'ručně z kalibrace (%)' },
    kolik: { tistene: 'tištěné kolíky', otvory: 'otvory pro ocelové kolíky' },
    poradi: { auto: 'automaticky', zacatek: 'od začátku drátu', konec: 'od konce drátu' },
    dorazy: { krok: 'po stejném kroku', tvar: 'podle ohybů tvaru', seznam: 'vlastní úhly' },
    trn: { tazna: 'pružina tažná (závity těsně)', tlacna: 'pružina tlačná (se stoupáním)' },
  };
  /** Barvy dílů – odlišné od legendy převisů (žlutá = strop/most, červená = převis). */
  const BARVY = { deska: '#4F86D9', drazka: '#2E8FC4', zakladna: '#4F86D9', paka: '#7E6BC9', kolik: '#2FA58F', navlek: '#2FA58F', trn: '#2FA58F', drzak: '#6C7A89', kalibrace: '#6C7A89' };

  const VYCHOZI = {
    verze: 1, nazev: 'S háček', druh: 'deska', diry: 'kapka',
    tvar: { zdroj: 'predloha', predloha: 'shacek', A: 26, B: 16, C: 20, N: 5, r: 2, text: 'AHOJ', vyska: 25, svgSirka: 80,
      body: [], useky: [{ L: 40, uhel: 90, r: 3 }, { L: 30, uhel: -90, r: 3 }, { L: 40, uhel: 0, r: 0 }] },
    drat: { material: 'nerez', d: 2, k: 0.5, kompenzace: 'vypocet', odpruzeni: 5, pridavek: 10 },
    deska: { kolik: 'tistene', kolikD: 3, vule: 0.1, vyska: 6, limec: true, tl: 5, okraj: 10, vodit: true, hloubkaVod: 0.6, doraz: true, popisky: true, sroub: 0, poradi: 'auto' },
    drazka: { vule: 0.3, hloubka: 1.6, tl: 5, okraj: 10, sroub: 0 },
    paka: { r: 4, delka: 130, sirka: 18, tl: 6, kolikR: 4, zakladna: 5, dorazy: 'krok', krok: 15, seznam: '45; 90; 135', max: 180, dorazD: 5, vule: 0.3 },
    trn: { typ: 'tazna', Di: 8, zavitu: 15, stoupani: 3, klika: 45, vule: 0.3 },
    kalibrace: { vule: '0; 0,1; 0,2; 0,3; 0,4', polomery: '1; 1,5; 2; 3' },
    tisk: { material: 'PLA', vrstva: 0.2, uhel: 45, podlozka: 220, mezera: 6 },
  };
  const MEZE = {
    'tvar.A': [1, 2000], 'tvar.B': [0, 2000], 'tvar.C': [0, 2000], 'tvar.N': [1, 40, 1], 'tvar.r': [0, 200], 'tvar.vyska': [5, 300], 'tvar.svgSirka': [5, 2000],
    'drat.d': [0.2, 8], 'drat.k': [0.3, 0.5], 'drat.odpruzeni': [0, 60], 'drat.pridavek': [0, 500],
    'deska.kolikD': [1, 12], 'deska.vule': [-0.3, 1], 'deska.vyska': [1, 40], 'deska.tl': [1.6, 20], 'deska.okraj': [3, 80], 'deska.hloubkaVod': [0.2, 5], 'deska.sroub': [0, 6],
    'drazka.vule': [0, 2], 'drazka.hloubka': [0.3, 12], 'drazka.tl': [1.6, 20], 'drazka.okraj': [3, 80], 'drazka.sroub': [0, 6],
    'paka.r': [0.5, 60], 'paka.delka': [40, 400], 'paka.sirka': [8, 60], 'paka.tl': [3, 20], 'paka.kolikR': [1.5, 15], 'paka.zakladna': [3, 20],
    'paka.krok': [5, 90], 'paka.max': [15, 200], 'paka.dorazD': [2, 10], 'paka.vule': [0, 1],
    'trn.Di': [0.5, 100], 'trn.zavitu': [1, 200, 1], 'trn.stoupani': [0, 50], 'trn.klika': [20, 150], 'trn.vule': [0, 1],
    'tisk.vrstva': [0.05, 0.4], 'tisk.uhel': [20, 75], 'tisk.podlozka': [80, 600], 'tisk.mezera': [2, 30],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), diry: ['kapka', 'kruh'], 'tvar.zdroj': Object.keys(NAZVY.zdroj), 'tvar.predloha': Object.keys(T.PREDLOHY),
    'drat.material': Object.keys(T.DRATY), 'drat.kompenzace': Object.keys(NAZVY.kompenzace), 'deska.kolik': Object.keys(NAZVY.kolik),
    'deska.poradi': Object.keys(NAZVY.poradi), 'paka.dorazy': Object.keys(NAZVY.dorazy), 'trn.typ': Object.keys(NAZVY.trn), 'tisk.material': Object.keys(MATERIALY),
  };
  const MAX_USEKU = 300, MAX_BODU = 4000;

  /** Předvolby: jen odchylky od výchozího projektu. Skupina = druh přípravku (první skupina Předvoleb). */
  const PREDVOLBY = [
    { id: 'shacek', skupina: 'Deska s kolíky', nazev: 'S háček', popis: 'nerez Ø 2, oblouky Ø 26 / 16 – dva kolíky', p: {} },
    { id: 'raminko', skupina: 'Deska s kolíky', nazev: 'Ramínko z drátu', popis: 'ocel Ø 2,5, šířka 400 – deska dělená na podložku',
      p: { nazev: 'Ramínko', tvar: { predloha: 'raminko', A: 400, B: 110, C: 40, r: 6 }, drat: { material: 'mekka', d: 2.5 }, deska: { kolik: 'otvory', kolikD: 4, sroub: 4 } } },
    { id: 'sponka', skupina: 'Deska s kolíky', nazev: 'Sponka na papír', popis: 'drát Ø 1, ocelové kolíky Ø 2 do otvorů',
      p: { nazev: 'Sponka', tvar: { predloha: 'sponka', A: 33, B: 8, r: 1 }, drat: { material: 'mekka', d: 1, pridavek: 4 }, deska: { kolik: 'otvory', kolikD: 2, vyska: 4, okraj: 8, doraz: true } } },
    { id: 'oko', skupina: 'Deska s kolíky', nazev: 'Oko na konci drátu', popis: 'dřík 50 mm, oko vnitřní Ø 10',
      p: { nazev: 'Oko na konci', tvar: { predloha: 'oko', A: 50, B: 10, r: 2 }, drat: { material: 'mekka', d: 2 } } },
    { id: 'ramecek', skupina: 'Deska s kolíky', nazev: 'Rámeček 90 × 60', popis: 'obdélník, konce se sejdou uprostřed spodní strany',
      p: { nazev: 'Rámeček', tvar: { predloha: 'obdelnik', A: 90, B: 60, r: 3 }, drat: { material: 'mosaz', d: 2 } } },
    { id: 'cikcak', skupina: 'Deska s kolíky', nazev: 'Cik-cak (vlnovka)', popis: 'ocelové kolíky do otvorů – vkládají se postupně',
      p: { nazev: 'Cik-cak', tvar: { predloha: 'cikcak', A: 20, B: 14, N: 5, r: 2 }, drat: { material: 'mekka', d: 1.5 }, deska: { kolik: 'otvory', kolikD: 4 } } },
    { id: 'useky', skupina: 'Deska s kolíky', nazev: 'Vlastní úseky (Z profil)', popis: 'číselný seznam délka – úhel – poloměr',
      p: { nazev: 'Z profil', tvar: { zdroj: 'useky' } } },
    { id: 'napis', skupina: 'Drážková šablona', nazev: 'Nápis jednotahem', popis: 'měděný drát Ø 1, písmo 25 mm',
      p: { nazev: 'Nápis', druh: 'drazka', tvar: { zdroj: 'text', text: 'AHOJ', vyska: 25, r: 0.5 }, drat: { material: 'med', d: 1, pridavek: 20 }, drazka: { hloubka: 0.9, vule: 0.25 } } },
    { id: 'srdce', skupina: 'Drážková šablona', nazev: 'Srdce z měděného drátu', popis: 'šířka 60 mm, Ø 1,5',
      p: { nazev: 'Srdce', druh: 'drazka', tvar: { predloha: 'srdce', A: 60, r: 1 }, drat: { material: 'med', d: 1.5 }, drazka: { hloubka: 1.2 } } },
    { id: 'spirala', skupina: 'Drážková šablona', nazev: 'Spirála', popis: '3 závity, rozestup 6 mm',
      p: { nazev: 'Spirála', druh: 'drazka', tvar: { predloha: 'spirala', A: 12, B: 6, N: 3, r: 1 }, drat: { material: 'med', d: 1.5 }, drazka: { hloubka: 1.2 } } },
    { id: 'paka90', skupina: 'Ohýbací přípravek s pákou', nazev: 'Ohýbačka s dorazy po 15°', popis: 'trn r 4, drát Ø 2, páka 130 mm',
      p: { nazev: 'Ohýbačka', druh: 'paka' } },
    { id: 'paka_tvar', skupina: 'Ohýbací přípravek s pákou', nazev: 'Dorazy podle rámečku', popis: 'jen úhly ohybů tvaru (90°)',
      p: { nazev: 'Ohýbačka na rámečky', druh: 'paka', tvar: { predloha: 'obdelnik', A: 90, B: 60, r: 3 }, drat: { material: 'mosaz', d: 2 }, paka: { r: 3, dorazy: 'tvar' } } },
    { id: 'pruzina', skupina: 'Navíjecí trn', nazev: 'Pružina tažná', popis: 'ocel pružinová Ø 1, vnitřní Ø 8, 15 závitů',
      p: { nazev: 'Pružina tažná', druh: 'trn', drat: { material: 'pruzinova', d: 1 } } },
    { id: 'pruzina_tlacna', skupina: 'Navíjecí trn', nazev: 'Pružina tlačná', popis: 'Ø 1, vnitřní Ø 10, stoupání 3 – šroubová drážka',
      p: { nazev: 'Pružina tlačná', druh: 'trn', drat: { material: 'pruzinova', d: 1 }, trn: { typ: 'tlacna', Di: 10, zavitu: 10, stoupani: 3 } } },
    { id: 'kalibrace', skupina: 'Kalibrace', nazev: 'Kalibrační vzorek', popis: 'drážky 0–0,4 mm, kolíky 1–4 × Ø, úhloměr odpružení',
      p: { nazev: 'Kalibrace drátu', druh: 'kalibrace' } },
  ];

  /* ---------------- normalizace ---------------- */
  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    const p = r.p, H = r.hlaseni;
    const cislo = (x, a, b, def) => { const n = G.ctiCislo(x); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : def; };
    const us = Array.isArray(p.tvar.useky) ? p.tvar.useky : [];
    if (us.length > MAX_USEKU) H.push(`tvar.useky: víc než ${MAX_USEKU} úseků – zkráceno`);
    p.tvar.useky = us.slice(0, MAX_USEKU).filter(u => u && typeof u === 'object').map(u => ({ L: cislo(u.L, 0, 5000, 0), uhel: cislo(u.uhel, -360, 360, 0), r: cislo(u.r, 0, 500, 0) }));
    if (!p.tvar.useky.length) p.tvar.useky = kopie(VYCHOZI.tvar.useky);
    const bd = Array.isArray(p.tvar.body) ? p.tvar.body : [];
    if (bd.length > MAX_BODU) H.push(`tvar.body: víc než ${MAX_BODU} bodů – zkráceno`);
    p.tvar.body = bd.slice(0, MAX_BODU).filter(b => Array.isArray(b) && Number.isFinite(G.ctiCislo(b[0])) && Number.isFinite(G.ctiCislo(b[1])))
      .map(b => [cislo(b[0], -5000, 5000, 0), cislo(b[1], -5000, 5000, 0)]);
    p.tvar.text = String(p.tvar.text).slice(0, 40);
    for (const k of ['seznam']) p.paka[k] = String(p.paka[k]).slice(0, 200);
    for (const k of ['vule', 'polomery']) p.kalibrace[k] = String(p.kalibrace[k]).slice(0, 200);
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }
  /** Seznam čísel „45; 90 135“ → [45, 90, 135] v mezích [a, b], nejvýš max položek. */
  function ctiSeznam(t, a, b, max = 12) {
    const sez = [], chyby = [];
    for (const s of String(t || '').split(/[;\s]+/).filter(Boolean)) {
      const x = G.ctiCislo(s);
      if (!Number.isFinite(x) || x < a || x > b) { chyby.push(s); continue; }
      if (!sez.some(y => Math.abs(y - x) < 1e-9)) sez.push(x);
    }
    return { seznam: sez.slice(0, max), chyby, navic: Math.max(0, sez.length - max) };
  }

  /* ---------------- odvozené veličiny ---------------- */
  /** Tvar projektu → úseky + start (podle p.tvar.zdroj). */
  function tvarProjektu(p) {
    const t = p.tvar, d = p.drat.d;
    if (t.zdroj === 'useky') return { useky: t.useky.map(u => Object.assign({}, u)), x0: 0, y0: 0, smer0: 0 };
    if (t.zdroj === 'body') return T.zBodu(t.body, t.r, d, { hladke: 30 });
    if (t.zdroj === 'text') return T.zBodu(T.textBody(t.text, t.vyska), t.r, d);
    return T.predloha(t, d);
  }
  const rucneOdp = p => (p.drat.kompenzace === 'rucne' ? p.drat.odpruzeni : undefined);
  /** Obdélník desky kolem tvaru: [x0, x1, y0, y1]. */
  function obdelnikDesky(B, K, p, okraj, doraz) {
    const d = p.drat.d, o = T.obalBodu(B);
    let x0 = o[0] - d, x1 = o[2] + d, y0 = o[1] - d, y1 = o[3] + d;
    for (const k of K) { const r = k.rv + 1; x0 = Math.min(x0, k.x - r); x1 = Math.max(x1, k.x + r); y0 = Math.min(y0, k.y - r); y1 = Math.max(y1, k.y + r); }
    if (doraz) for (const [x, y] of doraz.rohy) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return [x0 - okraj, x1 + okraj, y0 - okraj, y1 + okraj];
  }
  /** Švy dělení desky (podložka menší než deska): rovnoměrně, posunuté mimo kolíky. */
  function svy(a0, a1, max, prekazky) {
    const n = Math.ceil((a1 - a0) / Math.max(20, max)), out = [];
    for (let i = 1; i < n; i++) {
      const x = a0 + (a1 - a0) * i / n, rozsah = (a1 - a0) / n * 0.35;
      let vys = x;
      for (let k = 0; k <= 200; k++) {
        const c = x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * rozsah / 100;
        if (!prekazky.some(([s, r]) => Math.abs(c - s) < r + 1.5)) { vys = c; break; }
      }
      out.push(vys);
    }
    return out;
  }
  function odvozene(p) {
    const d = p.drat.d, mat = T.DRATY[p.drat.material], rucne = rucneOdp(p);
    const tv = tvarProjektu(p);
    const g = T.geometrie(tv.useky, d, { k: p.drat.k, x0: tv.x0, y0: tv.y0, smer0: tv.smer0 });
    const B = T.vzorkuj(g);
    const ohyby = g.ohyby.map(o => {
      const K = T.pomerOdpruzeni(o.R, d, mat, rucne);
      return Object.assign({}, o, { K, uhelOhybu: T.uhelOhybu(o.uhel, K), Rpo: K > 0.02 ? o.R / K : Infinity, pruzny: K < 0.05 });
    });
    const out = { d, mat, tv, g, B, ohyby, delka: g.delka, prirez: g.delka + p.drat.pridavek };
    out.hmotnostDratu = Math.PI * d * d / 4 * out.prirez * mat.hustota / 1000;
    // kolíky (deska): poloměr kolíku = vnitřní poloměr ohybu; tištěný nejméně 0,75 mm
    const K = T.koliky(g);
    const D = p.deska;
    for (const k of K) {
      k.rTisk = Math.max(0.75, k.r);
      k.limec = D.limec && D.kolik === 'tistene' ? Math.min(0.6 * d, 1.5, Math.max(0.4, k.rTisk)) : 0;
      k.rv = D.kolik === 'otvory' ? Math.max(k.r, D.kolikD / 2 + 0.6) : k.rTisk + k.limec;
      k.navlek = D.kolik === 'otvory' && k.r >= D.kolikD / 2 + D.vule / 2 + 0.6;
    }
    out.koliky = K;
    out.pruchody = T.pruchodyKoliky(g, K, B);
    // doraz začátku (deska): kvádr za začátkem drátu, jen u otevřeného tvaru
    out.doraz = null;
    out.dorazVynechan = false;
    if (D.doraz && !g.uzavreny && g.segs.length) {
      const f = g.smerZacatek, ux = Math.cos(f), uy = Math.sin(f), nx = -uy, ny = ux, z = g.zacatek, hl = 3;
      const c = [z[0] - ux * (0.3 + hl / 2), z[1] - uy * (0.3 + hl / 2)];
      // vzdálenost bodu od kvádru (půlšířka w) v půdorysu
      const vzd = (q, w) => { const a = (q[0] - c[0]) * ux + (q[1] - c[1]) * uy, b = (q[0] - c[0]) * nx + (q[1] - c[1]) * ny; return Math.hypot(Math.max(Math.abs(a) - hl / 2, 0), Math.max(Math.abs(b) - w, 0)); };
      let s = 0;
      const dal = B.filter((b, i) => { if (i) s += Math.hypot(b[0] - B[i - 1][0], b[1] - B[i - 1][1]); return s > 2.5; });
      for (const w of [1.5 * d + 3, d + 2, d / 2 + 1.2]) {
        if (K.some(k => vzd([k.x, k.y], w) < k.rv + 0.4) || dal.some(b => vzd(b, w) < d / 2 + 0.3)) continue;
        const rohy = [[-hl / 2, -w], [hl / 2, -w], [hl / 2, w], [-hl / 2, w]].map(([a, b]) => [c[0] + ux * a + nx * b, c[1] + uy * a + ny * b]);
        out.doraz = { c, rohy, smer: f, w };
        break;
      }
      out.dorazVynechan = !out.doraz;
    }
    // pořadí ohýbání: volný konec se otáčí kolem kolíku; překážky = ostatní kolíky (+ doraz začátku, pevný)
    const pevne = D.kolik === 'tistene', uhly = ohyby.map(o => o.uhelOhybu);
    const Kp = out.doraz ? K.concat([{ x: out.doraz.c[0], y: out.doraz.c[1], r: out.doraz.w, rv: 0, ohyby: [], pevny: true, doraz: true }]) : K;
    const pz = T.poradi(g, Kp, 'zacatek', pevne, uhly), pk = T.poradi(g, Kp, 'konec', pevne, uhly);
    out.poradi = D.poradi === 'konec' ? pk : D.poradi === 'zacatek' || out.doraz ? pz : (pk.kolizi < pz.kolizi ? pk : pz);
    out.poradiAlt = out.poradi === pz ? pk : pz;
    out.krizeni = T.samokrizeni(B);
    // deska / šablona: obdélník a dělení na podložku
    const okraj = p.druh === 'drazka' ? p.drazka.okraj : D.okraj;
    const Kd = p.druh === 'drazka' ? [] : K;
    out.obdelnik = obdelnikDesky(B, Kd, p, okraj, p.druh === 'deska' ? out.doraz : null);
    const [x0, x1, y0, y1] = out.obdelnik, max = p.tisk.podlozka - 10;
    const prek = Kd.map(k => [k.x, k.rv]), prekY = Kd.map(k => [k.y, k.rv]);
    out.svyX = x1 - x0 > max ? svy(x0, x1, max, prek) : [];
    out.svyY = y1 - y0 > max ? svy(y0, y1, max, prekY) : [];
    out.dlazdic = (out.svyX.length + 1) * (out.svyY.length + 1);
    out.drazkaW = d + p.drazka.vule;
    out.sousede = p.druh === 'drazka' ? T.nejblizsiSouseda(B, out.drazkaW, 1, g.uzavreny) : null;
    out.paka = geometriePaky(p, out);
    out.trn = geometrieTrnu(p);
    out.kal = geometrieKalibrace(p);
    return out;
  }

  /* ---------------- páka ---------------- */
  function geometriePaky(p, o) {
    const P = p.paka, d = p.drat.d, mat = T.DRATY[p.drat.material], rucne = rucneOdp(p);
    const R = P.r + d / 2, K = T.pomerOdpruzeni(R, d, mat, rucne);
    const a = P.r + d + P.kolikR + 0.3;                         // osa ohýbacího kolíku od středu trnu
    const rs = P.dorazD / 2, rh = P.r + P.vule / 2 + 3.2;        // dorazový kolík, náboj páky
    let cile;
    if (P.dorazy === 'tvar') cile = [...new Set(o.ohyby.map(x => Math.round(Math.abs(x.uhel) * 10) / 10))].filter(x => x <= P.max).sort((x, y) => x - y);
    else if (P.dorazy === 'seznam') cile = ctiSeznam(P.seznam, 1, P.max, 24).seznam.sort((x, y) => x - y);
    else { cile = []; for (let u = P.krok; u <= P.max + 1e-9; u += P.krok) cile.push(Math.round(u * 10) / 10); }
    // kruh dorazových otvorů: za ohýbacím kolíkem a tak daleko, aby se sousední otvory nepřekrývaly
    const ohyby = cile.map(c => T.uhelOhybu(c, K)), kroky = ohyby.slice(1).map((u, i) => u - ohyby[i]).filter(x => x > 0.5);
    const minKrok = kroky.length ? Math.min(...kroky) : 90;
    const rho = Math.min(Math.max(a + P.kolikR + rs + 3, rh + rs + 3, (2 * rs + 1.2) / (2 * Math.sin(rad(minKrok) / 2))), Math.max(P.delka - rs - 12, a + P.kolikR + rs + 3));
    const L = Math.max(P.delka, rho + rs + 25);
    const delta = deg(Math.asin(Math.min(0.95, (P.sirka / 2 + rs) / rho)));
    const dorazy = [];
    for (const c of cile) {
      const ohyb = T.uhelOhybu(c, K);
      const fi = -90 + ohyb + delta;                            // poloha otvoru (° od +x)
      const x = rho * Math.cos(rad(fi)), y = rho * Math.sin(rad(fi));
      const kolize = dorazy.some(q => !q.kolize && Math.hypot(q.x - x, q.y - y) < 2 * rs + 1);
      dorazy.push({ cil: c, ohyb, fi, x, y, kolize, mimo: fi > 128 });
    }
    // momenty: plný plastický průřez M = σ d³ / 6
    const M = mat.sigma * d ** 3 / 6, Fkolik = M / Math.max(1, a - P.r), Fruka = M / Math.max(10, L - 10);
    const sigKolik = Fkolik * (d / 2 + 0.5) / (Math.PI * (2 * P.kolikR) ** 3 / 32);
    const yw = -(P.r + d / 2), x0 = -Math.max(L * 0.6, 55), xb = -(Math.max(P.sirka / 2, rh) + 2.5);
    const ext = rho + rs + 7;
    return { R, K, a, rs, rh, rho, L, delta, dorazy, M, Fkolik, Fruka, sigKolik, yw, x0, xb, ext,
      obdelnik: [x0, ext, -ext, ext], vyskaTrnu: P.zakladna + P.tl + d + 2.5 };
  }

  /* ---------------- trn ---------------- */
  function geometrieTrnu(p) {
    const P = p.trn, d = p.drat.d, mat = T.DRATY[p.drat.material], rucne = rucneOdp(p);
    const Rf = P.Di / 2 + d / 2, Ri = T.polomerNaTrn(Rf, d, mat, rucne), rt = Math.max(0.3, Ri - d / 2);
    const stoupani = P.typ === 'tazna' ? d : Math.max(P.stoupani, d);
    const Lnav = P.typ === 'tazna' ? (P.zavitu + 1) * d : P.zavitu * stoupani + d;
    const Rb = rt + 1.6, Tb = 14, rukojet = 22;
    const zArm = 6, zBlok = zArm + rukojet + 4, zNav = zBlok + Tb + 1, delkaNav = Lnav + 10;
    const Dm = 2 * Rf, C = Dm / d, k = mat.G * d ** 4 / (8 * Dm ** 3 * P.zavitu);
    const zavit = Math.hypot(Math.PI * Dm, stoupani);
    const ocka = P.typ === 'tazna' ? 2 * 0.75 * Math.PI * Dm : 0;
    const delkaDratu = P.zavitu * zavit + ocka;
    const L0 = P.typ === 'tazna' ? (P.zavitu + 1) * d + 2 * (Dm - d) : P.zavitu * stoupani + d;
    const zc = Rb + 0.6 + 6, Bw = 2 * Rb + 16;
    return { Rf, Ri, rt, Rb, Tb, rukojet, zArm, zBlok, zNav, delkaNav, Lnav, stoupani, Dm, C, k, delkaDratu, L0, zc, Bw,
      K: T.pomerOdpruzeni(Ri, d, mat, rucne), vyska: zNav + delkaNav };
  }

  /* ---------------- kalibrace ---------------- */
  function geometrieKalibrace(p) {
    const d = p.drat.d, vule = ctiSeznam(p.kalibrace.vule, -0.3, 2, 8), nas = ctiSeznam(p.kalibrace.polomery, 0, 20, 8);
    const sez = vule.seznam.length ? vule.seznam : [0.2], pol = (nas.seznam.length ? nas.seznam : [1]).map(k => k * d);
    const drazky = sez.map((v, i) => ({ v, w: d + v, x: 0 }));
    let x = 6;
    for (const q of drazky) { q.x = x + Math.max(q.w, 4) / 2; x += Math.max(q.w, 4) + 6; }
    const sirkaDr = x;
    const kol = [];
    let xk = 6;
    for (const r of pol) {
      const R = r + d / 2, rr = Math.max(0.75, r), sir = 2 * rr + 25;
      kol.push({ r, rTisk: rr, R, cx: xk + 13 + rr, cy: 0 });
      xk += sir;
    }
    const W = Math.max(sirkaDr, xk + 2), Hdr = 30, Hk = Math.max(...kol.map(k => 2 * k.rTisk)) + 34;
    return { vule, nas, drazky, kol, W, Hdr, Hk, H: Hdr + 10 + Hk + 8, delkaDr: 26 };
  }

  /* ---------------- stavba přes manifold ---------------- */
  const segmenty = r => Math.max(16, Math.min(128, Math.ceil(TAU * r / 0.5 / 4) * 4));
  function zaoblenyObdelnik(x0, x1, y0, y1, r, n = 8) {
    r = Math.max(0, Math.min(r, (x1 - x0) / 2 - 0.01, (y1 - y0) / 2 - 0.01));
    if (r < 1e-6) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const b = [], roh = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; b.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    roh(x1 - r, y0 + r, -Math.PI / 2); roh(x1 - r, y1 - r, 0); roh(x0 + r, y1 - r, Math.PI / 2); roh(x0 + r, y0 + r, Math.PI);
    return b;
  }

  function postav(w, p, volby = {}) {
    const t0 = Date.now(), o = volby.o || odvozene(p), d = p.drat.d;
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const poly = body => kk(new CS([body], 'Positive'));
    const kruh = (r, x = 0, y = 0, n) => kk(kk(CS.circle(r, n || segmenty(r))).translate([x, y]));
    const kruhDira = (r, x = 0, y = 0) => { const n = segmenty(r); return kk(kk(CS.circle(r / Math.cos(Math.PI / n), n)).translate([x, y])); };
    const vysun = (cs, za, zb) => kk(kk(cs.extrude(zb - za)).translate([0, 0, za]));
    const valec = (r, za, zb, x = 0, y = 0) => kk(kk(M.cylinder(zb - za, r, r, segmenty(r))).translate([x, y, za]));
    const valecDira = (r, za, zb, x = 0, y = 0) => { const n = segmenty(r), ro = r / Math.cos(Math.PI / n); return kk(kk(M.cylinder(zb - za, ro, ro, n)).translate([x, y, za])); };
    const kuzel = (r0, r1, za, zb, x = 0, y = 0, n) => kk(kk(M.cylinder(zb - za, r0, r1, n || segmenty(Math.max(r0, r1)))).translate([x, y, za]));
    const kvadr = (x0, y0, z0, x1, y1, z1) => kk(kk(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
    const unie = a => (a.length === 1 ? a[0] : kk(M.union(a)));
    const csUnie = a => (a.length === 1 ? a[0] : kk(CS.union(a)));
    const rozdil = (a, b) => (b.length ? kk(M.difference([a].concat(b))) : a);
    const prunik = (a, b) => kk(M.intersection([a, b]));
    /** Pás šířky w podél lomené čáry (spojení obálek kruhů; mnohoúhelník opsaný – nikde užší než w). */
    function pas(B, wd, n = 16) {
      const kusy = [], ro = wd / 2 / Math.cos(Math.PI / n);
      for (let i = 1; i < B.length; i++) {
        const [xa, ya] = B[i - 1], [xb, yb] = B[i];
        if (Math.hypot(xb - xa, yb - ya) < 1e-6) continue;
        kusy.push(kk(CS.hull([kruh(ro, xa, ya, n), kruh(ro, xb, yb, n)])));
      }
      if (!kusy.length) kusy.push(kruh(ro, B[0][0], B[0][1], n));
      return csUnie(kusy);
    }
    /** Vodorovná díra (kapka se špičkou k +z, nebo kruh) – konvexní hranol přes obálku bodů.
        osa 'x' | 'y', střed (u, z) v rovině kolmé k ose, od a do b podél osy. */
    function diraVodorovna(osa, r, u, z, a, b) {
      const obr = G.obrysDiry(r, segmenty(r), p.diry !== 'kruh'), body = [];
      for (const [s, t] of obr) for (const q of [a, b]) body.push(osa === 'x' ? [q, u + s, z + t] : [u + s, q, z + t]);
      return kk(M.hull(body));
    }
    /** Vyrytý text jednotahovým písmem (výška vys, šířka tahu 0,6), střed (x, y), otočení rot (°), plocha z = zt, hloubka 0,4. */
    function popisekCS(text, x, y, vys, rot = 0) {
      if (!PISMO) return null;
      const t = PISMO.text(text, vys), lw = Math.max(0.5, Math.min(0.8, vys * 0.16)), kusy = [];
      const sx = t.sirka / 2, sy = vys / 2, c = Math.cos(rad(rot)), s = Math.sin(rad(rot));
      const tr = (a, b) => [x + (a - sx) * c - (b - sy) * s, y + (a - sx) * s + (b - sy) * c];
      for (const cara of t.cary) for (let i = 1; i < cara.length; i++) {
        const A = tr(...cara[i - 1]), B2 = tr(...cara[i]);
        kusy.push(kk(CS.hull([kruh(lw / 2, A[0], A[1], 10), kruh(lw / 2, B2[0], B2[1], 10)])));
      }
      return kusy.length ? csUnie(kusy) : null;
    }
    const vyryj = (csy, zt, hl = 0.4) => { const v = csy.filter(Boolean); return v.length ? [vysun(csUnie(v), zt - hl, zt + 0.01)] : []; };
    /** Zápustné díry pro šrouby Ø s v rozích obdélníku (mimo drát a kolíky). */
    function sroubyDesky(R, s, tl, B, K) {
      const out = [];
      if (!s) return out;
      const [x0, x1, y0, y1] = R, ins = Math.max(7, s * 1.6);
      for (const [x, y] of [[x0 + ins, y0 + ins], [x1 - ins, y0 + ins], [x1 - ins, y1 - ins], [x0 + ins, y1 - ins]]) {
        if (T.vzdCesty(B, [x, y]) < s + 2 + d) continue;
        if (K.some(k => Math.hypot(k.x - x, k.y - y) < k.rv + s + 2)) continue;
        out.push([x, y]);
      }
      return out;
    }
    const dilyDesky = (telo, R, jmeno, nazev, barva) => {
      if (!o.svyX.length && !o.svyY.length) return [{ m: telo, jmeno, nazev, barva }];
      const xs = [R[0] - 1].concat(o.svyX, [R[1] + 1]), ys = [R[2] - 1].concat(o.svyY, [R[3] + 1]), out = [];
      for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
        const kus = prunik(telo, kvadr(xs[i], ys[j], -1, xs[i + 1], ys[j + 1], 100));
        if (kus.isEmpty()) continue;
        const oz = `${String.fromCharCode(65 + j)}${i + 1}`;
        out.push({ m: kus, jmeno: `${jmeno}_${oz}`, nazev: `${nazev} – díl ${oz}`, barva });
      }
      return out;
    }

    /* ---------- deska s kolíky ---------- */
    function deska() {
      const D = p.deska, tl = D.tl, R = o.obdelnik, K = o.koliky;
      const telo0 = vysun(poly(zaoblenyObdelnik(R[0], R[1], R[2], R[3], 4)), 0, tl);
      const plus = [telo0], minus = [], vyryt = [], duty = [];
      if (D.kolik === 'tistene') {
        for (const k of K) {
          plus.push(valec(k.rTisk, tl - 0.01, tl + D.vyska - k.limec + 0.001, k.x, k.y));
          if (k.limec) plus.push(kuzel(k.rTisk, k.rTisk + k.limec, tl + D.vyska - k.limec, tl + D.vyska, k.x, k.y, segmenty(k.rTisk)));
          if (k.rTisk > 6) duty.push(valec(k.rTisk - 2.4, tl, tl + D.vyska + 0.01, k.x, k.y));   // velký kolík = prstenec (úspora materiálu)
        }
      } else for (const k of K) minus.push(valecDira((D.kolikD + D.vule) / 2, -0.01, tl + 0.01, k.x, k.y));
      if (o.doraz) plus.push(vysun(poly(o.doraz.rohy), tl - 0.01, tl + Math.min(D.vyska, d + 2)));
      if (D.vodit) {
        const hl = Math.min(D.hloubkaVod, tl - 1.2, d * 0.5), csy = [];
        for (const s of o.g.segs) {
          if (s.typ !== 'l' || s.L < 3) continue;
          const ux = (s.b[0] - s.a[0]) / s.L, uy = (s.b[1] - s.a[1]) / s.L, z = 1;
          csy.push(pas([[s.a[0] + ux * z, s.a[1] + uy * z], [s.b[0] - ux * z, s.b[1] - uy * z]], d + 0.3));
        }
        if (csy.length && hl > 0.1) minus.push(vysun(csUnie(csy), tl - hl, tl + 0.01));
      }
      if (D.popisky) {
        const kroky = o.poradi.kroky, cisla = new Map();
        kroky.forEach((s, i) => { if (s.kolik >= 0 && !cisla.has(s.kolik)) cisla.set(s.kolik, i + 1); });
        const vys = 3.2;
        let n = 0;
        for (const [ki, c] of cisla) {
          if (n++ >= 40) break;
          const k = K[ki], txt = String(c), sir = PISMO ? PISMO.text(txt, vys).sirka : vys, rr = Math.hypot(sir, vys) / 2 + 0.8;
          const oh = o.g.ohyby[k.ohyby[0]], mid = (oh.phi0 + oh.phi1) / 2;
          const kandidati = [0, 50, -50, 100, -100, 150, -150, 180].map(da => mid + Math.PI + rad(da));
          for (const a of kandidati) {
            const x = k.x + Math.cos(a) * (k.rv + 0.8 + rr), y = k.y + Math.sin(a) * (k.rv + 0.8 + rr);
            if (x - rr < R[0] + 1 || x + rr > R[1] - 1 || y - rr < R[2] + 1 || y + rr > R[3] - 1) continue;
            if (T.vzdCesty(o.B, [x, y]) < rr + d / 2 + 0.6) continue;
            if (K.some(q => Math.hypot(q.x - x, q.y - y) < q.rv + rr + 0.4)) continue;
            if (o.doraz && Math.hypot(o.doraz.c[0] - x, o.doraz.c[1] - y) < o.doraz.w + 2.5 + rr) continue;
            vyryt.push(popisekCS(txt, x, y, vys));
            break;
          }
        }
        // začátek drátu: S
        const f = o.g.smerZacatek, z = o.g.zacatek;
        for (const sgn of [1, -1]) {
          const x = z[0] + sgn * -Math.sin(f) * (d / 2 + 4.5), y = z[1] + sgn * Math.cos(f) * (d / 2 + 4.5);
          if (T.vzdCesty(o.B, [x, y]) < d / 2 + 3 || K.some(q => Math.hypot(q.x - x, q.y - y) < q.rv + 3)) continue;
          if (o.doraz && Math.hypot(o.doraz.c[0] - x, o.doraz.c[1] - y) < o.doraz.w + 5) continue;
          if (x < R[0] + 3 || x > R[1] - 3 || y < R[2] + 3 || y > R[3] - 3) continue;
          vyryt.push(popisekCS('S', x, y, 4));
          break;
        }
      }
      minus.push(...vyryj(vyryt, tl), ...duty);
      const sr = sroubyDesky(R, D.sroub, tl, o.B, K);
      for (const [x, y] of sr) { minus.push(valecDira((D.sroub + 0.4) / 2, -0.01, tl + 0.01, x, y)); minus.push(kuzel(D.sroub / 2 - 0.2, D.sroub + 0.2, tl - D.sroub / 2 - 0.4, tl + 0.01, x, y)); }
      const telo = rozdil(unie(plus), minus);
      const out = dilyDesky(telo, R, 'deska', 'Deska s kolíky', BARVY.deska);
      out.forEach(x => { x.info = { sroubu: sr.length }; });
      if (D.kolik === 'otvory') {
        const skup = new Map();
        for (const k of K) if (k.navlek) { const kl = Math.round(k.r * 100) / 100; skup.set(kl, (skup.get(kl) || 0) + 1); }
        for (const [r, ks] of skup) {
          const m = rozdil(valec(r, 0, D.vyska), [valecDira((D.kolikD + D.vule) / 2 + 0.05, -0.01, D.vyska + 0.01)]);
          out.push({ m, jmeno: `navlek_r${fmt(r, 2)}`, nazev: `Návlek na kolík r ${fmt(r, 2)}`, barva: BARVY.navlek, ks, info: { r } });
        }
      }
      return out;
    }

    /* ---------- drážková šablona ---------- */
    function drazka() {
      const D = p.drazka, tl = D.tl, R = o.obdelnik;
      const telo0 = vysun(poly(zaoblenyObdelnik(R[0], R[1], R[2], R[3], 4)), 0, tl);
      const hl = Math.min(D.hloubka, tl - 0.8);
      const minus = [vysun(pas(o.B, o.drazkaW, 16), tl - hl, tl + 0.01)];
      const kapsy = [kruh(Math.max(3.5, o.drazkaW), o.g.zacatek[0], o.g.zacatek[1]), kruh(Math.max(3.5, o.drazkaW), o.g.konec[0], o.g.konec[1])];
      minus.push(vysun(csUnie(kapsy), tl - Math.min(tl - 0.8, hl + 0.6), tl + 0.01));
      const sr = sroubyDesky(R, D.sroub, tl, o.B, []);
      for (const [x, y] of sr) { minus.push(valecDira((D.sroub + 0.4) / 2, -0.01, tl + 0.01, x, y)); minus.push(kuzel(D.sroub / 2 - 0.2, D.sroub + 0.2, tl - D.sroub / 2 - 0.4, tl + 0.01, x, y)); }
      const out = dilyDesky(rozdil(telo0, minus), R, 'sablona', 'Drážková šablona', BARVY.drazka);
      out.forEach(x => { x.info = { sroubu: sr.length, hloubka: hl }; });
      return out;
    }

    /* ---------- páka ---------- */
    function paka() {
      const P = p.paka, g = o.paka, tb = P.zakladna, tl = P.tl, ztop = tb + tl;
      const [x0, x1, y0, y1] = g.obdelnik;
      const plus = [vysun(poly(zaoblenyObdelnik(x0, x1, y0, y1, 5)), 0, tb)], minus = [], vyryt = [], vyrytL = [];
      // trn (vlastní ložisko páky) a lůžko drátu s opěrným a vodicím kolíkem
      plus.push(valec(P.r, tb - 0.01, g.vyskaTrnu));
      const bed = [g.x0 + 2, g.xb, Math.max(y0 + 2, g.yw - d / 2 - 14), g.yw + d / 2 + 10];
      plus.push(vysun(poly(zaoblenyObdelnik(bed[0], bed[1], bed[2], bed[3], 2)), tb - 0.01, ztop));
      const ro = 3, xo = g.xb - ro - 4, yo = g.yw - d / 2 - ro - 0.15, xv = xo - 14, yv = g.yw + d / 2 + ro + 0.15;
      plus.push(valec(ro, ztop - 0.01, ztop + d + 2, xo, yo), valec(ro, ztop - 0.01, ztop + d + 2, xv, yv));
      if (P.r >= 3.6) minus.push(valecDira(1.7, g.vyskaTrnu - 12, g.vyskaTrnu + 0.01));   // šroub M4 s podložkou proti zvednutí páky (vrut do plastu)
      // dorazové otvory + popisky úhlů
      for (const q of g.dorazy) {
        if (q.kolize || q.mimo) continue;
        minus.push(valecDira(P.dorazD / 2 + P.vule / 2, -0.01, tb + 0.01, q.x, q.y));
        const rt = g.rho + g.rs + 4.2, a = rad(q.fi);
        const txt = fmt(q.cil, 1).replace('.', ',');
        vyryt.push(popisekCS(txt, Math.cos(a) * rt, Math.sin(a) * rt, 3, q.fi - 90));
      }
      // stupnice délky na lůžku (od tečného bodu x = 0), čárky po 5 mm, čísla po 20 mm
      const ys = bed[2] + 1.2;
      for (let x = -5; x > bed[0] + 2; x -= 5) {
        if (x > bed[1] - 1) continue;
        const dl = x % 10 === 0 ? 3 : 1.8;
        vyrytL.push(kk(CS.hull([kruh(0.3, x, ys, 8), kruh(0.3, x, ys + dl, 8)])));
        if (x % 20 === 0 && x - 4 > bed[0]) vyrytL.push(popisekCS(String(-x), x, ys + dl + 2.4, 2.6));
      }
      const zakladna = rozdil(unie(plus), minus.concat(vyryj(vyryt, tb), vyryj(vyrytL, ztop)));
      // páka: náboj kolem trnu, rameno, ohýbací kolík
      const rh = g.rh, w = P.sirka;
      const rameno = kk(CS.hull([kruh(rh, 0, 0), kruh(w / 2, g.L - w / 2, 0)]));
      const pk = rozdil(unie([vysun(rameno, 0, tl), valec(P.kolikR, tl - 0.01, tl + d + 2, g.a, 0)]), [valecDira(P.r + P.vule / 2, -0.01, tl + 0.01)]);
      const kolik = valec(P.dorazD / 2, 0, tb + tl + 2);
      return [
        { m: zakladna, jmeno: 'zakladna', nazev: 'Základna s trnem a dorazy', barva: BARVY.zakladna },
        { m: pk, jmeno: 'paka', nazev: 'Páka s ohýbacím kolíkem', barva: BARVY.paka },
        { m: kolik, jmeno: 'dorazovy_kolik', nazev: 'Dorazový kolík', barva: BARVY.kolik, ks: 2 },
      ];
    }

    /* ---------- navíjecí trn ---------- */
    function trn() {
      const P = p.trn, g = o.trn, rt = g.rt;
      // trn (tiskne se nastojato): klika dole, ruční čep, hřídel, ložisková část v držáku, navíjecí část
      const arm = kk(CS.hull([kruh(g.Rb + 4, 0, 0), kruh(6, P.klika, 0)]));
      const casti = [vysun(arm, 0, g.zArm), valec(5, g.zArm - 0.01, g.zArm + g.rukojet, P.klika, 0),
        valec(g.Rb, g.zArm - 0.01, g.zNav + 0.01), valec(rt, g.zNav, g.zNav + g.delkaNav - Math.min(1, rt * 0.4)),
        kuzel(rt, rt - Math.min(1, rt * 0.4), g.zNav + g.delkaNav - Math.min(1, rt * 0.4), g.zNav + g.delkaNav)];
      const minus = [];
      const zd = g.zNav + 1.5 + (d + 0.3) / 2;
      if (rt > (d + 0.3) / 2 + 0.6) minus.push(diraVodorovna('x', (d + 0.3) / 2, 0, zd, -rt - 1, rt + 1));
      if (P.typ === 'tlacna' && g.stoupani > d * 1.15) {
        // drážka V: osová šířka na povrchu wax, hloubka 0,4·wax → boky 38,7° od svislice (tisk nastojato bez podpor)
        const wax = Math.min(g.stoupani - 0.6, 1.1 * d), del = Math.min(d / 2, 0.4 * wax), beta = Math.PI * wax / g.stoupani;
        const H = g.Lnav, z0 = g.zNav + 1.5 + d, venku = 0.4, thMax = Math.min(Math.PI * 0.95, beta * (del + venku) / del), Ro = rt - del + del * thMax / beta;
        if (H > 1 && rt - del > 0.8) {
          // profil v polárních souřadnicích (poloměr lineárně s úhlem) – po zkroucení dá v osovém řezu drážku V
          const pr = [], nb = 24;
          for (let i = 0; i <= nb; i++) { const th = -thMax + 2 * thMax * i / nb, rr = rt - del + del * Math.abs(th) / beta; pr.push([rr * Math.cos(th), rr * Math.sin(th)]); }
          for (let i = nb; i >= 0; i--) { const th = -thMax + 2 * thMax * i / nb; pr.push([(Ro + 1) * Math.cos(th), (Ro + 1) * Math.sin(th)]); }
          let pl = 0; for (let i = 0; i < pr.length; i++) { const [a1, b1] = pr[i], [a2, b2] = pr[(i + 1) % pr.length]; pl += a1 * b2 - a2 * b1; }
          const notch = poly(pl < 0 ? pr.reverse() : pr);
          const nd = Math.max(8, Math.ceil(H / g.stoupani * 360 / (deg(2 * thMax) / nb)));
          minus.push(kk(kk(notch.extrude(H, nd, -360 * H / g.stoupani)).translate([0, 0, z0])));
        }
      }
      const trnM = rozdil(unie(casti), minus);
      // držák: blok s vodorovným ložiskem (osa y), patka se dvěma šrouby, boční stěna s vodicím otvorem drátu
      const Bw = g.Bw, Tb = g.Tb, zc = g.zc, H = zc + g.Rb + 6;
      const xw0 = rt + d + 1.2, xw1 = xw0 + 4, Lf = 10;
      const plus = [kvadr(-Bw / 2, 0, 0, Bw / 2, Tb, H), kvadr(-Bw / 2 - 16, 0, 0, Bw / 2 + 16, Tb, 4), kvadr(xw0, Tb - 0.01, 0, xw1, Tb + Lf, zc + rt + d + 4)];
      const mns = [diraVodorovna('y', g.Rb + P.vule / 2, 0, zc, -0.01, Tb + 0.01),
        diraVodorovna('x', (d + 0.4) / 2, Tb + Lf / 2, zc + rt + d / 2, xw0 - 0.01, xw1 + 0.01)];
      for (const x of [-Bw / 2 - 8, Bw / 2 + 8]) mns.push(valecDira(2.2, -0.01, 4.01, x, Tb / 2));
      const drzak = rozdil(unie(plus), mns);
      return [
        { m: trnM, jmeno: 'trn', nazev: 'Navíjecí trn s klikou', barva: BARVY.trn },
        { m: drzak, jmeno: 'drzak', nazev: 'Držák trnu s vodicím otvorem', barva: BARVY.drzak },
      ];
    }

    /* ---------- kalibrační vzorek ---------- */
    function kalibrace() {
      const g = o.kal, tl = 4, hl = Math.min(p.drazka.hloubka, tl - 1), W = g.W, H = g.H;
      const yk = g.Hk / 2 + 4, ydr = g.Hk + 14;   // řada kolíků dole, drážky nahoře
      const plus = [kvadr(0, 0, 0, W, H, tl)], minus = [], vyryt = [];
      for (const q of g.drazky) {
        minus.push(vysun(pas([[q.x, ydr], [q.x, ydr + g.delkaDr]], q.w), tl - hl, tl + 0.01));
        vyryt.push(popisekCS(fmt(q.v, 2), q.x, ydr - 4, 2.6, 0));
      }
      for (const k of g.kol) {
        const cx = k.cx, cy = yk;
        k.cy = cy;
        plus.push(valec(k.rTisk, tl - 0.01, tl + d + 2, cx, cy));
        // opěrný kolík pod drátem vlevo (drát přichází zleva v y = cy − R)
        plus.push(valec(2, tl - 0.01, tl + d + 2, cx - k.rTisk - 9, cy - k.R - d / 2 - 2.15));
        // vějíř úhloměru odpružení: od konce oblouku (cx + R, cy) šikmo nahoru po 5°
        for (let i = 0; i <= 4; i++) {
          const a = rad(90 - 5 * i), L = 14 - (i % 2 ? 3 : 0), x0 = cx + k.R + 1.2 * Math.cos(a), y0 = cy + 2 + 1.2 * Math.sin(a);
          vyryt.push(kk(CS.hull([kruh(0.28, x0, y0, 8), kruh(0.28, x0 + L * Math.cos(a), y0 + L * Math.sin(a), 8)])));
        }
        vyryt.push(popisekCS('0', cx + k.R + 1.6, cy + 19, 2.2), popisekCS('20', cx + k.R + 1.2 + 14 * Math.cos(rad(70)) + 3.5, cy + 2 + 14 * Math.sin(rad(70)), 2.2));
        vyryt.push(popisekCS('R' + fmt(k.r, 2), cx, cy - k.R - d - 7, 2.6));
      }
      minus.push(...vyryj(vyryt, tl));
      return [{ m: rozdil(unie(plus), minus), jmeno: 'kalibrace', nazev: 'Kalibrační vzorek', barva: BARVY.kalibrace }];
    }

    try {
      let r;
      switch (p.druh) {
        case 'drazka': r = drazka(); break;
        case 'paka': r = paka(); break;
        case 'trn': r = trn(); break;
        case 'kalibrace': r = kalibrace(); break;
        default: r = deska();
      }
      if (volby.kalibrace) r = kalibrace();
      const dily = r.map(x => Object.assign(sit(kk, x.m, x.jmeno, x.nazev, x.barva), { ks: x.ks || 1, info: x.info || {} }));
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
  /** Transformace sítě: otočení kolem x, pak kolem z (stupně), pak posun. */
  function transformuj(d, { rx = 0, rz = 0, dx = 0, dy = 0, dz = 0 } = {}) {
    const P = new Float32Array(d.poz.length), cx = Math.cos(rad(rx)), sx = Math.sin(rad(rx)), cz = Math.cos(rad(rz)), sz = Math.sin(rad(rz));
    for (let i = 0; i < P.length; i += 3) {
      let x = d.poz[i], y = d.poz[i + 1], z = d.poz[i + 2];
      const y1 = y * cx - z * sx, z1 = y * sx + z * cx; y = y1; z = z1;
      const x2 = x * cz - y * sz, y2 = x * sz + y * cz; x = x2; y = y2;
      P[i] = x + dx; P[i + 1] = y + dy; P[i + 2] = z + dz;
    }
    return Object.assign({}, d, { poz: P });
  }
  /** Úseky drátu v rozpracovaném stavu: ohyby v pořadí ohýbání do kroku krok (necelé = část úhlu), zbytek rovně.
      Při ohýbání od konce se počítá od konce drátu (pevná část zůstává na místě). */
  function rozpracovane(o, krok) {
    const us = o.tv.useky, g = o.g, n = g.ohyby.length, poradi = o.poradi.kroky.map(s => s.ohyb);
    const hotovo = new Map();
    poradi.forEach((j, i) => { hotovo.set(j, Math.max(0, Math.min(1, krok - i))); });
    const mapa = []; let jj = 0;
    us.forEach((u, i) => { mapa[i] = Math.abs(u.uhel) > 1e-9 ? jj++ : -1; });
    const upr = us.map((u, i) => {
      if (mapa[i] < 0) return Object.assign({}, u);
      const f = hotovo.has(mapa[i]) ? hotovo.get(mapa[i]) : 1;
      return { L: u.L, uhel: u.uhel * f, r: u.r, zbytek: (1 - f) * (u.r + o.d / 2) * rad(Math.abs(u.uhel)) };
    });
    // nedokončená část oblouku se přidá jako rovný úsek za ohyb (délka drátu se zachová)
    const lin = [];
    upr.forEach((u, i) => {
      lin.push({ L: u.L + (i > 0 && upr[i - 1].zbytek ? upr[i - 1].zbytek : 0), uhel: u.uhel, r: u.r });
    });
    if (upr.length && upr[upr.length - 1].zbytek) lin.push({ L: upr[upr.length - 1].zbytek, uhel: 0, r: 0 });
    if (o.poradi.smer === 'konec' && n) {
      // od konce: obrácený seznam, start v konci drátu
      const rev = [], L = lin;
      for (let i = L.length - 1; i >= 0; i--) rev.push({ L: L[i].L, uhel: i > 0 ? -L[i - 1].uhel : 0, r: i > 0 ? L[i - 1].r : 0 });
      const gg = T.geometrie(rev, o.d, { x0: g.konec[0], y0: g.konec[1], smer0: deg(g.smerKonec) + 180 });
      return T.vzorkuj(gg, 4);
    }
    const gg = T.geometrie(lin, o.d, { x0: g.zacatek[0], y0: g.zacatek[1], smer0: deg(g.smerZacatek) });
    return T.vzorkuj(gg, 4);
  }
  /** Drát v sestavě (3D lomená čára [x,y,z]) pro animaci. krok = 0…počet ohybů (desetinné = rozpracovaný ohyb). */
  function dratSestavy(p, o, krok) {
    const d = p.drat.d;
    if (p.druh === 'deska' || p.druh === 'drazka') {
      const z = p.druh === 'deska' ? p.deska.tl + d / 2 + 0.05 : p.drazka.tl - Math.min(p.drazka.hloubka, p.drazka.tl - 0.8) + d / 2 + 0.05;
      return rozpracovane(o, krok === undefined ? o.g.ohyby.length : krok).map(([x, y]) => [x, y, z]);
    }
    if (p.druh === 'paka') {
      const g = o.paka, a = rad(Math.max(0, Math.min(1, krok === undefined ? 1 : krok)) * pakaUhel(p, o)), R = g.R, z = p.paka.zakladna + p.paka.tl + d / 2 + 0.05;
      const out = [], Lf = g.L * 0.7;
      out.push([g.x0 + 4, g.yw, z], [0, g.yw, z]);
      const n = Math.max(2, Math.ceil(deg(a) / 4));
      for (let i = 1; i <= n; i++) { const f = -Math.PI / 2 + a * i / n; out.push([R * Math.cos(f), R * Math.sin(f), z]); }
      const f = -Math.PI / 2 + a, e = [R * Math.cos(f), R * Math.sin(f)];
      out.push([e[0] + Lf * Math.cos(f + Math.PI / 2), e[1] + Lf * Math.sin(f + Math.PI / 2), z]);
      return out;
    }
    if (p.druh === 'trn') {
      // trn v sestavě leží osou podél y (viz sestava): závity od čela držáku
      const g = o.trn, Rm = g.rt + d / 2, f = krok === undefined ? 1 : Math.max(0, Math.min(1, krok));
      const zav = p.trn.zavitu * f, n = Math.max(2, Math.ceil(zav * 36)), out = [];
      const y0 = g.Tb + 1.5 + d / 2, zc = g.zc;
      for (let i = 0; i <= n; i++) { const t = zav * i / n, a = TAU * t; out.push([-Rm * Math.sin(a), y0 + g.stoupani * t, zc + Rm * Math.cos(a)]); }
      const k = out[out.length - 1];
      out.push([k[0] + 60, k[1], k[2]]);
      return out;
    }
    return null;
  }
  const pakaUhel = (p, o) => { const dz = o.paka.dorazy.filter(q => !q.kolize && !q.mimo); return dz.length ? dz[dz.length - 1].ohyb : 90; };
  /** Sestava pro náhled: díly v poloze použití. krok = stav animace. */
  function sestava(p, model, krok) {
    const o = model.o, out = [];
    if (p.druh === 'paka') {
      const z = model.dily.find(x => x.jmeno === 'zakladna'), pk = model.dily.find(x => x.jmeno === 'paka'), kol = model.dily.find(x => x.jmeno === 'dorazovy_kolik');
      const uhel = Math.max(0, Math.min(1, krok === undefined ? 0 : krok)) * pakaUhel(p, o);
      out.push(z, transformuj(pk, { rz: -90 + uhel, dz: p.paka.zakladna }));
      const dz = o.paka.dorazy.filter(q => !q.kolize && !q.mimo);
      if (dz.length && kol) { const q = dz[dz.length - 1]; out.push(transformuj(kol, { dx: q.x, dy: q.y })); }
    } else if (p.druh === 'trn') {
      const trnD = model.dily.find(x => x.jmeno === 'trn'), dr = model.dily.find(x => x.jmeno === 'drzak'), g = o.trn;
      out.push(dr);
      // trn: osa z → osa y, ložisková část v bloku držáku (y 0…Tb)
      out.push(transformuj(trnD, { rx: -90, dy: -g.zBlok, dz: g.zc }));
    } else out.push(...model.dily.filter(x => !/^navlek/.test(x.jmeno)));
    return { dily: out, drat: dratSestavy(p, o, krok) };
  }

  /* ---------------- kontroly ---------------- */
  function kontroly(p, oo) {
    const H = [], o = oo || odvozene(p), d = p.drat.d, mat = o.mat;
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    const tvarovy = ['deska', 'drazka'].includes(p.druh) || (p.druh === 'paka' && p.paka.dorazy === 'tvar');
    const poleR = p.tvar.zdroj === 'useky' ? 'tvar.useky' : 'tvar.r';
    if (tvarovy) {
      if (!o.g.segs.length || o.g.osa < d) hl('chyba', 'Tvar drátu je prázdný – zadejte úseky, nakreslete čáru nebo vyberte předlohu.', p.tvar.zdroj === 'text' ? 'tvar.text' : 'tvar.zdroj');
      if (p.tvar.zdroj === 'body' && p.tvar.body.length < 2) hl('chyba', 'Kresba má méně než 2 body – klikněte do plochy v záložce ✏️ Tvar nebo nahrajte SVG.', 'tvar.zdroj');
      // nejmenší poloměr ohybu
      const rmin = mat.rmin * d;
      const male = o.ohyby.filter(x => x.r < rmin - 1e-6);
      if (male.length) {
        const nej = Math.min(...male.map(x => x.r));
        const opr = p.tvar.zdroj === 'useky'
          ? { text: `poloměry na ${fmt(rmin, 2)} mm`, zmeny: { 'tvar.useky': p.tvar.useky.map(u => Object.assign({}, u, Math.abs(u.uhel) > 1e-9 && u.r < rmin ? { r: Math.round(rmin * 100) / 100 } : {})) } }
          : (p.tvar.r < rmin - 1e-6 ? { text: `vnitřní poloměr ${fmt(rmin, 2)} mm`, pole: 'tvar.r', hodnota: Math.round(rmin * 100) / 100 } : undefined);
        const mekke = p.tvar.zdroj === 'text' && mat.rmin <= 0.5;   // vratné ohyby nápisu v měkkém drátu (měď, měkká ocel)
        hl(mekke ? 'info' : 'varovani', `${male.length} ${male.length === 1 ? 'ohyb má' : 'ohybů má'} vnitřní poloměr menší než ${fmt(mat.rmin, 1)} × Ø = ${fmt(rmin, 2)} mm (nejmenší ${fmt(nej, 2)} mm) – ${mat.nazev} může prasknout nebo se zlomit. Typické – ověřit.`, poleR, opr);
      }
      const pruz = o.ohyby.filter(x => x.pruzny);
      if (pruz.length) hl('varovani', `${pruz.length} ${pruz.length === 1 ? 'oblouk je' : 'oblouků je'} tak velký, že se drát ohne jen pružně a vrátí se (poloměr ≥ ${fmt(Math.min(...pruz.map(x => x.R)), 0)} mm u Ø ${fmt(d, 2)} mm, ${mat.nazev}). Pomůže drážková šablona s přeohnutím, měkčí drát nebo menší poloměr.`, poleR);
      const velke = o.ohyby.filter(x => !x.pruzny && x.K < 0.5);
      if (velke.length) hl('info', `${velke.length} ${velke.length === 1 ? 'ohyb' : 'ohybů'} silně odpruží (přeohnout o víc než 2×). Úhly ohýbání jsou v záložce 🧮 Ohyby.`, 'drat.kompenzace');
      if (o.krizeni) hl('info', `Drát se ${o.krizeni}× kříží sám se sebou – v rovinném přípravku ho na křížení přeložte přes sebe.`);
      if (o.prirez > 3000) hl('info', `Přířez drátu ${fmt(o.prirez / 1000, 2)} m – dlouhý drát se ohýbá těžko, rozdělte tvar.`, 'tvar.zdroj');
    }
    if (p.druh === 'deska') {
      const D = p.deska;
      if (o.pruchody.length) hl('chyba', `Drát prochází ${o.pruchody.length} ${o.pruchody.length === 1 ? 'kolíkem' : 'kolíky'} (ohyb uvnitř jiného oblouku) – na desce s kolíky nejde ohnout. Použijte drážkovou šablonu.`, 'druh',
        { text: 'drážková šablona', pole: 'druh', hodnota: 'drazka' });
      const male = o.koliky.filter(k => D.kolik === 'tistene' && k.r < 0.75);
      if (male.length) hl('varovani', `${male.length} ${male.length === 1 ? 'kolík by měl' : 'kolíků by mělo'} poloměr pod 0,75 mm – tiskne se r 0,75 (ohyb vyjde větší). Pro ostré ohyby použijte otvory pro ocelové kolíky.`, 'deska.kolik',
        { text: 'otvory pro kolíky', pole: 'deska.kolik', hodnota: 'otvory' });
      if (D.kolik === 'tistene') {
        const tenke = o.koliky.filter(k => k.rTisk < 1.5 && D.vyska > 4 * k.rTisk + 2);
        if (tenke.length) hl('varovani', `Tištěné kolíky r < 1,5 mm s výškou ${fmt(D.vyska, 1)} mm se snadno ulomí – snižte výšku nebo použijte ocelové kolíky.`, 'deska.vyska');
        const lim = o.koliky.reduce((m, k) => Math.max(m, k.limec), 0);
        if (D.vyska < d + 0.3 + lim) hl('chyba', `Kolíky jsou nízké: drát Ø ${fmt(d, 2)}${lim ? ` pod límcem ${fmt(lim, 2)}` : ''} potřebuje výšku aspoň ${fmt(d + 0.3 + lim, 2)} mm.`, 'deska.vyska',
          { text: `výška ${fmt(Math.ceil((d + 0.8 + lim) * 2) / 2, 1)} mm`, pole: 'deska.vyska', hodnota: Math.ceil((d + 0.8 + lim) * 2) / 2 });
      } else {
        const mensi = o.koliky.filter(k => k.r < D.kolikD / 2 - 0.05);
        if (mensi.length) hl('varovani', `${mensi.length} ${mensi.length === 1 ? 'ohyb má' : 'ohybů má'} menší poloměr (${fmt(Math.min(...mensi.map(k => k.r)), 2)}) než ocelový kolík Ø ${fmt(D.kolikD, 1)} – ohyb vyjde větší. Zvolte tenčí kolík.`, 'deska.kolikD',
          { text: `kolík Ø ${fmt(Math.max(1, 2 * Math.min(...mensi.map(k => k.r))), 1)}`, pole: 'deska.kolikD', hodnota: Math.max(1, Math.round(2 * Math.min(...mensi.map(k => k.r)) * 10) / 10) });
        if (D.vyska < d + 0.5) hl('chyba', `Návleky a kolíky musí nad deskou vyčnívat víc než Ø drátu (${fmt(d, 2)} mm).`, 'deska.vyska', { text: `výška ${fmt(d + 3, 1)} mm`, pole: 'deska.vyska', hodnota: d + 3 });
      }
      // překrývající se kolíky
      let prek = 0;
      for (let i = 0; i < o.koliky.length; i++) for (let j = i + 1; j < o.koliky.length; j++) {
        const a = o.koliky[i], b = o.koliky[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) < a.rv + b.rv + 0.4) prek++;
      }
      if (prek) hl('info', `${prek} ${prek === 1 ? 'dvojice kolíků se dotýká' : 'dvojic kolíků se dotýká'} – spojí se do tvarového bloku (formy).`);
      const kol = o.poradi.kolizi;
      if (kol) {
        const tisk = D.kolik === 'tistene';
        hl('info', tisk
          ? `Při ohýbání ${NAZVY.poradi[o.poradi.smer]} se volný konec drátu ${kol}× otáčí přes pevný kolík nebo doraz – přeneste ho nad ním (seznam v záložce 🧮 Ohyby), nebo použijte otvory pro ocelové kolíky, které se vkládají postupně.`
          : `Při ohýbání ${NAZVY.poradi[o.poradi.smer]} je potřeba ${kol}× vytáhnout už použitý kolík (seznam v záložce 🧮 Ohyby).`, 'deska.kolik',
        tisk ? { text: 'otvory pro kolíky', pole: 'deska.kolik', hodnota: 'otvory' } : undefined);
      }
      if (D.doraz && o.g.uzavreny) hl('info', 'Uzavřený tvar: doraz začátku by překážel konci drátu – vynechán, začátek je označený S.');
      if (o.dorazVynechan) hl('info', 'Doraz začátku by překážel kolíku nebo drátu – vynechán, začátek je označený S.', 'deska.doraz');
    }
    if (p.druh === 'drazka') {
      const D = p.drazka;
      if (D.hloubka < 0.5 * d) hl('varovani', `Drážka hloubky ${fmt(D.hloubka, 2)} mm je mělká na drát Ø ${fmt(d, 2)} – drát z ní vyskočí (doporučeno ≥ ${fmt(0.6 * d, 2)} mm).`, 'drazka.hloubka',
        { text: `hloubka ${fmt(0.7 * d, 2)} mm`, pole: 'drazka.hloubka', hodnota: Math.round(0.7 * d * 100) / 100 });
      if (D.hloubka > D.tl - 0.8) hl('varovani', `Drážka je hlubší než deska dovolí (${fmt(D.tl - 0.8, 1)} mm) – zkrátí se.`, 'drazka.hloubka');
      if (o.sousede && o.sousede.vzdalenost < o.drazkaW + 0.8) hl(o.sousede.vzdalenost < o.drazkaW ? 'varovani' : 'info',
        o.sousede.vzdalenost < o.drazkaW ? `Části drátu jsou od sebe jen ${fmt(o.sousede.vzdalenost, 2)} mm (osa) – drážky splývají. Zvětšete tvar nebo písmo.` : `Stěna mezi drážkami je jen ${fmt(o.sousede.vzdalenost - o.drazkaW, 2)} mm.`, p.tvar.zdroj === 'text' ? 'tvar.vyska' : 'tvar.A');
    }
    if (p.druh === 'paka') {
      const P = p.paka, g = o.paka;
      if (P.r < mat.rmin * d - 1e-6) hl('varovani', `Trn r ${fmt(P.r, 2)} mm je pod nejmenším poloměrem ohybu ${fmt(mat.rmin * d, 2)} mm (${fmt(mat.rmin, 1)} × Ø, ${mat.nazev}).`, 'paka.r',
        { text: `trn r ${fmt(mat.rmin * d, 2)}`, pole: 'paka.r', hodnota: Math.round(mat.rmin * d * 100) / 100 });
      if (P.r < 1.5) hl('varovani', 'Tištěný trn r < 1,5 mm se ulomí – pro ostré ohyby navrtejte ocelový kolík.', 'paka.r');
      const dz = g.dorazy.filter(q => !q.kolize && !q.mimo);
      if (!dz.length) hl('chyba', 'Žádný dorazový otvor – zadejte úhly nebo krok.', P.dorazy === 'seznam' ? 'paka.seznam' : 'paka.krok');
      const kol = g.dorazy.filter(q => q.kolize).length, mimo = g.dorazy.filter(q => q.mimo).length;
      if (kol) hl('info', `${kol} ${kol === 1 ? 'doraz se nevejde' : 'dorazů se nevejde'} vedle sousedního – vynechány (zvětšete krok nebo délku páky).`, 'paka.krok');
      if (mimo) hl('info', `${mimo} ${mimo === 1 ? 'úhel je' : 'úhlů je'} i s přeohnutím za dorazem lůžka (víc než ~210°) – vynechány.`, 'paka.max');
      if (P.dorazy === 'seznam') { const c = ctiSeznam(P.seznam, 1, P.max, 24); if (c.chyby.length) hl('varovani', `Neplatné úhly: ${c.chyby.join(', ')} (povoleno 1–${fmt(P.max, 0)}°).`, 'paka.seznam'); }
      if (g.Fruka > 150) hl('varovani', `Ohyb drátu Ø ${fmt(d, 2)} (${mat.nazev}) potřebuje na konci páky ≈ ${fmt(g.Fruka, 0)} N – prodlužte páku nebo použijte svěrák.`, 'paka.delka');
      const sm = MATERIALY[p.tisk.material].sigma;
      if (g.sigKolik > sm) hl('varovani', `Ohýbací kolík r ${fmt(P.kolikR, 1)} je namáhán ≈ ${fmt(g.sigKolik, 0)} MPa (${p.tisk.material} snese ~${sm} MPa) – zvětšete ho nebo vložte ocelový čep.`, 'paka.kolikR',
        { text: 'kolík r 6', pole: 'paka.kolikR', hodnota: 6 });
    }
    if (p.druh === 'trn') {
      const P = p.trn, g = o.trn;
      if (g.C < 4) hl('varovani', `Index pružiny D/d = ${fmt(g.C, 1)} je malý (< 4) – drát se na trnu těžko vine a může prasknout.`, 'trn.Di');
      if (g.C > 16) hl('info', `Index pružiny D/d = ${fmt(g.C, 1)} je velký (> 16) – pružina bude měkká a nestabilní.`, 'trn.Di');
      if (P.Di / 2 < mat.rmin * d) hl('varovani', `Vnitřní Ø ${fmt(P.Di, 2)} je pod nejmenším ohybem ${fmt(2 * mat.rmin * d, 2)} mm.`, 'trn.Di');
      if (g.K < 0.25) hl('varovani', `Silné odpružení (pružina se rozvine na ${fmt(1 / Math.max(g.K, 0.01), 1)}× trnu) – trn vychází Ø ${fmt(2 * g.rt, 2)} mm. Ověřte zkušebním navinutím.`, 'trn.Di');
      if (g.rt < 1) hl('varovani', `Trn Ø ${fmt(2 * g.rt, 2)} mm je na tisk příliš tenký – použijte ocelovou tyč (vrták) téhož průměru.`, 'trn.Di');
      if (P.typ === 'tlacna' && P.stoupani < d * 1.15) hl('info', 'Stoupání je skoro Ø drátu – šroubová drážka se nevyrobí, závity se vinou těsně.', 'trn.stoupani');
      if (g.vyska > 250) hl('varovani', `Trn je vysoký ${fmt(g.vyska, 0)} mm – tiskne se nastojato, zkraťte pružinu nebo ji navíjejte nadvakrát.`, 'trn.zavitu');
    }
    if (p.druh === 'kalibrace') {
      const k = o.kal;
      if (k.vule.chyby.length) hl('varovani', `Neplatné vůle: ${k.vule.chyby.join(', ')}.`, 'kalibrace.vule');
      if (k.nas.chyby.length) hl('varovani', `Neplatné násobky Ø: ${k.nas.chyby.join(', ')}.`, 'kalibrace.polomery');
      if (k.W > p.tisk.podlozka) hl('varovani', `Vzorek je široký ${fmt(k.W, 0)} mm – nevejde se na podložku, ubírejte položky.`, 'kalibrace.polomery');
    }
    if (['deska', 'drazka'].includes(p.druh) && o.dlazdic > 1) hl('info', `Deska ${fmt(o.obdelnik[1] - o.obdelnik[0], 0)} × ${fmt(o.obdelnik[3] - o.obdelnik[2], 0)} mm je větší než podložka – rozdělí se na ${o.dlazdic} díly (přišroubujte na podkladovou desku).`, 'tisk.podlozka');
    return H;
  }

  /* ---------------- rozbor modelu ---------------- */
  function rozborDilu(p, model) { return model.dily.map(d => Object.assign({ d }, G.rozborTisku(tiskovaPoloha(d), p.tisk.uhel))); }
  function kontrolyModelu(p, model) {
    const H = [];
    for (const { d, previs, most } of rozborDilu(p, model)) {
      if (previs > 3) H.push({ uroven: 'varovani', pole: [], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(previs, 0)} mm² – potřebuje podpory.` });
      if (most > 0.5) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy ${fmt(most, 0)} mm² – tiskárna je přemostí.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa.` });
      const b = G.obal(tiskovaPoloha(d).poz);
      if (Math.max(b[3] - b[0], b[4] - b[1]) > p.tisk.podlozka + 0.01) H.push({ uroven: 'varovani', pole: ['tisk.podlozka'], text: `${d.nazev} (${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} mm) se na podložku nevejde.` });
    }
    return H;
  }

  /* ---------------- kusovník ---------------- */
  function kusovnik(p, model) {
    const r = [], mat = MATERIALY[p.tisk.material], o = model.o, d = p.drat.d;
    for (const x of model.dily) {
      const b = G.obal(tiskovaPoloha(x).poz);
      r.push({ druh: 'tisk', nazev: x.nazev, ks: x.ks, g: x.objem * mat.hustota / 1000, rozmer: `${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} × ${fmt(b[5] - b[2], 1)}` });
    }
    const drat = o.mat.nazev + ` Ø ${fmt(d, 2)}`;
    if (p.druh === 'trn') r.push({ druh: 'nakup', nazev: `Drát ${drat}`, ks: 1, pozn: `≈ ${fmt(o.trn.delkaDratu + p.drat.pridavek, 0)} mm na pružinu (závity${p.trn.typ === 'tazna' ? ' + očka' : ''})` });
    else if (p.druh !== 'kalibrace') r.push({ druh: 'nakup', nazev: `Drát ${drat}`, ks: 1, pozn: `přířez ${fmt(o.prirez, 0)} mm (rozvinutá ${fmt(o.delka, 1)} + ${fmt(p.drat.pridavek, 0)}), ${fmt(o.hmotnostDratu, 1)} g` });
    if (p.druh === 'deska' && p.deska.kolik === 'otvory') r.push({ druh: 'nakup', nazev: `Ocelový kolík / hřeb Ø ${fmt(p.deska.kolikD, 1)} (nebo vrták, šroub)`, ks: o.koliky.length, pozn: `délka ≥ ${fmt(p.deska.tl + p.deska.vyska, 0)} mm` });
    const sr = model.dily.reduce((s, x) => s + ((x.info && x.info.sroubu) || 0), 0), sd = p.druh === 'drazka' ? p.drazka.sroub : p.deska.sroub;
    if (sr && sd) r.push({ druh: 'nakup', nazev: `Vrut se zápustnou hlavou Ø ${fmt(sd, 1)}`, ks: sr, pozn: 'deska na podkladové prkno / ponk' });
    if (p.druh === 'paka' && p.paka.r >= 3.6) r.push({ druh: 'nakup', nazev: 'Vrut Ø 4 × 12 + podložka Ø 12', ks: 1, pozn: 'do trnu shora, drží páku dole' });
    if (p.druh === 'paka') r.push({ druh: 'nakup', nazev: 'Svěrka nebo 2 vruty', ks: 1, pozn: 'základnu připevněte k ponku' });
    if (p.druh === 'trn') r.push({ druh: 'nakup', nazev: 'Šroub M4 nebo vrut Ø 4', ks: 2, pozn: 'držák trnu na ponk (nebo upnout do svěráku)' });
    return r;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const o = odvozene(p), d = p.drat.d;
    let t = NAZVY.druh[p.druh];
    if (['deska', 'drazka'].includes(p.druh)) t += ` · ${p.tvar.zdroj === 'predloha' ? T.PREDLOHY[p.tvar.predloha].nazev : NAZVY.zdroj[p.tvar.zdroj].split(' (')[0]} · ${o.g.ohyby.length} ohybů · přířez ${fmt(o.prirez, 0)} mm`;
    if (p.druh === 'trn') t += ` · ${NAZVY.trn[p.trn.typ].split(' (')[0]} Ø ${fmt(p.trn.Di, 1)} × ${p.trn.zavitu} z.`;
    if (p.druh === 'paka') t += ` · trn r ${fmt(p.paka.r, 1)} · ${o.paka.dorazy.filter(q => !q.kolize && !q.mimo).length} dorazů`;
    return `${t} · ${T.DRATY[p.drat.material].nazev.split(' (')[0]} Ø ${fmt(d, 2)}`;
  }
  const TYP = 'ohyb_dratu';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Ohýbání drátu');

  const API = {
    AKTUALIZACE, MATERIALY, NAZVY, BARVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, T,
    normalizuj, predvolba, ctiSeznam, tvarProjektu, odvozene, geometriePaky, geometrieTrnu, geometrieKalibrace,
    postav, sit, kusy, tiskovaPoloha, transformuj, rozpracovane, dratSestavy, sestava, pakaUhel,
    kontroly, kontrolyModelu, rozborDilu, kusovnik, popis, ulozProjekt, nactiProjekt, segmenty, zaoblenyObdelnik,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal,
  };
  if (uzel) module.exports = API; else window.OHYB = API;
})();
