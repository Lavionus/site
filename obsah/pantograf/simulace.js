/* Pantograf – simulace kreslení (bez DOM, běží i v node).
   Kotva O v počátku, list na konci ramene leží podél osy +x (PANTO.umisteni). Předloha = tahy [[x, y]…] v mm (svět).
   ramce(p, o, k) → {P, C} obdélníky listů {x0, x1, y0, y1}; vzor(id, ramec, text) → tahy vybraného vzoru;
   simuluj(p, o, z, tahy, smer, loket) → {snimky, vystup, mimo, celkem, pomer}; svgTahu / pdfTahu – export výsledku 1:1. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.PANTO;
  const PI = uzel ? require('./pismo.js') : window.PANTO_PISMO;
  const fmt = K.fmt;

  /** Listy: P = na konci ramene (dosah tužky pro poměr k), C = u hrotu (P / k). */
  function ramce(p, o, k) {
    const r = K.rozsah(p, o, k);
    const r0 = r.ok ? r.r0 : o.L * 0.3, r1 = r.ok ? r.r1 : o.L * 1.6;
    const u = K.umisteni(o.list[0], o.list[1], r0, r1);
    const P = { x0: u.x0, x1: u.x0 + u.rad, y0: -u.tan / 2, y1: u.tan / 2 };
    const C = { x0: P.x0 / k, x1: P.x1 / k, y0: P.y0 / k, y1: P.y1 / k };
    return { P, C, rozsah: r, umisteni: u };
  }
  /** Vzory předlohy (tahy) vepsané do 80 % rámce. */
  function vzor(id, R, txt) {
    let tahy = [];
    const kruh = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(2 * Math.PI * i / n));
    if (id === 'hvezda') tahy = [Array.from({ length: 11 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.4 : 1; return [r * Math.cos(a), r * Math.sin(a)]; })];
    else if (id === 'domek') tahy = [[[-0.8, -1], [0.8, -1], [0.8, 0.2], [-0.8, 0.2], [-0.8, -1]], [[-1, 0.1], [0, 1], [1, 0.1]], [[-0.5, -1], [-0.5, -0.4], [-0.15, -0.4], [-0.15, -1]], [[0.2, -0.5], [0.55, -0.5], [0.55, -0.15], [0.2, -0.15], [0.2, -0.5]]];
    else if (id === 'spirala') tahy = [Array.from({ length: 361 }, (_, i) => { const a = i / 360 * 6 * Math.PI, r = i / 360; return [r * Math.cos(a), r * Math.sin(a)]; })];
    else if (id === 'srdce') tahy = [kruh(160, a => [16 * Math.sin(a) ** 3 / 17, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17 + 0.1])];
    else if (id === 'ruze') tahy = [kruh(360, a => [Math.cos(3 * a) * Math.cos(a), Math.cos(3 * a) * Math.sin(a)])];
    else if (id === 'mrizka') {
      for (let i = 0; i <= 4; i++) { const s = -1 + i / 2; tahy.push([[-1, s], [1, s]]); tahy.push([[s, -1], [s, 1]]); }
      tahy.push(kruh(96, a => [Math.cos(a), Math.sin(a)]));
    } else if (id === 'text') {
      const tx = PI.text(String(txt || 'PANTOGRAF').slice(0, 40) || 'PANTOGRAF', 6);
      tahy = tx.cary.map(l => l.map(([x, y]) => [x, y]));
    }
    return vepis(tahy, R, 0.8);
  }
  /** Tahy zvětšené a posunuté do rámce (podíl plochy podil, zachová poměr stran). */
  function vepis(tahy, R, podil = 0.8) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const t of tahy) for (const [x, y] of t) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (!(x1 > x0) && !(y1 > y0)) return [];
    const s = podil * Math.min((R.x1 - R.x0) / Math.max(x1 - x0, 1e-9), (R.y1 - R.y0) / Math.max(y1 - y0, 1e-9));
    const cx = (R.x0 + R.x1) / 2, cy = (R.y0 + R.y1) / 2, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    return tahy.map(t => t.map(([x, y]) => [cx + (x - mx) * s, cy + (y - my) * s]));
  }
  /** Zhustí tah na kroky nejvýš krok mm. */
  function prevzorkuj(tah, krok = 1) {
    const out = [];
    for (let i = 0; i < tah.length; i++) {
      if (!i) { out.push(tah[0]); continue; }
      const a = tah[i - 1], b = tah[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / krok));
      for (let j = 1; j <= n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
    }
    return out;
  }
  /** Přehraje předlohu: hrot (v C při zvětšení, v P při zmenšení) projde tahy, tužka kreslí. Body mimo dosah nebo se srážkou se nekreslí. */
  function simuluj(p, o, z, tahy, smer = 'zvetsit', loket = 1, krok = 1) {
    const kde = smer === 'zmensit' ? 'P' : 'C', snimky = [], vystup = [];
    let mimo = 0, celkem = 0, pred = null;
    const bbI = [Infinity, Infinity, -Infinity, -Infinity], bbO = [Infinity, Infinity, -Infinity, -Infinity];
    tahy.forEach((tah, ti) => {
      let akt = null;
      for (const T of prevzorkuj(tah, krok)) {
        celkem++;
        const X = K.inverzni(o, z, T, kde, loket, pred);
        const ok = !!(X && X.C && !K.kolize(p, o, X).length);
        const pero = X ? (kde === 'C' ? X.P : X.C) : null;
        snimky.push({ X, T, pero, ok, tah: ti });
        if (ok) {
          pred = X;
          if (!akt) { akt = []; vystup.push(akt); }
          akt.push(pero);
          bbI[0] = Math.min(bbI[0], T[0]); bbI[1] = Math.min(bbI[1], T[1]); bbI[2] = Math.max(bbI[2], T[0]); bbI[3] = Math.max(bbI[3], T[1]);
          bbO[0] = Math.min(bbO[0], pero[0]); bbO[1] = Math.min(bbO[1], pero[1]); bbO[2] = Math.max(bbO[2], pero[0]); bbO[3] = Math.max(bbO[3], pero[1]);
        } else { mimo++; akt = null; if (X) pred = X; }
      }
    });
    const di = Math.hypot(bbI[2] - bbI[0], bbI[3] - bbI[1]), dov = Math.hypot(bbO[2] - bbO[0], bbO[3] - bbO[1]);
    return { snimky, vystup: vystup.filter(t => t.length > 1), mimo, celkem, pomer: di > 1e-6 ? dov / di : null, kde };
  }
  /** SVG výsledku v měřítku 1:1 na listu R (svět → list: x − x0, y1 − y). */
  function svgTahu(tahy, R, popis) {
    const Wl = R.x1 - R.x0, Hl = R.y1 - R.y0, n = x => (Math.round(x * 100) / 100).toString();
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${n(Wl)}mm" height="${n(Hl)}mm" viewBox="0 0 ${n(Wl)} ${n(Hl)}">`;
    if (popis) s += `<desc>${String(popis).replace(/[<&]/g, '')}</desc>`;
    s += `<rect width="${n(Wl)}" height="${n(Hl)}" fill="#fff"/>`;
    for (const t of tahy) if (t.length > 1) s += `<polyline fill="none" stroke="#000" stroke-width="0.4" stroke-linecap="round" stroke-linejoin="round" points="${t.map(([x, y]) => n(x - R.x0) + ',' + n(R.y1 - y)).join(' ')}"/>`;
    return s + '</svg>';
  }
  /** PDF výsledku 1:1, stránka = list R. */
  function pdfTahu(jsPDF, tahy, R, nazev) {
    const Wl = R.x1 - R.x0, Hl = R.y1 - R.y0;
    const doc = new jsPDF({ unit: 'mm', format: [Math.max(Wl, Hl), Math.min(Wl, Hl)], orientation: Wl >= Hl ? 'l' : 'p' });
    doc.setProperties({ title: nazev || 'Pantograf', creator: 'Pantograf – simulace' });
    doc.setLineWidth(0.4); doc.setDrawColor(0, 0, 0);
    for (const t of tahy) {
      if (t.length < 2) continue;
      const seg = []; for (let i = 1; i < t.length; i++) seg.push([t[i][0] - t[i - 1][0], -(t[i][1] - t[i - 1][1])]);
      doc.lines(seg, t[0][0] - R.x0, R.y1 - t[0][1], [1, 1], 'S', false);
    }
    return doc;
  }
  const popisRamce = R => `${fmt(R.x1 - R.x0, 0)} × ${fmt(R.y1 - R.y0, 0)} mm`;

  const API = { ramce, vzor, vepis, prevzorkuj, simuluj, svgTahu, pdfTahu, popisRamce };
  if (uzel) module.exports = API; else window.PANTO_SIM = API;
})();
