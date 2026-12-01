/* Knihařské přípravky – šablony 1:1 k tisku na papír a výkres (bez DOM, běží i v node).
   stranyStanic(p)    → strany A4 naležato: úvod s kontrolním čtvercem 100 mm, pak proužek k vložení do hřbetu složky
                        se značkami stanic (od hlavy), u dlouhých bloků rozdělený na pruhy s překryvem a lícovacími křížky
   stranyJaponske(p)  → úvod + šablona otvorů japonské vazby (hrana hřbetu, hlava, otvory s čísly a kótami)
   vykres(p)          → jedna strana A4 naležato s výkresem zvoleného druhu (kóty v mm, měřítko podle velikosti)
   Kreslicí prvky {t: 'l' | 'c' | 'txt'} jsou ve formátu pantograf/sablona.js – SVG a PDF kreslí PANTO_SAB.svgStrana / pdfStranky.
   Prvky nesou meta (stanice, otvor, ctverec, meritko) pro test. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.KNIH;
  const V = K.V, f = (x, d = 1) => K.fmt(x, d);
  const t = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const W = 297, HS = 210, OKRAJ = 10, PREKRYV = 20;

  function kreslic(P) {
    return {
      cara: (b, s = 0.3, z = false, d, meta) => P.push({ t: 'l', b, s, z, d, meta }),
      kruh: (cx, cy, r, s = 0.2, plny = false, meta) => P.push({ t: 'c', cx, cy, r, s, f: plny, meta }),
      text: (x, y, txt, h = 2.6, a = 'l', b = false, rot = 0) => P.push({ t: 'txt', x, y, h, txt: t(String(txt)), a, b, rot }),
    };
  }
  /** Úvodní strana: název, kontrolní čtverec 100 × 100 mm, postup a souhrn. */
  function uvod(nazev, podtitul, postup, souhrn) {
    const s = { W, H: HS, prvky: [] }, k = kreslic(s.prvky);
    k.text(OKRAJ + 2, OKRAJ + 8, nazev, 5, 'l', true);
    k.text(OKRAJ + 2, OKRAJ + 14, podtitul, 2.8);
    const qx = OKRAJ + 5, qy = OKRAJ + 22;
    k.cara([[qx, qy], [qx + 100, qy], [qx + 100, qy + 100], [qx, qy + 100]], 0.3, true, undefined, { ctverec: 100 });
    for (let i = 10; i < 100; i += 10) { k.cara([[qx + i, qy], [qx + i, qy + (i % 50 ? 3 : 6)]], 0.15); k.cara([[qx, qy + i], [qx + (i % 50 ? 3 : 6), qy + i]], 0.15); }
    k.text(qx + 50, qy + 50, 'kontrolní čtverec 100 × 100 mm', 3, 'c', true);
    k.text(qx + 50, qy + 56, 'změřte – tiskněte na 100 %, bez přizpůsobení stránce', 2.4, 'c');
    const tx = qx + 112, radky = ['Postup:'].concat(postup, [''], souhrn);
    radky.forEach((r, i) => k.text(tx, qy + 3 + i * 4.6, r, 2.6, 'l', /:$/.test(r)));
    return s;
  }
  /** Ořízne úsečku na pásmo x ∈ [a, c] (null = mimo). */
  function orezUsecku(p0, p1, a, c) {
    let [x0, y0] = p0, [x1, y1] = p1;
    if ((x0 < a && x1 < a) || (x0 > c && x1 > c)) return null;
    const y = x => y0 + (y1 - y0) * (x - x0) / ((x1 - x0) || 1e-12);
    if (x0 < a) { y0 = y(a); x0 = a; } else if (x0 > c) { y0 = y(c); x0 = c; }
    if (x1 < a) { y1 = y(a); x1 = a; } else if (x1 > c) { y1 = y(c); x1 = c; }
    return [[x0, y0], [x1, y1]];
  }
  /** Rozdělí dlouhý pruh (prvky v místních mm: x podél délky 0…L, y nahoru 0…sirka) na pruhy A4 s překryvem a lícovacími křížky.
      hlava(k, X, Y) = popis pruhu. Vrací strany. */
  function pruhy(strany, L, sirka, prvky, titulek) {
    const U = W - 2 * OKRAJ - 4, hS = sirka + 26;
    const kusy = [];
    if (L <= U) kusy.push([0, L]);
    else { let a = 0; for (;;) { const b = Math.min(a + U, L); kusy.push([a, b]); if (b >= L - 1e-9) break; a = b - PREKRYV; } }
    let s = null, k = null, y = 0;
    kusy.forEach(([a, b], i) => {
      if (!s || y + hS > HS - OKRAJ - 10) { s = { W, H: HS, prvky: [] }; strany.push(s); k = kreslic(s.prvky); y = OKRAJ + 6; }
      const mx = OKRAJ + 2, y0 = y + 10, X = x => mx + (x - a), Y = yy => y0 + sirka - yy;
      k.text(mx, y + 4, `${titulek}${kusy.length > 1 ? ` · pruh ${i + 1}/${kusy.length}` : ''} · 1:1`, 2.8, 'l', true);
      for (const e of prvky) {
        if (e.t === 'l') {
          for (let j = 1; j < e.b.length + (e.z ? 1 : 0); j++) {
            const u = orezUsecku(e.b[j - 1], e.b[j % e.b.length], a, b);
            if (u) s.prvky.push({ t: 'l', b: u.map(([px, py]) => [X(px), Y(py)]), s: e.s, d: e.d, meta: e.meta });
          }
        } else if (e.t === 'c') { if (e.cx >= a - 1e-9 && e.cx <= b + 1e-9) s.prvky.push(Object.assign({}, e, { cx: X(e.cx), cy: Y(e.cy), meta: e.meta && Object.assign({ pruh: i + 1 }, e.meta) })); }
        else if (e.x >= a - 1e-9 && e.x <= b + 1e-9) s.prvky.push(Object.assign({}, e, { x: X(e.x), y: Y(e.y) }));
      }
      const spoj = (J, cislo, text) => {
        k.cara([[X(J), Y(sirka) - 4], [X(J), Y(0) + 4]], 0.3, false, 'c', { spoj: cislo, J });
        for (const yy of [Y(sirka * 0.2), Y(sirka * 0.8)]) { k.cara([[X(J) - 2, yy], [X(J) + 2, yy]], 0.2); k.kruh(X(J), yy, 1.2, 0.2, false, { lic: cislo, J }); }
        k.text(X(J) + (J === a + PREKRYV / 2 ? 1.5 : -1.5), Y(0) + 7, text, 2.0, J === a + PREKRYV / 2 ? 'l' : 'r');
      };
      if (i > 0) spoj(a + PREKRYV / 2, i, `ustřihnout zde, přiložit na pruh ${i}`);
      if (i < kusy.length - 1) spoj(b - PREKRYV / 2, i + 1, `sem přiložit pruh ${i + 2}`);
      y += hS;
    });
    return kusy.length;
  }
  /** Záhlaví a kontrolní úsečka 50 mm na každé straně. */
  function zapati(strany, nazev) {
    strany.forEach((st, i) => {
      const k = kreslic(st.prvky);
      k.text(W - OKRAJ, OKRAJ - 3, `${nazev} · strana ${i + 1}/${strany.length}`, 2.2, 'r');
      const ky = HS - OKRAJ + 2;
      k.cara([[OKRAJ, ky], [OKRAJ + 50, ky]], 0.3, false, undefined, { meritko: 50 }); k.cara([[OKRAJ, ky - 1.5], [OKRAJ, ky + 1.5]], 0.3); k.cara([[OKRAJ + 50, ky - 1.5], [OKRAJ + 50, ky + 1.5]], 0.3);
      k.text(OKRAJ + 52, ky + 0.8, '50 mm', 2.2);
    });
    return strany;
  }

  /* ---------------- šablona stanic ---------------- */
  function stranyStanic(p) {
    const o = K.odvozene(p), H = o.H, st = o.stanice, vaz = V.VAZBY[p.blok.vazba].nazev, sirka = 30, osa = sirka / 2;
    const strany = [uvod(`${p.nazev || 'Knihařské přípravky'} – šablona stanic 1:1`,
      `${vaz} · blok ${f(o.rz.s, 0)} × ${f(H, 0)} mm · ${st.x.length} stanic · ${o.hrbet.slozek} složek`,
      ['1. Změřte čtverec. Liší-li se o víc než 0,5 mm, upravte tisk.',
        '2. Vystřihněte proužek; dlouhý slepte podle křížků.',
        '3. Přeložte ho podél čerchované osy (lomem ven).',
        '4. Vložte do lomu složky, HLAVA k horní hraně bloku.',
        '5. Složku s proužkem položte do kolébky a šídlem',
        '   propíchněte tečky – vždy kolmo do lomu.',
        '6. Stejný proužek použijte pro všechny složky.'],
      ['Stanice (mm od hlavy):'].concat(st.x.map((x, i) => `${i + 1}. ${f(x, 1)} mm${st.typ[i] === 'kettle' ? ' – kettle' : st.typ[i] === 'pasek' ? ' – u pásky' : ''}`).slice(0, 18)))];
    const P = [], k = kreslic(P);
    k.cara([[0, 0], [H, 0], [H, sirka], [0, sirka]], 0.35, true);
    k.cara([[0, osa], [H, osa]], 0.2, false, 'o');
    k.text(1.5, sirka - 3, 'HLAVA', 2.4, 'l', true); k.text(H - 1.5, sirka - 3, 'PATA', 2.4, 'r', true);
    for (const pk of st.pasky) k.cara([[pk.od, 2], [pk.do, 2], [pk.do, sirka - 2], [pk.od, sirka - 2]], 0.15, true, 'c');
    st.x.forEach((x, i) => {
      k.cara([[x, osa - 5], [x, osa + 5]], 0.15); k.cara([[x - 2, osa], [x + 2, osa]], 0.12);
      k.kruh(x, osa, 0.75, 0.2, true, { stanice: i + 1, x });
      k.text(x, osa + 7.5, String(i + 1), 2.6, 'c', true);
      k.text(x, osa - 9, f(x, 1), 2.1, 'c');
    });
    pruhy(strany, H, sirka, P, `Šablona stanic · ${vaz}`);
    return zapati(strany, `${p.nazev || 'Knihařské přípravky'} – šablona stanic 1:1`);
  }

  /* ---------------- japonská šablona ---------------- */
  function stranyJaponske(p) {
    const o = K.odvozene(p), H = o.H, j = p.japonska, ot = o.japonska.otvory, B = Math.max(o.japonska.B, 30);
    const strany = [uvod(`${p.nazev || 'Japonská vazba'} – šablona otvorů 1:1`,
      `${V.VZORY[j.vzor].nazev} · blok ${f(o.rz.s, 0)} × ${f(H, 0)} mm · ${ot.length} otvorů · hřbet ${f(o.hrbet.blok, 1)} mm`,
      ['1. Změřte čtverec. Liší-li se o víc než 0,5 mm, upravte tisk.',
        '2. Šablonu vystřihněte; dlouhou slepte podle křížků.',
        '3. Hranu HŘBET přiložte ke hřbetu bloku, HLAVA k hlavě.',
        '4. Blok i s deskami sevřete svěrkami mezi prkénka.',
        '5. Otvory propíchněte šídlem nebo vyvrtejte kolmo',
        `   vrtákem Ø ${f(j.otvor, 1)} mm.`,
        '6. Šijte podle čísel otvorů (vzor v nápovědě stránky).'],
      ['Otvory (x od hlavy / y od hřbetu):'].concat(ot.map((q, i) => `${i + 1}. ${f(q.x, 1)} / ${f(q.y, 1)} mm${q.typ === 'roh' ? ' – roh' : q.typ === 'druha' ? ' – 2. řada' : ''}`).slice(0, 18)))];
    const P = [], k = kreslic(P);
    // y = vzdálenost od hřbetu; na papíře hřbet dole (y = 0)
    k.cara([[0, 0], [H, 0], [H, B], [0, B]], 0.3, true);
    k.cara([[0, 0], [H, 0]], 0.7, false, undefined, { hrbet: true });
    k.text(H / 2, -3.2, 'HŘBET – přiložit ke hřbetu bloku', 2.4, 'c', true);
    k.text(1.5, B - 3, 'HLAVA', 2.4, 'l', true); k.text(H - 1.5, B - 3, 'PATA', 2.4, 'r', true);
    for (const yy of [...new Set(ot.map(q => q.y))]) k.cara([[0, yy], [H, yy]], 0.12, false, 'c');
    ot.forEach((q, i) => {
      const r = j.otvor / 2;
      k.kruh(q.x, q.y, r, 0.25, false, { otvor: i + 1, x: q.x, y: q.y, d: j.otvor });
      k.cara([[q.x - r - 1.5, q.y], [q.x + r + 1.5, q.y]], 0.12); k.cara([[q.x, q.y - r - 1.5], [q.x, q.y + r + 1.5]], 0.12);
      k.kruh(q.x, q.y, 0.3, 0.1, true);
      k.text(q.x + r + 0.8, q.y + r + 2.2, String(i + 1), 2.6, 'l', true);
      k.text(q.x, Math.min(B - 1.5, q.y + r + 7.5), f(q.x, 1), 2.0, 'c');
    });
    pruhy(strany, H, B, P, `Šablona japonské vazby · ${V.VZORY[j.vzor].nazev}`);
    return zapati(strany, `${p.nazev || 'Japonská vazba'} – šablona otvorů 1:1`);
  }

  /* ---------------- výkres ---------------- */
  const MER = [2, 1.5, 1, 0.75, 0.5, 0.4, 0.3, 0.25, 0.2, 0.15, 0.1];
  const nazevM = m => (m >= 1 ? `${f(m, 2)} : 1` : `1 : ${f(1 / m, 2)}`);
  /** Kóta mezi body (x0, y0) a (x1, y1) papíru, odsazená o od (kolmo), s textem. */
  function kota(k, x0, y0, x1, y1, od, text, meta) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    const a = [x0 + nx * od, y0 + ny * od], b = [x1 + nx * od, y1 + ny * od];
    k.cara([[x0 + nx * Math.sign(od) * 1, y0 + ny * Math.sign(od) * 1], [a[0] + nx * Math.sign(od) * 1.5, a[1] + ny * Math.sign(od) * 1.5]], 0.12);
    k.cara([[x1 + nx * Math.sign(od) * 1, y1 + ny * Math.sign(od) * 1], [b[0] + nx * Math.sign(od) * 1.5, b[1] + ny * Math.sign(od) * 1.5]], 0.12);
    k.cara([a, b], 0.15, false, undefined, meta);
    const s = 1.6, ux = dx / l, uy = dy / l;
    for (const [P, z] of [[a, 1], [b, -1]]) k.cara([[P[0] + z * s * ux + nx * 0.6, P[1] + z * s * uy + ny * 0.6], P, [P[0] + z * s * ux - nx * 0.6, P[1] + z * s * uy - ny * 0.6]], 0.15);
    const uh = Math.atan2(-dy, dx) * 180 / Math.PI, rot = Math.abs(uh) > 90 ? uh + 180 : uh;
    k.text((a[0] + b[0]) / 2 + nx * Math.sign(od) * 1.2, (a[1] + b[1]) / 2 + ny * Math.sign(od) * 1.2 + (Math.abs(rot) < 1 ? -0.4 : 0), text, 2.4, 'c', false, Math.abs(rot) < 1 ? 0 : rot);
  }
  function ramecek(k, nazev, podtitul, m) {
    k.cara([[8, 8], [289, 8], [289, 202], [8, 202]], 0.35, true);
    k.cara([[172, 184], [289, 184], [289, 202], [172, 202]], 0.35, true); k.cara([[172, 190], [289, 190]], 0.2);
    k.text(174, 188.3, nazev.slice(0, 44), 2.9, 'l', true);
    k.text(174, 194.3, podtitul.slice(0, 64), 2.1);
    k.text(174, 198.6, `měřítko ${nazevM(m)} · rozměry v mm · ${new Date().getFullYear()}`, 2.0);
  }
  /** Výkres zvoleného druhu – strana A4 naležato. */
  function vykres(p) {
    const o = K.odvozene(p), s = { W, H: HS, prvky: [] }, k = kreslic(s.prvky), H = o.H;
    const nazev = p.nazev || 'Knihařské přípravky';
    let m = 1;
    const vyber = (sx, sy, mx = 255, my = 150) => MER.find(q => sx * q <= mx && sy * q <= my) || MER[MER.length - 1];
    if (p.druh === 'kolebka') {
      const g = o.kolebka, kb = p.kolebka;
      m = vyber(g.B + 40, g.Hc + 30, 120, 120);
      const ox = 75, oy = 40 + 14 + g.Hc * m, X = y => ox + y * m, Y = z => oy - z * m;
      const prof = [[-g.B / 2, 0], [g.B / 2, 0], [g.B / 2, g.Hc], [g.w / 2, g.Hc], [g.s / 2, g.zV], [g.s / 2, g.zV - kb.strbinaH], [-g.s / 2, g.zV - kb.strbinaH], [-g.s / 2, g.zV], [-g.w / 2, g.Hc], [-g.B / 2, g.Hc]];
      k.text(ox, 26, 'Průřez kolébky (pohled od hlavy)', 3, 'c', true);
      k.cara(prof.map(([y, z]) => [X(y), Y(z)]), 0.45, true, undefined, { profil: true });
      if (g.odlehceni) for (const z0 of [1, -1]) k.cara([[g.ya, 0], [g.yb, 0], [g.yb, g.strop(g.yb)], [g.ya, g.strop(g.ya)]].map(([y, z]) => [X(z0 * y), Y(z)]), 0.15, true, 'c');
      kota(k, X(-g.B / 2), Y(0), X(g.B / 2), Y(0), 8, f(g.B, 1));
      kota(k, X(g.B / 2), Y(0), X(g.B / 2), Y(g.Hc), 8, f(g.Hc, 1));
      kota(k, X(-g.w / 2), Y(g.Hc), X(g.w / 2), Y(g.Hc), -7, `${f(g.w, 1)} (V)`);
      k.text(X(0), Y(g.zV + kb.hloubka * 0.45), `${f(kb.uhel, 0)}°`, 3.2, 'c', true);
      k.text(X(0) + 4, Y(g.zV - kb.strbinaH / 2), `štěrbina ${f(g.s, 1)} × ${f(kb.strbinaH, 1)}`, 2.2, 'l');
      // šablona stanic (průřez)
      const sx = 200, Xs = y => sx + y * 2, Ys = z => 54 + g.hr * 2 - z * 2;
      k.text(sx, 26, 'Průřez šablony stanic (2 : 1, v tiskové poloze)', 3, 'c', true);
      k.cara([[-g.wb / 2, 0], [g.wb / 2, 0], [g.ap / 2, g.hr], [-g.ap / 2, g.hr]].map(([y, z]) => [Xs(y), Ys(z)]), 0.4, true);
      kota(k, Xs(-g.wb / 2), Ys(0), Xs(g.wb / 2), Ys(0), 7, f(g.wb, 1));
      kota(k, Xs(g.wb / 2), Ys(0), Xs(g.wb / 2), Ys(g.hr), 6, f(g.hr, 1));
      k.text(sx, Ys(0) + 16, `otvory Ø ${f(g.dira, 2)} · ${o.stanice.x.length} stanic · úhel ${f(kb.uhel, 0)}°`, 2.4, 'c');
      // stanice podél hřbetu
      const ms = Math.min(1, 255 / H), y0 = 170, x0 = 20;
      k.text(x0, y0 - 14, `Stanice od hlavy (${nazevM(ms)}) – ${V.VAZBY[p.blok.vazba].nazev}`, 2.8, 'l', true);
      k.cara([[x0, y0], [x0 + H * ms, y0]], 0.35);
      k.cara([[x0, y0 - 3], [x0, y0 + 3]], 0.3); k.cara([[x0 + H * ms, y0 - 3], [x0 + H * ms, y0 + 3]], 0.3);
      o.stanice.x.forEach((x, i) => { k.kruh(x0 + x * ms, y0, 0.8, 0.2, true, { stanice: i + 1, x }); k.text(x0 + x * ms, y0 - 2.5, String(i + 1), 2.2, 'c', true); k.text(x0 + x * ms + 0.8, y0 + 3, f(x, 1), 1.9, 'l', false, -90); });
      ramecek(k, nazev, `Děrovací kolébka ${f(kb.uhel, 0)}°, délka ${f(g.L, 0)} mm`, m);
    } else if (p.druh === 'japonska') {
      const g = o.japonska, j = p.japonska;
      m = vyber(H + 20, g.B + 20, 255, 140);
      const ox = 20, oy = 40, X = x => ox + x * m, Y = y => oy + y * m;
      k.text(148, 22, 'Šablona japonské vazby – pohled shora (hřbet nahoře)', 3, 'c', true);
      k.cara([[0, 0], [H, 0], [H, g.B], [0, g.B]].map(([x, y]) => [X(x), Y(y)]), 0.4, true);
      k.cara([[X(0), Y(0)], [X(H), Y(0)]], 0.8);
      k.text(X(H / 2), Y(0) - 2, 'hrana hřbetu', 2.2, 'c');
      g.otvory.forEach((q, i) => {
        k.kruh(X(q.x), Y(q.y), Math.max(0.6, j.otvor / 2 * m), 0.25, false, { otvor: i + 1, x: q.x, y: q.y });
        k.text(X(q.x) + 1.2, Y(q.y) - 1.2, String(i + 1), 2.2, 'l', true);
        k.cara([[X(q.x), Y(q.y) + 1.2], [X(q.x), Y(g.B) + 4]], 0.1);
        k.text(X(q.x) + 0.8, Y(g.B) + 5, f(q.x, 1), 2.0, 'l', false, -90);
      });
      for (const yy of [...new Set(g.otvory.map(q => q.y))]) kota(k, X(H), Y(0), X(H), Y(yy), -6 - yy * m * 0.2, f(yy, 1));
      kota(k, X(0), Y(0), X(H), Y(0), 10, f(H, 0));
      ramecek(k, nazev, `${V.VZORY[j.vzor].nazev}, ${g.otvory.length} otvorů Ø ${f(j.otvor, 1)}`, m);
    } else if (p.druh === 'lis') {
      const g = o.lis, l = p.lis;
      m = vyber(2 * g.Xp + 40, 2 * g.Yp + 30, 200, 150);
      const ox = 110, oy = 105, X = x => ox + x * m, Y = y => oy - y * m;
      k.text(110, 20, 'Deska lisu – pohled shora (stejná pro výrobu z překližky)', 3, 'c', true);
      k.cara([[-g.Xp, -g.Yp], [g.Xp, -g.Yp], [g.Xp, g.Yp], [-g.Xp, g.Yp]].map(([x, y]) => [X(x), Y(y)]), 0.4, true);
      const bs = o.rz.s / 2, bv = o.rz.v / 2;
      k.cara([[-bs, -bv], [bs, -bv], [bs, bv], [-bs, bv]].map(([x, y]) => [X(x), Y(y)]), 0.15, true, 'c');
      k.text(X(0), Y(0), `blok ${f(o.rz.s, 0)} × ${f(o.rz.v, 0)}`, 2.4, 'c');
      for (const [x, y] of g.tyce) { k.kruh(X(x), Y(y), g.dira / 2 * m, 0.3, false, { tyc: true, x, y }); k.cara([[X(x) - 3, Y(y)], [X(x) + 3, Y(y)]], 0.1); k.cara([[X(x), Y(y) - 3], [X(x), Y(y) + 3]], 0.1); }
      kota(k, X(-g.Xp), Y(-g.Yp), X(g.Xp), Y(-g.Yp), 8, f(2 * g.Xp, 1));
      kota(k, X(g.Xp), Y(-g.Yp), X(g.Xp), Y(g.Yp), 8, f(2 * g.Yp, 1));
      const t0 = g.tyce[0], t1 = g.tyce[1];
      kota(k, X(t0[0]), Y(t0[1]), X(t1[0]), Y(t1[1]), 6, f(Math.hypot(t1[0] - t0[0], t1[1] - t0[1]), 1));
      if (g.tyce.length === 4) kota(k, X(g.tyce[1][0]), Y(g.tyce[1][1]), X(g.tyce[2][0]), Y(g.tyce[2][1]), 6, f(2 * g.ry, 1));
      const ri = [['Šroubení', SROUB(g, l)], ['Otvor tyče', `Ø ${f(g.dira, 1)}`], ['Deska', `${f(l.tl, 1)} mm + žebra ${f(l.zebro, 0)} mm, rastr ${f(l.rastr, 0)}`],
        ['Přítlak', `${f(g.pritlak.F, 0)} N (≈ ${f(g.pritlak.kg, 0)} kg) při ${f(l.moment, 1)} N·m`], ['Tlak na blok', `${f(g.pritlak.tlak * 1000, 0)} kPa`],
        ['Průhyb desky', `≈ ${f(g.pruhyb, 2)} mm (orientačně)`]];
      ri.forEach(([a, b], i) => { k.text(212, 40 + i * 5, a, 2.3); k.text(287, 40 + i * 5, b, 2.3, 'r', true); });
      ramecek(k, nazev, `Knižní lis ${p.blok.format}, ${l.tyci} × ${l.sroub === 'tisteny' ? 'tištěný šroub' : l.sroub}`, m);
    } else if (p.druh === 'bigovani') {
      const g = o.bigovani, b = p.bigovani;
      m = vyber(g.B + 20, b.tl + b.doraz + 10, 255, 60);
      const ox = 20, oy = 120, X = y => ox + y * m, Y = z => oy - z * m * 3;
      k.text(148, 22, 'Průřez vodítka (výška 3× zvětšená) – drážky od dorazu', 3, 'c', true);
      const pr = [[-4, 0], [g.B, 0], [g.B, b.tl]];
      for (const y of g.drazky.slice().reverse()) pr.push([y + b.drazka / 2, b.tl], [y + b.drazka / 2, b.tl - b.hloubka], [y - b.drazka / 2, b.tl - b.hloubka], [y - b.drazka / 2, b.tl]);
      pr.push([0, b.tl], [0, b.tl + b.doraz], [-4, b.tl + b.doraz]);
      k.cara(pr.map(([y, z]) => [X(y), Y(z)]), 0.35, true);
      g.drazky.forEach((y, i) => { kota(k, X(0), Y(b.tl + b.doraz), X(y), Y(b.tl + b.doraz), -6 - 5 * i, f(y, 1), { drazka: i + 1, y }); });
      k.text(X(g.drazky[0]), Y(0) + 8, `drážky ${f(b.drazka, 2)} × ${f(b.hloubka, 1)} mm, hřbet ${f(g.hrbet, 2)} mm`, 2.4, 'l');
      ramecek(k, nazev, `Bigovací vodítko ${f(b.delka, 0)} × ${f(g.B, 0)} mm`, m);
    } else {
      // ostatní: tabulka hlavních rozměrů
      k.text(148, 30, K.NAZVY.druh[p.druh], 4, 'c', true);
      const ri = [];
      if (p.druh === 'uhelnik') { const u = p.uhelnik; ri.push(['Ramena', `${f(u.a, 0)} × ${f(u.b, 0)} mm`], ['Výška stěn', `${f(u.vyska, 1)} mm nad základnou`], ['Stěna / základna', `${f(u.stena, 1)} / ${f(u.deska, 1)} mm`], ['Vybrání v rohu', `R ${f(u.vybrani, 1)}`]); }
      if (p.druh === 'rohy') for (const q of o.rohy.kusy) ri.push([`Šablona R ${f(q.R, 1)}`, `${f(q.s, 0)} × ${f(q.s, 0)} mm, lem ${f(p.rohy.hloubka, 1)} mm`]);
      if (p.druh === 'kost') { const c = p.kost; ri.push(['Délka × šířka', `${f(c.delka, 0)} × ${f(c.sirka, 0)} mm`], ['Tloušťka / hrana', `${f(c.tl, 1)} / ${f(c.hrana, 1)} mm`], ['Sražení', `${f(c.sraz, 1)} mm (${f(Math.atan((c.tl - c.hrana) / c.sraz) * 180 / Math.PI, 0)}°)`], ['Konce', K.NAZVY.tvarKosti[c.tvar]]); }
      if (p.druh === 'kalibrace') { const g = o.kalibrace; g.otvory.forEach((d, i) => ri.push([`Otvor ${i + 1}`, `Ø ${f(d, 2)} mm`])); g.drazky.forEach((d, i) => ri.push([`Drážka ${i + 1}`, `${f(d, 2)} mm`])); }
      ri.forEach(([a, b], i) => { k.text(80, 50 + i * 6, a, 3); k.text(220, 50 + i * 6, b, 3, 'r', true); });
      ramecek(k, nazev, K.NAZVY.druh[p.druh], 1);
    }
    return s;
  }
  function SROUB(g, l) { return l.sroub === 'tisteny' ? `tištěný Ø ${f(g.d, 0)} × ${f(l.zavitP, 1)}` : `závitová tyč ${l.sroub}`; }

  const API = { stranyStanic, stranyJaponske, vykres, pruhy, uvod, kota, PREKRYV, W, H: HS };
  if (uzel) module.exports = API; else window.KNIH_SAB = API;
})();
