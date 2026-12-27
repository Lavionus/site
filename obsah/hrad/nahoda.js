/* Kamenný pán – náhoda. Stav generátoru je číslo ve stavu hry (S.rng), takže uložená hra pokračuje shodně. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};

  // mulberry32 nad objektem s polem `rng`
  function dalsi(o) {
    o.rng = (o.rng + 0x6D2B79F5) | 0;
    let t = o.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rozsah = (o, a, b) => a + (b - a) * dalsi(o);
  const cele = (o, a, b) => a + Math.floor(dalsi(o) * (b - a + 1));
  const vyber = (o, pole) => pole[Math.floor(dalsi(o) * pole.length)];
  const sance = (o, p) => dalsi(o) < p;

  function zeSlova(s) {
    let h = 2166136261;
    for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
    return h | 0;
  }

  function hash2(x, y, s) {
    let h = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d); h ^= h >>> 12;
    h = Math.imul(h + x | 0, 374761393); h ^= h >>> 15;
    h = Math.imul(h + y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // hladký hodnotový šum 0–1
  function sum2(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function fbm(x, y, s, okt) {
    let v = 0, a = 0.5, n = 0;
    for (let i = 0; i < (okt || 4); i++) { v += a * sum2(x, y, s + i * 17); n += a; a *= 0.5; x *= 2.03; y *= 2.03; }
    return v / n;
  }

  H.N = { dalsi, rozsah, cele, vyber, sance, zeSlova, hash2, sum2, fbm };
})(typeof window !== 'undefined' ? window : globalThis);
