/* Západ slunce – předpočítané obrazy (ZAPAD_OBRAZY): mraky, vlnění, Mléčná dráha, písek, listí.
   Všechno se počítá jednou při rozvržení scény; stránka je pak jen barví a posouvá. */
(function () {
'use strict';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, u) => a + (b - a) * u;
const hl = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
function nahoda(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const platno = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
function sumik(seed) {                       // hladký šum, volitelně opakovaný po px × py buňkách
  const r = nahoda(seed), T = new Float32Array(8192); for (let i = 0; i < 8192; i++) T[i] = r();
  const n = (x, y, px, py) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const mx = px ? v => ((v % px) + px) % px : v => v & 8191, my = py ? v => ((v % py) + py) % py : v => v & 8191;
    const x0 = mx(xi), x1 = mx(xi + 1), y0 = my(yi) * 73, y1 = my(yi + 1) * 73;
    const a = T[(x0 + y0) & 8191], b = T[(x1 + y0) & 8191], c = T[(x0 + y1) & 8191], d = T[(x1 + y1) & 8191];
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
  };
  const fbm = (x, y, o, px, py) => { let v = 0, a = 0.5, z = 0; for (let i = 0; i < o; i++) { v += a * n(x, y, px, py); z += a; a *= 0.5; x *= 2; y *= 2; if (px) px *= 2; if (py) py *= 2; } return v / z; };
  return { n, fbm };
}
/* bílý obrázek s průhledností podle f(x, y) 0–1, zvětšený na výslednou velikost */
function maska(w, h, vw, vh, f) {
  const p = platno(w, h), c = p.getContext('2d'), im = c.createImageData(p.width, p.height), d = im.data;
  for (let y = 0, i = 3; y < p.height; y++) for (let x = 0; x < p.width; x++, i += 4) { d[i - 3] = d[i - 2] = d[i - 1] = 255; d[i] = 255 * clamp(f(x, y), 0, 1); }
  c.putImageData(im, 0, 0); if (p.width === Math.round(vw) && p.height === Math.round(vh)) return p;
  const v = platno(vw, vh), k = v.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(p, 0, 0, v.width, v.height); return v;
}

/* mrak: tělo + spodní lem (tam svítí nízké slunce) + horní lem (denní světlo) */
function mrak(typ, w, h, seed) {
  const S = sumik(seed), r = nahoda(seed + 1), mw = Math.round(Math.min(w, typ === 'beranky' ? 760 : 460)), mh = Math.max(12, Math.round(mw * h / w)), px = w / mw;   // px = kolik bodů scény je jeden bod výpočtu
  const D = new Float32Array(mw * mh); let hrb = null;
  if (typ === 'kupa') hrb = Array.from({ length: 7 }, (_, i) => ({ x: 0.12 + 0.76 * (i + r()) / 7, v: 0.35 + 0.65 * Math.sin(Math.PI * (i + 0.5) / 7) * (0.55 + 0.45 * r()), s: 0.07 + 0.07 * r() }));
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const u = x / mw, v = y / mh, X = x * px, Y = y * px; let d = 0;
    if (typ === 'kupa') {
      let vr = 0; for (const b of hrb) { const q = (u - b.x) / b.s; vr = Math.max(vr, b.v * Math.exp(-q * q * 0.5)); }
      const n = S.fbm(X / 34, Y / 30, 5), zak = 0.80 + 0.03 * Math.sin(u * 17), vys = (zak - v) / 0.72;       // výška nad základnou 0–1
      d = vys < 0 ? hl(-0.13, 0.0, vys + (n - 0.5) * 0.10) * hl(0.02, 0.2, vr) : hl(-0.04, 0.17, vr * 0.96 - vys + (n - 0.5) * 0.62);
      d *= hl(0, 0.06, u) * hl(1, 0.94, u) * (0.72 + 0.28 * hl(0.3, 0.65, n));
    } else if (typ === 'pruh') {
      const n = S.fbm(X / 150 + 2 * S.n(X / 260, Y / 40), Y / 13, 4); d = hl(0.42, 0.66, n) * Math.pow(Math.sin(Math.PI * clamp(v, 0, 1)), 0.8) * hl(0, 0.16, u) * hl(1, 0.84, u);
    } else if (typ === 'cirrus') {
      const s = X / 190 + (Y / 46) * 0.7, n = S.fbm(s + 1.6 * S.fbm(X / 210, Y / 80, 3), Y / 11 - X / 95, 5), m = S.fbm(X / 170, Y / 70, 3);
      d = Math.pow(hl(0.40, 0.85, n), 1.2) * hl(0.33, 0.6, m) * Math.pow(Math.sin(Math.PI * v), 0.7) * hl(0, 0.18, u) * hl(1, 0.82, u);
    } else {                                                    // beránky – řady obláčků, k obzoru drobnější
      const k = lerp(1, 0.42, v), n = S.fbm(((u - 0.5) * w / k) / 30 + 40, Math.log(0.35 + v) * h / 11, 3), m = S.fbm(u * w / 230, v * h / 90 + 3, 3);
      d = hl(0.50, 0.68, n * 0.72 + m * 0.36 - 0.05) * hl(0.36, 0.56, m) * hl(0, 0.22, v) * hl(1, 0.70, v) * hl(0, 0.12, u) * hl(1, 0.88, u);
    }
    D[y * mw + x] = d;
  }
  const g = (x, y) => y < 0 || y >= mh || x < 0 || x >= mw ? 0 : D[y * mw + x], kr = Math.max(1, Math.round((typ === 'kupa' ? 5 : 2.5) / px)), sila = typ === 'kupa' ? 1.5 : 1.9;
  return { telo: maska(mw, mh, w, h, (x, y) => D[y * mw + x]),
    dole: maska(mw, mh, w, h, (x, y) => { const d = D[y * mw + x]; return d <= 0 ? 0 : d * clamp((d - g(x, y + kr)) * sila + (d - g(x, y + 3 * kr)) * 0.5 + (typ === 'kupa' ? 0 : 0.22), 0, 1); }),
    nahore: maska(mw, mh, w, h, (x, y) => { const d = D[y * mw + x]; return d <= 0 ? 0 : d * clamp((d - g(x, y - kr)) * sila + (d - g(x + kr, y - 2 * kr)) * 0.6 + 0.12, 0, 1); }) };
}

