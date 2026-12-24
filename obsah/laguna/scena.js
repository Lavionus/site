/* ============================================================
   scena.js – prostředí Laguny (LagunaScena): osazení map, dno a skály, korály a rostliny, vrak, mangrovy, dálka.
   Všechno se kreslí v jednotkách světa (y roste do hloubky, 0 = hladina); mezipaměť řeší obraz.js.
     osad(id, L)            – co kde roste (stejné semínko = pokaždé stejná laguna)
     teren(c, D, x0, x1, y1) – dno, skály a vše nehybné v úseku x0…x1
     rostlina(c, druh, v, b, sem, p) – jedna rostlina s patou v počátku, p = fáze vlnění 0–1
     dalka(c, D, vrstva, S, V) – silueta vzdáleného útesu, navazuje po šířce S
   ============================================================ */
(function () {
'use strict';
const { mix, tmav, svet, alfa, krivka, pas, nah } = window.LagunaTvorove;
const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hl = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const rng = s => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const elipsa = (c, x, y, a, b, u = 0) => { c.beginPath(); c.ellipse(x, y, a, b, u, 0, TAU); };
const kruh = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, TAU); };

/* barvy: voda [hloubka, barva] (před útlumem světla), písek, skála, útlum = kolik světla zbývá v hloubce */
const STYL = {
  laguna: { voda: [[0, '#a8f0ea'], [70, '#5fd9e2'], [260, '#2bb0d8'], [620, '#1c86c6'], [1100, '#1a62ae'], [1700, '#174a92']], pisek: ['#fbeecb', '#e2cb98', '#a98f68'], skala: ['#a89f8d', '#6f695f', '#3d3c3e'], dalka: ['#57c3da', '#3aa3cc', '#2583b4'], utlum: 1 },
  mangrovy: { voda: [[0, '#c9e8a8'], [60, '#94cf9a'], [200, '#5aa98a'], [420, '#3b8474'], [900, '#2b6a60']], pisek: ['#c9b484', '#96825a', '#5f5139'], skala: ['#8f8468', '#62593f', '#3a3526'], dalka: ['#7dbb95', '#5b9f84', '#437f6d'], utlum: 0.9 },
  cerna: { voda: [[0, '#9fe6ea'], [70, '#57c6dc'], [260, '#2b93bf'], [600, '#1f6ba0'], [1000, '#1a4f86']], pisek: ['#7b7785', '#524f5b', '#322f38'], skala: ['#6d5f63', '#41383d', '#201b20'], dalka: ['#4aa4c2', '#3582a8', '#26628a'], utlum: 1 },
  modra: { voda: [[0, '#b4f4f0'], [70, '#66ddea'], [260, '#2eb0e2'], [600, '#1c7cc8'], [1100, '#1752a2'], [1900, '#0f2f74']], pisek: ['#fdf3d6', '#e3d3a8', '#a4946f'], skala: ['#a7b0b4', '#667079', '#333a43'], dalka: ['#58c8e6', '#36a2d6', '#2079b8'], utlum: 1 },
};
const KORAL = ['#ff7d6b', '#ffa45c', '#e87aa8', '#ffd166', '#b07cf0', '#ff93c4', '#6fd6b0', '#8fb8ff'];

/* ================= OSAZENÍ MAP ================= */
function osad(id, L, sasanky) {
  const D = { id, L, S: STYL[id], pevne: [], ziva: [], predni: [], koreny: [], rimsy: [], vrak: id === 'laguna' ? 3620 : null };
  const r = rng(2024 + id.length * 97), z = p => p[Math.floor(r() * p.length)], kor = () => z(KORAL);
  const nos = id === 'laguna' ? [[3560, 4300]] : [];                              // kde stojí vrak, nic vysokého neroste
  const volno = x => !nos.some(([a, b]) => x > a && x < b);
  const pevny = (x, druh, v, b, dy) => D.pevne.push({ x, druh, v, b, dy, sem: Math.floor(r() * 1e6) });
  const zivy = (x, druh, v, b, dy, var_) => D.ziva.push({ x, druh, v, b, dy, sem: var_, f: r() });
  const pred = (x, druh, v, b) => D.predni.push({ x, druh, v, b, sem: Math.floor(r() * 5), f: r() });
  const trava = (a, b, krok, v0, v1, barvy, dyMax = 34) => { for (let x = a; x < b; x += krok * (0.5 + r())) { const v = Math.round((v0 + r() * (v1 - v0)) / 12) * 12; zivy(x, 'trava', v, z(barvy), 2 + r() * r() * dyMax, Math.floor(r() * 3)); } };
  const zahrada = (a, b, krok, husty = 1) => {
    for (let x = a; x < b; x += krok * (0.45 + r() * 1.1)) {
      if (!volno(x)) continue;
      const t = r(), dy = 2 + r() * r() * 40, m = 0.72 + dy / 90;
      if (t < 0.2) pevny(x, 'vetev', (44 + r() * 40) * m, kor(), dy); else if (t < 0.32) pevny(x, 'stul', (38 + r() * 34) * m, z(['#d9a066', '#b8c27a', '#c98bd0', '#7fc0b4']), dy);
      else if (t < 0.45) pevny(x, 'mozek', (30 + r() * 30) * m, z(['#d8c46a', '#8fc07a', '#e0a07c', '#c48fd8']), dy); else if (t < 0.55) pevny(x, 'kvetak', (26 + r() * 20) * m, kor(), dy);
      else if (t < 0.64) pevny(x, 'talir', (34 + r() * 26) * m, z(['#7bbf9a', '#d9965f', '#a88fe0']), dy); else if (t < 0.71) pevny(x, 'trubky', (44 + r() * 36) * m, z(['#f2c744', '#c77dff', '#ff8f5c', '#5fc7d8']), dy);
      else if (t < 0.84) zivy(x, 'vejir', Math.round((52 + r() * 40) / 14) * 14, z(['#e0508c', '#b05ae0', '#f28a3c']), 2 + r() * 14, Math.floor(r() * 2)); else if (t < 0.92) zivy(x, 'mekky', Math.round((26 + r() * 20) / 10) * 10, z(['#e8c9a0', '#d8a0c0', '#b8d0a0']), dy, Math.floor(r() * 2)); else zivy(x, 'bic', Math.round((60 + r() * 50) / 20) * 20, z(['#ff8a5c', '#f2c744', '#e86aa0']), 4 + r() * 14, 0);
    }
    for (let x = a; x < b; x += 26 / husty + r() * 60) if (volno(x)) pevny(x, r() < 0.55 ? 'kamen' : r() < 0.7 ? 'sut' : 'jezovka', 7 + r() * 13, null, 6 + r() * 60);
  };
  if (id === 'laguna') {
    trava(24, 1120, 15, 46, 108, ['#63a84c', '#7fbf58', '#4f9560']); trava(1120, 1300, 34, 34, 60, ['#7fbf58']);
    for (const x of [150, 420, 610, 880]) pevny(x, 'kamen', 20 + r() * 16, null, 12 + r() * 20);
    zahrada(1080, 2330, 27); zahrada(2370, 3160, 25); zahrada(3180, 3560, 70, 0.6);
    trava(3340, 4460, 60, 40, 84, ['#7c9a4a', '#6a8a52']);
    for (let x = 3660; x < 4240; x += 60 + r() * 60) pevny(x, z(['kvetak', 'trubky', 'mozek']), 18 + r() * 14, kor(), 26 + r() * 34);
    for (let x = 4320; x < 4720; x += 45 + r() * 50) r() < 0.5 ? zivy(x, 'vejir', 70, z(['#e0508c', '#b05ae0']), 4, 0) : pevny(x, z(['vetev', 'trubky']), 40 + r() * 20, kor(), 5 + r() * 14);
    for (let x = 4950; x < 5990; x += 90 + r() * 130) pevny(x, z(['kamen', 'kamen', 'sud']), 18 + r() * 26, '#8a5a6a', 6 + r() * 26);
    for (let x = 4900; x < 5980; x += 140 + r() * 160) zivy(x, 'bic', 80, z(['#e8f0ff', '#ffb0a0']), 6, 0);
    for (let x = 60; x < 5900; x += 260 + r() * 330) if (volno(x) && x < 4500) pred(x, x < 1100 ? 'trava' : z(['kvetak', 'vetev', 'trava', 'mozek']), x < 1100 ? 72 : 40 + r() * 12, x < 1100 ? '#5a9c4a' : kor());
  } else if (id === 'mangrovy') {
    for (let x = 60; x < 1800; x += 120 + r() * 90) D.koreny.push({ x, w: 62 + r() * 60, n: 5 + Math.floor(r() * 3), sem: Math.floor(r() * 1e6) });
    for (let x = 3300; x < 4400; x += 300 + r() * 250) D.koreny.push({ x, w: 54 + r() * 40, n: 4, sem: Math.floor(r() * 1e6) });
    trava(20, 3300, 27, 30, 72, ['#7a9a4a', '#5d8a3a', '#8fa85a'], 40);
    for (let x = 300; x < 4400; x += 130 + r() * 200) zivy(x, 'chaluha', Math.round((60 + r() * 50) / 20) * 20, z(['#a08a3a', '#8a7a34']), 4 + r() * 20, Math.floor(r() * 2));
    for (let x = 60; x < 4450; x += 40 + r() * 70) pevny(x, z(['kamen', 'sut', 'sut']), 6 + r() * 10, null, 6 + r() * 60);
    for (let x = 3250; x < 4440; x += 70 + r() * 90) pevny(x, z(['trubky', 'kvetak', 'mozek']), 24 + r() * 22, z(['#c9a24a', '#a8c07a', '#d88a6a']), 6 + r() * 26);
    for (let x = 160; x < 4400; x += 380 + r() * 400) pred(x, 'trava', 60, '#6b8f42');
  } else if (id === 'cerna') {
    trava(200, 1600, 150, 24, 48, ['#8a9a5a']);
    for (let x = 40; x < 4180; x += 46 + r() * 90) pevny(x, r() < 0.7 ? 'kamen' : 'jezovka', 7 + r() * 15, null, 5 + r() * 62);
    for (let x = 300; x < 1600; x += 210 + r() * 210) r() < 0.6 ? pevny(x, 'sud', 34 + r() * 22, z(['#b0506a', '#8a5a8a']), 8 + r() * 20) : zivy(x, 'lilijice', 50, z(['#ffd23a', '#e2524a', '#f2f2e8']), 6, 0);
    for (let x = 1640; x < 2800; x += 100 + r() * 110) if ([1900, 2300, 2620].every(q => Math.abs(q - x) > 60)) pevny(x, z(['kamen', 'trubky']), 18 + r() * 20, '#e2b23a', 6 + r() * 30);
    for (let x = 2810; x < 4180; x += 34 + r() * 46) { const t = r(), dy = 2 + r() * r() * 40; if (t < 0.45) pevny(x, 'trubky', 46 + r() * 58, z(['#f0762f', '#d2408a', '#f2c83a', '#7a6af0', '#52b8c8']), dy); else if (t < 0.65) pevny(x, 'sud', 40 + r() * 44, z(['#a8503c', '#8a4a7a', '#b88a3a']), dy); else if (t < 0.8) zivy(x, 'lilijice', 50, z(['#ffd23a', '#e2524a', '#f2f2e8', '#3a3a44']), 4 + r() * 20, 0); else if (t < 0.92) zivy(x, 'vejir', 70, z(['#f2c83a', '#e2524a', '#e86aa0']), 4, Math.floor(r() * 2)); else zivy(x, 'mekky', 40, '#e8a0b8', dy, 0); }
    for (let x = 2900; x < 4100; x += 280 + r() * 300) pred(x, 'trubky', 46, z(['#f0762f', '#d2408a', '#f2c83a']));
  } else {
    zahrada(30, 1400, 29); zahrada(2600, 3980, 29);
    const stena = (y, od, po, krok) => { for (let x = od; krok > 0 ? x <= po : x >= po; x += krok) if (L.dno(x) >= y) return x; return od; };
    for (let y = 450; y < 1650; y += 90 + r() * 110) { D.rimsy.push({ x: stena(y, 1400, 1560, 2) - 6, y, s: 1, sem: Math.floor(r() * 1e6) }); D.rimsy.push({ x: stena(y + 50, 2600, 2440, -2) + 6, y: y + 50, s: -1, sem: Math.floor(r() * 1e6) }); }
    for (let x = 1560; x < 2460; x += 60 + r() * 80) pevny(x, z(['kamen', 'kamen', 'krapnik']), 20 + r() * 40, null, 4 + r() * 30);
    for (let x = 80; x < 3950; x += 280 + r() * 330) if (x < 1300 || x > 2700) pred(x, z(['kvetak', 'vetev', 'mozek']), 38 + r() * 14, kor());
  }
  const pul = x => sasanky.some(s => Math.abs(s - x) < 48);
  D.pevne = D.pevne.filter(o => !(pul(o.x) && o.v > 16)); D.ziva = D.ziva.filter(o => !pul(o.x));
  for (const x of sasanky) { D.ziva.push({ x, druh: 'sasanka', v: 46, b: '#c9a0f0', dy: 10, sem: 1, f: 0 }); }
  D.predni = D.predni.filter(o => [-230, -120, 120, 230].every(d => L.dno(o.x + d) > L.dno(o.x) - 34 && L.dno(o.x + d) < L.dno(o.x) + 70));       // v popředí jen na rovině
  D.pevne.sort((a, b) => a.dy - b.dy); D.ziva.sort((a, b) => a.dy - b.dy);
  return D;
}

