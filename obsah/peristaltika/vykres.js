/* Peristaltické čerpadlo – výkres A4 naležato (bez DOM, běží i v node).
   Nahoře skříň shora a rotor shora s kótami, dole řez A–A sestavou (y = 0), vpravo rozměry, kusovník a razítko.
   vykres(p, o, meta) → {W, H, prvky}; meta = {datum, pohledy (PERI.postav(…, {pohledy: true})), kusovnik: [[název, ks]], hmotnost, material}
   svg(v) → text SVG v mm; pdf(jsPDF, v, {pismo, nazev}) → dokument jsPDF. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.PERI;
  const f = (x, d = 1) => K.fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10;
  const MERITKA = [3, 2.5, 2, 1.5, 1.25, 1, 0.75, 0.6, 0.5, 0.4, 0.3, 0.25, 0.2];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  /** Klíčové rozměry: [[popis, hodnota]]. */
  function rozmery(p, o) {
    const q = K.prutok(p, o), m = p.motor;
    const r = [
      ['Hadička', `${K.nazevHadicky(p.hadicka)}, ${t(K.HMOTY[p.hadicka.hmota].nazev)}`],
      ['Poloměr dráhy', `R ${f(o.Rt, 2)} mm, ${f(o.A * 180 / Math.PI, 0)}°`],
      ['Mezera kladka – dráha', `${f(o.g, 2)} mm (${t('přitlačení')} ${f(p.draha.prit, 0)} %)`],
      ['Výška prostoru hadičky', `${f(o.zb - o.zl, 1)} mm (${t('zploštělá')} ${f(o.b, 1)} mm)`],
      ['Kladky', `${o.N} × Ø ${f(2 * o.r, 1)} × ${f(o.hr, 1)} mm`],
      ['Osy kladek', `${o.M}, ${t('kružnice')} Ø ${f(2 * o.Rc, 1)} mm`],
      ['Pohon', t(K.MOTORY[p.pohon].nazev)],
    ];
    if (!o.rucni) r.push(['Hřídel', `Ø ${f(m.hridel, 2)} mm${m.tvar === 'D' ? ` / ${f(m.ploska, 2)}` : ''}, +${f(p.vule.hridel, 2)}`]);
    r.push(['Objem na otáčku', `${f(q.ml, 2)} ml`]);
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
    const kruh = (cx, cy, r, s, d) => L(Array.from({ length: 73 }, (_, i) => [cx + r * Math.cos(i * Math.PI / 36), cy + r * Math.sin(i * Math.PI / 36)]), s, false, d);
    const odkaz = (x, y, a, r, l, txt) => {   // odkazová čára z kružnice ven
      const c = Math.cos(a), s = -Math.sin(a), A = [x + r * c, y + r * s], B = [x + (r + l) * c, y + (r + l) * s], sm = c >= 0 ? 1 : -1;
      L([A, B, [B[0] + sm * 3, B[1]]], 0.18); sipka(A, c, s); T(B[0] + sm * 3.6, B[1] + 0.8, txt, 2.3, sm > 0 ? 'l' : 'r');
    };

    T(OK + 2, OK + 7, p.nazev || 'Peristaltické čerpadlo', 4.5, 'l', 0, 60);
    const poh = meta.pohledy || [], ps = poh.find(v => v.jmeno === 'skrin'), pr = poh.find(v => v.jmeno === 'rotor'), rez = poh.find(v => v.jmeno === 'rez');

    /* ---------- skříň a rotor shora ---------- */
    let m = MERITKA[MERITKA.length - 1];
    for (const mm of MERITKA) if ((o.W + 2 * o.Rd) * mm <= 112 && o.DD * mm <= 76) { m = mm; break; }
    const cx = OK + 20 + o.W * m / 2, cy = OK + 24 + o.yb * m, X = x => cx + x * m, Y = y => cy - y * m;
    const oblast = v => { for (const pl of v.polys) if (pl.length > 2) L(pl.map(b => [X(b[0]), Y(b[1])]), 0.35, true); for (const pl of v.vnitrni || []) if (pl.length > 2) L(pl.map(b => [X(b[0]), Y(b[1])]), 0.2, true); };
    if (ps) {
      oblast(ps);
      L([[X(-o.W / 2) - 5, Y(0)], [X(o.W / 2) + 5, Y(0)]], 0.15, false, 'c'); L([[X(0), Y(o.yb) - 3], [X(0), Y(o.yf) + 3]], 0.15, false, 'c');
      T(X(-o.W / 2) - 6, Y(0) - 1, 'A', 2.8, 'r'); T(X(o.W / 2) + 6, Y(0) - 1, 'A', 2.8, 'l');
      const yd = Y(o.yf), xl = X(-o.W / 2);
      const xk = o.Rh * Math.cos(o.beta) - o.tF * Math.sin(o.beta);
      kotaH(X(-xk), X(xk), yd + 5, yd, f(2 * xk, 1));
      kotaH(X(-o.W / 2), X(o.W / 2), yd + 11, yd, f(o.W, 1));
      kotaV(Y(o.yb), yd, xl - 12, xl, f(o.DD, 1));
      const s2 = o.sroubyVika[1][0];
      if (o.tv) kotaH(X(-s2), X(s2), Y(o.yb) - 4, Y(s2), f(2 * s2, 1));
      odkaz(X(0), Y(0), -0.9, 0, o.Rf * m * 0.62, `R ${f(o.Rt, 2)}`);
      T(cx, yd + 17, `${t('Skříň shora')} · ${nazevM(m)}`, 2.6, 'c');
    }
    if (pr) {
      const rx = cx + o.W * m / 2 + 18 + o.Rd * m, ry = cy;
      for (const pl of pr.polys) if (pl.length > 2) L(pl.map(b => [rx + b[0] * m, ry - b[1] * m]), 0.35, true);
      for (const pl of pr.vnitrni || []) if (pl.length > 2) L(pl.map(b => [rx + b[0] * m, ry - b[1] * m]), 0.2, true);
      kruh(rx, ry, o.Rc * m, 0.15, 'c');
      kotaH(rx - o.Rc * m, rx + o.Rc * m, ry - o.Rd * m - 5, ry, `Ø ${f(2 * o.Rc, 1)}`);
      kotaH(rx - o.Rd * m, rx + o.Rd * m, ry + o.Rd * m + 5, ry, `Ø ${f(2 * o.Rd, 1)}`);
      T(rx, ry + o.Rd * m + 11, `${t('Rotor shora')} · ${o.N} × ${o.M}`, 2.6, 'c');
    }

    /* ---------- řez A–A ---------- */
    if (rez) {
      const zMax = Math.max(...rez.casti.flatMap(c => c.polys.flatMap(q => q.map(b => b[1])))), zMin = Math.min(0, ...rez.casti.flatMap(c => c.polys.flatMap(q => q.map(b => b[1]))));
      let md = MERITKA[MERITKA.length - 1];
      for (const mm of MERITKA) if (o.W * mm <= 118 && (zMax - zMin) * mm <= 46) { md = mm; break; }
      const zy = H0 - OK - 24, zx = OK + 80, XX = x => zx + x * md, ZZ = z => zy - (z - zMin) * md;
      for (const c of rez.casti) for (const pl of c.polys) if (pl.length > 2) L(pl.map(b => [XX(b[0]), ZZ(b[1])]), c.jm === 'srouby' || c.jm === 'loziska' ? 0.18 : 0.35, true);
      L([[XX(0), ZZ(zMax) - 4], [XX(0), ZZ(zMin) + 4]], 0.15, false, 'c');
      kotaV(ZZ(o.zb), ZZ(0), XX(-o.W / 2) - 5, XX(-o.X), f(o.zb, 1));
      kotaV(ZZ(o.zl), ZZ(0), XX(-o.W / 2) - 12, XX(-o.X), f(o.zl, 1));
      if (o.tv) kotaV(ZZ(o.zb + o.tv), ZZ(0), XX(o.W / 2) + 6, XX(o.X), f(o.zb + o.tv, 1));
      kotaV(ZZ(o.zb), ZZ(o.zl), XX(o.W / 2) + 13, XX(o.X), f(o.zb - o.zl, 1));
      kotaH(XX(-o.Rt), XX(o.Rt), ZZ(zMin) + 6, ZZ(0), `${f(2 * o.Rt, 2)}`);
      T(zx, zy + 12, `${t('Řez A–A sestavou')} · ${nazevM(md)}`, 2.6, 'c');
    }

    /* ---------- rozměry, kusovník ---------- */
    let y = OK + 16;
    const xr = 186;
    T(xr, y, 'Hlavní rozměry', 3.2); y += 1;
    for (const [a, b] of rozmery(p, o)) { y += 4.2; T(xr + 1, y, a, 2.2, 'l', 0, 28); T(286, y, b, 2.2, 'r', 0, 48); L([[xr, y + 1.2], [287, y + 1.2]], 0.12); }
    if (meta.material) { y += 4.2; T(xr + 1, y, 'Materiál', 2.2); T(286, y, `${meta.material}${meta.hmotnost ? `, ≈ ${f(meta.hmotnost, 0)} g` : ''}`, 2.2, 'r'); }
    y += 7;
    T(xr, y, 'Kusovník', 3.2); y += 0.5;
    const mist = Math.floor((H0 - OK - 24 - y) / 3.7);
    for (const [n, ks] of (meta.kusovnik || []).slice(0, mist)) { y += 3.7; T(xr + 6, y, `${ks}×`, 2.2, 'r'); T(xr + 8, y, n, 2.2, 'l', 0, 72); }

    /* ---------- rám a razítko ---------- */
    L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    const rx = 184, ry = H0 - OK - 18;
    L([[rx, ry], [W0 - OK, ry], [W0 - OK, H0 - OK], [rx, H0 - OK]], 0.5, true);
    L([[rx, ry + 9], [W0 - OK, ry + 9]], 0.25); L([[rx + 66, ry], [rx + 66, H0 - OK]], 0.25);
    T(rx + 2, ry + 6, p.nazev || 'Peristaltické čerpadlo', 3.4, 'l', 0, 34);
    T(rx + 2, ry + 14.5, 'Peristaltické čerpadlo', 2.5); T(rx + 68, ry + 6, meta.datum || '', 2.5); T(rx + 68, ry + 14.5, 'rozměry v mm', 2.4);
    T(OK + 2, H0 - OK - 2.5, 'Rozměry hadičky a převodových motorů ověřte měřením. Přitlačení a vůle vyzkoušejte kalibračním vzorkem.', 2.1);
    return { W: W0, H: H0, m, prvky };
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
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Peristaltické čerpadlo – výkres' });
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
  if (uzel) module.exports = API; else window.PERI_VYK = API;
})();
