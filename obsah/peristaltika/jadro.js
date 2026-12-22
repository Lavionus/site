/* Peristaltické čerpadlo – jádro bez DOM (běží i v node): tabulky (hadičky, ložiska, motory, šrouby), schéma projektu,
   předvolby, odvozené rozměry, kontroly s opravami, průtok, zvlnění a moment, dráha hadičky a její síť pro náhled,
   kalibrační řady, kusovník. Díly přes manifold staví stavba.js (PERI.postav).

   Souřadnice (sestava = poloha skříně při tisku): osa rotoru = z v počátku, z = 0 spodek dna skříně (dosedá motor),
   hadička přichází zepředu (−y) vlevo, obloukem přes zadní stranu a zpět dopředu vpravo. Rotor se točí po směru
   hodinových ručiček (shora), kapalina teče zleva doprava; opačné otáčení = opačný směr.
   Stěna dráhy: oblouk poloměru Rt v úhlu A (plné přitlačení) a na obou koncích tečna rovně dopředu – kladka se od rovné
   stěny vzdaluje sama a plynule (mezera g + Rc·(1 − cos φ)), hadičku nemá co střihnout.
   Rozměry hadiček a převodových motorů jsou typické (12/2026) – ověřit měřením. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt, kopie = G.kopie, PI = Math.PI, RAD = PI / 180;
  const AKTUALIZACE = '12/2026';

  /* ---------------- tabulky ---------------- */
  /** Hadičky: vnitřní průměr × stěna (mm) – běžně prodávané rozměry, typické. */
  const HADICKY = [
    { id: '2x4', d: 2, s: 1 }, { id: '3x5', d: 3, s: 1 }, { id: '4x6', d: 4, s: 1 }, { id: '4x7', d: 4, s: 1.5 },
    { id: '4.8x8', d: 4.8, s: 1.6 }, { id: '5x8', d: 5, s: 1.5 }, { id: '6x9', d: 6, s: 1.5 }, { id: '8x12', d: 8, s: 2 },
  ];
  /** Materiál hadičky: výchozí tvrdost Shore A (typická) a slovní poznámka k výdrži. */
  const HMOTY = {
    silikon: { nazev: 'Silikon', shore: 50, pozn: 'měkký, lehce se mačká, ale dřív se prodře; propouští plyny' },
    pvc: { nazev: 'Měkčené PVC', shore: 60, pozn: 'levné a průhledné, časem tvrdne a zůstává zploštělé' },
    tpe: { nazev: 'TPE pro čerpadla', shore: 64, pozn: 'určené do peristaltických čerpadel, vydrží nejdéle' },
  };
  /** Kuličková ložiska – normované rozměry (vnitřní Ø × vnější Ø × šířka). */
  const LOZISKA = {
    623: { d: 3, D: 10, B: 4 }, 624: { d: 4, D: 13, B: 5 }, 625: { d: 5, D: 16, B: 5 }, 688: { d: 8, D: 16, B: 5 }, 608: { d: 8, D: 22, B: 7 },
  };
  /** Šrouby se zápustnou hlavou 90° a samojistné matice: dira = průchozí otvor, hlava = Ø zahloubení, ok = klíč, m = výška matice. */
  const SROUBY = {
    M3: { d: 3, dira: 3.4, hlava: 6.6, ok: 5.5, m: 4 }, M4: { d: 4, dira: 4.5, hlava: 8.8, ok: 7, m: 5 }, M5: { d: 5, dira: 5.5, hlava: 10.8, ok: 8, m: 5 },
    M6: { d: 6, dira: 6.6, hlava: 13, ok: 10, m: 6 }, M8: { d: 8, dira: 9, hlava: 17.4, ok: 13, m: 8 },
  };
  const DELKY = [6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120];
  const ZAPUST = 0.3;                                            // hlava šroubu o kus pod plochou
  const hloubkaHlavy = M => (SROUBY[M].hlava - SROUBY[M].dira) / 2 + ZAPUST;

  /** Pohony. p.motor se z tabulky naplní a jde upravit; telo = jen obrázek motoru v náhledu. NEMA příruby jsou normované,
      délky hřídelí a převodové motory typické – ověřit. */
  const MOTORY = {
    nema17: { nazev: 'NEMA 17', popis: 'krokový 42 mm', telo: { a: 42.3, L: 40 }, krok: true,
      m: { osazeni: 22, vzor: 'ctyri', roztec: 31, pocet: 4, sroub: 'M3', posun: 0, natoceni: 0, tvar: 'D', hridel: 5, ploska: 4.5, delka: 24, moment: 400 } },
    nema14: { nazev: 'NEMA 14', popis: 'krokový 35 mm', telo: { a: 35.2, L: 34 }, krok: true,
      m: { osazeni: 22, vzor: 'ctyri', roztec: 26, pocet: 4, sroub: 'M3', posun: 0, natoceni: 0, tvar: 'D', hridel: 5, ploska: 4.5, delka: 22, moment: 140 } },
    nema23: { nazev: 'NEMA 23', popis: 'krokový 57 mm', telo: { a: 56.4, L: 56 }, krok: true,
      m: { osazeni: 38.1, vzor: 'ctyri', roztec: 47.14, pocet: 4, sroub: 'M5', posun: 0, natoceni: 0, tvar: 'D', hridel: 6.35, ploska: 5.85, delka: 21, moment: 1200 } },
    dc37: { nazev: 'DC 37 mm', popis: 'stejnosměrný s převodovkou', telo: { D: 37, L: 52 }, krok: false,
      m: { osazeni: 12, vzor: 'kruh', roztec: 31, pocet: 6, sroub: 'M3', posun: 7, natoceni: 0, tvar: 'D', hridel: 6, ploska: 5.5, delka: 21, moment: 800 } },
    dc25: { nazev: 'DC 25 mm', popis: 'malý s převodovkou', telo: { D: 25, L: 50 }, krok: false,
      m: { osazeni: 7, vzor: 'dva', roztec: 17, pocet: 2, sroub: 'M3', posun: 0, natoceni: 0, tvar: 'D', hridel: 4, ploska: 3.5, delka: 15, moment: 250 } },
    klicka: { nazev: 'Ruční klička', popis: 'bez motoru', telo: null, krok: false, m: null },
    vlastni: { nazev: 'Vlastní motor', popis: 'zadané rozměry', telo: { D: 36, L: 40 }, krok: true, m: null },
  };
  const MATERIALY = { petg: { nazev: 'PETG', hustota: 1.27 }, pla: { nazev: 'PLA', hustota: 1.24 }, abs: { nazev: 'ABS / ASA', hustota: 1.05 } };
  /** Barvy dílů – žádná žlutá, oranžová ani červená (patří legendě převisů). */
  const BARVY = {
    skrin: '#4F86D9', rotor: '#22A6B3', kotouc: '#3FA08F', klicka: '#3FA08F', kladka: '#B79CEB', viko: '#6F86A0', rukojet: '#9C6ADE', nozka: '#5E7FA8',
    zarazka: '#2EAD5B', kalibrace: '#2EAD5B', kalibrace2: '#6FCB8E', hadicka: '#BCD3EA', lozisko: '#AEB6BF', motor: '#6A7380', sroub: '#8C949E',
  };
  const NAZVY = {
    kladka: { lozisko: 'kuličkové ložisko', plast: 'ložisko s tištěným pláštěm', tistena: 'tištěná kladka na šroubu' },
    viko: { plne: 'plné víko', okno: 'víko s okénkem', zadne: 'bez víka' },
    uchyt: { zadny: 'bez úchytu', priruba: 'příruba se 4 otvory', nozky: 'příruba a nožky' },
    tvar: { kruh: 'kulatý', D: 's ploškou D', sest: 'šestihran' },
    spoj: { samorez: 'závitořezné šrouby do plastu', vlozka: 'zatavené závitové vložky' },
  };

  /* ---------------- schéma projektu ---------------- */
  const VYCHOZI = {
    verze: 1, nazev: 'Peristaltické čerpadlo', diry: 'kapka',
    pohon: 'nema17',
    motor: kopie(MOTORY.nema17.m),
    klicka: { rameno: 0 },
    hadicka: { vnitrni: 4, stena: 1, hmota: 'silikon', shore: 50, volna: 200, zarazka: true },
    kladka: { pocet: 3, druh: 'lozisko', lozisko: '624', prumer: 16, sroub: 'M4', sirka: 0, lozisek: 0 },
    draha: { prit: 15, uhel: 0, polomer: 0 },
    rotor: { kotouc: 4 },
    skrin: { dno: 4, stena: 4, privod: 14, sevreni: 10, odtok: true, uchyt: 'zadny', nozka: 45 },
    viko: { druh: 'okno', tl: 3.2, spoj: 'samorez' },
    vule: { hridel: 0.15, lozisko: 0.1, cep: 0.3 },
    vypocet: { otacky: 60, prutok: 100, davka: 10, ucinnost: 95, vyska: 2, kroku: 200, mikrokrok: 16, prevod: 1, kalOtacek: 20, kalMl: 0, mlNaOt: 0 },
    tisk: { material: 'petg', vypln: 25, steny: 4, uhel: 45, podlozkaX: 250, podlozkaY: 210, sady: 1, krokPrit: 5, krokVule: 0.1 },
  };
  const MEZE = {
    'motor.osazeni': [0, 60], 'motor.roztec': [8, 90], 'motor.pocet': [2, 8, true], 'motor.posun': [0, 15], 'motor.natoceni': [-180, 180],
    'motor.hridel': [2, 14], 'motor.ploska': [1.2, 14], 'motor.delka': [5, 80], 'motor.moment': [5, 20000],
    'klicka.rameno': [0, 150],
    'hadicka.vnitrni': [0.8, 16], 'hadicka.stena': [0.4, 5], 'hadicka.shore': [30, 85], 'hadicka.volna': [30, 5000],
    'kladka.pocet': [2, 6, true], 'kladka.prumer': [8, 50], 'kladka.sirka': [0, 60], 'kladka.lozisek': [0, 6, true],
    'draha.prit': [0, 50], 'draha.uhel': [0, 230], 'draha.polomer': [0, 120],
    'rotor.kotouc': [3, 12],
    'skrin.dno': [3, 15], 'skrin.stena': [3, 20], 'skrin.privod': [8, 60], 'skrin.sevreni': [0, 30], 'skrin.nozka': [15, 150],
    'viko.tl': [2.6, 10],
    'vule.hridel': [-0.1, 0.8], 'vule.lozisko': [-0.2, 0.6], 'vule.cep': [0.05, 1],
    'vypocet.otacky': [0.1, 1000], 'vypocet.prutok': [0.01, 20000], 'vypocet.davka': [0.01, 100000], 'vypocet.ucinnost': [30, 100], 'vypocet.vyska': [0, 30],
    'vypocet.kroku': [1, 20000, true], 'vypocet.prevod': [0.05, 500], 'vypocet.kalOtacek': [1, 10000], 'vypocet.kalMl': [0, 100000], 'vypocet.mlNaOt': [0, 500],
    'tisk.vypln': [5, 100], 'tisk.steny': [1, 8, true], 'tisk.uhel': [30, 70], 'tisk.podlozkaX': [80, 600], 'tisk.podlozkaY': [80, 600], 'tisk.sady': [1, 6, true],
    'tisk.krokPrit': [2, 12], 'tisk.krokVule': [0.03, 0.3],
  };
  const VYCTY = {
    diry: ['kapka', 'kruh'], pohon: Object.keys(MOTORY),
    'motor.vzor': ['ctyri', 'dva', 'kruh', 'bez'], 'motor.sroub': ['M3', 'M4', 'M5'], 'motor.tvar': ['kruh', 'D', 'sest'],
    'hadicka.hmota': Object.keys(HMOTY), 'kladka.druh': ['lozisko', 'plast', 'tistena'], 'kladka.lozisko': Object.keys(LOZISKA).map(String),
    'kladka.sroub': ['M3', 'M4', 'M5', 'M6', 'M8'], 'skrin.uchyt': ['zadny', 'priruba', 'nozky'], 'viko.druh': ['plne', 'okno', 'zadne'], 'viko.spoj': ['samorez', 'vlozka'],
    'vypocet.mikrokrok': [1, 2, 4, 8, 16, 32, 64, 128, 256], 'tisk.material': Object.keys(MATERIALY),
  };
  const normalizuj = q => G.normalizuj(q, { VYCHOZI, MEZE, VYCTY });
  const hadickaId = h => { const x = HADICKY.find(v => Math.abs(v.d - h.vnitrni) < 1e-6 && Math.abs(v.s - h.stena) < 1e-6); return x ? x.id : null; };
  const nazevHadicky = h => `${fmt(h.vnitrni, 1)} × ${fmt(h.vnitrni + 2 * h.stena, 1)} mm`;
  const motorZTabulky = id => (MOTORY[id] && MOTORY[id].m ? kopie(MOTORY[id].m) : null);

  /* ---------------- předvolby ---------------- */
  const PREDVOLBY = [
    { id: 'akvarium', skupina: 'S krokovým motorem', nazev: 'Dávkovač k akváriu', popis: 'NEMA 17, hadička 3 × 5, tři ložiska', p: { hadicka: { vnitrni: 3 }, viko: { druh: 'plne' }, vypocet: { otacky: 30, prutok: 30, davka: 5, vyska: 1 } } },
    { id: 'zaklad', skupina: 'S krokovým motorem', nazev: 'Univerzální s NEMA 17', popis: 'hadička 4 × 6, víko s okénkem', p: {} },
    { id: 'tiche', skupina: 'S krokovým motorem', nazev: 'Tiché, šest kladek', popis: 'malé pulzy, okénko', p: { hadicka: { vnitrni: 3 }, kladka: { pocet: 6, lozisko: '623' }, viko: { druh: 'okno' }, vypocet: { otacky: 40 } } },
    { id: 'velke', skupina: 'S krokovým motorem', nazev: 'Velký průtok s NEMA 23', popis: 'hadička 8 × 12, ložiska 608', p: { pohon: 'nema23', hadicka: { vnitrni: 8, stena: 2 }, kladka: { lozisko: '608' }, rotor: { kotouc: 5 }, skrin: { stena: 5, privod: 18 }, vypocet: { otacky: 60, prutok: 600, davka: 500 } } },
    { id: 'huste', skupina: 'S krokovým motorem', nazev: 'Hustá kapalina, pomalu', popis: 'dvě velké kladky, hadička 6 × 9', p: { hadicka: { vnitrni: 6, stena: 1.5 }, kladka: { pocet: 2, druh: 'plast', lozisko: '625', prumer: 22 }, viko: { druh: 'okno' }, vypocet: { otacky: 15, prutok: 50, davka: 50, ucinnost: 80, vyska: 1 } } },
    { id: 'zavlaha', skupina: 'S převodovým motorem', nazev: 'Zavlažování', popis: 'DC 37 mm, hadička 5 × 8, na nožkách', p: { pohon: 'dc37', hadicka: { vnitrni: 5, stena: 1.5 }, kladka: { lozisko: '625' }, skrin: { uchyt: 'nozky' }, vypocet: { otacky: 60, prutok: 150, davka: 250, vyska: 3 } } },
    { id: 'maly_dc', skupina: 'S převodovým motorem', nazev: 'Bez ložisek, malý motor', popis: 'DC 37 mm, tištěné kladky', p: { pohon: 'dc37', kladka: { druh: 'tistena', prumer: 16, sroub: 'M4' }, vypocet: { otacky: 40, prutok: 60 } } },
    { id: 'nejmensi', skupina: 'S převodovým motorem', nazev: 'Nejmenší', popis: 'DC 25 mm, hadička 2 × 4', p: { pohon: 'dc25', hadicka: { vnitrni: 2, stena: 1 }, kladka: { lozisko: '623' }, vypocet: { otacky: 60, prutok: 15, davka: 2, vyska: 1 } } },
    { id: 'rucni', skupina: 'Bez motoru', nazev: 'Ruční čerpadlo s kličkou', popis: 'hadička 6 × 9, příruba na desku', p: { pohon: 'klicka', hadicka: { vnitrni: 6, stena: 1.5 }, kladka: { lozisko: '625' }, skrin: { uchyt: 'priruba' }, viko: { druh: 'okno' }, vypocet: { otacky: 40, prutok: 120, davka: 500 } } },
    { id: 'rucni_tisk', skupina: 'Bez motoru', nazev: 'Ruční, celé vytištěné', popis: 'bez ložisek, hadička 4 × 6', p: { pohon: 'klicka', kladka: { druh: 'tistena', prumer: 18, sroub: 'M5' }, skrin: { uchyt: 'priruba' }, viko: { druh: 'okno' }, vypocet: { otacky: 40, prutok: 60, davka: 100 } } },
  ];
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[1], q = kopie(VYCHOZI);
    if (v.p.pohon) { const m = motorZTabulky(v.p.pohon); if (m) q.motor = m; }
    G.slij(q, kopie(v.p));
    q.nazev = v.nazev;
    return normalizuj(q).p;
  }

  /* ---------------- odvozené rozměry ---------------- */
  /** Šířka úplně zploštělé hadičky (vnější): dvě stěny délky poloviny středního obvodu + stěna. */
  const sirkaZplostele = (D, s) => PI * (D - s) / 2 + s;
  const uhelDrahy = p => (p.draha.uhel > 0 ? p.draha.uhel : p.kladka.pocet === 2 ? 200 : 180);
  const REZERVA = 8;                      // ° navíc nad rozteč kladek, aby hadička byla vždy zavřená

  /** Rozměry pro danou osu kladek Rc (poloměr kružnice, po které kladky obíhají). Délky mm, úhly rad. */
  function geometrie(p, Rc) {
    const h = p.hadicka, k = p.kladka, o = { Rc, kolize: {} };
    const s = h.stena, D = h.vnitrni + 2 * s;
    o.s = s; o.d = h.vnitrni; o.D = D; o.b = sirkaZplostele(D, s);
    o.N = k.pocet; o.rucni = p.pohon === 'klicka';
    // kladka
    const L = LOZISKA[k.lozisko]; o.L = k.druh === 'tistena' ? null : L; o.lem = k.druh === 'plast' ? 1 : 0;
    if (o.L) { o.M = 'M' + L.d; o.nl = k.lozisek || Math.max(1, Math.ceil((o.b - o.lem) / L.B - 1e-9)); o.hr = o.nl * L.B + o.lem; o.r = k.druh === 'plast' ? k.prumer / 2 : L.D / 2; }
    else { o.M = k.sroub; o.nl = 0; o.r = k.prumer / 2; o.hr = k.sirka > 0 ? k.sirka : Math.ceil(o.b + 0.5); }
    const S = SROUBY[o.M]; o.S = S; o.rMat = S.ok / 2 / Math.cos(PI / 6);
    // dráha
    o.g = 2 * s * (1 - p.draha.prit / 100);
    o.Rt = Rc + o.r + o.g;                                  // stěna dráhy
    o.Rh = o.Rt - D / 2;                                    // osa hadičky
    o.A = uhelDrahy(p) * RAD; o.beta = (o.A - PI) / 2;
    o.Re = Rc + o.r; o.vk = Math.min(1, 0.9 * o.g);         // obálka kladek a volno vpředu
    // výšky
    o.vz = 1.5;
    const dnoMin = o.rucni ? hloubkaHlavy('M6') + 1.5 : p.motor.vzor === 'bez' ? 3 : hloubkaHlavy(p.motor.sroub) + 1.2;
    o.dno = Math.max(p.skrin.dno, Math.ceil(dnoMin * 10) / 10);
    o.td = Math.max(p.rotor.kotouc, Math.ceil((hloubkaHlavy(o.M) + 1.2) * 10) / 10);   // dolní kotouč se zahloubenou hlavou
    o.th = p.rotor.kotouc;                                                            // horní kotouč
    o.zp = o.dno; o.zD0 = o.zp + o.vz; o.zD1 = o.zD0 + o.td;
    o.zl = o.zD1 + 0.5;                                     // spodek kladek = spodek prostoru hadičky
    o.zk1 = o.zl + o.hr; o.zb = o.zk1 + 0.5;                // vršek kladek, vršek skříně (= spodek horního kotouče)
    o.zc = o.zl + o.hr / 2;                                 // osa hadičky
    // kotouče a hvězdice rotoru
    o.Rd = Rc + S.hlava / 2 + 1.2;
    o.Rdh = Rc + Math.max(o.rMat, S.d / 2 + 1.3) + 0.8;
    o.Rp = o.Rd + 1;                                        // kapsa pro dolní kotouč
    o.Rs = Math.min(o.Rd - 0.5, o.Rt - D - 1);              // sloupky mezi kladkami – nedotknou se hadičky
    // hřídel / osa
    const m = p.motor;
    if (o.rucni) { o.osa = 'M6'; o.rb = 3; o.Rnaboj = 9; }
    else { o.rb = m.tvar === 'D' ? Math.max(0.5, m.ploska - m.hridel / 2) : m.hridel / 2; o.Rnaboj = (m.tvar === 'sest' ? m.hridel / Math.sqrt(3) : m.hridel / 2) + 2.6; }
    // stavěcí šroub M3 mezi dvěma kladkami: nejbližší místo, kde se sloupek zúží pod 2,4 mm
    const al = PI / o.N, rk = o.r + 1 + 1.2, sq = rk * rk - (Rc * Math.sin(al)) ** 2;
    o.Rstav = Math.min(o.Rs, sq > 0 ? Rc * Math.cos(al) - Math.sqrt(sq) : Infinity);
    o.zs = o.zD1 + 3.6; o.rs0 = o.rb + 1.8; o.konecHridele = o.rucni ? 0 : m.delka;
    // přívody: vodicí drážky hadičky po tečnách
    o.Wk = D + 0.2;
    o.Rf = o.Re + o.vk;
    const c = Math.cos(o.beta), si = Math.sin(o.beta), cr = o.Rt - o.Wk;
    o.t0 = Math.sqrt(Math.max(0, o.Rf * o.Rf - cr * cr));
    o.zkan = o.zc - D / 2;                                  // dno drážky – hadička leží v ose kladek
    let yf = Math.min(-(o.Rt * si + (o.t0 + p.skrin.privod) * c), -(Math.max(o.Rf, o.Rp) + 2));   // čelo vždy před rotorem
    o.slot = 6; o.odtok = p.skrin.odtok; o.stavak = !o.rucni;
    // šrouby víka
    o.sv = SROUBY.M3; o.rv = p.viko.spoj === 'vlozka' ? 2.05 : 1.25; o.viko = p.viko.druh;
    if (o.rucni && o.viko === 'plne') o.viko = 'okno';
    const rv = 2.05, vnitrX = y => cr / c + y * si / c;       // vnitřní stěna pravé drážky: x·cosβ − y·sinβ = Rt − Wk
    for (let i = 0; i < 80; i++) {
      const y = yf + rv + 2.4, x = vnitrX(y) - (rv + 1.8) / c;
      o.vs = [x, y];
      if (Math.hypot(x, y) >= o.Rf + rv + 1.6 || x < 0) break;
      yf -= 0.5;
    }
    o.yf = yf; o.yb = o.Rt + p.skrin.stena;
    o.tF = (-yf - o.Rt * si) / c;                            // délka rovné části až k čelu
    o.X = Math.max(o.Rt, o.Rt * c - o.tF * si) + p.skrin.stena;   // pod 180° se přívody rozbíhají a skříň je kvůli nim širší
    const rr = Math.max(o.X - rv - 2.4, (o.Rt + rv + 1.6) / Math.SQRT2);
    o.sroubyVika = [[-rr, rr], [rr, rr], [-o.vs[0], o.vs[1]], [o.vs[0], o.vs[1]]];
    if (o.vs[0] < o.slot / 2 + rv + 1.6) o.kolize.privody = true;
    // otvory motoru
    o.sm = o.rucni ? null : SROUBY[m.sroub]; o.otvoryM = [];
    const rHr = m.tvar === 'sest' ? m.hridel / Math.sqrt(3) : m.hridel / 2;
    o.rOs = o.rucni ? 0 : Math.max(m.osazeni > 0 ? m.osazeni / 2 + 0.3 : 0, rHr + 0.8);   // otvor ve dně: osazení, ale vždy projde i hřídel
    if (!o.rucni && m.vzor !== 'bez') {
      const n = m.vzor === 'kruh' ? m.pocet : m.vzor === 'dva' ? 2 : 4;
      const R = m.vzor === 'ctyri' ? m.roztec / Math.SQRT2 : m.roztec / 2, a0 = (m.vzor === 'ctyri' ? 45 : 0) + m.natoceni;
      for (let i = 0; i < n; i++) { const a = (a0 + i * 360 / n) * RAD; o.otvoryM.push([R * Math.cos(a), R * Math.sin(a) + m.posun]); }
      const rh = o.sm.hlava / 2 + 0.3;
      const sedi = o.otvoryM.filter(([x, y]) => { const q = Math.hypot(x, y); return q + rh <= o.Rf && q - o.sm.hlava / 2 >= o.rOs + 0.5; });
      if (m.vzor === 'kruh' && sedi.length >= Math.min(3, n)) o.otvoryM = sedi;   // stačí tři; kolidující se vynechají
      else if (sedi.length < n) o.kolize.motor = true;
    }
    if (!o.rucni && o.rOs + 2 > o.Rp) o.kolize.motor = true;
    // kolize rotoru
    o.mezeraKladek = 2 * Rc * Math.sin(al) - 2 * o.r;
    if (o.mezeraKladek < 3 - 1e-9) o.kolize.kladky = true;
    if (Rc - o.r - 1 < o.Rnaboj) o.kolize.naboj = true;
    if (o.stavak && o.Rstav < o.rs0 + 2.8 + 2) o.kolize.stavak = true;
    if (o.Rh < 2.5 * D) o.kolize.ohyb = true;
    return o;
  }
  /** Nejmenší osa kladek (po 0,5 mm), při které nic nekoliduje. */
  function autoRc(p) {
    const r = geometrie(p, 20).r;
    for (let Rc = Math.ceil(2 * (r + 4)) / 2; Rc <= 120; Rc += 0.5) if (!Object.keys(geometrie(p, Rc).kolize).length) return Rc;
    return null;
  }
  const delkaSroubu = (min, max = Infinity) => { const L = DELKY.find(x => x >= min - 1e-6); return L !== undefined && L <= max + 1e-6 ? L : (max < Infinity ? [...DELKY].reverse().find(x => x <= max) : undefined) || DELKY[DELKY.length - 1]; };

  function odvozene(p) {
    const RcAuto = autoRc(p), o = geometrie(p, p.draha.polomer > 0 ? p.draha.polomer : RcAuto || 60);
    o.RcAuto = RcAuto;
    // klička
    if (o.rucni) {
      o.tv = o.viko === 'zadne' ? 0 : Math.max(p.viko.tl, hloubkaHlavy('M3') + 1.2);
      o.zr = o.zb + o.tv + 1; o.tr = 6;                       // spodek a tloušťka ramene
      o.rameno = p.klicka.rameno > 0 ? p.klicka.rameno : Math.max(45, Math.ceil(o.Rdh + 14));
      o.hRuk = 34;                                            // výška rukojeti – pro šroub M5 × 40
      o.stoh = o.td - ZAPUST + (o.zb - o.zD1) + (o.zr + o.tr - o.zb);
    } else {
      o.stoh = o.td - ZAPUST + (o.zb - o.zD1) + o.th;
    }
    o.zMatice = o.rucni ? o.zr + o.tr : o.zb + o.th;          // plocha, na které leží matice os kladek
    o.Los = delkaSroubu(o.stoh + o.S.m - 0.3);
    o.precnivaSroub = Math.max(0, o.Los - o.stoh - o.S.m);
    if (!o.rucni) {
      const vrch = Math.max(o.zMatice + o.S.m + o.precnivaSroub + 1, p.motor.delka + 1.5);
      o.tv = Math.max(p.viko.tl, hloubkaHlavy('M3') + 1.2);
      o.hKapsa = o.viko === 'plne' ? Math.ceil((vrch - o.zb) * 10) / 10 : 0;
      o.tv = o.viko === 'zadne' ? 0 : Math.round((o.hKapsa + o.tv) * 100) / 100;
    } else {
      o.hKapsa = 0;
      o.LosaM6 = delkaSroubu(o.zMatice + SROUBY.M6.m - ZAPUST - 0.3);
    }
    o.hOtvoruVika = Math.min(o.zb - 1.5, 14);
    o.LvikoM3 = o.tv ? delkaSroubu(o.tv + 5, o.tv + o.hOtvoruVika - 0.5) : 0;
    o.LmotorM = o.sm ? delkaSroubu(o.dno - ZAPUST + (p.motor.sroub === 'M3' ? 3.5 : 9)) : 0;
    // úchyt
    o.priruba = p.skrin.uchyt !== 'zadny'; o.nozky = p.skrin.uchyt === 'nozky';
    if (o.priruba) {
      o.usiS = 14; o.usiT = Math.max(5, o.dno); o.usiY = Math.min(22, -o.yf - 2, o.yb - 4); o.usiX = o.X + 7.5; o.usiD = SROUBY.M4.dira;
      o.otvoryU = [];
      for (const x of [-1, 1]) for (const y of [-1, 1]) o.otvoryU.push([x * o.usiX, y * (o.usiY - 6)]);
      o.usiT = Math.min(o.usiT, o.zb - 2);
    }
    if (o.nozky) { const M = MOTORY[p.pohon].telo; o.nozVzadu = (M ? M.L : 0) + 8; o.nozVpredu = Math.max(25, Math.round(o.zMatice + (o.rucni ? 40 : 8))); o.nozY = o.yf - p.skrin.nozka; }
    o.W = 2 * (o.priruba ? o.X + o.usiS : o.X); o.DD = o.yb - o.yf;
    o.vyskaCelkem = Math.max(o.zb + o.tv, o.zMatice + o.S.m + o.precnivaSroub, o.konecHridele || 0, o.rucni ? o.zr + o.tr + 0.3 + o.hRuk : 0);
    const X = p.tisk.podlozkaX - 4, Y = p.tisk.podlozkaY - 4;
    o.vejde = (o.W <= X && o.DD <= Y) || (o.W <= Y && o.DD <= X);
    o.zubDrzeni = Math.max(0, (o.Wk - o.D * (1 - p.skrin.sevreni / 100)) / 2);   // výška žebírka v drážce
    o.delkaHadicky = o.Rh * o.A + 2 * o.tF + 2 * p.hadicka.volna;
    o.mezeraVlozeni = o.Rt - o.Rdh;                           // mezera, kterou se hadička zasouvá shora za kladky
    return o;
  }

  /* ---------------- hadička: průřez, dráha, síť ---------------- */
  /** Průtočný průřez hadičky zmáčknuté na vnější výšku h: dvě rovné stěny a půlkruhové konce, střední obvod se nemění. */
  function pruzez(D, s, h) {
    h = Math.min(D, h);
    const hi = h - 2 * s;
    if (hi <= 0) return 0;
    return PI * (D - h) / 2 * hi + PI * hi * hi / 4;
  }
  /** Bod stěny dráhy a normála dovnitř; u = délka po stěně od začátku oblouku (záporná = levá rovná část). */
  function stena(o, u) {
    const Lo = o.Rt * o.A, c = Math.cos(o.beta), s = Math.sin(o.beta);
    if (u < 0) return { P: [-o.Rt * c - u * s, -o.Rt * s + u * c], n: [c, s], rovne: true };
    if (u > Lo) { const t = u - Lo; return { P: [o.Rt * c - t * s, -o.Rt * s - t * c], n: [-c, s], rovne: true }; }
    const a = PI + o.beta - u / o.Rt;
    return { P: [o.Rt * Math.cos(a), o.Rt * Math.sin(a)], n: [-Math.cos(a), -Math.sin(a)], rovne: false };
  }
  /** Mezera od stěny k nejbližší kladce po normále (Infinity = kladka tam není). kladky = [[x, y]…] */
  function mezera(o, w, kladky) {
    let m = Infinity;
    for (const [x, y] of kladky) {
      const dx = x - w.P[0], dy = y - w.P[1], t = dx * w.n[0] + dy * w.n[1], q2 = dx * dx + dy * dy - t * t;
      if (t <= 0 || q2 >= o.r * o.r) continue;
      m = Math.min(m, t - Math.sqrt(o.r * o.r - q2));
    }
    return m;
  }
  const kladkyV = (o, fi) => Array.from({ length: o.N }, (_, i) => { const a = fi + 2 * PI * i / o.N; return [o.Rc * Math.cos(a), o.Rc * Math.sin(a)]; });
  /** Objem, který z hadičky vytlačí jedna kladka stojící v úhlu a (rad) – součet úbytku průřezu po délce. */
  function vytlaceny(o, a, krok = 0.1) {
    const kl = [[o.Rc * Math.cos(a), o.Rc * Math.sin(a)]], A0 = PI * o.d * o.d / 4, us = (PI + o.beta - a) * o.Rt, dos = o.r * 2 + o.D, Lo = o.Rt * o.A;
    let V = 0;
    for (let u = us - dos + krok / 2; u < us + dos; u += krok) {
      const w = stena(o, u), h = mezera(o, w, kl);
      if (h >= o.D) continue;
      const obl = Math.max(0, Math.min(u + krok / 2, Lo) - Math.max(u - krok / 2, 0)) / krok;   // podíl dílku ležící na oblouku (jinak by průběh průtoku skákal)
      V += (A0 - pruzez(o.D, o.s, h)) * krok * (1 - obl + obl * o.Rh / o.Rt);
    }
    return V;
  }
  /** Zploštění po délce hadičky při natočení rotoru fi: [{u, P, n, h}] – sklon náběhu omezený, aby hadička neskákala. */
  function profilHadicky(o, fi, volby = {}) {
    const Lo = o.Rt * o.A, vne = o.tF + (volby.presah ?? 22), krok = volby.krok || 0.8, kl = kladkyV(o, fi), B = [];
    const n = Math.ceil((Lo + 2 * vne) / krok);
    for (let i = 0; i <= n; i++) { const u = -vne + (Lo + 2 * vne) * i / n, w = stena(o, u); B.push({ u, P: w.P, n: w.n, h: Math.min(o.D, mezera(o, w, kl)) }); }
    const skl = 0.8 * (Lo + 2 * vne) / n;
    for (let i = 1; i <= n; i++) B[i].h = Math.min(B[i].h, B[i - 1].h + skl);
    for (let i = n - 1; i >= 0; i--) B[i].h = Math.min(B[i].h, B[i + 1].h + skl);
    return B;
  }
  /** Síť hadičky (jen náhled): trubka se skutečně zploštělým průřezem pod kladkami → {poz, idx}. */
  function hadickaSit(o, fi, volby = {}) {
    const B = profilHadicky(o, fi, volby), m = 28, poz = [], idx = [], np = B.length;
    const obrys = (L, rad, kam) => {   // stadion: ± rad v normále, L rovná část v z
      for (let j = 0; j < m; j++) {
        const a = 2 * PI * (j + 0.5) / m, ca = Math.cos(a), sa = Math.sin(a);
        kam.push([rad * ca, rad * sa + (sa > 0 ? L / 2 : -L / 2)]);
      }
    };
    for (const b of B) {
      const h = Math.max(b.h, 1.2 * o.s), L = PI * (o.D - h) / 2, e = [], i2 = [];
      obrys(L, h / 2, e); obrys(L, Math.max(0.03, h / 2 - o.s), i2);
      for (const [v, z] of e.concat(i2)) poz.push(b.P[0] + b.n[0] * (h / 2 + v), b.P[1] + b.n[1] * (h / 2 + v), o.zc + z);
    }
    const V = (i, j, vn) => i * 2 * m + (vn ? m : 0) + (j + m) % m;
    for (let i = 0; i < np - 1; i++) for (let j = 0; j < m; j++) {
      idx.push(V(i, j), V(i, j + 1), V(i + 1, j), V(i, j + 1), V(i + 1, j + 1), V(i + 1, j));
      idx.push(V(i, j, 1), V(i + 1, j, 1), V(i, j + 1, 1), V(i, j + 1, 1), V(i + 1, j, 1), V(i + 1, j + 1, 1));
    }
    for (let j = 0; j < m; j++) {
      idx.push(V(0, j), V(0, j, 1), V(0, j + 1), V(0, j + 1), V(0, j, 1), V(0, j + 1, 1));
      const q = np - 1; idx.push(V(q, j), V(q, j + 1), V(q, j, 1), V(q, j + 1), V(q, j + 1, 1), V(q, j, 1));
    }
    // orientace ven (kladný objem)
    let vol = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const a = 3 * idx[t], b = 3 * idx[t + 1], c = 3 * idx[t + 2];
      vol += poz[a] * (poz[b + 1] * poz[c + 2] - poz[b + 2] * poz[c + 1]) - poz[a + 1] * (poz[b] * poz[c + 2] - poz[b + 2] * poz[c]) + poz[a + 2] * (poz[b] * poz[c + 1] - poz[b + 1] * poz[c]);
    }
    if (vol < 0) for (let t = 0; t < idx.length; t += 3) { const x = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = x; }
    return { poz: new Float32Array(poz), idx: new Uint32Array(idx) };
  }

  /* ---------------- průtok, zvlnění, moment ---------------- */
  /** Modul pružnosti (MPa) z tvrdosti Shore A – Gentův vztah. */
  const modul = S => 0.0981 * (56 + 7.62336 * S) / (0.137505 * (254 - 2.54 * S));
  function prutok(p, o) {
    o = o || odvozene(p);
    const v = p.vypocet, A0 = PI * o.d * o.d / 4, r = { A0 };
    r.Vkladky = vytlaceny(o, PI / 2);                                     // mm³
    r.Vteor = 2 * PI * o.Rh * A0;
    r.V = Math.max(0, r.Vteor - o.N * r.Vkladky) / 1000;                   // ml/ot bez ztrát
    r.mlVypocet = r.V * v.ucinnost / 100;
    r.ml = v.mlNaOt > 0 ? v.mlNaOt : r.mlVypocet;                          // skutečně použitá hodnota
    r.kalibrovano = v.mlNaOt > 0;
    r.prutok = r.ml * v.otacky;                                            // ml/min
    r.otackyPro = r.ml > 0 ? v.prutok / r.ml : Infinity;
    r.krokuNaOt = v.kroku * v.mikrokrok * v.prevod;
    r.krokuNaMl = r.ml > 0 ? r.krokuNaOt / r.ml : Infinity;
    r.davkaOt = r.ml > 0 ? v.davka / r.ml : Infinity; r.davkaKroku = v.davka * r.krokuNaMl; r.davkaCas = r.davkaOt / v.otacky * 60;
    r.rychlost = r.prutok / 60 * 1000 / A0 / 1000;                          // m/s v hadičce
    // okamžitý průtok na výtlaku během jedné rozteče kladek (mm³ na radián)
    const KR = RAD, W = [], a0 = -o.beta + 0.35, n = 130;                  // kladka vyjíždí z oblouku směrem dopředu (úhel klesá)
    for (let i = 0; i <= n; i++) W.push(vytlaceny(o, a0 - i * KR, 0.2));
    const zas = W.findIndex(x => x < 1e-6), konec = zas < 0 ? n : zas, rozt = 2 * PI / o.N, M = 120;
    const dW = x => { const q = x / KR; if (q < 0 || q >= konec) return 0; const i = Math.floor(q); return (W[i + 1] - W[i]) / KR; };
    const Q = [];
    for (let j = 0; j < M; j++) {
      let q = A0 * o.Rh;
      for (let i = 0; i < Math.ceil(n * KR / rozt) + 1; i++) q += dW(j / M * rozt + i * rozt);
      Q.push(q);
    }
    r.prubeh = Q; r.stredni = Q.reduce((a, b) => a + b, 0) / M;
    r.vlna = r.stredni > 0 ? (Math.max(...Q) - Math.min(...Q)) / r.stredni * 100 : 0;
    r.zpet = Math.min(...Q) < 0;
    // moment – hrubý odhad: energie na zmáčknutí hadičky (ohyb + stlačení stěn) se nevrací, třecí ztráty 40 %
    const E = modul(p.hadicka.shore), prit = p.draha.prit / 100;
    r.E = E;
    r.Uohyb = E * o.s * o.s / 24 * 4 * PI; r.Ustlac = E * o.b * 2 * o.s * prit * prit / 2;   // N·mm na mm délky
    const kladekVoblouku = Math.max(1, o.A / (2 * PI) * o.N);
    r.Mhad = (r.Uohyb + r.Ustlac) * o.Rh * kladekVoblouku;
    r.tlak = 0.00981 * v.vyska;                                              // MPa (voda)
    r.Mtlak = r.tlak * r.V * 1000 / (2 * PI);
    r.M = (r.Mhad + r.Mtlak) / 0.6;                                          // N·mm
    r.podil = o.rucni ? 0 : r.M / p.motor.moment;
    r.silaRuky = o.rucni ? r.M / o.rameno : 0;                               // N na rukojeti
    r.vykon = r.M / 1000 * v.otacky * 2 * PI / 60;                           // W
    return r;
  }
  /** Skutečný objem na otáčku z měření (ml / otáčky); 0 = nezměřeno. */
  const mlZMereni = v => (v.kalMl > 0 && v.kalOtacek > 0 ? Math.round(v.kalMl / v.kalOtacek * 10000) / 10000 : 0);

  /* ---------------- kontroly ---------------- */
  function kontroly(p) {
    const H = [], o = odvozene(p), q = prutok(p, o), f = (x, d = 2) => fmt(x, d), k = p.kladka, h = p.hadicka, m = p.motor;
    const add = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole || [], oprava });
    const jedna = (text, pole, hodnota) => ({ text, pole, hodnota });
    const autoP = p.draha.polomer > 0 && o.RcAuto ? jedna(`osa kladek automaticky (${f(o.RcAuto, 1)} mm)`, 'draha.polomer', 0) : undefined;
    // pohon
    if (!o.rucni) {
      if (m.tvar === 'D' && !(m.ploska > m.hridel / 2 + 0.2 && m.ploska < m.hridel - 0.05)) {
        const x = Math.round(m.hridel * 0.9 * 100) / 100;
        add('chyba', `Hřídel Ø ${f(m.hridel)} mm nemůže mít přes plošku ${f(m.ploska)} mm – naměří se mezi ploškou a protější stranou, tedy o něco méně než průměr.`, ['motor.ploska'], jedna(`přes plošku ${f(x)} mm`, 'motor.ploska', x));
      }
      const potreba = o.zs + 1.5;
      if (m.delka < potreba) {
        const x = Math.ceil(potreba);
        add('chyba', `Hřídel dlouhá ${f(m.delka, 1)} mm nedosáhne ke stavěcímu šroubu rotoru (potřeba aspoň ${f(potreba, 1)} mm od příruby motoru). Použijte motor s delší hřídelí${p.skrin.dno > o.dno - 0.05 && p.skrin.dno > 3 ? ', nebo ztenčete dno' : ''}.`,
          ['motor.delka', 'skrin.dno'], p.skrin.dno > 3 && potreba - (o.dno - Math.max(3, geometrie(Object.assign(kopie(p), { skrin: Object.assign(kopie(p.skrin), { dno: 3 }) }), o.Rc).dno)) <= m.delka ? jedna('dno co nejtenčí', 'skrin.dno', 3) : jedna(`hřídel ${x} mm`, 'motor.delka', x));
      }
      if (m.vzor === 'bez') add('info', 'Motor nemá v návrhu žádné šrouby – přichyťte ho jinak, skříň se jinak bude otáčet s ním.', ['motor.vzor']);
      if (['dc37', 'dc25'].includes(p.pohon)) add('info', `Rozměry převodového motoru jsou typické (${AKTUALIZACE}) – výrobci se liší, změřte hřídel i rozteč šroubů.`, ['motor.roztec']);
    } else {
      if (p.viko.druh === 'plne') add('info', 'Klička prochází víkem – místo plného víka se použije víko s okénkem.', ['viko.druh']);
      if (p.klicka.rameno > 0 && p.klicka.rameno < o.Rdh + 13) add('chyba', `Rameno kličky ${f(p.klicka.rameno, 0)} mm je kratší než rotor – rukojeť by na něj nevyšla.`, ['klicka.rameno'], jedna('rameno automaticky', 'klicka.rameno', 0));
    }
    // rozměry rotoru
    if (!o.RcAuto) {
      if (o.kolize.motor || !o.rucni) add('chyba', 'Pro tyto rozměry motoru a hadičky nejde najít velikost čerpadla, při které by se šrouby motoru vešly dovnitř.', ['motor.roztec', 'motor.osazeni'], { text: 'motor NEMA 17', zmeny: Object.assign({ pohon: 'nema17' }, Object.fromEntries(Object.entries(MOTORY.nema17.m).map(([a, b]) => ['motor.' + a, b]))) });
      else add('chyba', 'Pro toto zadání nejde najít rozumnou velikost čerpadla.', ['draha.uhel'], jedna('úhel dráhy automaticky', 'draha.uhel', 0));
    }
    if (o.kolize.kladky) add('chyba', `Kladky se dotýkají nebo jsou skoro u sebe (mezera ${f(o.mezeraKladek, 1)} mm, potřeba 3 mm).`, ['draha.polomer', 'kladka.pocet'], autoP);
    if (o.kolize.naboj) add('chyba', 'Kladky zasahují do středu rotoru – kolem hřídele nezbývá dost materiálu.', ['draha.polomer'], autoP);
    else if (o.kolize.stavak) add('chyba', 'Do středu rotoru se nevejde stavěcí šroub s maticí.', ['draha.polomer'], autoP);
    if (o.kolize.motor && o.RcAuto) add('chyba', 'Šrouby motoru vycházejí pod stěnu dráhy – nešly by utáhnout. Čerpadlo musí být větší.', ['draha.polomer', 'motor.roztec'], autoP);
    if (o.kolize.privody) add('chyba', 'Mezi přívody hadičky nezbývá místo na šrouby víka.', ['draha.uhel', 'draha.polomer'], autoP || jedna('úhel dráhy automaticky', 'draha.uhel', 0));
    if (o.kolize.ohyb && !['kladky', 'naboj'].some(x => o.kolize[x])) add('varovani', `Hadička se ohýbá na poloměr jen ${f(o.Rh, 1)} mm – může se zlomit. Pro hadičku Ø ${f(o.D, 1)} mm je vhodné aspoň ${f(2.5 * o.D, 0)} mm.`, ['draha.polomer'], autoP);
    // kladky
    if (k.druh === 'plast' && o.r - o.L.D / 2 < 1.6) { const x = o.L.D + 4; add('chyba', `Plášť kolem ložiska Ø ${o.L.D} mm by měl stěnu jen ${f(Math.max(0, o.r - o.L.D / 2), 1)} mm.`, ['kladka.prumer'], jedna(`plášť Ø ${x} mm`, 'kladka.prumer', x)); }
    if (k.druh === 'tistena' && o.r - o.S.dira / 2 < 2.4) { const x = Math.ceil(o.S.dira + 6); add('chyba', `Kladka Ø ${f(k.prumer, 1)} mm má kolem šroubu ${o.M} jen tenkou stěnu.`, ['kladka.prumer', 'kladka.sroub'], jedna(`kladka Ø ${x} mm`, 'kladka.prumer', x)); }
    if (o.hr < o.b - 0.01) {
      const u = o.L ? 'kladka.lozisek' : 'kladka.sirka';
      add('chyba', `Kladka je široká ${f(o.hr, 1)} mm, ale zmáčknutá hadička se roztáhne na ${f(o.b, 1)} mm. Kraje by zůstaly otevřené a kapalina by protékala.`, [u], jedna(o.L ? 'počet ložisek automaticky' : 'šířka automaticky', u, 0));
    }
    if (o.mezeraVlozeni < 2 * o.s + 0.3) {
      const x = Math.ceil(2 * (o.rMat + 0.8 + 2 * o.s + 0.4 - o.g)) + 1, pr = o.L ? Math.max(x, o.L.D + 4) : x;
      add('varovani', `Mezi horním kotoučem a stěnou je jen ${f(o.mezeraVlozeni, 1)} mm – zmáčknutá hadička (${f(2 * o.s, 1)} mm) tudy nepůjde zasunout. Pomůže větší kladka.`, ['kladka.prumer', 'kladka.lozisko'],
        { text: o.L ? `ložisko s pláštěm Ø ${pr} mm` : `kladka Ø ${pr} mm`, zmeny: Object.assign({ 'kladka.prumer': pr }, o.L ? { 'kladka.druh': 'plast' } : {}, p.draha.polomer > 0 ? { 'draha.polomer': 0 } : {}) });
    }
    if (k.druh === 'tistena') add('info', 'Tištěná kladka se na šroubu třením zahřívá a obrušuje – namažte ji a hodí se jen pro pomalý nebo občasný chod.', ['kladka.druh']);
    // uzavření a přitlačení
    const A = o.A / RAD, min = 360 / o.N + REZERVA;
    if (A < min) {
      add('chyba', `Hadička není pořád zavřená: dráha má ${f(A, 0)}°, ale kladky jsou od sebe ${f(360 / o.N, 0)}°. Ve chvíli mezi dvěma kladkami by kapalina protekla zpět.`, ['draha.uhel', 'kladka.pocet'], jedna('úhel dráhy automaticky', 'draha.uhel', 0));
    }
    if (A < 150) add('varovani', `Dráha jen ${f(A, 0)}° – přívody se rozbíhají do stran a skříň je kvůli nim zbytečně široká.`, ['draha.uhel'], jedna('úhel dráhy automaticky', 'draha.uhel', 0));
    if (p.draha.prit < 5) add('varovani', `Přitlačení ${f(p.draha.prit, 0)} % skoro neuzavírá – stačí nepřesnost tisku a čerpadlo netáhne.`, ['draha.prit'], jedna('přitlačení 15 %', 'draha.prit', 15));
    if (p.draha.prit > 35) add('chyba', `Přitlačení ${f(p.draha.prit, 0)} % je příliš – motor to neutáhne a hadička se rychle zničí.`, ['draha.prit'], jedna('přitlačení 15 %', 'draha.prit', 15));
    else if (p.draha.prit > 25) add('varovani', `Přitlačení ${f(p.draha.prit, 0)} % zbytečně zatěžuje motor i hadičku, obvykle stačí 10–25 %.`, ['draha.prit'], jedna('přitlačení 20 %', 'draha.prit', 20));
    // hadička
    if (o.s < 0.15 * o.d) { const x = Math.ceil(0.2 * o.d * 10) / 10; add('varovani', `Stěna ${f(o.s, 1)} mm je na hadičku s vnitřkem ${f(o.d, 1)} mm tenká – po zmáčknutí se nevrátí do kulata a nenasaje.`, ['hadicka.stena'], jedna(`stěna ${f(x, 1)} mm`, 'hadicka.stena', x)); }
    if (o.s > 0.9 * o.d) add('info', `Stěna ${f(o.s, 1)} mm je proti vnitřku ${f(o.d, 1)} mm silná – čerpadlo půjde ztuha.`, ['hadicka.stena']);
    if (h.shore > 70) add('varovani', `Tvrdost ${f(h.shore, 0)} Shore A je na peristaltické čerpadlo moc – hledejte hadičku 45–65.`, ['hadicka.shore'], jedna('tvrdost 60', 'hadicka.shore', 60));
    if (p.skrin.sevreni < 4) add('varovani', 'Hadička v přívodech skoro nedrží – rotor si ji postupně vtáhne dovnitř.', ['skrin.sevreni'], jedna('sevření 10 %', 'skrin.sevreni', 10));
    if (p.skrin.sevreni > 20) add('varovani', `Sevření ${f(p.skrin.sevreni, 0)} % v přívodech znatelně přiškrtí hadičku.`, ['skrin.sevreni'], jedna('sevření 10 %', 'skrin.sevreni', 10));
    // víko
    if (o.viko === 'zadne') add('varovani', 'Bez víka může hadička z dráhy vylézt nahoru a rotor je volně přístupný prstům.', ['viko.druh'], jedna('víko s okénkem', 'viko.druh', 'okno'));
    else if (o.viko === 'okno') add('info', 'Okénkem je rotor přístupný – za chodu do něj nesahejte.', ['viko.druh']);
    if (!o.odtok) add('varovani', 'Skříň nemá odtok – při prasklé hadičce se naplní a kapalina steče otvorem hřídele do motoru.', ['skrin.odtok'], jedna('zapnout odtok', 'skrin.odtok', true));
    // pohon a otáčky
    if (p.vypocet.otacky > 200) add('varovani', `${f(p.vypocet.otacky, 0)} ot/min je hodně – nad 200 ot/min se hadička rychle opotřebí a nestihne se vracet do kulata.`, ['vypocet.otacky'], jedna('100 ot/min', 'vypocet.otacky', 100));
    if (q.otackyPro > 200) add('varovani', `Pro průtok ${f(p.vypocet.prutok, 0)} ml/min by se rotor musel točit ${f(q.otackyPro, 0)}× za minutu. Vezměte větší hadičku.`, ['vypocet.prutok', 'hadicka.vnitrni'], jedna(`průtok ${f(Math.max(0.01, Math.floor(q.ml * 1000) / 10), 1)} ml/min`, 'vypocet.prutok', Math.max(0.01, Math.floor(q.ml * 1000) / 10)));
    if (!o.rucni && q.podil > 1) add('varovani', `Odhad potřebného momentu ${f(q.M / 1000, 2)} N·m je větší než moment motoru ${f(m.moment / 1000, 2)} N·m – motor se nejspíš neroztočí. Pomůže menší hadička, silnější motor nebo převodovka.`, ['motor.moment', 'hadicka.vnitrni']);
    else if (!o.rucni && q.podil > 0.6) add('varovani', `Moment motoru má jen malou rezervu (odhad ${f(q.M / 1000, 2)} z ${f(m.moment / 1000, 2)} N·m). Krokový motor může ztrácet kroky.`, ['motor.moment']);
    if (o.rucni && q.silaRuky > 40) add('varovani', `Na kličku by bylo potřeba tlačit silou asi ${f(q.silaRuky, 0)} N – prodlužte rameno nebo vezměte měkčí hadičku.`, ['klicka.rameno', 'hadicka.shore'], (x => (x <= 150 ? jedna(`rameno ${x} mm`, 'klicka.rameno', x) : undefined))(Math.ceil(q.M / 38)));
    if (p.vypocet.mlNaOt > 0 && Math.abs(q.ml / q.V - 1) > 0.5) add('varovani', `Změřený objem ${f(q.ml, 2)} ml/ot se hodně liší od výpočtu (${f(q.V, 2)} ml/ot) – zkontrolujte měření, přitlačení i zadanou hadičku.`, ['vypocet.mlNaOt'], jedna('počítat bez měření', 'vypocet.mlNaOt', 0));
    // tisk
    if (!o.vejde) add('chyba', `Skříň ${f(o.W, 0)} × ${f(o.DD, 0)} mm se nevejde na podložku ${f(p.tisk.podlozkaX, 0)} × ${f(p.tisk.podlozkaY, 0)} mm.`, ['draha.polomer', 'tisk.podlozkaX'], autoP || (o.priruba && geometrieVejde(p, o) ? jedna('bez příruby', 'skrin.uchyt', 'zadny') : undefined));
    if (p.tisk.uhel > 50) add('info', `Povolený převis ${f(p.tisk.uhel, 0)}° – díly jsou navržené na 45°.`, ['tisk.uhel']);
    if (!hadickaId(h)) add('info', 'Vlastní rozměr hadičky – průměr i stěnu změřte, na desetinách milimetru u stěny záleží.', ['hadicka.stena']);
    add('info', 'Čerpadlo není zdravotnický přístroj: nepoužívejte ho na infuze, léky ani výživu sondou. Pro potraviny a akvárium vyberte hadičku k tomu určenou – kapalina se dotýká jen jí.');
    add('info', 'Prasklá hadička znamená únik. Elektroniku dejte nad hladinu a čerpadlo namontujte vývody dolů, aby kapalina odtekla odtokem. V klidu může kapalina pomalu přetékat, když kladky netěsní.');
    return H;
  }
  const geometrieVejde = (p, o) => { const X = p.tisk.podlozkaX - 4, Y = p.tisk.podlozkaY - 4, W = 2 * o.X; return (W <= X && o.DD <= Y) || (W <= Y && o.DD <= X); };
  /** Postupně použije navržené opravy (nejdřív chyby); nic, co by přidalo chybu, nepoužije. */
  function opravVse(p, kol = 25) {
    let q = normalizuj(p).p; const kroky = [], bez = new Set();
    const chyb = x => kontroly(x).filter(h => h.uroven === 'chyba').length;
    for (let i = 0; i < kol; i++) {
      const H = kontroly(q).filter(h => h.oprava && h.uroven !== 'info' && !bez.has(h.oprava.text)).sort((a, b) => (a.uroven === 'chyba' ? 0 : 1) - (b.uroven === 'chyba' ? 0 : 1));
      if (!H.length) break;
      const h = H[0], n = kopie(q);
      for (const [c, v] of Object.entries(h.oprava.zmeny || { [h.oprava.pole]: h.oprava.hodnota })) G.poloz(n, c, v);
      const nn = normalizuj(n).p;
      if (JSON.stringify(nn) === JSON.stringify(q) || (h.uroven !== 'chyba' && chyb(nn) > chyb(q))) { bez.add(h.oprava.text); continue; }
      q = nn; kroky.push(h.oprava.text);
    }
    return { p: q, kroky, zbyva: kontroly(q).filter(h => h.uroven !== 'info') };
  }

  /* ---------------- kalibrace ---------------- */
  function kalibrace(p) {
    const rada = (z, k, min, des = 100) => [-2, -1, 0, 1, 2].map(i => Math.max(min, Math.round((z + i * k) * des) / des));
    const R = [{ id: 'draha', nazev: 'Oblouk dráhy s pěti mezerami', hodnoty: rada(p.draha.prit, p.tisk.krokPrit, 0), jednotka: '% přitlačení', pole: 'draha.prit',
      navod: 'Na rameno nasaďte svou kladku, podél stěny položte hadičku a do jejího konce foukejte. Vyberte nejmenší číslo, u kterého už vzduch neprojde.' }];
    if (p.pohon !== 'klicka') R.push({ id: 'hridel', nazev: 'Otvory na hřídel motoru', hodnoty: rada(p.vule.hridel, p.tisk.krokVule, MEZE['vule.hridel'][0]), jednotka: 'mm vůle', pole: 'vule.hridel', navod: 'Vyberte nejtěsnější otvor, který jde na hřídel nasadit rukou.' });
    if (p.kladka.druh === 'plast') R.push({ id: 'lozisko', nazev: 'Kapsy na ložisko', hodnoty: rada(p.vule.lozisko, p.tisk.krokVule, MEZE['vule.lozisko'][0]), jednotka: 'mm vůle', pole: 'vule.lozisko', navod: 'Ložisko má jít zamáčknout palcem a samo nevypadnout.' });
    if (p.kladka.druh === 'tistena' || p.pohon === 'klicka') R.push({ id: 'cep', nazev: 'Otvory na šroub jako osu', hodnoty: rada(p.vule.cep, p.tisk.krokVule, MEZE['vule.cep'][0]), jednotka: 'mm vůle', pole: 'vule.cep', navod: 'Na šroubu se má vzorek volně točit, ale neviklat.' });
    return R;
  }

  /* ---------------- kusovník, odhady ---------------- */
  function kusovnik(p, model) {
    const o = odvozene(p), r = [], ks = p.tisk.sady, kup = (nazev, n, pozn) => r.push({ druh: 'nakup', nazev, ks: n * ks, pozn: pozn || '' });
    if (model) for (const d of model.dily) r.push({ druh: 'tisk', nazev: d.nazev, ks: (d.ks || 1) * ks, d, pozn: d.pozn || '' });
    kup(`Hadička ${nazevHadicky(p.hadicka)}`, 1, `${HMOTY[p.hadicka.hmota].nazev}, ${fmt(p.hadicka.shore, 0)} Shore A, délka ${fmt(Math.ceil(o.delkaHadicky / 10) * 10, 0)} mm (dráha a konce po ${fmt(p.hadicka.volna, 0)} mm)`);
    if (o.L) kup(`Ložisko ${p.kladka.lozisko}`, o.N * o.nl, `${o.L.d} × ${o.L.D} × ${o.L.B} mm, ${o.nl} na kladku`);
    kup(`Šroub ${o.M} × ${o.Los}, zápustná hlava`, o.N, 'osy kladek, zároveň drží rotor pohromadě');
    kup(`Matice ${o.M} samojistná`, o.N, 'na osy kladek');
    if (!o.rucni) {
      kup(MOTORY[p.pohon].nazev, 1, MOTORY[p.pohon].popis);
      if (o.otvoryM.length) kup(`Šroub ${p.motor.sroub} × ${o.LmotorM}, zápustná hlava`, o.otvoryM.length, 'motor ke skříni, zevnitř');
      if (p.motor.sroub === 'M5' && o.otvoryM.length) kup('Matice M5', o.otvoryM.length, 'za přírubu motoru');
      kup('Stavěcí šroub M3 × 8 bez hlavy', 1, 'rotor na hřídel'); kup('Matice M3', 1, 'do kapsy v rotoru');
    } else {
      kup(`Šroub M6 × ${o.LosaM6}, zápustná hlava`, 1, 'osa rotoru, zespodu skříně'); kup('Matice M6', 1, 'utáhne osu ke dnu'); kup('Matice M6 samojistná', 1, 'nahoře na kličce, jen lehce');
      kup('Šroub M5 × 40, zápustná hlava', 1, 'rukojeť'); kup('Matice M5 samojistná', 1, 'rukojeť, jen lehce');
    }
    if (o.tv) { kup(`Šroub M3 × ${o.LvikoM3}, zápustná hlava`, 4, 'víko'); if (p.viko.spoj === 'vlozka') kup('Závitová vložka M3, otvor Ø 4,1 mm', 4, 'zatavit páječkou do skříně'); }
    if (o.nozky) { kup(`Šroub M4 × ${delkaSroubu(o.usiT + 6 + 3)}`, 4, 'nožky k přírubě'); kup('Matice M4', 4, 'nožky k přírubě'); }
    return r;
  }
  function odhadSlicer(dily, p) {
    const mat = MATERIALY[p.tisk.material], ks = p.tisk.sady, vypln = p.tisk.vypln / 100;
    let V = 0, Vp = 0, n = 0;
    for (const d of dily) { const k = d.ks || 1, sk = Math.min(d.objem, (d.plocha || 0) * p.tisk.steny * 0.45); V += k * (sk + (d.objem - sk) * vypln); Vp += k * d.objem; n += k; }
    const od = G.odhadTisku(V * ks, mat.hustota, { dilu: n * ks });
    return Object.assign(od, { V: V * ks, kusu: n * ks, gPlny: Vp * ks / 1000 * mat.hustota });
  }
  function popis(p) { const o = odvozene(p); return `${MOTORY[p.pohon].nazev} · hadička ${nazevHadicky(p.hadicka)} · ${o.N} kladky Ø ${fmt(2 * o.r, 1)} mm`; }

  const TYP = 'peristaltika';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = t => G.nactiProjektJson(t, TYP, normalizuj, 'Peristaltické čerpadlo');
  const API = {
    AKTUALIZACE, HADICKY, HMOTY, LOZISKA, SROUBY, MOTORY, MATERIALY, BARVY, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, ZAPUST, REZERVA,
    normalizuj, predvolba, hadickaId, nazevHadicky, motorZTabulky, hloubkaHlavy, sirkaZplostele, geometrie, autoRc, odvozene,
    pruzez, stena, mezera, kladkyV, vytlaceny, profilHadicky, hadickaSit, modul, prutok, mlZMereni, kontroly, opravVse, kalibrace, kusovnik, odhadSlicer, popis,
    ulozProjekt, nactiProjekt, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt,
  };
  API.postav = (w, p, volby) => (uzel ? require('./stavba.js') : window.PERI_STAVBA).postav(w, p, volby, API);
  if (uzel) module.exports = API; else window.PERI = API;
})();
