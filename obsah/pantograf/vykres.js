/* Pantograf – výkres A4 naležato (bez DOM, běží i v node).
   Nahoře čtyři ramena v jednotném měřítku s otvory, popisky poměrů a místy spojů; dole tabulka roztečí otvorů
   (vzdálenost od počátečního otvoru ramene – kontrola posuvkou), parametry, kusovník, kontrolní úsečka 50 mm a razítko.
   vykres(p, meta) → {W, H, prvky}; svg(v) → text SVG (mm); pdf(jsPDF, v, {pismo, nazev}) – stejný formát prvků jako kardan/vykres.js. */
(function () {
  'use strict';
  const K = typeof module !== 'undefined' ? require('./jadro.js') : window.PANTO;
  const f = (x, d = 1) => K.fmt(x, d);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const W = 297, H = 210;
  const MERITKA = [1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.1, 0.075, 0.05];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const S = { vid: 0.4, ten: 0.25, osa: 0.18 };
  const oblouk = (cx, cy, r, a0, a1, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

  function vykres(p, meta = {}) {
    const o = K.odvozene(p), P = [], del = K.deleni(p, o);
    const cara = (b, s = S.vid, z = false, d) => P.push({ t: 'l', b, s, z, d });
    const text = (x, y, txt, h = 2.6, a = 'l', b = false) => P.push({ t: 'txt', x, y, h, txt: t(String(txt)), a, b });
    // ramena
    const Lb = Math.max(...[1, 2, 3, 4].map(j => o.konec[j][1] - o.konec[j][0]));
    const m = MERITKA.find(k => Lb * k <= 262) || MERITKA[MERITKA.length - 1];
    text(148.5, 14, `Ramena pantografu · ${nazevM(m)} · rozměry v mm`, 3, 'c', true);
    const NAZ = { 1: 'Rameno 1 – kotevní (V, A, O)', 2: 'Rameno 2 – tužkové (V, B, P)', 3: 'Rameno 3 – krátké (A, C)', 4: 'Rameno 4 – krátké (B, C)' };
    [1, 2, 3, 4].forEach((j, i) => {
      const yc = 30 + i * 21, x0 = 18 - o.konec[j][0] * m, T = (x, y) => [x0 + x * m, yc - y * m];
      const ot = o.otvory[j], a = ot[0].x, b = ot[ot.length - 1].x, r1 = o.w / 2, r2 = j === 2 ? o.Rpe : o.w / 2;
      const obrys = oblouk(a, 0, r1, Math.PI / 2, 3 * Math.PI / 2).concat(oblouk(b, 0, r2, -Math.PI / 2, Math.PI / 2));
      cara(obrys.map(([x, y]) => T(x, y)), S.vid, true);
      cara([T(a - r1 - 2, 0), T(b + r2 + 2, 0)], S.osa, false, 'o');
      text(x0 + (a - r1) * m, yc - r2 * m - 1.6, NAZ[j], 2.3, 'l', true);
      for (const q of ot) {
        cara(oblouk(q.x, 0, q.d / 2, 0, 2 * Math.PI, 24).map(([x, y]) => T(x, y)), S.ten, true);
        const [tx, ty] = T(q.x, 0);
        text(tx, ty + r1 * m + 2.6, q.k ? f(q.k, 2) : q.typ, 1.9, 'c', !q.k);
      }
      for (const xc of del[j].rezy) cara([T(xc, -r1 - 1.5), T(xc, r1 + 1.5)], S.ten, false, 'c');
    });
    // tabulka roztečí
    let y = 118;
    text(12, y, 'Rozteče otvorů (od počátečního otvoru ramene)', 2.8, 'l', true);
    const sl = [12, 30, 58, 86, 114, 142], hl = ['Poměr', 'A na r. 1 od V', 'B na r. 2 od V', 'C na r. 3 od A', 'C na r. 4 od B', 'Dosah tužky'];
    y += 4.5;
    hl.forEach((h, i) => text(sl[i], y, h, 2.0, 'l', true));
    cara([[12, y + 1], [168, y + 1]], S.ten);
    const rows = o.k.slice(0, 15);
    rows.forEach((k, i) => {
      const yy = y + 4.2 + i * 3.6, L = o.L, r = o.rozsahy[i];
      const v = [`1 : ${f(k, 2)}`, f(L - L / k, 2), f(L / k, 2), f(L / k, 2), f(L - L / k, 2), r && r.ok ? `${f(r.r0, 0)}–${f(r.r1, 0)}` : '–'];
      v.forEach((s, c) => text(sl[c], yy, s, 2.0));
    });
    const yEnd = y + 4.2 + rows.length * 3.6;
    text(12, yEnd + 2, `V–O = V–P = ${f(o.L, 1)} mm · B, C(r. 3) = L / k · A, C(r. 4) = L − L / k`, 2.0);
    // parametry a kusovník
    let yp = 118;
    text(176, yp, 'Parametry', 2.8, 'l', true);
    (meta.radky || []).slice(0, 9).forEach(([a, b], i) => { const yy = yp + 4.5 + i * 3.6; text(176, yy, a, 2.0); text(287, yy, b, 2.0, 'r', true); });
    yp += 4.5 + Math.min((meta.radky || []).length, 9) * 3.6 + 2;
    text(176, yp, 'Kusovník', 2.8, 'l', true);
    (meta.kusovnik || []).slice(0, 8).forEach(([a, b], i) => { const yy = yp + 4.5 + i * 3.4; text(176, yy, String(a).slice(0, 58), 1.9); text(287, yy, b, 1.9, 'r', true); });
    const k0 = 18, ky = 196;
    cara([[k0, ky], [k0 + 50, ky]], 0.35); cara([[k0, ky - 1.5], [k0, ky + 1.5]], 0.35); cara([[k0 + 50, ky - 1.5], [k0 + 50, ky + 1.5]], 0.35);
    text(k0 + 25, ky - 1.6, 'kontrola tisku: 50 mm', 2.1, 'c');
    const ry0 = 184;
    cara([[172, ry0], [287, ry0], [287, 200], [172, 200]], 0.35, true);
    cara([[172, ry0 + 6], [287, ry0 + 6]], 0.2); cara([[244, ry0], [244, 200]], 0.2);
    text(174, ry0 + 4.3, (meta.nazev || p.nazev || 'Pantograf').slice(0, 34), 2.9, 'l', true);
    text(246, ry0 + 4.3, meta.datum || '', 2.5);
    text(174, ry0 + 10.3, (meta.popis || '').slice(0, 70), 2.0);
    text(174, ry0 + 14.3, (meta.popis || '').slice(70, 140), 2.0);
    text(246, ry0 + 10.3, 'rozměry v mm', 2.3);
    cara([[8, 8], [289, 8], [289, 202], [8, 202]], 0.35, true);
    return { W, H, prvky: P, meritko: m };
  }

  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dash = (d, s) => (d === 'c' ? ` stroke-dasharray="${n3(s * 8)} ${n3(s * 5)}"` : d === 'o' ? ` stroke-dasharray="${n3(s * 30)} ${n3(s * 8)} ${n3(s * 4)} ${n3(s * 8)}"` : '');
  function svg(v) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${v.W}mm" height="${v.H}mm" viewBox="0 0 ${v.W} ${v.H}" font-family="Arial, Helvetica, sans-serif"><rect width="${v.W}" height="${v.H}" fill="#fff"/>`;
    for (const e of v.prvky) {
      if (e.t === 'l') s += `<${e.z ? 'polygon' : 'polyline'} points="${e.b.map(([x, y]) => n3(x) + ',' + n3(y)).join(' ')}" fill="none" stroke="#000" stroke-width="${n3(e.s)}" stroke-linejoin="round"${dash(e.d, Math.max(0.2, e.s))}/>`;
      else s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.h)}" text-anchor="${e.a === 'r' ? 'end' : e.a === 'c' ? 'middle' : 'start'}"${e.b ? ' font-weight="bold"' : ''} fill="#000">${esc(e.txt)}</text>`;
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/[·]/g, '-').replace(/[θ]/g, 'th');
  function pdf(jsPDF, v, opt = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Pantograf – výkres' });
    doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0);
    for (const e of v.prvky) {
      if (e.t === 'txt') {
        const tx = uni ? e.txt : bezDiakritiky(e.txt);
        doc.setFontSize(e.h / 0.3528);
        const w = doc.getTextWidth(tx);
        doc.text(tx, e.x - (e.a === 'r' ? w : e.a === 'c' ? w / 2 : 0), e.y);
        continue;
      }
      doc.setLineWidth(e.s);
      const sd = Math.max(0.2, e.s);
      if (e.d === 'c') doc.setLineDashPattern([sd * 8, sd * 5], 0); else if (e.d === 'o') doc.setLineDashPattern([sd * 30, sd * 8, sd * 4, sd * 8], 0);
      const seg = []; for (let i = 1; i < e.b.length; i++) seg.push([e.b[i][0] - e.b[i - 1][0], e.b[i][1] - e.b[i - 1][1]]);
      doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], 'S', !!e.z);
      if (e.d) doc.setLineDashPattern([], 0);
    }
    return doc;
  }

  const API = { vykres, svg, pdf, bezDiakritiky };
  if (typeof module !== 'undefined') module.exports = API; else window.PANTO_VYK = API;
})();