/* vlnění hladiny – dlaždice 512 × 128: světlé a tmavé plošky vln (zvlášť, ať jdou barvit) */
function vlneni(seed) {
  const S = sumik(seed), w = 512, h = 128, P = (x, y) => S.fbm(x / w * 9 + 0.7 * S.n(x / w * 4, y / h * 6, 4, 6), y / h * 15, 4, 9, 15) * 0.72 + S.n(x / w * 30, y / h * 34, 30, 34) * 0.28;
  return { sv: maska(w, h, w, h, (x, y) => { const p = P(x, y), q = P(x, (y + 2) % h); return Math.pow(hl(0.52, 0.80, p + (p - q) * 1.6), 1.3); }), tm: maska(w, h, w, h, (x, y) => { const p = P(x, y), q = P(x, (y + 2) % h); return hl(0.50, 0.24, p + (p - q) * 1.6); }), w, h };
}

/* Mléčná dráha – pás šumu s prachovými pruhy a teplejším středem */
function mlecna(w, h, uhel, prach) {   // prach = funkce(x 0–1, y 0–1, krytí, barva): hvězdný prach si vykreslí volající sám
  const S = sumik(77), mw = 560, mh = Math.max(40, Math.round(mw * h / w)), p = platno(mw, mh), c = p.getContext('2d'), im = c.createImageData(mw, mh), d = im.data, sa = Math.sin(uhel), ca = Math.cos(uhel), m = Math.min(mw, mh);
  for (let y = 0, i = 0; y < mh; y++) for (let x = 0; x < mw; x++, i += 4) {
    const X = (x - mw / 2) / m, Y = (y - mh / 2) / m, a = X * ca - Y * sa, b = X * sa + Y * ca + 0.05 * (S.fbm(a * 5 + 9, 3, 3) - 0.5);
    const mr = S.fbm(a * 24 + 20, b * 26 + 20, 5), jem = S.fbm(a * 60 + 7, b * 60 + 5, 3), jadro = Math.exp(-(a - 0.10) * (a - 0.10) * 5), sir = 0.115 + 0.05 * jadro, pas = Math.exp(-Math.pow(Math.abs(b) / sir, 1.5));
    const osa = b + 0.012 + 0.07 * (S.fbm(a * 9 + 40, 7, 4) - 0.5), prach = hl(0.36, 0.60, S.fbm(a * 16 + 3, b * 20 + 8, 5)) * Math.exp(-osa * osa / 0.0016);
    const v = pas * (0.22 + 1.0 * hl(0.34, 0.74, mr * 0.7 + jem * 0.3)) * (1 - 0.85 * prach) * hl(0.02, 0.30, Math.min(x / mw, 1 - x / mw, y / mh, 1 - y / mh)) * (0.55 + 0.6 * jadro);
    d[i] = lerp(150, 236, 0.55 * jadro * pas + 0.4 * jem); d[i + 1] = lerp(168, 214, 0.3 + 0.6 * jem); d[i + 2] = lerp(250, 222, jadro * pas); d[i + 3] = 112 * clamp(v, 0, 1);
  }
  c.putImageData(im, 0, 0); const v = platno(w, h), k = v.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(p, 0, 0, w, h);
  const r = nahoda(5), M = Math.min(w, h), D = Math.max(1, w / 2300);
  for (let i = 0; i < 5200; i++) {            // hvězdný prach: k ose pásu houstne
    const a = (r() - 0.5) * 1.5, b = (r() + r() + r() - 1.5) * 0.19, x = w / 2 + (a * ca + b * sa) * M, y = h / 2 + (-a * sa + b * ca) * M, o = hl(0, 0.16, Math.min(x / w, 1 - x / w, y / h, 1 - y / h)), j = r(); if (o <= 0) continue;
    const kr = o * (0.10 + 0.62 * j * j * j), bar = r() < 0.25 ? '#ffe3c4' : r() < 0.4 ? '#c9d8ff' : '#fff'; if (prach) { prach(x / w, y / h, kr, bar); continue; } k.globalAlpha = kr; k.fillStyle = bar; const q = (j > 0.96 ? 1.5 : 1) * D; k.fillRect(x, y, q, q);
  }
  return v;
}

