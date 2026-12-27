/* Vymačkávač tuby – výkres A4 naležato (bez DOM, běží i v node).
   Vlevo pohledy dílů (obrysy z manifoldu – průměty s otvory, společné měřítko, celkové kóty), vpravo tuba, klíčové
   rozměry (štěrbina, vůle, čepy, osy), kusovník, razítko a kontrolní úsečka.
   vykres(p, o, meta) → {W, H, prvky}; meta = {datum, pohledy: [{nazev, polys}], kusovnik: [[název, ks, pozn.]], hmotnost, material}
   Pro jiný generátor (rádlo) navíc meta.dilo, meta.druh, meta.rozmery = [[popis, hodnota]], meta.poznamka – pak se VYTU nepoužije.
   svg(v) → text SVG v mm; pdf(jsPDF, v, {pismo, nazev}) → dokument jsPDF (stejný formát prvků jako klinek_mobil/vykres.js). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.VYTU;
  const f = (x, d = 1) => (uzel ? require('../gen3d/zaklad.js') : window.G3D).fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10;
  const MERITKA = [5, 4, 3, 2.5, 2, 1.5, 1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  /** Klíčové rozměry podle druhu: [[popis, hodnota]]. */
  function rozmery(p, o) {
    const r = [['Tuba naplocho', `${f(p.tuba.sirka, 1)} × ${f(p.tuba.tloustka, 2)} mm`], ['Zális', `${f(p.tuba.sirkaZalisu, 1)} × ${f(p.tuba.tloustkaZalisu, 2)} mm`]];
    if (p.druh === 'spona' || p.druh === 'drzak') {
      r.push(['Štěrbina', `${f(o.Ls, 1)} × ${f(o.g, 2)} mm`], ['Vůle štěrbiny', `${f(p.sterbina.vule, 2)} mm`], ['Náběh / vchod 45°', `${f(p.sterbina.nabeh, 1)} / ${f(p.sterbina.vchod, 1)} mm`]);
    }
    if (p.druh === 'spona') r.push(['Deska', `${f(2 * o.sp.bx, 1)} × ${f(2 * o.sp.by, 1)} × ${f(p.spona.tl, 1)} mm`], ['Tvar', t(K.NAZVY.tvar[p.spona.tvar])], ['Vstup', t(K.NAZVY.vstup[p.spona.vstup])]);
    if (p.druh === 'klic' || p.druh === 'drzak') {
      r.push([p.druh === 'klic' ? 'Vidlice klíče' : 'Okénko klíče', `${f(o.Ls, 1)} × ${f(o.gk, 2)} mm`], ['Tyč', `Ø ${f(p.klic.d, 1)} mm`], ['Průřez tyče', t(K.NAZVY.prurez[p.klic.prurez])]);
      if (p.druh === 'klic') r.push(['Ramena vidlice', `${f(o.kl.prong, 2)} mm`]);
    }
    if (p.druh === 'drzak') {
      const d = o.dr;
      r.push(['Čep šestihran', `${f(d.s, 2)} mm přes plochy`], ['Lůžko', `${f(d.s + 2 * p.drzak.vule, 2)} mm (vůle ${f(p.drzak.vule, 2)})`], ['Vstup lůžka', `${f(d.e, 2)} mm (přesah ${f(p.drzak.presah, 2)})`], ['Osa klíče nad deskou', `${f(p.drzak.rameno, 1)} mm`]);
    }
    if (p.druh === 'lis') {
      const l = o.ls;
      r.push(['Mezera válečků', `${f(l.gl, 2)} mm`], ['Válečky', `Ø ${f(p.lis.valecD, 1)} × ${f(l.Lv, 1)} mm`], [p.diry === 'kruh' ? 'Díry os (kruh)' : 'Díry os (kapka)', `Ø ${f(2 * l.rh, 2)} mm`], ['Osy', t(K.NAZVY.osa[p.lis.osa])]);
      if (p.lis.osa === 'tistena') r.push(['Otvor válečku', `šestihran ${f(l.bor.s, 2)} mm`]);
    }
    return r;
  }

  function vykres(p, o, meta = {}) {
    const prvky = [], dilo = meta.dilo || 'Vymačkávač tuby';
    const L = (b, s = 0.35, z = false, d) => prvky.push({ t: 'l', b, s, z, d });
    const T = (x, y, txt, h = 2.8, a = 'l', u = 0, max = 0) => { let s = t(String(txt)); if (max && s.length > max) s = s.slice(0, max - 1) + '…'; prvky.push({ t: 'txt', x, y, h, txt: s, a, u }); };
    const sipka = (Q, ux, uy) => L([[Q[0] + ux * 2.2 - uy * 0.7, Q[1] + uy * 2.2 + ux * 0.7], Q, [Q[0] + ux * 2.2 + uy * 0.7, Q[1] + uy * 2.2 - ux * 0.7]], 0.18);
    const kotaH = (x0, x1, y, yRef, txt) => {   // vodorovná kóta ve výšce y, vynášecí čáry od yRef
      L([[x0, yRef + Math.sign(y - yRef)], [x0, y + Math.sign(y - yRef) * 1.5]], 0.18); L([[x1, yRef + Math.sign(y - yRef)], [x1, y + Math.sign(y - yRef) * 1.5]], 0.18);
      L([[x0, y], [x1, y]], 0.18); sipka([x0, y], 1, 0); sipka([x1, y], -1, 0);
      T((x0 + x1) / 2, y - 0.8, txt, 2.5, 'c');
    };
    const kotaV = (y0, y1, x, xRef, txt) => {
      L([[xRef + Math.sign(x - xRef), y0], [x + Math.sign(x - xRef) * 1.5, y0]], 0.18); L([[xRef + Math.sign(x - xRef), y1], [x + Math.sign(x - xRef) * 1.5, y1]], 0.18);
      L([[x, y0], [x, y1]], 0.18); sipka([x, y0], 0, 1); sipka([x, y1], 0, -1);
      T(x - 0.8, (y0 + y1) / 2, txt, 2.5, 'c', 90);
    };

    /* ---------- pohledy ---------- */
    T(OK + 2, OK + 7, p.nazev || dilo, 4.5, 'l', 0, 60);
    T(W0 - OK - 2, OK + 7, meta.druh || K.NAZVY.druh[p.druh], 3.4, 'r');
    const pohledy = (meta.pohledy || []).filter(v => v.polys && v.polys.length);
    const bx = pohledy.map(v => {
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const pl of v.polys) for (const q of pl) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
      return b;
    });
    const plochaW = 160, plochaH = 140, x0p = OK + 6, y0p = OK + 16;
    const sirky = bx.map(b => b[2] - b[0]), vysky = bx.map(b => b[3] - b[1]);
    let m = MERITKA[MERITKA.length - 1];
    for (const mm of MERITKA) {
      const sumW = sirky.reduce((a, b) => a + b * mm + 22, 0), maxH = Math.max(0, ...vysky) * mm + 22;
      if (sumW <= plochaW && maxH <= plochaH) { m = mm; break; }
    }
    let xx = x0p + 14;
    pohledy.forEach((v, i) => {
      const b = bx[i], w = sirky[i] * m, h = vysky[i] * m;
      const X = x => xx + (x - b[0]) * m, Y = y => y0p + plochaH - 18 - (y - b[1]) * m;
      void h;
      const yDole = Y(b[1]);
      for (const pl of v.polys) if (pl.length > 2) L(pl.map(q => [X(q[0]), Y(q[1])]), 0.35, true);
      T(xx + w / 2, yDole + 13, v.nazev, 2.8, 'c');
      kotaH(X(b[0]), X(b[2]), yDole + 6, yDole, f(b[2] - b[0], 1));
      kotaV(Y(b[3]), Y(b[1]), X(b[0]) - 6, X(b[0]), f(b[3] - b[1], 1));
      xx += w + 22;
    });
    T(x0p, y0p + plochaH + 4, `Měřítko ${nazevM(m)} · rozměry v mm · pohledy v tiskové poloze (z nahoru)`, 2.4);

    /* ---------- parametry, kusovník ---------- */
    let y = OK + 18;
    T(182, y, 'Rozměry a vůle', 3.2); y += 1.5;
    for (const [a, b] of meta.rozmery || rozmery(p, o)) { y += 4.4; T(184, y, a, 2.3, 'l', 0, 26); T(285, y, b, 2.3, 'r', 0, 36); L([[182, y + 1.2], [287, y + 1.2]], 0.12); }
    y += 4.4;
    if (meta.material) { y += 4.4; T(184, y, 'Materiál', 2.3); T(285, y, meta.material, 2.3, 'r'); }
    if (meta.hmotnost) { y += 4.4; T(184, y, 'Hmotnost dílů', 2.3); T(285, y, `≈ ${f(meta.hmotnost, 0)} g`, 2.3, 'r'); }
    y += 7;
    T(182, y, 'Kusovník', 3.2); y += 1.5;
    const kus = (meta.kusovnik || []).slice(0, Math.max(0, Math.floor((H0 - OK - 26 - y) / 4.4)));
    for (const [n, ks, pz] of kus) { y += 4.4; T(189, y, `${ks}×`, 2.5, 'r'); T(191, y, n, 2.2, 'l', 0, 40); if (pz) T(285, y + 2.6, pz, 1.8, 'r', 0, 60); L([[182, y + 3.6], [287, y + 3.6]], 0.12); y += 2.4; }

    /* ---------- rám, razítko, kontrolní úsečka ---------- */
    L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    const rx = W0 - OK - 110, ry = H0 - OK - 20;
    L([[rx, ry], [W0 - OK, ry], [W0 - OK, H0 - OK], [rx, H0 - OK]], 0.5, true);
    L([[rx, ry + 10], [W0 - OK, ry + 10]], 0.25); L([[rx + 66, ry], [rx + 66, H0 - OK]], 0.25);
    T(rx + 2, ry + 7, p.nazev || dilo, 3.6, 'l', 0, 34);
    T(rx + 2, ry + 15.5, dilo, 2.5);
    T(rx + 68, ry + 7, meta.datum || '', 2.5);
    T(rx + 68, ry + 15.5, 'rozměry v mm · list 1/1', 2.4);
    const kx = OK + 4, ky = H0 - OK - 4, ref = m >= 2 ? 10 : m >= 1 ? 25 : 50, dl = ref * m;
    L([[kx, ky], [kx + dl, ky]], 0.35); L([[kx, ky - 1.5], [kx, ky + 1]], 0.25); L([[kx + dl, ky - 1.5], [kx + dl, ky + 1]], 0.25);
    T(kx + dl + 2, ky + 1, `= ${f(ref, 0)} mm na dílu (kontrola měřítka)`, 2.3);
    T(OK + 2, H0 - OK - 9, meta.poznamka || 'Rozměry tub jsou typické – ověřte posuvkou. Tiskem neověřeno – lícování vyzkoušejte kalibračními vzorky.', 2.2);
    return { W: W0, H: H0, meritko: nazevM(m), m, prvky };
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
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: opt.tvurce || 'Vymačkávač tuby – výkres' });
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
  if (uzel) module.exports = API; else window.VYTU_VYK = API;
})();
