/* Štukové šablony – jádro generátoru bez DOM (spustitelné v node).
   Druhy: tažná šablona (lineární – deska s břitem = negativ profilu + vůle, úkos břitu na zadní straně, čepy do saní,
   sáně s vodítkem na lať, vzpěry, madlo; nebo nosná deska pro plechový břit), rotační šablona (rozety a kruhové římsy –
   rameno s pouzdrem čepu v ose, čep se stropní přírubou), rohy a pokosy (pokosnice pro lištu daného profilu + měrka
   pokosového řezu = profil protažený 1/sin(γ/2)), kontrolní měrka (negativ a pozitiv profilu), kalibrace (vůle břitu
   a drážek saní). Výpočty: plocha průřezu → spotřeba hmoty na běžný metr, vrstvy, rozvinutá délka, hmotnost na metr.
   Každý tištěný díl je postavený v TISKOVÉ POLOZE (z = 0 na podložce, deska naplocho čelem dolů – úkos břitu míří nahoru);
   S = matice 3×4 z tiskové polohy do sestavy (svět: X = vyložení od stěny, Y = směr tažení, Z = nahoru podél stěny).
   Objemové hmotnosti a spotřeby hmot jsou typické – ověřit (12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const PR = uzel ? require('./profil.js') : window.STUK_PROFIL;
  const PISMO = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const fmt = G.fmt, kopie = G.kopie;
  const RAD = Math.PI / 180, TAU = 2 * Math.PI;
  const AKTUALIZACE = '12/2026';

  const MATERIALY = {
    PETG: { nazev: 'PETG', hustota: 1.27, pozn: 'odolá vlhkosti a zásadité hmotě – doporučeno' },
    ASA: { nazev: 'ASA', hustota: 1.07, pozn: 'odolná vlhku i UV, na venkovní práce' },
    PLA: { nazev: 'PLA', hustota: 1.24, pozn: 've vlhké hmotě časem měkne – jen krátkodobě' },
    PA: { nazev: 'PA (nylon)', hustota: 1.14, pozn: 'houževnatý, saje vodu' },
  };
  /** Hmoty na tažení: spotřeba suché směsi na litr hotové lišty, objemová hmotnost hotové (vlhké) hmoty, největší vrstva. Typické – ověřit. */
  const HMOTY = {
    sadra: { nazev: 'štuková sádra', spotreba: 1.0, hustota: 1.2, vrstva: 10, pozn: 'tuhne 8–15 min, táhnout rychle; vysušená ≈ 1,0 kg/dm³' },
    sadrovapenna: { nazev: 'sádrovápenná směs', spotreba: 1.1, hustota: 1.35, vrstva: 12, pozn: 'delší zpracovatelnost než čistá sádra' },
    vapno: { nazev: 'vápenná omítka (jádro)', spotreba: 1.5, hustota: 1.7, vrstva: 15, pozn: 'vrstvy nechat zavadnout, fasády a historické římsy' },
    stuk: { nazev: 'vápenný štuk (jemná)', spotreba: 1.4, hustota: 1.6, vrstva: 3, pozn: 'jen dotahovací vrstva 2–3 mm' },
    vlastni: { nazev: 'vlastní hodnoty', spotreba: 1.2, hustota: 1.4, vrstva: 10, pozn: 'podle technického listu' },
  };
  const NAZVY = {
    druh: { linearni: 'tažná šablona (lineární)', rotacni: 'rotační šablona', pokos: 'rohy a pokosy', kontrola: 'kontrolní měrka', kalibrace: 'kalibrační vzorek' },
    podklad: { stena: 'jedna rovina (stěna, strop, stůl)', kout: 'kout stěna–strop' },
    material: { tisk: 'celá tištěná (břit z plastu)', plech: 'nosná deska pro plechový břit' },
    format: { A4: 'A4 naležato', A3: 'A3 naležato' },
  };
  /** Barvy dílů – odlišné od legendy převisů (žlutá = strop/most, červená = převis). */
  const BARVY = { sablona: '#2FA58F', jadro: '#3E9C6A', sane: '#7E6BC9', vzpera: '#4F86D9', madlo: '#5E6E80', cep: '#5E6E80',
    pokosnice: '#4F86D9', meric: '#2E8FC4', pozitiv: '#7E6BC9', kalibrace: '#5E6E80', plech: '#A9B4BE', lista: '#E9E3D3', stena: '#9AA0A6', lat: '#B08A5A' };

  const VYCHOZI = {
    verze: 1, nazev: 'Korunní římsa 120', druh: 'linearni', diry: 'kapka',
    profil: { podklad: 'kout', prvky: kopie(PR.PREDLOHY.korunni.prvky) },
    sablona: { vule: 0.3, tl: 5, brit: 1.2, ukos: 35, okraj: 25, dole: 30, material: 'tisk', odsazeni: 3, plech: 0.8, jadro: 0, popisek: true },
    sane: { delka: 170, tl: 6, latSirka: 30, latVyska: 20, vodit: true, vule: 0.3, vzpery: true, madlo: true },
    rotace: { polomer: 0, rameno: 14, cep: 6, vule: 0.3 },
    pokos: { roh: 90, rez: 1.2, delka: 200, stena: 5, vule: 0.6 },
    meric: { tl: 3, vule: 0.3, pozitiv: true, negativ: true },
    kalibrace: { krok: 0.15 },
    hmota: { druh: 'sadra', spotreba: 1.0, hustota: 1.2, vrstva: 10, delka: 5, prorez: 10 },
    vyroba: { format: 'A4' },
    tisk: { material: 'PETG', vrstva: 0.2, uhel: 45, podlozkaX: 220, podlozkaY: 220, mezera: 6 },
  };
  const MEZE = {
    'sablona.vule': [0, 3], 'sablona.tl': [2, 15], 'sablona.brit': [0.6, 6], 'sablona.ukos': [20, 60], 'sablona.okraj': [8, 150],
    'sablona.dole': [12, 150], 'sablona.odsazeni': [1, 10], 'sablona.plech': [0.3, 3], 'sablona.jadro': [0, 15],
    'sane.delka': [60, 400], 'sane.tl': [3, 15], 'sane.latSirka': [10, 80], 'sane.latVyska': [10, 60], 'sane.vule': [0, 1.5],
    'rotace.polomer': [0, 2000], 'rotace.rameno': [8, 40], 'rotace.cep': [3, 12], 'rotace.vule': [0, 1],
    'pokos.roh': [30, 179], 'pokos.rez': [0.4, 4], 'pokos.delka': [80, 400], 'pokos.stena': [3, 12], 'pokos.vule': [0, 3],
    'meric.tl': [1.5, 10], 'meric.vule': [0, 2], 'kalibrace.krok': [0.05, 0.5],
    'hmota.spotreba': [0.3, 3], 'hmota.hustota': [0.3, 3], 'hmota.vrstva': [1, 50], 'hmota.delka': [0.1, 500], 'hmota.prorez': [0, 50],
    'tisk.vrstva': [0.05, 0.4], 'tisk.uhel': [20, 75], 'tisk.podlozkaX': [80, 600], 'tisk.podlozkaY': [80, 600], 'tisk.mezera': [2, 30],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), diry: ['kapka', 'kruh'], 'profil.podklad': Object.keys(NAZVY.podklad),
    'sablona.material': Object.keys(NAZVY.material), 'hmota.druh': Object.keys(HMOTY), 'vyroba.format': Object.keys(NAZVY.format),
    'tisk.material': Object.keys(MATERIALY),
  };

  const prof = (id, x) => Object.assign({ profil: { podklad: PR.PREDLOHY[id].podklad, prvky: kopie(PR.PREDLOHY[id].prvky) } }, x);
  /** Předvolby: jen odchylky od výchozího projektu. Skupina = druh (první skupina Předvoleb). */
  const PREDVOLBY = [
    { id: 'korunni', skupina: 'Tažná šablona', nazev: 'Korunní římsa 120 mm', popis: 'kout stěna–strop, 120 × 68, tištěná šablona se saněmi', p: {} },
    { id: 'jednoducha', skupina: 'Tažná šablona', nazev: 'Jednoduchá římsa', popis: 'páska, výžlabek, věnec – 52 × 30', p: prof('jednoducha', { nazev: 'Jednoduchá římsa' }) },
    { id: 'kordon', skupina: 'Tažná šablona', nazev: 'Kordonová římsa', popis: 'fasádní pás s okapním sklonem, vápenná omítka', p: prof('kordonova', { nazev: 'Kordonová římsa', hmota: { druh: 'vapno', spotreba: 1.5, hustota: 1.7, vrstva: 15, delka: 12 }, tisk: { material: 'ASA' } }) },
    { id: 'sambrana', skupina: 'Tažná šablona', nazev: 'Šambrána okna', popis: 'dvě fascie a talon, šířka 113 mm', p: prof('sambrana', { nazev: 'Šambrána okna', hmota: { druh: 'vapno', spotreba: 1.5, hustota: 1.7, vrstva: 15, delka: 5.2 } }) },
    { id: 'sokl', skupina: 'Tažná šablona', nazev: 'Sokl', popis: 'plintus, oblounek, skocie a astragal', p: prof('sokl', { nazev: 'Sokl', sablona: { okraj: 20 } }) },
    { id: 'fabion', skupina: 'Tažná šablona', nazev: 'Stropní lišta s fabionem', popis: 'velký výžlabek do stropu 82 × 72', p: prof('fabion', { nazev: 'Fabion', hmota: { delka: 16 } }) },
    { id: 'rustika', skupina: 'Tažná šablona', nazev: 'Rustika', popis: 'bosáž – kvádr se zkosenými hranami', p: prof('rustika', { nazev: 'Rustika', sablona: { okraj: 20 } }) },
    { id: 'plech', skupina: 'Tažná šablona', nazev: 'Šablona s plechovým břitem', popis: 'kordonová římsa, nosná deska + pozink 0,8 z PDF 1:1', p: prof('kordonova', { nazev: 'Kordon – plech', sablona: { material: 'plech' } }) },
    { id: 'rozeta', skupina: 'Rotační šablona', nazev: 'Rozeta Ø 160', popis: 'rameno s pouzdrem čepu v ose rozety', p: prof('rozeta', { nazev: 'Rozeta Ø 160', druh: 'rotacni', sablona: { okraj: 20, dole: 15 } }) },
    { id: 'kruhova', skupina: 'Rotační šablona', nazev: 'Kruhová římsa R 120', popis: 'jednoduchá římsa kolem lustru, poloměr 120–172', p: prof('jednoducha', { nazev: 'Kruhová římsa', druh: 'rotacni', rotace: { polomer: 120 }, sablona: { okraj: 20, dole: 15 } }) },
    { id: 'pokos', skupina: 'Rohy a pokosy', nazev: 'Pokosový přípravek', popis: 'pokosnice pro korunní římsu + měrka řezu 45°', p: { nazev: 'Pokosnice – korunní', druh: 'pokos' } },
    { id: 'meric', skupina: 'Kontrolní měrka', nazev: 'Měrka staré římsy', popis: 'negativ a pozitiv kordonové římsy k opravám', p: prof('kordonova', { nazev: 'Měrka kordonu', druh: 'kontrola' }) },
    { id: 'kalibrace', skupina: 'Kalibrace', nazev: 'Kalibrační vzorek', popis: 'zářezy vůle břitu a drážky saní', p: { nazev: 'Kalibrace', druh: 'kalibrace' } },
  ];

  /* ---------------- normalizace ---------------- */
  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    const n = PR.normalizujPrvky(r.p.profil.prvky);
    r.p.profil.prvky = n.prvky;
    r.hlaseni.push(...n.hlaseni);
    if (r.p.sablona.brit > r.p.sablona.tl - 0.4) r.p.sablona.brit = Math.max(0.6, Math.round((r.p.sablona.tl - 0.4) * 10) / 10);
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }

  /* ---------------- odvozené veličiny ---------------- */
  const omez = (x, a, b) => Math.max(a, Math.min(b, x));
  /** Nejbližší poloha k cíli, kde interval šířky s nezasahuje do zakázaných [a, b] a leží v [min, max]. */
  function volnaPoloha(cil, s, zakazane, min, max) {
    const ok = x => x - s / 2 >= min - 1e-9 && x + s / 2 <= max + 1e-9 && zakazane.every(([a, b]) => x + s / 2 <= a || x - s / 2 >= b);
    if (ok(cil)) return cil;
    for (let d = 0.5; d < max - min + s; d += 0.5) { if (ok(cil + d)) return cil + d; if (ok(cil - d)) return cil - d; }
    return null;
  }
  /** Největší tloušťka hmoty kolmo k podkladu (u koutu k bližší z obou ploch). */
  function tloustkaHmoty(pr) {
    let m = 0;
    for (const q of pr.Pv) m = Math.max(m, pr.kout ? Math.min(q[0], pr.U - q[1]) : q[0]);
    return m;
  }
  /** Vyložení profilu v pásmu y ∈ [a, b] (kvůli místu pro madlo nad saněmi). */
  function vylozeniVPasmu(pr, a, b) {
    let m = 0;
    const P = pr.M;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[(i + 1) % P.length];
      if (Math.max(p[1], q[1]) < a || Math.min(p[1], q[1]) > b) continue;
      m = Math.max(m, p[1] >= a && p[1] <= b ? p[0] : 0, q[1] >= a && q[1] <= b ? q[0] : 0);
      // průsečíky hran s hranicemi pásma
      for (const y of [a, b]) if ((p[1] - y) * (q[1] - y) < 0) m = Math.max(m, p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]));
    }
    return m;
  }

  function odvozene(p) {
    const rot = p.druh === 'rotacni';
    const pr = PR.odvod({ podklad: rot ? 'stena' : p.profil.podklad, prvky: p.profil.prvky }, { rotace: rot && p.rotace.polomer < 1e-9 });   // úsečky na ose (R = 0) nejsou plochou
    const S = p.sablona, sn = p.sane, R = p.rotace;
    const plech = S.material === 'plech';
    const o = { pr, rot, plech, kout: pr.kout };
    const xm = Math.max(pr.xmax, 1);
    // ---- deska šablony (souřadnice profilu: x od podkladu, y podél) ----
    o.Y0 = -S.dole;
    o.Ye = pr.kout ? pr.U : pr.U + S.okraj;
    o.X1 = xm + S.okraj;
    o.wb = (S.tl - S.brit) / Math.tan(S.ukos * RAD);         // šířka úkosu břitu
    o.notch = S.vule;                                         // odsazení břitu od profilu
    o.notchDeska = plech ? S.vule + S.odsazeni : S.vule;      // tištěná deska (u plechu odsazená za břit)
    if (rot) {
      o.R0 = R.polomer;
      o.Db = Math.max(R.cep + 8, S.tl + 4);                     // pouzdro čepu (tvar D, plochou stranou na podložce)
      o.rc = (R.cep + R.vule) / 2;                             // poloměr díry pro čep
      o.armW = Math.max(R.rameno, o.Db * 0.8);
      o.X1 = Math.max(o.X1, xm + S.vule + 3 + o.armW);          // rameno vede mimo hmotu – rotací ji nezasáhne
      o.Ys = Math.max(o.Y0, -o.R0 + o.rc + 1.2);                // deska nesmí zasáhnout čep ani protější stranu rozety
      o.Ya = -o.R0 - o.Db / 2 - 1;                              // konec ramene za osou
      o.Y0 = o.Ys;
      o.delkaCepu = o.X1 + 3;
      o.Df = Math.max(30, R.cep + 24);
    }
    // ---- čepy desky do saní (lineární) ----
    o.ts = sn.tl;
    o.plechT = plech ? S.plech : 0;
    o.slotY = S.tl + o.plechT + 2 * sn.vule;                  // šířka drážky v saních (deska + plech + vůle)
    if (!rot) {
      o.Lf = 8 + o.plechT;                                     // přesah saní před břitem
      o.lipT = 4; o.lipH = Math.min(12, sn.latVyska);
      o.lip = sn.vodit ? [sn.latSirka + sn.vule, sn.latSirka + sn.vule + o.lipT] : null;
      o.Xs = Math.max(o.X1, o.lip ? o.lip[1] + 3 : 0);
      const zak = o.lip ? [[o.lip[0] - 1.2, o.lip[1] + 1.2]] : [];
      // dva čepy desky do saní (mimo vodítko); když se nevejdou, zúží se až na 6 mm
      for (let wt = omez(0.22 * o.X1, 8, 22); wt >= 6 - 1e-9; wt -= 1) {
        o.wt = wt; o.cepy = [];
        for (const c of [0.27, 0.75]) {
          const x = volnaPoloha(c * o.X1, wt + 2 * sn.vule, zak.concat(o.cepy.map(a => [a - wt / 2 - 3, a + wt / 2 + 3])), 4, o.X1 - 4);
          if (x !== null) o.cepy.push(x);
        }
        if (o.cepy.length === 2) break;
      }
      // vzpěry (trojúhelníky za deskou) a madlo
      o.tg = 5; o.Hg = Math.min(S.dole - 4 - o.wb - S.vule, 60); o.Lg = Math.min(Math.round(1.3 * o.Hg), 55);
      o.vzpery = [];
      const obsazene = zak.slice();
      if (sn.vzpery && o.Hg >= 8) for (const c of o.X1 > 45 ? [0.12, 0.92] : [0.5]) {
        const x = volnaPoloha(c * o.X1, o.tg + 2 * sn.vule, obsazene, 3, o.X1 - 3);
        if (x !== null) { o.vzpery.push(x); obsazene.push([x - o.tg / 2 - 3, x + o.tg / 2 + 3]); }
      }
      o.madlo = null;
      if (sn.madlo) {
        const th = 8, Lh = 104, Hh = 40, bw = 12;
        const xmin = vylozeniVPasmu(pr, o.Y0 - 1, o.Y0 + Hh + 3) + S.vule + 3 + th / 2;
        const x = volnaPoloha(Math.max(xmin, 0.55 * o.Xs), th + 2 * sn.vule, obsazene, Math.max(3, xmin - th / 2), o.Xs - 3);
        if (x !== null) o.madlo = { x, th, Lh, Hh, bw, yOff: 6 };
      }
      const zadni = Math.max(o.vzpery.length ? o.Lg : 0, o.madlo ? o.madlo.yOff + o.madlo.Lh : 0);
      o.Ls = Math.max(sn.delka, Math.ceil(o.Lf + S.tl + zadni + 8));
      o.Yb0 = S.tl + o.Lf - o.Ls;                               // začátek saní v ose tažení (svět Y)
    }
    // ---- díry pro šrouby desky / plechu ----
    o.diry = diryDesky(o, p);
    // ---- pokos ----
    o.gama = p.pokos.roh;
    o.kPokos = 1 / Math.sin(o.gama / 2 * RAD);
    o.uhelRezu = o.gama / 2;                                  // úhel řezu od osy lišty
    // ---- výpočty hmoty ----
    o.vyp = vypocty(p, pr, o);
    return o;
  }

  /** Díry Ø 3,5 pro vruty mezi plechem a nosnou deskou: daleko od břitu a od okrajů (vzorkování mřížkou). */
  function diryDesky(o, p) {
    const pr = o.pr, M = pr.M, odstup = p.sablona.vule + p.sablona.odsazeni + 6, kraj = 6, d = 3.5;
    if (M.length < 3) return [];
    const kand = [];
    const ya = o.rot ? o.Ys : o.Y0, krok = Math.max(2, Math.sqrt(o.X1 * (o.Ye - ya) / 2500));
    for (let x = kraj; x <= o.X1 - kraj; x += krok) for (let y = ya + kraj; y <= o.Ye - kraj; y += krok) {
      const q = [x, y];
      if (o.rot && x > o.X1 - o.armW - 3 && y < ya + 10) continue;
      if (PR.uvnitr(q, M) || PR.vzdCary(q, M, true) < odstup) continue;
      kand.push(q);
    }
    if (!kand.length) return [];
    const out = [];
    // první: nejblíž rohu (X1, Y0), další nejvzdálenější od vybraných
    let prvni = kand.reduce((a, b) => (Math.hypot(b[0] - o.X1, b[1] - ya) < Math.hypot(a[0] - o.X1, a[1] - ya) ? b : a));
    out.push(prvni);
    while (out.length < 3) {
      let nej = null, nd = -1;
      for (const q of kand) { const dm = Math.min(...out.map(z => Math.hypot(q[0] - z[0], q[1] - z[1]))); if (dm > nd) { nd = dm; nej = q; } }
      if (!nej || nd < 15) break;
      out.push(nej);
    }
    return out.map(q => ({ x: q[0], y: q[1], d }));
  }

  /** Výpočty hmoty: spotřeba, objem, vrstvy, rozvinutá délka, hmotnost. */
  function vypocty(p, pr, o) {
    const h = p.hmota, A = Math.max(0, pr.A);
    const r = { A, rozvinuta: pr.rozvinuta };
    r.litruNaMetr = A / 1000;
    r.kgNaMetr = r.litruNaMetr * h.spotreba * (1 + h.prorez / 100);
    r.hmotnostNaMetr = r.litruNaMetr * h.hustota;
    r.povrchNaMetr = pr.rozvinuta / 1000;
    if (o.rot) {
      r.rTeziste = o.R0 + pr.tez[1];
      r.delka = TAU * r.rTeziste / 1000;
      r.objem = A * TAU * r.rTeziste / 1e6;
      r.povrch = TAU * (o.R0 * pr.rozvinuta + pr.momentKrivky) / 1e6;
      r.prumer = 2 * (o.R0 + pr.U);
    } else {
      r.delka = h.delka;
      r.objem = r.litruNaMetr * h.delka;
      r.povrch = r.povrchNaMetr * h.delka;
    }
    r.kg = r.objem * h.spotreba * (1 + h.prorez / 100);
    r.hmotnost = r.objem * h.hustota;
    r.tmax = tloustkaHmoty(pr);
    r.vrstvy = Math.max(1, Math.ceil(r.tmax / h.vrstva - 1e-9));
    r.tahu = r.vrstvy * 2 + 2;
    return r;
  }

  /* ---------------- kontroly ---------------- */
  function kontroly(p, oo) {
    const o = oo || odvozene(p), pr = o.pr, H = [], S = p.sablona;
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    const prv = p.profil.prvky;
    if (p.druh !== 'kalibrace') {
      if (!prv.length) { hl('chyba', 'Profil nemá žádný prvek – přidejte prvky nebo zvolte předlohu.', 'profil.podklad'); return H; }
      prv.forEach((q, i) => {
        const T = PR.TYPY[q.typ];
        if (PR.KRIVKY.includes(q.typ)) {
          if (q.v < 1) hl('chyba', `Prvek ${i + 1} (${T.zkr}): výška ${fmt(q.v, 1)} mm je na oblouk příliš malá (nejméně 1 mm).`, `profil.prvky.${i}.v`);
          if (['ovolo', 'kavetto', 'cyma_recta', 'cyma_reversa'].includes(q.typ) && Math.abs(q.p) < 1) hl('chyba', `Prvek ${i + 1} (${T.zkr}): předsazení p musí být aspoň 1 mm (jinak oblouk nemá tvar).`, `profil.prvky.${i}.p`);
          if (['oblounek', 'skocie', 'astragal'].includes(q.typ) && q.d < 0.5) hl('varovani', `Prvek ${i + 1} (${T.zkr}): vypouklost d je skoro nulová.`, `profil.prvky.${i}.d`);
        }
        if (q.typ === 'body' && q.body.length < 1) hl('chyba', `Prvek ${i + 1}: nemá body.`, `profil.prvky.${i}.typ`);
      });
      if (pr.B.length < 3) hl('chyba', 'Profil je jen úsečka – nemá plochu.', 'profil.podklad');
      if (pr.zaPodkladem) hl('chyba', `Profil vede za podklad (vyložení ${fmt(pr.xmin, 1)} mm < 0) – zmenšete zpětná předsazení.`, 'profil.podklad');
      if (pr.podDnem) hl('chyba', `Profil klesá pod svůj začátek (y ${fmt(pr.ymin, 1)} mm) – výšky prvků musí být kladné.`, 'profil.podklad');
      if (pr.nadStropem) hl('chyba', `Profil vystupuje nad strop (y ${fmt(pr.ymax, 1)} > ${fmt(pr.U, 1)} mm) – u koutu poslední prvek končí nejvýš.`, 'profil.podklad');
      if (pr.protnuti) hl('chyba', `Profil protíná sám sebe (prvky ${pr.prvekPv[pr.protnuti[0] + 1] + 1} a ${pr.prvekPv[Math.min(pr.prvekPv.length - 1, pr.protnuti[1] + 1)] + 1}).`, 'profil.podklad');
      if (pr.kout && pr.xe < 2) hl('chyba', 'Koutová římsa musí končit na stropě s vyložením aspoň 2 mm – poslední prvek posuňte ven.', 'profil.podklad');
      if (!pr.kout && pr.A <= 0.5 && pr.B.length >= 3) hl('chyba', 'Průřez lišty nemá plochu.', 'profil.podklad');
      for (const m of pr.podriznuti.mista) {
        const i = m.prvek, body = i >= 0 && prv[i] && prv[i].typ === 'body';
        hl('chyba', (i >= 0 ? `Podříznutí: prvek ${i + 1} se vrací proti směru podkladu o ${fmt(m.hloubka, 2)} mm.` : `Podříznutí: horní plocha se vrací proti směru podkladu o ${fmt(m.hloubka, 2)} mm.`)
          + (pr.kout ? ' Šablonu by nešlo přiložit ani sejmout úhlopříčně od rohu a lištu tahat (tažitelnost).' : ' Šablonu by nešlo přiložit ani sejmout kolmo od podkladu a lištu tahat (tažitelnost).'),
          i >= 0 ? `profil.prvky.${i}.${body ? 'typ' : 'v'}` : 'profil.podklad', body ? { text: 'Narovnat body', zmeny: { [`profil.prvky.${i}.body`]: PR.narovnej(prv[i].body, pr.zacatky[i], pr.kout ? 'kout' : 'stena') } } : undefined);
      }
      if (!pr.podriznuti.mista.length && pr.B.length >= 3) hl('info', pr.kout ? 'Profil je tažitelný – bez podříznutí úhlopříčně od rohu.' : 'Profil je tažitelný – bez podříznutí kolmo od podkladu.', 'profil.podklad');
      if (o.rot && p.profil.podklad === 'kout') hl('info', 'U rotační šablony je podkladem strop – nastavení kout se nepoužije.', 'profil.podklad');
    }
    const lin = p.druh === 'linearni', rot = o.rot;
    if (lin || rot) {
      if (S.brit > S.tl - 0.4) hl('chyba', `Břit ${fmt(S.brit, 1)} mm je silnější než deska ${fmt(S.tl, 1)} mm.`, 'sablona.brit');
      if (!o.plech && S.vule < 0.1) hl('info', 'Vůle břitu 0 – lišta bude přesně podle profilu, jen když tisk drží rozměr (ověřte kalibrací).', 'sablona.vule');
      if (o.plech && S.odsazeni < 2) hl('varovani', `Nosná deska je jen ${fmt(S.odsazeni, 1)} mm za plechem – hmota se o ni bude otírat (obvykle 3–5 mm).`, 'sablona.odsazeni');
      const sir = o.X1, vys = o.Ye - (rot ? o.Ya : o.Y0 - o.ts), bx = Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY), by = Math.min(p.tisk.podlozkaX, p.tisk.podlozkaY);
      if (Math.max(sir, vys) > bx || Math.min(sir, vys) > by) hl('varovani', `Deska šablony ${fmt(sir, 0)} × ${fmt(vys, 0)} mm se nevejde na podložku – vyrobte ji z plechu / překližky podle šablony 1:1 (🛠 Výroba) nebo zmenšete okraje.`, ['sablona.okraj', 'tisk.podlozkaX']);
      if (S.jadro > 0 && S.jadro < 2) hl('info', `Jádrová šablona odsazená jen o ${fmt(S.jadro, 1)} mm – na dotahovací vrstvu se obvykle nechává 2–5 mm.`, 'sablona.jadro');
    }
    if (lin) {
      if (o.cepy.length < 2) hl('varovani', 'Na čepy desky do saní nezbylo místo – zvětšete okraj nebo posuňte lať.', ['sablona.okraj', 'sane.latSirka']);
      if (p.sane.vzpery && !o.vzpery.length) hl('info', 'Vzpěry vynechány – pod profilem je málo místa (zvětšete výšku pod profilem).', 'sablona.dole');
      if (p.sane.madlo && !o.madlo) hl('info', 'Madlo vynecháno – vedle profilu nad saněmi je málo místa (zvětšete okraj).', 'sablona.okraj');
      if (o.Ls > p.sane.delka + 0.5) hl('info', `Sáně prodlouženy na ${fmt(o.Ls, 0)} mm (vzpěry a madlo).`, 'sane.delka');
      if (Math.max(o.Ls, o.Xs) > Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY)) hl('varovani', `Sáně ${fmt(o.Ls, 0)} × ${fmt(o.Xs, 0)} mm se nevejdou na podložku – zkraťte je nebo je vyrobte z prkénka.`, 'sane.delka');
      if (!p.sane.vodit) hl('info', 'Sáně bez vodítka – šablonu je nutné přitlačovat ke stěně i k lati.', 'sane.vodit');
    }
    if (rot) {
      if (o.R0 < o.rc + 1.5) hl('info', `Čep Ø ${fmt(p.rotace.cep, 1)} prochází středem rozety – po stažení šablony otvor zatřete.`, 'rotace.polomer');
      const del = o.Ye - o.Ya;
      if (del > Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY) && o.R0 > 0) hl('varovani', `Rameno s deskou je dlouhé ${fmt(del, 0)} mm – pro velký poloměr vytiskněte jen desku a připevněte ji na dřevěnou lať s otvorem pro čep v ose.`, 'rotace.polomer');
    }
    if (p.druh === 'pokos') {
      if (o.gama > 170) hl('varovani', `Roh ${fmt(o.gama, 0)}° je skoro rovný – pokos ${fmt(o.uhelRezu, 1)}° od osy.`, 'pokos.roh');
      hl('info', `Řez pod ${fmt(o.uhelRezu, 1)}° od osy lišty (na pile ${fmt(90 - o.uhelRezu, 1)}° od kolmice); průřez v řezu je ${fmt(o.kPokos, 3)}× širší ve vyložení.`, 'pokos.roh');
      const box = rozmeryPokosnice(p, o);
      if (Math.max(box.L, box.B) > Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY)) hl('varovani', `Pokosnice ${fmt(box.L, 0)} × ${fmt(box.B, 0)} mm se nevejde na podložku – zkraťte ji.`, 'pokos.delka');
    }
    if (p.druh === 'kontrola' && !p.meric.pozitiv && !p.meric.negativ) hl('chyba', 'Zapněte aspoň jednu měrku (negativ nebo pozitiv).', 'meric.negativ');
    if (p.druh !== 'kalibrace' && pr.A > 0) {
      const v = o.vyp;
      if (v.tmax > 30) hl('info', `Hmota je místy ${fmt(v.tmax, 0)} mm silná – jádro vylehčete (pletivo, dráty, lehčená směs) a táhněte po vrstvách ≤ ${fmt(p.hmota.vrstva, 0)} mm (${v.vrstvy} vrstev).`, 'hmota.vrstva');
      if (v.hmotnostNaMetr > 8) hl('varovani', `Lišta váží ≈ ${fmt(v.hmotnostNaMetr, 1)} kg/m – kotvěte ji (hmoždinky, nerezový drát, rabicové pletivo), u stropu zvlášť pečlivě.`, 'hmota.hustota');
    }
    if (p.tisk.material === 'PLA' && p.druh !== 'kalibrace') hl('info', 'PLA ve vlhké a zásadité hmotě časem měkne a kroutí se – na opakované tažení PETG nebo ASA (typické – ověřit 12/2026).', 'tisk.material');
    return H;
  }

  /* ---------------- stavba (manifold-3d) ---------------- */
  function sit(kk, m0, jmeno, nazev, barva, zjednodusit = true) {
    const m = zjednodusit ? kk(m0.simplify(1e-4)) : m0;
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
    const casti = m.decompose(), teles = casti.filter(c => c.volume() > 1e-6).length;
    for (const c of casti) c.delete();
    const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
    const f32 = new Float32Array(3), mapa = new Map(), novy = new Int32Array(vp.length / np), poz0 = [];
    for (let i = 0, v = 0; i < vp.length; i += np, v++) {
      f32[0] = vp[i]; f32[1] = vp[i + 1]; f32[2] = vp[i + 2];
      const kl = f32[0] + ',' + f32[1] + ',' + f32[2];
      let j = mapa.get(kl);
      if (j === undefined) { j = poz0.length / 3; mapa.set(kl, j); poz0.push(f32[0], f32[1], f32[2]); }
      novy[v] = j;
    }
    const idx = [];
    for (let t = 0; t < tv.length; t += 3) {
      const a = novy[tv[t]], b = novy[tv[t + 1]], c = novy[tv[t + 2]];
      if (a !== b && b !== c && a !== c) idx.push(a, b, c);
    }
    let poz = new Float32Array(poz0), ix = new Uint32Array(idx);
    if (!KRAB.kontrolaSite(poz, ix).uzavrena) {
      poz = new Float32Array(vp.length / np * 3);
      for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
      ix = new Uint32Array(tv);
    }
    return { jmeno, nazev, poz, idx: ix, objem: m.volume(), barva, otocit: false, teles, ks: 1 };
  }
  /** Mnohoúhelníky z CrossSection: {vnejsi: [[x,y]…][], otvory: [[x,y]…][]} (otvory = vnitřní obrysy). */
  function polygony(cs) {
    const P = cs.toPolygons().map(q => q.map(b => [b[0], b[1]]));
    return { vnejsi: P.filter(q => PR.plocha(q) > 0), otvory: P.filter(q => PR.plocha(q) < 0) };
  }
  const segOffsetu = d => Math.max(16, Math.min(96, Math.ceil(TAU * Math.abs(d) / 0.6)));
  const obd = (x0, x1, y0, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const kruh = (cx, cy, r, n = 32) => Array.from({ length: n }, (_, i) => { const a = TAU * i / n, ro = r / Math.cos(Math.PI / n); return [cx + ro * Math.cos(a), cy + ro * Math.sin(a)]; });
  /** Aplikuje matici 3×4 na vrcholy. */
  function aplikuj(poz, S) {
    const P = new Float32Array(poz.length);
    for (let i = 0; i < P.length; i += 3) {
      const x = poz[i], y = poz[i + 1], z = poz[i + 2];
      for (let r = 0; r < 3; r++) P[i + r] = S[r][0] * x + S[r][1] * y + S[r][2] * z + S[r][3];
    }
    return P;
  }
  const nasobS = (A, B) => A.map(r => [0, 1, 2, 3].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j] + (j === 3 ? r[3] : 0)));
  const posunS = (dx, dy, dz) => [[1, 0, 0, dx], [0, 1, 0, dy], [0, 0, 1, dz]];

  /** Text popisku (jednotahové písmo pantografu: velká písmena bez diakritiky, číslice, čárka). */
  const textPopisku = (p, navic) => (PISMO.bezDiakritiky(p.nazev || 'SABLONA').toUpperCase().replace(/[^A-Z0-9 ,.\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 22) + (navic ? ' ' + navic : '')).trim();
  /** Místo na popisek: svislý pruh vpravo od profilu na zadní (horní) ploše desky → {x0, x1, y0, y1} nebo null. */
  function mistoPopisku(o, p) {
    const S = p.sablona, okraj = o.pr.xmax + S.vule + o.wb + 2.5, x1 = (o.rot ? o.X1 : o.X1) - 2.5;
    const y0 = (o.rot ? o.Ys : o.Y0 + (o.vzpery && o.vzpery.length ? o.Hg + 3 : 0)) + 3, y1 = o.Ye - 3;
    if (x1 - okraj < 4 || y1 - y0 < 25) return null;
    return { x0: okraj, x1, y0, y1 };
  }
  /** Popisek vyrytý 0,6 mm do horní plochy (tah 0,8 mm), text svisle zdola nahoru. → CrossSection nebo null. */
  function popisekCS(w, kk, text, m) {
    const h = Math.min(6, m.x1 - m.x0 - 1.6), T = PISMO.text(text, h);
    if (!T.cary.length || h < 2.5) return null;
    const k = Math.min(1, (m.y1 - m.y0) / Math.max(1, T.sirka)), tah = 0.8, polys = [];
    const xc = (m.x0 + m.x1) / 2 + h * k / 2;
    for (const c of T.cary) for (let i = 1; i < c.length; i++) {
      // znak (u, v) → deska: y = y0 + u·k, x = xc − v·k (text čitelný shora, pata u pravé hrany pruhu)
      const a = [xc - c[i - 1][1] * k, m.y0 + c[i - 1][0] * k], b = [xc - c[i][1] * k, m.y0 + c[i][0] * k];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * tah / 2, ny = dx / l * tah / 2, ex = dx / l * tah / 2, ey = dy / l * tah / 2;
      polys.push([[a[0] - ex + nx, a[1] - ey + ny], [a[0] - ex - nx, a[1] - ey - ny], [b[0] + ex - nx, b[1] + ey - ny], [b[0] + ex + nx, b[1] + ey + ny]]);
    }
    return kk(new w.CrossSection(polys, 'Positive'));
  }

  /** Hlavní stavba: tištěné díly v tiskové poloze + 2D obrysy pro šablony 1:1. */
  function postav(w, p, volby = {}) {
    const t0 = Date.now(), o = volby.o || odvozene(p);
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const cs = (polys, fill = 'Positive') => kk(new CS(polys, fill));
    const notch = (Mp, d) => { const z = cs([Mp], 'NonZero'); return d > 1e-6 ? kk(z.offset(d, 'Round', 2, segOffsetu(d))) : z; };
    const vysun = (c, z0, z1) => kk(kk(c.extrude(z1 - z0)).translate([0, 0, z0]));
    try {
      const dily = [], obrysy = [];
      const pr = o.pr, S = p.sablona, rot = o.rot;
      if (p.druh === 'linearni' || rot) {
        /* ----- deska šablony ----- */
        const tvar = [];
        if (rot) {
          tvar.push(obd(0, o.X1, o.Ys, o.Ye), obd(o.X1 - o.armW, o.X1, o.Ya, o.Ys + 0.01));
        } else {
          tvar.push(obd(0, o.X1, o.Y0, o.Ye));
          for (const a of o.cepy) tvar.push(obd(a - o.wt / 2, a + o.wt / 2, o.Y0 - o.ts, o.Y0 + 0.01));
        }
        const tvarCS = cs(tvar);
        const deska = d => kk(tvarCS.subtract(notch(pr.M, d)));
        const deskaSDirami = d => { let c = deska(d); if (o.plech && o.diry.length) c = kk(c.subtract(cs(o.diry.map(h => kruh(h.x, h.y, h.d / 2, 24))))); return c; };
        const postavDesku = (d, ukos) => {
          const zakl = deskaSDirami(d);
          let m = vysun(zakl, 0, ukos ? S.brit : S.tl);
          if (ukos) {
            // úkos břitu po schodech (krok ≈ tisková vrstva, nejvýš 14): každý vyšší plát o kus užší, přesah 0,02 kvůli sloučení
            const vyska = S.tl - S.brit, n = Math.max(2, Math.min(14, Math.ceil(vyska / Math.max(p.tisk.vrstva, vyska / 14)))), h = vyska / n;
            for (let k = 0; k < n; k++) {
              const z0 = S.brit + k * h, dd = d + (k + 0.5) * h / Math.tan(S.ukos * RAD);
              m = kk(m.add(vysun(deskaSDirami(dd), z0 - 0.02, z0 + h)));
            }
          }
          if (rot) m = kk(m.add(pouzdro(w, kk, o))).subtract(otvorCepu(w, kk, o, p));
          m = kk(m);
          const misto = S.popisek && mistoPopisku(o, p);
          const txt = misto && popisekCS(w, kk, textPopisku(p, `V${fmt(d - (o.plech ? S.odsazeni : 0), 2)}`), misto);
          if (txt) { m = kk(m.subtract(kk(kk(txt.extrude(0.8)).translate([0, 0, S.tl - 0.6])))); o.popisek = misto; }
          return m;
        };
        const Sdesky = rot ? [[0, 1, 0, o.R0], [0, 0, -1, o.Db / 2], [-1, 0, 0, 0]] : [[1, 0, 0, 0], [0, 0, -1, S.tl], [0, 1, 0, 0]];
        const deskaM = postavDesku(o.notchDeska, !o.plech);
        const dd = sit(kk, deskaM, 'sablona', o.plech ? `Nosná deska šablony ${fmt(o.X1, 0)} × ${fmt(o.Ye - o.Y0, 0)}` : `Šablona – deska s břitem ${fmt(o.X1, 0)} × ${fmt(o.Ye - o.Y0, 0)}`, BARVY.sablona);
        dd.S = Sdesky; dd.pohyb = true;
        dily.push(dd);
        if (S.jadro > 0) {
          const j = sit(kk, postavDesku(o.notchDeska + S.jadro, !o.plech), 'jadro', `Jádrová šablona (+${fmt(S.jadro, 1)} mm)`, BARVY.jadro);
          j.S = Sdesky; j.vSestave = false;
          dily.push(j);
        }
        // 2D obrysy pro šablonu 1:1: plechový břit (bez čepů) a nosná deska (odsazená)
        const tvar2 = cs(rot ? [obd(0, o.X1, o.Ys, o.Ye)] : [obd(0, o.X1, o.Y0, o.Ye)]);
        const pl = polygony(kk(tvar2.subtract(notch(pr.M, o.notch))));
        obrysy.push({ id: 'plech', nazev: 'Břit – plech', material: 'pozink / hliník 0,5–1,5 mm', tl: S.plech, ...pl, diry: o.diry, profil: true });
        const ns = polygony(kk((rot ? tvarCS : tvar2).subtract(notch(pr.M, S.vule + S.odsazeni))));
        obrysy.push({ id: 'deska', nazev: rot ? 'Nosná deska s ramenem' : 'Nosná deska (překližka)', material: 'překližka 10–15 mm', tl: 12, ...ns, diry: o.diry, cep: rot ? { x: o.X1 - o.armW / 2, y: -o.R0 } : null });
        o.obrysDesky = polygony(deska(o.notchDeska));
        if (o.plech) {   // plechový břit jen do sestavy (nakupuje / stříhá se)
          const b = kk(tvarCS.subtract(notch(pr.M, o.notch)));
          const bm = sit(kk, vysun(o.diry.length ? kk(b.subtract(cs(o.diry.map(h => kruh(h.x, h.y, h.d / 2, 24))))) : b, 0, S.plech), 'plech', 'Plechový břit', BARVY.plech);
          o.plechSit = Object.assign(bm, { S: rot ? [[0, 1, 0, o.R0], [0, 0, -1, o.Db / 2 + S.plech], [-1, 0, 0, 0]] : [[1, 0, 0, 0], [0, 0, -1, S.tl + S.plech], [0, 1, 0, 0]], pohyb: true });
        }
        if (rot) dily.push(cepRot(w, kk, o, p));
        else dily.push(...sane(w, kk, o, p));
      } else if (p.druh === 'pokos') {
        dily.push(pokosnice(w, kk, o, p));
        const Mk = pr.M.map(([x, y]) => [x * o.kPokos, y]);
        const m = meric(w, kk, p, o, Mk, 'merPokos', `Měrka pokosu ${fmt(o.uhelRezu, 1)}°`);
        dily.push(m.dil); obrysy.push(m.obrys);
        const poz = polygony(cs([Mk], 'NonZero'));
        obrysy.push({ id: 'rez', nazev: `Šablona řezu lišty (pokos ${fmt(o.uhelRezu, 1)}°)`, material: 'karton / plech – obkreslit na čelo lišty', tl: 0, ...poz, diry: [], profil: true });
      } else if (p.druh === 'kontrola') {
        if (p.meric.negativ) { const m = meric(w, kk, p, o, pr.M, 'negativ', 'Měrka – negativ'); dily.push(m.dil); obrysy.push(m.obrys); }
        if (p.meric.pozitiv) { const m = pozitiv(w, kk, p, o); dily.push(m.dil); obrysy.push(m.obrys); }
      } else {
        dily.push(...kalibrace(w, kk, p, o));
      }
      return { dily, obrysy, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Pouzdro čepu rotační šablony: tvar D (plochou stranou na podložce), osa podél x (svisle v sestavě). */
  function pouzdro(w, kk, o) {
    const { CrossSection: CS } = w, r = o.Db / 2, yc = -o.R0, b = [];
    b.push([yc - r, 0], [yc + r, 0]);
    for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; b.push([yc + r * Math.cos(a), r + r * Math.sin(a)]); }
    const m = kk(kk(new CS([b], 'NonZero')).extrude(o.armW));
    const x0 = o.X1 - o.armW;
    return kk(m.warp(v => { const a = v[0], bb = v[1], h = v[2]; v[0] = x0 + h; v[1] = a; v[2] = bb; }));
  }
  function otvorCepu(w, kk, o, p) {
    const { CrossSection: CS } = w;
    const b = G.obrysDiry(o.rc, 32, p.diry !== 'kruh').map(([u, z]) => [-o.R0 + u, o.Db / 2 + z]);
    const m = kk(kk(new CS([b], 'NonZero')).extrude(o.armW + 2));
    const x0 = o.X1 - o.armW - 1;
    return kk(m.warp(v => { const a = v[0], bb = v[1], h = v[2]; v[0] = x0 + h; v[1] = a; v[2] = bb; }));
  }
  /** Čep rotační šablony: stropní příruba se 3 dírami, kužel 45°, čep (tisk nastojato). */
  function cepRot(w, kk, o, p) {
    const { CrossSection: CS } = w, rp = p.rotace.cep / 2, Rf = o.Df / 2, hf = 3, kon = Math.min(Rf - rp - 4, 8);
    const prof = [[0, 0], [Rf, 0], [Rf, hf], [rp + kon, hf], [rp, hf + kon], [rp, o.delkaCepu], [0, o.delkaCepu]];
    let m = kk(kk(new CS([prof], 'Positive')).revolve(48));
    const dr = [];
    for (let i = 0; i < 3; i++) { const a = TAU * i / 3 + Math.PI / 6, r = (Rf + rp + kon) / 2 + 1; dr.push(kruh(r * Math.cos(a), r * Math.sin(a), 2.1, 20)); }
    m = kk(m.subtract(kk(kk(new CS(dr, 'Positive')).extrude(hf + 2)).translate([0, 0, -1])));
    const d = sit(kk, m, 'cep', `Čep Ø ${fmt(p.rotace.cep, 1)} se stropní přírubou`, BARVY.cep);
    d.S = [[1, 0, 0, 0], [0, -1, 0, 0], [0, 0, -1, 0]];
    return d;
  }

  /** Sáně (deska s drážkami a vodítkem), vzpěry a madlo. Sáně v tiskové poloze: horní plocha na podložce, vodítko nahoru. */
  function sane(w, kk, o, p) {
    const { CrossSection: CS } = w, sn = p.sane, S = p.sablona, v = sn.vule, out = [];
    const X = y => y - o.Yb0;                                   // svět Y → tiskové x'
    const drazky = [];
    for (const a of o.cepy) drazky.push(obd(X(-v - 0.2), X(S.tl + o.plechT + v), a - o.wt / 2 - v, a + o.wt / 2 + v));
    const gT = [-0.7 * o.Lg, -0.3 * o.Lg];
    for (const x of o.vzpery) drazky.push(obd(X(gT[0] - v), X(gT[1] + v), x - o.tg / 2 - v, x + o.tg / 2 + v));
    const md = o.madlo;
    if (md) for (const [y0, y1] of [[-md.yOff - md.bw, -md.yOff], [-md.yOff - md.Lh, -md.yOff - md.Lh + md.bw]]) drazky.push(obd(X(y0 - v), X(y1 + v), md.x - md.th / 2 - v, md.x + md.th / 2 + v));
    let c = kk(kk(new CS([obd(0, o.Ls, 0, o.Xs)], 'Positive')).subtract(kk(new CS(drazky, 'Positive'))));
    let m = kk(c.extrude(o.ts));
    if (o.lip) m = kk(m.add(kk(kk(kk(new CS([obd(0, o.Ls, o.lip[0], o.lip[1])], 'Positive')).extrude(o.lipH)).translate([0, 0, o.ts]))));
    const d = sit(kk, m, 'sane', o.lip ? `Sáně ${fmt(o.Ls, 0)} × ${fmt(o.Xs, 0)} s vodítkem na lať` : `Sáně ${fmt(o.Ls, 0)} × ${fmt(o.Xs, 0)}`, BARVY.sane);
    d.S = [[0, 1, 0, 0], [1, 0, 0, o.Yb0], [0, 0, -1, o.Y0]]; d.pohyb = true;
    o.obrysSani = polygony(c);
    out.push(d);
    if (o.vzpery.length) {
      const tri = [[0, 0], [o.Lg, 0], [0, o.Hg]], tab = obd(0.3 * o.Lg, 0.7 * o.Lg, -o.ts, 0.01);
      const vm = kk(kk(new CS([tri, tab], 'Positive')).extrude(o.tg));
      const g = sit(kk, vm, 'vzpera', `Vzpěra ${fmt(o.Lg, 0)} × ${fmt(o.Hg, 0)}`, BARVY.vzpera);
      g.ks = o.vzpery.length;
      g.S = o.vzpery.map(x => [[0, 0, -1, x + o.tg / 2], [-1, 0, 0, 0], [0, 1, 0, o.Y0]]);
      g.pohyb = true;
      out.push(g);
    }
    if (md) {
      const r = 10, b = [];
      b.push([0, 0], [md.Lh, 0]);
      for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; b.push([md.Lh - r + r * Math.cos(a), md.Hh - r + r * Math.sin(a)]); }
      for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + Math.PI / 2 * i / 8; b.push([r + r * Math.cos(a), md.Hh - r + r * Math.sin(a)]); }
      const tvar = [b, obd(0, md.bw, -o.ts, 0.01), obd(md.Lh - md.bw, md.Lh, -o.ts, 0.01)];
      const otvor = [];
      const ri = 8, xi0 = md.bw, xi1 = md.Lh - md.bw, yi1 = md.Hh - md.bw;
      otvor.push([xi0, -1], [xi1, -1]);
      for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; otvor.push([xi1 - ri + ri * Math.cos(a), yi1 - ri + ri * Math.sin(a)]); }
      for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + Math.PI / 2 * i / 8; otvor.push([xi0 + ri + ri * Math.cos(a), yi1 - ri + ri * Math.sin(a)]); }
      const mm = kk(kk(kk(new CS(tvar, 'Positive')).subtract(kk(new CS([otvor], 'Positive')))).extrude(md.th));
      const h = sit(kk, mm, 'madlo', `Madlo ${fmt(md.Lh, 0)} × ${fmt(md.Hh, 0)}`, BARVY.madlo);
      // tiskové x' = 0 je u desky: Y = −yOff − x'
      h.S = [[0, 0, -1, md.x + md.th / 2], [-1, 0, 0, -md.yOff], [0, 1, 0, o.Y0]];
      h.pohyb = true;
      out.push(h);
    }
    return out;
  }

  /** Měrka (negativ profilu Mp) – deska tl. meric.tl s otvorem na zavěšení. */
  function meric(w, kk, p, o, Mp, jmeno, nazev) {
    const { CrossSection: CS } = w, pr = o.pr, mr = p.meric;
    let xm = 0, ym = 0; for (const q of Mp) { xm = Math.max(xm, q[0]); ym = Math.max(ym, q[1]); }
    const X1 = xm + 15, Y0 = -12, Ye = pr.kout ? pr.U : pr.U + 12;
    const tvar = kk(new CS([obd(0, X1, Y0, Ye)], 'Positive'));
    const z = kk(new CS([Mp], 'NonZero'));
    let c = kk(tvar.subtract(mr.vule > 1e-6 ? kk(z.offset(mr.vule, 'Round', 2, segOffsetu(mr.vule))) : z));
    const otv = [X1 - 7, Y0 + 7];
    const vol = !PR.uvnitr(otv, Mp) && PR.vzdCary(otv, Mp, true) > mr.vule + 6;
    const obrys = { id: jmeno, nazev, material: 'plech / tvrdý karton / překližka 3–4 mm', tl: mr.tl, ...polygony(c), diry: vol ? [{ x: otv[0], y: otv[1], d: 5 }] : [], profil: true };
    if (vol) c = kk(c.subtract(kk(new CS([kruh(otv[0], otv[1], 2.5, 24)], 'Positive'))));
    const d = sit(kk, kk(c.extrude(mr.tl)), jmeno, `${nazev} ${fmt(X1, 0)} × ${fmt(Ye - Y0, 0)}`, BARVY.meric);
    d.S = [[1, 0, 0, 0], [0, 0, -1, mr.tl / 2], [0, 1, 0, 0]];
    return { dil: d, obrys };
  }
  /** Pozitiv profilu: průřez lišty + opěrný pás za podkladem (u koutu i nad stropem). */
  function pozitiv(w, kk, p, o) {
    const { CrossSection: CS } = w, pr = o.pr, mr = p.meric;
    const tvar = [pr.M, obd(-10, 0.01, 0, pr.U)];
    if (pr.kout) tvar.push(obd(-10, pr.xe, pr.U - 0.01, pr.U + 10));
    const c = kk(new CS(tvar, 'NonZero'));
    const d = sit(kk, kk(c.extrude(mr.tl)), 'pozitiv', `Měrka – pozitiv (průřez lišty)`, BARVY.pozitiv);
    const dx = (p.meric.negativ ? pr.xmax + 15 : 0) + 40;
    d.S = [[1, 0, 0, dx], [0, 0, -1, mr.tl / 2], [0, 1, 0, 0]];
    return { dil: d, obrys: { id: 'pozitiv', nazev: 'Měrka – pozitiv', material: 'plech / překližka', tl: mr.tl, ...polygony(c), diry: [], profil: true } };
  }

  /** Rozměry pokosnice: lišta leží v korytě jako na stavbě obráceně (kout: strop na dně, stěna u zadní stěny) / na zádech. */
  function rozmeryPokosnice(p, o) {
    const pr = o.pr, P = p.pokos, s = P.stena, fl = 5;
    const sirka = (pr.kout ? pr.xe : pr.U) + P.vule;           // vnitřní šířka koryta
    const vys = pr.kout ? pr.U : pr.xmax;                       // výška lišty v korytě
    const Hb = vys + 3, Hf = pr.kout ? Math.max(15, Math.min(vys + 3, 0.6 * vys)) : vys + 3;
    const th = o.uhelRezu * RAD;
    const Lmin = 2 * (sirka / 2 + s) / Math.tan(th) + 2 * (P.rez + 12);
    const L = Math.max(P.delka, Math.ceil(Lmin));
    return { s, fl, sirka, vys, Hb, Hf, L, B: sirka + 2 * s, th };
  }
  /** Pokosnice: dno, zadní a přední stěna, drážky pro pilu pod ±úhlem a 90°, 2 díry na přišroubování. */
  function pokosnice(w, kk, o, p) {
    const { CrossSection: CS } = w, r = rozmeryPokosnice(p, o), P = p.pokos;
    const xc = r.L / 2, yc = r.sirka / 2;
    let m = kk(kk(new CS([obd(0, r.L, -r.s, r.sirka + r.s)], 'Positive')).extrude(r.fl));
    m = kk(m.add(kk(kk(kk(new CS([obd(0, r.L, -r.s, 0.01)], 'Positive')).extrude(r.Hb)).translate([0, 0, r.fl - 0.01]))));
    m = kk(m.add(kk(kk(kk(new CS([obd(0, r.L, r.sirka - 0.01, r.sirka + r.s)], 'Positive')).extrude(r.Hf)).translate([0, 0, r.fl - 0.01]))));
    const drazky = [];
    const Ld = (r.sirka + 2 * r.s + 4) / Math.sin(r.th) + 4;
    for (const th of [r.th, Math.PI - r.th, Math.PI / 2]) {
      const c = Math.cos(th), sn = Math.sin(th), hw = P.rez / 2, hl = th === Math.PI / 2 ? (r.sirka + 2 * r.s + 4) / 2 + 2 : Ld / 2;
      drazky.push([[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(([a, b]) => [xc + a * c - b * sn, yc + a * sn + b * c]));
    }
    m = kk(m.subtract(kk(kk(kk(new CS(drazky, 'Positive')).extrude(Math.max(r.Hb, r.Hf) + 5)).translate([0, 0, r.fl - 1]))));
    const dr = [kruh(12, yc, 2.4, 24), kruh(r.L - 12, yc, 2.4, 24)];
    m = kk(m.subtract(kk(kk(kk(new CS(dr, 'Positive')).extrude(r.fl + 2)).translate([0, 0, -1]))));
    const d = sit(kk, m, 'pokosnice', `Pokosnice ${fmt(r.L, 0)} × ${fmt(r.B, 0)} × ${fmt(r.fl + Math.max(r.Hb, r.Hf), 0)}`, BARVY.pokosnice);
    d.S = [[1, 0, 0, -r.L / 2], [0, 1, 0, 0], [0, 0, 1, 0]];
    o.pokosnice = r;
    return d;
  }

  /** Kalibrace: hřebínek (5 zářezů vůle břitu, 5 drážek saní) a zkušební destička (půlkruh R 8 tl. šablony). */
  function kalibrace(w, kk, p, o) {
    const { CrossSection: CS } = w, S = p.sablona, k = p.kalibrace.krok, Rk = 8, rozt = 2 * Rk + 12, n = 5;
    const W = n * rozt + 8, H = 62, out = [];
    const vule = i => S.vule + (i - 2) * k, drazka = i => o.slotY + (i - 2) * k;
    const odebrat = [];
    for (let i = 0; i < n; i++) {
      const cx = 4 + rozt * (i + 0.5);
      const r = Rk + Math.max(0, vule(i)), b = [[cx - r, H + 2]];
      for (let j = 0; j <= 32; j++) { const a = Math.PI + Math.PI * j / 32; b.push([cx + r * Math.cos(a), H + r * Math.sin(a)]); }
      b.push([cx + r, H + 2]);
      odebrat.push(b);
      for (let j = 0; j <= i; j++) odebrat.push(kruh(cx - 2.4 * i / 2 + 2.4 * j, H - Rk - 6, 0.8, 12));   // značka: i+1 teček
      const sw = Math.max(0.5, drazka(i));
      odebrat.push(obd(cx - sw / 2, cx + sw / 2, 8, 26));
    }
    const c = kk(kk(new CS([obd(0, W, 0, H)], 'Positive')).subtract(kk(new CS(odebrat, 'Positive'))));
    const h = sit(kk, kk(c.extrude(S.tl)), 'hrebinek', `Hřebínek – vůle břitu ${fmt(vule(0), 2)}–${fmt(vule(4), 2)}, drážky ${fmt(drazka(0), 2)}–${fmt(drazka(4), 2)} mm`, BARVY.kalibrace);
    h.S = [[1, 0, 0, -W / 2], [0, 1, 0, 0], [0, 0, 1, 0]];
    out.push(h);
    const b = [];
    for (let j = 0; j <= 32; j++) { const a = Math.PI * j / 32; b.push([Rk * Math.cos(a), 30 + Rk * Math.sin(a)]); }
    const tvar = [b, obd(-Rk - 4, Rk + 4, 0, 30.01)];
    const z = sit(kk, kk(kk(new CS(tvar, 'NonZero')).extrude(S.tl)), 'destička', `Zkušební destička R ${Rk} tl. ${fmt(S.tl, 1)}`, BARVY.sablona);
    z.jmeno = 'desticka';
    z.S = [[1, 0, 0, W / 2 + 20], [0, 1, 0, 0], [0, 0, 1, 0]];
    out.push(z);
    o.kal = { vule: [0, 1, 2, 3, 4].map(vule), drazky: [0, 1, 2, 3, 4].map(drazka), Rk, rozt, W, H };
    return out;
  }

  /* ---------------- tisk a sestava ---------------- */
  function kusy(model, p) {
    const vse = [];
    for (const d of model.dily) for (let i = 0; i < (d.ks || 1); i++) vse.push(Object.assign({}, d, { nazev: d.nazev + (d.ks > 1 ? ` (${i + 1})` : '') }));
    return G.tiskoveRozlozeni(vse, 1, p.tisk.mezera, Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY));
  }
  const tiskovaPoloha = d => G.tiskoveRozlozeni([d], 1, 6, 1000)[0];
  const Sjako = (d, i) => (Array.isArray(d.S[0][0]) ? d.S[i] : d.S);

  /** Pomocné nehybné hranoly (stěna, strop, lať, lišta) – síť kvádru. */
  function kvadr(x0, x1, y0, y1, z0, z1, barva, extra) {
    const P = new Float32Array([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]);
    const I = new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
    return Object.assign({ poz: P, idx: I, barva }, extra);
  }
  /** Lišta (průřez M) vysunutá v ose Y o délku 1 (0…1) – v náhledu se natahuje podle polohy šablony. */
  function vysunProfil(M, barva, extra) {
    const n = M.length, P = [], I = [];
    for (const [x, z] of M) P.push(x, 0, z);
    for (const [x, z] of M) P.push(x, 1, z);
    const ccw = PR.plocha(M) > 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (ccw) I.push(i, n + j, j, i, n + i, n + j); else I.push(i, j, n + j, i, n + j, n + i);
    }
    // čela: ořezávání uší (mnohoúhelník může být nekonvexní)
    const tri = trojuhelniky(M);
    for (const [a, b, c] of tri) { if (ccw) { I.push(a, b, c, n + a, n + c, n + b); } else { I.push(a, c, b, n + a, n + b, n + c); } }
    return Object.assign({ poz: new Float32Array(P), idx: new Uint32Array(I), barva }, extra);
  }
  /** Triangulace jednoduchého mnohoúhelníku (ořezávání uší). */
  function trojuhelniky(P0) {
    const ccw = PR.plocha(P0) > 0, idx = P0.map((_, i) => i), out = [];
    const P = P0;
    const kriz = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
    const vTroj = (q, a, b, c) => {
      const d1 = (P[b][0] - P[a][0]) * (q[1] - P[a][1]) - (P[b][1] - P[a][1]) * (q[0] - P[a][0]);
      const d2 = (P[c][0] - P[b][0]) * (q[1] - P[b][1]) - (P[c][1] - P[b][1]) * (q[0] - P[b][0]);
      const d3 = (P[a][0] - P[c][0]) * (q[1] - P[c][1]) - (P[a][1] - P[c][1]) * (q[0] - P[c][0]);
      return ccw ? d1 > 1e-12 && d2 > 1e-12 && d3 > 1e-12 : d1 < -1e-12 && d2 < -1e-12 && d3 < -1e-12;
    };
    let ochrana = 0;
    while (idx.length > 3 && ochrana++ < 20000) {
      let nasel = false;
      for (let i = 0; i < idx.length; i++) {
        const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
        const k = kriz(a, b, c);
        if (ccw ? k <= 1e-12 : k >= -1e-12) continue;
        if (idx.some(j => j !== a && j !== b && j !== c && vTroj(P[j], a, b, c))) continue;
        out.push([a, b, c]); idx.splice(i, 1); nasel = true; break;
      }
      if (!nasel) { const a = idx[0]; for (let i = 1; i + 1 < idx.length; i++) out.push([a, idx[i], idx[i + 1]]); return out; }
    }
    if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
    return out;
  }

  /** Sestava: díly v poloze použití + pomocné (stěna, strop, lať, lišta). animace = {typ: 'posun' | 'rotace', L}. */
  function sestava(p, model, w) {
    const o = model.o, pr = o.pr, dily = [], navic = [];
    const doSveta = (d, S, extra) => Object.assign({}, d, { poz: aplikuj(d.poz, S) }, extra || {});
    for (const d of model.dily) {
      if (d.vSestave === false) continue;
      const n = d.ks || 1;
      for (let i = 0; i < n; i++) dily.push(doSveta(d, Sjako(d, i), { pohyb: !!d.pohyb }));
    }
    let animace = null;
    if (p.druh === 'linearni') {
      const L = Math.max(260, 2.2 * o.X1);
      if (o.plechSit) navic.push(doSveta(o.plechSit, o.plechSit.S, { barva: BARVY.plech, kov: true, pohyb: true }));
      const zDole = o.Y0 - o.ts - p.sane.latVyska - 25, zNahore = pr.kout ? pr.U : pr.U + 50;
      navic.push(kvadr(-12, 0, -40, L + 40, zDole, zNahore, BARVY.stena, { stena: true }));
      if (pr.kout) navic.push(kvadr(-12, o.X1 + 40, -40, L + 40, pr.U, pr.U + 12, BARVY.stena, { stena: true }));
      navic.push(kvadr(0, p.sane.latSirka, -40, L + 40, o.Y0 - o.ts - p.sane.latVyska, o.Y0 - o.ts, BARVY.lat, { lat: true }));
      if (pr.M.length >= 3) navic.push(vysunProfil(pr.M, BARVY.lista, { lista: true }));
      animace = { typ: 'posun', L, vychozi: 0.55 };
    } else if (p.druh === 'rotacni') {
      if (o.plechSit) navic.push(doSveta(o.plechSit, o.plechSit.S, { barva: BARVY.plech, kov: true, pohyb: true }));
      const Rmax = o.R0 + pr.U + 40;
      navic.push(kvadr(-Rmax, Rmax, -Rmax, Rmax, 0, 10, BARVY.stena, { stena: true }));
      if (w && pr.M.length >= 3) navic.push(...sektoryRozety(w, o));
      animace = { typ: 'rotace', vychozi: 0.7 };
    } else if (p.druh === 'pokos') {
      if (w && pr.M.length >= 3) { const l = listaVPokosnici(w, o, p); if (l) navic.push(l); }
      // měrku položit vedle koryta
      const m = model.dily.find(d => d.jmeno === 'merPokos');
      if (m) { const b = G.obal(m.poz), r = o.pokosnice; dily.pop(); dily.push(doSveta(m, posunS(-(b[3] - b[0]) / 2, r.sirka + r.s + 15, 0))); }
    } else if (p.druh === 'kontrola') {
      if (pr.M.length >= 3) {
        const l = vysunProfil(pr.M, BARVY.lista, { lista: true });
        const P = l.poz; for (let i = 1; i < P.length; i += 3) P[i] = P[i] * 120 - 60;
        navic.push(l);
        navic.push(kvadr(-12, 0, -70, 70, -20, pr.kout ? pr.U : pr.U + 25, BARVY.stena, { stena: true }));
        if (pr.kout) navic.push(kvadr(-12, pr.xmax + 25, -70, 70, pr.U, pr.U + 10, BARVY.stena, { stena: true }));
      }
    } else {
      return { dily: kusy(model, p), navic: [], animace: null };
    }
    return { dily, navic, animace };
  }
  /** Rozeta po výsečích 15° (animace odkrývá hotovou část za šablonou). */
  function sektoryRozety(w, o) {
    const { CrossSection: CS } = w, pr = o.pr, out = [], smaz = [];
    const kk = x => { smaz.push(x); return x; };
    try {
      const b = pr.M.map(([x, y]) => [Math.max(0, o.R0 + y), -x]);
      const c = kk(new CS([b], 'NonZero'));
      const seg = Math.max(48, Math.min(192, Math.ceil(TAU * (o.R0 + pr.U) / 4)));
      for (let k = 0; k < 24; k++) {
        const m = kk(kk(c.revolve(seg, 15)).rotate([0, 0, 15 * k]));
        const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, P = new Float32Array(vp.length / np * 3);
        for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { P[j] = vp[i]; P[j + 1] = vp[i + 1]; P[j + 2] = vp[i + 2]; }
        out.push({ poz: P, idx: new Uint32Array(mesh.triVerts), barva: BARVY.lista, lista: true, sektor: k });
      }
    } finally { for (const x of smaz) { try { x.delete(); } catch (e) { /* uvolněno */ } } }
    return out;
  }
  /** Kus lišty v pokosnici, uříznutý v drážce pod úhlem řezu. */
  function listaVPokosnici(w, o, p) {
    const { CrossSection: CS } = w, pr = o.pr, r = o.pokosnice;
    if (!r) return null;
    const smaz = [], kk = x => { smaz.push(x); return x; };
    try {
      const v2 = p.pokos.vule / 2;
      const b = pr.M.map(([x, y]) => (pr.kout ? [x + v2, r.fl + pr.U - y] : [y + v2, r.fl + x]));
      const c = kk(new CS([b], 'NonZero'));
      const Lm = r.L * 0.5 + r.sirka;
      let m = kk(c.extrude(Lm));
      m = kk(m.warp(v => { const a = v[0], bb = v[1], h = v[2]; v[0] = h - r.L / 2 - r.sirka * 0.6; v[1] = a; v[2] = bb; }));
      // řez rovinou drážky pod úhlem th procházející středem koryta
      const th = r.th, n = [Math.sin(th), -Math.cos(th), 0], C = [0, r.sirka / 2, 0];
      m = kk(m.trimByPlane([-n[0], -n[1], 0], -(n[0] * C[0] + n[1] * C[1])));
      const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, P = new Float32Array(vp.length / np * 3);
      for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { P[j] = vp[i]; P[j + 1] = vp[i + 1]; P[j + 2] = vp[i + 2]; }
      return { poz: P, idx: new Uint32Array(mesh.triVerts), barva: BARVY.lista, lista: true };
    } finally { for (const x of smaz) { try { x.delete(); } catch (e) { /* uvolněno */ } } }
  }

  /* ---------------- kontroly modelu ---------------- */
  function rozborDilu(p, model) { return model.dily.map(d => Object.assign({ d }, G.rozborTisku(tiskovaPoloha(d), p.tisk.uhel))); }
  function kontrolyModelu(p, model) {
    const H = [], X = Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY), Y = Math.min(p.tisk.podlozkaX, p.tisk.podlozkaY);
    for (const { d, previs, most } of rozborDilu(p, model)) {
      if (previs > 3) H.push({ uroven: 'varovani', pole: [], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(previs, 0)} mm² – potřebuje podpory.` });
      if (most > 2) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy ${fmt(most, 0)} mm² – tiskárna je přemostí.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa.` });
      const b = G.obal(tiskovaPoloha(d).poz), a = b[3] - b[0], c = b[4] - b[1];
      if (Math.max(a, c) > X + 0.01 || Math.min(a, c) > Y + 0.01) H.push({ uroven: 'varovani', pole: ['tisk.podlozkaX'], text: `${d.nazev} (${fmt(a, 0)} × ${fmt(c, 0)} mm) se na podložku nevejde.` });
    }
    return H;
  }

  /* ---------------- kusovník ---------------- */
  function kusovnik(p, model) {
    const r = [], mat = MATERIALY[p.tisk.material], o = model.o, v = o.vyp;
    for (const x of model.dily) {
      const b = G.obal(tiskovaPoloha(x).poz);
      r.push({ druh: 'tisk', nazev: x.nazev, ks: x.ks || 1, g: x.objem * mat.hustota / 1000, rozmer: `${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} × ${fmt(b[5] - b[2], 1)}` });
    }
    if (p.druh === 'linearni' || p.druh === 'rotacni') {
      if (o.plech) r.push({ druh: 'nakup', nazev: `Plech pozink / hliník ${fmt(p.sablona.plech, 1)} mm – břit`, ks: 1, rozmer: `${fmt(o.X1, 0)} × ${fmt(o.Ye - o.Y0, 0)}`, pozn: 'vystřihnout podle šablony 1:1, hranu zapilovat' });
      if (o.plech) r.push({ druh: 'nakup', nazev: 'Vrut 3 × 12 (plech na desku)', ks: o.diry.length });
      if (p.druh === 'linearni') {
        r.push({ druh: 'nakup', nazev: `Dřevěná lať ${fmt(p.sane.latSirka, 0)} × ${fmt(p.sane.latVyska, 0)} mm`, ks: 1, rozmer: `${fmt(Math.ceil(v.delka + 0.5), 0)} m`, pozn: 'rovná, přibít / přišroubovat pod lištu' });
        r.push({ druh: 'nakup', nazev: 'Lepidlo na PETG (kyanoakrylát) nebo vruty 2,5 × 10', ks: 1, pozn: 'deska, vzpěry a madlo do drážek saní' });
      } else r.push({ druh: 'nakup', nazev: `Hřebík / šroub Ø ${fmt(p.rotace.cep, 0)} (místo tištěného čepu)`, ks: 1, rozmer: `≥ ${fmt(o.delkaCepu + 20, 0)} mm`, pozn: 'do stropu v ose rozety' });
    }
    if (p.druh === 'pokos') r.push({ druh: 'nakup', nazev: `Pilka s jemným zubem (řez ≤ ${fmt(p.pokos.rez - 0.2, 1)} mm)`, ks: 1, pozn: 'ocaska / japonská pila' });
    if (p.druh !== 'kalibrace' && v.A > 0) r.push({ druh: 'hmota', nazev: `${HMOTY[p.hmota.druh].nazev} (suchá směs)`, ks: 1, rozmer: `≈ ${fmt(v.kg, v.kg < 10 ? 1 : 0)} kg`, pozn: `${fmt(v.objem, 2)} l hmoty + ${fmt(p.hmota.prorez, 0)} % ztráty` });
    return r;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const o = odvozene(p), pr = o.pr;
    let t = NAZVY.druh[p.druh];
    if (p.druh !== 'kalibrace') t += ` · profil ${fmt(pr.U, 0)} × ${fmt(pr.xmax, 0)} mm, ${p.profil.prvky.length} prvků`;
    if (p.druh === 'rotacni') t += ` · Ø ${fmt(o.vyp.prumer, 0)}`;
    return t;
  }
  const TYP = 'stukove_sablony';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Štukové šablony');

  const API = {
    AKTUALIZACE, MATERIALY, HMOTY, NAZVY, BARVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, PR,
    normalizuj, predvolba, odvozene, vypocty, kontroly, kontrolyModelu, rozborDilu, rozmeryPokosnice, volnaPoloha,
    postav, sit, polygony, kusy, tiskovaPoloha, sestava, aplikuj, nasobS, posunS, trojuhelniky, vysunProfil, Sjako,
    kusovnik, popis, ulozProjekt, nactiProjekt,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal,
  };
  if (uzel) module.exports = API; else window.STUK = API;
})();
