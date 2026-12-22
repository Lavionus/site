/* Držák telefonu na prsty – ověřené opravy nálezů Kontroly (vzor klinek_mobil/opravy.js) (bez DOM, běží i v node).
   opravy(p, h, H)      → ověřené varianty opravy nálezu h (nejvýš 3): z návrhů kontrol a z hledání nejmenší změny pole
                          (půlení intervalu v mezích, výčty a přepínače vyzkoušené); nabídne se jen varianta, po které nález zmizí
   doplnOpravy(p, H)    → H, u chyb a varování h.oprava = nejlepší ověřená varianta (s textem), h.opravy = všechny
   opravVse(p)          → {p, kroky: [{nalez, oprava}], zbyva} – opakovaně opraví nejzávažnější nález (max 12 kol, hlídá zacyklení)
   Rozměry skutečných věcí (telefon, prsty, vůle z kalibrace, tisk) se nemění. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.DRZP;
  const fmt = K.fmt;

  const NEMENIT = new Set(['nazev', 'telefon.tloustka', 'telefon.delka', 'telefon.sirka', 'telefon.hmotnost', 'telefon.vule', 'telefon.poloha', 'odlehceni.zapnuto', 'soustava.kusu', 'soustava.spejle', 'operka.mezera', 'prsty.prumer', 'prsty.prumery',
    'prsty.pocet', 'pata.rezim', 'napis.text', 'male.vlastni', 'vzhled.barva', 'tisk.material', 'tisk.vypln', 'tisk.steny', 'tisk.uhel', 'tisk.kusu',
    'tisk.vrstva', 'tisk.podlozka', 'kalibrace.odD', 'kalibrace.doD', 'kalibrace.krokD', 'kalibrace.odT', 'kalibrace.doT', 'kalibrace.krokT', 'kalibrace.spojit']);
  /** Přání uživatele – smí se změnit, ale až po ostatních variantách. */
  const PRANI = new Set(['uhel', 'pata.delka', 'hrbet.tvar', 'pata.uhel']);
  const POPISY = {
    uhel: 'úhel α', 'prsty.lem': 'lem kroužku', 'prsty.mustek': 'můstek mezi kroužky', 'prsty.pas': 'pas', 'pata.delka': 'délka patky', 'pata.uhel': 'úhel patky',
    'pata.vyska': 'výška patky', 'pata.odstup': 'odstup kroužku od patky', 'pata.krk': 'šířka krku', 'pata.koutKrku': 'kout krku', 'pata.zaobleni': 'zaoblení paty',
    'pata.sirka': 'rozšíření patky', 'hak.vyska': 'výška lemu', 'hak.tloustka': 'tloušťka lemu', 'hak.zaobleni': 'zaoblení lemu', 'hak.zub': 'zobáček',
    'hak.kout': 'kout háčku', 'hak.mezera': 'mezera u kroužku', 'hak.zaobleniDole': 'zaoblení konce patky', 'hak.sedlo': 'dno kanálu', 'hak.lemRovnobezny': 'lem rovnoběžně s telefonem',
    'male.prumer': 'malé otvory Ø', 'male.stena': 'stěna malých otvorů', 'male.mustek': 'můstek u malých otvorů', 'male.uhelHorni': 'poloha horního otvoru',
    'male.horniD': 'horní otvor Ø', 'male.meziD': 'otvor mezi kroužky Ø', 'male.pataD': 'otvor v patě Ø', 'male.horni': 'otvor u volného konce',
    'male.mezi': 'otvor mezi kroužky', 'male.pata': 'otvor v patě', 'male.patka': 'otvory na patce', 'male.patkaPocet': 'počet otvorů na patce', 'male.patkaD': 'otvory na patce Ø',
    'soustava.rozestup': 'rozestup', 'soustava.spoje': 'špejle vedou', 'operka.vyska': 'výška opěrky', 'operka.sirka': 'šířka opěrky', 'operka.zaobleni': 'zaoblení opěrky', 'operka.zapnuto': 'opěrka', 'odlehceni.stena': 'stěna u odlehčení', 'odlehceni.max': 'největší odlehčení', 'deska.tloustka': 'deska', 'hrany.r': 'zaoblení hran', 'hrbet.tvar': 'hřbet',
    'napis.kde': 'místo nápisu', 'napis.hloubka': 'hloubka nápisu',
  };
  const idNalezu = h => h.klic || String(h.text).replace(/[−-]?\d+(?:[.,]\d+)?/g, '#');
  const PORADI = { chyba: 0, varovani: 1, info: 2 };

  /** Nálezy, které jde ověřit bez celé kontroly (hledání zkouší desítky hodnot). */
  const RYCHLE = { nalezato: q => !K.nalezato(q, K.geometrie(q, { alfa: q.pata.rezim === 'delka' ? K.alfaProDelku(q).alfa : q.uhel, lehka: true }), true).ok };
  const nalezy = p => K.kontroly(p).map(h => Object.assign(h, { id: idNalezu(h) }));
  const pouzij = (p, zmeny) => {
    const q = K.kopie(p);
    for (const [c, v] of Object.entries(zmeny)) K.poloz(q, c, v);
    return K.normalizuj(q).p;
  };
  const pocetChyb = H => H.filter(h => h.uroven === 'chyba').length;
  function over(p, h, zmeny, text, H0) {
    const q = pouzij(p, zmeny);
    if (JSON.stringify(q) === JSON.stringify(p)) return null;
    const H = nalezy(q);
    if (H.some(x => x.id === h.id && x.uroven !== 'info')) return null;
    const popis = Object.keys(zmeny).map(c => ({ cesta: c, stara: K.vezmi(p, c), nova: K.vezmi(q, c) })).filter(x => JSON.stringify(x.stara) !== JSON.stringify(x.nova));
    if (!popis.length) return null;
    const zm = {}; for (const x of popis) zm[x.cesta] = x.nova;
    const stare = new Set(H0.filter(x => x.uroven === 'chyba').map(x => x.id));
    return { text, zmeny: zm, popis, noveChyby: H.filter(x => x.uroven === 'chyba' && !stare.has(x.id)).length, zbyva: H.filter(x => x.uroven !== 'info').length };
  }
  const hodnotaText = v => (typeof v === 'number' ? fmt(v, 2) : typeof v === 'boolean' ? (v ? 'ano' : 'ne') : String(v));
  const textZmen = popis => popis.map(x => `${POPISY[x.cesta] || x.cesta} ${hodnotaText(x.nova)}`).join(', ');
  function hezky(v0, v, cela) {
    if (cela) return v > v0 ? Math.ceil(v - 1e-9) : Math.floor(v + 1e-9);
    const d = Math.abs(v - v0), q = d >= 20 ? 1 : d >= 2 ? 0.5 : 0.1;
    return v > v0 ? Math.ceil(v / q - 1e-9) * q : Math.floor(v / q + 1e-9) * q;
  }
  /** Hledání nejmenší změny jednoho pole, která nález odstraní. */
  function hledejPole(p, h, c, H0) {
    if (NEMENIT.has(c)) return [];
    const v0 = K.vezmi(p, c), out = [];
    const zmizel = v => (RYCHLE[h.klic] ? !RYCHLE[h.klic](pouzij(p, { [c]: v })) : !nalezy(pouzij(p, { [c]: v })).some(x => x.id === h.id && x.uroven !== 'info'));
    if (typeof v0 === 'number' && K.MEZE[c]) {
      const [mn, mx, cela] = K.MEZE[c];
      const vz = [mx, mn, ...Array.from({ length: 9 }, (_, i) => mn + (mx - mn) * (i + 0.5) / 9)].filter(v => v >= mn && v <= mx && Math.abs(v - v0) > 1e-9);
      for (const smer of [1, -1]) {
        const strana = vz.filter(v => (v - v0) * smer > 0).sort((a2, b2) => Math.abs(a2 - v0) - Math.abs(b2 - v0));
        const cil = strana.find(zmizel);
        if (cil === undefined) continue;
        let a = v0, b = cil;
        for (let i = 0; i < (cela ? 10 : 12); i++) { if (cela && Math.abs(b - a) <= 1) break; const m = (a + b) / 2; if (zmizel(m)) b = m; else a = m; }
        let v = hezky(v0, b, cela);
        v = Math.min(mx, Math.max(mn, v));
        if (!zmizel(v)) v = b;
        const r = over(p, h, { [c]: v }, null, H0);
        if (r) { r.vel = Math.abs(v - v0) / Math.max(1, Math.abs(mx - mn)) + (PRANI.has(c) ? 0.5 : 0); out.push(r); }
      }
    } else if (typeof v0 === 'boolean') {
      const r = over(p, h, { [c]: !v0 }, null, H0); if (r) { r.vel = 0.3 + (PRANI.has(c) ? 0.5 : 0); out.push(r); }
    } else if (K.VYCTY[c]) {
      for (const v of K.VYCTY[c]) {
        if (v === v0 || out.length >= 2) continue;
        const r = over(p, h, { [c]: v }, null, H0); if (r) { r.vel = 0.4 + (PRANI.has(c) ? 0.5 : 0); out.push(r); }
      }
    }
    return out;
  }
  /** Ověřené varianty opravy nálezu (nejvýš 3). */
  function opravy(p, h, H0) {
    H0 = H0 || nalezy(p);
    const kand = [];
    for (const op of (h.navrhy && h.navrhy.length ? h.navrhy : h.oprava ? [h.oprava] : [])) {
      const zm = op.zmeny || { [op.pole]: op.hodnota };
      const r = over(p, h, zm, op.text, H0);
      if (r) { r.vel = 0; kand.push(r); }
    }
    if (h.uroven !== 'info' && !kand.some(r => r.noveChyby === 0)) for (const c of [...new Set(h.pole || [])]) for (const r of hledejPole(p, h, c, H0)) kand.push(r);
    kand.sort((a, b) => a.noveChyby - b.noveChyby || a.vel - b.vel || a.zbyva - b.zbyva);
    const out = [], videno = new Set();
    for (const r of kand) {
      const kl = Object.keys(r.zmeny).sort().join('|');
      if (videno.has(kl)) continue;
      videno.add(kl);
      if (!r.text) r.text = textZmen(r.popis);
      out.push(r);
      if (out.length >= 3) break;
    }
    return out;
  }
  /** Nálezy s ověřenými opravami (chyby a varování; info jen s návrhem kontroly). */
  function doplnOpravy(p, H) {
    H = H || nalezy(p);
    for (const h of H) { if (!h.id) h.id = idNalezu(h); }
    const H0 = H;
    for (const h of H) {
      if (h.uroven === 'info' || h.uroven === 'ok') { if (h.oprava && !h.oprava.text) delete h.oprava; continue; }
      h.opravy = opravy(p, h, H0);
      h.oprava = h.opravy.length ? { text: h.opravy[0].text, zmeny: h.opravy[0].zmeny } : undefined;
    }
    return H;
  }
  function opravVse(p, maxKol = 12) {
    let q = K.kopie(p);
    const kroky = [], videno = new Set([JSON.stringify(q)]), preskoc = new Set();
    for (let kolo = 0; kolo < maxKol; kolo++) {
      const H = nalezy(q).filter(h => h.uroven !== 'info' && !preskoc.has(h.id));
      if (!H.length) break;
      H.sort((a, b) => PORADI[a.uroven] - PORADI[b.uroven]);
      let hotovo = false;
      for (const h of H) {
        const ops = opravy(q, h);
        const nCh = H.filter(x => x.uroven === 'chyba').length;
        const op = ops.find(o2 => !videno.has(JSON.stringify(pouzij(q, o2.zmeny))) && (o2.noveChyby === 0 || (h.uroven === 'chyba' && pocetChyb(nalezy(pouzij(q, o2.zmeny))) <= nCh)));
        if (!op) { preskoc.add(h.id); continue; }
        q = pouzij(q, op.zmeny);
        videno.add(JSON.stringify(q));
        kroky.push({ nalez: h.text, uroven: h.uroven, oprava: op });
        hotovo = true;
        break;
      }
      if (!hotovo) break;
    }
    return { p: q, kroky, zbyva: nalezy(q).filter(h => h.uroven !== 'info') };
  }

  const API = { nalezy, opravy, doplnOpravy, opravVse, idNalezu, NEMENIT, pouzij };
  if (uzel) module.exports = API; else window.DRZP_OPRAVY = API;
})();
