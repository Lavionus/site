/* Teselace – dílky, které do sebe zapadnou a vyplní rovinu: jádro generátoru bez DOM (spustitelné v node).
   Druhy: escherovská teselace (deformované hrany podle symetrie), pravidelné a archimedovská dláždění (+ Cairo, kosočtverce),
   aperiodická (Penrose drak a šipka / kosočtverce se zámky, „einstein“ klobouk), sady (pentomina, hexiamonda, Voroného mozaika)
   a kalibrační dvojice s vůlemi. Rovinnou geometrii počítá geometrie.js (TESEL_GEOM).
   3D: dílek = hranol tloušťky tl, obrys posunutý dovnitř o polovinu vůle (miter, vrcholy 1:1), zkosení / zaoblení horní hrany
   vlastní sítí (prstence + triangulace manifoldu), reliéf (vyvýšená plošina), dvoubarevné dílky (výměna filamentu / 3MF s více tělesy),
   kapsy pro válcové magnety a čísla ražená zespodu (zrcadlově – čtou se po otočení); rám / podnos na shluk dílků.
   Každý díl je postavený v TISKOVÉ POLOZE (z = 0 na podložce, spodní strana dolů). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const T = uzel ? require('./geometrie.js') : window.TESEL_GEOM;
  const PISMO = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const MOT = (uzel ? require('./motivy.js') : window.TESEL_MOTIVY) || [];
  const fmt = G.fmt, kopie = G.kopie, iso = T.iso;
  const AKTUALIZACE = '12/2026';

  const MATERIALY = {
    PLA: { nazev: 'PLA', hustota: 1.24 },
    PETG: { nazev: 'PETG', hustota: 1.27 },
    ABS: { nazev: 'ABS / ASA', hustota: 1.05 },
    TPU: { nazev: 'TPU 95A', hustota: 1.21 },
  };
  const NAZVY = {
    druh: { escher: 'escherovská teselace', pravidelne: 'pravidelné a archimedovské dláždění', aperiodicke: 'aperiodické dláždění', sada: 'sada dílků', kalibrace: 'kalibrační dvojice' },
    mrizka: Object.fromEntries(Object.entries(T.ESCHER_TYPY).map(([k, v]) => [k, v.nazev])),
    pravidelne: Object.fromEntries(Object.entries(T.ARCH_DEF).map(([k, v]) => [k, v.nazev])),
    aperiodicke: { kite: 'Penrose – drak a šipka (P2)', rhomb: 'Penrose – kosočtverce (P3)', hat: 'Klobouk – „einstein“ monotile' },
    sada: { pentomina: 'Pentomina (12 dílků)', hexiamonda: 'Hexiamonda (12 dílků)', voronoi: 'Voroného mozaika' },
    obdelnik: { '6x10': '6 × 10', '5x12': '5 × 12', '4x15': '4 × 15', '3x20': '3 × 20' },
    hexi: { '6x6': 'kosočtverec 6 × 6', '4x9': 'rovnoběžník 4 × 9' },
    oblast: { obdelnik: 'obdélník', kruh: 'kruh' },
    hrana: { zkoseni: 'zkosení', zaobleni: 'zaoblení', zadna: 'ostrá' },
    barvy: { jedna: 'jedna barva', vymena: 'výměna filamentu (pauza ve výšce)', telesa: '3MF – vrchní vrstva jako druhé těleso' },
    ramTvar: { obrys: 'podle obrysu dílků', obdelnik: 'obdélník' },
    rozlozeni: { auto: 'automaticky (hustě, když se vejde)', huste: 'hustě – jako skládanka s mezerou', rady: 'v řadách' },
    kresba3d: { zadna: 'bez kresby', ryti: 'vyrytá', vystupek: 'vystouplá', vlozka: 'vložka – druhé těleso (3MF)' },
    paleta: { escher: 'Escher – zemité', pastel: 'pastelová', kontrast: 'kontrastní', monochrom: 'odstíny modré', vlastni: 'vlastní' },
    barveni: { auto: 'automaticky (periodicky, sousedé různě)', sousede: 'sousedé různou barvou', typ: 'podle tvaru', orientace: 'podle natočení' },
    start: { slunce: 'slunce (5 draků)', hvezda: 'hvězda (5 šipek)' },
    motiv: Object.fromEntries([['', '– vlastní tvar –']].concat(MOT.map(m => [m.id, m.nazev]))),
  };
  /** Barvy dílků – odlišné od legendy převisů (žlutá = strop/most, červená = převis) i od sebe navzájem. */
  const PALETA = ['#2FA58F', '#4F86D9', '#7E6BC9', '#5E9E4A', '#3BAFC4', '#6C7A89', '#2E5FA8', '#A05FB5'];
  const BARVY = { podklad: '#C9C2B0', ram: '#6C7A89', kalibrace: '#4F86D9', kresba: '#2B2A33' };
  /** Palety plochy i 3D dílků (všechny odlišné od legendy převisů – měřeno v testu). */
  const PALETY = {
    escher: ['#C9A27E', '#7A4E3A', '#3F6E8C', '#8FA36B'],
    pastel: ['#F2B8A2', '#A7C7E7', '#B9DDA8', '#D9C2EE'],
    kontrast: PALETA,
    monochrom: ['#2E5FA8', '#4F86D9', '#86AEEB', '#BDD3F5'],
  };
  function paleta(p) {
    if (p.grafika.paleta === 'vlastni') {
      const v = String(p.grafika.vlastni || '').split(/[;,\s]+/).filter(x => /^#[0-9a-fA-F]{6}$/.test(x));
      if (v.length >= 2) return v;
    }
    return PALETY[p.grafika.paleta] || PALETY.escher;
  }

  /** Vlastní předlohy hran (ne kopie Escherových děl): normované body [u, w] volných hran. */
  const KRIVKY = {
    ryba: [[[0.25, 0.05], [0.4, 0.22], [0.5, 0.05], [0.7, -0.1], [0.85, -0.02]], [[0.08, -0.05], [0.2, -0.33], [0.32, -0.12], [0.5, 0.25], [0.68, -0.12], [0.8, -0.33], [0.92, -0.05]]],   // ocas vlevo, hlava vpravo, ploutev nahoře
    ptak: [[[0.15, 0.08], [0.32, -0.16], [0.55, -0.02], [0.78, 0.14]], [[0.2, -0.12], [0.36, -0.02], [0.52, -0.16], [0.75, 0.06]]],
    jesterka: [[[0.2, 0.12], [0.45, -0.1], [0.72, 0.1]], [[0.28, -0.14], [0.55, 0.12], [0.8, -0.04]], [[0.22, 0.1], [0.5, -0.12], [0.76, 0.06]]],
    vrtule: [[[0.3, -0.18], [0.6, 0.1], [0.85, 0.06]], [[0.25, 0.12], [0.55, -0.14], [0.8, 0.02]]],
    vlna: [[[0.18, 0.1]], [[0.3, -0.1]], [[0.2, 0.08]], [[0.3, 0.1]]],
  };

  /** Motiv → parametry escherovské buňky (velikost tak, aby dílek měl ≈ plochu cil mm²). */
  function escherMotivu(id, cil = 1300) {
    const m = MOT.find(x => x.id === id);
    if (!m) return null;
    const z1 = T.escherZaklad({ mrizka: m.mrizka, a: 1, pomer: m.pomer, uhel: m.uhel, krivky: [] });
    const a = Math.round(Math.sqrt(cil / Math.abs(z1.plochaBunky)));
    return { mrizka: m.mrizka, a, pomer: m.pomer, uhel: m.uhel, natoceni: m.natoceni, motiv: m.id, krivky: kopie(m.krivky), kresba: kopie(m.kresba) };
  }
  const VYCHOZI = {
    verze: 1, nazev: 'Ryby', druh: 'escher',
    escher: Object.assign({ mrizka: 'ctverec', a: 36, pomer: 1, uhel: 75, hladke: true, jemnost: 6, zjednodusit: 0.05, natoceni: 0, motiv: '', krivky: [], kresba: [] },
      escherMotivu('ryba') || {}),
    pravidelne: { typ: '4.8.8', a: 18 },
    aperiodicke: { typ: 'kite', a: 32, zamky: 0.1, start: 'slunce', oblouky: false },
    sada: { typ: 'pentomina', bunka: 16, obdelnik: '6x10', hexi: '6x6', oblast: 'kruh', sirka: 100, vyska: 80, pocet: 7, seed: 3, relaxace: 3 },
    kalibrace: { vule: '0,1; 0,2; 0,3; 0,4', velikost: 22 },
    dilky: { n: 4, m: 3, tl: 5, vule: 0.2, hrana: 'zaobleni', hranaMm: 0.8, cisla: true, vyskaCisel: 5, magnety: false, magnetD: 6, magnetH: 2, magnetVule: 0.2 },
    kresba: { rezim3d: 'ryti', hloubka: 0.6, sirka: 0.9, odstup: 1 },
    povrch: { relief: false, okraj: 2.5, vyska: 1 },
    barvy: { rezim: 'jedna', vrstva: 1 },
    ram: { ano: false, tvar: 'obrys', okraj: 6, dno: 1.6, vyska: 3 },
    plocha: { sirka: 600, vyska: 400 },
    grafika: { paleta: 'escher', barveni: 'auto', obrys: 1.6, stin: true, kresba: true, metamorfoza: false, vlastni: '#C9A27E; #7A4E3A; #3F6E8C; #8FA36B' },
    tisk: { material: 'PLA', vrstva: 0.2, uhel: 45, podlozka: 220, mezera: 4, rozlozeni: 'auto' },
  };
  const MEZE = {
    'escher.a': [8, 200], 'escher.pomer': [0.4, 2.5], 'escher.uhel': [45, 135], 'escher.jemnost': [2, 24, 1], 'escher.zjednodusit': [0, 0.3], 'escher.natoceni': [-180, 180],
    'kresba.hloubka': [0.2, 3], 'kresba.sirka': [0.3, 3], 'kresba.odstup': [0.3, 5], 'grafika.obrys': [0, 6],
    'pravidelne.a': [4, 150], 'aperiodicke.a': [6, 150], 'aperiodicke.zamky': [0, 0.12],
    'sada.bunka': [5, 60], 'sada.sirka': [20, 600], 'sada.vyska': [20, 600], 'sada.pocet': [2, 60, 1], 'sada.seed': [1, 99999, 1], 'sada.relaxace': [0, 10, 1],
    'kalibrace.velikost': [12, 60],
    'dilky.n': [1, 12, 1], 'dilky.m': [1, 12, 1], 'dilky.tl': [1.2, 30], 'dilky.vule': [0, 1], 'dilky.hranaMm': [0, 3], 'dilky.vyskaCisel': [2, 20],
    'dilky.magnetD': [2, 25], 'dilky.magnetH': [0.5, 10], 'dilky.magnetVule': [0, 0.6],
    'povrch.okraj': [0.4, 20], 'povrch.vyska': [0.2, 6], 'barvy.vrstva': [0.2, 10],
    'ram.okraj': [2, 40], 'ram.dno': [0.6, 10], 'ram.vyska': [0.6, 30],
    'plocha.sirka': [20, 5000], 'plocha.vyska': [20, 5000],
    'tisk.vrstva': [0.05, 0.4], 'tisk.uhel': [20, 75], 'tisk.podlozka': [80, 600], 'tisk.mezera': [1, 30],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), 'escher.mrizka': Object.keys(T.ESCHER_TYPY), 'pravidelne.typ': Object.keys(T.ARCH_DEF),
    'aperiodicke.typ': Object.keys(NAZVY.aperiodicke), 'sada.typ': Object.keys(NAZVY.sada), 'sada.obdelnik': Object.keys(NAZVY.obdelnik), 'sada.hexi': Object.keys(NAZVY.hexi),
    'sada.oblast': Object.keys(NAZVY.oblast), 'dilky.hrana': Object.keys(NAZVY.hrana), 'barvy.rezim': Object.keys(NAZVY.barvy),
    'ram.tvar': Object.keys(NAZVY.ramTvar), 'tisk.material': Object.keys(MATERIALY), 'tisk.rozlozeni': Object.keys(NAZVY.rozlozeni),
    'kresba.rezim3d': Object.keys(NAZVY.kresba3d), 'grafika.paleta': Object.keys(NAZVY.paleta), 'grafika.barveni': Object.keys(NAZVY.barveni),
    'aperiodicke.start': Object.keys(NAZVY.start), 'escher.motiv': Object.keys(NAZVY.motiv),
  };
  const MAX_BODU = 24, MAX_DILU = 144, MAX_KRESBY = 120;

  /** Předvolby: jen odchylky od výchozího projektu. Skupina = druh (první skupina Předvoleb). */
  const PREDVOLBY = [
    ...MOT.map(m => ({ id: m.id, skupina: 'Escherovská teselace', nazev: `${m.ikona} ${m.nazev}`, popis: T.ESCHER_TYPY[m.mrizka].nazev,
      p: { nazev: m.nazev, escher: escherMotivu(m.id), dilky: { n: m.mrizka.startsWith('sestiuhelnik') ? 3 : 4, m: 3 } } })),
    { id: 'vrtule', skupina: 'Escherovská teselace', nazev: 'Větrníky – rotace 90°', popis: 'abstraktní tvar kolem vrcholů',
      p: { nazev: 'Větrníky', escher: { mrizka: 'ctverec_c4', a: 36, natoceni: 0, motiv: '', krivky: KRIVKY.vrtule, kresba: [] } } },
    { id: 'vlny', skupina: 'Escherovská teselace', nazev: 'Vlny – středy hran (C)', popis: 'každá hrana středově souměrná',
      p: { nazev: 'Vlny', escher: { mrizka: 'ctyruhelnik_c', a: 38, pomer: 0.9, uhel: 70, natoceni: 0, motiv: '', krivky: KRIVKY.vlna, kresba: [] } } },
    { id: 'cairo', skupina: 'Pravidelné a archimedovské', nazev: 'Káhirský pětiúhelník', popis: 'duál 3².4.3.4 – shodné pětiúhelníky',
      p: { nazev: 'Káhirská dlažba', druh: 'pravidelne', pravidelne: { typ: 'cairo', a: 22 }, dilky: { n: 4, m: 4 } } },
    { id: 'osmiuhelniky', skupina: 'Pravidelné a archimedovské', nazev: '4.8.8 – osmiúhelníky a čtverce', popis: 'archimedovské dláždění, rám',
      p: { nazev: 'Osmiúhelníky', druh: 'pravidelne', pravidelne: { typ: '4.8.8', a: 18 }, dilky: { n: 4, m: 4 }, ram: { ano: true } } },
    { id: 'sestiuhelniky', skupina: 'Pravidelné a archimedovské', nazev: 'Šestiúhelníky s magnety', popis: 'podtácky / dílky na lednici',
      p: { nazev: 'Šestiúhelníky', druh: 'pravidelne', pravidelne: { typ: '6.6.6', a: 25 }, dilky: { n: 3, m: 2, cisla: false, magnety: true } } },
    { id: 'penrose', skupina: 'Aperiodické', nazev: 'Penrose – drak a šipka', popis: 'zámky na hranách vynutí správné skládání',
      p: { nazev: 'Penrose P2', druh: 'aperiodicke', aperiodicke: { typ: 'kite', a: 32 }, dilky: { n: 5, m: 5 } } },
    { id: 'penrose3', skupina: 'Aperiodické', nazev: 'Penrose – kosočtverce s oblouky', popis: 'oblouky přes středy hran tvoří souvislé křivky',
      p: { nazev: 'Penrose P3', druh: 'aperiodicke', aperiodicke: { typ: 'rhomb', a: 26, oblouky: true }, dilky: { n: 5, m: 5 }, grafika: { barveni: 'typ' } } },
    { id: 'hat', skupina: 'Aperiodické', nazev: 'Klobouk – monotile', popis: 'jeden tvar (i zrcadlově), nikdy se neopakuje',
      p: { nazev: 'Klobouky', druh: 'aperiodicke', aperiodicke: { typ: 'hat', a: 7 }, dilky: { n: 4, m: 4 }, grafika: { barveni: 'orientace', paleta: 'pastel' } } },
    { id: 'pentomina', skupina: 'Sady dílků', nazev: 'Pentomina 6 × 10 s rámečkem', popis: '12 dílků, rámeček na vyřešení',
      p: { nazev: 'Pentomina', druh: 'sada', sada: { typ: 'pentomina', bunka: 16 }, dilky: { tl: 6 }, ram: { ano: true, tvar: 'obdelnik', okraj: 6, vyska: 4 } } },
    { id: 'hexiamonda', skupina: 'Sady dílků', nazev: 'Hexiamonda 6 × 6', popis: '12 dílků z trojúhelníků v kosočtverci',
      p: { nazev: 'Hexiamonda', druh: 'sada', sada: { typ: 'hexiamonda', bunka: 18 }, ram: { ano: true, tvar: 'obrys', okraj: 6, vyska: 3 } } },
    { id: 'voronoi', skupina: 'Sady dílků', nazev: 'Voroného podtácky', popis: 'kruh Ø 100 na 7 dílků, podnos',
      p: { nazev: 'Podtácky Voronoi', druh: 'sada', sada: { typ: 'voronoi', oblast: 'kruh', sirka: 100, pocet: 7 }, dilky: { tl: 4, cisla: false }, ram: { ano: true, tvar: 'obrys', okraj: 5, vyska: 2.4 } } },
    { id: 'kalibrace', skupina: 'Kalibrace', nazev: 'Kalibrační dvojice', popis: 'vůle 0,1–0,4 mm, hodnota vyražená zespodu',
      p: { nazev: 'Kalibrace vůle', druh: 'kalibrace' } },
  ];

  /* ---------------- normalizace ---------------- */
  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    const p = r.p, H = r.hlaseni;
    const k = Array.isArray(p.escher.krivky) ? p.escher.krivky : [];
    const cislo = (x, a, b) => { const y = G.ctiCislo(x); return Number.isFinite(y) ? Math.round(Math.min(b, Math.max(a, y)) * 1e4) / 1e4 : null; };
    const out = [];
    for (let i = 0; i < 4; i++) {
      const L = Array.isArray(k[i]) ? k[i] : [];
      const B = [];
      for (const q of L.slice(0, MAX_BODU)) {
        if (!Array.isArray(q) || q.length < 2) continue;
        const u = cislo(q[0], 0.01, 0.99), w = cislo(q[1], -0.6, 0.6);
        if (u === null || w === null) continue;
        // uzel: [u, w] hladký · [u, w, 0] ostrý · [u, w, tu, tw] hladký s vlastní tečnou
        if (q.length === 3 && G.ctiCislo(q[2]) === 0) B.push([u, w, 0]);
        else if (q.length >= 4 && cislo(q[2], -2, 2) !== null && cislo(q[3], -2, 2) !== null) B.push([u, w, cislo(q[2], -2, 2), cislo(q[3], -2, 2)]);
        else B.push([u, w]);
      }
      if (L.length > MAX_BODU) H.push(`escher.krivky[${i}]: nejvýš ${MAX_BODU} bodů na hranu`);
      out.push(B);
    }
    p.escher.krivky = out;
    // vnitřní kresba: čáry {b: [[x, y]…], z} a body {x, y, r} v souřadnicích buňky (jednotka = hrana a)
    const kr = [];
    for (const q of (Array.isArray(p.escher.kresba) ? p.escher.kresba : []).slice(0, MAX_KRESBY)) {
      if (!q || typeof q !== 'object') continue;
      if (Array.isArray(q.b)) {
        const b = q.b.slice(0, 400).map(t => (Array.isArray(t) ? [cislo(t[0], -5, 5), cislo(t[1], -5, 5)] : [null])).filter(t => t[0] !== null && t[1] !== null);
        if (b.length >= 2) kr.push(q.z ? { b, z: true } : { b });
      } else {
        const x = cislo(q.x, -5, 5), y = cislo(q.y, -5, 5), r = cislo(q.r, 0.002, 0.5);
        if (x !== null && y !== null && r !== null) kr.push({ x, y, r });
      }
    }
    p.escher.kresba = kr;
    p.grafika.vlastni = String(p.grafika.vlastni).slice(0, 120);
    p.kalibrace.vule = String(p.kalibrace.vule).slice(0, 120);
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    const q = kopie(VYCHOZI);
    if (pv && pv.p.escher && pv.p.escher.krivky) { q.escher.krivky = []; q.escher.kresba = []; }
    return normalizuj(G.slij(q, pv ? kopie(pv.p) : {})).p;
  }
  /** Seznam čísel „0,1; 0,2 0,3“ → čísla v mezích. */
  function ctiSeznam(t, a, b, max = 8) {
    const sez = [], chyby = [];
    for (const s of String(t || '').split(/[;\s]+/).filter(Boolean)) {
      const x = G.ctiCislo(s);
      if (!Number.isFinite(x) || x < a || x > b) { chyby.push(s); continue; }
      if (sez.length < max) sez.push(x);
    }
    return { sez, chyby };
  }

  /* ---------------- odvozené: dláždění, shluk, obarvení, třídy ---------------- */
  const velikostDilku = (p, o) => Math.sqrt(Math.max(1, o.plochaPrumer || 400));
  const klicOrientace = M => Math.round(Math.atan2(M[1], M[0]) * 1000) + (iso.det(M) < 0 ? 'z' : '');
  /** Escherovská plocha v oblasti ob (souřadnice plochy = otočené o natočení kolem středu buňky). */
  function escherPlocha(p, z, R, ob, max) {
    const Ri = iso.inv(R), rohy = [[ob[0], ob[1]], [ob[2], ob[1]], [ob[2], ob[3]], [ob[0], ob[3]]].map(q => iso.bod(Ri, q)), b = T.obal(rohy);
    return T.escherDlazdeni(z, b, max).map(d => {
      const G2 = iso.nasob(R, d.M), P = T.apl(R, d.poly);
      return { poly: P, G: G2, zrcadlo: d.zrcadlo, trida: d.zrcadlo ? 'Dílek zrcadlový' : 'Dílek' };
    }).filter(d => { const q = T.obal(d.poly); return q[2] >= ob[0] && q[0] <= ob[2] && q[3] >= ob[1] && q[1] <= ob[3]; });
  }
  function dlazdeni(p) {
    const n = p.dilky.n, m = p.dilky.m, r = {};
    if (p.druh === 'escher') {
      const z = T.escherZaklad(p.escher), s = Math.sqrt(Math.abs(z.plochaBunky)), c = T.teziste(z.poly);
      const R = iso.rot(T.rad(p.escher.natoceni || 0), c[0], c[1]);
      const ex = (Math.max(n, m) * 0.9 + 2.5) * s;
      r.zaklad = z; r.stred = c; r.R = R;
      r.vse = escherPlocha(p, z, R, [c[0] - ex, c[1] - ex, c[0] + ex, c[1] + ex], 2500);
      r.shluk = T.shluk(r.vse, n, m, c);
      r.plochaBunky = Math.abs(z.plochaBunky);
      // mřížka posunutí (pro periodické obarvení): třídy natočení a dva nejkratší posuny mezi dílky stejné třídy
      const tridy = new Map();
      for (const d of r.vse) { const k = klicOrientace(d.G); if (!tridy.has(k)) tridy.set(k, T.teziste(d.poly)); }
      const k0 = klicOrientace(r.vse[0].G), c0 = tridy.get(k0), V = [];
      for (const d of r.vse) if (klicOrientace(d.G) === k0) { const q = T.teziste(d.poly), v = [q[0] - c0[0], q[1] - c0[1]]; if (Math.hypot(...v) > 1e-6) V.push(v); }
      V.sort((x, y) => Math.hypot(...x) - Math.hypot(...y));
      const L1 = V[0], L2 = V.find(v => Math.abs(L1[0] * v[1] - L1[1] * v[0]) > 1e-3 * Math.hypot(...L1) * Math.hypot(...v));
      if (L1 && L2) r.mrizka = { L1, L2, ref: tridy };
    } else if (p.druh === 'pravidelne') {
      const a = p.pravidelne.a, ex = (n * 0.9 + 2.5) * a * 1.6, ey = (m * 0.9 + 2.5) * a * 1.6;
      r.stred = [0, 0];
      r.vse = T.archimedes(p.pravidelne.typ, a, [-ex, -ey, ex, ey]);
      r.shluk = T.shluk(r.vse, n, m, r.stred);
      const d = T.ARCH_DEF[p.pravidelne.typ];
      if (!d.dual) { const mot = T.motiv(p.pravidelne.typ); r.plochaBunky = mot.det * a * a; r.dilkuBunky = mot.polys.length; }
    } else if (p.druh === 'aperiodicke') {
      const a = p.aperiodicke.a;
      r.stred = [0, 0];
      if (p.aperiodicke.typ === 'hat') {
        const h = T.klobouk(a, Math.max(Math.ceil(n * m * 1.25) + 2, 70));
        r.vse = h.dily; r.hotovo = h.hotovo;
      } else {
        const R = Math.max(n, m) * a * 1.2 + 3 * a, kroku = Math.max(3, Math.min(9, Math.ceil(Math.log(R / a) / Math.log(T.PHI)) + 1));
        r.vse = T.penrose(p.aperiodicke.typ, a, kroku, [-R, -R, R, R], p.aperiodicke.zamky, p.aperiodicke.start);
        r.hotovo = true;
      }
      r.shluk = T.shluk(r.vse, n, m, r.stred);
    } else if (p.druh === 'sada') {
      const s = p.sada;
      const x = s.typ === 'pentomina' ? T.pentomina(s.obdelnik, s.bunka) : s.typ === 'hexiamonda' ? T.hexiamonda(s.hexi, s.bunka) : T.voronoi(s);
      r.vse = x.dily; r.shluk = x.dily.slice(); r.oblast = x.oblast; r.chyba = x.chyba;
      r.stred = x.oblast ? T.teziste(x.oblast) : [0, 0];
    } else {
      const { sez } = ctiSeznam(p.kalibrace.vule, 0, 1, 8), s = p.kalibrace.velikost;
      r.vse = [];
      sez.forEach((v, i) => {
        const [A, B] = T.kalibracniDvojice(s), dy = i * (s + 8);
        r.vse.push({ poly: A.map(q => [q[0], q[1] + dy]), trida: 'Kalibrace A', vule: v, par: i, strana: 'A' });
        r.vse.push({ poly: B.map(q => [q[0] + 8, q[1] + dy]), trida: 'Kalibrace B', vule: v, par: i, strana: 'B' });
      });
      r.shluk = r.vse.slice(); r.stred = [s, 0];
      r.kalibrace = sez;
    }
    return r;
  }

  /* ---------------- vnitřní kresba dílků ---------------- */
  /** Kresba dílku ve světových souřadnicích: {cary: [[[x, y]…]…], body: [[x, y, r]…]}. Escher = kresba motivu přes izometrii dílku,
      aperiodické s oblouky = oblouky kolem vybraných vrcholů přes středy hran (navazují na sousedy). */
  function kresbaDilku(p, d) {
    const out = { cary: [], body: [] };
    if (p.druh === 'escher' && d.G && p.escher.kresba.length) {
      const a = p.escher.a;
      for (const k of p.escher.kresba) {
        if (k.b) {
          const B = T.spline(k.z ? k.b.concat([k.b[0]]) : k.b, k.b.length > 12 ? 1 : 5).map(q => iso.bod(d.G, [q[0] * a, q[1] * a]));
          out.cary.push(B);
        } else { const q = iso.bod(d.G, [k.x * a, k.y * a]); out.body.push([q[0], q[1], k.r * a]); }
      }
    } else if (p.druh === 'aperiodicke' && p.aperiodicke.oblouky && d.V && d.obl) {
      const V = d.V, n = V.length;
      for (const i of d.obl) {
        const v = V[i], a = V[(i + n - 1) % n], b = V[(i + 1) % n];
        const m1 = [(v[0] + a[0]) / 2, (v[1] + a[1]) / 2], m2 = [(v[0] + b[0]) / 2, (v[1] + b[1]) / 2];
        // tečny v m1, m2 kolmé na hrany → kontrolní bod kvadratické Bézierovy křivky
        const t1 = [-(a[1] - v[1]), a[0] - v[0]], t2 = [-(b[1] - v[1]), b[0] - v[0]], den = t1[0] * t2[1] - t1[1] * t2[0];
        let Q = [(m1[0] + m2[0]) / 2, (m1[1] + m2[1]) / 2];
        if (Math.abs(den) > 1e-9) { const s2 = ((m2[0] - m1[0]) * t2[1] - (m2[1] - m1[1]) * t2[0]) / den; Q = [m1[0] + t1[0] * s2, m1[1] + t1[1] * s2]; }
        const B = [];
        for (let k = 0; k <= 16; k++) { const t = k / 16, u = 1 - t; B.push([u * u * m1[0] + 2 * u * t * Q[0] + t * t * m2[0], u * u * m1[1] + 2 * u * t * Q[1] + t * t * m2[1]]); }
        out.cary.push(B);
      }
    }
    return out;
  }
  /** Ořez kresby: zůstanou jen části dál než odstup od obrysu P (čáry se rozdělí). Vrací kresbu a počet vypuštěných bodů. */
  function orezKresbu(kr, P, odstup) {
    const cary = [], body = [];
    let vyhozeno = 0;
    const ok = q => T.vBode(q, P) && T.dOkraje(q, P) >= odstup;
    for (const C of kr.cary) {
      let akt = [];
      for (let i = 0; i < C.length; i++) {
        if (ok(C[i])) akt.push(C[i]);
        else { vyhozeno++; if (akt.length >= 2) cary.push(akt); akt = []; }
      }
      if (akt.length >= 2) cary.push(akt);
    }
    for (const b of kr.body) { if (T.vBode(b, P) && T.dOkraje(b, P) >= odstup + b[2]) body.push(b); else vyhozeno++; }
    return { cary, body, vyhozeno };
  }

  /* ---------------- obarvení ---------------- */
  /** Klíč dílku pro periodické obarvení (třída natočení / mnohoúhelník motivu + parita mřížky modulo k). */
  function klicPeriody(o, d, k) {
    if (o.mrizka && d.G) {
      const ko = klicOrientace(d.G), c0 = o.mrizka.ref.get(ko);
      if (!c0) return null;
      const c = T.teziste(d.poly), v = [c[0] - c0[0], c[1] - c0[1]], { L1, L2 } = o.mrizka, det = L1[0] * L2[1] - L1[1] * L2[0];
      const i = Math.round((v[0] * L2[1] - v[1] * L2[0]) / det), j = Math.round((L1[0] * v[1] - L1[1] * v[0]) / det);
      return ko + '|' + (((i % k) + k) % k) + ',' + (((j % k) + k) % k);
    }
    if (d.mk !== undefined) return d.mk + '|' + (((d.mi % k) + k) % k) + ',' + (((d.mj % k) + k) % k);
    return null;
  }
  /** Periodické obarvení: graf tříd (klíčů) z ukázkové plochy obarvit ≤ 4 barvami bez smyček; vrací mapu klíč → barva. */
  function periodickeBarvy(o, D, adj) {
    for (const k of [1, 2, 3, 4]) {
      const kl = D.map(d => klicPeriody(o, d, k));
      if (kl.some(x => x === null)) return null;
      const id = new Map(); kl.forEach(x => { if (!id.has(x)) id.set(x, id.size); });
      const A = Array.from({ length: id.size }, () => new Set());
      let smycka = false;
      adj.forEach((L, i) => L.forEach(j => { const a = id.get(kl[i]), b = id.get(kl[j]); if (a === b) smycka = true; else { A[a].add(b); A[b].add(a); } }));
      if (smycka) continue;
      const b = T.obarvi(A.map(x => [...x]));
      if (Math.max(...b) + 1 > 4) continue;
      const mapa = new Map(); for (const [x, i] of id) mapa.set(x, b[i]);
      return { k, mapa };
    }
    return null;
  }
  /** Způsob obarvení a funkce barva(dílek) pro shluk i libovolnou plochu. */
  function pripravBarveni(p, o) {
    let rezim = p.grafika.barveni;
    if (rezim === 'auto') rezim = p.druh === 'aperiodicke' ? (p.aperiodicke.typ === 'hat' ? 'orientace' : 'typ') : (p.druh === 'escher' || (p.druh === 'pravidelne' && !T.ARCH_DEF[p.pravidelne.typ].dual)) ? 'perioda' : 'sousede';
    if (rezim === 'perioda') {
      const adj = T.sousednost(o.vse), pb = periodickeBarvy(o, o.vse, adj);
      if (pb) return { rezim, spravne: true, barva: d => { const x = pb.mapa.get(klicPeriody(o, d, pb.k)); return x === undefined ? 0 : x; } };
      rezim = 'sousede';
    }
    if (rezim === 'typ') {
      const jm = [];
      return { rezim, spravne: false, barva: d => { const k = d.typPen !== undefined ? 't' + d.typPen : d.mk !== undefined ? 'm' + d.poly.length : (d.trida || '') + (d.zrcadlo ? 'z' : ''); let i = jm.indexOf(k); if (i < 0) { jm.push(k); i = jm.length - 1; } return i; } };
    }
    if (rezim === 'orientace') {
      const jm = [];
      return { rezim, spravne: false, barva: d => {
        let k;
        if (d.ori !== undefined) k = d.ori % 6 + (d.ori >= 6 ? 6 : 0);
        else if (d.G) k = klicOrientace(d.G);
        else if (d.mk !== undefined) k = d.mk;
        else { const P = d.poly, u = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]); k = Math.round(((u * 180 / Math.PI) % 36 + 36) % 36); }
        let i = jm.indexOf(k); if (i < 0) { jm.push(k); i = jm.length - 1; } return i;
      } };
    }
    return { rezim: 'sousede', spravne: true, barva: null };
  }
  function odvozene(p) {
    const r = dlazdeni(p), sh = r.shluk;
    // pořadí čísel: po řádcích shora dolů, zleva doprava
    const vel = Math.sqrt(sh.length ? sh.reduce((s, d) => s + Math.abs(T.plocha(d.poly)), 0) / sh.length : 100);
    sh.forEach(d => { d.c = T.teziste(d.poly); });
    if (p.druh !== 'kalibrace') sh.sort((x, y) => Math.round(-x.c[1] / vel) - Math.round(-y.c[1] / vel) || x.c[0] - y.c[0]);
    sh.forEach((d, i) => { d.cislo = i + 1; });
    const adj = T.sousednost(sh);
    const bar = pripravBarveni(p, r), grafB = bar.barva ? null : T.obarvi(adj);
    sh.forEach((d, i) => { d.barva = p.druh === 'kalibrace' ? (d.strana === 'A' ? 0 : 1) : bar.barva ? bar.barva(d) : grafB[i]; d.sousede = adj[i]; });
    // kresba dílků (svět)
    sh.forEach(d => { d.kresba = kresbaDilku(p, d); });
    // třídy shodnosti (otočení + posun)
    const tridy = [], podle = new Map();
    for (const d of sh) {
      const k = T.kanon(d.poly);
      d.M = k.M;
      let t = podle.get(k.podpis);
      if (!t) { t = { podpis: k.podpis, P0: k.P0, nazev: d.trida || 'Dílek', ks: 0, plocha: Math.abs(T.plocha(k.P0)), index: tridy.length }; podle.set(k.podpis, t); tridy.push(t); }
      t.ks++; d.tr = t.index;
    }
    // jména tříd: když se stejný název opakuje, očíslovat
    const pocty = {};
    for (const t of tridy) pocty[t.nazev] = (pocty[t.nazev] || 0) + 1;
    const poradi = {};
    for (const t of tridy) if (pocty[t.nazev] > 1 && !/\d$/.test(t.nazev)) { poradi[t.nazev] = (poradi[t.nazev] || 0) + 1; t.nazev += ' ' + String.fromCharCode(64 + poradi[t.nazev]); }
    const plochaShluku = sh.reduce((s, d) => s + Math.abs(T.plocha(d.poly)), 0);
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const d of sh) { const x = T.obal(d.poly); b[0] = Math.min(b[0], x[0]); b[1] = Math.min(b[1], x[1]); b[2] = Math.max(b[2], x[2]); b[3] = Math.max(b[3], x[3]); }
    const o = Object.assign(r, {
      adj, pocetBarev: sh.length ? Math.max(...sh.map(d => d.barva)) + 1 : 0, tridy, plochaShluku, obalShluku: b,
      plochaPrumer: sh.length ? plochaShluku / sh.length : 0,
      plochaOblasti: r.oblast ? Math.abs(T.plocha(r.oblast)) : null,
      barveni: bar, paleta: paleta(p),
    });
    o.velikost = velikostDilku(p, o);
    // nejmenší vepsaná kružnice (prostor na magnet a čísla)
    for (const t of tridy) { const v = T.vnitrniBod(T.posunMiter(t.P0, p.dilky.vule / 2, false) || t.P0); t.rVepsana = v.r; t.stredVepsany = v.bod; }
    // kresba: kolik se jí kvůli odstupu od okraje vypustí
    const odst = odstupKresby(p);
    o.kresbaVypusteno = 0; o.kresbaCelkem = 0;
    for (const d of sh) { const x = orezKresbu(d.kresba, d.poly, odst); o.kresbaVypusteno += x.vyhozeno; o.kresbaCelkem += d.kresba.cary.reduce((s2, c) => s2 + c.length, 0) + d.kresba.body.length; }
    return o;
  }
  /** Odstup kresby od obrysu dílku (vůle, zaoblená hrana, polovina čáry, zadaný odstup). */
  const odstupKresby = p => p.dilky.vule / 2 + (p.dilky.hrana === 'zadna' ? 0 : p.dilky.hranaMm) + p.kresba.sirka / 2 + p.kresba.odstup + (p.povrch.relief ? p.povrch.okraj : 0);
  /** Plocha 2D pro grafiku: dílky v obdélníku ob (svět) s barvou a kresbou; nejvýš max dílků. */
  function plochaOblasti(p, o, ob, max = 1600) {
    let D;
    if (p.druh === 'escher') D = escherPlocha(p, o.zaklad, o.R, ob, max);
    else if (p.druh === 'pravidelne') D = T.archimedes(p.pravidelne.typ, p.pravidelne.a, ob);
    else if (p.druh === 'aperiodicke' && p.aperiodicke.typ !== 'hat') {
      const R = Math.max(Math.abs(ob[0]), Math.abs(ob[1]), Math.abs(ob[2]), Math.abs(ob[3])) * 1.45 + 2 * p.aperiodicke.a;
      const kroku = Math.max(3, Math.min(9, Math.ceil(Math.log(R / p.aperiodicke.a) / Math.log(T.PHI)) + 1));
      D = T.penrose(p.aperiodicke.typ, p.aperiodicke.a, kroku, ob, p.aperiodicke.zamky, p.aperiodicke.start);
    } else D = o.vse;
    if (D.length > max) D = D.slice(0, max);
    let bf = o.barveni && o.barveni.barva;
    if (!bf) { const b = T.obarvi(T.sousednost(D)); const m = new Map(D.map((d, i) => [d, b[i]])); bf = d => m.get(d) || 0; }
    return D.map(d => Object.assign(d, { barva: bf(d), kresba: kresbaDilku(p, d) }));
  }
  /** Metamorfóza (jen mřížky posunutím): pás sloupců, ve kterých se čtverec plynule mění v motiv (t = 0 … 1).
      Hrany sloupce A závisí na t sloupce, svislé hrany B na t hranice sloupců → sousedé vždy zapadnou. */
  function metamorfoza(p, sloupcu = 10, radku = 3, posun = 0) {
    const e = p.escher;
    if (!['ctverec', 'rovnobeznik'].includes(e.mrizka)) return null;
    const z = T.escherZaklad(Object.assign({}, e, { krivky: [] })), V = z.V, u = V[1], v = V[3];
    const t = x => { const q = Math.min(1, Math.max(0, (x - posun) / Math.max(1, sloupcu - 1))); return q * q * (3 - 2 * q); };
    const skal = (k, f) => (e.krivky[k] || []).map(q => [q[0], q[1] * f].concat(q.length >= 4 ? [q[2], q[3] * f] : q.slice(2)));
    const okraje = {};
    const hrana = (k, f, va, vb) => { const B = [[0, 0]].concat(skal(k, f), [[1, 0]]); return T.naHranu(va, vb, e.hladke ? T.spline(B, e.jemnost || 6) : B); };
    const out = [];
    for (let i = 0; i < sloupcu; i++) for (let j = 0; j < radku; j++) {
      const ti = t(i), tl = t(i - 0.5), tr = t(i + 0.5), o2 = [i * u[0] + j * v[0], i * u[1] + j * v[1]];
      const P0 = [0, 0], P1 = u, P2 = [u[0] + v[0], u[1] + v[1]], P3 = v;
      const dol = hrana(0, ti, P0, P1), hor = dol.map(q => [q[0] + v[0], q[1] + v[1]]).reverse();
      const lev = hrana(1, tl, P3, P0), prav = hrana(1, tr, P3, P0).map(q => [q[0] + u[0], q[1] + u[1]]).reverse();
      void P2; void okraje;
      const P = [].concat(dol.slice(0, -1), prav.slice(0, -1), hor.slice(0, -1), lev.slice(0, -1)).map(q => [q[0] + o2[0], q[1] + o2[1]]);
      out.push({ poly: P, t: ti, i, j, G: iso.posun(o2[0], o2[1]) });
    }
    const R = iso.rot(T.rad(e.natoceni || 0), 0, 0);
    return out.map(d => Object.assign(d, { poly: T.apl(R, d.poly), G: iso.nasob(R, d.G) }));
  }
  /** Escherizace motivu pro jinou mřížku (za běhu): hrany napasované na siluetu motivu + kresba přenesená na dílek. */
  function prizpusobMotiv(id, mrizka, volby = {}) {
    const m = MOT.find(x => x.id === id);
    if (!m) return null;
    const e = { mrizka, a: 1, pomer: volby.pomer || 1, uhel: volby.uhel || 90 };
    const r = T.escherizujNejlepe(e, m.silueta, { K: volby.K || 10, zrcadlit: mrizka === 'obdelnik_g', kroku: volby.kroku || 36 });
    if (!r) return null;
    const tr = q => { let x = [(q[0] - r.stred[0]) * r.meritko, (q[1] - r.stred[1]) * r.meritko]; if (r.zrc) x = [-x[0], x[1]]; const c = Math.cos(r.uhel), sn = Math.sin(r.uhel); return [c * x[0] - sn * x[1] + r.posun[0], sn * x[0] + c * x[1] + r.posun[1]]; };
    const r4 = x => Math.round(x * 1e4) / 1e4;
    const kresba = (m.kresbaZdroj || []).map(k => (k.t === 'b' ? (() => { const q = T.prenes([tr([k.x, k.y])], r.cil, r.body)[0]; return { x: r4(q[0]), y: r4(q[1]), r: r4(k.r * r.meritko) }; })()
      : Object.assign({ b: T.prenes(k.b.map(tr), r.cil, r.body).map(q => [r4(q[0]), r4(q[1])]) }, k.z ? { z: true } : {})));
    let nat = -r.uhel * 180 / Math.PI; while (nat <= -180) nat += 360; while (nat > 180) nat -= 360;
    const z1 = T.escherZaklad({ mrizka, a: 1, pomer: r.pomer || 1, uhel: r.uhelBunky || 90, krivky: [] });
    const zt = T.escherZaklad({ mrizka, a: 1, pomer: r.pomer || 1, uhel: r.uhelBunky || 90, krivky: r.krivky, hladke: true, jemnost: 6 });
    const kresba2 = T.vtahniKresbu(kresba, zt.poly, 0.075 * Math.sqrt(Math.abs(z1.plochaBunky))).map(k => (k.b ? Object.assign({}, k, { b: T.zjednodusLomenou(k.b, 0.004).map(q => [r4(q[0]), r4(q[1])]) }) : { x: r4(k.x), y: r4(k.y), r: k.r }));
    return { mrizka, pomer: r4(r.pomer || 1), uhel: r4(r.uhelBunky || 90), natoceni: Math.round(nat * 10) / 10, motiv: id, krivky: r.krivky, kresba: kresba2,
      a: Math.round(Math.sqrt((volby.plocha || 1300) / Math.abs(z1.plochaBunky))), skore: r.skore };
  }
  /** Náhodný „pěkný“ tvar pro mřížku: hladké křivky bez samoprotnutí, kompaktní (izoperimetrický poměr), bez úzkých krků. */
  function nahodnyTvar(e, seed) {
    const r = T.rng(seed || 1), def = T.ESCHER_TYPY[e.mrizka] || T.ESCHER_TYPY.ctverec;
    for (let pokus = 0; pokus < 200; pokus++) {
      const kr = [];
      for (let k = 0; k < def.krivek; k++) {
        const n = 1 + Math.floor(r() * 3), B = [];
        for (let i = 0; i < n; i++) {
          const u0 = def.pulky ? 0.08 + 0.36 * (i + 0.5) / n : 0.12 + 0.76 * (i + 0.5) / n;
          B.push([Math.round((u0 + (r() - 0.5) * 0.12 / n) * 1e4) / 1e4, Math.round((r() - 0.5) * (def.pulky ? 0.3 : 0.46) * 1e4) / 1e4]);
        }
        kr.push(B);
      }
      const z = T.escherZaklad(Object.assign({}, e, { krivky: kr, hladke: true, jemnost: 6 }));
      if (!T.jednoduchy(z.poly)) continue;
      const A = Math.abs(T.plocha(z.poly)), O = z.poly.reduce((s, q, i) => s + Math.hypot(z.poly[(i + 1) % z.poly.length][0] - q[0], z.poly[(i + 1) % z.poly.length][1] - q[1]), 0);
      const q = 4 * Math.PI * A / (O * O), krk = T.vnitrniBod(z.poly).r / Math.sqrt(A);
      if (q < 0.42 || krk < 0.26) continue;
      // nejužší místo: posun obrysu o 6 % strany se nesmí rozpadnout
      if (!T.posunMiter(z.poly, 0.04 * Math.sqrt(A))) continue;
      return kr;
    }
    return null;
  }
  /** Pokrytí obdélníku W × H (výpočet „kolik dílků na plochu“): celé a řezané dílky. */
  function pokryti(p, o) {
    const W = p.plocha.sirka, H = p.plocha.vyska, A = W * H, prumer = o.plochaPrumer || 1;
    const odhad = A / prumer;
    if (odhad > 5000 || p.druh === 'sada' || p.druh === 'kalibrace' || (p.druh === 'aperiodicke' && p.aperiodicke.typ === 'hat')) return { W, H, odhad, presne: false };
    let D = [];
    const ob = [0, 0, W, H];
    if (p.druh === 'escher') D = T.escherDlazdeni(o.zaklad, [o.stred[0] - W / 2, o.stred[1] - H / 2, o.stred[0] + W / 2, o.stred[1] + H / 2], 12000);
    else if (p.druh === 'pravidelne') D = T.archimedes(p.pravidelne.typ, p.pravidelne.a, [-W / 2, -H / 2, W / 2, H / 2]);
    else {
      const R = Math.hypot(W, H) / 2 + 2 * p.aperiodicke.a, kroku = Math.max(3, Math.min(10, Math.ceil(Math.log(R / p.aperiodicke.a) / Math.log(T.PHI)) + 1));
      D = T.penrose(p.aperiodicke.typ, p.aperiodicke.a, kroku, [-W / 2, -H / 2, W / 2, H / 2], 0);
    }
    void ob;
    const s = p.druh === 'escher' ? o.stred : [0, 0], x0 = s[0] - W / 2, x1 = s[0] + W / 2, y0 = s[1] - H / 2, y1 = s[1] + H / 2;
    let cele = 0, rezane = 0;
    for (const d of D) {
      const b = T.obal(d.poly);
      if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue;
      if (b[0] >= x0 && b[2] <= x1 && b[1] >= y0 && b[3] <= y1) cele++; else rezane++;
    }
    return { W, H, odhad, cele, rezane, presne: true };
  }

  /* ---------------- 3D stavba ---------------- */
  function doManifoldu(w, kk, poz, idx) {
    const { Manifold: M, Mesh } = w;
    return kk(new M(new Mesh({ numProp: 3, vertProperties: poz, triVerts: idx })));
  }
  function sit(kk, m0, jmeno, nazev, barva) {
    const m = kk(m0.simplify(1e-5));
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
    const casti = m.decompose(), teles = casti.filter(c => c.volume() > 1e-6).length;
    for (const c of casti) c.delete();
    const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
    const poz = new Float32Array(vp.length / np * 3);
    for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
    return { jmeno, nazev, poz, idx: new Uint32Array(tv), objem: m.volume(), barva, otocit: false, teles, ks: 1 };
  }
  /** Hranol s prstenci (zkosení / zaoblení horní hrany) – vlastní síť; null, když se obrys nedá posunout. */
  function prstencovyHranol(w, P0, d0, tl, hrana, c) {
    const R0 = T.posunMiter(P0, d0);
    if (!R0) return null;
    const prst = [[0, R0]];
    if (hrana === 'zadna' || c < 0.05) prst.push([tl, R0]);
    else {
      const kroky = hrana === 'zaobleni' ? 4 : 1;
      prst.push([tl - c, R0]);
      for (let i = 1; i <= kroky; i++) {
        const f = i / kroky, uh = f * Math.PI / 2;
        const z = hrana === 'zaobleni' ? tl - c + c * Math.sin(uh) : tl;
        const dd = hrana === 'zaobleni' ? c * (1 - Math.cos(uh)) : c;
        const R = T.posunMiter(P0, d0 + dd);
        if (!R) return null;
        prst.push([z, R]);
      }
    }
    const n = P0.length, poz = new Float32Array(prst.length * n * 3), idx = [];
    prst.forEach(([z, R], k) => R.forEach((q, i) => { const j = 3 * (k * n + i); poz[j] = q[0]; poz[j + 1] = q[1]; poz[j + 2] = z; }));
    for (let k = 0; k < prst.length - 1; k++) for (let i = 0; i < n; i++) {
      const a = k * n + i, b = k * n + (i + 1) % n, cc = (k + 1) * n + (i + 1) % n, d = (k + 1) * n + i;
      idx.push(a, b, cc, a, cc, d);
    }
    const tri = R => w.triangulate([R.map(q => [q[0], q[1]])]);
    const dno = tri(prst[0][1]), vrch = tri(prst[prst.length - 1][1]), off = (prst.length - 1) * n;
    if (dno.length !== n - 2 || vrch.length !== n - 2) return null;
    for (const [a, b, cc] of dno) idx.push(a, cc, b);
    for (const [a, b, cc] of vrch) idx.push(off + a, off + b, off + cc);
    return { poz, idx: new Uint32Array(idx), prst };
  }
  /** Číslo jednotahovým písmem jako CrossSection (tahy = obálky dvou kroužků). Zrcadlově podle osy x (čte se zespodu). */
  function textCS(w, kk, text, x, y, vys, uhel, zrcadlo) {
    if (!PISMO || !String(text).trim()) return null;
    const CS = w.CrossSection, t = PISMO.text(String(text), vys), lw = Math.max(0.5, Math.min(1.1, vys * 0.15)), kusy = [];
    const sx = t.sirka / 2, sy = vys / 2, c = Math.cos(uhel), s = Math.sin(uhel);
    const tr = (a, b) => { let gx = a - sx; const gy = b - sy; if (zrcadlo) gx = -gx; return [x + gx * c - gy * s, y + gx * s + gy * c]; };
    const kruh = (q) => kk(kk(CS.circle(lw / 2, 10)).translate(q));
    for (const cara of t.cary) for (let i = 1; i < cara.length; i++) kusy.push(kk(CS.hull([kruh(tr(...cara[i - 1])), kruh(tr(...cara[i]))])));
    for (const cara of t.cary) if (cara.length === 1) kusy.push(kruh(tr(...cara[0])));
    if (!kusy.length) return null;
    return kusy.length === 1 ? kusy[0] : kk(CS.union(kusy));
  }
  /** Parametry jedné třídy dílku (prostor pro magnet a číslo). */
  function rozvrhDilku(p, P0, cislo, uhelSveta) {
    const d0 = p.dilky.vule / 2, Pv = T.posunMiter(P0, d0, false), v = T.vnitrniBod(Pv);
    const out = { d0, magnet: null, cislo: null };
    if (p.dilky.magnety) {
      const r = (p.dilky.magnetD + p.dilky.magnetVule) / 2;
      out.magnet = { x: v.bod[0], y: v.bod[1], r, h: p.dilky.magnetH + 0.2, vejde: v.r >= r + 1.2 };
    }
    if (cislo !== null && cislo !== undefined) {
      const vyl = out.magnet ? [[out.magnet.x, out.magnet.y, out.magnet.r + 0.8]] : [];
      const v2 = out.magnet ? T.vnitrniBod(Pv, vyl) : v;
      const t = String(cislo), sir = PISMO ? PISMO.text(t, 1).sirka : t.length * 0.7;
      const maxV = Math.max(0, (v2.r - 1) * 2 / Math.hypot(1, sir));
      const vys = Math.min(p.dilky.vyskaCisel, maxV);
      out.cislo = { x: v2.bod[0], y: v2.bod[1], vys, text: t, uhel: -(uhelSveta || 0), vejde: vys >= 2.5 };
    }
    return out;
  }
  /** Postaví díl (třídu nebo jeden dílek s číslem): {zaklad, vrch} sítě. */
  /** Jeden prstenec obrysu posunutého dovnitř o d (manifold – zvládne i ostré rohy); null, když se rozpadne na víc částí. */
  function prstenec(w, kk, P0, d, miter) {
    const cs = kk(kk(new w.CrossSection([P0], 'Positive')).offset(-d, miter ? 'Miter' : 'Round', miter ? 20 : 3, 24));
    const pol = cs.toPolygons().filter(P => Math.abs(T.plocha(P)) > 1e-3);
    if (pol.length !== 1) return null;
    let P = T.ccw(pol[0]);
    if (!miter) { const Z = T.zjednodusLomenou(P.concat([P[0]]), 0.03); P = Z.slice(0, -1); }
    return P.length >= 3 ? P : null;
  }
  /** Zip dvou prstenců (dolní A, horní B) trojúhelníky podle průmětu bodů B na A. */
  function zipPrstencu(A, B, ia, ib, idx) {
    const n = A.length, m = B.length, par = new Float64Array(m);
    for (let j = 0; j < m; j++) {
      let best = Infinity, bp = 0;
      for (let i = 0; i < n; i++) {
        const a = A[i], b = A[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
        let t = l > 0 ? ((B[j][0] - a[0]) * dx + (B[j][1] - a[1]) * dy) / l : 0; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(B[j][0] - a[0] - t * dx, B[j][1] - a[1] - t * dy);
        if (d < best) { best = d; bp = i + t; }
      }
      par[j] = bp;
    }
    let j0 = 0; for (let j = 1; j < m; j++) if (par[j] < par[j0]) j0 = j;
    const U = new Float64Array(m + 1);
    U[0] = par[j0];
    for (let k = 1; k < m; k++) {
      let v = par[(j0 + k) % m];
      while (v < U[k - 1] - n / 2) v += n;
      while (v > U[k - 1] + n / 2) v -= n;
      U[k] = Math.max(v, U[k - 1]);
    }
    U[m] = Math.max(U[m - 1], U[0] + n);
    if (U[m - 1] > U[0] + n + 1e-9) return false;   // průmět se nevrací monotónně – nelze sešít
    const i0 = Math.floor(U[0]);
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (j >= m || (i < n && i0 + i + 1 <= U[j + 1])) { idx.push(ia + ((i0 + i) % n + n) % n, ia + ((i0 + i + 1) % n + n) % n, ib + (j0 + j) % m); i++; }
      else { idx.push(ia + ((i0 + i) % n + n) % n, ib + (j0 + j + 1) % m, ib + (j0 + j) % m); j++; }
    }
    return true;
  }
  /** Hranol se skutečně zaoblenou / zkosenou horní hranou: prstence posunutého obrysu (manifold) sešité zipem. */
  function zaoblenyHranol(w, kk, P0, d0, tl, hrana, c, kroku = 3) {
    const R0 = prstenec(w, kk, P0, d0, true);
    if (!R0) return null;
    const urovne = [[0, R0]];
    if (hrana === 'zadna' || c < 0.05) urovne.push([tl, R0]);
    else {
      urovne.push([tl - c, R0]);
      const k = hrana === 'zaobleni' ? kroku : 1;
      for (let i = 1; i <= k; i++) {
        const f = i / k, u = f * Math.PI / 2;
        const z = hrana === 'zaobleni' ? tl - c + c * Math.sin(u) : tl, dd = hrana === 'zaobleni' ? c * (1 - Math.cos(u)) : c;
        const R = prstenec(w, kk, P0, d0 + Math.max(dd, 0.002), false);
        if (!R) return null;
        urovne.push([z, R]);
      }
    }
    const poz = [], idx = [], start = [];
    for (const [z, R] of urovne) { start.push(poz.length / 3); for (const q of R) poz.push(q[0], q[1], z); }
    for (let u = 0; u < urovne.length - 1; u++) if (!zipPrstencu(urovne[u][1], urovne[u + 1][1], start[u], start[u + 1], idx)) return null;
    const tri = R => w.triangulate([R.map(q => [q[0], q[1]])]);
    const R1 = urovne[urovne.length - 1][1], dno = tri(R0), vrch = tri(R1), off = start[start.length - 1];
    if (dno.length !== R0.length - 2 || vrch.length !== R1.length - 2) return null;
    for (const [a, b, c2] of dno) idx.push(a, c2, b);
    for (const [a, b, c2] of vrch) idx.push(off + a, off + b, off + c2);
    const m = doManifoldu(w, kk, new Float32Array(poz), new Uint32Array(idx));
    return m.status() === 'NoError' && !m.isEmpty() && m.volume() > 0 ? m : null;
  }
  /** Kresba (lokální souřadnice dílku) jako CrossSection: čáry = obálky kroužků podél čáry, body = kroužky. */
  function kresbaCS(w, kk, kr, sirka) {
    const CS = w.CrossSection, r = sirka / 2, kusy = [];
    const kruh = (q, rr) => kk(kk(CS.circle(rr, 10)).translate([q[0], q[1]]));
    for (const C of kr.cary) {
      const L = T.zjednodusLomenou(C, Math.min(0.08, sirka / 6));
      for (let i = 1; i < L.length; i++) kusy.push(kk(CS.hull([kruh(L[i - 1], r), kruh(L[i], r)])));
    }
    for (const b of kr.body) kusy.push(kruh(b, Math.max(r, b[2])));
    if (!kusy.length) return null;
    return kusy.length === 1 ? kusy[0] : kk(CS.union(kusy));
  }
  function postavDil(w, kk, p, P0, jmeno, nazev, barva, rozvrh, barvaVrchu, kresbaLok) {
    const { Manifold: M, CrossSection: CS } = w;
    const tl = p.dilky.tl, d0 = rozvrh.d0, c = p.dilky.hrana === 'zadna' ? 0 : Math.min(p.dilky.hranaMm, tl * 0.45);
    let telo = null, pozn = '';
    const hranaSkut = c;
    telo = zaoblenyHranol(w, kk, P0, d0, tl, c > 0.05 ? p.dilky.hrana : 'zadna', c);
    if (!telo) {
      const s = prstencovyHranol(w, P0, d0, tl, c > 0.05 ? p.dilky.hrana : 'zadna', c);
      const m = s ? doManifoldu(w, kk, s.poz, s.idx) : null;
      if (m && m.status() === 'NoError' && !m.isEmpty()) telo = m;
    }
    if (!telo) {
      // nouze: posun obrysu manifoldem a zkosení po vrstvách výšky tisku (tiskárna ho stejně tiskne po vrstvách)
      const zakl = kk(kk(new CS([P0], 'Positive')).offset(-d0, 'Miter', 3));
      if (c > 0.05) {
        const k = Math.max(2, Math.min(10, Math.round(c / Math.max(0.08, p.tisk.vrstva)))), dz = c / k, casti = [kk(zakl.extrude(tl - c))];
        for (let i = 1; i <= k; i++) {
          const f = (i - 0.5) / k, dd = p.dilky.hrana === 'zaobleni' ? c * (1 - Math.cos(Math.asin(Math.min(1, f)))) : c * f;
          const cs = kk(kk(new CS([P0], 'Positive')).offset(-(d0 + dd), 'Round', 2, 16));
          if (cs.isEmpty()) break;
          casti.push(kk(kk(cs.extrude(dz + 0.001)).translate([0, 0, tl - c + (i - 1) * dz])));
        }
        telo = kk(kk(M.union(casti)).trimByPlane([0, 0, -1], -tl));
        pozn = `zkosení po vrstvách ${fmt(dz, 2)} mm (tvar má ostré vnitřní rohy)`;
      } else telo = kk(zakl.extrude(tl));
    }
    // reliéf: vyvýšená plošina
    let plosina = null;
    if (p.povrch.relief) {
      const cs = kk(kk(new CS([P0], 'Positive')).offset(-(d0 + hranaSkut + p.povrch.okraj), 'Round', 2, 24));
      if (!cs.isEmpty() && cs.area() > 1) plosina = kk(kk(cs.extrude(p.povrch.vyska + 0.01)).translate([0, 0, tl - 0.01]));
    }
    const topZ = tl + (plosina ? p.povrch.vyska : 0);
    // kresba nahoře: vyrytá / vystouplá / vložka (samostatné těleso)
    const rk = p.kresba.rezim3d, h = p.kresba.hloubka;
    const kcs = kresbaLok && rk !== 'zadna' ? kresbaCS(w, kk, kresbaLok, p.kresba.sirka) : null;
    const kresbaTeleso = kcs && (rk === 'vlozka' || (rk === 'vystupek' && p.barvy.rezim === 'telesa'));
    let kresbaM = null;
    if (kcs) kresbaM = rk === 'vystupek' ? kk(kk(kcs.extrude(h + 0.01)).translate([0, 0, topZ - 0.01])) : kk(kk(kcs.extrude(h + (rk === 'ryti' ? 0.05 : 0))).translate([0, 0, topZ - h]));
    // odečty zespodu: magnet, číslo
    const minus = [];
    if (rozvrh.magnet && rozvrh.magnet.vejde) {
      const mg = rozvrh.magnet, n = Math.max(24, Math.min(96, Math.ceil(2 * Math.PI * mg.r / 0.5))), ro = mg.r / Math.cos(Math.PI / n);
      minus.push(kk(kk(M.cylinder(mg.h + 0.01, ro, ro, n)).translate([mg.x, mg.y, -0.01])));
    }
    if (rozvrh.cislo && rozvrh.cislo.vejde) {
      const cc = rozvrh.cislo, cs = textCS(w, kk, cc.text, cc.x, cc.y, cc.vys, cc.uhel, true);
      if (cs) minus.push(kk(kk(cs.extrude(0.61)).translate([0, 0, -0.01])));
    }
    if (kresbaM && (rk === 'ryti' || rk === 'vlozka')) minus.push(kresbaM);
    let cele = plosina ? kk(M.union([telo, plosina])) : telo;
    if (kresbaM && rk === 'vystupek' && !kresbaTeleso) cele = kk(M.union([cele, kresbaM]));
    if (minus.length) cele = kk(cele.subtract(minus.length === 1 ? minus[0] : kk(M.union(minus))));
    const vysledek = { hrana: hranaSkut, pozn };
    if (kresbaTeleso) {
      vysledek.zaklad = sit(kk, cele, jmeno, nazev, barva);
      vysledek.vrch = sit(kk, kresbaM, jmeno + '_kresba', nazev + ' – kresba', BARVY.kresba);
    } else if (p.barvy.rezim === 'telesa') {
      const zrez = plosina ? tl : Math.max(rozvrh.cislo && rozvrh.cislo.vejde ? 1.01 : 0.4, tl - p.barvy.vrstva);   // nad raženým číslem (0,6 mm) zůstane souvislá vrstva
      const dolni = kk(cele.trimByPlane([0, 0, -1], -zrez)), horni = kk(cele.trimByPlane([0, 0, 1], zrez));
      vysledek.zaklad = sit(kk, dolni, jmeno, nazev, BARVY.podklad);
      vysledek.vrch = horni.isEmpty() ? null : sit(kk, horni, jmeno + '_vrch', nazev + ' – vrch', barvaVrchu || barva);
      vysledek.zrez = zrez;
    } else vysledek.zaklad = sit(kk, cele, jmeno, nazev, barva);
    return vysledek;
  }
  /** Rám / podnos: kapsa = sjednocení dílků (oblasti) zvětšené o polovinu vůle; obrys podle tvaru. */
  function postavRam(w, kk, p, o) {
    const { CrossSection: CS } = w, v = p.dilky.vule, R = p.ram;
    let kapsa;
    if (o.oblast) kapsa = kk(kk(new CS([o.oblast], 'Positive')).offset(v / 2, 'Miter', 3));
    else {
      const cs = o.shluk.map(d => kk(kk(new CS([d.poly], 'Positive')).offset(v / 2 + 0.01, 'Miter', 3)));
      kapsa = kk(kk(CS.union(cs)).offset(-0.01, 'Miter', 3));
    }
    let vnejsi;
    if (R.tvar === 'obdelnik') {
      const b = kapsa.bounds(), x0 = b.min[0] - R.okraj, y0 = b.min[1] - R.okraj, x1 = b.max[0] + R.okraj, y1 = b.max[1] + R.okraj;
      vnejsi = kk(new CS([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], 'Positive'));
    } else vnejsi = kk(kapsa.offset(R.okraj, 'Round', 2, 48));
    const H = R.dno + R.vyska;
    const telo = kk(vnejsi.extrude(H)), otvor = kk(kk(kapsa.extrude(R.vyska + 1)).translate([0, 0, R.dno]));
    const m = kk(telo.subtract(otvor));
    const d = sit(kk, m, 'ram', `Rám ${fmt(vnejsi.bounds().max[0] - vnejsi.bounds().min[0], 0)} × ${fmt(vnejsi.bounds().max[1] - vnejsi.bounds().min[1], 0)}`, BARVY.ram);
    d.kapsa = kapsa.toPolygons();
    return d;
  }
  /** Úhel otočení izometrie M (lokální → svět). */
  const uhelM = M => Math.atan2(M[1], M[0]);
  function postav(w, p, volby = {}) {
    const t0 = Date.now(), o = volby.o || odvozene(p);
    const smaz = [], kk = x => { smaz.push(x); return x; };
    try {
      const dily = [], kusy = [], podle = new Map(), info = [];
      const telesa = p.barvy.rezim === 'telesa';
      const cisla = p.dilky.cisla || p.druh === 'kalibrace';
      const pal = o.paleta || PALETA, odst = odstupKresby(p);
      for (const d of o.shluk) {
        const tr = o.tridy[d.tr], barva = pal[d.barva % pal.length];
        // kresba v lokálních souřadnicích třídy (oříznutá na odstup od okraje)
        const kw = d.kresba ? orezKresbu(d.kresba, d.poly, odst) : { cary: [], body: [] }, Mi = iso.inv(d.M);
        const kresbaLok = { cary: kw.cary.map(C => C.map(q => iso.bod(Mi, q))), body: kw.body.map(b => { const q = iso.bod(Mi, b); return [q[0], q[1], b[2]]; }) };
        // klíč dílu: s čísly každý dílek zvlášť, jinak třída (+ barva vrchu u 3MF těles)
        const text = p.druh === 'kalibrace' ? fmt(d.vule, 2).replace(',', '.') : String(d.cislo);
        const kl = cisla ? 'c' + d.cislo : 't' + d.tr + (telesa ? '_' + d.barva : '');
        let zaz = podle.get(kl);
        if (!zaz) {
          const rozvrh = rozvrhDilku(p, tr.P0, cisla ? text : null, uhelM(d.M));
          const jm = cisla ? (p.druh === 'kalibrace' ? `kal_${text}_${d.strana}` : 'dilek_' + d.cislo) : 'trida_' + (d.tr + 1) + (telesa ? '_b' + (d.barva + 1) : '');
          const nz = cisla ? (p.druh === 'kalibrace' ? `Kalibrace ${text} mm – ${d.strana}` : `${tr.nazev} č. ${d.cislo}`) : tr.nazev + (telesa ? ` (barva ${d.barva + 1})` : '');
          const v = postavDil(w, kk, p, tr.P0, jm, nz, telesa ? BARVY.podklad : barva, rozvrh, barva, kresbaLok);
          const casti = [dily.length];
          dily.push(Object.assign(v.zaklad, { ks: 0, trida: d.tr }));
          if (v.vrch) { casti.push(dily.length); dily.push(Object.assign(v.vrch, { ks: 0, trida: d.tr, vrch: true })); }
          zaz = { casti, rozvrh, hrana: v.hrana, pozn: v.pozn, zrez: v.zrez };
          podle.set(kl, zaz);
          info.push({ kl, trida: d.tr, rozvrh, hrana: v.hrana, pozn: v.pozn });
        }
        for (const i of zaz.casti) dily[i].ks++;
        kusy.push({ cislo: d.cislo, M: d.M, casti: zaz.casti, barva: d.barva, poly: d.poly, c: d.c, magnet: !!(zaz.rozvrh.magnet && zaz.rozvrh.magnet.vejde) });
      }
      let ram = null;
      if (p.ram.ano && p.druh !== 'kalibrace' && o.shluk.length) { ram = dily.length; dily.push(Object.assign(postavRam(w, kk, p, o), { ks: 1 })); }
      return { dily, kusy, ram, info, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Kontrola pokrytí sjednocením mnohoúhelníků (manifold CrossSection): součet ploch dílků = plocha sjednocení ⇔ žádné překryvy. */
  function kontrolaPokryti(w, o) {
    const CS = w.CrossSection, cs = o.shluk.map(d => new CS([d.poly], 'Positive'));
    const u = cs.length ? CS.union(cs) : null, A = u ? u.area() : 0, pol = u ? u.toPolygons() : [];
    for (const c of cs) c.delete();
    if (u) u.delete();
    const diry = pol.filter(P => T.plocha(P) < -1e-4), pol2 = pol.filter(P => Math.abs(T.plocha(P)) > 1e-4);   // numerické nitky sjednocení (< 1e-4 mm²) nepočítat
    return { soucet: o.plochaShluku, sjednoceni: A, smycek: pol2.length - diry.length, der: diry.length, plochaDer: diry.reduce((s, P) => s - T.plocha(P), 0) };
  }

  /* ---------------- sestava a rozložení na podložku ---------------- */
  function transformuj(d, M, dz = 0, dx = 0, dy = 0) {
    const P = new Float32Array(d.poz.length);
    for (let i = 0; i < P.length; i += 3) {
      const x = d.poz[i], y = d.poz[i + 1];
      P[i] = M[0] * x + M[2] * y + M[4] + dx; P[i + 1] = M[1] * x + M[3] * y + M[5] + dy; P[i + 2] = d.poz[i + 2] + dz;
    }
    return Object.assign({}, d, { poz: P });
  }
  /** Sestava: dílky na svých místech (v rámu, je-li). */
  function sestava(p, model) {
    const out = [], dz = model.ram !== null ? p.ram.dno + 0.02 : 0;
    for (const k of model.kusy) for (const i of k.casti) {
      const d = model.dily[i];
      const pal = model.o.paleta || PALETA;
      out.push(Object.assign(transformuj(d, k.M, dz), { barva: p.barvy.rezim === 'telesa' || d.vrch ? d.barva : pal[k.barva % pal.length], nazev: d.nazev + (d.vrch ? '' : ` (č. ${k.cislo})`) }));
    }
    if (model.ram !== null) out.push(Object.assign({}, model.dily[model.ram]));
    return out;
  }
  /** Nejmenší vzdálenost dvou mnohoúhelníků (hrany, zjednodušené na ≤ 64 bodů). */
  const TOL_ROZL = 0.15;   // zjednodušení obrysu pro hledání rozložení (vzdálenost se o 2 × TOL zmenší – bezpečně)
  function zjednodus(P) { const Z = T.zjednodusLomenou(P.concat([P[0]]), TOL_ROZL); return Z.slice(0, -1); }
  function vzdalenostPolygonu(A, B) {
    let m = Infinity;
    for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) {
      m = Math.min(m, T.dUsecky(A[i], B[j], B[(j + 1) % B.length]), T.dUsecky(B[j], A[i], A[(i + 1) % A.length]));
    }
    return m;
  }
  /** Rozložení hustě: polohy jako ve skládance roztažené od středu tak, aby mezi dílky byla mezera ≥ mezera. */
  function roztazeni(model, mezera) {
    const K = model.kusy, P = K.map(k => zjednodus(T.posunMiter(k.poly, 0, false))), C = K.map(k => k.c);
    const s0 = C.reduce((a, c) => [a[0] + c[0] / C.length, a[1] + c[1] / C.length], [0, 0]);
    const vule = model.vule || 0;
    const B = P.map(T.obal);
    const ok = s => {
      for (let i = 0; i < K.length; i++) for (let j = i + 1; j < K.length; j++) {
        const dx = (C[j][0] - C[i][0]) * (s - 1), dy = (C[j][1] - C[i][1]) * (s - 1);
        const bi = B[i], bj = B[j];
        if (bj[0] + dx > bi[2] + mezera + 1 || bj[2] + dx < bi[0] - mezera - 1 || bj[1] + dy > bi[3] + mezera + 1 || bj[3] + dy < bi[1] - mezera - 1) continue;
        const Pj = P[j].map(q => [q[0] + dx, q[1] + dy]);
        if (vzdalenostPolygonu(P[i], Pj) - 2 * TOL_ROZL + vule < mezera) return false;
      }
      return true;
    };
    let lo = 1, hi = 1.05;
    while (!ok(hi) && hi < 6) { lo = hi; hi = 1 + (hi - 1) * 2; }
    for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
    return { s: hi, s0 };
  }
  /** Díly v tiskové poloze: dílky (s vrchním tělesem pohromadě) + rám. Vrací {sit: [{poz, idx, barva, nazev…}], sirka, hloubka, huste}. */
  function kusyTisku(p, model) {
    const mez = p.tisk.mezera, out = [];
    model.vule = p.dilky.vule;
    const skup = model.kusy.map(k => ({ k, site: k.casti.map(i => Object.assign(transformuj(model.dily[i], k.M), { nazev: model.dily[i].nazev + (model.dily[i].vrch ? '' : ` (č. ${k.cislo})`) })) }));
    let huste = p.tisk.rozlozeni !== 'rady' && skup.length > 1;
    let rozm = null;
    if (huste) {
      const { s, s0 } = roztazeni(model, mez);
      const posun = skup.map(g => [(g.k.c[0] - s0[0]) * (s - 1), (g.k.c[1] - s0[1]) * (s - 1)]);
      const B = [Infinity, Infinity, -Infinity, -Infinity];
      skup.forEach((g, i) => { for (const d of g.site) { const b = G.obal(d.poz); B[0] = Math.min(B[0], b[0] + posun[i][0]); B[1] = Math.min(B[1], b[1] + posun[i][1]); B[2] = Math.max(B[2], b[3] + posun[i][0]); B[3] = Math.max(B[3], b[4] + posun[i][1]); } });
      const sx = B[2] - B[0], sy = B[3] - B[1];
      if (p.tisk.rozlozeni === 'auto' && Math.max(sx, sy) > p.tisk.podlozka) huste = false;
      else {
        const cx = (B[0] + B[2]) / 2, cy = (B[1] + B[3]) / 2;
        skup.forEach((g, i) => { for (const d of g.site) out.push(Object.assign({}, d, { poz: posunSit(d.poz, posun[i][0] - cx, posun[i][1] - cy) })); });
        rozm = [sx, sy];
      }
    }
    if (!huste) {   // řady podle obalu skupiny
      let x = 0, y = 0, radek = 0;
      const W = p.tisk.podlozka;
      for (const g of skup) {
        const B = [Infinity, Infinity, -Infinity, -Infinity];
        for (const d of g.site) { const b = G.obal(d.poz); B[0] = Math.min(B[0], b[0]); B[1] = Math.min(B[1], b[1]); B[2] = Math.max(B[2], b[3]); B[3] = Math.max(B[3], b[4]); }
        const sx = B[2] - B[0], sy = B[3] - B[1];
        if (x > 0 && x + sx > W) { x = 0; y += radek + mez; radek = 0; }
        for (const d of g.site) out.push(Object.assign({}, d, { poz: posunSit(d.poz, x - B[0], y - B[1]) }));
        x += sx + mez; radek = Math.max(radek, sy);
      }
      const B = celkovyObal(out); for (const d of out) d.poz = posunSit(d.poz, -(B[0] + B[2]) / 2, -(B[1] + B[3]) / 2);
      rozm = [B[2] - B[0], B[3] - B[1]];
    }
    const D = celkovyObal(out), rozmDilu = out.length ? [D[2] - D[0], D[3] - D[1]] : [0, 0];
    let ramSam = false;
    if (model.ram !== null) {   // rám vedle dílků; když by se společně nevešly na podložku, tiskne se zvlášť (v náhledu dál vpravo)
      const r = model.dily[model.ram], b = G.obal(r.poz);
      ramSam = out.length > 0 && rozmDilu[0] + mez + (b[3] - b[0]) > p.tisk.podlozka;
      const dx = out.length ? D[2] + (ramSam ? 4 : 1) * mez - b[0] : -(b[0] + b[3]) / 2;
      out.push(Object.assign({}, r, { poz: posunSit(r.poz, dx, -(b[1] + b[4]) / 2 + (out.length ? (D[1] + D[3]) / 2 : 0)), samostatne: ramSam }));
    }
    const C = celkovyObal(out);
    const ramR = model.ram !== null ? (() => { const b = G.obal(model.dily[model.ram].poz); return [b[3] - b[0], b[4] - b[1]]; })() : null;
    return { site: out, sirka: C[2] - C[0], hloubka: C[3] - C[1], huste, rozm, rozmDilu, ramSam, ramR };
  }
  function posunSit(poz, dx, dy) { const P = new Float32Array(poz.length); for (let i = 0; i < P.length; i += 3) { P[i] = poz[i] + dx; P[i + 1] = poz[i + 1] + dy; P[i + 2] = poz[i + 2]; } return P; }
  function celkovyObal(site) {
    const B = [Infinity, Infinity, -Infinity, -Infinity];
    for (const d of site) { const b = G.obal(d.poz); B[0] = Math.min(B[0], b[0]); B[1] = Math.min(B[1], b[1]); B[2] = Math.max(B[2], b[3]); B[3] = Math.max(B[3], b[4]); }
    return B;
  }
  const tiskovaPoloha = d => G.tiskoveRozlozeni([d], 1, 6, 1000)[0];

  /* ---------------- kontroly ---------------- */
  function kontroly(p, oo) {
    const o = oo || odvozene(p), H = [];
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    if (p.druh === 'escher') {
      const z = o.zaklad;
      if (!T.jednoduchy(z.poly)) hl('chyba', 'Hrany dílku se kříží – posuňte body křivky blíž k přímce nebo dál od rohů (dílek musí být jednoduchý mnohoúhelník).', 'escher.krivky');
      const dA = Math.abs(Math.abs(z.plochaDilku) - Math.abs(z.plochaBunky));
      if (dA > 1e-6 * Math.abs(z.plochaBunky)) hl('chyba', `Plocha dílku ${fmt(z.plochaDilku, 2)} mm² ≠ plocha buňky ${fmt(z.plochaBunky, 2)} mm² – deformace nejsou vyrovnané.`, 'escher.mrizka');
      else hl('info', `Plocha dílku = plocha základní buňky ${fmt(Math.abs(z.plochaBunky), 1)} mm² (co hrana přidá, její obraz ubere).`, 'escher.a');
    }
    if (p.druh === 'aperiodicke' && p.aperiodicke.typ === 'hat' && !o.hotovo) hl('varovani', 'Hledání úseku klobouků nedoběhlo – shluk může mít na okraji mezeru. Zkuste jiný počet dílků.', ['dilky.n', 'dilky.m']);
    if (p.druh === 'aperiodicke' && p.aperiodicke.typ !== 'hat' && p.aperiodicke.zamky === 0) hl('info', 'Bez zámků jdou Penroseovy dílky složit i periodicky – pravidla skládání pak hlídejte barvou nebo značkami.', 'aperiodicke.zamky');
    if (p.druh === 'sada' && o.chyba) hl('chyba', `Rozložení sady nenalezeno (${o.chyba}).`, 'sada.typ');
    if (p.druh === 'kalibrace') {
      const { sez, chyby } = ctiSeznam(p.kalibrace.vule, 0, 1, 8);
      if (!sez.length) hl('chyba', 'Zadejte aspoň jednu vůli (mm, oddělené středníkem).', 'kalibrace.vule');
      if (chyby.length) hl('varovani', `Hodnoty ${chyby.join(', ')} nejdou použít (rozsah 0–1 mm, nejvýš 8).`, 'kalibrace.vule');
    }
    if (!o.shluk.length && p.druh !== 'kalibrace') hl('chyba', 'Žádné dílky – zvětšete počet nebo velikost.', ['dilky.n', 'dilky.m']);
    if (o.shluk.length > MAX_DILU) hl('chyba', `Příliš mnoho dílků (${o.shluk.length}, nejvýš ${MAX_DILU}).`, ['dilky.n', 'dilky.m', 'sada.pocet']);
    // velikost dílků vs. vůle a zkosení
    const rMin = Math.min(...o.tridy.map(t => t.rVepsana));
    if (Number.isFinite(rMin) && rMin < 2) hl('chyba', `Nejmenší dílek je příliš úzký (vepsaná kružnice Ø ${fmt(2 * rMin, 1)} mm) – zvětšete dílky.`, velikostPole(p));
    if (p.dilky.vule > 0.5) hl('varovani', `Vůle ${fmt(p.dilky.vule, 2)} mm je velká – dílky budou volné. Obvykle 0,15–0,3 mm (ověřte kalibrační dvojicí).`, 'dilky.vule');
    if (p.dilky.vule < 0.1 && p.druh !== 'kalibrace') hl('varovani', `Vůle ${fmt(p.dilky.vule, 2)} mm je malá – dílky půjdou ztuha nebo vůbec. Vytiskněte kalibrační dvojici.`, 'dilky.vule', { text: 'Vůle 0,2 mm', zmeny: { 'dilky.vule': 0.2 } });
    if (p.dilky.hrana !== 'zadna' && p.dilky.hranaMm > p.dilky.tl * 0.45) hl('varovani', `Zkosení ${fmt(p.dilky.hranaMm, 1)} mm je na tloušťku ${fmt(p.dilky.tl, 1)} mm velké – použije se ${fmt(p.dilky.tl * 0.45, 2)} mm.`, 'dilky.hranaMm');
    if (p.dilky.magnety) {
      const mg = p.dilky.magnetH + 0.2;
      if (p.dilky.tl - mg < 0.8) hl('chyba', `Kapsa magnetu (${fmt(mg, 1)} mm) nenechá nad sebou aspoň 0,8 mm materiálu – zvyšte tloušťku nebo zvolte nižší magnet.`, ['dilky.magnetH', 'dilky.tl'],
        { text: `Tloušťka ${fmt(Math.ceil((mg + 1.2) * 2) / 2, 1)} mm`, zmeny: { 'dilky.tl': Math.ceil((mg + 1.2) * 2) / 2 } });
      const r = (p.dilky.magnetD + p.dilky.magnetVule) / 2, male = o.tridy.filter(t => t.rVepsana < r + 1.2);
      if (male.length) hl('varovani', `Magnet Ø ${fmt(p.dilky.magnetD, 1)} se nevejde do ${male.length === o.tridy.length ? 'žádného dílku' : male.length + ' tvarů dílků'} (potřeba vepsaná kružnice Ø ${fmt(2 * (r + 1.2), 1)}) – tam kapsa nebude.`, 'dilky.magnetD');
      hl('info', `Kapsa magnetu Ø ${fmt(2 * r, 2)} × ${fmt(mg, 1)} mm zespodu – strop kapsy tiskárna přemostí. Magnety vlepte (pozor na polaritu u sousedů).`, 'dilky.magnetD');
    }
    if (p.barvy.rezim !== 'jedna') {
      if (!p.povrch.relief && p.barvy.vrstva >= p.dilky.tl - 0.4) hl('chyba', `Vrchní barevná vrstva ${fmt(p.barvy.vrstva, 1)} mm je silnější než dílek.`, 'barvy.vrstva');
      else if (!p.povrch.relief && (p.dilky.cisla || p.druh === 'kalibrace') && p.dilky.tl - p.barvy.vrstva < 1.01) hl('info', `Spodní barva musí nad raženými čísly zůstat souvislá – barevná vrstva začne až ve výšce 1 mm (místo ${fmt(p.dilky.tl - p.barvy.vrstva, 2)} mm).`, 'barvy.vrstva');
      if (o.pocetBarev > 1 && p.barvy.rezim === 'vymena') hl('info', `Výměna filamentu dá jednu barvu vrchu pro všechny dílky; pro ${o.pocetBarev} barvy bez sousedů stejné barvy tiskněte dílky jedné barvy zvlášť nebo použijte 3MF s tělesy.`, 'barvy.rezim');
    }
    if (p.ram.ano && p.druh !== 'kalibrace') {
      const b = o.obalShluku, s = Math.max(b[2] - b[0], b[3] - b[1]) + 2 * p.ram.okraj;
      if (s > p.tisk.podlozka) hl('varovani', `Rám ≈ ${fmt(s, 0)} mm je větší než podložka ${fmt(p.tisk.podlozka, 0)} mm.`, ['ram.okraj', 'tisk.podlozka']);
      if (p.ram.vyska > p.dilky.tl) hl('info', `Stěna rámu ${fmt(p.ram.vyska, 1)} mm je vyšší než dílky (${fmt(p.dilky.tl, 1)} mm) – dílky se z rámu hůř vyndávají.`, 'ram.vyska');
    }
    if (p.druh === 'sada' && p.sada.typ === 'voronoi' && o.shluk.length) {
      const A = o.shluk.map(d => Math.abs(T.plocha(d.poly))), pr = A.reduce((s, x) => s + x, 0) / A.length;
      if (Math.min(...A) < 0.25 * pr) hl('varovani', 'Některé Voroného dílky jsou malé – zvyšte relaxaci nebo změňte náhodné semínko.', ['sada.relaxace', 'sada.seed']);
    }
    if (o.kresbaCelkem && p.kresba.rezim3d !== 'zadna') {
      if (o.kresbaVypusteno > 0.25 * o.kresbaCelkem && p.druh === 'escher') hl('varovani', `Velká část vnitřní kresby je blíž než ${fmt(odstupKresby(p), 1)} mm k okraji a do 3D se nedostane – zmenšete odstup nebo šířku čáry.`, ['kresba.odstup', 'kresba.sirka']);
      if (p.kresba.sirka < 0.6) hl('varovani', `Čára kresby ${fmt(p.kresba.sirka, 2)} mm je užší než 1,5 × tryska 0,4 mm – může se vynechat.`, 'kresba.sirka', { text: 'Čára 0,9 mm', zmeny: { 'kresba.sirka': 0.9 } });
      if (p.kresba.rezim3d === 'vlozka' && p.barvy.rezim !== 'telesa') hl('info', 'Vložka kresby je v 3MF samostatné těleso – pro druhou barvu ji ve sliceru přiřaďte jinému extruderu (nebo zvolte Barvy tisku → 3MF).', 'kresba.rezim3d');
      if (p.kresba.rezim3d === 'vystupek' && p.barvy.rezim === 'vymena') hl('info', `Vystouplá kresba ve dvou barvách: pauza a výměna filamentu ve výšce ${fmt(p.dilky.tl + (p.povrch.relief ? p.povrch.vyska : 0), 2)} mm.`, 'barvy.rezim');
      if (p.kresba.rezim3d === 'ryti' && p.kresba.hloubka > p.dilky.tl - 1) hl('chyba', `Rytí ${fmt(p.kresba.hloubka, 1)} mm je na tloušťku ${fmt(p.dilky.tl, 1)} mm hluboké.`, 'kresba.hloubka');
    }
    if (p.druh === 'escher' && p.grafika.metamorfoza && !['ctverec', 'rovnobeznik'].includes(p.escher.mrizka)) hl('info', 'Metamorfóza je jen pro mřížky posunutím (čtverec, rovnoběžník).', 'grafika.metamorfoza');
    if (o.pocetBarev > 4) hl('info', `Obarvení potřebuje ${o.pocetBarev} barev (hledání 4 barev nedoběhlo).`, 'barvy.rezim');
    return H;
  }
  function velikostPole(p) { return { escher: 'escher.a', pravidelne: 'pravidelne.a', aperiodicke: 'aperiodicke.a', sada: 'sada.bunka', kalibrace: 'kalibrace.velikost' }[p.druh]; }
  function rozborDilu(p, model) { return model.dily.map(d => Object.assign({ d }, G.rozborTisku(tiskovaPoloha(d), p.tisk.uhel))); }
  function kontrolyModelu(p, model, tisk) {
    const H = [];
    for (const { d, previs, most } of rozborDilu(p, model)) {
      if (previs > 3) H.push({ uroven: 'varovani', pole: [], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(previs, 0)} mm² – potřebuje podpory.` });
      if (most > 0.5 && !d.vrch) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy ${fmt(most, 0)} mm² (kapsa, ražené číslo) – tiskárna je přemostí.` });
      if (d.teles !== 1 && !d.vrch) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa.` });
    }
    const zm = model.info.filter(x => x.pozn);
    if (zm.length) H.push({ uroven: 'info', pole: ['dilky.hranaMm'], text: `Zkosení se u ${zm.length} z ${model.info.length} dílů tiskne po vrstvách (ostré vnitřní rohy) – na tiskárně vyjde stejně.` });
    const bezCisla = model.info.filter(x => x.rozvrh.cislo && !x.rozvrh.cislo.vejde).length;
    if (bezCisla) H.push({ uroven: 'varovani', pole: ['dilky.vyskaCisel'], text: `${bezCisla} dílků je na ražené číslo malých (potřeba ≥ 2,5 mm písma) – číslo vynecháno.` });
    if (tisk && Math.max(...tisk.rozmDilu) > p.tisk.podlozka + 0.01) H.push({ uroven: 'varovani', pole: ['tisk.podlozka', 'tisk.rozlozeni'], text: `Dílky zaberou ${fmt(tisk.rozmDilu[0], 0)} × ${fmt(tisk.rozmDilu[1], 0)} mm – víc než podložka ${fmt(p.tisk.podlozka, 0)} mm; tiskněte po částech (Soubor → díly zvlášť).` });
    if (tisk && tisk.ramR && Math.max(...tisk.ramR) > p.tisk.podlozka + 0.01) H.push({ uroven: 'varovani', pole: ['ram.okraj', 'tisk.podlozka'], text: `Rám ${fmt(tisk.ramR[0], 0)} × ${fmt(tisk.ramR[1], 0)} mm se na podložku ${fmt(p.tisk.podlozka, 0)} mm nevejde.` });
    else if (tisk && tisk.ramSam) H.push({ uroven: 'info', pole: ['tisk.podlozka'], text: 'Rám se s dílky na podložku nevejde – tiskněte ho zvlášť (Soubor → díly zvlášť).' });
    return H;
  }

  /* ---------------- kusovník ---------------- */
  function kusovnik(p, model) {
    const r = [], mat = MATERIALY[p.tisk.material];
    for (const x of model.dily) {
      const b = G.obal(x.poz);
      r.push({ druh: 'tisk', nazev: x.nazev, ks: x.ks || 1, g: x.objem * mat.hustota / 1000, rozmer: `${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} × ${fmt(b[5] - b[2], 1)}` });
    }
    if (p.dilky.magnety) {
      const pocet = model.kusy.filter(k => k.magnet).length;
      r.push({ druh: 'nakup', nazev: `Magnet válcový Ø ${fmt(p.dilky.magnetD, 1)} × ${fmt(p.dilky.magnetH, 1)} mm (NdFeB)`, ks: pocet, pozn: 'typické – ověřit měřením; vlepit vteřinovým lepidlem, polarita u všech stejně' });
    }
    if (p.barvy.rezim === 'vymena') r.push({ druh: 'nakup', nazev: 'Druhý filament (vrchní barva)', ks: 1, pozn: `výměna ve výšce ${fmt(p.dilky.tl - p.barvy.vrstva, 2)} mm` });
    return r;
  }

  /* ---------------- obrysy pro laser (SVG / DXF) ---------------- */
  /** Řezné čáry skládanky: každá hrana jen jednou (sdílené hrany sousedů se nekreslí dvakrát). */
  function rezneCary(o) {
    const kl = (a, b) => { const k1 = Math.round(a[0] * 1e4) + ',' + Math.round(a[1] * 1e4), k2 = Math.round(b[0] * 1e4) + ',' + Math.round(b[1] * 1e4); return k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1; };
    const hotove = new Set(), cary = [];
    for (const d of o.shluk) {
      const P = d.poly, n = P.length;
      let cara = null;
      for (let i = 0; i < n; i++) {
        const a = P[i], b = P[(i + 1) % n], k = kl(a, b);
        if (hotove.has(k)) { if (cara) { cary.push(cara); cara = null; } continue; }
        hotove.add(k);
        if (!cara) cara = [a];
        cara.push(b);
      }
      if (cara) cary.push(cara);
    }
    return cary;
  }
  /** Obrysy dílků posunuté o polovinu vůle, rozložené (dílky = svět, roztažené od středu). */
  function obrysyDilku(p, o, rozestup = 1.25) {
    const s0 = o.stred || [0, 0];
    return o.shluk.map(d => {
      const P = T.posunMiter(d.poly, p.dilky.vule / 2) || d.poly, dx = (d.c[0] - s0[0]) * (rozestup - 1), dy = (d.c[1] - s0[1]) * (rozestup - 1);
      return { P: P.map(q => [q[0] + dx, q[1] + dy]), cislo: d.cislo, c: [d.c[0] + dx, d.c[1] + dy] };
    });
  }
  function svgObrysy(p, o, rezim = 'skladanka') {
    const n = x => (Math.round(x * 1000) / 1000).toString();
    let cary, popisky = [];
    if (rezim === 'skladanka') cary = rezneCary(o).map(c => ({ c, z: false }));
    else { const D = obrysyDilku(p, o); cary = D.map(d => ({ c: d.P, z: true })); popisky = D.map(d => ({ x: d.c[0], y: d.c[1], t: String(d.cislo) })); }
    const B = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { c } of cary) for (const q of c) { B[0] = Math.min(B[0], q[0]); B[1] = Math.min(B[1], q[1]); B[2] = Math.max(B[2], q[0]); B[3] = Math.max(B[3], q[1]); }
    const m = 2, W = B[2] - B[0] + 2 * m, H = B[3] - B[1] + 2 * m, X = x => n(x - B[0] + m), Y = y => n(B[3] - y + m);
    const rez = cary.map(({ c, z }) => `<${z ? 'polygon' : 'polyline'} points="${c.map(q => X(q[0]) + ',' + Y(q[1])).join(' ')}"/>`).join('');
    const pop = popisky.map(q => `<text x="${X(q.x)}" y="${Y(q.y)}" font-size="4" text-anchor="middle">${q.t}</text>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${n(W)}mm" height="${n(H)}mm" viewBox="0 0 ${n(W)} ${n(H)}">`
      + `<g id="TISK" inkscape:groupmode="layer" inkscape:label="TISK" fill="#000000" font-family="Arial">${pop}</g><g id="REZ" inkscape:groupmode="layer" inkscape:label="REZ" fill="none" stroke="#ff0000" stroke-width="0.1">${rez}</g></svg>`;
  }
  function dxfObrysy(p, o, rezim = 'skladanka') {
    const L = [], g = (c, v) => L.push(String(c), String(v)), n = x => (Math.round(x * 10000) / 10000).toString();
    g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$INSUNITS'); g(70, 4); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES'); g(0, 'TABLE'); g(2, 'LAYER'); g(70, 2);
    for (const [jm, bar] of [['REZ', 1], ['TISK', 7]]) { g(0, 'LAYER'); g(2, jm); g(70, 0); g(62, bar); g(6, 'CONTINUOUS'); }
    g(0, 'ENDTAB'); g(0, 'ENDSEC'); g(0, 'SECTION'); g(2, 'ENTITIES');
    const kresli = (c, z) => { g(0, 'POLYLINE'); g(8, 'REZ'); g(66, 1); g(70, z ? 1 : 0); g(10, 0); g(20, 0); g(30, 0); for (const q of c) { g(0, 'VERTEX'); g(8, 'REZ'); g(10, n(q[0])); g(20, n(q[1])); g(30, 0); } g(0, 'SEQEND'); g(8, 'REZ'); };
    if (rezim === 'skladanka') for (const c of rezneCary(o)) kresli(c, false);
    else for (const d of obrysyDilku(p, o)) { kresli(d.P, true); g(0, 'TEXT'); g(8, 'TISK'); g(10, n(d.c[0])); g(20, n(d.c[1])); g(30, 0); g(40, 3); g(1, String(d.cislo)); }
    g(0, 'ENDSEC'); g(0, 'EOF');
    return L.join('\n') + '\n';
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    let t = NAZVY.druh[p.druh];
    if (p.druh === 'escher') t += ` · ${NAZVY.mrizka[p.escher.mrizka]} · a ${fmt(p.escher.a, 0)}`;
    else if (p.druh === 'pravidelne') t += ` · ${p.pravidelne.typ} · a ${fmt(p.pravidelne.a, 0)}`;
    else if (p.druh === 'aperiodicke') t += ` · ${NAZVY.aperiodicke[p.aperiodicke.typ]}`;
    else if (p.druh === 'sada') t += ` · ${NAZVY.sada[p.sada.typ]}`;
    if (p.druh !== 'sada' && p.druh !== 'kalibrace') t += ` · ${p.dilky.n} × ${p.dilky.m}`;
    return t + ` · tl. ${fmt(p.dilky.tl, 1)} · vůle ${fmt(p.dilky.vule, 2)}`;
  }
  const TYP = 'teselace';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Teselace');

  const API = {
    AKTUALIZACE, MATERIALY, NAZVY, BARVY, PALETA, VYCHOZI, MEZE, VYCTY, PREDVOLBY, KRIVKY, MAX_BODU, MAX_DILU, T,
    normalizuj, predvolba, ctiSeznam, dlazdeni, odvozene, pokryti, escherMotivu, MOT, PALETY, paleta,
    kresbaDilku, orezKresbu, odstupKresby, pripravBarveni, plochaOblasti, metamorfoza, nahodnyTvar, klicPeriody, prizpusobMotiv, zaoblenyHranol,
    kontrolaPokryti, prstencovyHranol, rozvrhDilku, postavDil, postavRam, postav, sit, transformuj, sestava, kusyTisku, roztazeni, vzdalenostPolygonu, tiskovaPoloha,
    kontroly, kontrolyModelu, rozborDilu, kusovnik, rezneCary, obrysyDilku, svgObrysy, dxfObrysy,
    popis, ulozProjekt, nactiProjekt, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal,
  };
  if (uzel) module.exports = API; else window.TESEL = API;
})();
