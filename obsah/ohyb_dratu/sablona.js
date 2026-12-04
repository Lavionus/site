/* Ohýbání drátu – výkresy bez DOM (běží i v node): tabulka ohybů (jako program CNC ohýbačky), šablona 1:1 do PDF
   (drát se ohýbá přímo na výtisku: osa drátu, kolíky, čísla a úhly ohybů v pořadí, směr přeohnutí, kontrolní čtverec 100 mm,
   velký tvar rozdělený na listy s překryvem a lícovacími křížky), obrys pro laser / CNC (SVG, DXF – vrstvy REZ, GRAV, POPIS).
   Kreslicí prvky stran {t:'l'|'c'|'txt'} a jejich převod do SVG / PDF bere z pantograf/sablona.js (svgStrana, pdfStranky). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.OHYB;
  const T = uzel ? require('./tvar.js') : window.OHYB_TVAR;
  const PS = uzel ? require('../pantograf/sablona.js') : window.PANTO_SAB;
  const f = (x, d = 1) => K.fmt(x, d);
  const tt = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const FORMAT = { A4: [210, 297], A3: [297, 420] };
  const OKRAJ = 10, PREKRYV = 12;

  /** Tabulka ohybů v pořadí ohýbání: značka na drátu od začátku, rovný úsek, úhel, úhel ohýbání (přeohnutí), poloměry, kolík. */
  function tabulka(p, o) {
    o = o || K.odvozene(p);
    const g = o.g, kn = p.drat.k, d = o.d;
    // poloha začátku každého ohybu po neutrální vrstvě od začátku drátu
    const zac = [];
    let s = 0;
    for (const sg of g.segs) {
      if (sg.typ === 'l') s += sg.L;
      else { zac[sg.ohyb] = s; const ob = g.ohyby[sg.ohyb]; s += ob.delka; }
    }
    const rovne = g.ohyby.map(ob => o.tv.useky[ob.i].L);
    const kroky = o.poradi ? o.poradi.kroky : g.ohyby.map((_, j) => ({ ohyb: j, kolik: -1, vadi: [] }));
    const radky = kroky.map((st, n) => {
      const ob = o.ohyby[st.ohyb];
      return { n: n + 1, ohyb: st.ohyb + 1, znacka: zac[st.ohyb], rovne: rovne[st.ohyb], uhel: ob.uhel, uhelOhybu: ob.uhelOhybu, prehnuti: ob.uhelOhybu - ob.uhel,
        r: ob.r, R: ob.R, Rn: ob.r + kn * d, Rpo: ob.Rpo, oblouk: ob.delka, kolik: st.kolik, x: ob.c[0], y: ob.c[1], vadi: st.vadi, K: ob.K };
    });
    const konec = o.tv.useky.length ? o.tv.useky[o.tv.useky.length - 1].L : 0;
    return { radky, konec, delka: o.delka, prirez: o.prirez, smer: o.poradi ? o.poradi.smer : 'zacatek' };
  }
  /** CSV tabulky ohybů (středník, desetinná čárka – pro český Excel). */
  function csv(p, o) {
    const t = tabulka(p, o);
    const h = ['Krok', 'Ohyb', 'Značka od začátku (mm)', 'Rovný úsek před (mm)', 'Úhel (°)', 'Ohýbat na (°)', 'Vnitřní r (mm)', 'Oblouk (mm)', 'Kolík x', 'Kolík y'];
    const r = t.radky.map(x => [x.n, x.ohyb, f(x.znacka, 2), f(x.rovne, 2), f(x.uhel, 1), f(x.uhelOhybu, 1), f(x.r, 2), f(x.oblouk, 2), f(x.x, 2), f(x.y, 2)]);
    r.push(['', 'konec', '', f(t.konec, 2)], ['', 'rozvinutá délka', f(t.delka, 2)], ['', 'přířez', f(t.prirez, 2)]);
    return [h].concat(r).map(a => a.join(';')).join('\r\n') + '\r\n';
  }

  /* ---------------- kreslení ---------------- */
  function kreslic(P) {
    return {
      cara: (b, s = 0.3, z = false, d, meta) => P.push({ t: 'l', b, s, z, d, meta }),
      kruh: (cx, cy, r, s = 0.2, plny = false, meta) => P.push({ t: 'c', cx, cy, r, s, f: plny, meta }),
      text: (x, y, txt, h = 2.6, a = 'l', b = false, rot = 0, meta) => P.push({ t: 'txt', x, y, h, txt: tt(String(txt)), a, b, rot, meta }),
    };
  }
  /** Ořízne lomenou čáru (otevřenou) na obdélník [x0, x1] × [y0, y1] → seznam kusů. */
  function orezObd(B, x0, x1, y0, y1) {
    const out = []; let akt = null;
    const uvnitr = q => q[0] >= x0 - 1e-9 && q[0] <= x1 + 1e-9 && q[1] >= y0 - 1e-9 && q[1] <= y1 + 1e-9;
    for (let i = 1; i < B.length; i++) {
      let a = B[i - 1], b = B[i], t0 = 0, t1 = 1;
      const dx = b[0] - a[0], dy = b[1] - a[1];
      let ok = true;
      for (const [pp, q] of [[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]]) {
        if (Math.abs(pp) < 1e-12) { if (q < 0) { ok = false; break; } continue; }
        const r = q / pp;
        if (pp < 0) { if (r > t1) { ok = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { ok = false; break; } if (r < t1) t1 = r; }
      }
      if (!ok) { akt = null; continue; }
      const A = [a[0] + dx * t0, a[1] + dy * t0], Bb = [a[0] + dx * t1, a[1] + dy * t1];
      if (!akt || t0 > 1e-9 || !uvnitr(a)) { akt = [A]; out.push(akt); }
      akt.push(Bb);
      if (t1 < 1 - 1e-9) akt = null;
    }
    return out.filter(k => k.length > 1);
  }
  /** Prvky tvaru v souřadnicích tvaru (mm, y nahoru): osa drátu, okraje drátu, kolíky, čísla a úhly, přeohnutí, start. */
  function prvkyTvaru(p, o) {
    const P = [], k = kreslic(P), g = o.g, d = o.d, tab = tabulka(p, o);
    const B = o.B.map(b => [b[0], b[1]]);
    k.cara(B, Math.min(0.6, d * 0.35), false, undefined, { drat: true });
    // okraje drátu (tenké) – kde drát leží
    const okraj = s => { const out = []; for (let i = 0; i < B.length; i++) { const a = B[Math.max(0, i - 1)], c = B[Math.min(B.length - 1, i + 1)], dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy) || 1; out.push([B[i][0] - dy / L * s * d / 2, B[i][1] + dx / L * s * d / 2]); } return out; };
    if (d >= 0.8) { k.cara(okraj(1), 0.1); k.cara(okraj(-1), 0.1); }
    const druh = p.druh;
    o.koliky.forEach((q, i) => {
      const r = druh === 'deska' && p.deska.kolik === 'otvory' ? Math.max(q.r, 0.3) : Math.max(q.r, 0.3);
      k.kruh(q.x, q.y, r, 0.25, false, { kolik: i, x: q.x, y: q.y, r: q.r });
      const c = Math.max(r + 2, 3);
      k.cara([[q.x - c, q.y], [q.x + c, q.y]], 0.1); k.cara([[q.x, q.y - c], [q.x, q.y + c]], 0.1);
      k.kruh(q.x, q.y, 0.35, 0.1, true);
    });
    // čísla a úhly ohybů (v pořadí), směr přeohnutí
    for (const rw of tab.radky) {
      const ob = g.ohyby[rw.ohyb - 1], mid = (ob.phi0 + ob.phi1) / 2;
      const ven = [Math.cos(mid), Math.sin(mid)], R = ob.R + d / 2 + 2.5;
      const x = ob.c[0] + ven[0] * (R + 2), y = ob.c[1] + ven[1] * (R + 2);
      k.text(x, y, `${rw.n}`, 3.4, 'c', true, 0, { ohyb: rw.ohyb, n: rw.n });
      k.text(x, y - 3.6, `${f(rw.uhel, 0)}°${Math.abs(rw.prehnuti) >= 0.5 ? ` → ${f(rw.uhelOhybu, 0)}°` : ''}`, 2.2, 'c');
      // přeohnutí: čárkovaná čára ve směru, kam drát dohnout (od konce oblouku)
      if (Math.abs(rw.prehnuti) >= 1 && Math.abs(rw.uhelOhybu) < 400) {
        const a = ob.phi0 + ob.s * T.rad(Math.abs(rw.uhelOhybu)), e = [ob.c[0] + ob.R * Math.cos(a), ob.c[1] + ob.R * Math.sin(a)];
        const sm = a + ob.s * Math.PI / 2, L = Math.min(25, Math.max(8, ob.R * 2));
        k.cara([e, [e[0] + L * Math.cos(sm), e[1] + L * Math.sin(sm)]], 0.2, false, 'c', { prehnuti: rw.ohyb });
      }
    }
    // start a konec
    const z = g.zacatek, fz = g.smerZacatek;
    k.cara([[z[0] - 7 * Math.cos(fz), z[1] - 7 * Math.sin(fz)], z], 0.35);
    k.cara([[z[0] - 2.2 * Math.cos(fz) - 1.4 * Math.sin(fz), z[1] - 2.2 * Math.sin(fz) + 1.4 * Math.cos(fz)], z, [z[0] - 2.2 * Math.cos(fz) + 1.4 * Math.sin(fz), z[1] - 2.2 * Math.sin(fz) - 1.4 * Math.cos(fz)]], 0.35);
    k.text(z[0] - 8 * Math.cos(fz), z[1] - 8 * Math.sin(fz) - 1, 'START', 2.4, 'c', true);
    const kk = g.konec;
    k.kruh(kk[0], kk[1], 0.8, 0.2, false);
    return { prvky: P, obal: obalPrvku(P) };
  }
  /** Základna páky 1:1 (y nahoru): obrys, trn, ohýbací kolík v klidu, lůžko, dorazové otvory s úhly, osa drátu. */
  function prvkyPaky(p, o) {
    const P = [], k = kreslic(P), g = o.paka, d = o.d, R = g.obdelnik;
    k.cara(K.zaoblenyObdelnik(R[0], R[1], R[2], R[3], 5), 0.35, true, undefined, { obrys: 'zakladna' });
    k.kruh(0, 0, p.paka.r, 0.3, false, { trn: p.paka.r });
    k.cara([[-p.paka.r - 3, 0], [p.paka.r + 3, 0]], 0.1); k.cara([[0, -p.paka.r - 3], [0, p.paka.r + 3]], 0.1);
    k.kruh(0, -g.a, p.paka.kolikR, 0.15, false);
    k.cara([[g.x0 + 4, g.yw], [0, g.yw]], Math.min(0.6, d * 0.35), false, undefined, { drat: true });
    k.text(g.x0 + 6, g.yw - d / 2 - 2.5, 'drát', 2.2);
    for (const q of g.dorazy) {
      if (q.kolize || q.mimo) continue;
      k.kruh(q.x, q.y, p.paka.dorazD / 2, 0.25, false, { doraz: q.cil, x: q.x, y: q.y });
      k.kruh(q.x, q.y, 0.35, 0.1, true);
      const a = T.rad(q.fi), rt = g.rho + g.rs + 4;
      k.text(Math.cos(a) * rt, Math.sin(a) * rt - 1, `${f(q.cil, 1)}°`, 2.4, 'c', true);
    }
    for (let x = -5; x > g.x0 + 4; x -= 5) k.cara([[x, g.yw - d / 2 - 1], [x, g.yw - d / 2 - (x % 10 ? 2.5 : 4)]], 0.12);
    return { prvky: P, obal: obalPrvku(P) };
  }
  function obalPrvku(P) {
    const o = [Infinity, Infinity, -Infinity, -Infinity];
    const bod = (x, y) => { o[0] = Math.min(o[0], x); o[1] = Math.min(o[1], y); o[2] = Math.max(o[2], x); o[3] = Math.max(o[3], y); };
    for (const e of P) {
      if (e.t === 'l') for (const [x, y] of e.b) bod(x, y);
      else if (e.t === 'c') { bod(e.cx - e.r, e.cy - e.r); bod(e.cx + e.r, e.cy + e.r); }
      else bod(e.x, e.y);
    }
    return o;
  }

  /** Strany: 1) titul s kontrolním čtvercem 100 mm, souhrnem a tabulkou ohybů, 2…) šablona 1:1 po listech. */
  function stranky(p, o, format) {
    o = o || K.odvozene(p);
    const [W0, H0] = FORMAT[format] || FORMAT.A4, strany = [];
    const tab = tabulka(p, o), d = o.d;
    // ---- titulní strana (na výšku)
    const nova = (W, H) => { const s = { W, H, prvky: [] }; strany.push(s); return s; };
    const druh = p.druh, tvarovy = druh === 'deska' || druh === 'drazka' || (druh === 'paka' && p.paka.dorazy === 'tvar');
    let s = nova(W0, H0), k = kreslic(s.prvky);
    const nadpis = { deska: 'šablona 1:1 a tabulka ohybů', drazka: 'šablona 1:1 a tabulka ohybů', paka: 'základna 1:1 a tabulka dorazů', trn: 'parametry pružiny a trnu', kalibrace: 'kalibrační vzorek' }[druh];
    k.text(OKRAJ, OKRAJ + 6, `${p.nazev || 'Ohýbání drátu'} – ${nadpis}`, 5, 'l', true);
    k.text(OKRAJ, OKRAJ + 12, tvarovy ? `${o.mat.nazev}, Ø ${f(d, 2)} mm · rozvinutá délka ${f(o.delka, 1)} mm · přířez ${f(o.prirez, 0)} mm · ${o.g.ohyby.length} ohybů · ohýbat ${K.NAZVY.poradi[tab.smer]}`
      : `${o.mat.nazev}, Ø ${f(d, 2)} mm · ${K.NAZVY.druh[druh]}`, 2.7);
    const qx = OKRAJ, qy = OKRAJ + 18;
    k.cara([[qx, qy], [qx + 100, qy], [qx + 100, qy + 100], [qx, qy + 100]], 0.3, true, undefined, { ctverec: 100 });
    for (let i = 10; i < 100; i += 10) { k.cara([[qx + i, qy], [qx + i, qy + (i % 50 ? 3 : 6)]], 0.15); k.cara([[qx, qy + i], [qx + (i % 50 ? 3 : 6), qy + i]], 0.15); }
    k.text(qx + 50, qy + 48, 'kontrolní čtverec 100 × 100 mm', 3, 'c', true);
    k.text(qx + 50, qy + 54, 'tiskněte na 100 %, bez přizpůsobení stránce', 2.4, 'c');
    const tx = qx + 106;
    const POSTUP = {
      tvar: ['Postup:', '1. Změřte čtverec (±0,5 mm), jinak upravte tisk.', '2. Listy šablony slepte podle křížků.', '3. Šablonu přilepte na desku nebo pod sklo.',
        '4. Drát narovnejte, uřízněte přířez a fixou', '   naznačte značky ohybů (tabulka).', '5. Ohýbejte v pořadí čísel; čárkovaná čára', '   = kam drát přehnout kvůli odpružení.',
        '6. Kontrolujte drát přiložením na šablonu.'],
      paka: ['Postup:', '1. Změřte čtverec (±0,5 mm), jinak upravte tisk.', '2. Šablonu základny nalepte na překližku.', '3. Navrtejte trn (ocelový kolík Ø 2·r) a otvory', '   dorazů; páku vyřízněte s otvorem pro trn.',
        '4. Drát vložte mezi trn a ohýbací kolík, páku', '   otočte až na dorazový kolík v otvoru úhlu.', '5. Úhly jsou po odpružení (otvor = přeohnutí).'],
      trn: ['Postup:', '1. Držák upněte na hranu ponku nebo do svěráku,', '   klika musí přesahovat.', '2. Konec drátu prostrčte příčným otvorem trnu,', '   drát veďte bočním otvorem držáku.',
        '3. Točte klikou a drát přidržujte napnutý;', '   u tlačné pružiny ho veďte šroubovou drážkou.', '4. Pružinu sejměte, odstřihněte, ohněte očka.'],
      kalibrace: ['Postup:', '1. Drát zkoušejte vtlačit do drážek – zvolte', '   nejužší, ve které drží, a její vůli zadejte.', '2. Drát opřete o malý kolík, ohněte o 90° kolem',
        '   zkušebního kolíku a pusťte; vějíř ukáže', '   odpružení po 5°. Procento zadejte ručně.'],
    };
    const postup = (POSTUP[tvarovy ? 'tvar' : druh] || POSTUP.tvar).concat(['', `Odpružení: ${p.drat.kompenzace === 'rucne' ? `ručně ${f(p.drat.odpruzeni, 1)} %` : 'výpočet z materiálu'}`, `(typické – ověřit, ${T.AKTUALIZACE})`]);
    postup.forEach((r, i) => k.text(tx, qy + 3 + i * 4.4, r, 2.5, 'l', /:$/.test(r)));
    let y = qy + 112;
    const tabulkaStr = (nazev, hl, sl, radky, zvyr) => {
      const hlavicka = () => { hl.forEach((h, i) => k.text(sl[i], y, h, 2.3, 'l', true)); k.cara([[OKRAJ, y + 1.2], [W0 - OKRAJ, y + 1.2]], 0.2); y += 5; };
      k.text(OKRAJ, y - 5, nazev, 2.5, 'l', true);
      hlavicka();
      for (const r of radky) {
        if (y > H0 - OKRAJ - 12) { s = nova(W0, H0); k = kreslic(s.prvky); y = OKRAJ + 8; hlavicka(); }
        r.t.forEach((t, i) => k.text(sl[i], y, t, 2.3, 'l', i === zvyr, 0, i === zvyr ? r.meta : undefined));
        y += 4;
      }
    };
    if (tvarovy) {
      tabulkaStr('Tabulka ohybů (jako program ohýbačky): podat drát o „rovně před“, ohnout o úhel; délky po neutrální vrstvě v mm',
        ['Krok', 'Ohyb', 'Značka od zač.', 'Rovně před', 'Úhel', 'Ohýbat na', 'Vnitřní r', 'Oblouk', 'Kolík x / y'],
        [OKRAJ, OKRAJ + 12, OKRAJ + 26, OKRAJ + 52, OKRAJ + 78, OKRAJ + 98, OKRAJ + 122, OKRAJ + 142, OKRAJ + 164],
        tab.radky.map(r => ({ t: [String(r.n), String(r.ohyb), f(r.znacka, 1), f(r.rovne, 1), `${f(r.uhel, 1)}°`, `${f(r.uhelOhybu, 1)}°`, f(r.r, 2), f(r.oblouk, 1), `${f(r.x, 1)} / ${f(r.y, 1)}`], meta: { uhelOhybu: r.uhelOhybu, ohyb: r.ohyb } })), 5);
      k.text(OKRAJ, y + 1, `Konec: rovně ${f(tab.konec, 1)} mm · rozvinutá délka ${f(tab.delka, 2)} mm · přířez ${f(tab.prirez, 1)} mm (+ ${f(p.drat.pridavek, 0)} na upnutí)`, 2.4, 'l', true);
      y += 10;
    }
    if (druh === 'paka') {
      const g = o.paka;
      tabulkaStr(`Dorazy páky: trn r ${f(p.paka.r, 1)} mm, odpružení ${f(100 * (1 - g.K), 1)} %, otvory na kruhu r ${f(g.rho, 1)} mm (úhel od osy x)`,
        ['Doraz', 'Úhel po odpružení', 'Ohýbat na', 'Poloha otvoru', 'x', 'y'], [OKRAJ, OKRAJ + 16, OKRAJ + 52, OKRAJ + 80, OKRAJ + 110, OKRAJ + 132],
        g.dorazy.filter(q => !q.kolize && !q.mimo).map((q, i) => ({ t: [String(i + 1), `${f(q.cil, 1)}°`, `${f(q.ohyb, 1)}°`, `${f(q.fi, 1)}°`, f(q.x, 2), f(q.y, 2)], meta: { doraz: q.cil } })), 2);
    }
    if (druh === 'trn') {
      const g = o.trn, m = o.mat;
      tabulkaStr('Pružina a trn (odpružení počítané pružně-plasticky, typické – ověřit zkušebním navinutím)', ['Veličina', 'Hodnota'], [OKRAJ, OKRAJ + 70], [
        ['Druh', K.NAZVY.trn[p.trn.typ]], ['Vnitřní Ø pružiny (po odpružení)', `${f(p.trn.Di, 2)} mm`], ['Průměr trnu', `${f(2 * g.rt, 2)} mm`],
        ['Počet závitů', String(p.trn.zavitu)], ['Stoupání', `${f(g.stoupani, 2)} mm`], ['Navíjená délka na trnu', `${f(g.Lnav, 1)} mm`], ['Délka pružiny', `${f(g.L0, 1)} mm`],
        ['Tuhost G·d⁴/(8·D³·n)', `${f(g.k, 3)} N/mm (G ${f(m.G / 1000, 0)} GPa)`], ['Index D/d', f(g.C, 1)], ['Délka drátu', `≈ ${f(g.delkaDratu + p.drat.pridavek, 0)} mm`],
      ].map(([a, b]) => ({ t: [a, b] })), 1);
    }
    if (druh === 'kalibrace') {
      const g = o.kal;
      tabulkaStr('Drážky (šířka = Ø + vůle) a zkušební kolíky (vnitřní poloměr ohybu)', ['Položka', 'Rozměr'], [OKRAJ, OKRAJ + 70],
        g.drazky.map(q => ({ t: [`drážka vůle ${f(q.v, 2)}`, `šířka ${f(q.w, 2)} mm`] })).concat(g.kol.map(q => ({ t: [`kolík ${f(q.r / d, 2)} × Ø`, `r ${f(q.r, 2)} mm`] }))), 1);
    }
    if (!tvarovy && druh !== 'paka') {
      strany.forEach((st, i) => kreslic(st.prvky).text(st.W - OKRAJ, st.H - 4, `strana ${i + 1}/${strany.length}`, 2.2, 'r'));
      return strany;
    }
    // ---- šablona 1:1 po listech (tvar drátu, nebo základna páky)
    const sab = tvarovy && druh !== 'paka' ? prvkyTvaru(p, o) : prvkyPaky(p, o), ob = sab.obal, M = 14;
    let bx0 = ob[0] - M, bx1 = ob[2] + M, by0 = ob[1] - M, by1 = ob[3] + M;
    const bw = bx1 - bx0, bh = by1 - by0;
    const listy = (W, H) => { const aw = W - 2 * OKRAJ, ah = H - 2 * OKRAJ - 10; return { aw, ah, nx: Math.max(1, Math.ceil((bw - PREKRYV) / (aw - PREKRYV))), ny: Math.max(1, Math.ceil((bh - PREKRYV) / (ah - PREKRYV))) }; };
    const vy = listy(W0, H0), le = listy(H0, W0);
    const [W, H, L] = le.nx * le.ny < vy.nx * vy.ny ? [H0, W0, le] : [W0, H0, vy];
    const celkem = L.nx * L.ny;
    if (L.nx === 1) { bx0 -= (L.aw - bw) / 2; bx1 = bx0 + L.aw; }   // jeden list: tvar uprostřed
    if (L.ny === 1) { by1 += (L.ah - bh) / 2; by0 = by1 - L.ah; }
    for (let j = 0; j < L.ny; j++) for (let i = 0; i < L.nx; i++) {
      const st = nova(W, H), kk = kreslic(st.prvky);
      const x0 = bx0 + i * (L.aw - PREKRYV), y1 = by1 - j * (L.ah - PREKRYV), x1 = x0 + L.aw, y0 = y1 - L.ah;
      const mx = OKRAJ, my = OKRAJ + 10, X = x => mx + (x - x0), Y = yy => my + (y1 - yy);
      st.mapa = { x0, y1, mx, my, list: `${String.fromCharCode(65 + j)}${i + 1}` };
      for (const e of sab.prvky) {
        if (e.t === 'l') { for (const u of orezObd(e.b, x0, x1, y0, y1)) kk.cara(u.map(([a, b]) => [X(a), Y(b)]), e.s, false, e.d, e.meta); }
        else if (e.t === 'c') { if (e.cx >= x0 && e.cx <= x1 && e.cy >= y0 && e.cy <= y1) kk.kruh(X(e.cx), Y(e.cy), e.r, e.s, e.f, e.meta); }
        else if (e.x >= x0 + 2 && e.x <= x1 - 2 && e.y >= y0 + 2 && e.y <= y1 - 2) kk.text(X(e.x), Y(e.y), e.txt, e.h, e.a, e.b, e.rot, e.meta);
      }
      kk.text(OKRAJ, OKRAJ + 2, `${p.nazev || 'Ohýbání drátu'} – šablona 1:1 · list ${st.mapa.list} (${(j * L.nx + i) + 1}/${celkem}) · Ø ${f(d, 2)} mm`, 2.6, 'l', true);
      kk.cara([[mx, my], [mx + L.aw, my], [mx + L.aw, my + L.ah], [mx, my + L.ah]], 0.12, true, 'c');
      // lícovací křížky v překryvu (sousední listy)
      const kriz = (x, yy) => { kk.cara([[x - 3, yy], [x + 3, yy]], 0.2); kk.cara([[x, yy - 3], [x, yy + 3]], 0.2); kk.kruh(x, yy, 1.4, 0.2, false, { lic: true }); };
      if (L.nx > 1) for (const xs of [i > 0 ? PREKRYV / 2 : null, i < L.nx - 1 ? L.aw - PREKRYV / 2 : null]) if (xs !== null) for (const fy of [0.25, 0.75]) kriz(mx + xs, my + L.ah * fy);
      if (L.ny > 1) for (const ys of [j > 0 ? PREKRYV / 2 : null, j < L.ny - 1 ? L.ah - PREKRYV / 2 : null]) if (ys !== null) for (const fx of [0.25, 0.75]) kriz(mx + L.aw * fx, my + ys);
      const ky = H - OKRAJ + 3;
      kk.cara([[OKRAJ, ky], [OKRAJ + 50, ky]], 0.3, false, undefined, { meritko: 50 }); kk.cara([[OKRAJ, ky - 1.5], [OKRAJ, ky + 1.5]], 0.3); kk.cara([[OKRAJ + 50, ky - 1.5], [OKRAJ + 50, ky + 1.5]], 0.3);
      kk.text(OKRAJ + 52, ky + 0.8, '50 mm – ověřte měřítko', 2.2);
    }
    strany.forEach((st, i) => kreslic(st.prvky).text(st.W - OKRAJ, st.H - 4, `strana ${i + 1}/${strany.length}`, 2.2, 'r'));
    return strany;
  }

  /* ---------------- obrys pro laser / CNC ---------------- */
  /** Deska pro laser (překližka): obrys REZ, otvory pro ocelové kolíky Ø kolikD (REZ), osa drátu a obvody ohybů (GRAV), čísla (POPIS). */
  function laser(p, o) {
    o = o || K.odvozene(p);
    if (p.druh === 'paka') {
      const g = o.paka, R = g.obdelnik;
      const otvory = [{ x: 0, y: 0, d: 2 * p.paka.r, r: 0, i: 0 }].concat(g.dorazy.filter(q => !q.kolize && !q.mimo).map((q, i) => ({ x: q.x, y: q.y, d: p.paka.dorazD + p.paka.vule, r: 0, i: i + 1 })));
      return { obrys: K.zaoblenyObdelnik(R[0], R[1], R[2], R[3], 5), otvory, osa: [[g.x0 + 4, g.yw], [0, g.yw]], drazkaW: 0,
        cisla: g.dorazy.filter(q => !q.kolize && !q.mimo).map(q => ({ x: q.x, y: q.y, t: f(q.cil, 1), dk: p.paka.dorazD / 2 })), W: R[1] - R[0], H: R[3] - R[2], R, d: o.d };
    }
    const R = o.obdelnik, d = o.d, dk = p.deska.kolikD;
    const obrys = K.zaoblenyObdelnik(R[0], R[1], R[2], R[3], 4);
    const otvory = p.druh === 'drazka' ? [] : o.koliky.map((q, i) => ({ x: q.x, y: q.y, d: dk, r: q.r, i }));
    const tab = tabulka(p, o);
    const cisla = tab.radky.filter(r => r.kolik >= 0).map(r => ({ x: o.koliky[r.kolik].x, y: o.koliky[r.kolik].y, t: String(r.n), dk: o.koliky[r.kolik].r }));
    return { obrys, otvory, osa: o.B.map(b => [b[0], b[1]]), drazkaW: p.druh === 'drazka' ? o.drazkaW : 0, cisla, W: R[1] - R[0], H: R[3] - R[2], R, d };
  }
  function svgLaser(p, o) {
    const L = laser(p, o), n = x => (Math.round(x * 1000) / 1000).toString(), Hh = L.R[3];
    const pt = ([x, y]) => `${n(x - L.R[0])},${n(Hh - y)}`;
    let rez = `<polygon points="${L.obrys.map(pt).join(' ')}"/>`, grav = `<polyline points="${L.osa.map(pt).join(' ')}"${L.drazkaW ? ` stroke-width="${n(L.drazkaW)}" stroke-linecap="round" stroke-linejoin="round"` : ''}/>`, pop = '';
    for (const q of L.otvory) {
      const [x, y] = pt([q.x, q.y]).split(',');
      rez += `<circle data-kolik="${q.i}" cx="${x}" cy="${y}" r="${n(q.d / 2)}"/>`;
      if (q.r > q.d / 2 + 0.3) grav += `<circle cx="${x}" cy="${y}" r="${n(q.r)}"/>`;
    }
    for (const c of L.cisla) { const [x, y] = pt([c.x + Math.max(c.dk, 1.5) + 1.2, c.y + Math.max(c.dk, 1.5) + 1.2]).split(','); pop += `<text x="${x}" y="${y}" font-size="3">${c.t}</text>`; }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(L.W)}mm" height="${n(L.H)}mm" viewBox="0 0 ${n(L.W)} ${n(L.H)}">`
      + `<g id="REZ" fill="none" stroke="#ff0000" stroke-width="0.1">${rez}</g><g id="GRAV" fill="none" stroke="#0000ff" stroke-width="0.2">${grav}</g>`
      + `<g id="POPIS" fill="#000" font-family="Arial">${pop}</g></svg>`;
  }
  function dxfLaser(p, o) {
    const L = laser(p, o), out = [], n = x => (Math.round(x * 10000) / 10000).toString();
    const g = (c, v) => out.push(String(c), String(v));
    g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$INSUNITS'); g(70, 4); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES'); g(0, 'TABLE'); g(2, 'LAYER'); g(70, 3);
    for (const [jm, bar] of [['REZ', 1], ['GRAV', 5], ['POPIS', 7]]) { g(0, 'LAYER'); g(2, jm); g(70, 0); g(62, bar); g(6, 'CONTINUOUS'); }
    g(0, 'ENDTAB'); g(0, 'ENDSEC'); g(0, 'SECTION'); g(2, 'ENTITIES');
    const pl = (body, vrstva, zavrena) => {
      g(0, 'POLYLINE'); g(8, vrstva); g(66, 1); g(70, zavrena ? 1 : 0); g(10, 0); g(20, 0); g(30, 0);
      for (const [x, y] of body) { g(0, 'VERTEX'); g(8, vrstva); g(10, n(x - L.R[0])); g(20, n(y - L.R[2])); g(30, 0); }
      g(0, 'SEQEND'); g(8, vrstva);
    };
    pl(L.obrys, 'REZ', true);
    pl(L.osa, 'GRAV', false);
    for (const q of L.otvory) {
      g(0, 'CIRCLE'); g(8, 'REZ'); g(10, n(q.x - L.R[0])); g(20, n(q.y - L.R[2])); g(30, 0); g(40, n(q.d / 2));
      if (q.r > q.d / 2 + 0.3) { g(0, 'CIRCLE'); g(8, 'GRAV'); g(10, n(q.x - L.R[0])); g(20, n(q.y - L.R[2])); g(30, 0); g(40, n(q.r)); }
    }
    for (const c of L.cisla) { g(0, 'TEXT'); g(8, 'POPIS'); g(10, n(c.x - L.R[0] + Math.max(c.dk, 1.5) + 1.2)); g(20, n(c.y - L.R[2] + Math.max(c.dk, 1.5) + 1.2)); g(30, 0); g(40, 3); g(1, c.t); }
    g(0, 'ENDSEC'); g(0, 'EOF');
    return out.join('\n') + '\n';
  }

  /** Náhled výkresu pro záložku: jedna strana SVG. */
  const svgStrana = st => PS.svgStrana(st);
  const pdfStranky = (jsPDF, strany, opt) => PS.pdfStranky(jsPDF, strany, opt);

  const API = { tabulka, csv, prvkyTvaru, prvkyPaky, stranky, orezObd, laser, svgLaser, dxfLaser, svgStrana, pdfStranky, FORMAT, PREKRYV };
  if (uzel) module.exports = API; else window.OHYB_SAB = API;
})();
