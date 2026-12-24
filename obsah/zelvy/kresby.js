/* ============================================================
   zelvy/kresby.js – kresby zvířat Želví pláže.

   Tvor se skládá z elips a zužujících se válečků. Pro každý bod se najde nejvrchnější díl,
   podle jeho zaoblení se spočítá stín (světlo jde shora od měsíce) a výsledek se zmenší na pixel art s obrysem.

   ZelvyKresby.zelva(druh, vel, smer 0–15, faze 0–7, svit)   mládě shora, směr 0 = doprava, po směru hodin
   ZelvyKresby.samice(druh, vel, smer, faze, svit)           dospělá samice shora
   ZelvyKresby.krab / volavka / pes / poustevnik / delfin (vel, faze, smer −1|1, svit[, poza])
   svit: 'noc' | 'lampa' | 'bile' | 'cervene' | 'den'
   ============================================================ */
(function () {
'use strict';
const imul = Math.imul, floor = Math.floor, PI = Math.PI, hyp = Math.hypot, sin = Math.sin, cos = Math.cos;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hex = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
function h2(i, j) { let h = imul(i, 374761393) + imul(j, 668265263) | 0; h = imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function sum(x, y) {
  const i = floor(x), j = floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v;
}
const fbm = (x, y) => sum(x, y) * 0.55 + sum(x * 2.1 + 7, y * 2.1) * 0.3 + sum(x * 4.3, y * 4.3 + 3) * 0.15;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - 0.47);
function platno(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, (h === undefined ? w : h) | 0); return c; }

/* ---------- díly: elipsa a zužující se váleček ---------- */
const E = (x, y, a, b, rot, c, o) => Object.assign({ x, y, a, b, cr: cos(rot || 0), sr: sin(rot || 0), c: typeof c === 'string' ? hex(c) : c }, o);
const V = (x1, y1, x2, y2, r1, r2, c, o) => Object.assign({ v: true, x1, y1, dx: x2 - x1, dy: y2 - y1, d2: (x2 - x1) ** 2 + (y2 - y1) ** 2 || 1e-9, r1, r2, c: typeof c === 'string' ? hex(c) : c }, o);
const N = [0, 0, 1];
// leží bod v dílu? naplní N (zaoblení) a vrátí místní souřadnice
let mu = 0, mv = 0;
function vDilu(d, x, y) {
  if (d.v) {
    const t = clamp(((x - d.x1) * d.dx + (y - d.y1) * d.dy) / d.d2, 0, 1), px = x - d.x1 - d.dx * t, py = y - d.y1 - d.dy * t, r = d.r1 + (d.r2 - d.r1) * t, q = hyp(px, py) / r;
    if (q >= 1) return false; N[0] = px / r; N[1] = py / r; N[2] = Math.sqrt(1 - q * q); mu = t; mv = q; return true;
  }
  const px = x - d.x, py = y - d.y, u = (px * d.cr + py * d.sr) / d.a, v = (-px * d.sr + py * d.cr) / d.b, q = u * u + v * v;
  if (q >= 1) return false; N[0] = u * d.cr - v * d.sr; N[1] = u * d.sr + v * d.cr; N[2] = Math.sqrt(1 - q); mu = u; mv = v; return true;
}
/* vykreslí díly (první v poli je dole) do plátna vel×vel; souřadnice −1…1, natočení o ang */
function vykresli(dily, w, h, ang, obrys, meritko, SS = 3) {
  const c = platno(w, h), x = c.getContext('2d'), im = x.createImageData(w, h), D = im.data, ca = cos(ang || 0), sa = sin(ang || 0), k = 2 / ((meritko || Math.min(w, h)) - 1.5), mam = new Uint8Array(w * h);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let s = 0; s < SS * SS; s++) {
      const X = (px + ((s % SS) + 0.5) / SS - w / 2) * k, Y = (py + ((s / SS | 0) + 0.5) / SS - h / 2) * k, u = X * ca + Y * sa, v = -X * sa + Y * ca;
      for (let i = dily.length - 1; i >= 0; i--) {
        const d = dily[i]; if (!vDilu(d, u, v)) continue;
        const nx = N[0] * ca - N[1] * sa, ny = N[0] * sa + N[1] * ca;
        const barva = d.f ? d.f(mu, mv) || d.c : d.c, st = d.pl ? 1 : 0.62 + 0.52 * Math.max(0, -nx * 0.3 - ny * 0.62 + N[2] * 0.72) + (d.l && -nx * 0.35 - ny * 0.7 + N[2] * 0.62 > 0.95 ? d.l : 0);
        r += barva[0] * st; g += barva[1] * st; b += barva[2] * st; n++; break;
      }
    }
    if (n * 2 >= SS * SS) { const i = (py * w + px) * 4; mam[py * w + px] = 1; D[i] = Math.min(255, Math.round(r / n / 9) * 9); D[i + 1] = Math.min(255, Math.round(g / n / 9) * 9); D[i + 2] = Math.min(255, Math.round(b / n / 9) * 9); D[i + 3] = 255; }
  }
  if (obrys) for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) {
    const i = y * w + q; if (mam[i]) continue;
    if ((q && mam[i - 1]) || (q < w - 1 && mam[i + 1]) || (y && mam[i - w]) || (y < h - 1 && mam[i + w])) { D[i * 4] = obrys[0]; D[i * 4 + 1] = obrys[1]; D[i * 4 + 2] = obrys[2]; D[i * 4 + 3] = obrys[3]; }
  }
  x.putImageData(im, 0, 0); return c;
}

