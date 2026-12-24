/* ============================================================
   obraz.js – kreslení scény Laguny (LagunaObraz)
   kresli(c, st) – celý snímek do kontextu c:
     st = {W, H (body), k (bodů na jednotku), camX, camY, t, den 0–1, zlato 0–1, L, D (osazení), ryby, bubliny, musle, zevy, pot,
           dest 0–1, velryba, kveteni 0–1, stopa, pixel, primo (bez mezipaměti – fotky), foto (blesk), kresliMusli}
   Nehybné věci se předkreslí po dílech, tvorové a rostliny po snímcích pohybu; světlo (útlum s hloubkou, noc, baterka,
   paprsky) je malé plátno, kterým se hotová scéna vynásobí.
   ============================================================ */
(function () {
'use strict';
const T = window.LagunaTvorove, S = window.LagunaScena, { mix, tmav, svet, alfa, pas, krivka } = T, { hl, clamp } = S;
const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, DIL = 400;
const plat = (w, h, cti, plne) => { const p = document.createElement('canvas'); p.width = Math.max(1, Math.ceil(w)); p.height = Math.max(1, Math.ceil(h)); p.x = p.getContext('2d', { willReadFrequently: !!cti, alpha: !plne }); return p; };

/* ---------- mezipaměť předkreslených kousků ---------- */
const pamet = new Map(); let bodu = 0, snimekC = 0, pixel = false, primo = false, novych = 0; const LIMIT = 34e6;
function vezmi(klic, w, h, kresba, obrys) {
  if (!primo) { const s = pamet.get(klic); if (s) { s.u = snimekC; return s; } }
  const s = plat(w, h, pixel); s.u = snimekC; kresba(s.x); novych++;
  if (pixel && obrys !== null) zpixeluj(s.x, s.width, s.height, obrys);
  if (!primo) { pamet.set(klic, s); bodu += s.width * s.height; if (bodu > LIMIT) uklid(); }
  return s;
}
function uklid() { const v = [...pamet].sort((a, b) => a[1].u - b[1].u); for (const [k, s] of v) { if (bodu < LIMIT * 0.7 || s.u >= snimekC - 1) break; bodu -= s.width * s.height; s.width = s.height = 0; pamet.delete(k); } }
function vycisti() { novyRozmer = true; for (const s of pamet.values()) s.width = s.height = 0; pamet.clear(); bodu = 0; }
/* pixel art: ostré hrany a tmavý obrys, který drží siluetu */
function zpixeluj(c, w, h, obrys) {
  const id = c.getImageData(0, 0, w, h), d = id.data, a = new Uint8Array(w * h);
  for (let i = 0, j = 3; i < a.length; i++, j += 4) { a[i] = d[j] > 105 ? 1 : 0; d[j] = a[i] ? 255 : 0; }
  if (obrys) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (a[i]) continue; const n = a[i - w] ? i - w : a[i + w] ? i + w : a[i - 1] ? i - 1 : a[i + 1] ? i + 1 : -1; if (n < 0) continue; const o = i * 4, q = n * 4; d[o] = d[q] * 0.3; d[o + 1] = d[q + 1] * 0.34; d[o + 2] = d[q + 2] * 0.46 + 14; d[o + 3] = 255; }
  c.putImageData(id, 0, 0);
}
/* kousek zadaný rozsahem v jednotkách, měřítkem a kresbou s počátkem v patě */
function sprit(klic, o, m, kresba, obrys) {
  const ox = Math.ceil(-o[0] * m) + 2, oy = Math.ceil(-o[1] * m) + 2, s = vezmi(klic + '|' + m.toFixed(3), ox + o[2] * m + 3, oy + o[3] * m + 3, c => { c.translate(ox, oy); c.scale(m, m); kresba(c); }, obrys);
  s.ox = ox; s.oy = oy; return s;
}

/* ---------- stálé textury ---------- */
const KAU_N = 20; let kaustika = null, kauSloz = null, kuzel = null, zare = {}, paprsek = null;
function pripravTextury() {
  const w = 192, h = 96; kauSloz = plat(w, h, false, true); kaustika = [];
  const body = [], vz = new Float32Array(w * h), vx = new Float32Array(w * h), vy = new Float32Array(w * h); for (let i = 0; i < 34; i++) body.push([T.nah(i + 900) * w, T.nah(i + 950) * h, T.nah(i + 70) * TAU, 5 + 5 * T.nah(i + 30), i % 2 ? 1 : -1]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; vx[o] = x + 5 * sin(y / h * TAU * 2) + 3 * sin(x / w * TAU * 3 + 1); vy[o] = y + 4 * sin(x / w * TAU * 3) + 2 * cos(y / h * TAU * 2); }
  for (let n = 0; n < KAU_N; n++) {                                                                    // síť světla od vln: hrany mezi bludnými body, okraje navazují, dokola
    const u = n / KAU_N * TAU, B = body.map(q => [(q[0] + cos(q[2] + u * q[4]) * q[3] + w) % w, (q[1] + sin(q[2] + u * q[4]) * q[3] * 0.7 + h) % h]), p = plat(w, h, false, true), id = p.x.createImageData(w, h);
    for (let o = 0; o < vz.length; o++) { let a = 1e9, b = 1e9; for (const q of B) { let dx = Math.abs(vx[o] - q[0]) % w, dy = Math.abs(vy[o] - q[1]) % h; if (dx > w / 2) dx = w - dx; if (dy > h / 2) dy = h - dy; const d = dx * dx + dy * dy * 2.2; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      const e = Math.max(0, 1 - (Math.sqrt(b) - Math.sqrt(a)) / 9), v = Math.min(1, Math.pow(e, 2.6)) * 255, i = o * 4; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    p.x.putImageData(id, 0, 0); kaustika.push(p);
  }
  kuzel = plat(256, 192); const ik = kuzel.x.createImageData(256, 192);                              // baterka: teplý měkký kužel
  for (let y = 0; y < 192; y++) for (let x = 0; x < 256; x++) { const dx = x / 256, dy = (y - 96) / 96, sir = 0.07 + dx * 0.8, u = Math.abs(dy) / sir, v = Math.pow(Math.max(0, 1 - u * u), 1.4) * Math.pow(1 - dx, 1.15) * Math.min(1, dx * 9) * 1.15, o = (y * 256 + x) * 4; ik.data[o] = 255; ik.data[o + 1] = 243; ik.data[o + 2] = 214; ik.data[o + 3] = clamp(v, 0, 1) * 255; }
  kuzel.x.putImageData(ik, 0, 0);
  paprsek = plat(64, 128); const ip = paprsek.x.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const u = (x - 31.5) / 32, v = y / 128, o = (y * 64 + x) * 4, a = Math.pow(Math.max(0, 1 - u * u), 1.6) * Math.pow(1 - v, 1.3) * (0.75 + 0.25 * cos(u * 9)); ip.data[o] = 214; ip.data[o + 1] = 250; ip.data[o + 2] = 255; ip.data[o + 3] = a * 255; }
  paprsek.x.putImageData(ip, 0, 0);
}
function zar(barva) { if (zare[barva]) return zare[barva]; const p = plat(64, 64), g = p.x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, alfa(barva, 1)); g.addColorStop(0.35, alfa(barva, 0.42)); g.addColorStop(1, alfa(barva, 0)); p.x.fillStyle = g; p.x.fillRect(0, 0, 64, 64); return zare[barva] = p; }
function slozKaustiku(t) {          // dva sousední obrazce se prolínají
  const c = kauSloz.x, u = (t * 2.6) % KAU_N, i = Math.floor(u); c.globalAlpha = 1; c.drawImage(kaustika[i], 0, 0); c.globalAlpha = u - i; c.drawImage(kaustika[(i + 1) % KAU_N], 0, 0); c.globalAlpha = 1;
}

/* ================= POTÁPĚČ ================= */
const OBAL_POT = [-112, -40, 82, 46];
function potapec(c, p, druhy) {
  const oblek = '#23507c', tm = '#132c48', pruh = '#25d0b8', kuze = '#f0bf92', plout = '#ffc43a', K = sin(TAU * p) * (druhy ? 0.36 : 0.16);
  const noha = (s, vz) => {
    const a = K * s, kol = [-46 + 2 * a, 5 + 24 * a], kot = [-72 + 4 * Math.abs(a), 5 + 30 * a + 10 * sin(TAU * p + (s > 0 ? -0.9 : PI - 0.9)) * (druhy ? 1 : 0.4)], ob = vz ? tm : oblek;
    pas(c, u => { const q = 1 - u; return [q * q * -20 + 2 * q * u * kol[0] + u * u * kot[0], q * q * 4 + 2 * q * u * kol[1] + u * u * kot[1]]; }, u => 7.6 - u * 3.6, 10); c.fillStyle = ob; c.fill();
    const uh = Math.atan2(kot[1] - kol[1], kot[0] - kol[0]) + sin(TAU * p + (s > 0 ? -1.8 : PI - 1.8)) * (druhy ? 0.5 : 0.2); c.save(); c.translate(kot[0], kot[1]); c.rotate(uh); const g = c.createLinearGradient(0, 0, 40, 0); g.addColorStop(0, vz ? '#b07d1c' : tmav(plout, 0.1)); g.addColorStop(1, vz ? '#d39a28' : svet(plout, 0.25)); c.fillStyle = vz ? '#0d1c2c' : '#1a2c40'; c.beginPath(); c.roundRect(-5, -4.4, 13, 8.8, 4); c.fill(); c.fillStyle = g; c.beginPath(); c.moveTo(5, -4); c.quadraticCurveTo(22, -8.5, 38, -8.5); c.quadraticCurveTo(35, 0, 39, 7.5); c.quadraticCurveTo(22, 7, 5, 4); c.closePath(); c.fill(); c.strokeStyle = 'rgba(90,50,0,.45)'; c.lineWidth = 0.9; c.beginPath(); for (const y of [-3, 0, 3]) { c.moveTo(8, y); c.lineTo(35, y * 1.7); } c.stroke(); c.restore();
  };
  noha(-1, true);
  c.fillStyle = tm; pas(c, u => [12 + u * 40, 6 + sin(u * PI) * 6 + u * 2], () => 3.4, 8); c.fill();                       // vzdálená ruka
  noha(1, false);
  krivka(c, [[24, -7], [10, -10.5], [-8, -9], [-24, -5.5], [-29, 3], [-22, 10], [-4, 11.5], [12, 11], [23, 6]], true); const g = c.createLinearGradient(0, -11, 0, 12); g.addColorStop(0, '#4c86b8'); g.addColorStop(0.35, oblek); g.addColorStop(1, tm); c.fillStyle = g; c.fill();
  c.save(); c.clip(); c.strokeStyle = pruh; c.lineWidth = 3.2; c.beginPath(); c.moveTo(24, 1); c.quadraticCurveTo(0, 6, -30, 0); c.stroke(); c.strokeStyle = 'rgba(8,16,26,.6)'; c.lineWidth = 4; c.beginPath(); c.moveTo(-17, -12); c.lineTo(-19, 14); c.stroke(); c.fillStyle = '#c9d2d8'; c.fillRect(-20, 5, 5, 4); c.restore();
  c.fillStyle = '#6a3f24'; krivka(c, [[36, -13], [27, -15], [20, -10], [15 + sin(TAU * p) * 1.4, -13], [9, -8 + sin(TAU * p) * 1.6], [17, -4], [22, 1], [31, 3]], true); c.fill();    // vlasy vlají
  c.fillStyle = kuze; c.beginPath(); c.ellipse(34, -4, 9.6, 9, 0, 0, TAU); c.fill(); c.fillStyle = '#6a3f24'; c.beginPath(); c.ellipse(30.5, -7.4, 8.2, 7, -0.35, PI * 0.72, PI * 1.86); c.fill();
  c.strokeStyle = '#15202c'; c.lineWidth = 2; c.beginPath(); c.moveTo(25, -5.5); c.lineTo(36, -7); c.stroke(); c.fillStyle = '#1a2a38'; c.beginPath(); c.roundRect(35, -11.4, 10.4, 10, 3.4); c.fill(); const m = c.createLinearGradient(36, -11, 45, -2); m.addColorStop(0, '#d9fbff'); m.addColorStop(0.5, '#5fc3e2'); m.addColorStop(1, '#2a7fa8'); c.fillStyle = m; c.beginPath(); c.roundRect(37, -9.8, 7, 6.6, 2.2); c.fill();
  c.strokeStyle = '#ff7a4a'; c.lineCap = 'round'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(42, 2.6); c.quadraticCurveTo(35, 6, 30, -4); c.quadraticCurveTo(27, -14, 23, -25); c.stroke(); c.strokeStyle = '#fff2e0'; c.beginPath(); c.moveTo(24.4, -21); c.lineTo(23, -25); c.stroke();
  c.fillStyle = oblek; pas(c, u => [17 + u * 34, 3 + sin(u * PI) * 11 + u * 6], u => 4.6 - u * 1.2, 10); c.fill(); c.strokeStyle = pruh; c.lineWidth = 1.2; c.beginPath(); c.moveTo(20, 7); c.quadraticCurveTo(32, 16, 46, 12); c.stroke(); c.fillStyle = kuze; c.beginPath(); c.arc(52, 9.4, 3.8, 0, TAU); c.fill();
  c.fillStyle = '#e8543a'; c.beginPath(); c.roundRect(50, -1.6, 18, 13.6, 3); c.fill(); c.fillStyle = '#26323e'; c.beginPath(); c.roundRect(52, 0.6, 14, 9.4, 2); c.fill(); c.fillStyle = '#10171e'; c.beginPath(); c.roundRect(66, 0.2, 7, 10, 2); c.fill(); c.fillStyle = '#8fdcf2'; c.fillRect(71.4, 2, 1.8, 6); c.fillStyle = '#fff6d8'; c.beginPath(); c.roundRect(55, -5.4, 8, 4.2, 1.4); c.fill();
}

/* ================= SNÍMEK ================= */
let bg = null, sv = null, drobne = null, c = null, st = null, W = 0, H = 0, k = 1, ox = 0, oy = 0;
const X = x => x * k + ox, Y = y => y * k + oy;
/* kolik světla zbývá v hloubce d: červená mizí první */
function svetloV(d) {
  const { den, zlato, D } = st, u = 1 / D.S.utlum; d = Math.max(0, d);
  let r = 0.4 + 0.6 * Math.exp(-d * u / 700), g = 0.5 + 0.5 * Math.exp(-d * u / 1500), b = 0.62 + 0.38 * Math.exp(-d * u / 2600);
  if (zlato > 0) { const z = zlato * Math.exp(-d / 420); r *= 1 + 0.16 * z; g *= 1 - 0.13 * z; b *= 1 - 0.3 * z; }
  const n = (1 - den) * (1 - 0.4 * zlato), h = 0.55 + 0.45 * Math.exp(-d / 500); r *= 1 - n * (1 - 0.27 * h); g *= 1 - n * (1 - 0.39 * h); b *= 1 - n * (1 - 0.67 * h);
  if (D.id === 'modra') { const t = 1 - 0.8 * hl(620, 1700, d); r *= t; g *= t; b *= 0.25 + 0.75 * t; }
  if (st.dest) { const q = 1 - 0.18 * st.dest; r *= q; g *= q; b *= q; }
  return [Math.min(255, r * 255) | 0, Math.min(255, g * 255) | 0, Math.min(255, b * 255) | 0];
}
function pozadi(q) {
  const w = Math.ceil(W / q), h = Math.ceil(H / q), { D, L, t, den, zlato, camX, camY } = st, kb = k / q; if (!bg || primo) bg = plat(w, h, pixel, true); if (bg.width !== w || bg.height !== h) { bg.width = w; bg.height = h; } const b = bg.x, y0 = v => (v - camY) * kb + h / 2, hy = y0(0);
  b.globalAlpha = 1; b.globalCompositeOperation = 'source-over'; b.imageSmoothingEnabled = !pixel;
  const g = b.createLinearGradient(0, hy, 0, y0(1900)); for (const [d, z] of D.S.voda) g.addColorStop(Math.min(1, d / 1900), z); b.fillStyle = g; b.fillRect(0, 0, w, h);
  const slx = w * 0.5 + (st.slunce || 0) * w * 0.3;                                                  // sluneční kotouč rozmazaný hladinou
  if (den > 0.05 || zlato > 0.05) { const z = zar(zlato > 0.4 ? '#ffbe78' : '#ffffff'), r = 420 * kb; b.globalCompositeOperation = 'lighter'; b.globalAlpha = Math.max(0.5 * den, 0.75 * zlato); b.drawImage(z, slx - r, hy - r * 0.62, r * 2, r * 1.24); b.globalAlpha = 1; b.globalCompositeOperation = 'source-over'; }
  let ref = 0; for (let i = -3; i <= 3; i++) ref += Math.min(620, L.dno(clamp(camX + i * 300, 0, L.mapa().sirka))); ref /= 7;
  const Vv = D.id === 'mangrovy' ? 440 : 320, Sv = 1300;
  for (let vr = 0; vr < 3; vr++) {
    const s = sprit(`dal|${D.id}|${vr}`, [0, 0, Sv, Vv], kb, x => S.dalka(x, D, vr, Sv, Vv), null), par = [0.14, 0.3, 0.52][vr], py = [0.72, 0.82, 0.92][vr], up = [150, 92, 38][vr], sir = Math.round(Sv * kb);
    const yy = Math.round(h / 2 + ((ref - camY) * py - up) * kb - Vv * 0.46 * kb); let x = -Math.round(((camX * par + vr * 400) * kb) % sir); if (yy < h && yy + s.height > 0) for (x -= sir; x < w; x += sir) if (x + sir > 0) b.drawImage(s, s.ox, 0, sir, s.height, x, yy - s.oy, sir, s.height);
    if (vr === 0 && st.velryba) { const v = st.velryba; b.save(); b.translate(w / 2 + (v.x - camX * 0.3) * kb, h / 2 + ((v.y - camY) * 0.75) * kb); b.scale(v.s * 520 * kb, 520 * kb); b.globalAlpha = v.a * 0.85; velryba(b, v.f, tmav(D.S.dalka[1], 0.38)); b.restore(); }
    if (vr < 2 && den > 0.15) for (let j = 0; j < 2; j++) {                                          // hejna v dálce
      const sm = (j + vr) % 2 ? 1 : -1, sx = (((j * 700 + vr * 330 + t * (9 + vr * 5) * sm - camX * par) % 1500) + 1500) % 1500 - 250, sy = ref * 0.42 + j * 46 + 26 * sin(t * 0.13 + j); b.fillStyle = tmav(D.S.dalka[vr], 0.3); b.globalAlpha = 0.55; b.beginPath();
      for (let i = 0; i < 17; i++) { const fx = (sx + 52 * sin(i * 2.4 + t * 0.21) + (i % 6) * 14) * kb, fy = h / 2 + ((sy - camY) * py + 20 * sin(i * 1.7 + t * 0.3)) * kb, r = (2.2 + vr * 1.3) * kb; b.moveTo(fx + r * 2.2, fy); b.ellipse(fx, fy, r * 2.2, r * 0.8, 0, 0, TAU); b.moveTo(fx - sm * r * 1.8, fy); b.lineTo(fx - sm * r * 3.4, fy - r); b.lineTo(fx - sm * r * 3.4, fy + r); } b.fill(); b.globalAlpha = 1; }
  }
  if (den > 0.08 && !st.foto) paprsky(b, w, h, kb, hy, 0.34 * den * (1 - 0.6 * (st.dest || 0)), 1);
  return bg;
}
function paprsky(b, w, h, kb, hy, sila, kr) {
  const { t, camX, camY } = st, pokles = clamp(1 - camY / 1300, 0, 1); if (pokles <= 0) return; b.globalCompositeOperation = 'lighter'; const top = Math.max(-40, hy), sk = 0.24 + (st.slunce || 0) * -0.5;
  for (let i = 0; i < 9; i += kr) { const sir = w + 420 * kb, x = (((i * 197 + 60 * sin(i * 5)) * kb - camX * 0.42 * kb) % sir + sir) % sir - 260 * kb, a = sila * pokles * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * sin(t * (0.21 + i * 0.023) + i * 2.3), 1.6)), dl = (330 + (i % 3) * 130) * kb, s = (46 + (i * 37) % 60) * kb; b.save(); b.transform(1, 0, sk, 1, x, top); b.globalAlpha = a; b.drawImage(paprsek, 0, 0, s, dl); b.restore(); }
  b.globalAlpha = 1; b.globalCompositeOperation = 'source-over';
}
function velryba(b, p, barva) { b.fillStyle = barva; const oh = sin(TAU * p) * 0.05; krivka(b, [[0.5, 0.0], [0.42, -0.07], [0.2, -0.105], [-0.05, -0.09], [-0.28, -0.03 + oh * 0.5], [-0.42, oh], [-0.28, 0.03 + oh * 0.5], [0, 0.085], [0.25, 0.1], [0.44, 0.06]], true); b.fill(); b.beginPath(); b.moveTo(-0.38, oh * 0.9); b.quadraticCurveTo(-0.47, oh * 1.8 - 0.04, -0.54, oh * 2 - 0.05); b.quadraticCurveTo(-0.49, oh * 2, -0.54, oh * 2 + 0.06); b.quadraticCurveTo(-0.46, oh * 1.8 + 0.03, -0.38, oh); b.fill(); b.beginPath(); b.moveTo(0.22, 0.07); b.quadraticCurveTo(0.12, 0.2, 0.0, 0.24 + oh); b.quadraticCurveTo(0.03, 0.14, 0.12, 0.06); b.fill(); b.beginPath(); b.moveTo(-0.16, -0.06); b.lineTo(-0.22, -0.1); b.lineTo(-0.23, -0.04); b.fill(); }

