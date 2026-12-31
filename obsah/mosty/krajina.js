/* ============================================================
   Mostní dílna – krajina staveniště. Kreslí se na samostatné plátno pod
   mostem a jen když se změní pohled, téma nebo terén; při jízdě tedy
   nestojí nic. Vše je nakreslené kódem, rozmístění je dané číslem místa.
   ============================================================ */
(function (koren) {
  'use strict';
  // čtyři nálady: barvy pro den a pro soumrak (tmavá témata); pořadí = m.krajina
  const NALADY = [
    { id: 'leto', nazev: 'Léto', den: { nebe: ['#7fb6e6', '#d9ecf7'], slunce: '#fff6d8', dal: ['#a9c3d4', '#86a9b3', '#5f8b7c'], les: ['#3f7455', '#2f5f45'], trava: '#6fa04a', skala: '#a08a70', voda: ['#5fa9c9', '#2f7ea6'] }, noc: { nebe: ['#0e1a30', '#2c4560'], slunce: '#f1ead2', dal: ['#23374b', '#1c2f3f', '#172a33'], les: ['#14282a', '#0f2022'], trava: '#33502f', skala: '#57493b', voda: ['#27566f', '#173c54'] }, listnate: 0.45 },
    { id: 'podzim', nazev: 'Podzim', den: { nebe: ['#93b4cf', '#f6e3c8'], slunce: '#ffeec2', dal: ['#bcb8b6', '#a99a87', '#94815f'], les: ['#a8652b', '#7d5a2c'], trava: '#a09a45', skala: '#a48b6d', voda: ['#6f9fb0', '#3d7488'] }, noc: { nebe: ['#171a30', '#5a4150'], slunce: '#ffe6bd', dal: ['#372f42', '#2f2834', '#2a2428'], les: ['#3b2a1c', '#2c2018'], trava: '#4b4425', skala: '#5c4b3a', voda: ['#38546a', '#203a4d'] }, listnate: 0.75 },
    { id: 'hory', nazev: 'Hory', den: { nebe: ['#5e9fdc', '#d5e8f5'], slunce: '#fffbe8', dal: ['#9fb4c9', '#7d95a8', '#567a70'], les: ['#2f6250', '#245041'], trava: '#7a9e58', skala: '#93918d', voda: ['#5fb7c4', '#2b8399'] }, noc: { nebe: ['#0a1428', '#25496a'], slunce: '#eef2ff', dal: ['#2b3d55', '#21344a', '#162c36'], les: ['#0f2529', '#0b1c20'], trava: '#2e4634', skala: '#4d4e52', voda: ['#23617a', '#133f58'] }, listnate: 0.05, snih: true },
    { id: 'zima', nazev: 'Zima', den: { nebe: ['#a9c6de', '#f0f4f8'], slunce: '#fffaf0', dal: ['#cfdbe5', '#b9cad6', '#93abb4'], les: ['#557a78', '#406462'], trava: '#e9f0f5', skala: '#8f8b88', voda: ['#7fa9bd', '#4b7f98'] }, noc: { nebe: ['#0d1626', '#34506c'], slunce: '#f4f7ff', dal: ['#3a4d62', '#30435a', '#22374a'], les: ['#1b3038', '#13252d'], trava: '#8a9bab', skala: '#4d4c4f', voda: ['#2f566d', '#1c3d53'] }, listnate: 0.12, snih: true, zima: true },
  ];
  const cis = b => b[0] === '#' ? [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16)) : b.match(/[\d.]+/g).slice(0, 3).map(Number);
  const smes = (a, b, t) => { const p = cis(a), q = cis(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',')})`; }, pru = (a, t) => `rgba(${cis(a).join(',')},${t})`;
  const sum = i => { let h = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };   // stálá „náhoda“ podle čísla

  /** p: { cx, m, X, Y, z, ox, W, H, svetle, pozadi (barva tématu), zem, zem2 } */
  function nakresli(p) {
    const { cx, m, X, Y, z, ox, W, H, svetle } = p, t = m.teren, y1 = t.y1 || 0, N = NALADY[m.krajina || 0] || NALADY[0], b0 = svetle ? N.den : N.noc, B = {}, cis0 = Math.round(t.L * 7 + t.hloubka * 13), seme = i => sum(i * 31 + cis0);
    const dotyk = c => smes(c, p.pozadi, 0.14);       // trocha barvy tématu, ať obraz k stránce patří
    B.nebe = b0.nebe.map(dotyk); B.dal = b0.dal.map(dotyk); B.les = b0.les.map(dotyk); B.trava = dotyk(b0.trava); B.skala = dotyk(b0.skala); B.voda = b0.voda.map(dotyk); B.slunce = b0.slunce; const tma = svetle ? '#2b2a33' : '#04070d', svit = svetle ? '#ffffff' : '#9fb7cf';
    const hv = Y(-t.voda), dno = Y(-t.hloubka), zv = Math.max(9, Math.min(z, 42)), obzor = Y(Math.min(0, y1)) + Math.min(30, (hv - Y(0)) * 0.25), cesta = (b, f) => { cx.beginPath(); b.forEach((q, i) => i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1])); cx.closePath(); cx.fillStyle = f; cx.fill(); };

    /* obloha */
    let g = cx.createLinearGradient(0, 0, 0, Math.max(60, obzor)); g.addColorStop(0, B.nebe[0]); g.addColorStop(1, B.nebe[1]); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    const sx = W * (0.62 + seme(1) * 0.26), sy = Math.max(34, H * (0.1 + seme(2) * 0.08)), sr = Math.max(13, Math.min(34, W * 0.022));
    if (!svetle) { cx.fillStyle = '#ffffff'; const n = Math.min(150, W * H / 9000); for (let i = 0; i < n; i++) { const y = seme(100 + i) * obzor * 0.8; cx.globalAlpha = (0.15 + seme(300 + i) * 0.55) * (1 - y / Math.max(1, obzor)); const r = 0.5 + seme(500 + i) * 0.9; cx.fillRect(seme(200 + i) * W, y, r * 1.6, r * 1.6); } cx.globalAlpha = 1; }
    g = cx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * (svetle ? 7 : 5)); g.addColorStop(0, pru(B.slunce, svetle ? 0.75 : 0.32)); g.addColorStop(1, pru(B.slunce, 0)); cx.fillStyle = g; cx.fillRect(sx - sr * 7, sy - sr * 7, sr * 14, sr * 14);
    cx.fillStyle = B.slunce; cx.beginPath(); cx.arc(sx, sy, sr, 0, 7); cx.fill(); if (!svetle) { cx.fillStyle = pru('#7d8696', 0.35); for (const [a, b, r] of [[-0.3, -0.2, 0.22], [0.25, 0.3, 0.3], [0.35, -0.35, 0.14]]) { cx.beginPath(); cx.arc(sx + a * sr, sy + b * sr, r * sr, 0, 7); cx.fill(); } }
    for (let i = 0; i < 6; i++) {                    // oblaka
      const x = seme(20 + i) * (W + 200) - 100, y = H * (0.05 + seme(30 + i) * 0.24), s = (0.6 + seme(40 + i) * 0.9) * Math.min(64, W * 0.05 + 18); cx.fillStyle = pru(svetle ? '#ffffff' : '#8fa6bf', svetle ? 0.62 : 0.1); cx.beginPath();
      for (let k = 0; k < 5; k++) { const r = s * (0.32 + 0.3 * Math.sin((k + 0.7) / 5 * Math.PI)); cx.moveTo(x + k * s * 0.42 + r, y - r * 0.5); cx.arc(x + k * s * 0.42, y - r * 0.5, r, 0, 7); } cx.rect(x - s * 0.1, y - s * 0.16, s * 1.9, s * 0.2); cx.fill();
    }
    /* hory a kopce: hřbety s vlastní paralaxou */
    const hrbet = (vys, per, f, hrot) => px => { const x = (px - ox) / zv; if (!hrot) return obzor - zv * vys * (0.55 + 0.3 * Math.sin(x / per + f) + 0.15 * Math.sin(x / per * 2.3 + f * 3)); const u = x / per + f, k = Math.floor(u), v = 0.35 + 0.65 * sum(k * 17 + cis0), e = 1 - Math.abs((u - k) * 2 - 1); return obzor - zv * vys * (0.25 + v * e * 0.75 + 0.05 * Math.sin(x * 2.1 + f)); };
    const vrstva = (f, barva, krok) => { cx.beginPath(); cx.moveTo(0, H); for (let px = 0; px <= W + krok; px += krok) cx.lineTo(px, f(px)); cx.lineTo(W + krok, H); cx.closePath(); cx.fillStyle = barva; cx.fill(); };
    const h1 = hrbet(N.id === 'hory' || N.zima ? 8.5 : 5.2, N.id === 'hory' ? 9 : 13, 0.7 + seme(3), N.id === 'hory'), h2 = hrbet(3.6, 8, 2.1 + seme(4)), h3 = hrbet(2.1, 5.5, 4.4 + seme(5));
    vrstva(h1, B.dal[0], 5);
    if (N.id === 'hory') { cx.save(); cx.beginPath(); cx.moveTo(0, H); for (let px = 0; px <= W + 5; px += 5) cx.lineTo(px, h1(px)); cx.lineTo(W + 5, H); cx.closePath(); cx.clip(); cx.fillStyle = pru(svetle ? '#ffffff' : '#a9bdd4', svetle ? 0.85 : 0.5); cx.beginPath(); cx.moveTo(0, 0); const hr = obzor - zv * 8.5 * 0.52; for (let px = 0; px <= W + 8; px += 8) cx.lineTo(px, hr + (sum(Math.floor((px - ox) / 8) + 999) - 0.5) * zv * 0.9); cx.lineTo(W + 8, 0); cx.closePath(); cx.fill(); cx.restore(); }
    vrstva(h2, B.dal[1], 6);
    if (!svetle) { cx.fillStyle = '#ffd68a'; for (let i = 0; i < 9; i++) { const px = W * (0.08 + seme(60) * 0.6) + seme(61 + i) * 90 - 45; cx.globalAlpha = 0.75; cx.fillRect(px, h2(px) + 5 + seme(80 + i) * 9, 2, 2); } cx.globalAlpha = 1; }
    vrstva(h3, B.dal[2], 6);

    /* les: vzdálený okraj, v údolí klesá k vodě */
    const sirka = Math.max(1, X(t.L) - X(0)), svah = (px, hl) => { const u = Math.max(0, Math.min(1, (px - X(0)) / sirka)); return obzor + (hv - obzor) * hl * Math.sin(u * Math.PI); };
    for (const [hl, bar, vys, k] of [[0.3, smes(B.dal[2], B.les[0], 0.55), 1.2, 2], [0.58, B.les[0], 1.6, 0], [0.88, B.les[1], 2, 1]]) {
      const krok = Math.max(5, zv * (0.36 + 0.06 * vys)), od = Math.floor(-ox / krok) - 1, tony = [bar, smes(bar, tma, 0.1), smes(bar, svit, svetle ? 0.1 : 0.05)], dalka = zv * (k === 1 ? 0.5 : 0.1); cx.beginPath(); cx.moveTo(-10, H); for (let px = -10; px <= W + 20; px += 10) cx.lineTo(px, svah(px, hl) + dalka); cx.lineTo(W + 20, H); cx.closePath(); cx.fillStyle = bar; cx.fill();
      for (let i = od; i * krok + ox < W + krok; i++) {   // strom po stromu: smrk o třech patrech, nebo kulatá koruna
        const c = sum(i * 13 + k * 77 + cis0), px = i * krok + ox + (c - 0.5) * krok * 0.5, y = svah(px, hl) + dalka + 2, v = zv * vys * (0.45 + 0.55 * c), listnaty = sum(i * 29 + k * 7 + cis0) < N.listnate; cx.fillStyle = tony[Math.floor(sum(i * 7 + k) * 3)]; cx.beginPath();
        if (listnaty) { const r = Math.min(krok * 0.85, v * 0.42); cx.arc(px, y - v * 0.42, r, 0, 7); cx.rect(px - r * 0.8, y - v * 0.42, r * 1.6, v * 0.42); } else { const w = krok * 0.72; cx.moveTo(px, y - v); for (const [a, b] of [[0.42, 0.62], [0.24, 0.62], [0.72, 0.3], [0.42, 0.3], [1, 0]]) cx.lineTo(px + a * w, y - b * v); for (const [a, b] of [[1, 0], [0.42, 0.3], [0.72, 0.3], [0.24, 0.62], [0.42, 0.62]]) cx.lineTo(px - a * w, y - b * v); cx.closePath(); } cx.fill();
        if (N.zima && !listnaty) { cx.fillStyle = pru('#ffffff', svetle ? 0.5 : 0.22); cx.beginPath(); cx.moveTo(px, y - v); cx.lineTo(px + krok * 0.3, y - 0.62 * v); cx.lineTo(px - krok * 0.12, y - 0.7 * v); cx.closePath(); cx.fill(); }
      }
      g = cx.createLinearGradient(0, obzor, 0, hv); g.addColorStop(0, pru(B.nebe[1], 0)); g.addColorStop(1, pru(B.nebe[1], svetle ? 0.26 : 0.12)); cx.fillStyle = g; cx.fillRect(X(0), obzor, sirka, Math.max(0, hv - obzor));   // opar nad vodou
    }

    /* voda: hladina v pohledu a pod ní průřez se dnem */
    const pas = Math.max(5, Math.min(30, z * 0.8)); g = cx.createLinearGradient(0, hv - pas, 0, hv); g.addColorStop(0, smes(B.voda[0], B.nebe[1], 0.45)); g.addColorStop(1, B.voda[0]); cx.fillStyle = g; cx.fillRect(X(0), hv - pas, sirka, pas + 1);
    cx.strokeStyle = pru(svit, svetle ? 0.5 : 0.22); cx.lineWidth = 1.2; for (let i = 0; i < 26; i++) { const y = hv - pas * (0.1 + seme(400 + i) * 0.8), x = X(0) + seme(430 + i) * sirka, d = 6 + seme(460 + i) * 26; cx.beginPath(); cx.moveTo(x, y); cx.lineTo(Math.min(X(t.L), x + d), y); cx.stroke(); }
    g = cx.createLinearGradient(0, hv, 0, dno); g.addColorStop(0, B.voda[0]); g.addColorStop(1, smes(B.voda[1], tma, 0.25)); cx.fillStyle = g; cx.fillRect(X(0), hv, sirka, dno - hv + 2);
    cx.fillStyle = pru(svit, svetle ? 0.55 : 0.28); cx.fillRect(X(0), hv - 0.8, sirka, 1.8);
    if (dno - hv > 22) for (let i = 0; i < 3; i++) { const x = X(0) + (0.15 + seme(480 + i) * 0.7) * sirka, y = hv + (0.35 + seme(485 + i) * 0.4) * (dno - hv), r = Math.min(9, z * 0.25), s = seme(490 + i) < 0.5 ? -1 : 1; cx.fillStyle = pru(tma, 0.3); cx.beginPath(); cx.ellipse(x, y, r, r * 0.36, 0, 0, 7); cx.fill(); cx.beginPath(); cx.moveTo(x - s * r * 0.8, y); cx.lineTo(x - s * r * 1.6, y - r * 0.4); cx.lineTo(x - s * r * 1.6, y + r * 0.4); cx.fill(); }

    /* skála: břehy a dno */
    const D = H + 30, tmava = smes(B.skala, tma, svetle ? 0.42 : 0.5), svetla = smes(B.skala, svit, svetle ? 0.3 : 0.12);
    const breh = (x0, y0, s) => {                     // s = −1 levý, 1 pravý; hrana u řeky je svislá v x0
      const kraj = s < 0 ? -30 : W + 30, tvar = [[kraj, Y(y0)], [X(x0), Y(y0)], [X(x0), dno], [X(x0) - s * z * 0.7, D], [kraj, D]]; cesta(tvar, B.skala); cx.save(); cx.beginPath(); tvar.forEach((q, i) => i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1])); cx.closePath(); cx.clip();
      for (let i = 0; i < 24; i++) {                  // vrstvy
        const y = y0 - 0.5 - i * 0.85 - seme(520 + i) * 0.4, v = 0.25 + seme(560 + i) * 0.4; if (Y(y) > H + 20) break; cx.beginPath(); const n = Math.ceil(Math.abs(kraj - X(x0)) / 26) + 1; for (let k = 0; k <= n; k++) cx.lineTo(X(x0) + s * k * 26, Y(y) + Math.sin(k * 0.9 + i * 2 + s) * z * 0.07); for (let k = n; k >= 0; k--) cx.lineTo(X(x0) + s * k * 26, Y(y - v) + Math.sin(k * 0.7 + i + s) * z * 0.09); cx.closePath(); cx.fillStyle = i % 2 ? pru(tmava, 0.24) : pru(svetla, 0.2); cx.fill();
      }
      cx.strokeStyle = pru(tmava, 0.6); cx.lineWidth = Math.max(1, z * 0.035); for (let i = 0; i < 30; i++) { const x = x0 + s * (0.1 + seme(600 + i) * 7), y = y0 - 0.6 - seme(640 + i) * (t.hloubka + 1), d = 0.25 + seme(680 + i) * 0.8; cx.beginPath(); cx.moveTo(X(x), Y(y)); cx.lineTo(X(x + s * 0.12), Y(y - d * 0.5)); cx.lineTo(X(x - s * 0.06), Y(y - d)); cx.stroke(); }
      g = cx.createLinearGradient(X(x0), 0, X(x0) + s * z * 1.6, 0); g.addColorStop(0, pru(s < 0 ? tma : svit, s < 0 ? 0.34 : svetle ? 0.34 : 0.12)); g.addColorStop(1, pru(s < 0 ? tma : svit, 0)); cx.fillStyle = g; cx.fillRect(Math.min(X(x0), X(x0) + s * z * 1.6), Y(y0), z * 1.6, D);   // stín a osvětlená stěna
      cx.fillStyle = pru(B.voda[1], 0.25); cx.fillRect(Math.min(X(x0), X(x0) + s * z * 0.5), hv, z * 0.5, D); cx.restore();
      cx.strokeStyle = pru(tma, 0.55); cx.lineWidth = 1.4; cx.beginPath(); cx.moveTo(X(x0), Y(y0)); cx.lineTo(X(x0), dno); cx.stroke();
    };
    g = cx.createLinearGradient(0, dno, 0, Math.max(dno + 1, H)); g.addColorStop(0, smes(B.skala, tma, 0.35)); g.addColorStop(1, smes(B.skala, tma, 0.62)); cx.fillStyle = g; cx.fillRect(-5, dno, W + 10, D - dno);
    for (let i = 0; i < 40; i++) { const x = X(0) + (i + seme(700 + i)) / 40 * sirka, r = Math.max(1.5, z * (0.06 + seme(740 + i) * 0.16)); cx.fillStyle = smes(B.skala, i % 3 ? tma : svit, 0.2 + seme(780 + i) * 0.2); cx.beginPath(); cx.ellipse(x, dno + r * 0.15, r * 1.3, r * 0.8, 0, Math.PI, 0); cx.fill(); }
    breh(0, 0, -1); breh(t.L, y1, 1);

    /* stromy na březích, za silnicí */
    const strom = (x, y, v, druh, i) => {
      const px = X(x), py = Y(y), h = v * z, a = B.les[i % 2]; cx.fillStyle = smes(a, tma, 0.35); cx.fillRect(px - h * 0.022, py - h * 0.3, h * 0.044, h * 0.3);
      if (druh) { for (const [dx, dy, r, k] of [[-0.16, 0.52, 0.17, 0.12], [0.15, 0.55, 0.16, 0], [0, 0.74, 0.2, 0], [-0.05, 0.6, 0.18, 0.1]]) { cx.fillStyle = smes(a, k ? svit : tma, k || 0.08); cx.beginPath(); cx.arc(px + dx * h, py - dy * h, r * h, 0, 7); cx.fill(); } if (N.zima) { cx.fillStyle = pru('#ffffff', svetle ? 0.7 : 0.35); cx.beginPath(); cx.arc(px, py - 0.8 * h, 0.16 * h, Math.PI, 0); cx.fill(); } }
      else for (let k = 0; k < 4; k++) { const y0 = py - h * (0.14 + k * 0.2), s = h * (0.2 - k * 0.038), v2 = h * 0.32; cesta([[px - s, y0], [px, y0 - v2], [px + s, y0]], smes(a, tma, 0.05 + 0.04 * (3 - k))); cesta([[px - s, y0], [px, y0 - v2], [px - s * 0.12, y0]], smes(a, svit, svetle ? 0.13 : 0.07)); if (N.zima) cesta([[px - s * 0.45, y0 - v2 * 0.55], [px, y0 - v2], [px + s * 0.45, y0 - v2 * 0.55], [px + s * 0.12, y0 - v2 * 0.45], [px - s * 0.15, y0 - v2 * 0.5]], pru('#ffffff', svetle ? 0.85 : 0.4)); }
    };
    for (const [x0, y0, s] of [[0, 0, -1], [t.L, y1, 1]]) { const kraj = s < 0 ? (0 - ox) / z - 2 : (W - ox) / z + 2; for (let i = 0, x = x0 + s * 1.6; s * (kraj - x) > 0 && i < 60; i++) { x += s * (0.7 + seme(800 + i + s) * 2.4); strom(x, y0, 2.6 + seme(830 + i + s) * 3.4, seme(860 + i + s) < N.listnate, i); } }

    /* tráva a silnice nebo kolej */
    const vlak = (koren.MOSTY.VOZIDLA[m.vozidlo] || {}).vlak;
    for (const [x0, y0, s] of [[0, 0, -1], [t.L, y1, 1]]) {
      const a = s < 0 ? -5 : X(x0), w = s < 0 ? X(x0) + 5 : W - X(x0) + 5, y = Y(y0); if (w <= 0) continue; const tl = Math.max(4, z * 0.2); cx.fillStyle = B.trava; cx.fillRect(a, y, w, tl); cx.fillStyle = smes(B.trava, tma, 0.25);
      for (let k = 0; k * 9 < w && k < 500; k++) { const px = s < 0 ? X(x0) - k * 9 : X(x0) + k * 9, r = 3 + seme(900 + k) * 5; cx.beginPath(); cx.moveTo(px - 4, y + tl - 1); cx.lineTo(px, y + tl + r * z / 40); cx.lineTo(px + 4, y + tl - 1); cx.fill(); }
      for (let k = 0; k < 40; k++) { const px = X(x0 + s * (0.8 + k * 0.55 + seme(940 + k) * 0.5)); if (px < -5 || px > W + 5) break; cx.strokeStyle = smes(B.trava, k % 2 ? tma : svit, 0.18); cx.lineWidth = 1; for (const q of [-2, 0, 2]) { cx.beginPath(); cx.moveTo(px + q * 0.6, y); cx.lineTo(px + q * 1.6, y - z * 0.09 - seme(k + 970) * z * 0.12); cx.stroke(); } }
      const vys = Math.max(3, z * 0.1); cx.fillStyle = vlak ? smes(B.skala, tma, 0.2) : svetle ? '#5d6068' : '#30333b'; cx.fillRect(a, y - 1, w, vys + 1);
      if (vlak) { cx.fillStyle = smes('#6b4a2c', tma, svetle ? 0.1 : 0.4); for (let k = 0; k < 200; k++) { const px = X(x0 + s * (0.15 + k * 0.6)); if (px < -10 || px > W + 10) break; cx.fillRect(px - z * 0.1, y + 0.5, Math.max(2, z * 0.2), Math.max(2, z * 0.08)); } cx.fillStyle = svetle ? '#8b929c' : '#7b8694'; cx.fillRect(a, y - 1.5, w, Math.max(1.8, z * 0.035)); }
      else { cx.fillStyle = pru('#ffffff', svetle ? 0.8 : 0.35); for (let k = 0; k < 90; k++) { const px = X(x0 + s * (1 + k * 1.8)); if (px < -40 || px > W + 40) break; cx.fillRect(px, y + vys * 0.25, Math.max(4, z * 0.7), Math.max(1, vys * 0.18)); }
        cx.strokeStyle = svetle ? '#8d949e' : '#59626e'; cx.lineWidth = Math.max(1.3, z * 0.05); for (let k = 0; k < 60; k++) { const px = X(x0 + s * (0.7 + k * 1.5)); if (px < -40 || px > W + 40) break; cx.beginPath(); cx.moveTo(px, y); cx.lineTo(px, y - z * 0.62); cx.stroke(); } cx.lineWidth = Math.max(2, z * 0.11); cx.beginPath(); cx.moveTo(X(x0 + s * 0.6), y - z * 0.52); cx.lineTo(s < 0 ? -10 : W + 10, y - z * 0.52); cx.stroke(); }
      // betonová opěra na hraně břehu
      const op = s < 0 ? X(x0) - z * 0.55 : X(x0), beton = svetle ? '#b9b7b1' : '#5d6068'; cx.fillStyle = beton; cx.fillRect(op, y + 1, z * 0.55, z * 0.95); cx.fillStyle = pru(tma, 0.22); cx.fillRect(op, y + z * 0.5, z * 0.55, Math.max(1, z * 0.03)); cx.strokeStyle = pru(tma, 0.5); cx.lineWidth = 1.2; cx.strokeRect(op, y + 1, z * 0.55, z * 0.95);
    }
    for (const [x, y] of m.kotvy) if (y < -0.5 && (Math.abs(x) < 0.01 || Math.abs(x - t.L) < 0.01)) { const s = x < 0.01 ? -1 : 1, px = s < 0 ? X(x) - z * 0.6 : X(x); cx.fillStyle = svetle ? '#b9b7b1' : '#5d6068'; cx.fillRect(px, Y(y) - z * 0.3, z * 0.6, z * 0.75); cx.strokeStyle = pru(tma, 0.5); cx.lineWidth = 1.2; cx.strokeRect(px, Y(y) - z * 0.3, z * 0.6, z * 0.75); }
    /* pilíře v řece */
    for (const q of t.pilire || []) {
      const w = 0.55, tvar = [[X(q[0] - w), Y(q[1] - 0.12)], [X(q[0] + w), Y(q[1] - 0.12)], [X(q[0] + w * 1.6), D], [X(q[0] - w * 1.6), D]]; cesta(tvar, smes(B.skala, svit, svetle ? 0.25 : 0.1)); cx.save(); cx.beginPath(); tvar.forEach((c, i) => i ? cx.lineTo(...c) : cx.moveTo(...c)); cx.clip(); cx.strokeStyle = pru(tma, 0.4); cx.lineWidth = 1.1;
      for (let y = q[1] - 0.7, i = 0; y > -t.hloubka - 1; y -= 0.55, i++) { cx.beginPath(); cx.moveTo(X(q[0] - 1), Y(y)); cx.lineTo(X(q[0] + 1), Y(y)); for (const k of i % 2 ? [-0.3, 0.3] : [-0.6, 0, 0.6]) { cx.moveTo(X(q[0] + k), Y(y)); cx.lineTo(X(q[0] + k), Y(y - 0.55)); } cx.stroke(); } g = cx.createLinearGradient(X(q[0] - 1), 0, X(q[0] + 1), 0); g.addColorStop(0, pru(svit, 0.18)); g.addColorStop(1, pru(tma, 0.4)); cx.fillStyle = g; cx.fillRect(X(q[0] - 1), 0, z * 2, D); cx.fillStyle = pru(B.voda[1], 0.35); cx.fillRect(X(q[0] - 1), hv, z * 2, dno - hv); cx.restore();
      cx.fillStyle = svetle ? '#c6c4bd' : '#6a6d74'; cx.fillRect(X(q[0] - 0.75), Y(q[1] - 0.05), z * 1.5, Math.max(3, z * 0.18));
    }
    return { voda: B.voda, svit, hv, dno, tma };
  }
  koren.MOSTY_KRAJINA = { nakresli, NALADY };
})(window);
