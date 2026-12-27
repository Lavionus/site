/* ============================================================
   rybar/scena.js – obraz hry Tropický rybář (RYBAR_SCENA).
   Hra drží pravidla, tady je jen to, co je vidět: nebe a světlo podle hodiny,
   moře v řezu, dno, porosty, hejna, molo, loďka, rybář a kolemjdoucí zvířata.

   Neměnné věci (dno, korály, molo) se předkreslí jednou pro místo a velikost;
   světlo se do nich vynásobí jen když se posune čas (řádově jednou za vteřinu).
   V každém snímku se pak skládají hotové obrázky.
   ============================================================ */
(function () {
'use strict';
const K = window.RYBAR_KRESBA, { mix, omez, rgb, css, smes, platno, TAU } = K;
const POMALU = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const V = { w: 0, h: 0, dpr: 1, q: 1, y0: 0, yh: 0, m: 1, kx: 1, ky: 1, misto: '', dno: null, hloubka: 6, sirka: 30 };
const hladke = (a, b, x) => { const t = omez((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sx = x => x * V.kx, sy = y => V.y0 + y * V.ky;
let ctx = null, cv = null;

/* ---------- šum ---------- */
const TS = new Float32Array(65536); { const r = K.nahoda(77); for (let i = 0; i < 65536; i++) TS[i] = r(); }
function sum2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const h = (i, j) => TS[((i & 255) << 8) | (j & 255)];
  return mix(mix(h(xi, yi), h(xi + 1, yi), u), mix(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
}
const fbm = (x, y) => sum2(x, y) * 0.55 + sum2(x * 2.1 + 9, y * 2.1 + 4) * 0.29 + sum2(x * 4.3 + 31, y * 4.3 + 17) * 0.16;

/* ================= SVĚTLO ================= */
// hodina, nebe nahoře / uprostřed / u obzoru, světlo (násobek barev), slunce
const KF = [
  [0, '#050a1c', '#0c1736', '#1d2d56', [0.21, 0.29, 0.5], '#ffffff'], [4.2, '#0a1132', '#1c2453', '#413d6c', [0.26, 0.3, 0.5], '#ffffff'],
  [5.2, '#1f2f6b', '#75558f', '#ee9a78', [0.6, 0.52, 0.62], '#ff9a5c'], [6.3, '#3d72bd', '#c9a3bb', '#ffcf92', [0.92, 0.79, 0.71], '#ffc07a'],
  [7.8, '#3488d8', '#86c5ec', '#fbe8c8', [1, 0.95, 0.88], '#ffe3a8'], [10, '#2179d2', '#66b8ee', '#cbeefb', [1, 1, 1], '#fff4d0'],
  [15, '#2179d2', '#66b8ee', '#cbeefb', [1, 1, 1], '#fff4d0'], [16.8, '#3380cd', '#8ebfe2', '#fbdfae', [1, 0.94, 0.83], '#ffe0a0'],
  [18, '#3a5cab', '#dc918b', '#ffb865', [0.97, 0.74, 0.6], '#ffb054'], [18.8, '#2c3a82', '#ad5680', '#ff8850', [0.74, 0.52, 0.54], '#ff7a42'],
  [19.6, '#151f52', '#523a75', '#cf6680', [0.45, 0.4, 0.56], '#ff6a48'], [21, '#091030', '#152048', '#2c3565', [0.24, 0.3, 0.5], '#ffffff'], [24, '#050a1c', '#0c1736', '#1d2d56', [0.21, 0.29, 0.5], '#ffffff'],
].map(k => [k[0], rgb(k[1]), rgb(k[2]), rgb(k[3]), k[4], rgb(k[5])]);
const VODA = { molo: ['#62dcd4', '#27aebb', '#0d6f90'], utes: ['#46c9dd', '#1789b8', '#0a4a7c'], hlubina: ['#30abde', '#0e5f9f', '#031430'] };
const tmaV = h => h < 4.6 ? 1 : h < 6.6 ? 1 - (h - 4.6) / 2 : h < 18.4 ? 0 : h < 20.6 ? (h - 18.4) / 2.2 : 1;
const S = { cas: -1, mokro: 0 };
function spoctiSvetlo(cas, mokro) {
  const h = ((cas / 60) % 24 + 24) % 24; let i = 1; while (KF[i][0] < h) i++;
  const a = KF[i - 1], b = KF[i], t = (h - a[0]) / (b[0] - a[0]), z = j => smes(a[j], b[j], t);
  let nebe = [z(1), z(2), z(3)], amb = z(4); const jas = (amb[0] + amb[1] + amb[2]) / 3, tma = tmaV(h);
  if (mokro > 0) {   // déšť: nebe zešedne, světlo změkne
    const s = [126 * jas, 144 * jas, 162 * jas]; nebe = nebe.map((c, j) => smes(c, s.map(v => v * (0.72 + j * 0.22)), mokro * 0.86));
    amb = smes(amb, [jas * 0.7, jas * 0.79, jas * 0.86], mokro * 0.8);
  }
  const ambV = smes(amb, [jas * 0.86, jas * 1.02, jas * 1.12], 0.5), voda = VODA[V.misto || 'molo'].map((c, j) => { const v = rgb(c); return smes(v.map((q, n) => q * ambV[n] * (tma ? 1 - tma * 0.12 * j : 1)), nebe[1], 0.13 * (1 - j / 2)); });
  Object.assign(S, { cas, mokro, h, nebe, amb, tma, voda, slunce: z(5), jas, den: 1 - tma, verze: (S.verze || 0) + 1, barvy: new Map() });
}
/* barva předmětu nad hladinou osvětlená dobou dne */
function B(hex, lampa) {
  const k = hex + (lampa || ''); let c = S.barvy.get(k); if (c) return c;
  const v = rgb(hex); c = css(v.map((q, i) => Math.min(255, q * (S.amb[i] + S.tma * (lampa || 0) * [0.75, 0.5, 0.22][i])))); S.barvy.set(k, c); return c;
}
const slunceKde = () => { const h = S.h; if (h > 5 && h < 19.6) { const p = (h - 5) / 14.6; return { x: V.w * (0.47 + 0.25 * p), y: V.yh - Math.sin(p * Math.PI) * V.yh * 0.86 + 5, mesic: false }; }
  const p = (h >= 19.6 ? h - 19.6 : h + 4.4) / 9.4; return { x: V.w * (0.55 + 0.26 * p), y: V.yh - Math.sin(omez(p, 0, 1) * Math.PI) * V.yh * 0.74 + 12, mesic: true }; };

/* ================= NEBE ================= */
let hvezdy = null, nebeC = null, obzorC = null, mraky = [], mrakSpr = [], tres = [];
function vyrobHvezdy() {
  hvezdy = platno(V.w * V.q, V.y0 * V.q); const c = hvezdy.getContext('2d'), r = K.nahoda(4); c.scale(V.q, V.q);
  for (let i = 0; i < 60; i++) { const t = r(), x = V.w * (0.25 + t * 0.7), y = V.yh * (0.95 - t * 0.95) + (r() - 0.5) * V.yh * 0.3, R = 14 + r() * 40, g = c.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(170,185,240,.075)'); g.addColorStop(1, 'rgba(170,185,240,0)'); c.fillStyle = g; c.fillRect(x - R, y - R, 2 * R, 2 * R); }
  const n = Math.round(V.w * V.yh / 620); for (let i = 0; i < n; i++) { const b = Math.pow(r(), 3); c.fillStyle = ['#ffffff', '#cfe0ff', '#ffe9c8'][Math.floor(r() * 3)]; c.globalAlpha = 0.25 + b * 0.7; c.beginPath(); c.arc(r() * V.w, r() * V.yh, 0.4 + b * 1.1, 0, TAU); c.fill(); }
  tres = Array.from({ length: 16 }, () => ({ x: r() * V.w, y: r() * V.yh * 0.8, f: r() * 7, r: 0.8 + r() * 0.8 }));
}
function vyrobMraky() {   // kupy z měkkých koulí; zvlášť osvětlená a stinná část, ať jdou obarvit podle doby
  mrakSpr = []; const r = K.nahoda(21);
  for (let k = 0; k < 6; k++) {
    const w = 340, h = 130, a = platno(w, h), b = platno(w, h), ca = a.getContext('2d'), cb = b.getContext('2d'), plochy = k > 3, kus = [];
    for (let i = 0; i < 80; i++) { const u = (i + 0.5) / 80, vys = (plochy ? 0.22 : 0.4 + 0.42 * Math.sin(u * Math.PI)) * (0.7 + 0.5 * Math.sin(u * (5 + k) + k * 2)) * Math.sin(u * Math.PI); kus.push([w * (0.13 + u * 0.74), h * (0.8 - Math.max(0, vys) * r() * 0.72), (plochy ? 8 : 9 + r() * 16) * (0.55 + 0.6 * Math.sin(u * Math.PI))]); }
    for (const [x, y, R] of kus) for (const [c, ox, oy, s] of [[cb, 0, 3, 0.55], [ca, -R * 0.16, -R * 0.24, 0.42]]) { const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, R * 1.15); g.addColorStop(0, `rgba(255,255,255,${s})`); g.addColorStop(0.6, `rgba(255,255,255,${s * 0.6})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - R * 1.5, y - R * 1.5, R * 3, R * 3); }
    const g = ca.createLinearGradient(0, h * 0.35, 0, h * 0.86); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ca.globalCompositeOperation = 'destination-in'; ca.fillStyle = g; ca.fillRect(0, 0, w, h);
    const g2 = cb.createLinearGradient(0, h * 0.62, 0, h * 0.94); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); cb.globalCompositeOperation = 'destination-in'; cb.fillStyle = g2; cb.fillRect(0, 0, w, h);
    mrakSpr.push({ a, b, c: platno(w, h), v: 0, t: platno(w, h) });
  }
}
function rozlozMraky() {
  const r = K.nahoda(V.misto.length * 13 + 5); mraky = [];
  const n = V.w > 700 ? 7 : 5;
  for (let i = 0; i < n; i++) { const d = i / (n - 1); mraky.push({ s: i % 3 === 0 ? 4 + (i % 2) : Math.floor(r() * 4), x: V.w * ([0.8, 0.03, 0.34, 0.98, 0.14, 0.86, -0.2][i] + r() * 0.05), y: V.yh * (0.78 - d * 0.72) + r() * 8, m: (0.42 + d * 0.72) * V.m, v: 1.2 + d * 3.4 }); }
}
function mrak(k) {
  const s = mrakSpr[k]; if (s.v === S.verze) return s.c; s.v = S.verze;
  const vecer = 1 - Math.min(1, Math.abs(S.h - 18.3) / 1.6), rano = 1 - Math.min(1, Math.abs(S.h - 5.9) / 1.3), z = Math.max(0, vecer, rano);
  let sv = smes([255, 255, 255].map((v, i) => v * Math.min(1, S.amb[i] * 1.02)), [255, 196, 150], z * 0.7), st = smes(smes(S.nebe[1], [150, 165, 190].map(v => v * S.jas), 0.6), [188, 98, 122], z * 0.6);
  if (S.tma > 0.4) { sv = smes(sv, smes(S.nebe[2], [150, 165, 205], 0.35), S.tma); st = smes(st, S.nebe[1], S.tma * 0.8); }
  if (S.mokro > 0) { const g = [120 * S.jas, 132 * S.jas, 148 * S.jas]; sv = smes(sv, g.map(v => v * 1.25), S.mokro * 0.8); st = smes(st, g.map(v => v * 0.8), S.mokro * 0.85); }
  const c = s.c.getContext('2d'); c.globalCompositeOperation = 'copy'; c.drawImage(K.obarvi(s.b, s.t, css(st)), 0, 0); c.globalCompositeOperation = 'source-over'; c.drawImage(K.obarvi(s.a, s.t, css(sv)), 0, 0); return s.c;
}
function kresliNebe() {
  const W = V.w, H = V.yh + 4, c = nebeC.getContext('2d'); c.setTransform(V.q, 0, 0, V.q, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, css(S.nebe[0])); g.addColorStop(0.56, css(S.nebe[1])); g.addColorStop(1, css(S.nebe[2])); c.fillStyle = g; c.fillRect(0, 0, W, V.y0);
  if (S.tma > 0.25) { c.globalAlpha = (S.tma - 0.25) / 0.75 * (1 - S.mokro * 0.92); c.drawImage(hvezdy, 0, 0, W, V.y0); c.globalAlpha = 1; }
  const s = slunceKde(), jas = 1 - S.mokro * 0.9;
  if (jas > 0.12) {
    c.globalCompositeOperation = 'lighter'; const nizko = omez(1 - (V.yh - s.y) / (V.yh * 0.5), 0, 1);
    if (!s.mesic) {
      for (const [R, a] of [[V.yh * 1.6, 0.3 + nizko * 0.22], [V.yh * 0.6, 0.4], [40 * V.m, 0.8]]) { const z = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, R); z.addColorStop(0, css(S.slunce, a * jas)); z.addColorStop(0.4, css(S.slunce, a * 0.32 * jas)); z.addColorStop(1, css(S.slunce, 0)); c.fillStyle = z; c.fillRect(s.x - R, s.y - R, R * 2, R * 2); }
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = jas; c.fillStyle = css(smes(S.slunce, [255, 253, 230], 0.84)); c.beginPath(); c.arc(s.x, s.y, (13 + nizko * 5) * V.m, 0, TAU); c.fill(); c.globalAlpha = 1;
    } else {
      const R = 95 * V.m, z = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, R); z.addColorStop(0, `rgba(190,205,255,${0.42 * jas})`); z.addColorStop(0.3, `rgba(160,180,240,${0.12 * jas})`); z.addColorStop(1, 'rgba(160,180,240,0)'); c.fillStyle = z; c.fillRect(s.x - R, s.y - R, R * 2, R * 2);
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = jas * omez(S.tma * 1.4, 0, 1); const rm = 12.5 * V.m, mg = c.createRadialGradient(s.x - rm * 0.3, s.y - rm * 0.3, 1, s.x, s.y, rm); mg.addColorStop(0, '#fffdf0'); mg.addColorStop(1, '#dcdcd2'); c.fillStyle = mg; c.beginPath(); c.arc(s.x, s.y, rm, 0, TAU); c.fill();
      c.fillStyle = 'rgba(150,155,170,.4)'; for (const [a, b, d] of [[-0.3, -0.2, 0.26], [0.25, 0.1, 0.2], [-0.05, 0.45, 0.17], [0.4, -0.4, 0.11]]) { c.beginPath(); c.arc(s.x + a * rm, s.y + b * rm, d * rm, 0, TAU); c.fill(); } c.globalAlpha = 1;
    }
    c.globalCompositeOperation = 'source-over';
  }
}
/* ostrovy a mořská pláň až k obzoru */
const OSTROVY = {
  molo: [[0.95, 0.34, 54, 0, 0.6], [0.575, 0.16, 17, 1, 0.42], [1.0, 0.2, 26, 2, 0.2]],
  utes: [[0.12, 0.34, 44, 3, 0.6], [0.93, 0.22, 24, 4, 0.36]],
  hlubina: [[0.08, 0.3, 26, 5, 0.72], [0.9, 0.12, 11, 6, 0.76]],
};
function kresliObzor() {
  const c = obzorC.getContext('2d'), W = V.w, oy = V.yh - 70 * V.m, y = v => v - oy; c.setTransform(V.q, 0, 0, V.q, 0, 0); c.clearRect(0, 0, W, V.y0 + 20 - oy);
  const hor = S.nebe[2], blizko = V.y0 - V.yh;
  // moře: u obzoru barva nebe, blíž barva vody
  const g = c.createLinearGradient(0, y(V.yh), 0, y(V.y0 + 10)); g.addColorStop(0, css(smes(S.voda[1], hor, 0.52))); g.addColorStop(0.3, css(smes(S.voda[1], hor, 0.2))); g.addColorStop(1, css(smes(S.voda[0], S.voda[1], 0.25)));
  c.fillStyle = g; c.fillRect(0, y(V.yh), W, V.y0 + 20 - V.yh);
  for (const [cx, sir, vys, sem, dalka] of OSTROVY[V.misto]) {
    const x0 = W * (cx - sir / 2), x1 = W * (cx + sir / 2), vy = vys * V.m, zakl = smes(rgb('#2f7a4d').map((v, i) => v * S.amb[i]), hor, dalka * (0.92 - S.tma * 0.3) + S.mokro * 0.12), okr = smes(rgb('#7fb45f').map((v, i) => v * S.amb[i]), hor, dalka), vrch = [];
    for (let i = 0; i <= 60; i++) { const u = i / 60, k = Math.pow(Math.sin(u * Math.PI), sem % 2 ? 0.7 : 1.15); vrch.push([mix(x0, x1, u), y(V.yh) - vy * k * (0.5 + 0.62 * sum2(u * 3.4 + sem * 7, sem)) - (1 - dalka) * 3 * sum2(u * 46, sem) * Math.min(1, k * 3)]); }
    const p = new Path2D(); p.moveTo(x0, y(V.yh) + 1); vrch.forEach(q => p.lineTo(q[0], q[1])); p.lineTo(x1, y(V.yh) + 1); p.closePath();
    const gg = c.createLinearGradient(0, y(V.yh) - vy, 0, y(V.yh)); gg.addColorStop(0, css(okr)); gg.addColorStop(0.45, css(zakl)); gg.addColorStop(1, css(smes(zakl, hor, 0.35))); c.fillStyle = gg; c.fill(p);
    c.save(); c.clip(p); c.lineCap = 'round'; for (let i = 0; i < 15; i++) { const u = (i + 0.5 + (TS[i * 7 + sem * 91] - 0.5) * 0.8) / 15, q = vrch[Math.floor(u * 60)], d = y(V.yh) - q[1], k = (u - 0.5) * sir * W * 0.16 + (TS[i + sem * 13] - 0.5) * d * 0.7; for (const [o, b, a] of [[0, [0, 18, 24], 0.13], [-4 * V.m, [255, 255, 225], 0.1]]) { c.strokeStyle = css(smes(b.map((v, j) => v * (b[0] ? S.amb[j] : 1)), hor, dalka * 0.6), a * (1.25 - dalka)); c.lineWidth = (3 + 5 * TS[i + 77]) * V.m; c.beginPath(); c.moveTo(q[0] + o, q[1] + 2); c.quadraticCurveTo(q[0] + k * 0.2 + o, q[1] + d * 0.5, q[0] + k + o, y(V.yh)); c.stroke(); } } c.restore();
    if (dalka < 0.5) {   // pláž, palmy a v noci pár oken
      c.fillStyle = css(smes(rgb('#ecd9a6').map((v, i) => v * S.amb[i]), hor, dalka * 0.6)); c.beginPath(); c.ellipse(W * cx, y(V.yh) + 0.4, W * sir * 0.4, 1.8 * V.m, 0, 0, TAU); c.fill();
      c.strokeStyle = css(smes([14, 44, 34].map((v, i) => v * (0.4 + S.amb[i])), hor, dalka * 0.5)); c.lineCap = 'round';
      for (let i = 0; i < 7; i++) { const u = 0.14 + 0.72 * TS[i * 5 + sem * 31], X = mix(x0, x1, u), Y = y(V.yh), hh = (9 + 9 * TS[i + sem]) * V.m, nn = (TS[i + 40] - 0.4) * 7 * V.m; c.lineWidth = 1.2 * V.m; c.beginPath(); c.moveTo(X, Y); c.quadraticCurveTo(X + nn * 0.2, Y - hh * 0.6, X + nn, Y - hh); c.stroke(); c.lineWidth = 1 * V.m; for (let a = 0; a < 7; a++) { const e = a / 6 * Math.PI; c.beginPath(); c.moveTo(X + nn, Y - hh); c.quadraticCurveTo(X + nn + Math.cos(e) * 3.4 * V.m, Y - hh - 3 * V.m, X + nn + Math.cos(e) * 6.6 * V.m, Y - hh + (1.4 - Math.sin(e) * 2.6) * V.m); c.stroke(); } }
      if (S.tma > 0.3) for (let i = 0; i < 6; i++) { const X = mix(x0, x1, 0.24 + 0.5 * TS[i * 3 + 200 + sem]), a = (S.tma - 0.3) * 1.2; c.fillStyle = `rgba(255,205,120,${omez(a, 0, 1)})`; c.fillRect(X, y(V.yh) - 3 - 3 * TS[i], 1.7, 1.7); for (let j = 0; j < 6; j++) { c.fillStyle = `rgba(255,190,100,${omez(a, 0, 1) * 0.3 * (1 - j / 6)})`; c.fillRect(X - 2 + 3 * TS[i * 9 + j], y(V.yh) + 2 + j * blizko * 0.075, 3 + 2 * TS[j + 60], 1); } }
    }
    const od = c.createLinearGradient(0, y(V.yh), 0, y(V.yh) + blizko * 0.5); od.addColorStop(0, css(zakl, 0.42 * (1 - dalka * 0.6))); od.addColorStop(1, css(zakl, 0)); c.fillStyle = od; c.beginPath(); c.ellipse(W * cx, y(V.yh), W * sir * 0.46, blizko * 0.5, 0, 0, Math.PI); c.fill();
  }
  // vlnky: k nám rostou
  for (let i = 0; i < 150; i++) { const t = Math.pow(TS[i * 3 + 500], 1.4), Y = y(V.yh) + 1 + t * (blizko + 5), X = TS[i * 3 + 501] * W, d = (5 + 40 * t) * (0.6 + TS[i + 900]) * V.m; c.fillStyle = i % 2 ? css(smes(S.voda[1], [0, 20, 40], 0.4), 0.2) : css(smes(hor, [255, 255, 255], 0.3), 0.09 + 0.14 * t); c.beginPath(); c.ellipse(X, Y, d, 0.45 + 1.25 * t, 0, 0, TAU); c.fill(); }
}

/* ================= DNO ================= */
let dnoA = null, mlhaA = null, dnoC = null, pom = null, zadniA = [], porosty = [], spr = {}, kaus = null, kausC = null, kausM = null, molA = null, molC = null, strechaC = null;
const PORY = V => V.h - V.y0;
const ydno = x => sy(Math.min(V.dno(omez(x / V.kx, 0, V.sirka)), 200));
const STENA = y => (2.6 + 1.6 * sum2(y * 0.018, 3) + 1.4 * sum2(y * 0.05, 8) - y * 0.0022) * V.kx * Math.min(1.25, Math.max(1, 640 / V.w));   // hrana útesové stěny nad hlubinou
function vyrobDno() {
  const q = V.q, H = PORY(V), W = V.w, s = Math.min(1, 1200 / W), pw = Math.round(W * s), ph = Math.round(H * s);   // textura v bodech scény
  dnoA = platno(W * q, H * q); mlhaA = platno(pw, ph); const tex = platno(pw, ph), tc = tex.getContext('2d'), id = tc.createImageData(pw, ph), D = id.data, mc = mlhaA.getContext('2d'), im = mc.createImageData(pw, ph), M = im.data;
  const pisekS = [250, 232, 190], pisekT = [196, 164, 116], skS = [170, 138, 132], skT = [70, 54, 74], r = K.nahoda(9), utes = V.misto === 'utes', hl = V.misto === 'hlubina', k = 1 / (s * V.m);
  for (let px = 0; px < pw; px++) {
    const x = px / s, yd = hl ? 0 : ydno(x) - V.y0, xm = px * k, dm = hl ? 0 : V.dno(x / V.kx), vrch = utes ? 1 - hladke(11.6, 13.9, dm + (sum2(xm * 0.05, 2) - 0.5) * 2) : 0;
    for (let py = 0; py < ph; py++) {
      const y = py / s; let t, skala;
      if (hl) { t = (STENA(y) - x) / V.m; if (t < 0) continue; skala = 1; } else { t = (y - yd) / V.m; if (t < 0) { if (t < -2) continue; } skala = utes ? omez(vrch * 1.5 - (t / 260) * (1 - vrch), 0, 1) : 0; }
      const T = Math.max(0, t), i = (py * pw + px) * 4, ym = py * k; let b, c;
      const zrno = (r() - 0.5) * 0.1, sk = [0, 0, 0], pi = [0, 0, 0];
      if (skala < 1) {
        const f = Math.log(1 + 0.03 * T) * 66 + sum2(xm * 0.012 / (1 + T * 0.004), T * 0.022) * 9 + xm * 0.016, v = Math.sin(f), hr = v > 0 ? v : v * 0.55;
        b = omez(0.64 + hr * 0.17 * Math.min(1, T / 12 + 0.3) + (fbm(xm * 0.012, T * 0.026) - 0.5) * 0.5 + zrno, 0, 1); for (let j = 0; j < 3; j++) pi[j] = mix(pisekT[j], pisekS[j], b);
      }
      if (skala > 0) {
        const f = fbm(xm * 0.034, ym * 0.034), f2 = fbm(xm * 0.034 + 0.12, ym * 0.034 + 0.16), d = (f - f2) * (hl ? 9 : 6.5), p = sum2(xm * 0.021 + 40, ym * 0.021); b = omez(0.42 + (f - 0.5) * 0.9 + d + zrno, 0, 1);
        for (let j = 0; j < 3; j++) sk[j] = mix(skT[j], skS[j], b); if (p > 0.6) { const w = (p - 0.6) * 1.9; sk[0] = mix(sk[0], 196 * (0.5 + b * 0.6), w); sk[1] = mix(sk[1], 92 * (0.5 + b * 0.6), w); sk[2] = mix(sk[2], 130 * (0.5 + b * 0.6), w); } else if (p < 0.4) { const w = (0.4 - p) * 1.7; sk[0] = mix(sk[0], 92 * (0.5 + b * 0.7), w); sk[1] = mix(sk[1], 128 * (0.5 + b * 0.7), w); sk[2] = mix(sk[2], 84 * (0.5 + b * 0.7), w); }
      }
      c = skala <= 0 ? pi : skala >= 1 ? sk : smes(pi, sk, hladke(0.25, 0.75, skala + (sum2(xm * 0.08, ym * 0.08) - 0.5) * 0.5));
      const okraj = hl ? 0.72 + 0.28 * Math.min(1, T / 34) : 0.86 + 0.14 * Math.min(1, T / 8);
      D[i] = c[0] * okraj; D[i + 1] = c[1] * okraj; D[i + 2] = c[2] * okraj; D[i + 3] = t < 0 ? 90 : 255;
      M[i] = M[i + 1] = M[i + 2] = 255; M[i + 3] = 255 * (hl ? omez(0.12 + y / H * 0.72, 0, 0.93) : (utes ? 0.46 : 0.44) * Math.exp(-T / (utes ? 95 : 70)) + 0.05);
    }
  }
  tc.putImageData(id, 0, 0); mc.putImageData(im, 0, 0);
  const c = dnoA.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(tex, 0, 0, dnoA.width, dnoA.height); c.setTransform(q, 0, 0, q, 0, -V.y0 * q); c.lineJoin = c.lineCap = 'round';
  vyrobSprity(); osad(c);
  dnoC = platno(W * q, H * q); pom = platno(W * q, H * q);
}
/* ---------- korály, kameny, lastury ---------- */
function vetev(c, x, y, a, d, w, n, b, r) {
  const X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d;
  c.strokeStyle = b[0]; c.lineWidth = w + 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke();
  if (n > 0) { const m = n > 2 ? 3 : 2; for (let i = 0; i < m; i++) vetev(c, X, Y, a + (i - (m - 1) / 2) * (0.5 + r() * 0.26) + (r() - 0.5) * 0.3, d * (0.66 + r() * 0.2), w * 0.78, n - 1, b, r); }
  c.strokeStyle = b[1]; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); c.strokeStyle = b[2]; c.lineWidth = w * 0.36; c.beginPath(); c.moveTo(x - w * 0.2, y); c.lineTo(X - w * 0.2, Y); c.stroke();
  if (n === 0) { c.fillStyle = b[3]; c.beginPath(); c.arc(X, Y, w * 0.6, 0, TAU); c.fill(); }
}
const KORAL = {
  parohy(c, s, r) { const b = [['#7a4a1f', '#d18a3c', '#f0b868', '#fff0cf'], ['#3f3a7a', '#7a78d0', '#a9a8f0', '#e9e8ff'], ['#7d2f55', '#d5638f', '#f29ab8', '#ffe3ec']][Math.floor(r() * 3)]; for (let i = 0; i < 4; i++) vetev(c, (i - 1.5) * s * 0.13, 0, -Math.PI / 2 + (i - 1.5) * 0.34, s * 0.3, s * 0.085, 3, b, r); },
  mozek(c, s, r) {
    const b = [['#5c6b2a', '#a9b84c', '#dfe68a'], ['#7a5a2e', '#c69a58', '#f0d49a'], ['#2f6a5c', '#5fb79c', '#b0ecd2']][Math.floor(r() * 3)], R = s * 0.5, p = new Path2D(); p.moveTo(-R, 2); p.bezierCurveTo(-R * 1.12, -R * 1.02, R * 1.12, -R * 1.02, R, 2); p.closePath();
    const g = c.createRadialGradient(-R * 0.35, -R * 0.62, R * 0.06, 0, -R * 0.2, R * 1.15); g.addColorStop(0, b[2]); g.addColorStop(0.5, b[1]); g.addColorStop(1, b[0]); c.fillStyle = g; c.fill(p); c.save(); c.clip(p); c.strokeStyle = b[0]; c.globalAlpha = 0.6; c.lineWidth = Math.max(1, s * 0.022);
    for (let i = 0; i < 11; i++) { c.beginPath(); for (let j = 0; j <= 26; j++) { const a = Math.PI + j / 26 * Math.PI, q = R * (0.14 + i * 0.093) + Math.sin(j * 1.35 + i * 2.1) * s * 0.02; c.lineTo(Math.cos(a) * q * 1.04, Math.sin(a) * q * 0.86); } c.stroke(); } c.restore();
  },
  stul(c, s, r) {
    const b = [['#3d5e4a', '#6fa57c', '#b9e0b0'], ['#6b4a6e', '#a877ab', '#e0b9e0']][Math.floor(r() * 2)]; c.fillStyle = b[0]; c.beginPath(); c.moveTo(-s * 0.1, 2); c.quadraticCurveTo(-s * 0.05, -s * 0.2, -s * 0.24, -s * 0.33); c.lineTo(s * 0.24, -s * 0.33); c.quadraticCurveTo(s * 0.05, -s * 0.2, s * 0.12, 2); c.fill();
    c.beginPath(); c.ellipse(0, -s * 0.33, s * 0.62, s * 0.115, 0, 0, TAU); c.fill(); const g = c.createLinearGradient(-s * 0.6, 0, s * 0.6, 0); g.addColorStop(0, b[2]); g.addColorStop(1, b[1]); c.fillStyle = g; c.beginPath(); c.ellipse(0, -s * 0.36, s * 0.6, s * 0.095, 0, 0, TAU); c.fill(); for (let i = 0; i < 46; i++) { const a = r() * TAU, q = Math.sqrt(r()); c.fillStyle = i % 2 ? b[2] : b[1]; c.beginPath(); c.ellipse(Math.cos(a) * q * s * 0.56, -s * 0.375 + Math.sin(a) * q * s * 0.075, s * 0.026, s * 0.034, 0, 0, TAU); c.fill(); }
  },
  trubky(c, s, r) { const b = [['#8a5a12', '#f0b429', '#ffe08a'], ['#4a2a72', '#9a62cc', '#d9b4f5'], ['#8a2f1a', '#e8673c', '#ffb58c']][Math.floor(r() * 3)], n = 4 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * s * 0.17, h = s * (0.42 + r() * 0.5), w = s * (0.08 + r() * 0.025), n2 = (i - (n - 1) / 2) * s * 0.055, g = c.createLinearGradient(x + n2 - w, 0, x + n2 + w, 0); g.addColorStop(0, b[2]); g.addColorStop(0.42, b[1]); g.addColorStop(1, b[0]); c.fillStyle = g; c.beginPath(); c.moveTo(x - w * 0.8, 2); c.quadraticCurveTo(x - w, -h * 0.5, x + n2 - w, -h); c.lineTo(x + n2 + w, -h); c.quadraticCurveTo(x + w * 1.05, -h * 0.5, x + w * 0.8, 2); c.fill(); c.fillStyle = b[2]; c.beginPath(); c.ellipse(x + n2, -h, w * 1.04, w * 0.42, 0, 0, TAU); c.fill(); c.fillStyle = b[0]; c.beginPath(); c.ellipse(x + n2, -h, w * 0.68, w * 0.24, 0, 0, TAU); c.fill(); } },
  prsty(c, s, r) { const b = [['#8c3d5e', '#e58aa8', '#ffd0dc'], ['#3a6f78', '#74c4c4', '#d0f5ee'], ['#8f6a2a', '#e6c062', '#fff0b8']][Math.floor(r() * 3)]; for (let i = 0; i < 15; i++) { const u = i / 14 - 0.5, h = s * (0.3 + r() * 0.24) * (1 - u * u * 1.5), x = u * s * 0.86, w = s * 0.062, g = c.createLinearGradient(0, -h, 0, 0); g.addColorStop(0, b[2]); g.addColorStop(0.35, b[1]); g.addColorStop(1, b[0]); c.strokeStyle = g; c.lineWidth = w * 2; c.beginPath(); c.moveTo(x * 0.62, 0); c.quadraticCurveTo(x * 0.8, -h * 0.5, x, -h); c.stroke(); } },
  kamen(c, s, r) { const p = [], n = 9; for (let i = 0; i <= n; i++) { const a = Math.PI + i / n * Math.PI; p.push([Math.cos(a) * s * (0.46 + r() * 0.08), Math.sin(a) * s * (0.27 + r() * 0.09) + 2]); } const o = new Path2D(); K.krivka(o, p); o.closePath(); const g = c.createLinearGradient(-s * 0.2, -s * 0.34, s * 0.16, 0); g.addColorStop(0, '#c2b8a6'); g.addColorStop(0.5, '#8d8478'); g.addColorStop(1, '#4e4844'); c.fillStyle = g; c.fill(o); c.save(); c.clip(o); K.tecky(c, r, 26, -s * 0.5, s * 0.5, -s * 0.36, 0, s * 0.008, s * 0.028, 'rgba(50,44,40,.35)'); c.fillStyle = 'rgba(108,142,74,.55)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse((r() - 0.5) * s * 0.8, -s * (0.24 + r() * 0.1), s * 0.09, s * 0.04, 0, 0, TAU); c.fill(); } c.restore(); },
  hvezdice(c, s, r) { const b = r() < 0.5 ? ['#a83c1c', '#f07a3c'] : ['#8c2f58', '#e8649a']; c.save(); c.scale(1, 0.5); c.rotate(r() * 2); for (const [m, f] of [[1.12, b[0]], [1, b[1]]]) { c.fillStyle = f; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, q = s * (i % 2 ? 0.17 : 0.4) * m; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.lineWidth = s * 0.1 * m; c.strokeStyle = f; c.stroke(); c.fill(); } c.fillStyle = 'rgba(255,240,210,.7)'; for (let i = 0; i < 5; i++) for (let j = 1; j < 5; j++) { const a = i / 5 * TAU, q = s * j * 0.085; c.beginPath(); c.arc(Math.cos(a) * q, Math.sin(a) * q, s * 0.02, 0, TAU); c.fill(); } c.restore(); },
  jezek(c, s, r) { c.strokeStyle = '#241a30'; for (let i = 0; i < 46; i++) { const a = Math.PI + i / 45 * Math.PI, q = s * (0.34 + r() * 0.15); c.lineWidth = s * 0.018; c.beginPath(); c.moveTo(0, -s * 0.12); c.lineTo(Math.cos(a) * q, -s * 0.12 + Math.sin(a) * q * 0.9); c.stroke(); } const g = c.createRadialGradient(-s * 0.05, -s * 0.2, 1, 0, -s * 0.12, s * 0.2); g.addColorStop(0, '#6a5080'); g.addColorStop(1, '#1c1424'); c.fillStyle = g; c.beginPath(); c.ellipse(0, -s * 0.12, s * 0.19, s * 0.16, 0, 0, TAU); c.fill(); },
  lastura(c, s, r) { c.save(); c.rotate((r() - 0.5) * 0.9); const g = c.createRadialGradient(0, 0, s * 0.04, 0, -s * 0.1, s * 0.34); g.addColorStop(0, '#d98f8f'); g.addColorStop(1, '#fff3e4'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); for (let i = 0; i <= 8; i++) { const a = -Math.PI * 0.94 + i / 8 * Math.PI * 0.88, q = s * (0.29 + (i % 2) * 0.022); c.lineTo(Math.cos(a) * q, Math.sin(a) * q * 0.86); } c.closePath(); c.fill(); c.strokeStyle = 'rgba(160,90,80,.5)'; c.lineWidth = s * 0.016; for (let i = 1; i < 8; i++) { const a = -Math.PI * 0.94 + i / 8 * Math.PI * 0.88; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * s * 0.28, Math.sin(a) * s * 0.24); c.stroke(); } c.restore(); },
  zeva(c, s) { for (const [y, b] of [[-0.02, '#7a5c6a'], [-0.13, '#b89aa0']]) { c.fillStyle = b; c.beginPath(); c.moveTo(-s * 0.46, y * s); for (let i = 0; i <= 5; i++) c.quadraticCurveTo(-s * 0.46 + (i + 0.5) * s * 0.153, y * s - s * (i % 2 ? 0.06 : 0.28), -s * 0.46 + (i + 1) * s * 0.153, y * s - s * 0.08); c.quadraticCurveTo(s * 0.3, s * 0.12, 0, s * 0.1); c.quadraticCurveTo(-s * 0.4, s * 0.1, -s * 0.46, y * s); c.fill(); } c.strokeStyle = '#1fc4c9'; c.lineWidth = s * 0.075; c.beginPath(); for (let i = 0; i <= 30; i++) { const u = i / 30 - 0.5; c.lineTo(u * s * 0.84, -s * 0.13 + Math.sin(i * 1.25) * s * 0.045); } c.stroke(); c.strokeStyle = '#5a49c9'; c.lineWidth = s * 0.02; c.stroke(); },
  amfora(c, s) { c.save(); c.rotate(-1.12); const g = c.createLinearGradient(-s * 0.2, 0, s * 0.2, 0); g.addColorStop(0, '#d99a66'); g.addColorStop(0.5, '#b8683c'); g.addColorStop(1, '#6b3620'); c.strokeStyle = '#a05a34'; c.lineWidth = s * 0.045; for (const z of [-1, 1]) { c.beginPath(); c.moveTo(z * s * 0.07, -s * 0.78); c.quadraticCurveTo(z * s * 0.27, -s * 0.76, z * s * 0.17, -s * 0.5); c.stroke(); } c.fillStyle = g; c.beginPath(); c.moveTo(-s * 0.075, -s * 0.84); c.quadraticCurveTo(-s * 0.05, -s * 0.62, -s * 0.2, -s * 0.5); c.quadraticCurveTo(-s * 0.24, -s * 0.14, 0, s * 0.02); c.quadraticCurveTo(s * 0.24, -s * 0.14, s * 0.2, -s * 0.5); c.quadraticCurveTo(s * 0.05, -s * 0.62, s * 0.075, -s * 0.84); c.fill(); c.fillStyle = '#3a1e14'; c.beginPath(); c.ellipse(0, -s * 0.84, s * 0.085, s * 0.03, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(60,26,14,.45)'; c.lineWidth = s * 0.02; c.beginPath(); c.moveTo(-s * 0.2, -s * 0.46); c.quadraticCurveTo(0, -s * 0.4, s * 0.2, -s * 0.46); c.moveTo(-s * 0.21, -s * 0.38); c.quadraticCurveTo(0, -s * 0.32, s * 0.21, -s * 0.38); c.stroke(); c.fillStyle = 'rgba(110,150,90,.6)'; for (let i = 0; i < 8; i++) { c.beginPath(); c.arc(s * (0.02 + 0.13 * TS[i]), -s * 0.5 * TS[i + 20], s * 0.035, 0, TAU); c.fill(); } c.restore(); },
  kotva(c, s) { c.save(); c.rotate(0.62); c.lineCap = 'round'; for (const [d, w, b] of [[0, 0.1, '#33291f'], [-0.012, 0.055, '#8a6248']]) { c.strokeStyle = b; c.lineWidth = s * w; c.beginPath(); c.moveTo(d * s, 0); c.lineTo(d * s, -s * 0.78); c.moveTo(-s * 0.2, -s * 0.64); c.lineTo(s * 0.2, -s * 0.64); c.moveTo(-s * 0.36, -s * 0.2); c.quadraticCurveTo(-s * 0.26, s * 0.05, 0, 0); c.quadraticCurveTo(s * 0.26, s * 0.05, s * 0.36, -s * 0.2); c.stroke(); c.beginPath(); c.arc(d * s, -s * 0.87, s * 0.08, 0, TAU); c.stroke(); } c.restore(); },
};
function stinPod(c, x, y, s) { const g = c.createRadialGradient(x + s * 0.1, y, 0, x + s * 0.1, y, s * 0.6); g.addColorStop(0, 'rgba(30,24,40,.38)'); g.addColorStop(1, 'rgba(30,24,40,0)'); c.save(); c.translate(0, y * 0.74); c.scale(1, 0.26); c.translate(0, 0); c.fillStyle = g; c.beginPath(); c.arc(x + s * 0.1, y, s * 0.6, 0, TAU); c.fill(); c.restore(); }
/* porosty, které se vlní: malé obrázky kreslené po vodorovných proužcích */
function vyrobSprity() {
  spr = {}; const u = 130, dpi = Math.min(2, V.q * V.m * 1.15), nove = (id, n, w, h, f) => { for (let i = 0; i < n; i++) { const z = platno(w * dpi, h * dpi), c = z.getContext('2d'); z.dataset.i = i; c.scale(dpi, dpi); c.translate(w / 2, h - 3); c.lineCap = c.lineJoin = 'round'; f(c, K.nahoda(i * 17 + id.length * 5), w, h); spr[id + i] = { z, s: platno(1, 1), v: 0, w, h }; } };
  nove('trava', 4, 90, u, (c, r, w, h) => { const n = 13; for (let i = 0; i < n; i++) { const x = (r() - 0.5) * w * 0.42, z = -Math.sqrt(1 - Math.pow(x / (w * 0.24), 2)) * 5 * r(), d = h * (0.5 + r() * 0.44), k = (r() - 0.5) * w * 0.44, s = 2.2 + r() * 2.2, g = c.createLinearGradient(0, 0, 0, -d); g.addColorStop(0, '#1d5a34'); g.addColorStop(0.55, i % 3 ? '#3f9a4c' : '#5aa83c'); g.addColorStop(1, '#b7dc6c'); c.fillStyle = g; c.beginPath(); c.moveTo(x * 0.6 - s * 0.6, z); c.bezierCurveTo(x - s, -d * 0.4, x + k * 0.6 - s, -d * 0.7, x + k, -d); c.bezierCurveTo(x + k * 0.6 + s, -d * 0.7, x + s, -d * 0.4, x * 0.6 + s * 0.6, z); c.fill(); } });
  nove('chaluha', 2, 80, 190, (c, r, w, h) => { for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 12, d = h * (0.62 + r() * 0.34), f = r() * 6; c.strokeStyle = '#4a5a1c'; c.lineWidth = 2.6; c.beginPath(); for (let j = 0; j <= 20; j++) c.lineTo(x + Math.sin(j * 0.42 + f) * 6, -d * j / 20); c.stroke(); for (let j = 2; j < 21; j++) { const X = x + Math.sin(j * 0.42 + f) * 6, Y = -d * j / 20, s = j % 2 ? 1 : -1; c.fillStyle = j % 3 ? '#7f8f2c' : '#a8a83c'; c.beginPath(); c.ellipse(X + s * 7, Y - 3, 8.5, 2.9, s * -0.6, 0, TAU); c.fill(); } } });
  nove('vejir', 3, 130, 120, (c, r, w, h) => { const b = [['#7a1f58', '#d8468c'], ['#8a4a10', '#f09a30'], ['#4a2a80', '#9a6ae0']][+c.canvas.dataset.i]; const jdi = (x, y, a, d, s, n) => { const X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d; c.strokeStyle = n > 3 ? b[0] : b[1]; c.lineWidth = s; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); c.stroke(); if (n > 0) for (const q of [-0.34, 0.3]) jdi(X, Y, omez(a + q + (r() - 0.5) * 0.22, -2.95, -0.2), d * 0.86, s * 0.76, n - 1); }; jdi(0, 0, -Math.PI / 2, 19, 5.4, 7); });
  nove('sasanka', 2, 120, 80, (c, r, w, h) => { c.fillStyle = '#6a4252'; c.beginPath(); c.ellipse(0, -6, 30, 9, 0, 0, TAU); c.fill(); const b = w && c.canvas.dataset.i !== '1' ? ['#4f8a62', '#a9e08c'] : ['#8d4f97', '#eda6e0']; for (let i = 0; i < 62; i++) { const u2 = r() * 2 - 1, x = u2 * 34, d = 32 + r() * 22 + (i < 34 ? 10 : 0), y = -20 + (i / 62) * 16 * (1 - u2 * u2 * 0.5) + 4, k = u2 * 15 + (r() - 0.5) * 10; c.strokeStyle = b[0]; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + k * 0.3, y - d * 0.6, x + k, y - d * (1 - u2 * u2 * 0.4)); c.stroke(); c.strokeStyle = b[1]; c.lineWidth = 2.6; c.stroke(); c.fillStyle = b[1]; c.beginPath(); c.arc(x + k, y - d * (1 - u2 * u2 * 0.4), 3, 0, TAU); c.fill(); } });
}
let sasanky = [];
function osad(c) {   // c má počátek v souřadnicích scény
  porosty = []; sasanky = []; zadniA = []; const r = K.nahoda(V.misto === 'molo' ? 41 : V.misto === 'utes' ? 63 : 87), W = V.w, m = V.m, H = V.h, veci = [];
  const poloz = (typ, x, y, s) => veci.push({ typ, x, y, s });
  if (V.misto === 'hlubina') {
    for (let i = 0; i < 30; i++) { const y = V.y0 + 26 + i * (PORY(V) - 30) / 30, x = STENA(y - V.y0) - 3 - r() * 16 * m; c.save(); c.translate(x, y); c.rotate(0.9 + r() * 0.4); KORAL[['prsty', 'trubky', 'prsty', 'mozek', 'parohy'][Math.floor(r() * 5)]](c, (24 + r() * 26) * m, r); c.restore(); }
    for (let i = 0; i < 7; i++) { const y = V.y0 + 40 + i * PORY(V) / 8; porosty.push({ s: 'vejir' + i % 3, x: STENA(y - V.y0) - 8 * m, y, m: (0.4 + r() * 0.3) * m, f: r() * 7, a: 0.45, uhel: 0.95 }); }
    return;
  }
  const utes = V.misto === 'utes', n = Math.round((utes ? 66 : 34) * omez(W / 870, 0.7, 1.5));
  for (let i = 0; i < n; i++) {
    const x = W * ((i + r()) / n), y0 = ydno(x), volno = H - y0; if (volno < 4) continue;
    const t = Math.pow(r(), utes ? 1.15 : 0.8), y = y0 + 2 + t * Math.min(volno, H * 0.6) * 0.96, bliz = 0.62 + (y - y0) / (190 * m) * 0.85;
    if (utes) {
      const naUtesu = V.dno(x / V.kx) < 13.4 || y - y0 > 60 * m, p = r();
      if (!naUtesu) { if (p < 0.4) poloz('kamen', x, y, 34 * bliz * m); else if (p < 0.6) poloz('hvezdice', x, y, 26 * bliz * m); else if (p < 0.8) poloz('lastura', x, y, 24 * bliz * m); else porosty.push({ s: 'trava' + i % 4, x, y, m: 0.42 * bliz * m, f: r() * 7, a: 1 }); continue; }
      if (p < 0.2) poloz('parohy', x, y, (54 + r() * 30) * bliz * m); else if (p < 0.38) poloz('mozek', x, y, (48 + r() * 34) * bliz * m); else if (p < 0.5) poloz('stul', x, y, (56 + r() * 26) * bliz * m); else if (p < 0.64) poloz('trubky', x, y, (44 + r() * 22) * bliz * m); else if (p < 0.8) poloz('prsty', x, y, (44 + r() * 24) * bliz * m);
      else if (p < 0.92) porosty.push({ s: 'vejir' + i % 3, x, y, m: (0.46 + r() * 0.3) * bliz * m, f: r() * 7, a: 0.4 }); else poloz('jezek', x, y, 40 * bliz * m);
    } else {
      const p = r(); if (p < 0.24) poloz('kamen', x, y, (30 + r() * 46) * bliz * m); else if (p < 0.38) poloz('lastura', x, y, 23 * bliz * m); else if (p < 0.5) poloz('hvezdice', x, y, 27 * bliz * m); else if (p < 0.57) poloz('jezek', x, y, 30 * bliz * m); else if (p < 0.64) poloz('prsty', x, y, 36 * bliz * m);
      else { const k = 1 + Math.floor(r() * 3); for (let j = 0; j < k; j++) porosty.push({ s: 'trava' + (i + j) % 4, x: x + (j - 1) * 17 * bliz * m, y: y + r() * 5, m: (0.34 + r() * 0.34) * bliz * m, f: r() * 7, a: 1 }); }
    }
  }
  if (utes) {
    for (const [u, dy] of [[0.63, 26], [0.72, 74], [0.42, 60]]) { const x = W * u, y = Math.min(H - 8, ydno(x) + dy * m), s = { s: 'sasanka' + sasanky.length % 2, x, y, m: (0.62 + dy * 0.004) * m, f: r() * 7, a: 0.7 }; porosty.push(s); sasanky.push(s); } poloz('zeva', W * 0.54, Math.min(H - 10, ydno(W * 0.54) + 40 * m), 58 * m);
    for (let i = 0; i < 9; i++) { const x = W * (0.5 + 0.3 * r()); porosty.push({ s: 'vejir' + i % 3, x, y: ydno(x) + 3 + r() * 16, m: (0.32 + r() * 0.2) * m, f: r() * 7, a: 0.4 }); }
  } else {
    poloz('amfora', W * 0.335, ydno(W * 0.335) + 96 * m, 74 * m); poloz('kotva', W * 0.62, Math.min(H - 18, ydno(W * 0.62) + 62 * m), 78 * m);
    for (let i = 0; i < 26; i++) { const x = W * (0.02 + 0.96 * r()); porosty.push({ s: (i % 5 === 0 ? 'chaluha' + i % 2 : 'trava' + i % 4), x, y: ydno(x) + 2 + r() * 7, m: (0.24 + r() * 0.24) * m * (i % 5 === 0 ? 0.62 : 1), f: r() * 7, a: 1 }); }
    // piloty mola pod hladinou
    for (const x of piloty()) { const y1 = ydno(x) + 7 * m, w = 8.5 * m, g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, '#a9855a'); g.addColorStop(0.5, '#7b5b38'); g.addColorStop(1, '#3f2c1b'); stinPod(c, x, y1, 34 * m); c.fillStyle = g; c.fillRect(x - w / 2, V.y0 - 4, w, y1 - V.y0 + 4); c.fillStyle = 'rgba(90,130,70,.75)'; for (let i = 0; i < 26; i++) { c.beginPath(); c.arc(x + (r() - 0.5) * w * 1.1, V.y0 + 2 + Math.pow(r(), 1.5) * (y1 - V.y0), (1 + r() * 2) * m, 0, TAU); c.fill(); } c.fillStyle = 'rgba(236,230,214,.8)'; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc(x + (r() - 0.5) * w, V.y0 + 3 + r() * 22 * m, 1.1 * m, 0, TAU); c.fill(); } }
  }
  for (const p of porosty) if (!p.uhel) stinPod(c, p.x, p.y, 62 * p.m);
  veci.sort((a, b) => a.y - b.y).forEach(v => { if (v.typ !== 'hvezdice' && v.typ !== 'lastura') stinPod(c, v.x, v.y, v.s); c.save(); c.translate(v.x, v.y); if (r() < 0.5 && v.typ !== 'kotva') c.scale(-1, 1); KORAL[v.typ](c, v.s, r); c.restore(); });
  porosty.sort((a, b) => a.y - b.y);
}
const piloty = () => { const n = Math.max(3, Math.round(V.w * 0.36 / (92 * V.m))), v = []; for (let i = 0; i < n; i++) v.push(sx(0.7) + (sx(10.6) - sx(0.7)) * i / (n - 1)); return v; };

/* Voda v řezu + osvětlené dno: přepočítá se jen při změně světla. */
function slozVodu() {
  const q = V.q, H = PORY(V), W = V.w, c = dnoC.getContext('2d'); c.setTransform(q, 0, 0, q, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  const g = c.createLinearGradient(0, 10, 0, H); g.addColorStop(0, css(S.voda[0])); g.addColorStop(V.misto === 'hlubina' ? 0.32 : 0.45, css(S.voda[1])); g.addColorStop(1, css(S.voda[2])); c.fillStyle = g; c.fillRect(0, 0, W, H);
  // jas pod sluncem / měsícem / lucernou
  const s = slunceKde(), R = H * 1.1, z = c.createRadialGradient(s.x, 0, 0, s.x, 0, R), sv = smes(s.mesic ? [130, 165, 230] : S.slunce, S.voda[0], 0.45), a = (s.mesic ? 0.3 * S.tma : 0.4) * (1 - S.mokro * 0.75); z.addColorStop(0, css(sv, a)); z.addColorStop(1, css(sv, 0)); c.fillStyle = z; c.globalCompositeOperation = 'screen'; c.fillRect(0, 10, W, H - 10); c.globalCompositeOperation = 'source-over';
  // vzdálené hřbety v oparu: čím dál, tím blíž barvě vody; dole se rozpouštějí
  const vrstvy = V.misto === 'molo' ? [[0.42, 0.09, 0.045], [0.54, 0.12, 0.09], [0.68, 0.14, 0.15]] : V.misto === 'utes' ? [[0.46, 0.3, 0.1], [0.6, 0.4, 0.19], [0.76, 0.34, 0.3]] : [[0.66, 0.4, 0.12], [0.86, 0.34, 0.24]];
  const voda = u => u < 0.45 ? smes(S.voda[0], S.voda[1], u / 0.45) : smes(S.voda[1], S.voda[2], (u - 0.45) / 0.55);
  vrstvy.forEach(([y, am, al], i) => {
    const vrch = H * (y - am * 0.62), mg = c.createLinearGradient(0, vrch, 0, Math.min(H, vrch + H * (0.34 + am * 0.5))), tm = u => smes(voda(omez(u, 0, 1)), smes(S.voda[2], [0, 14, 34], 0.45), al * 2.1); mg.addColorStop(0, css(tm(y - am * 0.4))); mg.addColorStop(0.35, css(tm(y), 0.8)); mg.addColorStop(1, css(voda(y + 0.3), 0));
    c.fillStyle = mg; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) { const n = x / ((210 - i * 40) * V.m) + i * 13 + 3, k = fbm(n, i + 3), sk = V.misto === 'molo' ? k * 0.7 : hladke(0.26, 0.86, k); c.lineTo(x, H * (y + am * (0.38 - sk)) + (sum2(x * 0.09 / V.m, i) + sum2(x * 0.24 / V.m, i + 5) * 0.5) * (V.misto === 'molo' ? 2.4 : 6) * V.m); } c.lineTo(W, H); c.fill();
  });
  // dno × světlo podle hloubky, přes něj opar vody
  const p = pom.getContext('2d'); p.setTransform(1, 0, 0, 1, 0, 0); p.globalCompositeOperation = 'copy'; p.drawImage(dnoA, 0, 0); p.globalCompositeOperation = 'multiply';
  const l = p.createLinearGradient(0, 0, 0, pom.height), kon = V.misto === 'molo' ? [0.62, 0.84, 0.86] : V.misto === 'utes' ? [0.4, 0.66, 0.86] : [0.05, 0.13, 0.3], amb = S.amb.map(v => Math.min(1, v * 1.04)); l.addColorStop(0, css(amb.map((v, i) => v * [0.94, 1, 1][i] * 255))); l.addColorStop(0.55, css(amb.map((v, i) => v * mix([0.94, 1, 1][i], kon[i], 0.62) * 255))); l.addColorStop(1, css(amb.map((v, i) => v * kon[i] * 0.86 * 255))); p.fillStyle = l; p.fillRect(0, 0, pom.width, pom.height);
  p.globalCompositeOperation = 'destination-in'; p.drawImage(dnoA, 0, 0); c.drawImage(pom, 0, 0, W, H);
  p.globalCompositeOperation = 'copy'; p.drawImage(mlhaA, 0, 0, pom.width, pom.height); p.globalCompositeOperation = 'source-in'; const o = p.createLinearGradient(0, 0, 0, pom.height); o.addColorStop(0, css(S.voda[0])); o.addColorStop(0.45, css(S.voda[1])); o.addColorStop(1, css(S.voda[2])); p.fillStyle = o; p.fillRect(0, 0, pom.width, pom.height); p.globalCompositeOperation = 'source-over'; c.drawImage(pom, 0, 0, W, H);
  const h = c.createLinearGradient(0, 10, 0, 46 * V.m); h.addColorStop(0, css(smes(S.voda[0], [255, 255, 255], 0.5 * S.den + 0.12), 0.34)); h.addColorStop(1, css(S.voda[0], 0)); c.fillStyle = h; c.fillRect(0, 10, W, 46 * V.m);
}
/* odlesky na dně (kaustika) a paprsky: malé plátno přičítané přes vodu */
function vyrobKaustiku() {
  const n = 144, t = platno(n, n), c = t.getContext('2d'), d = c.createImageData(n, n), T = 2.6;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const px = x / n * TAU - 250, py = y / n * TAU - 250; let ix = px, iy = py, s = 1; for (let k = 0; k < 5; k++) { const v = T * (1 - 3.5 / (k + 1)), a = px + Math.cos(v - ix) + Math.sin(v + iy), b = py + Math.sin(v - iy) + Math.cos(v + ix); ix = a; iy = b; s += 1 / Math.hypot(px / (Math.sin(ix + v) / 0.005), py / (Math.cos(iy + v) / 0.005)); } s = 1.17 - Math.pow(s / 5, 1.4); const j = omez(Math.pow(Math.abs(s), 7) * 1.15 + 0.1, 0, 1) * 255, i = (y * n + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = j; d.data[i + 3] = 255; }
  c.putImageData(d, 0, 0); kaus = t;
}
function vyrobMasku() {   // kde odlesky jsou: na dně, nejvíc v mělčině
  const W = Math.ceil(V.w / 4), H = Math.ceil(PORY(V) / 4); kausC = platno(W, H); kausM = platno(W, H); const c = kausM.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); if (V.misto === 'hlubina') return;
  c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x++) c.lineTo(x, (ydno(x * 4) - V.y0) / 4); c.lineTo(W, H); c.closePath(); const g = c.createLinearGradient(0, 0, 0, H); if (V.misto === 'molo') { g.addColorStop(0.1, '#e8e8e8'); g.addColorStop(0.6, '#8c8c8c'); g.addColorStop(1, '#3c3c3c'); } else { g.addColorStop(0.45, '#8a8a8a'); g.addColorStop(1, '#262626'); } c.fillStyle = g; c.fill();
}
let kausTik = 0;
let dnoS = null, dnoSz = null;
// dno i se světlem se skládá jen každý třetí snímek (tak často se mění i světlo), mezi tím se jen přenese
function svetlaPodVodou(t) {
  const blit = z => ctx.drawImage(z, 0, 11 * V.q, z.width, z.height - 11 * V.q, 0, V.y0 + 11, V.w, V.h - V.y0 - 11);
  const sila = S.den * (1 - S.mokro * 0.85) * omez(S.jas * 1.15, 0, 1); if (sila < 0.06) { dnoSz = null; blit(dnoC); return; }
  if (kausTik++ % 3 && dnoSz === dnoC && dnoS.width === dnoC.width && dnoS.height === dnoC.height) { blit(dnoS); return; }
  if (!dnoS || dnoS.width !== dnoC.width || dnoS.height !== dnoC.height) dnoS = platno(dnoC.width, dnoC.height); dnoSz = dnoC;
  const H = kausC.height, W = kausC.width, c = kausC.getContext('2d');
  {
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    if (V.misto === 'hlubina') { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); }
    else { const p = c.createPattern(kaus, 'repeat'), f = (sxx, syy, ox, oy) => { p.setTransform(new DOMMatrix([sxx, 0, 0, syy, ox, oy])); c.fillStyle = p; c.fillRect(0, 0, W, H); }, z = 0.33 * V.m; f(z * 1.5, z * 0.72, t * 2.3, t * 0.8); c.globalCompositeOperation = 'multiply'; f(z * 1.9, z * 0.86, -t * 1.9 + 40, t * 0.6); c.drawImage(kausM, 0, 0); }
    c.globalCompositeOperation = 'lighter'; const s = slunceKde(), nak = omez((V.w * 0.5 - s.x) / V.w, -0.5, 0.5) * 0.7;
    for (let i = 0; i < 8; i++) { const x = W * (0.06 + i * 0.128 + 0.03 * Math.sin(t * 0.13 + i * 2.1)), a = (0.5 + 0.5 * Math.sin(t * (0.24 + i * 0.031) + i * 1.7)) * 0.075, sir = W * (0.018 + 0.012 * (i % 3)), g = c.createLinearGradient(0, 0, 0, H * 0.92); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; for (const k of [1, 0.62, 0.3]) { c.beginPath(); c.moveTo(x - sir * k, 0); c.lineTo(x + sir * k, 0); c.lineTo(x + nak * H + sir * 2.6 * k, H); c.lineTo(x + nak * H - sir * 2.6 * k, H); c.fill(); } }
    c.globalCompositeOperation = 'multiply'; c.fillStyle = css(smes(S.slunce, [255, 255, 255], 0.35)); c.fillRect(0, 0, W, H);
  }
  const d = dnoS.getContext('2d'); d.globalAlpha = 1; d.globalCompositeOperation = 'copy'; d.drawImage(dnoC, 0, 0);
  d.globalCompositeOperation = 'lighter'; d.globalAlpha = sila * 0.9; d.drawImage(kausC, 0, 2, W, H - 2, 0, 9 * V.q, V.w * V.q, (V.h - V.y0 - 9) * V.q); blit(dnoS);
}
function kresliPorost(p, t) {
  const s = spr[p.s]; if (s.v !== S.verze) { s.v = S.verze; const kon = V.misto === 'molo' ? [0.62, 0.9, 0.92] : V.misto === 'utes' ? [0.6, 0.8, 0.92] : [0.28, 0.45, 0.62]; K.osvetli(s.z, s.s, S.amb.map((v, i) => Math.min(1, v * kon[i] * 1.08))); }
  const W = s.w * p.m, H = s.h * p.m, n = p.a > 0.8 ? 6 : 4, sh = s.s.height / n, dh = H / n, f = t * (0.75 + 0.1 * Math.sin(p.f)) + p.f + p.x * 0.008;
  if (p.uhel) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.uhel); ctx.drawImage(s.s, -W / 2, -H, W, H); ctx.restore(); return; }
  const vych = u => Math.pow(u, 1.5) * p.a * H * 0.15 * (Math.sin(f - u * 1.2) + 0.35), D = V.dpr;
  for (let i = 0; i < n; i++) { const y = p.y - H + i * dh + 3 * p.m, a = vych(1 - i / n), b = vych(1 - (i + 1) / n), k = (b - a) / dh; ctx.setTransform(D, 0, k * D, D, (p.x - W / 2 + a - k * y) * D, 0); ctx.drawImage(s.s, 0, i * sh, s.s.width, sh, 0, y, W, dh + 0.5); }
  ctx.setTransform(D, 0, 0, D, 0, 0);
}

/* ================= MOLO ================= */
const DECK = 25;     // výška paluby nad hladinou (× měřítko)
function vyrobMolo() {
  if (V.misto !== 'molo') { molA = molC = null; return; }
  const m = V.m, W = sx(11) + 14 * m, H = V.y0 + 10, q = V.q, r = K.nahoda(6); molA = platno(W * q, H * q); molC = platno(1, 1); const c = molA.getContext('2d'); c.scale(q, q); c.lineCap = c.lineJoin = 'round';
  const yd = V.y0 - DECK * m, kon = sx(11);
  const prkno = (x, y, w, h, b) => { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, b[0]); g.addColorStop(1, b[1]); c.fillStyle = g; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(50,30,14,.35)'; c.lineWidth = 0.7 * m; for (let i = 0; i < 3; i++) { const Y = y + h * (0.2 + 0.3 * i); c.beginPath(); c.moveTo(x, Y); c.bezierCurveTo(x + w * 0.3, Y + (r() - 0.5) * 2 * m, x + w * 0.7, Y + (r() - 0.5) * 2 * m, x + w, Y); c.stroke(); } };
  // zadní piloty a vzpěry
  for (const x of piloty()) { c.fillStyle = '#4b3521'; c.fillRect(x + 9 * m, yd, 5 * m, H - yd); }
  const pl = piloty(); c.strokeStyle = '#6a4c2e'; c.lineWidth = 3.4 * m; for (let i = 0; i < pl.length - 1; i++) { c.beginPath(); c.moveTo(pl[i], yd + 9 * m); c.lineTo(pl[i + 1], V.y0 - 1); c.stroke(); }
  for (const x of pl) { const g = c.createLinearGradient(x - 4 * m, 0, x + 5 * m, 0); g.addColorStop(0, '#c39a68'); g.addColorStop(0.5, '#8f6a41'); g.addColorStop(1, '#4d3621'); c.fillStyle = g; c.fillRect(x - 4.25 * m, yd + 2, 8.5 * m, H - yd); c.fillStyle = 'rgba(46,62,34,.7)'; c.fillRect(x - 4.25 * m, V.y0 - 8 * m, 8.5 * m, 18 * m); c.strokeStyle = '#d9c391'; c.lineWidth = 1.5 * m; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x - 4.6 * m, yd + (12 + i * 2.1) * m); c.lineTo(x + 4.6 * m, yd + (11 + i * 2.1) * m); c.stroke(); } }
  // chatka s rákosovou střechou
  const hw = Math.min(118 * m, sx(5.4)), hx = Math.min(10 * m, 6), hh = 62 * m, by = yd - 1 * m; c.fillStyle = '#5a3f27'; c.fillRect(hx, by - hh, hw, hh);
  const n = Math.max(6, Math.round(hw / (9 * m))); for (let i = 0; i < n; i++) { const w = hw / n, b = [['#c79a63', '#8f6539'], ['#b98c56', '#825a31'], ['#d2a670', '#976c3f']][i % 3], g = c.createLinearGradient(hx + i * w, 0, hx + (i + 1) * w, 0); g.addColorStop(0, b[0]); g.addColorStop(1, b[1]); c.fillStyle = g; c.fillRect(hx + i * w + 0.4, by - hh, w - 0.8, hh); }
  const vx = hx + hw * 0.36, vy = by - hh * 0.72, vw = hw * 0.52, vh = hh * 0.36; c.fillStyle = '#2a1c12'; c.fillRect(vx, vy, vw, vh); c.fillStyle = 'rgba(255,214,140,.2)'; c.fillRect(vx, vy, vw, vh); V.okno = [vx, vy, vw, vh];
  c.fillStyle = '#7d9a5a'; c.fillRect(vx + vw * 0.08, vy + vh * 0.45, vw * 0.12, vh * 0.55); c.fillStyle = '#c8553d'; c.fillRect(vx + vw * 0.26, vy + vh * 0.55, vw * 0.13, vh * 0.45); c.fillStyle = '#3f86a8'; c.fillRect(vx + vw * 0.46, vy + vh * 0.38, vw * 0.1, vh * 0.62); c.fillStyle = '#d9b34a'; c.beginPath(); c.arc(vx + vw * 0.78, vy + vh * 0.76, vh * 0.2, 0, TAU); c.fill();
  prkno(vx - 5 * m, vy + vh, vw + 10 * m, 5 * m, ['#d9b27c', '#8a6238']);
  // okenice nahoru, dveře, cedule s rybou
  c.save(); c.translate(vx, vy); c.transform(1, 0, 0.12, 1, 0, 0); prkno(-1 * m, -13 * m, vw + 2 * m, 11 * m, ['#4f9a94', '#2b6664']); c.restore(); prkno(hx + hw * 0.07, by - hh * 0.72, hw * 0.21, hh * 0.72, ['#4f9a94', '#2b6664']); c.fillStyle = '#e6c25a'; c.beginPath(); c.arc(hx + hw * 0.245, by - hh * 0.34, 1.5 * m, 0, TAU); c.fill();
  prkno(vx + vw * 0.16, by - hh * 0.3, vw * 0.68, 13 * m, ['#efe0ba', '#c9ab74']); c.save(); c.translate(vx + vw * 0.5, by - hh * 0.3 + 6.4 * m); c.scale(0.17 * m, 0.17 * m); K.D.chnapal.k(c); c.restore();
  // střecha
  const sy0 = by - hh - 27 * m, okr = 15 * m; for (let vr = 0; vr < 5; vr++) { const u = vr / 4, y = mix(by - hh + 8 * m, sy0 + 5 * m, u), xa = mix(hx - okr, hx + hw * 0.24, u), xb = mix(hx + hw + okr, hx + hw * 0.78, u); for (let i = 0; i < 74; i++) { const k = i / 73, x = mix(xa, xb, k); c.strokeStyle = ['#d8b878', '#b99553', '#9a7a40', '#e6cb92'][Math.floor(r() * 4)]; c.lineWidth = 2.1 * m; c.beginPath(); c.moveTo(x + (hx + hw * 0.5 - x) * 0.14, y - 12 * m); c.lineTo(x + (r() - 0.5) * 4 * m, y + (r() * 5) * m); c.stroke(); } }
  c.strokeStyle = '#7a5c30'; c.lineWidth = 3 * m; c.beginPath(); c.moveTo(hx + hw * 0.22, sy0 - 4 * m); c.lineTo(hx + hw * 0.8, sy0 - 4 * m); c.stroke(); V.zvonky = [hx + hw + 7 * m, by - hh + 12 * m];
  // paluba
  const g = c.createLinearGradient(0, yd - 4 * m, 0, yd + 4 * m); g.addColorStop(0, '#e2bd86'); g.addColorStop(1, '#b98d57'); c.fillStyle = g; c.fillRect(0, yd - 3 * m, kon, 6 * m); c.strokeStyle = 'rgba(70,44,22,.6)'; c.lineWidth = 0.9 * m; for (let x = 3 * m; x < kon; x += 9.5 * m) { c.beginPath(); c.moveTo(x, yd - 3 * m); c.lineTo(x - 2.4 * m, yd + 3 * m); c.stroke(); } prkno(0, yd + 3 * m, kon + 1.4 * m, 6.6 * m, ['#a87c4a', '#64452a']);
  // sloupek s lucernou, bedna, kbelík, úvazek
  const lx = sx(7.05); V.lampa = [lx + 11 * m, yd - 56 * m]; const sl = c.createLinearGradient(lx - 3 * m, 0, lx + 3 * m, 0); sl.addColorStop(0, '#b98d57'); sl.addColorStop(1, '#5a3f27'); c.fillStyle = sl; c.fillRect(lx - 2.6 * m, yd - 68 * m, 5.2 * m, 68 * m); c.strokeStyle = '#4a3a2a'; c.lineWidth = 2 * m; c.beginPath(); c.moveTo(lx, yd - 66 * m); c.quadraticCurveTo(lx + 11 * m, yd - 73 * m, lx + 11 * m, yd - 63 * m); c.stroke();
  c.fillStyle = '#3a3f44'; c.fillRect(V.lampa[0] - 5 * m, V.lampa[1] - 8 * m, 10 * m, 2.4 * m); c.fillRect(V.lampa[0] - 5 * m, V.lampa[1] + 6 * m, 10 * m, 2.4 * m); c.fillStyle = '#ffe6ae'; c.fillRect(V.lampa[0] - 3.7 * m, V.lampa[1] - 5.6 * m, 7.4 * m, 11.6 * m);
  const kb = sx(8.35); c.fillStyle = '#8fa3ad'; c.beginPath(); c.moveTo(kb - 8 * m, yd - 16 * m); c.lineTo(kb + 8 * m, yd - 16 * m); c.lineTo(kb + 6 * m, yd - 2 * m); c.lineTo(kb - 6 * m, yd - 2 * m); c.fill(); c.fillStyle = '#c6d3d8'; c.fillRect(kb - 6.6 * m, yd - 15 * m, 3 * m, 12.4 * m); c.fillStyle = '#4d6c78'; c.beginPath(); c.ellipse(kb, yd - 16 * m, 8 * m, 2.3 * m, 0, 0, TAU); c.fill(); c.strokeStyle = '#5c6a70'; c.lineWidth = 1.1 * m; c.beginPath(); c.arc(kb, yd - 16 * m, 8 * m, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
  for (let i = 0; i < 4; i++) for (const [b, w] of [['#7a5f36', 3.4], ['#d9c391', 2.2]]) { c.strokeStyle = b; c.lineWidth = w * m; c.beginPath(); c.ellipse(sx(5.75), yd - (3.4 + i * 2.5) * m, (9 - i * 0.6) * m, 2.6 * m, 0, 0, TAU); c.stroke(); }
}
function palma(t) {   // palma vlevo nahoře rámuje obraz
  const m = V.m, X = V.misto === 'molo' ? sx(5.1) : 0, vit = Math.sin(t * 0.5) * 0.035 + Math.sin(t * 0.83 + 1) * 0.018; if (V.misto !== 'molo') return;
  const x0 = -18 * m, y0 = 34 * m; if (!V.list || V.listV !== S.verze) { V.listV = S.verze; const z = V.list || (V.list = platno(170 * m * V.q, 64 * m * V.q)), c = z.getContext('2d'); c.setTransform(V.q * m, 0, 0, V.q * m, 0, 0); c.clearRect(0, 0, 170, 64); c.lineCap = 'round'; const P = u => [4 + u * 158, 12 + 42 * u * u - Math.sin(u * Math.PI) * 10]; for (let i = 3; i < 46; i++) { const u = i / 46, [x, y] = P(u), d = 30 * Math.sin(Math.pow(u, 0.7) * Math.PI) + 5; for (const s of [-1, 1]) { c.strokeStyle = B(s < 0 ? (i % 2 ? '#7fae3e' : '#6b9a34') : (i % 2 ? '#3f7a2c' : '#35692a')); c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + d * 0.42, y + s * d * 0.36 + 2, x + d * 0.66, y + s * d * 0.6 + d * 0.36); c.stroke(); } } c.strokeStyle = B('#a8b85a'); c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 20; i++) c.lineTo(...P(i / 20)); c.stroke(); }
  for (const [a, s] of [[-0.62, 0.86], [-0.16, 1.06], [0.3, 1], [0.78, 0.84]]) { ctx.save(); ctx.translate(x0, y0); ctx.rotate(a + vit * (1 + s)); ctx.drawImage(V.list, -4 * m, -12 * m * s, 170 * m * s, 64 * m * s); ctx.restore(); }
}

/* ================= RYBÁŘ, PRUT, KOCOUR, LOĎKA ================= */
const PRUT = 112;
function pozice(st, t) {   // kde sedí rybář
  const m = V.m, x = sx(10);
  if (V.misto === 'molo' && !st.lodka) return { x, y: V.y0 - (DECK + 2) * m, rot: 0, lod: false };
  const c = st.cestovani, posun = c ? (c.t < 1.6 ? Math.pow(c.t / 1.6, 2) * V.w * 0.42 : -(1 - Math.min(1, (c.t - 1.6) / 0.8)) * 70 * m) : 0, X = x + posun, yv = hladina(X, t);
  return { x: X, y: yv - 9 * m + Math.sin(t * 1.35) * 1.3 * m, rot: Math.sin(t * 0.9) * 0.022 + (hladina(X + 50, t) - hladina(X - 50, t)) * 0.004 + (c ? -0.05 : 0), lod: true };
}
function uhelPrutu(st, t) {
  const h = st.hacek; let a = 0.74 + Math.sin(t * 0.7) * 0.012; if (!h || h.stav === 'klid') return a + (st.naHacku ? 0.22 : 0);
  if (h.stav === 'leti') { const u = h.t; if (u < -0.12) return mix(a, 2.15, hladke(-0.45, -0.12, u)); if (u < 0.08) return mix(2.15, 0.36, hladke(-0.12, 0.08, u)); return mix(0.36, 0.62, hladke(0.1, 0.55, u)); }
  if (h.stav === 'boj') return 0.92 + (st.drzim ? 0.16 : 0) + Math.sin(t * 5) * 0.015; if (h.stav === 'zabira' || h.stav === 'predmet') a -= 0.09; return a - 0.1;
}
let spicka = { x: 0, y: 0 };
function prut(p, st, t) {
  const m = V.m, a = uhelPrutu(st, t) - p.rot, L = PRUT * m, bx = p.x + 17 * m, by = p.y - 27 * m, h = st.hacek; let ohyb = 0.03, cil = null;
  if (h && h.stav === 'boj') { ohyb = 0.16 + h.boj.T * 0.52; cil = [sx(h.x), sy(h.y)]; } else if (h && h.stav === 'zabira') { ohyb = 0.2 + 0.05 * Math.sin(t * 26); cil = [sx(h.x), V.y0]; } else if (h && h.stav === 'predmet') { ohyb = 0.32; cil = [sx(h.x), V.y0]; } else if (h && h.stav === 'okusuje') { ohyb = 0.05 + h.cuk * 0.07; cil = [sx(h.x), V.y0]; } else if (st.naHacku && st.naHacku.visi) { ohyb = 0.22; cil = [bx + L, V.y0 + 90]; } else if (h && h.stav === 'leti' && h.t < 0.1) ohyb = h.t < -0.12 ? 0.02 : 0.14;
  const dx = Math.cos(a), dy = -Math.sin(a), rx = bx + dx * L, ry = by + dy * L; let ox = 0, oy = 1; if (cil) { const d = Math.hypot(cil[0] - rx, cil[1] - ry) || 1; ox = (cil[0] - rx) / d; oy = (cil[1] - ry) / d; }
  spicka = { x: rx + ox * ohyb * L, y: ry + oy * ohyb * L * 0.9 }; const kx = bx + dx * L * 0.62, ky = by + dy * L * 0.62;
  return { bx, by, dx, dy, kx, ky };
}
function kresliPostavu(p, st, t) {
  const c = ctx, m = V.m, R = prut(p, st, t), dych = Math.sin(t * 1.5) * 0.6, boj = st.hacek && st.hacek.stav === 'boj', zpet = boj ? -5 - st.hacek.boj.T * 5 : 0;
  c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(m, m); c.lineCap = c.lineJoin = 'round';
  if (p.lod) kresliLod(c, t, st);
  kocour(c, p.lod ? -52 : -31, p.lod ? -3 : 0, st, t);
  // nohy
  const hou = p.lod ? 0 : Math.sin(t * 1.1) * 3; c.strokeStyle = B('#3e5f82', 0.35); c.lineWidth = 10.5; c.beginPath(); c.moveTo(-3, -5); c.lineTo(14, -6); c.stroke(); c.lineWidth = 9; c.beginPath(); c.moveTo(14, -6); c.lineTo(p.lod ? 19 : 17 + hou * 0.2, p.lod ? 4 : 6); c.stroke();
  if (!p.lod) { c.strokeStyle = B('#c98e62', 0.4); c.lineWidth = 5.6; c.beginPath(); c.moveTo(17 + hou * 0.2, 7); c.lineTo(18 + hou, 18); c.stroke(); c.lineWidth = 4.6; c.beginPath(); c.moveTo(18 + hou, 19); c.lineTo(25 + hou, 20.5); c.stroke(); }
  // trup
  c.save(); c.translate(-3, -4); c.rotate(zpet * 0.016); const tr = new Path2D('M-9 1 C-12 -14 -9 -30 -2 -36 C5 -39 11 -34 11 -26 C12 -14 11 -6 9 1 Z'), g = c.createLinearGradient(-11, 0, 12, 0); g.addColorStop(0, B('#c9d6d8', 0.2)); g.addColorStop(0.6, B('#f6f4ea', 0.5)); g.addColorStop(1, B('#dfe0d6', 0.5)); c.save(); c.scale(1 + dych * 0.012, 1); c.fillStyle = g; c.fill(tr); c.clip(tr); c.strokeStyle = B('#3f86a8', 0.4); c.lineWidth = 2.2; for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(-13, -32 + i * 5.4); c.quadraticCurveTo(0, -29 + i * 5.4, 13, -33 + i * 5.4); c.stroke(); } c.restore();
  // hlava s kloboukem
  c.translate(4, -41 + dych * 0.3); c.rotate(boj ? 0.02 : 0.07 + Math.sin(t * 0.37) * 0.05 + (st.naHacku ? -0.16 : 0)); c.fillStyle = B('#c08a60', 0.45); c.beginPath(); c.ellipse(-1, 3, 4.6, 5, 0, 0, TAU); c.fill(); c.fillStyle = B('#d39c6f', 0.5); c.beginPath(); c.ellipse(1, -5.6, 8, 8.8, 0, 0, TAU); c.fill(); c.beginPath(); c.ellipse(9, -4.4, 2.7, 2.1, 0.3, 0, TAU); c.fill();
  c.fillStyle = B('#e6e3da', 0.45); c.beginPath(); c.moveTo(-5.4, -5); c.bezierCurveTo(-8, 4, 0, 9, 6, 5.4); c.bezierCurveTo(9.6, 3, 9.4, -0.4, 6.6, -1); c.bezierCurveTo(2, 0, -1, -3, -2, -7); c.closePath(); c.fill(); c.fillStyle = '#2a1c14'; const mrk = (t * 0.27) % 1 > 0.965; if (mrk) c.fillRect(4.2, -6.6, 2.6, 0.8); else { c.beginPath(); c.arc(5.4, -6.4, 1.05, 0, TAU); c.fill(); }
  c.fillStyle = B('#b98a3e', 0.35); c.beginPath(); c.ellipse(1, -10, 18.5, 4.3, -0.05, 0, TAU); c.fill(); c.fillStyle = B('#eccb7c', 0.45); c.beginPath(); c.ellipse(0.6, -11.2, 18.2, 3.7, -0.05, 0, TAU); c.fill(); c.beginPath(); c.moveTo(-9, -11.6); c.bezierCurveTo(-9, -24, 10, -25, 10.4, -12.4); c.closePath(); c.fill(); c.strokeStyle = B('#c8553d', 0.4); c.lineWidth = 2.6; c.beginPath(); c.moveTo(-9, -13); c.quadraticCurveTo(1, -10.6, 10.3, -13.6); c.stroke(); c.strokeStyle = B('#a87c34', 0.3); c.globalAlpha = 0.5; c.lineWidth = 0.6; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-14 + i * 5, -12.6 + Math.abs(i - 2.5) * 0.3); c.lineTo(-15 + i * 5.6, -9.4); c.stroke(); } c.globalAlpha = 1; c.restore(); c.restore();
  // prut, naviják, ruce (v bodech scény – konec prutu drží vlasec)
  const { bx, by, dx, dy, kx, ky } = R; c.lineCap = 'round'; const cast = (a, b, w, bar) => { c.strokeStyle = bar; c.lineWidth = w * m; c.beginPath(); for (let i = 0; i <= 8; i++) { const u = mix(a, b, i / 8), v = 1 - u; c.lineTo(v * v * bx + 2 * u * v * kx + u * u * spicka.x, v * v * by + 2 * u * v * ky + u * u * spicka.y); } c.stroke(); };
  c.strokeStyle = B('#8a5a30', 0.3); c.lineWidth = 4.6 * m; c.beginPath(); c.moveTo(bx - dx * 17 * m, by - dy * 17 * m); c.lineTo(bx + dx * 8 * m, by + dy * 8 * m); c.stroke(); cast(0.05, 0.42, 2.7, B('#6b4322', 0.3)); cast(0.4, 0.74, 1.9, B('#8a5a30', 0.25)); cast(0.72, 1, 1.2, B('#c79a63', 0.2));
  const nx = bx + dx * 4 * m - dy * -5 * m, ny = by + dy * 4 * m + 5.5 * m; c.fillStyle = B('#454d55', 0.4); c.beginPath(); c.arc(nx, ny, 4.6 * m, 0, TAU); c.fill(); c.strokeStyle = B('#c3ccd2', 0.4); c.lineWidth = 1.3 * m; const to = st.navijeni || 0; c.beginPath(); c.moveTo(nx, ny); c.lineTo(nx + Math.cos(to) * 6.4 * m, ny + Math.sin(to) * 6.4 * m); c.stroke(); c.fillStyle = B('#c8553d', 0.4); c.beginPath(); c.arc(nx + Math.cos(to) * 6.4 * m, ny + Math.sin(to) * 6.4 * m, 1.9 * m, 0, TAU); c.fill();
  const ram = [p.x + (3 + zpet * 0.5) * m, p.y - 35 * m]; for (const [hx, hy, kos, b] of [[bx - dx * 10 * m, by - dy * 10 * m, 9, 0], [bx + dx * 4 * m, by + dy * 4 * m, 13, 1]]) { const ex = (ram[0] + hx) / 2 - 1 * m, ey = (ram[1] + hy) / 2 + kos * m; c.strokeStyle = B(b ? '#f1efe4' : '#cfd8d8', 0.45); c.lineWidth = 7 * m; c.beginPath(); c.moveTo(ram[0], ram[1]); c.quadraticCurveTo(ex - 3 * m, ey - 3 * m, ex, ey); c.stroke(); c.strokeStyle = B('#c98e62', 0.45); c.lineWidth = 4.8 * m; c.beginPath(); c.moveTo(ex, ey); c.lineTo(hx, hy); c.stroke(); c.fillStyle = B('#d39c6f', 0.5); c.beginPath(); c.arc(hx, hy, 3.4 * m, 0, TAU); c.fill(); }
}
function kocour(c, x, y, st, t) {
  c.save(); c.translate(x, y); const z = B('#dd8a3a', 0.4), tm = B('#a85c1e', 0.35), sv = B('#fbe8cc', 0.4), kouka = st.naHacku || st.hacek && ['zabira', 'boj', 'okusuje'].includes(st.hacek.stav);
  c.strokeStyle = z; c.lineWidth = 3.6; const o = Math.sin(t * (kouka ? 3.4 : 1.1)) * 5; c.beginPath(); c.moveTo(-7, -2); c.bezierCurveTo(-18, 0, -19, -9 + o * 0.4, -14 + o * 0.5, -16 + o * 0.3); c.stroke(); c.strokeStyle = tm; c.beginPath(); c.moveTo(-15.4 + o * 0.45, -13.4 + o * 0.3); c.lineTo(-14 + o * 0.5, -16 + o * 0.3); c.stroke();
  c.fillStyle = z; c.beginPath(); c.moveTo(-9, 1); c.bezierCurveTo(-12, -13, -3, -20, 3, -19); c.bezierCurveTo(8, -14, 8, -5, 8, 1); c.closePath(); c.fill(); c.fillStyle = sv; c.beginPath(); c.ellipse(5, -8, 3, 6.6, -0.1, 0, TAU); c.fill(); c.strokeStyle = tm; c.lineWidth = 1.5; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-8.4 + i * 0.7, -5 - i * 4); c.quadraticCurveTo(-5, -6 - i * 4, -3, -4 - i * 4); c.stroke(); } c.strokeStyle = z; c.lineWidth = 3.4; c.beginPath(); c.moveTo(6, -4); c.lineTo(7.4, 0.4); c.stroke();
  c.translate(4.6, -22); c.rotate(kouka ? -0.24 : Math.sin(t * 0.31) * 0.12); c.fillStyle = z; c.beginPath(); c.moveTo(-6, -3); c.lineTo(-5.4, -10.5); c.lineTo(-0.8, -6); c.moveTo(1.6, -6); c.lineTo(6, -10); c.lineTo(6.4, -2.6); c.fill(); c.beginPath(); c.ellipse(0.4, 0, 7.2, 6.1, 0, 0, TAU); c.fill(); c.fillStyle = sv; c.beginPath(); c.ellipse(4, 2.2, 3.2, 2.5, 0, 0, TAU); c.fill(); c.fillStyle = '#1c2418'; if ((t * 0.19 + 0.4) % 1 > 0.97) c.fillRect(1.6, -1.4, 2.6, 0.7); else { c.beginPath(); c.ellipse(2.9, -1, 1, kouka ? 1.6 : 1.25, 0, 0, TAU); c.fill(); } c.fillStyle = '#c0605a'; c.beginPath(); c.arc(6.6, 1.1, 0.95, 0, TAU); c.fill(); c.strokeStyle = tm; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-1.6, -5.6); c.lineTo(-1.4, -3); c.moveTo(0.8, -5.8); c.lineTo(0.9, -3.4); c.stroke(); c.restore();
}
function kresliLod(c, t, st) {
  const x0 = -76, x1 = 62; // vnitřek, lavička, trup
  c.fillStyle = B('#5e3d22', 0.3); c.beginPath(); c.moveTo(x0 + 3, -4); c.quadraticCurveTo(-6, 5, x1 + 6, -7); c.lineTo(x1, 6); c.lineTo(x0 + 8, 6); c.fill(); c.fillStyle = B('#c79a63', 0.35); c.fillRect(-14, -1, 30, 4); c.fillRect(-62, -4, 24, 3.6);
  c.strokeStyle = B('#8a5a30', 0.35); c.lineWidth = 2.6; c.beginPath(); c.moveTo(-68, 2); c.lineTo(-68, -50); c.quadraticCurveTo(-67, -56, -60, -55); c.stroke(); V.lampaLod = [-59, -46];
  c.strokeStyle = B('#3a3f44'); c.lineWidth = 1; c.beginPath(); c.moveTo(-59, -55); c.lineTo(-59, -52); c.stroke(); c.fillStyle = B('#3a3f44'); c.fillRect(-63, -52.4, 8, 2); c.fillRect(-63, -41, 8, 2); c.fillStyle = S.tma > 0.2 ? '#ffe6ae' : B('#e9dfc4'); c.fillRect(-62, -50.4, 6, 9.4);
  const p = new Path2D('M-79 -8 Q-10 6 68 -12 C62 6 52 17 34 20 L-52 20 C-68 18 -76 6 -79 -8 Z'), g = c.createLinearGradient(0, -8, 0, 20); g.addColorStop(0, B('#f3efe0', 0.4)); g.addColorStop(0.36, B('#e6dfca', 0.35)); g.addColorStop(0.38, B('#2f8f94', 0.3)); g.addColorStop(1, B('#1c5a62', 0.2)); c.fillStyle = g; c.fill(p); c.save(); c.clip(p); c.strokeStyle = 'rgba(30,20,12,.28)'; c.lineWidth = 0.9; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-82, -2 + i * 6); c.quadraticCurveTo(-10, 11 + i * 5, 70, -5 + i * 6); c.stroke(); } c.restore(); c.strokeStyle = B('#8a5a30', 0.4); c.lineWidth = 3.2; c.beginPath(); c.moveTo(-79, -8); c.quadraticCurveTo(-10, 6, 68, -12); c.stroke();
  c.strokeStyle = B('#c79a63', 0.35); c.lineWidth = 2.6; const v = st.cestovani ? Math.sin(t * 4) : 0; c.beginPath(); c.moveTo(-24, -5); c.lineTo(-48 + v * 10, 17); c.stroke();
  c.strokeStyle = '#d9c391'; c.lineWidth = 1.4; c.beginPath(); c.arc(52, -2, 3.4, 0, TAU); c.stroke();
}
/* záře v jedné barvě jako obrázek: přechod přes velkou plochu by se v každém snímku počítal na procesoru */
const zare = {}; function zareObr(b) { if (zare[b]) return zare[b]; const z = zare[b] = platno(128, 128), c = z.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, `rgba(${b},1)`); g.addColorStop(0.35, `rgba(${b},.34)`); g.addColorStop(1, `rgba(${b},0)`); c.fillStyle = g; c.fillRect(0, 0, 128, 128); return z; }
function lucerny(p, t, st) {   // teplé světlo po setmění
  if (S.tma < 0.12) return; const m = V.m, bl = 0.94 + 0.06 * Math.sin(t * 7) * Math.sin(t * 2.3), a = S.tma * bl, zar = (x, y, R, b, s) => { ctx.globalAlpha = Math.min(1, s * a); ctx.drawImage(zareObr(b), x - R, y - R, 2 * R, 2 * R); ctx.globalAlpha = 1; }; ctx.globalCompositeOperation = 'lighter'; let L;
  if (p.lod) { const co = Math.cos(p.rot), si = Math.sin(p.rot), [lx, ly] = [-59 * m, -46 * m]; L = [p.x + lx * co - ly * si, p.y + lx * si + ly * co]; }
  if (V.misto === 'molo') { const o = V.okno; ctx.fillStyle = `rgba(255,190,100,${0.62 * a})`; ctx.fillRect(o[0], o[1], o[2], o[3]); zar(o[0] + o[2] / 2, o[1] + o[3] / 2, 74 * m, '255,175,85', 0.42); L = L || V.lampa; const A = V.zvonky, C = [V.lampa[0], V.lampa[1] - 8 * m]; for (let i = 1; i < 8; i++) { const u = i / 8, x = mix(A[0], C[0], u), y = mix(A[1] - 10 * m, C[1], u) + Math.sin(u * Math.PI) * 13 * m; ctx.fillStyle = `rgba(255,214,140,${0.95 * a})`; ctx.beginPath(); ctx.arc(x, y + 2 * m, 1.8 * m, 0, TAU); ctx.fill(); zar(x, y + 2 * m, 11 * m, ['255,170,80', '255,120,110', '150,220,150'][i % 3], 0.4); } }
  zar(L[0], L[1], 120 * m, '255,180,95', 0.5); zar(L[0], L[1], 22 * m, '255,225,170', 0.8);
  // odlesk na hladině a záře pod vodou
  for (let i = 0; i < 9; i++) { const y = V.y0 - 2 - i * (V.y0 - V.yh) / 11, w = (17 - i) * m * (0.6 + 0.4 * Math.sin(t * 2.2 + i * 1.9)); ctx.fillStyle = `rgba(255,185,100,${0.12 * a})`; ctx.fillRect(L[0] - w + Math.sin(t * 1.6 + i) * 3, y, w * 2, 1.7 * m); }
  ctx.save(); ctx.translate(L[0], V.y0 + 8); ctx.scale(1, 1.25); const R = 150 * m, g = ctx.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, `rgba(150,190,120,${0.24 * a})`); g.addColorStop(1, 'rgba(120,180,140,0)'); ctx.fillStyle = g; ctx.fillRect(-R, 0, 2 * R, R); ctx.restore(); ctx.globalCompositeOperation = 'source-over';
}

/* ================= HLADINA ================= */
const hladina = (x, t) => { const m = V.m, k = (1 + S.mokro * 0.5) * (V.misto === 'hlubina' ? 1.45 : 1) * (POMALU ? 0.5 : 1); return V.y0 + (Math.sin(x * 0.0135 / m + t * 0.95) * 2.5 + Math.sin(x * 0.034 / m - t * 0.72) * 1.35 + Math.sin(x * 0.071 / m + t * 1.7) * 0.5) * k * m; };
let trpyt = []; function vyrobTrpyt() { const r = K.nahoda(12); trpyt = Array.from({ length: 84 }, () => ({ u: Math.pow(r(), 1.25), n: (r() + r() + r() - 1.5) / 1.5, f: r() * 7, s: 0.6 + r() * 1.7 })); }
function mesicniCesta(t) {
  const s = slunceKde(), j = (1 - S.mokro * 0.95) * (s.mesic ? S.tma * 0.9 : 1); if (j < 0.05) return; const H = V.y0 - V.yh, nizko = omez(1 - (V.yh - s.y) / (V.yh * 0.95), 0.12, 1);
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = css(s.mesic ? [205, 218, 255] : smes(S.slunce, [255, 255, 240], 0.45)); const M = V.m;
  for (const p of trpyt) { const a = Math.sin(t * p.s + p.f); if (a < -0.3) continue; const y = V.yh + 1 + p.u * (H - 1), w = (4 + 13 * p.u) * M * (0.4 + 0.6 * a * a); ctx.globalAlpha = j * (0.18 + 0.6 * nizko) * (0.35 + 0.65 * a * a) * (1 - Math.abs(p.n) * 0.7); ctx.beginPath(); ctx.ellipse(s.x + p.n * (15 + 74 * p.u + (1 - nizko) * 210) * M, y, w * 0.56, (0.5 + 0.85 * p.u) * M, 0, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
let kruhy = [], strik = [], bubl = [];
function kresliHladinu(t) {
  const c = ctx, W = V.w, m = V.m; c.fillStyle = css(S.voda[0]); c.beginPath(); c.moveTo(0, V.y0 + 11); for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, hladina(x, t)); c.lineTo(W + 8, V.y0 + 11); c.fill();
}
function kresliHranu(t) {
  const c = ctx, W = V.w, m = V.m, den = 0.35 + 0.65 * S.den; c.beginPath(); for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, hladina(x, t)); for (let x = W + 8; x >= 0; x -= 8) c.lineTo(x, hladina(x, t) + (5.5 + 2.4 * Math.sin(x * 0.03 + t * 0.8)) * m); c.closePath(); c.fillStyle = css(smes(S.voda[0], [255, 255, 255], 0.55), 0.3 * den); c.fill();
  c.strokeStyle = css(smes(S.nebe[2], [255, 255, 255], 0.6), 0.8 * den); c.lineWidth = 1.5 * m; c.beginPath(); for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, hladina(x, t)); c.stroke();
  for (let i = kruhy.length - 1; i >= 0; i--) { const k = kruhy[i], u = (t - k.t) / k.d; if (u > 1 || u < 0) { if (u > 1 || u < -1) kruhy.splice(i, 1); continue; } c.strokeStyle = `rgba(255,255,255,${(1 - u) * 0.55 * den * k.s})`; c.lineWidth = 1.3 * m; c.beginPath(); c.ellipse(k.x, hladina(k.x, t) - 1.5 * m, (4 + u * 34 * k.s) * m, (1 + u * 5.4 * k.s) * m, 0, 0, TAU); c.stroke(); }
}
function kruh(x, sila, t) { if (kruhy.length < 40) kruhy.push({ x, t, d: 1.8, s: sila }); }
function splouch(x, sila, t) {   // x v bodech scény
  kruh(x, sila, t); kruh(x, sila * 0.7, t + 0.22); const n = Math.round(9 * sila) + 4; for (let i = 0; i < n && strik.length < 90; i++) strik.push({ x: x + (Math.random() - 0.5) * 10 * sila, y: V.y0, vx: (Math.random() - 0.5) * 95 * sila, vy: -(50 + Math.random() * 120) * Math.sqrt(sila), r: 0.9 + Math.random() * 1.7 });
}
function bubliny(x, y, n, roz) { for (let i = 0; i < n && bubl.length < 90; i++) bubl.push({ x: x + (Math.random() - 0.5) * (roz || 16), y: y + Math.random() * 12, v: 24 + Math.random() * 30, r: 0.8 + Math.random() * 2.6, f: Math.random() * 7 }); }
function castice(dt, t) {
  const c = ctx, m = V.m; c.fillStyle = css(smes(S.nebe[2], [255, 255, 255], 0.7), 0.85);
  for (let i = strik.length - 1; i >= 0; i--) { const s = strik[i]; s.vy += 330 * dt; s.x += s.vx * dt * m; s.y += s.vy * dt * m; if (s.y > V.y0 + 3 && s.vy > 0) { strik.splice(i, 1); continue; } c.beginPath(); c.arc(s.x, s.y, s.r * m, 0, TAU); c.fill(); }
  const hr = 0.25 + 0.45 * S.jas; for (let i = bubl.length - 1; i >= 0; i--) { const b = bubl[i]; b.y -= b.v * dt * m; if (b.y < V.y0 + 7) { bubl.splice(i, 1); continue; } const x = b.x + Math.sin(t * 3 + b.f) * 2.4; c.strokeStyle = `rgba(225,245,255,${hr})`; c.lineWidth = 0.9; c.beginPath(); c.arc(x, b.y, b.r * m, 0, TAU); c.stroke(); c.fillStyle = `rgba(255,255,255,${hr})`; c.fillRect(x - b.r * 0.5 * m, b.y - b.r * 0.6 * m, 1.1 * m, 1.1 * m); }
}
let smitko = [];
function plankton(t, dt, st) {
  const c = ctx; if (!smitko.length || smitko.w !== V.w) { smitko = Array.from({ length: Math.round(omez(V.w / 22, 18, 60)) }, () => ({ x: Math.random(), y: Math.random(), f: Math.random() * 7, r: 0.5 + Math.random() * 0.9 })); smitko.w = V.w; }
  const H = PORY(V) - 14, noc = S.tma > 0.5; if (noc) c.globalCompositeOperation = 'lighter';
  for (const s of smitko) { s.x = (s.x + dt * 0.0035) % 1; const x = s.x * V.w, y = V.y0 + 12 + ((s.y + t * 0.004 * (V.misto === 'hlubina' ? 1.6 : 0.4) + 0.01 * Math.sin(t * 0.4 + s.f)) % 1) * H; if (V.dno && V.misto !== 'hlubina' && y > ydno(x)) continue; const a = 0.5 + 0.5 * Math.sin(t * 1.3 + s.f * 3); c.fillStyle = noc ? `rgba(110,240,225,${0.12 + 0.5 * a * a * S.tma})` : `rgba(235,250,255,${0.13 + 0.2 * a})`; const R = s.r * V.m * (noc ? 1.9 : 1.5); c.fillRect(x, y, R, R); } c.globalCompositeOperation = 'source-over';
}

/* ================= ŽIVÍ TVOROVÉ ================= */
const DELKA = { sardinka: 38, prazma: 62, rejnok: 124, papousci: 76, chnapal: 88, kanic: 100, barakuda: 142, humr: 84, chobotnice: 92, kalamar: 78, makrela: 66, dorado: 124, tunak: 142, zralok: 246, mecoun: 262, mesicnik: 148 };
const tvory = new Map();
function tvor(id, w) {   // {barva, stin} osvětlené pro současnou dobu
  const klic = id + '|' + Math.round(w); let z = tvory.get(klic); if (!z) { if (tvory.size > 70) tvory.clear(); z = { o: K.obrazek(id, w * V.q), b: platno(1, 1), s: platno(1, 1), v: 0 }; tvory.set(klic, z); }
  if (z.v !== S.verze) { z.v = S.verze; const kon = V.misto === 'molo' ? [0.8, 0.97, 1] : V.misto === 'utes' ? [0.72, 0.9, 1] : [0.6, 0.82, 1]; K.osvetli(z.o, z.b, S.amb.map((v, i) => Math.min(1, (v * 0.95 + 0.07) * kon[i]))); K.obarvi(z.o, z.s, css(S.tma > 0.5 ? smes(S.voda[2], [0, 8, 20], 0.55) : smes(smes(S.voda[1], S.voda[2], V.misto === 'hlubina' ? 0.42 : 0.6), [0, 16, 34], V.misto === 'hlubina' ? 0.36 : 0.26))); z.m = []; } return z;
}
/* mezi stínem a plnou barvou je deset hotových stupňů, ať se ryba kreslí jen jednou */
function odstin(z, j) {
  const n = Math.round(j * 10); if (n <= 0) return z.s; if (n >= 10) return z.b; if (z.m[n]) return z.m[n];
  z.k = z.k || []; const c = z.k[n] || (z.k[n] = platno(z.o.width, z.o.height)), x = c.getContext('2d'); x.globalCompositeOperation = 'copy'; x.globalAlpha = 1; x.drawImage(z.s, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = n / 10; x.drawImage(z.b, 0, 0); return z.m[n] = c;
}
function kresliRybu(f, st, t) {
  const id = f.d.id, w = DELKA[id] * V.m * (f.vel || 1), z = tvor(id, DELKA[id] * V.m), x = sx(f.x), bx = K.D[id].box, y = Math.max(sy(f.y), V.y0 + 9 * V.m + w * (bx[3] - bx[1]) / (bx[2] - bx[0]) / 2), h = st.hacek, blizko = h && h.stav !== 'klid' && h.stav !== 'leti' ? omez(1.45 - Math.hypot(sx(h.x) - x, sy(h.y) - y) / (170 * V.m), 0, 1) : 0;
  const cil = f.zajem || f.pustena ? 1 : Math.max(st.atlas[id] ? 0.62 : 0.14, blizko); f.jas = f.jas === undefined ? cil * 0.6 : f.jas + (cil - f.jas) * 0.05; f.smer = f.smer === undefined ? (f.vx >= 0 ? 1 : -1) : f.smer + ((f.vx >= 0 ? 1 : -1) - f.smer) * 0.12;
  const smer = Math.abs(f.smer) < 0.12 ? 0.12 * (f.vx >= 0 ? 1 : -1) : f.smer, nak = omez((f.vyk || 0) * 0.5, -0.5, 0.5) * Math.sign(smer), fz = f.krok || 0, ds = id === 'mesicnik' || id === 'humr' ? 0.5 : 1, n = w > 70 ? 11 : 7;
  if (f.d.dno && S.den > 0.2 && V.misto !== 'hlubina') { ctx.fillStyle = `rgba(10,30,45,${0.16 * S.den})`; ctx.beginPath(); ctx.ellipse(x, ydno(x) + 5 * V.m, w * 0.34, 4 * V.m, 0, 0, TAU); ctx.fill(); }
  K.plav(ctx, odstin(z, f.jas), id, x, y, w, smer, nak, fz, ds, n);
}
/* hejna pro radost */
let hejna = [];
function vyrobHejna() {
  const r = K.nahoda(V.misto.length * 7); hejna = []; const udelej = (id, n, w, cx, cy, ax, ay, v, roz, doma) => { const h = { id, w, cx, cy, ax, ay, v, f: r() * 7, doma, ryby: [] }; for (let i = 0; i < n; i++) h.ryby.push({ ox: (r() + r() - 1) * roz, oy: (r() + r() - 1) * roz * 0.46, f: r() * 7, x: 0, y: 0, vx: 1, s: 1, ux: 0, uy: 0, m: 0.75 + r() * 0.4 }); hejna.push(h); };
  if (V.misto === 'molo') { udelej('h_prouzek', 9, 23, 0.26, 0.24, 0.12, 0.05, 0.16, 62); udelej('h_zelena', 13, 15, 0.66, 0.4, 0.26, 0.1, 0.11, 84); }
  else if (V.misto === 'utes') { udelej('h_ruda', 17, 17, 0.63, 0.44, 0.06, 0.03, 0.3, 86, true); udelej('h_modra', 10, 22, 0.45, 0.62, 0.22, 0.08, 0.12, 74); udelej('h_zluta', 9, 24, 0.86, 0.5, 0.1, 0.07, 0.15, 66); udelej('h_zelena', 14, 14, 0.24, 0.32, 0.18, 0.1, 0.13, 92); }
  else { udelej('sardinka', 24, 16, 0.55, 0.2, 0.34, 0.08, 0.1, 120); udelej('h_modra', 7, 16, 0.16, 0.24, 0.05, 0.08, 0.2, 50); }
}
function kresliHejna(t, dt) {
  const H = PORY(V);
  for (const h of hejna) {
    const z = tvor(h.id, h.w * V.m), T = t * h.v + h.f, X = V.w * (h.cx + h.ax * Math.sin(T)), Y = V.y0 + H * (h.cy + h.ay * Math.sin(T * 1.7 + 1)), sm = Math.cos(T) >= 0 ? 1 : -1; ctx.globalAlpha = 1;
    for (const r of h.ryby) {
      const k = h.doma ? 1.6 : 1, gx = X + (r.ox + Math.sin(t * 0.6 * k + r.f) * 9) * V.m + r.ux, gy = Y + (r.oy + Math.sin(t * 0.83 * k + r.f * 2) * 6) * V.m + r.uy; r.ux *= 1 - dt * 0.7; r.uy *= 1 - dt * 0.7;
      const nx = r.x ? r.x + (gx - r.x) * Math.min(1, dt * 1.6) : gx, ny = r.y ? r.y + (gy - r.y) * Math.min(1, dt * 1.6) : gy, vx = (nx - r.x) / Math.max(dt, 0.001); r.x = nx; r.y = Math.min(ny, V.misto === 'hlubina' ? ny : ydno(nx) - 5); const cs = h.doma ? (Math.sin(t * 0.6 + r.f) > 0 ? 1 : -1) : Math.abs(vx) > 5 ? Math.sign(vx) : sm; r.s += (cs - r.s) * 0.1; const s = Math.abs(r.s) < 0.15 ? 0.15 * cs : r.s, w = h.w * r.m * V.m;
      K.plav(ctx, z.b, h.id, r.x, r.y, w, s, 0, t * 7 + r.f, 1, 3);
    } ctx.globalAlpha = 1;
  }
  if (sasanky.length && S.tma < 0.8) for (let i = 0; i < sasanky.length; i++) for (let j = 0; j < 2; j++) { const s = sasanky[i], w = (21 + j * 7) * s.m * 1.5, z = tvor('klaun', 34 * V.m), T = t * 0.62 + i * 2 + j * 2.6, x = s.x + Math.sin(T) * 26 * s.m, y = s.y - (62 + 9 * Math.sin(T * 1.9)) * s.m; K.plav(ctx, z.b, 'klaun', x, y, w, Math.cos(T) >= 0 ? 1 : -1, Math.sin(t * 1.4 + j) * 0.12, t * 8 + i, 1, 4); }
}
function poplach(x, y) { for (const h of hejna) for (const r of h.ryby) { const dx = r.x - x, dy = r.y - y, d = Math.hypot(dx, dy); if (d < 130 * V.m) { const s = (130 * V.m - d) * 0.75; r.ux += dx / (d || 1) * s; r.uy += dy / (d || 1) * s * 0.7; } } }

/* ---------- setkání: tvorové a úkazy, které jen proplují kolem ---------- */
const SETKANI = {
  zelva: { kde: 'mu', kdy: h => h > 6 && h < 19.5, d: 34 }, manta: { kde: 'uh', kdy: () => true, d: 32 }, delfini: { kde: 'muh', kdy: h => h > 5.2 && h < 20, d: 22 }, velryba: { kde: 'h', kdy: h => h > 5 && h < 20.5, d: 52 },
  meduzy: { kde: 'uh', kdy: h => h < 5 || h > 19.4, d: 44 }, konik: { kde: 'm', kdy: h => h > 6 && h < 19, d: 32 }, pelikan: { kde: 'm', kdy: h => h > 5.4 && h < 19.4, d: 46 }, letouni: { kde: 'h', kdy: h => h > 6 && h < 19, d: 15 }, poustevnik: { kde: 'm', kdy: () => true, d: 46 }, hvezda: { kde: 'muh', kdy: h => h < 4.6 || h > 20.4, d: 3.4 }, halo: { kde: 'muh', kdy: h => h > 9 && h < 16.5, d: 40 },
};
let ud = null, dalsiUd = 9, videno = {}, naSetkani = () => {};
function zacniSetkani(id, t) { const r = Math.random, d = SETKANI[id]; ud = { id, t0: t, d: d.d * (POMALU ? 1.4 : 1), sm: r() < 0.5 ? 1 : -1, a: r(), b: r(), hl: false }; }
function vyberSetkani(t) {
  const k = V.misto[0], h = S.h, m = Object.keys(SETKANI).filter(i => SETKANI[i].kde.includes(k) && SETKANI[i].kdy(h) && !((i === 'hvezda' || i === 'halo') && S.mokro > 0.3)); if (!m.length) return; const nove = m.filter(i => !videno[i]); const v = nove.length && Math.random() < 0.7 ? nove : m; zacniSetkani(v[Math.floor(Math.random() * v.length)], t);
}
function setkani(t, dt, vrstva, st) {
  if (vrstva === 'zadni') { if (!ud && t > dalsiUd && !st.cestovani) vyberSetkani(t); if (ud && (t - ud.t0) > ud.d) { ud = null; dalsiUd = t + 16 + Math.random() * 30; } if (S.tma > 0.85) ohlas('plankton', dt); if (S.tma < 0.6 && V.misto === 'utes') ohlas('klaun', dt); }
  if (!ud) return; const u = (t - ud.t0) / ud.d, H = PORY(V), W = V.w, m = V.m, sm = ud.sm, pruj = (w, rych) => { const x = -w + (W + 2 * w) * u; return sm > 0 ? x : W - x; }; if (u < 0) return;
  const plovi = (id, w, y, sila, al, stin) => { const x = pruj(w * 0.7); if (x < -w * 0.62 || x > W + w * 0.62) return; const z = tvor(id, w); if (stin) { ctx.globalAlpha = stin; K.plav(ctx, z.s, id, x, y, w, sm, 0, t * sila, 1, 14); } ctx.globalAlpha = al; K.plav(ctx, z.b, id, x, y, w, sm, Math.sin(t * 0.5) * 0.05 * sm, t * sila, 1, omez(w / 14 | 0, 14, 44)); ctx.globalAlpha = 1; if (x > 40 && x < W - 40) ohlas(id, dt); };
  if (vrstva === 'zadni') {
    if (ud.id === 'velryba') plovi('velryba', Math.min(520 * m, W * 0.95), V.y0 + H * (0.5 + 0.12 * Math.sin(u * 5)), 0.9, 0.82, 0);
    else if (ud.id === 'manta') plovi('manta', 220 * m, V.y0 + H * (0.3 + ud.a * 0.2 + 0.07 * Math.sin(u * 7)), 1.7, 0.9, 0);
    else if (ud.id === 'zelva') { const y0 = V.misto === 'molo' ? 0.16 + ud.a * 0.1 : 0.22 + ud.a * 0.18; let y = V.y0 + H * (y0 + 0.04 * Math.sin(u * 8)); if (V.misto === 'molo') y = Math.min(y, ydno(omez(pruj(90 * m), 0, W)) - 34 * m); plovi('zelva', 118 * m, y, 2.1, 0.96, 0); }
  } else if (vrstva === 'dno') {
    if (ud.id === 'meduzy') for (let i = 0; i < 6; i++) { const z = tvor('meduza', 46 * m), f = i * 1.7 + ud.a * 5, x = W * (0.34 + 0.11 * i) + Math.sin(t * 0.24 + f) * 24 * m, y = V.y0 + H * (0.98 - (u * 1.25 + i * 0.06 - 0.1)) + (i % 2) * 50 * m, p = 1 + 0.09 * Math.sin(t * 2.1 + f), w = (30 + i % 3 * 11) * m, hh = w * 1.46; if (y < V.y0 + 40 * m || y > V.h + 40) continue; const al = Math.min(1, (y - V.y0 - 40 * m) / (60 * m)); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(x, y, 0, x, y, w * 1.5); g.addColorStop(0, `rgba(150,150,255,${0.3 * al})`); g.addColorStop(1, 'rgba(120,150,255,0)'); ctx.fillStyle = g; ctx.fillRect(x - w * 1.5, y - w * 1.5, w * 3, w * 3); ctx.globalAlpha = 0.8 * al; ctx.drawImage(z.o, x - w / 2 * p, y - hh * 0.32 / p, w * p, hh / p); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ohlas('meduzy', dt / 4); }
    else if (ud.id === 'konik') { const x = W * (0.5 + 0.3 * ud.a) + Math.sin(t * 0.3) * 14 * m, vy = Math.min(1, u * 6, (1 - u) * 6), y = ydno(x) - 25 * m * vy + 14 * m + Math.sin(t * 1.4) * 3 * m, w = 25 * m, z = tvor('konik', 34 * m); ctx.save(); ctx.globalAlpha = vy; ctx.translate(x, y); ctx.scale(sm, 1); ctx.rotate(Math.sin(t * 0.9) * 0.08); ctx.drawImage(z.b, -w / 2, -w * 0.82, w, w * 1.65); ctx.restore(); if (vy > 0.9) ohlas('konik', dt); }
    else if (ud.id === 'poustevnik') { const x = W * (0.4 + 0.5 * (sm > 0 ? u : 1 - u)), kr = Math.max(0, Math.sin(t * 2.6)), y = ydno(x) + 13 * m, w = 30 * m, z = tvor('poustevnik', 30 * m), a = Math.min(1, u * 8, (1 - u) * 8); ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y - kr * 1.4 * m); ctx.scale(sm, 1); ctx.rotate(Math.atan2(V.ky * 0.16, V.kx) * sm + kr * 0.05); ctx.drawImage(z.b, -w * 0.5, -w * 0.62, w, w * 0.8); ctx.restore(); ohlas('poustevnik', dt); }
  } else if (vrstva === 'obzor') {
    if (ud.id === 'delfini') for (let i = 0; i < 3; i++) { const T = (t - ud.t0) * 0.62 - i * 0.42, k = Math.floor(T), v = T - k; if (k < 0 || v > 0.62) continue; const s = v / 0.62, zak = mix(V.yh, V.y0, 0.52), x0 = sm > 0 ? W * (0.5 + 0.035 * k) : W * (0.95 - 0.035 * k), x = x0 + sm * (s * 48 + i * 34) * m, y = zak - Math.sin(s * Math.PI) * 25 * m, w = 46 * m, z = tvor('delfin', w * 1.2); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, zak + 1); ctx.clip(); K.plav(ctx, z.b, 'delfin', x, y, w, sm, (s - 0.5) * 1.9 * sm * sm, t * 5, 0.7, 6); ctx.restore(); if (s < 0.12 || s > 0.88) { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(x, zak, 10 * m, 2 * m, 0, 0, TAU); ctx.fill(); } ohlas('delfini', dt); }
    if (ud.id === 'halo') { const q = slunceKde(), a = Math.min(1, u * 5, (1 - u) * 5) * (1 - S.mokro), R = 104 * m, g = ctx.createRadialGradient(q.x, q.y, R * 0.86, q.x, q.y, R * 1.16); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, `rgba(255,190,150,${0.34 * a})`); g.addColorStop(0.48, `rgba(255,250,235,${0.4 * a})`); g.addColorStop(1, 'rgba(200,225,255,0)'); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, V.yh); ctx.clip(); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, R * 1.16, 0, TAU); ctx.fill(); ctx.restore(); if (a > 0.5) ohlas('halo', dt); }
    if (ud.id === 'hvezda') { const s = omez((u - 0.1) / 0.32, 0, 1); if (s > 0 && s < 1) { const x = W * (0.3 + 0.4 * ud.a) + sm * s * 190 * m, y = V.yh * (0.12 + 0.2 * ud.b) + s * 62 * m, g = ctx.createLinearGradient(x, y, x - sm * 74 * m, y - 24 * m); g.addColorStop(0, `rgba(255,255,255,${Math.sin(s * Math.PI)})`); g.addColorStop(1, 'rgba(180,205,255,0)'); ctx.strokeStyle = g; ctx.lineWidth = 1.8 * m; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - sm * 74 * m, y - 24 * m); ctx.stroke(); ohlas('hvezda', dt * 8); } }
  } else if (vrstva === 'nad') {
    if (ud.id === 'pelikan') { const vy = u < 0.12 ? 1 - u / 0.12 : u > 0.92 ? (u - 0.92) / 0.08 : 0, x = W * (0.8 + 0.05 * Math.sin(t * 0.13)) + vy * W * 0.3, y = hladina(x, t) - 3 * m - vy * vy * V.yh * 0.5, w = 62 * m, z = nadTvor('pelikan', w); ctx.save(); ctx.translate(x, y); if (vy > 0.02) { ctx.scale(u < 0.5 ? -1 : 1, 1); kridla(0, -6 * m, 46 * m, t * 5, B('#6b5f54')); ctx.drawImage(z, -w * 0.5, -w * 0.22, w, w * 0.4); } else { ctx.scale(-1, 1); ctx.rotate(Math.sin(t * 0.9) * 0.05); ctx.drawImage(z, 0, 0, z.width, z.height * 0.68, -w * 0.5, -w * 0.21, w, w * 0.404 * 0.68); if (u > 0.12 && u < 0.14) kruh(x, 1.2, t); } ctx.restore(); if (vy < 0.4) ohlas('pelikan', dt); }
    if (ud.id === 'letouni') for (let i = 0; i < 5; i++) { const s = ((t - ud.t0) - i * 0.5 - 0.5) / 5.2; if (s < 0 || s > 1) continue; const x0 = sm > 0 ? W * 0.46 : W * 1.02, x = x0 + sm * s * W * 0.52, y = V.y0 - Math.pow(Math.sin(s * Math.PI), 0.7) * (32 + i % 3 * 15) * m, w = 40 * m, z = nadTvor('letoun', w * 1.2); K.plav(ctx, z, 'letoun', x, y, w, sm, (s - 0.5) * 0.5 * sm * sm, t * 26, 0.5, 5); if (s < 0.02 || s > 0.98) kruh(x, 0.7, t); ohlas('letouni', dt / 2); }
  }
}
function ohlas(id, dt) { if (videno[id] === true) return; videno[id] = (videno[id] || 0) + dt; if (videno[id] > 2.4) { videno[id] = true; naSetkani(id); } }
const nadC = new Map(); function nadTvor(id, w) { let z = nadC.get(id); if (!z) nadC.set(id, z = { b: platno(1, 1), v: 0 }); const o = K.obrazek(id, w * V.q); if (z.v !== S.verze || z.b.width !== o.width) { z.v = S.verze; K.osvetli(o, z.b, S.amb); } return z.b; }

/* ---------- ptáci, plachetnice, déšť ---------- */
let ptaci = [];
function kridla(x, y, s, f, barva) { const k = Math.sin(f) * 0.5, c = ctx; c.strokeStyle = barva; c.lineWidth = Math.max(1, s * 0.11); c.lineCap = 'round'; c.beginPath(); c.moveTo(x - s, y - s * (0.1 + k * 0.7)); c.quadraticCurveTo(x - s * 0.5, y - s * (0.42 + k * 0.5), x, y); c.quadraticCurveTo(x + s * 0.5, y - s * (0.42 + k * 0.5), x + s, y - s * (0.1 + k * 0.7)); c.stroke(); }
function kresliPtaky(t, dt) {
  if (S.tma > 0.75 || S.mokro > 0.6) { ptaci = []; return; } if (!ptaci.length && Math.random() < dt * 0.09) { const n = 2 + Math.floor(Math.random() * 3), sm = Math.random() < 0.5 ? 1 : -1, y = V.yh * (0.2 + Math.random() * 0.45), s = (5 + Math.random() * 6) * V.m; for (let i = 0; i < n; i++) ptaci.push({ x: (sm > 0 ? -30 : V.w + 30) - sm * i * (26 + Math.random() * 16) * V.m, y: y + (Math.random() - 0.5) * 26 * V.m, s: s * (0.85 + Math.random() * 0.3), sm, f: Math.random() * 7, v: 24 + Math.random() * 7 }); if (Z.naPtaky) Z.naPtaky(); }
  for (let i = ptaci.length - 1; i >= 0; i--) { const p = ptaci[i]; p.x += p.sm * p.v * dt * V.m; const mava = Math.sin(t * 0.45 + p.f) > 0.1; p.k = (p.k || 0) + dt * (mava ? 6.5 : 0.6); if (p.x < -80 || p.x > V.w + 80) { ptaci.splice(i, 1); continue; } const y = p.y + Math.sin(t * 0.8 + p.f) * 7 * V.m; kridla(p.x, y, p.s, p.k + p.f, B('#f4f6f7')); ctx.fillStyle = B('#e6ebee'); ctx.beginPath(); ctx.ellipse(p.x, y + p.s * 0.03, p.s * 0.2, p.s * 0.11, 0, 0, TAU); ctx.fill(); }
}
function plachetnice(t) {
  const m = V.m, x = ((t * 1.7 + V.w * 0.6 + 60) % (V.w + 160)) - 60, y = V.yh + 5 * m + Math.sin(t * 0.7) * 0.7, c = ctx; c.save(); c.translate(x, y); c.scale(m * 0.9, m * 0.9); c.rotate(Math.sin(t * 0.6) * 0.03); c.globalAlpha = 0.92; c.fillStyle = B('#6b4a34'); c.beginPath(); c.moveTo(-13, -2); c.lineTo(14, -2); c.lineTo(9, 3); c.lineTo(-10, 3); c.fill(); c.fillStyle = B('#fff6e6'); c.beginPath(); c.moveTo(0, -32); c.quadraticCurveTo(11, -14, 12, -4); c.lineTo(0, -4); c.fill(); c.fillStyle = B('#e2d5c0'); c.beginPath(); c.moveTo(-1.5, -28); c.quadraticCurveTo(-7, -14, -11, -4); c.lineTo(-1.5, -4); c.fill(); c.globalAlpha = 0.2; c.fillStyle = B('#fff6e6'); c.fillRect(-6, 4, 13, 7); if (S.tma > 0.4) { c.globalAlpha = 1; c.fillStyle = '#ffdc98'; c.fillRect(-1, -34, 2, 2); } c.restore();
}
function dest(t) {
  if (S.mokro < 0.05) return; const c = ctx, n = Math.round(V.w / 7 * S.mokro); c.strokeStyle = `rgba(215,230,245,${0.2 + 0.2 * S.jas})`; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < n; i++) { const x = (i * 71.3 + t * 60) % (V.w + 20), H = V.y0 - (i % 7) * (V.y0 - V.yh) / 7, y = (i * 37.1 + t * (430 + i % 5 * 40)) % H, d = 8 + i % 5 * 2.4; c.moveTo(x, y); c.lineTo(x - 2.2, Math.min(H, y + d)); } c.stroke();
  c.strokeStyle = `rgba(235,245,255,${0.34 * S.mokro})`; c.beginPath(); for (let i = 0; i < 26; i++) { const T = t * 1.8 + i * 0.37, k = Math.floor(T), u = T - k, z = TS[(k * 31 + i * 57) & 65535], y = mix(V.yh + 6, V.y0 + 1, z), x = TS[(k * 17 + i * 91) & 65535] * V.w, r = (1 + u * 9 * z) * V.m; c.moveTo(x + r, y); c.ellipse(x, y, r, r * 0.26, 0, 0, TAU); } c.stroke();
}
/* ================= VLASEC A NÁVNADA ================= */
function kresliNavnadu(x, y, n, t) {
  const c = ctx, m = V.m; c.save(); c.translate(x, y); c.scale(m, m); c.lineCap = 'round'; c.strokeStyle = '#d8dee2'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -3); c.lineTo(0, 6); c.arc(-3, 6, 3, 0, Math.PI); c.stroke();
  if (n === 'cerv') { c.strokeStyle = '#d97f7f'; c.lineWidth = 3; c.beginPath(); c.moveTo(1, 1); for (let i = 0; i <= 8; i++) c.lineTo(Math.sin(i * 0.9 + t * 4) * 3 - 1, 2 + i * 1.7); c.stroke(); c.strokeStyle = '#f6b2ac'; c.lineWidth = 1; c.stroke(); }
  else if (n === 'kreveta') { c.strokeStyle = '#ef8a64'; c.lineWidth = 5; c.beginPath(); c.arc(-1, 7, 5, -1.9, 1.7); c.stroke(); c.strokeStyle = '#ffd0b0'; c.lineWidth = 1; for (let i = 0; i < 4; i++) { const a = -1.4 + i * 0.75; c.beginPath(); c.moveTo(-1 + Math.cos(a) * 3, 7 + Math.sin(a) * 3); c.lineTo(-1 + Math.cos(a) * 7.4, 7 + Math.sin(a) * 7.4); c.stroke(); } c.beginPath(); c.moveTo(-3, 2); c.quadraticCurveTo(-10, -2, -12, 3 + Math.sin(t * 3)); c.stroke(); }
  else if (n === 'rybka') { const z = tvor('sardinka', 26 * m); c.scale(1 / m, 1 / m); K.plav(c, z.b, 'sardinka', -2 * m, 6 * m, 26 * m, 1, -0.2, t * 11, 1, 5); }
  else if (n === 'trpytka') { c.rotate(Math.sin(t * 2.6) * 0.4); const g = c.createLinearGradient(-3, 0, 4, 0), j = 0.5 + 0.5 * Math.sin(t * 5); g.addColorStop(0, '#f8f4d8'); g.addColorStop(j * 0.8 + 0.1, '#ffffff'); g.addColorStop(1, '#b8993c'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 8, 3.2, 8, 0, 0, TAU); c.fill(); c.fillStyle = '#d8443a'; c.beginPath(); c.arc(0, 16, 1.9, 0, TAU); c.fill(); }
  c.restore();
}
function splavek(x, y, nak) { const c = ctx, m = V.m; c.save(); c.translate(x, y); c.rotate(nak || 0); c.scale(m, m); c.strokeStyle = B('#f4e6a8', 0.5); c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, -8); c.lineTo(0, -15); c.stroke(); c.fillStyle = B('#fdfaf0', 0.5); c.beginPath(); c.ellipse(0, -1, 4.6, 7, 0, 0, TAU); c.fill(); c.fillStyle = B('#e5392f', 0.6); c.beginPath(); c.ellipse(0, -1, 4.6, 7, 0, Math.PI, 0); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(-2.6, -5.6, 1.4, 4); c.restore(); }
function vlasecNad(st, t) {
  const h = st.hacek, c = ctx, m = V.m, tx = spicka.x, ty = spicka.y; c.lineWidth = 1; c.strokeStyle = S.tma > 0.5 ? 'rgba(225,230,250,.62)' : 'rgba(255,255,255,.82)';
  if (st.naHacku) return; if (!h || h.stav === 'klid') { c.beginPath(); c.moveTo(tx, ty); const kx = tx + Math.sin(t * 1.2) * 3 * m; c.quadraticCurveTo(tx, ty + 14 * m, kx, ty + 30 * m); c.stroke(); splavek(kx, ty + 38 * m); return; }
  if (h.stav === 'leti') { if (h.t < 0) { const zx = tx - 12 * m, zy = ty + 24 * m; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx - 9 * m, ty + 8 * m, zx, zy); c.stroke(); splavek(zx, zy, 0.7); return; } const p = Math.min(1, h.t / 0.55), X = sx(h.x), cx = mix(tx, X, p), cy = mix(ty, hladina(X, t), p) - Math.sin(p * Math.PI) * 64 * m; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(mix(tx, cx, 0.5), Math.min(ty, cy) - 18 * m * Math.sin(p * Math.PI), cx, cy); c.stroke(); splavek(cx, cy, 0.9 - p); return; }
  const bx = sx(h.x), hl = hladina(bx, t);
  if (h.stav === 'boj') { const T = h.boj.T; c.strokeStyle = `rgba(255,${Math.round(255 - T * 150)},${Math.round(255 - T * 190)},.95)`; c.lineWidth = 1.2; const hx = bx, hy = sy(h.y) - (h.jePredmet ? 6 * m : 0), k = omez((V.y0 - ty) / (hy - ty || 1), 0, 1), px = mix(tx, hx, k); c.beginPath(); c.moveTo(tx, ty); c.lineTo(px, V.y0); c.stroke(); c.globalAlpha = 0.55; c.beginPath(); c.moveTo(px, V.y0); c.lineTo(hx, hy); c.stroke(); c.globalAlpha = 1; if (Math.floor(t * 5) !== Math.floor((t - 0.017) * 5)) kruh(px, 0.35 + T * 0.6, t); return; }
  let by = hl + 1 * m, nak = Math.sin(t * 1.3) * 0.08; if (h.stav === 'okusuje') { by += h.cuk * 6 * m; nak += h.cuk * 0.3; } if (h.stav === 'zabira' || h.stav === 'predmet') { by += (13 + Math.sin(t * 24) * 2.5) * m; nak = 0.35; }
  const pr = h.stav === 'zabira' || h.stav === 'predmet' ? 0 : (h.stav === 'klesa' ? 6 : 24); c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(mix(tx, bx, 0.62), mix(ty, by, 0.5) + pr * m, bx, by - 13 * m); c.stroke(); splavek(bx, by, nak);
}
function vlasecPod(st, t) {
  const h = st.hacek; if (!h || h.stav === 'klid' || h.stav === 'leti' || h.stav === 'boj') return; const c = ctx, bx = sx(h.x), hy = sy(h.y), hx = bx + Math.sin(t * 0.8) * 2.5 * V.m; c.strokeStyle = 'rgba(235,248,255,.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(bx, V.y0 + 6); c.quadraticCurveTo(bx + 2, (V.y0 + hy) / 2, hx, hy); c.stroke(); kresliNavnadu(hx, hy, h.navnada, t);
}
function kresliBoj(st, t) {
  const h = st.hacek, x = sx(h.x), y = sy(h.y); if (h.jePredmet) { kresliPredmet(ctx, h.druh.id, x, y, 1.15 * V.m, Math.sin(t * 2) * 0.2); return; }
  const id = h.druh.id, w = DELKA[id] * V.m * h.vel, z = tvor(id, DELKA[id] * V.m), utika = (h.boj.tahNyni || 0) > 0.42 && !st.drzim; h.sm = h.sm === undefined ? -1 : h.sm + ((utika ? 1 : -1) - h.sm) * 0.09; const s = Math.abs(h.sm) < 0.14 ? 0.14 * (utika ? 1 : -1) : h.sm, nahoru = 0.32 + 0.12 * Math.sin(t * 6);
  ctx.save(); const b = K.D[id].box, m = w / (b[2] - b[0]), nx = b[2] * m * 0.96; ctx.translate(x, y); K.plav(ctx, z.b, id, s < 0 ? nx * -s : -nx * s, 0, w, s, (s < 0 ? 1 : 0.6) * nahoru * (s < 0 ? 1 : 1), t * (10 + h.boj.T * 8), 1.5, 13); ctx.restore(); if (Math.random() < 0.14) bubliny(x, y, 1, 10);
}
/* úlovek na vlasci: malý visí nad hladinou, velký leží u hladiny */
function kresliUlovek(st, t) {
  const n = st.naHacku, m = V.m; if (!n) return; const u = Math.min(1, (t - n.t0) / 0.6), k = 1 - Math.pow(1 - u, 3), c = ctx, X0 = sx(n.x), Y0 = V.y0, kyv = Math.sin(t * 2.1 + 1) * (0.1 + 0.3 * Math.exp(-(t - n.t0) * 0.9));
  c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.1;
  if (n.predmet) { const x = mix(X0, spicka.x, k), y = mix(Y0, spicka.y + 34 * m, k); c.beginPath(); c.moveTo(spicka.x, spicka.y); c.lineTo(x, y); c.stroke(); kresliPredmet(c, n.predmet, x, y + 12 * m, 1.25 * m, kyv); return; }
  const id = n.d.id, w = DELKA[id] * m * n.vel, z = nadTvor(id, w), b = K.D[id].box, s = w / (b[2] - b[0]);
  if (n.visi) { const x = mix(X0, spicka.x, k), y = mix(Y0, spicka.y + 16 * m, k); c.beginPath(); c.moveTo(spicka.x, spicka.y); c.lineTo(x, y); c.stroke(); c.save(); c.translate(x, y); c.rotate(kyv); if (K.D[id].stoji) c.drawImage(z, b[0] * s, 0, w, (b[3] - b[1]) * s); else { c.rotate(-Math.PI / 2); K.plav(c, z, id, -b[2] * s, 0, w, 1, 0, t * (4 + 5 * Math.exp(-(t - n.t0) * 0.7)), 1.2, 10); } c.restore(); if (Math.random() < 0.05 && t - n.t0 < 6) strik.push({ x, y: y + w * 0.8, vx: 0, vy: 10, r: 1.1 }); }
  else { const x = Math.max(w * 0.34, Math.min(V.w - w * 0.45, spicka.x + w * 0.42)), y = hladina(x, t) + 7 * m, z2 = tvor(id, DELKA[id] * m); c.beginPath(); c.moveTo(spicka.x, spicka.y); c.lineTo(x - b[2] * s * 0.94, y - 2); c.stroke(); K.plav(c, z2.b, id, x, y, w, -1, Math.sin(t * 1.4) * 0.05, t * 4, 0.8, 13); if (Math.random() < 0.05) splouch(x + (Math.random() - 0.3) * w * 0.7, 0.5, t); }
}
function kresliPredmet(c, id, x, y, m, uhel) {
  c.save(); c.translate(x, y); c.rotate(uhel || 0); c.scale(m, m); c.lineJoin = c.lineCap = 'round';
  if (id === 'bota') { c.fillStyle = '#6b4a30'; c.beginPath(); c.moveTo(-9, -14); c.lineTo(5, -14); c.lineTo(6, 2); c.quadraticCurveTo(18, 3, 19, 12); c.lineTo(-10, 12); c.closePath(); c.fill(); c.fillStyle = '#33241a'; c.fillRect(-11, 11, 31, 4); c.strokeStyle = '#d9c391'; c.lineWidth = 1.4; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(0, -9 + i * 5); c.lineTo(6, -8 + i * 5); c.stroke(); } c.fillStyle = '#5d8a4a'; c.beginPath(); c.ellipse(-4, -13, 7, 2.6, 0.2, 0, TAU); c.fill(); }
  else if (id === 'lahev') { c.fillStyle = 'rgba(110,190,150,.75)'; c.beginPath(); c.moveTo(-3, -18); c.lineTo(3, -18); c.lineTo(3, -9); c.quadraticCurveTo(9, -6, 9, 0); c.lineTo(9, 15); c.lineTo(-9, 15); c.lineTo(-9, 0); c.quadraticCurveTo(-9, -6, -3, -9); c.closePath(); c.fill(); c.fillStyle = '#f3e6c0'; c.fillRect(-4.6, -4, 9.2, 15); c.strokeStyle = '#8a6a3a'; c.lineWidth = 0.9; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-3, -1 + i * 3); c.lineTo(3, -1 + i * 3); c.stroke(); } c.fillStyle = '#a8743c'; c.fillRect(-3, -22, 6, 5); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(-7, -2, 2, 13); }
  else if (id === 'mince') { for (const [a, b] of [[-7, 6], [7, 7], [0, -2], [1, 10]]) { c.fillStyle = '#a87a1c'; c.beginPath(); c.ellipse(a, b + 1.4, 7.6, 6, 0, 0, TAU); c.fill(); c.fillStyle = '#f2c94c'; c.beginPath(); c.ellipse(a, b, 7.6, 6, 0, 0, TAU); c.fill(); c.strokeStyle = '#b98a24'; c.lineWidth = 1; c.beginPath(); c.ellipse(a, b, 4.8, 3.7, 0, 0, TAU); c.stroke(); } }
  else { c.fillStyle = '#6b4322'; c.fillRect(-19, -3, 38, 19); c.fillStyle = '#8a5a30'; c.beginPath(); c.moveTo(-19, -3); c.quadraticCurveTo(-18, -17, 0, -17); c.quadraticCurveTo(18, -17, 19, -3); c.fill(); c.fillStyle = '#e0b64a'; c.fillRect(-20, -5, 40, 3.4); c.fillRect(-13, -15, 3.4, 31); c.fillRect(9.6, -15, 3.4, 31); c.fillRect(-3.6, -7, 7.2, 8.6); c.fillStyle = '#3a2412'; c.fillRect(-1, -4, 2, 3.6); c.fillStyle = '#e58aa8'; for (const [a, b] of [[-17, 14], [-14, 10], [16, 13], [15, -8]]) { c.beginPath(); c.arc(a, b, 3.2, 0, TAU); c.fill(); } }
  c.restore();
}
function hloubkomer(st) {
  const c = ctx, H = V.hloubka, W = V.w; c.font = '11px system-ui,sans-serif'; c.textAlign = 'right'; const h = st.hacek, hy = h && h.y !== undefined && h.stav !== 'klid' && h.stav !== 'leti' ? sy(h.y) : -99; const krok = H <= 6 ? 1 : H <= 16 ? 2 : 5; for (let d = krok; d < H; d += krok) { c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(W - 8, sy(d), 6, 1); if (d % (krok * (V.h < 380 ? 2 : 1)) === 0 && Math.abs(hy - sy(d)) > 15) { c.fillStyle = 'rgba(0,20,40,.35)'; c.fillText(d + ' m', W - 11, sy(d) + 5); c.fillStyle = 'rgba(255,255,255,.72)'; c.fillText(d + ' m', W - 12, sy(d) + 4); } }
  if (hy >= 0) { const y = hy; c.fillStyle = '#ffd54a'; c.beginPath(); c.moveTo(W - 1, y); c.lineTo(W - 10, y - 5); c.lineTo(W - 10, y + 5); c.fill(); c.font = '600 12px system-ui,sans-serif'; const s = h.y.toFixed(1).replace('.', ',') + ' m'; c.fillStyle = 'rgba(0,20,40,.62)'; const sw = c.measureText(s).width; c.fillRect(W - 21 - sw, y - 9, sw + 8, 18); c.fillStyle = '#ffd54a'; c.fillText(s, W - 17, y + 4); } c.textAlign = 'start';
}

/* ================= SNÍMEK ================= */
let kSvetlu = 0, rozpracovano = 0;
function svetlo(cas, mokro, hned) {
  const zmena = Math.abs(cas - S.cas) > 1.6 || Math.abs(mokro - S.mokro) > 0.035; if (!hned && !zmena) return; spoctiSvetlo(cas, mokro); rozpracovano = 3; if (hned) while (rozpracovano) dokresli();
}
function dokresli() { if (rozpracovano === 3) kresliNebe(); else if (rozpracovano === 2) kresliObzor(); else if (rozpracovano === 1) { slozVodu(); if (molA) K.osvetli(molA, molC, S.amb.map((v, i) => Math.min(1, v + S.tma * [0.2, 0.12, 0.03][i]))); } rozpracovano--; }
const Z = {
  V, S, DELKA, SETKANI, hladina, sx, sy, splouch, bubliny, kruh, poplach, naPtaky: null, POMALU,
  init(platnoHry, zpet) { cv = platnoHry; ctx = cv.getContext('2d', { alpha: false }) || cv.getContext('2d'); if (zpet.setkani) naSetkani = zpet.setkani; if (zpet.videno) zpet.videno.forEach(i => { videno[i] = true; }); if (zpet.ptaci) Z.naPtaky = zpet.ptaci; vyrobKaustiku(); vyrobMraky(); vyrobTrpyt(); },
  /* nová velikost nebo místo: předkreslí všechno neměnné */
  postav(o) {
    Object.assign(V, o); V.q = Math.min(V.dpr, 2); if (V.w * V.q > 2600) V.q = Math.max(1, 2600 / V.w); cv.width = Math.round(V.w * V.dpr); cv.height = Math.round(V.h * V.dpr);
    V.y0 = V.h * 0.3; V.yh = V.y0 - omez(V.h * 0.078, 22, 74); V.kx = V.w / V.sirka; V.ky = (V.h - V.y0 - 6) / V.hloubka; V.m = omez(Math.min(V.w / 860, V.h / 600), 0.56, 1.9); V.list = null; V.lampaLod = [-59, -46];
    nebeC = platno(V.w * V.q, V.y0 * V.q); obzorC = platno(V.w * V.q, (V.y0 + 20 - V.yh + 70 * V.m) * V.q); tvory.clear(); nadC.clear(); kruhy = []; strik = []; bubl = []; ud = null;
    vyrobHvezdy(); rozlozMraky(); vyrobDno(); vyrobMasku(); vyrobMolo(); vyrobHejna(); S.cas = -999;
  },
  cas: 0, setkani(id, podil) { if (!SETKANI[id]) return; zacniSetkani(id, Z.cas); ud.t0 -= (podil || 0) * ud.d; }, odloz(s) { dalsiUd = Z.cas + s; }, get udalost() { return ud && ud.id; }, get spicka() { return spicka; }, spickaNad: () => (V.misto === 'molo' ? 124 : 106) * V.m, zapomen() { videno = {}; },
  kresli(st, dt, t0) {
    const t = Z.cas = POMALU ? t0 * 0.45 : t0, c = ctx, W = V.w, m = V.m; svetlo(st.cas, st.mokro, Math.abs(st.cas - S.cas) > 25); if (rozpracovano) dokresli();
    c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.drawImage(nebeC, 0, 0, W, V.y0); if (S.tma > 0.5 && S.mokro < 0.5) { c.fillStyle = '#fff'; for (const h of tres) { c.globalAlpha = (S.tma - 0.5) * (0.6 + 0.9 * Math.sin(t * 1.7 + h.f)) > 0 ? omez((S.tma - 0.5) * (0.6 + 0.9 * Math.sin(t * 1.7 + h.f)), 0, 1) : 0; c.beginPath(); c.arc(h.x, h.y, h.r, 0, TAU); c.fill(); } c.globalAlpha = 1; }
    for (const q of mraky) { q.x += q.v * dt * m * (POMALU ? 0.4 : 1); const w = 340 * q.m; if (q.x > W + 10) q.x = -w; c.globalAlpha = 0.94 - 0.42 * S.tma * (1 - S.mokro); c.drawImage(mrak(q.s), q.x, q.y - 60 * q.m, w, 130 * q.m); } c.globalAlpha = 1;
    c.drawImage(obzorC, 0, V.yh - 70 * m, W, V.y0 + 20 - V.yh + 70 * m); plachetnice(t); mesicniCesta(t); setkani(t, dt, 'obzor', st); kresliPtaky(t, dt);
    svetlaPodVodou(t); kresliHladinu(t);
    setkani(t, dt, 'zadni', st); kresliHejna(t, dt); plankton(t, dt, st);
    let i = 0; const hrana = p => V.misto !== 'hlubina' && p.y > ydno(p.x) + 26 * m; for (; i < porosty.length; i++) if (!hrana(porosty[i])) kresliPorost(porosty[i], t);
    setkani(t, dt, 'dno', st); for (const f of st.ryby) kresliRybu(f, st, t); vlasecPod(st, t); if (st.hacek && st.hacek.stav === 'boj') kresliBoj(st, t);
    for (const p of porosty) if (hrana(p)) kresliPorost(p, t);
    if (S.tma > 0.6) svetelnaStopa(st, t);
    castice(dt, t); kresliHranu(t);
    st.lodka = V.misto !== 'molo' || !!st.cestovani; const p = pozice(st, t); setkani(t, dt, 'nad', st);
    if (molC && molC.width > 1) { c.drawImage(molC, 0, 0, molC.width / V.q, molC.height / V.q); zvonky(t); } kresliPostavu(p, st, t); if (p.lod) vlnkaPredLodi(p, t); palma(t); lucerny(p, t, st); vlasecNad(st, t); kresliUlovek(st, t); dest(t);
    if (!st.cestovani) hloubkomer(st);
    if (st.cestovani) { const k = st.cestovani.t, a = k < 1.6 ? hladke(0.7, 1.5, k) : 1 - hladke(1.7, 2.4, k); c.fillStyle = css(smes(S.voda[2], [2, 10, 22], 0.4), a); c.fillRect(0, 0, W, V.h); }
  },
};
function vlnkaPredLodi(p, t) { const c = ctx, m = V.m; const g = c.createLinearGradient(0, V.y0 - 3 * m, 0, V.y0 + 17 * m); g.addColorStop(0, css(S.voda[0], 0.78)); g.addColorStop(1, css(S.voda[0], 0)); c.fillStyle = g; c.beginPath(); c.moveTo(p.x - 84 * m, V.y0 + 17 * m); for (let x = -84; x <= 74; x += 8) c.lineTo(p.x + x * m, hladina(p.x + x * m, t) + 1); c.lineTo(p.x + 74 * m, V.y0 + 17 * m); c.fill(); c.strokeStyle = css(smes(S.nebe[2], [255, 255, 255], 0.6), 0.5); c.lineWidth = 1.3 * m; c.beginPath(); for (let x = -84; x <= 74; x += 8) c.lineTo(p.x + x * m, hladina(p.x + x * m, t) + 1); c.stroke(); }
function zvonky(t) { const [x, y] = V.zvonky, c = ctx, m = V.m, f = S.mokro > 0.4 ? 2 : 1; c.strokeStyle = B('#8a6a3a', 0.3); c.lineWidth = 1 * m; const A = [x, y - 10 * m], C = [V.lampa[0], V.lampa[1] - 8 * m]; c.beginPath(); for (let i = 0; i <= 16; i++) { const u = i / 16; c.lineTo(mix(A[0], C[0], u), mix(A[1], C[1], u) + Math.sin(u * Math.PI) * 13 * m); } c.stroke(); if (S.tma <= 0.12) { c.fillStyle = B('#e8dcc0'); for (let i = 1; i < 8; i++) { const u = i / 8; c.beginPath(); c.arc(mix(A[0], C[0], u), mix(A[1], C[1], u) + Math.sin(u * Math.PI) * 13 * m + 2 * m, 1.6 * m, 0, TAU); c.fill(); } }
  const X = x - 9 * m; c.fillStyle = B('#a87c4a', 0.4); c.fillRect(X - 5 * m, y, 10 * m, 2 * m); for (let i = 0; i < 4; i++) { const xx = X + (i * 3 - 4.5) * m, k = Math.sin(t * 1.3 * f + i * 1.1) * 1.6 * f * m, d = (12 + (i % 2) * 4) * m; c.strokeStyle = B('#d5dde0', 0.5); c.lineWidth = 1.7 * m; c.beginPath(); c.moveTo(xx + k * 0.3, y + 5 * m); c.lineTo(xx + k, y + 5 * m + d); c.stroke(); } }
/* světélkující voda kolem všeho, co se v noci hýbe */
let stopa = [];
function svetelnaStopa(st, t) {
  const h = st.hacek; if (Math.random() < 0.3) { for (const f of st.ryby) if (Math.random() < 0.22) stopa.push({ x: sx(f.x) - Math.sign(f.vx || 1) * DELKA[f.d.id] * 0.3 * V.m, y: sy(f.y) + (Math.random() - 0.5) * 9 * V.m, t, r: 0.7 + Math.random() }); if (h && (h.stav === 'klesa' || h.stav === 'boj')) for (let i = 0; i < 3; i++) stopa.push({ x: sx(h.x) + (Math.random() - 0.5) * 24 * V.m, y: sy(h.y) + (Math.random() - 0.5) * 18 * V.m, t, r: 1 + Math.random() }); }
  if (stopa.length > 90) stopa.splice(0, stopa.length - 90); ctx.globalCompositeOperation = 'lighter'; for (let i = stopa.length - 1; i >= 0; i--) { const s = stopa[i], u = (t - s.t) / 1.9; if (u > 1 || u < 0) { stopa.splice(i, 1); continue; } ctx.fillStyle = `rgba(90,245,225,${(1 - u) * 0.62 * S.tma})`; ctx.beginPath(); ctx.arc(s.x, s.y + u * 6, s.r * V.m, 0, TAU); ctx.fill(); } ctx.globalCompositeOperation = 'source-over';
}
window.RYBAR_SCENA = Z;
})();