function vlna(x, t) { return 3.2 * sin(x * 0.021 + t * 1.15) + 1.7 * sin(x * 0.047 - t * 0.9) + (st.dest || 0) * 0.9 * sin(x * 0.19 + t * 5); }
function obloha() {
  const hy = Y(0); if (hy < -8 * k) return; const { t, den, zlato, camX, D } = st, n = 1 - den, hor = hy - 13 * k;
  const cesta = () => { c.beginPath(); c.moveTo(-6, -2); c.lineTo(W + 6, -2); for (let x = W + 4; x >= -4; x -= Math.max(3, 7 * k)) c.lineTo(x, hy + vlna((x - ox) / k, t) * k); c.lineTo(-6, hy); c.closePath(); };
  if (hy > 0) {
    cesta(); const g = c.createLinearGradient(0, hor - 330 * k, 0, hor), z = clamp(zlato, 0, 1), ds = 0.75 * (st.dest || 0); g.addColorStop(0, mix(mix('#3f8fdc', '#5b62b8', z * 0.85), '#6d8494', ds)); g.addColorStop(0.55, mix(mix('#8fd0f4', '#ff9d8c', z), '#94a9b5', ds)); g.addColorStop(1, mix(mix('#e2f6fb', '#ffd98c', z), '#c0cfd4', ds)); c.fillStyle = g; c.fill();
    const slx = W * 0.5 + (st.slunce || 0) * W * 0.36, sly = hor - (den > 0.02 || zlato > 0.05 ? 150 * den * (1 - Math.abs(st.slunce || 0) * 0.75) + 12 : 120) * k;
    if (den > 0.02 || zlato > 0.05) { c.globalAlpha = 0.9 * (1 - ds); const r = (90 + 130 * z) * k; c.drawImage(zar(z > 0.3 ? '#ffc27a' : '#fff6d8'), slx - r, sly - r, r * 2, r * 2); c.fillStyle = z > 0.3 ? '#fff0cc' : '#ffffff'; c.beginPath(); c.arc(slx, sly, 13 * k, 0, TAU); c.fill(); c.globalAlpha = 1; }
    for (let i = 0; i < 4; i++) { const v = 44 + i * 13, s = sprit(`mrak|${i}`, [-v * 1.4, -v * 0.6, v * 1.4, v * 0.4], k, q => S.mrak(q, i + 3, v), null), sir = W + 400 * k, x = (((i * 390 + t * (2 + i * 0.6)) * k - camX * 0.06 * k) % sir + sir) % sir - 200 * k; c.globalAlpha = 0.85; c.drawImage(s, Math.round(x) - s.ox, Math.round(hor - (74 + i * 44) * k) - s.oy); } c.globalAlpha = 1;
    if (D.id !== 'mangrovy') for (let i = 0; i < 3; i++) { const v = [58, 34, 44][i], s = sprit(`ostrov|${i}`, [-v * 1.7, -v * 1.25, v * 1.7, v * 0.12], k, q => S.ostrov(q, 11 + i * 7, v), 0), sir = 2200 * k, x = (((i * 730 + 420) * k - camX * 0.12 * k) % sir + sir) % sir - 300 * k; if (x < W + 100 * k) c.drawImage(s, Math.round(x) - s.ox, Math.round(hor + 1) - s.oy); }
    else { const s = sprit('hradba', [0, -56, 900, 6], k, q => { for (let i = 0; i < 130; i++) { const r = T.nah(i), v = 16 + 20 * T.nah(i + 200); q.fillStyle = mix('#3f7a4a', '#79a95a', T.nah(i + 77)); for (const o of [-900, 0, 900]) { q.beginPath(); q.ellipse(r * 900 + o, -v * 0.62 - 6 * sin(r * 14), v, v * 0.7, 0, 0, TAU); q.fill(); } } }, 0), sir = Math.round(900 * k); for (let x = -Math.round((camX * 0.15 * k) % sir) - sir; x < W; x += sir) c.drawImage(s, x - s.ox, Math.round(hor + 2) - s.oy); }
    c.save(); cesta(); c.clip(); const m = c.createLinearGradient(0, hor, 0, hy + 4 * k); m.addColorStop(0, mix(mix(D.S.voda[2][1], '#2f7fb0', 0.4), '#c98a7a', z * 0.6)); m.addColorStop(1, mix(D.S.voda[0][1], '#ffd6a0', z * 0.6)); c.fillStyle = m; c.fillRect(0, hor, W, hy - hor + 8 * k);
    c.fillStyle = n > 0.6 ? 'rgba(210,225,255,.5)' : z > 0.3 ? 'rgba(255,240,200,.85)' : 'rgba(255,255,255,.75)'; for (let i = 0; i < 26; i++) { const u = i / 26, w = (5 + (i * 7) % 13) * k * (0.6 + 0.6 * sin(t * 1.7 + i * 2.1)); if (w > 0) c.fillRect(slx + (T.nah(i) - 0.5) * (50 + 150 * u) * k - w / 2, hor + (1 + u * 12) * k, w, Math.max(1, 1.1 * k)); }
    if (st.dest > 0.05) { c.strokeStyle = `rgba(225,240,250,${0.5 * st.dest})`; c.lineWidth = Math.max(1, k); c.beginPath(); for (let i = 0; i < 70; i++) { const x = ((i * 97.3 + t * 60) % 1000) / 1000 * W, y = ((i * 53.7 + t * 620) % 330) * k; if (y < hy) { c.moveTo(x, y); c.lineTo(x - 2.5 * k, y + 15 * k); } } c.stroke(); } c.restore();
  }
}
function hladina() {
  const hy = Y(0); if (hy < -60 * k || hy > H + 10) return; const { t, den } = st;
  const w = Math.round(250 * k); c.globalCompositeOperation = 'lighter'; for (const [a, v, p] of [[0.1 + 0.42 * den, 46, 1], [0.05 + 0.2 * den, 92, 0.72]]) { c.globalAlpha = a; for (let x = Math.round((ox * p) % w) - w; x < W; x += w) c.drawImage(kauStin, 0, 0, 192, 96, x, Math.round(hy + 2 * k), w, Math.round(v * k)); } c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  const cara = (o, b, l) => { c.strokeStyle = b; c.lineWidth = Math.max(1, l * k); c.beginPath(); for (let x = -4; x <= W + 8; x += Math.max(3, 7 * k)) { const y = hy + (vlna((x - ox) / k, t) + o) * k; x < 0 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); };
  cara(3.4, 'rgba(120,226,236,.5)', 5); cara(0.4, 'rgba(255,255,255,.92)', 2.1);
  if (st.dest > 0.05) { c.strokeStyle = `rgba(255,255,255,${0.6 * st.dest})`; c.lineWidth = Math.max(1, k * 0.9); for (let i = 0; i < 26; i++) { const f = (t * 1.6 + i * 0.37) % 1, x = ((i * 83.1 + Math.floor(t * 1.6 + i * 0.37) * 131) % 1000) / 1000 * W; c.globalAlpha = 1 - f; c.beginPath(); c.ellipse(x, hy + 3 * k, (2 + f * 11) * k, (0.6 + f * 2.4) * k, 0, 0, TAU); c.stroke(); } c.globalAlpha = 1; }
}
/* dno po dílech */
function dil(i) {
  const { D, L } = st, a = Math.round(i * DIL * k), b = Math.round((i + 1) * DIL * k); let yn = 1e9, ym = 0; for (let x = i * DIL - 10; x <= (i + 1) * DIL + 10; x += 20) { const y = L.dno(x); yn = Math.min(yn, y); } for (let x = -800; x <= DIL + 800; x += 40) ym = Math.max(ym, L.dno(i * DIL + x));
  let nah = 140; if (D.koreny.length) nah = yn + 230; if (D.vrak !== null && (i + 1) * DIL > D.vrak - 170 && i * DIL < D.vrak + 700) nah = 440;
  const y0 = Math.round((yn - nah) * k), y1 = Math.round((ym + 290) * k); const s = vezmi(`dil|${D.id}|${i}|${k.toFixed(3)}`, b - a, y1 - y0, q => { q.translate(-a, -y0); q.scale(k, k); S.teren(q, D, i * DIL, (i + 1) * DIL, y1 / k); }, 0); s.sx = a; s.sy = y0; s.y1 = y1; return s;
}
function dno() {
  const { D } = st, i0 = Math.floor((-ox / k) / DIL), i1 = Math.floor(((W - ox) / k) / DIL), pres = pixel ? 1 : 0;
  if (primo) { const x0 = -ox / k, x1 = (W - ox) / k, y1 = (H - oy) / k; const s = plat(W, H, pixel); s.x.translate(ox, oy); s.x.scale(k, k); S.teren(s.x, D, x0 - 2, x1 + 2, y1 + 10); if (pixel) zpixeluj(s.x, W, H, 0); c.drawImage(s, 0, 0); return; }
  for (let i = i0; i <= i1; i++) { const s = dil(i); c.drawImage(s, s.sx + ox, s.sy + oy); const y = s.y1 + oy - pres; if (y < H) { c.fillStyle = S.skalnatost(D, i * DIL + DIL / 2) > 0.4 ? D.S.skala[2] : D.S.pisek[2]; c.fillRect(s.sx + ox, y, s.width, H - y); } }
}
/* mezi snímky dopředu připraví sousední díl, ať se při plavání nic nezadrhne */
function predkresli() { if (primo || novych) return; const s = Math.round((W / 2 - ox) / k / DIL); for (const d of [Math.ceil(W / k / DIL / 2) + 1, -Math.ceil(W / k / DIL / 2) - 1]) { const i = s + d; if (i >= -1 && i * DIL < st.L.mapa().sirka + DIL && !pamet.has(`dil|${st.D.id}|${i}|${k.toFixed(3)}`)) { dil(i); return; } } }
function rostlinka(o, y, m = 1) {
  const { t } = st, N = 14, hyb = !!S.HYBNE[o.druh], p = hyb ? ((t * 0.17 - o.x * 0.0016 + o.f * 0.12) % 1 + 1) % 1 : 0, i = Math.floor(p * N), ob = S.obal(o.druh, o.v), x = X(o.x); if (x + ob[2] * k * m < 0 || x + ob[0] * k * m > W || y + ob[1] * k * m > H || y + ob[3] * k * m < 0) return;
  const s = sprit(`f|${st.D.id}|${o.druh}|${o.v.toFixed(1)}|${o.b}|${o.sem}|${i}`, ob, k * m, q => S.rostlina(q, o.druh, o.v, o.b, o.sem, i / N, st.D.S), o.druh === 'trava' ? 0 : 1); c.drawImage(s, Math.round(x) - s.ox, Math.round(y) - s.oy);
}
function odlesky() {               // kaustika na dně: úzké sloupce tečou po povrchu písku
  const { den, L, t } = st, krok = pixel ? 3 : 8; if (den < 0.08) return; c.globalCompositeOperation = 'lighter'; const v = 100 * k, tl = 192;
  for (let x = 0; x < W; x += krok) { const wx = (x + krok / 2 - ox) / k, d = L.dno(wx), y = Y(d); if (y > H || y + v < 0) continue; const a = 0.62 * den * Math.exp(-d / 460) * (1 - 0.6 * (st.dest || 0)); if (a < 0.02) continue; c.globalAlpha = a; const u = ((wx * 0.85 + 5 * sin(t * 0.4)) % tl + tl) % tl, sw = Math.min(krok / k * 0.85, tl - u); c.drawImage(kauStin, u, 0, sw, 96, x, y, krok, v); }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
let kauStin = null, stinG = null;
function pripravKauStin() { if (!kauStin) { kauStin = plat(192, 96, false, true); stinG = kauStin.x.createLinearGradient(0, 0, 0, 96); stinG.addColorStop(0, '#000'); stinG.addColorStop(0.04, '#ddd6b8'); stinG.addColorStop(0.4, '#8f8a74'); stinG.addColorStop(1, '#000'); } const q = kauStin.x; q.globalCompositeOperation = 'copy'; q.drawImage(kauSloz, 0, 0); q.globalCompositeOperation = 'multiply'; q.fillStyle = stinG; q.fillRect(0, 0, 192, 96); }
/* odlesky na hřbetě: světlo jen tam, kde je zvíře */
function odleskHrbet(s, x, y, sm, uh, d) {
  const a = 0.75 * st.den * Math.exp(-d / 330); if (a < 0.06 || st.foto || s.width * s.height > 260000) return; if (!drobne) drobne = plat(64, 64); if (drobne.width < s.width || drobne.height < s.height) { drobne.width = Math.max(drobne.width, s.width); drobne.height = Math.max(drobne.height, s.height); }
  const q = drobne.x, w = s.width, h = s.height; q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, w + 1, h + 1); const vy = 78 * k, tw = 170 * k; let px = -(((x - ox) * sm + st.t * 6 * k) % tw + tw) % tw; for (; px < w; px += tw) q.drawImage(kauStin, px, s.oy - vy * 0.62, tw, vy); q.globalCompositeOperation = 'destination-in'; q.drawImage(s, 0, 0);
  c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; poloz(drobne, x, y, sm, uh, s, w, h); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
function poloz(p, x, y, sm, uh, s, w, h) { if (pixel) { x = Math.round(x); y = Math.round(y); if (Math.abs(uh) < 0.14) uh = 0; if (Math.abs(sm) > 0.75) sm = Math.sign(sm); } else { if (Math.abs(sm) > 0.985) sm = Math.sign(sm); if (Math.abs(uh) < 0.012) uh = 0; if (!uh && Math.abs(sm) === 1) { x = Math.round(x); y = Math.round(y); } } const co = cos(uh), si = sin(uh); c.setTransform(co * sm, si * sm, -si, co, x, y); if (w) c.drawImage(p, 0, 0, w, h, -s.ox, -s.oy, w, h); else c.drawImage(p, -s.ox, -s.oy); c.setTransform(1, 0, 0, 1, 0, 0); }
function rybaNa(f) {
  const d = f.d, m = k * d.len, x = X(f.x), y = Y(f.y), ob = T.OBAL[d.tvar]; if (x < -m || x > W + m || y < -m || y > H + m) return;
  const N = m > 420 ? 10 : 14, p = ((st.t / T.TAKT(d) * (f.strach > 0 && !d.stat ? 1.6 : 1) + f.faze0) % 1 + 1) % 1, i = Math.floor(p * N), n = d.nafuk ? Math.round((f.nafuk || 0) * 4) : 0, s = f2 => sprit(`r|${d.id}|${i}|${n}|${f2}`, ob, m, q => T.kresli(q, d, i / N, { px: m, nafuk: n / 4, faze2: f2 }), m > 13 ? 1 : 0), s0 = s(0), sm = f.otoc === undefined ? (f.vx >= 0 ? 1 : -1) : Math.abs(f.otoc) < 0.12 ? 0.12 * (Math.sign(f.otoc) || 1) : f.otoc;
  const vid = f.viditelnost === undefined ? 1 : f.viditelnost, uh = (f.uhel || 0) * Math.sign(sm); 
  if (d.id === 'uhor') { const z = f.zalezly || 0, v = Math.round((s0.height - 4) * (1 - z * 0.9)); if (v < 2) return; c.save(); c.translate(Math.round(x), 0); c.scale(f.x % 2 > 1 ? 1 : -1, 1); c.drawImage(s0, 0, 0, s0.width, v, -s0.ox, Math.round(Y(f.y) + 0.5 * m) - v, s0.width, v); c.restore(); return; }
  if (d.id === 'murena') { c.save(); c.beginPath(); c.rect(X(f.x - 26), 0, 400 * k, H); c.clip(); poloz(s0, X(f.x + 14 - (1 - (f.vysun || 0)) * 78), y, 1, 0, s0); c.restore(); return; }
  c.globalAlpha = vid < 0.99 ? Math.max(0.14, vid) : 1; poloz(s0, x, y, sm, uh, s0); if (d.mena) { c.globalAlpha *= 0.5 + 0.5 * sin(st.t * 1.1 + f.faze0 * 9); poloz(s(1), x, y, sm, uh, s0); } c.globalAlpha = 1;
  if (d.len >= 48 && vid > 0.9 && f.y < 430 && odl++ < 7) odleskHrbet(s0, x, y, sm, uh, f.y);
}
let odl = 0, minX = 0, minY = 0, novyRozmer = true;
function svetla(q) {               // malé plátno se světlem; jím se scéna vynásobí
  const w = Math.ceil(W / q), h = Math.ceil(H / q), { den, D, pot, camY, foto } = st, kb = k / q; if (!sv || primo) sv = plat(w, h, pixel, true); if (sv.width !== w || sv.height !== h) { sv.width = w; sv.height = h; } const b = sv.x, y0 = v => (v - camY) * kb + h / 2, hy = y0(0);
  b.globalAlpha = 1; b.globalCompositeOperation = 'source-over'; const d0 = Math.max(0, -h / 2 / kb + camY), d1 = h / 2 / kb + camY, g = b.createLinearGradient(0, Math.max(0, hy), 0, h); for (let i = 0; i <= 7; i++) { const s = svetloV(d0 + (d1 - d0) * i / 7); g.addColorStop(i / 7, `rgb(${s[0]},${s[1]},${s[2]})`); } b.fillStyle = g; b.fillRect(0, 0, w, h);
  if (hy > 0) { const z = st.zlato, n = (1 - den) * (1 - 0.8 * z); b.fillStyle = `rgb(${255 * (1 - n * 0.86) | 0},${255 * (1 - n * 0.8) | 0},${255 * (1 - n * 0.6 - z * 0.05) | 0})`; b.fillRect(0, 0, w, Math.ceil(hy)); }
  b.globalCompositeOperation = 'lighter'; if (foto) { b.globalAlpha = 0.8; const r = Math.max(w, h) * 0.95; b.drawImage(zar('#fff6e4'), w / 2 - r, h / 2 - r, r * 2, r * 2); b.globalAlpha = 1; }
  else {
    if (den > 0.08) paprsky(b, w, h, kb, hy, 0.24 * den * (1 - 0.6 * (st.dest || 0)), 2);
    const jas = svetloV(pot.y), bat = clamp(1.25 - (jas[0] + jas[1] + jas[2]) / 330, 0, 1); b.globalCompositeOperation = 'lighter';
    if (bat > 0.03) { const bk = st.baterka || 1, dl = 640 * bk * kb, vy = 470 * bk * kb, px = (pot.x - st.camX) * kb + w / 2, py = y0(pot.y + 4); b.save(); b.translate(px, py); b.rotate((pot.uhel || 0) * pot.smer); b.scale(pot.smer, 1); b.globalAlpha = bat; b.drawImage(kuzel, 56 * kb, -vy / 2, dl, vy); b.restore(); b.globalAlpha = 0.6 * bat; const r = 165 * kb; b.drawImage(zar('#dfe9ff'), px - r, py - r, r * 2, r * 2); b.globalAlpha = 1; }
  }
  for (const f of st.ryby) if (f.d.svetlo) { const r = (f.d.len * 1.5 + 34) * kb, fx = (f.x - st.camX) * kb + w / 2, fy = y0(f.y); if (fx > -r && fx < w + r) b.drawImage(zar(f.d.id === 'svetlonoska' ? '#6fe6f2' : '#9fd8ff'), fx - r, fy - r, r * 2, r * 2); }
  for (const x of D.pruduchy || []) { const r = 105 * kb, fx = (x - st.camX) * kb + w / 2, fy = y0(st.L.dno(x) - 30); if (fx > -r && fx < w + r) { b.globalAlpha = 0.5 + 0.12 * sin(st.t * 3 + x); b.drawImage(zar('#ff8a3c'), fx - r, fy - r, r * 2, r * 2); b.globalAlpha = 1; } }
  b.globalCompositeOperation = 'source-over'; if (!foto) { const v = b.createRadialGradient(w / 2, h * 0.42, h * 0.5, w / 2, h * 0.42, Math.hypot(w, h) * 0.66); v.addColorStop(0, 'rgba(0,14,40,0)'); v.addColorStop(1, 'rgba(0,14,40,.34)'); b.fillStyle = v; b.fillRect(0, 0, w, h); }
  return sv;
}
function castice() {               // vznášející se drobky, noční plankton, hvězdy
  const { t, den, camX, camY } = st, n = 1 - den, hy = Y(0); c.globalCompositeOperation = 'lighter';
  for (let vr = 0; vr < 2; vr++) { const m = vr ? 1.35 : 0.8, r = Math.min(pixel ? 2 : 99, Math.max(1, (vr ? 2.1 : 1.1) * k)); c.fillStyle = vr ? `rgba(200,240,245,${0.1 + 0.12 * den})` : `rgba(220,250,250,${0.12 + 0.16 * den})`; for (let i = 0; i < 46; i++) { const x = (((i * 131.7 + t * (5 + vr * 4) + 14 * sin(t * 0.3 + i)) * k - camX * k * m) % W + W) % W, y = (((i * 77.3 + t * (6 + i % 5) ) * k - camY * k * m) % H + H) % H; if (y < hy + 6 * k) continue; if (r > 2.6 && !pixel) { if (i % 3) continue; const q = Math.min(r, 5); c.beginPath(); c.arc(x, y, q * 0.5, 0, TAU); c.fill(); } else c.fillRect(pixel ? Math.round(x) : x, pixel ? Math.round(y) : y, r, r); } }
  if (n > 0.1) { const zr = st.zare || 0, NP = 64 + Math.round(zr * 110); for (let i = 0; i < NP; i++) { const x = (((i * 151.3 + 9 * sin(t * 0.2 + i)) * k - camX * k) % W + W) % W, y = ((i * 97.1 * k - camY * k) % H + H) % H, a = Math.pow(0.5 + 0.5 * sin(t * 1.4 + i * 3), 3 - zr * 1.6) * n; if (y < hy + 5 * k) { continue; } c.fillStyle = `rgba(110,255,232,${(a * 0.75).toFixed(2)})`; const r = Math.min(pixel ? 2 : 99, Math.max(1, 1.7 * k)); if (r > 3 && !pixel) { c.beginPath(); c.arc(x, y, Math.min(r, 6) * 0.5, 0, TAU); c.fill(); } else c.fillRect(Math.round(x), Math.round(y), r, r); }
    if (hy > 0) for (let i = 0; i < 70; i++) { const x = T.nah(i) * W, y = T.nah(i + 100) * hy * 0.94 - 14 * k; if (y > 0) { c.fillStyle = `rgba(230,238,255,${(n * (0.35 + 0.5 * T.nah(i + 200) + 0.15 * sin(t * 2 + i))).toFixed(2)})`; const r = Math.max(1, (0.7 + T.nah(i + 300)) * k); c.fillRect(x, y, r, r); } } if (hy > 20 * k && n > 0.75) { const r = 60 * k, mx = W * 0.72, my = hy - 130 * k; c.globalAlpha = (n - 0.75) * 3.4; c.drawImage(zar('#c9d8ff'), mx - r, my - r, r * 2, r * 2); c.fillStyle = '#f4f2e2'; c.beginPath(); c.arc(mx, my, 12 * k, 0, TAU); c.fill(); c.globalAlpha = 1; } }
  if (st.stopa) for (const q of st.stopa) { c.globalAlpha = Math.max(0, q.z) * 0.85; const r = (7 + 10 * (1 - q.z)) * k; c.drawImage(zar('#5fffe0'), X(q.x) - r, Y(q.y) - r, r * 2, r * 2); }
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
}
function kresli(cil, stav) {
  st = stav; c = cil; W = st.W; H = st.H; k = st.k; pixel = !!st.pixel; primo = !!st.primo; ox = Math.round(W / 2 - st.camX * k); oy = Math.round(H / 2 - st.camY * k); snimekC++; novych = 0; odl = 0;
  if (!kaustika) pripravTextury(); const { L, D, t, pot } = st, q = pixel ? 1 : st.kvalita || 2, cas = st.mer ? performance.now() : 0, mer = [];
  const m = () => { if (st.mer) c.getImageData(0, 0, 1, 1), mer.push(+(performance.now() - cas).toFixed(1)); };
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; slozKaustiku(t); pripravKauStin();
  // když kamera stojí, stačí dálku a světlo obnovovat střídavě ob snímek
  const stoji = !primo && bg && sv && !novyRozmer && Math.hypot(st.camX - minX, st.camY - minY) * k < 0.45; minX = st.camX; minY = st.camY; novyRozmer = false;
  const b = stoji && snimekC % 2 ? bg : pozadi(q); c.imageSmoothingEnabled = q > 1 && st.jemne; let dol = 0; for (let x = 0; x <= W; x += 24) dol = Math.max(dol, Y(L.dno((x - ox) / k))); const vb = Math.min(b.height, Math.max(1, Math.ceil(dol / q) + 2)); c.drawImage(b, 0, 0, b.width, vb, 0, 0, b.width * q, vb * q); c.imageSmoothingEnabled = !pixel; m();
  obloha(); dno(); hladina(); m();
  for (const o of D.ziva) rostlinka(o, Y(L.dno(o.x) + o.dy)); odlesky(); m();
  for (const x of D.pruduchy || []) if (Math.abs(X(x) - W / 2) < W) { c.fillStyle = 'rgba(230,236,240,.12)'; for (let i = 0; i < 9; i++) { const u = ((t * 0.22 + i / 9) % 1), r = (4 + u * 26) * k; c.globalAlpha = (1 - u) * 0.9; c.beginPath(); c.ellipse(X(x + sin(u * 7 + i) * 7 * u + u * 18), Y(L.dno(x) - 36 - u * 190), r, r * 0.8, 0, 0, TAU); c.fill(); } c.globalAlpha = 1; }
  for (const z of st.zevy) { if (Math.abs(X(z.x) - W / 2) > W / 2 + 80 * k) continue; const i = Math.round(z.o * 8), s = sprit(`zeva|${i}|${z.perla ? 1 : 0}`, [-68, -74, 62, 24], k, g => S.zeva(g, i / 8, z.perla), 1); c.drawImage(s, Math.round(X(z.x)) - s.ox, Math.round(Y(L.dno(z.x) + 8)) - s.oy); }
  for (const o of st.musle) st.kresliMusli(c, o.m, X(o.x), Y(o.y), k * 1.25, st.foto ? null : t + o.faze);
  const R = st.ryby; for (const f of R) if (f.d.len >= 150) rybaNa(f); for (const f of R) if (f.d.len < 150) rybaNa(f); m();
  if (!st.foto) { const v = pot.rychlost > 26, N = 16, i = Math.floor((((pot.faze || 0) % 1) + 1) % 1 * N), s = sprit(`pot|${i}|${v ? 1 : 0}`, OBAL_POT, k, g => potapec(g, i / N, v), 1), o = pot.otoc === undefined ? pot.smer : Math.abs(pot.otoc) < 0.15 ? 0.15 * Math.sign(pot.otoc || 1) : pot.otoc; poloz(s, X(pot.x), Y(pot.y), o, (pot.uhel || 0) * Math.sign(o), s); odleskHrbet(s, X(pot.x), Y(pot.y), o, (pot.uhel || 0) * Math.sign(o), pot.y); }
  c.lineWidth = Math.max(1, 1.1 * k); for (const o of st.bubliny) { const x = X(o.x), y = Y(o.y), r = Math.max(1, o.r * k * 1.15); if (y < -9 || y > H + 9) continue; c.fillStyle = 'rgba(214,248,255,.2)'; c.strokeStyle = 'rgba(236,252,255,.8)'; c.beginPath(); c.ellipse(x, y, r, r * 0.9, 0, 0, TAU); c.fill(); c.stroke(); c.fillStyle = '#ffffff'; c.fillRect(x - r * 0.45, y - r * 0.5, Math.max(1, r * 0.34), Math.max(1, r * 0.34)); }
  for (const o of D.predni) rostlinka(o, Y(L.dno(o.x) + 92 + o.v * 0.3), 1.5); m();
  const qs = q === 2 ? 3 : q, s = stoji && snimekC % 2 === 0 ? sv : svetla(qs); c.globalCompositeOperation = 'multiply'; c.imageSmoothingEnabled = q > 1 && st.jemne; c.drawImage(s, 0, 0, s.width * qs, s.height * qs); c.globalCompositeOperation = 'source-over'; c.imageSmoothingEnabled = !pixel; castice();
  if (st.kveteni > 0.02) { for (let i = 0; i < 130; i++) { const u = (t * (0.035 + (i % 7) * 0.004) + i * 0.0077 * 13) % 1, wx = st.camX + (T.nah(i) - 0.5) * W / k * 1.1 + 12 * sin(t * 0.7 + i), d = L.dno(wx); c.fillStyle = i % 3 ? '#ff8fbc' : '#ffc3a4'; c.globalAlpha = st.kveteni * Math.min(1, u * 8) * (1 - u * 0.5); c.beginPath(); c.arc(X(wx), Y(d - 30 - u * d), Math.max(1.2, (2.2 + (i % 4) * 0.7) * k), 0, TAU); c.fill(); } c.globalAlpha = 1; }
  m();
  for (const f of R) if (f.d.svetlo && st.den < 0.6) { rybaNa(f); }
  predkresli(); if (primo) { bg = sv = null; } LagunaObraz.mer = mer; LagunaObraz.novych = novych;
}
/* poslední krok pixel artu: méně barev a jemný rastr na přechodech */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; let tab = null;
function posterizuj(cx, w, h, krok) {
  if (!tab || tab.krok !== krok) { tab = BAYER.map(b => { const t = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) t[i] = Math.round((i + ((b + 0.5) / 16 - 0.5) * krok * 0.62) / krok) * krok; return t; }); tab.krok = krok; }
  const id = cx.getImageData(0, 0, w, h), d = id.data; let o = 0; for (let y = 0; y < h; y++) { const r = (y & 3) * 4, a = [tab[r], tab[r + 1], tab[r + 2], tab[r + 3]]; for (let x = 0; x < w; x++, o += 4) { const q = a[x & 3]; d[o] = q[d[o]]; d[o + 1] = q[d[o + 1]]; d[o + 2] = q[d[o + 2]]; } } cx.putImageData(id, 0, 0);
}
/* jeden tvor na malé plátno (atlas) */
function portret(cv, d, pix, silueta) {
  const m = pix ? 0.42 : 1, w = Math.round(320 * m), h = Math.round(170 * m), o = T.OBAL[d.tvar], s = Math.min(w * 0.88 / (o[2] - o[0]), h * 0.86 / (o[3] - o[1])), v = plat(w, h, true); cv.width = w; cv.height = h; v.x.translate(w / 2 - (o[0] + o[2]) / 2 * s, h / 2 - (o[1] + o[3]) / 2 * s); v.x.scale(s, s); T.kresli(v.x, d, 0.14, { px: s, nafuk: 0, faze2: 0 }); v.x.setTransform(1, 0, 0, 1, 0, 0); if (pix) zpixeluj(v.x, w, h, 1);
  if (silueta) { v.x.globalCompositeOperation = 'source-in'; v.x.fillStyle = 'rgba(4,34,58,.72)'; v.x.fillRect(0, 0, w, h); }
  const q = cv.getContext('2d', { willReadFrequently: !!pix }), g = q.createLinearGradient(0, 0, 0, h); g.addColorStop(0, silueta ? '#2a7296' : '#4cc4de'); g.addColorStop(1, silueta ? '#154a6c' : '#1673a8'); q.fillStyle = g; q.fillRect(0, 0, w, h); if (!silueta && paprsek) { q.globalCompositeOperation = 'lighter'; q.globalAlpha = 0.3; for (const x of [0.12, 0.42, 0.7]) q.drawImage(paprsek, x * w, 0, w * 0.2, h); q.globalAlpha = 1; q.globalCompositeOperation = 'source-over'; } q.drawImage(v, 0, 0); if (pix) posterizuj(q, w, h, 10);
}
const LagunaObraz = window.LagunaObraz = { kresli, posterizuj, portret, vycisti, potapec, OBAL_POT, pripravTextury, mer: [], novych: 0, stav: () => ({ kusu: pamet.size, mpx: +(bodu / 1e6).toFixed(1) }) };
})();
