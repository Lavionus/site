/* Svěrky a upínky – výkres A4 naležato (bez DOM, běží i v node).
   Nahoře hlavní díl shora v tiskové poloze s důležitými kótami, pod ním týž díl zepředu a ostatní díly shora (každý s měřítkem).
   Vpravo rozměry a vůle, síly, kusovník, razítko.
   vykres(p, o, meta) → {W, H, prvky}; meta = {datum, pohledy (z SVRK.postav), kusovnik: [[název, ks, pozn.]], hmotnost, material}
   svg(v) → text SVG v mm; pdf(jsPDF, v, {pismo, nazev}) → dokument jsPDF (prvky jako plnicka_kapsli/vykres.js). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.SVRK;
  const f = (x, d = 1) => K.fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10;
  const MERITKA = [3, 2.5, 2, 1.5, 1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.1];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  /** Klíčové rozměry: [[popis, hodnota]]. */
  function rozmery(p, o) {
    const r = [], a = (n, v) => r.push([n, v]), mm = x => `${f(x, 2)} mm`;
    if (p.druh === 'c') {
      a('Rozevření', mm(o.G)); a('Vyložení', mm(o.L)); a('Průřez hřbetu', `${f(o.h)} × ${f(o.T)} mm`); a('Mezi rameny', mm(o.A)); a('Zaoblení uvnitř', mm(o.r));
      if (o.K) { a('Šroub', `${o.K.nazev} × ${o.Lb || '?'}`); a('Kapsa na matici', `${f(o.sn, 2)} × ${f(o.mn, 2)} mm`); a('Díra na šroub', `Ø ${mm(o.dz)}`); a('Hlavice', `Ø ${mm(o.Dhl)}`); }
      else { a('Závit', `Ø ${f(o.D)} × ${f(o.P)} mm`); a('Vůle závitu', mm(p.vule.zavit)); a('Délka šroubu', mm(o.Ls)); }
      a('Patka', `${f(o.pat.W)} × ${f(o.pat.W)} × ${f(o.pat.H)} mm`);
    } else if (p.druh === 'excentr') {
      a('Dílec', mm(o.t)); a('Rozsah tlouštěk', `${f(o.tMin)}–${f(o.tMax)} mm`); a('Poloměr excentru', mm(o.R)); a('Výstřednost', mm(o.e)); a('Úhel při sevření', `${f(o.ts)}°`); a('Vyložení', mm(o.L));
      a('Čep nad čelistí', mm(o.vp)); a('Čep', `${o.K.nazev} × ${o.Lb || '?'}`); a('Délka páky', mm(o.Ll)); a('Tloušťka těla', mm(o.T));
    } else if (p.druh === 'klin') {
      a('Dílec', mm(o.t)); a('Rozsah tlouštěk', `${f(o.tMin)}–${f(o.tMax)} mm`); a('Mezi dorazy', mm(o.D)); a('Úhel klínu', `${f(o.al, 1)}°`); a('Klín', `${f(o.Lk)} × ${f(o.t0)}–${f(o.tlusty)} × ${f(o.hk)} mm`); a('Zdvih', mm(o.zdvih)); a('Hřbet', mm(o.h)); a('Dorazy', mm(o.ha)); a('Šířka těla', mm(o.T));
    } else if (p.druh === 'rohy') {
      if (o.druh === 'uhelnik') { a('Ramena', mm(o.L)); a('Šířka ramene', mm(o.S)); a('Tloušťka', mm(o.T)); a('Otvory', `Ø ${mm(o.d)}`); }
      else { a('Rohy', o.sada.map(s => `${s.ks} × ${f(s.w)}°`).join(', ')); a('Rám', p.rohy.tvar === 'pravidelny' ? mm(p.rohy.a) : `${f(p.rohy.a)} × ${f(p.rohy.b)} mm`); a('Rameno', mm(p.rohy.rameno)); a('Stěna', mm(p.rohy.stena)); a('Drážka', `${f(o.vd)} × ${f(p.rohy.drazka)} mm`); a('Osazení', `${f(p.rohy.osazeni)} × ${f(o.zb)} mm`); a('Délka popruhu', mm(Math.round(o.popruh))); }
    } else if (p.druh === 'celisti') {
      a('Čelist', `${f(o.W)} × ${f(o.H)} × ${f(o.t)} mm`); a('Lícní plocha', t(K.NAZVY.profil[o.profil])); if (o.hl) a('Hloubka tvaru', mm(o.hl)); a('Mezera při sevření', mm(o.gapSv));
      if (/^luzko/.test(o.profil)) a('Průměr dílce', mm(p.celisti.prumer));
      if (o.tl) a('Lem', `${f(o.lz)} × ${f(o.tl)} mm`); if (o.mag) a('Kapsy na magnety', `${o.mag.mista.length} × Ø ${f(o.mag.d, 2)} × ${f(o.mag.h, 2)}`);
    } else {
      a('Rameno', `${f(o.L)} × ${f(o.W)} × ${f(o.H)} mm`); a('Šroub od nosu', mm(o.a)); a('Šroub od opěry', mm(o.b)); a('Drážka na šroub', mm(o.dz)); a('Šroub', `${o.K.nazev} × ${o.Lb || '?'}`);
      if (o.stupne) a('Stupně', `${p.upinka.stupnu} × ${f(p.upinka.stupen)} mm, ${t('první')} ${f(p.upinka.prvni)}`);
      a('T-drážka', `${f(p.upinka.drazkaA)} / ${f(p.upinka.drazkaB)} × ${f(p.upinka.drazkaC)} mm`); a('Kámen', `${f(o.ks.hlB)} × ${f(o.ks.hlV + o.ks.krV)} × ${f(o.ks.L)} mm`);
    }
    return r;
  }
  /** Kóty uvnitř hlavního pohledu: [směr, od, do, poloha na druhé ose, text]. */
  function vnitrniKoty(p, o) {
    if (p.druh === 'c') return [['h', 0, o.L, o.A * 0.42, f(o.L)], ['v', 0, o.A, o.L * 0.85, f(o.A)], ['h', -o.h, 0, o.A * 0.7, f(o.h)]];
    if (p.druh === 'excentr') return [['h', 0, o.L, (o.vp - o.hc) * 0.4, f(o.L)], ['v', 0, o.vp - o.hc, o.L * 0.85, f(o.vp - o.hc)], ['h', -o.h, 0, (o.vp - o.hc) * 0.75, f(o.h)]];
    if (p.druh === 'klin') return [['h', 0, o.D, o.hu * 0.5, f(o.D)], ['v', -o.h, 0, o.D / 2, f(o.h)], ['h', -o.ha, 0, o.hu * 0.3, f(o.ha)]];
    if (p.druh === 'rohy' && o.druh === 'uhelnik') return [['h', 0, o.xo, o.S / 2, f(o.xo)], ['v', 0, o.S, o.S + (o.xo - o.S) * 0.35, f(o.S)]];
    if (p.druh === 'upinka') return [['h', o.x0, o.x1, 0, f(o.x1 - o.x0)], ['h', 0, o.x0, -o.W * 0.28, f(o.x0)]];
    return [];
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

    T(OK + 2, OK + 7, p.nazev || 'Svěrka', 4.5, 'l', 0, 60);
    T(W0 - OK - 2, OK + 7, K.NAZVY.druh[p.druh], 3.4, 'r');
    const P = meta.pohledy || [], hl = p.druh === 'excentr' ? P[1] : P[0], ostatni = P.filter(x => x !== hl && !(p.druh === 'excentr' && x === P[0]) && !(p.druh === 'celisti' && p.celisti.profil !== 'vlastni'));
    /** Pohled do okénka (x, y, w, h) s celkovými kótami; vrátí měřítko. */
    const okno = (polys, x, y, w, h, popis, koty) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const pl of polys) for (const q of pl) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
      const bw = x1 - x0, bh = y1 - y0;
      let m = MERITKA[MERITKA.length - 1];
      for (const mm of MERITKA) if (bw * mm <= w - 14 && bh * mm <= h - 17) { m = mm; break; }
      const sx = x + 11 + (w - 14 - bw * m) / 2, sy = y + 2 + (h - 17 - bh * m) / 2, X = q => sx + (q - x0) * m, Y = q => sy + (y1 - q) * m;
      for (const pl of polys) if (pl.length > 2) L(pl.map(q => [X(q[0]), Y(q[1])]), 0.32, true);
      kotaH(X(x0), X(x1), Y(y0) + 5.5, Y(y0), f(bw)); kotaV(Y(y1), Y(y0), X(x0) - 5, X(x0), f(bh));
      const obe = new Set((koty || []).map(k => k[0])).size > 1, kriz = d => (obe && Math.abs(d) > 18 ? 0.25 : 0.5); // křížící se kóty: čísla mimo průsečík
      for (const [s, a, b, c, txt] of koty || []) {
        if (s === 'h') { const yy = Y(c); L([[X(a), yy], [X(b), yy]], 0.18); sipka([X(a), yy], 1, 0); sipka([X(b), yy], -1, 0); T(X(a) + (X(b) - X(a)) * kriz(X(b) - X(a)), yy - 0.8, txt, 2.3, 'c'); }
        else { const xx = X(c); L([[xx, Y(a)], [xx, Y(b)]], 0.18); sipka([xx, Y(a)], 0, -1); sipka([xx, Y(b)], 0, 1); T(xx - 0.8, Y(a) + (Y(b) - Y(a)) * kriz(Y(b) - Y(a)), txt, 2.3, 'c', 90); }
      }
      T(x + w / 2, y + h - 1.5, `${t(popis)} · ${nazevM(m)}`, 2.4, 'c');
      return m;
    };
    let m = 1;
    if (hl) {
      m = okno(hl.shora, OK + 2, OK + 10, 158, 96, `${t(hl.nazev)} – ${t('shora')}`, vnitrniKoty(p, o));
      const dolni = [[hl.zepredu, `${t(hl.nazev)} – ${t('zepředu')}`]].concat(ostatni.slice(0, 3).map(d => (d.jmeno === 'opera' ? [d.zepredu, `${t(d.nazev)}, ${t('šířka')} ${f(d.obal[4] - d.obal[1])}`] : [d.shora, `${t(d.nazev)}, ${t('výška')} ${f(d.obal[5])}`])));
      const w = 158 / dolni.length;
      dolni.forEach(([polys, popis], i) => okno(polys, OK + 2 + i * w, OK + 110, w, 68, popis));
    }

    /* ---------- parametry, kusovník ---------- */
    let y = OK + 16;
    const xr = 176;
    T(xr, y, 'Rozměry a vůle', 3.2); y += 1.5;
    const radek = (a, b) => { y += 4.4; T(xr + 2, y, a, 2.2, 'l', 0, 34); T(285, y, b, 2.2, 'r', 0, 44); L([[xr, y + 1.2], [287, y + 1.2]], 0.12); };
    for (const [a, b] of rozmery(p, o)) radek(a, b);
    if (meta.material) radek('Materiál', t(meta.material));
    if (meta.hmotnost) radek('Hmotnost dílů', `≈ ${f(meta.hmotnost, 0)} g`);
    if (meta.sila) radek('Nejvyšší síla (hrubý odhad)', `${f(meta.sila, 0)} N`);
    y += 7;
    T(xr, y, 'Kusovník', 3.2); y += 1.5;
    const kus = (meta.kusovnik || []).slice(0, Math.max(0, Math.floor((H0 - OK - 26 - y) / 6.8)));
    for (const [n, ks, pz] of kus) { y += 4; T(xr + 7, y, `${ks}×`, 2.4, 'r'); T(xr + 9, y, n, 2.2, 'l', 0, 52); if (pz) T(285, y + 2.6, pz, 1.8, 'r', 0, 66); L([[xr, y + 3.7], [287, y + 3.7]], 0.12); y += 2.8; }

    /* ---------- rám a razítko ---------- */
    L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    const rx = W0 - OK - 110, ry = H0 - OK - 20;
    L([[rx, ry], [W0 - OK, ry], [W0 - OK, H0 - OK], [rx, H0 - OK]], 0.5, true);
    L([[rx, ry + 10], [W0 - OK, ry + 10]], 0.25); L([[rx + 66, ry], [rx + 66, H0 - OK]], 0.25);
    T(rx + 2, ry + 7, p.nazev || 'Svěrka', 3.6, 'l', 0, 34);
    T(rx + 2, ry + 15.5, 'Svěrky a upínky', 2.5);
    T(rx + 68, ry + 7, meta.datum || '', 2.5);
    T(rx + 68, ry + 15.5, 'rozměry v mm · list 1/1', 2.4);
    T(OK + 2, H0 - OK - 2.5, 'Díly jsou kreslené v tiskové poloze. Tiskem neověřeno – vůle vyzkoušejte na kalibračních vzorcích.', 2.1);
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
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Svěrky a upínky – výkres' });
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
  if (uzel) module.exports = API; else window.SVRK_VYK = API;
})();
