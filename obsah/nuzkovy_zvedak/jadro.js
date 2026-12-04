/* Nůžkové zvedáky – jádro generátoru (bez DOM a bez three.js, spustitelné v node).

   Mechanismus: n článků (stupňů) nůžek, každé rameno má tři otvory – konce ve vzdálenosti L (rozteč) a střed L/2.
   V rovině nůžek (x podél posuvu, z ve směru zdvihu): pevné klouby vlevo (x = 0), kluzné vpravo (x = c = L·cos θ).
     článek k: rameno A_k (vrstva 0, vnější) z (0, z_{k−1}) do (c, z_k), rameno B_k (vrstva 1, vnitřní) z (c, z_{k−1}) do (0, z_k),
               střední kloub (c/2, z_{k−1} + s/2), s = L·sin θ, z_k = z₀ + k·s.
   Dole: A₁ pevný kloub ve stěně spodní desky, B₁ kluzný (drážka / kolečko / kluzák). Nahoře: B_n pevný, A_n kluzný v horní desce.
   Výška: h(x) = h₀ + n·√(L² − x²), x = posuv kluzného konce (vzdálenost kloubů dole), θ = arccos(x / L), h₀ = 2·(deska + osa).
   Síla na pohon (virtuální práce, bez tření): F = W·|dh/dx| = n·W / tan θ – největší ve spodní poloze.

   Druhy: stolek (dvě rovnoběžné nůžky, desky se stěnami, příčné osy, pohon), rameno (výsuvné, jedna rovina ve vidlicích, lazy tongs),
   par (modul – jen ramena a čepy), kalibrace (vůle kloubu a drážky).
   Rozměry šroubů, matic, tyčí, materiálů a součinitele tření jsou typické – ověřit (12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt, kopie = G.kopie;
  const RAD = Math.PI / 180, GRAV = 9.81;

  /* ---------------- tabulky (typické – ověřit, 12/2026) ---------------- */
  /** Tisk: hustota g/cm³, modul pružnosti E (MPa), pevnost v ohybu (MPa) tištěného dílu, přípustné přetvoření pružných dílů (%). */
  const MATERIALY = {
    PETG: { nazev: 'PETG', hustota: 1.27, E: 2000, pevnost: 45, eps: 4 },
    PLA: { nazev: 'PLA', hustota: 1.24, E: 3300, pevnost: 50, eps: 2.5 },
    ABS: { nazev: 'ABS', hustota: 1.04, E: 2000, pevnost: 38, eps: 3 },
    ASA: { nazev: 'ASA', hustota: 1.07, E: 2000, pevnost: 40, eps: 3 },
    PA: { nazev: 'PA (nylon)', hustota: 1.14, E: 1400, pevnost: 48, eps: 6 },
  };
  /** Výroba ramen a desek bez 3D tiskárny (typické – ověřit, 12/2026). */
  const VYROBA = {
    tisk: { nazev: '3D tisk' },
    preklizka: { nazev: 'překližka', hustota: 0.65, E: 7000, pevnost: 35, sirka: 20, tloustka: 6, deska: 9, sroub: 'M5', kov: false },
    hlinik: { nazev: 'hliník – plochá tyč', hustota: 2.7, E: 69000, pevnost: 120, sirka: 20, tloustka: 3, deska: 4, sroub: 'M5', kov: true },
  };
  /** Šrouby kloubů M3–M6: průměr, vrták ISO 273 střední, podložka DIN 125 (tl., Ø), pojistná matice DIN 985 (výška), klíč, hlava ISO 7380 (Ø, výška). */
  const SROUBY = {
    M3: { d: 3, vrtak: 3.4, podlozka: 0.5, podlozkaD: 7, pojistna: 4.0, s: 5.5, hlava: { D: 5.7, k: 1.65 } },
    M4: { d: 4, vrtak: 4.5, podlozka: 0.8, podlozkaD: 9, pojistna: 5.0, s: 7, hlava: { D: 7.6, k: 2.2 } },
    M5: { d: 5, vrtak: 5.5, podlozka: 1.0, podlozkaD: 10, pojistna: 5.0, s: 8, hlava: { D: 9.5, k: 2.75 } },
    M6: { d: 6, vrtak: 6.6, podlozka: 1.6, podlozkaD: 12, pojistna: 6.0, s: 10, hlava: { D: 10.5, k: 3.3 } },
  };
  const DELKY_SROUBU = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80];
  const delkaSroubu = L => DELKY_SROUBU.find(x => x >= L - 0.3) || Math.ceil(L / 5) * 5;
  /** Závitové tyče pohonu (DIN 976) a matice ISO 4032: d, stoupání P, klíč s, výška m. Tištěná tyč: lichoběžníkový profil, boky 50° (tisk bez podpor). */
  const TYCE = {
    M6: { d: 6, P: 1.0, s: 10, m: 5.2 },
    M8: { d: 8, P: 1.25, s: 13, m: 6.8 },
    M10: { d: 10, P: 1.5, s: 16, m: 8.4 },
  };
  /** Součinitel tření v závitu / v drážce (typické – ověřit, 12/2026). */
  const TRENI = { zavit: { kov: 0.18, tisk: 0.25 }, drazka: 0.3, kluzak: 0.2, kolecko: 0.03, podlozka: 0.15 };

  const NAZVY = {
    druh: { stolek: 'zvedací stolek', rameno: 'výsuvné nůžkové rameno', par: 'pár nůžek (modul)', kalibrace: 'kalibrace kloubu a vedení' },
    vedeni: { drazka: 'čep v drážce', kolecko: 'kolečko', kluzak: 'kluzák v drážce' },
    klouby: { cep: 'zacvakávací čepy', sroub: 'šrouby s pojistnou maticí' },
    pohon: { sroub: 'závitová tyč s klikou', paka: 'ruční táhlo s hřebínkem', pruzina: 'pružina / plynová vzpěra (výpočet)' },
  };

  const VYCHOZI = {
    verze: 1, nazev: 'Laboratorní stolek', druh: 'stolek', diry: 'kapka',
    zdvih: { min: 50, max: 150, auto: true },
    clanky: 2,
    ramena: { delka: 74, sirka: 10, tloustka: 4, mezera: 0.4 },
    plosina: { sirka: 100, delka: 100, tloustka: 4, roztec: 66 },
    ulozeni: { vedeni: 'drazka', vyska: 7, stena: 4 },
    klouby: { typ: 'sroub', cep: 5, sroub: 'M4', vule: 0.3 },
    pohon: { typ: 'sroub', tyc: 'M8', prumer: 12, stoupani: 3, klika: 35, treni: 0.18, aretace: true, zub: 3 },
    zatizeni: { hmotnost: 2, vyska: 30 },
    mech: { uhelMax: 60, rezerva: 0.5 },
    sestaveni: { poloha: 0.5 },
    tisk: { material: 'PETG', vrstva: 0.2, uhel: 45, podlozkaX: 220, podlozkaY: 220, vuleDrazky: 0.4, krok: 0.1, kalibrace: false },
    vyroba: { material: 'tisk', format: 'A4' },
  };
  const MEZE = {
    'zdvih.min': [5, 2000], 'zdvih.max': [10, 3000], clanky: [1, 6, true],
    'ramena.delka': [25, 600], 'ramena.sirka': [6, 40], 'ramena.tloustka': [2, 15], 'ramena.mezera': [0, 2],
    'plosina.sirka': [30, 600], 'plosina.delka': [30, 800], 'plosina.tloustka': [2, 20], 'plosina.roztec': [15, 560],
    'ulozeni.vyska': [3, 40], 'ulozeni.stena': [2, 12],
    'klouby.cep': [3, 10], 'klouby.vule': [-0.1, 1],
    'pohon.prumer': [8, 24], 'pohon.stoupani': [2, 6], 'pohon.klika': [15, 120], 'pohon.treni': [0.03, 0.6], 'pohon.zub': [2, 8],
    'zatizeni.hmotnost': [0, 500], 'zatizeni.vyska': [0, 1000],
    'mech.uhelMax': [30, 80], 'mech.rezerva': [0, 3],
    'sestaveni.poloha': [0, 1],
    'tisk.vrstva': [0.05, 0.5], 'tisk.uhel': [20, 75], 'tisk.podlozkaX': [80, 1000], 'tisk.podlozkaY': [80, 1000],
    'tisk.vuleDrazky': [0, 1.5], 'tisk.krok': [0.02, 0.3],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), diry: ['kapka', 'kruh'], 'ulozeni.vedeni': Object.keys(NAZVY.vedeni), 'klouby.typ': Object.keys(NAZVY.klouby),
    'klouby.sroub': Object.keys(SROUBY), 'pohon.typ': Object.keys(NAZVY.pohon), 'pohon.tyc': Object.keys(TYCE).concat(['tisteny']),
    'tisk.material': Object.keys(MATERIALY), 'vyroba.material': Object.keys(VYROBA), 'vyroba.format': ['A4', 'A3'],
  };

  /** Předvolby: druhy (dlaždice, první skupina), pak typické použití – odchylky od výchozího projektu. */
  const PREDVOLBY = [
    { id: 'stolek', skupina: 'druh', nazev: 'Laboratorní stolek 100 × 100', popis: 'zdvih 50–150 mm, 2 články, závitová tyč M8 s klikou', p: {} },
    { id: 'rameno', skupina: 'druh', nazev: 'Výsuvné rameno, 4 články', popis: 'lazy tongs ke zdi – výsuv 85–300 mm, vidlice na obou koncích',
      p: { nazev: 'Výsuvné rameno', druh: 'rameno', clanky: 4, zdvih: { min: 85, max: 300 }, ramena: { delka: 90, sirka: 12, tloustka: 4 }, zatizeni: { hmotnost: 0.5, vyska: 0 },
        plosina: { sirka: 50, delka: 110, tloustka: 5 }, ulozeni: { vyska: 8 }, mech: { uhelMax: 60 } } },
    { id: 'par', skupina: 'druh', nazev: 'Pár nůžek (modul)', popis: 'jen ramena a čepy – do modelu nebo hračky', p: { nazev: 'Nůžky – modul', druh: 'par', clanky: 1, zdvih: { min: 12, max: 50 }, ramena: { delka: 60, sirka: 8, tloustka: 3 }, klouby: { typ: 'cep', cep: 4 } } },
    { id: 'kalibrace', skupina: 'druh', nazev: 'Kalibrace kloubu a vedení', popis: 'destička s 5 vůlemi otvoru, stěna s 5 drážkami, zkušební čep a kluzák', p: { nazev: 'Kalibrace', druh: 'kalibrace' } },
    { id: 'a5', nazev: 'Malý zvedák A5', popis: 'plošina 210 × 148, zdvih 75–200 mm, 3 články, M10',
      p: { nazev: 'Zvedák A5', clanky: 3, zdvih: { min: 75, max: 200 }, ramena: { sirka: 14, tloustka: 5 }, plosina: { sirka: 148, delka: 210, tloustka: 5, roztec: 110 },
        ulozeni: { vyska: 9, stena: 5 }, klouby: { sroub: 'M5' }, pohon: { tyc: 'M10', klika: 45 }, zatizeni: { hmotnost: 4 } } },
    { id: 'foto', nazev: 'Zvedák pro fotografii', popis: 'plošina 120 × 120, zdvih 60–130 mm, kolečka, tištěný závit',
      p: { nazev: 'Foto zvedák', clanky: 2, zdvih: { min: 60, max: 130 }, plosina: { sirka: 120, delka: 120, roztec: 84 }, ulozeni: { vedeni: 'kolecko', vyska: 8 }, pohon: { tyc: 'tisteny', prumer: 12, stoupani: 3, treni: 0.25 }, zatizeni: { hmotnost: 1 } } },
    { id: 'paka', nazev: 'Stolek s táhlem a hřebínkem', popis: 'rychlé přestavení rukou, západka drží výšku',
      p: { nazev: 'Stolek s hřebínkem', zdvih: { min: 70, max: 150 }, pohon: { typ: 'paka', aretace: true, zub: 3 }, ulozeni: { vedeni: 'kluzak' } } },
    { id: 'model', nazev: 'Model – 1 pár na čepech', popis: 'jeden článek pro hračku, zacvakávací čepy',
      p: { nazev: 'Model nůžek', druh: 'par', clanky: 1, zdvih: { min: 10, max: 45 }, ramena: { delka: 50, sirka: 8, tloustka: 3 }, klouby: { typ: 'cep', cep: 4 } } },
    { id: 'preklizka', nazev: 'Stolek z překližky', popis: 'bez 3D tiskárny – šablona 1:1, šrouby M5, závitové tyče',
      p: { nazev: 'Stolek z překližky', vyroba: { material: 'preklizka' }, ramena: { sirka: 20, tloustka: 6, mezera: 1 }, zdvih: { min: 90, max: 220 }, plosina: { sirka: 160, delka: 160, tloustka: 9, roztec: 110 },
        ulozeni: { vyska: 14, stena: 9 }, klouby: { typ: 'sroub', sroub: 'M5' }, pohon: { tyc: 'M10', klika: 45 }, zatizeni: { hmotnost: 8 } } },
  ];

  /* ---------------- normalizace ---------------- */
  function normalizuj(vstup) {
    const r = G.normalizuj(vstup, { VYCHOZI, MEZE, VYCTY });
    const p = r.p;
    if (p.zdvih.min > p.zdvih.max) { const x = p.zdvih.min; p.zdvih.min = p.zdvih.max; p.zdvih.max = x; }
    if (p.zdvih.max - p.zdvih.min < 2) p.zdvih.max = p.zdvih.min + 2;
    if (p.vyroba.material !== 'tisk') p.klouby.typ = 'sroub';
    return r;
  }
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    return normalizuj(G.slij(kopie(VYCHOZI), v.p)).p;
  }
  /** Materiál výroby: typické rozměry ramen a desek, klouby na šrouby. */
  function nastavMaterial(q, id) {
    const m = VYROBA[id]; if (!m) return;
    q.vyroba.material = id;
    if (id === 'tisk') { q.ramena.sirka = VYCHOZI.ramena.sirka; q.ramena.tloustka = VYCHOZI.ramena.tloustka; q.ramena.mezera = VYCHOZI.ramena.mezera; q.plosina.tloustka = VYCHOZI.plosina.tloustka; q.ulozeni.stena = VYCHOZI.ulozeni.stena; return; }
    q.ramena.sirka = m.sirka; q.ramena.tloustka = m.tloustka; q.ramena.mezera = 1; q.plosina.tloustka = m.deska; q.ulozeni.stena = m.kov ? 3 : m.deska;
    q.klouby.typ = 'sroub'; q.klouby.sroub = m.sroub; q.ulozeni.vyska = Math.max(q.ulozeni.vyska, m.sirka / 2 + 3);
  }

  /* ---------------- odvozené rozměry ---------------- */
  const prumerZavitu = T => T.d - 0.6495 * T.P;
  /** Tyč pohonu: kovová M6–M10, nebo tištěná (d, P podle parametrů). */
  function tycPohonu(p) {
    if (p.pohon.tyc === 'tisteny') {
      const d = p.pohon.prumer, P = p.pohon.stoupani, s = Math.ceil(d * 1.5 + 4);
      return { tisteny: true, d, P, d2: d - 0.5 * 0.45 * P, s, m: Math.max(10, Math.ceil(1.6 * d)), bok: 50, h: 0.45 * P };
    }
    const T = TYCE[p.pohon.tyc];
    return { tisteny: false, d: T.d, P: T.P, d2: prumerZavitu(T), s: T.s, m: T.m, bok: 30, h: 0.6134 * T.P };
  }
  function rozmery(p) {
    const druh = p.druh, n = p.clanky, r = p.ramena;
    const o = { druh, n, w: r.sirka, t: r.tloustka, g: r.mezera, tD: p.plosina.tloustka, a: p.ulozeni.vyska, tw: p.ulozeni.stena, vedeni: p.ulozeni.vedeni };
    o.vyr = p.vyroba.material !== 'tisk';
    o.mat = o.vyr ? VYROBA[p.vyroba.material] : MATERIALY[p.tisk.material];
    o.zac = p.klouby.typ === 'cep' && !o.vyr;
    o.S = SROUBY[p.klouby.sroub];
    o.d = o.zac ? p.klouby.cep : o.S.d;
    o.v = o.vyr ? o.S.vrtak - o.S.d : p.klouby.vule;
    o.dh = Math.round((o.d + o.v) * 100) / 100;          // otvor kloubu (rameno, stěna, rozpěrka)
    o.vD = p.tisk.vuleDrazky;
    o.planes = druh === 'stolek' ? [-1, 1] : [0];        // znaménka rovin nůžek (y = s·b/2)
    o.b = druh === 'stolek' ? p.plosina.roztec : 0;
    o.desky = druh === 'stolek' || druh === 'rameno';
    o.vidlice = druh === 'rameno';                        // stěny po obou stranách roviny
    o.h0 = o.desky ? 2 * (o.tD + o.a) : 0;
    o.zp0 = o.desky ? o.tD + o.a : 0;                    // osa dolních kloubů nad stolem
    // rozpěrky a trubky na osách: vnější Ø
    o.Dt = Math.round((o.dh + 2 * Math.max(1.6, 0.35 * o.d)) * 10) / 10;
    o.rt = o.Dt / 2;
    // kluzák do drážky: blok s otvorem
    o.kluzak = { l: Math.max(2.4 * o.dh, 10), h: o.dh + 2 * Math.max(2, 0.4 * o.d), tl: o.tw + 0.5 };
    o.kolo = { R: o.a, sirka: o.t };
    // zacvakávací čep
    const rp = o.d / 2;
    o.cep = { r: rp, Rh: 0.8 * o.d, hh: Math.max(1.6, 0.35 * o.d), c: 0.65 * rp, lip: Math.min(0.6, Math.max(0.3, 0.09 * o.d)), ledge: 2 };
    o.cep.lb = o.cep.lip + 0.45 * rp;
    o.cep.ws = 2 * (rp + o.cep.lip - o.dh / 2) + 0.4;
    o.cep.ls = Math.min(9, Math.max(4, 1.4 * o.d)) + o.cep.lb;
    // přesah kloubů mezi rameny: vně (hlava čepu / šroubu s podložkou) a uvnitř (ozuby / matice s koncem šroubu)
    o.presah = o.zac ? { ven: o.cep.hh, dovnitr: o.cep.lb + 0.25, r: Math.max(o.cep.Rh, o.cep.r + o.cep.lip) }
      : { ven: o.S.podlozka + o.S.hlava.k, dovnitr: o.S.podlozka + o.S.pojistna + 1.5, r: Math.max(o.S.podlozkaD, o.S.hlava.D, o.S.s * 2 / Math.sqrt(3)) / 2 };
    o.gw0 = Math.max(o.g, o.presah.ven + 0.3);       // mezera vnější vrstva → stěna
    o.gw1 = Math.max(o.g, o.presah.dovnitr + 0.3);   // vidlice: vnitřní vrstva → protější stěna
    // pohon
    o.pohon = o.druh === 'stolek' ? p.pohon.typ : null;
    if (o.pohon) {
      const T = tycPohonu(p);
      o.tyc = T;
      o.e = T.s * 2 / Math.sqrt(3);                       // matice přes rohy
      if (o.pohon === 'sroub') {
        o.zr = o.dh / 2 + 1.6 + o.e / 2;                  // osa tyče nad osou kluzné osy
        o.nosic = { cx: Math.max(T.m + 6, 16), cy: T.s + 6, dol: o.dh / 2 + 2.4, hor: o.zr + o.e / 2 + 1.6 };
      } else {
        o.tah = { h: Math.max(10, o.d + 5), tl: 5, zub: p.pohon.zub };
        o.zr = o.dh / 2 + 2 + o.tah.h / 2 + 1;
        o.nosic = { cx: 18, cy: o.tah.tl + 8, dol: o.dh / 2 + 2.4, hor: o.zr + o.tah.h / 2 + 2 };
      }
    }
    return o;
  }

  /* ---------------- kinematika ---------------- */
  /** Úhel θ (rad) pro výšku/výsuv h; null = mimo dosah. */
  function thetaZVysky(o, h) {
    const s = (h - o.h0) / (o.n * o.L);
    if (!(s >= 0 && s <= 1)) return null;
    return Math.asin(s);
  }
  /** Výška h(x) pro posuv x kluzného konce. */
  const vyskaZPosuvu = (o, x) => o.h0 + o.n * Math.sqrt(Math.max(0, o.L * o.L - x * x));
  const vyskaZUhlu = (o, th) => o.h0 + o.n * o.L * Math.sin(th);
  /** Poloha 0 (složeno) … 1 (rozloženo) → θ; lineárně v posuvu x (jako šroub). */
  function thetaZPolohy(o, f) {
    const x = o.xMax - Math.max(0, Math.min(1, f)) * (o.xMax - o.xMin);
    return Math.acos(Math.max(-1, Math.min(1, x / o.L)));
  }
  /** Klouby v rovině nůžek pro úhel θ: {c, s, z[], L:[{x,z}], P:[{x,z}], S:[{x,z}], ramena:[{vrstva, a, b, k, typ}]}. */
  function klouby(o, th) {
    const c = o.L * Math.cos(th), s = o.L * Math.sin(th), z = [];
    for (let k = 0; k <= o.n; k++) z.push(o.zp0 + k * s);
    const ramena = [];
    for (let k = 1; k <= o.n; k++) {
      ramena.push({ typ: 'A', k, vrstva: 0, a: [0, z[k - 1]], b: [c, z[k]] });
      ramena.push({ typ: 'B', k, vrstva: 1, a: [c, z[k - 1]], b: [0, z[k]] });
    }
    const stredy = []; for (let k = 1; k <= o.n; k++) stredy.push([c / 2, z[k - 1] + s / 2]);
    return { th, c, s, z, ramena, stredy, H: o.n * s, h: o.h0 + o.n * s };
  }

  /* ---------------- srážky ---------------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = a => Math.hypot(a[0], a[1]);
  function bodUsecka(q, a, b) {
    const ab = sub(b, a), l2 = dot(ab, ab), s = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(q, a), ab) / l2)) : 0;
    return len(sub(q, [a[0] + ab[0] * s, a[1] + ab[1] * s]));
  }
  function usecky(a, b, c, d) {
    const cr = (u, v) => u[0] * v[1] - u[1] * v[0], r = sub(b, a), s = sub(d, c), den = cr(r, s);
    if (Math.abs(den) > 1e-12) { const tt = cr(sub(c, a), s) / den, uu = cr(sub(c, a), r) / den; if (tt >= 0 && tt <= 1 && uu >= 0 && uu <= 1) return 0; }
    return Math.min(bodUsecka(a, c, d), bodUsecka(b, c, d), bodUsecka(c, a, b), bodUsecka(d, a, b));
  }
  /** Prvky na koncových kloubech podle druhu a vedení: {kde, x, z, r, vrstva} (vrstva 'vnitrni' = mezi rovinami u stolku). */
  function koncovePrvky(o, K) {
    const out = [], zt = K.z[o.n], z0 = K.z[0], c = K.c;
    if (!o.desky) return out;
    const vnitrni = o.druh === 'stolek', kolo = o.vedeni === 'kolecko';
    // dole pevný: A₁ ve vrstvě 0; vrstva 1 = trubka (stolek, vnitřní) / rozpěrka (rameno)
    out.push({ kde: 'dole pevný', x: 0, z: z0, r: vnitrni ? o.rt : o.rt, vrstva: 1, vnitrni });
    // dole kluzný: B₁ ve vrstvě 1; vrstva 0 = rozpěrka / kolečko
    out.push({ kde: 'dole kluzný', x: c, z: z0, r: kolo ? o.kolo.R : o.rt, vrstva: 0 });
    // nahoře pevný: B_n ve vrstvě 1; vrstva 0 = rozpěrka
    out.push({ kde: 'nahoře pevný', x: 0, z: zt, r: o.rt, vrstva: 0 });
    // nahoře kluzný: A_n ve vrstvě 0; vrstva 1 = trubka / rozpěrka / kolečko
    out.push({ kde: 'nahoře kluzný', x: c, z: zt, r: kolo ? o.kolo.R : o.rt, vrstva: 1, vnitrni: vnitrni && !kolo });
    return out;
  }
  /** Výška stěny nad osou kloubu (horní okraj drážky / otvoru + lem). */
  function stenaNadOsou(o) {
    const hs = vyskaDrazky(o);
    return Math.max(hs / 2 + o.tw / 2, o.dh / 2 * Math.SQRT2) + 2;
  }
  function vyskaDrazky(o) { return o.vedeni === 'kluzak' ? o.kluzak.h + o.vD : o.vedeni === 'kolecko' ? o.dh + 2 : o.dh + o.vD; }
  /** Seznam srážek pro úhel θ (rad); delta = bezpečná mezera. */
  function kolize(o, th, delta) {
    const K = klouby(o, th), out = [], w = o.w;
    if (delta === undefined) delta = o.rezerva;
    // ramena téže vrstvy (pouzdra šířky w)
    for (let i = 0; i < K.ramena.length; i++) for (let j = i + 1; j < K.ramena.length; j++) {
      const a = K.ramena[i], b = K.ramena[j];
      if (a.vrstva !== b.vrstva) continue;
      if (usecky(a.a, a.b, b.a, b.b) < w + delta) { const ja = a.typ + a.k, jb = b.typ + b.k; out.push({ druh: 'ramena', text: `ramena ${ja} a ${jb} se dotknou` }); }
    }
    // prvky koncových kloubů proti ramenům své vrstvy
    const kp = koncovePrvky(o, K);
    for (const q of kp) for (const a of K.ramena) {
      if (a.vrstva !== q.vrstva) continue;
      if (bodUsecka([q.x, q.z], a.a, a.b) < q.r + w / 2 + delta) { const ja = a.typ + a.k; out.push({ druh: 'konec', text: `${q.kde} kloub (Ø ${fmt(2 * q.r, 1)}) narazí do ramene ${ja}` }); }
    }
    // klouby mezi rameny (hlava / matice) proti rozpěrkám, kolečkům a trubkám koncových kloubů
    const vn = K.stredy.slice();
    for (let k2 = 1; k2 < o.n; k2++) vn.push([0, K.z[k2]], [K.c, K.z[k2]]);
    for (const q of kp) for (const J of vn) {
      if (Math.hypot(J[0] - q.x, J[1] - q.z) < q.r + o.presah.r + delta) out.push({ druh: 'kloub', text: `kloub ramen (Ø ${fmt(2 * o.presah.r, 1)}) narazí do ${q.r === o.rt ? 'rozpěrky' : 'kolečka'} – ${q.kde}` });
    }
    if (o.desky) {
      // stěny spodní a horní desky jsou v téže rovině
      const sn = stenaNadOsou(o);
      if (K.H < 2 * sn + delta) out.push({ druh: 'steny', text: `stěny spodní a horní desky se srazí (mezera ${fmt(K.H - 2 * sn, 1)} mm)` });
    }
    if (o.druh === 'stolek') {
      const zt = K.z[o.n] - K.z[0];
      // trubky os mezi rovinami: dole pevná (0) a kluzná (c), nahoře pevná a kluzná
      const horni = [[0, zt, o.rt], [K.c, zt, o.vedeni === 'kolecko' ? o.rt : o.rt]];
      if (zt < 2 * o.rt + delta) out.push({ druh: 'osy', text: `příčné osy dole a nahoře se srazí` });
      if (o.pohon) {
        const N = o.nosic, xs = K.c;
        // nosič na dolní kluzné ose
        if (zt - o.rt < N.hor + delta) out.push({ druh: 'pohon', text: `horní kluzná osa narazí do nosiče ${o.pohon === 'sroub' ? 'matice' : 'táhla'} (mezera ${fmt(zt - o.rt - N.hor, 1)} mm)` });
        // tyč (stojí, jen se otáčí) / táhlo (jede s kluzákem) – vodorovně v ose nad dolní kluznou osou
        const rTyc = o.pohon === 'sroub' ? o.tyc.d / 2 : o.tah.h / 2;
        const xl = o.pohon === 'sroub' ? o.xTyc0 : xs - N.cx / 2;
        for (const [x, z, r] of horni) {
          if (x === K.c) continue;   // horní kluzná osa je přímo nad nosičem – hlídá podmínka výše
          if (x >= xl - r && x <= o.xB + o.bt / 2 + r && z - r < o.zr + rTyc + delta) out.push({ druh: 'pohon', text: `horní pevná osa narazí do ${o.pohon === 'sroub' ? 'závitové tyče' : 'táhla'}` });
        }
        // ložisko tyče pod horní deskou
        if (o.xB - o.bt / 2 < o.horni.X1 && o.zp0 + zt + o.a - delta < o.loziskoVrch) out.push({ druh: 'pohon', text: 'horní deska dosedne na ložisko tyče' });
      }
    }
    return out;
  }
  /** Rozsah úhlů bez srážek (stupně) – největší souvislý interval v 0,5–89,5°, krok 0,1°. */
  function rozsahBezKolizi(o) {
    let best = null, cur = null;
    for (let d = 0.5; d <= 89.5 + 1e-9; d += 0.1) {
      const ok = !kolize(o, d * RAD).length;
      if (ok) { if (!cur) cur = [d, d]; else cur[1] = d; }
      if (!ok || d + 0.1 > 89.5 + 1e-9) { if (cur && (!best || cur[1] - cur[0] > best[1] - best[0])) best = cur; cur = null; }
    }
    return best ? { ok: true, min: best[0], max: best[1] } : { ok: false };
  }

  /* ---------------- odvozené: délka ramen, rozsah, desky, pohon ---------------- */
  function odvozene(p) {
    const o = rozmery(p);
    o.rezerva = p.mech.rezerva;
    const Hmin = p.zdvih.min - o.h0, Hmax = p.zdvih.max - o.h0;
    o.Hmin = Hmin; o.Hmax = Hmax;
    if (o.druh === 'kalibrace') { o.L = p.ramena.delka; o.thMin = 20 * RAD; o.thMax = 60 * RAD; }
    else {
      o.Lauto = Math.max(o.w + 2, Math.ceil(Math.max(Hmax, 1) / (o.n * Math.sin(p.mech.uhelMax * RAD)) - 1e-9));
      o.L = p.zdvih.auto ? o.Lauto : p.ramena.delka;
      o.thMin = Math.asin(Math.max(0, Math.min(1, Hmin / (o.n * o.L))));
      o.thMax = Math.asin(Math.max(0, Math.min(1, Hmax / (o.n * o.L))));
    }
    o.dosah = Hmax <= o.n * o.L + 1e-9 && Hmin >= 0;
    o.xMin = o.L * Math.cos(o.thMax); o.xMax = o.L * Math.cos(o.thMin);
    o.posuv = o.xMax - o.xMin;
    // stěny a drážky
    o.hDrazky = vyskaDrazky(o);
    o.prvekDrazky = o.vedeni === 'kluzak' ? o.kluzak.l : o.vedeni === 'kolecko' ? o.dh + 2 : o.dh;
    o.drazka = { x0: o.xMin - o.prvekDrazky / 2 - (o.vedeni === 'kolecko' ? 1 : o.vD / 2), x1: o.xMax + o.prvekDrazky / 2 + (o.vedeni === 'kolecko' ? 1 : o.vD / 2) };
    o.drazka.delka = o.drazka.x1 - o.drazka.x0;
    o.lem = Math.max(3, o.dh / 2 + 1.5);
    o.stena = { x0: -o.dh / 2 - o.lem, x1: o.drazka.x1 + o.lem, nad: stenaNadOsou(o) };
    // polohy v rovině y (stolek: dvě roviny, rameno: jedna ve vidlicích)
    const g = o.g, t = o.t;
    o.vrstvy = s => ({   // s = znaménko roviny (0 → +1 pro jednu rovinu)
      0: [s * (o.b / 2) + (s || 1) * g / 2, s * (o.b / 2) + (s || 1) * (g / 2 + t)],
      1: [s * (o.b / 2) - (s || 1) * (g / 2 + t), s * (o.b / 2) - (s || 1) * g / 2],
    });
    o.steny = [];
    for (const s of o.planes) {
      const sg = s || 1, yc = s * o.b / 2;
      o.steny.push({ s: sg, rovina: s, vrstva: 0, yIn: yc + sg * (g / 2 + t + o.gw0), y0: yc + sg * (g / 2 + t + o.gw0), y1: yc + sg * (g / 2 + t + o.gw0 + o.tw) });
      if (o.vidlice) o.steny.push({ s: -sg, rovina: s, vrstva: 1, yIn: yc - sg * (g / 2 + t + o.gw1), y0: yc - sg * (g / 2 + t + o.gw1), y1: yc - sg * (g / 2 + t + o.gw1 + o.tw) });
    }
    o.sirkaNuzek = Math.max(...o.steny.map(x => Math.max(Math.abs(x.y0), Math.abs(x.y1)))) * 2;
    // desky: horní = plošina (zadaný rozměr), spodní delší o pohon
    const potreba = [o.stena.x0 - 3, o.stena.x1 + 3], stred = (potreba[0] + potreba[1]) / 2;
    const Dmin = o.sirkaNuzek + 6;
    o.horni = { D: Math.max(p.plosina.sirka, o.desky ? Dmin : 0), Lx: Math.max(p.plosina.delka, potreba[1] - potreba[0]) };
    o.horni.X0 = stred - o.horni.Lx / 2; o.horni.X1 = stred + o.horni.Lx / 2;
    o.horni.zadano = { D: p.plosina.sirka, Lx: p.plosina.delka };
    o.dolni = { D: o.horni.D, X0: o.horni.X0, X1: o.horni.X1 };
    if (o.pohon) {
      const N = o.nosic;
      o.bt = o.pohon === 'sroub' ? 10 : 16;
      o.dTyc = o.pohon === 'sroub' ? o.tyc.d + 0.6 : 0;
      o.hexTyc = o.pohon === 'sroub' ? Math.round(0.75 * o.tyc.d * 10) / 10 : 0;
      o.bw = o.pohon === 'sroub' ? o.tyc.d + 12 : o.tah.tl + 0.6 + 8;
      // mezi nosičem v krajní poloze a ložiskem: podložka + matice (ocelová tyč), příruba (tištěná), jinak 6 mm
      const volno = o.pohon !== 'sroub' ? 6 : o.tyc.tisteny ? (o.tyc.d / 2 + 3 - (o.tyc.d - 0.2) / 2) + 3 + 2 : 1.6 + o.tyc.m + 2;
      o.xB = o.xMax + N.cx / 2 + volno + o.bt / 2;
      const rT = o.pohon === 'sroub' ? o.tyc.d / 2 : o.tah.h / 2;
      o.loziskoVrch = o.zp0 + o.zr + rT + (o.pohon === 'sroub' ? 5 : 12);   // u táhla nad kanálem západka
      o.dolni.X1 = Math.max(o.dolni.X1, o.xB + o.bt / 2 + 3);
      if (o.pohon === 'sroub') {
        const T = o.tyc;
        o.xTyc0 = o.xMin - N.cx / 2 - 4;                                    // levý konec tyče (pevně v prostoru – tyč se jen otáčí)
        o.hubH = T.tisteny ? 12 : T.m + 4;
        o.delkaTyce = (o.xB + o.bt / 2 + (T.tisteny ? 0.5 : 1.6 + T.m + 0.5) + o.hubH + (T.tisteny ? 0 : 1)) - o.xTyc0;
        if (!T.tisteny) o.delkaTyce = Math.ceil(o.delkaTyce / 5) * 5;
        o.otacek = o.posuv / T.P;
      } else {
        o.delkaTahla = o.xB - o.xMin + o.bt / 2 + 30 + 12;
      }
    }
    o.dolni.Lx = o.dolni.X1 - o.dolni.X0;
    // hmotnost pohyblivé části (orientačně): horní deska + polovina ramen + osy
    const hust = o.mat.hustota;
    o.objemRamene = (o.L * o.w + Math.PI * o.w * o.w / 4 - 3 * Math.PI * o.dh * o.dh / 4) * o.t;
    o.pocetRamen = 2 * o.n * o.planes.length;
    o.objemHorni = o.desky ? o.horni.D * o.horni.Lx * o.tD + o.steny.length * (o.stena.x1 - o.stena.x0) * o.tw * (o.a + o.stena.nad) : 0;
    o.mVlastni = (o.objemHorni + 0.5 * o.pocetRamen * o.objemRamene) * hust / 1e6;   // kg
    o.W = (p.zatizeni.hmotnost + o.mVlastni) * GRAV;   // N
    o.kolize = o.druh === 'kalibrace' ? { ok: true, min: 0, max: 90 } : rozsahBezKolizi(o);
    return o;
  }

  /* ---------------- mechanika ---------------- */
  /** Síla na pohon (vodorovně na kluzný konec dole, celkem pro obě roviny) v poloze θ. */
  function sila(p, o, th) {
    const ideal = o.n * o.W / Math.tan(th);
    const mu = o.vedeni === 'kolecko' ? TRENI.kolecko : o.vedeni === 'kluzak' ? TRENI.kluzak : TRENI.drazka;
    const treni = mu * o.W;   // dolní a horní kluzný konec, každý ~ W/2 svisle
    return { ideal, treni, F: ideal + treni, mu };
  }
  /** Moment na závitové tyči pro sílu F (N): zdvih (proti síle) a spouštění, samosvornost, síla na klice. */
  function moment(p, o, F) {
    const T = o.tyc, mu = p.pohon.treni, d2 = T.d2;
    const lam = Math.atan(T.P / (Math.PI * d2)), rho = Math.atan(mu / Math.cos(T.bok * RAD));
    const rc = (T.tisteny ? 2 * T.d + 6 : T.d + T.s) / 4;   // střední poloměr opěrné plochy (podložka / příruba)
    const Tc = F * TRENI.podlozka * rc;
    const Tz = F * d2 / 2 * Math.tan(lam + rho) + Tc;            // N·mm
    const Ts = F * d2 / 2 * Math.tan(rho - lam) + Tc;
    return { zdvih: Tz / 1000, spust: Ts / 1000, samosvorny: rho > lam, lam: lam / RAD, rho: rho / RAD, ruka: Tz / p.pohon.klika, ucinnost: Math.tan(lam) / Math.tan(lam + rho) };
  }
  /** Napětí a průhyb ramene (orientačně): ohyb v otvoru středního kloubu spodního článku. */
  function rameno(p, o, th) {
    const Wp = o.W / o.planes.length, M = o.L / 2 * Math.cos(th) * Wp * (o.n - 0.5);   // N·mm, rameno B₁ u kluzného konce: |R·cos θ − F·sin θ|·L/2
    const Z = o.t * (Math.pow(o.w, 3) - Math.pow(Math.min(o.dh, o.w - 1), 3)) / (6 * o.w), I = o.t * Math.pow(o.w, 3) / 12;
    const E = o.mat.E, sigma = M / Z, dov = o.mat.pevnost / 3;
    const P = M / (o.L / 2), delta = P * Math.pow(o.L / 2, 3) / (3 * E * I);
    const Fcep = Math.hypot(sila(p, o, th).F / o.planes.length, Wp / 2), tau = Fcep / (Math.PI * o.d * o.d / 4);
    return { M, sigma, dov, delta, Fcep, tau, tauDov: o.zac ? MATERIALY[p.tisk.material].pevnost * 0.35 : 120 };
  }
  /** Stabilita: boční síla na plošině, která zvedák převrhne, a přesah plošiny přes podstavu. */
  function stabilita(p, o, th) {
    const h = vyskaZUhlu(o, th), hc = h + p.zatizeni.vyska;
    const mz = p.zatizeni.hmotnost, mc = mz + o.mVlastni + (o.desky ? o.dolni.D * o.dolni.Lx * o.tD * o.mat.hustota / 1e6 : 0);
    const polY = o.dolni.D / 2, polX = Math.min(o.horni.Lx, o.dolni.Lx) / 2;
    const Fy = mc * GRAV * polY / Math.max(hc, 1), Fx = mc * GRAV * polX / Math.max(hc, 1);
    const presahX = Math.max(0, o.horni.X0 < o.dolni.X0 ? o.dolni.X0 - o.horni.X0 : 0, o.horni.X1 - o.dolni.X1);
    return { h, hc, Fy, Fx, Fmin: Math.min(Fx, Fy), presahX, uhelKlopeni: Math.atan(Math.min(polX, polY) / Math.max(hc, 1)) / RAD };
  }
  /** Průběh přes celý zdvih (N bodů) – pro grafy a test: x, h, θ, F, moment. */
  function prubeh(p, o, N = 60) {
    const out = [];
    for (let i = 0; i <= N; i++) {
      const th = thetaZPolohy(o, i / N), x = o.L * Math.cos(th), f = sila(p, o, th);
      const r = { f: i / N, x, th: th / RAD, h: vyskaZUhlu(o, th), F: f.F, Fideal: f.ideal };
      if (o.pohon === 'sroub') r.T = moment(p, o, f.F).zdvih;
      out.push(r);
    }
    return out;
  }
  /** Pružina na kluzném konci: potřebná síla v krajních polohách (vyrovná náklad), návrh plynové vzpěry. */
  function pruzina(p, o) {
    const F0 = sila(p, o, o.thMin).ideal, F1 = sila(p, o, o.thMax).ideal;
    return { Fdole: F0, Fnahore: F1, zdvih: o.posuv, pomer: F0 / Math.max(F1, 1e-9), vzpera: Math.ceil(Math.sqrt(F0 * F1) / 10) * 10 };
  }

  /* ---------------- kontroly (bez sítě) ---------------- */
  const POPISKY = {
    'zdvih.min': h => `nejnižší ${fmt(h, 0)} mm`, 'zdvih.max': h => `nejvyšší ${fmt(h, 0)} mm`, clanky: h => `${h} článků`,
    'ramena.delka': h => `délka ramen ${fmt(h, 0)} mm`, 'ramena.sirka': h => `šířka ramen ${fmt(h, 1)} mm`, 'ulozeni.vyska': h => `osa ${fmt(h, 1)} mm nad deskou`,
    'plosina.roztec': h => `rozteč nůžek ${fmt(h, 0)} mm`, 'plosina.sirka': h => `šířka plošiny ${fmt(h, 0)} mm`, 'plosina.delka': h => `délka plošiny ${fmt(h, 0)} mm`,
    'klouby.vule': h => `vůle ${fmt(h, 2)} mm`, 'tisk.material': h => MATERIALY[h].nazev, 'ramena.tloustka': h => `tloušťka ramen ${fmt(h, 1)} mm`,
    'pohon.tyc': h => (h === 'tisteny' ? 'tištěná tyč' : `tyč ${h}`), 'zdvih.auto': h => (h ? 'délka ramen podle zdvihu' : 'délka ramen ručně'), 'mech.uhelMax': h => `největší úhel ${fmt(h, 0)}°`,
  };
  const textOpravy = zmeny => Object.entries(zmeny).map(([c, h]) => (POPISKY[c] ? POPISKY[c](h) : `${c} ${h}`)).join(', ');
  const oprava = zmeny => ({ zmeny, text: textOpravy(zmeny) });
  const zaokr = (x, k = 0.5) => Math.ceil(x / k - 1e-9) * k;
  function kontroly(p) {
    const H = [], o = odvozene(p);
    const ch = (pole, text, opr) => H.push({ uroven: 'chyba', pole, text, oprava: opr });
    const va = (pole, text, opr) => H.push({ uroven: 'varovani', pole, text, oprava: opr });
    const inf = (pole, text) => H.push({ uroven: 'info', pole, text });
    if (o.druh === 'kalibrace') {
      inf(['klouby.vule'], `Kalibrační vzorek: otvory pro čep Ø ${fmt(o.d, 1)} s vůlí ${fmt(o.v - 2 * p.tisk.krok, 2)}…${fmt(o.v + 2 * p.tisk.krok, 2)} mm a drážky s vůlí ${fmt(Math.max(0, o.vD - 2 * p.tisk.krok), 2)}…${fmt(o.vD + 2 * p.tisk.krok, 2)} mm.`);
      return H;
    }
    const jm = o.druh === 'rameno' ? 'výsuv' : o.druh === 'par' ? 'výška nůžek' : 'výška plošiny';
    if (o.Hmin < 0) ch(['zdvih.min'], `Nejmenší ${jm} ${fmt(p.zdvih.min, 0)} mm je menší než samotné desky a osy (${fmt(o.h0, 1)} mm).`, oprava({ 'zdvih.min': zaokr(o.h0 + 1, 1) }));
    if (!o.dosah) ch(['ramena.delka', 'zdvih.max'], `Ramena ${fmt(o.L, 0)} mm × ${o.n} ${o.n === 1 ? 'článek' : o.n < 5 ? 'články' : 'článků'} nedosáhnou na ${fmt(p.zdvih.max, 0)} mm (nejvýš ${fmt(o.h0 + o.n * o.L, 0)} mm v kolmé poloze).`,
      oprava(p.zdvih.auto ? { clanky: Math.min(6, o.n + 1) } : { 'ramena.delka': zaokr(o.Hmax / (o.n * Math.sin(p.mech.uhelMax * RAD)), 1) }));
    // úhly a srážky
    const kol = o.kolize, thMin = o.thMin / RAD, thMax = o.thMax / RAD;
    if (!kol.ok) ch(['ramena.sirka', 'ramena.delka'], 'Ramena se srazí v každé poloze – zúžte ramena nebo je prodlužte.', oprava({ 'ramena.sirka': Math.max(6, zaokr(o.w * 0.7, 1)) }));
    else {
      if (thMin < kol.min - 1e-6) {
        const hmin = zaokr(vyskaZUhlu(o, kol.min * RAD) + 0.5, 1);
        const k0 = kolize(o, Math.max(0.5, thMin) * RAD).map(x => x.text);
        ch(['zdvih.min'], `Ve spodní poloze (θ = ${fmt(thMin, 1)}°) se díly srazí: ${k0.slice(0, 3).join('; ')}. Nejnižší možná ${jm} je ${fmt(hmin, 0)} mm (θ ≥ ${fmt(kol.min, 1)}°).`, oprava({ 'zdvih.min': hmin }));
      }
      if (thMax > kol.max + 1e-6) ch(['zdvih.max', 'ramena.delka'], `V horní poloze (θ = ${fmt(thMax, 1)}°) se díly srazí: ${kolize(o, thMax * RAD).map(x => x.text).slice(0, 2).join('; ')} – zvětšete délku ramen nebo počet článků.`,
        oprava({ clanky: Math.min(6, o.n + 1) }));
    }
    if (thMax > p.mech.uhelMax + 0.05 && !p.zdvih.auto) va(['ramena.delka', 'mech.uhelMax'], `V horní poloze jsou ramena strmá (θ = ${fmt(thMax, 1)}° > ${fmt(p.mech.uhelMax, 0)}°) – plošina se viklá a pohon má malý převod. Prodlužte ramena.`,
      oprava({ 'ramena.delka': zaokr(o.Hmax / (o.n * Math.sin(p.mech.uhelMax * RAD)), 1) }));
    if (thMin < 6 && thMin > 0) va(['zdvih.min'], `Ve spodní poloze jsou ramena téměř vodorovně (θ = ${fmt(thMin, 1)}°) – síla na pohon je obrovská (${fmt(sila(p, o, o.thMin).F, 0)} N).`, oprava({ 'zdvih.min': zaokr(vyskaZUhlu(o, 8 * RAD), 1) }));
    // ramena a otvory
    const stena = o.w / 2 - o.dh / 2;
    if (stena < (o.vyr ? 4 : 1.6)) ch(['ramena.sirka'], `Stěna ramene vedle otvoru Ø ${fmt(o.dh, 1)} je jen ${fmt(stena, 1)} mm – rozšiřte rameno.`, oprava({ 'ramena.sirka': zaokr(o.dh + 2 * (o.vyr ? 4 : 2), 1) }));
    if (o.desky && o.a < o.w / 2 + o.rezerva) ch(['ulozeni.vyska'], `Osa kloubů ${fmt(o.a, 1)} mm nad deskou je nízko – ramena šířky ${fmt(o.w, 0)} mm by drhla o desku.`, oprava({ 'ulozeni.vyska': zaokr(o.w / 2 + 1) }));
    if (o.desky && o.vedeni === 'kolecko' && o.a < o.dh / 2 + 2) ch(['ulozeni.vyska'], `Kolečko o poloměru ${fmt(o.a, 1)} mm je pro otvor Ø ${fmt(o.dh, 1)} malé.`, oprava({ 'ulozeni.vyska': zaokr(o.dh / 2 + 3) }));
    // šířka plošiny
    if (o.desky && p.plosina.sirka < o.sirkaNuzek + 6 - 1e-9) ch(['plosina.sirka', 'plosina.roztec'], `Nůžky se stěnami jsou široké ${fmt(o.sirkaNuzek, 1)} mm – plošina ${fmt(p.plosina.sirka, 0)} mm je užší.`,
      o.druh === 'stolek' ? oprava({ 'plosina.roztec': Math.max(15, Math.floor(p.plosina.sirka - (o.sirkaNuzek - o.b) - 6)) }) : oprava({ 'plosina.sirka': zaokr(o.sirkaNuzek + 6, 1) }));
    if (o.desky && p.plosina.delka < o.horni.Lx - 1e-6) inf(['plosina.delka'], `Plošina je prodloužená na ${fmt(o.horni.Lx, 0)} mm, aby se vešly stěny s drážkou (zadáno ${fmt(p.plosina.delka, 0)} mm).`);
    if (o.druh === 'stolek' && o.b < 2 * o.rt + (o.pohon ? o.nosic.cy : 0) + 2 * (o.t + o.g)) ch(['plosina.roztec'], `Rozteč nůžek ${fmt(o.b, 0)} mm je malá – mezi rovinami se nevejde nosič pohonu.`, oprava({ 'plosina.roztec': zaokr(o.nosic ? o.nosic.cy + 2 * (o.t + o.g) + 2 * o.rt + 4 : 30, 1) }));
    // síly, moment, napětí
    if (o.druh !== 'par') {
      const f = sila(p, o, o.thMin), r = rameno(p, o, o.thMin);
      if (r.sigma > r.dov) va(['ramena.sirka', 'ramena.tloustka', 'zatizeni.hmotnost'], `Ramena: ohybové napětí ve spodní poloze ≈ ${fmt(r.sigma, 0)} MPa překračuje dovolené ${fmt(r.dov, 0)} MPa (${o.mat.nazev}, orientačně) – zesilte ramena nebo snižte náklad.`,
        oprava({ 'ramena.tloustka': Math.min(15, zaokr(o.t * Math.sqrt(r.sigma / r.dov) * 1.05, 0.5)) }));
      if (r.tau > r.tauDov) va(['klouby.cep', 'klouby.sroub', 'klouby.typ'], `Čep v kluzném kloubu: smyk ≈ ${fmt(r.tau, 1)} MPa nad ${fmt(r.tauDov, 0)} MPa – použijte šroub nebo větší čep.`);
      if (o.pohon === 'sroub') {
        const m = moment(p, o, f.F);
        inf(['pohon.tyc'], `Největší síla na tyč ${fmt(f.F, 0)} N je ve spodní poloze (θ = ${fmt(thMin, 1)}°) – moment ${fmt(m.zdvih, 2)} N·m, na klice ${fmt(m.ruka, 1)} N.`);
        if (m.ruka > 60) va(['pohon.klika', 'zdvih.min'], `Na klice je potřeba ${fmt(m.ruka, 0)} N – to je moc. Prodlužte kliku nebo zvedněte nejnižší polohu.`, oprava({ 'pohon.klika': Math.min(120, zaokr(p.pohon.klika * m.ruka / 40, 5)) }));
        if (!m.samosvorny) va(['pohon.tyc', 'pohon.stoupani'], `Závit není samosvorný (úhel stoupání ${fmt(m.lam, 1)}° > třecí ${fmt(m.rho, 1)}°) – plošina pod nákladem sama klesne. Použijte menší stoupání nebo aretaci.`);
        if (o.tyc.tisteny && f.F > 400) va(['pohon.tyc'], `Tištěná tyč nese ${fmt(f.F, 0)} N – raději ocelová M8 / M10.`, oprava({ 'pohon.tyc': 'M8' }));
      }
      if (o.pohon === 'paka' || o.pohon === 'pruzina') {
        const dh = o.n * p.pohon.zub / Math.tan(o.thMin);
        inf(['pohon.zub'], `Hřebínek: zub ${fmt(p.pohon.zub, 1)} mm = krok výšky ${fmt(o.n * p.pohon.zub * Math.tan(o.thMax), 1)}–${fmt(dh, 1)} mm (nahoře–dole). Síla na táhle až ${fmt(f.F, 0)} N.`);
        if (f.F > 150 && o.pohon === 'paka') va(['zatizeni.hmotnost', 'zdvih.min'], `Táhlo je ve spodní poloze tlačeno silou ${fmt(f.F, 0)} N – rukou těžko. Zvedněte nejnižší polohu nebo použijte závitovou tyč.`, oprava({ 'pohon.typ': 'sroub' }));
      }
      if (o.pohon === 'pruzina') { const pr = pruzina(p, o); inf(['pohon.typ'], `Pružina / plynová vzpěra na kluzném konci: dole ${fmt(pr.Fdole, 0)} N, nahoře ${fmt(pr.Fnahore, 0)} N – poměr ${fmt(pr.pomer, 1)} : 1; plynová vzpěra má sílu skoro stálou, kompromis ≈ ${fmt(pr.vzpera, 0)} N (zdvih ${fmt(pr.zdvih, 0)} mm).`); }
      // stabilita
      const st = stabilita(p, o, o.thMax);
      if (o.druh === 'stolek') {
        if (st.uhelKlopeni < 10) va(['plosina.sirka', 'zdvih.max'], `Klopení: v horní poloze stolek převrhne boční síla už ${fmt(st.Fmin, 1)} N (náklon ${fmt(st.uhelKlopeni, 0)}°) – rozšiřte podstavu, snižte zdvih nebo těžiště nákladu.`);
        else inf(['plosina.sirka'], `Klopení: v horní poloze stolek převrhne boční síla ${fmt(st.Fmin, 1)} N na těžišti nákladu (náklon ${fmt(st.uhelKlopeni, 0)}°).`);
        if (st.presahX > 1) va(['plosina.delka'], `Plošina přesahuje podstavu o ${fmt(st.presahX, 0)} mm – náklad na okraji stolek převrhne.`);
      }
    }
    // velikost dílů proti podložce (3D tisk)
    if (!o.vyr) {
      const bx = Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY), by = Math.min(p.tisk.podlozkaX, p.tisk.podlozkaY);
      if (o.L + o.w > bx) ch(['tisk.podlozkaX', 'clanky'], `Rameno ${fmt(o.L + o.w, 0)} mm se nevejde na podložku ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)} mm – přidejte článek (kratší ramena) nebo vyrobte ramena z překližky / hliníku.`, oprava({ clanky: Math.min(6, o.n + 1) }));
      if (o.desky) for (const [jm, D] of [['Spodní deska', o.dolni], ['Horní deska', o.horni]]) {
        if (Math.max(D.Lx, D.D) > bx + 1e-6 || Math.min(D.Lx, D.D) > by + 1e-6) ch(['plosina.sirka', 'plosina.delka', 'tisk.podlozkaX'], `${jm} ${fmt(D.Lx, 0)} × ${fmt(D.D, 0)} mm se nevejde na podložku ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)} mm – zmenšete plošinu nebo ji vyrobte z překližky (Materiál a výroba).`);
      }
    }
    // vůle a tisk
    if (!o.vyr && p.klouby.vule < 0.15) va(['klouby.vule'], `Vůle kloubů ${fmt(p.klouby.vule, 2)} mm je malá – ramena budou drhnout. Vylaďte kalibrací.`, oprava({ 'klouby.vule': 0.3 }));
    if (!o.vyr && p.klouby.vule > 0.6) va(['klouby.vule'], `Vůle kloubů ${fmt(p.klouby.vule, 2)} mm je velká – plošina se bude viklat (≈ ${fmt(o.n * p.klouby.vule * 2, 1)} mm ve výšce).`, oprava({ 'klouby.vule': 0.3 }));
    if (o.zac) {
      const z = pruznostCepu(p, o);
      if (z.delta <= 0.05) va(['klouby.vule'], `Ozuby čepu přečnívají otvor jen o ${fmt(z.delta, 2)} mm – čep nebude držet. Zmenšete vůli.`);
      if (z.eps > z.mez) ch(['klouby.cep', 'tisk.material'], `Zacvaknutí čepu: přetvoření ${fmt(z.eps, 1)} % je nad mezí ${fmt(z.mez, 1)} % – čep praskne.`, oprava({ 'tisk.material': 'PETG' }));
      if (p.tisk.material === 'PLA') inf(['tisk.material'], 'PLA je křehké – zacvakávací čepy raději z PETG nebo PA.');
    }
    if (o.desky && p.diry === 'kruh') inf(['diry'], 'Díry a drážky ve stěnách jsou kruhové / s rovným stropem – strop převisá (Převisy ho ukážou), tiskárna ho musí přemostit. Kapka se tiskne bez podpor.');
    if (o.vyr) inf(['vyroba.material'], `Ramena z materiálu ${o.mat.nazev} ${fmt(o.w, 0)} × ${fmt(o.t, 1)} mm podle šablony 1:1 (📐 Výkres) – otvory vrtat Ø ${fmt(o.dh, 1)}; stěny s drážkou z pásku nebo úhelníku.`);
    return H;
  }
  /** Zacvakávací čep: ozuby se stlačí o δ; přetvoření ε = 1,5·t·δ / l² (%). */
  function pruznostCepu(p, o) {
    const c = o.cep, tp = c.r - c.ws / 2, l = c.ls - c.lb / 2, delta = c.r + c.lip - o.dh / 2;
    return { delta, eps: 1.5 * tp * Math.max(delta, 0) / (l * l) * 100, mez: MATERIALY[p.tisk.material].eps };
  }

  /* ---------------- kusovník spojovacího materiálu (DIN / ISO) ---------------- */
  function spojovaci(p, o) {
    const out = [], S = o.S, M = p.klouby.sroub, pz = S.podlozka, ro = o.planes.length;
    const pridej = (oznaceni, popis, kusu) => { if (kusu > 0) out.push({ oznaceni, popis, kusu }); };
    if (o.druh === 'kalibrace') return out;
    const vnitrnich = ro * (3 * o.n - 2) + (o.desky ? 0 : 4 * ro);
    if (!o.zac) {
      const L2 = delkaSroubu(pz + 2 * o.t + o.g + pz + S.pojistna + 1.5);
      pridej(`Šroub ISO 7380 ${M} × ${L2}`, 'klouby mezi rameny (střed a spoje článků) – dotáhnout jen do volného chodu', vnitrnich);
      pridej(`Matice pojistná DIN 985 ${M}`, 'klouby mezi rameny', vnitrnich);
      pridej(`Podložka DIN 125 – ${M}`, 'pod hlavu a pod matici', 2 * vnitrnich);
    }
    if (o.desky) {
      const stoh = o.druh === 'stolek' ? o.steny.reduce((m, s) => Math.max(m, Math.abs(s.y1)), 0) * 2 : o.sirkaNuzek;
      const Lo = stoh + 2 * pz + S.pojistna + 1.5;
      if (!o.zac) {
        if (Lo > 80) pridej(`Závitová tyč DIN 976 ${M}, délka ${Math.ceil(Lo)} mm (uříznout)`, 'příčné osy (dole pevná a kluzná, nahoře pevná a kluzná)', 4);
        else pridej(`Šroub ISO 4762 ${M} × ${delkaSroubu(Lo)}`, 'příčné osy na koncích nůžek', 4);
        pridej(`Matice pojistná DIN 985 ${M}`, 'příčné osy', Lo > 80 ? 8 : 4);
        pridej(`Podložka DIN 125 – ${M}`, 'příčné osy – vně stěn', 8);
      }
      if (o.druh === 'stolek') pridej('Vrut do dřeva Ø 4 × 16 / šroub M4 (volitelně)', 'přišroubování spodní desky k podložce – 4 otvory v rozích', 4);
      if (o.druh === 'rameno') pridej('Vrut Ø 4 × 30 se zápustnou hlavou + hmoždinka', 'nástěnný úchyt', 4);
    }
    if (o.pohon === 'sroub') {
      const T = o.tyc;
      if (!T.tisteny) {
        pridej(`Závitová tyč DIN 976 M${T.d}, délka ${o.delkaTyce} mm (uříznout, konce srazit)`, `pohon – ${fmt(o.otacek, 1)} otáčky na celý zdvih`, 1);
        pridej(`Matice ISO 4032 M${T.d}`, 'v nosiči (zasunout do kapsy) + 2 u ložiska + 2 v klice (kontra)', 5);
        pridej(`Podložka DIN 125 – M${T.d}`, 'ložisko tyče z obou stran', 2);
      } else pridej('Tištěná tyč a tištěná matice', 'pohon – mazat silikonovým / PTFE mazivem', 0);
    }
    if (o.pohon === 'paka' || o.pohon === 'pruzina') {
      pridej(`Šroub ISO 7380 M3 × ${delkaSroubu(o.nosic.cy + 4.5)} + pojistná matice DIN 985 M3`, 'čep táhla v nosiči', 1);
      pridej(`Šroub ISO 7380 M3 × ${delkaSroubu(o.bw + 4.5)} + pojistná matice DIN 985 M3`, 'čep západky v ložisku', 1);
      pridej('Gumička nebo slabá pružina (volitelně)', 'přítlak západky do hřebínku', 1);
    }
    if (o.pohon === 'pruzina') pridej(`Plynová vzpěra / tlačná pružina ≈ ${fmt(pruzina(p, o).vzpera, 0)} N, zdvih ≥ ${fmt(o.posuv, 0)} mm (typické – ověřit)`, 'mezi ložisko a nosič – jen podle výpočtu, úchyty nejsou součástí modelu', 1);
    return out;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    if (p.druh === 'kalibrace') return 'kalibrace kloubu a vedení';
    const o = odvozene(p);
    return `${NAZVY.druh[p.druh]} · ${p.clanky} ${p.clanky === 1 ? 'článek' : p.clanky < 5 ? 'články' : 'článků'} · ${fmt(p.zdvih.min, 0)}–${fmt(p.zdvih.max, 0)} mm · ramena ${fmt(o.L, 0)} mm`;
  }
  const TYP = 'nuzkovy_zvedak';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Nůžkový zvedák');
  const matice = (x, y, z, t = [0, 0, 0]) => [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, t[0], t[1], t[2], 1];

  const API = {
    MATERIALY, VYROBA, SROUBY, TYCE, TRENI, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, DELKY_SROUBU, RAD, GRAV,
    normalizuj, predvolba, nastavMaterial, tycPohonu, rozmery, odvozene, thetaZVysky, vyskaZPosuvu, vyskaZUhlu, thetaZPolohy, klouby,
    koncovePrvky, stenaNadOsou, vyskaDrazky, kolize, rozsahBezKolizi, sila, moment, rameno, stabilita, prubeh, pruzina, pruznostCepu,
    kontroly, spojovaci, delkaSroubu, popis, ulozProjekt, nactiProjekt, matice, bodUsecka, usecky, textOpravy,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt,
  };
  if (uzel) module.exports = API; else window.NUZKY = API;
})();
