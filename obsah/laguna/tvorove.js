/* ============================================================
   tvorove.js – kresba mořských tvorů pro Lagunu (LagunaTvorove)
   kresli(c, d, p, st) – tvor d v jednotkách délky těla (1 = d.len), hlavou doprava, střed těla v počátku.
     p = fáze pohybu 0–1 (smyčka navazuje), st = {px: délka v bodech, nafuk 0–1, faze2: vybarvení 0/1}
   OBAL[tvar] = [x0, y0, x1, y1] – kam až kresba sahá (pro předkreslené snímky)
   ============================================================ */
(function () {
'use strict';
const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;
const pamet = new Map();
function rgb(b) {
  let v = pamet.get(b); if (v) return v;
  if (b[0] === '#') { const n = parseInt(b.slice(1), 16); v = [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  else v = b.match(/[\d.]+/g).slice(0, 3).map(Number);
  if (pamet.size > 4000) pamet.clear();
  pamet.set(b, v); return v;
}
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return `rgb(${Math.round(p[0] + (q[0] - p[0]) * t)},${Math.round(p[1] + (q[1] - p[1]) * t)},${Math.round(p[2] + (q[2] - p[2]) * t)})`; };
const tmav = (b, t) => mix(b, '#04101c', t), svet = (b, t) => mix(b, '#ffffff', t);
const alfa = (b, a) => { const p = rgb(b); return `rgba(${p[0]},${p[1]},${p[2]},${a})`; };
/* hladká křivka body (Catmull–Rom); navaz = pokračuje v rozdělané cestě */
function krivka(c, b, zavri, navaz) {
  const n = b.length, B = i => zavri ? b[(i + n) % n] : b[i < 0 ? 0 : i >= n ? n - 1 : i];
  if (!navaz) { c.beginPath(); c.moveTo(b[0][0], b[0][1]); } else c.lineTo(b[0][0], b[0][1]);
  for (let i = 0; i < (zavri ? n : n - 1); i++) {
    const p0 = B(i - 1), p1 = B(i), p2 = B(i + 1), p3 = B(i + 2);
    c.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (zavri) c.closePath();
}
/* pás proměnné šířky podél křivky f(u) → [x, y]; w(u) = poloviční šířka */
function pas(c, f, w, n = 16) {
  const a = [], b = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, p = f(u), q = f(Math.min(1, u + 0.02)), o = f(Math.max(0, u - 0.02)), dx = q[0] - o[0], dy = q[1] - o[1], d = Math.hypot(dx, dy) || 1, s = w(u);
    a.push([p[0] - dy / d * s, p[1] + dx / d * s]); b.push([p[0] + dy / d * s, p[1] - dx / d * s]);
  }
  c.beginPath(); c.moveTo(a[0][0], a[0][1]); for (const q of a) c.lineTo(q[0], q[1]); for (let i = n; i >= 0; i--) c.lineTo(b[i][0], b[i][1]); c.closePath();
}
const kruh = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };
const elipsa = (c, x, y, a, b, u = 0) => { c.beginPath(); c.ellipse(x, y, a, b, u, 0, TAU); };
const svisle = (c, y0, y1, ...st) => { const g = c.createLinearGradient(0, y0, 0, y1); st.forEach(([o, b]) => g.addColorStop(o, b)); return g; };
const nah = i => { const v = sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };   // stálá „náhoda“ podle čísla
function oko(c, x, y, r, duha = '#f4efe0', zor = '#0a0d12') {
  c.fillStyle = 'rgba(0,0,0,.35)'; kruh(c, x, y, r * 1.22); c.fill();
  c.fillStyle = duha; kruh(c, x, y, r); c.fill();
  c.fillStyle = zor; kruh(c, x + r * 0.08, y, r * 0.62); c.fill();
  c.fillStyle = '#fff'; kruh(c, x - r * 0.2, y - r * 0.3, r * 0.26); c.fill();
}

/* ================= RYBA: obrys z profilu, ploutve, kresba, stínování ================= */
// násobky poloviční výšky těla; u = 0 čumák … 1 kořen ocasu
const PROFILY = {
  klasik:  [[0, 0.03], [0.06, 0.36], [0.17, 0.74], [0.36, 1], [0.58, 0.9], [0.8, 0.48], [1, 0.22]],
  bricho:  [[0, 0.03], [0.06, 0.3], [0.18, 0.7], [0.4, 1], [0.6, 0.88], [0.82, 0.42], [1, 0.2]],
  stihle:  [[0, 0.04], [0.08, 0.45], [0.22, 0.86], [0.42, 1], [0.64, 0.82], [0.84, 0.42], [1, 0.24]],
  disk:    [[0, 0.02], [0.07, 0.2], [0.17, 0.62], [0.36, 0.98], [0.6, 1], [0.84, 0.52], [1, 0.14]],
  kanic:   [[0, 0.05], [0.08, 0.42], [0.2, 0.76], [0.36, 1], [0.6, 0.94], [0.82, 0.58], [1, 0.36]],
  celist:  [[0, 0.16], [0.06, 0.5], [0.2, 0.86], [0.38, 1], [0.6, 0.9], [0.82, 0.52], [1, 0.32]],
  kosoctverec: [[0, 0.03], [0.1, 0.3], [0.28, 0.76], [0.46, 1], [0.62, 0.9], [0.82, 0.42], [1, 0.18]],
  papousek:[[0, 0.12], [0.05, 0.46], [0.15, 0.8], [0.34, 1], [0.58, 0.92], [0.8, 0.54], [1, 0.32]],
  strelec: [[0, 0.02], [0.15, 0.24], [0.36, 0.56], [0.56, 0.9], [0.7, 0.84], [0.86, 0.44], [1, 0.24]],
  stika:   [[0, 0.1], [0.1, 0.44], [0.24, 0.8], [0.45, 1], [0.68, 0.92], [0.88, 0.58], [1, 0.42]],
  lezec:   [[0, 0.3], [0.05, 0.82], [0.13, 1], [0.32, 0.86], [0.6, 0.7], [0.85, 0.48], [1, 0.34]],
  zralokH: [[0, 0.02], [0.07, 0.34], [0.2, 0.74], [0.38, 1], [0.6, 0.78], [0.82, 0.36], [1, 0.16]],
  zralokD: [[0, 0.02], [0.05, 0.3], [0.16, 0.66], [0.38, 0.92], [0.6, 0.72], [0.82, 0.32], [1, 0.14]],
};
function profil(pr, u) {
  const P = PROFILY[pr]; let i = 1; while (i < P.length - 1 && u > P[i][0]) i++;
  const a = P[i - 1], b = P[i], o = P[i - 2] || a, z = P[i + 1] || b, d = b[0] - a[0], t = Math.max(0, Math.min(1, (u - a[0]) / d));
  const m0 = P[i - 2] ? (b[1] - o[1]) / (b[0] - o[0]) * d : (b[1] - a[1]) * 1.9, m1 = P[i + 1] ? (z[1] - a[1]) / (z[0] - a[0]) * d : b[1] - a[1], t2 = t * t, t3 = t2 * t;
  return Math.max(0, (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * m1);
}
function telo(o, p) {
  const X0 = o.x0 === undefined ? 0.5 : o.x0, X1 = o.x1 === undefined ? -0.29 : o.x1, H = o.h / 2, A = o.vlna === undefined ? 0.045 : o.vlna;
  const vl = x => { const q = Math.max(0, (0.28 - x) / 0.57); return A * q * q * sin(TAU * p + x * 4.2); };
  const U = x => Math.max(0, Math.min(1, (X0 - x) / (X0 - X1)));
  return { X0, X1, H, vl, h: x => -H * profil(o.prH || 'klasik', U(x)) * (o.nah || 1) + vl(x), d: x => H * profil(o.prD || o.prH || 'bricho', U(x)) * (o.dol || 1) + vl(x) };
}
function cestaTela(c, T, n = 30) {
  c.beginPath(); c.moveTo(T.X0, T.vl(T.X0));
  for (let i = 0; i <= n; i++) { const x = T.X0 + (T.X1 - T.X0) * i / n; c.lineTo(x, T.h(x)); }
  for (let i = n; i >= 0; i--) { const x = T.X0 + (T.X1 - T.X0) * i / n; c.lineTo(x, T.d(x)); }
  c.closePath();
}
/* hřbetní/řitní ploutev: a → b podél obrysu, v = výška, strana −1 nahoře, 1 dole */
function ploutev(c, T, a, b, v, strana, typ, barva, p, okraj) {
  const obr = strana < 0 ? T.h : T.d, n = 14, h = [], zakl = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = a + (b - a) * u; zakl.push([x, obr(x) - strana * 0.012]);
    let e = typ === 'trny' ? (u < 0.55 ? 0.72 + 0.16 * (i % 2) : 0.98 - Math.pow((u - 0.72) / 0.42, 2) * 0.7) * Math.min(1, u * 9)
      : typ === 'vlajka' ? Math.pow(1 - u, 1.6) * Math.min(1, u * 7) * 1.05 + 0.16 * (1 - u)
      : typ === 'plna' ? Math.min(1, u * 7) * Math.min(1, (1 - u) * 5) * 0.95
      : typ === 'zadni' ? sin(PI * Math.pow(u, 1.9)) : sin(PI * Math.pow(u, 0.75));
    h.push([x - v * 0.28 * u - v * e * 0.18, obr(x) + strana * v * e + sin(TAU * p - u * 4) * v * 0.07 * u]);
  }
  c.beginPath(); c.moveTo(zakl[0][0], zakl[0][1]); for (const q of h) c.lineTo(q[0], q[1]); for (let i = n; i >= 0; i--) c.lineTo(zakl[i][0], zakl[i][1]); c.closePath();
  c.fillStyle = barva; c.fill();
  c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 0.006; c.beginPath();
  for (let i = 1; i < n; i++) { c.moveTo(zakl[i][0], zakl[i][1]); c.lineTo(h[i][0], h[i][1]); } c.stroke();
  if (okraj) { c.strokeStyle = okraj; c.lineWidth = 0.014; c.beginPath(); h.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.stroke(); }
}
function ocas(c, T, typ, v, barva, okraj, delka = 0.2) {
  const x = T.X1 + 0.015, z = (T.d(T.X1) - T.h(T.X1)) / 2, e = T.X1 - delka, y0 = T.vl(T.X1), y1 = T.vl(e) * 1.15, ym = T.vl(e + delka * 0.4);
  c.beginPath(); c.moveTo(x, y0 - z);
  if (typ === 'vidlice' || typ === 'lyra' || typ === 'srpek') {
    const zar = typ === 'srpek' ? 0.34 : typ === 'lyra' ? 0.62 : 0.56, pr = typ === 'lyra' ? 0.04 : 0;
    c.quadraticCurveTo(T.X1 - delka * 0.35, y0 - v * 0.75, e - pr, y1 - v);
    c.quadraticCurveTo(e + delka * zar * 0.9, ym - v * 0.3, e + delka * zar, ym);
    c.quadraticCurveTo(e + delka * zar * 0.9, ym + v * 0.3, e - pr, y1 + v);
    c.quadraticCurveTo(T.X1 - delka * 0.35, y0 + v * 0.75, x, y0 + z);
  } else if (typ === 'vejir') {
    c.bezierCurveTo(T.X1 - delka * 0.3, y0 - v * 0.9, e + delka * 0.12, y1 - v * 1.05, e, y1 - v * 0.45);
    c.quadraticCurveTo(e - delka * 0.06, y1, e, y1 + v * 0.45);
    c.bezierCurveTo(e + delka * 0.12, y1 + v * 1.05, T.X1 - delka * 0.3, y0 + v * 0.9, x, y0 + z);
  } else { c.lineTo(e, y1 - v); c.quadraticCurveTo(e + delka * 0.12, y1, e, y1 + v); c.lineTo(x, y0 + z); }
  c.closePath(); c.fillStyle = barva; c.fill();
  if (okraj) { c.strokeStyle = okraj; c.lineWidth = 0.014; c.stroke(); }
  c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 0.006; c.beginPath();
  for (let i = -3; i <= 3; i++) { c.moveTo(x, y0 + z * i / 4); c.lineTo(e + delka * (typ === 'vejir' ? 0.08 : 0.2 + 0.32 * (1 - Math.abs(i) / 3)), y1 + v * i / 3.6); } c.stroke();
}
function prsni(c, x, y, d, sir, uhel, barva, okraj) {
  c.save(); c.translate(x, y); c.rotate(uhel); c.beginPath(); c.moveTo(0, 0);
  c.bezierCurveTo(-d * 0.3, -sir, -d * 0.9, -sir * 0.8, -d, -sir * 0.1); c.bezierCurveTo(-d * 0.9, sir * 0.6, -d * 0.4, sir * 0.5, 0, 0); c.closePath();
  c.fillStyle = barva; c.fill(); if (okraj) { c.strokeStyle = okraj; c.lineWidth = 0.01; c.stroke(); }
  c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 0.006; c.beginPath(); for (let i = 0; i < 4; i++) { c.moveTo(0, 0); c.lineTo(-d * 0.88, sir * (-0.55 + i * 0.27)); } c.stroke(); c.restore();
}
function supiny(c, T, px, barva, krok = 0.05) {
  if (px < 90) return;
  c.strokeStyle = barva; c.lineWidth = 0.005; c.beginPath();
  for (let i = 0, x = T.X0 - 0.2; x > T.X1; x -= krok, i++) for (let y = -T.H + (i % 2) * krok * 0.45; y < T.H; y += krok * 0.9) { c.moveTo(x + krok * 0.348, y + T.vl(x) - krok * 0.359); c.arc(x, y + T.vl(x), krok * 0.5, -0.8, 0.8); }
  c.stroke();
}
function ryba(c, d, p, o, st) {
  const T = telo(o, p), [b1, b2] = d.b, px = st.px || 100, hrb = o.hrb || tmav(b1, 0.3), bri = o.bri || svet(b1, 0.45), pl = o.pl || tmav(b1, 0.12);
  const mav = sin(TAU * p * (o.mav || 1));
  if (o.prsni !== 0) prsni(c, 0.2, 0.05 * o.h + 0.02, 0.13, 0.06, 0.95 + mav * 0.3, tmav(pl, 0.35));
  ocas(c, T, o.ocas || 'vidlice', o.ocasV || 0.15, o.ocasB || pl, o.ocasO, o.ocasD);
  for (const f of o.pl2 || []) ploutev(c, T, f[0], f[1], f[2], f[3], f[4], f[5] || pl, p, f[6]);
  if (o.bris) prsni(c, 0.12, T.d(0.12) - 0.02, o.bris, o.bris * 0.35, -0.75 - mav * 0.12, o.brisB || pl, o.brisO);
  cestaTela(c, T); c.fillStyle = svisle(c, -T.H, T.H, [0, hrb], [0.34, b1], [0.62, mix(b1, bri, 0.35)], [1, bri]); c.fill();
  c.save(); c.clip();
  if (!o.bezSupin) supiny(c, T, px, alfa(tmav(b1, 0.7), 0.16), o.supina || 0.05);
  if (o.vzor) o.vzor(c, T, b1, b2, p, px);
  c.fillStyle = svisle(c, -T.H, T.H, [0, 'rgba(4,16,40,.34)'], [0.3, 'rgba(4,16,40,0)'], [0.75, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,.2)']); c.fillRect(-0.5, -T.H * 1.4, 1.1, T.H * 2.8);
  c.fillStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.ellipse(0.1, -T.H * 0.52, 0.27, T.H * 0.13, 0.05, 0, TAU); c.fill();
  c.restore();
  const g = o.zabra === undefined ? 0.23 : o.zabra;   // skřele, tlamka, oko
  if (g) { c.strokeStyle = alfa(tmav(b1, 0.75), 0.4); c.lineWidth = 0.009; c.beginPath(); c.arc(g + 0.055, 0.01, T.H * 0.62, PI * 0.72, PI * 1.24); c.stroke(); }
  c.strokeStyle = 'rgba(20,8,8,.55)'; c.lineWidth = 0.009; c.beginPath(); const tl = o.tlama || 0.05; c.moveTo(T.X0 - 0.004, 0.012); c.quadraticCurveTo(T.X0 - tl * 0.6, 0.02, T.X0 - tl, 0.02 + tl * (o.usmev || 0.35)); c.stroke();
  cestaTela(c, T); c.strokeStyle = alfa(tmav(hrb, 0.6), 0.5); c.lineWidth = 0.007; c.stroke();
  if (o.oko !== 0) { const ex = o.okoX || 0.36, ey = o.okoY || -0.05; oko(c, ex, ey + T.vl(ex), o.oko || 0.026, o.duha); }
  if (o.prsni !== 0) prsni(c, o.prsX || 0.17, o.prsY === undefined ? T.H * 0.22 : o.prsY, o.prsD || 0.14, o.prsS || 0.055, 0.42 + mav * 0.34, alfa(o.prsB || pl, 0.86), o.prsO);
  if (o.navic) o.navic(c, T, p, px);
}
const pruhSvisly = (c, T, x, w, barva, posun = 0) => { c.fillStyle = barva; c.beginPath(); const H = T.H * 1.4, v = T.vl(x); c.moveTo(x - w / 2 + posun, -H + v); c.quadraticCurveTo(x - w * 0.4, v, x - w / 2 + posun, H + v); c.lineTo(x + w / 2 + posun, H + v); c.quadraticCurveTo(x + w * 0.6, v, x + w / 2 + posun, -H + v); c.closePath(); c.fill(); };
const skvrny = (c, T, n, r0, r1, barva, sem = 0) => { c.fillStyle = barva; for (let i = 0; i < n; i++) { const x = T.X1 + (T.X0 - T.X1) * nah(i * 3 + sem), y = (nah(i * 3 + 1 + sem) * 2 - 1) * T.H * 0.92, r = r0 + (r1 - r0) * nah(i * 3 + 2 + sem); c.beginPath(); c.ellipse(x, y + T.vl(x), r, r * 0.8, nah(i) * 3, 0, TAU); c.fill(); } };

const RYBY = {
  sardinka: { h: 0.24, prH: 'stihle', ocasV: 0.12, hrb: '#2c6c8c', bri: '#f4fbff', pl: '#9db4c0', oko: 0.032, okoX: 0.4, okoY: -0.012, bezSupin: true, prsD: 0.08, pl2: [[0.06, -0.08, 0.07, -1, 'vlajka'], [-0.12, -0.24, 0.03, 1, 'plna']],
    vzor(c, T) { c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(-0.4, -0.005, 0.8, 0.03); c.fillStyle = 'rgba(20,60,90,.6)'; for (let i = 0; i < 6; i++) { kruh(c, 0.18 - i * 0.075, -0.03 + T.vl(0.18 - i * 0.075), 0.011); c.fill(); } } },
  serzant: { h: 0.52, prH: 'disk', ocasV: 0.19, hrb: '#d9c22c', bri: '#f6f9f2', pl: '#a9ac8c', bris: 0.12, pl2: [[0.2, -0.24, 0.1, -1, 'trny', '#b9a83a'], [0, -0.24, 0.1, 1, 'zadni', '#9aa08a']],
    vzor(c, T) { c.fillStyle = svisle(c, -T.H, T.H, [0, '#ecd42f'], [0.38, '#e9e06a'], [0.56, '#eef2ea'], [1, '#fbfdf8']); c.fillRect(-0.5, -T.H, 1.1, T.H * 2); [0.25, 0.12, -0.01, -0.14, -0.26].forEach((x, i) => pruhSvisly(c, T, x, 0.05 - i * 0.003, '#16181d', -0.01)); } },
  papousek: { h: 0.38, prH: 'papousek', ocas: 'srpek', ocasV: 0.17, ocasB: '#2f9fd0', ocasO: '#f48ab0', hrb: '#1f8f8c', bri: '#a9ecd2', pl: '#36a9c9', supina: 0.066, bris: 0.1, okoY: -0.075, okoX: 0.35, tlama: 0.03, prsB: '#f6c14f', pl2: [[0.22, -0.26, 0.075, -1, 'plna', '#f08ab0', '#2f9fd0'], [0, -0.26, 0.065, 1, 'plna', '#f08ab0', '#2f9fd0']],
    vzor(c, T, b1, b2, p, px) { c.strokeStyle = alfa(b2, 0.55); c.lineWidth = 0.009; const k = 0.062; c.beginPath(); for (let i = 0, x = 0.22; x > -0.3; x -= k, i++) for (let y = -T.H + (i % 2) * k * 0.5; y < T.H; y += k) { c.moveTo(x + k * 0.35, y - k * 0.42 + T.vl(x)); c.arc(x, y + T.vl(x), k * 0.55, -0.85, 0.85); } c.stroke();
      c.fillStyle = 'rgba(250,196,84,.85)'; elipsa(c, 0.33, 0.06, 0.11, 0.05, 0.25); c.fill(); c.strokeStyle = '#f0689c'; c.lineWidth = 0.016; for (const y of [-0.055, 0.015, 0.075]) { c.beginPath(); c.moveTo(0.48, y * 0.5); c.quadraticCurveTo(0.36, y, 0.24, y * 1.5); c.stroke(); } },
    navic(c) { c.fillStyle = '#e9fbf4'; c.beginPath(); c.moveTo(0.505, -0.022); c.quadraticCurveTo(0.53, 0, 0.5, 0.03); c.quadraticCurveTo(0.47, 0.02, 0.468, -0.01); c.closePath(); c.fill(); } },
  bodlok: { h: 0.47, prH: 'disk', nah: 0.97, ocas: 'rovny', ocasV: 0.17, ocasB: '#fbd63a', ocasO: '#10131c', hrb: '#1b45b8', bri: '#5f9cf2', pl: '#2456c8', okoX: 0.36, okoY: -0.07, zabra: 0.25, tlama: 0.03, prsB: '#f0c93a', pl2: [[0.24, -0.27, 0.05, -1, 'plna', '#2456c8', '#10131c'], [0.06, -0.27, 0.05, 1, 'plna', '#2456c8', '#10131c']],
    vzor(c, T) { c.fillStyle = '#0c1020'; krivka(c, [[0.33, -0.1], [0.2, -0.17], [0, -0.19], [-0.2, -0.12], [-0.32, -0.03], [-0.32, 0.04], [-0.16, 0.05], [0.02, 0.075], [0.13, 0.03], [0.11, -0.06], [0.22, -0.09]], true); c.fill(); c.fillStyle = '#3f7bea'; elipsa(c, -0.03, -0.025, 0.1, 0.045, -0.1); c.fill(); c.fillStyle = '#fbd63a'; c.beginPath(); c.moveTo(-0.32, -0.06); c.lineTo(-0.2, 0); c.lineTo(-0.32, 0.06); c.fill(); } },
  klaun: { h: 0.42, prH: 'kanic', ocas: 'vejir', ocasV: 0.14, ocasO: '#15120f', hrb: '#d9530c', bri: '#ffb04a', pl: '#ff7a1a', okoX: 0.37, okoY: -0.05, zabra: 0, prsD: 0.15, prsS: 0.085, prsO: '#15120f', mav: 2, bris: 0.13, brisO: '#15120f', pl2: [[0.18, -0.24, 0.1, -1, 'trny', '#ff7a1a', '#15120f'], [-0.02, -0.24, 0.09, 1, 'zadni', '#ff7a1a', '#15120f']],
    vzor(c, T) { for (const [x, w] of [[0.255, 0.085], [-0.01, 0.105], [-0.265, 0.06]]) { pruhSvisly(c, T, x, w + 0.034, '#15120f', 0.012); pruhSvisly(c, T, x, w, '#fbfaf4', 0.012); } } },
  kanic: { h: 0.4, prH: 'kanic', prD: 'celist', ocas: 'vejir', ocasV: 0.13, hrb: '#5d3823', bri: '#e2c6a2', oko: 0.024, okoX: 0.36, okoY: -0.075, duha: '#e9b949', tlama: 0.12, usmev: 0.45, zabra: 0.2, bris: 0.12, pl2: [[0.2, -0.25, 0.09, -1, 'trny'], [-0.06, -0.24, 0.08, 1, 'zadni']],
    vzor(c, T) { for (const x of [0.1, -0.06, -0.2]) pruhSvisly(c, T, x, 0.075, 'rgba(60,30,16,.28)'); skvrny(c, T, 70, 0.007, 0.014, '#f0dcc0'); } },
  kanicobr: { h: 0.44, prH: 'kanic', prD: 'celist', ocas: 'vejir', ocasV: 0.12, ocasD: 0.17, hrb: '#3f3d29', bri: '#c9c094', oko: 0.014, okoX: 0.37, okoY: -0.085, duha: '#d8b659', tlama: 0.15, usmev: 0.5, zabra: 0.18, prsD: 0.15, prsS: 0.08, bris: 0.1, vlna: 0.03, supina: 0.035, pl2: [[0.18, -0.26, 0.065, -1, 'trny'], [-0.08, -0.25, 0.07, 1, 'zadni']],
    vzor(c, T) { skvrny(c, T, 26, 0.02, 0.055, 'rgba(48,44,26,.32)', 5); skvrny(c, T, 90, 0.004, 0.009, 'rgba(28,24,14,.6)', 60); skvrny(c, T, 14, 0.012, 0.03, 'rgba(226,218,170,.22)', 90); } },
  ostenec: { h: 0.46, prH: 'kosoctverec', ocas: 'rovny', ocasV: 0.12, ocasD: 0.15, hrb: '#b9a57e', bri: '#fdf9ee', pl: '#d9cfb4', oko: 0.023, okoX: 0.21, okoY: -0.13, duha: '#d86a3a', zabra: 0, tlama: 0.03, bezSupin: true, prsX: 0.12, prsD: 0.08, prsS: 0.045, mav: 2, pl2: [[-0.06, -0.26, 0.12, -1, 'zadni', 'rgba(235,240,240,.85)'], [-0.06, -0.26, 0.11, 1, 'zadni', 'rgba(235,240,240,.85)'], [0.12, 0.02, 0.09, -1, 'vlajka', '#2a2a2e']],
    vzor(c, T) { c.fillStyle = '#23202a'; c.beginPath(); c.moveTo(0.2, -0.16); c.lineTo(0.14, 0.03); c.lineTo(-0.02, 0.18); c.lineTo(-0.16, 0.14); c.lineTo(-0.02, -0.02); c.lineTo(0.12, -0.18); c.closePath(); c.fill();
      c.strokeStyle = '#fdf6e4'; c.lineWidth = 0.022; for (const x of [-0.1, -0.01]) { c.beginPath(); c.moveTo(x + 0.1, 0.02); c.lineTo(x - 0.04, 0.17); c.stroke(); } c.strokeStyle = '#2f86e6'; c.lineWidth = 0.013; for (const x of [0, 0.024, 0.048]) { c.beginPath(); c.moveTo(0.205 - x, -0.2); c.lineTo(0.17 - x, 0.0); c.stroke(); }
      c.strokeStyle = '#f2c52e'; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0.49, 0.015); c.quadraticCurveTo(0.34, 0.075, 0.13, 0.05); c.stroke(); c.strokeStyle = '#2f86e6'; c.lineWidth = 0.01; c.beginPath(); c.moveTo(0.47, -0.005); c.quadraticCurveTo(0.34, 0.05, 0.15, 0.03); c.stroke(); c.fillStyle = '#23202a'; for (let i = 0; i < 3; i++) c.fillRect(-0.28, -0.028 + i * 0.022, 0.09, 0.009); } },
  mandarinka: { h: 0.36, prH: 'lezec', ocas: 'vejir', ocasV: 0.17, ocasD: 0.22, ocasB: '#e8641c', ocasO: '#1fa0e8', hrb: '#0f4fb0', bri: '#39c6a4', pl: '#e8641c', bezSupin: true, zabra: 0, oko: 0.036, okoX: 0.36, okoY: -0.13, duha: '#f26a2a', tlama: 0.03, prsD: 0.2, prsS: 0.13, prsB: '#1f8fe0', prsO: '#ff8a1a', bris: 0.2, brisB: '#2fb35a', brisO: '#ff8a1a', mav: 2, pl2: [[0.2, 0.0, 0.2, -1, 'vlajka', '#e8641c', '#1fa0e8'], [-0.02, -0.26, 0.13, -1, 'plna', '#e8641c', '#1fa0e8'], [0, -0.26, 0.1, 1, 'plna', '#1f7fd6', '#ff8a1a']],
    vzor(c, T) { for (const [w, b] of [[0.05, '#123a7a'], [0.032, '#ff8a1a']]) { c.strokeStyle = b; c.lineWidth = w; c.lineCap = 'round'; for (let i = 0; i < 6; i++) { const x = 0.3 - i * 0.115; c.beginPath(); c.moveTo(x, -0.2); c.bezierCurveTo(x - 0.1, -0.1, x + 0.05, -0.02, x - 0.06, 0.05); c.quadraticCurveTo(x - 0.1, 0.1, x - 0.02, 0.19); c.stroke(); } } c.fillStyle = '#54e08a'; for (let i = 0; i < 7; i++) { kruh(c, 0.4 - i * 0.1, 0.07 + (i % 2) * 0.04, 0.013); c.fill(); } } },
  strelec: { h: 0.4, prH: 'strelec', prD: 'bricho', ocas: 'rovny', ocasV: 0.13, hrb: '#a8ad8c', bri: '#ffffff', pl: '#c9c79a', okoX: 0.33, okoY: -0.015, oko: 0.034, tlama: 0.07, usmev: -0.35, pl2: [[-0.05, -0.24, 0.12, -1, 'zadni', '#3a3a34'], [-0.04, -0.25, 0.11, 1, 'zadni', '#c9c79a', '#3a3a34']],
    vzor(c, T) { [0.24, 0.1, -0.05, -0.2].forEach(x => { c.fillStyle = '#1d1f22'; c.beginPath(); c.moveTo(x + 0.045, -0.26); c.lineTo(x - 0.045, -0.26); c.quadraticCurveTo(x - 0.03, -0.02, x - 0.01, 0.035); c.quadraticCurveTo(x + 0.03, -0.04, x + 0.045, -0.26); c.fill(); }); } },
  chnapalm: { h: 0.37, prH: 'klasik', prD: 'celist', ocas: 'srpek', ocasV: 0.15, hrb: '#5c3a3a', bri: '#e9c0a4', pl: '#8d4f46', okoX: 0.35, okoY: -0.06, duha: '#e8a13a', tlama: 0.09, bris: 0.12, pl2: [[0.19, -0.24, 0.1, -1, 'trny'], [-0.07, -0.24, 0.09, 1, 'zadni']],
    vzor(c, T) { for (let i = 0; i < 8; i++) pruhSvisly(c, T, 0.22 - i * 0.065, 0.022, 'rgba(240,206,180,.22)'); c.strokeStyle = 'rgba(80,190,230,.7)'; c.lineWidth = 0.011; c.beginPath(); c.moveTo(0.44, 0.0); c.quadraticCurveTo(0.36, 0.03, 0.27, 0.0); c.stroke(); } },
  lezec: { h: 0.24, prH: 'lezec', ocas: 'vejir', ocasV: 0.1, ocasD: 0.18, hrb: '#554a32', bri: '#d9cda4', bezSupin: true, zabra: 0.2, oko: 0.042, okoX: 0.4, okoY: -0.135, tlama: 0.1, usmev: 0.1, prsX: 0.2, prsY: 0.07, prsD: 0.15, prsS: 0.06, pl2: [[0.18, -0.02, 0.17, -1, 'vlajka', '#6f6144', '#3a8adf'], [-0.05, -0.25, 0.08, -1, 'plna', '#6f6144', '#3a8adf']],
    vzor(c, T) { skvrny(c, T, 12, 0.02, 0.04, 'rgba(50,40,22,.4)', 9); skvrny(c, T, 22, 0.006, 0.011, '#62b2f4', 33); } },
  slepa: { h: 0.27, prH: 'stihle', ocasV: 0.13, hrb: '#d9b9b9', bri: '#fff4f1', pl: 'rgba(250,226,222,1)', oko: 0, bezSupin: true, pl2: [[0.02, -0.12, 0.1, -1, 'oble', '#f1d8d5'], [-0.06, -0.24, 0.08, 1, 'zadni', '#f1d8d5']],
    vzor(c, T) { c.fillStyle = 'rgba(226,120,120,.45)'; elipsa(c, 0.27, 0.02, 0.05, 0.045); c.fill(); c.strokeStyle = 'rgba(226,120,120,.4)'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(0.2, 0); c.lineTo(-0.28, T.vl(-0.28)); c.stroke(); } },
  svetlonoska: { h: 0.36, prH: 'kanic', ocasV: 0.15, hrb: '#0a121c', bri: '#2c435c', pl: '#22354a', oko: 0.036, okoY: -0.045, duha: '#9fb6c4', pl2: [[0.16, 0.02, 0.09, -1, 'trny'], [-0.04, -0.24, 0.11, -1, 'zadni'], [-0.04, -0.24, 0.1, 1, 'zadni']],
    vzor(c, T) { c.fillStyle = 'rgba(124,242,255,.9)'; for (let i = 0; i < 9; i++) { const x = 0.12 - i * 0.05; kruh(c, x, -0.02 + T.vl(x), 0.009); c.fill(); } },
    navic(c) { const g = c.createRadialGradient(0.36, 0.03, 0, 0.36, 0.03, 0.13); g.addColorStop(0, 'rgba(170,255,250,.95)'); g.addColorStop(0.3, 'rgba(110,240,255,.5)'); g.addColorStop(1, 'rgba(110,240,255,0)'); c.fillStyle = g; c.fillRect(0.22, -0.11, 0.28, 0.28); c.fillStyle = '#eafffd'; elipsa(c, 0.36, 0.028, 0.042, 0.017, 0.15); c.fill(); } },
  motylek: { h: 0.66, prH: 'disk', ocas: 'rovny', ocasV: 0.11, ocasD: 0.13, hrb: '#e9b81f', bri: '#fffdf2', pl: '#f7cf2e', zabra: 0, okoX: 0.33, okoY: -0.06, tlama: 0.03, bris: 0.13, pl2: [[0.17, -0.27, 0.1, -1, 'trny', '#f7cf2e', '#fffbe8'], [0.02, -0.27, 0.1, 1, 'zadni', '#f7cf2e', '#fffbe8']],
    vzor(c, T) { c.fillStyle = svisle(c, -T.H, T.H, [0, '#f5c71f'], [0.36, '#fae37c'], [0.62, '#fffbee'], [1, '#fff6cf']); c.fillRect(-0.4, -T.H, 1, T.H * 2); c.strokeStyle = 'rgba(200,140,20,.45)'; c.lineWidth = 0.009; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(0.18 - i * 0.055, -T.H); c.quadraticCurveTo(0.08 - i * 0.055, 0, 0.18 - i * 0.055, T.H); c.stroke(); }
      pruhSvisly(c, T, 0.335, 0.075, '#15161a'); c.fillStyle = '#15161a'; kruh(c, -0.17, -0.15, 0.062); c.fill(); c.strokeStyle = '#fffdf4'; c.lineWidth = 0.016; kruh(c, -0.17, -0.15, 0.07); c.stroke(); } },
  barakuda: { h: 0.155, prH: 'stika', x1: -0.37, ocasV: 0.105, ocasD: 0.13, ocasB: '#4c5a64', vlna: 0.03, hrb: '#4d6675', bri: '#ffffff', pl: '#6d7f8a', oko: 0.015, okoX: 0.385, okoY: -0.022, zabra: 0.27, tlama: 0.13, usmev: 0.14, prsD: 0.07, prsS: 0.025, prsX: 0.23, supina: 0.022, pl2: [[0.1, 0.0, 0.05, -1, 'vlajka'], [-0.17, -0.27, 0.05, -1, 'vlajka'], [-0.17, -0.27, 0.05, 1, 'vlajka']],
    vzor(c, T) { c.fillStyle = 'rgba(30,48,60,.42)'; for (let i = 0; i < 17; i++) { const x = 0.25 - i * 0.036; c.beginPath(); c.moveTo(x, -0.09); c.lineTo(x + 0.014, -0.09); c.lineTo(x + 0.002, -0.004); c.fill(); } c.fillStyle = 'rgba(20,28,34,.75)'; for (const [x, y] of [[-0.1, 0.035], [-0.17, 0.028], [-0.24, 0.022], [-0.05, 0.045]]) { elipsa(c, x, y + T.vl(x), 0.013, 0.009); c.fill(); } },
    navic(c) { c.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(0.485 - i * 0.02, 0.011 + i * 0.003); c.lineTo(0.478 - i * 0.02, 0.024 + i * 0.003); c.lineTo(0.471 - i * 0.02, 0.012 + i * 0.003); c.fill(); } } },
};