/* ================= KORÁLY, HOUBY, KAMENY (nehybné) ================= */
const NEHYBNE = {
  vetev(c, v, r, b) {
    const us = [], rost = (x, y, a, d, n, w) => { if (!n) return; const x2 = x + cos(a) * d, y2 = y + sin(a) * d; us.push([x, y, x2, y2, w, n]); const m = n > 3 ? 3 : 2; for (let i = 0; i < m; i++) rost(x2, y2, a + (i - (m - 1) / 2) * (0.62 + r() * 0.25) + (r() - 0.5) * 0.25, d * (0.66 + r() * 0.16), n - 1, w * 0.74); };
    for (let i = -1; i <= 1; i++) rost(i * v * 0.12, 2, -PI / 2 + i * 0.5 + (r() - 0.5) * 0.2, v * 0.3, 5, v * 0.115);
    c.lineCap = 'round'; const tah = (dx, dy, m, barva) => { for (const u of us) { c.strokeStyle = barva(u[5]); c.lineWidth = Math.max(0.8, u[4] * m); c.beginPath(); c.moveTo(u[0] + dx, u[1] + dy); c.lineTo(u[2] + dx, u[3] + dy); c.stroke(); } };
    tah(1.1, 0.8, 1.25, () => tmav(b, 0.55)); tah(0, 0, 1, n => mix(b, tmav(b, 0.35), n / 6)); tah(-v * 0.012, -0.4, 0.36, n => svet(b, 0.18 + (5 - n) * 0.09));
    c.fillStyle = svet(b, 0.62); for (const u of us) if (u[5] === 1) { kruh(c, u[2], u[3], u[4] * 0.62); c.fill(); }
  },
  stul(c, v, r, b) {
    const n = v > 48 ? 3 : 2; c.fillStyle = tmav(b, 0.5); c.beginPath(); c.moveTo(-v * 0.16, 4); c.quadraticCurveTo(-v * 0.05, -v * 0.4, -v * 0.1, -v * 0.9); c.lineTo(v * 0.12, -v * 0.9); c.quadraticCurveTo(v * 0.06, -v * 0.4, v * 0.2, 4); c.fill();
    for (let i = 0; i < n; i++) {
      const y = -v * (0.42 + i * 0.28), w = v * (0.98 - i * 0.2) * (0.9 + r() * 0.2), x = (r() - 0.5) * v * 0.3; c.fillStyle = 'rgba(3,18,34,.3)'; elipsa(c, x, y + v * 0.13, w * 0.9, v * 0.06); c.fill();
      c.fillStyle = tmav(b, 0.45); c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y + v * 0.22, x + w, y); c.fill(); const g = c.createLinearGradient(0, y - v * 0.09, 0, y + v * 0.06); g.addColorStop(0, svet(b, 0.4)); g.addColorStop(1, tmav(b, 0.15)); c.fillStyle = g; elipsa(c, x, y, w, v * 0.075); c.fill();
      c.fillStyle = svet(b, 0.35); const m = Math.floor(w / 2.6); for (let j = 0; j <= m; j++) { const q = x - w + 2 * w * j / m, o = 1 - Math.pow((q - x) / w, 2) * 0.7, h = (2.2 + r() * 3) * o; c.beginPath(); c.roundRect(q - 1.1, y - v * 0.04 * o - h, 2.2, h + 1.5, 1.1); c.fill(); }
    }
  },
  mozek(c, v, r, b) {
    const w = v * 0.86, h = v * 0.78; const cesta = () => { c.beginPath(); c.moveTo(-w, 4); c.bezierCurveTo(-w * 1.12, -h * 0.75, -w * 0.5, -h, 0, -h); c.bezierCurveTo(w * 0.5, -h, w * 1.12, -h * 0.75, w, 4); c.closePath(); };
    cesta(); const g = c.createRadialGradient(-w * 0.3, -h * 0.75, 1, 0, -h * 0.2, w * 1.25); g.addColorStop(0, svet(b, 0.42)); g.addColorStop(0.45, b); g.addColorStop(1, tmav(b, 0.55)); c.fillStyle = g; c.fill(); c.save(); c.clip(); c.lineCap = 'round';
    const cary = []; for (let j = 1; j < 9; j++) { const q = [], a0 = r() * 6, m = 5 + Math.floor(r() * 3); for (let i = 0; i <= 26; i++) { const a = PI + i / 26 * PI, d = j / 8.4 + 0.035 * sin(a * m * 1.7 + a0) + 0.02 * sin(a * m * 4.1); q.push([cos(a) * w * d * 1.04, sin(a) * h * d + 2]); } cary.push(q); }
    for (const [dy, s, lw] of [[0.8, tmav(b, 0.38), v * 0.045], [-0.5, alfa(svet(b, 0.55), 0.55), v * 0.018]]) { c.strokeStyle = s; c.lineWidth = Math.max(0.7, lw); for (const q of cary) { c.beginPath(); q.forEach((p, i) => i ? c.lineTo(p[0], p[1] + dy) : c.moveTo(p[0], p[1] + dy)); c.stroke(); } } c.restore();
  },
  kvetak(c, v, r, b) {
    const K = []; for (let i = 0; i < 26; i++) { const a = PI + r() * PI, d = Math.sqrt(r()); K.push([cos(a) * v * 0.72 * d, sin(a) * v * 0.72 * d - 1, v * (0.13 + r() * 0.09)]); } K.sort((p, q) => p[1] - q[1]);
    c.fillStyle = tmav(b, 0.6); c.beginPath(); c.ellipse(0, 2, v * 0.78, v * 0.72, 0, PI, 0); c.fill();
    for (const [x, y, q] of K) { c.fillStyle = tmav(b, 0.42); kruh(c, x + q * 0.16, y + q * 0.22, q); c.fill(); const g = c.createRadialGradient(x - q * 0.35, y - q * 0.45, 0.2, x, y, q); g.addColorStop(0, svet(b, 0.5)); g.addColorStop(1, b); c.fillStyle = g; kruh(c, x, y, q); c.fill(); c.fillStyle = alfa(svet(b, 0.75), 0.75); for (let i = 0; i < 6; i++) c.fillRect(x + (r() - 0.5) * q * 1.4, y - r() * q * 0.8, 0.9, 0.9); }
  },
  talir(c, v, r, b) {
    for (let i = 0; i < 5; i++) { const u = i / 4, y = -v * (0.86 - u * 0.72), w = v * (0.5 + u * 0.42), s = i % 2 ? 1 : -1, x = s * v * 0.16; c.fillStyle = tmav(b, 0.55); c.beginPath(); c.moveTo(x - w, y - v * 0.1); c.quadraticCurveTo(x, y + v * 0.34, x + w, y - v * 0.06); c.lineTo(x + w * 0.1, y + v * 0.2); c.closePath(); c.fill();
      const g = c.createLinearGradient(0, y - v * 0.16, 0, y + v * 0.12); g.addColorStop(0, svet(b, 0.35)); g.addColorStop(1, tmav(b, 0.2)); c.fillStyle = g; c.beginPath(); c.moveTo(x - w, y - v * 0.1); for (let j = 0; j <= 14; j++) { const q = j / 14; c.lineTo(x - w + 2 * w * q, y - v * 0.1 + sin(q * PI) * v * 0.02 + (j % 2) * v * 0.028); } c.quadraticCurveTo(x, y + v * 0.24, x - w, y - v * 0.1); c.fill(); c.strokeStyle = svet(b, 0.7); c.lineWidth = 1; c.beginPath(); for (let j = 0; j <= 14; j++) { const q = j / 14; c.lineTo(x - w + 2 * w * q, y - v * 0.1 + sin(q * PI) * v * 0.02 + (j % 2) * v * 0.028); } c.stroke(); }
  },
  trubky(c, v, r, b) {
    const n = 3 + Math.floor(r() * 4), T = []; for (let i = 0; i < n; i++) T.push([(i - (n - 1) / 2) * v * 0.19 + (r() - 0.5) * 3, v * (0.5 + r() * 0.5), v * (0.08 + r() * 0.035), (r() - 0.5) * 0.3 + (i - (n - 1) / 2) * 0.09]); T.sort((p, q) => q[1] - p[1]);
    for (const [x, h, w, a] of T) { c.save(); c.translate(x, 4); c.rotate(a); const g = c.createLinearGradient(-w, 0, w * 1.2, 0); g.addColorStop(0, svet(b, 0.32)); g.addColorStop(0.35, b); g.addColorStop(1, tmav(b, 0.6)); c.fillStyle = g; c.beginPath(); c.moveTo(-w * 0.72, 0); c.bezierCurveTo(-w * 0.8, -h * 0.4, -w * 1.2, -h * 0.7, -w, -h); c.lineTo(w, -h); c.bezierCurveTo(w * 1.2, -h * 0.7, w * 0.8, -h * 0.4, w * 0.72, 0); c.fill();
      c.fillStyle = alfa(tmav(b, 0.7), 0.25); for (let i = 0; i < 9; i++) { elipsa(c, (r() - 0.5) * w * 1.5, -h * (0.08 + r() * 0.84), 0.8, 1.3); c.fill(); } c.fillStyle = svet(b, 0.45); elipsa(c, 0, -h, w * 1.04, w * 0.42); c.fill(); c.fillStyle = tmav(b, 0.82); elipsa(c, 0, -h + 0.3, w * 0.72, w * 0.26); c.fill(); c.restore(); }
  },
  sud(c, v, r, b) {
    const w = v * 0.5; b = b || '#a8503c'; const cesta = () => { c.beginPath(); c.moveTo(-w * 0.62, 5); c.bezierCurveTo(-w * 1.3, -v * 0.3, -w * 1.15, -v * 0.75, -w * 0.82, -v); c.lineTo(w * 0.82, -v); c.bezierCurveTo(w * 1.15, -v * 0.75, w * 1.3, -v * 0.3, w * 0.62, 5); c.closePath(); };
    cesta(); const g = c.createLinearGradient(-w * 1.1, 0, w * 1.1, 0); g.addColorStop(0, svet(b, 0.24)); g.addColorStop(0.4, b); g.addColorStop(1, tmav(b, 0.62)); c.fillStyle = g; c.fill(); c.save(); c.clip(); for (let i = 0; i < 13; i++) { const u = i / 12 * 2 - 1; c.strokeStyle = i % 2 ? alfa(tmav(b, 0.7), 0.5) : alfa(svet(b, 0.5), 0.4); c.lineWidth = w * 0.1; c.beginPath(); c.moveTo(u * w * 0.8, -v); c.bezierCurveTo(u * w * 1.15, -v * 0.7, u * w * 1.25, -v * 0.3, u * w * 0.6, 5); c.stroke(); } c.restore();
    c.fillStyle = svet(b, 0.4); c.beginPath(); for (let i = 0; i <= 18; i++) { const a = i / 18 * TAU, q = 1 + (i % 2) * 0.09; c.lineTo(cos(a) * w * 0.86 * q, -v + sin(a) * w * 0.24 * q); } c.fill(); c.fillStyle = tmav(b, 0.86); elipsa(c, 0, -v + 0.8, w * 0.66, w * 0.16); c.fill();
  },
  jezovka(c, v, r) { c.strokeStyle = '#141020'; c.lineCap = 'round'; c.lineWidth = 0.9; const y = -v * 0.35; for (let i = 0; i < 34; i++) { const a = PI * 0.94 + r() * PI * 1.12, d = v * (0.75 + r() * 0.5); c.beginPath(); c.moveTo(0, y); c.lineTo(cos(a) * d, y + sin(a) * d); c.stroke(); } const g = c.createRadialGradient(-v * 0.12, y - v * 0.12, 0.3, 0, y, v * 0.42); g.addColorStop(0, '#5a4a86'); g.addColorStop(1, '#120e1c'); c.fillStyle = g; kruh(c, 0, y, v * 0.4); c.fill(); c.fillStyle = '#7fd0ff'; for (let i = 0; i < 4; i++) c.fillRect(cos(i * 1.6) * v * 0.18, y + sin(i * 1.6) * v * 0.16, 1, 1); },
  kamen(c, v, r, b, S) {
    const P = [], n = 9; for (let i = 0; i < n; i++) { const a = PI + i / (n - 1) * PI, d = 0.78 + r() * 0.36; P.push([cos(a) * v * 1.12 * d, sin(a) * v * 0.78 * d + 3]); } P.push([v * 0.7, 6], [-v * 0.7, 6]); const [s0, s1, s2] = S.skala; krivka(c, P, true); const g = c.createLinearGradient(-v * 0.4, -v, v * 0.4, v * 0.2); g.addColorStop(0, s0); g.addColorStop(0.55, s1); g.addColorStop(1, s2); c.fillStyle = g; c.fill(); c.save(); c.clip();
    c.fillStyle = alfa(svet(s0, 0.45), 0.4); elipsa(c, -v * 0.28, -v * 0.62, v * 0.5, v * 0.13, -0.3); c.fill(); if (v > 11) { const m = ['#e08aa8', '#c96a8a', '#9fae62', '#d9b45a'][Math.floor(r() * 4)]; for (let i = 0; i < 5; i++) { c.fillStyle = alfa(m, 0.5); elipsa(c, (r() - 0.5) * v * 1.6, -r() * v * 0.7, v * (0.1 + r() * 0.16), v * (0.06 + r() * 0.08), r() * 2); c.fill(); } c.strokeStyle = alfa(s2, 0.6); c.lineWidth = 0.9; c.beginPath(); c.moveTo((r() - 0.5) * v, -v * 0.7); c.lineTo((r() - 0.5) * v, -v * 0.1); c.stroke(); } c.restore();
  },
  sut(c, v, r, b, S) { for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * v * 2.6, y = (r() - 0.5) * 6 + 2, q = 1.4 + r() * 2.6; c.fillStyle = alfa(S.pisek[2], 0.55); elipsa(c, x + 0.8, y + 1, q * 1.2, q * 0.6); c.fill(); c.fillStyle = r() < 0.5 ? svet(S.pisek[0], 0.5) : r() < 0.5 ? '#e8b7a0' : S.skala[0]; elipsa(c, x, y, q * 1.2, q * 0.62, r() * 2); c.fill(); } },
  krapnik(c, v, r, b, S) { for (let i = -1; i < 2; i++) { const x = i * v * 0.3, h = v * (i ? 0.6 : 1.3), w = v * (i ? 0.13 : 0.2), g = c.createLinearGradient(x - w, 0, x + w, 0); g.addColorStop(0, svet(S.skala[0], 0.2)); g.addColorStop(1, S.skala[2]); c.fillStyle = g; c.beginPath(); c.moveTo(x - w * 1.6, 5); c.quadraticCurveTo(x - w * 0.5, -h * 0.4, x - w * 0.2, -h); c.lineTo(x + w * 0.2, -h); c.quadraticCurveTo(x + w * 0.5, -h * 0.4, x + w * 1.6, 5); c.fill(); } },
};

