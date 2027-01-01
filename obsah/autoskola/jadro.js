// Autoškola – jádro bez DOM: oblasti a pravidla zkoušky, opakování podle chyb (Leitner),
// sestavení a vyhodnocení zkoušky nanečisto, odhad připravenosti, hledání.
// Testy: node _test/autoskola_test.js
(function (g) {
  'use strict';

  // Struktura zkoušky skupiny B podle cvičného testu Ministerstva dopravy (etesty.md.gov.cz):
  // 25 otázek, 30 minut, 50 bodů, úspěch od 43 bodů.
  const OBLASTI = [
    { id: 'pravidla',   nazev: 'Pravidla provozu',        ikona: '🚦', pocet: 10, body: 2, plny: 'Znalost pravidel provozu na pozemních komunikacích' },
    { id: 'bezpecnost', nazev: 'Bezpečná jízda',          ikona: '🛞', pocet: 4,  body: 2, plny: 'Znalost zásad bezpečné jízdy a ovládání vozidla' },
    { id: 'znacky',     nazev: 'Dopravní značky',         ikona: '⛔', pocet: 3,  body: 1, plny: 'Znalost dopravních značek, světelných a akustických signálů, dopravních zařízení a náležitého chování řidiče' },
    { id: 'situace',    nazev: 'Dopravní situace',        ikona: '🔀', pocet: 3,  body: 4, plny: 'Schopnost řešení dopravních situací' },
    { id: 'vozidla',    nazev: 'Podmínky provozu vozidel', ikona: '🔧', pocet: 2,  body: 1, plny: 'Znalost předpisů o podmínkách provozu vozidel na pozemních komunikacích' },
    { id: 'predpisy',   nazev: 'Související předpisy',    ikona: '📜', pocet: 2,  body: 2, plny: 'Znalost předpisů souvisejících s provozem na pozemních komunikacích' },
    { id: 'zdravoveda', nazev: 'Zdravotnická příprava',   ikona: '🩹', pocet: 1,  body: 1, plny: 'Znalost zdravotnické přípravy' },
  ];
  const ZKOUSKA = { minut: 30, max: 50, hranice: 43, otazek: 25 };

  // Leitnerovy přihrádky: chyba → 0, správně → +1 (max 5). Interval do dalšího opakování v hodinách.
  const INTERVAL_H = [0, 0.25, 24, 72, 168, 504];
  const UMIM_OD = 2;   // dvakrát po sobě správně od poslední chyby

  // ---------- náhoda ----------
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function zamichej(pole, r) {
    const a = pole.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const x = a[i]; a[i] = a[j]; a[j] = x;
    }
    return a;
  }

  // ---------- stav jedné otázky ----------
  // stav[id] = [přihrádka, správně, chyb, poslední ts (ms), poslední výsledek 1/0]
  function zaznamenej(stav, id, ok, ts) {
    const s = stav[id] || [0, 0, 0, 0, 0];
    if (ok) { s[0] = Math.min(5, s[0] + 1); s[1]++; s[4] = 1; }
    else { s[0] = 0; s[2]++; s[4] = 0; }
    s[3] = ts;
    stav[id] = s;
    return s;
  }
  function druh(s) {
    if (!s) return 'nova';
    if (s[0] >= UMIM_OD) return 'umim';
    if (s[4] === 0) return 'chybna';
    return 'ucim';
  }
  function splatna(s, ts) {
    if (!s) return true;
    return ts - s[3] >= INTERVAL_H[s[0]] * 3600e3;
  }

  // ---------- výběr otázek k procvičování ----------
  // volby: { oblasti: [indexy] | null, rezim: 'chytre'|'nove'|'chybne'|'nahodne'|'poradi', pocet, ts, r }
  function vyberProcvic(otazky, stav, volby) {
    const r = volby.r || Math.random;
    const ts = volby.ts || Date.now();
    const obl = volby.oblasti ? new Set(volby.oblasti) : null;
    let kand = otazky.filter(q => !obl || obl.has(q.o));
    const pocet = volby.pocet > 0 ? volby.pocet : kand.length;
    switch (volby.rezim) {
      case 'nove':
        kand = zamichej(kand.filter(q => !stav[q.id]), r); break;
      case 'chybne':
        kand = zamichej(kand.filter(q => stav[q.id] && stav[q.id][2] > 0 && stav[q.id][0] < UMIM_OD), r)
          .sort((a, b) => stav[b.id][2] - stav[a.id][2]);
        break;
      case 'nahodne':
        kand = zamichej(kand, r); break;
      case 'poradi':
        break;
      default: {
        // chytré opakování: až polovina sezení chyby, až třetina otázky „na řadě“ podle intervalu,
        // zbytek nové; když něco chybí, doplní se ostatními a nakonec i nesplatnými (nejdřív ty nejblíž splatnosti)
        const chyby = [], naRade = [], nove = [], pozdeji = [];
        zamichej(kand, r).forEach(q => {
          const s = stav[q.id];
          if (!s) nove.push(q);
          else if (s[0] === 0) chyby.push(q);
          else if (splatna(s, ts)) naRade.push(q);
          else pozdeji.push(q);
        });
        naRade.sort((a, b) => stav[a.id][0] - stav[b.id][0]);
        pozdeji.sort((a, b) => (stav[a.id][3] + INTERVAL_H[stav[a.id][0]] * 3600e3) - (stav[b.id][3] + INTERVAL_H[stav[b.id][0]] * 3600e3));
        const nCh = Math.min(chyby.length, Math.ceil(pocet * 0.5));
        const nNr = Math.min(naRade.length, Math.ceil(pocet * 0.3));
        const poradi = chyby.slice(0, nCh).concat(naRade.slice(0, nNr), nove, chyby.slice(nCh), naRade.slice(nNr), pozdeji);
        return zamichej(poradi.slice(0, pocet), r).map(q => q.id);
      }
    }
    return kand.slice(0, pocet).map(q => q.id);
  }

  // ---------- zkouška nanečisto ----------
  function vytvorTest(otazky, r) {
    r = r || Math.random;
    const ids = [];
    OBLASTI.forEach((ob, i) => {
      const v = zamichej(otazky.filter(q => q.o === i), r).slice(0, ob.pocet);
      v.forEach(q => ids.push(q.id));
    });
    return ids;
  }
  // Druhy testů: pocty = počet otázek po oblastech, cas v minutách. Ostrá zkouška má složení podle OBLASTI.
  const PLNE = OBLASTI.map(ob => ob.pocet);
  const TYPY_TESTU = {
    ostra: { nazev: 'Ostrá zkouška', pocty: PLNE, minut: ZKOUSKA.minut },
    kratky: { nazev: 'Krátký test', pocty: [3, 2, 1, 1, 1, 1, 1], minut: 12 },
    slabiny: { nazev: 'Test z mých slabin', pocty: PLNE, minut: ZKOUSKA.minut },
    sada: { nazev: 'Číslovaný test', pocty: PLNE, minut: ZKOUSKA.minut },
  };
  // Krátký a „slabinový“ test. U slabin mají přednost chybné, pak nové a rozučené, zvládnuté jen na doplnění.
  function vytvorTestTypu(otazky, typ, stav, r) {
    r = r || Math.random;
    const vaha = { chybna: 0, ucim: 1, nova: 1, umim: 2 };
    const ids = [];
    OBLASTI.forEach((ob, i) => {
      let v = zamichej(otazky.filter(q => q.o === i), r);
      if (typ === 'slabiny') v = v.sort((a, b) => vaha[druh(stav[a.id])] - vaha[druh(stav[b.id])]);
      v.slice(0, TYPY_TESTU[typ].pocty[i]).forEach(q => ids.push(q.id));
    });
    return ids;
  }
  const bodyTestu = typ => TYPY_TESTU[typ].pocty.reduce((a, n, i) => a + n * OBLASTI[i].body, 0);
  // Číslované testy: pevné rozdělení celého věstníku do testů se složením skutečné zkoušky.
  // Kdo projde všechny, viděl každou otázku aspoň jednou. Stejná data → vždy stejné testy.
  function sadyTestu(otazky) {
    const r = rng(2026);
    const po = OBLASTI.map((_, i) => zamichej(otazky.filter(q => q.o === i), r).map(q => q.id));
    const n = Math.max(...po.map((v, i) => Math.ceil(v.length / PLNE[i])));
    return Array.from({ length: n }, (_, t) => [].concat(...po.map((v, i) =>
      Array.from({ length: PLNE[i] }, (_x, j) => v[(t * PLNE[i] + j) % v.length]))));
  }
  // hranice úspěchu přepočtená na bodové maximum testu (50 → 43)
  function hraniceTestu(max) { return Math.ceil(ZKOUSKA.hranice * max / ZKOUSKA.max); }
  // odpovedi: { id: index původní odpovědi | null }
  function vyhodnotTest(mapa, ids, odpovedi) {
    const po = OBLASTI.map(ob => ({ body: 0, max: 0, spravne: 0, celkem: 0, nazev: ob.nazev }));
    let body = 0, max = 0;
    const chyby = [], nezodpovezene = [];
    ids.forEach(id => {
      const q = mapa[id];
      const b = OBLASTI[q.o].body;
      const p = po[q.o];
      p.max += b; p.celkem++; max += b;
      const odp = odpovedi[id];
      if (odp == null) { nezodpovezene.push(id); chyby.push(id); return; }
      if (odp === q.s) { body += b; p.body += b; p.spravne++; } else chyby.push(id);
    });
    const hranice = hraniceTestu(max);
    return { body, max, hranice, uspech: body >= hranice, poOblastech: po, chyby, nezodpovezene };
  }

  // ---------- připravenost ----------
  // Pravděpodobnost správné odpovědi podle stavu otázky (nová = tipování ze tří možností).
  function pSpravne(s) {
    if (!s) return 0.4;
    return [0.45, 0.72, 0.86, 0.92, 0.96, 0.98][s[0]];
  }
  // Odhad: očekávané body a šance na úspěch (Monte Carlo nad náhodnými testy).
  function pripravenost(otazky, stav, r, behu) {
    r = r || rng(12345);
    behu = behu || 2000;
    const poObl = OBLASTI.map((_, i) => otazky.filter(q => q.o === i).map(q => pSpravne(stav[q.id])));
    let ocekavane = 0;
    poObl.forEach((ps, i) => {
      const prumer = ps.reduce((a, b) => a + b, 0) / (ps.length || 1);
      ocekavane += prumer * OBLASTI[i].pocet * OBLASTI[i].body;
    });
    let uspechu = 0;
    for (let k = 0; k < behu; k++) {
      let body = 0;
      poObl.forEach((ps, i) => {
        const ob = OBLASTI[i];
        for (let j = 0; j < ob.pocet; j++) {
          const p = ps[Math.floor(r() * ps.length)];
          if (r() < p) body += ob.body;
        }
      });
      if (body >= ZKOUSKA.hranice) uspechu++;
    }
    return { body: ocekavane, sance: uspechu / behu };
  }

  // ---------- denní deník a plán ke zkoušce ----------
  // denik: { 'RRRR-MM-DD': [odpovědí, správně] } – místní datum
  function den(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function posunDen(ts, o) { const d = new Date(ts); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + o); return d.getTime(); }
  function zapisDen(denik, ts, ok) {
    const k = den(ts), z = denik[k] || (denik[k] = [0, 0]);
    z[0]++; if (ok) z[1]++;
    return z;
  }
  // kolik dní po sobě se uživatel učil (dnešek se počítá, ale jeho vynechání řadu ještě neruší)
  function serieDni(denik, ts) {
    let n = 0, o = denik[den(ts)] ? 0 : -1;
    while (denik[den(posunDen(ts, o))]) { n++; o--; }
    return n;
  }
  // datum: 'RRRR-MM-DD' | ''. Každá otázka potřebuje UMIM_OD správných odpovědí po sobě.
  function plan(otazky, stav, datum, ts) {
    const zbyva = otazky.reduce((a, q) => a + Math.max(0, UMIM_OD - (stav[q.id] ? stav[q.id][0] : 0)), 0);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datum || '');
    if (!m) return { dni: null, zbyva, denne: 30 };
    const cil = new Date(+m[1], +m[2] - 1, +m[3], 12).getTime();
    const dni = Math.round((cil - posunDen(ts, 0)) / 864e5);
    return { dni, zbyva, denne: dni > 0 ? Math.max(10, Math.ceil(zbyva / dni)) : 30 };
  }

  // souhrn pro přehled: počty podle druhu (celkem i po oblastech)
  function souhrn(otazky, stav) {
    const nula = () => ({ nova: 0, chybna: 0, ucim: 0, umim: 0, celkem: 0 });
    const celkem = nula();
    const po = OBLASTI.map(nula);
    otazky.forEach(q => {
      const d = druh(stav[q.id]);
      celkem[d]++; celkem.celkem++;
      po[q.o][d]++; po[q.o].celkem++;
    });
    return { celkem, poOblastech: po };
  }

  // ---------- hledání ----------
  function normalizuj(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function textOtazky(q) {
    return [q.k, q.t].concat(q.a.map(a => Array.isArray(a) ? a[0] : a)).join(' ');
  }
  function hledej(otazky, dotaz) {
    const slova = normalizuj(dotaz).split(/\s+/).filter(Boolean);
    if (!slova.length) return otazky.slice();
    return otazky.filter(q => {
      const t = q._n || (q._n = normalizuj(textOtazky(q)));
      return slova.every(s => t.includes(s));
    });
  }

  // ---------- výukové pomůcky ----------
  // Rozdíly mezi odpověďmi: slovo se zvýrazní, když se nevyskytuje ve všech ostatních odpovědích.
  // Vrací pro každou odpověď pole úseků [{t, dif}] (mezery a interpunkce zůstávají v úsecích).
  function rozdily(odpovedi) {
    const slova = t => t.split(/(\s+)/);
    const klic = w => normalizuj(w).replace(/[^\p{L}\p{N}]/gu, '');
    const mnoziny = odpovedi.map(a => new Set(slova(a).map(klic).filter(Boolean)));
    return odpovedi.map((a, i) => {
      const useky = [];
      slova(a).forEach(w => {
        const k = klic(w);
        const dif = !!k && mnoziny.some((m, j) => j !== i && !m.has(k));
        const posl = useky[useky.length - 1];
        if (posl && (posl.dif === dif || !k)) posl.t += w; else useky.push({ t: w, dif });
      });
      return useky;
    });
  }
  // Má zvýraznění smysl? Jen když odpovědi sdílejí podstatnou část textu (průměrně ≤ 80 % odlišných znaků);
  // u úplně odlišných krátkých odpovědí by byla zvýrazněná celá odpověď a jen by rušila.
  function rozdilyUzitecne(useky) {
    const podily = useky.map(us => {
      let dif = 0, vse = 0;
      us.forEach(u => { const n = u.t.replace(/\s+/g, '').length; vse += n; if (u.dif) dif += n; });
      return vse ? dif / vse : 0;
    });
    return podily.reduce((a, b) => a + b, 0) / (podily.length || 1) <= 0.8;
  }
  // Zápory v zadání, na kterých se v testu často chybuje („Řidič nesmí:“, „Řidič nemusí:“).
  // bez „lookbehind“: Safari ho umí až od 16.4 a na starším by spadl celý soubor – hranici před slovem proto chytá první skupina
  const ZAPOR = /(^|[^\p{L}])(není pravd\p{L}*|nepravdiv\p{L}*|nesprávn\p{L}*|není|nejsou|nepatří|nesmí|nesmíte|nesmějí|nemusí|nemusíte|nelze|nemůže|nemohou|neplatí|nedovoluje|neumožňuje|neupravuje|nepovažuje|neposkytnete|nevyplývá)(?![\p{L}])/giu;
  function zapory(text) {
    const useky = [];
    let posl = 0;
    text.replace(ZAPOR, (cele, pred, m, kde) => {
      const i = kde + pred.length;
      if (i > posl) useky.push({ t: text.slice(posl, i), z: false });
      useky.push({ t: m, z: true });
      posl = i + m.length;
      return cele;
    });
    if (posl < text.length) useky.push({ t: text.slice(posl), z: false });
    return useky;
  }

  const API = { OBLASTI, ZKOUSKA, INTERVAL_H, UMIM_OD, rng, zamichej, zaznamenej, druh, splatna,
    vyberProcvic, vytvorTest, TYPY_TESTU, vytvorTestTypu, bodyTestu, sadyTestu, hraniceTestu, vyhodnotTest,
    den, zapisDen, serieDni, plan, rozdily, rozdilyUzitecne, zapory, pSpravne, pripravenost, souhrn, normalizuj, hledej };
  g.AUTOSKOLA = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
