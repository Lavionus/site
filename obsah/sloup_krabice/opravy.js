/* Sloup → krabice – opravy nálezů Kontroly (bez DOM, běží i v node).
   nalezy(p)            → všechny nálezy (kontroly zadání + mechanika) s id (text bez čísel) a skupinou
   opravy(p, h, H)      → ověřené varianty opravy nálezu h (nejvýš 3): z návrhů kontrol a z obecného hledání
                          nejmenší změny pole (půlení intervalu v mezích, výčty a přepínače vyzkoušené);
                          každá varianta se přepočítá – nabídne se jen ta, po které nález opravdu zmizí
   doplnOpravy(p, H)    → H s h.opravy u chyb a varování
   opravVse(p)          → {p, kroky: [{nalez, oprava}], zbyva} – opakovaně opraví nejzávažnější nález (max 12 kol,
                          hlídá zacyklení), jeden výsledný projekt = jeden krok zpět v aplikaci
   Varianta: {text, zmeny: {cesta: hodnota}, popis: [{cesta, stara, nova}], noveChyby} */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.SLK;
  const MECH = () => (uzel ? require('./mechanika.js') : window.SLK_MECH);
  const fmt = K.fmt;

  /** Pole, která popisují skutečnost (sloup, krabice, tiskárna, zátěž) – obecné hledání je neměnní. */
  const NEMENIT = new Set(['nazev', 'dil', 'sloup.tvar', 'sedlo.D', 'sloup.a', 'sloup.b', 'sloup.n', 'sloup.rRohu', 'sloup.ubytek', 'stitek.text',
    'krab.n', 'krab.natoceni', 'krab.sirka', 'krab.vyska', 'krab.hloubkaBox', 'kabel.d', 'orient.sloup',
    'tisk.plochaX', 'tisk.plochaY', 'tisk.plochaZ', 'tisk.kusu', 'tisk.uhel', 'mech.hmotnost', 'mech.vylozeni', 'mech.bocni', 'mech.vitr', 'mech.treni', 'mech.bezpecnost', 'mech.nater']);
  /** Rozměry skutečných věcí – smí se měnit, ale až po ostatních variantách (pravděpodobný překlep). */
  const REALITA = new Set(['krab.a', 'krab.b']);
  const idNalezu = h => String(h.text).replace(/[−-]?\d+(?:[.,]\d+)?/g, '#');
  const SKUPINY = ['Sloup a upevnění', 'Krabice a deska', 'Tisk', 'Mechanika'];
  function skupina(h) {
    const c = (h.pole && h.pole[0]) || '';
    if (h.mech) return 'Mechanika';
    if (/^tisk\./.test(c)) return 'Tisk';
    if (/^mech\./.test(c)) return 'Mechanika';
    if (/^(krab|kabel|rychlo|tesneni|stitek|striska|deleni)\./.test(c) || /^deska\.(W|H|r|tvar|zkoseni)$/.test(c)) return 'Krabice a deska';
    return 'Sloup a upevnění';
  }
  const PORADI = { chyba: 0, varovani: 1, info: 2 };

  /** Všechny nálezy: kontroly zadání + mechanika. */
  function nalezy(p) {
    const H = K.kontroly(p).map(h => Object.assign(h, { id: idNalezu(h) }));
    const m = MECH().spocitej(p, K.odvozene(p));
    for (const h of m.hlaseni) H.push(Object.assign(h, { id: idNalezu(h), mech: true }));
    for (const h of H) h.skupina = skupina(h);
    return H;
  }
  const pouzij = (p, zmeny) => {
    const q = K.kopie(p);
    for (const [c, v] of Object.entries(zmeny)) K.poloz(q, c, v);
    // páska z tabulky nese i šířku a tloušťku
    if (zmeny['upev.paska'] && K.PASKY[zmeny['upev.paska']]) { const pa = K.PASKY[zmeny['upev.paska']]; q.upev.sirka = pa.w; q.upev.tl = pa.t; if (q.upev.druh !== pa.druh) q.upev.druh = pa.druh; }
    return K.normalizuj(q).p;
  };
  const pocetChyb = H => H.filter(h => h.uroven === 'chyba').length;
  /** Ověří variantu: nález zmizel? Vrátí doplněnou variantu, nebo null. */
  function over(p, h, zmeny, text, H0) {
    const q = pouzij(p, zmeny);
    if (JSON.stringify(q) === JSON.stringify(p)) return null;
    const H = nalezy(q);
    if (H.some(x => x.id === h.id && x.uroven !== 'info')) return null;
    const popis = Object.keys(zmeny).map(c => ({ cesta: c, stara: K.vezmi(p, c), nova: K.vezmi(q, c) })).filter(x => JSON.stringify(x.stara) !== JSON.stringify(x.nova));
    if (zmeny['upev.paska']) for (const c of ['upev.sirka', 'upev.tl', 'upev.druh']) if (K.vezmi(p, c) !== K.vezmi(q, c) && !popis.some(x => x.cesta === c)) popis.push({ cesta: c, stara: K.vezmi(p, c), nova: K.vezmi(q, c) });
    if (!popis.length) return null;
    const zm = {}; for (const x of popis) zm[x.cesta] = x.nova;
    const stare = new Set(H0.filter(x => x.uroven === 'chyba').map(x => x.id));
    return { text, zmeny: zm, popis, noveChyby: H.filter(x => x.uroven === 'chyba' && !stare.has(x.id)).length, zbyva: H.filter(x => x.uroven !== 'info').length };
  }
  const hodnotaText = v => (typeof v === 'number' ? fmt(v, 2) : typeof v === 'boolean' ? (v ? 'ano' : 'ne') : String(v));
  const textZmen = popis => popis.map(x => `${x.cesta}: ${hodnotaText(x.stara)} → ${hodnotaText(x.nova)}`).join(', ');
  /** Zaokrouhlení „hezky“ směrem od výchozí hodnoty (krok podle velikosti a mezí). */
  function hezky(v0, v, cela) {
    if (cela) return v > v0 ? Math.ceil(v - 1e-9) : Math.floor(v + 1e-9);
    const d = Math.abs(v - v0), q = d >= 20 ? 1 : d >= 2 ? 0.5 : 0.1;
    return v > v0 ? Math.ceil(v / q - 1e-9) * q : Math.floor(v / q + 1e-9) * q;
  }
  /** Obecné hledání nejmenší změny jednoho pole, která nález odstraní. */
  function hledejPole(p, h, c, H0) {
    if (NEMENIT.has(c)) return [];
    const v0 = K.vezmi(p, c), out = [];
    const zmizel = v => { const q = pouzij(p, { [c]: v }); return !nalezy(q).some(x => x.id === h.id && x.uroven !== 'info'); };
    if (typeof v0 === 'number' && K.MEZE[c]) {
      const [mn, mx, cela] = K.MEZE[c];
      // kandidáti: meze a vzorky rozsahu; z každé strany nejbližší, který nález odstraní, pak půlení k výchozí hodnotě
      const vz = [mx, mn, 0, ...Array.from({ length: 11 }, (_, i) => mn + (mx - mn) * (i + 0.5) / 11)].filter(v => v >= mn && v <= mx && Math.abs(v - v0) > 1e-9);
      for (const smer of [1, -1]) {
        const strana = vz.filter(v => (v - v0) * smer > 0).sort((a2, b2) => Math.abs(a2 - v0) - Math.abs(b2 - v0));
        const cil = strana.find(zmizel);
        if (cil === undefined) continue;
        let a = v0, b = cil;
        for (let i = 0; i < (cela ? 12 : 16); i++) { if (cela && Math.abs(b - a) <= 1) break; const m = (a + b) / 2; if (zmizel(m)) b = m; else a = m; }
        let v = hezky(v0, b, cela);
        if (v > mx) v = mx; if (v < mn) v = mn;
        if (!zmizel(v)) v = b;
        // nejbližší hodnota bez nových chyb (hranice, výchozí hodnota, vzorky za hranicí)
        const vych = K.vezmi(K.VYCHOZI, c);
        const kandV = [v, ...(typeof vych === 'number' && (vych - v0) * smer > 0 ? [vych] : []), ...strana.filter(x => (x - v) * smer > 0)].slice(0, 6);
        let nej = null;
        for (const x of kandV) {
          const r = over(p, h, { [c]: x }, null, H0);
          if (!r) continue;
          r.vel = Math.abs(x - v0) / Math.max(1, Math.abs(mx - mn)) + (REALITA.has(c) ? 0.5 : 0);
          if (!nej || (nej.noveChyby > 0 && r.noveChyby === 0)) nej = r;
          if (nej.noveChyby === 0) break;
        }
        if (nej) out.push(nej);
      }
    } else if (typeof v0 === 'boolean') {
      const r = over(p, h, { [c]: !v0 }, null, H0); if (r) { r.vel = 0.3; out.push(r); }
    } else if (K.VYCTY[c]) {
      for (const v of K.VYCTY[c]) {
        if (v === v0 || out.length >= 2) continue;
        if (c === 'upev.paska' && v === 'vlastni') continue;
        const r = over(p, h, { [c]: v }, null, H0); if (r) { r.vel = 0.4; out.push(r); }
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
    if (h.uroven !== 'info') for (const c of [...new Set(h.pole || [])]) for (const r of hledejPole(p, h, c, H0)) kand.push(r);
    // jednotlivé změny přidávají chyby: doladit druhým polem (vzorky jeho rozsahu a výchozí hodnota)
    if (h.uroven !== 'info' && kand.length && kand.every(r => r.noveChyby > 0)) {
      const pole2 = [...new Set(h.pole || [])].filter(c => !NEMENIT.has(c) && typeof K.vezmi(p, c) === 'number' && K.MEZE[c]);
      let nalezeno = 0;
      for (const r0 of kand.slice(0, 4)) {
        for (const c2 of pole2) {
          if (c2 in r0.zmeny || nalezeno >= 2) continue;
          const [mn, mx] = K.MEZE[c2], vych = K.vezmi(K.VYCHOZI, c2);
          const vz = [vych, ...Array.from({ length: 11 }, (_, i) => mn + (mx - mn) * (i + 0.5) / 11)].filter(v => v >= mn && v <= mx);
          vz.sort((a2, b2) => Math.abs(a2 - K.vezmi(p, c2)) - Math.abs(b2 - K.vezmi(p, c2)));
          for (const v of vz) {
            const r = over(p, h, Object.assign({}, r0.zmeny, { [c2]: hezky(K.vezmi(p, c2), v, K.MEZE[c2][2]) }), null, H0);
            if (r && r.noveChyby === 0) { r.vel = r0.vel + 0.3; kand.push(r); nalezeno++; break; }
          }
        }
      }
    }
    // žádná jednotlivá změna nepomohla (nebo jen s novými chybami): dvojice polí vrácených na výchozí hodnotu
    if (!kand.some(r => r.noveChyby === 0) && h.uroven !== 'info') {
      const pole = [...new Set(h.pole || [])].filter(c => !NEMENIT.has(c) && K.vezmi(K.VYCHOZI, c) !== undefined && JSON.stringify(K.vezmi(K.VYCHOZI, c)) !== JSON.stringify(K.vezmi(p, c)));
      for (let i = 0, np = 0; i < pole.length && np < 2; i++) for (let j = i + 1; j < pole.length && np < 2; j++) {
        const zm = { [pole[i]]: K.vezmi(K.VYCHOZI, pole[i]), [pole[j]]: K.vezmi(K.VYCHOZI, pole[j]) };
        const r = over(p, h, zm, null, H0);
        if (r) { r.vel = 0.8; kand.push(r); np++; }
      }
    }
    // stále nic: dvě pole současně stejným dílem cesty k jejich mezím (např. rozteč a i b, šířka i výška desky)
    if (!kand.some(r => r.noveChyby === 0) && h.uroven !== 'info') {
      const pole = [...new Set(h.pole || [])].filter(c => !NEMENIT.has(c) && typeof K.vezmi(p, c) === 'number' && K.MEZE[c]).slice(0, 7);
      let np = 0;
      for (let i = 0; i < pole.length && np < 2; i++) for (let j = i + 1; j < pole.length && np < 2; j++) {
        const [c1, c2] = [pole[i], pole[j]], v1 = K.vezmi(p, c1), v2 = K.vezmi(p, c2);
        for (const [s1, s2] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
          const b1 = s1 > 0 ? K.MEZE[c1][1] : K.MEZE[c1][0], b2 = s2 > 0 ? K.MEZE[c2][1] : K.MEZE[c2][0];
          const zm = f => ({ [c1]: hezky(v1, v1 + (b1 - v1) * f, K.MEZE[c1][2]), [c2]: hezky(v2, v2 + (b2 - v2) * f, K.MEZE[c2][2]) });
          let f = null;
          for (const k2 of [0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.75, 1]) { const q = pouzij(p, zm(k2)); if (!nalezy(q).some(x => x.id === h.id && x.uroven !== 'info')) { f = k2; break; } }
          if (f === null) continue;
          let a = 0, b = f;
          for (let it = 0; it < 8; it++) { const m2 = (a + b) / 2; if (!nalezy(pouzij(p, zm(m2))).some(x => x.id === h.id && x.uroven !== 'info')) b = m2; else a = m2; }
          const r = over(p, h, zm(b), null, H0);
          if (r) { r.vel = 0.9 + b; kand.push(r); np++; break; }
        }
      }
    }
    // řazení: bez nových chyb, návrh z kontroly, nejmenší změna; jedna varianta na pole
    kand.sort((a, b) => a.noveChyby - b.noveChyby || a.vel - b.vel || a.zbyva - b.zbyva);
    const out = [], videno = new Set();
    for (const r of kand) {
      const kl = Object.keys(r.zmeny).sort().join('|') + '=' + JSON.stringify(r.zmeny);
      const klP = Object.keys(r.zmeny).sort().join('|');
      if (videno.has(kl) || videno.has('p:' + klP)) continue;
      videno.add(kl); videno.add('p:' + klP);
      if (!r.text) r.text = textZmen(r.popis);
      out.push(r);
      if (out.length >= 3) break;
    }
    return out;
  }
  /** Nálezy s ověřenými opravami (chyby a varování; info jen s návrhy kontroly). */
  function doplnOpravy(p, H) {
    H = H || nalezy(p);
    const H0 = H;
    for (const h of H) h.opravy = opravy(p, h, H0);
    H.sort((a, b) => SKUPINY.indexOf(a.skupina) - SKUPINY.indexOf(b.skupina) || PORADI[a.uroven] - PORADI[b.uroven]);
    return H;
  }
  /** Opraví vše, co jde: nejzávažnější nález s ověřenou opravou, dokud nejsou chyby a varování, nebo se nic nemění. */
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
        // nepřijmout opravu, která přidá chybu (u chyby jen když celkově chyb ubude)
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

  const API = { nalezy, opravy, doplnOpravy, opravVse, idNalezu, skupina, SKUPINY, NEMENIT, pouzij };
  if (uzel) module.exports = API; else window.SLK_OPRAVY = API;
})();
