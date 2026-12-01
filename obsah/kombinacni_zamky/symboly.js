/* Kombinační zámky – symboly na kotoučích: číslice a písmena z jednotahového písma pantografu (pantograf/pismo.js – načtené jako knihovna,
   nekopírované) a vlastní jednotahové obrázky pro dětský zámek. Vše jako lomené čáry v mm, střed symbolu v [0, 0], y nahoru.
   symbol(sada, i, vyska) → {cary: [[[x, y]…]…], sirka}; popisek(sada, i) → text („A“, „7“, „hvězda“). Bez DOM, běží i v node. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const PISMO = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const TAU = 2 * Math.PI;

  const kruh = (cx, cy, r, n = 14, a0 = 0, a1 = TAU) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const hvezda = (() => { const b = []; for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 1.25 : 3; b.push([3 + r * Math.cos(a), 3.1 + r * Math.sin(a)]); } return b; })();
  const mesic = (() => {
    const v = kruh(3, 3, 2.8, 14, Math.PI / 3, 5 * Math.PI / 3);              // vnější oblouk přes levou stranu (shora dolů)
    const cx = 4.2, xk = 3 + 2.8 * Math.cos(Math.PI / 3), yk = 2.8 * Math.sin(Math.PI / 3);
    const r = Math.hypot(xk - cx, yk), a = Math.atan2(yk, xk - cx);
    return v.concat(kruh(cx, 3, r, 10, -a, a - TAU).slice(1));               // vnitřní oblouk zdola zpět nahoru
  })();
  /** Obrázky: mřížka 6 × 6 (účaří 0), jednotahové lomené čáry. */
  const OBRAZKY = [
    { id: 'hvezda', nazev: 'hvězda', cary: [hvezda] },
    { id: 'srdce', nazev: 'srdce', cary: [[[3, 0.3], [0.6, 2.7], [0.3, 4.2], [1, 5.4], [2.2, 5.6], [3, 4.6], [3.8, 5.6], [5, 5.4], [5.7, 4.2], [5.4, 2.7], [3, 0.3]]] },
    { id: 'kruh', nazev: 'kruh', cary: [kruh(3, 3, 2.7, 16)] },
    { id: 'trojuhelnik', nazev: 'trojúhelník', cary: [[[0.3, 0.6], [5.7, 0.6], [3, 5.6], [0.3, 0.6]]] },
    { id: 'ctverec', nazev: 'čtverec', cary: [[[0.6, 0.6], [5.4, 0.6], [5.4, 5.4], [0.6, 5.4], [0.6, 0.6]]] },
    { id: 'mesic', nazev: 'měsíc', cary: [mesic] },
    { id: 'slunce', nazev: 'slunce', cary: [kruh(3, 3, 1.35, 12)].concat(Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return [[3 + 2.05 * Math.cos(a), 3 + 2.05 * Math.sin(a)], [3 + 2.9 * Math.cos(a), 3 + 2.9 * Math.sin(a)]]; })) },
    { id: 'domek', nazev: 'domek', cary: [[[0.6, 0], [0.6, 3.3], [3, 5.8], [5.4, 3.3], [5.4, 0], [0.6, 0]], [[2.3, 0], [2.3, 2], [3.7, 2], [3.7, 0]]] },
    { id: 'ryba', nazev: 'ryba', cary: [[[0.3, 3], [1.7, 4.4], [3.2, 4.5], [4.4, 3.5], [5.8, 4.6], [5.8, 1.4], [4.4, 2.5], [3.2, 1.5], [1.7, 1.6], [0.3, 3]], [[1.55, 3.25], [1.75, 3.25]]] },
    { id: 'strom', nazev: 'stromek', cary: [[[3, 0], [3, 1.6]], [[0.6, 1.6], [5.4, 1.6], [3, 5.9], [0.6, 1.6]]] },
    { id: 'blesk', nazev: 'blesk', cary: [[[3.9, 5.9], [1.5, 2.9], [3.2, 2.9], [2.1, 0.1], [4.6, 3.3], [2.9, 3.3], [3.9, 5.9]]] },
    { id: 'kosoctverec', nazev: 'kosočtverec', cary: [[[3, 0.2], [5.6, 3], [3, 5.8], [0.4, 3], [3, 0.2]]] },
  ];
  const SADY = {
    cislice: { nazev: 'číslice 0–9', max: 10 },
    pismena: { nazev: 'písmena A–Z', max: 26 },
    obrazky: { nazev: 'obrázky (dětský)', max: OBRAZKY.length },
  };
  const ABECEDA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  /** Text popisku pozice i v sadě (pro výběr kombinace a výpisy). */
  function popisek(sada, i) {
    if (sada === 'cislice') return String(i);
    if (sada === 'pismena') return ABECEDA[i] || '?';
    return OBRAZKY[i] ? OBRAZKY[i].nazev : '?';
  }
  /** Krátká značka pro souhrny (obrázek = první písmeno názvu ve hranatých závorkách není hezké – použije se emoji-free zkratka). */
  const ZKRATKY_OBR = ['★', '♥', '●', '▲', '■', '☾', '☀', '⌂', '≈', '♣', '⚡', '◆'];
  const znak = (sada, i) => (sada === 'obrazky' ? ZKRATKY_OBR[i] || '?' : popisek(sada, i));

  /** Lomené čáry symbolu ve výšce „vyska“ mm, vystředěné na [0, 0]; sirka = šířka obrysu. */
  function symbol(sada, i, vyska) {
    let cary, w, h;
    if (sada === 'obrazky') {
      const o = OBRAZKY[i] || OBRAZKY[0], m = vyska / 6;
      cary = o.cary.map(l => l.map(([x, y]) => [x * m, y * m]));
      w = 6 * m; h = 6 * m;
    } else {
      const t = PISMO.text(popisek(sada, i), vyska);
      cary = t.cary; w = t.sirka; h = vyska;
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const l of cary) for (const [x, y] of l) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const cx = (x0 + x1) / 2, cy = sada === 'obrazky' ? (y0 + y1) / 2 : h / 2;
    return { cary: cary.map(l => l.map(([x, y]) => [x - cx, y - cy])), sirka: x1 - x0, vyska: h };
  }
  /** Poměr šířky k výšce nejširšího symbolu sady (pro vejití na obvod). */
  function pomerSirky(sada, P) {
    let m = 0;
    for (let i = 0; i < P; i++) { const s = symbol(sada, i, 6); m = Math.max(m, s.sirka / 6); }
    return m;
  }
  /** Zhuštění lomené čáry na úseky ≤ krok (kvůli zakřivenému povrchu). */
  function zhusti(l, krok) {
    const out = [l[0]];
    for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1], [bx, by] = l[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / krok));
      for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
    }
    return out;
  }

  const API = { OBRAZKY, SADY, ABECEDA, popisek, znak, symbol, pomerSirky, zhusti };
  if (uzel) module.exports = API; else window.KZ_SYMBOLY = API;
})();
