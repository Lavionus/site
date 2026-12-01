/* Křivítka – rýsovací křivítka a šablony k 3D tisku: jádro generátoru (bez DOM a bez three.js, spustitelné v node).
   Druhy: křivítko podle křivky (kuželosečky, spirály, klotoida, Bézier, lodní spline, vlastní funkce), sada French curve,
   elipsová a kružnicová šablona, kalibrační vzorek. Deska leží v rovině XY, z = 0 je spodní plocha (na papíře i na podložce).

   Kompenzace hrotu: hrana desky je ve vzdálenosti r (poloměr hrotu) od křivky – střed hrotu pak jede přesně po křivce.
   Deska = pás podél křivky (šířka w, na straně „strana“ vzhledem ke směru parametru) mínus tah křivky o poloměru r
   (obálka disků = offset bez smyček; kde je poloměr křivosti na straně desky menší než r, hrot křivku zaoblí – kontrola hlásí).
   Profil hrany: zkosení nahoře (odvalení obálky kužele) a/nebo stupínek dole proti rozpití inkoustu (45°, tisk bez podpor).
   Typické průměry hrotů: z paměti, stav 12/2026 – ověřit měřením (kalibrační vzorek). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const KR = uzel ? require('./krivky.js') : window.KRIV_KRIVKY;
  const PIS = uzel ? require('./pismo.js') : window.KRIV_PISMO;
  const fmt = G.fmt, kopie = G.kopie;
  const TAU = 2 * Math.PI, rad = x => x * Math.PI / 180;
  const AKTUALIZACE = '12/2026';

  /* ---------------- tabulky (typické hodnoty – ověřit měřením) ---------------- */
  /** Ø dotyku hrotu s hranou (mm) – čára vede o polovinu dál od hrany. */
  const HROTY = {
    mikro03: { nazev: 'mikrotužka 0,3', prumer: 0.4 },
    mikro05: { nazev: 'mikrotužka 0,5', prumer: 0.6 },
    mikro07: { nazev: 'mikrotužka 0,7', prumer: 0.8 },
    tuzka: { nazev: 'ořezaná tužka (ostrá)', prumer: 0.7 },
    liner: { nazev: 'liner / technické pero 0,3–0,35 (trubička)', prumer: 0.8 },
    liner05: { nazev: 'liner 0,5 (trubička)', prumer: 1.0 },
    propiska: { nazev: 'kuličková propiska', prumer: 1.1 },
    fix: { nazev: 'fix / popisovač', prumer: 2.0 },
    zadny: { nazev: 'bez kompenzace (hrana = křivka)', prumer: 0 },
    vlastni: { nazev: 'vlastní průměr', prumer: 0 },
  };
  const MATERIALY = { PLA: { nazev: 'PLA', hustota: 1.24 }, PETG: { nazev: 'PETG', hustota: 1.27 }, ABS: { nazev: 'ABS / ASA', hustota: 1.05 } };
  const NAZVY = {
    druh: { krivka: 'křivítko', french: 'sada French curve', elipsy: 'elipsová šablona', kruznice: 'kružnicová šablona', kalibrace: 'kalibrační vzorek' },
    strana: { vlevo: 'vlevo od křivky', vpravo: 'vpravo od křivky' },
    profil: { zkoseni: 'zkosení nahoře (tužka)', stupinek: 'stupínek dole (inkoust)', oboji: 'zkosení + stupínek', rovna: 'rovná hrana' },
    znacky: { razene: 'ražené', vystouple: 'vystouplé', zadne: 'bez značek' },
    pocatek: { vrchol: 'od vrcholu', zacatek: 'od začátku' },
    spoj: { rybina: 'rybina', puzzle: 'kulatý zámek (puzzle)', rovny: 'rovný řez (slepit)' },
    french: { sada: 'všechny 3 tvary', 1: 'Ohon', 2: 'Esíčko', 3: 'Vlna' },
  };

  const VYCHOZI = {
    verze: 1, nazev: 'Křivítko – parabola', druh: 'krivka',
    krivka: { typ: 'parabola', strana: 'vlevo' },
    parabola: { f: 30, x0: -70, x1: 70 },
    elipsa: { a: 80, b: 45, t0: -75, t1: 75 },
    hyperbola: { a: 30, b: 30, y0: -70, y1: 70 },
    archimedes: { r0: 12, krok: 34, o0: 0.1, o1: 1.35 },
    logspirala: { r0: 18, rust: 2.4, o0: 0, o1: 1.4 },
    klotoida: { A: 90, s0: -110, s1: 120 },
    bezier: { body: '0,0; 25,75; 135,75; 170,10' },
    spline: { body: '0,0; 70,24; 150,36; 230,30; 300,8' },
    funkce: { fx: '10*sin(2*pi*x/100)', x0: '0', x1: '200' },
    param: { xt: '80*sin(t)', yt: '40*sin(2*t)', t0: '-1.2', t1: '0.95' },
    deska: { sirka: 30, tloustka: 3, zaobleni: 3 },
    hrana: { hrot: 'mikro05', prumer: 0.6, profil: 'zkoseni', zkoseni: 1.6, vyska: 1.2, stupinek: 0.6 },
    znacky: { typ: 'razene', hloubka: 0.5, sirka: 0.5, stupnice: true, krok: 5, cisla: true, vyska: 3.5, pocatek: 'vrchol', body: true, popis: true },
    zaves: { otvor: true, prumer: 6 },
    uchyt: { prolis: true, delka: 26, sirka: 13, hloubka: 0.8 },
    deleni: { spoj: 'rybina', vule: 0.15, dilu: 0 },
    french: { tvar: 'sada', delka: 170 },
    elipsy: { velikosti: '15, 20, 25, 30, 35, 40, 50', uhel: 35.26 },
    kruznice: { prumery: '3, 4, 5, 6, 8, 10, 12, 15, 18, 20, 25, 30' },
    sablona: { mezera: 3, okraj: 6, osy: true },
    kalibrace: { delka: 70, sirka: 30, spoj: false },
    laser: { spara: 0.15 },
    tisk: { material: 'PLA', vrstva: 0.2, uhel: 45, kusu: 1, podlozkaX: 220, podlozkaY: 220 },
  };
  const MEZE = {
    'parabola.f': [2, 500], 'parabola.x0': [-1000, 1000], 'parabola.x1': [-1000, 1000],
    'elipsa.a': [3, 500], 'elipsa.b': [3, 500], 'elipsa.t0': [-720, 720], 'elipsa.t1': [-720, 720],
    'hyperbola.a': [2, 500], 'hyperbola.b': [2, 500], 'hyperbola.y0': [-1000, 1000], 'hyperbola.y1': [-1000, 1000],
    'archimedes.r0': [0, 300], 'archimedes.krok': [2, 200], 'archimedes.o0': [0, 10], 'archimedes.o1': [0.05, 10],
    'logspirala.r0': [1, 300], 'logspirala.rust': [1.05, 20], 'logspirala.o0': [-5, 10], 'logspirala.o1': [-5, 10],
    'klotoida.A': [10, 1000], 'klotoida.s0': [-2000, 2000], 'klotoida.s1': [-2000, 2000],
    'deska.sirka': [10, 120], 'deska.tloustka': [1.2, 8], 'deska.zaobleni': [0, 10],
    'hrana.prumer': [0, 4], 'hrana.zkoseni': [0.2, 6], 'hrana.vyska': [0.2, 6], 'hrana.stupinek': [0.2, 2],
    'znacky.hloubka': [0.2, 1.5], 'znacky.sirka': [0.3, 1.2], 'znacky.krok': [1, 50], 'znacky.vyska': [2, 10],
    'zaves.prumer': [2, 15], 'uchyt.delka': [8, 60], 'uchyt.sirka': [5, 40], 'uchyt.hloubka': [0.3, 2],
    'deleni.vule': [0, 0.6], 'deleni.dilu': [0, 12, 1], 'french.delka': [60, 400],
    'elipsy.uhel': [10, 80], 'sablona.mezera': [1.2, 20], 'sablona.okraj': [3, 30],
    'kalibrace.delka': [30, 200], 'kalibrace.sirka': [10, 80], 'laser.spara': [0, 0.5],
    'tisk.vrstva': [0.05, 0.4], 'tisk.uhel': [20, 75], 'tisk.kusu': [1, 10, 1], 'tisk.podlozkaX': [80, 600], 'tisk.podlozkaY': [80, 600],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), 'krivka.typ': Object.keys(KR.TYPY), 'krivka.strana': Object.keys(NAZVY.strana),
    'hrana.hrot': Object.keys(HROTY), 'hrana.profil': Object.keys(NAZVY.profil), 'znacky.typ': Object.keys(NAZVY.znacky),
    'znacky.pocatek': Object.keys(NAZVY.pocatek), 'deleni.spoj': Object.keys(NAZVY.spoj), 'french.tvar': Object.keys(NAZVY.french),
    'tisk.material': Object.keys(MATERIALY),
  };

  /** Předvolby: odchylky od výchozího projektu; hrot, profil hrany, značky a tisk zůstávají uživatelovy (UI je přenese). */
  const PREDVOLBY = [
    { id: 'french', skupina: 'French curve', nazev: 'Sada French curve', popis: '3 klasické tvary: Ohon, Esíčko, Vlna – vlastní parametrizace',
      p: { nazev: 'Křivítka – French curve', druh: 'french' } },
    { id: 'french1', skupina: 'French curve', nazev: 'Jeden tvar – Ohon', popis: 'spirálový pás od ostrého po mírný oblouk',
      p: { nazev: 'Křivítko – Ohon', druh: 'french', french: { tvar: '1', delka: 200 } } },
    { id: 'izometrie', skupina: 'Šablony', nazev: 'Elipsová šablona – izometrie 35,26°', popis: 'elipsy 15–50 mm, osy a velikosti ražené',
      p: { nazev: 'Elipsy – izometrie 35,26°', druh: 'elipsy' } },
    { id: 'elipsy45', skupina: 'Šablony', nazev: 'Elipsová šablona 45°', popis: 'řada 10–40 mm pro průmět kruhu pod 45°',
      p: { nazev: 'Elipsy 45°', druh: 'elipsy', elipsy: { velikosti: '10, 15, 20, 25, 30, 40', uhel: 45 } } },
    { id: 'kruznice', skupina: 'Šablony', nazev: 'Kružnicová šablona', popis: 'kružnice Ø 3–30 mm v řadách',
      p: { nazev: 'Kružnice 3–30', druh: 'kruznice' } },
    { id: 'parabola', skupina: 'Kuželosečky', nazev: 'Parabola f = 30', popis: 'vrchol, ohnisko a osa ražené, stupnice od vrcholu',
      p: { nazev: 'Křivítko – parabola', druh: 'krivka', krivka: { typ: 'parabola', strana: 'vlevo' }, deska: { sirka: 38 } } },
    { id: 'elipsa', skupina: 'Kuželosečky', nazev: 'Elipsa 160 × 90 – oblouk', popis: 'oblouk kolem hlavního vrcholu, ohnisko na desce',
      p: { nazev: 'Křivítko – elipsa', druh: 'krivka', krivka: { typ: 'elipsa', strana: 'vlevo' } } },
    { id: 'hyperbola', skupina: 'Kuželosečky', nazev: 'Hyperbola a = b = 30', popis: 'rovnoosá, asymptoty vyražené na desce',
      p: { nazev: 'Křivítko – hyperbola', druh: 'krivka', krivka: { typ: 'hyperbola', strana: 'vlevo' } } },
    { id: 'archimedes', skupina: 'Spirály', nazev: 'Archimédova spirála', popis: 'stoupání 34 mm na otáčku, 1¼ otáčky',
      p: { nazev: 'Křivítko – Archimédova spirála', druh: 'krivka', krivka: { typ: 'archimedes', strana: 'vpravo' }, deska: { sirka: 22 } } },
    { id: 'logspirala', skupina: 'Spirály', nazev: 'Logaritmická spirála', popis: 'zvětšení 2,4× za otáčku – stálý úhel stoupání',
      p: { nazev: 'Křivítko – logaritmická spirála', druh: 'krivka', krivka: { typ: 'logspirala', strana: 'vpravo' }, deska: { sirka: 22 } } },
    { id: 'klotoida', skupina: 'Spirály', nazev: 'Klotoida (přechodnice)', popis: 'křivost roste lineárně s délkou – silnice, koleje',
      p: { nazev: 'Křivítko – klotoida', druh: 'krivka', krivka: { typ: 'klotoida', strana: 'vpravo' } } },
    { id: 'sinus', skupina: 'Funkce a body', nazev: 'Vlastní funkce – sinus', popis: 'y = 10·sin(2πx/100), x od 0 do 200 mm',
      p: { nazev: 'Křivítko – sinusovka', druh: 'krivka', krivka: { typ: 'funkce', strana: 'vpravo' }, deska: { sirka: 30 } } },
    { id: 'parametricka', skupina: 'Funkce a body', nazev: 'Parametrická křivka', popis: 'x = 80·sin t, y = 40·sin 2t – oblouk Lissajousovy křivky',
      p: { nazev: 'Křivítko – parametrické', druh: 'krivka', krivka: { typ: 'param', strana: 'vpravo' }, deska: { sirka: 26 } } },
    { id: 'bezier', skupina: 'Funkce a body', nazev: 'Bézierova křivka', popis: 'kubická, 4 řídicí body',
      p: { nazev: 'Křivítko – Bézier', druh: 'krivka', krivka: { typ: 'bezier', strana: 'vpravo' } } },
    { id: 'lodni', skupina: 'Funkce a body', nazev: 'Lodní křivítko 300 mm', popis: 'plynulý spline 5 bodů, rozdělený na díly s rybinou',
      p: { nazev: 'Lodní křivítko', druh: 'krivka', krivka: { typ: 'spline', strana: 'vpravo' }, deska: { sirka: 28 }, tisk: { podlozkaX: 220, podlozkaY: 220 } } },
    { id: 'kalibrace', skupina: 'Kalibrace', nazev: 'Kalibrační vzorek', popis: 'rovné hrany 30 mm od sebe + stupnice 50 mm',
      p: { nazev: 'Křivítko – kalibrace', druh: 'kalibrace' } },
    { id: 'kalibraceSpoj', skupina: 'Kalibrace', nazev: 'Kalibrace se spojem', popis: 'vzorek rozdělený rybinou – vyzkoušíte vůli spoje',
      p: { nazev: 'Křivítko – kalibrace spoje', druh: 'kalibrace', kalibrace: { spoj: true } } },
  ];
  const PRENOS = ['hrana', 'znacky', 'tisk', 'laser'];

  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    if (r.p.hrana.vyska > r.p.deska.tloustka - 0.4) { r.hlaseni.push(`hrana.vyska: ${fmt(r.p.hrana.vyska, 2)} → ${fmt(r.p.deska.tloustka - 0.4, 2)} (zkosení nejvýš tloušťka − 0,4 mm)`); r.p.hrana.vyska = Math.max(0.2, r.p.deska.tloustka - 0.4); }
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }

  /* ---------------- pomocné ---------------- */
  /** Poloměr kompenzace (mm). */
  function polomerHrotu(p) {
    const h = p.hrana;
    return (h.hrot === 'vlastni' ? h.prumer : HROTY[h.hrot].prumer) / 2;
  }
  const maZkoseni = p => p.hrana.profil === 'zkoseni' || p.hrana.profil === 'oboji';
  const maStupinek = p => p.hrana.profil === 'stupinek' || p.hrana.profil === 'oboji';
  /** Vzdálenost od křivky, kde mohou začít značky (za hranou a zkosením). */
  const odstupZnacek = p => polomerHrotu(p) + (maZkoseni(p) ? p.hrana.zkoseni : 0) + 0.9;

  /** Seznam čísel „15, 20 25“ (mez a, b, nejvýš max). */
  function ctiCisla(text, a, b, max) {
    const out = [], chyby = [];
    const kusy = [];
    for (const x of String(text || '').replace(/,\s+/g, ' ').split(/[\s;]+/).filter(Boolean)) {
      if (/^\d+(,\d+){2,}$/.test(x)) kusy.push(...x.split(',')); else kusy.push(x);
    }
    for (const x of kusy) {
      const n = G.ctiCislo(x);
      if (!Number.isFinite(n) || n < a || n > b) { chyby.push(x); continue; }
      if (!out.includes(n)) out.push(n);
    }
    return { seznam: out.slice(0, max), chyby, navic: Math.max(0, out.length - max) };
  }

  /** Nejlepší natočení oblaku bodů na podložku X × Y (po 1°). → {uhel (rad), sx, sy, pomer} (pomer ≤ 1 = vejde). */
  function natoceni(body, X, Y) {
    const zkus = d => {
      const a = rad(d), c = Math.cos(a), s = Math.sin(a);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y] of body) { const u = c * x - s * y, v = s * x + c * y; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
      const sx = x1 - x0, sy = y1 - y0;
      return { uhel: a, sx, sy, pomer: Math.max(sx / (X - 4), sy / (Y - 4)) };
    };
    // přednost má poloha bez natočení (nebo o 90°), jinak úhel s nejmenším poměrem
    for (const d of [0, 90]) { const q = zkus(d); if (q.pomer <= 1) return q; }
    let nej = null;
    for (let d = 1; d < 180; d += 1) { const q = zkus(d); if (!nej || q.pomer < nej.pomer - 1e-9) nej = q; }
    return nej;
  }

  /** Bod v mnohoúhelníku (sudo-liché pravidlo). */
  function uvnitr(B, x, y) {
    let c = false;
    for (let i = 0, j = B.length - 1; i < B.length; j = i++) {
      const a = B[i], b = B[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }

  /* ---------------- plán křivítka (bez manifoldu) ---------------- */
  /** Pás desky: trojúhelníky s mřížkovým indexem – dotaz, zda bod leží v desce. */
  function indexTrojuhelniku(T, H = 4) {
    const m = new Map();
    T.forEach((t, k) => {
      const x0 = Math.floor(Math.min(t[0][0], t[1][0], t[2][0]) / H), x1 = Math.floor(Math.max(t[0][0], t[1][0], t[2][0]) / H);
      const y0 = Math.floor(Math.min(t[0][1], t[1][1], t[2][1]) / H), y1 = Math.floor(Math.max(t[0][1], t[1][1], t[2][1]) / H);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const kl = x * 100003 + y; (m.get(kl) || m.set(kl, []).get(kl)).push(k); }
    });
    const vTroj = (t, x, y) => {
      const d1 = (x - t[1][0]) * (t[0][1] - t[1][1]) - (t[0][0] - t[1][0]) * (y - t[1][1]);
      const d2 = (x - t[2][0]) * (t[1][1] - t[2][1]) - (t[1][0] - t[2][0]) * (y - t[2][1]);
      const d3 = (x - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (y - t[0][1]);
      return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    };
    return (x, y, krome) => {
      const s = m.get(Math.floor(x / H) * 100003 + Math.floor(y / H));
      return !!s && s.some(k => (!krome || !krome(k)) && vTroj(T[k], x, y));
    };
  }
  /** Index bodů křivky pro dotaz na vzdálenost. */
  function indexBodu(B, H = 3) {
    const m = new Map();
    B.forEach((b, i) => { const kl = Math.floor(b[0] / H) * 100003 + Math.floor(b[1] / H); (m.get(kl) || m.set(kl, []).get(kl)).push(i); });
    return (x, y, R) => {
      let d = Infinity, nej = -1;
      const k = Math.ceil(R / H), cx = Math.floor(x / H), cy = Math.floor(y / H);
      for (let i = cx - k; i <= cx + k; i++) for (let j = cy - k; j <= cy + k; j++) {
        const s = m.get(i * 100003 + j);
        if (s) for (const q of s) { const e = Math.hypot(B[q][0] - x, B[q][1] - y); if (e < d) { d = e; nej = q; } }
      }
      return { d, i: nej };
    };
  }

  function planKrivitka(p) {
    const P = { druh: 'krivka', hlaseni: [], dily: [] };
    const hl = (uroven, text, pole, oprava) => P.hlaseni.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    const def = KR.definice(p);
    if (def.chyba) { P.chyba = def.chyba; hl('chyba', def.chyba, def.pole); return P; }
    if (def.navic) hl('info', `Použito prvních ${p.krivka.typ === 'bezier' ? 8 : 20} bodů.`, p.krivka.typ + '.body');
    const vz = KR.vzorkuj(def, 0.2);
    if (vz.chyba) { P.chyba = vz.chyba; hl('chyba', vz.chyba, p.krivka.typ === 'funkce' ? ['funkce.fx', 'funkce.x0', 'funkce.x1'] : p.krivka.typ === 'param' ? ['param.xt', 'param.yt'] : []); return P; }
    const B = vz.body, A = KR.analyzuj(B), n = B.length, r = polomerHrotu(p), sg = p.krivka.strana === 'vlevo' ? 1 : -1;
    Object.assign(P, { def, body: B, A, r, sg, ridici: def.ridici || null });
    if (A.L < 15) { P.chyba = `Křivka je krátká (${fmt(A.L, 1)} mm) – křivítko potřebuje aspoň 15 mm hrany.`; hl('chyba', P.chyba, []); return P; }
    if (A.L > 3000) { P.chyba = `Křivka je dlouhá ${fmt(A.L / 1000, 2)} m – nejvýš 3 m.`; hl('chyba', P.chyba, []); return P; }
    // normály na stranu desky
    const N = [];
    for (let i = 0; i < n; i++) {
      const a = B[Math.max(0, i - 1)], b = B[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      N.push([-sg * dy / l, sg * dx / l]);
    }
    P.n = N;
    // šířka pásu: kde je střed křivosti na straně desky, nesmí pás přesáhnout střed (jinak by zakryl protější hranu)
    const W = p.deska.sirka, w = new Float64Array(n), h = A.L / (n - 1);
    for (let i = 0; i < n; i++) {
      const k = A.kappa[i] * sg;
      w[i] = k > 1e-9 ? Math.min(W, Math.max(6, 0.85 / k - r)) : W;
    }
    const okno = Math.max(1, Math.round(W / 2 / h)), w2 = new Float64Array(n);
    {   // posuvné minimum (deque)
      const dq = [];
      for (let i = 0, j = 0; i < n; i++) {
        while (j < n && j <= i + okno) { while (dq.length && w[dq[dq.length - 1]] >= w[j]) dq.pop(); dq.push(j); j++; }
        while (dq[0] < i - okno) dq.shift();
        w2[i] = w[dq[0]];
      }
    }
    for (let i = 1; i < n; i++) w2[i] = Math.min(w2[i], w2[i - 1] + 0.5 * h);
    for (let i = n - 2; i >= 0; i--) w2[i] = Math.min(w2[i], w2[i + 1] + 0.5 * h);
    P.w = w2;
    let wMin = Infinity;
    for (let i = 0; i < n; i++) wMin = Math.min(wMin, w2[i]);
    P.wMin = wMin;
    // problémová místa: poloměr křivosti na straně desky menší než poloměr hrotu
    const zaoblene = [];
    for (let i = 0, zac = -1; i <= n; i++) {
      const spatne = i < n && A.kappa[i] * sg > 0 && 1 / (A.kappa[i] * sg) < r;
      if (spatne && zac < 0) zac = i;
      if (!spatne && zac >= 0) { zaoblene.push([A.s[zac], A.s[i - 1]]); zac = -1; }
    }
    P.zaoblene = zaoblene;
    // zjednodušená křivka pro geometrii (+ řezy)
    const X = p.tisk.podlozkaX, Y = p.tisk.podlozkaY;
    const oblak = (ia, ib) => { const o = []; const k = Math.max(1, Math.round(1 / h)); for (let i = ia; i <= ib; i += k) o.push(B[i], [B[i][0] + w2[i] * N[i][0], B[i][1] + w2[i] * N[i][1]]); o.push(B[ib], [B[ib][0] + w2[ib] * N[ib][0], B[ib][1] + w2[ib] * N[ib][1]]); return o; };
    let k = p.deleni.dilu, rozd = null;
    const rozdel = kk => {
      const meze = [0];
      for (let j = 1; j < kk; j++) meze.push(Math.round((n - 1) * j / kk));
      meze.push(n - 1);
      const casti = [];
      for (let j = 0; j < kk; j++) casti.push({ ia: meze[j], ib: meze[j + 1], nat: natoceni(oblak(meze[j], meze[j + 1]), X, Y) });
      return casti;
    };
    if (k > 0) rozd = rozdel(k);
    else for (k = 1; k <= 12; k++) { rozd = rozdel(k); if (rozd.every(c => c.nat.pomer <= 1)) break; }
    if (k > 12) k = 12;
    if (rozd.some(c => c.nat.pomer > 1)) hl('varovani', `Díl ${fmt(rozd[0].nat.sx, 0)} × ${fmt(rozd[0].nat.sy, 0)} mm se na podložku ${fmt(X, 0)} × ${fmt(Y, 0)} mm nevejde ani po rozdělení na ${k} ${k < 5 ? 'díly' : 'dílů'}.`, ['deleni.dilu', 'tisk.podlozkaX', 'deska.sirka']);
    else if (k > 1) hl('info', `Křivítko je delší než podložka – rozděleno na ${k} ${k < 5 ? 'díly' : 'dílů'} se spojem „${NAZVY.spoj[p.deleni.spoj]}“.`, 'deleni.dilu');
    const S = new Set(KR.zjednodus(B, 0.004, 3));
    for (const c of rozd) { S.add(c.ia); S.add(c.ib); }
    P.S = [...S].sort((a, b) => a - b);
    P.dily = rozd.map((c, j) => ({ druh: 'krivka', ia: c.ia, ib: c.ib, nat: c.nat, jmeno: rozd.length > 1 ? `dil_${j + 1}` : 'krivitko', nazev: rozd.length > 1 ? `Díl ${j + 1} z ${rozd.length}` : 'Křivítko' }));
    // pás jako trojúhelníky (pro kontroly zakrytí a umístění prvků)
    const T = [], segDil = [];
    for (let q = 1; q < P.S.length; q++) {
      const i = P.S[q - 1], j = P.S[q];
      const bi = [B[i][0] + w2[i] * N[i][0], B[i][1] + w2[i] * N[i][1]], bj = [B[j][0] + w2[j] * N[j][0], B[j][1] + w2[j] * N[j][1]];
      T.push([B[i], B[j], bj], [B[i], bj, bi]);
      segDil.push(i, i);
    }
    P.troj = T;
    const vDesce = indexTrojuhelniku(T), vzdal = indexBodu(B);
    P.vDesce = vDesce; P.vzdalenost = vzdal;
    // zakrytí pracovní hrany: bod těsně za hranou (na straně hrotu) nesmí ležet v desce
    const zakryte = [], krokZ = Math.max(1, Math.round(0.8 / h)), indexy = [];
    for (let i = 0; i < n - 1; i += krokZ) indexy.push(i);
    indexy.push(n - 1);
    let zac = -1, posl = 0;
    for (const i of indexy) {
      const x = B[i][0] - (r + 1) * N[i][0], y = B[i][1] - (r + 1) * N[i][1], zak = vDesce(x, y);
      if (zak && zac < 0) zac = i;
      if (!zak && zac >= 0) { zakryte.push([A.s[zac], A.s[i]]); zac = -1; }
      posl = i;
    }
    if (zac >= 0) zakryte.push([A.s[zac], A.s[posl]]);
    P.zakryte = zakryte;
    // počátek stupnice
    const zn = KR.znacky(p, B);
    P.zn = zn;
    let s0 = 0;
    if (p.znacky.pocatek === 'vrchol' && zn.vrchol) s0 = A.s[KR.nejblizsi(B, zn.vrchol[0], zn.vrchol[1]).i];
    P.s0 = s0;
    // umístění: otvor na zavěšení (u začátku), prolis na prsty (uprostřed), popis parametrů
    const d1 = odstupZnacek(p);
    const bodNa = (i, d) => [B[i][0] + d * N[i][0], B[i][1] + d * N[i][1]];
    const idxS = s => Math.max(0, Math.min(n - 1, Math.round(s / h)));
    const volnyKruh = (x, y, R) => {           // kruh celý v desce a dál než R od křivky
      if (!vDesce(x, y) || vzdal(x, y, R + r + 2).d < R + r + 1.5) return false;
      for (let k2 = 0; k2 < 16; k2++) { const a = TAU * k2 / 16; if (!vDesce(x + (R + 1.5) * Math.cos(a), y + (R + 1.5) * Math.sin(a))) return false; }
      return true;
    };
    P.umisteni = {};
    if (p.zaves.otvor) {
      const R = p.zaves.prumer / 2, d0 = P.dily[0];
      let nej = null;
      for (let s = R + 4; s < Math.min(A.s[d0.ib] - R - 4, A.s[d0.ia] + 0.4 * (A.s[d0.ib] - A.s[d0.ia]) + R + 4); s += 1) {
        const i = idxS(s), d = Math.max(w2[i] / 2, Math.min(w2[i] - R - 2.5, d1 + 6 + R));
        const [x, y] = bodNa(i, d);
        if (volnyKruh(x, y, R)) { nej = { x, y, R, dil: 0, i }; break; }
      }
      if (nej) P.umisteni.otvor = nej;
      else hl('info', `Otvor na zavěšení Ø ${fmt(p.zaves.prumer, 1)} se do desky nevejde – vynechán (rozšiřte desku nebo zmenšete otvor).`, ['zaves.prumer', 'deska.sirka'],
        { text: 'bez otvoru', pole: 'zaves.otvor', hodnota: false });
    }
    if (p.uchyt.prolis) {
      const a = p.uchyt.delka / 2, b = p.uchyt.sirka / 2;
      let nej = null;
      const sm = A.L / 2;
      for (let k2 = 0; k2 < 40 && !nej; k2++) {
        const s = sm + (k2 % 2 ? 1 : -1) * Math.ceil(k2 / 2) * 4;
        if (s < a + 3 || s > A.L - a - 3) continue;
        const i = idxS(s), d = Math.min(w2[i] - b - 2, Math.max(d1 + 1.5 + b, w2[i] * 0.55));
        const [x, y] = bodNa(i, d), t = [sg * N[i][1], -sg * N[i][0]], uh = Math.atan2(t[1], t[0]);
        let ok = true;
        for (let k3 = 0; k3 < 24 && ok; k3++) {
          const q = TAU * k3 / 24, ex = (a + 1.2) * Math.cos(q), ey = (b + 1.2) * Math.sin(q);
          const X2 = x + ex * Math.cos(uh) - ey * Math.sin(uh), Y2 = y + ex * Math.sin(uh) + ey * Math.cos(uh);
          if (!vDesce(X2, Y2) || vzdal(X2, Y2, d1 + 2).d < d1 + 0.5) ok = false;
        }
        if (ok && P.dily.slice(1).some(dd => Math.abs(A.s[dd.ia] - s) < a + 20)) ok = false;
        if (ok && P.umisteni.otvor && Math.hypot(P.umisteni.otvor.x - x, P.umisteni.otvor.y - y) < a + P.umisteni.otvor.R + 3) ok = false;
        if (ok) nej = { x, y, a, b, uhel: uh, i, dil: P.dily.findIndex(dd => i >= dd.ia && i <= dd.ib) };
      }
      if (nej) P.umisteni.prolis = nej;
      else hl('info', `Prolis na prsty ${fmt(p.uchyt.delka, 0)} × ${fmt(p.uchyt.sirka, 0)} mm se do desky nevejde – vynechán.`, ['uchyt.sirka', 'deska.sirka'],
        { text: 'bez prolisu', pole: 'uchyt.prolis', hodnota: false });
    }
    P.d1 = d1;
    return P;
  }

  /* ---------------- plán šablon, French a kalibrace ---------------- */
  function planSablony(p) {
    const P = { druh: p.druh, hlaseni: [], dily: [] }, r = polomerHrotu(p);
    const hl = (uroven, text, pole, oprava) => P.hlaseni.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    const el = p.druh === 'elipsy', pole = el ? 'elipsy.velikosti' : 'kruznice.prumery';
    const c = ctiCisla(el ? p.elipsy.velikosti : p.kruznice.prumery, el ? 4 : 1, 150, 24);
    if (c.chyby.length) hl('varovani', `Velikosti: neplatné položky „${c.chyby.join('“, „')}“ (čísla ${el ? 4 : 1}–150 mm) – vynechány.`, pole);
    if (c.navic) hl('info', `Šablona má nejvýš 24 otvorů – ${c.navic} vynecháno.`, pole);
    if (!c.seznam.length) { P.chyba = 'Šablona nemá žádný otvor – zadejte velikosti.'; hl('chyba', P.chyba, pole, { text: 'výchozí řada', pole, hodnota: el ? VYCHOZI.elipsy.velikosti : VYCHOZI.kruznice.prumery }); return P; }
    const sinA = el ? Math.sin(rad(p.elipsy.uhel)) : 1, sez = c.seznam.slice().sort((a, b) => a - b);
    const hT = Math.min(p.znacky.vyska, 3.5), znac = p.znacky.typ !== 'zadne', d1s = (maZkoseni(p) ? p.hrana.zkoseni : 0) + 0.7;
    const osa = p.sablona.osy && znac ? d1s + 3.4 : d1s;
    const prvky = sez.map(D => ({ D, a: D / 2, b: D / 2 * sinA }));
    // řádky do šířky podložky
    const sirkaMax = Math.min(p.tisk.podlozkaX, 260) - 2 * p.sablona.okraj - 4, mez = p.sablona.mezera;
    const radky = [];
    let rad0 = [], sir = 0;
    for (const q of prvky) {
      q.cw = 2 * (q.a + r + osa) + mez; q.ch = 2 * (q.b + r + osa) + (znac ? hT + 1.5 : 0);
      if (rad0.length && sir + q.cw > sirkaMax) { radky.push(rad0); rad0 = []; sir = 0; }
      rad0.push(q); sir += q.cw;
    }
    radky.push(rad0);
    const hlavicka = znac ? Math.max(hT + 3, p.zaves.otvor ? p.zaves.prumer + 3 : 0) : (p.zaves.otvor ? p.zaves.prumer + 3 : 0);
    let y = -p.sablona.okraj - hlavicka, sirka = 0;
    const otvory = [];
    for (const rd of radky) {
      const vys = Math.max(...rd.map(q => q.ch));
      let x = p.sablona.okraj;
      const yc = y - Math.max(...rd.map(q => q.b + r + osa)) - mez / 2;
      for (const q of rd) {
        otvory.push({ x: x + q.cw / 2, y: yc, a: q.a, b: q.b, D: q.D, ly: yc - q.b - r - osa - 0.8 - hT / 2 });
        x += q.cw;
      }
      sirka = Math.max(sirka, x - mez + p.sablona.okraj);
      y -= vys + mez;
    }
    const vyska = -y - mez + p.sablona.okraj;
    P.obdelnik = { x0: 0, y0: -vyska, x1: sirka, y1: 0 };
    P.otvory = otvory; P.hT = hT; P.r = r; P.hlavicka = hlavicka; P.d1s = d1s;
    P.titul = el ? `${fmt(p.elipsy.uhel, 2)}°` : '';
    if (p.zaves.otvor) P.umisteni = { otvor: { x: sirka - p.sablona.okraj - p.zaves.prumer / 2, y: -p.sablona.okraj / 2 - hlavicka / 2 - 0.5, R: p.zaves.prumer / 2, dil: 0 } };
    else P.umisteni = {};
    const nat = natoceni([[0, 0], [sirka, 0], [sirka, -vyska], [0, -vyska]], p.tisk.podlozkaX, p.tisk.podlozkaY);
    P.dily = [{ druh: p.druh, jmeno: el ? 'elipsy' : 'kruznice', nazev: el ? `Elipsy ${fmt(p.elipsy.uhel, 2)}°` : 'Kružnice', nat }];
    if (nat.pomer > 1) hl('varovani', `Šablona ${fmt(sirka, 0)} × ${fmt(vyska, 0)} mm se na podložku nevejde – uberte velikosti.`, [pole, 'tisk.podlozkaX']);
    const male = otvory.filter(q => 2 * (q.b + r) < 2.2);
    if (male.length) hl('varovani', `Otvor ${male.map(q => fmt(q.D, 1)).join(', ')} mm má menší rozměr pod 2,2 mm – tryska 0,4 ho vytiskne nepřesně, ověřte vrtákem nebo vynechte.`, pole);
    if (el && Math.abs(p.elipsy.uhel - 35.26) > 0.05 && Math.abs(p.elipsy.uhel - 35) < 1.5) hl('info', 'Izometrie má úhel průmětu 35,26° (arcsin 1/√3).', 'elipsy.uhel', { text: '35,26°', pole: 'elipsy.uhel', hodnota: 35.26 });
    return P;
  }

  /** Bod s největší vůlí od obrysů (mřížka) – pro otvor a popisek French curve. */
  function nejvolnejsi(obrysy, vnejsi, krok = 1.5, vylouc = []) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of vnejsi) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const vsechny = [];
    for (const o of obrysy) for (let i = 0; i < o.length; i += 3) vsechny.push(o[i]);
    const idx = indexBodu(vsechny, 4);
    let nej = { x: 0, y: 0, d: -1 };
    for (let x = x0; x <= x1; x += krok) for (let y = y0; y <= y1; y += krok) {
      if (!uvnitr(vnejsi, x, y) || obrysy.slice(1).some(o => uvnitr(o, x, y))) continue;
      let d = idx(x, y, 40).d;
      if (!Number.isFinite(d)) d = 40;
      for (const v of vylouc) d = Math.min(d, Math.hypot(v.x - x, v.y - y) - v.R);
      if (d > nej.d) nej = { x, y, d };
    }
    return nej;
  }

  function planFrench(p) {
    const P = { druh: 'french', hlaseni: [], dily: [] }, r = polomerHrotu(p);
    const ids = p.french.tvar === 'sada' ? ['1', '2', '3'] : [p.french.tvar];
    let y = 0;
    for (const id of ids) {
      const f = KR.french(id, p.french.delka);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, yy] of f.obrys) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy); }
      const dy = y - y1, posun = B => B.map(([x, yy]) => [x, yy + dy]);
      const obrys = posun(f.obrys), okna = f.okna.map(posun);
      const otv = p.zaves.otvor ? nejvolnejsi([obrys].concat(okna), obrys) : null;
      const um = {};
      if (otv && otv.d > p.zaves.prumer / 2 + r + 2.5) um.otvor = { x: otv.x, y: otv.y, R: p.zaves.prumer / 2 };
      else if (p.zaves.otvor) P.hlaseni.push({ uroven: 'info', text: `${f.nazev}: otvor na zavěšení se nevejde.`, pole: ['zaves.prumer'] });
      const pop = nejvolnejsi([obrys].concat(okna), obrys, 1.5, um.otvor ? [{ x: um.otvor.x, y: um.otvor.y, R: um.otvor.R + 2 }] : []);
      um.popis = pop;
      const AA = KR.analyzuj(f.obrys, true), AO = f.okna.map(o => KR.analyzuj(o, true));
      P.dily.push({ druh: 'french', id, jmeno: 'french_' + id, nazev: `Křivítko ${id} – ${f.nazev}`, obrys, okna, umisteni: um, A: AA, AO,
        nat: natoceni(obrys, p.tisk.podlozkaX, p.tisk.podlozkaY), rozmer: [x1 - x0, y1 - y0] });
      y += -(y1 - y0) - 12;
    }
    for (const d of P.dily) if (d.nat.pomer > 1) P.hlaseni.push({ uroven: 'varovani', text: `${d.nazev} (${fmt(d.nat.sx, 0)} × ${fmt(d.nat.sy, 0)} mm) se na podložku nevejde – zmenšete délku.`, pole: ['french.delka', 'tisk.podlozkaX'] });
    P.r = r;
    return P;
  }

  function planKalibrace(p) {
    const P = { druh: 'kalibrace', hlaseni: [], dily: [] }, r = polomerHrotu(p), k = p.kalibrace, L = k.delka, D = k.sirka;
    P.r = r; P.L = L; P.D = D;
    P.hrany = [[[0, -D / 2], [L, -D / 2]], [[0, D / 2], [L, D / 2]]];
    if (k.spoj) {
      P.dily = [{ druh: 'kalibrace', cast: 0, jmeno: 'kalibrace_a', nazev: 'Kalibrace – díl A' }, { druh: 'kalibrace', cast: 1, jmeno: 'kalibrace_b', nazev: 'Kalibrace – díl B' }];
    } else P.dily = [{ druh: 'kalibrace', cast: -1, jmeno: 'kalibrace', nazev: 'Kalibrační vzorek' }];
    for (const d of P.dily) d.nat = natoceni([[0, -D / 2], [L, -D / 2], [L, D / 2], [0, D / 2]], p.tisk.podlozkaX, p.tisk.podlozkaY);
    P.umisteni = p.zaves.otvor && D - 2 * r > p.zaves.prumer + 5 ? { otvor: { x: L - p.zaves.prumer / 2 - 4, y: 0, R: p.zaves.prumer / 2, dil: P.dily.length - 1 } } : {};
    if (L < 58) P.hlaseni.push({ uroven: 'info', text: 'Stupnice 50 mm potřebuje vzorek dlouhý aspoň 58 mm – bude kratší.', pole: ['kalibrace.delka'] });
    return P;
  }

  /* ---------------- plán (s pamětí) ---------------- */
  const pamet = new Map();
  function plan(p) {
    const kl = JSON.stringify([p.druh, p.krivka, p[p.krivka.typ], p.deska, p.hrana, p.znacky, p.zaves, p.uchyt, p.deleni, p.french, p.elipsy, p.kruznice, p.sablona, p.kalibrace, p.tisk.podlozkaX, p.tisk.podlozkaY]);
    // (laser.spara mění jen obrys k laseru – patří do klíče modelu v UI, plán neovlivní)
    if (pamet.has(kl)) return pamet.get(kl);
    const P = p.druh === 'krivka' ? planKrivitka(p) : p.druh === 'french' ? planFrench(p) : p.druh === 'kalibrace' ? planKalibrace(p) : planSablony(p);
    if (pamet.size > 8) pamet.delete(pamet.keys().next().value);
    pamet.set(kl, P);
    return P;
  }

  /* ---------------- kontroly (bez manifoldu) ---------------- */
  function kontroly(p) {
    const P = plan(p), H = P.hlaseni.slice(), r = polomerHrotu(p), T = p.deska.tloustka;
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    const h = p.hrana;
    if (p.hrana.hrot === 'zadny') hl('info', 'Bez kompenzace: čára povede o poloměr hrotu vedle křivky (hrana = přesná křivka – vhodné pro řezání nožem).', 'hrana.hrot');
    if (p.hrana.hrot === 'vlastni' && h.prumer === 0) hl('info', 'Vlastní průměr 0 = bez kompenzace hrotu.', 'hrana.prumer');
    if (maZkoseni(p) && h.vyska > T - 0.6) hl('varovani', `Zkosení vysoké ${fmt(h.vyska, 1)} mm nechá jen ${fmt(T - h.vyska, 1)} mm svislé hrany – hrana bude křehká.`, 'hrana.vyska', { text: `výška ${fmt(Math.max(0.2, T / 2), 1)}`, pole: 'hrana.vyska', hodnota: Math.max(0.2, Math.round(T / 2 * 10) / 10) });
    if (maStupinek(p) && h.stupinek > T / 2.5) hl('varovani', `Stupínek ${fmt(h.stupinek, 1)} mm je na desku ${fmt(T, 1)} mm vysoký – hrana se zeslabí.`, 'hrana.stupinek', { text: 'stupínek 0,6', pole: 'hrana.stupinek', hodnota: 0.6 });
    if (p.hrana.profil === 'oboji' && h.vyska + h.stupinek > T - 0.6) hl('chyba', 'Zkosení a stupínek se na hraně překrývají – snižte jedno z nich.', ['hrana.vyska', 'hrana.stupinek'], { text: 'jen zkosení', pole: 'hrana.profil', hodnota: 'zkoseni' });
    if (T < 2) hl('info', `Deska ${fmt(T, 1)} mm se bude prohýbat – doporučeno 2–4 mm.`, 'deska.tloustka');
    if (T > 4.5) hl('info', `Deska ${fmt(T, 1)} mm je silná – hrot u vysoké hrany hůř vidíte; doporučeno 2–4 mm.`, 'deska.tloustka');
    const zn = p.znacky;
    if (zn.typ === 'razene' && zn.hloubka > T - 1) hl('varovani', `Ražení ${fmt(zn.hloubka, 1)} mm hluboko nechá pod sebou jen ${fmt(T - zn.hloubka, 1)} mm.`, 'znacky.hloubka', { text: 'hloubka 0,5', pole: 'znacky.hloubka', hodnota: 0.5 });
    if (zn.typ !== 'zadne' && zn.sirka < 0.45) hl('info', `Čára značek ${fmt(zn.sirka, 2)} mm je užší než stopa trysky 0,4 – může se slít.`, 'znacky.sirka');
    if (P.chyba) return H;
    if (P.druh === 'krivka') {
      const A = P.A;
      if (A.protnuti.length) hl('varovani', `Křivka se protíná (${A.protnuti.length}× – např. u [${fmt(A.protnuti[0].x, 1)}; ${fmt(A.protnuti[0].y, 1)}]) – hrana tam bude přerušená.`, []);
      if (A.zlomy.length) hl('info', `Křivka má ${A.zlomy.length} ${A.zlomy.length === 1 ? 'ostrý zlom' : 'ostré zlomy'} (u s = ${A.zlomy.slice(0, 3).map(z => fmt(z.s, 0)).join(', ')} mm) – hrot je objede obloukem o poloměru ${fmt(r, 2)} mm.`, []);
      if (P.zaoblene.length) {
        const druha = p.krivka.strana === 'vlevo' ? 'vpravo' : 'vlevo';
        hl('varovani', `Poloměr křivosti na straně desky je místy menší než poloměr hrotu ${fmt(r, 2)} mm (s = ${P.zaoblene.slice(0, 3).map(q => `${fmt(q[0], 0)}–${fmt(q[1], 0)}`).join(', ')} mm) – hrot tam křivku zaoblí.`, ['hrana.hrot', 'krivka.strana'],
          { text: `deska ${NAZVY.strana[druha]}`, pole: 'krivka.strana', hodnota: druha });
      }
      if (P.zakryte.length) hl('chyba', `Deska zakrývá pracovní hranu (s = ${P.zakryte.slice(0, 3).map(q => `${fmt(q[0], 0)}–${fmt(q[1], 0)}`).join(', ')} mm) – závity spirály nebo protější oblouk jsou blíž než šířka desky.`, ['deska.sirka', 'krivka.strana'],
        (() => {   // nejširší deska, která hranu nezakryje (zkouší po 2 mm dolů)
          for (let sir = Math.floor(p.deska.sirka) - 2; sir >= 10; sir -= 2) {
            const q = kopie(p); q.deska.sirka = sir;
            const P2 = plan(q);
            if (!P2.chyba && !P2.zakryte.length) return { text: `šířka ${sir} mm`, pole: 'deska.sirka', hodnota: sir };
          }
          return undefined;
        })());
      if (P.wMin < p.deska.sirka - 0.5) hl('info', `V ostrém oblouku se deska zužuje až na ${fmt(P.wMin, 1)} mm (pás nesmí přesáhnout střed křivosti).`, 'deska.sirka');
      if (P.dily.length > 1) {
        const wRez = P.dily.slice(1).map(d => P.w[d.ia]);
        if (p.deleni.spoj !== 'rovny' && Math.min(...wRez) < 12) hl('varovani', `Deska u řezu je úzká (${fmt(Math.min(...wRez), 1)} mm) – zámek spoje bude slabý; rozšiřte desku nebo použijte rovný řez.`, ['deska.sirka', 'deleni.spoj']);
        if (p.deleni.spoj === 'rovny') hl('info', 'Rovný řez: díly sesaďte na rovné podložce a slepte (doporučeno podlepit páskou).', 'deleni.spoj');
        if (p.deleni.vule < 0.05 && p.deleni.spoj !== 'rovny') hl('varovani', 'Spoj bez vůle nepůjde sesadit – nastavte 0,1–0,2 mm (vyzkoušejte kalibraci se spojem).', 'deleni.vule', { text: 'vůle 0,15', pole: 'deleni.vule', hodnota: 0.15 });
      }
      if (P.zn.body.some(b => b.typ === 'ohnisko') && p.znacky.body) {
        const vDesce = P.zn.body.filter(b => b.typ === 'ohnisko' && P.vDesce(b.x, b.y)).length;
        if (!vDesce) hl('info', 'Ohnisko leží mimo desku – na výkresu je vyznačené, na desce ne.', 'krivka.strana');
      }
    }
    if (P.druh === 'french') {
      for (const d of P.dily) {
        const rho = Math.min(d.A.rhoMin, ...d.AO.map(a => a.rhoMin));
        if (rho < 1.5) hl('info', `${d.nazev}: nejostřejší oblouk ρ = ${fmt(rho, 1)} mm.`, 'french.delka');
      }
    }
    if (P.druh === 'kalibrace' && p.kalibrace.sirka - 2 * r < 8) hl('chyba', 'Kalibrační vzorek je po kompenzaci užší než 8 mm.', 'kalibrace.sirka', { text: 'šířka 30', pole: 'kalibrace.sirka', hodnota: 30 });
    return H;
  }

  /* ---------------- stavba přes manifold ---------------- */
  const segmenty = rr => Math.max(16, Math.min(256, Math.ceil(TAU * rr / 0.15)));

  /** Postaví díly. w = inicializovaný manifold. → {dily: [{jmeno, nazev, poz, idx, objem, barva, otocit, teles, obrys, ryti, horni, krivky, uhelTisku, …}], plan, cas} */
  function postav(w, p) {
    const t0 = Date.now(), P = plan(p);
    if (P.chyba) throw new Error(P.chyba);
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const r = polomerHrotu(p), T = p.deska.tloustka, zn = p.znacky, h = p.hrana;
    const poly = (B, pr = 'NonZero') => kk(new CS([B], pr));
    const kruh = (rr, x = 0, y = 0, n) => kk(kk(CS.circle(rr, n || segmenty(rr))).translate([x, y]));
    const kruhDira = (rr, x = 0, y = 0) => { const n = segmenty(rr); return kk(kk(CS.circle(rr / Math.cos(Math.PI / n), n)).translate([x, y])); };
    const spoj = list => (list.length ? kk(CS.union(list)) : null);
    const vysun = (cs, za, zb) => kk(kk(cs.extrude(zb - za)).translate([0, 0, za]));
    const sir = zn.sirka;
    /** Čára značky (kapsle šířky s). */
    const cara = (a, b, s = sir) => kk(CS.hull([kruh(s / 2, a[0], a[1], 12), kruh(s / 2, b[0], b[1], 12)]));
    /** Text jednotahovým písmem: počátek (x, y) = střed textu, směr osy x (ux, uy). */
    function text(s, vyska, x, y, ux, uy, stred = true) {
      if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uy < 0)) { ux = -ux; uy = -uy; }     // vždy čitelně zleva doprava
      const t = PIS.text(s, vyska), cary = [], ox = stred ? -t.sirka / 2 : 0, oy = -vyska / 2;
      const tr = ([a, b]) => [x + (a + ox) * ux - (b + oy) * uy, y + (a + ox) * uy + (b + oy) * ux];
      for (const l of t.cary) {
        if (l.length === 1 || (l.length === 2 && Math.hypot(l[1][0] - l[0][0], l[1][1] - l[0][1]) < 1e-6)) cary.push(kruh(sir * 0.55, ...tr(l[0]), 12));
        for (let i = 1; i < l.length; i++) cary.push(cara(tr(l[i - 1]), tr(l[i]), Math.max(sir * 0.9, 0.42)));
      }
      return { cs: spoj(cary), sirka: t.sirka };
    }
    /** Tah otevřené křivky o poloměru rr (obálka disků – bez smyček). */
    function tahOtevreny(B, rr) {
      if (rr < 1e-3) return null;
      const n = B.length, Q = B.slice();
      for (let i = n - 1; i >= 0; i--) {
        const a = B[Math.max(0, i - 1)], b = B[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        Q.push([B[i][0] + 0.001 * dy / l, B[i][1] - 0.001 * dx / l]);
      }
      return kk(poly(Q).offset(rr, 'Round', 2, segmenty(rr)));
    }
    /** Tah uzavřené křivky (mezikruží kolem obrysu). */
    function tahUzavreny(B, rr) {
      if (rr < 1e-3) return null;
      const c = poly(B);
      return kk(kk(c.offset(rr, 'Round', 2, segmenty(rr))).subtract(kk(c.offset(-rr, 'Round', 2, segmenty(rr)))));
    }
    /** Nůž pro konvexní uzavřenou dráhu (elipsa, kružnice): plný „komolý“ obal – normálový offset o r0 dole a r1 nahoře (přesný, rychlý). */
    function nuzKonvexni(B, z0, v, r0, r1) {
      const n = B.length, V = new Float32Array((2 * n + 2) * 3), I = [];
      for (let i = 0; i < n; i++) {
        const a = B[(i - 1 + n) % n], b = B[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l;
        V.set([B[i][0] + r0 * nx, B[i][1] + r0 * ny, z0], 3 * i);
        V.set([B[i][0] + r1 * nx, B[i][1] + r1 * ny, z0 + v], 3 * (n + i));
      }
      let cx = 0, cy = 0;
      for (const q of B) { cx += q[0] / n; cy += q[1] / n; }
      V.set([cx, cy, z0], 6 * n); V.set([cx, cy, z0 + v], 6 * n + 3);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        I.push(i, j, n + j, i, n + j, n + i, 2 * n, j, i, 2 * n + 1, n + i, n + j);
      }
      return kk(new M(new w.Mesh({ numProp: 3, vertProperties: V, triVerts: new Uint32Array(I) })));
    }
    /** 3D nože profilu hrany: obálka komolých kuželů tažených po dráze hrotu (konvexní obal sousedních), u konvexních drah přesný obal. */
    function noze(drahy) {
      const prof = [];
      if (maZkoseni(p)) { const hz = h.vyska; prof.push({ z0: T - hz, v: hz + 0.6, r0: r, r1: r + h.zkoseni * (hz + 0.6) / hz }); }
      if (maStupinek(p)) { const s = h.stupinek; prof.push({ z0: -0.6, v: s + 0.6, r0: r + s + 0.6, r1: r }); }
      if (!prof.length) return [];
      const out = [];
      for (const pr of prof) {
        const nSeg = 24, k = 1 / Math.cos(Math.PI / nSeg);        // opsaný mnohoúhelník – nůž nikde neubere méně než kruh
        const kuz = kk(kk(M.cylinder(pr.v, Math.max(pr.r0 * k, 1e-3), Math.max(pr.r1 * k, 1e-3), nSeg)).translate([0, 0, pr.z0]));
        const kusy = [];
        for (const { B, uzavrena, konvexni } of drahy) {
          if (konvexni) { kusy.push(nuzKonvexni(B, pr.z0, pr.v, pr.r0, pr.r1)); continue; }
          const BB = uzavrena ? B.concat([B[0]]) : B, idx = KR.zjednodus(BB, 0.02, 4);
          for (let q = 1; q < idx.length; q++) {
            const a = BB[idx[q - 1]], b = BB[idx[q]];
            kusy.push(kk(M.hull([kk(kuz.translate([a[0], a[1], 0])), kk(kuz.translate([b[0], b[1], 0]))])));
          }
        }
        if (kusy.length) out.push(kk(M.union(kusy)));
      }
      return out;
    }
    /** 2D → 3D díl: deska, otvory, prolis, značky, nože. */
    function dil3D(spec, deska, drahy, znackyCS, extra = {}) {
      let telo = vysun(deska, 0, T);
      const odeber = noze(drahy), pridat = [];
      if (znackyCS) {
        if (zn.typ === 'razene') odeber.push(vysun(znackyCS, T - Math.min(zn.hloubka, T - 0.6), T + 0.01));
        else if (zn.typ === 'vystouple') pridat.push(vysun(znackyCS, T - 0.01, T + 0.4));
      }
      if (extra.prolis) odeber.push(vysun(extra.prolis, T - Math.min(p.uchyt.hloubka, T - 0.8), T + 0.01));
      if (pridat.length) telo = kk(M.union([telo].concat(pridat)));
      if (odeber.length) telo = kk(M.difference([telo].concat(odeber)));
      const barva = spec.druh === 'kalibrace' ? '#C0504D' : spec.druh === 'french' ? '#5FAF6A' : spec.druh === 'krivka' ? '#4F86D9' : '#D9A441';
      const s = sit(kk, telo, spec.jmeno, spec.nazev, barva);
      const pol = cs => (cs ? cs.toPolygons().map(pl => pl.map(q => [q[0], q[1]])) : []);
      const horni = [];
      if (maZkoseni(p)) horni.push(...pol(kk(deska.subtract(spojTahu(drahy, r + h.zkoseni)))));
      if (maStupinek(p)) horni.push(...pol(kk(deska.subtract(spojTahu(drahy, r + h.stupinek)))));
      const laser = p.laser.spara > 0.001 ? pol(kk(deska.offset(p.laser.spara / 2, 'Round', 2, 24))) : pol(deska);
      return Object.assign(s, { spec, obrys: pol(deska), laser, ryti: pol(znackyCS), prolis: pol(extra.prolis), horni, krivky: drahy.map(d => (d.uzavrena ? d.B.concat([d.B[0]]) : d.B)) });
    }
    function spojTahu(drahy, rr) {
      const t = drahy.map(d => (d.uzavrena ? tahUzavreny(d.B, rr) : tahOtevreny(d.B, rr))).filter(Boolean);
      return t.length ? spoj(t) : null;
    }
    /** Značky do desky: oříznout na desku zmenšenou o 0,8 mm, bez otvorů a prolisu. */
    const orizni = (cs, deska, bez = []) => {
      if (!cs) return null;
      let c = kk(cs.intersect(kk(deska.offset(-0.8, 'Round', 2, 24))));
      for (const b of bez) if (b) c = kk(c.subtract(b));
      return c.isEmpty() ? null : c;
    };

    const dily = [];
    try {
      if (P.druh === 'krivka') {
        const B = P.body, N = P.n, W = P.w, A = P.A, S = P.S, n = B.length;
        P.ostrovy = 0;
        const Bz = S.map(i => B[i]);              // zjednodušená dráha hrotu (celá)
        const tah = tahOtevreny(Bz, r);
        const R = Math.min(p.deska.zaobleni, Math.max(0, P.wMin / 3 - 0.1));
        const blizko = tahOtevreny(Bz, r + R + 1.5) || null;
        const um = P.umisteni;
        // značky podél křivky (celá křivka, každý díl si je ořízne)
        const prvky = [], h0 = A.L / (n - 1);
        const idxS = s => Math.max(0, Math.min(n - 1, Math.round(s / h0)));
        const bodNa = (i, d) => [B[i][0] + d * N[i][0], B[i][1] + d * N[i][1]];
        const smer = i => [P.sg * N[i][1], -P.sg * N[i][0]];       // tečna
        const osaTextu = i => [N[i][1], -N[i][0]];                  // x-osa textu tak, aby „nahoru“ = od hrany
        const d1 = P.d1, mezKonce = 1.2;
        if (zn.typ !== 'zadne' && zn.stupnice) {
          const kr = zn.krok, jMin = Math.ceil((0 - P.s0) / kr - 1e-9), jMax = Math.floor((A.L - P.s0) / kr + 1e-9);
          for (let j = jMin; j <= jMax; j++) {
            const s = P.s0 + j * kr;
            if (s < mezKonce || s > A.L - mezKonce) continue;
            const i = idxS(s), cm = Math.abs(j * kr) % 10 < 1e-6, pul = Math.abs(j * kr) % 5 < 1e-6;
            const delka = cm ? 4 : pul ? 3 : 2;
            if (W[i] < d1 + delka + 1.5) continue;
            prvky.push(cara(bodNa(i, d1), bodNa(i, d1 + delka)));
            if (zn.cisla && cm && !(j === 0 && p.znacky.pocatek === 'vrchol' && P.zn.vrchol && zn.body)) {
              const hT = Math.min(zn.vyska, Math.max(2, W[i] - (d1 + 5.2) - 1.5));
              if (W[i] > d1 + 5.2 + hT + 1) {
                const c = bodNa(i, d1 + 5.2 + hT / 2), [ux, uy] = osaTextu(i);
                const blizkoRezu = P.dily.slice(1).some(dd => Math.abs(A.s[dd.ia] - s) < 9);
                const vProlisu = um.prolis && Math.hypot(um.prolis.x - c[0], um.prolis.y - c[1]) < um.prolis.a + hT + 1;
                const vOtvoru = um.otvor && Math.hypot(um.otvor.x - c[0], um.otvor.y - c[1]) < um.otvor.R + hT + 1;
                if (blizkoRezu || vProlisu || vOtvoru) continue;
                const t = text(String(Math.round(Math.abs(j * kr) / 10)), hT, c[0], c[1], ux, uy);
                if (t.cs) prvky.push(t.cs);
              }
            }
          }
        }
        if (zn.typ !== 'zadne' && zn.body) {
          for (const b of P.zn.body) {
            const naKrivce = KR.nejblizsi(B, b.x, b.y);
            if (naKrivce.d < 0.3) {          // vrchol / inflexe na hraně: dlouhá ryska přes pás
              const i = naKrivce.i;
              prvky.push(cara(bodNa(i, d1), bodNa(i, Math.min(W[i] - 2 + r, d1 + 9))));
            } else if (P.vDesce(b.x, b.y) && P.vzdalenost(b.x, b.y, 6).d > d1 + 2.5) {
              prvky.push(cara([b.x - 2.2, b.y], [b.x + 2.2, b.y]), cara([b.x, b.y - 2.2], [b.x, b.y + 2.2]));
              const t = text(b.popis, 2.5, b.x + 3.4, b.y + 3.4, 1, 0, false);
              if (t.cs) prvky.push(t.cs);
            }
          }
          const pr2 = P.zn.primky.map(q => cara(q.a, q.b, Math.max(0.42, sir * 0.85)));
          const okraj = pr2.length ? tahOtevreny(Bz, d1 + 5.5 + (zn.cisla ? zn.vyska + 1.5 : 0)) : null;
          if (pr2.length) prvky.push(okraj ? kk(spoj(pr2).subtract(okraj)) : spoj(pr2));
        }
        if (zn.typ !== 'zadne' && zn.popis) {
          const txt = `${P.zn.popis}${P.zn.popis ? ' ' : ''}R${fmt(r, 2)}`;
          const hT = Math.min(zn.vyska, 3);
          let umisten = false;
          for (const f of [0.25, 0.75, 0.4, 0.6, 0.15, 0.85, 0.5]) {
            const i = idxS(A.L * f), d = Math.max(d1 + 5.2 + (zn.cisla ? Math.min(zn.vyska, 3.5) + 1.2 : 0), d1 + 2) + hT / 2 + 0.6;
            const c = bodNa(i, d), [ux, uy] = osaTextu(i), sirka = PIS.text(txt, hT).sirka;
            const rohy = [[-sirka / 2 - 1, -hT / 2 - 1], [sirka / 2 + 1, -hT / 2 - 1], [sirka / 2 + 1, hT / 2 + 1], [-sirka / 2 - 1, hT / 2 + 1], [0, hT / 2 + 1], [0, -hT / 2 - 1]]
              .map(([a, bb]) => [c[0] + a * ux - bb * uy, c[1] + a * uy + bb * ux]);
            if (!rohy.every(([x, y]) => P.vDesce(x, y) && P.vzdalenost(x, y, d1 + 6).d > d1 + 4)) continue;
            if (um.otvor && Math.hypot(um.otvor.x - c[0], um.otvor.y - c[1]) < sirka / 2 + um.otvor.R + 2) continue;
            if (um.prolis && Math.hypot(um.prolis.x - c[0], um.prolis.y - c[1]) < sirka / 2 + um.prolis.a + 2) continue;
            const t = text(txt, hT, c[0], c[1], ux, uy);
            if (t.cs) { prvky.push(t.cs); umisten = true; }
            break;
          }
          P.popisUmisten = umisten;
        }
        const znCS = spoj(prvky);
        const otvorCS = um.otvor ? kruhDira(um.otvor.R, um.otvor.x, um.otvor.y) : null;
        const otvorOkoli = um.otvor ? kruh(um.otvor.R + 1.2, um.otvor.x, um.otvor.y) : null;
        let prolisCS = null;
        if (um.prolis) {
          const e = KR.elipsaBody(um.prolis.a, um.prolis.b, 96), c = Math.cos(um.prolis.uhel), s = Math.sin(um.prolis.uhel);
          prolisCS = poly(e.map(([x, y]) => [um.prolis.x + c * x - s * y, um.prolis.y + s * x + c * y]));
        }
        // díly: pás z jejich úseků, zámky spojů
        const trojuhelniky = (ia, ib) => {
          const T3 = [];
          for (let q = 1; q < S.length; q++) {
            const i = S[q - 1], j = S[q];
            if (i < ia || j > ib) continue;
            const bi = [B[i][0] + W[i] * N[i][0], B[i][1] + W[i] * N[i][1]], bj = [B[j][0] + W[j] * N[j][0], B[j][1] + W[j] * N[j][1]];
            for (const t of [[B[i], B[j], bj], [B[i], bj, bi]]) {
              const pl = (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[1][1] - t[0][1]) * (t[2][0] - t[0][0]);
              if (Math.abs(pl) < 1e-10) continue;
              T3.push(pl > 0 ? t : [t[0], t[2], t[1]]);
            }
          }
          return kk(new CS(T3, 'Positive'));
        };
        // zaoblení rohů na celém pásu (řezy mezi díly zůstanou ostré), u hrany přesný tvar
        const pasCely = trojuhelniky(0, n - 1);
        let tvarCely = R > 0.05 ? kk(kk(pasCely.offset(-R, 'Round', 2, 32)).offset(R, 'Round', 2, 32)) : pasCely;
        if (blizko && R > 0.05) tvarCely = kk(tvarCely.add(kk(pasCely.intersect(blizko))));
        const pasy = P.dily.length === 1 ? [tvarCely] : P.dily.map(d => kk(tvarCely.intersect(trojuhelniky(d.ia, d.ib))));
        // zámky: tvar v rovině řezu, střed na půli šířky desky
        const zamky = [];
        for (let j = 1; j < P.dily.length; j++) {
          const i = P.dily[j].ia, t = smer(i), nn = N[i], wR = W[i], zac = r + (maZkoseni(p) ? h.zkoseni : 0) + 1.2, wEf = Math.max(4, wR - zac - 1.5);
          const c = bodNa(i, zac + wEf / 2), Lz = Math.min(9, Math.max(3, 0.5 * wEf));
          const loc = ([x, y]) => [c[0] + x * t[0] + y * nn[0], c[1] + x * t[1] + y * nn[1]];
          let tvar;
          if (p.deleni.spoj === 'rybina') {
            const wr = 0.42 * wEf, wt = Math.min(wEf * 0.8, wr + 2 * Lz * Math.tan(rad(14)));
            tvar = poly([[-0.6, -wr / 2], [Lz, -wt / 2], [Lz, wt / 2], [-0.6, wr / 2]].map(loc));
            tvar = kk(kk(tvar.offset(-0.3, 'Round', 2, 16)).offset(0.3, 'Round', 2, 16));
          } else if (p.deleni.spoj === 'puzzle') {
            const Rk = Math.min(0.26 * wEf, Lz / 2 + 0.6), wn = 0.62 * Rk * 2;
            const cc = loc([Lz - Rk, 0]);
            tvar = kk(CS.union([poly([[-0.6, -wn / 2], [Lz - Rk, -wn / 2], [Lz - Rk, wn / 2], [-0.6, wn / 2]].map(loc)), kruh(Rk, cc[0], cc[1], 48)]));
          } else tvar = null;
          zamky.push(tvar);
        }
        P.dily.forEach((d, j) => {
          let deska = pasy[j];
          if (j < P.dily.length - 1 && zamky[j]) deska = kk(deska.add(zamky[j]));
          if (j > 0 && zamky[j - 1]) deska = kk(deska.subtract(kk(zamky[j - 1].offset(p.deleni.vule, 'Round', 2, 24))));
          if (tah) deska = kk(deska.subtract(tah));
          {   // ostrůvky za křivkou (pás přes střed velmi ostrého oblouku) zahodit – zůstane největší souvislá deska
            const casti = deska.decompose();
            if (casti.length > 1) {
              casti.sort((a, b2) => b2.area() - a.area());
              for (const c of casti.slice(1)) { if (c.area() > 0.5) P.ostrovy = (P.ostrovy || 0) + 1; c.delete(); }
              deska = kk(casti[0]);
            } else for (const c of casti) c.delete();
          }
          if (otvorCS) deska = kk(deska.subtract(otvorCS));
          const zc = orizni(znCS, deska, [otvorOkoli, prolisCS ? kk(prolisCS.offset(1, 'Round', 2, 24)) : null].concat(j > 0 && zamky[j - 1] ? [kk(zamky[j - 1].offset(p.deleni.vule + 0.8, 'Round', 2, 16))] : []));
          const pr = prolisCS ? (() => { const x = kk(prolisCS.intersect(deska)); return x.isEmpty() ? null : x; })() : null;
          const dd = dil3D(d, deska, [{ B: Bz.filter((q, k2) => S[k2] >= d.ia - 30 && S[k2] <= d.ib + 30), uzavrena: false }], zc, { prolis: pr });
          dd.krivky = [B.slice(d.ia, d.ib + 1).filter((_, k2) => k2 % 2 === 0 || k2 === d.ib - d.ia)];
          dd.otvor = um.otvor && um.otvor.dil === j ? um.otvor : null;
          dd.uhelTisku = d.nat.uhel;
          dily.push(dd);
        });
      } else if (P.druh === 'french') {
        for (const d of P.dily) {
          let deska = kk(poly(d.obrys).subtract(spoj(d.okna.map(o => poly(o)))));
          const drahy = [{ B: d.obrys, uzavrena: true }].concat(d.okna.map(o => ({ B: o, uzavrena: true })));
          const t = spojTahu(drahy, r);
          if (r > 1e-3) deska = kk(deska.subtract(t));
          const um = d.umisteni;
          if (um.otvor) deska = kk(deska.subtract(kruhDira(um.otvor.R, um.otvor.x, um.otvor.y)));
          let zc = null;
          if (zn.typ !== 'zadne' && um.popis && um.popis.d > 4) {
            const hT = Math.min(zn.vyska + 1, Math.max(2.5, um.popis.d * 0.9));
            const tx = text(d.id, hT, um.popis.x, um.popis.y, 1, 0);
            const t2 = zn.popis && um.popis.d > 7 ? text(`R${fmt(r, 2)}`, 2.2, um.popis.x, um.popis.y - hT / 2 - 2.4, 1, 0) : null;
            zc = orizni(spoj([tx.cs, t2 && t2.cs].filter(Boolean)), deska);
          }
          const dd = dil3D(d, deska, drahy, zc);
          dd.uhelTisku = d.nat.uhel;
          dd.otvor = um.otvor || null;
          dily.push(dd);
        }
      } else if (P.druh === 'kalibrace') {
        const L = P.L, D = P.D;
        let deska = kk(kk(CS.square([L, D])).translate([0, -D / 2]));
        const drahy = P.hrany.map(b => ({ B: b, uzavrena: false }));
        const prvky = [];
        if (zn.typ !== 'zadne') {
          const d1 = odstupZnacek(p), x0 = 4;
          for (let mm = 0; mm <= 50 && x0 + mm <= L - 3; mm++) {
            const dl = mm % 10 === 0 ? 4.5 : mm % 5 === 0 ? 3.2 : 2;
            prvky.push(cara([x0 + mm, -D / 2 + d1], [x0 + mm, -D / 2 + d1 + dl], Math.min(sir, 0.5)));
            if (mm % 10 === 0) { const t = text(String(mm / 10), 3, x0 + mm, -D / 2 + d1 + 7.2, 1, 0); if (t.cs) prvky.push(t.cs); }
          }
          const t = text(`D${fmt(D, 0)} R${fmt(r, 2)}`, 3, 4, D / 2 - d1 - 3, 1, 0, false);
          if (t.cs) prvky.push(t.cs);
        }
        const tah = spojTahu(drahy, r);
        if (r > 1e-3) deska = kk(deska.subtract(tah));
        const um = P.umisteni;
        let zamek = null;
        if (P.dily.length > 1) {
          // zámek mezi čísly stupnice (dole) a horní hranou
          const d1 = odstupZnacek(p), y0 = -D / 2 + d1 + (zn.typ !== 'zadne' ? 9.6 : 1.5), y1 = D / 2 - d1 - 1, yc = (y0 + y1) / 2, wEf = Math.max(4, y1 - y0);
          const xc = L / 2, Lz = Math.min(9, 0.5 * wEf), wr = 0.42 * wEf, wt = Math.min(0.8 * wEf, wr + 2 * Lz * Math.tan(rad(14)));
          zamek = kk(kk(poly([[xc - 0.6, yc - wr / 2], [xc + Lz, yc - wt / 2], [xc + Lz, yc + wt / 2], [xc - 0.6, yc + wr / 2]]).offset(-0.3, 'Round', 2, 16)).offset(0.3, 'Round', 2, 16));
        }
        const znCS = spoj(prvky);
        P.dily.forEach((d, j) => {
          let ds = deska;
          if (P.dily.length > 1) {
            const pul = j === 0 ? kk(kk(CS.square([L / 2, D + 2])).translate([0, -D / 2 - 1])) : kk(kk(CS.square([L / 2, D + 2])).translate([L / 2, -D / 2 - 1]));
            ds = kk(ds.intersect(pul));
            ds = j === 0 ? kk(ds.add(zamek)) : kk(ds.subtract(kk(zamek.offset(p.deleni.vule, 'Round', 2, 24))));
          }
          if (um.otvor && um.otvor.dil === j) ds = kk(ds.subtract(kruhDira(um.otvor.R, um.otvor.x, um.otvor.y)));
          const zc = orizni(znCS, ds, [um.otvor && um.otvor.dil === j ? kruh(um.otvor.R + 1.2, um.otvor.x, um.otvor.y) : null].concat(j === 1 && zamek ? [kk(zamek.offset(p.deleni.vule + 0.8, 'Round', 2, 16))] : []));
          const dd = dil3D(d, ds, drahy, zc);
          dd.uhelTisku = d.nat.uhel;
          dd.otvor = um.otvor && um.otvor.dil === j ? um.otvor : null;
          dily.push(dd);
        });
      } else {
        const o = P.obdelnik, R = 4;
        let deska = kk(kk(kk(kk(CS.square([o.x1 - o.x0 - 2 * R, o.y1 - o.y0 - 2 * R])).translate([o.x0 + R, o.y0 + R])).offset(R, 'Round', 2, 32)));
        const drahy = P.otvory.map(q => ({ B: KR.elipsaBody(q.a, q.b).map(([x, y]) => [q.x + x, q.y + y]), uzavrena: true, konvexni: true }));
        const diry = spoj(drahy.map(d => poly(d.B)));
        deska = kk(deska.subtract(diry));
        if (r > 1e-3) deska = kk(deska.subtract(spojTahu(drahy, r)));
        const um = P.umisteni;
        if (um.otvor) deska = kk(deska.subtract(kruhDira(um.otvor.R, um.otvor.x, um.otvor.y)));
        const prvky = [];
        if (zn.typ !== 'zadne') {
          const d1 = P.d1s;
          for (const q of P.otvory) {
            if (p.sablona.osy) for (const [ux, uy, rr] of [[1, 0, q.a], [-1, 0, q.a], [0, 1, q.b], [0, -1, q.b]]) {
              const z = rr + r + d1;
              prvky.push(cara([q.x + ux * z, q.y + uy * z], [q.x + ux * (z + 2.6), q.y + uy * (z + 2.6)], Math.min(sir, 0.5)));
            }
            const t = text(fmt(q.D, 1), P.hT, q.x, q.ly, 1, 0);
            if (t.cs) prvky.push(t.cs);
          }
          const tt = text(`${P.titul ? P.titul + ' ' : ''}R${fmt(r, 2)}`, Math.min(zn.vyska, 3.5), o.x0 + p.sablona.okraj, -p.sablona.okraj / 2 - P.hlavicka / 2 - 0.5, 1, 0, false);
          if (tt.cs) prvky.push(tt.cs);
        }
        const zc = orizni(spoj(prvky), deska, [um.otvor ? kruh(um.otvor.R + 1.2, um.otvor.x, um.otvor.y) : null]);
        const d = P.dily[0];
        const dd = dil3D(d, deska, drahy, zc);
        dd.uhelTisku = d.nat.uhel;
        dd.otvor = um.otvor || null;
        dily.push(dd);
      }
      return { dily, plan: P, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Manifold → síť pro náhled a export (svaření shodných vrcholů ve float32, kontrola těles) – vzor spirograf_kolecka. */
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

  /* ---------------- tisk ---------------- */
  /** Natočí síť kolem osy z (tisková poloha – díl se vejde na podložku). */
  function natoc(d, uhel) {
    if (!uhel) return d;
    const c = Math.cos(uhel), s = Math.sin(uhel), P = new Float32Array(d.poz.length);
    for (let i = 0; i < P.length; i += 3) { const x = d.poz[i], y = d.poz[i + 1]; P[i] = c * x - s * y; P[i + 1] = s * x + c * y; P[i + 2] = d.poz[i + 2]; }
    return Object.assign({}, d, { poz: P });
  }
  /** Díly na podložce: natočené do nejlepší polohy, v řadách. */
  function rozlozeni(dily, kusu = 1, podlozka = 220) {
    return G.tiskoveRozlozeni(dily.map(d => natoc(d, d.uhelTisku || 0)), kusu, 6, podlozka);
  }

  function kontrolyModelu(p, model) {
    const H = [], P = model.plan;
    for (const d of model.dily) {
      const { previs, most } = G.rozborTisku(d, p.tisk.uhel);
      if (previs > 3) H.push({ uroven: 'varovani', pole: [], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(previs, 0)} mm² – potřebuje podpory.` });
      if (most > 0.5) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy ${fmt(most, 0)} mm².` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: ['deska.sirka'], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa – deska se rozpadla (příliš úzká nebo zakrytá).` });
    }
    if (P.druh === 'krivka' && P.ostrovy) H.push({ uroven: 'varovani', pole: ['deska.sirka', 'hrana.hrot'], text: `V ostrém oblouku se od desky oddělilo ${P.ostrovy} ${P.ostrovy === 1 ? 'kousek' : 'kousků'} – vynechány; hrana tam nebude.` });
    if (P.druh === 'krivka' && p.znacky.typ !== 'zadne' && p.znacky.popis && P.popisUmisten === false) H.push({ uroven: 'info', pole: ['znacky.vyska', 'deska.sirka'], text: 'Popis parametrů se na desku nevešel – vynechán.' });
    return H;
  }

  /** Kusovník: tištěné díly a doplňky. */
  function kusovnik(p, model) {
    const r = [], ks = p.tisk.kusu, mat = MATERIALY[p.tisk.material], P = model.plan;
    for (const d of model.dily) {
      const b = G.obal(d.poz);
      r.push({ druh: 'tisk', nazev: d.nazev, ks, rozmer: `${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} × ${fmt(b[5] - b[2], 1)}`, g: d.objem * mat.hustota / 1000,
        pozn: d.spec.druh === 'krivka' ? `hrana ${fmt(P.A.L * (d.spec.ib - d.spec.ia) / (P.body.length - 1), 0)} mm` : d.spec.druh === 'french' ? `obvod ${fmt(d.spec.A.L, 0)} mm` : '' });
    }
    if (model.dily.length > 1 && P.druh === 'krivka') r.push({ druh: 'nakup', nazev: 'Vteřinové lepidlo (CA)', ks: 1, rozmer: '', pozn: `${model.dily.length - 1} ${model.dily.length === 2 ? 'spoj' : 'spoje'} – slepit na rovné desce` });
    if (P.druh === 'kalibrace' && model.dily.length > 1) r.push({ druh: 'nakup', nazev: 'Posuvné měřítko', ks: 1, rozmer: '', pozn: 'změřit vzdálenost čar a lícování spoje' });
    const hrot = p.hrana.hrot === 'vlastni' ? `hrot Ø ${fmt(p.hrana.prumer, 2)} mm` : HROTY[p.hrana.hrot].nazev;
    r.push({ druh: 'nakup', nazev: hrot[0].toUpperCase() + hrot.slice(1), ks: 1, rozmer: '', pozn: `kompenzace r = ${fmt(polomerHrotu(p), 2)} mm` });
    return r;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const d = NAZVY.druh[p.druh];
    if (p.druh === 'krivka') return `${d} · ${KR.TYPY[p.krivka.typ]} · deska ${fmt(p.deska.sirka, 0)} × ${fmt(p.deska.tloustka, 1)} mm`;
    if (p.druh === 'elipsy') return `${d} ${fmt(p.elipsy.uhel, 2)}° · ${p.elipsy.velikosti}`;
    if (p.druh === 'kruznice') return `${d} · ${p.kruznice.prumery}`;
    if (p.druh === 'french') return `${d} · ${NAZVY.french[p.french.tvar]} · ${fmt(p.french.delka, 0)} mm`;
    return `${d} · ${fmt(p.kalibrace.delka, 0)} × ${fmt(p.kalibrace.sirka, 0)} mm`;
  }
  const TYP = 'krivitka';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Křivítka');

  const API = {
    AKTUALIZACE, HROTY, MATERIALY, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, PRENOS,
    normalizuj, predvolba, polomerHrotu, odstupZnacek, maZkoseni, maStupinek, ctiCisla, natoceni, uvnitr, plan, kontroly,
    postav, sit, natoc, rozlozeni, kontrolyModelu, kusovnik, popis, ulozProjekt, nactiProjekt, segmenty,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal, KR,
  };
  if (uzel) module.exports = API; else window.KRIV = API;
})();
