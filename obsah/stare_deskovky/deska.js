/* Staré deskové hry – vzhled: dřevo (mlýn), kůže v dřevěném rámu (vrhcáby), kámen (hnefatafl), kameny a kostky.
   Všechno se kreslí výpočtem, žádné cizí obrázky. Souřadnice desek jsou logické (viz ROZMERY), plátno si je přepočítá. */
(function (g) {
  'use strict';
  // ---------- šum ----------
  const TAB = new Float32Array(65536); { let s = 20261230; for (let i = 0; i < 65536; i++) { s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9E3779B9 | 0; TAB[i] = ((s ^ s >>> 13) >>> 0) / 4294967296; } }
  const h2 = (x, y) => TAB[(x * 73 + y * 9176 + (y >> 3) * 31) & 65535];
  const hl = t => t * t * (3 - 2 * t);
  function sum(x, y) { const X = Math.floor(x), Y = Math.floor(y), a = hl(x - X), b = hl(y - Y); return (h2(X, Y) * (1 - a) + h2(X + 1, Y) * a) * (1 - b) + (h2(X, Y + 1) * (1 - a) + h2(X + 1, Y + 1) * a) * b; }
  function fbm(x, y, n) { let v = 0, a = .5, s = 0; for (let i = 0; i < n; i++) { v += a * sum(x, y); s += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= .5; } return v / s; }
  const mix = (a, b, t) => a + (b - a) * t, mez = (x, a, b) => x < a ? a : x > b ? b : x;
  const barva = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function platno(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function textura(w, h, fn) {
    const c = platno(w, h), x = c.getContext('2d'), d = x.createImageData(c.width, c.height), p = d.data, o = [0, 0, 0];
    for (let j = 0, i = 0; j < c.height; j++) for (let k = 0; k < c.width; k++, i += 4) { fn(k, j, o); p[i] = o[0]; p[i + 1] = o[1]; p[i + 2] = o[2]; p[i + 3] = 255; }
    x.putImageData(d, 0, 0); return c;
  }

  /* dřevo: léta jako zvlněné pruhy podél vlákna, póry a jemná vlákna; prken = kolik lepených vlysů */
  function drevo(w, h, { svetla, tmava, prken = 1, hustota = 1, svisle = false, posun = 0, pory = 1 }) {
    const A = barva(svetla), B = barva(tmava);
    const fce = (u, v, o, H) => {
      const pr = prken > 1 ? Math.min(prken - 1, Math.floor(v / H * prken)) : 0, q = pr * 37.3 + posun, vv = v + pr * 311;
      const stred = (pr * .37 % 1 - .3) * H, d = vv - stred;
      const vlna = fbm(u * .0022 + q, vv * .006 + q, 3) * 150 * (1 + .4 * sum(u * .001 + q, q));
      const leta = (d * .055 * hustota + vlna * .075) % 1, l = leta < 0 ? leta + 1 : leta;
      const okraj = l > .82 ? (l - .82) / .18 : l / .82 * .28;                    // pozvolna tmavne a ostře končí
      const vlakno = sum(u * .035 + q, vv * .95) * .32 + sum(u * .012 + q, vv * .33 + q) * .3;
      const por = pory && sum(u * .055 + q * 3, vv * 1.4) > .86 ? .22 * pory : 0;
      const t = mez(okraj * .5 + vlakno * .75 + por - .06 + (h2(pr, 5 + posun | 0) - .5) * .16, 0, 1);
      const spara = prken > 1 && v / H * prken % 1 < prken / H * 1.3 && pr ? .45 : 0;
      for (let i = 0; i < 3; i++) o[i] = mix(A[i], B[i], t) * (1 - spara);
    };
    return textura(w, h, svisle ? (x, y, o) => fce(y, x, o, w) : (x, y, o) => fce(x, y, o, h));
  }
  /* kůže: drobné polštářky (Worley) nasvícené zleva shora, k okrajům setřelá */
  function kuze(w, h, { zaklad, bunka = 7.5, sila = 1 }) {
    const A = barva(zaklad), vys = new Float32Array((w + 2) * (h + 2));
    for (let y = 0; y < h + 2; y++) for (let x = 0; x < w + 2; x++) {
      const X = x / bunka, Y = y / bunka, cx = Math.floor(X), cy = Math.floor(Y); let a = 9, b = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const p = cx + i, q = cy + j, dx = p + h2(p, q) - X, dy = q + h2(p + 91, q + 47) - Y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      vys[y * (w + 2) + x] = Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * 2.4) + fbm(x * .02, y * .02, 2) * 1.2;
    }
    return textura(w, h, (x, y, o) => {
      const i = y * (w + 2) + x, dx = vys[i + 1] - vys[i], dy = vys[i + w + 2] - vys[i], f = 1 + (-dx - dy) * .16 * sila + (fbm(x * .006, y * .006, 3) - .5) * .5 + (vys[i] < .35 ? -.1 : 0);
      for (let k = 0; k < 3; k++) o[k] = mez(A[k] * f + 6 * (f - 1), 0, 255);
    });
  }
  /* kámen: mraky, zrnka a drobné prohlubně */
  function kamen(w, h, { svetla, tmava, zrno = 1, posun = 0 }) {
    const A = barva(svetla), B = barva(tmava);
    const vyska = (x, y) => fbm(x * .11 + posun, y * .11, 3) * .6 + sum(x * .55, y * .55 + posun) * .4;
    return textura(w, h, (x, y, o) => {
      const mraky = fbm(x * .0045 + posun, y * .0045 + posun, 5), zila = Math.abs(fbm(x * .006 + 40 + posun, y * .009, 4) - .5) < .012 ? .16 : 0;
      const sv = (vyska(x, y) - vyska(x + 1.3, y + 1.3)) * .9 * zrno, r = h2(x + posun * 7 | 0, y);
      const t = mez((mraky - .5) * 1.9 + .5 + zila * .8, 0, 1), f = 1 + sv + (r > .985 ? .14 : r < .02 ? -.16 : 0) * zrno;
      for (let i = 0; i < 3; i++) o[i] = mez(mix(A[i], B[i], t) * f, 0, 255);
    });
  }

  const pamet = {}; const jednou = (k, fn) => pamet[k] || (pamet[k] = fn());
  const T = {
    orech: () => jednou('orech', () => drevo(900, 900, { svetla: '#a87548', tmava: '#4f2e19', prken: 4 })),
    ram: () => jednou('ram', () => drevo(900, 260, { svetla: '#7a4a2a', tmava: '#2e180d', hustota: 1.3, posun: 4 })),
    ramSvisle: () => jednou('ramS', () => drevo(260, 900, { svetla: '#7a4a2a', tmava: '#2e180d', hustota: 1.3, posun: 9, svisle: true })),
    kuzeZelena: () => jednou('kz', () => kuze(1000, 740, { zaklad: '#23483c' })),
    kuzeTmava: () => jednou('kt', () => kuze(300, 740, { zaklad: '#4a1f1c', bunka: 6 })),
    brid: () => jednou('brid', () => kamen(900, 900, { svetla: '#8d9294', tmava: '#5d6467' })),
    pisk: () => jednou('pisk', () => kamen(900, 900, { svetla: '#7c8386', tmava: '#474f53', posun: 13 })),
  };

  const ROZMERY = { mlyn: [1000, 1000], vrhcaby: [1240, 940], tafl: [1000, 1000] };

  // ---------- mlýn ----------
  /* rozteč mřížky a poloměr kamene podle varianty; místa se berou ze jmen průsečíků (sloupec písmeno, řada číslo) */
  const M_VZHLED = { klasik: [124, 47], lasker: [124, 47], dvanact: [124, 45], sest: [186, 55], maly: [320, 82] };
  const mlynR = druh => M_VZHLED[druh || 'klasik'][1];
  const mlynBod = (i, druh) => { const J = g.STARE_MLYN.VARIANTY[druh || 'klasik'].JMENA, s = (Math.max(...J.map(x => +x[1])) + 1) / 2, k = M_VZHLED[druh || 'klasik'][0]; return [500 + ('abcdefg'.indexOf(J[i][0]) + 1 - s) * k, 500 + (s - J[i][1]) * k]; };
  /* vyrytá čára: tmavé dno, stín na levé a horní hraně, světlo na druhé */
  function ryta(x, cesta, w, dno, stin = 'rgba(0,0,0,.55)', svetlo = 'rgba(255,240,215,.32)') {
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.save(); x.translate(w * .28, w * .28); x.strokeStyle = svetlo; x.lineWidth = w; x.beginPath(); cesta(x); x.stroke(); x.restore();
    x.save(); x.translate(-w * .16, -w * .16); x.strokeStyle = stin; x.lineWidth = w; x.beginPath(); cesta(x); x.stroke(); x.restore();
    x.strokeStyle = dno; x.lineWidth = w * .72; x.beginPath(); cesta(x); x.stroke();
  }
  function oblyObdelnik(x, X, Y, W, H, r) { x.beginPath(); x.roundRect(X, Y, W, H, r); }
  function hrana(x, X, Y, W, H, r, s) {                 // zkosená hrana desky
    x.save(); oblyObdelnik(x, X, Y, W, H, r); x.clip();
    let g1 = x.createLinearGradient(X, Y, X + W * .02 + s, Y + H * .02 + s); g1.addColorStop(0, 'rgba(255,235,205,.55)'); g1.addColorStop(1, 'rgba(255,235,205,0)');
    x.lineWidth = s * 2; x.strokeStyle = 'rgba(255,235,205,.28)'; x.beginPath(); x.moveTo(X, Y + H); x.lineTo(X, Y); x.lineTo(X + W, Y); x.stroke();
    x.strokeStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.moveTo(X + W, Y); x.lineTo(X + W, Y + H); x.lineTo(X, Y + H); x.stroke();
    x.restore();
  }
  function vineta(x, w, h, sila) { const r = x.createRadialGradient(w * .42, h * .36, Math.min(w, h) * .25, w * .5, h * .5, Math.max(w, h) * .75); r.addColorStop(0, 'rgba(255,244,220,' + sila * .35 + ')'); r.addColorStop(.45, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,' + sila + ')'); x.fillStyle = r; x.fillRect(0, 0, w, h); }

  function pismo(x, t, X, Y, v, b) { x.font = '600 ' + v + 'px Georgia, "Times New Roman", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(255,240,215,.25)'; x.fillText(t, X + 1.2, Y + 1.4); x.fillStyle = b; x.fillText(t, X, Y); }

  function deskaMlyn(x, o) {
    x.save(); oblyObdelnik(x, 0, 0, 1000, 1000, 34); x.clip();
    x.drawImage(T.orech(), 0, 0, 1000, 1000);
    // tmavší obvodová lišta s vykládaným proužkem
    x.save(); x.beginPath(); x.rect(0, 0, 1000, 1000); x.roundRect(46, 46, 908, 908, 14); x.clip('evenodd');
    x.drawImage(T.ram(), 0, 0, 1000, 260); x.drawImage(T.ram(), 0, 740, 1000, 260);
    x.save(); x.beginPath(); x.moveTo(0, 0); x.lineTo(500, 500); x.lineTo(0, 1000); x.closePath(); x.clip(); x.drawImage(T.ramSvisle(), 0, 0, 260, 1000); x.restore();
    x.save(); x.beginPath(); x.moveTo(1000, 0); x.lineTo(500, 500); x.lineTo(1000, 1000); x.closePath(); x.clip(); x.drawImage(T.ramSvisle(), 740, 0, 260, 1000); x.restore();
    x.strokeStyle = 'rgba(0,0,0,.4)'; x.lineWidth = 1.6; for (const [a, b] of [[0, 0], [1000, 0], [0, 1000], [1000, 1000]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(a ? 954 : 46, b ? 954 : 46); x.stroke(); }
    x.restore();
    x.lineWidth = 7; x.strokeStyle = '#d9b77c'; oblyObdelnik(x, 46, 46, 908, 908, 14); x.stroke();
    x.lineWidth = 1.5; x.strokeStyle = 'rgba(40,18,6,.75)'; oblyObdelnik(x, 42, 42, 916, 916, 16); x.stroke(); oblyObdelnik(x, 50, 50, 900, 900, 12); x.stroke();
    // ryté čáry a důlky
    const druh = o.druh || 'klasik', W = g.STARE_MLYN.VARIANTY[druh], B = i => mlynBod(i, druh), maly = druh === 'maly', c0 = maly ? 1 : W.n / 8;
    const kr = (a, b) => c => { c.moveTo(...B(a)); c.lineTo(...B(b)); };
    if (maly) for (let k = 0; k < 4; k += 2) ryta(x, kr(k, k + 4), 3.5, 'rgba(34,16,10,.7)', 'rgba(0,0,0,.25)', 'rgba(255,240,215,.18)');   // úhlopříčky se počítají do řady, neposouvá se po nich
    for (let r = 0; r < c0; r++) ryta(x, c => { for (let k = 0; k < 8; k += 2) { const p = B(r * 8 + k); k ? c.lineTo(...p) : c.moveTo(...p); } c.closePath(); }, 10, '#22100a');
    if (maly) for (const k of [1, 3]) ryta(x, kr(k, k + 4), 10, '#22100a'); else for (let k = W.uhlopricky ? 0 : 1; k < 8; k += W.uhlopricky ? 1 : 2) ryta(x, kr(k, 8 * (c0 - 1) + k), 10, '#22100a');
    for (let i = 0; i < W.n; i++) {
      const [X, Y] = B(i), q = x.createRadialGradient(X - 5, Y - 5, 2, X, Y, 19);
      q.addColorStop(0, '#120804'); q.addColorStop(.75, '#2c170c'); q.addColorStop(1, '#5a3820');
      x.beginPath(); x.arc(X + 1.5, Y + 1.5, 19.5, 0, 7); x.fillStyle = 'rgba(255,236,205,.4)'; x.fill(); x.beginPath(); x.arc(X, Y, 18.5, 0, 7); x.fillStyle = q; x.fill();
    }
    // vypálená růžice uprostřed
    if (!maly) { x.save(); x.translate(500, 500); x.strokeStyle = 'rgba(40,18,8,.62)'; x.lineWidth = 3;
    const R = 62; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; x.beginPath(); x.arc(R * Math.cos(a), R * Math.sin(a), R, a + Math.PI * 2 / 3, a + Math.PI * 4 / 3); x.stroke(); }
    x.beginPath(); x.arc(0, 0, R, 0, 7); x.stroke(); x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, R + 9, 0, 7); x.stroke(); x.restore(); }
    if (o.souradnice) { const n = maly ? 3 : c0 * 2 + 1, k = M_VZHLED[druh][0]; for (let i = 0; i < n; i++) { const p = 500 + (i - (n - 1) / 2) * k; pismo(x, 'abcdefg'[i], p, 977, 24, '#e2c592'); pismo(x, String(n - i), 23, p, 24, '#e2c592'); } }
    hrana(x, 0, 0, 1000, 1000, 34, 6); vineta(x, 1000, 1000, .34); x.restore();
  }

  // ---------- vrhcáby ----------
  const V = { x0: 50, y0: 50, p: 80, bar: 70, vyska: 840, r: 37, hrot: 372 };
  V.barX = V.x0 + 6 * V.p; V.pravo = V.barX + V.bar + 6 * V.p; V.tac = V.pravo + 20;
  /* pole i (1–24) z pohledu dolního hráče → [střed x, dole?] */
  const vrhPole = i => { const k = i <= 12 ? 12 - i : i - 13; return [V.x0 + k * V.p + V.p / 2 + (k >= 6 ? V.bar : 0), i <= 12]; };
  function deskaVrhcaby(x, o) {
    x.save(); oblyObdelnik(x, 0, 0, 1240, 940, 26); x.clip();
    x.drawImage(T.ram(), 0, 0, 1240, 260); x.drawImage(T.ram(), 0, 680, 1240, 260); x.drawImage(T.ramSvisle(), 0, 50, 260, 840); x.drawImage(T.ramSvisle(), 980, 50, 260, 840);
    const pole = (X, W, tex, sx, sw) => {
      x.save(); x.beginPath(); x.rect(X, V.y0, W, V.vyska); x.clip(); x.drawImage(tex, sx, 0, sw, tex.height, X, V.y0, W, V.vyska);
      x.shadowColor = 'rgba(0,0,0,.85)'; x.shadowBlur = 26 * o.m; x.shadowOffsetX = 5 * o.m; x.shadowOffsetY = 7 * o.m; x.lineWidth = 12; x.strokeStyle = '#1a0d06'; x.strokeRect(X - 6, V.y0 - 6, W + 12, V.vyska + 12); x.restore();
      x.strokeStyle = 'rgba(255,225,180,.28)'; x.lineWidth = 2; x.strokeRect(X - 1, V.y0 - 1, W + 2, V.vyska + 2);
    };
    const kz = T.kuzeZelena();
    pole(V.x0, 6 * V.p, kz, 0, 500); pole(V.barX + V.bar, 6 * V.p, kz, 500, 500); pole(V.tac, 90, T.kuzeTmava(), 0, 110);
    // klíny z kůže s ražbou a prošitím
    for (let i = 1; i <= 24; i++) {
      const [X, dole] = vrhPole(i), y = dole ? V.y0 + V.vyska : V.y0, s = dole ? -1 : 1, tm = i % 2 === 0, q = V.p / 2 - 5;
      const c = (a, v) => { x.beginPath(); x.moveTo(X - a, y); x.lineTo(X + a, y); x.quadraticCurveTo(X + a * .28, y + s * v * .55, X, y + s * v); x.quadraticCurveTo(X - a * .28, y + s * v * .55, X - a, y); x.closePath(); };
      x.save(); c(q, V.hrot); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 5 * o.m; x.shadowOffsetX = 2 * o.m; x.shadowOffsetY = 2 * o.m; x.fillStyle = tm ? '#8c2f29' : '#d3b67c'; x.fill(); x.restore();
      x.save(); c(q, V.hrot); x.clip(); x.globalAlpha = .55; x.globalCompositeOperation = 'overlay'; x.drawImage(T.kuzeZelena(), (i * 53) % 700, dole ? 370 : 0, 100, 370, X - 50, dole ? y - 372 : y, 100, 372); x.restore();
      c(q - 7, V.hrot - 34); x.setLineDash([7, 5]); x.lineWidth = 1.6; x.strokeStyle = tm ? 'rgba(240,205,140,.75)' : 'rgba(110,60,25,.75)'; x.stroke(); x.setLineDash([]);
      x.beginPath(); x.arc(X, y + s * (V.hrot + 10), 4.5, 0, 7); x.fillStyle = '#caa254'; x.fill();
    }
    // zlaté linky kolem polí
    x.strokeStyle = 'rgba(205,165,85,.55)'; x.lineWidth = 1.5; for (const X of [V.x0, V.barX + V.bar]) { x.beginPath(); x.moveTo(X + 10, 470); x.lineTo(X + 6 * V.p - 10, 470); x.stroke(); x.save(); x.translate(X + 3 * V.p, 470); x.rotate(Math.PI / 4); x.strokeRect(-9, -9, 18, 18); x.fillStyle = '#23483c'; x.fillRect(-8, -8, 16, 16); x.restore(); }
    // bar a mosazné panty
    x.save(); x.beginPath(); x.rect(V.barX, 0, V.bar, 940); x.clip(); x.drawImage(T.ramSvisle(), 100, 0, 80, 900, V.barX, 0, V.bar, 940);
    let q = x.createLinearGradient(V.barX, 0, V.barX + V.bar, 0); q.addColorStop(0, 'rgba(255,230,190,.28)'); q.addColorStop(.14, 'rgba(255,230,190,.04)'); q.addColorStop(.46, 'rgba(0,0,0,.08)'); q.addColorStop(.5, 'rgba(0,0,0,.75)'); q.addColorStop(.54, 'rgba(255,230,190,.12)'); q.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = q; x.fillRect(V.barX, 0, V.bar, 940); x.restore();
    for (const y of [16, 892]) { const X = V.barX + 6; q = x.createLinearGradient(0, y, 0, y + 32); q.addColorStop(0, '#f1d78e'); q.addColorStop(.5, '#b98a33'); q.addColorStop(1, '#6e4d17'); x.fillStyle = q; oblyObdelnik(x, X, y, V.bar - 12, 32, 5); x.fill(); x.strokeStyle = 'rgba(40,20,0,.6)'; x.lineWidth = 1; x.stroke(); for (const k of [10, V.bar - 22]) { x.beginPath(); x.arc(X + k, y + 16, 4, 0, 7); x.fillStyle = '#5a3d10'; x.fill(); } }
    if (o.souradnice) for (let i = 1; i <= 24; i++) { const [X, dole] = vrhPole(i); pismo(x, String(i), X, dole ? 917 : 25, 22, '#d9b77c'); }
    hrana(x, 0, 0, 1240, 940, 26, 6); vineta(x, 1240, 940, .3); x.restore();
  }

  // ---------- hnefatafl ----------
  const TR = 62, taflPole = n => (1000 - 2 * TR) / n;
  const taflBod = (n, i) => { const c = taflPole(n); return [TR + (i % n + .5) * c, TR + ((i / n | 0) + .5) * c]; };
  /* pletenec: jeden provazec ze čtyř smyček, křížení střídavě nahoře a dole */
  function pletenec(x, X, Y, R, b) {
    const B = [], N = 160; for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2, r = R * (.62 + .38 * Math.cos(4 * t)); const u = t + .55 * Math.sin(4 * t); B.push([X + r * Math.cos(u) * 1, Y + r * Math.sin(u)]); }
    ryta(x, c => { B.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); }, R * .1, b);
  }
  function deskaTafl(x, o) {
    const W = o.varianta, n = W.n, c = taflPole(n), zvl = [...(W.trun >= 0 ? [W.trun] : []), ...(W.rohy ? W.rohyPole : [])];
    x.save(); oblyObdelnik(x, 0, 0, 1000, 1000, 22); x.clip();
    x.drawImage(T.pisk(), 0, 0, 1000, 1000);
    x.save(); oblyObdelnik(x, TR - 8, TR - 8, 1016 - 2 * TR, 1016 - 2 * TR, 6); x.clip(); x.drawImage(T.brid(), 0, 0, 1000, 1000);
    // střídavě jemně tónovaná pole
    for (let i = 0; i < n * n; i++) { const X = TR + i % n * c, Y = TR + (i / n | 0) * c; if ((i % n + (i / n | 0)) % 2) { x.fillStyle = 'rgba(20,28,32,.10)'; x.fillRect(X, Y, c, c); } }
    // ležení útočníků a obránců
    for (let i = 0; i < n * n; i++) { const p = W.start[i]; if (!p || p === 3) continue; const [X, Y] = taflBod(n, i); x.save(); x.translate(X, Y); x.rotate(Math.PI / 4); const s = c * .3; x.fillStyle = p === 1 ? 'rgba(30,20,20,.26)' : 'rgba(235,225,200,.24)'; x.fillRect(-s, -s, 2 * s, 2 * s); x.restore(); }
    for (const i of zvl) { const [X, Y] = taflBod(n, i); const q = x.createRadialGradient(X, Y, c * .05, X, Y, c * .7); q.addColorStop(0, 'rgba(140,45,30,.75)'); q.addColorStop(1, 'rgba(90,28,20,.5)'); x.fillStyle = q; x.fillRect(X - c / 2, Y - c / 2, c, c); }
    x.restore();
    const w = Math.max(5, c * .06);
    for (let k = 0; k <= n; k++) { const p = TR + k * c; ryta(x, q => { q.moveTo(TR, p); q.lineTo(1000 - TR, p); }, w, '#23292c', 'rgba(0,0,0,.6)', 'rgba(255,255,255,.38)'); ryta(x, q => { q.moveTo(p, TR); q.lineTo(p, 1000 - TR); }, w, '#23292c', 'rgba(0,0,0,.6)', 'rgba(255,255,255,.38)'); }
    for (const i of zvl) { const [X, Y] = taflBod(n, i); pletenec(x, X, Y, c * .37, '#2a0f0a'); }
    // obruba
    const d = 26;
    ryta(x, q => q.rect(d - 12, d - 12, 1000 - 2 * d + 24, 1000 - 2 * d + 24), 4, '#1c2224', 'rgba(0,0,0,.5)', 'rgba(255,255,255,.3)');
    if (o.souradnice) for (let i = 0; i < n; i++) { const p = TR + (i + .5) * c; pismo(x, 'abcdefghijk'[i], p, 966, 26, '#14191b'); pismo(x, String(n - i), 34, p, 26, '#14191b'); }
    hrana(x, 0, 0, 1000, 1000, 22, 7); vineta(x, 1000, 1000, .3); x.restore();
  }

  function deska(hra, w, h, o) {
    const c = platno(w, h), x = c.getContext('2d'), [LW, LH] = ROZMERY[hra], m = c.width / LW;
    x.scale(m, c.height / LH); o = Object.assign({ m }, o);
    (hra === 'mlyn' ? deskaMlyn : hra === 'vrhcaby' ? deskaVrhcaby : deskaTafl)(x, o);
    return c;
  }

  // ---------- kameny ----------
  /* druhy: 'mlyn0/1' soustružené dřevo, 'vrh0/1' slonovina a eben, 'tafl1/2/3' černý kámen, kost, král */
  const VZHLED = {
    mlyn0: { a: '#f3dcae', b: '#c79a5c', c: '#7d5426', zar: .55, krouzky: [.8, .58, .3], drevo: ['#f6e2b8', '#cfa468'] },
    mlyn1: { a: '#6b4430', b: '#33190f', c: '#120704', zar: .34, krouzky: [.8, .58, .3], drevo: ['#6f4631', '#2a140b'] },
    vrh0: { a: '#fffaf0', b: '#e6d9bd', c: '#9d8a63', zar: .6, krouzky: [.84, .62], drevo: null, hvezda: 'rgba(120,85,40,.55)' },
    vrh1: { a: '#4a3f3c', b: '#1d1716', c: '#060404', zar: .4, krouzky: [.84, .62], drevo: null, hvezda: 'rgba(205,165,90,.7)' },
    tafl1: { a: '#54484a', b: '#1f1718', c: '#070404', zar: .5, kupole: true, krouzky: [.55] },
    tafl2: { a: '#fdf6e4', b: '#dccaa2', c: '#8c7648', zar: .65, kupole: true, krouzky: [.55] },
    tafl3: { a: '#fffaf0', b: '#e4d3a8', c: '#8c7648', zar: .65, kupole: true, krouzky: [], koruna: true },
  };
  const SPRITY = new Map();
  function sprite(druh, r) {
    r = Math.max(6, r); const kl = druh + Math.round(r * 4); if (!SPRITY.has(kl)) { if (SPRITY.size > 60) SPRITY.clear(); SPRITY.set(kl, vyrob()); } return SPRITY.get(kl);     // každá velikost okna má své obrázky, staré se zahodí
    function vyrob() {
      const k = r * 1.45, c = platno(2 * k, 2 * k), x = c.getContext('2d'), O = VZHLED[druh]; x.translate(k, k);
      // stín na desce
      x.save(); x.shadowColor = 'rgba(0,0,0,.62)'; x.shadowBlur = r * .3; x.shadowOffsetX = r * .13; x.shadowOffsetY = r * .2; x.fillStyle = O.c; x.beginPath(); x.arc(0, 0, r * .97, 0, 7); x.fill(); x.restore();
      // bok a horní plocha
      let q = x.createLinearGradient(-r, -r, r, r); q.addColorStop(0, O.a); q.addColorStop(1, O.c); x.fillStyle = q; x.beginPath(); x.arc(0, 0, r, 0, 7); x.fill();
      x.save(); x.beginPath(); x.arc(0, 0, r * .93, 0, 7); x.clip();
      q = x.createRadialGradient(-r * .38, -r * .42, r * .05, 0, 0, r * 1.05); q.addColorStop(0, O.a); q.addColorStop(O.kupole ? .5 : .75, O.b); q.addColorStop(1, O.c); x.fillStyle = q; x.fillRect(-r, -r, 2 * r, 2 * r);
      if (O.drevo) { const t = jednou('d' + druh, () => drevo(160, 160, { svetla: O.drevo[0], tmava: O.drevo[1], hustota: 1.5, pory: .6 })); x.globalAlpha = .55; x.drawImage(t, -r, -r, 2 * r, 2 * r); x.globalAlpha = 1; q = x.createRadialGradient(-r * .3, -r * .3, r * .1, 0, 0, r); q.addColorStop(0, 'rgba(255,245,225,.32)'); q.addColorStop(.6, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.42)'); x.fillStyle = q; x.fillRect(-r, -r, 2 * r, 2 * r); }
      if (!O.drevo) { x.globalAlpha = .12; x.globalCompositeOperation = 'overlay'; x.drawImage(T.brid(), 100, 100, 200, 200, -r, -r, 2 * r, 2 * r); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; }
      x.restore();
      for (const f of O.krouzky) { const w = Math.max(.8, r * .055); x.lineWidth = w; x.strokeStyle = 'rgba(0,0,0,.42)'; x.beginPath(); x.arc(-w * .3, -w * .3, r * f, 0, 7); x.stroke(); x.strokeStyle = 'rgba(255,248,232,' + O.zar * .55 + ')'; x.beginPath(); x.arc(w * .45, w * .45, r * f, 0, 7); x.stroke(); }
      if (O.hvezda && r > 9) { x.save(); x.fillStyle = O.hvezda; for (let i = 0; i < 8; i++) { x.rotate(Math.PI / 4); x.beginPath(); x.moveTo(0, -r * .5); x.lineTo(r * .085, -r * .16); x.lineTo(-r * .085, -r * .16); x.fill(); } x.beginPath(); x.arc(0, 0, r * .1, 0, 7); x.fill(); x.restore(); }
      if (O.koruna) {
        x.lineWidth = r * .12; let z = x.createLinearGradient(-r, -r, r, r); z.addColorStop(0, '#ffe9a0'); z.addColorStop(.5, '#c9962e'); z.addColorStop(1, '#6d4a10'); x.strokeStyle = z; x.beginPath(); x.arc(0, 0, r * .8, 0, 7); x.stroke();
        const kor = (dx, dy) => { x.beginPath(); x.moveTo(-r * .46 + dx, r * .34 + dy); x.lineTo(-r * .54 + dx, -r * .24 + dy); x.lineTo(-r * .24 + dx, r * .03 + dy); x.lineTo(dx, -r * .46 + dy); x.lineTo(r * .24 + dx, r * .03 + dy); x.lineTo(r * .54 + dx, -r * .24 + dy); x.lineTo(r * .46 + dx, r * .34 + dy); x.closePath(); };
        kor(r * .035, r * .05); x.fillStyle = 'rgba(40,20,0,.55)'; x.fill(); kor(0, 0); x.fillStyle = '#a02c1f'; x.fill(); x.lineWidth = Math.max(1, r * .05); x.strokeStyle = z; x.lineJoin = 'round'; x.stroke();
      }
      // odlesk
      x.save(); x.beginPath(); x.ellipse(-r * .36, -r * .48, r * .34, r * .17, -.72, 0, 7); q = x.createRadialGradient(-r * .36, -r * .48, 0, -r * .36, -r * .48, r * .34); q.addColorStop(0, 'rgba(255,255,255,' + O.zar * (O.kupole ? 1 : .6) + ')'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fill(); x.restore();
      return c;
    }
  }
  function kresliKamen(x, druh, X, Y, r, m, alfa, zvetseni) {
    const s = sprite(druh, r * m), k = s.width / m / 2 * (zvetseni || 1);
    if (alfa !== undefined && alfa < 1) x.globalAlpha = Math.max(0, alfa);
    x.drawImage(s, X - k, Y - k, 2 * k, 2 * k); x.globalAlpha = 1;
  }

  // ---------- kostky a zdvojovací krychle ----------
  const OKA = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  function kostka(x, X, Y, a, n, { uhel = 0, tmava = false, hotovo = false, vyska = 0 } = {}) {
    x.save(); x.translate(X, Y); if (hotovo) x.globalAlpha = .42;
    x.save(); x.rotate(uhel); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = (10 + vyska * .4) * x.getTransform().a; x.shadowOffsetX = 3 + vyska * .3; x.shadowOffsetY = 5 + vyska * .5;
    const s = a * (1 + vyska * .004), q = x.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2); q.addColorStop(0, tmava ? '#5a4a46' : '#fffdf6'); q.addColorStop(1, tmava ? '#1a1211' : '#d9c9a5'); x.fillStyle = q; oblyObdelnik(x, -s / 2, -s / 2, s, s, s * .2); x.fill(); x.restore();
    x.save(); x.rotate(uhel); x.lineWidth = 1.5; x.strokeStyle = tmava ? 'rgba(255,255,255,.2)' : 'rgba(120,90,40,.5)'; oblyObdelnik(x, -s / 2 + 1, -s / 2 + 1, s - 2, s - 2, s * .19); x.stroke();
    for (const [i, j] of OKA[n]) { x.beginPath(); x.arc(i * s * .26, j * s * .26, s * .09, 0, 7); x.fillStyle = tmava ? '#f1e2bd' : '#2a1614'; x.fill(); }
    x.restore(); x.restore();
  }
  function krychle(x, X, Y, a, n, otocena) {
    x.save(); x.translate(X, Y); if (otocena) x.rotate(Math.PI);
    x.save(); x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 10 * x.getTransform().a; x.shadowOffsetX = 3; x.shadowOffsetY = 4; const q = x.createLinearGradient(-a / 2, -a / 2, a / 2, a / 2); q.addColorStop(0, '#fff6dc'); q.addColorStop(1, '#cdb57f'); x.fillStyle = q; oblyObdelnik(x, -a / 2, -a / 2, a, a, a * .14); x.fill(); x.restore();
    x.lineWidth = 2; x.strokeStyle = '#8c2f29'; oblyObdelnik(x, -a / 2 + 4, -a / 2 + 4, a - 8, a - 8, a * .1); x.stroke();
    x.font = '700 ' + a * .52 + 'px Georgia, "Times New Roman", serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#5c1d18'; x.fillText(String(n), 0, a * .03); x.restore();
  }

  g.STARE_DESKA = { ROZMERY, V, mlynBod, mlynR, vrhPole, taflBod, taflPole, deska, sprite, kresliKamen, kostka, krychle, VZHLED };
})(self);
