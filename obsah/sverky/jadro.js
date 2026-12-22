/* Svěrky a upínky – jádro bez DOM (běží i v node): schéma projektu, předvolby, odvozené rozměry, síly a pevnost,
   kontroly s návrhy oprav, kalibrační řady, kusovník. Stavba dílů přes manifold je ve stavba.js (SVRK.postav).
   Druhy: c (šroubová C svěrka) · excentr (rychlá svěrka s pákou) · klin (klínová svěrka) · rohy (lepení rámů)
          · celisti (měkké čelisti do svěráku) · upinka (upínka na stůl s T-drážkou).
   Zásada: každý díl se tiskne naležato tak, aby ohyb namáhal vlákna podél, a bez podpor (převisy ≤ 45°).
   Délky v mm, síly v N, napětí v MPa. Rozměry matic a šroubů podle DIN 934/933 (z paměti, 12/2026) – ověřit posuvkou. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt, kopie = G.kopie;
  const RAD = Math.PI / 180, S3 = Math.sqrt(3), S2 = Math.SQRT2;
  const AKTUALIZACE = '12/2026';
  const nahoru = (x, k) => Math.ceil(x / k - 1e-9) * k, dolu = (x, k) => Math.floor(x / k + 1e-9) * k;
  const zaokr = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

  /* ---------------- tabulky ---------------- */
  /** Šrouby a matice: s = otvor klíče, m = výška matice (DIN 934), k = výška hlavy (DIN 933), P = stoupání. */
  const KOV = {
    M5: { d: 5, s: 8, m: 4, k: 3.5, P: 0.8 }, M6: { d: 6, s: 10, m: 5, k: 4, P: 1 }, M8: { d: 8, s: 13, m: 6.5, k: 5.3, P: 1.25 },
    M10: { d: 10, s: 17, m: 8, k: 6.4, P: 1.5 }, M12: { d: 12, s: 19, m: 10, k: 7.5, P: 1.75 },
  };
  const DELKY = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200];
  const delkaSroubu = x => DELKY.find(l => l >= x - 1e-6) || null;
  /** Pevnost v tahu ve směru vláken a modul pružnosti plného výtisku – orientačně. */
  const MATERIALY = {
    pla: { nazev: 'PLA', hustota: 1.24, pevnost: 50, modul: 3000 },
    petg: { nazev: 'PETG', hustota: 1.27, pevnost: 42, modul: 2000 },
    abs: { nazev: 'ABS', hustota: 1.05, pevnost: 34, modul: 2000 },
    asa: { nazev: 'ASA', hustota: 1.07, pevnost: 36, modul: 2000 },
    pa: { nazev: 'PA (nylon)', hustota: 1.14, pevnost: 45, modul: 1500 },
    vlastni: { nazev: 'vlastní', hustota: 1.2, pevnost: 40, modul: 2000 },
  };
  /** Barvy dílů – žádná žlutá, oranžová ani červená (ty patří legendě převisů). */
  const BARVY = {
    ram: '#4F86D9', hlavice: '#2EAD5B', patka: '#9C6ADE', sroub: '#22A6B3', pulka1: '#4F86D9', pulka2: '#5E7FA8', paka: '#2EAD5B',
    telo: '#4F86D9', klinA: '#22A6B3', klinB: '#9C6ADE', botka: '#4F86D9', botka2: '#22A6B3', uhelnik: '#4F86D9',
    celist1: '#4F86D9', celist2: '#22A6B3', rameno: '#4F86D9', opera: '#22A6B3', kamen: '#9C6ADE',
    kalibrace: '#2EAD5B', kalibrace2: '#6FCB8E', kov: '#A9B2BC', dilec: '#D8C3A0', okoli: '#8C97A3', popruh: '#4B5563',
  };
  const NAZVY = {
    druh: { c: 'C svěrka', excentr: 'Rychlá svěrka', klin: 'Klínová svěrka', rohy: 'Rohy na rámy', celisti: 'Čelisti do svěráku', upinka: 'Upínka na stůl' },
    sroub: { kov: 'kovový šroub', tisk: 'tištěný šroub' },
    rohy: { popruh: 'rohové botky na popruh', uhelnik: 'úhelník pro svěrky' },
    tvar: { pravidelny: 'pravidelný mnohoúhelník', obdelnik: 'obdélník', vlastni: 'kosodélník' },
    profil: { hladka: 'hladká', v_svisle: 'V svisle', v_vodorovne: 'V vodorovně', luzko_svisle: 'lůžko svisle', luzko_vodorovne: 'lůžko vodorovně', schod: 'schod', vroubky: 'vroubky', vlastni: 'vlastní obrys' },
    opera: { stupne: 'stupňovitá opěra', sroub: 'šroubová opěra' },
  };

  /* ---------------- schéma projektu ---------------- */
  const OBRYS_VZOR = '-14 0; -7 -12; 7 -12; 14 0; 7 12; -7 12';
  const VYCHOZI = {
    verze: 1, nazev: 'Svěrka', druh: 'c', diry: 'kapka',
    dilec: { tloustka: 30 },
    kov: { velikost: 'M8', d: 8, s: 13, m: 6.5, k: 5.3 },
    vule: { matice: 0.3, dira: 0.5, zavit: 0.5, pohyb: 0.4, magnet: 0.2 },
    c: { rozevreni: 60, vylozeni: 45, vyska: 20, tloustka: 22, kout: 8, srazeni: 1.2, sroub: 'kov', hlavice: 42, patka: 28, zavitD: 16, stoupani: 4, kridlo: 50 },
    excentr: { polomer: 18, vystrednost: 3, uhel: 100, paka: 100, sirkaPaky: 16, tloustkaPaky: 10, stena: 7, vylozeni: 45, vyska: 22, kout: 6, srazeni: 1 },
    klin: { uhel: 7, delka: 70, vyska: 24, konec: 8, sirka: 30, hrbet: 20, dorazy: 18, srazeni: 1 },
    rohy: { druh: 'popruh', tvar: 'obdelnik', pocet: 6, uhel: 60, a: 200, b: 150, listaS: 20, listaV: 15, rameno: 45, stena: 9, zaklad: 3, osazeni: 12, popruhS: 20, drazka: 2.5, odlehceni: 3, uhelnikS: 32, uhelnikT: 18, otvor: 22 },
    celisti: { sirka: 100, vyska: 40, tloustka: 14, lem: true, lemDelka: 18, lemTloustka: 4, magnety: false, magnetD: 10, magnetV: 3, magnetu: 4,
      profil: 'v_svisle', uhelV: 90, hloubkaV: 7, prumer: 20, mezera: 2, schodH: 5, schodV: 10, roztec: 4, obrys: OBRYS_VZOR, vuleObrysu: 0.3 },
    upinka: { delka: 110, sirka: 34, vyska: 20, sroub: 38, posuv: 24, nos: 12, opera: 'stupne', prvni: 16, stupen: 4, hloubka: 8, stupnu: 6,
      drazkaA: 12, drazkaB: 19, drazkaC: 8, drazkaH: 10, kamen: 30, vuleKamene: 0.6 },
    sily: { sila: 100, bezpecnost: 3, mu: 0.2, k: 0.2, ruka: 40, uder: 100, popruh: 100 },
    tisk: { material: 'petg', pevnost: 40, modul: 2000, hustota: 1.2, vypln: 40, steny: 4, uhel: 45, podlozkaX: 250, podlozkaY: 210, podlozkaZ: 210, sady: 1, krokKalibrace: 0.1 },
  };
  const MEZE = {
    'dilec.tloustka': [1, 200],
    'kov.d': [3, 20], 'kov.s': [5, 32], 'kov.m': [2, 18], 'kov.k': [2, 14],
    'vule.matice': [0, 1.2], 'vule.dira': [0.1, 1.5], 'vule.zavit': [0.1, 1.5], 'vule.pohyb': [0.1, 1.2], 'vule.magnet': [-0.1, 0.8],
    'c.rozevreni': [10, 160], 'c.vylozeni': [15, 150], 'c.vyska': [8, 60], 'c.tloustka': [10, 50], 'c.kout': [1, 30], 'c.srazeni': [0, 3],
    'c.hlavice': [20, 90], 'c.patka': [14, 60], 'c.zavitD': [12, 30], 'c.stoupani': [3, 8], 'c.kridlo': [30, 110],
    'excentr.polomer': [10, 45], 'excentr.vystrednost': [0.5, 12], 'excentr.uhel': [60, 140], 'excentr.paka': [45, 180], 'excentr.sirkaPaky': [8, 40],
    'excentr.tloustkaPaky': [5, 30], 'excentr.stena': [3, 20], 'excentr.vylozeni': [20, 150], 'excentr.vyska': [10, 60], 'excentr.kout': [1, 20], 'excentr.srazeni': [0, 3],
    'klin.uhel': [2, 25], 'klin.delka': [30, 160], 'klin.vyska': [12, 60], 'klin.konec': [4, 30], 'klin.sirka': [10, 100], 'klin.hrbet': [8, 60], 'klin.dorazy': [6, 50], 'klin.srazeni': [0, 3],
    'rohy.pocet': [3, 8, true], 'rohy.uhel': [35, 145], 'rohy.a': [40, 2000], 'rohy.b': [40, 2000], 'rohy.listaS': [5, 120], 'rohy.listaV': [5, 80], 'rohy.rameno': [15, 120],
    'rohy.stena': [5, 30], 'rohy.zaklad': [1.2, 10], 'rohy.osazeni': [3, 60], 'rohy.popruhS': [2, 55], 'rohy.drazka': [0.8, 8], 'rohy.odlehceni': [0, 10],
    'rohy.uhelnikS': [18, 80], 'rohy.uhelnikT': [6, 45], 'rohy.otvor': [10, 60],
    'celisti.sirka': [30, 220], 'celisti.vyska': [15, 120], 'celisti.tloustka': [5, 60], 'celisti.lemDelka': [5, 50], 'celisti.lemTloustka': [2, 12],
    'celisti.magnetD': [4, 25], 'celisti.magnetV': [1, 10], 'celisti.magnetu': [2, 8, true], 'celisti.uhelV': [60, 150], 'celisti.hloubkaV': [1, 40], 'celisti.prumer': [4, 120],
    'celisti.mezera': [-5, 30], 'celisti.schodH': [1, 30], 'celisti.schodV': [2, 60], 'celisti.roztec': [2, 15], 'celisti.vuleObrysu': [0, 3],
    'upinka.delka': [50, 240], 'upinka.sirka': [16, 80], 'upinka.vyska': [8, 50], 'upinka.sroub': [15, 180], 'upinka.posuv': [0, 100], 'upinka.nos': [5, 40],
    'upinka.prvni': [3, 120], 'upinka.stupen': [2, 15], 'upinka.hloubka': [5, 25], 'upinka.stupnu': [1, 20, true],
    'upinka.drazkaA': [5, 30], 'upinka.drazkaB': [8, 50], 'upinka.drazkaC': [3, 25], 'upinka.drazkaH': [2, 30], 'upinka.kamen': [14, 80], 'upinka.vuleKamene': [0.2, 2],
    'sily.sila': [5, 5000], 'sily.bezpecnost': [1.5, 10], 'sily.mu': [0.05, 0.6], 'sily.k': [0.1, 0.4], 'sily.ruka': [5, 300], 'sily.uder': [5, 2000], 'sily.popruh': [5, 1500],
    'tisk.pevnost': [5, 150], 'tisk.modul': [100, 15000], 'tisk.hustota': [0.5, 3], 'tisk.vypln': [5, 100], 'tisk.steny': [1, 10, true], 'tisk.uhel': [30, 70],
    'tisk.podlozkaX': [80, 600], 'tisk.podlozkaY': [80, 600], 'tisk.podlozkaZ': [80, 600], 'tisk.sady': [1, 20, true], 'tisk.krokKalibrace': [0.05, 0.3],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), diry: ['kapka', 'kruh'], 'kov.velikost': Object.keys(KOV).concat('vlastni'), 'c.sroub': ['kov', 'tisk'],
    'rohy.druh': ['popruh', 'uhelnik'], 'rohy.tvar': ['pravidelny', 'obdelnik', 'vlastni'], 'celisti.profil': Object.keys(NAZVY.profil),
    'upinka.opera': ['stupne', 'sroub'], 'tisk.material': Object.keys(MATERIALY),
  };
  const normalizuj = q => G.normalizuj(q, { VYCHOZI, MEZE, VYCTY });

  /* ---------------- předvolby ---------------- */
  const PREDVOLBY = [
    { id: 'c_60', skupina: 'C svěrky', nazev: 'C svěrka 60 mm, šroub M8', popis: 'rozevření 60, vyložení 45', p: {} },
    { id: 'c_30', skupina: 'C svěrky', nazev: 'Malá C svěrka 30 mm, šroub M6', popis: 'modely a lepení', p: { kov: { velikost: 'M6' }, dilec: { tloustka: 15 }, c: { rozevreni: 30, vylozeni: 30, vyska: 14, tloustka: 18, kout: 6, hlavice: 34, patka: 22 }, sily: { sila: 80 } } },
    { id: 'c_100', skupina: 'C svěrky', nazev: 'Velká C svěrka 100 mm, šroub M10', popis: 'rozevření 100, vyložení 60', p: { kov: { velikost: 'M10' }, dilec: { tloustka: 60 }, c: { rozevreni: 100, vylozeni: 60, vyska: 30, tloustka: 28, kout: 12, hlavice: 52, patka: 34 }, sily: { sila: 150 } } },
    { id: 'c_tisk', skupina: 'C svěrky', nazev: 'C svěrka celá z tiskárny', popis: 'tištěný šroub Ø 16, bez kovu', p: { dilec: { tloustka: 25 }, c: { rozevreni: 45, vylozeni: 40, vyska: 22, tloustka: 28, sroub: 'tisk', patka: 28 }, sily: { sila: 60 } } },
    { id: 'exc_30', skupina: 'Rychlé svěrky s pákou', nazev: 'Rychlá svěrka na 30 mm', popis: 'excentr R 18, výstřednost 3', p: { druh: 'excentr', kov: { velikost: 'M8' }, dilec: { tloustka: 30 }, sily: { sila: 80 } } },
    { id: 'exc_18', skupina: 'Rychlé svěrky s pákou', nazev: 'Rychlá svěrka na desky 18 mm', popis: 'lamino a překližka', p: { druh: 'excentr', kov: { velikost: 'M6' }, dilec: { tloustka: 18 }, excentr: { polomer: 16, vystrednost: 2.6, paka: 85, sirkaPaky: 14, vylozeni: 40, vyska: 20 }, sily: { sila: 70 } } },
    { id: 'klin_40', skupina: 'Klínové svěrky', nazev: 'Klínová svěrka na 40 mm', popis: 'dvojice klínů 7°', p: { druh: 'klin', dilec: { tloustka: 40 }, sily: { sila: 150 } } },
    { id: 'klin_100', skupina: 'Klínové svěrky', nazev: 'Klínová svěrka na spárovku 100 mm', popis: 'delší klíny, silnější hřbet', p: { druh: 'klin', dilec: { tloustka: 100 }, klin: { delka: 80, vyska: 26, hrbet: 26, dorazy: 22, sirka: 34 }, sily: { sila: 150 } } },
    { id: 'ram_obd', skupina: 'Lepení rámů', nazev: 'Obdélníkový rám 200 × 150', popis: '4 botky 90° na popruh 20 mm', p: { druh: 'rohy' } },
    { id: 'ram_6', skupina: 'Lepení rámů', nazev: 'Šestiúhelníkový rám', popis: '6 botek 120°', p: { druh: 'rohy', rohy: { tvar: 'pravidelny', pocet: 6, a: 140 } } },
    { id: 'ram_uhelnik', skupina: 'Lepení rámů', nazev: 'Úhelník 90° pro svěrky', popis: 'rovný roh s otvory pro běžné svěrky', p: { druh: 'rohy', rohy: { druh: 'uhelnik', rameno: 100, listaS: 18 } } },
    { id: 'cel_v', skupina: 'Čelisti do svěráku', nazev: 'Měkké čelisti se svislým V', popis: 'šířka 100, lem přes hranu', p: { druh: 'celisti', dilec: { tloustka: 20 } } },
    { id: 'cel_trubka', skupina: 'Čelisti do svěráku', nazev: 'Čelisti na trubku Ø 25', popis: 'vodorovné lůžko, magnety', p: { druh: 'celisti', dilec: { tloustka: 25 }, celisti: { profil: 'luzko_vodorovne', prumer: 25, tloustka: 18, lem: false, magnety: true } } },
    { id: 'cel_schod', skupina: 'Čelisti do svěráku', nazev: 'Čelisti se schodem', popis: 'pro nízké a ploché dílce', p: { druh: 'celisti', dilec: { tloustka: 20 }, celisti: { profil: 'schod' } } },
    { id: 'up_stupne', skupina: 'Upínky na stůl', nazev: 'Upínka se stupňovitou opěrou', popis: 'T-drážka 12 mm, šroub M8', p: { druh: 'upinka', dilec: { tloustka: 25 }, sily: { sila: 100 } } },
    { id: 'up_sroub', skupina: 'Upínky na stůl', nazev: 'Upínka se šroubovou opěrou', popis: 'plynulá výška, šroub M8', p: { druh: 'upinka', dilec: { tloustka: 20 }, upinka: { opera: 'sroub', vyska: 22 }, sily: { sila: 100 } } },
  ];
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    const q = G.slij(kopie(VYCHOZI), kopie(v.p));
    q.nazev = v.nazev;
    return normalizuj(q).p;
  }

  /* ---------------- odvozené rozměry ---------------- */
  /** Rozměry šroubu a matice (tabulka, nebo vlastní). e = přes rohy. */
  function kov(p) {
    const t = KOV[p.kov.velikost] || p.kov, K = { d: t.d, s: t.s, m: t.m, k: t.k, nazev: KOV[p.kov.velikost] ? p.kov.velikost : `Ø ${fmt(t.d, 1)}` };
    K.e = 2 * K.s / S3;
    return K;
  }
  /** Kapsa na šestihran s osou vodorovně, otevřená nahoru, dole V: jak hluboko pod osu sahá. */
  const podOsu = sirka => sirka / S3;
  /** Otočná patka: kapsa na hlavičku (poloměr rb, výška hb) s hrdlem na krk (poloměr rn), pojistka = filament 1,75 mm. */
  function patka(rb, hb, rn, W) {
    const c = { rb, hb, rn, dno: 3, ret: 3, cb: rb + 0.4, hc: hb + 0.5, cn: rn + 0.35, dPoj: 2.1 };
    c.H = c.dno + c.hc + c.ret;
    c.zPoj = c.cb + 1.35;                       // osa pojistky nad osou šroubu
    c.min = 2 * (c.zPoj + c.dPoj / 2 * S2 + 1.2);
    c.W = Math.max(W, 2 * (c.cb + 2.4));
    return c;
  }
  function odvC(p) {
    const c = p.c, o = { T: c.tloustka, h: c.vyska, L: c.vylozeni, G: c.rozevreni, r: c.kout };
    o.za = o.T / 2;
    if (c.sroub === 'kov') {
      const K = kov(p); o.K = K;
      o.sn = K.s + p.vule.matice; o.mn = K.m + p.vule.matice; o.dz = K.d + p.vule.dira;
      o.w1 = 2.5; o.w2 = Math.max(4, 0.7 * K.d + 1);
      o.hs = Math.max(o.h, o.w1 + o.mn + o.w2);
      o.Tmin = Math.max(2 * (podOsu(o.sn) + 1.8), 2 * (o.dz / 2 * (p.diry === 'kruh' ? 1 : S2) + 1.2));
      o.nos = Math.max(o.sn / 2 + 5, o.dz / 2 + 6);
      o.pat = patka(K.e / 2, K.m, K.d / 2, c.patka);
      o.A = o.G + o.pat.H;
      o.kb = 4;                                                  // dno hlavice pod hlavou šroubu
      o.Lneed = o.A + o.hs + 0.5 + o.kb + K.m - o.pat.dno;
      o.Lb = delkaSroubu(o.Lneed);
      o.Hhl = o.kb + K.k + 0.4;
      o.hlMin = 2 * (o.sn / S3 + 3) / 0.86;
      o.Dhl = Math.max(c.hlavice, 1.5 * K.s);
    } else {
      const D = c.zavitD, P = c.stoupani, hz = 0.5 * P, R = D / 2, Rk = R - hz, v = p.vule.zavit;
      Object.assign(o, { D, P, hz, R, Rk, bok: 15, f: Rk * Math.SQRT1_2, Rv: R + v / 2 });
      const rn = Rk - 2.2, w = S2 * rn - o.f;
      o.rnk = rn; o.rnMax = Math.max(rn, w > 0 ? Math.hypot(w, o.f) : rn); o.hb = 5;
      o.hs = Math.max(o.h, 1.2 * D);
      o.Tmin = 2 * (o.Rv * (p.diry === 'kruh' ? 1 : S2) + 1.2);
      o.nos = R + 6;
      o.pat = patka(Rk, o.hb, o.rnMax, c.patka);
      o.A = o.G + o.pat.H;
      o.xz = o.hb + o.pat.ret + 1.5;                              // začátek závitu od špičky
      o.Lz = o.A + o.hs + 1 - o.pat.dno - o.xz;                   // délka závitu
      o.kridloL = 18; o.Hk = o.f + 0.75 * Rk;
      o.Ls = o.xz + o.Lz + o.kridloL;
    }
    o.xe = o.L + o.nos;
    o.vyskaRamu = o.h + o.A + o.hs;
    o.tMin = 0; o.tMax = o.G;
    return o;
  }
  function odvExcentr(p) {
    const c = p.excentr, K = kov(p), R = c.polomer, e = c.vystrednost, t = p.dilec.tloustka;
    const o = { K, R, e, t, L: c.vylozeni, h: c.vyska, r: c.kout, Tc: c.tloustkaPaky, w: c.stena, Ll: c.paka, wl: c.sirkaPaky, ts: c.uhel, fs: 12 };
    o.vb = p.vule.pohyb; o.th = o.w + o.Tc / 2 + o.vb / 2; o.T = 2 * o.th;
    o.dz = K.d + p.vule.dira; o.dSpoj = 5.5;
    o.y = u => R - e * Math.cos(u * RAD);                         // osa čepu → plocha dílce při úhlu natočení u
    o.vp = t + o.y(o.ts);                                         // osa čepu nad pevnou čelistí
    o.hc = R - e - 1.5;                                           // půlvýška bočnic u čepu
    o.rp = R + e + 1;                                             // poloměr vybrání pro excentr
    o.xe = o.L + Math.max(10, o.hc * 0.6);
    o.uhelPaky = u => o.fs + o.ts - u;                            // směr páky od vodorovné při natočení u
    // kam až jde páka: konec páky zůstane 2 mm nad rovinou dílce a excentr nepřejde přes mrtvou polohu
    let u = o.ts;
    while (u < 175 && o.y(u + 1) + o.Ll * Math.sin(o.uhelPaky(u + 1) * RAD) - o.wl / 2 >= 2) u++;
    o.uMax = u;
    o.tMax = o.vp - o.y(0); o.tMin = Math.max(0, o.vp - o.y(o.uMax));
    o.zdvih = 2 * e; o.zdvihPouz = o.y(o.uMax) - o.y(0);
    o.Lb = delkaSroubu(o.T + K.m + 0.3 * K.d + 1); o.Lspoj = delkaSroubu(o.T + 4 + 1.5 + 1);
    o.vyskaRamu = o.h + o.vp + o.hc;
    return o;
  }
  function odvKlin(p) {
    const c = p.klin, ta = Math.tan(c.uhel * RAD), t = p.dilec.tloustka;
    const o = { t, al: c.uhel, ta, Lk: c.delka, hk: c.vyska, t0: c.konec, T: c.sirka, h: c.hrbet, ha: c.dorazy, gv: Math.min(2.5, c.konec - 1.6), rv: 2.5 };
    o.gv = Math.max(1.2, o.gv);
    o.jaz = o.gv - Math.max(0.2, p.vule.pohyb);                   // výška pera (drážka je hlubší o vůli)
    o.S = x => 2 * o.t0 + (o.Lk + x) * ta;                        // tloušťka dvojice klínů při posunu x
    o.D = t + o.S(0);
    o.posuv = o.Lk;                                               // ± půl délky (překrytí aspoň 50 %)
    o.zdvih = o.posuv * ta; o.tMax = t + o.zdvih / 2; o.tMin = Math.max(0, t - o.zdvih / 2);
    o.hu = o.hk + 2;                                              // výška dorazů nad hřbetem
    o.delkaTela = o.D + 2 * o.ha; o.tlusty = o.t0 + o.Lk * ta;
    return o;
  }
  /** Rohová botka pro vnitřní úhel w (stupně): ve svém souřadném systému roh rámu = počátek, osa úhlu = +x. */
  function odvBotka(p, w) {
    const c = p.rohy, sh = Math.sin(w / 2 * RAD), ch = Math.cos(w / 2 * RAD);
    const b = { w, sh, ch, tw: c.stena, Ln: c.rameno, dg: c.drazka, rl: c.odlehceni };
    b.tm = b.rl + b.dg + 2.4;                                     // nejmenší materiál na ose rohu
    // vnější oblouk popruhu: co největší, aby na ose zbylo tm, ale tečny skončily na ramenech
    const q = 1 / sh - 1;
    b.Rr = q > 1e-6 ? (b.tw / sh - b.tm) / q : 60;
    const kMax = 0.8 * b.Ln / Math.max(0.05, ch);
    b.Rr = Math.max(b.dg + 3, Math.min(60, b.Rr, b.tw + kMax * sh));
    b.k = (b.Rr - b.tw) / sh;                                     // střed oblouku na ose úhlu
    b.osa = b.Rr - b.k;                                           // materiál od rohu rámu k vnější ploše
    return b;
  }
  function odvRohy(p) {
    const c = p.rohy, o = { druh: c.druh };
    if (c.druh === 'uhelnik') {
      Object.assign(o, { L: Math.max(c.rameno, 2 * c.uhelnikS), S: c.uhelnikS, T: c.uhelnikT, d: c.otvor, r: Math.max(2, c.odlehceni) });
      const x0 = o.S + o.d / 2 + 2, x1 = o.L - o.d / 2 - (o.S - o.d) / 2;
      o.xo = Math.max(x0, x1);                                    // střed otvoru na rameni
      o.celkem = 0; o.sada = [];
      return o;
    }
    // vrcholy rámu (vnější obrys) proti směru hodinových ručiček
    let V;
    if (c.tvar === 'pravidelny') {
      const n = c.pocet, Ro = c.a / (2 * Math.sin(Math.PI / n));
      V = Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n - Math.PI / 2 - Math.PI / n; return [Ro * Math.cos(a), Ro * Math.sin(a)]; });
    } else {
      const u = c.tvar === 'vlastni' ? c.uhel : 90, dx = c.b * Math.cos(u * RAD), dy = c.b * Math.sin(u * RAD);
      V = [[0, 0], [c.a, 0], [c.a + dx, dy], [dx, dy]].map(([x, y]) => [x - (c.a + dx) / 2, y - dy / 2]);
    }
    o.V = V; const n = V.length;
    o.uhly = V.map((q, i) => {
      const a = V[(i + n - 1) % n], b = V[(i + 1) % n], u = [a[0] - q[0], a[1] - q[1]], v = [b[0] - q[0], b[1] - q[1]];
      const w = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v)))) / RAD;
      const s = [u[0] / Math.hypot(...u) + v[0] / Math.hypot(...v), u[1] / Math.hypot(...u) + v[1] / Math.hypot(...v)];
      return { w: Math.round(w * 1000) / 1000, smer: Math.atan2(s[1], s[0]) / RAD };
    });
    o.sada = [];
    for (const u of o.uhly) { const s = o.sada.find(x => Math.abs(x.w - u.w) < 0.01); if (s) s.ks++; else o.sada.push({ w: u.w, ks: 1, b: odvBotka(p, u.w) }); }
    o.strany = V.map((q, i) => Math.hypot(V[(i + 1) % n][0] - q[0], V[(i + 1) % n][1] - q[1]));
    o.minStrana = Math.min(...o.strany);
    o.obvodRamu = o.strany.reduce((s, x) => s + x, 0);
    // popruh: rovně rovnoběžně s lištami, na rozích oblouk Rr − dg; součet vnějších úhlů = 360°
    o.popruh = o.obvodRamu;
    for (const u of o.uhly) {
      const b = o.sada.find(x => Math.abs(x.w - u.w) < 0.01).b;
      o.popruh += (180 - u.w) * RAD * (b.Rr - b.dg) - 2 * (b.Rr - b.tw) / Math.tan(u.w / 2 * RAD);
    }
    o.vd = c.popruhS + 1;                                         // šířka drážky
    o.zb = c.zaklad;
    o.H = Math.max(o.zb + c.listaV, o.vd + c.drazka + 5);
    o.z1 = Math.max(2.5, Math.min(o.H - 2.5 - c.drazka - o.vd, (o.zb + c.listaV / 2) - o.vd / 2)); o.z2 = o.z1 + o.vd;
    return o;
  }
  /** Body vlastního obrysu „x y; x y; …“ (mm) → pole bodů proti směru hodinových ručiček, nebo null. */
  function ctiObrys(text) {
    const b = String(text || '').split(/[;\n]+/).map(s => s.trim()).filter(Boolean).map(s => (s.match(/[-−+]?\d+(?:[.,]\d+)?/g) || []).map(x => G.ctiCislo(x)));
    if (b.length < 3 || b.some(q => q.length !== 2 || !q.every(Number.isFinite))) return null;
    const pts = b.filter((q, i) => { const r = b[(i + 1) % b.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 0.01; });
    if (pts.length < 3) return null;
    let A = 0;
    for (let i = 0; i < pts.length; i++) { const q = pts[i], r = pts[(i + 1) % pts.length]; A += q[0] * r[1] - q[1] * r[0]; }
    if (Math.abs(A) < 1) return null;
    // křížení stran
    const kriz = (a, c, d, e) => { const o2 = (u, v, w) => Math.sign((v[0] - u[0]) * (w[1] - u[1]) - (v[1] - u[1]) * (w[0] - u[0])); return o2(a, c, d) * o2(a, c, e) < 0 && o2(d, e, a) * o2(d, e, c) < 0; };
    for (let i = 0; i < pts.length; i++) for (let j = i + 2; j < pts.length; j++) if (!(i === 0 && j === pts.length - 1) && kriz(pts[i], pts[(i + 1) % pts.length], pts[j], pts[(j + 1) % pts.length])) return null;
    return A > 0 ? pts : pts.reverse();
  }
  function odvCelisti(p) {
    const c = p.celisti, o = { W: c.sirka, H: c.vyska, t: c.tloustka, tl: c.lem ? c.lemTloustka : 0, lz: c.lem ? c.lemDelka : 0, profil: c.profil };
    o.naBok = c.profil === 'schod';                              // schod se tiskne nastojato na boku, ostatní horní hranou dolů
    o.gap = 0; o.hl = 0;
    if (c.profil === 'v_svisle' || c.profil === 'v_vodorovne') { o.hl = c.hloubkaV; o.sirV = 2 * o.hl * Math.tan(c.uhelV / 2 * RAD); }
    if (/^luzko/.test(c.profil)) { o.gap = c.mezera; o.hl = c.prumer / 2 - c.mezera / 2; }
    if (c.profil === 'schod') o.hl = c.schodH;
    if (c.profil === 'vroubky') o.hl = c.roztec / 2;
    if (c.profil === 'vlastni') {
      o.body = ctiObrys(c.obrys); o.gap = c.mezera;
      if (o.body) {
        const ys = o.body.map(q => q[1]), xs = o.body.map(q => q[0]);
        o.hl1 = Math.max(0, -Math.min(...ys) + c.vuleObrysu - o.gap / 2); o.hl2 = Math.max(0, Math.max(...ys) + c.vuleObrysu - o.gap / 2);
        o.hl = Math.max(o.hl1, o.hl2); o.ox = [Math.min(...xs), Math.max(...xs)];
      }
    }
    // dílec: největší rozměr mezi čelistmi → mezera mezi lícními plochami při sevření
    const D = p.dilec.tloustka;
    if (/^v_/.test(c.profil)) {
      // válec Ø D ve dvou V: osa od vrcholu V = D/2 / sin(ω/2)
      o.gap = 2 * (D / 2 / Math.sin(c.uhelV / 2 * RAD) - o.hl);
    } else if (c.profil === 'schod') o.gap = D - 2 * o.hl;
    else if (c.profil === 'hladka' || c.profil === 'vroubky') o.gap = D;
    o.gapSv = Math.max(0, o.gap);
    o.mag = c.magnety ? { d: c.magnetD + p.vule.magnet, h: c.magnetV + 0.3, n: c.magnetu } : null;
    if (o.mag) {
      const radky = o.mag.n >= 4 && c.vyska > 2 * (o.mag.d * S2 + 3) ? 2 : 1, sl = Math.ceil(o.mag.n / radky), mista = [];
      const xk = c.sirka / 2 - Math.max(8, o.mag.d * 0.75 + 3), zk = radky === 2 ? [c.vyska * 0.27, c.vyska * 0.73] : [c.vyska / 2];
      for (let r = 0; r < radky; r++) for (let i = 0; i < sl && mista.length < o.mag.n; i++) mista.push([sl > 1 ? -xk + 2 * xk * i / (sl - 1) : 0, zk[r]]);
      o.mag.mista = mista;
    }
    o.zbyva = o.t - o.hl - (o.mag ? o.mag.h : 0);                 // nejtenčí místo
    return o;
  }
  function odvUpinka(p) {
    const c = p.upinka, K = kov(p), t = p.dilec.tloustka;
    const o = { K, t, L: c.delka, W: c.sirka, H: c.vyska, a: c.sroub, wn: c.nos, hn: 2, dz: K.d + p.vule.dira + 0.5 };
    o.x0 = Math.max(o.a - c.posuv / 2, o.wn + o.dz / 2 + 2); o.x1 = o.a + c.posuv / 2;
    o.stupne = c.opera === 'stupne';
    if (o.stupne) {
      o.xo = o.L - c.hloubka + 1.5;                               // přední hrana stupně = opora
      o.j = Math.max(1, Math.ceil((t + o.hn - c.prvni) / c.stupen - 1e-9) + 1);
      o.hop = c.prvni + (o.j - 1) * c.stupen;
      o.xs = o.xo - (o.j - 1) * c.hloubka;                        // začátek schodů
      o.vyskaOpery = c.prvni + (c.stupnu - 1) * c.stupen; o.delkaOpery = c.stupnu * c.hloubka;
    } else {
      o.sn = K.s + p.vule.matice; o.mn = K.m + p.vule.matice;
      o.xo = o.L - Math.max(o.sn / S3 + 3, 10);
      o.hop = t + o.hn;
      o.Lop = delkaSroubu(o.hop + K.m - K.k + 4);
    }
    // rameno se nakloní kolem přední hrany nosu: spodní plocha leží o hn výš než dotyk
    const r = o.hop - t;                                          // r·cos δ − xo·sin δ = hn
    o.sklon = o.stupne ? (Math.acos(Math.max(-1, Math.min(1, o.hn / Math.hypot(r, o.xo)))) - Math.atan2(o.xo, r)) / RAD : 0;
    o.b = o.xo - o.a;
    // kámen do T-drážky
    const v = c.vuleKamene;
    o.ks = { hlB: c.drazkaB - v, hlV: c.drazkaC - v, krB: c.drazkaA - v, krV: Math.max(0, c.drazkaH - 1), L: c.kamen, sn: K.s + p.vule.matice, kn: K.k + 0.4, dn: K.d + p.vule.dira };
    o.nadHlavou = o.ks.hlV - o.ks.kn;                             // plast mezi hlavou šroubu a břity drážky
    o.zHlava = -c.drazkaH - o.nadHlavou;                          // horní plocha hlavy šroubu pod stolem
    o.podl = Math.max(1.2, 0.2 * K.d);
    o.vrch = Math.max(t + o.hn, o.hop) + o.H + o.podl + K.m + 3;
    o.Lb = delkaSroubu(o.vrch - o.zHlava);
    return o;
  }
  const ODV = { c: odvC, excentr: odvExcentr, klin: odvKlin, rohy: odvRohy, celisti: odvCelisti, upinka: odvUpinka };
  function odvozene(p) { const o = ODV[p.druh](p); o.druhDilu = p.druh; return o; }

  /* ---------------- síly a pevnost (hrubý odhad) ---------------- */
  function material(p) {
    const m = MATERIALY[p.tisk.material];
    return p.tisk.material === 'vlastni' ? { nazev: 'vlastní', hustota: p.tisk.hustota, pevnost: p.tisk.pevnost, modul: p.tisk.modul } : m;
  }
  /** Podíl plného materiálu v průřezu b × h (obvodové stěny + výplň). */
  function plnost(p, b, h) {
    const s = p.tisk.steny * 0.45, A = b * h, vn = Math.max(0, b - 2 * s) * Math.max(0, h - 2 * s);
    return Math.min(1, (A - vn + vn * p.tisk.vypln / 100) / A);
  }
  /** Napětí ve hřbetu C rámu (MPa): ohyb s ramenem (vyložení + h/2) a tah; b × h = průřez, dira = zeslabení. */
  function napetiHrbet(F, L, b, h, dira = 0) {
    const M = F * (L + h / 2), W = b * (h ** 3 - dira ** 3) / (6 * h), A = b * (h - dira);
    return { M, ohyb: M / W, tah: F / A, celkem: M / W + F / A };
  }
  /** Moment na šroubu (N·m) pro sílu F: kov T = k·d·F; tištěný závit podle stoupání a tření. */
  function momentSroubu(p, o, F) {
    if (o.K) return p.sily.k * o.K.d * F / 1000;
    const d2 = o.D - o.hz, la = Math.atan(o.P / (Math.PI * d2)), ro = Math.atan(p.sily.mu / Math.cos(o.bok * RAD));
    return F * (d2 / 2 * Math.tan(la + ro) + p.sily.mu * o.Rk * 2 / 3) / 1000;
  }
  function sily(p, o) {
    o = o || odvozene(p);
    const mt = material(p), dov = mt.pevnost / p.sily.bezpecnost, F = p.sily.sila, mista = [], radky = [], E = mt.modul;
    const misto = (nazev, Fm, pozn) => mista.push({ nazev, F: Math.max(0, Fm), pozn });
    const r = { dov, mista, radky, F, mat: mt };
    const dl = (nazev, hodnota, pozn, tr) => radky.push({ nazev, hodnota, pozn, tr });
    if (p.druh === 'c' || p.druh === 'excentr' || p.druh === 'klin') {
      // C rám: hřbet, ramena; šroub (nebo čep) tlačí ramena od sebe
      const b = o.T, h = p.druh === 'klin' ? o.h - o.rv : o.h, L = p.druh === 'klin' ? o.hk / 2 + o.rv : o.L;
      const dira = p.druh === 'excentr' ? o.dSpoj : 0, pl = plnost(p, b, h);
      const n1 = napetiHrbet(1, L, b, h, dira);
      r.hrbet = napetiHrbet(F, L, b, h, dira); r.hrbet.plnost = pl;
      misto('hřbet (ohyb a tah)', dov * pl / n1.celkem);
      const ha = p.druh === 'klin' ? o.ha : o.h, Lr = p.druh === 'klin' ? o.hk / 2 : o.L, plr = plnost(p, b, ha);
      misto(p.druh === 'klin' ? 'doraz (ohyb)' : 'rameno (ohyb)', dov * plr * b * ha * ha / 6 / Lr);
      misto(p.druh === 'klin' ? 'doraz (střih)' : 'rameno (střih)', 0.5 * dov * plr * b * ha / 1.5);
      // průhyb konců: natočení hřbetu + ohyb obou ramen
      const I = b * h ** 3 / 12, Ia = b * ha ** 3 / 12, Lh = p.druh === 'c' ? o.A : p.druh === 'excentr' ? o.vp : o.D;
      r.pruhyb = F * (L + h / 2) ** 2 * Lh / (E * pl * I) + 2 * F * Lr ** 3 / (3 * E * plr * Ia);
    }
    if (p.druh === 'c') {
      if (o.K) {
        const K = o.K, A = 0.75 * K.s ** 2 * 1.1547 - Math.PI * o.dz ** 2 / 4;
        misto('dosedací plocha matice (otlačení)', dov * plnost(p, K.s, K.s) * Math.max(1, A));
        misto('stěna nad maticí (střih)', 0.5 * dov * 2 * (o.hs - o.w1 - o.mn) * o.T * plnost(p, o.T, 2 * o.w2));
      } else {
        const Aj = Math.PI * o.Rk ** 2 * 0.9, Lm = o.hs, plo = p.diry === 'kruh' ? 0.7 : 0.55;
        misto('jádro šroubu (tlak)', dov * plnost(p, 2 * o.Rk, 2 * o.Rk) * Aj);
        const J = Math.PI * o.Rk ** 4 / 4;
        misto('vzpěr šroubu', Math.PI ** 2 * E * 0.8 * J / Math.max(20, o.A) ** 2 / p.sily.bezpecnost);
        misto('závit (střih chodů)', 0.5 * dov * plo * 2 * Math.PI * o.Rk * Lm * 0.5);
        const T1 = momentSroubu(p, o, 1) * 1000;
        misto('krut šroubu', 0.5 * dov * plnost(p, 2 * o.Rk, 2 * o.Rk) * 0.18 * (2 * o.Rk) ** 3 / T1);
        r.stoupani = Math.atan(o.P / (Math.PI * (o.D - o.hz))) / RAD; r.treniU = Math.atan(p.sily.mu / Math.cos(o.bok * RAD)) / RAD;
      }
    } else if (p.druh === 'excentr') {
      misto('bočnice u čepu (ohyb)', dov * plnost(p, o.w, 2 * o.hc) * 2 * o.w * (2 * o.hc) ** 2 / 6 / o.rp);
      misto('otvor čepu (otlačení)', dov * 2 * o.w * o.K.d * plnost(p, o.w, 2 * o.K.d));
      const u = o.ts * RAD, rameno = o.e * Math.sin(u) + p.sily.mu * o.y(o.ts);
      r.prevod = o.Ll / rameno; r.FzRuky = p.sily.ruka * r.prevod;
      misto('páka (ohyb)', dov * plnost(p, o.Tc, o.wl) * o.Tc * o.wl ** 2 / 6 / Math.max(10, o.Ll - o.R) * r.prevod);
      r.mezE = o.R * Math.sin(Math.atan(p.sily.mu)); r.samosvorny = o.e <= r.mezE + 1e-9;
      r.FnaPace = F / r.prevod;
    } else if (p.druh === 'klin') {
      const f = Math.atan(p.sily.mu);
      r.treniU = 2 * f / RAD; r.samosvorny = o.al <= r.treniU; r.rezerva = o.al <= 0.7 * r.treniU;
      r.prevod = 1 / (Math.tan(o.al * RAD + f) + Math.tan(f)); r.FzUderu = p.sily.uder * r.prevod;
      r.FnaKlin = F / r.prevod;
    } else if (p.druh === 'rohy') {
      r.F = p.sily.popruh; r.pritlak = null;
      if (p.rohy.druh === 'popruh') {
        const wMin = Math.min(...o.sada.map(s => s.w)), wMax = Math.max(...o.sada.map(s => s.w));
        r.naRoh = [2 * p.sily.popruh * Math.cos(wMax / 2 * RAD), 2 * p.sily.popruh * Math.cos(wMin / 2 * RAD)];
        r.tlakSpary = p.sily.popruh / (p.rohy.listaS * p.rohy.listaV) * Math.sin(wMin / 2 * RAD) ** 2;
        r.krouceni = p.sily.popruh;
      }
    } else if (p.druh === 'celisti') {
      const c = p.celisti, A = /^v_|^luzko/.test(c.profil) ? 0.3 * (c.profil.endsWith('svisle') ? c.vyska : c.sirka) * Math.min(c.prumer, 2 * o.hl) : 0.5 * c.sirka * (c.profil === 'schod' ? c.schodV : c.vyska) * (c.profil === 'vroubky' ? 0.2 : 1);
      misto('rozumná mez pro plastové čelisti', 3000);
      misto('otlačení lícní plochy', dov * Math.max(20, A) * 0.8);
      if (/^v_|^luzko/.test(c.profil)) misto('rozlomení v drážce (ohyb)', dov * plnost(p, 40, Math.max(1, o.t - o.hl)) * (c.profil.endsWith('svisle') ? c.vyska : c.sirka) * Math.max(0.5, o.zbyva) ** 2 / 6 / Math.max(2, o.hl) * 8);
    } else if (p.druh === 'upinka') {
      const a = o.a, b = Math.max(1, o.b), pl = plnost(p, o.W - o.dz, o.H), W = (o.W - o.dz) * o.H ** 2 / 6, Wz = o.stupne ? Infinity : (o.W - o.sn) * o.H ** 2 / 6;
      r.podil = b / (a + b); r.Fdilec = F * r.podil; r.Fopera = F - r.Fdilec;
      misto('rameno u šroubu (ohyb)', dov * pl * W * (a + b) / (a * b));
      if (Wz < Infinity) misto('rameno u matice opěry (střih)', 0.5 * dov * pl * (o.W - o.sn) * o.H / 1.5 * (a + b) / a);
      misto('kámen v drážce (otlačení)', dov * plnost(p, o.ks.hlB, o.ks.hlV) * Math.max(1, (o.ks.hlB - o.ks.krB) * Math.min(o.ks.L, 2 * o.K.s)));
      misto('kámen nad hlavou šroubu (střih)', 0.5 * dov * plnost(p, o.nadHlavou, 2 * o.K.s) * 2 * Math.max(0, o.nadHlavou) * (o.K.s + 2 * Math.max(0, o.nadHlavou)));
      misto('pod podložkou (otlačení)', dov * pl * Math.PI / 4 * ((2 * o.K.d) ** 2 - o.dz ** 2) * 0.8);
    }
    r.Fmax = mista.length ? Math.min(...mista.map(x => x.F)) : null;
    r.slabe = mista.length ? mista.reduce((a, b) => (b.F < a.F ? b : a)) : null;
    if (r.Fmax !== null) {
      r.Fdop = r.Fmax >= 100 ? dolu(r.Fmax, 10) : dolu(r.Fmax, 1);
      if (p.druh === 'c' || p.druh === 'upinka') { r.Tdop = momentSroubu(p, o, r.Fdop); r.T = momentSroubu(p, o, F); }
      if (p.druh === 'excentr') r.rukaDop = r.Fdop / r.prevod;
      if (p.druh === 'klin') r.uderDop = r.Fdop / r.prevod;
    }
    return r;
  }

  /* ---------------- kontroly ---------------- */
  /** Přibližné rozměry dílů v tiskové poloze [název, x, y, z] – jestli se vejdou na podložku. */
  function rozmeryDilu(p, o) {
    if (p.druh === 'c') return [['Rám', o.h + o.xe, o.vyskaRamu, o.T]].concat(o.K ? [] : [['Šroub', o.Ls, p.c.kridlo, o.Hk]]);
    if (p.druh === 'excentr') return [['Půlka těla', o.h + Math.max(o.xe, o.L + o.hc), o.vyskaRamu, o.th], ['Páka', o.Ll + o.R + o.e, 2 * o.R, o.Tc]];
    if (p.druh === 'klin') return [['Tělo', o.delkaTela, o.h + o.hu, o.T], ['Klín', o.Lk, o.tlusty + 3, o.hk]];
    if (p.druh === 'rohy') return o.druh === 'uhelnik' ? [['Úhelník', o.L, o.L, o.T]] : o.sada.map(s => ['Rohová botka', s.b.Ln * 1.6 + 20, s.b.Ln * 1.6 + 20, o.H]);
    if (p.druh === 'celisti') return [o.naBok ? ['Čelist', o.H + o.tl, o.t + o.lz, o.W] : ['Čelist', o.W, o.t + o.lz, o.H + o.tl]];
    return [['Rameno', o.L, o.W, o.H + o.hn]].concat(o.stupne ? [['Stupňovitá opěra', o.delkaOpery, o.W, o.vyskaOpery]] : []);
  }
  /** Nálezy zadání {uroven, text, pole, oprava}; síť a převisy kontroluje stavba.js. */
  function kontroly(p) {
    const H = [], o = odvozene(p), f = (x, d = 1) => fmt(x, d), t = p.dilec.tloustka;
    const add = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole || [], oprava });
    const nav = (pole, hodnota, text) => ({ text, pole, hodnota });
    const S = sily(p, o);

    if (p.druh === 'c') {
      const c = p.c, stena = o.K ? 'maticí' : 'závitem';
      if (o.T < o.Tmin - 1e-6) add('chyba', `Rám tloušťky ${f(o.T)} mm je tenký – kolem díry se ${stena} potřebuje aspoň ${f(nahoru(o.Tmin, 0.5))} mm.`, ['c.tloustka'], nav('c.tloustka', nahoru(o.Tmin, 0.5), `tloušťka ${f(nahoru(o.Tmin, 0.5))} mm`));
      const Wmin = o.pat.min;
      if (o.pat.W < Wmin - 1e-6) add('chyba', `Patka ${f(o.pat.W)} mm je malá – na kapsu a pojistku potřebuje aspoň ${f(nahoru(Wmin, 1))} mm.`, ['c.patka'], nav('c.patka', nahoru(Wmin, 1), `patka ${f(nahoru(Wmin, 1))} mm`));
      if (o.L - o.pat.W / 2 < o.r + 1 - 1e-6) add('chyba', `Patka by narážela do zaoblení u hřbetu – zvětšete vyložení nebo zmenšete vnitřní zaoblení.`, ['c.vylozeni', 'c.kout'],
        o.L - o.pat.W / 2 >= 3 ? nav('c.kout', dolu(o.L - o.pat.W / 2 - 1, 0.5), `zaoblení ${f(dolu(o.L - o.pat.W / 2 - 1, 0.5))} mm`) : nav('c.vylozeni', nahoru(o.pat.W / 2 + o.r + 1, 1), `vyložení ${f(nahoru(o.pat.W / 2 + o.r + 1, 1))} mm`));
      if (o.K) {
        if (!o.Lb) add('chyba', `Potřebný šroub by byl delší než ${DELKY[DELKY.length - 1]} mm – zmenšete rozevření.`, ['c.rozevreni'], nav('c.rozevreni', dolu(o.G - (o.Lneed - 200), 1), `rozevření ${f(dolu(o.G - (o.Lneed - 200), 1))} mm`));
        if (o.Dhl < o.hlMin - 1e-6) add('chyba', `Hlavice Ø ${f(o.Dhl)} mm je na hlavu šroubu malá.`, ['c.hlavice'], nav('c.hlavice', nahoru(o.hlMin, 1), `hlavice Ø ${f(nahoru(o.hlMin, 1))} mm`));
        if (o.hs > o.h + 0.05) add('info', `Rameno se šroubem je zesílené na ${f(o.hs)} mm, aby se do něj matice vešla.`, ['c.vyska']);
      } else {
        if (o.rnk < 2.5) add('chyba', `Krk šroubu pod hlavičkou by byl jen Ø ${f(2 * o.rnk)} mm – zvětšete průměr závitu nebo zmenšete stoupání.`, ['c.zavitD', 'c.stoupani'], nav('c.zavitD', nahoru(2 * (2.5 + 2.2 + o.hz), 1), `závit Ø ${f(nahoru(2 * (2.5 + 2.2 + o.hz), 1))} mm`));
        if (S.stoupani >= S.treniU) add('chyba', `Závit není samosvorný (stoupání ${f(S.stoupani)}°, tření ${f(S.treniU)}°) – svěrka by se sama povolovala.`, ['c.stoupani']);
        else if (S.stoupani > 0.75 * S.treniU) add('varovani', `Závit je samosvorný jen těsně (stoupání ${f(S.stoupani)}°, tření ${f(S.treniU)}°).`, ['c.stoupani']);
        if (p.vule.zavit < 0.25) add('varovani', `Vůle závitu ${f(p.vule.zavit, 2)} mm je malá – tištěný závit půjde ztuha nebo vůbec.`, ['vule.zavit'], nav('vule.zavit', 0.5, 'vůle 0,5 mm'));
        if (c.kridlo < o.D + 14) add('varovani', `Křídlo šroubu ${f(c.kridlo)} mm je krátké – špatně se utáhne.`, ['c.kridlo'], nav('c.kridlo', nahoru(o.D + 20, 1), `křídlo ${f(nahoru(o.D + 20, 1))} mm`));
      }
      if (t > o.G) add('varovani', `Dílec ${f(t)} mm se do rozevření ${f(o.G)} mm nevejde.`, ['dilec.tloustka', 'c.rozevreni'], nav('dilec.tloustka', o.G, `dílec ${f(o.G)} mm`));
    }

    if (p.druh === 'excentr') {
      const c = p.excentr;
      if (!S.samosvorny) add('varovani', `Excentr není samosvorný: výstřednost ${f(o.e, 2)} mm je víc než ${f(S.mezE, 2)} mm (R · sin(arctan µ)) – páka se může sama povolit.`, ['excentr.vystrednost', 'excentr.polomer'], S.mezE >= 0.5 ? nav('excentr.vystrednost', dolu(S.mezE, 0.1), `výstřednost ${f(dolu(S.mezE, 0.1))} mm`) : undefined);
      else if (o.e > 0.93 * S.mezE) add('info', `Excentr drží sám, ale rezerva je malá (${f(o.e, 2)} z ${f(S.mezE, 2)} mm). Na hladkém nebo mastném povrchu může prokluzovat.`, ['excentr.vystrednost']);
      const kolem = o.R - o.e - o.dz / 2;
      if (kolem < 4) add('chyba', `Kolem čepu zbývá v excentru jen ${f(kolem)} mm – zvětšete poloměr nebo zmenšete výstřednost.`, ['excentr.polomer', 'excentr.vystrednost'], nav('excentr.polomer', nahoru(o.e + o.dz / 2 + 4, 0.5), `poloměr ${f(nahoru(o.e + o.dz / 2 + 4, 0.5))} mm`));
      if (o.hc < o.dz / 2 + 3) add('chyba', `Bočnice jsou u čepu nízké (${f(2 * o.hc)} mm) – zvětšete poloměr excentru.`, ['excentr.polomer'], nav('excentr.polomer', nahoru(o.dz / 2 + 3 + o.e + 1.5, 0.5), `poloměr ${f(nahoru(o.dz / 2 + 3 + o.e + 1.5, 0.5))} mm`));
      if (o.L < o.rp + 3) add('chyba', `Vyložení ${f(o.L)} mm je krátké – vybrání pro excentr by zasáhlo do hřbetu.`, ['excentr.vylozeni'], nav('excentr.vylozeni', nahoru(o.rp + 3, 1), `vyložení ${f(nahoru(o.rp + 3, 1))} mm`));
      if (o.wl > 1.6 * (o.R - o.e)) add('chyba', `Páka široká ${f(o.wl)} mm je na excentr moc široká – narážela by do dílce.`, ['excentr.sirkaPaky'], nav('excentr.sirkaPaky', dolu(1.2 * (o.R - o.e), 1), `šířka páky ${f(dolu(1.2 * (o.R - o.e), 1))} mm`));
      if (o.Ll < o.R + o.e + 25) add('chyba', `Páka ${f(o.Ll)} mm je krátká – sotva vyčnívá z excentru.`, ['excentr.paka'], nav('excentr.paka', nahoru(o.R + o.e + 40, 5), `páka ${f(nahoru(o.R + o.e + 40, 5))} mm`));
      if (o.h < o.dSpoj + 6) add('chyba', `Hřbet ${f(o.h)} mm je úzký na šroubky, které spojují půlky.`, ['excentr.vyska'], nav('excentr.vyska', nahoru(o.dSpoj + 8, 1), `hřbet ${f(nahoru(o.dSpoj + 8, 1))} mm`));
      if (t < 4 && o.vp - o.hc < o.r * 2) add('info', 'U tenkého dílce je mezera mezi čelistmi malá – vnitřní zaoblení se zmenší.', ['excentr.kout']);
      if (!o.Lb || !o.Lspoj) add('chyba', 'Na tak tlustou svěrku nejsou běžné šrouby.', ['excentr.stena', 'excentr.tloustkaPaky']);
      if (o.vb < 0.2) add('varovani', `Boční vůle páky ${f(o.vb, 2)} mm je malá – páka může drhnout.`, ['vule.pohyb'], nav('vule.pohyb', 0.4, 'vůle 0,4 mm'));
    }

    if (p.druh === 'klin') {
      if (!S.samosvorny) add('chyba', `Klín ${f(o.al)}° nedrží sám – musí být nejvýš ${f(S.treniU)}° (součet úhlů tření obou ploch).`, ['klin.uhel'], nav('klin.uhel', dolu(0.7 * S.treniU, 0.5), `úhel ${f(dolu(0.7 * S.treniU, 0.5))}°`));
      else if (!S.rezerva) add('varovani', `Klín ${f(o.al)}° drží jen těsně (mez ${f(S.treniU)}°). Při otřesech nebo vlhku se může uvolnit.`, ['klin.uhel'], nav('klin.uhel', dolu(0.7 * S.treniU, 0.5), `úhel ${f(dolu(0.7 * S.treniU, 0.5))}°`));
      if (o.t0 < 5) add('varovani', `Tenký konec klínu jen ${f(o.t0)} mm – s drážkou se snadno ulomí.`, ['klin.konec'], nav('klin.konec', 7, 'tenký konec 7 mm'));
      if (o.T > o.Lk * 0.8) add('varovani', `Klíny jsou skoro stejně krátké jako šířka těla – není do čeho klepnout.`, ['klin.delka', 'klin.sirka'], nav('klin.delka', nahoru(o.T * 1.6, 5), `délka klínu ${f(nahoru(o.T * 1.6, 5))} mm`));
      if (o.h - o.rv < 5) add('chyba', `Hřbet ${f(o.h)} mm je tenký.`, ['klin.hrbet'], nav('klin.hrbet', 12, 'hřbet 12 mm'));
      if (o.hk < 2 * o.gv + 5) add('chyba', `Klín vysoký ${f(o.hk)} mm nemá místo na vodicí drážku.`, ['klin.vyska'], nav('klin.vyska', nahoru(2 * o.gv + 6, 1), `výška klínu ${f(nahoru(2 * o.gv + 6, 1))} mm`));
      if (o.ha < o.gv + 4) add('chyba', `Doraz ${f(o.ha)} mm je na vodicí drážku tenký.`, ['klin.dorazy'], nav('klin.dorazy', nahoru(o.gv + 6, 1), `doraz ${f(nahoru(o.gv + 6, 1))} mm`));
      if (t < 2 * o.rv + 3) add('info', 'Dílec je užší než odlehčení v koutě těla – stojí jen na části plochy.', ['dilec.tloustka']);
    }

    if (p.druh === 'rohy') {
      const c = p.rohy;
      if (o.druh === 'uhelnik') {
        if (o.d > o.S - 6 + 1e-6) add('chyba', `Otvor Ø ${f(o.d)} mm nechává v rameni málo materiálu.`, ['rohy.otvor', 'rohy.uhelnikS'], nav('rohy.uhelnikS', nahoru(o.d + 8, 1), `šířka ramene ${f(nahoru(o.d + 8, 1))} mm`));
        if (o.xo + o.d / 2 + 3 > o.L + 1e-6) add('chyba', `Rameno ${f(o.L)} mm je na otvor krátké.`, ['rohy.rameno'], nav('rohy.rameno', nahoru(o.S + o.d + 8, 1), `rameno ${f(nahoru(o.S + o.d + 8, 1))} mm`));
      } else {
        for (const s of o.sada) {
          const b = s.b;
          if (b.osa < b.tm - 0.05) {
            const st = nahoru(b.tm + 0.5, 0.5);
            add('chyba', `V rohu ${f(s.w)}° zbývá za rámem jen ${f(b.osa)} mm materiálu (potřeba ${f(b.tm)} mm) – zesilte stěnu.`, ['rohy.stena', 'rohy.odlehceni', 'rohy.drazka'], nav('rohy.stena', st, `stěna ${f(st)} mm`)); break;
          }
        }
        if (c.stena < c.drazka + 2.4 - 1e-6) add('chyba', `Stěna ${f(c.stena)} mm je na drážku hlubokou ${f(c.drazka)} mm tenká.`, ['rohy.stena'], nav('rohy.stena', nahoru(c.drazka + 3, 0.5), `stěna ${f(nahoru(c.drazka + 3, 0.5))} mm`));
        if (2 * c.rameno > o.minStrana - 2) add('chyba', `Ramena botek (2 × ${f(c.rameno)} mm) se na straně ${f(o.minStrana)} mm potkají.`, ['rohy.rameno'], nav('rohy.rameno', Math.max(15, dolu(o.minStrana / 2 - 2, 1)), `rameno ${f(Math.max(15, dolu(o.minStrana / 2 - 2, 1)))} mm`));
        const wMin = Math.min(...o.sada.map(s => s.w));
        if (c.listaS * (1 / Math.tan(wMin / 2 * RAD)) * 2 > o.minStrana) add('varovani', `Lišta ${f(c.listaS)} mm je na rám se stranou ${f(o.minStrana)} mm moc široká.`, ['rohy.listaS', 'rohy.a']);
        if (c.osazeni > c.listaS) add('info', 'Osazení pod rámem je širší než lišta – dovnitř rámu bude vyčnívat plocha, na kterou může kapat lepidlo.', ['rohy.osazeni']);
        if (c.odlehceni < 1.5) add('varovani', 'Bez odlehčení v rohu se botka vytlačeným lepidlem přilepí k rámu.', ['rohy.odlehceni'], nav('rohy.odlehceni', 3, 'odlehčení 3 mm'));
        if (c.tvar === 'vlastni' && Math.min(...o.sada.map(s => s.w)) < 50) add('info', 'Ostrý roh – botka po rámu snadno klouže, popruh utahujte pomalu.', ['rohy.uhel']);
      }
    }

    if (p.druh === 'celisti') {
      const c = p.celisti, ve = c.profil === 'v_vodorovne';
      if (c.profil === 'vlastni' && !o.body) add('chyba', 'Obrys nejde přečíst – zadejte aspoň tři body „x y“ oddělené středníkem, čáry se nesmí křížit.', ['celisti.obrys'], nav('celisti.obrys', OBRYS_VZOR, 'ukázkový šestiúhelník'));
      if (/^luzko/.test(c.profil) || c.profil === 'vlastni') {
        if (c.mezera < 0.5) add('chyba', `Mezi čelistmi musí při sevření zbýt mezera (teď ${f(c.mezera)} mm) – jinak dosednou na sebe a dílec nedrží.`, ['celisti.mezera'], nav('celisti.mezera', 2, 'mezera 2 mm'));
        if (o.hl < 1) add('chyba', `Lůžko je hluboké jen ${f(o.hl)} mm – zmenšete mezeru mezi čelistmi.`, ['celisti.mezera'], nav('celisti.mezera', 1, 'mezera 1 mm'));
      }
      if (/^v_/.test(c.profil) && o.gap < 0.5) add('varovani', `Kulatina Ø ${f(t)} mm se ve V ztratí celá – čelisti na sebe dosednou dřív, než ji sevřou.`, ['celisti.hloubkaV', 'dilec.tloustka']);
      if (ve && c.uhelV < 90 - 1e-9) add('chyba', 'Vodorovné V užší než 90° by v tisku převisalo.', ['celisti.uhelV'], nav('celisti.uhelV', 90, 'úhel 90°'));
      if (c.profil === 'schod' && o.gap < 0.5) add('varovani', `Dílec ${f(t)} mm je užší než oba schody – leží na nich, ale čelisti ho nesevřou.`, ['celisti.schodH', 'dilec.tloustka']);
      if (c.profil === 'schod' && c.schodV > o.H - 8) add('chyba', 'Schod sahá skoro k dolní hraně čelisti.', ['celisti.schodV'], nav('celisti.schodV', Math.max(2, dolu(o.H - 8, 1)), `výška schodu ${f(Math.max(2, dolu(o.H - 8, 1)))} mm`));
      if (o.zbyva < 3) {
        const tn = nahoru(o.t - o.zbyva + 4, 1);
        add(o.zbyva < 1.5 ? 'chyba' : 'varovani', `V nejtenčím místě zbývá ${f(o.zbyva)} mm – zesilte čelist.`, ['celisti.tloustka'], nav('celisti.tloustka', tn, `tloušťka ${f(tn)} mm`));
      }
      const sirka = c.profil === 'v_svisle' ? o.sirV : c.profil === 'luzko_svisle' ? 2 * Math.sqrt(Math.max(0, (c.prumer / 2) ** 2 - (o.gap / 2) ** 2)) : c.profil === 'vlastni' && o.ox ? 2 * Math.max(-o.ox[0], o.ox[1]) + 2 * c.vuleObrysu : 0;
      if (sirka > o.W - 8) add('chyba', `Lůžko široké ${f(sirka)} mm se na čelist ${f(o.W)} mm nevejde.`, ['celisti.sirka'], nav('celisti.sirka', nahoru(sirka + 14, 1), `šířka ${f(nahoru(sirka + 14, 1))} mm`));
      const vys = ve ? o.sirV : c.profil === 'luzko_vodorovne' ? c.prumer * (p.diry === 'kruh' ? 1 : 1.25) : 0;
      if (vys > o.H - 6) add('chyba', `Lůžko vysoké ${f(vys)} mm se na čelist ${f(o.H)} mm nevejde.`, ['celisti.vyska'], nav('celisti.vyska', nahoru(vys + 10, 1), `výška ${f(nahoru(vys + 10, 1))} mm`));
      if (!c.lem && !c.magnety) add('varovani', 'Čelist nemá lem ani magnety – ve svěráku nic nedrží, při povolení spadne.', ['celisti.lem', 'celisti.magnety'], nav('celisti.lem', true, 'přidat lem'));
      if (o.mag) {
        if (o.mag.mista.some(([x, z], i) => o.mag.mista.some(([a, b], j) => j > i && Math.hypot(a - x, b - z) < o.mag.d * 1.25 + 2)) || o.H < o.mag.d * S2 + 5 || o.W / 2 - Math.max(...o.mag.mista.map(q => q[0])) < o.mag.d * 0.72 + 1.5)
          add('chyba', `${c.magnetu} magnetů Ø ${f(c.magnetD)} mm se na čelist nevejde.`, ['celisti.magnetu', 'celisti.sirka', 'celisti.vyska'], c.magnetu > 2 ? nav('celisti.magnetu', 2, '2 magnety') : nav('celisti.magnetD', 8, 'magnety Ø 8 mm'));
      }
      if (o.naBok && o.W > 6 * (o.t + o.lz)) add('info', `Čelist se tiskne nastojato (výška ${f(o.W, 0)} mm) – použijte lem (brim) a tiskněte pomaleji.`, ['celisti.sirka']);
    }

    if (p.druh === 'upinka') {
      const c = p.upinka, K = o.K;
      if (c.drazkaB <= c.drazkaA + 2) add('chyba', 'Spodní šířka T-drážky musí být větší než horní – za okraje se kámen opírá.', ['upinka.drazkaB'], nav('upinka.drazkaB', zaokr(c.drazkaA * 1.55, 0), `šířka ${f(zaokr(c.drazkaA * 1.55, 0))} mm`));
      if (o.ks.sn + 1.6 > o.ks.hlB) add('chyba', `Hlava šroubu (${f(K.s)} mm) se do kamene širokého ${f(o.ks.hlB)} mm nevejde – vezměte menší šroub.`, ['kov.velikost', 'upinka.drazkaB']);
      if (o.ks.dn + 1.6 > o.ks.krB) add('chyba', `Šroub Ø ${f(K.d)} mm neprojde krkem kamene (${f(o.ks.krB)} mm) – vezměte menší šroub.`, ['kov.velikost', 'upinka.drazkaA']);
      if (o.nadHlavou < 0.8) add('chyba', `Nad hlavou šroubu zbývá v kameni jen ${f(o.nadHlavou)} mm – drážka je na tenhle šroub mělká.`, ['kov.velikost', 'upinka.drazkaC']);
      if (c.kamen < K.e + 8) add('chyba', `Kámen ${f(c.kamen)} mm je krátký.`, ['upinka.kamen'], nav('upinka.kamen', nahoru(K.e + 12, 1), `délka ${f(nahoru(K.e + 12, 1))} mm`));
      if (o.W - o.dz < 12) add('chyba', `Vedle drážky na šroub zbývá v rameni málo materiálu.`, ['upinka.sirka'], nav('upinka.sirka', nahoru(o.dz + 16, 1), `šířka ${f(nahoru(o.dz + 16, 1))} mm`));
      if (o.a < o.wn + o.dz / 2 + 2) add('chyba', 'Šroub je moc blízko nosu.', ['upinka.sroub'], nav('upinka.sroub', nahoru(o.wn + o.dz / 2 + 4, 1), `šroub ${f(nahoru(o.wn + o.dz / 2 + 4, 1))} mm od nosu`));
      const konec = (o.stupne ? o.L - 5 : o.xo - o.sn / S3 - 3) - o.dz / 2;
      if (o.x1 > konec) add('chyba', 'Podélná drážka v rameni zasahuje do opěry.', ['upinka.posuv', 'upinka.delka'], nav('upinka.delka', nahoru(o.L + o.x1 - konec, 1), `délka ${f(nahoru(o.L + o.x1 - konec, 1))} mm`));
      if (o.stupne) {
        if (c.prvni > t + o.hn + c.stupen + 0.01) add('chyba', `První stupeň ${f(c.prvni)} mm je vyšší než dílec – rameno by stálo našikmo.`, ['upinka.prvni'], nav('upinka.prvni', Math.max(3, dolu(t + o.hn, 1)), `první stupeň ${f(Math.max(3, dolu(t + o.hn, 1)))} mm`));
        if (o.j > c.stupnu) add('chyba', `Opěra je na dílec ${f(t)} mm nízká (nejvyšší stupeň ${f(o.vyskaOpery)} mm).`, ['upinka.stupnu', 'upinka.prvni'], o.j <= 20 && o.a + K.d / 2 + 3 < o.xs ? nav('upinka.stupnu', o.j, `${o.j} stupňů`) : nav('upinka.prvni', dolu(t + o.hn - c.stupen, 1), `první stupeň ${f(dolu(t + o.hn - c.stupen, 1))} mm`));
        if (o.xs < o.a + K.d / 2 + 3) add('chyba', 'Schody opěry sahají až ke šroubu – zvyšte první stupeň nebo prodlužte rameno.', ['upinka.prvni', 'upinka.delka'], nav('upinka.prvni', Math.max(3, dolu(t + o.hn, 1)), `první stupeň ${f(Math.max(3, dolu(t + o.hn, 1)))} mm`));
        if (o.sklon > 4) add('varovani', `Rameno bude nakloněné o ${f(o.sklon)}° – zmenšete výšku stupně.`, ['upinka.stupen'], nav('upinka.stupen', 3, 'stupeň 3 mm'));
      } else {
        if (o.H < o.mn + 0.6 * K.d) add('chyba', `Rameno ${f(o.H)} mm je na matici opěry tenké.`, ['upinka.vyska'], nav('upinka.vyska', nahoru(o.mn + 0.8 * K.d, 1), `výška ${f(nahoru(o.mn + 0.8 * K.d, 1))} mm`));
        if (o.W < o.sn / S3 * 2 + 6) add('chyba', `Rameno ${f(o.W)} mm je na matici opěry úzké.`, ['upinka.sirka'], nav('upinka.sirka', nahoru(o.sn / S3 * 2 + 10, 1), `šířka ${f(nahoru(o.sn / S3 * 2 + 10, 1))} mm`));
        if (o.hop < K.k + 1) add('chyba', `Dílec ${f(t)} mm je nízký – hlava šroubu opěry se pod rameno nevejde.`, ['dilec.tloustka'], nav('dilec.tloustka', nahoru(K.k + 1, 1), `dílec ${f(nahoru(K.k + 1, 1))} mm`));
        if (!o.Lop) add('chyba', `Na dílec ${f(t)} mm je opěrný šroub moc krátký.`, ['dilec.tloustka'], nav('dilec.tloustka', 150, 'dílec 150 mm'));
      }
      if (!o.Lb) add('chyba', 'Upínací šroub by byl delší než 200 mm.', ['dilec.tloustka'], nav('dilec.tloustka', Math.max(1, dolu(t - (o.vrch - o.zHlava - 200) - 1, 1)), `dílec ${f(Math.max(1, dolu(t - (o.vrch - o.zHlava - 200) - 1, 1)))} mm`));
      if (S.podil < 0.5) add('info', `Šroub je blíž k opěře než k dílci – na dílec jde jen ${f(100 * S.podil, 0)} % síly. Posuňte ho blíž k dílci.`, ['upinka.sroub']);
    }

    // síly
    if (S.Fmax !== null && p.druh !== 'celisti') {
      if (S.F > S.Fmax) add('varovani', `Zadaná síla ${f(S.F, 0)} N je víc než doporučená nejvyšší ${f(S.Fdop, 0)} N (nejslabší místo: ${S.slabe.nazev}).`, ['sily.sila'], nav('sily.sila', Math.max(5, S.Fdop), `síla ${f(Math.max(5, S.Fdop), 0)} N`));
      if (S.Fdop < 5) add('chyba', `Díl je příliš slabý (unese jen ${f(S.Fmax, 1)} N).`, [p.druh === 'c' ? 'c.vyska' : p.druh === 'excentr' ? 'excentr.vyska' : p.druh === 'klin' ? 'klin.hrbet' : 'upinka.vyska']);
    }
    // podložka
    for (const [n, x, y, z] of rozmeryDilu(p, o)) {
      const X = p.tisk.podlozkaX - 4, Y = p.tisk.podlozkaY - 4;
      if (!((x <= X && y <= Y) || (x <= Y && y <= X)) || z > p.tisk.podlozkaZ) add('varovani', `${n} (${f(x, 0)} × ${f(y, 0)} × ${f(z, 0)} mm) se nevejde do tiskárny ${f(p.tisk.podlozkaX, 0)} × ${f(p.tisk.podlozkaY, 0)} × ${f(p.tisk.podlozkaZ, 0)} mm.`,
        [{ c: 'c.rozevreni', excentr: 'excentr.paka', klin: 'dilec.tloustka', rohy: 'rohy.rameno', celisti: 'celisti.sirka', upinka: 'upinka.delka' }[p.druh]]);
    }
    if (p.druh === 'excentr' && S.FzRuky > S.Fmax) add('info', `Rukou jde tělo přetížit: na konec páky tlačte nejvýš ${f(S.rukaDop, 0)} N (asi ${f(S.rukaDop / 9.81)} kg), zadáno je ${f(p.sily.ruka, 0)} N.`, ['sily.ruka']);
    if (p.druh === 'klin' && S.FzUderu > S.Fmax) add('info', `Klepnutím jde tělo přetížit: na klín tlačte nejvýš ${f(S.uderDop, 0)} N, zadáno je ${f(p.sily.uder, 0)} N.`, ['sily.uder']);
    if (p.diry === 'kruh' && p.druh === 'c') add('info', 'Kruhové vodorovné díry mají strop, který v tisku převisá – kapka se vytiskne lépe.', []);
    if (p.tisk.uhel > 50) add('info', `Povolený převis ${f(p.tisk.uhel, 0)}° – díly jsou navržené na 45°.`, ['tisk.uhel']);
    return H;
  }

  /* ---------------- kalibrace ---------------- */
  /** Řady vzorků podle druhu; hodnoty = vůle, krok kolem současné. */
  function kalibrace(p) {
    const k = p.tisk.krokKalibrace, rada = pole => { const z = G.vezmi(p, pole), [a, b] = MEZE[pole]; return [-2, -1, 0, 1, 2].map(i => zaokr(Math.min(b, Math.max(a, z + i * k)))); };
    const R = [], j = 'mm vůle';
    const matice = () => R.push({ id: 'matice', nazev: 'Kapsa na matici', hodnoty: rada('vule.matice'), jednotka: j, pole: 'vule.matice', navod: 'Nejtěsnější kapsa, do které matici zatlačíte prstem a neprotáčí se.' });
    const dira = () => R.push({ id: 'dira', nazev: 'Otvor na šroub', hodnoty: rada('vule.dira'), jednotka: j, pole: 'vule.dira', navod: 'Nejtěsnější otvor, kterým šroub volně projde.' });
    if (p.druh === 'c' && p.c.sroub === 'tisk') R.push({ id: 'zavit', nazev: 'Tištěný závit', hodnoty: rada('vule.zavit').map(x => Math.max(0.1, x)), jednotka: j, pole: 'vule.zavit', navod: 'Nejtěsnější závit, kterým zkušební šroub projde rukou bez skřípání.' });
    else if (p.druh === 'c' || p.druh === 'upinka') { matice(); dira(); }
    if (p.druh === 'excentr') dira();
    if (p.druh === 'celisti' && p.celisti.magnety) R.push({ id: 'magnet', nazev: 'Kapsa na magnet', hodnoty: rada('vule.magnet'), jednotka: j, pole: 'vule.magnet', navod: 'Kapsa, do které magnet zatlačíte a sám nevypadne.' });
    return R;
  }

  /* ---------------- kusovník a odhady ---------------- */
  function kusovnik(p, model) {
    const o = odvozene(p), r = [], ks = p.tisk.sady, K = o.K, nak = (nazev, n, pozn) => r.push({ druh: 'nakup', nazev, ks: n * ks, pozn });
    if (model) for (const d of model.dily) r.push({ druh: 'tisk', nazev: d.nazev, ks: d.ks * ks, d, pozn: d.pozn || '' });
    if (p.druh === 'c' && K) {
      nak(`Šroub ${K.nazev} × ${o.Lb || '?'} se závitem po hlavu`, 1, 'DIN 933, šestihranná hlava');
      nak(`Matice ${K.nazev}`, 3, 'v rámu, pod hlavicí a v patce (DIN 934)');
      nak('Lepidlo na závity', 1, 'kapka na matici v patce');
    }
    if (p.druh === 'c') nak('Kousek filamentu 1,75 mm', 1, 'pojistka patky');
    if (p.druh === 'excentr') {
      nak(`Šroub ${K.nazev} × ${o.Lb || '?'}`, 1, 'čep páky'); nak(`Pojistná matice ${K.nazev}`, 1, 'dotáhnout jen tak, aby šla páka otáčet');
      nak(`Šroub M5 × ${o.Lspoj || '?'}`, 2, 'spojení půlek'); nak('Matice M5 a dvě podložky', 2, '');
    }
    if (p.druh === 'rohy' && o.druh === 'popruh') nak(`Popruh s přezkou, šířka ${fmt(p.rohy.popruhS, 0)} mm`, 1, `aspoň ${fmt(nahoru(o.popruh / 1000 + 0.3, 0.1), 1)} m`);
    if (p.druh === 'celisti' && o.mag) nak(`Magnet Ø ${fmt(p.celisti.magnetD, 1)} × ${fmt(p.celisti.magnetV, 1)} mm`, 2 * o.mag.mista.length, 'zalepit, pozor na polaritu');
    if (p.druh === 'upinka') {
      nak(`Šroub ${K.nazev} × ${o.Lb || '?'}`, 1, 'hlavou do kamene'); nak(`Matice a velká podložka ${K.nazev}`, 1, 'na rameno');
      if (!o.stupne) nak(`Šroub ${K.nazev} × ${o.Lop || '?'} a matice`, 1, 'opěra, hlava stojí na stole');
    }
    return r;
  }
  function odhadSlicer(dily, p) {
    const mat = material(p), sady = p.tisk.sady, vypln = p.tisk.vypln / 100, stopa = 0.45;
    let V = 0, Vp = 0, n = 0;
    for (const d of dily) {
      const sk = Math.min(d.objem, (d.plocha || 0) * p.tisk.steny * stopa), k = (d.ks || 1) * sady;
      V += k * (sk + (d.objem - sk) * vypln); Vp += k * d.objem; n += k;
    }
    return Object.assign(G.odhadTisku(V, mat.hustota, { dilu: n }), { V, dilu: n, gPlny: G.odhadTisku(Vp, mat.hustota).g });
  }
  function popis(p) {
    const o = odvozene(p), f = x => fmt(x, 1), n = NAZVY.druh[p.druh];
    if (p.druh === 'c') return `${n} · rozevření ${f(o.G)} · vyložení ${f(o.L)} mm · ${o.K ? o.K.nazev : 'závit Ø ' + f(o.D)}`;
    if (p.druh === 'excentr') return `${n} · dílec ${f(o.t)} mm · R ${f(o.R)}, výstřednost ${f(o.e)} mm`;
    if (p.druh === 'klin') return `${n} · dílec ${f(o.t)} mm · klín ${f(o.al)}°`;
    if (p.druh === 'rohy') return `${n} · ${o.druh === 'uhelnik' ? 'úhelník ' + f(o.L) + ' mm' : o.uhly.length + ' botek'}`;
    if (p.druh === 'celisti') return `${n} · ${f(o.W)} × ${f(o.H)} mm · ${NAZVY.profil[o.profil]}`;
    return `${n} · délka ${f(o.L)} mm · ${o.K.nazev}`;
  }

  const TYP = 'sverky';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Svěrky a upínky');

  const API = {
    AKTUALIZACE, KOV, DELKY, MATERIALY, BARVY, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, OBRYS_VZOR, RAD, S3,
    normalizuj, predvolba, kov, delkaSroubu, odvozene, odvBotka, ctiObrys, material, plnost, napetiHrbet, momentSroubu, sily, kontroly, kalibrace, rozmeryDilu,
    kusovnik, odhadSlicer, popis, ulozProjekt, nactiProjekt, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt,
  };
  API.postav = (w, p, volby) => (uzel ? require('./stavba.js') : window.SVRK_STAVBA).postav(w, p, volby, API);
  if (uzel) module.exports = API; else window.SVRK = API;
})();
