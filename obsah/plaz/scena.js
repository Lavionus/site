/* ============================================================
   plaz/scena.js – obraz Plážového sběratele: písek, moře, světlo, palmy a obyvatelé pláže.

   Kreslí se v nízkém rozlišení (PPM pixelů na metr) přímo na plátno, zvětšuje ho až CSS.
   Podlaha je předpočítaná (barva suchého a mokrého písku, výška, odlesk, zeleň), v každém snímku
   se podle hladiny skládá jen voda: hřeben vlny běží po hloubnicích, u břehu se rozlije
   a nechá za sebou krajku pěny a lesklý film. Stopy a kresby v písku jsou v poli `ryti`
   a smývá je příboj.
   ============================================================ */
(function () {
'use strict';
const PPM = 12, NAD = 6, POD = 9;                       // m keřů nad pláží a moře pod ní
const K = window.PlazKresby, { sum, fbm, bunky, h2, BAYER, platno } = K;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const POMALU = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

/* ---------- dlaždice 128×128: krajka pěny, kaustiky, třpyt ---------- */
const D = 128, PENA = new Uint8Array(D * D), KAUST = new Uint8Array(D * D), TRPYT = new Uint8Array(D * D);
(function () {
  const body = (n, seed) => { const b = []; for (let i = 0; i < n * n; i++) b.push([((i % n) + 0.15 + 0.7 * h2(i, seed)) * D / n, (((i / n) | 0) + 0.15 + 0.7 * h2(seed, i)) * D / n]); return b; };
  const hrany = (n, seed) => { const b = body(n, seed), s = D / n, out = new Float32Array(D * D);
    for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) { let a = 1e9, c = 1e9; const gx = (x / s) | 0, gy = (y / s) | 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = b[((gy + j + n) % n) * n + (gx + i + n) % n]; let dx = Math.abs(q[0] - x), dy = Math.abs(q[1] - y); dx = Math.min(dx, D - dx); dy = Math.min(dy, D - dy); const d = Math.hypot(dx, dy); if (d < a) { c = a; a = d; } else if (d < c) c = d; }
      out[y * D + x] = (c - a) / s; } return out; };
  const h1 = hrany(17, 3), h3 = hrany(34, 9), k1 = hrany(9, 21), w = 6.2832 / D;
  for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) {
    const i = y * D + x, vx = Math.round(x + 5 * Math.sin(y * w * 3 + 1) + 3 * Math.sin((x + y) * w * 5)) & 127, vy = Math.round(y + 5 * Math.sin(x * w * 2) + 3 * Math.sin((x - y) * w * 4 + 2)) & 127, q = vy * D + vx, dira = 0.5 + 0.25 * Math.sin(x * w * 3 + 2 * Math.sin(y * w * 2)) + 0.25 * Math.sin(y * w * 4 + 2 * Math.sin(x * w * 3 + 1));
    PENA[i] = 255 * clamp(1.02 - Math.min(h1[q] * 1.55, h3[q] * 1.9 + 0.2) - (1 - dira) * 0.34 + (h2(i, 5) - 0.5) * 0.12, 0, 1); KAUST[i] = 255 * Math.pow(clamp(1 - k1[q] * 1.6, 0, 1), 2.2); TRPYT[i] = 255 * h2(i, 77);
  }
})();

