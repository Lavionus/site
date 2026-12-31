/* ============================================================
   Reproboxy na míru – ozvučnice (bez DOM, běží i v node).
   Souřadnice bedny v mm: x zleva doprava, y nahoru, z od čela dozadu; vnější roh = [0, 0, 0].

   spocti(N, ts, vz) → rozměry, objemy, nátrubek, rozmístění na čele, výztuhy, díly s otvory.
   Pásmová propust: vodorovná příčka s měničem magnetem nahoru; nahoře uzavřená komora (vb), dole laděná (vp) s nátrubkem.
   Díl: {id, nazev, ks, delka, sirka, tl, kresba: {w, h, otvory}, telesa: [{osa, a, b, obrys, diry}]}
     telesa = skutečný tvar v bedně (hranol s podstavou `obrys` vytažený podél osy od a do b) pro 3D a kontrolu objemu.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, R = uzel ? require('./jadro.js') : window.REPRO;
  const PI = Math.PI, r1 = (x) => Math.round(x * 10) / 10;

  // hustota a modul pružnosti jsou orientační (pro odhad rezonance stěn a hmotnosti)
  const MATERIALY = { mdf: { nazev: 'MDF', ro: 750, E: 2.5, deska: [2800, 2070], vlakna: false, tl: [12, 16, 18, 19, 22, 25] }, preklizka: { nazev: 'Březová překližka', ro: 680, E: 8, deska: [2500, 1250], vlakna: true, tl: [12, 15, 18, 21, 24] },
    dtd: { nazev: 'Dřevotříska', ro: 650, E: 2, deska: [2800, 2070], vlakna: false, tl: [16, 18, 22, 25] }, sparovka: { nazev: 'Spárovka z masivu', ro: 600, E: 9, deska: [2500, 1200], vlakna: true, tl: [18, 20, 27] } };
  const SPOJE = { tupy: 'na tupo, boky přes celou výšku', viko: 'na tupo, víko a dno přes celou šířku', pokos: 'na pokos 45°' };
  const DESKY = { na: 'nakládaná na korpus', v: 'vložená mezi stěny', falc: 'v polodrážce' };
  const VYPLN = { zadna: { nazev: 'bez výplně', k: 1, qmc: 7.5 }, lehka: { nazev: 'stěny obložené rounem', k: 1.1, qmc: 5 }, plna: { nazev: 'celá vyplněná vatou', k: 1.25, qmc: 3.5 } };
  const POMERY = { leach: { nazev: '0,6 : 1 : 1,6 (vysoká)', p: [1, 1.6, 0.6] }, kostka: { nazev: '0,8 : 1 : 1,25 (krychlovější)', p: [1, 1.25, 0.8] }, siroka: { nazev: '1,6 : 1 : 0,6 (na ležato)', p: [1.6, 1, 0.6] }, vlastni: { nazev: 'vlastní poměr', p: null } };

  /** Objem, který basový reproduktor zabere v bedně (l): 6·10⁻⁶·d⁴ stop³, d v palcích (Leach). */
  const objemMenice = (prumerMm) => 6e-6 * Math.pow(prumerMm / 25.4, 4) * 28.3168466;
  const ZMIN = 2.8;   // Ω: pod touto hodnotou už zesilovač pro 4 Ω nemusí stačit; dva osmiohmové měniče paralelně (cívka 5,8 Ω) dají 2,9 Ω
  const obd = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const plocha = (o) => { let s = 0; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
  const plochaDiry = (d) => (d.r ? PI * d.r * d.r : d.w * d.h);
  const objemTelesa = (t) => (plocha(t.obrys) - (t.diry || []).reduce((s, d) => s + plochaDiry(d), 0)) * (t.b - t.a);

  /** Nátrubek pro daný čistý objem (l). Wi = vnitřní šířka (štěrbina jde přes celou). */
  function natrubek(N, vb, Wi, vz) {
    if (N.typ !== 'reflex' && N.typ !== 'pasmova') return null;
    const pas = N.typ === 'pasmova', p = N.port, kvadr = p.druh === 'sterbina', n = kvadr ? 1 : p.n, S1 = kvadr ? Wi * p.h / 1e6 : PI * p.d * p.d / 4e6, k = R.KONCE[kvadr ? 'sterbina' : p.konec || 'priruba'].k;
    const Vab = pas ? N.vp / 1000 : vb / 1000 * N.vyplnK, L = R.delkaNatrubku(N.fb, Vab, S1, n, k, vz) * 1000;
    return { druh: p.druh, n, S1, S: S1 * n, k, L, Lz: Math.max(1, Math.round(L)) };
  }

  /** Vnitřek bedny pro vnější rozměry: co kolik zabere a kolik zbude (l). */
  function objemy(N, ts, W, H, D, P) {
    const b = N.bedna, t = b.tl, Wi = W - 2 * t, Hi = H - 2 * t, Di = D - b.tlCelo - b.tlZada, o = { vnitrni: Wi * Hi * Di / 1e6 };
    const pas = N.typ === 'pasmova', jeden = R.kladne(ts.objem) ? ts.objem : objemMenice(ts.vnejsi || ts.prumer || 0);
    o.reproduktory = N.pocet * jeden; o.predni = pas && N.iso ? N.pocet * jeden : 0;                 // zdvojený měnič je u běžné bedny venku, u pásmové propusti v přední komoře
    o.zaric = N.typ === 'pasivni' ? N.pz.n * PI / 4 * Math.pow(N.pz.vyrez, 2) * N.pz.hloubka / 3e6 : 0;
    o.vyskac = N.vyskac.je && !pas ? PI / 4 * Math.pow(N.vyskac.vyrez, 2) * N.vyskac.hloubka / 1e6 : 0;
    o.ostatni = b.ostatni || 0; o.natrubek = 0; o.vyztuhy = 0;
    let ster = null;
    if (P && P.druh === 'trubka') { const dv = N.port.d + 2 * N.port.stena; o.natrubek = P.n * PI / 4 * dv * dv * Math.max(0, P.Lz - (N.port.kde === 'zada' ? b.tlZada : b.tlCelo)) / 1e6; }
    if (P && P.druh === 'sterbina') {
      const h = N.port.h, L = P.Lz, rovna = D - b.tlZada - h, y0 = t + h;                                  // nejdelší rovná štěrbina: za koncem musí zbýt výška h
      ster = { h, y1: y0 + t, delka: L, lom: false, vejde: true };
      if (L <= rovna) o.natrubek = Math.max(0, L - b.tlCelo) * (h + t) * Wi / 1e6;
      else {
        const top = L - D + b.tlZada + h + t; ster.lom = true; ster.top = top; ster.mezera = top < y0 + t + 1; ster.vejde = !ster.mezera && top <= H - t - h;   // délka po ose zalomeného kanálu
        const ho = Math.max(0, top - y0);
        o.natrubek = Wi * (Di * h + h * ho + (Di - h) * t + t * Math.max(0, ho - t)) / 1e6;
      }
    }
    return { o, Wi, Hi, Di, ster };
  }

  /** Rozmístí prvky na čele a zádech; osa y = výška středu. */
  function rozmisti(N, ts, W, H, D, P, ster, yPr) {
    if (N.typ === 'pasmova') return rozmistiPasmovou(N, ts, W, H, D, P, ster, yPr);
    const b = N.bedna, t = b.tl, y0 = ster ? ster.y1 : t, y1 = H - t, celo = [], zada = [], dv = P && P.druh === 'trubka' ? N.port.d + 2 * N.port.stena : 0;
    const radky = [];
    if (N.vyskac.je) radky.push({ d: N.vyskac.vnejsi, vyrez: N.vyskac.vyrez, hloubka: N.vyskac.hloubka, druh: 'vyskac', x: N.vyskac.posun || 0 });
    for (let i = 0; i < N.pocet; i++) radky.push({ d: ts.vnejsi, vyrez: ts.vyrez, hloubka: ts.hloubka, druh: 'bas', x: 0 });
    const pz = N.typ === 'pasivni' ? N.pz : null, nCelo = !pz ? 0 : pz.kde === 'celo' ? pz.n : pz.kde === 'zada' ? 0 : Math.floor(pz.n / 2), nZada = pz ? pz.n - nCelo : 0, zaric = pz && { d: pz.vnejsi, vyrez: pz.vyrez, hloubka: pz.hloubka, druh: 'pasiv', x: 0 };
    for (let i = 0; i < nCelo; i++) radky.push(zaric);
    if (dv && N.port.kde !== 'zada') radky.push({ d: dv + 8, vyrez: dv, hloubka: P.Lz - b.tlCelo, druh: 'natrubek', x: 0, n: P.n });
    const suma = radky.reduce((s, r) => s + r.d, 0), mezera = (y1 - y0 - suma) / (radky.length + 1), hor = N.vyskac.je ? Math.min(mezera, 35) : mezera, mezi = N.vyskac.je ? Math.min(mezera, 25) : mezera;
    let y = y1 - hor;
    radky.forEach((r) => {
      let yy = y - r.d / 2; y -= r.d + mezi;
      if (r.druh === 'natrubek') yy = y0 + Math.min(mezera, 45) + r.d / 2; else yy += b.posun || 0;
      const n = r.n || 1, roz = r.d + 12;
      for (let i = 0; i < n; i++) celo.push({ druh: r.druh, x: W / 2 + r.x + (i - (n - 1) / 2) * roz, y: Math.round(yy), d: r.d, vyrez: r.vyrez, hloubka: r.hloubka });
    });
    // svorkovnice: co nejblíž obvyklému místu, ale ne proti magnetu měniče nebo konci nátrubku
    const Di = D - b.tlCelo - b.tlZada, volneSv = (s) => !celo.some((c) => Math.hypot(c.x - s.x, c.y - s.y) < (c.vyrez + s.vyrez) / 2 + 3 && c.hloubka + s.hloubka > Di - 5) && !zadaN().some((c) => Math.hypot(c.x - s.x, c.y - s.y) < (c.d + s.d) / 2);
    const zadaN = () => (dv && N.port.kde === 'zada' ? Array.from({ length: P.n }, (_, i) => ({ x: W / 2 + (i - (P.n - 1) / 2) * (dv + 20), y: Math.round(Math.min(H - t - dv / 2 - 30, H * 0.74)), d: dv + 8, vyrez: dv })) : []);
    if (b.svorky) zada.push({ druh: 'svorky', x: W / 2, y: Math.round(Math.max(ster && ster.lom ? ster.top + b.svorky / 2 + 25 : 0, y0 + b.svorky / 2 + 45)), d: b.svorky + 20, vyrez: b.svorky, hloubka: 40 });
    if (b.svorky && !nZada && !volneSv(zada[0])) { const s = zada[0], lo = Math.max(y0, ster && ster.lom ? ster.top + 15 : 0) + s.d / 2, y2 = s.y; for (let q = 5; q < H; q += 5) { const v = [y2 + q, y2 - q].find((yy) => yy >= lo && yy <= y1 - s.d / 2 && volneSv(Object.assign({}, s, { y: yy }))); if (v) { s.y = v; break; } } }
    if (dv && N.port.kde === 'zada') { const roz = dv + 20; for (let i = 0; i < P.n; i++) zada.push({ druh: 'natrubek', x: W / 2 + (i - (P.n - 1) / 2) * roz, y: Math.round(Math.min(H - t - dv / 2 - 30, H * 0.74)), d: dv + 8, vyrez: dv, hloubka: P.Lz - b.tlZada }); }
    let mezeraZ = 100; if (nZada) { const od = b.svorky ? zada[0].y + zada[0].d / 2 + 5 : y0; mezeraZ = (y1 - od - nZada * pz.vnejsi) / (nZada + 1); for (let i = 0; i < nZada; i++) zada.push(Object.assign({}, zaric, { x: W / 2, y: Math.round(od + mezeraZ * (i + 1) + pz.vnejsi * (i + 0.5)) })); }
    return { celo, zada, mezera, mezeraZ, y0, y1, pricka: [] };
  }
  /** Pásmová propust: měniče na příčce, nátrubek ze spodní komory, svorky v horní. */
  function rozmistiPasmovou(N, ts, W, H, D, P, ster, yPr) {
    const b = N.bedna, t = b.tl, y0 = ster ? ster.y1 : t, y1 = H - t, celo = [], zada = [], pricka = [], Wi = W - 2 * t, Di = D - b.tlCelo - b.tlZada, zS = b.tlCelo + Di / 2, podel = Wi >= Di;
    if (yPr == null) return { celo, zada, pricka, mezera: 100, mezeraZ: 100, y0, y1 };
    for (let i = 0; i < N.pocet; i++) { const o = (i - (N.pocet - 1) / 2) * (ts.vnejsi + 10); pricka.push({ druh: 'bas', x: W / 2 + (podel ? o : 0), y: zS + (podel ? 0 : o), d: ts.vnejsi, vyrez: ts.vyrez, hloubka: ts.hloubka }); }
    if (P && P.druh === 'trubka') { const dv = N.port.d + 2 * N.port.stena, za = N.port.kde === 'zada', roz = dv + 20; for (let i = 0; i < P.n; i++) (za ? zada : celo).push({ druh: 'natrubek', x: W / 2 + (i - (P.n - 1) / 2) * roz, y: Math.round(N.iso ? y0 + dv / 2 + 12 : (y0 + yPr) / 2), d: dv + 8, vyrez: dv, hloubka: P.Lz - (za ? b.tlZada : b.tlCelo) }); }
    if (b.svorky) zada.push({ druh: 'svorky', x: W / 2, y: Math.round(yPr + t + (y1 - yPr - t) / 2), d: b.svorky + 20, vyrez: b.svorky, hloubka: 40 });
    return { celo, zada, pricka, mezera: 100, mezeraZ: 100, y0, y1 };
  }

  /** Výšky rámových výztuh tak, aby neprotínaly reproduktory, nátrubek ani svorky. */
  function polohyVyztuh(N, roz, ster, H) {
    const b = N.bedna, t = b.tl, n = N.typ === 'pasmova' ? 0 : b.vyztuhy || 0, prek = [...roz.celo, ...roz.zada].map((q) => [q.y - q.vyrez / 2 - 4, q.y + q.vyrez / 2 + 4]); if (ster && ster.lom) prek.push([0, ster.top + 25]);
    const od = roz.y0 + 35, po = roz.y1 - 35, out = [];
    const volno = (y) => y - t / 2 >= od && y + t / 2 <= po && prek.every(([a, c]) => y + t / 2 <= a || y - t / 2 >= c) && out.every((q) => Math.abs(q - y) >= t + 60);
    for (let i = 0; i < n; i++) { const y0 = roz.y0 + (roz.y1 - roz.y0) * (i + 1) / (n + 1); for (let d = 0; d < H; d += 1) { if (volno(y0 + d)) { out.push(Math.round(y0 + d)); break; } if (volno(y0 - d)) { out.push(Math.round(y0 - d)); break; } } }
    return out.sort((a, c) => a - c);
  }

  const obnizeni = (b) => Math.floor(b.tl / 2);
  function spocti(N0, ts, vz) {
    const N = Object.assign({}, N0, { vyplnK: VYPLN[N0.vypln] ? VYPLN[N0.vypln].k : 1 }), b = Object.assign({}, N0.bedna); N.bedna = b;
    const t = b.tl, pas = N.typ === 'pasmova', sterb = (N.typ === 'reflex' || pas) && N.port.druh === 'sterbina', upraveno = [];
    if (pas) N.vyskac = Object.assign({}, N.vyskac, { je: false });
    if (sterb && b.celo === 'falc') { b.celo = 'v'; upraveno.push('celo'); }
    const cisty = (W, H, D) => {
      const P = natrubek(N, N.vb, W - 2 * t, vz), q = objemy(N, ts, W, H, D, P);
      if (pas) {   // obě komory: celkový čistý objem se dělí v poměru vb : vp, podle něj leží příčka
        const A = q.Wi * q.Di / 1e6, zH = q.o.reproduktory + q.o.ostatni, zD = q.o.natrubek + q.o.predni, celk = A * (q.Hi - t) - zH - zD, k = N.vb / (N.vb + N.vp), hH = Math.round((celk * k + zH) / A), yPr = H - t - hH - t;
        q.o.pricka = A * t; const hD = yPr - t; if (q.ster && !q.ster.mezera && q.ster.lom) q.ster.vejde = q.ster.top <= yPr - q.ster.h;
        return Object.assign(q, { P, roz: rozmisti(N, ts, W, H, D, P, q.ster, yPr), vy: [], ram: 0, otvor: [0, 0], cisty: celk * k, cistyV: A * hH - zH, cistyP: A * hD - zD, yPr, hH, hD, W, H, D });
      }
      const roz = rozmisti(N, ts, W, H, D, P, q.ster), vy = polohyVyztuh(N, roz, q.ster, H);
      const ram = Math.min(b.ram, q.Wi / 2 - 10, q.Di / 2 - 10), otvor = ram > 0 ? [q.Wi - 2 * ram, q.Di - 2 * ram] : [0, 0];
      q.o.vyztuhy = vy.length * (q.Wi * q.Di - otvor[0] * otvor[1]) * t / 1e6;
      const cist = q.o.vnitrni - q.o.reproduktory - q.o.vyskac - q.o.ostatni - q.o.natrubek - q.o.vyztuhy - q.o.zaric;
      return Object.assign(q, { P, roz, vy, ram, otvor, cisty: cist, W, H, D });
    };
    /* rozměry */
    const zVnitrnich = (w, h, d) => [w + 2 * t, h + 2 * t, d + b.tlCelo + b.tlZada], strana = (f) => { let a = 20, c = 4000; if (f(c) < N.vb) return NaN; return R.pulit((x) => f(x) - N.vb, a, c, 60); };
    let W = +b.sirka, H = +b.vyska, D = +b.hloubka;
    if (b.rezim === 'pomer') {
      const p = (POMERY[b.pomer] || POMERY.leach).p || [b.pw || 1, b.ph || 1.6, b.pd || 0.6], q = (s) => zVnitrnich(p[0] * s, p[1] * s, p[2] * s), s = strana((x) => cisty(...q(x)).cisty);
      [W, H] = q(s).map(Math.round); D = Math.round(strana((x) => cisty(...zVnitrnich(W - 2 * t, H - 2 * t, x)).cisty) + b.tlCelo + b.tlZada);
    } else if (b.rezim === 'hloubka') D = Math.round(strana((x) => cisty(W, H, x + b.tlCelo + b.tlZada).cisty) + b.tlCelo + b.tlZada);
    else if (b.rezim === 'vyska') H = Math.round(strana((x) => cisty(W, x + 2 * t, D).cisty) + 2 * t);
    else if (b.rezim === 'sirka') W = Math.round(strana((x) => cisty(x + 2 * t, H, D).cisty) + 2 * t);
    if (![W, H, D].every((x) => isFinite(x) && x > 0) || W <= 2 * t + 10 || H <= 2 * t + 10 || D <= b.tlCelo + b.tlZada + 10) return { chyba: 'Z těchto rozměrů nejde postavit bednu s požadovaným objemem.', upraveno };
    const Q = cisty(W, H, D); if (pas) { if (!(Q.hH > 10 && Q.hD > 10)) return { chyba: 'Z těchto rozměrů nejde postavit bednu s požadovaným objemem.', upraveno }; }
    if (b.rezim !== 'vlastni' && Math.abs(Q.cisty / N.vb - 1) > 0.2) return { chyba: 'Z těchto rozměrů nejde postavit bednu s požadovaným objemem.', upraveno };
    if (pas) Q.cisty = Q.cistyV;
    const { o, Wi, Hi, Di, ster, P, roz, vy } = Q;
    if (P) { P.fbSkut = R.ladeniNatrubku(P.Lz / 1000, Math.max(1e-6, pas ? Q.cistyP / 1000 : Q.cisty / 1000 * N.vyplnK), P.S1, P.n, P.k, vz); P.rez = R.rezonanceNatrubku(P.Lz / 1000, P.S1, P.k, vz); }

    /* díly */
    const dily = [], r = obnizeni(b), z0 = b.celo === 'na' ? b.tlCelo : 0, z1 = b.zada === 'na' ? D - b.tlZada : D, fC = b.celo === 'falc', fZ = b.zada === 'falc';
    const useky = [[z0, fC ? b.tlCelo : z0, 1], [fC ? b.tlCelo : z0, fZ ? D - b.tlZada : z1, 0], [fZ ? D - b.tlZada : z1, z1, 1]].filter((u) => u[1] > u[0]);
    const T = b.spoj, m = (f) => useky.map(([a, c, fa]) => ({ osa: 'z', a, b: c, obrys: f(fa ? r : 0) }));
    const bokL = m((q) => (T === 'pokos' ? [[0, 0], [t - q, t - q], [t - q, H - t + q], [0, H]] : T === 'viko' ? obd(0, t, t - q, H - t) : q ? [[0, 0], [t, 0], [t, t - q], [t - q, t - q], [t - q, H - t + q], [t, H - t + q], [t, H], [0, H]] : obd(0, 0, t, H)));
    const dno = m((q) => (T === 'pokos' ? [[0, 0], [W, 0], [W - t + q, t - q], [t - q, t - q]] : T === 'tupy' ? obd(t, 0, W - t, t - q) : q ? [[0, 0], [W, 0], [W, t], [W - t + q, t], [W - t + q, t - q], [t - q, t - q], [t - q, t], [0, t]] : obd(0, 0, W, t)));
    const zrcX = (te) => te.map((q) => Object.assign({}, q, { obrys: q.obrys.map(([x, y]) => [W - x, y]) })), zrcY = (te) => te.map((q) => Object.assign({}, q, { obrys: q.obrys.map(([x, y]) => [x, H - y]) }));
    const hl = z1 - z0, pf = [fC ? 'čelní hrana' : '', fZ ? 'zadní hrana' : ''].filter(Boolean).join(' a '), hrana = (T === 'pokos' ? 'delší hrany spoje na 45°' : '') + (pf ? (T === 'pokos' ? '; ' : '') + `polodrážka ${r} mm do tloušťky: ${pf}` : '');
    const vb2 = T === 'viko' ? H - 2 * t : H, sd = T === 'tupy' ? W - 2 * t : W;
    dily.push({ id: 'bok', nazev: 'Bok', ks: 2, delka: vb2, sirka: hl, tl: t, pozn: hrana, kresba: { w: hl, h: vb2, otvory: [] }, telesa: [...bokL, ...zrcX(bokL)] });
    dily.push({ id: 'dno', nazev: 'Dno a víko', ks: 2, delka: Math.max(sd, hl), sirka: Math.min(sd, hl), tl: t, pozn: hrana, kresba: { w: sd, h: hl, otvory: [] }, telesa: [...dno, ...zrcY(dno)] });
    const deska = (druh, tl, a, c, otv, id, nazev, spod) => {
      const [x0, y0, x1, y1] = druh === 'na' ? [0, 0, W, H] : druh === 'v' ? [t, spod || t, W - t, H - t] : [t - r, t - r, W - t + r, H - t + r], diry = otv.map((q) => (q.r ? q : Object.assign({}, q)));
      dily.push({ id, nazev, ks: 1, delka: Math.max(x1 - x0, y1 - y0), sirka: Math.min(x1 - x0, y1 - y0), tl, pozn: '', kresba: { w: x1 - x0, h: y1 - y0, otvory: diry.map((q) => Object.assign({}, q, { x: q.x - x0, y: q.y - y0 })), rohX: x0, rohY: y0 }, telesa: [{ osa: 'z', a, b: c, obrys: obd(x0, y0, x1, y1), diry }] });
    };
    const dira = (q) => ({ x: q.x, y: q.y, r: q.vyrez / 2, druh: q.druh, vnejsi: q.d }), otvC = roz.celo.map(dira), otvZ = roz.zada.map(dira);
    if (ster && b.celo === 'na') otvC.push({ x: W / 2, y: t + ster.h / 2, w: Wi, h: ster.h, druh: 'sterbina' });
    deska(b.celo, b.tlCelo, 0, b.tlCelo, otvC, 'celo', 'Čelo', ster && b.celo === 'v' ? ster.y1 : 0);
    deska(b.zada, b.tlZada, D - b.tlZada, D, otvZ, 'zada', 'Záda');
    if (ster) {
      const h = ster.h, zS = b.celo === 'na' ? b.tlCelo : 0, zK = ster.lom ? D - b.tlZada - h : ster.delka, dl = zK - zS, y0 = t + h;
      if (dl > 0) dily.push({ id: 'sterb', nazev: 'Deska štěrbiny', ks: 1, delka: Math.max(Wi, dl), sirka: Math.min(Wi, dl), tl: t, pozn: '', kresba: { w: Wi, h: dl, otvory: [] }, telesa: [{ osa: 'y', a: y0, b: y0 + t, obrys: obd(t, zS, W - t, zK) }] });
      if (ster.lom && !ster.mezera) { const v = ster.top - y0 - t; dily.push({ id: 'sterb2', nazev: 'Svislá deska štěrbiny', ks: 1, delka: Math.max(Wi, v), sirka: Math.min(Wi, v), tl: t, pozn: '', kresba: { w: Wi, h: v, otvory: [] }, telesa: [{ osa: 'z', a: zK - t, b: zK, obrys: obd(t, y0 + t, W - t, ster.top) }] }); }
    }
    if (pas) dily.push({ id: 'pricka', nazev: 'Příčka s otvorem měniče', ks: 1, delka: Math.max(Wi, Di), sirka: Math.min(Wi, Di), tl: t, pozn: `spodní plocha ve výšce ${Q.yPr} mm od spodku bedny`, kresba: { w: Wi, h: Di, otvory: roz.pricka.map((q) => ({ x: q.x - t, y: q.y - b.tlCelo, r: q.vyrez / 2, druh: q.druh, vnejsi: q.d })) },
      telesa: [{ osa: 'y', a: Q.yPr, b: Q.yPr + t, obrys: obd(t, b.tlCelo, W - t, D - b.tlZada), diry: roz.pricka.map((q) => ({ x: q.x, y: q.y, r: q.vyrez / 2 })) }] });
    if (vy.length) dily.push({ id: 'vyztuha', nazev: 'Výztuha – rám', ks: vy.length, delka: Math.max(Wi, Di), sirka: Math.min(Wi, Di), tl: t, pozn: `střed ve výšce ${vy.join(', ')} mm od spodku bedny`, kresba: { w: Wi, h: Di, otvory: [{ x: Wi / 2, y: Di / 2, w: Q.otvor[0], h: Q.otvor[1], druh: 'okno' }] },
      telesa: vy.map((y) => ({ osa: 'y', a: y - t / 2, b: y + t / 2, obrys: obd(t, b.tlCelo, W - t, D - b.tlZada), diry: [{ x: W / 2, y: b.tlCelo + Di / 2, w: Q.otvor[0], h: Q.otvor[1] }] })) });
    for (const d of dily) for (const k of ['delka', 'sirka', 'tl']) d[k] = r1(d[k]);
    if (dily.some((d) => !(d.sirka > 5))) return { chyba: 'Z těchto rozměrů nejde postavit bednu s požadovaným objemem.', upraveno };

    const mat = MATERIALY[b.mat] || MATERIALY.mdf, objemDilu = dily.reduce((s, d) => s + d.telesa.reduce((a, q) => a + objemTelesa(q), 0), 0);
    // největší volná pole stěn mezi výztuhami → odhad první rezonance
    const uzly = pas ? [t, Q.yPr, H - t] : [t, ...vy, H - t], pole = Math.max(...uzly.slice(1).map((y, i) => y - uzly[i])), hz = (a, c, tl) => R.deskaHz(a, c, tl, mat.E, mat.ro);
    return { W, H, D, Wi, Hi, Di, o, cisty: Q.cisty, P, ster, roz, vy, vyChybi: pas ? 0 : (b.vyztuhy || 0) - vy.length, cistyP: Q.cistyP, yPr: Q.yPr, hH: Q.hH, hD: Q.hD, ram: Q.ram, dily, upraveno, r, spoj: T, bedna: b,
      plochaDilu: dily.reduce((s, d) => s + d.ks * d.delka * d.sirka, 0) / 1e6, hmotnost: objemDilu / 1e9 * mat.ro, objemDilu, mat, vnitrniPlocha: 2 * (Wi * Hi + Wi * Di + Hi * Di) / 1e6,
      steny: { bok: hz(Di, pole, t), zada: hz(Wi, pole, b.tlZada), viko: hz(Wi, Di, t) }, pole };
  }

  /* ============================================================ kontrola návrhu ============================================================ */
  // v přeložené stránce desetinná tečka, jinak čárka
  const CARKA = () => (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? '.' : ','), F = (x, d = 0) => (isFinite(x) ? x.toFixed(d).replace('.', CARKA()) : '–');
  /** Seznam nálezů {u: 'chyba' | 'pozor' | 'tip' | 'ok', t, r}. S = soustava, U = souhrn, B = bedna. */
  function kontroly(N, ts, m, S, U, B, vz) {
    const o = [], dej = (u, t, r) => o.push({ u, t, r: r || '' }), reflex = N.typ === 'reflex', pas = N.typ === 'pasmova', zar = N.typ === 'pasivni', trub = reflex || pas, lad = reflex || zar;
    if (m.qts > 0.7 && lad) dej('chyba', `Qts ${F(m.qts, 2)} je na ${zar ? 'pasivní zářič' : 'bassreflex'} příliš vysoké`, 'Rovnou charakteristiku nelze naladit. Zvolte uzavřenou bednu.');
    else if (m.ebp < 50 && lad) dej('pozor', `Reproduktor má EBP ${F(m.ebp)} a hodí se spíš do uzavřené bedny`, 'Pomocné pravidlo: kolem 50 uzavřená, kolem 100 bassreflex.');
    else if (m.ebp > 100 && N.typ === 'uzavrena') dej('tip', `Reproduktor má EBP ${F(m.ebp)}, víc basu dá v bassreflexu`, 'Uzavřená bedna bude fungovat, jen s vyšším mezním kmitočtem.');
    if (N.typ === 'uzavrena') {
      if (S.qtc > 1.1) dej('pozor', `Qtc ${F(S.qtc, 2)}: bas bude zdůrazněný a dunivý`, 'Zvětšete objem nebo bednu vyplňte.');
      else dej('ok', `Qtc ${F(S.qtc, 2)}, rezonance v bedně ${F(S.fc, 1)} Hz`);
      if (N.lt && N.lt.je && U.zdvih > 1.01) dej('tip', `Úprava basu zvedá napětí až ${F(U.zdvih, 1)}krát, zesilovač potřebuje ${F(N.prikon * U.zdvih * U.zdvih)} W`, 'Hlídejte výchylku. Každá oktáva dolů stojí čtyřikrát větší zdvih membrány.');
    } else if ((pas ? U.spicka : U.spickaB) > 3) dej('pozor', `Charakteristika má převýšení ${F(pas ? U.spicka : U.spickaB, 1)} dB u ${F(pas ? U.fSpicka : U.fSpickaB)} Hz`, pas ? 'Zvětšete přední komoru.' : 'Zmenšete objem nebo laďte níž.');
    if ((N.typ === 'uzavrena' || pas) && R.kladne(N.qmc) && N.qmc > S.qmcMax) dej('tip', `Zvolené tlumení Qmc ${F(N.qmc, 1)} nemůže být vyšší než ${F(S.qmcMax, 1)}`, 'Počítá se s nejvyšší možnou hodnotou, tedy jen se ztrátami reproduktoru.');
    if (pas) {
      dej('ok', `Hraje od ${F(U.f3)} do ${F(U.f3h)} Hz, hlasitost proti samotnému měniči ${U.zisk < 0 ? '−' : '+'}${F(Math.abs(U.zisk), 1)} dB`);
      dej('tip', 'Pásmová propust hraje jen basy', `Nad ${F(U.f3h)} Hz musí hrát jiné reproduktory. Zbytky vyšších tónů z nátrubku odřízne dolní propust zesilovače.`);
      if (U.f3h / U.f3 < 1.6) dej('pozor', `Pásmo je úzké, jen ${F(Math.log2(U.f3h / U.f3), 1)} oktávy`, 'Bas bude hučet na jednom tónu. Zvětšete přední komoru.');
      if (N.vyskac.je) dej('tip', 'Vysokotónový reproduktor se do pásmové propusti nedává', 'S touto bednou se nepočítá.');
    }
    if (lad && N.vypln === 'plna') dej('pozor', zar ? 'Bedna s pasivním zářičem se celá nevyplňuje' : 'Bassreflex se celý nevyplňuje', 'Vata tlumí rezonanci, na které stojí. Obložte jen stěny a nechte volnou cestu k nátrubku.');
    if (zar) {
      const z = N.pz, x = z.xmax;
      if (S.pridat < -0.005 * S.m0 * 1000) dej('chyba', `Zářič je na ${F(N.fb, 1)} Hz příliš těžký`, `I bez závaží naladí tuto bednu na ${F(S.fbBez, 1)} Hz. Laďte níž, zmenšete bednu, nebo použijte větší či lehčí zářič.`);
      else dej('ok', `Na ${z.n > 1 ? 'každý zářič' : 'zářič'} přidejte ${F(Math.max(0, S.pridat), S.pridat < 20 ? 1 : 0)} g, ladění pak vyjde ${F(N.fb, 1)} Hz`);
      if (S.pridat > 3 * S.m0 * 1000) dej('pozor', `Závaží je víc než třikrát těžší než membrána zářiče`, 'Závěs se může prověsit. Použijte víc zářičů, nebo zářič s větší plochou.');
      if (x) { if (U.xp > x * 1.0001) dej('pozor', `Pasivní zářič se vychýlí o ${F(U.xp, 1)} mm u ${F(U.fxp)} Hz, víc než jeho Xmax ${F(x, 1)} mm`, `Od ${F(N.fmin)} Hz unese ${F(U.pR)} W. Pomůže druhý nebo větší zářič.`); else dej('ok', `Výchylka zářiče ${F(U.xp, 1)} mm z ${F(x, 1)} mm`); }
      if (m.vd && S.Spz * S.Xpz < 2 * m.vd) dej('tip', `Zářiče přesunou ${F(S.Spz * S.Xpz / m.vd, 1)}krát tolik vzduchu co basový měnič`, 'Výrobci doporučují aspoň dvojnásobek. Jinak je při velké hlasitosti brzdí.');
      if (S.fNul > N.fmin) dej('pozor', `Na ${F(S.fNul)} Hz se zvuk zářiče a měniče vyruší`, 'Kmitočet leží v hudebním pásmu. Laďte níž, nebo použijte zářič s měkčím závěsem.');
      if (z.n === 1 && S.m1 > 0.06) dej('tip', `Jediný zářič s hmotou ${F(S.m1 * 1000)} g bednou znatelně zatřese`, 'Dva proti sobě (vpředu a vzadu) se vzájemně vyrovnají.');
    }
    if (m.xmax) {
      if (U.x > m.xmax * 1000 * 1.0001) dej('pozor', `Při ${F(N.prikon)} W je výchylka ${F(U.x, 1)} mm u ${F(U.fx)} Hz, víc než Xmax ${F(m.xmax * 1000, 1)} mm`, `Od ${F(N.fmin)} Hz unese ${F(U.pX)} W. ` + (lad ? 'Pomůže subsonický filtr nebo menší příkon.' : 'Pomůže menší příkon nebo menší bedna.'));
      else dej('ok', `Výchylka ${F(U.x, 1)} mm z ${F(m.xmax * 1000, 1)} mm při ${F(N.prikon)} W`);
      if (lad && !(N.hp && N.hp.rad)) dej('tip', `Pod ${F(N.fb)} Hz membránu nic nebrzdí`, `Subsonický filtr kolem ${F(N.fb * 0.8)} Hz ji ochrání.`);
    }
    if (m.pmax && N.prikon > m.pmax * 1.0001) dej('pozor', `Buzení ${F(N.prikon)} W překračuje tepelnou zatížitelnost ${F(m.pmax)} W`);
    else if (m.pmax && N.prikon > U.pP * 1.0001) dej('pozor', `Ekvalizace zvedá příkon až na ${F(N.prikon * U.zdvih * U.zdvih)} W, reproduktor unese ${F(m.pmax)} W`, 'Snižte zdvih nebo hlasitost.');
    if (N.iso) dej('tip', 'Zdvojené měniče zapojte s opačnou polaritou', 'Jsou čelem k sobě a musí se pohybovat stejným směrem. Bedna je poloviční, potřebuje ale dvojnásobný příkon.');
    if (U.zMin < ZMIN) dej('pozor', `Impedance klesá na ${F(U.zMin, 1)} Ω, to většina zesilovačů neunese`, m.celkem > 1 && m.np > 1 ? 'Zapojte měniče sériově.' : 'Použijte reproduktor s vyšší impedancí, nebo zesilovač stavěný na takovou zátěž.');
    if (trub && B && B.P) {
      const v = U.v, S1 = B.P.S1 * 1e4;
      if (B.P.L <= (N.port.druh === 'sterbina' || N.port.kde !== 'zada' ? N.bedna.tlCelo : N.bedna.tlZada)) dej('chyba', B.P.L < 1 ? `Na ${F(N.fb, 1)} Hz se tento nátrubek naladit nedá` : `Nátrubek by musel být dlouhý jen ${F(B.P.L)} mm`, 'Zvětšete průřez nebo laďte níž.');
      if (v > N.vMax * 1.0001) dej('pozor', `Vzduch v nátrubku poteče až ${F(v, 1)} m/s u ${F(U.fv)} Hz`, `Nad ${F(N.vMax)} m/s bývá slyšet šum. Zvětšete průřez, nátrubek se tím prodlouží.`); else dej('ok', `Rychlost v nátrubku nejvýš ${F(v, 1)} m/s`);
      const Smin = m.vd && !pas ? R.plochaSmall(N.fb, m.vd) * 1e4 : 0; if (Smin > S1 * B.P.n * 1.02) dej('tip', `Small doporučuje průřez aspoň ${F(Smin)} cm², navrženo ${F(S1 * B.P.n)} cm²`, 'Platí pro plný zdvih membrány. Při menší hlasitosti stačí i užší.');
      if (B.P.rez < 4 * (N.vyh && N.vyh.je ? N.vyh.f : 300) && B.P.rez < 900) dej('tip', `Nátrubek sám rezonuje kolem ${F(B.P.rez)} Hz`, pas ? 'Dolní propust zesilovače ho potlačí.' : 'Zní-li to do středů, dejte ho na záda.');
      if (B.P.druh === 'trubka') {
        const vol = B.Di - (B.P.Lz - (N.port.kde === 'zada' ? N.bedna.tlZada : N.bedna.tlCelo));
        if (vol < 0) dej('chyba', `Nátrubek je o ${F(-vol)} mm delší než vnitřní hloubka`, 'Použijte koleno, menší průměr, štěrbinu nebo hlubší bednu.');
        else if (vol < N.port.d) dej('pozor', `Za koncem nátrubku zbývá jen ${F(vol)} mm`, `Nechte aspoň jeho průměr (${F(N.port.d)} mm), jinak se bedna naladí níž.`);
        if (N.port.kde === 'zada' && !pas) for (const z of B.roz.zada) if (z.druh === 'natrubek') for (const c of B.roz.celo) if (c.druh !== 'natrubek' && Math.hypot(c.x - z.x, c.y - z.y) < (c.vyrez + z.vyrez) / 2 && c.hloubka + z.hloubka > B.Di - 20) dej('chyba', 'Nátrubek na zádech naráží do reproduktoru', 'Přesuňte ho na čelo nebo prohlubte bednu.');
      } else if (B.ster.mezera) dej('chyba', `Štěrbina dlouhá ${F(B.P.Lz)} mm je na rovnou moc dlouhá a na zalomenou moc krátká`, 'Změňte trochu její výšku nebo hloubku bedny.');
      else if (!B.ster.vejde) dej('chyba', 'Zalomená štěrbina se do bedny nevejde', 'Snižte její výšku nebo laďte výš.');
      else if (N.port.h < 15) dej('pozor', `Štěrbina vysoká ${F(N.port.h)} mm má velké tření o stěny`, 'Skutečné ladění i účinnost budou nižší než výpočet.');
      if (B.P.fbSkut) { const od = B.P.fbSkut / N.fb - 1; if (B.cisty <= 0 || (pas && B.cistyP <= 0)) dej('chyba', 'Vnitřní díly zaberou víc místa, než má bedna', 'Zvětšete bednu nebo zkraťte nátrubek.'); else if (Math.abs(od) > 0.03) dej('pozor', `Se skutečným objemem vyjde ladění ${F(B.P.fbSkut, 1)} Hz místo ${F(N.fb, 1)} Hz`, 'Upravte rozměry bedny, nebo převezměte objem do návrhu.'); }
    }
    if (B && !B.chyba) {
      const b = B.bedna, od = B.cisty / N.vb - 1;
      if (Math.abs(od) > 0.03) dej('pozor', `Bedna má čistý objem ${F(B.cisty, 1)} l, návrh počítá s ${F(N.vb, 1)} l`, 'Upravte rozměry nebo převezměte objem do návrhu.'); else dej('ok', `Čistý objem ${F(B.cisty, 1)} l odpovídá návrhu`);
      if (B.roz.mezera < 8) dej('chyba', 'Prvky se na čelo nad sebe nevejdou', `Chybí ${F((8 - B.roz.mezera) * (B.roz.celo.length + 1))} mm výšky.`);
      for (const c of B.roz.celo) {
        const jm = { bas: 'Reproduktor', vyskac: 'Vysokotónový reproduktor', natrubek: 'Nátrubek', pasiv: 'Pasivní zářič' }[c.druh], mez = c.druh === 'natrubek' ? 0 : b.celo === 'na' ? 4 : B.bedna.tl - (b.celo === 'falc' ? B.r : 0) + 2;
        if (c.x - c.d / 2 < mez || c.x + c.d / 2 > B.W - mez) { dej('chyba', `${jm} (${F(c.d)} mm) je širší než čelo`, 'Rozšiřte bednu.'); break; }
        if (c.x - c.vyrez / 2 < b.tl || c.x + c.vyrez / 2 > B.W - b.tl) { dej('chyba', `${jm}: výřez zasahuje do boků`, 'Rozšiřte bednu.'); break; }
        if (c.y + c.vyrez / 2 > (pas ? B.yPr : B.H - b.tl) || c.y - c.vyrez / 2 < B.roz.y0) { dej('chyba', `${jm} zasahuje mimo vnitřek bedny`, 'Zmenšete svislý posun.'); break; }
      }
      const s = [...B.roz.celo].sort((p, q) => q.y - p.y); for (let i = 1; i < s.length; i++) if (Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y) < (s[i].d + s[i - 1].d) / 2 - 0.5) { dej('chyba', 'Prvky na čele se překrývají', 'Zvětšete výšku nebo upravte posun.'); break; }
      if (pas) {
        const od2 = B.cistyP / N.vp - 1; if (Math.abs(od2) > 0.03) dej('pozor', `Přední komora má ${F(B.cistyP, 1)} l, návrh počítá s ${F(N.vp, 1)} l`, 'Upravte rozměry nebo převezměte objem do návrhu.');
        if (N.pocet > 2) dej('chyba', 'Na příčku se vejdou nejvýš dva měniče vedle sebe', 'Snižte počet, nebo zvolte jiný typ bedny.');
        const sir = Math.min(B.Wi, B.Di), del = Math.max(B.Wi, B.Di); if (ts.vnejsi + 10 > sir || N.pocet * (ts.vnejsi + 10) > del) dej('chyba', `Reproduktor (${F(ts.vnejsi)} mm) se nevejde na příčku ${F(B.Wi)} × ${F(B.Di)} mm`, 'Rozšiřte nebo prohlubte bednu.');
        if (ts.hloubka + 15 > B.hH) dej('chyba', `Reproduktor hluboký ${F(ts.hloubka)} mm se nevejde do horní komory vysoké ${F(B.hH)} mm`, 'Zmenšete půdorys bedny, komora pak bude vyšší.');
        const dno = B.ster ? (B.ster.lom ? B.ster.top + 5 : B.ster.y1) : B.roz.y0, volno = B.yPr - dno, dv = B.P && B.P.druh === 'trubka' ? N.port.d + 2 * N.port.stena : 0, dolu = N.iso ? ts.hloubka + 15 : 0;
        if (volno < Math.max(40, dolu + (dv ? dv + 24 : 0), dv ? dv + 16 : 0)) dej('chyba', `Dolní komora vysoká ${F(volno)} mm je na nátrubek${N.iso ? ' a druhý měnič' : ''} nízká`, 'Zmenšete půdorys bedny nebo průměr nátrubku.');
      }
      if (zar && N.pz.n > 1 && N.pz.kde === 'obe' && N.pz.n % 2) dej('tip', 'Lichý počet zářičů se nevyrovná', 'Dejte vpředu i vzadu stejně.');
      if (B.roz.mezeraZ < 8) dej('chyba', 'Zářiče se na záda nad sebe nevejdou', `Chybí ${F((8 - B.roz.mezeraZ) * (B.roz.zada.length + 1))} mm výšky.`);
      for (const c of B.roz.zada) {
        const jm = { natrubek: 'Nátrubek', pasiv: 'Pasivní zářič', svorky: 'Svorkovnice' }[c.druh], kr = pas ? (c.druh === 'svorky' ? [B.yPr + b.tl, B.H - b.tl] : [B.roz.y0, B.yPr]) : [B.roz.y0, B.H - b.tl];
        if (c.x - c.vyrez / 2 < b.tl || c.x + c.vyrez / 2 > B.W - b.tl || c.y - c.vyrez / 2 < kr[0] || c.y + c.vyrez / 2 > kr[1]) { dej('chyba', `${jm} se nevejde na záda`, 'Zvětšete bednu nebo zmenšete otvor.'); break; }
        if (c.druh !== 'svorky' && B.roz.zada.some((q) => q !== c && Math.hypot(q.x - c.x, q.y - c.y) < (q.d + c.d) / 2 - 0.5)) { dej('chyba', 'Prvky na zádech se překrývají', 'Zvětšete výšku bedny.'); break; }
        if (c.druh === 'svorky' && !pas && B.roz.celo.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < (q.vyrez + c.vyrez) / 2 && q.hloubka + c.hloubka > B.Di)) { dej('chyba', 'Svorkovnice na zádech naráží do reproduktoru nebo nátrubku', 'Prohlubte bednu, nebo zvolte menší svorkovnici.'); break; }
        if (c.druh === 'pasiv') { const n = B.roz.celo.find((q) => Math.hypot(q.x - c.x, q.y - c.y) < (q.vyrez + c.vyrez) / 2 && q.hloubka + c.hloubka + (N.pz.xmax || 0) > B.Di - 10); if (n) { dej('chyba', 'Pasivní zářič na zádech naráží do reproduktoru', 'Prohlubte bednu.'); break; } }
      }
      if (zar && N.pz.hloubka + (N.pz.xmax || 0) + 10 > B.Di) dej('chyba', `Pasivní zářič hluboký ${F(N.pz.hloubka)} mm potřebuje i místo na výchylku`, 'Prohlubte bednu.');
      const nad = pas ? 0 : ts.hloubka + 15 - (B.Di); if (nad > 0) dej('chyba', nad <= 15 ? `Za magnetem reproduktoru zbývá jen ${F(15 - nad)} mm` : `Reproduktor hluboký ${F(ts.hloubka)} mm se nevejde do hloubky ${F(B.Di)} mm`, 'Prohlubte bednu, za magnetem nechte aspoň 15 mm.');
      if (B.vyChybi > 0) dej('pozor', `Pro ${B.vyChybi === 1 ? 'jednu výztuhu' : B.vyChybi + ' výztuhy'} není mezi reproduktory místo`, 'Počítá se jen s těmi, které se vejdou.');
      const nej = Math.min(B.steny.bok, B.steny.zada, B.steny.viko); if (nej < 200) dej('tip', `Největší stěna může znít kolem ${F(nej)} Hz`, 'Orientační odhad. Přidejte výztuhu nebo použijte tlustší desku.');
      const v = [B.Wi, B.Hi, B.Di].sort((p, q) => p - q); if (v[1] / v[0] < 1.08 || v[2] / v[1] < 1.08) dej('tip', 'Dva vnitřní rozměry jsou skoro stejné', 'Stojaté vlny se sečtou na jednom kmitočtu. Změňte poměr stran.');
      const ld = v[2]; if (N.vyh && N.vyh.je && vz.c / 2 / (ld / 1000) < N.vyh.f && N.vypln === 'zadna') dej('tip', `První stojatá vlna ${F(vz.c / 2 / (ld / 1000))} Hz leží v pásmu basového reproduktoru`, 'Obložte stěny rounem.');
      if (B.upraveno.includes('celo')) dej('tip', 'Se štěrbinou u dna se čelo vkládá mezi stěny místo polodrážky');
    }
    if (U.zMin < m.z * 0.8 && U.zMin >= ZMIN) dej('tip', `Impedance klesá až na ${F(U.zMin, 1)} Ω`, 'Zkontrolujte, zda ji zesilovač unese.');
    const p = { chyba: 0, pozor: 1, tip: 2, ok: 3 }; return o.sort((a, c) => p[a.u] - p[c.u]);
  }

  /** Nález k impedanci celé soustavy s výhybkou (z = nejmenší hodnota v Ω, f = kde); [] = v pořádku. */
  const kontrolaVyhybky = (z, f) => (z < ZMIN ? [{ u: 'pozor', t: `S výhybkou klesá impedance na ${F(z, 1)} Ω u ${F(f)} Hz, to většina zesilovačů neunese`, r: 'Změňte dělicí kmitočet nebo typ výhybky, případně součástky dolaďte.' }] : []);

  /** Kusovník pro Řezný plán (formát „kusovnik-v1“). */
  function proReznyPlan(B, nazev, ks = 1) {
    const desky = new Map(), jm = (tl) => `${B.mat.nazev} ${String(tl).replace('.', ',')} mm`;
    const dilce = B.dily.map((d) => { if (!desky.has(d.tl)) desky.set(d.tl, { material: jm(d.tl), delka: B.mat.deska[0], sirka: B.mat.deska[1], tloustka: d.tl, vlakna: B.mat.vlakna });
      return { nazev: d.nazev, delka: d.delka, sirka: d.sirka, ks: d.ks * ks, material: jm(d.tl), tl: d.tl, vlakna: B.mat.vlakna && ['bok', 'celo', 'zada'].includes(d.id), smerVlaken: B.mat.vlakna && ['bok', 'celo', 'zada'].includes(d.id) ? 'delka' : 'volny', hrany: { d1: '', d2: '', s1: '', s2: '' }, pozn: d.pozn }; });
    return { format: 'kusovnik-v1', zdroj: 'Reproboxy na míru', projekt: nazev || '', dilce, hrany_typy: [], desky: [...desky.values()] };
  }

  const API = { ZMIN, kontrolaVyhybky, MATERIALY, SPOJE, DESKY, VYPLN, POMERY, objemMenice, natrubek, spocti, kontroly, proReznyPlan, plocha, objemTelesa, F };
  if (uzel) module.exports = API; else window.REPRO_BEDNA = API;
})();
