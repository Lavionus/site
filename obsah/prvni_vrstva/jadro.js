/* Kalibrace první vrstvy – jádro generátoru (bez DOM a bez three.js, spustitelné v node).
   Parametry, databáze tiskáren, rozvržení testu jako 2D prvky, stavba sítě přes manifold-3d,
   kontroly a vyhodnocení měření (Z offset, náklon podložky, otáčky rovnacích šroubů).
   Souřadnice: počátek = střed tiskové plochy, +X doprava, +Y dozadu (přední okraj podložky je −Y), Z nahoru, z = 0 podložka. */
(function () {
  'use strict';
  const G = typeof module !== 'undefined' ? require('../gen3d/zaklad.js') : window.G3D;
  // jednotahové písmo pro vyřezané popisky ploch (nepovinné – bez něj se popisky vynechají)
  const PISMO = typeof module !== 'undefined' ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const fmt = G.fmt;

  /* ---------------- tabulky ---------------- */
  /** Tisková plocha X × Y (mm) a způsob rovnání – typické údaje výrobců, stav 12/2026, ověřit v nastavení tiskárny / sliceru.
      rovnani: 'auto' = sonda a síťové vyrovnání (mesh), šrouby jen hrubé srovnání; '4rohy' = ruční rovnání čtyřmi šrouby. */
  const TISKARNY = [
    { id: 'vlastni', nazev: 'Vlastní rozměr' },
    { id: 'prusa_mk4', nazev: 'Prusa MK4 / MK4S', x: 250, y: 210, rovnani: 'auto' },
    { id: 'prusa_mk3', nazev: 'Prusa i3 MK3S+', x: 250, y: 210, rovnani: 'auto' },
    { id: 'prusa_core', nazev: 'Prusa CORE One', x: 250, y: 220, rovnani: 'auto' },
    { id: 'prusa_mini', nazev: 'Prusa MINI+', x: 180, y: 180, rovnani: 'auto' },
    { id: 'prusa_xl', nazev: 'Prusa XL', x: 360, y: 360, rovnani: 'auto' },
    { id: 'bambu_a1m', nazev: 'Bambu Lab A1 mini', x: 180, y: 180, rovnani: 'auto' },
    { id: 'bambu_a1', nazev: 'Bambu Lab A1', x: 256, y: 256, rovnani: 'auto' },
    { id: 'bambu_p1', nazev: 'Bambu Lab P1S / P1P / X1C', x: 256, y: 256, rovnani: 'auto' },
    { id: 'ender3', nazev: 'Creality Ender-3 / V2 / Pro', x: 220, y: 220, rovnani: '4rohy' },
    { id: 'ender3s1', nazev: 'Creality Ender-3 S1 / S1 Pro', x: 220, y: 220, rovnani: 'auto' },
    { id: 'ender3v3', nazev: 'Creality Ender-3 V3 SE / KE', x: 220, y: 220, rovnani: 'auto' },
    { id: 'ender5', nazev: 'Creality Ender-5 / Pro', x: 220, y: 220, rovnani: '4rohy' },
    { id: 'cr10', nazev: 'Creality CR-10 / V2', x: 300, y: 300, rovnani: '4rohy' },
    { id: 'k1', nazev: 'Creality K1 / K1C', x: 220, y: 220, rovnani: 'auto' },
    { id: 'k1max', nazev: 'Creality K1 Max', x: 300, y: 300, rovnani: 'auto' },
    { id: 'kobra2', nazev: 'Anycubic Kobra 2 / 2 Neo', x: 220, y: 220, rovnani: 'auto' },
    { id: 'neptune4', nazev: 'Elegoo Neptune 4 / 4 Pro', x: 225, y: 225, rovnani: 'auto' },
    { id: 'sv06', nazev: 'Sovol SV06', x: 220, y: 220, rovnani: 'auto' },
    { id: 'sidewinder', nazev: 'Artillery Sidewinder X2', x: 300, y: 300, rovnani: 'auto' },
    { id: 'voron300', nazev: 'Voron 2.4 (300)', x: 300, y: 300, rovnani: 'auto' },
    { id: 'anet_a8', nazev: 'Anet A8', x: 220, y: 220, rovnani: '4rohy' },
  ];
  const TISKARNY_DATUM = '12/2026';
  const MATERIALY = {
    PLA: { nazev: 'PLA', hustota: 1.24, podlozka: '55–65 °C', tryska: '200–215 °C' },
    PETG: { nazev: 'PETG', hustota: 1.27, podlozka: '75–85 °C', tryska: '230–245 °C' },
    ABS: { nazev: 'ABS', hustota: 1.04, podlozka: '95–110 °C', tryska: '240–255 °C' },
    ASA: { nazev: 'ASA', hustota: 1.07, podlozka: '95–110 °C', tryska: '245–260 °C' },
    TPU: { nazev: 'TPU', hustota: 1.21, podlozka: '40–60 °C', tryska: '220–235 °C' },
  };
  const NAZVY = {
    druh: { plochy: 'Plochy v síti', obrys: 'Obrys podložky', had: 'Had (serpentina)', terc: 'Terč', mrizka: 'Mřížka čar' },
    rozlozeni: { mrizka: 'mřížka', rohy: 'rohy a střed' },
    srouby: { '4rohy': '4 šrouby v rozích', '3vzadu': '3 šrouby – 2 vpředu, 1 vzadu', '3vpredu': '3 šrouby – 1 vpředu, 2 vzadu', zadne: 'bez šroubů (jen Z offset)' },
  };
  /** Hodnocení okem: stupeň → [popis, odchylka v mm (+ = tryska příliš vysoko)]. */
  const OKO = {
    2: ['vysoko – čáry kulaté, nespojené, nedrží', 0.1],
    1: ['mírně vysoko – mezi čarami drobné mezery', 0.05],
    0: ['správně – hladké, čáry splývají', 0],
    '-1': ['mírně nízko – drsné, hřebínky na okrajích', -0.05],
    '-2': ['nízko – průsvitné, tryska dře, žlábky', -0.1],
  };

  const VYCHOZI = {
    verze: 1, nazev: 'Kalibrace první vrstvy', druh: 'plochy',
    podlozka: { tiskarna: 'ender3', sirka: 220, hloubka: 220, okraj: 10, puvodX: 0, puvodY: 0 },
    vrstva: { prvni: 0.2, dalsi: 0.2, pocet: 1, tryska: 0.4 },
    cara: { sirka: 1.2 },
    plochy: { rozlozeni: 'mrizka', sloupcu: 3, radku: 3, tvar: 'ctverec', velikost: 30, dute: false, ram: 5, spojit: false, znacka: true, popisky: false },
    obrys: { pocet: 1, rozestup: 4, uhlopricky: true, kriz: false, rohy: true, velikostRohu: 20 },
    had: { pokryti: 'cela', sirka: 120, hloubka: 120, rozestup: 10, smer: 'x' },
    terc: { tvar: 'obdelnik', pocet: 5, stred: true },
    mrizka: { sloupcu: 5, radku: 5, uzly: true, velikostUzlu: 12 },
    srouby: { rozlozeni: '4rohy', odsazX: 0, odsazY: 0, stoupani: 0.5, smer: 'povolit' },
    vyhodnoceni: { rezim: 'zoffset', tolerance: 0.03 },
    tisk: { material: 'PLA', rychlost: 25 },
    mesh: { body: [], prvniRadek: 'vpredu', minX: 0, maxX: 0, minY: 0, maxY: 0, format: '' },
    rozmer: { x: '', y: '' },
    mereni: [],
    mereniRozvrh: '',   // otisk rozvržení, pro které byla měření zapsána
    kola: [],
  };
  const MEZE = {
    'podlozka.sirka': [50, 1000], 'podlozka.hloubka': [50, 1000], 'podlozka.okraj': [0, 100], 'podlozka.puvodX': [-500, 500], 'podlozka.puvodY': [-500, 500],
    'mesh.minX': [-1000, 2000], 'mesh.maxX': [-1000, 2000], 'mesh.minY': [-1000, 2000], 'mesh.maxY': [-1000, 2000],
    'vrstva.prvni': [0.05, 1], 'vrstva.dalsi': [0.05, 1], 'vrstva.pocet': [1, 10, 1], 'vrstva.tryska': [0.1, 1.5],
    'cara.sirka': [0.2, 20],
    'plochy.sloupcu': [1, 9, 1], 'plochy.radku': [1, 9, 1], 'plochy.velikost': [4, 300], 'plochy.ram': [0.5, 50],
    'obrys.pocet': [1, 8, 1], 'obrys.rozestup': [0.5, 50], 'obrys.velikostRohu': [4, 100],
    'had.sirka': [10, 1000], 'had.hloubka': [10, 1000], 'had.rozestup': [0.5, 100],
    'terc.pocet': [1, 30, 1],
    'mrizka.sloupcu': [2, 15, 1], 'mrizka.radku': [2, 15, 1], 'mrizka.velikostUzlu': [2, 60],
    'srouby.odsazX': [-100, 200], 'srouby.odsazY': [-100, 200], 'srouby.stoupani': [0.2, 3],
    'vyhodnoceni.tolerance': [0.005, 0.2],
    'tisk.rychlost': [5, 300],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh),
    'podlozka.tiskarna': TISKARNY.map(t => t.id),
    'plochy.rozlozeni': ['mrizka', 'rohy'], 'plochy.tvar': ['ctverec', 'kruh'],
    'had.pokryti': ['cela', 'stred'], 'had.smer': ['x', 'y'],
    'terc.tvar': ['obdelnik', 'kruh'],
    'srouby.rozlozeni': Object.keys(NAZVY.srouby), 'srouby.smer': ['povolit', 'utahnout'],
    'vyhodnoceni.rezim': ['zoffset', 'srouby'],
    'tisk.material': Object.keys(MATERIALY),
    'mesh.prvniRadek': ['vpredu', 'vzadu'],
  };

  /** Předvolby mění jen druh testu a jeho parametry (tiskárna, vrstvy, šrouby a měření zůstanou). */
  const PREDVOLBY = [
    { id: 'plochy9', nazev: '▦ 9 ploch 3 × 3', popis: 'čtverce 30 mm v síti přes celou podložku', p: { druh: 'plochy', plochy: { rozlozeni: 'mrizka', sloupcu: 3, radku: 3, tvar: 'ctverec', velikost: 30, dute: false, spojit: false } } },
    { id: 'plochy5', nazev: '⁙ 5 ploch – rohy a střed', popis: 'klasika pro rovnání šroubů', p: { druh: 'plochy', plochy: { rozlozeni: 'rohy', tvar: 'ctverec', velikost: 30, dute: false, spojit: false } } },
    { id: 'spojene', nazev: '⊞ Plochy spojené čarami', popis: '3 × 3 čtverce propojené čarou – i rovnost mezi nimi', p: { druh: 'plochy', plochy: { rozlozeni: 'mrizka', sloupcu: 3, radku: 3, tvar: 'ctverec', velikost: 25, dute: false, spojit: true } } },
    { id: 'kruhy', nazev: '● 9 kotoučů', popis: 'kruhové plochy – ukážou i rohy (sloní nohu)', p: { druh: 'plochy', plochy: { rozlozeni: 'mrizka', sloupcu: 3, radku: 3, tvar: 'kruh', velikost: 30, dute: false, spojit: false } } },
    { id: 'velka', nazev: '◼ Jedna velká plocha', popis: 'uprostřed, na ladění Z offsetu za tisku (Live Z)', p: { druh: 'plochy', plochy: { rozlozeni: 'mrizka', sloupcu: 1, radku: 1, tvar: 'ctverec', velikost: 60, dute: false, spojit: false } } },
    { id: 'obrys', nazev: '▢ Obrys s úhlopříčkami', popis: 'rám po okraji, úhlopříčky a čtverce v rozích', p: { druh: 'obrys', obrys: { pocet: 1, uhlopricky: true, kriz: false, rohy: true } } },
    { id: 'had', nazev: '〰 Had přes celou podložku', popis: 'serpentina čar po 10 mm', p: { druh: 'had', had: { pokryti: 'cela', rozestup: 10, smer: 'x' } } },
    { id: 'terc', nazev: '◎ Terč obdélníkový', popis: '5 soustředných rámů a plný střed', p: { druh: 'terc', terc: { tvar: 'obdelnik', pocet: 5, stred: true } } },
    { id: 'terc_kruh', nazev: '◉ Soustředné kruhy', popis: '6 kružnic od středu k okraji', p: { druh: 'terc', terc: { tvar: 'kruh', pocet: 6, stred: true } } },
    { id: 'mrizka', nazev: '# Mřížka 5 × 5 s uzly', popis: 'čáry přes celou plochu, čtverečky v průsečících', p: { druh: 'mrizka', mrizka: { sloupcu: 5, radku: 5, uzly: true, velikostUzlu: 12 } } },
  ];


  /* ---------------- normalizace ---------------- */
  const tiskarna = id => TISKARNY.find(t => t.id === id) || TISKARNY[0];
  function normalizuj(vstup) {
    const r = G.normalizuj(vstup, { VYCHOZI, MEZE, VYCTY, fmt });
    const p = r.p;
    // tiskárna z databáze: ručně změněný rozměr = vlastní
    const t = tiskarna(p.podlozka.tiskarna);
    if (t.x && (Math.abs(p.podlozka.sirka - t.x) > 1e-9 || Math.abs(p.podlozka.hloubka - t.y) > 1e-9)) p.podlozka.tiskarna = 'vlastni';
    // mesh: obdélníková matice čísel
    const mb = Array.isArray(p.mesh.body) ? p.mesh.body : [];
    const radky = mb.filter(Array.isArray).slice(0, 50).map(rr => rr.slice(0, 50).map(Number));
    p.mesh.body = radky.length >= 2 && radky.every(rr => rr.length === radky[0].length && rr.length >= 2 && rr.every(v => Number.isFinite(v) && Math.abs(v) <= 10)) ? radky : [];
    p.mesh.format = String(p.mesh.format || '').slice(0, 40);
    for (const k of ['x', 'y']) p.rozmer[k] = String(p.rozmer[k] == null ? '' : p.rozmer[k]).slice(0, 40);
    // kola kalibrace: souhrn + kopie měření
    p.kola = (Array.isArray(p.kola) ? p.kola : []).filter(k => k && typeof k === 'object').slice(-30).map(k => ({
      datum: String(k.datum || '').slice(0, 30), poznamka: String(k.poznamka || '').slice(0, 200),
      n: cisloNebo(k.n) ?? 0, prumer: cisloNebo(k.prumer), naklon: cisloNebo(k.naklon), rozptyl: cisloNebo(k.rozptyl), zoffset: cisloNebo(k.zoffset),
      mereni: Array.isArray(k.mereni) ? k.mereni.slice(0, 200) : [], rozvrh: String(k.rozvrh || '').slice(0, 20),
    }));
    for (const k of p.kola) k.mereni = cistiMereni(k.mereni);
    p.mereni = cistiMereni(p.mereni);
    return r;
  }
  const cisloNebo = x => (x === null || x === undefined || x === '' || !Number.isFinite(+x) ? null : +x);
  /** Měření: [{id, t: text (i víc hodnot), oko: -2..2 | null}] – prázdná a duplicitní pryč. */
  function cistiMereni(vstup) {
    const m = Array.isArray(vstup) ? vstup : [];
    const videno = new Set(), out = [];
    for (const x of m.slice(0, 200)) {
      if (!x || typeof x !== 'object') continue;
      const id = String(x.id || '').slice(0, 8);
      if (!id || videno.has(id)) continue;
      const tt = x.t == null ? '' : String(x.t).slice(0, 60);
      let oko = x.oko === '' || x.oko == null ? null : Math.round(G.ctiCislo(x.oko));
      if (!Number.isFinite(oko) || oko < -2 || oko > 2) oko = null;
      if (tt.trim() === '' && oko === null) continue;
      videno.add(id);
      out.push({ id, t: tt, oko });
    }
    return out;
  }
  /** Výběr tiskárny z databáze: rozměr a způsob rovnání. */
  function nastavTiskarnu(p, id) {
    const q = G.kopie(p), t = tiskarna(id);
    q.podlozka.tiskarna = t.id;
    if (t.x) {
      q.podlozka.sirka = t.x; q.podlozka.hloubka = t.y;
      if (t.rovnani === 'auto') q.srouby.rozlozeni = 'zadne';
      else if (q.srouby.rozlozeni === 'zadne') q.srouby.rozlozeni = t.rovnani;
    }
    return normalizuj(q).p;
  }
  function predvolba(id, zaklad) {
    const pv = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    return normalizuj(G.slij(G.kopie(zaklad || VYCHOZI), pv.p)).p;
  }
  function prepniDruh(p, druh) { const q = G.kopie(p); q.druh = druh; return normalizuj(q).p; }

  /* ---------------- rozvržení: 2D prvky ---------------- */
  const vyska = p => p.vrstva.prvni + (p.vrstva.pocet - 1) * p.vrstva.dalsi;
  const PISMENA = 'ABCDEFGHIJKLMNO';
  const jmenoMista = (i, j) => PISMENA[i] + (j + 1);
  /** Rovnoměrné rozmístění n středů mezi a a b (n = 1 → střed). */
  const rozmisti = (n, a, b) => (n === 1 ? [(a + b) / 2] : Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1)));

  /** Prvky: {t:'obd',x0,y0,x1,y1} · {t:'kruh',x,y,r} · {t:'cara',x0,y0,x1,y1,w} (úsečka, rovné konce)
             · {t:'ram',x0,y0,x1,y1,w} (obrys obdélníku, vnější hrana = zadaný obdélník) · {t:'prsten',x,y,r,w} (vnější poloměr r)
             · {t:'poly',body} (jen jako díra).
      → {W, D, H, skupiny: [{jmeno, nazev, prvky, diry}], mista: [{id, x, y}], obal: [x0, y0, x1, y1], delkaCar} */
  function rozvrh(p) {
    const W = p.podlozka.sirka, D = p.podlozka.hloubka, o = p.podlozka.okraj, w = p.cara.sirka;
    const X0 = -W / 2 + o, X1 = W / 2 - o, Y0 = -D / 2 + o, Y1 = D / 2 - o;
    const skupiny = [], mista = [];
    const sk = (jmeno, nazev) => { const s = { jmeno, nazev, prvky: [], diry: [] }; skupiny.push(s); return s; };

    if (p.druh === 'plochy') {
      const q = p.plochy, s = q.velikost, r = s / 2;
      const body = [];   // {i, j, x, y}
      if (q.rozlozeni === 'rohy') {
        const xs = [X0 + r, X1 - r], ys = [Y0 + r, Y1 - r];
        body.push({ i: 0, j: 0, x: xs[0], y: ys[0] }, { i: 2, j: 0, x: xs[1], y: ys[0] }, { i: 1, j: 1, x: 0, y: 0 },
          { i: 0, j: 2, x: xs[0], y: ys[1] }, { i: 2, j: 2, x: xs[1], y: ys[1] });
      } else {
        const xs = rozmisti(q.sloupcu, X0 + r, X1 - r), ys = rozmisti(q.radku, Y0 + r, Y1 - r);
        for (let j = 0; j < ys.length; j++) for (let i = 0; i < xs.length; i++) body.push({ i, j, x: xs[i], y: ys[j] });
      }
      const tvar = b => (q.tvar === 'kruh' ? { t: 'kruh', x: b.x, y: b.y, r } : { t: 'obd', x0: b.x - r, y0: b.y - r, x1: b.x + r, y1: b.y + r });
      const dira = b => (q.dute ? (q.tvar === 'kruh' ? { t: 'kruh', x: b.x, y: b.y, r: r - q.ram } : { t: 'obd', x0: b.x - r + q.ram, y0: b.y - r + q.ram, x1: b.x + r - q.ram, y1: b.y + r - q.ram }) : null);
      // značka orientace: seříznutý přední levý okraj plochy A1 (u kruhu tětiva pod 45°)
      const znacka = b => {
        const ex = q.tvar === 'kruh' ? r : r * Math.SQRT2, hl = Math.min(4, s * 0.15, q.dute ? q.ram / 2 : Infinity) * (q.tvar === 'kruh' ? 1 : Math.SQRT2);
        const u = [-Math.SQRT1_2, -Math.SQRT1_2], v = [Math.SQRT1_2, -Math.SQRT1_2], d0 = ex - hl, L = s;
        const P = (a, c) => [b.x + u[0] * a + v[0] * c, b.y + u[1] * a + v[1] * c];
        return { t: 'poly', body: [P(d0, -L), P(d0, L), P(ex + L, L), P(ex + L, -L)].reverse() };
      };
      const a1 = body.reduce((m, b) => (b.y < m.y - 1e-9 || (Math.abs(b.y - m.y) < 1e-9 && b.x < m.x) ? b : m), body[0]);
      // vyřezaný popisek (jednotahové písmo) v horní části plochy – střed (měřicí místo) zůstane volný
      const popisek = b => {
        if (!q.popisky || q.dute || !PISMO || s < 16) return [];
        const ws = Math.max(0.7, 1.8 * p.vrstva.tryska), okr = Math.max(2, 0.12 * s) + ws / 2;
        let hp = Math.min(10, Math.max(4, 0.24 * s));
        let t = PISMO.text(jmenoMista(b.i, b.j), hp);
        const horni = b.y + r - okr, dolni = horni - hp;
        // u kotouče se text musí vejít do tětivy v horní hraně
        const pul = q.tvar === 'kruh' ? Math.sqrt(Math.max(0, (r - ws) * (r - ws) - (horni - b.y) * (horni - b.y))) : r - okr;
        if (t.sirka / 2 > pul) { hp *= pul / (t.sirka / 2); t = PISMO.text(jmenoMista(b.i, b.j), hp); }
        if (hp < 3 || dolni - ws / 2 < b.y + 1.5) return [];
        const x0 = b.x - t.sirka / 2, out = [];
        for (const c of t.cary) for (let k = 1; k < c.length; k++) out.push({ t: 'cara', x0: x0 + c[k - 1][0], y0: horni - hp + c[k - 1][1], x1: x0 + c[k][0], y1: horni - hp + c[k][1], w: ws, kulate: true });
        return out;
      };
      const pridejDiry = (g, b) => {
        const d = dira(b); if (d && r - q.ram > 0.2) g.diry.push(d);
        if (q.znacka && b === a1 && body.length > 1) g.diry.push(znacka(b));
        g.diry.push(...popisek(b));
      };
      if (q.spojit && body.length > 1) {
        const g = sk('plochy', 'Plochy spojené čarami');
        for (const b of body) { g.prvky.push(tvar(b)); pridejDiry(g, b); }
        if (q.rozlozeni === 'rohy') {
          for (const b of body) if (b.x || b.y) g.prvky.push({ t: 'cara', x0: 0, y0: 0, x1: b.x, y1: b.y, w });
        } else {
          const najdi = (i, j) => body.find(b => b.i === i && b.j === j);
          for (const b of body) {
            const pr = najdi(b.i + 1, b.j), na = najdi(b.i, b.j + 1);
            if (pr) g.prvky.push({ t: 'cara', x0: b.x, y0: b.y, x1: pr.x, y1: pr.y, w });
            if (na) g.prvky.push({ t: 'cara', x0: b.x, y0: b.y, x1: na.x, y1: na.y, w });
          }
        }
        // čáry nesmí vést dutinou: díry se odečtou až po sjednocení
      } else {
        for (const b of body) { const g = sk('plocha_' + jmenoMista(b.i, b.j), 'Plocha ' + jmenoMista(b.i, b.j)); g.id = jmenoMista(b.i, b.j); g.prvky.push(tvar(b)); pridejDiry(g, b); }
      }
      // měří se na ploše (u duté na rámečku vlevo od středu)
      for (const b of body) mista.push({ id: jmenoMista(b.i, b.j), x: q.dute ? b.x - r + q.ram / 2 : b.x, y: b.y });
    } else if (p.druh === 'obrys') {
      const q = p.obrys, g = sk('obrys', 'Obrys podložky');
      let x0 = X0, y0 = Y0, x1 = X1, y1 = Y1;
      for (let k = 0; k < q.pocet; k++) {
        if (x1 - x0 > 2 * w && y1 - y0 > 2 * w) g.prvky.push({ t: 'ram', x0, y0, x1, y1, w });
        const d = w + q.rozestup; x0 += d; y0 += d; x1 -= d; y1 -= d;
      }
      const c = w / 2;   // úhlopříčky a kříž po ose čáry rámu
      if (q.uhlopricky) g.prvky.push({ t: 'cara', x0: X0 + c, y0: Y0 + c, x1: X1 - c, y1: Y1 - c, w }, { t: 'cara', x0: X0 + c, y0: Y1 - c, x1: X1 - c, y1: Y0 + c, w });
      if (q.kriz) g.prvky.push({ t: 'cara', x0: X0 + c, y0: 0, x1: X1 - c, y1: 0, w }, { t: 'cara', x0: 0, y0: Y0 + c, x1: 0, y1: Y1 - c, w });
      const R = q.velikostRohu;
      if (q.rohy) {
        g.prvky.push({ t: 'obd', x0: X0, y0: Y0, x1: X0 + R, y1: Y0 + R }, { t: 'obd', x0: X1 - R, y0: Y0, x1: X1, y1: Y0 + R },
          { t: 'obd', x0: X0, y0: Y1 - R, x1: X0 + R, y1: Y1 }, { t: 'obd', x0: X1 - R, y0: Y1 - R, x1: X1, y1: Y1 });
        if (q.uhlopricky || q.kriz) g.prvky.push({ t: 'obd', x0: -R / 2, y0: -R / 2, x1: R / 2, y1: R / 2 });
      }
      const rx = q.rohy ? R / 2 : c, ry = rx;
      mista.push({ id: 'A1', x: X0 + rx, y: Y0 + ry }, { id: 'B1', x: 0, y: Y0 + c }, { id: 'C1', x: X1 - rx, y: Y0 + ry },
        { id: 'A2', x: X0 + c, y: 0 }, { id: 'C2', x: X1 - c, y: 0 },
        { id: 'A3', x: X0 + rx, y: Y1 - ry }, { id: 'B3', x: 0, y: Y1 - c }, { id: 'C3', x: X1 - rx, y: Y1 - ry });
      if (q.uhlopricky || q.kriz) mista.splice(4, 0, { id: 'B2', x: 0, y: 0 });
    } else if (p.druh === 'had') {
      const q = p.had, g = sk('had', 'Had (serpentina)');
      let a0 = X0, a1 = X1, b0 = Y0, b1 = Y1;
      if (q.pokryti === 'stred') { a0 = -q.sirka / 2; a1 = q.sirka / 2; b0 = -q.hloubka / 2; b1 = q.hloubka / 2; }
      const svisle = q.smer === 'y';
      // v ose „a“ vedou dlouhé čáry, v ose „b“ se řadí za sebou
      const [A0, A1, B0, B1] = svisle ? [b0, b1, a0, a1] : [a0, a1, b0, b1];
      const n = Math.max(1, Math.floor((B1 - B0 - w) / q.rozestup + 1e-9) + 1);
      const pos = Array.from({ length: n }, (_, k) => B0 + w / 2 + k * q.rozestup);
      const bod = (a, b) => (svisle ? [b, a] : [a, b]);
      const obd = (aa0, bb0, aa1, bb1) => { const [x0, y0] = bod(aa0, bb0), [x1, y1] = bod(aa1, bb1); return { t: 'obd', x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) }; };
      for (let k = 0; k < n; k++) {
        g.prvky.push(obd(A0, pos[k] - w / 2, A1, pos[k] + w / 2));
        if (k + 1 < n) { const a = k % 2 === 0 ? A1 - w : A0; g.prvky.push(obd(a, pos[k], a + w, pos[k + 1])); }
      }
      // místa: 3 × 3 v ploše hada, přichycená na nejbližší čáru
      const blizka = b => pos.reduce((m, y) => (Math.abs(y - b) < Math.abs(m - b) ? y : m), pos[0]);
      const okr = Math.min(10, (A1 - A0) / 4);
      const as = rozmisti(3, A0 + okr, A1 - okr), bs = rozmisti(3, B0 + w / 2, B1 - w / 2).map(blizka);
      for (const a of as) for (const b of bs) { const [x, y] = bod(a, b); mista.push({ id: '', x, y }); }
      mista.sort((m1, m2) => m1.y - m2.y || m1.x - m2.x);
      mista.forEach((m, k) => { m.id = jmenoMista(k % 3, Math.floor(k / 3)); });
    } else if (p.druh === 'terc') {
      const q = p.terc, g = sk('terc', q.tvar === 'kruh' ? 'Soustředné kruhy' : 'Terč');
      if (q.tvar === 'kruh') {
        const Rm = Math.min(X1 - X0, Y1 - Y0) / 2;
        for (let k = 1; k <= q.pocet; k++) {
          const R = Rm * k / q.pocet;
          if (k === 1 && q.stred) g.prvky.push({ t: 'kruh', x: 0, y: 0, r: R });
          else g.prvky.push({ t: 'prsten', x: 0, y: 0, r: R, w });
        }
        const c = Rm - w / 2;
        if (q.stred) mista.push({ id: 'B2', x: 0, y: 0 });
        for (let k = 0; k < 8; k++) { const a = -Math.PI / 2 - Math.PI / 4 + k * Math.PI / 4; mista.push({ id: '', x: c * Math.cos(a), y: c * Math.sin(a) }); }
      } else {
        const hx = (X1 - X0) / 2, hy = (Y1 - Y0) / 2;
        for (let k = 1; k <= q.pocet; k++) {
          const ax = hx * k / q.pocet, ay = hy * k / q.pocet;
          if (k === 1 && q.stred) g.prvky.push({ t: 'obd', x0: -ax, y0: -ay, x1: ax, y1: ay });
          else g.prvky.push({ t: 'ram', x0: -ax, y0: -ay, x1: ax, y1: ay, w });
        }
        const c = w / 2;
        mista.push({ id: '', x: X0 + c, y: Y0 + c }, { id: '', x: 0, y: Y0 + c }, { id: '', x: X1 - c, y: Y0 + c },
          { id: '', x: X0 + c, y: 0 }, { id: '', x: X1 - c, y: 0 },
          { id: '', x: X0 + c, y: Y1 - c }, { id: '', x: 0, y: Y1 - c }, { id: '', x: X1 - c, y: Y1 - c });
        if (q.stred) mista.push({ id: '', x: 0, y: 0 });
      }
      // pojmenovat podle polohy: sloupec A–C zleva, řada 1–3 zepředu
      const sx = Math.max(...mista.map(m => Math.abs(m.x))) || 1, sy = Math.max(...mista.map(m => Math.abs(m.y))) || 1;
      const tri = x => Math.min(2, Math.max(0, Math.round(x) + 1));
      for (const m of mista) m.id = jmenoMista(tri(m.x / sx), tri(m.y / sy));
      mista.sort((m1, m2) => Number(m1.id.slice(1)) - Number(m2.id.slice(1)) || m1.id.localeCompare(m2.id));
    } else if (p.druh === 'mrizka') {
      const q = p.mrizka, g = sk('mrizka', 'Mřížka čar'), u = q.uzly ? q.velikostUzlu / 2 : w / 2;
      const xs = rozmisti(q.sloupcu, X0 + u, X1 - u), ys = rozmisti(q.radku, Y0 + u, Y1 - u);
      for (const x of xs) g.prvky.push({ t: 'obd', x0: x - w / 2, y0: ys[0] - w / 2, x1: x + w / 2, y1: ys[ys.length - 1] + w / 2 });
      for (const y of ys) g.prvky.push({ t: 'obd', x0: xs[0] - w / 2, y0: y - w / 2, x1: xs[xs.length - 1] + w / 2, y1: y + w / 2 });
      for (let j = 0; j < ys.length; j++) for (let i = 0; i < xs.length; i++) {
        if (q.uzly) g.prvky.push({ t: 'obd', x0: xs[i] - u, y0: ys[j] - u, x1: xs[i] + u, y1: ys[j] + u });
        mista.push({ id: jmenoMista(i, j), x: xs[i], y: ys[j] });
      }
    }
    // obal všech prvků
    const ob = [Infinity, Infinity, -Infinity, -Infinity];
    const roz = (x0, y0, x1, y1) => { ob[0] = Math.min(ob[0], x0); ob[1] = Math.min(ob[1], y0); ob[2] = Math.max(ob[2], x1); ob[3] = Math.max(ob[3], y1); };
    for (const g of skupiny) for (const e of g.prvky) {
      if (e.t === 'obd' || e.t === 'ram') roz(e.x0, e.y0, e.x1, e.y1);
      else if (e.t === 'kruh' || e.t === 'prsten') roz(e.x - e.r, e.y - e.r, e.x + e.r, e.y + e.r);
      else if (e.t === 'cara') { const h = e.w / 2; roz(Math.min(e.x0, e.x1) - h, Math.min(e.y0, e.y1) - h, Math.max(e.x0, e.x1) + h, Math.max(e.y0, e.y1) + h); }
    }
    return { W, D, H: vyska(p), skupiny, mista, obal: ob };
  }

  /** Šrouby rovnání v souřadnicích tiskové plochy. odsazX/Y = vzdálenost od okraje tiskové plochy dovnitř (záporná = mimo). */
  function srouby(p) {
    const s = p.srouby, W = p.podlozka.sirka, D = p.podlozka.hloubka;
    const xl = -W / 2 + s.odsazX, xp = W / 2 - s.odsazX, yp = -D / 2 + s.odsazY, yz = D / 2 - s.odsazY;
    switch (s.rozlozeni) {
      case '4rohy': return [{ id: 'LP', nazev: 'levý přední', x: xl, y: yp }, { id: 'PP', nazev: 'pravý přední', x: xp, y: yp }, { id: 'LZ', nazev: 'levý zadní', x: xl, y: yz }, { id: 'PZ', nazev: 'pravý zadní', x: xp, y: yz }];
      case '3vzadu': return [{ id: 'LP', nazev: 'levý přední', x: xl, y: yp }, { id: 'PP', nazev: 'pravý přední', x: xp, y: yp }, { id: 'SZ', nazev: 'zadní uprostřed', x: 0, y: yz }];
      case '3vpredu': return [{ id: 'SP', nazev: 'přední uprostřed', x: 0, y: yp }, { id: 'LZ', nazev: 'levý zadní', x: xl, y: yz }, { id: 'PZ', nazev: 'pravý zadní', x: xp, y: yz }];
      default: return [];
    }
  }

  /* ---------------- kontroly ---------------- */
  const znamenko = x => (x > 0 ? '+' : x < 0 ? '−' : '') + fmt(Math.abs(x), 3);
  function kontroly(p) {
    const H = [], v = p.vrstva, W = p.podlozka.sirka, D = p.podlozka.hloubka, o = p.podlozka.okraj, w = p.cara.sirka;
    const R = rozvrh(p), ob = R.obal;
    const X0 = -W / 2 + o, X1 = W / 2 - o, Y0 = -D / 2 + o, Y1 = D / 2 - o;
    if (X1 - X0 < 10 || Y1 - Y0 < 10) H.push({ uroven: 'chyba', pole: 'podlozka.okraj', text: `Okraj ${fmt(o)} mm nechává na test méně než 10 mm.`, oprava: { text: 'okraj 10 mm', pole: 'podlozka.okraj', hodnota: 10 } });
    if (!R.skupiny.some(g => g.prvky.length)) H.push({ uroven: 'chyba', pole: 'druh', text: 'Test nemá žádný prvek – zmenšete okraj, šířku čáry nebo počet.' });
    else if (ob[0] < -W / 2 - 1e-6 || ob[2] > W / 2 + 1e-6 || ob[1] < -D / 2 - 1e-6 || ob[3] > D / 2 + 1e-6)
      H.push({ uroven: 'chyba', pole: p.druh === 'had' ? 'had.sirka' : 'podlozka.okraj', text: `Test (${fmt(ob[2] - ob[0])} × ${fmt(ob[3] - ob[1])} mm) přesahuje tiskovou plochu ${fmt(W)} × ${fmt(D)} mm.` });
    else if (ob[0] < X0 - 1e-6 || ob[2] > X1 + 1e-6 || ob[1] < Y0 - 1e-6 || ob[3] > Y1 + 1e-6)
      H.push({ uroven: 'varovani', pole: p.druh === 'had' ? 'had.sirka' : 'podlozka.okraj', text: `Test zasahuje do okraje ${fmt(o)} mm.` });
    if (o < 3) H.push({ uroven: 'varovani', pole: 'podlozka.okraj', text: `Okraj ${fmt(o)} mm: krajní pruh podložky bývá chladnější, pod svorkami nebo mimo dosah sondy.`, oprava: { text: 'okraj 5 mm', pole: 'podlozka.okraj', hodnota: 5 } });
    // vrstvy
    if (v.prvni > 0.8 * v.tryska) H.push({ uroven: 'varovani', pole: 'vrstva.prvni', text: `První vrstva ${fmt(v.prvni, 2)} mm je přes 80 % trysky ${fmt(v.tryska, 2)} mm – čára se špatně přimáčkne.`, oprava: { text: `${fmt(v.tryska / 2, 2)} mm`, pole: 'vrstva.prvni', hodnota: Math.round(v.tryska / 2 * 100) / 100 } });
    else if (v.prvni < 0.25 * v.tryska) H.push({ uroven: 'varovani', pole: 'vrstva.prvni', text: `První vrstva ${fmt(v.prvni, 2)} mm je pod čtvrtinou trysky – každá nerovnost podložky se projeví, test bude přísnější než skutečný tisk.` });
    if (v.pocet > 1 && v.dalsi > 0.8 * v.tryska) H.push({ uroven: 'varovani', pole: 'vrstva.dalsi', text: `Další vrstvy ${fmt(v.dalsi, 2)} mm jsou přes 80 % trysky.` });
    if (v.pocet > 1) H.push({ uroven: 'info', pole: 'vrstva.pocet', text: `${v.pocet} vrstvy (celkem ${fmt(R.H, 2)} mm): na vzhled první vrstvy se dívejte zespodu, při měření odečtěte ${fmt(R.H - v.prvni, 2)} mm dalších vrstev – stránka to dělá sama.` });
    // čára
    // nejužší prvek: čára, nebo rámeček duté plochy
    const tenke = [];
    if (p.druh !== 'plochy' || p.plochy.spojit) tenke.push(['cara.sirka', w]);
    if (p.druh === 'plochy' && p.plochy.dute) tenke.push(['plochy.ram', p.plochy.ram]);
    for (const [pole, s] of tenke) {
      const nova = Math.round((2 * v.tryska + 0.1) * 100) / 100;
      if (s < v.tryska) H.push({ uroven: 'chyba', pole, text: `Šířka ${fmt(s, 2)} mm je užší než tryska ${fmt(v.tryska, 2)} mm – slicer ji vynechá.`, oprava: { text: `${fmt(nova, 2)} mm`, pole, hodnota: nova } });
      else if (s < 2 * v.tryska) H.push({ uroven: 'info', pole, text: `Šířka ${fmt(s, 2)} mm je pod dvě čáry trysky – jedna čára se vytiskne jen se zapnutou detekcí tenkých stěn (Arachne ji má vždy).` });
    }
    // podle druhu
    if (p.druh === 'plochy') {
      const q = p.plochy, s = q.velikost;
      if (q.rozlozeni === 'mrizka') {
        const kx = q.sloupcu > 1 ? (X1 - X0 - s) / (q.sloupcu - 1) : Infinity, ky = q.radku > 1 ? (Y1 - Y0 - s) / (q.radku - 1) : Infinity;
        const krok = Math.min(kx, ky);
        if (krok < s + 2) H.push({ uroven: 'chyba', pole: 'plochy.velikost', text: `Plochy ${fmt(s)} mm se při rozestupu ${fmt(krok)} mm dotýkají nebo překrývají.`, oprava: { text: `velikost ${fmt(Math.floor(krok - 5))} mm`, pole: 'plochy.velikost', hodnota: Math.max(4, Math.floor(krok - 5)) } });
      } else if (Math.min(X1 - X0, Y1 - Y0) < 3 * s + 4) H.push({ uroven: 'chyba', pole: 'plochy.velikost', text: `Pět ploch ${fmt(s)} mm se na podložku nevejde bez dotyku.`, oprava: { text: `velikost ${fmt(Math.floor((Math.min(X1 - X0, Y1 - Y0) - 10) / 3))} mm`, pole: 'plochy.velikost', hodnota: Math.max(4, Math.floor((Math.min(X1 - X0, Y1 - Y0) - 10) / 3)) } });
      if (s > Math.min(X1 - X0, Y1 - Y0)) H.push({ uroven: 'chyba', pole: 'plochy.velikost', text: `Plocha ${fmt(s)} mm je větší než tisková plocha bez okraje.` });
      if (s < 15) H.push({ uroven: 'info', pole: 'plochy.velikost', text: `Plocha ${fmt(s)} mm je malá – vzhled první vrstvy se na ní posuzuje hůř (doporučeno 20–40 mm).` });
      if (q.dute && q.ram * 2 >= s - 0.4) H.push({ uroven: 'varovani', pole: 'plochy.ram', text: 'Rámeček je tak široký, že dutina zmizí – plocha bude plná.' });
      if (q.sloupcu * q.radku === 1 && q.rozlozeni === 'mrizka') H.push({ uroven: 'info', pole: 'plochy.sloupcu', text: 'Jedna plocha uprostřed: dobrá na ladění Z offsetu za tisku, náklon podložky ale neukáže.' });
    } else if (p.druh === 'obrys') {
      const q = p.obrys;
      if (q.pocet > 1 && q.rozestup < w) H.push({ uroven: 'varovani', pole: 'obrys.rozestup', text: `Mezera mezi rámy ${fmt(q.rozestup)} mm je užší než čára – rámy se mohou slít.` });
      if (q.rohy && 2 * q.velikostRohu > Math.min(X1 - X0, Y1 - Y0)) H.push({ uroven: 'chyba', pole: 'obrys.velikostRohu', text: 'Rohové čtverce se na podložce překrývají.' });
    } else if (p.druh === 'had') {
      const q = p.had;
      if (q.rozestup < 2 * w) H.push({ uroven: q.rozestup - w < w / 2 ? 'chyba' : 'varovani', pole: 'had.rozestup', text: `Rozestup ${fmt(q.rozestup)} mm proti čáře ${fmt(w)} mm: mezera ${fmt(Math.max(0, q.rozestup - w), 2)} mm – čáry se slijí do plochy.`, oprava: { text: `rozestup ${fmt(3 * w)} mm`, pole: 'had.rozestup', hodnota: Math.round(3 * w * 10) / 10 } });
      if (q.pokryti === 'stred' && (q.sirka > X1 - X0 + 1e-6 || q.hloubka > Y1 - Y0 + 1e-6)) H.push({ uroven: 'varovani', pole: 'had.sirka', text: `Plocha hada ${fmt(q.sirka)} × ${fmt(q.hloubka)} mm je větší než tisková plocha bez okraje – přepněte na „celá podložka“.`, oprava: { text: 'celá podložka', pole: 'had.pokryti', hodnota: 'cela' } });
    } else if (p.druh === 'terc') {
      const q = p.terc, pul = Math.min(X1 - X0, Y1 - Y0) / 2, krok = pul / q.pocet;
      if (krok - w < w) H.push({ uroven: krok - w < w / 2 ? 'chyba' : 'varovani', pole: 'terc.pocet', text: `${q.pocet} kruhů na ${fmt(pul)} mm: mezera ${fmt(Math.max(0, krok - w), 1)} mm je užší než čára.`, oprava: { text: `${Math.max(1, Math.floor(pul / (3 * w)))} kruhů`, pole: 'terc.pocet', hodnota: Math.max(1, Math.floor(pul / (3 * w))) } });
    } else if (p.druh === 'mrizka') {
      const q = p.mrizka, u = q.uzly ? q.velikostUzlu : w;
      const krok = Math.min((X1 - X0 - u) / (q.sloupcu - 1), (Y1 - Y0 - u) / (q.radku - 1));
      if (krok < u + 2 * w) H.push({ uroven: 'chyba', pole: q.uzly ? 'mrizka.velikostUzlu' : 'mrizka.sloupcu', text: `Rozestup čar ${fmt(krok)} mm je na ${q.uzly ? 'uzly ' + fmt(u) + ' mm' : 'tuto čáru'} příliš malý.` });
    }
    if (p.druh === 'plochy' && p.plochy.popisky && (p.plochy.dute || p.plochy.velikost < 16 || !PISMO)) H.push({ uroven: 'info', pole: 'plochy.popisky', text: p.plochy.dute ? 'Duté plochy popisky nemají (rámeček je úzký).' : 'Popisky se vejdou až do ploch 16 mm.' });
    // šrouby
    if (p.srouby.rozlozeni !== 'zadne') {
      const S = srouby(p);
      if (S.some(s => Math.abs(s.x) > p.podlozka.sirka / 2 + 60 || Math.abs(s.y) > p.podlozka.hloubka / 2 + 60)) H.push({ uroven: 'varovani', pole: 'srouby.odsazX', text: 'Šrouby leží přes 60 mm za tiskovou plochou – ověřte odsazení (záporné = mimo plochu).' });
    }
    return H;
  }

  /* ---------------- stavba přes manifold ---------------- */
  const segmenty = r => Math.max(32, Math.min(360, Math.ceil(2 * Math.PI * r / 0.6 / 4) * 4));
  /** 2D průřez skupiny (prvky − díry) jako CrossSection; k = evidence k uvolnění. */
  function prurez(w, g, k) {
    const CS = w.CrossSection;
    const cs = e => {
      if (e.t === 'obd') return k(k(CS.square([e.x1 - e.x0, e.y1 - e.y0])).translate([e.x0, e.y0]));
      if (e.t === 'kruh') return k(k(CS.circle(e.r, segmenty(e.r))).translate([e.x, e.y]));
      if (e.t === 'ram') {
        const v = cs({ t: 'obd', x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1 });
        if (e.x1 - e.x0 <= 2 * e.w || e.y1 - e.y0 <= 2 * e.w) return v;
        return k(v.subtract(cs({ t: 'obd', x0: e.x0 + e.w, y0: e.y0 + e.w, x1: e.x1 - e.w, y1: e.y1 - e.w })));
      }
      if (e.t === 'prsten') {
        const v = cs({ t: 'kruh', x: e.x, y: e.y, r: e.r });
        if (e.r - e.w <= 0.05) return v;
        return k(v.subtract(k(k(CS.circle(e.r - e.w, segmenty(e.r))).translate([e.x, e.y]))));
      }
      if (e.t === 'cara') {
        const dx = e.x1 - e.x0, dy = e.y1 - e.y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * e.w / 2, ny = dx / l * e.w / 2;
        const c = k(new CS([[[e.x0 + nx, e.y0 + ny], [e.x0 - nx, e.y0 - ny], [e.x1 - nx, e.y1 - ny], [e.x1 + nx, e.y1 + ny]]], 'NonZero'));
        if (!e.kulate) return c;   // písmo: kulaté konce, aby se tahy spojily
        return k(CS.union([c, k(k(CS.circle(e.w / 2, 16)).translate([e.x0, e.y0])), k(k(CS.circle(e.w / 2, 16)).translate([e.x1, e.y1]))]));
      }
      if (e.t === 'poly') return k(new CS([e.body], 'NonZero'));
      throw new Error('neznámý prvek ' + e.t);
    };
    let s = k(CS.union(g.prvky.map(cs)));
    if (g.diry.length) s = k(s.subtract(k(CS.union(g.diry.map(cs)))));
    return s;
  }
  /** → {dily: [{jmeno, nazev, poz, idx, objem, plocha, barva}], cas} */
  function postav(w, p) {
    const t0 = Date.now(), R = rozvrh(p), { CrossSection: CS } = w;
    const smaz = [], k = x => { smaz.push(x); return x; };
    try {
      const dily = [];
      for (const g of R.skupiny) {
        if (!g.prvky.length) continue;
        const m = k(prurez(w, g, k).extrude(R.H));
        dily.push(sit(m, g.jmeno, g.nazev, '#4F86D9', k));
      }
      return { dily, cas: Date.now() - t0, rozvrh: R };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }
  /** Manifold → síť {poz, idx}: sloučí vrcholy shodné ve float32, vypustí trojúhelníky zúžené na úsečku. */
  function sit(m0, jmeno, nazev, barva, k) {
    const m = k(m0.simplify(1e-4));
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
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
    if (!tesna(poz, ix)) {
      // svaření spojilo dotýkající se rohy (úhlopříčka přes roh vnitřního rámu) – raději síť přesně z manifoldu
      poz = new Float32Array(vp.length / np * 3);
      for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
      ix = new Uint32Array(tv);
    }
    return { jmeno, nazev, poz, idx: ix, objem: m.volume(), barva, otocit: false };
  }
  /** Každá orientovaná hrana právě jednou a s protějškem. */
  function tesna(poz, idx) {
    const nV = poz.length / 3, h = new Map();
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = idx[t + k], b = idx[t + (k + 1) % 3], kl = a * nV + b;
      if (h.has(kl)) return false;
      h.set(kl, 1);
    }
    for (const kl of h.keys()) { const a = Math.floor(kl / nV), b = kl - a * nV; if (!h.has(b * nV + a)) return false; }
    return true;
  }

  /* ---------------- odhad tisku ---------------- */
  /** Plocha průmětu (mm²) = objem / výška; délka čar při šířce extruze ~1,125 × tryska; čas při rychlosti první vrstvy. */
  function odhad(p, dily) {
    const H = vyska(p), V = dily.reduce((s, d) => s + d.objem, 0), A = V / H;
    const ew = 1.125 * p.vrstva.tryska, delka = A / ew * p.vrstva.pocet;   // mm dráhy
    const sekund = delka / p.tisk.rychlost + dily.length * 1.5 + p.vrstva.pocet * 4;
    const mat = MATERIALY[p.tisk.material];
    return { objem: V, plocha: A, delka, minut: sekund / 60, g: V / 1000 * mat.hustota, metru: V / (Math.PI * 0.875 * 0.875) / 1000 };
  }

  /* ---------------- vyhodnocení měření ---------------- */
  /** Odchylka místa z měření: tloušťka (mm) má přednost před hodnocením okem. + = tryska byla v tom místě příliš vysoko. */
  /** „0,21 0,22; 0,2“ → [0.21, 0.22, 0.2]; „0,21“ i „0.21“ = jedna hodnota. Neplatný text → null. */
  function hodnoty(text, max = 20) {
    const t = String(text == null ? '' : text).trim();
    if (!t) return [];
    const casti = t.split(/[\s;]+|,\s+|\/+/).filter(Boolean).map(G.ctiCislo);
    return casti.length && casti.every(x => Number.isFinite(x) && x > 0 && x < max) ? casti : null;
  }
  /** Odchylka místa (+ = tryska tam byla výš, než má). */
  function odchylka(p, z) {
    if (!z) return null;
    const h = hodnoty(z.t);
    if (h && h.length) {
      const t = h.reduce((a, b) => a + b, 0) / h.length;
      return { d: t - vyska(p), zdroj: 'mereni', t, hodnot: h.length, rozptylMista: Math.max(...h) - Math.min(...h) };
    }
    if (z.oko !== null && z.oko !== undefined && OKO[z.oko]) return { d: OKO[z.oko][1], zdroj: 'oko' };
    return null;
  }
  /** → {body, n, prumer, rovina: {a,b,c,xs,ys}|null, naklonX, naklonY, rozptyl, zoffset, srouby: [...], hlaseni: [{uroven, text}]} */
  function vyhodnot(p) {
    const R = rozvrh(p), tol = p.vyhodnoceni.tolerance;
    const podleId = new Map(p.mereni.map(m => [m.id, m]));
    const body = [];
    for (const m of R.mista) { const o = odchylka(p, podleId.get(m.id)); if (o) body.push(Object.assign({ id: m.id, x: m.x, y: m.y }, o)); }
    const out = { body, n: body.length, prumer: null, rovina: null, naklonX: null, naklonY: null, rozptyl: null, zoffset: null, srouby: [], hlaseni: [] };
    if (!body.length) { out.hlaseni.push({ uroven: 'info', text: 'Zadejte změřenou tloušťku ploch (posuvkou nebo mikrometrem) nebo je ohodnoťte okem.' }); return out; }
    const n = body.length, xs = body.reduce((s, b) => s + b.x, 0) / n, ys = body.reduce((s, b) => s + b.y, 0) / n;
    const a = body.reduce((s, b) => s + b.d, 0) / n;
    out.prumer = a;
    let Sxx = 0, Sxy = 0, Syy = 0, Sxd = 0, Syd = 0;
    for (const b of body) { const x = b.x - xs, y = b.y - ys, d = b.d - a; Sxx += x * x; Sxy += x * y; Syy += y * y; Sxd += x * d; Syd += y * d; }
    const det = Sxx * Syy - Sxy * Sxy, meritko = (Sxx + Syy) * (Sxx + Syy);
    let bx = 0, cy = 0;
    if (n >= 3 && det > 1e-6 * meritko && det > 1e-9) {
      bx = (Sxd * Syy - Syd * Sxy) / det; cy = (Syd * Sxx - Sxd * Sxy) / det;
      out.rovina = { a, b: bx, c: cy, xs, ys };
    } else if (n >= 2 && (Sxx + Syy) > 1e-9) {
      // body v přímce: náklon jen podél ní
      const L = Sxx + Syy, ux = Math.sqrt(Sxx / L) * (Sxy < 0 ? -1 : 1), uy = Math.sqrt(Syy / L);
      const sl = (Sxd * ux + Syd * uy) / L;
      bx = sl * ux; cy = sl * uy;
      out.rovina = { a, b: bx, c: cy, xs, ys, primka: true };
    }
    const rov = (x, y) => a + bx * (x - xs) + cy * (y - ys);
    for (const b of body) { b.zbytek = b.d - rov(b.x, b.y); b.ok = Math.abs(b.d) <= tol; }
    const plnaRovina = !!(out.rovina && !out.rovina.primka);
    if (plnaRovina) {
      out.rozptyl = Math.max(...body.map(b => b.zbytek)) - Math.min(...body.map(b => b.zbytek));
      out.naklonX = bx * p.podlozka.sirka; out.naklonY = cy * p.podlozka.hloubka;
    }
    const rozsah = Math.max(...body.map(b => b.d)) - Math.min(...body.map(b => b.d));
    const sroubyMa = p.srouby.rozlozeni !== 'zadne';
    // šrouby jdou spočítat jen z roviny; jinak se průměr převede na Z offset i v režimu „šrouby“
    const doZ = !sroubyMa || p.vyhodnoceni.rezim === 'zoffset' || !plnaRovina;
    out.sroubyNelze = sroubyMa && p.vyhodnoceni.rezim === 'srouby' && !plnaRovina;
    out.zoffset = doZ ? -a : 0;
    if (sroubyMa && plnaRovina) {
      for (const s of srouby(p)) {
        const zved = rov(s.x, s.y) - (doZ ? a : 0);   // o kolik zvednout podložku u šroubu (mm)
        const otacek = zved / p.srouby.stoupani;
        const nahoru = zved > 0;
        const akce = Math.abs(zved) < tol / 2 ? 'nechat' : (nahoru === (p.srouby.smer === 'povolit') ? 'povolit' : 'utáhnout');
        out.srouby.push(Object.assign({}, s, { zved, otacek, uhel: Math.abs(otacek) * 360, akce }));
      }
    }
    // doporučení
    const H = out.hlaseni, mm = x => fmt(x, 2) + ' mm';
    if (Math.abs(a) <= tol) H.push({ uroven: 'ok', text: `Průměrná výška trysky sedí (odchylka ${a >= 0 ? '+' : ''}${mm(a)}, tolerance ±${mm(tol)}).` });
    const urZ = Math.abs(a) > tol ? 'varovani' : 'info', POZN_Z = 'Záporná změna = blíž: platí pro Live Z (Prusa), babystep a M851 Z (Marlin), SET_GCODE_OFFSET Z_ADJUST (Klipper) i Z offset ve sliceru (Orca, Cura).';
    if (doZ && Math.abs(a) > tol / 2 && a > 0) H.push({ uroven: urZ, text: `Z offset změňte o −${mm(a)} – tryska blíž k podložce (byla vysoko, čáry se nepřimáčkly).` }, { uroven: 'info', text: POZN_Z });
    if (doZ && Math.abs(a) > tol / 2 && a < 0) H.push({ uroven: urZ, text: `Z offset změňte o +${mm(-a)} – tryska dál od podložky (byla nízko, materiál se roztlačil).` }, { uroven: 'info', text: POZN_Z });
    if (out.sroubyNelze) H.push({ uroven: 'info', text: 'Na úpravu šroubů jsou potřeba aspoň 3 změřená místa mimo jednu přímku – průměrná odchylka se proto převádí na Z offset.' });
    if (!doZ && Math.abs(a) > tol / 2) H.push({ uroven: 'info', text: `Průměrná odchylka ${a > 0 ? '+' : '−'}${mm(Math.abs(a))} se srovná šrouby (Z offset beze změny).` });
    if (out.rovina && n >= 3 && !out.rovina.primka) {
      const nkl = Math.max(Math.abs(out.naklonX), Math.abs(out.naklonY));
      if (nkl > tol) {
        H.push({ uroven: 'varovani', text: `Podložka je nakloněná: zleva doprava ${znamenko(out.naklonX)} mm, zepředu dozadu ${znamenko(out.naklonY)} mm (+ = tryska tam výš).` });
        H.push({ uroven: 'info', text: sroubyMa ? 'Upravte šrouby podle tabulky.' : 'Bez rovnacích šroubů: spusťte znovu síťové vyrovnání (mesh) za tepla, případně srovnejte osu X (gantry).' });
      }
      else H.push({ uroven: 'ok', text: `Náklon podložky v toleranci (do ${mm(nkl)} na celou délku).` });
    } else if (n >= 2 && out.rovina && out.rovina.primka) H.push({ uroven: 'info', text: 'Změřená místa leží v jedné přímce – náklon jde určit jen podél ní. Změřte i místa mimo ni.' });
    else if (n < 3) H.push({ uroven: 'info', text: 'Na náklon podložky jsou potřeba aspoň 3 místa, která neleží v přímce.' });
    if (n >= 4 && out.rozptyl > Math.max(0.08, 2 * tol)) H.push({ uroven: 'varovani', text: `Po odečtení náklonu zbývá nerovnost ${mm(out.rozptyl)} – podložka je prohnutá nebo zvlněná. Šrouby to nespraví: zapněte síťové vyrovnání (mesh) a měřte za tepla, zkontrolujte desku (sklo, PEI plát) a pevnost šroubů.` });
    if (body.some(b => b.zdroj === 'oko')) H.push({ uroven: 'info', text: 'Hodnocení okem počítá se stupněm 0,05 mm – po úpravě vytiskněte test znovu a dolaďte.' });
    if (rozsah > 0.3) H.push({ uroven: 'varovani', text: `Rozdíl mezi místy ${mm(rozsah)} je velký – zkontrolujte, že jste měřili jen tloušťku plochy (bez odstávajících okrajů) a ve stejných jednotkách.` });
    const nerovne = body.filter(b => b.rozptylMista > Math.max(0.04, tol));
    if (nerovne.length) H.push({ uroven: 'info', text: `Hodnoty v jednom místě se liší (${nerovne.map(b => `${b.id} o ${mm(b.rozptylMista)}`).join(', ')}) – plocha je klínovitá nebo se měřilo na okraji; počítá se s průměrem.` });
    // měření zapsaná pro jiné rozvržení (stejná jména míst, jiná poloha)
    if (p.mereni.length && p.mereniRozvrh && p.mereniRozvrh !== podpisRozvrhu(R)) H.push({ uroven: 'varovani', text: 'Měření byla zapsána pro jiné rozvržení testu (jiný druh, rozměr nebo počet ploch) – místa se stejným jménem teď leží jinde. Smažte je, nebo vraťte původní nastavení.' });
    return out;
  }
  /** Sloní noha z naměřené vnější šířky plochy (X / Y, i víc hodnot): přesah na stranu a doporučená kompenzace. */
  function sloniNoha(p) {
    if (p.druh !== 'plochy') return null;
    const s = p.plochy.velikost, out = { jmenovita: s, osy: [] };
    for (const k of ['x', 'y']) {
      const h = hodnoty(p.rozmer[k], 2000);
      if (!h || !h.length) continue;
      const m = h.reduce((a, b) => a + b, 0) / h.length;
      out.osy.push({ osa: k.toUpperCase(), namereno: m, rozdil: m - s, naStranu: (m - s) / 2 });
    }
    if (!out.osy.length) return out;
    const ns = out.osy.reduce((a, o) => a + o.naStranu, 0) / out.osy.length;
    out.naStranu = ns;
    out.kompenzace = Math.max(0, Math.round(ns * 100) / 100);
    out.text = ns > 0.05 ? `První vrstva přetéká o ${fmt(ns, 2)} mm na stranu (sloní noha) – nastavte kompenzaci sloní nohy (Elephant foot compensation) ${fmt(out.kompenzace, 2)} mm, případně trysku trochu zvedněte nebo snižte teplotu podložky.`
      : ns < -0.1 ? `Plocha je o ${fmt(-2 * ns, 2)} mm menší, než má být – první vrstva je podextrudovaná nebo tryska vysoko (čáry se nespojily až k okraji).`
        : 'Rozměr první vrstvy sedí – kompenzace sloní nohy není potřeba.';
    return out;
  }
  /** Uloží aktuální kolo měření (souhrn + kopie měření) do historie. */
  function ulozKolo(p, datum, poznamka = '') {
    const q = G.kopie(p), v = vyhodnot(p);
    q.kola.push({ datum, poznamka, n: v.n, prumer: v.prumer, naklon: v.naklonX === null ? null : Math.hypot(v.naklonX, v.naklonY), rozptyl: v.rozptyl, zoffset: v.zoffset, mereni: G.kopie(p.mereni), rozvrh: p.mereniRozvrh });
    return normalizuj(q).p;
  }
  /** Krátký otisk polohy měřicích míst (FNV-1a) – pozná měření z jiného rozvržení. */
  function podpisRozvrhu(R) {
    const t = R.mista.map(m => `${m.id}:${Math.round(m.x)},${Math.round(m.y)}:0`).join(';') + '|' + R.H.toFixed(3);
    let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(36);
  }
  /** Zapíše měření jednoho místa (t = text tloušťky, oko = -2..2 | null); prázdné místo z pole zmizí. */
  function zapisMereni(p, id, pole, hodnota) {
    const q = G.kopie(p);
    let m = q.mereni.find(x => x.id === id);
    if (!m) { m = { id, t: '', oko: null }; q.mereni.push(m); }
    m[pole] = hodnota;
    q.mereniRozvrh = podpisRozvrhu(rozvrh(q));
    return normalizuj(q).p;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const d = NAZVY.druh[p.druh];
    const det = p.druh === 'plochy' ? (p.plochy.rozlozeni === 'rohy' ? '5 ploch' : `${p.plochy.sloupcu} × ${p.plochy.radku} ploch ${fmt(p.plochy.velikost)} mm`) : p.druh === 'terc' ? `${p.terc.pocet} ${p.terc.tvar === 'kruh' ? 'kruhů' : 'rámů'}` : p.druh === 'mrizka' ? `${p.mrizka.sloupcu} × ${p.mrizka.radku}` : p.druh === 'had' ? `po ${fmt(p.had.rozestup)} mm` : `${p.obrys.pocet}× rám`;
    return `${d} · ${det} · podložka ${fmt(p.podlozka.sirka)} × ${fmt(p.podlozka.hloubka)} · vrstva ${fmt(p.vrstva.prvni, 2)} mm`;
  }
  const ulozProjekt = p => G.projektJson('prvni_vrstva', p);
  const nactiProjekt = t => G.nactiProjektJson(t, 'prvni_vrstva', normalizuj, 'Kalibrace první vrstvy');

  const API = {
    TISKARNY, TISKARNY_DATUM, MATERIALY, NAZVY, OKO, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    hodnoty, sloniNoha, ulozKolo, cistiMereni, znamenko,
    normalizuj, nastavTiskarnu, predvolba, prurez, podpisRozvrhu, prepniDruh, tiskarna, vyska, rozvrh, srouby, kontroly, postav, odhad,
    odchylka, vyhodnot, zapisMereni, popis, ulozProjekt, nactiProjekt, segmenty, fmt,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.PRVV = API;
})();
