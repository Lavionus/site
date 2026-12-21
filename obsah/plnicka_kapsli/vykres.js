/* Plnička kapslí – výkres A4 naležato (bez DOM, běží i v node).
   Vlevo nahoře deska těl shora (průmět z manifoldu, celkové kóty a rozteč), pod ní detaily řezem prvními dvěma otvory:
   A–A deska těl (Ø otvoru, zúžení, lícová plocha, výška desky) a B–B deska víček (Ø a hloubka otvoru víčka).
   Vpravo rozměry a vůle, kusovník, razítko a kontrolní úsečka.
   vykres(p, o, meta) → {W, H, prvky}; meta = {datum, pohledy: [{nazev, druh, polys}], kusovnik: [[název, ks, pozn.]], hmotnost, material}
   svg(v) → text SVG v mm; pdf(jsPDF, v, {pismo, nazev}) → dokument jsPDF (stejný formát prvků jako vymackavac_tuby/vykres.js). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.PLKA;
  const f = (x, d = 1) => K.fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10;
  const MERITKA = [5, 4, 3, 2.5, 2, 1.5, 1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  /** Klíčové rozměry: [[popis, hodnota]]. */
  function rozmery(p, o) {
    const k = p.kapsle, vel = K.velikostZRozmeru(k);
    const r = [
      ['Kapsle', vel ? `${t('velikost')} ${vel}` : t('vlastní rozměry')],
      ['Tělo / víčko', `Ø ${f(k.telo, 2)} / ${f(k.vicko, 2)} mm`],
      ['Délka těla / víčka / zavřené', `${f(k.delkaTela, 2)} / ${f(k.delkaVicka, 2)} / ${f(k.delkaZavrene, 1)} mm`],
      ['Počet a mřížka', `${o.N} (${o.rady} × ${o.sloupce}), ${t(K.NAZVY.usporadani[p.mrizka.usporadani])}`],
      ['Rozteč', `${f(o.a, 2)} mm (stěna ${f(o.stena, 2)} mm)`],
      ['Otvor těla', `Ø ${f(o.Dw, 2)} mm (vůle ${f(p.telo.vule, 2)})`],
      o.zuzeni ? ['Zúžení (doraz)', `Ø ${f(o.Dn, 2)} mm, ve výšce ${f(p.telo.dno, 2)} mm`] : ['Podpěry podložky', `Ø ${f(o.Dl, 2)} × ${f(o.Hpod, 2)} mm`],
      ['Lícová plocha = okraj těla', `${f(o.Zl, 2)} mm nad spodkem`],
      ['Otvor víčka', `Ø ${f(o.Dv, 2)} × ${f(o.hc, 2)} mm (vůle ${f(p.vicka.vule, 2)})`],
      ['Vodicí kolíky', `${o.dk.map(d => 'Ø ' + f(d, 1)).join(' + ')} mm, otvory +${f(p.koliky.vule, 2)}`],
    ];
    if (p.pech.pouzit) r.push(['Pěchovadlo', `Ø ${f(o.Dp, 2)} mm, ${f(p.pech.hloubka, 1)} mm pod okraj`]);
    if (p.lis.pouzit) r.push(['Zavírací lis', `Ø ${f(o.Dl, 2)} × ${f(o.Hl, 2)} mm, zdvih ${f(o.zdvih, 2)} mm`]);
    return r;
  }

  function vykres(p, o, meta = {}) {
    const prvky = [];
    const L = (b, s = 0.35, z = false, d) => prvky.push({ t: 'l', b, s, z, d });
    const T = (x, y, txt, h = 2.8, a = 'l', u = 0, max = 0) => { let s = t(String(txt)); if (max && s.length > max) s = s.slice(0, max - 1) + '…'; prvky.push({ t: 'txt', x, y, h, txt: s, a, u }); };
    const sipka = (Q, ux, uy) => L([[Q[0] + ux * 2.2 - uy * 0.7, Q[1] + uy * 2.2 + ux * 0.7], Q, [Q[0] + ux * 2.2 + uy * 0.7, Q[1] + uy * 2.2 - ux * 0.7]], 0.18);
    const kotaH = (x0, x1, y, yRef, txt) => {
      const s = Math.sign(y - yRef) || 1;
      L([[x0, yRef + s * 0.8], [x0, y + s * 1.5]], 0.18); L([[x1, yRef + s * 0.8], [x1, y + s * 1.5]], 0.18);
      L([[x0, y], [x1, y]], 0.18); sipka([x0, y], 1, 0); sipka([x1, y], -1, 0);
      T((x0 + x1) / 2, y - 0.8, txt, 2.3, 'c');
    };
    const kotaV = (y0, y1, x, xRef, txt) => {
      const s = Math.sign(x - xRef) || 1;
      L([[xRef + s * 0.8, y0], [x + s * 1.5, y0]], 0.18); L([[xRef + s * 0.8, y1], [x + s * 1.5, y1]], 0.18);
      L([[x, y0], [x, y1]], 0.18); sipka([x, y0], 0, 1); sipka([x, y1], 0, -1);
      T(x - 0.8, (y0 + y1) / 2, txt, 2.3, 'c', 90);
    };

    T(OK + 2, OK + 7, p.nazev || 'Plnička kapslí', 4.5, 'l', 0, 60);
    const vel = K.velikostZRozmeru(p.kapsle);
    T(W0 - OK - 2, OK + 7, `${vel ? `${t('Kapsle velikosti')} ${vel}` : t('Kapsle vlastních rozměrů')} · ${o.N} ${t('ks')}`, 3.4, 'r');
    const pohledy = meta.pohledy || [];

    /* ---------- deska těl shora ---------- */
    const shora = pohledy.find(v => v.druh === 'shora');
    let m = MERITKA[MERITKA.length - 1];
    for (const mm of MERITKA) if (o.W * mm <= 128 && o.D * mm <= 78) { m = mm; break; }
    const sx0 = OK + 16 + (134 - o.W * m) / 2, sy0 = OK + 18;
    const X = x => sx0 + (x - o.obrys[0]) * m, Y = y => sy0 + (o.obrys[3] - y) * m;
    if (shora) {
      for (const pl of shora.polys) if (pl.length > 2) L(pl.map(q => [X(q[0]), Y(q[1])]), 0.3, true);
      const yD = Y(o.obrys[1]);
      kotaH(X(o.obrys[0]), X(o.obrys[2]), yD + 6, yD, f(o.W, 1));
      kotaV(Y(o.obrys[3]), yD, X(o.obrys[0]) - 6, X(o.obrys[0]), f(o.D, 1));
      // rozteč mezi prvními dvěma otvory řady (nad deskou) a stopa řezu A–A
      const c0 = o.stredy[0], c1 = o.stredy[1];
      if (c1 && Math.abs(c1[1] - c0[1]) < 1e-6) kotaH(X(c0[0]), X(c1[0]), Y(o.obrys[3]) - 3, Y(c0[1]), `${f(o.a, 1)}`);
      const yA = Y(c0[1]);
      L([[X(o.obrys[0]) - 3, yA], [X(o.obrys[0]) + 4, yA]], 0.5); L([[X(o.obrys[2]) - 4, yA], [X(o.obrys[2]) + 3, yA]], 0.5);
      L([[X(o.obrys[0]) + 4, yA], [X(o.obrys[2]) - 4, yA]], 0.15, false, 'c');
      T(X(o.obrys[0]) - 4, yA - 1, 'A', 2.8, 'r'); T(X(o.obrys[2]) + 4, yA - 1, 'A', 2.8, 'l');
      T(sx0 + o.W * m / 2, yD + 13, `${t('Deska těl – shora')} · ${o.N} × Ø ${f(o.Dw, 2)} · ${nazevM(m)}`, 2.6, 'c');
    }

    /* ---------- detaily řezem ---------- */
    const det = [pohledy.find(v => v.nazev && /A–A/.test(v.nazev)), pohledy.find(v => v.nazev && /B–B/.test(v.nazev))];
    const sirka = det[0] ? det[0].x1 - det[0].x0 : 2.5 * o.a;
    let md = MERITKA[MERITKA.length - 1];
    for (const mm of MERITKA) if (sirka * mm <= 62 && Math.max(o.Hb, o.Hv) * mm <= 58) { md = mm; break; }
    const dy1 = H0 - OK - 22;            // spodní čára detailů
    const kreslidetail = (v, x0, z0, z1, popis) => {
      const XX = x => x0 + (x - v.x0) * md, ZZ = z => dy1 - (z - z0) * md;
      for (const pl of v.polys) if (pl.length > 2) L(pl.map(q => [XX(q[0]), ZZ(q[1])]), 0.35, true);
      // osa prvního otvoru
      const cx = o.stredy[0][0];
      L([[XX(cx), ZZ(z0) + 2], [XX(cx), ZZ(z1) - 2]], 0.15, false, 'c');
      T(XX((v.x0 + v.x1) / 2), dy1 + 10.5, `${t(popis)} · ${nazevM(md)}`, 2.5, 'c');
      return { XX, ZZ, cx };
    };
    if (det[0]) {
      const v = det[0], { XX, ZZ, cx } = kreslidetail(v, OK + 20, 0, o.Hb, 'Řez A–A deskou těl');
      const rw = o.Dw / 2, top = ZZ(o.Hb);
      kotaH(XX(cx - rw), XX(cx + rw), top - 5, ZZ(o.Zl), `Ø ${f(o.Dw, 2)}`);
      if (o.zuzeni) kotaH(XX(cx - o.Dn / 2), XX(cx + o.Dn / 2), ZZ(0) + 4.5, ZZ(0), `Ø ${f(o.Dn, 2)}`);
      kotaV(ZZ(o.Zl), ZZ(0), XX(v.x0) - 5, XX(v.x0), f(o.Zl, 2));
      if (o.zuzeni) kotaV(ZZ(p.telo.dno), ZZ(0), XX(cx), XX(cx - o.Dn / 2), f(p.telo.dno, 1));
      if (o.hv > 0.01) kotaV(ZZ(o.Hb), ZZ(0), XX(v.x1) + 5, XX(v.x1), f(o.Hb, 2));
      if (o.stredy[1] && Math.abs(o.stredy[1][1] - o.stredy[0][1]) < 1e-6) kotaH(XX(cx), XX(o.stredy[1][0]), top - 11, top, f(o.a, 2));
    }
    if (det[1]) {
      const v = det[1], { XX, ZZ, cx } = kreslidetail(v, OK + 20 + sirka * md + 22, o.Zi, o.Zi + o.Hv, 'Řez B–B deskou víček (pracovní poloha)');
      const rv = o.Dv / 2;
      kotaH(XX(cx - rv), XX(cx + rv), ZZ(o.Zi) + 4.5, ZZ(o.Zi), `Ø ${f(o.Dv, 2)}`);
      kotaV(ZZ(o.Zi + o.hc), ZZ(o.Zi), XX(v.x0) - 5, XX(v.x0), f(o.hc, 2));
      kotaV(ZZ(o.Zi + o.Hv), ZZ(o.Zi), XX(v.x1) + 5, XX(v.x1), f(o.Hv, 2));
    }

    /* ---------- parametry, kusovník ---------- */
    let y = OK + 18;
    const xr = 176;
    T(xr, y, 'Rozměry a vůle', 3.2); y += 1.5;
    for (const [a, b] of rozmery(p, o)) { y += 4.2; T(xr + 2, y, a, 2.2, 'l', 0, 28); T(285, y, b, 2.2, 'r', 0, 44); L([[xr, y + 1.2], [287, y + 1.2]], 0.12); }
    y += 4.2;
    if (meta.material) { y += 4.2; T(xr + 2, y, 'Materiál', 2.2); T(285, y, meta.material, 2.2, 'r'); }
    if (meta.hmotnost) { y += 4.2; T(xr + 2, y, 'Hmotnost dílů', 2.2); T(285, y, `≈ ${f(meta.hmotnost, 0)} g`, 2.2, 'r'); }
    y += 6;
    T(xr, y, 'Kusovník', 3.2); y += 1.5;
    const kus = (meta.kusovnik || []).slice(0, Math.max(0, Math.floor((H0 - OK - 26 - y) / 6.4)));
    for (const [n, ks, pz] of kus) { y += 4; T(xr + 7, y, `${ks}×`, 2.4, 'r'); T(xr + 9, y, n, 2.2, 'l', 0, 44); if (pz) T(285, y + 2.5, pz, 1.8, 'r', 0, 66); L([[xr, y + 3.5], [287, y + 3.5]], 0.12); y += 2.4; }

    /* ---------- rám, razítko, kontrolní úsečka ---------- */
    L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    const rx = W0 - OK - 110, ry = H0 - OK - 20;
    L([[rx, ry], [W0 - OK, ry], [W0 - OK, H0 - OK], [rx, H0 - OK]], 0.5, true);
    L([[rx, ry + 10], [W0 - OK, ry + 10]], 0.25); L([[rx + 66, ry], [rx + 66, H0 - OK]], 0.25);
    T(rx + 2, ry + 7, p.nazev || 'Plnička kapslí', 3.6, 'l', 0, 34);
    T(rx + 2, ry + 15.5, 'Plnička kapslí', 2.5);
    T(rx + 68, ry + 7, meta.datum || '', 2.5);
    T(rx + 68, ry + 15.5, 'rozměry v mm · list 1/1', 2.4);
    const kx = OK + 4, ky = H0 - OK - 3, ref = 10, dl = ref * md;
    L([[kx, ky], [kx + dl, ky]], 0.35); L([[kx, ky - 1.5], [kx, ky + 1]], 0.25); L([[kx + dl, ky - 1.5], [kx + dl, ky + 1]], 0.25);
    T(kx + dl + 2, ky + 1, `= ${f(ref, 0)} mm v detailu (kontrola měřítka)`, 2.2);
    T(OK + 2, H0 - OK - 8, 'Rozměry kapslí jsou typické (12/2026) – ověřte posuvkou. Tiskem neověřeno – lícování vyzkoušejte kalibračními vzorky.', 2.1);
    return { W: W0, H: H0, meritko: nazevM(m), m, md, prvky };
  }

  /* ---------- výstupy ---------- */
  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const dash = (d, s) => (d === 'c' ? ` stroke-dasharray="${n3(s * 8 + 1)} ${n3(s * 5 + 0.6)}"` : '');
  function svg(v) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${v.W}mm" height="${v.H}mm" viewBox="0 0 ${v.W} ${v.H}" font-family="Liberation Sans, Arial, Helvetica, sans-serif"><rect width="${v.W}" height="${v.H}" fill="#ffffff"/>`;
    for (const e of v.prvky) {
      if (e.t === 'l') s += `<path d="${e.b.map((q, i) => (i ? 'L' : 'M') + n3(q[0]) + ' ' + n3(q[1])).join('')}${e.z ? 'Z' : ''}" fill="none" stroke="#000" stroke-width="${n3(e.s)}" stroke-linecap="round" stroke-linejoin="round"${dash(e.d, e.s)}/>`;
      else {
        const an = e.a === 'r' ? 'end' : e.a === 'c' ? 'middle' : 'start', rot = e.u ? ` transform="rotate(${n3(-e.u)} ${n3(e.x)} ${n3(e.y)})"` : '';
        s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.h)}" text-anchor="${an}" fill="#000"${rot}>${esc(e.txt)}</text>`;
      }
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/→/g, '->').replace(/·/g, '-').replace(/≈/g, '~').replace(/…/g, '...');
  function pdf(jsPDF, v, opt = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Plnička kapslí – výkres' });
    doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0);
    for (const e of v.prvky) {
      if (e.t === 'txt') {
        const s = uni ? e.txt : bezDiakritiky(e.txt);
        doc.setFontSize(e.h / 0.3528);
        const w = doc.getTextWidth(s), kk = e.a === 'r' ? w : e.a === 'c' ? w / 2 : 0, ur = (e.u || 0) * Math.PI / 180;
        doc.text(s, e.x - Math.cos(ur) * kk, e.y + Math.sin(ur) * kk, e.u ? { angle: e.u } : undefined);
        continue;
      }
      doc.setLineWidth(e.s);
      if (e.d === 'c') doc.setLineDashPattern([e.s * 8 + 1, e.s * 5 + 0.6], 0);
      if (e.b.length === 2 && !e.z) doc.line(e.b[0][0], e.b[0][1], e.b[1][0], e.b[1][1]);
      else { const seg = []; for (let i = 1; i < e.b.length; i++) seg.push([e.b[i][0] - e.b[i - 1][0], e.b[i][1] - e.b[i - 1][1]]); doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], 'S', !!e.z); }
      if (e.d) doc.setLineDashPattern([], 0);
    }
    return doc;
  }
  const API = { vykres, svg, pdf, rozmery };
  if (uzel) module.exports = API; else window.PLKA_VYK = API;
})();