/* písek: zrnka a jemné vlnky, tmavé i světlé (dlaždice pro vzorek) */
function pisek() {
  const S = sumik(41), r = nahoda(42), n = 256, z = new Float32Array(n * n); for (let i = 0; i < z.length; i++) z[i] = r();
  const p = platno(n, n), c = p.getContext('2d'), im = c.createImageData(n, n), d = im.data;
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { const v = (S.fbm(x / 64 + S.n(x / 32, y / 32, 8, 8), y / 9.142857, 3, 4, 28) - 0.5) * 1.1 + (z[y * n + x] - 0.5) * 0.7 + (S.n(x / 42.6667, y / 42.6667, 6, 6) - 0.5) * 0.5; const t = v < 0; d[i] = d[i + 1] = d[i + 2] = t ? 0 : 255; d[i + 3] = clamp(Math.abs(v) * (t ? 62 : 44), 0, 70); }
  c.putImageData(im, 0, 0); return p;
}

/* bouřkový mrak: věž z kup, z nichž každá má světlý vršek a stinný spodek, nahoře kovadlina rozfoukaná po větru, dole rovná tmavá základna */
function boure(w, h) {
  const r = nahoda(91), S = sumik(92), t = platno(w, h), c = t.getContext('2d'), kupy = [];
  const kupa = (x, y, q, jas, okraj) => { const g = c.createRadialGradient(x - q * 0.34, y - q * 0.44, q * 0.05, x, y, q), l = v => { const e = Math.round(clamp(v, 0, 1) * 255); return e + ',' + e + ',' + e; }; g.addColorStop(0, `rgba(${l(0.92 + jas)},1)`); g.addColorStop(0.45, `rgba(${l(0.66 + jas)},1)`); g.addColorStop(okraj, `rgba(${l(0.40 + jas)},.96)`); g.addColorStop(1, `rgba(${l(0.34 + jas)},0)`); c.fillStyle = g; c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); };
  // kovadlina: měkké vlákno táhnoucí se po větru
  for (let i = 0; i < 90; i++) { const u = Math.pow(r(), 0.8), x = w * (0.22 + 0.70 * u), y = h * (0.150 - 0.035 * u + (r() - 0.5) * 0.075 * (1 - u * 0.75)), q = h * (0.075 - 0.045 * u) * (0.7 + 0.6 * r()); c.save(); c.translate(x, y); c.scale(3.2, 1); c.globalAlpha = 0.55 * (1 - u * 0.55); kupa(0, 0, q, 0.08, 0.35); c.restore(); }
  c.globalAlpha = 1;
  const sire = u => 0.29 - 0.15 * u + 0.030 * Math.sin(u * 9 + 1) + 0.02 * Math.sin(u * 21), stred = u => 0.42 + 0.03 * u + 0.015 * Math.sin(u * 7);
  for (let i = 0; i < 460; i++) { const u = Math.pow(r(), 0.85), kraj = r(), z = (r() < 0.5 ? -1 : 1) * Math.pow(kraj, 0.95); kupy.push([w * (stred(u) + z * sire(u)), h * (0.845 - 0.68 * u) + (r() - 0.5) * h * 0.03 + Math.abs(z) * h * 0.035, h * (0.036 + 0.075 * r() * r() + 0.040 * (1 - Math.abs(z))) * (1.08 - 0.30 * u), (r() - 0.5) * 0.10 - 0.10 * (z > 0 ? z : 0) - 0.16 * (1 - u) * (1 - u)]); }
  kupy.sort((a, b) => a[1] + a[2] * 0.6 - b[1] - b[2] * 0.6); for (const k of kupy) kupa(k[0], k[1], k[2], k[3], 0.62);
  // základna: vodorovný tmavý pás, který dole mizí v dešti
  for (let i = 0; i < 70; i++) { const x = w * (0.10 + 0.66 * r()), y = h * (0.835 + 0.045 * r()); c.save(); c.translate(x, y); c.scale(3, 1); c.globalAlpha = 0.6; kupa(0, 0, h * (0.018 + 0.026 * r()), -0.30, 0.3); c.restore(); } c.globalAlpha = 1;
  // zčeření okrajů a rozdělení na masku, světla a stíny
  const im = c.getImageData(0, 0, t.width, t.height), d = im.data, a = t.width, b = t.height, zd = new Uint8ClampedArray(d), v = [0, 1, 2].map(() => { const p = platno(w, h), k = p.getContext('2d'); return { p, k, im: k.createImageData(p.width, p.height) }; }), m = h / 26;
  for (let y = 0, i = 0; y < b; y++) for (let x = 0; x < a; x++, i += 4) {
    const px = clamp(Math.round(x + (S.fbm(x / m, y / m, 3) - 0.5) * h * 0.045), 0, a - 1), py = clamp(Math.round(y + (S.fbm(x / m + 31, y / m + 17, 3) - 0.5) * h * 0.045), 0, b - 1), o = (py * a + px) * 4, al = zd[o + 3], L = (zd[o] / 255 - 0.54) * 1.6 + (S.fbm(x / m * 1.6 + 5, y / m * 1.6, 3) - 0.5) * 0.35;
    for (const q of v) q.im.data[i] = q.im.data[i + 1] = q.im.data[i + 2] = 255; v[0].im.data[i + 3] = al; v[1].im.data[i + 3] = 255 * clamp(L, 0, 1); v[2].im.data[i + 3] = 255 * clamp(-L, 0, 0.9);
  }
  for (const q of v) q.k.putImageData(q.im, 0, 0); return { maska: v[0].p, sv: v[1].p, tm: v[2].p };
}

