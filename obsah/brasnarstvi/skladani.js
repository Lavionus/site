/* brasnarstvi/skladani.js – skládání dílů na kůži podle skutečného tvaru a kolem vad (bez DOM, jde i v node).
   BRASNA_SKLADANI.sloz(kusy: [{O, smer?, otacet?}], {w, h, okraj, mezera, vady: k → [mnohoúhelník…], uhly}) → {listy: [[{i, uhel, x, y, w, h}]], nevejde: [i], g}
     x, y = levý horní roh obalu dílu otočeného o uhel (0, 90, 180, 270° po směru hodin); w, h = jeho rozměr na kůži; smer = delší strana jen podél kusu.
   Kůže je rastr. Každý díl i vada se před zápisem do rastru zvětší o 0,71 políčka (půl úhlopříčky), takže zabere každé políčko, kterého se skutečný tvar dotkne.
   Dvě věci bez společného políčka se proto nemohou překrývat; díl se zvětšuje ještě o půlku mezery. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY;
  const otoc = (b, u) => (u === 90 ? [-b[1], b[0]] : u === 180 ? [-b[0], -b[1]] : u === 270 ? [b[1], -b[0]] : b);
  /** Svislé pruhy plochy v rastru: pro sloupec i seznam [od, do] políček, jejichž střed leží uvnitř. */
  function pruhy(O, g, i0, i1) {
    const V = []; for (let i = i0; i <= i1; i++) {
      const x = (i + 0.5) * g, P = []; for (const r of O) for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const a = r[j], b = r[k]; if ((a[0] > x) !== (b[0] > x)) P.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); }
      P.sort((a, b) => a - b); const S = []; for (let k = 0; k + 1 < P.length; k += 2) { const a = Math.ceil(P[k] / g - 0.5), b = Math.floor(P[k + 1] / g - 0.5); if (b >= a) S.push([a, b]); } V.push(S);
    } return V;
  }
  function tvar(O, u, g, pad) {
    let P = O.map(b => otoc(b, u)); const b = Q.obal([P]); P = P.map(q => [q[0] - b[0], q[1] - b[1]]); const w = b[2] - b[0], h = b[3] - b[1], Z = Q.odsad([Q.obsah(P) < 0 ? P.slice().reverse() : P], pad, true).filter(r => Q.obsah(r) > 0), z = Q.obal(Z), i0 = Math.floor(z[0] / g), i1 = Math.ceil(z[2] / g);
    return { u, w, h, i0, S: pruhy(Z, g, i0, i1) };
  }
  function sloz(kusy, o) {
    const ok = o.okraj, W = o.w - 2 * ok, H = o.h - 2 * ok, g = o.g || Math.max(1, Math.sqrt(o.w * o.h) / 420), nx = Math.ceil(W / g), ny = Math.ceil(H / g), pad = o.mezera / 2 + 0.7072 * g, zbyva = [], T = kusy.map((k, i) => {
      const b = Q.obal([k.O]), sir = b[2] - b[0], vys = b[3] - b[1], U = k.smer ? (vys > sir ? [90, 270] : [0, 180]) : o.otacet === false ? [0] : [0, 90, 180, 270]; return { i, plocha: Math.abs(Q.obsah(k.O)), max: Math.max(sir, vys), obd: sir * vys, V: U.map(u => tvar(k.O, u, g, pad)).filter(v => v.w <= W + 1e-6 && v.h <= H + 1e-6) };
    });
    const nevejde = T.filter(t => !t.V.length).map(t => t.i); for (const t of T) if (t.V.length) zbyva.push(t);
    // rastr kusu k: 1 = vada nebo díl; dal[i][j] = první obsazené políčko od j dolů
    const list = k => { const R = Array.from({ length: nx }, () => new Uint8Array(ny)); for (const v of (o.vady ? o.vady(k) : [])) { const Z = Q.odsad(Q.sjednot([v]), 0.7072 * g + o.mezera / 2, true), S = pruhy(Z.map(r => r.map(q => [q[0] - ok, q[1] - ok])), g, 0, nx - 1); S.forEach((c, i) => { for (const [a, b] of c) R[i].fill(1, Math.max(0, a), Math.max(0, Math.min(ny, b + 1))); }); } const L = { R, dal: R.map(() => new Int32Array(ny + 1)), dily: [], x1: 0 }; for (let i = 0; i < nx; i++) prepis(L, i); return L; };
    function prepis(L, i) { const d = L.dal[i], r = L.R[i]; let n = 1e9; d[ny] = 1e9; for (let j = ny - 1; j >= 0; j--) { if (r[j]) n = j; d[j] = n; } }
    /** Nejlevější (a v něm nejvyšší) volné místo tvaru v. */
    function najdi(L, v, mezX) {
      const maxI = Math.floor((W - v.w) / g + 1e-9), maxJ = Math.floor((H - v.h) / g + 1e-9);
      for (let i = 0; i <= maxI && i * g + v.w < mezX; i++) { let j = 0; hledej: while (j <= maxJ) { for (let c = 0; c < v.S.length; c++) { const k = i + v.i0 + c; if (k < 0 || k >= nx) continue; for (const [a, b] of v.S[c]) { const p = Math.max(0, a + j), q = Math.min(ny - 1, b + j); if (q < p) continue; const n = L.dal[k][p]; if (n <= q) { // přeskočit celý souvislý zákryt
        let e = n; const r = L.R[k]; while (e < ny && r[e]) e++; j = Math.max(j + 1, e - a); continue hledej; } } } return { i, j }; } } return null;
    }
    const poloz = (L, t, v, m) => { v.S.forEach((c, n) => { const k = m.i + v.i0 + n; if (k < 0 || k >= nx || !c.length) return; for (const [a, b] of c) L.R[k].fill(1, Math.max(0, a + m.j), Math.max(0, Math.min(ny, b + m.j + 1))); prepis(L, k); }); const x = ok + m.i * g, y = ok + m.j * g; L.dily.push({ i: t.i, uhel: v.u, x, y, w: v.w, h: v.h }); L.x1 = Math.max(L.x1, x + v.w); };
    const zkus = rada => { const LL = [], ven = []; for (const t of rada) { let hot = false; for (let k = 0; k <= LL.length && !hot; k++) { if (k === LL.length) { if (k >= (o.maxKusu || 40)) break; LL.push(list(k)); } let nej = null; for (const v of t.V) { const m = najdi(LL[k], v, nej ? nej.x + 1e-9 + g : Infinity); if (m) { const x = m.i * g + v.w; if (!nej || x < nej.x - 1e-6 || x < nej.x + g * 0.5 && m.j < nej.m.j) nej = { x, v, m }; } } if (nej) { poloz(LL[k], t, nej.v, nej.m); hot = true; } } if (!hot) ven.push(t.i); }
      while (LL.length && !LL[LL.length - 1].dily.length) LL.pop(); return { LL, ven, skore: ven.length * 1e9 + LL.length * 1e6 + (LL.length ? LL[LL.length - 1].x1 : 0) + LL.reduce((a, l) => a + l.x1, 0) * 0.01 }; };
    let nej = null; for (const f of [t => -t.max, t => -t.plocha, t => -t.obd]) { const v = zkus(zbyva.slice().sort((a, b) => f(a) - f(b) || a.i - b.i)); if (!nej || v.skore < nej.skore - 1e-9) nej = v; }
    return { listy: nej ? nej.LL.map(l => l.dily) : [], nevejde: nevejde.concat(nej ? nej.ven : []), g };
  }
  /** Bod dílu na kůži: umístění u, obal dílu b. */
  function naKuzi(u, b, q) { const [x, y] = otoc([q[0], q[1]], u.uhel), B = [[b[0], b[1]], [b[2], b[3]]].map(e => otoc(e, u.uhel)); return [x - Math.min(B[0][0], B[1][0]) + u.x, y - Math.min(B[0][1], B[1][1]) + u.y]; }
  const API = { sloz, naKuzi, otoc }; if (uzel) module.exports = API; else window.BRASNA_SKLADANI = API;
})();
