/* car_tracker/jadro.js – kniha vozidla: čistá logika bez DOM.
   Datový formát (localStorage 'webapp_auto'):
     { verze: 2, vozidla: [], tankovani: [], naklady: [], pripominky: [], nastaveni: {} }
   Spotřeba metodou plná–plná: součet všech natankovaných množství od předchozí plné
   nádrže (bez ní) do této plné nádrže / km mezi nimi. Každé palivo má vlastní řetěz,
   záznam s příznakem „vynechané předchozí tankování“ řetěz přeruší.
   V prohlížeči window.AUTO_JADRO, v node module.exports (test _test/car_tracker_test.js). */
(function (koren) {
  'use strict';

  const VERZE = 2;
  const KLIC = 'webapp_auto';
  const STARY_KLIC = 'cartracker_db';
  const STARY_FORMULAR = 'cartracker_lastform';

  // ── číselníky ──────────────────────────────────────────────────────────────
  const PALIVA = {
    benzin:  { nazev: 'Benzín',    jednotka: 'l',   druhy: ['Natural 95', 'Natural 98', 'Natural 100', 'E85'] },
    nafta:   { nazev: 'Nafta',     jednotka: 'l',   druhy: ['Nafta', 'Prémiová nafta', 'HVO'] },
    lpg:     { nazev: 'LPG',       jednotka: 'l',   druhy: ['LPG'] },
    cng:     { nazev: 'CNG',       jednotka: 'kg',  druhy: ['CNG', 'Bio-CNG'] },
    elektro: { nazev: 'Elektřina', jednotka: 'kWh', druhy: [] },
  };
  // null = spalovací palivo hybridu (benzín nebo nafta podle vozidla)
  const POHONY = {
    benzin:  { nazev: 'Benzín',          paliva: ['benzin'] },
    nafta:   { nazev: 'Nafta',           paliva: ['nafta'] },
    lpg:     { nazev: 'LPG + benzín',    paliva: ['lpg', 'benzin'] },
    cng:     { nazev: 'CNG + benzín',    paliva: ['cng', 'benzin'] },
    hybrid:  { nazev: 'Hybrid (HEV)',    paliva: [null] },
    phev:    { nazev: 'Plug-in hybrid',  paliva: [null, 'elektro'] },
    elektro: { nazev: 'Elektromobil',    paliva: ['elektro'] },
  };
  const KATEGORIE = {
    servis:    { nazev: 'Servis a údržba',     ikona: '🔧', skupina: 'udrzba' },
    oprava:    { nazev: 'Oprava',              ikona: '🛠️', skupina: 'udrzba' },
    pneu:      { nazev: 'Pneumatiky',          ikona: '🛞', skupina: 'udrzba' },
    kapaliny:  { nazev: 'Provozní kapaliny',   ikona: '🛢️', skupina: 'udrzba' },
    pov:       { nazev: 'Povinné ručení',      ikona: '📄', skupina: 'pojisteni' },
    havarijni: { nazev: 'Havarijní pojištění', ikona: '🛡️', skupina: 'pojisteni' },
    znamka:    { nazev: 'Dálniční známka a mýto', ikona: '🛣️', skupina: 'poplatky' },
    stk:       { nazev: 'STK a emise',         ikona: '✅', skupina: 'poplatky' },
    parkovani: { nazev: 'Parkování',           ikona: '🅿️', skupina: 'poplatky' },
    pokuty:    { nazev: 'Pokuty',              ikona: '👮', skupina: 'poplatky' },
    myti:      { nazev: 'Mytí a péče',         ikona: '🧽', skupina: 'ostatni' },
    leasing:   { nazev: 'Leasing a splátky',   ikona: '🏦', skupina: 'financovani' },
    ostatni:   { nazev: 'Ostatní',             ikona: '📦', skupina: 'ostatni' },
  };
  const SKUPINY = {
    palivo: 'Palivo a energie',
    udrzba: 'Servis, opravy, pneu',
    pojisteni: 'Pojištění',
    poplatky: 'Poplatky a STK',
    financovani: 'Leasing a splátky',
    ostatni: 'Ostatní',
  };
  const OPAKOVANI = { mesic: 1, ctvrtleti: 3, pololeti: 6, rok: 12 };
  const OPAKOVANI_NAZVY = { '': 'Jednorázově', mesic: 'Každý měsíc', ctvrtleti: 'Čtvrtletně', pololeti: 'Pololetně', rok: 'Ročně' };
  const TYPY_PRIPOMINEK = {
    stk:       { nazev: 'STK',                    mes: 24, km: 0,      kategorie: 'stk' },
    emise:     { nazev: 'Měření emisí',           mes: 24, km: 0,      kategorie: 'stk' },
    pov:       { nazev: 'Povinné ručení',         mes: 12, km: 0,      kategorie: 'pov' },
    havarijni: { nazev: 'Havarijní pojištění',    mes: 12, km: 0,      kategorie: 'havarijni' },
    znamka:    { nazev: 'Dálniční známka',        mes: 12, km: 0,      kategorie: 'znamka' },
    servis:    { nazev: 'Servisní prohlídka',     mes: 12, km: 15000,  kategorie: 'servis' },
    olej:      { nazev: 'Výměna oleje',           mes: 12, km: 15000,  kategorie: 'servis' },
    rozvody:   { nazev: 'Výměna rozvodů',         mes: 60, km: 120000, kategorie: 'servis' },
    brzdy:     { nazev: 'Brzdová kapalina',       mes: 24, km: 0,      kategorie: 'servis' },
    pneuZima:  { nazev: 'Přezutí na zimní pneu',  mes: 12, km: 0,      kategorie: 'pneu' },
    pneuLeto:  { nazev: 'Přezutí na letní pneu',  mes: 12, km: 0,      kategorie: 'pneu' },
    vlastni:   { nazev: 'Vlastní připomínka',     mes: 0,  km: 0,      kategorie: 'ostatni' },
  };
  const JIZDA = { '': '—', mesto: 'Město', kombi: 'Kombinovaný', dalnice: 'Dálnice' };
  const NABIJENI = { '': '—', doma: 'Doma', ac: 'Veřejná AC', dc: 'Rychlonabíječka DC' };

  /* Orientační emisní faktory CO₂ (stav 12/2026). Spalování (tank-to-wheel) bez biosložky
     podle převodních faktorů UK DESNZ/DEFRA 2024 (benzín ≈ 2,3 kg/l, nafta ≈ 2,65 kg/l,
     LPG ≈ 1,6 kg/l, CNG ≈ 2,5 kg/kg); elektřina = přibližný průměr výroby v ČR 2023–2024
     (EEA, ~0,45 kg/kWh). Uživatel si je může přepsat v nastavení. */
  const CO2_FAKTORY = { benzin: 2.31, nafta: 2.65, lpg: 1.61, cng: 2.54, elektro: 0.45 };
  const CO2_ZDROJ = 'orientační faktory, stav 12/2026: DESNZ/DEFRA 2024 (spalování), elektřina ČR ≈ EEA 2023–2024';

  // meze věrohodné spotřeby na 100 km (mimo ně stránka varuje)
  const MEZE_SPOTREBY = { benzin: [2.5, 30], nafta: [2, 25], lpg: [3, 35], cng: [1.5, 15], elektro: [6, 45] };

  // ── pomocné ─────────────────────────────────────────────────────────────────
  function noveId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function zaokrouhli(x, des) {
    if (x == null || !isFinite(x)) return null;
    const k = Math.pow(10, des || 0);
    return Math.round((x + Number.EPSILON * Math.sign(x)) * k) / k;
  }
  // „1 234,5“, „1.234,5“, „1,234.5“, „45.5“, „45,5“ → číslo; prázdné → null
  function precti(x) {
    if (x == null) return null;
    if (typeof x === 'number') return isFinite(x) ? x : null;
    let s = String(x).trim().replace(/[\s']/g, '').replace(/(Kč|CZK|km|kWh|kg|l)$/i, '');
    if (!s) return null;
    const c = s.lastIndexOf(','), t = s.lastIndexOf('.');
    if (c >= 0 && t >= 0) s = c > t ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (c >= 0) s = (s.match(/,/g).length > 1) ? s.replace(/,/g, '') : s.replace(',', '.');
    else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    if (!/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null;
    const n = Number(s);
    return isFinite(n) ? n : null;
  }
  function soucet(pole, f) { let s = 0; for (const x of pole) s += f ? (f(x) || 0) : (x || 0); return s; }

  // datum = řetězec 'YYYY-MM-DD'; den = počet dní od 1970-01-01 (UTC, bez letního času)
  function den(d) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || '');
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN;
  }
  function zDne(n) {
    const d = new Date(Math.round(n) * 864e5);
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0');
  }
  function dnesni(datum) {
    const d = datum || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function pridejMesice(d, n) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || '');
    if (!m) return '';
    let r = +m[1], mes = +m[2] - 1 + n;
    r += Math.floor(mes / 12); mes = ((mes % 12) + 12) % 12;
    const posledni = new Date(Date.UTC(r, mes + 1, 0)).getUTCDate();
    return r + '-' + String(mes + 1).padStart(2, '0') + '-' + String(Math.min(+m[3], posledni)).padStart(2, '0');
  }
  function platneDatum(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return false;
    return zDne(den(d)) === d;
  }
  function klicCasu(z) { return (z.datum || '') + 'T' + (z.cas || '00:00'); }
  function porovnejTankovani(a, b) {
    return klicCasu(a).localeCompare(klicCasu(b)) || (a.tacho || 0) - (b.tacho || 0);
  }

  // ── vozidlo ─────────────────────────────────────────────────────────────────
  function palivaVozidla(v) {
    const p = POHONY[v && v.pohon] || POHONY.benzin;
    return p.paliva.map(x => x || (v && v.spalovaci === 'nafta' ? 'nafta' : 'benzin'));
  }
  function jednotka(palivo) { return (PALIVA[palivo] || PALIVA.benzin).jednotka; }
  function kapacita(v, palivo) {
    if (!v) return null;
    if (palivo === 'elektro') return v.baterie || null;
    if (palivo === 'lpg' || palivo === 'cng') return v.nadrzAlt || null;
    return v.nadrz || null;
  }
  function normaSpotreby(v, palivo) {
    if (!v) return null;
    if (palivo === 'elektro') return v.normaEl || null;
    if (palivo === 'lpg' || palivo === 'cng') return v.normaAlt || null;
    return v.normaSpal || null;
  }

  // ── datový objekt ───────────────────────────────────────────────────────────
  function prazdna() {
    return { verze: VERZE, vozidla: [], tankovani: [], naklady: [], pripominky: [], nastaveni: vychoziNastaveni() };
  }
  function vychoziNastaveni() {
    return { aktivniVozidlo: null, pohled: 'prehled', obdobi: '12m', obdobiOd: '', obdobiDo: '',
      posledni: {}, co2: {}, predstihDni: 30, predstihKm: 1000, klouzavy: 3 };
  }
  function cisloNeboNull(x) { const n = precti(x); return n == null ? null : n; }
  function normalizujVozidlo(v) {
    return {
      id: String(v.id || noveId()), nazev: String(v.nazev || 'Vozidlo'), spz: v.spz || '', vin: v.vin || '',
      rok: cisloNeboNull(v.rok), pohon: POHONY[v.pohon] ? v.pohon : 'benzin',
      spalovaci: v.spalovaci === 'nafta' ? 'nafta' : 'benzin',
      nadrz: cisloNeboNull(v.nadrz), nadrzAlt: cisloNeboNull(v.nadrzAlt), baterie: cisloNeboNull(v.baterie),
      norma: v.norma === 'NEDC' ? 'NEDC' : 'WLTP',
      normaSpal: cisloNeboNull(v.normaSpal), normaAlt: cisloNeboNull(v.normaAlt), normaEl: cisloNeboNull(v.normaEl),
      tachoStart: cisloNeboNull(v.tachoStart), datumPorizeni: v.datumPorizeni || '', cenaPorizeni: cisloNeboNull(v.cenaPorizeni),
      hodnotaNyni: cisloNeboNull(v.hodnotaNyni), archiv: !!v.archiv, datumProdeje: v.datumProdeje || '',
      cenaProdeje: cisloNeboNull(v.cenaProdeje), poznamka: v.poznamka || '',
    };
  }
  function normalizujTankovani(t) {
    const z = {
      id: String(t.id || noveId()), vozidloId: String(t.vozidloId || ''), datum: t.datum || '', cas: t.cas || '',
      tacho: cisloNeboNull(t.tacho), mnozstvi: cisloNeboNull(t.mnozstvi),
      jednotkovaCena: cisloNeboNull(t.jednotkovaCena), celkem: cisloNeboNull(t.celkem),
      palivo: PALIVA[t.palivo] ? t.palivo : 'benzin', druh: t.druh || '',
      plna: t.plna !== false, vynechano: !!t.vynechano, stanice: t.stanice || '', poznamka: t.poznamka || '',
      jizda: JIZDA[t.jizda] ? t.jizda : '', nabijeni: NABIJENI[t.nabijeni] ? t.nabijeni : '',
    };
    const c = dopoctiCenu(z.mnozstvi, z.jednotkovaCena, z.celkem, z.celkem != null && z.jednotkovaCena == null ? 'celkem' : 'jednotka');
    z.jednotkovaCena = c.jednotkovaCena; z.celkem = c.celkem;
    return z;
  }
  function normalizujNaklad(n) {
    return {
      id: String(n.id || noveId()), vozidloId: String(n.vozidloId || ''), datum: n.datum || '',
      kategorie: KATEGORIE[n.kategorie] ? n.kategorie : 'ostatni', castka: cisloNeboNull(n.castka) || 0,
      tacho: cisloNeboNull(n.tacho), poznamka: n.poznamka || '',
      opakovani: OPAKOVANI[n.opakovani] ? n.opakovani : '', opakovatDo: n.opakovatDo || '',
    };
  }
  function normalizujPripominku(p) {
    return {
      id: String(p.id || noveId()), vozidloId: String(p.vozidloId || ''), typ: TYPY_PRIPOMINEK[p.typ] ? p.typ : 'vlastni',
      nazev: p.nazev || (TYPY_PRIPOMINEK[p.typ] || TYPY_PRIPOMINEK.vlastni).nazev,
      datum: p.datum || '', km: cisloNeboNull(p.km), opakovaniMes: cisloNeboNull(p.opakovaniMes) || 0,
      opakovaniKm: cisloNeboNull(p.opakovaniKm) || 0, predstihDni: cisloNeboNull(p.predstihDni),
      predstihKm: cisloNeboNull(p.predstihKm), poznamka: p.poznamka || '', hotovo: !!p.hotovo,
      historie: Array.isArray(p.historie) ? p.historie.slice(-50) : [],
    };
  }
  function normalizuj(d) {
    if (!d || typeof d !== 'object') return prazdna();
    if (Array.isArray(d.cars) && Array.isArray(d.records)) return migruj(d, null);
    const o = prazdna();
    o.vozidla = (d.vozidla || []).map(normalizujVozidlo);
    o.tankovani = (d.tankovani || []).map(normalizujTankovani);
    o.naklady = (d.naklady || []).map(normalizujNaklad);
    o.pripominky = (d.pripominky || []).map(normalizujPripominku);
    o.nastaveni = Object.assign(vychoziNastaveni(), d.nastaveni || {});
    o.tankovani.sort(porovnejTankovani);
    return o;
  }
  function jeNovyFormat(d) { return !!(d && typeof d === 'object' && Array.isArray(d.vozidla)); }
  function jeStaryFormat(d) { return !!(d && typeof d === 'object' && Array.isArray(d.cars) && Array.isArray(d.records)); }

  // ── migrace ze staré stránky (cartracker_db) ────────────────────────────────
  function palivoZeStareho(f) {
    const s = String(f || '').toLowerCase();
    if (/naft|diesel/.test(s)) return 'nafta';
    if (/lpg/.test(s)) return 'lpg';
    if (/cng/.test(s)) return 'cng';
    if (/elekt/.test(s)) return 'elektro';
    return 'benzin';
  }
  function pohonZPaliv(paliva) {
    const m = new Set(paliva);
    if (m.has('lpg')) return 'lpg';
    if (m.has('cng')) return 'cng';
    if (m.has('elektro')) return m.size > 1 ? 'phev' : 'elektro';
    if (m.has('nafta') && !m.has('benzin')) return 'nafta';
    return 'benzin';
  }
  function migruj(stara, posledniFormular) {
    const o = prazdna();
    const zaznamy = Array.isArray(stara && stara.records) ? stara.records : [];
    for (const c of (stara && stara.cars) || []) {
      const paliva = zaznamy.filter(r => String(r.carId) === String(c.id)).map(r => palivoZeStareho(r.fuel));
      const pohon = pohonZPaliv(paliva);
      o.vozidla.push(normalizujVozidlo({
        id: c.id, nazev: c.name, rok: c.year, pohon,
        spalovaci: paliva.includes('nafta') ? 'nafta' : 'benzin',
        nadrz: pohon === 'elektro' ? null : (c.tankSize || null),
        baterie: pohon === 'elektro' ? (c.tankSize || null) : null,
        tachoStart: c.initOdo || null,
      }));
    }
    for (const r of zaznamy) {
      const palivo = palivoZeStareho(r.fuel);
      const cena = precti(r.price);
      o.tankovani.push(normalizujTankovani({
        id: r.id, vozidloId: r.carId, datum: r.date, tacho: r.odo, mnozstvi: r.liters,
        jednotkovaCena: cena ? cena : null, palivo,
        druh: r.fuel && r.fuel !== PALIVA[palivo].nazev ? String(r.fuel) : '',
        plna: r.full !== false && r.full !== 0 && r.full !== '0', poznamka: r.note || '',
      }));
    }
    o.tankovani.sort(porovnejTankovani);
    if (o.vozidla.length) o.nastaveni.aktivniVozidlo = o.vozidla[0].id;
    if (posledniFormular && typeof posledniFormular === 'object') {
      const p = palivoZeStareho(posledniFormular.fuel);
      o.nastaveni.posledni = {
        palivo: posledniFormular.fuel ? p : undefined,
        druh: posledniFormular.fuel && posledniFormular.fuel !== PALIVA[p].nazev ? String(posledniFormular.fuel) : '',
        plna: posledniFormular.full == null ? true : String(posledniFormular.full) !== '0',
        cena: precti(posledniFormular.price),
      };
    }
    return o;
  }

  /* Načtení z úložiště (localStorage nebo jeho náhrada se getItem/setItem/removeItem).
     Starý klíč se po ověřeném zápisu nového smaže. Poškozená data se nepřepisují (poskozeno). */
  function nactiData(ul) {
    const novy = ul.getItem(KLIC);
    if (novy) {
      let d;
      try { d = JSON.parse(novy); } catch (e) { return { data: prazdna(), poskozeno: true, chyba: 'Uložená data jsou poškozená (' + e.message + ').' }; }
      const data = normalizuj(d);
      if (data.nastaveni.migraceHotova && ul.getItem(STARY_KLIC) != null) {
        ul.removeItem(STARY_KLIC); ul.removeItem(STARY_FORMULAR);
      }
      return { data, migrovano: false };
    }
    const stary = ul.getItem(STARY_KLIC);
    if (stary) {
      let st, lf = null;
      try { st = JSON.parse(stary); } catch (e) { return { data: prazdna(), poskozeno: true, chyba: 'Stará data (cartracker_db) se nepodařilo přečíst.' }; }
      try { lf = JSON.parse(ul.getItem(STARY_FORMULAR) || 'null'); } catch (e) { lf = null; }
      const data = migruj(st, lf);
      data.nastaveni.migraceHotova = true;
      const text = JSON.stringify(data);
      try { ul.setItem(KLIC, text); } catch (e) { return { data, migrovano: true, zapisSelhal: true }; }
      if (ul.getItem(KLIC) === text) { ul.removeItem(STARY_KLIC); ul.removeItem(STARY_FORMULAR); }
      return { data, migrovano: true, pocet: { vozidel: data.vozidla.length, tankovani: data.tankovani.length } };
    }
    return { data: prazdna(), migrovano: false };
  }

  // sloučení importu: vše dostane nová id (opakovaný import se nepřepíše, jen přidá)
  function sluc(cil, zdroj) {
    const mapa = {};
    for (const v of zdroj.vozidla) { const n = Object.assign({}, v, { id: noveId() }); mapa[v.id] = n.id; cil.vozidla.push(n); }
    const prevod = x => Object.assign({}, x, { id: noveId(), vozidloId: mapa[x.vozidloId] || x.vozidloId });
    cil.tankovani.push(...zdroj.tankovani.filter(x => mapa[x.vozidloId]).map(prevod));
    cil.naklady.push(...zdroj.naklady.filter(x => mapa[x.vozidloId]).map(prevod));
    cil.pripominky.push(...zdroj.pripominky.filter(x => mapa[x.vozidloId]).map(prevod));
    cil.tankovani.sort(porovnejTankovani);
    return { vozidel: zdroj.vozidla.length };
  }

  // ── cena ────────────────────────────────────────────────────────────────────
  // zdroj = co uživatel zadal naposledy ('jednotka' | 'celkem'), druhé se dopočítá
  function dopoctiCenu(mnozstvi, jednotkova, celkem, zdroj) {
    const m = precti(mnozstvi), j = precti(jednotkova), c = precti(celkem);
    if (!(m > 0)) return { jednotkovaCena: j, celkem: c };
    if (zdroj === 'celkem' && c != null) return { jednotkovaCena: zaokrouhli(c / m, 3), celkem: c };
    if (j != null && (c == null || zdroj === 'jednotka')) return { jednotkovaCena: j, celkem: zaokrouhli(m * j, 2) };
    if (c != null) return { jednotkovaCena: j != null ? j : zaokrouhli(c / m, 3), celkem: c };
    return { jednotkovaCena: null, celkem: null };
  }

  // ── tachometr ───────────────────────────────────────────────────────────────
  function predchoziTankovani(db, vozidloId, datum, cas, vynechatId) {
    const k = (datum || '') + 'T' + (cas || '23:59');
    let p = null;
    for (const t of db.tankovani) {
      if (t.vozidloId !== vozidloId || t.id === vynechatId || t.tacho == null) continue;
      if (klicCasu(t) <= k && (!p || porovnejTankovani(p, t) < 0)) p = t;
    }
    return p;
  }
  // denní počítadlo (ujeto od minulého tankování) → stav tachometru
  function tachoZDenniho(db, vozidloId, datum, cas, ujeto, vynechatId) {
    const u = precti(ujeto);
    const p = predchoziTankovani(db, vozidloId, datum, cas, vynechatId);
    const v = db.vozidla.find(x => x.id === vozidloId);
    const zaklad = p ? p.tacho : (v && v.tachoStart != null ? v.tachoStart : null);
    return { tacho: zaklad != null && u != null ? zaokrouhli(zaklad + u, 1) : null, predchozi: p, zaklad };
  }
  // všechny známé stavy tachometru vozidla [{datum, tacho}] podle data
  function odecty(db, vozidloId) {
    const v = db.vozidla.find(x => x.id === vozidloId);
    const o = [];
    if (v && v.tachoStart != null && v.datumPorizeni) o.push({ datum: v.datumPorizeni, tacho: v.tachoStart });
    for (const t of db.tankovani) if (t.vozidloId === vozidloId && t.tacho != null && t.datum) o.push({ datum: t.datum, tacho: t.tacho });
    for (const n of db.naklady) if (n.vozidloId === vozidloId && n.tacho != null && n.datum) o.push({ datum: n.datum, tacho: n.tacho });
    o.sort((a, b) => a.datum.localeCompare(b.datum) || a.tacho - b.tacho);
    // monotónní obálka: chybný nižší údaj by kazil interpolaci
    const out = [];
    for (const x of o) {
      if (out.length && x.tacho < out[out.length - 1].tacho) continue;
      if (out.length && out[out.length - 1].datum === x.datum) out[out.length - 1] = x; else out.push(x);
    }
    return out;
  }
  function aktualniTacho(db, vozidloId) {
    const o = odecty(db, vozidloId);
    if (o.length) return o[o.length - 1].tacho;
    const v = db.vozidla.find(x => x.id === vozidloId);
    return v && v.tachoStart != null ? v.tachoStart : null;
  }
  // lineární interpolace stavu tachometru k datu (mimo rozsah odečtů null)
  function tachoKDatu(od, datum) {
    if (!od.length) return null;
    const d = den(datum);
    if (d < den(od[0].datum) || d > den(od[od.length - 1].datum)) return null;
    for (let i = 0; i < od.length; i++) {
      const b = od[i], db_ = den(b.datum);
      if (db_ === d) return b.tacho;
      if (db_ > d) {
        const a = od[i - 1], da = den(a.datum);
        return a.tacho + (b.tacho - a.tacho) * (d - da) / (db_ - da);
      }
    }
    return od[od.length - 1].tacho;
  }
  // ujeto mezi dvěma daty (obě meze se oříznou na rozsah odečtů)
  function kmMezi(od, zDatum, doDatum) {
    if (od.length < 2) return 0;
    const prvni = od[0].datum, posledni = od[od.length - 1].datum;
    const a = !zDatum || zDatum < prvni ? prvni : zDatum;
    const b = !doDatum || doDatum > posledni ? posledni : doDatum;
    if (a >= b) return 0;
    return Math.max(0, tachoKDatu(od, b) - tachoKDatu(od, a));
  }
  // průměrný denní nájezd z posledního roku odečtů (null, když je dat málo)
  function prumernyNajezdDen(od, okno) {
    if (od.length < 2) return null;
    const konec = od[od.length - 1];
    const hranice = den(konec.datum) - (okno || 365);
    let zac = od[0];
    for (const x of od) if (den(x.datum) <= hranice) zac = x;
    if (den(konec.datum) - den(zac.datum) < 14) zac = od[0];
    const dny = den(konec.datum) - den(zac.datum);
    if (dny < 7) return null;
    return (konec.tacho - zac.tacho) / dny;
  }

  // ── plná–plná ───────────────────────────────────────────────────────────────
  /* Vrací { useky: [...], podleZaznamu: {idZaznamu: usek}, stavZaznamu: {id: 'start'|'doliti'|'konec'|'mimo'|'preruseno'} }.
     Úsek = od plné nádrže (start, její množství se nepočítá) po další plnou nádrž téhož paliva. */
  function retezce(tankovani, vozidloId) {
    const podlePaliva = {};
    for (const t of tankovani) {
      if (vozidloId && t.vozidloId !== vozidloId) continue;
      if (t.tacho == null || !(t.mnozstvi > 0)) continue;
      (podlePaliva[t.palivo] = podlePaliva[t.palivo] || []).push(t);
    }
    const useky = [], podleZaznamu = {}, stavZaznamu = {}, chybne = [];
    for (const palivo of Object.keys(podlePaliva)) {
      const seznam = podlePaliva[palivo].slice().sort(porovnejTankovani);
      let start = null, mn = 0, cena = 0, cenaZnama = true, ids = [];
      const reset = t => { start = t; mn = 0; cena = 0; cenaZnama = true; ids = []; };
      for (const t of seznam) {
        if (t.vynechano) {
          stavZaznamu[t.id] = 'preruseno';
          if (t.plna) reset(t); else reset(null);
          continue;
        }
        if (!start) {
          if (t.plna) { reset(t); stavZaznamu[t.id] = 'start'; } else stavZaznamu[t.id] = 'mimo';
          continue;
        }
        mn += t.mnozstvi; ids.push(t.id);
        if (t.celkem == null) cenaZnama = false; else cena += t.celkem;
        if (!t.plna) { stavZaznamu[t.id] = 'doliti'; continue; }
        const km = t.tacho - start.tacho;
        if (km > 0) {
          const u = {
            palivo, odId: start.id, doId: t.id, od: start.datum, do: t.datum, tachoOd: start.tacho, tachoDo: t.tacho,
            km, mnozstvi: zaokrouhli(mn, 3), cena: cenaZnama ? zaokrouhli(cena, 2) : null, pocet: ids.length, zaznamy: ids,
            spotreba: mn / km * 100, kc100: cenaZnama ? cena / km * 100 : null,
            stanice: start.stanice || '', jizda: t.jizda || '',
          };
          useky.push(u); podleZaznamu[t.id] = u; stavZaznamu[t.id] = 'konec';
        } else {
          chybne.push({ id: t.id, km }); stavZaznamu[t.id] = 'chyba';
        }
        reset(t);
      }
    }
    useky.sort((a, b) => a.do.localeCompare(b.do) || a.tachoDo - b.tachoDo);
    return { useky, podleZaznamu, stavZaznamu, chybne };
  }
  // vážený průměr: celkové množství / celkové km (ne průměr průměrů)
  function vazenyPrumer(useky) {
    const km = soucet(useky, u => u.km), mn = soucet(useky, u => u.mnozstvi);
    return km > 0 ? mn / km * 100 : null;
  }

  // ── období ──────────────────────────────────────────────────────────────────
  function obdobi(nast, dnes) {
    const d = dnes || dnesni();
    const kod = (nast && nast.obdobi) || '12m';
    if (kod === 'vse') return { od: null, do: null, kod };
    if (kod === '12m') return { od: zDne(den(pridejMesice(d, -12)) + 1), do: d, kod };
    if (kod === 'vlastni') return { od: nast.obdobiOd || null, do: nast.obdobiDo || null, kod };
    const m = /^rok:(\d{4})$/.exec(kod);
    if (m) return { od: m[1] + '-01-01', do: m[1] + '-12-31', kod };
    return { od: null, do: null, kod: 'vse' };
  }
  function vObdobi(datum, ob) {
    if (!ob) return true;
    if (ob.od && datum < ob.od) return false;
    if (ob.do && datum > ob.do) return false;
    return true;
  }
  function rokyVDatech(db, vozidloId) {
    const r = new Set();
    for (const t of db.tankovani) if (t.vozidloId === vozidloId && t.datum) r.add(t.datum.slice(0, 4));
    for (const n of db.naklady) if (n.vozidloId === vozidloId && n.datum) r.add(n.datum.slice(0, 4));
    return [...r].sort().reverse();
  }

  // ── náklady ─────────────────────────────────────────────────────────────────
  // opakované náklady rozvine na jednotlivé platby do data doData (včetně)
  function rozvinNaklady(naklady, doData) {
    const out = [];
    for (const n of naklady) {
      if (!n.datum) continue;
      if (!n.opakovani || !OPAKOVANI[n.opakovani]) { out.push(n); continue; }
      const krok = OPAKOVANI[n.opakovani];
      const konec = n.opakovatDo && n.opakovatDo < doData ? n.opakovatDo : doData;
      for (let i = 0; i < 1200; i++) {
        const d = pridejMesice(n.datum, krok * i);
        if (d > konec) break;
        out.push(Object.assign({}, n, { datum: d, poradi: i, zdrojId: n.id, tacho: i === 0 ? n.tacho : null }));
      }
    }
    return out.sort((a, b) => a.datum.localeCompare(b.datum));
  }
  // nejbližší budoucí platby opakovaných nákladů (pro přehled termínů)
  function pristiPlatby(db, vozidloId, dnes, dni) {
    const out = [];
    const hranice = zDne(den(dnes) + (dni || 30));
    for (const n of db.naklady) {
      if (n.vozidloId !== vozidloId || !n.opakovani || !OPAKOVANI[n.opakovani]) continue;
      for (let i = 0; i < 1200; i++) {
        const d = pridejMesice(n.datum, OPAKOVANI[n.opakovani] * i);
        if (n.opakovatDo && d > n.opakovatDo) break;
        if (d > dnes) { if (d <= hranice) out.push({ naklad: n, datum: d }); break; }
      }
    }
    return out.sort((a, b) => a.datum.localeCompare(b.datum));
  }

  // ── statistiky ──────────────────────────────────────────────────────────────
  function co2Faktor(nast, palivo) {
    const f = nast && nast.co2 && precti(nast.co2[palivo]);
    return f != null ? f : CO2_FAKTORY[palivo];
  }
  function statistiky(db, vozidloId, ob, dnes) {
    dnes = dnes || dnesni();
    const v = db.vozidla.find(x => x.id === vozidloId);
    const tank = db.tankovani.filter(t => t.vozidloId === vozidloId);
    const { useky } = retezce(tank, vozidloId);
    const od = odecty(db, vozidloId);
    const doDatum = ob && ob.do && ob.do < dnes ? ob.do : dnes;
    const paliva = {};
    const seznamPaliv = [...new Set(palivaVozidla(v).concat(tank.map(t => t.palivo)))];
    let co2 = 0, nakladPalivo = 0;
    for (const p of seznamPaliv) {
      const us = useky.filter(u => u.palivo === p && vObdobi(u.do, ob));
      const zaz = tank.filter(t => t.palivo === p && vObdobi(t.datum, ob));
      const sCenou = zaz.filter(t => t.celkem != null && t.mnozstvi > 0);
      const usC = us.filter(u => u.cena != null);
      const prumer = vazenyPrumer(us);
      const norma = normaSpotreby(v, p);
      const mnozstvi = soucet(zaz, t => t.mnozstvi);
      const cena = soucet(zaz, t => t.celkem);
      if (!zaz.length && !us.length && !palivaVozidla(v).includes(p)) continue;
      paliva[p] = {
        palivo: p, jednotka: jednotka(p), pocet: zaz.length, pocetUseku: us.length,
        mnozstvi, cena, kmUseku: soucet(us, u => u.km),
        prumer, posledni: us.length ? us[us.length - 1].spotreba : null,
        nejlepsi: us.length ? Math.min(...us.map(u => u.spotreba)) : null,
        nejhorsi: us.length ? Math.max(...us.map(u => u.spotreba)) : null,
        norma, odchylka: prumer != null && norma ? prumer / norma - 1 : null,
        prumCena: soucet(sCenou, t => t.mnozstvi) > 0 ? soucet(sCenou, t => t.celkem) / soucet(sCenou, t => t.mnozstvi) : null,
        kc100: soucet(usC, u => u.km) > 0 ? soucet(usC, u => u.cena) / soucet(usC, u => u.km) * 100 : null,
        co2: mnozstvi * (co2Faktor(db.nastaveni, p) || 0),
      };
      co2 += paliva[p].co2; nakladPalivo += cena;
    }
    const km = kmMezi(od, ob && ob.od, doDatum);
    // rozsah období pokrytý odečty → nájezd za měsíc
    let dnyPokryti = 0;
    if (od.length >= 2) {
      const a = ob && ob.od && ob.od > od[0].datum ? ob.od : od[0].datum;
      const b = doDatum < od[od.length - 1].datum ? doDatum : od[od.length - 1].datum;
      dnyPokryti = Math.max(0, den(b) - den(a));
    }
    const nak = rozvinNaklady(db.naklady.filter(n => n.vozidloId === vozidloId), doDatum).filter(n => vObdobi(n.datum, ob));
    const kategorie = {};
    for (const n of nak) kategorie[n.kategorie] = (kategorie[n.kategorie] || 0) + n.castka;
    const skupiny = { palivo: nakladPalivo };
    for (const [k, c] of Object.entries(kategorie)) { const s = KATEGORIE[k].skupina; skupiny[s] = (skupiny[s] || 0) + c; }
    const ostatni = soucet(nak, n => n.castka);
    const celkem = nakladPalivo + ostatni;
    return {
      paliva, km, dnyPokryti,
      kmMesic: dnyPokryti >= 14 ? km / dnyPokryti * 30.4375 : null,
      kmRok: dnyPokryti >= 14 ? km / dnyPokryti * 365.25 : null,
      nakladPalivo, nakladOstatni: ostatni, nakladCelkem: celkem, kategorie, skupiny, pocetNakladu: nak.length,
      kcKmPalivo: km > 0 ? nakladPalivo / km : null, kcKmCelkem: km > 0 ? celkem / km : null,
      co2, co2Km: km > 0 ? co2 / km * 1000 : null,   // g/km
    };
  }
  // náklady vlastnictví za celou dobu (pořízení → prodej/dnes)
  function nakladyVlastnictvi(db, vozidloId, dnes) {
    dnes = dnes || dnesni();
    const v = db.vozidla.find(x => x.id === vozidloId);
    if (!v) return null;
    const konec = v.archiv && v.datumProdeje ? v.datumProdeje : dnes;
    const provozPalivo = soucet(db.tankovani.filter(t => t.vozidloId === vozidloId && t.datum <= konec), t => t.celkem);
    const provozOstatni = soucet(rozvinNaklady(db.naklady.filter(n => n.vozidloId === vozidloId), konec), n => n.castka);
    const zustatek = v.archiv && v.cenaProdeje != null ? v.cenaProdeje : v.hodnotaNyni;
    const ztrata = v.cenaPorizeni != null && zustatek != null ? v.cenaPorizeni - zustatek : null;
    const od = odecty(db, vozidloId);
    const km = od.length >= 2 ? od[od.length - 1].tacho - od[0].tacho : 0;
    const zac = v.datumPorizeni || (od[0] && od[0].datum) || null;
    const mesicu = zac ? Math.max(0, den(konec) - den(zac)) / 30.4375 : null;
    const celkem = provozPalivo + provozOstatni + (ztrata || 0);
    return {
      provozPalivo, provozOstatni, ztrata, celkem, km, mesicu, zustatek,
      kcKm: km > 0 ? celkem / km : null, kcMesic: mesicu >= 1 ? celkem / mesicu : null,
      cenaPorizeni: v.cenaPorizeni,
    };
  }

  // ── řady pro grafy ──────────────────────────────────────────────────────────
  function mesice(od, doM) {
    const out = [];
    let [r, m] = od.split('-').map(Number);
    const [r2, m2] = doM.split('-').map(Number);
    while (r < r2 || (r === r2 && m <= m2)) {
      out.push(r + '-' + String(m).padStart(2, '0'));
      if (++m > 12) { m = 1; r++; }
      if (out.length > 600) break;
    }
    return out;
  }
  function posledniDenMesice(mes) { const [r, m] = mes.split('-').map(Number); return zDne(Date.UTC(r, m, 0) / 864e5); }
  // měsíční řada: náklady podle skupin, km (interpolace tachometru), spotřeba (vážená) hlavního paliva
  function mesicniRada(db, vozidloId, ob, dnes) {
    dnes = dnes || dnesni();
    const tank = db.tankovani.filter(t => t.vozidloId === vozidloId);
    const vlastni = db.naklady.filter(n => n.vozidloId === vozidloId);
    const od = odecty(db, vozidloId);
    const data = tank.map(t => t.datum).concat(vlastni.map(n => n.datum), od.map(o => o.datum)).filter(Boolean).sort();
    if (!data.length) return [];
    let zac = data[0], kon = data[data.length - 1] > dnes ? data[data.length - 1] : dnes;
    if (ob && ob.od && ob.od > zac) zac = ob.od;
    if (ob && ob.do && ob.do < kon) kon = ob.do;
    if (kon > dnes) kon = dnes;
    if (zac > kon) return [];
    const nak = rozvinNaklady(vlastni, kon);
    const mapa = {};
    for (const mes of mesice(zac.slice(0, 7), kon.slice(0, 7))) mapa[mes] = { mesic: mes, skupiny: {}, celkem: 0, km: 0 };
    const pridej = (mes, sk, c) => { const x = mapa[mes]; if (!x || !c) return; x.skupiny[sk] = (x.skupiny[sk] || 0) + c; x.celkem += c; };
    for (const t of tank) if (vObdobi(t.datum, ob)) pridej(t.datum.slice(0, 7), 'palivo', t.celkem || 0);
    for (const n of nak) if (vObdobi(n.datum, ob)) pridej(n.datum.slice(0, 7), KATEGORIE[n.kategorie].skupina, n.castka);
    for (const x of Object.values(mapa)) {
      const a = zDne(den(x.mesic + '-01') - 1);
      x.km = Math.round(kmMezi(od, a, posledniDenMesice(x.mesic)));
    }
    return Object.values(mapa);
  }
  // průměrná spotřeba podle kalendářního měsíce (sezónnost), vážená
  function sezonnost(useky) {
    const m = Array.from({ length: 12 }, () => ({ km: 0, mn: 0, n: 0 }));
    for (const u of useky) { const i = +u.do.slice(5, 7) - 1; m[i].km += u.km; m[i].mn += u.mnozstvi; m[i].n++; }
    return m.map(x => ({ spotreba: x.km > 0 ? x.mn / x.km * 100 : null, pocet: x.n }));
  }
  function klouzavyPrumer(useky, n) {
    // vážený klouzavý průměr přes posledních n úseků
    return useky.map((_, i) => vazenyPrumer(useky.slice(Math.max(0, i - n + 1), i + 1)));
  }
  // čerpací stanice: počet, průměrná cena (vážená) a spotřeba úseků, které začaly plnou nádrží na stanici
  function stanice(db, vozidloId, palivo, ob) {
    const tank = db.tankovani.filter(t => t.vozidloId === vozidloId && t.palivo === palivo && vObdobi(t.datum, ob));
    const { useky } = retezce(db.tankovani.filter(t => t.vozidloId === vozidloId && t.palivo === palivo), vozidloId);
    const mapa = {};
    const klic = s => (s || '').trim();
    for (const t of tank) {
      const k = klic(t.stanice); if (!k) continue;
      const x = mapa[k] = mapa[k] || { stanice: k, pocet: 0, mnozstvi: 0, mnCena: 0, cena: 0, useky: [] };
      x.pocet++; x.mnozstvi += t.mnozstvi;
      if (t.celkem != null) { x.mnCena += t.mnozstvi; x.cena += t.celkem; }
    }
    for (const u of useky) if (vObdobi(u.do, ob) && mapa[klic(u.stanice)]) mapa[klic(u.stanice)].useky.push(u);
    return Object.values(mapa).map(x => ({
      stanice: x.stanice, pocet: x.pocet, mnozstvi: x.mnozstvi,
      prumCena: x.mnCena > 0 ? x.cena / x.mnCena : null, spotreba: vazenyPrumer(x.useky), pocetUseku: x.useky.length,
    })).sort((a, b) => b.pocet - a.pocet || a.stanice.localeCompare(b.stanice));
  }
  // projekce tachometru: body po měsících na `mesicu` dopředu podle průměrného nájezdu
  function projekceTachometru(od, mesicu) {
    const kmDen = prumernyNajezdDen(od);
    if (kmDen == null || !od.length) return [];
    const posl = od[od.length - 1];
    const out = [{ datum: posl.datum, tacho: posl.tacho }];
    for (let i = 1; i <= (mesicu || 12); i++) {
      const d = pridejMesice(posl.datum, i);
      out.push({ datum: d, tacho: Math.round(posl.tacho + kmDen * (den(d) - den(posl.datum))) });
    }
    return out;
  }

  // ── připomínky ──────────────────────────────────────────────────────────────
  function stavPripominky(p, k) {
    const dnes = k.dnes || dnesni();
    const tacho = k.tacho;
    const kmDen = k.kmDen;
    const predDni = p.predstihDni != null ? p.predstihDni : (k.predstihDni != null ? k.predstihDni : 30);
    const predKm = p.predstihKm != null ? p.predstihKm : (k.predstihKm != null ? k.predstihKm : 1000);
    const zbyvaDni = p.datum ? den(p.datum) - den(dnes) : null;
    const zbyvaKm = p.km != null && tacho != null ? p.km - tacho : null;
    let odhadKm = null;
    if (zbyvaKm != null) odhadKm = zbyvaKm <= 0 ? dnes : (kmDen > 0 ? zDne(den(dnes) + Math.ceil(zbyvaKm / kmDen)) : null);
    let termin = p.datum || null, rozhoduje = p.datum ? 'datum' : null;
    if (odhadKm && (!termin || odhadKm < termin)) { termin = odhadKm; rozhoduje = 'km'; }
    const po = (zbyvaDni != null && zbyvaDni < 0) || (zbyvaKm != null && zbyvaKm <= 0);
    const brzy = !po && ((zbyvaDni != null && zbyvaDni <= predDni) || (zbyvaKm != null && zbyvaKm <= predKm) ||
      (odhadKm != null && den(odhadKm) - den(dnes) <= predDni));
    return {
      stav: p.hotovo ? 'hotovo' : po ? 'po' : brzy ? 'brzy' : 'ok',
      zbyvaDni, zbyvaKm, odhadKm, termin, rozhoduje,
      dniDoTerminu: termin ? den(termin) - den(dnes) : null,
    };
  }
  function seradPripominky(seznam, k) {
    const poradi = { po: 0, brzy: 1, ok: 2, hotovo: 3 };
    return seznam.map(p => ({ p, s: stavPripominky(p, k) }))
      .sort((a, b) => poradi[a.s.stav] - poradi[b.s.stav] || (a.s.termin || '9999').localeCompare(b.s.termin || '9999'));
  }
  // splnění: opakovaná připomínka se posune (od data/km splnění), jednorázová se označí hotová
  function splnPripominku(p, kdy) {
    const n = Object.assign({}, p, { historie: (p.historie || []).concat([{ datum: kdy.datum, tacho: kdy.tacho == null ? null : kdy.tacho }]) });
    if (p.opakovaniMes || p.opakovaniKm) {
      n.datum = p.opakovaniMes ? pridejMesice(kdy.datum, p.opakovaniMes) : '';
      n.km = p.opakovaniKm && kdy.tacho != null ? kdy.tacho + p.opakovaniKm : (p.opakovaniKm ? p.km : null);
      if (!p.opakovaniKm) n.km = null;
      n.hotovo = false;
    } else n.hotovo = true;
    return n;
  }

  // ── kontrola věrohodnosti tankování ─────────────────────────────────────────
  function fmtC(x, des) { return zaokrouhli(x, des).toLocaleString('cs-CZ', { maximumFractionDigits: des }); }
  function fmtD(d) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? (+m[3]) + '. ' + (+m[2]) + '. ' + m[1] : ''; }
  function zkontrolujTankovani(db, z, dnes) {
    dnes = dnes || dnesni();
    const out = [];
    const chyba = text => out.push({ uroven: 'chyba', text });
    const varuj = text => out.push({ uroven: 'varovani', text });
    const v = db.vozidla.find(x => x.id === z.vozidloId);
    if (!v) chyba('Není vybrané vozidlo.');
    if (!platneDatum(z.datum)) chyba('Zadejte platné datum.');
    if (z.tacho == null || !(z.tacho >= 0)) chyba('Zadejte stav tachometru (nebo ujeté km od minulého tankování).');
    if (!(z.mnozstvi > 0)) chyba('Zadejte natankované množství.');
    if (out.length) return out;
    const j = jednotka(z.palivo);
    if (z.datum > dnes) varuj('Datum je v budoucnosti.');
    if (!palivaVozidla(v).includes(z.palivo)) varuj('Toto palivo neodpovídá pohonu vozidla.');
    const ostatni = db.tankovani.filter(t => t.vozidloId === z.vozidloId && t.id !== z.id && t.tacho != null);
    let pred = null, po = null;
    for (const t of ostatni) {
      const c = porovnejTankovani(t, z);
      if (c <= 0 && (!pred || porovnejTankovani(pred, t) < 0)) pred = t;
      else if (c > 0 && (!po || porovnejTankovani(t, po) < 0)) po = t;
    }
    if (pred && pred.tacho > z.tacho) varuj(`Tachometr je nižší než u záznamu z ${fmtD(pred.datum)} (${fmtC(pred.tacho, 0)} km).`);
    if (po && po.tacho < z.tacho) varuj(`Tachometr je vyšší než u pozdějšího záznamu z ${fmtD(po.datum)} (${fmtC(po.tacho, 0)} km).`);
    if (!pred && v.tachoStart != null && z.tacho < v.tachoStart) varuj(`Tachometr je nižší než výchozí stav vozidla (${fmtC(v.tachoStart, 0)} km).`);
    if (ostatni.some(t => t.datum === z.datum && t.tacho === z.tacho && t.palivo === z.palivo)) varuj('Záznam se stejným datem a tachometrem už existuje.');
    const kap = kapacita(v, z.palivo);
    if (kap && z.mnozstvi > kap * 1.05) {
      varuj(z.palivo === 'elektro'
        ? `Množství ${fmtC(z.mnozstvi, 2)} ${j} je větší než kapacita baterie (${fmtC(kap, 1)} ${j}).`
        : `Množství ${fmtC(z.mnozstvi, 2)} ${j} je větší než objem nádrže (${fmtC(kap, 1)} ${j}).`);
    }
    if (z.jednotkovaCena != null && z.jednotkovaCena > 0) {
      const meze = { benzin: [15, 80], nafta: [15, 80], lpg: [8, 40], cng: [15, 80], elektro: [0, 30] }[z.palivo];
      if (meze && (z.jednotkovaCena < meze[0] || z.jednotkovaCena > meze[1])) varuj(`Neobvyklá cena za jednotku: ${fmtC(z.jednotkovaCena, 2)} Kč/${j}.`);
    }
    if (z.plna && !z.vynechano) {
      const zkus = ostatni.filter(t => t.palivo === z.palivo).concat([z]);
      const u = retezce(zkus, z.vozidloId).podleZaznamu[z.id];
      if (u) {
        const norma = normaSpotreby(v, z.palivo);
        const meze = MEZE_SPOTREBY[z.palivo] || [1, 40];
        const mimo = u.spotreba < meze[0] || u.spotreba > meze[1] || (norma && (u.spotreba < norma * 0.45 || u.spotreba > norma * 2.5));
        if (mimo) varuj(`Spotřeba vychází ${fmtC(u.spotreba, 2)} ${j}/100 km (${fmtC(u.mnozstvi, 2)} ${j} na ${fmtC(u.km, 0)} km) – zkontrolujte tachometr a množství, případně označte vynechané tankování.`);
      }
    }
    return out;
  }

  // ── CSV ─────────────────────────────────────────────────────────────────────
  function csvPole(x) {
    const s = x == null ? '' : String(x);
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csvCislo(x, des) {
    if (x == null || x === '' || !isFinite(x)) return '';
    return String(zaokrouhli(x, des == null ? 3 : des)).replace('.', ',');
  }
  function csvText(radky) { return '\uFEFF' + radky.map(r => r.map(csvPole).join(';')).join('\r\n') + '\r\n'; }
  const ANO = 'ano', NE = 'ne';
  function exportTankovaniCsv(db, vozidloId) {
    const tank = db.tankovani.filter(t => !vozidloId || t.vozidloId === vozidloId).slice().sort(porovnejTankovani);
    const { podleZaznamu } = retezce(tank, null);
    const radky = [['Datum', 'Čas', 'Tachometr (km)', 'Množství', 'Jednotka', 'Cena za jednotku (Kč)', 'Celkem (Kč)', 'Palivo',
      'Druh', 'Plná', 'Vynecháno předchozí', 'Stanice', 'Jízda', 'Nabíjení', 'Spotřeba na 100 km', 'Poznámka']];
    for (const t of tank) {
      const u = podleZaznamu[t.id];
      radky.push([t.datum, t.cas, csvCislo(t.tacho, 1), csvCislo(t.mnozstvi, 3), jednotka(t.palivo), csvCislo(t.jednotkovaCena, 3),
        csvCislo(t.celkem, 2), PALIVA[t.palivo].nazev, t.druh, t.plna ? ANO : NE, t.vynechano ? ANO : NE, t.stanice,
        t.jizda ? JIZDA[t.jizda] : '', t.nabijeni ? NABIJENI[t.nabijeni] : '', u ? csvCislo(u.spotreba, 2) : '', t.poznamka]);
    }
    return csvText(radky);
  }
  function exportNakladuCsv(db, vozidloId) {
    const nak = db.naklady.filter(n => !vozidloId || n.vozidloId === vozidloId).slice().sort((a, b) => a.datum.localeCompare(b.datum));
    const radky = [['Datum', 'Kategorie', 'Částka (Kč)', 'Tachometr (km)', 'Opakování', 'Opakovat do', 'Poznámka']];
    for (const n of nak) radky.push([n.datum, KATEGORIE[n.kategorie].nazev, csvCislo(n.castka, 2), csvCislo(n.tacho, 1),
      n.opakovani ? OPAKOVANI_NAZVY[n.opakovani] : '', n.opakovatDo, n.poznamka]);
    return csvText(radky);
  }
  // rozdělení CSV: oddělovač se pozná z hlavičky (; , tabulátor), uvozovky, BOM
  function rozdelCsv(text) {
    text = String(text || '').replace(/^\uFEFF/, '');
    const prvni = text.split(/\r?\n/)[0] || '';
    const kandidati = [';', '\t', ','];
    const odd = kandidati.map(c => [c, prvni.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const radky = [];
    let r = [], pole = '', uvoz = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (uvoz) {
        if (c === '"') { if (text[i + 1] === '"') { pole += '"'; i++; } else uvoz = false; }
        else pole += c;
      } else if (c === '"' && pole === '') uvoz = true;
      else if (c === odd) { r.push(pole); pole = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        r.push(pole); pole = '';
        if (r.some(x => x.trim() !== '')) radky.push(r);
        r = [];
      } else pole += c;
    }
    r.push(pole);
    if (r.some(x => x.trim() !== '')) radky.push(r);
    return { radky, oddelovac: odd };
  }
  function bezDiakritiky(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  // rozpoznání sloupce podle hlavičky (české i anglické názvy); pořadí pravidel je důležité
  const PRAVIDLA_SLOUPCU = [
    ['ignorovat', /spotreb|consumption|l ?100|mpg|km ?l\b|efficien/],
    ['vynechano', /vynech|missed|skipped|chybejici|zapomenut/],
    ['castecna', /castecn|partial|doliti|neplna|not full/],
    ['plna', /^plna|plna nadrz|do plna|full/],
    ['jednotka', /^(jednotka|unit|mj)$/],
    ['jednotkovaCena', /cena za (litr|jednotku|l|kwh|kg)|cena (l|kwh|kg)$|jednotkov|unit ?price|price per|price (l|kwh|gal)|cost per|kc (l|kwh)|czk (l|kwh)/],
    ['celkem', /celkem|celkova|total|zaplaceno|castka|^cost|suma|uhrada/],
    ['cena', /^(cena|price)( kc| czk)?$/],
    ['mnozstvi', /litr|mnozstvi|objem|quantity|volume|liter|litre|natankovan|^kwh|energie|energy|fuel amount|^l$|^kg$/],
    ['ujeto', /ujet|trip|vzdalenost|distance|denni pocit|ujete/],
    ['tacho', /tachometr|tacho|odometer|^odo|mileage|stav km|kilometr|^km$|najeto|nájezd/],
    ['cas', /^(cas|time|hodina)$/],
    ['datum', /datum|date|^den$|^day$/],
    ['druh', /^druh|grade/],
    ['palivo', /palivo|fuel|typ$/],
    ['stanice', /stanice|station|cerpac|pumpa|^misto|location|benzinka/],
    ['jizda', /jizda|driving|styl|rezim/],
    ['nabijeni', /nabijeni|charging|nabijecka/],
    ['poznamka', /poznam|note|comment|komentar|popis/],
  ];
  function rozpoznejSloupce(hlavicka) {
    const mapa = {}, pouzite = new Set();
    hlavicka.forEach((h, i) => {
      const n = bezDiakritiky(h).replace(/[^a-z0-9]+/g, ' ').trim();
      if (!n) return;
      for (const [pole, re] of PRAVIDLA_SLOUPCU) {
        if (re.test(n)) {
          if (pole !== 'ignorovat' && !pouzite.has(pole)) { mapa[i] = pole; pouzite.add(pole); }
          break;
        }
      }
    });
    return mapa;
  }
  function prectiDatum(s, poradi) {
    s = String(s || '').trim();
    let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/.exec(s);
    if (m) return { datum: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, cas: m[4] ? m[4].padStart(2, '0') + ':' + m[5] : '' };
    m = /^(\d{1,2})\s*([./-])\s*(\d{1,2})\s*[./-]\s*(\d{2,4})(?:,?\s+(\d{1,2}):(\d{2}))?/.exec(s);
    if (m) {
      let d = +m[1], mes = +m[3];
      if (m[2] === '/' && poradi === 'md') { d = +m[3]; mes = +m[1]; }
      let r = +m[4]; if (r < 100) r += 2000;
      const datum = `${r}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      return { datum, cas: m[5] ? m[5].padStart(2, '0') + ':' + m[6] : '' };
    }
    return null;
  }
  function prectiAnoNe(s) {
    const n = bezDiakritiky(s).trim();
    if (n === '') return null;
    if (/^(ano|a|yes|y|true|1|x|plna|full|✓|✔)$/.test(n)) return true;
    if (/^(ne|n|no|false|0|-|castecna|partial)$/.test(n)) return false;
    return null;
  }
  function prectiPalivo(s, vychozi) {
    const n = bezDiakritiky(s);
    if (!n.trim()) return vychozi;
    if (/naft|diesel|hvo/.test(n)) return 'nafta';
    if (/lpg|autoplyn/.test(n)) return 'lpg';
    if (/cng/.test(n)) return 'cng';
    if (/elekt|kwh|electric|charg/.test(n)) return 'elektro';
    if (/benz|natural|petrol|gasoline|super|e10|e5|95|98|100/.test(n)) return 'benzin';
    return vychozi;
  }
  function prectiVolbu(s, mapa) {
    const n = bezDiakritiky(s).trim();
    if (!n) return '';
    for (const [k, nazev] of Object.entries(mapa)) if (k && (n === k || n === bezDiakritiky(nazev))) return k;
    if (/mest|city|urban/.test(n)) return mapa.mesto ? 'mesto' : '';
    if (/dalnic|highway|motorway/.test(n)) return mapa.dalnice ? 'dalnice' : '';
    if (/komb|mix/.test(n)) return mapa.kombi ? 'kombi' : '';
    if (/doma|home/.test(n)) return mapa.doma ? 'doma' : '';
    if (/\bdc\b|rychl|fast/.test(n)) return mapa.dc ? 'dc' : '';
    if (/\bac\b|verej|public/.test(n)) return mapa.ac ? 'ac' : '';
    return '';
  }
  function median(p) { const s = p.filter(x => x != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; }
  /* Import tankování z CSV pro dané vozidlo → { zaznamy, mapovani, hlavicka, chyby, preskoceno }.
     Záznamy jsou normalizované (bez uložení), dopočítá cenu a tachometr z ujetých km. */
  function importTankovaniCsv(text, db, vozidloId, vynucenaMapa) {
    const { radky } = rozdelCsv(text);
    const v = db.vozidla.find(x => x.id === vozidloId);
    const vychoziPalivo = palivaVozidla(v)[0];
    if (radky.length < 2) return { zaznamy: [], mapovani: {}, hlavicka: radky[0] || [], chyby: [{ radek: 0, text: 'Soubor nemá hlavičku a data.' }], preskoceno: 0 };
    const hlavicka = radky[0];
    const mapa = vynucenaMapa ? Object.assign({}, vynucenaMapa) : rozpoznejSloupce(hlavicka);
    const sloupec = pole => { for (const [i, p] of Object.entries(mapa)) if (p === pole) return +i; return -1; };
    // „cena“ bez upřesnění: malé hodnoty = za jednotku, velké = celkem
    const iCena = sloupec('cena');
    if (iCena >= 0 && !vynucenaMapa) {
      const med = median(radky.slice(1).map(r => precti(r[iCena])));
      mapa[iCena] = (sloupec('jednotkovaCena') < 0 && med != null && med < 100) ? 'jednotkovaCena' : (sloupec('celkem') < 0 ? 'celkem' : 'jednotkovaCena');
    }
    // pořadí dne a měsíce u zápisu s lomítky
    const iDat = sloupec('datum');
    let poradi = 'dm';
    if (iDat >= 0) {
      for (const r of radky.slice(1)) {
        const m = /^(\d{1,2})\/(\d{1,2})\//.exec(String(r[iDat] || '').trim());
        if (m && +m[2] > 12) { poradi = 'md'; break; }
        if (m && +m[1] > 12) { poradi = 'dm'; break; }
      }
    }
    const chyby = [], zaznamy = [];
    if (iDat < 0) chyby.push({ radek: 1, text: 'Nenalezen sloupec s datem.' });
    if (sloupec('mnozstvi') < 0) chyby.push({ radek: 1, text: 'Nenalezen sloupec s množstvím (litry, kWh).' });
    if (sloupec('tacho') < 0 && sloupec('ujeto') < 0) chyby.push({ radek: 1, text: 'Nenalezen sloupec s tachometrem ani s ujetými km.' });
    if (chyby.length) return { zaznamy, mapovani: mapa, hlavicka, chyby, preskoceno: radky.length - 1 };
    const pracovni = { vozidla: db.vozidla, tankovani: db.tankovani.filter(t => t.vozidloId === vozidloId).slice() };
    let preskoceno = 0;
    const hod = (r, pole) => { const i = sloupec(pole); return i >= 0 ? r[i] : undefined; };
    const nacteno = [];
    radky.slice(1).forEach((r, i) => {
      const cisloRadku = i + 2;
      const dt = prectiDatum(hod(r, 'datum'), poradi);
      const mn = precti(hod(r, 'mnozstvi'));
      if (!dt || !platneDatum(dt.datum)) { chyby.push({ radek: cisloRadku, text: 'Neplatné datum: ' + (hod(r, 'datum') || '') }); preskoceno++; return; }
      if (!(mn > 0)) { chyby.push({ radek: cisloRadku, text: 'Chybí množství.' }); preskoceno++; return; }
      const cas = sloupec('cas') >= 0 ? (String(hod(r, 'cas') || '').trim().match(/^(\d{1,2}):(\d{2})/) || []).slice(1).map((x, k) => k ? x : x.padStart(2, '0')).join(':') : dt.cas;
      let plna = true;
      if (sloupec('plna') >= 0) { const b = prectiAnoNe(hod(r, 'plna')); if (b != null) plna = b; }
      else if (sloupec('castecna') >= 0) { const b = prectiAnoNe(hod(r, 'castecna')); if (b != null) plna = !b; }
      nacteno.push({ r, cisloRadku, datum: dt.datum, cas, mn, plna });
    });
    nacteno.sort((a, b) => (a.datum + a.cas).localeCompare(b.datum + b.cas));
    for (const x of nacteno) {
      const r = x.r;
      let tacho = precti(hod(r, 'tacho'));
      if (tacho == null && sloupec('ujeto') >= 0) tacho = tachoZDenniho(pracovni, vozidloId, x.datum, x.cas, hod(r, 'ujeto')).tacho;
      if (tacho == null) { chyby.push({ radek: x.cisloRadku, text: 'Chybí tachometr.' }); preskoceno++; continue; }
      const palivo = prectiPalivo(hod(r, 'palivo'), sloupec('jednotka') >= 0 && /kwh/i.test(hod(r, 'jednotka') || '') ? 'elektro' : vychoziPalivo);
      const z = normalizujTankovani({
        vozidloId, datum: x.datum, cas: x.cas, tacho, mnozstvi: x.mn,
        jednotkovaCena: precti(hod(r, 'jednotkovaCena')), celkem: precti(hod(r, 'celkem')),
        palivo, druh: (hod(r, 'druh') || '').trim() || ((hod(r, 'palivo') || '').trim() !== PALIVA[palivo].nazev ? (hod(r, 'palivo') || '').trim() : ''),
        plna: x.plna, vynechano: prectiAnoNe(hod(r, 'vynechano')) === true, stanice: (hod(r, 'stanice') || '').trim(),
        poznamka: (hod(r, 'poznamka') || '').trim(), jizda: prectiVolbu(hod(r, 'jizda'), JIZDA), nabijeni: prectiVolbu(hod(r, 'nabijeni'), NABIJENI),
      });
      const duplicitni = pracovni.tankovani.some(t => t.datum === z.datum && Math.abs(t.tacho - z.tacho) < 0.5 && Math.abs(t.mnozstvi - z.mnozstvi) < 0.01);
      if (duplicitni) { z.duplicitni = true; }
      zaznamy.push(z); pracovni.tankovani.push(z);
    }
    return { zaznamy, mapovani: mapa, hlavicka, chyby, preskoceno };
  }

  // ── ukázková data (deterministická, jen v paměti) ───────────────────────────
  function nahoda(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function ukazkovaData(dnes) {
    dnes = dnes || dnesni();
    const R = nahoda(20261201);
    const d = prazdna();
    const stanice = { nafta: ['OMV Brno, Hradecká', 'Shell Olomouc', 'MOL Jihlava D1', 'Orlen Benzina Praha', 'Globus Brno'],
      benzin: ['Orlen Benzina Praha', 'MOL Jihlava D1', 'Tank ONO Brno', 'Shell Olomouc'], lpg: ['Tank ONO Brno', 'Prim Brno-Líšeň', 'Orlen Benzina Praha'],
      elektro: ['Doma', 'ČEZ Brno Olympia', 'PRE Praha Chodov', 'Ionity D1 Velké Meziříčí'] };
    const vozy = [
      { nazev: 'Škoda Octavia Combi 2.0 TDI', spz: '7B4 2186', rok: 2019, pohon: 'nafta', nadrz: 50, normaSpal: 4.8, tachoStart: 86400,
        cenaPorizeni: 389000, hodnotaNyni: 268000, roku: 2.3, zakl: { nafta: 5.4 }, cena: { nafta: 36.2 }, denKm: 62 },
      { nazev: 'Hyundai Kona Electric', spz: '2BM 7731', rok: 2022, pohon: 'elektro', baterie: 64, normaEl: 14.7, tachoStart: 21500,
        cenaPorizeni: 629000, hodnotaNyni: 455000, roku: 1.6, zakl: { elektro: 15.6 }, cena: { elektro: 5.2 }, denKm: 38 },
      { nazev: 'Dacia Duster LPG', spz: '3BE 0912', rok: 2021, pohon: 'lpg', nadrz: 50, nadrzAlt: 40, normaSpal: 7.0, normaAlt: 8.9,
        tachoStart: 41800, cenaPorizeni: 318000, hodnotaNyni: 241000, roku: 1.2, zakl: { lpg: 9.4, benzin: 0.7 }, cena: { lpg: 16.4, benzin: 37.9 }, denKm: 45 },
    ];
    for (const z of vozy) {
      const v = normalizujVozidlo(Object.assign({}, z, { id: noveId() }));
      const start = zDne(den(dnes) - Math.round(z.roku * 365));
      v.datumPorizeni = start;
      d.vozidla.push(v);
      const paliva = Object.keys(z.zakl);
      const nadrze = {}, hladina = {};
      for (const p of paliva) { nadrze[p] = kapacita(v, p); hladina[p] = nadrze[p] * 0.8; }
      let tacho = z.tachoStart, vynechat = false, uzVynechano = false;
      for (let n = den(start) + 1; n <= den(dnes); n++) {
        const datum = zDne(n);
        const mes = +datum.slice(5, 7), vikend = new Date(n * 864e5).getUTCDay() % 6 === 0;
        let km = vikend ? (R() < 0.35 ? 80 + R() * 220 : R() * 25) : z.denKm * (0.6 + R() * 0.8);
        if (R() < 0.012) km += 300 + R() * 350;
        km = Math.round(km);
        const zima = [12, 1, 2].includes(mes) ? 1.14 : [11, 3].includes(mes) ? 1.07 : [6, 7, 8].includes(mes) ? 0.96 : 1;
        let hodina = 7;
        // jízda po kusech max. 80 km, aby se na dlouhé cestě tankovalo cestou (nádrž nejde do minusu)
        for (let zbyva = km; zbyva > 0; zbyva -= 80) {
        const kus = Math.min(80, zbyva);
        tacho += kus;
        for (const p of paliva) {
          const spotr = z.zakl[p] * (p === 'elektro' ? zima * zima : zima) * (0.95 + R() * 0.1);
          hladina[p] -= kus * spotr / 100;
          const prah = p === 'elektro' ? 0.3 : 0.2;
          if (hladina[p] < nadrze[p] * prah) {
            const castecne = R() < 0.18;
            const mn = castecne ? nadrze[p] * (0.25 + R() * 0.25) : nadrze[p] - Math.max(0, hladina[p]);
            hladina[p] = Math.max(0, hladina[p]) + mn;
            if (!uzVynechano && !castecne && n > den(start) + 200 && R() < 0.05 && p === paliva[0]) { vynechat = true; uzVynechano = true; continue; }
            const doma = p === 'elektro' && R() < 0.7;
            const cenaJ = p === 'elektro' ? (doma ? 4.6 + R() * 0.4 : 9 + R() * 6)
              : z.cena[p] * (1 + 0.06 * Math.sin(n / 70)) * (0.97 + R() * 0.06);
            const sez = stanice[p];
            const t = normalizujTankovani({
              vozidloId: v.id, datum, cas: String(Math.min(23, hodina++)).padStart(2, '0') + ':' + String(Math.floor(R() * 60)).padStart(2, '0'),
              tacho, mnozstvi: zaokrouhli(mn, 2), jednotkovaCena: zaokrouhli(cenaJ, 2), palivo: p,
              druh: p === 'benzin' ? 'Natural 95' : '', plna: !castecne, vynechano: vynechat && p === paliva[0],
              stanice: p === 'elektro' ? (doma ? 'Doma' : sez[1 + Math.floor(R() * (sez.length - 1))]) : sez[Math.floor(R() * sez.length)],
              nabijeni: p === 'elektro' ? (doma ? 'doma' : (R() < 0.5 ? 'dc' : 'ac')) : '',
              jizda: R() < 0.25 ? 'dalnice' : R() < 0.3 ? 'mesto' : '',
              poznamka: castecne ? 'Jen dolití' : '',
            });
            if (p === paliva[0]) vynechat = false;
            d.tankovani.push(t);
          }
        }
        }
      }
      // náklady
      const N = (datum, kategorie, castka, extra) => d.naklady.push(normalizujNaklad(Object.assign({ vozidloId: v.id, datum, kategorie, castka }, extra || {})));
      const tachoK = datum => { const o = odecty(d, v.id); const x = tachoKDatu(o, datum); return x == null ? null : Math.round(x); };
      N(zDne(den(start) + 3), 'pov', z.pohon === 'elektro' ? 4200 : 3900, { opakovani: 'rok', poznamka: 'Povinné ručení' });
      if (z.pohon !== 'lpg') N(zDne(den(start) + 3), 'havarijni', 9800, { opakovani: 'rok' });
      if (z.pohon === 'elektro') N(zDne(den(start) + 1), 'leasing', 6900, { opakovani: 'mesic', opakovatDo: zDne(den(start) + 400), poznamka: 'Splátky úvěru' });
      for (let i = 0; i < z.roku; i++) {
        const sd = zDne(den(start) + 150 + i * 365);
        if (sd <= dnes) N(sd, 'servis', 5200 + Math.round(R() * 3000), { tacho: tachoK(sd), poznamka: 'Pravidelný servis, olej a filtry' });
        const pz = zDne(den(start) + 60 + i * 365);
        if (pz <= dnes) N(pz, 'pneu', 900, { poznamka: 'Přezutí' });
        const zn = zDne(den(start) + 20 + i * 365);
        if (zn <= dnes && z.pohon !== 'elektro') N(zn, 'znamka', 2440, { poznamka: 'Roční dálniční známka' });
      }
      N(zDne(den(start) + 230), 'myti', 350);
      N(zDne(den(start) + 320), 'parkovani', 180, { poznamka: 'Parkování centrum' });
      if (z.pohon === 'nafta') { N(zDne(den(start) + 400), 'oprava', 12800, { tacho: tachoK(zDne(den(start) + 400)), poznamka: 'Výměna spojky' }); N(zDne(den(start) + 280), 'kapaliny', 420, { poznamka: 'AdBlue 10 l' }); N(zDne(den(start) + 500), 'pokuty', 1000, { poznamka: 'Rychlost v obci' }); N(zDne(den(start) + 600), 'stk', 1900, { poznamka: 'STK + emise' }); }
      if (z.pohon === 'lpg') N(zDne(den(start) + 200), 'stk', 650, { poznamka: 'Revize LPG' });
      // připomínky
      const aktual = aktualniTacho(d, v.id);
      const P = (typ, extra) => d.pripominky.push(normalizujPripominku(Object.assign({ vozidloId: v.id, typ,
        opakovaniMes: TYPY_PRIPOMINEK[typ].mes, opakovaniKm: TYPY_PRIPOMINEK[typ].km }, extra)));
      P('stk', { datum: zDne(den(dnes) + (z.pohon === 'nafta' ? 24 : 400)) });
      P('pov', { datum: pridejMesice(zDne(den(start) + 3), 12 * Math.ceil(z.roku)) });
      P('servis', { datum: zDne(den(dnes) + (z.pohon === 'nafta' ? 75 : 160)), km: Math.round((aktual + (z.pohon === 'nafta' ? 650 : 6200)) / 100) * 100 });
      if (z.pohon !== 'elektro') P('znamka', { datum: zDne(den(dnes) - 3) });
      P('pneuZima', { datum: (+dnes.slice(0, 4) + (dnes.slice(5) > '10-15' ? 1 : 0)) + '-10-15' });
    }
    d.tankovani.sort(porovnejTankovani);
    d.nastaveni.aktivniVozidlo = d.vozidla[0].id;
    return d;
  }

  const api = {
    VERZE, KLIC, STARY_KLIC, STARY_FORMULAR, PALIVA, POHONY, KATEGORIE, SKUPINY, OPAKOVANI, OPAKOVANI_NAZVY, TYPY_PRIPOMINEK,
    JIZDA, NABIJENI, CO2_FAKTORY, CO2_ZDROJ, MEZE_SPOTREBY,
    noveId, zaokrouhli, precti, den, zDne, dnesni, pridejMesice, platneDatum, porovnejTankovani, fmtD,
    palivaVozidla, jednotka, kapacita, normaSpotreby,
    prazdna, vychoziNastaveni, normalizuj, normalizujVozidlo, normalizujTankovani, normalizujNaklad, normalizujPripominku,
    jeNovyFormat, jeStaryFormat, migruj, nactiData, sluc,
    dopoctiCenu, predchoziTankovani, tachoZDenniho, odecty, aktualniTacho, tachoKDatu, kmMezi, prumernyNajezdDen,
    retezce, vazenyPrumer, obdobi, vObdobi, rokyVDatech, rozvinNaklady, pristiPlatby, co2Faktor,
    statistiky, nakladyVlastnictvi, mesicniRada, sezonnost, klouzavyPrumer, stanice, projekceTachometru,
    stavPripominky, seradPripominky, splnPripominku, zkontrolujTankovani,
    exportTankovaniCsv, exportNakladuCsv, rozdelCsv, rozpoznejSloupce, prectiDatum, importTankovaniCsv,
    ukazkovaData,
  };
  koren.AUTO_JADRO = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
