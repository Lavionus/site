/* ============================================================
   vyuctovani_najmu/uloziste.js – čtení a slučování uložených projektů
   (bez DOM a bez localStorage, test _test/vyuctovani_najmu_revize_test.js).

   Uložený tvar: {verze, aktivni, projekty: {id: projekt}, dan: {rok: volby},
   mapy: {podpis záhlaví: sloupce výpisu}, vadne: [{kdy, duvod, data}]}.
   Co se nedá přečíst, se nezahodí: zůstane ve „vadne“, dokud to člověk
   nestáhne do souboru.
   ============================================================ */
(function (koren) {
  'use strict';
  const J = typeof module !== 'undefined' && module.exports ? require('./jadro.js') : koren.VYUCTOVANI;
  const objekt = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), pole = v => (Array.isArray(v) ? v : []);

  function normDan(d) {
    const o = {};
    for (const [k, x] of Object.entries(objekt(d))) if (/^u?\d{4}$/.test(k)) o[k] = { dalsi: J.cislo(objekt(x).dalsi), vynechat: pole(objekt(x).vynechat).map(J.cisteId).filter(Boolean) };
    return o;
  }
  function normMapy(d) {
    const o = {};
    for (const [k, x] of Object.entries(objekt(d)).slice(-20)) {
      if (k in {}) continue;
      const m = {}; for (const [p, i] of Object.entries(objekt(x))) if (/^[a-zA-Z]{2,10}$/.test(p) && !(p in {}) && Number.isInteger(i) && i >= 0 && i < 200) m[p] = i;
      o[k] = m;
    }
    return o;
  }
  /** Text z úložiště → sklad. Nikdy nevyhodí chybu; projekty mohou být prázdné. o.nove = kolik nečitelných částí přibylo. */
  function nacti(text, ted) {
    const s = { verze: J.VERZE, aktivni: '', projekty: {}, dan: {}, mapy: {}, vadne: [], nove: 0 };
    if (text == null || text === '') return s;
    const vada = (duvod, data) => { s.vadne.push({ kdy: ted || Date.now(), duvod, data }); s.nove++; };
    let d;
    try { d = JSON.parse(text); } catch (x) { vada('Uložená data nejsou platný JSON.', String(text)); return s; }
    if (!d || typeof d !== 'object' || Array.isArray(d) || d.projekty != null && (typeof d.projekty !== 'object' || Array.isArray(d.projekty))) { vada('Uložená data mají neznámý tvar.', d); return s; }
    s.vadne = pole(d.vadne).filter(x => x && typeof x === 'object' && 'data' in x).map(x => ({ kdy: +x.kdy || 0, duvod: String(x.duvod || '').slice(0, 200), data: x.data }));
    s.dan = normDan(d.dan); s.mapy = normMapy(d.mapy);
    for (const [k, x] of Object.entries(objekt(d.projekty))) {
      try {
        const n = J.normalizuj(x), id = J.cisteId(k);
        n.id = id && !s.projekty[id] ? id : J.noveId('p'); n.upraveno = +x.upraveno || 0; s.projekty[n.id] = n;
        if (d.aktivni === k) s.aktivni = n.id;
      } catch (y) { vada('Projekt nejde přečíst: ' + (y.message || y), x); }
    }
    return s;
  }
  /** Co je na disku: kdy byl který projekt naposledy upravený a volby pro daň – podle toho se pozná, kdo co mezitím změnil. */
  const zaklad = s => ({ projekty: Object.fromEntries(Object.values(s.projekty).map(p => [p.id, p.upraveno || 0])), dan: Object.fromEntries(Object.entries(s.dan).map(([k, x]) => [k, JSON.stringify(x)])) });

  /**
   * Sloučí můj sklad s tím, co mezitím uložilo jiné okno. z = zaklad() z chvíle, kdy jsem naposledy četl nebo psal.
   * Každý projekt má toho, kdo ho změnil; změnili-li ho oba, zůstane můj a cizí se uloží jako kopie.
   * → {sklad, kopie: [názvy], prevzate: [id], smazane: [id]}
   */
  function slouc(muj, cizi, z) {
    const o = { verze: J.VERZE, aktivni: muj.aktivni, projekty: {}, dan: Object.assign({}, cizi.dan), mapy: Object.assign({}, cizi.mapy, muj.mapy), vadne: muj.vadne.slice() }, kopie = [], prevzate = [], smazane = [];
    for (const [k, x] of Object.entries(muj.dan)) if (!(k in cizi.dan) || JSON.stringify(x) !== z.dan[k]) o.dan[k] = x;
    const klic = x => JSON.stringify([x.duvod, x.data]), mam = new Set(muj.vadne.map(klic));
    for (const x of cizi.vadne) if (!mam.has(klic(x))) o.vadne.push(x);
    for (const id of new Set([...Object.keys(muj.projekty), ...Object.keys(cizi.projekty)])) {
      const a = muj.projekty[id], b = cizi.projekty[id], byl = id in z.projekty, puv = z.projekty[id] || 0, zmA = a && (a.upraveno || 0) !== puv, zmB = b && (b.upraveno || 0) !== puv;
      if (a && b) {
        if (!zmB) o.projekty[id] = a;
        else if (!zmA) { o.projekty[id] = b; prevzate.push(id); }
        else if ((a.upraveno || 0) === (b.upraveno || 0)) o.projekty[id] = a;
        else {
          o.projekty[id] = a;
          const k = J.normalizuj(JSON.parse(JSON.stringify(b))); k.id = J.noveId('p'); k.upraveno = b.upraveno; k.nazev = (b.nazev.slice(0, 60) + ' (z jiného okna)').slice(0, 80);
          o.projekty[k.id] = k; kopie.push(k.nazev);
        }
      } else if (a) { if (byl && !zmA) smazane.push(id); else o.projekty[id] = a; }
      else if (!byl || zmB) o.projekty[id] = b;                            // nový odjinud, nebo ho tam po mém smazání ještě někdo upravil
    }
    return { sklad: o, kopie, prevzate, smazane };
  }

  const api = { nacti, slouc, zaklad, normDan, normMapy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else koren.VYUCTOVANI_ULOZISTE = api;
})(typeof window !== 'undefined' ? window : globalThis);
