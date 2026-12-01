/* Knihařské přípravky – výpočty (bez DOM, spustitelné v node):
   tloušťka papíru z gramáže a objemu, počet složek (archů) ze stran a skladu, šířka hřbetu bloku a obálky,
   rozestupy stanic podle výšky bloku a vazby (kettle stitch, pásky, koptská, dlouhý steh, japonská), otvory japonské vazby,
   délka nitě (orientačně), přítlak lisu ze šroubů a průhyb žebrované desky.
   Typické hodnoty papírů a součinitelů tření jsou z paměti – ověřit měřením (stav 12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const AKTUALIZACE = '12/2026';

  /** Formáty bloku: [šířka, výška] v mm (výška = podél hřbetu). */
  const FORMATY = {
    A6: { nazev: 'A6 (105 × 148)', s: 105, v: 148 },
    A5: { nazev: 'A5 (148 × 210)', s: 148, v: 210 },
    B5: { nazev: 'B5 (176 × 250)', s: 176, v: 250 },
    A4: { nazev: 'A4 (210 × 297)', s: 210, v: 297 },
    ctverec: { nazev: 'čtverec 150 × 150', s: 150, v: 150 },
    vlastni: { nazev: 'vlastní rozměr', s: 0, v: 0 },
  };
  /** Papíry: objem (bulk) v cm³/g → tloušťka listu [µm] = gramáž × objem. Typické – ověřit mikrometrem (12/2026). */
  const PAPIRY = {
    kancelar: { nazev: 'kancelářský / kopírovací', objem: 1.25, gramaz: 80 },
    ofset: { nazev: 'ofsetový (nenatíraný)', objem: 1.3, gramaz: 90 },
    objemovy: { nazev: 'objemový knižní', objem: 1.8, gramaz: 80 },
    kridovy: { nazev: 'křídový (natíraný)', objem: 0.9, gramaz: 115 },
    recykl: { nazev: 'recyklovaný', objem: 1.4, gramaz: 80 },
    akvarel: { nazev: 'akvarelový / skicák', objem: 1.6, gramaz: 200 },
    washi: { nazev: 'japonský (washi)', objem: 1.7, gramaz: 40 },
    vlastni: { nazev: 'vlastní tloušťka', objem: 0, gramaz: 0 },
  };
  /** Sklad archu: kolikrát přeložený arch → listů a stran z jednoho archu. */
  const SKLADY = {
    folio: { nazev: 'folio (1× přeložený)', lomu: 1 },
    kvarto: { nazev: 'kvarto (2× přeložený)', lomu: 2 },
    oktava: { nazev: 'oktáva (3× přeložený)', lomu: 3 },
  };
  /** Vazby: nabobtnání hřbetu nití (× průměr nitě na složku), složky ano/ne, výchozí okraje stanic. */
  const VAZBY = {
    kettle: { nazev: 'kettle stitch (řetízkový steh)', nabobtnani: 1, slozky: true, okraj: 15 },
    pasky: { nazev: 'šití na pásky (tapes)', nabobtnani: 1, slozky: true, okraj: 15 },
    koptska: { nazev: 'koptská vazba', nabobtnani: 1, slozky: true, okraj: 15 },
    dlouhy: { nazev: 'dlouhý steh (long stitch)', nabobtnani: 1, slozky: true, okraj: 20 },
    japonska: { nazev: 'japonská vazba (prošívaná)', nabobtnani: 0, slozky: false, okraj: 20 },
  };
  /** Vzory japonské vazby jako parametrizace: druhá řada otvorů, rohové otvory, výchozí počet otvorů hlavní řady. */
  const VZORY = {
    yotsume: { nazev: 'čtyři otvory (yotsume)', rada2: 'zadna', rohy: false, otvoru: 4 },
    koki: { nazev: 'šlechtická (kōki) – zpevněné rohy', rada2: 'zadna', rohy: true, otvoru: 4 },
    kikko: { nazev: 'želví krunýř (kikkō)', rada2: 'vnitrni', rohy: false, otvoru: 4 },
    asanoha: { nazev: 'konopný list (asa-no-ha)', rada2: 'mezi', rohy: false, otvoru: 4 },
    vlastni: { nazev: 'vlastní parametry', rada2: null, rohy: null, otvoru: 0 },
  };
  /** Součinitel utahovacího momentu K (F = M / (K · d)): kovový závit nemazaný ≈ 0,2, tištěný závit ≈ 0,3. Orientačně. */
  const K_ZAVITU = { kov: 0.2, tisteny: 0.3 };
  const REZERVA_NITE = 0.1, KONCE_NITE = 200;

  /** Rozměr bloku [šířka, výška] z formátu (nebo vlastní). */
  function rozmer(b) {
    const f = FORMATY[b.format];
    return !f || b.format === 'vlastni' ? { s: b.sirka, v: b.vyska } : { s: f.s, v: f.v };
  }
  /** Tloušťka listu v mm (vlastní > 0 má přednost). */
  function tloustkaListu(b) {
    if (b.papir === 'vlastni' || b.tloustka > 0) return b.tloustka;
    const p = PAPIRY[b.papir] || PAPIRY.kancelar;
    return b.gramaz * p.objem / 1000;
  }
  /** Složky: stran na složku = 4 · 2^(lomů − 1) · archů vložených do sebe; počet složek zaokrouhlený nahoru. */
  function slozky(b) {
    const lomu = (SKLADY[b.sklad] || SKLADY.folio).lomu;
    const stranArch = 4 * 2 ** (lomu - 1), stranSlozky = stranArch * b.archu;
    const pocet = Math.max(1, Math.ceil(b.strany / stranSlozky));
    return { stranArch, stranSlozky, listuSlozky: stranSlozky / 2, pocet, stran: pocet * stranSlozky, prazdnych: pocet * stranSlozky - b.strany,
      archu: pocet * b.archu };
  }
  /** Šířka hřbetu: blok = listy · t + nabobtnání (složky · Ø nitě · součinitel vazby), obálka = blok + 2 · tloušťka desek. */
  function hrbet(b) {
    const v = VAZBY[b.vazba] || VAZBY.kettle, t = tloustkaListu(b), sl = slozky(b);
    const listu = v.slozky ? sl.stran / 2 : Math.ceil(b.strany / 2);
    const papir = listu * t, nabobtnani = v.slozky ? sl.pocet * b.nit * v.nabobtnani : 0;
    const blok = papir + nabobtnani;
    return { t, listu, papir, nabobtnani, blok, obalka: blok + 2 * b.desky, slozek: v.slozky ? sl.pocet : 0, tSlozky: sl.listuSlozky * t };
  }

  const rovnomerne = (a, b, n) => (n <= 1 ? [(a + b) / 2] : Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1)));
  /** Stanice šití podél hřbetu (mm od hlavy) podle vazby. s = projekt.stanice, H = výška bloku.
      → {x: [...], typ: ['kettle'|'steh'|'pasek'|'par'|'skupina'], pasky: [{od, do}]} */
  function stanice(H, s, vazba) {
    const a = s.okrajH, b = H - s.okrajP, L = b - a, x = [], typ = [], pasky = [];
    if (vazba === 'pasky') {
      x.push(a); typ.push('kettle');
      for (let j = 0; j < s.pasku; j++) {
        const c = a + (j + 1) * L / (s.pasku + 1), d = s.pasek / 2 + 1;
        x.push(c - d, c + d); typ.push('pasek', 'pasek'); pasky.push({ od: c - s.pasek / 2, do: c + s.pasek / 2, stred: c });
      }
      x.push(b); typ.push('kettle');
    } else if (vazba === 'koptska') {
      const r = s.roztec, cs = rovnomerne(a + r / 2, b - r / 2, s.pary);
      for (const c of cs) { x.push(c - r / 2, c + r / 2); typ.push('par', 'par'); }
    } else if (vazba === 'dlouhy') {
      const r = s.roztec, g = (s.vSkupine - 1) * r, cs = rovnomerne(a + g / 2, b - g / 2, s.skupin);
      for (const c of cs) for (let i = 0; i < s.vSkupine; i++) { x.push(c - g / 2 + i * r); typ.push('skupina'); }
    } else {
      rovnomerne(a, b, s.pocet).forEach((v, i, A) => { x.push(v); typ.push(i === 0 || i === A.length - 1 ? 'kettle' : 'steh'); });
    }
    return { x, typ, pasky };
  }
  /** Vzor japonské vazby (rada2, rohy) – u „vlastní“ z polí projektu. */
  function vzorJaponske(j) {
    const v = VZORY[j.vzor] || VZORY.yotsume;
    return j.vzor === 'vlastni' ? { rada2: j.rada2, rohy: j.rohy } : { rada2: v.rada2, rohy: v.rohy };
  }
  /** Otvory japonské vazby: x od hlavy, y od hřbetu. Hlavní řada n otvorů rovnoměrně mezi okraji na vzdálenosti a,
      druhá řada (vzdálenost b) mezi otvory / u vnitřních otvorů / u všech, rohové otvory v polovině okraje na hlavní řadě. */
  function japonskeOtvory(H, j) {
    const vz = vzorJaponske(j), a = j.odHrbetu, b = j.rada2Od, out = [];
    const hl = rovnomerne(j.okrajH, H - j.okrajP, j.otvoru);
    hl.forEach((x, i) => out.push({ x, y: a, rada: 1, typ: 'hlavni', i }));
    if (vz.rada2 === 'mezi') for (let i = 0; i + 1 < hl.length; i++) out.push({ x: (hl[i] + hl[i + 1]) / 2, y: b, rada: 2, typ: 'druha' });
    else if (vz.rada2 === 'vnitrni') for (let i = 1; i + 1 < hl.length; i++) out.push({ x: hl[i], y: b, rada: 2, typ: 'druha' });
    else if (vz.rada2 === 'vsechny') for (const x of hl) out.push({ x, y: b, rada: 2, typ: 'druha' });
    if (vz.rohy) { out.push({ x: j.okrajH / 2, y: a, rada: 1, typ: 'roh' }); out.push({ x: H - j.okrajP / 2, y: a, rada: 1, typ: 'roh' }); }
    out.sort((p, q) => p.x - q.x || p.y - q.y);
    return out;
  }

  /** Délka nitě (mm, orientačně, včetně rezervy 10 % a 2 × 10 cm na uzly):
      kettle / pásky: složky · (rozpětí stanic + n · (2 · tl. složky + 2) + 2 · 15 smyčka kettle),
      koptská: složky · (rozpětí + n · (4 · tl. složky + 10)) + 2 · n · (2 · 10 + 2 · tl. desek) – přišití desek,
      dlouhý steh: složky · (2 · rozpětí + 2 · n · (tl. složky + tl. desek)),
      japonská: 2 · rozpětí hlavní řady + Σ otvorů (2y + T + 2T) + ovinutí hlavy a paty 2 · (2a + T) + Σ druhé řady 2|y − a|,
      T = hřbet bloku + 2 · tl. desek. */
  function nit(p, H, st, otvory) {
    const b = p.blok, h = hrbet(b), v = b.vazba;
    let zaklad = 0, rozpis = '';
    if (v === 'japonska') {
      const T = h.blok + 2 * b.desky, hl = otvory.filter(o => o.typ === 'hlavni'), span = hl.length > 1 ? hl[hl.length - 1].x - hl[0].x : 0;
      const a = p.japonska.odHrbetu;
      let soucet = 0;
      for (const o of otvory) soucet += 2 * o.y + T + 2 * T + (o.rada === 2 ? 2 * Math.abs(o.y - a) : 0);
      zaklad = 2 * span + soucet + 2 * (2 * a + T);
      rozpis = `2 × ${span.toFixed(0)} podél hřbetu + ${otvory.length} otvorů (ovinutí a průchody) + hlava a pata`;
    } else {
      const x = st.x, n = x.length, span = n > 1 ? Math.max(...x) - Math.min(...x) : 0, S = h.slozek, ts = h.tSlozky;
      if (v === 'koptska') { zaklad = S * (span + n * (4 * ts + 10)) + 2 * n * (2 * 10 + 2 * b.desky); rozpis = `${S} složek × (${span.toFixed(0)} + ${n} řetízků) + přišití desek`; }
      else if (v === 'dlouhy') { zaklad = S * (2 * span + 2 * n * (ts + b.desky)); rozpis = `${S} složek × (2 × ${span.toFixed(0)} + ${n} průchodů obálkou)`; }
      else { zaklad = S * (span + n * (2 * ts + 2) + 30); rozpis = `${S} složek × (${span.toFixed(0)} + ${n} průchodů + smyčky kettle)`; }
    }
    const mm = (zaklad + KONCE_NITE) * (1 + REZERVA_NITE);
    return { mm, zaklad, rozpis, nastaveni: mm > 2500 };
  }

  /** Přítlak lisu: F na tyč = M / (K · d), celkem n · F, tlak na blok F / (š · v). M v N·m, d v mm → N, MPa. */
  function pritlak(M, d, n, K, s, v) {
    const Ftyc = M * 1000 / (K * d), F = n * Ftyc, A = s * v;
    return { Ftyc, F, A, tlak: F / A, kg: F / 9.81 };
  }
  /** Moment setrvačnosti žebrované desky (deska šířky B, tloušťky t + nz žeber zt × hz) → {I, zc, A}. */
  function prurezDesky(B, t, nz, zt, hz) {
    const A1 = B * t, z1 = t / 2, A2 = nz * zt * hz, z2 = t + hz / 2, A = A1 + A2, zc = (A1 * z1 + A2 * z2) / A;
    const I = B * t ** 3 / 12 + A1 * (zc - z1) ** 2 + nz * zt * hz ** 3 / 12 + A2 * (z2 - zc) ** 2;
    return { I, zc, A, Wmin: I / Math.max(zc, t + hz - zc) };
  }
  /** Průhyb uprostřed prostého nosníku pod rovnoměrným zatížením F na rozpětí L: 5 F L³ / (384 E I). */
  const pruhyb = (F, L, E, I) => 5 * F * L ** 3 / (384 * E * I);

  const API = { AKTUALIZACE, FORMATY, PAPIRY, SKLADY, VAZBY, VZORY, K_ZAVITU, REZERVA_NITE, KONCE_NITE,
    rozmer, tloustkaListu, slozky, hrbet, stanice, rovnomerne, vzorJaponske, japonskeOtvory, nit, pritlak, prurezDesky, pruhyb };
  if (uzel) module.exports = API; else window.KNIH_VYP = API;
})();
