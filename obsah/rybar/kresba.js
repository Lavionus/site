/* ============================================================
   rybar/kresba.js – kreslené postavy hry Tropický rybář (RYBAR_KRESBA).
   Každý druh je funkce, která kreslí vpravo hledící postavu do plátna v pevných
   jednotkách (délka ryby ≈ 200). Hra si z nich dělá předkreslené obrázky:

   K.obrazek(id, šířka v bodech)  – plátno s barevnou kresbou (uložené v paměti)
   K.osvetli(z, do, [r,g,b])      – kresba vynásobená světlem (průhlednost zůstává)
   K.obarvi(z, do, barva)         – silueta jedinou barvou
   K.plav(ctx, plátno, id, …)     – kresba rozvlněná po proužcích, jako když plave
   ============================================================ */
(function () {
'use strict';
const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const omez = (v, a, b) => v < a ? a : v > b ? b : v;
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const css = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a === undefined ? 1 : a})`;
const smes = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
function nahoda(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function platno(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

/* hladká křivka body (Catmull–Rom → Bézier) */
function krivka(p, b, zacni) {
  if (zacni !== false) p.moveTo(b[0][0], b[0][1]); else p.lineTo(b[0][0], b[0][1]);
  for (let i = 0; i < b.length - 1; i++) {
    const p0 = b[i - 1] || b[i], p1 = b[i], p2 = b[i + 1], p3 = b[i + 2] || p2;
    p.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
}
/* obrys těla z profilu [[x, nahoře, dole], …] od nosu k ocasu */
function obrys(prof) {
  const p = new Path2D();
  krivka(p, prof.map(q => [q[0], q[1]]));
  krivka(p, prof.slice().reverse().map(q => [q[0], q[2]]), false);
  p.closePath(); return p;
}
/* ploutev: základna a→b, vnější obrys; paprsky od základny k obrysu */
function ploutev(c, a, b, ven, barva, okraj, o = {}) {
  const p = new Path2D(); p.moveTo(a[0], a[1]);
  if (o.ostre) ven.forEach(q => p.lineTo(q[0], q[1])); else krivka(p, [a, ...ven, b], false);
  p.lineTo(b[0], b[1]); p.closePath();
  const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, k = ven.reduce((m, q) => Math.hypot(q[0] - cx, q[1] - cy) > Math.hypot(m[0] - cx, m[1] - cy) ? q : m, ven[0]);
  const g = c.createLinearGradient(cx, cy, k[0], k[1]); g.addColorStop(0, barva); g.addColorStop(1, okraj || barva);
  c.save(); c.globalAlpha *= o.alfa || 0.94; c.fillStyle = g; c.fill(p); c.clip(p);
  c.strokeStyle = o.paprsek || 'rgba(0,0,0,.2)'; c.lineWidth = o.sila || 0.9; c.beginPath();
  const n = o.n || 11, lom = [a, ...ven, b];
  for (let i = 0; i <= n; i++) {
    const t = i / n, bx = mix(a[0], b[0], t), by = mix(a[1], b[1], t), u = t * (lom.length - 1), j = Math.min(lom.length - 2, Math.floor(u)), f = u - j;
    const ex = mix(lom[j][0], lom[j + 1][0], f), ey = mix(lom[j][1], lom[j + 1][1], f);
    c.moveTo(bx, by); c.lineTo(bx + (ex - bx) * 1.25, by + (ey - by) * 1.25);
  }
  c.stroke(); c.restore();
  c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 0.8; c.stroke(p);
}
function oko(c, x, y, r, duhovka) {
  c.fillStyle = 'rgba(10,16,22,.45)'; c.beginPath(); c.arc(x, y, r * 1.22, 0, TAU); c.fill();
  c.fillStyle = duhovka || '#e8d9a0'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.fillStyle = '#0a0d12'; c.beginPath(); c.arc(x + r * 0.08, y, r * 0.62, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,.92)'; c.beginPath(); c.arc(x + r * 0.28, y - r * 0.32, r * 0.24, 0, TAU); c.fill();
}
/* tělo: svislý přechod barev, šupiny, vzor, stín na břiše a lesk na hřbetě */
function telo(c, prof, barvy, o = {}) {
  const z = prof[prof.length - 1]; if (z[2] - z[1] > 6) prof = [...prof, [z[0] - (z[2] - z[1]) * 0.3, z[1] * 0.55, z[2] * 0.55]];   // zaoblený kořen ocasu
  const p = obrys(prof), y0 = Math.min(...prof.map(q => q[1])), y1 = Math.max(...prof.map(q => q[2])), x0 = Math.min(...prof.map(q => q[0])), x1 = Math.max(...prof.map(q => q[0]));
  c.save(); const g = c.createLinearGradient(0, y0, 0, y1); barvy.forEach(b => g.addColorStop(b[0], b[1])); c.fillStyle = g; c.fill(p); c.clip(p);
  if (o.supiny) {
    const s = o.supiny; c.lineWidth = s * 0.13;
    for (let i = 0, x = x0; x < x1 - (o.hlava || 34); x += s * 0.86, i++) for (let y = y0 + (i % 2) * s / 2; y < y1; y += s) {
      c.strokeStyle = 'rgba(0,0,0,.17)'; c.beginPath(); c.arc(x + s * 0.4, y, s * 0.55, 1.75, TAU - 1.75); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.arc(x + s * 0.52, y, s * 0.55, 1.95, TAU - 1.95); c.stroke();
    }
  }
  if (o.vzor) o.vzor(c, x0, x1, y0, y1);
  const s = c.createLinearGradient(0, y0, 0, y1);
  s.addColorStop(0, 'rgba(0,0,0,.22)'); s.addColorStop(0.13, 'rgba(255,255,255,.2)'); s.addColorStop(0.3, 'rgba(255,255,255,.07)'); s.addColorStop(0.62, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,10,30,.3)');
  c.fillStyle = s; c.fillRect(x0 - 5, y0 - 5, x1 - x0 + 10, y1 - y0 + 10);
  if (o.zabra) {   // žaberní víčko
    const [zx, zy, zr] = o.zabra; c.strokeStyle = 'rgba(0,0,0,.32)'; c.lineWidth = 1.8; c.beginPath(); c.arc(zx, zy, zr, Math.PI * 0.68, Math.PI * 1.34); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.2; c.beginPath(); c.arc(zx - 2, zy, zr, Math.PI * 0.7, Math.PI * 1.32); c.stroke();
  }
  if (o.usta) { const [a, b, k] = o.usta; c.strokeStyle = 'rgba(20,10,10,.6)'; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(k ? k[0] : (a[0] + b[0]) / 2, k ? k[1] : (a[1] + b[1]) / 2 + 2, b[0], b[1]); c.stroke(); }
  if (o.cara) { c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 1; c.beginPath(); krivka(c, o.cara); c.stroke(); }
  c.restore(); c.strokeStyle = 'rgba(5,15,25,.4)'; c.lineWidth = 1; c.stroke(p);
  return p;
}
const tecky = (c, r, n, x0, x1, y0, y1, a, b, barva) => { c.fillStyle = barva; for (let i = 0; i < n; i++) { c.beginPath(); c.arc(mix(x0, x1, r()), mix(y0, y1, r()), mix(a, b, r()), 0, TAU); c.fill(); } };

/* ================= RYBY ================= */
const D = {};   // id → {box: [x0, y0, x1, y1], k: kreslení, vlna: síla vlnění, svisle: mává nahoru a dolů}

D.sardinka = { box: [-122, -34, 104, 36], k(c) {
  ploutev(c, [-84, -4], [-84, 5], [[-104, -20], [-118, -27], [-104, 0], [-118, 28], [-104, 20]], '#7f97a6', '#4d6476');
  ploutev(c, [12, -20], [-10, -20], [[4, -31], [-10, -27]], '#8fa7b3', '#6c8694', { n: 7 });
  ploutev(c, [-46, 14], [-70, 9], [[-56, 20], [-68, 14]], '#a9bcc6', '#8ba2ae', { n: 6 });
  telo(c, [[100, -1, 2], [84, -11, 9], [58, -18, 17], [20, -21, 21], [-20, -18, 19], [-56, -10, 12], [-84, -5, 6], [-90, -5, 6]],
    [[0, '#1f5570'], [0.22, '#3f87a0'], [0.4, '#a8c4cf'], [0.6, '#eef4f5'], [1, '#c9d6db']], { supiny: 7, zabra: [66, 0, 17], usta: [[100, 1], [88, 5]],
      vzor(c) { c.fillStyle = 'rgba(15,45,65,.6)'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(50 - i * 14, -5 + i * 0.35, 2.1, 0, TAU); c.fill(); } c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-90, 1, 150, 3); } });
  ploutev(c, [50, 13], [42, 15], [[40, 24], [30, 22]], '#b9c9d0', '#8fa5b0', { n: 5 }); oko(c, 82, -2, 5.4, '#dfe6d8');
} };
D.prazma = { box: [-124, -64, 104, 60], k(c) {
  ploutev(c, [-84, -8], [-84, 8], [[-102, -28], [-120, -36], [-106, 0], [-120, 36], [-102, 26]], '#a8a184', '#6f6a52');
  ploutev(c, [44, -43], [-68, -18], [[30, -60], [4, -62], [-20, -55], [-46, -42], [-64, -30]], '#b8b08d', '#7d7860', { n: 20 });
  ploutev(c, [-16, 38], [-66, 16], [[-28, 50], [-46, 40], [-64, 24]], '#b8b08d', '#8a8468', { n: 10 });
  telo(c, [[98, 4, 10], [84, -16, 24], [58, -38, 40], [20, -48, 47], [-20, -40, 40], [-56, -20, 22], [-84, -9, 9], [-90, -9, 9]],
    [[0, '#6e7359'], [0.3, '#c4bf9c'], [0.6, '#efeadb'], [1, '#cfc9b0']], { supiny: 10, zabra: [60, 0, 27], usta: [[98, 8], [82, 13]], cara: [[48, -20], [0, -26], [-50, -8], [-88, 0]],
      vzor(c) { for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(70,70,45,.14)'; c.beginPath(); c.ellipse(38 - i * 20, -10, 5, 46, 0.05, 0, TAU); c.fill(); }
        c.strokeStyle = '#e8bd3f'; c.lineWidth = 5; c.beginPath(); c.moveTo(80, -20); c.quadraticCurveTo(72, -26, 64, -32); c.stroke(); c.fillStyle = 'rgba(50,45,30,.5)'; c.beginPath(); c.arc(40, -16, 6, 0, TAU); c.fill(); } });
  ploutev(c, [44, 10], [40, 20], [[14, 6], [4, 18], [20, 26]], '#d8cfa6', '#a89f78', { n: 8, alfa: 0.8 }); ploutev(c, [36, 40], [24, 42], [[18, 58], [10, 54]], '#cfc69e', '#9a9270', { n: 6 }); oko(c, 74, -8, 8, '#e2c76a');
} };
D.papousci = { box: [-124, -58, 104, 58], k(c) {
  ploutev(c, [-82, -14], [-82, 14], [[-100, -30], [-120, -34], [-112, 0], [-120, 34], [-100, 30]], '#1f9c93', '#f08ab0', { n: 13 });
  ploutev(c, [50, -36], [-72, -18], [[40, -50], [0, -53], [-40, -44], [-70, -32]], '#f08ab0', '#2bb6c6', { n: 24 });
  ploutev(c, [-8, 36], [-70, 18], [[-20, 48], [-50, 42], [-70, 30]], '#f08ab0', '#2bb6c6', { n: 14 });
  telo(c, [[99, -2, 8], [90, -18, 20], [66, -34, 32], [28, -41, 39], [-14, -38, 36], [-52, -25, 24], [-82, -15, 15], [-90, -15, 15]],
    [[0, '#127a86'], [0.28, '#22b0a4'], [0.6, '#5fd6b0'], [1, '#bfe88f']], { supiny: 14, zabra: [62, 0, 25],
      vzor(c) { c.strokeStyle = 'rgba(240,125,165,.75)'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(94, 11); c.quadraticCurveTo(78, 16, 62, 8); c.moveTo(92, -12); c.quadraticCurveTo(78, -10, 64, -14); c.moveTo(84, -24); c.quadraticCurveTo(74, -20, 60, -26); c.stroke();
        c.fillStyle = 'rgba(250,215,90,.35)'; c.beginPath(); c.ellipse(4, 6, 36, 11, 0, 0, TAU); c.fill(); } });
  c.fillStyle = '#e9f3ea'; c.strokeStyle = 'rgba(20,60,60,.6)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(90, -7); c.quadraticCurveTo(103, -4, 101, 4); c.lineTo(90, 4); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.moveTo(90, 5); c.lineTo(100, 5); c.quadraticCurveTo(98, 13, 88, 13); c.closePath(); c.fill(); c.stroke();
  ploutev(c, [42, -2], [38, 12], [[8, -14], [2, 2], [18, 14]], '#f7c65a', '#2bb6c6', { n: 9, alfa: 0.85 }); oko(c, 74, -10, 7, '#f2a24c');
} };
D.chnapal = { box: [-126, -60, 106, 56], k(c) {
  ploutev(c, [-84, -11], [-84, 11], [[-104, -30], [-122, -36], [-108, 0], [-122, 36], [-104, 28]], '#c8433b', '#8e2622');
  ploutev(c, [42, -40], [-66, -17], [[36, -56], [14, -57], [-8, -46], [-34, -48], [-62, -32]], '#d85a4e', '#96302a', { n: 20 });
  ploutev(c, [-20, 34], [-64, 16], [[-34, 50], [-46, 42], [-64, 24]], '#d85a4e', '#96302a', { n: 9 });
  telo(c, [[102, 6, 11], [84, -13, 23], [58, -34, 33], [26, -43, 39], [-14, -36, 34], [-54, -19, 20], [-84, -11, 11], [-92, -11, 11]],
    [[0, '#a02a26'], [0.3, '#d8534a'], [0.62, '#f09a88'], [1, '#fbe0d4']], { supiny: 11, zabra: [58, 0, 27], usta: [[101, 9], [78, 15], [90, 15]], cara: [[46, -22], [0, -24], [-50, -9], [-90, 0]],
      vzor(c) { c.strokeStyle = 'rgba(120,20,20,.16)'; c.lineWidth = 2; for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(40, -30 + i * 8); c.lineTo(-70, -16 + i * 5); c.stroke(); } } });
  ploutev(c, [42, 6], [38, 16], [[8, 4], [0, 14], [18, 24]], '#f0a08c', '#c05a4c', { n: 9, alfa: 0.85 }); ploutev(c, [34, 34], [20, 36], [[14, 53], [6, 48]], '#e88070', '#a83c34', { n: 6 }); oko(c, 73, -7, 7.4, '#e2322a');
} };
D.kanic = { box: [-122, -62, 106, 60], k(c) {
  ploutev(c, [-80, -17], [-80, 17], [[-100, -30], [-116, -20], [-119, 0], [-116, 20], [-100, 30]], '#7a5236', '#4c3020', { n: 13 });
  ploutev(c, [44, -40], [-70, -20], [[34, -55], [8, -56], [-14, -50], [-40, -54], [-66, -40]], '#8a5f40', '#543522', { n: 20 });
  ploutev(c, [-24, 36], [-66, 20], [[-34, 52], [-56, 46], [-68, 32]], '#8a5f40', '#543522', { n: 9 });
  telo(c, [[102, 8, 14], [86, -12, 28], [60, -32, 40], [24, -43, 44], [-18, -40, 39], [-54, -26, 26], [-80, -17, 17], [-90, -17, 17]],
    [[0, '#5b3a25'], [0.4, '#96683f'], [0.75, '#c39a6c'], [1, '#e4cda6']], { supiny: 8, zabra: [52, 2, 31], usta: [[102, 11], [72, 24], [88, 22]],
      vzor(c, x0, x1, y0, y1) { const r = nahoda(5); for (let i = 0; i < 5; i++) { c.fillStyle = 'rgba(55,32,18,.33)'; c.beginPath(); c.ellipse(52 - i * 30, -14, 9 + r() * 5, 40, 0.18, 0, TAU); c.fill(); } tecky(c, r, 90, x0, x1, y0, y1, 1.2, 3.4, 'rgba(245,222,180,.42)'); tecky(c, r, 50, x0, x1, y0, y1, 1.2, 3, 'rgba(60,30,15,.45)'); } });
  ploutev(c, [36, 6], [32, 24], [[10, 0], [0, 16], [14, 32]], '#a87a4e', '#684428', { n: 11, alfa: 0.92 }); ploutev(c, [40, 41], [26, 43], [[26, 58], [14, 54]], '#8a5f40', '#543522', { n: 6 }); oko(c, 74, -9, 7.6, '#e2a23a');
} };
D.barakuda = { box: [-128, -36, 128, 36], k(c) {
  ploutev(c, [-94, -7], [-94, 7], [[-110, -23], [-125, -30], [-111, 0], [-125, 30], [-110, 22]], '#6e7f8a', '#3b4a55');
  ploutev(c, [12, -15], [-8, -15], [[6, -30], [-6, -27]], '#8898a2', '#4c5b66', { n: 6 }); ploutev(c, [-48, -12], [-68, -10], [[-54, -28], [-68, -22]], '#8898a2', '#4c5b66', { n: 6 });
  ploutev(c, [-48, 13], [-68, 10], [[-56, 28], [-68, 21]], '#8898a2', '#4c5b66', { n: 6 });
  telo(c, [[124, 3, 7], [100, -5, 12], [70, -12, 15], [30, -16, 17], [-20, -16, 17], [-64, -11, 12], [-94, -7, 7], [-102, -7, 7]],
    [[0, '#38505f'], [0.3, '#7e97a4'], [0.55, '#e3ebee'], [1, '#bccace']], { supiny: 5, hlava: 60, zabra: [70, 1, 15], cara: [[58, -4], [0, -5], [-98, 0]],
      vzor(c) { c.fillStyle = 'rgba(30,50,62,.42)'; for (let i = 0; i < 15; i++) { c.beginPath(); c.ellipse(52 - i * 10.5, -10, 2.7, 9, 0.2, 0, TAU); c.fill(); } c.fillStyle = 'rgba(15,25,32,.75)'; [[-30, 9], [-52, 7], [-60, 3], [-12, 11]].forEach(q => { c.beginPath(); c.ellipse(q[0], q[1], 4, 2.6, 0, 0, TAU); c.fill(); }); } });
  c.fillStyle = '#c3d0d4'; c.beginPath(); c.moveTo(127, 9); c.lineTo(92, 14); c.lineTo(92, 9); c.closePath(); c.fill(); c.strokeStyle = 'rgba(10,20,28,.7)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(127, 7); c.lineTo(90, 7); c.stroke();
  c.fillStyle = '#fff'; for (let i = 0; i < 7; i++) { const x = 121 - i * 4.4; c.beginPath(); c.moveTo(x, 6); c.lineTo(x - 1.2, 10.5 - (i % 2) * 1.6); c.lineTo(x - 2.6, 6.4); c.fill(); }
  ploutev(c, [52, 6], [48, 11], [[30, 10], [26, 18]], '#a9b9c0', '#71848e', { n: 5 }); ploutev(c, [22, 15], [14, 16], [[8, 25], [2, 23]], '#a9b9c0', '#71848e', { n: 5 }); oko(c, 88, -1, 6.4, '#ead98c');
} };
D.makrela = { box: [-124, -34, 104, 34], k(c) {
  ploutev(c, [-88, -4], [-88, 4], [[-104, -22], [-121, -29], [-106, 0], [-121, 29], [-104, 22]], '#4c6f7c', '#2a4652');
  ploutev(c, [34, -20], [8, -20], [[28, -32], [12, -25]], '#5b8290', '#365563', { n: 7 }); ploutev(c, [-24, -16], [-46, -12], [[-30, -26], [-46, -17]], '#5b8290', '#365563', { n: 6 }); ploutev(c, [-28, 16], [-48, 12], [[-36, 26], [-48, 17]], '#a9bcc0', '#7c959c', { n: 6 });
  c.fillStyle = '#4a7280'; for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = -52 - i * 7, y = 10 - i * 1.25; c.beginPath(); c.moveTo(x, s * y); c.lineTo(x - 7, s * (y + 5)); c.lineTo(x - 6, s * (y - 1.5)); c.fill(); }
  telo(c, [[101, 0, 3], [80, -11, 11], [48, -19, 18], [12, -21, 20], [-28, -15, 15], [-64, -7, 8], [-88, -3.4, 3.4], [-94, -3.4, 3.4]],
    [[0, '#0f5a63'], [0.28, '#1f8a8f'], [0.46, '#7cc0be'], [0.6, '#f0f6f4'], [1, '#d4dfe0']], { zabra: [64, 1, 17], usta: [[101, 2], [84, 6]],
      vzor(c) { c.strokeStyle = 'rgba(6,28,38,.82)'; c.lineWidth = 3.2; c.lineCap = 'round'; for (let i = 0; i < 17; i++) { const x = 62 - i * 9; c.beginPath(); c.moveTo(x + 3, -24); c.bezierCurveTo(x - 5, -17, x + 6, -11, x - 3, -3 - (i % 3)); c.stroke(); } c.fillStyle = 'rgba(240,200,170,.22)'; c.fillRect(-90, 2, 160, 7); } });
  ploutev(c, [50, 0], [46, 7], [[32, -4], [28, 4]], '#54808c', '#2f525e', { n: 5 }); oko(c, 82, -2, 5.6, '#e7e2c0');
} };
D.dorado = { box: [-130, -58, 104, 46], k(c) {
  ploutev(c, [-88, -5], [-88, 5], [[-108, -32], [-128, -44], [-107, 0], [-127, 40], [-108, 26]], '#e3c437', '#b8901d');
  ploutev(c, [72, -36], [-80, -6], [[56, -53], [20, -54], [-20, -42], [-56, -26], [-80, -16]], '#1c6fa8', '#36b3c9', { n: 34 });
  ploutev(c, [2, 23], [-78, 6], [[-10, 34], [-40, 25], [-76, 14]], '#d9cf4c', '#8fbf4a', { n: 18 });
  telo(c, [[99, 0, 13], [97, -22, 20], [80, -39, 26], [44, -38, 28], [0, -28, 25], [-46, -14, 14], [-88, -5, 5], [-94, -5, 5]],
    [[0, '#1488a0'], [0.24, '#36b894'], [0.5, '#c5d64e'], [0.78, '#f6d43c'], [1, '#fff0a6']], { zabra: [60, -4, 27], usta: [[99, 8], [80, 15]],
      vzor(c, x0, x1, y0, y1) { const r = nahoda(9); tecky(c, r, 80, -80, 84, -34, 26, 0.9, 2.5, 'rgba(15,85,170,.7)'); tecky(c, r, 30, -60, 80, -30, 0, 0.8, 1.7, 'rgba(120,250,235,.75)'); } });
  ploutev(c, [48, 2], [44, 12], [[18, 0], [10, 10]], '#4fb8c4', '#1c6fa8', { n: 8, alfa: 0.9 }); ploutev(c, [50, 27], [38, 28], [[28, 44], [14, 38]], '#3aa0b0', '#1c6fa8', { n: 7 }); oko(c, 82, -6, 6.4, '#f3e27a');
} };
D.tunak = { box: [-128, -64, 106, 62], k(c) {
  ploutev(c, [-92, -4], [-92, 4], [[-100, -26], [-120, -48], [-105, 0], [-120, 48], [-100, 26]], '#24384c', '#16242f', { n: 9 });
  ploutev(c, [34, -34], [0, -34], [[24, -50], [8, -40]], '#38536c', '#22364a', { n: 9 }); ploutev(c, [-14, -30], [-34, -24], [[-32, -58], [-40, -60], [-37, -34]], '#f1c62e', '#b8860b', { n: 6 }); ploutev(c, [-16, 30], [-36, 23], [[-34, 58], [-42, 60], [-39, 32]], '#f1c62e', '#b8860b', { n: 6 });
  c.fillStyle = '#f3cd35'; for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const x = -40 - i * 6.2, y = 21 - i * 2.2; c.beginPath(); c.moveTo(x, s * y); c.lineTo(x - 8, s * (y + 5)); c.lineTo(x - 5, s * (y - 2)); c.fill(); }
  telo(c, [[102, 1, 5], [80, -20, 19], [44, -34, 32], [6, -37, 36], [-34, -25, 24], [-68, -9, 9], [-92, -4, 4], [-98, -4, 4]],
    [[0, '#0d2440'], [0.26, '#1f4a7c'], [0.42, '#6f98b8'], [0.58, '#dfe8ec'], [1, '#b9c7ce']], { zabra: [58, 0, 27], usta: [[102, 3], [80, 10]],
      vzor(c) { c.fillStyle = 'rgba(243,205,53,.3)'; c.beginPath(); c.ellipse(-8, -12, 86, 4.5, 0.03, 0, TAU); c.fill(); } });
  c.fillStyle = '#1b3046'; c.beginPath(); c.moveTo(-82, -3); c.lineTo(-93, -8); c.lineTo(-98, 0); c.lineTo(-93, 8); c.lineTo(-82, 3); c.fill();
  ploutev(c, [44, 0], [40, 8], [[10, 4], [-14, 12]], '#1f3c5c', '#142a40', { n: 6 }); oko(c, 78, -4, 6.6, '#cdd8d6');
} };
D.zralok = { box: [-136, -66, 112, 56], k(c) {
  ploutev(c, [-88, -7], [-90, 7], [[-108, -34], [-133, -56], [-116, -8], [-108, 4], [-117, 28]], '#59687a', '#2d3743', { n: 1, paprsek: 'rgba(0,0,0,0)' });
  ploutev(c, [26, -26], [-10, -24], [[10, -48], [-10, -62], [-12, -42]], '#66778a', '#3b4856', { n: 1, paprsek: 'rgba(0,0,0,0)' });
  ploutev(c, [-56, -13], [-70, -10], [[-68, -24], [-76, -16]], '#66778a', '#3b4856', { n: 1 }); ploutev(c, [-50, 13], [-64, 10], [[-64, 23], [-70, 14]], '#66778a', '#3b4856', { n: 1 });
  telo(c, [[108, -4, 0], [94, -13, 9], [66, -22, 19], [26, -28, 25], [-14, -25, 23], [-52, -14, 14], [-88, -7, 7], [-96, -7, 6]],
    [[0, '#3f4c5a'], [0.34, '#6b7c8f'], [0.52, '#8b9baa'], [0.6, '#dfe6ea'], [1, '#f3f6f7']], { cara: [[60, -4], [0, -5], [-90, 0]],
      vzor(c) { c.strokeStyle = 'rgba(20,28,36,.6)'; c.lineWidth = 1.7; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(56 - i * 5.4, 0, 12, 2.5, 3.8); c.stroke(); } c.strokeStyle = 'rgba(30,15,18,.75)'; c.lineWidth = 2; c.beginPath(); c.moveTo(90, 8); c.quadraticCurveTo(76, 6, 68, 12); c.stroke(); c.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(87 - i * 4, 7.4); c.lineTo(85 - i * 4, 11); c.lineTo(83.5 - i * 4, 7.6); c.fill(); } } });
  ploutev(c, [34, 17], [8, 21], [[8, 36], [-10, 53], [-6, 32]], '#5c6c7e', '#38444f', { n: 1, paprsek: 'rgba(0,0,0,0)' }); ploutev(c, [-22, 21], [-36, 18], [[-38, 34], [-44, 24]], '#66778a', '#3b4856', { n: 1 });
  c.fillStyle = '#0c1014'; c.beginPath(); c.arc(83, -5, 3.6, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.arc(84, -6.2, 1, 0, TAU); c.fill();
} };
D.mecoun = { box: [-124, -58, 176, 54], k(c) {
  ploutev(c, [-88, -5], [-88, 5], [[-96, -26], [-120, -52], [-102, 0], [-120, 50], [-96, 24]], '#233248', '#131c2a', { n: 6 });
  ploutev(c, [46, -26], [14, -26], [[24, -52], [8, -55], [12, -34]], '#2c3f5a', '#1a2738', { n: 7 }); ploutev(c, [-66, -10], [-76, -8], [[-76, -20], [-82, -13]], '#2c3f5a', '#1a2738', { n: 2 }); ploutev(c, [-30, 20], [-50, 15], [[-48, 36], [-54, 22]], '#2c3f5a', '#1a2738', { n: 4 });
  const g = c.createLinearGradient(80, 0, 176, 0); g.addColorStop(0, '#4b5b70'); g.addColorStop(1, '#8394a6'); c.fillStyle = g; c.beginPath(); c.moveTo(80, -11); c.quadraticCurveTo(110, -5, 175, 1); c.quadraticCurveTo(120, 5, 84, 6); c.fill(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(92, -5); c.lineTo(168, 0); c.stroke();
  telo(c, [[98, -5, 4], [84, -13, 13], [54, -25, 24], [14, -27, 26], [-28, -19, 19], [-64, -9, 10], [-88, -5, 5], [-96, -5, 5]],
    [[0, '#1a2740'], [0.36, '#3c5478'], [0.52, '#8193a4'], [0.66, '#d9dfe0'], [1, '#c2cacc']], { zabra: [58, 0, 21], usta: [[96, 5], [74, 9]], vzor(c) { c.fillStyle = 'rgba(160,120,170,.18)'; c.fillRect(-90, -4, 180, 9); } });
  ploutev(c, [42, 14], [32, 17], [[20, 40], [8, 44]], '#33475f', '#1c2a3c', { n: 4 }); oko(c, 78, -4, 7.6, '#6fa0c4');
} };
D.mesicnik = { box: [-96, -124, 104, 122], k(c) {
  ploutev(c, [-18, -56], [-60, -44], [[-30, -96], [-50, -120], [-60, -92]], '#7d8a94', '#525d68', { n: 9 }); ploutev(c, [-18, 56], [-60, 44], [[-30, 94], [-50, 118], [-60, 90]], '#7d8a94', '#525d68', { n: 9 });
  ploutev(c, [-62, -48], [-62, 48], [[-78, -36], [-74, -24], [-84, -12], [-78, 0], [-84, 12], [-74, 24], [-78, 36]], '#93a0a8', '#626e78', { n: 14 });
  telo(c, [[97, -2, 9], [90, -20, 24], [60, -46, 48], [20, -61, 62], [-24, -59, 60], [-60, -48, 49], [-68, -42, 43]],
    [[0, '#5d6a76'], [0.35, '#94a2ab'], [0.7, '#cfd8da'], [1, '#aab6bb']], { vzor(c, x0, x1, y0, y1) { const r = nahoda(31); tecky(c, r, 60, x0, x1, y0, y1, 2, 7, 'rgba(240,246,246,.17)'); tecky(c, r, 70, x0, x1, y0, 10, 1.5, 5, 'rgba(45,58,70,.17)'); c.strokeStyle = 'rgba(40,50,60,.12)'; c.lineWidth = 2; for (let i = 0; i < 8; i++) { c.beginPath(); c.ellipse(-60, 0, 20 + i * 18, 30 + i * 6, 0, -1.2, 1.2); c.stroke(); } } });
  c.fillStyle = '#4b4046'; c.beginPath(); c.ellipse(95, 4, 3.4, 5, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(230,238,240,.6)'; c.lineWidth = 2; c.beginPath(); c.ellipse(94, 4, 5.5, 7.5, 0, 0, TAU); c.stroke();
  ploutev(c, [34, -4], [34, 12], [[14, -10], [6, 4], [14, 18]], '#a5b2b9', '#6f7c86', { n: 8 }); c.strokeStyle = 'rgba(40,50,58,.5)'; c.lineWidth = 2; c.beginPath(); c.arc(42, 4, 6, 1.8, 4.5); c.stroke(); oko(c, 74, -10, 8, '#c9d3cf');
} };
D.rejnok = { box: [-172, -56, 92, 46], svisle: 0.9, k(c) {
  c.strokeStyle = '#6d5a45'; c.lineCap = 'round'; c.lineWidth = 5; c.beginPath(); c.moveTo(-58, 2); c.quadraticCurveTo(-110, -6, -168, 8); c.stroke(); c.lineWidth = 2; c.strokeStyle = '#8f785c'; c.beginPath(); c.moveTo(-58, 0); c.quadraticCurveTo(-110, -8, -168, 7); c.stroke(); c.strokeStyle = '#efe6cf'; c.beginPath(); c.moveTo(-104, -5); c.lineTo(-122, -13); c.stroke();
  const p = new Path2D(); krivka(p, [[88, 4], [58, -22], [8, -50], [-30, -40], [-64, -4], [-66, 6], [-30, 28], [18, 42], [60, 24], [88, 4]]); p.closePath();
  const g = c.createLinearGradient(0, -50, 0, 42); g.addColorStop(0, '#6f5c44'); g.addColorStop(0.5, '#a48a67'); g.addColorStop(1, '#5e4c38'); c.fillStyle = g; c.fill(p); c.save(); c.clip(p);
  const r = nahoda(12); tecky(c, r, 46, -60, 80, -48, 40, 2, 4.4, 'rgba(70,170,220,.65)'); tecky(c, r, 60, -60, 80, -48, 40, 1, 3, 'rgba(60,42,28,.35)');
  const s = c.createRadialGradient(20, -8, 4, 14, 0, 66); s.addColorStop(0, 'rgba(255,235,200,.4)'); s.addColorStop(0.5, 'rgba(255,235,200,.06)'); s.addColorStop(1, 'rgba(20,10,5,.35)'); c.fillStyle = s; c.fillRect(-70, -55, 170, 110); c.restore();
  c.strokeStyle = 'rgba(40,28,18,.5)'; c.lineWidth = 1; c.stroke(p); c.fillStyle = '#8c7554'; c.beginPath(); c.ellipse(46, -12, 9, 6.5, 0.2, 0, TAU); c.fill(); c.beginPath(); c.ellipse(50, 14, 8, 5.5, -0.2, 0, TAU); c.fill(); oko(c, 49, -13, 4, '#e6c76a'); oko(c, 53, 13, 3.6, '#e6c76a');
} };
D.humr = { box: [-104, -52, 128, 46], vlna: 0.25, k(c) {
  c.lineCap = 'round'; c.strokeStyle = '#7e2018'; c.lineWidth = 3.4; for (let i = 0; i < 4; i++) { const x = 34 - i * 13; c.beginPath(); c.moveTo(x, 8); c.quadraticCurveTo(x + 8, 24, x - 3 - i, 41); c.stroke(); }
  c.strokeStyle = '#c04a34'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(56, -9); c.bezierCurveTo(84, -40, 110, -46, 126, -34); c.moveTo(56, -6); c.bezierCurveTo(80, -30, 60, -50, 24, -49); c.stroke();
  c.fillStyle = '#a32c20'; for (const [a, l] of [[-0.5, 26], [-0.18, 29], [0.18, 29], [0.5, 25]]) { c.save(); c.translate(-72, 6); c.rotate(Math.PI + a); c.beginPath(); c.ellipse(l * 0.55, 0, l * 0.55, 7.5, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(50,5,5,.5)'; c.lineWidth = 1; c.stroke(); c.restore(); }
  for (let i = 5; i >= 0; i--) { const x = -4 - i * 13, r = 17 - i * 1.35, g = c.createLinearGradient(0, -r, 0, r); g.addColorStop(0, '#e0553a'); g.addColorStop(0.5, '#b93222'); g.addColorStop(1, '#6e150f'); c.fillStyle = g; c.beginPath(); c.ellipse(x, 1 + i * 0.7, 11, r, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(50,5,5,.45)'; c.lineWidth = 1.1; c.stroke(); }
  telo(c, [[70, -8, -1], [54, -15, 9], [26, -21, 17], [0, -19, 18], [-8, -14, 14]], [[0, '#ee6d4a'], [0.45, '#c23a26'], [1, '#74170f']], { vzor(c) { tecky(c, nahoda(3), 50, -8, 68, -20, 16, 0.8, 2, 'rgba(255,210,170,.4)'); c.strokeStyle = 'rgba(60,8,5,.5)'; c.lineWidth = 1.6; c.beginPath(); c.arc(8, -2, 23, -0.7, 0.8); c.stroke(); } });
  const klepeto = (x, y, m, a) => { c.save(); c.translate(x, y); c.rotate(a); c.scale(m, m); c.strokeStyle = '#a32c20'; c.lineWidth = 7; c.beginPath(); c.moveTo(-32, 8); c.lineTo(-10, 0); c.stroke(); const g = c.createLinearGradient(0, -15, 0, 15); g.addColorStop(0, '#f08058'); g.addColorStop(1, '#8a2015'); c.fillStyle = g; c.beginPath(); c.moveTo(-14, 0); c.bezierCurveTo(-8, -20, 22, -21, 44, -5); c.quadraticCurveTo(28, -7, 20, 0); c.quadraticCurveTo(30, 2, 40, 7); c.bezierCurveTo(22, 19, -8, 17, -14, 0); c.fill(); c.strokeStyle = 'rgba(50,5,5,.55)'; c.lineWidth = 1.3; c.stroke(); c.restore(); };
  klepeto(82, 16, 0.86, 0.1); klepeto(88, 1, 1, -0.16); c.fillStyle = '#14100e'; c.beginPath(); c.arc(63, -13, 4, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(64, -14.4, 1.1, 0, TAU); c.fill();
} };
D.chobotnice = { box: [-128, -48, 104, 48], vlna: 1.5, k(c) {
  const r = nahoda(4); c.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const y = -20 + i * 5.7, k = r() * 26 - 13, d = 76 + r() * 34, ka = Math.sin(i * 2.4) * 17;
    for (let s = 0; s < 26; s++) { const u = s / 25, x = 14 - u * d, yy = y * (1 + u * 0.5) + Math.sin(u * 4.4 + i) * ka * u + k * u, w = 9.6 * (1 - u) + 1.4; c.fillStyle = css(smes(i % 2 ? [150, 62, 66] : [184, 84, 80], [226, 140, 118], u)); c.beginPath(); c.arc(x, yy, w * 0.72, 0, TAU); c.fill(); if (s % 2 && u < 0.85) { c.fillStyle = 'rgba(255,226,206,.75)'; c.beginPath(); c.arc(x, yy + w * 0.42, w * 0.2, 0, TAU); c.fill(); } }
  }
  telo(c, [[101, -6, 8], [88, -28, 25], [58, -39, 32], [30, -29, 24], [12, -21, 21], [-4, -19, 21]], [[0, '#96383c'], [0.4, '#c9625c'], [0.8, '#eaa48a'], [1, '#c97a68']], { vzor(c) { tecky(c, nahoda(8), 90, 0, 98, -38, 30, 1, 3.6, 'rgba(110,25,35,.33)'); tecky(c, nahoda(18), 40, 0, 98, -38, 10, 1, 3, 'rgba(255,220,190,.35)'); } });
  c.fillStyle = '#efc78a'; c.beginPath(); c.ellipse(20, -13, 9.5, 8.5, 0, 0, TAU); c.fill(); c.fillStyle = '#1a1010'; c.beginPath(); c.ellipse(20, -12, 7, 2.6, 0, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(23, -14.5, 1.5, 0, TAU); c.fill();
} };
D.kalamar = { box: [-132, -40, 104, 40], vlna: 0.9, k(c) {
  c.lineCap = 'round'; const r = nahoda(14);
  for (let i = 0; i < 9; i++) { const dl = i === 2 || i === 6, d = dl ? 94 : 46 + r() * 16, y = -12 + i * 3; for (let s = 0; s < 24; s++) { const u = s / 23, w = dl ? (u > 0.84 ? 5 : 2.4) : 5.6 * (1 - u) + 1; c.fillStyle = css(smes([214, 126, 142], [245, 205, 205], u)); c.beginPath(); c.arc(-34 - u * d, y * (1 + u * 0.7) + Math.sin(u * 5 + i) * 5 * u, w * 0.62, 0, TAU); c.fill(); } }
  ploutev(c, [94, -5], [44, -15], [[82, -26], [58, -36], [44, -25]], '#f2c4cc', '#d98a9c', { n: 9 }); ploutev(c, [94, 5], [44, 15], [[82, 26], [58, 36], [44, 25]], '#f2c4cc', '#d98a9c', { n: 9 });
  telo(c, [[101, -1, 1], [84, -9, 9], [44, -17, 17], [2, -18, 18], [-14, -14, 14], [-20, -12, 12], [-38, -13, 13], [-44, -8, 8]], [[0, '#cc7088'], [0.4, '#f0b6c0'], [0.7, '#fbe3e2'], [1, '#dba0ac']], { vzor(c) { tecky(c, nahoda(6), 110, -30, 98, -17, 17, 0.7, 1.9, 'rgba(160,40,70,.55)'); c.strokeStyle = 'rgba(120,40,60,.35)'; c.lineWidth = 2; c.beginPath(); c.arc(-26, 0, 17, -1, 1); c.stroke(); } });
  oko(c, -28, -1, 7.4, '#cfe0e6');
} };

/* ================= OSTATNÍ OBYVATELÉ ================= */
D.zelva = { box: [-104, -62, 122, 66], svisle: 0.25, k(c) {
  const plout = (b, bar) => { const p = new Path2D(); krivka(p, b); p.closePath(); c.fillStyle = bar; c.fill(p); c.save(); c.clip(p); tecky(c, nahoda(2), 80, -110, 110, -62, 66, 1.8, 3.6, 'rgba(235,225,170,.4)'); c.restore(); c.strokeStyle = 'rgba(25,40,25,.5)'; c.lineWidth = 1; c.stroke(p); };
  plout([[46, 6], [52, 26], [34, 50], [6, 64], [14, 42], [22, 18], [46, 6]], '#4d6b46'); plout([[-62, 6], [-78, 22], [-100, 27], [-88, 10], [-70, -2], [-62, 6]], '#4d6b46');
  telo(c, [[116, -8, -2], [104, -20, 4], [86, -20, 6], [66, -10, 10], [50, -6, 12]], [[0, '#5f7f4e'], [0.6, '#a5b277'], [1, '#e0d9a4']], { vzor(c) { tecky(c, nahoda(7), 30, 58, 112, -20, 2, 2.4, 4.4, 'rgba(60,70,38,.5)'); } }); oko(c, 101, -11, 4, '#3a3320'); c.strokeStyle = 'rgba(30,30,20,.5)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(115, -5); c.lineTo(102, -2); c.stroke();
  const b = new Path2D(); krivka(b, [[62, 8], [0, 22], [-66, 10], [-72, 2], [62, 0]]); b.closePath(); c.fillStyle = '#d9cf9a'; c.fill(b);
  telo(c, [[70, 2, 9], [50, -20, 14], [10, -38, 16], [-34, -31, 13], [-66, -8, 8], [-78, 2, 6]], [[0, '#7a6a3a'], [0.5, '#5d4c28'], [1, '#b7a266']], { vzor(c) {
    c.strokeStyle = 'rgba(240,215,140,.7)'; c.lineWidth = 1.8; for (const [x, y, s] of [[34, -14, 15], [6, -20, 18], [-24, -17, 17], [-50, -8, 13]]) { c.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * TAU + 0.5; c.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s * 0.85); } c.stroke(); for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(x, y); const a = i / 9 * TAU; c.lineTo(x + Math.cos(a) * s * 0.8, y + Math.sin(a) * s * 0.66); c.globalAlpha = 0.3; c.stroke(); c.globalAlpha = 1; } }
    c.fillStyle = 'rgba(230,210,150,.5)'; c.fillRect(-80, 8, 160, 3); } });
  plout([[56, 2], [44, 18], [10, 34], [-24, 58], [-34, 62], [-20, 36], [12, 10], [56, 2]], '#5f7f52');
} };
D.manta = { box: [-150, -72, 100, 66], svisle: 1.5, k(c) {
  c.strokeStyle = '#1c2835'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(-54, 2); c.quadraticCurveTo(-100, -4, -148, 5); c.stroke();
  const zad = new Path2D(); krivka(zad, [[46, -6], [18, -34], [-28, -66], [-22, -34], [-46, -4], [46, -6]]); c.fillStyle = '#223240'; c.fill(zad);
  const p = new Path2D(); krivka(p, [[76, 0], [58, -14], [16, -18], [-34, -8], [-62, 2], [-46, 12], [-34, 34], [-30, 62], [2, 38], [36, 20], [66, 12], [76, 0]]); p.closePath();
  const g = c.createLinearGradient(0, -20, 0, 60); g.addColorStop(0, '#31475a'); g.addColorStop(0.45, '#1d2b38'); g.addColorStop(1, '#0f1820'); c.fillStyle = g; c.fill(p); c.save(); c.clip(p);
  c.fillStyle = 'rgba(225,235,240,.7)'; c.beginPath(); c.ellipse(34, -8, 17, 5, -0.12, 0, TAU); c.fill(); c.fillStyle = 'rgba(225,235,240,.22)'; c.beginPath(); c.ellipse(0, 18, 34, 8, 0.4, 0, TAU); c.fill(); c.restore();
  c.fillStyle = '#26384a'; c.beginPath(); c.moveTo(66, -9); c.quadraticCurveTo(92, -16, 97, -6); c.quadraticCurveTo(84, -7, 70, 0); c.fill(); c.beginPath(); c.moveTo(66, 10); c.quadraticCurveTo(92, 12, 95, 3); c.quadraticCurveTo(82, 2, 70, 2); c.fill(); c.fillStyle = '#0a0f14'; c.beginPath(); c.arc(68, -4, 3, 0, TAU); c.fill(); c.fillStyle = '#dfe8ee'; c.beginPath(); c.arc(69, -5, 0.9, 0, TAU); c.fill();
} };
// kytovci mají ocasní ploutev vodorovnou: šikmo zezadu je vidět vzdálenější a bližší lalok
function ocasKytovce(c, x, y, d, v, tmava, svetla) {
  const n = { n: 1, paprsek: 'rgba(0,0,0,0)', alfa: 1 };
  ploutev(c, [x + d * 0.32, y - v * 0.06], [x, y + v * 0.02], [[x - d * 0.12, y - v * 0.42], [x - d * 0.62, y - v * 0.74], [x - d * 0.44, y - v * 0.34], [x - d * 0.3, y - v * 0.04]], tmava, tmava, n);
  ploutev(c, [x + d * 0.36, y - v * 0.04], [x + d * 0.02, y - v * 0.02], [[x + d * 0.08, y + v * 0.36], [x - d * 0.42, y + v * 0.82], [x - d * 0.32, y + v * 0.4], [x - d * 0.28, y + v * 0.04]], svetla, tmava, n);
}
D.delfin = { box: [-116, -54, 112, 48], svisle: 0.6, k(c) {
  const n = { n: 1, paprsek: 'rgba(0,0,0,0)', alfa: 1 };
  ploutev(c, [12, -25], [-22, -22], [[-8, -42], [-26, -51], [-22, -34]], '#5c7284', '#435767', n);
  telo(c, [[108, 4, 8], [92, 0, 11], [80, -13, 15], [56, -23, 20], [14, -27, 24], [-30, -20, 18], [-66, -9, 9], [-88, -4, 4]], [[0, '#42586b'], [0.42, '#7991a2'], [0.62, '#b9c8d0'], [1, '#f1f5f5']], { vzor(c) { c.fillStyle = 'rgba(60,82,100,.35)'; c.beginPath(); c.ellipse(20, -12, 70, 9, 0.03, 0, TAU); c.fill(); c.strokeStyle = 'rgba(25,35,45,.65)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(108, 6); c.quadraticCurveTo(90, 8, 78, 5); c.stroke(); } });
  ocasKytovce(c, -92, 0, 34, 20, '#43576a', '#62788a');
  ploutev(c, [40, 14], [22, 18], [[22, 34], [6, 45], [10, 28]], '#566c7e', '#3c4e5e', n); c.fillStyle = '#10161c'; c.beginPath(); c.arc(74, 0, 3, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(75, -1, 0.9, 0, TAU); c.fill();
} };
D.velryba = { box: [-136, -40, 115, 74], svisle: 0.55, k(c) {
  const n = { n: 1, paprsek: 'rgba(0,0,0,0)', alfa: 1 }, r = nahoda(3);
  ploutev(c, [40, 20], [24, 20], [[30, 34], [8, 54], [6, 42], [16, 28]], '#33475a', '#4a5f71', n);   // vzdálenější prsní ploutev
  ploutev(c, [-24, -20], [-52, -13], [[-36, -27], [-47, -29], [-48, -20]], '#33485b', '#2a3b49', n);
  telo(c, [[112, 0, 4], [107, -5, 8], [100, -10, 15], [84, -16, 23], [58, -22, 29], [24, -26, 30], [-16, -24, 23], [-52, -14, 13], [-84, -5, 6], [-100, -3, 3]], [[0, '#2b3e50'], [0.45, '#43596c'], [0.62, '#5f778a'], [0.76, '#a9bac5'], [1, '#e3eaed']], { vzor(c) {
    // hrdelní rýhy: každá jinak dlouhá, k břichu se ztrácejí
    for (let i = 0; i < 11; i++) { const k = 6 - i * 3.4 + r() * 9, g = c.createLinearGradient(k, 0, 104, 0); g.addColorStop(0, 'rgba(38,56,72,0)'); g.addColorStop(0.4, 'rgba(38,56,72,.42)'); g.addColorStop(1, 'rgba(38,56,72,.5)'); c.strokeStyle = g; c.lineWidth = 1; c.beginPath(); c.moveTo(105 - i * 1.6, 5 + i * 1.7); c.bezierCurveTo(84, 9 + i * 2.1, 48, 12 + i * 2, k, 12 + i * 1.6); c.stroke(); }
    const q = c.createLinearGradient(40, 0, 78, 0); q.addColorStop(0, 'rgba(47,67,86,0)'); q.addColorStop(1, '#2f4356'); c.fillStyle = q; c.beginPath(); c.moveTo(112, 2.5); c.bezierCurveTo(94, 4, 78, 2, 62, 9); c.bezierCurveTo(52, 12, 44, 10, 38, 6); c.lineTo(38, -30); c.lineTo(112, -24); c.fill();   // horní čelist
    c.strokeStyle = 'rgba(12,20,28,.75)'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(112, 2.5); c.bezierCurveTo(94, 4, 78, 2, 62, 9); c.stroke();
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(214,228,236,${0.05 + r() * 0.1})`; c.beginPath(); c.ellipse(-80 + r() * 150, -20 + r() * 30, 0.6 + r() * 2.4, 0.4 + r() * 0.8, r() * 3, 0, TAU); c.fill(); }
  } });
  for (const [x, y] of [[101, -4], [94, -8], [86, -11], [78, -14], [97, 0], [89, -4], [80, -7], [70, -11], [84, 1], [74, -2]]) { c.fillStyle = '#1f303f'; c.beginPath(); c.arc(x, y + 0.5, 1.5, 0, TAU); c.fill(); c.fillStyle = '#6d8596'; c.beginPath(); c.arc(x, y, 1.1, 0, TAU); c.fill(); }   // hrboly na hlavě
  ocasKytovce(c, -103, 0, 44, 25, '#2a3b4a', '#3f5568');
  ploutev(c, [45, 14], [24, 19], [[34, 38], [8, 62], [-14, 72], [-8, 58], [8, 36]], '#5d7587', '#dfe8ec', n);
  c.fillStyle = 'rgba(12,20,28,.5)'; c.beginPath(); c.ellipse(60, 5, 3.6, 2.6, 0.2, 0, TAU); c.fill(); c.fillStyle = '#0a1016'; c.beginPath(); c.arc(60, 5, 1.7, 0, TAU); c.fill(); c.fillStyle = '#dfe8ee'; c.beginPath(); c.arc(60.6, 4.4, 0.5, 0, TAU); c.fill();
} };
D.meduza = { box: [-50, -46, 50, 100], stoji: true, k(c) {
  c.lineCap = 'round'; const r = nahoda(5);
  for (let i = 0; i < 13; i++) { const x = -34 + i * 5.7; c.strokeStyle = 'rgba(200,190,255,.5)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, 4); c.bezierCurveTo(x + r() * 16 - 8, 30, x + r() * 20 - 10, 55, x + r() * 22 - 11, 74 + r() * 24); c.stroke(); }
  for (let i = 0; i < 4; i++) { const x = -13 + i * 9; c.strokeStyle = 'rgba(255,205,240,.7)'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, 4); c.bezierCurveTo(x - 7, 20, x + 9, 36, x + (i % 2 ? 5 : -5), 58); c.stroke(); }
  const g = c.createRadialGradient(-8, -22, 3, 0, -4, 46); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.45, 'rgba(205,190,255,.75)'); g.addColorStop(1, 'rgba(130,150,250,.6)'); c.fillStyle = g; c.beginPath(); c.moveTo(-42, 4); c.bezierCurveTo(-46, -54, 46, -54, 42, 4); for (let i = 0; i < 7; i++) c.quadraticCurveTo(36 - i * 12, 12, 30 - i * 12, 4); c.fill();
  c.strokeStyle = 'rgba(255,190,230,.8)'; c.lineWidth = 3; for (const x of [-15, -5, 5, 15]) { c.beginPath(); c.ellipse(x, -14, 4, 7, 0, 0, TAU); c.stroke(); }
} };
D.konik = { box: [-34, -60, 40, 62], stoji: true, k(c) {
  c.lineCap = 'round'; const b = [[8, -34], [2, -20], [4, -4], [4, 12], [-4, 26], [-6, 40], [4, 48], [11, 42], [7, 36]], w = [15, 15, 21, 18, 12, 8, 6, 4, 3];
  c.strokeStyle = '#a45f1a'; for (let i = 0; i < b.length - 1; i++) { c.lineWidth = w[i] + 2; c.beginPath(); c.moveTo(...b[i]); c.lineTo(...b[i + 1]); c.stroke(); } c.strokeStyle = '#f0b13c'; for (let i = 0; i < b.length - 1; i++) { c.lineWidth = w[i]; c.beginPath(); c.moveTo(...b[i]); c.lineTo(...b[i + 1]); c.stroke(); }
  c.strokeStyle = 'rgba(140,75,15,.5)'; c.lineWidth = 1.6; for (let i = 0; i < 12; i++) { const y = -24 + i * 5.6; c.beginPath(); c.moveTo(-8 - (y > 14 ? 4 : 0), y); c.quadraticCurveTo(4, y + 3, 14 - (y > 14 ? 8 : 0), y); c.stroke(); }
  ploutev(c, [-7, -8], [-8, 8], [[-22, -10], [-20, 8]], '#fbd98a', '#e0982c', { n: 6 }); c.fillStyle = '#f0b13c'; c.strokeStyle = '#a45f1a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-4, -42); c.quadraticCurveTo(4, -56, 16, -48); c.lineTo(35, -40); c.lineTo(35, -34); c.lineTo(16, -34); c.quadraticCurveTo(6, -26, -2, -30); c.closePath(); c.fill(); c.stroke(); for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-3 + i * 4, -46 - i); c.lineTo(-3 + i * 4, -55 - (i % 2) * 3); c.lineTo(2 + i * 4, -48); c.fill(); } oko(c, 13, -42, 3.6, '#fff2c0');
} };
D.klaun = { box: [-112, -46, 104, 44], k(c) {
  ploutev(c, [-78, -12], [-78, 12], [[-94, -24], [-108, -16], [-110, 0], [-108, 16], [-94, 24]], '#f28a1e', '#1a1a1a', { n: 9 }); ploutev(c, [44, -34], [-62, -16], [[26, -44], [-6, -39], [-30, -43], [-60, -28]], '#f28a1e', '#1a1a1a', { n: 14 }); ploutev(c, [-14, 32], [-58, 16], [[-28, 43], [-56, 28]], '#f28a1e', '#1a1a1a', { n: 8 });
  telo(c, [[99, 0, 6], [82, -20, 22], [46, -36, 35], [6, -36, 34], [-40, -22, 22], [-78, -12, 12], [-84, -12, 12]], [[0, '#d95f0e'], [0.5, '#fb8c1e'], [1, '#ffb04a']], { supiny: 8, usta: [[98, 4], [84, 9]], vzor(c) { for (const [x, w] of [[44, 13], [-14, 15], [-68, 9]]) { c.fillStyle = '#17171a'; c.beginPath(); c.ellipse(x, 0, w + 4, 46, 0.06, 0, TAU); c.fill(); c.fillStyle = '#fdfdf8'; c.beginPath(); c.ellipse(x, 0, w, 46, 0.06, 0, TAU); c.fill(); } } });
  ploutev(c, [24, 2], [22, 16], [[2, -4], [-4, 10], [6, 20]], '#fb9a34', '#1a1a1a', { n: 7 }); oko(c, 74, -6, 7, '#f7b04a');
} };
D.letoun = { box: [-116, -50, 106, 40], vlna: 0.4, k(c) {
  ploutev(c, [28, -8], [10, -8], [[2, -40], [-40, -47], [-22, -26]], '#9fc4dc', '#4c86ae', { n: 12, alfa: 0.85 }); ploutev(c, [-84, -4], [-84, 4], [[-98, -16], [-110, -20], [-100, 0], [-112, 30], [-98, 18]], '#5a86a4', '#35586f'); ploutev(c, [-46, -11], [-66, -7], [[-56, -22], [-66, -14]], '#7fa6be', '#4c7690', { n: 5 }); ploutev(c, [-28, 10], [-40, 9], [[-44, 24], [-54, 18]], '#9fc4dc', '#4c86ae', { n: 5 });
  telo(c, [[101, -1, 3], [82, -11, 10], [44, -15, 14], [0, -14, 13], [-48, -9, 9], [-84, -4, 4], [-90, -4, 4]], [[0, '#17486c'], [0.35, '#3f86b0'], [0.55, '#dceaf0'], [1, '#f5fafa']], { supiny: 6, usta: [[100, 1], [88, 4]] });
  ploutev(c, [34, -2], [16, 2], [[4, 18], [-46, 34], [-26, 12]], '#b9d8ea', '#5c96bc', { n: 13, alfa: 0.9 }); oko(c, 80, -2, 6.4, '#e6eef0');
} };
D.poustevnik = { box: [-40, -46, 50, 26], k(c) {
  c.lineCap = 'round'; c.strokeStyle = '#c9542c'; c.lineWidth = 3.6; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(14 + i * 5, 8); c.quadraticCurveTo(28 + i * 6, 2, 24 + i * 8, 22); c.stroke(); }
  c.fillStyle = '#e0703c'; c.beginPath(); c.ellipse(38, 7, 11, 7, 0.3, 0, TAU); c.fill(); c.strokeStyle = 'rgba(90,25,10,.5)'; c.lineWidth = 1; c.stroke(); c.strokeStyle = '#e0703c'; c.lineWidth = 2; c.beginPath(); c.moveTo(24, 2); c.lineTo(33, -9); c.moveTo(21, 0); c.lineTo(26, -11); c.stroke(); c.fillStyle = '#111'; c.beginPath(); c.arc(33, -10, 2.4, 0, TAU); c.arc(26, -12, 2.4, 0, TAU); c.fill();
  const g = c.createRadialGradient(-6, -20, 3, -4, -8, 36); g.addColorStop(0, '#fff0d8'); g.addColorStop(0.55, '#e0ab7c'); g.addColorStop(1, '#8d5a3c'); c.fillStyle = g; c.beginPath(); c.moveTo(22, 16); c.bezierCurveTo(32, -14, 4, -34, -14, -44); c.bezierCurveTo(-20, -28, -44, 0, -26, 14); c.bezierCurveTo(-10, 22, 12, 22, 22, 16); c.fill(); c.strokeStyle = 'rgba(100,55,35,.6)'; c.lineWidth = 1.6; c.stroke(); for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(-8 - i * 1.6, -4 - i * 10, 26 - i * 7, 7.5 - i * 1.4, -0.32, 0.1, 2.9); c.stroke(); }
} };
D.pelikan = { box: [-96, -40, 112, 44], stoji: true, k(c) {   // sedící / plovoucí pelikán
  telo(c, [[34, -4, 16], [18, -20, 24], [-20, -24, 27], [-60, -14, 18], [-92, -4, 2]], [[0, '#7d7065'], [0.5, '#9d8f80'], [1, '#5f544a']], { vzor(c) { c.strokeStyle = 'rgba(40,32,26,.45)'; c.lineWidth = 2; for (let i = 0; i < 8; i++) { c.beginPath(); c.moveTo(12 - i * 11, -16 + i * 1.2); c.quadraticCurveTo(-4 - i * 11, 2, -22 - i * 10, 8); c.stroke(); } } });
  c.strokeStyle = '#efe7d4'; c.lineCap = 'round'; c.lineWidth = 13; c.beginPath(); c.moveTo(24, 6); c.bezierCurveTo(52, 6, 26, -20, 44, -28); c.stroke(); c.fillStyle = '#f7ecc4'; c.beginPath(); c.ellipse(48, -28, 12, 9, 0.1, 0, TAU); c.fill(); c.fillStyle = '#d8974e'; c.beginPath(); c.moveTo(56, -30); c.quadraticCurveTo(84, -20, 110, 0); c.quadraticCurveTo(74, 6, 54, -20); c.fill(); c.strokeStyle = '#8a5a2a'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(56, -26); c.quadraticCurveTo(84, -16, 110, 0); c.stroke(); c.fillStyle = '#2a1c10'; c.beginPath(); c.arc(52, -30, 2.4, 0, TAU); c.fill();
} };
/* drobné hejnové ryby – jen ozdoba */
const drobna = (telo1, telo2, ocas, pruh) => ({ box: [-104, -44, 96, 44], k(c) {
  ploutev(c, [-64, -8], [-64, 8], [[-84, -30], [-100, -34], [-86, 0], [-100, 34], [-84, 30]], ocas, ocas, { n: 7 }); ploutev(c, [30, -32], [-52, -14], [[10, -43], [-30, -36], [-52, -24]], ocas, telo1, { n: 12 }); ploutev(c, [-4, 32], [-50, 14], [[-18, 42], [-48, 24]], ocas, telo1, { n: 8 });
  telo(c, [[92, 0, 4], [70, -20, 20], [30, -34, 34], [-14, -28, 28], [-64, -9, 9], [-72, -9, 9]], [[0, telo1], [1, telo2]], { supiny: 9, vzor: pruh }); oko(c, 66, -5, 8, '#f3f0dc');
} });
D.h_modra = drobna('#0f63d8', '#3fb1ff', '#ffd23c'); D.h_zluta = drobna('#f2b90c', '#ffe36a', '#f7c51e');
D.h_zelena = drobna('#2f9fb4', '#b4f2dc', '#7cd8cf'); D.h_prouzek = drobna('#e9d95a', '#f7f9f6', '#cfd8d8', c => { c.fillStyle = 'rgba(20,24,34,.88)'; for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(54 - i * 26, 0, 5.4, 40, 0, 0, TAU); c.fill(); } });
D.h_ruda = drobna('#e2478a', '#ffb070', '#f58ab0');