/* ---------- osvětlení: hotová kresba se přebarví podle světla, ve kterém tvor je ---------- */
const SVIT = { den: null, noc: [0.88, 0.95, 1.24], lampa: [1.2, 0.98, 0.68], bile: [1.16, 1.14, 1.04], cervene: [1.25, 0.6, 0.52] };
const pamet = new Map();
function osvit(klic, svit, udelej) {
  const k = klic + svit; let c = pamet.get(k); if (c) return c;
  let z = pamet.get(klic); if (!z) pamet.set(klic, z = udelej());
  const m = SVIT[svit]; if (!m) return z;
  c = platno(z.width, z.height); const x = c.getContext('2d'), i = z.getContext('2d').getImageData(0, 0, z.width, z.height), D = i.data;
  for (let q = 0; q < D.length; q += 4) { D[q] = Math.min(255, D[q] * m[0]); D[q + 1] = Math.min(255, D[q + 1] * m[1]); D[q + 2] = Math.min(255, D[q + 2] * m[2]); }
  x.putImageData(i, 0, 0); if (pamet.size > 3500) pamet.clear(); pamet.set(k, c); return c;
}

/* ---------- želvy ----------
   Mláďata mají jiné barvy než dospělí: kareta obrovská je tmavá s bílým lemem, kožatka černá s bílými lištami. */
