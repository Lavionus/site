/* ============================================================
   sliceform/geometrie.js – geometrie bez DOM pro Sliceform generátor:
   řez trojúhelníkové sítě rovinou (uzavřené obrysy), 2D booleany a ofset
   přes Clipper (obsah/lib/clipper.min.js), intervaly polygonu na přímce,
   vzdálenost bodu od hranice, zjednodušení obrysu, čárové (jednotahové)
   písmo pro popisky gravírem / plotrem.
   V prohlížeči a workeru window.SLF_GEO (potřebuje ClipperLib), v node require.

   Polygonová sada „komponenty“ = [{v: [[x,y]…] (vnější, CCW), d: [[[x,y]…]…] (díry, CW)}],
   souřadnice v mm.
   ============================================================ */
(function (koren, tovarna) {
  const C = (typeof module !== 'undefined' && module.exports) ? require('../lib/clipper.min.js') : koren.ClipperLib;
  const API = tovarna(C);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else koren.SLF_GEO = API;
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const S = 1e4;   // měřítko Clipperu: 0,1 µm

  /* ---------- vektory ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  /** Rámec plátu: počátek O, osy U (vodorovně v plánu), V (nahoru v plánu), normála N = U × V. */
  function ram(O, U, V) { return { O, U: norm(U), V: norm(V), N: norm(cross(U, V)) }; }
  const do3d = (r, u, v, n = 0) => [r.O[0] + u * r.U[0] + v * r.V[0] + n * r.N[0], r.O[1] + u * r.U[1] + v * r.V[1] + n * r.N[1], r.O[2] + u * r.U[2] + v * r.V[2] + n * r.N[2]];
  const do2d = (r, p) => { const d = sub(p, r.O); return [dot(d, r.U), dot(d, r.V)]; };

  /* ---------- řez sítě rovinou ---------- */
  /**
   * Řez sítě {poz: Float32Array, idx: Uint32Array} rovinou rámce r (rovina N·(x − O) = 0).
   * Vrací {smycky: [[[u,v]…]…] uzavřené obrysy v souřadnicích plátu, otevrenych, segmentu}.
   * Vrcholy přesně v rovině se posunou o nepatrné ε (konzistentně) – smyčky pak zůstanou uzavřené.
   */
  function rezSite(sit, r, volby = {}) {
    const P = sit.poz, I = sit.idx, nV = P.length / 3;
    const N = r.N, O = r.O, eps = volby.eps || 1e-7;
    const s = new Float64Array(nV);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < nV; i++) {
      let d = (P[3 * i] - O[0]) * N[0] + (P[3 * i + 1] - O[1]) * N[1] + (P[3 * i + 2] - O[2]) * N[2];
      if (Math.abs(d) < eps) d = eps;
      s[i] = d; if (d < lo) lo = d; if (d > hi) hi = d;
    }
    if (lo > 0 || hi < 0) return { smycky: [], otevrenych: 0, segmentu: 0 };
    const body = new Map();          // klíč hrany → [u, v]
    const zacatky = new Map();       // klíč počátku → seznam indexů segmentů
    const seg = [];
    const klic = (a, b) => (a < b ? a * nV + b : b * nV + a);
    const bod = (a, b) => {
      const k = klic(a, b);
      if (!body.has(k)) {
        const t = s[a] / (s[a] - s[b]);
        const x = P[3 * a] + (P[3 * b] - P[3 * a]) * t, y = P[3 * a + 1] + (P[3 * b + 1] - P[3 * a + 1]) * t, z = P[3 * a + 2] + (P[3 * b + 2] - P[3 * a + 2]) * t;
        const dx = x - O[0], dy = y - O[1], dz = z - O[2];
        body.set(k, [dx * r.U[0] + dy * r.U[1] + dz * r.U[2], dx * r.V[0] + dy * r.V[1] + dz * r.V[2]]);
      }
      return k;
    };
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2];
      const sa = s[a] > 0, sb = s[b] > 0, sc = s[c] > 0;
      if (sa === sb && sb === sc) continue;
      // hrana z − do + (vstup) a z + do − (výstup) v pořadí a→b→c
      let vstup = null, vystup = null;
      for (const [x, y, sx, sy] of [[a, b, sa, sb], [b, c, sb, sc], [c, a, sc, sa]]) {
        if (!sx && sy) vstup = bod(x, y); else if (sx && !sy) vystup = bod(x, y);
      }
      if (vstup === null || vystup === null || vstup === vystup) continue;
      const i = seg.length; seg.push([vystup, vstup]);
      if (!zacatky.has(vystup)) zacatky.set(vystup, []);
      zacatky.get(vystup).push(i);
    }
    const pouzit = new Uint8Array(seg.length), smycky = [];
    let otevrenych = 0;
    const koncu = new Map();
    for (let i = 0; i < seg.length; i++) koncu.set(seg[i][1], (koncu.get(seg[i][1]) || 0) + 1);
    // nejdřív řetězy začínající v bodě, do kterého nic nevede (otevřené – síť s dírou), pak smyčky
    const poradi = [];
    for (let i = 0; i < seg.length; i++) if (!koncu.has(seg[i][0])) poradi.push(i);
    for (let i = 0; i < seg.length; i++) poradi.push(i);
    for (const i0 of poradi) {
      if (pouzit[i0]) continue;
      const kl = [seg[i0][0]];
      let i = i0, uzavrena = false;
      for (let krok = 0; krok <= seg.length; krok++) {
        pouzit[i] = 1;
        const k = seg[i][1];
        if (k === kl[0]) { uzavrena = true; break; }
        kl.push(k);
        const dalsi = (zacatky.get(k) || []).find(j => !pouzit[j]);
        if (dalsi === undefined) break;
        i = dalsi;
      }
      if (kl.length < 3) continue;
      const sm = kl.map(k => body.get(k));
      if (!uzavrena) {
        otevrenych++;
        // otevřený řetěz (neuzavřená síť): uzavřít úsečkou, jen když je mezera malá
        const a = sm[0], b = sm[sm.length - 1];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) > (volby.mezera || 2)) continue;
      }
      smycky.push(sm);
    }
    return { smycky, otevrenych, segmentu: seg.length };
  }

  /* ---------- zjednodušení obrysu (Douglas–Peucker, ponechá původní vrcholy) ---------- */
  function zjednodus(sm, tol) {
    const n = sm.length;
    if (n < 4 || !(tol > 0)) return sm;
    // začít v nejvzdálenějším páru, aby uzavřený obrys neztratil „roh“
    let a = 0, b = 0, dmax = -1;
    for (let i = 0; i < n; i++) { const d = (sm[i][0] - sm[0][0]) ** 2 + (sm[i][1] - sm[0][1]) ** 2; if (d > dmax) { dmax = d; b = i; } }
    const drz = new Uint8Array(n); drz[a] = 1; drz[b] = 1;
    const zas = [[a, b], [b, a + n]];
    while (zas.length) {
      const [i, j] = zas.pop();
      if (j - i < 2) continue;
      const p = sm[i % n], q = sm[j % n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
      let km = -1, m = -1;
      for (let k = i + 1; k < j; k++) {
        const r = sm[k % n];
        const d = L < 1e-12 ? Math.hypot(r[0] - p[0], r[1] - p[1]) : Math.abs(dx * (r[1] - p[1]) - dy * (r[0] - p[0])) / L;
        if (d > m) { m = d; km = k; }
      }
      if (m > tol) { drz[km % n] = 1; zas.push([i, km], [km, j]); }
    }
    const out = [];
    for (let i = 0; i < n; i++) if (drz[i]) out.push(sm[i]);
    return out.length >= 3 ? out : sm;
  }

  /* ---------- plochy, orientace ---------- */
  function plochaSm(sm) { let s = 0; for (let i = 0, n = sm.length; i < n; i++) { const p = sm[i], q = sm[(i + 1) % n]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; }
  const plochaKomp = k => Math.abs(plochaSm(k.v)) - k.d.reduce((s, d) => s + Math.abs(plochaSm(d)), 0);
  const plochaSady = K => K.reduce((s, k) => s + plochaKomp(k), 0);
  function obvodSm(sm) { let s = 0; for (let i = 0, n = sm.length; i < n; i++) { const p = sm[i], q = sm[(i + 1) % n]; s += Math.hypot(q[0] - p[0], q[1] - p[1]); } return s; }
  const smyckySady = K => { const o = []; for (const k of K) { o.push(k.v); for (const d of k.d) o.push(d); } return o; };
  function obalSady(K) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const sm of smyckySady(K)) for (const p of sm) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; }
    return b;
  }

  /* ---------- Clipper ---------- */
  const doC = sm => sm.map(p => ({ X: Math.round(p[0] * S), Y: Math.round(p[1] * S) }));
  const zC = path => path.map(q => [q.X / S, q.Y / S]);
  function stromNaKomp(strom) {
    const out = [];
    const projdi = uzel => {
      for (const n of uzel.Childs()) {
        if (n.IsHole()) { projdi(n); continue; }
        out.push({ v: zC(n.Contour()), d: n.Childs().map(h => zC(h.Contour())) });
        for (const h of n.Childs()) projdi(h);
      }
    };
    projdi(strom);
    return out;
  }
  const cestySady = K => smyckySady(K).map(doC);
  function proved(typ, subj, clip, plneniS, plneniC) {
    const c = new C.Clipper(); c.StrictlySimple = true;
    if (subj.length) c.AddPaths(subj, C.PolyType.ptSubject, true);
    if (clip && clip.length) c.AddPaths(clip, C.PolyType.ptClip, true);
    const strom = new C.PolyTree();
    c.Execute(typ, strom, plneniS, plneniC);
    return stromNaKomp(strom);
  }
  /** Libovolné smyčky (sudá–lichá) → čisté komponenty. */
  const zeSmycek = smycky => proved(C.ClipType.ctUnion, smycky.filter(s => s.length >= 3).map(doC), null, C.PolyFillType.pftEvenOdd, C.PolyFillType.pftEvenOdd);
  /** Sada K minus smyčky (nenulové plnění – překrývající se obdélníky drážek). */
  const rozdil = (K, smycky) => proved(C.ClipType.ctDifference, cestySady(K), smycky.map(doC), C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  const prunik = (K, smycky) => proved(C.ClipType.ctIntersection, cestySady(K), smycky.map(doC), C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  const prunikSad = (K, L) => proved(C.ClipType.ctIntersection, cestySady(K), cestySady(L), C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  const sjednot = (K, smycky) => proved(C.ClipType.ctUnion, cestySady(K), smycky.map(doC), C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  const sjednotSady = (K, L) => proved(C.ClipType.ctUnion, cestySady(K), cestySady(L), C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  /** Ofset sady o d mm (kladný = ven), ostré rohy (miter) nebo oblé. */
  function ofset(K, d, oble) {
    if (Math.abs(d) < 1e-9) return K.map(k => ({ v: k.v.slice(), d: k.d.map(x => x.slice()) }));
    const co = new C.ClipperOffset(2.5, 0.005 * S);
    co.AddPaths(cestySady(K), oble ? C.JoinType.jtRound : C.JoinType.jtMiter, C.EndType.etClosedPolygon);
    const strom = new C.PolyTree();
    co.Execute(strom, d * S);
    return stromNaKomp(strom);
  }
  /** Ořízne lomené čáry sadou K (zůstanou části uvnitř) – Clipper s otevřenými cestami. */
  function orizniCary(cary, K) {
    if (!cary.length || !K.length) return [];
    const c = new C.Clipper();
    for (const cr of cary) if (cr.length > 1) c.AddPath(doC(cr), C.PolyType.ptSubject, false);
    c.AddPaths(cestySady(K), C.PolyType.ptClip, true);
    const strom = new C.PolyTree();
    c.Execute(C.ClipType.ctIntersection, strom, C.PolyFillType.pftNonZero, C.PolyFillType.pftEvenOdd);
    return C.Clipper.OpenPathsFromPolyTree(strom).map(zC).filter(x => x.length > 1);
  }
  /** Leží (otočený) obdélník celý uvnitř sady? Střed uvnitř, žádná hrana sady neprotne obvod a žádný vrchol sady není uvnitř. */
  function obdelnikUvnitr(K, rohy) {
    const cx = (rohy[0][0] + rohy[2][0]) / 2, cy = (rohy[0][1] + rohy[2][1]) / 2;
    if (!vSade(K, cx, cy)) return false;
    const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const prus = (p1, p2, p3, p4) => { const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4); return d1 * d2 <= 0 && d3 * d4 <= 0 && !(d1 === 0 && d2 === 0); };
    const uvnitrBoxu = q => { let zn = 0; for (let i = 0; i < 4; i++) { const x = d(rohy[i], rohy[(i + 1) % 4], q); if (x === 0) return true; if (!zn) zn = Math.sign(x); else if (Math.sign(x) !== zn) return false; } return true; };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of rohy) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    for (const sm of smyckySady(K)) for (let i = 0, n = sm.length; i < n; i++) {
      const a = sm[i], b = sm[(i + 1) % n];
      if (Math.max(a[0], b[0]) < x0 || Math.min(a[0], b[0]) > x1 || Math.max(a[1], b[1]) < y0 || Math.min(a[1], b[1]) > y1) continue;
      if (uvnitrBoxu(a)) return false;
      for (let k = 0; k < 4; k++) if (prus(a, b, rohy[k], rohy[(k + 1) % 4])) return false;
    }
    return true;
  }
  const obdelnik = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  function kruh(cx, cy, r, n = 48) { const o = []; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; }

  /* ---------- bod v sadě, intervaly na přímce, vzdálenost od hranice ---------- */
  function vSade(K, x, y) {
    let uvnitr = false;
    for (const sm of smyckySady(K)) {
      for (let i = 0, j = sm.length - 1; i < sm.length; j = i++) {
        const a = sm[i], b = sm[j];
        if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) uvnitr = !uvnitr;
      }
    }
    return uvnitr;
  }
  /** Intervaly parametru t přímky P0 + t·D (D jednotkový), kde je přímka uvnitř sady (sudá–lichá). */
  function intervaly(K, P0, D) {
    const nx = -D[1], ny = D[0], t = [];
    for (const sm of smyckySady(K)) {
      for (let i = 0, n = sm.length; i < n; i++) {
        const p = sm[i], q = sm[(i + 1) % n];
        const pp = (p[0] - P0[0]) * nx + (p[1] - P0[1]) * ny, pq = (q[0] - P0[0]) * nx + (q[1] - P0[1]) * ny;
        if ((pp > 0) === (pq > 0)) continue;
        const ap = (p[0] - P0[0]) * D[0] + (p[1] - P0[1]) * D[1], aq = (q[0] - P0[0]) * D[0] + (q[1] - P0[1]) * D[1];
        t.push(ap + (aq - ap) * (pp / (pp - pq)));
      }
    }
    t.sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i + 1 < t.length; i += 2) if (t[i + 1] - t[i] > 1e-9) out.push([t[i], t[i + 1]]);
    return out;
  }
  function prunikIntervalu(A, B) {
    const out = [];
    let i = 0, j = 0;
    while (i < A.length && j < B.length) {
      const a = Math.max(A[i][0], B[j][0]), b = Math.min(A[i][1], B[j][1]);
      if (b > a) out.push([a, b]);
      if (A[i][1] < B[j][1]) i++; else j++;
    }
    return out;
  }
  function vzdUsecka(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    let t = L2 ? ((px - a[0]) * dx + (py - a[1]) * dy) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
  }
  function vzdHranice(K, x, y) {
    let m = Infinity;
    for (const sm of smyckySady(K)) for (let i = 0, n = sm.length; i < n; i++) { const d = vzdUsecka(x, y, sm[i], sm[(i + 1) % n]); if (d < m) m = d; }
    return m;
  }
  /** Samoprotnutí smyčky (hrubou silou s obalovými boxy) – pro kontroly a testy. */
  function samoprotnuti(sm) {
    const n = sm.length;
    const prus = (p1, p2, p3, p4) => {
      const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
      return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
    };
    for (let i = 0; i < n; i++) {
      const a = sm[i], b = sm[(i + 1) % n];
      const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        const c = sm[j], d = sm[(j + 1) % n];
        if (Math.max(c[0], d[0]) < x0 || Math.min(c[0], d[0]) > x1 || Math.max(c[1], d[1]) < y0 || Math.min(c[1], d[1]) > y1) continue;
        if (prus(a, b, c, d)) return true;
      }
    }
    return false;
  }

  /* ---------- čárové písmo (mřížka 4 × 6, účaří y = 0, nahoru +y) ---------- */
  const O_ = [[1, 0], [0, 1], [0, 5], [1, 6], [3, 6], [4, 5], [4, 1], [3, 0], [1, 0]];
  const P_ = [[0, 0], [0, 6], [3, 6], [4, 5.2], [4, 3.8], [3, 3], [0, 3]];
  const PISMO = {
    '0': [O_, [[0.4, 0.6], [3.6, 5.4]]], '1': [[[1, 5], [2, 6], [2, 0]], [[1, 0], [3, 0]]],
    '2': [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [0, 0], [4, 0]]],
    '3': [[[0, 5.2], [1, 6], [3, 6], [4, 5], [4, 4.1], [3, 3.2], [1.5, 3.2]], [[3, 3.2], [4, 2.3], [4, 1], [3, 0], [1, 0], [0, 0.8]]],
    '4': [[[3, 0], [3, 6], [0, 2], [4, 2]]], '5': [[[4, 6], [0, 6], [0, 3.4], [3, 3.4], [4, 2.5], [4, 1], [3, 0], [0, 0]]],
    '6': [[[4, 5.4], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.5], [3, 3.4], [0, 3.4]]],
    '7': [[[0, 6], [4, 6], [1.5, 0]]],
    '8': [[[1, 3.2], [0, 4.2], [0, 5.2], [1, 6], [3, 6], [4, 5.2], [4, 4.2], [3, 3.2], [1, 3.2], [0, 2.2], [0, 0.8], [1, 0], [3, 0], [4, 0.8], [4, 2.2], [3, 3.2]]],
    '9': [[[0, 0.6], [1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 3.6], [1, 2.6], [4, 2.6]]],
    A: [[[0, 0], [2, 6], [4, 0]], [[0.7, 2.2], [3.3, 2.2]]],
    B: [[[0, 0], [0, 6], [3, 6], [4, 5.2], [4, 4], [3, 3.2], [0, 3.2]], [[3, 3.2], [4, 2.4], [4, 0.8], [3, 0], [0, 0]]],
    C: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1]]],
    D: [[[0, 0], [0, 6], [2.5, 6], [4, 4.5], [4, 1.5], [2.5, 0], [0, 0]]],
    E: [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3.2], [3, 3.2]]], F: [[[4, 6], [0, 6], [0, 0]], [[0, 3.2], [3, 3.2]]],
    G: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.8], [2.2, 2.8]]],
    H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3.2], [4, 3.2]]], I: [[[2, 0], [2, 6]], [[1, 0], [3, 0]], [[1, 6], [3, 6]]],
    J: [[[4, 6], [4, 1], [3, 0], [1, 0], [0, 1]]], K: [[[0, 0], [0, 6]], [[4, 6], [0, 2.2]], [[1.4, 3.4], [4, 0]]],
    L: [[[0, 6], [0, 0], [4, 0]]], M: [[[0, 0], [0, 6], [2, 3], [4, 6], [4, 0]]], N: [[[0, 0], [0, 6], [4, 0], [4, 6]]],
    O: [O_], P: [P_], Q: [O_, [[2.5, 1.5], [4, 0]]], R: [P_, [[2, 3], [4, 0]]],
    S: [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3.2], [3, 3], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]],
    T: [[[0, 6], [4, 6]], [[2, 6], [2, 0]]], U: [[[0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 6]]],
    V: [[[0, 6], [2, 0], [4, 6]]], W: [[[0, 6], [1, 0], [2, 4], [3, 0], [4, 6]]], X: [[[0, 0], [4, 6]], [[0, 6], [4, 0]]],
    Y: [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]], Z: [[[0, 6], [4, 6], [0, 0], [4, 0]]],
    '-': [[[0.6, 3], [3.4, 3]]], '.': [[[1.8, 0], [2.2, 0], [2.2, 0.4], [1.8, 0.4], [1.8, 0]]], '/': [[[0, 0], [4, 6]]],
    '↑': [[[2, 0], [2, 6]], [[0.6, 4.4], [2, 6], [3.4, 4.4]]], ' ': [],
  };
  const KROK_PISMA = 5.6;   // posun na další znak (jednotky mřížky)
  const sirkaTextu = (text, h) => Math.max(0, String(text).length * KROK_PISMA - 1.6) * h / 6;
  /** Text jako lomené čáry: střed (cx, cy), výška h (mm), úhel (rad) účaří; osa y nahoru. */
  function textCary(text, cx, cy, h, uhel = 0) {
    const k = h / 6, w = sirkaTextu(text, h), c = Math.cos(uhel), s = Math.sin(uhel), out = [];
    let x0 = -w / 2;
    for (const z of String(text).toUpperCase()) {
      for (const cara of PISMO[z] || PISMO['-']) {
        out.push(cara.map(([x, y]) => { const lx = x0 + x * k, ly = (y - 3) * k; return [cx + lx * c - ly * s, cy + lx * s + ly * c]; }));
      }
      x0 += KROK_PISMA * k;
    }
    return out;
  }
  const delkaCar = cary => cary.reduce((s, c) => { for (let i = 1; i < c.length; i++) s += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]); return s; }, 0);

  return {
    S, sub, add, mul, dot, cross, len, norm, ram, do3d, do2d,
    rezSite, zjednodus, plochaSm, plochaKomp, plochaSady, obvodSm, smyckySady, obalSady,
    zeSmycek, rozdil, prunik, prunikSad, sjednot, sjednotSady, ofset, orizniCary, obdelnikUvnitr, obdelnik, kruh,
    vSade, intervaly, prunikIntervalu, vzdUsecka, vzdHranice, samoprotnuti,
    PISMO, sirkaTextu, textCary, delkaCar,
  };
});
