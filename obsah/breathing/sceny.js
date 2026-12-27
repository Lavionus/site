/* Dechové cvičení – scény na plátně (DECH_SCENY). Každá scéna: priprav(W, H, D) předkreslí nehybné vrstvy,
   kresli(c, s) kreslí snímek; s = {t – klidný čas scény, dt, dech 0–1, pred(s) – dech před s sekundami, cyklus, druh}.
   Obrazy vznikají celé výpočtem, žádné soubory. */
(function () {
'use strict';
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, u) => a + (b - a) * u;
const hl = (a, b, v) => { const u = clamp((v - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
function nahoda(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const platno = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const barva = (a, al) => al === undefined ? `rgb(${a[0] | 0},${a[1] | 0},${a[2] | 0})` : `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`;
const mix = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
/* hladký šum s opakováním po per bodech */
function sumik(seed) {
  const r = nahoda(seed), tab = new Float32Array(4096); for (let i = 0; i < 4096; i++) tab[i] = r();
  const n = (x, y, per) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const m = v => ((v % per) + per) % per, x0 = m(xi), x1 = m(xi + 1), y0 = m(yi) * 57, y1 = m(yi + 1) * 57;
    const a = tab[(x0 + y0) & 4095], b = tab[(x1 + y0) & 4095], c = tab[(x0 + y1) & 4095], d = tab[(x1 + y1) & 4095];
    return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
  };
  const fbm = (x, y, okt, per) => { let v = 0, a = 0.5, z = 0; for (let i = 0; i < okt; i++) { v += a * n(x, y, per); z += a; x *= 2; y *= 2; per *= 2; a *= 0.5; } return v / z; };
  return { n, fbm };
}
/* obrázek po bodech: f(x, y) → [r, g, b, a] zapsané do pole */
function poBodech(w, h, f) {
  const cv = platno(w, h), c = cv.getContext('2d'), im = c.createImageData(cv.width, cv.height), d = im.data, o = [0, 0, 0, 255]; let i = 0;
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) { o[3] = 255; f(x, y, o); d[i++] = o[0]; d[i++] = o[1]; d[i++] = o[2]; d[i++] = o[3]; }
  c.putImageData(im, 0, 0); return cv;
}
/* rozmazání zmenšením a zvětšením – funguje všude, bez filtrů */
function rozmaz(cv, k) {
  let w = cv.width, h = cv.height, z = cv; const kroky = [];
  while (k > 1.5) { w = Math.max(2, w / 2); h = Math.max(2, h / 2); const p = platno(w, h), c = p.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(z, 0, 0, p.width, p.height); kroky.push(p); z = p; k /= 2; }
  for (let i = kroky.length - 2; i >= -1; i--) { const p = i < 0 ? platno(cv.width, cv.height) : platno(kroky[i].width, kroky[i].height), c = p.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(z, 0, 0, p.width, p.height); z = p; }
  return z;
}
function zare(r, b, tvrdost) {
  const p = platno(r * 2, r * 2), c = p.getContext('2d'), g = c.createRadialGradient(r, r, 0, r, r, r), t = tvrdost || 2.2;
  for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, barva(b, Math.pow(1 - i / 12, t).toFixed(4)));
  c.fillStyle = g; c.fillRect(0, 0, r * 2, r * 2); return p;
}
const razitko = (c, sp, x, y, r, a) => { if (a <= 0.003) return; c.globalAlpha = a; c.drawImage(sp, x - r, y - r, r * 2, r * 2); };
const svisly = (c, y0, y1, zast) => { const g = c.createLinearGradient(0, y0, 0, y1); zast.forEach(([u, b]) => g.addColorStop(u, b)); return g; };
/* kreslení 1:1 na celé body displeje – bez grafické karty mnohonásobně rychlejší než zvětšování */
const kop = (c, p, x, y, D, a) => { if (a !== undefined) { if (a <= 0.003) return; c.globalAlpha = a; } c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(p, Math.round(x * D), Math.round(y * D)); c.setTransform(D, 0, 0, D, 0, 0); };
const zareNa = (r, D, b, tv) => { const z = zare(128, b, tv), p = platno(r * 2 * D, r * 2 * D), c = p.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(z, 0, 0, p.width, p.height); return p; };
function vrstva(W, H, D, f) { const p = platno(W * D, H * D), c = p.getContext('2d'); c.scale(D, D); f(c); return p; }

/* ==================================================================
   LEKNÍN – okvětní lístky počítané v prostoru, rozvíjejí se po věncích
   ================================================================== */
const ELEV = 0.64, CE = Math.cos(ELEV), SE = Math.sin(ELEV);
const VENCE = [
  { n: 10, L: 1.10, W: 0.235, zp: 0, otev: 1.50, ohyb: 0.62, r0: 0.10, pos: 0.5 },
  { n: 9, L: 1.04, W: 0.235, zp: 0.12, otev: 1.33, ohyb: 0.66, r0: 0.10, pos: 0.25 },
  { n: 8, L: 0.92, W: 0.215, zp: 0.24, otev: 1.16, ohyb: 0.70, r0: 0.10, pos: 0.5 },
  { n: 7, L: 0.70, W: 0.175, zp: 0.38, otev: 1.08, ohyb: 0.86, r0: 0.09, pos: 0.5 },
];
function platky(seed) {
  const r = nahoda(seed), p = [];
  VENCE.forEach((v, j) => { for (let i = 0; i < v.n; i++) p.push({ v, j, a: (i + v.pos) / v.n * TAU + (r() - 0.5) * 0.12, L: v.L * (0.95 + r() * 0.1), W: v.W * (0.93 + r() * 0.14), tik: (r() - 0.5) * 0.14, fz: r() * TAU, z: 0 }); });
  return p;
}
const NP = 11;
/* o = otevření 0–1, svetlo = síla záře ze středu */
function kvet(c, P, x, y, R, o, t, svetlo, noc) {
  const bod = (X, Y, Z) => { const hl2 = Z * CE + Y * SE, k = R / (1 - hl2 * 0.13); return [x + X * k, y - (Y * CE - Z * SE) * k]; };
  for (const p of P) {
    const v = p.v, ro = hl(0, 1, clamp(o * 1.42 - v.zp, 0, 1)), kyv = Math.sin(t * 0.5 + p.fz) * 0.018;
    const f0 = lerp(0.62 - p.j * 0.09, v.otev + 0.08 + p.tik, ro) + kyv, f1 = lerp(-0.34, v.otev - v.ohyb + p.tik, ro) + kyv;
    const sa = Math.sin(p.a), ca = Math.cos(p.a); let r = v.r0, h = 0.02 + p.j * 0.035; p.b = [];
    for (let i = 0; i <= NP; i++) {
      const s = i / NP, fi = lerp(f0, f1, s), w = p.W * Math.pow(Math.sin(Math.PI * Math.pow(clamp(s * 0.985 + 0.015, 0, 1), 0.86)), 0.62) * (1 - 0.1 * s);
      const kap = 0.55 * w * (1 - 0.45 * ro), nr = -Math.cos(fi) * kap, nh = Math.sin(fi) * kap;
      p.b.push([bod((r + nr) * sa - ca * w, h + nh, (r + nr) * ca + sa * w), bod((r + nr) * sa + ca * w, h + nh, (r + nr) * ca - sa * w), bod(r * sa, h, r * ca), fi]);
      if (i < NP) { r += p.L / NP * Math.sin(fi); h += p.L / NP * Math.cos(fi); }
    }
    p.z = (r * 0.6 + v.r0) * ca - p.j * 0.02 * Math.sign(ca);
  }
  P.sort((a, b) => a.z - b.z);
  { const q = bod(0, 0.02, 0); c.fillStyle = '#5c2340'; c.beginPath(); c.ellipse(q[0], q[1], R * 0.16 * o, R * 0.11 * o, 0, 0, TAU); c.fill(); }
  let stred = false;
  const pestiky = () => {
    stred = true; const s0 = bod(0, 0.17, 0), rr = R * 0.17;
    c.fillStyle = barva(mix([150, 118, 40], [246, 214, 110], svetlo)); c.beginPath(); c.ellipse(s0[0], s0[1], rr * 0.62, rr * 0.4, 0, 0, TAU); c.fill();
    c.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      c.strokeStyle = barva(mix(k ? [216, 150, 40] : [170, 104, 30], k ? [255, 226, 130] : [236, 170, 70], svetlo)); c.lineWidth = Math.max(1, R * 0.011); c.beginPath();
      for (let i = 0; i < 30; i++) { const a = i / 30 * TAU + k * 0.1, q = 0.10 + 0.075 * o + k * 0.025, A = bod(Math.sin(a) * 0.07, 0.12, Math.cos(a) * 0.07), B = bod(Math.sin(a) * q, 0.29 - k * 0.04 + 0.02 * Math.sin(i * 2.4), Math.cos(a) * q); c.moveTo(A[0], A[1]); c.quadraticCurveTo((A[0] + B[0]) / 2, B[1] + R * 0.02, B[0], B[1]); }
      c.stroke();
    }
  };
  for (const p of P) {
    if (!stred && p.z > 0) pestiky();
    const b = p.b, m = b[5], fi = m[3], dov = -Math.cos(p.a) * Math.cos(fi) * CE + Math.sin(fi) * SE; // > 0 … vidíme vnitřní stranu
    const U = hl(-0.22, 0.22, dov), nas = clamp(0.62 + 0.25 * Math.sin(fi) - 0.12 * Math.sin(p.a), 0.35, 1) * (noc || 1);
    const zar = svetlo * (0.45 + 0.4 * (1 - p.j / 4));
    const kor = mix(mix([188, 104, 142], [250, 226, 196], U), [255, 238, 190], zar * U), str = mix(mix([176, 66, 118], [244, 170, 200], U), [255, 206, 206], zar * 0.55), spi = mix(mix([146, 42, 98], [226, 96, 154], U), [250, 140, 180], zar * 0.4);
    const A = b[0][2], Z = b[NP][2], g = c.createLinearGradient(A[0], A[1], Z[0] + 0.01, Z[1] + 0.01), st = q => barva([q[0] * nas, q[1] * nas, q[2] * nas]);
    g.addColorStop(0, st(kor)); g.addColorStop(0.42, st(str)); g.addColorStop(1, st(spi));
    c.fillStyle = g; c.beginPath(); c.moveTo(b[0][0][0], b[0][0][1]);
    for (let i = 1; i < NP; i++) { const q = b[i][0], n = b[i + 1][0]; c.quadraticCurveTo(q[0], q[1], (q[0] + n[0]) / 2, (q[1] + n[1]) / 2); }
    c.lineTo(Z[0], Z[1]);
    for (let i = NP - 1; i > 0; i--) { const q = b[i][1], n = b[i - 1][1]; c.quadraticCurveTo(q[0], q[1], (q[0] + n[0]) / 2, (q[1] + n[1]) / 2); }
    c.closePath(); c.fill();
    c.strokeStyle = barva(mix([90, 22, 62], [255, 226, 236], U * 0.75), 0.5); c.lineWidth = Math.max(0.6, R * 0.0045); c.stroke();
    if (R > 60) {                                    // žilky
      c.strokeStyle = barva(mix([110, 30, 74], [206, 84, 134], U), 0.2); c.lineWidth = Math.max(0.5, R * 0.004); c.beginPath();
      for (const k of [-0.52, -0.18, 0.18, 0.52]) for (let i = 1; i < NP - 1; i++) { const q = b[i], s = k < 0 ? q[0] : q[1], w = Math.abs(k), X = lerp(q[2][0], s[0], w), Y = lerp(q[2][1], s[1], w); i === 1 ? c.moveTo(X, Y) : c.lineTo(X, Y); }
      c.stroke();
    }
  }
  if (!stred) pestiky();
}
function list(c, x, y, r, a, B, naklon) {              // plovoucí list leknínu
  const n = 40, vyr = 0.24;
  const tvar = (dx, dy, k) => { c.beginPath(); c.moveTo(x + dx, y + dy); for (let i = 0; i <= n; i++) { const u = a + vyr + (TAU - 2 * vyr) * i / n, rr = r * k * (1 + 0.018 * Math.sin(i * 1.9)); c.lineTo(x + dx + Math.cos(u) * rr, y + dy + Math.sin(u) * rr * naklon); } c.closePath(); };
  c.fillStyle = 'rgba(2,8,14,.45)'; tvar(r * 0.03, r * 0.06, 1.02); c.fill();
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.25 * naklon, r * 0.05, x, y, r * 1.05); g.addColorStop(0, barva(B[0])); g.addColorStop(0.7, barva(B[1])); g.addColorStop(1, barva(B[2]));
  c.fillStyle = g; tvar(0, 0, 1); c.fill(); c.strokeStyle = barva(B[3], 0.55); c.lineWidth = Math.max(0.8, r * 0.012); c.stroke();
  c.save(); tvar(0, 0, 0.97); c.clip(); c.strokeStyle = barva(B[3], 0.28); c.lineWidth = Math.max(0.6, r * 0.01); c.beginPath();
  for (let i = 1; i < 14; i++) { const u = a + vyr + (TAU - 2 * vyr) * i / 14; c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(u + 0.1) * r * 0.5, y + Math.sin(u + 0.1) * r * 0.5 * naklon, x + Math.cos(u) * r, y + Math.sin(u) * r * naklon); }
  c.stroke(); c.restore();
}
function leknin() {
  let kdyK = 9, posK = -2;
  let W, H, D, poz, poz2, P, R, cx, cy, kv, kc, kr, gl, zl, sv, kruhy = [], minC = -1, jisk;
  return {
    priprav(w, h, d) {
      kdyK = 9; W = w; H = h; D = d; const rn = nahoda(11), S = sumik(5); R = Math.min(h * 0.33, w * 0.36); cx = w / 2; cy = h * 0.47; P = platky(3);
      poz = vrstva(W, H, D, c => {
        c.fillStyle = svisly(c, 0, H, [[0, '#2b5566'], [0.16, '#1b4256'], [0.5, '#0e2a3d'], [1, '#050f1b']]); c.fillRect(0, 0, W, H);
        const vl = poBodech(320, 200, (x, y, o) => { const v = S.fbm(x / 320 * 5, y / 200 * 22, 4, 1 << 12), k = y / 200; o[0] = 120; o[1] = 190; o[2] = 205; o[3] = clamp((v - 0.5) * 420, 0, 1) * 0 + clamp((v - 0.52) * 330 * (1 - k * 0.75), 0, 70); });
        c.imageSmoothingQuality = 'high'; c.drawImage(vl, 0, 0, W, H);
        const m = zare(256, [160, 214, 226], 1.8); c.globalAlpha = 0.30; c.drawImage(m, W * 0.08, -H * 0.42, W * 0.84, H * 0.8); c.globalAlpha = 1;
        // rákosí v mlze na druhém břehu a jeho odraz
        for (let v = 0; v < 2; v++) { const y0 = H * (0.075 + v * 0.035); for (let i = 0; i < W / (v ? 9 : 6); i++) { const x = rn() * W, hh = H * (0.05 + rn() * 0.09) * (0.6 + S.n(x / 90, v, 512)), o = (rn() - 0.5) * hh * 0.5; for (const zr of [1, -0.7]) { c.strokeStyle = v ? `rgba(12,34,44,${zr > 0 ? 0.62 : 0.22})` : `rgba(28,64,76,${zr > 0 ? 0.55 : 0.2})`; c.lineWidth = 1 + rn() * 1.6 + v; c.beginPath(); c.moveTo(x, y0); c.quadraticCurveTo(x, y0 - hh * 0.6 * zr, x + o, y0 - hh * zr); c.stroke(); } } c.fillStyle = v ? 'rgba(120,178,190,.10)' : 'rgba(120,178,190,.14)'; c.fillRect(0, y0 - 1, W, 2); }
        const mlha = zare(128, [150, 200, 208], 1.5); c.globalAlpha = 0.30; for (let i = 0; i < 7; i++) c.drawImage(mlha, W * (i / 6 - 0.25), H * (0.0 + 0.03 * Math.sin(i * 2)), W * 0.5, H * 0.17); c.globalAlpha = 1;
        // listy – vzadu drobné a zamlžené, vpředu velké a tmavé
        const L = []; const mist = (n, y0, y1, r0, r1, sv0) => { for (let i = 0, p = 0; i < n && p < 900; p++) { const k = rn(), y = H * lerp(y0, y1, k), x = W * (rn() * 1.1 - 0.05), r = R * lerp(r0, r1, k); const dx = (x - cx) / (R * 1.45), dy = (y - cy - R * 0.1) / (R * 0.8); if (dx * dx + dy * dy < 1 || Math.abs(x - cx) < W * 0.24 && y > H * 0.7 || L.some(q => Math.hypot(q.x - x, (q.y - y) / 0.5) < (q.r + r) * 0.86)) continue; L.push({ x, y, r, sv: sv0 }); i++; } };
        mist(16, 0.17, 0.3, 0.10, 0.18, 0.5); mist(10, 0.34, 0.6, 0.24, 0.4, 0.25); mist(7, 0.68, 0.98, 0.5, 0.72, 0); L.sort((a, b) => a.y - b.y);
        const sada = [[[92, 142, 104], [48, 98, 82], [30, 72, 70], [170, 210, 160]], [[104, 132, 84], [62, 94, 66], [44, 66, 58], [190, 200, 140]], [[120, 92, 88], [78, 62, 70], [44, 46, 60], [196, 150, 140]]];
        for (const q of L) { const s = sada[rn() < 0.55 ? 0 : rn() < 0.6 ? 1 : 2].map((b, i) => mix(b, i === 3 ? [150, 196, 200] : [70, 120, 134], q.sv)); list(c, q.x, q.y, q.r, rn() * TAU, s.map(b => mix(b, [6, 20, 30], q.sv ? 0.12 : 0.42)), 0.46); }
        // dvě poupata opodál
        kvet(c, platky(21), W * 0.17, H * 0.31, R * 0.24, 0.42, 1, 0.15, 0.66); kvet(c, platky(33), W * 0.84, H * 0.26, R * 0.19, 0.16, 2, 0.1, 0.6);
        const vi = c.createRadialGradient(cx, cy, Math.min(W, H) * 0.3, cx, cy, Math.hypot(W, H) * 0.62); vi.addColorStop(0, 'rgba(2,8,16,0)'); vi.addColorStop(1, 'rgba(2,8,16,.62)'); c.fillStyle = vi; c.fillRect(0, 0, W, H);
      });
      const v = R * 3.1; kr = v; kv = platno(v * D, v * D); kc = kv.getContext('2d', { willReadFrequently: true }); zl = platno(v / 3, v / 3); zl.getContext('2d', { willReadFrequently: true });   // samé přechody a cesty: rychlejší je kreslit je v paměti a na kartu poslat hotový květ
      gl = zareNa(R * 0.95, D, [255, 176, 200], 1.9); poz2 = vrstva(W, H, D, c => { c.drawImage(poz, 0, 0, W, H); c.globalCompositeOperation = 'lighter'; razitko(c, zare(256, [255, 176, 200], 1.9), cx, cy + R * 0.12, R * 2.5, 0.42); }); sv = zare(32, [232, 255, 170], 2.4);
      jisk = Array.from({ length: W < 700 ? 12 : 20 }, () => ({ x: rn(), y: 0.12 + rn() * 0.75, a: rn() * TAU, b: rn() * TAU, v: 0.4 + rn() * 0.7, r: 5 + rn() * 9 })); kruhy = [];
    },
    kresli(c, s) {
      const b = s.dech, o = 0.10 + 0.90 * s.pred(0.12), t = s.t; c.globalAlpha = 1; kop(c, poz, 0, 0, D); kop(c, poz2, 0, 0, D, 0.15 + 0.85 * b);
      if (s.cyklus !== minC) { minC = s.cyklus; kruhy.push(0); if (kruhy.length > 3) kruhy.shift(); }
      c.globalCompositeOperation = 'lighter';
      // kruhy na hladině kolem květu
      c.globalAlpha = 1; c.lineWidth = 1.4;
      for (let i = 0; i < kruhy.length; i++) { kruhy[i] += s.dt; const k = kruhy[i] / 11; if (k >= 1) continue; const r = R * (0.55 + 2.1 * k); c.strokeStyle = `rgba(190,226,232,${(0.20 * (1 - k) * Math.min(1, k * 8)).toFixed(3)})`; for (const q of [1, 0.93]) { c.beginPath(); c.ellipse(cx, cy + R * 0.16, r * q, r * q * 0.5, 0, 0, TAU); c.stroke(); } }
      // třpyt na hladině
      for (let i = 0; i < 34; i++) { const u = (i * 0.6180339) % 1, y = H * (0.17 + 0.78 * ((i * 0.381966) % 1)), a = Math.sin(t * (0.5 + (i % 5) * 0.13) + i * 2.1); if (a < 0.25) continue; const d = 10 + 26 * y / H; c.fillStyle = `rgba(170,214,224,${((a - 0.25) * 0.16).toFixed(3)})`; c.beginPath(); c.ellipse(W * u, y, d, 0.9 + y / H, 0, 0, TAU); c.fill(); }
      c.globalCompositeOperation = 'source-over';
      if ((kdyK += s.dt) > 0.028 || s.cyklus !== posK) {   // květ se rozvíjí vteřiny: stačí ho přepočítat asi 30× za sekundu
        kdyK = 0; posK = s.cyklus; kc.setTransform(D, 0, 0, D, 0, 0); kc.clearRect(0, 0, kr, kr); kvet(kc, P, kr / 2, kr * 0.60, R, o, t, 0.15 + 0.85 * b, 0.97);
      // odraz: převrácený, stlačený a zjemněný
        const z = zl.getContext('2d'); z.clearRect(0, 0, zl.width, zl.height); z.drawImage(kv, 0, 0, zl.width, zl.height);
      }
      const y0 = cy + R * 0.18; const pr = 32, hv = kr * 0.62 * 0.62 / pr, hz = zl.height * 0.62 / pr;
      for (let i = 0; i < pr; i++) { const dx = (Math.sin(t * 0.9 + i * 0.52) + 0.5 * Math.sin(i * 1.7 - t * 0.6)) * (0.3 + i * 0.09); c.globalAlpha = 0.40 * (1 - i / pr); c.drawImage(zl, 0, zl.height * 0.62 - (i + 1) * hz, zl.width, hz, cx - kr / 2 + dx, y0 + i * hv, kr, hv + 0.6); }
      kop(c, kv, cx - kr / 2, cy - kr * 0.60 + R * 0.12, D, 1);
      c.globalCompositeOperation = 'lighter'; kop(c, gl, cx - R * 0.95, cy - R * 1.0, D, 0.05 + 0.24 * b * b);
      for (const j of jisk) { const x = (j.x + 0.05 * Math.sin(t * 0.13 * j.v + j.a) + 0.02 * Math.sin(t * 0.41 + j.b)) * W, y = (j.y + 0.04 * Math.sin(t * 0.17 * j.v + j.b)) * H, a = Math.pow(0.5 + 0.5 * Math.sin(t * 0.8 * j.v + j.a), 2); razitko(c, sv, x, y, j.r, 0.75 * a); }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    },
  };
}

