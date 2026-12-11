/* Vymačkávač tuby – jádro bez DOM (běží i v node): databáze tub, schéma projektu, předvolby, odvozené rozměry,
   kontroly s opravami, fyzika a úspora, kalibrační řady, kusovník. Stavba dílů přes manifold je ve stavba.js (VYTU.postav).
   Druhy: spona (posuvná spona se štěrbinou, tisk naplocho), klic (navíjecí klíč, tisk nastojato), drzak (klíč se šestihrannými
   čepy + jezdec s rameny a otevřenými lůžky – oba nastojato), lis (válečkový lis: rám U nastojato, válečky nastojato, osy naležato).
   Rozměry tub jsou typické (12/2026) – ověřit měřením. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt, kopie = G.kopie;
  const S3 = Math.sqrt(3);
  const AKTUALIZACE = '12/2026';

  /* ---------------- databáze tub (typické – ověřit měřením) ----------------
     D = průměr tuby, W = šířka naplocho (≈ π·D/2), Wz = šířka zálisu, t = tloušťka naplocho (2 stěny), tz = tloušťka zálisu,
     L = délka těla (od zálisu k rameni), ml = objem, mat = materiál stěny */
  const TUBY = [
    { id: 'pasta50', sk: 'Zubní pasta', nazev: 'Dětská zubní pasta 50 ml', D: 28, W: 44, Wz: 45, t: 0.6, tz: 0.9, L: 118, ml: 50, mat: 'laminat' },
    { id: 'pasta75', sk: 'Zubní pasta', nazev: 'Zubní pasta 75 ml', D: 33, W: 52, Wz: 53, t: 0.6, tz: 0.9, L: 140, ml: 75, mat: 'laminat' },
    { id: 'pasta100', sk: 'Zubní pasta', nazev: 'Zubní pasta 100 ml', D: 35, W: 55, Wz: 56, t: 0.6, tz: 0.9, L: 160, ml: 100, mat: 'laminat' },
    { id: 'pasta125', sk: 'Zubní pasta', nazev: 'Zubní pasta 125 ml', D: 38, W: 60, Wz: 61, t: 0.65, tz: 1.0, L: 172, ml: 125, mat: 'laminat' },
    { id: 'krem30', sk: 'Krémy a kosmetika', nazev: 'Krém na ruce 30 ml', D: 22, W: 35, Wz: 36, t: 0.7, tz: 1.0, L: 92, ml: 30, mat: 'plast' },
    { id: 'krem75', sk: 'Krémy a kosmetika', nazev: 'Krém na ruce 75 ml', D: 30, W: 47, Wz: 48, t: 0.7, tz: 1.0, L: 130, ml: 75, mat: 'plast' },
    { id: 'kosm150', sk: 'Krémy a kosmetika', nazev: 'Široká kosmetická tuba 150 ml', D: 40, W: 63, Wz: 64, t: 0.8, tz: 1.2, L: 150, ml: 150, mat: 'plast' },
    { id: 'kosm200', sk: 'Krémy a kosmetika', nazev: 'Široká kosmetická tuba 200 ml', D: 45, W: 70, Wz: 71, t: 0.8, tz: 1.2, L: 165, ml: 200, mat: 'plast' },
    { id: 'mast30', sk: 'Kovové tuby', nazev: 'Mast nebo gel, kovová 30 g', D: 22, W: 35, Wz: 35, t: 0.25, tz: 1.0, L: 95, ml: 30, mat: 'hlinik' },
    { id: 'barva20', sk: 'Kovové tuby', nazev: 'Olejová/akrylová barva 20 ml, kovová', D: 19, W: 30, Wz: 30, t: 0.25, tz: 1.0, L: 72, ml: 20, mat: 'hlinik' },
    { id: 'barva60', sk: 'Kovové tuby', nazev: 'Olejová/akrylová barva 60 ml, kovová', D: 28, W: 44, Wz: 44, t: 0.3, tz: 1.2, L: 112, ml: 60, mat: 'hlinik' },
    { id: 'lepidlo', sk: 'Kovové tuby', nazev: 'Lepidlo nebo silikon, malá kovová', D: 16, W: 25, Wz: 25, t: 0.25, tz: 1.0, L: 62, ml: 12, mat: 'hlinik' },
  ];
  /** Materiál stěny tuby: doporučená vůle štěrbiny (přidá se k tloušťce naplocho), vůle lisu a pružení zpět. */
  const MATERIALY_TUBY = {
    laminat: { nazev: 'laminát (zubní pasty)', vule: 0.6, vuleLis: 0.15, pruzeni: 'mírně se vrací – spona drží rovně' },
    plast: { nazev: 'plast PE (krémy)', vule: 0.6, vuleLis: 0.15, pruzeni: 'vrací se do kulata – jezdec nechte na tubě' },
    hlinik: { nazev: 'hliník (barvy, masti)', vule: 0.5, vuleLis: 0.1, pruzeni: 'nevrací se – zmáčknuté zůstane ploché' },
  };
  const MATERIALY = {
    petg: { nazev: 'PETG', hustota: 1.27 },
    pla: { nazev: 'PLA', hustota: 1.24 },
    abs: { nazev: 'ABS / ASA', hustota: 1.05 },
  };
  /** Barvy dílů v náhledu a 3MF – žádná žlutá, oranžová ani červená (ty patří legendě převisů). */
  const BARVY = {
    modra: { nazev: 'modrá', hex: '#4F86D9' },
    zelena: { nazev: 'zelená', hex: '#2EAD5B' },
    fialova: { nazev: 'fialová', hex: '#9C6ADE' },
    tyrkys: { nazev: 'tyrkysová', hex: '#22A6B3' },
    seda: { nazev: 'šedá', hex: '#8A929C' },
    bila: { nazev: 'bílá', hex: '#E3E6EA' },
    cerna: { nazev: 'černá', hex: '#3B4048' },
  };
  /** Šrouby os lisu: průměr dříku, díra s vůlí, matice (výška). */
  const SROUBY = { m3: { d: 3, matice: 2.4, nazev: 'M3' }, m4: { d: 4, matice: 3.2, nazev: 'M4' } };
  const DELKY_SROUBU = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100, 110, 120];

  const NAZVY = {
    druh: { spona: 'Posuvná spona', klic: 'Navíjecí klíč', drzak: 'Klíč s držákem', lis: 'Válečkový lis' },
    tvar: { obdelnik: 'obdélník', oval: 'ovál', kost: 'kost s úchopy' },
    vstup: { zavrena: 'zavřená štěrbina', otevrena: 'otevřená z boku' },
    doplnek: { zadny: 'bez doplňku', ucho: 'ucho na pověšení', hacek: 'háček za okraj' },
    rukojet: { kridelko: 'křidélko', kolecko: 'kolečko', klika: 'klika' },
    prurez: { kruh: 'kruh', sestihran: 'šestiúhelník' },
    osa: { tistena: 'tištěná šestihranná', m3: 'šroub M3 s maticí', m4: 'šroub M4 s maticí', hrebik: 'hřebík / drát' },
    povrch: { hladky: 'hladký', vroubky: 'vroubkovaný' },
    styl: { vyrazeny: 'vyražený', vystouply: 'vystouplý' },
    hrany: { zadne: 'ostré', srazeni: 'sražené', zaobleni: 'zaoblené' },
    spodni: { stejna: 'stejná jako horní', vlastni: 'vlastní sražení', zadna: 'ostrá' },
  };

  /* ---------------- schéma projektu ---------------- */
  const VYCHOZI = {
    verze: 1, nazev: 'Vymačkávač tuby', druh: 'spona', diry: 'kapka',
    tuba: { model: 'pasta75', sirka: 52, sirkaZalisu: 53, tloustka: 0.6, tloustkaZalisu: 0.9, delka: 140, prumer: 33, objem: 75, material: 'laminat' },
    sterbina: { vule: 0.6, vuleBok: 1.5, nabeh: 1, vchod: 2 },
    spona: { tvar: 'obdelnik', vstup: 'zavrena', tl: 7, celist: 7, okraj: 5, zaobleni: 3, doplnek: 'zadny', uchoD: 6, hacekMezera: 4 },
    klic: { rukojet: 'kridelko', prurez: 'kruh', d: 12, rukojetD: 50, rukojetTl: 5, spod: 4 },
    drzak: { rameno: 28, ramenoTl: 4, ramenoSir: 16, deska: 6, celist: 7, sestihran: 8, vule: 0.15, presah: 0.4 },
    lis: { valecD: 18, vule: 0.15, povrch: 'vroubky', osa: 'tistena', hrebikD: 3, osaS: 6, vuleOsy: 0.3, vuleValce: 0.15, vuleNaboj: 0, klika: true, klikaR: 25, stena: 5, zakladna: 4 },
    text: { pouzit: false, obsah: '', vyska: 5, hloubka: 0.6, styl: 'vyrazeny' },
    hrany: { druh: 'zaobleni', r: 1, spodni: 'stejna', dole: 0.4 },
    vzhled: { barva: 'modra' },
    tisk: { material: 'petg', vypln: 25, steny: 3, uhel: 45, kusu: 1, krokKalibrace: 0.1 },
    usetri: { cena: 60, rocne: 12, sila: 15, rucne: 1.5 },
  };
  const MEZE = {
    'tuba.sirka': [10, 120], 'tuba.sirkaZalisu': [10, 125], 'tuba.tloustka': [0.1, 3], 'tuba.tloustkaZalisu': [0.1, 4],
    'tuba.delka': [30, 300], 'tuba.prumer': [8, 80], 'tuba.objem': [1, 500],
    'sterbina.vule': [0, 3], 'sterbina.vuleBok': [0, 6], 'sterbina.nabeh': [0, 3], 'sterbina.vchod': [0, 5],
    'spona.tl': [3, 20], 'spona.celist': [2.5, 25], 'spona.okraj': [2.5, 25], 'spona.zaobleni': [0, 15], 'spona.uchoD': [2, 15], 'spona.hacekMezera': [1, 15],
    'klic.d': [6, 30], 'klic.rukojetD': [16, 90], 'klic.rukojetTl': [2.5, 12], 'klic.spod': [2, 15],
    'drzak.rameno': [15, 120], 'drzak.ramenoTl': [2, 10], 'drzak.ramenoSir': [8, 40], 'drzak.deska': [3, 15], 'drzak.celist': [3, 25],
    'drzak.sestihran': [5, 16], 'drzak.vule': [0, 0.6], 'drzak.presah': [0, 1.5],
    'lis.valecD': [8, 40], 'lis.vule': [-0.3, 2], 'lis.hrebikD': [1.5, 6], 'lis.osaS': [4, 12], 'lis.vuleOsy': [0, 1], 'lis.vuleValce': [0, 0.6],
    'lis.vuleNaboj': [-0.3, 0.4], 'lis.klikaR': [12, 60], 'lis.stena': [3, 12], 'lis.zakladna': [2.5, 12],
    'text.vyska': [2.5, 15], 'text.hloubka': [0.2, 2], 'hrany.r': [0.2, 4], 'hrany.dole': [0, 1.5],
    'tisk.vypln': [5, 100], 'tisk.steny': [1, 8, true], 'tisk.uhel': [30, 70], 'tisk.kusu': [1, 12, true], 'tisk.krokKalibrace': [0.05, 0.4],
    'usetri.cena': [0, 2000], 'usetri.rocne': [0, 200], 'usetri.sila': [1, 200], 'usetri.rucne': [0.2, 5],
  };
  const VYCTY = {
    druh: ['spona', 'klic', 'drzak', 'lis'], diry: ['kapka', 'kruh'],
    'tuba.material': Object.keys(MATERIALY_TUBY),
    'spona.tvar': ['obdelnik', 'oval', 'kost'], 'spona.vstup': ['zavrena', 'otevrena'], 'spona.doplnek': ['zadny', 'ucho', 'hacek'],
    'klic.rukojet': ['kridelko', 'kolecko', 'klika'], 'klic.prurez': ['kruh', 'sestihran'],
    'lis.povrch': ['hladky', 'vroubky'], 'lis.osa': ['tistena', 'm3', 'm4', 'hrebik'],
    'text.styl': ['vyrazeny', 'vystouply'], 'hrany.druh': ['zadne', 'srazeni', 'zaobleni'], 'hrany.spodni': ['stejna', 'vlastni', 'zadna'], 'vzhled.barva': Object.keys(BARVY), 'tisk.material': Object.keys(MATERIALY),
  };
  const normalizuj = q => G.normalizuj(q, { VYCHOZI, MEZE, VYCTY });

  /** Tuba z databáze do projektu (vůle štěrbiny a lisu podle materiálu). */
  function tubaZDb(id) {
    const t = TUBY.find(x => x.id === id);
    if (!t) return null;
    return { model: t.id, sirka: t.W, sirkaZalisu: t.Wz, tloustka: t.t, tloustkaZalisu: t.tz, delka: t.L, prumer: t.D, objem: t.ml, material: t.mat };
  }

  /* ---------------- předvolby ---------------- */
  const PREDVOLBY = [
    { id: 'pasta75', skupina: 'Posuvná spona', nazev: 'Zubní pasta 75 ml – spona', popis: 'zavřená štěrbina, obdélník', p: { druh: 'spona', tuba: 'pasta75', spona: { tvar: 'obdelnik', vstup: 'zavrena', doplnek: 'zadny' } } },
    { id: 'detska50', skupina: 'Posuvná spona', nazev: 'Dětská pasta 50 ml – spona s uchem', popis: 'kost s úchopy, ucho, jméno', p: { druh: 'spona', tuba: 'pasta50', spona: { tvar: 'kost', vstup: 'zavrena', doplnek: 'ucho', celist: 8 }, text: { pouzit: true, obsah: 'EMA', vyska: 4.5, styl: 'vystouply' }, vzhled: { barva: 'fialova' } } },
    { id: 'barvy', skupina: 'Posuvná spona', nazev: 'Olejové barvy 20 ml – sada spon', popis: 'otevřená štěrbina, 6 kusů', p: { druh: 'spona', tuba: 'barva20', spona: { tvar: 'oval', vstup: 'otevrena', doplnek: 'zadny', tl: 5, celist: 6, okraj: 4 }, tisk: { kusu: 6 }, vzhled: { barva: 'seda' } } },
    { id: 'pasta100', skupina: 'Navíjecí klíč', nazev: 'Zubní pasta 100 ml – klíč', popis: 'křidélko, kruhová tyč', p: { druh: 'klic', tuba: 'pasta100', klic: { rukojet: 'kridelko', prurez: 'kruh', d: 12 } } },
    { id: 'mast', skupina: 'Navíjecí klíč', nazev: 'Kovová mast 30 g – klíč', popis: 'kolečko, šestiúhelník', p: { druh: 'klic', tuba: 'mast30', klic: { rukojet: 'kolecko', prurez: 'sestihran', d: 10, rukojetD: 30 } } },
    { id: 'lepidlo', skupina: 'Navíjecí klíč', nazev: 'Malá tuba lepidla – klíč s klikou', popis: 'klika, kruhová tyč', p: { druh: 'klic', tuba: 'lepidlo', klic: { rukojet: 'klika', prurez: 'kruh', d: 9, rukojetD: 36 } } },
    { id: 'pasta125', skupina: 'Klíč s držákem', nazev: 'Zubní pasta 125 ml – klíč s držákem', popis: 'role se neodvine', p: { druh: 'drzak', tuba: 'pasta125', klic: { rukojet: 'kridelko', prurez: 'kruh', d: 12 } } },
    { id: 'krem75', skupina: 'Válečkový lis', nazev: 'Krém na ruce 75 ml – lis', popis: 'hladké válečky, osy M3', p: { druh: 'lis', tuba: 'krem75', lis: { povrch: 'hladky', osa: 'm3', klika: false } } },
    { id: 'kosm200', skupina: 'Válečkový lis', nazev: 'Široká kosmetická tuba 200 ml – lis s klikou', popis: 'vroubkované válečky, tištěné osy', p: { druh: 'lis', tuba: 'kosm200', lis: { povrch: 'vroubky', osa: 'tistena', klika: true, valecD: 20 } } },
  ];
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    const q = kopie(VYCHOZI);
    const pp = kopie(v.p);
    if (pp.tuba) { q.tuba = tubaZDb(pp.tuba); const m = MATERIALY_TUBY[q.tuba.material]; q.sterbina.vule = m.vule; q.lis.vule = m.vuleLis; delete pp.tuba; }
    G.slij(q, pp);
    q.nazev = v.nazev;
    return normalizuj(q).p;
  }

  /* ---------------- odvozené rozměry ---------------- */
  /** Rozměry všech druhů (bez manifoldu). Délky v mm. */
  function odvozene(p) {
    const tb = p.tuba, st = p.sterbina;
    const W = Math.max(tb.sirka, tb.sirkaZalisu);
    const Ls = W + 2 * st.vuleBok;                         // délka štěrbiny
    const g = tb.tloustka + st.vule;                       // mezera štěrbiny spony a držáku
    const gk = Math.max(tb.tloustka, tb.tloustkaZalisu) + st.vule;   // štěrbina klíče – projde i zális
    const o = { W, Ls, g, gk, t: tb.tloustka, tz: tb.tloustkaZalisu };
    // spona
    const sp = p.spona;
    o.sp = { bx: g / 2 + sp.celist, by: Ls / 2 + sp.okraj, H: sp.tl, land: sp.tl - st.nabeh - st.vchod };
    // klíč (samostatný i do držáku)
    const k = p.klic;
    const prong = (k.d - gk) / 2;
    o.kl = { d: k.d, prong, tl: k.rukojetTl, Lrod: k.spod + Ls + 1, rw: k.rukojetD / 2 };
    o.kl.zTop = k.rukojetTl + o.kl.Lrod;
    // držák: lůžka s vrcholy vlevo/vpravo (horní šikminy 30° od svislice), vstup shora užší o přesah
    const dr = p.drzak, s = dr.sestihran, vk = 0.4;
    // kužel 45° z čepu na opsanou kružnici tyče (mnohoúhelník o 16 stranách + rezerva)
    const hc = Math.max(0, (k.prurez === 'sestihran' ? k.d / S3 : k.d / 2) / Math.cos(Math.PI / 16) + 0.05 - s / 2);
    const rA = k.d / 2 * Math.cos(Math.PI / 16) - 0.05, rB = s / S3 / Math.cos(Math.PI / 16) + 0.1, hT = Math.max(0.3, Math.abs(rB - rA));
    const Lr = Ls + hc + hT + 2 * vk + 5;                     // tyč mezi vnitřními líci ramen (rovná část = okénko + 2 × 2,5 mm)
    o.dr = {
      s, Rp: s / S3, Rb: (s + 2 * dr.vule) / S3, e: 2 * s / S3 - dr.presah, ta: dr.ramenoTl, wa: dr.ramenoSir, hd: dr.deska,
      zA: dr.deska + dr.rameno, hc, hT, rA, rB, vk, Lr, bx: Math.max(g / 2 + dr.celist, dr.ramenoSir / 2), by: Lr / 2 + dr.ramenoTl,
    };
    o.dr.zArmTop = o.dr.zA + (s / 2 + dr.vule) + 3;
    o.dr.kTop = k.rukojetTl + 2 * vk + 2 * dr.ramenoTl + Lr + 1.5;   // délka klíče s čepy
    o.dr.zc0 = k.rukojetTl + 2 * vk + dr.ramenoTl;                   // konec čepu 1 (začátek kužele)
    o.dr.zTopCone = k.rukojetTl + dr.ramenoTl + Lr;                   // začátek čepu 2
    o.dr.zw = (o.dr.zc0 + hc + o.dr.zTopCone - hT) / 2;               // střed okénka
    // lis
    const ls = p.lis, gl = tb.tloustka + ls.vule;
    let rh, ra, bor, dOsy;
    if (ls.osa === 'tistena') { ra = ls.osaS / S3; rh = ra + ls.vuleOsy; bor = { hex: true, s: ls.osaS + 2 * ls.vuleValce }; dOsy = ls.osaS; }
    else {
      const d = ls.osa === 'hrebik' ? ls.hrebikD : SROUBY[ls.osa].d;
      ra = d / 2; rh = d / 2 + (ls.osa === 'hrebik' ? 0.2 : 0.2 + 0.05 * d / 4); bor = { hex: false, r: d / 2 + 0.25 }; dOsy = d;
    }
    const Lv = Ls, va = 0.5, yIn = Lv / 2 + va, yOut = yIn + ls.stena;
    const z0 = ls.zakladna, z1 = z0 + 1.5 + ls.valecD / 2, z2 = z1 + ls.valecD + gl;
    const wx = Math.max(2 * rh + 8, ls.valecD * 0.8, 16);
    const zt = z2 + rh + 4;
    const klika = ls.klika && ls.osa === 'tistena';
    o.ls = {
      gl, rh, ra, bor, dOsy, Lv, va, yIn, yOut, z0, z1, z2, wx, zt, klika,
      La: 2 * yOut + 2 * 5, dPoj: 2 * rh + 6, tPoj: 4,
      stenaValce: ls.osa === 'tistena' ? ls.valecD / 2 - (ls.osaS / 2 + ls.vuleValce) / Math.cos(Math.PI / 6) : ls.valecD / 2 - bor.r,
    };
    if (ls.osa !== 'tistena') {
      const sr = SROUBY[ls.osa];
      const potreba = 2 * yOut + (sr ? sr.matice + 1.5 : 4) + 1;
      o.ls.delkaOsy = potreba;
      o.ls.sroubL = sr ? (DELKY_SROUBU.find(x => x >= potreba) || Math.ceil(potreba / 10) * 10) : Math.ceil(potreba + 4);
    }
    // role navinuté tuby (klíč a držák): poloměr podle navinuté délky
    const tEff = tb.tloustka + Math.max(0.15, p.druh === 'drzak' ? g - tb.tloustka : 0.2);
    o.role = { r0: k.d / 2, rMax: Math.sqrt((k.d / 2) ** 2 + tb.delka * tEff / Math.PI) };
    o.role.otacek = tb.delka / (Math.PI * (o.role.r0 + o.role.rMax));
    return o;
  }

  /* ---------------- kontroly ---------------- */
  /** Nálezy zadání {uroven, text, pole, oprava}; geometrie sítě se kontroluje po stavbě (stavba.js). */
  function kontroly(p) {
    const H = [], o = odvozene(p), f = (x, d = 2) => fmt(x, d), dr = p.druh, tb = p.tuba;
    const add = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole || [], oprava });
    if (tb.sirkaZalisu + 0.01 < tb.sirka - 3) add('info', `Zális (${f(tb.sirkaZalisu, 1)} mm) je užší než tuba naplocho – štěrbina se řídí šířkou tuby.`, ['tuba.sirkaZalisu']);
    const odhadW = Math.PI * tb.prumer / 2;
    if (Math.abs(odhadW - tb.sirka) > Math.max(4, 0.15 * tb.sirka)) add('info', `Tuba Ø ${f(tb.prumer, 0)} mm má naplocho asi ${f(odhadW, 0)} mm (π·Ø/2), zadáno ${f(tb.sirka, 1)} mm – změřte zmáčknutou tubu.`, ['tuba.sirka']);
    if (dr === 'spona' || dr === 'drzak') {
      const g = o.g;
      if (g < 0.5) add('varovani', `Mezera štěrbiny ${f(g)} mm je na hraně tisku – užší štěrbina se při tisku zalije. Ověřte kalibrační lištou.`, ['sterbina.vule'], { text: 'mezera 0,6 mm', pole: 'sterbina.vule', hodnota: Math.round((0.6 - tb.tloustka) * 100) / 100 });
      if (p.sterbina.vule < 0.15) add('varovani', `Vůle štěrbiny ${f(p.sterbina.vule)} mm – tuba půjde ztuha nebo vůbec. Doporučeno ${f(MATERIALY_TUBY[tb.material].vule, 1)} mm pro ${MATERIALY_TUBY[tb.material].nazev}.`, ['sterbina.vule'], { text: `vůle ${f(MATERIALY_TUBY[tb.material].vule, 1)} mm`, pole: 'sterbina.vule', hodnota: MATERIALY_TUBY[tb.material].vule });
      if (p.sterbina.vule > 1.3) add('info', `Vůle ${f(p.sterbina.vule, 1)} mm nechá v tubě vrstvu pasty – vyzkoušejte užší štěrbinu na kalibrační liště.`, ['sterbina.vule']);
      const zavrena = dr === 'drzak' || p.spona.vstup === 'zavrena';
      if (zavrena && tb.tloustkaZalisu > g + 0.02) {
        const vul = Math.round((tb.tloustkaZalisu - tb.tloustka + 0.1) * 100) / 100;
        const op = dr === 'spona' ? { text: 'otevřená štěrbina', pole: 'spona.vstup', hodnota: 'otevrena' } : { text: `vůle ${f(vul)} mm`, pole: 'sterbina.vule', hodnota: vul };
        if (dr === 'spona') add('chyba', `Zális tuby (${f(tb.tloustkaZalisu)} mm) neprojde štěrbinou ${f(g)} mm – zvolte otevřenou štěrbinu z boku, nebo zvětšete vůli.`, ['spona.vstup', 'sterbina.vule'], op);
        else add('chyba', `Zális tuby (${f(tb.tloustkaZalisu)} mm) neprojde štěrbinou držáku ${f(g)} mm – zvětšete vůli štěrbiny (tuba vymáčkne o něco méně).`, ['sterbina.vule'], op);
      }
      const H0 = dr === 'spona' ? p.spona.tl : p.drzak.deska;
      if (H0 - p.sterbina.nabeh - p.sterbina.vchod < 1.5) add('chyba', `Rovná část štěrbiny je jen ${f(H0 - p.sterbina.nabeh - p.sterbina.vchod, 1)} mm – zmenšete náběh a vchod, nebo zesilte desku.`, [dr === 'spona' ? 'spona.tl' : 'drzak.deska', 'sterbina.vchod'], { text: 'vchod 1 mm, náběh 0,5 mm', zmeny: { 'sterbina.vchod': 1, 'sterbina.nabeh': 0.5 } });
    }
    if (dr === 'spona') {
      const sp = p.spona;
      if (sp.celist < 4) add('varovani', `Čelist ${f(sp.celist, 1)} mm je tenká – spona se bude rozevírat.`, ['spona.celist'], { text: 'čelist 6 mm', pole: 'spona.celist', hodnota: 6 });
      if (sp.vstup === 'otevrena' && sp.celist < 6) add('varovani', `Otevřená štěrbina potřebuje čelisti aspoň 6 mm, jinak se rozevře (${f(sp.celist, 1)} mm).`, ['spona.celist'], { text: 'čelist 6 mm', pole: 'spona.celist', hodnota: 6 });
      if (sp.vstup === 'otevrena' && sp.doplnek === 'hacek') add('info', 'Háček je na zavřeném konci, otevřený konec zůstává volný.', ['spona.doplnek']);
      if (sp.tl < 4) add('varovani', `Deska ${f(sp.tl, 1)} mm – štěrbina bude krátká a tubu jen pomačká.`, ['spona.tl'], { text: 'deska 6 mm', pole: 'spona.tl', hodnota: 6 });
    }
    if (dr === 'klic' || dr === 'drzak') {
      const k = p.klic;
      if (o.kl.prong < 3) {
        const d = Math.ceil((o.gk + 6) * 2) / 2;
        add('chyba', `Ramena vidlice klíče mají jen ${f(o.kl.prong)} mm (potřeba ≥ 3 mm) – zvětšete průměr tyče.`, ['klic.d'], { text: `tyč Ø ${f(d, 1)} mm`, pole: 'klic.d', hodnota: d });
      }
      if (k.rukojetD < k.d + 12) add('varovani', `Rukojeť Ø ${f(k.rukojetD, 0)} mm je skoro jako tyč – klíč půjde točit ztuha.`, ['klic.rukojetD'], { text: `rukojeť ${f(k.d + 24, 0)} mm`, pole: 'klic.rukojetD', hodnota: k.d + 24 });
      if (dr === 'klic' && o.gk > 3) add('info', `Štěrbina klíče ${f(o.gk)} mm – zális je tlustý, první otáčka tubu jen zalomí.`, ['sterbina.vule']);
    }
    if (dr === 'drzak') {
      const d = o.dr;
      if (d.s > p.klic.d - 1) add('chyba', `Šestihran čepu ${f(d.s, 1)} mm musí být menší než tyč Ø ${f(p.klic.d, 1)} mm.`, ['drzak.sestihran', 'klic.d'], { text: `šestihran ${f(p.klic.d - 3, 1)} mm`, pole: 'drzak.sestihran', hodnota: p.klic.d - 3 });
      if (d.wa < 2 * d.Rb + 6) add('chyba', `Rameno ${f(d.wa, 1)} mm je kolem lůžka šestihranu příliš úzké (potřeba ${f(2 * d.Rb + 6, 1)} mm).`, ['drzak.ramenoSir'], { text: `šířka ramene ${f(Math.ceil(2 * d.Rb + 6), 0)} mm`, pole: 'drzak.ramenoSir', hodnota: Math.ceil(2 * d.Rb + 6) });
      if (d.ta < 3) add('varovani', `Rameno tloušťky ${f(d.ta, 1)} mm může povolit – doporučeno ≥ 3 mm.`, ['drzak.ramenoTl'], { text: 'tloušťka ramene 4 mm', pole: 'drzak.ramenoTl', hodnota: 4 });
      const rez = p.drzak.rameno - o.role.rMax;
      if (rez < 2) add('chyba', `Plná role tuby (Ø ${f(2 * o.role.rMax, 0)} mm) by narazila do desky – prodlužte ramena na ${f(Math.ceil(o.role.rMax + 4), 0)} mm.`, ['drzak.rameno'], { text: `ramena ${f(Math.ceil(o.role.rMax + 4), 0)} mm`, pole: 'drzak.rameno', hodnota: Math.ceil(o.role.rMax + 4) });
      if (p.drzak.presah < 0.1) add('varovani', 'Přesah vstupu lůžek pod 0,1 mm – čep nezaklapne a role se může odvinout.', ['drzak.presah'], { text: 'přesah 0,3 mm', pole: 'drzak.presah', hodnota: 0.3 });
      if (p.drzak.presah > 0.9) add('varovani', `Přesah ${f(p.drzak.presah)} mm je velký – rameno se při zaklapnutí může zlomit. Ověřte kalibračním vzorkem.`, ['drzak.presah'], { text: 'přesah 0,5 mm', pole: 'drzak.presah', hodnota: 0.5 });
    }
    if (dr === 'lis') {
      const l = o.ls, ls = p.lis;
      if (l.gl < Math.max(0.25, 0.75 * tb.tloustka)) add('varovani', `Mezera mezi válečky ${f(l.gl)} mm je menší než tuba (${f(tb.tloustka)} mm) – tuba se může zaseknout nebo protrhnout.`, ['lis.vule'], { text: `vůle ${f(MATERIALY_TUBY[tb.material].vuleLis, 2)} mm`, pole: 'lis.vule', hodnota: MATERIALY_TUBY[tb.material].vuleLis });
      if (l.gl - tb.tloustka > 1) add('info', `Mezera ${f(l.gl)} mm nechá v tubě vrstvu ${f(l.gl - tb.tloustka, 1)} mm.`, ['lis.vule']);
      if (l.stenaValce < 2.5) {
        const D = Math.ceil(2 * (l.ra + ls.vuleValce + 3.2));
        add('chyba', `Stěna válečku kolem osy je jen ${f(l.stenaValce, 1)} mm – zvětšete průměr válečku.`, ['lis.valecD'], { text: `váleček Ø ${f(D, 0)} mm`, pole: 'lis.valecD', hodnota: D });
      }
      if (ls.stena < 4) add('varovani', `Bočnice ${f(ls.stena, 1)} mm – při mačkání se mohou prohnout.`, ['lis.stena'], { text: 'bočnice 5 mm', pole: 'lis.stena', hodnota: 5 });
      if (ls.osa === 'tistena' && ls.osaS < 5) add('varovani', `Tištěná osa ${f(ls.osaS, 1)} mm je tenká – použijte šroub M3/M4, nebo osu 6 mm.`, ['lis.osaS'], { text: 'osa 6 mm', pole: 'lis.osaS', hodnota: 6 });
      if (ls.klika && ls.osa !== 'tistena') add('info', 'Klika jde nasadit jen na tištěnou šestihrannou osu – se šroubem se točí válečky rukou.', ['lis.osa']);
      if (l.klika && ls.klikaR < ls.valecD / 2 + 8) add('varovani', 'Klika je kratší než poloměr válečku – nemá převod.', ['lis.klikaR'], { text: `klika ${f(Math.ceil(ls.valecD / 2 + 12), 0)} mm`, pole: 'lis.klikaR', hodnota: Math.ceil(ls.valecD / 2 + 12) });
    }
    // text
    if (p.text.pouzit) {
      const tx = textPro(p);
      if (!tx.obsah) add('info', 'Text je zapnutý, ale prázdný.', ['text.obsah']);
      else if (tx.nevejde) add('varovani', `Text „${tx.obsah}“ se nevejde ani písmem 2,5 mm (místo ${f(Math.max(0, tx.mista), 0)} mm) – vynechá se. Zkraťte ho, nebo zvětšete díl.`, ['text.obsah', 'klic.rukojetD'], { text: 'bez textu', pole: 'text.pouzit', hodnota: false });
      else if (tx.prilisDlouhy) add('varovani', `Text „${tx.obsah}“ se nevejde (${f(tx.sirka, 0)} mm na ${f(tx.mista, 0)} mm) – písmo se zmenší na ${f(tx.vyskaVejde, 1)} mm; raději ho zkraťte.`, ['text.obsah', 'text.vyska'], { text: `písmo ${f(tx.vyskaVejde, 1)} mm`, pole: 'text.vyska', hodnota: tx.vyskaVejde });
      if (tx.nepodporovane) add('info', `Znaky ${tx.nepodporovane} písmo nemá – vynechají se (velká písmena bez diakritiky, číslice, , . : -).`, ['text.obsah']);
      if (tx.vyska > tx.maxVyska + 0.01) add('varovani', `Písmo ${f(tx.vyska, 1)} mm je vyšší než plocha (${f(tx.maxVyska, 1)} mm) – zmenší se na ${f(tx.maxVyska, 1)} mm.`, ['text.vyska'], { text: `písmo ${f(tx.maxVyska, 1)} mm`, pole: 'text.vyska', hodnota: Math.floor(tx.maxVyska * 10) / 10 });
    }
    if (p.tisk.uhel > 50) add('info', `Povolený převis ${f(p.tisk.uhel, 0)}° – díly jsou navržené na 45°.`, ['tisk.uhel']);
    return H;
  }

  /* ---------------- text ---------------- */
  /** Rukojeť klíče: poloměry a pás pro text na horní ploše (od x0 do x1 podél osy x, výška písma h). */
  function plochaRukojeti(k, hr = 0) {
    const rw = k.rukojetD / 2, rc = k.d / 2 + 3, rl = Math.min(9, rw * 0.4);
    const x0 = k.d / 2 + 4;
    // x1 = kde text končí, aby rohy písma (polovina výšky + tah) zůstaly na rovné horní ploše (kolečko: za zuby, křidélko: ve špičce);
    // hr = horní hrana (sražení/zaoblení) – o ni je plocha menší
    if (k.rukojet === 'kolecko') { const h = Math.min(12, rw - k.d / 2 - 4) - hr; return { rw, rc, rl, x0, x1: Math.sqrt(Math.max(0, (rw - 2.4 - hr) ** 2 - (h / 2 + 0.6) ** 2)), h }; }
    if (k.rukojet === 'klika') return { rw, rc, rl: 7, x0, x1: rw - 13 - hr, h: 14 - 3 - 2 * hr };
    const h = Math.min(2 * rl - 4, 2 * rc - 2) - 2 * hr;
    return { rw, rc, rl, x0, x1: rw - rl + Math.sqrt(Math.max(0, (rl - 0.6 - hr) ** 2 - (h / 2 + 0.6) ** 2)), h };
  }
  /** Velikost horní hrany (0 = ostré hrany). */
  const hranyR = p => (p.hrany.druh === 'zadne' ? 0 : p.hrany.r);
  /** Hrana rukojeti klíče – nejvýš 1,7 mm, aby tyč (náboj Ø d + 6) i knoflík kliky stály na rovné ploše. */
  const hranyRukojeti = p => Math.min(hranyR(p), 1.7);
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  /** Kde a jak velký text: plocha podle druhu (horní plocha spony, křidélka/kolečka, rukojeti klíče držáku, základny lisu). */
  function textPro(p) {
    const o = odvozene(p), P2 = PISMO(), t = p.text;
    const obsah = P2.bezDiakritiky(String(t.obsah || '')).toUpperCase().trim().slice(0, 24);
    const nep = [...new Set([...obsah].filter(c => !P2.ZNAKY[c] && c !== ' '))].join('');
    let mista = 0, maxVyska = 0;
    const hr = hranyR(p);
    if (p.druh === 'spona') { mista = 2 * o.sp.by - 6 - 2 * hr; maxVyska = p.spona.celist - p.sterbina.nabeh - 1.4 - hr; }
    else if (p.druh === 'klic' || p.druh === 'drzak') {
      const pl = plochaRukojeti(p.klic, hranyRukojeti(p));
      mista = pl.x1 - pl.x0; maxVyska = pl.h;
    } else { mista = 2 * o.ls.yOut - 6; maxVyska = 8; }
    const vyska = t.vyska;
    const tah = h => 2 * Math.max(0.42, h * 0.085);   // šířka tahu písma (stavba.js)
    const sirkaH = h => (obsah ? P2.text(obsah, h).sirka + tah(h) : 0);
    const sirka = sirkaH(vyska);
    const hv = obsah && sirka > 0 ? Math.floor(vyska * mista / sirka * 10) / 10 : vyska;
    const vyskaVejde = Math.max(2.5, hv);
    return { obsah, nepodporovane: nep, mista, maxVyska: Math.max(2.5, maxVyska), vyska, sirka, prilisDlouhy: sirka > mista + 0.01, vyskaVejde, nevejde: !!obsah && (mista < 4 || sirkaH(2.5) > mista) };
  }

  /* ---------------- kalibrace ---------------- */
  /** Kalibrační řady pro druh: štěrbiny (vždy), lůžka šestihranu (držák), díry os (lis s tištěnými osami). */
  function kalibrace(p) {
    const k = p.tisk.krokKalibrace, o = odvozene(p), R = [];
    const zakl = p.druh === 'klic' ? Math.max(o.t, o.tz) : o.t;
    const pole = p.druh === 'lis' ? 'lis.vule' : 'sterbina.vule';
    R.push({
      id: 'sterbiny', nazev: 'Lišta štěrbin', hodnoty: [0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8, 2.0], jednotka: 'mm mezera', pole,
      prevod: g => Math.round((g - zakl) * 100) / 100,
      navod: p.druh === 'klic' ? 'Nejužší štěrbina, kterou ještě projde zális tuby.' : p.druh === 'lis' ? 'Nejužší štěrbina, kterou jde tuba protáhnout bez trhání (lis mačká o něco víc než štěrbina).' : 'Nejužší štěrbina, kterou jde tuba protáhnout jednou rukou a za kterou nezůstává pasta.',
    });
    if (p.druh === 'drzak') {
      const h = [-1, 0, 1, 2].map(i => Math.max(0, Math.round((p.drzak.presah + i * k) * 100) / 100));
      R.push({ id: 'sestihran', nazev: 'Lůžka šestihranu', hodnoty: h, jednotka: 'mm přesah', pole: 'drzak.presah', prevod: x => x, navod: 'Lůžko, do kterého čep zaklapne s cvaknutím a dá se ještě vyndat.' });
    }
    if (p.druh === 'lis' && p.lis.osa === 'tistena') {
      const h = [-1, 0, 1, 2].map(i => Math.max(0, Math.round((p.lis.vuleOsy + i * k) * 100) / 100));
      R.push({ id: 'osy', nazev: 'Díry os', hodnoty: h, jednotka: 'mm vůle', pole: 'lis.vuleOsy', prevod: x => x, navod: 'Nejtěsnější díra, ve které se osa otáčí lehce a neviklá se.' });
    }
    return R;
  }

  /* ---------------- fyzika a úspora ---------------- */
  /** Odhad zbytku v tubě, úspory, síly na rukojeti a převodu kliky. Vše jako hrubý odhad z geometrie. */
  function fyzika(p) {
    const o = odvozene(p), tb = p.tuba, u = p.usetri, dr = p.druh;
    const D = tb.prumer, Ltela = Math.max(10, tb.delka - 10);
    const Aploch = tb.sirka * Ltela;                                   // plocha zmáčknuté tuby (mm²)
    const Vhlava = Math.PI / 12 * D * D * (0.18 * D);                 // rameno a hrdlo – nevymáčkne nic
    let vrstva;
    if (dr === 'spona' || dr === 'drzak') vrstva = Math.max(0.05, o.g - tb.tloustka);
    else if (dr === 'lis') vrstva = Math.max(0.05, o.ls.gl - tb.tloustka);
    else vrstva = 0.2;                                                  // navinutá role se sama stáhne
    const Vruka = Aploch * u.rucne + Vhlava, Vzar = Aploch * vrstva + Vhlava;
    const Vnom = tb.objem * 1000;
    const zbRuka = Math.min(0.6, Vruka / Vnom), zbZar = Math.min(0.6, Vzar / Vnom);
    const uspora = Math.max(0, zbRuka - zbZar);
    const r = { Vruka, Vzar, Vhlava, zbRuka, zbZar, uspora, mlUspora: uspora * tb.objem, kcTuba: uspora * u.cena, kcRok: uspora * u.cena * u.rocne, vrstva };
    // síla
    const F = u.sila;
    if (dr === 'klic' || dr === 'drzak') {
      const k = p.klic, rr = k.rukojet === 'klika' ? k.rukojetD / 2 - 4 : k.rukojet === 'kolecko' ? k.rukojetD / 2 : k.rukojetD / 2 - 6;
      r.rameno = Math.max(5, rr);
      r.Mzac = F * o.role.r0 / 1000; r.Mkon = F * o.role.rMax / 1000;     // N·m
      r.Fzac = F * o.role.r0 / r.rameno; r.Fkon = F * o.role.rMax / r.rameno;
      r.otacek = o.role.otacek; r.rMax = o.role.rMax;
    } else if (dr === 'lis') {
      const rv = p.lis.valecD / 2;
      r.posuv = Math.PI * p.lis.valecD;
      r.otacek = Ltela / r.posuv;
      if (o.ls.klika) { r.prevod = p.lis.klikaR / rv; r.Fklika = F * rv / p.lis.klikaR; }
      r.Fprsty = F;   // točení válečkem za obvod = síla protažení
    } else { r.Fposun = F; }
    return r;
  }

  /* ---------------- kusovník a odhady ---------------- */
  function kusovnik(p, model) {
    const o = odvozene(p), r = [], ks = p.tisk.kusu;
    if (model) for (const d of model.dily) r.push({ druh: 'tisk', nazev: d.nazev, ks, d, pozn: d.pozn || '' });
    if (p.druh === 'lis') {
      const ls = p.lis;
      if (ls.osa === 'm3' || ls.osa === 'm4') {
        const sr = SROUBY[ls.osa];
        r.push({ druh: 'nakup', nazev: `Šroub ${sr.nazev} × ${o.ls.sroubL} mm (válcová hlava)`, ks: 2 * ks, pozn: `osa válečku – stačí i delší, potřeba ≥ ${fmt(o.ls.delkaOsy, 0)} mm` });
        r.push({ druh: 'nakup', nazev: `Matice ${sr.nazev} (nejlépe pojistná)`, ks: 2 * ks, pozn: 'dotáhnout jen lehce – bočnice nesmí sevřít váleček' });
        r.push({ druh: 'nakup', nazev: `Podložka ${sr.nazev}`, ks: 4 * ks, pozn: 'pod hlavu a pod matici' });
      } else if (ls.osa === 'hrebik') {
        r.push({ druh: 'nakup', nazev: `Hřebík nebo drát Ø ${fmt(ls.hrebikD, 1)} mm, délka ≥ ${fmt(o.ls.sroubL, 0)} mm`, ks: 2 * ks, pozn: 'konce zahnout nebo zajistit kapkou lepidla' });
      }
    }
    return r;
  }
  function odhadSlicer(dily, p) {
    const mat = MATERIALY[p.tisk.material], ks = p.tisk.kusu, vypln = p.tisk.vypln / 100, steny = p.tisk.steny, stopa = 0.45;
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
    const o = odvozene(p), N = NAZVY;
    const tb = TUBY.find(x => x.id === p.tuba.model);
    const t = tb && Math.abs(tb.W - p.tuba.sirka) < 0.01 ? tb.nazev : `šířka tuby ${fmt(p.tuba.sirka, 0)} mm`;
    const det = p.druh === 'spona' ? `štěrbina ${fmt(o.Ls, 0)} × ${fmt(o.g, 2)} mm` : p.druh === 'lis' ? `mezera ${fmt(o.ls.gl, 2)} mm` : `štěrbina ${fmt(o.gk, 2)} mm`;
    return `${N.druh[p.druh]} · ${t} · ${det}`;
  }
  /** Rozměr tuby v textu (pro výkres a výsledky). */
  const popisTuby = p => `${fmt(p.tuba.sirka, 1)} × ${fmt(p.tuba.tloustka, 2)} mm naplocho, zális ${fmt(p.tuba.sirkaZalisu, 1)} × ${fmt(p.tuba.tloustkaZalisu, 2)} mm`;

  const TYP = 'vymackavac_tuby';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Vymačkávač tuby');

  const API = {
    AKTUALIZACE, TUBY, MATERIALY_TUBY, MATERIALY, BARVY, SROUBY, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    normalizuj, predvolba, tubaZDb, plochaRukojeti, hranyR, hranyRukojeti, odvozene, kontroly, textPro, kalibrace, fyzika, kusovnik, odhadSlicer, popis, popisTuby,
    ulozProjekt, nactiProjekt, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, S3,
  };
  API.postav = (w, p, volby) => (uzel ? require('./stavba.js') : window.VYTU_STAVBA).postav(w, p, volby, API);
  if (uzel) module.exports = API; else window.VYTU = API;
})();
