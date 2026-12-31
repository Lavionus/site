/* ============================================================
   vyuctovani_najmu/jadro.js – výpočty vyúčtování služeb k bytu (bez DOM).
   V prohlížeči window.VYUCTOVANI, v node module.exports
   (test _test/vyuctovani_najmu_test.js).

   Zásady:
   • peníze se rozdělují v celých haléřích (největší zbytky), součet
     podílů je proto vždy přesně celý náklad;
   • období a nájmy jsou včetně krajních dnů, uvnitř [od, do) v číslech dnů;
   • „úsek“ = jeden nájemce v jednom bytě v zúčtovacím období, nebo doba,
     kdy byt nikdo neužíval (tu nese pronajímatel – § 5 odst. 7 vyhl. 269/2015).

   Právní předpisy čtené 30. 12. 2026: zákon 67/2013 Sb. (znění od 1. 1. 2026
   i od 1. 1. 2027), vyhláška 269/2015 Sb. (znění od 1. 1. 2024), občanský
   zákoník § 2235–2301 (beze změny k 1. 1. 2027), vyhl. 428/2001 Sb. příl. 12,
   nařízení vlády 351/2013 Sb. § 2.
   ============================================================ */
(function (koren) {
  'use strict';

  const DATA = typeof module !== 'undefined' && module.exports ? require('./data.js') : koren.VYUCTOVANI_DATA;   // sazby a limity, které stárnou
  const VERZE = 1, KLIC = 'webapp_vyuctovani_najmu';
  const DEN_MS = 86400000;

  /* ---------- datum ---------- */
  function den(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return NaN;
    const d = Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DEN_MS);
    return iso1(d) === m[0] ? d : NaN;            // 2026-02-30 není datum
  }
  function iso1(d) { return new Date(d * DEN_MS).toISOString().slice(0, 10); }
  function jeDatum(s) { return !isNaN(den(s)); }
  function dnuVMesici(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function datumCz(s) {
    if (!jeDatum(s)) return '';
    const [y, m, d] = s.split('-').map(Number);
    return d + '. ' + m + '. ' + y;
  }
  const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];
  function mesicCz(ym, kratce) { const [y, m] = ym.split('-').map(Number); return kratce ? m + '/' + String(y).slice(2) : MESICE[m - 1] + ' ' + y; }
  /** Přičte měsíce; konec lhůty podle § 605 odst. 2 OZ (není-li takový den, poslední den měsíce). */
  function pridejMesice(iso, k) {
    const [y, m, d] = iso.split('-').map(Number);
    const n = y * 12 + (m - 1) + k, ry = Math.floor(n / 12), rm = n - ry * 12 + 1;
    return ry + '-' + String(rm).padStart(2, '0') + '-' + String(Math.min(d, dnuVMesici(ry, rm))).padStart(2, '0');
  }
  function pridejDny(iso, k) { return iso1(den(iso) + k); }
  /** Kalendářní měsíce, do kterých zasahuje [a, b) → [{ym, od, do, dni, dnu}] */
  function mesiceV(a, b) {
    const out = [];
    let x = a;
    while (x < b) {
      const [y, m] = iso1(x).split('-').map(Number);
      const zac = Math.round(Date.UTC(y, m - 1, 1) / DEN_MS), dnu = dnuVMesici(y, m), k = Math.min(b, zac + dnu);
      out.push({ ym: y + '-' + String(m).padStart(2, '0'), od: x, do: k, dni: k - x, dnu });
      x = k;
    }
    return out;
  }
  function velikonocniNedele(y) {                 // gregoriánský výpočet (Meeus/Jones/Butcher)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mm = Math.floor((h + l - 7 * m + 114) / 31), dd = (h + l - 7 * m + 114) % 31 + 1;
    return Math.round(Date.UTC(y, mm - 1, dd) / DEN_MS);
  }
  const PEVNE_SVATKY = ['01-01', '05-01', '05-08', '07-05', '07-06', '09-28', '10-28', '11-17', '12-24', '12-25', '12-26'];
  function jePracovni(d) {
    const s = iso1(d), dt = new Date(d * DEN_MS).getUTCDay();
    if (dt === 0 || dt === 6 || PEVNE_SVATKY.includes(s.slice(5))) return false;
    const v = velikonocniNedele(+s.slice(0, 4));
    return d !== v - 2 && d !== v + 1;
  }
  /** § 607 OZ: připadne-li poslední den na sobotu, neděli nebo svátek, je jím nejblíže následující pracovní den. */
  function posunNaPracovni(iso) { let d = den(iso); while (!jePracovni(d)) d++; return iso1(d); }

  /* ---------- čísla a peníze ---------- */
  function cislo(v) {
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).replace(/[\s\u00a0\u202f]/g, '').replace(/[−–]/g, '-').replace(/(Kč|CZK)$/i, '').replace(/[,.]-+$/, '');
    if (!s) return null;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) && (s.includes(',') || s.split('.').length > 2)) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : null;
  }
  const n0 = v => { const x = cislo(v); return x == null ? 0 : x; };
  const nez = v => Math.max(0, n0(v));
  function hal(kc) { const x = n0(kc); return Math.sign(x) * Math.round(Math.abs(x) * 100 + 1e-7) || 0; }
  function skup(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }
  function kc(h, bezMeny) {
    const a = Math.abs(Math.round(h));
    return (h < 0 ? '−' : '') + skup(String(Math.floor(a / 100))) + ',' + String(a % 100).padStart(2, '0') + (bezMeny ? '' : '\u00a0Kč');
  }
  function cz(x, des) {                            // číslo s čárkou, zbytečné nuly pryč
    if (x == null || !isFinite(x)) return '–';
    let s = Math.abs(x).toFixed(des == null ? 2 : des);
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    const [c, d] = s.split('.');
    return (x < 0 && +s !== 0 ? '−' : '') + skup(c) + (d ? ',' + d : '');
  }
  function soucet(p) { return p.reduce((a, b) => a + b, 0); }

  /**
   * Rozdělí celé číslo (haléře) podle vah metodou největších zbytků.
   * Součet výsledku = přesně celek. Nulové váhy → null (nelze rozdělit).
   */
  function rozdel(celek, vahy) {
    const w = vahy.map(v => (v > 0 && isFinite(v) ? v : 0)), sum = soucet(w);
    if (!(sum > 0)) return null;
    const zn = celek < 0 ? -1 : 1, c = Math.abs(Math.round(celek));
    const presne = w.map(v => c * (v / sum)), out = presne.map(x => Math.floor(x + 1e-9));
    let zb = c - soucet(out);
    const por = presne.map((x, i) => [x - out[i], i]).filter(p => w[p[1]] > 0).sort((a, b) => Math.abs(b[0] - a[0]) > 1e-9 ? b[0] - a[0] : a[1] - b[1]);
    if (Math.abs(zb) > por.length) { out[por[0][1]] += zb; zb = 0; }                 // částka za hranicí přesnosti čísel, hlavně ať sedí součet
    for (let i = 0; zb > 0; i++, zb--) out[por[i % por.length][1]]++;
    for (let i = por.length - 1; zb < 0; i--, zb++) out[por[(i + por.length * 2) % por.length][1]]--;
    return out.map(x => (x ? zn * x : 0));
  }

  /* ---------- služby a způsoby rozúčtování ---------- */
  /* klic = způsob podle § 5 odst. 2 zákona, když se strany nedohodnou jinak */
  const DRUHY = {
    voda:      { nazev: 'Vodné a stočné (studená voda)', ikona: '💧', klic: 'meridlo', jednotka: 'm³', pravo: '§ 5 odst. 2 písm. a)' },
    teplo:     { nazev: 'Vytápění', ikona: '🔥', klic: 'teplo', jednotka: 'dílků', pravo: '§ 6 zákona a § 3 vyhl. 269/2015' },
    tepla:     { nazev: 'Teplá voda', ikona: '♨️', klic: 'tepla', jednotka: 'm³', pravo: '§ 6 zákona a § 4 vyhl. 269/2015' },
    osvetleni: { nazev: 'Osvětlení společných prostor', ikona: '💡', klic: 'osoby', jednotka: 'kWh', pravo: '§ 5 odst. 2 písm. d)' },
    uklid:     { nazev: 'Úklid společných prostor', ikona: '🧹', klic: 'osoby', jednotka: '', pravo: '§ 5 odst. 2 písm. d)' },
    odpad:     { nazev: 'Odvoz komunálního odpadu', ikona: '🗑️', klic: 'osoby', jednotka: '', pravo: '§ 5 odst. 2 písm. d)' },
    vytah:     { nazev: 'Provoz výtahu', ikona: '🛗', klic: 'osoby', jednotka: '', pravo: '§ 5 odst. 2 písm. d)' },
    jimka:     { nazev: 'Odvoz odpadních vod a čištění jímky', ikona: '🚛', klic: 'osoby', jednotka: 'm³', pravo: '§ 5 odst. 2 písm. d)' },
    kominy:    { nazev: 'Provoz a čištění komínů', ikona: '🏭', klic: 'vyusteni', jednotka: '', pravo: '§ 5 odst. 2 písm. b)' },
    anteny:    { nazev: 'Příjem rozhlasu a televize', ikona: '📡', klic: 'zasuvky', jednotka: '', pravo: '§ 5 odst. 2 písm. c)' },
    jina:      { nazev: 'Jiná sjednaná služba', ikona: '🧾', klic: 'osoby', jednotka: '', pravo: '§ 5 odst. 2 písm. d)' }
  };
  const KLICE = {
    osoby:    { nazev: 'podle počtu osob', vaha: 'osobodny', jak: 'počet rozhodných osob × dny užívání' },
    plocha:   { nazev: 'podle podlahové plochy', vaha: 'm²·dny', jak: 'podlahová plocha × dny užívání' },
    rovne:    { nazev: 'rovným dílem na byt', vaha: 'dny', jak: 'každý byt stejně, uvnitř bytu podle dnů užívání' },
    meridlo:  { nazev: 'podle měřidel', vaha: '', jak: 'poměr naměřených hodnot v bytech' },
    smerna:   { nazev: 'směrná čísla potřeby vody', vaha: 'm³ podle směrných čísel', jak: 'osoby × směrné číslo roční potřeby vody × část roku' },
    vyusteni: { nazev: 'podle vyústění do komína', vaha: 'vyústění·dny', jak: 'počet využívaných vyústění × dny užívání' },
    zasuvky:  { nazev: 'podle počtu zásuvek', vaha: 'zásuvky·dny', jak: 'počet kabelových zásuvek × dny užívání' },
    primo:    { nazev: 'částka přímo na byt', vaha: 'dny', jak: 'částka připadající na byt (např. z vyúčtování SVJ), mezi nájemce se dělí podle dnů' },
    teplo:    { nazev: 'základní + spotřební složka', vaha: '', jak: 'základní složka podle započitatelné plochy, spotřební podle měřidel nebo indikátorů' },
    tepla:    { nazev: 'základní + spotřební složka', vaha: '', jak: 'teplo na ohřev 30 % podle plochy a 70 % podle vodoměrů, voda 100 % podle vodoměrů' }
  };
  /* příloha č. 3 vyhl. 269/2015 – klimatická náročnost měsíců v % */
  const KLIMA = [19, 16, 14, 9, 2, 0, 0, 0, 1, 8, 14, 17];
  /* příloha č. 12 vyhl. 428/2001 – roční potřeba na osobu bytu */
  const SMERNA = [
    { m3: 35, nazev: 'teplá voda na kohoutku', cislo: 3 },
    { m3: 25, nazev: 'bez teplé vody na kohoutku (nebo teplá dodávaná zvenku)', cislo: 2 },
    { m3: 15, nazev: 'studená voda mimo byt', cislo: 1 }
  ];
  /* příloha č. 6 vyhl. 269/2015 – základní složka vytápění podle třídy Uem */
  const TRIDY = {
    C: { pct: 60, nazev: 'třída A až C (Uem do meze třídy C)' },
    E: { pct: 50, nazev: 'třída D nebo E' },
    X: { pct: 40, nazev: 'horší než E, nebo třída není známa' }
  };
  const { REPO, POKUTA_MAX, NASOBEK_KAUCE } = DATA;

  /* účet v ukázkách: projde kontrolním součtem, ale banka 9999 neexistuje, takže na něj nejde nic poslat */
  const UKAZKOVY_UCET = '1234567899/9999', STARY_UKAZKOVY_UCET = '19-2000145399/0800';

  let citac = 0;
  function noveId(p) { return (p || 'x') + Date.now().toString(36) + (citac++).toString(36) + Math.random().toString(36).slice(2, 5); }

  /* ---------- projekt ---------- */
  function novyByt(o) { return Object.assign({ id: noveId('b'), nazev: 'Byt', plocha: 0, zapoc: null, voda: 35, vyusteni: 0, zasuvky: 0 }, o); }
  function novyNajem(o) {
    return Object.assign({ id: noveId('n'), bytId: '', jmeno: '', kontakt: '', ucet: '', vs: '', od: '', do: '', druh: 'najemce',
      osoby: { vychozi: 1, mesice: {} }, zalohy: {}, platby: {}, najemne: null, pausal: false, doruceno: '', poznamka: '', kauce: novaKauce(),
      prevod: null, zmeny: [], ucty: [], upominky: [], zvyseni: normZvyseni({}), predani: {} }, o);
  }
  function novaKauce(o) { return Object.assign({ vklady: [], sazba: null, sjednana: false, vraceno: '', pokuta: null, srazky: [] }, o); }
  function novaSluzba(druh, o) {
    const D = DRUHY[druh] || DRUHY.jina;
    return Object.assign({ id: noveId('s'), druh: DRUHY[druh] ? druh : 'jina', nazev: D.nazev, klic: D.klic, naklad: 0, doklady: [], dodavka: null,
      jednotka: D.jednotka, dohoda: false, primo: {}, mereni: {}, zakladni: 50, trida: 'E', nakladVoda: 0, dodavkaVoda: null, bezMeridel: 'osoby',
      denostupne: null, denostupneMinule: null }, o);
  }
  function novyProjekt(o) {
    return Object.assign({ verze: VERZE, id: noveId('p'), nazev: 'Nový dům', ukazka: false, dum: { adresa: '', id: '' },
      pronajimatel: { jmeno: '', adresa: '', kontakt: '', ucet: '', misto: '' }, obdobi: { od: '2026-01-01', do: '2026-12-31' },
      byty: [], najmy: [], sluzby: [], nastaveni: vychoziNastaveni(), evidence: novaEvidence(), vydaje: [], pruvodce: false }, o);
  }
  /* zdroj = odkud se berou přijaté zálohy ve vyúčtování; deleni = co se kryje dřív, když platba nestačí */
  function novaEvidence(o) { return Object.assign({ zdroj: 'rucne', den: DATA.DEN_SPLATNOSTI, deleni: 'pomer', pohyby: [] }, o); }
  const UCELY = { najem: 'nájem a zálohy', vyuctovani: 'nedoplatek z vyúčtování', kauce: 'jistota (kauce)', vraceno: 'vráceno nájemníkovi', jine: 'něco jiného' };
  function novyPohyb(o) { return Object.assign({ id: noveId('m'), najemId: '', datum: '', castka: null, vs: '', ucet: '', nazev: '', zprava: '', ucel: 'najem', ym: '', otisk: '', bankaId: '', zdroj: '' }, o); }
  function vychoziNastaveni() {
    return { zaokr: 'halere', splatnost: null, pokuta: POKUTA_MAX, vystaveno: '', navrhZaloh: true, zalohyOd: '', tisknoutMesice: true, ekis: '', dodavatelTepla: '', poznamka: '' };
  }
  /** Klíč domu: období a kopie téhož domu ho mají společný (porovnání let, přehled). */
  function dumId(p) { return p.dum.id || 'd-' + (otiskTextu(p.dum.adresa) || p.id); }
  /** Dvě období téhož domu: společný klíč (další období, kopie), nebo stejná adresa a aspoň jeden stejně pojmenovaný byt. */
  function stejnyDum(a, b) {
    if (a === b || dumId(a) === dumId(b) && (a.dum.id || b.dum.id)) return true;
    const o = otiskTextu(a.dum.adresa), n = new Set(a.byty.map(x => otiskTextu(x.nazev)));
    return !!o && o === otiskTextu(b.dum.adresa) && b.byty.some(x => n.has(otiskTextu(x.nazev)));
  }
  const txt = (v, n) => String(v == null ? '' : v).slice(0, n || 300);
  const cisloN = v => cislo(v);
  const pole = v => (Array.isArray(v) ? v : []);
  const objekt = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  function mapa(o, fn, jeKlic) { const r = {}; for (const [k, v] of Object.entries(objekt(o))) { if (k === '__proto__' || (jeKlic && !jeKlic(k))) continue; const x = fn(v); if (x != null) r[k] = x; } return r; }
  /** Identifikátor jde do atributů, klíčů objektů i do ICS: jen písmena, číslice, _ a -, a žádné jméno zděděné z Object. */
  function cisteId(x) { const i = txt(x, 40).replace(/[^\w-]/g, ''); return i in {} ? '' : i; }
  const jeYm = k => /^\d{4}-(0[1-9]|1[0-2])$/.test(k);
  function normHodnota(h) { h = objekt(h); return { poc: cisloN(h.poc), kon: cisloN(h.kon), mnoz: cisloN(h.mnoz), zdroj: txt(h.zdroj, 120) }; }
  function normMereni(m) {
    m = objekt(m);
    return { stav: ['meri', 'neumoznil', 'technicky'].includes(m.stav) ? m.stav : 'meri', odectenoPriZmene: m.odectenoPriZmene !== false,
      koef: cisloN(m.koef) > 0 ? cisloN(m.koef) : 1, celkem: normHodnota(m.celkem), useky: mapa(m.useky, normHodnota), minule: cisloN(m.minule) };
  }
  function otiskTextu(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50); }
  function normZvyseni(z) {
    z = objekt(z);
    return { zpusob: ['dolozka', 'stavba'].includes(z.zpusob) ? z.zpusob : 'navrh', pred3: cisloN(z.pred3), posledni: jeDatum(z.posledni) ? z.posledni : '', srovnatelne: cisloN(z.srovnatelne), vzorky: pole(z.vzorky).slice(0, 30).map(x => ({ popis: txt(objekt(x).popis, 160), castka: cisloN(objekt(x).castka) })),
      nove: cisloN(z.nove), dojiti: jeDatum(z.dojiti) ? z.dojiti : '', inflace: cisloN(z.inflace), rok: cisloN(z.rok), dolozka: txt(z.dolozka, 200), od: jeYm(z.od) ? z.od : '', stavba: cisloN(z.stavba), stavbaPct: cisloN(z.stavbaPct), stavbaPopis: txt(z.stavbaPopis, 400) };
  }
  function normPredani(x, sluzby) {
    const jedno = q => { q = objekt(q); return { datum: jeDatum(q.datum) ? q.datum : '', osoby: txt(q.osoby, 200), klice: txt(q.klice, 300), poznamka: txt(q.poznamka, 2000),
      meridla: pole(q.meridla).slice(0, 40).map(objekt).map(m => ({ nazev: txt(m.nazev, 80), cislo: txt(m.cislo, 40), stav: cisloN(m.stav), jednotka: txt(m.jednotka, 12), sId: sluzby.has(m.sId) ? m.sId : '' })),
      veci: pole(q.veci).slice(0, 120).map(objekt).map(m => ({ co: txt(m.co, 120), stav: ['ok', 'opotrebeni', 'vada'].includes(m.stav) ? m.stav : 'ok', popis: txt(m.popis, 300) })) }; };
    const o = {}; for (const k of ['prevzeti', 'vraceni']) if (objekt(x)[k]) o[k] = jedno(x[k]);
    return o;
  }
  /** Zkontroluje a doplní projekt z úložiště nebo ze souboru; neznámé věci zahodí. */
  function normalizuj(d) {
    d = objekt(d);
    if (!Array.isArray(d.byty) || !Array.isArray(d.sluzby)) throw new Error('Soubor není projekt vyúčtování nájmu.');
    const p = novyProjekt({ id: cisteId(d.id) || noveId('p'), nazev: txt(d.nazev, 80) || 'Bez názvu', ukazka: !!d.ukazka });
    p.dum = { adresa: txt(objekt(d.dum).adresa) };
    p.dum.id = txt(objekt(d.dum).id, 60).replace(/[^\w-]/g, '');
    p.pruvodce = !!d.pruvodce;
    for (const k of Object.keys(p.pronajimatel)) p.pronajimatel[k] = txt(objekt(d.pronajimatel)[k]);
    if (p.ukazka && p.pronajimatel.ucet === STARY_UKAZKOVY_UCET) p.pronajimatel.ucet = UKAZKOVY_UCET;
    const ob = objekt(d.obdobi);
    if (jeDatum(ob.od) && jeDatum(ob.do) && den(ob.do) >= den(ob.od) && den(ob.do) - den(ob.od) <= 1500) p.obdobi = { od: ob.od, do: ob.do };
    const vid = new Set(), idOk = (x, pref) => { let i = cisteId(x); if (!i || vid.has(i)) i = noveId(pref); vid.add(i); return i; };
    p.byty = pole(d.byty).filter(b => b && typeof b === 'object').map(b => novyByt({ id: idOk(b.id, 'b'), nazev: txt(b.nazev, 60) || 'Byt', plocha: nez(b.plocha),
      zapoc: cisloN(b.zapoc) != null ? nez(b.zapoc) : null, voda: [15, 25, 35].includes(+b.voda) ? +b.voda : 35, vyusteni: nez(b.vyusteni), zasuvky: nez(b.zasuvky) }));
    const byty = new Set(p.byty.map(b => b.id));
    p.sluzby = pole(d.sluzby).filter(s => s && typeof s === 'object').map(s => {
      const druh = DRUHY[s.druh] ? s.druh : 'jina';
      const klic = druh === 'teplo' || druh === 'tepla' ? (s.klic === 'primo' ? 'primo' : druh) : (KLICE[s.klic] && s.klic !== 'teplo' && s.klic !== 'tepla' ? s.klic : DRUHY[druh].klic);
      return novaSluzba(druh, { id: idOk(s.id, 's'), nazev: txt(s.nazev, 80) || DRUHY[druh].nazev, klic, naklad: n0(s.naklad), dohoda: !!s.dohoda,
        doklady: pole(s.doklady).map(x => ({ popis: txt(objekt(x).popis, 120), castka: cisloN(objekt(x).castka) })), dodavka: cisloN(s.dodavka), jednotka: txt(s.jednotka, 12),
        primo: mapa(s.primo, cisloN, k => byty.has(k)), mereni: mapa(s.mereni, normMereni, k => byty.has(k)), zakladni: cisloN(s.zakladni) == null ? 50 : Math.min(100, nez(s.zakladni)),
        trida: TRIDY[s.trida] ? s.trida : 'X', nakladVoda: n0(s.nakladVoda), dodavkaVoda: cisloN(s.dodavkaVoda), bezMeridel: s.bezMeridel === 'plocha' ? 'plocha' : 'osoby',
        denostupne: cisloN(s.denostupne), denostupneMinule: cisloN(s.denostupneMinule) });
    });
    const sluzby = new Set(p.sluzby.map(s => s.id));
    p.najmy = pole(d.najmy).filter(n => n && byty.has(n.bytId)).map(n => {
      const o = objekt(n.osoby), k = objekt(n.kauce);
      return novyNajem({ id: idOk(n.id, 'n'), bytId: n.bytId, jmeno: txt(n.jmeno, 120), kontakt: txt(n.kontakt), ucet: txt(n.ucet, 40), vs: txt(n.vs, 10).replace(/\D/g, ''),
        od: jeDatum(n.od) ? n.od : '', do: jeDatum(n.do) ? n.do : '', druh: n.druh === 'vlastnik' ? 'vlastnik' : 'najemce',
        osoby: { vychozi: nez(o.vychozi), mesice: mapa(o.mesice, v => (cisloN(v) == null ? null : nez(v)), jeYm) }, zalohy: mapa(n.zalohy, v => (cisloN(v) == null ? null : nez(v)), x => sluzby.has(x)),
        platby: mapa(n.platby, cisloN, jeYm), najemne: cisloN(n.najemne), pausal: !!n.pausal, doruceno: jeDatum(n.doruceno) ? n.doruceno : '', poznamka: txt(n.poznamka, 1000),
        kauce: novaKauce({ vklady: pole(k.vklady).map(v => ({ datum: jeDatum(objekt(v).datum) ? v.datum : '', castka: cisloN(objekt(v).castka) })), sazba: cisloN(k.sazba), sjednana: !!k.sjednana,
          vraceno: jeDatum(k.vraceno) ? k.vraceno : '', pokuta: cisloN(k.pokuta), srazky: pole(k.srazky).map(v => ({ popis: txt(objekt(v).popis, 160), castka: cisloN(objekt(v).castka) })) }),
        prevod: cisloN(n.prevod), zmeny: pole(n.zmeny).map(objekt).filter(z => jeYm(z.od)).map(z => ({ od: z.od, najemne: cisloN(z.najemne), zalohy: cisloN(z.zalohy) })).sort((x, y) => (x.od < y.od ? -1 : x.od > y.od ? 1 : 0)),
        ucty: pole(n.ucty).map(x => txt(x, 40)).filter(Boolean).slice(0, 12), upominky: pole(n.upominky).map(objekt).filter(x => jeDatum(x.datum)).map(x => ({ datum: x.datum, stupen: [1, 2, 3].includes(x.stupen) ? x.stupen : 1, castka: cisloN(x.castka) })),
        zvyseni: normZvyseni(n.zvyseni), predani: normPredani(n.predani, sluzby) });
    });
    const E = objekt(d.evidence), najmy = new Set(p.najmy.map(n => n.id));
    p.evidence = novaEvidence({ zdroj: E.zdroj === 'evidence' ? 'evidence' : 'rucne', den: cisloN(E.den) >= 1 && cisloN(E.den) <= 28 ? Math.round(cisloN(E.den)) : DATA.DEN_SPLATNOSTI, deleni: ['sluzby', 'najemne'].includes(E.deleni) ? E.deleni : 'pomer',
      pohyby: pole(E.pohyby).map(objekt).filter(x => najmy.has(x.najemId)).map(x => novyPohyb({ id: idOk(x.id, 'm'), najemId: x.najemId, datum: jeDatum(x.datum) ? x.datum : '', castka: cisloN(x.castka), vs: txt(x.vs, 10).replace(/\D/g, ''), ucet: txt(x.ucet, 40),
        nazev: txt(x.nazev, 80), zprava: txt(x.zprava, 140), ucel: UCELY[x.ucel] ? x.ucel : 'najem', ym: jeYm(x.ym) ? x.ym : '', otisk: txt(x.otisk, 160), bankaId: txt(x.bankaId, 60), zdroj: txt(x.zdroj, 80) })) });
    p.vydaje = pole(d.vydaje).map(objekt).map(x => ({ datum: jeDatum(x.datum) ? x.datum : '', popis: txt(x.popis, 160), castka: cisloN(x.castka) }));
    const N = objekt(d.nastaveni), V = vychoziNastaveni();
    p.nastaveni = { zaokr: N.zaokr === 'koruny' ? 'koruny' : 'halere', splatnost: cisloN(N.splatnost) > 0 ? Math.round(cisloN(N.splatnost)) : null, pokuta: cisloN(N.pokuta) == null ? V.pokuta : nez(N.pokuta),
      vystaveno: jeDatum(N.vystaveno) ? N.vystaveno : '', navrhZaloh: N.navrhZaloh !== false, zalohyOd: jeDatum(N.zalohyOd) ? N.zalohyOd : '', tisknoutMesice: N.tisknoutMesice !== false,
      ekis: txt(N.ekis, 400), dodavatelTepla: txt(N.dodavatelTepla, 2000), poznamka: txt(N.poznamka, 2000) };
    return p;
  }

  /* ---------- úseky užívání ---------- */
  function rozsah(p) { return [den(p.obdobi.od), den(p.obdobi.do) + 1]; }
  function osobVMesici(n, ym) { const m = n.osoby.mesice[ym]; return nez(m != null ? m : n.osoby.vychozi); }
  /** Úseky bytu v období, seřazené; prázdná doba má najem = null a klíč „prazdny|byt|datum“. */
  function usekyBytu(p, byt) {
    const [a, b] = rozsah(p), out = [];
    const najmy = p.najmy.filter(n => n.bytId === byt.id && jeDatum(n.od)).map(n => ({ n, od: Math.max(a, den(n.od)), do: Math.min(b, jeDatum(n.do) ? den(n.do) + 1 : b) }))
      .filter(x => x.do > x.od).sort((x, y) => x.od - y.od || x.do - y.do);
    let kde = a, prekryv = false;
    const pridej = (n, od, k) => {
      const mes = mesiceV(od, k).map(m => Object.assign(m, { osob: n ? osobVMesici(n, m.ym) : 0 }));
      out.push({ klic: n ? n.id : 'prazdny|' + byt.id + '|' + iso1(od), najem: n, byt, od, do: k, dny: k - od, mesice: mes,
        osobodny: soucet(mes.map(m => m.osob * m.dni)), klima: soucet(mes.map(m => KLIMA[+m.ym.slice(5) - 1] * m.dni / m.dnu)) });
    };
    for (const x of najmy) {
      if (x.od > kde) pridej(null, kde, x.od);
      const od = Math.max(kde, x.od);
      if (x.od < kde) prekryv = true;
      if (x.do > od) { pridej(x.n, od, x.do); kde = x.do; }
    }
    if (kde < b) pridej(null, kde, b);
    out.prekryv = prekryv;
    return out;
  }
  function useky(p) { return p.byty.flatMap(b => usekyBytu(p, b)); }

  /* ---------- měření ---------- */
  function hodnota(h) {
    if (!h) return null;
    if (h.mnoz != null) return h.mnoz;
    return h.poc != null && h.kon != null ? h.kon - h.poc : null;
  }
  /** Náměr bytu {celkem, useky:[…]|null, stav, koef}. useky = null → při změně nájemce se neodečítalo. */
  function mereniBytu(s, byt, us) {
    const m = s.mereni[byt.id];
    if (!m) return { celkem: null, useky: null, stav: 'meri', koef: 1 };
    const zmena = us.length > 1, koef = m.koef > 0 ? m.koef : 1;
    if (zmena && m.odectenoPriZmene) {
      const h = us.map(u => hodnota(m.useky[u.klic]));
      // u prázdného bytu nevyplněný stav = nic nenaměřeno
      const chybi = us.some((u, i) => h[i] == null && u.najem);
      const v = h.map(x => Math.max(0, x || 0) * koef);
      return { celkem: chybi ? null : soucet(v), useky: chybi ? null : v, stav: m.stav, koef, zaporne: h.some(x => x < 0), chybi };
    }
    const vUseku = !zmena && us[0] ? hodnota(m.useky[us[0].klic]) : null, h = vUseku != null ? vUseku : hodnota(m.celkem);
    return { celkem: h == null ? null : Math.max(0, h) * koef, useky: null, stav: m.stav, koef, zaporne: h < 0, chybi: h == null };
  }

  /* ---------- vytápění: spotřební složka po bytech ---------- */
  /**
   * § 3 a příloha 2 vyhl. 269/2015. jednotky = [{A: započitatelná plocha, namer, stav}], z = základní složka celkem, S = spotřební celkem.
   * → {s: [spotřební složka bytů], upraveno: [null|'dolni'|'horni'], kola, nahradni, bezMeridel}
   */
  function spotrebniTeplo(jednotky, Z, S) {
    const n = jednotky.length, s = new Array(n).fill(0), upraveno = new Array(n).fill(null);
    const P = soucet(jednotky.map(j => j.A));
    const ok = { s, upraveno, kola: 0, nahradni: false, bezMeridel: false };
    if (!(P > 0)) return null;
    const mer = [], neu = [], tech = [];
    jednotky.forEach((j, i) => { if (j.stav === 'neumoznil') neu.push(i); else if (j.stav === 'technicky') tech.push(i); else if (j.A > 0) mer.push(i); });
    if (!mer.length || !(soucet(mer.map(i => jednotky[i].namer || 0)) > 0)) {      // § 6 odst. 3 zákona: není znám žádný údaj → podle plochy
      jednotky.forEach((j, i) => { s[i] = S * j.A / P; });
      ok.bezMeridel = true;
      return ok;
    }
    const bez = bezUdaje(S, P, soucet(neu.map(i => jednotky[i].A)), soucet(tech.map(i => jednotky[i].A))), zbS = bez.zbytek;
    ok.bezUdajeNahradni = bez.nahradni;
    for (const i of tech) s[i] = bez.tech * jednotky[i].A;
    for (const i of neu) s[i] = bez.neu * jednotky[i].A;
    const Am = soucet(mer.map(i => jednotky[i].A)), zM2 = Z / P, prumer = zM2 + zbS / Am;
    const dolni = i => (0.7 * prumer - zM2) * jednotky[i].A, horni = i => (2 * prumer - zM2) * jednotky[i].A;
    // doslovný postup § 3 odst. 2 písm. a) až c): všechny překročené srovnat na mez, zbytek rozdělit ostatním, opakovat
    const zkus = doslovne => {
      const volne = new Set(mer), kolik = {}, up = {};
      let zb = zbS, kola = 0;
      const rozdelZb = () => {
        const w = soucet([...volne].map(i => jednotky[i].namer || 0)), A = soucet([...volne].map(i => jednotky[i].A));
        for (const i of volne) kolik[i] = w > 0 ? zb * (jednotky[i].namer || 0) / w : zb * jednotky[i].A / A;
      };
      rozdelZb();
      for (; kola < 200;) {
        const lo = [...volne].filter(i => kolik[i] < dolni(i) - 1e-7), hi = [...volne].filter(i => kolik[i] > horni(i) + 1e-7);
        if (!lo.length && !hi.length) return { kolik, up, kola };
        kola++;
        let zmraz = [...lo, ...hi];
        if (!doslovne) {                                                           // když by nezbyl nikdo „ostatní“: nejdřív strana s větším přesahem
          const presah = soucet(lo.map(i => dolni(i) - kolik[i])) - soucet(hi.map(i => kolik[i] - horni(i)));
          if (presah > 1e-7) zmraz = lo; else if (presah < -1e-7) zmraz = hi;
        }
        for (const i of zmraz) { const d = lo.includes(i); kolik[i] = d ? dolni(i) : horni(i); up[i] = d ? 'dolni' : 'horni'; zb -= kolik[i]; volne.delete(i); }
        if (!volne.size) return Math.abs(zb) < 1e-4 ? { kolik, up, kola } : null;
        if (zb < -1e-7) return null;
        rozdelZb();
      }
      return null;
    };
    let r = zkus(true);
    if (!r) { ok.nahradni = true; r = zkus(false); }
    if (!r) { ok.selhalo = true; const w = soucet(mer.map(i => jednotky[i].namer || 0)); r = { kolik: {}, up: {}, kola: 0 }; for (const i of mer) r.kolik[i] = zbS * (jednotky[i].namer || 0) / w; }
    for (const i of mer) { s[i] = r.kolik[i]; upraveno[i] = r.up[i] || null; }
    ok.kola = r.kola; ok.prumer = prumer;
    return ok;
  }
  /**
   * Byty bez údaje z měřidla, spotřební složka na 1 m²: technické důvody = průměr zúčtovací jednotky (§ 3 odst. 6 vyhl.),
   * neumožněný odečet = příloha č. 2 (X = 3). Kdyby to dohromady přesáhlo celou složku, bere se trojnásobek až ze zbytku po technických.
   */
  function bezUdaje(S, P, Pn, Pt) {
    const X = 3, tech = S / P; let neu = X * S / (P + (X - 1) * Pn), zbytek = S - tech * Pt - neu * Pn;
    if (zbytek >= -1e-9 * S) return { tech, neu, zbytek: Math.max(0, zbytek), nahradni: false };
    const S2 = S - tech * Pt, P2 = P - Pt;
    neu = X * S2 / (P2 + (X - 1) * Pn); zbytek = S2 - neu * Pn;
    return { tech, neu, zbytek: Math.max(0, zbytek), nahradni: true };
  }
  /** Spotřební složka teplé vody po bytech (bez mezí) – § 4 vyhl., příloha 2; technické důvody vyhláška u vody neřeší, počítají se jako u tepla. */
  function spotrebniVoda(jednotky, S, zpusob) {
    const P = soucet(jednotky.map(j => j.A)), mer = jednotky.filter(j => j.stav === 'meri'), celkem = soucet(mer.map(j => j.namer || 0));
    if (!(celkem > 0)) {
      const w = jednotky.map(j => (zpusob === 'plocha' ? j.A : j.osobodny)), W = soucet(w);
      if (W > 0) return { s: w.map(x => S * x / W), bezMeridel: true };
      return P > 0 ? { s: jednotky.map(j => S * j.A / P), bezMeridel: true } : null;
    }
    const A = stav => soucet(jednotky.filter(j => j.stav === stav).map(j => j.A));
    if (!(P > 0)) return jednotky.some(j => j.stav !== 'meri') ? null : { s: jednotky.map(j => S * (j.namer || 0) / celkem), bezMeridel: false };
    const bez = bezUdaje(S, P, A('neumoznil'), A('technicky'));
    return { s: jednotky.map(j => (j.stav === 'meri' ? bez.zbytek * (j.namer || 0) / celkem : (j.stav === 'neumoznil' ? bez.neu : bez.tech) * j.A)), bezMeridel: false, bezUdajeNahradni: bez.nahradni };
  }

  /* ---------- předpis a platby ---------- */
  /** Měsíční nájemné a zálohy platné v měsíci ym (haléře); změny platí vždy od začátku měsíce. */
  function sazbyMesice(p, n, ym) {
    const s = { najemne: Math.max(0, hal(n.najemne)), zalohy: soucet(p.sluzby.map(x => hal(n.zalohy[x.id]))) };
    for (const z of n.zmeny.length > 1 ? n.zmeny.slice().sort((a, b) => (a.od < b.od ? -1 : 1)) : n.zmeny) if (z.od <= ym) { if (z.najemne != null) s.najemne = Math.max(0, hal(z.najemne)); if (z.zalohy != null) s.zalohy = Math.max(0, hal(z.zalohy)); }
    return s;
  }
  const castMesice = (h, m) => (m.dni === m.dnu ? h : Math.round(h * m.dni / m.dnu / 100) * 100);   // necelý měsíc: poměrně, na celé koruny
  /**
   * Účet jednoho nájmu: co mělo přijít (předpis po měsících, převod, nedoplatek z vyúčtování) proti tomu, co přišlo.
   * Platba kryje nejdřív měsíc nebo nedoplatek, ke kterému ji pronajímatel přiřadil, jinak nejdřív splatné. § 1933 OZ dává přednost
   * dluhu, který už byl upomenut: upomínka obsahuje všechny dluhy po splatnosti, takže pořadí vychází stejně.
   * Po doručení vyúčtování se nezaplacené zálohy už nedluží zvlášť – jsou v nedoplatku.
   * o = {keDni, usek, nedoplatek (haléře)}; peníze v haléřích, součet částí je přesně přijatá částka.
   */
  function ucetNajmu(p, n, o) {
    o = o || {};
    const byt = p.byty.find(b => b.id === n.bytId), us = o.usek || (byt ? usekyBytu(p, byt).find(u => u.najem === n) : null), E = p.evidence, keDni = o.keDni || '', denS = E.den >= 1 && E.den <= 28 ? Math.round(E.den) : DATA.DEN_SPLATNOSTI;
    const uz = jeDatum(n.doruceno) && !n.pausal && n.druh !== 'vlastnik' && (!keDni || n.doruceno <= keDni) ? n.doruceno : '';
    const polozky = [], pol = (kod, nazev, splatnost, N, Z, dal) => polozky.push(Object.assign({ kod, nazev, ym: '', splatnost, prodleniOd: pridejDny(posunNaPracovni(splatnost), 1), N, Z, zapN: 0, zapZ: 0, casti: [] }, dal));
    const prevod = hal(n.prevod);
    if (prevod > 0) pol('prevod', 'Dluh převedený z minulého období', p.obdobi.od, prevod, 0, { bezUroku: true });
    for (const m of us ? us.mesice : []) {
      const s = sazbyMesice(p, n, m.ym), N = castMesice(s.najemne, m), Z = castMesice(s.zalohy, m), den1 = m.ym + '-' + String(denS).padStart(2, '0'), od = iso1(m.od);
      if (N || Z) pol('mesic', mesicCz(m.ym), den1 > od ? den1 : od, N, Z, { ym: m.ym });
    }
    if (uz && o.nedoplatek > 0) pol('vyuctovani', 'Nedoplatek z vyúčtování služeb', splatnost(p, uz), 0, o.nedoplatek);
    polozky.sort((a, b) => (a.splatnost < b.splatnost ? -1 : a.splatnost > b.splatnost ? 1 : 0));
    const vse = E.pohyby.filter(x => x.najemId === n.id && jeDatum(x.datum) && hal(x.castka) && (!keDni || x.datum <= keDni)).sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
    const platby = vse.filter(x => hal(x.castka) > 0 && (x.ucel === 'najem' || x.ucel === 'vyuctovani')).map(x => ({ x, h: hal(x.castka) }));
    if (prevod < 0) platby.unshift({ x: { id: 'prevod', datum: p.obdobi.od, ucel: 'najem', ym: '' }, h: -prevod });
    const zbytky = [];
    for (const { x, h } of platby) {
      let zb = h;
      const kryj = q => {
        if (!zb) return;
        const rN = q.N - q.zapN, rZ = q.kod === 'mesic' && uz && x.datum > uz ? 0 : q.Z - q.zapZ, a = Math.min(zb, rN + rZ);
        if (a <= 0) return;
        let cN; if (E.deleni === 'sluzby') cN = Math.max(0, a - rZ); else if (E.deleni === 'najemne') cN = Math.min(a, rN); else cN = rozdel(a, [rN, rZ])[0];
        q.zapN += cN; q.zapZ += a - cN; zb -= a; q.casti.push({ id: x.id, datum: x.datum, N: cN, Z: a - cN });
      };
      if (x.ucel === 'vyuctovani') polozky.filter(q => q.kod === 'vyuctovani').forEach(kryj); else if (x.ym) polozky.filter(q => q.ym === x.ym).forEach(kryj);
      polozky.forEach(kryj);
      if (zb) zbytky.push({ id: x.id, datum: x.datum, castka: zb });
    }
    const zalohy = {};
    for (const q of polozky) {
      q.doVyuctovani = q.kod === 'mesic' && uz ? q.Z - q.zapZ : 0;
      q.dluhN = q.N - q.zapN; q.dluhZ = q.Z - q.zapZ - q.doVyuctovani; q.dluh = q.dluhN + q.dluhZ;
      if (q.ym) zalohy[q.ym] = q.zapZ;
    }
    const vraceno = -soucet(vse.filter(x => x.ucel === 'vraceno').map(x => -Math.abs(hal(x.castka)))), preplatek = soucet(zbytky.map(z => z.castka));
    return { najem: n, usek: us, polozky, pohyby: vse, zbytky, preplatek, vraceno, zalohy, dluh: soucet(polozky.map(q => q.dluh)), prijato: soucet(platby.map(x => x.h)) };
  }

  /* ---------- celý výpočet ---------- */
  function nakladSluzby(s, p) {
    if (s.klic === 'primo') return soucet(p.byty.map(b => hal(s.primo[b.id])));
    const d = s.doklady.filter(x => x.castka != null);
    return d.length ? soucet(d.map(x => hal(x.castka))) : hal(s.naklad);
  }
  /** Způsob, který platí podle zákona, když se strany nedohodnou jinak. */
  function zakonnyKlic(p, s) {
    if (s.druh === 'voda') {
      const vsude = p.byty.length > 0 && p.byty.every(b => { const m = s.mereni[b.id]; return m && (hodnota(m.celkem) != null || Object.values(m.useky).some(h => hodnota(h) != null)); });
      return vsude ? 'meridlo' : 'smerna';
    }
    return DRUHY[s.druh].klic;
  }
  /** Odpovídá způsob zákonu i bez dohody? Měřidla jsou zákonný způsob jen u vody (§ 5 odst. 2 písm. a); převzatou částku rozdělilo už SVJ. */
  function podleZakona(p, s) { return s.klic === 'primo' || s.klic === zakonnyKlic(p, s) || s.druh === 'voda' && s.klic === 'meridlo'; }
  function spocti(p) {
    const U = p.byty.map(b => usekyBytu(p, b)), vse = U.flat(), kontroly = [];
    const hl = (uroven, kod, text, kde) => kontroly.push({ uroven, kod, text, kde: kde || '' });
    const [a, b] = rozsah(p), dnu = b - a, rok = dnu >= 365 ? dnu : 365;
    const index = new Map(vse.map((u, i) => [u, i]));
    const vaha = {
      osoby: u => u.osobodny, plocha: u => nez(u.byt.plocha) * u.dny, rovne: u => u.dny, smerna: u => u.osobodny * u.byt.voda / rok,
      vyusteni: u => nez(u.byt.vyusteni) * u.dny, zasuvky: u => nez(u.byt.zasuvky) * u.dny
    };
    /* rozdělení částky bytu mezi jeho úseky; záložní váha jsou dny */
    const doUseku = (castka, us, w) => rozdel(castka, w) || rozdel(castka, us.map(u => u.dny)) || us.map(() => 0);

    const sluzby = p.sluzby.map(s => {
      const r = { sluzba: s, naklad: nakladSluzby(s, p), castky: vse.map(() => 0), vahy: vse.map(() => null), jednotkaVahy: KLICE[s.klic].vaha, nerozdeleno: 0, info: {} };
      if (s.klic === 'primo') {
        p.byty.forEach((byt, bi) => { const c = doUseku(hal(s.primo[byt.id]), U[bi], U[bi].map(u => u.dny)); U[bi].forEach((u, i) => { r.castky[index.get(u)] = c[i]; r.vahy[index.get(u)] = u.dny; }); });
        return r;
      }
      if (s.klic === 'teplo') { teplo(s, r); return r; }
      if (s.klic === 'tepla') { teplaVoda(s, r); return r; }
      if (s.klic === 'meridlo') {
        const M = p.byty.map((byt, bi) => mereniBytu(s, byt, U[bi]));
        r.info.mereni = M; r.jednotkaVahy = s.jednotka;
        const celkem = soucet(M.map(m => m.celkem || 0));
        const chybi = p.byty.filter((x, i) => M[i].celkem == null);
        if (chybi.length) hl('chyba', 'mereni', s.nazev + ': chybí naměřená hodnota – ' + chybi.map(x => x.nazev).join(', ') + '. Bez ní vychází na byt nula.', 'sluzby');
        const poBytech = rozdel(r.naklad, M.map(m => m.celkem || 0));
        if (!poBytech) { r.nerozdeleno = r.naklad; return r; }
        U.forEach((us, bi) => {
          const w = M[bi].useky || us.map(u => u.osobodny), c = doUseku(poBytech[bi], us, w), W = soucet(w), D = soucet(us.map(u => u.dny));
          us.forEach((u, i) => { r.castky[index.get(u)] = c[i]; r.vahy[index.get(u)] = M[bi].useky ? w[i] : (M[bi].celkem || 0) * (W > 0 ? w[i] / W : u.dny / D); });
        });
        r.info.celkem = celkem;
        return r;
      }
      const w = vse.map(vaha[s.klic]), c = rozdel(r.naklad, w);
      r.vahy = w;
      if (c) r.castky = c; else r.nerozdeleno = r.naklad;
      return r;
    });

    function hlBezUdaje(s, sp) { if (sp.bezUdajeNahradni) hl('varovani', 'bezudaje', s.nazev + ': bytů bez náměru je tolik, že by jim příloha č. 2 vyhlášky přiřkla víc než celou spotřební složku. Trojnásobek se proto počítá až z toho, co zbývá po bytech bez možnosti měření. Výsledek si nechte potvrdit rozúčtovatelem.', 'vysledek'); }
    function teplo(s, r) {
      const M = p.byty.map((byt, bi) => mereniBytu(s, byt, U[bi]));
      const jedn = p.byty.map((byt, i) => ({ A: byt.zapoc != null ? nez(byt.zapoc) : nez(byt.plocha), namer: M[i].celkem, stav: M[i].stav }));
      const Zh = Math.round(r.naklad * Math.min(100, nez(s.zakladni)) / 100), Sh = r.naklad - Zh, zB = rozdel(Zh, jedn.map(j => j.A)), sp = spotrebniTeplo(jedn, Math.abs(Zh), Math.abs(Sh));   // u dobropisu (záporný náklad) se dělí stejným poměrem, znaménko vrátí rozdel()
      r.info = { mereni: M, jednotky: jedn, zakladni: Zh, spotrebni: Sh, vysl: sp };
      r.jednotkaVahy = s.jednotka;
      if (!zB || !sp) { r.nerozdeleno = r.naklad; return; }
      const sB = rozdel(Sh, sp.s) || jedn.map(() => 0);
      r.info.zB = zB; r.info.sB = sB; r.info.z = vse.map(() => 0); r.info.s = vse.map(() => 0);
      U.forEach((us, bi) => {
        const k = us.map(u => u.klima), zc = doUseku(zB[bi], us, k), sc = doUseku(sB[bi], us, M[bi].useky || k), K = soucet(k), D = soucet(us.map(u => u.dny));
        us.forEach((u, i) => { const j = index.get(u); r.info.z[j] = zc[i]; r.info.s[j] = sc[i]; r.castky[j] = zc[i] + sc[i]; r.vahy[j] = M[bi].celkem == null ? null : M[bi].useky ? M[bi].useky[i] : M[bi].celkem * (K > 0 ? k[i] / K : u.dny / D); });
      });
      const chybi = p.byty.filter((x, i) => M[i].stav === 'meri' && M[i].celkem == null), nekdo = M.some(m => m.celkem > 0);
      if (chybi.length && nekdo) hl('chyba', 'mereni', s.nazev + ': chybí náměr – ' + chybi.map(x => x.nazev).join(', ') + '. Vyplňte ho, nebo u bytu zvolte důvod, proč není.', 'sluzby');
      if (s.zakladni < 40 || s.zakladni > 60) hl('chyba', 'zakladni', s.nazev + ': základní složka musí být 40 až 60 % (§ 3 odst. 1 vyhl. 269/2015), zadáno ' + cz(s.zakladni) + ' %.', 'sluzby');
      else if (Math.abs(s.zakladni - TRIDY[s.trida].pct) > 10) hl('chyba', 'zakladni', s.nazev + ': od hodnoty podle třídy budovy (' + TRIDY[s.trida].pct + ' %) se lze odchýlit nejvýš o 10 procentních bodů.', 'sluzby');
      const up = p.byty.filter((x, i) => sp.upraveno[i]);
      if (up.length) hl('info', 'meze', s.nazev + ': náklad na 1 m² překročil dovolené rozpětí 70–200 % průměru, spotřební složka upravena (' + up.map(x => x.nazev).join(', ') + ').', 'vysledek');
      if (sp.nahradni) hl('varovani', 'meze', s.nazev + ': doslovný postup § 3 odst. 2 vyhlášky nezanechal nikoho, na koho by šel zbytek rozdělit. Meze jsou dodržené postupným srovnáním – výsledek si nechte potvrdit rozúčtovatelem.', 'vysledek');
      hlBezUdaje(s, sp);
      if (sp.bezMeridel) hl('info', 'bezmeridel', s.nazev + ': bez náměrů se i spotřební složka dělí podle započitatelné plochy (§ 3 odst. 3 vyhl. 269/2015).', 'sluzby');
    }
    function teplaVoda(s, r) {
      const M = p.byty.map((byt, bi) => mereniBytu(s, byt, U[bi]));
      const jedn = p.byty.map((byt, i) => ({ A: nez(byt.plocha), namer: M[i].celkem, stav: M[i].stav, osobodny: soucet(U[i].map(u => u.osobodny)) }));
      const Th = r.naklad, Vh = hal(s.nakladVoda), Zh = Math.round(Th * 0.3), Sh = Th - Zh;
      r.naklad = Th + Vh; r.jednotkaVahy = 'm³';
      const zB = rozdel(Zh, jedn.map(j => j.A)), sp = spotrebniVoda(jedn, 1, s.bezMeridel);
      r.info = { mereni: M, jednotky: jedn, teplo: Th, voda: Vh, zakladni: Zh, spotrebni: Sh, vysl: sp };
      if (!zB || !sp) { r.nerozdeleno = r.naklad; return; }
      const sB = rozdel(Sh, sp.s) || jedn.map(() => 0), vB = rozdel(Vh, sp.s) || jedn.map(() => 0);
      Object.assign(r.info, { z: vse.map(() => 0), s: vse.map(() => 0), v: vse.map(() => 0) });
      U.forEach((us, bi) => {
        const w = M[bi].useky || us.map(u => u.osobodny), W = soucet(w), D = soucet(us.map(u => u.dny));
        const zc = doUseku(zB[bi], us, us.map(u => u.dny)), sc = doUseku(sB[bi], us, w), vc = doUseku(vB[bi], us, w);
        us.forEach((u, i) => { const j = index.get(u); r.info.z[j] = zc[i]; r.info.s[j] = sc[i]; r.info.v[j] = vc[i]; r.castky[j] = zc[i] + sc[i] + vc[i];
          r.vahy[j] = M[bi].celkem == null ? null : M[bi].useky ? w[i] : M[bi].celkem * (W > 0 ? w[i] / W : u.dny / D); });
      });
      const chybi = p.byty.filter((x, i) => M[i].stav === 'meri' && M[i].celkem == null), nekdo = M.some(m => m.celkem > 0);
      if (chybi.length && nekdo) hl('chyba', 'mereni', s.nazev + ': chybí náměr – ' + chybi.map(x => x.nazev).join(', ') + '.', 'sluzby');
      hlBezUdaje(s, sp);
      if (sp.bezMeridel) hl('info', 'bezmeridel', s.nazev + ': bez vodoměrů se spotřební složka dělí ' + (s.bezMeridel === 'plocha' ? 'podle plochy' : 'podle osob') + ' (§ 4 odst. 3 vyhl. 269/2015).', 'sluzby');
    }

    /* ---------- lidé: náklady × zálohy ---------- */
    const ucty = vse.map((u, j) => {
      const naklady = sluzby.map(r => r.castky[j]), naklad = soucet(naklady), n = u.najem;
      const r = { usek: u, naklady, naklad, vlastnik: !n || n.druh === 'vlastnik', pausal: !!(n && n.druh !== 'vlastnik' && n.pausal), platby: [], predpis: 0, prijato: 0, zalohySluzeb: null, vysledek: 0, zaokr: 0 };
      if (r.vlastnik || r.pausal) return r;
      const zEvidence = p.evidence.zdroj === 'evidence' ? ucetNajmu(p, n, { usek: u }).zalohy : null;
      r.platby = u.mesice.map(m => {
        r.predpis = sazbyMesice(p, n, m.ym).zalohy;                  // zůstane předpis posledního měsíce
        const pred = castMesice(r.predpis, m), rucne = n.platby[m.ym];
        if (zEvidence) return { ym: m.ym, predpis: pred, prijato: zEvidence[m.ym] || 0, rucne: false };
        return { ym: m.ym, predpis: pred, prijato: rucne != null ? hal(rucne) : pred, rucne: rucne != null };
      });
      r.prijato = soucet(r.platby.map(x => x.prijato));
      r.zalohySluzeb = rozdel(r.prijato, p.sluzby.map(s => hal(n.zalohy[s.id])));
      const presne = r.prijato - naklad;                             // + přeplatek, − nedoplatek
      r.vysledek = p.nastaveni.zaokr === 'koruny' ? Math.sign(presne) * Math.round(Math.abs(presne) / 100) * 100 || 0 : presne;
      r.zaokr = r.vysledek - presne;
      return r;
    });

    const celkem = soucet(sluzby.map(r => r.naklad)), nerozdeleno = soucet(sluzby.map(r => r.nerozdeleno));
    const souhrn = {
      naklad: celkem, nerozdeleno, najemci: soucet(ucty.filter(x => !x.vlastnik && !x.pausal).map(x => x.naklad)), pausal: soucet(ucty.filter(x => x.pausal).map(x => x.naklad)),
      vlastnik: soucet(ucty.filter(x => x.vlastnik).map(x => x.naklad)), prijato: soucet(ucty.map(x => x.prijato)),
      preplatky: soucet(ucty.map(x => Math.max(0, x.vysledek))), nedoplatky: soucet(ucty.map(x => Math.max(0, -x.vysledek))), dnu
    };
    souhrn.rozdil = celkem - nerozdeleno - soucet(ucty.map(x => x.naklad));

    /* ---------- kontroly zadání ---------- */
    if (!p.byty.length) hl('chyba', 'byty', 'Zadejte aspoň jeden byt.', 'dum');
    if (den(p.obdobi.do) + 1 > den(pridejMesice(p.obdobi.od, 12))) hl('chyba', 'obdobi', 'Zúčtovací období smí mít nejvýš dvanáct měsíců (§ 2 odst. 1 písm. c) zákona 67/2013).', 'dum');
    U.forEach((us, i) => { if (us.prekryv) hl('chyba', 'prekryv', p.byty[i].nazev + ': nájmy se časově překrývají, pozdější se počítá až od konce dřívějšího.', 'najemnici'); });
    for (const n of p.najmy) {
      const kdo = n.jmeno || 'Nájemce bez jména';
      if (!n.od) hl('chyba', 'najem', kdo + ': chybí začátek nájmu.', 'najemnici');
      else if (n.do && den(n.do) < den(n.od)) hl('chyba', 'najem', kdo + ': nájem končí dřív, než začíná.', 'najemnici');
      else if (!vse.some(u => u.najem === n)) hl('info', 'najem', kdo + ': nájem do zúčtovacího období nezasahuje, nic se neúčtuje.', 'najemnici');
    }
    for (const u of vse) {
      if (!u.najem) continue;
      const kdo = u.najem.jmeno || 'Nájemce bez jména', maximum = Math.max(...u.mesice.map(m => m.osob));
      if (!u.osobodny) hl('varovani', 'osoby', kdo + ': počet osob je nula, náklady dělené podle osob na něj nepřipadnou.', 'najemnici');
      // k-tá osoba tu byla v měsících, kde je osob aspoň k; stačí projít různé počty (nesmyslně velké číslo nesmí stránku zastavit)
      const kratce = [...new Set(u.mesice.map(m => Math.floor(m.osob)))].some(k => k > 1 && soucet(u.mesice.filter(m => m.osob >= k).map(m => m.dni / m.dnu)) <= 2);
      if (maximum > 1 && kratce && u.dny > 62) hl('varovani', 'osoby2', kdo + ': některá osoba bydlela v bytě nejvýš 2 měsíce. Rozhodné jsou jen osoby žijící v bytě déle než 2 měsíce období (§ 2 odst. 1 písm. g) zákona).', 'najemnici');
      if (u.najem.pausal && u.najem.druh !== 'vlastnik') {
        const dlouho = !u.najem.do || den(u.najem.do) + 1 > den(pridejMesice(u.najem.od, 24));
        if (dlouho && p.sluzby.some(s => ['teplo', 'tepla', 'voda'].includes(s.druh))) hl('chyba', 'pausal', kdo + ': u nájmu na dobu neurčitou nebo delší než 24 měsíců se teplo, teplá a studená voda musí vyúčtovat, do paušálu nepatří (§ 9 odst. 4 zákona).', 'najemnici');
      }
    }
    for (const r of sluzby) {
      const s = r.sluzba;
      if (r.nerozdeleno) hl('chyba', 'nerozdeleno', s.nazev + ': ' + kc(r.nerozdeleno) + ' není podle čeho rozdělit – doplňte ' + ({ osoby: 'počty osob', smerna: 'počty osob', plocha: 'plochy bytů', teplo: 'plochy bytů', tepla: 'plochy bytů', meridlo: 'naměřené hodnoty', vyusteni: 'počty vyústění do komína u bytů', zasuvky: 'počty zásuvek u bytů' }[s.klic] || 'údaje') + '.', s.klic === 'meridlo' ? 'sluzby' : s.klic === 'osoby' || s.klic === 'smerna' ? 'najemnici' : 'dum');
      if (!r.naklad) hl('info', 'naklad', s.nazev + ': náklad je nula.', 'sluzby');
      const zk = zakonnyKlic(p, s);
      if (!podleZakona(p, s) && !s.dohoda) hl('varovani', 'dohoda', s.nazev + ': způsob „' + KLICE[s.klic].nazev + '“ se liší od zákonného („' + KLICE[zk].nazev + '“). Potřebujete ujednání s dvoutřetinovou většinou nájemců v domě (§ 5 odst. 1).', 'sluzby');
      if (/reviz|odpis|fond oprav|oprav[ay]\b|pojištění|správ[auy] (domu|nemov)|dlouhodob/i.test(s.nazev)) hl('varovani', 'nesluzba', s.nazev + ': revize, odpisy a podobné položky nejsou nákladem na služby (§ 2 odst. 1 písm. d) zákona). Zkontrolujte, zda je smíte účtovat.', 'sluzby');
      if (/vyúčtov|rozúčtov|informac/i.test(s.nazev)) hl('varovani', 'nesluzba', s.nazev + ': náklady na vyhotovení a doručení vyúčtování ani na měsíční informace o spotřebě do služeb zahrnout nelze (§ 7 odst. 4, § 8a odst. 4).', 'sluzby');
      if (s.klic === 'meridlo' && s.dodavka > 0 && r.info.celkem > 0) {
        const od = (r.info.celkem - s.dodavka) / s.dodavka * 100;
        if (Math.abs(od) > 10) hl('varovani', 'hlavni', s.nazev + ': součet měřidel v bytech (' + cz(r.info.celkem) + ' ' + s.jednotka + ') se od dodaného množství (' + cz(s.dodavka) + ' ' + s.jednotka + ') liší o ' + cz(od, 0) + ' %. Prověřte odečty.', 'sluzby');
      }
      if ((r.info.mereni || []).some(m => m.zaporne)) hl('chyba', 'zaporne', s.nazev + ': konečný stav měřidla je menší než počáteční. Bylo vyměněné, nebo se číselník přetočil přes nuly? Zadejte přímo spotřebu.', 'sluzby');
    }
    if (p.evidence.den < DATA.DEN_SPLATNOSTI) hl('varovani', 'splatnost', 'Splatnost ' + p.evidence.den + '. den v měsíci: nájemné se platí nejpozději do pátého dne, dřívější termín nájemce nezavazuje (§ 2251 odst. 1 a § 2235 občanského zákoníku).', 'platby');
    if (p.nastaveni.pokuta > POKUTA_MAX) hl('chyba', 'pokuta', 'Pokuta smí být nejvýš 50 Kč za každý započatý den (§ 13 odst. 2 zákona).', 'lhuty');
    const poradi = { chyba: 0, varovani: 1, info: 2 };
    kontroly.sort((x, y) => poradi[x.uroven] - poradi[y.uroven]);
    return { useky: vse, poBytech: U, sluzby, ucty, souhrn, kontroly };
  }

  /**
   * Doporučená měsíční záloha po službách: dvanáctina nákladů, nahoru na celé desetikoruny (jen při užívání po skoro celý rok).
   * U vody zákon dovoluje nejvýš dvanáctinu (§ 4 odst. 3), proto dolů na celé koruny. Dobropis zálohu nedává.
   */
  function navrhZaloh(v, ucet) {
    if (ucet.vlastnik || ucet.pausal || ucet.usek.dny < 330) return null;
    return ucet.naklady.map((h, i) => {
      const m = Math.max(0, h) * 365 / ucet.usek.dny / 12;
      return v.sluzby[i].sluzba.druh === 'voda' ? Math.floor(m / 100 + 1e-9) * 100 : Math.ceil(m / 1000 - 1e-9) * 1000;
    });
  }

  /* ---------- lhůty ---------- */
  function lhutaDoruceni(p) { const zakl = pridejMesice(p.obdobi.do, 4); return { zakl, posun: posunNaPracovni(zakl) }; }
  /** Splatnost: dohodnutý počet dnů od doručení, nejvýš 4 měsíce (§ 7 odst. 3). */
  function splatnost(p, doruceno) {
    if (!jeDatum(doruceno)) return null;
    const max = pridejMesice(doruceno, 4), d = p.nastaveni.splatnost;
    const x = d > 0 && d < 200 ? pridejDny(doruceno, Math.round(d)) : max;
    return x > max ? max : x;
  }
  function lhuty(p, v) {
    const D = lhutaDoruceni(p), out = [{ kod: 'doruceni', kdo: '', datum: D.zakl, posun: D.posun, nazev: 'Doručit vyúčtování služeb', popis: 'Nejpozději do 4 měsíců od konce zúčtovacího období (§ 7 odst. 1 zákona 67/2013).', ceka: v ? v.ucty.some(x => !x.vlastnik && !x.pausal && !x.usek.najem.doruceno) : true }];
    for (const x of v ? v.ucty : []) {
      if (x.vlastnik || x.pausal || !jeDatum(x.usek.najem.doruceno)) continue;
      const n = x.usek.najem, d = n.doruceno, nam = pridejDny(d, 30), kdo = n.jmeno || x.usek.byt.nazev;
      out.push({ kod: 'namitky', kdo, datum: nam, posun: posunNaPracovni(nam), nazev: 'Konec lhůty pro námitky a žádost o doklady', popis: 'Nájemce má 30 dnů od doručení na písemnou žádost o doložení nákladů a na námitky; když o doklady požádá, běží mu 30 dnů na námitky od jejich doložení (§ 8).' });
      const s = splatnost(p, d);
      out.push({ kod: 'vyrovnani', kdo, datum: s, posun: posunNaPracovni(s), castka: x.vysledek, nazev: x.vysledek < 0 ? 'Splatnost nedoplatku' : x.vysledek > 0 ? 'Vrátit přeplatek' : 'Vyrovnání (nula)',
        popis: (p.nastaveni.splatnost ? 'Dohodnutá lhůta ' + p.nastaveni.splatnost + ' dnů od doručení' : 'Bez dohody nejpozději 4 měsíce od doručení') + ' (§ 7 odst. 3).' });
    }
    return out.sort((a, b) => a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0);
  }
  /** Pokuta za pozdě doručené vyúčtování: sazba × každý započatý den po lhůtě. */
  function pokuta(p, doruceno) {
    const L = lhutaDoruceni(p).posun;
    if (!jeDatum(doruceno) || den(doruceno) <= den(L)) return { dnu: 0, castka: 0 };
    const dnu = den(doruceno) - den(L);
    return { dnu, castka: dnu * hal(Math.min(POKUTA_MAX, p.nastaveni.pokuta)) };
  }
  /** Úrok z prodlení: repo sazba k 1. dni pololetí, v němž prodlení nastalo, + 8 procentních bodů (NV 351/2013 § 2). */
  function urokZProdleni(castka, prvniDen, doDne, repo) {
    if (!jeDatum(prvniDen) || !jeDatum(doDne) || den(doDne) < den(prvniDen)) return null;
    const pol = prvniDen.slice(0, 4) + (prvniDen.slice(5, 7) < '07' ? '-01-01' : '-07-01'), r = repo != null ? repo : REPO[pol];
    if (r == null) return { chybiRepo: pol };
    const u = urokJednoduchy(hal(castka), r + 8, den(prvniDen), den(doDne) + 1);
    return { pololeti: pol, repo: r, sazba: r + 8, dnu: den(doDne) + 1 - den(prvniDen), urok: Math.round(u) };
  }
  /** Jednoduchý úrok z jistiny v haléřích za dny [a, b); rok má skutečný počet dnů. */
  function urokJednoduchy(h, sazba, a, b) {
    let u = 0;
    for (let x = a; x < b;) { const y = +iso1(x).slice(0, 4), kon = Math.min(b, den((y + 1) + '-01-01')); u += h * sazba / 100 * (kon - x) / (den((y + 1) + '-01-01') - den(y + '-01-01')); x = kon; }
    return u;
  }

  /* ---------- jistota (kauce) ---------- */
  function kauce(n, keDni) {
    const k = n.kauce, konec = jeDatum(k.vraceno) ? k.vraceno : keDni, out = { konec, vlozeno: 0, urok: 0, srazky: 0, radky: [], limit: null, chyby: [] };
    for (const v of k.vklady) {
      const h = hal(v.castka); if (!h) continue;
      out.vlozeno += h;
      if (!jeDatum(v.datum)) { out.chyby.push('U složené částky ' + kc(h) + ' chybí datum, úrok se z ní nepočítá.'); continue; }
      const dnu = Math.max(0, den(konec) - den(v.datum)), presne = k.sazba > 0 ? urokJednoduchy(h, k.sazba, den(v.datum), den(v.datum) + dnu) : 0, u = Math.round(presne);   // na haléře po řádcích, ať listina sedí součtem
      out.radky.push({ datum: v.datum, castka: h, dnu, urok: u });
      out.urok += u;
    }
    out.srazky = soucet(k.srazky.map(s => Math.max(0, hal(s.castka))));
    out.kVraceni = out.vlozeno + out.urok - out.srazky;
    if (n.najemne > 0) {
      out.limit = hal(n.najemne) * NASOBEK_KAUCE; out.souhrn = out.vlozeno + Math.max(0, hal(k.pokuta));
      if (out.souhrn > out.limit) out.chyby.push('Jistota ' + (hal(k.pokuta) > 0 ? 'a smluvní pokuta v souhrnu ' : '') + kc(out.souhrn) + ' přesahují trojnásobek měsíčního nájemného ' + kc(out.limit) + ' (§ 2254 odst. 1 občanského zákoníku).');
    }
    if (out.vlozeno && !(k.sazba > 0)) out.chyby.push('Bez sazby se úrok nespočítá. Nájemce má na úroky právo od složení jistoty (§ 2254 odst. 2).');
    if (jeDatum(n.do) && jeDatum(k.vraceno) && den(k.vraceno) > den(n.do)) {
      out.pozde = den(k.vraceno) - den(n.do);
      out.chyby.push('Jistota se vrací při skončení nájmu (' + datumCz(n.do) + '), tady až o ' + out.pozde + ' dnů později – nájemce může chtít i úrok z prodlení.');
    }
    return out;
  }

  /* ---------- další období ---------- */
  function mesicuObdobi(p) {
    const po = pridejDny(p.obdobi.do, 1);
    for (let k = 1; k <= 12; k++) if (pridejMesice(p.obdobi.od, k) === po) return k;
    return 0;
  }
  /** Kopie projektu pro následující období: konečné stavy měřidel se stanou počátečními, náklady a platby se vyprázdní. */
  function dalsiObdobi(p0) {
    const p = normalizuj(JSON.parse(JSON.stringify(p0))), puv = spocti(p0), od = pridejDny(p.obdobi.do, 1), k = mesicuObdobi(p);
    const doo = k ? pridejDny(pridejMesice(od, k), -1) : pridejDny(od, den(p.obdobi.do) - den(p.obdobi.od));
    if (!p0.dum.id) p0.dum.id = 'd-' + p0.id;                             // spojí období i po změně adresy
    p.dum.id = p0.dum.id; p.id = noveId('p'); p.obdobi = { od, do: doo }; p.ukazka = p0.ukazka;
    const rok = p0.obdobi.od.slice(0, 4), novy = od.slice(0, 4);
    p.nazev = p0.nazev.includes(rok) ? p0.nazev.replace(rok, novy) : p0.nazev + ' ' + novy;
    p.nastaveni.vystaveno = ''; p.nastaveni.zalohyOd = ''; p.pruvodce = false;
    const sPlatbami = p0.evidence && p0.evidence.pohyby.length > 0, ymOd = od.slice(0, 7);
    p.evidence.pohyby = []; p.vydaje = [];
    p.najmy = p.najmy.filter(n => !n.do || den(n.do) >= den(od));
    for (const n of p.najmy) {
      const posl = puv.ucty.find(x => x.usek.najem && x.usek.najem.id === n.id);
      if (posl) n.osoby.vychozi = posl.usek.mesice[posl.usek.mesice.length - 1].osob;
      n.osoby.mesice = {}; n.platby = {}; n.doruceno = ''; n.upominky = [];
      // změny předpisu, které už platí, se stanou základem; dluh na nájemném nebo přeplatek se převede (nezaplacené zálohy jsou ve vyúčtování)
      const dnes = sazbyMesice(p, n, ymOd), puvZal = soucet(p.sluzby.map(s => hal(n.zalohy[s.id])));
      if (n.zmeny.some(z => z.od <= ymOd && z.najemne != null)) n.najemne = dnes.najemne / 100;
      if (dnes.zalohy !== puvZal) { const nz = rozdel(dnes.zalohy, p.sluzby.map(s => hal(n.zalohy[s.id]))) || rozdel(dnes.zalohy, p.sluzby.map(() => 1)) || []; p.sluzby.forEach((s, i) => { n.zalohy[s.id] = (nz[i] || 0) / 100; }); }
      n.zmeny = n.zmeny.filter(z => z.od > ymOd); n.prevod = null;
      if (sPlatbami) { const a = ucetNajmu(p0, p0.najmy.find(x => x.id === n.id)), pr = soucet(a.polozky.map(q => q.dluhN)) - Math.max(0, a.preplatek - a.vraceno); n.prevod = pr ? pr / 100 : null; }
    }
    const U = p.byty.map(b => usekyBytu(p, b));
    p.sluzby.forEach((s, si) => {
      s.naklad = 0; s.nakladVoda = 0; s.doklady = []; s.dodavka = null; s.dodavkaVoda = null; s.primo = {}; s.denostupneMinule = s.denostupne; s.denostupne = null;
      p.byty.forEach((b, bi) => {
        const m = s.mereni[b.id]; if (!m) return;
        const info = puv.sluzby[si].info.mereni && puv.sluzby[si].info.mereni[bi], us0 = puv.poBytech[bi], posl = us0[us0.length - 1];
        const z = (us0.length > 1 && m.odectenoPriZmene ? m.useky[posl.klic] : us0.length > 1 ? m.celkem : m.useky[posl && posl.klic] || m.celkem) || {};
        m.minule = info && info.celkem != null ? info.celkem : null;
        const nova = { poc: z.kon != null ? z.kon : null, kon: null, mnoz: null, zdroj: '' };
        m.useky = {}; m.celkem = Object.assign({}, nova);
        if (U[bi][0]) m.useky[U[bi][0].klic] = nova;
      });
    });
    return p;
  }

  /* ---------- výstupy ---------- */
  /** Text, který by tabulkový program spustil jako vzorec, dostane apostrof; záporné číslo zůstává číslem. */
  function csvPole(s) { s = String(s == null ? '' : s); if (/^[\s\u00a0]*[=+\-@＝＋－＠]|^[\t\r]/.test(s) && !/^-\d+([.,]\d+)?$/.test(s)) s = "'" + s; return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function csvKc(h) { return (h < 0 ? '-' : '') + Math.floor(Math.abs(h) / 100) + ',' + String(Math.abs(h) % 100).padStart(2, '0'); }
  function csv(p, v) {
    const r = [['Byt', 'Kdo', 'Od', 'Do', 'Dnů', 'Osobodny', ...p.sluzby.map(s => s.nazev), 'Náklady celkem', 'Přijaté zálohy', 'Zaokrouhlení', 'Přeplatek (+) / nedoplatek (-)']];
    for (const x of v.ucty) {
      const u = x.usek, n = u.najem, bez = x.vlastnik || x.pausal;
      r.push([u.byt.nazev, n ? n.jmeno + (x.vlastnik ? ' (pronajímatel)' : x.pausal ? ' (paušál)' : '') : 'neobsazeno – nese pronajímatel', iso1(u.od), iso1(u.do - 1), u.dny, u.osobodny, ...x.naklady.map(csvKc), csvKc(x.naklad), bez ? '' : csvKc(x.prijato), bez ? '' : csvKc(x.zaokr), bez ? '' : csvKc(x.vysledek)]);
    }
    r.push(['Celkem', '', p.obdobi.od, p.obdobi.do, '', '', ...v.sluzby.map(s => csvKc(s.naklad)), csvKc(v.souhrn.naklad), csvKc(v.souhrn.prijato), '', csvKc(v.souhrn.preplatky - v.souhrn.nedoplatky)]);
    return '\ufeff' + r.map(x => x.map(csvPole).join(';')).join('\r\n') + '\r\n';
  }
  function icsText(s) { return String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([;,])/g, '\\$1'); }
  function icsZalom(r) {                           // RFC 5545: nejvýš 75 bajtů na řádek
    const out = []; let akt = '', b = 0;
    for (const ch of r) { const c = ch.codePointAt(0), n = c < 128 ? 1 : c < 2048 ? 2 : c < 65536 ? 3 : 4; if (b + n > 74) { out.push(akt); akt = ' '; b = 1; } akt += ch; b += n; }
    out.push(akt);
    return out.join('\r\n');
  }
  function ics(p, L, razitko) {
    const r = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//webapp//Vyuctovani najmu//CS', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    L.forEach((l, i) => {
      const d = l.datum.replace(/-/g, ''), nazev = '🏘️ ' + l.nazev + (l.kdo ? ' – ' + l.kdo : '');
      r.push('BEGIN:VEVENT', 'UID:vyuctovani-' + cisteId(p.id) + '-' + l.kod + '-' + i + '-' + d + '@vyuctovani.local', 'DTSTAMP:' + (razitko || '20000101T000000Z'), 'DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + pridejDny(l.datum, 1).replace(/-/g, ''),
        'SUMMARY:' + icsText(nazev), 'DESCRIPTION:' + icsText(p.nazev + (l.castka ? '\nČástka: ' + kc(Math.abs(l.castka)) : '') + '\n' + l.popis),
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(nazev), 'TRIGGER:-P' + (l.kod === 'doruceni' ? 30 : 7) + 'D', 'END:VALARM', 'END:VEVENT');
    });
    r.push('END:VCALENDAR');
    return r.map(icsZalom).join('\r\n') + '\r\n';
  }

  /* ---------- ukázky (smyšlené) ---------- */
  function ukazkaDum() {
    const p = novyProjekt({ id: 'ukazka-dum', nazev: 'Dům U Lípy 2026', ukazka: true });
    p.dum.adresa = 'U Lípy 12, 999 99 Vzorov';
    p.pronajimatel = { jmeno: 'Jana Vzorová', adresa: 'U Lípy 12, 999 99 Vzorov', kontakt: 'jana@example.com', ucet: UKAZKOVY_UCET, misto: 'Vzorov' };
    const B = (id, nazev, plocha, zapoc, vyusteni) => p.byty.push(novyByt({ id, nazev, plocha, zapoc, vyusteni, zasuvky: 1 }));
    B('b1', 'Byt 1', 68, 66.4, 1); B('b2', 'Byt 2', 54, 52.5, 1); B('b3', 'Byt 3', 41, 39.8, 0); B('b4', 'Byt 4', 72, 70.1, 1);
    const S = (id, druh, o) => p.sluzby.push(novaSluzba(druh, Object.assign({ id }, o)));
    const M = (celkem, useky, o) => Object.assign(normMereni({}), { celkem: normHodnota(celkem), useky: useky || {} }, o);
    const h = (poc, kon) => normHodnota({ poc, kon });
    S('s1', 'teplo', { naklad: 96480, dodavka: 134, trida: 'E', zakladni: 50, jednotka: 'dílků', denostupne: 3460, denostupneMinule: 3610,
      mereni: { b1: M({}, { n1: h(0, 1420) }, { minule: 1515 }), b2: M({}, { n2: h(0, 690), 'prazdny|b2|2026-07-01': h(690, 690), n3: h(690, 1105) }, { minule: 1240 }), b3: M({}, { n4: h(0, 610) }, { minule: 655 }), b4: M({}, { n5: h(0, 1530) }, { minule: 1498 }) } });
    S('s2', 'tepla', { naklad: 31200, dodavka: 43.4, nakladVoda: 14630, dodavkaVoda: 110,
      mereni: { b1: M({}, { n1: h(212.4, 254.1) }), b2: M({}, { n2: h(148.2, 158.9), 'prazdny|b2|2026-07-01': h(158.9, 158.9), n3: h(158.9, 167.3) }), b3: M({}, { n4: h(97, 109.6) }), b4: M({}, { n5: h(301.5, 336.2) }) } });
    S('s3', 'voda', { naklad: 28994, dodavka: 218,
      mereni: { b1: M({}, { n1: h(486.2, 567.8) }), b2: M({}, { n2: h(351, 372.6), 'prazdny|b2|2026-07-01': h(372.6, 373.1), n3: h(373.1, 390.4) }), b3: M({}, { n4: h(204.8, 230.1) }), b4: M({}, { n5: h(612.7, 680.2) }) } });
    S('s4', 'osvetleni', { naklad: 3184.5, dodavka: 455, doklady: [{ popis: 'Elektřina spol. prostory, 1. pololetí', castka: 1642.5 }, { popis: 'Elektřina spol. prostory, 2. pololetí', castka: 1542 }] });
    S('s5', 'uklid', { naklad: 14400, klic: 'rovne', dohoda: true });
    S('s6', 'odpad', { naklad: 7860 });
    S('s7', 'kominy', { naklad: 2350 });
    const N = o => p.najmy.push(novyNajem(o));
    N({ id: 'n1', bytId: 'b1', jmeno: 'Petr a Lucie Ukázkovi', kontakt: 'byt1@example.com', od: '2023-05-01', vs: '2026001', najemne: 15800, osoby: { vychozi: 3, mesice: { '2026-01': 2, '2026-02': 2, '2026-03': 2, '2026-04': 2 } },
      zalohy: { s1: 2300, s2: 1300, s3: 850, s4: 90, s5: 300, s6: 250, s7: 60 }, kauce: novaKauce({ vklady: [{ datum: '2023-04-20', castka: 30000 }], sazba: 7.34 }) });
    N({ id: 'n2', bytId: 'b2', jmeno: 'Tomáš Příklad', kontakt: '', od: '2024-02-01', do: '2026-06-30', vs: '2026002', najemne: 13200, osoby: { vychozi: 1, mesice: {} },
      zalohy: { s1: 1800, s2: 500, s3: 350, s4: 40, s5: 300, s6: 100, s7: 60 }, platby: { '2026-06': 0 }, kauce: novaKauce({ vklady: [{ datum: '2024-01-25', castka: 26400 }], sazba: 7.34, vraceno: '2026-06-30', srazky: [{ popis: 'Výměna rozbitého umyvadla (faktura)', castka: 3150 }] }) });
    N({ id: 'n3', bytId: 'b2', jmeno: 'Eva Modelová', kontakt: '', ucet: '', od: '2026-08-01', vs: '2026003', najemne: 13900, osoby: { vychozi: 2, mesice: {} },
      zalohy: { s1: 1800, s2: 900, s3: 600, s4: 60, s5: 300, s6: 170, s7: 60 }, kauce: novaKauce({ vklady: [{ datum: '2026-07-28', castka: 27800 }], sazba: 7.34 }) });
    N({ id: 'n4', bytId: 'b3', jmeno: 'Karel Zkušební', kontakt: '', od: '2021-09-15', vs: '2026004', najemne: 11200, osoby: { vychozi: 1, mesice: {} }, zalohy: { s1: 1300, s2: 500, s3: 280, s4: 30, s5: 300, s6: 80 } });
    N({ id: 'n5', bytId: 'b4', jmeno: 'Jana Vzorová', druh: 'vlastnik', od: '2010-01-01', osoby: { vychozi: 3, mesice: {} } });
    p.nastaveni.splatnost = 30;
    /* smyšlené platby: každý platí předpis, dva opožděně, Tomáš Příklad dluží za červen */
    for (const [id, dny, pozde] of [['n1', 3, {}], ['n2', 4, { '2026-06': 0 }], ['n3', 2, { '2026-11': 24 }], ['n4', 5, { '2026-03': 27, '2026-08': 19 }]]) {
      const n = p.najmy.find(x => x.id === id);
      for (const m of usekyBytu(p, p.byty.find(b => b.id === n.bytId)).find(u => u.najem === n).mesice) {
        const s = sazbyMesice(p, n, m.ym), d = pozde[m.ym] != null ? pozde[m.ym] : dny;
        if (d) p.evidence.pohyby.push(novyPohyb({ id: 'u' + id + m.ym.replace('-', ''), najemId: id, datum: m.ym + '-' + String(d).padStart(2, '0'), castka: (s.najemne + s.zalohy) / 100, vs: n.vs, nazev: n.jmeno, zdroj: 'ukázka' }));
      }
    }
    p.evidence.pohyby.sort((x, y) => (x.datum < y.datum ? -1 : 1));
    return p;
  }
  function ukazkaByt() {
    const p = novyProjekt({ id: 'ukazka-byt', nazev: 'Pronajatý byt v SVJ 2026', ukazka: true });
    p.dum.adresa = 'Příkladná 7, 999 99 Vzorov';
    p.pronajimatel = { jmeno: 'Martin Vzor', adresa: 'Jiná 3, 999 99 Vzorov', kontakt: 'martin@example.com', ucet: UKAZKOVY_UCET, misto: 'Vzorov' };
    p.byty.push(novyByt({ id: 'b1', nazev: 'Byt č. 14', plocha: 58 }));
    const S = (id, druh, castka) => p.sluzby.push(novaSluzba(druh, { id, klic: 'primo', primo: { b1: castka } }));
    S('s1', 'teplo', 14380.2); S('s2', 'tepla', 8615.4); S('s3', 'voda', 4322.1); S('s4', 'vytah', 1260); S('s5', 'osvetleni', 412.8); S('s6', 'uklid', 1980); S('s7', 'odpad', 1104);
    p.najmy.push(novyNajem({ id: 'n1', bytId: 'b1', jmeno: 'Alena Ukázková', od: '2025-03-01', vs: '14', najemne: 16500, osoby: { vychozi: 2, mesice: {} },
      zalohy: { s1: 1300, s2: 800, s3: 400, s4: 100, s5: 50, s6: 150, s7: 100 }, kauce: novaKauce({ vklady: [{ datum: '2025-02-20', castka: 33000 }], sazba: 7.34 }) }));
    return p;
  }

  const api = { VERZE, KLIC, DATA, UKAZKOVY_UCET, STARY_UKAZKOVY_UCET, cisteId, podleZakona, bezUdaje, UCELY, novaEvidence, novyPohyb, normZvyseni, normPredani, sazbyMesice, castMesice, ucetNajmu, jeYm, dumId, stejnyDum, otiskTextu, DRUHY, KLICE, KLIMA, SMERNA, TRIDY, REPO, POKUTA_MAX, NASOBEK_KAUCE, MESICE,
    den, iso: iso1, jeDatum, datumCz, mesicCz, pridejMesice, pridejDny, mesiceV, velikonocniNedele, jePracovni, posunNaPracovni, dnuVMesici,
    cislo, hal, kc, cz, soucet, rozdel, noveId, novyByt, novyNajem, novaSluzba, novyProjekt, novaKauce, normalizuj, normMereni, normHodnota,
    rozsah, usekyBytu, useky, hodnota, mereniBytu, spotrebniTeplo, spotrebniVoda, nakladSluzby, zakonnyKlic, spocti, navrhZaloh,
    lhutaDoruceni, splatnost, lhuty, pokuta, urokZProdleni, urokJednoduchy, kauce, mesicuObdobi, dalsiObdobi, csv, csvPole, csvKc, ics, ukazkaDum, ukazkaByt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else koren.VYUCTOVANI = api;
})(typeof window !== 'undefined' ? window : globalThis);