/* ==================================================================
   VLNA – pláž shora: nádech přivede vodu, výdech ji odnese
   ================================================================== */
function vlna() {
  let W, H, D, pisek, mokry, voda, kau, Tk, pena, pasy, stin, stinZ, stinV, cs, moka, faz, leskl;
  const okraj = (x, t, b, q) => H * (0.24 + 0.42 * b) + Math.min(H, W) * 0.036 * Math.sin(x * 2.1 / W * TAU * 0.5 + 0.7 + q * 1.3 + t * 0.05) + Math.min(H, W) * 0.022 * Math.sin(x / W * TAU * 1.7 - t * 0.09 + q * 2.1) + H * 0.008 * Math.sin(x / H * 9 + t * 0.21 + q) + H * 0.0035 * Math.sin(x / H * 23 - t * 0.3);
  return {
    priprav(w, h, d) {
      W = w; H = h; D = d; const S = sumik(17), rn = nahoda(23), sk = Math.max(W, H * 1.2) / 1280;
      const mw = Math.min(1280, Math.round(W * D)), mh = Math.round(mw * H / W), kx = W / mw;
      const zr = new Float32Array(mw * mh); for (let i = 0; i < zr.length; i++) zr[i] = rn();
      const jas = (x, y) => { const X = x * kx, Y = y * kx; return 0.86 + 0.20 * (S.fbm(X / 210, Y / 120, 3, 4096) - 0.5) + 0.10 * (S.n(X / 34 + 2 * S.n(X / 160, Y / 90, 4096), Y / 8, 4096) - 0.5) + (zr[y * mw + x] - 0.5) * 0.11; };
      const suchy = poBodech(mw, mh, (x, y, o) => { const j = jas(x, y), z = zr[(y * mw + x * 7 + 13) % zr.length]; const k = z > 0.994 ? 0.72 : z > 0.988 ? 1.1 : 1; o[0] = 224 * j * k; o[1] = 192 * j * k; o[2] = 148 * j * k; });
      pisek = vrstva(W, H, D, c => {
        c.imageSmoothingQuality = 'high'; c.drawImage(suchy, 0, 0, W, H);
        // mušle, oblázky, hvězdice a stopy
        const stopa = (x, y, a, l) => { c.save(); c.translate(x, y); c.rotate(a); c.scale(l * sk, sk); c.fillStyle = 'rgba(92,62,34,.30)'; c.beginPath(); c.ellipse(0, 9, 6, 8, 0, 0, TAU); c.ellipse(1, -7, 7, 10, 0, 0, TAU); c.fill(); for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(-5 + i * 2.9, -19 + Math.abs(i - 1) * 1.3, 2 - i * 0.18, 2.4 - i * 0.2, 0, 0, TAU); c.fill(); } c.strokeStyle = 'rgba(255,236,200,.28)'; c.lineWidth = 1.2; c.beginPath(); c.ellipse(2, 0, 9, 21, 0, -1, 1.4); c.stroke(); c.restore(); };
        for (let i = 0; i < 8; i++) stopa(W * 0.97 - i * 58 * sk + (i % 2 ? 7 : -7) * sk, H * 0.985 - i * (20 - i) * sk + (i % 2 ? 15 : -15) * sk, -1.24 + i * 0.03, i % 2 ? 1 : -1);
        const musle = (x, y, r, a, b) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = 'rgba(70,46,24,.4)'; c.beginPath(); c.ellipse(r * 0.16, r * 0.2, r, r * 0.86, 0, 0, TAU); c.fill(); const g = c.createRadialGradient(0, r * 0.7, r * 0.1, 0, 0, r * 1.2); g.addColorStop(0, barva(mix(b, [255, 255, 255], 0.55))); g.addColorStop(1, barva(b)); c.fillStyle = g; c.beginPath(); c.moveTo(0, r * 0.85); for (let i = 0; i <= 16; i++) { const u = -Math.PI * 0.93 + i / 16 * Math.PI * 0.86 , q = r * (1 + 0.035 * Math.cos(i * Math.PI)); c.lineTo(Math.cos(u) * q, Math.sin(u) * q * 0.9); } c.closePath(); c.fill(); c.strokeStyle = 'rgba(120,70,50,.35)'; c.lineWidth = Math.max(0.6, r * 0.05); c.beginPath(); for (let i = 1; i < 8; i++) { const u = -Math.PI * 0.93 + i / 8 * Math.PI * 0.86; c.moveTo(0, r * 0.8); c.lineTo(Math.cos(u) * r * 0.95, Math.sin(u) * r * 0.86); } c.stroke(); c.restore(); };
        const hvezda = (x, y, r, a) => { c.save(); c.translate(x, y); c.rotate(a); for (const [dx, dy, f] of [[r * 0.1, r * 0.13, 'rgba(70,40,20,.4)'], [0, 0, null]]) { const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, '#f0a064'); g.addColorStop(1, '#c65f3c'); c.fillStyle = f || g; c.beginPath(); for (let i = 0; i < 10; i++) { const u = i * TAU / 10 - Math.PI / 2, q = i % 2 ? r * 0.36 : r; const X = Math.cos(u) * q + dx, Y = Math.sin(u) * q + dy, v = u + TAU / 20, m = r * (i % 2 ? 0.52 : 0.52); i ? 0 : c.moveTo(X, Y); c.quadraticCurveTo(X, Y, Math.cos(v) * m + dx, Math.sin(v) * m + dy); } c.closePath(); c.fill(); } c.fillStyle = 'rgba(255,220,180,.7)'; for (let i = 0; i < 5; i++) for (let j = 1; j < 6; j++) { const u = i * TAU / 5 - Math.PI / 2; c.beginPath(); c.arc(Math.cos(u) * r * j * 0.14, Math.sin(u) * r * j * 0.14, r * 0.03, 0, TAU); c.fill(); } c.restore(); };
        const Bm = [[244, 196, 176], [250, 226, 196], [214, 150, 130], [236, 214, 206]];
        [[0.09, 0.86, 13], [0.17, 0.955, 8], [0.90, 0.80, 9], [0.045, 0.965, 7], [0.235, 0.83, 6]].forEach((m, i) => musle(W * m[0], H * m[1], m[2] * sk, i * 1.7, Bm[i % 4])); hvezda(W * 0.135, H * 0.90, 19 * sk, 0.5);
        for (let i = 0; i < 60; i++) { const x = rn() * W, y = H * (0.74 + rn() * 0.26), r = (1 + rn() * 2.4) * sk; c.fillStyle = 'rgba(80,52,28,.35)'; c.beginPath(); c.ellipse(x + r * 0.3, y + r * 0.4, r, r * 0.8, 0, 0, TAU); c.fill(); c.fillStyle = barva(mix([128, 104, 84], [214, 200, 182], rn())); c.beginPath(); c.ellipse(x, y, r, r * 0.8, rn() * 3, 0, TAU); c.fill(); }
        c.globalCompositeOperation = 'multiply'; c.fillStyle = svisly(c, H * 0.55, H, [[0, 'rgb(255,250,240)'], [1, 'rgb(202,170,142)']]); c.fillRect(0, H * 0.55, W, H * 0.45); c.globalCompositeOperation = 'source-over';
      });
      mokry = vrstva(W, H, D, c => { c.drawImage(pisek, 0, 0, W, H); c.globalCompositeOperation = 'multiply'; c.fillStyle = 'rgb(172,150,132)'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'screen'; c.fillStyle = 'rgba(96,140,150,.28)'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; });
      // voda: svislý přechod zarovnaný k okraji vlny (dole průhledná)
      voda = vrstva(W, H * 0.80, D, c => { c.fillStyle = svisly(c, 0, H * 0.80, [[0, 'rgba(6,74,104,1)'], [0.3, 'rgba(10,112,136,.99)'], [0.55, 'rgba(28,158,166,.94)'], [0.76, 'rgba(82,200,190,.78)'], [0.9, 'rgba(150,224,210,.52)'], [1, 'rgba(196,236,224,.30)']]); c.fillRect(0, 0, W, H * 0.80); });
      // síť světla na dně – hrany buněk
      const kaust = (n, per, mez, jemn, seed) => { const r = nahoda(seed), b = []; for (let i = 0; i < per * per; i++) b.push([(i % per + r()) / per, (Math.floor(i / per) + r()) / per]); const Q = sumik(seed); return (x, y) => { x += (Q.n(x * 6, y * 6, 6) - 0.5) * 0.10 + (Q.n(x * 18, y * 18, 18) - 0.5) * 0.030; y += (Q.n(x * 6 + 3, y * 6 + 5, 6) - 0.5) * 0.10 + (Q.n(x * 18 + 7, y * 18 + 2, 18) - 0.5) * 0.030; x = (x + 1) % 1; y = (y + 1) % 1; const gx = Math.floor(x * per), gy = Math.floor(y * per); let a = 9, e = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const ix = (gx + i + per) % per, iy = (gy + j + per) % per, q = b[iy * per + ix]; let dx = Math.abs(x - q[0]), dy = Math.abs(y - q[1]); if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy; const v = Math.sqrt(dx * dx + dy * dy) * per; if (v < a) { e = a; a = v; } else if (v < e) e = v; } return Math.pow(clamp(1 - (e - a) / mez, 0, 1), jemn); }; };
      const k1 = kaust(384, 7, 0.62, 2.7, 41), kz = poBodech(384, 384, (x, y, o) => { o[0] = 235; o[1] = 255; o[2] = 245; o[3] = 255 * k1(x / 384, y / 384) * (0.35 + 1.1 * S.n(x / 64, y / 64, 6)); });
      Tk = Math.max(300, Math.round(H * 0.44)); kau = [1, 0.72].map(k => { const v = Math.round(Tk * k * D) / D, p = vrstva(v, v, D, c => { c.imageSmoothingQuality = 'high'; c.drawImage(kz, 0, 0, v, v); }), cely = vrstva(W + v, H * 0.8 + v, D, c => { for (let x = 0; x < W + v; x += v) for (let y = 0; y < H * 0.8 + v; y += v) kop(c, p, x, y, D); }); return { v, p: cely }; });
      // pěna: vpředu souvislý okraj, za ním krajka, která řídne směrem k moři
      const pw = 1024, ph = Math.round(H * D * 0.22), k2 = kaust(pw, 14, 0.34, 0.8, 77), k3 = kaust(pw, 36, 0.42, 0.9, 78), Q = sumik(91);
      pena = poBodech(pw, ph, (x, y, o) => { const u = y / ph, X = x / pw, Y = y / pw, hus = Math.pow(u, 2.1), n = Q.fbm(X * 8, Y * 8, 4, 8), l1 = k2(X, Y), l2 = k3(X, Y); let a = Math.max(l1 * clamp(hus * 1.7 + (n - 0.55) * 1.6, 0, 1), l2 * clamp(hus * 1.5 - 0.35 + (n - 0.5), 0, 1)); a = Math.max(a, hl(0.86, 0.95, u + (n - 0.5) * 0.14)); a *= u > 0.985 ? (1 - u) / 0.015 : 1; o[0] = 250; o[1] = 255; o[2] = 253; o[3] = 255 * clamp(a, 0, 1) * 0.95; });
      // dva starší pěnové pruhy na moři – hotové obrázky přes celou šířku, jen se posouvají
      pasy = [[0.075, 0.020, 1.3, 300, 0.7], [0.05, 0.028, 2.1, 650, 2.6]].map(([a1, a2, k, ox, f]) => vrstva(W, H * 0.46, D, c => { c.setTransform(1, 0, 0, 1, 0, 0); for (let x = 0; x < W * D; x += 2) { const u = x / (W * D), y = H * D * (0.30 + a1 * 0.5 * Math.sin(u * TAU * k * 0.6 + f) + a2 * Math.sin(u * TAU * k * 1.9 + f * 3)); c.drawImage(pena, (x + ox) % 1020, 0, 2, ph, x, y - ph, 2, ph); } }));
      // stín palmových listů, které se kývají mimo obraz
      const SV = Math.min(H * 0.92, W * 0.8), st = vrstva(SV, SV, 0.6, c => { c.fillStyle = c.strokeStyle = '#1d1420'; for (let i = 0; i < 5; i++) { const a = -0.05 - i * 0.36, L = SV * [0.72, 0.9, 0.96, 0.86, 0.66][i], ohn = 0.42 - i * 0.05; const bx = u => u * L * Math.cos(a + u * ohn), by = u => SV + u * L * Math.sin(a + u * ohn); c.lineWidth = 6; c.beginPath(); c.moveTo(0, SV); for (let k = 1; k <= 12; k++) c.lineTo(bx(k / 12), by(k / 12)); c.stroke(); for (let k = 3; k < 40; k++) { const u = k / 40, l = SV * 0.20 * Math.sin(Math.PI * Math.pow(u, 0.62)) + 8, sm = a + u * ohn * 1.8; for (const z of [-1, 1]) { const b = sm + z * (0.95 - u * 0.45), X = bx(u), Y = by(u), nx = -Math.sin(b) * SV * 0.0085, ny = Math.cos(b) * SV * 0.0085; c.beginPath(); c.moveTo(X, Y); c.quadraticCurveTo(X + Math.cos(b) * l * 0.5 + nx, Y + Math.sin(b) * l * 0.5 + ny, X + Math.cos(b + 0.12 * z) * l, Y + Math.sin(b + 0.12 * z) * l); c.quadraticCurveTo(X + Math.cos(b) * l * 0.5 - nx, Y + Math.sin(b) * l * 0.5 - ny, X, Y); c.fill(); } } } });
      stin = [0, 1, 2, 3, 4, 5, 6].map(k => vrstva(SV * 1.04, SV * 1.04, D, c => { c.imageSmoothingQuality = 'high'; c.globalAlpha = 0.42; c.translate(-SV * 0.03, SV * 1.04); c.rotate((k - 3) * 0.013); c.drawImage(k ? stinZ : (stinZ = rozmaz(st, 3)), 0, -SV, SV, SV); })); stinV = SV * 1.04; cs = null; moka = null; faz = 0;
      leskl = vrstva(W, H * 0.26, D, c => { c.fillStyle = svisly(c, 0, H * 0.26, [[0, 'rgba(190,232,236,0)'], [0.3, 'rgba(200,236,238,.42)'], [0.55, 'rgba(255,240,214,.18)'], [1, 'rgba(255,240,214,0)']]); c.fillRect(0, 0, W, H * 0.26); });
    },
    kresli(c, s) {
      const t = s.t, b = s.dech, KR = Math.max(1, Math.round(5 * D)) / D, n = Math.ceil(W / KR) + 2; if (!moka || moka.length !== n) { moka = new Float32Array(n).fill(0); cs = new Float32Array(n); }
      faz += s.dt; const q = faz * 0.11, sch = Math.exp(-s.dt / 9); let prum = 0;
      for (let i = 0; i < n; i++) { const e = okraj(i * KR, t, b, q); cs[i] = e; prum += e; moka[i] = Math.max(e + 2, e + (moka[i] - e) * sch); } prum /= n;
      c.globalAlpha = 1; kop(c, pisek, 0, 0, D);
      const cesta = p => { c.beginPath(); c.moveTo(0, 0); for (let i = 0; i < n; i++) c.lineTo(i * KR, p[i]); c.lineTo(W + KR, 0); c.closePath(); };
            c.save(); cesta(moka); c.clip(); kop(c, mokry, 0, 0, D); kop(c, leskl, 0, prum - H * 0.08, D); c.restore();
      c.strokeStyle = 'rgba(255,248,232,.20)'; c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < n; i++) i ? c.lineTo(i * KR, moka[i]) : c.moveTo(0, moka[i]); c.stroke();
      // stín pod náběžnou hranou
      c.strokeStyle = 'rgba(40,30,24,.16)'; c.lineWidth = 7; c.beginPath(); for (let i = 0; i < n; i++) i ? c.lineTo(i * KR, cs[i] + 3) : c.moveTo(0, cs[i] + 3); c.stroke();
      c.save(); cesta(cs); c.clip(); const hv = H * 0.80; if (prum + H * 0.09 - hv > 0) { c.fillStyle = 'rgb(6,74,104)'; c.fillRect(0, 0, W, prum + H * 0.09 - hv + 1); } kop(c, voda, 0, prum + H * 0.09 - hv, D);
      c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 2; k++) { const vel = kau[k].v, dx = ((t * (k ? -5 : 7) + 40 * Math.sin(t * 0.11 + k)) % vel + vel) % vel, dy = ((t * 3 + (b - 0.5) * H * 0.12 + k * 77) % vel + vel) % vel; kop(c, kau[k].p, -dx, dy - vel, D, k ? 0.13 : 0.22); }
      c.globalCompositeOperation = 'source-over'; kop(c, pasy[0], 0, prum - H * (0.62 - 0.06 * b) + H * 0.02 * Math.sin(t * 0.2), D, 0.30); kop(c, pasy[1], 0, prum - H * (0.45 - 0.05 * b) + H * 0.012 * Math.sin(t * 0.27 + 2), D, 0.42); c.globalAlpha = 1; c.restore();
      // pěna po svislých proužcích sleduje okraj; druhý, starší pruh zůstává za ní
      const kr = Math.round(KR * D), pv = pena.height, pas = (posun, al, ox) => { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = al; const o = Math.round(ox * D); for (let i = 0; i < n - 1; i++) { const sx = (i * kr + o) % 1016; c.drawImage(pena, sx < 0 ? sx + 1016 : sx, 0, kr, pv, i * kr, Math.round((cs[i] - posun) * D) - pv, kr, pv); } c.setTransform(D, 0, 0, D, 0, 0); };
      pas(-2, 0.95, t * 1.2);
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2.2; c.beginPath(); for (let i = 0; i < n; i++) i ? c.lineTo(i * KR, cs[i]) : c.moveTo(0, cs[i]); c.stroke();
      // dvě sousední polohy stínu se prolínají – kývání bez otáčení obrazu
      const ky = 3 + 2.4 * Math.sin(t * 0.33) + 0.5 * Math.sin(t * 0.9), k0 = Math.min(5, Math.floor(ky)), ku = ky - k0; kop(c, stin[k0], 0, H - stinV, D, 1 - ku); kop(c, stin[k0 + 1], 0, H - stinV, D, ku); c.globalAlpha = 1;
    },
  };
}