/* ================= OSTATNÍ TVAROVÉ RODINY ================= */
function kulata(c, d, p, st) {     // ježík (nafukuje se) a žabovitá ryba
  const [b1, b2] = d.b, n = st.nafuk || 0;
  if (d.id === 'zabovka') {
    const dy = sin(TAU * p) * 0.012;
    prsni(c, -0.02, 0.2, 0.2, 0.09, -1.15, tmav(b1, 0.2)); prsni(c, 0.24, 0.24, 0.13, 0.07, -1.4, tmav(b1, 0.12));
    c.fillStyle = tmav(b1, 0.12); c.beginPath(); c.moveTo(-0.34, -0.04); c.bezierCurveTo(-0.44, -0.16, -0.56, -0.14, -0.53, 0.02); c.bezierCurveTo(-0.54, 0.15, -0.42, 0.14, -0.33, 0.06); c.fill();
    c.fillStyle = tmav(b1, 0.08); krivka(c, [[0.05, -0.27], [-0.02, -0.42], [-0.12, -0.36], [-0.2, -0.42], [-0.26, -0.3], [-0.33, -0.28], [-0.33, -0.12], [-0.1, -0.2]], true); c.fill();
    krivka(c, [[0.42, -0.08], [0.33, -0.24], [0.14, -0.32 + dy], [-0.1, -0.28 + dy], [-0.32, -0.12], [-0.36, 0.05], [-0.2, 0.22], [0.08, 0.29], [0.3, 0.24], [0.4, 0.1]], true);
    c.fillStyle = svisle(c, -0.32, 0.3, [0, svet(b1, 0.18)], [0.5, b1], [1, tmav(b1, 0.28)]); c.fill(); c.save(); c.clip();
    for (let i = 0; i < 46; i++) { const x = nah(i) * 0.8 - 0.38, y = nah(i + 50) * 0.6 - 0.3; c.fillStyle = i % 3 ? alfa(b2, 0.55) : alfa(svet(b1, 0.5), 0.6); elipsa(c, x, y, 0.014 + nah(i + 90) * 0.022, 0.012 + nah(i + 20) * 0.014); c.fill(); }
    c.restore(); c.strokeStyle = tmav(b1, 0.7); c.lineWidth = 0.022; c.lineCap = 'round'; c.beginPath(); c.moveTo(0.42, -0.06); c.quadraticCurveTo(0.31, 0.03, 0.27, 0.14); c.stroke();
    c.lineWidth = 0.012; c.beginPath(); c.moveTo(0.29, -0.24); c.quadraticCurveTo(0.36, -0.48, 0.5 + sin(TAU * p) * 0.05, -0.38 + cos(TAU * p) * 0.03); c.stroke(); c.fillStyle = '#fff3c4'; elipsa(c, 0.51 + sin(TAU * p) * 0.05, -0.37 + cos(TAU * p) * 0.03, 0.04, 0.025, 0.5); c.fill();
    oko(c, 0.3, -0.13, 0.034, '#f8d9a0'); return;
  }
  const hx = 0.38 - n * 0.02, hy = 0.19 + n * 0.17, mv = sin(TAU * p * 2), T = { X0: 0.4, X1: -0.36, H: hy, vl: () => 0 };
  c.fillStyle = tmav(b1, 0.1); c.beginPath(); c.moveTo(-0.33, -0.05); c.quadraticCurveTo(-0.45, -0.12 + mv * 0.02, -0.52, -0.07 + mv * 0.03); c.quadraticCurveTo(-0.54, 0, -0.52, 0.07 + mv * 0.03); c.quadraticCurveTo(-0.45, 0.12, -0.33, 0.05); c.fill();
  prsni(c, -0.22, -hy * 0.75, 0.12, 0.05, 0.35 + mv * 0.25, tmav(b1, 0.1)); prsni(c, -0.22, hy * 0.75, 0.1, 0.04, -0.4 - mv * 0.25, tmav(b1, 0.1));
  c.strokeStyle = svet(b1, 0.5); c.lineWidth = 0.013; c.lineCap = 'round'; c.beginPath();
  for (let i = 0; i < 30; i++) { const a = i / 30 * TAU, v = 1.06 + n * 0.22; c.moveTo(cos(a) * hx * 0.97, sin(a) * hy * 0.97); c.lineTo(cos(a) * hx * v - 0.02 * (1 - n), sin(a) * hy * v); } c.stroke();
  elipsa(c, 0, 0, hx, hy); c.fillStyle = svisle(c, -hy, hy, [0, tmav(b1, 0.32)], [0.45, b1], [0.72, '#fbf6e4'], [1, '#ffffff']); c.fill(); c.save(); c.clip();
  for (let i = 0; i < 44; i++) { const x = nah(i) * 0.76 - 0.38, y = -hy + nah(i + 40) * hy * 1.25; c.fillStyle = alfa(b2, 0.85); kruh(c, x, y, 0.012 + nah(i + 80) * 0.012); c.fill(); }
  c.strokeStyle = 'rgba(255,250,230,.6)'; c.lineWidth = 0.009; c.beginPath(); for (let i = 0; i < 34; i++) { const x = nah(i + 7) * 0.7 - 0.35, y = (nah(i + 47) * 2 - 1) * hy * 0.85; c.moveTo(x, y); c.lineTo(x - 0.035 - 0.01 * n, y - 0.012 * n); } c.stroke();
  c.fillStyle = 'rgba(255,255,255,.22)'; elipsa(c, 0.04, -hy * 0.6, 0.2, hy * 0.14); c.fill(); c.restore();
  c.fillStyle = '#f0e4c4'; elipsa(c, hx, 0.03, 0.03, 0.035); c.fill(); c.strokeStyle = 'rgba(60,30,20,.7)'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(hx + 0.028, 0.03); c.lineTo(hx - 0.01, 0.035); c.stroke();
  oko(c, 0.24, -hy * 0.38, 0.055, '#f7e08a'); prsni(c, 0.07, 0.03, 0.13, 0.075, 0.3 + mv * 0.5, alfa(svet(b1, 0.2), 0.9));
}
function perutyn(c, d, p, st) {
  const [b1, b2] = d.b, v = sin(TAU * p), T = telo({ h: 0.32, prH: 'kanic', vlna: 0.03 }, p);
  const vejir = (x, y, a0, a1, n, r, barva, blana) => {
    c.fillStyle = blana; c.beginPath(); c.moveTo(x, y); for (let i = 0; i <= n * 4; i++) { const u = i / (n * 4), a = a0 + (a1 - a0) * u, q = r * (0.72 + 0.28 * Math.abs(cos(u * n * PI))) * (0.8 + 0.2 * sin(PI * u)); c.lineTo(x + cos(a) * q, y + sin(a) * q); } c.closePath(); c.fill();
    for (let i = 0; i <= n; i++) { const u = i / n, a = a0 + (a1 - a0) * u, q = r * (0.8 + 0.2 * sin(PI * u)) * 1.04; c.strokeStyle = barva; c.lineWidth = 0.012; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cos(a) * q, y + sin(a) * q); c.stroke(); c.strokeStyle = b2; c.lineWidth = 0.013; c.setLineDash([0.025, 0.035]); c.beginPath(); c.moveTo(x + cos(a) * 0.05, y + sin(a) * 0.05); c.lineTo(x + cos(a) * q, y + sin(a) * q); c.stroke(); c.setLineDash([]); }
  };
  vejir(0.12, 0.02, PI * 0.95 + v * 0.05, PI * 1.32 + v * 0.05, 7, 0.4, tmav(b1, 0.35), alfa(tmav(b1, 0.3), 0.5));
  for (let i = 0; i < 11; i++) { const x = 0.24 - i * 0.043, y = T.h(x), l = 0.25 + 0.1 * sin(PI * i / 10), a = -PI * 0.56 - i * 0.03 + v * 0.03; c.strokeStyle = tmav(b1, 0.15); c.lineWidth = 0.014; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cos(a) * l, y + sin(a) * l); c.stroke(); c.strokeStyle = b2; c.lineWidth = 0.013; c.setLineDash([0.03, 0.03]); c.stroke(); c.setLineDash([]); c.fillStyle = alfa(b1, 0.5); c.beginPath(); c.moveTo(x, y); c.lineTo(x + cos(a) * l * 0.62, y + sin(a) * l * 0.62); c.lineTo(x - 0.045, y + 0.01); c.fill(); }
  ocas(c, T, 'vejir', 0.13, alfa(svet(b1, 0.45), 0.8)); ploutev(c, T, -0.1, -0.26, 0.14, 1, 'zadni', alfa(svet(b1, 0.4), 0.8), p); ploutev(c, T, -0.14, -0.27, 0.12, -1, 'zadni', alfa(svet(b1, 0.4), 0.8), p);
  cestaTela(c, T); c.fillStyle = svisle(c, -0.16, 0.16, [0, tmav(b1, 0.3)], [0.5, b1], [1, svet(b1, 0.35)]); c.fill(); c.save(); c.clip();
  for (let i = 0; i < 12; i++) { const x = 0.45 - i * 0.063; pruhSvisly(c, T, x, i % 2 ? 0.012 : 0.026, b2, 0.008); } c.restore();
  c.strokeStyle = tmav(b1, 0.6); c.lineWidth = 0.01; cestaTela(c, T); c.stroke(); c.lineCap = 'round'; c.strokeStyle = b1; c.lineWidth = 0.02; c.beginPath(); c.moveTo(0.36, -0.1); c.lineTo(0.37, -0.2); c.moveTo(0.46, 0.05); c.lineTo(0.5, 0.11); c.stroke();
  c.strokeStyle = 'rgba(30,8,8,.7)'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(0.49, 0.02); c.quadraticCurveTo(0.44, 0.03, 0.4, 0.07); c.stroke(); oko(c, 0.36, -0.06, 0.028, '#f3d9b0');
  vejir(0.16, 0.05, PI * 0.45 - v * 0.08, PI * 0.96 - v * 0.08, 8, 0.44, b1, alfa(mix(b1, b2, 0.3), 0.55));
}
function dlouha(c, d, p, st) {
  const [b1, b2] = d.b;
  if (d.id === 'barakuda') { ryba(c, d, p, RYBY.barakuda, st); return; }
  const hadi = d.id === 'vodnar', jehla = d.id === 'jehla', A = hadi ? 0.055 : jehla ? 0.012 : 0.03;
  const f = u => { const x = 0.5 - u; return [x, A * (0.35 + u) * sin(TAU * p - u * (hadi ? 11 : 6))]; };
  const w = hadi ? u => 0.034 * Math.min(1, 0.55 + u * 9) * (1 - u * 0.25) + (u > 0.88 ? (u - 0.88) * 0.16 : 0)
    : jehla ? u => u < 0.13 ? 0.009 + (u > 0.1 ? 0.01 : 0) : 0.021 * (1 - Math.pow(Math.max(0, u - 0.2), 1.6) * 0.9)
    : u => 0.075 * Math.min(1, 0.45 + u * 5.5) * (1 - Math.pow(u, 2.4) * 0.8);
  if (d.id === 'murena') { const g = u => { const q = f(u); return [q[0], q[1] - 0.03]; }; pas(c, g, u => 0.092 * Math.min(1, 0.3 + u * 5) * (1 - Math.pow(u, 2.4) * 0.7), 26); c.fillStyle = tmav(b1, 0.35); c.fill(); }
  if (hadi) { pas(c, f, w, 40); c.fillStyle = b1; c.fill(); c.save(); c.clip(); for (let i = 0; i < 19; i++) { const q = f(0.07 + i * 0.05); c.fillStyle = b2; elipsa(c, q[0], q[1], 0.014, 0.07); c.fill(); } c.fillStyle = '#e9c93a'; elipsa(c, 0.485, f(0.01)[1], 0.026, 0.05); c.fill(); c.restore(); }
  else {
    pas(c, f, w, 34); c.fillStyle = svisle(c, -0.08, 0.08, [0, tmav(b1, 0.2)], [0.5, b1], [1, b2]); c.fill(); c.save(); c.clip();
    if (jehla) { c.fillStyle = alfa(b2, 0.8); for (let i = 0; i < 26; i++) c.fillRect(0.34 - i * 0.032, -0.06, 0.009, 0.12); }
    else for (let i = 0; i < 60; i++) { const u = nah(i) * 0.95 + 0.03, q = f(u); c.fillStyle = i % 2 ? alfa(b2, 0.5) : 'rgba(20,40,14,.35)'; kruh(c, q[0], q[1] + (nah(i + 60) - 0.5) * 0.13, 0.007 + nah(i + 30) * 0.008); c.fill(); }
    c.restore();
  }
  pas(c, u => { const q = f(u); return [q[0], q[1] - w(u) * 0.45]; }, u => w(u) * 0.18, 30); c.fillStyle = 'rgba(255,255,255,.25)'; c.fill();
  if (d.id === 'murena') {        // tlama se otevírá – tak muréna dýchá
    const o = 0.5 + 0.5 * sin(TAU * p), y = f(0.02)[1]; c.fillStyle = '#4a1016'; c.beginPath(); c.moveTo(0.5, y - 0.012); c.quadraticCurveTo(0.43, y - 0.004, 0.4, y + 0.008); c.lineTo(0.485, y + 0.018 + o * 0.035); c.closePath(); c.fill();
    c.fillStyle = tmav(b1, 0.1); c.beginPath(); c.moveTo(0.41, y + 0.006); c.quadraticCurveTo(0.45, y + 0.02 + o * 0.03, 0.488, y + 0.017 + o * 0.036); c.quadraticCurveTo(0.45, y + 0.06 + o * 0.03, 0.38, y + 0.055); c.fill();
    c.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(0.49 - i * 0.02, y - 0.008 + i * 0.002); c.lineTo(0.485 - i * 0.02, y + 0.008); c.lineTo(0.479 - i * 0.02, y - 0.006 + i * 0.002); c.fill(); } oko(c, 0.45, y - 0.032, 0.012, '#ffe9a0');
  } else if (jehla) { oko(c, 0.375, f(0.12)[1] - 0.003, 0.012, '#f4d98a'); c.fillStyle = 'rgba(220,200,140,.6)'; c.beginPath(); c.moveTo(0.1, f(0.4)[1] - 0.02); c.quadraticCurveTo(0.04, f(0.4)[1] - 0.05 - sin(TAU * p * 3) * 0.006, -0.02, f(0.5)[1] - 0.018); c.fill(); }
  else oko(c, 0.468, f(0.03)[1] - 0.01, 0.01, '#2a2a2a');
}
function zralok(c, d, p, st) {
  const [b1, b2] = d.b, id = d.id, vel = id === 'velrybi', vou = id === 'vousaty', kla = id === 'kladivoun';
  const T = telo({ h: vel ? 0.21 : vou ? 0.17 : id === 'citronovy' ? 0.19 : 0.195, prH: 'zralokH', prD: 'zralokD', x0: vel ? 0.49 : 0.5, x1: -0.33, vlna: vou ? 0.012 : 0.035, nah: vel ? 0.95 : 1, dol: 1 }, p);
  const hrb = tmav(b1, 0.25), plo = tmav(b1, 0.12), cerny = id === 'utesovy';
  const trojuh = (x, y, w, v, sk, barva, spicka) => { c.fillStyle = barva; const cesta = () => { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - w * 0.45, y + v * 0.75, x - sk, y + v); c.quadraticCurveTo(x - sk * 0.86, y + v * 0.35, x - w, y); c.closePath(); }; cesta(); c.fill(); if (spicka) { c.save(); cesta(); c.clip(); c.fillStyle = spicka; c.fillRect(x - sk - 0.1, v > 0 ? y + v * 0.74 : y + v * 1.1, 0.3, Math.abs(v) * 0.36); c.restore(); } };
  prsni(c, 0.16, 0.06, 0.2, 0.05, -0.85, tmav(b1, 0.42));                                             // vzdálená prsní
  const ex = T.X1, ey = T.vl(ex), tx = ex - 0.17, ty = T.vl(tx) * 1.2;                                // ocas: horní lalok delší
  const lal = vou ? 0.07 : 0.17, dl = vou ? 0.0 : vel ? 0.13 : 0.075;
  c.fillStyle = plo; c.beginPath(); c.moveTo(ex + 0.02, T.h(ex + 0.02)); c.quadraticCurveTo(ex - 0.07, ey - lal * 0.4, tx, ty - lal); c.quadraticCurveTo(tx + 0.045, ty - lal * 0.45, ex - 0.055, ey + 0.004); c.quadraticCurveTo(ex - 0.06, ey + dl * 0.6, ex - 0.09, ty + dl); c.quadraticCurveTo(ex - 0.02, ey + dl * 0.6, ex + 0.03, T.d(ex + 0.03)); c.closePath(); c.fill();
  if (vou) { trojuh(-0.08, T.h(-0.1) + 0.01, 0.1, -0.08, 0.09, plo); trojuh(-0.2, T.h(-0.21) + 0.01, 0.08, -0.06, 0.08, plo); }
  else { trojuh(0.07, T.h(0.02) + 0.012, 0.14, kla ? -0.2 : vel ? -0.1 : -0.135, 0.15, plo, cerny ? '#15181c' : null); trojuh(-0.21, T.h(-0.22) + 0.008, 0.05, id === 'citronovy' ? -0.1 : -0.04, 0.06, plo, cerny ? '#15181c' : null); }
  trojuh(-0.18, T.d(-0.19) - 0.008, 0.06, 0.05, 0.075, plo);
  cestaTela(c, T, 36); c.fillStyle = svisle(c, -T.H, T.H, [0, hrb], [0.42, b1], [0.6, mix(b1, b2, 0.55)], [0.74, b2], [1, svet(b2, 0.4)]); c.fill(); c.save(); c.clip();
  if (vel) { c.strokeStyle = 'rgba(226,238,244,.32)'; c.lineWidth = 0.005; c.beginPath(); for (let i = 0; i < 17; i++) { const x = 0.36 - i * 0.043; c.moveTo(x, -0.12); c.quadraticCurveTo(x - 0.012, 0, x, 0.045); } for (let j = 0; j < 3; j++) { c.moveTo(0.3, -0.06 + j * 0.028); c.quadraticCurveTo(0, -0.075 + j * 0.03, -0.33, -0.012 + j * 0.008); } c.stroke();
    c.fillStyle = 'rgba(240,248,252,.86)'; for (let i = 0; i < 17; i++) for (let j = 0; j < 5; j++) { kruh(c, 0.38 - i * 0.043 + (j % 2) * 0.02, -0.085 + j * 0.027 + T.vl(0.38 - i * 0.043), 0.0062 - j * 0.0004); c.fill(); } for (let i = 0; i < 40; i++) { kruh(c, 0.49 - nah(i) * 0.14, -0.05 + nah(i + 40) * 0.08, 0.0036); c.fill(); } }
  if (vou) { skvrny(c, T, 24, 0.01, 0.03, 'rgba(70,54,30,.16)', 3); }
  c.strokeStyle = 'rgba(10,18,26,.5)'; c.lineWidth = 0.0055; for (let i = 0; i < 5; i++) { const x = 0.265 - i * 0.017; c.beginPath(); c.moveTo(x, -0.026); c.quadraticCurveTo(x - 0.009, 0.005, x, 0.036); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,.16)'; elipsa(c, 0.1, -T.H * 0.56, 0.26, T.H * 0.12, 0.04); c.fill(); c.restore();
  if (kla) { c.save(); c.translate(0.468, 0.005); c.rotate(0.12); c.fillStyle = svisle(c, -0.1, 0.1, [0, tmav(b1, 0.35)], [0.5, b1], [1, svet(b2, 0.1)]); krivka(c, [[0.018, -0.1], [0.036, -0.04], [0.036, 0.04], [0.016, 0.1], [-0.02, 0.1], [-0.02, 0.03], [-0.045, 0], [-0.02, -0.03], [-0.022, -0.1]], true); c.fill(); oko(c, 0.0, -0.09, 0.009, '#d8d2a4'); oko(c, 0.0, 0.092, 0.009, '#d8d2a4'); c.restore(); }
  else oko(c, vel ? 0.445 : 0.42, vel ? 0.008 : -0.012, vel ? 0.007 : 0.0105, '#d9d6b8');
  c.strokeStyle = 'rgba(20,14,16,.6)'; c.lineWidth = 0.006; c.beginPath(); if (vel) { c.moveTo(0.488, 0.006); c.lineTo(0.462, 0.03); } else { c.moveTo(0.44, 0.037); c.quadraticCurveTo(0.405, 0.044, 0.375, 0.032); } c.stroke();
  if (vou) { c.strokeStyle = tmav(b1, 0.3); c.lineWidth = 0.007; c.beginPath(); c.moveTo(0.478, 0.016); c.lineTo(0.484, 0.05); c.stroke(); }
  prsni(c, 0.17, 0.05, vel ? 0.2 : 0.21, 0.052, vou ? -0.1 : -0.5 - sin(TAU * p) * 0.04, svet(plo, 0.06));
  if (cerny) { c.save(); c.translate(0.17, 0.05); c.rotate(-0.5 - sin(TAU * p) * 0.04); c.fillStyle = '#15181c'; elipsa(c, -0.195, -0.008, 0.02, 0.013); c.fill(); c.restore(); }
}
function delfin(c, d, p) {
  const [b1, b2] = d.b, v = u => 0.055 * u * u * sin(TAU * p - u * 2.4);          // vlní se nahoru a dolů
  const Y = (x, y) => [x, y + v(Math.max(0, (0.35 - x) / 0.8))];
  const T = [[0.5, 0.035], [0.44, 0.012], [0.4, -0.035], [0.32, -0.082], [0.15, -0.108], [-0.05, -0.1], [-0.25, -0.052], [-0.41, -0.014], [-0.42, 0.012], [-0.25, 0.045], [0, 0.088], [0.2, 0.092], [0.35, 0.068], [0.44, 0.052], [0.5, 0.05]].map(q => Y(q[0], q[1]));
  const f = Y(-0.41, 0), ohyb = 0.09 * sin(TAU * p - 2.2);
  c.fillStyle = tmav(b1, 0.2); c.beginPath(); c.moveTo(f[0] + 0.02, f[1] - 0.014); c.quadraticCurveTo(-0.47, f[1] - 0.05 + ohyb, -0.54, f[1] - 0.03 + ohyb); c.quadraticCurveTo(-0.5, f[1] + 0.005 + ohyb * 0.6, -0.5, f[1] + ohyb * 0.7); c.quadraticCurveTo(-0.51, f[1] + 0.02 + ohyb, -0.55, f[1] + 0.045 + ohyb); c.quadraticCurveTo(-0.46, f[1] + 0.05 + ohyb * 0.8, f[0] + 0.02, f[1] + 0.014); c.fill();
  const z = Y(0.03, -0.1); c.beginPath(); c.moveTo(z[0] + 0.05, z[1] + 0.005); c.quadraticCurveTo(z[0] - 0.02, z[1] - 0.1, z[0] - 0.12, z[1] - 0.115); c.quadraticCurveTo(z[0] - 0.08, z[1] - 0.05, z[0] - 0.09, z[1] + 0.02); c.fill();
  prsni(c, 0.2, 0.06, 0.15, 0.04, -0.75, tmav(b1, 0.4));
  krivka(c, T, true); c.fillStyle = svisle(c, -0.12, 0.1, [0, tmav(b1, 0.32)], [0.35, b1], [0.62, svet(b1, 0.35)], [0.8, b2], [1, '#ffffff']); c.fill(); c.save(); c.clip(); c.fillStyle = 'rgba(255,255,255,.22)'; elipsa(c, 0.16, -0.075, 0.18, 0.015, 0.06); c.fill(); c.fillStyle = alfa(tmav(b1, 0.35), 0.5); c.beginPath(); c.moveTo(0.38, -0.005); c.quadraticCurveTo(0.2, 0.01, 0.17, 0.05); c.lineTo(0.2, 0.05); c.quadraticCurveTo(0.26, 0.02, 0.38, 0.005); c.fill(); c.restore();
  c.strokeStyle = 'rgba(20,30,40,.65)'; c.lineWidth = 0.006; c.beginPath(); c.moveTo(0.5, 0.042); c.quadraticCurveTo(0.43, 0.04, 0.385, 0.022); c.stroke(); oko(c, 0.365, -0.004, 0.011, '#3a3a3a'); prsni(c, 0.21, 0.066, 0.16, 0.045, -0.55 - sin(TAU * p) * 0.12, b1);
}
function rejnok(c, d, p) {
  const [b1, b2] = d.b, man = d.id === 'manta', orl = d.id === 'orli';
  if (!man && !orl) {              // trnuchy: plochý disk u dna, lem se vlní
    const vl = i => sin(TAU * p + i * 0.9) * 0.012, hor = [], dol = [];
    for (let i = 0; i <= 12; i++) { const u = i / 12, x = 0.36 - u * 0.62, s = Math.pow(sin(PI * Math.min(1, 0.04 + Math.pow(u, 0.86) * 0.95)), 1.05); hor.push([x, -0.15 * s + vl(i) * 0.6 - 0.012]); dol.push([x + 0.02, 0.125 * s + vl(i + 3)]); }
    c.strokeStyle = tmav(b1, 0.25); c.lineCap = 'round'; pas(c, u => [-0.22 - u * 0.4, 0.0 + sin(TAU * p + u * 4) * 0.03 * u], u => 0.017 * (1 - u) + 0.003, 14); c.fillStyle = tmav(b1, 0.2); c.fill(); c.lineWidth = 0.008; c.strokeStyle = '#efe6d0'; c.beginPath(); c.moveTo(-0.34, -0.008); c.lineTo(-0.42, -0.035); c.stroke();
    krivka(c, hor.concat(dol.reverse()), true); c.fillStyle = svisle(c, -0.15, 0.13, [0, svet(b1, 0.14)], [0.6, b1], [1, tmav(b1, 0.4)]); c.fill(); c.strokeStyle = alfa(tmav(b1, 0.6), 0.5); c.lineWidth = 0.006; c.stroke(); c.save(); c.clip();
    if (d.id === 'modroskvrnna') { for (let i = 0; i < 34; i++) { const x = nah(i) * 0.6 - 0.26, y = nah(i + 40) * 0.25 - 0.14, r = 0.009 + nah(i + 70) * 0.012; c.fillStyle = 'rgba(16,40,96,.5)'; elipsa(c, x, y, r * 1.45, r * 0.9); c.fill(); c.fillStyle = '#3f8df5'; elipsa(c, x, y, r, r * 0.62); c.fill(); } }
    else for (let i = 0; i < 40; i++) { c.fillStyle = i % 2 ? alfa(b2, 0.35) : alfa(tmav(b1, 0.6), 0.25); elipsa(c, nah(i) * 0.6 - 0.26, nah(i + 40) * 0.26 - 0.14, 0.012 + nah(i + 9) * 0.02, 0.008); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,.14)'; elipsa(c, 0.06, -0.045, 0.2, 0.018); c.fill(); c.restore();
    c.fillStyle = svet(b1, 0.1); elipsa(c, 0.06, -0.035, 0.19, 0.04); c.fill(); for (const x of [0.17, 0.215]) { c.fillStyle = tmav(b1, 0.15); elipsa(c, x, -0.082, 0.024, 0.02); c.fill(); oko(c, x + 0.006, -0.085, 0.011, '#e9d28a'); }
    return;
  }
  const w = sin(TAU * p), zv = -0.15 * w, spodek = w > 0.15;
  const daleko = [[0.27, -0.03], [0.16, -0.09 + zv * 0.35], [0.02, -0.17 + zv], [-0.1, -0.2 + zv * 1.35], [-0.06, -0.1 + zv * 0.7], [-0.16, -0.045 + zv * 0.2], [-0.23, -0.01], [0, 0]];
  const blizko = [[0.28, 0.015], [0.17, 0.09 + zv * 0.4], [0.04, 0.19 + zv * 1.05], [-0.1, 0.25 + zv * 1.6], [-0.07, 0.14 + zv * 0.8], [-0.17, 0.065 + zv * 0.2], [-0.25, 0.015], [0, -0.03]];
  pas(c, u => [-0.2 - u * (man ? 0.3 : 0.55), 0.01 + sin(TAU * p + u * 3) * 0.035 * u], u => (man ? 0.008 : 0.01) * (1 - u) + 0.002, 14); c.fillStyle = tmav(b1, 0.1); c.fill();
  krivka(c, daleko, true); c.fillStyle = tmav(b1, 0.3); c.fill();
  if (man) { c.fillStyle = tmav(b1, 0.2); c.beginPath(); c.moveTo(0.26, -0.03); c.quadraticCurveTo(0.37, -0.075, 0.41, -0.035); c.quadraticCurveTo(0.35, -0.03, 0.29, 0); c.fill(); }
  const tel = [[man ? 0.31 : 0.37, 0.0], [0.27, -0.045], [0.12, -0.062], [-0.08, -0.045], [-0.24, -0.004], [-0.1, 0.045], [0.12, 0.062], [0.27, 0.045]];
  krivka(c, tel, true); c.fillStyle = svisle(c, -0.07, 0.07, [0, svet(b1, 0.12)], [0.55, b1], [0.9, mix(b1, b2, 0.6)], [1, b2]); c.fill();
  krivka(c, blizko, true); const g = c.createLinearGradient(0, 0, 0, 0.25 + zv * 1.6); if (spodek) { g.addColorStop(0, mix(b1, b2, 0.35)); g.addColorStop(1, b2); } else { g.addColorStop(0, b1); g.addColorStop(1, tmav(b1, 0.35)); } c.fillStyle = g; c.fill();
  c.strokeStyle = alfa(tmav(b1, 0.5), 0.5); c.lineWidth = 0.005; c.stroke();
  if (orl && !spodek) { c.save(); c.clip(); c.fillStyle = b2; for (let i = 0; i < 26; i++) { kruh(c, nah(i) * 0.4 - 0.16, nah(i + 30) * (0.24 + zv) + 0.005, 0.0075); c.fill(); } c.restore(); }
  if (orl) { c.save(); krivka(c, tel, true); c.clip(); c.fillStyle = b2; for (let i = 0; i < 22; i++) { kruh(c, nah(i + 5) * 0.42 - 0.2, nah(i + 35) * 0.08 - 0.055, 0.0075); c.fill(); } c.restore(); c.fillStyle = svet(b1, 0.12); elipsa(c, 0.375, 0.008, 0.045, 0.02, 0.1); c.fill(); oko(c, 0.3, -0.008, 0.012, '#d8c890'); }
  if (man) { c.fillStyle = b2; elipsa(c, 0.13, -0.04, 0.075, 0.012, -0.12); c.fill(); c.fillStyle = '#0c1016'; elipsa(c, 0.305, 0.012, 0.012, 0.028); c.fill(); c.fillStyle = b1; c.beginPath(); c.moveTo(0.27, 0.035); c.quadraticCurveTo(0.38, 0.07, 0.43, 0.03); c.quadraticCurveTo(0.36, 0.025, 0.3, 0.002); c.fill(); oko(c, 0.275, 0.02, 0.009, '#c8c8c8'); c.strokeStyle = 'rgba(20,26,34,.45)'; c.lineWidth = 0.005; if (spodek) for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(0.17 - i * 0.02, 0.035); c.lineTo(0.155 - i * 0.02, 0.06); c.stroke(); } }
}
function zelva(c, d, p) {
  const [b1, b2] = d.b, s = sin(TAU * p), z = sin(TAU * p + 0.8);
  const ploutva = (x, y, dl, sir, a, barva) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(-0.01, -sir * 0.5); c.bezierCurveTo(dl * 0.35, -sir * 1.1, dl * 0.85, -sir * 0.6, dl, sir * 0.5); c.bezierCurveTo(dl * 0.7, sir * 0.5, dl * 0.3, sir * 0.9, -0.01, sir * 0.7); c.closePath(); c.fillStyle = barva; c.fill(); c.save(); c.clip(); c.strokeStyle = 'rgba(255,248,214,.55)'; c.lineWidth = 0.007; for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) { kruh(c, dl * (0.1 + i * 0.14), -sir * 0.5 + j * sir * 0.5 + (i % 2) * sir * 0.2, sir * 0.3); c.stroke(); } c.restore(); c.restore(); };
  const kuze = tmav(mix(b1, b2, 0.35), 0.1);
  ploutva(0.17, -0.03, 0.26, 0.055, -2.0 - s * 0.5, tmav(kuze, 0.35)); ploutva(-0.25, 0.0, 0.14, 0.045, 2.75 + z * 0.25, tmav(kuze, 0.35));
  c.fillStyle = kuze; krivka(c, [[0.22, -0.05], [0.33, -0.08], [0.43, -0.075], [0.485, -0.03], [0.48, 0.005], [0.4, 0.02], [0.3, 0.03], [0.22, 0.05]], true); c.fill(); c.save(); c.clip(); c.strokeStyle = 'rgba(255,248,214,.5)'; c.lineWidth = 0.007; for (let i = 0; i < 9; i++) { kruh(c, 0.27 + (i % 5) * 0.045, -0.05 + Math.floor(i / 5) * 0.045, 0.022); c.stroke(); } c.restore();
  c.strokeStyle = 'rgba(40,36,20,.6)'; c.lineWidth = 0.007; c.beginPath(); c.moveTo(0.485, -0.012); c.quadraticCurveTo(0.45, 0, 0.42, -0.008); c.stroke(); oko(c, 0.425, -0.042, 0.014, '#2b2418');
  c.fillStyle = svet(b2, 0.35); krivka(c, [[0.27, 0.02], [0.1, 0.075], [-0.15, 0.075], [-0.32, 0.03], [0, 0.0]], true); c.fill();
  const K = [[0.29, 0.02], [0.24, -0.07], [0.1, -0.145], [-0.08, -0.15], [-0.25, -0.075], [-0.37, 0.02], [-0.2, 0.05], [0.05, 0.055]];
  krivka(c, K, true); c.fillStyle = svisle(c, -0.16, 0.06, [0, svet(b1, 0.22)], [0.5, b1], [1, tmav(b1, 0.4)]); c.fill(); c.save(); c.clip();
  c.strokeStyle = alfa(svet(b2, 0.2), 0.85); c.lineWidth = 0.011; c.beginPath(); for (const x of [0.17, 0.05, -0.08, -0.2]) { c.moveTo(x, -0.17); c.quadraticCurveTo(x + 0.025, -0.06, x - 0.01, 0.0); } c.moveTo(0.3, -0.035); c.quadraticCurveTo(0, -0.045, -0.36, 0.0); c.stroke();
  c.strokeStyle = alfa(d.id === 'karetapr' ? '#5a2e10' : '#d9c98a', 0.35); c.lineWidth = 0.007; for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) { const x = 0.22 - i * 0.12, a = -PI * 0.5 + (j - 3) * 0.33; c.beginPath(); c.moveTo(x, -0.02); c.lineTo(x + cos(a) * 0.1, -0.02 + sin(a) * 0.1); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,.2)'; elipsa(c, 0.03, -0.122, 0.13, 0.014, 0.02); c.fill(); c.restore();
  ploutva(-0.24, 0.035, 0.15, 0.05, 2.45 - z * 0.3, kuze); ploutva(0.18, 0.03, 0.33, 0.07, 1.95 + s * 0.62, kuze);
}
function meduza(c, d, p) {
  const [b1, b2] = d.b, ob = d.obracena;
  if (ob) { c.translate(0, 0.1); c.scale(1, -0.72); }
  const s = sin(TAU * p), R = 0.4 + s * 0.045, V = 0.3 - s * 0.045;
  if (ob) for (let i = 0; i < 11; i++) { const x = (i - 5) * 0.075, v = 0.42 - Math.abs(i - 5) * 0.025; c.strokeStyle = i % 2 ? b2 : svet(b2, 0.25); c.lineCap = 'round'; c.lineWidth = 0.05; c.beginPath(); c.moveTo(x * 0.8, 0); c.quadraticCurveTo(x * 1.2 + s * 0.02, v * 0.5, x * 1.5 + sin(TAU * p + i) * 0.03, v); c.stroke(); c.fillStyle = svet(b1, 0.45); for (let j = 1; j < 4; j++) { kruh(c, x * (0.8 + j * 0.2) + sin(TAU * p + i) * 0.01 * j, v * j / 3.4, 0.022); c.fill(); } }
  else {
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.09; pas(c, u => [x * (1 + u * 0.7) + sin(TAU * p - u * 5 + i) * 0.045 * u, -0.05 + u * 0.72], u => 0.028 * (1 - u * 0.8) * (0.8 + 0.4 * sin(u * 22 + i)), 22); c.fillStyle = alfa(svet(b2, 0.35), 0.5); c.fill(); }
    c.strokeStyle = alfa(b1, 0.55); c.lineWidth = 0.008; for (let i = 0; i < 19; i++) { const x = (i / 18 * 2 - 1) * R * 0.97, y = -0.02 + V * 0.12 * (1 - Math.pow(i / 9 - 1, 2)); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x * 1.03 + sin(TAU * p + i) * 0.02, y + 0.13, x * 1.02 + sin(TAU * p - 1 + i * 0.7) * 0.05, y + 0.24 + (i % 3) * 0.05); c.stroke(); }
  }
  const zvon = () => { c.beginPath(); c.moveTo(-R, 0); c.bezierCurveTo(-R * 1.02, -V * 1.15, R * 1.02, -V * 1.15, R, 0); for (let i = 0; i < 8; i++) { const x = R - (i + 1) * R / 4; c.quadraticCurveTo(x + R / 8, 0.035, x, 0); } c.closePath(); };
  zvon(); const g = c.createRadialGradient(0, -V * 0.35, 0.02, 0, -V * 0.3, R * 1.05); g.addColorStop(0, ob ? svet(b1, 0.3) : alfa(b2, 0.6)); g.addColorStop(0.55, ob ? b1 : alfa(b1, 0.42)); g.addColorStop(1, ob ? tmav(b1, 0.2) : 'rgba(245,250,255,.8)'); c.fillStyle = g; c.fill(); c.save(); c.clip();
  if (!ob) { c.strokeStyle = alfa(mix(b2, '#d86ad0', 0.35), 0.85); c.lineWidth = 0.024; for (const [x, r] of [[-0.12, 0.052], [0.12, 0.052], [-0.03, 0.045], [0.06, 0.04]]) { c.beginPath(); c.ellipse(x, -V * 0.44, r, r * 0.62, 0, 0.6, TAU - 0.5); c.stroke(); } c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 0.006; c.beginPath(); for (let i = -4; i <= 4; i++) { c.moveTo(i * 0.02, -V * 0.75); c.quadraticCurveTo(i * 0.08, -V * 0.4, i * R / 4.4, 0); } c.stroke(); }
  else { c.fillStyle = 'rgba(255,255,255,.4)'; for (let i = -4; i <= 4; i++) { elipsa(c, i * 0.085, -0.03, 0.02, 0.035); c.fill(); } }
  c.fillStyle = 'rgba(255,255,255,.5)'; elipsa(c, -R * 0.35, -V * 0.62, R * 0.25, V * 0.08, -0.45); c.fill(); c.restore();
}
function zebrovka(c, d, p) {
  const g = c.createRadialGradient(-0.06, -0.12, 0.02, 0, 0, 0.45); g.addColorStop(0, 'rgba(235,252,255,.55)'); g.addColorStop(0.7, 'rgba(170,225,250,.22)'); g.addColorStop(1, 'rgba(225,248,255,.6)');
  const tv = [[0, -0.42], [0.2, -0.33], [0.29, -0.05], [0.24, 0.24], [0.12, 0.42], [0.03, 0.3], [-0.03, 0.3], [-0.12, 0.42], [-0.24, 0.24], [-0.29, -0.05], [-0.2, -0.33]]; krivka(c, tv, true); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(230,250,255,.65)'; c.lineWidth = 0.012; c.stroke();
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.115; for (let j = 0; j < 17; j++) { const u = j / 16, y = -0.36 + u * 0.64, q = x * sin(PI * (0.12 + u * 0.8)) * 1.1, f = ((u * 2.2 - p * 2 + i * 0.13) % 1 + 1) % 1; c.fillStyle = `hsla(${Math.round(f * 340)},100%,${66 + 12 * sin(f * TAU)}%,.92)`; c.fillRect(q - 0.02, y, 0.04, 0.022); } }
}
function chapadlo(c, x0, y0, a, dl, w, vl, barva, p, prisavky) {
  const f = u => { const q = a + vl * u * 2.2 + sin(TAU * p - u * 4) * 0.28 * u; return [x0 + cos(q) * dl * u, y0 + sin(q) * dl * u]; };
  pas(c, f, u => w * (1 - u * 0.86), 14); c.fillStyle = barva; c.fill();
  if (prisavky) { c.fillStyle = prisavky; for (let i = 1; i < 8; i++) { const q = f(i / 8.5); kruh(c, q[0], q[1] + w * 0.3 * (1 - i / 9), w * 0.24 * (1 - i / 11)); c.fill(); } }
}
function hlavonozec(c, d, p, st) {
  const jina = st.faze2 ? 1 : 0, b1 = d.b[jina], b2 = d.b[1 - jina], mim = d.id === 'mimicka';
  if (d.tvar === 'chobotnice') {
    for (let i = 0; i < 4; i++) chapadlo(c, 0.03 - i * 0.03, 0.02, [0.25, 0.75, 2.3, 2.85][i], 0.4, 0.034, i < 2 ? -0.18 : 0.2, tmav(b1, 0.3), p + i * 0.21);
    c.save(); c.translate(-0.06, -0.09); c.rotate(-0.5); const g = c.createRadialGradient(-0.06, -0.1, 0.02, -0.05, 0, 0.27); g.addColorStop(0, svet(b1, 0.35)); g.addColorStop(0.55, b1); g.addColorStop(1, tmav(b1, 0.3)); krivka(c, [[0.14, 0.02], [0.08, -0.13], [-0.1, -0.17 - sin(TAU * p) * 0.012], [-0.26, -0.1], [-0.3, 0.04], [-0.18, 0.13], [0.02, 0.13]], true); c.fillStyle = g; c.fill(); c.save(); c.clip(); for (let i = 0; i < 34; i++) { c.fillStyle = mim ? alfa(b2, 0) : i % 2 ? alfa(b2, 0.5) : alfa(tmav(b1, 0.6), 0.22); kruh(c, nah(i) * 0.46 - 0.31, nah(i + 40) * 0.34 - 0.18, 0.008 + nah(i + 11) * 0.014); c.fill(); } if (mim) { c.fillStyle = alfa(b2, 0.85); for (let i = 0; i < 5; i++) { c.save(); c.translate(-0.24 + i * 0.085, 0); c.rotate(0.2); c.fillRect(-0.014, -0.25, 0.028, 0.5); c.restore(); } } c.restore(); c.restore();
    for (let i = 0; i < 4; i++) { const a = [0.05, 0.55, 1.9, 2.55][i]; chapadlo(c, 0.06 - i * 0.045, 0.03, a, 0.46 - i * 0.015, 0.042, i < 2 ? -0.22 : 0.24, b1, p + i * 0.27 + 0.1, svet(b1, 0.55)); if (mim) { c.fillStyle = alfa(b2, 0.8); for (let j = 1; j < 6; j++) { const u = j / 6.5, q = a + (i < 2 ? -0.22 : 0.24) * u * 2.2 + sin(TAU * (p + i * 0.27 + 0.1) - u * 4) * 0.28 * u; elipsa(c, 0.06 - i * 0.045 + cos(q) * (0.46 - i * 0.015) * u, 0.03 + sin(q) * (0.46 - i * 0.015) * u, 0.011, 0.036 * (1 - u * 0.8), q); c.fill(); } } }
    c.fillStyle = b1; elipsa(c, 0.055, -0.03, 0.11, 0.085, 0.4); c.fill(); c.fillStyle = svet(b1, 0.2); elipsa(c, 0.075, -0.085, 0.052, 0.04); c.fill(); c.fillStyle = '#f6e7b0'; elipsa(c, 0.085, -0.088, 0.03, 0.024); c.fill(); c.fillStyle = '#0c0c10'; c.beginPath(); c.roundRect(0.063, -0.094, 0.045, 0.011, 0.005); c.fill(); return;
  }
  const kal = d.tvar === 'kalmar', H = kal ? 0.085 : 0.165, lem = [], lem2 = [];
  if (kal) { const m = sin(TAU * p) * 0.03; c.fillStyle = alfa(svet(b1, 0.2), 0.9); c.beginPath(); c.moveTo(-0.18, -0.05); c.quadraticCurveTo(-0.32, -0.21 - m, -0.42, -0.1 - m); c.quadraticCurveTo(-0.44, 0, -0.42, 0.1 + m); c.quadraticCurveTo(-0.32, 0.21 + m, -0.18, 0.05); c.fill(); }
  else { for (let i = 0; i <= 16; i++) { const u = i / 16, x = 0.2 - u * 0.62, e = H * Math.pow(sin(PI * Math.min(1, 0.18 + u * 0.8)), 0.6) + 0.035, q = sin(TAU * p * 2 - u * 12) * 0.018; lem.push([x, -e + q]); lem2.push([x, e + q]); } krivka(c, lem.concat(lem2.reverse()), true); c.fillStyle = alfa(svet(b1, 0.3), 0.75); c.fill(); }
  const chn = kal ? 7 : 8; for (let i = 0; i < chn; i++) { const o = (i - (chn - 1) / 2) / chn, f = u => [0.2 + u * (kal ? 0.3 : 0.27), o * H * 1.5 * (1 - u * 0.4) + sin(TAU * p + i * 0.8 - u * 3) * 0.02 * u + (kal ? 0 : 0.05 * u * u)]; pas(c, f, u => (kal ? 0.013 : 0.022) * (1 - u * 0.8), 10); c.fillStyle = i % 2 ? b1 : tmav(b1, 0.18); c.fill(); }
  krivka(c, [[0.22, -H * 0.5], [0.1, -H * 0.92], [-0.12, -H], [-0.32, -H * 0.72], [-0.44, 0], [-0.32, H * 0.72], [-0.12, H], [0.1, H * 0.92], [0.22, H * 0.55], [0.27, 0]], true); c.fillStyle = svisle(c, -H, H, [0, tmav(b1, 0.3)], [0.4, b1], [1, svet(b1, 0.55)]); c.fill(); c.save(); c.clip();
  if (kal) for (let i = 0; i < 40; i++) { c.fillStyle = alfa(b2, 0.6); kruh(c, nah(i) * 0.66 - 0.43, nah(i + 50) * 0.15 - 0.085, 0.006 + nah(i + 9) * 0.006); c.fill(); }
  else { c.strokeStyle = alfa(d.id === 'plamenna' ? (jina ? '#c2243a' : '#ffd23a') : b2, 0.65); c.lineWidth = 0.026; for (let i = 0; i < 9; i++) { const x = 0.16 - i * 0.068 + sin(TAU * p) * 0.01; c.beginPath(); c.moveTo(x, -H); c.bezierCurveTo(x - 0.05, -H * 0.4, x + 0.05, H * 0.1, x - 0.03, H * 0.7); c.stroke(); } if (d.id === 'plamenna') { c.fillStyle = '#ff5fa8'; for (let i = 0; i < 7; i++) { elipsa(c, 0.12 - i * 0.08, -H * 0.7 + (i % 2) * 0.05, 0.03, 0.022); c.fill(); } } }
  c.fillStyle = 'rgba(255,255,255,.25)'; elipsa(c, -0.1, -H * 0.62, 0.2, H * 0.12); c.fill(); c.restore();
  const er = kal ? 0.032 : 0.036; c.fillStyle = svet(b1, 0.3); elipsa(c, 0.2, -0.015, er * 1.4, er * 1.25); c.fill(); c.fillStyle = '#f2ecc8'; kruh(c, 0.2, -0.015, er); c.fill(); c.strokeStyle = '#0b0c12'; c.lineWidth = er * 0.42; c.beginPath(); if (kal) { kruh(c, 0.2, -0.015, er * 0.35); } else { c.moveTo(0.2 - er * 0.75, -0.02); c.quadraticCurveTo(0.2 - er * 0.35, 0.005, 0.2, -0.012); c.quadraticCurveTo(0.2 + er * 0.35, 0.005, 0.2 + er * 0.75, -0.02); } c.stroke();
}
function konik(c, d, p) {
  const [b1, b2] = d.b, duch = d.id === 'duch', k = sin(TAU * p) * 0.012;
  if (duch) {                       // jehlovka duchová visí hlavou dolů, samé třásně
    c.rotate(0.95 + k); const list = (x, y, a, d2, s) => { c.save(); c.translate(x, y); c.rotate(a + sin(TAU * p + x * 9) * 0.08); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(d2 * 0.3, -s, d2 * 0.9, -s, d2, 0); c.bezierCurveTo(d2 * 0.8, s, d2 * 0.3, s, 0, 0); c.fillStyle = alfa(mix(b1, b2, 0.35), 0.8); c.fill(); c.strokeStyle = alfa(b2, 0.85); c.lineWidth = 0.008; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(0, 0); c.lineTo(d2 * 0.94, s * (-0.7 + i * 0.45)); c.stroke(); } c.restore(); };
    list(0.02, -0.03, -1.9, 0.26, 0.08); list(0.06, 0.04, 1.75, 0.3, 0.11); list(-0.42, 0, PI, 0.2, 0.11); list(-0.2, -0.03, -2.0, 0.12, 0.05); list(-0.16, 0.03, 2.1, 0.12, 0.05);
    pas(c, u => [0.52 - u * 0.97, sin(u * 5) * 0.015], u => u < 0.2 ? 0.02 : 0.045 * (1 - Math.abs(u - 0.45)), 24); c.fillStyle = b1; c.fill(); c.save(); c.clip(); c.fillStyle = b2; for (let i = 0; i < 16; i++) c.fillRect(0.42 - i * 0.056, -0.08, 0.016, 0.16); c.restore();
    c.strokeStyle = b2; c.lineWidth = 0.01; c.beginPath(); for (let i = 0; i < 12; i++) { const x = 0.3 - i * 0.06; c.moveTo(x, -0.03); c.lineTo(x - 0.03, -0.09); c.moveTo(x, 0.03); c.lineTo(x - 0.03, 0.09); } c.stroke(); oko(c, 0.3, -0.012, 0.02, '#f7e4a0'); return;
  }
  c.rotate(k * 2); const S = [[0.12, -0.4], [0.02, -0.38], [-0.055, -0.27], [-0.02, -0.12], [0.06, 0.02], [0.05, 0.16], [-0.02, 0.29], [-0.04, 0.42], [0.04, 0.5], [0.13, 0.47], [0.14, 0.4], [0.08, 0.375]];
  const f = u => { const q = u * (S.length - 1), i = Math.min(S.length - 2, Math.floor(q)), t = q - i, a = S[Math.max(0, i - 1)], b = S[i], e = S[i + 1], g = S[Math.min(S.length - 1, i + 2)], h = j => 0.5 * (2 * b[j] + (e[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * e[j] - g[j]) * t * t + (3 * b[j] - a[j] - 3 * e[j] + g[j]) * t * t * t); return [h(0), h(1)]; };
  const w = u => u < 0.12 ? 0.06 : u < 0.55 ? 0.058 + 0.055 * sin(PI * (u - 0.12) / 0.43) : 0.056 * (1 - (u - 0.55) / 0.5) + 0.008;
  c.fillStyle = alfa(svet(b1, 0.45), 0.8); c.beginPath(); c.moveTo(-0.06, -0.12); c.quadraticCurveTo(-0.2 - sin(TAU * p * 3) * 0.012, -0.05, -0.05, 0.08); c.fill();
  pas(c, f, w, 40); c.fillStyle = b1; c.fill(); c.save(); c.clip(); c.strokeStyle = alfa(b2, 0.7); c.lineWidth = 0.012; for (let i = 2; i < 26; i++) { const u = i / 27, q = f(u), r = f(u + 0.02), a = Math.atan2(r[1] - q[1], r[0] - q[0]) + PI / 2; c.beginPath(); c.moveTo(q[0] - cos(a) * 0.14, q[1] - sin(a) * 0.14); c.lineTo(q[0] + cos(a) * 0.14, q[1] + sin(a) * 0.14); c.stroke(); } c.restore();
  pas(c, u => { const q = f(0.1 + u * 0.5); return [q[0] + w(0.1 + u * 0.5) * 0.45, q[1]]; }, u => 0.03 * sin(PI * u), 16); c.fillStyle = 'rgba(255,244,206,.5)'; c.fill();
  c.fillStyle = b1; krivka(c, [[0.02, -0.46], [0.1, -0.47], [0.17, -0.41], [0.31, -0.375], [0.325, -0.34], [0.2, -0.345], [0.1, -0.31], [0, -0.34]], true); c.fill(); c.fillStyle = b2; c.beginPath(); c.moveTo(0.0, -0.44); c.lineTo(-0.02, -0.53); c.lineTo(0.03, -0.49); c.lineTo(0.06, -0.545); c.lineTo(0.09, -0.46); c.fill(); oko(c, 0.11, -0.405, 0.026, '#fbe9b0');
}
function plz(c, d, p) {
  const [b1, b2] = d.b, v = x => sin(TAU * p + x * 9) * 0.014;
  c.fillStyle = b2; const lem = []; for (let i = 0; i <= 22; i++) { const x = 0.5 - i / 22; lem.push([x, 0.05 + v(x) + (i % 2) * 0.026]); } c.beginPath(); c.moveTo(0.5, 0); lem.forEach(q => c.lineTo(q[0], q[1])); c.lineTo(-0.5, 0); c.closePath(); c.fill();
  krivka(c, [[0.5, 0.03], [0.42, -0.08], [0.2, -0.14], [-0.1, -0.15], [-0.34, -0.1], [-0.52, 0.03], [0, 0.055]], true); c.fillStyle = svisle(c, -0.16, 0.06, [0, svet(b1, 0.3)], [0.6, b1], [1, tmav(b1, 0.2)]); c.fill(); c.save(); c.clip(); c.strokeStyle = b2; c.lineWidth = 0.022; for (const y of [-0.105, -0.045]) { c.beginPath(); c.moveTo(0.46, y + 0.05); c.quadraticCurveTo(0, y - 0.03, -0.5, y + 0.06); c.stroke(); } c.restore();
  for (let i = 0; i < 7; i++) { const a = -PI * 0.5 + (i - 3) * 0.33 - 0.25, l = 0.17 + sin(TAU * p + i) * 0.012; c.strokeStyle = i % 2 ? b2 : svet(b2, 0.35); c.lineWidth = 0.022; c.lineCap = 'round'; c.beginPath(); c.moveTo(-0.25, -0.11); c.quadraticCurveTo(-0.25 + cos(a) * l * 0.6, -0.11 + sin(a) * l * 0.4, -0.25 + cos(a) * l, -0.11 + sin(a) * l); c.stroke(); }
  c.strokeStyle = svet(b2, 0.1); c.lineWidth = 0.032; c.beginPath(); c.moveTo(0.34, -0.09); c.lineTo(0.38 + v(0), -0.23); c.moveTo(0.27, -0.11); c.lineTo(0.29 + v(1), -0.25); c.stroke(); c.strokeStyle = tmav(b1, 0.2); c.lineWidth = 0.008; c.beginPath(); for (let i = 0; i < 4; i++) { c.moveTo(0.34 + i * 0.01, -0.13 - i * 0.026); c.lineTo(0.385 + i * 0.007, -0.13 - i * 0.026); } c.stroke();
}
function kapustnak(c, d, p) {
  const [b1, b2] = d.b, v = x => 0.045 * Math.pow(Math.max(0, 0.2 - x), 1.6) * sin(TAU * p) * 3, Y = q => [q[0], q[1] + v(q[0])];
  prsni(c, 0.2, 0.08, 0.15, 0.05, -1.05 - sin(TAU * p) * 0.15, tmav(b1, 0.35));
  const T = [[0.47, 0.0], [0.42, -0.06], [0.32, -0.095], [0.14, -0.145], [-0.08, -0.15], [-0.27, -0.09], [-0.38, -0.045], [-0.48, -0.075], [-0.555, -0.01], [-0.5, 0.06], [-0.38, 0.045], [-0.2, 0.1], [0.02, 0.135], [0.2, 0.12], [0.34, 0.085], [0.44, 0.07]].map(Y);
  krivka(c, T, true); c.fillStyle = svisle(c, -0.16, 0.14, [0, svet(b1, 0.1)], [0.35, b1], [1, tmav(b1, 0.3)]); c.fill(); c.save(); c.clip(); c.strokeStyle = alfa(b2, 0.55); c.lineWidth = 0.006; for (let i = 0; i < 15; i++) { const x = 0.28 - i * 0.05; c.beginPath(); c.moveTo(x, -0.16); c.quadraticCurveTo(x + 0.02, 0, x - 0.01, 0.14); c.stroke(); } c.fillStyle = 'rgba(120,150,96,.28)'; for (let i = 0; i < 16; i++) { elipsa(c, nah(i) * 0.6 - 0.32, -0.12 + nah(i + 20) * 0.08, 0.03, 0.012); c.fill(); } c.fillStyle = 'rgba(255,255,255,.16)'; elipsa(c, 0.02, -0.115, 0.22, 0.016); c.fill(); c.restore();
  c.fillStyle = svet(b1, 0.16); elipsa(c, 0.435, 0.03, 0.05, 0.05, 0.2); c.fill(); c.fillStyle = tmav(b1, 0.6); elipsa(c, 0.465, -0.005, 0.008, 0.006); c.fill(); for (let i = 0; i < 9; i++) { kruh(c, 0.43 + (i % 3) * 0.018, 0.02 + Math.floor(i / 3) * 0.014, 0.0028); c.fill(); } c.strokeStyle = tmav(b1, 0.6); c.lineWidth = 0.006; c.beginPath(); c.moveTo(0.475, 0.052); c.quadraticCurveTo(0.44, 0.072, 0.4, 0.06); c.stroke(); oko(c, 0.375, -0.028, 0.009, '#2a2a2a'); prsni(c, 0.22, 0.09, 0.17, 0.055, -0.8 + sin(TAU * p) * 0.2, svet(b1, 0.05));
}
function nautilus(c, d, p) {
  const [b1, b2] = d.b; for (let i = 0; i < 11; i++) chapadlo(c, 0.2, 0.06 + (i - 5) * 0.012, 0.2 + (i - 5) * 0.16, 0.27 + (i % 3) * 0.03, 0.014, 0.05, i % 2 ? '#e8b48c' : '#d99a72', p + i * 0.13);
  krivka(c, [[0.26, -0.05], [0.2, -0.22], [0.0, -0.33], [-0.22, -0.27], [-0.34, -0.06], [-0.3, 0.16], [-0.12, 0.29], [0.08, 0.27], [0.2, 0.16]], true); const g = c.createRadialGradient(-0.1, -0.12, 0.02, -0.04, 0, 0.36); g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, b1); g.addColorStop(1, tmav(b1, 0.25)); c.fillStyle = g; c.fill(); c.save(); c.clip(); c.fillStyle = b2; for (let i = 0; i < 9; i++) { const a = -0.55 - i * 0.36; c.beginPath(); c.moveTo(cos(a) * 0.1, 0.02 + sin(a) * 0.1); c.quadraticCurveTo(cos(a + 0.18) * 0.26, sin(a + 0.18) * 0.26, cos(a + 0.05) * 0.42, sin(a + 0.05) * 0.42); c.lineTo(cos(a - 0.13) * 0.42, sin(a - 0.13) * 0.42); c.quadraticCurveTo(cos(a + 0.02) * 0.24, sin(a + 0.02) * 0.24, cos(a) * 0.1, 0.02 + sin(a) * 0.1); c.fill(); } c.fillStyle = '#33241c'; kruh(c, 0.0, 0.05, 0.055); c.fill(); c.restore();
  c.fillStyle = '#c0683c'; krivka(c, [[0.1, -0.16], [0.24, -0.1], [0.27, 0.02], [0.17, 0.05]], true); c.fill(); c.fillStyle = '#f2dcc0'; elipsa(c, 0.18, 0.07, 0.055, 0.05); c.fill(); c.fillStyle = '#15100c'; elipsa(c, 0.19, 0.07, 0.012, 0.028); c.fill();
}
function hvezda(c, d) {
  const [b1, b2] = d.b; c.scale(1, 0.66); const T = []; for (let i = 0; i < 20; i++) { const a = -PI / 2 + i * PI / 10, f = i % 4 === 0 ? 0.49 : i % 4 === 2 ? 0.25 : 0.33; T.push([cos(a) * f, sin(a) * f]); }
  c.save(); c.translate(0.02, 0.06); krivka(c, T, true); c.fillStyle = tmav(b1, 0.55); c.fill(); c.restore(); krivka(c, T, true); const g = c.createRadialGradient(-0.08, -0.12, 0.02, 0, 0, 0.5); g.addColorStop(0, svet(b1, 0.45)); g.addColorStop(0.5, b1); g.addColorStop(1, tmav(b1, 0.2)); c.fillStyle = g; c.fill();
  for (let i = 0; i < 5; i++) { const a = -PI / 2 + i * TAU / 5; c.fillStyle = b2; for (let j = 1; j < 6; j++) { kruh(c, cos(a) * j * 0.078, sin(a) * j * 0.078, 0.026 - j * 0.003); c.fill(); } c.fillStyle = alfa(b2, 0.7); for (const q of [-0.32, 0.32]) for (let j = 1; j < 4; j++) { kruh(c, cos(a + q) * (0.06 + j * 0.07), sin(a + q) * (0.06 + j * 0.07), 0.013); c.fill(); } } c.fillStyle = svet(b2, 0.4); kruh(c, 0, 0, 0.035); c.fill();
}
function uhor(c, d, p) {
  const [b1, b2] = d.b, s = sin(TAU * p), f = u => [0.05 * s * u + (u > 0.8 ? Math.pow((u - 0.8) / 0.2, 1.4) * 0.17 : 0) + sin(u * 4 + TAU * p) * 0.022 * u, 0.5 - u * 0.98 + (u > 0.88 ? (u - 0.88) * 0.55 : 0)];
  pas(c, f, u => 0.05 * (u > 0.93 ? 1 - (u - 0.93) * 7 : 1) * (0.85 + u * 0.15), 26); c.fillStyle = svet(b1, 0.1); c.fill(); c.save(); c.clip(); c.fillStyle = b2; for (let i = 0; i < 24; i++) { const u = i / 25, q = f(u); kruh(c, q[0] + (nah(i) - 0.5) * 0.07, q[1], 0.011 + nah(i + 30) * 0.008); c.fill(); } c.restore();
  c.save(); pas(c, u => { const q = f(u); return [q[0] - 0.025, q[1]]; }, () => 0.012, 20); c.fillStyle = 'rgba(60,46,24,.28)'; c.fill(); c.restore(); const h = f(0.94); oko(c, h[0] + 0.015, h[1] - 0.012, 0.026, '#f5efd8'); c.strokeStyle = 'rgba(40,30,20,.7)'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(h[0] + 0.09, h[1] + 0.028); c.lineTo(h[0] + 0.045, h[1] + 0.03); c.stroke();
}
function plochy(c, d, p) {
  const [b1, b2] = d.b, v = i => sin(TAU * p + i) * 0.007, H = [], D = []; for (let i = 0; i <= 14; i++) { const u = i / 14, x = 0.42 - u * 0.78, e = Math.pow(sin(PI * Math.min(1, 0.05 + u * 0.93)), 0.75); H.push([x, -0.1 * e + v(i)]); D.push([x + 0.01, 0.07 * e + v(i + 2)]); }
  c.fillStyle = tmav(b1, 0.1); c.beginPath(); c.moveTo(-0.33, -0.02); c.quadraticCurveTo(-0.46, -0.07, -0.51, -0.05); c.quadraticCurveTo(-0.52, 0.02, -0.5, 0.05); c.quadraticCurveTo(-0.42, 0.05, -0.33, 0.02); c.fill();
  krivka(c, H.concat(D.reverse()), true); c.fillStyle = alfa(tmav(b1, 0.22), 0.95); c.fill(); c.save(); c.scale(0.92, 0.72); krivka(c, H.concat(D), true); c.fillStyle = svisle(c, -0.1, 0.08, [0, svet(b1, 0.15)], [1, tmav(b1, 0.12)]); c.fill(); c.clip(); for (let i = 0; i < 30; i++) { const x = nah(i) * 0.7 - 0.32, y = nah(i + 30) * 0.16 - 0.09; c.strokeStyle = i % 3 ? alfa(b2, 0.85) : 'rgba(110,170,220,.8)'; c.lineWidth = 0.008; elipsa(c, x, y, 0.012 + nah(i + 60) * 0.016, 0.009 + nah(i + 60) * 0.008); c.stroke(); } c.restore();
  for (const [x, y] of [[0.3, -0.075], [0.235, -0.09]]) { c.fillStyle = b1; elipsa(c, x, y, 0.032, 0.03); c.fill(); oko(c, x + 0.006, y - 0.008, 0.017, '#eadb9a'); } c.strokeStyle = tmav(b1, 0.7); c.lineWidth = 0.01; c.beginPath(); c.moveTo(0.415, -0.01); c.quadraticCurveTo(0.38, 0.005, 0.355, -0.008); c.stroke();
}

