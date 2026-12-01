/* ============================================================
   neon_napisy/jadro.js – Generátor světelných nápisů: jádro bez DOM (běží i v node).
   Parametry, databáze pásků LED Neon Flex, předvolby, trasa (přes trasy.js), segmenty pásku a napájení,
   kontroly, stavba těles přes manifold-3d (2D tahy přes ClipperLib), dělení na tiskové díly, kusovník.

   Souřadnice „montážní“: deska v rovině XY, z = 0 je záda (ke zdi), drážka míří k +z (k divákovi),
   pohled „Shora“ = pohled na nápis zepředu. Tisk: záda na podložku (druh „sloupky“ obráceně – drážkou dolů).
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const G3D = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const NT = uzel ? require('./trasy.js') : window.NTRASY;
  const CL = uzel ? require('../lib/clipper.min.js') : window.ClipperLib;
  const fmt = (x, des = 1) => G3D.fmt(x, des);

  /* ---------------- databáze ---------------- */
  /** Typické pásky LED Neon Flex (silikon). Hodnoty z katalogových listů výrobců, rozptyl mezi výrobci je velký –
      typické, ověřit měřením a podle listu konkrétního pásku. Stav 30. 11. 2026.
      sirka = rozměr v rovině nápisu (napříč drážkou), vyska = kolmo k desce, rmin = min. poloměr ohybu v rovině nápisu,
      krok = délka dělení (střih jen na značkách), wm = příkon W/m, napeti V, maxDelka = max. délka napájení z jednoho konce (mm),
      cepicka = nesvítící délka koncovky (mm na konec). */
  const DATUM_DB = '30. 11. 2026';
  const PASKY = {
    n0410_12: { nazev: 'Mini 4 × 10 – boční ohyb, 12 V', sirka: 4, vyska: 10, rmin: 12, krok: 25, wm: 6, napeti: 12, maxDelka: 5000, cepicka: 5, ohyb: 'v rovině' },
    n0612_12: { nazev: '6 × 12 – boční ohyb, 12 V', sirka: 6, vyska: 12, rmin: 15, krok: 25, wm: 9, napeti: 12, maxDelka: 5000, cepicka: 6, ohyb: 'v rovině' },
    n0612_24: { nazev: '6 × 12 – boční ohyb, 24 V', sirka: 6, vyska: 12, rmin: 15, krok: 50, wm: 9, napeti: 24, maxDelka: 10000, cepicka: 6, ohyb: 'v rovině' },
    n0816_24: { nazev: '8 × 16 – boční ohyb, 24 V', sirka: 8, vyska: 16, rmin: 40, krok: 50, wm: 10, napeti: 24, maxDelka: 10000, cepicka: 8, ohyb: 'v rovině' },
    n1010_24: { nazev: '10 × 10 – horní ohyb, 24 V', sirka: 10, vyska: 10, rmin: 150, krok: 50, wm: 10, napeti: 24, maxDelka: 10000, cepicka: 8, ohyb: 'kolmo k desce' },
    n1616_24: { nazev: '16 × 16 – horní ohyb, 24 V', sirka: 16, vyska: 16, rmin: 200, krok: 50, wm: 12, napeti: 24, maxDelka: 10000, cepicka: 10, ohyb: 'kolmo k desce' },
    k16_24: { nazev: 'Kulatý Ø 16 – 360°, 24 V', sirka: 16, vyska: 16, rmin: 50, krok: 50, wm: 10, napeti: 24, maxDelka: 10000, cepicka: 10, ohyb: 'všemi směry' },
    vlastni: { nazev: 'Vlastní rozměr', sirka: 6, vyska: 12, rmin: 15, krok: 25, wm: 9, napeti: 12, maxDelka: 5000, cepicka: 6, ohyb: 'zadáno ručně' },
  };
  const MATERIALY = { PLA: { nazev: 'PLA', hustota: 1.24 }, PETG: { nazev: 'PETG', hustota: 1.27 }, ASA: { nazev: 'ASA', hustota: 1.07 }, ABS: { nazev: 'ABS', hustota: 1.04 } };
  const ZDROJE_W = [12, 15, 24, 36, 40, 60, 75, 100, 120, 150, 200, 240, 320, 350, 480, 600];   // běžné řady napájecích zdrojů
  const NAZVY = {
    druh: { deska: 'Deska s drážkami', kanaly: 'Samostatné kanály', sloupky: 'Kanály na sloupcích', kalibrace: 'Kalibrační vzorek' },
    zdroj: { pismo: 'Jednotahové písmo', font: 'Písmo → středová čára', svg: 'SVG' },
  };
  const SVG_SRDCE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 92"><path d="M50 88 C35 76 4 56 4 30 C4 14 16 4 29 4 C39 4 46 10 50 18 C54 10 61 4 71 4 C84 4 96 14 96 30 C96 56 65 76 50 88 Z"/></svg>';

  const VYCHOZI = {
    verze: 1, nazev: 'Open', druh: 'deska', zdroj: 'pismo',
    text: 'Open', pismo: 'allure', font: 'pacifico', fontRezim: 'stred', odsazeni: 0,
    svg: '', svgRozmer: 150, svgMira: 'sirka',
    vyska: 70, proklad: 0, radkovani: 1.4, zarovnani: 'stred',
    trasa: { vyhlazeni: 2, spojit: 1.5, zlom: 120, zaoblit: true, zdvojeni: true, kratke: 'vynechat' },
    pasek: { typ: 'n0612_12', sirka: 6, vyska: 12, rmin: 15, krok: 25, wm: 9, napeti: 12, maxDelka: 5000, cepicka: 6, barva: '#ff2e88' },
    kanal: { vule: 0.4, vycnivani: 2, stena: 1.6, dno: 2, rezerva: 4, zamek: true, presah: 0.3 },
    deska: { tvar: 'obrys', styl: 'steny', okraj: 8, tloustka: 4, polomer: 12 },
    kabel: { diry: 'oba', prumer: 5, kanal: true, kanalSirka: 5, kanalHloubka: 2.2, vyvod: 'dole' },
    montaz: { srouby: 0, sroubD: 4, hlavaD: 8, zapustit: true, klicove: 2, klicHlava: 8.5, klicDrik: 4.3, retizek: 0, retizekD: 4, sloupky: false, sloupekV: 15, sloupekD: 12, rozestup: 120, pilot: 3.2 },
    tisk: { podlozkaX: 256, podlozkaY: 256, deleni: 'rybina', vuleSpoje: 0.2, cislovat: true, material: 'PETG', uhel: 45, kusu: 1 },
    napajeni: { rezerva: 25, kabelDelka: 2, kabelPrurez: 0.75, zapojeni: 'retez' },
  };
  const MEZE = {
    odsazeni: [-20, 30], svgRozmer: [10, 3000], vyska: [8, 1500], proklad: [-50, 200], radkovani: [0.6, 4],
    'trasa.vyhlazeni': [0, 20], 'trasa.spojit': [0, 20], 'trasa.zlom': [20, 180],
    'pasek.sirka': [2, 40], 'pasek.vyska': [2, 40], 'pasek.rmin': [1, 1000], 'pasek.krok': [1, 1000], 'pasek.wm': [0.1, 100],
    'pasek.napeti': [3, 230], 'pasek.maxDelka': [100, 100000], 'pasek.cepicka': [0, 50],
    'kanal.vule': [-0.5, 3], 'kanal.vycnivani': [-10, 30], 'kanal.stena': [0.4, 10], 'kanal.dno': [0.6, 20], 'kanal.rezerva': [0, 50], 'kanal.presah': [0.1, 2],
    'deska.okraj': [0, 200], 'deska.tloustka': [1.2, 40], 'deska.polomer': [0, 200],
    'kabel.prumer': [1, 20], 'kabel.kanalSirka': [1, 20], 'kabel.kanalHloubka': [0.4, 20],
    'montaz.srouby': [0, 4, 1], 'montaz.sroubD': [1.5, 12], 'montaz.hlavaD': [3, 25], 'montaz.klicove': [0, 2, 1], 'montaz.klicHlava': [4, 20], 'montaz.klicDrik': [2, 10],
    'montaz.retizek': [0, 2, 1], 'montaz.retizekD': [1, 12], 'montaz.sloupekV': [3, 150], 'montaz.sloupekD': [4, 60], 'montaz.rozestup': [20, 1000], 'montaz.pilot': [1, 10],
    'tisk.podlozkaX': [80, 2000], 'tisk.podlozkaY': [80, 2000], 'tisk.vuleSpoje': [0, 1], 'tisk.uhel': [20, 75], 'tisk.kusu': [1, 20, 1],
    'napajeni.rezerva': [0, 200], 'napajeni.kabelDelka': [0, 100], 'napajeni.kabelPrurez': [0.05, 10],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), zdroj: Object.keys(NAZVY.zdroj), pismo: Object.keys(NT.PISMA), fontRezim: ['stred', 'obrys'],
    svgMira: ['sirka', 'vyska'], zarovnani: ['vlevo', 'stred', 'vpravo'], 'trasa.kratke': ['vynechat', 'ponechat'],
    'pasek.typ': Object.keys(PASKY), 'deska.tvar': ['obrys', 'obdelnik', 'zaobleny'], 'deska.styl': ['steny', 'zapustena'],
    'kabel.diry': ['oba', 'zacatek', 'zadne'], 'kabel.vyvod': ['dole', 'nahore', 'vlevo', 'vpravo'],
    'tisk.deleni': ['rybina', 'rovne', 'ne'], 'tisk.material': Object.keys(MATERIALY), 'napajeni.zapojeni': ['retez', 'paralelne'],
  };
  /** Předvolby: jen odchylky od výchozího projektu. */
  const PREDVOLBY = [
    { id: 'open', nazev: 'Open – psací nápis na desce', popis: 'EMS Allure 70 mm, pásek 6 × 12 / 12 V, deska podle obrysu, 2 klíčové dírky', p: {} },
    { id: 'bar', nazev: 'BAR – tiskací písmena, 24 V', popis: 'bezpatkové 110 mm, zaoblená deska, 4 šrouby + distanční sloupky',
      p: { nazev: 'BAR', text: 'BAR', pismo: 'readability', vyska: 110, pasek: Object.assign({}, PASKY.n0612_24, { typ: 'n0612_24', barva: '#ffb020' }),
        deska: { tvar: 'zaobleny', okraj: 16, polomer: 14 }, montaz: { srouby: 4, klicove: 0, sloupky: true } } },
    { id: 'srdce', nazev: 'Srdce ze SVG', popis: 'uzavřená cesta 150 mm, pásek začíná ve žlábku srdce',
      p: { nazev: 'Srdce', zdroj: 'svg', svg: SVG_SRDCE, svgRozmer: 150, pasek: { barva: '#ff2244' }, deska: { okraj: 12 } } },
    { id: 'love', nazev: 'Love – samostatné kanály', popis: 'psací 90 mm, každý tah zvlášť na akrylovou desku',
      p: { nazev: 'Love', text: 'Love', druh: 'kanaly', vyska: 90, pasek: { barva: '#ff3fa4' } } },
    { id: 'cislo', nazev: 'Číslo domu 27 (venku, 24 V)', popis: 'bezpatkové 160 mm, studená bílá, šrouby + sloupky',
      p: { nazev: 'Číslo domu', text: '27', pismo: 'readability', vyska: 160, pasek: Object.assign({}, PASKY.n0612_24, { typ: 'n0612_24', barva: '#e6f2ff' }),
        deska: { tvar: 'zaobleny', okraj: 22, polomer: 20, tloustka: 5 }, montaz: { srouby: 4, klicove: 0, sloupky: true, sloupekV: 20 }, tisk: { material: 'ASA' } } },
    { id: 'jmeno', nazev: 'Jméno do dětského pokoje', popis: 'Anička – psací 80 mm, mini pásek 4 × 10, fialová',
      p: { nazev: 'Anička', text: 'Anička', vyska: 80, pasek: Object.assign({}, PASKY.n0410_12, { typ: 'n0410_12', barva: '#b388ff' }), tisk: { material: 'PLA' } } },
    { id: 'font_stred', nazev: 'Písmo Pacifico → středová čára', popis: 'kostra tučného písma (ztenčení), 90 mm',
      p: { nazev: 'Neon', text: 'Neon', zdroj: 'font', font: 'pacifico', fontRezim: 'stred', vyska: 90, pasek: { barva: '#38e8ff' } } },
    { id: 'font_obrys', nazev: 'Obrysový neon (Bebas Neue)', popis: 'pásek po obrysu písmen 120 mm, mini 4 × 10',
      p: { nazev: 'Obrys', text: 'HI', zdroj: 'font', font: 'bebas', fontRezim: 'obrys', vyska: 120,
        pasek: Object.assign({}, PASKY.n0410_12, { typ: 'n0410_12', barva: '#7dff6a' }), trasa: { zlom: 150 }, deska: { tvar: 'zaobleny', okraj: 16, polomer: 14 } } },
    { id: 'sloupky', nazev: 'Bar na sloupcích (bez desky)', popis: 'kanály tisknuté drážkou dolů, sloupky na šrouby zezadu',
      p: { nazev: 'Bar', text: 'Bar', druh: 'sloupky', pismo: 'hscript', vyska: 100, pasek: { barva: '#ffd23f' } } },
    { id: 'kalibrace', nazev: 'Kalibrační vzorek drážky', popis: '5 vůlí po 0,1 mm + oblouk na min. poloměr ohybu',
      p: { nazev: 'Kalibrace drážky', druh: 'kalibrace' } },
  ];

  /* ---------------- normalizace ---------------- */
  function normalizuj(vstup) {
    const r = G3D.normalizuj(vstup, { VYCHOZI, MEZE, VYCTY, fmt });
    const p = r.p;
    if (!/^#[0-9a-fA-F]{6}$/.test(p.pasek.barva)) { r.hlaseni.push('pasek.barva: neplatná barva → ' + VYCHOZI.pasek.barva); p.pasek.barva = VYCHOZI.pasek.barva; }
    p.text = String(p.text).slice(0, 300);
    if (p.svg.length > 400000) { r.hlaseni.push('svg: soubor je příliš velký (nad 400 kB) – vyprázdněn'); p.svg = ''; }
    return r;
  }
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    return normalizuj(G3D.slij(G3D.kopie(VYCHOZI), G3D.kopie(v.p))).p;
  }
  /** Přepnutí pásku z databáze (ponechá barvu). */
  function nastavPasek(p, typ) {
    const q = G3D.kopie(p);
    q.pasek = Object.assign({}, PASKY[typ] || PASKY.vlastni, { typ, barva: p.pasek.barva });
    delete q.pasek.nazev; delete q.pasek.ohyb;
    return normalizuj(q).p;
  }
  /** Liší se pásek od databáze? → seznam polí. */
  function upravyPasku(p) {
    const d = PASKY[p.pasek.typ];
    if (!d || p.pasek.typ === 'vlastni') return [];
    return ['sirka', 'vyska', 'rmin', 'krok', 'wm', 'napeti', 'maxDelka', 'cepicka'].filter(k => Math.abs(d[k] - p.pasek[k]) > 1e-9);
  }

  /* ---------------- odvozené rozměry ---------------- */
  function odvozene(p) {
    const k = p.kanal, ps = p.pasek;
    const g = ps.sirka + k.vule;                   // šířka drážky
    const H = Math.max(1, ps.vyska - k.vycnivani);  // hloubka drážky
    const stena = k.stena;
    let z0, Ztop, T = 0;
    if (p.druh === 'deska') {
      if (p.deska.styl === 'zapustena') { T = Math.max(p.deska.tloustka, k.dno + H); z0 = T - H; Ztop = T; }
      else { T = p.deska.tloustka; z0 = T; Ztop = T + H; }
    } else if (p.druh === 'kalibrace') { T = Math.max(2.4, p.deska.tloustka); z0 = T; Ztop = T + H; }
    else if (p.druh === 'sloupky') { z0 = p.montaz.sloupekV + k.dno; Ztop = z0 + H; }
    else { z0 = k.dno; Ztop = k.dno + H; }
    const diraKabelu = p.kabel.diry !== 'zadne' && p.druh !== 'kalibrace';
    const ext = k.rezerva + (diraKabelu ? p.kabel.prumer / 2 + 0.5 : 0);   // prodloužení drážky za konec trasy
    const presah = k.zamek ? Math.min(k.presah, g / 2 - 0.6) : 0;
    const zamekV = k.zamek ? Math.min(H * 0.45, presah + 0.8) : 0;        // výška zámku u horní hrany (zkosení 45° + svislá ploška)
    return { g, H, stena, z0, Ztop, T, ext, diraKabelu, presah, zamekV, vycnivani: ps.vyska - H };
  }

  /* ---------------- trasa ---------------- */
  let cacheTras = { klic: null, v: null };
  /** Trasy projektu (segmenty pásku) + rozbor. font = opentype font (zdroj 'font'). Výsledek se drží v mezipaměti. */
  function trasy(p, font) {
    const o = odvozene(p);
    const klic = JSON.stringify([p.druh, p.zdroj, p.text, p.pismo, p.font, p.fontRezim, p.odsazeni, p.svg.length, p.svg.slice(0, 200), p.svg.slice(-200), p.svgRozmer, p.svgMira,
      p.vyska, p.proklad, p.radkovani, p.zarovnani, p.trasa, p.pasek, p.kanal, !!font, font && font.names && JSON.stringify(font.names.fullName || '')]);
    if (cacheTras.klic === klic) return cacheTras.v;
    let surove = [], chybi = [], sila = 0, chyba = '', vynechano = [];
    const ps = p.pasek;
    if (p.druh === 'kalibrace') {
      const v = kalibraceTrasy(p);
      cacheTras = { klic, v };
      return v;
    }
    try {
      if (p.zdroj === 'pismo') { const r = NT.textTahy(p.text, { pismo: p.pismo, vyska: p.vyska, proklad: p.proklad, radkovani: p.radkovani, zarovnani: p.zarovnani }); surove = r.tahy; chybi = r.chybi; }
      else if (p.zdroj === 'font') {
        if (!font) chyba = 'Písmo se načítá…';
        else { const r = NT.fontTahy(font, p.text, { vyska: p.vyska, proklad: p.proklad, radkovani: p.radkovani, zarovnani: p.zarovnani, rezim: p.fontRezim, odsazeni: p.odsazeni }); surove = r.tahy; sila = r.sila; }
      } else {
        if (!p.svg.trim()) chyba = 'Načtěte soubor SVG (nebo vložte jeho text).';
        else { const r = NT.svgTahy(p.svg, { mira: p.svgMira, rozmer: p.svgRozmer }); surove = r.tahy; if (!r.tahy.length) chyba = 'V SVG nejsou žádné cesty ani tvary.'; }
      }
    } catch (e) { chyba = 'Trasu nejde vytvořit: ' + (e && e.message || e); }
    let seg = NT.zpracuj(surove, { spojit: p.trasa.spojit, zlom: p.trasa.zlom, rmin: ps.rmin, zaoblit: p.trasa.zaoblit, vyhlazeni: p.trasa.vyhlazeni,
      krok: Math.max(0.25, Math.min(1, ps.sirka / 10)), zdvojeni: p.trasa.zdvojeni, g: o.g });
    // krátké tahy, do kterých se nevejde ani jeden úsek pásku
    if (p.trasa.kratke === 'vynechat') {
      vynechano = seg.filter(s => strih(p, s).n === 0);
      seg = seg.filter(s => strih(p, s).n > 0);
    }
    seg.forEach((s, i) => { s.cislo = i + 1; });
    const rozbor = NT.rozbor(seg, { g: o.g, stenaMin: 0.8, rmin: ps.rmin, sirka: ps.sirka });
    const v = { segmenty: seg, rozbor, chybi, sila, chyba, vynechano, obal: NT.obalTahu(seg.map(s => s.body)) };
    cacheTras = { klic, v };
    return v;
  }
  /** Kalibrační vzorek: 5 rovných drážek s vůlí −0,2 … +0,2 kolem zadané a oblouk na min. poloměr ohybu. */
  function kalibraceTrasy(p) {
    const ps = p.pasek, st = p.kanal.stena, seg = [];
    const vule = [-0.2, -0.1, 0, 0.1, 0.2].map(d => Math.max(-0.2, Math.round((p.kanal.vule + d) * 100) / 100));
    const rozt = ps.sirka + Math.max(...vule) + 2 * st + 7, L = 45;
    vule.forEach((v, i) => {
      const x = (i - 2) * rozt;
      seg.push({ body: [[x, 0], [x, L]], uzavrena: false, delka: L, popis: (v >= 0 ? '+' : '') + fmt(v, 2), vule: v, cislo: i + 1 });
    });
    const R = Math.min(ps.rmin, 60);
    if (R >= ps.sirka) {
      // oblouk (půlkruh otevřený nahoru) pod rovnými drážkami
      const b = [], n = Math.max(24, Math.ceil(Math.PI * R / 0.8)), yc = -16 - 2 * p.kanal.rezerva;
      for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; b.push([R * Math.cos(a), yc - R * Math.sin(a)]); }
      seg.push({ body: b, uzavrena: false, delka: Math.PI * R, popis: 'R ' + fmt(R), vule: p.kanal.vule, cislo: 6, oblouk: R });
    }
    // vystředit
    const o = NT.obalTahu(seg.map(s => s.body)), cx = (o[0] + o[2]) / 2, cy = (o[1] + o[3]) / 2;
    for (const s of seg) s.body = s.body.map(([x, y]) => [x - cx, y - cy]);
    const rozbor = NT.rozbor(seg, { g: ps.sirka + p.kanal.vule, stenaMin: 0.8, rmin: ps.rmin, sirka: ps.sirka });
    return { segmenty: seg, rozbor, chybi: [], sila: 0, chyba: '', vynechano: [], obal: NT.obalTahu(seg.map(s => s.body)), kalibrace: true };
  }

  /* ---------------- pásek po segmentech, napájení ---------------- */
  /** Střih pásku pro segment: drážka (dostupná délka), počet úseků, svítící délka, tmavý zbytek, délka kusu s koncovkami. */
  function strih(p, s) {
    const ps = p.pasek, o = odvozene(p);
    const drazka = s.uzavrena ? s.delka : s.delka + 2 * p.kanal.rezerva;
    const volno = drazka - 2 * ps.cepicka;
    const n = Math.max(0, Math.floor(volno / ps.krok + 1e-9));
    const svit = n * ps.krok;
    return { drazka, n, svit, tma: Math.max(0, volno - svit), kus: svit + 2 * ps.cepicka, W: svit / 1000 * ps.wm, ext: o.ext };
  }
  /** Napájení: příkon, proud, zdroj s rezervou, úbytek napětí (orientačně). */
  function napajeni(p, seg) {
    const ps = p.pasek, U = ps.napeti;
    const radky = seg.map(s => Object.assign({ cislo: s.cislo, popis: s.popis, delka: s.delka, uzavrena: s.uzavrena }, strih(p, s)));
    const L = radky.reduce((a, r) => a + r.svit, 0) / 1000;          // m svítícího pásku
    const P = radky.reduce((a, r) => a + r.W, 0), I = P / U;
    const Preq = P * (1 + p.napajeni.rezerva / 100);
    const zdroj = ZDROJE_W.find(w => w >= Preq) || Math.ceil(Preq / 100) * 100;
    // odpor smyčky pásku (Ω/m) odvozený z max. délky z jednoho konce při ~10 % úbytku: ΔU = I·r·L/2
    const Lmax = ps.maxDelka / 1000;
    const r = 0.2 * U * U / (ps.wm * Lmax * Lmax);
    const retez = p.napajeni.zapojeni === 'retez';
    // řetěz: proud teče postupně všemi kusy (jako jeden pásek délky L); paralelně: nejdelší kus
    const Lu = retez ? L : Math.max(0, ...radky.map(x => x.svit)) / 1000;
    const Iu = Lu * ps.wm / U;
    const dUjeden = Iu * r * Lu / 2, dUoba = dUjeden / 4;
    const kabelOdpor = 2 * 0.0175 * p.napajeni.kabelDelka / p.napajeni.kabelPrurez;
    const dUkabel = I * kabelOdpor;
    const kabelPrurezMin = I > 0 ? 2 * 0.0175 * p.napajeni.kabelDelka * I / (0.03 * U) : 0;   // průřez pro 3 % úbytku
    return { radky, L, P, I, U, Preq, zdroj, r, dUjeden, dUoba, dUkabel, kabelPrurezMin, retez, Lu, Lmax, kusu: radky.filter(x => x.n > 0).length };
  }

  /* ---------------- 2D pomocníci (Clipper) ---------------- */
  const SC = 1000;
  const doC = b => b.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) }));
  const zC = P => P.map(b => b.map(q => [q.X / SC, q.Y / SC]));
  /** Prodloužení otevřené trasy o e na obou koncích (po tečně). */
  function prodluz(b, e) {
    if (e <= 0 || b.length < 2) return b;
    const t = (a, c) => { const l = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1; return [(a[0] - c[0]) / l, (a[1] - c[1]) / l]; };
    const i2 = Math.min(b.length - 1, 3), j2 = Math.max(0, b.length - 4);
    const t0 = t(b[0], b[i2]), t1 = t(b[b.length - 1], b[j2]);
    return [[b[0][0] + t0[0] * e, b[0][1] + t0[1] * e]].concat(b, [[b[b.length - 1][0] + t1[0] * e, b[b.length - 1][1] + t1[1] * e]]);
  }
  /** Tahy (pásy) kolem tras: polovina šířky r (číslo nebo funkce segmentu), prodloužení konců ext → mnohoúhelníky v mm. */
  function tahy2D(seg, r, ext) {
    const co = new CL.ClipperOffset(2, SC * 0.015);
    const out = new CL.Paths();
    // každý segment zvlášť (různé šířky), sjednotí se v manifoldu
    const vys = [];
    for (const s of seg) {
      const rr = typeof r === 'function' ? r(s) : r;
      if (rr <= 0) continue;
      co.Clear();
      co.AddPath(doC(s.uzavrena ? s.body : prodluz(s.body, ext)), CL.JoinType.jtRound, s.uzavrena ? CL.EndType.etClosedLine : CL.EndType.etOpenRound);
      const o = new CL.Paths();
      co.Execute(o, rr * SC);
      for (const q of o) vys.push(q);
    }
    out.push(...vys);
    return zC(out);
  }
  /** Lomené čáry (popisky) → pás šířky 2r. */
  function cary2D(cary, r) {
    const co = new CL.ClipperOffset(2, SC * 0.01);
    for (const b of cary) co.AddPath(doC(b), CL.JoinType.jtRound, CL.EndType.etOpenRound);
    const o = new CL.Paths();
    co.Execute(o, r * SC);
    return zC(o);
  }
  const bodVPoly = (x, y, polys) => {   // nenulové vinutí
    let w = 0;
    for (const b of polys) for (let i = 0, j = b.length - 1; i < b.length; j = i++) {
      const [xi, yi] = b[i], [xj, yj] = b[j];
      if (yj <= y) { if (yi > y && (xi - xj) * (y - yj) - (x - xj) * (yi - yj) > 0) w++; }
      else if (yi <= y && (xi - xj) * (y - yj) - (x - xj) * (yi - yj) < 0) w--;
    }
    return w !== 0;
  };
  const plocha = b => { let a = 0; for (let i = 0, j = b.length - 1; i < b.length; j = i++) a += (b[j][0] + b[i][0]) * (b[j][1] - b[i][1]); return -a / 2; };

  /** Vzorky tras po ~2 mm (pro hledání volného místa). */
  function vzorkyTras(seg) {
    const v = [];
    for (const s of seg) for (const q of NT.prevzorkuj(s.body, 2, s.uzavrena)) v.push(q);
    return v;
  }
  function vzdOdTras(vz, x, y) { let m = Infinity; for (const q of vz) { const d = Math.hypot(q[0] - x, q[1] - y); if (d < m) m = d; } return m; }

  /* ---------------- kabely, montáž ---------------- */
  /** Otvory pro kabel na koncích segmentů a trasa kabelového kanálu na zádech. */
  function kabely(p, seg, o) {
    const diry = [];
    if (!o.diraKabelu) return { diry, trasa: [], delka: 0 };
    const posun = (s, konec) => {
      const b = s.body;
      if (s.uzavrena) return b[0];
      const a = konec ? b[b.length - 1] : b[0], c = konec ? b[Math.max(0, b.length - 4)] : b[Math.min(b.length - 1, 3)];
      const l = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1, e = o.ext - p.kabel.prumer / 2 - 0.5;
      return [a[0] + (a[0] - c[0]) / l * e, a[1] + (a[1] - c[1]) / l * e];
    };
    for (const s of seg) {
      diry.push({ x: posun(s, false)[0], y: posun(s, false)[1], d: p.kabel.prumer, seg: s.cislo, kde: 'začátek' });
      if (p.kabel.diry === 'oba' && !s.uzavrena) diry.push({ x: posun(s, true)[0], y: posun(s, true)[1], d: p.kabel.prumer, seg: s.cislo, kde: 'konec' });
    }
    // trasa kabelu: řetěz (konec i → začátek i+1) nebo sběrnice (začátky)
    const body = [];
    const zac = diry.filter(d => d.kde === 'začátek'), kon = diry.filter(d => d.kde === 'konec');
    const trasa = [];
    for (let i = 0; i < seg.length - 1; i++) {
      const a = p.kabel.diry === 'oba' && kon.find(d => d.seg === seg[i].cislo) ? kon.find(d => d.seg === seg[i].cislo) : zac[i];
      const b = zac[i + 1];
      if (a && b) trasa.push([[a.x, a.y], [b.x, b.y]]);
    }
    let delka = trasa.reduce((s, t) => s + Math.hypot(t[1][0] - t[0][0], t[1][1] - t[0][1]), 0);
    return { diry, trasa, delka, body };
  }
  /** Vývod kabelu od prvního otvoru k okraji desky. */
  function vyvodKabelu(p, kab, obal) {
    const d = kab.diry[0];
    if (!d) return null;
    const m = 30;
    const cil = { dole: [d.x, obal[1] - m], nahore: [d.x, obal[3] + m], vlevo: [obal[0] - m, d.y], vpravo: [obal[2] + m, d.y] }[p.kabel.vyvod];
    return [[d.x, d.y], cil];
  }
  /** Volné místo pro otvor co nejblíž kotvě: uvnitř desky (odsazeně) a dál od drážek i ostatních otvorů. */
  function najdiMisto(kotva, deska2, vz, rVolno, odKraje, jine, krok) {
    let nej = null;
    const vnitr = deska2;
    for (let dy = -120; dy <= 120; dy += krok) for (let dx = -160; dx <= 160; dx += krok) {
      const x = kotva[0] + dx, y = kotva[1] + dy;
      const cena = Math.hypot(dx, dy * 1.3);
      if (nej && cena >= nej.cena) continue;
      if (!bodVPoly(x, y, vnitr)) continue;
      if (vzdOdTras(vz, x, y) < rVolno) continue;
      if (jine.some(q => Math.hypot(q.x - x, q.y - y) < q.r + odKraje)) continue;
      nej = { x, y, cena };
    }
    return nej;
  }
  /** Rozmístění montážních otvorů na desce: šrouby, klíčové dírky, otvory pro řetízek. */
  function montaz(p, seg, deskaPolys, o, kab) {
    const m = p.montaz, otv = [], chyby = [];
    if (p.druh !== 'deska' || !deskaPolys.length) return { otv, chyby };
    const ob = [Infinity, Infinity, -Infinity, -Infinity];
    for (const b of deskaPolys) for (const [x, y] of b) { ob[0] = Math.min(ob[0], x); ob[1] = Math.min(ob[1], y); ob[2] = Math.max(ob[2], x); ob[3] = Math.max(ob[3], y); }
    const vz = vzorkyTras(seg), drazka = o.g / 2 + o.stena;
    const zuz = (polys, d) => {   // deska zmenšená o d (Clipper)
      const co = new CL.ClipperOffset(2, SC * 0.05);
      co.AddPaths(polys.map(doC), CL.JoinType.jtRound, CL.EndType.etClosedPolygon);
      const r = new CL.Paths(); co.Execute(r, -d * SC); return zC(r);
    };
    const jine = kab.diry.map(d => ({ x: d.x, y: d.y, r: d.d / 2 + 1 }));
    const krok = Math.max(1.5, Math.min(4, (ob[2] - ob[0]) / 80));
    const umisti = (druh, kotvy, rOtv, rHlava, delkaSlotu) => {
      const vnitr = zuz(deskaPolys, rHlava + 2);
      const pul = (delkaSlotu || 0) / 2;   // klíčová dírka: střed prvku je o půl drážky výš než vstupní kruh
      const vnitr2 = pul ? zuz(deskaPolys, rHlava + 2 + pul) : vnitr;
      for (const [kx, ky, jm] of kotvy) {
        const misto = najdiMisto([kx, ky], vnitr2, vz, drazka + rHlava + pul + 1, rHlava + pul + 2, jine, krok);
        if (!misto) { chyby.push(`${druh} (${jm}): mezi drážkami není volné místo – zvětšete okraj desky`); continue; }
        const x = misto.x, y = misto.y - pul;
        otv.push({ druh, x, y, d: rOtv * 2, D: rHlava * 2, jm, slot: delkaSlotu || 0 });
        jine.push({ x, y: misto.y, r: rHlava + pul });
      }
    };
    const w = ob[2] - ob[0], h = ob[3] - ob[1];
    if (m.klicove > 0) {
      const ky = ob[3] - h * 0.18;
      const kotvy = m.klicove === 1 ? [[(ob[0] + ob[2]) / 2, ky, 'nahoře']] : [[ob[0] + w * 0.2, ky, 'vlevo nahoře'], [ob[2] - w * 0.2, ky, 'vpravo nahoře']];
      umisti('Klíčová dírka', kotvy, m.klicDrik / 2, m.klicHlava / 2 + 0.3, m.klicHlava);
    }
    if (m.srouby > 0) {
      const v = 0.12;
      const kotvy = m.srouby === 1 ? [[(ob[0] + ob[2]) / 2, ob[3] - h * v, 'nahoře']]
        : m.srouby === 2 ? [[ob[0] + w * 0.06, (ob[1] + ob[3]) / 2, 'vlevo'], [ob[2] - w * 0.06, (ob[1] + ob[3]) / 2, 'vpravo']]
          : m.srouby === 3 ? [[ob[0] + w * 0.06, ob[3] - h * v, 'vlevo nahoře'], [ob[2] - w * 0.06, ob[3] - h * v, 'vpravo nahoře'], [(ob[0] + ob[2]) / 2, ob[1] + h * v, 'dole']]
            : [[ob[0] + w * 0.06, ob[3] - h * v, 'vlevo nahoře'], [ob[2] - w * 0.06, ob[3] - h * v, 'vpravo nahoře'], [ob[0] + w * 0.06, ob[1] + h * v, 'vlevo dole'], [ob[2] - w * 0.06, ob[1] + h * v, 'vpravo dole']];
      umisti('Šroub', kotvy, (m.sroubD + 0.4) / 2, (m.zapustit ? m.hlavaD + 0.4 : m.sroubD + 0.4) / 2 + (m.sloupky ? Math.max(0, m.sloupekD / 2 - m.hlavaD / 2) : 0), 0);
      for (const q of otv) if (q.druh === 'Šroub') q.D = (m.zapustit ? m.hlavaD + 0.4 : m.sroubD + 0.4);
    }
    if (m.retizek > 0) {
      const ky = ob[3] - 8;
      const kotvy = m.retizek === 1 ? [[(ob[0] + ob[2]) / 2, ky, 'nahoře']] : [[ob[0] + 10, ky, 'vlevo nahoře'], [ob[2] - 10, ky, 'vpravo nahoře']];
      umisti('Otvor pro řetízek', kotvy, m.retizekD / 2, m.retizekD / 2 + 1, 0);
    }
    return { otv, chyby };
  }

  /* ---------------- dělení na tiskové díly ---------------- */
  /** Řezy desky podle podložky: svislé (x) a vodorovné (y) polohy, posunuté mimo drážky, s ozuby rybiny. */
  function deleni(p, ob, seg, deskaPolys, o, otvory) {
    const W = ob[2] - ob[0], H = ob[3] - ob[1], t = p.tisk;
    if (t.deleni === 'ne') return { nx: 1, ny: 1, rezyX: [], rezyY: [], otoceno: false, zuby: [] };
    const okr = 5;   // rezerva na podložce
    const varianty = [[t.podlozkaX, t.podlozkaY, false], [t.podlozkaY, t.podlozkaX, true]].map(([bx, by, rot]) => {
      const nx = Math.max(1, Math.ceil((W + 0.01) / (bx - okr))), ny = Math.max(1, Math.ceil((H + 0.01) / (by - okr)));
      return { nx, ny, bx, by, rot };
    });
    const v = varianty[0].nx * varianty[0].ny <= varianty[1].nx * varianty[1].ny ? varianty[0] : varianty[1];
    if (v.nx * v.ny === 1) return { nx: 1, ny: 1, rezyX: [], rezyY: [], otoceno: false, zuby: [] };
    const vz = vzorkyTras(seg), pas = o.g / 2 + o.stena + 2;
    const optim = (a0, a1, n, osa, b) => {
      const rezy = [];
      for (let k = 1; k < n; k++) {
        const c0 = a0 + (a1 - a0) * k / n, roz = (a1 - a0) / n * 0.12;
        let nej = c0, cena = Infinity;
        for (let c = c0 - roz; c <= c0 + roz; c += 1) {
          let n1 = 0;
          for (const q of vz) if (Math.abs(q[osa] - c) < pas) n1++;
          for (const d of otvory) if (Math.abs((osa ? d.y : d.x) - c) < d.r + 4) n1 += 50;
          const cc = n1 + Math.abs(c - c0) * 0.05;
          // díl nesmí přerůst podložku
          const pred = k === 1 ? a0 : rezy[k - 2];
          if (c - pred > b - okr) continue;
          if (cc < cena) { cena = cc; nej = c; }
        }
        rezy.push(nej);
      }
      return rezy;
    };
    const rezyX = optim(ob[0], ob[2], v.nx, 0, v.bx), rezyY = optim(ob[1], ob[3], v.ny, 1, v.by);
    // ozuby rybiny: jen v plné desce mimo drážky a otvory
    const zuby = [];
    if (t.deleni === 'rybina') {
      const zuz = (() => { const co = new CL.ClipperOffset(2, SC * 0.05); co.AddPaths(deskaPolys.map(doC), CL.JoinType.jtRound, CL.EndType.etClosedPolygon); const r = new CL.Paths(); co.Execute(r, -3 * SC); return zC(r); })();
      const b1 = 9, b2 = 14, hl = 7, rozt = 40;
      const volno = (x, y) => vzdOdTras(vz, x, y) > pas + b2 / 2 + 1 && otvory.every(d => Math.hypot(d.x - x, d.y - y) > d.r + b2 / 2 + 2);
      const proRez = (c, osa, a0, a1) => {
        let i = 0;
        for (let s = a0 + rozt / 2; s < a1 - rozt / 4; s += rozt / 2) {
          const sm = i++ % 2 ? -1 : 1;
          const [x, y] = osa === 0 ? [c + sm * hl / 2, s] : [s, c + sm * hl / 2];
          const rohy = osa === 0 ? [[c, s - b2 / 2], [c, s + b2 / 2], [c + sm * hl, s - b2 / 2], [c + sm * hl, s + b2 / 2]] : [[s - b2 / 2, c], [s + b2 / 2, c], [s - b2 / 2, c + sm * hl], [s + b2 / 2, c + sm * hl]];
          if (!rohy.every(([a, b]) => bodVPoly(a, b, zuz)) || !volno(x, y)) continue;
          zuby.push({ osa, c, s, sm, b1, b2, hl });
        }
      };
      for (const c of rezyX) proRez(c, 0, ob[1], ob[3]);
      for (const c of rezyY) proRez(c, 1, ob[0], ob[2]);
    }
    return { nx: v.nx, ny: v.ny, rezyX, rezyY, otoceno: v.rot, zuby };
  }
  /** Čára řezu s ozuby (pro výkres): body podél řezu v mm. */
  function caraRezu(c, osa, zuby, ob) {
    const a0 = (osa === 0 ? ob[1] : ob[0]) - 6, a1 = (osa === 0 ? ob[3] : ob[2]) + 6;
    const z = zuby.filter(q => q.osa === osa && Math.abs(q.c - c) < 1e-9).sort((a, b) => a.s - b.s);
    const b = [[c, a0]];
    for (const q of z) b.push([c, q.s - q.b1 / 2], [c + q.sm * q.hl, q.s - q.b2 / 2], [c + q.sm * q.hl, q.s + q.b2 / 2], [c, q.s + q.b1 / 2]);
    b.push([c, a1]);
    return osa === 0 ? b : b.map(([u, v]) => [v, u]);
  }
  /** Oblast „před řezem“ (vlevo od svislého / pod vodorovným řezem) jako mnohoúhelník s ozuby. */
  function oblastRezu(c, osa, zuby, ob) {
    const BIG = 1e5, a0 = (osa === 0 ? ob[1] : ob[0]) - 500, a1 = (osa === 0 ? ob[3] : ob[2]) + 500;
    const z = zuby.filter(q => q.osa === osa && Math.abs(q.c - c) < 1e-9).sort((a, b) => a.s - b.s);
    const cesta = [[c, a0]];
    for (const q of z) {
      cesta.push([c, q.s - q.b1 / 2], [c + q.sm * q.hl, q.s - q.b2 / 2], [c + q.sm * q.hl, q.s + q.b2 / 2], [c, q.s + q.b1 / 2]);
    }
    cesta.push([c, a1]);
    if (osa === 0) return [[-BIG, a0]].concat(cesta, [[-BIG, a1]]);
    // vodorovný řez: oblast pod řezem (body podél řezu zleva doprava, obrys proti směru hodinových ručiček)
    const c2 = cesta.map(([u, v]) => [v, u]);
    return [[a0, -BIG], [a1, -BIG]].concat(c2.reverse());
  }

  /* ---------------- stavba těles ---------------- */
  const KLIC = { lip: 1.8, hlavaV: 3.2, strop: 1.4 };   // klíčová dírka: lem pod hlavou, kapsa hlavy, strop nad kapsou

  /** Postaví díly. w = manifold, tr = trasy(p, font). → {dily, pasky, znacky, otvory, kabel, deleni, deska2, cas} */
  function postav(w, p, tr) {
    const t0 = Date.now();
    const o = odvozene(p);
    const seg = tr.segmenty;
    if (!seg.length) throw new Error(tr.chyba || 'Žádná trasa – zadejte text nebo SVG.');
    const { Manifold: M, CrossSection: CS } = w;
    const casy = {}; let tc = Date.now();
    const cas = j => { const n = Date.now(); casy[j] = (casy[j] || 0) + n - tc; tc = n; };
    const smaz = [];
    const k = x => { smaz.push(x); return x; };
    const cs = polys => k(k(new CS(polys.filter(b => b.length > 2), 'NonZero')).simplify(0.004));
    const vysun = (c, z0, z1) => k(k(c.extrude(z1 - z0)).translate([0, 0, z0]));
    const kruh = (x, y, r, n) => k(k(CS.circle(r, n || Math.max(24, Math.min(96, Math.ceil(r * 8))))).translate([x, y]));
    const valec = (x, y, r, z0, z1) => vysun(kruh(x, y, r), z0, z1);
    try {
      const st = o.stena, ext = o.ext;
      const gSeg = s => (s.vule != null ? p.pasek.sirka + s.vule : o.g);
      cas('priprava');
      const drazka2 = cs(tahy2D(seg, s => gSeg(s) / 2, ext));
      const vnejsi2 = cs(tahy2D(seg, s => gSeg(s) / 2 + st, ext));
      const kab = kabely(p, seg, o);
      const plne = [], odebrat = [], lemy = [];   // lemy zámku se přidají až po vyříznutí drážky
      let deska2 = null, deskaPolys = [], Z0 = 0;
      const top = o.Ztop;

      /* --- zámek pásku: lem u horní hrany se zkosením 45° zespodu (schody po presah/3) --- */
      const zamek = (zHorni) => {
        if (!p.kanal.zamek || o.presah <= 0.05) return null;
        const n = 3, kusy = [], zf = Math.max(0.6, o.zamekV - o.presah);
        const zb = zHorni - zf - o.presah;
        for (let i = 1; i <= n; i++) {
          const vn = cs(tahy2D(seg, s => gSeg(s) / 2 - o.presah * i / n, ext));
          const prst = k(drazka2.subtract(vn));
          kusy.push(vysun(prst, zb + o.presah * (i - 1) / n, i === n ? zHorni : zb + o.presah * i / n));
        }
        return kusy;
      };

      if (p.druh === 'deska' || p.druh === 'kalibrace') {
        /* --- deska --- */
        const ob = vnejsi2.bounds();
        const okr = p.druh === 'kalibrace' ? 6 : p.deska.okraj;
        if (p.druh === 'kalibrace' || p.deska.tvar !== 'obrys') {
          const x0 = ob.min[0] - okr, y0 = ob.min[1] - okr, x1 = ob.max[0] + okr, y1 = ob.max[1] + okr;
          let r = p.druh === 'kalibrace' ? 3 : p.deska.tvar === 'zaobleny' ? Math.min(p.deska.polomer, (x1 - x0) / 2 - 0.5, (y1 - y0) / 2 - 0.5) : 0;
          r = Math.max(0, r);
          deska2 = k(k(CS.square([x1 - x0 - 2 * r, y1 - y0 - 2 * r])).translate([x0 + r, y0 + r]));
          if (r > 0) deska2 = k(deska2.offset(r, 'Round', 2, Math.max(24, Math.ceil(r * 3))));
        } else {
          const R = Math.max(0.5, p.deska.polomer);
          const uzavr = k(k(vnejsi2.offset(okr + R, 'Round', 2, 48)).offset(-R, 'Round', 2, 48));
          // jen vnější obrysy (bez děr uvnitř písmen)
          const pol = uzavr.toPolygons().map(b => b.map(q => (Array.isArray(q) ? q : [q.x, q.y]))).filter(b => plocha(b) > 0);
          deska2 = cs(pol);
        }
        deskaPolys = deska2.toPolygons().map(b => b.map(q => (Array.isArray(q) ? q : [q.x, q.y])));
        const T = o.T;
        plne.push(vysun(deska2, 0, T));
        if (p.druh === 'kalibrace' || p.deska.styl === 'steny') plne.push(vysun(k(vnejsi2.subtract(drazka2)), T - 0.01, top));
        else odebrat.push(vysun(drazka2, o.z0, top + 1));
        const lem = zamek(top); if (lem) lemy.push(...lem);
        // popisky vůlí kalibrace (vyryté do horní plochy desky)
        if (p.druh === 'kalibrace') {
          const cary = [];
          for (const s of seg) {
            const b = s.body, dole = b.reduce((m, q) => (q[1] < m[1] ? q : m), b[0]);
            const txt = s.oblouk ? 'R' + fmt(s.oblouk, 0) : (s.vule >= 0 ? '+' : '-') + fmt(Math.abs(s.vule), 2);
            const vys = 4.5, sir = txt.length * vys * 0.75;
            const ys = s.oblouk ? b[Math.floor(b.length / 2)][1] + s.oblouk * 0.35 : dole[1] - p.kanal.rezerva - 2 - vys - gSeg(s) / 2 - st;
            for (const c of NT.popisek(txt, vys, (s.oblouk ? 0 : dole[0]) - sir / 2, ys)) cary.push(c);
          }
          odebrat.push(vysun(cs(cary2D(cary, 0.45)), T - 0.6, T + 0.01));
        }
      } else {
        /* --- samostatné kanály (i na sloupcích) --- */
        const zDno = p.druh === 'sloupky' ? p.montaz.sloupekV : 0;
        plne.push(vysun(vnejsi2, zDno, top));
        odebrat.push(vysun(drazka2, o.z0, top + 1));
        const lem = zamek(top); if (lem) lemy.push(...lem);
      }

      /* --- otvory pro kabel (skrz dno drážky) --- */
      for (const d of kab.diry) odebrat.push(valec(d.x, d.y, d.d / 2 + 0.1, -1, o.z0 + 0.01));

      /* --- kabelový kanál na zádech desky --- */
      let vyvod = null;
      if (p.druh === 'deska' && p.kabel.kanal && kab.diry.length) {
        const ob = NT.obalTahu(deskaPolys);
        vyvod = vyvodKabelu(p, kab, ob);
        const cary = kab.trasa.slice();
        if (vyvod) cary.push(vyvod);
        if (cary.length) odebrat.push(vysun(cs(cary2D(cary, p.kabel.kanalSirka / 2)), -1, p.kabel.kanalHloubka));
      }

      /* --- montáž na desce --- */
      cas('kanal a otvory');
      const mont = montaz(p, seg, deskaPolys, o, kab);
      cas('montaz');
      const T = o.T;
      for (const q of mont.otv) {
        if (q.druh === 'Šroub') {
          odebrat.push(valec(q.x, q.y, q.d / 2, -1, top + 1));
          if (p.montaz.zapustit) {
            // zápustná hlava 90°: kužel od horní plochy desky; tenká deska → nálitek
            const hk = (q.D - q.d) / 2, potreba = hk + 1;
            let zTop = T;
            if (T < potreba) { plne.push(valec(q.x, q.y, q.D / 2 + 2.5, T - 0.01, potreba)); zTop = potreba; }
            const kuzel = k(k(k(CS.circle(q.D / 2, 64)).extrude(hk + 0.01, 0, 0, [q.d / q.D, q.d / q.D])).rotate([180, 0, 0])).translate([q.x, q.y, zTop + 0.005]);
            odebrat.push(k(kuzel));
            odebrat.push(valec(q.x, q.y, q.D / 2, zTop, zTop + 50));
          }
        } else if (q.druh === 'Klíčová dírka') {
          const potreba = KLIC.lip + KLIC.hlavaV + KLIC.strop;
          if (T < potreba) plne.push(vysun(k(k(CS.hull([kruh(q.x, q.y, q.D / 2), kruh(q.x, q.y + q.slot, q.D / 2)])).offset(3, 'Round', 2, 48)), T - 0.01, potreba));
          const uzky = k(k(CS.square([q.d, q.slot])).translate([q.x - q.d / 2, q.y]));
          const siroky = k(k(CS.square([q.D, q.slot])).translate([q.x - q.D / 2, q.y]));
          const vstup = kruh(q.x, q.y, q.D / 2);
          const horni = kruh(q.x, q.y + q.slot, q.D / 2);
          const horniU = kruh(q.x, q.y + q.slot, q.d / 2);
          odebrat.push(vysun(k(k(vstup.add(uzky)).add(horniU)), -1, KLIC.lip + 0.01));
          odebrat.push(vysun(k(k(vstup.add(siroky)).add(horni)), KLIC.lip, KLIC.lip + KLIC.hlavaV));
        } else {
          odebrat.push(valec(q.x, q.y, q.d / 2, -1, top + 1));
        }
      }

      /* --- sloupky pod kanály (druh sloupky) --- */
      const sloupky = [];
      if (p.druh === 'sloupky') {
        const rS = Math.min(p.montaz.sloupekD, o.g + 2 * st) / 2;
        for (const s of seg) {
          const b = NT.prevzorkuj(s.body, 1, s.uzavrena), L = s.delka;
          const n = Math.max(2, Math.round(L / p.montaz.rozestup) + 1);
          for (let i = 0; i < n; i++) {
            let idx = Math.round((s.uzavrena ? i / n : 0.1 + 0.8 * i / (n - 1)) * (b.length - 1));
            // mimo otvory pro kabel
            for (let pok = 0; pok < 40 && kab.diry.some(d => Math.hypot(d.x - b[idx][0], d.y - b[idx][1]) < d.d / 2 + rS + 1); pok++) idx = Math.min(b.length - 1, idx + 2);
            const [x, y] = b[idx];
            if (sloupky.some(q => Math.hypot(q.x - x, q.y - y) < 2 * rS + 4)) continue;
            sloupky.push({ x, y, r: rS });
            plne.push(valec(x, y, rS, 0, p.montaz.sloupekV + 0.01));
            odebrat.push(valec(x, y, p.montaz.pilot / 2, -1, p.montaz.sloupekV + Math.max(0, p.kanal.dno - 0.8)));
          }
        }
      }

      cas('2d a vysunuti');
      let telo = k(M.union(plne));
      if (odebrat.length) telo = k(M.difference([telo, ...odebrat]));
      if (lemy.length) telo = k(M.union([telo, ...lemy]));
      cas('booleany');

      /* --- dělení na tiskové díly --- */
      const obal = (() => { const b = telo.boundingBox(); return [b.min[0], b.min[1], b.max[0], b.max[1]]; })();
      const otvProDeleni = mont.otv.map(q => ({ x: q.x, y: q.y, r: q.D / 2 + (q.slot || 0) })).concat(kab.diry.map(d => ({ x: d.x, y: d.y, r: d.d / 2 })));
      const del = p.druh === 'deska' ? deleni(p, obal, seg, deskaPolys, o, otvProDeleni) : { nx: 1, ny: 1, rezyX: [], rezyY: [], zuby: [] };
      let kusy = [];
      const vse = k(CS.square([1e5, 1e5], true));
      const pas = (L, i) => { let a = i < L.length ? L[i] : vse; if (i > 0) a = k(a.subtract(L[i - 1])); return a; };
      /** Rozřízne těleso podle řezů (oblasti s ozuby), každá buňka = díl. */
      const rozrez = (m, d, pref) => {
        const lx = d.rezyX.map(c => cs([oblastRezu(c, 0, d.zuby, obal)]));
        const ly = d.rezyY.map(c => cs([oblastRezu(c, 1, d.zuby, obal)]));
        const v = p.tisk.vuleSpoje / 2, out = [];
        for (let j = 0; j < d.ny; j++) for (let i = 0; i < d.nx; i++) {
          let obl = k(pas(lx, i).intersect(pas(ly, j)));
          if (v > 0) obl = k(obl.offset(-v, 'Miter', 2));
          const kus = k(m.intersect(vysun(obl, -5, top + 60)));
          if (kus.isEmpty() || kus.volume() < 1) continue;
          // buňka může mít víc oddělených kusů (výběžek desky za řezem) – každý zvlášť, třísky pryč
          const jm = pref + String.fromCharCode(65 + j) + (i + 1);
          const komp = kus.decompose().map(k).filter(x => x.volume() > 5).sort((a, b) => b.volume() - a.volume());
          if (komp.length <= 1) { if (komp.length) out.push({ m: komp[0], jm, i, j }); continue; }
          komp.forEach((x, ci) => out.push({ m: x, jm: jm + 'abcdefgh'[ci], i, j }));
        }
        return out;
      };
      if (p.druh === 'deska') {
        kusy = del.nx * del.ny > 1 ? rozrez(telo, del, '') : [{ m: telo, jm: '', i: 0, j: 0 }];
      } else if (p.druh === 'kalibrace') kusy = [{ m: telo, jm: '', i: 0, j: 0 }];
      else {
        // samostatné kanály: každé souvislé těleso zvlášť; přerostlé rovně rozříznout
        const komp = telo.decompose().map(k).filter(x => x.volume() > 1);
        komp.sort((a, b) => a.boundingBox().min[0] - b.boundingBox().min[0]);
        let delKanalu = { nx: 1, ny: 1, rezyX: [], rezyY: [], zuby: [] };
        komp.forEach((m, ci) => {
          const bb = m.boundingBox(), ob = [bb.min[0], bb.min[1], bb.max[0], bb.max[1]];
          const pref = komp.length > 1 ? String(ci + 1) : '';
          const dk = p.tisk.deleni === 'ne' ? { nx: 1, ny: 1 } : deleni(Object.assign({}, p, { tisk: Object.assign({}, p.tisk, { deleni: 'rovne' }) }), ob, seg, [], o, otvProDeleni);
          if (dk.nx * dk.ny > 1) { delKanalu = { nx: Math.max(delKanalu.nx, dk.nx), ny: Math.max(delKanalu.ny, dk.ny), rezyX: delKanalu.rezyX.concat(dk.rezyX), rezyY: delKanalu.rezyY.concat(dk.rezyY), zuby: [], otoceno: dk.otoceno }; kusy.push(...rozrez(m, Object.assign({}, dk, { zuby: [] }), pref + '-')); }
          else kusy.push({ m, jm: pref, i: ci, j: 0 });
        });
        Object.assign(del, delKanalu);
      }
      cas('deleni');
      /* --- čísla dílů vyrytá na zádech (zrcadlově, aby se četla zezadu) --- */
      if (p.tisk.cislovat && kusy.length > 1 && (p.druh === 'deska')) {
        kusy = kusy.map(q => {
          const b = q.m.boundingBox(), cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2;
          const kanal = kab.trasa.concat(vyvod ? [vyvod] : []);
          const dKanal = (x, y) => Math.min(Infinity, ...kanal.map(([a, c]) => { const dx = c[0] - a[0], dy = c[1] - a[1], l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)); return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y); }));
          const sx = b.max[0] - b.min[0], sy = b.max[1] - b.min[1];
          for (const vys of [8, 5, 3.5]) {
            const sir = q.jm.length * vys * 0.8;
            // volné místo na zádech: mimo kabelový kanál, otvory a kraj dílu
            const kandidati = [];
            for (let dy = -sy / 2; dy <= sy / 2; dy += Math.max(2, sy / 30)) for (let dx = -sx / 2; dx <= sx / 2; dx += Math.max(2, sx / 30)) kandidati.push([cx + dx, cy + dy, Math.hypot(dx, dy)]);
            kandidati.sort((a, c) => a[2] - c[2]);
            for (const [x, y] of kandidati) {
              const rohy = [[x - sir / 2 - 2, y - vys / 2 - 2], [x + sir / 2 + 2, y - vys / 2 - 2], [x - sir / 2 - 2, y + vys / 2 + 2], [x + sir / 2 + 2, y + vys / 2 + 2]];
              const uvnitr = rohy.every(([a, c]) => a > b.min[0] + 3 && a < b.max[0] - 3 && c > b.min[1] + 3 && c < b.max[1] - 3 && bodVPoly(a, c, deskaPolys));
              if (!uvnitr) continue;
              if (dKanal(x, y) < p.kabel.kanalSirka / 2 + sir / 2 + 3) continue;
              if (otvProDeleni.some(d => Math.hypot(d.x - x, d.y - y) < d.r + sir / 2 + 3)) continue;
              // jen na vlastním dílu: řez těsně nad zády musí bod obsahovat
              const cary = NT.popisek(q.jm, vys, x - sir / 2, y - vys / 2, 'hsans', true);
              const ryha = vysun(cs(cary2D(cary, vys > 4 ? 0.5 : 0.35)), -1, 0.6);
              const nove = k(q.m.subtract(ryha));
              if (q.m.volume() - nove.volume() < ryha.volume() * 0.6 / 1.6 * 0.98) continue;   // rýha (aspoň zčásti) mimo díl
              return Object.assign(q, { m: nove, cislo: [x, y] });
            }
          }
          return q;
        });
      }

      /* --- síť pro náhled a export --- */
      const sit = (m0, jmeno, nazev, barva, otocit) => {
        const m = k(m0.simplify(1e-3));
        const stt = m.status();
        if (stt !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${stt}`);
        if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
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
        for (let t = 0; t < tv.length; t += 3) { const a = novy[tv[t]], b = novy[tv[t + 1]], c = novy[tv[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
        let poz = new Float32Array(poz0), ix = new Uint32Array(idx);
        if (!kontrolaHran(ix)) {
          poz = new Float32Array(vp.length / np * 3);
          for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
          ix = new Uint32Array(tv);
        }
        const bb = m.boundingBox();
        return { jmeno, nazev, poz, idx: ix, objem: m.volume(), barva, otocit, obal: [bb.min[0], bb.min[1], bb.min[2], bb.max[0], bb.max[1], bb.max[2]], teles: m.decompose().map(k).length };
      };
      const hl = (p.nazev || 'Nápis').trim() || 'Nápis';
      const barvaDilu = p.druh === 'kalibrace' ? '#8a96a8' : '#e9edf2';
      const dily = kusy.map((q, i) => {
        const nazev = p.druh === 'kalibrace' ? 'Kalibrační vzorek' : kusy.length > 1 ? (p.druh === 'deska' ? `Díl ${q.jm}` : `Kanál ${q.jm}`) : hl;
        const d = sit(q.m, 'dil_' + (q.jm || 1), nazev, barvaDilu, p.druh === 'sloupky');
        d.jm = q.jm; d.cislo = q.cislo || null;
        return d;
      });
      // distanční sloupky jako samostatné díly (deska + šrouby)
      if (p.druh === 'deska' && p.montaz.sloupky && p.montaz.srouby > 0) {
        const n = mont.otv.filter(q => q.druh === 'Šroub').length;
        if (n) {
          const rv = p.montaz.sloupekD / 2;
          const sl = k(k(kruh(0, 0, rv, 64).subtract(kruh(0, 0, (p.montaz.sroubD + 0.4) / 2, 48))).extrude(p.montaz.sloupekV));
          const d = sit(sl, 'sloupek', `Distanční sloupek (${n}×)`, '#9aa6b8', false);
          d.kusu = n; d.sloupek = true;
          dily.push(d);
        }
      }

      cas('site');
      /* --- pásek pro náhled (svítící), značky kritických míst --- */
      const pasky = seg.map(s => ({ body: s.body, uzavrena: s.uzavrena, z0: o.z0, z1: o.z0 + p.pasek.vyska, sirka: p.pasek.sirka, R: s.R, cislo: s.cislo }));
      return {
        dily, pasky, kabel: kab, vyvod, otvory: mont.otv, chybyMontaze: mont.chyby, deleni: del, deskaPolys, sloupky, obal,
        vnejsiPolys: vnejsi2.toPolygons().map(b => b.map(q => (Array.isArray(q) ? q : [q.x, q.y]))),
        drazkaPolys: drazka2.toPolygons().map(b => b.map(q => (Array.isArray(q) ? q : [q.x, q.y]))),
        cas: Date.now() - t0, casy,
      };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }
  /** Rychlá kontrola, že každá hrana sítě má právě dva protilehlé trojúhelníky. */
  function kontrolaHran(ix) {
    const m = new Map();
    for (let t = 0; t < ix.length; t += 3) for (let e = 0; e < 3; e++) {
      const kl = ix[t + e] + ',' + ix[t + (e + 1) % 3];
      m.set(kl, (m.get(kl) || 0) + 1);
    }
    for (const [kl, v] of m) {
      if (v !== 1) return false;
      const [a, b] = kl.split(',');
      if (m.get(b + ',' + a) !== 1) return false;
    }
    return true;
  }

  /* ---------------- kontroly ---------------- */
  function kontroly(p, tr) {
    const H = [], o = odvozene(p), ps = p.pasek;
    if (tr.chyba) H.push({ uroven: tr.chyba === 'Písmo se načítá…' ? 'info' : 'chyba', text: tr.chyba, pole: p.zdroj === 'svg' ? 'svg' : 'text' });
    if (!tr.chyba && !tr.segmenty.length) H.push({ uroven: 'chyba', text: 'Nápis nemá žádnou trasu pro pásek – zadejte text (nebo jsou všechny tahy kratší než jeden úsek pásku).', pole: 'text' });
    if (tr.chybi && tr.chybi.length) H.push({ uroven: 'varovani', text: `Jednotahové písmo nemá znaky: ${tr.chybi.join(' ')} – nahrazeny „?“.`, pole: 'text' });
    if (tr.vynechano && tr.vynechano.length) H.push({ uroven: 'info', text: `Vynecháno ${tr.vynechano.length} krátkých tahů (tečky, čárky) – nevejde se do nich ani jeden úsek pásku ${fmt(ps.krok)} mm + koncovky.`, pole: 'trasa.kratke' });
    if (p.druh !== 'kalibrace' && tr.segmenty.length) {
      const pod = tr.segmenty.filter(s => strih(p, s).n === 0);
      if (pod.length) H.push({ uroven: 'varovani', text: `${pod.length} tahů je kratších než jeden úsek pásku (${fmt(ps.krok)} mm + 2 × koncovka) – zůstanou bez pásku.`, pole: 'trasa.kratke', oprava: { text: 'vynechat je', pole: 'trasa.kratke', hodnota: 'vynechat' } });
      // poloměr ohybu
      const kr = tr.rozbor.kriticke;
      if (kr.length) {
        const minR = Math.min(...kr.map(x => x.R));
        const f = Math.min(3, ps.rmin / Math.max(0.5, minR));
        const zdroj = p.zdroj === 'svg' ? 'svgRozmer' : 'vyska';
        H.push({ uroven: 'varovani', pole: zdroj,
          text: `${kr.length} ${kr.length === 1 ? 'místo' : kr.length < 5 ? 'místa' : 'míst'} s ohybem pod min. poloměrem pásku R ${fmt(ps.rmin)} mm (nejmenší R ${fmt(minR)} mm, v náhledu červeně). Pásek tam zalomí nebo vyskočí – zvětšete nápis, zvolte tenčí pásek, nebo ho v tom místě přerušte.`,
          oprava: f > 1.05 && p.druh !== 'kalibrace' ? { text: `zvětšit na ${fmt(p[zdroj] * Math.min(f, 2), 0)} mm`, pole: zdroj, hodnota: Math.round(p[zdroj] * Math.min(f, 2)) } : undefined });
      }
      const bl = tr.rozbor.blizko;
      if (bl.length) H.push({ uroven: 'varovani', pole: 'kanal.stena', text: `${bl.length}× vedou tahy souběžně blíž než drážka + 0,8 mm – stěna mezi drážkami vyjde tenká nebo se drážky slijí (oranžově v náhledu). Zvětšete nápis, proklad písmen nebo zmenšete vůli.` });
      if (tr.rozbor.dotyk.length) H.push({ uroven: 'info', text: `${tr.rozbor.dotyk.length}× končí tah u jiného tahu (T-spoj) – drážky se tam spojí, pásek končí koncovkou těsně u sousedního.` });
      if (tr.rozbor.krizeni.length) H.push({ uroven: 'info', text: `${tr.rozbor.krizeni.length}× se tahy kříží – drážky se protnou; jeden z pásků v křížení končí (nebo pásek přejede přes druhý a drážka se tam musí prohloubit).` });
    }
    if (ps.rmin > 60 && p.druh !== 'kalibrace') H.push({ uroven: 'info', text: `Pásek ${PASKY[ps.typ] ? PASKY[ps.typ].nazev : ''} se ohýbá hlavně kolmo k desce – v rovině nápisu snese jen velké oblouky (R ≥ ${fmt(ps.rmin)} mm). Na písmo použijte pásek s bočním ohybem.`, pole: 'pasek.typ' });
    if (o.H < 4) H.push({ uroven: 'varovani', pole: 'kanal.vycnivani', text: `Drážka je mělká (${fmt(o.H)} mm) – pásek drží jen lepidlem${p.kanal.zamek ? ' a zámkem' : ''}. Zmenšete vyčnívání.` });
    if (o.vycnivani < 0) H.push({ uroven: 'info', pole: 'kanal.vycnivani', text: `Pásek je zapuštěný ${fmt(-o.vycnivani)} mm pod hranou drážky – svit bude užší a stěny ho zastíní při pohledu z boku.` });
    if (p.kanal.stena < 1.2) H.push({ uroven: 'varovani', pole: 'kanal.stena', text: `Stěna drážky ${fmt(p.kanal.stena)} mm je tenká (méně než 3 perimetry 0,4 mm) – může se ulomit při zatlačování pásku.` });
    if (p.kanal.vule < 0) H.push({ uroven: 'info', pole: 'kanal.vule', text: 'Záporná vůle = pásek se do drážky lisuje (silikon to snese, ale hůř se vyměňuje). Ověřte na kalibračním vzorku.' });
    if (p.kanal.zamek && o.presah < p.kanal.presah - 1e-9) H.push({ uroven: 'info', pole: 'kanal.presah', text: `Přesah zámku zmenšen na ${fmt(o.presah, 2)} mm (drážka je úzká).` });
    if (p.druh === 'deska') {
      const T = o.T;
      if (p.kabel.kanal && o.diraKabelu && T - p.kabel.kanalHloubka < 1.2) H.push({ uroven: 'varovani', pole: 'kabel.kanalHloubka', text: `Pod kabelovým kanálem zbude jen ${fmt(T - p.kabel.kanalHloubka)} mm desky – zvětšete tloušťku desky nebo zmenšete hloubku kanálu.`, oprava: { text: `kanál ${fmt(Math.max(0.6, T - 1.2))} mm`, pole: 'kabel.kanalHloubka', hodnota: Math.max(0.6, Math.round((T - 1.2) * 10) / 10) } });
      if (p.kabel.prumer > o.g + 2 * o.stena) H.push({ uroven: 'info', pole: 'kabel.prumer', text: 'Otvor pro kabel je širší než kanál se stěnami – prořízne se jen deskou, stěny zůstanou.' });
      if (p.montaz.klicove > 0 && T < KLIC.lip + KLIC.hlavaV + KLIC.strop) H.push({ uroven: 'info', text: `Klíčová dírka potřebuje ${fmt(KLIC.lip + KLIC.hlavaV + KLIC.strop)} mm materiálu – kolem ní je na líci nálitek.`, pole: 'deska.tloustka' });
      if (p.montaz.srouby > 0 && p.montaz.zapustit && T < (p.montaz.hlavaD - p.montaz.sroubD) / 2 + 1) H.push({ uroven: 'info', text: 'Zápustná hlava šroubu je hlubší než deska – kolem otvoru je nálitek.', pole: 'deska.tloustka' });
      if (p.montaz.zapustit && p.montaz.hlavaD <= p.montaz.sroubD + 0.5) H.push({ uroven: 'chyba', text: 'Hlava šroubu musí být širší než dřík.', pole: 'montaz.hlavaD' });
      if (p.montaz.klicHlava <= p.montaz.klicDrik + 1) H.push({ uroven: 'chyba', text: 'Klíčová dírka: hlava šroubu musí být aspoň o 1 mm širší než dřík.', pole: 'montaz.klicHlava' });
    }
    if (p.druh === 'sloupky') {
      if (o.g > 14) H.push({ uroven: 'varovani', pole: 'pasek.sirka', text: `Kanál se tiskne drážkou dolů – dno přemosťuje ${fmt(o.g)} mm; nad 14 mm můžou mosty prověšet.` });
      if (p.montaz.pilot >= Math.min(p.montaz.sloupekD, o.g + 2 * o.stena) - 1.6) H.push({ uroven: 'chyba', pole: 'montaz.pilot', text: 'Otvor ve sloupku je moc široký – sloupek má průměr nejvýš šířku kanálu.' });
    }
    if (p.druh === 'kanaly' && p.kabel.diry === 'zadne') H.push({ uroven: 'info', text: 'Bez otvorů pro kabel – vodiče povedou nad deskou podél kanálu.', pole: 'kabel.diry' });
    // napájení
    if (p.druh !== 'kalibrace' && tr.segmenty.length) {
      const e = napajeni(p, tr.segmenty);
      if (e.retez && e.L * 1000 > ps.maxDelka) H.push({ uroven: 'varovani', pole: 'napajeni.zapojeni', text: `Pásek celkem ${fmt(e.L, 2)} m je delší než ${fmt(e.Lmax, 1)} m z jednoho konce – napájejte z obou konců nebo zapojte kusy paralelně.`, oprava: { text: 'paralelně', pole: 'napajeni.zapojeni', hodnota: 'paralelne' } });
      const dU = (e.dUjeden + e.dUkabel) / e.U * 100;
      if (dU > 10) H.push({ uroven: 'varovani', pole: 'napajeni.kabelPrurez', text: `Úbytek napětí ≈ ${fmt(dU, 0)} % (pásek ${fmt(e.dUjeden, 2)} V + přívod ${fmt(e.dUkabel, 2)} V) – konec bude tmavší. Silnější přívod (≥ ${fmt(e.kabelPrurezMin, 2)} mm²) nebo napájení z obou konců.` });
      if (p.napajeni.rezerva < 10) H.push({ uroven: 'info', pole: 'napajeni.rezerva', text: 'Zdroj bez rezervy běží na hraně – doporučuje se aspoň 20 %.' });
    }
    const up = upravyPasku(p);
    if (up.length) H.push({ uroven: 'info', pole: 'pasek.typ', text: `Pásek upravený proti databázi (${up.join(', ')}) – platí zadané hodnoty.` });
    H.push({ uroven: 'info', text: `Rozměry pásků jsou typické (stav ${DATUM_DB}) – ověřte měřením a podle listu svého pásku, drážku na kalibračním vzorku.` });
    return H;
  }
  /** Kontroly hotového modelu: podložka, převisy, montáž. */
  function kontrolyModelu(p, model, tiskDily) {
    const H = [];
    for (const c of model.chybyMontaze) H.push({ uroven: 'chyba', text: c, pole: 'deska.okraj', oprava: { text: 'okraj +10 mm', pole: 'deska.okraj', hodnota: Math.min(200, p.deska.okraj + 10) } });
    const bx = p.tisk.podlozkaX, by = p.tisk.podlozkaY;
    for (const d of model.dily) {
      const sx = d.obal[3] - d.obal[0], sy = d.obal[4] - d.obal[1];
      const vejde = (sx <= bx && sy <= by) || (sx <= by && sy <= bx);
      if (!vejde) H.push({ uroven: 'chyba', pole: 'tisk.deleni', text: `${d.nazev} (${fmt(sx, 0)} × ${fmt(sy, 0)} mm) je větší než podložka ${fmt(bx, 0)} × ${fmt(by, 0)} mm.`,
        oprava: p.tisk.deleni === 'ne' ? { text: 'rozdělit (rybina)', pole: 'tisk.deleni', hodnota: 'rybina' } : undefined });
      if (d.teles > 1 && !d.sloupek) H.push({ uroven: 'varovani', text: `${d.nazev}: díl se rozpadá na ${d.teles} samostatná tělesa.` });
    }
    for (const d of tiskDily) {
      const r = G3D.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 4) H.push({ uroven: 'varovani', pole: 'tisk.uhel', text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° ${fmt(r.previs, 0)} mm² – v tiskové poloze by potřeboval podpory.` });
      if (r.most > 1) H.push({ uroven: 'info', text: `${d.nazev}: vodorovné stropy ${fmt(r.most, 0)} mm² (${p.druh === 'sloupky' ? 'dno drážky' : 'kabelový kanál, kapsy klíčových dírek'}) – tiskárna je přemostí.` });
    }
    if (model.deleni && model.deleni.nx * model.deleni.ny > 1) H.push({ uroven: 'info', text: `Rozděleno na ${model.dily.filter(d => !d.sloupek).length} dílů (${model.deleni.nx} × ${model.deleni.ny}${model.deleni.otoceno ? ', na podložce otočené o 90°' : ''})${model.deleni.zuby.length ? `, ${model.deleni.zuby.length} ozubů rybiny` : ''} – díly slepte, čísla jsou vyrytá na zádech.` });
    return H;
  }

  /* ---------------- tisková poloha, kusovník ---------------- */
  /** Díly na podložku: díly přerůstající podložku otočit o 90° (deleni.otoceno). */
  function tiskoveRozlozeni(p, model) {
    const dily = [];
    for (const d of model.dily) {
      let q = d;
      if (model.deleni && model.deleni.otoceno && !d.sloupek) {
        const P = new Float32Array(d.poz.length);
        for (let i = 0; i < P.length; i += 3) { P[i] = -d.poz[i + 1]; P[i + 1] = d.poz[i]; P[i + 2] = d.poz[i + 2]; }
        q = Object.assign({}, d, { poz: P });
      }
      const n = d.kusu || 1;
      for (let i = 0; i < Math.min(n, 4); i++) dily.push(Object.assign({}, q, { nazev: n > 1 ? `${d.nazev.replace(/ \(\d+×\)$/, '')} ${i + 1}` : q.nazev }));
    }
    return G3D.tiskoveRozlozeni(dily, p.tisk.kusu, 6, Math.max(p.tisk.podlozkaX, 120));
  }
  function kusovnik(p, tr, model) {
    const r = [], mat = MATERIALY[p.tisk.material];
    if (model) for (const d of model.dily) {
      const sx = d.obal[3] - d.obal[0], sy = d.obal[4] - d.obal[1], sz = d.obal[5] - d.obal[2];
      r.push({ polozka: d.nazev, ks: (d.kusu || 1) * p.tisk.kusu, pozn: `${fmt(sx, 0)} × ${fmt(sy, 0)} × ${fmt(sz, 1)} mm · ${fmt(d.objem / 1000 * mat.hustota, 0)} g ${mat.nazev}`, druh: 'tisk' });
    }
    if (p.druh !== 'kalibrace') {
      const e = napajeni(p, tr.segmenty);
      const ps = p.pasek;
      r.push({ polozka: `LED Neon Flex ${PASKY[ps.typ] && ps.typ !== 'vlastni' ? PASKY[ps.typ].nazev : `${fmt(ps.sirka)} × ${fmt(ps.vyska)} mm, ${fmt(ps.napeti, 0)} V`}`, ks: e.kusu, pozn: `celkem ${fmt(e.L, 2)} m svítící délky (${e.radky.reduce((a, x) => a + x.n, 0)} úseků po ${fmt(ps.krok)} mm), kupte s rezervou`, druh: 'el' });
      r.push({ polozka: 'Koncovky / záslepky pásku', ks: e.kusu * 2, pozn: 'napájecí s kabelem + slepé, silikonové lepidlo', druh: 'el' });
      if (model && model.kabel && model.kabel.trasa.length) r.push({ polozka: 'Propojovací kabel 2 × 0,5 mm²', ks: 1, pozn: `≈ ${fmt((model.kabel.delka + 60 * e.kusu) / 1000, 2)} m mezi kusy (s rezervou na pájení)`, druh: 'el' });
      r.push({ polozka: `Napájecí zdroj ${fmt(e.U, 0)} V`, ks: 1, pozn: `≥ ${fmt(e.zdroj, 0)} W (příkon ${fmt(e.P, 1)} W + ${fmt(p.napajeni.rezerva, 0)} % rezerva)`, druh: 'el' });
      r.push({ polozka: `Přívodní kabel ${fmt(p.napajeni.kabelPrurez, 2)} mm²`, ks: 1, pozn: `${fmt(p.napajeni.kabelDelka, 1)} m`, druh: 'el' });
    }
    if (model) {
      const sr = model.otvory.filter(q => q.druh === 'Šroub').length, kl = model.otvory.filter(q => q.druh === 'Klíčová dírka').length;
      if (sr) r.push({ polozka: `Šroub ${p.montaz.zapustit ? 'se zápustnou hlavou' : ''} Ø ${fmt(p.montaz.sroubD)} mm + hmoždinka`, ks: sr, pozn: p.montaz.sloupky ? `délka ≥ ${fmt(model.dily[0].obal[5] + p.montaz.sloupekV + 25, 0)} mm (deska + sloupek + zeď)` : 'do zdi', druh: 'mont' });
      if (kl) r.push({ polozka: `Šroub s půlkulatou hlavou Ø ${fmt(p.montaz.klicDrik - 0.3)} (hlava ≤ ${fmt(p.montaz.klicHlava - 0.4)}) + hmoždinka`, ks: kl, pozn: `hlavu nechat ${fmt(KLIC.lip + 0.5)} mm nad zdí`, druh: 'mont' });
      if (model.sloupky && model.sloupky.length) r.push({ polozka: `Vrut Ø ${fmt(p.montaz.pilot + 0.8)} mm do sloupků`, ks: model.sloupky.length, pozn: 'zezadu přes desku / akrylát', druh: 'mont' });
    }
    return r;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const z = p.druh === 'kalibrace' ? '' : p.zdroj === 'svg' ? 'SVG' : `„${String(p.text).split('\n')[0].slice(0, 20)}“`;
    return `${NAZVY.druh[p.druh]} ${z} · ${p.zdroj === 'svg' ? fmt(p.svgRozmer, 0) : fmt(p.vyska, 0)} mm · pásek ${fmt(p.pasek.sirka)} × ${fmt(p.pasek.vyska)} ${fmt(p.pasek.napeti, 0)} V`;
  }
  const ulozProjekt = p => G3D.projektJson('neon_napisy', p);
  const nactiProjekt = text => G3D.nactiProjektJson(text, 'neon_napisy', normalizuj, 'Světelné nápisy');

  const API = {
    DATUM_DB, PASKY, MATERIALY, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, SVG_SRDCE, ZDROJE_W, KLIC,
    normalizuj, predvolba, nastavPasek, upravyPasku, odvozene, trasy, strih, napajeni, kabely, montaz, deleni, oblastRezu, caraRezu,
    postav, kontroly, kontrolyModelu, tiskoveRozlozeni, kusovnik, popis, ulozProjekt, nactiProjekt, fmt, tahy2D, kontrolaHran, plocha,
    vezmi: G3D.vezmi, poloz: G3D.poloz, kopie: G3D.kopie,
  };
  if (uzel) module.exports = API; else window.NEON = API;
})();