/* ================= PŘEDKRESLENÉ OBRÁZKY ================= */
const uloz = new Map();
function obrazek(id, sirka) {
  const w = Math.max(8, Math.round(sirka)), klic = id + '|' + w; let c = uloz.get(klic); if (c) return c;
  if (uloz.size > 160) uloz.clear();
  const b = D[id].box, m = w / (b[2] - b[0]); c = platno(w, (b[3] - b[1]) * m); const x = c.getContext('2d');
  x.setTransform(m, 0, 0, m, -b[0] * m, -b[1] * m); x.lineJoin = 'round'; D[id].k(x); uloz.set(klic, c); return c;
}
function osvetli(z, kam, svetlo) {
  if (kam.width !== z.width || kam.height !== z.height) { kam.width = z.width; kam.height = z.height; }
  const x = kam.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(z, 0, 0);
  x.globalCompositeOperation = 'multiply'; x.fillStyle = css(svetlo.map(v => omez(v, 0, 1) * 255)); x.fillRect(0, 0, z.width, z.height);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(z, 0, 0); x.globalCompositeOperation = 'source-over'; return kam;
}
function obarvi(z, kam, barva) {
  if (kam.width !== z.width || kam.height !== z.height) { kam.width = z.width; kam.height = z.height; }
  const x = kam.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(z, 0, 0);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = barva; x.fillRect(0, 0, z.width, z.height); x.globalCompositeOperation = 'source-over'; return kam;
}
/* Kresba po svislých proužcích: ryba mává ocasem do stran (zboku se ocas krátí a zase natahuje),
   rejnok, želva a savci vlní tělem nahoru a dolů. x, y = střed těla, w = šířka kresby v bodech scény. */