const MLADE = {
  obecna: { k: '#8a5a34', s: '#c08a52', o: '#5e3b22', p: '#a9764a', h: '#c29160', lem: '#d6ab74' },
  obrovska: { k: '#35465a', s: '#5f7a88', o: '#22303f', p: '#3d5063', h: '#54697a', lem: '#eef2ee' },
  prava: { k: '#7c4320', s: '#c9853c', o: '#4a2813', p: '#8d5128', h: '#b57a45', lem: '#c08a4e' },
  olivova: { k: '#565f58', s: '#8b9684', o: '#373f3b', p: '#616b64', h: '#8c9587', lem: '#a9b09f' },
  kozatka: { k: '#262c38', s: '#e8eef2', o: '#161a24', p: '#2c3341', h: '#3f4858', lem: '#e8eef2' },
};
const DOSPELA = {
  obecna: { k: '#94532c', s: '#c98a4c', o: '#643519', p: '#b98a55', h: '#c49259', lem: '#e2bd84' },
  obrovska: { k: '#5d6a3c', s: '#a09a58', o: '#3b4526', p: '#8a8a66', h: '#98976e', lem: '#d8d3ae' },
  prava: { k: '#8a4a1c', s: '#e0a048', o: '#4e270d', p: '#8c6238', h: '#a87a48', lem: '#ecca88' },
  olivova: { k: '#6d7850', s: '#97a26c', o: '#474f34', p: '#87906a', h: '#929b74', lem: '#bcc299' },
  kozatka: { k: '#2a303c', s: '#8f9aa6', o: '#171b25', p: '#2f3644', h: '#39414f', lem: '#a8b2bc' },
};
function krunyr(B, koz, rad, maly) {
  const K = hex(B.k), S = hex(B.s), O = hex(B.o), L = hex(B.lem), mx = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  if (maly) return (u, v) => {        // pár pixelů: tmavý lem, světlý hřbet a náznak desek
    if (koz) { const r = Math.abs(v) / Math.sqrt(Math.max(0.05, 1 - u * u * 0.86)); return Math.abs(r - 0.42) < 0.13 || r < 0.09 || r > 0.88 ? S : K; }
    const q = u * u + v * v; if (q > 0.7) return O; if (Math.abs(u) < 0.1 || (Math.abs(v) < 0.1 && Math.abs(u) < 0.62)) return mx(K, O, 0.25); return mx(K, S, 0.75);
  };
  return (u, v) => {
    if (koz) { const r = Math.abs(v) / Math.sqrt(Math.max(0.05, 1 - u * u * 0.86)); return Math.abs((r * 3) % 1 - 0.0) < 0.2 || (r * 3) % 1 > 0.86 ? S : K; }
    const q = u * u + v * v; if (q > 0.8) return Math.abs(sin(Math.atan2(v, u) * 12)) < 0.3 ? O : mx(K, L, 0.55);
    const a = Math.abs(v), st = a < 0.3, p = st ? u * rad + 0.5 : u * rad, z = p - Math.floor(p), okr = Math.min(z, 1 - z) / rad * 1.1, bok = Math.abs(a - 0.3);
    if (Math.min(okr, bok) < 0.055) return O;
    return mx(K, S, clamp(0.25 + 1.6 * Math.min(okr, bok, 0.3), 0, 0.85));
  };
}
function dilyZelvy(B, koz, faze, dosp, maly) {
  // plazení: mláďata a karety střídají ploutve úhlopříčně, kožatka zabírá oběma naráz
  const f = faze / 8 * 2 * PI, kyv = sin(f), soub = koz || dosp === 'obrovska', dil = [], fl = maly ? 1.12 : 1, hl = dosp ? 0.78 : maly ? 1.32 : 1, P = hex(B.p), Lm = hex(B.lem), Ps = P.map((v, i) => (v + Lm[i]) / 2);
  const lem = maly ? (() => Ps) : (t, q) => q > 0.62 ? Lm : P;
  for (const s of [-1, 1]) {
    const kk = soub ? kyv : kyv * s, a = (maly ? 1.25 : 1.02) + (maly ? 0.42 : 0.52) * kk, d = koz ? 0.98 : dosp ? 0.8 : 0.74, z = 1.05 - 0.4 * (soub ? kyv : -kyv * s);
    const x1 = maly ? 0.14 : 0.24, y1 = 0.3 * s, xk = x1 + cos(a) * d * 0.55, yk = y1 + sin(a) * d * 0.55 * s, a2 = a + 0.5 + 0.2 * kk;
    dil.push(V(-0.42, 0.26 * s, -0.42 - cos(z) * 0.34, (0.26 + sin(z) * 0.3) * s, 0.13 * fl, 0.1 * fl, B.p, { f: lem }));
    dil.push(V(x1, y1, xk, yk, 0.15 * fl, 0.135 * fl, B.p, { f: lem }), V(xk, yk, xk + cos(a2) * d * 0.5, yk + sin(a2) * d * 0.5 * s, 0.135 * fl, 0.06 * fl, B.p, { f: lem }));
  }
  dil.push(V(-0.5, 0, -0.68, 0, 0.09, 0.03, B.p));
  dil.push(V(0.3, 0, 0.58, 0, maly ? 0.13 : 0.17 * hl, maly ? 0.13 : 0.17 * hl, B.h));
  dil.push(E(maly ? -0.14 : -0.08, 0, maly ? 0.5 : 0.56, koz ? 0.4 : 0.45, 0, B.k, { f: krunyr(B, koz, 2.6, maly), l: dosp ? 0.06 : 0.12 }));
  dil.push(E(maly ? 0.68 : 0.66, 0, (maly ? 0.26 : 0.235 * hl), (maly ? 0.255 : 0.205 * hl), 0, maly ? Ps : B.h, { l: 0.1, f: (u, v) => u > 0.72 && Math.abs(v) < 0.5 ? Lm : null }));
  for (const s of [-1, 1]) { dil.push(E(maly ? 0.74 : 0.7, 0.125 * s * hl, dosp ? 0.045 : maly ? 0.1 : 0.085, dosp ? 0.04 : maly ? 0.09 : 0.075, 0, '#0b0f1a', { pl: 1 })); if (!dosp && !maly) dil.push(E(0.725, 0.105 * s, 0.032, 0.03, 0, '#ffffff', { pl: 1 })); }
  return dil;
}
const OBRYS = [14, 18, 42, 190];
const zelva = (druh, vel, smer, faze, svit) => osvit(`z${druh}|${vel}|${smer}|${faze}|`, svit || 'noc', () => vykresli(dilyZelvy(MLADE[druh] || MLADE.obecna, druh === 'kozatka', faze, null, vel < 29), vel, vel, smer / 16 * 2 * PI, OBRYS, vel * (vel < 29 ? 0.92 : 0.87), vel < 29 ? 2 : 3));
const samice = (druh, vel, smer, faze, svit) => osvit(`S${druh}|${vel}|${smer}|${faze}|`, svit || 'noc', () => vykresli(dilyZelvy(DOSPELA[druh] || DOSPELA.obecna, druh === 'kozatka', faze, druh), vel, vel, smer / 16 * 2 * PI, OBRYS, vel * 0.87));