/* skála: hranaté bloky v nepravidelných vrstvách, každý jinak skloněný ke světlu (dlaždice pro vzorek) */
function skala() {
  const S = sumik(63), r = nahoda(64), n = 384, X = 5, Y = 14, p = platno(n, n), c = p.getContext('2d'), im = c.createImageData(n, n), d = im.data, b = [];
  for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) b.push([(i + 0.15 + 0.7 * r() + (j % 2) * 0.4) / X, (j + 0.2 + 0.6 * r()) / Y, r() - 0.5, r() - 0.5, r() - 0.5]);
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) {
    const px = x / n + 0.075 * (S.fbm(x / 48, y / 48, 3, 8, 8) - 0.5) * 2, py = y / n + 0.050 * (S.fbm(x / 38.4 + 5, y / 38.4 + 2, 3, 10, 10) - 0.5) * 2; let a = 9, e = 9, k = null, kx = 0, ky = 0;
    for (const q of b) { let u = px - q[0], v = py - q[1]; u -= Math.round(u); v -= Math.round(v); const o = Math.hypot(u * X, v * Y); if (o < a) { e = a; a = o; k = q; kx = u * X; ky = v * Y; } else if (o < e) e = o; }
    const spara = 1 - hl(0, 0.16, e - a), hrana = hl(0.05, 0.5, e - a), zr = S.fbm(x / 12.8, y / 7.68, 3, 30, 50) - 0.5;
    const w = k[4] * 0.55 - ky * 0.5 * (1 - hrana * 0.4) + kx * k[2] * 0.6 + zr * 1.5 + (S.fbm(x / 96, y / 96, 3, 4, 4) - 0.5) * 0.8 - spara * 0.20 * hl(0.35, 0.65, S.fbm(x / 48 + 3, y / 48, 3, 8, 8));
    d[i] = d[i + 1] = d[i + 2] = w < 0 ? 0 : 255; d[i + 3] = clamp(Math.abs(w) * (w < 0 ? 150 : 62), 0, 130);
  }
  c.putImageData(im, 0, 0); return p;
}

