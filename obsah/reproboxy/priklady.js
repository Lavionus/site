/* ============================================================
   Reproboxy na míru – vzorové reproduktory a výchozí návrhy.
   Měniče jsou MODELOVÉ (vymyšlené hodnoty v obvyklých mezích, navzájem fyzikálně souhlasné), ne skutečné výrobky.
   Výjimka: učebnicový příklad W. M. Leache (jeho zadání fs, Qms, Qes, Vas, a, xmax, PE; Re a rozměry jsou doplněné).
   ============================================================ */
(function () {
  'use strict';
  const M = (o) => Object.assign({ le: 0.5, z: 8, vzor: true, objem: 0 }, o);
  const MENICE = [
    M({ id: 'v8', nazev: 'Vzor 8 cm širokopásmový', fs: 95, qms: 4, qes: 0.7, vas: 1.6, sd: 32, re: 6.6, le: 0.12, xmax: 2.5, pmax: 15, vnejsi: 84, vyrez: 73, hloubka: 45, hmot: 0.35 }),
    M({ id: 'v13', nazev: 'Vzor 13 cm středobasový', fs: 48, qms: 4.5, qes: 0.42, vas: 11, sd: 88, re: 5.8, le: 0.45, xmax: 4.5, pmax: 50, vnejsi: 146, vyrez: 120, hloubka: 68, hmot: 1.3 }),
    M({ id: 'v17', nazev: 'Vzor 17 cm středobasový', fs: 38, qms: 5, qes: 0.38, vas: 32, sd: 137, re: 5.8, le: 0.5, xmax: 5, pmax: 70, vnejsi: 178, vyrez: 148, hloubka: 80, hmot: 1.8 }),
    M({ id: 'v20', nazev: 'Vzor 20 cm basový', fs: 30, qms: 4, qes: 0.4, vas: 70, sd: 220, re: 5.8, le: 0.9, xmax: 6, pmax: 90, vnejsi: 222, vyrez: 186, hloubka: 98, hmot: 2.6 }),
    M({ id: 'v25', nazev: 'Vzor 25 cm subwoofer', fs: 24, qms: 5.5, qes: 0.48, vas: 85, sd: 340, re: 3.4, z: 4, le: 1.8, xmax: 12, pmax: 250, vnejsi: 268, vyrez: 234, hloubka: 140, hmot: 6.5 }),
    M({ id: 'v30', nazev: 'Vzor 30 cm hudební (PA)', fs: 45, qms: 6, qes: 0.3, vas: 80, sd: 530, re: 5.6, le: 1, xmax: 5, pmax: 300, vnejsi: 315, vyrez: 282, hloubka: 135, hmot: 7 }),
    M({ id: 'leach', nazev: 'Učebnicový příklad 30 cm (Leach 2001)', fs: 19, qms: 3.7, qes: 0.35, vas: 538, sd: 452.4, re: 7, le: 0, xmax: 6, pmax: 25, vnejsi: 310, vyrez: 280, hloubka: 130, hmot: 6 }),
  ];
  // pasivní zářiče – také modelové (vymyšlené); hmotnost membrány bez závaží plyne z fs a Vas
  const ZARICE = [
    { id: 'z10', nazev: 'Vzor zářiče 10 cm', sd: 52, fs: 32, qms: 5, vas: 5, xmax: 6, vnejsi: 105, vyrez: 92, hloubka: 28 },
    { id: 'z13', nazev: 'Vzor zářiče 13 cm', sd: 88, fs: 32, qms: 5, vas: 14, xmax: 8, vnejsi: 146, vyrez: 120, hloubka: 45 },
    { id: 'z17', nazev: 'Vzor zářiče 17 cm', sd: 137, fs: 26, qms: 6, vas: 40, xmax: 9, vnejsi: 178, vyrez: 148, hloubka: 52 },
    { id: 'z20', nazev: 'Vzor zářiče 20 cm', sd: 220, fs: 20, qms: 7, vas: 90, xmax: 11, vnejsi: 222, vyrez: 186, hloubka: 60 },
    { id: 'z25', nazev: 'Vzor zářiče 25 cm', sd: 340, fs: 17, qms: 8, vas: 160, xmax: 14, vnejsi: 268, vyrez: 234, hloubka: 75 },
  ];
  const zaric = (id, o) => { const { id: vzor, nazev, ...q } = ZARICE.find((z) => z.id === id); return Object.assign({ vzor }, q, o); };
  const BEDNA = { mat: 'mdf', tl: 18, tlCelo: 18, tlZada: 18, spoj: 'tupy', celo: 'na', zada: 'v', rezim: 'pomer', pomer: 'leach', pw: 1, ph: 1.6, pd: 0.6, sirka: 220, vyska: 380, hloubka: 280, vyztuhy: 0, ram: 40, svorky: 50, ostatni: 0, posun: 0 };
  const PASMO = (f) => ({ typ: '', f, g: 0, q: 1 });
  const NAVRH = { nazev: 'Návrh', menic: 'v17', pocet: 1, zapojeni: 'p', iso: false, typ: 'reflex', qtcCil: 0.707, qmc: 5, vb: 20, vypln: 'lehka', fb: 40, ql: 7, qa: 0, qp: 0, rg: 0.2, prikon: 20, fmin: 35, vMax: 17, hp: { rad: 0, f: 30 }, leN: 0.7,
    port: { druh: 'trubka', n: 1, d: 68, stena: 3.5, h: 25, konec: 'priruba', kde: 'celo' }, vyskac: { je: false, vnejsi: 104, vyrez: 74, hloubka: 30, posun: 0 }, bedna: BEDNA,
    vyh: { je: false, typ: 'lr4', f: 2500, rv: 5.6, utlum: 4, zobel: true, rady: true, mereni: false, dz: 0, hodnoty: {} }, ks: 2,
    vp: 20, pasS: 0.7, pasQ: 0.7, pz: zaric('z17', { n: 1, kde: 'celo' }), lt: { je: false, fp: 30, qp: 0.7 }, eq: { a: PASMO(60), b: PASMO(200), c: PASMO(1000) }, prostor: 'pul', kroky: '', skryty: false };
  const kopie = (o) => JSON.parse(JSON.stringify(o));
  const slij = (a, b) => { for (const k in b) if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) a[k] = slij(a[k] && typeof a[k] === 'object' ? a[k] : {}, b[k]); else a[k] = b[k]; return a; };
  const novyNavrh = (o) => slij(kopie(NAVRH), kopie(o || {}));
  const ty = (je) => ({ je });
  /** Hotové sestavy do nabídky „Příklady“. */
  const SESTAVY = [
    { id: 'police', nazev: 'Regálové dvoupásmo 17 cm', popis: 'bassreflex proti uzavřené bedně', navrhy: [
      { nazev: 'Bassreflex 20 l', menic: 'v17', typ: 'reflex', vb: 20, fb: 41, prikon: 10, vyskac: ty(true), vyh: ty(true), bedna: { rezim: 'hloubka', sirka: 220, vyska: 440, vyztuhy: 1 } },
      { nazev: 'Uzavřená 12 l', menic: 'v17', typ: 'uzavrena', vb: 12, qmc: 5, prikon: 10, vyskac: ty(true), vyh: ty(true), bedna: { rezim: 'hloubka', sirka: 220, vyska: 360 } }] },
    { id: 'mala', nazev: 'Malá bedýnka se širokopásmovým měničem', popis: 'uzavřená 8 cm na stůl', navrhy: [{ nazev: 'Uzavřená 1,6 l', menic: 'v8', typ: 'uzavrena', vb: 1.6, prikon: 3, fmin: 80, bedna: { tl: 12, tlCelo: 12, tlZada: 12, pomer: 'kostka', svorky: 0, ram: 20 } }] },
    { id: 'sloup', nazev: 'Sloupová bedna se dvěma 13 cm basy', popis: 'štěrbina u dna, výztuhy', navrhy: [{ nazev: 'Sloup 26 l', menic: 'v13', pocet: 2, zapojeni: 'p', typ: 'reflex', vb: 26, fb: 42, prikon: 14, port: { druh: 'sterbina', h: 38 }, vyskac: ty(true), vyh: { je: true, typ: 'lr2' }, bedna: { rezim: 'hloubka', sirka: 200, vyska: 900, vyztuhy: 3 } }] },
    { id: 'sub', nazev: 'Subwoofer 25 cm', popis: 'tři způsoby naladění vedle sebe', navrhy: [
      { nazev: 'Bassreflex 65 l', menic: 'v25', typ: 'reflex', vb: 65, fb: 25, prikon: 100, fmin: 20, hp: { rad: 2, f: 18 }, port: { d: 100, stena: 5, kde: 'celo' }, bedna: { rezim: 'hloubka', sirka: 360, vyska: 460, tl: 22, tlCelo: 22, tlZada: 22, vyztuhy: 1 }, ks: 1 },
      { nazev: 'Štěrbina 50 l', menic: 'v25', typ: 'reflex', vb: 50, fb: 28, prikon: 100, fmin: 20, hp: { rad: 2, f: 20 }, port: { druh: 'sterbina', h: 22 }, bedna: { pomer: 'kostka', tl: 22, tlCelo: 22, tlZada: 22, vyztuhy: 1 }, ks: 1 },
      { nazev: 'Uzavřená 40 l', menic: 'v25', typ: 'uzavrena', vb: 40, qmc: 5, prikon: 100, fmin: 20, bedna: { pomer: 'kostka', tl: 22, tlCelo: 22, tlZada: 22, vyztuhy: 1 }, ks: 1 }] },
    { id: 'zarice', nazev: 'Malá basová bedna se zářiči', popis: 'dva pasivní zářiče proti bassreflexu', navrhy: [
      { nazev: 'Dva zářiče 18 l', menic: 'v17', typ: 'pasivni', vb: 18, fb: 36, prikon: 15, fmin: 30, hp: { rad: 2, f: 26 }, pz: zaric('z20', { n: 2, kde: 'obe' }), bedna: { rezim: 'hloubka', sirka: 260, vyska: 480 }, ks: 1 },
      { nazev: 'Bassreflex 18 l', menic: 'v17', typ: 'reflex', vb: 18, fb: 36, prikon: 15, fmin: 30, hp: { rad: 2, f: 26 }, port: { d: 56, stena: 2 }, bedna: { rezim: 'hloubka', sirka: 210, vyska: 360 }, ks: 1 }] },
    { id: 'pasmova', nazev: 'Pásmová propust 25 cm', popis: 'měnič schovaný uvnitř, hraje jen nátrubek', navrhy: [
      { nazev: 'Pásmová propust', menic: 'v25', typ: 'pasmova', vb: 25, vp: 32, fb: 49, pasQ: 0.9, qmc: 5, prikon: 90, fmin: 28, vypln: 'lehka', port: { d: 110, stena: 3 }, bedna: { rezim: 'hloubka', sirka: 360, vyska: 520, tl: 22, tlCelo: 22, tlZada: 22 }, ks: 1 },
      { nazev: 'Uzavřená 40 l', menic: 'v25', typ: 'uzavrena', vb: 40, prikon: 90, fmin: 28, bedna: { pomer: 'kostka', tl: 22, tlCelo: 22, tlZada: 22, vyztuhy: 1 }, ks: 1 }] },
    { id: 'dvojity', nazev: 'Poloviční bedna se dvěma měniči', popis: 'isobaricky, čelem k sobě', navrhy: [
      { nazev: 'Zdvojený 20 l', menic: 'v25', iso: true, zapojeni: 's', typ: 'uzavrena', vb: 20, prikon: 200, fmin: 25, vypln: 'plna', qmc: 3.5, bedna: { rezim: 'hloubka', sirka: 340, vyska: 340, tl: 22, tlCelo: 22, tlZada: 22 }, ks: 1 },
      { nazev: 'Jeden 40 l', menic: 'v25', typ: 'uzavrena', vb: 40, prikon: 100, fmin: 25, vypln: 'plna', qmc: 3.5, bedna: { pomer: 'kostka', tl: 22, tlCelo: 22, tlZada: 22 }, ks: 1 }] },
    { id: 'pa', nazev: 'Hudební bedna 30 cm', popis: 'hlasitá, naladěná výš', navrhy: [{ nazev: 'PA 62 l', menic: 'v30', typ: 'reflex', vb: 62, fb: 52, prikon: 140, fmin: 45, hp: { rad: 4, f: 42 }, port: { n: 2, d: 100, stena: 4 }, bedna: { mat: 'preklizka', rezim: 'hloubka', sirka: 400, vyska: 620, vyztuhy: 1 } }] },
    { id: 'ucebnice', nazev: 'Učebnicový příklad (Leach)', popis: 'uzavřená bedna, kterou si můžete ověřit', navrhy: [{ nazev: 'Leach, příklad 1', menic: 'leach', typ: 'uzavrena', vb: 78.7, qmc: 3.5, vypln: 'plna', rg: 0, leN: 1, prikon: 15, fmin: 20, bedna: { pomer: 'leach' } }] },
  ];
  /** Výchozí místnost pro záložku Místnost (m; dozvuk v s). z = bedna, p = posluchač: [od přední stěny, od levé stěny, výška]. */
  const MISTNOST = { d: 5, s: 4, v: 2.6, t60: 0.4, zx: 0.5, zy: 1.2, zz: 0.7, px: 3.6, py: 2, pz: 1.2 };
  const API = { MENICE, ZARICE, MISTNOST, zaric, NAVRH, SESTAVY, novyNavrh, slij, kopie };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.REPRO_PRIKLADY = API;
})();
