/* Mýdla a svíčky – výpočetní jádro bez DOM (jde `require` v node).
   Zásady výpočtu louhu:
   · počítá se v látkovém množství: každý tuk potřebuje g · SV / 1000 / M(KOH) molů hydroxidu, stejně pro NaOH i KOH;
     teprve nakonec se moly převedou na gramy použitého hydroxidu a vydělí čistotou,
   · výchozí základ je NEJNIŽŠÍ zveřejněné číslo zmýdelnění každého tuku (louhu nikdy není víc, než tuk jistě spotřebuje),
   · dávka louhu se zaokrouhluje DOLŮ na dílek váhy, voda nahoru,
   · kontrola nepočítá s ideálem, ale s nejhorším případem: nejnižší čísla zmýdelnění, čistší hydroxid, než stojí na etiketě,
     a chyba váhy o jeden dílek proti nám u louhu i u každého tuku. Když v něm vyjde přetučnění pod nulou, je recept zablokovaný,
   · zásobní roztok se váží v gramech; jeho koncentrace je hmotnostní podíl čistého hydroxidu. Kontrola počítá i s tím, že roztok vyšel
     silnější (čistší hydroxid, 1 % na odpar a vážení při míchání). Voda z roztoku se odečte od vody receptu,
   · várka dělená na díly s vlastním louhem = každý díl je samostatný recept a projde celou kontrolou; součet je jen součet dílů.
   Jednotky: g, ml, mm, °C, mg KOH/g. */
