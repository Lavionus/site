/* Křivítka – výkres 1 : 1 (SVG, PDF přes jsPDF), 2D obrys k laseru (SVG, DXF R12) a grafy křivosti.
   Bez DOM, běží i v node. Souřadnice dílů jsou v mm v poloze sestavy (y nahoru); výkres převrací y. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const K = uzel ? require('./jadro.js') : window.KRIV;
  const fmt = K.fmt;
  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** Prvky výkresu dílu: obrys (plně), horní / spodní hrana profilu (čárkovaně), značky (tence), prolis (čárkovaně), dráha hrotu (čerchovaně). */
  function prvkyDilu(d) {
    const pr = [];
    const flip = pl => pl.map(([x, y]) => [x, -y]);
    for (const pl of d.obrys) pr.push({ b: flip(pl), s: 0.25, z: true, c: '#000000' });
    for (const pl of d.horni || []) pr.push({ b: flip(pl), s: 0.12, z: true, d: 'c', c: '#000000' });
    for (const pl of d.prolis || []) pr.push({ b: flip(pl), s: 0.12, z: true, d: 'c', c: '#000000' });
    for (const pl of d.ryti || []) pr.push({ b: flip(pl), s: 0.08, z: true, c: '#555555' });
    for (const pl of d.krivky || []) pr.push({ b: flip(prorid(pl, 0.3)), s: 0.12, d: 'o', c: '#1d4ed8' });
    return pr;
  }
  /** Proředění lomené čáry (vynechá body bližší než krok). */
  function prorid(B, krok) {
    if (B.length < 3) return B;
    const out = [B[0]];
    let p = B[0];
    for (let i = 1; i < B.length - 1; i++) if (Math.hypot(B[i][0] - p[0], B[i][1] - p[1]) >= krok) { out.push(B[i]); p = B[i]; }
    out.push(B[B.length - 1]);
    return out;
  }
  function obal(pr) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const e of pr) for (const [x, y] of e.b) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
    return b;
  }
  const dash = (d, s) => (d === 'c' ? ` stroke-dasharray="${n3(s * 10 + 0.8)} ${n3(s * 6 + 0.5)}"` : d === 'o' ? ' stroke-dasharray="5 1 0.8 1"' : '');
  const cesta = e => e.b.map((q, i) => (i ? 'L' : 'M') + n3(q[0]) + ' ' + n3(q[1])).join('') + (e.z ? 'Z' : '');

  function popisProjektu(p, P) {
    const r = K.polomerHrotu(p);
    const hrot = p.hrana.hrot === 'vlastni' ? `vlastní hrot Ø ${fmt(p.hrana.prumer, 2)}` : K.HROTY[p.hrana.hrot].nazev;
    let t = `${K.NAZVY.druh[p.druh]} · deska ${fmt(p.deska.tloustka, 1)} mm · kompenzace r = ${fmt(r, 2)} mm (${hrot}) · hrana: ${K.NAZVY.profil[p.hrana.profil]}`;
    if (P.druh === 'krivka') t += ` · délka hrany ${fmt(P.A.L, 1)} mm`;
    return t;
  }

  /** SVG výkresu všech dílů v poloze sestavy, 1 mm = 1 jednotka. */
  function svgVykres(model, p, meta = {}) {
    const P = model.plan, bloky = model.dily.map(d => ({ d, pr: prvkyDilu(d) }));
    const B = obal([].concat(...bloky.map(b => b.pr)));
    const sirka = Math.max(200, B[2] - B[0]), W = sirka + 20, H = B[3] - B[1] + 52;
    const ox = 10 - B[0], oy = 30 - B[1];
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${n3(W)}mm" height="${n3(H)}mm" viewBox="0 0 ${n3(W)} ${n3(H)}" font-family="Liberation Sans, Arial, sans-serif"><rect width="${n3(W)}" height="${n3(H)}" fill="#fff"/>`;
    s += `<text x="10" y="9" font-size="5" fill="#000">${esc(p.nazev || 'Křivítko')} – výkres 1 : 1</text>`;
    s += `<text x="10" y="14.5" font-size="2.6" fill="#000">${esc(popisProjektu(p, P))}</text>`;
    s += `<text x="10" y="19" font-size="2.6" fill="#000">${esc(`${meta.datum || ''} · plně obrys desky, čárkovaně horní hrana zkosení / spodní hrana stupínku a prolis, čerchovaně (modře) dráha hrotu = kreslená křivka`)}</text>`;
    if (P.druh === 'krivka') {
      const rv = K.KR.rovnice(p);
      s += `<text x="10" y="23.5" font-size="2.6" fill="#000">${esc(rv.join(' · '))}</text>`;
    }
    s += `<g transform="translate(${n3(ox)} ${n3(oy)})">`;
    for (const bl of bloky) {
      for (const e of bl.pr) s += `<path d="${cesta(e)}" fill="none" stroke="${e.c}" stroke-width="${n3(e.s)}"${dash(e.d, e.s)} stroke-linejoin="round"/>`;
      const b = obal(bl.pr);
      if (model.dily.length > 1) s += `<text x="${n3((b[0] + b[2]) / 2)}" y="${n3(b[3] + 4)}" font-size="3" text-anchor="middle" fill="#000">${esc(bl.d.nazev)}</text>`;
    }
    if (P.druh === 'krivka' && P.zn) for (const b of P.zn.body) {
      s += `<circle cx="${n3(b.x)}" cy="${n3(-b.y)}" r="0.6" fill="#b91c1c"/><text x="${n3(b.x + 1.2)}" y="${n3(-b.y - 1.2)}" font-size="2.6" fill="#b91c1c">${esc({ vrchol: 'vrchol', ohnisko: 'ohnisko', stred: 'střed', inflexe: 'inflexe' }[b.typ] || b.popis)}</text>`;
    }
    s += '</g>';
    const y = H - 6;
    s += `<path d="M10 ${n3(y)}h50M10 ${n3(y - 1.5)}v3M60 ${n3(y - 1.5)}v3" stroke="#000" stroke-width="0.3" fill="none"/><text x="62" y="${n3(y + 1)}" font-size="2.6" fill="#000">50 mm – kontrola měřítka (tisk bez přizpůsobení stránce)</text>`;
    return s + '</svg>';
  }

  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/·/g, '-')
    .replace(/[²]/g, '2').replace(/[⟨⟩]/g, '').replace(/[∈]/g, 'v').replace(/[κρφπ∫Σⁱ₀]/g, '?');
  function pismoPdf(doc, pismo) {
    if (!pismo) { doc.setFont('helvetica', 'normal'); return false; }
    try { doc.addFileToVFS('LiberationSans-Regular.ttf', pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); return true; } catch (e) { doc.setFont('helvetica', 'normal'); return false; }
  }
  const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  /** PDF výkresu: každý díl na vlastní stránce 1 : 1 (A4, A3, nebo vlastní formát podle velikosti). */
  function pdfVykres(jsPDF, model, p, vol = {}) {
    let doc = null, uni = false;
    for (const d of model.dily) {
      const pr = prvkyDilu(d), b = obal(pr), w = b[2] - b[0], h = b[3] - b[1];
      const nasir = w > h;
      let fw, fh, fmtList;
      if (Math.max(w, h) <= 270 && Math.min(w, h) <= 180) { fw = nasir ? 297 : 210; fh = nasir ? 210 : 297; fmtList = 'a4'; }
      else if (Math.max(w, h) <= 390 && Math.min(w, h) <= 267) { fw = nasir ? 420 : 297; fh = nasir ? 297 : 420; fmtList = 'a3'; }
      else { fw = Math.ceil(w + 30); fh = Math.ceil(h + 50); fmtList = [fw, fh]; }
      const ori = fw > fh ? 'l' : 'p';
      if (!doc) { doc = new jsPDF({ unit: 'mm', format: fmtList, orientation: ori }); uni = pismoPdf(doc, vol.pismo); doc.setProperties({ title: vol.nazev || 'Křivítko – výkres', creator: 'Křivítka – generátor' }); }
      else doc.addPage(fmtList, ori);
      const T = s => (uni ? s : bezDiakritiky(s));
      const ox = fw / 2 - (b[0] + b[2]) / 2, oy = 28 + (fh - 44) / 2 - (b[1] + b[3]) / 2;
      for (const e of pr) {
        doc.setLineWidth(e.s); doc.setDrawColor(...hex(e.c));
        if (e.d === 'c') doc.setLineDashPattern([e.s * 10 + 0.8, e.s * 6 + 0.5], 0); else if (e.d === 'o') doc.setLineDashPattern([5, 1, 0.8, 1], 0);
        const seg = [];
        for (let i = 1; i < e.b.length; i++) seg.push([e.b[i][0] - e.b[i - 1][0], e.b[i][1] - e.b[i - 1][1]]);
        if (seg.length) doc.lines(seg, ox + e.b[0][0], oy + e.b[0][1], [1, 1], 'S', !!e.z);
        if (e.d) doc.setLineDashPattern([], 0);
      }
      doc.setTextColor(0, 0, 0); doc.setFontSize(12);
      doc.text(T(`${vol.nazev || 'Křivítko'} – ${d.nazev}`), 10, 10);
      doc.setFontSize(7.5);
      doc.text(T(`Měřítko 1 : 1 (tisk bez přizpůsobení stránce) · ${popisProjektu(p, model.plan)} · ${vol.datum || ''}`), 10, 15, { maxWidth: fw - 20 });
      if (model.plan.druh === 'krivka') doc.text(T(K.KR.rovnice(p).join(' · ')), 10, 22, { maxWidth: fw - 20 });
      doc.text(T('Plně obrys, čárkovaně horní hrana zkosení / spodní hrana stupínku, čerchovaně dráha hrotu. Kontrola: položte vytištěný díl na výkres.'), 10, fh - 14, { maxWidth: fw - 20 });
      doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.3); doc.line(10, fh - 8, 60, fh - 8); doc.line(10, fh - 9.5, 10, fh - 6.5); doc.line(60, fh - 9.5, 60, fh - 6.5);
      doc.text(T('= 50 mm (kontrola měřítka)'), 62, fh - 7);
    }
    return doc;
  }

  /** Díly k laseru vedle sebe (každý v tiskovém natočení, mezera 6 mm): [{d, posun(x, y) → [x, y]}]. */
  function rozlozLaser(model) {
    const out = [];
    let x = 0;
    for (const d of model.dily) {
      const u = d.uhelTisku || 0, c = Math.cos(u), s = Math.sin(u);
      const tr = ([a, b]) => [c * a - s * b, s * a + c * b];
      const vse = d.laser.map(pl => pl.map(tr));
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const pl of vse) for (const [a, bb] of pl) { b[0] = Math.min(b[0], a); b[1] = Math.min(b[1], bb); b[2] = Math.max(b[2], a); b[3] = Math.max(b[3], bb); }
      const dx = x - b[0], dy = -b[1];
      out.push({ d, f: q => { const t = tr(q); return [t[0] + dx, t[1] + dy]; }, sx: b[2] - b[0], sy: b[3] - b[1] });
      x += b[2] - b[0] + 6;
    }
    return out;
  }
  /** SVG k laseru: řez červeně (vlasová čára 0,01 mm), rytí modře; obrys posunutý o polovinu spáry. */
  function svgLaser(model, p) {
    const L = rozlozLaser(model), W = L.reduce((a, q) => a + q.sx + 6, 0) - 2, H = Math.max(...L.map(q => q.sy)) + 4;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${n3(W)}mm" height="${n3(H)}mm" viewBox="-2 -2 ${n3(W)} ${n3(H)}">`;
    s += `<!-- ${esc(p.nazev || 'Křivítko')}: řez = červeně (spára ${fmt(p.laser.spara, 2)} mm započtená), rytí = modře -->`;
    for (const q of L) {
      for (const pl of q.d.laser) s += `<path d="${pl.map((b, i) => { const t = q.f(b); return (i ? 'L' : 'M') + n3(t[0]) + ' ' + n3(H - 4 - t[1]); }).join('')}Z" fill="none" stroke="#ff0000" stroke-width="0.01"/>`;
      if (p.znacky.typ !== 'zadne') for (const pl of q.d.ryti) s += `<path d="${pl.map((b, i) => { const t = q.f(b); return (i ? 'L' : 'M') + n3(t[0]) + ' ' + n3(H - 4 - t[1]); }).join('')}Z" fill="none" stroke="#0000ff" stroke-width="0.01"/>`;
    }
    return s + '</svg>';
  }
  /** DXF R12 (mm): vrstvy REZ (obrys se spárou) a RYTI (značky); uzavřené POLYLINE. */
  function dxf(model, p) {
    const L = rozlozLaser(model), r = [];
    const add = (...a) => { for (const x of a) r.push(String(x)); };
    add(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC');
    add(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, 2);
    add(0, 'LAYER', 2, 'REZ', 70, 0, 62, 1, 6, 'CONTINUOUS');
    add(0, 'LAYER', 2, 'RYTI', 70, 0, 62, 5, 6, 'CONTINUOUS');
    add(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    const poly = (pl, vrstva, f) => {
      add(0, 'POLYLINE', 8, vrstva, 66, 1, 70, 1, 10, 0, 20, 0, 30, 0);
      for (const b of pl) { const t = f(b); add(0, 'VERTEX', 8, vrstva, 10, t[0].toFixed(4), 20, t[1].toFixed(4), 30, 0); }
      add(0, 'SEQEND', 8, vrstva);
    };
    for (const q of L) {
      for (const pl of q.d.laser) poly(pl, 'REZ', q.f);
      if (p.znacky.typ !== 'zadne') for (const pl of q.d.ryti) poly(pl, 'RYTI', q.f);
    }
    add(0, 'ENDSEC', 0, 'EOF');
    return r.join('\n') + '\n';
  }

  /* ---------------- grafy křivosti ---------------- */
  /** Data grafů: s (mm), κ (1/mm, + = střed křivosti na straně desky), ρ (mm, omezeno). Proředěno na ~600 bodů. */
  function dataKrivosti(P, maxBodu = 600) {
    const A = P.A, n = A.body.length, k = Math.max(1, Math.floor(n / maxBodu)), out = [];
    for (let i = 0; i < n; i += k) out.push({ s: A.s[i], k: A.kappa[i] * P.sg });
    if (out[out.length - 1].s < A.s[n - 1]) out.push({ s: A.s[n - 1], k: A.kappa[n - 1] * P.sg });
    return out;
  }
  /** SVG čárového grafu (jedna řada, osy, mřížka, mezní čára) – barvy přes currentColor / proměnné stránky. */
  function svgGraf(body, vol) {
    const W = 640, H = 200, ml = 52, mr = 12, mt = 12, mb = 30;
    const xs = body.map(b => b.x), ys = body.map(b => b.y).filter(Number.isFinite);
    let y0 = vol.y0 !== undefined ? vol.y0 : Math.min(...ys), y1 = vol.y1 !== undefined ? vol.y1 : Math.max(...ys);
    if (vol.mez !== undefined) { y0 = Math.min(y0, vol.mez); y1 = Math.max(y1, vol.mez); }
    if (y1 - y0 < 1e-9) { y0 -= 1; y1 += 1; }
    const pad = (y1 - y0) * 0.06; y0 -= vol.y0 !== undefined ? 0 : pad; y1 += pad;
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const X = x => ml + (x - x0) / (x1 - x0 || 1) * (W - ml - mr), Y = y => mt + (1 - (y - y0) / (y1 - y0)) * (H - mt - mb);
    const tik = (a, b, n) => { const k = Math.pow(10, Math.floor(Math.log10((b - a) / n))), m = [1, 2, 5, 10].find(q => (b - a) / (q * k) <= n) * k, out = []; for (let v = Math.ceil(a / m) * m; v <= b + 1e-9; v += m) out.push(v); return out; };
    let s = `<svg class="graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(vol.nazev)}" data-x0="${x0}" data-x1="${x1}" data-ml="${ml}" data-mr="${mr}" data-w="${W}">`;
    for (const v of tik(y0, y1, 4)) s += `<line x1="${ml}" x2="${W - mr}" y1="${n3(Y(v))}" y2="${n3(Y(v))}" class="mrizka"/><text x="${ml - 6}" y="${n3(Y(v) + 3.5)}" text-anchor="end" class="osa">${esc(fmt(v, vol.des == null ? 3 : vol.des))}</text>`;
    for (const v of tik(x0, x1, 6)) s += `<text x="${n3(X(v))}" y="${H - mb + 15}" text-anchor="middle" class="osa">${esc(fmt(v, 0))}</text>`;
    s += `<line x1="${ml}" x2="${W - mr}" y1="${H - mb}" y2="${H - mb}" class="osa-cara"/>`;
    s += `<text x="${W - mr}" y="${H - 4}" text-anchor="end" class="osa">${esc(vol.osaX || 's (mm)')}</text>`;
    if (vol.mez !== undefined) s += `<line x1="${ml}" x2="${W - mr}" y1="${n3(Y(vol.mez))}" y2="${n3(Y(vol.mez))}" class="mez"/><text x="${W - mr - 4}" y="${n3(Y(vol.mez) - 4)}" text-anchor="end" class="mez-t">${esc(vol.mezText || '')}</text>`;
    if (y0 < 0 && y1 > 0) s += `<line x1="${ml}" x2="${W - mr}" y1="${n3(Y(0))}" y2="${n3(Y(0))}" class="nula"/>`;
    let d = '', kresli = false;
    for (const b of body) {
      if (!Number.isFinite(b.y)) { kresli = false; continue; }
      const yy = Math.min(H - mb + 2, Math.max(mt - 2, Y(Math.min(y1, Math.max(y0, b.y)))));
      d += (kresli ? 'L' : 'M') + n3(X(b.x)) + ' ' + n3(yy); kresli = true;
    }
    s += `<path d="${d}" class="rada"/><line class="kriz" x1="0" x2="0" y1="${mt}" y2="${H - mb}" visibility="hidden"/><circle class="bod" r="4" visibility="hidden"/>`;
    return s + '</svg>';
  }

  const API = { prvkyDilu, svgVykres, pdfVykres, svgLaser, dxf, dataKrivosti, svgGraf, prorid, bezDiakritiky, rozlozLaser };
  if (uzel) module.exports = API; else window.KRIV_VYKRES = API;
})();
