/* ============================================================
   sochar/jadro/podstavec.js – podstavec pod sochu s nápisem (bez DOM, běží i v node a ve workeru).
   p = {tvar: 'valec'|'kvadr'|'osmiuhelnik'|'skala', sirka, hloubka, vyska, zaobleni (mm), stred: [x, z], vrch (y),
        text: {pole: Float32Array (vzdálenost v px, < 0 uvnitř písmen), w, h, mmNaPx} | null,
        hloubkaTextu (mm), vystouply (true = písmo vystupuje, jinak vyryté), semeno}
   Nápis leží na přední straně (+Z) uprostřed výšky; u válce a skály je ovinutý po obvodu.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};
  const S = SCH.sdf;
  const { abs, max, min, hypot, atan2, SQRT1_2 } = Math;

  /** Bilineární vzorek 2D pole (px); mimo obrázek = daleko. */
  function vzorek(t, px, py) {
    if (px < 0 || py < 0 || px > t.w - 1 || py > t.h - 1) {
      const dx = max(0, -px, px - (t.w - 1)), dy = max(0, -py, py - (t.h - 1));
      return hypot(dx, dy) + t.okraj;
    }
    const x0 = Math.floor(px), y0 = Math.floor(py), x1 = min(x0 + 1, t.w - 1), y1 = min(y0 + 1, t.h - 1), fx = px - x0, fy = py - y0, P = t.pole;
    return (P[y0 * t.w + x0] * (1 - fx) + P[y0 * t.w + x1] * fx) * (1 - fy) + (P[y1 * t.w + x0] * (1 - fx) + P[y1 * t.w + x1] * fx) * fy;
  }

  function sdf(p) {
    const v = p.vyska, top = p.vrch, cy = top - v / 2, cx = p.stred[0], czz = p.stred[1], R = p.sirka / 2, zo = min(p.zaobleni || 0, v / 2.2, R * 0.5);
    let zakl, predek;            // základní tvar; předek(x, y, z) → {u, w, h} = souřadnice na přední ploše (mm) a výška nad ní
    const vytlac = (d2, x, y, z) => { const dx = d2 + zo, dy = abs(y - cy) - v / 2 + zo; return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - zo; };
    if (p.tvar === 'kvadr') {
      const hl = (p.hloubka || p.sirka) / 2;
      zakl = (x, y, z) => vytlac(max(abs(x - cx) - R, abs(z - czz) - hl), x, y, z);
      predek = (x, y, z) => [x - cx, y - cy, z - (czz + hl)];
    } else if (p.tvar === 'osmiuhelnik') {
      const a = R * Math.cos(Math.PI / 8);
      zakl = (x, y, z) => { const X = abs(x - cx), Z = abs(z - czz); return vytlac(max(X, Z, (X + Z) * SQRT1_2) - a, x, y, z); };
      predek = (x, y, z) => [x - cx, y - cy, z - (czz + a)];
    } else {
      const skala = p.tvar === 'skala', n = skala ? S.fbm(S.smichej(p.semeno || 1, 53), 3) : null;
      zakl = skala
        ? (x, y, z) => { const r0 = hypot(x - cx, z - czz) - R * (1 + 0.1 * n((x - cx) / R * 2.2, (y - cy) / R * 2.2, (z - czz) / R * 2.2)); return vytlac(r0 * 0.8, x, y, z); }
        : (x, y, z) => vytlac(hypot(x - cx, z - czz) - R, x, y, z);
      // ovinutí po obvodu: u = oblouk od předku, w = výška, h = vzdálenost od pláště ven
      predek = (x, y, z) => { const th = atan2(x - cx, z - czz); return [abs(th) < Math.PI * 0.6 ? th * R : 1e9, y - cy, hypot(x - cx, z - czz) - R]; };
    }
    let f = zakl;
    const t = p.text;
    if (t && t.pole && t.w && t.h) {
      t.okraj = 1;
      const hT = max(0.2, p.hloubkaTextu || 0.8), mm = t.mmNaPx;
      const pismo = (u, w) => vzorek(t, u / mm + (t.w - 1) / 2, (t.h - 1) / 2 - w / mm) * mm;      // vzdálenost od písmen v mm
      if (p.vystouply) f = (x, y, z) => { const [u, w, h] = predek(x, y, z), b = zakl(x, y, z); return min(b, max(pismo(u, w), h - hT, -h - 1.5 * hT)); };
      else f = (x, y, z) => { const [u, w, h] = predek(x, y, z), b = zakl(x, y, z); return max(b, -max(pismo(u, w), -h - hT)); };
    }
    const hl = p.tvar === 'kvadr' ? (p.hloubka || p.sirka) / 2 : R, rez = (p.vystouply ? (p.hloubkaTextu || 0.8) : 0) + R * (p.tvar === 'skala' ? 0.15 : 0.02) + 1;
    return { f, obal: { min: [cx - R - rez, top - v - 0.5, czz - hl - rez], max: [cx + R + rez, top + 0.5, czz + hl + rez] } };
  }

  /** Síť podstavce. h = krok mřížky (mm) – volí UI podle velikosti písma. */
  function vyrob(p, h, prubeh) {
    const t = sdf(p);
    if (SCH.generator && SCH.generator.rozsirObal) SCH.generator.rozsirObal(t.f, t.obal, false);
    const s = SCH.remesh.situjBezpecne(posun => SCH.remesh.mrizkaZSdf(t.f, t.obal, h, { hrube: true, posun }), false);
    if (prubeh) prubeh(0.7);
    if (!s.nT) return s;
    if (SCH.generator) SCH.generator.vyrovnejSdf(s, t.f, 2, h);
    SCH.topologie.opravDegenerovane(s, null); SCH.topologie.kompaktuj(s, []);
    s.normaly();
    if (prubeh) prubeh(1);
    return s;
  }

  /** Znaménková vzdálenost z masky (1 = písmo) dvouprůchodovou chamferovou transformací → Float32Array (px). */
  function poleZMasky(maska, w, h) {
    const INF = 1e9, dIn = new Float32Array(w * h), dOut = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { dIn[i] = maska[i] ? INF : 0; dOut[i] = maska[i] ? 0 : INF; }
    const a = 1, b = Math.SQRT2;
    for (const D of [dIn, dOut]) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; let v = D[i]; if (!v) continue;
        if (x > 0) v = min(v, D[i - 1] + a);
        if (y > 0) { v = min(v, D[i - w] + a); if (x > 0) v = min(v, D[i - w - 1] + b); if (x < w - 1) v = min(v, D[i - w + 1] + b); }
        D[i] = v;
      }
      for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x; let v = D[i]; if (!v) continue;
        if (x < w - 1) v = min(v, D[i + 1] + a);
        if (y < h - 1) { v = min(v, D[i + w] + a); if (x < w - 1) v = min(v, D[i + w + 1] + b); if (x > 0) v = min(v, D[i + w - 1] + b); }
        D[i] = v;
      }
    }
    const pole = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) pole[i] = maska[i] ? 0.5 - dIn[i] : dOut[i] - 0.5;
    return pole;
  }

  SCH.podstavec = { sdf, vyrob, poleZMasky, vzorek };
})();
