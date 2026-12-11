/* ============================================================
   papirove_zalozky/motivy.js – siluety, které z knihy vykukují nad pásek.

   Motiv = { nazev, tvar() → {plne: [plochy], diry: [otvory], pata} }
   Souřadnice libovolné (y dolů, osa pásku x = 0); jádro si je přepočítá:
   horní okraj siluety → „velikost“ mm nad horní hranou pásku, která leží
   na výšce `pata`. Co je pod patou, splyne s páskem.
   Body obrysu [x, y] se vyhlazují, [x, y, 1] je ostrý roh.

   Draci a zvířata jsou obrysy z obrázků (siluety_data.js – generuje
   tools/zalozky_siluety.py z podkladů lokálního modelu); jednoduché
   tvary níže se skládají z elips a mnohoúhelníků přímo tady.
   ============================================================ */
(function (koren) {
  'use strict';
  function registruj(Z) {
    const G = Z.G, M = Z.MOTIVY, TAU = G.TAU;
    const hl = (b, n) => G.kladne(G.hladka(b, true, n || 8));
    const mn = p => G.kladne(p);
    const zrc = polys => polys.concat(polys.map(p => p.map(([x, y]) => [-x, y]).reverse()));
    const E = G.elipsa, K = G.kruh, O = G.obdelnik;

    M.zadny = { nazev: '— bez siluety', tvar: () => ({ plne: [], diry: [], pata: 1 }) };
    M.vlastni = { nazev: '📷 Vlastní obrázek…' };   // tvar je v p.hlava.vlastni (obkreslí ho stránka)

    /* ---------- obrysy z obrázků ---------- */
    const DATA = (typeof module !== 'undefined' && module.exports) ? require('./siluety_data.js') : (koren.PAPZAL_SILUETY || {});
    const body = c => { const o = []; for (let i = 0; i < c.length; i += 2) o.push([c[i] / 1000, c[i + 1] / 1000]); return G.kladne(o); };
    for (const k of Object.keys(DATA)) { const d = DATA[k]; M[k] = { nazev: d.n, tvar: () => ({ pata: d.pata, plne: d.p.map(body), diry: d.d.map(body) }) }; }

    /* ---------- zvířata z elips a mnohoúhelníků ---------- */
    M.kocka = { nazev: '🐈‍⬛ Kočka zezadu', tvar: () => {
      const ocas = [[0.2, 0.93]].concat(G.bezier([0.2, 0.93], [0.52, 0.98], [0.47, 0.66], 14), G.bezier([0.47, 0.66], [0.44, 0.5], [0.36, 0.56], 8));
      return { pata: 1, plne: G.sjednot([E(0, 0.68, 0.27, 0.33, 48), E(0, 0.27, 0.2, 0.17, 40),
        ...zrc([mn([[0.19, 0.24], [0.17, 0.0], [0.04, 0.13]])]), ...G.tahy([ocas], 0.075)]), diry: [] };
    } };
    M.sova = { nazev: '🦉 Sova', tvar: () => {
      const pera = [];
      for (let r = 0; r < 3; r++) for (let i = -1; i <= 1; i++) { const x = (i + (r % 2 ? 0.5 : 0)) * 0.155, y = 0.58 + r * 0.115; if (Math.abs(x) < 0.2) pera.push(G.oblouk(x, y, 0.048, 0.2, Math.PI - 0.2, 8)); }
      return { pata: 0.97, plne: G.sjednot([E(0, 0.58, 0.31, 0.42, 56), ...zrc([mn([[0.29, 0.38], [0.27, 0.06], [0.06, 0.2]])])]),
        diry: [...zrc([K(0.125, 0.36, 0.08, 28)]), mn([[0, 0.43], [0.04, 0.48], [0, 0.55], [-0.04, 0.48]]), ...G.tahy(pera, 0.022)] };
    } };
    M.netopyr = { nazev: '🦇 Netopýr', tvar: () => {
      const p = [[0, 0.02], [0.05, -0.12], [0.09, 0.02], [0.13, 0.06], [0.35, -0.08], [0.62, -0.14], [0.86, -0.08], [1.0, 0.05]];
      let a = p[p.length - 1];
      for (const b of [[0.74, 0.16], [0.5, 0.2], [0.28, 0.22], [0.13, 0.2]]) {
        p.push(...G.bezier(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.3 * Math.hypot(b[0] - a[0], b[1] - a[1])], b, 8)); a = b;
      }
      p.push([0.1, 0.33], [0.04, 0.42], [0, 0.44]);
      return { pata: 0.3, plne: [G.zrcadli(p)], diry: [] };
    } };
    M.motyl = { nazev: '🦋 Motýl', tvar: () => ({ pata: 0.72, plne: G.sjednot([...zrc([E(0.26, 0.3, 0.25, 0.2, 40, -0.5), E(0.2, 0.64, 0.17, 0.2, 36, 0.35)]), E(0, 0.47, 0.045, 0.3, 24),
      ...G.tahy(zrc([[[0.01, 0.2]].concat(G.bezier([0.01, 0.2], [0.05, 0.04], [0.16, 0.0], 8))]), 0.02)]),
      diry: zrc([E(0.27, 0.3, 0.14, 0.09, 28, -0.5), E(0.2, 0.63, 0.08, 0.1, 24, 0.35)]) }) };

    /* ---------- příroda ---------- */
    M.strom = { nazev: '🌳 Strom', tvar: () => ({ pata: 1, plne: G.sjednot([K(0, 0.3, 0.28, 40), K(-0.24, 0.42, 0.2, 32), K(0.24, 0.42, 0.2, 32), K(-0.12, 0.56, 0.18, 32), K(0.14, 0.56, 0.19, 32),
      mn([[-0.07, 0.55], [0.07, 0.55], [0.1, 1], [-0.1, 1]]), ...G.tahy([[[0, 0.7], [-0.2, 0.52]], [[0, 0.74], [0.2, 0.55]]], 0.05)]), diry: [] }) };
    M.smrk = { nazev: '🌲 Smrk', tvar: () => ({ pata: 1, plne: G.sjednot([mn([[0, 0], [0.22, 0.34], [-0.22, 0.34]]), mn([[0, 0.2], [0.32, 0.62], [-0.32, 0.62]]), mn([[0, 0.44], [0.42, 0.9], [-0.42, 0.9]]), O(-0.07, 0.85, 0.07, 1)]), diry: [] }) };
    M.houba = { nazev: '🍄 Muchomůrka', tvar: () => ({ pata: 1, plne: G.sjednot([mn(G.oblouk(0, 0.52, 0.48, Math.PI, TAU, 40).map(([x, y]) => [x, 0.52 + (y - 0.52) * 0.95]).concat([[0.4, 0.6], [-0.4, 0.6]])),
      mn([[-0.11, 0.55], [0.11, 0.55], [0.15, 1], [-0.15, 1]])]), diry: [K(-0.2, 0.34, 0.07), K(0.12, 0.24, 0.085), K(0.3, 0.44, 0.05), K(-0.03, 0.44, 0.045), K(-0.34, 0.5, 0.035)] }) };
    M.kvet = { nazev: '🌷 Květ', tvar: () => {
      const okvet = [];
      for (let i = 0; i < 6; i++) { const a = TAU * i / 6; okvet.push(E(0.24 * Math.sin(a), 0.36 - 0.24 * Math.cos(a), 0.15, 0.24, 32, a)); }
      return { pata: 0.92, plne: G.sjednot(okvet.concat([K(0, 0.36, 0.14), O(-0.05, 0.6, 0.05, 1), E(0.16, 0.84, 0.16, 0.06, 24, -0.6), E(-0.16, 0.84, 0.16, 0.06, 24, 0.6)])), diry: [K(0, 0.36, 0.085, 28)] };
    } };
    M.mesic = { nazev: '🌙 Měsíc', tvar: () => ({ pata: 0.86, plne: G.rozdil([K(0, 0.5, 0.5, 96)], [K(0.2, 0.4, 0.44, 96)]), diry: [] }) };
    M.hvezda = { nazev: '⭐ Hvězda', tvar: () => { const o = []; for (let i = 0; i < 10; i++) { const a = Math.PI * i / 5, r = i % 2 ? 0.22 : 0.52; o.push([r * Math.sin(a), 0.52 - r * Math.cos(a)]); } return { pata: 0.72, plne: [mn(o)], diry: [] }; } };
    M.srdce = { nazev: '❤️ Srdce', tvar: () => { const o = []; for (let i = 0; i < 56; i++) { const t = TAU * i / 56; o.push([16 * Math.sin(t) ** 3 / 32, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 32]); } return { pata: 0.28, plne: [mn(o)], diry: [] }; } };

    /* ---------- pohádka ---------- */
    M.hrad = { nazev: '🏰 Hrad', tvar: () => {
      const cimburi = (x0, x1, y, n, v) => { const o = [], s = (x1 - x0) / (2 * n - 1); for (let i = 0; i < n; i++) o.push(O(x0 + 2 * i * s, y - v, x0 + (2 * i + 1) * s, y + 0.01)); return o; };
      const okno = (cx, y, w, h) => mn([[cx - w / 2, y + h], [cx - w / 2, y + w / 2]].concat(G.oblouk(cx, y + w / 2, w / 2, Math.PI, TAU, 8), [[cx + w / 2, y + h]]));
      return { pata: 1, plne: G.sjednot([O(-0.15, 0.2, 0.15, 1), ...cimburi(-0.18, 0.18, 0.2, 3, 0.07), O(-0.18, 0.2, 0.18, 0.26),
        O(-0.46, 0.5, -0.24, 1), ...cimburi(-0.48, -0.22, 0.5, 2, 0.07), O(-0.48, 0.5, -0.22, 0.55),
        O(0.24, 0.5, 0.46, 1), ...cimburi(0.22, 0.48, 0.5, 2, 0.07), O(0.22, 0.5, 0.48, 0.55),
        O(-0.3, 0.72, 0.3, 1), ...cimburi(-0.24, 0.24, 0.72, 5, 0.05),
        O(-0.016, 0, 0.016, 0.14), mn([[0.01, 0.0], [0.13, 0.04], [0.01, 0.08]])]),
        diry: [okno(0, 0.36, 0.09, 0.17), okno(-0.35, 0.64, 0.07, 0.13), okno(0.35, 0.64, 0.07, 0.13)] };
    } };
    M.koruna = { nazev: '👑 Koruna', tvar: () => ({ pata: 1, plne: G.sjednot([mn([[-0.42, 1], [-0.46, 0.28], [-0.23, 0.56], [0, 0.12], [0.23, 0.56], [0.46, 0.28], [0.42, 1]]),
      K(-0.46, 0.24, 0.06, 20), K(0.46, 0.24, 0.06, 20), K(0, 0.08, 0.075, 24)]),
      diry: [mn([[0, 0.66], [0.06, 0.76], [0, 0.86], [-0.06, 0.76]]), ...zrc([K(0.24, 0.78, 0.045, 16)])] }) };
    M.mec = { nazev: '🗡️ Meč (jílec)', tvar: () => ({ pata: 0.8, plne: G.sjednot([K(0, 0.09, 0.09, 28), mn([[-0.05, 0.15], [0.05, 0.15], [0.07, 0.64], [-0.07, 0.64]]),
      mn(G.hladka([[-0.45, 0.6, 1], [-0.2, 0.63], [0.2, 0.63], [0.45, 0.6, 1], [0.44, 0.7, 1], [0.2, 0.74], [-0.2, 0.74], [-0.44, 0.7, 1]], true, 6)), mn([[-0.14, 0.72], [0.14, 0.72], [0.2, 0.85], [-0.2, 0.85]])]),
      diry: [K(0, 0.09, 0.035, 14)] }) };
    M.lod = { nazev: '⛵ Plachetnice', tvar: () => ({ pata: 1, plne: G.sjednot([mn([[-0.48, 0.76], [0.48, 0.76], [0.34, 1], [-0.34, 1]]), O(-0.022, 0.02, 0.022, 0.8),
      mn(G.hladka([[0.01, 0.08, 1], [0.3, 0.4], [0.42, 0.7, 1], [0.01, 0.7, 1]], true, 6)), mn(G.hladka([[-0.01, 0.2, 1], [-0.01, 0.7, 1], [-0.36, 0.7, 1], [-0.22, 0.46]], true, 6)),
      mn([[0.01, 0.0], [0.15, 0.04], [0.01, 0.08]])]), diry: [...[-0.2, 0, 0.2].map(x => K(x, 0.88, 0.035, 14))] }) };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = registruj;
  else registruj(koren.PAPZAL);
})(typeof window !== 'undefined' ? window : globalThis);