/* ==================================================================
   POLÁRNÍ ZÁŘE – závěsy světla nad zimním jezerem
   ================================================================== */
function hrebeny(W, y0, vys, seed, hrub) { const S = sumik(seed), p = []; for (let x = 0; x <= W + 4; x += 4) p.push(y0 - vys * Math.pow(1 - Math.abs(2 * S.fbm(x / W * hrub, 1.7, 5, 4096) - 1), 1.5)); return p; }
function zareNoc() {
  let W, H, D, nebe, zem, ob, zv, sl, mw, mh, zc, odr, hv, vl, obl, oc2, stmiv, sn = 0;
  const ZAV = [{ y: 0.55, v: 0.40, k: 1.5, r: 0.045, f: 0, a: 0.56, m: 0 }, { y: 0.44, v: 0.40, k: 1.1, r: -0.032, f: 2.1, a: 0.40, m: 1 }, { y: 0.33, v: 0.32, k: 2.0, r: 0.026, f: 4.4, a: 0.36, m: 2 }];
  return {
    priprav(w, h, d) {
      W = w; H = h; D = d; const rn = nahoda(71); ob = H * 0.70; const S = sumik(72);
      nebe = vrstva(W, H, D, c => {
        c.fillStyle = svisly(c, 0, ob, [[0, '#040818'], [0.45, '#08152c'], [0.8, '#0f2a42'], [1, '#1d4656']]); c.fillRect(0, 0, W, ob + 2);
        const ml = poBodech(256, 128, (x, y, o) => { const u = (x / 256 - 0.62) * 2 + (y / 128 - 0.3) * 1.3, v = S.fbm(x / 26, y / 20, 5, 512); o[0] = 150; o[1] = 170; o[2] = 214; o[3] = 70 * Math.exp(-u * u * 7) * clamp(v * 2.2 - 0.6, 0, 1.4); }); c.imageSmoothingQuality = 'high'; c.drawImage(ml, 0, 0, W, ob);
        const n = Math.round(W * H / 1900); for (let i = 0; i < n; i++) { const j = Math.pow(rn(), 6), y = Math.pow(rn(), 1.2) * ob; c.fillStyle = barva(mix([170, 196, 255], [255, 236, 210], rn()), 0.22 + 0.7 * j + rn() * 0.22); const r = 0.5 + j * 1.3; c.beginPath(); c.arc(rn() * W, y, r, 0, TAU); c.fill(); }
      });
      hv = Array.from({ length: 34 }, () => [rn() * W, rn() * ob * 0.8, rn() * TAU, 0.6 + rn() * 1.1]);
      // krajina: dva hřebeny se sněhem, les, chata
      zem = vrstva(W, ob + 2, D, c => {
        const hora = (p, zakl, snih, tma, sd) => {
          c.beginPath(); c.moveTo(0, ob + 2); p.forEach((y, i) => c.lineTo(i * 4, y)); c.lineTo(W, ob + 2); c.closePath(); c.fillStyle = zakl; c.fill(); c.save(); c.clip(); const r = nahoda(sd), Q = sumik(sd + 1);
          for (let i = 1; i < p.length; i++) { const x = i * 4, sk = p[i] - p[i - 1]; for (let k = 0; k < 9; k++) { const u = r() * r(), y = p[i] + u * (ob - p[i]) * 0.86, l = 5 + r() * 14 * (1 - u), nn = Q.fbm(x / 60 + y / 90, y / 26, 3, 4096); if (nn < 0.38 + u * 0.36) continue; const sv = sk > 0 ? 1 : 0; c.strokeStyle = sv ? snih : tma; c.globalAlpha = (1 - u) * 0.55; c.lineWidth = 1.2 + r() * 2.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (sv ? 1 : -1) * l * 0.8, y + l); c.stroke(); } } c.restore(); c.globalAlpha = 1; };
        hora(hrebeny(W, ob - H * 0.03, H * 0.25, 81, 3.1), '#15304a', '#9fc4d2', '#0d2136', 5); c.fillStyle = svisly(c, ob - H * 0.2, ob, [[0, 'rgba(60,120,130,0)'], [1, 'rgba(60,120,130,.28)']]); c.fillRect(0, ob - H * 0.2, W, H * 0.2);
        hora(hrebeny(W, ob - H * 0.012, H * 0.15, 95, 4.3), '#0f2438', '#7ea9ba', '#081726', 9); c.fillStyle = svisly(c, ob - H * 0.09, ob, [[0, 'rgba(70,140,140,0)'], [1, 'rgba(70,140,140,.26)']]); c.fillRect(0, ob - H * 0.09, W, H * 0.09);
        const smrk = (x, y, v, b, sn) => { c.fillStyle = b; c.beginPath(); c.moveTo(x, y - v); const p = 7; for (let i = 1; i <= p; i++) { const q = v * 0.21 * i / p; c.lineTo(x + q, y - v + v * i / p * 0.97); c.lineTo(x + q * 0.55, y - v + v * i / p * 0.93); } for (let i = p; i >= 1; i--) { const q = v * 0.21 * i / p; c.lineTo(x - q * 0.55, y - v + v * i / p * 0.93); c.lineTo(x - q, y - v + v * i / p * 0.97); } c.closePath(); c.fill(); if (sn) { c.strokeStyle = sn; c.lineWidth = Math.max(0.7, v * 0.018); c.beginPath(); for (let i = 2; i <= p; i++) { const q = v * 0.19 * i / p, yy = y - v + v * i / p * 0.95; c.moveTo(x - q * 0.9, yy); c.quadraticCurveTo(x - q * 0.4, yy - v * 0.045, x, yy - v * 0.06); } c.stroke(); } };
        for (let v = 0; v < 2; v++) for (let i = 0; i < W / (v ? 9 : 6); i++) { const x = rn() * W, n = S.fbm(x / 170 + v * 9, v, 3, 4096), o = v ? Math.abs(x / W - 0.5) * 2 : 1; if (v && o < 0.42) continue; smrk(x, ob + 1, H * (v ? 0.045 + 0.10 * n * o : 0.018 + 0.035 * n), v ? '#050f1a' : '#0a1d2c', v ? 'rgba(120,170,180,.30)' : 0); }
        const X = W * 0.30, Y = ob, k = H * 0.0016; c.fillStyle = '#0a1016'; c.fillRect(X - 17 * k, Y - 15 * k, 34 * k, 16 * k); c.fillStyle = '#9fbfca'; c.beginPath(); c.moveTo(X - 22 * k, Y - 14 * k); c.lineTo(X, Y - 30 * k); c.lineTo(X + 22 * k, Y - 14 * k); c.closePath(); c.fill(); c.fillStyle = '#ffc46a'; c.fillRect(X - 9 * k, Y - 10 * k, 6 * k, 6 * k); c.fillRect(X + 3 * k, Y - 10 * k, 6 * k, 6 * k);
        const g = zare(64, [255, 180, 90], 2); c.globalCompositeOperation = 'lighter'; razitko(c, g, X, Y - 8 * k, 46 * k, 0.55); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      });
      zv = [[[96, 255, 170], [60, 220, 190], [120, 90, 220]], [[70, 246, 190], [70, 170, 230], [190, 80, 210]], [[110, 250, 150], [90, 200, 200], [220, 90, 170]]].map(b => { const p = platno(1, 128), c = p.getContext('2d'); c.fillStyle = svisly(c, 0, 128, [[0, barva(b[2], 0)], [0.32, barva(b[2], 0.20)], [0.62, barva(b[1], 0.42)], [0.80, barva(b[0], 0.72)], [0.89, barva(mix(b[0], [210, 255, 226], 0.3), 0.9)], [0.95, barva(b[0], 0.4)], [1, barva(b[0], 0)]]); c.fillRect(0, 0, 1, 128); return p; });
      mw = 320; mh = Math.max(120, Math.round(mw * ob / W)); if (mh > 320) { mh = 320; mw = Math.round(mh * W / ob); } sl = platno(mw, mh); zc = sl.getContext('2d'); odr = platno((W + 24) * D, (H - ob) * D); stmiv = vrstva(W, H - ob, D, c => { c.fillStyle = svisly(c, 0, H - ob, [[0, 'rgba(10,34,48,.14)'], [0.6, 'rgba(5,16,30,.32)'], [1, 'rgba(2,7,16,.68)']]); c.fillRect(0, 0, W, H - ob); });
      vl = sumik(99); obl = platno(W * D, (ob + 2) * D); oc2 = obl.getContext('2d'); sn = 0;
    },
    kresli(c, s) {
      const t = s.t, b = s.dech, cas = t; if (sn++ % 2 === 0) this.obloha(oc2, t, b, cas);     // obloha stačí každý druhý snímek
      c.globalAlpha = 1; kop(c, obl, 0, 0, D); this.jezero(c, t, b);
    },
    obloha(c, t, b, cas) {
      c.setTransform(D, 0, 0, D, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; kop(c, nebe, 0, 0, D);
      c.fillStyle = '#eaf2ff'; for (const h of hv) { const a = 0.35 + 0.5 * Math.sin(t * 1.3 + h[2]) ; if (a <= 0) continue; c.globalAlpha = a; c.fillRect(h[0] - h[3] / 2, h[1] - h[3] / 2, h[3], h[3]); } c.globalAlpha = 1;
      zc.globalCompositeOperation = 'source-over'; zc.globalAlpha = 1; zc.clearRect(0, 0, mw, mh); zc.globalCompositeOperation = 'lighter'; const pr = [];
      ZAV.forEach((z, j) => {
        let cx = 0; for (let i = 0; i < mw + 8; i++) {
          const u = i / mw, n1 = vl.n(u * 3.2 * z.k + cas * z.r + j * 31, cas * 0.05, 4096), n2 = vl.n(u * 26 * z.k + cas * 0.22 + j * 7, cas * 0.10, 4096), n3 = vl.n(u * 70 + cas * 0.5, j * 5 + cas * 0.13, 4096);
          const y = z.y + 0.10 * Math.sin(u * 5.2 * z.k + cas * 0.10 + z.f) + 0.05 * Math.sin(u * 11 + z.f * 2 - cas * 0.16) - 0.03 * b, sila = clamp((n1 - 0.24) * 1.9, 0, 1) * (0.42 + 0.58 * n2) * (0.75 + 0.5 * n3);
          const a = z.a * sila * (0.20 + 0.80 * b); if (a < 0.01) continue; const vy = mh * z.v * (0.45 + 0.75 * b) * (0.65 + 0.7 * n2);
          zc.globalAlpha = Math.min(1, a); zc.drawImage(zv[z.m], 0, 0, 1, 128, i, y * mh - vy, 1.5, vy);
        }
      });
      zc.globalAlpha = 1; c.globalCompositeOperation = 'lighter'; c.imageSmoothingEnabled = true; c.drawImage(sl, 0, 0, W, ob); c.globalCompositeOperation = 'source-over'; kop(c, zem, 0, 0, D);
      const oc = odr.getContext('2d'), oh = odr.height; oc.setTransform(1, 0, 0, -1, 0, oh); oc.drawImage(obl, 0, (ob - (H - ob) * 1.95) * D, W * D, (H - ob) * 1.95 * D, 0, 0, odr.width, oh);
    },
    jezero(c, t, b) {
      // jezero: odraz, zčeření, ledová tříšť
      const ow = odr.width, oh = odr.height;
      const vj = H - ob, ks = Math.max(1, Math.round(3 * D)); c.setTransform(1, 0, 0, 1, 0, 0); for (let y = 0, i = 0; y < oh; y += ks, i++) { const u = y / oh, dx = (Math.sin(i * 0.9 + t * 1.1) * 0.6 + Math.sin(i * 0.37 - t * 0.7)) * (0.5 + 6 * u) * D; c.drawImage(odr, 0, y, ow, ks, Math.round(dx - 12 * D), Math.round(ob * D) + y, ow, ks); } c.setTransform(D, 0, 0, D, 0, 0); kop(c, stmiv, 0, ob, D);
      c.fillStyle = 'rgba(190,240,232,.22)'; c.fillRect(0, ob - 0.5, W, 1.2);
      c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 40; i++) { const u = (i * 0.618034) % 1, k = Math.pow((i * 0.381966) % 1, 1.4), a = Math.sin(t * 0.7 + i * 1.7) * 0.5 + 0.3; if (a <= 0) continue; c.fillStyle = `rgba(120,235,200,${(a * 0.13 * (0.3 + b)).toFixed(3)})`; c.beginPath(); c.ellipse(u * W, ob + 6 + k * vj, 10 + 50 * k, 0.8 + 1.4 * k, 0, 0, TAU); c.fill(); } c.globalCompositeOperation = 'source-over';
    },
  };
}

