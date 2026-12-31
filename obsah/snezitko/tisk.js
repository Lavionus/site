/* snezitko/tisk.js – miniatura ze sněžítka jako jedno těleso pro 3D tisk (SNEZ_TISK), bez DOM, i v node. Rozměry v mm, z nahoru. */
(function () {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports, SC = uzel ? require('./sceny.js') : window.SNEZ_SCENY, J = uzel ? require('./jadro.js') : window.SNEZ;
/** Svaří trojúhelníky dílu do sítě se sdílenými vrcholy. f = převod bodu. */
function svar(p, f) { const V = [], T = [], M = new Map(); for (let i = 0; i < p.length; i += 9) { const t = []; for (let j = 0; j < 9; j += 3) { const k = [0, 1, 2].map(q => Math.round(p[i + j + q] * 1e5)).join(','); let n = M.get(k); if (n == null) { n = V.length / 3; M.set(k, n); V.push(...f(p[i + j], p[i + j + 1], p[i + j + 2])); } t.push(n); } if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) T.push(...t); } return { V, T }; }
const SMERY = Array.from({ length: 160 }, (_, i) => { const y = (i + .5) / 160, a = i * 2.39996, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
/** Tloušťka dílu = jeho nejmenší šířka ze všech směrů (díly jsou skoro vypuklé). */
function tloustka(p) { let nej = Infinity; for (const [a, b, c] of SMERY) { let x = Infinity, y = -Infinity; for (let i = 0; i < p.length; i += 3) { const d = p[i] * a + p[i + 1] * b + p[i + 2] * c; if (d < x) x = d; if (d > y) y = d; if (y - x >= nej) break; } if (y - x < nej) nej = y - x; } return nej; }
const MEZE = { d: [35, 120], h: [40, 250], t: [2, 8], m: [.4, 1.6], do: [40, 135], hv: [6, 40] };
/** o = {d: vnitřní průměr víčka, h: vnitřní výška sklenice, t: tloušťka disku, m: nejmenší tisknutelná tloušťka}. */
function vlozka(P, o, MF) {
  const { Manifold, Mesh } = MF, st = SC.postav(J.SCENY[P.s], { padani: J.PADANI[P.v].id, figurky: P.f.map(i => J.FIGURKY[i]) }).dily.filter(d => d.tisk); let vrch = -9; for (const d of st) for (let i = 1; i < d.p.length; i += 3) vrch = Math.max(vrch, d.p[i]);
  const rd = o.d / 2 - 2, k = Math.min((rd - 1) / SC.R_ZEM, (o.h - o.t - 6) / (vrch - SC.ZEM + .02)), dno = SC.ZEM - .02, f = (x, y, z) => [x * k, -z * k, (y - dno) * k + o.t], prac = [], kusy = []; let vynech = 0;
  for (const d of st) { if (tloustka(d.p) * k < o.m) { vynech++; continue; } const s = svar(d.p, f), m = new Manifold(new Mesh({ numProp: 3, vertProperties: Float32Array.from(s.V), triVerts: Uint32Array.from(s.T) })); prac.push(m); kusy.push(m); }
  const U = Manifold.union(kusy), rez = U.trimByPlane([0, 0, 1], o.t - .4), disk = Manifold.cylinder(o.t, rd, rd, 128), cele = Manifold.union([rez, disk]), casti = cele.decompose(); casti.sort((a, b) => b.volume() - a.volume()); const v = casti[0], g = v.getMesh(), b = v.boundingBox(); const r = { V: Float32Array.from(g.vertProperties), T: Uint32Array.from(g.triVerts), krok: g.numProp, rozmer: b.max.map((x, i) => x - b.min[i]), objem: v.volume(), vynech, ulomky: casti.length - 1, meritko: k, celistve: casti.length > 0 }; for (const x of [...prac, U, rez, disk, cele, ...casti]) x.delete(); return r;
}
/** Dřevěný podstavec přes víčko: do = vnější průměr víčka, hv = jeho výška. Víčko shora zapadne do kapsy, vespod je místo na papírek. */
function podstavec(o) {
  const r = o.do / 2 + .3, st = 3, dno = 2.4, hv = o.hv, H = dno + hv + 8, zp = 8; const P = [[r - 6, 0], [r + st + 5, 0], [r + st + 6, 1], [r + st + 6, 5], [r + st + 4.5, 6.6], [r + st + 1.4, 9], [r + st, 12], [r + st, H - 6], [r + st + 1.6, H - 4.2], [r + st + 1.6, H - 1.4], [r + st, H], [r, H], [r, zp], [r - 6, zp - 0]], n = 128, V = [], T = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; for (const [q, z] of P) V.push(Math.cos(a) * q, Math.sin(a) * q, z); }
  const m = P.length; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = (i + 1) % n * m + j, d = (i + 1) % n * m + (j + 1) % m; T.push(a, c, b, b, c, d); } return { V: Float32Array.from(V), T: Uint32Array.from(T), krok: 3, rozmer: [2 * (r + st + 6), 2 * (r + st + 6), H] };
}
function stl(s) { const n = s.T.length / 3, b = new ArrayBuffer(84 + n * 50), D = new DataView(b), q = i => [0, 1, 2].map(j => s.V[s.T[i] * s.krok + j]); new Uint8Array(b).set(new TextEncoder().encode('snezitko')); D.setUint32(80, n, true); for (let i = 0; i < n; i++) { const [a, c, d] = [q(i * 3), q(i * 3 + 1), q(i * 3 + 2)], u = c.map((x, j) => x - a[j]), w = d.map((x, j) => x - a[j]), N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...N) || 1; [...N.map(x => x / l), ...a, ...c, ...d].forEach((x, j) => D.setFloat32(84 + i * 50 + j * 4, x, true)); } return b; }
const API = { vlozka, podstavec, stl, svar, tloustka, MEZE }; if (uzel) module.exports = API; else window.SNEZ_TISK = API;
})();