/* ---------- podlaha ---------- */
function podlaha(L, p) {
  const W = L.W, V = L.V, TW = W * PPM, TH = (NAD + V + POD) * PPM, n = TW * TH, O = NAD * PPM;
  const z = new Float32Array(n), typ = new Uint8Array(n), tuna = new Float32Array(n), suche = new Uint32Array(n), mokre = new Uint32Array(n), louze = new Uint8Array(n);
  const P = p.def.pisek, tmava = P[0] < 140, r = L.rng(p.seed ^ 0x5eed), sd = p.seed % 997;
  const vys = (x, y) => y < 0 ? L.vyska(p, x, 0) - y * 0.12 : y > V ? L.vyska(p, x, V) - (y - V) * 0.05 : L.vyska(p, x, y);
  for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) { const k = j * TW + i, x = (i + 0.5) / PPM, y = (j + 0.5) / PPM - NAD, t = y < 0 || y > V ? 0 : L.typBodu(p, x, y); z[k] = vys(x, y); typ[k] = t; tuna[k] = t === 2 ? p.tunaHl[Math.round(y * L.R) * (W * L.R + 1) + Math.round(x * L.R)] : -9; }
  const bal = (a, b, c) => (255 << 24 | clamp(c, 0, 255) << 16 | clamp(b, 0, 255) << 8 | clamp(a, 0, 255)) >>> 0;
  for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
    const k = j * TW + i, x = (i + 0.5) / PPM, y = (j + 0.5) / PPM - NAD, h = z[k], t = typ[k], zr = r(), bb = BAYER[(j & 3) * 4 + (i & 3)];
    const zl = i ? z[k - 1] : h, zh = j ? z[k - TW] : h, sv = clamp(1 + (h - zl) * 1.9 * PPM / 8 + (h - zh) * 2.3 * PPM / 8, 0.55, 1.4);
    let a, b, c, ma, mb, mc;
    if (t === 1) {   // vápenec (láva): pukliny, vilejši a pás řas u vody
      const f = fbm(x * 1.3 + sd, y * 1.3), pr = bunky(x * 1.5, y * 1.5 + 3), B0 = tmava ? [92, 86, 86] : [188, 176, 152], s = (0.72 + f * 0.5) * sv * (bb * 0.1 + 1) - (Math.abs(sum(x * 3, y * 3 + 9) - 0.5) < 0.035 ? 0.24 : 0);
      a = B0[0] * s; b = B0[1] * s; c = B0[2] * s * 1.02;
      if (pr < 0.16 && zr < 0.7) { a = a * 0.6; b = b * 0.6; c = c * 0.62; }
      if (zr > 0.965) { a += 44; b += 42; c += 36; }
      const ras = ss(0.42, 0.02, h - 0.1 + 0.3 * (sum(x * 2.5, y * 2.5) - 0.5)); if (ras > 0.5 + bb * 0.9) { const q = 0.7 + 0.5 * sum(x * 9, y * 9); a = 92 * q * sv; b = 124 * q * sv; c = 58 * q * sv; }
      ma = a * 0.66; mb = b * 0.68; mc = c * 0.76; louze[k] = zr > 0.9 ? 90 : 0;
    } else if (t === 2) {   // dno tůňky: hrubý písek, růžové a zelené řasy
      const f = fbm(x * 2.2 + 5, y * 2.2 + sd); a = P[0] * 0.86; b = P[1] * 0.84; c = P[2] * 0.78; if (f > 0.56 + bb * 0.1) { a = 96; b = 146; c = 84; } else if (f < 0.36 + bb * 0.08) { a = 206; b = 122; c = 140; } if (zr > 0.97) { a = 250; b = 246; c = 232; }
      ma = a * 0.86; mb = b * 0.88; mc = c * 0.9;
    } else {
      // písek: měkké plochy světla, větrné čeřiny, zrno
      const velke = fbm(x * 0.33 + sd, y * 0.42), ceriny = Math.sin(y * 9.5 + x * 1.3 + 5 * sum(x * 0.5 + 3, y * 0.5)), sila = ss(0.42, 0.68, sum(x * 0.22 + 11, y * 0.3 + sd)) * ss(0.7, 1.1, h);
      let g = 0.93 + (velke - 0.5) * 0.17 + ceriny * 0.035 * sila + (sv - 1) * 0.5 + (zr - 0.5) * 0.055; g = Math.round((g + bb * 0.03) * 34) / 34;
      a = P[0] * g + (velke > 0.5 ? 3 : 0); b = P[1] * g; c = P[2] * (g - (velke - 0.5) * 0.06) - 2;
      if (zr > 0.9966) { const q = h2(i, j); if (tmava || q < 0.6) { a = 250; b = 244; c = 232; } else if (q < 0.8) { a = 236; b = 168; c = 150; } else { a = 176; b = 150; c = 190; } } else if (zr < 0.003) { a *= 0.58; b *= 0.56; c *= 0.56; }
      // mokrý písek: tmavší, na odlivové ploše čeřiny s vodou v brázdách
      const rip = Math.sin(y * 14 + 7 * sum(x * 0.7 + 1, y * 0.35 + 9) + Math.sin(x * 0.9) * 0.8), rs = ss(0.35, -0.15, h) * ss(0.36, 0.6, fbm(x * 0.24 + 4 + 0.4 * Math.sin(y * 0.6), y * 0.3 + 2));
      const mg = (tmava ? 0.6 : 0.81) * (1 + rip * 0.06 * rs); ma = a * mg; mb = b * mg * 0.945; mc = c * mg * 0.9;
      louze[k] = clamp((rip < -0.45 ? 150 * rs : 0) + 60 * ss(0.48, 0.7, fbm(x * 0.4 + 40, y * 0.5)) * ss(0.5, 0, h), 0, 255);
      // mořská tráva a tmavé korálové hlavy pod vodou
      const tr = sum(x * 0.55 + 20, y * 0.7 + sd) * 0.7 + sum(x * 1.7, y * 1.7) * 0.3, trava = ss(-0.72, -1.05, h) * ss(0.52, 0.64, tr); if (trava > 0.5 + bb * 0.5) { const q = 0.75 + 0.5 * h2(i, j >> 2); a = ma = 74 * q; b = mb = 112 * q; c = mc = 74 * q; louze[k] = 0; }
      if (h < -1.2 && sum(x * 0.34 + 50, y * 0.42 + sd) > 0.62 + bb * 0.06) { ma = 46; mb = 66; mc = 66; }
      // přílivová čára: chuchvalce sargasa
      const vl = 0.07 * (sum(x * 0.5, 3) - 0.5) + 0.05 * (sum(x * 1.4, 8) - 0.5), cara = Math.min(Math.abs(h - 0.98 - vl), Math.abs(h - 1.13 - vl * 0.6) * 1.5 + 0.02);
      if (y > 0.4 && cara < 0.06) { const sh = sum(x * 2.6 + sd, y * 3.1) * 0.6 + sum(x * 7, y * 7) * 0.4 - cara * 4.2 - 0.26 * sum(x * 0.35 + 60, 1); if (sh > 0.36) { const q = sum(x * 14, y * 14); [a, b, c] = q > 0.62 ? [196, 146, 62] : q > 0.36 ? [146, 98, 38] : [92, 62, 30]; } else if (sh > 0.315) { a *= 0.7; b *= 0.68; c *= 0.7; } ma = a * 0.75; mb = b * 0.75; mc = c * 0.8; }
      // duna: stín pod keři a řídká tráva
      if (y < 1.6) { const st = ss(1.5, -0.4, y + 0.9 * (sum(x * 0.9, 5) - 0.5)); a *= 1 - 0.2 * st; b *= 1 - 0.15 * st; c *= 1 - 0.1 * st; }
    }
    suche[k] = bal(a, b, c); mokre[k] = bal(ma, mb, mc);
  }
  /* zeleň na duně: trsy trávy, povijnice s fialovými květy, keře pobřežní révy */
  const T = { TW, TH, O, z, typ, tuna, suche, mokre, louze, ryti: new Uint8Array(n), tmava };
  const bod = (x, y, a, b, c) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < TW && y < TH) { const k = y * TW + x; suche[k] = bal(a, b, c); mokre[k] = bal(a * 0.8, b * 0.8, c * 0.85); } };
  const rr = L.rng(p.seed ^ 0xbeef);
  const trs = (x, y, v) => { for (let q = -v * 1.4; q < v * 1.4; q++) if (Math.abs(q) < v) { const kk = ((y + 1) | 0) * TW + ((x + q + 2) | 0); if (kk > 0 && kk < n) { const s = suche[kk]; suche[kk] = bal((s & 255) * 0.72, (s >> 8 & 255) * 0.74, (s >> 16 & 255) * 0.82); } } for (let q = 0; q < 6 + v; q++) { const u = -1.57 + (rr() - 0.5) * 2.1, l = v * (0.7 + rr() * 0.7), sv = 0.7 + rr() * 0.6; for (let e = 0; e < l; e++) bod(x + Math.cos(u) * e * (0.6 + e / l * 0.6), y + Math.sin(u) * e, 118 * sv + e * 4, 150 * sv + e * 3, 66 * sv); } };
  for (let q = 0; q < 70; q++) { const x = rr() * TW, y = O + (Math.pow(rr(), 1.7) * 3 - 0.3) * PPM; trs(x, y, 4 + rr() * 4 | 0); }
  for (let q = 0; q < 9; q++) {   // plazivá povijnice
    let x = rr() * TW, y = O + rr() * 6, u = 1.2 + rr() * 0.8; const L0 = 40 + rr() * 46;
    for (let e = 0; e < L0; e++) { x += Math.cos(u); y += Math.sin(u) * 0.8; u += (rr() - 0.5) * 0.5; u = clamp(u, 0.1, 3); bod(x, y, 110, 120, 60); if (e % 5 === 2) { const s = rr() < 0.5 ? -1 : 1, lx = x - Math.sin(u) * s * 3, ly = y + Math.cos(u) * s * 3; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) bod(lx + a, ly + b, 74 + (a < 1 && b < 1 ? 36 : 0), 136 + (a < 1 && b < 1 ? 34 : 0), 64); bod(lx + 2, ly + 1, 60, 66, 60); } if (e % 17 === 9) { for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) bod(x + a, y - 3 + b, a || b ? 214 : 255, a || b ? 110 : 236, a || b ? 206 : 190); } }
  }
  const kere = []; for (let q = 0; q < 420; q++) { const v = Math.pow(rr(), 0.8); kere.push([rr() * TW, (v * 6.6 - 0.6) * PPM + (rr() - 0.5) * 6, 8 + rr() * 11, rr()]); } kere.sort((a, b) => a[1] - b[1]);
  for (let i = 0; i < TW; i++) for (let j = 0, m = O - 16 + 10 * sum(i / 26, 41); j < m; j++) { const v = 0.8 + 0.5 * h2(i >> 1, j >> 1); bod(i, j, 26 * v, 54 * v, 38 * v); }
  for (const [kx, ky, kr, kb] of kere) {
    if (ky > O + 4 + 8 * sum(kx / 60, 7)) continue;
    for (let j = -kr; j <= kr + 3; j++) for (let i = -kr - 2; i <= kr + 2; i++) {
      const d = Math.hypot(i / kr, j / (kr * 0.82)) + (h2(i + kx | 0, j + ky | 0) - 0.5) * 0.18, x = kx + i | 0, y = ky + j | 0;
      if (d > 1) { if (d < 1.28 && j > 0 && y > O - 10 && x >= 0 && x < TW && y >= 0) { const kk = y * TW + x, s = suche[kk]; suche[kk] = bal((s & 255) * 0.86, (s >> 8 & 255) * 0.87, (s >> 16 & 255) * 0.93); } continue; }
      const b = bunky((x + 0.5) / 3.4, (y + 0.5) / 3), sv = clamp(0.98 - (i + j * 1.35) / kr * 0.4 - b * 0.62, 0.2, 1.4), t = kb < 0.3 ? [70, 128, 74] : kb < 0.75 ? [92, 150, 66] : [128, 164, 72]; bod(x, y, t[0] * sv + 6, t[1] * sv + 8, t[2] * sv + 12);
    }
    if (kb > 0.8) for (let q = 0; q < 3; q++) { const x = kx + (rr() - 0.5) * kr, y = ky + (rr() - 0.5) * kr; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) bod(x + a, y + b, a || b ? 238 : 255, a || b ? 74 : 226, a || b ? 92 : 120); }
  }
  // drobné kamínky a větvičky na suchém písku
  for (let q = 0; q < 90; q++) { const x = rr() * TW | 0, y = O + rr() * V * PPM | 0, k = y * TW + x; if (typ[k] || z[k] < -0.2) continue; const s = 0.55 + rr() * 0.6; bod(x, y, 170 * s, 160 * s, 150 * s); bod(x + 1, y, 130 * s, 122 * s, 120 * s); bod(x, y + 1, 90, 78, 70); bod(x + 1, y + 1, 90, 78, 70); }
  T.palmy = palmy(p); return T;
}