/* ==================================================================
   MĚSÍC – úplněk nad mořem mraků a hladinou
   ================================================================== */
function mesic() {
  let W, H, D, nebe, nebe2, lu, hal, hal2, mr, R, mx, my, ob, zr, hory, more, skrz;
  return {
    priprav(w, h, d) {
      W = w; H = h; D = d; const rn = nahoda(51), S = sumik(52); R = Math.min(W, H) * 0.135; mx = W / 2; my = H * 0.36; ob = H * 0.74;
      nebe = vrstva(W, H, D, c => {
        c.fillStyle = svisly(c, 0, ob, [[0, '#070b1f'], [0.5, '#141d40'], [0.82, '#2c3560'], [1, '#56527a']]); c.fillRect(0, 0, W, ob + 1);
        const n = Math.round(W * H / 2600); for (let i = 0; i < n; i++) { const j = Math.pow(rn(), 6), x = rn() * W, y = rn() * ob * 0.9, od = clamp((Math.hypot(x - mx, y - my) / R - 1.6) / 4, 0, 1); c.fillStyle = `rgba(224,230,255,${((0.2 + 0.75 * j) * od).toFixed(3)})`; c.beginPath(); c.arc(x, y, 0.45 + j * 1.2, 0, TAU); c.fill(); }
      });
      const q = Math.round(R * 2 * D), kr = Array.from({ length: 46 }, () => { const a = rn() * TAU, r = Math.sqrt(rn()) * 0.93; return [Math.cos(a) * r, Math.sin(a) * r, 0.018 + Math.pow(rn(), 3) * 0.11]; });
      lu = poBodech(q, q, (x, y, o) => {
        const X = (x + 0.5) / q * 2 - 1, Y = (y + 0.5) / q * 2 - 1, r = Math.hypot(X, Y); if (r > 1) { o[3] = 0; return; } const z = Math.sqrt(1 - r * r);
        const m = S.fbm(X * 1.5 + 9, Y * 1.5 + 5, 5, 4096), more = hl(0.47, 0.60, m) * (0.75 + 0.25 * X * -1); let j = 0.97 - 0.27 * more + 0.12 * (S.fbm(X * 9 + 40, Y * 9 + 40, 4, 4096) - 0.5);
        for (const k of kr) { const dx = (X - k[0]) / k[2], dy = (Y - k[1]) / k[2], v = dx * dx + dy * dy; if (v < 1) j += (dx * 0.7 + dy * 0.5) * 0.10 - 0.03; else if (v < 1.7) j += (1.7 - v) * 0.07; }
        j *= 0.80 + 0.20 * z; o[0] = 255 * j; o[1] = 247 * j; o[2] = 226 * j; o[3] = 255 * clamp((1 - r) * q / 2, 0, 1);
      });
      hal = zare(256, [206, 214, 255], 2.6); hal2 = zare(256, [255, 232, 196], 3.4);
      // tři pásy mraků, opakují se do stran
      const pas = (sd, hust, tv, sv, tm, an) => { const w0 = 768, h0 = 220, Q = sumik(sd); return poBodech(w0, h0, (x, y, o) => { const X = x / w0 * 6, Y = y / h0 * 2.4, u = y / h0, f = v => Q.fbm(X + 0, v, 6, 6), n = f(Y), n2 = f(Y - 0.16), a = hl(hust, hust + 0.16, n - Math.pow(Math.abs(u - 0.62) * 1.55, 2.2) * tv) * hl(0, 0.14, u) * hl(1, 0.80, u); const l = clamp(0.35 + (n - n2) * 4.6 + (1 - u) * 0.34, 0, 1), b = mix(tm, sv, l); o[0] = b[0]; o[1] = b[1]; o[2] = b[2]; o[3] = 255 * a * an; }); };
      mr = [{ p: pas(61, 0.44, 0.5, [150, 160, 206], [44, 52, 96], 0.72), y: 0.16, h: 0.34, v: 2.2, s: 1.35 }, { p: pas(62, 0.40, 0.45, [196, 196, 224], [48, 52, 92], 0.9), y: 0.40, h: 0.30, v: 4.2, s: 1.2 }, { p: pas(63, 0.36, 0.42, [172, 166, 200], [38, 38, 74], 0.96), y: 0.53, h: 0.27, v: 7, s: 1.05 }];
      const zak = nebe, svit = b => vrstva(W, ob + 1, D, c => { c.drawImage(zak, 0, 0, W, H); c.globalCompositeOperation = 'lighter'; razitko(c, hal, mx, my, R * (3.0 + 2.9 * b), 0.24 + 0.24 * b); razitko(c, hal2, mx, my, R * (1.7 + 0.9 * b), 0.30 + 0.30 * b); }); nebe = svit(0); nebe2 = svit(1);
      for (const m of mr) { m.sw = Math.round(Math.max(W, H * 1.3) * m.s * D) / D; const z = m.p; m.p = vrstva(m.sw, H * m.h, D, c => { c.imageSmoothingQuality = 'high'; c.drawImage(z, 0, 0, m.sw, H * m.h); }); }
      skrz = zareNa(R * 3.4, D, [190, 200, 255], 2.4); more = vrstva(W, H - ob, D, c => { c.fillStyle = svisly(c, 0, H - ob, [[0, '#4a4a74'], [0.12, '#2a3056'], [0.5, '#151c3a'], [1, '#080c1e']]); c.fillRect(0, 0, W, H - ob); });
      const lz = lu; lu = vrstva(R * 2, R * 2, D, c => c.drawImage(lz, 0, 0, R * 2, R * 2));
      hory = vrstva(W, H, D, c => { const h1 = hrebeny(W, ob, H * 0.07, 123, 3.4), okno = x => hl(0.10, 0.42, Math.abs(x / W - 0.5)); c.fillStyle = '#232748'; c.beginPath(); c.moveTo(0, ob); h1.forEach((y, i) => c.lineTo(i * 4, ob - (ob - y) * okno(i * 4))); c.lineTo(W, ob); c.closePath(); c.fill(); });
      zr = Array.from({ length: Math.round(170) }, (_, i) => { const k = Math.pow(i / 170, 1.5); return { k, x: (rn() + rn() + rn()) / 1.5 - 1, f: rn() * TAU, v: 0.6 + rn() * 1.2 }; });
    },
    kresli(c, s) {
      const t = s.t, b = s.dech; c.globalAlpha = 1; kop(c, nebe, 0, 0, D); kop(c, nebe2, 0, 0, D, b); kop(c, lu, mx - R, my - R, D, 0.90 + 0.10 * b);
      mr.forEach((m, j) => { const x = -((t * m.v + j * 230) % m.sw); for (let k = 0; k < 3; k++) if (x + k * m.sw < W) kop(c, m.p, x + k * m.sw, H * (m.y + 0.016 * b * (j + 1) * (j ? 1 : -1)), D, 1); });
      c.globalCompositeOperation = 'lighter'; kop(c, skrz, mx - R * 3.4, my - R * 3.4, D, 0.05 + 0.27 * b); c.globalCompositeOperation = 'source-over';   // světlo skrz mraky
      kop(c, hory, 0, 0, D, 1); kop(c, more, 0, ob, D);
      c.globalCompositeOperation = 'lighter'; const vj = H - ob, si = 0.35 + 0.65 * b;
      for (const z of zr) { const a = (0.5 + 0.5 * Math.sin(t * z.v * 1.3 + z.f)) * si * (0.75 - 0.4 * z.k), sir = R * (0.35 + 1.7 * z.k) * (0.65 + 0.5 * b), x = mx + z.x * sir + Math.sin(t * 0.4 + z.f) * 4; c.fillStyle = `rgba(255,236,206,${a.toFixed(3)})`; c.beginPath(); c.ellipse(x, ob + 2 + z.k * vj * 0.98, 4 + 24 * z.k, 0.7 + 2.1 * z.k, 0, 0, TAU); c.fill(); }
      c.globalAlpha = 1; for (let i = 0; i < 46; i++) { const k = Math.pow((i * 0.381966) % 1, 1.3), a = Math.sin(t * 0.6 + i * 1.9) * 0.5 + 0.2; if (a <= 0) continue; c.fillStyle = `rgba(150,160,214,${(a * 0.16).toFixed(3)})`; c.beginPath(); c.ellipse(((i * 0.618034) % 1) * W, ob + 3 + k * vj, 14 + 60 * k, 0.7 + 1.5 * k, 0, 0, TAU); c.fill(); }
      c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(214,206,232,.28)'; c.fillRect(0, ob - 0.6, W, 1.2);
    },
  };
}

