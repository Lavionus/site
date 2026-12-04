/* Ohýbání drátu – tvar drátu bez DOM (běží i v node).
   Kanonický tvar = seznam úseků jako u CNC ohýbačky: [{L, uhel, r}] – rovný úsek L (podání, mm), pak ohyb o úhel (°, + vlevo / proti
   směru hodinek) s vnitřním poloměrem r (= poloměr kolíku / trnu). Osa drátu jde po poloměru R = r + Ø/2, neutrální vrstva po r + k·Ø.
   Vstupy: předlohy (S háček, ramínko, sponka, oko, cik-cak, srdce, spirála, trojúhelník, obdélník), lomená čára / SVG (body → úseky
   se zaoblením rohů a slučováním oblouků), jednotahový text (pantograf/pismo.js – tahy spojené do jednoho drátu), číselný seznam úseků.
   Výpočty: geometrie (středy ohybů = středy kolíků), rozvinutá délka po neutrální vrstvě, odpružení (pružně-plastický ohyb kruhového
   průřezu – integrace napětí), přeohnutí, průchod drátu kolíkem, zametání volného konce při ohybu (pořadí ohybů), samokřížení.
   Materiálové hodnoty drátů jsou typické – ověřit (12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const PISMO = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const TAU = 2 * Math.PI, rad = s => s * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const AKTUALIZACE = '12/2026';

  /** Dráty: E, G (MPa), mez kluzu σ (MPa), hustota (g/cm³), nejmenší vnitřní poloměr ohybu (násobek Ø). Typické – ověřit. */
  const DRATY = {
    pruzinova: { nazev: 'ocel pružinová (EN 10270-1)', E: 206000, G: 79300, sigma: 1500, hustota: 7.85, rmin: 1.5, barva: '#8E979F' },
    mekka: { nazev: 'ocel měkká (vázací drát)', E: 210000, G: 81000, sigma: 280, hustota: 7.85, rmin: 0.5, barva: '#6F777E' },
    nerez: { nazev: 'nerez 1.4301 (polotvrdá)', E: 193000, G: 70000, sigma: 600, hustota: 7.9, rmin: 1, barva: '#B4BCC4' },
    med: { nazev: 'měď (měkká)', E: 117000, G: 44000, sigma: 70, hustota: 8.96, rmin: 0.5, barva: '#9C5B43' },
    hlinik: { nazev: 'hliník (polotvrdý 1050)', E: 69000, G: 26000, sigma: 105, hustota: 2.7, rmin: 1, barva: '#A7B0B8' },
    mosaz: { nazev: 'mosaz CuZn37 (polotvrdá)', E: 105000, G: 37000, sigma: 350, hustota: 8.44, rmin: 1, barva: '#9E9468' },
  };

  /* ---------------- odpružení ---------------- */
  /** Ohybový moment kruhového průřezu Ø d při křivosti κ (pružně-plastický materiál) – numerická integrace přes výšku. */
  function moment(kappa, d, E, sigma, n = 400) {
    const a = d / 2;
    let M = 0;
    for (let i = 0; i < n; i++) {
      const y = -a + (i + 0.5) * d / n, b = 2 * Math.sqrt(Math.max(0, a * a - y * y));
      const s = Math.max(-sigma, Math.min(sigma, E * kappa * y));
      M += s * y * b * d / n;
    }
    return M;
  }
  /** Poměr odpružení K = úhel po uvolnění / úhel při ohybu (= R při ohybu / R po uvolnění) pro osu drátu R.
      Ruční zadání: procento ztraceného úhlu (z kalibračního vzorku). */
  function pomerOdpruzeni(R, d, mat, rucne) {
    if (Number.isFinite(rucne)) return Math.max(0.05, 1 - rucne / 100);
    const I = Math.PI * d ** 4 / 64, kappa = 1 / Math.max(R, 1e-6);
    const M = moment(kappa, d, mat.E, mat.sigma);
    return Math.max(0, 1 - M / (mat.E * I * kappa));
  }
  /** Přibližný vzorec pro malé x = R·σ/(E·d) (plně plastický průřez): K ≈ 1 − 32/(3π)·x. */
  const pomerPriblizne = (R, d, mat) => 1 - 32 / (3 * Math.PI) * R * mat.sigma / (mat.E * d);
  /** Úhel, o který se musí ohnout (přeohnutí), aby po odpružení zůstal úhel uhel. */
  function uhelOhybu(uhel, K) { return K > 0.02 ? uhel / K : uhel * 50; }
  /** Poloměr osy při ohybu, aby po odpružení vyšel poloměr osy Rf (navíjení na trn): Ri = Rf · K(Ri). Pevný bod. */
  function polomerNaTrn(Rf, d, mat, rucne) {
    let Ri = Rf;
    for (let i = 0; i < 60; i++) { const K = pomerOdpruzeni(Ri, d, mat, rucne); const n = Rf * Math.max(K, 0.05); if (Math.abs(n - Ri) < 1e-7) { Ri = n; break; } Ri = n; }
    return Ri;
  }

  /* ---------------- geometrie z úseků ---------------- */
  const tangenta = (uhel, r, d) => (r + d / 2) * Math.tan(rad(Math.abs(uhel)) / 2);
  /** Geometrie drátu: úseky → přímky a oblouky. Start v (x0, y0), směr smer0 (°).
      Vrací {segs, ohyby: [{i, c, r, R, uhel, s, phi0, phi1, a, b, smerPred, smerPo, vrchol, delka}], delka, osa, konec, smerKonec, uzavreny}. */
  function geometrie(useky, d, volby = {}) {
    const k = volby.k === undefined ? 0.5 : volby.k;
    let x = volby.x0 || 0, y = volby.y0 || 0, fi = rad(volby.smer0 || 0);
    const segs = [], ohyby = [];
    let delka = 0, osa = 0;
    useky.forEach((u, i) => {
      if (u.L > 1e-9) {
        const b = [x + u.L * Math.cos(fi), y + u.L * Math.sin(fi)];
        segs.push({ typ: 'l', a: [x, y], b, L: u.L, i }); x = b[0]; y = b[1];
        delka += u.L; osa += u.L;
      }
      if (Math.abs(u.uhel) > 1e-9) {
        const s = Math.sign(u.uhel), th = rad(Math.abs(u.uhel)), R = u.r + d / 2;
        const c = [x + s * R * Math.cos(fi + Math.PI / 2), y + s * R * Math.sin(fi + Math.PI / 2)];
        const phi0 = Math.atan2(y - c[1], x - c[0]), phi1 = phi0 + s * th;
        const a = [x, y], smerPred = fi;
        x = c[0] + R * Math.cos(phi1); y = c[1] + R * Math.sin(phi1); fi += s * th;
        const Rn = u.r + k * d, dl = Rn * th;
        const vrchol = Math.abs(u.uhel) < 179 ? [a[0] + Math.cos(smerPred) * R * Math.tan(th / 2), a[1] + Math.sin(smerPred) * R * Math.tan(th / 2)] : null;
        const o = { i, c, r: u.r, R, uhel: u.uhel, s, phi0, phi1, a, b: [x, y], smerPred, smerPo: fi, vrchol, delka: dl, osa: R * th };
        segs.push({ typ: 'o', c, R, phi0, phi1, s, a, b: [x, y], i, ohyb: ohyby.length });
        ohyby.push(o);
        delka += dl; osa += R * th;
      }
    });
    const zac = useky.length ? [volby.x0 || 0, volby.y0 || 0] : [0, 0];
    const uzavreny = useky.length > 1 && Math.hypot(x - zac[0], y - zac[1]) < Math.max(d, 0.5);
    return { segs, ohyby, delka, osa, konec: [x, y], smerKonec: fi, zacatek: zac, smerZacatek: rad(volby.smer0 || 0), uzavreny, d };
  }
  /** Lomená čára osy drátu (oblouky po nejvýš krok° / tětiva ~ 1 mm). Každý bod nese index segmentu. */
  function vzorkuj(g, krok = 6) {
    const B = [];
    const pridej = (p, si) => { const l = B[B.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > 1e-7) B.push([p[0], p[1], si]); };
    g.segs.forEach((s, si) => {
      if (s.typ === 'l') { pridej(s.a, si); pridej(s.b, si); return; }
      const dphi = s.phi1 - s.phi0, n = Math.max(2, Math.ceil(Math.abs(deg(dphi)) / krok), Math.ceil(Math.abs(dphi) * s.R / 1.2));
      for (let j = 0; j <= n; j++) { const f = s.phi0 + dphi * j / n; pridej([s.c[0] + s.R * Math.cos(f), s.c[1] + s.R * Math.sin(f)], si); }
    });
    if (!B.length) B.push([0, 0, -1]);
    return B;
  }
  function obalBodu(B) {
    const o = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of B) { o[0] = Math.min(o[0], p[0]); o[1] = Math.min(o[1], p[1]); o[2] = Math.max(o[2], p[0]); o[3] = Math.max(o[3], p[1]); }
    return o;
  }

  /* ---------------- body → úseky ---------------- */
  /** Lomená čára (vrcholy) → úseky: rohy zaoblené vnitřním poloměrem r (zmenší se, když se nevejde), sousední oblouky
      podobného poloměru bez rovného úseku se sloučí do jednoho ohybu (vzorkované křivky z SVG / předloh). Vrací {useky, x0, y0, smer0}. */
  function zBodu(body, r, d, volby = {}) {
    const P = [];
    for (const b of body || []) {
      if (!Array.isArray(b) || !Number.isFinite(b[0]) || !Number.isFinite(b[1])) continue;
      const l = P[P.length - 1];
      if (!l || Math.hypot(l[0] - b[0], l[1] - b[1]) > 1e-6) P.push([b[0], b[1]]);
    }
    if (P.length < 2) return { useky: [], x0: 0, y0: 0, smer0: 0 };
    const n = P.length, len = [], dir = [];
    for (let i = 0; i < n - 1; i++) { len.push(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1])); dir.push(Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0])); }
    const turn = [0];
    for (let i = 1; i < n - 1; i++) { let t = dir[i] - dir[i - 1]; while (t > Math.PI) t -= TAU; while (t < -Math.PI) t += TAU; turn.push(t); }
    turn.push(0);
    const R0 = r + d / 2, T = new Array(n).fill(0), Rv = new Array(n).fill(R0);
    for (let i = 1; i < n - 1; i++) {
      const th = Math.min(Math.abs(turn[i]), Math.PI * 0.9999);
      if (th < 1e-6) continue;
      const tg = Math.tan(th / 2);
      const lim = Math.min(i - 1 === 0 ? len[i - 1] : len[i - 1] / 2, i + 1 === n - 1 ? len[i] : len[i] / 2);
      // hladká křivka (vzorkovaná, malé lomy): největší poloměr, který se vejde = skutečné zakřivení
      let t = volby.hladke && th < rad(volby.hladke === true ? 30 : volby.hladke) ? lim : R0 * tg;
      if (t > lim) t = lim;
      let Rr = t / tg;
      if (Rr < d / 2) { Rr = d / 2; t = Rr * tg; }
      T[i] = t; Rv[i] = Rr;
    }
    let useky = [];
    let rovne = len[0] - T[1];
    for (let i = 1; i < n - 1; i++) {
      if (Math.abs(turn[i]) < 1e-6) { rovne += len[i] - T[i + 1]; continue; }
      useky.push({ L: Math.max(0, rovne), uhel: deg(turn[i]), r: Math.max(0, Rv[i] - d / 2) });
      rovne = len[i] - T[i] - T[i + 1];
    }
    useky.push({ L: Math.max(0, rovne), uhel: 0, r: 0 });
    useky = sluc(useky, volby.tolerance === undefined ? 0.1 : volby.tolerance, volby.mezera === undefined ? Math.max(0.15, d * 0.15) : volby.mezera);
    return { useky, x0: P[0][0], y0: P[0][1], smer0: deg(dir[0]) };
  }
  /** Sloučí sousední ohyby stejného smyslu s (skoro) nulovým rovným úsekem mezi nimi a podobným poloměrem. */
  function sluc(useky, tol = 0.1, mezera = 0.15) {
    const out = [];
    for (const u of useky) {
      const l = out[out.length - 1];
      // rozptyl poloměrů celého slučovaného řetězu nejvýš tol (spirála se tak nerozplizne do kružnice)
      const rmin = l ? Math.min(l.rmin, u.r) : 0, rmax = l ? Math.max(l.rmax, u.r) : 0;
      if (l && l.uhel && u.uhel && Math.sign(l.uhel) === Math.sign(u.uhel) && u.L < mezera
        && rmax - rmin <= tol * Math.max(rmax + 0.5, 0.5) && Math.abs(l.uhel + u.uhel) <= 360) {
        const w1 = Math.abs(l.uhel), w2 = Math.abs(u.uhel);
        l.r = (l.r * w1 + u.r * w2) / (w1 + w2);
        l.uhel += u.uhel; l.rmin = rmin; l.rmax = rmax;
        continue;
      }
      out.push(Object.assign({ rmin: u.r, rmax: u.r }, u));
    }
    return out.map(u => ({ L: zaokr(u.L), uhel: zaokr(u.uhel), r: zaokr(u.r) }));
  }
  const zaokr = x => Math.round(x * 1e4) / 1e4;

  /* ---------------- předlohy ---------------- */
  const PREDLOHY = {
    shacek: { nazev: 'S háček', A: ['Vnitřní Ø nahoře', 26], B: ['Vnitřní Ø dole', 16], C: ['Rovná část', 20] },
    raminko: { nazev: 'Ramínko na šaty', A: ['Šířka ramínka', 400], B: ['Výška ramen', 110], C: ['Vnitřní Ø háčku', 40] },
    sponka: { nazev: 'Sponka na papír', A: ['Délka sponky', 33], B: ['Šířka sponky', 8] },
    oko: { nazev: 'Oko na konci', A: ['Délka dříku', 50], B: ['Vnitřní Ø oka', 10] },
    cikcak: { nazev: 'Cik-cak', A: ['Rozteč zubů', 20], B: ['Výška zubu', 14], N: ['Počet zubů', 5] },
    srdce: { nazev: 'Srdce', A: ['Šířka srdce', 60] },
    spirala: { nazev: 'Spirála', A: ['Vnitřní Ø', 12], B: ['Rozestup závitů', 6], N: ['Počet závitů', 3] },
    trojuhelnik: { nazev: 'Trojúhelník (rámeček)', A: ['Strana', 70] },
    obdelnik: { nazev: 'Obdélník (rámeček)', A: ['Šířka', 90], B: ['Výška', 60] },
  };
  /** Úseky předlohy. t = {predloha, A, B, C, N, r}, d = Ø drátu. Vrací {useky, x0, y0, smer0}. */
  function predloha(t, d) {
    const r = t.r, Rr = r + d / 2, T = u => tangenta(u, r, d);
    const A = t.A, B = t.B, C = t.C, N = Math.max(1, Math.round(t.N));
    switch (t.predloha) {
      case 'shacek': {
        const r1 = Math.max(0, A / 2), r2 = Math.max(0, B / 2);
        return { useky: [{ L: 3, uhel: 250, r: r1 }, { L: C, uhel: -250, r: r2 }, { L: 3, uhel: 0, r: 0 }], x0: 0, y0: 0, smer0: -70 };
      }
      case 'raminko': {
        const a = Math.atan2(B, A / 2), s = Math.hypot(A / 2, B), al = deg(a);
        const t1 = -(180 - al), t2 = -(180 - al), t3 = 90 - al;
        const krk = Math.max(25, C * 0.6);
        return { useky: [
          { L: s - T(t1), uhel: t1, r }, { L: A - T(t1) - T(t2), uhel: t2, r }, { L: s - T(t2) - T(t3), uhel: t3, r },
          { L: krk - T(t3), uhel: -215, r: C / 2 }, { L: 8, uhel: 0, r: 0 }], x0: 0, y0: 0, smer0: -al };
      }
      case 'sponka': {
        // spirála ze tří ohybů 180°: vnitřní jazyk → malá smyčka vpravo → velká vlevo → vnější vpravo (bez křížení)
        const w = Math.max(4 * d, B - d), Lc = Math.max(A - d, 3 * w);
        const y1 = 0.28 * w, y2 = 0.72 * w, Rb1 = (y2 - y1) / 2, Rb2 = y2 / 2, Rb3 = w / 2;
        const c2 = Rb2, c3 = Lc - Rb3, c1 = Math.max(c2 + w * 0.6, c3 - Lc * 0.16);
        const xs = c2 + w * 0.35, xe = Math.max(c2 + w * 0.5, Lc * 0.34);
        const rr = R => Math.max(0, R - d / 2);
        return { useky: [{ L: c1 - xs, uhel: 180, r: rr(Rb1) }, { L: c1 - c2, uhel: 180, r: rr(Rb2) }, { L: c3 - c2, uhel: 180, r: rr(Rb3) }, { L: c3 - xe, uhel: 0, r: 0 }],
          x0: xs, y0: y1, smer0: 0 };
      }
      case 'oko': {
        const R1 = Rr, Re = B / 2 + d / 2;
        const beta = deg(Math.acos(Math.min(0.9, Math.max(0.2, R1 / (R1 + Re)))));
        return { useky: [{ L: A, uhel: -beta, r }, { L: 0, uhel: 270 + beta, r: B / 2 }, { L: 0, uhel: 0, r: 0 }], x0: 0, y0: 0, smer0: 0 };
      }
      case 'cikcak': {
        const body = [[-10, 0], [0, 0]];
        for (let i = 0; i < N; i++) body.push([i * A + A / 2, B], [(i + 1) * A, 0]);
        body.push([N * A + 10, 0]);
        return zBodu(body, r, d);
      }
      case 'srdce': {
        // dva oblouky (laloky) + dvě přímky do špičky dole; souměrné → uzavřené přesně
        const a = A * 0.2, R = A / 2 - a, yc = Math.sqrt(R * R - a * a), Tt = [0, -A * 0.62];
        const fX = Math.atan2(yc, a);
        let lo = fX + 0.01, hi = fX + 2 * Math.PI - 0.01, fP = lo;
        const f = q => { const P = [-a + R * Math.cos(q), R * Math.sin(q)], t = [-Math.sin(q), Math.cos(q)]; return (Tt[0] - P[0]) * t[1] - (Tt[1] - P[1]) * t[0]; };
        for (let i = 0; i < 400; i++) { const q = lo + (hi - lo) * i / 400, q2 = lo + (hi - lo) * (i + 1) / 400; if (f(q) * f(q2) <= 0) { let x1 = q, x2 = q2; for (let k = 0; k < 60; k++) { const m = (x1 + x2) / 2; if (f(x1) * f(m) <= 0) x2 = m; else x1 = m; } fP = (x1 + x2) / 2; const P = [-a + R * Math.cos(fP), R * Math.sin(fP)]; if ((Tt[0] - P[0]) * -Math.sin(fP) + (Tt[1] - P[1]) * Math.cos(fP) > 0) break; } }
        const P = [-a + R * Math.cos(fP), R * Math.sin(fP)], Ls = Math.hypot(Tt[0] - P[0], Tt[1] - P[1]);
        const smerP = Math.atan2(Tt[1] - P[1], Tt[0] - P[0]);
        const tipU = deg(Math.PI - 2 * Math.abs(Math.PI / 2 + smerP)), tt = tangenta(tipU, r, d), lalok = deg(fP - fX);
        return { useky: [{ L: 0, uhel: lalok, r: Math.max(0, R - d / 2) }, { L: Math.max(0, Ls - tt), uhel: tipU, r }, { L: Math.max(0, Ls - tt), uhel: lalok, r: Math.max(0, R - d / 2) }, { L: 0, uhel: 0, r: 0 }],
          x0: 0, y0: yc, smer0: deg(fX) + 90 };
      }
      case 'spirala': {
        const body = [], kroku = N * 36;
        for (let i = 0; i <= kroku; i++) { const f = TAU * i / 36, rr = A / 2 + d / 2 + B * f / TAU; body.push([rr * Math.cos(f), rr * Math.sin(f)]); }
        const k = body[body.length - 1], f = TAU * N;
        body.push([k[0] - 15 * Math.sin(f), k[1] + 15 * Math.cos(f)]);
        return zBodu(body, r, d, { tolerance: 0.1, hladke: true });
      }
      case 'trojuhelnik': {
        const h = A * Math.sqrt(3) / 2;
        return zBodu([[0, 0], [A / 2, 0], [0, h], [-A / 2, 0], [0, 0]], r, d);
      }
      default: {   // obdélník
        return zBodu([[0, 0], [A / 2, 0], [A / 2, B], [-A / 2, B], [-A / 2, 0], [0, 0]], r, d);
      }
    }
  }
  /** Jednotahový text: tahy písma pantografu spojené do jednoho drátu (pořadí a směr tahů hladově podle nejkratšího přechodu). */
  function textBody(text, vyska) {
    if (!PISMO) return [];
    const t = PISMO.text(String(text || '').slice(0, 40), vyska);
    const tahy = t.cary.filter(c => c.length > 1).map(c => c.map(([x, y]) => [x, y]));
    if (!tahy.length) return [];
    const out = tahy.shift().slice();
    while (tahy.length) {
      const k = out[out.length - 1];
      let nej = 0, obr = false, dm = Infinity;
      tahy.forEach((c, i) => {
        const d0 = Math.hypot(c[0][0] - k[0], c[0][1] - k[1]) - 0.001 * i, d1 = Math.hypot(c[c.length - 1][0] - k[0], c[c.length - 1][1] - k[1]) - 0.001 * i;
        // dál jen o kousek dopředu (text se čte zleva doprava) – nejbližší tah s ohledem na pořadí
        const pen = Math.max(0, k[0] - Math.max(c[0][0], c[c.length - 1][0]) - vyska) * 2;
        if (d0 + pen < dm) { dm = d0 + pen; nej = i; obr = false; }
        if (d1 + pen < dm) { dm = d1 + pen; nej = i; obr = true; }
      });
      const c = tahy.splice(nej, 1)[0];
      for (const b of (obr ? c.reverse() : c)) out.push(b);
    }
    return out;
  }

  /* ---------------- SVG cesta → body ---------------- */
  /** Rozebere SVG (první <path>, <polyline>, <polygon> nebo <line>, případně všechny path za sebou) na lomenou čáru v jednotkách SVG (y dolů). */
  function svgBody(text, presnost = 0.5) {
    const s = String(text || '');
    const cesty = [];
    const atr = (tag, jm) => { const m = new RegExp('\\s' + jm + '\\s*=\\s*"([^"]*)"|\\s' + jm + "\\s*=\\s*'([^']*)'", 'i').exec(tag); return m ? (m[1] !== undefined ? m[1] : m[2]) : null; };
    const re = /<(path|polyline|polygon|line|rect|circle)\b[^>]*>/gi;
    let m;
    while ((m = re.exec(s))) {
      const tag = m[0], typ = m[1].toLowerCase();
      if (typ === 'path') { const dd = atr(tag, 'd'); if (dd) for (const c of cestaSvg(dd, presnost)) cesty.push(c); }
      else if (typ === 'polyline' || typ === 'polygon') {
        const c = (atr(tag, 'points') || '').trim().split(/[\s,]+/).map(Number), b = [];
        for (let i = 0; i + 1 < c.length; i += 2) b.push([c[i], c[i + 1]]);
        if (typ === 'polygon' && b.length) b.push(b[0].slice());
        if (b.length > 1) cesty.push(b);
      } else if (typ === 'line') {
        const v = ['x1', 'y1', 'x2', 'y2'].map(a => Number(atr(tag, a)) || 0);
        cesty.push([[v[0], v[1]], [v[2], v[3]]]);
      } else if (typ === 'rect') {
        const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(a => Number(atr(tag, a)) || 0);
        if (w > 0 && h > 0) cesty.push([[x + w / 2, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y], [x + w / 2, y]]);
      } else if (typ === 'circle') {
        const [cx, cy, r] = ['cx', 'cy', 'r'].map(a => Number(atr(tag, a)) || 0), b = [];
        if (r > 0) { for (let i = 0; i <= 72; i++) b.push([cx + r * Math.cos(TAU * i / 72), cy + r * Math.sin(TAU * i / 72)]); cesty.push(b); }
      }
    }
    return cesty;
  }
  /** Data cesty SVG (M L H V C S Q T A Z, i relativní) → podcesty jako lomené čáry. */
  function cestaSvg(d, presnost = 0.5) {
    const tok = String(d).match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
    const out = [];
    let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, akt = null, predCmd = '';
    const cislo = () => Number(tok[i++]);
    const jeCislo = () => i < tok.length && !/^[A-Za-z]$/.test(tok[i]);
    const bod = (px, py) => { if (!akt) { akt = [[x, y]]; out.push(akt); } akt.push([px, py]); x = px; y = py; };
    const bezier = (pts) => {
      const n = Math.max(4, Math.min(64, Math.ceil(delkaPolyl(pts) / presnost / 2)));
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        if (pts.length === 4) { const a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, e = t ** 3; bod(a * pts[0][0] + b * pts[1][0] + c * pts[2][0] + e * pts[3][0], a * pts[0][1] + b * pts[1][1] + c * pts[2][1] + e * pts[3][1]); }
        else { const a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t; bod(a * pts[0][0] + b * pts[1][0] + c * pts[2][0], a * pts[0][1] + b * pts[1][1] + c * pts[2][1]); }
      }
    };
    while (i < tok.length) {
      if (/^[A-Za-z]$/.test(tok[i])) cmd = tok[i++];
      else if (!cmd) { i++; continue; }
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      const ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === 'Z') { if (akt) bod(sx, sy); akt = null; predCmd = 'Z'; continue; }
      if (!jeCislo()) { i++; continue; }
      if (C === 'M') { x = cislo() + ox; y = cislo() + oy; sx = x; sy = y; akt = [[x, y]]; out.push(akt); cmd = rel ? 'l' : 'L'; }
      else if (C === 'L') bod(cislo() + ox, cislo() + oy);
      else if (C === 'H') bod(cislo() + ox, y);
      else if (C === 'V') bod(x, cislo() + oy);
      else if (C === 'C') { const p1 = [cislo() + ox, cislo() + oy], p2 = [cislo() + ox, cislo() + oy], p3 = [cislo() + ox, cislo() + oy]; bezier([[x, y], p1, p2, p3]); cx = p2[0]; cy = p2[1]; }
      else if (C === 'S') { const p1 = /[CS]/.test(predCmd) ? [2 * x - cx, 2 * y - cy] : [x, y], p2 = [cislo() + ox, cislo() + oy], p3 = [cislo() + ox, cislo() + oy]; bezier([[x, y], p1, p2, p3]); cx = p2[0]; cy = p2[1]; }
      else if (C === 'Q') { const p1 = [cislo() + ox, cislo() + oy], p2 = [cislo() + ox, cislo() + oy]; bezier([[x, y], p1, p2]); cx = p1[0]; cy = p1[1]; }
      else if (C === 'T') { const p1 = /[QT]/.test(predCmd) ? [2 * x - cx, 2 * y - cy] : [x, y], p2 = [cislo() + ox, cislo() + oy]; bezier([[x, y], p1, p2]); cx = p1[0]; cy = p1[1]; }
      else if (C === 'A') {
        const rx0 = Math.abs(cislo()), ry0 = Math.abs(cislo()), rot = rad(cislo()), fa = cislo(), fs = cislo(), x2 = cislo() + ox, y2 = cislo() + oy;
        oblouk(x, y, rx0, ry0, rot, fa, fs, x2, y2, presnost).forEach(p => bod(p[0], p[1]));
        x = x2; y = y2;
      } else i++;
      predCmd = C;
    }
    return out.filter(c => c.length > 1);
  }
  const delkaPolyl = b => { let s = 0; for (let i = 1; i < b.length; i++) s += Math.hypot(b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]); return s; };
  /** Eliptický oblouk SVG (parametrizace podle středu). */
  function oblouk(x1, y1, rx, ry, phi, fa, fs, x2, y2, presnost) {
    if (!rx || !ry) return [[x2, y2]];
    const cs = Math.cos(phi), sn = Math.sin(phi), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const xp = cs * dx + sn * dy, yp = -sn * dx + cs * dy;
    const lam = xp * xp / (rx * rx) + yp * yp / (ry * ry);
    if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
    const zn = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp) / (rx * rx * yp * yp + ry * ry * xp * xp)));
    const cxp = zn * rx * yp / ry, cyp = -zn * ry * xp / rx;
    const cx = cs * cxp - sn * cyp + (x1 + x2) / 2, cy = sn * cxp + cs * cyp + (y1 + y2) / 2;
    const ug = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    const t1 = ug(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
    let dt = ug((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
    if (!fs && dt > 0) dt -= TAU; else if (fs && dt < 0) dt += TAU;
    const n = Math.max(4, Math.min(96, Math.ceil(Math.abs(dt) * Math.max(rx, ry) / presnost / 2)));
    const out = [];
    for (let k = 1; k <= n; k++) { const t = t1 + dt * k / n; out.push([cx + rx * Math.cos(t) * cs - ry * Math.sin(t) * sn, cy + rx * Math.cos(t) * sn + ry * Math.sin(t) * cs]); }
    return out;
  }
  /** Ramer–Douglas–Peucker (zjednodušení lomené čáry). */
  function zjednodus(B, tol) {
    if (B.length < 3) return B.slice();
    const ven = new Uint8Array(B.length); ven[0] = ven[B.length - 1] = 1;
    const zas = [[0, B.length - 1]];
    while (zas.length) {
      const [a, b] = zas.pop();
      let mx = -1, mi = -1;
      const [x1, y1] = B[a], [x2, y2] = B[b], L = Math.hypot(x2 - x1, y2 - y1) || 1e-12;
      for (let i = a + 1; i < b; i++) {
        const dd = L > 1e-9 ? Math.abs((x2 - x1) * (y1 - B[i][1]) - (x1 - B[i][0]) * (y2 - y1)) / L : Math.hypot(B[i][0] - x1, B[i][1] - y1);   // uzavřená čára: od bodu
        if (dd > mx) { mx = dd; mi = i; }
      }
      if (mx > tol) { ven[mi] = 1; zas.push([a, mi], [mi, b]); }
    }
    return B.filter((_, i) => ven[i]);
  }
  /** SVG → body v mm: podcesty spojí za sebou (y nahoru), změní měřítko na šířku sirka (mm), zjednoduší. */
  function svgNaBody(text, sirka) {
    const cesty = svgBody(text);
    if (!cesty.length) return [];
    const vse = [];
    for (const c of cesty) for (const b of c) vse.push(b);
    const o = obalBodu(vse), w = Math.max(o[2] - o[0], o[3] - o[1], 1e-9), m = sirka / w;
    const body = vse.map(([x, y]) => [(x - o[0]) * m, (o[3] - y) * m]);
    return zjednodus(body, Math.max(0.05, sirka / 1500)).map(([x, y]) => [zaokr(x), zaokr(y)]);
  }

  /* ---------------- rozbory ---------------- */
  function vzdBodUsecka(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
    let t = L2 > 0 ? ((px - ax) * vx + (py - ay) * vy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - ax - t * vx, py - ay - t * vy);
  }
  /** Nejmenší vzdálenost osy drátu od bodu q, s vynecháním segmentů s indexem v množině bez. */
  function vzdCesty(B, q, bez) {
    let m = Infinity;
    for (let i = 1; i < B.length; i++) {
      if (bez && (bez.has(B[i][2]) && bez.has(B[i - 1][2]))) continue;
      m = Math.min(m, vzdBodUsecka(q[0], q[1], B[i - 1][0], B[i - 1][1], B[i][0], B[i][1]));
    }
    return m;
  }
  /** Kolíky ze středů ohybů (stejné středy sloučené – menší poloměr). */
  function koliky(g) {
    const K = [];
    g.ohyby.forEach((o, j) => {
      const s = K.find(k => Math.hypot(k.x - o.c[0], k.y - o.c[1]) < 0.05);
      if (s) { s.ohyby.push(j); s.r = Math.min(s.r, o.r); return; }
      K.push({ x: o.c[0], y: o.c[1], r: o.r, ohyby: [j] });
    });
    return K;
  }
  /** Drát prochází kolíkem: osa drátu blíž středu kolíku než r + Ø/2 (mimo vlastní oblouk). */
  function pruchodyKoliky(g, K, B, tol = 0.05) {
    const out = [];
    K.forEach((k, ki) => {
      const bez = new Set(k.ohyby.map(j => g.segs.findIndex(s => s.typ === 'o' && s.ohyb === j)));
      const dist = vzdCesty(B, [k.x, k.y], bez);
      if (dist < k.r + g.d / 2 - tol) out.push({ kolik: ki, vzdalenost: dist });
    });
    return out;
  }
  /** Zametání volného konce při ohybu j (smer 'zacatek' – konec za ohybem je rovný a otáčí se kolem kolíku). Vrací kolíky v cestě. */
  function zametani(g, K, j, smer, uhelOhybuStupne, vynech) {
    const o = g.ohyby[j], d = g.d;
    let delkaZbytku = 0, zac, f0, s;
    // délka drátu za tečným bodem ohybu směrem k volnému konci
    const celkem = g.osa;
    let pred = 0;
    for (const sg of g.segs) {
      if (sg.typ === 'o' && sg.ohyb === j) break;
      pred += sg.typ === 'l' ? sg.L : sg.R * Math.abs(sg.phi1 - sg.phi0);
    }
    if (smer === 'zacatek') { zac = o.a; f0 = o.smerPred; s = o.s; delkaZbytku = celkem - pred; }
    else { zac = o.b; f0 = o.smerPo + Math.PI; s = -o.s; delkaZbytku = pred + o.osa; }
    // volný konec: od tečného bodu na začátku oblouku (v pořadí ohýbání) rovně dál, otáčí se kolem středu c o úhel
    const rel = [zac[0] - o.c[0], zac[1] - o.c[1]];
    const kroky = Math.max(4, Math.ceil(Math.abs(uhelOhybuStupne) / 3));
    const vadi = new Set();
    for (let st = 1; st <= kroky; st++) {
      const a = s * rad(Math.abs(uhelOhybuStupne)) * st / kroky, ca = Math.cos(a), sa = Math.sin(a);
      // bod dotyku se posouvá po oblouku: drát omotaný o úhel a, dál rovně ve směru f0 + a
      const p = [o.c[0] + rel[0] * ca - rel[1] * sa, o.c[1] + rel[0] * sa + rel[1] * ca];
      const L = Math.max(0, delkaZbytku - o.R * Math.abs(a));
      const e = [p[0] + L * Math.cos(f0 + a), p[1] + L * Math.sin(f0 + a)];
      K.forEach((k, ki) => {
        if (k.ohyby.includes(j) || (vynech && vynech(ki))) return;
        if (vzdBodUsecka(k.x, k.y, p[0], p[1], e[0], e[1]) < k.r + d / 2 - 0.05) vadi.add(ki);
      });
    }
    return [...vadi];
  }
  /** Pořadí ohýbání a překážky: pro každý ohyb kolíky, přes které by se volný konec musel přenést.
      pevne = true → všechny kolíky jsou pevné (tištěné); jinak se vkládají postupně (vadí jen už vložené). */
  function poradi(g, K, smer, pevne, uhly) {
    const n = g.ohyby.length, ord = smer === 'konec' ? [...Array(n).keys()].reverse() : [...Array(n).keys()];
    const kolKOhybu = j => K.findIndex(k => k.ohyby.includes(j));
    const kroky = [];
    let celkem = 0;
    ord.forEach((j, krok) => {
      const hotove = new Set(ord.slice(0, krok + 1).map(kolKOhybu));
      const vadi = zametani(g, K, j, smer, uhly ? uhly[j] : g.ohyby[j].uhel, pevne ? null : ki => !hotove.has(ki) && !K[ki].pevny);
      celkem += vadi.length;
      kroky.push({ ohyb: j, kolik: kolKOhybu(j), vadi });
    });
    return { smer, kroky, kolizi: celkem };
  }
  /** Samokřížení osy drátu (průsečíky nesousedních úseček) – počet míst. */
  function samokrizeni(B) {
    let n = 0;
    const kriz = (a, b, c, e) => {
      const d1 = (e[0] - c[0]) * (a[1] - c[1]) - (e[1] - c[1]) * (a[0] - c[0]), d2 = (e[0] - c[0]) * (b[1] - c[1]) - (e[1] - c[1]) * (b[0] - c[0]);
      const d3 = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), d4 = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]);
      return d1 * d2 < 0 && d3 * d4 < 0;
    };
    const m = Math.min(B.length, 1500);
    for (let i = 1; i < m; i++) for (let j = i + 2; j < m; j++) if (!(i === 1 && j === m - 1 && Math.hypot(B[0][0] - B[m - 1][0], B[0][1] - B[m - 1][1]) < 1e-3) && kriz(B[i - 1], B[i], B[j - 1], B[j])) n++;
    return n;
  }
  /** Nejmenší vzdálenost os dvou nesousedních částí drátu (stěna mezi drážkami). Vzorky po ~krok mm, sousedství po délce 3·w. */
  function nejblizsiSouseda(B, w, krok = 1, uzavreny = false) {
    const V = [];
    let s = 0;
    for (let i = 0; i < B.length; i++) {
      if (i) s += Math.hypot(B[i][0] - B[i - 1][0], B[i][1] - B[i - 1][1]);
      if (!V.length || s - V[V.length - 1][2] >= krok || i === B.length - 1) V.push([B[i][0], B[i][1], s]);
    }
    let m = Infinity, kde = null;
    const sous = Math.max(3 * w, 2);
    for (let i = 0; i < V.length; i++) for (let j = i + 1; j < V.length; j++) {
      const ds = V[j][2] - V[i][2];
      if (ds < sous + Math.PI * w || (uzavreny && s - ds < sous + Math.PI * w)) continue;
      const dd = Math.hypot(V[i][0] - V[j][0], V[i][1] - V[j][1]);
      if (dd < m) { m = dd; kde = [V[i][0], V[i][1]]; }
    }
    return { vzdalenost: m, kde };
  }

  const API = {
    AKTUALIZACE, DRATY, PREDLOHY, moment, pomerOdpruzeni, pomerPriblizne, uhelOhybu, polomerNaTrn, tangenta,
    geometrie, vzorkuj, obalBodu, zBodu, sluc, predloha, textBody, svgBody, cestaSvg, svgNaBody, zjednodus,
    vzdBodUsecka, vzdCesty, koliky, pruchodyKoliky, zametani, poradi, samokrizeni, nejblizsiSouseda, rad, deg,
  };
  if (uzel) module.exports = API; else window.OHYB_TVAR = API;
})();