(function () {
  'use strict';
  const D = typeof module !== 'undefined' ? require('./data.js') : window.MydlaData;
  const M_NAOH = 39.997, M_KOH = 56.1056;                       // g/mol
  /** Vyhledávací tabulka bez zděděných klíčů: „constructor“ z odkazu nebo souboru v ní nesmí nic najít. */
  const tabulka = (o) => Object.assign(Object.create(null), o);
  const JEDNOTKY = tabulka({ g: 1, dkg: 10, kg: 1000, oz: 28.349523125, lb: 453.59237 });
  /* hustota roztoku při 20 °C: [hmotnostní %, g/cm³] – NaOH CHEMLIN, KOH Steffen's Chemistry Pages */
  const RO_NA = [[0, 0.998], [8, 1.0869], [16, 1.1751], [20, 1.2191], [24, 1.2629], [28, 1.3064], [32, 1.349], [36, 1.39], [40, 1.43], [44, 1.4685], [50, 1.5253]];
  const RO_K = [[0, 0.998], [11.03, 1.1], [20.37, 1.19], [30, 1.288], [40, 1.396], [50, 1.511]];
  const RO_TUK = 0.92, RO_VUNE = 0.95;
  const MEZE = { konc: { stop: 50, pozor: 40, ridky: 25 }, sap: 270, cistK: 85, dzban: { stop: 80, pozor: 60 }, hrnecCP: { stop: 90, pozor: 75 }, hrnecHP: { stop: 80, pozor: 50 },
    vuneBezListu: { pozor: 3, stop: 5 }, ohrev: { stop: 130, pozor: 100 } };
  const ROZTOK_REZERVA = 1.01;                                  // odpar a vážení při míchání zásobního roztoku, hlídá ho i zasobni()
  const BARVY = ['#e8d9b5', '#8fae7e', '#b98a5e', '#8c9ec4', '#c9857f', '#6f6a64'];
  const NADOBY = { pp: 'plast odolný louhu (PP 5, HDPE 2)', nerez: 'nerez', sklo: 'sklo', smalt: 'neporušený smalt', hlinik: 'hliník, litina nebo pozink' };
  const VLASTNOSTI = [['tvrdost', 'Tvrdost', 29, 54], ['cisteni', 'Čisticí síla', 12, 22], ['pece', 'Péče o pleť', 44, 69], ['bubliny', 'Bublinky', 14, 46], ['krem', 'Krémová pěna', 16, 48], ['jod', 'Jódové číslo', 41, 70], ['ins', 'INS', 136, 165]];

  const TUK = tabulka(Object.fromEntries(D.TUKY.map((t) => [t.id, t])));
  const LATKA = tabulka(Object.fromEntries(D.LATKY.map((t) => [t.id, t])));
  const VOSK = tabulka(Object.fromEntries(D.VOSKY.map((t) => [t.id, t])));
  const kopie = (o) => JSON.parse(JSON.stringify(o));
  const cis = (v, vych, a, b) => { v = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v; return typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : vych; };
  const zMoznosti = (v, m, vych) => (m.includes(v) ? v : vych);
  const desCarka = () => !(typeof document !== 'undefined' && document.documentElement.lang === 'en');
  /** Číslo do textu: nejvýš des desetinných míst, v češtině s čárkou a skutečným minusem. */
  const fmt = (x, des) => { if (!isFinite(x)) return '–'; const s = String(+(+x).toFixed(des == null ? 1 : des)).replace('-', '−'); return desCarka() ? s.replace('.', ',') : s; };
  const text = (v, max) => String(v == null ? '' : v).slice(0, max || 80);

  /* ================================================== výchozí hodnoty a normalizace ================================================== */
  const MYDLO0 = {
    nazev: 'Mýdlo pro celou rodinu',
    tuky: [{ id: 'oliva', g: 400 }, { id: 'kokos', g: 200 }, { id: 'sadlo', g: 150 }, { id: 'ricin', g: 50 }],
    louh: 'na', podilK: 10, cistNa: 99, cistK: 90, sf: 5, zaklad: 'min',
    rezim: 'pocitat', zadNa: 0, zadK: 0,
    voda: { typ: 'konc', konc: 33, pomer: 2, proc: 33, g: 250 },
    vaha: 1, postup: 'CP',
    dzban: { ml: 1000, mat: 'pp' }, hrnec: { ml: 3000, mat: 'nerez' },
    vune: { typ: 'zadna', nazev: '', proc: 2, limit: 0, latka: 'citral', obsah: 100 },
    kys: { typ: 'zadna', proc: 1 }, prisady: [], cukr: false,
    forma: { tvar: 'kvadr', a: 250, b: 70, h: 65, d: 70, ks: 1, ml: 100, plneni: 100, platek: 25 },
    reden: 30,
    zasoba: { typ: 'ne', na: 50, k: 50 },
    faze: { typ: 'ne', vzor: 'vrstvy', casti: [] },
  };
  const SVICKA0 = {
    nazev: 'Svíčka ve skle', typ: 'nadoba', tvar: 'valec', d: 70, h: 80, a: 60, b: 60, ml: 200, ks: 4,
    vosk: 'soja', vl: { ro: 0.9, tani: 55, vzpl: 200, vuneMax: 6, tVune: 75, tLiti: 65 }, stearin: 0,
    vune: { nazev: '', proc: 6, max: 0, vzpl: 0 }, barvivo: 0, ztraty: 3,
    tOhrev: 85, ohrev: 'lazen', hrnec: 2000, nadobaMat: 'sklo', ozdoby: 'zadne',
    vrstvy: { typ: 'ne', casti: [] },
  };
  const ZASOBNI0 = { louh: 'na', konc: 50, g: 1000, cist: 99, vaha: 1, ml: 2000, mat: 'pp' };
  const barva = (b, i) => (/^#[0-9a-f]{6}$/i.test(b) ? b : BARVY[i % BARVY.length]);

  function normMydlo(o) {
    o = o && typeof o === 'object' ? o : {};
    const z = MYDLO0, r = {}, v = o.voda || {}, vu = o.vune || {}, f = o.forma || {}, k = o.kys || {}, dz = o.dzban || {}, hr = o.hrnec || {};
    r.nazev = text(o.nazev == null ? z.nazev : o.nazev, 60);
    r.tuky = (Array.isArray(o.tuky) ? o.tuky : z.tuky).slice(0, 30).map((t) => {
      t = t || {};
      const q = { id: t.id === 'vl' || TUK[t.id] ? t.id : 'vl', g: cis(t.g, 0, 0, 200000) };
      if (q.id === 'vl') { q.n = text(t.n || 'Vlastní tuk', 50); const a = cis(t.lo, 0, 0, 400), b = cis(t.hi, a, 0, 400); q.lo = Math.min(a, b); q.hi = Math.max(a, b); }
      else if (t.vl != null && t.vl !== '') { const s = cis(t.vl, NaN, 0, 400); if (s > 0) q.vl = s; }
      return q;
    });
    r.louh = zMoznosti(o.louh, ['na', 'k', 'smes'], 'na'); r.podilK = cis(o.podilK, 10, 1, 99);
    r.cistNa = cis(o.cistNa, z.cistNa, 50, 100); r.cistK = cis(o.cistK, z.cistK, 50, 100);
    r.sf = cis(o.sf, z.sf, -50, 40); r.zaklad = zMoznosti(o.zaklad, ['min', 'typ'], 'min');
    r.rezim = zMoznosti(o.rezim, ['pocitat', 'zadany'], 'pocitat'); r.zadNa = cis(o.zadNa, 0, 0, 100000); r.zadK = cis(o.zadK, 0, 0, 100000);
    r.voda = { typ: zMoznosti(v.typ, ['konc', 'pomer', 'proc', 'g'], 'konc'), konc: cis(v.konc, 33, 5, 80), pomer: cis(v.pomer, 2, 0.1, 10), proc: cis(v.proc, 33, 1, 150), g: cis(v.g, 250, 0, 200000) };
    r.vaha = zMoznosti(+o.vaha, [0.01, 0.1, 1, 2, 5], 1); r.postup = zMoznosti(o.postup, ['CP', 'HP'], 'CP');
    r.dzban = { ml: cis(dz.ml, 1000, 50, 100000), mat: zMoznosti(dz.mat, Object.keys(NADOBY), 'pp') };
    r.hrnec = { ml: cis(hr.ml, 3000, 100, 300000), mat: zMoznosti(hr.mat, Object.keys(NADOBY), 'nerez') };
    r.vune = { typ: zMoznosti(vu.typ, ['zadna', 'cert', 'latka', 'nevim'], 'zadna'), nazev: text(vu.nazev, 60), proc: cis(vu.proc, 2, 0, 30), limit: cis(vu.limit, 0, 0, 100), latka: LATKA[vu.latka] ? vu.latka : 'citral', obsah: cis(vu.obsah, 100, 0.0001, 100) };
    r.kys = { typ: zMoznosti(k.typ, ['zadna', 'mono', 'bezv'], 'zadna'), proc: cis(k.proc, 1, 0, 5) };
    r.prisady = (Array.isArray(o.prisady) ? o.prisady : []).slice(0, 12).map((p) => ({ n: text(p && p.n, 50), g: cis(p && p.g, 0, 0, 50000) }));
    r.cukr = !!o.cukr;
    r.forma = { tvar: zMoznosti(f.tvar, ['kvadr', 'valec', 'pulvalec', 'ml'], 'kvadr'), a: cis(f.a, 250, 5, 3000), b: cis(f.b, 70, 5, 3000), h: cis(f.h, 65, 5, 1000), d: cis(f.d, 70, 5, 1000), ks: Math.round(cis(f.ks, 1, 1, 500)), ml: cis(f.ml, 100, 1, 100000), plneni: cis(f.plneni, 100, 10, 120), platek: cis(f.platek, 25, 5, 500) };
    r.reden = cis(o.reden, 30, 5, 60);
    const zs = o.zasoba || {}, fz = o.faze || {};
    r.zasoba = { typ: zMoznosti(zs.typ, ['ne', 'ano'], 'ne'), na: cis(zs.na, 50, 5, 80), k: cis(zs.k, 50, 5, 80) };
    r.faze = { typ: zMoznosti(fz.typ, ['ne', 'stopa', 'zvlast'], 'ne'), vzor: zMoznosti(fz.vzor, ['vrstvy', 'mramor'], 'vrstvy'),
      casti: (Array.isArray(fz.casti) ? fz.casti : []).slice(0, 6).map((c, i) => { c = c || {}; return { n: text(c.n, 40), dil: cis(c.dil, 1, 0.1, 100), barva: barva(c.barva, i), pigN: text(c.pigN, 50), pig: cis(c.pig, 0, 0, 5000), vune: cis(c.vune, null, 0, 30) }; }) };
    if (r.faze.typ !== 'ne') while (r.faze.casti.length < 2) r.faze.casti.push({ n: '', dil: 1, barva: BARVY[r.faze.casti.length], pigN: '', pig: 0, vune: null });
    return r;
  }
  function normSvicka(o) {
    o = o && typeof o === 'object' ? o : {};
    const z = SVICKA0, vu = o.vune || {}, w = o.vl || {};
    return {
      nazev: text(o.nazev == null ? z.nazev : o.nazev, 60), typ: zMoznosti(o.typ, ['nadoba', 'forma'], 'nadoba'), tvar: zMoznosti(o.tvar, ['valec', 'kvadr', 'kuzel', 'koule', 'ml'], 'valec'),
      d: cis(o.d, 70, 5, 500), h: cis(o.h, 80, 5, 1000), a: cis(o.a, 60, 5, 500), b: cis(o.b, 60, 5, 500), ml: cis(o.ml, 200, 1, 50000), ks: Math.round(cis(o.ks, 4, 1, 500)),
      vosk: VOSK[o.vosk] ? o.vosk : 'soja', vl: { ro: cis(w.ro, 0.9, 0.6, 1.3), tani: cis(w.tani, 55, 20, 120), vzpl: cis(w.vzpl, 200, 60, 400), vuneMax: cis(w.vuneMax, 6, 0, 30), tVune: cis(w.tVune, 75, 30, 130), tLiti: cis(w.tLiti, 65, 30, 130) },
      stearin: cis(o.stearin, 0, 0, 50), vune: { nazev: text(vu.nazev, 60), proc: cis(vu.proc, 0, 0, 40), max: cis(vu.max, 0, 0, 40), vzpl: cis(vu.vzpl, 0, 0, 300) }, barvivo: cis(o.barvivo, 0, 0, 5), ztraty: cis(o.ztraty, 3, 0, 50),
      tOhrev: cis(o.tOhrev, 85, 30, 300), ohrev: zMoznosti(o.ohrev, ['lazen', 'tavic', 'plotna'], 'lazen'), hrnec: cis(o.hrnec, 2000, 50, 100000),
      nadobaMat: zMoznosti(o.nadobaMat, ['sklo', 'plech', 'keramika', 'jineSklo', 'plast', 'drevo'], 'sklo'), ozdoby: zMoznosti(o.ozdoby, ['zadne', 'horlave'], 'zadne'),
      vrstvy: normVrstvy(o.vrstvy),
    };
  }
  /** Vrstvy svíčky odspodu hotové svíčky; dil = poměr výšek. */
  function normVrstvy(v) {
    v = v || {}; const typ = zMoznosti(v.typ, ['ne', 'ano'], 'ne'), casti = (Array.isArray(v.casti) ? v.casti : []).slice(0, 8).map((c, i) => { c = c || {}; return { n: text(c.n, 40), dil: cis(c.dil, 1, 0.1, 100), barva: barva(c.barva, i), barvivo: cis(c.barvivo, 0, 0, 5), vune: cis(c.vune, null, 0, 40) }; });
    if (typ === 'ano') while (casti.length < 2) casti.push({ n: '', dil: 1, barva: BARVY[casti.length], barvivo: 0, vune: null });
    return { typ, casti };
  }

  /* ================================================== pomocné výpočty ================================================== */
  function hustota(tab, c) {
    if (c <= tab[0][0]) return tab[0][1];
    for (let i = 1; i < tab.length; i++) if (c <= tab[i][0]) { const [x0, y0] = tab[i - 1], [x1, y1] = tab[i]; return y0 + (y1 - y0) * (c - x0) / (x1 - x0); }
    return tab[tab.length - 1][1];
  }
  const dolu = (x, d) => Math.floor(x / d + 1e-9) * d, nahoru = (x, d) => Math.ceil(x / d - 1e-9) * d, blizko = (x, d) => Math.round(x / d) * d;
  /** Rozsah a běžná hodnota tuku na řádku receptu (vlastní hodnota od dodavatele rozsah nahrazuje). */
  function udajeTuku(r) {
    if (r.id === 'vl') return { n: r.n, lo: r.lo, hi: r.hi, s: (r.lo + r.hi) / 2, vlastni: true, mk: null, jod: null, ins: null, inci: '', p: '' };
    const t = TUK[r.id];
    return r.vl ? Object.assign({}, t, { lo: r.vl, hi: r.vl, s: r.vl, lo0: t.lo, hi0: t.hi, zList: true }) : t;
  }
  /** Moly hydroxidu na zmýdelnění m gramů tuku s číslem zmýdelnění sv (mg KOH/g). */
  const moly = (m, sv) => m * sv / 1000 / M_KOH;
  function objemFormy(f) {
    const jeden = f.tvar === 'kvadr' ? f.a * f.b * f.h / 1000 : f.tvar === 'valec' ? Math.PI * f.d * f.d / 4 * f.h / 1000 : f.tvar === 'pulvalec' ? Math.PI * f.d * f.d / 8 * f.a / 1000 : f.ml;
    return { jeden, celkem: jeden * f.ks };
  }

  /** Hladina (podíl výšky náplně) po nalití daného podílu objemu – u žlabu není úměrná objemu. */
  function hladina(tvar, podil) {
    podil = Math.min(1, Math.max(0, podil)); if (tvar !== 'pulvalec') return podil;
    let a = 0, b = 1; const S = (y) => (Math.acos(1 - y) - (1 - y) * Math.sqrt(2 * y - y * y)) / (Math.PI / 2);
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (S(m) < podil) a = m; else b = m; } return (a + b) / 2;
  }
  /** O kolik může být zásobní roztok silnější, než říká štítek (louh = 'na' | 'k', cist v %). */
  const rezervaRoztoku = (louh, cist) => (louh === 'na' ? 1 : Math.min(1, cist / 100 + 0.03)) / (cist / 100) * ROZTOK_REZERVA;
  /** Díly várky, když je dělení zapnuté a dává smysl (tvrdé mýdlo, vlastní výpočet louhu). */
  const dilyVarky = (R) => { const f = R.faze; if (!f || f.typ === 'ne' || f.casti.length < 2 || R.louh === 'k' || R.rezim !== 'pocitat') return null; const s = f.casti.reduce((a, c) => a + c.dil, 0); return f.casti.map((c) => Object.assign({}, c, { podil: c.dil / s })); };
  /** Rozdělí množství g na díly po celých dílcích váhy tak, aby součet přesně seděl. */
  function naDily(g, dily, d) {
    const n = Math.floor(g / d + 1e-9), cile = dily.map((c) => n * c.podil), r = cile.map(Math.floor); let zb = n - r.reduce((a, b) => a + b, 0);
    cile.map((x, i) => [x - r[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (zb > 0) { r[i]++; zb--; } });
    const v = r.map((x) => x * d), nej = v.indexOf(Math.max(...v)); v[nej] += g - n * d; return v.map((x) => +x.toFixed(4));
  }
  /** Samostatné recepty dílů s vlastním louhem. */
  function receptyDilu(R, dily) {
    const kratky = (g) => naDily(g, dily, R.vaha), tuky = R.tuky.map((t) => kratky(t.g)), prisady = R.prisady.map((p) => kratky(p.g)), voda = kratky(R.voda.g);
    return dily.map((c, i) => Object.assign({}, R, { tuky: R.tuky.map((t, j) => Object.assign({}, t, { g: tuky[j][i] })), prisady: R.prisady.map((p, j) => ({ n: p.n, g: prisady[j][i] })), voda: Object.assign({}, R.voda, { g: voda[i] }),
      vune: Object.assign({}, R.vune, { proc: c.vune == null ? R.vune.proc : c.vune }), faze: { typ: 'ne', vzor: 'vrstvy', casti: [] } }));
  }

  /* ================================================== mýdlo ================================================== */
  function mydlo(R) {
    const dily = dilyVarky(R), zvlast = dily && R.faze.typ === 'zvlast' ? receptyDilu(R, dily).map(mydlo) : null, secti = (f) => zvlast.reduce((s, v) => s + f(v), 0);
    const zas = !!(R.zasoba && R.zasoba.typ === 'ano' && R.rezim === 'pocitat');
    const d = R.vaha, N = [], pridej = (u, t, p, k) => N.push({ u, t, p: p || '', k: k || '' });
    const tuky = R.tuky.filter((t) => t.g > 0).map((t) => ({ r: t, g: t.g, u: udajeTuku(t) }));
    const celkem = tuky.reduce((s, t) => s + t.g, 0);
    const V = { R, tuky, celkem, nalezy: N, stop: false };

    /* --- potřeba louhu v molech --- */
    const soucet = (klic) => tuky.reduce((s, t) => s + moly(t.g, t.u[klic]), 0);
    const nMin = soucet('lo'), nTyp = soucet('s'), nMax = soucet('hi'), nZaklad = R.zaklad === 'typ' ? nTyp : nMin;
    const kPodil = R.louh === 'k' ? 1 : R.louh === 'smes' ? R.podilK / 100 : 0;
    let na, k, rNa = 0, rK = 0;                                  // na, k = gramy hydroxidu s čistotou z etikety; rNa, rK = gramy zásobního roztoku
    if (zvlast) { na = secti((v) => v.na); k = secti((v) => v.k); V.presne = { na: secti((v) => v.presne.na), k: secti((v) => v.presne.k) }; if (zas) { rNa = secti((v) => v.roztok.na); rK = secti((v) => v.roztok.k); } }
    else if (R.rezim === 'zadany') { na = R.louh === 'k' ? 0 : R.zadNa; k = R.louh === 'na' ? 0 : R.zadK; }
    else {
      const n = Math.max(0, nZaklad * (1 - R.sf / 100));
      V.presne = { na: n * (1 - kPodil) * M_NAOH / (R.cistNa / 100), k: n * kPodil * M_KOH / (R.cistK / 100) };
      if (zas) { rNa = dolu(V.presne.na * R.cistNa / R.zasoba.na, d); rK = dolu(V.presne.k * R.cistK / R.zasoba.k, d); na = rNa * R.zasoba.na / R.cistNa; k = rK * R.zasoba.k / R.cistK; }
      else { na = dolu(V.presne.na, d); k = dolu(V.presne.k, d); }
    }
    const cistaNa = na * R.cistNa / 100, cistaK = k * R.cistK / 100, cisty = cistaNa + cistaK, vazeny = na + k;
    V.na = na; V.k = k; V.cisty = cisty; V.vazeny = vazeny;

    /* --- voda a koncentrace (hmotnostní % čistého hydroxidu v roztoku) --- */
    let voda;
    if (zvlast) voda = secti((v) => v.voda);
    else if (R.rezim === 'zadany' || R.voda.typ === 'g') voda = R.voda.g;
    else if (R.voda.typ === 'konc') voda = nahoru(Math.max(0, cisty / (R.voda.konc / 100) - vazeny), d);
    else if (R.voda.typ === 'pomer') voda = nahoru(vazeny * R.voda.pomer, d);
    else voda = nahoru(celkem * R.voda.proc / 100, d);
    if (zas) {                                                    // voda z roztoku se odečte, dolévá se jen zbytek
      const vRoztoku = rNa + rK - vazeny; let navic = zvlast ? secti((v) => v.roztok.navic) : voda - vRoztoku;
      if (!zvlast) { V.vodyVic = navic < -d ? -navic : 0; navic = navic > 0 ? nahoru(navic, d) : 0; voda = vRoztoku + navic; } else V.vodyVic = secti((v) => v.vodyVic);
      V.roztok = { na: rNa, k: rK, navic };
    }
    V.voda = voda;
    V.konc = vazeny + voda > 0 ? cisty / (vazeny + voda) * 100 : 0;
    V.pomer = vazeny > 0 ? voda / vazeny : 0; V.procVody = celkem > 0 ? voda / celkem * 100 : 0;

    /* --- přetučnění: běžná hodnota a krajní případy --- */
    const kys = zvlast ? secti((v) => v.kys) : R.kys.typ === 'zadna' ? 0 : blizko(celkem * R.kys.proc / 100, d), nKys = kys * 3 / (R.kys.typ === 'mono' ? 210.14 : 192.12);
    V.kys = kys;
    const nLouh = cistaNa / M_NAOH + cistaK / M_KOH;
    const cNaMax = 1, cKMax = Math.min(1, R.cistK / 100 + 0.03);       // NaOH „nejméně 98 %“ může být skoro čistý, KOH kolísá podle vlhkosti
    const nLouhMax = (na > 0 ? (na + d) * cNaMax / M_NAOH : 0) + (k > 0 ? (k + d) * cKMax / M_KOH : 0);
    const nLouhMaxZ = zas ? (rNa > 0 ? (rNa + d) * R.zasoba.na / 100 * rezervaRoztoku('na', R.cistNa) / M_NAOH : 0) + (rK > 0 ? (rK + d) * R.zasoba.k / 100 * rezervaRoztoku('k', R.cistK) / M_KOH : 0) : 0;
    const nTukMin = tuky.reduce((s, t) => s + moly(Math.max(0, t.g - d), t.u.lo), 0);
    const nTukMax = tuky.reduce((s, t) => s + moly(t.g + d, t.u.hi), 0);
    const nLouhMin = Math.max(0, (na > 0 ? Math.max(0, na - d) * R.cistNa / 100 / M_NAOH : 0) + (k > 0 ? Math.max(0, k - d) * R.cistK / 100 / M_KOH : 0) - nKys);
    V.nTyp = nTyp; V.nMin = nMin; V.nMax = nMax; V.nLouh = nLouh;
    V.sf = nTyp > 0 ? (1 - Math.max(0, nLouh - nKys) / nTyp) * 100 : NaN;
    V.sfMin = nTukMin > 0 ? (1 - Math.max(nLouhMaxZ, nLouhMax) / nTukMin) * 100 : -Infinity;
    V.sfMax = nTukMax > 0 ? (1 - nLouhMin / nTukMax) * 100 : NaN;
    if (zvlast) { V.sfMin = Math.min(V.sfMin, ...zvlast.map((v) => v.sfMin)); V.sfMax = Math.max(V.sfMax, ...zvlast.map((v) => v.sfMax)); }

    /* --- vůně a přísady --- */
    const casti = dily ? dily.map((c, i) => ({ i, n: c.n, podil: c.podil, barva: c.barva, pigN: c.pigN, pig: c.pig, V: zvlast ? zvlast[i] : null, zaklad: zvlast ? zvlast[i].celkem + zvlast[i].cisty : (celkem + cisty) * c.podil,
      vune: R.vune.typ === 'zadna' ? 0 : zvlast ? zvlast[i].vune : dolu(celkem * c.podil * (c.vune == null ? R.vune.proc : c.vune) / 100, d) })) : null;
    const vune = casti ? casti.reduce((s, c) => s + c.vune, 0) : R.vune.typ === 'zadna' ? 0 : dolu(celkem * R.vune.proc / 100, d);
    V.vune = vune; V.casti = casti; V.zvlast = !!zvlast;
    if (casti) for (const c of casti) c.vuneKonc = c.vune > 0 ? c.vune / (c.zaklad + c.vune) * 100 : 0;
    const nejV = casti ? casti.reduce((a, c) => (c.vuneKonc > a.vuneKonc ? c : a)) : null;      // mez vůně musí platit v každém dílu, ne v průměru
    V.vuneLimit = R.vune.typ === 'cert' ? R.vune.limit : R.vune.typ === 'latka' ? Math.min(100, LATKA[R.vune.latka].max / (R.vune.obsah / 100)) : null;
    V.vuneKonc = nejV ? nejV.vuneKonc : vune > 0 ? vune / (celkem + cisty + vune) * 100 : 0;     // proti suchému mýdlu, tedy nejvyšší možný podíl
    V.vuneMaxG = V.vuneLimit != null && V.vuneLimit < 100 ? dolu((nejV ? nejV.zaklad : celkem + cisty) * V.vuneLimit / (100 - V.vuneLimit), d) : null;
    const prisady = R.prisady.filter((p) => p.g > 0), prisG = prisady.reduce((s, p) => s + p.g, 0);
    V.prisady = prisady; const pigG = casti ? casti.reduce((s, c) => s + c.pig, 0) : 0; V.pigG = pigG;

    /* --- objemy --- */
    const roR = (cistaNa * hustota(RO_NA, V.konc) + cistaK * hustota(RO_K, V.konc)) / (cisty || 1) || 1;
    V.roztokMl = (vazeny + voda) / (cisty > 0 ? roR : 1);
    V.testoMl = celkem / RO_TUK + V.roztokMl + vune / RO_VUNE + kys + prisG + pigG;
    V.testoG = celkem + vazeny + voda + vune + kys + prisG + pigG;
    V.forma = objemFormy(R.forma); V.zaplneni = V.forma.celkem > 0 ? V.testoMl / V.forma.celkem * 100 : 0;
    V.sucheG = celkem + cisty + vune + kys + prisG + pigG;
    if (casti) {                                                  // kolik směsi přijde do kterého dílu a kam ve formě sahá
      const zakG = V.testoG - vune - pigG, zakMl = V.testoMl - vune / RO_VUNE - pigG; let sou = 0;
      for (const c of casti) { c.smesG = c.V ? c.V.testoG - c.vune : zakG * c.podil; c.ml = (c.V ? c.V.testoMl - c.vune / RO_VUNE : zakMl * c.podil) + c.vune / RO_VUNE + c.pig; c.g = c.smesG + c.vune + c.pig;
        const h = R.forma.tvar === 'pulvalec' ? R.forma.d / 2 : R.forma.h, hl = (ml) => hladina(R.forma.tvar, ml / V.forma.celkem) * h; c.od = hl(sou); sou += c.ml; c.do = hl(sou); }
    }
    const f = R.forma; const delka = f.tvar === 'valec' ? f.h : f.a;
    V.kraji = f.tvar !== 'ml' && delka > 120; V.kusu = (V.kraji ? Math.max(1, Math.floor(delka / f.platek + 1e-9)) : 1) * f.ks;      // dlouhý blok se krájí, malé formičky jsou rovnou kusy
    V.kusG = V.testoG / V.kusu; V.kusSuchyG = V.sucheG / V.kusu;
    if (R.louh === 'k') { const such = celkem + cisty; V.redenG = Math.max(0, such / (R.reden / 100) - such - voda - (vazeny - cisty)); }
    V.dzbanProc = zvlast ? Math.max(...zvlast.map((v) => v.dzbanProc)) : V.roztokMl / R.dzban.ml * 100; V.hrnecProc = zvlast ? Math.max(...zvlast.map((v) => v.hrnecProc)) : V.testoMl / R.hrnec.ml * 100;
    V.vlastnosti = vlastnosti(tuky);
    V.oliva = celkem ? tuky.filter((t) => t.r.id === 'oliva' || t.r.id === 'pokrutiny').reduce((s, t) => s + t.g, 0) / celkem : 0;
    V.zraniTydnu = R.postup === 'HP' || R.louh === 'k' ? 2 : V.oliva >= 0.7 ? 26 : 6;

    /* ================= kontrola: u = chyba (blokuje postup i tisk) | pozor | tip | ok ================= */
    const f1 = (x) => fmt(x, 1);
    if (!(celkem > 0)) pridej('chyba', 'V receptu není žádný tuk', 'Zadejte hmotnost aspoň jednoho tuku. Bez něj by zůstal jen žíravý roztok.', 'tuky');
    for (const t of tuky) {
      if (!(t.u.lo > 0)) pridej('chyba', `Tuk „${t.u.n}“ nemá číslo zmýdelnění`, 'Bez něj se louh nedá spočítat. Hodnotu najdete v analytickém listu dodavatele.', 'sap');
      else if (t.u.zList && t.u.lo > t.u.hi0) pridej('chyba', `Vlastní hodnota ${f1(t.u.lo)} u tuku „${t.u.n}“ je nad zveřejněným rozsahem ${t.u.lo0}–${t.u.hi0}`, 'Louhu by mohlo vyjít víc, než tuk spotřebuje. Zkontrolujte jednotky (mg KOH na 1 g) i druh tuku.', 'sap');
      else if (t.u.zList && t.u.lo < t.u.lo0 && t.u.lo >= 80) pridej('pozor', `Vlastní hodnota ${f1(t.u.lo)} u tuku „${t.u.n}“ je pod zveřejněným rozsahem ${t.u.lo0}–${t.u.hi0}`, 'Nebezpečné to není, mýdlo jen může vyjít mastnější. Ověřte, že číslo patří tomuto tuku.', 'sap');
      if ((t.u.vlastni || t.u.zList) && t.u.lo > 0 && (t.u.lo < 80 || t.u.hi > 360)) pridej('chyba', `Číslo zmýdelnění tuku „${t.u.n}“ je mimo možný rozsah 80–360 mg KOH na 1 g`, 'Hodnoty jako 0,135 jsou v gramech NaOH na gram tuku. Přepočet: vynásobte je 1402,7. Hodnoty v gramech KOH na gram násobte 1000.', 'sap');
      if (t.u.vlastni && t.u.hi > MEZE.sap && t.u.lo >= 80 && t.u.hi <= 360) pridej('pozor', `Číslo zmýdelnění tuku „${t.u.n}“ je nezvykle vysoké (${f1(t.u.lo)}–${f1(t.u.hi)})`, 'Přes 270 mají jen tuky z krátkých kyselin, hlavně frakcionovaný kokosový olej (MCT). U běžného oleje by v mýdle zbyl volný louh. Hodnotu si ověřte v listu dodavatele.', 'sap');
      if (t.u.vlastni && t.u.hi === t.u.lo && t.u.lo > 0) pridej('pozor', `Tuk „${t.u.n}“ má zadanou jen jednu hodnotu`, 'Rozptyl mezi šaržemi pak kontrola nevidí. Zadejte raději rozsah od–do.', 'sap');
    }
    if (celkem > 0 && nTyp > 0) {
      if (!(vazeny > 0)) pridej('chyba', 'Chybí louh', R.rezim === 'zadany' ? 'Zadejte množství hydroxidu z kontrolovaného receptu.' : 'Dávka vyšla nulová. Várka je na zvolenou váhu příliš malá.', 'louh');
      else {
        if (R.rezim === 'zadany') {
          const pomer = nLouh / nTyp, bl = (a, b, tol) => Math.abs(a / b - 1) < tol;
          if (R.louh === 'na' && bl(na / (nTyp * M_KOH), 1.02, 0.13)) pridej('chyba', 'Množství odpovídá hydroxidu draselnému (KOH), ne sodnému', 'KOH je na stejnou práci potřeba 1,403krát víc. Buď je v receptu jiný hydroxid, nebo ho musíte přepočítat.', 'zamena');
          if (R.louh === 'k' && bl(k / (nTyp * M_NAOH), 0.96, 0.09)) pridej('pozor', 'Množství odpovídá hydroxidu sodnému (NaOH), ne draselnému', 'S KOH by zbylo asi 30 % tuku nezmýdelněných.', 'zamena');
          for (const [x, j] of [[28.35, 'unce'], [10, 'dekagramy'], [1000, 'kilogramy'], [453.6, 'libry']]) if (bl(pomer, x, 0.15) || bl(pomer, 1 / x, 0.15)) pridej('chyba', `Poměr louhu a tuku ukazuje na záměnu jednotek (gramy a ${j})`, 'Přepište všechna množství ve stejné jednotce.', 'jednotky');
        }
        if (R.rezim === 'pocitat' && R.sf < 0) pridej('chyba', `Přetučnění ${f1(R.sf)} % je záporné`, 'Louhu by bylo víc, než tuky spotřebují. Takové mýdlo leptá.', 'sf');
        if (V.sfMin < 0) pridej('chyba', `V nejhorším případě zbude v mýdle volný louh (přetučnění ${f1(V.sfMin)} %)`, 'Počítá se s nejnižším číslem zmýdelnění, čistším hydroxidem a chybou váhy o jeden dílek. Uberte louh, zvyšte přetučnění nebo použijte přesnější váhu.', 'sf');
        else if (V.sfMin < 1) pridej('pozor', `Bezpečná rezerva je jen ${f1(V.sfMin)} %`, 'Stačí odlišná šarže tuku nebo drobná chyba vážení. Doporučené přetučnění je kolem 5 %.', 'sf');
        else pridej('ok', `I v nejhorším případě zůstane ${f1(V.sfMin)} % tuku navíc`, `S běžnými hodnotami tuků vychází přetučnění ${f1(V.sf)} %.`, 'sf');
        if (V.sf > 15) pridej('pozor', `Přetučnění ${f1(V.sf)} % je vysoké`, 'Mýdlo bude měkké, bude málo pěnit a dřív zežlukne.', 'sf');
        if (k > 0 && R.cistK < MEZE.cistK) pridej('pozor', `Čistota KOH ${f1(R.cistK)} % je nezvykle nízká`, 'KOH se prodává s čistotou 85 % a víc. Když bude ten váš čistší, než tu stojí, zbude v mýdle volný louh. Opište čistotu z etikety.', 'sf');
        if (R.zaklad === 'typ' && R.rezim === 'pocitat') pridej('tip', 'Louh se počítá ze středních hodnot jako v běžných kalkulačkách', 'Bezpečnější je výchozí volba „nejnižšího (bezpečné)“.', 'sf');
        const vazim = zas ? rNa + rK : vazeny, chybaVahy = d * ((na > 0) + (k > 0)) / vazim;
        if (chybaVahy > 0.02 && !zvlast) pridej(chybaVahy > 0.05 ? 'chyba' : 'pozor', zas ? `Váha s dílkem ${fmt(d, 2)} g je na ${f1(vazim)} g roztoku hrubá` : `Váha s dílkem ${fmt(d, 2)} g je na ${f1(vazim)} g louhu hrubá`, `Chyba o jeden dílek je ${f1(chybaVahy * 100)} % dávky. Vezměte váhu s jemnějším dílkem, nebo udělejte větší várku.`, 'vaha');
        /* zásobní roztok */
        if (zas) {
          for (const [g, c, n] of [[rNa, R.zasoba.na, 'NaOH'], [rK, R.zasoba.k, 'KOH']]) if (g > 0 && c > MEZE.konc.stop) pridej('chyba', `Zásobní roztok ${n} nemůže mít ${f1(c)} %`, 'Víc než 50 % se při pokojové teplotě spolehlivě nerozpustí. Zkontrolujte štítek na nádobě.', 'zasoba');
          if (kys > 0 && !zvlast && V.roztok.navic < 2 * kys) pridej('chyba', 'Kyselinu citronovou není v čem rozpustit', 'Voda je skoro celá v zásobním roztoku a suchá kyselina by v něm prudce vzkypěla. Zvolte slabší roztok v mýdle, suchý hydroxid, nebo kyselinu vynechte.', 'kys');
          if (V.vodyVic > 0) pridej('pozor', `Zásobní roztok přinese o ${Math.round(V.vodyVic)} g vody víc, než recept chce`, 'Je řidší než zvolená koncentrace. Žádnou vodu nepřidávejte, mýdlo jen bude déle měkké.', 'zasoba');
          if (!zvlast) pridej('tip', 'Zásobní roztok važte v gramech, ne v odměrce', 'Je až o polovinu těžší než voda. Než ho odlijete, celý ho promíchejte a zkontrolujte, že na dně nejsou krystaly.', 'zasoba');
        }
        /* koncentrace */
        if (V.konc > MEZE.konc.stop) pridej('chyba', `Roztok má ${f1(V.konc)} % louhu, to je příliš`, k > 0 ? 'Tak silný roztok se nemusí celý rozpustit a zbytek zůstane jako žíravá zrna v mýdle. Přidejte vodu.' : 'Při 20 °C se rozpustí nejvýš asi 109 g NaOH ve 100 g vody (52 %). Zbytek zůstane jako žíravá zrna v mýdle. Přidejte vodu.', 'konc');
        else if (V.konc > MEZE.konc.pozor) pridej('pozor', `Roztok s ${f1(V.konc)} % louhu je pro zkušené`, 'Víc se zahřívá, je hustší a mýdlo rychle tuhne. Na začátek volte 30–33 %.', 'konc');
        else if (V.konc < MEZE.konc.ridky) pridej('pozor', `Roztok má jen ${f1(V.konc)} % louhu`, 'Mýdlo bude dlouho měkké, víc se při zrání smrští a snáz se na něm udělá bílý povlak.', 'konc');
        /* nádoby */
        const PM = 'Hydroxid leptá hliník, zinek i cín a uvolňuje hořlavý vodík. Použijte nerez nebo plast PP či HDPE.';
        if (R.dzban.mat === 'hlinik') pridej('chyba', 'Nádoba na louh nesmí být z hliníku, litiny ani pozinku', PM, 'mat');
        if (R.hrnec.mat === 'hlinik') pridej('chyba', 'Hrnec na mýdlo nesmí být z hliníku, litiny ani pozinku', PM, 'mat');
        if (R.dzban.mat === 'sklo') pridej('pozor', 'Sklo na rozpouštění louhu není vhodné', 'Roztok se prudce zahřeje a sklo může prasknout, časem ho louh i naleptá. Vezměte silnější plast PP nebo nerez.', 'mat');
        const dz = V.dzbanProc, hz = V.hrnecProc, vari = R.postup === 'HP' || R.louh === 'k', hm = vari ? MEZE.hrnecHP : MEZE.hrnecCP;      // pasta z KOH se vaří vždycky
        if (zvlast) { /* nádoby hlídá kontrola jednotlivých dílů */ } else if (dz > MEZE.dzban.stop) pridej('chyba', `Nádoba na louh je malá, roztok ji naplní na ${Math.round(dz)} %`, `Roztok má ${Math.round(V.roztokMl)} ml, prská a pění. Vezměte nádobu aspoň na ${Math.ceil(V.roztokMl / 0.6 / 100) * 100} ml.`, 'nadoba');
        else if (dz > MEZE.dzban.pozor) pridej('pozor', `Roztok naplní nádobu na louh na ${Math.round(dz)} %`, 'Lepší je nádoba aspoň o třetinu větší, aby při míchání nic nevystříklo.', 'nadoba');
        if (zvlast) { /* totéž */ } else if (hz > hm.stop) pridej('chyba', `Hrnec je malý, směs ho naplní na ${Math.round(hz)} %`, `Směs má ${Math.round(V.testoMl)} ml. ${vari ? 'Při vaření navíc kyne.' : 'Mixér by ji rozstříkl.'} Vezměte hrnec aspoň na ${f1(Math.ceil(V.testoMl / (hm.pozor / 100) / 500) / 2)} l.`, 'nadoba');
        else if (hz > hm.pozor) pridej('pozor', `Směs naplní hrnec na ${Math.round(hz)} %`, vari ? 'Mýdlo při vaření kyne, nechte volnou aspoň polovinu hrnce.' : 'Nechte místo na mixování.', 'nadoba');
      }
      if (celkem > 0 && celkem < 300) pridej('pozor', `Várka ${Math.round(celkem)} g tuků je malá`, 'Chyba vážení se u ní projeví nejvíc. Na začátek se hodí 500 až 1000 g.', 'varka');
      if (celkem > 5000) pridej('pozor', `${f1(celkem / 1000)} kg tuků je hodně na jednu domácí várku`, 'Velká várka se víc zahřívá a hůř se zvládá únik. Rozdělte ji.', 'varka');
    }
    /* díly s vlastním louhem: co našla kontrola dílu, platí pro celou várku */
    if (zvlast) zvlast.forEach((v, i) => { for (const n of v.nalezy) if (n.u === 'chyba' || (n.u === 'pozor' && ['vaha', 'nadoba', 'konc', 'zasoba', 'varka'].includes(n.k))) if (!N.some((x) => x.t === n.t)) N.push(Object.assign({}, n, { d: i + 1 })); });
    if (zvlast && casti.some((c) => Math.abs(c.podil - casti[0].podil) > 0.01 || c.V.na !== casti[0].V.na)) pridej('pozor', 'Nezaměňte louh jednotlivých dílů', 'Díly nejsou stejně velké. Louh od většího dílu by v menším zbyl volný. Nádoby s louhem i s tuky popište čísly.', 'faze');
    if (zvlast && R.postup === 'HP') pridej('chyba', 'Vařené mýdlo nejde dělit na díly s vlastním louhem', 'Zvolte výrobu za studena, nebo směs rozdělte až po stopě.', 'faze');
    if (casti) {
      if (R.faze.typ === 'stopa') pridej('tip', 'Všechny díly mají stejné přetučnění', 'Směs se dělí až po smíchání s louhem, bezpečnost dílů se proto neliší. Míchejte jen do lehké stopy, ať stihnete obarvit i nalít.', 'faze');
      if (casti.some((c) => c.pig > 0)) pridej('tip', 'Barvivo musí snést louh a být určené do mýdla', 'Potravinářské barvy v louhu často změní odstín. Dávku berte z listu dodavatele barviva.', 'faze');
      if (R.faze.typ === 'stopa' && R.postup === 'HP') pridej('pozor', 'Vařené mýdlo je husté a do vrstev se lije špatně', 'Na jemné vzory zvolte výrobu za studena.', 'faze');
    }
    /* vůně */
    if (vune > 0) {
      const kc = fmt(V.vuneKonc, 2), vDilu = nejV ? { d: nejV.i + 1 } : null, pred = N.length;
      if (R.vune.typ === 'cert' && !(R.vune.limit > 0)) pridej('chyba', 'Chybí mez vůně z certifikátu', 'Opište hodnotu pro kategorii 9 z certifikátu IFRA, nebo zvolte „mez neznám“.', 'vune');
      else if (V.vuneLimit != null) {
        const lim = fmt(V.vuneLimit, V.vuneLimit < 0.1 ? 4 : 2);
        if (V.vuneKonc > V.vuneLimit) pridej('chyba', `Vůně tvoří až ${kc} % mýdla, mez je ${lim} %`, `Snižte ji nejvýš na ${f1(V.vuneMaxG)} g. Mez platí pro kategorii 9 IFRA (oplachované výrobky).`, 'vune');
        else pridej('ok', `Vůně tvoří nejvýš ${kc} % mýdla, mez je ${lim} %`, R.vune.typ === 'latka' ? 'Hlídá se jen vybraná látka. Olej jich může obsahovat víc, rozhoduje certifikát IFRA od dodavatele.' : '', 'vune');
      } else if (V.vuneKonc > MEZE.vuneBezListu.stop) pridej('chyba', `Vůně tvoří až ${kc} % mýdla a její mez neznáte`, 'Najděte certifikát IFRA pro kategorii 9, nebo dávku snižte pod 3 %.', 'vune');
      else pridej('pozor', V.vuneKonc > MEZE.vuneBezListu.pozor ? `Vůně tvoří až ${kc} % mýdla a její mez neznáte` : 'Vůně nemá zadanou mez', 'Některé silice mají mez hluboko pod 1 % (skořice, bazalka). Vyžádejte si certifikát IFRA pro kategorii 9.', 'vune');
      if (vDilu) for (const n of N.slice(pred)) Object.assign(n, vDilu);
    }
    if (kys > 0) pridej('tip', `Kyselina citronová spotřebuje asi ${f1(nKys * M_NAOH)} g NaOH`, 'Přetučnění o to stoupne. Louh se na ni schválně nepřidává: kdybyste kyselinu zapomněli, zůstal by v mýdle.', 'kys');
    if (R.cukr) pridej('pozor', 'Mléko, med, pivo a cukr s louhem prudce hřejí', 'Tekutinu předem zmrazte, louh přidávejte po troškách a hotové mýdlo nezabalujte do deky. Pivo a víno musí být bez bublinek a alkoholu.', 'cukr');
    /* složení tuků */
    const v = V.vlastnosti, pod = (id) => (celkem ? tuky.filter((t) => t.r.id === id).reduce((s, t) => s + t.g, 0) / celkem * 100 : 0);
    if (pod('kokos') + pod('palmojadro') + pod('babassu') > 35 && V.sf < 12) pridej('pozor', 'Kokosu a podobných tuků je přes 35 %', 'Mýdlo dobře myje, ale vysušuje. Snižte jejich podíl, nebo přidejte přetučnění.', 'tuky');
    if (pod('stearin') > 5) pridej('pozor', 'Stearin zhoustne hned po přidání louhu', 'Nad 5 % se směs nemusí podařit nalít do formy.', 'tuky');
    if (pod('jojoba') + pod('vcelivosk') > 8) pridej('pozor', 'Vosky se zmýdelní jen z části', 'Mýdlo s nimi málo pění a výpočet je méně jistý. Obvykle stačí do 3 %.', 'tuky');
    if (v && v.jod > 90) pridej('pozor', `Jódové číslo ${Math.round(v.jod)}: mýdlo rychle zežlukne`, 'Uberte slunečnicový, lněný nebo podobně nenasycený olej.', 'tuky');
    if (celkem > 0 && V.vazeny > 0) {
      if (R.louh === 'k') pridej('tip', 'Hydroxid draselný dává měkkou pastu na tekuté mýdlo', 'Na tvrdé kostky je potřeba NaOH.', 'typ');
      else if (V.zaplneni > 103) pridej('pozor', `Směsi je o ${Math.round(V.testoMl - V.forma.celkem)} ml víc, než pojme forma`, 'Připravte si další formičku, nebo tlačítkem „Přizpůsobit formě“ dávku přepočítejte.', 'forma');
      else if (V.zaplneni < 75) pridej('tip', `Forma bude plná jen z ${Math.round(V.zaplneni)} %`, 'Dávku můžete přepočítat tlačítkem „Přizpůsobit formě“.', 'forma');
    }
    V.stop = N.some((x) => x.u === 'chyba');
    const por = { chyba: 0, pozor: 1, tip: 2, ok: 3 }; N.sort((a, b) => por[a.u] - por[b.u]);
    return V;
  }

  /** Orientační vlastnosti podle mastných kyselin (postup SoapCalc). Tuky bez známého složení se vynechají. */
  function vlastnosti(tuky) {
    const zn = tuky.filter((t) => t.u.mk), m = zn.reduce((s, t) => s + t.g, 0), vse = tuky.reduce((s, t) => s + t.g, 0);
    if (!(m > 0)) return null;
    const mk = [0, 0, 0, 0, 0, 0, 0, 0]; let jod = 0, ins = 0;
    for (const t of zn) { t.u.mk.forEach((x, i) => { mk[i] += x * t.g / m; }); jod += t.u.jod * t.g / m; ins += t.u.ins * t.g / m; }
    return { mk, jod, ins, tvrdost: mk[0] + mk[1] + mk[2] + mk[3], cisteni: mk[0] + mk[1], pece: mk[4] + mk[5] + mk[6] + mk[7], bubliny: mk[0] + mk[1] + mk[4], krem: mk[2] + mk[3] + mk[4], pokryti: m / vse };
  }

  /** Dávka tuků přepočtená tak, aby směs zaplnila formu na zadané procento. */
  function prizpusobForme(R) {
    let r = kopie(R);
    for (let i = 0; i < 4; i++) {
      const V = mydlo(r); if (!(V.testoMl > 0)) return r;
      const k = V.forma.celkem * r.forma.plneni / 100 / V.testoMl;
      for (const p of r.prisady) p.g = p.g * k; for (const c of r.faze.casti) c.pig *= k;
      for (const t of r.tuky) t.g = t.g * k;
      if (r.voda.typ === 'g') r.voda.g *= k;
    }
    const z = (x) => (x > 0 ? Math.max(r.vaha, blizko(x, r.vaha)) : 0);
    for (const t of r.tuky) t.g = +z(t.g).toFixed(2); for (const p of r.prisady) p.g = +z(p.g).toFixed(2); for (const c of r.faze.casti) c.pig = +z(c.pig).toFixed(2);
    if (r.voda.typ === 'g') r.voda.g = +z(r.voda.g).toFixed(2);
    return r;
  }
  /** Přepočet celého receptu na nový součet tuků (poměry zůstanou). */
  function nasob(R, novyCelkem) {
    const r = kopie(R), c = r.tuky.reduce((s, t) => s + t.g, 0); if (!(c > 0) || !(novyCelkem > 0)) return r;
    const k = novyCelkem / c, z = (x) => (x > 0 ? +Math.max(r.vaha, blizko(x * k, r.vaha)).toFixed(2) : 0);
    for (const t of r.tuky) t.g = z(t.g); for (const p of r.prisady) p.g = z(p.g); for (const c of (r.faze ? r.faze.casti : [])) c.pig = z(c.pig);
    if (r.voda.typ === 'g' || r.rezim === 'zadany') r.voda.g = z(r.voda.g);
    if (r.rezim === 'zadany') { r.zadNa = z(r.zadNa); r.zadK = z(r.zadK); }
    return r;
  }

  /* ================================================== zásobní roztok louhu ================================================== */
  const normZasobni = (o) => { o = o && typeof o === 'object' ? o : {}; const z = ZASOBNI0; return { louh: zMoznosti(o.louh, ['na', 'k'], 'na'), konc: cis(o.konc, z.konc, 5, 80), g: cis(o.g, z.g, 0, 100000), cist: cis(o.cist, z.cist, 50, 100), vaha: zMoznosti(+o.vaha, [0.01, 0.1, 1, 2, 5], 1), ml: cis(o.ml, z.ml, 50, 200000), mat: zMoznosti(o.mat, Object.keys(NADOBY), 'pp') }; };
  /** Navážka na zásobní roztok; konc = hmotnostní % čistého hydroxidu. Skutečná koncentrace nikdy nepřekročí to, s čím počítá mydlo(). */
  function zasobni(Z) {
    const N = [], pridej = (u, t, p, k) => N.push({ u, t, p: p || '', k: k || '' }), d = Z.vaha, c = Z.cist / 100, f1 = (x) => fmt(x, 1);
    const h = dolu(Z.g * Z.konc / 100 / c, d), voda = nahoru(Math.max(0, Z.g - h), d), g = h + voda, ml = g / hustota(Z.louh === 'na' ? RO_NA : RO_K, Z.konc);
    const cMax = Z.louh === 'na' ? 1 : Math.min(1, c + 0.03), nejvic = voda > d ? (h + d) * cMax / (h + voda) * 100 : 100, dovoleno = Z.konc * rezervaRoztoku(Z.louh, Z.cist);
    const V = { R: Z, h, voda, g, ml, konc: g > 0 ? h * c / g * 100 : 0, nejvic, gMin: (Math.ceil((h + d) * cMax * 100 / dovoleno / d) + 1) * d, plneni: ml / Z.ml * 100, nalezy: N, stop: false };
    if (!(h > 0) || !(voda > 0)) pridej('chyba', 'Množství je pro zvolenou váhu příliš malé', 'Zadejte víc roztoku, nebo jemnější váhu.', 'g');
    else {
      if (Z.konc > MEZE.konc.stop) pridej('chyba', `${f1(Z.konc)} % louhu se nerozpustí`, 'Při 20 °C zůstane část hydroxidu na dně a roztok nad ním má jinou sílu, než je na štítku. Nejvýš 50 %.', 'konc');
      else if (Z.konc < 20) pridej('tip', 'Tak slabý roztok přinese do mýdla hodně vody', 'Na zásobu se hodí 33 % (hned k použití) nebo 50 % (zbytek vody se dolije).', 'konc');
      if (nejvic > dovoleno + 1e-9) pridej('chyba', `Váha s dílkem ${fmt(d, 2)} g je na toto množství hrubá`, 'Chyba vážení by se přenesla do všech mýdel z této zásoby. Udělejte víc roztoku, nebo vezměte jemnější váhu.', 'vaha');
      if (Z.mat === 'hlinik') pridej('chyba', 'Nádoba na louh nesmí být z hliníku, litiny ani pozinku', 'Hydroxid leptá hliník, zinek i cín a uvolňuje hořlavý vodík. Použijte nerez nebo plast PP či HDPE.', 'mat');
      else if (Z.mat !== 'pp') pridej('pozor', 'Zásobu skladujte v plastu HDPE nebo PP', 'Sklo může teplem prasknout a louh ho časem naleptá. Hodí se pevný kanystr se šroubovacím uzávěrem.', 'mat');
      if (V.plneni > MEZE.dzban.stop) pridej('chyba', `Nádoba je malá, roztok ji naplní na ${Math.round(V.plneni)} %`, `Roztok má ${Math.round(ml)} ml. Vezměte nádobu aspoň na ${Math.ceil(ml / 0.6 / 100) * 100} ml.`, 'nadoba');
      else if (V.plneni > MEZE.dzban.pozor) pridej('pozor', `Roztok naplní nádobu na ${Math.round(V.plneni)} %`, 'Lepší je nádoba aspoň o třetinu větší, aby při míchání nic nevystříklo.', 'nadoba');
      if (Z.konc >= 40) pridej('pozor', 'Silný roztok se při míchání zahřeje mnohem víc než běžný', 'Sypte po malých dávkách, stále míchejte a nádobu postavte do studené lázně. Když se začne vařit nebo prskat, přestaňte a ustupte.', 'teplo');
      if (Z.louh === 'na' && Z.konc >= 33) pridej('pozor', 'Zásobu držte aspoň při 18 °C', 'Padesátiprocentní roztok začíná mrznout už kolem 12 až 15 °C. Z krystalů na dně by se síla roztoku změnila: před použitím ho celý ohřejte v teplé lázni a promíchejte.', 'mraz');
      if (g > 3000) pridej('pozor', `${f1(g / 1000)} kg roztoku je na domácí dílnu hodně`, 'Plný kanystr se špatně nese i nalévá. Udělejte raději menší zásobu.', 'g');
    }
    V.stop = N.some((x) => x.u === 'chyba'); const por = { chyba: 0, pozor: 1, tip: 2, ok: 3 };
    if (!V.stop) pridej('ok', `Skutečná síla vyjde nejvýš ${f1(nejvic)} %`, 'S touto rezervou počítá i kontrola receptu.', 'vaha');
    N.sort((a, b) => por[a.u] - por[b.u]); return V;
  }

  /* ================================================== svíčka ================================================== */
  function svicka(S) {
    const N = [], pridej = (u, t, p, k) => N.push({ u, t, p: p || '', k: k || '' }), W = S.vosk === 'vlastni' ? Object.assign({}, VOSK.vlastni, S.vl) : VOSK[S.vosk];
    const v = S.tvar === 'valec' ? Math.PI * S.d * S.d / 4 * S.h : S.tvar === 'kvadr' ? S.a * S.b * S.h : S.tvar === 'kuzel' ? Math.PI * S.d * S.d / 12 * S.h : S.tvar === 'koule' ? Math.PI * S.d ** 3 / 6 : S.ml * 1000;
    const V = { S, W, objemKus: v / 1000, nalezy: N, stop: false };
    const st = S.stearin / 100; V.ro = 1 / ((1 - st) / W.ro + st / 0.93);
    V.hmotKus = V.objemKus * V.ro; V.celkem = V.hmotKus * S.ks * (1 + S.ztraty / 100);
    const zaklad = V.celkem / (1 + S.vune.proc / 100 + S.barvivo / 100);
    V.vosk = zaklad * (1 - st); V.stearin = zaklad * st; V.vune = zaklad * S.vune.proc / 100; V.barvivo = zaklad * S.barvivo / 100; V.vuneProc = S.vune.proc;
    if (S.vrstvy && S.vrstvy.typ === 'ano' && S.vrstvy.casti.length > 1) {
      const sou = S.vrstvy.casti.reduce((a, c) => a + c.dil, 0), pod = (x) => (S.tvar === 'kuzel' ? 1 - (1 - x) ** 3 : S.tvar === 'koule' ? 3 * x * x - 2 * x ** 3 : x); let u = 0;
      V.vrstvy = S.vrstvy.casti.map((c, i) => { const od = u / sou; u += c.dil; const po = i === S.vrstvy.casti.length - 1 ? 1 : u / sou, g = V.celkem * (pod(po) - pod(od)), vp = c.vune == null ? S.vune.proc : c.vune, z1 = g / (1 + vp / 100 + c.barvivo / 100);
        return { i, n: c.n, barva: c.barva, od, do: po, g, vosk: z1 * (1 - st), stearin: z1 * st, vune: z1 * vp / 100, barvivo: z1 * c.barvivo / 100, vuneProc: vp }; });
      for (const k of ['vosk', 'stearin', 'vune', 'barvivo']) V[k] = V.vrstvy.reduce((a, c) => a + c[k], 0);
      V.vuneProc = Math.max(...V.vrstvy.map((c) => c.vuneProc));      // mez vůně platí v každé vrstvě
    }
    V.tekuteMl = V.celkem / (W.roT || W.ro * 0.86); V.hrnecProc = V.tekuteMl / S.hrnec * 100;
    V.vuneMax = S.vune.max > 0 ? (W.vuneMax ? Math.min(S.vune.max, W.vuneMax) : S.vune.max) : W.vuneMax;
    /* knot */
    V.sirka = S.tvar === 'kvadr' ? Math.min(S.a, S.b) : S.tvar === 'ml' ? null : S.d; V.vyska = S.tvar === 'koule' ? S.d : S.tvar === 'ml' ? null : S.h;
    const kt = W.knot === 'parafin' && S.typ === 'forma' ? 'parafinLita' : W.knot;
    V.knotTab = D.KNOTY[kt]; V.knotShoda = S.typ === 'nadoba' ? kt !== 'parafinLita' && kt !== 'vcela' : kt === 'parafinLita' || kt === 'vcela';
    const rada = V.sirka == null ? null : V.knotTab.rady.find((r) => V.sirka >= r[0] && V.sirka < r[1]) || (V.sirka === V.knotTab.rady.at(-1)[1] ? V.knotTab.rady.at(-1) : null);
    V.knot = rada ? rada[2] : null; V.knotDelka = V.vyska == null ? null : Math.round(V.vyska + 30);

    const f1 = (x) => fmt(x, 1);
    if (S.ozdoby === 'horlave') pridej('chyba', 'Hořlavé ozdoby do svíčky nepatří', 'Sušené květy, listí, skořice, papír nebo vata u hladiny vosku chytnou jako druhý knot. Vynechte je.', 'ozdoby');
    if (S.typ === 'nadoba') {
      if (S.nadobaMat === 'plast' || S.nadobaMat === 'drevo') pridej('chyba', 'Nádoba z plastu nebo dřeva může vzplanout', 'Použijte nádobu určenou na svíčky: tepelně odolné sklo, plech nebo glazovanou keramiku.', 'nadoba');
      if (S.nadobaMat === 'jineSklo') pridej('pozor', 'Obyčejná sklenice nemusí teplo vydržet', 'Sklo bez údaje o tepelné odolnosti může prasknout a vosk vytéct na stůl. Zkoušejte ji na plechu a pod dohledem.', 'nadoba');
    }
    if (S.tOhrev >= W.vzpl) pridej('chyba', `${S.tOhrev} °C je na bodu vzplanutí vosku nebo nad ním (${W.vzpl} °C)`, 'Páry by se vznítily. Vosk hřejte ve vodní lázni.', 'teplota');
    else if (S.tOhrev > MEZE.ohrev.stop || S.tOhrev > W.vzpl - 50) pridej('chyba', `Ohřev na ${S.tOhrev} °C je nebezpečný`, `Bod vzplanutí vosku začíná kolem ${W.vzpl} °C a teploměr i hrnec mívají místa mnohem teplejší. Držte se pod 100 °C.`, 'teplota');
    else if (S.tOhrev > MEZE.ohrev.pozor) pridej('pozor', `Na ${S.tOhrev} °C se vosk ve vodní lázni nedostane`, 'Vyšší teplota znamená přímý ohřev. Hlídejte ji teploměrem a od hrnce se nehněte.', 'teplota');
    if (S.tOhrev < W.tani + 5) pridej('pozor', `Při ${S.tOhrev} °C se vosk nemusí celý roztavit`, `Taje kolem ${W.tani} °C.`, 'teplota');
    { const potreba = Math.max(W.tLiti, V.vuneProc > 0 ? W.tVune : 0); if (S.tOhrev >= W.tani + 5 && S.tOhrev < potreba) pridej('pozor', `Ohřev na ${S.tOhrev} °C na tenhle vosk nestačí`, `Vůně se přidává asi při ${W.tVune} °C a nalévá se asi při ${W.tLiti} °C. Zvyšte nejvyšší teplotu, nebo se řiďte listem výrobce vosku.`, 'teplota'); }
    if (S.ohrev === 'plotna') pridej('pozor', 'Vosk přímo na plotně se snadno přehřeje', 'Hrnec s voskem postavte do druhého hrnce s vodou. Voda nepustí teplotu nad 100 °C.', 'ohrev');
    if (V.hrnecProc > 90) pridej('chyba', `Nádoba na tavení je malá, vosk ji naplní na ${Math.round(V.hrnecProc)} %`, `Roztavený vosk bude mít asi ${Math.round(V.tekuteMl)} ml. Při přelití na plotnu vzplane.`, 'hrnec');
    else if (V.hrnecProc > 75) pridej('pozor', `Vosk naplní nádobu na tavení na ${Math.round(V.hrnecProc)} %`, 'Nechte aspoň čtvrtinu volnou, ať se dá míchat a bezpečně přenést.', 'hrnec');
    if (V.vuneProc > 0) {
      if (V.vuneMax != null && V.vuneProc > V.vuneMax) pridej('chyba', `Vůně ${f1(V.vuneProc)} % je nad mezí ${f1(V.vuneMax)} %`, 'Přebytečná vůně se z vosku vypotí a na hladině může vzplanout.', 'vune');
      else if (V.vuneMax == null) pridej(V.vuneProc > 10 ? 'chyba' : 'pozor', 'Mez vůně pro tento vosk neznáme', V.vuneProc > 10 ? 'Dávku nad 10 % bez údaje od výrobce vosku nepoužívejte.' : 'Zadejte ji podle listu výrobce vosku a vůně. Vyšší dávka se vypotí a může vzplanout.', 'vune');
      if (S.vune.vzpl > 0 && W.tVune >= S.vune.vzpl) pridej('pozor', `Vůně má bod vzplanutí ${S.vune.vzpl} °C a přidává se při ${W.tVune} °C`, 'Přilévejte ji mimo plotnu a plamen a jen do vosku odstaveného ze zdroje tepla.', 'vune');
    }
    if (V.vrstvy) pridej('tip', 'Každá vrstva hoří trochu jinak', 'Barva i vůně mění, jak knot táhne. Zkušební svíčku proto spalte celou, až na dno.', 'vrstvy');
    if (V.sirka != null) {
      if (V.knot) pridej('tip', `Knot k vyzkoušení: ${V.knot}`, 'Tabulka je orientační. Vůně, barva i nádoba výsledek mění, proto vždy odlijte a dohlídejte zkušební svíčku.', 'knot');
      else pridej('pozor', `Pro průměr ${Math.round(V.sirka)} mm tabulka knot nemá`, V.sirka > 107 ? 'Široké svíčky potřebují víc knotů. Vyzkoušejte je podle údajů výrobce knotů.' : 'Vyžádejte si doporučení výrobce knotů a svíčku vyzkoušejte.', 'knot');
      if (!V.knotShoda) pridej('tip', 'Tabulka knotů platí pro jiný typ svíčky', `Data máme jen pro případ „${V.knotTab.popis}“. Berte je jako výchozí bod zkoušky.`, 'knot');
    } else pridej('tip', 'Knot se vybírá podle průměru svíčky', 'U vlastního objemu ho neznáme. Změřte nejširší místo hladiny vosku a zadejte válec.', 'knot');
    V.stop = N.some((x) => x.u === 'chyba');
    if (!V.stop) pridej('ok', 'Zadání neobsahuje známou chybu', 'Hotovou svíčku přesto nejdřív vyzkoušejte pod dohledem na nehořlavé podložce.', '');
    const por = { chyba: 0, pozor: 1, tip: 2, ok: 3 }; N.sort((a, b) => por[a.u] - por[b.u]);
    return V;
  }

  /* ================================================== data, deník, kalendář ================================================== */
  const jeDatum = (s) => typeof s === 'string' && /^(19|2\d)\d{2}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
  const pridejDny = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const rozdilDni = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  /** Značka várky z data: 261230-1, další téhož dne -2… */
  function sarze(datum, denik) { const z = datum.slice(2).replace(/-/g, ''); let i = 1; while ((denik || []).some((x) => x.sarze === z + '-' + i)) i++; return z + '-' + i; }
  const jeId = (s, max) => typeof s === 'string' && /^[\w-]{3,}$/.test(s) && s.length <= max;
  /** Zápis bez data dozrání: mýdlo dostane 6 týdnů, aby se nehlásilo jako hotové hned první den. */
  function normZapis(o) {
    if (!o || typeof o !== 'object' || !jeDatum(o.datum)) return null;
    const p = o.druh === 'svicka' ? 'svicka' : 'mydlo';
    return { id: jeId(o.id, 40) ? o.id : 'v' + Math.random().toString(36).slice(2, 10), druh: p, nazev: text(o.nazev || 'Várka', 60), sarze: text(o.sarze, 20), datum: o.datum,
      vyndat: jeDatum(o.vyndat) ? o.vyndat : null, hotovo: jeDatum(o.hotovo) ? o.hotovo : pridejDny(o.datum, p === 'svicka' ? 1 : 42), ks: Math.round(cis(o.ks, 1, 1, 5000)), slozeni: text(o.slozeni, 1500), pozn: text(o.pozn, 3000), hodnoceni: Math.round(cis(o.hodnoceni, 0, 0, 5)),
      recept: o.recept ? (p === 'svicka' ? normSvicka(o.recept) : normMydlo(o.recept)) : null,
      vahyKs: Math.round(cis(o.vahyKs, 0, 0, 5000)), vahy: (Array.isArray(o.vahy) ? o.vahy : []).filter((q) => q && jeDatum(q.d) && +q.g > 0 && +q.g <= 1e6).slice(0, 200).map((q) => ({ d: q.d, g: +q.g })).sort((a, b) => (a.d < b.d ? -1 : 1)) };
  }
  const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  function icsZalom(radek) {           // nejvýš 75 bajtů na řádek, pokračování začíná mezerou
    const u = (z) => new TextEncoder().encode(z).length; const out = []; let r = '';
    for (const z of radek) { if (u(r + z) > (out.length ? 74 : 75)) { out.push(r); r = z; } else r += z; }
    out.push(r); return out.join('\r\n ');
  }
  /** udalosti: [{ uid, datum, nazev, popis }] → iCalendar s celodenními událostmi a upozorněním v 9 hodin. */
  function ics(udalosti, razitko) {
    const r = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//webapp//Mydla a svicky//CS', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    for (const u of udalosti) r.push('BEGIN:VEVENT', 'UID:' + u.uid + '@mydla.local', 'DTSTAMP:' + (razitko || '20260101T000000Z'), 'DTSTART;VALUE=DATE:' + u.datum.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + pridejDny(u.datum, 1).replace(/-/g, ''),
      'SUMMARY:' + icsText(u.nazev), 'DESCRIPTION:' + icsText(u.popis || ''), 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(u.nazev), 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT');
    r.push('END:VCALENDAR'); return r.map(icsZalom).join('\r\n') + '\r\n';
  }

  const API = { tabulka, jeId, ROZTOK_REZERVA, BARVY, ZASOBNI0, normZasobni, zasobni, rezervaRoztoku, hladina, dilyVarky, naDily, receptyDilu, M_NAOH, M_KOH, JEDNOTKY, MEZE, NADOBY, VLASTNOSTI, TUK, LATKA, VOSK, MYDLO0, SVICKA0, fmt, kopie, cis, normMydlo, normSvicka, normZapis, udajeTuku, moly, hustota, RO_NA, RO_K, objemFormy, mydlo, svicka, vlastnosti, prizpusobForme, nasob, jeDatum, pridejDny, rozdilDni, sarze, ics };
  if (typeof module !== 'undefined') module.exports = API; else window.MydlaJadro = API;
})();
