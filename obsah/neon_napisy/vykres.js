/* ============================================================
   neon_napisy/vykres.js – výkres 1:1: šablona trasy pásku, drážek a otvorů (vrtání do zdi, kontrola).
   primitiva(p, tr, model) → {prvky, obal}; prvky = {typ: 'cara'|'kruh'|'text', …} v mm (y nahoru)
   svg(p, tr, model, meta) → text SVG 1:1 (rozměry v mm)
   pdf(jsPDF, p, tr, model, {pismo, meta}) → dokument A4 na výšku, dlaždice s přesahem, značky soutisku
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const N = uzel ? require('./jadro.js') : window.NEON;
  const f = (x, d = 1) => N.fmt(x, d);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const BARVY = ['#c62828', '#1565c0', '#2e7d32', '#6a1b9a', '#ef6c00', '#00838f', '#5d4037', '#ad1457'];

  function primitiva(p, tr, model) {
    const P = [];
    const cara = (body, o = {}) => P.push(Object.assign({ typ: 'cara', body, uzavrena: false, barva: '#000', tl: 0.25 }, o));
    const kruh = (x, y, r, o = {}) => P.push(Object.assign({ typ: 'kruh', x, y, r, barva: '#000', tl: 0.25 }, o));
    const text = (x, y, s, o = {}) => P.push(Object.assign({ typ: 'text', x, y, text: s, vel: 3, barva: '#000', zarovnani: 'left' }, o));
    const kriz = (x, y, r, o = {}) => { cara([[x - r, y], [x + r, y]], o); cara([[x, y - r], [x, y + r]], o); };
    if (model) {
      for (const b of model.deskaPolys) cara(b, { uzavrena: true, tl: 0.35 });
      for (const b of model.vnejsiPolys) cara(b, { uzavrena: true, tl: 0.2, barva: '#555' });
      for (const b of model.drazkaPolys) cara(b, { uzavrena: true, tl: 0.15, barva: '#888', carky: [1.2, 0.8] });
      // kabelový kanál na zádech
      if (model.kabel) for (const c of model.kabel.trasa.concat(model.vyvod ? [model.vyvod] : [])) cara(c, { tl: 0.2, barva: '#777', carky: [3, 1.5] });
      for (const d of (model.kabel ? model.kabel.diry : [])) { kruh(d.x, d.y, d.d / 2, { tl: 0.25, barva: '#444' }); kriz(d.x, d.y, d.d / 2 + 1.5, { tl: 0.12, barva: '#444' }); }
      for (const q of model.otvory) {
        if (q.druh === 'Klíčová dírka') {
          kruh(q.x, q.y, q.D / 2, { tl: 0.3 });
          cara([[q.x - q.d / 2, q.y], [q.x - q.d / 2, q.y + q.slot], [q.x + q.d / 2, q.y + q.slot], [q.x + q.d / 2, q.y]], { tl: 0.3 });
          kriz(q.x, q.y + q.slot, 6, { tl: 0.18, barva: '#c62828' });
          text(q.x + 7, q.y + q.slot + 1.5, t('šroub zde') + ` (Ø ${f(q.d - 0.3)})`, { vel: 2.6, barva: '#c62828' });
        } else {
          kruh(q.x, q.y, q.d / 2, { tl: 0.3 });
          if (q.D > q.d + 0.1) kruh(q.x, q.y, q.D / 2, { tl: 0.15, carky: [1, 0.6] });
          kriz(q.x, q.y, Math.max(q.D / 2, q.d / 2) + 4, { tl: 0.18, barva: '#c62828' });
          text(q.x + q.D / 2 + 3, q.y + 1.5, `${t(q.druh)} Ø ${f(q.d)}`, { vel: 2.6, barva: '#c62828' });
        }
      }
      for (const s of model.sloupky || []) { kruh(s.x, s.y, s.r, { tl: 0.15, barva: '#555', carky: [1, 0.6] }); kriz(s.x, s.y, s.r + 2, { tl: 0.15, barva: '#c62828' }); }
      // řezy dělení a čísla dílů
      const d = model.deleni, ob = model.obal;
      if (d) {
        for (const c of d.rezyX) cara(N.caraRezu(c, 0, d.zuby || [], ob), { tl: 0.25, barva: '#1565c0', carky: [6, 1.5, 1, 1.5] });
        for (const c of d.rezyY) cara(N.caraRezu(c, 1, d.zuby || [], ob), { tl: 0.25, barva: '#1565c0', carky: [6, 1.5, 1, 1.5] });
      }
      for (const dl of model.dily) if (dl.jm && !dl.sloupek && p.druh === 'deska') {
        const cx = (dl.obal[0] + dl.obal[3]) / 2, cy = (dl.obal[1] + dl.obal[4]) / 2;
        text(cx, cy, t('díl') + ' ' + dl.jm, { vel: 6, barva: '#1565c0', zarovnani: 'center' });
      }
    }
    // trasy pásku, čísla segmentů, šipka směru
    tr.segmenty.forEach((s, i) => {
      const bar = BARVY[i % BARVY.length];
      cara(s.body, { uzavrena: s.uzavrena, tl: 0.45, barva: bar });
      const a = s.body[0], b = s.body[Math.min(s.body.length - 1, 6)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
      const hrot = [a[0] + ux * 5, a[1] + uy * 5];
      cara([[hrot[0] - ux * 2.5 - uy * 1.5, hrot[1] - uy * 2.5 + ux * 1.5], hrot, [hrot[0] - ux * 2.5 + uy * 1.5, hrot[1] - uy * 2.5 - ux * 1.5]], { tl: 0.4, barva: bar });
      kruh(a[0], a[1], 1.2, { tl: 0.4, barva: bar });
      text(a[0] - uy * 4 - 1.5, a[1] + ux * 4 - 1, String(s.cislo || i + 1), { vel: 3.6, barva: bar });
    });
    if (tr.kalibrace) for (const s of tr.segmenty) {
      const b = s.body, dole = b.reduce((m, q) => (q[1] < m[1] ? q : m), b[0]);
      if (s.oblouk) { text(0, dole[1] - 9, `R ${f(s.oblouk)}`, { vel: 2.6, zarovnani: 'center' }); continue; }
      text(dole[0], dole[1] - 11, `${s.vule >= 0 ? '+' : ''}${f(s.vule, 2)}`, { vel: 2.6, zarovnani: 'center' });
      text(dole[0], dole[1] - 14.5, `= ${f(p.pasek.sirka + s.vule, 2)}`, { vel: 2.2, zarovnani: 'center', barva: '#555' });
    }
    for (const k of tr.rozbor.kriticke) kruh(k.x, k.y, 3, { tl: 0.35, barva: '#e53935' });
    for (const k of tr.rozbor.blizko) kruh(k.x, k.y, 2.5, { tl: 0.3, barva: '#fb8c00', carky: [0.8, 0.6] });
    // obal
    const ob = [Infinity, Infinity, -Infinity, -Infinity];
    for (const q of P) {
      const body = q.typ === 'cara' ? q.body : q.typ === 'kruh' ? [[q.x - q.r, q.y - q.r], [q.x + q.r, q.y + q.r]] : [[q.x, q.y]];
      for (const [x, y] of body) { ob[0] = Math.min(ob[0], x); ob[1] = Math.min(ob[1], y); ob[2] = Math.max(ob[2], x); ob[3] = Math.max(ob[3], y); }
    }
    return { prvky: P, obal: ob };
  }
  function popisRadky(p, tr, meta) {
    const e = p.druh !== 'kalibrace' && tr.segmenty.length ? N.napajeni(p, tr.segmenty) : null;
    const r = [`${p.nazev || t('Světelný nápis')} – ${t('šablona 1:1')}`];
    r.push(`${t('Pásek')} ${f(p.pasek.sirka)} × ${f(p.pasek.vyska)} mm, ${f(p.pasek.napeti, 0)} V, ${t('drážka')} ${f(p.pasek.sirka + p.kanal.vule, 2)} mm` + (e ? ` · ${e.kusu} ${t('kusů')}, ${f(e.L, 2)} m, ${f(e.P, 1)} W` : ''));
    r.push(t('Pohled zepředu (na líc). Barevně trasa pásku: kolečko = začátek, číslo = pořadí segmentu. Červený křížek = otvor do zdi.'));
    if (meta && meta.datum) r.push(`${t('Vytištěno')} ${meta.datum} · ${t('zkontrolujte měřítko podle čtverce 50 mm')}`);
    return r;
  }

  /* ---------------- SVG ---------------- */
  function svg(p, tr, model, meta = {}) {
    const { prvky, obal } = primitiva(p, tr, model);
    const m = 12, hlav = 26;
    const x0 = obal[0] - m, y1 = obal[3] + m;
    const W = Math.max(120, obal[2] - obal[0] + 2 * m), H = obal[3] - obal[1] + 2 * m + hlav;
    const X = x => (x - x0).toFixed(2), Y = y => (y1 - y + hlav).toFixed(2);
    const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(1)}mm" height="${H.toFixed(1)}mm" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}" font-family="Liberation Sans, Arial, sans-serif">`,
      `<rect width="100%" height="100%" fill="#fff"/>`];
    popisRadky(p, tr, meta).forEach((r, i) => o.push(`<text x="4" y="${6 + i * 4.6}" font-size="${i ? 3 : 4.2}" fill="#000"${i ? '' : ' font-weight="bold"'}>${esc(r)}</text>`));
    for (const q of prvky) {
      const da = q.carky ? ` stroke-dasharray="${q.carky.join(' ')}"` : '';
      if (q.typ === 'cara') o.push(`<${q.uzavrena ? 'polygon' : 'polyline'} points="${q.body.map(([x, y]) => X(x) + ',' + Y(y)).join(' ')}" fill="none" stroke="${q.barva}" stroke-width="${q.tl}"${da} stroke-linejoin="round"/>`);
      else if (q.typ === 'kruh') o.push(`<circle cx="${X(q.x)}" cy="${Y(q.y)}" r="${q.r.toFixed(2)}" fill="none" stroke="${q.barva}" stroke-width="${q.tl}"${da}/>`);
      else o.push(`<text x="${X(q.x)}" y="${Y(q.y)}" font-size="${q.vel}" fill="${q.barva}" text-anchor="${q.zarovnani === 'center' ? 'middle' : 'start'}">${esc(q.text)}</text>`);
    }
    // měřítko 50 mm
    const sx = 4, sy = H - 6;
    o.push(`<path d="M${sx} ${sy} h50 M${sx} ${sy - 2} v4 M${sx + 50} ${sy - 2} v4" stroke="#000" stroke-width="0.3" fill="none"/><text x="${sx + 25}" y="${sy - 2.5}" font-size="2.8" text-anchor="middle">50 mm</text>`);
    o.push('</svg>');
    return o.join('\n');
  }

  /* ---------------- PDF: A4 dlaždice 1:1 ---------------- */
  /** Rozvržení dlaždic A4 na výšku: tisknutelná plocha 210 − 2·okraj, přesah mezi listy. */
  function dlazdice(obal, o = {}) {
    const okr = o.okraj || 10, pres = o.presah || 10;
    const sw = 210 - 2 * okr, sh = 297 - 2 * okr - 14;   // 14 mm na hlavičku
    const W = obal[2] - obal[0] + 10, H = obal[3] - obal[1] + 10;
    const nx = Math.max(1, Math.ceil((W - pres) / (sw - pres))), ny = Math.max(1, Math.ceil((H - pres) / (sh - pres)));
    const listy = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      listy.push({ i, j, x0: obal[0] - 5 + i * (sw - pres), y1: obal[3] + 5 - j * (sh - pres), sw, sh, okr });
    }
    return { nx, ny, listy, sw, sh, okr, pres };
  }
  function pdf(jsPDF, p, tr, model, o = {}) {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    let uni = false;
    if (o.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', o.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    const bez = s => (uni ? s : String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[–—]/g, '-').replace(/[×]/g, 'x'));
    const { prvky, obal } = primitiva(p, tr, model);
    const D = dlazdice(obal, o);
    const rgb = h => { if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; };
    D.listy.forEach((L, n) => {
      if (n) doc.addPage();
      const ox = L.okr, oy = L.okr + 14;
      const X = x => x - L.x0 + ox, Y = y => L.y1 - y + oy;
      const vidi = (x, y) => x >= L.x0 - 2 && x <= L.x0 + L.sw + 2 && y <= L.y1 + 2 && y >= L.y1 - L.sh - 2;
      // hlavička
      doc.setTextColor(0); doc.setFontSize(10);
      doc.text(bez(`${p.nazev || t('Světelný nápis')} – ${t('šablona 1:1')} – ${t('list')} ${String.fromCharCode(65 + L.j)}${L.i + 1} (${n + 1}/${D.listy.length})`), ox, L.okr + 4);
      doc.setFontSize(7);
      doc.text(bez(t('Tiskněte ve skutečné velikosti (100 %, bez přizpůsobení). Listy slepte přes přesah podle křížků. Kontrolní úsečka 50 mm.')), ox, L.okr + 8);
      doc.text(bez(popisRadky(p, tr, o.meta)[1]), ox, L.okr + 11.5);
      // obsah s ořezem na tisknutelnou plochu
      doc.saveGraphicsState && doc.saveGraphicsState();
      try { doc.rect(ox, oy, L.sw, L.sh, null); doc.clip(); doc.discardPath && doc.discardPath(); } catch (e) { /* bez ořezu */ }
      for (const q of prvky) {
        const c = rgb(q.barva);
        doc.setDrawColor(c[0], c[1], c[2]); doc.setLineWidth(q.tl || 0.25);
        if (doc.setLineDashPattern) doc.setLineDashPattern(q.carky || [], 0);
        if (q.typ === 'cara') {
          const b = q.body;
          if (!b.some(([x, y]) => vidi(x, y)) && !(q.body.length === 2)) continue;
          const body = q.uzavrena ? b.concat([b[0]]) : b;
          const rel = [];
          for (let i = 1; i < body.length; i++) rel.push([X(body[i][0]) - X(body[i - 1][0]), Y(body[i][1]) - Y(body[i - 1][1])]);
          if (rel.length) doc.lines(rel, X(body[0][0]), Y(body[0][1]), [1, 1], 'S', false);
        } else if (q.typ === 'kruh') {
          if (!vidi(q.x, q.y)) continue;
          doc.circle(X(q.x), Y(q.y), q.r, 'S');
        } else {
          if (!vidi(q.x, q.y)) continue;
          doc.setTextColor(c[0], c[1], c[2]); doc.setFontSize(q.vel * 2.83);
          doc.text(bez(q.text), X(q.x), Y(q.y), { align: q.zarovnani === 'center' ? 'center' : 'left' });
        }
      }
      doc.restoreGraphicsState && doc.restoreGraphicsState();
      if (doc.setLineDashPattern) doc.setLineDashPattern([], 0);
      // rámeček, značky soutisku v rozích přesahu, úsečka 50 mm
      doc.setDrawColor(150); doc.setLineWidth(0.15); doc.rect(ox, oy, L.sw, L.sh);
      doc.setDrawColor(0); doc.setLineWidth(0.25);
      const zn = (x, y) => { doc.line(x - 4, y, x + 4, y); doc.line(x, y - 4, x, y + 4); doc.circle(x, y, 2, 'S'); };
      const px = D.pres;
      for (const [x, y] of [[ox + px / 2, oy + px / 2], [ox + L.sw - px / 2, oy + px / 2], [ox + px / 2, oy + L.sh - px / 2], [ox + L.sw - px / 2, oy + L.sh - px / 2]]) zn(x, y);
      doc.setLineWidth(0.3); doc.line(ox + 20, 297 - L.okr + 2, ox + 70, 297 - L.okr + 2); doc.line(ox + 20, 297 - L.okr, ox + 20, 297 - L.okr + 4); doc.line(ox + 70, 297 - L.okr, ox + 70, 297 - L.okr + 4);
      doc.setFontSize(7); doc.setTextColor(0); doc.text('50 mm', ox + 45, 297 - L.okr + 1, { align: 'center' });
      doc.text(bez(`${t('řádek')} ${String.fromCharCode(65 + L.j)} · ${t('sloupec')} ${L.i + 1}`), ox + L.sw, 297 - L.okr + 2, { align: 'right' });
    });
    return doc;
  }

  const API = { primitiva, svg, pdf, dlazdice };
  if (uzel) module.exports = API; else window.NEON_VYKRES = API;
})();