let PP = null;
function plav(c, obr, id, x, y, w, smer, naklon, faze, sila, dilu = 11) {
  const d = D[id], b = d.box, m = w / (b[2] - b[0]), h = (b[3] - b[1]) * m, sw = obr.width / dilu, v = sila === undefined ? 1 : sila;
  // poloprůhledná ryba se složí stranou, jinak by se proužky v překryvech sčítaly do pruhů
  const pres = c.globalAlpha < 0.99, q = obr.width / w, ox = w * 0.02 + 1, oy = h * 0.24; let k = c;
  if (pres) {
    const W = Math.ceil((w + ox * 2) * q), H = Math.ceil((h + oy * 2) * q); if (!PP) PP = platno(W, H); else if (PP.width < W || PP.height < H) { PP.width = Math.max(W, PP.width); PP.height = Math.max(H, PP.height); }
    k = PP.getContext('2d'); k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, W, H); k.setTransform(q, 0, 0, q, (ox - b[0] * m) * q, (oy - b[1] * m) * q);
  } else { c.save(); c.translate(x, y); if (naklon) c.rotate(naklon); c.scale(smer, 1); }
  // proužky na sebe navazují zkosením, takže ani velké tělo nemá schody
  const M = k.getTransform(), krok = w / dilu; let px = b[2] * m;
  const dy = u => d.svisle ? Math.sin(faze - u * 3.1) * u * u * h * 0.2 * d.svisle * v : Math.sin(faze - u * 3.4) * u * u * h * 0.05 * (d.vlna || 1) * v;
  for (let i = dilu - 1; i >= 0; i--) {
    const u = 1 - (i + 0.5) / dilu;     // u = 0 u hlavy, 1 u ocasu
    const s = d.svisle ? krok : krok * (1 - 0.34 * u * u * v * (0.5 + 0.5 * Math.sin(faze * 2 - u * 2.2)));
    const p = dy(1 - (i + 1) / dilu), l = dy(1 - i / dilu), z = (p - l) / s, t = p - z * px;
    k.setTransform(M.a + M.c * z, M.b + M.d * z, M.c, M.d, M.e + M.c * t, M.f + M.d * t);
    k.drawImage(obr, i * sw, 0, sw, obr.height, px - s - 0.4, b[1] * m, s + 0.8, h); px -= s;
  }
  if (pres) { const W = (w + ox * 2) * q, H = (h + oy * 2) * q; c.save(); c.translate(x, y); if (naklon) c.rotate(naklon); c.scale(smer, 1); c.drawImage(PP, 0, 0, W, H, b[0] * m - ox, b[1] * m - oy, W / q, H / q); }
  c.restore();
}
window.RYBAR_KRESBA = { D, obrazek, osvetli, obarvi, plav, platno, krivka, obrys, ploutev, telo, oko, tecky, nahoda, mix, omez, rgb, css, smes, TAU };
})();
