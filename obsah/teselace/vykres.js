/* Teselace – výkres ve formátu pantograf/sablona.js ({W, H, prvky}; kreslí PANTO_SAB.svgStrana / pdfStranky):
   1. strana = přehled shluku s čísly dílků, tabulka (plochy, vůle, barvy, počty) a měřítko;
   další strany = ŠABLONA 1:1 (řezné čáry skládanky, sdílené hrany jednou) rozdělená na listy A4 s křížky na přiložení.
   Bez DOM, běží i v node. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.TESEL;
  const fmt = (x, d = 1) => K.fmt(x, d);
  const W = 297, H = 210, OK = 10;

  /** Ořez úsečky na obdélník (Liang–Barsky) → [a, b] nebo null. */
  function orezUsecku(a, b, x0, y0, x1, y1) {
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    for (const [pp, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
      if (Math.abs(pp) < 1e-12) { if (q < 0) return null; continue; }
      const r = q / pp;
      if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
    }
    return [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
  }
  function radkyTabulky(p, o, model) {
    const r = [['Druh', K.NAZVY.druh[p.druh]]];
    if (p.druh === 'escher') r.push(['Mřížka a symetrie', `${K.NAZVY.mrizka[p.escher.mrizka]} (${o.zaklad.def.sym})`], ['Plocha dílku = buňky', `${fmt(Math.abs(o.zaklad.plochaDilku), 1)} = ${fmt(o.plochaBunky, 1)} mm²`]);
    else if (p.druh === 'pravidelne') r.push(['Dláždění', K.NAZVY.pravidelne[p.pravidelne.typ]], ['Hrana', `${fmt(p.pravidelne.a, 1)} mm`]);
    else if (p.druh === 'aperiodicke') r.push(['Dláždění', K.NAZVY.aperiodicke[p.aperiodicke.typ]]);
    else if (p.druh === 'sada') r.push(['Sada', K.NAZVY.sada[p.sada.typ]], ['Plocha oblasti', o.plochaOblasti ? `${fmt(o.plochaOblasti, 0)} mm²` : '–']);
    r.push(['Dílků · tvarů · barev', `${o.shluk.length} · ${o.tridy.length} · ${o.pocetBarev}`]);
    r.push(['Součet ploch dílků', `${fmt(o.plochaShluku, 0)} mm² (odpad 0 %)`]);
    for (const t of o.tridy.slice(0, 6)) r.push([`  ${t.nazev} (${t.ks}×)`, `${fmt(t.plocha, 1)} mm²`]);
    if (o.tridy.length > 6) r.push(['  …', `${o.tridy.length - 6} dalších tvarů`]);
    r.push(['Tloušťka · vůle', `${fmt(p.dilky.tl, 1)} mm · ${fmt(p.dilky.vule, 2)} mm (obrys −${fmt(p.dilky.vule / 2, 2)})`]);
    if (p.dilky.hrana !== 'zadna') r.push(['Horní hrana', `${K.NAZVY.hrana[p.dilky.hrana]} ${fmt(p.dilky.hranaMm, 1)} mm`]);
    if (p.dilky.magnety) r.push(['Magnety', `Ø ${fmt(p.dilky.magnetD, 1)} × ${fmt(p.dilky.magnetH, 1)} mm, kapsa +${fmt(p.dilky.magnetVule, 2)}`]);
    if (model) { const V = model.dily.reduce((s, d) => s + d.objem * (d.ks || 1), 0); r.push(['Objem (vše)', `${fmt(V / 1000, 1)} cm³`]); }
    return r;
  }
  function stranky(p, o, model, meta = {}) {
    const out = [];
    // ---------- 1. přehled
    {
      const P = [], cara = (b, s = 0.3, z = false, d) => P.push({ t: 'l', b, s, z, d });
      const text = (x, y, txt, h = 2.6, a = 'l', b = false) => P.push({ t: 'txt', x, y, h, txt: String(txt), a, b, rot: 0 });
      cara([[8, 8], [W - 8, 8], [W - 8, H - 8], [8, H - 8]], 0.4, true);
      text(12, 15, `${p.nazev || 'Teselace'} – přehled`, 4.2, 'l', true);
      text(W - 12, 15, meta.datum || '', 2.6, 'r');
      const B = o.oblast ? K.T.obal(o.oblast) : o.obalShluku, bx = 14, by = 22, bw = 170, bh = 160;
      const M = Math.min(bw / Math.max(1, B[2] - B[0]), bh / Math.max(1, B[3] - B[1]));
      const X = x => bx + (x - B[0]) * M + (bw - (B[2] - B[0]) * M) / 2, Y = y => by + (B[3] - y) * M + (bh - (B[3] - B[1]) * M) / 2;
      if (o.oblast) cara(o.oblast.map(q => [X(q[0]), Y(q[1])]), 0.2, true, 'c');
      for (const d of o.shluk) {
        cara(d.poly.map(q => [X(q[0]), Y(q[1])]), 0.3, true);
        const tr = o.tridy[d.tr], c = tr && tr.stredVepsany ? K.T.iso.bod(d.M, tr.stredVepsany) : d.c;
        text(X(c[0]), Y(c[1]) + 1, p.druh === 'kalibrace' ? fmt(d.vule, 2) : d.cislo, 2.6, 'c', true);
      }
      text(bx, by + bh + 7, `Přehled – M 1:${fmt(1 / M, 2)} · čísla = ražená zespodu (zrcadlově)`, 2.3);
      let y = 26;
      const xT = 192;
      for (const [a, b] of radkyTabulky(p, o, model)) { text(xT, y, a, 2.4); text(W - 12, y, b, 2.4, 'r', true); cara([[xT, y + 1.3], [W - 12, y + 1.3]], 0.1); y += 5.4; }
      const mx = xT, my = H - 30;
      cara([[mx, my], [mx + 50, my]], 0.5);
      for (let k = 0; k <= 5; k++) cara([[mx + 10 * k, my - (k % 5 ? 1.2 : 2.5)], [mx + 10 * k, my]], 0.3);
      text(mx, my + 4, 'měřítko 50 mm – tisk na 100 %', 2.2);
      text(12, H - 11, `Šablona 1:1 na dalších listech (${meta.listu || 0}) – přiložte listy podle křížků. Hodnoty materiálů typické – ověřit (${K.AKTUALIZACE}).`, 2.2);
      out.push({ W, H, prvky: P });
    }
    // ---------- listy 1:1
    const cary = K.rezneCary(o), B = [Infinity, Infinity, -Infinity, -Infinity];
    for (const c of cary) for (const q of c) { B[0] = Math.min(B[0], q[0]); B[1] = Math.min(B[1], q[1]); B[2] = Math.max(B[2], q[0]); B[3] = Math.max(B[3], q[1]); }
    const sw = W - 2 * OK - 10, sh = H - 2 * OK - 16;   // užitečná plocha listu
    const nx = Math.max(1, Math.ceil((B[2] - B[0]) / sw)), ny = Math.max(1, Math.ceil((B[3] - B[1]) / sh));
    if (nx * ny > 24) return out;   // příliš velké – jen přehled
    const ox = B[0] - (nx * sw - (B[2] - B[0])) / 2, oy = B[3] + (ny * sh - (B[3] - B[1])) / 2;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const P = [], cara = (b, s = 0.3, z = false, d) => P.push({ t: 'l', b, s, z, d });
      const text = (x, y, txt, h = 2.6, a = 'l', b = false) => P.push({ t: 'txt', x, y, h, txt: String(txt), a, b, rot: 0 });
      const x0 = ox + i * sw, x1 = x0 + sw, y1 = oy - j * sh, y0 = y1 - sh;
      const X = x => OK + 5 + (x - x0), Y = y => OK + 11 + (y1 - y);
      text(OK + 2, OK + 4, `${p.nazev || 'Teselace'} – šablona 1:1, list ${j * nx + i + 1} / ${nx * ny} (řádek ${j + 1}, sloupec ${i + 1})`, 2.8, 'l', true);
      for (const c of cary) for (let k = 1; k < c.length; k++) {
        const s = orezUsecku(c[k - 1], c[k], x0, y0, x1, y1);
        if (s) cara([[X(s[0][0]), Y(s[0][1])], [X(s[1][0]), Y(s[1][1])]], 0.25);
      }
      for (const d of o.shluk) {
        const tr = o.tridy[d.tr], c = tr && tr.stredVepsany ? K.T.iso.bod(d.M, tr.stredVepsany) : d.c;
        if (c[0] > x0 && c[0] < x1 && c[1] > y0 && c[1] < y1) text(X(c[0]), Y(c[1]) + 1.2, p.druh === 'kalibrace' ? fmt(d.vule, 2) : d.cislo, 3.4, 'c', true);
      }
      // rám listu a křížky na přiložení
      cara([[X(x0), Y(y1)], [X(x1), Y(y1)], [X(x1), Y(y0)], [X(x0), Y(y0)]], 0.15, true, 'c');
      for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) { cara([[X(x) - 4, Y(y)], [X(x) + 4, Y(y)]], 0.25); cara([[X(x), Y(y) - 4], [X(x), Y(y) + 4]], 0.25); }
      const mx = W - OK - 62, my = H - OK - 2;
      cara([[mx, my], [mx + 50, my]], 0.4); cara([[mx, my - 2], [mx, my]], 0.3); cara([[mx + 50, my - 2], [mx + 50, my]], 0.3);
      text(mx + 52, my, '50 mm', 2.2);
      out.push({ W, H, prvky: P });
    }
    out[0].prvky.forEach(e => { if (e.t === 'txt' && /na dalších listech/.test(e.txt)) e.txt = e.txt.replace(/\(\d+\)/, `(${out.length - 1})`); });
    return out;
  }

  /** Plakát / omalovánky ve vektorovém PDF: dílky s výplní (paleta) a obrysem, vnitřní kresba; výřez ob (svět) na stránku. */
  function plakatPdf(jsPDF, v, ob, format = 'a3', nazev = 'Teselace') {
    const [W, H] = format === 'a4' ? [297, 210] : [420, 297], m = 10;
    const doc = new jsPDF({ unit: 'mm', format, orientation: 'l' });
    doc.setProperties({ title: nazev, creator: 'Teselace' });
    const k = Math.min((W - 2 * m) / (ob[2] - ob[0]), (H - 2 * m) / (ob[3] - ob[1]));
    const ox = (W - (ob[2] - ob[0]) * k) / 2, oy = (H - (ob[3] - ob[1]) * k) / 2;
    const X = q => ox + (q[0] - ob[0]) * k, Y = q => oy + (ob[3] - q[1]) * k;
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    doc.rect(ox, oy, (ob[2] - ob[0]) * k, (ob[3] - ob[1]) * k, null); doc.clip(); doc.discardPath();
    doc.setLineJoin('round'); doc.setLineCap('round');
    const p = v.p, lw = Math.max(0.15, p.grafika.obrys * 0.16);
    for (const d of v.dilky) {
      const P = d.poly, seg = [];
      for (let i = 1; i < P.length; i++) seg.push([X(P[i]) - X(P[i - 1]), Y(P[i]) - Y(P[i - 1])]);
      const c = v.omalovanky ? [255, 255, 255] : rgb(v.paleta[(d.barva || 0) % v.paleta.length]);
      doc.setFillColor(c[0], c[1], c[2]); doc.setDrawColor(17, 17, 17); doc.setLineWidth(lw);
      doc.lines(seg, X(P[0]), Y(P[0]), [1, 1], 'FD', true);
      if (p.grafika.kresba && d.kresba && (d.t === undefined || d.t > 0.3)) {
        const kc = v.omalovanky ? [17, 17, 17] : c.map(x => Math.round(x * 0.38));
        doc.setDrawColor(kc[0], kc[1], kc[2]); doc.setFillColor(kc[0], kc[1], kc[2]); doc.setLineWidth(Math.max(0.2, p.kresba.sirka * k * 0.6));
        for (const C of d.kresba.cary) { const sg = []; for (let i = 1; i < C.length; i++) sg.push([X(C[i]) - X(C[i - 1]), Y(C[i]) - Y(C[i - 1])]); if (sg.length) doc.lines(sg, X(C[0]), Y(C[0]), [1, 1], 'S', false); }
        for (const b of d.kresba.body) doc.circle(X(b), Y(b), Math.max(0.3, b[2] * k), 'F');
      }
    }
    return doc;
  }

  const API = { stranky, orezUsecku, radkyTabulky, plakatPdf };
  if (uzel) module.exports = API; else window.TESEL_VYK = API;
})();
