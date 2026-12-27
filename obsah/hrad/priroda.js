/* Kamenný pán – tvary stromů, keřů, trávy a balvanů. Každý druh se skládá z částí:
   jádro (neprůhledné, vrhá stín) a listy / větve (karty s průhledností, blízká a vzdálená podoba). */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const Mo = H.Modely, hash2 = H.N.hash2, T = H.Textury.VRSTVY, L = Mo.L, kr = Mo.kr, mix = Mo.mix;
  const nova = () => { const M = new Mo.Sit(); M.osa(0, 0, 0, 0); return M; };
  const norm = v => { const d = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / d, v[1] / d, v[2] / d]; }, kriz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // karta s listím: střed, směr ven, velikost, pootočení
  function karta(M, s, ven, v, oto, n) {
    const u0 = norm(Math.abs(ven[1]) > 0.9 ? kriz(ven, [1, 0, 0]) : kriz(ven, [0, 1, 0])), w0 = kriz(ven, u0), c = Math.cos(oto), d = Math.sin(oto), u = u0.map((q, i) => q * c + w0[i] * d), w = u0.map((q, i) => -q * d + w0[i] * c), r = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) r.push(M.vrch(s.map((q, i) => q + (u[i] * a + w[i] * b) * v), n, (a + 1) / 2, (b + 1) / 2)); M.i.push(r[0], r[1], r[2], r[0], r[2], r[3]);
  }
  // hladká hrbolatá koule (dvacetistěn, dělený jednou), barva tmavne dolů
  const PL = (() => { const t = 1.618, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm), F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]], V2 = V.slice(), F2 = [], m = {}; const pul = (a, b) => { const k = Math.min(a, b) + '/' + Math.max(a, b); if (m[k] === undefined) { V2.push(norm(V[a].map((q, i) => q + V[b][i]))); m[k] = V2.length - 1; } return m[k]; }; for (const [a, b, c] of F) { const x = pul(a, b), y = pul(b, c), z = pul(c, a); F2.push([a, x, z], [b, y, x], [c, z, y], [x, y, z]); } return [[V, F], [V2, F2]]; })();
  function koule(M, x, y, z, r, s, zpl, det, barva, hrb) {
    const [V, F] = PL[det], c = barva, o = V.map((v, i) => { const k = r * (1 - hrb + 2 * hrb * hash2(i, s, 9)); M.barva = kr(c, 0.52 + 0.5 * (v[1] * 0.5 + 0.5)); return M.vrch([x + v[0] * k, y + v[1] * k * zpl, z + v[2] * k], v, (v[0] + v[1] * 0.4) * r * 0.62 + s, (v[2] + v[1]) * r * 0.62); }); for (const f of F) M.i.push(o[f[0]], o[f[1]], o[f[2]]);
  }
  const KOR = {
    dub: [[0, 1.80, 0, 0.74], [0.50, 1.52, 0.22, 0.54], [-0.46, 1.58, -0.16, 0.57], [0.05, 1.46, -0.52, 0.50], [-0.12, 1.42, 0.50, 0.48]],
    buk: [[0, 2.12, 0, 0.58], [0.22, 1.66, 0.24, 0.55], [-0.26, 1.68, -0.18, 0.56], [0.04, 1.28, -0.10, 0.50]],
    briza: [[0, 2.20, 0, 0.36], [0.20, 1.84, 0.10, 0.38], [-0.18, 1.70, -0.10, 0.40], [0.06, 1.38, 0.14, 0.36]],
    ker: [[0, 0.22, 0, 0.34], [0.28, 0.16, 0.10, 0.25], [-0.24, 0.17, -0.12, 0.27]]
  };
  const ZEL = { dub: L(0x7f9a4e), buk: L(0x86a852), briza: L(0x9db062), ker: L(0x72904a) };
  function jadro(d) { const M = nova(); M.m(T.TRAVA, ZEL[d]); KOR[d].forEach(([x, y, z, r], i) => koule(M, x, y, z, r * 0.86, i + d.length * 3, 0.88, 0, kr(ZEL[d], 0.78), 0.12)); return M.hotovo(); }
  function listy(d, blizko) {
    const M = nova(), k = KOR[d], st = k.reduce((a, q) => [a[0] + q[0] / k.length, a[1] + q[1] / k.length, a[2] + q[2] / k.length], [0, 0, 0]), dole = Math.min(...k.map(q => q[1] - q[3])), hore = Math.max(...k.map(q => q[1] + q[3]));
    k.forEach(([x, y, z, r], i) => { const n = blizko ? (d === 'ker' ? 12 : d === 'briza' ? 15 : 17) : d === 'ker' ? 5 : 7; for (let j = 0; j < n; j++) {
      const h = 1 - (j + 0.5) / n * 1.72, a = j * 2.39996 + i * 1.3, q = Math.sqrt(Math.max(0, 1 - h * h)), v = [Math.cos(a) * q, h, Math.sin(a) * q], p = [x + v[0] * r * 0.94, y + v[1] * r * 0.84, z + v[2] * r * 0.94]; if (k.some((o, m) => m !== i && Math.hypot(p[0] - o[0], (p[1] - o[1]) / 0.88, p[2] - o[2]) < o[3] * 0.74)) continue;
      const u = norm([v[0] + (hash2(j, i, 3) - 0.5) * 0.9, v[1] + 0.25 + (hash2(j, i, 4) - 0.5) * 0.7, v[2] + (hash2(j, i, 5) - 0.5) * 0.9]), n2 = norm([(p[0] - st[0]) * 0.8 + v[0] * 0.5, (p[1] - st[1]) * 0.8 + v[1] * 0.4 + 0.22, (p[2] - st[2]) * 0.8 + v[2] * 0.5]), sv = (p[1] - dole) / (hore - dole);
      M.m(T.LISTI, kr(ZEL[d], (0.74 + 0.58 * sv) * (0.88 + 0.26 * hash2(j, i, 6)))); karta(M, p, u, r * (blizko ? 0.52 : 0.76) * (0.85 + 0.35 * hash2(j, i, 7)), hash2(j, i, 8) * 6, n2);
    } }); return M.hotovo();
  }
  function vetev(M, a, b, w) { const p = [0, 1, 2].map(i => [a[0] + Math.cos(i * 2.094) * w, a[1], a[2] + Math.sin(i * 2.094) * w]); for (let i = 0; i < 3; i++) { const u = (i + 0.5) * 2.094; M.plocha([p[i], p[(i + 1) % 3], b], [[0, 0], [0.1, 0], [0.05, 0.5]], [Math.cos(u), 0.3, Math.sin(u)]); } }
  function kmen(d, blizko) {
    const M = nova(), br = d === 'briza'; M.m(br ? T.OMITKA : T.KMEN, br ? L(0xd8d4c8) : L(d === 'buk' ? 0x857a6c : 0x755a40)); const r = br ? 0.075 : 0.125; M.valec(0, -0.3, 0, r * 1.5, r, 0.5, blizko ? 7 : 5); M.valec(0, 0.2, 0, r, r * 0.55, 1.25, blizko ? 7 : 5);
    const n = blizko ? 7 : 4; for (let i = 0; i < n; i++) { const a = i * 2.4 + d.length, y = 0.72 + i * 0.9 / n, q = 0.62 - i * 0.05, c = Math.cos(a), s = Math.sin(a); M.m(T.KMEN, br ? L(0x8d857a) : L(0x6b523a)); vetev(M, [0, y, 0], [c * q * 0.75, y + 0.55, s * q * 0.75], 0.05); if (blizko) { vetev(M, [c * q * 0.45, y + 0.33, s * q * 0.45], [c * q * 0.7 - s * 0.24, y + 0.95, s * q * 0.7 + c * 0.24], 0.03); vetev(M, [c * q * 0.45, y + 0.33, s * q * 0.45], [c * q * 1.15, y + 0.72, s * q * 1.15], 0.03); } } vetev(M, [0, 1.2, 0], [0.08, br ? 2.4 : 2.15, 0.05], 0.05); return M.hotovo();
  }
  // smrk: kmen a úzké jádro, kolem pásy větví s třásněmi
  const ZJ = L(0x5d7a50);
  function smrkJadro() { const M = nova(); M.m(T.KMEN, L(0x6d4c30)); M.valec(0, -0.3, 0, 0.13, 0.07, 1.2, 6); for (let i = 0; i < 4; i++) { M.m(T.TRAVA, kr(ZJ, 0.42 + i * 0.07)); M.valec(0, 0.5 + i * 0.66, 0, 0.60 - i * 0.155, i === 3 ? 0 : 0.08, i === 3 ? 0.86 : 1.0, 7, false, i * 0.4); } return M.hotovo(); }
  function smrkVetve(blizko) {
    const M = nova(), P = blizko ? 10 : 6, seg = blizko ? 9 : 6; M.m(T.JEHLICI, ZJ);
    for (let i = 0; i < P; i++) { const f = i / (P - 1), y0 = 0.30 + f * 2.46, r0 = 0.98 * Math.pow(1 - f, 0.86) + 0.13, h = (blizko ? 0.74 : 1.0) * (1 - f * 0.25), r1 = Math.max(0, r0 * 0.24 - 0.02), nat = i * 1.7, op = Math.max(1, Math.round((blizko ? 2 : 1.6) * (0.5 + r0))), sv = 0.72 + 0.62 * f;
      let pr = null; for (let j = 0; j <= seg; j++) { const a = nat + j / seg * 6.28318, c = Math.cos(a), s = Math.sin(a), kol = 1 + 0.1 * Math.sin(a * 3 + i * 2) , N = norm([c, 0.62, s]); M.barva = kr(ZJ, sv * 1.15); const A = M.vrch([c * r0 * kol, y0 - 0.05 * kol, s * r0 * kol], N, j / seg * op, 0.02); M.barva = kr(ZJ, sv * 0.62); const B = M.vrch([c * r1, y0 + h, s * r1], N, j / seg * op, 0.98); if (pr) M.i.push(pr[0], pr[1], A, A, pr[1], B); pr = [A, B]; } }
    return M.hotovo();
  }
  function parez() { const M = nova(); M.m(T.KMEN, L(0x7a5a3c)); M.valec(0, -0.2, 0, 0.18, 0.13, 0.4, 8); M.m(T.HLADKA, L(0xc09c68)); M.valec(0, 0.19, 0, 0.13, 0.13, 0.02, 8, true); M.m(T.HLADKA, L(0x9a7448)); M.valec(0, 0.205, 0, 0.07, 0.07, 0.008, 7, true); return M.hotovo(); }
  function balvan() { const M = nova(); M.m(T.SKALA, Mo.B.skala); koule(M, 0, 0.1, 0, 0.42, 5, 0.62, 1, kr(Mo.B.skala, 1.25), 0.16); koule(M, 0.42, 0, 0.18, 0.19, 8, 0.7, 0, kr(Mo.B.skala, 1.15), 0.2); koule(M, -0.3, -0.02, 0.36, 0.13, 3, 0.7, 0, kr(Mo.B.skala, 1.2), 0.2); return M.hotovo(); }
  // trs trávy: tři zkřížené karty
  function trs() { const p = [], n = [], u = [], ix = []; for (let i = 0; i < 3; i++) { const a = i * 1.0472, c = Math.cos(a), s = Math.sin(a), o = p.length / 3; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(c * x * 0.36 + s * 0.05, y * 0.46, s * x * 0.36 - c * 0.05); n.push(-s, 0, c); u.push((x + 1) / 2, y * 0.985 + 0.005); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); } return { p: new Float32Array(p), n: new Float32Array(n), u: new Float32Array(u), i: new Uint16Array(ix) }; }

  // druhy pro scénu: [geometrie, materiál, kdy (0 vždy, 1 zblízka, 2 zdálky), vrhá stín]
  const LIST = d => [[kmen(d, true), 'kmen', 1, 1], [kmen(d, false), 'kmen', 2, 0], [jadro(d), 'jadro', 0, 1], [listy(d, true), 'listy', 1, 0], [listy(d, false), 'listy', 2, 0]];
  const druhy = () => ({ smrk: [[smrkJadro(), 'kmen', 0, 1], [smrkVetve(true), 'jehlici', 1, 0], [smrkVetve(false), 'jehlici', 2, 0]], dub: LIST('dub'), buk: LIST('buk'), briza: LIST('briza'), ker: [[jadro('ker'), 'jadro', 0, 1], [listy('ker', true), 'listy', 1, 0], [listy('ker', false), 'listy', 2, 0]], parez: [[parez(), 'kmen', 0, 0]], balvan: [[balvan(), 'kmen', 0, 1]] });
  H.Priroda = { druhy, trs };
})(typeof window !== 'undefined' ? window : globalThis);
