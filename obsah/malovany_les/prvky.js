/* Malovaný les – co člověk do krajiny přidal a co se děje na nebi. LES.prvky(K) vrátí { nebe(vrstva), vyhled(), doplnky() }.
   Doplňky se řadí odzadu dopředu jako [Y, kresli, pořadí], místo hledají mimo cestu, kmeny i ostatní doplňky.
   Každý prvek má vlastní náhodu, takže přidání jednoho nepohne ostatními. */
(function (root) {
'use strict';
const L = root.LES, { nahoda, sum2, mez, lerp, hladce, css, svetlost, michej, prechod } = L;
L.prvky = function (K) {
  const { x, s, k, P, W, H, yh, cesta, povrch, sp, SV, Q, tah, trs, zem, nebe, det, mista, ml, plo, umisti, kolik, zaklad, klicVeci, UM } = K, Hz = H - yh, zima = s.barvy.paleta === 'zima', voda = L.maVodu(s);
  const cara = (b, w, c, a = 1) => { x.globalAlpha = a; x.strokeStyle = css(c); x.lineWidth = w; x.beginPath(); x.moveTo(b[0], b[1]); for (let i = 2; i < b.length; i += 2) x.lineTo(b[i], b[i + 1]); x.stroke(); };
  const plocha = (b, c, a = 1) => { x.globalAlpha = a; x.fillStyle = css(c); x.beginPath(); x.moveTo(b[0], b[1]); for (let i = 2; i < b.length; i += 2) x.lineTo(b[i], b[i + 1]); x.closePath(); x.fill(); };
  const zjemni = b => { const o = []; for (let i = 0; i + 3 < b.length; i += 2) for (let j = 0; j < 4; j++) o.push(lerp(b[i], b[i + 2], j / 4), lerp(b[i + 1], b[i + 3], j / 4)); o.push(b[b.length - 2], b[b.length - 1]); return o; };
  const drevo = svetlost(michej(P.kura[2], P.kura[3], .5), .08), kamen = svetlost(michej(michej(P.kura[2], P.cesta[2], .4), [142, 142, 148], .45), .02);
  const prkno = (b, w, r, c = drevo) => { cara(b, w, svetlost(P.kura[0], .02)); tah(x, zjemni(b), w * .8, c, r, { alfa: .9, rozptyl: .3, stetin: Math.max(3, w / 1.5) }); if (w > 3) { const o = -w * .3; cara(b.map((v, i) => i % 2 ? v + o : v), Math.max(.6, w * .14), svetlost(c, .4), .55); } };
  const zar = (X, Y, R, c, a) => { const g = x.createRadialGradient(X, Y, 0, X, Y, R), h = c.map(Math.round).join(','); g.addColorStop(0, `rgba(${h},${a})`); g.addColorStop(.35, `rgba(${h},${a * .35})`); g.addColorStop(1, `rgba(${h},0)`); x.globalAlpha = 1; x.fillStyle = g; x.fillRect(X - R, Y - R, 2 * R, 2 * R); };
  const stin = (X, Y, w, m, r) => tah(x, [X - w, Y, X, Y + 4 * m, X + w, Y + 1], 15 * m, svetlost(zem(X, Y), -.6), r, { alfa: .36, zuz: .7 });
  const osa = q => cesta.trasy[0] ? cesta.trasy[0].osa(q) : cesta.tun ? cesta.tun.x : W * .5, pul = q => cesta.trasy[0] ? cesta.trasy[0].pul(q) : cesta.tun ? cesta.tun.rx : 60;
  const mer = q => 1.24 * (.42 + .95 * q), okna = [];      // okna = kde vzdálený les uhne výhledu [X, půlšířka]

  /* větve a kmeny v okně nad zemí – kolik jich zakrývá sloupec šířky 2w */
  let kryt = {};
  function pruhled(r, w, y0, y1, stred = .5) {
    const pas = 20, n = Math.ceil(W / pas), klic = Math.round(y0) + '|' + Math.round(y1); let K2 = kryt[klic];
    if (!K2) { K2 = kryt[klic] = new Float32Array(n); for (const t of k.stromy) { const S = t.S || (t.S = L.vypestuj(t, s, k, t.jemnost || 1)); for (const e of S.vetve) for (let i = 0; i + 2 < e.b.length; i += 3) { const y = e.b[i + 1], X = Math.floor(e.b[i] / pas); if (y > y0 && y < y1 && X >= 0 && X < n) K2[X] += Math.min(20, e.b[i + 2] + 1.5); } for (const l of S.listy) { const X = Math.floor(l[0] / pas); if (l[1] > y0 && l[1] < y1 && X >= 0 && X < n) K2[X] += s.stromy.listi * .012; } if (S.klobouk) for (let X = Math.max(0, Math.floor((S.klobouk.x - S.klobouk.rx) / pas)); X < Math.min(n, (S.klobouk.x + S.klobouk.rx) / pas); X++) if (S.klobouk.y > y0 && S.klobouk.y - S.klobouk.ry < y1) K2[X] += 60; } }
    let nej = W * stred, b = 1e9; const kr = Math.min(W / 2, Math.max(95, w * .85)); for (let X = kr; X <= W - kr; X += pas) { let c = 0; for (let j = Math.max(0, Math.floor((X - w) / pas)); j <= Math.min(n - 1, Math.floor((X + w) / pas)); j++) c += K2[j] * (1.25 - Math.abs((j + .5) * pas - X) / w); c = c * (1 + r() * .05) + Math.abs(X - W * stred) * .03; if (c < b) { b = c; nej = X; } } return nej;
  }
  /* místo na zemi (nebo na vodě) pro věc o půlšířce sir a výšce vys v měřítku postavy */
  function najdi(r, od, po, sir, vys, o = {}) {
    let nej = null, b = -1e9;
    for (let i = 0; i < 240; i++) {
      const q = r.mezi(od, po), Y = yh + q * Hz, m = mer(q), w = sir * m, X = r.mezi(Math.min(.45, (w + 16) / W), Math.max(.55, 1 - (w + 16) / W)) * W; let c = r() * .5 + (q - od) / (po - od + 1e-6) * .5; const v = [-1, -.5, 0, .5, 1].map(u => cesta.vzdal(X + u * w, Y));
      if (o.voda) { const d = Math.max(...v, cesta.vzdal(X, Y + 10 * m), cesta.vzdal(X, Y - 12 * m)); if (d > -6) c -= 3 + Math.min(5, d / 30 + 1); } else { const d = Math.min(...v); if (d < 14) c -= povrch === 'voda' ? 8 : 4; else c -= Math.min(1.4, Math.abs(d - 40) / 260); }
      for (const t of k.stromy) { const d = Math.abs(t.px - X) - (t.typ === 'smrk' ? 105 : 62 * L.TVARY[t.typ].w) * t.m - w; if (d < 0) c -= (t.py > Y - 6 ? 3.6 : 1) * Math.min(1, .25 - d / w * .9); }
      for (const e of mista) if (Math.abs(e[0] - X) < e[2] + w && Math.abs(e[1] - Y) < (e[1] > Y ? e[3] : vys * m) + 12) c -= 3.4;
      if (c > b) { b = c; nej = { X, Y, m, q, z: X < W / 2 ? 1 : -1 }; }
    }
    if (o.voda && b < -2.6) return null; mista.push(nej.zaznam = [nej.X, nej.Y, sir * nej.m, vys * nej.m]); return nej;
  }
  /* místo i-tého kusu: obvyklé kusy si ho najdou, kusy přidané navíc stojí tam, kam je uživatel dal */
  const kus = (d, i, n, r, od, po, sir, vys, o = {}) => umisti(klicVeci(d, i), i < n ? najdi(r, od, po, sir, vys, o) : zaklad(mer), { sir, vys, vic: true, ...o });
  /* kamenný tvar: obrys, uvnitř tahy se světlem ze strany */
  function balvan(b, r, c = kamen, tahu = 26, haz = q => q) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < b.length; i += 2) { x0 = Math.min(x0, b[i]); x1 = Math.max(x1, b[i]); y0 = Math.min(y0, b[i + 1]); y1 = Math.max(y1, b[i + 1]); } const w = x1 - x0, h = y1 - y0;
    plocha(b, haz(svetlost(c, -.35))); x.save(); x.clip();
    for (let i = 0; i < tahu * Math.max(.6, det); i++) { const f = r(), g = r(), X = lerp(x0, x1, f), Y = lerp(y0, y1, g), d = w * r.mezi(.12, .3); tah(x, [X - d, Y + d * .3, X, Y, X + d, Y - d * .12], Math.min(w, h) * r.mezi(.07, .16) + 1, haz(svetlost(c, mez((f - .5) * SV.L * .6 + .16 - g * .3 + r.gauss() * .1, -.6, .5))), r, { alfa: .6, rozptyl: .2 }); }
    for (let i = 0; i < 5; i++) { const X = lerp(x0, x1, r()), Y = lerp(y0, y1, r()); cara([X, Y, X + r.gauss() * w * .12, Y + h * .08, X + r.gauss() * w * .16, Y + h * .18], Math.max(.5, w * .012), haz(svetlost(c, -.6)), .5); }
    x.restore(); x.lineJoin = 'round'; cara([...b, b[0], b[1]], Math.max(.7, w * .018), haz(svetlost(c, -.65)), .55);
  }

  // ── nebe ──────────────────────────────────────────────────
  const N = new Set(s.krajina.nebe);
  function nebeKresli(vrstva) {
    if (vrstva === 'pod') {
      if (N.has('hvezdy')) {
        const r = nahoda(sp + '|hvezdy'), c = svetlost(P.mlha, .7); for (let i = 0; i < 420 * plo; i++) { const X = r() * W, Y = Math.pow(r(), 1.2) * yh * .86, R = .7 + 2.1 * Math.pow(r(), 3); x.globalAlpha = r.mezi(.45, 1); x.fillStyle = css(c); x.beginPath(); x.arc(X, Y, R, 0, 7); x.fill(); }
        for (let i = 0; i < 26 * plo; i++) { const X = r() * W, Y = r() * yh * .7, R = r.mezi(9, 19); zar(X, Y, R, c, .5); x.globalAlpha = .9; x.strokeStyle = css(c); x.lineWidth = 1.1; for (const [a, b] of [[1, 0], [0, 1]]) { x.beginPath(); x.moveTo(X - a * R * .75, Y - b * R * .75); x.lineTo(X + a * R * .75, Y + b * R * .75); x.stroke(); } x.fillStyle = css(c); x.beginPath(); x.arc(X, Y, 2.1, 0, 7); x.fill(); }
      }
      if (N.has('zare')) {
        const r = nahoda(sp + '|zare'), S = sum2(sp + '|zaresum'), B = [[92, 240, 168], [70, 214, 226], [176, 104, 236], [120, 250, 140]]; x.globalCompositeOperation = 'screen';
        for (let i = 0; i < 4; i++) { const y0 = yh * (.3 + .13 * i + r.pul() * .04), am = yh * r.mezi(.07, .14), f = r.mezi(.8, 1.7), fz = r() * 6.28, c0 = B[i % 4], c1 = B[(i + 2) % 4], v0 = yh * r.mezi(.22, .4), h = c0.join(','), g2 = c1.join(',');
          for (let X = -10; X < W + 10; X += 3.2) { const u = X / W, Y = y0 + am * Math.sin(fz + u * f * 6.28) + am * .5 * S(X / 170, i * 7), a = mez(.3 + .36 * S.fbm(X / 130, i * 5, 3) + .12 * S(X / 11, i), 0, .62); if (a < .02) continue; const v = v0 * (.7 + .5 * S(X / 45, i * 3 + 9)), g = x.createLinearGradient(0, Y - v, 0, Y + 22); g.addColorStop(0, `rgba(${g2},0)`); g.addColorStop(.45, `rgba(${g2},${(a * .5).toFixed(3)})`); g.addColorStop(.88, `rgba(${h},${a.toFixed(3)})`); g.addColorStop(1, `rgba(${h},0)`); x.globalAlpha = 1; x.fillStyle = g; x.fillRect(X, Y - v, 4.6, v + 22); } }
        x.globalCompositeOperation = 'source-over';
      }
      if (N.has('mraky')) {
        const r = nahoda(sp + '|mraky'), n = Math.round(3 + 3.4 * W / 1000);
        for (let i = 0; i < n; i++) { const X = W * ((i + r.mezi(.1, .9)) / n), Y = yh * r.mezi(.08, .5), w = r.mezi(95, 190) * (.6 + .6 * (1 - Y / yh)), h = w * r.mezi(.3, .42), pf = Array.from({ length: 9 }, () => { const u = r.gauss() * .45; return [X + u * w, Y - (1 - Math.min(1, u * u)) * h * r.mezi(.1, .75), h * r.mezi(.42, .8)]; });
          for (const [a, b, R] of pf) zar(a, b, R * 1.7, michej(P.mlha, nebe(a, b), .15), .75);
          for (let j = 0; j < 230 * Math.max(.5, det); j++) { const q = pf[Math.floor(r() * pf.length)], a = r() * 6.283, R = q[2] * Math.sqrt(r()), px = q[0] + Math.cos(a) * R * 1.25, py = Math.min(Y + h * .22, q[1] + Math.sin(a) * R * .8), sv = mez(.5 - (py - (Y - h * .4)) / h * .75 + SV.L * (px - X) / w * .25, 0, 1), d = r.mezi(9, 26), an = a + 1.57, c = michej(michej(prechod(P.nebe, .3), P.nebe[0], .4), svetlost(P.mlha, .4), .35 + .65 * sv); tah(x, [px - Math.cos(an) * d, py - Math.sin(an) * d * .55, px, py, px + Math.cos(an) * d, py + Math.sin(an) * d * .55], r.mezi(5, 13), michej(c, nebe(px, py), .04), r, { alfa: .62, rozptyl: .1, zuz: .7 }); } }
      }
      return;
    }
    if (N.has('duha')) {
      const r = nahoda(sp + '|duha'), cx = W * r.mezi(.35, .65), R0 = W * r.mezi(.5, .6), ky = yh * r.mezi(.8, .9) / R0, cy = yh * 1.02, B = [[214, 60, 60], [238, 140, 50], [246, 220, 90], [100, 190, 100], [70, 140, 220], [120, 84, 190]], sir = Math.max(13, yh * .021);
      B.forEach((c, i) => { for (let j = 0; j < 60; j++) { const d = r.mezi(.22, .5), a = Math.PI - d + (j + r()) / 60 * (Math.PI + d), R = R0 - i * sir + r.gauss() * sir * .22, b = []; for (let q = 0; q <= 12; q++) b.push(cx + Math.cos(a + d * q / 12) * R, cy + Math.sin(a + d * q / 12) * R * ky); tah(x, b, sir * 1.2, svetlost(c, .2), r, { alfa: .13, rozptyl: .08, stetin: 5 }); } });
    }
    if (N.has('kometa')) {
      const r = nahoda(sp + '|kometa'), X0 = W * r.mezi(.3, .7), Y0 = yh * r.mezi(.12, .3), z0 = r.pul(), d0 = r.mezi(190, 300), g0 = umisti('kometa', { X: X0, Y: Y0, m: 1, z: z0 }, { nebe: true, zrc: true }); if (g0) { const { X, Y, z } = g0, d = d0 * g0.m, ex = X - z * d, ey = Y - d * .42, g = x.createLinearGradient(X, Y, ex, ey), c = svetlost(P.svetlo, .5).map(Math.round).join(','); g.addColorStop(0, `rgba(${c},.95)`); g.addColorStop(1, `rgba(${c},0)`);
      x.globalAlpha = 1; x.fillStyle = g; x.beginPath(); x.moveTo(X + z * 5, Y + 2); x.quadraticCurveTo(lerp(X, ex, .5), lerp(Y, ey, .5) - 5, ex, ey); x.quadraticCurveTo(lerp(X, ex, .5), lerp(Y, ey, .5) + 5, X - z * 3, Y + 6); x.fill(); zar(X, Y + 2, 34, svetlost(P.svetlo, .5), .95); x.globalAlpha = 1; x.fillStyle = 'rgb(255,255,250)'; x.beginPath(); x.arc(X, Y + 2, 4.2, 0, 7); x.fill(); }
    }
    if (N.has('balon')) {
      const r = nahoda(sp + '|balon'), y1 = yh * .56, y0 = yh * .06, X0 = pruhled(r, 74, y0, y1, r.mezi(.35, .65)), R0 = 58 * Math.min(1.15, yh / 640), Y0 = lerp(y0, y1, r.mezi(.36, .55)), g0 = umisti('balon', { X: X0, Y: Y0, m: 1 }, { nebe: true }); if (!g0) return; const X = g0.X, Y = g0.Y, R = R0 * g0.m, B = [P.listi[0], svetlost(P.mlha, .2), P.zaves[0], P.stuhy[1], svetlost(P.mlha, .2), P.listi[2]].map(c => L.posunBarvu(c, 0, 1.25, 0)), hz = c => michej(c, nebe(X, Y), .14);
      const sir = v => R * (v < .5 ? Math.sin(Math.PI * Math.pow(v / .5, .72) / 2) : Math.cos((v - .5) / .5 * 1.28)), yv = v => Y - R + v * R * 2.35, n = 10;      // v: 0 nahoře, 1 u hrdla
      for (let i = 0; i < n; i++) { const a = [], b = []; for (let j = 0; j <= 16; j++) { const v = j / 16, w = sir(v); a.push(X + w * Math.sin((i / n - .5) * Math.PI), yv(v)); b.unshift(X + w * Math.sin(((i + 1) / n - .5) * Math.PI), yv(v)); } const p = []; for (let j = 0; j < b.length; j += 2) p.push(b[j + 1] === undefined ? 0 : b[j], b[j + 1]); const q = []; for (let j = 16; j >= 0; j--) { const v = j / 16; q.push(X + sir(v) * Math.sin(((i + 1) / n - .5) * Math.PI), yv(v)); } const f = ((i + .5) / n - .5) * 2; plocha([...a, ...q], hz(svetlost(B[i % B.length], f * SV.L * .32 - .06))); for (let j = 0; j < 9; j++) { const v = r.mezi(.05, .9), px = X + sir(v) * Math.sin(((i + r()) / n - .5) * Math.PI); tah(x, [px - 2, yv(v) - 9, px, yv(v), px, yv(v) + 9], 4, hz(svetlost(B[i % B.length], f * SV.L * .34 + r.gauss() * .1)), r, { alfa: .5 }); } }
      const ky = yv(1) + R * .34, kw = R * .17; for (const z of [-1, -.35, .35, 1]) cara([X + z * sir(1), yv(1), X + z * kw, ky], 1.1, hz(P.kura[1]), .9); plocha([X - kw, ky, X + kw, ky, X + kw * .84, ky + R * .26, X - kw * .84, ky + R * .26], hz(drevo)); cara([X - kw * 1.1, ky, X + kw * 1.1, ky], 2.4, hz(P.kura[1]));
    }
  }

  // ── výhled ────────────────────────────────────────────────
  function vyhled() {
    const V = new Set(s.krajina.vyhled);
    if (V.has('vodopad')) {
      const r = nahoda(sp + '|vodopad'), S = sum2(sp + '|vodopadsum'), vys = yh * .52, naRece = povrch === 'voda' && cesta.trasy[0], g0 = umisti('vodopad', { X: naRece ? mez(osa(0), 120, W - 120) : pruhled(r, 150, yh * .35, yh), Y: yh, m: 1 }, { jenX: true, vel: false }) || { X: -1e4 }, X = g0.X, w = 230, ho = a => yh - vys * Math.pow(mez(1 - Math.pow(Math.abs(a - X) / (w * 1.75), 2.4), 0, 1), .55) * (1 + .1 * S(a / 38, 2) + .05 * S(a / 11, 7)), sk = a => michej(svetlost(michej(P.kura[1], [96, 104, 116], .45), .02), nebe(a, yh * .7), .3);
      okna.push([X, 95]); const b = [X - w * 1.8, yh + 18]; for (let a = X - w * 1.8; a <= X + w * 1.8; a += 6) b.push(a, ho(a)); b.push(X + w * 1.8, yh + 18); plocha(b, sk(X)); x.save(); x.clip();
      for (let i = 0; i < 900 * Math.max(.5, det); i++) { const a = X + r.mezi(-1.8, 1.8) * w, y = lerp(ho(a), yh + 10, Math.pow(r(), 1.1)), d = r.mezi(9, 34); tah(x, [a + r.gauss() * 4, y - d, a, y, a + r.gauss() * 5, y + d], r.mezi(4, 10), svetlost(sk(a), .3 * S(a / 24, y / 90) + SV.L * (a - X) / w * .1 + r.gauss() * .08), r, { alfa: .55 }); }
      for (let i = 0; i < 90; i++) { const a = X + r.mezi(-1.7, 1.7) * w; if (Math.abs(a - X) < 44) continue; tah(x, [a - 12, ho(a) + 5, a, ho(a) + 1, a + 12, ho(a) + 5], 9, michej(prechod(zima ? [P.mlha, P.mlha] : P.trava, r()), nebe(a, yh * .7), .3), r, { alfa: .7 }); }
      x.restore(); const sirV = v => (24 + 15 * v) * (1 + .12 * S(v * 6, 3)), y0 = ho(X) + 4, bila = svetlost(P.mlha, .45);
      { const a = [], c = []; for (let j = 0; j <= 14; j++) { const v = j / 14; a.push(X - sirV(v), lerp(y0, yh + 14, v)); c.push([X + sirV(v), lerp(y0, yh + 14, v)]); } plocha([...a, ...c.reverse().flat()], michej(P.voda[2], bila, .5)); }
      for (let i = 0; i < 240 * Math.max(.6, det); i++) { const u = r.mezi(-1, 1), v = r(), d = r.mezi(18, 74), y = lerp(y0, yh, v); tah(x, [X + u * sirV(v), Math.max(y0, y - d), X + u * sirV(v) * 1.02, y, X + u * sirV(v) * 1.05, Math.min(yh + 12, y + d)], r.mezi(1.5, 6), r() < .7 ? bila : svetlost(michej(P.voda[1], P.voda[2], r()), .1), r, { alfa: .6 }); }
      for (let i = 0; i < 9; i++) zar(X + r.gauss() * 40, yh + 2 - r() * 26, r.mezi(30, 74), bila, .42);
    }
    if (V.has('vesnice')) {
      const r = nahoda(sp + '|vesnice'), g0 = umisti('vesnice', { X: pruhled(r, 95, yh - 150, yh, .5), Y: yh, m: 1 }, { jenX: true, vel: false }) || { X: -1e4 }, X = g0.X, hz = (c, y) => michej(c, nebe(X, y), .12), D = Array.from({ length: 10 }, (_, i) => [X + (i % 5 - 2) * 78 + (i > 4 ? 36 : 0) + r.gauss() * 9, yh + 2 - r() * 22, r.mezi(1.15, 1.6)]).sort((a, b) => a[1] - b[1]), zed = svetlost(michej(P.cesta[2], P.mlha, .5), -.1), stre = [michej([168, 74, 46], P.kura[2], .3), michej([140, 62, 44], P.kura[1], .35), michej([122, 84, 58], P.kura[2], .4)];
      okna.push([X, 190]); const dum = (a, y, m, st) => { const w = 17 * m, h = 17 * m; plocha([a - w, y, a + w, y, a + w, y - h, a - w, y - h], hz(svetlost(zed, -.08), y)); plocha([a + w * .2, y, a + w, y, a + w, y - h, a + w * .2, y - h], hz(svetlost(zed, -.24 * SV.L), y)); plocha([a - w * 1.2, y - h, a + w * 1.2, y - h, a + w * .8, y - h - 14 * m, a - w * .8, y - h - 14 * m], hz(zima ? P.mlha : st, y)); for (let i = 0; i < 7; i++) { const u = r.mezi(-.9, .9); tah(x, [a + u * w * .8, y - h - 12 * m, a + u * w * .95, y - h - 7 * m, a + u * w * 1.1, y - h - 1], 3 * m, hz(svetlost(zima ? P.mlha : st, r.gauss() * .2), y), r, { alfa: .6 }); } for (const u of [-.55, .05, .6]) if (r() < .8) { const sviti = r() < .55; plocha([a + u * w - 2.2 * m, y - h * .72, a + u * w + 2.2 * m, y - h * .72, a + u * w + 2.2 * m, y - h * .36, a + u * w - 2.2 * m, y - h * .36], sviti ? [255, 224, 140] : hz(P.kura[0], y)); if (sviti && SV.druh === 'mesic') zar(a + u * w, y - h * .55, 15 * m, [255, 210, 110], .5); } };
      D.slice(0, 5).forEach(([a, y, m]) => dum(a, y, m, r.vyber(stre)));
      { const a = X + r.pul() * 20, y = yh - 2, c = hz(svetlost(zed, .06), y); plocha([a - 12, y, a + 12, y, a + 12, y - 74, a - 12, y - 74], c); plocha([a + 2, y, a + 12, y, a + 12, y - 74, a + 2, y - 74], hz(svetlost(zed, -.22 * SV.L), y)); plocha([a - 15, y - 73, a + 15, y - 73, a, y - 136], hz(zima ? michej(P.mlha, P.kura[1], .35) : stre[0], y - 90)); cara([a, y - 134, a, y - 150], 1.8, hz(P.kura[0], y - 90)); cara([a - 5, y - 145, a + 5, y - 145], 1.8, hz(P.kura[0], y - 90)); x.globalAlpha = .9; x.fillStyle = css(hz(P.mlha, y)); x.beginPath(); x.arc(a, y - 58, 5.4, 0, 7); x.fill(); cara([a, y - 58, a, y - 62], 1, P.kura[0]); cara([a, y - 58, a + 3, y - 57], 1, P.kura[0]); plocha([a - 3, y - 26, a + 3, y - 26, a + 3, y - 12, a - 3, y - 12], hz(P.kura[0], y)); }
      D.slice(5).forEach(([a, y, m]) => dum(a, y + 5, m, r.vyber(stre)));
    }
    if (V.has('mlyn')) {
      const r = nahoda(sp + '|mlyn'), g0 = umisti('mlyn', { X: pruhled(r, 120, yh - 300, yh), Y: yh, m: 1.55 * Math.min(1.2, yh / 800) }, { jenX: true }) || { X: -1e4, m: 1 }, X = g0.X, m = g0.m, Y = yh - 34 * m, hz = c => michej(c, nebe(X, yh * .8), .13), kop = a => yh + 8 - 44 * m * Math.exp(-Math.pow((a - X) / (150 * m), 2)), zed = svetlost(michej(P.cesta[1], P.mlha, .3), -.24), b = [X - 400 * m, yh + 16]; for (let a = X - 400 * m; a <= X + 400 * m; a += 9) b.push(a, kop(a)); b.push(X + 400 * m, yh + 16); plocha(b, hz(svetlost(P.zeme[1], -.12)));
      for (let i = 0; i < 170; i++) { const a = X + r.gauss() * 150 * m, y = lerp(kop(a), yh + 8, r()); tah(x, [a - 13, y + 2, a, y, a + 13, y + 3], 6, hz(svetlost(prechod(P.zeme, r() * .6), r.gauss() * .18)), r, { alfa: .5 }); }
      okna.push([X, 95 * m]); const h = 104 * m, w0 = 31 * m, w1 = 19 * m; plocha([X - w0, Y + 6, X + w0, Y + 6, X + w1, Y - h, X - w1, Y - h], hz(svetlost(zed, -.12))); for (let i = 0; i < 90; i++) { const f = r(), u = r.mezi(-.95, .95), w = lerp(w0, w1, f), a = X + u * w, y = Y - f * h; tah(x, [a - 5 * m, y, a, y + 1, a + 5 * m, y], 4 * m, hz(svetlost(zed, u * SV.L * .32 - .05 + r.gauss() * .08)), r, { alfa: .6 }); }
      plocha([X - w1 * 1.25, Y - h + 2, X + w1 * 1.25, Y - h + 2, X + w1 * .55, Y - h - 21 * m, X, Y - h - 29 * m, X - w1 * .55, Y - h - 21 * m], hz(zima ? P.mlha : P.kura[1])); plocha([X - 6 * m, Y + 6, X + 6 * m, Y + 6, X + 6 * m, Y - 17 * m, X, Y - 23 * m, X - 6 * m, Y - 17 * m], hz(P.kura[0])); for (const v of [.42, .7]) plocha([X - 3.6 * m, Y - h * v, X + 3.6 * m, Y - h * v, X + 3.6 * m, Y - h * v - 10 * m, X - 3.6 * m, Y - h * v - 10 * m], hz(P.kura[0]));
      const hx = X, hy = Y - h - 6 * m, a0 = r() * 1.57; for (let i = 0; i < 4; i++) { const a = a0 + i * 1.5708, ca = Math.cos(a), sa = Math.sin(a), B = (d, n) => [hx + ca * d * m - sa * n * m, hy + sa * d * m + ca * n * m], pl = [...B(20, 2), ...B(86, 2), ...B(86, 17), ...B(20, 17)]; plocha(pl, hz(svetlost(P.mlha, -.06)), .82); for (let j = 0; j <= 6; j++) cara([...B(20 + j * 11, 2), ...B(20 + j * 11, 17)], 1.1 * m, hz(P.kura[1]), .85); cara([...B(20, 9.5), ...B(86, 9.5)], .9 * m, hz(P.kura[1]), .8); cara([...B(0, 0), ...B(90, 0)], 3.4 * m, hz(P.kura[1])); } x.globalAlpha = 1; x.fillStyle = css(hz(P.kura[0])); x.beginPath(); x.arc(hx, hy, 5 * m, 0, 7); x.fill();
    }
  }

  // ── doplňky ───────────────────────────────────────────────
  function doplnky() {
    const out = [], D = new Set(s.doplnky);
    if (D.has('brana')) {
      const r = nahoda(sp + '|brana'), T = !!cesta.trasy[0] && povrch !== 'voda', q = .3, gn = T ? null : najdi(r, .2, .42, 105, 215), qq = gn ? gn.q : q, sv0 = Math.max(T ? pul(q) + 20 : 0, 58 * mer(q)), sl = T ? [-1, 1].map(z => [osa(q) + z * (sv0 + 13.5 * mer(q)), yh + q * Hz, 27 * mer(q), 230 * mer(q)]) : []; mista.push(...sl); const g = umisti('brana', { X: gn ? gn.X : osa(q), Y: yh + qq * Hz, m: mer(qq) }, { vys: 215, zaznam: gn && gn.zaznam }) || { X: -1e6, Y: yh, m: 1 }, { X, Y, m } = g, qr = (Y - yh) / Hz, sv = Math.max(T && Math.abs(X - osa(qr)) < pul(qr) + 20 ? pul(qr) + 20 : 0, 58 * m), pi = 27 * m, vy = 118 * m, vn = sv + pi; if (g.rucne || X < -1e5) sl.forEach((e, i) => { e.skut = [X + (i ? 1 : -1) * (sv + pi / 2), Y, pi, 230 * m]; });
      if (X > -1e5) out.push([Y, () => {
        for (const z of [-1, 1]) stin(X + z * (sv + pi / 2), Y + 2, pi * 1.1, m, r);
        const obl = (x0, R, ob) => { for (let i = 0; i <= 14; i++) { const a = Math.PI + Math.PI * i / 14 * ob; x0.push(X + Math.cos(a) * R, Y - vy + Math.sin(a) * R * .92); } }, ven = [X - vn, Y + 4], vnj = []; obl(ven, vn + 9 * m, 1); ven.push(X + vn, Y + 4, X + sv, Y + 4); obl(vnj, sv, 1); const zp = []; for (let i = vnj.length - 2; i >= 0; i -= 2) zp.push(vnj[i], vnj[i + 1]); const b = [...ven, ...zp, X - sv, Y + 4];
        balvan(b, r, kamen, 95); x.save(); plocha(b, kamen, 0); x.clip();
        for (let i = 0; i <= 15; i++) { const a = Math.PI + Math.PI * i / 15; cara([X + Math.cos(a) * sv, Y - vy + Math.sin(a) * sv * .92, X + Math.cos(a) * (vn + 12 * m), Y - vy + Math.sin(a) * (vn + 12 * m) * .92], 2 * m, svetlost(kamen, -.62), .7); } for (const z of [-1, 1]) for (let i = 0; i < 7; i++) { const y = Y + 2 - i * vy / 6.4; cara([X + z * sv, y, X + z * (vn + 4), y + r.gauss() * 2], 2 * m, svetlost(kamen, -.62), .7); if (i % 2) cara([X + z * (sv + pi * .5), y, X + z * (sv + pi * .5), y - vy / 6.4], 1.8 * m, svetlost(kamen, -.62), .6); }
        x.restore(); if (!zima) for (let i = 0; i < 150; i++) { const a = Math.PI * (1.05 + .55 * Math.pow(r(), 1.4)), R = lerp(sv, vn + 10 * m, r()) + r.gauss() * 4 * m, px = X + Math.cos(a) * R, py = Y - vy + Math.sin(a) * R * .92 + (r() < .4 ? r() * vy * .7 : 0); x.globalAlpha = .9; x.fillStyle = css(svetlost(prechod(P.trava, r.mezi(.1, .75)), r.gauss() * .14)); x.beginPath(); x.ellipse(px, py, 4.6 * m, 3.2 * m, r() * 3, 0, 7); x.fill(); }
        for (const z of [-1, 1]) for (let i = 0; i < 3; i++) trs(X + z * (sv + pi * i / 2), Y + 8, 34 * m, r, .9);
      }, .5]);
    }
    if (D.has('menhiry')) {
      const r = nahoda(sp + '|menhiry'), g = umisti('menhiry', najdi(r, .2, .5, 150, 150), { vys: 120 }), n = 8, m = g ? g.m : 1, a0 = r() * .7;
      if (g) for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283, X = g.X + Math.cos(a) * 145 * m, Y = g.Y + Math.sin(a) * 40 * m, h = m * r.mezi(74, 132) * (1 + Math.sin(a) * .12), w = m * r.mezi(15, 23), nk = r.gauss() * 7 * m, r2 = nahoda(sp + '|men' + i); if (cesta.vzdal(X, Y) < w * .7) continue; mista.push([X, Y, w, h]);
        out.push([Y, () => { stin(X - SV.L * w, Y + 2, w * 1.7, m, r2); balvan([X - w, Y + 3, X - w * .92 + nk * .4, Y - h * .55, X - w * .7 + nk, Y - h * .93, X - w * .1 + nk, Y - h, X + w * .55 + nk, Y - h * .9, X + w * .95 + nk * .5, Y - h * .45, X + w * 1.04, Y + 3], r2, kamen, 30); for (let j = 0; j < 16; j++) { x.globalAlpha = .7; x.fillStyle = css(svetlost(zima ? P.mlha : prechod(P.trava, r2.mezi(.3, .8)), r2.gauss() * .12)); x.beginPath(); x.ellipse(X + nk * .8 + r2.gauss() * w * .45, Y - h * r2.mezi(.8, .98), 4.5 * m, 2.6 * m, 0, 0, 7); x.fill(); } for (const u of [-1, 0, 1]) trs(X + u * w, Y + 5, 24 * m, r2, .8); }, .5]); }
    }
    if (D.has('plot')) {
      const r = nahoda(sp + '|plot'), T = cesta.trasy[0], volnoSt = z => { let v = 0; for (let q = .1; q < .8; q += .06) { const X = osa(q) + z * (pul(q) + 60 * q + 24); if (X > 0 && X < W) v++; if (k.stromy.some(t => Math.abs(t.px - X) < 60 * t.m && Math.abs(t.py - yh - q * Hz) < 26)) v -= .6; } return v; }, z = T ? (volnoSt(1) >= volnoSt(-1) ? 1 : -1) : 1, S = [];
      if (T) for (let q = .06; q < 1.02; q += .028 + .085 * q) S.push([T.osa(q) + z * (T.pul(q) + 14 + 46 * q), yh + q * Hz, mer(q)]); else { const q = cesta.jezero ? cesta.jezero.q + .16 : .2; for (let X = -20; X < W + 90; X += 92) S.push([X, yh + (q + .03 * Math.sin(X / 190)) * Hz + r.gauss() * 2, mer(q)]); }
      S.forEach(([X, Y, m], i) => { const d = S[i - 1], r2 = nahoda(sp + '|plo' + i), h = 60 * m, ok = cesta.vzdal(X, Y) > 4; if (ok) mista.push([X, Y, 16 * m, h]);
        const dalsi = d && ok && cesta.vzdal(d[0], d[1]) > 4 && cesta.vzdal((d[0] + X) / 2, (d[1] + Y) / 2) > 2; if (!ok) return;
        out.push([Y, () => { if (dalsi) for (const v of [.38, .8]) prkno([d[0], d[1] - 60 * d[2] * v + r2.gauss() * 2, X + (X - d[0]) * .04, Y - h * v + r2.gauss() * 3 * m], 5.6 * (m + d[2]) / 2, r2); prkno([X, Y + 4 * m, X + r2.gauss() * 3 * m, Y - h * 1.04], 9 * m, r2, svetlost(drevo, -.05)); if (zima) cara([X - 5 * m, Y - h * 1.05, X + 5 * m, Y - h * 1.05], 4 * m, P.mlha); trs(X, Y + 5, 26 * m, r2, .8); }, .45]); });
    }
    if (D.has('studna')) for (const ii of kolik('studna')) {
      const r = nahoda(sp + '|studna' + (ii || '')), g = kus('studna', ii, 1, r, .24, .55, 58, 160); if (!g) continue; const { X, Y, m } = g, R = 44 * m, ry = 14 * m, h = 44 * m;
      out.push([Y + ry * .8, () => {
        stin(X, Y + ry, R * 1.3, m, r); for (const z of [-1, 1]) prkno([X + z * R * .86, Y - h * .6, X + z * R * .84, Y - 122 * m], 8 * m, r); prkno([X - R * .9, Y - 104 * m, X + R * .9, Y - 104 * m], 7 * m, r); cara([X + 4 * m, Y - 104 * m, X + 4 * m, Y - 66 * m], 1.6 * m, P.kura[1]); plocha([X - 6 * m, Y - 67 * m, X + 14 * m, Y - 67 * m, X + 11 * m, Y - 48 * m, X - 3 * m, Y - 48 * m], drevo); cara([X - 6 * m, Y - 61 * m, X + 14 * m, Y - 61 * m], 1.8 * m, P.kura[0], .8);
        x.globalAlpha = 1; x.fillStyle = css(svetlost(P.kura[0], -.2)); x.beginPath(); x.ellipse(X, Y - h, R, ry, 0, 0, 7); x.fill();
        const b = []; for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; b.push(X + Math.cos(a) * R, Y - h + Math.sin(a) * ry); } for (let i = 12; i >= 0; i--) { const a = Math.PI * i / 12; b.push(X + Math.cos(a) * R * 1.05, Y + Math.sin(a) * ry * 1.05); } balvan(b, r, kamen, 40);
        for (let j = 1; j < 4; j++) for (let i = 0; i < 12; i++) { const a = Math.PI * (i + (j % 2) * .5) / 12, px = X + Math.cos(a) * R, y0 = Y - h * j / 4 + Math.sin(a) * ry; cara([px, y0, X + Math.cos(a + .26) * R, Y - h * j / 4 + Math.sin(a + .26) * ry], 1.7 * m, svetlost(kamen, -.6), .7); cara([px, y0, px, y0 + h / 4], 1.5 * m, svetlost(kamen, -.6), .6); }
        x.globalAlpha = 1; x.strokeStyle = css(svetlost(kamen, .16)); x.lineWidth = 6 * m; x.beginPath(); x.ellipse(X, Y - h, R * .99, ry, 0, 0, 7); x.stroke();
        const st = zima ? P.mlha : michej(P.kura[2], P.listi[1], .25); plocha([X - R * 1.3, Y - 116 * m, X + R * 1.3, Y - 116 * m, X + R * .82, Y - 156 * m, X - R * .82, Y - 156 * m], svetlost(st, -.2)); for (let i = 0; i < 44; i++) { const u = r.mezi(-1, 1), f = r(); tah(x, [X + u * R * lerp(.82, 1.22, f), Y - lerp(156, 122, f) * m, X + u * R * lerp(.9, 1.26, f), Y - lerp(148, 118, f) * m, X + u * R * lerp(.95, 1.3, f), Y - lerp(140, 115, f) * m], 6 * m, svetlost(st, r.gauss() * .18 + u * SV.L * .1), r, { alfa: .7 }); } cara([X - R * 1.3, Y - 116 * m, X + R * 1.3, Y - 116 * m], 3 * m, P.kura[0], .8);
        for (const u of [-1, -.4, .4, 1]) trs(X + u * R, Y + ry * 1.2, 24 * m, r, .8);
      }, .5]);
    }
    if (D.has('lavicka')) for (const ii of kolik('lavicka')) {
      const r = nahoda(sp + '|lavicka' + (ii || '')), g = kus('lavicka', ii, 1, r, .26, .62, 66, 62); if (!g) continue; const { X, Y, m } = g, w = 60 * m;
      out.push([Y, () => { stin(X, Y + 2, w, m, r); for (const z of [-1, 1]) { prkno([X + z * w * .8, Y - 12 * m, X + z * w * .8, Y - 62 * m], 6 * m, r); prkno([X + z * w * .84, Y + 3 * m, X + z * w * .82, Y - 26 * m], 7 * m, r); prkno([X + z * w * .7, Y - 8 * m, X + z * w * .7, Y - 26 * m], 5 * m, r, svetlost(drevo, -.2)); } for (const v of [42, 57]) prkno([X - w, Y - v * m, X + w, Y - v * m], 10 * m, r, svetlost(drevo, .08)); plocha([X - w * 1.02, Y - 24 * m, X + w * 1.02, Y - 24 * m, X + w * .94, Y - 33 * m, X - w * .94, Y - 33 * m], svetlost(drevo, .2)); for (const v of [25, 29.5]) prkno([X - w, Y - v * m, X + w, Y - v * m], 5 * m, r, svetlost(drevo, .18)); if (zima) cara([X - w * .97, Y - 31 * m, X + w * .97, Y - 31 * m], 7 * m, P.mlha); for (const u of [-.8, .75]) trs(X + u * w, Y + 5, 20 * m, r, .8); }, .5]);
    }
    if (D.has('ohniste')) for (const ii of kolik('ohniste')) {
      const r = nahoda(sp + '|ohniste' + (ii || '')), g = kus('ohniste', ii, 1, r, .3, .62, 44, 80); if (!g) continue; const { X, Y, m } = g;
      out.push([Y + 8 * m, () => {
        zar(X, Y - 14 * m, 260 * m, [255, 160, 60], .42); x.globalAlpha = .8; x.fillStyle = css(svetlost(P.kura[0], -.1)); x.beginPath(); x.ellipse(X, Y, 40 * m, 12 * m, 0, 0, 7); x.fill();
        const kam = i => { const a = i / 11 * 6.283, px = X + Math.cos(a) * 40 * m, py = Y + Math.sin(a) * 12 * m, R = 8.5 * m * r.mezi(.8, 1.2), b = []; for (let j = 0; j < 8; j++) { const q = j / 8 * 6.283; b.push(px + Math.cos(q) * R * r.mezi(.85, 1.1), py - R * .4 + Math.sin(q) * R * .75 * r.mezi(.85, 1.1)); } balvan(b, r, michej(kamen, [226, 140, 70], .22), 7); }; for (let i = 6; i < 11; i++) kam(i);
        for (const [a, b] of [[-26, 24], [27, -20], [-9, 12]]) prkno([X + a * m, Y + 3 * m, X + b * m * .4, Y - 24 * m], 8 * m, r, svetlost(P.kura[1], .05));
        for (const [v, w, c] of [[78, 23, [226, 74, 28]], [60, 17, [250, 140, 36]], [40, 11, [255, 210, 80]], [22, 6, [255, 248, 200]]]) for (let j = 0; j < 3; j++) { const o = (j - 1) * w * .62 * m, h = v * m * (j === 1 ? 1 : r.mezi(.55, .8)), k2 = r.gauss() * 7 * m; x.globalAlpha = .82; x.fillStyle = css(c); x.beginPath(); x.moveTo(X + o - w * .7 * m, Y - 3 * m); x.bezierCurveTo(X + o - w * 1.05 * m, Y - h * .45, X + o - w * .1 * m + k2, Y - h * .6, X + o + k2, Y - h); x.bezierCurveTo(X + o + w * .25 * m + k2, Y - h * .6, X + o + w * 1.05 * m, Y - h * .4, X + o + w * .7 * m, Y - 3 * m); x.fill(); }
        for (let i = 0; i < 26; i++) { x.globalAlpha = r.mezi(.4, .95); x.fillStyle = 'rgb(255,204,96)'; x.beginPath(); x.arc(X + r.gauss() * 20 * m, Y - r.mezi(60, 180) * m, r.mezi(.8, 2.2) * m, 0, 7); x.fill(); } for (let i = 0; i < 6; i++) kam(i);
      }, .5]);
    }
    if (D.has('lodka')) {
      const r = nahoda(sp + '|lodka'), v = voda ? najdi(r, cesta.jezero ? .1 : .16, cesta.jezero ? Math.max(.14, cesta.jezero.q - .05) : .72, 74, 40, { voda: true }) || najdi(r, .3, .7, 34, 30, { voda: true }) : null, g0 = v || najdi(r, .3, .6, 84, 44), g = umisti('lodka', g0, { vys: 40, zrc: true }) || { X: -1e6, Y: yh, m: 1, z: 1 }, naV = g.rucne ? cesta.vzdal(g.X, g.Y) < -10 && povrch === 'voda' : !!v, { X, Y, z } = g, m = g.m * (cesta.jezero && naV ? 1.15 : .95), w = 78 * m, c = michej(P.zaves[0], drevo, .45);
      out.push([Y + (naV ? 6 * m : 0), () => {
        if (naV) { for (let i = 0; i < 26; i++) { const f = r(), y = Y + 5 * m + f * 26 * m, d = w * (1 - f * .6) * r.mezi(.3, .9); tah(x, [X - d, y, X + r.gauss() * 6, y, X + d, y], 4 * m, svetlost(c, -.55), r, { alfa: .34 * (1 - f) }); } } else stin(X, Y + 3, w, m, r);
        const tr = [X - w, Y - 25 * m]; for (let i = 1; i <= 10; i++) { const t = i / 10; tr.push(X - w + 2 * w * t, Y - 25 * m + Math.sin(Math.PI * t) * 14 * m); } const dn = []; for (let i = 0; i <= 10; i++) { const t = 1 - i / 10; dn.push(X - w * .74 + 1.48 * w * t, Y - 2 * m + Math.sin(Math.PI * t) * 8 * m); }
        { const h = [X - w, Y - 25 * m]; for (let i = 1; i <= 10; i++) { const t = i / 10; h.push(X - w + 2 * w * t, Y - 25 * m - Math.sin(Math.PI * t) * 5 * m); } const p = []; for (let i = tr.length - 2; i >= 0; i -= 2) p.push(tr[i], tr[i + 1]); plocha([...h, ...p], svetlost(P.kura[0], .08)); for (const u of [-.35, .3]) prkno([X + u * w, Y - 28 * m, X + u * w + 2, Y - 13 * m], 9 * m, r); }
        plocha([...tr, ...dn], svetlost(c, -.25)); x.save(); x.clip(); for (let i = 0; i < 46; i++) { const f = r(), u = r.mezi(-1, 1), y = lerp(Y - 20 * m, Y + 6 * m, f) + (1 - u * u) * 8 * m; tah(x, [X + u * w - 20 * m, y - 1.5 * u * m, X + u * w, y, X + u * w + 20 * m, y - 1.5 * u * m], 5 * m, svetlost(c, .16 - f * .42 + u * SV.L * .16 + r.gauss() * .07), r, { alfa: .6 }); } x.restore(); cara(tr, 4.4 * m, svetlost(drevo, .25)); cara(tr.map((v2, i) => i % 2 ? v2 + 9 * m : v2 * .97 + X * .03), 1.4 * m, svetlost(c, -.55), .7);
        prkno([X + z * w * .1, Y - 24 * m, X + z * w * .98, Y + 4 * m], 3.6 * m, r); prkno([X + z * w * .86, Y - 1 * m, X + z * w * 1.12, Y + 8 * m], 8 * m, r); if (naV) for (let i = 0; i < 7; i++) { const a = r.mezi(-1.15, 1.15); cara([X + a * w - 14 * m, Y + 9 * m + r() * 5, X + a * w + 14 * m, Y + 9 * m + r() * 5], 1.5 * m, svetlost(P.mlha, .3), .55); } else trs(X - w * .5, Y + 6, 24 * m, r, 1);
      }, .5]);
    }
    if (D.has('houpacka')) {
      const r = nahoda(sp + '|houpacka'); let nej = null, b = -1e9;      // skoro vodorovná větev dál od kmene, pod ní volno
      const kmeny = k.stromy.map(t => { const S = t.S || (t.S = L.vypestuj(t, s, k, t.jemnost || 1)), v = S.vetve.find(q => !q.gen); return { t, b: v ? v.b : [] }; }), odKmene = (X, y0, y1, py) => { let d = 1e9; for (const { t, b } of kmeny) { if (t.py < py - 4) continue; for (let i = 0; i < b.length; i += 3) if (b[i + 1] > y0 && b[i + 1] < y1) d = Math.min(d, Math.abs(b[i] - X) - b[i + 2]); } return d; };
      for (const t of [...k.stromy].sort((a, c) => c.m - a.m).slice(0, 5)) { const S = t.S || (t.S = L.vypestuj(t, s, k, t.jemnost || 1)); for (const v of S.vetve) if (v.gen && v.gen < 4) for (let i = 6; i < v.b.length - 9; i += 6) { const X = v.b[i], Y = v.b[i + 1], w = v.b[i + 2], dx = Math.abs(X - t.px), vy = (t.py - Y) / t.m; if (w < 3.4 * t.m || X < W * .08 || X > W * .92 || dx < 30 * t.m || vy < 130 || vy > 620) continue; const vol = odKmene(X, Y + 30, t.py, t.py) / t.m; if (vol < 34) continue; const skl = Math.abs(Math.atan((v.b[i + 4] - v.b[i - 2]) / (v.b[i + 3] - v.b[i - 3] || 1e-6))); let c = t.m * 1.4 - skl * 1.2 - Math.abs(vy - 300) / 260 + Math.min(vol, 90) / 90 + r() * .3 - (povrch === 'voda' && cesta.vzdal(X, t.py) < 0 ? .6 : 0); for (const o of k.stromy) if (o !== t && o.py > t.py - 4 && Math.abs(o.px - X) < 70 * o.m) c -= 2; if (c > b) { b = c; nej = { X, Y, t }; } } }
      if (nej) { const { X, Y, t } = nej, m = t.m * 1.15, w = 25 * m, y = t.py - 46 * m, vych = r.pul() * r.mezi(4, 16) * m; mista.push([X, t.py, w * 1.4, 60 * m]); out.push([t.py, () => { stin(X, t.py, w * 1.2, m, r); for (const z of [-1, 1]) { cara([X + z * w * .82, Y, X + vych * .5 + z * w * .84, (Y + y) / 2, X + vych + z * w * .86, y], 3 * m + .5, svetlost(michej(P.kura[1], drevo, .35), 0)); cara([X + z * w * .82 - 4 * m, Y + 1, X + z * w * .82 + 4 * m, Y + 5 * m], 3 * m, P.kura[1]); } prkno([X + vych - w, y, X + vych + w, y + 1.5], 9.5 * m, r, svetlost(drevo, .12)); }, 3]); }
    }
    if (D.has('dvirka')) {
      const r = nahoda(sp + '|dvirka'), t = [...k.stromy].filter(q => q.px > 40 && q.px < W - 40).sort((a, c) => c.m * L.TVARY[c.typ].w * (c.typ === 'smrk' ? .3 : 1) - a.m * L.TVARY[a.typ].w * (a.typ === 'smrk' ? .3 : 1))[0];
      if (t) { const S = t.S || (t.S = L.vypestuj(t, s, k, t.jemnost || 1)), v = S.vetve.find(q => !q.gen), vm = p => { const i = Math.min(v.b.length / 3 - 1, Math.max(0, p)); return [v.b[i * 3], v.b[i * 3 + 1], v.b[i * 3 + 2]]; }, i1 = Math.max(1, Math.round(v.b.length / 3 * .16)), [cx, , pw] = vm(i1), w = mez(pw * .5, 5, 34), h = w * 2.5, X = lerp(t.px, cx, .5), Y = t.py + 2 * t.m, dv = svetlost(michej(P.listi[1], drevo, .3), -.05);
        out.push([t.py + 1.5, () => {
          const tvar = (g) => { x.beginPath(); x.moveTo(X - w * g, Y); x.lineTo(X - w * g, Y - h * .62); x.quadraticCurveTo(X - w * g, Y - h * (.62 + .38 * g), X, Y - h * (.62 + .38 * g)); x.quadraticCurveTo(X + w * g, Y - h * (.62 + .38 * g), X + w * g, Y - h * .62); x.lineTo(X + w * g, Y); x.closePath(); }; zar(X, Y - h * .5, h * 1.5, [255, 196, 96], .4);
          x.globalAlpha = 1; x.fillStyle = css(svetlost(P.kura[0], -.2)); tvar(1.2); x.fill(); x.strokeStyle = css(svetlost(P.kura[4], .05)); x.lineWidth = w * .16; tvar(1.1); x.stroke(); x.fillStyle = css(dv); tvar(.95); x.fill(); x.save(); x.clip(); for (let i = 0; i < 6; i++) { const a = X - w + (i + .5) * w / 3; tah(x, [a, Y, a + r.gauss(), Y - h * .5, a, Y - h], w * .3, svetlost(dv, r.gauss() * .16), r, { alfa: .7 }); if (i) cara([a - w / 6, Y, a - w / 6, Y - h], Math.max(.5, w * .035), svetlost(dv, -.6), .7); } x.restore();
          for (const v2 of [.2, .62]) cara([X - w * .9, Y - h * v2, X + w * .3, Y - h * v2], w * .09, P.kura[0], .85); x.globalAlpha = 1; x.fillStyle = 'rgb(255,226,140)'; x.beginPath(); x.arc(X, Y - h * .68, w * .3, 0, 7); x.fill(); cara([X - w * .3, Y - h * .68, X + w * .3, Y - h * .68], w * .06, P.kura[0]); cara([X, Y - h * .68 - w * .3, X, Y - h * .68 + w * .3], w * .06, P.kura[0]); x.fillStyle = 'rgb(236,190,90)'; x.beginPath(); x.arc(X + w * .62, Y - h * .36, w * .1, 0, 7); x.fill();
          const lx = X + w * 1.75, ly = Y - h * .72; cara([X + w * 1.15, ly - w * .35, lx, ly - w * .35, lx, ly - w * .1], w * .08, P.kura[0]); zar(lx, ly + w * .15, w * 2.2, [255, 206, 110], .75); x.globalAlpha = 1; x.fillStyle = 'rgb(255,238,186)'; x.fillRect(lx - w * .14, ly - w * .1, w * .28, w * .5); x.strokeStyle = css(P.kura[0]); x.lineWidth = w * .06; x.strokeRect(lx - w * .14, ly - w * .1, w * .28, w * .5);
          for (let i = 0; i < 3; i++) { const sw = w * (1.3 + i * .25), y = Y + i * w * .3; plocha([X - sw, y, X + sw, y, X + sw * 1.05, y + w * .28, X - sw * 1.05, y + w * .28], svetlost(kamen, .08 - i * .06)); cara([X - sw * 1.05, y + w * .28, X + sw * 1.05, y + w * .28], w * .06, svetlost(kamen, -.6), .8); }
        }, 1]); }
    }
    return out;
  }
  return { nebe: nebeKresli, vyhled, doplnky, najdi, okna, kus, pruhled, cara, plocha, zjemni, prkno, zar, stin, balvan, osa, pul, mer, drevo, kamen };
};
})(typeof self !== 'undefined' ? self : globalThis);