/* koruna z listů: shluky listů kolem středů, mezi nimi zůstává prosvítat obloha */
function koruna(w, h, D, stredy, list, seed) {
  const p = platno(w * D, h * D), c = p.getContext('2d'), r = nahoda(seed); c.scale(D, D); c.fillStyle = '#fff'; c.beginPath();
  for (const s of stredy) {
    const n = Math.round(26 + 34 * s.r / list * 0.35);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, q = Math.sqrt(r()) * s.r * 1.12, x = s.x + Math.cos(a) * q * 1.18, y = s.y + Math.sin(a) * q * 0.8, d = list * (0.7 + 0.6 * r()), u = a + (r() - 0.5) * 1.6 + 0.3, dx = Math.cos(u) * d, dy = Math.sin(u) * d * 0.8 + d * 0.2, nx = -dy * 0.34, ny = dx * 0.34;
      c.moveTo(x - dx, y - dy); c.quadraticCurveTo(x + nx, y + ny, x + dx, y + dy); c.quadraticCurveTo(x - nx, y - ny, x - dx, y - dy);
    }
  }
  c.fill(); return p;
}
/* dřevo: léta a žilky podél osy x, dlaždice pro vzorek (tmavé i světlé, barvu dává podklad) */
function drevo() {
  const S = sumik(71), w = 512, h = 256, p = platno(w, h), c = p.getContext('2d'), im = c.createImageData(w, h), d = im.data;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { const k = S.fbm(x / 128, y / 16, 3, 4, 16), l = S.fbm(x / 64 + k, y / 4, 3, 8, 64), z = S.n(x / 32, y / 1.6, 16, 160), v = (k - 0.5) * 0.7 + (l - 0.5) * 1.0 + (z - 0.5) * 0.5, t = v < 0; d[i] = d[i + 1] = d[i + 2] = t ? 0 : 255; d[i + 3] = clamp(Math.abs(v) * (t ? 190 : 80), 0, 130); }
  c.putImageData(im, 0, 0); return p;
}
window.ZAPAD_OBRAZY = { drevo, mrak, vlneni, mlecna, pisek, skala, boure, koruna, platno, sumik, nahoda, hl };
})();
