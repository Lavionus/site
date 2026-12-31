/* Malovaný les – malíř: z nastavení (LES.kompozice) nanáší tahy štětcem na 2D plátno.
   LES.maluj() je generátor: po každé dávce tahů vrátí { faze, podil }, takže jde přerušit
   i ukazovat rozpracovaný obraz. Kreslí se v jednotkách (kratší strana = 1000) a na konci
   se v pixelech přidá plastičnost barvy, plátno a rám. Běží ve workeru i na stránce. */
(function (root) {
'use strict';
const L = root.LES, { nahoda, sum2, mez, lerp, hladce, michej, css, svetlost, prechod } = L;

function novePlatno(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
/* Některé prohlížeče s ochranou proti otiskům vracejí z getImageData šum – pak se pixely nesmí číst. */
let citelne = null;
function pixelyCist() {
  if (citelne !== null) return citelne;
  try {
    const c = novePlatno(16, 16), x = c.getContext('2d'); x.fillStyle = 'rgb(200,100,50)'; x.fillRect(0, 0, 16, 16);
    const d = x.getImageData(0, 0, 16, 16).data; let z = 0;
    for (let i = 0; i < d.length; i += 4) z += Math.abs(d[i] - 200) + Math.abs(d[i + 1] - 100) + Math.abs(d[i + 2] - 50);
    citelne = z < 16 * 16 * 4;
  } catch (e) { citelne = false; }
  return citelne;
}

/* tah štětcem: svazek rovnoběžných štětin podél lomené čáry b = [x,y,…] */
function tah(x, b, sir, barva, r, o) {
  const n = b.length / 2, st = Math.max(1, Math.round(o.stetin || mez(sir / 2.6, 2, 16))), lw = sir / st * 1.7, alfa = o.alfa ?? .6, roz = o.rozptyl ?? .16;
  const nx = new Array(n), ny = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1); let dx = b[c * 2] - b[a * 2], dy = b[c * 2 + 1] - b[a * 2 + 1]; const d = Math.hypot(dx, dy) || 1;
    nx[i] = -dy / d; ny[i] = dx / d;
  }
  for (let j = 0; j < st; j++) {
    const u = st > 1 ? (j + .5) / st * 2 - 1 : 0, of = (u + r.gauss() * .15) * sir / 2;
    const od = Math.min(n - 2, Math.floor(r() * n * .28)), po = Math.max(od + 1, n - 1 - Math.floor(r() * n * .28));
    x.globalAlpha = alfa * (.45 + .55 * r()); x.strokeStyle = css(svetlost(barva, r.gauss() * roz)); x.lineWidth = lw * (.6 + .8 * r());
    x.beginPath(); x.moveTo(b[od * 2] + nx[od] * of, b[od * 2 + 1] + ny[od] * of);
    for (let i = od + 1; i <= po; i++) { const z = o.zuz ? 1 - o.zuz * Math.abs(i / (n - 1) * 2 - 1) ** 2 : 1; x.lineTo(b[i * 2] + nx[i] * of * z, b[i * 2 + 1] + ny[i] * of * z); }
    x.stroke();
  }
}

function* maluj(plocha, s, volby) {
  volby = volby || {}; s = L.sezona(s);
  const k = L.kompozice(s), { W, H, yh, cesta } = k, P = L.paleta(s), det = volby.detail || 1;
  const sx = plocha.width / W; let x = plocha.getContext('2d', { willReadFrequently: true });
  const Q = cesta.Q, sp = L.seedCasti(s, 'pozadi'), sc = L.seedCasti(s, 'cesta');
  const vl = s.malba.vlneni / 100, stet = .45 + 1.1 * s.malba.stetec / 100, ml = s.krajina.mlha / 100, SV = k.svetlo;
  const N1 = sum2(sp + '|n1'), N2 = sum2(sp + '|n2'), N3 = sum2(sp + '|n3'), plo = W * H / 1e6;
  x.setTransform(sx, 0, 0, sx, 0, 0); x.lineCap = 'butt'; x.lineJoin = 'round';
  const noc = s.krajina.svetlo === 'mesic', film = !!(volby && volby.film);      // film = častější mezisnímky pro video

  // ── barevná pole ──
  const zavesSila = s.malba.zaves / 100;
  function nebe(X, Y) {
    const wx = N1(X / 420, Y / 420) * 1.3 * (.4 + vl), wy = N1(X / 420 + 40, Y / 420 + 9) * 1.3 * (.4 + vl);
    let c = prechod(P.nebe, .5 + .95 * N2.fbm(X / 250 + wx, Y / 290 + wy, 4));
    const kz = hladce(yh * .3, yh * .92, Y) * zavesSila;       // svislé pruhy k obzoru
    if (kz > 0) { const n = N3.fbm(X / 48, Y / 900, 3); c = michej(c, prechod(P.zaves, .5 + 1.1 * n), kz * mez(.42 + N3(X / 95, Y / 260 + 7) * 1.1, 0, .95)); }
    if (SV.druh !== 'zadne') { const d = Math.hypot(X - SV.x, (Y - SV.y)); c = michej(c, P.svetlo, .78 * Math.exp(-d / (SV.r * 3)) + .2 * Math.exp(-d / (SV.r * 9))); }
    return c;
  }
  function zem(X, Y) {
    const q = Q(Y), c = prechod(P.zeme, mez(q * .85 + .32 * N1.fbm(X / 260, Y / 70, 3) + .08, 0, 1));
    return svetlost(c, N2(X / 90, Y / 22) * .16);
  }
  function voda(X, Y) {
    const q = Q(Y), od = nebe(X + N3(X / 50, Y / 12) * 26, yh - (Y - yh) * 1.25), c = prechod(P.voda, .5 + .7 * N1.fbm(X / 190, Y / 34, 3));
    const kraj = hladce(-46 * (.2 + q), 0, cesta.vzdal(X, Y));
    return svetlost(michej(c, od, (.14 + .42 * s.cesta.odlesky / 100) * (1 - .5 * kraj)), -.24 * kraj - .06 + N1(X / 75, Y / 13) * .3);
  }
  const povrch = L.VODNI.includes(s.cesta.tvar) ? 'voda' : s.cesta.povrch;
  function cestaBarva(X, Y) {
    if (povrch === 'voda') return voda(X, Y);
    const n = .5 + .7 * N1.fbm(X / 120, Y / 26, 3);
    if (povrch === 'listi') return michej(prechod(P.cesta, n * .6), prechod(P.listi, .5 + .8 * N2(X / 22, Y / 9)), .6);
    if (povrch === 'trava') return michej(prechod(P.trava, .55 + n * .45), prechod(P.cesta, n), .42);
    if (povrch === 'koleje') return svetlost(michej(prechod(P.cesta, .3 + n * .5), [128, 122, 118], .5), .16 * N3(X / 7, Y / 4));
    if (povrch === 'pisek') return svetlost(michej(prechod(P.cesta, .55 + n * .45), [238, 214, 168], .38), .06 * N3(X / 34, Y / 6));
    return prechod(P.cesta, n);
  }

  // ── podmalba ──
  {
    const kr = 9, gw = Math.ceil(W / kr) + 1, gh = Math.ceil(H / kr) + 1, c = novePlatno(gw, gh), cx = c.getContext('2d'), im = cx.createImageData(gw, gh);
    for (let j = 0, i = 0; j < gh; j++) for (let g = 0; g < gw; g++, i += 4) {
      const X = g * kr, Y = j * kr, v = Y < yh ? nebe(X, Y) : cesta.vzdal(X, Y) < 0 ? cestaBarva(X, Y) : zem(X, Y);
      im.data[i] = mez(v[0], 0, 255); im.data[i + 1] = mez(v[1], 0, 255); im.data[i + 2] = mez(v[2], 0, 255); im.data[i + 3] = 255;
    }
    cx.putImageData(im, 0, 0); x.globalAlpha = 1; x.imageSmoothingEnabled = true; x.drawImage(c, 0, 0, gw * kr, gh * kr);
  }
  yield { faze: 'pozadi', podil: .03 };

  // ── nebe: vrstvy tahů podle proudění, k obzoru přecházejí do svislých ──
  const smer0 = N1(5.5, 9.1) * 1.2 + .7;
  const proud = (X, Y) => lerp(smer0 + vl * 3.4 * N2.fbm(X / 260, Y / 260, 3), Math.PI / 2 + .1 * N1(X / 90, Y / 90), hladce(yh * .3, yh * .85, Y) * (.25 + .75 * zavesSila));
  {
    const r = nahoda(sp + '|nebe'), vrstvy = [[300, 50, 190, .4], [1100, 24, 110, .4], [3000, 10, 60, .42], [3200, 3.2, 52, .42]];
    let hot = 0;
    for (const [pocet, sir, del, alfa] of vrstvy) {
      const n = Math.round(pocet * plo * (sir < 12 ? det : Math.max(det, .6)) / Math.pow(stet, 1.1));
      for (let i = 0; i < n; i++) {
        let X = r.mezi(-60, W + 60), Y = r.mezi(-60, yh + 50); const b = [X, Y], c = nebe(X, Math.min(Y, yh)), kr = del * r.mezi(.5, 1.3) / 7, z = r.pul();
        for (let j = 0; j < 7; j++) { const a = proud(X, Y); X += Math.cos(a) * kr * z; Y += Math.sin(a) * kr * z; if (Y > yh + 70) break; b.push(X, Y); }
        if (b.length > 5) tah(x, b, sir * stet * r.mezi(.6, 1.3), c, r, { alfa, rozptyl: sir < 12 ? .24 : .14 });
        if (i % 400 === 399) yield { faze: 'pozadi', podil: .03 + .17 * (hot + i / n) / 4 };
      }
      hot++; yield { faze: 'pozadi', podil: .03 + .17 * hot / 4, snimek: true };
    }
    // tušené listoví: shluky krátkých skvrn
    for (let i = 0; i < 5200 * plo * Math.max(.4, det); i++) {
      const X = r() * W, Y = Math.pow(r(), .8) * yh, h = N3.fbm(X / 150 + 30, Y / 130, 3); if (h < .02) { r(); continue; }
      const c = michej(prechod(P.listi, r()), nebe(X, Y), r.mezi(.25, .7)), a = proud(X, Y) + r.gauss(), d = r.mezi(4, 15);
      x.globalAlpha = Math.min(.55, h * 1.6); x.strokeStyle = css(svetlost(c, r.gauss() * .2)); x.lineWidth = r.mezi(1.5, 6); x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(a) * d, Y + Math.sin(a) * d); x.stroke();
    }
    // stékající barva
    const ns = Math.round(520 * plo * zavesSila * Math.max(.4, det));
    for (let i = 0; i < ns; i++) {
      const X = r() * W, y0 = yh * r.mezi(.35, .9), d = r.mezi(60, 260) , c = prechod(P.zaves, r());
      x.globalAlpha = r.mezi(.12, .5); x.strokeStyle = css(svetlost(c, r.gauss() * .3)); x.lineWidth = r.mezi(1, 6.5);
      x.beginPath(); x.moveTo(X, y0); x.quadraticCurveTo(X + r.gauss() * 5, y0 + d / 2, X + r.gauss() * 4, Math.min(yh + 15, y0 + d)); x.stroke();
    }
  }

  // ── slunce / měsíc ──
  if (SV.druh !== 'zadne') {
    const r = nahoda(sp + '|kotouc');
    for (let i = 0; i < 90; i++) {   // soustředné tahy kolem kotouče
      const R = SV.r * (1.15 + Math.pow(r(), 1.6) * 5), a = r() * 6.283, d = r.mezi(.25, .9), b = [];
      for (let j = 0; j < 9; j++) b.push(SV.x + Math.cos(a + d * j / 8) * R, SV.y + Math.sin(a + d * j / 8) * R);
      tah(x, b, r.mezi(4, 15) * stet, michej(P.svetlo, nebe(SV.x + Math.cos(a) * R, SV.y + Math.sin(a) * R), .35), r, { alfa: .34 * SV.r * 2 / R });
    }
    x.globalAlpha = 1; x.fillStyle = css(P.svetlo); x.beginPath(); x.arc(SV.x, SV.y, SV.r, 0, 7); x.fill();
    for (let i = 0; i < 46; i++) {
      const X = SV.x + r.gauss() * SV.r * 1.2, Y = SV.y + r.gauss() * SV.r * 1.2, a = Math.atan2(Y - SV.y, X - SV.x) + 1.57, d = SV.r * .3; if (Math.hypot(X - SV.x, Y - SV.y) > SV.r * .72) continue;
      x.globalAlpha = .2; x.fillStyle = css(noc ? michej(P.svetlo, P.nebe[4], r() * .8) : michej(P.svetlo, P.listi[0], r() * .4)); x.beginPath(); x.ellipse(X, Y, d * r.mezi(.3, .9), d * r.mezi(.2, .5), a, 0, 7); x.fill();
    }
  }

  // ── stuhy světla ──
  function stuhy(klic, nn, sila) {
    const r = nahoda(sp + '|stuhy' + klic);
    for (let i = 0; i < nn; i++) {
      let X = r() < .5 ? r.mezi(-40, W * .7) : r.mezi(W * .3, W + 40), Y = r.mezi(-60, yh * .35), a = r.mezi(.35, 1.15); if (X > W * .5) a = Math.PI - a;
      const b = [], n = 34, d = r.mezi(420, 980) / n, f = r.mezi(.9, 1.7), fz = r() * 6.28, o = Math.sign(Math.cos(a));
      for (let j = 0; j < n; j++) { b.push(X, Y); const q = a - o * .75 * hladce(.1, .9, j / n) + .75 * vl * Math.sin(fz + f * j / n * 6.28); X += Math.cos(q) * d; Y += Math.sin(q) * d; if (Y > yh * .86) break; }
      const c = prechod(P.stuhy, r());
      if (b.length < 16) continue;
      const sr = r.mezi(14, 62); tah(x, b, sr, c, r, { alfa: .3 * sila, stetin: Math.round(sr * .7), zuz: .85, rozptyl: .4 });
      tah(x, b, r.mezi(5, 16), svetlost(c, r.mezi(-.1, .35)), r, { alfa: .42 * sila, stetin: 8, zuz: .7, rozptyl: .35 });
    }
  }
  const zima0 = s.barvy.paleta === 'zima';
  const nStuh = Math.round(s.malba.stuhy / 100 * 8);
  /* ruční umístění (s.umisteni): umisti() vezme místo nalezené podle seedu a případně ho přebije. Do volby.veci zapíše, kde co je,
     ať to jde na stránce chytit. Hledání proběhne vždy, takže posunutá věc nepohne ostatními. o: nebe = výška je podíl nebe,
     jenX = jde jen do stran, zaznam = položka z mista, zrc = jde otočit, vic = jde přidat další kus */
  const UM = s.umisteni || {}, veciVen = volby.veci || [], HZ = H - yh, klicVeci = (d, i) => i ? d + '.' + i : d;
  const kolik = (d, n = 1) => { const o = Array.from({ length: n }, (_, i) => i); for (const kl in UM) { const [a, i] = kl.split('.'); if (a === d && +i >= n && !UM[kl].pryc) o.push(+i); } return o.sort((a, b) => a - b); };
  const zaklad = m => { const q = .4; return { X: W / 2, Y: yh + q * HZ, m: m(q), q, z: 1, zaznam: null }; };      // výchozí místo kusu přidaného ručně
  function umisti(klic, g, o = {}) {
    const u = UM[klic], v = { ...g, puv: g.m }, e = o.zaznam || g.zaznam;
    if (u && u.pryc) { if (e) e.skut = [-1e6, 0, 0, 0]; return null; }
    if (u) {
      v.X = u.x * W; if (o.nebe) v.Y = u.y * yh; else if (!o.jenX) { const q0 = (g.Y - yh) / HZ; v.q = u.y; v.Y = yh + u.y * HZ; v.m = g.m * (.42 + .95 * u.y) / (.42 + .95 * q0); }
      v.m *= u.v; if (u.z) v.z = -(g.z || 1); v.rucne = true; if (e) e.skut = [v.X, v.Y, e[2] * v.m / g.m, e[3] * v.m / g.m]; else if (!o.nebe && !o.jenX && o.sir) { const n = [-1e6, 0, 0, 0]; n.skut = [v.X, v.Y, o.sir * v.m, (o.vys || 80) * v.m]; mista.push(n); }
    }
    veciVen.push({ klic, X: v.X, Y: v.Y, vys: (o.vys || 0) * v.m, kam: o.nebe ? 'nebe' : o.jenX ? 'x' : 'zem', zrc: !!o.zrc, vic: !!o.vic, vel: o.vel !== false, rucne: !!u }); return v;
  }
  if (SV.druh !== 'zadne') umisti('svetlo', { X: SV.x, Y: SV.y, m: 1 }, { nebe: true });
  const mista = [];      // kde stojí doplňky [X, Y, půlšířka, výška], ať se jim zvířata vyhnou
  const prvky = L.prvky({ x, s, k, P, W, H, yh, cesta, povrch, sp, SV, Q, tah, trs: (...a) => trs(...a), zem, nebe, det, mista, ml, plo, umisti, kolik, zaklad, klicVeci, UM });
  const dalsi = L.dalsi({ x, s, k, P, W, H, yh, cesta, povrch, sp, SV, Q, tah, trs: (...a) => trs(...a), zem, nebe, det, mista, plo, umisti, kolik, klicVeci, UM, veciVen }, prvky);
  prvky.nebe('pod'); dalsi.nebe('pod'); stuhy('a', nStuh, 1); prvky.nebe('nad'); dalsi.nebe('nad');

  // ── kopce ──
  if (s.krajina.kopce) {
    const r = nahoda(sp + '|kopce'), vys = s.krajina.kopce / 100;
    for (let i = 0; i < 3; i++) {
      const zak = yh + 8 - yh * vys * [.34, .22, .1][i], amp = yh * vys * [.15, .11, .06][i], f = [260, 200, 150][i];
      const hr = X => zak - amp * N3.fbm(X / f + i * 31, i * 7 + .5, 3) * 1.6, bz = (X, Y) => michej(prechod(P.zeme, .25 + .5 * N2(X / 120, Y / 60)), nebe(X, Y), [.72, .52, .3][i]);
      x.globalAlpha = 1; x.beginPath(); x.moveTo(-5, yh + 20); for (let X = -5; X <= W + 8; X += 7) x.lineTo(X, hr(X)); x.lineTo(W + 8, yh + 20);
      x.fillStyle = css(bz(W / 2, zak)); x.fill();
      for (let j = 0; j < 420 * W / 1000 * Math.max(.4, det); j++) {
        const X = r.mezi(-20, W + 20), t = Math.pow(r(), 1.5), Y0 = hr(X), Y = lerp(Y0 + 3, yh + 12, t), sk = (hr(X + 12) - hr(X - 12)) / 24, d = r.mezi(14, 46);
        tah(x, [X, Y, X + d, Y + d * sk * (1 - t), X + 2 * d, Y + 2 * d * sk * (1 - t) + 2], r.mezi(4, 11) * stet, svetlost(bz(X, Y), t < .1 ? .16 : 0), r, { alfa: .55 });
      }
    }
  }
  yield { faze: 'pozadi', podil: .22, snimek: true };

  // ── mlha: rozmytý chomáč se zrnitou strukturou ──
  const chomac = (() => {
    const n = 160, c = novePlatno(n, n), cx = c.getContext('2d'), im = cx.createImageData(n, n), S = sum2(sp + '|mlha');
    for (let j = 0, i = 0; j < n; j++) for (let g = 0; g < n; g++, i += 4) {
      const dx = (g + .5) / n * 2 - 1, dy = (j + .5) / n * 2 - 1, R = Math.hypot(dx, dy) + .32 * S.fbm(g / 34, j / 34, 3), a = Math.pow(1 - hladce(0, 1, R), 1.5) * hladce(1, .8, Math.hypot(dx, dy));
      im.data[i] = P.mlha[0]; im.data[i + 1] = P.mlha[1]; im.data[i + 2] = P.mlha[2]; im.data[i + 3] = a * 255;
    }
    cx.putImageData(im, 0, 0); return c;
  })();
  function mlha(X, Y, rx, ry, alfa, r) {
    x.save(); x.translate(X, Y); x.rotate(r.gauss() * .25); x.globalAlpha = mez(alfa, 0, 1); x.drawImage(chomac, -rx * r.pul(), -ry, 2 * rx, 2 * ry); x.restore();
    const n = Math.round(rx * .28 * Math.max(.3, det));   // suché svislé tažení štětcem
    x.strokeStyle = css(P.mlha);
    for (let i = 0; i < n; i++) { const a = X + r.gauss() * rx, b = Y + r.gauss() * ry, d = r.mezi(.1, .5) * ry; x.globalAlpha = alfa * r() * .22; x.lineWidth = r.mezi(.5, 1.8); x.beginPath(); x.moveTo(a, b - d); x.lineTo(a + r.gauss() * 3, b + d); x.stroke(); }
  }

  // ── stromy ──
  function* strom(t, daleko, zrcadlit) {
    const r = nahoda('barva|' + t.seed), S = t.S || (t.S = L.vypestuj(t, s, k, t.jemnost || 1)), nk = sum2('kresba|' + t.seed), m = S.m, zilky = s.stromy.zilky / 100;
    const opar = daleko ?? mez((.42 - t.d) * 1.15, 0, .5) * (.5 + .7 * ml), teplo = r.gauss() * .22 + (SV.L > 0 ? .1 : -.02);
    const bile = t.typ === 'briza', bora = t.typ === 'borovice' || t.typ === 'pinie' || t.typ === 'bonsaj', clanky = t.typ === 'bambus' || t.typ === 'palma', K = t.typ === 'bambus' ? [svetlost(P.trava[0], -.1), P.trava[1], P.trava[2] || P.trava[1], svetlost(michej(P.trava[P.trava.length - 1], [214, 196, 96], .4), .05), svetlost(P.trava[P.trava.length - 1], .35)] : t.typ === 'houba' ? [P.kura[2], michej(P.kura[3], P.mlha, .35), michej(P.kura[4], P.mlha, .55), svetlost(P.mlha, -.1), P.mlha] : P.kura, Lx = SV.L * .85, Ly = -.5;
    const bileB = bile ? [svetlost(K[2], .1), svetlost(K[4], .35), svetlost(P.mlha, 0), svetlost(P.mlha, .2)] : null;
    const haze = (c, X, Y) => opar ? michej(c, nebe(X, Math.min(Y, yh * .97)), opar) : c;
    // listí za větvemi, před nimi
    const zelene = s.krajina.obdobi && (t.typ === 'smrk' || t.typ === 'cypris' || clanky || bora), olist = zelene ? .62 : s.stromy.listi / 100;
    const mn = (L.TVARY[t.typ].list ? olist * (.55 + .45 * L.TVARY[t.typ].list) * 1.35 : s.stromy.listi / 100 * .95);
    const jehl = t.typ === 'smrk' || t.typ === 'topol' || t.typ === 'cypris' || clanky, hrozny = t.typ === 'vistarie', jabKvet = t.typ === 'jablon' && s.krajina.obdobi === 'jaro', LB = hrozny && L.kvete(s) ? [[104, 72, 176], [146, 106, 208], [190, 156, 236], [234, 218, 250]].map((c, i) => svetlost(michej(c, P.zaves[i % P.zaves.length], .22), noc ? -.35 : 0)) : (t.typ === 'sakura' && L.kvete(s)) || jabKvet ? [P.zaves[1], P.zaves[0], P.mlha, svetlost(P.zaves[0], .4)] : (jehl || bora) && !(t.typ === 'topol' && s.krajina.obdobi === 'podzim') ? (t.typ === 'cypris' ? P.jehlici.slice(0, zima0 ? 5 : 3).map((c, i) => michej(c, svetlost([34, 66, 46], i * .12 - (noc ? .4 : 0)), .5)) : P.jehlici) : P.listi;
    const snih = s.barvy.paleta === 'zima' && !jehl && !bora;
    const shluk = jehl ? 1 : t.typ === 'vrba' ? 3 : t.typ === 'pinie' || t.typ === 'bonsaj' ? 12 : hrozny ? 4 : t.typ === 'spirala' ? 2 : bora ? 7 : 26, sirka = jehl ? 0 : t.typ === 'vrba' ? 5 : t.typ === 'pinie' ? 9 : t.typ === 'bonsaj' ? 6 : hrozny ? 5 : t.typ === 'spirala' ? 4 : 30;   // tahů na jeden bod olistění a jejich rozptyl
    const listu = S.listy.length * shluk * mez(jehl ? .35 + mn : Math.pow(mn, 1.3), 0, 1.2) * mez(det * 1.4, .35, 1), rl = nahoda('listi|' + t.seed);
    const listi = function (od, po, tm) {
      for (let i = od; i < po; i++) {
        const l = S.listy[(i * 7919) % S.listy.length], X = l[0] + rl.gauss() * sirka * m, Y = l[1] + rl.gauss() * sirka * .8 * m, sv = nk(X / 60 / m, Y / 60 / m) * .5 + SV.L * (X - t.px) / S.vys * .7 + r.gauss() * .15 - (Y - (t.py - S.vys * .7)) / S.vys * .3; if (Y < strop) continue;
        let c = svetlost(prechod(LB, mez(.45 + nk(X / 40 / m + 9, Y / 40 / m) * .6 + r.gauss() * .3, 0, 1)), t.typ === 'cypris' ? mez(sv * .3 + tm, -.5, .06) : mez(sv * .55 + tm, -.55, .45)); if (snih && r() < .1) c = P.mlha;
        const d = l[2] * (jehl ? 1.25 : bora ? 1.5 : 1) * (t.typ === 'sakura' ? .8 : 1), uh = l[3] + (jehl ? 0 : rl.gauss() * 1.4);
        x.globalAlpha = .55 + .4 * r();
        if (!jehl && !bora) { x.fillStyle = css(haze(c, X, Y)); const e = d * r.mezi(.35, .62); x.beginPath(); x.ellipse(X, Y, e, e * (t.typ === 'vrba' ? .3 : r.mezi(.4, .8)), uh, 0, 7); x.fill(); continue; }
        x.strokeStyle = css(haze(c, X, Y)); x.lineWidth = d * (t.typ === 'palma' ? .085 : .24); x.lineCap = jehl ? 'butt' : 'round';
        const ca = Math.cos(uh) * d * .6, sa = Math.sin(uh) * d * .6;
        x.beginPath(); x.moveTo(X - ca, Y - sa); x.quadraticCurveTo(X + sa * .25, Y - ca * .25, X + ca, Y + sa); x.stroke();
      }
      x.lineCap = 'butt';
    };
    const strop = zrcadlit ? t.py - (H - t.py) / .72 - 30 : -1e9, ridka = zrcadlit ? .3 : 1;      // v zrcadle se vyšší větve stejně nevejdou
    if (S.listy.length) listi(0, Math.floor(listu * .45 * ridka), -.24);
    let cit = 0;
    for (const v of S.vetve) {
      const b = v.b, n = b.length / 3, w = Math.max(b[2], b[((n >> 1) * 3) + 2]) * 2, du = v.u1 - v.u0;
      const nx = new Array(n), ny = new Array(n);
      for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 3, c = Math.min(n - 1, i + 1) * 3, dx = b[c] - b[a], dy = b[c + 1] - b[a + 1], d = Math.hypot(dx, dy) || 1; nx[i] = -dy / d; ny[i] = dx / d; }
      if (b[1] < strop && b[(n - 1) * 3 + 1] < strop) continue;
      const stred = (n >> 1) * 3, X0 = b[stred], Y0 = b[stred + 1];
      const tenka = bile && v.gen > 0;
      const podklad = bile && !tenka ? svetlost(P.mlha, -.12) : michej(K[0], K[1], w < 5 ? .55 : .3), ax = b[0], ay = b[1], ex = b[(n - 1) * 3] - ax, ey = b[(n - 1) * 3 + 1] - ay, dd = ex * ex + ey * ey;
      // základní tvar; v oparu barva podél větve plyne, jinak by na styku s kmenem vznikla rovná hrana
      x.globalAlpha = 1;
      if (opar && w > 3 && dd > 4) { const g = x.createLinearGradient(ax, ay, ax + ex, ay + ey); let po = 0; for (const p of [0, .25, .5, .75, 1]) { const i = Math.round(p * (n - 1)) * 3; po = Math.max(po, mez(((b[i] - ax) * ex + (b[i + 1] - ay) * ey) / dd, 0, 1)); g.addColorStop(p === 1 ? 1 : po, css(haze(podklad, b[i], b[i + 1]))); } x.fillStyle = g; }
      else x.fillStyle = css(haze(podklad, X0, Y0));
      x.beginPath();
      for (let i = 0; i < n; i++) { const h = b[i * 3 + 2]; i ? x.lineTo(b[i * 3] + nx[i] * h, b[i * 3 + 1] + ny[i] * h) : x.moveTo(b[0] + nx[0] * h, b[1] + ny[0] * h); }
      for (let i = n - 1; i >= 0; i--) { const h = b[i * 3 + 2]; x.lineTo(b[i * 3] - nx[i] * h, b[i * 3 + 1] - ny[i] * h); }
      x.closePath(); x.fill();
      if (w > 1.6) {
        // vlákna dřeva – barva podle místa v průřezu kmene, takže pokračují z kmene do větví
        const vl2 = Math.round(mez(w / 1.5 / (w > 30 ? 1.25 : 1), 2, 64) * mez(det * 1.3, .5, 1)), kus = Math.max(2, Math.round(4 / (w > 20 ? 1 : .7)));
        for (let j = 0; j < vl2; j++) {
          const u = (j + .5) / vl2 * 2 - 1 + r.gauss() * .5 / vl2, ug = v.u0 + du * (u + 1) / 2;
          for (let i = -Math.floor(r() * kus); i < n - 1; i += kus) {
            const i0 = Math.max(0, i), e = Math.min(n - 1, i + kus), S0 = v.s0 + v.L * i0 / (n - 1), g = i0 * 3; if (e <= i0) continue;
            const ue = v.gen ? lerp(v.c0 + (v.c1 - v.c0) * (u + 1) / 2, u, hladce(0, .45, i0 / (n - 1))) : u,   // u rodiče přechází plynule ve vlastní
              lit = ue * (nx[i0] * Lx + ny[i0] * Ly), hrana = Math.pow(Math.abs(ue), 3);
            const kr = nk.fbm(ug * 7.5 + .5 * nk(S0 / 130, ug * 2 + 4), S0 / 150 / m, 2) * 1.35 + nk(ug * 26, S0 / 90 / m) * .42;
            let c;
            const bi = bile && !tenka ? hladce(.3, .55, b[g + 2] * 2 / S.w0 + r.gauss() * .06) : 0;      // bílá kůra břízy ke špičce tmavne
            if (bi > .5) c = prechod(bileB, mez(.62 + kr * .28 + lit * .42 - hrana * .55, 0, 1));
            else {
              let h = .36 + teplo + kr * (.18 + .32 * zilky) + lit * .34 - hrana * .34 - .1 * hladce(18, 8, w);
              if (bora) h += .22 * hladce(0, S.vys * .5, S0);
              c = prechod(K, mez(h, 0, .98));
              if (kr * zilky > .62 && w > 12) c = michej(c, K[0], .7);     // tmavá léta
            }
            x.strokeStyle = css(haze(c, b[g], b[g + 1])); x.globalAlpha = .45 + .35 * r(); x.lineWidth = Math.max(.5, w / vl2 * (.7 + .9 * r()));
            x.beginPath();
            for (let q = i0; q <= Math.min(n - 1, e + 1); q++) {
              const h = b[q * 3 + 2], z = q * 3, vlna = u + .1 * zilky * nk(ug * 3 + 20, (v.s0 + v.L * q / (n - 1)) / 42 / m) * (1 - hrana), of = mez(vlna, -.97, .97) * h;
              q === i0 ? x.moveTo(b[z] + nx[q] * of, b[z + 1] + ny[q] * of) : x.lineTo(b[z] + nx[q] * of, b[z + 1] + ny[q] * of);
            }
            x.stroke(); cit++;
          }
        }
        // obrysy: tmavá strana ve stínu, tenký odlesk na světle
        if (w > 4) for (const z of [-1, 1]) {
          const lit = z * (nx[n >> 1] * Lx + ny[n >> 1] * Ly) > 0;
          x.strokeStyle = css(haze(lit ? K[1] : K[0], X0, Y0)); x.globalAlpha = (lit ? .4 : .75) * (bile ? .55 : 1); x.lineWidth = mez(w * .05, .7, 4.5) * (lit ? .6 : 1);
          x.beginPath(); for (let i = 0; i < n; i++) { const h = b[i * 3 + 2] * .97 * z; i ? x.lineTo(b[i * 3] + nx[i] * h, b[i * 3 + 1] + ny[i] * h) : x.moveTo(b[0] + nx[0] * h, b[1] + ny[0] * h); } x.stroke();
        }
        // bříza: vodorovné tmavé čárky; suky na kmenech ostatních
        if (bile && !tenka) for (let i = 1; i < n - 1; i++) for (let q = 0; q < 2; q++) if (r() < .5) {
          const h = b[i * 3 + 2], u0 = r.mezi(-1, .7), u1 = Math.min(1, u0 + r.mezi(.15, .8)), pr = h * .16 * (1 - Math.abs(u0 + u1) / 2), jx = (b[i * 3 + 3] - b[i * 3]) * r(), jy = (b[i * 3 + 4] - b[i * 3 + 1]) * r();
          x.strokeStyle = css(haze(K[0], X0, Y0)); x.globalAlpha = r.mezi(.4, .95) * hladce(.3, .5, h * 2 / S.w0); x.lineWidth = r.mezi(.4, 2.6) * m;
          x.beginPath(); x.moveTo(b[i * 3] + jx + nx[i] * h * u0, b[i * 3 + 1] + jy + ny[i] * h * u0); x.quadraticCurveTo(b[i * 3] + jx + nx[i] * h * (u0 + u1) / 2, b[i * 3 + 1] + jy + ny[i] * h * (u0 + u1) / 2 + pr, b[i * 3] + jx + nx[i] * h * u1, b[i * 3 + 1] + jy + ny[i] * h * u1); x.stroke();
        }
        if (clanky && !v.gen) { const krok = (t.typ === 'palma' ? 11 : 52) * m; for (let d = krok * .6, i = 0; d < v.L; d += krok * r.mezi(.85, 1.15)) { i = Math.min(n - 2, Math.floor(d / v.L * (n - 1))); const h = b[i * 3 + 2], X = b[i * 3], Y = b[i * 3 + 1], pr = h * (t.typ === 'palma' ? .5 : .22); for (const [dy, c, a, sw] of [[0, K[0], .75, 1], [-1, K[4], .55, .8]]) { x.globalAlpha = a; x.strokeStyle = css(haze(c, X, Y)); x.lineWidth = Math.max(.5, (t.typ === 'palma' ? 1.9 : 2.4) * m * sw); x.beginPath(); x.moveTo(X - nx[i] * h * 1.04, Y - ny[i] * h + dy * 2.2 * m); x.quadraticCurveTo(X, Y + pr + dy * 2.2 * m, X + nx[i] * h * 1.04, Y + ny[i] * h + dy * 2.2 * m); x.stroke(); } } }      // články stébla, jizvy po listech
        if (!v.gen && !bile && !jehl && w > 26) for (let q = 0; q < 2; q++) if (r() < .1 + .32 * zilky) {
          const i = Math.floor(n * r.mezi(.25, .85)), h = b[i * 3 + 2], u = r.gauss() * .8, X = b[i * 3] + nx[i] * h * u, Y = b[i * 3 + 1] + ny[i] * h * u, R = h * r.mezi(.12, .24), an = Math.atan2(nx[i], -ny[i]);
          for (let g = 5; g >= 0; g--) { x.globalAlpha = g ? .4 : .7; x.strokeStyle = css(haze(g ? prechod(K, .1 + .75 * nk(g * 1.7, q * 5 + i) ** 2 + (g % 2) * .4) : K[0], X, Y)); x.lineWidth = R * .3; x.beginPath(); x.ellipse(X, Y, R * (.35 + g * .22), R * (.18 + g * .13), an, 0, 7); g ? x.stroke() : (x.fillStyle = x.strokeStyle, x.fill()); }
        }
      }
      if (snih && w > 3) {   // sníh na větvích
        x.strokeStyle = css(P.mlha); x.lineWidth = mez(w * .16, .8, 7); x.globalAlpha = .85; x.beginPath(); let na = false;
        for (let i = 0; i < n; i++) { const sm = ny[i] < 0 ? 1 : -1, vod = Math.abs(ny[i]); if (vod > .62) { const h = b[i * 3 + 2] * .8 * sm, X = b[i * 3] + nx[i] * h, Y = b[i * 3 + 1] + ny[i] * h; na ? x.lineTo(X, Y) : x.moveTo(X, Y); na = true; } else na = false; }
        x.stroke();
      }
      if (cit > (film ? 900 : 5000)) { cit = 0; yield { faze: 'stromy', snimek: film && !zrcadlit }; }
    }
    if (S.listy.length) listi(Math.floor(listu * .45), Math.floor(listu * (.45 + .55 * ridka)), .1);
    if (t.typ === 'jablon' && !jabKvet && s.barvy.paleta !== 'zima' && S.listy.length) {      // jablka
      const rj = nahoda('jablka|' + t.seed), kolik = Math.round((daleko ? 14 : 46) * mez(m, .3, 1.4) * (.5 + mn * .6));
      for (let i = 0; i < kolik; i++) { const l = S.listy[Math.floor(rj() * S.listy.length)], R = Math.max(1.4, 7.2 * m * rj.mezi(.8, 1.15)), X = l[0] + rj.gauss() * 20 * m, Y = l[1] + rj.gauss() * 12 * m + 8 * m, c = haze(prechod([[150, 26, 30], [206, 44, 36], [226, 120, 44]], rj()), X, Y); if (Y < strop) continue;
        x.globalAlpha = .96; x.fillStyle = css(svetlost(c, -.25)); x.beginPath(); x.arc(X, Y, R, 0, 7); x.fill(); x.fillStyle = css(c); x.beginPath(); x.arc(X + SV.L * R * .18, Y - R * .18, R * .78, 0, 7); x.fill(); x.globalAlpha = .8; x.fillStyle = css(svetlost(c, .55)); x.beginPath(); x.ellipse(X + SV.L * R * .35, Y - R * .4, R * .24, R * .16, .5, 0, 7); x.fill(); }
    }
    if (t.typ === 'jerab' && s.krajina.obdobi !== 'jaro' && S.listy.length) {      // hrozny červených bobulí
      const rj = nahoda('bobule|' + t.seed), kolik = Math.round((daleko ? 12 : 40) * mez(m, .3, 1.4) * (.55 + mn * .6));
      for (let i = 0; i < kolik; i++) { const l = S.listy[Math.floor(rj() * S.listy.length)], X = l[0] + rj.gauss() * 18 * m, Y = l[1] + rj.gauss() * 12 * m + 6 * m; if (Y < strop) continue;
        for (let j = 0; j < 11; j++) { const R = Math.max(.9, 3.5 * m * rj.mezi(.8, 1.15)), X2 = X + rj.gauss() * 9 * m, Y2 = Y + rj.gauss() * 6 * m, c = haze(prechod([[158, 24, 22], [214, 52, 30], [238, 104, 44]], rj()), X2, Y2); x.globalAlpha = .97; x.fillStyle = css(c); x.beginPath(); x.arc(X2, Y2, R, 0, 7); x.fill(); x.fillStyle = css(svetlost(c, .5)); x.beginPath(); x.arc(X2 + SV.L * R * .3, Y2 - R * .35, R * .3, 0, 7); x.fill(); } }
    }
    if (S.plody) { const rk = nahoda('kokos|' + t.seed); for (let i = 0; i < 6; i++) { const R = S.plody.r * rk.mezi(.8, 1.1), X = S.plody.x + (i - 2.5) * R * .85, Y = S.plody.y + rk.mezi(-2, 5) * m, c = haze(michej(K[1], [96, 62, 34], .6), X, Y); if (Y < strop) continue; x.globalAlpha = 1; x.fillStyle = css(svetlost(c, -.35)); x.beginPath(); x.arc(X, Y, R, 0, 7); x.fill(); x.fillStyle = css(c); x.beginPath(); x.arc(X + SV.L * R * .2, Y - R * .2, R * .72, 0, 7); x.fill(); } }
    if (S.klobouk) klobouk(t, S, haze);
  }
  /* klobouk obří houby: lupeny zespodu, klenba ze soustředných tahů, bílé tečky */
  function klobouk(t, S, haze) {
    const { x: X, y: Y, rx, ry, a, b } = S.klobouk, r = nahoda('klobouk|' + t.seed), zak = [P.listi[1], P.zaves[0], P.listi[3] || P.listi[0], P.stuhy[1]][Math.floor(b * 4)], c0 = L.posunBarvu(zak, 0, 1.15, -.04), h = (c, y) => haze(c, X, Y + y), sn = s.barvy.paleta === 'zima', sp0 = ry * .2;
    x.save(); x.translate(X, Y); x.rotate(a); x.globalAlpha = 1;
    x.fillStyle = css(h(svetlost(michej(P.mlha, P.kura[3], .4), -.25), 0)); x.beginPath(); x.ellipse(0, 0, rx * .97, sp0, 0, 0, 7); x.fill();
    for (let i = 0; i < 64; i++) { const u = i / 63 * 2 - 1, q = Math.sqrt(1 - u * u) * sp0; x.globalAlpha = .55; x.strokeStyle = css(h(svetlost(michej(P.mlha, P.kura[3], .3), -.1 - .35 * r() + u * SV.L * .15), 0)); x.lineWidth = rx * .014 + .4; x.beginPath(); x.moveTo(u * rx * .16, sp0 * .2); x.lineTo(u * rx * .95, q * .92); x.stroke(); }
    const obrys = () => { x.beginPath(); x.moveTo(-rx, 0); x.bezierCurveTo(-rx * 1.02, -ry * .78, -rx * .5, -ry, 0, -ry); x.bezierCurveTo(rx * .5, -ry, rx * 1.02, -ry * .78, rx, 0); x.quadraticCurveTo(0, sp0 * .95, -rx, 0); };
    x.globalAlpha = 1; x.fillStyle = css(h(svetlost(c0, -.3), -ry * .5)); obrys(); x.fill(); x.save(); x.clip();
    const n = Math.round(260 * mez(t.m, .35, 1.3) * Math.max(.5, det));
    for (let i = 0; i < n; i++) { const u = r.mezi(-1, 1), v = Math.pow(r(), .8), k2 = Math.sqrt(1 - v * v * .96), px = u * rx * k2, py = -ry * v * .98 + sp0 * .5 * (1 - v) * (1 - u * u), d = rx * r.mezi(.08, .2), sm = u * .9 * (1 - v * .4); tah(x, [px - d * Math.cos(sm), py - d * Math.sin(sm) * .5, px, py - d * .04, px + d * Math.cos(sm), py + d * Math.sin(sm) * .5], rx * .06 + 1, h(svetlost(c0, mez(u * SV.L * .3 + (v - .45) * .55 + r.gauss() * .08, -.6, .5)), py), r, { alfa: .55 }); }
    for (let i = 0; i < 17; i++) { const u = r.mezi(-.92, .92), v = r.mezi(.12, .95), k2 = Math.sqrt(1 - v * v * .96), R = rx * r.mezi(.045, .12), px = u * rx * k2, py = -ry * v * .95; x.globalAlpha = .95; x.fillStyle = css(h(svetlost(P.mlha, -.3), py)); x.beginPath(); x.ellipse(px, py + R * .12, R * (1 - Math.abs(u) * .45), R * .72, u * .7, 0, 7); x.fill(); x.fillStyle = css(h(svetlost(P.mlha, .1), py)); x.beginPath(); x.ellipse(px + SV.L * R * .08, py - R * .06, R * .84 * (1 - Math.abs(u) * .45), R * .58, u * .7, 0, 7); x.fill(); }
    if (sn) for (let i = 0; i < 40; i++) { const u = r.mezi(-.7, .7); tah(x, [u * rx - rx * .12, -ry * .9 * Math.sqrt(1 - u * u), u * rx, -ry * .95 * Math.sqrt(1 - u * u), u * rx + rx * .12, -ry * .9 * Math.sqrt(1 - u * u)], ry * .12, P.mlha, r, { alfa: .8 }); }
    x.restore(); x.restore(); x.globalAlpha = 1;
  }

  // ── zem a cesta ──
  const zemni = nahoda(sp + '|zem'), KZ = Math.max(.45, det);
  function* povrchZeme() {
    const r = zemni, Hz = H - yh, plz = W * Hz / 1e6;
    for (const [poc, sir, del, alfa] of [[700, 22, 130, .55], [2600, 9, 80, .55], [4200, 3.6, 60, .5]]) {
      const n = poc * plz * KZ / Math.pow(stet, 1.1) * 1.6;
      for (let i = 0; i < n; i++) {
        const q = Math.pow(r(), 1.35), Y = yh + q * Hz, p = .22 + .78 * q, X = r.mezi(-40, W + 40), d = del * p * r.mezi(.5, 1.3), vn = cesta.vzdal(X, Y);
        const uvnitr = vn < 0, vlhko = uvnitr && povrch === 'voda'; let c = uvnitr ? cestaBarva(X, Y) : zem(X, Y);
        if (!uvnitr && vn < 26 * p) c = svetlost(c, -.22);                  // stinný okraj
        const del2 = uvnitr ? Math.min(d, 14 - vn * .8) : Math.min(d, 12 + vn * .8), a = (vlhko ? .035 : .2 + (uvnitr ? 0 : .35 * vl)) * N3(X / 120, Y / 40) , ohn = (vlhko ? 3.5 : 5) * p * r.gauss();
        const cx = Math.cos(a) * del2, sy = Math.sin(a) * del2;
        tah(x, [X - cx, Y - sy, X - cx * .3, Y - sy * .3 + ohn, X + cx * .3, Y + sy * .3 + ohn, X + cx, Y + sy], sir * p * stet * r.mezi(.6, 1.2) * (vlhko ? .6 : 1), c, r, { alfa: vlhko ? alfa * .7 : alfa, rozptyl: .2, zuz: vlhko ? .9 : 0 });
        if (i % 500 === 499) yield { faze: 'zem' };
      }
    }
  }
  /* břeh: stinná hrana a drn podél okraje, ať cesta nebo voda nekončí schody */
  function brehy(r, Hz) {
    const hrana = (b, p, X, Y) => { const c = svetlost(zem(X, Y), -.34 + r.gauss() * .12); tah(x, b, 15 * p + 2, c, r, { alfa: .5, zuz: .7 }); };
    for (const t of cesta.trasy) for (const z of [-1, 1]) for (let q = .012; q < 1.03; q += .01 + .02 * q) {
      const b = [], d = .012 + .045 * q; for (let i = 0; i < 5; i++) { const a = q + d * i / 4, Y = yh + a * Hz; let X = t.osa(a) + z * t.pul(a); for (let j = 0; j < 7; j++) X -= z * cesta.vzdal(X, Y) * .8; b.push(X + r.gauss() * 3 * a, Y); }
      if (Math.abs(b[0] - b[8]) > 130 * q + 20 || cesta.trasy.some(o => o !== t && Math.abs(b[4] - o.osa(q)) < o.pul(q) * .8)) continue; hrana(b, L.persp(q), b[4], b[5]);
      if (r() < .6) { const g = b.map((v, i) => i % 2 ? v - 3 * q : v + z * 7 * q); tah(x, g, 7 * L.persp(q) + 1.5, svetlost(michej(prechod(P.trava, .5 + r() * .4), zem(b[4], b[5]), .4), .08), r, { alfa: .5, zuz: .8 }); }
    }
    if (cesta.tun) { const T = cesta.tun; for (let a = 0; a < 6.283; a += .09) { const b = []; for (let i = 0; i < 5; i++) { const f = a + i * .045; let R = 1; for (let j = 0; j < 6; j++) R -= cesta.vzdal(T.x + Math.cos(f) * T.rx * R, T.y + Math.sin(f) * T.ry * R) / T.rx * .8; b.push(T.x + Math.cos(f) * T.rx * R, T.y + Math.sin(f) * T.ry * R); } hrana(b, .35 + .3 * Math.sin(a), b[4], b[5]); } }
    if (cesta.ostrov) { const T = cesta.ostrov; for (let a = 0; a < 6.283; a += .12) { const b = []; for (let i = 0; i < 5; i++) { const f = a + i * .06; let R = 1; for (let j = 0; j < 6; j++) R += cesta.vzdal(T.x + Math.cos(f) * T.rx * R, T.y + Math.sin(f) * T.ry * R) / T.rx * .8; b.push(T.x + Math.cos(f) * T.rx * R, T.y + Math.sin(f) * T.ry * R + 2); } hrana(b, .35 + .3 * Math.sin(a), b[4], b[5]); } }
    if (cesta.jezero) {
      for (let X = -20; X < W + 20; X += 17) { const b = []; for (let i = 0; i < 5; i++) b.push(X + i * 13, cesta.jezero.breh(X + i * 13) + 2); hrana(b, .5, b[4], b[5]); }
      for (let i = 0; i < 130 * W / 1000; i++) { const X = r.mezi(-20, W + 20), d = r.mezi(18, 70); tah(x, [X - d, yh + 2, X, yh - r.mezi(2, 12), X + d, yh + 2], r.mezi(4, 9), michej(svetlost(prechod(P.trava, r() * .5), -.15), nebe(X, yh * .95), .42), r, { alfa: .55 }); }      // protější břeh
    }
  }
  /* zrcadlení předních stromů: obrácený strom se jen pod vodní maskou rozvlní po vodorovných pruzích */
  function* zrcadlo() {
    const od = s.cesta.odlesky / 100; if (povrch !== 'voda' || od < .05 || s.cesta.tvar === 'nic' || det < .5) return;
    const m = Math.min(sx, 1), c = novePlatno(Math.round(W * m), Math.round((H - yh) * m)), cx = c.getContext('2d'), hlavni = x;
    for (const t of k.stromy) {
      // strom se zrcadlí jen tam, kde je pod ním na šířku koruny voda
      let voda1 = false; for (let Y = t.py; Y < H && !voda1; Y += 20) for (let X = t.px - 330 * t.m; X < t.px + 330 * t.m; X += 30) if (cesta.vzdal(X, Y) < 0) { voda1 = true; break; } if (!voda1) continue;
      cx.setTransform(m, 0, 0, -m * .72, 0, (t.py - yh) * m + t.py * m * .72); x = cx; x.lineCap = 'butt'; x.lineJoin = 'round'; try { yield* strom({ ...t, S: t.S || (t.S = L.vypestuj(t, s, k, 1)) }, .3, true); } finally { x = hlavni; }
    }
    const n = 3.4, r = nahoda(sc + '|zrcadlo');
    for (let Y = yh; Y < H; Y += n) {      // pruhy vodní hladiny
      const q = Q(Y), vl2 = (Math.sin(Y / 11) * 3 + N3(Y / 9, 4) * 7) * (.3 + q), v = Math.min(c.height - 1, (Y - yh) * m); let od0 = null;
      for (let X = 0; X <= W + 8; X += 8) { const u = X <= W && cesta.vzdal(X, Y) < -3; if (u && od0 === null) od0 = X; if (!u && od0 !== null) { const d = X - od0; x.globalAlpha = od * (.62 + .2 * r()) * (1 - q * .25); x.drawImage(c, mez((od0 + vl2) * m, 0, c.width - 2), v, Math.min(d * m, c.width - (od0 + vl2) * m), n * m, od0, Y, d, n); od0 = null; } }
    }
    x.globalAlpha = 1;
  }
  function detailCesty() {
    const r = nahoda(sc + '|povrch'), Hz = H - yh;
    if (cesta.tvar === 'nic') return;
    if (povrch === 'voda') {
      // zrcadlení kmenů: tmavé svislé, vodorovně roztřesené pruhy pod stromy
      const od = s.cesta.odlesky / 100;
      for (const t of k.stromy) {
        const w = 60 * t.m * L.TVARY[t.typ].w * (.5 + s.stromy.velikost / 100), del = Math.min(H - t.py, 330 * t.m), kym = r.gauss() * .5;
        for (let i = 0; i < 14 * od; i++) { const f = r(), Y = t.py + 6 + f * del, X = t.px + kym * f * 130 + Math.sin(Y / 17) * 9 * f + r.gauss() * w * .35; if (cesta.vzdal(X, Y) > -4) continue; const d = w * r.mezi(.3, .8); tah(x, [X - d, Y, X, Y + r.gauss() * 2, X + d, Y], r.mezi(2, 7) * t.m, michej(P.kura[1], voda(X, Y), .3 + f * .4), r, { alfa: .5 * (1 - f * .6) }); }
      }
      for (let i = 0; i < 900 * W * Hz / 1e6 * (.3 + od); i++) {   // svislé zrcadlení oblohy
        const q = Math.pow(r(), 1.1), Y = yh + q * Hz, X = r() * W; if (cesta.vzdal(X, Y) > -12 * (.3 + q)) continue; const d = r.mezi(14, 70) * (.25 + q);
        tah(x, [X, Y - d, X + r.gauss() * 4, Y, X + r.gauss() * 7, Y + d], r.mezi(8, 26) * (.3 + q), michej(voda(X, Y), nebe(X, yh - (Y - yh) * 1.2), .55), r, { alfa: .1 + .12 * od, stetin: 14, rozptyl: .3 });
      }
      const n = 900 * od * W * Hz / 1e6 * KZ + 20;      // odlesky
      x.lineCap = 'round';
      for (let i = 0; i < n * 3; i++) {
        const q = Math.pow(r(), 1.2), Y = yh + q * Hz, X = r() * W, v = cesta.vzdal(X, Y); if (v > -2) continue; const p = .2 + .8 * q, d = r.mezi(3, 26) * p, sil = N2(X / 60, Y / 16); if (sil < .05) continue;
        x.globalAlpha = r.mezi(.2, .85) * od * 1.1; x.strokeStyle = css(r() < .55 ? svetlost(P.mlha, .3) : svetlost(nebe(X, yh - (Y - yh)), .3)); x.lineWidth = r.mezi(.6, 3) * p;
        x.beginPath(); x.moveTo(X - d, Y); x.quadraticCurveTo(X, Y + r.gauss() * 4 * p, X + d, Y + r.gauss() * 2 * p); x.stroke();
      }
      if (SV.druh !== 'zadne') for (let i = 0; i < 260; i++) { const q = r(), Y = yh + q * Hz, X = SV.x + r.gauss() * SV.r * (.6 + q * 1.4); if (cesta.vzdal(X, Y) > -3) continue; const d = r.mezi(5, 28) * (.3 + q); x.globalAlpha = r.mezi(.25, .8); x.strokeStyle = css(P.svetlo); x.lineWidth = r.mezi(1, 3.6) * (.4 + q); x.beginPath(); x.moveTo(X - d, Y); x.lineTo(X + d, Y); x.stroke(); }
      x.lineCap = 'butt';
    } else if (povrch === 'dlazba') {
      for (let q = .012; q < 1.02;) {     // řady kamenů podle perspektivy
        const Y = yh + q * Hz, p = L.persp(q), rad = 34 * p + 1.6;
        for (let X = r.mezi(-60, 0) * p; X < W + 40;) {
          const w = r.mezi(34, 74) * p + 2, cx = X + w / 2, cy = Y + r.gauss() * rad * .22; X += w * 1.04;
          if (cesta.vzdal(cx, cy) > -w * .22) continue;
          const c = svetlost(prechod(P.cesta, .35 + r() * .6), r.gauss() * .2), body = []; for (let j = 0; j < 9; j++) { const a = j / 9 * 6.283, R = r.mezi(.86, 1.02); body.push(cx + Math.cos(a) * w * .47 * R, cy + Math.sin(a) * rad * .44 * R); }
          x.globalAlpha = .55; x.fillStyle = css(P.kura[0]); oblak(body, 0, rad * .13); x.globalAlpha = .92; x.fillStyle = css(c); oblak(body, 0, 0);
          for (let j = 0; j < 3 + w / 9; j++) { const X2 = cx + r.gauss() * w * .4, Y2 = cy - rad * .1 + r.gauss() * rad * .35; x.globalAlpha = .5; x.strokeStyle = css(svetlost(c, (cy - Y2) / rad * .9 + r.gauss() * .2)); x.lineWidth = rad * .1; x.beginPath(); x.moveTo(X2 - w * .14, Y2); x.lineTo(X2 + w * .14, Y2 + r.gauss()); x.stroke(); }
        }
        q += rad / Hz * .92;
      }
    } else if (povrch === 'prkna' || povrch === 'schody') {
      // prkna a stupně jdou napříč cestou; úseky cesty se hledají po řádcích, takže sedí na jakýkoli tvar
      const pr = povrch === 'prkna', kam = svetlost(michej(prechod(P.cesta, .5), P.kura[3], .2), .02);
      for (let q = .015; q < 1.04;) {
        const p = L.persp(q), v = (pr ? 25 : 58) * p + (pr ? 1.4 : 2.4), Y = yh + q * Hz, Yv = Y + v * .5; let od0 = null; const useky = [];
        for (let X = -40; X <= W + 44; X += 4) { const u = X <= W + 40 && cesta.vzdal(X, Yv) < (pr ? 3 : 0) * p; if (u && od0 === null) od0 = X; if (!u && od0 !== null) { if (X - od0 > 7 * p + 3) useky.push([od0, X]); od0 = null; } }
        for (const [a0, b0] of useky) {
          const pre = pr ? r.mezi(2, 11) * p : r.mezi(0, 6) * p, a = a0 - pre, b = b0 + pre, sk = r.gauss() * (pr ? 2.2 : 1) * p, c = pr ? svetlost(prechod([P.kura[2], P.kura[3], P.kura[4], P.cesta[2]], r.mezi(.2, .9)), r.gauss() * .1) : svetlost(kam, r.gauss() * .08 + .06);
          const h = v * (pr ? .86 : .66); x.globalAlpha = .75; x.fillStyle = css(svetlost(pr ? P.kura[0] : kam, pr ? -.1 : -.5)); x.beginPath(); x.moveTo(a, Y + v * .3); x.lineTo(b, Y + v * .3 + sk); x.lineTo(b, Y + v * 1.14 + sk); x.lineTo(a, Y + v * 1.14); x.fill();
          x.globalAlpha = 1; x.fillStyle = css(c); x.beginPath(); x.moveTo(a, Y); x.lineTo(b, Y + sk); x.lineTo(b, Y + h + sk); x.lineTo(a, Y + h); x.fill();
          for (let j = 0; j < 3 + (b - a) * h / 260; j++) { const X = r.mezi(a, b), y = Y + r.mezi(.12, .88) * h + sk * (X - a) / (b - a), d = pr ? (b - a) * r.mezi(.08, .3) : r.mezi(6, 24) * p; x.globalAlpha = .5; x.strokeStyle = css(svetlost(c, r.gauss() * .22)); x.lineWidth = Math.max(.5, h * r.mezi(.05, .16)); x.beginPath(); x.moveTo(Math.max(a, X - d), y); x.lineTo(Math.min(b, X + d), y + r.gauss() * .6); x.stroke(); }
          x.globalAlpha = .55; x.strokeStyle = css(svetlost(c, .35)); x.lineWidth = Math.max(.5, 1.6 * p); x.beginPath(); x.moveTo(a, Y + .6); x.lineTo(b, Y + .6 + sk); x.stroke();
          if (pr) { x.fillStyle = css(P.kura[0]); x.globalAlpha = .7; for (const X of [a + 9 * p, b - 9 * p]) { x.beginPath(); x.arc(X, Y + h * .5, Math.max(.5, 2 * p), 0, 7); x.fill(); } }
          else for (let j = 1; j < (b - a) / (90 * p + 8); j++) { const X = a + j * (90 * p + 8) + r.gauss() * 12 * p; if (X > b - 6) break; x.globalAlpha = .5; x.strokeStyle = css(svetlost(kam, -.5)); x.lineWidth = Math.max(.5, 1.8 * p); x.beginPath(); x.moveTo(X, Y + 1); x.lineTo(X + r.gauss() * 2, Y + v); x.stroke(); }
        }
        q += v / Hz;
      }
    } else if (povrch === 'pisek') {
      for (let i = 0; i < 520 * W * Hz / 1e6 * KZ; i++) { const q = Math.pow(r(), 1.15), Y = yh + q * Hz, X = r() * W, p = L.persp(q), d = r.mezi(14, 60) * p + 3; if (cesta.vzdal(X, Y) > -d * .8) continue; const c = cestaBarva(X, Y); x.lineCap = 'round'; for (const [dy, ton] of [[0, -.2], [2.4 * p + .5, .22]]) { x.globalAlpha = .5; x.strokeStyle = css(svetlost(c, ton)); x.lineWidth = 2.4 * p + .4; x.beginPath(); x.moveTo(X - d, Y + dy); x.quadraticCurveTo(X - d * .3, Y + dy - 5 * p, X, Y + dy); x.quadraticCurveTo(X + d * .4, Y + dy + 4 * p, X + d, Y + dy); x.stroke(); } }
      for (let i = 0; i < 1300 * W * Hz / 1e6; i++) { const q = Math.pow(r(), 1.2), Y = yh + q * Hz, X = r() * W; if (cesta.vzdal(X, Y) > 0) continue; const p = L.persp(q); x.globalAlpha = .6; x.fillStyle = css(svetlost(prechod(P.cesta, r()), r.gauss() * .4)); x.beginPath(); x.ellipse(X, Y, r.mezi(.6, 2.6) * p + .4, r.mezi(.5, 1.8) * p + .3, 0, 0, 7); x.fill(); }
      x.lineCap = 'butt';
    } else if (povrch === 'koleje') {
      // štěrk, pražce napříč a dvě kolejnice, které se sbíhají k obzoru
      for (let i = 0; i < 5200 * W * Hz / 1e6 * KZ; i++) { const q = Math.pow(r(), 1.2), Y = yh + q * Hz, X = r() * W, p = L.persp(q); if (cesta.vzdal(X, Y) > 0) continue; x.globalAlpha = .75; x.fillStyle = css(svetlost(cestaBarva(X, Y), r.gauss() * .42)); x.beginPath(); x.ellipse(X, Y, r.mezi(1.4, 4.6) * p + .4, r.mezi(1, 3.2) * p + .3, r() * 3, 0, 7); x.fill(); }
      const pr = svetlost(michej(P.kura[1], P.kura[2], .55), .04); for (const t of cesta.trasy) {
        for (let q = .012; q < 1.06; q += .008 + .05 * q) { const p = L.persp(q), X = t.osa(q), Y = yh + q * Hz, w = t.pul(q) * .82, h = 15 * p + .8, sm = (t.osa(q + .02) - t.osa(q - .02)) / (.04 * Hz), sk = mez(-sm * .12, -.16, .16) * w; for (const [dy, c, hh] of [[h * .55, svetlost(P.kura[0], -.1), h], [0, svetlost(pr, r.gauss() * .16), h]]) { x.globalAlpha = 1; x.fillStyle = css(c); x.beginPath(); x.moveTo(X - w, Y - hh / 2 + dy - sk); x.lineTo(X + w, Y - hh / 2 + dy + sk); x.lineTo(X + w, Y + hh / 2 + dy + sk); x.lineTo(X - w, Y + hh / 2 + dy - sk); x.fill(); } tah(x, [X - w, Y - sk, X, Y, X + w, Y + sk], h * .8, svetlost(pr, .1), r, { alfa: .55, rozptyl: .35 }); }
        for (const z of [-.5, .5]) for (const [dx, dy, sir, c] of [[1.2, 2.5, 13, svetlost(P.kura[0], -.2)], [0, -3, 9.5, svetlost(michej(P.kura[2], [120, 112, 110], .6), -.1)], [0, -5.5, 3.6, svetlost(P.svetlo, .1)]]) for (let q = .004; q < 1.05; q += .012) { const p = L.persp(q), a = q + .013, bod = u => [t.osa(u) + z * 2 * t.pul(u) * .62 * .8 + dx * p, yh + u * Hz + dy * p], A = bod(q), B = bod(a); x.globalAlpha = 1; x.strokeStyle = css(c); x.lineWidth = Math.max(.5, sir * p); x.lineCap = 'round'; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); }
      } x.lineCap = 'butt';
    } else {
      // koleje a kamínky podél osy
      for (const t of cesta.trasy) for (const u of [-.56, -.46, -.38, .36, .45, .55]) {
        const b = []; for (let q = .01; q <= 1.02; q += .025) b.push(t.osa(q) + u * t.pul(q), yh + q * Hz);
        for (let i = 0; i + 9 < b.length; i += 4) { const p = L.persp(i / b.length); if (r() < .3) continue; tah(x, b.slice(i, i + 10), 24 * p * r.mezi(.5, 1.2) + 1.5, svetlost(prechod(P.cesta, .2), r.gauss() * .2), r, { alfa: povrch === 'trava' ? .3 : .17, rozptyl: .3 }); }
      }
      for (let i = 0; i < 1500 * W * Hz / 1e6; i++) { const q = Math.pow(r(), 1.2), Y = yh + q * Hz, X = r() * W, v = cesta.vzdal(X, Y); if (v > 0) continue; const p = L.persp(q); x.globalAlpha = .7; x.fillStyle = css(svetlost(prechod(P.cesta, r()), r.gauss() * .5)); x.beginPath(); x.ellipse(X, Y, r.mezi(1, 5) * p + .5, r.mezi(.8, 3) * p + .4, 0, 0, 7); x.fill(); }
    }
  }
  function oblak(b, dx, dy) { x.beginPath(); const n = b.length / 2; for (let i = 0; i < n; i++) { const a = i * 2, c = ((i + 1) % n) * 2; const mx = (b[a] + b[c]) / 2 + dx, my = (b[a + 1] + b[c + 1]) / 2 + dy; i ? x.quadraticCurveTo(b[a] + dx, b[a + 1] + dy, mx, my) : x.moveTo(mx, my); } x.quadraticCurveTo(b[0] + dx, b[1] + dy, (b[0] + b[2]) / 2 + dx, (b[1] + b[3]) / 2 + dy); x.fill(); }

  const zivot = s.zvirata.length || s.podrost.length || s.krajina.vyhled.length ? L.zivot({ x, s, k, P, W, H, yh, cesta, povrch, sp, SV, Q, tah, trs: (...a) => trs(...a), zem, nebe, det, mista, umisti, kolik, zaklad, klicVeci, UM, veciVen }) : null;
  if (zivot) zivot.vyhled();
  dalsi.vyhled(); prvky.vyhled();

  // ── vzdálený les ──
  {
    const r = nahoda(L.seedCasti(s, 'stromy') + '|dalka'), n = Math.round(s.stromy.dalka / 100 * 26 * W / 1000);
    const st = [];
    for (let i = 0; i < n; i++) st.push({ x: 0, d: 0, px: r.mezi(-20, W + 20), py: yh + r.mezi(2, 16), m: r.mezi(.2, .62), typ: r.vyber(s.stromy.druhy), seed: L.seedCasti(s, 'stromy') + '/d' + i, naklon: r.gauss() * 8, jemnost: .5 });
    st.sort((a, b) => a.m - b.m);
    for (const t of st) { if (cesta.trasy.some(c => Math.abs(t.px - c.osa(.02)) < 16)) t.px += 34; if (SV.druh !== 'zadne' && Math.abs(t.px - SV.x) < 130) { if (t.m > .3) t.m *= .55; t.px += (t.px < SV.x ? -1 : 1) * 60; } for (const [X, w] of prvky.okna) if (Math.abs(t.px - X) < w + 90 * t.m) { t.px = X + (t.px < X ? -1 : 1) * (w + 90 * t.m + 20 * t.m); t.m = Math.min(t.m, .4); } yield* strom(t, mez(.86 - t.m * .75, .4, .78)); }
    const mimo = X => SV.druh !== 'zadne' && Math.abs(X - SV.x) < SV.r * 4 ? X + (X < SV.x ? -4 : 4) * SV.r : X;
    stuhy('b', Math.round(nStuh * .35), .75);
    const rm = nahoda(sp + '|mlha-dal'), nm = Math.round((3 + 9 * W / 1000) * ml);
    for (let i = 0; i < nm; i++) mlha(rm() * W, yh * rm.mezi(.84, 1.03), rm.mezi(90, 240), rm.mezi(40, 120), (.45 + .6 * rm()) * ml, rm);
    for (let i = 0; i < Math.round(5 * ml * W / 1000); i++) mlha(mimo(rm() * W), yh * rm.mezi(.05, .6), rm.mezi(70, 160), rm.mezi(70, 160), (.7 + .6 * rm()) * ml, rm);
  }
  yield { faze: 'dalka', podil: .32, snimek: true };
  { let i = 0; for (const u of povrchZeme()) { i++; yield { faze: 'zem', podil: Math.min(.45, .32 + i * .004) }; } }
  yield* zrcadlo();
  brehy(nahoda(sc + '|breh'), H - yh);
  detailCesty();
  yield { faze: 'zem', podil: .46, snimek: true };

  // ── vše, co stojí na zemi, od obzoru dopředu ──
  const veci = [];
  const travaS = s.krajina.trava / 100, travnik = s.krajina.travnik === 'puvodni' ? null : L.travnik({ x, s, P, W, H, yh, cesta, povrch, sp, SV, Q, zem, nebe, det, ml });
  if (travnik) travnik.drn();
  function trs(X, Y, vys, r, hust) {
    if (travnik) return travnik.trs(X, Y, vys, r, hust);
    const n = Math.round((5 + 8 * r()) * hust), p = mez(Q(Y), 0, 1);
    for (let i = 0; i < n; i++) {
      const h = vys * r.mezi(.35, 1.2), oh = r.gauss() * h * .55, x0 = X + r.gauss() * vys * .4, y0 = Y + r.gauss() * 3, ton = mez(Math.pow(r(), 1.5) * .85 + N1(X / 110, Y / 60) * .4 + .05, 0, 1), c = michej(svetlost(prechod(P.trava, ton), r.gauss() * .16), nebe(x0, yh * .95), .22 * (1 - p) * (.4 + ml));
      const w = mez(vys * .02, .45, 2.2) * r.mezi(.5, 1.3), kx = x0 + oh, ky = y0 - h, mx = x0 + oh * .15, my = y0 - h * .6;
      x.globalAlpha = r.mezi(.55, .95); x.fillStyle = css(c);
      x.beginPath(); x.moveTo(x0 - w * .4, y0); x.quadraticCurveTo(mx - w * 1.1, my, kx, ky); x.quadraticCurveTo(mx + w * 1.1, my, x0 + w * .4, y0); x.fill();
    }
    for (let i = 0; i < 2; i++) { const a = X + r.gauss() * vys * .4, b = Y + r.mezi(-3, 5), d = vys * r.mezi(.2, .45); tah(x, [a - d, b, a, b - vys * .07 * r(), a + d, b], vys * .13, cesta.vzdal(a, b) < 0 ? cestaBarva(a, b) : zem(a, b), r, { alfa: .6, stetin: 4 }); }
  }
  if (travnik) veci.push(...travnik.veci());
  else if (travaS > 0) {
    const r = nahoda(sp + '|trava'), n = Math.round(2300 * travaS * W / 1000 * Math.max(.5, det));
    for (let i = 0; i < n; i++) {
      const q = i % 3 ? Math.pow(r(), 2.3) * .62 : Math.pow(r(), .9), Y = yh + 3 + q * (H - yh), X = r.mezi(-20, W + 20), v = cesta.vzdal(X, Y), okraj = Math.exp(-Math.max(0, v) / 60);
      const mok = v < 0 && povrch === 'voda' && r() < .035 && q > .25;
      if ((v < 5 && !mok) || (q > .3 && okraj < .3 && N3(X / 100, Y / 50) < -.1 && r() < .7)) continue;
      const vys = (44 + 46 * q) * r.mezi(.4, 1.45) * (.55 + .8 * travaS) * (mok ? .8 : 1), se = r();
      veci.push([Y, () => trs(X, Y, vys, nahoda(sp + '|trs' + i), mok ? .5 : 1), se, X]);
    }
  }
  for (const t of k.stromy) {
    veci.push([t.py, () => strom(t), 0]);
    veci.push([t.py + 1, () => pata(t), 0]);
    const r = nahoda('mlha|' + t.seed), w = 90 * t.m; stin(t, r);
    if (ml > .05) for (let i = 0; i < 2; i++) { const X = t.px + r.gauss() * w * 1.6, Y = t.py - r.mezi(-6, 34) * t.m; veci.push([t.py + 2 + i, () => mlha(X, Y, r.mezi(.9, 1.9) * w, r.mezi(.6, 1.1) * w, r.mezi(.6, 1.3) * ml, r), 0]); }
  }
  function pata(t) {
    const r = nahoda('pata|' + t.seed), w = 62 * t.m * L.TVARY[t.typ].w * (.5 + s.stromy.velikost / 100);
    for (let i = 0; i < 46; i++) {
      const u = r.mezi(-1.35, 1.35), X = t.px + u * w, h = r.mezi(2, 22) * t.m, Y = t.py + 12 * t.m, c = svetlost(zem(X, t.py + 10), -.25 + r.gauss() * .2);
      tah(x, [X, Y + r.mezi(0, 16) * t.m, X + r.gauss() * 4, Y - h * .5, X + r.gauss() * 9 * t.m, Y - h], r.mezi(5, 15) * t.m, c, r, { alfa: .75, rozptyl: .25 });
    }
    if (travaS) for (let i = 0; i < 9; i++) trs(t.px + r.mezi(-1.3, 1.3) * w, t.py + r.mezi(4, 14) * t.m, (30 + 60 * travaS) * t.m * r.mezi(.6, 1.2), r, 1.1);
  }
  function stin(t, r) {     // stín na zemi od světla
    const w = 46 * t.m * L.TVARY[t.typ].w, sm = -SV.L, del = 300 * t.m;
    veci.push([yh + 1 + .01 * t.d, () => {
      for (let j = 0; j < 9; j++) { const b = [], od = r.gauss() * w * .9, kr = r.mezi(.4, 1.1); for (let i = 0; i <= 8; i++) { const f = i / 8; b.push(t.px + od + sm * del * f * kr + Math.sin(f * 5 + j) * 14 * f, Math.min(H + 20, t.py + Math.min(H - t.py, 210 * t.m) * .9 * f)); } if (cesta.vzdal(b[8], b[9]) < 0 && povrch === 'voda' && s.cesta.odlesky > 30) continue; tah(x, b, w * r.mezi(.7, 1.4), michej(P.kura[0], P.zeme[P.zeme.length - 1], .45), r, { alfa: .07, zuz: .5, stetin: 12 }); }
    }, 0]);
  }
  for (const [y, f] of doplnky()) veci.push([y, f, 0]);
  veci.push(...prvky.doplnky(), ...dalsi.doplnky());
  if (travnik) for (let i = veci.length - 1; i >= 0; i--) { const v = veci[i]; if (v[4] && mista.some(e => { const o = e.skut || e; return Math.abs(v[3] - o[0]) < o[2] * .95 + v[4] * .12 && v[0] > o[1] - 6 && v[0] - v[4] < o[1] - o[3] * .1; })) veci.splice(i, 1); }      // tráva před doplňkem jen tak vysoká, aby ho nezakryla
  if (zivot) {
    const z = zivot.veci(), V = zivot.volno; if (V.length) for (let i = veci.length - 1; i >= 0; i--) { const v = veci[i]; if (v[3] !== undefined && V.some(o => Math.abs(v[3] - o[0]) < o[2] && v[0] > o[1] - 6 && v[0] < o[1] + o[3])) veci.splice(i, 1); }
    veci.push(...z);
  }
  if (s.podrost.length) veci.push(...dalsi.podrost());
  veci.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  for (let i = 0; i < veci.length; i++) {
    const g = veci[i][1](); if (g && g.next) { for (const u of g) yield { faze: 'stromy', podil: .46 + .42 * i / veci.length, snimek: u.snimek }; yield { faze: 'stromy', podil: .46 + .42 * i / veci.length, snimek: true }; }
    else if (i % 120 === 119) yield { faze: 'stromy', podil: .46 + .42 * i / veci.length, snimek: film };
  }

  // ── spadané listí, popředí ──
  if (s.krajina.spad) {
    const r = nahoda(sp + '|spad'), n = Math.round(900 * s.krajina.spad / 100 * W * (H - yh) / 1e6 * 2.4), sak = L.kvete(s) && s.stromy.druhy.includes('sakura') && s.stromy.druhy.length === 1, B = sak ? [P.zaves[1], P.mlha, P.zaves[0]] : P.listi;
    for (let i = 0; i < n; i++) { const q = Math.pow(r(), 1.1), X = r() * W, Y = yh + 6 + q * (H - yh), p = .2 + .8 * q, d = r.mezi(2.5, 6.5) * p; if (N2(X / 90, Y / 40) + r.gauss() * .5 < -.15) continue; listek(X, Y, d, r() * 6.28, .6, svetlost(prechod(B, r()), r.gauss() * .25), r); }
    for (let i = 0; i < n * .06; i++) listek(r() * W, r() * yh, r.mezi(2.5, 6), r() * 6.28, r.mezi(.35, .9), svetlost(prechod(B, r()), r.gauss() * .2), r);
  }
  function listek(X, Y, d, a, zp, c, r) { x.globalAlpha = r.mezi(.65, .98); x.fillStyle = css(c); x.beginPath(); x.ellipse(X, Y, d, d * .45 * zp + .3, a * .5, 0, 7); x.fill(); }
  {
    const r = nahoda(sp + '|popredi');
    for (let i = 0; i < Math.round(3 * ml * W / 1000); i++) mlha(r() * W, r.mezi(SV.druh === 'zadne' ? yh * .1 : yh * .7, H * .95), r.mezi(60, 140), r.mezi(60, 130), ml * r.mezi(.4, 1.2), r);
    if (travnik) travnik.popredi();
    else if (travaS > .15) for (let i = 0; i < 16 * travaS * W / 1000; i++) {    // dlouhá světlá stébla v popředí
      const X = r() * W, Y = r.mezi(lerp(yh, H, .45), H * 1.02), h = r.mezi(70, 190) * (.5 + travaS * .6), oh = r.gauss() * h * .5; if (cesta.vzdal(X, Y) < 0 && povrch !== 'voda') continue;
      x.globalAlpha = r.mezi(.35, .8); x.strokeStyle = css(svetlost(P.trava[2 + (r() < .5)], r.mezi(-.2, .35))); x.lineWidth = r.mezi(.8, 2.2); x.beginPath(); x.moveTo(X, Y); x.bezierCurveTo(X, Y - h * .5, X + oh * .2, Y - h, X + oh, Y - h * r.mezi(.8, 1.05)); x.stroke();
    }
    for (let i = 0; i < 70 * W / 1000; i++) { x.globalAlpha = r.mezi(.2, .7); x.fillStyle = css(r() < .6 ? P.mlha : prechod(P.nebe, r())); x.beginPath(); x.arc(r() * W, r() * H, r.mezi(.5, 1.9), 0, 7); x.fill(); }   // odstříknutá barva
  }
  yield { faze: 'dokonceni', podil: .9, snimek: true };

  // ── ovzduší: paprsky, světlušky, sníh, déšť ──
  function ovzdusi(cast) {
    const O = s.krajina.ovzdusi.filter(q => (q === 'paprsky') === (cast === 'svetlo')), r = nahoda(sp + '|ovzdusi'), plo2 = W * H / 1.5e6; x.lineCap = 'round';
    if (O.includes('paprsky')) {
      const sv = SV.druh !== 'zadne', zx = sv ? SV.x : W * (SV.L > 0 ? r.mezi(.72, .95) : r.mezi(.05, .28)), zy = sv ? SV.y : -H * .12, c = P.svetlo.map(Math.round).join(','), cil = zx < W / 2 ? .5 : 2.64, D = H * .95; x.globalCompositeOperation = 'screen';
      for (let i = 0; i < 13; i++) {
        const a = sv ? r.mezi(.35, 2.8) : cil + r.gauss() * .45 + (zx < W / 2 ? .42 : .02), s0 = r.mezi(.012, .05), g = x.createLinearGradient(zx, zy, zx + Math.cos(a) * D, zy + Math.sin(a) * D), al = r.mezi(.1, .3); g.addColorStop(0, `rgba(${c},${sv ? 0 : al})`); g.addColorStop(.16, `rgba(${c},${al})`); g.addColorStop(1, `rgba(${c},0)`);
        for (const u of [1, .55]) { x.globalAlpha = .75; x.fillStyle = g; x.beginPath(); x.moveTo(zx, zy); x.lineTo(zx + Math.cos(a - s0 * u) * D, zy + Math.sin(a - s0 * u) * D); x.lineTo(zx + Math.cos(a + s0 * u) * D, zy + Math.sin(a + s0 * u) * D); x.fill(); }
      }
      x.globalCompositeOperation = 'source-over';
    }
    if (O.includes('svetlusky')) for (let i = 0; i < 70 * plo2; i++) {
      const X = r() * W, Y = yh + (H - yh) * (r.gauss() * .5 + .12), R = r.mezi(7, 24), g = x.createRadialGradient(X, Y, 0, X, Y, R); g.addColorStop(0, 'rgba(255,246,170,.95)'); g.addColorStop(.18, 'rgba(255,226,110,.6)'); g.addColorStop(1, 'rgba(255,205,80,0)'); x.globalAlpha = r.mezi(.55, 1); x.fillStyle = g; x.fillRect(X - R, Y - R, 2 * R, 2 * R);
    }
    if (O.includes('okvetni')) { const B = [svetlost(P.mlha, .25), michej([246, 176, 200], P.zaves[0], .25), [250, 214, 226]]; for (let i = 0; i < 230 * plo2; i++) { const q = Math.pow(r(), 1.6), d = 3.2 + 8.5 * q; x.globalAlpha = r.mezi(.6, .96); x.fillStyle = css(svetlost(r.vyber(B), noc ? -.25 : r.gauss() * .08)); x.save(); x.translate(r() * W, r() * H); x.rotate(r() * 6.283); x.scale(1, r.mezi(.35, .9)); x.beginPath(); x.moveTo(-d, 0); x.quadraticCurveTo(-d * .2, -d * .85, d * .75, -d * .3); x.lineTo(d * .5, 0); x.lineTo(d * .75, d * .3); x.quadraticCurveTo(-d * .2, d * .85, -d, 0); x.fill(); x.restore(); } }
    if (O.includes('snezeni')) for (let i = 0; i < 1300 * plo2; i++) { const q = Math.pow(r(), 2.2), R = 1.3 + 5.4 * q; x.globalAlpha = r.mezi(.5, .95); x.fillStyle = css(svetlost(P.mlha, .7)); x.beginPath(); x.ellipse(r() * W, r() * H, R * 1.1, R, r() * 3, 0, 7); x.fill(); }
    if (O.includes('dest')) { x.strokeStyle = css(svetlost(P.mlha, .4)); for (let i = 0; i < 1100 * plo2; i++) { const q = r(), d = 24 + 74 * q, X = r.mezi(-20, W + 60), Y = r() * H; x.globalAlpha = .1 + .32 * q; x.lineWidth = .7 + 1.4 * q; x.beginPath(); x.moveTo(X, Y); x.lineTo(X - d * .16, Y + d); x.stroke(); }
      for (let i = 0; i < 260 * plo2; i++) { const X = r() * W, Y = r.mezi(yh, H), q = Q(Y); if (povrch !== 'voda' || cesta.vzdal(X, Y) > -4) continue; x.globalAlpha = .5; x.lineWidth = 1.2; x.beginPath(); x.ellipse(X, Y, 16 * (.3 + q), 5 * (.3 + q), 0, 0, 7); x.stroke(); } }
    x.lineCap = 'butt'; x.globalAlpha = 1;
  }

  // ── gradace a světlo ──
  function gradace() {
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = s.barvy.kontrast / 100 * .75; x.globalCompositeOperation = 'soft-light'; if (s.barvy.kontrast) x.drawImage(plocha, 0, 0);
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.setTransform(sx, 0, 0, sx, 0, 0);
  }

  // ── doplňky ──
  function doplnky() {
    const out = [], r = nahoda(sp + '|doplnky'), D = new Set(s.doplnky), Hz = H - yh, ux = cesta.uzel[0], uq = cesta.uzel[1], T = cesta.trasy[0];
    const osa = q => T ? T.osa(q) : cesta.tun ? cesta.tun.x : W * .5, pul = q => T ? T.pul(q) : cesta.tun ? cesta.tun.rx : 60;
    const cara = (b, w, c, a = 1) => { x.globalAlpha = a; x.strokeStyle = css(c); x.lineWidth = w; x.beginPath(); x.moveTo(b[0], b[1]); for (let i = 2; i < b.length; i += 2) x.lineTo(b[i], b[i + 1]); x.stroke(); };
    const prkno = (b, w, r2) => { cara(b, w, P.kura[0]); tah(x, zjemni(b), w * .86, michej(P.kura[2], P.kura[3], .4), r2, { alfa: .9, rozptyl: .4, stetin: Math.max(3, w / 1.6) }); };
    const zjemni = b => { const o = []; for (let i = 0; i + 3 < b.length; i += 2) for (let j = 0; j < 4; j++) o.push(lerp(b[i], b[i + 2], j / 4), lerp(b[i + 1], b[i + 3], j / 4)); o.push(b[b.length - 2], b[b.length - 1]); return o; };
    const stoj = (q, z, od) => { const X = osa(q) + z * (pul(q) + od); return [X, yh + q * Hz]; };
    const zar = (X, Y, R, c, a) => { const g = x.createRadialGradient(X, Y, 0, X, Y, R); const h = c.map(Math.round).join(','); g.addColorStop(0, `rgba(${h},${a})`); g.addColorStop(.35, `rgba(${h},${a * .35})`); g.addColorStop(1, `rgba(${h},0)`); x.globalAlpha = 1; x.fillStyle = g; x.fillRect(X - R, Y - R, 2 * R, 2 * R); };
    if (D.has('rozcestnik')) {
      const vic = cesta.vetvi > 1, q = vic ? uq * .8 : uq; const volno = X => Math.min(200, ...k.stromy.filter(t => t.py > yh + q * Hz - 20).map(t => Math.abs(t.px - X))), strany = [-1, 1].map(z => osa(q) + z * (pul(q) + 40)).filter(a => a > 60 && a < W - 60).sort((a, b) => volno(b) - volno(a));
      let X = vic ? (cesta.trasy[0].osa(q) + cesta.trasy[1].osa(q)) / 2 : strany[0] ?? W / 2, Y = yh + q * Hz;
      if (vic && cesta.vzdal(X, Y) < 12) { Y = yh + q * Hz; X = osa(q) - pul(q) - 40; if (X < 40) X = cesta.trasy[cesta.vetvi - 1].osa(q) + pul(q) + 40; }
      let m = .75 + .7 * q; const r2 = nahoda(sp + '|roz'); X = mez(X, 60, W - 60); mista.push([X, Y + 5, 90 * m, 175 * m]); const g = umisti('rozcestnik', { X, Y, m }, { vys: 175, zaznam: mista[mista.length - 1] }); if (g) ({ X, Y, m } = g);
      if (g) out.push([Y + 5, () => {
        prkno([X, Y + 4, X + 3 * m, Y - 172 * m], 13 * m, r2);
        const sm = vic ? cesta.trasy.map(t => Math.sign(t.osa(0) - X) || 1) : [-1, 1];
        sm.forEach((z, i) => { const y = Y - (150 - i * 34) * m, d = 78 * m, h = 11 * m, sk = r2.gauss() * 7 * m, b = [X - z * 20 * m, y - h, X + z * d, y - h + sk, X + z * (d + 17 * m), y + sk, X + z * d, y + h + sk, X - z * 20 * m, y + h];
          x.globalAlpha = 1; x.fillStyle = css(P.kura[1]); x.beginPath(); for (let j = 0; j < 10; j += 2) j ? x.lineTo(b[j], b[j + 1]) : x.moveTo(b[0], b[1]); x.closePath(); x.fill();
          tah(x, zjemni([X - z * 18 * m, y, X + z * d, y + sk]), h * 1.6, svetlost(P.kura[4], -.05), r2, { alfa: .85, rozptyl: .35, stetin: 9 }); x.globalAlpha = .8; x.strokeStyle = css(P.kura[0]); x.lineWidth = 1.6 * m; x.stroke();
          for (let j = 0; j < 5; j++) cara([X + z * (6 + j * 13) * m, y - 3 * m + sk * j / 6, X + z * (13 + j * 13) * m, y + r2.gauss() * 3 * m + sk * j / 6], 2.4 * m, P.kura[0], .7); });
        trs(X, Y + 7, 40 * m, r2, 2);
      }]);
    }
    if (D.has('lavka')) {
      let q = mez(uq + .16, .3, .75), Y = yh + q * Hz, X = osa(q), w = pul(q) + 46, m = .5 + .7 * q; const e = [X, Y + 16 * m, w, 95 * m]; mista.push(e); const g = umisti('lavka', { X, Y, m }, { vys: 80, zaznam: e }); if (g) { ({ X, Y, m } = g); if (g.rucne) w = (pul((Y - yh) / Hz) + 46) * (UM.lavka.v || 1); } const r2 = nahoda(sp + '|lav'), ob = t => Y - 34 * m * Math.sin(Math.PI * t) - 8 * m;
      if (g) out.push([Y + 16 * m, () => {
        for (const [dy, z] of [[-20 * m, 0], [16 * m, 1]]) {
          if (z) for (let i = 0; i <= 22; i++) { const t = i / 22, a = X - w + 2 * w * t; prkno([a, ob(t) - 20 * m, a + r2.gauss() * 2, ob(t) + 16 * m], 2 * w / 22 * .93, r2); }
          const b = [], c = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = X - w + 2 * w * t; b.push(a, ob(t) + dy); c.push(a, ob(t) + dy - 46 * m); }
          for (let i = 0; i <= 4; i++) { const t = i / 4, a = X - w + 2 * w * t; prkno([a, ob(t) + dy + 8 * m, a, ob(t) + dy - 54 * m], 7 * m, r2); }
          prkno(b, 8 * m, r2); prkno(c, 6 * m, r2);
        }
      }]);
    }
    if (D.has('kameny')) for (const i of kolik('kameny', 9)) {
      let X, Y, R; if (i < 9) { const q = Math.pow(r(), 1.2) * .85 + .06, z = r.pul(); [X, Y] = T || cesta.tun ? stoj(q, z, r.mezi(4, 70) * q) : [r() * W, yh + q * Hz]; R = r.mezi(16, 46) * (.3 + q); mista.push([X, Y, R, R]); } else { X = W / 2; Y = yh + .4 * Hz; R = 24; } const r2 = nahoda(sp + '|kam' + i), g = umisti(klicVeci('kameny', i), { X, Y, m: R }, { vys: 1, sir: 1, vic: true, zaznam: i < 9 ? mista[mista.length - 1] : null }); if (!g) continue; X = g.X; Y = g.Y; R = g.m;
      out.push([Y, () => { const b = []; for (let j = 0; j < 9; j++) { const a = j / 9 * 6.283; b.push(X + Math.cos(a) * R * r2.mezi(.85, 1.1), Y - R * .3 + Math.sin(a) * R * (Math.sin(a) > 0 ? .32 : .72) * r2.mezi(.85, 1.1)); } const c = michej(P.kura[2], P.cesta[2], .35), sd = svetlost(michej(c, P.nebe[0], .3), -.35); x.globalAlpha = 1; x.fillStyle = css(sd); oblak(b, 0, 0);
        x.save(); x.clip(); for (let j = 0; j < 26; j++) { const a = X + r2.gauss() * R, f = r2(), y = Y - R + f * R * 1.15; tah(x, [a - R * .3, y + R * .08, a, y, a + R * .3, y + R * .09], R * .16, svetlost(michej(c, P.nebe[0], .3), .4 - f * .8 + SV.L * (a - X) / R * .2), r2, { alfa: .6 }); } x.restore(); trs(X, Y + 4, R * .8, r2, 1); }]);
    }
    if (D.has('lucerny')) for (const i of kolik('lucerny', 4)) {
      const q = [.62, .36, .2, .1][i] ?? .4, r2 = nahoda(sp + '|luc' + i), c = [255, 214, 130]; let [X, Y] = stoj(q, i % 2 ? -1 : 1, 24 * (.4 + q)), m = .22 + 1.05 * q, z = i % 2 ? 1 : -1; if (i < 4) mista.push([X + z * 15 * m, Y, 45 * m, 205 * m]); const g = umisti(klicVeci('lucerny', i), { X, Y, m, z }, { vys: 200, sir: 45, zrc: true, vic: true, zaznam: i < 4 ? mista[mista.length - 1] : null }); if (!g) continue; ({ X, Y, m, z } = g);
      out.push([Y, () => { const v = Y - 190 * m; prkno([X, Y, X, v, X + z * 7 * m, v - 12 * m, X + z * 30 * m, v - 14 * m], 6 * m, r2); const lx = X + z * 30 * m, ly = v + 8 * m; zar(lx, ly, 150 * m, c, .75); x.globalAlpha = 1; x.fillStyle = css(P.kura[0]); x.fillRect(lx - 9 * m, ly - 18 * m, 18 * m, 5 * m); x.fillRect(lx - 9 * m, ly + 13 * m, 18 * m, 4 * m); x.fillStyle = 'rgb(255,240,190)'; x.fillRect(lx - 7 * m, ly - 13 * m, 14 * m, 26 * m); cara([lx - 7 * m, ly - 13 * m, lx - 7 * m, ly + 13 * m], 1.6 * m, P.kura[0]); cara([lx + 7 * m, ly - 13 * m, lx + 7 * m, ly + 13 * m], 1.6 * m, P.kura[0]); zar(X, Y, 70 * m, c, .3); trs(X, Y + 3, 34 * m, r2, 1); }]);
    }
    if (D.has('chaloupka')) {
      const q = .05; let X = k.volno([-1, 1, -1, 1, -1, 1].map(z => mez(osa(q) + z * r.mezi(105, 300), 90, W - 90)), 0); let z = X > osa(q) ? 1 : -1, Y = yh + q * Hz + 4, m = .82; const r2 = nahoda(sp + '|cha'); mista.push([X, Y, 76 * m, 120 * m]); const g = umisti('chaloupka', { X, Y, m, z }, { vys: 110, zaznam: mista[mista.length - 1] }); if (g) ({ X, Y, m, z } = g);
      if (g) out.push([Y, () => {
        const w = 62 * m, h = 46 * m, ob = c => michej(c, nebe(X, yh * .95), .18), ste = ob(svetlost(P.kura[3], .12)), str = ob(svetlost(P.kura[1], .05)), zima = s.barvy.paleta === 'zima';
        x.globalAlpha = 1; x.fillStyle = css(ste); x.fillRect(X - w, Y - h, 2 * w, h); for (let i = 0; i < 26; i++) { const y = Y - h * r2(); tah(x, [X - w * r2(), y, X, y, X + w * r2(), y], 5 * m, ste, r2, { alfa: .6, rozptyl: .35 }); }
        prkno([X + w * .5, Y - h - 20 * m, X + w * .5, Y - h - 62 * m], 14 * m, r2);
        x.globalAlpha = 1; x.fillStyle = css(zima ? P.mlha : str); x.beginPath(); x.moveTo(X - w * 1.2, Y - h + 5 * m); x.lineTo(X - w * .72, Y - h - 46 * m); x.lineTo(X + w * .72, Y - h - 46 * m); x.lineTo(X + w * 1.2, Y - h + 5 * m); x.fill();
        for (let i = 0; i < 40; i++) { const f = r2(), a = X + r2.gauss() * w * .8; tah(x, [a, Y - h - 44 * m + f * 20 * m, a + (a - X) * .12, Y - h - 34 * m + f * 26 * m, a + (a - X) * .25, Y - h - 22 * m + f * 26 * m], 5 * m, zima ? michej(P.mlha, P.nebe[0], r2() * .3) : str, r2, { alfa: .6, rozptyl: .3 }); }
        for (const a of [-.55, .2]) { zar(X + a * w + 9 * m, Y - h * .58, 60 * m, [255, 205, 110], .55); x.fillStyle = 'rgb(255,226,150)'; x.fillRect(X + a * w, Y - h * .8, 18 * m, 19 * m); cara([X + a * w + 9 * m, Y - h * .8, X + a * w + 9 * m, Y - h * .8 + 19 * m], 1.8 * m, P.kura[1]); cara([X + a * w, Y - h * .58, X + a * w + 18 * m, Y - h * .58], 1.8 * m, P.kura[1]); }
        x.globalAlpha = 1; x.fillStyle = css(P.kura[1]); x.fillRect(X + w * .62, Y - h * .78, 17 * m, h * .78);
        for (let i = 0; i < 7; i++) mlha(X + w * .5 + i * 9 * z + Math.sin(i) * 5, Y - h - 72 * m - i * 17, 13 + i * 6, 13 + i * 5, .5 - i * .05, r2);
        trs(X - w * .9, Y + 5, 30 * m / .82, r2, 1.5); trs(X + w, Y + 5, 26 * m / .82, r2, 1.5);
      }]);
    }
    if (D.has('poutnik')) {
      const q = mez(cesta.vetvi > 1 ? uq + .1 : .24, .1, .7), r2 = nahoda(sp + '|pou'), pl = P.zaves[0], tm = P.kura[0]; let Y = yh + q * Hz, X = povrch === 'voda' && (T || cesta.tun) ? osa(q) + (pul(q) + 26) * (osa(q) < W / 2 ? 1 : -1) : osa(q), m = .42 + .95 * q; mista.push([X, Y, 34 * m, 115 * m]); const g = umisti('poutnik', { X, Y, m }, { vys: 115, zaznam: mista[mista.length - 1] }); if (g) ({ X, Y, m } = g);
      if (g) out.push([Y, () => {
        tah(x, [X, Y, X - SV.L * 40 * m, Y + 9 * m, X - SV.L * 86 * m, Y + 17 * m], 22 * m, tm, r2, { alfa: .22 });
        cara([X - 6 * m, Y, X - 5 * m, Y - 30 * m], 8 * m, tm); cara([X + 8 * m, Y - 3 * m, X + 5 * m, Y - 30 * m], 8 * m, tm);
        x.globalAlpha = 1; x.fillStyle = css(svetlost(pl, -.45)); x.beginPath(); x.moveTo(X - 21 * m, Y - 17 * m); x.quadraticCurveTo(X - 20 * m, Y - 72 * m, X - 6 * m, Y - 92 * m); x.quadraticCurveTo(X + 1 * m, Y - 108 * m, X + 9 * m, Y - 91 * m); x.quadraticCurveTo(X + 22 * m, Y - 68 * m, X + 23 * m, Y - 15 * m); x.quadraticCurveTo(X, Y - 8 * m, X - 21 * m, Y - 17 * m); x.fill();
        x.save(); x.clip(); for (let i = 0; i < 24; i++) { const u = r2.mezi(-1, 1); tah(x, [X + u * 5 * m, Y - 98 * m, X + u * 14 * m, Y - 60 * m, X + u * 23 * m, Y - 12 * m], 4.5 * m, svetlost(pl, u * SV.L * .3 - .12), r2, { alfa: .6, rozptyl: .3 }); } x.restore();
        x.globalAlpha = 1; x.fillStyle = css(svetlost(pl, -.62)); x.beginPath(); x.ellipse(X + 1.5 * m, Y - 92 * m, 9 * m, 11 * m, 0, 0, 7); x.fill(); cara([X + 31 * m, Y + 1, X + 24 * m, Y - 112 * m], 3.4 * m, P.kura[2]);
      }]);
    }
    if (D.has('houby')) for (const i of kolik('houby', 7)) {
      const t = k.stromy.length ? k.stromy[i % k.stromy.length] : { px: r() * W, py: yh + Hz * .4, m: .8 }, rn = i < 7 ? r : nahoda(sp + '|hounav' + i), r2 = nahoda(sp + '|hou' + i); let X = t.px + rn.pul() * rn.mezi(50, 110) * t.m, Y = t.py + rn.mezi(12, 40) * t.m, m = t.m * rn.mezi(.65, 1.15); const kl = klicVeci('houby', i); if (cesta.vzdal(X, Y) < 4 && !UM[kl]) continue; const g = umisti(kl, { X, Y, m }, { vys: 45, vic: true }); if (!g) continue; ({ X, Y, m } = g);
      out.push([Y + 40, () => { for (let j = 0; j < 3; j++) { const a = X + (j - 1) * 21 * m, q = m * [.7, 1, .55][j], c = r2.vyber([[196, 48, 38], P.listi[1], [176, 98, 48]]), b = Y + r2.gauss() * 5; x.globalAlpha = 1; x.fillStyle = css(svetlost(P.mlha, -.1)); x.beginPath(); x.moveTo(a - 5 * q, b); x.lineTo(a - 3.5 * q, b - 23 * q); x.lineTo(a + 3.5 * q, b - 23 * q); x.lineTo(a + 6 * q, b); x.fill(); x.fillStyle = css(c); x.beginPath(); x.ellipse(a, b - 22 * q, 17 * q, 15 * q, 0, Math.PI, 0); x.quadraticCurveTo(a, b - 16 * q, a - 17 * q, b - 22 * q); x.fill(); cara([a - 9 * q, b - 30 * q, a - 1 * q, b - 34 * q], 3 * q, svetlost(c, .4), .7); x.fillStyle = css(P.mlha); for (const [u, v] of [[-7, 28], [2, 32], [9, 26]]) { x.beginPath(); x.ellipse(a + u * q, b - v * q, 2.3 * q, 1.7 * q, 0, 0, 7); x.fill(); } } trs(X, Y + 5, 20 * m, r2, .8); }]);
    }
    if (D.has('ptaci')) { const r2 = nahoda(sp + '|pta'), ptX = r2.mezi(.3, .7) * W, ptY = yh * r2.mezi(.16, .36); out.push([yh, () => { const g = umisti('ptaci', { X: ptX, Y: ptY, m: 1 }, { nebe: true }); if (!g) return; const cx = g.X, cy = g.Y; for (let i = 0; i < 13; i++) { const X = cx + r2.gauss() * 210 * g.m, Y = cy + r2.gauss() * 85 * g.m, d = r2.mezi(8, 19) * g.m, m = r2.mezi(-.3, .5); x.globalAlpha = .9; x.strokeStyle = css(P.kura[0]); x.lineWidth = d * .15; x.lineCap = 'round'; x.beginPath(); x.moveTo(X - d, Y - d * m); x.quadraticCurveTo(X - d * .4, Y - d * .5, X, Y); x.quadraticCurveTo(X + d * .4, Y - d * .5, X + d, Y - d * m); x.stroke(); x.lineCap = 'butt'; } }]); }
    return out;
  }

  ovzdusi('svetlo'); gradace();
  const dilo = pixelyCist() && L.DILA && L.DILA[s.malba.technika], nanos = pixelyCist() && !dilo ? yield* L.premaluj(plocha, s, det) : null;
  x.setTransform(sx, 0, 0, sx, 0, 0); ovzdusi('castice');
  if (dilo) yield* dilo(plocha, s, { ...P, SV }); else if (pixelyCist()) yield* L.papir(plocha, s);
  yield* dokonci(plocha, x, sx, s, k, P, sp, nanos);
}