/* ---------- krab duch: světlý, hranatý, s očima na stopkách ---------- */
const krab = (vel, faze, smer, svit) => osvit(`k${vel}|${faze}|`, svit || 'noc', () => {
  const d = [], n = '#e2cfa4', t = '#c9ae7c', f = faze / 4 * 2 * PI;
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = sin(f + i * 1.7 + (s > 0 ? 1 : 0)) * 0.09, kx = (0.62 + 0.05 * i) * s, ky = -0.22 + i * 0.2 + z; d.push(V(0.3 * s, 0.1 + i * 0.09, kx, ky, 0.07, 0.055, t), V(kx, ky, (0.86 - 0.05 * i) * s, ky + 0.36, 0.055, 0.025, t)); }
  for (const s of [-1, 1]) { const v = s > 0 ? 1 : 0.8; d.push(V(0.34 * s, -0.12, 0.5 * s, -0.42, 0.07, 0.07, n), E(0.44 * s, -0.56, 0.13 * v, 0.19 * v, 0.3 * s, '#fbf0d2'), V(0.4 * s, -0.66, 0.36 * s, -0.8, 0.05, 0.02, '#fbf0d2')); }
  d.push(E(0, 0.14, 0.44, 0.34, 0, n, { l: 0.12, f: (u, v) => v > 0.55 ? hex('#fff6de') : sum(u * 5 + 9, v * 5) > 0.72 ? hex(t) : null }));
  for (const s of [-1, 1]) d.push(V(0.15 * s, -0.08, 0.17 * s, -0.36, 0.045, 0.045, n), E(0.17 * s, -0.42, 0.085, 0.12, 0, '#1a1420', { pl: 1 }), E(0.15 * s, -0.46, 0.03, 0.03, 0, '#ffffff', { pl: 1 }));
  return vykresli(d, vel, vel, 0, OBRYS);
});
/* ---------- volavka z boku; póza: 'chuze' | 'zob' | 'let' ---------- */
const volavka = (vel, faze, smer, svit, poza) => osvit(`v${vel}|${faze}|${smer}|${poza}|`, svit || 'noc', () => {
  const m = '#7f90a8', t = '#4d5d78', s = '#dfe6ee', c = '#20283a', z = '#e8b548', d = [], k = sin(faze / 4 * 2 * PI), S = smer;
  const X = (x1, y1, x2, y2, a, b, br, o) => d.push(V(x1 * S, y1, x2 * S, y2, a, b, br, o)), Q = (x, y, a, b, r, br, o) => d.push(E(x * S, y, a, b, r * S, br, o));
  if (poza === 'let') {
    const v = k;
    X(-0.1, 0.12, -0.24 - 0.1 * v, -0.55 * v, 0.14, 0.04, t); X(-0.24 - 0.1 * v, -0.55 * v, -0.5, -0.8 * v, 0.1, 0.03, c);
    X(-0.3, 0.16, -0.85, 0.24, 0.03, 0.025, z); Q(0, 0.12, 0.34, 0.14, 0.05, m); X(0.28, 0.08, 0.42, -0.04, 0.08, 0.07, s); X(0.42, -0.04, 0.34, -0.14, 0.07, 0.07, s); Q(0.42, -0.17, 0.12, 0.085, 0, s); X(0.38, -0.23, 0.18, -0.26, 0.04, 0.015, c); X(0.5, -0.16, 0.86, -0.11, 0.04, 0.012, z);
    X(0.06, 0.08, 0.02, -0.5 * v, 0.15, 0.07, m); X(0.02, -0.5 * v, -0.2, -0.86 * v, 0.1, 0.03, t); d.push(E(0.45 * S, -0.18, 0.025, 0.025, 0, '#141008', { pl: 1 }));
    return vykresli(d, vel, vel, 0, OBRYS);
  }
  const zob = poza === 'zob';
  for (const q of [-1, 1]) { const kr = k * q * 0.13; X(-0.05 + 0.04 * q, 0.3, -0.04 + kr + 0.05 * q, 0.62, 0.035, 0.03, z); X(-0.04 + kr + 0.05 * q, 0.62, -0.02 + kr * 1.7 + 0.05 * q, 0.93, 0.03, 0.025, z); X(-0.02 + kr * 1.7 + 0.05 * q, 0.94, 0.1 + kr * 1.7 + 0.05 * q, 0.95, 0.025, 0.015, z); }
  X(-0.3, 0.2, -0.56, 0.36, 0.12, 0.03, t); Q(-0.08, 0.14, 0.34, 0.2, -0.32, m, { f: (u, v) => v < 0.1 && u < 0.1 && Math.abs(sin(u * 9 + v * 4)) < 0.25 ? hex(t) : null });
  if (zob) { X(0.18, 0.04, 0.44, -0.02, 0.1, 0.07, s); X(0.44, -0.02, 0.6, 0.28, 0.07, 0.065, s); Q(0.63, 0.36, 0.09, 0.12, 0.2, s); X(0.66, 0.44, 0.76, 0.86, 0.045, 0.012, z); d.push(E(0.66 * S, 0.34, 0.025, 0.025, 0, '#141008', { pl: 1 })); }
  else { X(0.16, 0.06, 0.32, -0.12, 0.11, 0.08, s); X(0.32, -0.12, 0.16, -0.38, 0.08, 0.06, s); X(0.16, -0.38, 0.24, -0.66, 0.06, 0.06, s); Q(0.3, -0.75, 0.13, 0.09, 0.08, s); X(0.24, -0.81, 0.02, -0.76, 0.045, 0.012, c); X(0.4, -0.74, 0.82, -0.66, 0.045, 0.012, z); d.push(E(0.34 * S, -0.76, 0.028, 0.028, 0, '#141008', { pl: 1 })); }
  return vykresli(d, vel, vel, 0, OBRYS);
});
/* ---------- pes v běhu z boku ---------- */
const pes = (vel, faze, smer, svit) => osvit(`p${vel}|${faze}|${smer}|`, svit || 'noc', () => {
  const h = '#b98a55', t = '#8a6038', b = '#f1e4cb', d = [], f = faze / 8 * 2 * PI, S = smer;
  const X = (x1, y1, x2, y2, a, q, br) => d.push(V(x1 * S, y1, x2 * S, y2, a, q, br));
  const noha = (x, y, fz, br) => { const a = sin(f + fz) * 0.85, kx = x + sin(a) * 0.26, ky = y + cos(a) * 0.24, a2 = a - 0.55 * Math.max(0, cos(f + fz)); X(x, y, kx, ky, 0.095, 0.065, br); X(kx, ky, kx + sin(a2) * 0.24, ky + cos(a2) * 0.26, 0.06, 0.045, br); };
  noha(-0.36, 0.2, 2.4, t); noha(0.3, 0.2, 0.7, t);
  X(-0.48, 0.0, -0.82, -0.3 - 0.08 * sin(f * 2), 0.07, 0.03, b);
  X(-0.36, 0.06, 0.3, 0.04, 0.2, 0.225, h); d.push(E(0.34 * S, 0.16, 0.14, 0.13, 0, b));
  noha(-0.4, 0.18, 3.1, h); noha(0.34, 0.2, 0, b);
  X(0.38, -0.04, 0.54, -0.28, 0.14, 0.13, h); d.push(E(0.6 * S, -0.36, 0.19, 0.16, 0.1 * S, h)); X(0.68, -0.32, 0.88, -0.27, 0.095, 0.07, b);
  d.push(E(0.93 * S, -0.31, 0.045, 0.04, 0, '#1b1518', { pl: 1 }), E(0.66 * S, -0.41, 0.035, 0.035, 0, '#1b1518', { pl: 1 })); X(0.52, -0.46, 0.4, -0.28 + 0.06 * sin(f * 2), 0.08, 0.05, t); X(0.42, -0.16, 0.58, -0.12, 0.055, 0.055, '#d2473f');
  return vykresli(d, vel, vel, 0, OBRYS);
});
/* ---------- poustevníček s ulitou ---------- */
const poustevnik = (vel, faze, smer, svit) => osvit(`u${vel}|${faze}|${smer}|`, svit || 'noc', () => {
  const d = [], S = smer, f = faze / 4 * 2 * PI, c = '#d4643e';
  for (let i = 0; i < 3; i++) { const z = sin(f + i * 2) * 0.1; d.push(V((0.1 + i * 0.16) * S, 0.42, (0.24 + i * 0.2 + z) * S, 0.8, 0.07, 0.035, c)); }
  d.push(E(0.4 * S, 0.34, 0.26, 0.2, 0, c), E(0.62 * S, 0.5, 0.15, 0.12, 0.5 * S, '#e8815a'));
  for (const q of [0, 0.13]) d.push(V((0.48 + q) * S, 0.2, (0.54 + q) * S, 0.0, 0.035, 0.035, c), E((0.54 + q) * S, -0.04, 0.05, 0.06, 0, '#14101a', { pl: 1 }));
  d.push(E(-0.16 * S, 0.14, 0.5, 0.42, -0.3 * S, '#e6d6b4', { l: 0.14, f: (u, v) => Math.abs(sin(hyp(u, v) * 8 + Math.atan2(v, u))) < 0.32 ? hex('#a5764a') : null }), E(-0.42 * S, -0.28, 0.28, 0.24, 0, '#d9c49a', { l: 0.1, f: (u, v) => Math.abs(sin(hyp(u, v) * 6 + Math.atan2(v, u))) < 0.3 ? hex('#a5764a') : null }), E(-0.56 * S, -0.52, 0.13, 0.13, 0, '#c9a878'));
  return vykresli(d, vel, vel, 0, OBRYS);
});
/* ---------- ruční svítilna, míří vlevo nahoru ---------- */
const svitilna = (vel, bile) => osvit(`s${vel}|${bile}|`, 'den', () => vykresli([
  V(-0.05, 0, 0.86, 0, 0.2, 0.2, '#56619a', { f: u => u > 0.55 && u < 0.62 || u > 0.72 && u < 0.79 ? hex('#343c6c') : null, l: 0.2 }), V(-0.62, 0, -0.1, 0, 0.44, 0.22, '#8d97c6', { l: 0.2 }), E(-0.66, 0, 0.16, 0.42, 0, bile ? '#fff6d6' : '#ff7a66', { pl: 1 }), E(0.24, -0.1, 0.1, 0.07, 0, bile ? '#fff0b8' : '#ff5a48', { pl: 1 }),
], vel, vel, PI / 4, OBRYS, vel * 0.96));
/* ---------- delfín ve skoku: ohnutý podle dráhy ---------- */
const delfin = (vel, smer, uhel) => osvit(`d${vel}|${smer}|${uhel}|`, 'noc', () => {
  const S = smer, d = [], t = '#5c6f92', b = '#b9c8dc';
  d.push(V(-0.66 * S, 0.2, -0.92 * S, 0.06, 0.05, 0.02, t), V(-0.66 * S, 0.2, -0.9 * S, 0.36, 0.05, 0.02, t), V(-0.66 * S, 0.2, -0.2 * S, -0.06, 0.06, 0.18, t), V(-0.2 * S, -0.06, 0.34 * S, 0.0, 0.19, 0.17, t, { f: (u, q) => N[1] > 0.45 ? hex(b) : null }), V(0.34 * S, 0.0, 0.62 * S, 0.14, 0.16, 0.09, t), V(0.62 * S, 0.14, 0.82 * S, 0.24, 0.05, 0.03, t), V(-0.04 * S, -0.2, -0.16 * S, -0.44, 0.09, 0.02, t), V(0.16 * S, 0.12, 0.06 * S, 0.36, 0.06, 0.02, t));
  return vykresli(d, vel, vel, uhel / 8 * PI * S, [8, 12, 34, 160]);
});

/* předkreslení do zásoby po kouscích: volej každý snímek, dokud nevrátí 0 */
let fronta = [];
function pripravZelvy(druhy, vel, svity) { fronta = []; for (const v of svity) for (const d of druhy) for (let s = 0; s < 16; s++) for (let f = 0; f < 8; f++) fronta.push([d, vel(d), (s + 12) % 16, f, v]); }
function pripravuj(ms) { const t0 = performance.now(); while (fronta.length && performance.now() - t0 < ms) zelva(...fronta.shift()); return fronta.length; }

window.ZelvyKresby = { pripravZelvy, pripravuj, zelva, samice, krab, volavka, pes, poustevnik, delfin, svitilna, platno, sum, fbm, h2, BAYER, hex, MLADE };
})();
