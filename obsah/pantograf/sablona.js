/* Pantograf – výroba bez 3D tiskárny: šablony 1:1, výkresy dílů s kótami a obrysy pro laser/CNC (bez DOM, běží i v node).
   dilyPloche(p) → ploché díly {cislo, id, nazev, obrys, otvory[{x, y, d, vrtak, popis, typ, k}], ref, x0, x1, y0, y1, kusu}
   stranky(p, format)   → strany šablony 1:1 (A4/A3 naležato): titulní strana s kontrolním čtvercem 100 mm, pak pruhy dílů;
                          dlouhé díly rozdělené na pruhy s překryvem 20 mm, čárou střihu/přiložení a lícovacími křížky
   vykresyDilu(p)       → jedna strana A4 na díl: obrys v měřítku, kóty od referenčního otvoru R (ne řetězením), tabulka otvorů
   svgStrana(s) / pdfStranky(jsPDF, strany, {pismo}) – kreslení prvků {t:'l'|'c'|'txt'}
   svgObrysy(p) / dxfObrysy(p) – obrysy všech dílů pro laser / CNC (vrstvy REZ, VRTANI, POPIS), rohy R podle p.vyroba.roh,
                          otvory vyříznuté, nebo jen označené k vrtání (p.vyroba.laser = 'vrtani'). Souřadnice v mm. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.PANTO;
  const f = (x, d = 1) => K.fmt(x, d);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const FORMAT = { A4: [297, 210], A3: [420, 297] };
  const OKRAJ = 10, PREKRYV = 20;

  /** Obdélník se zaoblenými rohy (proti směru hodinových ručiček), r = 0 → ostré rohy. */
  function zaoblenyObdelnik(x0, x1, y0, y1, r, n = 10) {
    r = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2));
    if (r < 1e-6) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const b = [], roh = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; b.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    roh(x1 - r, y0 + r, -Math.PI / 2); roh(x1 - r, y1 - r, 0); roh(x0 + r, y1 - r, Math.PI / 2); roh(x0 + r, y0 + r, Math.PI);
    return b;
  }
  const vrtak = d => Math.round(d * 10) / 10;

  /** Ploché díly k výrobě: 4 ramena, kotevní destička, špalík držáku tužky. */
  function dilyPloche(p, o) {
    o = o || K.odvozene(p);
    const w = o.w, r = o.roh, out = [];
    const NAZ = { 1: 'Rameno 1 – kotevní (V–A–O)', 2: 'Rameno 2 – tužkové (V–B–P)', 3: 'Rameno 3 – krátké (A–C)', 4: 'Rameno 4 – krátké (B–C)' };
    for (const j of [1, 2, 3, 4]) {
      const ot = o.otvory[j], x0 = o.konec[j][0], x1 = o.konec[j][1];
      out.push({ cislo: j, id: 'r' + j, nazev: NAZ[j], kusu: 1, x0, x1, y0: -w / 2, y1: w / 2, ref: 0, tloustka: o.t,
        obrys: zaoblenyObdelnik(x0, x1, -w / 2, w / 2, r),
        otvory: ot.map(q => ({ x: q.x, y: 0, d: q.d, vrtak: vrtak(q.d), typ: q.typ, k: q.k, popis: q.k ? `1:${f(q.k, 2)}` : q.typ })) });
    }
    const A = o.destA || 50, Ld = o.destL || 150, rd = Math.min(r, 5);
    out.push({ cislo: 5, id: 'kotva', nazev: 'Kotevní destička (O)', kusu: 1, x0: -A / 2, x1: Ld - A / 2, y0: -A / 2, y1: A / 2, ref: 0, tloustka: o.tb,
      obrys: zaoblenyObdelnik(-A / 2, Ld - A / 2, -A / 2, A / 2, rd),
      otvory: [{ x: 0, y: 0, d: o.dO, vrtak: vrtak(o.dO), typ: 'O', popis: 'O', pozn: `zahloubit 90° na Ø ${f(2 * o.S.d, 0)}` }], pozn: 'svěrka na druhém konci' });
    const a = (o.spalik && o.spalik.a) || 25;
    out.push({ cislo: 6, id: 'spalik', nazev: 'Špalík držáku tužky (P)', kusu: 1, x0: -a / 2, x1: a / 2, y0: -a / 2, y1: a / 2, ref: 0, tloustka: (o.spalik && o.spalik.h) || 20,
      obrys: zaoblenyObdelnik(-a / 2, a / 2, -a / 2, a / 2, Math.min(r, 3)),
      otvory: [{ x: 0, y: 0, d: o.dP, vrtak: vrtak(o.dP), typ: 'P', popis: 'P', pozn: 'tužka' }], bok: { d: o.mat && o.mat.kov ? 3.3 : 4.5, popis: o.mat && o.mat.kov ? 'z boku Ø 3,3 + závit M4' : 'z boku Ø 4,5 + matice M4' } });
    return out;
  }

  /* ---------------- kreslicí prvky ---------------- */
  function kreslic(P) {
    return {
      cara: (b, s = 0.3, z = false, d, meta) => P.push({ t: 'l', b, s, z, d, meta }),
      kruh: (cx, cy, r, s = 0.2, plny = false, meta) => P.push({ t: 'c', cx, cy, r, s, f: plny, meta }),
      text: (x, y, txt, h = 2.6, a = 'l', b = false, rot = 0) => P.push({ t: 'txt', x, y, h, txt: t(String(txt)), a, b, rot }),
    };
  }
  /** Ořízne lomenou čáru na pásmo x ∈ [a, b] → seznam úseků. */
  function orez(b, a, c) {
    const out = []; let akt = null;
    for (let i = 0; i < b.length; i++) {
      const P1 = b[i], P2 = b[(i + 1) % b.length];
      let [x1, y1] = P1, [x2, y2] = P2;
      if ((x1 < a && x2 < a) || (x1 > c && x2 > c)) { akt = null; continue; }
      const lerp = (x) => y1 + (y2 - y1) * (x - x1) / ((x2 - x1) || 1e-12);
      let s = [x1, y1], e = [x2, y2];
      if (x1 < a) s = [a, lerp(a)]; else if (x1 > c) s = [c, lerp(c)];
      if (x2 < a) e = [a, lerp(a)]; else if (x2 > c) e = [c, lerp(c)];
      const vstoupil = s[0] !== x1;
      if (!akt || vstoupil) { akt = [s]; out.push(akt); }
      akt.push(e);
      if (e[0] !== x2) akt = null;
    }
    return out;
  }
  /** Otvor v šabloně: kružnice, kříž středu, důlek, popisky nad a pod dílem (svisle). */
  function otvorSablony(k, q, X, Y, yHorni, yDolni, dil) {
    const r = q.d / 2, c = r + 3;
    k.kruh(X, Y, r, 0.2, false, { dil, typ: q.typ, k: q.k, x: q.x, y: q.y, d: q.d });
    k.cara([[X - c, Y], [X + c, Y]], 0.12); k.cara([[X, Y - c], [X, Y + c]], 0.12);
    k.kruh(X, Y, 0.35, 0.1, true);
    k.text(X + 0.8, yHorni - 1.5, q.popis, 2.3, 'l', !q.k, 90);
    k.text(X + 0.8, yDolni + 1.5, `Ø ${f(q.vrtak, 1)}`, 2.1, 'r', false, 90);
  }

  /** Strany šablony 1:1. */
  function stranky(p, format) {
    const o = K.odvozene(p), dily = dilyPloche(p, o), [W, H] = FORMAT[format || p.vyroba.format] || FORMAT.A4;
    const strany = [];
    const nova = () => { const s = { W, H, prvky: [] }; strany.push(s); return s; };
    // titulní strana
    const s0 = nova(), k0 = kreslic(s0.prvky);
    k0.text(OKRAJ + 2, OKRAJ + 8, `${p.nazev || 'Pantograf'} – šablona 1:1`, 5, 'l', true);
    k0.text(OKRAJ + 2, OKRAJ + 14, `${o.mat.nazev}, ${f(o.w, 0)} × ${f(o.t, 1)} mm · ramena L = ${f(o.L, 1)} mm · poměry ${o.k.map(x => f(x, 2)).join('; ')}`, 2.8);
    const qx = OKRAJ + 5, qy = OKRAJ + 22;
    k0.cara([[qx, qy], [qx + 100, qy], [qx + 100, qy + 100], [qx, qy + 100]], 0.3, true, undefined, { ctverec: 100 });
    for (let i = 10; i < 100; i += 10) { k0.cara([[qx + i, qy], [qx + i, qy + (i % 50 ? 3 : 6)]], 0.15); k0.cara([[qx, qy + i], [qx + (i % 50 ? 3 : 6), qy + i]], 0.15); }
    k0.text(qx + 50, qy + 50, 'kontrolní čtverec 100 × 100 mm', 3, 'c', true);
    k0.text(qx + 50, qy + 56, 'změřte – tiskněte na 100 %, bez přizpůsobení stránce', 2.4, 'c');
    const tx = qx + 112;
    const radky = [
      'Postup:',
      '1. Změřte čtverec. Liší-li se o víc než 0,5 mm, upravte tisk.',
      '2. Pruhy dlouhých dílů ustřihněte na čárkované čáře a přiložte',
      '   na stejnou čáru předchozího pruhu – křížky musí lícovat.',
      '3. Šablonu nalepte na materiál (lepidlo v tyčince / páska).',
      '4. Středy otvorů označte důlčíkem (tečka v kříži).',
      '5. Vrtejte nejdřív Ø 2–3 mm, pak vrtákem podle popisu Ø.',
      '6. Obrys vyřízněte, zbruste, šablonu sloupněte.',
      '',
      'Díly:',
    ].concat(dily.map(d => `${d.cislo}. ${d.nazev} – ${d.kusu} ks, ${f(d.x1 - d.x0, 0)} × ${f(d.y1 - d.y0, 0)} × ${f(d.tloustka, 1)} mm`));
    radky.forEach((r, i) => k0.text(tx, qy + 3 + i * 4.6, r, 2.6, 'l', /:$/.test(r)));
    // pruhy dílů
    const U = W - 2 * OKRAJ - 4;
    let s = null, k = null, y = 0;
    for (const d of dily) {
      const Lp = d.x1 - d.x0, vys = d.y1 - d.y0, hS = vys + 34;
      const kusy = [];
      if (Lp <= U) kusy.push([d.x0, d.x1]);
      else { let a = d.x0; for (;;) { const b = Math.min(a + U, d.x1); kusy.push([a, b]); if (b >= d.x1 - 1e-9) break; a = b - PREKRYV; } }
      kusy.forEach(([a, b], i) => {
        if (!s || y + hS > H - OKRAJ - 12) { s = nova(); k = kreslic(s.prvky); y = OKRAJ + 8; }
        const mx = OKRAJ + 2, yc = y + 14 + d.y1, X = x => mx + (x - a), Y = yy => yc - yy;
        k.text(mx, y + 3, `Díl ${d.cislo} · ${d.nazev}${kusy.length > 1 ? ` · pruh ${i + 1}/${kusy.length}` : ''} · ${f(d.tloustka, 1)} mm · 1:1`, 2.8, 'l', true);
        for (const u of orez(d.obrys, a, b)) k.cara(u.map(([x, yy]) => [X(x), Y(yy)]), 0.35, false, undefined, { dil: d.cislo, obrys: true });
        k.cara([[X(a), Y(0)], [X(b), Y(0)]], 0.12, false, 'o');
        for (const q of d.otvory) if (q.x >= a - 1e-9 && q.x <= b + 1e-9) otvorSablony(k, q, X(q.x), Y(q.y), Y(d.y1), Y(d.y0), d.cislo);
        const ref = d.otvory[d.ref];
        if (ref.x >= a && ref.x <= b) k.text(X(ref.x) - 1.2, Y(d.y0) + 4, 'R', 2.4, 'r', true);
        if (d.bok) { k.cara([[X(d.x1), Y(0)], [X(0) + d.otvory[0].d / 2, Y(0)]], 0.2, false, 'c'); k.text(X(d.x1) + 1, Y(0) - 1, d.bok.popis, 2.1); }
        // spoj pruhů: čára přiložení J uprostřed překryvu + lícovací křížky
        const spoj = (J, cislo, text) => {
          k.cara([[X(J), Y(d.y1) - 6], [X(J), Y(d.y0) + 6]], 0.3, false, 'c', { spoj: cislo, dil: d.cislo, J });
          const yk = Math.max(1.5, Math.min((d.y1 - d.y0) / 2 - 2.5, (d.y1 - d.y0) / 2 * 0.72));   // lícovací křížky uvnitř dílu, mimo popisky otvorů
          for (const yy of [Y(yk), Y(-yk)]) { k.cara([[X(J) - 2, yy], [X(J) + 2, yy]], 0.2); k.kruh(X(J), yy, 1.2, 0.2, false, { lic: cislo, dil: d.cislo, J }); }
          k.text(X(J) + (i && J === a + PREKRYV / 2 ? 1.5 : -1.5), Y(d.y1) - 7.5, text, 2.0, i && J === a + PREKRYV / 2 ? 'l' : 'r');
        };
        if (i > 0) spoj(a + PREKRYV / 2, i, `ustřihnout zde, přiložit na pruh ${i}`);
        if (i < kusy.length - 1) spoj(b - PREKRYV / 2, i + 1, `sem přiložit pruh ${i + 2}`);
        y += hS;
      });
    }
    strany.forEach((st, i) => {
      const kk = kreslic(st.prvky);
      kk.text(W - OKRAJ, OKRAJ - 3, `Pantograf – šablona 1:1 · strana ${i + 1}/${strany.length}`, 2.2, 'r');
      const ky = H - OKRAJ + 2;
      kk.cara([[OKRAJ, ky], [OKRAJ + 50, ky]], 0.3, false, undefined, { meritko: 50 }); kk.cara([[OKRAJ, ky - 1.5], [OKRAJ, ky + 1.5]], 0.3); kk.cara([[OKRAJ + 50, ky - 1.5], [OKRAJ + 50, ky + 1.5]], 0.3);
      kk.text(OKRAJ + 52, ky + 0.8, '50 mm', 2.2);
    });
    return strany;
  }

  /** Výkresy dílů: jedna strana A4 naležato na díl, kóty od referenčního otvoru R. */
  function vykresyDilu(p) {
    const o = K.odvozene(p), dily = dilyPloche(p, o), W = 297, H = 210, out = [];
    const MER = [2, 1.5, 1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.1];
    const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
    for (const d of dily) {
      const P = [], k = kreslic(P);
      const Lp = d.x1 - d.x0, vys = d.y1 - d.y0;
      const m = MER.find(q => Lp * q <= 255 && vys * q <= 55) || MER[MER.length - 1];
      const ox = 21 - d.x0 * m, oy = 52, X = x => ox + x * m, Y = y => oy - y * m;
      k.text(148.5, 15, `Díl ${d.cislo} – ${d.nazev} · ${nazevM(m)} · rozměry v mm`, 3.2, 'c', true);
      k.cara(d.obrys.map(([x, y]) => [X(x), Y(y)]), 0.45, true, undefined, { dil: d.cislo, obrys: true });
      k.cara([[X(d.x0) - 3, Y(0)], [X(d.x1) + 3, Y(0)]], 0.15, false, 'o');
      const ref = d.otvory[d.ref], yb = Y(d.y0) + 10;
      for (const q of d.otvory) {
        k.kruh(X(q.x), Y(q.y), q.d / 2 * m, 0.25, false, { dil: d.cislo, typ: q.typ, k: q.k, x: q.x, d: q.d });
        k.cara([[X(q.x) - q.d / 2 * m - 1.5, Y(q.y)], [X(q.x) + q.d / 2 * m + 1.5, Y(q.y)]], 0.12);
        k.cara([[X(q.x), Y(q.y) - q.d / 2 * m - 1.5], [X(q.x), yb + 1]], 0.15);
        P.push({ t: 'txt', x: X(q.x) + 0.8, y: yb + 2, h: 2.2, txt: f(q.x - ref.x, 1), a: 'l', b: q === ref, rot: -90, meta: { kota: q.x - ref.x, dil: d.cislo, typ: q.typ, k: q.k } });
      }
      k.cara([[X(ref.x), yb], [X(d.x1) + 2, yb]], 0.15);
      k.text(X(ref.x) - 1, yb + 1, 'R = 0', 2.2, 'r', true);
      // celková délka a šířka (od obrysu)
      const yk = Y(d.y1) - 7;
      k.cara([[X(d.x0), Y(d.y1) - 1], [X(d.x0), yk - 1.5]], 0.15); k.cara([[X(d.x1), Y(d.y1) - 1], [X(d.x1), yk - 1.5]], 0.15); k.cara([[X(d.x0), yk], [X(d.x1), yk]], 0.15);
      k.text((X(d.x0) + X(d.x1)) / 2, yk - 1, f(Lp, 1), 2.4, 'c', true);
      k.text(X(d.x0) - 2, Y(0) + 0.8, f(vys, 1), 2.4, 'r', true);
      // tabulka otvorů
      let ty = 112;
      k.text(12, ty, 'Tabulka otvorů (x od referenčního otvoru R, ne řetězením)', 2.8, 'l', true);
      const sl = [12, 26, 52, 80, 100, 124];
      ty += 5;
      ['Poz.', 'Otvor', 'x od R', 'y', 'Ø vrtáku', 'Poznámka'].forEach((h, i) => k.text(sl[i], ty, h, 2.1, 'l', true));
      k.cara([[12, ty + 1], [200, ty + 1]], 0.2);
      d.otvory.forEach((q, i) => {
        const yy = ty + 4.4 + i * 3.7;
        [String(i + 1), q.popis, f(q.x - ref.x, 2), f(q.y, 1), `Ø ${f(q.vrtak, 1)}`, q === ref ? 'reference R' : q.pozn || (q.k ? `poměr 1 : ${f(q.k, 2)}` : '')].forEach((s, c) => k.text(sl[c], yy, s, 2.1));
      });
      // údaje
      const ri = [['Materiál', o.mat.nazev], ['Polotovar', `${f(vys, 0)} × ${f(d.tloustka, 1)} mm`], ['Délka', `${f(Lp, 1)} mm`], ['Kusů', String(d.kusu)],
        ['Rohy', d.obrys.length > 4 ? `R ${f(Math.min(o.roh, vys / 2), 1)}` : 'ostré'], ['Tolerance roztečí', '± 0,2 mm, měřit od R']];
      if (d.bok) ri.push(['Boční otvor', d.bok.popis]);
      if (d.pozn) ri.push(['Poznámka', d.pozn]);
      ri.forEach(([a, b], i) => { k.text(212, 117 + i * 4.2, a, 2.2); k.text(287, 117 + i * 4.2, b, 2.2, 'r', true); });
      const ry0 = 184;
      k.cara([[172, ry0], [287, ry0], [287, 200], [172, 200]], 0.35, true);
      k.cara([[172, ry0 + 6], [287, ry0 + 6]], 0.2);
      k.text(174, ry0 + 4.3, (p.nazev || 'Pantograf').slice(0, 40), 2.9, 'l', true);
      k.text(174, ry0 + 10.3, `Díl ${d.cislo} · ${d.nazev}`.slice(0, 60), 2.2);
      k.text(174, ry0 + 14.3, `${o.mat.nazev} · L = ${f(o.L, 1)} mm · rozměry v mm`, 2.0);
      k.cara([[8, 8], [289, 8], [289, 202], [8, 202]], 0.35, true);
      out.push({ W, H, prvky: P, dil: d.cislo, meritko: m });
    }
    return out;
  }

  /* ---------------- SVG a PDF ---------------- */
  const n3 = x => (Math.round(x * 1000) / 1000).toString();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dash = (d, s) => (d === 'c' ? ` stroke-dasharray="${n3(s * 8 + 1)} ${n3(s * 5 + 1)}"` : d === 'o' ? ` stroke-dasharray="${n3(s * 30 + 4)} ${n3(s * 8 + 1)} ${n3(s * 4 + 0.5)} ${n3(s * 8 + 1)}"` : '');
  function svgStrana(v) {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${v.W}mm" height="${v.H}mm" viewBox="0 0 ${v.W} ${v.H}" font-family="Arial, Helvetica, sans-serif"><rect width="${v.W}" height="${v.H}" fill="#fff"/>`;
    for (const e of v.prvky) {
      if (e.t === 'l') s += `<${e.z ? 'polygon' : 'polyline'} points="${e.b.map(([x, y]) => n3(x) + ',' + n3(y)).join(' ')}" fill="none" stroke="#000" stroke-width="${n3(e.s)}" stroke-linejoin="round"${dash(e.d, e.s)}/>`;
      else if (e.t === 'c') s += `<circle cx="${n3(e.cx)}" cy="${n3(e.cy)}" r="${n3(e.r)}" fill="${e.f ? '#000' : 'none'}" stroke="#000" stroke-width="${n3(e.s)}"/>`;
      else s += `<text x="${n3(e.x)}" y="${n3(e.y)}" font-size="${n3(e.h)}" text-anchor="${e.a === 'r' ? 'end' : e.a === 'c' ? 'middle' : 'start'}"${e.b ? ' font-weight="bold"' : ''}${e.rot ? ` transform="rotate(${-e.rot} ${n3(e.x)} ${n3(e.y)})"` : ''} fill="#000">${esc(e.txt)}</text>`;
    }
    return s + '</svg>';
  }
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/[·]/g, '-');
  /** PDF ze stran (každá svého formátu, naležato). */
  function pdfStranky(jsPDF, strany, opt = {}) {
    let doc = null, uni = false;
    for (const v of strany) {
      if (!doc) {
        doc = new jsPDF({ unit: 'mm', format: [v.W, v.H], orientation: v.W >= v.H ? 'l' : 'p' });
        if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
        doc.setProperties({ title: opt.nazev || 'Pantograf', creator: 'Pantograf – výroba' });
      } else doc.addPage([v.W, v.H], v.W >= v.H ? 'l' : 'p');
      doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0); doc.setFillColor(0, 0, 0);
      for (const e of v.prvky) {
        if (e.t === 'txt') {
          const tx = uni ? e.txt : bezDiakritiky(e.txt);
          doc.setFontSize(e.h / 0.3528);
          const w = doc.getTextWidth(tx), k = e.a === 'r' ? 1 : e.a === 'c' ? 0.5 : 0, a = (e.rot || 0) * Math.PI / 180;
          doc.text(tx, e.x - Math.cos(a) * w * k, e.y + Math.sin(a) * w * k, e.rot ? { angle: e.rot } : undefined);
          continue;
        }
        doc.setLineWidth(e.s);
        if (e.t === 'c') { doc.circle(e.cx, e.cy, e.r, e.f ? 'F' : 'S'); continue; }
        const sd = e.s;
        if (e.d === 'c') doc.setLineDashPattern([sd * 8 + 1, sd * 5 + 1], 0); else if (e.d === 'o') doc.setLineDashPattern([sd * 30 + 4, sd * 8 + 1, sd * 4 + 0.5, sd * 8 + 1], 0);
        const seg = []; for (let i = 1; i < e.b.length; i++) seg.push([e.b[i][0] - e.b[i - 1][0], e.b[i][1] - e.b[i - 1][1]]);
        doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], 'S', !!e.z);
        if (e.d) doc.setLineDashPattern([], 0);
      }
    }
    return doc;
  }

  /* ---------------- obrysy pro laser / CNC ---------------- */
  /** Díly pod sebou s mezerou 10 mm, y nahoru: {dily: [{d, dy}], W, H}. */
  function rozlozeni(p) {
    const o = K.odvozene(p), dily = dilyPloche(p, o);
    let y = 0, W = 0;
    const out = dily.map(d => { const dy = y - d.y0; y += d.y1 - d.y0 + 10; W = Math.max(W, d.x1 - d.x0); return { d, dx: -d.x0, dy }; });
    return { dily: out, W, H: y - 10, laser: p.vyroba.laser, o };
  }
  function svgObrysy(p) {
    const R = rozlozeni(p), Hh = R.H, n = x => (Math.round(x * 1000) / 1000).toString();
    const pt = (x, y, l) => [n(x + l.dx), n(Hh - (y + l.dy))];
    let rez = '', vrt = '', pop = '';
    for (const l of R.dily) {
      const d = l.d;
      rez += `<polygon data-dil="${d.cislo}" points="${d.obrys.map(([x, y]) => pt(x, y, l).join(',')).join(' ')}"/>`;
      for (const q of d.otvory) {
        const [cx, cy] = pt(q.x, q.y, l);
        if (R.laser === 'vrtani') vrt += `<circle data-dil="${d.cislo}" data-otvor="${esc(q.popis)}" data-d="${n(q.d)}" cx="${cx}" cy="${cy}" r="0.5"/>`;
        else rez += `<circle data-dil="${d.cislo}" data-otvor="${esc(q.popis)}" cx="${cx}" cy="${cy}" r="${n(q.d / 2)}"/>`;
      }
      const [tx, ty] = pt(d.x0 + 2, d.y1 - 1, l);
      pop += `<text x="${tx}" y="${n(+ty + 3)}" font-size="3">${d.cislo}</text>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(R.W)}mm" height="${n(Hh)}mm" viewBox="0 0 ${n(R.W)} ${n(Hh)}">`
      + `<g id="REZ" fill="none" stroke="#ff0000" stroke-width="0.1">${rez}</g><g id="VRTANI" fill="none" stroke="#0000ff" stroke-width="0.1">${vrt}</g>`
      + `<g id="POPIS" fill="#000" font-family="Arial">${pop}</g></svg>`;
  }
  function dxfObrysy(p) {
    const R = rozlozeni(p), L = [];
    const g = (c, v) => L.push(String(c), String(v));
    const n = x => (Math.round(x * 10000) / 10000).toString();
    g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$INSUNITS'); g(70, 4); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES'); g(0, 'TABLE'); g(2, 'LAYER'); g(70, 3);
    for (const [jm, bar] of [['REZ', 1], ['VRTANI', 5], ['POPIS', 7]]) { g(0, 'LAYER'); g(2, jm); g(70, 0); g(62, bar); g(6, 'CONTINUOUS'); }
    g(0, 'ENDTAB'); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'ENTITIES');
    for (const l of R.dily) {
      const d = l.d;
      g(0, 'POLYLINE'); g(8, 'REZ'); g(66, 1); g(70, 1); g(10, 0); g(20, 0); g(30, 0);
      for (const [x, y] of d.obrys) { g(0, 'VERTEX'); g(8, 'REZ'); g(10, n(x + l.dx)); g(20, n(y + l.dy)); g(30, 0); }
      g(0, 'SEQEND'); g(8, 'REZ');
      for (const q of d.otvory) {
        if (R.laser === 'vrtani') { g(0, 'POINT'); g(8, 'VRTANI'); g(10, n(q.x + l.dx)); g(20, n(q.y + l.dy)); g(30, 0); g(0, 'CIRCLE'); g(8, 'VRTANI'); g(10, n(q.x + l.dx)); g(20, n(q.y + l.dy)); g(30, 0); g(40, 0.5); }
        else { g(0, 'CIRCLE'); g(8, 'REZ'); g(10, n(q.x + l.dx)); g(20, n(q.y + l.dy)); g(30, 0); g(40, n(q.d / 2)); }
        g(0, 'TEXT'); g(8, 'POPIS'); g(10, n(q.x + l.dx + q.d / 2 + 0.5)); g(20, n(q.y + l.dy + q.d / 2 + 0.5)); g(30, 0); g(40, 1.5); g(1, bezDiakritiky(`${q.popis} D${f(q.vrtak, 1)}`));
      }
      g(0, 'TEXT'); g(8, 'POPIS'); g(10, n(d.x0 + l.dx + 2)); g(20, n(d.y0 + l.dy + 1)); g(30, 0); g(40, 3); g(1, bezDiakritiky(`${d.cislo} ${d.nazev}`));
    }
    g(0, 'ENDSEC'); g(0, 'EOF');
    return L.join('\n') + '\n';
  }

  const API = { dilyPloche, stranky, vykresyDilu, svgStrana, pdfStranky, svgObrysy, dxfObrysy, zaoblenyObdelnik, orez, FORMAT, PREKRYV, bezDiakritiky };
  if (uzel) module.exports = API; else window.PANTO_SAB = API;
})();