/* plastičnost nánosu, vazba plátna, viněta a rám – v pixelech */
function* dokonci(plocha, x, sx, s, k, P, sp, nanos) {
  const { W, H } = k, w = plocha.width, h = plocha.height, dilo = !!(L.DILA && L.DILA[s.malba.technika]), rel = dilo ? 0 : s.malba.plasticita / 100, pl = dilo ? 0 : s.malba.platno / 100;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
  const r = nahoda(sp + '|platno');
  if ((rel > 0 || pl > 0) && pixelyCist()) {
    const per = Math.max(3, 2.7 * sx), d = Math.max(1, Math.round(sx * .8)), PAS = 256, f = 6.283 / per;
    const rad = new Float32Array(w), sm = nahoda(sp + '|zrno'), zr = new Float32Array(4096); for (let i = 0; i < 4096; i++) zr[i] = sm.gauss();
    for (let i = 0; i < w; i++) rad[i] = Math.sin(i * f);
    const nv = nanos, imp = s.malba.technika === 'impasto' ? 1.7 : s.malba.technika === 'pastel' ? .35 : s.malba.technika === 'body' ? .5 : 1;
    const vyska = (a, b) => nv[Math.min(h - 1, b) * w + Math.min(w - 1, a)];
    let pred = null;                                  // světlost posledních d řádků předchozího pásu (před úpravou)
    for (let y0 = 0; y0 < h; y0 += PAS) {
      const v = Math.min(PAS, h - y0), im = x.getImageData(0, y0, w, v), D = im.data, lum = new Float32Array(w * (v + d));
      if (pred) lum.set(pred); 
      for (let i = 0, j = w * d; i < D.length; i += 4, j++) lum[j] = D[i] * .3 + D[i + 1] * .59 + D[i + 2] * .11;
      if (!pred) for (let j = 0; j < w * d; j++) lum[j] = lum[w * d + j % w];
      for (let y = 0, i = 0; y < v; y++) {
        const Y = y + y0, sy = Math.sin(Y * f), ra = (y + d) * w, rb = y * w;
        for (let X = 0; X < w; X++, i += 4) {
          let e = mez((lum[ra + X] - lum[rb + (X >= d ? X - d : 0)]) * (nv ? .12 : .34) * rel, -26, 26);
          if (nv) { const g = (vyska(X + d, Y + d) - vyska(X >= d ? X - d : 0, Y >= d ? Y - d : 0)) * rel * imp * .3; e += g > 0 ? Math.min(g, 60) : Math.max(g, -44) * .85; }
          const t = (rad[X] * sy * .5 + (rad[X] + sy) * .22) * 11 * pl + zr[(X * 31 + Y * 1009 + (X * Y >> 5)) & 4095] * 7 * pl, z = e + t;
          D[i] += z; D[i + 1] += z; D[i + 2] += z;
        }
      }
      pred = lum.slice(w * v); x.putImageData(im, 0, y0);
      yield { faze: 'dokonceni', podil: .9 + .09 * (y0 + v) / h };
    }
  }
  x.setTransform(sx, 0, 0, sx, 0, 0);
  const ram = s.malba.ram;
  const obd = (o, c, a) => { x.globalAlpha = a; x.strokeStyle = c; x.lineWidth = o * 2; x.strokeRect(0, 0, W, H); };
  if (ram !== 'nic' && !dilo) { const g = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .45, W / 2, H / 2, Math.hypot(W, H) * .56); g.addColorStop(0, 'rgba(10,6,12,0)'); g.addColorStop(1, 'rgba(10,6,12,.34)'); x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, 0, W, H); }
  if (ram === 'platno' && !dilo) { for (let i = 0; i < 5; i++) obd(9 - i * 1.7, 'rgb(20,14,16)', .09 + i * .02); obd(1.6, 'rgb(14,10,12)', .85); x.globalAlpha = .35; x.fillStyle = 'rgb(255,245,225)'; x.fillRect(3, 3, W - 6, 1.2); }
  if (ram === 'pasparta') { obd(62, '#f6f3ec', 1); x.globalAlpha = .5; x.strokeStyle = '#8f897c'; x.lineWidth = 1.4; x.strokeRect(62, 62, W - 124, H - 124); x.globalAlpha = .16; x.strokeStyle = '#000'; x.lineWidth = 5; x.strokeRect(65, 65, W - 130, H - 130); }
  const vyr = L.vyrez(s);
  if (vyr) {
    const ven = () => { x.beginPath(); x.rect(-2, -2, W + 4, H + 4); vyr.cesta(x); };
    x.globalAlpha = 1; x.fillStyle = '#f6f3ec'; ven(); x.fill('evenodd');
    x.save(); ven(); x.clip('evenodd'); for (let i = 0; i < 900; i++) { x.globalAlpha = .05; x.fillStyle = r() < .5 ? '#fff' : '#b8ae9a'; x.fillRect(r() * W, r() * H, r.mezi(1, 7), 1); } x.restore();
    x.save(); x.beginPath(); vyr.cesta(x); x.clip(); for (const [w, al] of [[20, .05], [12, .07], [6, .12]]) { x.globalAlpha = al; x.strokeStyle = '#000'; x.lineWidth = w; x.beginPath(); vyr.cesta(x); x.stroke(); } x.restore();
    x.globalAlpha = .6; x.strokeStyle = '#8f897c'; x.lineWidth = 1.4; x.beginPath(); vyr.cesta(x); x.stroke(); x.globalAlpha = .9; x.strokeStyle = '#fffefa'; x.lineWidth = 1.2; x.save(); x.translate(0, 1.5); x.beginPath(); vyr.cesta(x); x.stroke(); x.restore();
  }
  if (ram === 'ram' || ram === 'zlaty') {
    const o = 46, B = ram === 'zlaty' ? [[84, 56, 18], [196, 150, 62], [246, 214, 130], [150, 104, 36]] : [[26, 17, 12], [84, 52, 30], [128, 84, 50], [48, 30, 20]];
    const strany = [[0, 0, W, 0, 1, 1], [0, H, W, H, 1, -1], [0, 0, 0, H, 0, 1], [W, 0, W, H, 0, -1]];
    for (const [a, b, c, e, vod, z] of strany) {
      x.save(); x.beginPath(); if (vod) { x.moveTo(a, b); x.lineTo(c, e); x.lineTo(c - o, e + z * o); x.lineTo(a + o, b + z * o); } else { x.moveTo(a, b); x.lineTo(c, e); x.lineTo(c + z * o, e - o); x.lineTo(a + z * o, b + o); } x.closePath(); x.clip();
      for (let j = 0; j < 58; j++) { const u = j / 58, pr = Math.sin(u * Math.PI) * .75 + (u > .8 ? .25 : 0) + (z > 0 ? .08 : -.12); x.globalAlpha = 1; x.strokeStyle = css(svetlost(prechod(B, mez(pr + r.gauss() * .07, 0, 1)), r.gauss() * .1)); x.lineWidth = 1.7; const p = z * u * o; x.beginPath(); if (vod) { x.moveTo(a, b + p); x.lineTo(c, e + p); } else { x.moveTo(a + p, b); x.lineTo(c + p, e); } x.stroke(); }
      x.restore();
    }
    x.globalAlpha = .55; x.strokeStyle = 'rgb(10,6,4)'; x.lineWidth = 3; x.strokeRect(o + 1, o + 1, W - 2 * o - 2, H - 2 * o - 2);
  }
  if (s.malba.podpis) {      // podpis štětcem v rohu, tmavý i světlý obrys kvůli čitelnosti na jakémkoli podkladu
    const papir = s.malba.technika === 'akvarel' || s.malba.technika === 'linoryt' || !!vyr, od = vyr ? 24 : { nic: 26, platno: 30, pasparta: 80, ram: 64, zlaty: 64 }[ram] + (papir ? 34 : 0), v = 30; x.font = `${v}px LesPodpis, "Marck Script", cursive`; x.textAlign = 'right'; x.textBaseline = 'alphabetic'; x.lineJoin = 'round';
    x.save(); x.translate(W - od, H - od); x.rotate(-.035); x.globalAlpha = papir ? .4 : .3; x.strokeStyle = papir ? css(P.mlha) : 'rgb(10,6,8)'; x.lineWidth = 4; x.strokeText(s.malba.podpis, 0, 0, W * .6); x.globalAlpha = .92; x.fillStyle = css(papir ? P.kura[1] : michej(P.mlha, P.kura[4], .22)); x.fillText(s.malba.podpis, 0, 0, W * .6); x.restore();
  }
  x.globalAlpha = 1;
  yield { faze: 'hotovo', podil: 1 };
}

L.maluj = maluj; L.novePlatno = novePlatno; L.pixelyCist = pixelyCist;
})(typeof self !== 'undefined' ? self : globalThis);