/* ==================================================================
   MEDÚZA – zvon se s nádechem rozevře, s výdechem stáhne
   ================================================================== */
function meduza() {
  let W, H, D, poz, paprsky, plank, gl, bod, R, okr;
  function telo(c, x, y, R, s, t, al, naklon, detail) {
    const b = s.pred(0), W2 = R * (0.74 + 0.34 * b), V = R * (1.02 - 0.22 * b); c.save(); c.translate(x, y); c.rotate(naklon); c.globalAlpha = al; c.globalCompositeOperation = 'lighter';
    // ramena a vlákna – vlní se se zpožděním za zvonem
    const nv = detail ? 26 : 10, N = detail ? 13 : 7; c.lineCap = 'round';
    for (let i = 0; i < nv; i++) {
      const u = i / (nv - 1) * 2 - 1, x0 = u * W2 * 0.93, L = R * (2.0 + 0.9 * Math.sin(i * 2.7) ) * (1.06 - 0.10 * b); c.strokeStyle = `rgba(${i % 3 ? '150,190,255' : '255,170,220'},${(0.30 - 0.10 * Math.abs(u)).toFixed(3)})`; c.lineWidth = Math.max(0.6, R * 0.008); c.beginPath(); c.moveTo(x0, 0);
      let px = x0, py = 0; for (let k = 1; k <= N; k++) { const q = k / N, bz = s.pred(q * 1.6), X = x0 * lerp(1, 0.62 + 0.62 * bz, q) + R * (0.05 + 0.13 * q) * Math.sin(q * 5 - t * 0.9 + i * 0.6) * q, Y = q * L; c.quadraticCurveTo(px, py, (px + X) / 2, (py + Y) / 2); px = X; py = Y; } c.stroke();
    }
    const nr = detail ? 5 : 3, M = detail ? 40 : 14; for (let i = 0; i < nr; i++) {
      const u = (i / (nr - 1) * 2 - 1) * 0.30, L = R * (1.75 + 0.25 * Math.sin(i * 4)); const le = [], pr = [];
      for (let k = 0; k <= M; k++) { const q = k / M, bz = s.pred(q * 1.2), X = u * R * (1 + q * 0.5 * bz) + R * 0.16 * q * Math.sin(q * 4.2 - t * 0.7 + i * 1.3), Y = -R * 0.06 + q * L, w = R * 0.085 * Math.min(1, q * 7) * Math.pow(1 - q, 0.6), vl = Math.sin(q * 30 + i * 2 - t * 0.8); le.push([X - w * (1 + 0.55 * vl), Y]); pr.push([X + w * (1 + 0.55 * Math.sin(q * 30 + i * 2 + 2 - t * 0.8)), Y]); }
      const g = c.createLinearGradient(0, 0, 0, L); g.addColorStop(0, 'rgba(255,170,206,.30)'); g.addColorStop(0.5, 'rgba(206,130,236,.22)'); g.addColorStop(1, 'rgba(120,130,255,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(le[0][0], le[0][1]); const hl3 = p => { for (let k = 1; k < p.length - 1; k++) c.quadraticCurveTo(p[k][0], p[k][1], (p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2); }; hl3(le); hl3(pr.reverse()); c.closePath(); c.fill(); if (detail) { c.strokeStyle = 'rgba(255,220,240,.22)'; c.lineWidth = 1; c.stroke(); }
    }
    // zvon: vnitřek (spodní ústí), kupole, kanálky, lem
    const lem = V * 0.20, zvon = k => { c.beginPath(); c.moveTo(-W2 * k, 0); c.bezierCurveTo(-W2 * 1.10 * k, -V * 0.62 * k, -W2 * 0.62 * k, -V * 1.02 * k, 0, -V * 1.02 * k); c.bezierCurveTo(W2 * 0.62 * k, -V * 1.02 * k, W2 * 1.10 * k, -V * 0.62 * k, W2 * k, 0); };
    zvon(1); c.quadraticCurveTo(0, lem * 1.5, -W2, 0); let g = c.createRadialGradient(0, -V * 0.42, R * 0.05, 0, -V * 0.35, W2 * 1.18); const j = 0.5 + 0.32 * b;
    g.addColorStop(0, `rgba(255,186,214,${(0.50 * j).toFixed(3)})`); g.addColorStop(0.42, `rgba(176,120,226,${(0.34 * j).toFixed(3)})`); g.addColorStop(0.78, `rgba(84,120,232,${(0.32 * j).toFixed(3)})`); g.addColorStop(0.95, 'rgba(150,214,255,.52)'); g.addColorStop(1, 'rgba(180,230,255,.30)'); c.fillStyle = g; c.fill();
    c.save(); zvon(0.985); c.quadraticCurveTo(0, lem * 1.4, -W2, 0); c.clip();
    c.lineWidth = Math.max(0.7, R * 0.010); c.strokeStyle = 'rgba(214,206,255,.20)'; c.beginPath(); const nk = detail ? 17 : 7; for (let i = 0; i < nk; i++) { const u = i / (nk - 1) * 2 - 1; c.moveTo(u * W2 * 0.10, -V * 0.98); c.bezierCurveTo(u * W2 * 0.72, -V * 0.9, u * W2 * 1.04, -V * 0.5, u * W2 * 0.98, lem * 0.6 * (1 - u * u)); } c.stroke();
    for (const [gx, gy, gr, ga] of [[-0.31, -0.63, 0.066, 0.20], [0.31, -0.63, 0.066, 0.20], [-0.14, -0.50, 0.10, 0.34], [0.15, -0.50, 0.10, 0.34]]) { const rr = R * gr * (0.94 + 0.12 * b), X = gx * W2, Y = gy * V; c.strokeStyle = `rgba(255,160,130,${ga})`; c.lineWidth = R * gr * 0.30; c.beginPath(); c.ellipse(X, Y, rr, rr * 0.70, 0, 0, TAU); c.stroke(); c.fillStyle = `rgba(255,150,180,${ga * 0.4})`; c.fill(); }
    g = c.createLinearGradient(-W2, -V, W2 * 0.3, -V * 0.2); g.addColorStop(0, 'rgba(220,240,255,0)'); g.addColorStop(0.42, 'rgba(228,244,255,.26)'); g.addColorStop(0.62, 'rgba(220,240,255,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(-W2 * 0.36, -V * 0.70, W2 * 0.40, V * 0.17, -0.55, 0, TAU); c.fill(); c.restore();
    c.strokeStyle = 'rgba(196,236,255,.62)'; c.lineWidth = Math.max(0.8, R * 0.013); zvon(1); c.stroke();
    // lem se zoubky a světélky
    c.strokeStyle = 'rgba(200,232,255,.50)'; c.beginPath(); const nz = detail ? 24 : 12; for (let i = 0; i < nz; i++) { const a = i / nz * Math.PI, a2 = (i + 1) / nz * Math.PI, am = (a + a2) / 2; if (!i) c.moveTo(W2, 0); c.quadraticCurveTo(Math.cos(am) * W2 * 1.02, Math.sin(am) * lem + R * 0.055, Math.cos(a2) * W2, Math.sin(a2) * lem * 0.86); } c.stroke();
    for (let i = 1; i < nz; i++) { const a = i / nz * Math.PI; razitko(c, bod, Math.cos(a) * W2, Math.sin(a) * lem * 0.86, R * 0.045 * (0.8 + 0.5 * b), al * (0.4 + 0.6 * b)); }
    c.restore();
  }
  return {
    priprav(w, h, d) {
      W = w; H = h; D = d; const rn = nahoda(31), S = sumik(32); R = Math.min(H * 0.21, W * 0.26);
      poz = vrstva(W, H, D, c => {
        c.fillStyle = svisly(c, 0, H, [[0, '#1c7690'], [0.18, '#0f5478'], [0.5, '#0a2c56'], [0.8, '#07173a'], [1, '#040b22']]); c.fillRect(0, 0, W, H);
        const m = zare(256, [150, 236, 240], 1.9); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.5; c.drawImage(m, W * 0.02, -H * 0.62, W * 0.96, H * 1.1);
        const st = poBodech(256, 160, (x, y, o) => { const v = S.fbm(x / 40, y / 34, 4, 512); o[0] = 60; o[1] = 150; o[2] = 200; o[3] = 60 * clamp((v - 0.5) * 3.4, 0, 1) * (1 - y / 190); }); c.globalAlpha = 1; c.imageSmoothingQuality = 'high'; c.drawImage(st, 0, 0, W, H); c.globalCompositeOperation = 'source-over';
        // skály a chaluhy v hloubce
        for (let v = 0; v < 2; v++) { const p = hrebeny(W, H * 1.02, H * (v ? 0.13 : 0.22), 130 + v, v ? 5 : 3.2), ok = x => 0.25 + 0.75 * hl(0.08, 0.5, Math.abs(x / W - 0.5)); c.fillStyle = v ? '#030a1c' : '#07183a'; c.beginPath(); c.moveTo(0, H); p.forEach((y, i) => c.lineTo(i * 4, H * 1.02 - (H * 1.02 - y) * ok(i * 4))); c.lineTo(W, H); c.closePath(); c.fill(); }
        const vi = c.createRadialGradient(W / 2, H * 0.4, H * 0.25, W / 2, H * 0.4, Math.hypot(W, H) * 0.62); vi.addColorStop(0, 'rgba(2,6,20,0)'); vi.addColorStop(1, 'rgba(2,6,20,.6)'); c.fillStyle = vi; c.fillRect(0, 0, W, H);
      });
      const pp = vrstva(W, H, 0.35, c => { for (let i = 0; i < 9; i++) { const x = W * (0.12 + 0.76 * rn()), s = W * (0.02 + rn() * 0.05), k = (x - W / 2) * 0.9; const g = svisly(c, 0, H * 0.85, [[0, 'rgba(170,240,246,.30)'], [1, 'rgba(120,210,240,0)']]); c.fillStyle = g; c.beginPath(); c.moveTo(x - s * 0.4, -5); c.lineTo(x + s * 0.4, -5); c.lineTo(x + k + s * 1.6, H * 0.85); c.lineTo(x + k - s * 1.6, H * 0.85); c.closePath(); c.fill(); } }); const pz = rozmaz(pp, 6); okr = 0.05; paprsky = [0.44, 0.24].map((al, i) => vrstva(W * 1.1, H * 0.9, D, c => { c.imageSmoothingQuality = 'high'; c.globalAlpha = al; if (i) { c.translate(W * 1.1, 0); c.scale(-1, 1); } c.drawImage(pz, i ? -W * 0.08 : 0, i ? -H * 0.05 : 0, W * (i ? 1.26 : 1.1), H * (i ? 1.08 : 1)); }));
      gl = zareNa(R * 2.6, D, [150, 120, 250], 2.1); bod = zare(24, [200, 240, 255], 1.8);
      plank = Array.from({ length: W < 700 ? 60 : 110 }, () => ({ x: rn(), y: rn(), z: 0.25 + rn() * 0.75, a: rn() * TAU, r: 0.8 + rn() * 2.4 }));
    },
    kresli(c, s) {
      const t = s.t, b = s.dech; c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; kop(c, poz, 0, 0, D);
      c.globalCompositeOperation = 'lighter'; kop(c, paprsky[0], W * okr * (Math.sin(t * 0.10) - 1), 0, D, 0.66 + 0.16 * Math.sin(t * 0.23) + 0.18 * b); kop(c, paprsky[1], W * okr * (Math.sin(t * 0.07 + 2) - 1), 0, D, 0.7 + 0.3 * Math.sin(t * 0.17 + 1));
      const pl = (z0, z1) => { for (const p of plank) { if (p.z < z0 || p.z >= z1) continue; const y = ((p.y + t * 0.0045 * p.z + 0.02 * (1 - b) * p.z) % 1.1) - 0.05, x = p.x + 0.012 * Math.sin(t * 0.21 + p.a); razitko(c, bod, x * W, y * H, p.r * (1 + 2.2 * p.z), 0.16 + 0.34 * p.z * (0.6 + 0.4 * Math.sin(t * 0.7 + p.a))); } };
      pl(0, 0.6);
      const jina = z => ({ pred: q => { const k = Math.sin((t - q) * TAU / 9.5 + z); return 0.5 + 0.5 * k; } });
      telo(c, W * (0.17 + 0.012 * Math.sin(t * 0.11)), H * (0.30 + 0.02 * Math.sin(t * 0.17)), R * 0.27, jina(1), t, 0.42, 0.16, false); telo(c, W * (0.85 + 0.012 * Math.sin(t * 0.09 + 1)), H * (0.21 + 0.02 * Math.sin(t * 0.13 + 2)), R * 0.19, jina(3.4), t + 9, 0.32, -0.12, false); telo(c, W * (0.77 + 0.01 * Math.sin(t * 0.1 + 4)), H * (0.60 + 0.02 * Math.sin(t * 0.15 + 1)), R * 0.15, jina(5), t + 4, 0.24, 0.1, false);
      const y = H * (0.44 - 0.030 * s.pred(0.5)); c.globalCompositeOperation = 'lighter'; kop(c, gl, W / 2 - R * 2.6, y - R * 2.9, D, 0.12 + 0.24 * b); c.globalAlpha = 1;
      telo(c, W / 2 + R * 0.05 * Math.sin(t * 0.19), y, R, s, t, 1, 0.035 * Math.sin(t * 0.23), true);
      c.globalCompositeOperation = 'lighter'; pl(0.6, 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    },
  };
}

window.DECH_SCENY = [
  { id: 'leknin', nazev: '🪷 Leknín', vytvor: leknin, zvuk: { cvrcci: 0.16, reka: 0.10 }, hudba: { stupnice: 'zen', zaklad: 57, hustota: 0.55, nastroje: ['harfa', 'fletna'] } },
  { id: 'vlna', nazev: '🌊 Vlna', vytvor: vlna, zvuk: { vlny: 0.42 }, priliv: 0.24, hudba: { stupnice: 'pentaDur', zaklad: 60, hustota: 0.5, nastroje: ['harfa', 'kalimba'] } },
  { id: 'zare', nazev: '🌌 Polární záře', vytvor: zareNoc, zvuk: { vitr: 0.26 }, hudba: { stupnice: 'lydicka', zaklad: 55, hustota: 0.5, nastroje: ['sklo', 'harfa'] } },
  { id: 'mesic', nazev: '🌕 Měsíc', vytvor: mesic, zvuk: { vlny: 0.20, cvrcci: 0.05 }, hudba: { stupnice: 'dorska', zaklad: 55, hustota: 0.5, nastroje: ['harfa', 'misa'] } },
  { id: 'meduza', nazev: '🪼 Medúza', vytvor: meduza, zvuk: { vlny: 0.07 }, hudba: { stupnice: 'lydicka', zaklad: 53, hustota: 0.7, nastroje: ['sklo', 'fletna'] } },
];
})();
