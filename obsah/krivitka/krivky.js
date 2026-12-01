/* Křivítka – křivky (bez DOM, běží i v node): definice typů, vzorkování po délce oblouku, křivost, zlomy,
   samoprotnutí, značky (vrcholy, ohniska, asymptoty, střed), rovnice a obrysy šablon (French curve, elipsy).
   Všechny rozměry v mm, křivka v rovině XY, parametr roste ve směru vzorků. Křivost se znaménkem: κ > 0 = zatáčí doleva. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const V = uzel ? require('./vyrazy.js') : window.KRIV_VYRAZ;
  const TAU = 2 * Math.PI, rad = x => x * Math.PI / 180;
  const fmt = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d).replace(/\.?0+$/, '').replace('.', ',').replace(/^-0$/, '0') : '–');

  const TYPY = {
    parabola: 'parabola', elipsa: 'elipsa (oblouk)', hyperbola: 'hyperbola (pravá větev)',
    archimedes: 'Archimédova spirála', logspirala: 'logaritmická spirála', klotoida: 'klotoida (Eulerova spirála)',
    bezier: 'Bézierova křivka', spline: 'lodní křivítko (spline bodů)', funkce: 'funkce y = f(x)', param: 'parametricky x(t), y(t)',
  };

  /** „0,0; 40,60; 120 60“ → body (páry oddělené středníkem nebo novým řádkem, souřadnice čárkou nebo mezerou, desetinná tečka). */
  function ctiBody(text, min = 2, max = 20) {
    const body = [], chyby = [];
    for (const kus of String(text || '').split(/[;\n]+/).map(s => s.trim()).filter(Boolean)) {
      const c = kus.split(/[\s,]+/).filter(Boolean).map(Number);
      if (c.length !== 2 || !c.every(Number.isFinite) || c.some(v => Math.abs(v) > 2000)) { chyby.push(kus); continue; }
      body.push(c);
    }
    return { body: body.slice(0, max), chyby, malo: body.length < min, navic: Math.max(0, body.length - max) };
  }

  /** Přirozený kubický spline (parametr = délka tětiv) – vrací bod(u), u ∈ [0, 1]. */
  function spline(B) {
    const n = B.length, t = [0];
    for (let i = 1; i < n; i++) t.push(t[i - 1] + Math.max(1e-9, Math.hypot(B[i][0] - B[i - 1][0], B[i][1] - B[i - 1][1])));
    const T = t[n - 1];
    const koef = osa => {          // druhé derivace přirozeného splinu (Thomasův algoritmus)
      const y = B.map(b => b[osa]), M = new Array(n).fill(0);
      if (n < 3) return M;
      const a = [], bb = [], c = [], d = [];
      for (let i = 1; i < n - 1; i++) {
        const h0 = t[i] - t[i - 1], h1 = t[i + 1] - t[i];
        a.push(h0); bb.push(2 * (h0 + h1)); c.push(h1); d.push(6 * ((y[i + 1] - y[i]) / h1 - (y[i] - y[i - 1]) / h0));
      }
      const m = bb.length;
      for (let i = 1; i < m; i++) { const w = a[i] / bb[i - 1]; bb[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; }
      const x = new Array(m);
      x[m - 1] = d[m - 1] / bb[m - 1];
      for (let i = m - 2; i >= 0; i--) x[i] = (d[i] - c[i] * x[i + 1]) / bb[i];
      for (let i = 0; i < m; i++) M[i + 1] = x[i];
      return M;
    };
    const Mx = koef(0), My = koef(1);
    return u => {
      const tt = Math.min(T, Math.max(0, u * T));
      let i = 0;
      while (i < n - 2 && tt > t[i + 1]) i++;
      const h = t[i + 1] - t[i], A = (t[i + 1] - tt) / h, Bv = (tt - t[i]) / h;
      const s = (M, osa) => A * B[i][osa] + Bv * B[i + 1][osa] + ((A ** 3 - A) * M[i] + (Bv ** 3 - Bv) * M[i + 1]) * h * h / 6;
      return [s(Mx, 0), s(My, 1)];
    };
  }
  /** Bézierova křivka libovolného stupně (de Casteljau). */
  const bezier = B => u => {
    const q = B.map(b => b.slice());
    for (let k = q.length - 1; k > 0; k--) for (let i = 0; i < k; i++) { q[i][0] += (q[i + 1][0] - q[i][0]) * u; q[i][1] += (q[i + 1][1] - q[i][1]) * u; }
    return q[0];
  };

  /** Klotoida s parametrem A: x = ∫ cos(σ²/2A²), y = ∫ sin(σ²/2A²) od 0, vzorky po délce h (Simpson po krocích). */
  function klotoidaVzorky(A, s0, s1, h) {
    const n = Math.max(2, Math.ceil((s1 - s0) / h)), dh = (s1 - s0) / n, out = [];
    const fx = s => Math.cos(s * s / (2 * A * A)), fy = s => Math.sin(s * s / (2 * A * A));
    const integ = (a, b) => { const m = (a + b) / 2, k = (b - a) / 6; return [k * (fx(a) + 4 * fx(m) + fx(b)), k * (fy(a) + 4 * fy(m) + fy(b))]; };
    // bod v s0: integrál od 0 do s0 (jemně)
    let x = 0, y = 0;
    const kroku = Math.max(1, Math.ceil(Math.abs(s0) / 0.05));
    for (let i = 0; i < kroku; i++) { const a = s0 * i / kroku, b = s0 * (i + 1) / kroku, d = integ(a, b); x += d[0]; y += d[1]; }
    out.push([x, y]);
    for (let i = 0; i < n; i++) {
      const a = s0 + i * dh, sub = Math.max(1, Math.ceil(dh / 0.05));
      for (let k = 0; k < sub; k++) { const d = integ(a + dh * k / sub, a + dh * (k + 1) / sub); x += d[0]; y += d[1]; }
      out.push([x, y]);
    }
    return out;
  }

  /** Definice křivky z projektu: {u0, u1, bod(u)} nebo {vzorky(h)}; při chybě {chyba, pole}. */
  function definice(p) {
    const typ = p.krivka.typ;
    if (typ === 'parabola') {
      const q = p.parabola, f = q.f;
      if (q.x1 <= q.x0) return { chyba: 'Parabola: konec x musí být větší než začátek.', pole: ['parabola.x0', 'parabola.x1'] };
      return { u0: q.x0, u1: q.x1, bod: x => [x, x * x / (4 * f)] };
    }
    if (typ === 'elipsa') {
      const q = p.elipsa;
      if (q.t1 <= q.t0) return { chyba: 'Elipsa: koncový úhel musí být větší než počáteční.', pole: ['elipsa.t0', 'elipsa.t1'] };
      if (q.t1 - q.t0 > 360) return { chyba: 'Elipsa: oblouk nejvýš 360°.', pole: ['elipsa.t1'] };
      return { u0: rad(q.t0), u1: rad(q.t1), bod: t => [q.a * Math.cos(t), q.b * Math.sin(t)] };
    }
    if (typ === 'hyperbola') {
      const q = p.hyperbola;
      if (q.y1 <= q.y0) return { chyba: 'Hyperbola: konec y musí být větší než začátek.', pole: ['hyperbola.y0', 'hyperbola.y1'] };
      return { u0: Math.asinh(q.y0 / q.b), u1: Math.asinh(q.y1 / q.b), bod: u => [q.a * Math.cosh(u), q.b * Math.sinh(u)] };
    }
    if (typ === 'archimedes') {
      const q = p.archimedes;
      if (q.o1 <= q.o0) return { chyba: 'Spirála: konec musí být za začátkem (otáčky).', pole: ['archimedes.o0', 'archimedes.o1'] };
      return { u0: q.o0, u1: q.o1, bod: u => { const r = q.r0 + q.krok * u, a = TAU * u; return [r * Math.cos(a), r * Math.sin(a)]; } };
    }
    if (typ === 'logspirala') {
      const q = p.logspirala;
      if (q.o1 <= q.o0) return { chyba: 'Spirála: konec musí být za začátkem (otáčky).', pole: ['logspirala.o0', 'logspirala.o1'] };
      return { u0: q.o0, u1: q.o1, bod: u => { const r = q.r0 * Math.pow(q.rust, u), a = TAU * u; return [r * Math.cos(a), r * Math.sin(a)]; } };
    }
    if (typ === 'klotoida') {
      const q = p.klotoida;
      if (q.s1 <= q.s0) return { chyba: 'Klotoida: konec délky musí být větší než začátek.', pole: ['klotoida.s0', 'klotoida.s1'] };
      return { vzorky: h => klotoidaVzorky(q.A, q.s0, q.s1, h) };
    }
    if (typ === 'bezier' || typ === 'spline') {
      const q = p[typ], c = ctiBody(q.body, typ === 'bezier' ? 3 : 3, typ === 'bezier' ? 8 : 20);
      if (c.chyby.length) return { chyba: `Body: neplatná položka „${c.chyby[0]}“ (zápis x,y; x,y; … s desetinnou tečkou, |x|, |y| ≤ 2000).`, pole: [typ + '.body'] };
      if (c.malo) return { chyba: `Zadejte aspoň 3 body (${typ === 'bezier' ? 'řídicí body Bézierovy křivky' : 'body, kterými spline prochází'}).`, pole: [typ + '.body'] };
      const r = typ === 'bezier' ? { u0: 0, u1: 1, bod: bezier(c.body) } : { u0: 0, u1: 1, bod: spline(c.body) };
      r.ridici = c.body; r.navic = c.navic;
      return r;
    }
    if (typ === 'funkce') {
      const q = p.funkce, a = V.hodnota(q.x0), b = V.hodnota(q.x1), f = V.preloz(q.fx, ['x']);
      if (f.chyba) return { chyba: 'y = f(x): ' + V.ukazChybu(q.fx, f), pole: ['funkce.fx'] };
      if (a.chyba || b.chyba) return { chyba: `Rozsah x: ${a.chyba || b.chyba}`, pole: [a.chyba ? 'funkce.x0' : 'funkce.x1'] };
      if (b.h <= a.h) return { chyba: 'Rozsah x: konec musí být větší než začátek.', pole: ['funkce.x0', 'funkce.x1'] };
      return { u0: a.h, u1: b.h, bod: x => [x, f.f(x)] };
    }
    if (typ === 'param') {
      const q = p.param, a = V.hodnota(q.t0), b = V.hodnota(q.t1), fx = V.preloz(q.xt, ['t']), fy = V.preloz(q.yt, ['t']);
      if (fx.chyba) return { chyba: 'x(t): ' + V.ukazChybu(q.xt, fx), pole: ['param.xt'] };
      if (fy.chyba) return { chyba: 'y(t): ' + V.ukazChybu(q.yt, fy), pole: ['param.yt'] };
      if (a.chyba || b.chyba) return { chyba: `Rozsah t: ${a.chyba || b.chyba}`, pole: [a.chyba ? 'param.t0' : 'param.t1'] };
      if (b.h <= a.h) return { chyba: 'Rozsah t: konec musí být větší než začátek.', pole: ['param.t0', 'param.t1'] };
      return { u0: a.h, u1: b.h, bod: t => [fx.f(t), fy.f(t)] };
    }
    return { chyba: 'Neznámý typ křivky.', pole: ['krivka.typ'] };
  }

  /** Vzorky po délce oblouku s krokem ≈ h: body leží přesně na křivce (parametr dohledaný z husté tabulky). */
  function vzorkuj(def, h = 0.2) {
    if (def.vzorky) return { body: def.vzorky(h) };
    const N = 16000, U = new Float64Array(N + 1), S = new Float64Array(N + 1), seg = new Float64Array(N);
    let pred = null;
    for (let i = 0; i <= N; i++) {
      const u = def.u0 + (def.u1 - def.u0) * i / N, b = def.bod(u);
      U[i] = u;
      if (!Number.isFinite(b[0]) || !Number.isFinite(b[1])) return { chyba: `Křivka není definovaná v bodě parametru ${fmt(u, 3)} (dělení nulou, odmocnina ze záporného čísla…).` };
      if (Math.abs(b[0]) > 5000 || Math.abs(b[1]) > 5000) return { chyba: `Křivka utíká do nekonečna (u parametru ${fmt(u, 3)} je ${fmt(b[0], 0)}, ${fmt(b[1], 0)} mm).` };
      if (pred) { seg[i - 1] = Math.hypot(b[0] - pred[0], b[1] - pred[1]); S[i] = S[i - 1] + seg[i - 1]; }
      pred = b;
    }
    const L = S[N];
    if (!(L > 0)) return { chyba: 'Křivka má nulovou délku.' };
    const serazene = Array.from(seg).sort((a, b) => a - b), median = serazene[N >> 1];
    for (let i = 0; i < N; i++) if (seg[i] > 1 && seg[i] > 40 * Math.max(median, L / N)) return { chyba: `Křivka je nespojitá (skok ${fmt(seg[i], 1)} mm u parametru ${fmt(U[i], 3)}).` };
    const M = Math.min(12000, Math.max(60, Math.ceil(L / h))), body = [];
    let j = 0;
    for (let k = 0; k <= M; k++) {
      const s = L * k / M;
      while (j < N - 1 && S[j + 1] < s) j++;
      const d = S[j + 1] - S[j], f = d > 0 ? (s - S[j]) / d : 0;
      body.push(k === 0 ? def.bod(def.u0) : k === M ? def.bod(def.u1) : def.bod(U[j] + (U[j + 1] - U[j]) * f));
    }
    return { body };
  }

  /** Rozbor lomené čáry: délky, křivost (kružnice třemi body), zlomy, inflexe, samoprotnutí. */
  function analyzuj(body, uzavrena = false) {
    const n = body.length, s = new Float64Array(n), k = new Float64Array(n);
    for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(body[i][0] - body[i - 1][0], body[i][1] - body[i - 1][1]);
    const L = s[n - 1] + (uzavrena ? Math.hypot(body[0][0] - body[n - 1][0], body[0][1] - body[n - 1][1]) : 0);
    const idx = i => (uzavrena ? (i + n) % n : Math.min(n - 1, Math.max(0, i)));
    const uhel = new Float64Array(n), m = Math.max(1, Math.round(0.6 / Math.max(1e-9, L / (n - 1))));   // křivost z bodů ±0,6 mm (potlačí šum vzorkování)
    for (let i = 0; i < n; i++) {
      if (!uzavrena && (i < m || i > n - 1 - m)) {
        if (i === 0 || i === n - 1) continue;
      }
      const mm = uzavrena ? m : Math.min(m, i, n - 1 - i);
      {
        const a = body[idx(i - mm)], b = body[i], c = body[idx(i + mm)];
        const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
        const la = Math.hypot(ux, uy), lb = Math.hypot(vx, vy), lc = Math.hypot(c[0] - a[0], c[1] - a[1]);
        k[i] = la * lb * lc > 1e-12 ? 2 * (ux * vy - uy * vx) / (la * lb * lc) : 0;
      }
      const a = body[idx(i - 1)], b = body[i], c = body[idx(i + 1)];
      const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
      const la = Math.hypot(ux, uy), lb = Math.hypot(vx, vy), lc = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const kr = ux * vy - uy * vx;
      void lc;
      uhel[i] = la * lb > 1e-12 ? Math.atan2(kr, ux * vx + uy * vy) : 0;
    }
    if (!uzavrena && n > 2) { k[0] = k[1]; k[n - 1] = k[n - 2]; }
    // zlomy: ostrý úhel mezi úseky, který nevysvětlí křivost okolí
    const zlomy = [];
    for (let i = 1; i < n - 1; i++) {
      const a = Math.abs(uhel[i]);
      if (a > rad(6) && a > 4 * Math.max(Math.abs(uhel[idx(i - 2)]), Math.abs(uhel[idx(i + 2)]), 1e-6)) zlomy.push({ i, s: s[i], uhel: a * 180 / Math.PI });
    }
    const zlomI = new Set();
    for (const z of zlomy) for (let d = -2; d <= 2; d++) zlomI.add(idx(z.i + d));
    let rhoMin = Infinity, iMin = 0, kMax = 0, inflexi = 0, znam = 0;
    for (let i = 0; i < n; i++) {
      if (zlomI.has(i)) continue;
      const a = Math.abs(k[i]);
      if (a > kMax) { kMax = a; iMin = i; rhoMin = a > 0 ? 1 / a : Infinity; }
      const z = k[i] > 1e-5 ? 1 : k[i] < -1e-5 ? -1 : 0;
      if (z && znam && z !== znam) inflexi++;
      if (z) znam = z;
    }
    return { body, s, kappa: k, L, rhoMin, iMin, kMax, zlomy, inflexi, protnuti: samoprotnuti(body, uzavrena) };
  }

  /** Samoprotnutí lomené čáry (mřížka buněk, nesousední úseky). → [{x, y}] (nejvýš 20). */
  function samoprotnuti(B, uzavrena = false) {
    const n = B.length, m = uzavrena ? n : n - 1, out = [], H = 2, mapa = new Map();
    const klic = (i, j) => i * 100003 + j;
    for (let i = 0; i < m; i++) {
      const a = B[i], b = B[(i + 1) % n];
      const x0 = Math.floor(Math.min(a[0], b[0]) / H), x1 = Math.floor(Math.max(a[0], b[0]) / H);
      const y0 = Math.floor(Math.min(a[1], b[1]) / H), y1 = Math.floor(Math.max(a[1], b[1]) / H);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const kl = klic(x, y); (mapa.get(kl) || mapa.set(kl, []).get(kl)).push(i); }
    }
    const videno = new Set();
    for (const seznam of mapa.values()) {
      for (let p = 0; p < seznam.length; p++) for (let q = p + 1; q < seznam.length; q++) {
        const i = seznam[p], j = seznam[q], d = Math.abs(i - j);
        if (d < 3 || (uzavrena && d > m - 3)) continue;
        const kl = i * m + j;
        if (videno.has(kl)) continue;
        videno.add(kl);
        const a = B[i], b = B[(i + 1) % n], c = B[j], e = B[(j + 1) % n];
        const r = [b[0] - a[0], b[1] - a[1]], s2 = [e[0] - c[0], e[1] - c[1]], den = r[0] * s2[1] - r[1] * s2[0];
        if (Math.abs(den) < 1e-12) continue;
        const t = ((c[0] - a[0]) * s2[1] - (c[1] - a[1]) * s2[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
        if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { out.push({ x: a[0] + t * r[0], y: a[1] + t * r[1], i, j }); if (out.length >= 20) return out; }
      }
    }
    return out;
  }

  /** Douglas–Peucker: indexy bodů, které zůstanou (odchylka ≤ tol), a nejdelší úsek ≤ maxSeg. */
  function zjednodus(B, tol = 0.004, maxSeg = 4) {
    const n = B.length, drz = new Uint8Array(n);
    drz[0] = drz[n - 1] = 1;
    const zas = [[0, n - 1]];
    while (zas.length) {
      const [a, b] = zas.pop();
      if (b - a < 2) continue;
      const A = B[a], C = B[b], dx = C[0] - A[0], dy = C[1] - A[1], l = Math.hypot(dx, dy);
      let nej = -1, dm = -1;
      for (let i = a + 1; i < b; i++) {
        const d = l > 1e-12 ? Math.abs((B[i][0] - A[0]) * dy - (B[i][1] - A[1]) * dx) / l : Math.hypot(B[i][0] - A[0], B[i][1] - A[1]);
        if (d > dm) { dm = d; nej = i; }
      }
      if (dm > tol || l > maxSeg) { drz[nej] = 1; zas.push([a, nej], [nej, b]); }
    }
    const out = [];
    for (let i = 0; i < n; i++) if (drz[i]) out.push(i);
    return out;
  }

  /** Index vzorku nejblíž bodu (x, y). */
  function nejblizsi(B, x, y) {
    let nej = 0, d = Infinity;
    for (let i = 0; i < B.length; i++) { const e = (B[i][0] - x) ** 2 + (B[i][1] - y) ** 2; if (e < d) { d = e; nej = i; } }
    return { i: nej, d: Math.sqrt(d) };
  }

  /** Značky typu: body (vrchol, ohnisko, střed, inflexe), přímky (asymptoty, osa), parametry pro popisek, vrchol pro počátek stupnice. */
  function znacky(p, B) {
    const typ = p.krivka.typ, body = [], primky = [];
    let popis = '', vrchol = null;
    const naKrivce = (x, y) => nejblizsi(B, x, y).d < 0.3;
    if (typ === 'parabola') {
      const f = p.parabola.f;
      if (naKrivce(0, 0)) { body.push({ typ: 'vrchol', x: 0, y: 0, popis: 'V' }); vrchol = [0, 0]; }
      body.push({ typ: 'ohnisko', x: 0, y: f, popis: 'F' });
      primky.push({ typ: 'osa', a: [0, -1000], b: [0, 1000] });
      popis = `F=${fmt(f, 1)}`;
    } else if (typ === 'elipsa') {
      const { a, b } = p.elipsa, c = Math.sqrt(Math.abs(a * a - b * b));
      for (const [x, y] of [[a, 0], [0, b], [-a, 0], [0, -b]]) if (naKrivce(x, y)) { body.push({ typ: 'vrchol', x, y, popis: 'V' }); if (!vrchol) vrchol = [x, y]; }
      if (c > 0.5) for (const z of [1, -1]) body.push({ typ: 'ohnisko', x: a >= b ? z * c : 0, y: a >= b ? 0 : z * c, popis: 'F' });
      body.push({ typ: 'stred', x: 0, y: 0, popis: 'S' });
      popis = `A=${fmt(a, 1)} B=${fmt(b, 1)}`;
    } else if (typ === 'hyperbola') {
      const { a, b } = p.hyperbola, c = Math.hypot(a, b);
      if (naKrivce(a, 0)) { body.push({ typ: 'vrchol', x: a, y: 0, popis: 'V' }); vrchol = [a, 0]; }
      body.push({ typ: 'ohnisko', x: c, y: 0, popis: 'F' });
      body.push({ typ: 'stred', x: 0, y: 0, popis: 'S' });
      for (const z of [1, -1]) primky.push({ typ: 'asymptota', a: [-1000 * a, -1000 * z * b], b: [1000 * a, 1000 * z * b] });
      popis = `A=${fmt(a, 1)} B=${fmt(b, 1)}`;
    } else if (typ === 'archimedes') {
      body.push({ typ: 'stred', x: 0, y: 0, popis: 'S' });
      popis = `K=${fmt(p.archimedes.krok, 1)}`;
    } else if (typ === 'logspirala') {
      body.push({ typ: 'stred', x: 0, y: 0, popis: 'S' });
      popis = `Q=${fmt(p.logspirala.rust, 2)}`;
    } else if (typ === 'klotoida') {
      if (p.klotoida.s0 < 0 && p.klotoida.s1 > 0) { body.push({ typ: 'inflexe', x: 0, y: 0, popis: 'I' }); vrchol = [0, 0]; }
      popis = `A=${fmt(p.klotoida.A, 0)}`;
    } else if (typ === 'bezier' || typ === 'spline') {
      popis = typ === 'bezier' ? 'BEZIER' : 'SPLINE';
    }
    return { body, primky, popis, vrchol };
  }

  /** Rovnice křivky (čitelný text) pro záložku Matematika a výkres. */
  function rovnice(p) {
    const t = p.krivka.typ, q = p[t];
    const r = { parabola: () => [`y = x² / (4f),  f = ${fmt(q.f, 2)} mm (ohnisko F = [0; ${fmt(q.f, 2)}])`, `x ∈ ⟨${fmt(q.x0, 2)}; ${fmt(q.x1, 2)}⟩ mm, vrcholová křivost 1/(2f) → ρ = ${fmt(2 * q.f, 2)} mm`],
      elipsa: () => [`x²/a² + y²/b² = 1,  a = ${fmt(q.a, 2)} mm, b = ${fmt(q.b, 2)} mm`, `x = a·cos t, y = b·sin t,  t ∈ ⟨${fmt(q.t0, 1)}°; ${fmt(q.t1, 1)}°⟩;  ohniska ±${fmt(Math.sqrt(Math.abs(q.a * q.a - q.b * q.b)), 2)} mm;  ρ ve vrcholech b²/a = ${fmt(q.b * q.b / q.a, 2)}, a²/b = ${fmt(q.a * q.a / q.b, 2)} mm`],
      hyperbola: () => [`x²/a² − y²/b² = 1 (x > 0),  a = ${fmt(q.a, 2)} mm, b = ${fmt(q.b, 2)} mm`, `x = a·cosh u, y = b·sinh u,  y ∈ ⟨${fmt(q.y0, 1)}; ${fmt(q.y1, 1)}⟩ mm;  asymptoty y = ±${fmt(q.b / q.a, 4)}·x;  ohnisko [${fmt(Math.hypot(q.a, q.b), 2)}; 0];  ρ ve vrcholu b²/a = ${fmt(q.b * q.b / q.a, 2)} mm`],
      archimedes: () => [`r = r₀ + k·φ/2π,  r₀ = ${fmt(q.r0, 2)} mm, k = ${fmt(q.krok, 2)} mm na otáčku`, `φ ∈ ⟨${fmt(q.o0, 3)}; ${fmt(q.o1, 3)}⟩ otáček (×360°)`],
      logspirala: () => [`r = r₀·q^(φ/2π),  r₀ = ${fmt(q.r0, 2)} mm, q = ${fmt(q.rust, 3)} (zvětšení za otáčku)`, `φ ∈ ⟨${fmt(q.o0, 3)}; ${fmt(q.o1, 3)}⟩ otáček;  úhel stoupání ${fmt(Math.atan(Math.log(q.rust) / TAU) * 180 / Math.PI, 2)}° (stálý)`],
      klotoida: () => [`κ(s) = s / A²,  A = ${fmt(q.A, 2)} mm  (x = ∫cos(s²/2A²) ds, y = ∫sin(s²/2A²) ds)`, `s ∈ ⟨${fmt(q.s0, 1)}; ${fmt(q.s1, 1)}⟩ mm;  ρ na konci = A²/|s| = ${fmt(q.A * q.A / Math.max(Math.abs(q.s0), Math.abs(q.s1)), 2)} mm`],
      bezier: () => [`B(u) = Σ C(n,i)·(1−u)^(n−i)·uⁱ·Pᵢ,  u ∈ ⟨0; 1⟩`, `řídicí body: ${q.body}`],
      spline: () => ['přirozený kubický spline (spojitá 1. a 2. derivace, na koncích křivost 0), parametr = délka tětiv', `body: ${q.body}`],
      funkce: () => [`y = ${q.fx}`, `x ∈ ⟨${q.x0}; ${q.x1}⟩ (x i y v mm)`],
      param: () => [`x(t) = ${q.xt},  y(t) = ${q.yt}`, `t ∈ ⟨${q.t0}; ${q.t1}⟩ (x, y v mm)`] }[t];
    return r ? r() : [];
  }

  /* ---------------- šablony a French curve ---------------- */
  /** Obrys elipsy (poloosy a, b) jako n bodů proti směru hodinek. */
  const elipsaBody = (a, b, n = 0) => {
    const N = n || Math.max(48, Math.min(720, Math.ceil(TAU * Math.max(a, b) / 0.25)));
    return Array.from({ length: N }, (_, i) => { const t = TAU * i / N; return [a * Math.cos(t), b * Math.sin(t)]; });
  };

  /** Klasická sada křivítek – vlastní parametrizace (žádné obrysy výrobců):
      „pás“ = páteř (logaritmická spirála nebo klotoida) obalená proměnnou šířkou w(u) s kulatými konci – obě hrany mají plynule
      se měnící křivost jako u klasického křivítka; „hvězdice“ = r(θ) = 1 + Σ aₖ·cos(kθ + φₖ) protažená (sx, sy) s vydutými úseky.
      Okna jsou menší hvězdice uvnitř (další pracovní hrany). */
  const FRENCH = [
    { id: '1', nazev: 'Ohon', druh: 'pas', patez: 'log', q: 4.2, o0: 0.12, o1: 0.82, w0: 0.34, w1: 0.62,
      okno: { u: 0.8, mer: 0.2, sx: 1, sy: 0.55, h: [[1, 0.22, 0.4], [2, 0.07, 1.8]] } },
    { id: '2', nazev: 'Esíčko', druh: 'pas', patez: 'klotoida', A: 1, s0: -1.95, s1: 1.7, w0: 0.16, w1: 0.2, wm: 0.44,
      okno: { u: 0.47, mer: 0.13, sx: 1, sy: 0.5, h: [[1, 0.2, 2.6], [3, 0.05, 0.5]] } },
    { id: '3', nazev: 'Vlna', druh: 'hvezda', sx: 1, sy: 0.36, h: [[1, 0.2, 0.3], [2, 0.18, 1.9], [3, 0.11, 0.4], [4, 0.04, 2.2]],
      okno: { cx: 0.17, cy: -0.02, mer: 0.26, sx: 1, sy: 0.5, h: [[1, 0.3, 2.6], [3, 0.06, 0.5]] } },
  ];
  function hvezdice(h, sx, sy, N = 1440) {
    const B = [];
    for (let i = 0; i < N; i++) {
      const t = TAU * i / N;
      let r = 1;
      for (const [k, a, f] of h) r += a * Math.cos(k * t + f);
      B.push([r * Math.cos(t) * sx, r * Math.sin(t) * sy]);
    }
    return B;
  }
  /** Pás kolem páteře: levá hrana tam, půlkruh, pravá hrana zpět, půlkruh. → {obrys, patez, w} (proti směru hodinek). */
  function pas(F, N = 5000) {
    let P;
    if (F.patez === 'log') P = Array.from({ length: N + 1 }, (_, i) => { const u = F.o0 + (F.o1 - F.o0) * i / N, r = Math.pow(F.q, u), a = TAU * u; return [r * Math.cos(a), r * Math.sin(a)]; });
    else P = klotoidaVzorky(F.A, F.s0, F.s1, (F.s1 - F.s0) / N);
    const n = P.length, sir = u => (F.wm !== undefined ? (u < 0.5 ? F.w0 + (F.wm - F.w0) * Math.sin(Math.PI * u) : F.w1 + (F.wm - F.w1) * Math.sin(Math.PI * u)) : F.w0 + (F.w1 - F.w0) * u);
    // měřítko šířky: u logaritmické spirály úměrně poloměru (tvar podobný v každém místě), u klotoidy absolutně
    const L = [], R = [], W = [];
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      const u = i / (n - 1), w = (F.patez === 'log' ? Math.hypot(P[i][0], P[i][1]) : 1) * sir(u) / 2;
      W.push(w);
      L.push([P[i][0] - dy / l * w, P[i][1] + dx / l * w]); R.push([P[i][0] + dy / l * w, P[i][1] - dx / l * w]);
    }
    const cap = (c, w, a0, out) => { for (let k = 1; k < 600; k++) { const a = a0 + Math.PI * k / 600; out.push([c[0] + w * Math.cos(a), c[1] + w * Math.sin(a)]); } };
    const out = R.slice();
    const t1 = Math.atan2(P[n - 1][1] - P[n - 2][1], P[n - 1][0] - P[n - 2][0]);
    cap(P[n - 1], W[n - 1], t1 - Math.PI / 2, out);
    for (let i = n - 1; i >= 0; i--) out.push(L[i]);
    const t0 = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]);
    cap(P[0], W[0], t0 + Math.PI / 2, out);
    return { obrys: out, patez: P, w: W };
  }
  /** Přeřadí uzavřený obrys na vzorky ≈ h mm po délce (body na lomené čáře z 1440 hladkých bodů – odchylka < 0,001 mm). */
  function preradUzavreny(B, h) {
    const n = B.length, S = [0];
    for (let i = 1; i <= n; i++) S.push(S[i - 1] + Math.hypot(B[i % n][0] - B[i - 1][0], B[i % n][1] - B[i - 1][1]));
    const L = S[n], M = Math.max(60, Math.ceil(L / h)), out = [];
    let j = 0;
    for (let k = 0; k < M; k++) {
      const s = L * k / M;
      while (S[j + 1] < s) j++;
      const f = (s - S[j]) / (S[j + 1] - S[j]), a = B[j], b = B[(j + 1) % n];
      out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
    return out;
  }
  /** French curve id ('1'–'3') s délkou delka (mm) → {obrys, okna: [obrys], nazev, sirka}; obrys kolem počátku, proti směru hodinek. */
  function french(id, delka, h = 0.25) {
    const F = FRENCH.find(x => x.id === id) || FRENCH[0];
    let B, okno;
    if (F.druh === 'pas') {
      const ps = pas(F), o = F.okno, i = Math.round(o.u * (ps.patez.length - 1)), c = ps.patez[i];
      B = ps.obrys;
      const meritko = ps.w[i] * 2;
      // okno: velikost podle místní šířky pásu, natočené podél páteře
      const a = ps.patez[Math.min(ps.patez.length - 1, i + 1)], z = ps.patez[Math.max(0, i - 1)], uh = Math.atan2(a[1] - z[1], a[0] - z[0]);
      const k = o.mer / 0.2 * meritko * 0.5;
      okno = hvezdice(o.h, o.sx * k, o.sy * k, 1440).map(([x, y]) => [c[0] + x * Math.cos(uh) - y * Math.sin(uh), c[1] + x * Math.sin(uh) + y * Math.cos(uh)]);
    } else {
      B = hvezdice(F.h, F.sx, F.sy, 2880);
      const o = F.okno;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y] of B) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      okno = hvezdice(o.h, o.sx * o.mer, o.sy * o.mer, 1440).map(([x, y]) => [x + o.cx * (x1 - x0), y + o.cy * (x1 - x0)]);
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of B) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    // natočit nejdelším směrem do osy x (pootočení hledané po 1°), pak měřítko na délku
    let nejU = 0, nejS = Infinity;
    for (let d = 0; d < 180; d++) {
      const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      let a0 = Infinity, a1 = -Infinity;
      for (const [x, y] of B) { const v = -s * x + c * y; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
      if (a1 - a0 < nejS) { nejS = a1 - a0; nejU = a; }
    }
    const rot = ([x, y]) => [Math.cos(-nejU) * x - Math.sin(-nejU) * y, Math.sin(-nejU) * x + Math.cos(-nejU) * y];
    B = B.map(rot); okno = okno.map(rot);
    x0 = Infinity; x1 = -Infinity; y0 = Infinity; y1 = -Infinity;
    for (const [x, y] of B) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const m = delka / (x1 - x0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const tr = ([x, y]) => [(x - cx) * m, (y - cy) * m];
    return { obrys: preradUzavreny(B.map(tr), h), okna: [preradUzavreny(okno.map(tr), h)], nazev: F.nazev, sirka: (y1 - y0) * m };
  }

  const API = { TYPY, ctiBody, spline, bezier, klotoidaVzorky, definice, vzorkuj, analyzuj, samoprotnuti, zjednodus, nejblizsi, znacky, rovnice, elipsaBody, FRENCH, french, hvezdice, pas, preradUzavreny };
  if (uzel) module.exports = API; else window.KRIV_KRIVKY = API;
})();