/* ================= ROSTLINY A MĚKKÉ KORÁLY (vlní se) ================= */
const HYBNE = {
  trava(c, v, r, b, p) {
    const n = 11; for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 3.4 + (r() - 0.5) * 3, h = v * (0.55 + r() * 0.45), oh = (r() - 0.5) * 0.3 + (i - n / 2) * 0.02, f = r() * 0.12, w = 1.7 + r() * 0.8, s = r();
      const kr = u => [x + oh * h * u * u + sin(TAU * (p + f) - u * 1.9) * h * 0.13 * Math.pow(u, 1.5) + 0.05 * h * u, 5 - h * u]; pas(c, kr, u => w * (1 - Math.pow(u, 5)) * (0.7 + 0.3 * u), 9); const g = c.createLinearGradient(0, 0, 0, -h); g.addColorStop(0, tmav(b, 0.6)); g.addColorStop(0.5, s < 0.4 ? tmav(b, 0.2) : b); g.addColorStop(1, svet(b, 0.38)); c.fillStyle = g; c.fill(); if (s > 0.6) { c.strokeStyle = alfa(svet(b, 0.7), 0.5); c.lineWidth = 0.5; c.beginPath(); for (let j = 2; j < 9; j++) { const q = kr(j / 9); j > 2 ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.stroke(); } }
  },
  chaluha(c, v, r, b, p) {
    for (let i = 0; i < 3; i++) { const x = (i - 1) * 8, h = v * (0.7 + r() * 0.3), f = r() * 0.2, kr = u => [x + sin(TAU * (p + f) - u * 2.4) * h * 0.12 * u + (i - 1) * h * 0.12 * u, 5 - h * u]; c.strokeStyle = tmav(b, 0.4); c.lineWidth = 1.8; c.beginPath(); for (let j = 0; j <= 10; j++) { const q = kr(j / 10); j ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.stroke();
      for (let j = 1; j < 10; j++) { const u = j / 10, q = kr(u), s = j % 2 ? 1 : -1, l = 10 + 7 * sin(PI * u), a = -0.5 + sin(TAU * (p + f) - u * 3) * 0.3; c.save(); c.translate(q[0], q[1]); c.scale(s, 1); c.rotate(a); c.fillStyle = j % 3 ? b : svet(b, 0.22); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.5, -4.4, l, 0); c.quadraticCurveTo(l * 0.5, 3.2, 0, 0); c.fill(); if (j % 3 === 0) { c.fillStyle = svet(b, 0.35); kruh(c, 1.5, 3, 2.1); c.fill(); } c.restore(); } }
  },
  vejir(c, v, r, b, p) {
    const us = [], rost = (x, y, a, d, n, w) => { if (!n || y > 2) return; const x2 = x + cos(a) * d, y2 = y + sin(a) * d; us.push([x, y, x2, y2, w, n]); for (const s of [-1, 1]) if (n > 1 && (n > 3 || r() < 0.92)) rost(x2, y2, a + s * (0.3 + r() * 0.17), d * (0.8 + r() * 0.1), n - 1, w * 0.72); };
    rost(0, 4, -PI / 2, v * 0.2, 7, v * 0.05); const K = (x, y) => { const u = clamp(-y / v, 0, 1.2); return [x + sin(TAU * p - u * 1.2) * v * 0.07 * u * u, y]; };
    c.fillStyle = alfa(b, 0.2); c.beginPath(); c.moveTo(0, 0); for (const u of us) if (u[5] === 1) { const q = K(u[2], u[3]); c.lineTo(q[0], q[1]); } c.closePath(); c.fill();
    c.lineCap = 'round'; for (const [m, f] of [[1.5, () => tmav(b, 0.5)], [0.9, n => mix(svet(b, 0.25), b, n / 7)]]) for (const u of us) { const q = K(u[0], u[1]), s = K(u[2], u[3]); c.strokeStyle = f(u[5]); c.lineWidth = Math.max(m > 1 ? 1.1 : 0.7, u[4] * m); c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(s[0], s[1]); c.stroke(); }
  },
  mekky(c, v, r, b, p) {
    c.fillStyle = tmav(b, 0.35); c.beginPath(); c.moveTo(-v * 0.28, 5); c.quadraticCurveTo(-v * 0.12, -v * 0.4, -v * 0.3, -v * 0.7); c.lineTo(v * 0.3, -v * 0.7); c.quadraticCurveTo(v * 0.12, -v * 0.4, v * 0.28, 5); c.fill();
    const lem = []; for (let i = 0; i <= 16; i++) { const u = i / 16 * 2 - 1; lem.push([u * v * 0.95, -v * 0.62 - v * 0.3 * (1 - u * u) + sin(i * 1.7) * v * 0.05]); } for (let i = 16; i >= 0; i--) { const u = i / 16 * 2 - 1; lem.push([u * v * 0.9, -v * 0.55 + (i % 2) * v * 0.07]); } krivka(c, lem, true); const g = c.createLinearGradient(0, -v, 0, -v * 0.45); g.addColorStop(0, svet(b, 0.3)); g.addColorStop(1, tmav(b, 0.25)); c.fillStyle = g; c.fill();
    for (let i = 0; i < 34; i++) { const u = r() * 2 - 1, y = -v * 0.62 - v * 0.3 * (1 - u * u) * r(), h = v * (0.14 + r() * 0.12), o = sin(TAU * p + u * 3) * 2.4; c.strokeStyle = svet(b, 0.35); c.lineWidth = 1; c.beginPath(); c.moveTo(u * v * 0.9, y); c.quadraticCurveTo(u * v * 0.9, y - h * 0.6, u * v * 0.92 + o, y - h); c.stroke(); c.fillStyle = svet(b, 0.8); kruh(c, u * v * 0.92 + o, y - h, 1.15); c.fill(); }
  },
  bic(c, v, r, b, p) { for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.16, h = v * (0.62 + r() * 0.38), f = r() * 0.15, kr = u => [sin(a) * h * u * 1.3 + sin(TAU * (p + f) - u * 2) * h * 0.09 * u * u, 4 - cos(a) * h * u]; pas(c, kr, u => 1.7 * (1 - u * 0.55), 12); c.fillStyle = i % 2 ? b : tmav(b, 0.28); c.fill(); c.fillStyle = svet(b, 0.7); for (let j = 1; j < 13; j++) { const q = kr(j / 13); c.fillRect(q[0] + (j % 2 ? 1.4 : -2.2), q[1], 0.9, 0.9); } } },
  lilijice(c, v, r, b, p) { for (let i = 0; i < 15; i++) { const a = -PI / 2 + (i - 7) * 0.23, h = v * (0.75 + r() * 0.25), sv = (i - 7) * 0.05, kr = u => { const q = a + sv * u * 2 + sin(TAU * p + i * 0.7 - u * 2) * 0.12 * u; return [cos(q) * h * u, -4 + sin(q) * h * u]; }; c.strokeStyle = i % 2 ? b : tmav(b, 0.32); c.lineWidth = 1.5; c.beginPath(); for (let j = 0; j <= 9; j++) { const q = kr(j / 9); j ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.stroke(); c.lineWidth = 0.6; c.beginPath(); for (let j = 2; j < 13; j++) { const u = j / 13, q = kr(u), q2 = kr(u + 0.03), dx = q2[0] - q[0], dy = q2[1] - q[1], m = Math.hypot(dx, dy) || 1, l = 5.5 * (1 - u * 0.6); c.moveTo(q[0], q[1]); c.lineTo(q[0] + (dx - dy) / m * l, q[1] + (dy + dx) / m * l); c.moveTo(q[0], q[1]); c.lineTo(q[0] + (dx + dy) / m * l, q[1] + (dy - dx) / m * l); } c.stroke(); } },
  sasanka(c, v, r, b, p) {
    c.fillStyle = '#8a4a6a'; c.beginPath(); c.moveTo(-v * 0.42, 6); c.quadraticCurveTo(-v * 0.62, -v * 0.24, -v * 0.6, -v * 0.34); c.lineTo(v * 0.6, -v * 0.34); c.quadraticCurveTo(v * 0.62, -v * 0.24, v * 0.42, 6); c.fill(); c.fillStyle = 'rgba(255,190,210,.25)'; for (let i = -3; i < 4; i++) c.fillRect(i * v * 0.14, -v * 0.32, 1.6, v * 0.3);
    for (let rada = 0; rada < 3; rada++) for (let i = 0; i < 17; i++) { const u = i / 16 * 2 - 1, a = -PI / 2 + u * 1.25 + (r() - 0.5) * 0.2, h = v * (0.62 + r() * 0.3) * (1 - rada * 0.16), f = r() * 0.16, x0 = u * v * 0.52, y0 = -v * 0.3 + rada * 2.5, sv = sin(TAU * (p + f) + u * 1.6), kr = q => { const w = a + sv * 0.34 * q; return [x0 + cos(w) * h * q, y0 + sin(w) * h * q]; }; pas(c, kr, q => 2.5 * (1 - q * 0.3), 7); const zak = mix('#a8c49a', b, 0.2 + rada * 0.16); c.fillStyle = rada === 0 ? tmav(zak, 0.34) : i % 2 ? zak : svet(zak, 0.16); c.fill(); const s = kr(1); c.fillStyle = svet(b, rada === 0 ? 0 : 0.3); kruh(c, s[0], s[1], 2.7); c.fill(); if (rada) { c.fillStyle = 'rgba(255,255,255,.7)'; kruh(c, s[0] - 0.8, s[1] - 0.9, 0.8); c.fill(); } }
  },
};
const OBAL = { trava: v => [-v * 0.42 - 20, -v * 1.02, v * 0.42 + 20, 9], chaluha: v => [-v * 0.4 - 24, -v * 1.05, v * 0.4 + 24, 9], vejir: v => [-v * 0.95, -v * 1.12, v * 0.95, 8], mekky: v => [-v * 1.12, -v * 1.24, v * 1.12, 8], bic: v => [-v * 0.75, -v * 1.05, v * 0.75, 8], lilijice: v => [-v * 1.05, -v * 1.12, v * 1.05, 8], sasanka: v => [-v * 1.4, -v * 1.3, v * 1.4, 9] };
const obal = (druh, v) => OBAL[druh] ? OBAL[druh](v) : [-v * 1.35 - 4, -v * 1.35 - 4, v * 1.35 + 4, 10];
function rostlina(c, druh, v, b, sem, p, S) { c.save(); c.lineJoin = 'round'; const r = rng(sem * 7919 + 13); (HYBNE[druh] ? HYBNE[druh](c, v, r, b, p) : NEHYBNE[druh](c, v, r, b, S)); c.restore(); }

