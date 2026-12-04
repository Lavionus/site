/* ============================================================
   sochar/jadro/alfy.js – alfa razítka (šedotónové vzory 0..1) pro štětce (bez DOM, běží i v node).
   Alfa = {data: Float32Array(vel²), vel, rezim: 'razitko' | 'vzor'}:
   - razítko: jeden otisk uprostřed štětce, natočený podle směru tahu (mimo kruh 0)
   - vzor: dlaždice opakovaná po povrchu (průmět do tečné roviny) → souvislá struktura bez švů
   Všechny procedurální vzory jsou dlaždicové (okraje navazují), takže fungují v obou režimech.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};
  const { floor, abs, sqrt, sin, cos, min, max, PI, hypot } = Math;
  const fr = x => x - floor(x);
  const hladce = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** Pseudonáhodné číslo pro celočíselnou buňku (dlaždicově: souřadnice modulo n). */
  const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  /** Worleyův šum v dlaždici n×n buněk → [F1, F2] (vzdálenosti v jednotkách buňky). */
  function worley(u, v, n, s) {
    const x = u * n, y = v * n, cx = floor(x), cy = floor(y); let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j, mx = ((gx % n) + n) % n, my = ((gy % n) + n) % n;
      const d = hypot(gx + hash(mx, my, s) - x, gy + hash(mx, my, s + 7) - y);
      if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    return [f1, f2];
  }
  /** Hodnotový šum v dlaždici (bilineárně, hladce), oktávy. */
  function sum(u, v, n, s, okt = 4) {
    let a = 0, amp = 0.5, norm = 0;
    for (let o = 0; o < okt; o++) {
      const m = n << o, x = u * m, y = v * m, x0 = floor(x), y0 = floor(y), tx = x - x0, ty = y - y0;
      const g = (i, j) => hash(((i % m) + m) % m, ((j % m) + m) % m, s + o * 31);
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      a += amp * (g(x0, y0) * (1 - sx) * (1 - sy) + g(x0 + 1, y0) * sx * (1 - sy) + g(x0, y0 + 1) * (1 - sx) * sy + g(x0 + 1, y0 + 1) * sx * sy);
      norm += amp; amp *= 0.5;
    }
    return a / norm;
  }

  /* vzory: f(u, v) pro u, v ∈ [0, 1), výsledek 0..1 (1 = nejvíc hmoty) */
  const DRUHY = {
    supiny: { nazev: 'Šupiny', ikona: '🐉', rezim: 'vzor', f: (u, v) => {
      const n = 6, y = v * n, r = floor(y), x = u * n + (r % 2) * 0.5, cx = floor(x) + 0.5, d = hypot(x - cx, (y - r - 0.15) * 1.25);
      return d < 0.62 ? hladce(0.62, 0.05, d) * (0.55 + 0.45 * (y - r)) : 0;
    } },
    kuze: { nazev: 'Kůže', ikona: '🖐️', rezim: 'vzor', f: (u, v) => {
      const [f1] = worley(u, v, 10, 3), p = hladce(0, 0.22, f1);
      return 0.75 * p + 0.25 * sum(u, v, 6, 4, 3);
    } },
    kamen: { nazev: 'Kámen', ikona: '🪨', rezim: 'vzor', f: (u, v) => {
      const [f1, f2] = worley(u, v, 5, 11), hrana = hladce(0, 0.12, f2 - f1);
      return hrana * (0.55 + 0.45 * sum(u, v, 4, 12, 4));
    } },
    cihly: { nazev: 'Cihly', ikona: '🧱', rezim: 'vzor', f: (u, v) => {
      const ry = 8, rx = 4, y = v * ry, r = floor(y), x = u * rx + (r % 2) * 0.5;
      const dx = min(fr(x), 1 - fr(x)) * 2, dy = min(fr(y), 1 - fr(y)) * 2;
      return hladce(0.02, 0.12, dx * 0.5) * hladce(0.04, 0.2, dy) * (0.9 + 0.1 * sum(u, v, 8, 5, 2));
    } },
    tkanina: { nazev: 'Tkanina', ikona: '🧶', rezim: 'vzor', f: (u, v) => {
      const n = 12, x = u * n, y = v * n, cx = floor(x), cy = floor(y), nahore = (cx + cy) % 2 === 0;
      const a = sin(PI * fr(y)), b = sin(PI * fr(x));
      return nahore ? 0.5 + 0.5 * a * (0.6 + 0.4 * cos(PI * (fr(x) - 0.5))) : 0.5 + 0.5 * b * (0.6 + 0.4 * cos(PI * (fr(y) - 0.5)));
    } },
    puntiky: { nazev: 'Puntíky', ikona: '⚫', rezim: 'vzor', f: (u, v) => {
      const n = 6, d = hypot(fr(u * n) - 0.5, fr(v * n) - 0.5);
      return hladce(0.32, 0.18, d);
    } },
    vrasky: { nazev: 'Vrásky', ikona: '〰️', rezim: 'vzor', f: (u, v) => {
      const y = v * 7 + 0.18 * sin(u * 2 * PI * 2) + 0.08 * sin(u * 2 * PI * 5);
      return 1 - hladce(0, 0.3, abs(fr(y) - 0.5) * 2) * 0.9 - 0.1 * sum(u, v, 6, 9, 2);
    } },
    hvezda: { nazev: 'Hvězda', ikona: '⭐', rezim: 'razitko', f: (u, v) => {
      const x = u * 2 - 1, y = v * 2 - 1, r = hypot(x, y), a = Math.atan2(y, x), m = 0.55 + 0.35 * cos(5 * a);
      return hladce(m, m - 0.15, r);
    } },
    kruh: { nazev: 'Kroužek', ikona: '⭕', rezim: 'razitko', f: (u, v) => {
      const r = hypot(u * 2 - 1, v * 2 - 1); return hladce(0.25, 0.4, r) * hladce(0.85, 0.7, r);
    } },
  };

  /** Vyrobí alfu daného druhu (vel × vel). */
  function vyrob(druh, vel = 256) {
    const d = DRUHY[druh]; if (!d) return null;
    const data = new Float32Array(vel * vel);
    for (let j = 0; j < vel; j++) for (let i = 0; i < vel; i++) data[j * vel + i] = max(0, min(1, d.f((i + 0.5) / vel, (j + 0.5) / vel)));
    return { druh, data, vel, rezim: d.rezim };
  }
  /** Alfa z RGBA obrázku (ImageData-like {data, width, height}) → čtverec vel (jas, volitelně invertovaný). */
  function zObrazku(img, vel = 256, invertovat = false) {
    const data = new Float32Array(vel * vel), { width: w, height: h } = img;
    for (let j = 0; j < vel; j++) for (let i = 0; i < vel; i++) {
      const x = min(w - 1, floor((i + 0.5) / vel * w)), y = min(h - 1, floor((j + 0.5) / vel * h)), o = (y * w + x) * 4;
      let v = (0.299 * img.data[o] + 0.587 * img.data[o + 1] + 0.114 * img.data[o + 2]) / 255 * (img.data[o + 3] / 255);
      data[j * vel + i] = invertovat ? 1 - v : v;
    }
    return { druh: 'vlastni', data, vel, rezim: 'razitko' };
  }
  /** Vzorek alfy v (u, v): razítko mimo [0,1] = 0, vzor se opakuje. Bilineárně. */
  function vzorek(a, u, v) {
    const n = a.vel;
    if (a.rezim !== 'vzor' && (u < 0 || u > 1 || v < 0 || v > 1)) return 0;
    let x = u * n - 0.5, y = v * n - 0.5;
    const x0 = floor(x), y0 = floor(y), tx = x - x0, ty = y - y0;
    const g = (i, j) => { i = ((i % n) + n) % n; j = ((j % n) + n) % n; return a.data[j * n + i]; };
    return g(x0, y0) * (1 - tx) * (1 - ty) + g(x0 + 1, y0) * tx * (1 - ty) + g(x0, y0 + 1) * (1 - tx) * ty + g(x0 + 1, y0 + 1) * tx * ty;
  }

  SCH.alfy = { DRUHY, vyrob, zObrazku, vzorek };
})();
