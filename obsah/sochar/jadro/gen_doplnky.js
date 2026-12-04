/* ============================================================
   sochar/jadro/gen_doplnky.js – doplňky do generátoru (fáze D): helma, vlasy, rohy, uši (na hlavu z generátoru)
   a křídla. Načíst po generator.js – druhy se přidají do SCH.generator.DRUHY (i ve workeru).
   Doplňky hlavy používají stejný rámec jako hlava generátoru (počátek ve středu hlavy, Y nahoru, obličej k +Z,
   H = výška hlavy) a parametry lebky (šířka, čelo) → sednou přesně na vygenerovanou hlavu / bustu.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH, S = SCH.sdf, G = SCH.generator;
  const { koule, elipsoid, kapsle, kvadr, sjed, odecti, zrcadloX, smin, smax } = S;
  const { max, min, abs, hypot, sin, cos, PI, atan2, sqrt } = Math;

  /* ---------- pomocné ---------- */
  /** Řetěz zužujících se kapslí po křivce bod(t), poloměr r(t), n úseků. */
  const retez = (bod, r, n = 10) => {
    const casti = [];
    for (let i = 0; i < n; i++) casti.push(kapsle(bod(i / n), bod((i + 1) / n), r(i / n), r((i + 1) / n)));
    return (x, y, z) => { let d = Infinity; for (const f of casti) d = min(d, f(x, y, z)); return d; };
  };
  /** Zploštění podél osy (0/1/2) kolem roviny c: tvar se k-krát ztenčí (vzdálenost přibližná). */
  const zplosti = (f, osa, c, k) => (x, y, z) => {
    const p = [x, y, z]; p[osa] = c + (p[osa] - c) * k; return f(p[0], p[1], p[2]) / max(1, k) * 1.0;
  };
  /** Znaménková vzdálenost od mnohoúhelníku v rovině (I. Quílez). V = [[x, y], …] */
  function mnohouhelnik(V) {
    return (px, py) => {
      let d = (px - V[0][0]) ** 2 + (py - V[0][1]) ** 2, s = 1;
      for (let i = 0, j = V.length - 1; i < V.length; j = i, i++) {
        const ex = V[j][0] - V[i][0], ey = V[j][1] - V[i][1], wx = px - V[i][0], wy = py - V[i][1];
        const t = max(0, min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1e-12))), bx = wx - ex * t, by = wy - ey * t;
        d = min(d, bx * bx + by * by);
        const c1 = py >= V[i][1], c2 = py < V[j][1], c3 = ex * wy > ey * wx;
        if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
      }
      return s * sqrt(d);
    };
  }
  const nrm = v => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const plus = (...v) => [v.reduce((a, b) => a + b[0], 0), v.reduce((a, b) => a + b[1], 0), v.reduce((a, b) => a + b[2], 0)];
  const krat = (v, k) => [v[0] * k, v[1] * k, v[2] * k];

  /* ---------- hlava: rámec a lebka (stejně jako hlavaSdf v generator.js) ---------- */
  const PARAM_HLAVA = [
    { id: 'velikost', nazev: 'Hlava: výška (mm)', min: 30, max: 150, krok: 1, vych: 60, nahodne: false },
    { id: 'lebka', nazev: 'Hlava: šířka lebky', min: 0.85, max: 1.25, krok: 0.01, vych: 1, nahodne: false },
    { id: 'celo', nazev: 'Hlava: výška čela', min: 0.85, max: 1.2, krok: 0.01, vych: 1, nahodne: false },
  ];
  const lebka = p => { const H = p.velikost; return { H, c: [0, 0.12 * H, -0.05 * H], r: [0.36 * H * p.lebka, 0.38 * H * p.celo, 0.46 * H] }; };
  /** Bod na povrchu lebky ve směru d (od středu mozkovny). */
  const naLebce = (L, d) => { const n = nrm(d), k = 1 / hypot(n[0] / L.r[0], n[1] / L.r[1], n[2] / L.r[2]); return plus(L.c, krat(n, k)); };
  const obalHlavy = (H, navic = 0) => ({ min: [-0.6 * H - navic, -0.5 * H - navic, -0.65 * H - navic], max: [0.6 * H + navic, 0.75 * H + navic, 0.6 * H + navic] });

  const D = G.DRUHY;

  /* ---------- helma ---------- */
  D.helma = {
    nazev: 'Helma', ikona: '⛑️', soumerny: true, doplnek: true, tesnyObal: true, popis: 'Helma na hlavu z generátoru (rozměry hlavy se převezmou)',
    parametry: [
      { id: 'styl', nazev: 'Typ', typ: 'volba', volby: [['kulata', 'Kulatá', '🪖'], ['spicata', 'Špičatá s nánosníkem', '⛑️'], ['rohata', 'S rohy', '🐂'], ['hreben', 'S hřebenem', '🪮']], vych: 'kulata', nahodne: false },
      ...PARAM_HLAVA,
      { id: 'tloustka', nazev: 'Tloušťka stěny', min: 0.02, max: 0.07, krok: 0.005, vych: 0.035 },
      { id: 'mezera', nazev: 'Mezera nad hlavou', min: 0, max: 0.06, krok: 0.005, vych: 0.015 },
      { id: 'hloubka', nazev: 'Jak hluboko sahá', min: 0, max: 1, krok: 0.01, vych: 0.4 },
      { id: 'okraj', nazev: 'Okraj (lem)', min: 0, max: 1, krok: 0.01, vych: 0.5 },
      { id: 'licnice', nazev: 'Lícnice', typ: 'prepinac', vych: false },
    ],
    tvar(p) {
      const L = lebka(p), H = L.H, t = p.tloustka * H, g = p.mezera * H;
      const vnejsi0 = elipsoid(L.c, L.r.map(v => v + g + t)), vnitrni = elipsoid(L.c, L.r.map(v => v + g));
      let vnejsi = vnejsi0;
      if (p.styl === 'spicata') { const spicka = kapsle([0, 0.3 * H, -0.04 * H], [0, 0.66 * H, -0.06 * H], 0.27 * H, 0.012 * H); vnejsi = (x, y, z) => smin(vnejsi0(x, y, z), spicka(x, y, z), 0.12 * H); }
      // řez: vpředu nad obočím, vzadu níž (hloubka posune dolů)
      const y0 = 0.02 * H - 0.12 * H * p.hloubka, sk = 0.27;
      const rez = (x, y, z) => y0 + sk * z - y;                         // > 0 = pod řezem (pryč)
      let f = (x, y, z) => smax(max(vnejsi(x, y, z), -vnitrni(x, y, z)), rez(x, y, z), 0.01 * H);
      const casti = [];
      if (p.okraj > 0.02) {           // lem: zesílení podél řezu
        const w = (0.015 + 0.03 * p.okraj) * H, o2 = elipsoid(L.c, L.r.map(v => v + g + t * (1.6 + p.okraj)));
        casti.push((x, y, z) => max(o2(x, y, z), -vnitrni(x, y, z), abs(rez(x, y, z) + w * 0.5) - w * 0.5));
      }
      if (p.styl === 'spicata') {     // nánosník
        const zf = L.c[2] + L.r[2] * 0.93 + g + t * 0.5;
        casti.push(kvadr([0, 0.02 * H, zf], [0.07 * H, 0.26 * H, t * 1.2], 0.01 * H));
      }
      if (p.licnice) {                 // lícnice po stranách až k čelisti
        const sl = elipsoid([0, 0, -0.03 * H], [L.r[0] + g + t * 0.5, 0.6 * H, 0.52 * H]);
        casti.push((x, y, z) => max(abs(sl(x, y, z)) - t * 0.5, abs(z - 0.06 * H) - 0.13 * H, y - (y0 + sk * z) - 0.02 * H, -0.3 * H - y));
      }
      if (p.styl === 'rohata') {      // vikinské rohy z boku
        const b = naLebce({ c: L.c, r: L.r.map(v => v + g + t) }, [0.75, 0.45, 0.05]);
        casti.push(zrcadloX(retez(u => plus(b, [0.28 * H * u, 0.2 * H * u * u + 0.04 * H * u, 0.04 * H * u]), u => 0.075 * H * (1 - u) + 0.008 * H, 10)));
      }
      if (p.styl === 'hreben') {      // hřeben přes temeno
        const e = elipsoid(L.c, [L.r[0], L.r[1] + g + t + 0.1 * H, L.r[2] + g + t + 0.06 * H]);
        casti.push((x, y, z) => max(abs(x) - 0.018 * H, e(x, y, z), L.c[1] + 0.02 * H - y));
      }
      if (casti.length) { const g0 = f, sj = sjed(0.012 * H, ...casti); f = (x, y, z) => smin(g0(x, y, z), sj(x, y, z), 0.012 * H); }
      // výřezy pro uši (uši hlavy z generátoru vystupují za lebku)
      const usi = zrcadloX(elipsoid([L.r[0] + 0.03 * H, -0.005 * H, -0.03 * H], [0.09 * H, 0.165 * H, 0.105 * H])), g1 = f;
      f = (x, y, z) => smax(g1(x, y, z), -usi(x, y, z), 0.012 * H);
      return { f, obal: obalHlavy(H, 0.1 * H) };
    },
  };

  /* ---------- vlasy ---------- */
  D.vlasy = {
    nazev: 'Vlasy', ikona: '💇', soumerny: true, doplnek: true, tesnyObal: true, popis: 'Účes na hlavu z generátoru – vrstva s prameny',
    parametry: [
      { id: 'styl', nazev: 'Účes', typ: 'volba', volby: [['kratke', 'Krátké', '✂️'], ['dlouhe', 'Dlouhé', '💁'], ['culik', 'Culík', '🎀'], ['drdol', 'Drdol', '🧅'], ['cirokese', 'Číro', '🦔']], vych: 'kratke', nahodne: false },
      ...PARAM_HLAVA,
      { id: 'objem', nazev: 'Objem (tloušťka)', min: 0.02, max: 0.12, krok: 0.005, vych: 0.05 },
      { id: 'prameny', nazev: 'Prameny', min: 0, max: 1, krok: 0.01, vych: 0.6 },
      { id: 'delka', nazev: 'Délka (dlouhé, culík)', min: 0.4, max: 1.6, krok: 0.01, vych: 1 },
      { id: 'cela', nazev: 'Linie vlasů na čele', min: -1, max: 1, krok: 0.01, vych: 0 },
    ],
    tvar(p, r) {
      const L = lebka(p), H = L.H, t = p.objem * H, n = S.fbm(S.smichej(r.semeno, 61), 3);
      const vrstva = elipsoid(L.c, L.r.map(v => v + t));
      // linie vlasů: vpředu na čele, po stranách nad ušima, vzadu na šíji
      const linie = (x, y, z) => -0.02 * H + 0.04 * H * p.cela + 0.62 * z + 0.95 * x * x / H - y;      // > 0 = bez vlasů
      // prameny: rýhy od temene (vír vzadu nahoře) dolů po hlavě + šum
      const vir = [0, 0.42 * H, -0.18 * H], k = 34;
      const pram = (x, y, z) => {
        // pramínky jako rýhy od víru (úhel kolem něj), jen mírně zvlněné; |x| → souměrné
        const ax = abs(x), a = atan2(ax - vir[0], z - vir[2]) + 0.18 * n(ax * 2.5 / H, y * 2.5 / H, z * 2.5 / H);
        const v = 0.5 + 0.5 * sin(k * a);
        return p.prameny * t * 0.3 * v * v + 0.04 * t * n(ax * 5 / H, y * 5 / H, z * 5 / H);
      };
      let zaklad = (x, y, z) => smax(vrstva(x, y, z) + pram(x, y, z), linie(x, y, z), 0.03 * H);
      const casti = [];
      if (p.styl === 'cirokese') {    // řada zploštělých ostnů po středu hlavy od čela k týlu + strniště
        const ostny = [];
        for (let i = 0; i < 7; i++) {
          const fi = 0.32 * PI - i / 6 * 1.05 * PI, d = [0, cos(fi), sin(fi)], b = naLebce(L, d), nn = nrm([0, (b[1] - L.c[1]) / L.r[1] ** 2, (b[2] - L.c[2]) / L.r[2] ** 2]);
          const vys = (0.14 + 0.06 * sin(i / 6 * PI)) * H * (0.6 + 0.6 * p.delka);
          ostny.push(kapsle(plus(b, krat(nn, -0.03 * H)), plus(b, krat(nn, vys), [0, 0, -0.05 * H]), 0.07 * H, 0.008 * H));
        }
        const hreb = (x, y, z) => { let d = Infinity; for (const f of ostny) d = smin(d, f(x, y, z), 0.04 * H); return d; };
        zaklad = zplosti(hreb, 0, 0, 2.6);
        casti.push((x, y, z) => smax(vrstva(x, y, z) - t * 0.7, linie(x, y, z), 0.02 * H));        // strniště
      }
      if (p.styl === 'dlouhe') {      // závoj vlasů vzadu a po stranách až na ramena
        const dole = -0.35 * H - 0.55 * H * p.delka, zav = zrcadloX(retez(u => [0.2 * H + 0.06 * H * u, 0.05 * H + (dole - 0.05 * H) * u, -0.16 * H - 0.08 * H * u], u => 0.17 * H * (1 - 0.35 * u), 6));
        const stred = retez(u => [0, 0.05 * H + (dole - 0.05 * H) * u, -0.3 * H - 0.05 * H * u], u => 0.2 * H * (1 - 0.3 * u), 6);
        const zav2 = (x, y, z) => smax(min(zav(x, y, z), stred(x, y, z)) + pram(x, y * 0.4, z), z - 0.12 * H + 0.15 * (y - dole) * 0, 0.04 * H);
        casti.push(zplosti(zav2, 2, -0.25 * H, 1.6));
      }
      if (p.styl === 'culik') {
        casti.push(koule([0, 0.14 * H, -0.5 * H - t * 0.6], 0.07 * H));                               // gumička
        casti.push(retez(u => [0, 0.14 * H - 0.75 * H * p.delka * u, -0.55 * H - t - 0.12 * H * sin(u * PI * 0.8)], u => 0.085 * H * (1 - 0.6 * u) + 0.01 * H, 10));
      }
      if (p.styl === 'drdol') { const dr = koule([0, 0.36 * H, -0.36 * H], 0.16 * H); casti.push((x, y, z) => dr(x, y, z) + 0.1 * t * sin(18 * atan2(abs(x), y - 0.36 * H))); }
      const f = casti.length ? (() => { const sj = sjed(0.04 * H, ...casti); return (x, y, z) => smin(zaklad(x, y, z), sj(x, y, z), 0.04 * H); })() : zaklad;
      return { f, obal: { min: [-0.6 * H, -0.5 * H - 0.9 * H * p.delka, -0.75 * H - 0.3 * H * p.delka], max: [0.6 * H, 0.75 * H, 0.6 * H] } };
    },
  };

  /* ---------- rohy ---------- */
  D.rohy = {
    nazev: 'Rohy', ikona: '🐏', soumerny: true, doplnek: true, tesnyObal: true, popis: 'Pár rohů (jednorožec: jeden) přisazený na lebku',
    parametry: [
      { id: 'styl', nazev: 'Druh', typ: 'volba', volby: [['beran', 'Beraní', '🐏'], ['byk', 'Býčí', '🐂'], ['koza', 'Kozí', '🐐'], ['dabel', 'Ďábelské', '😈'], ['jednorozec', 'Jednorožec', '🦄']], vych: 'beran', nahodne: false },
      ...PARAM_HLAVA,
      { id: 'delka', nazev: 'Délka', min: 0.5, max: 2, krok: 0.01, vych: 1 },
      { id: 'sila', nazev: 'Síla', min: 0.6, max: 1.6, krok: 0.01, vych: 1 },
      { id: 'rozestup', nazev: 'Rozestup', min: 0.6, max: 1.4, krok: 0.01, vych: 1 },
      { id: 'sklon', nazev: 'Sklon dozadu', min: -1, max: 1, krok: 0.01, vych: 0 },
      { id: 'vrubky', nazev: 'Vroubkování', min: 0, max: 1, krok: 0.01, vych: 0.4 },
    ],
    tvar(p) {
      const L = lebka(p), H = L.H, Ld = p.delka, sila = p.sila, zub = u => 1 + 0.12 * p.vrubky * sin(u * 60);
      const out = [1, 0, 0], up = [0, 1, 0], back = [0, 0, -1];
      let roh, jeden = false;
      const b = naLebce(L, [0.42 * p.rozestup, 0.85, 0.32 - 0.35 * p.sklon]), zap = krat(nrm(plus(b, krat(L.c, -1))), -0.04 * H), b0 = plus(b, zap);
      if (p.styl === 'beran') {
        // spirála v rovině boku hlavy (osa X) se středem nad uchem, vně lebky: dozadu, dolů, dopředu
        const C = [L.r[0] * 0.95 + 0.06 * H * Ld, 0.06 * H, -0.06 * H], fi0 = atan2(b0[2] - C[2], b0[1] - C[1]), rho0 = hypot(b0[1] - C[1], b0[2] - C[2]) * (0.75 + 0.25 * Ld);
        roh = retez(u => { const fi = fi0 - 2.1 * PI * u, rho = rho0 * (1 - 0.55 * u); return [b0[0] + (C[0] + 0.1 * H * Ld - b0[0]) * min(1, u * 2.5), C[1] + rho * cos(fi), C[2] + rho * sin(fi)]; },
          u => (0.085 * H * (1 - 0.7 * u) + 0.014 * H) * sila * zub(u), 26);
      } else if (p.styl === 'byk') {
        roh = retez(u => plus(b0, krat(out, 0.42 * H * Ld * u), krat(up, 0.3 * H * Ld * u * u - 0.04 * H * u), krat(back, -0.06 * H * Ld * u * u + 0.08 * H * p.sklon * u)),
          u => (0.08 * H * (1 - u) + 0.01 * H) * sila * zub(u), 14);
      } else if (p.styl === 'koza') {
        roh = retez(u => plus(b0, krat(up, 0.4 * H * Ld * sin(u * 1.25)), krat(back, 0.4 * H * Ld * (1 - cos(u * 1.25))), krat(out, 0.06 * H * Ld * u)),
          u => (0.06 * H * (1 - u) + 0.008 * H) * sila * zub(u), 14);
      } else if (p.styl === 'dabel') {
        roh = retez(u => plus(b0, krat(out, 0.06 * H * Ld * u), krat(up, 0.22 * H * Ld * u), krat(back, 0.06 * H * Ld * u * u - 0.04 * H * u)),
          u => (0.05 * H * (1 - u) + 0.005 * H) * sila * zub(u), 10);
      } else {                         // jednorožec: uprostřed čela, šroubovice
        jeden = true;
        const z0 = naLebce(L, [0, 0.55, 0.85 + 0.2 * p.sklon]), sm = nrm([0, 0.75, 0.66]);
        roh = (x, y, z) => {
          const v = [x - z0[0], y - z0[1], z - z0[2]], l = 0.55 * H * Ld, u = max(0, min(1, (v[0] * sm[0] + v[1] * sm[1] + v[2] * sm[2]) / l));
          const q = plus(z0, krat(sm, u * l)), d = hypot(x - q[0], y - q[1], z - q[2]), a = atan2(x - q[0], (y - q[1]) * sm[2] - (z - q[2]) * sm[1]);
          return d - (0.065 * H * (1 - u) + 0.006 * H) * sila * (1 + 0.15 * p.vrubky * sin(a * 2 + u * 40));
        };
        roh = ((g) => (x, y, z) => g(x, y, z) * 0.7)(roh);
      }
      const f = jeden ? roh : zrcadloX(roh);
      return { soumerny: !jeden, f, obal: { min: [-0.9 * H * Ld, 0, -0.75 * H * Ld - 0.2 * H], max: [0.9 * H * Ld, 0.6 * H + 0.6 * H * Ld, 0.6 * H + 0.4 * H * Ld] } };
    },
  };

  /* ---------- uši ---------- */
  D.usi = {
    nazev: 'Uši', ikona: '🧝', soumerny: true, doplnek: true, tesnyObal: true, popis: 'Elfí uši místo lidských, nebo zvířecí uši na temeno',
    parametry: [
      { id: 'styl', nazev: 'Druh', typ: 'volba', volby: [['elfi', 'Elfí', '🧝'], ['kocici', 'Kočičí', '🐱'], ['vlci', 'Vlčí', '🐺'], ['netopyri', 'Netopýří', '🦇']], vych: 'elfi', nahodne: false },
      ...PARAM_HLAVA,
      { id: 'delka', nazev: 'Délka', min: 0.6, max: 1.8, krok: 0.01, vych: 1 },
      { id: 'sirka', nazev: 'Šířka', min: 0.6, max: 1.5, krok: 0.01, vych: 1 },
      { id: 'sklon', nazev: 'Sklon dozadu', min: -1, max: 1, krok: 0.01, vych: 0.3 },
    ],
    tvar(p) {
      const L = lebka(p), H = L.H, Ld = p.delka, sw = p.sirka;
      let ucho;
      if (p.styl === 'elfi') {
        // list z boku hlavy (místo lidského ucha), špička dozadu nahoru; plochý podél X, miska vně
        const xe = L.r[0] + 0.01 * H, list = u => [xe + 0.06 * H * u, -0.1 * H + 0.48 * H * Ld * u, -0.02 * H - (0.12 + 0.12 * p.sklon) * H * Ld * u];
        const plny = retez(list, u => (0.1 * H * sw * (1 - u * u * 0.9) * (u < 0.15 ? 0.7 + 2 * u : 1)) + 0.004 * H, 12);
        const miska = retez(u => plus(list(u * 0.85 + 0.05), [0.04 * H, 0, 0.01 * H]), u => 0.07 * H * sw * (1 - u * 0.9), 10);
        const z = (x, y, z) => smax(plny(x, y, z), -miska(x, y, z), 0.01 * H);
        ucho = zplosti(z, 0, xe + 0.02 * H, 2.6);
      } else {
        // zvířecí na temeně: kužel zploštělý zepředu dozadu, vpředu prohlubeň
        const b = naLebce(L, [0.55, 0.85, -0.05]), smer = nrm([0.35 - (p.styl === 'netopyri' ? -0.25 : 0), 1, -0.25 * p.sklon]);
        const vys = (p.styl === 'vlci' ? 0.38 : p.styl === 'netopyri' ? 0.42 : 0.26) * H * Ld, r0 = (p.styl === 'netopyri' ? 0.17 : 0.13) * H * sw;
        const spicka = plus(b, krat(smer, vys)), pl = kapsle(plus(b, krat(smer, -0.04 * H)), spicka, r0, p.styl === 'netopyri' ? 0.04 * H : 0.01 * H);
        const dut = kapsle(plus(b, krat(smer, 0.04 * H), [0, 0, 0.06 * H]), plus(spicka, krat(smer, -0.05 * H), [0, 0, 0.05 * H]), r0 * 0.7, 0.008 * H);
        ucho = zplosti((x, y, z) => smax(pl(x, y, z), -dut(x, y, z), 0.01 * H), 2, b[2], 2.2);
      }
      return { f: zrcadloX(ucho), obal: { min: [-0.85 * H, -0.3 * H, -0.7 * H], max: [0.85 * H, 0.55 * H + 0.55 * H * Ld, 0.5 * H] } };
    },
  };

  /* ---------- křídla ---------- */
  D.kridla = {
    nazev: 'Křídla', ikona: '🦇', soumerny: true, tesnyObal: true, popis: 'Pár křídel – na záda postavy nebo tvora (Q přesune)',
    parametry: [
      { id: 'styl', nazev: 'Druh', typ: 'volba', volby: [['netopyri', 'Netopýří', '🦇'], ['draci', 'Dračí', '🐉'], ['pteri', 'Ptačí', '🪽']], vych: 'netopyri', nahodne: false },
      { id: 'velikost', nazev: 'Rozpětí (mm)', min: 40, max: 300, krok: 1, vych: 120, nahodne: false },
      { id: 'rozevreni', nazev: 'Rozevření', min: 0.4, max: 1, krok: 0.01, vych: 0.8 },
      { id: 'zdvih', nazev: 'Zdvih', min: -0.3, max: 0.6, krok: 0.01, vych: 0.2 },
      { id: 'prohnuti', nazev: 'Prohnutí dozadu', min: 0, max: 1, krok: 0.01, vych: 0.4 },
      { id: 'tloustka', nazev: 'Tloušťka blány / per (mm)', min: 0.6, max: 3, krok: 0.1, vych: 1.2 },
    ],
    tvar(p) {
      const Sx = p.velikost / 2, t = p.tloustka, roz = p.rozevreni, zd = p.zdvih;
      const zc = x => -0.05 * Sx - 0.25 * Sx * p.prohnuti * (x / Sx) ** 2;      // prohnutí roviny křídla
      const B = (x, y) => [x, y, zc(x)];
      const kost = (r1, r2, ...body) => { const c = []; for (let i = 0; i + 1 < body.length; i++) c.push(kapsle(body[i], body[i + 1], i ? r2 : r1, r2)); return (x, y, z) => { let d = Infinity; for (const f of c) d = min(d, f(x, y, z)); return d; }; };
      const rameno = [0.04 * Sx, 0], loket = [0.3 * Sx, (0.12 + 0.2 * zd) * Sx], zapesti = [0.52 * Sx, (0.22 + 0.4 * zd) * Sx];
      const casti = [kapsle([0, 0, zc(0)], B(...rameno), 0.045 * Sx), kost(0.035 * Sx, 0.022 * Sx, B(...rameno), B(...loket), B(...zapesti))];
      if (p.styl === 'pteri') {
        // ptačí: pera = zploštělé kapsle; ruční letky z konce, loketní podél předloktí
        const ruka = [0.75 * Sx, (0.2 + 0.45 * zd) * Sx]; casti.push(kost(0.02 * Sx, 0.014 * Sx, B(...zapesti), B(...ruka)));
        const per = [];
        for (let i = 0; i < 14; i++) {     // letky od špičky ruky po rameno (vějíř, překrývají se)
          const u = i / 13, kor = u < 0.45 ? [ruka[0] + (zapesti[0] - ruka[0]) * u / 0.45, ruka[1] + (zapesti[1] - ruka[1]) * u / 0.45]
            : [zapesti[0] + (rameno[0] + 0.06 * Sx - zapesti[0]) * (u - 0.45) / 0.55, zapesti[1] + (rameno[1] - zapesti[1]) * (u - 0.45) / 0.55];
          const ang = -0.05 - (1.25 + 0.35 * roz) * min(1, u * 1.6) * roz, delka = (0.52 - 0.2 * u) * Sx, sp = [kor[0] + cos(ang) * delka, kor[1] + sin(ang) * delka];
          per.push(kapsle(B(...kor), B(...sp), 0.075 * Sx, 0.035 * Sx));
        }
        const pera = (x, y, z) => { let d = Infinity; for (const f of per) d = smin(d, f(x, y, z), 0.01 * Sx); return d; };
        casti.push(zplosti(pera, 2, zc(0.4 * Sx), 0.05 * Sx / max(0.3, t)));
        casti.push(zplosti(elipsoid([0.3 * Sx, (0.06 + 0.2 * zd) * Sx, zc(0.3 * Sx)], [0.3 * Sx, 0.12 * Sx, 0.06 * Sx]), 2, zc(0.3 * Sx), 1.5));   // krovky
      } else {
        // netopýří / dračí: prsty ze zápěstí, mezi nimi blána (mnohoúhelník) s vykrojenými okraji
        const prsty = [], uhly = [0.75, 0.25, -0.25, -0.7].map(a => a * roz + 0.15 * zd), delky = [0.5, 0.55, 0.45, 0.38];
        for (let i = 0; i < 4; i++) prsty.push([zapesti[0] + cos(uhly[i]) * delky[i] * Sx, zapesti[1] + sin(uhly[i]) * delky[i] * Sx]);
        for (const q of prsty) casti.push(kost(0.016 * Sx, 0.006 * Sx, B(...zapesti), B(...q)));
        const telo = [0.06 * Sx, -0.42 * Sx * (0.6 + 0.4 * roz)];
        const V = [rameno, loket, zapesti, ...prsty, telo, [0.03 * Sx, -0.05 * Sx]], poly = mnohouhelnik(V);
        // vykrojení mezi špičkami prstů a k tělu
        const okraje = [[prsty[0], prsty[1]], [prsty[1], prsty[2]], [prsty[2], prsty[3]], [prsty[3], telo]].map(([a, b]) => {
          const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = hypot(b[0] - a[0], b[1] - a[1]), nn = [b[1] - a[1], -(b[0] - a[0])].map(v => v / (l || 1));
          const ven = (m[0] - zapesti[0]) * nn[0] + (m[1] - zapesti[1]) * nn[1] > 0 ? 1 : -1;
          return [m[0] + nn[0] * ven * 0.55 * l, m[1] + nn[1] * ven * 0.55 * l, 0.68 * l];
        });
        const blana = (x, y, z) => {
          let d2 = poly(x, y);
          for (const [cx, cy, r] of okraje) d2 = max(d2, r - hypot(x - cx, y - cy));
          return max(d2, abs(z - zc(x)) - t / 2);
        };
        casti.push(blana);
        if (p.styl === 'draci') {       // drápek na palci a ostny podél ramene
          casti.push(kapsle(B(...zapesti), B(zapesti[0] + 0.02 * Sx, zapesti[1] + 0.12 * Sx), 0.02 * Sx, 0.004 * Sx));
          for (let i = 1; i <= 3; i++) { const u = i / 4, q = [rameno[0] + (loket[0] - rameno[0]) * u, rameno[1] + (loket[1] - rameno[1]) * u]; casti.push(kapsle(B(...q), B(q[0] - 0.02 * Sx, q[1] + 0.06 * Sx), 0.018 * Sx, 0.003 * Sx)); }
        }
      }
      const kr = sjed(0.012 * Sx, ...casti);
      return { f: zrcadloX(kr), obal: { min: [-1.05 * Sx, -0.6 * Sx, -0.45 * Sx], max: [1.05 * Sx, 0.75 * Sx, 0.15 * Sx] } };
    },
  };

  G.retez = retez;
})();
