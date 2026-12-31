/* ============================================================
   Dřevěné mlýnské převody – jádro výpočtu bez DOM (běží i v node).
   Druhy: kolmy  – palečné kolo s palci na boku věnce + cévník, osy do pravého úhlu (vodní kolo → vřeteno kamene)
          celni  – palečné kolo s palci po obvodu + cévník, osy rovnoběžné
          koliky – dvě kolíková kola do pravého úhlu (kolíky trčí z čel kotoučů)

   Souřadnice palce: u = tečně, v = po šířce palce (kolmy: radiálně, celni: podél osy), h = podél palce;
   h = 0 na roztečné kružnici cév, čelo věnce je v h = −s, špička palce v h = ha.
   Pootočení: kolo o φ, pastorek o θ = φ·N2/N1; při φ = 0 je jedna céva na spojnici středů, palce o půl rozteče vedle.

   Tvar palce = obálka pohybu cévy v soustavě palce (odvalování). U kolmého převodu se céva vůči palci navíc naklání,
   proto se bere nejužší místo přes celou šířku palce. Kontrola záběru (chod) počítá skutečné mezery nezávisle na obálce.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const { kopie, vezmi, poloz, fmt } = G, PI = Math.PI, STOL = uzel ? require('./stolice.js') : window.DPREV_STOL;

  /* ---------- dřeva: hustota (kg/m³, vysušené), dovolené namáhání v ohybu (N/mm², orientační, s rezervou na rázy a vlhko) ---------- */
  const DREVA = {
    habr: { nazev: 'habr', hustota: 800, sigma: 14, barva: '#e3d3ae' },
    akat: { nazev: 'akát', hustota: 770, sigma: 15, barva: '#b99a5b' },
    buk: { nazev: 'buk', hustota: 720, sigma: 12, barva: '#d9b48a' },
    dub: { nazev: 'dub', hustota: 690, sigma: 11, barva: '#b98a56' },
    jasan: { nazev: 'jasan', hustota: 700, sigma: 13, barva: '#dcc59b' },
    jilm: { nazev: 'jilm', hustota: 650, sigma: 10, barva: '#a87c55' },
    jablon: { nazev: 'jabloň / hrušeň', hustota: 740, sigma: 12, barva: '#c98f68' },
    modrin: { nazev: 'modřín', hustota: 600, sigma: 9, barva: '#cf9a66' },
    smrk: { nazev: 'smrk', hustota: 450, sigma: 7, barva: '#e6cd9c' },
    preklizka: { nazev: 'překližka (bříza)', hustota: 680, sigma: 10, barva: '#e0c493' },
  };
  const NAZVY = {
    druh: { kolmy: 'Palečné kolo a cévník, osy kolmé', celni: 'Čelní palečné kolo a cévník', koliky: 'Kolíková kola, osy kolmé' },
    druhKratky: { kolmy: 'do pravého úhlu', celni: 'rovnoběžné hřídele', koliky: 'kolíková kola' },
    tvar: { profil: 'tvarovaný palec', kulaty: 'kulatý kolík' },
    stavba: { loukote: 'věnec z loukotí a ramena', plne: 'plný kotouč' },
    ramena: { objimka: 'kříž kolem hřídele, zaklínovaný', pruchozi: 'ramena skrz hřídel' },
    hridel: { ctyrhran: 'čtyřhran', osmihran: 'osmihran', kulaty: 'kulatý' },
    konce: { rovne: 'rovné, procházejí čelem', cepy: 'osazené čepem' },
    zajisteni: { kolik: 'kolík za věncem', lepene: 'lepené, bez přesahu' },
    ulozeni: { zadne: 'jen kola, bez rámu', stolice: 'dřevěná stolice s ložisky' },
    pastorek: { kolmy: 'Cévník', celni: 'Cévník', koliky: 'Malé kolíkové kolo' },
  };

  const VYCHOZI = {
    verze: 1, nazev: '', druh: 'kolmy',
    prevod: { zadani: 'roztec', N2: 48, N1: 9, p: 100, D: 1528, n: 10, kW: 2, vule: 2 },
    auto: true,
    palec: { tvar: 'profil', sirka: 80, hlava: 30, drikT: 38, drikB: 56, presah: 30, kolik: 12, zajisteni: 'kolik', drevo: 'habr' },
    kolo: { stavba: 'loukote', B: 130, W: 130, vrstvy: 2, dilu: 6, ramena: 'objimka', ramS: 120, ramT: 100, klin: 20, kolikD: 18, drevo: 'dub' },
    h2: { tvar: 'ctyrhran', d: 280 },
    past: { ceva: 50, celo: 60, stena: 22, konce: 'rovne', cep: 38, obruce: true, drevo: 'habr', dreveCela: 'dub' },
    h1: { tvar: 'ctyrhran', d: 90 },
    ulozeni: { typ: 'zadne', tram: 150, vzadu: 0, nahore: 0, klika: false, drevo: 'dub' },
    vykres: { format: 'A3', kdo: '', rezivo: 4000 },
  };
  const VYCTY = {
    druh: ['kolmy', 'celni', 'koliky'], 'prevod.zadani': ['roztec', 'prumer'], 'palec.tvar': ['profil', 'kulaty'], 'palec.zajisteni': ['kolik', 'lepene'],
    'palec.drevo': Object.keys(DREVA), 'kolo.drevo': Object.keys(DREVA), 'past.drevo': Object.keys(DREVA), 'past.dreveCela': Object.keys(DREVA),
    'kolo.stavba': ['loukote', 'plne'], 'kolo.ramena': ['objimka', 'pruchozi'], 'kolo.vrstvy': [2, 3, 4],
    'h1.tvar': ['ctyrhran', 'osmihran', 'kulaty'], 'h2.tvar': ['ctyrhran', 'osmihran', 'kulaty'], 'past.konce': ['rovne', 'cepy'], 'vykres.format': ['A4', 'A3'], 'ulozeni.typ': ['zadne', 'stolice'], 'ulozeni.drevo': Object.keys(DREVA),
  };
  const MEZE = {
    'prevod.N2': [8, 160, true], 'prevod.N1': [5, 80, true], 'prevod.p': [8, 160], 'prevod.D': [40, 5000], 'prevod.n': [0.5, 600], 'prevod.kW': [0, 60], 'prevod.vule': [0.1, 12],
    'palec.sirka': [3, 300], 'palec.hlava': [1, 100], 'palec.drikT': [1.5, 120], 'palec.drikB': [2, 250], 'palec.presah': [0, 120], 'palec.kolik': [1.5, 40],
    'kolo.B': [5, 400], 'kolo.W': [6, 500], 'kolo.dilu': [3, 12, true], 'kolo.ramS': [10, 400], 'kolo.ramT': [5, 300], 'kolo.klin': [3, 60], 'kolo.kolikD': [3, 40],
    'h2.d': [4, 900], 'past.ceva': [3, 120], 'past.celo': [4, 200], 'past.stena': [1.5, 80], 'past.cep': [2, 110], 'h1.d': [4, 600],
    'ulozeni.tram': [6, 400], 'ulozeni.vzadu': [0, 6000], 'ulozeni.nahore': [0, 4000], 'vykres.rezivo': [300, 12000],
  };

  const zaokr = (x, k) => Math.round(Math.round(x / k) * k * 1e4) / 1e4;
  const krokPro = p => (p >= 60 ? 5 : p >= 25 ? 1 : 0.5);
  /** Zaokrouhlení na dílensky rozumný rozměr podle velikosti rozteče. */
  const dil = (x, p) => Math.max(krokPro(p), zaokr(x, krokPro(p)));

  /* ============================================================ kinematika ============================================================ */
  /** Meze polotloušťky palce t(h): obálka cévy (poloměr rho) v soustavě palce. b = šířka palce (kolmy), kulaty = rotační tvar. */
  function obalkaPalce(d, rho, b, kulaty, hs) {
    const { N1, N2, R1, R2, celni } = d, a0 = PI / N2, t = new Float64Array(hs.length).fill(Infinity);
    const maxTh = Math.min(PI * 0.75, Math.acos(Math.max(-1, 1 - (hs[hs.length - 1] + rho * 1.2) / R1)) + 0.05), kroku = 900;
    const vs = kulaty ? [0] : [-b / 2, b / 2];
    for (let i = -kroku; i <= kroku; i++) {   // i nájezdová strana: u kolmých os se tam céva k palci znovu přibližuje
      const th = maxTh * i / kroku, fi = th * N1 / N2, fc = fi - a0;
      if (celni) {
        // střed cévy v soustavě palce (osa palce = +y), céva po pravé straně palce
        const X = R1 * Math.sin(th), Y = R1 + R2 - R1 * Math.cos(th), c = Math.cos(fc), s = Math.sin(fc);
        const x = X * c - Y * s, y = X * s + Y * c - R2;
        for (let k = 0; k < hs.length; k++) { const q = (hs[k] - y) / rho; if (Math.abs(q) < 1) t[k] = Math.min(t[k], x - rho * Math.sqrt(1 - q * q)); }
      } else {
        const xs = R1 * Math.sin(th), h0 = R1 * (1 - Math.cos(th)), c = Math.cos(fc), s = Math.sin(fc);
        for (const dv of vs) {
          const v = R2 + dv, u = kulaty ? xs - v * s : (xs - v * s) / c, k1 = kulaty ? 1 : 1 / c;
          for (let k = 0; k < hs.length; k++) { const q = (hs[k] - h0) / rho; if (Math.abs(q) < 1) t[k] = Math.min(t[k], u - rho * k1 * Math.sqrt(1 - q * q)); }
        }
      }
    }
    for (let k = 1; k < t.length; k++) t[k] = Math.min(t[k], t[k - 1]);   // tvar bez podřezání: směrem ke špičce se jen zužuje
    return t;
  }

  /** Profil palce: krk konstantní (h ≤ 0), hlava podle obálky; vrací body [h, t] od h = 0 a mez výšky hlavy. */
  function profilPalce(d, vule, b, kulaty, hlava, strop = Infinity) {
    const rho = d.r + vule / 2, n = 160, hmax = Math.max(hlava, d.p * 0.55), hs = [];
    for (let i = -20; i < 0; i++) hs.push(rho * i / 20);
    for (let i = 0; i <= n; i++) hs.push(hmax * i / n);
    const t = obalkaPalce(d, rho, b, kulaty, hs), tMez = t[20];
    for (let k = 0; k < t.length; k++) t[k] = Math.min(t[k], strop);   // kulatý kolík: průměr zadaný, obálka jen zaoblí hlavu
    const t0 = t[20], spicka = Math.max(0.12 * Math.max(0, t0), 0.01 * d.p);
    let hTip = hmax;
    for (let k = 20; k < hs.length; k++) if (t[k] < spicka) { hTip = k > 20 ? hs[k - 1] : 0; break; }
    const ha = Math.min(hlava, hTip), body = [];
    const tv = h => { let k = 20; while (k < hs.length - 1 && hs[k + 1] < h) k++; const f = Math.min(1, Math.max(0, (h - hs[k]) / (hs[k + 1] - hs[k] || 1))); return t[k] + (t[Math.min(k + 1, t.length - 1)] - t[k]) * f; };
    const m = 24;
    for (let i = 0; i <= m; i++) body.push([ha * i / m, Math.max(0, tv(ha * i / m))]);
    // sražení ostré hrany špičky
    const sr = Math.min(0.06 * d.p, ha * 0.25, body[m][1] * 0.6);
    if (sr > 0.05 && ha > 0) {
      const mez = ha - sr, konec = body[m][1];
      const b2 = body.filter(x => x[0] < mez - 1e-6);
      b2.push([mez, tv(mez)], [ha, Math.max(0.2 * konec, konec - sr)]);
      return { t0, tMez, ha, hTip, body: b2, tv };
    }
    return { t0, tMez, ha, hTip, body, tv };
  }
  /** Polotloušťka hotového palce ve výšce h (lomená čára z bodů profilu). */
  function tlPalce(body, h) {
    if (h <= 0) return body[0][1];
    for (let i = 1; i < body.length; i++) if (h <= body[i][0] + 1e-9) { const [a, x] = body[i - 1], [c, y] = body[i]; return x + (y - x) * (h - a) / (c - a || 1); }
    return -Infinity;
  }

  /** Kontrola chodu po jednu rozteč: vůle na hnací a zadní straně, součinitel záběru, kolísání (mm na roztečné kružnici).
      Mezery se měří přímo mezi hotovým palcem a skutečnou cévou (poloměr r, bez vůle). */
  function chod(d, prof, b, kulaty) {
    const { N1, N2, R1, R2, r, celni } = d, a1 = 2 * PI / N2, n = 60, hn = 48, vs = kulaty ? [0] : [-b / 2, 0, b / 2];
    const mezera = (fc, th, strana) => {   // mezera mezi palcem ve směru fc a cévou v úhlu th; strana +1 = céva vpravo od palce
      let g = Infinity;
      if (celni) {
        const X = R1 * Math.sin(th), Y = R1 + R2 - R1 * Math.cos(th), c = Math.cos(fc), s = Math.sin(fc);
        const x = X * c - Y * s, y = X * s + Y * c - R2;
        if (Math.sign(x) !== strana && Math.abs(x) > r) return g;
        const lo = Math.max(-d.s, y - r), hi = Math.min(prof.ha, y + r); if (hi <= lo) return g;
        for (let i = 0; i <= hn; i++) { const h = lo + (hi - lo) * i / hn, q = (h - y) / r; g = Math.min(g, strana * x - r * Math.sqrt(Math.max(0, 1 - q * q)) - tlPalce(prof.body, h)); }
        return g;
      }
      const xs = R1 * Math.sin(th), h0 = R1 * (1 - Math.cos(th)), c = Math.cos(fc), s = Math.sin(fc);
      const lo = Math.max(-d.s, h0 - r), hi = Math.min(prof.ha, h0 + r); if (hi <= lo) return g;
      for (const dv of vs) {
        const v = R2 + dv, u = kulaty ? xs - v * s : (xs - v * s) / c, k1 = kulaty ? 1 : 1 / c;
        for (let i = 0; i <= hn; i++) { const h = lo + (hi - lo) * i / hn, q = (h - h0) / r; g = Math.min(g, strana * u - r * k1 * Math.sqrt(Math.max(0, 1 - q * q)) - tlPalce(prof.body, h)); }
      }
      return g;
    };
    const L = [], P = [], dvojice = [], th1 = 2 * PI / N1;
    for (let i = 0; i < n; i++) {
      const fi = a1 * i / n, th = fi * N2 / N1; let gp = Infinity, gl = Infinity; const vse = [];
      for (let k = -3; k <= 3; k++) {
        const tk = th + k * th1; if (Math.abs(tk) > PI * 0.6) continue;
        const f = fi + k * a1, x = mezera(f - a1 / 2, tk, 1), y = mezera(f + a1 / 2, tk, -1);
        gp = Math.min(gp, x); gl = Math.min(gl, y); vse.push(x);
      }
      P.push(gp); L.push(gl); dvojice.push(vse);
    }
    const minP = Math.min(...P), maxP = Math.max(...P), minL = Math.min(...L);
    // záběr = kolik dvojic je v dané poloze do setiny rozteče od té, která právě tlačí; kolísání = o kolik se kolo proti ideálu předbíhá a zpožďuje
    const tol = 0.012 * d.p; let zab = 0;
    dvojice.forEach((v, i) => { if (Number.isFinite(P[i])) zab += v.filter(x => x < P[i] + tol).length; });
    return { vulePred: minP, vuleZad: minL, kolisani: Number.isFinite(maxP) ? maxP - minP : Infinity, zaber: zab / n, prubeh: P };
  }

  /* ============================================================ automatické rozměry ============================================================ */
  /** Obvyklé poměry mlýnských převodů odvozené od rozteče (orientační pravidla, ne norma). */
  function automat(p) {
    const q = p.prevod, P = q.p, D = x => dil(x, P), kol = p.druh === 'koliky', kul = p.palec.tvar === 'kulaty' || kol;
    const R1 = P * q.N1 / (2 * PI), R2 = P * q.N2 / (2 * PI);
    q.vule = Math.max(0.3, zaokr(kol ? 0.05 * P + 0.4 : 0.02 * P + 0.3, 0.1));
    const s = p.past, c = p.palec, k = p.kolo;
    const pul = krokPro(P) / 2, poradi = x => Math.max(1.5, Math.floor(x / pul + 1e-6) * pul);
    c.sirka = Math.max(3, D(p.druh === 'celni' ? 1.1 * P : 0.7 * P));
    c.hlava = kol ? 0.2 * P : 0.36 * P;
    s.ceva = Math.max(3, kol ? poradi((P - q.vule) / 2) : D(0.5 * P));
    let pr = profilPalce(zaklad(p, R1, R2), q.vule, c.sirka, kul, c.hlava);
    // kolíková kola: obě mají stejný průměr kolíku – ubírat, dokud se mezi sebe vejdou
    while (kol && s.ceva - pul >= 3 && 2 * pr.t0 < s.ceva) { s.ceva -= pul; pr = profilPalce(zaklad(p, R1, R2), q.vule, c.sirka, kul, c.hlava); }
    s.cep = Math.max(2, D(0.75 * s.ceva)); s.stena = Math.max(1.5, D(0.42 * s.ceva)); s.celo = Math.max(4, D(0.6 * P));
    c.presah = c.zajisteni === 'kolik' && !(p.druh === 'celni' && k.stavba === 'plne') ? D(0.32 * P) : 0;
    c.kolik = Math.max(1.5, zaokr(0.11 * P, P >= 60 ? 2 : 0.5));
    c.hlava = Math.max(1, Math.floor(Math.min(c.hlava, pr.hTip * 0.94) * 2) / 2);
    c.drikT = kol ? s.ceva : poradi(2 * pr.t0);
    c.drikB = Math.max(2, D(0.72 * c.sirka));
    const bs = kul ? c.drikT : c.drikB, cel = p.druh === 'celni';
    k.B = Math.max(5, D(cel ? bs + 0.75 * P : 1.3 * P)); k.W = Math.max(6, D(cel ? 1.25 * P : bs + 0.75 * P));
    k.vrstvy = P >= 70 && !cel ? 3 : 2; k.kolikD = Math.max(3, zaokr(0.16 * P, P >= 60 ? 2 : 1));
    k.B = zaokr(k.B, 1) + (zaokr(k.B, 1) % k.vrstvy ? k.vrstvy - zaokr(k.B, 1) % k.vrstvy : 0);
    k.dilu = R2 > 1100 ? 8 : R2 > 350 ? 6 : 4;
    k.ramT = Math.max(5, Math.min(k.B, D(0.95 * P))); k.klin = Math.max(3, D(0.2 * P));
    const vnitrek = R1 - Math.max(c.hlava, s.ceva / 2) - 0.08 * P, kruh = p.h1.tvar === 'kulaty' ? 2 : p.h1.tvar === 'osmihran' ? 2 * Math.cos(PI / 8) : Math.SQRT2;
    p.h1.d = Math.max(4, Math.min(D(1.4 * P), dolu(kruh * vnitrek * 0.82, P)));
    const volno2 = R2 - k.W; p.h2.d = Math.max(4, D(Math.min(Math.max(1.3 * P, 0.17 * 2 * R2), Math.max(0.5 * P, 0.7 * volno2))));
    k.ramS = Math.max(10, k.ramena === 'pruchozi' ? Math.min(D(1.15 * P), dolu(0.45 * p.h2.d, P)) : D(1.15 * P));
    // trám stolice: u kolmých os musí projít mezi palci a osou cévníku
    const vzd = Math.max(0.5, 0.04 * P); p.ulozeni.tram = Math.max(6, Math.min(D(0.09 * R2 + 0.6 * P), cel ? Infinity : dolu(2 * (R1 - Math.min(c.hlava, pr.hTip) - vzd) - vzd, P)));
    return p;
  }
  const dolu = (x, P) => Math.floor(x / krokPro(P)) * krokPro(P);
  const zaklad = (p, R1, R2) => ({ N1: p.prevod.N1, N2: p.prevod.N2, p: p.prevod.p, R1, R2, r: p.past.ceva / 2, s: p.past.ceva, celni: p.druh === 'celni' });

  function normalizuj(vstup) {
    const r = G.normalizuj(vstup, { VYCHOZI, MEZE, VYCTY }), p = r.p, q = p.prevod;
    if (q.zadani === 'prumer') q.p = Math.min(MEZE['prevod.p'][1], Math.max(MEZE['prevod.p'][0], PI * q.D / q.N2));
    q.D = Math.round(q.p * q.N2 / PI * 100) / 100;
    if (p.druh === 'koliky') p.palec.tvar = 'kulaty';
    if (p.auto) { automat(p); const m = G.normalizuj(p, { VYCHOZI, MEZE, VYCTY }); return { p: m.p, hlaseni: r.hlaseni }; }
    return r;
  }

  /* ============================================================ odvozené rozměry ============================================================ */
  const nsd = (a, b) => (b ? nsd(b, a % b) : a);
  /** Poloměr kružnice opsané hřídeli / vepsané (polovina rozměru přes plochy). */
  const opsany = h => (h.tvar === 'ctyrhran' ? h.d * Math.SQRT1_2 : h.tvar === 'osmihran' ? h.d / 2 / Math.cos(PI / 8) : h.d / 2);

  /** Hřídel se z překližky nedělá: ke kotouči z překližky patří buk. */
  const drevoHridele = p => (p.kolo.drevo === 'preklizka' ? 'buk' : p.kolo.drevo);

  function odvozene(p) {
    const q = p.prevod, N1 = q.N1, N2 = q.N2, P = q.p, R1 = P * N1 / (2 * PI), R2 = P * N2 / (2 * PI);
    const kol = p.druh === 'koliky', cel = p.druh === 'celni', kul = kol || p.palec.tvar === 'kulaty';
    const o = { N1, N2, p: P, R1, R2, r: p.past.ceva / 2, celni: cel, kolmy: !cel, koliky: kol, kulaty: kul, pomer: N2 / N1, a: cel ? R1 + R2 : 0 };
    o.vz = Math.max(0.5, 0.04 * P);                           // volný prostor mezi špičkou / čelem a protikusem
    const k = p.kolo, c = p.palec, s = p.past;
    // odstup čela věnce od roztečné kružnice cév: kolmý převod musí pustit i okraj čela cévníku před věnec
    o.stena = s.stena;
    o.s = cel || kol ? o.r + o.vz : o.r + s.stena + o.vz;
    o.prof = profilPalce(o, q.vule, c.sirka, kul, c.hlava, kul ? c.drikT / 2 : Infinity);
    o.ha = o.prof.ha; o.t0 = Math.max(0.1, o.prof.t0); o.b = kul ? 2 * o.t0 : c.sirka;
    // dřík: u kulatého kolíku stejný průměr, jinak osazený obdélník
    o.ts = kul ? 2 * o.t0 : Math.min(c.drikT, 2 * o.t0); o.bs = kul ? 2 * o.t0 : Math.min(c.drikB, c.sirka);
    o.slepy = cel && k.stavba === 'plne';                      // čelní palce do plného kotouče: slepý dlab, lepené
    o.presah = o.slepy || c.zajisteni === 'lepene' ? 0 : c.presah;
    o.hloubka = cel ? k.W : k.B;                               // dřevo, kterým dřík prochází
    o.delkaPalce = o.hloubka + o.presah + o.s + o.ha;
    o.chod = chod(o, o.prof, c.sirka, kul);
    // věnec
    o.Ro = cel ? R2 - o.s : R2 + k.W / 2; o.Ri = o.Ro - k.W; o.loukote = k.stavba === 'loukote';
    o.tv = k.B / k.vrstvy;
    // čelní kolo: kolik dřeva zůstane v nejhůř zasažené vrstvě vedle dlabu (dlab je uprostřed šířky věnce)
    o.vrstvaZbyva = Math.min(...Array.from({ length: k.vrstvy }, (_, i) => { const a = i * o.tv - k.B / 2, b = a + o.tv; return o.tv - Math.max(0, Math.min(b, o.bs / 2) - Math.max(a, -o.bs / 2)); }));
    o.tetivaPalcu = 2 * R2 * Math.sin(PI / N2); o.tetivaCev = 2 * R1 * Math.sin(PI / N1);
    // cévník
    o.Rc = R1 + o.r + s.stena; o.vVule = o.vz;
    if (cel) { o.volna = kol ? 0 : Math.max(k.B, c.sirka) + 2 * o.vz; o.zc = 0; }
    else {
      // kam až sahá čelo cévníku v hloubce špičky palce; v tom úseku musí palce projít mezi čely
      const xe = Math.min(Math.sqrt(Math.max(0, o.Rc ** 2 - Math.max(0, R1 - o.ha) ** 2)) + o.t0, R2 * 0.98), fe = Math.asin(Math.min(1, xe / R2)), polo = o.b / 2;
      const dole = (R2 - polo) * Math.cos(fe) - o.t0 * Math.sin(fe) - o.vz, nahore = Math.hypot(R2 + polo, o.t0) + o.vz;
      o.zDole = dole; o.zNahore = Math.max(nahore, o.koliky ? o.Ro + o.vz : 0); o.volna = o.zNahore - o.zDole; o.zc = (o.zNahore + o.zDole) / 2;
      if (o.koliky) { o.zDole = R2 - o.t0 - 0.12 * P; o.volna = o.zNahore - o.zDole; o.zc = (o.zNahore + o.zDole) / 2; }
    }
    o.presahCevy = kol ? 0 : Math.max(2, zaokr(0.12 * P, 1));
    o.cepD = s.konce === 'cepy' && !kol ? Math.min(s.cep, s.ceva) : s.ceva;
    o.delkaCevy = kol ? o.volna + s.celo : o.volna + 2 * s.celo + 2 * o.presahCevy;
    o.opsH1 = opsany(p.h1); o.opsH2 = opsany(p.h2);
    // vejde se před kolo jeho hřídel, nebo je tam už pastorek? (u kolmých os visí cévník před ramenem kola)
    o.dolePast = cel ? Infinity : o.zDole - (kol ? 0 : s.celo) - Math.max(o.presahCevy, 0.2 * P);
    const ram = p.ulozeni.typ === 'stolice', DD = x => dil(x, P);
    o.h2predni = o.dolePast > o.opsH2 + 2 * o.vz && (!ram || cel || STOL.predni(p, o, DD));
    o.h2z = [-k.B - 2.4 * P, o.h2predni ? (o.loukote ? 1.2 : 0.9) * P : 0];
    const dolu1 = cel ? 1.3 * P : Math.max(0.2 * P, Math.min(1.3 * P, 0.6 * (o.dolePast - o.opsH2))), cd = kol ? 0 : s.celo;
    o.h1z = [-o.volna / 2 - cd - dolu1, o.volna / 2 + s.celo + (cel ? 1.3 : 2.4) * P];   // konce hřídele pastorku od středu cév (délku určí stavba)
    o.obruc = s.obruce ? Math.max(1, zaokr(0.03 * P, 0.5)) : 0;
    // ramena
    if (o.loukote) ramena(p, o);
    o.st = ram ? STOL.rozvrh(p, o, DD) : null;               // stolice určí i skutečné konce hřídelů (h1z, h2z)
    sily(p, o);
    if (o.loukote) spary(p, o);
    return o;
  }

  /** Ramena kola: osy trámů, délky, plátování do věnce. */
  function ramena(p, o) {
    const k = p.kolo, r = { S: k.ramS, T: Math.min(k.ramT, k.B), typ: k.ramena };
    r.sedlo = p.h2.d;                                           // čtyřhran v místě kola (i u osmihranu jsou to čtyři plochy)
    r.zap = Math.max(1, Math.min(0.65 * o.tv, r.T * 0.5, o.celni ? (k.B - o.bs) / 2 - Math.max(1, 0.04 * o.p) : Infinity));   // hloubka plátu ve věnci
    r.konec = o.Ro;                                             // trám končí na obvodu věnce (sříznutý do oblouku)
    r.od = o.celni ? o.Ri - o.presah - 2 * o.vz : o.Ri;         // odtud ven je trám ztenčený na plát
    if (r.typ === 'objimka') { r.osa = r.sedlo / 2 + k.klin + r.S / 2; r.L = 2 * Math.sqrt(Math.max(0, o.Ro * o.Ro - (r.osa - r.S / 2) ** 2)); r.kusu = 4; }
    else { r.osa = 0; r.L = 2 * o.Ro; r.kusu = 2; }
    r.odX = Math.sqrt(Math.max(0, r.od * r.od - (r.osa + r.S / 2) ** 2));   // začátek plátu měřený od středu trámu (nejvzdálenější roh)
    r.klinZ = [-k.B - 0.4 * o.p, Math.min(-k.B + r.T + 0.4 * o.p, o.h2predni ? Infinity : 0)]; r.klinL = r.klinZ[1] - r.klinZ[0]; r.klinB = Math.min(r.sedlo * 0.55, 1.2 * o.p);
    o.ram = r;
  }

  /** Rozdělení věnce: každá spára leží uprostřed mezi dvěma palci, loukotě proto zabírají celý počet palců
      (liší se nejvýš o jeden). Liché vrstvy jsou posunuté o půl loukotě. Palce jsou v úhlech (i+½)·aP, spáry a kolíky v i·aP. */
  function spary(p, o) {
    const k = p.kolo, N = o.N2, n = Math.max(3, Math.min(k.dilu, Math.floor(N / 2))), aP = 2 * PI / N;
    o.dilu = n;
    o.spary = [0, 1].map(l => Array.from({ length: n }, (_, j) => Math.round((j + l / 2) * N / n) % N).sort((a, b) => a - b));
    const pocty = l => o.spary[l].map((x, j, a) => (j + 1 < n ? a[j + 1] : a[0] + N) - x);
    o.pocty = [pocty(0), pocty(1)];
    o.sparaOdDlabu = ((o.celni ? Math.max(0, o.Ri) : o.R2 - o.bs / 2) * aP - o.ts) / 2;
    // spojovací kolíky vrstev: v mezerách mezi palci, dva na každý úsek mezi sousedními spárami obou vrstev
    const vse = [...new Set([...o.spary[0], ...o.spary[1]])].sort((a, b) => a - b), kol = [];
    vse.forEach((x, j) => {
      const d = (j + 1 < vse.length ? vse[j + 1] : vse[0] + N) - x;
      const g = d >= 4 ? [Math.round(d * 0.27), d - Math.round(d * 0.27)] : d === 3 ? [1, 2] : d === 2 ? [1] : [];
      for (const y of g) kol.push({ i: (x + y) % N, a: ((x + y) % N) * aP, r: (o.Ro + o.Ri) / 2 + (kol.length % 2 ? 1 : -1) * k.W * 0.2 });
    });
    // kolíky v plátech ramen: mezera mezi palci, která padne do šířky trámu a není v ní spára
    if (o.ram) for (const [smer, x0] of (o.ram.typ === 'objimka' ? [0, 1, 2, 3].flatMap(i => [[i, 1], [i, -1]]) : [0, 1, 2, 3].map(i => [i, 0]))) {
      const kand = [];
      for (let i = 0; i < N; i++) {
        const w = i * aP - smer * PI / 2, rr = (o.Ro + o.Ri) / 2, x = rr * Math.sin(w) - x0 * o.ram.osa;
        if (Math.cos(w) > 0 && Math.abs(x) < o.ram.S / 2 - 0.75 * k.kolikD && !vse.includes(i)) kand.push(i);
      }
      for (const i of kand.length > 1 ? [kand[0], kand[kand.length - 1]] : kand) { const q = kol.find(z => z.i === i); if (q) q.rameno = true; else kol.push({ i, a: i * aP, r: (o.Ro + o.Ri) / 2, rameno: true }); }
    }
    o.koliky2 = kol.sort((x, y) => x.i - y.i);
    o.kolikMezera = (o.celni ? 2 * PI * (o.Ri + k.W * 0.3) / N : aP * (o.R2 - k.W * 0.2)) - o.ts - k.kolikD;   // dřevo mezi kolíkem a dlaby po obou stranách
    const typy = {};
    for (let v = 0; v < k.vrstvy; v++) for (const c of o.pocty[v % 2]) typy[c] = (typy[c] || 0) + 1;
    o.louk = Object.entries(typy).map(([c, kusu]) => {
      const u = Number(c) * aP, pul = Math.min(PI / 2, u / 2);
      return { palcu: Number(c), kusu, uhel: u * 180 / PI, tetiva: 2 * o.Ro * Math.sin(pul), tetivaVnitrni: 2 * o.Ri * Math.sin(pul), vyska: o.Ro - o.Ri * Math.cos(pul) };
    }).sort((a, b) => b.palcu - a.palcu);
    o.prkno = o.louk[0].vyska;
  }

  /** Síly a namáhání: moment podle výkonu, jeden palec nese celou sílu na špičce (nejhorší případ). */
  function sily(p, o) {
    const q = p.prevod, n2 = q.n, n1 = n2 * o.pomer; const sC = DREVA[p.palec.drevo].sigma, sS = DREVA[p.past.drevo].sigma;
    const M2 = 9549 * q.kW / n2, F = M2 * 1000 / o.R2;
    const L = o.s + o.ha, Wk = o.kulaty ? PI * (2 * o.t0) ** 3 / 32 : o.b * (2 * o.t0) ** 2 / 6, Wd = o.kulaty ? Wk : o.bs * o.ts ** 2 / 6;
    // dřík přenáší ohyb v ústí dlabu; osazení palce o čelo věnce část momentu převezme, počítá se bez něj
    const sigP = L / Math.min(Wk, Wd), Lc = o.volna + p.past.celo * 0.5, d = p.past.ceva, Wc = PI * d ** 3 / 32;
    // céva: nosník na dvou podporách se silou uprostřed; u kolíkového kola konzola
    const sigC = o.koliky ? Math.max(1, o.zNahore - o.R2) / Wc : Lc / 4 / Wc;
    const Wcep = PI * o.cepD ** 3 / 32, cepS = o.koliky ? 0 : p.past.celo * 0.25 / 2 / Wcep;
    const jed = Math.max(sigP / sC, sigC / sS, cepS / sS);     // využití na 1 N
    const Fmax = 1 / jed;
    // hřídel pastorku a kola na krut, τ dovolené dub ~ 1,5 N/mm²
    o.sila = { M2, M1: M2 / o.pomer, n1, n2, F, v: PI * 2 * o.R2 * n2 / 60000, sigP: F * sigP, sigC: F * Math.max(sigC, cepS), dovP: sC, dovC: sS, Fmax, kWmax: Fmax * o.R2 / 1000 * n2 / 9549, slaby: sigP / sC >= Math.max(sigC, cepS) / sS ? 'palec' : 'ceva' };
  }

  /* ============================================================ kontroly ============================================================ */
  function kontroly(p) {
    const o = odvozene(p), H = [], q = p.prevod, k = p.kolo, c = p.palec, s = p.past, f = fmt;
    const ch = (text, pole, oprava) => H.push({ uroven: 'chyba', text, pole, oprava }), va = (text, pole, oprava) => H.push({ uroven: 'varovani', text, pole, oprava }), inf = (text, pole, oprava) => H.push({ uroven: 'info', text, pole, oprava });
    const zpetAuto = { text: 'Dopočítat rozměry podle rozteče', pole: 'auto', hodnota: true };
    const op = p.auto ? undefined : zpetAuto, P = o.p;

    if (o.prof.t0 < 0.12 * P) ch(`Na palec zbývá jen ${f(2 * Math.max(0, o.prof.t0))} mm – cévy s vůlí zaplní skoro celou rozteč.`, 'past.ceva', op || { text: 'Menší vůle', pole: 'prevod.vule', hodnota: Math.max(0.3, zaokr(0.02 * P, 0.1)) });
    else if (o.prof.ha < c.hlava - 0.05) va(`Hlava palce se nahoře zužuje do špičky, vyjde vysoká jen ${f(o.prof.ha)} mm.`, 'palec.hlava', { text: 'Zkrátit hlavu', pole: 'palec.hlava', hodnota: Math.floor(o.prof.ha * 2) / 2 });
    if (o.chod.kolisani > 0.035 * P) (o.chod.kolisani > 0.08 * P ? ch : va)(Number.isFinite(o.chod.kolisani) ? `Převod bude škubat: mezi dvěma palci se chod posune o ${f(o.chod.kolisani, 2)} mm.` : 'Palce na sebe nenavazují: než zabere další, předchozí už cévu pustí.', 'prevod.N1', q.N1 < 8 ? { text: 'Víc cév', pole: 'prevod.N1', hodnota: Math.min(q.N2, q.N1 + 2) } : op);
    if (o.chod.vulePred < 0 || o.chod.vuleZad < 0) ch(`Palec a céva si překážejí o ${f(-Math.min(o.chod.vulePred, o.chod.vuleZad), 2)} mm.`, 'prevod.vule', { text: 'Větší vůle', pole: 'prevod.vule', hodnota: Math.min(12, zaokr(q.vule + 2.5 * -Math.min(o.chod.vulePred, o.chod.vuleZad) + 0.2, 0.1)) });

    const sp = nsd(q.N1, q.N2);
    if (sp > 1) inf(`Počty ${q.N2} a ${q.N1} mají společného dělitele ${sp}: potkávají se stále stejné palce a cévy. Mlynáři přidávali lichý palec, aby se opotřebení rozložilo.`, 'prevod.N2', q.N2 < 160 && nsd(q.N1, q.N2 + 1) === 1 ? { text: `Lichý palec: ${q.N2 + 1}`, pole: 'prevod.N2', hodnota: q.N2 + 1 } : undefined);
    if (q.N1 > q.N2) ch('Pastorek má víc cév než velké kolo palců.', 'prevod.N1', { text: 'Srovnat', pole: 'prevod.N1', hodnota: q.N2 });

    // pastorek
    const mustek = o.tetivaCev - o.cepD;
    if (mustek < 0.45 * o.cepD) va(`Mezi dírami v čele cévníku zbývá ${f(mustek)} mm dřeva, čelo se může štípnout.`, 'past.ceva', op);
    const volno = o.R1 - Math.max(o.ha, o.r) - o.opsH1;
    if (volno < 0.5 * o.vz) {
      const kk = p.h1.tvar === 'kulaty' ? 2 : p.h1.tvar === 'osmihran' ? 2 * Math.cos(PI / 8) : Math.SQRT2, nd = dolu(kk * (o.R1 - Math.max(o.ha, o.r) - o.vz), P);
      ch('Hřídel pastorku zasahuje do dráhy palců nebo cév.', 'h1.d', nd >= 4 ? { text: `Hřídel ${f(nd)} mm`, pole: 'h1.d', hodnota: nd } : { text: 'Víc cév', pole: 'prevod.N1', hodnota: Math.min(q.N2, q.N1 + 2) });
    }
    if (s.konce === 'cepy' && s.cep >= s.ceva && !o.koliky) va('Čep cévy není tenčí než céva, osazení nevznikne.', 'past.cep', { text: 'Čep ¾ průměru', pole: 'past.cep', hodnota: dil(0.75 * s.ceva, P) });
    if (s.stena < 0.25 * s.ceva) va('Okraj čela kolem cév je tenký.', 'past.stena', { text: 'Silnější okraj', pole: 'past.stena', hodnota: dil(0.42 * s.ceva, P) });

    // věnec a dlaby
    const steny = o.celni ? k.B - o.bs : k.W - o.bs;
    if (steny / 2 < Math.max(2, 0.18 * P)) ch(`Vedle dlabu zbývá ve věnci jen ${f(steny / 2)} mm dřeva.`, o.celni ? 'kolo.B' : 'kolo.W', { text: o.celni ? 'Širší věnec' : 'Vyšší věnec', pole: o.celni ? 'kolo.B' : 'kolo.W', hodnota: Math.ceil(o.bs + 0.7 * P) });
    const mezi = 2 * PI * (o.celni ? Math.max(0, o.Ri) : o.R2 - o.bs / 2) / o.N2 - o.ts;
    if (mezi < 0.25 * P && !(o.slepy && mezi > 0.12 * P)) (mezi < 0.08 * P ? ch : va)(`Mezi sousedními dlaby zbývá ${f(mezi)} mm dřeva.`, o.kulaty ? 'past.ceva' : 'palec.drikT', o.kulaty ? { text: 'Víc palců', pole: 'prevod.N2', hodnota: Math.min(160, q.N2 + 6) } : { text: 'Užší dřík', pole: 'palec.drikT', hodnota: Math.max(1.5, Math.floor(c.drikT - (0.27 * P - mezi))) });
    if (o.hloubka < 1.0 * 2 * o.t0) va('Dřík palce je ve věnci krátký, bude se viklat.', o.celni ? 'kolo.W' : 'kolo.B', { text: 'Silnější věnec', pole: o.celni ? 'kolo.W' : 'kolo.B', hodnota: Math.ceil(2.4 * o.t0) });
    if (o.kulaty && c.drikT > 2 * o.prof.tMez + 0.02) ch(`Kolík Ø ${f(c.drikT)} mm se mezi cévy nevejde, místo je na ${f(2 * o.prof.tMez)} mm.`, 'palec.drikT', { text: 'Tenčí kolík', pole: 'palec.drikT', hodnota: Math.max(1.5, Math.floor(4 * o.prof.tMez) / 2) });
    if (!o.kulaty && c.drikT > 2 * o.t0 + 0.02) va(`Dřík ${f(c.drikT)} mm je tlustší než krk palce ${f(2 * o.t0)} mm – počítá se s krkem.`, 'palec.drikT', { text: 'Srovnat', pole: 'palec.drikT', hodnota: Math.floor(2 * o.t0 * 0.85 * 2) / 2 });
    if (o.presah > 0 && o.presah < 1.8 * c.kolik) va('Za kolíkem zbývá málo dřeva, konec dříku se vylomí.', 'palec.presah', { text: 'Delší přesah', pole: 'palec.presah', hodnota: Math.ceil(2.4 * c.kolik) });
    if (o.presah > 0 && c.kolik > 0.5 * (o.kulaty ? 2 * o.t0 : o.bs)) va('Zajišťovací kolík je na dřík moc silný.', 'palec.kolik', { text: 'Tenčí kolík', pole: 'palec.kolik', hodnota: Math.max(1.5, Math.floor(0.3 * (o.kulaty ? 2 * o.t0 : o.bs))) });

    if (o.loukote) {
      const r = o.ram;
      if (o.Ri <= o.opsH2 + r.S * 0.5) ch('Na ramena nezbývá místo: věnec sahá skoro k hřídeli.', 'kolo.stavba', { text: 'Plný kotouč', pole: 'kolo.stavba', hodnota: 'plne' });
      else if (r.typ === 'objimka' && (r.osa + r.S / 2 > o.Ri * 0.92)) ch('Trámy kříže se do věnce nevejdou.', 'kolo.ramS', { text: 'Ramena skrz hřídel', pole: 'kolo.ramena', hodnota: 'pruchozi' });
      const strS = o.ts + 0.35 * P;
      if (r.typ === 'objimka' && r.odX < r.osa + r.S / 2 && !H.some(h => h.pole === 'kolo.ramS')) ch('Trámy kříže se přeplátují až ve věnci. Kolo je na zaklínovaný kříž malé.', 'kolo.ramena', { text: 'Plný kotouč', pole: 'kolo.stavba', hodnota: 'plne' });
      if (o.kolmy && r.S < strS) ch(`Dlab pro palec by plát ramene přeřízl, rameno musí být široké aspoň ${f(Math.ceil(strS), 0)} mm.`, 'kolo.ramS', r.typ === 'pruchozi' && strS > 0.5 * p.h2.d ? { text: 'Plný kotouč', pole: 'kolo.stavba', hodnota: 'plne' } : { text: 'Širší ramena', pole: 'kolo.ramS', hodnota: Math.ceil(strS) });
      if (r.typ === 'objimka' && p.h2.tvar === 'kulaty') va('Zaklínovaný kříž potřebuje na hřídeli čtyři plochy.', 'h2.tvar', { text: 'Osmihranný hřídel', pole: 'h2.tvar', hodnota: 'osmihran' });
      if (r.typ === 'pruchozi' && r.S > 0.5 * p.h2.d) (r.S > 0.6 * p.h2.d ? ch : va)('Dlab pro ramena bere víc než polovinu hřídele, hřídel bude slabý.', 'kolo.ramS', { text: 'Užší ramena', pole: 'kolo.ramS', hodnota: Math.max(10, dolu(0.42 * p.h2.d, P)) });
      if (k.ramT > k.B) va('Rameno je tlustší než věnec – počítá se s tloušťkou věnce.', 'kolo.ramT', { text: 'Srovnat', pole: 'kolo.ramT', hodnota: k.B });
      if (o.celni && o.vrstvaZbyva < 0.12 * P) ch('Dlaby by jednu vrstvu věnce rozřezaly na špalíky.', 'kolo.vrstvy', { text: 'Dvě vrstvy', pole: 'kolo.vrstvy', hodnota: 2 });
      if (k.dilu > o.dilu) va(`Na ${k.dilu} dílů je palců málo, počítá se s ${o.dilu}.`, 'kolo.dilu', { text: 'Srovnat', pole: 'kolo.dilu', hodnota: o.dilu });
      if (o.kolikMezera < 0.2 * P) va('Spojovací kolíky věnce jsou příliš blízko dlabů.', 'kolo.kolikD', k.kolikD > 4 ? { text: 'Tenčí kolíky', pole: 'kolo.kolikD', hodnota: Math.max(3, Math.floor(k.kolikD - (0.22 * P - o.kolikMezera))) } : undefined);
      if (o.prkno > 420) inf(`Loukoť potřebuje prkno široké ${f(o.prkno, 0)} mm. Víc dílů = užší prkna.`, 'kolo.dilu', k.dilu < 12 ? { text: 'Víc dílů', pole: 'kolo.dilu', hodnota: Math.min(12, k.dilu + 2) } : undefined);
      if (o.tv > 80) inf(`Vrstva věnce je silná ${f(o.tv, 0)} mm. Víc vrstev = tenčí fošny.`, 'kolo.vrstvy', k.vrstvy < 4 ? { text: 'Přidat vrstvu', pole: 'kolo.vrstvy', hodnota: k.vrstvy + 1 } : undefined);
    } else {
      if (o.Ri < o.opsH2 + 0.15 * P && o.celni) ch('Slepé dlaby palců sahají skoro k hřídeli.', 'kolo.W', { text: 'Mělčí dlaby', pole: 'kolo.W', hodnota: Math.max(6, Math.floor(o.Ro - o.opsH2 - 0.3 * P)) });
      if (o.kolmy && o.R2 - o.bs / 2 < o.opsH2 + 0.15 * P) ch('Dlaby palců zasahují k hřídeli.', 'h2.d', { text: 'Tenčí hřídel', pole: 'h2.d', hodnota: Math.max(4, dolu((o.R2 - o.bs / 2 - 0.3 * P) * 1.3, P)) });
      if (o.Ro > 450) va(`Plný kotouč Ø ${f(2 * o.Ro, 0)} mm bude pracovat a kroutit se. Větší kola se stavěla z loukotí.`, 'kolo.stavba', { text: 'Věnec z loukotí', pole: 'kolo.stavba', hodnota: 'loukote' });
    }
    if (o.koliky && o.volna < 2 * o.t0) ch('Kolíky malého kola nedosáhnou ke kolíkům velkého.', 'palec.hlava', op);

    if (!o.h2predni) inf('Pastorek visí před hřídelem kola: hřídel musí končit v rovině čela věnce a ložiska mít jen na zadní straně.', 'prevod.N1');
    if (o.st) {
      const st = o.st, max = STOL.maxTram(o), t = st.t;
      if (t > max) ch(`Trám stolice ${f(t)} mm se mezi palce a osu cévníku nevejde, místo je na ${f(Math.max(0, max))} mm.`, 'ulozeni.tram', dolu(max, P) >= 6 ? { text: 'Slabší trámy', pole: 'ulozeni.tram', hodnota: dolu(max, P) } : { text: 'Bez stolice', pole: 'ulozeni.typ', hodnota: 'zadne' });
      else if (2 * st.w > 16 * t) va(`Příčníky stolice jsou na rozpětí ${f(2 * st.w, 0)} mm slabé.`, 'ulozeni.tram', { text: 'Silnější trámy', pole: 'ulozeni.tram', hodnota: Math.min(dil(2 * st.w / 14, P), max === Infinity ? 400 : dolu(max, P)) });
      if (p.ulozeni.klika && p.h2.tvar === 'kulaty' && !st.klika) inf('Klika se mezi sloupky nevejde.', 'ulozeni.klika');
      if (st.vyska > 2600) inf(`Stolice je vysoká ${f(st.vyska / 1000, 1)} m. Kolo se obvykle zapouštělo do jámy v podlaze, aby byl pastorek po ruce.`, 'ulozeni.typ');
    }

    // pevnost
    const S = o.sila;
    if (q.kW > 0 && S.F > S.Fmax) va(`Na ${f(q.kW, 2)} kW je převod slabý (${S.slaby === 'palec' ? 'palec' : 'céva'}). Unese asi ${f(S.kWmax, S.kWmax < 1 ? 2 : 1)} kW.`, 'prevod.kW', { text: 'Snížit výkon', pole: 'prevod.kW', hodnota: Math.max(0, Math.floor(S.kWmax * 100) / 100) });
    if (S.v > 4) va(`Obvodová rychlost ${f(S.v)} m/s je na dřevo proti dřevu vysoká (obvykle do 3–4 m/s).`, 'prevod.n', { text: 'Pomalejší chod', pole: 'prevod.n', hodnota: Math.max(0.5, Math.floor(q.n * 3.5 / S.v)) });
    return H;
  }
  /* ============================================================ předvolby ============================================================ */
  const PREDVOLBY = [
    { id: 'mlyn', skupina: 'Mlýn a dílna', nazev: 'Mlýnský převod 61 : 8', popis: 'vodní kolo → vřeteno, Ø 2,1 m', z: { 'prevod.N2': 61, 'prevod.N1': 8, 'prevod.p': 100, 'prevod.n': 9, 'prevod.kW': 2, 'h2.tvar': 'osmihran', 'ulozeni.typ': 'stolice' } },
    { id: 'velky', skupina: 'Mlýn a dílna', nazev: 'Velké palečné kolo 97 : 13', popis: 'Ø 3,5 m, osm loukotí', z: { 'prevod.N2': 97, 'prevod.N1': 13, 'prevod.p': 108, 'prevod.n': 8, 'prevod.kW': 3.5, 'h2.tvar': 'osmihran', 'ulozeni.typ': 'stolice' } },
    { id: 'vetrny', skupina: 'Mlýn a dílna', nazev: 'Větrný mlýn 55 : 9', popis: 'ramena skrz hřídel', z: { 'prevod.N2': 55, 'prevod.N1': 9, 'prevod.p': 90, 'prevod.n': 15, 'prevod.kW': 2, 'kolo.ramena': 'pruchozi', 'ulozeni.typ': 'stolice' } },
    { id: 'stoupa', skupina: 'Mlýn a dílna', nazev: 'Čelní převod 49 : 10', popis: 'rovnoběžné hřídele, stoupa nebo pila', z: { druh: 'celni', 'prevod.N2': 49, 'prevod.N1': 10, 'prevod.p': 90, 'prevod.n': 12, 'prevod.kW': 2.5, 'ulozeni.typ': 'stolice' } },
    { id: 'zentour', skupina: 'Mlýn a dílna', nazev: 'Žentour 81 : 10', popis: 'pomalý chod, kůň', z: { 'prevod.N2': 81, 'prevod.N1': 10, 'prevod.p': 85, 'prevod.n': 3, 'prevod.kW': 0.4 } },
    { id: 'zahrada', skupina: 'Zahrada a modely', nazev: 'Zahradní mlýnek 25 : 8', popis: 'plný kotouč, Ø 32 cm', z: { 'prevod.N2': 25, 'prevod.N1': 8, 'prevod.p': 40, 'prevod.n': 20, 'prevod.kW': 0.02, 'kolo.stavba': 'plne', 'h2.tvar': 'ctyrhran', 'kolo.drevo': 'preklizka', 'past.dreveCela': 'preklizka', 'vykres.format': 'A4', 'ulozeni.typ': 'stolice', 'ulozeni.drevo': 'modrin', 'vykres.rezivo': 2000 } },
    { id: 'stolni', skupina: 'Zahrada a modely', nazev: 'Stolní model 31 : 8', popis: 'kulaté kolíky 8 mm', z: { 'prevod.N2': 31, 'prevod.N1': 8, 'prevod.p': 18, 'prevod.n': 20, 'prevod.kW': 0, 'palec.tvar': 'kulaty', 'palec.zajisteni': 'lepene', 'palec.drevo': 'buk', 'past.drevo': 'buk', 'kolo.stavba': 'plne', 'kolo.drevo': 'preklizka', 'past.dreveCela': 'preklizka', 'past.obruce': false, 'h1.tvar': 'kulaty', 'h2.tvar': 'kulaty', 'vykres.format': 'A4', 'ulozeni.typ': 'stolice', 'ulozeni.klika': true, 'ulozeni.drevo': 'buk', 'vykres.rezivo': 1000 } },
    { id: 'modelCelni', skupina: 'Zahrada a modely', nazev: 'Model čelního převodu 25 : 8', popis: 'kolíky po obvodu', z: { druh: 'celni', 'prevod.N2': 25, 'prevod.N1': 8, 'prevod.p': 24, 'prevod.n': 20, 'prevod.kW': 0, 'palec.tvar': 'kulaty', 'palec.zajisteni': 'lepene', 'palec.drevo': 'buk', 'past.drevo': 'buk', 'kolo.stavba': 'plne', 'kolo.drevo': 'preklizka', 'past.dreveCela': 'preklizka', 'past.obruce': false, 'h1.tvar': 'kulaty', 'h2.tvar': 'kulaty', 'vykres.format': 'A4', 'ulozeni.typ': 'stolice', 'ulozeni.klika': true, 'ulozeni.drevo': 'buk', 'vykres.rezivo': 1000 } },
    { id: 'kola', skupina: 'Zahrada a modely', nazev: 'Kolíková kola 16 : 16', popis: 'dvě stejná kola do pravého úhlu', z: { druh: 'koliky', 'prevod.N2': 16, 'prevod.N1': 16, 'prevod.p': 32, 'prevod.n': 20, 'prevod.kW': 0, 'palec.zajisteni': 'lepene', 'palec.drevo': 'buk', 'past.drevo': 'buk', 'kolo.stavba': 'plne', 'past.obruce': false, 'h1.tvar': 'kulaty', 'h2.tvar': 'kulaty', 'vykres.format': 'A4', 'ulozeni.typ': 'stolice', 'ulozeni.klika': true, 'ulozeni.drevo': 'buk', 'vykres.rezivo': 1000 } },
  ];
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0], p = kopie(VYCHOZI);
    for (const [c, x] of Object.entries(v.z)) poloz(p, c, x);
    p.auto = true;
    return normalizuj(p).p;
  }

  /** Návrh počtů palců a cév: {n2, n1 otáčky kola a pastorku, p rozteč, Dmax největší kolo (mm), druh, odch dovolená odchylka}.
      Vrací {pomer, navrhy: [{N2, N1, pomer, odchylka, n1, D, lichy}], stupne} – stupne, když jeden převod nestačí. */
  function navrhni(z) {
    const cil = z.n1 / z.n2, out = [], odch = z.odch || 0.05, kol = z.druh === 'koliky';
    if (!(cil > 0) || !Number.isFinite(cil)) return { pomer: NaN, navrhy: [], stupne: null };
    if (cil >= 1) for (let N1 = kol ? 10 : 6; N1 <= 40; N1++) for (let N2 = Math.max(N1, Math.floor(N1 * cil * (1 - odch))); N2 <= Math.min(160, Math.ceil(N1 * cil * (1 + odch))); N2++) {
      const pomer = N2 / N1, od = pomer / cil - 1, D = z.p * N2 / PI; if (Math.abs(od) > odch || D > z.Dmax || N2 < 8) continue;
      const lichy = nsd(N1, N2) === 1;
      out.push({ N2, N1, pomer, odchylka: od, n1: z.n2 * pomer, D, lichy, body: Math.abs(od) / odch + (lichy ? 0 : 1.2) + (N1 < 8 ? 0.8 * (8 - N1) : 0) + 0.45 * D / z.Dmax });
    }
    out.sort((a, b) => a.body - b.body);
    let stupne = null; if (!out.length && cil > 1) { const nej = Math.max(1.5, Math.min(12, PI * z.Dmax / z.p / 8)), n = Math.max(2, Math.ceil(Math.log(cil) / Math.log(nej) - 1e-9)); stupne = { n, pomer: cil ** (1 / n) }; }
    return { pomer: cil, navrhy: out.slice(0, 8), stupne };
  }

  const TYP = 'drevene_prevody';
  const API = {
    DREVA, NAZVY, VYCHOZI, VYCTY, MEZE, PREDVOLBY, TYP, kopie, vezmi, poloz, fmt, normalizuj, predvolba, odvozene, kontroly, automat,
    obalkaPalce, profilPalce, tlPalce, chod, nsd, opsany, dil, navrhni, drevoHridele,
    ulozProjekt: p => G.projektJson(TYP, p), nactiProjekt: t => G.nactiProjektJson(t, TYP, normalizuj, 'Dřevěné převody'),
    popis: p => `${p.prevod.N2} : ${p.prevod.N1} · ${fmt(p.prevod.p)} mm · ${NAZVY.druhKratky[p.druh]}`,
  };
  if (uzel) module.exports = API; else window.DPREV = API;
})();
