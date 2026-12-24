/* ============================================================
   plaz/kresby.js – kresby nálezů a tvorů Plážového sběratele.

   Každý druh je malý „shader“: pro bod (x, y) v rozsahu −1…1 vrátí výšku povrchu a barvu.
   Z výšek se spočítá stínování, výsledek se zmenší na pixel art, srovná do pár odstínů
   a obkreslí tmavou linkou. Stejný druh tak jde nakreslit velký na kartu i malý do písku.

   PlazKresby.druh(id, vel, otoceni 0–7) → canvas (z mezipaměti)
   PlazKresby.tvor(id, vel, faze 0–7, otoceni 0–15) → canvas
   PlazKresby.zvire(jmeno, vel, faze, otoceni) – ptáci, krabi a další obyvatelé pláže
   ============================================================ */
(function () {
'use strict';
const PI = Math.PI, abs = Math.abs, sin = Math.sin, cos = Math.cos, sqrt = Math.sqrt, min = Math.min, max = Math.max, hyp = Math.hypot;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = s => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const PAL = {}; const B = s => PAL[s] || (PAL[s] = hex(s));
function h2(i, j) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function sum(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v;
}
const fbm = (x, y) => sum(x, y) * 0.55 + sum(x * 2.1 + 7, y * 2.1) * 0.3 + sum(x * 4.3, y * 4.3 + 3) * 0.15;
// vzdálenost k nejbližšímu bodu náhodné mřížky (skvrny, póry)
function bunky(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let d = 9;
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) d = min(d, hyp(i + a + 0.2 + 0.6 * h2(i + a, j + b) - x, j + b + 0.2 + 0.6 * h2(j + b + 91, i + a) - y));
  return d;
}
const o = { h: 0, r: 0, g: 0, b: 0, l: 0 };          // výstup shaderu: výška, barva, lesk
function bar(c, k) { o.r = c[0]; o.g = c[1]; o.b = c[2]; if (k !== undefined) { o.r *= k; o.g *= k; o.b *= k; } }
function mich(c, t) { t = clamp(t, 0, 1); o.r += (c[0] - o.r) * t; o.g += (c[1] - o.g) * t; o.b += (c[2] - o.b) * t; }

/* ---------- lastura mlže: prstence jsou zmenšeniny obrysu ukotvené ve vrcholu ---------- */
let mS = 0, mU = 0;   // souřadnice na lastuře: 0 vrchol … 1 okraj, úhel paprsku
function mlz(x, y, cx, cy, a, b, ux, uy) {
  const px = (x - ux) / a, py = (y - uy) / b, dx = (ux - cx) / a, dy = (uy - cy) / b, pd = px * dx + py * dy, pp = px * px + py * py + 1e-9;
  const v = (-pd + sqrt(max(0, pd * pd + pp * max(0.0001, 1 - dx * dx - dy * dy)))) / pp;
  mS = 1 / max(1e-6, v); mU = Math.atan2(px * -dy + py * dx, -(px * dx + py * dy));
  return sqrt(max(0, 1 - ((x - cx) / a) ** 2 - ((y - cy) / b) ** 2));
}
/* ---------- vějíř hřebenatky ---------- */
function vejir(x, y, zeber, hrb, zvln) {
  const r = hyp(x, y - 0.66), u = Math.atan2(x, 0.66 - y), R = 1.5 * Math.pow(max(0.02, cos(clamp(u * 0.86, -1.57, 1.57))), 0.42);
  mU = u; const zebro = cos(u * zeber); mS = r / (R * (1 + zvln * zebro));
  if (mS > 1 || abs(u) > 1.62) return 0;
  return 0.5 * sqrt(max(0, 1 - (mS * 1.5 - 0.62) ** 2 / 0.86)) + hrb * zebro * min(1, mS * 1.6);
}
/* ---------- ulita: osa svisle, závity přibývají od vrcholu geometrickou řadou ---------- */
let uT = 0, uZ = 0, uV = 0, uA = 0;   // poloha na ose, číslo závitu, poloha v závitu, úhel kolem osy
function ulita(x, y, prof, zavitu, q, naklon, bok) {
  const yy = y + naklon * x; uT = (yy + 0.96) / 1.92; if (uT <= 0 || uT >= 1) return -1;
  let w = 0; for (let i = 1; i < prof.length; i++) if (uT <= prof[i][0]) { const p = prof[i - 1], n = prof[i]; w = p[1] + (n[1] - p[1]) * ss(p[0], n[0], uT); break; }
  const k = Math.log(1 + uT * (Math.pow(q, zavitu) - 1)) / Math.log(q); uZ = min(zavitu - 1, Math.floor(k)); uV = uZ === zavitu - 1 ? clamp(k - uZ, 0, 1) : k - uZ;
  w *= 1 + bok * (sin(PI * min(1, uV * 1.1)) - 0.5) * (uZ < zavitu - 1 ? 1 : 0.4);
  const s = x / max(0.001, w); if (abs(s) >= 1) return -1;
  uA = Math.asin(s); return w * sqrt(1 - s * s) * 0.85;
}
// ústí: vrátí 0–1 uvnitř (hloubka), okraj zvednutý
function usti(x, y, cx, cy, rx, ry, rot) { const c = cos(rot), s = sin(rot), dx = x - cx, dy = y - cy; return hyp((dx * c + dy * s) / rx, (-dx * s + dy * c) / ry); }
function blob(x, y, seed, a, b, vln) { const u = Math.atan2(y, x); return hyp(x / a, y / b) / (1 + vln * (sum(cos(u) * 1.6 + seed, sin(u) * 1.6 + seed) - 0.5) * 2); }

const TVARY = {
  srdcovka(x, y) {
    const d = mlz(x, y, 0, 0.06, 0.84, 0.86, 0.02, -0.72); if (mS > 1 + 0.035 * cos(mU * 34)) return false;
    const z = cos(mU * 34); o.h = d * 0.62 + z * 0.035 * min(1, mS * 2) + 0.02 * max(0, sin(mS * 60 + z * 2)) * mS;
    bar(B('#f0d690')); mich(B('#c8782e'), ss(0.52, 0.74, fbm(mU * 2.2 + 3, mS * 5)) * 0.85); mich(B('#fff6da'), ss(0.35, 0.05, mS)); mich(B('#8a5a26'), z < -0.55 ? 0.45 : 0); o.l = 0.15; return true;
  },
  venuse(x, y) {
    const d = mlz(x, y, 0.04, 0.08, 0.92, 0.76, -0.2, -0.64); if (mS > 1) return false;
    const p = Math.pow(abs(sin(mS * 21)), 5), z = cos(mU * 40); o.h = d * 0.6 + p * 0.05 * min(1, mS * 2) + z * 0.012;
    bar(B('#efe4cc')); mich(B('#a88a62'), ss(0.35, 1, cos(mU * 5 + 0.4)) * 0.6 * ss(0.15, 0.6, mS)); mich(B('#fffaf0'), p * 0.7); mich(B('#8a7250'), z < -0.6 ? 0.25 : 0); o.l = 0.12; return true;
  },
  tellina(x, y) {
    const d = mlz(x, y, 0, 0.04, 0.98, 0.56, -0.14, -0.5); if (mS > 1) return false;
    o.h = d * 0.42 + 0.006 * sin(mS * 70); bar(B('#fdeee6')); mich(B('#e8708a'), ss(0.1, 0.9, cos(mU * 10 + 0.5)) * 0.95 * ss(0.12, 0.45, mS)); mich(B('#ffd98a'), ss(0.35, 0.02, mS) * 0.8);
    mich(B('#ffffff'), 0.25 * ss(0.5, 1, sin(mS * 26))); o.l = 0.75; return true;
  },
  donax(x, y) {
    const sg = x < 0 ? -1 : 1, X = abs(x), c = 0.94, s = -0.34 , rx = (X * c + y * s), ry = (-X * s + y * c);
    const d = mlz(rx, ry, 0.5, 0.06, 0.49, 0.62, 0.05, -0.06); if (mS > 1 || X < 0.015) return false;
    o.h = d * 0.34 + 0.012 * cos(mU * 46) * mS; bar(sg < 0 ? B('#c79adc') : B('#d8b2e6')); mich(B('#6d3f98'), ss(0.2, 0.9, cos(mU * 8)) * 0.6 * mS); mich(B('#fbf0ff'), ss(0.55, 1, sin(mS * 17 + 1)) * 0.7); mich(B('#4c2470'), ss(0.92, 1, mS) * 0.6); o.l = 0.5; return true;
  },
  lucina(x, y) {
    const d = mlz(x, y, 0, 0.05, 0.9, 0.86, -0.02, -0.76); if (mS > 1) return false;
    const k = sin(mS * 46), z = cos(mU * 44); o.h = d * 0.52 + k * 0.012 + z * 0.012 * mS; bar(B('#f8f4e8')); mich(B('#d2c4a0'), (k < -0.4 ? 0.4 : 0) + (z < -0.5 ? 0.3 : 0)); mich(B('#f2b8b0'), ss(0.86, 1, mS) * 0.55); mich(B('#f0dc9a'), ss(0.3, 0, mS) * 0.6); o.l = 0.25; return true;
  },
  hrebenatka(x, y) {
    const d = vejir(x, y, 17, 0.035, 0.022);
    if (!d) { if (y < 0.42 || y > 0.82 || abs(x) > 0.5 - (y - 0.42) * 0.2) return false; o.h = 0.12 + 0.02 * sin(x * 60); bar(B('#c98050')); mich(B('#f0d0a8'), abs(sin(y * 26)) * 0.5); o.l = 0.15; return true; }
    o.h = d; bar(B('#e09a5c')); mich(B('#8f4522'), ss(0.45, 0.72, fbm(mS * 7, mU * 1.4 + 5)) * 0.8); mich(B('#fbe4c4'), ss(0.45, 0.1, mS) * 0.8 + (cos(mU * 17) > 0.55 ? 0.22 : 0)); mich(B('#6a3018'), cos(mU * 17) < -0.7 ? 0.45 : 0); o.l = 0.2; return true;
  },
  lvi_tlapa(x, y) {
    const d = vejir(x, y, 8.2, 0.075, 0.055);
    if (!d) { if (y < 0.44 || y > 0.84 || abs(x) > 0.46 - (y - 0.44) * 0.2) return false; o.h = 0.14 + 0.02 * sin(x * 50); bar(B('#a83a1c')); o.l = 0.2; return true; }
    const zebro = cos(mU * 8.2); let hr = 0; for (const q of [0.4, 0.62, 0.84]) hr = max(hr, 1 - hyp((mS - q) / 0.075, (1 - zebro) * 1.1)); hr = max(0, hr);
    o.h = d + hr * 0.12 + 0.012 * sin(mU * 60); bar(B('#d2451f')); mich(B('#8a1f10'), ss(0.4, 0.7, fbm(mS * 5 + 2, mU * 2)) * 0.7 + (zebro < -0.6 ? 0.4 : 0)); mich(B('#ffb07a'), hr * 0.9); mich(B('#f6c08a'), ss(0.3, 0.05, mS) * 0.6); o.l = 0.35; return true;
  },
  spondylus(x, y) {
    const r = hyp(x / 0.98, y), u = Math.atan2(y, x), R = 0.6;
    if (r > R) { const n = 23, k = Math.round(u / (2 * PI) * n), uk = k / n * 2 * PI + (h2(k + 40, 3) - 0.5) * 0.12, L = 0.24 + 0.16 * h2(k + 60, 8), t = (r - R) / L; if (t > 1 || abs(Math.atan2(sin(u - uk), cos(u - uk))) * r > 0.055 * (1 - t * 0.75)) return false; o.h = 0.16 * (1 - t * 0.5); bar(B('#ffdcb4')); mich(B('#e8622a'), ss(0.9, 0.1, t)); o.l = 0.3; return true; }
    const z = cos(u * 23), tr = max(0, 1 - bunky(u * 3.6, r * 9) * 3); o.h = 0.42 * sqrt(1 - (r / R) ** 2 * 0.86) + z * 0.015 + tr * 0.09; bar(B('#e8662a')); mich(B('#9e2f12'), z < -0.4 ? 0.4 : 0); mich(B('#ffe2c0'), ss(0.24, 0.02, hyp(x, y + 0.3)) + tr * 0.8); o.l = 0.3; return true;
  },
  perlotvorka(x, y) {
    const w = Math.pow(Math.pow(abs(x + 0.03) / (0.86 + 0.03 * sin(y * 17)), 3.2) + Math.pow(abs(y) / (0.88 + 0.025 * sin(x * 19)), 3.2), 1 / 3.2); if (w > 1 || y < -0.8 + 0.1 * abs(x)) return false;
    if (w > 0.8) { o.h = 0.2 + 0.03 * sin(w * 90); bar(B('#7a6a50')); mich(B('#3c3226'), ss(0.4, 0.8, fbm(x * 5, y * 5))); mich(B('#b8a886'), sin(w * 90) > 0.4 ? 0.4 : 0); o.l = 0.1; return true; }
    o.h = 0.14 - 0.22 * sqrt(1 - (w / 0.82) ** 2); const f = fbm(x * 1.7 + y, y * 1.9 - x * 0.7) * 7 + w * 3; bar(B('#dfeef0')); mich(B('#f4c4e0'), 0.5 + 0.5 * sin(f)); mich(B('#a8e4d4'), (0.5 + 0.5 * sin(f + 2.1)) * 0.65); mich(B('#c0ccff'), (0.5 + 0.5 * sin(f + 4.2)) * 0.5); mich(B('#9aa8a4'), ss(0.22, 0.17, hyp(x - 0.2, y - 0.1)) * 0.5); o.l = 1; return true;
  },
  arka(x, y) {
    const hor = -0.36 - 0.05 * x; if (y < hor) return false; const X = x - y * 0.18, d = hyp(X / 0.97, (y + 0.36) / 0.86); if (d > 1) return false;
    const u = X / (0.35 + (y + 0.36) * 0.75); o.h = 0.42 * sqrt(1 - d * d) * ss(-0.12, 0.2, y - hor) + 0.05 + 0.015 * cos(u * 30); bar(B('#ecd8b4')); mich(B('#74401f'), ss(-0.1, 0.35, sin(X * 13 + abs(((y * 5) % 1 + 1) % 1 - 0.5) * 4)) * 0.95); mich(B('#3a2010'), ss(0.06, 0.01, y - hor) * 0.7); o.l = 0.1; return true;
  },
  strombus(x, y) {
    const PR = [[0, 0.02], [0.2, 0.26], [0.36, 0.52], [0.5, 0.56], [0.75, 0.38], [1, 0.12]];
    const X = x + 0.2, h = ulita(X, y, PR, 6, 1.55, 0.12, 0.14), lip = y > -0.44 && y < 0.84 ? 0.9 * Math.pow(sin(PI * clamp((y + 0.44) / 1.28, 0, 1)), 0.5) : 0;
    let hrb = 0; for (let k = 0; k < 6; k++) { const yy = -0.78 + k * 0.105, xx = (k % 2 ? 0.55 : -0.7) * (0.1 + k * 0.1); hrb = max(hrb, 1 - hyp(X - xx, y - yy) / (0.06 + k * 0.012)); hrb = max(hrb, 1 - hyp(X + xx * 0.9, y - yy - 0.03) / (0.06 + k * 0.012)); }
    if (x > 0.02 - 0.08 * sin(PI * clamp((y + 0.44) / 1.28, 0, 1)) && x < lip) {  // široký růžový pysk
      const e = x / lip; o.h = 0.4 + 0.1 * sin(e * PI) - 0.34 * ss(0.3, 0, e); bar(B('#f79a9a')); mich(B('#ffd8c4'), ss(0.5, 1, e)); mich(B('#c8505c'), ss(0.34, 0.05, e) * 0.9); mich(B('#e6b48c'), ss(0.93, 1, e) * 0.8); o.l = 0.9; return true;
    }
    if (h < 0 && hrb <= 0) return false;
    o.h = max(h, 0) + max(0, hrb) * 0.17; bar(B('#f0cdb0')); mich(B('#c07a52'), ss(0.42, 0.7, fbm(x * 4, y * 6)) * 0.8); mich(B('#8a5236'), ss(0.12, 0, uV) * 0.6); mich(B('#fff0e0'), max(0, hrb) * 0.8); o.l = 0.25; return true;
  },
  olivka(x, y) {
    const h = ulita(x, y, [[0, 0.03], [0.1, 0.2], [0.24, 0.36], [0.5, 0.42], [0.8, 0.36], [0.97, 0.2], [1, 0.1]], 5, 2.5, 0.1, 0.02); if (h < 0) return false;
    o.h = h; const zz = sin(uA * 6 + sin(y * 15) * 1.6 + y * 9), z2 = sin(uA * 7 - y * 13 + sin(uA * 5)); bar(B('#ece0c6')); mich(B('#7c5c3c'), ss(0.45, 0.8, max(zz, z2)) * 0.8); mich(B('#5a3a22'), ss(0.5, 0.8, fbm(uA * 2, y * 3 + 4)) * 0.55); mich(B('#fdf6e6'), ss(0.1, 0.02, uV) * (uZ < 4 ? 0.8 : 0)); o.l = 1; return true;
  },
  kauri(x, y) {
    const d = hyp(x / 0.68, y / 0.93); if (d > 1) return false; o.h = 0.62 * sqrt(1 - d * d); const b = bunky(x * 5.2 + 3, y * 5.2);
    bar(B('#8a4f28')); mich(B('#5a2e16'), ss(0.45, 0.75, fbm(x * 2, y * 2)) * 0.7); mich(B('#f6e8cc'), ss(0.3, 0.2, b) * ss(1, 0.86, d)); mich(B('#c89468'), ss(0.05, 0.02, abs(x + 0.16 + 0.03 * sin(y * 5))) * 0.7); mich(B('#3a1a0c'), ss(0.86, 1, d) * 0.8); o.l = 1.2; return true;
  },
  prilbice(x, y) {
    const w = 0.88 * Math.pow(clamp(1 - (y - 0.1) / 0.84, 0, 1.6), 0.5) * ss(-1.02, -0.45, y) * (1 - 0.18 * ss(-0.2, -0.9, y)); if (abs(x) > w || y > 0.94 || y < -0.98) return false;
    const e = abs(x) / w, ux = x + 0.04 - y * 0.06, sl = 0.075 * ss(0.8, 0.2, abs(y - 0.02) / 0.95); o.h = 0.42 * sqrt(1 - e * e * 0.92) * ss(-1, -0.5, y) + 0.06 * ss(0.72, 0.95, e);
    bar(B('#f7e2be')); mich(B('#f0b478'), ss(0.55, 0.1, e) * 0.6); if (e > 0.76) mich(B('#6a3c20'), sin(y * 15 + (x > 0 ? 1 : 0)) > 0.25 ? 0.9 : 0);
    if (y < -0.52) { mich(B('#a8703c'), ss(0.4, 0.7, fbm(x * 6, y * 6)) * 0.8); o.h += 0.02 * sin(y * 40); }
    if (abs(y) < 0.72 && abs(ux) < sl * 2.6) { mich(B('#fff6e4'), 0.8); o.h += 0.02 * (sin(y * 46) > 0 ? 1 : 0); }
    if (abs(y) < 0.72 && abs(ux) < sl * (1.1 + (sin(y * 46) > 0.2 ? -0.5 : 0.35))) { bar(B('#4a2412')); o.h -= 0.16; } o.l = 0.8; return true;
  },
  kuzelovka(x, y) {
    if (y < -0.5) { const w = 0.62 * ss(-0.98, -0.45, y); if (abs(x) > w) return false; const s = sin((y + 0.98) * 34); o.h = w * sqrt(1 - (x / w) ** 2) * 0.7 + s * 0.02; bar(B('#8a805a')); mich(B('#efe8d0'), ss(0.3, 0.9, sin(x * 16 + y * 8)) * 0.8); mich(B('#3e3420'), s < -0.6 ? 0.6 : 0); o.l = 0.3; return true; }
    const w = 0.64 * Math.pow((0.98 - y) / 1.48, 0.8) + 0.03; if (y > 0.96 || abs(x) > w) return false; const u = Math.asin(x / w); o.h = w * cos(u) * 0.8 + 0.008 * sin(y * 70);
    bar(B('#756d48')); mich(B('#4a4128'), ss(0.45, 0.7, fbm(u * 2.4, y * 9)) * 0.8); mich(B('#f2ecd8'), max(ss(0.09, 0.03, abs(y - 0.02 + 0.03 * sin(u * 9))), ss(0.05, 0.02, abs(y + 0.4 + 0.03 * sin(u * 7 + 2)))) * 0.95); mich(B('#efe6c8'), ss(0.66, 0.6, bunky(u * 3.5, y * 7) * 3.4) * 0.35); o.l = 0.5; return true;
  },
  nerita(x, y) {
    const d = hyp(x / 0.92, (y - 0.02) / 0.84); if (d > 1) return false; o.h = 0.55 * sqrt(1 - d * d); const u = usti(x, y, 0.06, 0.24, 0.66, 0.5, 0);
    if (u > 1) { const s = hyp(x + 0.25, y + 0.2) * 3; bar(B('#d9cfba')); mich(B('#2a2222'), ss(0.35, 0.65, fbm(Math.atan2(y + 0.2, x + 0.25) * 2.2, s * 2.2)) * 0.95); mich(B('#b0342c'), ss(0.62, 0.75, fbm(x * 5 + 8, y * 5)) * 0.8); o.h += 0.03 * sin(s * 18); o.l = 0.3; return true; }
    if (u > 0.86) { bar(B('#fff4d8')); o.h += 0.05; o.l = 0.7; return true; }
    if (y < 0.2 + 0.03 * sin(x * 9)) {  // ploška s „krvavým zubem“
      bar(B('#fdf3d6')); mich(B('#c4201e'), ss(0.34, 0.12, hyp(x * 0.8, (y - 0.17) * 1.5))); o.h = 0.34; for (const zx of [-0.09, 0.09]) if (abs(x - zx) < 0.065 && y > 0.06) { bar(B('#ffffff')); o.h = 0.46; } o.l = 0.9; return true;
    }
    for (const zx of [-0.09, 0.09]) if (abs(x - zx) < 0.065 && y < 0.34) { bar(B('#ffffff')); o.h = 0.42; o.l = 0.9; return true; }
    bar(B('#4e2a20')); mich(B('#1c0e0a'), ss(0.7, 0.1, u)); o.h = 0.1; o.l = 0.1; return true;
  },
  turbanek(x, y) {
    const h = ulita(x, y, [[0, 0.03], [0.22, 0.3], [0.5, 0.72], [0.74, 0.92], [0.9, 0.78], [1, 0.4]], 4, 1.9, 0.14, 0.1); if (h < 0) return false;
    const u = usti(x, y, 0.36, 0.5, 0.36, 0.3, -0.5);
    if (u < 1) { if (u > 0.82) { bar(B('#fbf6ea')); o.h = h + 0.06; o.l = 0.7; return true; } o.h = h * 0.5 - 0.1; bar(B('#dfeee6')); mich(B('#8ac8b8'), 0.5 + 0.5 * sin(u * 9 + x * 6)); mich(B('#3a4a48'), ss(0.7, 0.1, u) * 0.85); o.l = 0.9; return true; }
    o.h = h; const k = sin(uA * 6 + uZ * 2 + (abs(((uV * 3) % 1) - 0.5) - 0.25) * 7); bar(B('#f2efe6')); mich(B('#1c1a1c'), ss(-0.35, 0.05, k) * 0.96); mich(B('#6a6058'), ss(0.1, 0, uV) * 0.6); o.l = 0.35; return true;
  },
  murex(x, y) {
    let h = ulita(x, y, [[0, 0.02], [0.16, 0.18], [0.38, 0.42], [0.52, 0.4], [0.66, 0.16], [0.8, 0.09], [1, 0.05]], 5, 1.7, 0.12, 0.2), tr = 0;
    for (let k = 0; k < 7; k++) for (const sg of [-1, 1]) { const y0 = -0.42 + k * 0.17, L = (k < 1 ? 0.24 : k < 4 ? 0.5 : 0.28), X = x * sg - 0.12, q = X / (L + 0.12); if (q > 0 && q < 1.05) { const yy = y - (y0 - q * q * 0.16), w = 0.05 * (1.2 - q) + 0.02 * max(0, sin(q * 14)); if (abs(yy) < w) tr = max(tr, 1 - abs(yy) / w); } }
    const u = usti(x, y, 0.06, 0.08, 0.15, 0.24, 0.1); if (h < 0 && !tr) return false; o.h = max(0, h) + tr * 0.1; bar(B('#cdb592')); mich(B('#5e442c'), ss(0.45, 0.65, fbm(x * 4, y * 10)) * 0.75); mich(B('#f8ecd6'), tr * (h < 0 ? 0.65 : 0.3)); if (h > 0) o.h += 0.014 * sin(uV * 40);
    if (u < 1) { bar(B('#fdf0e2')); o.h += 0.04; if (u < 0.72) { bar(B('#7a4a3a')); o.h -= 0.2; } } o.l = 0.2; return true;
  },
  tulipan(x, y) {
    const h = ulita(x, y, [[0, 0.02], [0.2, 0.2], [0.42, 0.46], [0.56, 0.48], [0.78, 0.2], [1, 0.07]], 6, 1.6, 0.14, 0.2), u = usti(x, y, 0.16, 0.2, 0.15, 0.34, 0.22); if (h < 0) return false;
    o.h = h; bar(B('#f0d8bc')); mich(B('#b05a34'), ss(0.42, 0.66, fbm(uA * 2 + uZ * 3, y * 5 + 2)) * 0.85); mich(B('#5a2c1a'), ss(0.75, 0.95, sin((y + 0.14 * x) * 52)) * 0.75); mich(B('#8a5a40'), ss(0.1, 0, uV) * 0.6);
    if (u < 1) { bar(B('#ffe9d2')); if (u < 0.78) { bar(B('#8a4a34')); o.h -= 0.16; } } o.l = 0.7; return true;
  },
  janthina(x, y) {
    const h = ulita(x, y, [[0, 0.04], [0.2, 0.3], [0.46, 0.72], [0.68, 0.8], [0.9, 0.56], [1, 0.2]], 4, 1.9, 0.16, 0.14), u = usti(x, y, 0.32, 0.36, 0.34, 0.42, 0.35); if (h < 0) return false;
    o.h = h; bar(B('#d9c6f4')); mich(B('#6a3cc0'), ss(0.35, 0.95, uT)); mich(B('#8f6ad6'), ss(0.4, 1, sin(uV * 22)) * 0.3); mich(B('#5a34a8'), ss(0.08, 0, uV) * 0.6);
    if (u < 1) { bar(B('#8c5ce0')); o.h += 0.03; if (u < 0.84) { bar(B('#3e1e86')); mich(B('#24104e'), ss(0.7, 0.1, u)); o.h -= 0.24; } } o.l = 0.6; return true;
  },
  natika(x, y) {
    const h = ulita(x, y, [[0, 0.06], [0.16, 0.34], [0.42, 0.8], [0.66, 0.86], [0.9, 0.6], [1, 0.25]], 4, 2.3, 0.16, 0.08), u = usti(x, y, 0.36, 0.36, 0.28, 0.46, 0.3); if (h < 0) return false;
    o.h = h; bar(B('#eadcc0')); const rad = ((uT * 9) % 1 + 1) % 1; mich(B('#b8885a'), rad < 0.5 ? 0.35 : 0); mich(B('#6a3a22'), rad < 0.42 && sin(uA * 13 + Math.floor(uT * 9) * 2.4) > 0.35 ? 0.85 : 0); mich(B('#fff8ea'), ss(0.12, 0, uV) * 0.6);
    if (u < 1) { bar(B('#fffaf0')); o.h += 0.03; if (u < 0.82) { bar(B('#a87a5a')); mich(B('#4e2e20'), ss(0.7, 0.1, u)); o.h -= 0.22; } } o.l = 0.9; return true;
  },
  terebra(x, y) {
    const h = ulita(x * 1.05, y, [[0, 0.01], [0.9, 0.27], [1, 0.1]], 14, 1.13, 0.16, 0.12); if (h < 0) return false;
    o.h = h; bar(B('#f4e8d0')); mich(B('#b0602c'), (abs(uV - 0.3) < 0.14 || abs(uV - 0.72) < 0.13) && sin(uA * 8 + uZ * 1.7) > 0 ? 0.9 : 0); mich(B('#8a6a48'), ss(0.12, 0, uV) * 0.7); if (usti(x, y, 0.06, 0.82, 0.09, 0.13, 0.3) < 1) { bar(B('#7a4a30')); o.h -= 0.1; } o.l = 0.8; return true;
  },
  dolar(x, y) {
    const r = hyp(x, y), u = Math.atan2(x, -y); if (r > 0.93 + 0.012 * sin(u * 9)) return false; let dira = 9, list = 9, vypln = 9;
    for (let k = 0; k < 5; k++) { const a = k / 5 * 2 * PI, c = cos(a), s = sin(a), px = x * c + y * s, py = -x * s + y * c; /* osa listu míří nahoru */ dira = min(dira, hyp(px / 0.05, (py + 0.68) / 0.12)); const q = hyp(px / 0.13, (py + 0.31) / 0.23); list = min(list, abs(q - 1)); vypln = min(vypln, q); }
    dira = min(dira, hyp(x / 0.05, (y - 0.5) / 0.12)); if (dira < 1) return false;
    o.h = 0.2 * sqrt(1 - (r / 0.95) ** 2) + 0.05; bar(B('#f6f0e2')); mich(B('#d8cba8'), ss(0.45, 0.75, fbm(x * 7, y * 7)) * 0.4); if (list < 0.16) mich(B('#9c8a64'), 0.75); else if (vypln < 0.8) mich(B('#fffdf4'), 0.5); mich(B('#9c8a64'), ss(0.07, 0.03, r) * 0.8 + ss(1.5, 1.1, dira) * 0.5); o.l = 0.08; return true;
  },
  jezovka(x, y) {
    const r = hyp(x, y * 1.03); if (r > 0.92) return false; const u = Math.atan2(y, x), q = Math.asin(min(1, r / 0.93)) / 1.5708, pas = cos(u * 10); o.h = 0.7 * sqrt(1 - (r / 0.93) ** 2);
    if (r < 0.12) { bar(B('#4a3850')); o.h = 0.44; o.l = 0; return true; } bar(B('#eadff0')); mich(B('#b894c6'), pas > 0 ? 0.55 : 0.08); const kr = (q * 11) % 1, bod = hyp((kr - 0.5) * 0.9, ((u * 10 / PI + 100) % 1 - 0.5) * 2.2 * max(0.3, q)); if (bod < 0.42) { mich(B('#ffffff'), 0.85); o.h += 0.05 * (1 - bod / 0.42); } mich(B('#8a6aa0'), abs(pas) < 0.12 ? 0.35 : 0); o.l = 0.2; return true;
  },
  sepie(x, y) {
    const d = hyp(x / (0.4 - 0.06 * y), y / 0.95); if (d > 1) return false; const j = hyp(x / 0.29, (y - 0.02) / 0.8); o.h = 0.3 * sqrt(1 - d * d); bar(B('#efe6d2')); if (j < 1) { bar(B('#fffdf6')); o.h += 0.06; const v = sin((y + x * x * 3.4) * 48); mich(B('#d6cbb4'), y > -0.1 && v < -0.3 ? 0.55 : 0); o.h += y > -0.1 ? v * 0.008 : 0; } else mich(B('#e0b894'), 0.4); o.l = 0.1; return true;
  },
  koral(x, y) {
    let d = 9; const V = [[0, 0.95, 0.02, 0.1, 0.17], [0.02, 0.1, -0.5, -0.72, 0.13], [0.02, 0.15, 0.42, -0.4, 0.14], [0.42, -0.4, 0.3, -0.92, 0.1], [0.42, -0.4, 0.86, -0.58, 0.1], [0, 0.45, -0.62, 0.12, 0.11], [-0.28, -0.32, -0.8, -0.34, 0.085]];
    for (const [ax, ay, bx, by, w] of V) { const vx = bx - ax, vy = by - ay, t = clamp(((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy), 0, 1); d = min(d, hyp(x - ax - vx * t, y - ay - vy * t) / (w * (1 - t * 0.25))); }
    if (d > 1) return false; const b = bunky(x * 11, y * 11); o.h = 0.2 * sqrt(1 - d * d) + (b < 0.3 ? -0.03 : 0.015); bar(B('#f7f1e4')); mich(B('#c0ae8c'), b < 0.26 ? 0.8 : 0); mich(B('#e8d8b8'), ss(0.4, 0.95, y) * 0.6); o.l = 0.05; return true;
  },
  zub(x, y) {
    const koren = 0.46 - 0.12 * cos(x * 4); if (y < koren) { const w = 0.66 * Math.pow(clamp((y + 0.97) / 1.45, 0, 1), 0.82), xs = x - 0.1 * (0.5 - y) * 0.5; if (abs(xs) > w * (1 + 0.03 * sin(y * 80)) || y < -0.97) return false; const e = xs / max(0.01, w); o.h = 0.26 * sqrt(1 - e * e * 0.95); bar(B('#4c545c')); mich(B('#1e2226'), ss(0.35, 0.7, fbm(x * 3, y * 2.5))); mich(B('#8a98a4'), ss(0.75, 1, abs(e)) * 0.5); o.l = 1.1; return true; }
    const d = hyp(x / 0.8, (y - 0.46) / 0.42), vyrez = hyp(x / 0.3, (y - 0.95) / 0.34); if (d > 1 || vyrez < 1) return false; o.h = 0.24 * sqrt(1 - d * d * 0.8) + 0.03 * fbm(x * 9, y * 9); bar(B('#8f8264')); mich(B('#5a4e38'), ss(0.4, 0.7, fbm(x * 5, y * 5 + 3))); o.l = 0.1; return true;
  },
  sklo(x, y, barvy) {
    const d = blob(x, y, 4, 0.86, 0.72, 0.16); if (d > 1) return false; o.h = 0.3 * Math.pow(1 - Math.pow(d, 5), 0.5); bar(barvy[0]); mich(barvy[2], ss(0.55, 1, d) * 0.6 + ss(0.4, 0.75, fbm(x * 2 + 1, y * 2)) * 0.4); mich(barvy[1], ss(0.7, 0.1, hyp(x - 0.2, y - 0.2)) * 0.55); if (sum(x * 26, y * 26) > 0.78) mich(B('#ffffff'), 0.35); o.l = 0.25; return true;
  },
  jantar(x, y) {
    const d = blob(x, y, 11, 0.82, 0.76, 0.2); if (d > 1) return false; o.h = 0.5 * sqrt(1 - d * d); bar(B('#e07a12')); mich(B('#ffd65a'), ss(1, 0.15, hyp(x - 0.25, y - 0.3)) * 0.95); mich(B('#8a3a08'), ss(0.72, 1, d) * 0.6 + ss(0.55, 0.75, fbm(x * 3, y * 3)) * 0.3);
    const bx = x - 0.12, by = y - 0.1; if (hyp(bx / 0.05, by / 0.13) < 1 || (abs(by - 0.02) < 0.16 && abs(abs(bx) - 0.06 - abs(by) * 0.8) < 0.014) || hyp(bx, by + 0.15) < 0.04) mich(B('#3a1804'), 0.85); if (hyp(x + 0.3, y - 0.22) < 0.05 || hyp(x + 0.18, y - 0.36) < 0.035) mich(B('#fff2b0'), 0.8); o.l = 1.2; return true;
  },
  fazole(x, y) {
    const X = abs(x) * 0.95, Y = -y * 0.98 + 0.12, d = sqrt(max(0, X * X + (Y - 0.42 * sqrt(X)) ** 2 * 1.1)); if (d > 0.76) return false; o.h = 0.5 * sqrt(1 - (d / 0.77) ** 2); bar(B('#7a3e1c')); mich(B('#4a200e'), ss(0.4, 0.7, fbm(x * 3, y * 3)) * 0.7 + ss(0.6, 0.76, d) * 0.5); mich(B('#b8703c'), ss(0.5, 0, hyp(x + 0.25, y + 0.15)) * 0.6); o.l = 1; return true;
  },
  kokos(x, y) {
    if (y < -0.22) { let l = 9; for (const [kx, ky, ox] of [[-0.62, -0.82, 0.16], [0.1, -0.98, 0.05], [0.66, -0.76, 0.18]]) { for (let t = 0; t <= 1; t += 0.05) { const px = kx * t + ox * sin(t * PI) * (kx < 0 ? -0.4 : 0.4), py = -0.3 + (ky + 0.3) * Math.pow(t, 0.8); l = min(l, hyp(x - px, y - py) / (0.03 + 0.13 * sin(PI * Math.pow(t, 0.8)) * (1 - t * 0.3))); } } if (l < 1) { o.h = 0.5 + 0.12 * (1 - l); bar(B('#6fc04a')); mich(B('#3a7a2a'), l < 0.18 ? 0.8 : ss(0.6, 1, l) * 0.5); mich(B('#c8ec7a'), 0.2); o.l = 0.4; return true; } }
    const d = hyp(x / 0.72, (y - 0.28) / 0.66); if (d > 1) return false; const f = sum(x * 26 + y * 3, y * 3.4); o.h = 0.55 * sqrt(1 - d * d) + f * 0.03; bar(B('#96643a')); mich(B('#5a3718'), ss(0.35, 0.75, f)); mich(B('#c89a62'), ss(0.7, 0.95, f) * 0.7); o.l = 0.05; return true;
  },
  lahev(x, y) {
    const w = y < -0.52 ? 0.135 : 0.135 + 0.225 * ss(-0.52, -0.22, y); if (y < -0.86) { if (y < -0.99 || abs(x) > 0.115) return false; o.h = 0.1 + 0.1 * sqrt(1 - (x / 0.12) ** 2); bar(B('#c08a50')); mich(B('#7a5028'), sum(x * 30, y * 30) > 0.6 ? 0.6 : 0); o.l = 0; return true; }
    if (y > 0.95 || abs(x) > w) return false; const e = x / w; o.h = 0.32 * sqrt(1 - e * e) * ss(0.96, 0.86, y) + (y < -0.78 ? 0.05 : 0); bar(B('#4fa870')); mich(B('#1f5e3a'), ss(0.65, 1, abs(e)) * 0.85); mich(B('#a8ecc0'), ss(0.12, 0.04, abs(e + 0.55)) * 0.8);
    if (abs(x - 0.02) < 0.17 && y > -0.16 && y < 0.78) { bar(B('#f6ecca')); mich(B('#b89a62'), ss(0.1, 0.17, abs(x - 0.02)) * 0.8 + (sin(y * 34) > 0.6 && abs(x) < 0.11 ? 0.5 : 0)); mich(B('#4fa870'), 0.22); if (abs(y - 0.3) < 0.045) bar(B('#c03a2a')); } o.l = 1.1; return true;
  },
  pemza(x, y) {
    const d = blob(x, y, 21, 0.86, 0.74, 0.22); if (d > 1) return false; const a = bunky(x * 5, y * 5), b = bunky(x * 10 + 4, y * 10); o.h = 0.42 * sqrt(1 - d * d) - (a < 0.24 ? 0.09 : 0) - (b < 0.26 ? 0.05 : 0); bar(B('#b8b4ac')); mich(B('#5c5852'), (a < 0.24 ? 0.8 : 0) + (b < 0.26 ? 0.5 : 0)); mich(B('#e4e0d6'), ss(0.5, 0.8, fbm(x * 4, y * 4)) * 0.5); o.l = 0; return true;
  },
  penezenka(x, y) {
    let d = max(abs(x) / 0.46, abs(y) / 0.56), roh = 9; for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (let t = 0; t <= 1; t += 0.08) roh = min(roh, hyp(x - sx * (0.4 + 0.2 * sin(t * 2.4)), y - sy * (0.5 + 0.46 * t)) / (0.085 * (1 - t * 0.65)));
    if (d > 1 && roh > 1) return false; o.h = d < 1 ? 0.24 * Math.pow(1 - Math.pow(d, 4), 0.5) + 0.02 : 0.08 * (1 - roh * 0.6); bar(B('#33302a')); mich(B('#6a6248'), ss(0.45, 0.75, sum(x * 3, y * 22)) * 0.7); mich(B('#14120e'), d < 1 && d > 0.84 ? 0.6 : 0); o.l = 0.9; return true;
  },
  plovak(x, y) {
    const r = hyp(x, y); if (r > 0.92) return false; o.h = 0.8 * sqrt(1 - (r / 0.93) ** 2); const z = sqrt(max(0, 1 - (r / 0.93) ** 2)), a = Math.asin(clamp(x / 0.93, -1, 1)), b = Math.asin(clamp(y / 0.93, -1, 1)), p = a + b, q = a - b, l = min(abs(((p * 2.1 + 10) % 1) - 0.5), abs(((q * 2.1 + 10) % 1) - 0.5));
    bar(B('#46b89c')); mich(B('#0f5e54'), ss(0.35, 0.95, r / 0.93) * 0.75); mich(B('#c8fff0'), ss(0.7, 0, hyp(x - 0.28, y - 0.34)) * 0.55); if (l < 0.075 && z > 0.05) { bar(B('#b08a56')); mich(B('#6a4a2a'), sum(x * 40, y * 40) > 0.55 ? 0.6 : 0); o.h += 0.05; o.l = 0; return true; } o.l = 1.3; return true;
  },
};
TVARY.sklo_zelene = TVARY.sklo_modre = TVARY.sklo;
const SKLO = { sklo_zelene: ['#6fc084', '#3a8450', '#d4f6da'], sklo_modre: ['#3d63e0', '#1c2c90', '#a8c0ff'] };
const NATOC = { terebra: 0.55, lahev: 0.5, olivka: 0.4, sepie: 0.5, murex: 0.15, tulipan: 0.35, penezenka: 0.25, kuzelovka: 0.2, zub: 0.08, strombus: 0.1 };

/* ---------- z výšek a barev pixel art ---------- */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16 - 0.5);
function platno(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
/* H, RGB a lesk v rozlišení M → plátno N s okrajem; obrys jako samostatná barva */
function naPixely(M, N, H, C, G, relief) {
  const k = M / N, cv = platno(N), c = cv.getContext('2d'), id = c.createImageData(N, N), d = id.data, kr = 2 / M, plno = new Uint8Array(N * N);
  const Lx = -0.52, Ly = -0.62, Lz = 0.59;
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let sy = 0; sy < k; sy++) for (let sx = 0; sx < k; sx++) {
      const i = px * k + sx, j = py * k + sy, q = j * M + i; if (H[q] < 0) continue; n++;
      const hx = (i < M - 1 && H[q + 1] >= 0 ? H[q + 1] : H[q] * 0.75) - (i > 0 && H[q - 1] >= 0 ? H[q - 1] : H[q] * 0.75), hy = (j < M - 1 && H[q + M] >= 0 ? H[q + M] : H[q] * 0.75) - (j > 0 && H[q - M] >= 0 ? H[q - M] : H[q] * 0.75);
      let nx = -hx / (2 * kr) * relief, ny = -hy / (2 * kr) * relief; const l = 1 / sqrt(nx * nx + ny * ny + 1); nx *= l; ny *= l;
      const dif = max(0, nx * Lx + ny * Ly + l * Lz), rz = 2 * dif * l - Lz, sp = G[q] * Math.pow(max(0, rz), 16) * 120, sv = 0.44 + 0.78 * dif;
      r += C[q * 3] * sv + sp - 6 * (1 - dif); g += C[q * 3 + 1] * sv + sp - 5 * (1 - dif); b += C[q * 3 + 2] * sv + sp + 8 * (1 - dif);
    }
    const p = py * N + px; if (n < k * k * 0.45) continue; plno[p] = 1;
    const krok = N < 28 ? 20 : 14, bb = BAYER[(py & 3) * 4 + (px & 3)] * krok * (N < 28 ? 0.3 : 0.8), f = v => Math.round((v / n + bb) / krok) * krok, z = p * 4;
    d[z] = f(r); d[z + 1] = f(g); d[z + 2] = f(b); d[z + 3] = 255;
  }
  // tmavá linka kolem siluety v odstínu sousedního pixelu
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const p = py * N + px; if (plno[p]) continue; let q = -1;
    if (px && plno[p - 1]) q = p - 1; else if (px < N - 1 && plno[p + 1]) q = p + 1; else if (py && plno[p - N]) q = p - N; else if (py < N - 1 && plno[p + N]) q = p + N;
    if (q < 0) continue; d[p * 4] = d[q * 4] * 0.32 + 8; d[p * 4 + 1] = d[q * 4 + 1] * 0.28 + 5; d[p * 4 + 2] = d[q * 4 + 2] * 0.34 + 14; d[p * 4 + 3] = 255;
  }
  c.putImageData(id, 0, 0); return cv;
}
const pamet = new Map();
function druh(id, vel, ot) {
  ot = ((ot || 0) % 8 + 8) % 8; const klic = id + ':' + vel + ':' + ot; if (pamet.has(klic)) return pamet.get(klic);
  const f = TVARY[id], k = vel < 40 ? 4 : vel < 100 ? 3 : 2, M = vel * k, H = new Float32Array(M * M).fill(-1), C = new Float32Array(M * M * 3), G = new Float32Array(M * M), a = ot / 8 * 2 * PI + (NATOC[id] || 0), ca = cos(a), sa = sin(a), okr = 1 + 2.4 / vel, barvy = SKLO[id] ? SKLO[id].map(B) : null;
  if (f) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const X = ((i + 0.5) / M * 2 - 1) * okr, Y = ((j + 0.5) / M * 2 - 1) * okr; o.h = 0; o.l = 0;
    if (!f(X * ca + Y * sa, -X * sa + Y * ca, barvy)) continue; const q = j * M + i; H[q] = max(0, o.h); C[q * 3] = o.r; C[q * 3 + 1] = o.g; C[q * 3 + 2] = o.b; G[q] = o.l;
  }
  const cv = naPixely(M, vel, H, C, G, 1); pamet.set(klic, cv); return cv;
}

