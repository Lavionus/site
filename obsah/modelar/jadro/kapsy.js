/* Modelář 3D – kapsy na kupované díly, hotové otvory a vyrytý popisek (doplňuje katalog M.DILY; bez DOM, jde ve
   workeru i v node):
   kapsa    – díra podle výrobku (M.VYROBKY: magnety, ložiska, matice, tyčky, baterie, konektory, vypínače, zásuvky)
              nebo vlastní rozměr. Povrch tělesa je rovina z = 0, kapsa jde dolů.
   popisek  – text ze šablony („{nazev} {D}“) vyrytý do plochy; rovina z = 0 je povrch. Obrysy písma dodává hlavní
              vlákno (worker písma nenačítá): M.aktualizujPopisky(dok) je po každé změně dopočítá.
   M.osyNaPlose(normala, uhel), M.dilNaPlose(druh, param, misto, prepis, dok) → díl posazený na plochu. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const PI = Math.PI, ST = PI / 180, r6 = x => { const r = Math.round(x * 1e6) / 1e6; return r === 0 ? 0 : r; };
  function sklad() {
    const v = [];
    const s = o => { v.push(o); return o; };
    s.konec = m => { for (const o of v) if (o !== m && o.delete) { try { o.delete(); } catch (e) { /* už smazaný */ } } return m; };
    return s;
  }
  const mm = (klic, popis, min, max, krok, jen) => Object.assign({ klic, popis, jednotka: 'mm', min, max, krok }, jen ? { jen } : {});

  // ------------------------------------------------------------ katalog výrobků
  /* id → {skupina, nazev, tvar 'kruh' | 'obdelnik' | 'sestihran', d (průměr / rozměr klíče), a × b, r (rohy), h (hloubka kapsy;
     0 = otvor skrz stěnu), hridel (ložisko), delka (válcový díl, který jde položit), srouby [[x, y]…] + ds, tesne}.
     Rozměry jsou jmenovité (bez vůle). U konektorů a vypínačů jde o obvyklý montážní otvor – kusy se liší. */
  const V = {};
  const pridej = (skupina, id, nazev, z) => { V[id] = Object.assign({ skupina, nazev }, z); };
  for (const [d, h] of [[5, 2], [6, 2], [6, 3], [8, 2], [8, 3], [10, 2], [10, 3], [10, 5], [12, 3], [15, 3], [20, 3]]) pridej('magnet', `magnet${d}x${h}`, `Magnet ⌀ ${d} × ${h}`, { tvar: 'kruh', d, h });
  for (const [a, b, h] of [[10, 5, 2], [20, 10, 2]]) pridej('magnet', `magnet${a}x${b}x${h}`, `Magnet ${a} × ${b} × ${h}`, { tvar: 'obdelnik', a, b, r: 0, h });
  for (const [c, d, h, hridel] of [['608', 22, 7, 8], ['625', 16, 5, 5], ['623', 10, 4, 3], ['624', 13, 5, 4], ['626', 19, 6, 6], ['688', 16, 5, 8], ['6000', 26, 8, 10], ['6001', 28, 8, 12], ['6200', 30, 9, 10]])
    pridej('lozisko', 'lozisko' + c, `Ložisko ${c} (${d} × ${h}, hřídel ${hridel})`, { tvar: 'kruh', d, h, hridel, tesne: true });
  for (const [c, d, h, hridel] of [['LM8UU', 15, 24, 8], ['LM10UU', 19, 29, 10]]) pridej('lozisko', 'lozisko' + c, `Lineární ložisko ${c} (${d} × ${h})`, { tvar: 'kruh', d, h, delka: h, hridel, tesne: true });
  for (const v of ['M2', 'M2.5', 'M3', 'M4', 'M5', 'M6', 'M8', 'M10']) if (M.ZAVITY[v]) {
    const z = M.udajeZavitu({ velikost: v });
    pridej('matice', 'matice' + v.replace('.', '_'), `Matice ${v} (klíč ${M.mm(z.s, 1)})`, { tvar: 'sestihran', d: z.s, h: z.m + 0.2, hridel: z.d, zavit: true });
  }
  for (const d of [2, 3, 4, 5, 6, 8, 10, 12]) pridej('tyc', 'tyc' + d, `Kulatá tyčka ⌀ ${d}`, { tvar: 'kruh', d, h: Math.max(8, 2 * d), delka: 40 });
  for (const [id, nazev, d, h] of [['AA', 'Baterie AA', 14.5, 50.5], ['AAA', 'Baterie AAA', 10.5, 44.5], ['18650', 'Baterie 18650', 18.6, 65.3], ['21700', 'Baterie 21700', 21.2, 70.3], ['CR123', 'Baterie CR123', 17, 34.5]])
    pridej('baterie', 'bat' + id, nazev, { tvar: 'kruh', d, h, delka: h });
  for (const [id, d, h] of [['CR2032', 20, 3.2], ['CR2025', 20, 2.5], ['CR2016', 20, 1.6]]) pridej('baterie', 'bat' + id, `Knoflíková baterie ${id}`, { tvar: 'kruh', d, h });
  pridej('baterie', 'bat9V', 'Baterie 9 V', { tvar: 'obdelnik', a: 26.5, b: 17.5, r: 2, h: 48.5 });
  // otvory skrz stěnu
  for (const d of [3, 5, 7, 10]) pridej('kabel', 'kabel' + d, `Kabel ⌀ ${d}`, { tvar: 'kruh', d, h: 0 });
  for (const [id, d] of [['M12', 12], ['M16', 16], ['M20', 20], ['PG7', 12.5], ['PG9', 15.2]]) pridej('kabel', 'vyvodka' + id, `Kabelová vývodka ${id}`, { tvar: 'kruh', d: d + 0.3, h: 0 });
  pridej('konektor', 'usbc', 'USB-C – jen zásuvka', { tvar: 'obdelnik', a: 9, b: 3.3, r: 1.6, h: 0 });
  pridej('konektor', 'usbcVidlice', 'USB-C – projde i kabel s koncovkou', { tvar: 'obdelnik', a: 12.4, b: 6.6, r: 2.5, h: 0 });
  pridej('konektor', 'microusb', 'Micro USB – jen zásuvka', { tvar: 'obdelnik', a: 8, b: 3, r: 0.6, h: 0 });
  pridej('konektor', 'usba', 'USB-A – zásuvka', { tvar: 'obdelnik', a: 14.5, b: 7, r: 0.5, h: 0 });
  pridej('konektor', 'hdmi', 'HDMI – zásuvka', { tvar: 'obdelnik', a: 15.2, b: 5.8, r: 0.8, h: 0 });
  pridej('konektor', 'rj45', 'Síťový konektor RJ45', { tvar: 'obdelnik', a: 16.2, b: 13.6, r: 0, h: 0 });
  pridej('konektor', 'jack35', 'Jack 3,5 mm do panelu', { tvar: 'kruh', d: 6.1, h: 0 });
  pridej('konektor', 'dc8', 'Napájecí DC zásuvka do panelu ⌀ 8', { tvar: 'kruh', d: 8, h: 0 });
  pridej('konektor', 'dc11', 'Napájecí DC zásuvka do panelu ⌀ 11', { tvar: 'kruh', d: 11, h: 0 });
  pridej('konektor', 'xt60', 'Konektor XT60', { tvar: 'obdelnik', a: 16, b: 8.2, r: 0.5, h: 0 });
  pridej('vypinac', 'kolebkaMini', 'Kolébkový vypínač malý (otvor 13,5 × 9)', { tvar: 'obdelnik', a: 13.5, b: 9, r: 0, h: 0 });
  pridej('vypinac', 'kolebka', 'Kolébkový vypínač (otvor 19,2 × 13)', { tvar: 'obdelnik', a: 19.2, b: 13, r: 0, h: 0 });
  pridej('vypinac', 'kolebkaVelka', 'Kolébkový vypínač velký (otvor 30 × 22)', { tvar: 'obdelnik', a: 30, b: 22, r: 0, h: 0 });
  pridej('vypinac', 'kolebkaKulata', 'Kolébkový vypínač kulatý ⌀ 20', { tvar: 'kruh', d: 20, h: 0 });
  for (const d of [12, 16, 19, 22]) pridej('vypinac', 'tlacitko' + d, `Tlačítko do panelu ⌀ ${d}`, { tvar: 'kruh', d, h: 0 });
  pridej('zasuvka', 'iec14', 'Přístrojová zásuvka IEC C14 (27,5 × 20)', { tvar: 'obdelnik', a: 27.5, b: 20, r: 0, h: 0, srouby: [[-20, 0], [20, 0]], ds: 3.4 });
  pridej('zasuvka', 'krabice68', 'Krabice na zásuvku 230 V ⌀ 68', { tvar: 'kruh', d: 68, h: 0 });
  pridej('vlastni', 'vlastniKruh', 'Vlastní – kruh', { tvar: 'kruh', vlastni: true });
  pridej('vlastni', 'vlastniObdelnik', 'Vlastní – obdélník', { tvar: 'obdelnik', vlastni: true });
  pridej('vlastni', 'vlastniSestihran', 'Vlastní – šestihran', { tvar: 'sestihran', vlastni: true });
  M.VYROBKY = V;
  M.SKUPINY_VYROBKU = { magnet: 'Magnety', lozisko: 'Ložiska', matice: 'Matice', tyc: 'Tyčky', baterie: 'Baterie', kabel: 'Kabel', konektor: 'Konektory', vypinac: 'Vypínače a tlačítka', zasuvka: 'Zásuvky', vlastni: 'Vlastní rozměr' };

  const vyr = p => V[p.vyrobek] || V.magnet6x2;
  const lezi = p => p.poloha === 'nalezato' && vyr(p).tvar === 'kruh' && (vyr(p).delka > 0 || !!vyr(p).vlastni);
  /** Skutečné rozměry kapsy i s vůlí: {tvar, R | a, b, r, h, lezi, delka, vule, pruchodR, srouby, dno (nejnižší z)}. */
  M.rozmeryKapsy = function (p) {
    const w = vyr(p), v = p.vule * (p.ulozeni === 'tesne' ? 0.4 : 1), z = { tvar: w.tvar, vule: v, lezi: lezi(p), srouby: p.srouby && w.srouby ? w.srouby : [], rs: (w.ds || 3.4) / 2 };
    const d = w.vlastni ? p.prumer : w.d, a = w.vlastni ? p.delka : w.a, b = w.vlastni ? p.sirka : w.b;
    if (w.tvar === 'obdelnik') { z.a = a + 2 * v; z.b = b + 2 * v; z.r = Math.min(w.vlastni ? p.zaobleni : w.r > 0 ? w.r + v : 0, Math.min(z.a, z.b) / 2); z.velikost = Math.min(z.a, z.b); }
    else if (w.tvar === 'sestihran') { z.klic = d + 2 * v; z.R = z.klic / 2 / Math.cos(PI / 6); z.velikost = z.klic; }
    else { z.R = d / 2 + v; z.velikost = 2 * z.R; }
    if (z.lezi) { z.delka = (p.delkaDilu > 0 ? p.delkaDilu : w.delka || 40) + 2 * v; z.h = p.hloubka > 0 ? p.hloubka : z.R; z.zakryti = 0; z.srazeni = 0; z.pruchod = 0; }
    else {
      z.h = p.hloubka > 0 ? p.hloubka : w.h > 0 ? w.h + (w.zavit ? 0 : 0.1) : 5;
      z.zakryti = w.h > 0 || w.vlastni ? p.zakryti : 0;
      z.srazeni = z.zakryti > 0 ? 0 : Math.min(p.srazeni, z.h * 0.8);
      z.pruchod = p.pruchod;
    }
    // průchod pod kapsou: hřídel a vnitřní kroužek ložiska, šroub matice, jinak díra na vytlačení
    z.pruchodR = w.zavit ? w.hridel / 2 + 0.2 + v : w.hridel ? d / 2 - 0.25 * (d - w.hridel) : Math.max(0.8, 0.2 * z.velikost);
    z.pruchodR = Math.min(z.pruchodR, z.velikost / 2 * 0.95);
    z.dno = -(z.zakryti + z.h + z.pruchod);
    return z;
  };
  /** Obrys kapsy rozšířený o e (body [x, y] proti směru hodin). */
  function obrys(z, e, seg) {
    const o = [];
    if (z.tvar === 'kruh') { for (let i = 0; i < seg; i++) o.push([(z.R + e) * Math.cos(2 * PI * i / seg), (z.R + e) * Math.sin(2 * PI * i / seg)]); return o; }
    if (z.tvar === 'sestihran') { const R = z.R + e / Math.cos(PI / 6); for (let i = 0; i < 6; i++) o.push([R * Math.cos(PI * i / 3), R * Math.sin(PI * i / 3)]); return o; }
    const A = z.a / 2 + e, B = z.b / 2 + e, r = z.r > 1e-6 ? z.r + e : 0, k = r ? Math.max(2, Math.round(seg / 8)) : 0;
    if (!k) return [[-A, -B], [A, -B], [A, B], [-A, B]];
    for (const [x, y, f] of [[A - r, B - r, 0], [r - A, B - r, 90], [r - A, r - B, 180], [A - r, r - B, 270]])
      for (let i = 0; i <= k; i++) { const u = (f + 90 * i / k) * ST; o.push([x + r * Math.cos(u), y + r * Math.sin(u)]); }
    return o;
  }
  const PRESAH = 0.5;

  const VLASTNI = p => !!vyr(p).vlastni, STOJI = p => !lezi(p), LEZE = p => vyr(p).tvar === 'kruh' && (vyr(p).delka > 0 || !!vyr(p).vlastni), PLNA = p => (vyr(p).h > 0 || VLASTNI(p)) && STOJI(p);
  M.DILY.kapsa = {
    nazev: 'Kapsa na díl', ikona: '🧲', barva: '#8f99a6', role: 'dira', sada: 'dalsi',
    tip: 'Rozměry jsou jmenovité, kusy se liší – přeměř ten svůj. Na plochu ji posadí Úpravy → Otvory a spoje → Kapsa na díl, otvor na konektor.',
    param: { vyrobek: 'magnet6x2', prumer: 10, delka: 20, sirka: 10, zaobleni: 0, hloubka: 0, poloha: 'stojato', delkaDilu: 0, ulozeni: 'volne', vule: 0.15, zakryti: 0, pruchod: 0, srazeni: 0.3, srouby: true, segmentu: 64 },
    parametry: [{ klic: 'vyrobek', popis: 'Výrobek', volby: Object.entries(V).map(([k, w]) => [k, w.nazev]) },
      mm('prumer', 'Průměr / klíč', 0.5, 500, 0.1, p => VLASTNI(p) && vyr(p).tvar !== 'obdelnik'),
      mm('delka', 'Délka', 0.5, 1000, 0.5, p => VLASTNI(p) && vyr(p).tvar === 'obdelnik'), mm('sirka', 'Šířka', 0.5, 1000, 0.5, p => VLASTNI(p) && vyr(p).tvar === 'obdelnik'),
      mm('zaobleni', 'Zaoblení rohů', 0, 200, 0.5, p => VLASTNI(p) && vyr(p).tvar === 'obdelnik'),
      { klic: 'poloha', popis: 'Poloha dílu', volby: [['stojato', 'Nastojato (kruh)'], ['nalezato', 'Naležato (korýtko)']], jen: LEZE },
      mm('delkaDilu', 'Délka dílu (0 = podle výrobku)', 0, 1000, 1, lezi),
      mm('hloubka', 'Hloubka (0 = podle výrobku)', 0, 500, 0.5),
      { klic: 'ulozeni', popis: 'Uložení', volby: [['volne', 'Volně (zasunout)'], ['tesne', 'Natěsno (zatlačit)']] },
      mm('vule', 'Vůle na stranu', 0, 2, 0.05),
      mm('zakryti', 'Schovat pod povrch', 0, 50, 0.2, PLNA), mm('pruchod', 'Průchod pod kapsou (délka)', 0, 500, 1, STOJI), mm('srazeni', 'Sražený okraj', 0, 10, 0.1, STOJI),
      { klic: 'srouby', popis: 'I díry na šrouby', prepinac: true, jen: p => !!vyr(p).srouby },
      { klic: 'segmentu', popis: 'Hladkost (segmenty)', jednotka: '', min: 12, max: 256, krok: 4, cele: true }],
    obalka(p) {
      const z = M.rozmeryKapsy(p);
      if (z.lezi) return { min: [-z.delka / 2, -z.R, -z.h], max: [z.delka / 2, z.R, Math.max(PRESAH, 2 * z.R - z.h)] };
      const e = z.srazeni > 0 ? z.srazeni + PRESAH : 0, vrch = z.zakryti > 0 ? -z.zakryti : PRESAH;
      let [A, B] = z.tvar === 'obdelnik' ? [z.a / 2 + e, z.b / 2 + e] : z.tvar === 'sestihran' ? [z.R + e / Math.cos(PI / 6), z.klic / 2 + e] : [z.R + e, z.R + e];
      for (const [x, y] of z.srouby) { A = Math.max(A, Math.abs(x) + z.rs); B = Math.max(B, Math.abs(y) + z.rs); }
      return { min: [-A, -B, z.dno], max: [A, B, vrch], kruh: z.tvar === 'kruh' && !z.srouby.length };
    },
    manifold(w, p) {
      const s = sklad(), z = M.rozmeryKapsy(p), kusy = [], { Manifold } = w, seg = p.segmentu;
      if (z.lezi) {
        const osa = z.R - z.h;
        kusy.push(s(s(s(Manifold.cylinder(z.delka, z.R, z.R, seg)).rotate([0, 90, 0])).translate([-z.delka / 2, 0, osa])));
        if (osa < PRESAH) kusy.push(s(s(Manifold.cube([z.delka, 2 * z.R, PRESAH - osa])).translate([-z.delka / 2, -z.R, osa])));
      } else {
        const vrch = z.zakryti > 0 ? -z.zakryti : PRESAH, hranol = (e0, z0, e1, z1) => s(Manifold.hull([...obrys(z, e0, seg).map(q => [...q, z0]), ...obrys(z, e1, seg).map(q => [...q, z1])]));
        kusy.push(hranol(0, -z.zakryti - z.h, 0, vrch));
        if (z.srazeni > 1e-6) kusy.push(hranol(0, -z.srazeni, z.srazeni + PRESAH, PRESAH));
        if (z.pruchod > 1e-6) kusy.push(s(s(Manifold.cylinder(z.pruchod + 0.1, z.pruchodR, z.pruchodR, seg)).translate([0, 0, z.dno])));
        for (const [x, y] of z.srouby) kusy.push(s(s(Manifold.cylinder(z.h + z.pruchod + PRESAH, z.rs, z.rs, 32)).translate([x, y, z.dno])));
      }
      return s.konec(kusy.length === 1 ? kusy[0] : s(Manifold.union(kusy)));
    },
  };

  // ------------------------------------------------------------ popisek
  const PRAZDNY = [[-0.05, -0.05], [0.05, -0.05], [0.05, 0.05], [-0.05, 0.05]];
  /** Obrysy popisku na místě: vystředěné, zmenšené do šířky a výšky (0 = bez omezení). {k: obrysy, w, h, meritko} */
  M.obrysyPopisku = function (p) {
    if (!p.kontury || !p.kontury.length) return { k: [], w: 0.1, h: 0.1, meritko: 1 };
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const k of p.kontury) for (const [x, y] of k) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0, h = y1 - y0, m = Math.min(1, p.sirka > 0 ? p.sirka / w : 1, p.vyska > 0 ? p.vyska / h : 1), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return { k: p.kontury.map(k => k.map(([x, y]) => [(x - cx) * m, (y - cy) * m])), w: w * m, h: h * m, meritko: m };
  };
  M.DILY.popisek = {
    nazev: 'Popisek', ikona: '🔖', barva: '#8f99a6', role: 'dira', skryty: true,
    tip: 'Do textu jde psát {nazev}, {rozmer}, {varianta} a proměnné, třeba {D}. Znak | začne nový řádek.',
    param: { sablona: '{nazev}', text: '', font: 'libsans', velikost: 6, sirka: 0, vyska: 0, hloubka: 0.6, druh: 'vyryty', kontury: [], konturyPro: '' },
    parametry: [{ klic: 'sablona', popis: 'Text', text: true }, { klic: 'font', popis: 'Písmo', volby: M.PISMA },
      mm('velikost', 'Velikost písma', 1, 300, 0.5), mm('sirka', 'Nejvýš na šířku (0 = bez omezení)', 0, 2000, 1), mm('vyska', 'Nejvýš na výšku (0 = bez omezení)', 0, 2000, 1),
      mm('hloubka', 'Hloubka / výška písma', 0.1, 20, 0.1)],
    obalka(p) {
      const o = M.obrysyPopisku(p), v = p.druh === 'vystouply';
      return { min: [-o.w / 2, -o.h / 2, v ? -0.3 : -p.hloubka], max: [o.w / 2, o.h / 2, v ? p.hloubka : 0.3] };
    },
    manifold(w, p) {
      const s = sklad(), o = M.obrysyPopisku(p), v = p.druh === 'vystouply', z0 = v ? -0.3 : -p.hloubka;
      // bez textu (písmo se ještě načítá) jen drobek nad povrchem – těleso se nezmění
      if (!o.k.length) return s.konec(s(s(s(new w.CrossSection([PRAZDNY])).extrude(0.1)).translate([0, 0, v ? -0.3 : 0.1])));
      return s.konec(s(s(s(new w.CrossSection(o.k, 'NonZero')).extrude(p.hloubka + 0.3)).translate([0, 0, z0])));
    },
  };

  const bezDia = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const POLE = { nazev: 'nazev', name: 'nazev', sirka: 'x', width: 'x', hloubka: 'y', depth: 'y', vyska: 'z', height: 'z', rozmer: 'rozmer', rozmery: 'rozmer', size: 'rozmer', varianta: 'varianta', variant: 'varianta', vule: 'vule', clearance: 'vule' };
  /** Text popisku ze šablony. k = {rozsah (Map proměnných), nazev, rozmer [x, y, z], varianta, vule}.
      {jméno} = proměnná, výraz (D/2) nebo pole výše; {D:2} = počet desetinných míst. Vrací {text, chyby: [neznámé]}. */
  M.textPopisku = function (sablona, k) {
    const chyby = [];
    const text = String(sablona).replace(/\{([^{}]*)\}/g, (cele, uvnitr) => {
      const m = /^(.*?)(?::\s*([0-4]))?$/.exec(uvnitr.trim()), vyraz = m[1].trim(), des = m[2] != null ? +m[2] : 2;
      if (!vyraz) return '';
      const v = M.prectiCislo(vyraz, k.rozsah);
      if (isFinite(v)) return M.mm(v, des);
      const d = m[2] != null ? des : 1;
      switch (POLE[bezDia(vyraz)]) {
        case 'nazev': return k.nazev || '';
        case 'x': return M.mm(k.rozmer[0], d);
        case 'y': return M.mm(k.rozmer[1], d);
        case 'z': return M.mm(k.rozmer[2], d);
        case 'rozmer': return k.rozmer.map(x => M.mm(x, d)).join(' × ');
        case 'varianta': return k.varianta || '';
        case 'vule': return M.mm(k.vule != null ? k.vule : 0.2, 2);
      }
      chyby.push(vyraz);
      return '?';
    });
    return { text: text.trim(), chyby };
  };

  /** Načtená písma (id → objekt opentype); plní je hlavní vlákno (ui/popisek.js). */
  M.pismaPopisku = M.pismaPopisku || new Map();
  const klicTextu = (text, p) => `${text}|${p.font}|${p.velikost}`;
  /** Obrysy víceřádkového textu, řádky na střed; null = písmo ještě není načtené. */
  M.konturyPopisku = function (text, font, velikost) {
    const f = M.pismaPopisku.get(font);
    if (!f || !M.konturyTextu) return null;
    const out = [];
    text.split('|').map(t => t.trim()).filter(Boolean).forEach((t, i) => {
      const k = M.konturyTextu(f, t, velikost), xs = k.flat().map(b => b[0]);
      if (!xs.length) return;
      const c = (Math.min(...xs) + Math.max(...xs)) / 2;
      for (const o of k) out.push(o.map(([x, y]) => [r6(x - c), r6(y - i * 1.35 * velikost)]));
    });
    return out;
  };
  const plneDily = u => (u.deti || []).filter(d => d.role !== 'dira' && d.druh !== 'popisek');
  /** Rozměr dílu pro popisek: bez vystouplého textu a u natočeného tělesa s dírami jeho vlastní rozměr, ne obálka. */
  M.rozmerDilu = function (u) {
    if (u.druh !== 'skupina' || u.operace === 'prunik' || u.operace === 'obal' || u.sitUprava || (u.occt && u.occt.operace === 'odsazeni')) return u.rozmer;
    const plne = plneDily(u), k = u.rozmer.map((x, i) => x / u.zaklad[i]);
    if (!plne.length) return u.rozmer;
    if (plne.length === 1 && (k.every(x => Math.abs(x - k[0]) < 1e-6) || !plne[0].rotace.some(x => Math.abs(x) > 1e-9))) return M.rozmerDilu(plne[0]).map((x, i) => x * k[i]);
    if (plne.length === u.deti.filter(d => d.role !== 'dira').length) return u.rozmer;
    const o = M.obalkaVice(plne);
    return k.map((x, i) => (o.max[i] - o.min[i]) * x);
  };
  /** Popisky, které patří dílu u – ne těm, které jsou s ním jen seskupené v sestavě. */
  M.popiskyDilu = function (u, out = []) {
    for (const d of u.deti || []) if (d.druh === 'popisek') out.push(d); else if (d.deti && plneDily(u).length < 2) M.popiskyDilu(d, out);
    return out;
  };
  /** Děti přestavované skupiny: když se změní velikost těles, popisek a kapsa zůstanou na své ploše (text se posune a zmenší
      úměrně s ní). Bere jen díly, se kterými nikdo nehnul a které sedí přesně na kraji těles. */
  M.dilySPlochou = function (stare, deti) {
    if (!deti.some(d => d.druh === 'popisek' || d.druh === 'kapsa')) return deti;
    const plne = x => x.filter(d => d.role !== 'dira' && d.druh !== 'popisek'), a = plne(stare), b = plne(deti);
    if (!a.length || a.length !== b.length || a.some((d, i) => d.id !== b[i].id) || a.every((d, i) => d === b[i])) return deti;
    const A = M.obalkaVice(a), B = M.obalkaVice(b), stejne = i => Math.abs(A.min[i] - B.min[i]) < 1e-6 && Math.abs(A.max[i] - B.max[i]) < 1e-6;
    if ([0, 1, 2].every(stejne)) return deti;
    return deti.map(d => {
      if (d.druh !== 'popisek' && d.druh !== 'kapsa') return d;
      const s = stare.find(x => x.id === d.id);
      if (!s || s.poloha.some((x, i) => Math.abs(x - d.poloha[i]) > 1e-9) || s.rotace.some((x, i) => Math.abs(x - d.rotace[i]) > 1e-9)) return d;
      const q = M.quatUzlu(d), osa = v => new THREE.Vector3(...v).applyQuaternion(q).toArray(), n = osa([0, 0, 1]), k = n.findIndex(x => Math.abs(x) > 0.9999), k0 = d.rozmer.map((x, i) => x / d.zaklad[i]);
      const pocatek = u => { const st = osa(u.stred.map((x, i) => x * k0[i])); return u.poloha.map((x, i) => x - st[i]); }, p = pocatek(d);
      if (k < 0) return d;
      const strana = n[k] > 0 ? 'max' : 'min';
      if (Math.abs(p[k] - A[strana][k]) > 0.01) return d;
      const nove = p.map((x, i) => i === k ? x + B[strana][k] - A[strana][k] : d.druh === 'popisek' && !stejne(i) ? B.min[i] + (x - A.min[i]) / (A.max[i] - A.min[i]) * (B.max[i] - B.min[i]) : x);
      let u = d;
      if (d.druh === 'popisek' && (d.param.sirka > 0 || d.param.vyska > 0)) {
        const delka = (o, v) => v.reduce((m, x, i) => m + Math.abs(x) * (o.max[i] - o.min[i]), 0), x = osa([1, 0, 0]), y = osa([0, 1, 0]);
        u = M.normalizujUzel(Object.assign({}, d, M.upravPrirozeny(d, { sirka: d.param.sirka * delka(B, x) / delka(A, x), vyska: d.param.vyska * delka(B, y) / delka(A, y) }), { id: d.id }));
      }
      const p2 = pocatek(u);
      return M.normalizujUzel(Object.assign({}, u, { poloha: u.poloha.map((x, i) => r6(x + nove[i] - p2[i])) }));
    });
  };
  const maPopisek = u => u.druh === 'popisek' || (u.druh === 'skupina' && u.deti.some(maPopisek));
  /** Popisky ve stromu uzlu (i v zanořených skupinách). */
  M.popiskyUzlu = function (u, out = []) {
    if (u.druh === 'popisek') out.push(u);
    if (u.deti) u.deti.forEach(d => M.popiskyUzlu(d, out));
    return out;
  };
  /** Dopočítá texty a obrysy všech popisků podle názvů, rozměrů a proměnných. Vrací {dok, pisma: [chybějící písma],
      chyby: [{nazev, pole}], zmenenych}. Uvnitř otevřené skupiny se nic nemění (dopočítá se po zavření). */
  M.aktualizujPopisky = function (dok) {
    const pisma = new Set(), chyby = [];
    if (dok.uvnitr || !dok.uzly.some(maPopisek)) return { dok, pisma: [], chyby, zmenenych: 0 };
    const i = M.varianty ? M.aktivniVarianta(dok) : -1, varianta = i >= 0 ? M.varianty(dok)[i].nazev : '', vule = M.mojeVule ? M.mojeVule() : null;
    let zmenenych = 0;
    // koren = díl, kterému popisek patří: v sestavě několika těles každé z nich, jinak celá skupina (název, rozměr)
    const projdi = (u, rozsah, koren) => {
      if (u.druh === 'popisek') {
        const t = M.textPopisku(u.param.sablona, { rozsah, nazev: koren === u ? '' : koren.nazev, rozmer: M.rozmerDilu(koren), varianta, vule });
        if (t.chyby.length) chyby.push({ id: u.id, nazev: koren.nazev, pole: t.chyby });
        const klic = klicTextu(t.text, u.param);
        if (u.param.text === t.text && u.param.konturyPro === klic) return u;
        const kontury = t.text ? M.konturyPopisku(t.text, u.param.font, u.param.velikost) : [];
        if (!kontury) { pisma.add(u.param.font); return u; }       // písmo se načítá: zatím starý text
        zmenenych++;
        return M.normalizujUzel(Object.assign({}, u, M.upravPrirozeny(u, { text: t.text, kontury, konturyPro: klic }), { id: u.id }));
      }
      if (!u.deti || !maPopisek(u)) return u;
      const r2 = u.promenne && u.promenne.length ? M.vyhodnotPromenne(u.promenne, rozsah).hodnoty : rozsah;
      const sestava = plneDily(u).length > 1, deti = u.deti.map(d => projdi(d, r2, sestava && d.druh === 'skupina' ? d : koren));
      if (deti.every((d, j) => d === u.deti[j])) return u;
      // vyrytý text obálku skupiny nemění: hrany a plochy úprav zůstávají, kde jsou; vystouplý ji změnit může
      return deti.some((d, j) => d !== u.deti[j] && d.role !== 'dira') ? M.prestavSkupinu(u, deti) : M.normalizujUzel(Object.assign({}, u, { deti }));
    };
    const rozsah = M.hodnotyPromennych(dok), uzly = dok.uzly.map(u => maPopisek(u) ? projdi(u, rozsah, u) : u);
    return { dok: zmenenych ? Object.assign({}, dok, { uzly }) : dok, pisma: [...pisma], chyby, zmenenych };
  };
  /** Písma všech popisků dokumentu. */
  M.pismaVPopiscich = dok => [...new Set(dok.uzly.flatMap(u => M.popiskyUzlu(u)).map(u => u.param.font))];

  /** Díly, které přesné jádro (jadro/occt.js) umí postavit bez sítě: válce, kužele, rovné stěny. */
  M.presnyDil = u => ['diraSroub', 'sloupek', 'vyztuha', 'kolik'].includes(u.druh) || (u.druh === 'kapsa' && vyr(u.param).tvar === 'kruh');

  // ------------------------------------------------------------ díl na ploše
  /** Osy na ploše s normálou n: na svislé stěně X vodorovně a Y nahoru, na vodorovné X podle světa. Vrací {x, y, z}. */
  M.osyNaPlose = function (normala, uhel = 0) {
    const T = THREE.Vector3, z = new T(...normala).normalize();
    const x = Math.abs(z.z) < 0.95 ? new T(0, 0, 1).cross(z).normalize() : new T(1, 0, 0).addScaledVector(z, -z.x).normalize();
    if (uhel) x.applyAxisAngle(z, uhel * ST);
    return { x, y: new T().crossVectors(z, x), z };
  };
  /** Díl s počátkem v bodě misto.bod a osou Z ve směru misto.normala (misto.uhel = natočení kolem ní). */
  M.dilNaPlose = function (druh, param, misto, prepis = {}, dok) {
    const o = M.osyNaPlose(misto.normala, misto.uhel || 0), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(o.x, o.y, o.z));
    const u = M.novyUzel(druh, Object.assign({ param }, prepis, { rotace: M.rotaceZQuat(q), poloha: [0, 0, 0] }), dok);
    const st = new THREE.Vector3(...u.stred).applyQuaternion(q);
    return M.normalizujUzel(Object.assign({}, u, { poloha: misto.bod.map((x, i) => r6(x + st.getComponent(i))) }));
  };

  /** Přidá díry (nebo tělesa) do tělesa id: skupina se jménem a barvou původního tělesa. Vrací {dok, id}. */
  M.sloucitDoTelesa = function (dok, id, uzly) {
    const cil = M.najdiUzel(dok, id);
    if (!cil || !uzly.length) return { dok, id };
    const r = M.seskupUzly(M.pridejUzly(dok, uzly), [id, ...uzly.map(u => u.id)], { nazev: cil.nazev, barevne: cil.druh === 'skupina' && cil.barevne });
    return r.id ? { dok: M.upravUzly(r.dok, [r.id], { barva: cil.barva }), id: r.id } : { dok, id };
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