/* ---------- palmy: koruna shora, 8 poloh ve větru ---------- */
function cara(d, N, x0, y0, x1, y1, r, g, b) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); if (x < 0 || y < 0 || x >= N || y >= N) continue; const o = (y * N + x) * 4; d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255; } }
function koruna(R, rot, f, sem) {
  const N = Math.round(R * 2.36) + 6, cv = platno(N), c = cv.getContext('2d'), id = c.createImageData(N, N), d = id.data, m = N / 2, listu = 11, fr = f / 8 * 6.283;
  for (let v = 0; v < 2; v++) for (let k = v; k < listu; k += 2) {
    const u0 = rot + (k + 0.35 * (h2(k, sem + 2) - 0.5)) / listu * 6.283 + Math.sin(fr + k * 0.9) * 0.05, L = R * (0.8 + 0.2 * h2(k, sem)) * (v ? 1 : 0.93), ohyb = (h2(sem, k) - 0.5) * 0.9 + Math.sin(fr + k) * 0.07, tn = v ? 1 : 0.76;
    let px = m, py = m; const kroku = Math.round(L);
    for (let e = 1; e <= kroku; e++) {
      const q = e / kroku, u = u0 + ohyb * q * q, x = m + Math.cos(u) * L * q, y = m + Math.sin(u) * L * q + q * q * R * 0.07, dl = L * 0.27 * Math.pow(Math.sin(Math.PI * Math.min(1, q * 0.84 + 0.12)), 0.7) * (0.86 + 0.28 * h2(e, k));
      if (q > 0.12 && e % 3) for (const s of [-1, 1]) {
        const w = u + s * (1.02 - 0.5 * q) + Math.sin(fr + e * 0.5 + k) * 0.05, sv = tn * (0.86 + (-Math.cos(w) * 0.5 - Math.sin(w) * 0.62) * 0.34 + (e % 3 === 1 ? 0.12 : -0.1)), ex = x + Math.cos(w) * dl, ey = y + Math.sin(w) * dl + dl * 0.14;
        cara(d, N, x, y, ex, ey, 74 * sv + 22 * q, 152 * sv + 14 * q, 60 * sv + 6);
        if (e % 3 === 1) cara(d, N, x + (ex - x) * 0.7, y + (ey - y) * 0.7, ex, ey, 126 * tn + 20 * q, 184 * tn, 78 * tn);
      }
      cara(d, N, px, py, x, y, 188 * tn, 196 * tn, 108 * tn); px = x; py = y;
    }
  }
  for (const [a, b] of [[-2, 1], [2, 0], [0, -2], [1, 3]]) for (let y = -2; y < 3; y++) for (let x = -2; x < 3; x++) if (x * x + y * y < 6) { const o = ((Math.round(m) + b + y) * N + Math.round(m) + a + x) * 4, s = x + y < -1 ? 1.35 : x + y > 1 ? 0.65 : 1; d[o] = 142 * s; d[o + 1] = 94 * s; d[o + 2] = 44 * s; d[o + 3] = 255; }
  c.putImageData(id, 0, 0); return cv;
}
function palmy(p) {
  return p.palmy.map((q, i) => { const R = Math.round(q.vel * PPM * 0.98), u = 1.57 + Math.sin(q.rot) * 0.75, d = 20 + q.vel * 7; return { x: q.x * PPM, y: (q.y + NAD) * PPM - 8, kx: q.x * PPM + Math.cos(u) * d, ky: (q.y + NAD) * PPM - 8 + Math.sin(u) * d * 0.8, R, rot: q.rot, sem: i + 3, snimky: [], stiny: [], faze: q.rot }; });
}
function snimekPalmy(q, f) { if (!q.snimky[f]) { q.snimky[f] = koruna(q.R, q.rot, f, q.sem); q.stiny[f] = K.silueta(q.snimky[f], '#1c2450'); } return q.snimky[f]; }

/* ---------- barvy dne ---------- */
const DOBY = [   // hodina, násobek světla, barva nebe v odlesku, podíl nebe ve vodě, síla stínu
  [0, 0.25, 0.32, 0.55, 52, 78, 136, 0.3, 0.2], [5.1, 0.27, 0.33, 0.56, 62, 84, 140, 0.3, 0.12], [5.9, 0.66, 0.54, 0.68, 236, 150, 160, 0.4, 0.08], [6.7, 1, 0.87, 0.8, 255, 206, 168, 0.34, 0.34], [8.4, 1, 0.965, 0.9, 214, 234, 240, 0.14, 0.4],
  [12, 1, 1, 1, 208, 236, 246, 0.1, 0.42], [16, 1, 0.97, 0.9, 222, 234, 232, 0.12, 0.42], [17.7, 1, 0.83, 0.62, 255, 190, 116, 0.32, 0.36], [18.6, 0.92, 0.62, 0.56, 255, 134, 96, 0.46, 0.22], [19.4, 0.64, 0.5, 0.66, 204, 112, 142, 0.44, 0.08], [20.5, 0.27, 0.33, 0.56, 62, 84, 140, 0.32, 0.14], [24, 0.25, 0.32, 0.55, 52, 78, 136, 0.3, 0.2]];
