/* ============================================================
   Reproboxy na míru – výkresy. Kreslicí jádro (listy v mm, SVG, PDF, DXF, šablony 1:1) je převzaté
   z obsah/drevene_prevody/vykres.js (DPREV_VYK) – jen se používá.
   REPRO_VYKRES.listy({N, ts, m, S, U, B, vyh}, {format, projekt, datum}) → listy; schema(…) → list se zapojením výhybky; sablony(B) → tvary 1:1
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, V = uzel ? require('../drevene_prevody/vykres.js') : window.DPREV_VYK, F = (uzel ? require('./bedna.js') : window.REPRO_BEDNA).F, PI = Math.PI;
  const OK = V.OK, f1 = (x) => F(x, Math.abs(x - Math.round(x)) < 0.05 ? 0 : 1);

  function razitko(L, r) {
    const { W, H } = L, z = L.z, w = 118 * z, h = 18 * z, x = W - OK - w, y = H - OK - h;
    L.c([[OK, OK], [W - OK, OK], [W - OK, H - OK], [OK, H - OK]], 'silna', true).c([[x, y], [W - OK, y], [W - OK, H - OK], [x, H - OK]], 'silna', true, '#fff');
    const x1 = x + 72 * z, x2 = x + 97 * z, y1 = y + 9 * z; L.c([[x, y1], [W - OK, y1]], 'tenka').c([[x1, y], [x1, H - OK]], 'tenka').c([[x2, y], [x2, H - OK]], 'tenka');
    const b = (X, Y, s, p, t, v = 3) => { L.t(X + 1.2, Y + 2.6 * z, p, 1.7); L.t(X + 1.2, Y + 6.8 * z, t, v, 'l', 0, { max: s - 2.4, b: v > 3 }); }, m = [...new Set(L.meritka.map(V.nazevM))];
    b(x, y, 72 * z, 'Projekt', r.projekt, 3.4); b(x, y1, 72 * z, 'Výkres', L.nazev, 3.2); b(x1, y, 25 * z, 'Měřítko', m.length === 1 ? m[0] : m.length || L.nazev === 'Přířezy' ? 'u pohledů' : '–', 2.8); b(x1, y1, 25 * z, 'Rozměry', 'mm', 2.8); b(x2, y, 21 * z, 'List', `${r.cislo} / ${r.celkem}`, 3.2); b(x2, y1, 21 * z, 'Datum', r.datum, 2.4);
    L.t(OK + 4, OK + 8 * z, L.nazev, 4.4, 'l', 0, { b: true });
  }
  const kruhy = (P, o, W, zrc) => { for (const q of o) { const x = zrc ? W - q.x : q.x; P.k(x, q.y, q.d / 2, 'tenka'); P.k(x, q.y, q.vyrez / 2, 'obrys'); P.osy(x, q.y, q.vyrez / 2); } };

  function sestava(D, fmt) {
    const { B, N, ts, U, S } = D, L = V.novyList(fmt, 'Sestava'), z = L.z, { W, H } = B, Dd = B.D, b = B.bedna, t = b.tl, y0 = 22 * z, vy = L.H - 2 * OK - 24 * z, sir = (L.W - 2 * OK);
    const okr = [16 * z, 12 * z, 22 * z, 13 * z], ven = N.iso && B.yPr == null ? ts.hloubka + 8 : 0, siry = [W, Dd + ven, W], pole = sir * 0.72, M = V.meritko(1, 1, Math.min((pole - 3 * (okr[0] + okr[2] + 0.5)) / (2 * W + Dd + ven), (vy - okr[1] - okr[3]) / H), 9999), vule = (pole - (2 * W + Dd + ven) * M) / 3, vp = Math.min(vy, H * M + okr[1] + okr[3] + 6 * z); let x = OK;
    const misto = (i, bb) => { const w = siry[i] * M + vule, P = L.misto([x, y0, w, vp], bb, okr, M); L.nadpisPohledu(x + okr[0] + (w - okr[0] - okr[2]) / 2, y0 + 3 * z, ['Čelo', 'Řez z boku', 'Záda'][i], P.M); x += w; return P; };
    let P = misto(0, [0, 0, W, H]); P.obdelnik(0, 0, W, H, 'silna');
    if (b.celo !== 'na') P.c(b.spoj === 'viko' ? [[0, t], [W, t]] : [[t, 0], [t, H]], 'tenka').c(b.spoj === 'viko' ? [[0, H - t], [W, H - t]] : [[W - t, 0], [W - t, H]], 'tenka');
    if (B.ster) P.obdelnik(t, t, W - t, t + B.ster.h, 'obrys', '#fff');
    kruhy(P, B.roz.celo, W); P.kh(0, W, 0, -7 * z, null, 0); P.kv(0, H, 0, -9 * z, null, 0);
    const vys = [...new Set(B.roz.celo.map((q) => q.y))].sort((p, q) => p - q); vys.forEach((v) => { const q = B.roz.celo.filter((c) => c.y === v).sort((c, d) => d.x - c.x)[0]; P.L.odkaz(P.X(q.x + q.vyrez / 2), P.Y(v), W * P.M - (q.x + q.vyrez / 2) * P.M + 3 * z, 0, `${v}`, false); });
    P = misto(1, [-ven, 0, Dd, H]);
    // řez svislou rovinou uprostřed šířky: každé těleso, které rovinu protíná, je obdélník [z, y]
    for (const d of B.dily) for (const q of d.telesa) {
      if (q.osa === 'z') { const ys = []; const o = q.obrys; for (let i = 0; i < o.length; i++) { const A = o[i], C = o[(i + 1) % o.length]; if ((A[0] > W / 2) !== (C[0] > W / 2)) ys.push(A[1] + (C[1] - A[1]) * (W / 2 - A[0]) / (C[0] - A[0])); } ys.sort((c, e) => c - e);
        for (let i = 0; i + 1 < ys.length; i += 2) { let us = [[ys[i], ys[i + 1]]]; for (const h of q.diry || []) { const c = h.r ? (Math.abs(h.x - W / 2) < h.r ? Math.sqrt(h.r * h.r - Math.pow(h.x - W / 2, 2)) : 0) : Math.abs(h.x - W / 2) < h.w / 2 ? h.h / 2 : 0; if (c) us = us.flatMap(([a, e]) => [[a, Math.min(e, h.y - c)], [Math.max(a, h.y + c), e]].filter((k) => k[1] - k[0] > 0.01)); }
          for (const [a, e] of us) { const ob = [[q.a, a], [q.b, a], [q.b, e], [q.a, e]]; P.c(ob, 'obrys', true); P.sraf([ob], d.tl === t ? 45 : -45, 1.6); } } }
      else { const zz = q.obrys.map((k) => k[1]), a = Math.min(...zz), e = Math.max(...zz), kr = (q.diry || []).find((c) => c.r), h = kr ? (Math.abs(kr.x - W / 2) < kr.r ? { y: kr.y, h: 2 * Math.sqrt(kr.r * kr.r - Math.pow(kr.x - W / 2, 2)) } : null) : (q.diry || [])[0], us = h ? [[a, h.y - h.h / 2], [h.y + h.h / 2, e]] : [[a, e]]; for (const [c, k] of us) { const ob = [[c, q.a], [k, q.a], [k, q.b], [c, q.b]]; P.c(ob, 'obrys', true); P.sraf([ob], -45, 1.6); } if (h) P.obdelnik(us[0][1], q.a, us[1][0], q.b, 'tenka'); }
    }
    const kos = (q, z0, s) => { const v = q.vyrez / 2, h = q.hloubka * s; P.c([[z0, q.y - v * 0.96], [z0 + h * 0.55, q.y - v * 0.6], [z0 + h, q.y - v * 0.6], [z0 + h, q.y + v * 0.6], [z0 + h * 0.55, q.y + v * 0.6], [z0, q.y + v * 0.96]], 'skryta'); };
    for (const q of B.roz.pricka) for (const s of N.iso ? [1, -1] : [1]) { const v = q.vyrez / 2, y0 = s > 0 ? B.yPr + t : B.yPr, h = q.hloubka * s; P.c([[q.y - v * 0.96, y0], [q.y - v * 0.6, y0 + h * 0.55], [q.y - v * 0.6, y0 + h], [q.y + v * 0.6, y0 + h], [q.y + v * 0.6, y0 + h * 0.55], [q.y + v * 0.96, y0]], 'skryta'); }
    if (ven) for (const q of B.roz.celo) if (q.druh === 'bas') kos(q, -8, -1);
    for (const q of B.roz.celo) if (q.druh === 'natrubek') { P.obdelnik(0, q.y - q.vyrez / 2, B.P.Lz, q.y + q.vyrez / 2, 'obrys', '#fff'); P.c([[0, q.y - N.port.d / 2], [B.P.Lz, q.y - N.port.d / 2]], 'tenka').c([[0, q.y + N.port.d / 2], [B.P.Lz, q.y + N.port.d / 2]], 'tenka'); } else kos(q, 0, 1);
    for (const q of B.roz.zada) if (q.druh === 'natrubek') P.obdelnik(Dd - B.P.Lz, q.y - q.vyrez / 2, Dd, q.y + q.vyrez / 2, 'obrys', '#fff'); else if (q.druh === 'pasiv') kos(q, Dd, -1);
    if (B.yPr) P.L.odkaz(P.X(Dd - 4), P.Y(B.yPr), 8 * z, 0, `${B.yPr}`, false);
    P.kh(0, Dd, 0, -7 * z, null, 0); P.kv(0, H, -ven, -9 * z, null, 0); B.vy.forEach((v, i) => P.L.odkaz(P.X(Dd - 4), P.Y(v), 8 * z, 0, `${v}`, false));
    P = misto(2, [0, 0, W, H]); P.obdelnik(0, 0, W, H, 'silna'); if (b.zada !== 'na') P.obdelnik(t, t, W - t, H - t, 'tenka'); kruhy(P, B.roz.zada, W, true); P.kh(0, W, 0, -7 * z, null, 0);
    B.roz.zada.forEach((q) => P.L.odkaz(P.X(W - q.x + q.vyrez / 2), P.Y(q.y), (W - (W - q.x + q.vyrez / 2)) * P.M + 3 * z, 0, `${q.y}`, false));
    const xt = OK + pole + 4 * z, sl = sir * 0.28 - 8 * z, r = [['Údaj', 'Hodnota'], ...(B.yPr ? [['Horní uzavřená komora', `${F(B.cisty, 1)} l`], ['Dolní laděná komora', `${F(B.cistyP, 1)} l`]] : [['Čistý objem', `${F(B.cisty, 1)} l`]]), ['Vnitřní rozměry š × v × h', `${B.Wi} × ${B.Hi} × ${B.Di}`]];
    if (N.typ === 'pasivni') r.push(['Ladění', `${F(N.fb, 1)} Hz`], ['Pasivní zářič – výřez', `${N.pz.n}× ${f1(N.pz.vyrez)}`], ['Závaží na zářič', `${F(Math.max(0, S.pridat), 1)} g`]); else if (N.typ === 'reflex' || B.yPr) { r.push(['Ladění', `${F(B.P.fbSkut, 1)} Hz`]); r.push(N.port.druh === 'sterbina' ? ['Štěrbina š × v, délka v ose', `${B.Wi} × ${f1(N.port.h)}, ${B.P.Lz}`] : ['Nátrubek Ø vnitřní / vnější', `${B.P.n > 1 ? B.P.n + '× ' : ''}${f1(N.port.d)} / ${f1(N.port.d + 2 * N.port.stena)}`]); if (N.port.druh !== 'sterbina') r.push(['Délka nátrubku', `${B.P.Lz}`]); } else r.push(['Qtc', F(S.qtc, 2)]);
    r.push(['Dolní mezní kmitočet −3 dB', `${F(U.f3, 0)} Hz`], ['Reproduktor – výřez', `${f1(ts.vyrez)}`], ['Materiál', D.matNazev || B.mat.nazev], ['Tloušťka korpus / čelo / záda', `${f1(t)} / ${f1(b.tlCelo)} / ${f1(b.tlZada)}`], ['Hmotnost dřeva', `${F(B.hmotnost, 1)} kg`]);
    let yy = L.tabulka(xt, y0 + 4 * z, [{ s: sl * 0.6 }, { s: sl * 0.4, a: 'r' }], r, { v: 5.6 }); yy = L.odstavec(xt, yy + 7 * z, sl, B.yPr ? 'Čísla u středů otvorů a u příčky jsou výšky od spodku bedny. Záda jsou přišroubovaná, aby šel měnič vyndat.' : 'Čísla u středů otvorů a výztuh jsou výšky od spodku bedny.', 2.5); if (B.vy.length) L.odstavec(xt, yy + 2 * z, sl, 'Výztuhy jsou rámy s otvorem, vzduch jimi musí volně procházet.', 2.5);
    return L;
  }

  function dilyListy(D, fmt) {
    const { B } = D, out = [], naList = fmt === 'A4' ? 4 : 6, sl = naList / 2; let L = null, i = 0;
    B.dily.forEach((d, n) => {
      if (i % naList === 0) { L = V.novyList(fmt, 'Přířezy'); out.push(L); }
      const z = L.z, w = (L.W - 2 * OK) / sl, h = (L.H - 2 * OK - 32 * z) / 2, x = OK + (i % naList % sl) * w, y = OK + 12 * z + Math.floor(i % naList / sl) * h, k = d.kresba, otv = k.otvory; i++;
      L.t(x + w / 2, y + 4 * z, `${n + 1}. ${V.pre(d.nazev)} – ${d.ks} ks`, 3.2, 'c', 0, { b: true, max: w - 6 }); L.t(x + w / 2, y + 8 * z, `${f1(d.delka)} × ${f1(d.sirka)} × ${f1(d.tl)}${d.pozn ? ' · ' + V.pre(d.pozn) : ''}`, 2.5, 'c', 0, { max: w - 6 });
      const P = L.misto([x, y + 9 * z, w, h - 9 * z], [0, 0, k.w, k.h], [17 * z, 5 * z, 21 * z, 12 * z]); P.obdelnik(0, 0, k.w, k.h, 'obrys'); L.t(x + 3 * z, y + 13 * z, V.nazevM(P.M), 2.3);
      P.kh(0, k.w, 0, -7 * z, null, 0); P.kv(0, k.h, 0, -8 * z, null, 0);
      otv.forEach((q) => { if (q.r) { P.k(q.x, q.y, q.r, 'obrys').osy(q.x, q.y, q.r); } else P.obdelnik(q.x - q.w / 2, q.y - q.h / 2, q.x + q.w / 2, q.y + q.h / 2, 'obrys'); });
      const radky = [...new Set(otv.filter((q) => q.r).map((q) => q.y))].sort((p, q) => p - q);
      radky.forEach((v, j) => { const q = otv.filter((c) => c.r && c.y === v), p = q[q.length - 1]; P.kv(0, v, k.w, (5 + 5.2 * j) * z, f1(v), p.x + p.r + 3 / P.M); for (const c of q) { if (c.r * P.M > 5 * z) L.t(P.X(c.x), P.Y(c.y) + c.r * P.M * 0.55, `Ø${f1(2 * c.r)}`, 2.5, 'c', 0, { pod: true }); else L.odkaz(P.X(c.x - c.r * 0.71), P.Y(v + c.r * 0.71), -5 * z, -3 * z, `Ø${f1(2 * c.r)}`, false); } });
      const o = otv.find((q) => q.druh === 'okno'); if (o) { L.t(P.X(o.x), P.Y(o.y) + 1, `${f1(o.w)} × ${f1(o.h)}`, 2.5, 'c'); P.kh(0, (k.w - o.w) / 2, k.h / 2, -3 * z, f1((k.w - o.w) / 2), k.h / 2); }
      const s = otv.find((q) => q.druh === 'sterbina'); if (s) L.t(P.X(s.x), P.Y(s.y) + 1, `${f1(s.w)} × ${f1(s.h)}`, 2.3, 'c');
    });
    return out;
  }

  /* ---------- schéma výhybky ---------- */
  const tri = (x) => { const q = +x.toPrecision(3); return F(q, Math.min(4, (String(q).split('.')[1] || '').length)); };     // tři platné číslice jako v tabulce: 0,82 µF, ne 0,8
  const jednotka = (p) => (p.druh === 'R' ? `${tri(p.h)} Ω` : p.druh === 'L' ? `${tri(p.h * 1000)} mH` : `${tri(p.h * 1e6)} µF`);
  function vetev(L, x, y, prvky, konec, popis, z) {
    const kr = 24 * z, h = 24 * z; let px = x; L.t(x - 2, y - 11 * z, popis, 3, 'l', 0, { b: true }); L.k(x, y, 0.9, 'obrys', '#fff').k(x, y + h, 0.9, 'obrys', '#fff'); L.t(x - 3, y + 1, '+', 3.4, 'r').t(x - 3, y + h + 1, '−', 3.4, 'r');
    const civka = (cx, cy, sv) => { const b = [], r = 2 * z; for (let i = 0; i < 4; i++) for (let k = 0; k <= 8; k++) { const a = PI - PI * k / 8, u = (i - 1.5) * 2 * r + r * Math.cos(a), v = -r * Math.sin(a); b.push(sv ? [cx - v, cy + u] : [cx + u, cy + v]); } L.c(b, 'obrys'); return 8 * z; };
    const kond = (cx, cy, sv) => { for (const s of [-1, 1]) L.c(sv ? [[cx - 4 * z, cy + s * z], [cx + 4 * z, cy + s * z]] : [[cx + s * z, cy - 4 * z], [cx + s * z, cy + 4 * z]], 'silna'); return z; };
    const odpor = (cx, cy, sv) => { const a = 5 * z, b = 1.8 * z; L.c(sv ? [[cx - b, cy - a], [cx + b, cy - a], [cx + b, cy + a], [cx - b, cy + a]] : [[cx - a, cy - b], [cx + a, cy - b], [cx + a, cy + b], [cx - a, cy + b]], 'obrys', true); return a; };
    const znak = { L: civka, C: kond, R: odpor };
    for (const p of [...prvky, ...konec]) {
      if (p.kde === 'serie') { const c = px + kr / 2, q = znak[p.druh](c, y, false); L.c([[px, y], [c - q, y]], 'obrys').c([[c + q, y], [px + kr, y]], 'obrys').c([[px, y + h], [px + kr, y + h]], 'obrys'); L.t(c, y - 5.5 * z, p.jm, 2.4, 'c').t(c, y + 7.5 * z, p.txt, 2.4, 'c'); px += kr; }
      else { const kus = p.dva ? 2 : 1, cs = kus === 2 ? [y + h * 0.3, y + h * 0.72] : [y + h / 2]; let od = y; L.k(px, y, 0.7, 'obrys', '#000').k(px, y + h, 0.7, 'obrys', '#000'); cs.forEach((c, i) => { const q = znak[kus === 2 ? p.dva[i].druh : p.druh](px, c, true); L.c([[px, od], [px, c - q]], 'obrys'); od = c + q; const t = kus === 2 ? p.dva[i] : p; L.t(px + 5.5 * z, c - 0.5, t.jm, 2.4).t(px + 5.5 * z, c + 3 * z, t.txt, 2.4); }); L.c([[px, od], [px, y + h]], 'obrys').c([[px, y], [px + kr * 0.85, y]], 'obrys').c([[px, y + h], [px + kr * 0.85, y + h]], 'obrys'); px += kr * 0.85; }
    }
    // reproduktor
    const m = y + h / 2; L.c([[px, y], [px + 5 * z, y], [px + 5 * z, m - 3 * z]], 'obrys').c([[px, y + h], [px + 5 * z, y + h], [px + 5 * z, m + 3 * z]], 'obrys').c([[px + 3 * z, m - 3 * z], [px + 7 * z, m - 3 * z], [px + 7 * z, m + 3 * z], [px + 3 * z, m + 3 * z]], 'obrys', true).c([[px + 7 * z, m - 3 * z], [px + 13 * z, m - 7 * z], [px + 13 * z, m + 7 * z], [px + 7 * z, m + 3 * z]], 'obrys', true);
    return px + 14 * z;
  }
  /** Výhybka jako list: vyh = {dolni, horni, zobel, lpad, nazev, f, obratit}. */
  function schema(D, fmt = 'A4') {
    const v = D.vyh, L = V.novyList(fmt, 'Výhybka'), z = 1; let n = { L: 0, C: 0, R: 0 }; const jm = (d) => d + (++n[d]), p = (q) => Object.assign({}, q, { jm: jm(q.druh), txt: jednotka(q) }), om = (h) => jednotka({ druh: 'R', h });
    const D1 = v.dolni.map(p), k1 = v.zobel ? [{ kde: 'paralelne', dva: [{ druh: 'R', jm: jm('R'), txt: om(v.zobel.r) }, { druh: 'C', jm: jm('C'), txt: jednotka({ druh: 'C', h: v.zobel.c }) }] }] : [];
    const H1 = v.horni.map(p), k2 = v.lpad ? [{ kde: 'serie', druh: 'R', jm: jm('R'), txt: om(v.lpad.rs) }, { kde: 'paralelne', druh: 'R', jm: jm('R'), txt: om(v.lpad.rp) }] : [];
    vetev(L, 26, 44, H1, k2, 'Vysokotónový reproduktor', z); vetev(L, 26, 100, D1, k1, 'Basový reproduktor', z);
    L.odstavec(18, 144, 250, `${V.pre(v.nazev)}, ${F(v.f)} Hz. ` + V.pre(v.obratit ? 'Vysokotónový reproduktor zapojte s opačnou polaritou.' : 'Oba reproduktory zapojte se stejnou polaritou.'), 3);
    return L;
  }

  function listy(D, o = {}) {
    const fmt = o.format || 'A3', L = [sestava(D, fmt), ...dilyListy(D, fmt)]; if (D.vyh) L.push(schema(D, fmt === 'A3' ? 'A4' : fmt));
    L.forEach((l, i) => razitko(l, { projekt: o.projekt || '–', cislo: i + 1, celkem: L.length, datum: o.datum || '' })); return L;
  }
  /** Šablony 1:1: každý kulatý otvor zvlášť (křížek středu, výřez, obrys příruby), v mm, y nahoru. */
  function sablony(B) {
    const out = [], uz = new Set(), JM = { bas: 'Otvor basového reproduktoru', vyskac: 'Otvor vysokotónového reproduktoru', natrubek: 'Otvor nátrubku', svorky: 'Otvor svorkovnice', pasiv: 'Otvor pasivního zářiče' };
    for (const q of [...B.roz.celo, ...B.roz.zada, ...B.roz.pricka]) { const kl = q.druh + q.vyrez; if (uz.has(kl)) continue; uz.add(kl); const r = q.vyrez / 2, R = q.d / 2; out.push({ nazev: `${V.pre(JM[q.druh])} Ø${f1(q.vyrez)}`, prvky: [{ k: [0, 0, r], s: 'obrys' }, { k: [0, 0, R], s: 'tenka' }, { b: [[-R - 5, 0], [R + 5, 0]], s: 'osa' }, { b: [[0, -R - 5], [0, R + 5]], s: 'osa' }] }); }
    return out;
  }
  /** Díly pro DXF v mm. */
  const dilyDxf = (B) => B.dily.map((d) => ({ nazev: `${V.pre(d.nazev)} ${d.ks}x`, prvky: [{ b: [[0, 0], [d.kresba.w, 0], [d.kresba.w, d.kresba.h], [0, d.kresba.h]], z: true, s: 'obrys' }, ...d.kresba.otvory.map((q) => (q.r ? { k: [q.x, q.y, q.r], s: 'obrys' } : { b: [[q.x - q.w / 2, q.y - q.h / 2], [q.x + q.w / 2, q.y - q.h / 2], [q.x + q.w / 2, q.y + q.h / 2], [q.x - q.w / 2, q.y + q.h / 2]], z: true, s: 'obrys' }))] }));

  const API = { listy, schema, sablony, dilyDxf, jednotka, V };
  if (uzel) module.exports = API; else window.REPRO_VYKRES = API;
})();
