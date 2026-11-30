/* Ovládací hlavice – výkres A4 naležato (bez DOM, běží i v node).
   Nahoře řez osou (z modelu – rovinou štěrbiny matice nebo příčného otvoru; šrafy, kóty průměru, výšky, náboje a kapsy),
   dole půdorys (obrys z modelu, kapsa čárkovaně). Vpravo parametry a lícované rozměry, kusovník, razítko, kontrolní úsečka 50 mm.
   vykres(p, o, meta) → {W, H, prvky}; meta = {datum, kusovnik: [[název, ks, pozn.]], obrysy (z postav), hmotnost, material}
   svg(v) → text SVG v mm; pdf(jsPDF, v, {pismo, nazev}) → dokument jsPDF. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.OVH;
  const f = (x, d = 1) => K.fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10;
  const MERITKA = [5, 4, 3, 2, 1.5, 1, 0.75, 0.5, 0.4, 0.25, 0.2];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  function vykres(p, o, meta = {}) {
    const prvky = [], k = o.kapsa;
    const L = (b, s = 0.35, z = false, d) => prvky.push({ t: 'l', b, s, z, d });
    const Kr = (x, y, r, s = 0.35, d) => prvky.push({ t: 'k', x, y, r, s, d });
    const T = (x, y, txt, h = 2.8, a = 'l', u = 0) => prvky.push({ t: 'txt', x, y, h, txt: t(String(txt)), a, u });
    const kota = (P1, P2, od, txt) => {
      const dx = P2[0] - P1[0], dy = P2[1] - P1[1], l = Math.hypot(dx, dy);
      if (l < 0.3) return;
      const ux = dx / l, uy = dy / l, nx = uy, ny = -ux;
      const A = [P1[0] + nx * od, P1[1] + ny * od], B = [P2[0] + nx * od, P2[1] + ny * od], sg = Math.sign(od) || 1;
      if (od) {
        L([[P1[0] + nx * sg, P1[1] + ny * sg], [A[0] + nx * sg * 1.5, A[1] + ny * sg * 1.5]], 0.18);
        L([[P2[0] + nx * sg, P2[1] + ny * sg], [B[0] + nx * sg * 1.5, B[1] + ny * sg * 1.5]], 0.18);
      }
      L([A, B], 0.18);
      const sip = (Q, s) => L([[Q[0] + s * (ux * 2.2 - uy * 0.7), Q[1] + s * (uy * 2.2 + ux * 0.7)], Q, [Q[0] + s * (ux * 2.2 + uy * 0.7), Q[1] + s * (uy * 2.2 - ux * 0.7)]], 0.18);
      sip(A, 1); sip(B, -1);
      let uhel = Math.atan2(-uy, ux) * 180 / Math.PI;
      if (uhel > 90.5 || uhel <= -89.5) uhel += 180;
      if (uhel > 180) uhel -= 360;
      const ur = uhel * Math.PI / 180, nah = [-Math.sin(ur), -Math.cos(ur)], kr = l < 10;
      const Mq = kr ? [B[0] + ux * 3, B[1] + uy * 3] : [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      T(Mq[0] + nah[0] * 0.8, Mq[1] + nah[1] * 0.8, txt, 2.6, kr ? 'l' : 'c', uhel);
    };
    /** Šrafy 45° (sudý–lichý: díry se nešrafují). */
    const srafy = (polys, krok) => {
      if (!polys.length) return;
      const Q = polys.map(poly => poly.map(([x, y]) => [x - y, x + y]));
      const vse = Q.flat();
      const u0 = Math.min(...vse.map(a => a[0])), u1 = Math.max(...vse.map(a => a[0]));
      for (let u = Math.ceil(u0 / krok) * krok; u < u1; u += krok) {
        const xs = [];
        for (const q of Q) for (let i = 0; i < q.length; i++) {
          const [a1, b1] = q[i], [a2, b2] = q[(i + 1) % q.length];
          if ((a1 <= u && a2 > u) || (a2 <= u && a1 > u)) xs.push(b1 + (b2 - b1) * (u - a1) / (a2 - a1));
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i + 1 < xs.length; i += 2) L([[(u + xs[i]) / 2, (xs[i] - u) / 2], [(u + xs[i + 1]) / 2, (xs[i + 1] - u) / 2]], 0.13);
      }
    };

    /* ---------- řez a půdorys ve stejném měřítku ---------- */
    const ob = meta.obrysy;
    const prof = o.profil;
    const rez = ob && ob.rez.length ? ob.rez : [prof.map(q => [q[0], q[1]]).concat(prof.slice().reverse().map(q => [-q[0], q[1]]))];
    const pud = ob && ob.pudorys.length ? ob.pudorys : [Array.from({ length: 72 }, (_, i) => [o.R * Math.cos(i * Math.PI / 36), o.R * Math.sin(i * Math.PI / 36)])];
    // levá polovina listu: nahoře řez, pod ním půdorys, obojí ve stejném měřítku
    const W = 124, Hc = 156;
    const m = MERITKA.find(q => (2 * o.R + 30) * q <= W && (o.Ztop + 2 * o.R + 40) * q <= Hc) || MERITKA[MERITKA.length - 1];
    const A1 = { x: OK + 6, y: OK + 14, w: W, h: (o.Ztop + 20) * m }, A2 = { x: OK + 6, y: A1.y + A1.h + 14, w: W, h: (2 * o.R + 14) * m };
    // řez: osa svisle, dosedací čelo dole
    const cx = A1.x + A1.w / 2, cy = A1.y + A1.h - 4;
    const F = (x, z) => [cx + x * m, cy - z * m];
    const polR = rez.map(b => b.map(q => F(q[0], q[1])));
    for (const b of polR) L(b, 0.5, true);
    srafy(polR, 1.4);
    if (ob && ob.krytka && ob.krytka.length) { const pk = ob.krytka.map(b => b.map(q => F(q[0], q[1]))); for (const b of pk) L(b, 0.4, true); srafy(pk, 0.9); }
    L([F(0, -4 / m), F(0, o.Ztop + 4 / m)], 0.18, false, 'o');
    kota(F(-o.R, o.Ztop), F(o.R, o.Ztop), k.otvira === 'nahore' ? 13 : 7, `Ø ${f(2 * o.R, 1)}`);
    kota(F(o.R, 0), F(o.R, o.Ztop), -7, f(o.Ztop, 1));
    if (o.hub && o.hn > 0 && p.druh !== 'hrib') kota(F(-o.rn, 0), F(-o.rn, o.zG), 7 + (o.R - o.rn) * m, f(o.zG, 1));
    if (o.hub) kota(F(-o.rn, 0), F(o.rn, 0), -6, `Ø ${f(2 * o.rn, 1)}`);
    // kapsa
    if (k.tvar !== 'zavit') {
      const z0 = Math.max(0, k.otvira === 'dole' ? k.dno : k.z0), z1 = Math.min(o.Ztop, k.z1);
      const sirK = k.tvar === 'hex' ? k.E : k.D;
      kota(F(-sirK / 2, z1), F(sirK / 2, z1), k.otvira === 'nahore' ? 4 : -(z1 - z0) * m - 14, `${k.tvar === 'hex' ? 'přes rohy ' : 'Ø '}${f(sirK, 2)}`);
      kota(F(sirK / 2, z0), F(sirK / 2, z1), -4, f(z1 - z0, 2));
    } else kota(F(-k.d / 2, Math.min(k.Lz, o.Ztop) / 2), F(k.d / 2, Math.min(k.Lz, o.Ztop) / 2), 0, `${k.vel}×${f(k.P, 2)}`);
    T(A1.x - 2, A1.y - 4, `Řez osou${ob && ob.uhelRezu ? ` (rovina ${f(ob.uhelRezu, 0)}°)` : ''} · ${nazevM(m)}`, 3.4);
    // půdorys
    const px = A2.x + A2.w / 2, py = A2.y + A2.h / 2;
    const P = (x, y) => [px + x * m, py - y * m];
    for (const b of pud) L(b.map(q => P(q[0], q[1])), 0.5, true);
    if (k.tvar === 'hex') {
      const b = []; for (let i = 0; i < 6; i++) { const a = (k.uhel + 60 * i) * Math.PI / 180; b.push(P(k.E / 2 * Math.cos(a), k.E / 2 * Math.sin(a))); }
      L(b, 0.3, true, 'c');
      if (k.otvira === 'bok') { const a = k.uhel * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = k.S / 2; L([P(-s * w, c * w), P(o.R * c - s * w, o.R * s + c * w)], 0.3, false, 'c'); L([P(s * w, -c * w), P(o.R * c + s * w, o.R * s - c * w)], 0.3, false, 'c'); }
    } else if (k.tvar === 'kruh') Kr(...P(0, 0), k.D / 2 * m, 0.3, k.otvira === 'nahore' ? undefined : 'c');
    Kr(...P(0, 0), (k.tvar === 'zavit' ? k.rMaj : k.dS / 2) * m, 0.3, k.rNahore > 0 ? undefined : 'c');
    if (o.miska) Kr(...P(0, 0), o.miska.r * m, 0.3);
    L([P(-o.R - 4, 0), P(o.R + 4, 0)], 0.18, false, 'o'); L([P(0, -o.R - 4), P(0, o.R + 4)], 0.18, false, 'o');
    if (o.pricny) { const a = o.pricny.uhel * Math.PI / 180; L([P(0, 0), P((o.R + 3) * Math.cos(a), (o.R + 3) * Math.sin(a))], 0.25, false, 'c'); }
    kota(P(-o.R, -o.R), P(o.R, -o.R), 6, `Ø ${f(2 * o.R, 1)}`);
    T(A2.x - 2, A2.y - 3, `Půdorys · ${nazevM(m)}`, 3.4);

    /* ---------- parametry ---------- */
    const N = K.NAZVY, radky = [];
    radky.push(['Druh', `${N.druh[p.druh]}${p.druh === 'vroubek' ? ' · ' + N.vroubek[p.vroubek.typ] : p.druh === 'hrib' ? ' · ' + N.hrib[p.hrib.tvar] : ''}`]);
    if (p.druh === 'hvezdice') radky.push(['Laloky', `${o.hv.n}×, výřez ${f(o.hv.h, 1)} mm, R výřezu ${f(o.hv.rv, 1)}`]);
    if (p.druh === 'tulipan') radky.push(['Laloky', `${o.tu.n}×, rozevření ${f(p.tulipan.rozevreni, 0)}°`]);
    if (p.druh === 'vroubek') radky.push(['Vroubky', `${p.vroubek.pocet}× hloubka ${f(p.vroubek.hloubka, 2)}`]);
    radky.push(['Rozměry', `Ø ${f(2 * o.R, 1)} × ${f(o.Ztop, 1)} mm`]);
    radky.push(['Spojovací prvek', `${N.pouzdro[k.typ]} · ${k.vel}${K.VLOZENI[k.typ].length > 1 ? ' · ' + N.vlozeni[k.vlozeni] : ''}`]);
    if (k.tvar === 'hex') radky.push(['Kapsa šestihranu', `s ${f(k.S, 2)} (${f(k.s, 2)} + vůle), hl. ${f(k.Hk, 2)}`]);
    if (k.tvar === 'kruh' && k.typ !== 'vlozka') radky.push(['Kapsa hlavy', `Ø ${f(k.D, 2)}, hl. ${f(k.Hk, 2)}${k.typ === 'vrat' ? `, čtyřhran ${f(k.a, 2)} × ${f(k.f, 1)}` : ''}`]);
    if (k.typ === 'vlozka') radky.push(['Otvor vložky', `Ø ${f(k.D, 2)} × ${f(k.Lv, 1)} (typické – ověřit)`]);
    if (k.tvar === 'zavit') radky.push(['Závit', `${k.vel} × ${f(k.P, 2)}, vůle ${f(p.vule.zavit, 2)}, délka ${f(Math.min(k.Lz, o.Ztop), 1)}`]);
    if (k.tvar !== 'zavit') radky.push(['Otvor dříku', k.pruchozi ? `Ø ${f(k.dS, 2)} · průchozí` : `Ø ${f(k.dS, 2)}`]);
    if (k.pauza) radky.push(['Pauza tisku', `ve výšce ${f(k.pauza.z, 2)} mm`]);
    if (o.miska) radky.push(['Miska', `Ø ${f(2 * o.miska.r, 1)} × ${f(o.miska.h, 1)}${o.krytka ? `, krytka Ø ${f(2 * o.krytka.r, 2)}` : ''}`]);
    if (o.pricny) radky.push(['Příčný otvor', `Ø ${f(2 * o.pricny.r, 1)} ve výšce ${f(o.pricny.z, 1)}`]);
    radky.push(['Tisk', o.poloha === 'vrch' ? 'vrchem dolů, bez podpor' : 'dnem dolů, bez podpor']);
    radky.push(['Materiál', `${meta.material || p.tisk.material}${meta.hmotnost ? `, ${f(meta.hmotnost, 0)} g` : ''}`]);
    let y = 22;
    T(154, y - 4, 'Parametry', 3.2);
    for (const [a, b] of radky) { y += 5; T(154, y, a, 2.5); T(285, y, b, 2.3, 'r'); L([[152, y + 1.3], [287, y + 1.3]], 0.12); }

    /* ---------- kusovník ---------- */
    let yk = Math.max(y + 10, 70);
    T(154, yk, 'Kusovník', 3.2); yk += 1.5;
    const kus = (meta.kusovnik || []).slice(0, Math.floor((H0 - OK - 24 - yk) / 4.4));
    for (const [n, ks, pz] of kus) { yk += 4.4; T(161, yk, `${ks}×`, 2.5, 'r'); T(163, yk, String(n).slice(0, 56), 2.3); if (pz) T(285, yk, String(pz).slice(0, 34), 2, 'r'); L([[152, yk + 1.2], [287, yk + 1.2]], 0.12); }

    /* ---------- rám, razítko, kontrolní úsečka ---------- */
    L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    const rx = W0 - OK - 135, ry = H0 - OK - 22;
    L([[rx, ry], [W0 - OK, ry], [W0 - OK, H0 - OK], [rx, H0 - OK]], 0.5, true);
    L([[rx, ry + 10], [W0 - OK, ry + 10]], 0.25); L([[rx + 85, ry], [rx + 85, H0 - OK]], 0.25);
    T(rx + 2, ry + 7, (p.nazev || 'Hlavice').slice(0, 44), 4);
    T(rx + 2, ry + 15.5, 'Ovládací hlavice', 2.6);
    T(rx + 87, ry + 7, meta.datum || '', 2.6);
    T(rx + 87, ry + 15.5, 'rozměry v mm · list 1/1', 2.6);
    const kx = OK + 4, ky = H0 - OK - 4, dl = Math.min(50 * m, 120);
    L([[kx, ky], [kx + dl, ky]], 0.35); L([[kx, ky - 1.5], [kx, ky + 1]], 0.25); L([[kx + dl, ky - 1.5], [kx + dl, ky + 1]], 0.25);
    T(kx + dl + 2, ky + 1, `= ${f(dl / m, 0)} mm (kontrola měřítka)`, 2.3);
    return { W: W0, H: H0, meritko: nazevM(m), prvky };
  }

  /* ---------- výstupy ---------- */
  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const dash = (d, s) => (d === 'c' ? ` stroke-dasharray="${n3(s * 8 + 1)} ${n3(s * 5 + 0.6)}"` : d === 'o' ? ` stroke-dasharray="${n3(6)} ${n3(1.2)} ${n3(1)} ${n3(1.2)}"` : '');
  function svg(v) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${v.W}mm" height="${v.H}mm" viewBox="0 0 ${v.W} ${v.H}" font-family="Liberation Sans, Arial, Helvetica, sans-serif"><rect width="${v.W}" height="${v.H}" fill="#ffffff"/>`;
    for (const e of v.prvky) {
      if (e.t === 'l') s += `<path d="${e.b.map((q, i) => (i ? 'L' : 'M') + n3(q[0]) + ' ' + n3(q[1])).join('')}${e.z ? 'Z' : ''}" fill="none" stroke="#000" stroke-width="${n3(e.s)}" stroke-linecap="round" stroke-linejoin="round"${dash(e.d, e.s)}/>`;
      else if (e.t === 'k') s += `<circle cx="${n3(e.x)}" cy="${n3(e.y)}" r="${n3(e.r)}" fill="none" stroke="#000" stroke-width="${n3(e.s)}"${dash(e.d, e.s)}/>`;
      else {
        const an = e.a === 'r' ? 'end' : e.a === 'c' ? 'middle' : 'start', rot = e.u ? ` transform="rotate(${n3(-e.u)} ${n3(e.x)} ${n3(e.y)})"` : '';
        s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.h)}" text-anchor="${an}" fill="#000"${rot}>${esc(e.txt)}</text>`;
      }
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x');
  function pdf(jsPDF, v, opt = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Ovládací hlavice – výkres' });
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
      if (e.d === 'c') doc.setLineDashPattern([e.s * 8 + 1, e.s * 5 + 0.6], 0); else if (e.d === 'o') doc.setLineDashPattern([6, 1.2, 1, 1.2], 0);
      if (e.t === 'k') doc.circle(e.x, e.y, e.r, 'S');
      else if (e.b.length === 2 && !e.z) doc.line(e.b[0][0], e.b[0][1], e.b[1][0], e.b[1][1]);
      else { const seg = []; for (let i = 1; i < e.b.length; i++) seg.push([e.b[i][0] - e.b[i - 1][0], e.b[i][1] - e.b[i - 1][1]]); doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], 'S', !!e.z); }
      if (e.d) doc.setLineDashPattern([], 0);
    }
    return doc;
  }

  const API = { vykres, svg, pdf, MERITKA };
  if (uzel) module.exports = API; else window.OVH_VYK = API;
})();
