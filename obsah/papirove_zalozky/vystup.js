/* ============================================================
   papirove_zalozky/vystup.js – PDF k tisku po listech.

     VY.pdf(jsPDF, arch, o) → jsPDF
        arch = PAPZAL.arch(…): {papir, pole, okraj, listy[]}
        o = {nazev, radky[], postup[], pismo (base64 TTF), uvod (úvodní list), zrcadlit (tisk na rub),
             primitiva(list) → primitiva jako v krajky/vystup.js, hexRgb}
   Každý list archu = jedna stránka 1:1 (nic se nedělí ani neslepuje – kusy jsou
   na listy rozložené celé). Na každém listu je kontrolní úsečka 50 mm.
   ============================================================ */
(function (koren) {
  'use strict';
  const VY = {};
  const c = x => { const r = Math.round(x * 100) / 100; return String(r).replace('.', ','); };
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[×]/g, 'x').replace(/[–—]/g, '-').replace(/[„“”]/g, '"').replace(/[·]/g, '-').replace(/[…]/g, '...').replace(/[^\x20-\x7e]/g, '');

  VY.pdf = function (jsPDF, A, o) {
    o = o || {};
    const PW = A.papir.w, PH = A.papir.h, orient = PW > PH ? 'landscape' : 'portrait', ok = A.okraj;
    const doc = new jsPDF({ unit: 'mm', format: [PW, PH], orientation: orient, compress: true });
    let unicode = false;
    if (o.pismo) {
      try { doc.addFileToVFS('LiberationSans-Regular.ttf', o.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); unicode = true; }
      catch (e) { doc.setFont('helvetica', 'normal'); }
    } else doc.setFont('helvetica', 'normal');
    const text = (s, x, y, vel, zar) => { doc.setFontSize(vel || 9); doc.text(unicode ? String(s) : bezDiakritiky(s), x, y, zar ? { align: zar } : undefined); };
    const rgb = o.hexRgb || (h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    let prvni = true;
    const strana = () => { if (!prvni) doc.addPage([PW, PH], orient); prvni = false; };

    if (o.uvod !== false) {
      strana();
      text(o.nazev || 'Záložka', 15, 20, 16);
      let y = 30;
      for (const r of (o.radky || [])) { text(r, 15, y, 10); y += 6; }
      text(`Měřítko 1:1 · papír ${c(PW)} × ${c(PH)} mm · listů s výkresem: ${A.listy.length}` + (o.zrcadlit ? ' · zrcadlově (tisk na rub)' : ''), 15, y, 10); y += 7;
      const sirka = PW - 30;
      for (const r of (o.postup || [])) for (const radek of doc.splitTextToSize(unicode ? String(r) : bezDiakritiky(r), sirka)) { text(radek, 15, y, 9); y += 5; }
      const ky = Math.min(PH - 65, y + 6);
      doc.setDrawColor(0); doc.setLineWidth(0.3); doc.rect(15, ky, 50, 50);
      doc.line(37, ky + 25, 43, ky + 25); doc.line(40, ky + 22, 40, ky + 28);
      text('Kontrolní čtverec 50 × 50 mm', 70, ky + 24, 9);
      text('tiskněte bez přizpůsobení (100 %) a změřte', 70, ky + 29, 8);
    }

    A.listy.forEach((l, i) => {
      strana();
      const X = x => (o.zrcadlit ? PW - ok - x : ok + x), Y = y => ok + y;
      const cesta = (body, otevrena) => {
        if (body.length < 2) return;
        doc.moveTo(X(body[0][0]), Y(body[0][1]));
        for (let k = 1; k < body.length; k++) doc.lineTo(X(body[k][0]), Y(body[k][1]));
        if (!otevrena) doc.close();
      };
      for (const q of o.primitiva(l)) {
        doc.setLineDashPattern(q.carky || [], 0);
        if (q.t === 'plocha') {
          const f = rgb(q.vypln); doc.setFillColor(f[0], f[1], f[2]);
          for (const b of q.cesty) cesta(b);
          if (q.cara) { const s = rgb(q.cara); doc.setDrawColor(s[0], s[1], s[2]); doc.setLineWidth(q.w); doc.fillStrokeEvenOdd(); }
          else doc.fillEvenOdd();
        } else if (q.t === 'cary') {
          const s = rgb(q.barva); doc.setDrawColor(s[0], s[1], s[2]); doc.setLineWidth(q.w);
          for (const b of q.cesty) cesta(b, q.otevrene);
          doc.stroke();
        }
      }
      doc.setLineDashPattern([], 0); doc.setDrawColor(90); doc.setTextColor(90);
      text(`${o.nazev || 'Záložka'} · list ${i + 1}/${A.listy.length} · 1:1` + (o.zrcadlit ? ' · zrcadlově' : ''), ok, Math.max(4, ok - 3), 7);
      if (ok >= 6 && PW - 2 * ok >= 70) {   // kontrolní úsečka v dolním okraji
        const y = PH - ok / 2;
        doc.setLineWidth(0.2); doc.line(ok, y, ok + 50, y);
        for (const x of [0, 10, 20, 30, 40, 50]) doc.line(ok + x, y - 1.2, ok + x, y + 1.2);
        text('50 mm', ok + 52, y + 1, 7);
      }
      doc.setTextColor(0);
    });
    return doc;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = VY;
  else koren.PAPZAL_VYSTUP = VY;
})(typeof window !== 'undefined' ? window : globalThis);
