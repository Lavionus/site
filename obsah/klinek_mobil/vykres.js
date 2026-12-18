/* Klínek pod mobil – výkres A4 naležato (bez DOM, běží i v node).
   Vlevo nahoře bokorys sestavy (stůl, telefon čárkovaně, díl, úhel, kam díl položit), vlevo dole profil dílu
   ve větším měřítku (šrafovaný, otvory odlehčení, kóty výšky, hloubky, úhlu, čela). Vpravo parametry, tabulka úhlů
   (otočný a stupňovitý klín), kusovník, razítko, kontrolní úsečka 50 mm.
   vykres(p, o, meta) → {W, H, prvky}; meta = {datum, kusovnik: [[název, ks, pozn.]], profil (z postav), hmotnost, material}
   svg(v) → text SVG v mm; pdf(jsPDF, v, {pismo, nazev}) → dokument jsPDF (vzor sloup_krabice/vykres.js). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.KLIN;
  const f = (x, d = 1) => K.fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10;
  const MERITKA = [4, 3, 2.5, 2, 1.5, 1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  function vykres(p, o, meta = {}) {
    const prvky = [];
    const L = (b, s = 0.35, z = false, d) => prvky.push({ t: 'l', b, s, z, d });
    const T = (x, y, txt, h = 2.8, a = 'l', u = 0, max = 0) => { let s = t(String(txt)); if (max && s.length > max) s = s.slice(0, max - 1) + '…'; prvky.push({ t: 'txt', x, y, h, txt: s, a, u }); };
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
    /** Oblouk úhlu se středem C (v mm výkresu), od úhlu a0 do a1 (rad, matematicky, y nahoru). */
    const oblouk = (C, r, a0, a1, txt) => {
      const b = [];
      for (let i = 0; i <= 16; i++) { const a = a0 + (a1 - a0) * i / 16; b.push([C[0] + r * Math.cos(a), C[1] - r * Math.sin(a)]); }
      L(b, 0.18);
      const am = (a0 + a1) / 2;
      T(C[0] + (r + 2) * Math.cos(am), C[1] - (r + 2) * Math.sin(am) + 1, txt, 2.6);
    };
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
    const iK = Math.min(o.konfig.length, Math.max(1, p.nahled.poloha)) - 1, c = o.konfig[iK];
    // profil v souřadnicích sestavy (otočný klín natočený do zvolené polohy)
    const profil0 = (meta.profil && meta.profil.length ? meta.profil : [o.P]);
    const doSest = q => {
      if (c.theta === undefined) return q;
      const cs = Math.cos(c.theta), sn = Math.sin(c.theta);
      let x = q[0] * cs - q[1] * sn; const z = q[0] * sn + q[1] * cs;
      if (c.flip) x = -x;
      return [x + c.dx, z + c.dz];
    };
    const profilS = profil0.map(b => b.map(doSest));
    const vse = profilS.flat(), px0 = Math.min(...vse.map(q => q[0])), px1 = Math.max(...vse.map(q => q[0])), pz1 = Math.max(...vse.map(q => q[1]));

    /* ---------- 1) bokorys sestavy ---------- */
    const ca = Math.cos(c.alfa), sa = Math.sin(c.alfa);
    const piv = c.C ? [c.C[0], c.C[1]] : [c.pivot, 0];
    const tel = [piv, [piv[0] + o.L * ca, piv[1] + o.L * sa], [piv[0] + o.L * ca - o.T * sa, piv[1] + o.L * sa + o.T * ca], [piv[0] - o.T * sa, piv[1] + o.T * ca]];
    const sx0 = Math.min(px0, ...tel.map(q => q[0])) - 8, sx1 = Math.max(px1, ...tel.map(q => q[0])) + 8, sz1 = Math.max(pz1, ...tel.map(q => q[1])) + 4;
    const A1 = { x: OK + 8, y: OK + 10, w: 128, h: 62 };
    const m1 = MERITKA.find(m => (sx1 - sx0) * m <= A1.w && sz1 * m <= A1.h) || 0.15;
    const P1 = (x, z) => [A1.x + (x - sx0) * m1, A1.y + A1.h - z * m1];
    L([P1(sx0, 0), P1(sx1, 0)], 0.25);
    for (let x = Math.ceil(sx0 / 6) * 6; x < sx1; x += 6) L([P1(x, 0), P1(x - 2.5 / m1, -2.5 / m1)], 0.13);
    for (const b of profilS) L(b.map(q => P1(q[0], q[1])), 0.4, true);
    L(tel.map(q => P1(q[0], q[1])), 0.3, true, 'c');
    oblouk(P1(piv[0], piv[1]), Math.min(18, o.L * m1 * 0.3), 0, c.alfa, `${f(c.uhel, 1)}°`);
    if (c.opora !== 'rampa') kota(P1(piv[0], 0), P1(px0, 0), 6, `${f(c.polozit, 0)}`);
    T(A1.x, A1.y - 3, `Bokorys sestavy · ${nazevM(m1)}${o.konfig.length > 1 ? ` · poloha ${iK + 1}: ${f(c.uhel, 0)}°` : ''}`, 3.4);
    if (c.opora !== 'rampa') T(A1.x, A1.y + A1.h + 12, `Spodní hrana telefonu ${f(c.polozit, 0)} mm před dílem${c.opora === 'stupen' ? ' (horní hrana dosedne na stupeň)' : ''}.`, 2.4);

    /* ---------- 2) profil dílu ---------- */
    const A2 = { x: OK + 8, y: 114, w: 128, h: 64 };
    const pzMin = Math.min(...vse.map(q => q[1]));
    const m2 = MERITKA.find(m => (px1 - px0 + 16) * m <= A2.w && (pz1 - pzMin + 8) * m <= A2.h) || 0.15;
    const P2 = (x, z) => [A2.x + 6 + (x - px0) * m2, A2.y + A2.h - (z - pzMin) * m2];
    const obr = profilS.map(b => b.map(q => P2(q[0], q[1])));
    srafy(obr, 1.6);
    for (const b of obr) L(b, 0.45, true);
    // kóty
    const zD = o.zDno;
    kota(P2(px0, pzMin), P2(px1, pzMin), -6, f(px1 - px0, 1));
    kota(P2(px1, pzMin), P2(px1, pz1), -6, f(pz1 - pzMin, 1));
    if (p.druh === 'klinek') {
      kota(P2(o.x0, zD), P2(o.x0, o.h0), 6, f(o.h0 - zD, 1));
    }
    if (p.druh === 'rampa') {
      kota(P2(o.F[0], zD), P2(o.F[0], o.F[1]), 6, f(o.F[1] - zD, 1));
      kota(P2(o.C[0], o.C[1]), P2(o.S1[0], o.S1[1]), -4, f(p.geom.stopH, 1));
      kota(P2(o.C[0], o.C[1]), P2(o.B[0], o.B[1]), -6, f(o.Lr, 0));
    }
    if (p.druh === 'stupne') for (const s of o.stupne) kota(P2(s.a, s.hA), P2(s.b, s.hB), -3, `${f(s.uhel, 0)}°`);
    if (p.druh === 'vlastni') {   // úseky profilu: úhel od stolu a délka (krátké jen v tabulce vpravo)
      o.useky.forEach((s, i) => {
        let a = doSest(o.V[i]), b = doSest(o.V[i + 1]);
        if (c.flip) [a, b] = [b, a];
        if (s.d * m2 >= 9) kota(P2(a[0], a[1]), P2(b[0], b[1]), -3, `${f(c.flip ? -s.u : s.u, 1)}° × ${f(s.d, 1)}`);
      });
    }
    if (p.druh !== 'otocny' && p.druh !== 'vlastni') {
      const zt = p.druh === 'rampa' ? o.C : [o.x0, o.h0];
      oblouk(P2(zt[0], zt[1]), 10, 0, o.alfa, `${f(o.uhel, 1)}°`);
      L([P2(zt[0], zt[1]), P2(zt[0] + 14 / m2, zt[1])], 0.13, false, 'c');
    }
    T(A2.x, A2.y - 5, `Profil dílu (pohled z boku) · ${nazevM(m2)}${meta.otvoru ? ` · ${meta.otvoru} otvorů odlehčení` : ''}`, 3.4);

    /* ---------- parametry ---------- */
    const N = K.NAZVY, radky = [];
    radky.push(['Díl', `${t(N.druh[p.druh])}`]);
    radky.push(['Telefon', `${f(o.L, 1)} × ${f(o.Wt, 1)} × ${f(o.T, 1)} mm s obalem, ${t(N.orientace[p.telefon.orientace])}`]);
    if (p.druh === 'klinek') radky.push(['Úhel a opora', `${f(o.uhel, 1)}°, opora do ${f(o.kontakt.s1, 0)} mm (${f(o.kontakt.s1 / o.L * 100, 0)} % délky)${p.geom.zarazka ? ', zadní hrana' : ''}`]);
    if (p.druh === 'rampa') radky.push(['Úhel a rampa', `${f(o.uhel, 1)}°, rampa ${f(o.Lr, 0)} mm, zarážka ${f(p.geom.stopH, 1)} × ${f(o.stopT, 1)} mm`]);
    if (p.druh === 'otocny') radky.push(['Úhly', o.konfig.map(x => `${f(x.uhel, 0)}°`).join(' · ')]);
    if (p.druh === 'vlastni') radky.push(['Profil (úhel × délka)', K.textProfilu(o.useky)]);
    if (p.druh === 'vlastni') radky.push(['Polohy zařízení', o.konfig.map(x => `${f(x.uhel, 1)}°`).join(' · ')]);
    if (p.druh === 'stupne') radky.push(['Stupně', `${o.stupne.map(x => `${f(x.uhel, 0)}°`).join(' · ')}, hloubka ${f(p.geom.stupenD, 0)} mm`]);
    radky.push(['Rozměr dílu', `${f(o.hloubka, 1)} × ${f(o.W, 1)} × ${f(o.vyska, 1)} mm${o.rezim === 'dve' ? ` (2 × ${f(o.sir.podlozka)} mm)` : ''}`]);
    radky.push(['Výplň', p.vypln.vzor === 'plny' ? N.vzor.plny : `${N.vzor[p.vypln.vzor]}, buňka ${f(p.vypln.bunka, 1)}, žebro ${f(p.vypln.zebro, 1)}, rám ${f(p.vypln.okraj, 1)} mm`]);
    if (o.kabel) radky.push(['Kabel', [o.kabel.kon ? t(N.konektor[o.kabel.kon.druh]) : '', o.kabel.podelna || o.kabel.pricna ? `drážka Ø ${f(2 * o.kabel.r, 1)}${o.kabel.zacvak ? `, ústí ${f(o.kabel.usti, 2)}` : ''}` : '', o.kabel.spona ? 'spona vzadu' : ''].filter(Boolean).join(', ')]);
    if (o.nab) radky.push(['Nabíječka', `${o.nab.typ === 'kruzek' ? 'kroužek' : 'kapsa'} Ø ${f(2 * o.nab.R, 1)} × ${f(o.nab.hl, 1)} mm, střed ${f(o.nab.s, 0)} mm od zarážky`]);
    if (o.noz) radky.push(['Nožičky', `${o.nozicky.length} × Ø ${f(p.protiskluz.nD)} v kapsách ${f(p.protiskluz.nH, 1)} mm`]);
    radky.push(['Tisk', `${meta.material || p.tisk.material}, ${o.poloha === 'bok' ? 'na boku' : 'spodkem dolů'}, bez podpor${meta.hmotnost ? `, ${f(meta.hmotnost, 0)} g` : ''}`]);
    let y = 22;
    T(154, y - 4, 'Parametry', 3.2);
    for (const [a, b] of radky) { y += 5; T(154, y, a, 2.5); T(285, y, b, 2.3, 'r', 0, 62); L([[152, y + 1.3], [287, y + 1.3]], 0.12); }
    if (o.konfig.length > 1) {
      y += 9; T(154, y, 'Polohy', 3.2); y += 1.5;
      y += 4.4; T(154, y, 'úhel', 2.2); T(185, y, 'výška opory', 2.2, 'r'); T(222, y, 'telefon před dílem', 2.2, 'r'); T(285, y, p.druh === 'otocny' ? 'opora (% délky)' : p.druh === 'vlastni' ? 'jak leží' : 'stupeň nad předchozím', 2.2, 'r');
      for (const [i, x] of o.konfig.entries()) {
        y += 4.4;
        T(154, y, `${f(x.uhel, 1)}°`, 2.5); T(185, y, `${f(x.vyska, 1)} mm`, 2.5, 'r'); T(222, y, `${f(x.polozit, 0)} mm`, 2.5, 'r');
        T(285, y, p.druh === 'otocny' ? `${f(x.s0 / o.L * 100, 0)}–${f(Math.min(x.s1, o.L) / o.L * 100, 0)} %` : p.druh === 'vlastni' ? `${K.NAZVY.zpusob[x.zpusob]}${x.flip ? ', z druhé strany' : ''}` : i ? `${f(o.stupne[i].stupen, 1)} mm` : '–', 2.5, 'r');
        L([[152, y + 1.2], [287, y + 1.2]], 0.12);
      }
    }
    /* ---------- kusovník ---------- */
    let yk = Math.max(y + 10, 96);
    T(154, yk, 'Kusovník', 3.2); yk += 1.5;
    const kus = (meta.kusovnik || []).slice(0, Math.max(0, Math.floor((H0 - OK - 26 - yk) / 4.4)));
    for (const [n, ks, pz] of kus) { yk += 4.4; T(161, yk, `${ks}×`, 2.5, 'r'); T(163, yk, n, 2.3, 'l', 0, 52); if (pz) T(285, yk, pz, 2, 'r', 0, 40); L([[152, yk + 1.2], [287, yk + 1.2]], 0.12); }

    /* ---------- rám, razítko, kontrolní úsečka ---------- */
    L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    const rx = W0 - OK - 135, ry = H0 - OK - 22;
    L([[rx, ry], [W0 - OK, ry], [W0 - OK, H0 - OK], [rx, H0 - OK]], 0.5, true);
    L([[rx, ry + 10], [W0 - OK, ry + 10]], 0.25); L([[rx + 85, ry], [rx + 85, H0 - OK]], 0.25);
    T(rx + 2, ry + 7, p.nazev || 'Klínek', 4, 'l', 0, 40);
    T(rx + 2, ry + 15.5, 'Klínek pod mobil', 2.6);
    T(rx + 87, ry + 7, meta.datum || '', 2.6);
    T(rx + 87, ry + 15.5, 'rozměry v mm · list 1/1', 2.6);
    const kx = OK + 4, ky = H0 - OK - 4, ref = m2 >= 2 ? 25 : 50, dl = ref * m2;
    L([[kx, ky], [kx + dl, ky]], 0.35); L([[kx, ky - 1.5], [kx, ky + 1]], 0.25); L([[kx + dl, ky - 1.5], [kx + dl, ky + 1]], 0.25);
    T(kx + dl + 2, ky + 1, `= ${f(dl / m2, 0)} mm v profilu (kontrola měřítka)`, 2.3);
    return { W: W0, H: H0, meritko: nazevM(m2), m: m2, prvky };
  }

  /* ---------- výstupy (stejné jako sloup_krabice) ---------- */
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
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/→/g, '->').replace(/·/g, '-');
  function pdf(jsPDF, v, opt = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Klínek pod mobil – výkres' });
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

  /** Kontrolní šablona 1:1 (A4 naležato): obrys zad telefonu (pohled na záda – telefon displejem dolů, horní hrana vpravo),
      opora, fotomodul a kapsa, výřezy na prst, kontrolní úsečka 100 mm. Souřadnice: x = x0 + s, y = cy + y (zrcadlí pohled shora). */
  function sablona(p, o, meta = {}) {
    const prvky = [];
    const L = (b, s = 0.35, z = false, d) => prvky.push({ t: 'l', b, s, z, d });
    const T = (x, y, txt, h = 3, a = 'l', u = 0) => prvky.push({ t: 'txt', x, y, h, txt: t(String(txt)), a, u });
    const Lt = o.L, W = o.Wt, x0 = (W0 - Lt) / 2, cy = 122;
    const X = sx => x0 + sx, Y = y => cy + y;
    const obd = (s0, s1, y0, y1, sir, d) => L([[X(s0), Y(y0)], [X(s1), Y(y0)], [X(s1), Y(y1)], [X(s0), Y(y1)]], sir, true, d);
    T(OK, OK + 6, 'Kontrolní šablona 1:1 – fotoaparát a opora', 5);
    T(OK, OK + 12, `${meta.nazev || p.nazev || ''} · ${K.NAZVY.druh[p.druh]} · ${meta.datum || ''}`, 3);
    T(OK, OK + 19, '1. Tiskněte v měřítku 100 % (bez přizpůsobení stránce) a změřte kontrolní úsečku 100 mm.', 3);
    T(OK, OK + 24, '2. Položte telefon displejem dolů do obrysu, horní hranou doprava.', 3);
    T(OK, OK + 29, '3. Fotoaparát musí ležet celý uvnitř silného obdélníku (kapsa). Když neleží, opravte jeho polohu v oddílu Fotoaparát.', 3);
    if (Lt > W0 - 2 * OK || W > H0 - 70) { T(OK, OK + 40, `Telefon ${f(Lt, 0)} × ${f(W, 0)} mm se na A4 nevejde – šablona by nebyla 1:1.`, 4); return { W: W0, H: H0, prvky }; }
    // obrys telefonu (se zaoblenými rohy)
    const r = Math.min(9, W / 6), ob = [];
    for (const [cx, cyy, a0] of [[Lt - r, W / 2 - r, 0], [r, W / 2 - r, 90], [r, -W / 2 + r, 180], [Lt - r, -W / 2 + r, 270]]) {
      for (let i = 0; i <= 6; i++) { const a = (a0 + 15 * i) * Math.PI / 180; ob.push([X(cx + r * Math.cos(a)), Y(cyy + r * Math.sin(a))]); }
    }
    L(ob, 0.5, true);
    // opora (šrafy 45° po 4 mm) pro zvolenou polohu
    const c = o.chyba ? null : o.konfig[Math.min(o.konfig.length, Math.max(1, p.nahled.poloha)) - 1];
    if (c) {
      for (const [ya, yb] of (p.druh === 'otocny' ? [[-o.W / 2, o.W / 2]] : o.pady)) {
        const s0 = Math.max(0, c.s0), s1 = Math.min(Lt, c.s1), y0 = Math.max(-W / 2, ya), y1 = Math.min(W / 2, yb);
        if (!(s1 > s0 && y1 > y0)) continue;
        obd(s0, s1, y0, y1, 0.2, 'c');
        for (let k = s0 - (y1 - y0); k < s1; k += 4) {   // čára s − (y − y0) = k
          const a = [Math.max(s0, k), 0], b = [Math.min(s1, k + (y1 - y0)), 0];
          if (b[0] - a[0] < 0.2) continue;
          L([[X(a[0]), Y(y0 + a[0] - k)], [X(b[0]), Y(y0 + b[0] - k)]], 0.12);
        }
        T(X(s0) + 1.5, Y(y1) - 1.5, 'opora', 2.4);
      }
    }
    // fotomodul (čárkovaně) a kapsa (silně)
    const km = o.chyba ? null : o.kamera;
    if (km) {
      obd(km.s0, km.s1, km.y0, km.y1, 0.3, 'c');
      T(X(km.s0) + 1, Y(km.y1) - 1.2, 'fotoaparát', 2.4);
      const k0 = o.kapsy[0];
      if (k0) { obd(k0.s0, k0.s1, k0.y0, k0.y1, 0.8); T(X(k0.s0), Y(k0.y0) - 2, `kapsa ${f(k0.s1 - k0.s0, 0)} × ${f(k0.y1 - k0.y0, 0)} mm`, 2.6); }
      else T(X(km.s0), Y(km.y0) - 2, o.kameraOpora.length ? 'bez kapsy – fotoaparát leží na opoře!' : 'mimo oporu – kapsa není potřeba', 2.6);
    }
    // výřezy na prst
    if (o.prst && !o.chyba) {
      const pr = o.prst;
      for (const sg of [1, -1]) L([[X(pr.s - pr.R), Y(sg * o.W / 2)], [X(pr.s), Y(sg * (o.W / 2 - pr.R))], [X(pr.s + pr.R), Y(sg * o.W / 2)]], 0.3, false, 'c');
      T(X(pr.s), Y(o.W / 2) + 4.5, 'výřez na prst', 2.4, 'c');
    }
    // popisky hran a kontrolní úsečka
    T(X(Lt) + 3, cy, 'horní hrana', 3, 'c', 90);
    T(X(0) - 3, cy, 'spodní hrana (k vám)', 3, 'c', 90);
    T(X(Lt / 2), Y(-W / 2) - 2, `${p.telefon.obal > 0 ? 'obrys i s obalem · ' : ''}${f(Lt, 1)} × ${f(W, 1)} mm · pohled na záda telefonu`, 2.6, 'c');
    const uy = H0 - OK - 4;
    L([[OK, uy], [OK + 100, uy]], 0.35);
    for (let i = 0; i <= 10; i++) L([[OK + 10 * i, uy - (i % 5 ? 1.5 : 3)], [OK + 10 * i, uy]], 0.25);
    T(OK + 102, uy + 1, 'kontrolní úsečka 100 mm', 2.6);
    return { W: W0, H: H0, prvky };
  }

  const API = { vykres, sablona, svg, pdf, MERITKA };
  if (uzel) module.exports = API; else window.KLIN_VYK = API;
})();
