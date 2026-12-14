/* Žeton do nákupního vozíku – výkres A4 naležato (bez DOM, běží i v node).
   Vlevo pohledy hlavního dílu (průměty z manifoldu: shora a zepředu, společné měřítko, celkové kóty), vpravo rozměry proti minci
   (D, T, vůle, jazýček, oko, výřez, karabinka, kapsa), kusovník, razítko a kontrolní úsečka.
   vykres(p, o, meta) → {W, H, prvky}; meta = {datum, pohledy: [{nazev, polys}], kusovnik: [[název, ks, pozn.]], hmotnost, material}
   svg(v) → text SVG v mm; pdf(jsPDF, v, {pismo, nazev}) → dokument jsPDF (stejný formát prvků jako vymackavac_tuby/vykres.js). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.ZETV;
  const f = (x, d = 2) => K.fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10;
  const MERITKA = [5, 4, 3, 2.5, 2, 1.5, 1, 0.75, 0.5];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  /** Klíčové rozměry podle druhu: [[popis, hodnota]]. */
  function rozmery(p, o) {
    const m = p.mince;
    const r = [['Mince', `${K.nazevMince(p)} – Ø ${f(m.D)} × ${f(m.T)} mm`]];
    if (o.zamek) {
      r.push(['Průměr žetonu', `${f(o.Dz)} mm (vůle ${f(p.vule.D)})`], ['Tloušťka v zámku', `${f(o.Tz)} mm (vůle ${f(p.vule.T)})`]);
      if (o.n) r.push(['Obrys', `${o.n}-úhelník, nejmenší šířka ${f(o.sirkaZ)} mm`]);
    }
    r.push(['Sražení dole (sloní noha)', `${f(p.vule.slon)} mm × 45°`], ['Horní hrana', p.hrana.druh === 'ostra' ? t('ostrá') : `${t(K.NAZVY.hrana[p.hrana.druh])} ${f(p.hrana.r, 1)} mm`]);
    if (o.jaz && p.druh !== 'karabina') r.push(['Jazýček (šířka × délka)', `${f(o.jaz.w, 1)} × ${f(o.jaz.L, 1)} mm`], ['Oko', `Ø ${f(p.jazycek.oko, 1)} mm, materiál ${f(o.jaz.material, 1)} mm`]);
    if (o.zes) r.push(['Zesílení', `${f(o.zes.T, 2)} mm od ${f(p.jazycek.zesileniOd, 1)} mm za obvodem, náběh 45°`]);
    if (p.druh === 'klic') {
      const k = p.klic;
      if (k.vyrez === 'hak') r.push(['Hák', `${t(K.NAZVY.hakStrana[k.hakStrana])}, křivka podle předlohy, hrot ${f(k.hakUhel, 0)}° od čela`], ['Držadlo u hlavy / na konci', `${f(k.drzadloS, 2)} / ${f(k.drzadloK, 2)} mm, posun ${f(k.posun, 1)} mm`], ['Délka držadla, oko', `${f(k.drzadloL, 2)} mm, oko Ø ${f(k.oko, 1)}`]);
      else if (k.vyrez === 'kost') r.push(['Tvar', t(K.NAZVY.vyrez.kost)], ['Druhý kroužek', `Ø ${f(o.kl.D2, 2)} mm (${t(o.kl.m2)})`], ['Můstek', `${f(k.drzadloS, 1)} × ${f(k.drzadloL, 1)} mm`], ['Stěna rámu', `${f(k.stena, 2)} mm`]);
      else r.push(['Tvar', t(K.NAZVY.vyrez[k.vyrez])], ['Stěna rámu', `${f(k.stena, 2)} mm`], ['Konec s okem', `Ø ${f(k.drzadloK, 1)} mm, oko Ø ${f(k.oko, 1)}, délka za hlavou ${f(k.drzadloL, 1)} mm`]);
      if (k.vyrez === 'hacek') r.push(['Mezera', `${f(k.mezera, 2)} mm, ${t(K.NAZVY.hakStrana[k.hakStrana])}`]);
    }
    if (p.druh === 'karabina') {
      const k = p.karabina, kb = o.kb;
      r.push(['Karabinka', `${f(k.delka, 1)} × ${f(k.sirka, 1)} × ${f(o.vyska, 1)} mm`], ['Závora', `${f(k.zavora, 1)} × ${f(kb.Lg, 1)} mm, mezera ${f(k.mezera, 2)} mm`], ['Přesah pod nosem', `${f(k.presah, 1)} mm`]);
    }
    if (p.druh === 'pouzdro') {
      const pz = o.pz;
      r.push(['Kapsa', `Ø ${f(2 * pz.rp)} mm (vůle ${f(p.pouzdro.vule)})`], ['Výstupky', `${f(pz.e)} mm, drží o ${f(pz.drzi)} mm`], ['Výška', `${f(pz.H)} mm, dno ${f(pz.zf, 1)} mm`], ['Otvor pro palec', `Ø ${f(p.pouzdro.palec, 1)} mm`]);
    }
    if (p.druh === 'sada') r.push(['Sada', `${p.sada.pocet} × ${t(K.NAZVY.podtyp[p.sada.podtyp])}`]);
    return r;
  }

  function vykres(p, o, meta = {}) {
    const prvky = [];
    const L = (b, s = 0.35, z = false, d) => prvky.push({ t: 'l', b, s, z, d });
    const T = (x, y, txt, h = 2.8, a = 'l', u = 0, max = 0) => { let s = t(String(txt)); if (max && s.length > max) s = s.slice(0, max - 1) + '…'; prvky.push({ t: 'txt', x, y, h, txt: s, a, u }); };
    const sipka = (Q, ux, uy) => L([[Q[0] + ux * 2.2 - uy * 0.7, Q[1] + uy * 2.2 + ux * 0.7], Q, [Q[0] + ux * 2.2 + uy * 0.7, Q[1] + uy * 2.2 - ux * 0.7]], 0.18);
    // délka textu kóty (písmo 2,5 mm) – kratší kóta dostane šipky zvenku a text vedle
    const delkaTextu = txt => String(txt).length * 2.5 * 0.56 + 2;
    const kotaH = (x0, x1, y, yRef, txt) => {
      L([[x0, yRef + Math.sign(y - yRef)], [x0, y + Math.sign(y - yRef) * 1.5]], 0.18); L([[x1, yRef + Math.sign(y - yRef)], [x1, y + Math.sign(y - yRef) * 1.5]], 0.18);
      if (x1 - x0 >= delkaTextu(txt)) { L([[x0, y], [x1, y]], 0.18); sipka([x0, y], 1, 0); sipka([x1, y], -1, 0); T((x0 + x1) / 2, y - 0.8, txt, 2.5, 'c'); return; }
      L([[x0 - 4, y], [x1 + 4, y]], 0.18); sipka([x0, y], -1, 0); sipka([x1, y], 1, 0); T(x1 + 5, y + 0.9, txt, 2.5, 'l');
    };
    const kotaV = (y0, y1, x, xRef, txt) => {
      L([[xRef + Math.sign(x - xRef), y0], [x + Math.sign(x - xRef) * 1.5, y0]], 0.18); L([[xRef + Math.sign(x - xRef), y1], [x + Math.sign(x - xRef) * 1.5, y1]], 0.18);
      if (y1 - y0 >= delkaTextu(txt)) { L([[x, y0], [x, y1]], 0.18); sipka([x, y0], 0, 1); sipka([x, y1], 0, -1); T(x - 0.8, (y0 + y1) / 2, txt, 2.5, 'c', 90); return; }
      L([[x, y0 - 4], [x, y1 + 4]], 0.18); sipka([x, y0], 0, -1); sipka([x, y1], 0, 1); T(x - 1.2, (y0 + y1) / 2 + 0.9, txt, 2.5, 'r');
    };

    T(OK + 2, OK + 7, p.nazev || 'Žeton do vozíku', 4.5, 'l', 0, 60);
    T(W0 - OK - 2, OK + 7, K.NAZVY.druh[p.druh], 3.4, 'r');
    // pohledy: shora nahoře, zepředu (tloušťka) pod ním – společné měřítko
    const pohledy = (meta.pohledy || []).filter(v => v.polys && v.polys.length);
    const bx = pohledy.map(v => {
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const pl of v.polys) for (const q of pl) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
      return b;
    });
    const plochaW = 150, plochaH = 140, x0p = OK + 8, y0p = OK + 16;
    let m = MERITKA[MERITKA.length - 1];
    for (const mm of MERITKA) {
      const sumH = bx.reduce((a, b) => a + (b[3] - b[1]) * mm + 24, 0), maxW = Math.max(0, ...bx.map(b => b[2] - b[0])) * mm + 24;
      if (sumH <= plochaH && maxW <= plochaW) { m = mm; break; }
    }
    let yy = y0p + 6;
    pohledy.forEach((v, i) => {
      const b = bx[i], w = (b[2] - b[0]) * m, h = (b[3] - b[1]) * m, xx = x0p + 14;
      const X = x => xx + (x - b[0]) * m, Y = y => yy + h - (y - b[1]) * m;
      for (const pl of v.polys) if (pl.length > 2) L(pl.map(q => [X(q[0]), Y(q[1])]), 0.3, true);
      // osa mince (shora)
      if (i === 0 && b[0] < 0 && b[2] > 0) { L([[X(0), Y(b[1]) + 2], [X(0), Y(b[3]) - 2]], 0.15, false, 'c'); L([[X(-o.R - 1.5), Y(0)], [X(Math.min(b[2], o.R + 1.5)), Y(0)]], 0.15, false, 'c'); }
      kotaH(X(b[0]), X(b[2]), yy + h + 6, yy + h, f(b[2] - b[0], 2));
      kotaV(Y(b[3]), Y(b[1]), X(b[0]) - 6, X(b[0]), f(b[3] - b[1], 2));
      T(xx, yy + h + 12, v.nazev, 2.6, 'l');
      if (i === 0 && o.zamek) {
        if (!o.n) kotaH(X(-o.R), X(o.R), yy - 3, yy, 'Ø ' + f(o.Dz, 2));
        else {   // mnohoúhelník: vodorovně od krajního vrcholu k ploše (jako stavba.obrysMince)
          const xs = Array.from({ length: o.n }, (_, j) => o.R * Math.cos(Math.PI / o.n + 2 * Math.PI * j / o.n));
          const a = Math.min(...xs), c = Math.max(...xs);
          kotaH(X(a), X(c), yy - 3, yy, f(c - a, 2));
        }
      }
      yy += h + 24;
    });
    T(x0p, y0p + plochaH + 6, `Měřítko ${nazevM(m)} · rozměry v mm · tisková poloha (lícem nahoru)`, 2.4);

    let y = OK + 18;
    T(176, y, 'Rozměry a vůle', 3.2); y += 1.5;
    for (const [a, b] of rozmery(p, o)) { y += 4.4; T(178, y, a, 2.3, 'l', 0, 26); T(285, y, b, 2.3, 'r', 0, 48); L([[176, y + 1.2], [287, y + 1.2]], 0.12); }
    y += 4.4;
    if (meta.material) { y += 4.4; T(178, y, 'Materiál', 2.3); T(285, y, meta.material, 2.3, 'r'); }
    if (meta.hmotnost) { y += 4.4; T(178, y, 'Hmotnost dílů', 2.3); T(285, y, `≈ ${f(meta.hmotnost, 1)} g`, 2.3, 'r'); }
    y += 7;
    T(176, y, 'Kusovník', 3.2); y += 1.5;
    const vse = meta.kusovnik || [], mist = Math.max(0, Math.floor((H0 - OK - 26 - y) / 6.8));
    const kus = vse.length > mist ? vse.slice(0, Math.max(0, mist - 1)).concat([[`… a dalších ${vse.length - mist + 1} položek (kusovník na stránce)`, '', '']]) : vse;
    for (const [n, ks, pz] of kus) { y += 4.4; if (ks !== '') T(183, y, `${ks}×`, 2.5, 'r'); T(185, y, n, 2.2, 'l', 0, 46); if (pz) T(285, y + 2.6, pz, 1.8, 'r', 0, 64); L([[176, y + 3.6], [287, y + 3.6]], 0.12); y += 2.4; }

    L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    const rx = W0 - OK - 110, ry = H0 - OK - 20;
    L([[rx, ry], [W0 - OK, ry], [W0 - OK, H0 - OK], [rx, H0 - OK]], 0.5, true);
    L([[rx, ry + 10], [W0 - OK, ry + 10]], 0.25); L([[rx + 66, ry], [rx + 66, H0 - OK]], 0.25);
    T(rx + 2, ry + 7, p.nazev || 'Žeton do vozíku', 3.6, 'l', 0, 34);
    T(rx + 2, ry + 15.5, 'Žeton do nákupního vozíku', 2.5);
    T(rx + 68, ry + 7, meta.datum || '', 2.5);
    T(rx + 68, ry + 15.5, 'rozměry v mm · list 1/1', 2.4);
    const kx = OK + 4, ky = H0 - OK - 4, ref = m >= 2 ? 10 : 25, dl = ref * m;
    L([[kx, ky], [kx + dl, ky]], 0.35); L([[kx, ky - 1.5], [kx, ky + 1]], 0.25); L([[kx + dl, ky - 1.5], [kx + dl, ky + 1]], 0.25);
    T(kx + dl + 2, ky + 1, `= ${f(ref, 0)} mm na dílu (kontrola měřítka)`, 2.3);
    T(OK + 2, H0 - OK - 9, `Rozměry mincí jsou typické (${K.AKTUALIZACE}) – ověřte posuvkou. Tiskem neověřeno – vyzkoušejte kalibrační vzorky.`, 2.2);
    return { W: W0, H: H0, meritko: nazevM(m), m, prvky };
  }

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
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/→/g, '->').replace(/·/g, '-').replace(/≈/g, '~').replace(/…/g, '...').replace(/€/g, 'EUR').replace(/£/g, 'GBP').replace(/¢/g, 'c');
  function pdf(jsPDF, v, opt = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Žeton do vozíku – výkres' });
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
  if (uzel) module.exports = API; else window.ZETV_VYK = API;
})();