/* ================= DNO A SKÁLY ================= */
function skalnatost(D, x) {
  const L = D.L, sk = Math.abs(L.dno(x + 7) - L.dno(x - 7)) / 14; let v = hl(0.62, 1.15, sk);
  if (D.id === 'laguna') v = Math.max(v, hl(2370, 2470, x) * (1 - hl(3060, 3160, x)), hl(4560, 4640, x) * (1 - hl(4840, 4900, x)));
  if (D.id === 'modra') v = Math.max(v, hl(1310, 1380, x) * (1 - hl(1540, 1590, x)), hl(2410, 2460, x) * (1 - hl(2620, 2690, x)));
  if (D.id === 'cerna') for (const q of L.mapa().valy) v = Math.max(v, 1 - hl(q.s * 0.7, q.s * 1.9, Math.abs(x - q.x)));
  return v;
}
const mriz = (i, j, n) => { const v = sin(i * 127.1 + j * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };
function balvany(c, D, x0, x1, y0, y1, jen) {
  const [s0, s1, s2] = D.S.skala, KX = 30, KY = 21, L = D.L; c.lineJoin = 'round';
  for (let j = Math.floor(y0 / KY) - 1; j <= y1 / KY + 1; j++) for (let i = Math.floor(x0 / KX) - 1; i <= x1 / KX + 1; i++) {
    const x = (i + 0.5 * (j & 1) + (mriz(i, j, 1) - 0.5) * 0.7) * KX, y = (j + (mriz(i, j, 2) - 0.5) * 0.7) * KY; if (!jen(x, y)) continue;
    const r = 15 + mriz(i, j, 3) * 13, st = mriz(i, j, 4), P = [], n = 8, hloub = clamp((y - L.dno(x)) / 900, 0, 0.35);
    for (let q = 0; q < n; q++) { const a = q / n * TAU + mriz(i, j, 5) * 2, d = r * (0.78 + 0.34 * mriz(i, j, 6 + q)); P.push([x + cos(a) * d * 1.22, y + sin(a) * d * 0.82]); }
    c.beginPath(); P.forEach((q, a) => a ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath();
    const zak = tmav(mix(s1, st < 0.5 ? s0 : s2, Math.abs(st - 0.5) * 0.85), hloub), g = c.createLinearGradient(x - r * 0.3, y - r * 0.8, x + r * 0.3, y + r * 0.8); g.addColorStop(0, svet(zak, 0.2)); g.addColorStop(0.45, zak); g.addColorStop(1, tmav(zak, 0.55)); c.fillStyle = g; c.fill();
    c.strokeStyle = alfa(s2, 0.55); c.lineWidth = 1.4; c.stroke();
    c.strokeStyle = alfa(svet(s0, 0.35), 0.3); c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - r * 0.75, y - r * 0.22); c.lineTo(x - r * 0.2, y - r * 0.56); c.lineTo(x + r * 0.4, y - r * 0.5); c.stroke();
    if (st > 0.72 && y < 900) { const m = ['#d8739a', '#e59a5a', '#8f6bd0', '#93a85a', '#d9c25a'][Math.floor(mriz(i, j, 15) * 5)]; c.fillStyle = alfa(m, 0.5); for (let q = 0; q < 4; q++) { elipsa(c, x + (mriz(i, j, 16 + q) - 0.5) * r * 1.3, y + (mriz(i, j, 21 + q) - 0.7) * r * 0.8, 2.5 + mriz(i, j, 26 + q) * 5, 2 + mriz(i, j, 30 + q) * 2.5); c.fill(); } }
  }
}
function teren(c, D, x0, x1, y1) {
  const L = D.L, S = D.S, dno = L.dno, K = 5, xs = []; let yMin = 1e9, sMax = 0;
  for (let x = Math.floor(x0 / K) * K - K; x <= x1 + K; x += K) { const s = skalnatost(D, x), y = dno(x); xs.push([x, y, s]); yMin = Math.min(yMin, y); sMax = Math.max(sMax, s); }
  for (let x = x0 - 900; x <= x1 + 900; x += 30) if (skalnatost(D, x) > 0.5) sMax = Math.max(sMax, 0.05);        // u srázu je i pod pískem skála
  const plocha = () => { c.beginPath(); c.moveTo(xs[0][0], y1 + 5); for (const q of xs) c.lineTo(q[0], q[1]); c.lineTo(xs[xs.length - 1][0], y1 + 5); c.closePath(); };
  if (D.koreny.length) for (const k of D.koreny) if (k.x + k.w + 130 > x0 && k.x - k.w - 130 < x1) koreny(c, D, k);
  for (const o of D.pevne) if (o.dy < 9 && o.x + 150 > x0 && o.x - 150 < x1) polozka(c, D, o);               // za hranou dna
  for (const rm of D.rimsy) if (rm.x + 90 > x0 && rm.x - 90 < x1) rimsa(c, D, rm);
  plocha(); c.save(); c.clip();
  if (sMax > 0.02) { c.fillStyle = S.skala[2]; c.fillRect(x0 - 5, yMin - 20, x1 - x0 + 10, y1 - yMin + 40); balvany(c, D, x0, x1, yMin, y1, () => true); }
  // písek: vrstva, která na skále mizí
  const spodek = q => sMax > 0.02 ? q[1] + 6 + Math.max(0, 1 - q[2] * 1.12) * (120 + 14 * sin(q[0] * 0.05)) : y1 + 5, hor = c.createLinearGradient(0, yMin, 0, yMin + 260);
  hor.addColorStop(0, S.pisek[0]); hor.addColorStop(0.35, S.pisek[1]); hor.addColorStop(1, S.pisek[2]); c.fillStyle = hor;
  for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1]; if (a[2] > 0.92 && b[2] > 0.92) continue; const g = c.createLinearGradient(0, a[1], 0, a[1] + 175); g.addColorStop(0, S.pisek[0]); g.addColorStop(0.3, S.pisek[1]); g.addColorStop(1, S.pisek[2]); c.fillStyle = g; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0] + 0.7, b[1]); c.lineTo(b[0] + 0.7, spodek(b)); c.lineTo(a[0], spodek(a)); c.closePath(); c.fill(); }
  // vlnky v písku – dole větší a řidší (perspektiva)
  c.lineCap = 'round';
  for (let j = 0; j < 11; j++) { const o = 5 + j * 4.2 + j * j * 1.05, w = 0.7 + j * 0.24, f = x => dno(x) + o + (1.2 + j * 0.42) * sin(x * (0.085 - j * 0.0042) + j * 2.1) + (0.8 + j * 0.2) * sin(x * 0.031 + j * 1.3);
    for (const [dy, barva] of [[w * 0.9, alfa(S.pisek[2], 0.34 + j * 0.012)], [0, alfa(svet(S.pisek[0], 0.45), 0.5 - j * 0.02)]]) { c.strokeStyle = barva; c.lineWidth = w; c.beginPath(); let tah = false; for (let x = Math.floor(x0 / 4) * 4 - 4; x <= x1 + 4; x += 4) { const pr = sin(x * 0.023 + j * 2.7) + sin(x * 0.009 + j) * 0.6 > 0.85 || skalnatost(D, x) > 0.3 || (sMax > 0.02 && o > 100); if (pr) { tah = false; continue; } const y = f(x) + dy; tah ? c.lineTo(x, y) : c.moveTo(x, y); tah = true; } c.stroke(); } }
  const a0 = Math.floor(x0 / 6), a1 = Math.ceil(x1 / 6);   // zrnka a úlomky
  for (let i = a0; i <= a1; i++) for (let j = 0; j < 7; j++) { const x = (i + mriz(i, j, 41)) * 6, o = 2 + Math.pow(mriz(i, j, 42), 1.4) * 165; if (skalnatost(D, x) > 0.35) continue; const t = mriz(i, j, 43), q = 0.5 + o * 0.006 + mriz(i, j, 44) * 0.7; c.fillStyle = t < 0.45 ? alfa(S.pisek[2], 0.5) : t < 0.9 ? alfa(svet(S.pisek[0], 0.6), 0.6) : D.id === 'cerna' ? 'rgba(190,220,255,.8)' : 'rgba(214,120,100,.6)'; c.fillRect(x, dno(x) + o, q * 1.5, q); }
  c.restore();
  // hrana dna a balvany, které z ní vyčnívají
  c.strokeStyle = alfa(svet(S.pisek[0], 0.6), 0.75); c.lineWidth = 1.6; c.beginPath(); let t = false; for (const q of xs) { if (q[2] > 0.4) { t = false; continue; } t ? c.lineTo(q[0], q[1] + 0.6) : c.moveTo(q[0], q[1] + 0.6); t = true; } c.stroke();
  if (sMax > 0.3) balvany(c, D, x0 - 20, x1 + 20, yMin - 10, y1, (x, y) => { const d = y - dno(x); return d > -5 && d < 15 && skalnatost(D, x) > 0.5; });
  if (D.id === 'laguna') { if (x1 > 2560 && x0 < 3000) jeskyne(c, D); }
  for (const x of D.pruduchy || []) if (x + 60 > x0 && x - 60 < x1) komin(c, D, x);
  if (D.vrak !== null && x1 > D.vrak - 60 && x0 < D.vrak + 700) vrak(c, D);
  for (const o of D.pevne) if (o.dy >= 9 && o.x + 150 > x0 && o.x - 150 < x1) polozka(c, D, o);
}
function polozka(c, D, o) {
  const y = D.L.dno(o.x) + o.dy; c.save(); c.translate(o.x, y); if (o.dy > 5) { c.fillStyle = alfa(D.S.pisek[2], 0.42); elipsa(c, o.v * 0.18, 4, o.v * 0.95, Math.min(8, o.v * 0.16)); c.fill(); } rostlina(c, o.druh, o.v, o.b, o.sem, 0, D.S); c.restore();
}
function jeskyne(c, D) {
  const L = D.L, dira = (x, y, a, b) => { for (let i = 0; i < 3; i++) { c.fillStyle = ['rgba(20,18,22,.55)', 'rgba(8,10,14,.8)', '#04070b'][i]; const P = []; for (let q = 0; q < 10; q++) { const u = q / 10 * TAU, d = (1.18 - i * 0.12) * (0.9 + nah(q + x) * 0.2); P.push([x + cos(u) * a * d, y + sin(u) * b * d]); } krivka(c, P, true); c.fill(); } };
  dira(2652, L.dno(2690) + 32, 25, 19); const x = 2880, y = L.dno(2880) + 56; dira(x, y, 58, 34);
  c.save(); c.translate(x - 62, y + 8); NEHYBNE.kvetak(c, 17, rng(5), '#ff93c4'); c.restore(); c.save(); c.translate(x + 60, y + 14); NEHYBNE.trubky(c, 30, rng(8), '#f2c744'); c.restore();
}
function rimsa(c, D, m) {
  const r = rng(m.sem), s = m.s, w = 46 + r() * 34, [a, b, d] = D.S.skala, tm = clamp((m.y - 300) / 1800, 0, 0.5); c.save(); c.translate(m.x, m.y); c.scale(s, 1);
  const g = c.createLinearGradient(0, -20, 0, 26); g.addColorStop(0, tmav(svet(a, 0.1), tm)); g.addColorStop(0.4, tmav(b, tm)); g.addColorStop(1, tmav(d, tm)); c.fillStyle = g; const P = [[-30, -26], [-6, -19 - r() * 5], [w * 0.3, -15 - r() * 4], [w * 0.62, -10 - r() * 4], [w * 0.9, -7], [w, 0], [w * 0.86, 7 + r() * 3], [w * 0.55, 10 + r() * 6], [w * 0.2, 18 + r() * 7], [-8, 25], [-30, 36]]; c.lineJoin = 'round'; c.beginPath(); P.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill(); c.strokeStyle = alfa(d, 0.6); c.lineWidth = 1.4; c.stroke();
  c.save(); c.clip(); for (let i = 1; i < 5; i++) { const p = P[i], q = P[10 - i]; c.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.13)'; c.beginPath(); c.moveTo(P[i - 1][0], P[i - 1][1]); c.lineTo(p[0], p[1]); c.lineTo(q[0] + 9, q[1]); c.lineTo(P[11 - i][0] + 5, P[11 - i][1]); c.fill(); c.strokeStyle = alfa(d, 0.5); c.lineWidth = 1.2; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo((p[0] + q[0]) / 2 + 7, (p[1] + q[1]) / 2 - 3); c.lineTo(q[0] + 9, q[1]); c.stroke(); } c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 2.4; c.beginPath(); P.slice(0, 6).forEach((q, i) => i ? c.lineTo(q[0], q[1] + 1) : c.moveTo(q[0], q[1] + 1)); c.stroke(); c.restore();
  for (let i = 0; i < 5; i++) { const x = 4 + i * w * 0.19, h = (12 + r() * 30) * (1 - i * 0.11); c.fillStyle = tmav(i % 2 ? a : b, tm + 0.08); c.beginPath(); c.moveTo(x - 4.5, 4 + (4 - i) * 1.6); c.quadraticCurveTo(x - 1, h * 0.5 + 6, x, h + 12); c.quadraticCurveTo(x + 1.4, h * 0.5 + 6, x + 4.5, 4 + (4 - i) * 1.4); c.fill(); }
  if (m.y < 1000) { c.save(); c.translate(w * 0.42, -9); c.scale(0.8, 0.8); (r() < 0.5 ? NEHYBNE.trubky : NEHYBNE.kvetak)(c, 18 + r() * 12, r, KORAL[Math.floor(r() * 8)]); c.restore(); } c.restore();
}
function komin(c, D, x) {
  const y = D.L.dno(x) + 6; c.save(); c.translate(x, y); for (const [dx, h, w] of [[-17, 26, 11], [15, 20, 10], [0, 42, 17]]) { const g = c.createLinearGradient(dx - w, 0, dx + w, 0); g.addColorStop(0, '#8a7168'); g.addColorStop(0.4, '#4a3a3a'); g.addColorStop(1, '#1c1418'); c.fillStyle = g; const r = rng(x + dx), P = [[dx - w * 1.5, 4]]; for (let i = 1; i < 6; i++) P.push([dx - w * (1.4 - i * 0.18) + (r() - 0.5) * 4, 4 - h * i / 5.5]); P.push([dx - w * 0.42, -h], [dx + w * 0.42, -h]); for (let i = 5; i > 0; i--) P.push([dx + w * (1.4 - i * 0.18) + (r() - 0.5) * 4, 4 - h * i / 5.5]); P.push([dx + w * 1.5, 4]); c.beginPath(); P.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill(); c.fillStyle = '#ffb45a'; elipsa(c, dx, -h, w * 0.4, 1.8); c.fill(); c.fillStyle = 'rgba(240,220,120,.55)'; for (let i = 0; i < 7; i++) { elipsa(c, dx + (r() - 0.5) * w * 1.6, -h * r() * 0.8, 1.2 + r() * 2.4, 1 + r()); c.fill(); } } c.restore();
}
function koreny(c, D, k) {
  const L = D.L, r = rng(k.sem), kmen = '#8a6846', tm = '#3a2818'; c.lineCap = 'round';
  // koruna nad hladinou
  c.save(); c.translate(k.x, 0); c.fillStyle = tm; c.beginPath(); c.moveTo(-10, 0); c.quadraticCurveTo(-8, -70, -3, -152); c.lineTo(3, -152); c.quadraticCurveTo(8, -70, 11, 0); c.fill(); c.strokeStyle = tm; for (const [x, y, x2, y2] of [[0, -78, -34, -112], [1, -92, 32, -122], [0, -112, -20, -146]]) { c.lineWidth = 5; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x2 * 0.5, y - 8, x2, y2); c.stroke(); } c.fillStyle = kmen; c.beginPath(); c.moveTo(-8, 0); c.quadraticCurveTo(-6, -70, -2.4, -150); c.lineTo(0, -150); c.quadraticCurveTo(0, -70, 1, 0); c.fill();
  for (let i = 0; i < 34; i++) { const u = i / 33, x = (r() - 0.5) * (k.w * 1.9 + 60) * (i % 3 ? 1 : 0.35), y = -98 - r() * 76 + Math.abs(x) * 0.22, q = 15 + r() * 15, z = mix('#2c5a2e', '#7fb04a', u); c.fillStyle = z; for (let j = 0; j < 11; j++) { const a = r() * TAU, d = q * Math.sqrt(r()); elipsa(c, x + cos(a) * d, y + sin(a) * d * 0.6, 7, 3.4, a * 0.5); c.fill(); } } c.restore();
  for (let i = 0; i < k.n; i++) {
    const x0 = k.x + (i - (k.n - 1) / 2) * 5, dx = (i - (k.n - 1) / 2) * k.w * 2 / k.n + (r() - 0.5) * 12, xk = x0 + dx, yk = L.dno(xk) + 8, w = 5.6 - (i % 3) * 0.9, y0 = -30 - r() * 34;
    const f = u => { const a = 1 - u; return [a * a * a * x0 + 3 * a * a * u * (x0 + dx * 0.55) + 3 * a * u * u * (x0 + dx * 1.02) + u * u * u * xk, a * a * a * y0 + 3 * a * a * u * (y0 - 14) + 3 * a * u * u * (yk * 0.42) + u * u * u * yk]; };
    pas(c, f, u => w * (1 - u * 0.32), 26); c.fillStyle = tm; c.fill(); pas(c, u => { const q = f(u); return [q[0] - w * 0.24, q[1]]; }, u => w * 0.56 * (1 - u * 0.32), 26); c.fillStyle = kmen; c.fill(); pas(c, u => { const q = f(u); return [q[0] - w * 0.5, q[1]]; }, () => w * 0.14, 20); c.fillStyle = 'rgba(236,214,160,.42)'; c.fill();
    for (let j = 0; j < 10; j++) { const u = 0.3 + r() * 0.62, q = f(u); if (q[1] < 8) continue; const t = r(); c.fillStyle = t < 0.4 ? '#cfc7b2' : t < 0.7 ? 'rgba(130,168,70,.85)' : 'rgba(226,122,86,.85)'; elipsa(c, q[0] + (r() - 0.5) * w * 1.5, q[1], 1.6 + r() * 2.4, 1.3 + r() * 1.7, r() * 3); c.fill(); }
    for (let j = 0; j < 3; j++) { const q = f(0.35 + j * 0.16 + r() * 0.08); if (q[1] < 12) continue; c.strokeStyle = '#5c4329'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(q[0], q[1]); c.quadraticCurveTo(q[0] + 3, q[1] + 14, q[0] + (r() - 0.5) * 16, q[1] + 22 + r() * 18); c.stroke(); }
  }
}
function vrak(c, D) {
  const y = D.L.dno(3900), r = rng(77), pr = ['#8a6a48', '#745638', '#5c432c', '#9a7a54']; c.save(); c.beginPath(); c.moveTo(D.vrak - 260, y - 600); for (let x = D.vrak - 260; x <= D.vrak + 760; x += 8) c.lineTo(x, D.L.dno(x) + 11 + 4 * sin(x * 0.045) + 2.5 * sin(x * 0.13)); c.lineTo(D.vrak + 760, y - 600); c.clip();        // kýl je zapadlý v písku
  c.translate(D.vrak, y + 30); c.rotate(-0.07); c.lineJoin = 'round'; c.lineCap = 'round';
  const sten = (sir, barva) => { c.strokeStyle = tmav(barva, 0.5); c.lineWidth = sir + 3; c.stroke(); c.strokeStyle = barva; c.lineWidth = sir; c.stroke(); };
  // stěžně, ráhna, lana
  c.beginPath(); c.moveTo(300, -110); c.lineTo(372, -410); sten(12, '#6b4f34'); c.beginPath(); c.moveTo(268, -318); c.lineTo(452, -300); sten(6, '#7c5e40'); c.beginPath(); c.moveTo(500, -120); c.lineTo(535, -262); sten(10, '#5f4630'); c.beginPath(); c.moveTo(548, -272); c.lineTo(600, -240); sten(8, '#5f4630');
  c.strokeStyle = 'rgba(60,50,38,.85)'; c.lineWidth = 1.6; for (const [a, b, x, z] of [[372, -405, 120, -118], [372, -405, 575, -140], [452, -300, 470, -130], [268, -318, 200, -120], [535, -262, 372, -330]]) { c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo((a + x) / 2, (b + z) / 2 + 34, x, z); c.stroke(); }
  c.fillStyle = 'rgba(196,190,160,.6)'; c.beginPath(); c.moveTo(280, -314); c.quadraticCurveTo(300, -250, 286, -214); c.lineTo(308, -232); c.lineTo(322, -196); c.quadraticCurveTo(350, -250, 344, -310); c.fill();
  // trup
  const T = () => { c.beginPath(); c.moveTo(-6, 22); c.quadraticCurveTo(-44, -50, -66, -128); c.lineTo(-24, -122); c.lineTo(60, -112); c.lineTo(180, -104); c.lineTo(330, -108); c.lineTo(470, -122); c.lineTo(520, -168); c.lineTo(618, -178); c.quadraticCurveTo(628, -70, 576, 34); c.closePath(); };
  T(); c.fillStyle = '#2a1d14'; c.fill(); c.save(); T(); c.clip();
  for (let j = 0; j < 19; j++) { let x = -80 - r() * 60; const yy = -182 + j * 11.4; while (x < 640) { const d = 70 + r() * 90; if (r() > 0.05) { c.fillStyle = tmav(pr[Math.floor(r() * 4)], j * 0.018); c.beginPath(); c.roundRect(x, yy + sin(x * 0.006) * 5, d - 2, 10, 2); c.fill(); c.strokeStyle = 'rgba(255,226,170,.16)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 3, yy + 1.6 + sin(x * 0.006) * 5); c.lineTo(x + d - 6, yy + 1.6 + sin(x * 0.006) * 5); c.stroke(); c.fillStyle = 'rgba(20,12,8,.6)'; c.fillRect(x + 4, yy + 4, 2, 2); c.fillRect(x + d - 8, yy + 4, 2, 2); } x += d; } }
  const dira = (P) => { krivka(c, P, true); c.fillStyle = '#0b0a0c'; c.fill(); c.strokeStyle = '#4a3522'; c.lineWidth = 3; c.stroke(); }; dira([[120, -8], [150, -56], [204, -70], [262, -48], [280, 2], [240, 34], [160, 30]]); dira([[404, -30], [430, -62], [476, -52], [484, -16], [444, 4]]);
  c.strokeStyle = '#6e5236'; c.lineWidth = 7; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(142 + i * 36, 34); c.quadraticCurveTo(136 + i * 36, -20, 154 + i * 34, -62); c.stroke(); }
  for (let i = 0; i < 6; i++) { const x = 36 + i * 84; if (i === 2) continue; c.fillStyle = '#5a4128'; c.fillRect(x - 13, -98, 26, 21); c.fillStyle = '#0a090b'; c.fillRect(x - 10, -95, 20, 15); if (i % 2) { c.fillStyle = '#4b5a58'; c.beginPath(); c.roundRect(x - 6, -92, 26, 9, 3); c.fill(); } }
  const g = c.createLinearGradient(0, -180, 0, 30); g.addColorStop(0, 'rgba(170,220,210,.16)'); g.addColorStop(0.5, 'rgba(0,10,20,0)'); g.addColorStop(1, 'rgba(0,10,24,.5)'); c.fillStyle = g; c.fillRect(-90, -200, 740, 260); c.restore();
  c.strokeStyle = '#a5855a'; c.lineWidth = 5; c.beginPath(); c.moveTo(-68, -130); c.lineTo(-24, -124); c.lineTo(60, -114); c.lineTo(180, -106); c.lineTo(330, -110); c.lineTo(470, -124); c.stroke(); c.beginPath(); c.moveTo(516, -170); c.lineTo(622, -181); c.stroke(); c.lineWidth = 3.4; for (let i = 0; i < 9; i++) { if (i === 3 || i === 4) continue; const x = 10 + i * 52; c.beginPath(); c.moveTo(x, -114); c.lineTo(x + 2, -130); c.stroke(); }
  c.beginPath(); c.moveTo(-60, -126); c.lineTo(-150, -176); sten(8, '#7c5e40');
  // co na vraku za staletí vyrostlo
  const por = [[-10, -122, 'vetev', 26, '#ff9a6b'], [78, -112, 'kvetak', 17, '#e87aa8'], [150, -106, 'trubky', 34, '#f2c744'], [226, -104, 'mozek', 17, '#8fc07a'], [352, -112, 'trubky', 28, '#c77dff'], [410, -114, 'kvetak', 20, '#ffd166'], [560, -174, 'vetev', 30, '#ff7d9b'], [600, -178, 'kvetak', 14, '#6fd6b0'], [318, -300, 'kvetak', 9, '#ffa45c']];
  por.forEach(([x, z, d, v, b], i) => { c.save(); c.translate(x, z + 3); c.rotate(0.12); rostlina(c, d, v, b, 300 + i, 0, D.S); c.restore(); });
  c.fillStyle = 'rgba(120,150,80,.5)'; for (let i = 0; i < 26; i++) { elipsa(c, r() * 620 - 20, -r() * 90, 3 + r() * 9, 2 + r() * 3); c.fill(); }
  // kotva
  c.save(); c.translate(-88, 16); c.rotate(0.5); c.strokeStyle = '#5a5148'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, -58); c.lineTo(0, 6); c.moveTo(-24, -14); c.quadraticCurveTo(-14, 12, 0, 10); c.quadraticCurveTo(14, 12, 24, -14); c.moveTo(-14, -46); c.lineTo(14, -46); c.stroke(); c.strokeStyle = '#8a7a64'; c.lineWidth = 1.6; c.stroke(); kruh(c, 0, -64, 6); c.stroke(); c.restore(); c.restore();
}

/* ================= DÁLKA: siluety, které mizí v modru ================= */
function dalka(c, D, vr, S, V) {
  const b = D.S.dalka[vr], r = rng(500 + vr * 31 + D.id.length), prof = x => V * (0.46 - vr * 0.03) + V * 0.13 * sin(x / S * TAU * (2 + vr) + vr * 2) + V * 0.07 * sin(x / S * TAU * (5 + vr) + 1) + V * 0.025 * sin(x / S * TAU * 13);
  const s = svet(b, 0.1); c.fillStyle = b; c.strokeStyle = b; c.lineCap = 'round'; c.beginPath(); c.moveTo(-4, V); for (let x = -4; x <= S + 4; x += 6) c.lineTo(x, prof(x)); c.lineTo(S + 4, V); c.closePath(); c.fill();
  const n = D.id === 'mangrovy' ? 13 + vr * 3 : 22 + vr * 6;
  for (let i = 0; i < n; i++) { const x = r() * S, t = r(), v = V * (0.07 + r() * 0.1) * (1 + vr * 0.25), sem = Math.floor(r() * 1e5);
    for (const o of [-S, 0, S]) { const X = x + o; if (X < -V || X > S + V) continue; c.save(); c.translate(X, prof(x) + 4); const q = rng(sem); c.fillStyle = b; c.strokeStyle = b;
      if (D.id === 'mangrovy') { for (let j = 0; j < 5; j++) { const dx = (j - 2) * (V * 0.06 + q() * 6); c.lineWidth = 3 + vr * 1.4; c.beginPath(); c.moveTo((j - 2) * 3, -V * 1.2); c.bezierCurveTo(dx * 0.4, -V * 0.55, dx, -V * 0.4, dx * 1.15, 8); c.stroke(); } }
      else if (D.id === 'cerna' && t < 0.3) { c.beginPath(); c.moveTo(-v * 1.7, 6); c.lineTo(-v * 0.24, -v * 1.35); c.lineTo(v * 0.2, -v * 1.3); c.lineTo(v * 1.6, 6); c.lineTo(v * 2.7, v * 1.1); c.lineTo(-v * 2.8, v * 1.1); c.fill(); }
      else if (t < 0.36) { const vet = (px, py, a, d, m) => { if (!m) return; const x2 = px + cos(a) * d, y2 = py + sin(a) * d; c.lineWidth = m * v * 0.045; c.beginPath(); c.moveTo(px, py); c.lineTo(x2, y2); c.stroke(); vet(x2, y2, a - 0.4 - q() * 0.15, d * 0.76, m - 1); vet(x2, y2, a + 0.4 + q() * 0.15, d * 0.76, m - 1); }; vet(0, 0, -PI / 2, v * 0.42, 5); }
      else if (t < 0.6) { c.beginPath(); c.ellipse(0, 4, v * 0.8, v * 0.75, 0, PI, 0); c.fill(); c.fillRect(-v * 0.8, 3, v * 1.6, v * 1.7); }
      else if (t < 0.78) { c.fillRect(-v * 0.09, -v * 0.8, v * 0.18, v * 0.85); c.beginPath(); c.ellipse(0, -v * 0.8, v * 1.05, v * 0.1, 0, 0, TAU); c.fill(); c.beginPath(); c.ellipse(v * 0.1, -v * 0.48, v * 0.75, v * 0.08, 0, 0, TAU); c.fill(); }
      else { for (let j = 0; j < 4; j++) { c.beginPath(); c.roundRect((j - 2) * v * 0.24, -v * (0.6 + q() * 0.6), v * 0.19, v * 1.4, v * 0.09); c.fill(); } } c.restore(); } }
  const g = c.createLinearGradient(0, V * 0.2, 0, V * 0.55); g.addColorStop(0, alfa(s, 0.5)); g.addColorStop(1, alfa(s, 0)); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(0, 0, S, V);
  c.globalCompositeOperation = 'destination-out'; const m = c.createLinearGradient(0, V * 0.42, 0, V); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,1)'); c.fillStyle = m; c.fillRect(0, 0, S, V); if (D.id === 'mangrovy') { const h = c.createLinearGradient(0, 0, 0, V * 0.26); h.addColorStop(0, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = h; c.fillRect(0, 0, S, V * 0.26); } c.globalCompositeOperation = 'source-over';
}
/* ostrůvek s palmami na obzoru (pata v počátku) */
function ostrov(c, sem, v) {
  const r = rng(sem), b = '#4f8f6a'; c.fillStyle = '#ead9a8'; elipsa(c, 0, 0, v * 1.5, v * 0.1); c.fill(); c.fillStyle = tmav(b, 0.15); c.beginPath(); c.moveTo(-v * 1.25, 0); c.bezierCurveTo(-v * 0.8, -v * 0.4, -v * 0.35, -v * 0.62, 0, -v * 0.52); c.bezierCurveTo(v * 0.5, -v * 0.44, v * 0.8, -v * 0.14, v * 1.3, 0); c.fill(); c.fillStyle = svet(b, 0.08); for (let i = 0; i < 16; i++) { const x = (r() * 2 - 1) * v; elipsa(c, x, -v * 0.1 - r() * v * 0.26 * (1 - Math.abs(x) / v), v * 0.14, v * 0.09); c.fill(); }
  c.lineCap = 'round'; for (let i = 0; i < 6; i++) { const x = (r() * 2 - 1) * v * 1.05, h = v * (0.5 + r() * 0.35), n = (r() - 0.5) * v * 0.3; c.strokeStyle = '#6b5138'; c.lineWidth = v * 0.035; c.beginPath(); c.moveTo(x, -v * 0.04); c.quadraticCurveTo(x + n * 0.2, -h * 0.6, x + n, -h); c.stroke(); c.strokeStyle = '#3c7a4a'; c.lineWidth = v * 0.036; for (let j = 0; j < 7; j++) { const a = -PI + j / 6 * PI; c.beginPath(); c.moveTo(x + n, -h); c.quadraticCurveTo(x + n + cos(a) * v * 0.15, -h - v * 0.12 + sin(a) * v * 0.03, x + n + cos(a) * v * 0.26, -h + v * (0.05 + 0.05 * Math.abs(cos(a)))); c.stroke(); } }
}
function mrak(c, sem, v) { for (const [dy, b, a] of [[v * 0.05, '#c3dcec', 0.9], [0, '#ffffff', 0.95]]) { const q = rng(sem); c.fillStyle = alfa(b, a); for (let i = 0; i < 9; i++) { const x = (q() * 2 - 1) * v, w = v * (0.2 + q() * 0.2) * (1 - Math.abs(x) / v * 0.5); c.beginPath(); c.ellipse(x, -w * 0.32 + dy, w, w * 0.55, 0, 0, TAU); c.fill(); } } }
/* obří zéva: o = otevření 0–1 */
function zeva(c, o, perla) {
  c.fillStyle = 'rgba(40,30,20,.3)'; elipsa(c, 4, 9, 54, 9); c.fill();
  const misa = (dole) => { const n = 5, P = []; for (let i = 0; i <= n * 4; i++) { const u = i / (n * 4), x = -46 + 92 * u, vl = Math.abs(sin(u * n * PI)); P.push([x, dole ? 2 + vl * 3 : -2 - 7 * vl - sin(PI * u) * 4]); } c.beginPath(); c.moveTo(-46, dole ? 2 : 0); P.forEach(q => c.lineTo(q[0], q[1])); if (dole) c.bezierCurveTo(42, 22, -42, 22, -46, 2); else c.bezierCurveTo(46, 4, -46, 4, -46, 0); c.closePath(); };
  misa(true); const g = c.createLinearGradient(0, 0, 0, 18); g.addColorStop(0, '#e6dcc4'); g.addColorStop(1, '#7c7362'); c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(80,66,48,.5)'; c.lineWidth = 1.4; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(-46 + i * 18.4, 3); c.quadraticCurveTo(-30 + i * 12, 12, -20 + i * 8, 16); c.stroke(); }
  if (o > 0.05) { c.fillStyle = '#1c2a4a'; c.beginPath(); c.ellipse(0, 0, 43, 6 + o * 14, 0, PI, 0); c.fill(); for (const [m, b] of [[1, '#2a63c8'], [0.72, '#2fb6c8'], [0.42, '#16356e']]) { c.fillStyle = b; c.beginPath(); c.moveTo(-43 * m, 3); for (let i = 0; i <= 24; i++) { const u = i / 24; c.lineTo(-43 * m + 86 * m * u, 2 - (4 + o * 10) * m * sin(PI * u) - 2.6 * sin(u * 26) * m); } c.lineTo(43 * m, 4); c.quadraticCurveTo(0, 12, -43 * m, 3); c.fill(); } c.fillStyle = 'rgba(160,255,240,.8)'; for (let i = 0; i < 17; i++) { kruh(c, -38 + i * 4.8, 1 - sin(PI * i / 16) * (3 + o * 8), 0.9); c.fill(); } }
  if (perla && o > 0.4) { const y = -2 - o * 4, q = c.createRadialGradient(-1.6, y - 2, 0.3, 0, y, 6); q.addColorStop(0, '#ffffff'); q.addColorStop(0.6, '#f3e6e2'); q.addColorStop(1, '#b9a7b6'); c.fillStyle = q; kruh(c, 0, y, 5.6); c.fill(); }
  c.save(); c.translate(-46, 0); c.rotate(-o * 0.52); c.translate(46, 0); c.scale(1, 1.55); misa(false); const h = c.createLinearGradient(0, -14, 0, 2); h.addColorStop(0, '#f2ead6'); h.addColorStop(1, '#978c76'); c.fillStyle = h; c.fill(); c.strokeStyle = 'rgba(80,66,48,.45)'; c.lineWidth = 1.2; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(-46 + i * 18.4, -4); c.lineTo(-40 + i * 16, 0); c.stroke(); } c.fillStyle = 'rgba(214,120,150,.55)'; elipsa(c, -14, -8, 6, 2); c.fill(); elipsa(c, 20, -7, 4, 1.6); c.fill(); c.restore();
}
window.LagunaScena = { STYL, osad, teren, rostlina, obal, HYBNE, dalka, ostrov, mrak, zeva, skalnatost, rng, hl, clamp };
})();
