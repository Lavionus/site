/* Plnička kapslí – jádro bez DOM (běží i v node): rozměry kapslí, schéma projektu, předvolby, mřížka otvorů,
   odvozené rozměry (hloubky, aby okraj těla lícoval s deskou; zdvih zavíracího lisu), kontroly s opravami,
   výpočet dávky, kalibrační řady, kusovník. Stavba dílů přes manifold je ve stavba.js (PLKA.postav).
   Sada (pracovní poloha, z nahoru): deska těl (otvory se zúžením = doraz, volitelně vana s výlevkou a vodicí kolíky),
   deska víček (slepé otvory na víčka, otvory na kolíky; leží na desce těl), pěchovadlo (kolíky do těl, doraz = deska),
   zavírací lis (kolíky zespodu zvednou těla do víček), stěrka; varianta „podložka“ = průchozí otvory + výměnná podložka.
   Rozměry kapslí jsou typické (12/2026) – ověřit posuvkou. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt, kopie = G.kopie;
  const S3 = Math.sqrt(3);
  const AKTUALIZACE = '12/2026';
  const MIN_KOLIK = 3.5;   // nejtenčí tištěný svislý kolík (pěchovadlo, lis) – tenčí se na běžné FDM tiskárně láme

  /* ---------------- rozměry kapslí (typické – ověřit posuvkou) ----------------
     telo/vicko = vnější Ø těla a víčka, Lt/Lv = délka těla a víčka, Lz = délka zavřené kapsle, ml = objem těla */
  const VELIKOSTI = [
    { id: '000', telo: 9.55, vicko: 9.91, Lt: 22.2, Lv: 12.95, Lz: 26.1, ml: 1.37 },
    { id: '00', telo: 8.18, vicko: 8.53, Lt: 20.22, Lv: 11.74, Lz: 23.3, ml: 0.91 },
    { id: '0', telo: 7.34, vicko: 7.64, Lt: 18.44, Lv: 10.72, Lz: 21.7, ml: 0.68 },
    { id: '1', telo: 6.63, vicko: 6.91, Lt: 16.61, Lv: 9.78, Lz: 19.4, ml: 0.50 },
    { id: '2', telo: 6.07, vicko: 6.35, Lt: 15.27, Lv: 8.94, Lz: 18.0, ml: 0.37 },
    { id: '3', telo: 5.57, vicko: 5.82, Lt: 13.59, Lv: 8.03, Lz: 15.9, ml: 0.30 },
    { id: '4', telo: 5.05, vicko: 5.32, Lt: 12.19, Lv: 7.21, Lz: 14.3, ml: 0.21 },
    { id: '5', telo: 4.68, vicko: 4.91, Lt: 9.30, Lv: 6.20, Lz: 11.1, ml: 0.13 },
  ];
  /** Sypná hustota prášků (g/ml) – orientačně, liší se podle mletí a vlhkosti; vždy vážit. */
  const PRASKY = [
    { id: 'bylinky', nazev: 'Sušená bylina, jemně mletá', hustota: 0.35 },
    { id: 'kurkuma', nazev: 'Kurkuma mletá', hustota: 0.55 },
    { id: 'zazvor', nazev: 'Zázvor mletý', hustota: 0.45 },
    { id: 'skorice', nazev: 'Skořice mletá', hustota: 0.5 },
    { id: 'zelene', nazev: 'Zelený prášek (moringa, mladý ječmen)', hustota: 0.4 },
    { id: 'rasy', nazev: 'Spirulina, chlorella', hustota: 0.5 },
    { id: 'kolagen', nazev: 'Kolagen hydrolyzát', hustota: 0.4 },
    { id: 'kreatin', nazev: 'Kreatin monohydrát', hustota: 0.7 },
    { id: 'vitc', nazev: 'Vitamín C (kyselina askorbová)', hustota: 0.85 },
    { id: 'mcc', nazev: 'Mikrokrystalická celulóza (plnivo)', hustota: 0.32 },
  ];
  const MATERIALY = {
    petg: { nazev: 'PETG', hustota: 1.27 },
    pla: { nazev: 'PLA', hustota: 1.24 },
    abs: { nazev: 'ABS / ASA', hustota: 1.05 },
  };
  /** Barvy dílů v náhledu a 3MF – žádná žlutá, oranžová ani červená (ty patří legendě převisů). */
  const BARVY = {
    deska_tel: '#4F86D9', deska_vicek: '#22A6B3', pechovadlo: '#9C6ADE', lis: '#7A8794', podlozka: '#5E7FA8', sterka: '#2EAD5B',
    kalibrace: '#2EAD5B', kalibrace2: '#6FCB8E', telo: '#ECE6D6', vicko: '#7FB0E0',
  };
  const NAZVY = {
    usporadani: { ctverec: 'čtvercově', sestiuhelnik: 'prostřídaně (šestiúhelník)' },
    rezim: { pocet: 'podle počtu', rady: 'řady × sloupce' },
    doraz: { zuzeni: 'zúžení otvoru', podlozka: 'výměnná podložka' },
    vylevka: { zadna: 'bez výlevky', vpredu: 'výlevka vpředu' },
    dil: { deska_tel: 'Deska těl', deska_vicek: 'Deska víček', pechovadlo: 'Pěchovadlo', lis: 'Zavírací lis', podlozka: 'Podložka těl', sterka: 'Stěrka' },
  };

  /* ---------------- schéma projektu ---------------- */
  const VYCHOZI = {
    verze: 1, nazev: 'Plnička kapslí', velikost: '0',
    kapsle: { telo: 7.34, vicko: 7.64, delkaTela: 18.44, delkaVicka: 10.72, delkaZavrene: 21.7, objem: 0.68, stena: 0.1 },
    mrizka: { rezim: 'pocet', pocet: 50, rady: 5, sloupce: 10, usporadani: 'ctverec', roztec: 0, stenaMin: 1.6 },
    telo: { vule: 0.3, doraz: 'zuzeni', zuzeni: 0, dno: 3, nabeh: 0.5, korekce: 0 },
    vicka: { vule: 0.15, hloubka: 0.3, nabeh: 0.5, strop: 2, vytlacovaci: true },
    vana: { pouzit: true, vyska: 3, stena: 4, okraj: 3, srazeni: 1, vylevka: 'vpredu' },
    koliky: { pocet: 2, prumer: 6, vyska: 6, vule: 0.3 },
    pech: { pouzit: true, vule: 0.6, hloubka: 5, tl: 6 },
    lis: { pouzit: true, vule: 0.5, tl: 3, dotlaceni: 0 },
    sterka: { pouzit: true, sirka: 35, tl: 1.6 },
    hrany: { zaobleni: 4, horni: 0.8, dolni: 0.4 },
    text: { pouzit: true, obsah: '', vyska: 5, hloubka: 0.6 },
    vypocet: { prasek: 'bylinky', hustota: 0.35, pechovani: 1.2, hmotnost: 50, ztraty: 10, davka: 0 },
    tisk: { material: 'petg', vypln: 20, steny: 3, uhel: 45, podlozkaX: 250, podlozkaY: 210, sady: 1, krokKalibrace: 0.1 },
  };
  const MEZE = {
    'kapsle.telo': [3, 15], 'kapsle.vicko': [3.2, 16], 'kapsle.delkaTela': [6, 35], 'kapsle.delkaVicka': [4, 22], 'kapsle.delkaZavrene': [8, 45],
    'kapsle.objem': [0.03, 3], 'kapsle.stena': [0.05, 0.3],
    'mrizka.pocet': [1, 300, true], 'mrizka.rady': [1, 25, true], 'mrizka.sloupce': [1, 25, true], 'mrizka.roztec': [0, 40], 'mrizka.stenaMin': [0.8, 6],
    'telo.vule': [-0.2, 1.5], 'telo.zuzeni': [0, 15], 'telo.dno': [0.6, 10], 'telo.nabeh': [0, 1.5], 'telo.korekce': [-3, 3],
    'vicka.vule': [-0.3, 1.5], 'vicka.hloubka': [-1, 3], 'vicka.nabeh': [0, 1.5], 'vicka.strop': [1, 8],
    'vana.vyska': [0.6, 15], 'vana.stena': [2, 15], 'vana.okraj': [1, 15], 'vana.srazeni': [0, 3],
    'koliky.prumer': [3.5, 12], 'koliky.vyska': [2, 20], 'koliky.vule': [0, 1],
    'pech.vule': [0.1, 2], 'pech.hloubka': [0.5, 25], 'pech.tl': [2.5, 15],
    'lis.vule': [0.1, 2], 'lis.tl': [2, 10], 'lis.dotlaceni': [-2, 2],
    'sterka.sirka': [15, 80], 'sterka.tl': [1, 4],
    'hrany.zaobleni': [0, 20], 'hrany.horni': [0, 3], 'hrany.dolni': [0, 1.5],
    'text.vyska': [2.5, 12], 'text.hloubka': [0.2, 2],
    'vypocet.hustota': [0.05, 2.5], 'vypocet.pechovani': [1, 2], 'vypocet.hmotnost': [0, 10000], 'vypocet.ztraty': [0, 60], 'vypocet.davka': [0, 3000],
    'tisk.vypln': [5, 100], 'tisk.steny': [1, 8, true], 'tisk.uhel': [30, 70], 'tisk.podlozkaX': [80, 600], 'tisk.podlozkaY': [80, 600],
    'tisk.sady': [1, 6, true], 'tisk.krokKalibrace': [0.02, 0.3],
  };
  const VYCTY = {
    velikost: VELIKOSTI.map(v => v.id).concat('vlastni'),
    'mrizka.rezim': ['pocet', 'rady'], 'mrizka.usporadani': ['ctverec', 'sestiuhelnik'],
    'telo.doraz': ['zuzeni', 'podlozka'], 'vana.vylevka': ['zadna', 'vpredu'], 'koliky.pocet': [2, 4],
    'vypocet.prasek': PRASKY.map(x => x.id).concat('vlastni'), 'tisk.material': Object.keys(MATERIALY),
  };
  const normalizuj = q => G.normalizuj(q, { VYCHOZI, MEZE, VYCTY });

  /** Rozměry kapsle z tabulky do projektu. */
  function kapsleZTabulky(id, stena = 0.1) {
    const v = VELIKOSTI.find(x => x.id === id);
    return v ? { telo: v.telo, vicko: v.vicko, delkaTela: v.Lt, delkaVicka: v.Lv, delkaZavrene: v.Lz, objem: v.ml, stena } : null;
  }
  /** Velikost z tabulky, pokud rozměry projektu přesně odpovídají (jinak null = vlastní rozměry). */
  function velikostZRozmeru(k) {
    const v = VELIKOSTI.find(x => Math.abs(x.telo - k.telo) < 0.005 && Math.abs(x.vicko - k.vicko) < 0.005 && Math.abs(x.Lt - k.delkaTela) < 0.005
      && Math.abs(x.Lv - k.delkaVicka) < 0.005 && Math.abs(x.Lz - k.delkaZavrene) < 0.005);
    return v ? v.id : null;
  }

  /* ---------------- předvolby ---------------- */
  const PREDVOLBY = [
    { id: '0_50', skupina: 'Velikost 0 (nejběžnější)', nazev: 'Velikost 0 – 50 kapslí', popis: '5 × 10, čtvercově', p: { velikost: '0', mrizka: { rezim: 'pocet', pocet: 50 } } },
    { id: '0_24', skupina: 'Velikost 0 (nejběžnější)', nazev: 'Velikost 0 – 24 kapslí', popis: '4 × 6, malá a rychlá', p: { velikost: '0', mrizka: { rezim: 'pocet', pocet: 24 } } },
    { id: '0_100', skupina: 'Velikost 0 (nejběžnější)', nazev: 'Velikost 0 – 100 kapslí', popis: '10 × 10', p: { velikost: '0', mrizka: { rezim: 'pocet', pocet: 100 } } },
    { id: '00_50', skupina: 'Velké kapsle', nazev: 'Velikost 00 – 50 kapslí', popis: '5 × 10', p: { velikost: '00', mrizka: { rezim: 'pocet', pocet: 50 } } },
    { id: '000_24', skupina: 'Velké kapsle', nazev: 'Velikost 000 – 24 kapslí', popis: '4 × 6, bylinky', p: { velikost: '000', mrizka: { rezim: 'pocet', pocet: 24 } } },
    { id: '1_100', skupina: 'Menší kapsle', nazev: 'Velikost 1 – 100 kapslí prostřídaně', popis: 'šestiúhelník, menší deska', p: { velikost: '1', mrizka: { rezim: 'pocet', pocet: 100, usporadani: 'sestiuhelnik' } } },
    { id: '3_50', skupina: 'Menší kapsle', nazev: 'Velikost 3 – 50 kapslí', popis: '5 × 10', p: { velikost: '3', mrizka: { rezim: 'pocet', pocet: 50 } } },
    { id: '5_24', skupina: 'Menší kapsle', nazev: 'Velikost 5 – 24 kapslí', popis: 'nejmenší kapsle, 4 × 6', p: { velikost: '5', mrizka: { rezim: 'pocet', pocet: 24 } } },
    { id: '0_podl', skupina: 'Výměnná podložka', nazev: 'Velikost 0 – 50 s podložkou', popis: 'průchozí otvory, hloubka podložkou', p: { velikost: '0', mrizka: { rezim: 'pocet', pocet: 50 }, telo: { doraz: 'podlozka', dno: 2 } } },
  ];
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    const q = kopie(VYCHOZI);
    const pp = kopie(v.p);
    if (pp.velikost) q.kapsle = kapsleZTabulky(pp.velikost);
    G.slij(q, pp);
    q.nazev = v.nazev;
    return normalizuj(q).p;
  }

  /* ---------------- odvozené rozměry ---------------- */
  /** Výška kulového vrchlíku (dno těla poloměru R) nad špičkou v místě poloměru r – kde dno sedí na hraně/kolíku. */
  const vrchlik = (R, r) => R - Math.sqrt(Math.max(0, R * R - Math.min(r, R) * Math.min(r, R)));
  /** Řady × sloupce pro zadaný počet – co nejmíň prázdných míst a poměr stran blízko podložky. */
  function rozvrhni(N, a, b, r, cil, vejde) {
    let nej = null;
    for (let R = 1; R <= N; R++) {
      const C = Math.ceil(N / R);
      if ((R - 1) * C >= N) continue;
      const w = (C - 1) * a + 2 * r + (b < a && R > 1 ? a / 2 : 0), h = (R - 1) * b + 2 * r;
      const sk = 0.5 * (R * C - N) + Math.abs(Math.log(w / h / cil)) + (vejde(w, h) ? 0 : 1000);
      if (!nej || sk < nej.sk - 1e-9) nej = { R, C, sk };
    }
    return nej;
  }
  /** Rozměry všech dílů (bez manifoldu). Délky v mm, pracovní poloha: spodek desky těl z = 0. */
  function odvozene(p) {
    const k = p.kapsle, t = p.telo, v = p.vicka, m = p.mrizka;
    const R = k.telo / 2, Lt = k.delkaTela, Lv = k.delkaVicka, Lz = k.delkaZavrene;
    const o = { R, Lt, Lv, Lz, prekryv: Lt + Lv - Lz };
    o.Dw = k.telo + t.vule;                          // otvor těla
    o.Dv = k.vicko + v.vule;                         // otvor víčka
    o.zuzeni = t.doraz === 'zuzeni';
    o.DnAuto = Math.min(k.telo - 0.6, Math.max(k.telo - 1.6, MIN_KOLIK + p.lis.vule));
    o.Dn = t.zuzeni > 0 ? t.zuzeni : o.DnAuto;       // zúžený otvor (doraz)
    o.ds = o.zuzeni ? vrchlik(R, o.Dn / 2) : 0;      // o kolik špička těla vyčnívá pod hranu zúžení
    o.zt0 = o.zuzeni ? t.dno - o.ds : t.dno;         // špička těla nad spodkem desky
    o.Zl = o.zt0 + Lt;                               // lícová plocha = okraj těla
    o.hv = p.vana.pouzit ? p.vana.vyska : 0;
    o.Hb = o.Zl + o.hv;                              // horní plocha desky těl (sem dosedne deska víček)
    o.Zi = o.Hb;
    o.hc = Lv + v.hloubka;                           // hloubka otvoru víčka
    o.Hv = o.hc + v.strop;                           // tloušťka desky víček
    o.Dvent = Math.max(2, Math.round(k.vicko * 0.5 * 10) / 10);
    // rozteč a mřížka
    o.rMax = Math.max(o.Dw / 2 + t.nabeh, o.Dv / 2 + v.nabeh, o.zuzeni ? 0 : o.Dw / 2);
    o.aMin = 2 * o.rMax + m.stenaMin;
    o.a = m.roztec > 0 ? m.roztec : Math.ceil(o.aMin * 10 - 1e-9) / 10;
    o.hex = m.usporadani === 'sestiuhelnik';
    o.b = o.hex ? o.a * S3 / 2 : o.a;
    // okraje desky kolem mřížky (vana, kolíky, pruh na text) – i pro volbu řad × sloupců, aby se deska vešla na podložku
    o.sw = p.vana.pouzit ? p.vana.stena : 2;
    const kk = p.koliky;
    o.dk = kk.pocet === 2 ? [kk.prumer, kk.prumer + 1] : [kk.prumer, kk.prumer, kk.prumer, kk.prumer];
    const dkMax = Math.max(...o.dk);
    o.th = p.text.pouzit ? p.text.vyska + 3 : 0;      // pruh na text vzadu
    const ex = 2 * (p.vana.okraj + o.sw + dkMax + 1.5 + kk.vule / 2 + 3), ey = 2 * (p.vana.okraj + o.sw) + o.th;
    const X = p.tisk.podlozkaX - 4, Y = p.tisk.podlozkaY - 4;
    const vejde = (w, h) => (w + ex <= X && h + ey <= Y) || (w + ex <= Y && h + ey <= X);
    if (m.rezim === 'rady') { o.rady = m.rady; o.sloupce = m.sloupce; o.N = m.rady * m.sloupce; }
    else {
      const r = rozvrhni(m.pocet, o.a, o.b, o.rMax, Math.max(0.5, p.tisk.podlozkaX / p.tisk.podlozkaY), vejde);
      o.rady = r.R; o.sloupce = r.C; o.N = m.pocet;
    }
    const st = [];
    for (let i = 0; i < o.rady && st.length < o.N; i++) for (let j = 0; j < o.sloupce && st.length < o.N; j++) st.push([j * o.a + (o.hex && i % 2 ? o.a / 2 : 0), -i * o.b]);
    const bx = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of st) { bx[0] = Math.min(bx[0], x); bx[1] = Math.min(bx[1], y); bx[2] = Math.max(bx[2], x); bx[3] = Math.max(bx[3], y); }
    const cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2;
    o.stredy = st.map(([x, y]) => [x - cx, y - cy]);
    o.gx = bx[2] - bx[0]; o.gy = bx[3] - bx[1];
    o.stena = o.a - 2 * Math.max(o.Dw / 2 + t.nabeh, o.Dv / 2 + v.nabeh);   // nejtenčí stěna mezi otvory (u náběhu)
    // pole otvorů (vnitřek vany), okraje a kolíky
    const ov = p.vana.okraj;
    o.pole = [-o.gx / 2 - o.rMax - ov, -o.gy / 2 - o.rMax - ov, o.gx / 2 + o.rMax + ov, o.gy / 2 + o.rMax + ov];
    o.vylevka = p.vana.pouzit && p.vana.vylevka === 'vpredu';
    o.xk = o.pole[2] + o.sw + dkMax / 2 + 1.5;
    // kolíky v y: 0,6 výšky pole; čtyři kolíky aspoň tak daleko od sebe, aby mezi otvory desky víček zůstala stěna 5 mm
    const yc = (o.pole[1] + o.pole[3]) / 2, rkMax = (dkMax + kk.vule) / 2;
    const yk = Math.max(kk.pocet === 4 ? rkMax + 2.5 : 0, Math.max(0, (o.pole[3] - o.pole[1]) / 2 - dkMax / 2 - 3) * 0.6);
    o.kolky = kk.pocet === 2 ? [[-o.xk, yc + yk], [o.xk, yc - yk]] : [[-o.xk, yc + yk], [o.xk, yc - yk], [o.xk, yc + yk], [-o.xk, yc - yk]];
    o.obrys = [-(o.xk + rkMax + 3), Math.min(o.pole[1] - o.sw, yc - yk - rkMax - 3), o.xk + rkMax + 3, Math.max(o.pole[3] + o.sw, yc + yk + rkMax + 3) + o.th];
    o.W = o.obrys[2] - o.obrys[0]; o.D = o.obrys[3] - o.obrys[1];
    o.zaobleni = Math.min(p.hrany.zaobleni, o.W / 2 - 0.5, o.D / 2 - 0.5);
    // pěchovadlo
    o.Dp = k.telo - 2 * k.stena - p.pech.vule;
    o.Lp = o.hv + p.pech.hloubka;                    // délka kolíku pod deskou pěchovadla
    // zavírací lis (a podložka)
    o.Dl = o.zuzeni ? o.Dn - p.lis.vule : k.telo - 1;
    o.dp = vrchlik(R, o.Dl / 2);                     // kde se kolík lisu dotkne dna těla
    o.Hl = o.Zi + o.hc - Lz + o.dp + p.lis.dotlaceni;   // výška kolíků lisu nad jeho deskou
    o.zdvih = o.Hl - o.dp - o.zt0;                   // o kolik lis zvedne těla
    o.zdvihPotreba = o.Zi + o.hc - Lz - o.zt0;
    o.Hpod = o.zuzeni ? 0 : t.dno + o.dp - t.korekce;   // výška podpěr výměnné podložky
    // stěrka (vejde se do vany)
    o.sterkaL = p.vana.pouzit ? (o.pole[2] - o.pole[0]) - 1 : (o.pole[2] - o.pole[0]) + 10;
    o.sterkaW = p.sterka.sirka;
    // vejde se na podložku?
    o.vejde = (o.W <= X && o.D <= Y) || (o.W <= Y && o.D <= X);
    return o;
  }

  /** Největší počet kapslí (při stejné rozteči a uspořádání), pro který se deska vejde na podložku. */
  function maxPocet(p) {
    let lo = 0, hi = Math.min(300, odvozene(p).N);
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2), q = kopie(p);
      q.mrizka.rezim = 'pocet'; q.mrizka.pocet = mid;
      if (odvozene(q).vejde) lo = mid; else hi = mid - 1;
    }
    return lo;
  }

  /* ---------------- text ---------------- */
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  const PREDPONA = { deska_tel: 'TELA', deska_vicek: 'VICKA', pechovadlo: '', lis: 'LIS', podlozka: 'PODL' };
  /** Označení velikosti pro ražený nápis (vlastní text, jinak velikost kapsle). */
  function stitek(p) {
    const P2 = PISMO();
    const vlastni = P2.bezDiakritiky(String(p.text.obsah || '')).toUpperCase().trim().slice(0, 24);
    if (vlastni) return vlastni;
    const vel = velikostZRozmeru(p.kapsle);
    return vel ? `VEL. ${vel}` : `${fmt(p.kapsle.telo, 2)} MM`;
  }
  /** Nápis na díl: obsah, výška a zda se vejde do pruhu vzadu. */
  function textPro(p, dil = 'deska_tel') {
    const P2 = PISMO(), o = odvozene(p);
    const zaklad = stitek(p), pred = PREDPONA[dil] || '';
    const obsah = (pred ? `${zaklad} ${pred}` : zaklad).trim();
    const nep = [...new Set([...obsah].filter(c => !P2.ZNAKY[c] && c !== ' '))].join('');
    const mista = o.W - 2 * Math.max(o.zaobleni, 2) - 6;
    const tah = h => 2 * Math.max(0.42, h * 0.085);
    const sirkaH = h => (obsah ? P2.text(obsah, h).sirka + tah(h) : 0);
    const vyska = p.text.vyska, sirka = sirkaH(vyska);
    const vyskaVejde = Math.max(2.5, Math.floor(vyska * mista / Math.max(sirka, 1e-9) * 10) / 10);
    return { obsah, nepodporovane: nep, mista, vyska, sirka, prilisDlouhy: sirka > mista + 0.01, vyskaVejde: Math.min(vyska, vyskaVejde), nevejde: !!obsah && sirkaH(2.5) > mista };
  }

  /* ---------------- kontroly ---------------- */
  /** Nálezy zadání {uroven, text, pole, oprava}; síť a převisy se kontrolují po stavbě (stavba.js). */
  function kontroly(p) {
    const H = [], o = odvozene(p), f = (x, d = 2) => fmt(x, d), k = p.kapsle;
    const add = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole || [], oprava });
    // kapsle
    if (k.vicko <= k.telo + 0.05) add('chyba', `Víčko (Ø ${f(k.vicko)} mm) musí být širší než tělo (Ø ${f(k.telo)} mm) – nasouvá se přes něj.`, ['kapsle.vicko'], { text: `víčko Ø ${f(k.telo + 0.3)} mm`, pole: 'kapsle.vicko', hodnota: Math.round((k.telo + 0.3) * 100) / 100 });
    if (o.prekryv < 1) add('chyba', `Zavřená kapsle (${f(k.delkaZavrene, 1)} mm) je delší než tělo a víčko dohromady – zkontrolujte délky.`, ['kapsle.delkaZavrene'], { text: `zavřená ${f(k.delkaTela + k.delkaVicka - 3, 1)} mm`, pole: 'kapsle.delkaZavrene', hodnota: Math.round((k.delkaTela + k.delkaVicka - 3) * 10) / 10 });
    else if (k.delkaZavrene < Math.max(k.delkaTela, k.delkaVicka) + 1) add('chyba', 'Zavřená kapsle musí být delší než samotné tělo.', ['kapsle.delkaZavrene'], { text: `zavřená ${f(k.delkaTela + 2, 1)} mm`, pole: 'kapsle.delkaZavrene', hodnota: Math.round((k.delkaTela + 2) * 10) / 10 });
    const ri = k.telo / 2 - k.stena;   // objem těla (válec + polokoule) – tabulkové objemy odpovídají tělu
    const Vodhad = (Math.PI * ri * ri * (k.delkaTela - k.telo / 2) + 2 / 3 * Math.PI * ri ** 3) / 1000;
    if (Math.abs(Vodhad - k.objem) > 0.3 * k.objem) add('info', `Objem ${f(k.objem)} ml nesedí s rozměry (z nich vychází asi ${f(Vodhad)} ml) – výpočet dávky počítá se zadaným objemem.`, ['kapsle.objem']);
    // otvory těl
    if (p.telo.vule < 0.1) add('varovani', `Vůle otvorů těl ${f(p.telo.vule)} mm – tiskem se otvor zúží a tělo nezapadne na doraz. Vyzkoušejte kalibrační lištou.`, ['telo.vule'], { text: 'vůle 0,3 mm', pole: 'telo.vule', hodnota: 0.3 });
    if (p.telo.vule > 0.8) add('info', `Vůle ${f(p.telo.vule)} mm – těla se v otvorech budou viklat a prášek propadne kolem.`, ['telo.vule']);
    if (o.zuzeni) {
      if (o.Dn > k.telo - 0.4) add('chyba', `Zúžení Ø ${f(o.Dn)} mm je skoro jako tělo – tělo propadne. Zúžení musí být aspoň o 0,4 mm užší.`, ['telo.zuzeni'], { text: 'zúžení automaticky', pole: 'telo.zuzeni', hodnota: 0 });
      if (o.zt0 < 0.3) {
        const dno = Math.ceil((o.ds + 0.6) * 10) / 10;
        add('chyba', `Špička těla by vyčnívala pod desku (dno pod zúžením ${f(p.telo.dno, 1)} mm, špička ho přesahuje o ${f(o.ds)} mm) – zesilte dno.`, ['telo.dno'], { text: `dno ${f(dno, 1)} mm`, pole: 'telo.dno', hodnota: dno });
      }
    } else {
      if (p.telo.dno < 1) add('varovani', `Podpěra podložky jen ${f(p.telo.dno, 1)} mm – otvor desky skoro nevede tělo.`, ['telo.dno'], { text: 'podpěra 2 mm', pole: 'telo.dno', hodnota: 2 });
      if (o.Hpod < 0.6) add('chyba', `Podpěry podložky by měly jen ${f(o.Hpod)} mm – zvětšete výšku podpěry nebo korekci.`, ['telo.korekce', 'telo.dno'], { text: 'korekce 0', pole: 'telo.korekce', hodnota: 0 });
    }
    // otvory víček
    if (p.vicka.vule > 0.4) add('varovani', `Vůle otvorů víček ${f(p.vicka.vule)} mm – víčka mohou z obrácené desky vypadávat. Vyzkoušejte kalibrační lištou.`, ['vicka.vule'], { text: 'vůle 0,15 mm', pole: 'vicka.vule', hodnota: 0.15 });
    if (p.vicka.vule < -0.1) add('info', `Vůle víček ${f(p.vicka.vule)} mm (přesah) – víčka půjdou do otvorů ztuha, mohou se zmáčknout.`, ['vicka.vule']);
    // mřížka
    if (o.stena < p.mrizka.stenaMin - 1e-6) {
      const a = Math.ceil(o.aMin * 10 - 1e-9) / 10;
      add(o.stena < 0.6 ? 'chyba' : 'varovani', `Stěna mezi otvory je jen ${f(o.stena)} mm (nejméně ${f(p.mrizka.stenaMin, 1)} mm) – zvětšete rozteč.`, ['mrizka.roztec'], { text: `rozteč ${f(a, 1)} mm`, pole: 'mrizka.roztec', hodnota: a });
    }
    if (!o.vejde) {
      const dva = kopie(p); dva.mrizka.rezim = 'pocet'; dva.mrizka.pocet = Math.ceil(o.N / 2);
      const pul = odvozene(dva).vejde && p.tisk.sady * 2 <= MEZE['tisk.sady'][1];
      const mx = maxPocet(p);
      const op = pul ? { text: `rozdělit na 2 desky po ${Math.ceil(o.N / 2)}`, zmeny: { 'mrizka.rezim': 'pocet', 'mrizka.pocet': Math.ceil(o.N / 2), 'tisk.sady': p.tisk.sady * 2 } }
        : mx > 0 ? { text: `${mx} kapslí na desku`, zmeny: { 'mrizka.rezim': 'pocet', 'mrizka.pocet': mx } } : undefined;
      add('chyba', `Deska ${f(o.W, 0)} × ${f(o.D, 0)} mm se nevejde na podložku ${f(p.tisk.podlozkaX, 0)} × ${f(p.tisk.podlozkaY, 0)} mm – rozdělte ji na dvě menší plničky, nebo zmenšete počet${mx ? ` (vejde se ${mx})` : ''}.`, ['mrizka.pocet', 'tisk.podlozkaX'], op);
    }
    if (p.mrizka.rezim === 'pocet' && o.rady * o.sloupce > o.N) add('info', `${o.N} kapslí v mřížce ${o.rady} × ${o.sloupce} – poslední řada je neúplná.`, ['mrizka.pocet']);
    // kolíky pěchovadla a lisu – krátké a tlusté, svisle
    if (p.pech.pouzit && o.Dp < MIN_KOLIK - 1e-9) {
      const vule = Math.round((k.telo - 2 * k.stena - MIN_KOLIK) * 100) / 100;
      add('varovani', `Kolíky pěchovadla Ø ${f(o.Dp)} mm jsou tenké (pod ${f(MIN_KOLIK, 1)} mm) – snadno se ulomí nebo se nevytisknou.`, ['pech.vule'],
        vule >= MEZE['pech.vule'][0] ? { text: `vůle ${f(vule)} mm`, pole: 'pech.vule', hodnota: vule } : undefined);
    }
    if (p.pech.pouzit && p.pech.hloubka > k.delkaTela - 3) add('varovani', `Pěchovadlo zajede ${f(p.pech.hloubka, 1)} mm hluboko – tělo je dlouhé ${f(k.delkaTela, 1)} mm, kolík by mohl dno prorazit.`, ['pech.hloubka'], { text: `hloubka ${f(Math.floor(k.delkaTela / 3), 0)} mm`, pole: 'pech.hloubka', hodnota: Math.floor(k.delkaTela / 3) });
    if (p.pech.pouzit && p.koliky.vyska > p.pech.tl + 0.01) add('info', `Vodicí kolíky (${f(p.koliky.vyska, 1)} mm) budou o ${f(p.koliky.vyska - p.pech.tl, 1)} mm vyčnívat nad pěchovadlo – nevadí, jen je cítit pod dlaní.`, ['koliky.vyska']);
    if (p.lis.pouzit && o.Dl < MIN_KOLIK - 1e-9) {
      const op = o.zuzeni && p.telo.zuzeni > 0 ? { text: 'zúžení automaticky', pole: 'telo.zuzeni', hodnota: 0 }
        : o.zuzeni && k.telo - 0.6 - p.lis.vule >= MIN_KOLIK ? undefined
          : (o.Dn - MIN_KOLIK >= MEZE['lis.vule'][0] && o.zuzeni ? { text: `vůle lisu ${f(o.Dn - MIN_KOLIK)} mm`, pole: 'lis.vule', hodnota: Math.floor((o.Dn - MIN_KOLIK) * 100) / 100 } : undefined);
      add('varovani', `Kolíky zavíracího lisu Ø ${f(o.Dl)} mm jsou tenké (pod ${f(MIN_KOLIK, 1)} mm) – snadno se ulomí.`, ['telo.zuzeni', 'lis.vule'], op);
    }
    if (p.lis.pouzit && o.Hl > 5 * o.Dl) add('info', `Kolíky lisu jsou ${f(o.Hl, 1)} mm vysoké při Ø ${f(o.Dl, 1)} mm – tiskněte pomaleji, ať se nekývají.`, ['lis.vule']);
    if (p.lis.pouzit && p.lis.dotlaceni > 0.5) add('varovani', `Dotlačení ${f(p.lis.dotlaceni, 1)} mm za zavřenou délku – lis může zmáčknout dna kapslí.`, ['lis.dotlaceni'], { text: 'dotlačení 0', pole: 'lis.dotlaceni', hodnota: 0 });
    if (!p.lis.pouzit) add('info', 'Bez zavíracího lisu se kapsle zavírají ručně – deska víček sama těla nezvedne (víčko je širší než otvor těla).', ['lis.pouzit']);
    // vodicí kolíky
    if (p.koliky.vule < 0.1) add('varovani', `Vůle vodicích kolíků ${f(p.koliky.vule)} mm – deska víček půjde nasadit ztuha.`, ['koliky.vule'], { text: 'vůle 0,3 mm', pole: 'koliky.vule', hodnota: 0.3 });
    if (p.koliky.vule > 0.6) add('info', `Vůle kolíků ${f(p.koliky.vule, 1)} mm – deska víček bude mít vůli ${f(p.koliky.vule / 2, 1)} mm do stran, otvory se nemusí potkat s těly.`, ['koliky.vule']);
    if (p.koliky.vyska < 3) add('varovani', 'Vodicí kolíky nižší než 3 mm desku víček sotva navedou.', ['koliky.vyska'], { text: 'výška 6 mm', pole: 'koliky.vyska', hodnota: 6 });
    // text
    if (p.text.pouzit) {
      for (const dil of ['deska_tel', 'deska_vicek']) {
        const tx = textPro(p, dil);
        if (tx.nevejde) { add('varovani', `Nápis „${tx.obsah}“ se nevejde ani písmem 2,5 mm – vynechá se.`, ['text.obsah'], { text: 'bez nápisu', pole: 'text.pouzit', hodnota: false }); break; }
        if (tx.prilisDlouhy) { add('varovani', `Nápis „${tx.obsah}“ je delší než deska – písmo se zmenší na ${f(tx.vyskaVejde, 1)} mm.`, ['text.obsah', 'text.vyska'], { text: `písmo ${f(tx.vyskaVejde, 1)} mm`, pole: 'text.vyska', hodnota: tx.vyskaVejde }); break; }
        if (tx.nepodporovane) { add('info', `Znaky ${tx.nepodporovane} písmo nemá – vynechají se (velká písmena bez diakritiky, číslice, , . : -).`, ['text.obsah']); break; }
      }
    }
    if (p.tisk.uhel > 50) add('info', `Povolený převis ${f(p.tisk.uhel, 0)}° – díly jsou navržené na 45°.`, ['tisk.uhel']);
    return H;
  }

  /* ---------------- kalibrace ---------------- */
  /** Kalibrační řady: otvory těl, otvory víček, vodicí kolíky (hodnoty = vůle, krok kolem současné). */
  function kalibrace(p) {
    const k = p.tisk.krokKalibrace, rada = (z, min) => [-2, -1, 0, 1, 2].map(i => Math.max(min, Math.round((z + i * k) * 100) / 100));
    return [
      { id: 'tela', nazev: 'Lišta otvorů těl', hodnoty: rada(p.telo.vule, MEZE['telo.vule'][0]), jednotka: 'mm vůle na průměr', pole: 'telo.vule',
        navod: 'Nejtěsnější otvor, do kterého tělo samo sklouzne až na doraz – a jeho okraj lícuje s horní plochou (přejeďte nehtem).' },
      { id: 'vicka', nazev: 'Lišta otvorů víček', hodnoty: rada(p.vicka.vule, MEZE['vicka.vule'][0]), jednotka: 'mm vůle na průměr', pole: 'vicka.vule',
        navod: 'Otvor, ve kterém víčko drží i v obrácené liště, ale jde vložit bez zmáčknutí.' },
      { id: 'koliky', nazev: 'Vodicí kolík a otvory', hodnoty: rada(p.koliky.vule, MEZE['koliky.vule'][0]), jednotka: 'mm vůle na průměr', pole: 'koliky.vule',
        navod: 'Nejtěsnější otvor, do kterého kolík vklouzne bez tlaku a neviklá se.' },
    ];
  }

  /* ---------------- výpočet dávky ---------------- */
  /** Hmotnost náplně (mg) podle objemu kapsle, sypné hustoty a zhutnění pěchováním. */
  function davka(p) {
    const v = p.vypocet, o = odvozene(p), V = p.kapsle.objem;
    const mg = V * v.hustota * v.pechovani * 1000;
    const ztr = v.ztraty / 100;
    const r = { mg, mgVolne: V * v.hustota * 1000, naDesku: o.N * mg / 1000 * (1 + ztr) };
    r.kapsli = mg > 0 ? Math.floor(v.hmotnost * 1000 * (1 - ztr) / mg) : 0;
    r.desek = o.N ? r.kapsli / o.N : 0;
    r.tabulka = VELIKOSTI.map(x => ({ id: x.id, ml: x.ml, mg: x.ml * v.hustota * v.pechovani * 1000 }));
    if (v.davka > 0) {
      r.hustotaPotreba = v.davka / (V * v.pechovani * 1000);
      const vej = r.tabulka.filter(x => x.mg >= v.davka).sort((a, b) => a.ml - b.ml);
      r.doporucena = vej.length ? vej[0].id : null;
      r.kapsliNaDavku = Math.ceil(v.davka / mg - 1e-9);
    }
    return r;
  }

  /* ---------------- kusovník a odhady ---------------- */
  function kusovnik(p, model) {
    const o = odvozene(p), r = [], ks = p.tisk.sady;
    if (model) for (const d of model.dily) r.push({ druh: 'tisk', nazev: d.nazev, ks, d, pozn: d.pozn || '' });
    const vel = velikostZRozmeru(p.kapsle);
    r.push({ druh: 'nakup', nazev: `Prázdné tvrdé kapsle ${vel ? `velikost ${vel}` : `Ø ${fmt(p.kapsle.telo, 2)} mm`}`, ks: o.N * ks, pozn: 'jedna náplň desky; želatinové nebo rostlinné (HPMC)' });
    r.push({ druh: 'nakup', nazev: 'Digitální váha s rozlišením 0,01 g', ks: 1, pozn: 'prášek a hotové kapsle vždy vážit' });
    return r;
  }
  function odhadSlicer(dily, p) {
    const mat = MATERIALY[p.tisk.material], ks = p.tisk.sady, vypln = p.tisk.vypln / 100, steny = p.tisk.steny, stopa = 0.45;
    let V = 0, Vp = 0;
    for (const d of dily) {
      const sk = Math.min(d.objem, (d.plocha || 0) * steny * stopa);
      V += sk + (d.objem - sk) * vypln; Vp += d.objem;
    }
    V *= ks; Vp *= ks;
    const od = G.odhadTisku(V, mat.hustota, { dilu: dily.length * ks }), plny = G.odhadTisku(Vp, mat.hustota, { dilu: dily.length * ks });
    return Object.assign(od, { V, gPlny: plny.g, plny });
  }
  function popis(p) {
    const o = odvozene(p), vel = velikostZRozmeru(p.kapsle);
    return `${vel ? `velikost ${vel}` : `tělo Ø ${fmt(p.kapsle.telo, 2)} mm`} · ${o.N} kapslí (${o.rady} × ${o.sloupce}) · rozteč ${fmt(o.a, 1)} mm`;
  }

  const TYP = 'plnicka_kapsli';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Plnička kapslí');

  const API = {
    AKTUALIZACE, MIN_KOLIK, VELIKOSTI, PRASKY, MATERIALY, BARVY, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    normalizuj, predvolba, kapsleZTabulky, velikostZRozmeru, vrchlik, odvozene, maxPocet, stitek, textPro, kontroly, kalibrace, davka,
    kusovnik, odhadSlicer, popis, ulozProjekt, nactiProjekt, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, S3,
  };
  API.postav = (w, p, volby) => (uzel ? require('./stavba.js') : window.PLKA_STAVBA).postav(w, p, volby, API);
  if (uzel) module.exports = API; else window.PLKA = API;
})();