function doba(hod) { hod = ((hod % 24) + 24) % 24; let i = 1; while (DOBY[i][0] < hod) i++; const a = DOBY[i - 1], b = DOBY[i], t = ss(a[0], b[0], hod), v = q => mix(a[q], b[q], t); return { r: v(1), g: v(2), b: v(3), nebe: [v(4), v(5), v(6)], odraz: v(7), stin: v(8), noc: hod < 5.4 || hod > 19.7 ? 1 : hod < 6.2 ? ss(6.2, 5.4, hod) : hod > 18.9 ? ss(18.9, 19.7, hod) : 0 }; }

function vytvor(L) {
  let T = null, lw = 0, lh = 0, ctx = null, id = null, buf = null, x0 = 0, y0 = 0, pamPl = null;
  const VR = new Float32Array(256), VG = new Float32Array(256), VB = new Float32Array(256), VA = new Float32Array(256), FAZ = new Int16Array(256), LAM = new Float32Array(256), HRB = new Int16Array(256), STOPA = new Float32Array(256), VYB = new Float32Array(256);
  let jx = new Float32Array(0), am = new Float32Array(0), lev = new Float32Array(0), film = new Float32Array(0), pas = new Float32Array(0), filmX0 = 0, dob = null, dobKlic = '', trp = new Int16Array(4000), nTrp = 0, svit = new Int16Array(4000), nSvit = 0, hladinaZ = 0;
  for (let i = 0; i < 256; i++) {
    const d = i / 128; FAZ[i] = Math.sqrt(d) * 256 * 2.7; LAM[i] = ss(0.62, 0.32, d) * ss(0.015, 0.05, d); VYB[i] = 0.3 + 0.7 * ss(1.7, 0.4, d);
    HRB[i] = i < 10 ? 46 - i * 2 : i < 60 ? 26 * (1 - (i - 10) / 50) : i > 236 ? -(i - 236) * 1.5 : 0; STOPA[i] = i < 12 ? 1 : i < 150 ? 0.86 * (1 - (i - 12) / 138) : i > 250 ? 0.7 : 0;
  }
  const VLNA = 7.2;   // s mezi vlnami
  const vyplaz = f => f < 0.2 ? ss(0, 0.2, f) : f < 0.82 ? 1 - ss(0.24, 0.82, f) : 0;   // rozlití vlny po písku
  function barvaVody(o, tmava) {
    for (let i = 0; i < 256; i++) {
      const d = i / 128, a = ss(0, 0.42, d), b = ss(0.35, 1.25, d), c = ss(1.1, 2, d); let r = mix(mix(mix(126, 50, a), 16, b), 8, c), g = mix(mix(mix(228, 198, a), 138, b), 90, c), bl = mix(mix(mix(220, 210, a), 184, b), 148, c);
      if (tmava) { r *= 0.8; g *= 0.86; bl *= 0.92; }
      const od = o.odraz * (0.35 + 0.65 * b); VR[i] = mix(r, o.nebe[0], od); VG[i] = mix(g, o.nebe[1], od); VB[i] = mix(bl, o.nebe[2], od); VA[i] = clamp(0.2 + 0.28 * ss(0, 0.2, d) + 0.46 * ss(0.1, 0.9, d), 0, 0.91);
    }
  }
  function velikost(cv, w, h) {
    lw = w; lh = h; cv.width = w; cv.height = h; ctx = cv.getContext('2d', { alpha: false, willReadFrequently: true }); id = ctx.createImageData(w, h); buf = new Uint32Array(id.data.buffer);
    jx = new Float32Array(w); am = new Float32Array(w); lev = new Float32Array(w); film = new Float32Array(w).fill(-9); pas = new Float32Array(w);
    svC = platno(w, h); svX = svC.getContext('2d', { alpha: false, willReadFrequently: true });
  }
  let svC = null, svX = null;
  function nastav(pl) { if (pamPl !== pl) { T = podlaha(L, pl); pamPl = pl; zivotNastav(pl); film.fill(-9); } else T.ryti.fill(0); }

  /* ---------- voda a písek ---------- */
  function kresliPodlahu(s) {
    const t = s.t, TW = T.TW, z = T.z, typ = T.typ, tuna = T.tuna, suche = T.suche, mokre = T.mokre, louze = T.louze, ryti = T.ryti, lvl = s.lvl, mokro = s.mokro, tv = t / VLNA * 256, dt = s.dt;
    const klic = s.hod.toFixed(1) + s.poc + pamPl.id; if (klic !== dobKlic) { dobKlic = klic; dob = doba(s.hod); if (s.poc === 'dest' || s.poc === 'bourka') { const q = s.poc === 'dest' ? 0.16 : 0.1; dob.r *= 1 - q; dob.g *= 1 - q * 0.8; dob.b *= 1 - q * 0.4; dob.stin *= 0.45; dob.nebe = dob.nebe.map((v, i) => mix(v, [176, 186, 198][i] * (dob.noc ? 0.4 : 1), 0.6)); } barvaVody(dob, T.tmava); }
    // film se posouvá s kamerou
    if (x0 !== filmX0) { const p = x0 - filmX0; if (Math.abs(p) >= lw) film.fill(-9); else if (p > 0) { film.copyWithin(0, p); film.fill(film[lw - p - 1], lw - p); } else { film.copyWithin(-p, 0); film.fill(film[-p], 0, -p); } filmX0 = x0; }
    const vitr = s.poc === 'vitr' ? 1.35 : s.poc === 'bourka' ? 1.2 : 1, tx1 = t * 0.05, sl = s.poc === 'dest' || s.poc === 'bourka' ? 0.25 : 1, stred = lw * (0.5 + 0.28 * clamp((s.hod - 12) / 7, -1, 1));
    let strop = -9; hladinaZ = lvl;
    for (let i = 0; i < lw; i++) {
      const x = (x0 + i) / PPM; jx[i] = (sum(x * 0.16 + tx1, 4) - 0.5) * 210 + (sum(x * 0.7 - tx1, 12) - 0.5) * 46; am[i] = clamp(0.25 + 1.2 * sum(x * 0.22 - tx1 * 1.6, 20 + Math.floor((tv + jx[i]) / 256) * 3.7), 0.2, 1.15) * vitr;
      const f = (((tv + jx[i]) % 256 + 256) % 256) / 256; lev[i] = lvl + (0.04 + 0.085 * am[i]) * vyplaz(f) - 0.012;
      if (lev[i] > film[i]) film[i] = lev[i]; else film[i] = Math.max(lev[i], film[i] - dt * (0.012 + 0.03 * f)); if (film[i] > strop) strop = film[i];
      const g = (i - stred) / (lw * 0.2); pas[i] = (1.2 + 13 * Math.exp(-g * g)) * sl * (dob.noc ? 0.25 + 0.8 * s.mesic : 1);
    }
    const suchoOd = Math.max(mokro + 0.09, strop + 0.02), it = tv | 0, mig = (t * 46) | 0, k1x = (t * 5.5) | 0, k1y = (t * 3.1) | 0, k2x = (t * 4.3) | 0, pp = (t * 2.2) | 0, N0 = dob.nebe[0], N1 = dob.nebe[1], N2 = dob.nebe[2], svLes = dob.noc ? 0.55 : 1; nTrp = 0; nSvit = 0; const svetelk = s.svetelkuje;
    for (let py = 0; py < lh; py++) {
      const ty = y0 + py, R0 = ty * TW + x0; let p = py * lw; const by = (py + y0 & 3) * 4, d1 = ((ty + k1y) & 127) << 7, d2 = ((ty * 2 - k1y & 127)) << 7, dp = ((ty - pp) & 127) << 7, dt3 = (ty & 127) << 7;
      for (let px = 0; px < lw; px++, p++) {
        const k = R0 + px, h = z[k], tp = typ[k], m = ryti[k];
        if (h > suchoOd && tp !== 2) {   // suchý písek: rovnou hotová barva
          if (m === 0) { const m2 = ryti[k + TW]; if (m2 === 0) { buf[p] = suche[k]; continue; } const c = suche[k], q = 1 + m2 * 0.0009; buf[p] = (255 << 24 | Math.min(255, (c >> 16 & 255) * q) << 16 | Math.min(255, (c >> 8 & 255) * q) << 8 | Math.min(255, (c & 255) * q)); continue; }
          const c = suche[k], q = 1 - m * 0.0013; buf[p] = (255 << 24 | (c >> 16 & 255) * (q + 0.02) << 16 | (c >> 8 & 255) * q << 8 | (c & 255) * q); continue;
        }
        const bb = BAYER[by + (px + x0 & 3)], tx = x0 + px; let d = lev[px] - h, bazen = false; if (tp === 2 && tuna[k] > lev[px]) { d = tuna[k] - h; bazen = true; }
        const vlh = tp === 2 ? 2 : (mokro - h) / 0.13 + 0.5, c = mokre[k]; let r = c & 255, g = c >> 8 & 255, b = c >> 16 & 255;
        if (d <= 0 && vlh < 1) { let q = Math.floor(vlh * 6 + bb * 0.9 + 0.5) / 6; q = q < 0 ? 0 : q > 1 ? 1 : q; const e = suche[k]; r += ((e & 255) - r) * (1 - q); g += ((e >> 8 & 255) - g) * (1 - q); b += ((e >> 16 & 255) - b) * (1 - q); }
        if (d > 0) {
          if (m) ryti[k] = m > 7 ? m - 7 : 0;
          let di = (d * 128 + bb * 5) | 0; di = di < 0 ? 0 : di > 255 ? 255 : di; const a = bazen ? VA[di] * 0.7 : VA[di];
          // kaustiky na mělkém dně
          const ka = KAUST[d1 | (tx + k1x & 127)], kb = KAUST[d2 | (tx * 2 - k2x & 127)], ks = (ka < kb ? ka : kb) * (1 - a) * (d > 0.05 ? 0.62 : 0.2);
          r += ks; g += ks; b += ks * 0.8; r += (VR[di] - r) * a; g += (VG[di] - g) * a; b += (VB[di] - b) * a;
          if (bazen) { if ((TRPYT[dt3 | (tx & 127)] + (mig >> 1) & 255) < 3) { r = r * 0.3 + 178; g = g * 0.3 + 178; b = b * 0.3 + 178; } }
          else {
            const f = it + FAZ[di] + (jx[px] | 0) & 255, sA = am[px], hr = HRB[f] * sA * VYB[di]; r += hr * 0.9; g += hr; b += hr * 0.95;
            let pe = LAM[di] * STOPA[f] * (sA > 0.42 ? sA : sA * 0.3); if (d < 0.05) { const e = 1 - d / 0.05; if (e * 0.94 > pe && d < 0.018 + 0.03 * vyplazRychle(px)) pe = e * 0.94; }
            if (pe > 0.04) { const q = PENA[dp | (tx + (pp >> 1) & 127)]; if (q > 246 - pe * 200) { const e = q > 272 - pe * 200 ? 0.96 : 0.5; r += (252 - r) * e; g += (253 - g) * e; b += (250 - b) * e; if (svetelk && (q & 3) === 0 && nSvit < 3900) { svit[nSvit++] = px; svit[nSvit++] = py; } } }
            if (di > 8 && (TRPYT[dt3 | (tx + ((ty * 3) & 31) & 127)] + mig & 255) < pas[px] * (f < 60 ? 1.5 : 0.45) && nTrp < 3900) { trp[nTrp++] = px; trp[nTrp++] = py; }
          }
        } else if (tp !== 1) {
          const fd = film[px] - h; let od = 0;
          if (fd > 0) { const e = film[px] - lev[px]; od = e > 0.002 ? 0.46 * fd / e * (e > 0.05 ? 1 : 0.35 + e * 13) : 0; if (fd < 0.011 && PENA[dt3 | (tx & 127)] > 150) { r += (250 - r) * 0.8; g += (250 - g) * 0.8; b += (244 - b) * 0.8; od = 0; } }
          const lo = louze[k]; if (lo && vlh > 1) { const q = lo / 400 * (vlh > 3 ? 1 : (vlh - 1) / 2); if (q > od) od = q; }
          if (od > 0) { od *= svLes; r += (N0 - r) * od; g += (N1 - g) * od; b += (N2 - b) * od; if (od > 0.22 && (TRPYT[dt3 | (tx & 127)] + mig & 255) < pas[px] * 0.22 && nTrp < 3900) { trp[nTrp++] = px; trp[nTrp++] = py; } }
          if (m) { const q = 1 - m * 0.0015; r *= q; g *= q; b *= q + 0.03; } else if (ryti[k + TW]) { r *= 1.1; g *= 1.1; b *= 1.08; }
        }
        buf[p] = 255 << 24 | (b > 255 ? 255 : b) << 16 | (g > 255 ? 255 : g) << 8 | (r > 255 ? 255 : r);
      }
    }
    ctx.putImageData(id, 0, 0);
  }
  function vyplazRychle(px) { const q = lev[px] - film[px]; return q > -0.002 ? 1 : 0; }

  /* ---------- kamera ---------- */
  function kamera(kx, ky) {
    const vw = lw / PPM, vh = lh / PPM; const cx = clamp(kx, vw / 2, Math.max(vw / 2, L.W - vw / 2)), cy = clamp(ky, vh / 2 - NAD + 0.5, Math.max(vh / 2 - NAD + 0.5, L.V + POD - 0.2 - vh / 2));
    x0 = clamp(Math.round((cx - vw / 2) * PPM), 0, Math.max(0, L.W * PPM - lw)); y0 = clamp(Math.round((cy + NAD - vh / 2) * PPM), 0, Math.max(0, T.TH - 2 - lh));
  }
  const sx = x => x * PPM - x0, sy = y => (y + NAD) * PPM - y0;
  const svet = (px, py) => ({ x: (px + x0) / PPM, y: (py + y0) / PPM - NAD });
  function slunce(hod) { const n = hod < 6 || hod > 19 ? (((hod + 12) % 24) - 12.4) / 7 : (hod - 12.4) / 6.4, q = clamp(n, -1, 1); return [q * (0.3 + 1.1 * q * q), 0.3 + 0.25 * Math.abs(q)]; }

  /* ---------- otisky: stopy a kresba klacíkem ---------- */
  function otisk(x, y, r, sila) { const cx = x * PPM, cy = (y + NAD) * PPM; for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) { if (i < 0 || j < 0 || i >= T.TW || j >= T.TH) continue; const k = j * T.TW + i; if (T.typ[k]) continue; const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy); if (d <= r && T.ryti[k] < sila) T.ryti[k] = sila; } }
  function ryj(xa, ya, xb, yb) { const n = Math.max(1, Math.ceil(Math.hypot(xb - xa, yb - ya) * PPM)); for (let i = 0; i <= n; i++) otisk(xa + (xb - xa) * i / n, ya + (yb - ya) * i / n, 1.25, 250); }

  /* ---------- obyvatelé: jespáci, krabi duchové, rackové, želva, rybky ---------- */
  let ptaci = [], krabi = [], letci = [], ryby = [], zelva = null, hejno = { x: 20, let: 0, cil: 20 }, dalsiRacek = 6;
  function zivotNastav(pl) {
    const r = L.rng(pl.seed ^ 0x77aa); hejno = { x: 10 + r() * 44, smer: r() < 0.5 ? -1 : 1, let: 0, klid: 4 }; ptaci = []; for (let i = 0; i < 7; i++) ptaci.push({ x: hejno.x + (r() - 0.5) * 4, iy: 0, y: 20, dx: (r() - 0.5) * 5, f: r() * 6, u: 0, zpozd: r() * 0.35, zob: 0 });
    krabi = []; for (let i = 0, p = 0; i < 6 && p < 400; p++) { const x = 3 + r() * (L.W - 6), y = 1.5 + r() * 16, h = L.vyska(pl, x, y); if (h < 0.95 || h > 1.75 || L.typBodu(pl, x, y) || krabi.some(q => Math.hypot(q.nx - x, q.ny - y) < 5)) continue; krabi.push({ nx: x, ny: y, x, y, cx: x, cy: y, venku: false, t: 2 + r() * 6, f: 0, smer: 1 }); i++; }
    letci = []; ryby = []; const rx = 8 + r() * 48; for (let i = 0; i < 16; i++) ryby.push({ x: rx + r() * 2, y: 0, ox: (r() - 0.5) * 3.4, oy: (r() - 0.5) * 1.8, f: r() * 6 }); ryby.x = rx; ryby.d = 0.75;
    zelva = { x: -4 + r() * 70, y: L.V + 1 + r() * 4, u: 0, f: 0, t: 0 }; dalsiRacek = 5;
  }
  function brehY(x, hl, od) { const i = clamp(Math.round(x * PPM), 0, T.TW - 1); let j = clamp(Math.round((od + NAD) * PPM), NAD * PPM, T.TH - 2); while (j > NAD * PPM && T.z[j * T.TW + i] <= hl) j--; while (j < T.TH - 2 && T.z[j * T.TW + i] > hl) j++; return j / PPM - NAD; }
  function zivotKrok(dt, s) {
    const hx = s.hrac.x, hy = s.hrac.y, noc = dob ? dob.noc : 0;
    // jespáci cupitají za vodou a utíkají před ní
    const h = hejno; if (h.let > 0) { h.let -= dt; h.x += h.smer * dt * 6; if (h.x < 5 || h.x > L.W - 5) h.smer = h.x < 5 ? 1 : -1; } else { h.klid -= dt; h.x += h.smer * dt * 0.35; if (h.klid < 0) { h.klid = 5 + Math.random() * 9; h.smer = h.x < 8 ? 1 : h.x > L.W - 8 ? -1 : Math.random() < 0.5 ? -1 : 1; } }
    let plasi = false;
    for (const p of ptaci) {
      const i = clamp(Math.round(p.x * PPM) - x0, 0, lw - 1), f = (((s.t + p.zpozd) / VLNA * 256 + (jx[i] || 0)) % 256 + 256) % 256 / 256, hl = hladinaZ + (0.04 + 0.085 * (am[i] || 0.6)) * vyplaz(f), cy = brehY(p.x, hl, p.y) - 0.35 - 0.5 * h2(p.f * 100 | 0, 1), cx = h.x + p.dx;
      const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy); let v = h.let > 0 ? 9 : d > 0.25 ? Math.min(3.4, d * 4) : 0; p.jde = v > 0.2; if (p.jde) { const w = Math.min(1, v * dt / (d + 1e-6)); p.x += dx * w; p.y += dy * w; p.u = Math.atan2(dy, dx); p.f += dt * 18; if (h.let <= 0 && Math.random() < dt * 9) otisk(p.x, p.y, 0.55, 110); } else { p.zob -= dt; if (p.zob < -1.2) p.zob = 0.25 + Math.random() * 0.4; }
      p.vys = h.let > 0 ? Math.min(1, h.let, 5 - h.let) : 0; if (h.let <= 0 && Math.hypot(p.x - hx, p.y - hy) < 2.6) plasi = true;
    }
    if (plasi) { h.let = 4.6; h.smer = h.x > hx ? 1 : -1; if (h.x < 14) h.smer = 1; if (h.x > L.W - 14) h.smer = -1; if (s.vzletli) s.vzletli(); }
    for (const k of krabi) {
      const dh = Math.hypot(k.x - hx, k.y - hy); k.t -= dt;
      if (k.venku) { if (dh < 3.4) { k.cx = k.nx; k.cy = k.ny; k.uprk = true; } const dx = k.cx - k.x, dy = k.cy - k.y, d = Math.hypot(dx, dy); if (d > 0.06) { const v = Math.min(d, (k.uprk ? 5 : 1.6) * dt) / d; k.x += dx * v; k.y += dy * v; k.f += dt * (k.uprk ? 30 : 14); if (dx) k.smer = Math.atan2(dy, dx); if (Math.random() < dt * 8) otisk(k.x, k.y + 0.25 * (Math.random() < 0.5 ? 1 : -1), 0.5, 80); } else if (k.uprk || k.domu) { k.venku = false; k.uprk = k.domu = false; k.t = (noc ? 3 : 7) + Math.random() * 8; } else if (k.t < 0) { k.t = 1 + Math.random() * 3; if (Math.random() < 0.22) { k.cx = k.nx; k.cy = k.ny; k.domu = true; } else { k.cx = clamp(k.nx + (Math.random() - 0.5) * 5, 1, L.W - 1); k.cy = clamp(k.ny + (Math.random() - 0.5) * 2.4, 1, 22); } } }
      else if (k.t < 0 && dh > 5) { k.venku = true; k.x = k.nx; k.y = k.ny; k.cx = k.nx; k.cy = k.ny - 0.4; k.t = 1.5; }
    }
    if (!noc) { dalsiRacek -= dt; if (dalsiRacek < 0) { dalsiRacek = 14 + Math.random() * 22; const l = Math.random() < 0.5; letci.push({ x: l ? -3 : L.W + 3, y: 2 + Math.random() * 30, u: (l ? 0 : Math.PI) + (Math.random() - 0.5) * 0.7, v: 5 + Math.random() * 2, f: 0, vys: 2.4 + Math.random() * 1.6 }); if (s.racek) s.racek(); } }
    for (const l of letci) { l.x += Math.cos(l.u) * l.v * dt; l.y += Math.sin(l.u) * l.v * dt; l.u += Math.sin(s.t * 0.4 + l.v) * dt * 0.12; l.f += dt * 3; } if (letci.length && (letci[0].x < -5 || letci[0].x > L.W + 5)) letci.shift();
    const hl = s.lvl; ryby.x += Math.sin(s.t * 0.11) * dt * 0.5; for (const r of ryby) { const cx = ryby.x + r.ox + Math.sin(s.t * 0.5 + r.f) * 0.5, cy = brehY(clamp(ryby.x, 1, L.W - 1), hl - ryby.d, r.y || 20) + r.oy + Math.cos(s.t * 0.43 + r.f) * 0.4, dx = cx - r.x, dy = cy - r.y, lek = Math.hypot(r.x - hx, r.y - hy) < 2 ? 3 : 1; r.x += dx * dt * 0.8 * lek; r.y += dy * dt * 0.8 * lek; if (Math.hypot(dx, dy) > 0.1) r.u = Math.atan2(dy, dx); }
    if (zelva) { zelva.u += Math.sin(s.t * 0.13) * dt * 0.12; zelva.x += Math.cos(zelva.u) * dt * 0.7; zelva.y += Math.sin(zelva.u) * dt * 0.3; zelva.f += dt * 2.2; if (zelva.x > L.W + 6) zelva.x = -5; zelva.y = clamp(zelva.y, L.V + 0.5, L.V + POD - 1.5); }
  }
  const natoc = u => Math.round((u + Math.PI / 2) / 6.2832 * 16 + 32) & 15;   // kresby míří hlavou nahoru
  function kresliSprit(cv, x, y, a) { const X = Math.round(sx(x) - cv.width / 2), Y = Math.round(sy(y) - cv.height / 2); if (X > lw || Y > lh || X < -cv.width || Y < -cv.height) return false; if (a !== undefined && a < 1) { ctx.globalAlpha = a; ctx.drawImage(cv, X, Y); ctx.globalAlpha = 1; } else ctx.drawImage(cv, X, Y); return true; }
  const stinP = new Map(); function stinSpritu(cv) { let s = stinP.get(cv); if (!s) { s = K.silueta(cv, '#141c40'); stinP.set(cv, s); } return s; }
  function podVodou(s) {   // pod hladinou: želva a rybky
    ctx.fillStyle = 'rgba(10,50,70,.5)'; for (const r of ryby) { const X = Math.round(sx(r.x)), Y = Math.round(sy(r.y)), c = Math.cos(r.u || 0); if (L.hloubka(pamPl, r.x, Math.min(L.V, r.y), s.lvl) > 0.2) ctx.fillRect(X, Y, Math.abs(c) > 0.6 ? 3 : 1, Math.abs(c) > 0.6 ? 1 : 3); }
    if (zelva) kresliSprit(K.zvire('zelvicka', 22, Math.floor(zelva.f * 1.3) & 7, natoc(zelva.u)), zelva.x, zelva.y, 0.42 + 0.2 * Math.sin(s.t * 0.25));
  }
  function naPisku(s) {
    const st = dob.stin, S = slunce(s.hod);
    for (const k of krabi) { const X = Math.round(sx(k.nx)), Y = Math.round(sy(k.ny)); if (X < -20 || Y < -20 || X > lw + 20 || Y > lh + 20) continue; ctx.fillStyle = 'rgba(255,248,220,.35)'; ctx.fillRect(X - 3, Y + 2, 6, 1); ctx.fillStyle = 'rgba(40,28,30,.85)'; ctx.fillRect(X - 1, Y - 1, 3, 2); ctx.fillRect(X - 2, Y, 5, 1); if (k.venku) { const cv = K.zvire('duch', 12, Math.floor(k.f) & 7, 0); kresliSprit(stinSpritu(cv), k.x + 0.08, k.y + 0.1, st); kresliSprit(cv, k.x, k.y); } }
    for (const p of ptaci) { const o = natoc(p.u); if (p.vys > 0) { const cv = K.zvire('jespak_let', 15, Math.floor(s.t * 22 + p.f) & 7, o); kresliSprit(stinSpritu(cv), p.x + S[0] * p.vys * 1.6, p.y + p.vys * 1.2, st * 0.8); kresliSprit(cv, p.x, p.y - p.vys * 0.8); } else { const cv = K.zvire('jespak', 14, p.jde ? Math.floor(p.f) & 7 : p.zob > 0 ? (Math.floor(s.t * 8) & 1) : 0, o); kresliSprit(stinSpritu(cv), p.x + 0.08, p.y + 0.12, st); kresliSprit(cv, p.x, p.y); } }
  }
  function nadPiskem(s) {   // koruny palem a rackové
    const S = slunce(s.hod), rych = s.poc === 'vitr' || s.poc === 'bourka' ? 5.2 : 2.6;
    for (const q of T.palmy) {
      const X = q.kx - x0, Y = q.ky - y0; if (X < -q.R * 3 || X > lw + q.R * 3 || Y > lh + q.R * 2) continue;
      const bx = q.x - x0, by = q.y - y0, mx = (bx * 0.62 + X * 0.38) + (X > bx ? -4 : 4), my = by * 0.4 + Y * 0.6; const dx = X - s.hx, dy = Y - s.hy, blizko = Math.hypot(dx, dy) < q.R + 6 || Math.hypot(bx - s.hx, by - s.hy) < 18; q.pruh = mix(q.pruh === undefined ? 1 : q.pruh, blizko ? 0.35 : 1, 0.12); ctx.globalAlpha = q.pruh; ctx.lineCap = 'round';
      for (const [w, b, o] of [[6, '#4a3222', 0], [4, '#8a6844', -1], [2, '#b8946a', -1]]) { ctx.strokeStyle = b; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(bx + o, by); ctx.quadraticCurveTo(mx + o, my, X + o, Y); ctx.stroke(); }
      ctx.fillStyle = 'rgba(60,38,24,.55)'; for (let e = 1; e < 9; e++) { const u = e / 9, a = (1 - u) * (1 - u), b = 2 * u * (1 - u); ctx.fillRect(Math.round(a * bx + b * mx + u * u * X) - 2, Math.round(a * by + b * my + u * u * Y), 5, 1); }
      const cv = snimekPalmy(q, POMALU ? 0 : Math.floor(s.t * rych + q.faze) & 7); ctx.drawImage(cv, Math.round(X - cv.width / 2), Math.round(Y - cv.height / 2)); ctx.globalAlpha = 1;
    }
    for (const l of letci) { const cv = K.zvire('racek', 30, Math.floor(l.f) & 7, natoc(l.u)); kresliSprit(stinSpritu(cv), l.x + S[0] * l.vys, l.y + l.vys * 1.1, dob.stin * 0.7); kresliSprit(cv, l.x, l.y - l.vys * 0.6); }
  }
  function stinyPalem(s) {
    const S = slunce(s.hod); ctx.globalAlpha = dob.stin; for (const q of T.palmy) { const f = POMALU ? 0 : Math.floor(s.t * (s.poc === 'vitr' || s.poc === 'bourka' ? 5.2 : 2.6) + q.faze) & 7; snimekPalmy(q, f); const cv = q.stiny[f], X = Math.round(q.kx - x0 + S[0] * 46 - cv.width / 2), Y = Math.round(q.ky - y0 + S[1] * 52 - cv.height / 2); if (X > lw || X < -cv.width || Y > lh) continue; ctx.drawImage(cv, X, Y); } ctx.globalAlpha = 1;
  }

  /* ---------- světlo ---------- */
  let mrak = null, lampaP = null;
  function mraky() { mrak = platno(256); const c = mrak.getContext('2d'), i = c.createImageData(256, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const w = (a, b) => { const u = a / 256, v = b / 256; return fbm(u * 5 + 3, v * 5) * (1 - u) * (1 - v) + fbm(u * 5 - 2, v * 5) * u * (1 - v) + fbm(u * 5 + 3, v * 5 - 5) * (1 - u) * v + fbm(u * 5 - 2, v * 5 - 5) * u * v; }, h = ss(0.5, 0.62, w(x, y) + BAYER[(y & 3) * 4 + (x & 3)] * 0.035); i.data[(y * 256 + x) * 4 + 3] = 255 * h; i.data[(y * 256 + x) * 4 + 2] = 40; } c.putImageData(i, 0, 0); }
  function lampa() { const R = 7 * PPM; lampaP = platno(R * 2); const c = lampaP.getContext('2d'), i = c.createImageData(R * 2, R * 2); for (let y = 0; y < R * 2; y++) for (let x = 0; x < R * 2; x++) { const q = Math.hypot(x - R, (y - R) * 1.1) / R, v = Math.max(0, Math.floor((Math.pow(Math.max(0, 1 - q), 1.25) + BAYER[(y & 3) * 4 + (x & 3)] * 0.06) * 12) / 12), o = (y * R * 2 + x) * 4; i.data[o] = 255 * v; i.data[o + 1] = 206 * v; i.data[o + 2] = 128 * v; i.data[o + 3] = 255; } c.putImageData(i, 0, 0); }
  function osvetli(s) {
    const m = dob.noc * s.mesic, r = dob.r + m * 0.13, g = dob.g + m * 0.16, b = dob.b + m * 0.18, oblaka = s.poc === 'polojasno' || s.poc === 'vitr';
    const barva = 'rgb(' + (r * 255 | 0) + ',' + (g * 255 | 0) + ',' + Math.min(255, b * 255 | 0) + ')';
    if (dob.noc < 0.05 && !oblaka) { if (r < 0.995 || g < 0.995 || b < 0.995) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = barva; ctx.fillRect(0, 0, lw, lh); ctx.globalCompositeOperation = 'source-over'; } }
    else {
      svX.globalCompositeOperation = 'source-over'; svX.globalAlpha = 1; svX.fillStyle = barva; svX.fillRect(0, 0, lw, lh);
      if (oblaka) { if (!mrak) mraky(); svX.globalAlpha = 0.17; const mx = ((s.t * 5 - x0) % 512 + 512) % 512, my = ((s.t * 1.4 - y0) % 512 + 512) % 512; svX.imageSmoothingEnabled = false; for (let y = my - 512; y < lh; y += 512) for (let x = mx - 512; x < lw; x += 512) svX.drawImage(mrak, x | 0, y | 0, 512, 512); svX.globalAlpha = 1; }
      if (dob.noc > 0.05) { if (!lampaP) lampa(); svX.globalCompositeOperation = 'lighter'; for (const l of s.svetla) { svX.globalAlpha = dob.noc * l.sila; const v = lampaP.width * l.vel; svX.drawImage(lampaP, Math.round(sx(l.x) - v / 2), Math.round(sy(l.y) - v / 2), v, v); } }
      ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(svC, 0, 0); ctx.globalCompositeOperation = 'source-over';
    }
    // třpyt a světélkování až přes tmu
    const zl = dob.nebe, den = 1 - dob.noc; ctx.fillStyle = dob.noc > 0.5 ? 'rgba(214,228,255,' + (0.35 + 0.5 * s.mesic) + ')' : 'rgba(' + (mix(255, zl[0], 0.3) | 0) + ',' + (mix(255, zl[1], 0.45) | 0) + ',' + (mix(255, zl[2], 0.6) | 0) + ',' + (0.72 * den + 0.2) + ')';
    for (let i = 0; i < nTrp; i += 2) ctx.fillRect(trp[i], trp[i + 1], (trp[i] + trp[i + 1]) % 5 ? 1 : 2, 1);
    if (nSvit) { ctx.fillStyle = 'rgba(70,240,230,.7)'; for (let i = 0; i < nSvit; i += 2) ctx.fillRect(svit[i], svit[i + 1], 1, 1); }
  }
  function dest(s) {
    ctx.fillStyle = 'rgba(226,236,250,.42)'; for (let i = 0; i < 70; i++) { const x = ((i * 97.3 + s.t * 46) % (lw + 8)) | 0, y = ((i * 53.7 + s.t * 210) % (lh + 8)) | 0; ctx.fillRect(x, y, 1, 4); ctx.fillRect(x + 1, y - 3, 1, 3); }
    ctx.strokeStyle = 'rgba(240,248,255,.4)'; ctx.lineWidth = 1; for (let i = 0; i < 26; i++) { const c = Math.floor(s.t * 1.7 + i * 0.37), f = (s.t * 1.7 + i * 0.37) % 1, x = h2(c, i) * lw | 0, y = h2(i, c) * lh | 0, r = 1 + f * 4; ctx.globalAlpha = 1 - f; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, 0, 0, 6.3); ctx.stroke(); } ctx.globalAlpha = 1;
  }
  return {
    PPM, NAD, velikost, nastav, kamera, sx, sy, svet, otisk, ryj, kresliPodlahu, podVodou, stinyPalem, naPisku, nadPiskem, osvetli, dest, zivotKrok, kresliSprit, stinSpritu, natoc, slunce,
    smazKresbu: () => T.ryti.fill(0), vlna: x => { const i = clamp(Math.round(x * PPM) - x0, 0, lw - 1); return lev[i] || hladinaZ; }, brehY,
    get ctx() { return ctx; }, get doba() { return dob; }, get rozmer() { return { lw, lh, x0, y0 }; }, get zivot() { return { ptaci, krabi, letci, hejno }; }, get T() { return T; },
  };
}
window.PlazScena = { vytvor, doba, PPM };
})();
