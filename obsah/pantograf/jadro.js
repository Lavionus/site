/* Pantograf – jádro generátoru (bez DOM a bez three.js, spustitelné v node).

   Mechanismus (klasický rovnoběžníkový pantograf, 4 ramena ve dvou vrstvách):
     rameno 1 (spodní vrstva L0): V ─── A(k) ─── O   (O = kotva, pevný bod)
     rameno 2 (horní vrstva L1):  V ─── B(k) ─── P   (P = držák tužky)
     rameno 3 (L1, ∥ rameno 2):   A ─── C(k)          (C = vodicí hrot)
     rameno 4 (L0, ∥ rameno 1):   B ─── C(k)
   |VO| = |VP| = L; pro poměr k:  n = L / k (B na rameni 2, C na rameni 3),  m = L − n (A na rameni 1, C na rameni 4).
   V-A-C-B je rovnoběžník, C = V + m·u + n·w (u = směr V→O, w = směr V→P) leží vždy na úsečce OP a |OP| = k·|OC|:
   zvětšení = kotva O, hrot v C, tužka v P; zmenšení = prohození (hrot v P, tužka v C).
   Ramena stejné vrstvy jsou rovnoběžná (1 ∥ 4, 2 ∥ 3) – nesmí se k sobě přiblížit na šířku ramene (meze úhlu θ ve V).

   Souřadnice: kotva O v počátku, rovina stolu z = 0, spodek spodní vrstvy z = h (výška ramen nad papírem).
   Rozměry šroubů, per a pevnosti materiálů jsou typické – ověřit měřením (12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt, kopie = G.kopie;
  const RAD = Math.PI / 180;

  /* ---------------- tabulky (typické – ověřit měřením, 12/2026) ---------------- */
  /** Hustota (g/cm³) a přípustné přetvoření pružných dílů – zacvakávací čep, jazýčky držáku (%). */
  const MATERIALY = {
    PETG: { nazev: 'PETG', hustota: 1.27, eps: 4 },
    PLA: { nazev: 'PLA', hustota: 1.24, eps: 2.5 },
    ABS: { nazev: 'ABS', hustota: 1.04, eps: 3 },
    ASA: { nazev: 'ASA', hustota: 1.07, eps: 3 },
    PA: { nazev: 'PA (nylon)', hustota: 1.14, eps: 6 },
  };
  /** Šrouby kloubů: d, podložka DIN 125 (tloušťka, Ø), pojistná matice DIN 985 s nylonovou vložkou (výška), klíč, matice ISO 4032 (výška),
      vrták pro průchozí otvor ISO 273 střední řada, kloboučková matice DIN 1587 (výška, hloubka závitu), distanční trubička (vnější Ø × stěna),
      hlava ISO 7380 (Ø, výška) – typické – ověřit (12/2026). */
  const SROUBY = {
    M3: { d: 3, podlozka: 0.5, podlozkaD: 7, pojistna: 4.0, s: 5.5, m: 2.4, vrtak: 3.4, klobouk: { h: 6, zavit: 4 }, trubka: { D: 5, s: 1 }, hlava: { D: 5.7, k: 1.65 } },
    M4: { d: 4, podlozka: 0.8, podlozkaD: 9, pojistna: 5.0, s: 7, m: 3.2, vrtak: 4.5, klobouk: { h: 8, zavit: 5.5 }, trubka: { D: 6, s: 1 }, hlava: { D: 7.6, k: 2.2 } },
    M5: { d: 5, podlozka: 1.0, podlozkaD: 10, pojistna: 5.0, s: 8, m: 4.7, vrtak: 5.5, klobouk: { h: 10, zavit: 7 }, trubka: { D: 8, s: 1.5 }, hlava: { D: 9.5, k: 2.75 } },
    M6: { d: 6, podlozka: 1.6, podlozkaD: 12, pojistna: 6.0, s: 10, m: 5.2, vrtak: 6.6, klobouk: { h: 12, zavit: 8.5 }, trubka: { D: 10, s: 2 }, hlava: { D: 10.5, k: 3.3 } },
  };
  const DELKY_SROUBU = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 30, 35, 40, 45, 50, 55, 60];
  const delkaSroubu = L => DELKY_SROUBU.find(x => x >= L - 0.3) || Math.ceil(L / 5) * 5;
  /** Nejdelší normalizovaný šroub, který nepřesáhne L (do kloboučkové matice – nesmí dosednout na dno). */
  const delkaSroubuMax = L => [...DELKY_SROUBU].reverse().find(x => x <= L + 1e-9) || DELKY_SROUBU[0];
  /** Materiály ramen pro výrobu bez 3D tiskárny – typické polotovary a hustoty (typické – ověřit, 12/2026). */
  const VYROBA = {
    tisk: { nazev: '3D tisk' },
    preklizka: { nazev: 'překližka', hustota: 0.65, sirka: 25, tloustka: 6, sroub: 'M5', spoj: 'sroub', stena: 4, prorez: 3, deska: [600, 300], kov: false,
      prurezy: [[20, 4], [25, 6], [30, 6], [30, 8], [40, 10]] },
    lista: { nazev: 'masivní lišta', hustota: 0.55, sirka: 25, tloustka: 8, sroub: 'M5', spoj: 'sroub', stena: 5, prorez: 3, delka: 2000, kov: false,
      prurezy: [[20, 5], [25, 8], [30, 10], [40, 10]] },
    hlinik: { nazev: 'hliník – plochá tyč', hustota: 2.7, sirka: 20, tloustka: 4, sroub: 'M5', spoj: 'trubicka', stena: 2.5, prorez: 2, delka: 1000, kov: true, roh: 2,
      prurezy: [[15, 3], [20, 3], [20, 4], [25, 4], [30, 5]] },
    ocel: { nazev: 'ocel – pásovina', hustota: 7.85, sirka: 20, tloustka: 4, sroub: 'M5', spoj: 'trubicka', stena: 2, prorez: 2, delka: 1000, kov: true, roh: 2,
      prurezy: [[15, 3], [20, 3], [20, 4], [25, 5], [30, 5]] },
  };
  /** Formáty papíru (delší × kratší strana, mm). */
  const FORMATY = { A6: [148, 105], A5: [210, 148], A4: [297, 210], A3: [420, 297], A2: [594, 420], Letter: [279, 216], vlastni: null };
  /** Psací potřeby – rozsah průměru těla v místě upnutí (mm), typické – ověřit posuvkou (12/2026). */
  const PERA = [
    { id: 'tuzka', nazev: 'tužka šestihranná', min: 6.8, max: 8.0 },
    { id: 'jumbo', nazev: 'tužka trojhranná / jumbo', min: 8.5, max: 10.5 },
    { id: 'liner', nazev: 'liner (fineliner)', min: 7.5, max: 9.5 },
    { id: 'propiska', nazev: 'propiska (kuličkové pero)', min: 8.0, max: 11.0 },
    { id: 'fix', nazev: 'fix / fixa', min: 9.0, max: 12.0 },
    { id: 'popisovac', nazev: 'popisovač permanentní', min: 11.0, max: 15.0 },
    { id: 'versatilka', nazev: 'versatilka / mikrotužka', min: 7.5, max: 9.0 },
  ];
  /** Tuha nebo náplň do dutého čepu v C (zmenšení), typické – ověřit (12/2026). */
  const TUHY = [
    { id: 't2', nazev: 'tuha 2 mm (versatilka)', d: 2.0 },
    { id: 't315', nazev: 'tuha 3,15 mm', d: 3.15 },
    { id: 'napln', nazev: 'náplň propisky tenká', d: 3.0 },
    { id: 't14', nazev: 'tuha 1,4 mm', d: 1.4 },
  ];

  const NAZVY = {
    rezim: { zvetseni: 'zvětšení', zmenseni: 'zmenšení', oboji: 'zvětšení i zmenšení' },
    klouby: { zacvak: 'zacvakávací čepy', sroub: 'šrouby s pojistnou maticí' },
    kotva: { sroub: 'přišroubovaná', pripinacky: 'připíchnutá připínáčky', prisavka: 'na přísavky', zavazi: 'se závažím' },
    nozky: { V: 'pod vrcholem V', VB: 'pod V a B', VAB: 'pod V, A a B' },
    spoj: { sroub: 'šroub + pojistná matice', trubicka: 'šroub s distanční trubičkou', nyt: 'nýt s podložkami (kov)' },
    nozka: { matice: 'kloboučková matice DIN 1587', kluzak: 'nábytkový kluzák' },
    laser: { rez: 'otvory vyříznout', vrtani: 'otvory jen označit a vrtat' },
  };
  NAZVY.kotva.sverka = 'destička se šroubovou svěrkou';

  const VYCHOZI = {
    verze: 1, nazev: 'Pantograf',
    rezim: 'oboji',
    pomery: '1,5; 2; 2,5; 3; 4; 5; 6; 8; 10',
    plocha: { format: 'A4', sirka: 297, vyska: 210, auto: true },
    ramena: { delka: 300, sirka: 18, tloustka: 6, vyska: 10, mezera: 0 },
    klouby: { typ: 'zacvak', cep: 6, vule: 0.3, sroub: 'M4' },
    hrot: { cep: 6, knob: 16, prodlouzeni: 1 },
    drzak: { pero: 'fix', min: 9, max: 12, delka: 26, stena: 2 },
    tuha: { prumer: 2 },
    kotva: { typ: 'sroub', prumer: 60, tloustka: 4, cep: 8 },
    nozky: { kde: 'VB', prumer: 16 },
    sestaveni: { pomer: 2, stejne: true, A: 2, B: 2, C3: 2, C4: 2, loket: 1, uhel: 90 },
    mech: { uhelMin: 15, uhelMax: 160 },
    tisk: { material: 'PETG', vrstva: 0.2, uhel: 45, podlozkaX: 220, podlozkaY: 220, vuleSpoje: 0.15, krok: 0.1, kalibrace: false, popisky: true, hloubka: 0.6 },
    vyroba: { material: 'tisk', spoj: 'sroub', nozka: 'matice', polotovar: 2000, deskaSirka: 300, roh: 3, laser: 'rez', format: 'A4' },
  };
  const MEZE = {
    'plocha.sirka': [20, 2000], 'plocha.vyska': [20, 2000],
    'ramena.delka': [80, 1500], 'ramena.sirka': [10, 40], 'ramena.tloustka': [3, 15], 'ramena.vyska': [4, 40], 'ramena.mezera': [0, 3],
    'klouby.cep': [3, 12], 'klouby.vule': [-0.1, 1],
    'hrot.cep': [3, 14], 'hrot.knob': [8, 40], 'hrot.prodlouzeni': [0, 5],
    'drzak.min': [2, 30], 'drzak.max': [2, 30], 'drzak.delka': [10, 60], 'drzak.stena': [1.2, 5],
    'tuha.prumer': [0.5, 6],
    'kotva.prumer': [30, 200], 'kotva.tloustka': [2, 30], 'kotva.cep': [4, 16],
    'nozky.prumer': [8, 40],
    'sestaveni.pomer': [1.05, 20], 'sestaveni.A': [1.05, 20], 'sestaveni.B': [1.05, 20], 'sestaveni.C3': [1.05, 20], 'sestaveni.C4': [1.05, 20], 'sestaveni.uhel': [1, 179],
    'mech.uhelMin': [2, 90], 'mech.uhelMax': [90, 178],
    'tisk.vrstva': [0.05, 0.5], 'tisk.uhel': [20, 75], 'tisk.podlozkaX': [80, 1000], 'tisk.podlozkaY': [80, 1000],
    'tisk.vuleSpoje': [0, 0.6], 'tisk.krok': [0.02, 0.3], 'tisk.hloubka': [0.2, 2],
    'vyroba.polotovar': [200, 6000], 'vyroba.deskaSirka': [50, 2500], 'vyroba.roh': [0, 30],
  };
  const VYCTY = {
    rezim: Object.keys(NAZVY.rezim), 'plocha.format': Object.keys(FORMATY), 'klouby.typ': Object.keys(NAZVY.klouby), 'klouby.sroub': Object.keys(SROUBY),
    'drzak.pero': PERA.map(x => x.id).concat(['vlastni']), 'kotva.typ': Object.keys(NAZVY.kotva), 'nozky.kde': Object.keys(NAZVY.nozky),
    'sestaveni.loket': [1, -1], 'tisk.material': Object.keys(MATERIALY),
    'vyroba.material': Object.keys(VYROBA), 'vyroba.spoj': Object.keys(NAZVY.spoj), 'vyroba.nozka': Object.keys(NAZVY.nozka), 'vyroba.laser': Object.keys(NAZVY.laser), 'vyroba.format': ['A4', 'A3'],
  };

  /** Předvolby: režimy (dlaždice, první skupina), pak typické použití – jen odchylky od výchozího projektu. */
  const PREDVOLBY = [
    { id: 'oboji', skupina: 'druh', nazev: 'Univerzální s řadou otvorů', popis: 'poměry 1,5–10, zvětšení i zmenšení, plocha A4 na konci ramene', p: {} },
    { id: 'zvetseni', skupina: 'druh', nazev: 'Jen zvětšení', popis: 'hrot v C, tužka v P, stejná řada poměrů', p: { nazev: 'Pantograf – zvětšení', rezim: 'zvetseni' } },
    { id: 'zmenseni', skupina: 'druh', nazev: 'Jen zmenšení', popis: 'hrot v P, tuha v dutém čepu v C', p: { nazev: 'Pantograf – zmenšení', rezim: 'zmenseni', sestaveni: { pomer: 2, A: 2, B: 2, C3: 2, C4: 2 } } },
    { id: 'a5a4', nazev: 'A5 → A4 (× 1,41)', popis: 'jeden poměr √2, kopie A4', p: { nazev: 'Pantograf A5→A4', rezim: 'zvetseni', pomery: '1,41', plocha: { format: 'A4' }, sestaveni: { pomer: 1.41, A: 1.41, B: 1.41, C3: 1.41, C4: 1.41 } } },
    { id: 'a4a3', nazev: 'A4 → A3 (× 1,41)', popis: 'jeden poměr √2, kopie A3, ramena dělená na podložku', p: { nazev: 'Pantograf A4→A3', rezim: 'zvetseni', pomery: '1,41', plocha: { format: 'A3' }, sestaveni: { pomer: 1.41, A: 1.41, B: 1.41, C3: 1.41, C4: 1.41 } } },
    { id: 'zmensovaci', nazev: 'Zmenšovací × 0,5', popis: 'předloha A4 → kopie A6, tuha 2 mm v dutém čepu', p: { nazev: 'Pantograf × 0,5', rezim: 'zmenseni', pomery: '2', plocha: { format: 'A4' }, sestaveni: { pomer: 2, A: 2, B: 2, C3: 2, C4: 2 } } },
    { id: 'sroub', nazev: 'Klouby na šrouby M4', popis: 'univerzální, šroub + podložky + pojistná matice', p: { nazev: 'Pantograf se šrouby', klouby: { typ: 'sroub', sroub: 'M4', vule: 0.3 }, ramena: { vyska: 12 } } },
    { id: 'zavazi', nazev: 'Kotva se závažím', popis: 'kroužek na broky, matice nebo mince – bez šroubů do stolu', p: { nazev: 'Pantograf se závažím', kotva: { typ: 'zavazi', prumer: 90, tloustka: 6 }, ramena: { vyska: 12 } } },
    { id: 'preklizka', nazev: 'Z překližky 6 mm', popis: 'bez 3D tiskárny – šablona 1:1, šrouby M5, kloboučkové matice jako nožky',
      p: { nazev: 'Pantograf z překližky', vyroba: { material: 'preklizka', spoj: 'sroub', nozka: 'matice', polotovar: 600, deskaSirka: 300, roh: 12.5 }, ramena: { sirka: 25, tloustka: 6, mezera: 1 }, klouby: { typ: 'sroub', sroub: 'M5' }, kotva: { typ: 'sverka', prumer: 50, tloustka: 3 } } },
    { id: 'lista', nazev: 'Z dřevěné lišty 25 × 8', popis: 'smrková nebo buková lišta, šrouby M5',
      p: { nazev: 'Pantograf z lišty', vyroba: { material: 'lista', spoj: 'sroub', nozka: 'matice', polotovar: 2000, roh: 12.5 }, ramena: { sirka: 25, tloustka: 8, mezera: 1 }, klouby: { typ: 'sroub', sroub: 'M5' }, kotva: { typ: 'sverka', prumer: 50, tloustka: 3 } } },
    { id: 'hlinik', nazev: 'Z hliníku 20 × 4', popis: 'plochá tyč, šrouby M5 s distanční trubičkou, rohy R 2 na laser',
      p: { nazev: 'Pantograf z hliníku', vyroba: { material: 'hlinik', spoj: 'trubicka', nozka: 'matice', polotovar: 1000, roh: 2 }, ramena: { sirka: 20, tloustka: 4, mezera: 1 }, klouby: { typ: 'sroub', sroub: 'M5' }, kotva: { typ: 'sverka', prumer: 50, tloustka: 3 } } },
    { id: 'kalibrace', nazev: 'Kalibrační vzorek kloubu', popis: 'destička s 5 vůlemi + zkušební čep (tiskne se zvlášť)', akce: 'kalibrace', p: {} },
  ];

  /* ---------------- poměry ---------------- */
  const KMIN = 1.05, KMAX = 20;
  /** „1,5; 2; 2,5“ (oddělovač ; nebo mezera, desetinná čárka i tečka, i „1:2“) → seřazené jedinečné poměry. */
  function ctiPomery(text) {
    const chyby = [], k = [];
    for (let s of String(text || '').split(/[;\s/|]+/)) {
      s = s.trim(); if (!s) continue;
      if (/^1:/.test(s)) s = s.slice(2);
      const x = G.ctiCislo(s);
      if (!Number.isFinite(x)) { chyby.push(`„${s}“ není číslo`); continue; }
      if (x < KMIN || x > KMAX) { chyby.push(`${fmt(x, 2)} je mimo ${fmt(KMIN, 2)}–${KMAX}`); continue; }
      const r = Math.round(x * 1000) / 1000;
      if (!k.some(y => Math.abs(y - r) < 1e-6)) k.push(r);
    }
    k.sort((a, b) => a - b);
    if (k.length > 16) { chyby.push('nejvýš 16 poměrů'); k.length = 16; }
    return { k, chyby };
  }
  const textPomeru = k => k.map(x => fmt(x, 3)).join('; ');
  const nejblizsi = (k, x) => k.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a), k[0]);

  /* ---------------- normalizace ---------------- */
  function normalizuj(vstup) {
    const r = G.normalizuj(vstup, { VYCHOZI, MEZE, VYCTY });
    const p = r.p;
    const pm = ctiPomery(p.pomery);
    if (!pm.k.length) { r.hlaseni.push(`pomery: žádný platný poměr → ${VYCHOZI.pomery}`); p.pomery = VYCHOZI.pomery; }
    else p.pomery = textPomeru(pm.k);
    const k = ctiPomery(p.pomery).k, s = p.sestaveni;
    s.pomer = nejblizsi(k, s.pomer);
    for (const j of ['A', 'B', 'C3', 'C4']) s[j] = s.stejne ? s.pomer : nejblizsi(k, s[j]);
    if (p.drzak.min > p.drzak.max) { const x = p.drzak.min; p.drzak.min = p.drzak.max; p.drzak.max = x; }
    if (p.drzak.pero !== 'vlastni') {
      const pe = PERA.find(x => x.id === p.drzak.pero);
      if (pe && (Math.abs(pe.min - p.drzak.min) > 1e-9 || Math.abs(pe.max - p.drzak.max) > 1e-9)) p.drzak.pero = 'vlastni';
    }
    if (p.plocha.format !== 'vlastni') { const f = FORMATY[p.plocha.format]; p.plocha.sirka = f[0]; p.plocha.vyska = f[1]; }
    if (p.mech.uhelMin > p.mech.uhelMax - 10) p.mech.uhelMin = Math.max(2, p.mech.uhelMax - 10);
    if (p.vyroba.material !== 'tisk') {
      // bez tiskárny: klouby jsou vždy šrouby (nýty), kotva destička se svěrkou, nožky z kloboučkových matic určují výšku ramen
      p.klouby.typ = 'sroub'; p.kotva.typ = 'sverka';
      if (p.vyroba.spoj === 'nyt' && !VYROBA[p.vyroba.material].kov) p.vyroba.spoj = 'sroub';
      if (p.vyroba.nozka === 'matice') { const S = SROUBY[p.klouby.sroub]; p.ramena.vyska = Math.round((S.podlozka + S.klobouk.h) * 100) / 100; }
    } else if (p.kotva.typ === 'sverka') p.kotva.typ = 'sroub';
    return r;
  }
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    return normalizuj(G.slij(kopie(VYCHOZI), v.p)).p;
  }
  /** Materiál ramen: rozumné výchozí šířka, tloušťka, spoj, polotovar a kotva (uživatel je pak může přepsat). */
  function nastavMaterial(q, id) {
    const m = VYROBA[id]; if (!m) return;
    q.vyroba.material = id;
    if (id === 'tisk') { q.ramena.sirka = VYCHOZI.ramena.sirka; q.ramena.tloustka = VYCHOZI.ramena.tloustka; q.ramena.mezera = 0; q.ramena.vyska = VYCHOZI.ramena.vyska;
      q.klouby = kopie(VYCHOZI.klouby); q.kotva = kopie(VYCHOZI.kotva); return; }
    q.ramena.sirka = m.sirka; q.ramena.tloustka = m.tloustka; q.klouby.typ = 'sroub'; q.klouby.sroub = m.sroub;
    q.ramena.mezera = SROUBY[m.sroub].podlozka;
    q.vyroba.spoj = m.spoj; q.vyroba.nozka = 'matice'; q.vyroba.roh = m.roh !== undefined ? m.roh : m.sirka / 2;
    if (m.deska) { q.vyroba.polotovar = m.deska[0]; q.vyroba.deskaSirka = m.deska[1]; } else q.vyroba.polotovar = m.delka;
    q.kotva.typ = 'sverka'; q.kotva.prumer = 50; q.kotva.tloustka = 3;
  }
  /** Typický průřez polotovaru (šířka × tloušťka). */
  function nastavPrurez(q, i) {
    const m = VYROBA[q.vyroba.material]; if (!m || !m.prurezy || !m.prurezy[i]) return;
    q.ramena.sirka = m.prurezy[i][0]; q.ramena.tloustka = m.prurezy[i][1];
    if (!m.kov) q.vyroba.roh = q.ramena.sirka / 2;
  }
  /** Nastaví psací potřebu z tabulky (rozsah upnutí). */
  function nastavPero(q, id) {
    const pe = PERA.find(x => x.id === id); if (!pe) return;
    q.drzak.pero = id; q.drzak.min = pe.min; q.drzak.max = pe.max;
  }

  /* ---------------- odvozené rozměry ---------------- */
  /** Rozměry pro danou délku ramen L (bez kinematiky). */
  function rozmery(p, L) {
    const r = p.ramena, t = r.tloustka, w = r.sirka, h = r.vyska, g = r.mezera, v = p.klouby.vule;
    const k = ctiPomery(p.pomery).k;
    const zac = p.klouby.typ === 'zacvak', S = SROUBY[p.klouby.sroub];
    const o = { L, k, t, w, h, g, v, zac, S, Z0: h, Z1: h + t + g, Ztop: h + 2 * t + g };
    o.dKloub = zac ? p.klouby.cep : S.d;                     // průměr čepu / šroubu V, A, B
    o.dh = o.dKloub + v;                                      // otvor V, A, B
    o.dC = p.hrot.cep + v;                                    // otvor C (hrot / dutý čep)
    o.dO = p.kotva.cep + v;                                   // otvor O (čep kotvy)
    o.Db = p.drzak.max + 0.4;                                 // vrtání držáku tužky
    o.Ds = o.Db + 2 * p.drzak.stena;                          // vnější průměr pouzdra držáku
    o.dP = o.Ds + v;                                          // otvor P
    o.Rs = o.Ds / 2; o.Rcol = o.Rs + 3;
    o.Rpe = Math.max(w / 2, o.dP / 2 + 2.6);                  // oko ramene 2 v P
    o.Rb = p.kotva.prumer / 2; o.Rp = p.kotva.cep / 2 + 3; o.tb = p.kotva.tloustka;
    o.rC = p.hrot.cep / 2; o.Rk = p.hrot.knob / 2; o.hk = 10;
    o.rc = o.rC + 2.5;                                        // pojistka hrotu (sponka) pod ramenem 4
    o.Rf = p.nozky.prumer / 2;
    // zacvakávací čep: hlava, dřík, ozuby
    const rp = o.dKloub / 2;
    o.cep = { r: rp, Rh: 0.8 * o.dKloub, hh: Math.max(1.6, 0.35 * o.dKloub), c: 0.65 * rp, lip: Math.min(0.6, Math.max(0.3, 0.09 * o.dKloub)), ws: 0, lb: 0, ls: 0, ledge: 2 };
    o.cep.lb = o.cep.lip + 0.45 * rp;                         // kužel ozubu 45° až na 0,55 r
    o.cep.ws = 2 * (rp + o.cep.lip - o.dh / 2) + 0.4;         // štěrbina – ozuby se stlačí do otvoru
    o.cep.Ls = 2 * t + g + 0.25;                              // dřík (bez nožky)
    o.cep.ls = Math.min(o.cep.Ls * 0.75, Math.max(4, 1.4 * o.dKloub)) + o.cep.lb;   // délka štěrbiny od špičky
    // co visí pod spodním ramenem v kloubu bez nožky
    o.hang = zac ? o.cep.lb + 0.2 : S.podlozka + S.pojistna + 1;
    o.rHang = zac ? rp + o.cep.lip : S.podlozkaD / 2;
    // výroba bez tiskárny: otvory pro šroub / trubičku / nýt, tužka ve vrtaném otvoru, hrot = šroub s kloboučkovou maticí
    o.vyr = p.vyroba.material !== 'tisk';
    o.mat = VYROBA[p.vyroba.material];
    if (o.vyr) {
      const sp = p.vyroba.spoj;
      o.dKloub = S.d;
      o.dh = Math.round((sp === 'trubicka' ? S.trubka.D + (o.mat.kov ? 0.1 : 0.2) : sp === 'nyt' ? S.d + 0.1 : S.vrtak) * 100) / 100;
      o.dC = o.dh; o.dO = o.dh;
      o.Db = Math.round((p.drzak.max + 0.5) * 10) / 10; o.Ds = o.Db; o.dP = o.Db; o.Rs = o.Db / 2; o.Rcol = o.Rs;
      o.Rpe = w / 2;
      o.rC = S.d / 2; o.Rk = S.hlava.D / 2; o.hk = S.hlava.k;
      o.rc = S.s / Math.sqrt(3);                               // kloboučková matice = hrot
      o.Rp = S.podlozkaD / 2;
      o.Rf = p.vyroba.nozka === 'matice' ? Math.max(o.rc, S.podlozkaD / 2) : p.nozky.prumer / 2;
      o.spalik = { a: Math.max(20, Math.ceil(o.dP + 12)), h: 20, sroub: 'M4' };   // špalík držáku tužky s tlačným šroubem
      o.destA = p.kotva.prumer; o.destL = 3 * p.kotva.prumer;                    // kotevní destička (šířka × délka)
    }
    // otvory na ramenech (x od počátečního otvoru)
    const n = x => L / x, m = x => L - L / x;
    o.otvory = {
      1: [{ x: 0, typ: 'V', d: o.dh }].concat(k.map(x => ({ x: m(x), typ: 'A', k: x, d: o.dh }))).concat([{ x: L, typ: 'O', d: o.dO }]),
      2: [{ x: 0, typ: 'V', d: o.dh }].concat(k.map(x => ({ x: n(x), typ: 'B', k: x, d: o.dh }))).concat([{ x: L, typ: 'P', d: o.dP }]),
      3: [{ x: 0, typ: 'A', d: o.dh }].concat(k.map(x => ({ x: n(x), typ: 'C', k: x, d: o.dC }))),
      4: [{ x: 0, typ: 'B', d: o.dh }].concat(k.map(x => ({ x: m(x), typ: 'C', k: x, d: o.dC }))),
    };
    for (const j of [1, 2, 3, 4]) o.otvory[j].sort((a, b) => a.x - b.x);
    o.konec = {};   // rozsah ramene [x0, x1] (obrys) v místních souřadnicích
    for (const j of [1, 2, 3, 4]) { const ot = o.otvory[j]; o.konec[j] = [ot[0].x - w / 2, ot[ot.length - 1].x + (j === 2 ? o.Rpe : w / 2)]; }
    o.roh = Math.min(p.vyroba.roh, w / 2);                   // poloměr rohů obrysu (výroba bez tiskárny)
    return o;
  }

  /* ---------------- kinematika ---------------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, s) => [a[0] * s, a[1] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], len = a => Math.hypot(a[0], a[1]);
  const rot = (a, f) => [a[0] * Math.cos(f) - a[1] * Math.sin(f), a[0] * Math.sin(f) + a[1] * Math.cos(f)];
  /** Vzdálenost bodu od úsečky. */
  function bodUsecka(q, a, b) {
    const ab = sub(b, a), l2 = dot(ab, ab), s = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(q, a), ab) / l2)) : 0;
    return len(sub(q, add(a, mul(ab, s))));
  }
  /** Vzdálenost dvou úseček (2D). */
  function usecky(a, b, c, d) {
    const r = sub(b, a), s = sub(d, c), den = cross(r, s);
    if (Math.abs(den) > 1e-12) {
      const tt = cross(sub(c, a), s) / den, uu = cross(sub(c, a), r) / den;
      if (tt >= 0 && tt <= 1 && uu >= 0 && uu <= 1) return 0;
    }
    return Math.min(bodUsecka(a, c, d), bodUsecka(b, c, d), bodUsecka(c, a, b), bodUsecka(d, a, b));
  }
  /** Sestavení (které otvory jsou zapojené): {mA, nB, nC3, mC4} v mm od začátku ramene. */
  function zapojeni(o, s) {
    const L = o.L;
    return { mA: L - L / s.A, nB: L / s.B, nC3: L / s.C3, mC4: L - L / s.C4, kA: s.A, kB: s.B, kC3: s.C3, kC4: s.C4 };
  }
  const zapojeniK = (o, k) => zapojeni(o, { A: k, B: k, C3: k, C4: k });
  /** Polohy kloubů pro natočení φ ramene 1 (O→V) a úhel θ ve V (radiány). C = průsečík kružnic (A, nC3) a (B, mC4). */
  function poloha(o, z, phi, theta, loket = 1) {
    const L = o.L, O = [0, 0], V = [L * Math.cos(phi), L * Math.sin(phi)];
    const u = [-Math.cos(phi), -Math.sin(phi)], w = rot(u, loket * theta);
    const A = add(V, mul(u, z.mA)), B = add(V, mul(w, z.nB)), P = add(V, mul(w, L));
    // C
    const D = sub(B, A), dd = len(D), r1 = z.nC3, r2 = z.mC4;
    let C = null;
    if (dd > 1e-9 && dd <= r1 + r2 + 1e-9 && dd >= Math.abs(r1 - r2) - 1e-9) {
      const a = (r1 * r1 - r2 * r2 + dd * dd) / (2 * dd), hh = Math.sqrt(Math.max(r1 * r1 - a * a, 0));
      const M0 = add(A, mul(D, a / dd)), nrm = [-D[1] / dd, D[0] / dd];
      const c1 = add(M0, mul(nrm, hh)), c2 = sub(M0, mul(nrm, hh)), ref = add(A, sub(B, V));
      C = len(sub(c1, ref)) <= len(sub(c2, ref)) ? c1 : c2;
    }
    return { O, V, A, B, C, P, u, w, phi, theta, loket };
  }
  /** Poloha s P na kladné ose x pro úhel θ (rovnoběžník je otočně souměrný kolem O). */
  function polohaTheta(o, z, theta, loket = 1) {
    const phi = loket * (Math.PI / 2 - theta / 2);
    return poloha(o, z, phi, theta, loket);
  }
  /** Inverzní úloha: bod hrotu T (v C nebo v P) → poloha; navaznost = předchozí poloha (Newton), jinak analyticky. */
  function inverzni(o, z, T, kde, loket = 1, predchozi) {
    const L = o.L;
    const zP = P => {   // P známé → V z průniku kružnic (O, L) a (P, L)
      const r = len(P);
      if (r < 1e-9 || r > 2 * L - 1e-9) return null;
      const mid = mul(P, 0.5), hh = Math.sqrt(L * L - r * r / 4), nrm = [-P[1] / r, P[0] / r];
      for (const sg of [1, -1]) {
        const V = add(mid, mul(nrm, sg * hh)), u = mul(V, -1 / L), w = mul(sub(P, V), 1 / L);
        if (Math.sign(cross(u, w)) === Math.sign(loket)) return poloha(o, z, Math.atan2(V[1], V[0]), Math.acos(Math.max(-1, Math.min(1, dot(u, w)))), loket);
      }
      return null;
    };
    if (kde === 'P') return zP(T);
    // hrot v C: u souhlasného rovnoběžníku přesně P = k·C, jinak Newton z odhadu
    const kE = L / z.nB;
    let x = zP(mul(T, kE));
    const souhlas = Math.abs(z.nC3 - z.nB) < 1e-9 && Math.abs(z.mC4 - z.mA) < 1e-9 && Math.abs(z.mA + z.nB - L) < 1e-9;
    if (souhlas) return x;
    if (predchozi && predchozi.C) x = predchozi;
    if (!x) return null;
    let phi = x.phi, th = x.theta;
    const f = (a, b) => { const q = poloha(o, z, a, b, loket); return q.C ? sub(q.C, T) : null; };
    for (let i = 0; i < 40; i++) {
      const F = f(phi, th); if (!F) return null;
      if (len(F) < 1e-7) break;
      const e = 1e-6, Fa = f(phi + e, th), Fb = f(phi, th + e);
      if (!Fa || !Fb) return null;
      const J = [[(Fa[0] - F[0]) / e, (Fb[0] - F[0]) / e], [(Fa[1] - F[1]) / e, (Fb[1] - F[1]) / e]];
      const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
      if (Math.abs(det) < 1e-12) return null;
      let dp = -(J[1][1] * F[0] - J[0][1] * F[1]) / det, dt = -(-J[1][0] * F[0] + J[0][0] * F[1]) / det;
      const lim = 0.2; const mx = Math.max(Math.abs(dp), Math.abs(dt)); if (mx > lim) { dp *= lim / mx; dt *= lim / mx; }
      phi += dp; th += dt;
    }
    const q = poloha(o, z, phi, th, loket);
    return q.C && len(sub(q.C, T)) < 1e-4 ? q : null;
  }

  /* ---------------- srážky ---------------- */
  /** Prvky mechanismu pro kontrolu srážek: ramena (úsečky v rovině vrstvy) a svislé prvky (kružnice v pásmech pod / L0 / L1). */
  function prvky(p, o, X, rezimC) {
    const w = o.w, kon = o.konec;
    const tyc = (id, a, dir, z) => ({ id, a: add(a, mul(dir, kon[id][0] + w / 2)), b: add(a, mul(dir, kon[id][1] - (id === 2 ? o.Rpe : w / 2))), z });
    const tyce = [tyc(1, X.V, X.u, 0), tyc(2, X.V, X.w, 1), tyc(3, X.A, X.w, 1), tyc(4, X.B, X.u, 0)];
    const noz = p.nozky.kde, maNoz = j => noz.includes(j);
    const S = [];
    const svisle = (id, q, own, r0, r1, pod) => S.push({ id, q, own, r: [r0, r1], pod });
    // pod = {r, z0, z1}
    svisle('O', X.O, [1], o.dO / 2, o.vyr ? o.S.podlozkaD / 2 : null, { r: o.Rb, z0: 0, z1: o.tb });   // bez tiskárny: pojistná matice kotvy nad ramenem 1
    for (const j of ['V', 'A', 'B']) {
      const own = { V: [1, 2], A: [1, 3], B: [2, 4] }[j];
      svisle(j, X[j], own, o.dKloub / 2, o.dKloub / 2, maNoz(j) ? { r: o.Rf, z0: 0, z1: o.h } : { r: o.rHang, z0: o.h - o.hang, z1: o.h });
    }
    if (X.C) svisle('C', X.C, [3, 4], o.rC, o.rC, { r: rezimC === 'tuha' ? o.rc : o.rc, z0: 0, z1: o.h });
    svisle('P', X.P, [2], o.Rs, o.Rs, { r: o.Rs, z0: 3, z1: o.h });
    return { tyce, S };
  }
  /** Seznam srážek v poloze X (prázdný = v pořádku). δ = bezpečná mezera (mm). */
  function kolize(p, o, X, delta = 1) {
    const out = [];
    if (!X.C) return ['hrot C nejde sestavit (kružnice ramen 3 a 4 se neprotnou)'];
    const { tyce, S } = prvky(p, o, X);
    const w = o.w;
    // ramena téže vrstvy
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const a = tyce[i], b = tyce[j];
      if (a.z !== b.z) continue;
      const sdili = (a.id === 1 && b.id === 2) || (a.id === 2 && b.id === 1);
      if (sdili) continue;
      if (usecky(a.a, a.b, b.a, b.b) < w + delta) out.push(`ramena ${a.id} a ${b.id} se dotýkají`);
    }
    // svislé prvky × ramena (v pásmu L0 / L1)
    for (const s of S) for (const t of tyce) {
      if (s.own.includes(t.id)) continue;
      const r = s.r[t.z]; if (r === null) continue;
      if (bodUsecka(s.q, t.a, t.b) < r + w / 2 + delta) out.push(`${s.id} naráží do ramene ${t.id}`);
    }
    // pod spodní vrstvou
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const a = S[i].pod, b = S[j].pod;
      if (a.z1 <= b.z0 || b.z1 <= a.z0) continue;
      if (len(sub(S[i].q, S[j].q)) < a.r + b.r + delta) out.push(`${S[i].id} a ${S[j].id} se srazí pod rameny`);
    }
    return out;
  }
  /** Rozsah úhlu θ (stupně) bez srážek pro poměr k (souhlasné otvory) → největší souvislý interval + dosah P. */
  function rozsah(p, o, k, krok = 0.5) {
    const z = zapojeniK(o, k), a0 = p.mech.uhelMin, a1 = p.mech.uhelMax;
    let best = null, cur = null;
    for (let th = a0; th <= a1 + 1e-9; th += krok) {
      const ok = !kolize(p, o, polohaTheta(o, z, th * RAD)).length;
      if (ok) { if (!cur) cur = [th, th]; else cur[1] = th; }
      if (!ok || th + krok > a1 + 1e-9) { if (cur && (!best || cur[1] - cur[0] > best[1] - best[0])) best = cur; cur = null; }
    }
    if (!best) return { ok: false, k };
    const r = th => 2 * o.L * Math.sin(th * RAD / 2);
    return { ok: true, k, th0: best[0], th1: best[1], r0: r(best[0]), r1: r(best[1]), rC0: r(best[0]) / k, rC1: r(best[1]) / k };
  }
  /** Umístění listu W×H do mezikruží [r0, r1] kolem kotvy: bližší hrana v r0, osa listu na ose x. */
  function umisteni(W, H, r0, r1) {
    const moz = [[W, H], [H, W]].map(([rad, tan]) => ({ rad, tan, x0: r0, daleko: Math.hypot(r0 + rad, tan / 2) }));
    moz.sort((a, b) => a.daleko - b.daleko);
    const m = moz[0];
    return Object.assign({ ok: m.daleko <= r1 + 1e-9, rezerva: r1 - m.daleko }, m);
  }
  const listP = p => (p.plocha.format === 'vlastni' ? [p.plocha.sirka, p.plocha.vyska] : FORMATY[p.plocha.format]);
  /** Nejmenší délka ramen, kdy se list na konci ramene vejde do dosahu pro všechny poměry a otvory se nesrazí (krok 5 mm). */
  function navrhniDelku(p) {
    const [W, H] = listP(p);
    const k = ctiPomery(p.pomery).k;
    const Lr = Lroztec(p, k);
    const vejde = L => { const o = rozmery(p, L); return k.every(x => { const r = rozsah(p, o, x, 1); return r.ok && umisteni(W, H, r.r0, r.r1).ok; }); };
    let lo = Math.max(80, Lr), hi = 1500;
    if (!vejde(hi)) return { L: Math.ceil(Math.max(lo, 1500) / 5) * 5, ok: false };
    if (vejde(lo)) return { L: Math.ceil(lo / 5) * 5, ok: true };
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (vejde(m)) hi = m; else lo = m; }
    let L = Math.ceil(hi / 5) * 5;
    while (L < 1500 && !vejde(L)) L += 5;
    return { L, ok: true };
  }
  /** Nejmenší L, kdy jsou sousední otvory poměrů od sebe aspoň o průměr + 1,2 mm (nejtěsnější je dvojice nejvyšších poměrů). */
  function Lroztec(p, k) {
    const v = p.klouby.vule, oR = rozmery(p, 100);
    const d = oR.vyr ? oR.dh : Math.max((p.klouby.typ === 'zacvak' ? p.klouby.cep : SROUBY[p.klouby.sroub].d), p.hrot.cep) + v;
    let mn = Infinity;
    for (let i = 1; i < k.length; i++) mn = Math.min(mn, 1 / k[i - 1] - 1 / k[i]);
    // krajní otvory u V/A/B (konec řady): n_max-k od V = L/kmax ≥ (dh + dC)/2 + 1,2 a L/kmax od O
    const kmax = k[k.length - 1];
    const okraj = ((d + Math.max(d, oR.vyr ? oR.dO : p.kotva.cep + v)) / 2 + 1.2) * kmax;
    return Math.max(mn < Infinity ? (d + 1.2) / mn : 0, okraj);
  }
  const cache = new Map();
  /** Délka ramen: ručně, nebo návrh podle plochy (s pamětí). */
  function delka(p) {
    if (!p.plocha.auto) return { L: p.ramena.delka, ok: true, rucne: true };
    const q = kopie(p); delete q.nazev; delete q.sestaveni; delete q.tisk; q.ramena.delka = 0;
    const key = JSON.stringify(q);
    if (cache.has(key)) return cache.get(key);
    const r = navrhniDelku(p);
    if (cache.size > 40) cache.clear();
    cache.set(key, r);
    return r;
  }
  /** Všechny odvozené rozměry + dosah pro každý poměr. */
  function odvozene(p) {
    const dl = delka(p), o = rozmery(p, dl.L);
    o.navrh = dl;
    o.list = listP(p);
    o.rozsahy = o.k.map(k => rozsah(p, o, k));
    o.sestav = zapojeni(o, p.sestaveni);
    o.souhlas = ['A', 'B', 'C3', 'C4'].every(j => Math.abs(p.sestaveni[j] - p.sestaveni.pomer) < 1e-9);
    o.Lroztec = Lroztec(p, o.k);
    return o;
  }
  /** Kolinearita kotva–hrot–tužka pro zapojení z v celém rozsahu úhlů: největší odchylka C od přímky OP (mm) a rozsah poměru |OP|/|OC|. */
  function kolinearita(p, o, z) {
    let odch = 0, kmin = Infinity, kmax = -Infinity, n = 0;
    for (let th = p.mech.uhelMin; th <= p.mech.uhelMax + 1e-9; th += 2.5) {
      const X = polohaTheta(o, z, th * RAD);
      if (!X.C) continue;
      const P = X.P, C = X.C, l = len(P);
      if (l < 1e-6) continue;
      odch = Math.max(odch, Math.abs(cross(P, C)) / l);
      const kk = l / Math.max(len(C), 1e-9);
      kmin = Math.min(kmin, kk); kmax = Math.max(kmax, kk); n++;
    }
    return { odchylka: odch, kmin, kmax, vzorku: n };
  }

  /* ---------------- pružné díly ---------------- */
  /** Zacvakávací čep: ozuby se při průchodu otvorem stlačí o δ; přetvoření prutu ε = 1,5·t·δ / l² (%). */
  function pruznostCepu(p, o) {
    const c = o.cep, tp = c.r - c.ws / 2, l = c.ls - c.lb / 2, delta = c.r + c.lip - o.dh / 2;
    return { delta, eps: 1.5 * tp * Math.max(delta, 0) / (l * l) * 100, mez: MATERIALY[p.tisk.material].eps, tp, l };
  }
  /** Jazýčky držáku tužky: nejtenčí pero (min) se sevře, nejtlustší (max) jazýček odehne; ε = 1,5·s·δ / l² (%). */
  function pruznostDrzaku(p, o) {
    const s = p.drzak.stena, l = Math.max(p.drzak.delka - 2, 1), rb = (p.drzak.min - 0.3) / 2;
    const delta = Math.max(0, (p.drzak.max - 2 * rb) / 2);
    return { delta, eps: 1.5 * s * delta / (l * l) * 100, mez: MATERIALY[p.tisk.material].eps, rb, l };
  }

  /* ---------------- kontroly (bez sítě) ---------------- */
  const POPISKY = {
    'ramena.delka': h => `délka ramen ${fmt(h, 0)} mm`, 'ramena.sirka': h => `šířka ramen ${fmt(h, 1)} mm`, 'ramena.vyska': h => `výška nad papírem ${fmt(h, 1)} mm`,
    'plocha.auto': h => (h ? 'délka podle plochy' : 'délka ručně'), 'nozky.kde': h => `nožky ${NAZVY.nozky[h]}`, 'kotva.tloustka': h => `kotva ${fmt(h, 1)} mm`,
    'klouby.vule': h => `vůle ${fmt(h, 2)} mm`, 'hrot.cep': h => `čep hrotu Ø ${fmt(h, 1)} mm`, 'drzak.delka': h => `jazýčky ${fmt(h, 0)} mm`,
    'tisk.material': h => MATERIALY[h].nazev, 'sestaveni.stejne': () => 'všechny klouby na stejný poměr', 'mech.uhelMin': h => `nejmenší úhel ${fmt(h, 0)}°`,
  };
  const textOpravy = zmeny => Object.entries(zmeny).map(([c, h]) => (POPISKY[c] ? POPISKY[c](h) : `${c} ${h}`)).join(', ');
  const oprava = zmeny => ({ zmeny, text: textOpravy(zmeny) });
  const zaokr = (x, k = 0.5) => Math.ceil(x / k - 1e-9) * k;
  function kontroly(p) {
    const H = [], o = odvozene(p), pm = ctiPomery(p.pomery);
    const ch = (pole, text, opr) => H.push({ uroven: 'chyba', pole, text, oprava: opr });
    const va = (pole, text, opr) => H.push({ uroven: 'varovani', pole, text, oprava: opr });
    const inf = (pole, text) => H.push({ uroven: 'info', pole, text });
    const L = o.L;
    for (const e of pm.chyby) va(['pomery'], `Poměry: ${e} – vynecháno.`);
    if (p.plocha.auto && !o.navrh.ok) ch(['plocha.format', 'pomery'], `Plocha ${fmt(o.list[0], 0)} × ${fmt(o.list[1], 0)} mm se nevejde do dosahu ani s rameny 1,5 m – zmenšete plochu, vynechejte nejvyšší poměry nebo kotvu.`);
    // otvory na ramenech
    for (const j of [1, 2, 3, 4]) {
      const ot = o.otvory[j];
      for (let i = 1; i < ot.length; i++) {
        const a = ot[i - 1], b = ot[i], mezera = b.x - a.x - (a.d + b.d) / 2;
        if (mezera < 1.2) {
          const jm = x => (x.k ? `poměru ${fmt(x.k, 2)}` : `kloubu ${x.typ}`);
          const Ln = zaokr(L * (b.x - a.x + 1.2 - mezera) / Math.max(b.x - a.x, 0.1), 5);
          ch(['ramena.delka', 'pomery'], `Rameno ${j}: otvory ${jm(a)} a ${jm(b)} jsou ${fmt(b.x - a.x, 1)} mm od sebe – mezi nimi zbude jen ${fmt(Math.max(mezera, 0), 2)} mm (potřeba 1,2). Prodlužte ramena nebo vynechejte jeden z poměrů.`,
            p.plocha.auto ? undefined : oprava({ 'ramena.delka': Ln }));
          break;
        }
      }
    }
    const stena = o.w / 2 - Math.max(o.dh, o.dC) / 2;
    if (o.vyr) {
      const sMin = o.mat.stena, sP = o.w / 2 - o.dP / 2;
      if (stena < sMin) ch(['ramena.sirka'], `Stěna ${o.mat.nazev} vedle otvoru Ø ${fmt(o.dh, 1)} je jen ${fmt(stena, 1)} mm (potřeba ${fmt(sMin, 1)}) – rozšiřte rameno.`, oprava({ 'ramena.sirka': zaokr(o.dh + 2 * sMin, 1) }));
      if (sP < sMin) ch(['ramena.sirka', 'drzak.max'], `Otvor pro tužku Ø ${fmt(o.dP, 1)} nechá v rameni 2 stěnu jen ${fmt(sP, 1)} mm (potřeba ${fmt(sMin, 1)}) – rozšiřte rameno.`, oprava({ 'ramena.sirka': zaokr(o.dP + 2 * sMin, 1) }));
      const nar = narez(p, o);
      if (nar.chyba) ch(['vyroba.polotovar'], nar.chyba, oprava({ 'vyroba.polotovar': zaokr(nar.nejdelsi + 10, 50) }));
      else inf(['vyroba.polotovar'], `Nářez: ${nar.popis}.`);
      const sb = spojovaci(p, o);
      for (const x of sb.varovani) va(['ramena.tloustka', 'klouby.sroub'], x);
      if (p.vyroba.nozka === 'kluzak' && o.h < o.hang + 1) { /* hlásí kontrola výšky níže */ }
      if (o.mat.kov && o.roh > 0 && o.roh < 0.5) inf(['vyroba.roh'], `Poloměr rohů ${fmt(o.roh, 1)} mm – pro laser stačí 0 (ostré rohy) nebo ≥ 0,5 mm.`);
    } else if (stena < 1.6) ch(['ramena.sirka'], `Stěna ramene vedle otvoru je jen ${fmt(stena, 2)} mm – rozšiřte rameno.`, oprava({ 'ramena.sirka': zaokr(Math.max(o.dh, o.dC) + 4) }));
    // výšky
    if (o.h < o.hang + 1) ch(['ramena.vyska'], `${o.zac ? 'Ozuby čepů' : 'Matice šroubů'} visí pod spodním ramenem ${fmt(o.hang, 1)} mm – při výšce ${fmt(o.h, 1)} mm by drhly o papír.`, oprava({ 'ramena.vyska': zaokr(o.hang + 2) }));
    if (o.tb > o.h - o.hang - 0.5) ch(['kotva.tloustka', 'ramena.vyska'], `Kotva (${fmt(o.tb, 1)} mm) je vyšší než volné místo pod klouby (${fmt(o.h - o.hang, 1)} mm) – klouby by o ni zavadily.`, oprava({ 'kotva.tloustka': Math.max(2, Math.floor((o.h - o.hang - 1) * 2) / 2) }));
    // dosah a plocha
    const [W, Hh] = o.list, jm = p.rezim === 'zmenseni' ? 'předloha' : p.rezim === 'zvetseni' ? 'kopie' : 'list na konci ramene';
    const nevejde = [], kolid = [];
    for (const r of o.rozsahy) {
      if (!r.ok) { kolid.push(r.k); continue; }
      if (!umisteni(W, Hh, r.r0, r.r1).ok) nevejde.push(r.k);
    }
    if (kolid.length) ch(['ramena.delka', 'mech.uhelMin'], `Poměr ${kolid.map(x => fmt(x, 2)).join(', ')}: ramena se srazí v každé poloze – prodlužte ramena nebo zmenšete kotvu.`);
    if (nevejde.length) {
      const q = kopie(p); q.pomery = textPomeru(o.k.filter(x => !kolid.includes(x))); q.plocha.auto = true;
      const nv = o.k.length ? navrhniDelku(q) : { ok: false };
      va(['plocha.format', 'ramena.delka'], `Poměr ${nevejde.map(x => fmt(x, 2)).join(', ')}: ${jm} ${fmt(W, 0)} × ${fmt(Hh, 0)} mm se nevejde celá do dosahu (viz záložka Mechanika) – kreslete menší obrazec, nebo prodlužte ramena.`,
        nv.ok && !p.plocha.auto ? oprava({ 'ramena.delka': nv.L }) : undefined);
    }
    // nožky u kotvy
    if (p.nozky.kde === 'VAB') {
      const zle = o.k.filter(k => L / k < o.Rb + o.Rf + 1);
      if (zle.length) ch(['nozky.kde'], `Nožka v kloubu A narazí do kotvy u poměru ${zle.map(x => fmt(x, 2)).join(', ')} (A je jen ${fmt(L / zle[zle.length - 1], 0)} mm od kotvy).`, oprava({ 'nozky.kde': 'VB' }));
    }
    // dělení ramen
    const del = deleni(p, o);
    for (const j of [1, 2, 3, 4]) {
      const dj = del[j];
      if (dj.chyba) ch(['tisk.podlozkaX', 'tisk.podlozkaY'], `Rameno ${j}: ${dj.chyba}`);
      else if (dj.rezy.length) inf(['tisk.podlozkaX'], `Rameno ${j} (${fmt(dj.delka, 0)} mm) se dělí na ${dj.rezy.length + 1} díly se spojem na rybinu – slepit (vteřinové lepidlo, epoxid).`);
    }
    // vůle a pružnost (jen 3D tisk)
    if (o.vyr) { if (p.tisk.vrstva > 0.28) { /* tisk se nepoužívá */ } } else if (p.klouby.vule < 0.15) va(['klouby.vule'], `Vůle kloubů ${fmt(p.klouby.vule, 2)} mm je malá – ramena budou drhnout. Vylaďte kalibračním vzorkem.`, oprava({ 'klouby.vule': 0.3 }));
    if (!o.vyr && p.klouby.vule > 0.6) va(['klouby.vule'], `Vůle kloubů ${fmt(p.klouby.vule, 2)} mm je velká – kresba bude mít vůli (o ${fmt(p.klouby.vule * 2, 1)} mm na kloub v každém směru).`, oprava({ 'klouby.vule': 0.3 }));
    if (o.zac) {
      const z = pruznostCepu(p, o);
      if (z.delta <= 0.05) va(['klouby.vule'], `Ozuby čepu přečnívají otvor jen o ${fmt(z.delta, 2)} mm – čep nebude držet. Zmenšete vůli.`);
      if (z.eps > z.mez) ch(['klouby.cep', 'tisk.material'], `Zacvaknutí čepu: přetvoření ${fmt(z.eps, 1)} % je nad mezí ${fmt(z.mez, 1)} % (${MATERIALY[p.tisk.material].nazev}) – čep praskne.`, oprava({ 'tisk.material': 'PETG' }));
      else if (z.eps > 0.8 * z.mez) va(['klouby.cep'], `Zacvaknutí čepu na hranici: přetvoření ${fmt(z.eps, 1)} % (mez ${fmt(z.mez, 1)} %).`);
      if (p.tisk.material === 'PLA') inf(['tisk.material'], 'PLA je křehké – zacvakávací čepy a jazýčky držáku raději z PETG nebo PA.');
    }
    const dz = pruznostDrzaku(p, o);
    if (!o.vyr && dz.eps > dz.mez) ch(['drzak.delka', 'drzak.min'], `Jazýčky držáku tužky: přetvoření ${fmt(dz.eps, 1)} % je nad mezí ${fmt(dz.mez, 1)} % – prodlužte jazýčky nebo zužte rozsah průměrů.`, oprava({ 'drzak.delka': zaokr(Math.sqrt(1.5 * p.drzak.stena * dz.delta * 100 / (0.8 * dz.mez)) + 2, 1) }));
    if (!o.vyr && p.drzak.max - p.drzak.min > 6) va(['drzak.min', 'drzak.max'], `Rozsah upnutí ${fmt(p.drzak.min, 1)}–${fmt(p.drzak.max, 1)} mm je široký – tenká pera budou v pouzdře viklat. Pro velký rozdíl vytiskněte dva držáky.`);
    // dutý čep pro tuhu (zmenšení)
    if (p.rezim !== 'zvetseni' && o.vyr) {
      const tr = trubickaTuhy(p, o);
      if (!tr) ch(['tuha.prumer', 'klouby.sroub'], `Pro zmenšení se do otvoru C (Ø ${fmt(o.dh, 1)}) nevejde trubička na tuhu Ø ${fmt(p.tuha.prumer, 2)} – použijte větší šroub nebo distanční trubičku.`);
    } else if (p.rezim !== 'zvetseni') {
      const st = (p.hrot.cep - (p.tuha.prumer + 0.3)) / 2;
      if (st < 1) ch(['hrot.cep', 'tuha.prumer'], `Tuha Ø ${fmt(p.tuha.prumer, 2)} se do čepu hrotu Ø ${fmt(p.hrot.cep, 1)} nevejde se stěnou aspoň 1 mm.`, oprava({ 'hrot.cep': zaokr(p.tuha.prumer + 2.4) }));
    }
    // sestavení – kolinearita
    if (!o.souhlas) {
      const kl = kolinearita(p, o, o.sestav);
      const s = p.sestaveni;
      if (!kl.vzorku) ch(['sestaveni.stejne'], `Zapojení A ${fmt(s.A, 2)} · B ${fmt(s.B, 2)} · C ${fmt(s.C3, 2)}/${fmt(s.C4, 2)} nejde sestavit – ramena 3 a 4 se v C nepotkají.`, oprava({ 'sestaveni.stejne': true }));
      else if (kl.odchylka > 0.05) ch(['sestaveni.stejne'], `Kotva, hrot a tužka neleží na přímce: zapojení A ${fmt(s.A, 2)} · B ${fmt(s.B, 2)} · C ${fmt(s.C3, 2)}/${fmt(s.C4, 2)} není rovnoběžník – hrot se odchyluje od přímky kotva–tužka až o ${fmt(kl.odchylka, 1)} mm a poměr kolísá ${fmt(kl.kmin, 2)}–${fmt(kl.kmax, 2)}. Kopie bude zkreslená – zapojte všechny klouby na stejné číslo.`, oprava({ 'sestaveni.stejne': true }));
      else va(['sestaveni.stejne'], `Zapojení se liší jen nepatrně (odchylka ${fmt(kl.odchylka, 3)} mm).`);
    }
    if (p.mech.uhelMin < 10) inf(['mech.uhelMin'], `Úhel ramen pod 10° – pantograf je téměř složený, tuha jde ztuha.`);
    if (p.mech.uhelMax > 165) inf(['mech.uhelMax'], `Úhel ramen nad 165° – ramena jsou skoro v přímce (mrtvá poloha), tužka se špatně ovládá.`);
    if (!o.vyr && p.tisk.vrstva > 0.28) inf(['tisk.vrstva'], `Vrstva ${fmt(p.tisk.vrstva, 2)} mm je na čepy hrubá – doporučeno 0,15–0,2 mm.`);
    if (!o.vyr && p.tisk.popisky && popiskaVyska(o) < 2.4) inf(['ramena.sirka', 'tisk.popisky'], `Popisky poměrů by byly menší než 2,4 mm – rozšiřte ramena, nebo je vypněte.`);
    return H;
  }
  /** Výška písma popisků vedle otvorů (vejde se mezi otvor a okraj ramene). */
  const popiskaVyska = o => Math.min(4, o.w / 2 - Math.max(o.dh, o.dC) / 2 - 2.1);

  /* ---------------- dělení ramen na podložku ---------------- */
  /** Rybina: hrdlo a, základna b, hloubka ld (mm). */
  const rybina = w => ({ a: 0.38 * w, b: 0.62 * w, ld: 0.55 * w });
  /** Místa řezů každého ramene: díly ≤ delší strana podložky − 10 mm, řez mimo otvory, popisky a oko. */
  function deleni(p, o) {
    const Lmax = Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY) - 10, ry = rybina(o.w), vs = p.tisk.vuleSpoje, out = {};
    if (o.vyr) { for (const j of [1, 2, 3, 4]) out[j] = { rezy: [], delka: o.konec[j][1] - o.konec[j][0] }; return out; }
    for (const j of [1, 2, 3, 4]) {
      const [x0, x1] = o.konec[j], Lb = x1 - x0, ot = o.otvory[j];
      const zakaz = [];
      for (const q of ot) {
        const r = q.typ === 'P' ? o.Rpe : q.d / 2;
        const sirkaPopisku = q.k ? 3.2 * (fmt(q.k, 2).length) : 3.5;
        zakaz.push([q.x - Math.max(r, sirkaPopisku / 2) - 2, q.x + Math.max(r, sirkaPopisku / 2) + 2]);
      }
      const volno = xc => xc > x0 + 20 && xc + ry.ld + vs < x1 - 20 && zakaz.every(([a, b]) => xc + ry.ld + vs + 1 < a || xc - 1 > b);
      let rezy = null;
      for (let n = 1; n <= 8 && !rezy; n++) {
        const r = [];
        let ok = true;
        for (let i = 1; i < n; i++) {
          const ideal = x0 + Lb * i / n;
          let nal = null;
          for (let d = 0; d <= Lb / n / 2 && nal === null; d += 0.5) for (const sg of [1, -1]) if (nal === null && volno(ideal + sg * d) && (!r.length || ideal + sg * d > r[r.length - 1] + ry.ld + 15)) nal = ideal + sg * d;
          if (nal === null) { ok = false; break; }
          r.push(nal);
        }
        if (!ok) continue;
        const hr = [x0].concat(r).concat([x1]);
        const delky = hr.slice(1).map((x, i) => x - hr[i] + (i < r.length ? ry.ld : 0));
        if (delky.every(x => x <= Lmax)) rezy = r;
      }
      out[j] = rezy ? { rezy, delka: Lb } : { rezy: [], delka: Lb, chyba: `rameno ${fmt(Lb, 0)} mm nejde rozdělit na díly do ${fmt(Lmax, 0)} mm (otvory jsou příliš hustě) – zvětšete podložku.` };
    }
    return out;
  }

  /* ---------------- výroba bez tiskárny: spojovací materiál, nářez, postup ---------------- */
  /** Trubička na tuhu do otvoru C při zmenšení (vnější Ø ≤ otvor − 0,2, vnitřní ≥ tuha + 0,2) – typické trubičky (ověřit). */
  function trubickaTuhy(p, o) {
    const T = [[3, 0.5], [4, 0.5], [5, 1], [6, 1], [8, 1], [8, 1.5], [10, 2]];
    const x = T.filter(([D, s]) => D <= o.dh - 0.1 && D - 2 * s >= p.tuha.prumer + 0.2).sort((a, b) => b[0] - a[0])[0];
    return x ? { D: x[0], s: x[1], d: x[0] - 2 * x[1], delka: Math.ceil((2 * o.t + o.g + o.h + 15) / 5) * 5 } : null;
  }
  /** Spojovací materiál podle stohu ramen: položky {oznaceni, popis, kusu, kde} a délky šroubů. */
  function spojovaci(p, o) {
    const S = o.S, M = p.klouby.sroub, stoh = 2 * o.t + o.g, pz = S.podlozka, noz = p.nozky.kde.split(''), out = [], varovani = [];
    const sp = p.vyroba.spoj, kloboukem = p.vyroba.nozka === 'matice';
    const pridej = (oznaceni, popis, kusu, kde) => { if (kusu > 0) out.push({ oznaceni, popis, kusu, kde }); };
    // šroub přes stoh s pojistnou maticí: podložka pod hlavou + stoh + podložka + matice + 1,5 mm přesah
    const Lzakl = pz + stoh + pz + S.pojistna + 1.5, L1 = delkaSroubu(Lzakl);
    // šroub do kloboučkové matice (nožka, hrot): závit nesmí dosednout na dno matice
    const Lkl = pz + stoh + pz + S.klobouk.zavit - 0.5, L2 = delkaSroubuMax(Lkl);
    if (L2 < pz + stoh + pz + 2) varovani.push(`Šroub do kloboučkové matice ${M} by zabral jen ${fmt(L2 - pz - stoh - pz, 1)} mm závitu – stoh ramen ${fmt(stoh, 1)} mm je pro normalizované délky nevhodný, změňte tloušťku ramen nebo průměr šroubu.`);
    const sVr = noz.filter(j => !(kloboukem && true)).length;
    const bezNozky = ['V', 'A', 'B'].filter(j => !(kloboukem && noz.includes(j)));
    const sNozkou = kloboukem ? noz.length : 0;
    void sVr;
    const kloub = sp === 'nyt' ? null : `Šroub ISO 7380 ${M} × ${L1}`;
    if (sp === 'nyt') {
      const Ln = Math.ceil(stoh + 2 * pz + 1.5 * S.d);
      pridej(`Nýt s půlkulatou hlavou Ø ${S.d} × ${Ln} (DIN 660)`, 'klouby V, A, B – roznýtovat s papírovou podložkou mezi rameny, pak ji vytrhnout (vůle)', 3, 'V, A, B');
      pridej(`Podložka DIN 125 – ${M}`, 'pod hlavu a pod roznýtování', 6, 'V, A, B');
    } else {
      pridej(kloub, `klouby ${bezNozky.join(', ')} – šroub přes stoh ${fmt(stoh, 1)} mm, matice dole`, bezNozky.length, bezNozky.join(', '));
      pridej(`Matice pojistná DIN 985 ${M} (nylonová vložka)`, 'dotáhnout jen tak, aby se ramena volně otáčela', bezNozky.length, bezNozky.join(', '));
      if (sNozkou) pridej(`Šroub ISO 7380 ${M} × ${L2}`, `klouby ${noz.join(', ')} s nožkou – do kloboučkové matice`, sNozkou, noz.join(', '));
      if (sNozkou) pridej(`Matice kloboučková DIN 1587 ${M}`, `nožka kloubu (výška ${fmt(S.klobouk.h, 0)} mm) – zajistit lepidlem na závity`, sNozkou, noz.join(', '));
      pridej(`Podložka DIN 125 – ${M}`, `pod hlavu a pod matici${o.g > 0 ? ' + mezi ramena' : ''}`, 3 * (2 + (o.g > 0 ? 1 : 0)), 'V, A, B');
      if (sp === 'trubicka') pridej(`Distanční trubička Ø ${fmt(S.trubka.D, 1)} × ${fmt(S.trubka.s, 1)}, délka ${fmt(stoh + 0.2, 1)} mm (ocel / mosaz)`, 'prochází oběma rameny – matice se dotáhne na trubičku, ramena se točí volně', 3, 'V, A, B');
    }
    if (!kloboukem) pridej(`Kluzák nábytkový lepicí Ø ${fmt(p.nozky.prumer, 0)} mm, výška do ${fmt(o.h, 0)} mm (typické – ověřit)`, 'přilepit pod rameno vedle kloubu', noz.length, noz.join(', '));
    // hrot C
    const LC = delkaSroubuMax(Lkl);
    pridej(`Šroub ISO 7380 ${M} × ${LC}`, 'hrot v C – hlavou nahoru (úchyt), dole kloboučková matice jako zaoblený hrot', 1, 'C');
    pridej(`Matice kloboučková DIN 1587 ${M}`, 'hrot v C – hrot obtahuje předlohu (výška = nožky)', 1, 'C');
    pridej(`Podložka DIN 125 – ${M}`, 'hrot v C', 2, 'C');
    if (sp === 'trubicka') pridej(`Distanční trubička Ø ${fmt(S.trubka.D, 1)} × ${fmt(S.trubka.s, 1)}, délka ${fmt(stoh + 0.2, 1)} mm`, 'hrot v C', 1, 'C');
    if (p.rezim !== 'zvetseni') {
      const tr = trubickaTuhy(p, o);
      if (tr) pridej(`Trubička Ø ${fmt(tr.D, 1)} × ${fmt(tr.s, 1)}, délka ${tr.delka} mm (vnitřní Ø ${fmt(tr.d, 1)})`, `zmenšení: místo hrotu do C, uvnitř tuha Ø ${fmt(p.tuha.prumer, 2)} – přidržet gumičkou`, 1, 'C');
    }
    // kotva O: šroub zdola přes destičku, distanční trubička do výšky ramene, nahoře pojistná matice
    const LO = delkaSroubu(o.tb + (o.h - o.tb) + o.t + pz + S.pojistna + 1.5);
    pridej(`Šroub ISO 10642 ${M} × ${LO} (zápustný)`, 'kotva O – zdola přes zahloubenou destičku', 1, 'O');
    pridej(`Distanční trubička Ø ${fmt(S.trubka.D, 1)}, délka ${fmt(o.h - o.tb, 1)} mm (nebo podložky)`, 'kotva O – drží rameno 1 ve výšce nožek', 1, 'O');
    pridej(`Matice pojistná DIN 985 ${M}`, 'kotva O – nad ramenem 1', 1, 'O');
    pridej(`Podložka DIN 125 – ${M}`, 'kotva O', 1, 'O');
    pridej('Šroubová svěrka (truhlářská / C) s rozpětím na desku stolu', 'přitáhne kotevní destičku ke stolu', 1, 'kotva');
    // držák tužky v P
    pridej(`Špalík ${o.spalik.a} × ${o.spalik.a} × ${o.spalik.h} mm (dřevo / hliník)`, `držák tužky v P – svislý otvor Ø ${fmt(o.dP, 1)}, boční otvor pro tlačný šroub`, 1, 'P');
    pridej('Křídlový šroub DIN 316 M4 × 16 (tlačný)', 'přitlačí tužku v otvoru', 1, 'P');
    pridej(o.mat.kov ? 'Závit M4 ve špalíku (vrták 3,3)' : 'Matice M4 ISO 4032 (zalepená ve špalíku)', 'pro tlačný šroub', 1, 'P');
    pridej(o.mat.kov ? 'Lepidlo dvousložkové epoxidové' : 'Lepidlo na dřevo D3 (PVAc)', 'přilepí špalík na rameno 2 (otvory srovnat tužkou)', 1, 'P');
    return { polozky: out, varovani, L1, L2, LC, LO, stoh, Lzakl, Lkl };
  }
  /** Nářezový plán: ramena z lišt / pásoviny délky polotovaru (prořez), nebo pruhy z desky překližky. First-fit decreasing. */
  function narez(p, o) {
    const m = o.mat, kus = [1, 2, 3, 4].map(j => ({ dil: j, delka: Math.ceil((o.konec[j][1] - o.konec[j][0]) * 10) / 10 })).sort((a, b) => b.delka - a.delka);
    const Lp = p.vyroba.polotovar, prorez = m.prorez || 3, nejdelsi = kus[0].delka;
    if (nejdelsi > Lp) return { chyba: `Rameno ${kus[0].dil} (${fmt(nejdelsi, 0)} mm) je delší než polotovar ${fmt(Lp, 0)} mm.`, nejdelsi, kusy: [] };
    const tyce = [];
    for (const x of kus) {
      let t = tyce.find(b => b.zbyva >= x.delka + (b.dily.length ? prorez : 0));
      if (!t) { t = { dily: [], zbyva: Lp }; tyce.push(t); }
      t.zbyva -= x.delka + (t.dily.length ? prorez : 0); t.dily.push(x);
    }
    const out = { kusy: tyce, nejdelsi, prorez };
    if (m.deska) {
      const vPruhu = Math.max(1, Math.floor(p.vyroba.deskaSirka / (o.w + prorez)));
      out.pruhu = tyce.length; out.desek = Math.ceil(tyce.length / vPruhu); out.vPruhu = vPruhu;
      out.popis = `${tyce.length} ${tyce.length === 1 ? 'pruh' : tyce.length < 5 ? 'pruhy' : 'pruhů'} ${fmt(o.w, 0)} × ${fmt(Lp, 0)} mm z ${out.desek} ${out.desek === 1 ? 'desky' : 'desek'} ${fmt(Lp, 0)} × ${fmt(p.vyroba.deskaSirka, 0)} × ${fmt(o.t, 0)} mm`;
    } else out.popis = `${tyce.length} ${tyce.length === 1 ? 'kus' : tyce.length < 5 ? 'kusy' : 'kusů'} polotovaru ${fmt(o.w, 0)} × ${fmt(o.t, 0)} × ${fmt(Lp, 0)} mm, prořez ${fmt(prorez, 0)} mm`;
    return out;
  }
  /** Postup výroby a sestavení krok za krokem podle materiálu. */
  function postup(p, o) {
    if (!o.vyr) return [];
    const kov = o.mat.kov, kroky = [];
    kroky.push(`Vytiskněte šablonu 1:1 (📐 Výkres → Šablona PDF) se 100 % měřítkem a změřte kontrolní čtverec 100 × 100 mm.`);
    kroky.push(o.mat.deska ? `Z desky překližky ${fmt(o.t, 0)} mm nařežte pruhy šířky ${fmt(o.w, 0)} mm podle nářezového plánu.` : `Nařežte ${o.mat.nazev} ${fmt(o.w, 0)} × ${fmt(o.t, 0)} mm na délky ramen podle nářezového plánu.`);
    kroky.push(`Dlouhé pruhy šablony ustřihněte na čáře ✂ a slepte na přiložené čáře – křížky ⊕ musí lícovat. Šablony nalepte na díly (lepidlo v tyčince nebo oboustranná páska).`);
    kroky.push(kov ? 'Středy otvorů naznačte důlčíkem (křížek ve středu kružnice).' : 'Středy otvorů propíchněte šídlem nebo naznačte hřebíkem.');
    kroky.push(`Vrtejte nejdřív Ø 2–3 mm, pak vrtákem z šablony (otvory kloubů Ø ${fmt(o.dh, 1)}, tužka Ø ${fmt(o.dP, 1)}). ${kov ? 'Kov vrtejte s chlazením a podložte dřevem.' : 'Dřevo podložte odřezkem, aby se otvor nevytrhl.'}`);
    kroky.push(kov ? `Obrys vyřízněte (pila na kov, laser) a zaoblete rohy R ${fmt(o.roh, 1)}; otřepy srazte pilníkem.` : `Konce ramen vyřízněte do oblouku R ${fmt(o.roh, 1)} (lupénková pila) a zbruste smirkem.`);
    kroky.push('Šablonu sloupněte; čísla poměrů přeneste fixem nebo vyražte číslovkami vedle otvorů.');
    kroky.push(`Kotevní destičku ${fmt(o.destA, 0)} × ${fmt(o.destL, 0)} mm vyvrtejte a otvor zahlubte pro zápustný šroub; špalík držáku tužky provrtejte Ø ${fmt(o.dP, 1)} a z boku pro tlačný šroub M4.`);
    kroky.push(`Sestavte klouby V, A, B: šroub, podložka, rameno nahoře, ${o.g > 0 ? 'podložka, ' : ''}rameno dole, podložka, ${p.vyroba.nozka === 'matice' ? 'u kloubů s nožkou kloboučková matice, jinak ' : ''}pojistná matice – dotáhněte jen do volného chodu.`);
    kroky.push(`Do otvorů C zvoleného poměru vložte hrot (šroub hlavou nahoru, dole kloboučková matice) a kotvu přitáhněte svěrkou ke stolu.`);
    kroky.push(`Tužku zasuňte do otvoru P a přitáhněte křídlovým šroubem tak, aby se hrot tužky dotýkal papíru ve výšce nožek (${fmt(o.h, 1)} mm).`);
    kroky.push('Vyzkoušejte kontrolní mřížku (záložka Mechanika) – kopie musí mít v obou směrech stejný poměr.');
    return kroky;
  }

  /* ---------------- matice (po sloupcích, jako manifold / three.js) ---------------- */
  const matice = (x, y, z, t = [0, 0, 0]) => [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, t[0], t[1], t[2], 1];

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const k = ctiPomery(p.pomery).k, o = odvozene(p);
    const rk = k.length > 1 ? `poměry ${fmt(k[0], 2)}–${fmt(k[k.length - 1], 2)} (${k.length})` : `poměr ${fmt(k[0], 2)}`;
    return `${NAZVY.rezim[p.rezim]} · ${rk} · ramena ${fmt(o.L, 0)} mm · ${NAZVY.klouby[p.klouby.typ]}`;
  }
  const TYP = 'pantograf';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Pantograf');

  const API = {
    MATERIALY, SROUBY, FORMATY, PERA, TUHY, NAZVY, VYROBA, nastavMaterial, nastavPrurez, spojovaci, narez, postup, trubickaTuhy, delkaSroubuMax, DELKY_SROUBU, VYCHOZI, MEZE, VYCTY, PREDVOLBY, KMIN, KMAX,
    ctiPomery, textPomeru, nejblizsi, normalizuj, predvolba, nastavPero, rozmery, odvozene, delka, navrhniDelku, Lroztec, listP,
    zapojeni, zapojeniK, poloha, polohaTheta, inverzni, prvky, kolize, rozsah, umisteni, kolinearita, pruznostCepu, pruznostDrzaku,
    kontroly, popiskaVyska, rybina, deleni, delkaSroubu, matice, bodUsecka, usecky,
    popis, ulozProjekt, nactiProjekt, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, textOpravy, RAD,
  };
  if (uzel) module.exports = API; else window.PANTO = API;
})();
