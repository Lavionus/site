/* ============================================================
   KARIBIK_VECI – předkreslené věci na mapě (palmy, skály, domky, loď)
   a život kolem: delfíni, velryba, želva, manta, hejna, ptáci.
   Obrázky se kreslí jednou pro danou velikost políčka, do scény se jen kopírují.
   ============================================================ */
(function () {
'use strict';
const { platno, hl, lerp, clamp, nahoda } = window.KARIBIK_MAPA;
const PI = Math.PI;
let sklad = new Map(), skladU = 0;
/* obrázek w×h políček se středem v bodě (0, 0); u = bodů na políčko */
function obrazek(klic, u, w, h, f) {
  if (u !== skladU) { sklad.clear(); skladU = u; }
  let o = sklad.get(klic); if (o) return o;
  const p = platno(w * u, h * u), c = p.getContext('2d'); c.translate(p.width / 2, p.height / 2); c.scale(u, u); c.lineCap = c.lineJoin = 'round'; f(c); o = { p, x: -p.width / 2, y: -p.height / 2 }; sklad.set(klic, o); return o;
}
const poloz = (ctx, o, x, y) => ctx.drawImage(o.p, Math.round(x + o.x), Math.round(y + o.y));
const cara = (c, body, zavri) => { c.beginPath(); body.forEach((b, i) => c[i ? 'lineTo' : 'moveTo'](b[0], b[1])); if (zavri) c.closePath(); };
const stin = (c, x, y, rx, ry, a = 0.30) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(8,28,30,${a})`); g.addColorStop(0.6, `rgba(8,28,30,${a * 0.75})`); g.addColorStop(1, 'rgba(8,28,30,0)'); c.save(); c.translate(x, y); c.scale(rx, ry); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); };

/* ---------- palma: 5 podob × 12 fází houpání ---------- */
const FAZI = 12;
function palma(ctx, x, y, u, h, kyv, kokos) {
  const typ = Math.floor(h * 5), f = clamp(Math.round((kyv + 1) / 2 * (FAZI - 1)), 0, FAZI - 1);
  poloz(ctx, obrazek('palma' + typ + '_' + f + (kokos ? 'k' : ''), u, 2.4, 2.4, c => {
    const r = nahoda(typ * 77 + 5), sw = f / (FAZI - 1) * 2 - 1, nakl = (r() - 0.35) * 0.42, vx = nakl + sw * 0.055, vy = -0.52 - r() * 0.10;
    stin(c, 0.34, 0.42, 0.52, 0.20, 0.34);
    // kmen: k vršku se ztenčuje, prstence po opadaných listech
    for (let i = 0; i <= 26; i++) { const t = i / 26, px = lerp(-0.02, vx, t * t * 0.4 + t * 0.6), py = lerp(0.36, vy, t), w = lerp(0.062, 0.036, t); c.fillStyle = i % 2 ? '#8a6b45' : '#a5855a'; c.beginPath(); c.ellipse(px, py, w, 0.030, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(48,30,14,.35)'; c.beginPath(); c.ellipse(px + w * 0.45, py, w * 0.5, 0.026, 0, 0, 7); c.fill(); }
    const n = 9 + (typ % 3), listy = []; for (let i = 0; i < n; i++) listy.push({ a: i / n * 2 * PI + r() * 0.5, d: 0.50 + r() * 0.16, z: r() }); listy.sort((a, b) => Math.sin(a.a) - Math.sin(b.a));
    for (const l of listy) {
      const a = l.a + sw * 0.07, kx = vx + Math.cos(a) * l.d, ky = vy + Math.sin(a) * l.d * 0.62 + 0.17, mx = vx + Math.cos(a) * l.d * 0.55, my = vy + Math.sin(a) * l.d * 0.34 - 0.13, sv = clamp(0.5 - (Math.cos(a) + Math.sin(a)) * 0.30, 0, 1);
      const bod = t => [(1 - t) * (1 - t) * vx + 2 * t * (1 - t) * mx + t * t * kx, (1 - t) * (1 - t) * vy + 2 * t * (1 - t) * my + t * t * ky];
      for (const vr of [0, 1]) {
        c.strokeStyle = vr ? `rgb(${lerp(64, 138, sv) | 0},${lerp(128, 188, sv) | 0},${lerp(52, 72, sv) | 0})` : `rgb(${lerp(20, 44, sv) | 0},${lerp(72, 108, sv) | 0},${lerp(38, 46, sv) | 0})`; c.lineWidth = vr ? 0.017 : 0.034; c.beginPath();
        for (let t = 0.10; t < 1; t += 0.062) { const b = bod(t), b2 = bod(Math.min(1, t + 0.03)), dx = b2[0] - b[0], dy = b2[1] - b[1], D = Math.hypot(dx, dy) || 1, dl = 0.15 * Math.sin(PI * Math.min(1, t * 0.85 + 0.12)); for (const s of [-1, 1]) { if (vr && s > 0 === sv > 0.5) continue; c.moveTo(b[0], b[1]); c.lineTo(b[0] + (dx * 0.75 - dy * s * 0.75) / D * dl, b[1] + (dy * 0.75 + dx * s * 0.75) / D * dl + dl * 0.30); } }
        c.stroke();
      }
      c.strokeStyle = 'rgba(196,206,110,.75)'; c.lineWidth = 0.014; c.beginPath(); c.moveTo(vx, vy); c.quadraticCurveTo(mx, my, kx, ky); c.stroke();
    }
    if (kokos) for (const [dx, dy] of [[-0.06, 0.05], [0.055, 0.065], [0, 0.095]]) { c.fillStyle = '#4d3018'; c.beginPath(); c.arc(vx + dx, vy + dy, 0.052, 0, 7); c.fill(); c.fillStyle = '#9a6c3c'; c.beginPath(); c.arc(vx + dx - 0.016, vy + dy - 0.018, 0.020, 0, 7); c.fill(); }
  }), x, y);
}

/* ---------- skály, chýše, vrak, sopka, přístav ---------- */
function kamen(c, body, tm, sv, hrana) {             // hranatý kámen: tmavé tělo, osvětlené plošky vlevo nahoře
  cara(c, body, true); c.fillStyle = tm; c.fill(); c.save(); c.clip(); const [a, b, d] = sv; c.fillStyle = a; cara(c, hrana[0], true); c.fill(); c.fillStyle = b; cara(c, hrana[1], true); c.fill(); if (hrana[2]) { c.fillStyle = d; cara(c, hrana[2], true); c.fill(); } c.restore();
}
const VECI = {
  cerna: [1.5, 1.4, c => { stin(c, 0.16, 0.24, 0.56, 0.22, 0.42);
    kamen(c, [[-0.40, 0.24], [-0.36, -0.06], [-0.24, -0.26], [-0.04, -0.42], [0.16, -0.34], [0.33, -0.10], [0.40, 0.22], [0.12, 0.32], [-0.20, 0.32]], '#17191d', ['#3a4048', '#565e69', '#262a30'], [[[-0.36, -0.06], [-0.24, -0.26], [-0.04, -0.42], [-0.02, -0.12], [-0.16, 0.06]], [[-0.24, -0.26], [-0.04, -0.42], [0.16, -0.34], [0.02, -0.20]], [[0.02, -0.20], [0.16, -0.34], [0.33, -0.10], [0.16, 0.02]]]);
    c.strokeStyle = 'rgba(150,164,180,.6)'; c.lineWidth = 0.016; cara(c, [[-0.36, -0.06], [-0.24, -0.26], [-0.04, -0.42], [0.16, -0.34]]); c.stroke(); kamen(c, [[0.30, 0.30], [0.34, 0.14], [0.47, 0.12], [0.53, 0.28], [0.42, 0.34]], '#202328', ['#454c55', '#59616c'], [[[0.34, 0.14], [0.47, 0.12], [0.42, 0.22]], [[0.34, 0.14], [0.42, 0.10], [0.47, 0.12]]]); }],
  lebka: [1.5, 1.5, c => { stin(c, 0.16, 0.30, 0.55, 0.20, 0.40); const g = c.createLinearGradient(-0.4, -0.5, 0.4, 0.4); g.addColorStop(0, '#f0e8d4'); g.addColorStop(0.55, '#c9bda2'); g.addColorStop(1, '#877a62'); c.fillStyle = g;
    c.beginPath(); c.moveTo(-0.40, -0.06); c.bezierCurveTo(-0.44, -0.50, 0.44, -0.50, 0.40, -0.04); c.bezierCurveTo(0.40, 0.10, 0.27, 0.10, 0.25, 0.20); c.lineTo(0.22, 0.36); c.lineTo(-0.22, 0.36); c.lineTo(-0.25, 0.20); c.bezierCurveTo(-0.27, 0.10, -0.40, 0.10, -0.40, -0.06); c.fill();
    c.fillStyle = '#1d1712'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.17, -0.05, 0.105, 0.12, s * 0.25, 0, 7); c.fill(); } cara(c, [[0, 0.07], [-0.05, 0.17], [0.05, 0.17]], true); c.fill(); c.strokeStyle = '#3a3024'; c.lineWidth = 0.022; for (const q of [-0.13, -0.045, 0.045, 0.13]) { c.beginPath(); c.moveTo(q, 0.25); c.lineTo(q, 0.35); c.stroke(); }
    c.strokeStyle = 'rgba(70,56,38,.5)'; c.lineWidth = 0.014; cara(c, [[0.10, -0.38], [0.15, -0.30], [0.11, -0.25], [0.20, -0.20]]); c.stroke(); c.fillStyle = 'rgba(74,112,54,.75)'; for (const [x, y, r] of [[-0.30, 0.30, 0.07], [0.29, 0.31, 0.06], [-0.05, -0.39, 0.05], [0.06, -0.38, 0.035]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }],
  pramen: [1.4, 1.2, c => { stin(c, 0.05, 0.12, 0.52, 0.34, 0.25); const g = c.createRadialGradient(-0.05, 0, 0, 0, 0.04, 0.42); g.addColorStop(0, '#0f6f9a'); g.addColorStop(0.7, '#3fb2d6'); g.addColorStop(1, '#9be8ea'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0.05, 0.37, 0.23, 0, 0, 7); c.fill();
    for (let i = 0; i < 13; i++) { const a = i / 13 * 2 * PI, r = 0.055 + 0.028 * ((i * 7) % 3), x = Math.cos(a) * 0.40, y = 0.05 + Math.sin(a) * 0.255; c.fillStyle = '#6b665b'; c.beginPath(); c.ellipse(x, y, r * 1.25, r, 0, 0, 7); c.fill(); c.fillStyle = '#a9a18f'; c.beginPath(); c.ellipse(x - r * 0.25, y - r * 0.3, r * 0.8, r * 0.55, 0, 0, 7); c.fill(); }
    c.strokeStyle = '#4e8a3c'; c.lineWidth = 0.022; for (let i = 0; i < 16; i++) { const a = 3.4 + i * 0.15, x = Math.cos(a) * 0.45, y = 0.03 + Math.sin(a) * 0.29; c.beginPath(); c.moveTo(x, y + 0.03); c.quadraticCurveTo(x + 0.01, y - 0.05, x + (i % 3 - 1) * 0.05, y - 0.13 - (i % 2) * 0.04); c.stroke(); } }],
  sopka: [2.6, 2.4, c => { stin(c, 0.26, 0.40, 0.98, 0.34, 0.42); const body = [[-0.92, 0.42], [-0.62, 0.14], [-0.40, -0.24], [-0.24, -0.58], [0.20, -0.58], [0.38, -0.22], [0.64, 0.14], [0.94, 0.42], [0.4, 0.56], [-0.4, 0.56]]; c.beginPath(); c.moveTo(-0.92, 0.42); c.quadraticCurveTo(-0.44, 0.10, -0.25, -0.58); c.lineTo(0.21, -0.58); c.quadraticCurveTo(0.42, 0.10, 0.94, 0.42); c.quadraticCurveTo(0, 0.70, -0.92, 0.42); const g = c.createLinearGradient(-0.7, 0, 0.7, 0.1); g.addColorStop(0, '#b0906a'); g.addColorStop(0.42, '#87694c'); g.addColorStop(0.75, '#57412f'); g.addColorStop(1, '#42301f'); c.fillStyle = g; c.fill(); c.save(); c.clip();
    c.lineWidth = 0.028; for (let i = 0; i < 13; i++) { const q = i / 12 * 2 - 1; c.strokeStyle = i % 2 ? 'rgba(40,26,18,.34)' : 'rgba(220,190,150,.16)'; c.beginPath(); c.moveTo(q * 0.23, -0.55); c.quadraticCurveTo(q * 0.36, 0, q * 0.98 + (i % 3 - 1) * 0.05, 0.6); c.stroke(); } c.fillStyle = 'rgba(66,112,52,.85)'; for (let i = 0; i < 34; i++) { const q = i / 33 * 2 - 1; c.beginPath(); c.arc(q * 0.92, 0.45 + 0.10 * Math.cos(q * 1.6) + (i % 3) * 0.022, 0.07 + (i % 4) * 0.014, 0, 7); c.fill(); } c.restore();
    c.fillStyle = '#2c1c14'; c.beginPath(); c.ellipse(-0.02, -0.57, 0.235, 0.080, 0, 0, 7); c.fill(); const l = c.createRadialGradient(-0.02, -0.55, 0, -0.02, -0.55, 0.2); l.addColorStop(0, '#ffd270'); l.addColorStop(0.5, '#ec5a24'); l.addColorStop(1, 'rgba(150,30,10,0)'); c.save(); c.translate(0, -0.40); c.scale(1, 0.30); c.translate(0, 0); c.fillStyle = l; c.beginPath(); c.arc(-0.02, -0.55, 0.2, 0, 7); c.fill(); c.restore(); }],
  jamka: [1, 0.9, c => { c.fillStyle = '#c9a56a'; for (let i = 0; i < 9; i++) { const a = i / 9 * 2 * PI; c.beginPath(); c.arc(Math.cos(a) * 0.25, 0.08 + Math.sin(a) * 0.14, 0.08 + (i % 3) * 0.018, 0, 7); c.fill(); } const g = c.createRadialGradient(0.02, 0.12, 0, 0, 0.08, 0.24); g.addColorStop(0, '#1f140b'); g.addColorStop(1, '#6d4d2c'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0.08, 0.23, 0.12, 0, 0, 7); c.fill(); }],
};
function chyse(c, hotova) {
  stin(c, 0.18, 0.28, 0.60, 0.22, 0.38); c.fillStyle = hotova ? '#6b563f' : '#8d6b45'; c.fillRect(-0.29, -0.04, 0.58, 0.32); c.strokeStyle = 'rgba(40,24,12,.5)'; c.lineWidth = 0.016; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(-0.27 + i * 0.067, -0.02); c.lineTo(-0.27 + i * 0.067, 0.28); c.stroke(); }
  c.fillStyle = '#20160e'; c.fillRect(-0.065, 0.06, 0.14, 0.22);
  const g = c.createLinearGradient(-0.4, -0.4, 0.4, 0.1); g.addColorStop(0, hotova ? '#b7a67c' : '#e6c67e'); g.addColorStop(1, hotova ? '#7d6d4a' : '#9a7436'); c.fillStyle = g; cara(c, [[-0.47, 0.06], [-0.30, -0.18], [-0.16, -0.40], [0.18, -0.40], [0.32, -0.16], [0.47, 0.06]], true); c.fill();
  c.strokeStyle = 'rgba(84,58,22,.45)'; c.lineWidth = 0.014; for (let i = 0; i < 22; i++) { const q = i / 21; c.beginPath(); c.moveTo(lerp(-0.16, 0.18, q), -0.40); c.lineTo(lerp(-0.47, 0.47, q), 0.05 + (i % 3) * 0.025); c.stroke(); } c.fillStyle = 'rgba(255,238,190,.35)'; cara(c, [[-0.16, -0.40], [0.18, -0.40], [0.19, -0.36], [-0.18, -0.36]], true); c.fill();
}
function vrak(c, hotovy) {
  c.save(); c.rotate(-0.30); c.globalAlpha = hotovy ? 0.62 : 1; const g = c.createRadialGradient(0, 0.05, 0, 0, 0.05, 0.75); g.addColorStop(0, 'rgba(8,40,58,.55)'); g.addColorStop(1, 'rgba(8,40,58,0)'); c.save(); c.scale(1, 0.5); c.fillStyle = g; c.beginPath(); c.arc(0, 0.05, 0.75, 0, 7); c.fill(); c.restore();
  c.fillStyle = '#3f2a1a'; c.beginPath(); c.moveTo(-0.56, -0.05); c.quadraticCurveTo(-0.50, 0.20, -0.10, 0.22); c.quadraticCurveTo(0.32, 0.24, 0.56, -0.06); c.lineTo(0.40, -0.11); c.lineTo(0.30, -0.02); c.lineTo(0.12, -0.12); c.lineTo(-0.06, -0.04); c.lineTo(-0.30, -0.15); c.closePath(); c.fill();
  c.strokeStyle = '#6d4c30'; c.lineWidth = 0.026; for (const q of [0.02, 0.08, 0.14]) { c.beginPath(); c.moveTo(-0.50 + q, q); c.quadraticCurveTo(0, 0.12 + q * 0.8, 0.46 - q, q - 0.02); c.stroke(); } c.strokeStyle = '#24170d'; c.lineWidth = 0.040; for (let i = 0; i < 5; i++) { const x = -0.34 + i * 0.16; c.beginPath(); c.moveTo(x, 0.10); c.quadraticCurveTo(x - 0.02, -0.06, x + 0.03, -0.20 - (i % 2) * 0.06); c.stroke(); }
  c.strokeStyle = '#4b3220'; c.lineWidth = 0.052; c.beginPath(); c.moveTo(-0.04, 0.06); c.lineTo(0.18, -0.60); c.stroke(); c.lineWidth = 0.026; c.beginPath(); c.moveTo(-0.03, -0.38); c.lineTo(0.36, -0.30); c.stroke(); c.fillStyle = 'rgba(226,214,186,.88)'; c.beginPath(); c.moveTo(0.0, -0.37); c.quadraticCurveTo(0.20, -0.24, 0.34, -0.30); c.lineTo(0.28, -0.10); c.lineTo(0.20, -0.20); c.lineTo(0.11, -0.05); c.closePath(); c.fill(); c.restore(); c.globalAlpha = 1;
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 0.022; for (const [x, y, r] of [[-0.35, 0.27, 0.16], [0.12, 0.20, 0.20], [0.46, 0.02, 0.12]]) { c.beginPath(); c.ellipse(x, y, r, r * 0.3, -0.25, 0.2, 2.9); c.stroke(); }
}
function utes(c, typ) {
  const r = nahoda(typ * 31 + 3); for (let i = 0; i < 26; i++) { const a = r() * 2 * PI, q = Math.sqrt(r()) * 0.40, R = 0.05 + r() * 0.08, x = Math.cos(a) * q, y = Math.sin(a) * q * 0.8, b = [['#b9624e', '#ef9c7e'], ['#c98a45', '#f3c982'], ['#8c5a78', '#d190b4'], ['#6f6a52', '#b3ab86']][i % 4]; c.fillStyle = 'rgba(8,52,70,.30)'; c.beginPath(); c.arc(x + 0.03, y + 0.045, R * 1.1, 0, 7); c.fill(); c.fillStyle = b[0]; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); c.fillStyle = b[1]; for (let k = 0; k < 6; k++) { const f = r() * 7, s = r() * R * 0.75; c.beginPath(); c.arc(x + Math.cos(f) * s - R * 0.18, y + Math.sin(f) * s - R * 0.2, R * 0.20, 0, 7); c.fill(); } }
}
function domek(c, x, y, s, strecha, tma) {
  stin(c, x + 0.05 * s, y + 0.20 * s, 0.30 * s, 0.09 * s, 0.35); c.fillStyle = '#fbf0d8'; c.fillRect(x - 0.20 * s, y - 0.10 * s, 0.40 * s, 0.30 * s); c.fillStyle = 'rgba(120,90,60,.28)'; c.fillRect(x + 0.06 * s, y - 0.10 * s, 0.14 * s, 0.30 * s);
  const g = c.createLinearGradient(x - 0.2 * s, y - 0.3 * s, x + 0.25 * s, y); g.addColorStop(0, strecha[0]); g.addColorStop(1, strecha[1]); c.fillStyle = g; cara(c, [[x - 0.27 * s, y - 0.06 * s], [x - 0.12 * s, y - 0.32 * s], [x + 0.12 * s, y - 0.32 * s], [x + 0.27 * s, y - 0.06 * s]], true); c.fill();
  c.fillStyle = tma ? '#ffd673' : '#4c6b7c'; c.fillRect(x - 0.13 * s, y, 0.075 * s, 0.09 * s); c.fillRect(x + 0.05 * s, y, 0.075 * s, 0.09 * s); c.fillStyle = '#5b3b22'; c.fillRect(x - 0.035 * s, y + 0.04 * s, 0.07 * s, 0.16 * s);
}
function pristavTelo(c, dx, dy, tma) {                // molo míří k vodě (dx, dy)
  c.save(); c.rotate(Math.atan2(dy, dx)); c.fillStyle = 'rgba(8,40,54,.35)'; c.fillRect(0.30, -0.02, 0.62, 0.20); c.fillStyle = '#8b683f'; c.fillRect(0.10, -0.085, 0.80, 0.17); c.strokeStyle = 'rgba(52,32,14,.65)'; c.lineWidth = 0.014; for (let i = 0; i < 15; i++) { c.beginPath(); c.moveTo(0.13 + i * 0.055, -0.085); c.lineTo(0.13 + i * 0.055, 0.085); c.stroke(); } c.fillStyle = '#4a3119'; for (const x of [0.38, 0.62, 0.87]) for (const y of [-0.10, 0.10]) { c.beginPath(); c.arc(x, y, 0.030, 0, 7); c.fill(); } c.restore();
  domek(c, -0.34, -0.10, 0.86, ['#e27a52', '#a8432e'], tma); domek(c, -0.08, 0.16, 0.92, ['#58a5a0', '#2b6f74'], tma); domek(c, -0.46, 0.30, 0.76, ['#e9b154', '#b27a28'], tma);
  // maják
  const mx = 0.26, my = 0.02; stin(c, mx + 0.10, my + 0.30, 0.24, 0.09, 0.42); const g = c.createLinearGradient(mx - 0.12, 0, mx + 0.12, 0); g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#ece6da'); g.addColorStop(1, '#a9a296'); c.save(); cara(c, [[mx - 0.115, my + 0.30], [mx - 0.066, my - 0.52], [mx + 0.066, my - 0.52], [mx + 0.115, my + 0.30]], true); c.fillStyle = g; c.fill(); c.clip(); c.fillStyle = 'rgba(200,42,38,.88)'; for (const y of [0.10, -0.16, -0.42]) c.fillRect(mx - 0.2, my + y, 0.4, 0.13); c.fillStyle = 'rgba(30,20,20,.18)'; c.fillRect(mx + 0.03, -1, 0.2, 2); c.restore();
  c.fillStyle = '#3a3a42'; c.fillRect(mx - 0.095, my - 0.555, 0.19, 0.035); c.fillStyle = tma ? '#fff0b0' : '#9fc4cc'; c.fillRect(mx - 0.055, my - 0.68, 0.11, 0.125); c.fillStyle = '#c02c26'; cara(c, [[mx - 0.085, my - 0.68], [mx, my - 0.80], [mx + 0.085, my - 0.68]], true); c.fill();
}
function truhla(c) {
  stin(c, 0.06, 0.18, 0.42, 0.16, 0.45); c.fillStyle = '#7d4d20'; c.fillRect(-0.28, -0.06, 0.56, 0.28); c.fillStyle = '#5c3614'; c.fillRect(0.12, -0.06, 0.16, 0.28); c.fillStyle = '#6d4119'; c.beginPath(); c.moveTo(-0.28, -0.12); c.lineTo(-0.24, -0.38); c.quadraticCurveTo(0, -0.46, 0.24, -0.38); c.lineTo(0.28, -0.12); c.closePath(); c.fill(); const g = c.createRadialGradient(-0.05, -0.12, 0, 0, -0.08, 0.3); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, '#f8c63c'); g.addColorStop(1, '#c48a18'); c.fillStyle = g; c.beginPath(); c.ellipse(0, -0.08, 0.27, 0.095, 0, 0, 7); c.fill(); c.fillStyle = '#ffe98c'; for (let i = 0; i < 14; i++) { c.beginPath(); c.ellipse(-0.22 + i * 0.034, -0.10 - (i % 3) * 0.024, 0.030, 0.019, 0, 0, 7); c.fill(); } c.strokeStyle = '#d3a945'; c.lineWidth = 0.028; for (const x of [-0.18, 0.18]) { c.beginPath(); c.moveTo(x, -0.04); c.lineTo(x, 0.22); c.stroke(); } c.fillStyle = '#d3a945'; c.fillRect(-0.045, 0.0, 0.09, 0.10);
}

/* ---------- loď shora: trup je předkreslený (příď míří doprava), plachty se natáčejí podle větru ---------- */
function trup(c) {
  c.fillStyle = '#4b2c16'; c.beginPath(); c.moveTo(0.66, 0); c.bezierCurveTo(0.44, -0.20, 0.10, -0.235, -0.46, -0.185); c.quadraticCurveTo(-0.55, 0, -0.46, 0.185); c.bezierCurveTo(0.10, 0.235, 0.44, 0.20, 0.66, 0); c.fill(); const g = c.createLinearGradient(0, -0.2, 0, 0.2); g.addColorStop(0, '#d9a870'); g.addColorStop(0.5, '#c08a52'); g.addColorStop(1, '#93612f'); c.fillStyle = g; c.beginPath(); c.moveTo(0.57, 0); c.bezierCurveTo(0.38, -0.155, 0.10, -0.185, -0.43, -0.145); c.quadraticCurveTo(-0.49, 0, -0.43, 0.145); c.bezierCurveTo(0.10, 0.185, 0.38, 0.155, 0.57, 0); c.fill();
  c.save(); c.clip(); c.strokeStyle = 'rgba(80,46,18,.40)'; c.lineWidth = 0.010; for (let y = -0.16; y <= 0.17; y += 0.036) { c.beginPath(); c.moveTo(-0.5, y); c.lineTo(0.6, y * 0.7); c.stroke(); } c.fillStyle = 'rgba(84,48,20,.40)'; c.fillRect(-0.50, -0.2, 0.15, 0.4); c.restore();
  c.fillStyle = '#6b4322'; c.fillRect(0.12, -0.06, 0.13, 0.12); c.strokeStyle = '#3a2210'; c.lineWidth = 0.012; c.strokeRect(0.12, -0.06, 0.13, 0.12); c.beginPath(); c.moveTo(0.185, -0.06); c.lineTo(0.185, 0.06); c.moveTo(0.12, 0); c.lineTo(0.25, 0); c.stroke(); c.strokeStyle = '#5d3a1c'; c.lineWidth = 0.028; c.beginPath(); c.moveTo(0.60, 0); c.lineTo(0.86, 0); c.stroke(); c.strokeStyle = '#e9c88f'; c.lineWidth = 0.012; c.beginPath(); c.moveTo(0.64, 0); c.bezierCurveTo(0.44, -0.185, 0.10, -0.218, -0.46, -0.170); c.stroke(); c.fillStyle = '#d7b06a'; c.beginPath(); c.arc(-0.42, 0, 0.034, 0, 7); c.fill(); c.strokeStyle = '#4b2c16'; c.lineWidth = 0.010; c.beginPath(); c.arc(-0.42, 0, 0.034, 0, 7); c.stroke();
}
function plachta(ctx, x, s, uhel, vyduti) {           // ráhno a vydutá plachta při pohledu shora
  ctx.save(); ctx.translate(x, 0); ctx.rotate(uhel); const g = ctx.createLinearGradient(0, 0, vyduti, 0); g.addColorStop(0, '#d9cfb8'); g.addColorStop(0.55, '#fffaf0'); g.addColorStop(1, '#efe5cf'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -s); ctx.bezierCurveTo(vyduti * 1.25, -s * 0.72, vyduti * 1.25, s * 0.72, 0, s); ctx.quadraticCurveTo(vyduti * 0.25, 0, 0, -s); ctx.fill(); ctx.strokeStyle = 'rgba(120,96,60,.45)'; ctx.lineWidth = s * 0.035; for (const q of [-0.45, 0, 0.45]) { ctx.beginPath(); ctx.moveTo(vyduti * 0.12, q * s); ctx.lineTo(vyduti * (0.94 - q * q), q * s * 0.92); ctx.stroke(); } ctx.strokeStyle = '#4b2c16'; ctx.lineWidth = s * 0.10; ctx.beginPath(); ctx.moveTo(0, -s * 1.04); ctx.lineTo(0, s * 1.04); ctx.stroke(); ctx.restore();
}
function lod(ctx, x, y, u, t, uhel, vitr, sila, noc) {
  const bob = Math.sin(t * 2.1) * u * 0.022 * (1 + sila * 2), naklon = Math.sin(t * 1.7) * 0.035 * (1 + sila * 3); ctx.save(); ctx.translate(x, y + bob);
  ctx.save(); ctx.translate(u * 0.10, u * 0.15); ctx.rotate(uhel + naklon); ctx.fillStyle = 'rgba(4,28,48,.30)'; ctx.beginPath(); ctx.ellipse(0.05 * u, 0, 0.66 * u, 0.27 * u, 0, 0, 7); ctx.fill(); ctx.restore();
  ctx.rotate(uhel + naklon); const o = obrazek('trup', u, 2, 0.7, trup); ctx.drawImage(o.p, o.x, o.y);
  const rel = Math.atan2(Math.sin(vitr - uhel), Math.cos(vitr - uhel)), nat = clamp(rel * 0.45, -0.95, 0.95), sil = 0.13 + 0.05 * Math.cos(rel) + 0.012 * Math.sin(t * 2.6) + 0.03 * sila, vz = Math.cos(rel) < -0.55 ? 0.55 : 1;
  ctx.scale(u, u); ctx.strokeStyle = 'rgba(60,38,20,.55)'; ctx.lineWidth = 0.010; ctx.beginPath(); ctx.moveTo(0.84, 0); ctx.lineTo(0.27, 0); ctx.stroke(); ctx.fillStyle = 'rgba(255,250,238,.95)'; ctx.beginPath(); ctx.moveTo(0.82, 0); ctx.quadraticCurveTo(0.56, (rel >= 0 ? 1 : -1) * 0.17 * vz, 0.33, (rel >= 0 ? 1 : -1) * 0.05); ctx.closePath(); ctx.fill();
  plachta(ctx, -0.20, 0.25, nat, sil * vz); plachta(ctx, 0.20, 0.31, nat, sil * 1.18 * vz); ctx.fillStyle = '#3a2210'; for (const q of [-0.20, 0.20]) { ctx.beginPath(); ctx.arc(q, 0, 0.030, 0, 7); ctx.fill(); }
  if (noc > 0.1) { ctx.fillStyle = `rgba(255,214,120,${noc})`; ctx.beginPath(); ctx.arc(-0.47, 0, 0.040, 0, 7); ctx.fill(); }
  // vlajka ukazuje, kam fouká
  ctx.translate(0.20, 0); ctx.rotate(vitr - uhel - naklon); const f1 = Math.sin(t * 8) * 0.030, f2 = Math.sin(t * 8 - 1.4) * 0.045; ctx.fillStyle = '#c4231d'; ctx.beginPath(); ctx.moveTo(0, -0.030); ctx.quadraticCurveTo(0.12, -0.05 + f1, 0.26, -0.03 + f2); ctx.lineTo(0.25, 0.045 + f2); ctx.quadraticCurveTo(0.12, 0.04 + f1, 0, 0.035); ctx.fill(); ctx.restore();
}
function kapitan(ctx, x, y, u, t, jde, vlevo) {
  const k = jde ? Math.sin(t * 13) : 0, dy = -Math.abs(k) * 0.035; ctx.save(); ctx.translate(x, y); ctx.scale(u, u); stin(ctx, 0.05, 0.26, 0.20, 0.07, 0.42); if (vlevo) ctx.scale(-1, 1); ctx.translate(0, dy); ctx.lineCap = 'round';
  ctx.strokeStyle = '#2d2a3a'; ctx.lineWidth = 0.075; ctx.beginPath(); ctx.moveTo(-0.045, 0.10); ctx.lineTo(-0.05 + k * 0.05, 0.245 - dy); ctx.moveTo(0.045, 0.10); ctx.lineTo(0.05 - k * 0.05, 0.245 - dy); ctx.stroke(); ctx.fillStyle = '#23385f'; ctx.beginPath(); ctx.moveTo(-0.115, -0.09); ctx.quadraticCurveTo(0, -0.13, 0.115, -0.09); ctx.lineTo(0.13, 0.15); ctx.quadraticCurveTo(0, 0.185, -0.13, 0.15); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#f3ead6'; ctx.fillRect(-0.032, -0.10, 0.064, 0.24); ctx.fillStyle = '#d9b04c'; ctx.fillRect(-0.125, 0.055, 0.25, 0.030);
  ctx.strokeStyle = '#23385f'; ctx.lineWidth = 0.060; ctx.beginPath(); ctx.moveTo(-0.105, -0.055); ctx.lineTo(-0.15 - k * 0.03, 0.07); ctx.moveTo(0.105, -0.055); ctx.lineTo(0.15 + k * 0.03, 0.07); ctx.stroke(); ctx.fillStyle = '#eec199'; ctx.beginPath(); ctx.arc(0, -0.175, 0.090, 0, 7); ctx.fill(); ctx.fillStyle = '#6b4423'; ctx.beginPath(); ctx.arc(0, -0.14, 0.075, 0.2, PI - 0.2); ctx.fill();
  ctx.fillStyle = '#17161c'; ctx.beginPath(); ctx.moveTo(-0.19, -0.19); ctx.quadraticCurveTo(-0.10, -0.37, 0, -0.33); ctx.quadraticCurveTo(0.10, -0.37, 0.19, -0.19); ctx.quadraticCurveTo(0, -0.245, -0.19, -0.19); ctx.fill(); ctx.strokeStyle = '#d9b04c'; ctx.lineWidth = 0.016; ctx.beginPath(); ctx.moveTo(-0.18, -0.195); ctx.quadraticCurveTo(0, -0.25, 0.18, -0.195); ctx.stroke(); ctx.restore();
}

/* ============================================================
   ŽIVOT V MOŘI A NAD NÍM – souřadnice v políčkách
   ============================================================ */
const UKAZY = [
  { id: 'delfini', e: '🐬', n: 'Delfíni', kde: 'volné moře za dne', w: 5, hl: [0, 1], den: 1, d: 17 },
  { id: 'zelva', e: '🐢', n: 'Mořská želva', kde: 'mělčiny za dne', w: 5, hl: [2], den: 1, d: 24 },
  { id: 'manta', e: '🪽', n: 'Manta', kde: 'moře kolem ostrovů', w: 4, hl: [1, 2], den: 0, d: 22 },
  { id: 'hejno', e: '🐠', n: 'Hejno útesových ryb', kde: 'mělčiny za dne', w: 5, hl: [2], den: 1, d: 20 },
  { id: 'letouni', e: '🐟', n: 'Létající ryby', kde: 'hlubina', w: 3, hl: [0], den: 1, d: 6 },
  { id: 'velryba', e: '🐋', n: 'Keporkak', kde: 'jen nad hlubinou', w: 1.8, hl: [0], den: 0, d: 26 },
  { id: 'papousci', e: '🦜', n: 'Papoušci ara', kde: 'nad ostrovy za dne', w: 3, den: 1, vzduch: 1, d: 16 },
  { id: 'plamenaci', e: '🦩', n: 'Plameňáci v letu', kde: 'za úsvitu a soumraku', w: 5, sero: 1, vzduch: 1, d: 24 },
  { id: 'svetelka', e: '✨', n: 'Světélkující moře', kde: 'za tmy v brázdě lodi', noc: 1 },
  { id: 'duha', e: '🌈', n: 'Duha', kde: 'po bouři za dne' },
];
function vytvorZivot(K, svet) {
  const W = K.W, H = K.H, typ = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? -1 : svet.typ[(y | 0) * W + (x | 0)], rnd = (a, b) => a + Math.random() * (b - a); let zije = [], dalsi = 9;
  function zrod(id, x, y, t) {
    const U = UKAZY.find(u => u.id === id), a = rnd(0, 2 * PI), z = { id, U, x, y, a, a0: a, t0: t, d: U.d * rnd(0.9, 1.2), f: rnd(0, 6), v: { delfini: 0.9, zelva: 0.22, manta: 0.42, hejno: 0.30, letouni: 1.9, velryba: 0.16, papousci: 1.5, plamenaci: 1.25 }[id], kruh: 0 };
    z.clenu = id === 'hejno' ? 26 : id === 'delfini' ? 4 : id === 'letouni' ? 7 : id === 'papousci' ? 3 : id === 'plamenaci' ? 9 : 1; z.cl = Array.from({ length: z.clenu }, () => ({ x: rnd(-1, 1), y: rnd(-1, 1), f: rnd(0, 6), v: rnd(0.8, 1.2) })); zije.push(z); return z;
  }
  function krok(t, dt, okno, stavy) {                 // okno: {x0,y0,x1,y1}, stavy: {tma, sero, sila, videno}
    zije = zije.filter(z => t - z.t0 < z.d && z.x > -4 && z.y > -4 && z.x < W + 4 && z.y < H + 4);
    for (const z of zije) {
      z.a = z.a0 + Math.sin(t * 0.35 + z.f) * 0.35; const nx = z.x + Math.cos(z.a) * z.v * dt, ny = z.y + Math.sin(z.a) * z.v * dt;
      if (!z.U.vzduch) { const px = z.x + Math.cos(z.a) * 0.9, py = z.y + Math.sin(z.a) * 0.9, q = typ(px, py); if (!z.U.hl.includes(q) && !(z.id !== 'zelva' && q >= 0 && q <= (z.id === 'hejno' ? 2 : 1))) { z.a0 += dt * 1.9; if (typ(nx, ny) > 2 || typ(nx, ny) < 0) continue; } } z.x = nx; z.y = ny;
    }
    if ((dalsi -= dt) > 0 || zije.length >= 4 || stavy.sila > 0.4) return; dalsi = rnd(3, 8);
    for (let pokus = 0; pokus < 14; pokus++) {
      const x = rnd(okno.x0 + 1, okno.x1 - 1), y = rnd(okno.y0 + 1, okno.y1 - 1), q = typ(x, y); if (q < 0 || !stavy.videno[(y | 0) * W + (x | 0)]) continue;
      const mozne = UKAZY.filter(u => u.w && !zije.some(z => z.id === u.id) && (u.vzduch ? (u.id !== 'papousci' || q >= 4) : u.hl.includes(q)) && (!u.den || stavy.tma < 0.4) && (!u.sero || stavy.sero > 0.35)); if (!mozne.length) continue; let r = Math.random() * mozne.reduce((s, u) => s + u.w, 0); for (const u of mozne) if ((r -= u.w) <= 0) { zrod(u.id, x, y, t); break; } return;
    }
  }
  const sila = (z, t) => Math.min(1, (t - z.t0) / 1.6, (z.d - (t - z.t0)) / 2);
  function kresli(ctx, ox, oy, u, t, vzduch, tma) {
    for (const z of zije) if (!!z.U.vzduch === vzduch) { const a = sila(z, t); if (a <= 0) continue; ctx.save(); ctx.translate(ox + z.x * u, oy + z.y * u); KRES[z.id](ctx, u, t, z, a, tma); ctx.restore(); }
    ctx.globalAlpha = 1;
  }
  return { krok, kresli, zrod, get zije() { return zije; }, vymaz() { zije = []; dalsi = 1.5; } };
}
const KRES = {
  delfini(c, u, t, z, a) {                            // vyskakují v obloucích, pod vodou je vidět jen stín
    const L = u * 0.36, vl = Math.cos(z.a) < 0 ? -1 : 1, sx = Math.cos(z.a), sy = Math.sin(z.a);
    z.cl.forEach((d, i) => { const f = ((t - z.t0) * 0.42 * d.v + i * 0.31) % 1, skok = f < 0.46 ? f / 0.46 : -1, dx = (i - 1.5) * u * 0.42 * -vl + (skok >= 0 ? (skok - 0.5) * u * 0.75 * vl : 0), py = d.y * u * 0.50 + sy * u * 0.1; c.save(); c.translate(dx, py);
      if (skok < 0) { c.globalAlpha = 0.22 * a; c.fillStyle = '#0a3350'; c.beginPath(); c.ellipse(0, 0, L * 0.62, L * 0.17, Math.atan2(sy * 0.4, sx), 0, 7); c.fill(); }
      else { const v = Math.sin(skok * PI), n = (skok - 0.5) * 1.9; c.globalAlpha = 0.25 * a; c.fillStyle = '#062a44'; c.beginPath(); c.ellipse(0, u * 0.06, L * 0.55, L * 0.12, 0, 0, 7); c.fill(); for (const [q, s] of [[skok, -1], [1 - skok, 1]]) if (q < 0.30) { c.globalAlpha = (0.30 - q) * 2.8 * a; c.fillStyle = '#fff'; for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(s * vl * u * 0.10 + (k - 2.5) * L * 0.13, -Math.abs(Math.sin(k * 2.1)) * q * u * 0.55, L * 0.055, 0, 7); c.fill(); } }
        c.globalAlpha = a; c.translate(0, -v * u * 0.36); c.scale(vl, 1); c.rotate(n); const g = c.createLinearGradient(0, -L * 0.2, 0, L * 0.2); g.addColorStop(0, '#3f6076'); g.addColorStop(0.55, '#7d9fb2'); g.addColorStop(0.75, '#e4eef2'); c.fillStyle = g; c.beginPath(); c.moveTo(L * 0.78, L * 0.03); c.quadraticCurveTo(L * 0.52, -L * 0.13, L * 0.36, -L * 0.18); c.quadraticCurveTo(-L * 0.1, -L * 0.30, -L * 0.62, 0); c.lineTo(-L * 0.86, -L * 0.13); c.lineTo(-L * 0.78, L * 0.04); c.lineTo(-L * 0.88, L * 0.16); c.lineTo(-L * 0.58, L * 0.06); c.quadraticCurveTo(0, L * 0.24, L * 0.44, L * 0.12); c.closePath(); c.fill(); c.fillStyle = '#35546a'; c.beginPath(); c.moveTo(L * 0.05, -L * 0.21); c.lineTo(-L * 0.13, -L * 0.42); c.lineTo(-L * 0.19, -L * 0.18); c.fill(); c.beginPath(); c.moveTo(L * 0.22, L * 0.10); c.lineTo(L * 0.06, L * 0.30); c.lineTo(L * 0.05, L * 0.11); c.fill(); }
      c.restore(); });
  },
  velryba(c, u, t, z, a, tma) {
    const f = ((t - z.t0) % 13) / 13, L = u * 1.15; c.rotate(z.a); const nah = hl(0.05, 0.22, f) * (1 - hl(0.62, 0.78, f)); c.globalAlpha = (0.20 + 0.10 * nah) * a; c.fillStyle = '#04243c'; c.beginPath(); c.ellipse(0, 0, L * 0.92, L * 0.27, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(-L * 0.78, 0); c.quadraticCurveTo(-L * 1.05, -L * 0.10, -L * 1.22, -L * 0.34); c.quadraticCurveTo(-L * 1.12, 0, -L * 1.22, L * 0.34); c.quadraticCurveTo(-L * 1.05, L * 0.10, -L * 0.78, 0); c.fill(); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(L * 0.30, s * L * 0.2); c.quadraticCurveTo(L * 0.10, s * L * 0.62, -L * 0.22, s * L * 0.66 + Math.sin(t * 0.8) * L * 0.05); c.quadraticCurveTo(L * 0.02, s * L * 0.40, L * 0.02, s * L * 0.2); c.fill(); }
    if (nah > 0.02) {                          // hřbet nad hladinou, pěna jen tam, kde ho voda obtéká
      c.globalAlpha = nah * a; const g = c.createLinearGradient(0, -L * 0.2, 0, L * 0.2), q = 0.55 + 0.45 * nah; g.addColorStop(0, '#7d97a6'); g.addColorStop(0.45, '#435d70'); g.addColorStop(1, '#223644'); c.fillStyle = g; c.beginPath(); c.moveTo(L * 0.80 * q, 0); c.bezierCurveTo(L * 0.74 * q, -L * 0.17 * q, L * 0.10, -L * 0.21 * q, -L * 0.72 * q, -L * 0.015); c.lineTo(-L * 0.72 * q, L * 0.015); c.bezierCurveTo(L * 0.10, L * 0.21 * q, L * 0.74 * q, L * 0.17 * q, L * 0.80 * q, 0); c.fill();
      c.lineWidth = u * 0.035; for (const s of [-1, 1]) for (const [k, al] of [[1.18, 0.75], [1.55, 0.35]]) { c.strokeStyle = `rgba(255,255,255,${al})`; c.beginPath(); c.moveTo(L * 0.72 * q, s * L * 0.07 * k); c.bezierCurveTo(L * 0.35, s * L * 0.19 * k, -L * 0.15, s * L * 0.17 * k, -L * (0.45 + 0.25 * (k - 1)) * q, s * L * (0.11 + 0.10 * (k - 1)) * k + Math.sin(t * 2 + k * 5) * L * 0.012); c.stroke(); }
      c.fillStyle = '#1c2e3b'; c.beginPath(); c.moveTo(-L * 0.12, 0); c.quadraticCurveTo(-L * 0.20, -L * 0.05, -L * 0.33, -L * 0.012); c.lineTo(-L * 0.33, L * 0.012); c.quadraticCurveTo(-L * 0.20, L * 0.05, -L * 0.12, 0); c.fill(); c.strokeStyle = 'rgba(214,232,240,.35)'; c.lineWidth = u * 0.012; c.beginPath(); c.moveTo(L * 0.70 * q, -L * 0.04); c.quadraticCurveTo(L * 0.3, -L * 0.11, -L * 0.4, -L * 0.05); c.stroke();
    }
    if (f > 0.20 && f < 0.55) {                // vodotrysk: nahoru úzký, pak se rozplyne v obláček
      const q = (f - 0.20) / 0.35, st = Math.min(1, q * 5); c.rotate(-z.a); const bx = Math.cos(z.a) * L * 0.46, by = Math.sin(z.a) * L * 0.46;
      for (let i = 0; i < 34; i++) { const s = (i + 0.5) / 34, r1 = (i * 0.618) % 1 - 0.5, y = -s * st * u * 1.0 + q * q * u * 0.25, x = r1 * u * (0.05 + s * 0.42) * (0.5 + q) + q * u * 0.22 * s, r = u * (0.03 + 0.075 * s) * (0.7 + 0.9 * q); c.globalAlpha = 0.34 * a * Math.pow(1 - q, 1.3) * (1.1 - s * 0.5); c.fillStyle = '#f6fcff'; c.beginPath(); c.arc(bx + x, by + y, r, 0, 7); c.fill(); }
    }
  },
  zelva(c, u, t, z, a) {
    const L = u * 0.27, m = Math.sin(t * 1.9 + z.f); c.globalAlpha = 0.25 * a; c.fillStyle = '#063044'; c.beginPath(); c.ellipse(u * 0.10, u * 0.14, L, L * 0.75, z.a, 0, 7); c.fill(); c.globalAlpha = 0.94 * a; c.rotate(z.a); c.fillStyle = '#6f8f57'; for (const s of [-1, 1]) { c.save(); c.translate(L * 0.42, s * L * 0.48); c.rotate(s * (0.75 + m * 0.55)); c.beginPath(); c.ellipse(-L * 0.06, s * L * 0.42, L * 0.20, L * 0.56, 0, 0, 7); c.fill(); c.restore(); c.save(); c.translate(-L * 0.62, s * L * 0.40); c.rotate(s * (-0.7 - m * 0.3)); c.beginPath(); c.ellipse(0, s * L * 0.18, L * 0.13, L * 0.28, 0, 0, 7); c.fill(); c.restore(); } c.beginPath(); c.ellipse(L * 0.98, 0, L * 0.25, L * 0.18, 0, 0, 7); c.fill();
    const g = c.createRadialGradient(-L * 0.15, -L * 0.2, 0, 0, 0, L * 0.9); g.addColorStop(0, '#b99757'); g.addColorStop(0.7, '#7a6030'); g.addColorStop(1, '#4b3a1b'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, L * 0.84, L * 0.66, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(48,34,12,.65)'; c.lineWidth = u * 0.012; c.beginPath(); for (let i = -1; i <= 1; i++) { c.moveTo(i * L * 0.38 - L * 0.13, -L * 0.20); c.lineTo(i * L * 0.38 + L * 0.13, -L * 0.20); c.lineTo(i * L * 0.38 + L * 0.21, 0); c.lineTo(i * L * 0.38 + L * 0.13, L * 0.20); c.lineTo(i * L * 0.38 - L * 0.13, L * 0.20); c.lineTo(i * L * 0.38 - L * 0.21, 0); c.closePath(); } c.stroke();
  },
  manta(c, u, t, z, a) {
    const L = u * 0.52, m = Math.sin(t * 1.35 + z.f); for (const vr of [0, 1]) { c.save(); if (!vr) c.translate(u * 0.13, u * 0.20); c.rotate(z.a); c.globalAlpha = (vr ? 0.80 : 0.18) * a; c.fillStyle = vr ? '#1b3a50' : '#041e30'; c.beginPath(); c.moveTo(L * 0.55, L * 0.10); c.lineTo(L * 0.72, L * 0.17); c.lineTo(L * 0.52, L * 0.24); c.quadraticCurveTo(L * 0.25, L * 0.52, -L * 0.10, L * (0.98 + m * 0.10)); c.quadraticCurveTo(-L * 0.10, L * 0.46, -L * 0.42, L * 0.12); c.lineTo(-L * 1.15, m * L * 0.05); c.lineTo(-L * 0.42, -L * 0.12); c.quadraticCurveTo(-L * 0.10, -L * 0.46, -L * 0.10, -L * (0.98 + m * 0.10)); c.quadraticCurveTo(L * 0.25, -L * 0.52, L * 0.52, -L * 0.24); c.lineTo(L * 0.72, -L * 0.17); c.lineTo(L * 0.55, -L * 0.10); c.closePath(); c.fill(); if (vr) { c.fillStyle = 'rgba(210,232,240,.50)'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(L * 0.20, s * L * 0.28, L * 0.18, L * 0.055, s * 0.75, 0, 7); c.fill(); } } c.restore(); }
  },
  hejno(c, u, t, z, a) {
    c.globalAlpha = 0.9 * a; z.cl.forEach((d, i) => { const x = d.x * u * 0.55 + Math.sin(t * 0.9 * d.v + d.f) * u * 0.12, y = d.y * u * 0.34 + Math.cos(t * 0.8 * d.v + d.f) * u * 0.09, n = z.a + Math.sin(t * 1.1 + d.f) * 0.35, L = u * 0.062; c.save(); c.translate(x, y); c.rotate(n); c.fillStyle = 'rgba(4,44,64,.28)'; c.fillRect(-L, L * 1.3, L * 2, L * 0.5); c.fillStyle = ['#ffd23f', '#ff8f3a', '#e9f6ff', '#3d7de0'][i % 4]; c.beginPath(); c.moveTo(L * 1.1, 0); c.quadraticCurveTo(0, -L * 0.75, -L * 0.8, 0); c.lineTo(-L * 1.35, -L * 0.5 + Math.sin(t * 9 + d.f) * L * 0.2); c.lineTo(-L * 1.35, L * 0.5 + Math.sin(t * 9 + d.f) * L * 0.2); c.lineTo(-L * 0.8, 0); c.quadraticCurveTo(0, L * 0.75, L * 1.1, 0); c.fill(); c.restore(); });
  },
  letouni(c, u, t, z, a) {
    z.cl.forEach((d, i) => { const f = ((t - z.t0) * 0.55 * d.v + d.f) % 1, v = Math.sin(f * PI), x = d.x * u * 0.6, y = d.y * u * 0.5, L = u * 0.11; if (v < 0.12) { c.globalAlpha = 0.6 * a; c.strokeStyle = '#fff'; c.lineWidth = 1; c.beginPath(); c.ellipse(x, y, u * 0.08, u * 0.03, 0, 0, 7); c.stroke(); return; } c.save(); c.translate(x, y); c.globalAlpha = 0.22 * a; c.fillStyle = '#04283f'; c.beginPath(); c.ellipse(0, 0, L, L * 0.25, z.a, 0, 7); c.fill(); c.globalAlpha = a; c.translate(0, -v * u * 0.22); c.rotate(z.a); c.fillStyle = 'rgba(226,246,255,.85)'; c.beginPath(); c.moveTo(L * 0.3, 0); c.lineTo(-L * 0.35, -L * 0.85); c.lineTo(-L * 0.2, 0); c.lineTo(-L * 0.35, L * 0.85); c.fill(); c.fillStyle = '#5a8fc0'; c.beginPath(); c.ellipse(0, 0, L, L * 0.20, 0, 0, 7); c.fill(); c.restore(); });
  },
  papousci(c, u, t, z, a) { z.cl.forEach((d, i) => ptak(c, u, t, (i - 1) * u * 0.5 + d.x * u * 0.1, d.y * u * 0.45, z.a, u * 0.20, 9 + d.v, d.f, ['#e0312b', '#1f7fd0', '#f0b51f'][i % 3], ['#f6c62c', '#f1d13a', '#2a6fc4'][i % 3], a, 0.55)); },
  plamenaci(c, u, t, z, a) { z.cl.forEach((d, i) => { const r = Math.ceil(i / 2), s = i % 2 ? 1 : -1, dx = -r * u * 0.42, dy = s * r * u * 0.30, ca = Math.cos(z.a), sa = Math.sin(z.a); ptak(c, u, t, dx * ca - dy * sa, dx * sa + dy * ca, z.a, u * 0.26, 5 + d.v, d.f, '#f58aa4', '#e0506f', a, 0.85, true); }); },
};
/* pták shora: máchá křídly, pod ním stín na hladině */
function ptak(c, u, t, x, y, smer, L, f, faze, telo, kraj, a, vyska = 0.6, krk = false) {
  const m = Math.sin(t * f + faze), r = 0.55 + 0.45 * Math.abs(Math.cos(t * f * 0.5 + faze)); const tv = (bt, bk) => { c.fillStyle = bk; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(L * 0.22, 0); c.quadraticCurveTo(L * 0.18, s * L * 0.6 * r, -L * 0.12 + m * L * 0.12, s * L * 1.12 * r); c.quadraticCurveTo(-L * 0.24, s * L * 0.5 * r, -L * 0.20, 0); c.fill(); } c.fillStyle = bt; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(L * 0.22, 0); c.quadraticCurveTo(L * 0.15, s * L * 0.45 * r, 0, s * L * 0.70 * r); c.quadraticCurveTo(-L * 0.18, s * L * 0.35 * r, -L * 0.20, 0); c.fill(); } c.beginPath(); c.ellipse(0, 0, L * 0.36, L * 0.10, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(-L * 0.28, 0); c.lineTo(-L * 0.68, -L * 0.10); c.lineTo(-L * 0.68, L * 0.10); c.fill(); if (krk) { c.strokeStyle = bt; c.lineWidth = L * 0.07; c.beginPath(); c.moveTo(L * 0.3, 0); c.lineTo(L * 0.85, 0); c.moveTo(-L * 0.4, 0); c.lineTo(-L * 1.0, 0); c.stroke(); } else { c.beginPath(); c.arc(L * 0.38, 0, L * 0.095, 0, 7); c.fill(); } };
  c.save(); c.globalAlpha = 0.17 * a; c.translate(x + u * vyska * 0.7, y + u * vyska); c.rotate(smer); tv('#04202e', '#04202e'); c.restore(); c.save(); c.globalAlpha = a; c.translate(x, y); c.rotate(smer); tv(telo, kraj); c.restore();
}

window.KARIBIK_VECI = {
  UKAZY, vytvorZivot, palma, lod, kapitan, ptak,
  vec(ctx, jmeno, x, y, u, o = {}) {
    if (jmeno === 'chyse') poloz(ctx, obrazek('chyse' + !!o.hotova, u, 1.5, 1.3, c => chyse(c, o.hotova)), x, y);
    else if (jmeno === 'vrak') poloz(ctx, obrazek('vrak' + !!o.hotova, u, 1.7, 1.7, c => vrak(c, o.hotova)), x, y + Math.sin((o.t || 0) * 1.4 + x) * u * 0.018);
    else if (jmeno === 'utes') { const k = Math.floor((o.h || 0) * 4); poloz(ctx, obrazek('utes' + k, u, 1.2, 1.1, c => utes(c, k)), x, y); }
    else if (jmeno === 'pristav') poloz(ctx, obrazek('pristav' + o.dx + '_' + o.dy + !!o.tma, u, 2.2, 2.2, c => pristavTelo(c, o.dx, o.dy, o.tma)), x, y);
    else if (jmeno === 'truhla') poloz(ctx, obrazek('truhla', u, 1.1, 1.1, truhla), x, y);
    else if (VECI[jmeno]) { const v = VECI[jmeno]; poloz(ctx, obrazek(jmeno, u, v[0], v[1], v[2]), x, y); }
  },
};
})();
