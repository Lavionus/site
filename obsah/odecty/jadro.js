/* ============================================================
   odecty/jadro.js – čistá logika Domácích odečtů (bez DOM).
   Objekty a měřidla, řady odečtů s výměnou měřidla, rozpočítání
   spotřeby do kalendářních měsíců (lineárně podle dnů), ceníky
   s platností od data, náklady, zálohy a vyúčtování, prognóza,
   kontrola věrohodnosti, migrace starých dat, CSV.
   V prohlížeči window.ODECTY_JADRO, v node module.exports
   (test _test/odecty_jadro_test.js).

   Konvence času: odečet s datem D je stav na začátku dne D (00:00).
   Den = celé číslo (dny od 1. 1. 1970 v UTC), interval [od, do).
   ============================================================ */
(function (koren) {
  'use strict';

  const VERZE = 2;
  const KLIC = 'webapp_odecty';
  const STARY_KLIC = 'domaci-odecty-v1';

  /* ---------- datum ---------- */
  const DEN_MS = 86400000;
  function den(iso) {                       // 'YYYY-MM-DD' → číslo dne
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(iso || ''));
    if (!m) return NaN;
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DEN_MS);
  }
  function iso(d) {                         // číslo dne → 'YYYY-MM-DD'
    return new Date(d * DEN_MS).toISOString().slice(0, 10);
  }
  function denZDate(dt) { return Math.round(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate()) / DEN_MS); }
  function dnes() { return denZDate(new Date()); }
  function rokMesic(d) { const t = new Date(d * DEN_MS); return [t.getUTCFullYear(), t.getUTCMonth() + 1]; }
  function ymKlic(y, m) { return y + '-' + String(m).padStart(2, '0'); }
  function mesicDne(d) { const [y, m] = rokMesic(d); return ymKlic(y, m); }
  function zacatekMesice(y, m) { return Math.round(Date.UTC(y, m - 1, 1) / DEN_MS); }
  function dnuVMesici(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function posunMesic(ym, k) {
    const [y, m] = ym.split('-').map(Number);
    const n = y * 12 + (m - 1) + k;
    return ymKlic(Math.floor(n / 12), (n % 12) + 1);
  }
  function rozsahYm(ym) {                   // 'YYYY-MM' → [od, do)
    const [y, m] = ym.split('-').map(Number);
    return [zacatekMesice(y, m), zacatekMesice(y, m) + dnuVMesici(y, m)];
  }
  /* Datum z textu: 2025-03-01, 1.3.2025, 1. 3. 2025, 1/3/2025 → ISO nebo null */
  function ctiDatum(s) {
    s = String(s == null ? '' : s).trim();
    let y, m, d, r;
    if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s))) { y = +r[1]; m = +r[2]; d = +r[3]; }
    else if ((r = /^(\d{1,2})\s*[./]\s*(\d{1,2})\s*[./]\s*(\d{4})$/.exec(s))) { d = +r[1]; m = +r[2]; y = +r[3]; }
    else return null;
    if (m < 1 || m > 12 || d < 1 || d > dnuVMesici(y, m)) return null;
    return ymKlic(y, m) + '-' + String(d).padStart(2, '0');
  }

  /* ---------- čísla ---------- */
  function cislo(v) {                       // '1 234,5' i 1234.5 → číslo nebo null
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim().replace(/[\s  ]/g, '');
    if (!s) return null;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '');   // 1.234,5
    s = s.replace(',', '.');
    if (!/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s)) return null;
    const n = parseFloat(s);
    return isFinite(n) ? n : null;
  }
  function zaokr(x, des) { const k = Math.pow(10, des == null ? 6 : des); return Math.round(x * k) / k; }
  function median(arr) {
    const a = arr.filter(x => x != null && isFinite(x)).sort((p, q) => p - q);
    if (!a.length) return null;
    const s = a.length >> 1;
    return a.length % 2 ? a[s] : (a[s - 1] + a[s]) / 2;
  }

  let citac = 0;
  function noveId(pref) {
    return (pref || 'x') + Date.now().toString(36) + (citac++).toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /* ---------- typy měřidel a komodity ---------- */
  const TYPY = {
    el:      { nazev: 'Elektřina (jednotarif)', kratce: 'Elektřina', jednotka: 'kWh', ikona: '⚡', komodita: 'el', desetinna: 1 },
    el2:     { nazev: 'Elektřina VT + NT', kratce: 'Elektřina VT/NT', jednotka: 'kWh', ikona: '⚡', komodita: 'el', desetinna: 1, registry: ['v', 'nt'] },
    voda:    { nazev: 'Voda studená', kratce: 'Voda', jednotka: 'm³', ikona: '💧', komodita: 'voda', desetinna: 3 },
    tuv:     { nazev: 'Voda teplá', kratce: 'Teplá voda', jednotka: 'm³', ikona: '♨️', komodita: 'tuv', desetinna: 3 },
    plyn:    { nazev: 'Plyn', kratce: 'Plyn', jednotka: 'm³', ikona: '🔥', komodita: 'plyn', desetinna: 3 },
    teplo:   { nazev: 'Teplo', kratce: 'Teplo', jednotka: 'GJ', ikona: '🌡️', komodita: 'teplo', desetinna: 3 },
    fve:     { nazev: 'FVE – výroba', kratce: 'FVE výroba', jednotka: 'kWh', ikona: '☀️', komodita: 'fve', desetinna: 1 },
    pretok:  { nazev: 'FVE – přetok do sítě', kratce: 'Přetok', jednotka: 'kWh', ikona: '🔌', komodita: 'pretok', desetinna: 1, prijem: true },
    vlastni: { nazev: 'Vlastní (jiná jednotka)', kratce: 'Vlastní', jednotka: '', ikona: '📟', komodita: null, desetinna: 2 },
  };
  const KOMODITY = {
    el:     { nazev: 'Elektřina', ikona: '⚡', jednotka: 'kWh' },
    voda:   { nazev: 'Voda studená', ikona: '💧', jednotka: 'm³' },
    tuv:    { nazev: 'Voda teplá', ikona: '♨️', jednotka: 'm³' },
    plyn:   { nazev: 'Plyn', ikona: '🔥', jednotka: 'm³' },
    teplo:  { nazev: 'Teplo', ikona: '🌡️', jednotka: 'GJ' },
    fve:    { nazev: 'FVE výroba', ikona: '☀️', jednotka: 'kWh' },
    pretok: { nazev: 'FVE přetok', ikona: '🔌', jednotka: 'kWh', prijem: true },
  };
  const ZDROJE = { vlastni: 'vlastní', dodavatel: 'dodavatel', odhad: 'odhad' };

  function typ(m) { return TYPY[m && m.typ] || TYPY.vlastni; }
  function registry(m) { return typ(m).registry || ['v']; }
  function jednotka(m) { return (m && m.typ === 'vlastni') ? (m.jednotka || '') : typ(m).jednotka; }
  function komodita(m) { return m.typ === 'vlastni' || !TYPY[m.typ] ? 'm:' + m.id : TYPY[m.typ].komodita; }
  function desetinna(m) { const d = m && m.desetinna; return (d != null && d >= 0 && d <= 4) ? d : typ(m).desetinna; }
  /* popis komodity – u vlastních měřidel podle měřidla */
  function infoKomodity(data, k) {
    if (KOMODITY[k]) return KOMODITY[k];
    const m = data.meridla.find(x => 'm:' + x.id === k);
    return { nazev: m ? m.nazev : k, ikona: '📟', jednotka: m ? jednotka(m) : '' };
  }

  /* ---------- prázdná data a normalizace ---------- */
  function prazdna() {
    return { verze: VERZE, objekty: [], meridla: [], odecty: [], ceniky: [], zalohy: [], nastaveni: vychoziNastaveni() };
  }
  function vychoziNastaveni() {
    return { objekt: null, cejchDni: 90, odecetDni: 45, vysokaNasobek: 3, denPlatby: 15 };
  }
  function normalizuj(d) {
    const o = prazdna();
    if (!d || typeof d !== 'object') return o;
    o.objekty = (Array.isArray(d.objekty) ? d.objekty : []).filter(x => x && x.id).map(x => ({
      id: String(x.id), nazev: String(x.nazev || 'Objekt'), adresa: x.adresa || '', poznamka: x.poznamka || '' }));
    const idObj = new Set(o.objekty.map(x => x.id));
    o.meridla = (Array.isArray(d.meridla) ? d.meridla : []).filter(x => x && x.id && idObj.has(x.objektId)).map(x => ({
      id: String(x.id), objektId: x.objektId, typ: TYPY[x.typ] ? x.typ : 'vlastni', nazev: String(x.nazev || TYPY[x.typ] && TYPY[x.typ].kratce || 'Měřidlo'),
      jednotka: x.jednotka || '', cislo: x.cislo || '', umisteni: x.umisteni || '',
      desetinna: x.desetinna == null || x.desetinna === '' ? null : Math.max(0, Math.min(4, +x.desetinna || 0)),
      poznamka: x.poznamka || '', cejchDo: ctiDatum(x.cejchDo) || '', archiv: !!x.archiv, poradi: +x.poradi || 0 }));
    const idMer = new Set(o.meridla.map(x => x.id));
    o.odecty = (Array.isArray(d.odecty) ? d.odecty : []).filter(x => x && idMer.has(x.meridloId) && ctiDatum(x.datum)).map(x => {
      const r = { id: String(x.id || noveId('o')), meridloId: x.meridloId, datum: ctiDatum(x.datum), stav: cislo(x.stav),
        zdroj: ZDROJE[x.zdroj] ? x.zdroj : 'vlastni', poznamka: x.poznamka || '', upraveno: +x.upraveno || 0 };
      if (cislo(x.stavNT) != null) r.stavNT = cislo(x.stavNT);
      if (x.foto) r.foto = String(x.foto);
      if (x.vymena && typeof x.vymena === 'object') {
        const v = x.vymena;
        r.vymena = { konec: cislo(v.konec), start: cislo(v.start) == null ? 0 : cislo(v.start) };
        if (v.konecNT != null || v.startNT != null) { r.vymena.konecNT = cislo(v.konecNT); r.vymena.startNT = cislo(v.startNT) == null ? 0 : cislo(v.startNT); }
        if (v.stareCislo) r.vymena.stareCislo = String(v.stareCislo);
      }
      return r;
    }).filter(r => r.stav != null || r.stavNT != null);
    o.ceniky = (Array.isArray(d.ceniky) ? d.ceniky : []).filter(x => x && idObj.has(x.objektId) && ctiDatum(x.od)).map(x => ({
      id: String(x.id || noveId('c')), objektId: x.objektId, komodita: String(x.komodita), od: ctiDatum(x.od),
      cena: cislo(x.cena), cenaNT: cislo(x.cenaNT), prepocet: cislo(x.prepocet),
      stale: (Array.isArray(x.stale) ? x.stale : []).map(s => ({ nazev: String(s.nazev || ''), castka: cislo(s.castka) || 0 })).filter(s => s.castka),
      dph: cislo(x.dph) == null ? 21 : cislo(x.dph), sDph: x.sDph !== false, poznamka: x.poznamka || '' }));
    o.zalohy = (Array.isArray(d.zalohy) ? d.zalohy : []).filter(x => x && idObj.has(x.objektId) && ctiDatum(x.od) && ctiDatum(x.do)).map(x => ({
      id: String(x.id || noveId('z')), objektId: x.objektId, komodita: String(x.komodita || 'vse'), od: ctiDatum(x.od), do: ctiDatum(x.do),
      castka: cislo(x.castka) || 0, perioda: [1, 3, 6, 12].includes(+x.perioda) ? +x.perioda : 1,
      den: Math.max(1, Math.min(28, +x.den || 15)), vyuctovano: cislo(x.vyuctovano), poznamka: x.poznamka || '' }));
    o.nastaveni = Object.assign(vychoziNastaveni(), d.nastaveni && typeof d.nastaveni === 'object' ? d.nastaveni : {});
    if (!o.objekty.some(x => x.id === o.nastaveni.objekt)) o.nastaveni.objekt = o.objekty.length ? o.objekty[0].id : null;
    serad(o);
    return o;
  }
  function serad(d) {
    d.odecty.sort((a, b) => a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0);
    d.ceniky.sort((a, b) => a.od < b.od ? -1 : a.od > b.od ? 1 : 0);
    return d;
  }

  /* ---------- migrace z verze 1 (domaci-odecty-v1) ---------- */
  const STARA_POLE = [
    ['electricity', 'el', 'Elektřina'],
    ['water', 'voda', 'Voda'],
    ['gas', 'plyn', 'Plyn'],
  ];
  function migrujV1(readings) {
    const d = prazdna();
    if (!Array.isArray(readings)) return d;
    const obj = { id: 'obj1', nazev: 'Domácnost', adresa: '', poznamka: 'Převedeno z původní verze stránky' };
    d.objekty.push(obj);
    d.nastaveni.objekt = obj.id;
    STARA_POLE.forEach(([pole, t, nazev], i) => {
      d.meridla.push({ id: 'm_' + t, objektId: obj.id, typ: t, nazev, jednotka: '', cislo: '', umisteni: '', desetinna: 2,
        poznamka: '', cejchDo: '', archiv: false, poradi: i });
    });
    readings.forEach((r, ri) => {
      if (!r || !r.year || !r.month) return;
      const y = +r.year, mo = Math.max(1, Math.min(12, +r.month));
      const dd = Math.max(1, Math.min(dnuVMesici(y, mo), +r.day || 1));   // starý výběr dne měl vždy 1–31
      const datum = ymKlic(y, mo) + '-' + String(dd).padStart(2, '0');
      STARA_POLE.forEach(([pole, t]) => {
        const v = cislo(r[pole]);
        if (v == null) return;
        const o = { id: 'o' + ri + t, meridloId: 'm_' + t, datum, stav: v, zdroj: 'vlastni', poznamka: r.note || '', upraveno: +r.updated || 0 };
        const s = r.vymena && r.vymena[pole];
        if (s && s.start != null) o.vymena = { konec: cislo(s.konec), start: cislo(s.start) || 0 };
        d.odecty.push(o);
      });
    });
    // měřidla bez jediného odečtu nezakládat (kromě úplně prázdných dat)
    const pouzita = new Set(d.odecty.map(o => o.meridloId));
    if (pouzita.size) d.meridla = d.meridla.filter(m => pouzita.has(m.id));
    return normalizuj(d);
  }
  /* Načtení libovolného formátu: v2, export v1 {version:1, readings}, pole v1 */
  function nactiCokoli(obj) {
    if (Array.isArray(obj)) return { data: migrujV1(obj), puvod: 'v1' };
    if (obj && typeof obj === 'object') {
      if (obj.verze >= 2 || Array.isArray(obj.meridla)) return { data: normalizuj(obj), puvod: 'v2' };
      if (Array.isArray(obj.readings)) return { data: migrujV1(obj.readings), puvod: 'v1' };
    }
    throw new Error('Neznámý formát souboru');
  }

  /* ---------- řady odečtů a spotřeba ---------- */
  /* Řada jednoho registru měřidla, seřazená podle data. registr 'v' = hlavní (VT), 'nt' = nízký tarif */
  function rada(data, meridloId, registr) {
    const nt = registr === 'nt';
    return data.odecty.filter(o => o.meridloId === meridloId && (nt ? o.stavNT : o.stav) != null)
      .map(o => {
        let v = null;
        if (o.vymena) {
          v = nt ? (o.vymena.startNT != null || o.vymena.konecNT !== undefined ? { konec: o.vymena.konecNT, start: o.vymena.startNT || 0 } : null)
                 : { konec: o.vymena.konec, start: o.vymena.start || 0 };
        }
        return { den: den(o.datum), stav: nt ? o.stavNT : o.stav, vymena: v, id: o.id, zdroj: o.zdroj };
      })
      .sort((a, b) => a.den - b.den);
  }
  /* Spotřeba mezi dvěma po sobě jdoucími body řady (výměna: doběh starého + náběh nového) */
  function spotrebaMezi(p, c) {
    if (!c.vymena) return c.stav - p.stav;
    if (c.vymena.konec == null) return null;    // konečný stav starého neznámý → nelze dopočítat
    return (c.vymena.konec - p.stav) + (c.stav - (c.vymena.start || 0));
  }
  function intervaly(r) {
    const out = [];
    for (let i = 1; i < r.length; i++) {
      const p = r[i - 1], c = r[i];
      if (c.den <= p.den) continue;
      out.push({ od: p.den, do: c.den, mnozstvi: spotrebaMezi(p, c), idDo: c.id, odhadZdroj: c.zdroj === 'odhad' || p.zdroj === 'odhad' });
    }
    return out;
  }
  /* Intervaly všech registrů měřidla: {v: [...], nt: [...]} */
  function intervalyMeridla(data, m) {
    const o = {};
    registry(m).forEach(r => { o[r] = intervaly(rada(data, m.id, r)); });
    return o;
  }
  /* Rozdělení intervalů do kalendářních měsíců poměrně podle dnů.
     → { 'YYYY-MM': { m: množství, dny: pokryté dny, dnu: dnů v měsíci } } */
  function doMesicu(iv, vysledek) {
    const out = vysledek || {};
    iv.forEach(i => {
      if (i.mnozstvi == null || i.do <= i.od) return;
      const sazba = i.mnozstvi / (i.do - i.od);
      let a = i.od;
      while (a < i.do) {
        const [y, mo] = rokMesic(a);
        const konecM = zacatekMesice(y, mo) + dnuVMesici(y, mo);
        const b = Math.min(i.do, konecM);
        const k = ymKlic(y, mo);
        const z = out[k] || (out[k] = { m: 0, dny: 0, dnu: dnuVMesici(y, mo), odhad: 0 });
        z.m += sazba * (b - a);
        z.dny += b - a;
        if (i.odhad) z.odhad += sazba * (b - a);
        a = b;
      }
    });
    return out;
  }
  /* Měsíční spotřeba měřidla (všechny registry dohromady i zvlášť) */
  function mesiceMeridla(data, m, s) {
    const iv = intervalyMeridla(data, m);
    const celkem = {};
    const zvlast = {};
    Object.keys(iv).forEach(r => {
      let x = iv[r];
      if (s && s.doDne) x = x.concat(odhadIntervaly(x, s.doDne));
      zvlast[r] = doMesicu(x);
      doMesicu(x, celkem);
    });
    // u dvou registrů je pokrytí dáno registrem s menším pokrytím (dny se nesčítají)
    if (Object.keys(iv).length > 1) {
      Object.keys(celkem).forEach(k => {
        celkem[k].dny = Math.min(...Object.keys(zvlast).map(r => (zvlast[r][k] || { dny: 0 }).dny));
      });
    }
    return { celkem, zvlast };
  }
  /* Součet intervalů v rozsahu [a, b) → {m, dny} */
  function soucet(iv, a, b) {
    let m = 0, dny = 0, odh = 0;
    iv.forEach(i => {
      if (i.mnozstvi == null) return;
      const x = Math.max(a, i.od), y = Math.min(b, i.do);
      if (y <= x) return;
      const q = i.mnozstvi * (y - x) / (i.do - i.od);
      m += q; dny += y - x;
      if (i.odhad) odh += q;
    });
    return { m, dny, odhad: odh };
  }
  function soucetMeridla(data, mer, a, b, doDne) {
    const iv = intervalyMeridla(data, mer);
    let m = 0, dny = Infinity, odh = 0;
    Object.keys(iv).forEach(r => {
      let x = iv[r];
      if (doDne) x = x.concat(odhadIntervaly(x, doDne));
      const s = soucet(x, a, b);
      m += s.m; odh += s.odhad; dny = Math.min(dny, s.dny);
    });
    return { m, dny: dny === Infinity ? 0 : dny, odhad: odh };
  }

  /* ---------- prognóza ---------- */
  /* Denní sazba pro budoucí den: loňský stejný měsíc (sezónnost) × trend, jinak průměr posledních ≤ 365 dní */
  function modelSpotreby(iv) {
    const platne = iv.filter(i => i.mnozstvi != null);
    if (!platne.length) return null;
    const posledni = platne[platne.length - 1].do;
    const prvni = platne[0].od;
    const rok = soucet(platne, Math.max(prvni, posledni - 365), posledni);
    const zaklad = rok.dny ? rok.m / rok.dny : null;
    if (zaklad == null) return null;
    // trend: posledních 365 dní proti předchozím 365 (jen při plném pokrytí), omezený 0,6–1,6
    let trend = 1;
    if (rok.dny >= 330) {
      const pred = soucet(platne, posledni - 730, posledni - 365);
      if (pred.dny >= 330 && pred.m > 0) trend = Math.max(0.6, Math.min(1.6, (rok.m / rok.dny) / (pred.m / pred.dny)));
    }
    const mesice = doMesicu(platne);
    function sazba(d) {
      const ym = mesicDne(d);
      for (let k = 1; k <= 3; k++) {
        const z = mesice[posunMesic(ym, -12 * k)];
        if (z && z.dny >= z.dnu * 0.8) return (z.m / z.dny) * trend;
      }
      return zaklad;
    }
    return { posledni, prvni, zaklad, trend, sazba, rok };
  }
  /* Odhadnuté intervaly od posledního odečtu do dne doDne (po měsících, se sezónností) */
  function odhadIntervaly(iv, doDne) {
    const mod = modelSpotreby(iv);
    if (!mod || doDne <= mod.posledni) return [];
    const out = [];
    let a = mod.posledni;
    while (a < doDne) {
      const [y, mo] = rokMesic(a);
      const b = Math.min(doDne, zacatekMesice(y, mo) + dnuVMesici(y, mo));
      out.push({ od: a, do: b, mnozstvi: mod.sazba(a) * (b - a), odhad: true });
      a = b;
    }
    return out;
  }
  /* Prognóza měřidla k dnešku: průměr/den, posledních 12 měsíců, letos a odhad za celý rok */
  function prognoza(data, mer, dnesDen) {
    const d0 = dnesDen == null ? dnes() : dnesDen;
    const iv = intervalyMeridla(data, mer);
    const regs = Object.keys(iv);
    let zaklad = 0, posledni = null, mamModel = false, rok12 = 0, rok12dny = Infinity;
    regs.forEach(r => {
      const mod = modelSpotreby(iv[r]);
      if (!mod) return;
      mamModel = true;
      zaklad += mod.zaklad;
      posledni = posledni == null ? mod.posledni : Math.min(posledni, mod.posledni);
      rok12 += mod.rok.m; rok12dny = Math.min(rok12dny, mod.rok.dny);
    });
    if (!mamModel) return null;
    const [y] = rokMesic(d0);
    const zacRoku = zacatekMesice(y, 1), konRoku = zacatekMesice(y + 1, 1);
    const letos = soucetMeridla(data, mer, zacRoku, Math.min(konRoku, posledni));
    const odhadRok = soucetMeridla(data, mer, zacRoku, konRoku, konRoku);
    const loni = soucetMeridla(data, mer, zacatekMesice(y - 1, 1), zacatekMesice(y, 1));
    // stejné období loni (1. 1. → den posledního odečtu letos, posunuto o rok)
    let loniStejne = null;
    if (posledni > zacRoku) {
      const posunuto = den(iso(posledni).replace(/^\d{4}/, String(y - 1)).replace(/-02-29$/, '-03-01'));
      const s = soucetMeridla(data, mer, zacatekMesice(y - 1, 1), posunuto);
      if (s.dny >= (posunuto - zacatekMesice(y - 1, 1)) * 0.9) loniStejne = s.m;
    }
    return {
      denne: zaklad,                                   // průměr za den (posledních ≤ 365 dní)
      posl12: rok12dny >= 330 ? rok12 * 365 / rok12dny : null,
      rocniOdhad: rok12dny >= 330 ? rok12 * 365 / rok12dny : zaklad * 365,
      letos: letos.m, letosDny: letos.dny,
      loniStejne, loni: loni.dny >= 330 ? loni.m : null,
      odhadRok: odhadRok.m, posledni,
    };
  }

  /* ---------- kontrola věrohodnosti ---------- */
  /* Vrací pole varování {kod, ...}; ukládání neblokuje. */
  function zkontroluj(data, mer, zaznam, nastaveni) {
    const nast = Object.assign(vychoziNastaveni(), nastaveni || {});
    const var_ = [];
    const d = den(zaznam.datum);
    registry(mer).forEach(reg => {
      const nt = reg === 'nt';
      const stav = nt ? zaznam.stavNT : zaznam.stav;
      if (stav == null) return;
      const v = zaznam.vymena ? (nt ? { konec: zaznam.vymena.konecNT, start: zaznam.vymena.startNT || 0 } : { konec: zaznam.vymena.konec, start: zaznam.vymena.start || 0 }) : null;
      const r = rada(data, mer.id, reg).filter(x => x.id !== zaznam.id && x.den !== d);
      const pred = r.filter(x => x.den < d).pop();
      const po = r.find(x => x.den > d);
      if (v && stav < v.start) var_.push({ kod: 'pod_startem', reg });
      if (pred) {
        if (!v && stav < pred.stav) var_.push({ kod: 'pokles', reg, rozdil: stav - pred.stav });
        if (v && v.konec != null && v.konec < pred.stav) var_.push({ kod: 'pokles_stare', reg });
        const q = spotrebaMezi(pred, { den: d, stav, vymena: v });
        if (q != null && q >= 0) {
          const sazby = intervaly(r.filter(x => x.den < d)).filter(i => i.mnozstvi != null && i.mnozstvi >= 0).map(i => i.mnozstvi / (i.do - i.od));
          const med = median(sazby);
          const s = q / (d - pred.den);
          if (sazby.length >= 3 && med > 0 && s > med * nast.vysokaNasobek)
            var_.push({ kod: 'vysoka', reg, nasobek: s / med, denne: s, median: med });
        }
      }
      if (po && !po.vymena && po.stav < stav) var_.push({ kod: 'vyssi_nez_dalsi', reg, dalsi: po.stav, datum: iso(po.den) });
    });
    if (d > dnes() + 1) var_.push({ kod: 'budoucnost' });
    return var_;
  }
  /* Nápověda k zadání: předchozí stav, odhad k datu podle průměru */
  function napoveda(data, mer, datum, reg) {
    const d = den(datum);
    const r = rada(data, mer.id, reg || 'v');
    const pred = r.filter(x => x.den < d).pop() || null;
    const ted = r.find(x => x.den === d) || null;
    let odhad = null;
    if (pred) {
      const mod = modelSpotreby(intervaly(r.filter(x => x.den <= pred.den)));
      if (mod) {
        let q = 0;
        for (let a = pred.den; a < d;) {
          const [y, mo] = rokMesic(a);
          const b = Math.min(d, zacatekMesice(y, mo) + dnuVMesici(y, mo));
          q += mod.sazba(a) * (b - a); a = b;
        }
        odhad = pred.stav + q;
      }
    }
    return { pred: pred ? { datum: iso(pred.den), stav: pred.stav } : null, odhad, ted: ted ? ted.stav : null };
  }

  /* ---------- ceníky a náklady ---------- */
  function cenikyKomodity(data, objektId, kom) {
    return data.ceniky.filter(c => c.objektId === objektId && c.komodita === kom).sort((a, b) => a.od < b.od ? -1 : 1);
  }
  function cenikNaDen(seznam, d) {
    let c = null;
    for (const x of seznam) { if (den(x.od) <= d) c = x; else break; }
    return c;
  }
  function koefDph(c) { return 1 + (c.dph || 0) / 100; }
  /* Cena s DPH a bez DPH z ceníku */
  function obeCeny(c, castka) {
    return c.sDph ? { s: castka, bez: castka / koefDph(c) } : { s: castka * koefDph(c), bez: castka };
  }
  function staleMesicne(c) { return (c.stale || []).reduce((s, x) => s + (x.castka || 0), 0); }
  /* Rozdělí interval [a, b) v hranicích měsíců a v dnech změn ceníku */
  function useky(a, b, ceniky) {
    const hranice = new Set();
    ceniky.forEach(c => { const x = den(c.od); if (x > a && x < b) hranice.add(x); });
    for (let x = a; x < b;) {
      const [y, mo] = rokMesic(x);
      x = zacatekMesice(y, mo) + dnuVMesici(y, mo);
      if (x < b) hranice.add(x);
    }
    const h = [a, ...[...hranice].sort((p, q) => p - q), b];
    const out = [];
    for (let i = 1; i < h.length; i++) if (h[i] > h[i - 1]) out.push([h[i - 1], h[i]]);
    return out;
  }
  function meridlaObjektu(data, objektId, sArchivem) {
    return data.meridla.filter(m => m.objektId === objektId && (sArchivem !== false || !m.archiv))
      .sort((a, b) => (a.poradi - b.poradi) || (a.nazev < b.nazev ? -1 : 1));
  }
  function komodityObjektu(data, objektId) {
    const k = [];
    meridlaObjektu(data, objektId).forEach(m => { const x = komodita(m); if (!k.includes(x)) k.push(x); });
    data.ceniky.forEach(c => { if (c.objektId === objektId && !k.includes(c.komodita)) k.push(c.komodita); });
    return k;
  }
  /* Náklady objektu v rozsahu dnů [a, b).
     volby: { komodity: [..] | null, doDne: den – do kdy dopočítat odhadem spotřebu za posledním odečtem }
     → { celkem, bezDph, komodity: {k: {mnozstvi, odhadMnozstvi, variabilni, stale, celkem, bezDph, chybiCenik}} } */
  function naklady(data, objektId, a, b, volby) {
    const v = volby || {};
    const out = { celkem: 0, bezDph: 0, odhad: 0, komodity: {} };
    const pridej = (k) => out.komodity[k] || (out.komodity[k] = { mnozstvi: 0, odhadMnozstvi: 0, variabilni: 0, stale: 0, celkem: 0, bezDph: 0, odhad: 0, chybiCenik: false, pocatek: null });
    const meridla = meridlaObjektu(data, objektId);
    meridla.forEach(m => {
      const k = komodita(m);
      if (v.komodity && !v.komodity.includes(k)) return;
      const cen = cenikyKomodity(data, objektId, k);
      const z = pridej(k);
      const prijem = !!typ(m).prijem;
      const iv = intervalyMeridla(data, m);
      Object.keys(iv).forEach(reg => {
        let x = iv[reg];
        const prvni = x.length ? x[0].od : null;
        if (prvni != null) z.pocatek = z.pocatek == null ? prvni : Math.min(z.pocatek, prvni);
        if (v.doDne) x = x.concat(odhadIntervaly(x, v.doDne));
        x.forEach(i => {
          if (i.mnozstvi == null) return;
          const p = Math.max(a, i.od), q = Math.min(b, i.do);
          if (q <= p) return;
          const sazba = i.mnozstvi / (i.do - i.od);
          useky(p, q, cen).forEach(([s, e]) => {
            const mn = sazba * (e - s);
            z.mnozstvi += mn;
            if (i.odhad) z.odhadMnozstvi += mn;
            const c = cenikNaDen(cen, s);
            if (!c) { if (mn) z.chybiCenik = true; return; }
            const jc = reg === 'nt' ? (c.cenaNT != null ? c.cenaNT : c.cena) : c.cena;
            if (jc == null) { if (mn) z.chybiCenik = true; return; }
            const kc = mn * (c.prepocet || 1) * jc * (prijem ? -1 : 1);
            const ob = obeCeny(c, kc);
            z.variabilni += ob.s; z.celkem += ob.s; z.bezDph += ob.bez;
            if (i.odhad) z.odhad += ob.s;
          });
        });
      });
    });
    // stálé měsíční platby: poměrně podle dnů, od prvního odečtu komodity (nebo od ceníku, není-li měřidlo)
    const kom = v.komodity || komodityObjektu(data, objektId);
    kom.forEach(k => {
      const cen = cenikyKomodity(data, objektId, k);
      if (!cen.length) return;
      const z = pridej(k);
      const start = Math.max(a, z.pocatek != null ? z.pocatek : den(cen[0].od));
      const konec = v.doDne ? b : Math.min(b, posledniOdecetKomodity(data, objektId, k) || b);
      if (konec <= start) return;
      useky(start, konec, cen).forEach(([s, e]) => {
        const c = cenikNaDen(cen, s);
        if (!c) return;
        const [y, mo] = rokMesic(s);
        const kc = staleMesicne(c) * (e - s) / dnuVMesici(y, mo);
        if (!kc) return;
        const ob = obeCeny(c, kc);
        z.stale += ob.s; z.celkem += ob.s; z.bezDph += ob.bez;
        const posl = posledniOdecetKomodity(data, objektId, k);
        if (posl != null && e > posl) z.odhad += ob.s * (e - Math.max(s, posl)) / (e - s);
      });
    });
    Object.values(out.komodity).forEach(z => { out.celkem += z.celkem; out.bezDph += z.bezDph; out.odhad += z.odhad; });
    return out;
  }
  function posledniOdecetKomodity(data, objektId, k) {
    let p = null;
    meridlaObjektu(data, objektId).filter(m => komodita(m) === k).forEach(m => {
      registry(m).forEach(reg => {
        const r = rada(data, m.id, reg);
        if (r.length) { const x = r[r.length - 1].den; p = p == null ? x : Math.min(p, x); }
      });
    });
    return p;
  }
  /* Náklady po měsících: [{ym, ...naklady}] pro měsíce od..do (včetně) */
  function nakladyPoMesicich(data, objektId, odYm, doYm, volby) {
    const out = [];
    for (let ym = odYm; ym <= doYm; ym = posunMesic(ym, 1)) {
      const [a, b] = rozsahYm(ym);
      out.push(Object.assign({ ym }, naklady(data, objektId, a, b, volby)));
    }
    return out;
  }

  /* ---------- zálohy a vyúčtování ---------- */
  function platbyZalohy(z) {
    const od = den(z.od), dok = den(z.do) + 1;
    const out = [];
    let [y, m] = rokMesic(od);
    for (let i = 0; i < 400; i++) {
      const dd = Math.min(z.den || 15, dnuVMesici(y, m));
      const d = zacatekMesice(y, m) + dd - 1;
      if (d >= dok) break;
      if (d >= od) out.push(d);
      else if (i === 0) out.push(od);           // období začíná po dni splatnosti → první platba hned
      m += z.perioda || 1;
      while (m > 12) { m -= 12; y++; }
    }
    return out;
  }
  function stavZalohy(data, z, dnesDen) {
    const d0 = dnesDen == null ? dnes() : dnesDen;
    const od = den(z.od), dok = den(z.do) + 1;
    const platby = platbyZalohy(z);
    const predpis = platby.length * z.castka;
    const zaplaceno = platby.filter(d => d <= d0).length * z.castka;
    const kom = z.komodita === 'vse' ? null : [z.komodita];
    const kDnesku = naklady(data, z.objektId, od, Math.max(od, Math.min(dok, d0 + 1)), { komodity: kom, doDne: Math.min(dok, d0 + 1) });
    const celkem = naklady(data, z.objektId, od, dok, { komodity: kom, doDne: dok });
    const zbyva = platby.filter(d => d > d0).length;
    const mesicu = Math.max(1, Math.round((dok - od) / 30.4375));
    const nahoru = (x, k) => Math.ceil(x / k) * k;
    return {
      od, do: dok, platby, predpis, zaplaceno, zbyva,
      nakladyKDnesku: kDnesku.celkem, odhadKDnesku: kDnesku.odhad,
      nakladyCelkem: celkem.celkem, odhadCelkem: celkem.odhad,
      saldoKDnesku: zaplaceno - kDnesku.celkem,          // + přeplatek, − nedoplatek
      saldoKonec: predpis - celkem.celkem,
      doporucena: celkem.celkem > 0 ? nahoru(celkem.celkem / mesicu * (z.perioda || 1), 100) : 0,
      doporucenaZbytek: zbyva ? Math.max(0, nahoru((celkem.celkem - zaplaceno) / zbyva, 100)) : null,
      chybiCenik: Object.values(celkem.komodity).some(k => k.chybiCenik),
      // od kdy odečty pokrývají všechny komodity zálohy (dřív nejsou náklady započtené)
      pokrytoOd: Object.values(celkem.komodity).reduce((x, k) => k.pocatek == null ? x : Math.max(x == null ? -Infinity : x, k.pocatek), null),
      pomer: dok > od ? Math.max(0, Math.min(1, (d0 + 1 - od) / (dok - od))) : 1,
    };
  }

  /* ---------- cejch ---------- */
  function cejchStav(m, dnesDen, dni) {
    if (!m.cejchDo) return null;
    const zbyva = den(m.cejchDo) - (dnesDen == null ? dnes() : dnesDen);
    return { zbyva, stav: zbyva < 0 ? 'propadly' : zbyva <= (dni == null ? 90 : dni) ? 'brzy' : 'ok' };
  }

  /* ---------- CSV ---------- */
  const BOM = '﻿';
  function csvPole(v) {
    const s = v == null ? '' : String(v);
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csvCislo(x, des) {
    if (x == null || !isFinite(x)) return '';
    return String(zaokr(x, des == null ? 6 : des)).replace('.', ',');
  }
  function csvRadky(radky) { return BOM + radky.map(r => r.map(csvPole).join(';')).join('\r\n') + '\r\n'; }
  function ctiCsv(text) {
    text = String(text || '').replace(/^﻿/, '');
    const prvni = text.split(/\r?\n/)[0] || '';
    const oddel = [';', '\t', ','].sort((a, b) => prvni.split(b).length - prvni.split(a).length)[0];
    const radky = []; let r = [], pole = '', uv = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (uv) {
        if (ch === '"') { if (text[i + 1] === '"') { pole += '"'; i++; } else uv = false; }
        else pole += ch;
      } else if (ch === '"' && pole === '') uv = true;      // uvozovky platí jen na začátku pole
      else if (ch === oddel) { r.push(pole); pole = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        r.push(pole); pole = '';
        if (r.some(x => x.trim() !== '')) radky.push(r);
        r = [];
      } else pole += ch;
    }
    r.push(pole);
    if (r.some(x => x.trim() !== '')) radky.push(r);
    return radky;
  }
  const HLAVICKA_ODECTU = ['datum', 'objekt', 'měřidlo', 'typ', 'výrobní číslo', 'jednotka', 'stav', 'stav NT', 'spotřeba od minula', 'zdroj', 'výměna – konec starého', 'výměna – start nového', 'poznámka'];
  function exportCsvOdectu(data, objektId) {
    const radky = [HLAVICKA_ODECTU];
    const mer = new Map(data.meridla.map(m => [m.id, m]));
    const obj = new Map(data.objekty.map(o => [o.id, o]));
    // spotřeba od minula po měřidlech
    const spot = {};
    data.meridla.forEach(m => {
      registry(m).forEach(reg => intervaly(rada(data, m.id, reg)).forEach(i => {
        if (i.mnozstvi == null) return;
        spot[i.idDo] = (spot[i.idDo] || 0) + i.mnozstvi;
      }));
    });
    data.odecty.forEach(o => {
      const m = mer.get(o.meridloId);
      if (!m || (objektId && m.objektId !== objektId)) return;
      radky.push([o.datum, (obj.get(m.objektId) || {}).nazev || '', m.nazev, typ(m).nazev, m.cislo, jednotka(m),
        csvCislo(o.stav), csvCislo(o.stavNT), csvCislo(spot[o.id], 4), ZDROJE[o.zdroj] || '',
        o.vymena ? csvCislo(o.vymena.konec) : '', o.vymena ? csvCislo(o.vymena.start) : '', o.poznamka]);
    });
    return csvRadky(radky);
  }
  function exportCsvMesicu(data, objektId) {
    const radky = [['měsíc', 'objekt', 'měřidlo', 'jednotka', 'spotřeba', 'pokrytí dnů', 'dnů v měsíci', 'průměr za den']];
    data.meridla.forEach(m => {
      if (objektId && m.objektId !== objektId) return;
      const o = data.objekty.find(x => x.id === m.objektId) || {};
      const mes = mesiceMeridla(data, m).celkem;
      Object.keys(mes).sort().forEach(ym => {
        const z = mes[ym];
        radky.push([ym, o.nazev || '', m.nazev, jednotka(m), csvCislo(z.m, 4), z.dny, z.dnu, csvCislo(z.dny ? z.m / z.dny : null, 4)]);
      });
    });
    return csvRadky(radky);
  }
  /* Import CSV odečtů: sloupce datum;měřidlo;stav (volitelně stav NT, zdroj, poznámka, objekt, výrobní číslo,
     výměna – konec starého, výměna – start nového; tak je zapisuje i export a skript Odečet pro Scriptable).
     Měřidlo se hledá podle výrobního čísla, ID nebo názvu (bez ohledu na velikost písmen a diakritiku). */
  function bezDiakritiky(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }
  function importCsvOdectu(data, text, objektId) {
    const radky = ctiCsv(text);
    const vys = { pridano: 0, upraveno: 0, chyby: [] };
    if (!radky.length) return vys;
    let sl = { datum: 0, meridlo: 1, stav: 2, nt: -1, zdroj: -1, poznamka: -1, objekt: -1, cislo: -1, vKonec: -1, vStart: -1 };
    let start = 0;
    if (!ctiDatum(radky[0][0])) {               // hlavička
      const h = radky[0].map(bezDiakritiky);
      const najdi = (...vz) => h.findIndex(x => vz.some(v => x === v));
      const najdiZac = (...vz) => h.findIndex(x => vz.some(v => x.startsWith(v)));
      sl = {
        datum: najdiZac('datum', 'date'),
        meridlo: najdi('meridlo', 'meter', 'nazev'),
        stav: najdi('stav', 'stav vt', 'reading', 'hodnota'),
        nt: najdi('stav nt', 'nt'),
        zdroj: najdi('zdroj', 'source'),
        poznamka: najdiZac('poznamka', 'note'),
        objekt: najdi('objekt', 'misto'),
        cislo: najdiZac('vyrobni cislo', 'cislo meridla', 'serial'),
        vKonec: h.findIndex(x => x.startsWith('vymena') && x.includes('konec')),
        vStart: h.findIndex(x => x.startsWith('vymena') && x.includes('start')),
      };
      start = 1;
      if (sl.datum < 0 || sl.stav < 0 || (sl.meridlo < 0 && sl.cislo < 0)) {
        vys.chyby.push({ radek: 1, kod: 'hlavicka' });
        return vys;
      }
    }
    const zdrojZTextu = t => { const b = bezDiakritiky(t); return b.startsWith('dod') ? 'dodavatel' : b.startsWith('odh') ? 'odhad' : 'vlastni'; };
    for (let i = start; i < radky.length; i++) {
      const r = radky[i];
      const datum = ctiDatum(r[sl.datum]);
      if (!datum) { vys.chyby.push({ radek: i + 1, kod: 'datum', hodnota: r[sl.datum] }); continue; }
      const jm = sl.meridlo >= 0 ? bezDiakritiky(r[sl.meridlo]) : '';
      const cis = sl.cislo >= 0 ? String(r[sl.cislo] || '').trim() : '';
      const nazObj = sl.objekt >= 0 ? bezDiakritiky(r[sl.objekt]) : '';
      let kand = data.meridla;
      if (nazObj) {
        const o = data.objekty.find(x => bezDiakritiky(x.nazev) === nazObj);
        if (o) kand = kand.filter(m => m.objektId === o.id);
      } else if (objektId) {
        const vObj = kand.filter(m => m.objektId === objektId);
        if (vObj.length) kand = vObj.concat(kand.filter(m => m.objektId !== objektId));
      }
      const m = (cis && kand.find(x => x.cislo && x.cislo === cis)) || kand.find(x => x.id === (r[sl.meridlo] || '').trim()) ||
        kand.find(x => bezDiakritiky(x.nazev) === jm) || (jm && kand.find(x => bezDiakritiky(x.cislo) === jm));
      if (!m) { vys.chyby.push({ radek: i + 1, kod: 'meridlo', hodnota: r[sl.meridlo] || cis }); continue; }
      const stav = cislo(r[sl.stav]);
      const nt = sl.nt >= 0 ? cislo(r[sl.nt]) : null;
      if (stav == null && nt == null) { vys.chyby.push({ radek: i + 1, kod: 'stav', hodnota: r[sl.stav] }); continue; }
      const existujici = data.odecty.find(o => o.meridloId === m.id && o.datum === datum);
      const zaznam = existujici || { id: noveId('o'), meridloId: m.id, datum, zdroj: 'vlastni', poznamka: '' };
      if (stav != null) zaznam.stav = stav;
      if (nt != null && registry(m).includes('nt')) zaznam.stavNT = nt;
      if (sl.zdroj >= 0 && r[sl.zdroj]) zaznam.zdroj = zdrojZTextu(r[sl.zdroj]);
      if (sl.poznamka >= 0 && r[sl.poznamka] != null && r[sl.poznamka] !== '') zaznam.poznamka = r[sl.poznamka];
      const vKonec = sl.vKonec >= 0 ? cislo(r[sl.vKonec]) : null;
      if (vKonec != null) {
        const vStart = sl.vStart >= 0 ? cislo(r[sl.vStart]) : null;
        zaznam.vymena = Object.assign({}, zaznam.vymena || {}, { konec: vKonec, start: vStart == null ? 0 : vStart });
      }
      zaznam.upraveno = Date.now();
      if (existujici) vys.upraveno++; else { data.odecty.push(zaznam); vys.pridano++; }
    }
    serad(data);
    return vys;
  }

  /* ---------- ukázková data (deterministická) ---------- */
  function ukazkovaData(dnesDen) {
    const d0 = dnesDen == null ? dnes() : dnesDen;
    let semeno = 12345;
    const nahoda = () => { semeno = (semeno * 1103515245 + 12345) & 0x7fffffff; return semeno / 0x7fffffff; };
    const d = prazdna();
    d.objekty.push({ id: 'u_dum', nazev: 'Rodinný dům (ukázka)', adresa: '', poznamka: 'Smyšlená data pro vyzkoušení' });
    d.objekty.push({ id: 'u_chata', nazev: 'Chata (ukázka)', adresa: '', poznamka: '' });
    d.nastaveni.objekt = 'u_dum';
    const M = (id, objektId, t, nazev, extra) => d.meridla.push(Object.assign({ id, objektId, typ: t, nazev, jednotka: '', cislo: '', umisteni: '',
      desetinna: null, poznamka: '', cejchDo: '', archiv: false, poradi: d.meridla.length }, extra || {}));
    const [ry] = rokMesic(d0);
    M('u_el', 'u_dum', 'el2', 'Elektroměr', { cislo: '0123456', umisteni: 'pilíř u plotu', cejchDo: iso(d0 + 400) });
    M('u_plyn', 'u_dum', 'plyn', 'Plynoměr', { cislo: 'G4-778812', umisteni: 'skříň na fasádě', cejchDo: iso(d0 + 45) });
    M('u_voda', 'u_dum', 'voda', 'Vodoměr', { cislo: 'V-2291', umisteni: 'šachta', cejchDo: iso(zacatekMesice(ry + 4, 3)) });
    M('u_fve', 'u_dum', 'fve', 'Střídač FVE', { umisteni: 'technická místnost' });
    M('u_pretok', 'u_dum', 'pretok', 'Přetok (elektroměr 2.8.0)', {});
    M('u_ch_el', 'u_chata', 'el', 'Elektroměr chata', { cislo: '998877' });
    M('u_ch_voda', 'u_chata', 'voda', 'Studna – vodoměr', {});
    // sezónní profil (index měsíce 0–11) – denní spotřeba
    const sez = {
      vt: [9, 8.5, 7.5, 6.5, 6, 5.5, 5.5, 5.5, 6, 7, 8, 9.5],
      nt: [14, 13, 10, 7, 5, 4, 4, 4, 5, 8, 11, 14],
      plyn: [7.5, 6.8, 5.2, 3.2, 1.4, 0.7, 0.6, 0.6, 1.2, 3, 5.2, 7.2],
      voda: [0.33, 0.33, 0.34, 0.35, 0.38, 0.42, 0.45, 0.44, 0.38, 0.35, 0.33, 0.33],
      fve: [3, 6, 11, 16, 20, 22, 22, 19, 13, 8, 3.5, 2.2],
      ch_el: [3, 3, 2.5, 2, 3, 4, 6, 6, 3, 2.5, 2.5, 3],
      ch_voda: [0.01, 0.01, 0.01, 0.03, 0.06, 0.08, 0.12, 0.12, 0.05, 0.02, 0.01, 0.01],
    };
    const stavy = { vt: 21450, nt: 30120, plyn: 8120, voda: 612, fve: 4300, pretok: 1800, ch_el: 5120, ch_voda: 140 };
    let start = zacatekMesice(ry - 2, 1);
    let posl = start;
    const zapis = (id, datum, stav, extra) => d.odecty.push(Object.assign({ id: noveId('o'), meridloId: id, datum: iso(datum), stav: zaokr(stav, 3), zdroj: 'vlastni', poznamka: '', upraveno: 0 }, extra || {}));
    const prirustek = (klic, a, b) => {
      let q = 0;
      for (let x = a; x < b; x++) { const [, mo] = rokMesic(x); q += sez[klic][mo - 1] * (0.85 + 0.3 * nahoda()); }
      return q;
    };
    let vymenaHotova = false, cilY = ry - 2, cilM = 1;      // cílový měsíc dalšího odečtu
    for (let x = start; x <= d0; ) {
      if (x > start) {
        stavy.vt += prirustek('vt', posl, x); stavy.nt += prirustek('nt', posl, x);
        stavy.plyn += prirustek('plyn', posl, x); stavy.voda += prirustek('voda', posl, x);
        const vyroba = prirustek('fve', posl, x);
        stavy.fve += vyroba; stavy.pretok += vyroba * 0.45;
        stavy.ch_el += prirustek('ch_el', posl, x); stavy.ch_voda += prirustek('ch_voda', posl, x);
      }
      zapis('u_el', x, stavy.vt, { stavNT: zaokr(stavy.nt, 1) });
      zapis('u_plyn', x, stavy.plyn);
      // výměna vodoměru (ověření) v březnu loňského roku
      if (!vymenaHotova && cilY === ry - 1 && cilM >= 3) {
        const konec = stavy.voda; stavy.voda = 0.25;
        zapis('u_voda', x, stavy.voda, { vymena: { konec: zaokr(konec, 3), start: 0, stareCislo: 'V-1180' }, poznamka: 'výměna vodoměru – nové ověření' });
        vymenaHotova = true;
      } else zapis('u_voda', x, stavy.voda);
      zapis('u_fve', x, stavy.fve); zapis('u_pretok', x, stavy.pretok);
      if (cilM % 2 === 1 || x === start) { zapis('u_ch_el', x, stavy.ch_el); zapis('u_ch_voda', x, stavy.ch_voda); }
      posl = x;
      // další odečet kolem 1. dne následujícího měsíce (± pár dní), poslední před dneškem
      if (++cilM > 12) { cilM = 1; cilY++; }
      const dalsi = zacatekMesice(cilY, cilM) + Math.floor(nahoda() * 4) - 1;
      if (dalsi > d0) break;
      x = Math.max(x + 20, dalsi);
    }
    d.odecty.filter(o => o.meridloId === 'u_el').slice(-1).forEach(o => { o.zdroj = 'dodavatel'; });
    // ceníky – smyšlené ceny (ne aktuální nabídka trhu)
    const C = (komodita, od, cena, extra) => d.ceniky.push(Object.assign({ id: noveId('c'), objektId: 'u_dum', komodita, od: iso(od), cena,
      cenaNT: null, prepocet: null, stale: [], dph: 21, sDph: true, poznamka: 'ukázková cena' }, extra || {}));
    C('el', start, 5.2, { cenaNT: 3.6, stale: [{ nazev: 'jistič', castka: 280 }, { nazev: 'stálý plat', castka: 150 }] });
    C('el', zacatekMesice(ry, 1), 4.8, { cenaNT: 3.3, stale: [{ nazev: 'jistič', castka: 290 }, { nazev: 'stálý plat', castka: 150 }] });
    C('plyn', start, 2.1, { prepocet: 10.6, stale: [{ nazev: 'stálý plat', castka: 160 }] });
    C('voda', start, 125, { stale: [{ nazev: 'paušál', castka: 40 }], dph: 12 });
    C('pretok', start, 1.2, { dph: 0, sDph: true });
    d.ceniky.push({ id: noveId('c'), objektId: 'u_chata', komodita: 'el', od: iso(start), cena: 6.1, cenaNT: null, prepocet: null,
      stale: [{ nazev: 'jistič a stálý plat', castka: 240 }], dph: 21, sDph: true, poznamka: 'ukázková cena' });
    d.zalohy.push({ id: noveId('z'), objektId: 'u_dum', komodita: 'el', od: iso(zacatekMesice(ry, 1)), do: iso(zacatekMesice(ry + 1, 1) - 1), castka: 2400, perioda: 1, den: 15, vyuctovano: null, poznamka: 'ukázka' });
    d.zalohy.push({ id: noveId('z'), objektId: 'u_dum', komodita: 'plyn', od: iso(zacatekMesice(ry - 1, 6)), do: iso(zacatekMesice(ry, 6) - 1), castka: 2400, perioda: 1, den: 20, vyuctovano: -1850, poznamka: 'ukázka' });
    d.zalohy.push({ id: noveId('z'), objektId: 'u_dum', komodita: 'plyn', od: iso(zacatekMesice(ry, 6)), do: iso(zacatekMesice(ry + 1, 6) - 1), castka: 2500, perioda: 1, den: 20, vyuctovano: null, poznamka: 'ukázka' });
    return normalizuj(d);
  }

  const api = {
    VERZE, KLIC, STARY_KLIC, TYPY, KOMODITY, ZDROJE,
    den, iso, dnes, denZDate, rokMesic, ymKlic, mesicDne, zacatekMesice, dnuVMesici, posunMesic, rozsahYm, ctiDatum,
    cislo, zaokr, median, noveId,
    typ, registry, jednotka, komodita, desetinna, infoKomodity,
    prazdna, vychoziNastaveni, normalizuj, serad, migrujV1, nactiCokoli,
    rada, spotrebaMezi, intervaly, intervalyMeridla, doMesicu, mesiceMeridla, soucet, soucetMeridla,
    modelSpotreby, odhadIntervaly, prognoza, zkontroluj, napoveda,
    cenikyKomodity, cenikNaDen, obeCeny, staleMesicne, useky, meridlaObjektu, komodityObjektu,
    naklady, nakladyPoMesicich, posledniOdecetKomodity, platbyZalohy, stavZalohy, cejchStav,
    csvCislo, csvRadky, ctiCsv, exportCsvOdectu, exportCsvMesicu, importCsvOdectu, bezDiakritiky,
    ukazkovaData,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (koren) koren.ODECTY_JADRO = api;
})(typeof window !== 'undefined' ? window : null);