/* ---------- živí tvorové: vektor → výška z vzdálenosti od okraje → pixel art ---------- */
function el(c, x, y, rx, ry, rot, b) { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, 2 * PI); c.fillStyle = b; c.fill(); }
function cara(c, b, w, ...p) { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) p.length - i >= 4 ? c.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]) : c.lineTo(p[i], p[i + 1]); c.strokeStyle = b; c.lineWidth = w; c.stroke(); }
const TVOROVE = {
  krab(c, f) {
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const y = -0.18 + k * 0.16, q = sin(f + k * 1.7) * 0.07; cara(c, k % 2 ? '#b0341e' : '#c8442a', 0.075, s * 0.35, y, s * (0.72 + 0.05 * k), y - 0.16 + q, s * 0.92, y + 0.2 + q); }
    for (const s of [-1, 1]) { cara(c, '#d8542e', 0.11, s * 0.38, -0.28, s * 0.66, -0.4, s * 0.46, -0.64); el(c, s * 0.42, -0.72, 0.17, 0.13, s * 0.6, '#ec6a3a'); cara(c, '#fff0d0', 0.035, s * 0.36, -0.82, s * 0.3, -0.86, s * 0.28, -0.74); }
    el(c, 0, 0, 0.52, 0.42, 0, '#d43f26'); el(c, 0, -0.06, 0.4, 0.28, 0, '#ea5a34'); for (const [x, y, r] of [[-0.24, 0, 0.07], [0.22, 0.06, 0.08], [0, -0.16, 0.06], [-0.08, 0.2, 0.05], [0.3, -0.14, 0.04]]) el(c, x, y, r, r * 0.8, 0, '#ffd070');
    for (const s of [-1, 1]) { el(c, s * 0.14, -0.42, 0.055, 0.07, 0, '#1a1010'); el(c, s * 0.13, -0.45, 0.02, 0.02, 0, '#ffffff'); }
  },
  poustevnicek(c, f) {
    for (let k = 0; k < 3; k++) { const q = sin(f + k * 2) * 0.06; cara(c, k % 2 ? '#2a5a9a' : '#e0642c', 0.07, -0.2, 0.18 + k * 0.05, -0.6, 0.12 + k * 0.16 + q, -0.82 + k * 0.1, 0.4 + k * 0.14 + q); }
    el(c, 0.2, 0, 0.62, 0.54, -0.2, '#c49260'); el(c, 0.34, -0.1, 0.42, 0.38, -0.2, '#dcb07c'); el(c, 0.46, -0.18, 0.24, 0.22, -0.2, '#b07c4c'); el(c, 0.54, -0.24, 0.11, 0.1, 0, '#ecc898'); cara(c, '#8a5a34', 0.04, -0.3, -0.34, 0.1, -0.6, 0.5, -0.5);
    el(c, -0.34, 0.12, 0.26, 0.3, 0, '#7a3a20'); el(c, -0.46, 0.06, 0.2, 0.18, 0, '#d8542a'); el(c, -0.72, 0.3 + sin(f) * 0.03, 0.2, 0.13, 0.5, '#3a74c0'); el(c, -0.62, 0.5, 0.14, 0.1, 0.7, '#e06030');
    for (const s of [0, 0.14]) { cara(c, '#e0a040', 0.035, -0.5 + s, -0.02, -0.56 + s, -0.2); el(c, -0.57 + s, -0.24, 0.05, 0.06, 0, '#101820'); } cara(c, '#ffb060', 0.02, -0.6, 0, -0.9, -0.3 + sin(f) * 0.08, -0.98, -0.14);
  },
  hvezdice(c, f) {
    c.beginPath(); for (let k = 0; k <= 10; k++) { const u = -PI / 2 + k / 10 * 2 * PI, r = k % 2 ? 0.44 : 0.96, up = u - PI / 10, rp = 0.62; k ? c.quadraticCurveTo(cos(up) * rp, sin(up) * rp, cos(u) * r, sin(u) * r) : c.moveTo(cos(u) * r, sin(u) * r); } c.fillStyle = '#e8702a'; c.fill();
    for (let k = 0; k < 5; k++) { const u = -PI / 2 + k / 5 * 2 * PI; cara(c, '#ffb05a', 0.045, 0, 0, cos(u) * 0.84, sin(u) * 0.84); for (let q = 0.2; q < 0.85; q += 0.16) { el(c, cos(u) * q, sin(u) * q, 0.04, 0.04, 0, '#7e2c0c'); if (q < 0.7) for (const s of [-1, 1]) el(c, cos(u) * q - sin(u) * s * 0.14, sin(u) * q + cos(u) * s * 0.14, 0.03, 0.03, 0, '#a8441a'); } }
    el(c, 0, 0, 0.07, 0.07, 0, '#ffd08a');
  },
  jezovka_ziva(c, f) {
    for (let k = 0; k < 30; k++) { const u = k / 30 * 2 * PI + sin(f + k) * 0.05, L = 0.78 + 0.2 * h2(k, 5); cara(c, k % 2 ? '#3a1838' : '#5c2a50', 0.05, cos(u) * 0.3, sin(u) * 0.3, cos(u) * L, sin(u) * L); }
    el(c, 0, 0, 0.46, 0.44, 0, '#4a2246'); for (let k = 0; k < 14; k++) { const u = k * 2.4, r = 0.1 + 0.024 * k; cara(c, '#8a4a7a', 0.04, cos(u) * r, sin(u) * r, cos(u) * (r + 0.16), sin(u) * (r + 0.16)); }
  },
  sasanka(c, f) {
    for (let v = 0; v < 2; v++) for (let k = 0; k < 15; k++) { const u = (k + v * 0.5) / 15 * 2 * PI, w = u + sin(f + k * 1.1) * 0.13, L = v ? 0.66 : 0.92; cara(c, v ? '#d8ecb8' : '#b0cc98', 0.11, cos(u) * 0.16, sin(u) * 0.16, cos(u) * L * 0.55, sin(u) * L * 0.55, cos(w) * L, sin(w) * L); el(c, cos(w) * L, sin(w) * L, 0.075, 0.075, 0, '#c45ad8'); }
    el(c, 0, 0, 0.24, 0.23, 0, '#e8cc9c'); el(c, 0, 0, 0.09, 0.05, 0.4, '#a0624a');
  },
  chobotnice(c, f) {
    for (let k = 0; k < 8; k++) { const u = k / 8 * 2 * PI + 0.35, v = sin(f + k * 1.3) * 0.4, L = 0.94; cara(c, '#a85838', 0.17, cos(u) * 0.12, 0.08 + sin(u) * 0.12, cos(u) * 0.56, sin(u) * 0.56, cos(u + v) * L, sin(u + v) * L); cara(c, '#e0a07a', 0.035, cos(u) * 0.3, sin(u) * 0.3, cos(u) * 0.58, sin(u) * 0.58, cos(u + v) * L * 0.92, sin(u + v) * L * 0.92); }
    el(c, 0, -0.2, 0.36, 0.46, 0, '#c4714a'); el(c, -0.06, -0.32, 0.22, 0.26, 0, '#dc9068'); for (const [x, y] of [[-0.18, -0.4], [0.12, -0.46], [0.02, -0.24], [0.2, -0.24]]) el(c, x, y, 0.045, 0.04, 0, '#8a4028');
    for (const s of [-1, 1]) { el(c, s * 0.2, 0.06, 0.1, 0.08, 0, '#f8e2a0'); el(c, s * 0.2, 0.06, 0.06, 0.025, 0, '#181008'); }
  },
  hlavac(c, f) {
    const q = sin(f) * 0.12; c.beginPath(); c.moveTo(0.4, -0.1); c.quadraticCurveTo(0.7, -0.05 + q, 0.98, -0.22 + q * 1.4); c.quadraticCurveTo(0.9, q, 0.98, 0.24 + q * 1.4); c.quadraticCurveTo(0.7, 0.1 + q, 0.4, 0.1); c.fillStyle = '#7a6844'; c.fill();
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(-0.25, s * 0.18); c.quadraticCurveTo(-0.1, s * 0.62, 0.18, s * 0.44); c.quadraticCurveTo(0, s * 0.3, 0.02, s * 0.14); c.fillStyle = '#b8a272'; c.fill(); }
    el(c, -0.02, 0, 0.62, 0.23, 0, '#94825a'); el(c, -0.42, 0, 0.34, 0.27, 0, '#a89464'); for (const [x, r] of [[-0.1, 0.1], [0.14, 0.09], [0.36, 0.07]]) el(c, x, 0, r * 0.6, r * 1.7, 0, '#54452a'); for (const s of [-1, 1]) { el(c, -0.52, s * 0.14, 0.075, 0.07, 0, '#ecdca0'); el(c, -0.54, s * 0.14, 0.035, 0.035, 0, '#101010'); }
  },
  zajic(c, f) {
    const q = sin(f) * 0.05; el(c, 0.1, 0, 0.8, 0.46, 0, '#8a7a40'); el(c, 0.2, 0, 0.6, 0.32 + q, 0, '#a8985a'); cara(c, '#5a4a26', 0.05, -0.3, 0, 0.2, 0.05 + q, 0.76, 0);
    for (const [x, y, r] of [[-0.2, 0.22, 0.09], [0.2, -0.26, 0.1], [0.5, 0.2, 0.09], [0.02, 0.32, 0.06], [0.62, -0.14, 0.07], [-0.12, -0.24, 0.07]]) { el(c, x, y, r, r, 0, '#2e2418'); el(c, x, y, r * 0.55, r * 0.55, 0, '#a8985a'); }
    el(c, -0.66, 0, 0.26, 0.24, 0, '#94844a'); for (const s of [-1, 1]) { el(c, -0.62, s * 0.22, 0.07, 0.18, s * 0.5, '#b0a064'); el(c, -0.88, s * 0.2, 0.12, 0.07, s * 0.6, '#b0a064'); }
  },
};
const ZVIRATA = {   // obyvatelé pláže: pohled shora, hlava k −y
  jespak(c, f) { const k = sin(f); el(c, k * 0.07, 0.14, 0.46, 0.58, 0, '#ffffff'); el(c, k * 0.07, 0.16, 0.26, 0.42, 0, '#cfc4b0'); el(c, k * 0.07, 0.42, 0.14, 0.24, 0, '#94897a'); el(c, 0, -0.42, 0.29, 0.28, 0, '#ffffff'); cara(c, '#3a342c', 0.14, 0, -0.64, 0, -0.97); },
  duch(c, f) { for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const q = sin(f + k * 1.6 + (s > 0 ? 1 : 0)) * 0.12; cara(c, '#d8c094', 0.09, s * 0.3, -0.12 + k * 0.13, s * 0.74, -0.34 + k * 0.2 + q, s * 0.94, 0 + k * 0.2 + q); } el(c, 0, 0, 0.44, 0.36, 0, '#efdfb8'); el(c, 0, 0.06, 0.3, 0.2, 0, '#dcc290'); for (const s of [-1, 1]) { el(c, s * 0.42, -0.46, 0.17, 0.11, s * 0.4, '#fff6e2'); cara(c, '#efdfb8', 0.07, s * 0.14, -0.3, s * 0.16, -0.5); el(c, s * 0.16, -0.54, 0.08, 0.1, 0, '#1c1814'); } },
  zelvicka(c, f) { const k = sin(f) * 0.35; for (const s of [-1, 1]) { c.save(); c.translate(s * 0.34, -0.3); c.rotate(s * (0.9 + k)); el(c, 0, 0.3, 0.13, 0.36, 0, '#4a5a48'); c.restore(); c.save(); c.translate(s * 0.28, 0.42); c.rotate(s * (0.5 - k)); el(c, 0, 0.16, 0.1, 0.2, 0, '#4a5a48'); c.restore(); } el(c, 0, 0.08, 0.44, 0.56, 0, '#5c6a44'); el(c, 0, 0.08, 0.32, 0.44, 0, '#7c8a58'); cara(c, '#46522f', 0.05, 0, -0.34, 0, 0.5); for (const y of [-0.14, 0.1, 0.32]) cara(c, '#46522f', 0.05, -0.34, y, 0.34, y); el(c, 0, -0.62, 0.17, 0.2, 0, '#6a7858'); },
};
Object.assign(ZVIRATA, {
  racek(c, f) { const k = 0.1 * sin(f); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 0.1, -0.16); c.quadraticCurveTo(s * 0.45, -0.42 - k, s * 0.97, -0.02 + k); c.quadraticCurveTo(s * 0.5, -0.02, s * 0.1, 0.16); c.fillStyle = '#c4ccd4'; c.fill(); c.beginPath(); c.moveTo(s * 0.7, -0.24 - k * 0.4); c.lineTo(s * 0.98, 0 + k); c.lineTo(s * 0.72, -0.04); c.fillStyle = '#2a2c34'; c.fill(); } el(c, 0, 0.04, 0.13, 0.36, 0, '#f6f6f2'); el(c, 0, 0.42, 0.13, 0.12, 0, '#ffffff'); el(c, 0, -0.34, 0.1, 0.13, 0, '#ffffff'); cara(c, '#e8a030', 0.07, 0, -0.44, 0, -0.58); },
  jespak_let(c, f) { const k = 0.3 * sin(f * 2); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 0.1, -0.18); c.quadraticCurveTo(s * 0.5, -0.5 - k, s * 0.92, -0.06 + k); c.quadraticCurveTo(s * 0.45, 0, s * 0.1, 0.1); c.fillStyle = '#8a8278'; c.fill(); cara(c, '#ffffff', 0.09, s * 0.2, -0.1, s * 0.5, -0.24 - k * 0.6, s * 0.8, -0.04 + k * 0.8); } el(c, 0, 0.06, 0.16, 0.4, 0, '#f4eee2'); el(c, 0, -0.36, 0.12, 0.14, 0, '#d8d0c4'); cara(c, '#141210', 0.07, 0, -0.46, 0, -0.76); },
  sberatel(c, f) {
    const k = sin(f); for (const s of [-1, 1]) { el(c, s * 0.2, 0.16 + s * k * 0.34, 0.14, 0.24, 0, '#d8a47a'); cara(c, '#d8a47a', 0.17, s * 0.5, 0.02, s * 0.66, -0.12 - s * k * 0.24); }
    el(c, 0, 0.16, 0.66, 0.38, 0, '#2f7fc0'); el(c, 0, 0.2, 0.5, 0.26, 0, '#58a8e4'); el(c, 0.78, 0.02 + k * 0.1, 0.24, 0.27, 0, '#9a6c36'); el(c, 0.78, 0.02 + k * 0.1, 0.15, 0.18, 0, '#5c3c1a'); el(c, 0.74, -0.04 + k * 0.1, 0.07, 0.07, 0, '#f8e0d0');
    el(c, 0, -0.1, 0.47, 0.45, 0, '#ecd084'); el(c, 0, -0.1, 0.4, 0.38, 0, '#dcb962'); el(c, 0, -0.1, 0.27, 0.26, 0, '#c8402e'); el(c, 0, -0.12, 0.22, 0.21, 0, '#f8e6ac');
  },
});
const smer = f => (f % 8) / 8 * 2 * PI;
const pametZ = new Map();
function zive(sada, klic, id, vel, f, ot, natoceni) {
  const kl = klic + id + ':' + vel + ':' + f + ':' + ot; if (pametZ.has(kl)) return pametZ.get(kl);
  const k = vel < 40 ? 4 : vel < 100 ? 3 : 2, M = vel * k, p = platno(M), c = p.getContext('2d', { willReadFrequently: true }); c.lineCap = c.lineJoin = 'round'; c.translate(M / 2, M / 2); c.rotate(natoceni); c.scale(M / 2 * 0.93, M / 2 * 0.93); sada[id](c, smer(f));
  const d = c.getImageData(0, 0, M, M).data, H = new Float32Array(M * M), C = new Float32Array(M * M * 3), G = new Float32Array(M * M).fill(0.35), J = 1e3;
  for (let q = 0; q < M * M; q++) { H[q] = d[q * 4 + 3] > 110 ? J : 0; C[q * 3] = d[q * 4]; C[q * 3 + 1] = d[q * 4 + 1]; C[q * 3 + 2] = d[q * 4 + 2]; }
  for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) { const q = j * M + i; if (H[q]) H[q] = min(H[q], H[q - 1] + 1, H[q - M] + 1, H[q - M - 1] + 1.41, H[q - M + 1] + 1.41); }
  for (let j = M - 2; j > 0; j--) for (let i = M - 2; i > 0; i--) { const q = j * M + i; if (H[q]) H[q] = min(H[q], H[q + 1] + 1, H[q + M] + 1, H[q + M + 1] + 1.41, H[q + M - 1] + 1.41); }
  for (let q = 0; q < M * M; q++) H[q] = H[q] ? sqrt(min(H[q], M * 0.1) / M) * 0.62 : -1;
  const cv = naPixely(M, vel, H, C, G, 0.55); pametZ.set(kl, cv); return cv;
}
const tvor = (id, vel, f, ot) => zive(TVOROVE, 't:', id, vel, ((f || 0) % 8 + 8) % 8, ot || 0, (ot || 0) / 16 * 2 * PI);
const zvire = (id, vel, f, ot) => zive(ZVIRATA, 'z:', id, vel, ((f || 0) % 8 + 8) % 8, ot || 0, (ot || 0) / 16 * 2 * PI);
/* tmavá silueta plátna (neznámý druh, stín) */
function silueta(cv, barva) { const p = platno(cv.width, cv.height), c = p.getContext('2d'); c.drawImage(cv, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = barva; c.fillRect(0, 0, p.width, p.height); return p; }
window.PlazKresby = { druh, tvor, zvire, silueta, platno, DRUHY: TVARY, TVOROVE, ZVIRATA, sum, fbm, bunky, h2, BAYER };
})();
