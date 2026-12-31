/* mechanicke_hracky/figury.js – siluety figurek. Bez DOM.
   HRACKY_FIGURY.seznam = [[klíč, název]], .tvar(klíč, vyska) → prstence v mm: osa figurky x = 0, pata y = 0, nahoru y > 0.
   Zvířata jsou obrysy z papirove_zalozky/siluety_data.js, jednoduché tvary jsou nakreslené tady (y nahoru, výška libovolná). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY;
  const D = uzel ? require('../papirove_zalozky/siluety_data.js') : window.PAPZAL_SILUETY;
  const TAU = 2 * Math.PI;
  /* uzavřená hladká křivka body; [x, y, 1] = ostrý roh */
  function hladka(B, n = 8) {
    const V = [], N = B.length;
    for (let i = 0; i < N; i++) {
      const p1 = B[i], p2 = B[(i + 1) % N], p0 = p1[2] ? p1 : B[(i + N - 1) % N], p3 = p2[2] ? p2 : B[(i + 2) % N];
      for (let k = 0; k < n; k++) { const t = k / n, a = t * t, b = a * t; V.push([0, 1].map(j => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * a + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * b))); }
    }
    return V;
  }
  const E = (x, y, a, b, u = 0, n = 48) => Array.from({ length: n }, (_, i) => { const t = TAU * i / n, X = a * Math.cos(t), Y = b * Math.sin(t); return [x + X * Math.cos(u) - Y * Math.sin(u), y + X * Math.sin(u) + Y * Math.cos(u)]; });
  const zrc = B => B.concat(B.slice().reverse().filter(b => Math.abs(b[0]) > 1e-9).map(b => [-b[0], b[1], b[2]]));
  const hvezda = (n, R, r, y) => Array.from({ length: 2 * n }, (_, i) => { const a = Math.PI / 2 + Math.PI * i / n, q = i % 2 ? r : R; return [q * Math.cos(a), y + q * Math.sin(a)]; });
  const kladne = r => (Q.obsah(r) < 0 ? r.slice().reverse() : r);
  const spoj = (...R) => Q.sjednot(R.map(kladne)), bez = (A, ...R) => Q.rozdil(A, R.map(kladne));
  const TVARY = {
    srdce: ['❤️ Srdce', () => [hladka(zrc([[0, 0, 1], [22, 22], [44, 46], [50, 70], [38, 90], [18, 92], [0, 76, 1]]))]],
    hvezda: ['⭐ Hvězda', () => [hvezda(5, 50, 23, 42)]],
    slunce: ['☀️ Slunce', () => spoj(hvezda(12, 50, 34, 50), E(0, 50, 36, 36))],
    mrak: ['☁️ Mrak', () => spoj(E(-32, 18, 26, 18), E(32, 18, 26, 18), E(-10, 34, 28, 27), E(20, 34, 22, 20), [[-32, 0], [32, 0], [32, 20], [-32, 20]])],
    kvetina: ['🌼 Květina', () => {
      const L = Array.from({ length: 8 }, (_, i) => { const a = TAU * i / 8; return E(17 * Math.cos(a), 74 + 17 * Math.sin(a), 13, 7.5, a); });
      return bez(spoj(...L, E(0, 74, 12, 12), [[-2.6, 0], [2.6, 0], [2.6, 62], [-2.6, 62]], hladka([[0, 12, 1], [12, 18], [26, 36, 1], [10, 32]]), hladka([[0, 20, 1], [-12, 25], [-25, 42, 1], [-9, 39]])), E(0, 74, 6, 6));
    }],
    ryba: ['🐟 Ryba', () => bez(spoj(hladka([[52, 30, 1], [36, 46], [8, 54], [-20, 44], [-38, 33], [-38, 27], [-20, 16], [8, 6], [36, 14]]), hladka([[-32, 30, 1], [-58, 56, 1], [-50, 30], [-58, 4, 1]]), hladka([[16, 48, 1], [2, 68], [-14, 66, 1], [-10, 46, 1]]), hladka([[8, 10, 1], [-4, -4], [-14, 0, 1], [-10, 14, 1]])), E(34, 34, 3.4, 3.4))],
    lod: ['⛵ Plachetnice', () => spoj([[-46, 20], [50, 20], [36, 0], [-34, 0]], [[-2, 18], [2, 18], [2, 104], [-2, 104]], hladka([[4, 28, 1], [44, 28, 1], [34, 60], [4, 100, 1]]), hladka([[-5, 28, 1], [-5, 86, 1], [-26, 52], [-36, 28, 1]]), [[1, 24], [5, 24], [5, 34], [1, 34]], [[-6, 24], [-1, 24], [-1, 34], [-6, 34]], [[1, 92], [5, 92], [5, 98], [1, 98]], [[-6, 78], [-1, 78], [-1, 84], [-6, 84]], hladka([[1, 104, 1], [18, 99, 1], [1, 95, 1]]))],
    tucnak: ['🐧 Tučňák', () => bez(spoj(hladka(zrc([[0, 2], [18, 5], [27, 28], [22, 56], [16, 72], [15, 84], [9, 95], [0, 98]])), hladka([[22, 60, 1], [34, 44], [38, 24, 1], [26, 32], [20, 40]]), hladka([[-22, 60, 1], [-34, 44], [-38, 24, 1], [-26, 32], [-20, 40]]), E(12, 3, 13, 4), E(-12, 3, 13, 4), hladka([[12, 88, 1], [30, 82, 1], [12, 78, 1]])), E(5, 86, 2.6, 2.6))],
    raketa: ['🚀 Raketa', () => bez(spoj(hladka(zrc([[0, 100, 1], [13, 78], [16, 50], [12, 14, 1], [0, 14]])), hladka([[13, 44, 1], [30, 22], [30, 2, 1], [11, 18, 1]]), hladka([[-13, 44, 1], [-30, 22], [-30, 2, 1], [-11, 18, 1]]), [[-6, 0], [6, 0], [8, 16], [-8, 16]]), E(0, 62, 6.5, 6.5))],
    balon: ['🎈 Horkovzdušný balon', () => spoj(hladka(zrc([[0, 100], [24, 95], [36, 74], [30, 50], [12, 28, 1], [0, 28]])), [[-10, 0], [10, 0], [11, 15], [-11, 15]], [[-10, 14], [-8, 14], [-8, 32], [-12, 32]], [[8, 14], [10, 14], [12, 32], [8, 32]], [[-1.2, 14], [1.2, 14], [1.2, 32], [-1.2, 32]])],
  };
  Object.assign(TVARY, {
    sova: ['🦉 Sova', () => bez(spoj(hladka(zrc([[0, 6], [14, 5], [24, 24], [27, 50], [25, 74], [20, 88], [19, 99, 1], [9, 92], [0, 91]])), E(-9, 4, 8, 4), E(9, 4, 8, 4)), E(-10, 74, 6.5, 6.5), E(10, 74, 6.5, 6.5), hladka([[0, 70, 1], [3.6, 62], [0, 56, 1], [-3.6, 62]]))],
    andel: ['👼 Anděl', () => bez(spoj(hladka(zrc([[0, 0], [26, 0, 1], [20, 24], [10, 50], [8, 62, 1], [0, 64]])), E(0, 73, 11, 12), hladka([[9, 52, 1], [20, 40], [7, 34, 1], [4, 44]]), hladka([[-9, 52, 1], [-20, 40], [-7, 34, 1], [-4, 44]]), E(0, 91, 13, 5), [[-2, 82], [2, 82], [2, 92], [-2, 92]]), E(0, 92, 8.5, 2))],
    motyltelo: ['🦋 Motýl', () => spoj(hladka(zrc([[0, 0, 1], [5, 18], [6, 44], [8, 60], [6, 70], [7, 78], [0, 85]])), Q.pruh([[1, 80], [6, 92], [15, 99]], 3.2), Q.pruh([[-1, 80], [-6, 92], [-15, 99]], 3.2), E(15, 99, 3.4, 3.4), E(-15, 99, 3.4, 3.4))],
    netopyr: ['🦇 Netopýr', () => bez(spoj(hladka(zrc([[0, 2], [7, 0, 1], [13, 22], [17, 48], [14, 64], [17, 74], [17, 98, 1], [7, 87], [0, 86]]))), E(-6.5, 74, 3, 3), E(6.5, 74, 3, 3))],
  });
  /* křídla: kloub v počátku, špička v [1, y], y nahoru; pravé křídlo */
  const KRIDLA = {
    // [náběžná hrana, pera: [kořen x, y, úhel °, délka, šířka]]
    ptaci: ['ptačí', [[-0.02, 0.09], [0.2, 0.2], [0.45, 0.24], [0.68, 0.17], [0.7, 0.05], [0.4, -0.03], [0, -0.09]], [[0.5, 0.12, 2, 0.62, 0.13], [0.48, 0.08, -13, 0.56, 0.14], [0.44, 0.06, -28, 0.5, 0.15], [0.38, 0.05, -43, 0.43, 0.15], [0.3, 0.05, -58, 0.32, 0.14], [0.2, 0.04, -70, 0.27, 0.13]]],
    netopyri: ['netopýří', [[0, 0.1, 1], [0.22, 0.2], [0.34, 0.36, 1], [0.7, 0.3], [1, 0.04, 1], [0.84, 0.02], [0.74, -0.24, 1], [0.6, -0.06], [0.46, -0.3, 1], [0.34, -0.09], [0.18, -0.24, 1], [0, -0.1, 1]]],
    motyli: ['motýlí', [[0, 0.1, 1], [0.25, 0.42], [0.62, 0.72], [0.95, 0.68], [0.96, 0.36], [0.7, 0.08], [0.56, 0.0, 1], [0.76, -0.12], [0.76, -0.4], [0.5, -0.52], [0.24, -0.34], [0, -0.1, 1]]],
    andelska: ['andělská', [[0, 0.1, 1], [0.1, 0.3], [0.3, 0.48], [0.52, 0.5], [0.56, 0.38], [0.36, 0.12], [0.16, -0.08], [0, -0.1, 1]], [[0.34, 0.36, 36, 0.74, 0.17], [0.36, 0.33, 23, 0.6, 0.17], [0.35, 0.28, 9, 0.55, 0.16], [0.32, 0.22, -5, 0.5, 0.16], [0.26, 0.15, -19, 0.44, 0.15], [0.18, 0.07, -34, 0.38, 0.14]]],
  };
  /** Prstence křídla dané délky (mm, sjednotí je jádro), v kloubu nejmíň 12 mm vysoké – drží ho rameno z jádra. */
  const kridlo = (druh, delka) => {
    const [, hrana, pera = []] = KRIDLA[druh] || KRIDLA.ptaci, R = [hladka(hrana)];
    for (const [x, y, u, l, w] of pera) { const a = u * Math.PI / 180, c = Math.cos(a), si = Math.sin(a); R.push(hladka([[0, -w * 0.45], [l * 0.7, -w * 0.62], [l * 0.96, -w * 0.3], [l, 0.05 * w], [l * 0.9, w * 0.42], [l * 0.55, w * 0.62], [0, w * 0.45]]).map(b => [x + b[0] * c - b[1] * si, y + b[0] * si + b[1] * c])); }
    const m = Math.max(...R.flat().map(b => b[0])); return R.map(r => Q.zjednodus(r.map(b => [b[0] / m * delka, b[1] / m * delka]), 0.05));
  };
  /** Vlastní silueta: [[x, y, x, y…], …] v tisícinách výšky, y nahoru, první je obrys, ostatní otvory. Nesmysly zahodí. */
  function overVlastni(v) {
    if (!Array.isArray(v)) return []; let n = 0; const O = [];
    for (const r of v.slice(0, 30)) { if (!Array.isArray(r) || r.length < 6 || r.length % 2 || (n += r.length) > 2400) { if (!O.length) return []; continue; } const c = r.map(x => Math.round(+x)); if (c.every(x => Number.isFinite(x) && Math.abs(x) <= 20000)) O.push(c); else if (!O.length) return []; }
    if (!O.length) return []; const p = r => { let s = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) s += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.abs(s / 2); }; return p(O[0]) > 2000 ? O : [];
  }
  const seznam = [], data = {};
  for (const k of ['kun', 'jednorozec', 'jelen', 'zajic', 'veverka', 'liska', 'vlk', 'medved', 'kockaprofil', 'ptak', 'havran', 'drakmlade', 'drak', 'drak2', 'gryf', 'fenix']) if (D[k]) { data[k] = D[k]; seznam.push([k, D[k].n]); }
  for (const k in TVARY) seznam.push([k, TVARY[k][0]]);
  const mez = {};
  /** prstence figurky dané výšky, pata na y = 0, osa v těžišti paty (spodní desetiny) */
  function tvar(klic, vyska, vlastni) {
    const vl = klic === 'vlastni' && vlastni && vlastni.length ? vlastni : null; if (klic === 'vlastni') { klic = vl ? 'vlastni:' + JSON.stringify(vl) : 'hvezda'; if (!mez[klic] && Object.keys(mez).length > 60) for (const k in mez) if (/^vlastni:/.test(k)) delete mez[k]; }
    if (!mez[klic]) {
      let O;
      if (vl) { const r = a => { const V = []; for (let i = 0; i < a.length; i += 2) V.push([a[i], a[i + 1]]); return V; }, A = Q.sjednot([kladne(r(vl[0]))]); O = vl.length > 1 ? Q.rozdil(A, vl.slice(1).map(r).map(kladne)) : A; } else if (data[klic]) {
        const q = data[klic], r = a => a.reduce((V, x, i) => (i % 2 ? V[V.length - 1].push(1000 - x) : V.push([x]), V), []);
        O = Q.rozdil(Q.sjednot(q.p.map(r).map(kladne)), (q.d || []).map(r).map(kladne));
      } else O = (TVARY[klic] || TVARY.hvezda)[1]();
      const k = Q.kusy(O)[0]; O = [k.obrys, ...k.diry];
      const b = Q.obal(O), v = b[3] - b[1];
      // osa = těžiště siluety, aby figurka na tyčce nepřevažovala; pata = nejnižší bod nad osou
      let S = 0, X = 0; for (const r of O) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const w = r[j][0] * r[i][1] - r[i][0] * r[j][1]; S += w; X += (r[j][0] + r[i][0]) * w; }
      const ox = X / (3 * S);
      mez[klic] = Q.mapuj(O, (x, y) => [(x - ox) / v, (y - b[1]) / v]).map(r => Q.zjednodus(r, 0.0012));
    }
    return Q.mapuj(mez[klic], (x, y) => [x * vyska, y * vyska]);
  }
  const API = { seznam, tvar, kridlo, KRIDLA, overVlastni, hladka, elipsa: E };
  if (uzel) module.exports = API; else window.HRACKY_FIGURY = API;
})();
