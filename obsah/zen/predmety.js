/* Zenová zahrada – předměty: každý je výšková mapa + barva při pohledu shora, vyrobená ze semínka (bez DOM). */
(function (koren) {
'use strict';
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function nahoda(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(x, y, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function sum(x, y, s) { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j); return mix(mix(hash(i, j, s), hash(i + 1, j, s), u), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v); }
function fbm(x, y, s, o = 4) { let a = 0.5, r = 0, m = 0; for (let k = 0; k < o; k++) { r += a * sum(x, y, s + k * 17); m += a; x = x * 2.03 + 11.3; y = y * 2.03 - 7.7; a *= 0.5; } return r / m; }
/* buněčný šum: vzdálenost k nejbližšímu bodu a jeho náhodné číslo (listy, květy) */
function bunky(x, y, s) { const i = Math.floor(x), j = Math.floor(y); let d = 9, k = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const h = hash(i + a, j + b, s), q = Math.hypot(i + a + h - x, j + b + hash(i + a, j + b, s + 5) - y); if (q < d) { d = q; k = hash(i + a, j + b, s + 9); } } return [d, k]; }

/* Druhy: r = poloměr při velikosti 1, f(nahoda, R, s) vrátí funkci (x, y) → [výška, r, g, b, lesk] nebo null.
   lesk: 1 = matný předmět, 0,5 = voda, 0,75 = listí a mech (měkčí světlo) */
const kamen = (plochost, barvy) => (N, R, s) => {
  const n = 8 + Math.floor(N() * 4), pl = [], prot = 0.62 + N() * 0.3, b = barvy[Math.floor(N() * barvy.length)], lis = N() * 0.7;
  for (let i = 0; i < n; i++) { const a = (i + N() * 0.8) / n * TAU, sk = plochost * (0.75 + N() * 1.3); pl.push([Math.cos(a) * sk, Math.sin(a) * sk / prot, R * sk * (0.78 + N() * 0.2)]); }
  const ta = N() * TAU, tn = 0.1 + N() * 0.25, top = R * plochost * (0.42 + N() * 0.2);
  return (x, y) => {
    const wx = x + (fbm(x / R * 2.2, y / R * 2.2, s) - 0.5) * R * 0.28, wy = y + (fbm(x / R * 2.2, y / R * 2.2, s + 40) - 0.5) * R * 0.28;
    let h = top + (Math.cos(ta) * wx + Math.sin(ta) * wy) * tn, ost = 9e9;
    for (const [a, c, d] of pl) { const q = d - a * wx - c * wy; if (q < h) { ost = h - q; h = q; } else ost = Math.min(ost, q - h); }
    h += (fbm(x / R * 5, y / R * 5, s + 3) - 0.5) * R * 0.1 - R * 0.02; if (h <= 0) return null;
    const p = fbm(x / 7, y / 7, s + 60), v = 0.72 + 0.42 * fbm(x / R * 3, y / R * 3, s + 80, 3) + (p - 0.5) * 0.35 + (ost < 1.5 ? 0.1 : 0), zil = Math.abs(fbm(x / R * 2.5, y / R * 2.5, s + 120) - 0.5);
    let r = b[0] * v, g = b[1] * v, m = b[2] * v; if (zil < 0.012) { r *= 0.7; g *= 0.7; m *= 0.7; }
    const li = smooth((fbm(x / R * 3.4, y / R * 3.4, s + 200) - 0.62 + lis * 0.08) * 9) * lis; r = mix(r, 128, li); g = mix(g, 136, li); m = mix(m, 86, li);
    return [h + 1.5, r, g, m, 1];
  };
};
const koruna = (barvy, zrno, vysoko, hustota = 1) => (N, R, s) => {
  const ch = [], n = Math.round((11 + N() * 6) * hustota);
  for (let i = 0; i < n; i++) { const a = N() * TAU, d = Math.sqrt(N()) * R * 0.66, q = R * (0.3 + N() * 0.16) * (1.15 - d / R * 0.5); ch.push([Math.cos(a) * d, Math.sin(a) * d, q, R * vysoko * (1 - d / R * 0.55) * (0.8 + N() * 0.35), N()]); }
  return (x, y) => {
    const o = 1 + (fbm(x / R * 6, y / R * 6, s) - 0.5) * 0.55; let h = 0, k = 0, hl = 0;
    for (const [cx, cy, q, v, t] of ch) { const d = Math.hypot(x - cx, y - cy) / (q * o); if (d < 1) { const z = v * (0.55 + 0.45 * Math.sqrt(1 - d * d)); if (z > h) { h = z; k = t; hl = 1 - d; } } }
    if (!h) return null;
    const [d, t] = bunky(x / zrno, y / zrno, s + 7); if (hl < 0.12 && t < 0.4) return null;
    const c = barvy[Math.floor((t * 0.7 + k * 0.3) * barvy.length) % barvy.length], v = 0.62 + 0.4 * hl + (0.5 - d) * 0.5;
    return [h + (0.6 - d) * zrno * 1.1, c[0] * v, c[1] * v, c[2] * v, 0.75];
  };
};
const strecha = (patra) => (N, R, s) => (x, y) => {
  let nej = null;
  patra.forEach(([q, z, v], i) => {
    const A = R * q, ax = Math.abs(x), ay = Math.abs(y), d = Math.max(ax, ay), roh = Math.min(ax, ay) / A; if (d > A * (0.93 + 0.07 * roh)) return;
    const t = d / A, h = z * R + v * R * Math.pow(1 - t, 1.45) + R * 0.07 * Math.pow(t, 6) * roh; if (nej && nej[0] > h) return;
    const hr = Math.abs(ax - ay) < 1.7, okr = t > 0.93, ta = Math.sin(((ax > ay ? y : x)) / 2.1) * 0.06, p = fbm(x / 6, y / 6, s + i) - 0.5, c = 0.78 + p * 0.4 + ta + (hr ? 0.14 : 0) - (okr ? 0.1 : 0);
    nej = [h + (hr ? 1.4 : 0) + ta * 6, 142 * c, 140 * c, 131 * c, 1];
  });
  const r = Math.hypot(x, y), k = R * 0.13; if (r < k) { const p = patra[patra.length - 1], h = (p[1] + p[2]) * R + Math.sqrt(k * k - r * r) * 1.5; return [h, 158, 154, 142, 1]; }
  return nej;
};
const D = {
  kamen:    { nazev: '🪨 Kámen', r: 46, f: kamen(1.15, [[118, 116, 112], [98, 100, 104], [130, 120, 106], [88, 92, 90]]) },
  skala:    { nazev: '⛰️ Vysoký kámen', r: 40, f: kamen(2.5, [[104, 104, 102], [92, 96, 102], [116, 108, 98]]) },
  slapak:   { nazev: '⚪ Nášlapný kámen', r: 34, f: (N, R, s) => { const pr = 0.8 + N() * 0.2, f1 = N() * TAU; return (x, y) => {
    const a = Math.atan2(y / pr, x), q = Math.hypot(x, y / pr) / R / (0.9 + 0.09 * Math.sin(a * 3 + f1) + 0.05 * Math.sin(a * 5 - f1)); if (q > 1) return null;
    const v = 0.85 + (fbm(x / 9, y / 9, s) - 0.5) * 0.5 + (hash(Math.floor(x), Math.floor(y), s) - 0.5) * 0.08; return [7 * Math.pow(1 - Math.pow(q, 5), 0.6) + fbm(x / 14, y / 14, s) * 1.5, 132 * v, 130 * v, 124 * v, 1]; }; } },
  oblazky:  { nazev: '🫘 Oblázky', r: 38, f: (N, R, s) => { const o = []; for (let i = 0; i < 60; i++) { const a = N() * TAU, d = Math.sqrt(N()) * R * 0.9, q = 4 + N() * 4.5; if (o.every(p => Math.hypot(p[0] - Math.cos(a) * d, p[1] - Math.sin(a) * d) > (p[2] + q) * 0.82)) o.push([Math.cos(a) * d, Math.sin(a) * d, q, N(), 0.75 + N() * 0.25, N() * TAU]); }
    return (x, y) => { for (const [cx, cy, q, t, p, u] of o) { const ex = x - cx, ey = y - cy, a = ex * Math.cos(u) + ey * Math.sin(u), b = (-ex * Math.sin(u) + ey * Math.cos(u)) / p, d = Math.hypot(a, b) / q; if (d < 1) { const c = t < 0.3 ? [74, 76, 80] : t < 0.65 ? [150, 142, 130] : t < 0.85 ? [196, 190, 178] : [140, 104, 86], v = 0.9 + (fbm(x / 3, y / 3, s) - 0.5) * 0.3; return [Math.sqrt(1 - d * d) * q * 0.9 + 0.6, c[0] * v, c[1] * v, c[2] * v, 1]; } } return null; }; } },
  mech:     { nazev: '🟢 Mechový ostrůvek', r: 74, f: (N, R, s) => { const pr = 0.62 + N() * 0.3, f1 = N() * TAU; return (x, y) => {
    const a = Math.atan2(y / pr, x), q = Math.hypot(x, y / pr) / R / (0.84 + 0.1 * Math.sin(a * 2 + f1) + 0.07 * Math.sin(a * 3 - f1)) + (fbm(x / 9, y / 9, s) - 0.5) * 0.12; if (q > 1) return null;
    const [d, t] = bunky(x / 4.2, y / 4.2, s), k = fbm(x / 22, y / 22, s + 9), v = 0.78 + (0.55 - d) * 0.55 + k * 0.25; return [Math.pow(1 - q * q, 0.55) * (9 + k * 9) + (0.6 - d) * 3.4, mix(66, 112, k * 0.7 + t * 0.3) * v, mix(98, 138, k * 0.7 + t * 0.3) * v, 44 * v, 0.75]; }; } },
  borovice: { nazev: '🌲 Bonsaj borovice', r: 62, f: koruna([[52, 88, 50], [44, 78, 48], [68, 104, 56], [58, 92, 44]], 3.4, 1.15, 1.2) },
  javor:    { nazev: '🍁 Červený javor', r: 60, f: koruna([[176, 46, 30], [196, 70, 32], [150, 34, 32], [212, 98, 40]], 5, 1.1) },
  sakura:   { nazev: '🌸 Sakura', r: 64, f: koruna([[244, 196, 208], [250, 214, 222], [236, 172, 192], [252, 228, 230]], 4.4, 1.05, 1.15) },
  azalka:   { nazev: '🌺 Azalka', r: 36, f: (N, R, s) => { const z = koruna([[62, 100, 52], [74, 114, 58], [54, 90, 50]], 4, 0.6, 0.8)(N, R, s), kv = N() < 0.5 ? [222, 74, 126] : [240, 236, 232]; return (x, y) => { const o = z(x, y); if (!o) return null; const [d, t] = bunky(x / 7.5, y / 7.5, s + 77); if (t < 0.45 && d < 0.36) { const v = 1 - d * 0.5; return [o[0] + 2.5, kv[0] * v, kv[1] * v, kv[2] * v, 0.75]; } return o; }; } },
  lucerna:  { nazev: '🏮 Kamenná lucerna', r: 30, svetlo: 1, f: strecha([[1, 1.15, 0.55]]) },
  pagoda:   { nazev: '🛕 Pagoda', r: 46, svetlo: 1.45, f: strecha([[1, 0.6, 0.3], [0.76, 1.15, 0.3], [0.54, 1.65, 0.4]]) },
  misa:     { nazev: '💧 Kamenná mísa s vodou', r: 34, f: (N, R, s) => { const list = N() * TAU; return (x, y) => {
    const q = Math.hypot(x, y) / R * (1 + (fbm(x / R * 2, y / R * 2, s) - 0.5) * 0.12); if (q > 1) return null;
    if (q < 0.68) { const lx = x - Math.cos(list) * R * 0.25, ly = y - Math.sin(list) * R * 0.25, ld = Math.hypot(lx, ly * 1.5); if (ld < 6.5 && !(Math.abs(ly) < 1 && lx > 0)) return [15.4, 184, 66, 34, 0.75]; return [14, 34, 62, 62, 0.5]; }
    const v = 0.82 + (fbm(x / 7, y / 7, s + 4) - 0.5) * 0.6; return [q < 0.76 ? mix(14, 21, (q - 0.68) / 0.08) : 21 * Math.pow(1 - Math.pow((q - 0.76) / 0.24, 3), 0.5) + 1, 126 * v, 124 * v, 114 * v, 1]; }; } },
  mostek:   { nazev: '🌉 Mostek', r: 92, f: (N, R, s) => (x, y) => {
    const L = R, B = R * 0.29; if (Math.abs(x) > L || Math.abs(y) > B) return null;
    const ob = 6 + 24 * Math.cos(x / L * Math.PI * 0.46), pr = ((x + 1000) % 11.5) / 11.5, za = Math.abs(y) > B - 6.5, ci = Math.floor((x + 1000) / 11.5), v = 0.82 + hash(ci, 3, s) * 0.25 + (fbm(x / 2.2, y / 16, s) - 0.5) * 0.4;
    if (za) { const sl = Math.abs(((x + L * 3) % (L * 0.5)) - L * 0.25) < 4.5; return [ob + (sl ? 21 : 15) - Math.abs(Math.abs(y) - B + 3.2) * 0.8, 168 * v * 0.86, 62 * v * 0.86, 40 * v * 0.86, 1]; }
    if (pr < 0.09) return [ob - 3, 52, 38, 28, 1]; return [ob, 150 * v, 112 * v, 78 * v, 1]; } },
};
/* vyrobí obrázek předmětu; rot v radiánech, vel 0,5–2 */
function vyrob(typ, seed, vel = 1, rot = 0) {
  const d = D[typ]; if (!d) return null;
  const R = d.r * vel, m = Math.ceil(R * (d.svetlo ? 1.46 : 1.32)) + 2, n = m * 2 + 1, vyska = new Float32Array(n * n), barva = new Uint8Array(n * n * 4), f = d.f(nahoda(seed * 7919 + 13), R, (seed * 31 + 7) | 0), c = Math.cos(-rot), s = Math.sin(-rot);
  let rr = 0, max = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i - m, y = j - m, o = f(x * c - y * s, x * s + y * c); if (!o || o[0] <= 0) continue;
    const k = j * n + i; vyska[k] = o[0]; barva[k * 4] = clamp(o[1], 0, 255); barva[k * 4 + 1] = clamp(o[2], 0, 255); barva[k * 4 + 2] = clamp(o[3], 0, 255); barva[k * 4 + 3] = Math.round(o[4] * 255); rr = Math.max(rr, Math.hypot(x, y)); max = Math.max(max, o[0]);
  }
  return { m, n, vyska, barva, polomer: rr, max };
}
/* vrstva všech předmětů v zahradě */
class Vrstva {
  constructor(w, h) { this.w = w; this.h = h; this.vyska = new Float32Array(w * h); this.barva = new Uint8Array(w * h * 4); this.cache = new Map(); }
  tvar(p) { const k = [p.typ, p.seed, p.vel.toFixed(2), p.rot.toFixed(2)].join('|'); let t = this.cache.get(k); if (!t) { t = vyrob(p.typ, p.seed, p.vel, p.rot); if (this.cache.size > 60) this.cache.delete(this.cache.keys().next().value); this.cache.set(k, t); } return t; }
  obdelnik(p) { const t = this.tvar(p), x = Math.round(p.x), y = Math.round(p.y); return { x0: x - t.m, y0: y - t.m, x1: x + t.m, y1: y + t.m }; }
  sloz(predmety, z, maska) {
    const { w, h, vyska, barva } = this, x0 = Math.max(0, z.x0), y0 = Math.max(0, z.y0), x1 = Math.min(w - 1, z.x1), y1 = Math.min(h - 1, z.y1); if (x1 < x0 || y1 < y0) return null;
    for (let y = y0; y <= y1; y++) { vyska.fill(0, y * w + x0, y * w + x1 + 1); barva.fill(0, (y * w + x0) * 4, (y * w + x1 + 1) * 4); if (maska) maska.fill(0, y * w + x0, y * w + x1 + 1); }
    for (const p of predmety) {
      const t = this.tvar(p), ox = Math.round(p.x) - t.m, oy = Math.round(p.y) - t.m;
      const zakl = p.typ === 'mech' ? 0 : this.podklad(predmety, p);
      for (let y = Math.max(y0, oy); y <= Math.min(y1, oy + t.n - 1); y++) for (let x = Math.max(x0, ox); x <= Math.min(x1, ox + t.n - 1); x++) {
        const k = (y - oy) * t.n + x - ox; if (!t.vyska[k]) continue; const v = t.vyska[k] + zakl, i = y * w + x; if (v <= vyska[i]) continue;
        vyska[i] = v; barva[i * 4] = t.barva[k * 4]; barva[i * 4 + 1] = t.barva[k * 4 + 1]; barva[i * 4 + 2] = t.barva[k * 4 + 2]; barva[i * 4 + 3] = t.barva[k * 4 + 3]; if (maska) maska[i] = 1;
      }
    }
    return { x0, y0, x1, y1 };
  }
  /* předmět položený na mechu stojí o kousek výš */
  podklad(predmety, p) { let v = 0; for (const q of predmety) if (q.typ === 'mech' && q !== p && Math.hypot(q.x - p.x, q.y - p.y) < D.mech.r * q.vel * 0.7) v = Math.max(v, 7 * q.vel); return v; }
  /* který předmět je pod bodem (nejvyšší), s vůlí pro prst */
  pod(predmety, x, y, vule = 0) {
    let nej = null, nv = 0;
    for (const p of predmety) { const t = this.tvar(p), i = Math.round(x - p.x) + t.m, j = Math.round(y - p.y) + t.m; const v = i >= 0 && j >= 0 && i < t.n && j < t.n ? t.vyska[j * t.n + i] : 0; if (v > nv) { nv = v; nej = p; } }
    if (!nej && vule) { let nd = 1e9; for (const p of predmety) { const d = Math.hypot(p.x - x, p.y - y) - this.tvar(p).polomer; if (d < vule && d < nd) { nd = d; nej = p; } } }
    return nej;
  }
}
koren.ZEN_PREDMETY = { D, vyrob, Vrstva, nahoda, fbm, hash };
if (typeof module !== 'undefined') module.exports = koren.ZEN_PREDMETY;
})(typeof window !== 'undefined' ? window : globalThis);
