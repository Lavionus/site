/* papir2d/plochy.js – množinové operace s mnohoúhelníky nad Clipperem (bez DOM, i v node).
   Oblast = pole prstenců [[x, y], …] v mm (vnější i díry, pravidlo „sudý/lichý“ na vstupu operací). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, CL = uzel ? require('../lib/clipper.min.js') : window.ClipperLib, M = 1000;
  const tam = O => O.map(r => r.map(p => ({ X: Math.round(p[0] * M), Y: Math.round(p[1] * M) })));
  const zpet = O => O.map(r => r.map(p => [p.X / M, p.Y / M]));
  function op(druh, A, B, strom) {
    const c = new CL.Clipper(), r = strom ? new CL.PolyTree() : new CL.Paths();
    c.AddPaths(tam(A), CL.PolyType.ptSubject, true);
    if (B && B.length) c.AddPaths(tam(B), CL.PolyType.ptClip, true);
    c.Execute(druh, r, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero);
    return strom ? r : zpet(r);
  }
  const obsah = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
  /** Všechny prstence stejným směrem, aby je nenulové pravidlo sečetlo. */
  const srovnej = O => O.map(r => (obsah(r) < 0 ? r.slice().reverse() : r));
  const sjednot = (...O) => op(CL.ClipType.ctUnion, srovnej(O.flat()), []);
  const rozdil = (A, B) => op(CL.ClipType.ctDifference, A, srovnej(B));
  const prunik = (A, B) => op(CL.ClipType.ctIntersection, A, B);
  /** Souvislé kusy: [{obrys, diry, plocha}] od největšího. */
  function kusy(A) {
    const t = op(CL.ClipType.ctUnion, A, [], true), K = [];
    (function projdi(u) {
      for (const d of u.Childs()) {
        if (!d.IsHole()) { const o = zpet([d.Contour()])[0], h = d.Childs().map(x => zpet([x.Contour()])[0]); K.push({ obrys: o, diry: h, plocha: Math.abs(obsah(o)) - h.reduce((s, x) => s + Math.abs(obsah(x)), 0) }); }
        projdi(d);
      }
    })(t);
    return K.sort((a, b) => b.plocha - a.plocha);
  }
  function odsad(A, d, kulate = true) {
    const c = new CL.ClipperOffset(2, 0.02 * M), r = new CL.Paths();
    c.AddPaths(tam(A), kulate ? CL.JoinType.jtRound : CL.JoinType.jtMiter, CL.EndType.etClosedPolygon); c.Execute(r, d * M); return zpet(r);
  }
  /** Čára (otevřená lomená) rozšířená na proužek šířky s. */
  function pruh(cara, s) {
    const c = new CL.ClipperOffset(2, 0.02 * M), r = new CL.Paths();
    c.AddPaths(tam([cara]), CL.JoinType.jtRound, CL.EndType.etOpenRound); c.Execute(r, s / 2 * M); return zpet(r);
  }
  /** Zjednodušení uzavřeného prstence (Douglas–Peucker). */
  function zjednodus(r, tol) {
    if (r.length < 5) return r;
    const n = r.length, drz = new Uint8Array(n); let a = 0, b = 0, m = -1;
    for (let i = 1; i < n; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > m) { m = d; b = i; } }
    drz[a] = drz[b] = 1; const Z = [[a, b], [b, n]];
    while (Z.length) {
      const [p, q] = Z.pop(), P = r[p], Q = r[q % n], dx = Q[0] - P[0], dy = Q[1] - P[1], l = Math.hypot(dx, dy) || 1e-9; let mx = tol, k = -1;
      for (let i = p + 1; i < q; i++) { const d = Math.abs((r[i][0] - P[0]) * dy - (r[i][1] - P[1]) * dx) / l; if (d > mx) { mx = d; k = i; } }
      if (k > 0) { drz[k] = 1; Z.push([p, k], [k, q]); }
    }
    return r.filter((_, i) => drz[i]);
  }
  const uvnitr = (O, x, y) => { let s = false; for (const r of O) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) s = !s; return s; };
  const obal = O => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const r of O) for (const p of r) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } return b; };
  const mapuj = (O, f) => O.map(r => r.map(p => f(p[0], p[1])));
  const kruh = (x, y, r, n = 64) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(2 * Math.PI * i / n), y + r * Math.sin(2 * Math.PI * i / n)]);
  const obdelnik = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  function nahoda(seed) { let a = (Math.imul((seed | 0) + 1, 2654435761) ^ 0x9E3779B9) >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /** Hladká křivka body (Catmull–Rom) → lomená. */
  function hladka(B, uzavrena, n = 10) {
    const m = B.length, v = [], g = i => (uzavrena ? B[(i + m) % m] : B[Math.max(0, Math.min(m - 1, i))]);
    for (let i = 0; i < (uzavrena ? m : m - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); for (let k = 0; k < n; k++) { const t = k / n, u = t * t, w = u * t; v.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * w))); } }
    if (!uzavrena) v.push(B[m - 1].slice());
    return v;
  }
  const API = { CL, sjednot, rozdil, prunik, kusy, odsad, pruh, zjednodus, uvnitr, obal, mapuj, kruh, obdelnik, obsah, nahoda, hladka };
  if (uzel) module.exports = API; else window.PLOCHY = API;
})();
