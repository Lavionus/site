/* ============================================================
   sochar/jadro/generator.js – generátor náhodných tvarů a hlav (bez DOM, běží i v node a ve workeru).
   Tvar = SDF scéna z parametrů a semínka (stejné semínko a parametry = stejný tvar). Souměrné druhy se
   staví přes zrcadloX a mřížku souměrnou kolem x = 0 → výsledná síť je přesně souměrná (živé zrcadlení X).
   Osa Y nahoru, obličej a „předek“ tvora míří k +Z, rozměry v mm.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};
  const S = SCH.sdf;
  const { koule, elipsoid, kapsle, kvadr, valec, rovina, sjed, odecti, zrcadloX, smin, smax } = S;
  const { max, min, abs, hypot, sin, cos, PI, atan2, round } = Math;

  /* ---------- hlava (sdílí ji busta a maska) ---------- */
  const STYLY_HLAVY = [['realisticka', 'Realistická', '🙂'], ['stylizovana', 'Stylizovaná', '😊'], ['karikatura', 'Karikatura', '🤪'], ['skret', 'Skřet', '👺'], ['lebka', 'Lebka', '💀']];
  const PARAM_HLAVY = [
    { id: 'velikost', nazev: 'Výška hlavy (mm)', min: 30, max: 150, krok: 1, vych: 60, nahodne: false },
    { id: 'styl', nazev: 'Styl', typ: 'volba', volby: STYLY_HLAVY, vych: 'realisticka', nahodne: false },
    { id: 'jenZaklad', nazev: 'Jen základní hmoty (bez rysů)', typ: 'prepinac', vych: false, nahodne: false },
    { id: 'muz', nazev: 'Žena ↔ muž', min: 0, max: 1, krok: 0.01, vych: 0.5 },
    { id: 'mekkost', nazev: 'Ostré ↔ měkké tvary', min: 0, max: 1, krok: 0.01, vych: 0.5 },
    { id: 'lebka', nazev: 'Šířka lebky', min: 0.85, max: 1.15, krok: 0.01, vych: 1 },
    { id: 'celo', nazev: 'Výška čela', min: 0.85, max: 1.2, krok: 0.01, vych: 1 },
    { id: 'celist', nazev: 'Čelist', min: 0.8, max: 1.25, krok: 0.01, vych: 1 },
    { id: 'licni', nazev: 'Lícní kosti', min: 0.6, max: 1.5, krok: 0.01, vych: 1 },
    { id: 'oci', nazev: 'Oči', min: 0.8, max: 1.3, krok: 0.01, vych: 1 },
    { id: 'nos', nazev: 'Délka nosu', min: 0.6, max: 1.6, krok: 0.01, vych: 1 },
    { id: 'nosSirka', nazev: 'Šířka nosu', min: 0.7, max: 1.4, krok: 0.01, vych: 1 },
    { id: 'hrbet', nazev: 'Hrbol nosu', min: 0, max: 1, krok: 0.01, vych: 0.2 },
    { id: 'rty', nazev: 'Plnost rtů', min: 0.6, max: 1.5, krok: 0.01, vych: 1 },
    { id: 'usta', nazev: 'Šířka úst', min: 0.8, max: 1.3, krok: 0.01, vych: 1 },
    { id: 'brada', nazev: 'Brada', min: 0.6, max: 1.5, krok: 0.01, vych: 1 },
    { id: 'usi', nazev: 'Uši', min: 0.7, max: 1.4, krok: 0.01, vych: 1 },
    { id: 'krk', nazev: 'Krk', min: 0.8, max: 1.3, krok: 0.01, vych: 1 },
  ];

  /** SDF hlavy (bez useknutí dole). Vrátí funkci; H = výška temeno–brada. */
  function hlavaSdf(p, r, sKrkem = true) {
    const H = p.velikost, styl = p.styl;
    let sl = p.lebka, vc = p.celo, cel = p.celist * (0.9 + 0.2 * p.muz), lic = p.licni, oci = p.oci, nl = p.nos, nw = p.nosSirka;
    let rty = p.rty * (1.08 - 0.16 * p.muz), mw = p.usta, br = p.brada * (0.9 + 0.2 * p.muz), ue = p.usi, krk = p.krk * (0.9 + 0.2 * p.muz);
    let obocí = 0.7 + 0.6 * p.muz, k = 0.05 * H * (0.6 + p.mekkost * 0.8), hrbet = p.hrbet;
    if (styl === 'stylizovana') { sl *= 1.08; oci *= 1.35; nl *= 0.7; nw *= 0.85; cel *= 0.88; br *= 0.9; k *= 1.4; rty *= 0.85; hrbet = 0; }
    if (styl === 'karikatura') { nl *= r.mezi(1.2, 1.9); br *= r.mezi(0.6, 1.6); ue *= r.mezi(0.9, 1.5); sl *= r.mezi(0.92, 1.25); mw *= r.mezi(0.8, 1.4); oci *= r.mezi(0.8, 1.3); cel *= r.mezi(0.8, 1.3); }
    if (styl === 'skret') { nl *= 1.5; nw *= 1.3; obocí *= 2; cel *= 1.15; mw *= 1.3; hrbet = max(hrbet, 0.6); }
    const zaklad = p.jenZaklad, lebka = styl === 'lebka';
    const sp = [];   // sjednocované části
    sp.push(elipsoid([0, 0.12 * H, -0.05 * H], [0.36 * H * sl, 0.38 * H * vc, 0.46 * H]));                 // mozkovna
    sp.push(elipsoid([0, -0.12 * H, 0.12 * H], [0.29 * H * cel * (lebka ? 0.85 : 1), 0.33 * H, 0.28 * H]));  // obličejová část
    sp.push(zrcadloX(kapsle([0.27 * H * cel, -0.08 * H, -0.04 * H], [0.08 * H, -0.40 * H, 0.20 * H], 0.07 * H, 0.06 * H)));  // čelist
    sp.push(elipsoid([0, -0.405 * H, 0.2 * H + 0.03 * H * (br - 1)], [0.085 * H * br, 0.065 * H * br, 0.07 * H * br]));   // brada
    sp.push(zrcadloX(elipsoid([0.19 * H, -0.02 * H, 0.24 * H], [0.09 * H * lic, 0.06 * H * lic, 0.08 * H * lic])));  // lícní kosti
    sp.push(zrcadloX(kapsle([0.02 * H, 0.09 * H, 0.38 * H], [0.2 * H, 0.08 * H, 0.3 * H], 0.035 * H * obocí)));       // nadočnicové oblouky
    if (lebka) sp.push(zrcadloX(kapsle([0.2 * H, -0.05 * H, 0.22 * H], [0.33 * H, -0.03 * H, 0.0], 0.03 * H)));         // jařmové oblouky
    if (!lebka) {
      // nos: kořen → špička (u skřeta dlouhý a zahnutý)
      const spicka = styl === 'skret' ? [0, -0.2 * H * nl, 0.47 * H + 0.06 * H * (nl - 1)] : [0, -0.15 * H * nl, 0.45 * H + 0.04 * H * (nl - 1)];
      sp.push(kapsle([0, 0, 0.39 * H], spicka, 0.025 * H, (zaklad ? 0.035 : 0.04) * H * nw));
      if (!zaklad) {
        sp.push(zrcadloX(koule([0.035 * H * nw, spicka[1] - 0.005 * H, spicka[2] - 0.05 * H], 0.03 * H * nw)));    // chřípí
        if (hrbet > 0.25) sp.push(koule([0, -0.06 * H * nl, 0.425 * H + 0.02 * H * (nl - 1)], 0.022 * H * hrbet));
      }
      // rty
      if (zaklad) sp.push(elipsoid([0, -0.255 * H, 0.37 * H], [0.09 * H * mw, 0.05 * H * rty, 0.04 * H]));
      else {
        sp.push(elipsoid([0, -0.235 * H, 0.385 * H], [0.085 * H * mw, 0.022 * H * rty, 0.035 * H]));
        sp.push(elipsoid([0, -0.275 * H, 0.375 * H], [0.075 * H * mw, 0.028 * H * rty, 0.035 * H]));
      }
      // uši (skřet: špičaté, dozadu nahoru)
      if (styl === 'skret') sp.push(zrcadloX(kapsle([0.34 * H * sl, 0.02 * H, -0.04 * H], [0.62 * H * ue, 0.3 * H * ue, -0.14 * H], 0.07 * H, 0.012 * H)));
      else sp.push(zrcadloX(elipsoid([0.37 * H * sl, 0, -0.03 * H], [0.035 * H, 0.13 * H * ue, 0.075 * H * ue])));
      if (sKrkem) sp.push(kapsle([0, -0.3 * H, -0.1 * H], [0, -0.95 * H, -0.13 * H], 0.185 * H * krk, 0.2 * H * krk));
    } else {
      // zuby: horní a dolní řada malých koulí po oblouku
      for (const [y, z0] of [[-0.25 * H, 0.33 * H], [-0.29 * H, 0.32 * H]])
        for (let i = 0; i < 4; i++) { const u = (i + 0.5) / 4 * 0.9; sp.push(zrcadloX(koule([sin(u) * 0.1 * H, y, z0 - (1 - cos(u)) * 0.12 * H], 0.022 * H))); }
    }
    let f = sjed(k, ...sp);
    // odečítané části: oční jamky, ústa, ušní boltce, nosní dutina (lebka)
    const od = [zrcadloX(koule([0.11 * H, 0.02 * H, 0.37 * H], (lebka ? 0.085 : 0.07) * H * oci))];
    if (!zaklad && !lebka) {
      od.push(kapsle([-0.085 * H * mw, -0.255 * H, 0.41 * H], [0.085 * H * mw, -0.255 * H, 0.41 * H], 0.007 * H));
      if (styl !== 'skret') od.push(zrcadloX(elipsoid([0.4 * H * sl, -0.01 * H, -0.02 * H], [0.025 * H, 0.07 * H * ue, 0.045 * H * ue])));
    }
    if (lebka) { od.push(kapsle([0, -0.06 * H, 0.41 * H], [0, -0.15 * H, 0.40 * H], 0.02 * H, 0.035 * H)); od.push(kvadr([0, -0.27 * H, 0.2 * H], [0.5 * H, 0.012 * H, 0.3 * H])); }
    f = odecti(lebka ? 0.015 * H : 0.04 * H, f, ...od);
    // oční bulvy (u lebky ne)
    if (!zaklad && !lebka) { const bulvy = zrcadloX(koule([0.11 * H, 0.02 * H, 0.30 * H], 0.05 * H * oci)), g = f; f = (x, y, z) => smin(g(x, y, z), bulvy(x, y, z), 0.008 * H); }
    if (styl === 'skret') { const n = S.fbm(S.smichej(r.semeno, 7), 3), g = f; f = (x, y, z) => g(x, y, z) + 0.008 * H * n(abs(x) * 6 / H, y * 6 / H, z * 6 / H); }
    return f;
  }

  /* ---------- druhy ---------- */
  const DRUHY = {
    hlava: {
      nazev: 'Hlava', ikona: '🙂', soumerny: true, popis: 'Hlava z hmot podle proporcí – základ obličeje k dosochání',
      parametry: PARAM_HLAVY,
      tvar(p, r) {
        const H = p.velikost, lebka = p.styl === 'lebka', dno = lebka ? -0.52 * H : -0.8 * H, g = hlavaSdf(p, r);
        // skřetí uši sahají daleko do strany a nahoru (karikatura má větší uši)
        const sx = p.styl === 'skret' ? 0.7 * H * p.usi + 0.12 * H : p.styl === 'karikatura' ? 0.85 * H : 0.75 * H, hore = p.styl === 'skret' ? max(0.6 * H, 0.42 * H * p.usi + 0.12 * H) : 0.62 * H;
        return { f: (x, y, z) => max(g(x, y, z), dno - y), obal: { min: [-sx, dno - 0.02 * H, -0.65 * H], max: [sx, hore, 0.65 * H] } };
      },
    },
    busta: {
      nazev: 'Busta', ikona: '🗿', soumerny: true, popis: 'Hlava s krkem, rameny a hrudníkem, volitelně na podstavci',
      parametry: PARAM_HLAVY.filter(x => x.id !== 'styl').concat([
        { id: 'ramena', nazev: 'Šířka ramen', min: 0.8, max: 1.3, krok: 0.01, vych: 1 },
        { id: 'hrudnik', nazev: 'Hrudník', min: 0.8, max: 1.25, krok: 0.01, vych: 1 },
        { id: 'podstavec', nazev: 'Podstavec', typ: 'prepinac', vych: true, nahodne: false },
      ]),
      tvar(p, r) {
        const H = p.velikost, q = Object.assign({}, p, { styl: 'realisticka' }), hl = hlavaSdf(q, r, true), ram = p.ramena, hr = p.hrudnik;
        const telo = sjed(0.1 * H,
          elipsoid([0, -1.08 * H, -0.12 * H], [0.78 * H * ram, 0.2 * H, 0.28 * H]),                                    // ramenní pás
          zrcadloX(kapsle([0.1 * H, -0.72 * H, -0.15 * H], [0.62 * H * ram, -1.0 * H, -0.13 * H], 0.13 * H, 0.12 * H)),  // trapézy
          zrcadloX(koule([0.74 * H * ram, -1.12 * H, -0.1 * H], 0.17 * H)),                                             // ramenní klouby
          elipsoid([0, -1.32 * H, 0.0], [0.66 * H * ram, 0.42 * H, 0.31 * H * hr]),                                     // hrudník
          zrcadloX(elipsoid([0.27 * H * ram, -1.2 * H, 0.14 * H * hr], [0.26 * H, 0.16 * H, 0.14 * H])));                // prsní svaly
        const dno = -1.55 * H;
        let f = (x, y, z) => max(smin(hl(x, y, z), telo(x, y, z), 0.12 * H), dno - y), spodek = dno;
        if (p.podstavec) { const pod = valec([0, dno - 0.12 * H, -0.04 * H], 0.48 * H * ram, 0.24 * H, 0.03 * H), g = f; f = (x, y, z) => min(g(x, y, z), pod(x, y, z)); spodek = dno - 0.24 * H; }
        return { f, obal: { min: [-1.0 * H * ram, spodek - 0.02 * H, -0.62 * H], max: [1.0 * H * ram, 0.6 * H, 0.62 * H] } };
      },
    },
    maska: {
      nazev: 'Maska', ikona: '🎭', soumerny: true, popis: 'Přední polovina obličeje jako skořepina s otvory pro oči',
      parametry: PARAM_HLAVY.filter(x => !['krk', 'usi'].includes(x.id)).concat([
        { id: 'tloustka', nazev: 'Tloušťka (mm)', min: 1.5, max: 8, krok: 0.1, vych: 3, nahodne: false },
        { id: 'otvory', nazev: 'Otvory pro oči', typ: 'prepinac', vych: true, nahodne: false },
      ]),
      tvar(p, r) {
        const H = p.velikost, q = Object.assign({}, p, { krk: 1, usi: 0.7, jenZaklad: p.jenZaklad || p.styl === 'lebka' }), hl = hlavaSdf(q, r, false);
        const t = p.tloustka, rez = 0.06 * H, oko = zrcadloX(kapsle([0.11 * H, 0.02 * H, 0.1 * H], [0.11 * H, 0.02 * H, 0.7 * H], 0.042 * H * p.oci));
        const f = (x, y, z) => { let d = max(abs(hl(x, y, z)) - t / 2, rez - z, -0.48 * H - y, y - 0.42 * H); if (p.otvory) d = max(d, -oko(x, y, z)); return d; };
        return { f, obal: { min: [-0.55 * H, -0.5 * H, rez - 0.02 * H], max: [0.55 * H, 0.44 * H, 0.62 * H] } };
      },
    },
    tvor: {
      nazev: 'Tvor', ikona: '🦎', soumerny: true, popis: 'Trup z řetězu koulí, nohy, ocas, krk a hlava – základ draka, psa, ještěrky',
      parametry: [
        { id: 'delka', nazev: 'Délka (mm)', min: 40, max: 200, krok: 1, vych: 90, nahodne: false },
        { id: 'tloustka', nazev: 'Tloušťka těla', min: 0.6, max: 1.5, krok: 0.01, vych: 1 },
        { id: 'nohou', nazev: 'Nohy', typ: 'volba', volby: [['0', 'žádné'], ['2', '2'], ['4', '4'], ['6', '6']], vych: '4' },
        { id: 'nohy', nazev: 'Délka nohou', min: 0.5, max: 1.6, krok: 0.01, vych: 1 },
        { id: 'ocas', nazev: 'Ocas', min: 0, max: 1.6, krok: 0.01, vych: 1 },
        { id: 'krk', nazev: 'Krk', min: 0.3, max: 1.6, krok: 0.01, vych: 0.8 },
        { id: 'hlava', nazev: 'Velikost hlavy', min: 0.7, max: 1.5, krok: 0.01, vych: 1 },
        { id: 'cenich', nazev: 'Čenich', min: 0, max: 1.6, krok: 0.01, vych: 0.8 },
        { id: 'rohy', nazev: 'Rohy', min: 0, max: 1, krok: 0.01, vych: 0.3 },
        { id: 'ostny', nazev: 'Ostny na hřbetě', min: 0, max: 1, krok: 0.01, vych: 0.3 },
        { id: 'hrb', nazev: 'Prohnutí hřbetu', min: -1, max: 1, krok: 0.01, vych: 0.2 },
      ],
      tvar(p, r) {
        const L = p.delka, R = 0.15 * L * p.tloustka, nohy = +p.nohou, nl = 0.3 * L * p.nohy, sp = [];
        const yT = nohy ? nl + R * 0.55 : R * 0.95, hrb = p.hrb * 0.06 * L;
        const zZad = -0.18 * L, zPred = 0.16 * L;
        // trup: boky, střed (prohnutí hřbetu), hruď
        sp.push(elipsoid([0, yT, zZad], [R * 0.9, R * 0.85, R * 1.05]), elipsoid([0, yT + hrb, (zZad + zPred) / 2], [R * 0.95, R * 0.9, 0.24 * L]), elipsoid([0, yT + R * 0.05, zPred], [R, R * 0.95, R * 1.05]));
        // krk a hlava
        const krkL = 0.22 * L * p.krk, Rh = R * 0.62 * p.hlava;
        const zK = zPred + R * 0.6 + krkL * 0.55, yK = yT + R * 0.5 + krkL * 0.8;
        sp.push(kapsle([0, yT + R * 0.3, zPred + R * 0.4], [0, yK, zK], R * 0.55, Rh * 0.6));
        const zH = zK + Rh * 0.35, yH = yK + Rh * 0.2;
        sp.push(elipsoid([0, yH, zH], [Rh * 0.9, Rh * 0.85, Rh]));
        if (p.cenich > 0.05) sp.push(kapsle([0, yH - Rh * 0.15, zH + Rh * 0.3], [0, yH - Rh * 0.3, zH + Rh * (0.7 + 0.8 * p.cenich)], Rh * 0.62, Rh * 0.42));
        sp.push(zrcadloX(koule([Rh * 0.5, yH + Rh * 0.3, zH + Rh * 0.5], Rh * 0.2)));                       // oči
        // ocas: dva zužující se úseky
        if (p.ocas > 0.05) {
          const oL = 0.4 * L * p.ocas, vlna = r.mezi(-0.3, 0.4);
          const z1 = zZad - R * 0.8, y1 = yT + R * 0.1, z2 = z1 - oL * 0.55, y2 = y1 + oL * (0.1 + vlna * 0.4), z3 = z2 - oL * 0.5, y3 = y2 + oL * vlna * 0.5 - R * 0.2;
          sp.push(kapsle([0, y1, z1], [0, y2, z2], R * 0.5, R * 0.28), kapsle([0, y2, z2], [0, max(R * 0.15, y3), z3], R * 0.28, R * 0.08));
        }
        // nohy: stehno, holeň, chodidlo
        const zNoh = nohy === 2 ? [(zZad + zPred) / 2] : nohy === 4 ? [zZad, zPred] : nohy === 6 ? [zZad, (zZad + zPred) / 2, zPred] : [];
        for (const zn of zNoh) {
          const x0 = R * 0.62, koleno = [R * 0.72, nl * 0.5, zn + R * 0.12 * (zn < 0 ? -1 : 1)];
          sp.push(zrcadloX(kapsle([x0, yT - R * 0.2, zn], koleno, R * 0.42, R * 0.3)));
          sp.push(zrcadloX(kapsle(koleno, [R * 0.74, R * 0.16, zn], R * 0.3, R * 0.22)));
          sp.push(zrcadloX(elipsoid([R * 0.76, R * 0.13, zn + R * 0.18], [R * 0.28, R * 0.15, R * 0.42])));
        }
        // rohy a ostny
        if (p.rohy > 0.1) sp.push(zrcadloX(kapsle([Rh * 0.4, yH + Rh * 0.55, zH - Rh * 0.1], [Rh * (0.6 + 0.5 * p.rohy), yH + Rh * (1 + 1.3 * p.rohy), zH - Rh * (0.5 + 0.9 * p.rohy)], Rh * 0.24, Rh * 0.04)));
        const nOst = round(p.ostny * 8);
        for (let i = 0; i < nOst; i++) {
          const t = (i + 0.5) / nOst, z = zZad + (zPred - zZad) * t, y = yT + hrb * (1 - abs(t - 0.5) * 2) + R * 0.85, h = R * (0.35 + 0.3 * sin(PI * t));
          sp.push(kapsle([0, y - R * 0.1, z], [0, y + h, z - h * 0.45], R * 0.17, R * 0.03));
        }
        const g = sjed(R * 0.3, ...sp);
        const zMin = zZad - R * 1.2 - 0.4 * L * p.ocas, zMax = zH + Rh * (2 + p.cenich), yMax = yH + Rh * 3 + R;
        return { f: (x, y, z) => max(g(x, y, z), -y), obal: { min: [-R * 1.6 - Rh, -0.01 * L, zMin], max: [R * 1.6 + Rh, yMax, zMax] } };
      },
    },
    kamen: {
      nazev: 'Kámen', ikona: '🪨', soumerny: false, popis: 'Valoun nebo hranatý kámen s drsným povrchem',
      parametry: [
        { id: 'velikost', nazev: 'Velikost (mm)', min: 15, max: 150, krok: 1, vych: 50, nahodne: false },
        { id: 'protazeni', nazev: 'Protažení', min: 0.5, max: 1.6, krok: 0.01, vych: 1 },
        { id: 'plochost', nazev: 'Plochost', min: 0.4, max: 1, krok: 0.01, vych: 0.75 },
        { id: 'hranatost', nazev: 'Hranatost', min: 0, max: 1, krok: 0.01, vych: 0.4 },
        { id: 'drsnost', nazev: 'Drsnost', min: 0, max: 1, krok: 0.01, vych: 0.4 },
      ],
      tvar(p, r) {
        const Sz = p.velikost, rx = Sz / 2, ry = Sz / 2 * p.plochost * r.mezi(0.85, 1.1), rz = Sz / 2 * p.protazeni * r.mezi(0.85, 1.1);
        let f = elipsoid([0, 0, 0], [rx, ry, rz]);
        const n = S.fbm(S.smichej(r.semeno, 1), 4), amp = Sz * (0.04 + 0.1 * p.drsnost), fr = 2.5 / Sz;
        const rezy = [];
        for (let i = 0; i < round(p.hranatost * 7); i++) {
          const u = r.mezi(0, 2 * PI), v = r.mezi(-1, 1), d = [cos(u) * Math.sqrt(1 - v * v), v, sin(u) * Math.sqrt(1 - v * v)];
          rezy.push(rovina([d[0] * rx * r.mezi(0.55, 0.85), d[1] * ry * r.mezi(0.55, 0.85), d[2] * rz * r.mezi(0.55, 0.85)], d));
        }
        const g = f;
        f = (x, y, z) => { let d = g(x, y, z) + amp * n(x * fr, y * fr, z * fr); for (const q of rezy) d = smax(d, q(x, y, z), Sz * 0.02); return d; };
        const m = max(rx, ry, rz) + amp * 1.6;
        return { f, obal: { min: [-m, -m, -m], max: [m, m, m] } };
      },
    },
    organicky: {
      nazev: 'Organický tvar', ikona: '🫧', soumerny: false, popis: 'Splynulé koule (metaballs) – abstraktní socha, oblak, figurka',
      parametry: [
        { id: 'velikost', nazev: 'Velikost (mm)', min: 20, max: 150, krok: 1, vych: 60, nahodne: false },
        { id: 'koule', nazev: 'Počet koulí', min: 3, max: 12, krok: 1, vych: 6 },
        { id: 'hladkost', nazev: 'Splynutí', min: 0.1, max: 1, krok: 0.01, vych: 0.5 },
        { id: 'rozptyl', nazev: 'Rozptyl', min: 0.3, max: 1, krok: 0.01, vych: 0.6 },
        { id: 'sum', nazev: 'Zvlnění povrchu', min: 0, max: 1, krok: 0.01, vych: 0.2 },
      ],
      tvar(p, r) {
        const Sz = p.velikost, sp = [];
        for (let i = 0; i < round(p.koule); i++) {
          const rr = Sz * r.mezi(0.12, 0.26), c = [r.mezi(-1, 1), r.mezi(-1, 1), r.mezi(-1, 1)].map(v => v * Sz * 0.28 * p.rozptyl);
          sp.push(koule(c, rr));
        }
        const g = sjed(Sz * 0.25 * p.hladkost, ...sp), n = S.fbm(S.smichej(r.semeno, 2), 3), amp = Sz * 0.05 * p.sum, fr = 3 / Sz;
        const m = Sz * (0.28 * p.rozptyl + 0.3) + amp * 1.6;
        return { f: (x, y, z) => g(x, y, z) + amp * n(x * fr, y * fr, z * fr), obal: { min: [-m, -m, -m], max: [m, m, m] } };
      },
    },
    kmen: {
      nazev: 'Kmen', ikona: '🪵', soumerny: false, popis: 'Pahýl stromu s kořeny, suky a kůrou',
      parametry: [
        { id: 'vyska', nazev: 'Výška (mm)', min: 30, max: 160, krok: 1, vych: 70, nahodne: false },
        { id: 'tloustka', nazev: 'Tloušťka', min: 0.6, max: 1.5, krok: 0.01, vych: 1 },
        { id: 'vetve', nazev: 'Větve', min: 0, max: 3, krok: 1, vych: 1 },
        { id: 'koreny', nazev: 'Kořeny', min: 0, max: 7, krok: 1, vych: 4 },
        { id: 'suky', nazev: 'Suky', min: 0, max: 1, krok: 0.01, vych: 0.4 },
        { id: 'kura', nazev: 'Kůra', min: 0, max: 1, krok: 0.01, vych: 0.5 },
      ],
      tvar(p, r) {
        const H = p.vyska, R0 = 0.17 * H * p.tloustka, sp = [], ohyb = [r.mezi(-0.08, 0.08) * H, r.mezi(-0.08, 0.08) * H];
        sp.push(kapsle([0, 0, 0], [ohyb[0], H * 0.55, ohyb[1]], R0, R0 * 0.8), kapsle([ohyb[0], H * 0.55, ohyb[1]], [ohyb[0] * 0.5, H, ohyb[1] * 0.5], R0 * 0.8, R0 * 0.7));
        for (let i = 0; i < p.koreny; i++) {
          const u = (i + r.mezi(-0.3, 0.3)) / p.koreny * 2 * PI, d = R0 * r.mezi(1.6, 2.4);
          sp.push(kapsle([0, H * 0.12, 0], [cos(u) * d, R0 * 0.1, sin(u) * d], R0 * 0.45, R0 * 0.12));
        }
        for (let i = 0; i < p.vetve; i++) {
          const u = r.mezi(0, 2 * PI), y = H * r.mezi(0.45, 0.85), L = H * r.mezi(0.2, 0.35);
          sp.push(kapsle([ohyb[0] * 0.8, y, ohyb[1] * 0.8], [cos(u) * L, y + L * 0.7, sin(u) * L], R0 * 0.38, R0 * 0.22));
        }
        for (let i = 0; i < round(p.suky * 6); i++) {
          const u = r.mezi(0, 2 * PI), y = H * r.mezi(0.2, 0.85);
          sp.push(koule([cos(u) * R0 * 0.85, y, sin(u) * R0 * 0.85], R0 * r.mezi(0.18, 0.3)));
        }
        const g = sjed(R0 * 0.35, ...sp), n = S.fbm(S.smichej(r.semeno, 3), 3), amp = R0 * 0.12 * p.kura, fr = 6 / H;
        const f = (x, y, z) => max(g(x, y, z) + amp * n(x * fr * 2, y * fr * 0.35, z * fr * 2), -y, y - H * 0.97);
        const m = R0 * 2.6 + H * 0.35;
        return { f, obal: { min: [-m, -0.01 * H, -m], max: [m, H * 1.3, m] } };
      },
    },
    ulita: {
      nazev: 'Ulita', ikona: '🐚', soumerny: false, popis: 'Spirálová ulita (logaritmická spirála)',
      parametry: [
        { id: 'velikost', nazev: 'Velikost (mm)', min: 20, max: 120, krok: 1, vych: 50, nahodne: false },
        { id: 'zavity', nazev: 'Závity', min: 2, max: 5, krok: 0.1, vych: 3.2 },
        { id: 'rust', nazev: 'Rozšiřování', min: 1.6, max: 2.6, krok: 0.01, vych: 2 },
        { id: 'stoupani', nazev: 'Výška závitů', min: 0, max: 1.4, krok: 0.01, vych: 0.7 },
        { id: 'zebra', nazev: 'Žebrování', min: 0, max: 1, krok: 0.01, vych: 0.3 },
      ],
      tvar(p, r) {
        // šroubovice: střed trubice (ρ cos θ, c (ρmax − ρ), ρ sin θ), ρ = a e^{bθ}, poloměr trubice k ρ tak, aby se závity dotýkaly
        const Sz = p.velikost, th = p.zavity * 2 * PI, G = p.rust, b = Math.log(G) / (2 * PI), rhoMax = Sz * 0.3, a = rhoMax / Math.exp(b * th);
        const k = (G - 1) / (G + 1) * 1.15, c = p.stoupani, seg = [];
        const bod = t => { const rho = a * Math.exp(b * t); return [rho * cos(t), c * (rhoMax - rho), rho * sin(t), rho * k]; };
        const dt = 0.3;
        for (let t = 0; t < th; t += dt) {
          const A = bod(t), B = bod(min(th, t + dt)), f = kapsle(A, B, A[3], B[3]);
          const st = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], dosah = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) / 2 + max(A[3], B[3]);
          seg.push({ f, st, dosah });
        }
        const kk = Sz * 0.02, zeb = Sz * 0.012 * p.zebra, nZ = 34;
        const f = (x, y, z) => {
          let d = Infinity;
          for (const q of seg) {
            const hr = Math.hypot(x - q.st[0], y - q.st[1], z - q.st[2]) - q.dosah;
            if (hr > d + kk) continue;        // úsek je daleko – nemůže výsledek změnit
            d = smin(d, q.f(x, y, z), kk);
          }
          return zeb ? d + zeb * cos(nZ * atan2(z, x)) : d;
        };
        const m = rhoMax * (1 + k) + 2, yMax = c * rhoMax + 2;
        return { f, obal: { min: [-m, -rhoMax * k - 2, -m], max: [m, yMax + rhoMax * k * 0.3, m] } };
      },
    },
    vaza: {
      nazev: 'Váza', ikona: '🏺', soumerny: true, popis: 'Rotační nádoba s náhodným profilem a žebry (plná – tisk ve „vázovém“ režimu)',
      parametry: [
        { id: 'vyska', nazev: 'Výška (mm)', min: 40, max: 250, krok: 1, vych: 120, nahodne: false },
        { id: 'sirka', nazev: 'Šířka', min: 0.25, max: 0.7, krok: 0.01, vych: 0.4 },
        { id: 'bricho', nazev: 'Bříško', min: 0, max: 1, krok: 0.01, vych: 0.5 },
        { id: 'hrdlo', nazev: 'Hrdlo', min: 0.3, max: 1, krok: 0.01, vych: 0.55 },
        { id: 'zebra', nazev: 'Žebra', min: 0, max: 16, krok: 2, vych: 8 },
        { id: 'hloubka', nazev: 'Hloubka žeber', min: 0, max: 1, krok: 0.01, vych: 0.3 },
        { id: 'zkrut', nazev: 'Zkroucení', min: -1, max: 1, krok: 0.01, vych: 0 },
      ],
      tvar(p, r) {
        const H = p.vyska, R = H * p.sirka / 2;
        const ys = [0, 0.18, r.mezi(0.3, 0.5), 0.72, 0.9, 1], rs = [0.62, 0.85, 0.75 + 0.45 * p.bricho, r.mezi(0.6, 0.85), 0.55 * p.hrdlo + 0.2, 0.6 * p.hrdlo + 0.25];
        const prof = y => {   // hladká interpolace (kosinová) mezi body profilu
          const t = max(0, min(1, y / H));
          let i = 0; while (i < ys.length - 2 && t > ys[i + 1]) i++;
          const u = (t - ys[i]) / (ys[i + 1] - ys[i]), w = (1 - cos(PI * u)) / 2;
          return R * (rs[i] + (rs[i + 1] - rs[i]) * w);
        };
        const nZ = round(p.zebra / 2) * 2, hl = 0.06 * p.hloubka, zk = p.zkrut * PI / H;
        const f = (x, y, z) => {
          const u = atan2(z, x) + zk * y, rr = prof(y) * (1 + (nZ ? hl * cos(nZ * u) : 0));
          return max((hypot(x, z) - rr) * 0.7, -y, y - H);
        };
        const m = R * (1.25 + 0.45 * p.bricho) * (1 + hl) + 1;
        // zkroucená žebra mají „závit“ – zrcadlově souměrná váza není
        return { f, obal: { min: [-m, -0.01 * H, -m], max: [m, H * 1.01, m] }, soumerny: !(nZ && hl && abs(zk) > 1e-9) };
      },
    },
    zvire: {
      nazev: 'Zvířecí hlava', ikona: '🐱', soumerny: true, popis: 'Hlava kočky, psa, koně, medvěda nebo králíka – lebka, čenich, uši, oči, krk',
      parametry: [
        { id: 'styl', nazev: 'Zvíře', typ: 'volba', volby: [['kocka', 'Kočka', '🐱'], ['pes', 'Pes', '🐶'], ['kun', 'Kůň', '🐴'], ['medved', 'Medvěd', '🐻'], ['kralik', 'Králík', '🐰']], vych: 'kocka', nahodne: false },
        { id: 'velikost', nazev: 'Délka hlavy (mm)', min: 30, max: 160, krok: 1, vych: 60, nahodne: false },
        { id: 'cenich', nazev: 'Čenich', min: 0.7, max: 1.4, krok: 0.01, vych: 1 },
        { id: 'lebka', nazev: 'Šířka lebky', min: 0.85, max: 1.2, krok: 0.01, vych: 1 },
        { id: 'usi', nazev: 'Uši', min: 0.7, max: 1.5, krok: 0.01, vych: 1 },
        { id: 'klapky', nazev: 'Uši sklopené', min: 0, max: 1, krok: 0.01, vych: 0.2 },
        { id: 'oci', nazev: 'Oči', min: 0.7, max: 1.4, krok: 0.01, vych: 1 },
        { id: 'krk', nazev: 'Krk', min: 0.4, max: 1.5, krok: 0.01, vych: 1 },
        { id: 'srst', nazev: 'Srst (zvlnění)', min: 0, max: 1, krok: 0.01, vych: 0.2 },
      ],
      tvar(p, r) {
        // délka hlavy L (zátylek → špička čenichu); předek míří k +Z
        const L = p.velikost, d = p.styl, sl = p.lebka, c = p.cenich, ue = p.usi, oc = p.oci, sp = [];
        const D = {   // lebka [šířka, výška, hloubka], čenich [délka, r1, r2, pokles], uši [druh, délka, šířka], oči z, krk
          kocka: { lb: [0.4, 0.36, 0.38], ce: [0.13, 0.16, 0.13, 0.1], us: ['spic', 0.3, 0.16], oz: 0.2, kr: 0.19 },
          pes: { lb: [0.3, 0.28, 0.34], ce: [0.55, 0.14, 0.11, 0.04], us: ['spic', 0.32, 0.13], oz: 0.15, kr: 0.2 },
          kun: { lb: [0.22, 0.26, 0.32], ce: [0.72, 0.15, 0.13, 0.2], us: ['spic', 0.22, 0.07], oz: 0.05, kr: 0.17 },
          medved: { lb: [0.44, 0.36, 0.38], ce: [0.32, 0.18, 0.13, 0.1], us: ['kul', 0.13, 0.13], oz: 0.18, kr: 0.26 },
          kralik: { lb: [0.3, 0.3, 0.34], ce: [0.2, 0.15, 0.13, 0.08], us: ['dlouhe', 0.7, 0.11], oz: 0.15, kr: 0.17 },
        }[d] || {};
        const z0 = -0.4 * L, lz = z0 + D.lb[2] * L;             // střed lebky
        sp.push(elipsoid([0, 0, lz], [D.lb[0] * L * sl, D.lb[1] * L, D.lb[2] * L]));
        // čenich od přední části lebky dopředu a dolů
        const cz0 = lz + D.lb[2] * L * 0.55, cz1 = cz0 + D.ce[0] * L * c, cy1 = -D.ce[3] * L - D.lb[1] * L * 0.25;
        sp.push(kapsle([0, -D.lb[1] * L * 0.2, cz0], [0, cy1, cz1], D.ce[1] * L * sl, D.ce[2] * L));
        sp.push(kapsle([0, -D.lb[1] * L * 0.45, cz0 - 0.05 * L], [0, cy1 - D.ce[2] * L * 0.6, cz1 - D.ce[2] * L * 0.7], D.ce[1] * L * 0.7, D.ce[2] * L * 0.6));   // spodní čelist
        // nos: čumák / nosní polštářek
        sp.push(elipsoid([0, cy1 + D.ce[2] * L * 0.55, cz1 + D.ce[2] * L * 0.55], [D.ce[2] * L * (d === 'kun' ? 0.9 : 0.55), D.ce[2] * L * 0.45, D.ce[2] * L * 0.4]));
        // lícní kosti, nadočnicové oblouky
        sp.push(zrcadloX(elipsoid([D.lb[0] * L * sl * 0.6, -D.lb[1] * L * 0.15, cz0 - 0.04 * L], [0.1 * L, 0.08 * L, 0.1 * L])));
        // uši
        const ux = D.lb[0] * L * sl * 0.6, uy = D.lb[1] * L * 0.75, uz = lz - 0.02 * L, kl = p.klapky;
        let usiX = ux + 0.2 * L, usiY = uy + 0.2 * L;      // dosah uší pro obal mřížky
        if (D.us[0] === 'kul') sp.push(zrcadloX(elipsoid([ux * 1.1, uy, uz], [D.us[2] * L * ue, D.us[1] * L * ue, 0.05 * L])));
        else {
          const dl = D.us[1] * L * ue, sx = (D.us[0] === 'dlouhe' ? 0.15 : 0.45) + kl * 0.9, sy = 1 - kl * 1.2;
          const kon = [ux + dl * sx, uy + dl * Math.max(-0.4, sy), uz - dl * (0.15 + kl * 0.2)];
          sp.push(zrcadloX(kapsle([ux, uy * 0.85, uz], kon, D.us[2] * L * ue, D.us[0] === 'dlouhe' ? D.us[2] * L * 0.6 : 0.015 * L)));
          usiX = Math.max(usiX, kon[0] + D.us[2] * L * ue + 0.05 * L); usiY = Math.max(usiY, kon[1] + D.us[2] * L * ue + 0.05 * L);
        }
        // krk dozadu dolů
        const kd = 0.32 * L * p.krk;
        sp.push(kapsle([0, -0.05 * L, lz - 0.05 * L], [0, -0.25 * L - kd * 0.8, lz - 0.1 * L - kd * (d === 'kun' ? 0.6 : 0.35)], D.kr * L, D.kr * L * 1.1));
        let f = sjed(0.06 * L, ...sp);
        // oční jamky a bulvy
        // oči: jamka na povrchu lebky (natočená do strany podle druhu), bulva zapuštěná v ní
        const ex = D.lb[0] * L * sl * (0.5 + D.oz), ey = D.lb[1] * L * 0.18, ez = lz + D.lb[2] * L * (0.72 - D.oz * 0.6), er = 0.065 * L * oc;
        f = odecti(0.02 * L, f, zrcadloX(koule([ex, ey, ez], er * 1.05)));
        // nozdry
        f = odecti(0.01 * L, f, zrcadloX(koule([D.ce[2] * L * 0.3, cy1 + D.ce[2] * L * 0.6, cz1 + D.ce[2] * L * 0.85], D.ce[2] * L * 0.18)));
        const oko = zrcadloX(koule([ex - er * 0.25, ey, ez - er * 0.45], er * 0.78)), g = f;
        f = (x, y, z) => smin(g(x, y, z), oko(x, y, z), 0.006 * L);
        if (p.srst > 0.02) { const n = S.fbm(S.smichej(r.semeno, 21), 3), h = f; f = (x, y, z) => h(x, y, z) + 0.012 * L * p.srst * n(abs(x) * 8 / L, y * 8 / L, z * 8 / L); }
        const dno = -0.25 * L - kd * 0.8 - D.kr * L * 0.3, h = f;
        const sx = Math.max(D.lb[0] * L * sl + 0.15 * L, usiX);
        return { f: (x, y, z) => max(h(x, y, z), dno - y), obal: { min: [-sx, dno - 0.02 * L, z0 - 0.6 * L * p.krk - 0.1 * L], max: [sx, Math.max(0.45 * L, usiY), cz1 + 0.2 * L] } };
      },
    },
    ruka: {
      nazev: 'Ruka', ikona: '✋', soumerny: false, popis: 'Dlaň s článkovanými prsty – otevřená, pěst, úchop, ukazuje; levá i pravá',
      parametry: [
        { id: 'styl', nazev: 'Poloha', typ: 'volba', volby: [['otevrena', 'Otevřená', '🖐️'], ['pest', 'Pěst', '✊'], ['uchop', 'Úchop', '🤏'], ['ukazuje', 'Ukazuje', '☝️']], vych: 'otevrena', nahodne: false },
        { id: 'velikost', nazev: 'Délka ruky (mm)', min: 30, max: 220, krok: 1, vych: 80, nahodne: false },
        { id: 'leva', nazev: 'Levá ruka', typ: 'prepinac', vych: false, nahodne: false },
        { id: 'sirka', nazev: 'Šířka dlaně', min: 0.8, max: 1.25, krok: 0.01, vych: 1 },
        { id: 'prsty', nazev: 'Délka prstů', min: 0.8, max: 1.25, krok: 0.01, vych: 1 },
        { id: 'tloustka', nazev: 'Tloušťka prstů', min: 0.75, max: 1.35, krok: 0.01, vych: 1 },
        { id: 'roztazeni', nazev: 'Roztažení prstů', min: 0, max: 1, krok: 0.01, vych: 0.3 },
        { id: 'zapesti', nazev: 'Zápěstí', min: 0, max: 1, krok: 0.01, vych: 0.5 },
      ],
      tvar(p, r) {
        // zápěstí dole (y = 0), prsty nahoru, dlaň k +Z; L = délka dlaně (celá ruka ≈ 1,9 L)
        const L = p.velikost / 1.9, W = 0.9 * L * p.sirka, t = p.tloustka, poz = p.styl, sp = [];
        sp.push(elipsoid([0, 0.5 * L, 0], [W * 0.5, 0.55 * L, 0.14 * L * t]));
        sp.push(elipsoid([W * 0.28, 0.32 * L, 0.04 * L], [0.22 * L, 0.3 * L, 0.12 * L]));      // bříško palce
        // ohyb článků (stupně): [kořen, střed, špička] pro prsty 0–3 (ukazovák → malík)
        const OHYB = { otevrena: [[8, 6, 4]], pest: [[85, 100, 70]], uchop: [[45, 55, 40]], ukazuje: [[4, 4, 2], [85, 100, 70]] }[poz];
        const delky = [0.92, 1, 0.95, 0.74], fl = 0.95 * L * p.prsty;
        for (let i = 0; i < 4; i++) {
          const u = OHYB[Math.min(i, OHYB.length - 1)], x0 = W * (0.36 - i * 0.24), roz = (i - 1.5) * 0.1 * p.roztazeni;
          let a = [x0, 1.0 * L, 0], smer = [Math.sin(roz), Math.cos(roz), 0], ohyb = 0;
          const clanky = [0.45, 0.3, 0.25].map(k => k * fl * delky[i]), rr = [0.11, 0.095, 0.085].map(k => k * L * t * (i === 3 ? 0.85 : 1));
          for (let j = 0; j < 3; j++) {
            ohyb += u[j] * PI / 180;
            const dir = [smer[0] * Math.cos(ohyb), smer[1] * Math.cos(ohyb), Math.sin(ohyb)], b = [a[0] + dir[0] * clanky[j], a[1] + dir[1] * clanky[j], a[2] + dir[2] * clanky[j]];
            sp.push(kapsle(a, b, rr[j], j === 2 ? rr[j] * 0.85 : rr[j + 1] || rr[j]));
            a = b;
          }
        }
        // palec: ze strany dlaně ven a nahoru; v pěsti přes prsty, v úchopu proti nim
        const P0 = [W * 0.42, 0.22 * L, 0.06 * L], PDIR = { otevrena: [[0.75, 0.66, 0.1], [0.6, 0.8, 0.1]], pest: [[0.3, 0.6, 0.75], [-0.7, 0.3, 0.6]], uchop: [[0.35, 0.7, 0.62], [-0.1, 0.75, 0.65]], ukazuje: [[0.3, 0.6, 0.75], [-0.7, 0.3, 0.6]] }[poz];
        let a = P0;
        for (let j = 0; j < 2; j++) {
          const d = PDIR[j], n = Math.hypot(...d), ln = [0.42, 0.32][j] * L * p.prsty, b = [a[0] + d[0] / n * ln, a[1] + d[1] / n * ln, a[2] + d[2] / n * ln];
          sp.push(kapsle(a, b, [0.13, 0.11][j] * L * t, [0.11, 0.095][j] * L * t)); a = b;
        }
        // zápěstí
        const zl = 0.25 * L + 0.5 * L * p.zapesti;
        sp.push(kapsle([0, 0.1 * L, 0], [0, -zl, -0.02 * L], 0.3 * L, 0.27 * L));
        const g = sjed(0.05 * L, ...sp), lev = p.leva ? -1 : 1, dno = -zl;
        const f = (x, y, z) => max(g(x * lev, y, z), dno - y);
        const m = 1.2 * L;
        return { f, obal: { min: [-m, dno - 0.05 * L, -0.9 * L], max: [m, 2.1 * L, 1.0 * L] } };
      },
    },
    chodidlo: {
      nazev: 'Chodidlo', ikona: '🦶', soumerny: false, popis: 'Bosé chodidlo s patou, klenbou, prsty a kotníkem',
      parametry: [
        { id: 'velikost', nazev: 'Délka chodidla (mm)', min: 30, max: 300, krok: 1, vych: 90, nahodne: false },
        { id: 'leva', nazev: 'Levé chodidlo', typ: 'prepinac', vych: false, nahodne: false },
        { id: 'sirka', nazev: 'Šířka', min: 0.8, max: 1.3, krok: 0.01, vych: 1 },
        { id: 'klenba', nazev: 'Klenba', min: 0, max: 1, krok: 0.01, vych: 0.5 },
        { id: 'prsty', nazev: 'Prsty', min: 0.7, max: 1.3, krok: 0.01, vych: 1 },
        { id: 'kotnik', nazev: 'Výška nad kotníkem', min: 0.15, max: 0.8, krok: 0.01, vych: 0.35 },
      ],
      tvar(p, r) {
        // pravé chodidlo: chodidlo na podložce (y = 0), prsty k +Z, vnitřní strana (palec) k −X
        const L = p.velikost, W = 0.38 * L * p.sirka, sp = [];
        sp.push(elipsoid([0, 0.1 * L, -0.33 * L], [0.17 * L, 0.12 * L, 0.17 * L]));                       // pata
        sp.push(kapsle([0, 0.11 * L, -0.3 * L], [-0.02 * L, 0.08 * L, 0.18 * L], 0.12 * L, 0.11 * L));   // tělo
        sp.push(elipsoid([0, 0.06 * L, 0.2 * L], [W * 0.55, 0.07 * L, 0.11 * L]));                        // přednoží (bříška)
        sp.push(kapsle([0, 0.2 * L, -0.25 * L], [0.01 * L, 0.18 * L + p.kotnik * L, -0.3 * L], 0.12 * L, 0.11 * L));   // kotník a lýtko
        sp.push(zrcadloX(koule([0.12 * L, 0.2 * L, -0.25 * L], 0.05 * L)));                              // kotníky
        // prsty: palec největší, malík nejmenší, podél oblouku
        const DL = [0.17, 0.12, 0.11, 0.095, 0.08], RR = [0.055, 0.037, 0.034, 0.031, 0.028];
        for (let i = 0; i < 5; i++) {
          const x = -W * 0.42 + i * W * 0.22, z0 = 0.27 * L - i * i * 0.008 * L, ln = DL[i] * L * p.prsty;
          sp.push(kapsle([x, 0.045 * L, z0], [x + (i - 1) * 0.008 * L, 0.035 * L, z0 + ln], RR[i] * L, RR[i] * L * 0.85));
        }
        let g = sjed(0.04 * L, ...sp);
        // klenba: na vnitřní straně se spodek zvedne
        if (p.klenba > 0.02) { const kl = elipsoid([-0.1 * L, 0, -0.04 * L], [0.1 * L, 0.03 * L + 0.05 * L * p.klenba, 0.2 * L]), h = g; g = (x, y, z) => smax(h(x, y, z), -kl(x, y, z), 0.03 * L); }
        const lev = p.leva ? -1 : 1, vys = 0.18 * L + p.kotnik * L;
        const f = (x, y, z) => max(g(x * lev, y, z), -y, y - vys);
        return { f, obal: { min: [-0.45 * L, -0.01 * L, -0.55 * L], max: [0.45 * L, vys + 0.01 * L, 0.55 * L] } };
      },
    },
    postava: {
      nazev: 'Postava', ikona: '🧍', soumerny: true, popis: 'Celá postava podle proporcí v „hlavách“ – stoj, krok nebo sed na podstavci',
      parametry: [
        { id: 'styl', nazev: 'Styl', typ: 'volba', volby: [['realisticka', 'Realistická', '🧍'], ['stylizovana', 'Stylizovaná', '🙆'], ['figurka', 'Figurka', '🧸']], vych: 'realisticka', nahodne: false },
        { id: 'postoj', nazev: 'Postoj', typ: 'volba', volby: [['stoj', 'stoj'], ['krok', 'krok'], ['sed', 'sed']], vych: 'stoj', nahodne: false },
        { id: 'velikost', nazev: 'Výška postavy ve stoji (mm)', min: 40, max: 300, krok: 1, vych: 120, nahodne: false },
        { id: 'muz', nazev: 'Žena ↔ muž', min: 0, max: 1, krok: 0.01, vych: 0.5 },
        { id: 'ramena', nazev: 'Ramena', min: 0.8, max: 1.3, krok: 0.01, vych: 1 },
        { id: 'boky', nazev: 'Boky', min: 0.8, max: 1.3, krok: 0.01, vych: 1 },
        { id: 'svaly', nazev: 'Silné končetiny', min: 0.8, max: 1.4, krok: 0.01, vych: 1 },
        { id: 'ruce', nazev: 'Ruce od těla', min: 0, max: 1, krok: 0.01, vych: 0.2 },
      ],
      tvar(p, r) {
        const H = p.velikost, styl = p.styl, hlav = styl === 'figurka' ? 4.2 : styl === 'stylizovana' ? 6.2 : 7.5;
        const u = H / hlav, kh = styl === 'figurka' ? 1.15 : 1, tl = p.svaly * (styl === 'figurka' ? 1.35 : 1), m = p.muz;
        const ram = (0.78 + 0.2 * m) * p.ramena, bok = (0.62 + 0.12 * (1 - m)) * p.boky, sp = [];
        // svislé polohy ve stoji (y od podložky) v hlavách od temene – figurka má kratší trup, ruce i nohy
        const O = styl === 'figurka' ? { ram: 1.2, hrud: 1.55, pas: 1.9, pan: 2.25, kyc: 2.45, nad: 0.8, pre: 0.65, ruka: 0.22 }
          : { ram: 1.45, hrud: 2, pas: 2.8, pan: 3.45, kyc: 3.7, nad: 1.45, pre: 1.2, ruka: 0.33 };
        const yHl = H - 0.5 * u, yRam = H - O.ram * u, yHrud = H - O.hrud * u, yPas = H - O.pas * u, yPan = H - O.pan * u, yKyc = H - O.kyc * u;
        const noha = yKyc - 0.12 * u, stehno = noha * 0.52, lytko = noha * 0.48;
        const postoj = p.postoj, sed = postoj === 'sed';
        const dy = sed ? -(stehno - 0.05 * u) : 0;            // vsedě je trup níž o délku stehna
        const Y = y => y + dy;
        // hlava: základní hmoty z generátoru hlavy (bez krku)
        const hp = Object.assign(vychozi('hlava'), { velikost: u * kh * 1.05, styl: styl === 'realisticka' ? 'realisticka' : 'stylizovana', jenZaklad: true, muz: m });
        const hl = hlavaSdf(hp, r, false);
        sp.push((x, y, z) => hl(x, y - Y(yHl), z));
        sp.push(kapsle([0, Y(yHl - 0.45 * u), -0.05 * u], [0, Y(yRam + 0.05 * u), -0.05 * u], 0.17 * u * tl, 0.19 * u * tl));                 // krk
        sp.push(elipsoid([0, Y(yHrud), 0], [ram * u * 0.95, (O.pas - O.ram) * 0.55 * u, 0.42 * u]));                                       // hrudník
        sp.push(kapsle([0, Y(yHrud - 0.3 * u), 0], [0, Y(yPan + 0.1 * u), 0.02 * u], 0.5 * u * (0.9 + 0.1 * m), bok * u * 0.8));            // břicho
        sp.push(elipsoid([0, Y(yPan), 0], [bok * u, (O.kyc - O.pas) * 0.6 * u, 0.4 * u]));                                                 // pánev
        sp.push(zrcadloX(koule([ram * u * 0.95, Y(yRam), 0], 0.2 * u * p.svaly)));                                                            // ramenní klouby
        // ruce: nadloktí, předloktí, dlaň
        const rx = ram * u, ru = (0.06 + 0.25 * p.ruce), nad = O.nad * u, pre = O.pre * u, dl = O.ruka * u;
        if (sed) {
          const L1 = [rx + 0.1 * u, Y(yRam) - nad * 0.85, 0.35 * u], L2 = [rx * 0.75, Y(yKyc) + 0.25 * u, 0.35 * u + pre * 0.95];
          sp.push(zrcadloX(kapsle([rx, Y(yRam), 0], L1, 0.17 * u * tl, 0.13 * u * tl)), zrcadloX(kapsle(L1, L2, 0.13 * u * tl, 0.1 * u * tl)), zrcadloX(elipsoid([L2[0], L2[1] - 0.05 * u, L2[2] + dl * 0.75], [0.1 * u, 0.09 * u, dl * 0.9])));
        } else {
          const L1 = [rx + Math.sin(ru) * nad, Y(yRam) - Math.cos(ru) * nad, 0.03 * u], L2 = [L1[0] + Math.sin(ru * 0.8) * pre, L1[1] - Math.cos(ru * 0.8) * pre, 0.12 * u];
          sp.push(zrcadloX(kapsle([rx, Y(yRam), 0], L1, 0.17 * u * tl, 0.13 * u * tl)), zrcadloX(kapsle(L1, L2, 0.13 * u * tl, 0.1 * u * tl)), zrcadloX(elipsoid([L2[0], L2[1] - dl * 0.9, L2[2]], [0.09 * u, dl, 0.13 * u])));
        }
        // nohy
        const kx = bok * u * 0.55, rs = 0.27 * u * tl, rl = 0.18 * u * tl;
        const noha1 = (sx, kyc, koleno, kot) => {
          sp.push(kapsle(kyc, koleno, rs, rl * 1.05), kapsle(koleno, kot, rl, rl * 0.7));
          sp.push(elipsoid([kot[0], 0.12 * u, kot[2] + 0.35 * u], [0.15 * u * tl, 0.12 * u, 0.5 * u]));   // chodidlo na podložce
        };
        let soumerny = true;
        if (sed) {
          const kyc = [kx, Y(yKyc), 0], kol = [kx, Y(yKyc), stehno], kot = [kx, 0.2 * u, stehno + 0.08 * u];
          sp.push(zrcadloX((x, y, z) => min(kapsle(kyc, kol, rs, rl * 1.05)(x, y, z), kapsle(kol, kot, rl, rl * 0.7)(x, y, z), elipsoid([kot[0], 0.12 * u, kot[2] + 0.35 * u], [0.15 * u * tl, 0.12 * u, 0.5 * u])(x, y, z))));
          sp.push(kvadr([0, (Y(yKyc) - 0.3 * u) / 2, -0.1 * u], [bok * u * 2.4, Y(yKyc) - 0.3 * u, stehno * 1.2], 0.05 * u));     // podstavec / lavička
        } else if (postoj === 'krok') {
          soumerny = false;
          for (const [sx, uhel] of [[1, 0.32], [-1, -0.28]]) {
            const kyc = [sx * kx, yKyc, 0], kol = [sx * kx, yKyc - Math.cos(uhel) * stehno, Math.sin(uhel) * stehno];
            const kot = [sx * kx, kol[1] - Math.cos(uhel * 0.6) * lytko, kol[2] + Math.sin(uhel * 0.6) * lytko];
            const posun = kot[1] - 0.2 * u;
            noha1(sx, kyc, kol, [kot[0], kot[1] - posun, kot[2]]);
          }
        } else {
          const kyc = [kx, yKyc, 0], kol = [kx * 0.95, yKyc - stehno, 0.03 * u], kot = [kx * 0.9, 0.2 * u, 0];
          sp.push(zrcadloX((x, y, z) => min(kapsle(kyc, kol, rs, rl * 1.05)(x, y, z), kapsle(kol, kot, rl, rl * 0.7)(x, y, z), elipsoid([kot[0], 0.12 * u, kot[2] + 0.35 * u], [0.15 * u * tl, 0.12 * u, 0.5 * u])(x, y, z))));
        }
        const g = sjed(0.12 * u, ...sp), w = max(ram * u + (sed ? 0.6 : 1.6) * u * (0.3 + p.ruce), bok * u * 1.3) + 0.4 * u;
        return { f: (x, y, z) => max(g(x, y, z), -y), obal: { min: [-w, -0.01 * u, -1.6 * u], max: [w, Y(H) + 0.3 * u, 2.6 * u] }, soumerny };
      },
    },
  };

  /* ---------- parametry ---------- */
  function vychozi(druh) { const o = {}; for (const q of DRUHY[druh].parametry) o[q.id] = q.vych; return o; }
  /** Náhodné parametry ze semínka; zamčené (a nenáhodné) se převezmou z puvodni. */
  function nahodne(druh, semeno, zamky = {}, puvodni = null) {
    const r = S.rng(S.smichej(semeno, 101)), base = Object.assign(vychozi(druh), puvodni || {}), o = {};
    for (const q of DRUHY[druh].parametry) {
      const nah = q.nahodne !== false && !zamky[q.id];
      let v;
      if (q.typ === 'volba') v = q.volby[Math.floor(r() * q.volby.length)][0];
      else if (q.typ === 'prepinac') v = r() < 0.5;
      else { const raw = q.min + (q.max - q.min) * r(); v = round(raw / q.krok) * q.krok; v = +v.toFixed(4); }
      o[q.id] = nah ? v : base[q.id];
    }
    return o;
  }
  /** Podobné: malá odchylka od zadaných parametrů (k = pořadí varianty). */
  function podobne(druh, p, semeno, k, zamky = {}) {
    const r = S.rng(S.smichej(semeno, 1000 + k)), o = Object.assign({}, p);
    for (const q of DRUHY[druh].parametry) {
      if (q.nahodne === false || zamky[q.id] || q.typ) continue;
      const v = p[q.id] + (r() - 0.5) * 0.25 * (q.max - q.min);
      o[q.id] = +max(q.min, min(q.max, round(v / q.krok) * q.krok)).toFixed(4);
    }
    return o;
  }

  /** SDF tvaru: {f, obal, soumerny}. Struktura (náhodné rozmístění) se bere ze semínka. */
  function tvar(druh, p, semeno) {
    const d = DRUHY[druh], r = S.rng(S.smichej(semeno, 202)); r.semeno = semeno;
    const t = d.tvar(Object.assign(vychozi(druh), p), r);
    t.soumerny = d.soumerny && t.soumerny !== false;
    return t;
  }

  /** Vrcholy k povrchu SDF (Newton) + tangenciální vyrovnání. */
  function vyrovnejSdf(s, f, kol, h) {
    const P = s.poz, N = s.nor, nb = new Int32Array(4096), nova = new Float32Array(s.nV * 3), e = h * 0.05;
    const promitni = i => {
      for (let k = 0; k < 3; k++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], d = f(x, y, z);
        if (abs(d) < h * 1e-4) break;
        let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
        const g2 = gx * gx + gy * gy + gz * gz; if (g2 < 1e-20) break;
        const sk = d * 2 * e / g2; if (abs(sk) * Math.sqrt(g2) / (2 * e) > h) break;     // daleko → nechat
        P[i * 3] = x - gx * sk; P[i * 3 + 1] = y - gy * sk; P[i * 3 + 2] = z - gz * sk;
      }
    };
    for (let it = 0; it < kol; it++) {
      s.normaly();
      for (let i = 0; i < s.nV; i++) {
        const c = s.sousede(i, nb), o = i * 3; let x = 0, y = 0, z = 0;
        if (!c) { nova[o] = P[o]; nova[o + 1] = P[o + 1]; nova[o + 2] = P[o + 2]; continue; }
        for (let q = 0; q < c; q++) { const o2 = nb[q] * 3; x += P[o2]; y += P[o2 + 1]; z += P[o2 + 2]; }
        x = x / c - P[o]; y = y / c - P[o + 1]; z = z / c - P[o + 2];
        const dn = x * N[o] + y * N[o + 1] + z * N[o + 2];
        nova[o] = P[o] + (x - dn * N[o]) * 0.5; nova[o + 1] = P[o + 1] + (y - dn * N[o + 1]) * 0.5; nova[o + 2] = P[o + 2] + (z - dn * N[o + 2]) * 0.5;
      }
      P.set(nova.subarray(0, s.nV * 3));
      for (let i = 0; i < s.nV; i++) promitni(i);
    }
    s.normaly();
  }

  /**
   * Vygeneruje síť. hustota = počet buněk mřížky přes největší rozměr (náhled ~40, hrubě 90, středně 140, jemně 200).
   * Souměrné druhy: mřížka souměrná kolem x = 0 → síť přesně souměrná.
   */
  /**
   * Pojistka obalu: tvar nesmí přesahovat stěny obalu (uřízl by se, na straně min i s dírou). Stěny se navzorkují
   * a kde je tvar (f < 0), obal se na té straně zvětší. Vrátí true, když se obal změnil.
   */
  function rozsirObal(f, o, soumerny) {
    let zmena = false;
    for (let kolo = 0; kolo < 6; kolo++) {
      const ext = max(o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]), d = ext / 90, pridej = ext * 0.08;
      let ven = false;
      for (let a = 0; a < 3; a++) for (const strana of ['min', 'max']) {
        const u = (a + 1) % 3, w = (a + 2) % 3, nu = Math.ceil((o.max[u] - o.min[u]) / d), nw = Math.ceil((o.max[w] - o.min[w]) / d), q = [0, 0, 0];
        let pres = false;
        for (let j = 0; j <= nu && !pres; j++) for (let k = 0; k <= nw; k++) {
          q[a] = o[strana][a]; q[u] = o.min[u] + (o.max[u] - o.min[u]) * j / nu; q[w] = o.min[w] + (o.max[w] - o.min[w]) * k / nw;
          if (f(q[0], q[1], q[2]) < 0) { pres = true; break; }
        }
        if (pres) { o[strana][a] += strana === 'min' ? -pridej : pridej; ven = zmena = true; }
      }
      if (soumerny) { const m = max(abs(o.min[0]), abs(o.max[0])); o.min[0] = -m; o.max[0] = m; }
      if (!ven) break;
    }
    return zmena;
  }

  /** Těsný obal: navzorkovat hrubě (40³) a obal zúžit na oblast, kde tvar je (malé doplňky ve velkém obalu hlavy). */
  function zuzObal(f, o, soumerny) {
    const n = 40, d = [0, 1, 2].map(j => (o.max[j] - o.min[j]) / n), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    const mez = Math.hypot(d[0], d[1], d[2]);
    for (let k = 0; k <= n; k++) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const x = o.min[0] + i * d[0], y = o.min[1] + j * d[1], z = o.min[2] + k * d[2];
      if (f(x, y, z) < mez) { if (x < mn[0]) mn[0] = x; if (y < mn[1]) mn[1] = y; if (z < mn[2]) mn[2] = z; if (x > mx[0]) mx[0] = x; if (y > mx[1]) mx[1] = y; if (z > mx[2]) mx[2] = z; }
    }
    if (!isFinite(mn[0])) return;
    for (let j = 0; j < 3; j++) { o.min[j] = max(o.min[j], mn[j] - 2 * d[j]); o.max[j] = min(o.max[j], mx[j] + 2 * d[j]); }
    if (soumerny) { const m = max(abs(o.min[0]), abs(o.max[0])); o.min[0] = -m; o.max[0] = m; }
    rozsirObal(f, o, soumerny);
  }

  function generuj(druh, p, semeno, hustota = 140, prubeh) {
    const t = tvar(druh, p, semeno), o = t.obal;
    if (t.soumerny) { const m = max(abs(o.min[0]), abs(o.max[0])); o.min[0] = -m; o.max[0] = m; }
    rozsirObal(t.f, o, t.soumerny);
    if (DRUHY[druh].tesnyObal) zuzObal(t.f, o, t.soumerny);
    const ext = max(o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]);
    let h = ext / hustota, s = null;
    // tenká stěna (maska, ulita) se při hrubé mřížce může sama dotknout → nemanifoldní/otevřená síť: zjemnit (až 2×)
    for (let pokus = 0; pokus < 3; pokus++) {
      s = SCH.remesh.situjBezpecne(posun => SCH.remesh.mrizkaZSdf(t.f, o, h, { symX: t.soumerny, hrube: true, posun }), t.soumerny);
      if (!s.nT || s.kontrola().uzavrena) break;
      h *= 0.75;
    }
    if (prubeh) prubeh(0.6);
    if (!s.nT) return s;
    vyrovnejSdf(s, t.f, hustota <= 50 ? 1 : 3, h);
    SCH.topologie.opravDegenerovane(s, null);
    SCH.topologie.kompaktuj(s, []);
    s.normaly();
    if (prubeh) prubeh(1);
    return s;
  }

  SCH.generator = { DRUHY, STYLY_HLAVY, vychozi, nahodne, podobne, tvar, generuj, vyrovnejSdf, rozsirObal };
})();