const KRESBY = { ryba: (c, d, p, s) => ryba(c, d, p, RYBY[d.id] || RYBY.chnapalm, s), kulata, perutyn, dlouha, zralok, delfin, rejnok, zelva, meduza, zebrovka, chobotnice: hlavonozec, sepie: hlavonozec, kalmar: hlavonozec, konik, plz, kapustnak, nautilus, hvezda, uhor, plochy };
KRESBY.vysoka = KRESBY.ryba;
const OBAL = { ryba: [-0.6, -0.44, 0.56, 0.44], vysoka: [-0.5, -0.5, 0.56, 0.5], kulata: [-0.6, -0.52, 0.6, 0.48], perutyn: [-0.56, -0.56, 0.56, 0.54], dlouha: [-0.56, -0.17, 0.54, 0.17], zralok: [-0.56, -0.32, 0.54, 0.24], delfin: [-0.62, -0.26, 0.54, 0.22], rejnok: [-0.8, -0.44, 0.48, 0.52],
  zelva: [-0.48, -0.36, 0.52, 0.42], meduza: [-0.52, -0.36, 0.52, 0.72], zebrovka: [-0.36, -0.46, 0.36, 0.46], chobotnice: [-0.56, -0.42, 0.58, 0.54], sepie: [-0.5, -0.24, 0.54, 0.26], kalmar: [-0.5, -0.24, 0.54, 0.24], konik: [-0.52, -0.62, 0.52, 0.62], plz: [-0.56, -0.32, 0.56, 0.12],
  kapustnak: [-0.62, -0.22, 0.54, 0.32], nautilus: [-0.4, -0.38, 0.58, 0.42], hvezda: [-0.54, -0.36, 0.54, 0.38], uhor: [-0.2, -0.56, 0.36, 0.56], plochy: [-0.56, -0.16, 0.48, 0.12] };
/* za jak dlouho proběhne jedna smyčka pohybu (s) */
const TAKT = d => ({ zralok: d.len > 500 ? 5.2 : d.len > 150 ? 2.8 : 1.6, rejnok: d.len > 300 ? 4.6 : d.len > 150 ? 3 : 2.2, zelva: 3.4, meduza: 3.2, zebrovka: 2.6, delfin: 1.5, kapustnak: 3.6, hvezda: 9, plz: 3, uhor: 3.4, konik: 3.2, chobotnice: 3.6, sepie: 2.4, kalmar: 1.6, nautilus: 3, dlouha: d.id === 'barakuda' ? 1.3 : 2.4, perutyn: 3.2, plochy: 2.6, kulata: 1.5 }[d.tvar] || 0.55 + d.len / 90);
function kresli(c, d, p, st) { c.save(); c.lineCap = 'butt'; c.lineJoin = 'round'; (KRESBY[d.tvar] || KRESBY.ryba)(c, d, p, st || {}); c.restore(); }
window.LagunaTvorove = { kresli, OBAL, TAKT, RYBY, mix, tmav, svet, alfa, krivka, pas, nah, rgb };
})();
