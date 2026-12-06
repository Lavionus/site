/* Organické lampy – výkres a návod (bez DOM, běží i v node).
   List 1 (A4 naležato): bokorys lampy s kótami, půdorys podstavy (paty, šrouby, nožičky, USB, vypínač), schéma zapojení,
   parametry, kusovník a návod sestavení. Další listy: rozvin světla 1 : 1 (úseky v řadách, značky střihu / kusy vláken /
   perličky a úchytky řetězu, místa pájení) – položte pásek na papír a stříhejte na značce. Kontrolní úsečka 50 mm.
   vykres(p, model, el, meta) → {listy: [{W, H, prvky}]}; svg(list) → text SVG v mm; pdf(jsPDF, v, {pismo, nazev}) → dokument. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const K = uzel ? require('./jadro.js') : window.ORL;
  const f = (x, d = 1) => K.fmt(x, d);
  const W0 = 297, H0 = 210, OK = 10;
  const S = uzel ? require('./stavba.js') : window.ORL_STAVBA;
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);

  function novyList() {
    const prvky = [];
    const L = (b, s = 0.35, z = false, d) => prvky.push({ t: 'l', b, s, z, d });
    const Kr = (x, y, r, s = 0.35, d, vypln) => prvky.push({ t: 'k', x, y, r, s, d, vypln });
    const T = (x, y, txt, h = 2.8, a = 'l', u = 0) => prvky.push({ t: 'txt', x, y, h, txt: t(String(txt)), a, u });
    const kota = (A, B, od, txt) => {
      const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy);
      if (l < 0.5) return;
      const ux = dx / l, uy = dy / l, nx = uy, ny = -ux, a = [A[0] + nx * od, A[1] + ny * od], b = [B[0] + nx * od, B[1] + ny * od];
      L([A, [a[0] + nx * 1.5 * Math.sign(od), a[1] + ny * 1.5 * Math.sign(od)]], 0.15); L([B, [b[0] + nx * 1.5 * Math.sign(od), b[1] + ny * 1.5 * Math.sign(od)]], 0.15);
      L([a, b], 0.18);
      const sip = (Q, sg) => L([[Q[0] + sg * (ux * 2 - uy * 0.6), Q[1] + sg * (uy * 2 + ux * 0.6)], Q, [Q[0] + sg * (ux * 2 + uy * 0.6), Q[1] + sg * (uy * 2 - ux * 0.6)]], 0.18);
      sip(a, 1); sip(b, -1);
      let u = Math.atan2(-uy, ux) * 180 / Math.PI; if (u > 90.5 || u <= -89.5) u += 180; if (u > 180) u -= 360;
      const ur = u * Math.PI / 180;
      T((a[0] + b[0]) / 2 - Math.sin(ur) * 0.9, (a[1] + b[1]) / 2 - Math.cos(ur) * 0.9, txt, 2.5, 'c', u);
    };
    return { W: W0, H: H0, prvky, L, Kr, T, kota };
  }
  function ram(l, nazev, popis, list, listu, meta) {
    const { L, T } = l;
    L([[OK, OK], [W0 - OK, OK], [W0 - OK, H0 - OK], [OK, H0 - OK]], 0.5, true);
    const rx = W0 - OK - 120, ry = H0 - OK - 18;
    L([[rx, ry], [W0 - OK, ry], [W0 - OK, H0 - OK], [rx, H0 - OK]], 0.45, true);
    L([[rx, ry + 9], [W0 - OK, ry + 9]], 0.2); L([[rx + 78, ry], [rx + 78, H0 - OK]], 0.2);
    T(rx + 2, ry + 6.5, String(nazev).slice(0, 40), 3.6);
    T(rx + 2, ry + 14.5, popis, 2.4);
    T(rx + 80, ry + 6.5, meta.datum || '', 2.4);
    T(rx + 80, ry + 14.5, `mm · list ${list}/${listu}`, 2.4);
  }
  /** Kontrolní úsečka 50 mm (u měřítka 1 : 1 slouží ke kontrole tisku). */
  function usecka(l, x, y, m = 1) {
    const d = 50 * m;
    l.L([[x, y], [x + d, y]], 0.4); l.L([[x, y - 1.5], [x, y + 1.2]], 0.25); l.L([[x + d, y - 1.5], [x + d, y + 1.2]], 0.25);
    l.T(x + d + 2, y + 1, `= 50 mm${m === 1 ? ' (při tisku 100 % musí sedět)' : ` (měřítko 1 : ${f(1 / m, 2)})`}`, 2.2);
  }

  /** Pořadí obejití pat zdrojem v jednom kuse čísly pat: [1, 2, 3, 4] (vstup a výstup úseku; stejná pata za sebou jen jednou). */
  function poradiPat(kan) {
    const out = [];
    for (const q of (kan && kan.poradi) || []) for (const x of [q.vstup, q.vystup]) if (x && out[out.length - 1] !== x.pata + 1) out.push(x.pata + 1);
    return out;
  }
  /** Mapa jazyk → hrdlo: „jazyk 1 → hrdlo 1, smyčka 2 → hrdla 3 a 4“ (hlavní trasy s patami do podstavy). */
  function jazykyKHrdlum(sit, paty) {
    const radky = [];
    sit.cesty.forEach((c, ci) => {
      const cisla = paty.map((pa, i) => (pa.cesta === ci ? i + 1 : 0)).filter(Boolean);
      // každá položka přeložená zvlášť (seznam jako jeden parametr by vzor překladu nezachytil)
      if (cisla.length === 1) radky.push(t(`${c.jmeno} → hrdlo ${cisla[0]}`));
      else if (cisla.length > 1) radky.push(t(`${c.jmeno} → hrdla ${cisla.slice(0, -1).join(', ')} a ${cisla[cisla.length - 1]}`));
    });
    return radky.join(', ');
  }
  function vykres(p, model, el, meta = {}) {
    const listy = [], o = model ? model.o : null;
    const nazev = p.nazev || 'Lampa';
    /* ---------- list 1: bokorys, půdorys podstavy, schéma, kusovník, návod ---------- */
    const l = novyList(), { L, Kr, T, kota } = l;
    const sit = o ? o.sit : K.cesty(p), Hb = p.podstava.vyska, ps = p.podstava;
    // bokorys (pohled zepředu, osa x vodorovně, z nahoru) – obrys těla po cestách
    const vse = sit.cesty.flatMap(c => c.P);
    const xs = vse.map(q => q[0]), zs = vse.map(q => q[2]);
    const R = ps.prumer / 2, xmin = Math.min(-R, ...xs) - 8, xmax = Math.max(R, ...xs) + 8, zmax = Math.max(...zs) + 12;
    const boxW = 120, boxH = 155, m = Math.min(boxW / (xmax - xmin), boxH / zmax, 1);
    const ox = OK + 14 - xmin * m, oy = OK + 14 + zmax * m;
    const X = x => ox + x * m, Y = z => oy - z * m;
    T(OK + 4, OK + 7, `Bokorys zepředu · měřítko 1 : ${f(1 / m, 2)}`, 2.8);
    for (const c of sit.cesty) {
      const r = s => K.polomer(c, s);
      const lev = [], prav = [];
      for (let i = 0; i < c.P.length; i += 2) {
        const P = c.P[i], T2 = c.T[i], nx = -T2[2], nz = T2[0], ln = Math.hypot(nx, nz) || 1;
        lev.push([X(P[0] + nx / ln * r(c.S[i])), Y(P[2] + nz / ln * r(c.S[i]))]);
        prav.push([X(P[0] - nx / ln * r(c.S[i])), Y(P[2] - nz / ln * r(c.S[i]))]);
      }
      L(lev, 0.3); L(prav, 0.3);
      L(c.P.filter((_, i) => i % 3 === 0).map(q => [X(q[0]), Y(q[2])]), 0.13, false, 'o');
    }
    // čísla jazyků (= čísla pat a hrdel): kroužek vedle trasy kousek nad podstavou, popisky se nepřekrývají
    if (o) {
      const obsazene = [];
      o.rozvrzeni.paty.forEach((pa, i) => {
        const c = sit.cesty[pa.cesta], idx = c.P.map((_, j) => j);
        if (pa.konec) idx.reverse();
        for (const j of idx) {
          if (c.P[j][2] < Hb + 8) continue;
          const T2 = c.T[j], nx = -T2[2], nz = T2[0], ln = Math.hypot(nx, nz) || 1, rr = K.polomer(c, c.S[j]) * m + 3.2;
          const sg = (c.P[j][0] >= 0 ? 1 : -1) * Math.sign(nx || 1);   // na vnější stranu trasy
          const x = X(c.P[j][0]) + sg * nx / ln * rr, y = Y(c.P[j][2] + sg * nz / ln * rr / m);
          if (obsazene.some(q => Math.hypot(q[0] - x, q[1] - y) < 6.2) || x < OK + 4 || x > OK + 14 + boxW) continue;
          obsazene.push([x, y]); Kr(x, y, 2.3, 0.25); T(x, y + 1, String(i + 1), 2.6, 'c');
          break;
        }
      });
    }
    // podstava z boku
    const B = o ? o.rozvrzeni.B : null;
    const bx0 = B ? Math.min(...B.map(q => q[0])) : -R, bx1 = B ? Math.max(...B.map(q => q[0])) : R;
    L([[X(bx0), Y(0)], [X(bx1), Y(0)], [X(bx1), Y(Hb - Math.min(ps.hrana, Hb - 2) * 0.6)], [X(bx1 - Math.min(ps.hrana, Hb - 2) * 0.65), Y(Hb)], [X(bx0 + Math.min(ps.hrana, Hb - 2) * 0.65), Y(Hb)], [X(bx0), Y(Hb - Math.min(ps.hrana, Hb - 2) * 0.6)]], 0.4, true);
    kota([X(bx0), Y(0)], [X(bx1), Y(0)], -6, `${f(bx1 - bx0, 0)}`);
    kota([X(xmax - 4), Y(0)], [X(xmax - 4), Y(zmax - 12)], -4, `${f(zmax - 12, 0)}`);
    kota([X(xmax - 4), Y(0)], [X(xmax - 4), Y(Hb)], 9, `${f(Hb, 0)}`);
    // půdorys podstavy (zespodu bez víčka) vpravo nahoře
    if (o) {
      const Lr = o.rozvrzeni, mb = Math.min(62 / (bx1 - bx0), 1), cx = OK + 168, cy = OK + 48;
      const PX = x => cx + x * mb, PY = y => cy - y * mb;
      T(cx - 36, OK + 7, `Podstava shora · 1 : ${f(1 / mb, 2)}`, 2.8);
      T(cx + 2, OK + 7, 'čísla = hrdla a jazyky, šipka = k drážce', 2);
      L(Lr.B.map(q => [PX(q[0]), PY(q[1])]), 0.35, true);
      if (Lr.podil) L(Lr.B.map(q => [PX(q[0] * Lr.podil), PY(q[1] * Lr.podil)]), 0.15, true, 'c');
      // průchody zdroje (štěrbiny) a kanál v podstavě s pořadím jazyků
      if (Lr.kanal) {
        for (const pr of Lr.kanal.prochody) {
          const v = pr.V, u = pr.e, c = pr.c, a = pr.ws / 2, b2 = pr.ts / 2;
          L([[c[0] - v[0] * a - u[0] * b2, c[1] - v[1] * a - u[1] * b2], [c[0] + v[0] * a - u[0] * b2, c[1] + v[1] * a - u[1] * b2], [c[0] + v[0] * a + u[0] * b2, c[1] + v[1] * a + u[1] * b2], [c[0] - v[0] * a + u[0] * b2, c[1] - v[1] * a + u[1] * b2]].map(q => [PX(q[0]), PY(q[1])]), 0.3, true);
        }
        for (const sg of Lr.kanal.segmenty) L(sg.body.map(q => [PX(q[0]), PY(q[1])]), 0.35, false, 'c');
        if (Lr.kanal.jedenKus) { Kr(PX(Lr.Pw[0]), PY(Lr.Pw[1]), 1.2, 0.3); T(cx - 36, cy + 38.5, `čerchovaně: doporučená trasa zdroje v jednom kuse volně dutinou (${f(Lr.kanal.delkaKanalu, 0)} mm), pořadí hrdel ${poradiPat(Lr.kanal).join(' → ')}, kroužek = napájení`, 2); }
      }
      // vlastní otvory nahoře (obrys) a v boku (značka a číslo)
      for (const q of Lr.otvory || []) {
        if (q.misto === 'vrch' && !q.nevejde) { const ob = S.obrysOtvoru(q.o, false), c2 = Math.cos(q.a), s2 = Math.sin(q.a); L(ob.map(b => [PX(q.x + b[0] * c2 - b[1] * s2), PY(q.y + b[0] * s2 + b[1] * c2)]), 0.3, true); T(PX(q.x) + q.rr * mb + 1, PY(q.y), `O${q.i + 1}`, 2.2); }
        else if (q.misto === 'bok') { const c2 = Math.cos(q.a), s2 = Math.sin(q.a); L([[PX(c2 * (q.R - 5)), PY(s2 * (q.R - 5))], [PX(c2 * (q.R + 3)), PY(s2 * (q.R + 3))]], 0.5); T(PX(c2 * (q.R + 4)), PY(s2 * (q.R + 4)), `O${q.i + 1}`, 2.2, c2 < 0 ? 'r' : 'l'); }
      }
      // kulaté otvory pro vodiče jen u průchodu „drát“ (u zdroje v jednom kuse jsou místo nich štěrbiny)
      for (const pa of Lr.paty) { Kr(PX(pa.P[0]), PY(pa.P[1]), pa.rp * mb, 0.3); if (!Lr.kanal) { Kr(PX(pa.kabel[0]), PY(pa.kabel[1]), pa.rk * mb, 0.2); if (pa.kabel2) Kr(PX(pa.kabel2[0]), PY(pa.kabel2[1]), pa.rk * mb, 0.2); } }
      for (const s of Lr.srouby) Kr(PX(s.x), PY(s.y), 1.8 * mb, 0.2);
      for (const q of Lr.noz) Kr(PX(q.x), PY(q.y), p.viko.nozickyD / 2 * mb, 0.15, 'c');
      for (const q of Lr.prvky) if (!q.nevejde && q.tvar === 'kruh') { Kr(PX(q.x), PY(q.y), q.r * mb, 0.3); T(PX(q.x) + q.r * mb + 1, PY(q.y) + 1, q.druh === 'pot' ? 'stmívač' : 'vypínač', 2); }
      if (Lr.usb) { const a = Lr.usb.a, rr = Lr.usb.R; T(PX(Math.cos(a) * rr) + (Math.cos(a) > 0 ? 2 : -14), PY(Math.sin(a) * rr) + 1, 'USB-C', 2.2); L([[PX(Math.cos(a) * (rr - 8)), PY(Math.sin(a) * (rr - 8))], [PX(Math.cos(a) * rr), PY(Math.sin(a) * rr)]], 0.5); }
      if (Lr.zarez) {   // zářez na kabel: obrys ve stěně a kóta šířka × výška
        const z = Lr.zarez, a = z.a, rr = z.R, c = [Math.cos(a), Math.sin(a)], n = [-c[1], c[0]], st = p.podstava.stena, hw = z.w / 2;
        L([[c[0] * (rr - st) + n[0] * hw, c[1] * (rr - st) + n[1] * hw], [c[0] * rr + n[0] * hw, c[1] * rr + n[1] * hw]].map(q => [PX(q[0]), PY(q[1])]), 0.35);
        L([[c[0] * (rr - st) - n[0] * hw, c[1] * (rr - st) - n[1] * hw], [c[0] * rr - n[0] * hw, c[1] * rr - n[1] * hw]].map(q => [PX(q[0]), PY(q[1])]), 0.35);
        T(PX(c[0] * rr) + (c[0] > 0 ? 2 : -30), PY(c[1] * rr) + 1, `zářez ${f(z.w, 1)} × ${f(z.h, 1)}`, 2.2);
        if (z.sloupek) Kr(PX(z.sloupek.x), PY(z.sloupek.y), z.sloupek.r * mb, 0.3);
      }
      if (Lr.bok) { const a = Lr.bok.a, rr = Lr.bok.R; T(PX(Math.cos(a) * rr) + 2, PY(Math.sin(a) * rr) + 4, 'vypínač', 2.2); }
      if (Lr.vetrani) {   // větrací otvory: značky v půdorysu + plocha, komín a výška nožiček
        const V = Lr.vetrani;
        for (const q of V.odvod.concat(V.privod)) { const c = [Math.cos(q.a), Math.sin(q.a)], d = V.h / 2 * mb, x0 = PX(q.x), y0 = PY(q.y); L([[x0 - c[0] * d, y0 + c[1] * d], [x0 + c[0] * d, y0 - c[1] * d]], q.misto === 'viko' ? 0.2 : 0.45, false, q.misto === 'viko' ? 'c' : undefined); }
        const nOd = V.odvod.length, nPr = V.privod.length, sOd = f(V.Aodvod / 100, 1), sPr = f(V.Aprivod / 100, 1), wv = f(V.w, 1), hv = f(V.h, 1), Hv = f(V.H, 0);
        T(cx - 36, cy + 42, K.vetraniEf(p.vetrani).privod === 'viko' ? `větrání: odvod ${nOd} × ${wv} × ${hv} mm = ${sOd} cm², přívod ${nPr} × = ${sPr} cm², komín ${Hv} mm, nožičky ≥ ${f(p.vetrani.mezera, 0)} mm`
          : `větrání: odvod ${nOd} × ${wv} × ${hv} mm = ${sOd} cm², přívod ${nPr} × = ${sPr} cm², komín ${Hv} mm`, 2);
      }
      // čísla hrdel (stejná jako na čepech a ve stropu) a šipka natočení: od středu hrdla k ploše D (k drážce)
      Lr.paty.forEach((pa, i) => {
        const x0 = PX(pa.P[0]), y0 = PY(pa.P[1]), u = [pa.U[0], -pa.U[1]], dl = Math.max(pa.rp * mb + 2.2, 3.6), x1 = x0 + u[0] * dl, y1 = y0 + u[1] * dl;
        L([[x0, y0], [x1, y1]], 0.3);
        L([[x1 - u[0] * 1.3 - u[1] * 0.7, y1 - u[1] * 1.3 + u[0] * 0.7], [x1, y1], [x1 - u[0] * 1.3 + u[1] * 0.7, y1 - u[1] * 1.3 - u[0] * 0.7]], 0.3);
        const a0 = Math.hypot(pa.P[0], pa.P[1]) > 1 ? Math.atan2(-pa.P[1], pa.P[0]) : Math.atan2(-u[1], -u[0]);
        // kroužek s číslem na vnější straně hrdla, mimo šipku a mimo ostatní popisky půdorysu
        const texty = l.prvky.filter(q => q.t === 'txt').map(q => { const wq = q.txt.length * 0.52 * q.h, x = q.a === 'r' ? q.x - wq : q.a === 'c' ? q.x - wq / 2 : q.x; return [x, q.y - 0.75 * q.h, x + wq, q.y + 0.2 * q.h]; });
        let xc = 0, yc = 0;
        // nejdřív za hrot šipky (číslo jednoznačně u své paty), pak kolem hrdla
        const au = Math.atan2(u[1], u[0]);
        for (const [a2, d0] of [[au, dl + 2.6], [a0, 0], [a0 + 0.6, 0], [a0 - 0.6, 0], [a0 + 1.2, 0], [a0 - 1.2, 0], [a0 + 1.8, 0], [a0 - 1.8, 0], [a0 + Math.PI, 0], [au, dl + 5], [a0, 2.5], [a0 + 0.6, 2.5], [a0 - 0.6, 2.5]]) {
          const v = [Math.cos(a2), Math.sin(a2)];
          if (d0 === 0 && v[0] * u[0] + v[1] * u[1] > 0.7) continue;
          const d2 = d0 > dl ? d0 : pa.rp * mb + 3.4 + d0;
          xc = x0 + v[0] * d2; yc = y0 + v[1] * d2;
          const r = [xc - 2.4, yc - 2.4, xc + 2.4, yc + 2.4];
          if (!texty.some(q => r[0] < q[2] && q[0] < r[2] && r[1] < q[3] && q[1] < r[3])) break;
        }
        Kr(xc, yc, 2.1, 0.25); T(xc, yc + 0.95, String(i + 1), 2.4, 'c');
      });
      // popisky půdorysu pod sebou nad schématem (dřív řádek větrání na cy + 47 přetekl přes nadpis „Schéma zapojení“)
      T(cx - 36, cy + 35, `čárkovaně: přepážka závaží${o.zavazi.objem ? ` (${f(o.zavazi.objem / 1000, 0)} cm³)` : ''}`, 2);
    }
    // schéma zapojení
    const sx = OK + 140, sy = OK + 100;
    T(sx, sy - 4, 'Schéma zapojení', 2.8);
    const box = (x, y, w, h, txt) => { L([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], 0.3, true); T(x + w / 2, y + h / 2 + 1, txt, 2.1, 'c'); };
    const z = p.zdroj, e = el || {};
    const prvni = e.zdroj ? (e.zdroj.id.startsWith('usb') && p.elektro.napajeni === 'usb' ? 'USB-C' : `zdroj ${f(e.zdroj.U, 0)} V`) : 'zdroj';
    let x = sx;
    box(x, sy, 22, 9, prvni); x += 22;
    const sipka = (x1, x2, y) => { L([[x1, y], [x2, y]], 0.3); L([[x2 - 1.6, y - 0.9], [x2, y], [x2 - 1.6, y + 0.9]], 0.3); };
    if (p.elektro.vypinac !== 'zadny') { sipka(x, x + 5, sy + 4.5); x += 5; box(x, sy, 18, 9, 'vypínač'); x += 18; }
    if (p.elektro.stmivac !== 'zadny') { sipka(x, x + 5, sy + 4.5); x += 5; box(x, sy, 18, 9, 'stmívač'); x += 18; }
    sipka(x, x + 5, sy + 4.5); x += 5;
    const useky = e.useky || [];
    // úseky pod sebou; horní nejvýš kousek nad nadpisem schématu (dřív u 5–6 úseků zasahovaly do popisků půdorysu)
    const n = Math.min(useky.length, 6), krokY = n > 4 ? 7.5 : 9.5, y0U = Math.max(sy + 4.5 - (n - 1) * krokY / 2, sy - 4.8);
    L([[x, y0U], [x, Math.max(sy + 4.5, y0U + (n - 1) * krokY)]], 0.3);
    useky.slice(0, n).forEach((u, i) => {
      const y = y0U + i * krokY;
      L([[x, y], [x + 4, y]], 0.3);
      if (z.druh === 'filament') {
        L([[x + 4, y - 1.2], [x + 10, y - 1.2], [x + 10, y + 1.2], [x + 4, y + 1.2]], 0.25, true); T(x + 7, y + 3.6, `${f(e.odpor ? e.odpor.E12 : 0, 0)} Ω`, 1.7, 'c');
        L([[x + 10, y], [x + 13, y]], 0.3);
        box(x + 13, y - 3.2, 42, 6.4, `${u.kusu || 0}× vlákno ${f(z.delka, 0)} mm (${t(u.jmeno)})`);
      } else box(x + 4, y - 3.2, 51, 6.4, `${t(u.jmeno)}: ${f(u.kusDelka || u.L, 0)} mm${u.otocka ? ' ↻' : ''}`);
      if (u.otocka) L([[x + 55, y - 2], [x + 58, y - 2], [x + 58, y + 2], [x + 55, y + 2]], 0.25);   // druhý konec zpět k patě
    });
    if (useky.length > n) T(x + 4, y0U + n * krokY + 0.5, `… a dalších ${useky.length - n} úseků`, 2);
    // poznámky pod schématem postupně pod sebou (dřív se řádek „V jednom kuse“ kreslil přes parametry)
    let yPozn = Math.max(sy + 12, y0U + (Math.max(1, n) - 1) * krokY + 3.2) + 6.5 + (useky.length > n ? 3 : 0);
    const pozn = txt => { T(sx, yPozn, txt, 2); yPozn += 3.5; };
    pozn(z.druh === 'filament' ? 'Každé vlákno: + na jednom konci, − na druhém (zpětný vodič drážkou), rezistor v sérii.'
      : e.jedenKus ? 'Zdroj v jednom kuse prochází jazyky za sebou (obdélníky = jeho části), + a − na obou koncích u napájení.' : 'Úseky paralelně, + a − na začátku každého úseku (u paty).');
    if (e.tamzpet && !e.jedenKus) pozn('Tam a zpět: oba konce úseku jsou u paty (dva otvory) – napájet z obou konců, nebo konec propojit do dalšího jazyka (série).');
    if (e.jedenKus) pozn(`V jednom kuse: napájení → začátek zdroje → dutina podstavy → hrdla ${(o && o.rozvrzeni.kanal ? poradiPat(o.rozvrzeni.kanal).join(' → ') : '')} → konec u napájení (napájet z obou konců).`);
    // parametry + návod
    const nx0 = OK + 140, ny0 = yPozn + 3;
    const radky = [
      `${K.NAZVY.tvar[p.tvar.druh]} · ${K.NAZVY.zdroj[z.druh]} · materiál ${p.tisk.material}`,
      e.prikon !== undefined ? `Příkon ${f(e.prikon, 1)} W · ${f(e.proud, 2)} A při ${f(e.zdroj ? e.zdroj.U : z.napeti, 0)} V · ≈ ${f(e.lm, 0)} lm` : '',
      o ? `Dělení: ${K.NAZVY.deleni[o.deleni.strategie]} (${o.deleni.dilu} díl${o.deleni.dilu > 1 ? 'y' : ''})` : '',
      meta.stabilita ? `Převrhne se při náklonu ${f(meta.stabilita.uhel, 1)}° · hmotnost ≈ ${f(meta.stabilita.M, 0)} g` : '',
    ].filter(Boolean);
    radky.forEach((r, i) => T(nx0, ny0 + i * 3.6, r, 2.3));
    T(nx0, ny0 + radky.length * 3.6 + 3, 'Postup sestavení a kusovník – list 2.', 2.1);
    usecka(l, OK + 4, H0 - OK - 5, m);
    l.popis = 'Organická lampa – sestava';
    listy.push(l);
    /* ---------- list 2: postup sestavení a kusovník (co se nevejde, pokračuje na dalším listu – nic se neztratí) ---------- */
    let l2 = novyList();
    l2.popis = 'Organická lampa – postup a kusovník'; listy.push(l2);
    const YMAX = H0 - OK - 24;   // nad rohovým razítkem
    const dalsi2 = () => { l2 = novyList(); l2.popis = 'Organická lampa – postup a kusovník (pokračování)'; listy.push(l2); return OK + 12; };
    l2.T(OK + 4, OK + 8, 'Postup sestavení', 3.2);
    let yy = OK + 15;
    navod(p, o, e).forEach((k, i) => {
      for (const [j, r] of zalom(`${i + 1}. ${t(k)}`, 118).entries()) { if (yy > YMAX + 10) yy = dalsi2(); l2.T(OK + 6 + (j ? 4 : 0), yy, r, 2.5); yy += 3.7; }
      yy += 1.2;
    });
    // vlastní otvory 1 : 1 s kótami
    const otv = (o && o.rozvrzeni.otvory) || [];
    if (otv.length) {
      yy += 5; l2.T(OK + 4, yy, 'Vlastní otvory 1 : 1', 3.2); yy += 6;
      let ox = OK + 10;
      for (const q of otv) {
        const ob = S.obrysOtvoru(q.o, false), w = q.w, h = q.h, mD = q.o.maticeD || 0, roz = Math.max(w, mD);
        const popisek = `O${q.i + 1} · ${K.NAZVY.tvarOtvoru[q.o.tvar]} · ${q.misto === 'bok' ? `bok ${f(q.o.uhel, 0)}°, z ${f(q.zc, 1)}` : `vrch ${f(Math.hypot(q.x, q.y), 0)} mm / ${f(q.o.uhel, 0)}°`}${q.o.stena ? ` · stěna ${f(q.o.stena, 1)}` : ''}${mD ? ` · matice Ø ${f(mD, 1)} × ${f(q.o.maticeT, 1)}` : ''}`;
        const sirkaPop = t(popisek).length * 1.05 + 4;   // popisek zarovnaný vlevo nad otvorem (dřív na střed – vyjel z rámu a do sousedů)
        if (ox + Math.max(roz + 30, sirkaPop) > W0 - OK) { ox = OK + 10; yy += Math.max(h, mD) + 22; }
        if (yy + Math.max(h, mD) + 12 > YMAX) { yy = dalsi2() + 4; ox = OK + 10; }
        const cxo = ox + roz / 2, cyo = yy + Math.max(h, mD) / 2 + 4;
        l2.L(ob.map(b => [cxo + b[0], cyo - b[1]]).concat([[cxo + ob[0][0], cyo - ob[0][1]]]), 0.35);
        if (mD) l2.Kr(cxo, cyo, mD / 2, 0.18, 'c');
        l2.kota([cxo - w / 2, cyo + h / 2], [cxo + w / 2, cyo + h / 2], -4, f(w, 1));
        if (q.o.tvar !== 'kruh') l2.kota([cxo + w / 2, cyo + h / 2], [cxo + w / 2, cyo - h / 2], -4, f(h, 1));
        l2.T(ox, yy, popisek, 2);
        ox += Math.max(roz + 34, sirkaPop);
      }
      yy += 30;
    }
    const kus = meta.kusovnik || [];
    if (kus.length) {
      yy += 4; if (yy > YMAX - 10) yy = dalsi2(); l2.T(OK + 4, yy, 'Kusovník', 3.2); yy += 6;
      for (const r of kus) {
        if (yy > YMAX) yy = dalsi2() + 4;
        l2.T(OK + 6, yy, `${r.druh === 'tisk' ? 'tisk' : 'nákup'}`, 2.2); l2.T(OK + 22, yy, String(r.nazev).slice(0, 70), 2.4); l2.T(OK + 124, yy, String(r.ks), 2.4, 'r'); l2.T(OK + 130, yy, String(r.pozn || '').slice(0, 125), 2.2);
        yy += 3.9;
      }
    }
    /* ---------- další listy: rozvin světla 1 : 1 ---------- */
    if (e.jedenKus) {
      // zdroj v jednom kuse: kanál (čárkovaně) → průchod → jazyk → průchod → … → kanál k napájení
      const sirka = W0 - 2 * OK - 16, radku = Math.floor((H0 - 2 * OK - 40) / 18), K1 = e.jedenKus, Lc = Math.max(K1.nakup || K1.L, K1.L);
      let l3 = null, r = 0;
      const novy = () => { l3 = novyList(); l3.popis = 'Organická lampa – rozvin světla 1 : 1'; l3.T(OK + 4, OK + 7, `Rozvin 1 : 1 – zdroj v jednom kuse ${f(Lc, 0)} mm: viditelně ${f(K1.viditelne, 0)}, v podstavě ${f(K1.napjato, 0)}, rezervy ${f(K1.rezervy, 0)} mm`, 2.8); usecka(l3, OK + 4, H0 - OK - 5, 1); listy.push(l3); r = 0; };
      novy();
      let od = 0;
      while (od < Lc - 0.1) {
        if (r >= radku) novy();
        const y = OK + 20 + r * 18, d = Math.min(Lc - od, sirka), x0 = OK + 8;
        for (const s of K1.segmenty) {
          const a = Math.max(s.od, od), b = Math.min(s.od + s.L, od + d);
          if (b <= a) continue;
          const xa = x0 + a - od, xb = x0 + b - od;
          l3.L([[xa, y], [xb, y]], s.typ === 'usek' ? 0.5 : 0.35, false, s.typ === 'kanal' ? 'c' : s.typ === 'rezerva' ? 'o' : undefined);
          if (s.od >= od && s.od < od + d) { l3.L([[xa, y - 3], [xa, y + 3]], 0.25); if (s.typ !== 'rezerva') l3.T(xa + 0.5, y - 4, s.typ === 'pruchod' ? '▼ průchod' : t(s.jmeno), 1.9); }
          if (s.otocka) { const oa = s.od + s.otocka[0], ob2 = s.od + s.otocka[1]; if (ob2 > od && oa < od + d) { const p1 = x0 + Math.max(oa, od) - od, p2 = x0 + Math.min(ob2, od + d) - od; l3.L([[p1, y + 2], [p1, y + 3], [p2, y + 3], [p2, y + 2]], 0.25); l3.T((p1 + p2) / 2, y + 6, '↻ otočka', 1.9, 'c'); } }
        }
        if (od === 0) l3.T(x0, y + 6, K1.segmenty[0] && K1.segmenty[0].typ === 'rezerva' ? `⊕ ⊖ začátek u napájení (tečkovaně ${f(K1.segmenty[0].L, 0)} mm na pájení)` : '⊕ ⊖ začátek u napájení', 2);
        // přebytek po zaokrouhlení nahoru na krok střihu: tečkovaně za koncem; ✂ na značce střihu (konec nákupu)
        if (K1.L > od && K1.L < od + d && Lc - K1.L > 0.5) { const xp = x0 + K1.L - od; l3.L([[xp, y], [x0 + Math.min(Lc, od + d) - od, y]], 0.25, false, 'o'); l3.T(xp - 1, y + 6, 'přebytek → nechat v dutině / ustřihnout', 1.9, 'r'); }
        if (Lc > od && Lc <= od + d) l3.T(x0 + Lc - od, y + 9, '✂ konec (u napájení)', 2, 'c');
        od += d; r++;
      }
    } else if (useky.length) {
      const sirka = W0 - 2 * OK - 16, radku = Math.floor((H0 - 2 * OK - 40) / 18);
      let l2 = null, r = 0;
      const novy = () => { l2 = novyList(); l2.popis = 'Organická lampa – rozvin světla 1 : 1'; l2.T(OK + 4, OK + 7, 'Rozvin světla 1 : 1 – položte zdroj na čáru, stříhejte / pájejte na značkách', 2.8); usecka(l2, OK + 4, H0 - OK - 5, 1); listy.push(l2); r = 0; };
      novy();
      for (const u of useky) {
        let zbyva = u.L, od = 0;
        while (zbyva > 0.1) {
          if (r >= radku) novy();
          const y = OK + 20 + r * 18, d = Math.min(zbyva, sirka), x0 = OK + 8;
          const radekPop = `${t(u.jmeno)} · ${f(od, 0)}–${f(od + d, 0)} z ${f(u.L, 0)} mm`;
          l2.T(x0, y - 4.5, radekPop, 2.2);
          l2.L([[x0, y], [x0 + d, y]], 0.5);
          // značky podle druhu
          if (z.druh === 'pasek' || z.druh === 'neon') {
            for (let s = Math.ceil(od / z.krok) * z.krok; s <= od + d + 1e-6; s += z.krok) { const xx = x0 + s - od; l2.L([[xx, y - 2.2], [xx, y + 2.2]], s <= (u.kusDelka || 0) + 1e-6 ? 0.3 : 0.12); }
            if (od === 0) l2.T(x0, y + 5.5, '⊕ ⊖ pájet zde (u paty)', 2);
            if (u.kusDelka !== undefined && u.kusDelka > od && u.kusDelka <= od + d) { const xx = x0 + u.kusDelka - od; l2.T(xx, y + 5.5, '✂ konec', 2, 'c'); }
          } else if (z.druh === 'filament') {
            for (let k = 0; k < (u.kusu || 0); k++) {
              const a = k * z.delka, b = a + z.delka;
              if (b < od || a > od + d) continue;
              const xa = x0 + Math.max(a, od) - od, xb = x0 + Math.min(b, od + d) - od;
              l2.L([[xa, y - 1.4], [xb, y - 1.4], [xb, y + 1.4], [xa, y + 1.4]], 0.25, true);
              if (a >= od) l2.T(xa + 0.5, y + 5.5, `⊕ vlákno ${k + 1}`, 1.9);
              if (b <= od + d) l2.T(xb - 0.5, y + 5.5, '⊖', 1.9, 'r');
            }
          } else {
            for (let s = Math.ceil((od - z.roztec / 2) / z.roztec) * z.roztec + z.roztec / 2; s <= od + d; s += z.roztec) if (s >= od) l2.Kr(x0 + s - od, y, 1.2, 0.25);
            for (let s = Math.ceil(od / p.zdroj.uchytky) * p.zdroj.uchytky + p.zdroj.uchytky / 2; s <= od + d; s += p.zdroj.uchytky) if (s >= od) l2.L([[x0 + s - od, y - 2.5], [x0 + s - od, y - 1]], 0.2);
          }
          if (u.otocka && u.otocka[1] > od && u.otocka[0] < od + d) {   // úsek přes špičku – pásek se tu ohne naplocho na R otočky
            const xa = x0 + Math.max(u.otocka[0], od) - od, xb = x0 + Math.min(u.otocka[1], od + d) - od;
            l2.L([[xa, y - 3.2], [xa, y - 4.2], [xb, y - 4.2], [xb, y - 3.2]], 0.25);
            // popisek otočky nad závorkou, ale ne přes popisek řádku a ne za rám listu
            const popO = `↻ otočka přes špičku R ${f(u.rOtocky, 1)}`, wO = t(popO).length * 0.52 * 1.9, wR = t(radekPop).length * 0.52 * 2.2;
            const xc = Math.min(W0 - OK - 1 - wO / 2, Math.max((xa + xb) / 2, x0 + wR + 2 + wO / 2));
            l2.T(xc, y - 5, popO, 1.9, 'c');
          }
          if (u.otocka && od + d >= u.L - 0.1) l2.T(x0 + d, y + 9, '⊕ ⊖ druhý konec (u paty)', 2, 'r');   // o řádek níž než „✂ konec“
          zbyva -= d; od += d; r++;
        }
      }
    }
    /* ---------- poslední list: kalibrační vzorky – čísla a hodnoty, co zkusit, co podle výsledku změnit ---------- */
    {
      const rady = K.radyKalibrace(p), nav = K.navodKalibrace(p);
      if (rady.length || nav.length) {
        let lk = novyList();
        lk.popis = 'Organická lampa – kalibrační vzorky';
        lk.T(OK + 4, OK + 8, 'Kalibrační vzorky – co zkusit a co podle výsledku změnit', 3.2);
        let y = OK + 15;
        listy.push(lk);
        const dalsiK = () => { usecka(lk, OK + 4, H0 - OK - 5, 1); lk = novyList(); lk.popis = 'Organická lampa – kalibrační vzorky (pokračování)'; listy.push(lk); return OK + 12; };
        for (const r of rady) {
          const nej = p.kalibrace.nejlepsi[r.id];
          for (const [j, ra] of zalom(t(`${r.vzorek} – ${r.nazev}: ${r.hodnoty.map((x, i) => `${i + 1} = ${f(x, 2)} ${r.jedn}`).join(' · ')}. Nejlépe sedí č. ${nej || '___'}`), 118).entries()) { lk.T(OK + 6 + (j ? 4 : 0), y, ra, 2.4); y += 3.6; }
          y += 0.8;
        }
        y += 3;
        for (const n of nav) {
          // celý blok vzorku na jeden list (odhad řádků) – jinak pokračování na dalším listu
          const radky2 = [...(n.coto ? [`Co to je: ${n.coto}`] : []), `Zkuste: ${n.zkuste}`, `Správně: ${n.spravne}`, ...n.upravy.map(u => `• ${u}`)].reduce((a, t2) => a + zalom(t(t2), 116).length, 0);
          if (y + 3.9 + radky2 * 3.4 > YMAX + 4) y = dalsiK();
          lk.T(OK + 6, y, n.nazev, 2.6); y += 3.9;
          for (const t2 of [...(n.coto ? [`Co to je: ${n.coto}`] : []), `Zkuste: ${n.zkuste}`, `Správně: ${n.spravne}`, ...n.upravy.map(u => `• ${u}`)]) for (const [j, ra] of zalom(t(t2), 116).entries()) { lk.T(OK + 8 + (j ? 3 : 0), y, ra, 2.3); y += 3.4; }
          y += 1.6;
        }
        usecka(lk, OK + 4, H0 - OK - 5, 1);
      }
    }
    // rám a číslo listu až nakonec (dřív list kalibrace neměl rám a celkový počet listů ho nepočítal)
    listy.forEach((q, i) => ram(q, nazev, q.popis || 'Organická lampa', i + 1, listy.length, meta));
    return { listy };
  }
  /** Zalomení po slovech – text přeložit PŘED zalomením (kusy řádků by vzory překladu nezachytily). */
  function zalom(s, n) {
    const slova = s.split(' '), out = []; let r = '';
    for (const w of slova) { if ((r + ' ' + w).trim().length > n) { out.push(r); r = w; } else r = (r + ' ' + w).trim(); }
    if (r) out.push(r);
    return out;
  }
  /** Kroky sestavení podle zvoleného zdroje, dělení a podstavy. */
  function navod(p, o, e) {
    const z = p.zdroj, K2 = [], del = o ? o.deleni : null;
    K2.push(`Vytiskněte díly (${p.tisk.material}, výplň ${f(p.tisk.vypln, 0)} %, 3 perimetry): tělo nastojato, podstavu vzhůru nohama, víčko naplocho.`);
    if (K.radyKalibrace(p).length || p.kalibrace.vzorky.ohyb || p.kalibrace.vzorky.pata) K2.push('Nejdřív vytiskněte kalibrační vzorky a vyzkoušejte je se skutečným zdrojem (list Kalibrační vzorky): nejlépe sedící čísla nastavte v záložce Kalibrace tlačítkem Použít a teprve pak tiskněte lampu.');
    if (del && del.dilu > 1) K2.push(`Slepte díly těla v pořadí (${del.strategie === 'useky' ? 'úsek 1 je u paty' : del.strategie === 'rovina' ? 'půlky A + B' : 'zdola nahoru'}) – ${p.tisk.spoj === 'filament' ? 'kolíky z filamentu 1,75' : p.tisk.spoj === 'kolik' ? 'tištěné kolíky' : 'lepidlo'}, drážka musí lícovat.`);
    if (del && del.spoje && del.spoje.some(x => x.ok[0] && x.ok[1])) {
      const par = del.spoje.filter(x => x.ok[0] && x.ok[1]).map(x => `${x.text} ↔ ${x.text}`), pary = par.slice(0, 4).join(', ') + (par.length > 4 ? ', …' : '');
      K2.push(`Na plochách řezů jsou vyražená písmena spojů – k sobě patří plochy se stejným písmenem (${pary}).`);
    }
    if (o && o.stabilizace && o.stabilizace.objemKostry) K2.push(o.stabilizace.druh === 'provazani' ? 'Tělo se tiskne s jazyky provázanými šikmými vzpěrami (z jazyka na jazyk) a se společnou podložkou: každou vzpěru odlomte kleštěmi nejdřív u horního tenkého krčku, pak ji vykruťte z dolního silnějšího; vzpěry od podložky odlomte u krčků, místa začistěte nožem nebo pilníkem – v drážce ani na okrajích nejsou.'
      : o.stabilizace.druh === 'podlozka' ? 'Tělo se tiskne na společné podložce se šikmými vzpěrami k jazykům: vzpěry odlomte kleštěmi u krčků, podložka se čepů nedotýká – sama odpadne; místa po krčcích začistěte nožem nebo pilníkem.'
      : 'Tělo se tiskne s odlamovací kostrou (podložka, stožáry s nohami, ramena šikmo vzhůru k jazykům): ramena a vzpěry odlomte kleštěmi u krčků, stožáry s podložkou odložte, místa po krčcích začistěte nožem nebo pilníkem – v drážce ani na okrajích nejsou.');
    const sterbiny = p.elektro.pruchod === 'pasek';   // průchod „zdroj v jednom kuse“: u pat štěrbiny, ne kulaté otvory
    if (e && e.jedenKus && o && o.rozvrzeni.kanal && o.rozvrzeni.paty.length > 1) K2.push(`Pořadí obejití hrdel zdrojem v jednom kuse: napájení → ${poradiPat(o.rozvrzeni.kanal).join(' → ')} → napájení (stejná čísla jako na čepech a ve stropu podstavy).`);
    if (e && e.jedenKus) K2.push(`Zdroj v jednom kuse (${f(e.jedenKus.L, 0)} mm, rozvin na posledním listu) mezi jazyky nestříhejte: od napájení ho veďte volně dutinou podstavy (podle doporučené trasy na výkresu) ke štěrbině u paty (pod hrdlem ho ohněte naplocho), štěrbinou nahoru do drážky, ${e.useky.some(u => u.otocka) ? 'přes otočku na špičce a druhou drážkou zpět' : 'drážkou až ke druhé patě'}, štěrbinou dolů a dutinou k dalšímu úseku, nakonec zpět k napájení; na oba konce připájejte + a −.`);
    else if (e && e.tamzpet && z.druh !== 'retez') K2.push(sterbiny ? 'Tam a zpět: zdroj veďte od paty nahoru jednou drážkou, přes otočku na špičce (ohýbá se naplocho) a druhou drážkou zpět k patě; oba konce protáhněte štěrbinami v patě.'
      : 'Tam a zpět: zdroj veďte od paty nahoru jednou drážkou, přes otočku na špičce (ohýbá se naplocho) a druhou drážkou zpět k patě; oba konce protáhněte dvěma otvory v patě.');
    if (e && e.jedenKus && z.druh !== 'retez') { /* zdroj v jednom kuse se nestříhá – krok výše */ }
    else if (z.druh === 'pasek' || z.druh === 'neon') K2.push(sterbiny ? `Odstřihněte zdroj podle rozvinu (značky po ${f(z.krok, 0)} mm), připájejte na začátek + a − a zdroj s vodiči protáhněte štěrbinou u paty do podstavy${e && e.obaKonce ? '; úsek s patou na obou koncích napájejte z obou konců (menší úbytek)' : ''}.`
      : `Odstřihněte zdroj podle rozvinu (značky po ${f(z.krok, 0)} mm), připájejte na začátek + a − a vodiče protáhněte otvorem u paty do podstavy${e && e.obaKonce ? '; úsek s patou na obou koncích napájejte z obou konců (menší úbytek)' : ''}.`);
    else if (z.druh === 'filament') K2.push('Ke každému vláknu připájejte + na jednom a − na druhém konci; zpětný vodič veďte dnem drážky pod vláknem, oba vodiče otvorem u paty do podstavy; na + rezistor.');
    else K2.push(sterbiny ? `Konec řetězu prostrčte štěrbinou u paty, drátek vtlačujte mezi žebra a v úchytkách (po ${f(z.uchytky, 0)} mm) zaklapněte.`
      : `Konec řetězu prostrčte otvorem u paty, drátek vtlačujte mezi žebra a v úchytkách (po ${f(z.uchytky, 0)} mm) zaklapněte.`);
    if (z.druh !== 'retez') K2.push(`Zdroj vtlačte do drážky od paty nahoru${z.zamek ? ' – za okraji zacvakne a drží' : ', případně kapka lepidla'}.`);
    if (o && o.difuzor) K2.push(`Difuzor (${o.difuzor.kusu} × průsvitné PETG, celkem ${f(o.difuzor.delka, 0)} mm): vyzkoušejte kalibrační krytky, pásky vtlačte lícem ven do drážky nad zdrojem – nožky zaklapnou pod přečnívající okraje; konce u paty a na špičce zastřihněte.`);
    if (p.podstava.tvar === 'korenovy') K2.push('Kořenovou patu nasuňte shora na podstavu (kmen) – horní plochy lícují – a přilepte dvousložkovým lepidlem.');
    const Lr2 = o ? o.rozvrzeni : null, ozn = o && o.oznaceni && o.oznaceni.styl !== 'vypnute';
    if (Lr2 && Lr2.paty.length > 1) K2.push(ozn ? `Čep každého jazyka zasuňte do hrdla se stejným číslem (${jazykyKHrdlum(o.sit, Lr2.paty)}): číslo je vyražené zespodu na čepu i ve stropu dutiny vedle hrdla, šipka míří k ploše D (k drážce); D-profil určuje natočení. Zalepte.`
      : `Čep každého jazyka zasuňte do hrdla se stejným číslem podle výkresu (${jazykyKHrdlum(o.sit, Lr2.paty)}); D-profil určuje natočení. Zalepte.`);
    else K2.push(`Zasuňte patu do hrdla podstavy (D-profil určuje natočení) a zalepte.`);
    if (p.vetrani && p.vetrani.pouzit) {
      const lit = p.zavazi.pouzit && K.PLNIVA[p.zavazi.plnivo].lite;
      if (K.vetraniEf(p.vetrani).privod === 'zadny') K2.push(`Větrání: otvory odvodu nezakrývejte – bez přívodu se vzduch vyměňuje jen jimi (pomaleji)${lit ? '; při lití je přelepte páskou' : ''}.`);
      else if (K.vetraniEf(p.vetrani).privod === 'viko') K2.push(`Větrání: nalepte nožičky aspoň ${f(p.vetrani.mezera, 0)} mm vysoké (vzduch proudí pod víčkem k přívodu) a větrací otvory nahoře nezakrývejte${lit ? '; při lití je přelepte páskou' : ''}.`);
      else K2.push(lit ? 'Větrání v boku: otvory přívodu dole a odvodu nahoře nezakrývejte; před litím je zvenku přelepte páskou (průduchy skrz komoru výplň obteče).' : 'Větrání v boku: otvory přívodu dole a odvodu nahoře nezakrývejte – vzduch proudí bokem, nožičky nejsou potřeba.');
    }
    if (p.elektro.napajeni === 'zarez') K2.push(`Kabel zdroje (Ø ${f(p.elektro.zarezD, 1)} mm) vložte zespodu do zářezu v boku podstavy (vede nad víčkem)${p.elektro.zarezTah === 'zub' ? ' – zúžením se zacvakne' : p.elektro.zarezTah === 'sloupek' ? ', uvnitř ho jednou obtočte kolem sloupku (odlehčení tahu)' : ' a uvnitř zajistěte stahovací páskou'}.`);
    K2.push(`Zapojte ${p.elektro.usb ? 'modul USB-C' : p.elektro.napajeni === 'zarez' ? 'kabel zdroje' : 'přívod'}${p.elektro.vypinac !== 'zadny' ? ' → vypínač' : ''}${p.elektro.stmivac !== 'zadny' ? ' → stmívač' : ''} → světlo; spoje izolujte smršťovací bužírkou.`);
    const pl = K.PLNIVA[p.zavazi.plnivo];
    if (p.zavazi.pouzit && pl.lite && o && o.zavazi.objem > 0) {
      const vl = (typeof ORL_EL !== 'undefined' ? ORL_EL : uzel ? require('./elektrika.js') : null).vyplnLita(p, o);
      K2.push(`Lití (${pl.nazev}, ${f(vl.litru, 2)} l ≈ ${f(vl.kg, 2)} kg): utěsněte v komoře otvory šroubů a spáry, elektroniku zatím nevkládejte; ${vl.pryskyrice ? `připravte ${f(vl.sucha, 2)} kg směsi podle výrobce` : `rozmíchejte ${f(vl.sucha, 2)} kg suché směsi s ${f(vl.voda, 2)} l vody`}.`);
      K2.push(p.zavazi.lit === 'vicko' ? 'Přišroubujte víčko, podstavu otočte vzhůru nohama a lijte plnicím otvorem, dokud výplň nevyteče odvzdušněním; otvory zalepte páskou.'
        : p.zavazi.lit === 'dno' ? 'Podstavu položte vzhůru nohama, nalijte výplň do komory až po okraj (výplň je dno), zarovnejte stěrkou; malé víčko přes elektroniku až po vytvrzení.'
          : 'Podstavu položte vzhůru nohama a nalijte výplň do komory po okraj přepážky; poklepem vyžeňte bubliny, víčko až po vytvrzení.');
      K2.push(`Nechte zrát (${pl.zrani}); pak vložte elektroniku${p.zavazi.lit === 'dno' ? ', nalisujte malé víčko a nalepte nožičky na výplň' : ' a zavřete víčko'}.`);
    } else if (p.zavazi.pouzit && o && o.zavazi.objem > 0) K2.push(`Do komory závaží nasypte ${K.PLNIVA[p.zavazi.plnivo].nazev} (≈ ${f(o.zavazi.objem / 1000 * K.PLNIVA[p.zavazi.plnivo].hustota, 0)} g), zajistěte kapkou lepidla.`);
    K2.push(`${p.viko.upevneni === 'srouby' ? 'Víčko přišroubujte' : 'Víčko zaklapněte'}${p.viko.nozicky !== 'zadne' ? ' a nalepte nožičky' : ''}. Vyzkoušejte a nechte lampu svítit 30 min – drážka smí být jen vlažná.`);
    return K2;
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
  const bezDiakritiky = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[−–]/g, '-').replace(/°/g, ' st.').replace(/Ø/g, 'O').replace(/×/g, 'x').replace(/[⊕]/g, '+').replace(/[⊖]/g, '-').replace(/✂/g, '>8').replace(/≈/g, '~').replace(/→/g, '->').replace(/·/g, '-').replace(/³/g, '3').replace(/²/g, '2').replace(/Ω/g, 'Ohm');
  function pdf(jsPDF, v, opt = {}) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'l' });
    let uni = false;
    if (opt.pismo) { try { doc.addFileToVFS('LiberationSans-Regular.ttf', opt.pismo); doc.addFont('LiberationSans-Regular.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); uni = true; } catch (e) { doc.setFont('helvetica', 'normal'); } }
    doc.setProperties({ title: opt.nazev || 'Výkres', creator: 'Organické lampy – výkres' });
    v.listy.forEach((l, i) => {
      if (i) doc.addPage('a4', 'l');
      doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0);
      for (const e of l.prvky) {
        if (e.t === 'txt') {
          const s = uni ? e.txt.replace(/[⊕]/g, '+').replace(/[⊖]/g, '−').replace(/✂/g, '✕') : bezDiakritiky(e.txt);
          doc.setFontSize(e.h / 0.3528);
          const w = doc.getTextWidth(s), kk = e.a === 'r' ? w : e.a === 'c' ? w / 2 : 0, ur = (e.u || 0) * Math.PI / 180;
          doc.text(s, e.x - Math.cos(ur) * kk, e.y + Math.sin(ur) * kk, e.u ? { angle: e.u } : undefined);
          continue;
        }
        doc.setLineWidth(e.s);
        if (e.d === 'c') doc.setLineDashPattern([e.s * 8 + 1, e.s * 5 + 0.6], 0); else if (e.d === 'o') doc.setLineDashPattern([6, 1.2, 1, 1.2], 0);
        if (e.t === 'k') doc.circle(e.x, e.y, e.r, 'S');
        else if (e.b.length === 2 && !e.z) doc.line(e.b[0][0], e.b[0][1], e.b[1][0], e.b[1][1]);
        else { const seg = []; for (let j = 1; j < e.b.length; j++) seg.push([e.b[j][0] - e.b[j - 1][0], e.b[j][1] - e.b[j - 1][1]]); doc.lines(seg, e.b[0][0], e.b[0][1], [1, 1], 'S', !!e.z); }
        if (e.d) doc.setLineDashPattern([], 0);
      }
    });
    // poslední list: obrázky z náhledu k montáži (PNG), po dvou vedle sebe
    const ob = (opt.obrazky || []).filter(o => o && /^data:image\/png/.test(o.png));
    if (ob.length) {
      doc.addPage('a4', 'l');
      const tx = t => (uni ? t : bezDiakritiky(t));
      doc.setFontSize(14); doc.text(tx('Náhledy k montáži'), 15, 15);
      ob.slice(0, 4).forEach((o, i) => {
        const x = 15 + (i % 2) * 138, y = 22 + Math.floor(i / 2) * 92, w = 130, h = 82;
        try { const ip = doc.getImageProperties(o.png), k = Math.min(w / ip.width, h / ip.height); doc.addImage(o.png, 'PNG', x + (w - ip.width * k) / 2, y + (h - ip.height * k) / 2, ip.width * k, ip.height * k, undefined, 'FAST'); } catch (e) { /* vadný obrázek přeskočit */ }
        doc.setFontSize(9); doc.text(tx(o.popis || ''), x, y + h + 5);
      });
    }
    return doc;
  }

  const API = { vykres, svg, pdf, navod };
  if (uzel) module.exports = API; else window.ORL_VYK = API;
})();
