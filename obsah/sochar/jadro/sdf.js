/* ============================================================
   sochar/jadro/sdf.js – znaménkové vzdálenostní funkce (SDF) pro generátor tvarů (bez DOM, i v node).
   Každý tvar je funkce f(x, y, z) → vzdálenost (mm, < 0 uvnitř). Osa Y nahoru, obličej míří k +Z.
   Hladké operace (polynomiální smin) dávají „hliněné“ spoje. zrcadloX() zaručí přesnou souměrnost.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};
  const { hypot, abs, max, min, sqrt, floor, sin, cos } = Math;

  /* ---------- náhoda se semínkem (mulberry32) ---------- */
  function rng(semeno) {
    let a = (semeno >>> 0) || 1;
    const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.mezi = (x, y) => x + (y - x) * f();
    f.cele = (x, y) => floor(x + (y - x + 1) * f());
    f.znak = () => (f() < 0.5 ? -1 : 1);
    return f;
  }
  /** Odvozené semínko (pro „podobné“ a dílčí proudy náhody). */
  function smichej(a, b) { let h = (a ^ Math.imul(b + 0x9E3779B9, 0x85EBCA6B)) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35) >>> 0; return (h ^ (h >>> 16)) >>> 0; }

  /* ---------- gradientní šum se semínkem ---------- */
  function sum3(semeno) {
    const r = rng(semeno), perm = new Uint8Array(512), p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const G = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
    const fade = t => t * t * t * (t * (t * 6 - 15) + 10), lerp = (a, b, t) => a + (b - a) * t;
    const g = (h, x, y, z) => { const v = G[h % 12]; return v[0] * x + v[1] * y + v[2] * z; };
    return (x, y, z) => {
      const X = floor(x) & 255, Y = floor(y) & 255, Z = floor(z) & 255;
      x -= floor(x); y -= floor(y); z -= floor(z);
      const u = fade(x), v = fade(y), w = fade(z);
      const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
      return lerp(lerp(lerp(g(perm[AA], x, y, z), g(perm[BA], x - 1, y, z), u), lerp(g(perm[AB], x, y - 1, z), g(perm[BB], x - 1, y - 1, z), u), v),
        lerp(lerp(g(perm[AA + 1], x, y, z - 1), g(perm[BA + 1], x - 1, y, z - 1), u), lerp(g(perm[AB + 1], x, y - 1, z - 1), g(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w);
    };
  }
  /** Fraktální šum (okt oktáv), hodnoty zhruba −1..1. */
  function fbm(semeno, okt = 3) {
    const n = sum3(semeno);
    return (x, y, z) => { let s = 0, a = 1, f = 1, norm = 0; for (let o = 0; o < okt; o++) { s += a * n(x * f, y * f, z * f); norm += a; a *= 0.5; f *= 2.03; } return s / norm * 1.6; };
  }

  /* ---------- primitiva ---------- */
  const koule = (c, r) => (x, y, z) => hypot(x - c[0], y - c[1], z - c[2]) - r;
  /** Elipsoid (přibližná vzdálenost podle I. Quíleze). */
  const elipsoid = (c, r) => (x, y, z) => {
    const X = (x - c[0]) / r[0], Y = (y - c[1]) / r[1], Z = (z - c[2]) / r[2];
    const k0 = hypot(X, Y, Z), k1 = hypot(X / r[0], Y / r[1], Z / r[2]);
    return k1 < 1e-12 ? -min(r[0], r[1], r[2]) : k0 * (k0 - 1) / k1;
  };
  /** Kapsle z a do b s poloměry r1 → r2 (zužující se). */
  const kapsle = (a, b, r1, r2 = r1) => {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], L2 = bx * bx + by * by + bz * bz || 1e-12;
    return (x, y, z) => {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const t = max(0, min(1, (px * bx + py * by + pz * bz) / L2));
      return hypot(px - bx * t, py - by * t, pz - bz * t) - (r1 + (r2 - r1) * t);
    };
  };
  const kvadr = (c, s, z = 0) => (x, y, zz) => {
    const qx = abs(x - c[0]) - s[0] / 2 + z, qy = abs(y - c[1]) - s[1] / 2 + z, qz = abs(zz - c[2]) - s[2] / 2 + z;
    return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - z;
  };
  const torus = (c, R, r) => (x, y, z) => hypot(hypot(x - c[0], z - c[2]) - R, y - c[1]) - r;
  const valec = (c, r, v, z = 0) => (x, y, zz) => {
    const dx = hypot(x - c[0], zz - c[2]) - r + z, dy = abs(y - c[1]) - v / 2 + z;
    return min(max(dx, dy), 0) + hypot(max(dx, 0), max(dy, 0)) - z;
  };
  /** Rotační těleso kolem osy Y: poloměr r(y) mezi y0 a y1 (vzdálenost zmenšená kvůli sklonu profilu). */
  const rotacni = (r, y0, y1, oprava = 0.75) => (x, y, z) => max((hypot(x, z) - r(y)) * oprava, y0 - y, y - y1);
  /** Poloprostor: uvnitř, když (p − c)·n < 0. */
  const rovina = (c, n) => { const d = hypot(n[0], n[1], n[2]); return (x, y, z) => ((x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2]) / d; };

  /* ---------- operace ---------- */
  const smin = (a, b, k) => { if (k <= 0) return min(a, b); const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const sjed = (k, ...f) => f.length === 1 ? f[0] : (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
  const odecti = (k, a, ...b) => (x, y, z) => { let d = a(x, y, z); for (const g of b) d = smax(d, -g(x, y, z), k); return d; };
  const prunik = (k, a, b) => (x, y, z) => smax(a(x, y, z), b(x, y, z), k);
  const zrcadloX = f => (x, y, z) => f(abs(x), y, z);
  /** Posun povrchu šumem (souměrně v X, když sym). */
  const sum = (f, n, amp, frek, sym = false) => (x, y, z) => f(x, y, z) + amp * n((sym ? abs(x) : x) * frek, y * frek, z * frek);
  /** Skořepina tloušťky t (z plného tvaru). */
  const skorepina = (f, t) => (x, y, z) => abs(f(x, y, z)) - t / 2;
  /** Otočení kolem osy Y (úhel u) a posun. */
  const otocY = (f, u, c = [0, 0, 0]) => { const cu = cos(u), su = sin(u); return (x, y, z) => { const X = x - c[0], Z = z - c[2]; return f(cu * X + su * Z + c[0], y, -su * X + cu * Z + c[2]); }; };
  /** Natažení (ne-izometrické, vzdálenost přibližná). */
  const skaluj = (f, s) => { const m = min(s[0], s[1], s[2]); return (x, y, z) => f(x / s[0], y / s[1], z / s[2]) * m; };

  SCH.sdf = { rng, smichej, sum3, fbm, koule, elipsoid, kapsle, kvadr, torus, valec, rotacni, rovina,
    smin, smax, sjed, odecti, prunik, zrcadloX, sum, skorepina, otocY, skaluj };
})();
