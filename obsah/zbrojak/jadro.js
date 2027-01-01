// Zbrojní oprávnění – jádro bez DOM: oddíly a kapitoly souboru otázek MV, pravidla zkoušky,
// opakování podle chyb (Leitner), sestavení a vyhodnocení testu, odhad připravenosti, hledání
// a výukové pomůcky (rozdíly mezi odpověďmi, zvýraznění záporů).
// Testy: node _test/zbrojak_test.js
(function (g) {
  'use strict';

  // Oddíly souboru testových otázek MV (platný od 1. 1. 2026, zákon č. 90/2024 Sb.)
  const ODDILY = [
    { id: 'zakon',      nazev: 'Zákon o zbraních a střelivu', kratce: 'Zákon o zbraních', ikona: '⚖️' },
    { id: 'provadeci',  nazev: 'Prováděcí právní předpisy',   kratce: 'Prováděcí předpisy', ikona: '📑' },
    { id: 'jine',       nazev: 'Jiné právní předpisy',        kratce: 'Jiné předpisy', ikona: '📜' },
    { id: 'nauka',      nazev: 'Nauka o zbraních a střelivu', kratce: 'Nauka o zbraních', ikona: '🔧' },
    { id: 'zdravoveda', nazev: 'Zdravotnické minimum',        kratce: 'Zdravověda', ikona: '🩹' },
  ];

  // Kapitoly podle pořadí otázek v souboru (otázky jdou po paragrafech zákona a přílohách).
  // Názvy jsou orientační – slouží k procházení, nejsou součástí souboru MV.
  const KAPITOLY = [
    [1, 18, 'Základní pojmy a působnost zákona'],
    [19, 48, 'Kategorie zbraní a střeliva, kdo s nimi smí nakládat'],
    [49, 78, 'Obecné povinnosti a zákazy'],
    [79, 114, 'Zbrojní oprávnění a jeho podmínky'],
    [115, 156, 'Zkouška odborné způsobilosti a zkušební komisař'],
    [157, 196, 'Zbrojní licence'],
    [197, 228, 'Výjimky, povolení a zapsaná autorizace'],
    [229, 267, 'Střelnice a střelba'],
    [268, 303, 'Registrace zbraní a evidence'],
    [304, 321, 'Přenechání a svěření zbraně'],
    [322, 333, 'Nošení a vystavování zbraní'],
    [334, 345, 'Zabezpečení zbraní a střeliva'],
    [346, 360, 'Označení zbraní, školení a nevratné úpravy'],
    [361, 378, 'Úpravy a znehodnocení zbraní, evropský zbrojní pas'],
    [379, 399, 'Přeshraniční pohyb, přeprava, nálezy a zničení'],
    [400, 420, 'Preventivní opatření a centrální registr zbraní'],
    [421, 450, 'Řízení, přestupky a přechodná ustanovení'],
    [451, 504, 'Definice pojmů (příloha č. 1 zákona)'],
    [505, 561, 'Zařazení zbraní a střeliva do kategorií (příloha č. 2)'],
    [562, 596, 'Pravidla manipulace se zbraní a střelby při zkoušce'],
    [597, 609, 'Technické požadavky a zabezpečení (nařízení vlády)'],
    [610, 618, 'Zbraně a vnitřní bezpečnost státu (zákon č. 14/2021 Sb.)'],
    [619, 623, 'Munice, vojenský materiál a zahraniční obchod'],
    [624, 628, 'Ověřování zbraní a zkušební značky'],
    [629, 631, 'Trestné činy a přestupky se zbraní'],
    [632, 648, 'Krajní nouze a nutná obrana'],
    [649, 678, 'Střelivo na obrázcích'],
    [679, 717, 'Zbraně, jejich části a značky na obrázcích'],
    [718, 756, 'Konstrukce a druhy zbraní'],
    [757, 783, 'Ráže, střelivo, dostřel a střelnice'],
    [784, 799, 'Zásady bezpečného zacházení se zbraní'],
    [800, 837, 'Zdravotnické minimum – první pomoc'],
  ].map(([od, doC, nazev], i) => ({ i, od, do: doC, nazev }));

  // Složení testu: zákon č. 90/2024 Sb. § 20 odst. 3 (30 otázek, 40 minut, 26 / 28 správně)
  // a nařízení vlády č. 238/2025 Sb. § 12 odst. 2 (17 právo, 5 nauka, 5 zásady bezpečného
  // nakládání, 3 zdravotnické minimum). Soubor MV nauku a zásady neodděluje → 10 z oddílu IV.
  const SKUPINY = [
    { id: 'pravo', nazev: 'Právní předpisy', ikona: '⚖️', oddily: [0, 1, 2], pocet: 17 },
    { id: 'nauka', nazev: 'Nauka o zbraních a bezpečné zacházení', ikona: '🔧', oddily: [3], pocet: 10 },
    { id: 'zdravoveda', nazev: 'Zdravotnické minimum', ikona: '🩹', oddily: [4], pocet: 3 },
  ];
  const ZKOUSKA = { minut: 40, otazek: 30, hranice: { obecne: 26, rozsirene: 28 } };
  const DRUHY_ZO = [
    { id: 'obecne', nazev: 'Obecné zbrojní oprávnění', hranice: 26 },
    { id: 'rozsirene', nazev: 'Rozšířené zbrojní oprávnění', hranice: 28 },
  ];

  const INTERVAL_H = [0, 0.25, 24, 72, 168, 504];
  const UMIM_OD = 2;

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

  function kapitola(c) {
    for (const k of KAPITOLY) if (c >= k.od && c <= k.do) return k.i;
    return -1;
  }
  function skupina(o) { return SKUPINY.findIndex(s => s.oddily.includes(o)); }

  // ---------- stav otázky: [přihrádka, správně, chyb, poslední ts, poslední výsledek] ----------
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
  function splatna(s, ts) { return !s || ts - s[3] >= INTERVAL_H[s[0]] * 3600e3; }

  // ---------- výběr k procvičování (kandidáti už vyfiltrovaní volajícím) ----------
  // volby: { rezim: 'chytre'|'nove'|'chybne'|'nahodne'|'poradi', pocet (0 = vše), ts, r }
  function vyberProcvic(kand, stav, volby) {
    const r = volby.r || Math.random;
    const ts = volby.ts || Date.now();
    const pocet = volby.pocet > 0 ? volby.pocet : kand.length;
    let v;
    switch (volby.rezim) {
      case 'nove': v = zamichej(kand.filter(q => !stav[q.c]), r); break;
      case 'chybne':
        v = zamichej(kand.filter(q => stav[q.c] && stav[q.c][2] > 0 && stav[q.c][0] < UMIM_OD), r)
          .sort((a, b) => stav[b.c][2] - stav[a.c][2]);
        break;
      case 'nahodne': v = zamichej(kand, r); break;
      case 'poradi': v = kand.slice().sort((a, b) => a.c - b.c); break;
      default: {
        // chytré opakování: až polovina sezení chyby, až třetina otázky „na řadě“, zbytek nové
        const chyby = [], naRade = [], nove = [], pozdeji = [];
        zamichej(kand, r).forEach(q => {
          const s = stav[q.c];
          if (!s) nove.push(q);
          else if (s[0] === 0) chyby.push(q);
          else if (splatna(s, ts)) naRade.push(q);
          else pozdeji.push(q);
        });
        naRade.sort((a, b) => stav[a.c][0] - stav[b.c][0]);
        const kdy = q => stav[q.c][3] + INTERVAL_H[stav[q.c][0]] * 3600e3;
        pozdeji.sort((a, b) => kdy(a) - kdy(b));
        const nCh = Math.min(chyby.length, Math.ceil(pocet * 0.5));
        const nNr = Math.min(naRade.length, Math.ceil(pocet * 0.3));
        const poradi = chyby.slice(0, nCh).concat(naRade.slice(0, nNr), nove, chyby.slice(nCh), naRade.slice(nNr), pozdeji);
        return zamichej(poradi.slice(0, pocet), r).map(q => q.c);
      }
    }
    return v.slice(0, pocet).map(q => q.c);
  }

  // ---------- test ----------
  function vytvorTest(otazky, r) {
    r = r || Math.random;
    const ids = [];
    SKUPINY.forEach(sk => {
      zamichej(otazky.filter(q => sk.oddily.includes(q.o)), r).slice(0, sk.pocet).sort((a, b) => a.c - b.c)
        .forEach(q => ids.push(q.c));
    });
    return ids;
  }
  // Druhy testů: pocty = počet otázek po skupinách (právo, nauka, zdravověda), cas v minutách.
  const TYPY_TESTU = {
    ostra: { nazev: 'Ostrá zkouška', pocty: [17, 10, 3], minut: 40 },
    kratky: { nazev: 'Krátký test', pocty: [6, 3, 1], minut: 14 },
    slabiny: { nazev: 'Test z mých slabin', pocty: [17, 10, 3], minut: 40 },
    sada: { nazev: 'Číslovaný test', pocty: [17, 10, 3], minut: 40 },
  };
  // Krátký a „slabinový“ test. U slabin mají přednost chybné, pak nové a rozučené, zvládnuté jen na doplnění.
  function vytvorTestTypu(otazky, typ, stav, r) {
    r = r || Math.random;
    const vaha = { chybna: 0, ucim: 1, nova: 1, umim: 2 };
    const ids = [];
    SKUPINY.forEach((sk, i) => {
      let v = zamichej(otazky.filter(q => sk.oddily.includes(q.o)), r);
      if (typ === 'slabiny') v = v.sort((a, b) => vaha[druh(stav[a.c])] - vaha[druh(stav[b.c])]);
      v.slice(0, TYPY_TESTU[typ].pocty[i]).sort((a, b) => a.c - b.c).forEach(q => ids.push(q.c));
    });
    return ids;
  }
  // Číslované testy: pevné rozdělení celého souboru do testů se složením skutečné zkoušky.
  // Kdo projde všechny, viděl každou otázku aspoň jednou. Stejná data → vždy stejné testy.
  function sadyTestu(otazky) {
    const r = rng(2026);
    const po = SKUPINY.map(sk => zamichej(otazky.filter(q => sk.oddily.includes(q.o)), r).map(q => q.c));
    const n = Math.max(...po.map((v, i) => Math.ceil(v.length / SKUPINY[i].pocet)));
    return Array.from({ length: n }, (_, t) => [].concat(...po.map((v, i) =>
      Array.from({ length: SKUPINY[i].pocet }, (_x, j) => v[(t * SKUPINY[i].pocet + j) % v.length]).sort((a, b) => a - b))));
  }
  // hranice úspěchu přepočtená na délku testu (30 → 26 / 28)
  function hraniceTestu(druhZO, pocet) {
    return Math.ceil((ZKOUSKA.hranice[druhZO] || ZKOUSKA.hranice.obecne) * pocet / ZKOUSKA.otazek);
  }
  // odpovedi: { c: index původní odpovědi | null }
  function vyhodnotTest(mapa, ids, odpovedi, druhZO) {
    const hranice = hraniceTestu(druhZO, ids.length);
    const po = SKUPINY.map(s => ({ nazev: s.nazev, spravne: 0, celkem: 0 }));
    let spravne = 0;
    const chyby = [], nezodpovezene = [];
    ids.forEach(c => {
      const q = mapa[c];
      const p = po[skupina(q.o)];
      p.celkem++;
      const odp = odpovedi[c];
      if (odp == null) { nezodpovezene.push(c); chyby.push(c); return; }
      if (odp === q.s) { spravne++; p.spravne++; } else chyby.push(c);
    });
    return { spravne, celkem: ids.length, hranice, uspech: spravne >= hranice,
      uspechObecne: spravne >= hraniceTestu('obecne', ids.length), uspechRozsirene: spravne >= hraniceTestu('rozsirene', ids.length),
      poSkupinach: po, chyby, nezodpovezene };
  }

  // ---------- připravenost ----------
  function pSpravne(s) {
    if (!s) return 0.4;
    return [0.45, 0.72, 0.86, 0.92, 0.96, 0.98][s[0]];
  }
  function pripravenost(otazky, stav, r, behu) {
    r = r || rng(12345);
    behu = behu || 2000;
    const po = SKUPINY.map(sk => otazky.filter(q => sk.oddily.includes(q.o)).map(q => pSpravne(stav[q.c])));
    let ocekavane = 0;
    po.forEach((ps, i) => { ocekavane += ps.reduce((a, b) => a + b, 0) / (ps.length || 1) * SKUPINY[i].pocet; });
    let obecne = 0, rozsirene = 0;
    for (let k = 0; k < behu; k++) {
      let ok = 0;
      po.forEach((ps, i) => {
        for (let j = 0; j < SKUPINY[i].pocet; j++) if (r() < ps[Math.floor(r() * ps.length)]) ok++;
      });
      if (ok >= ZKOUSKA.hranice.obecne) obecne++;
      if (ok >= ZKOUSKA.hranice.rozsirene) rozsirene++;
    }
    return { spravne: ocekavane, sanceObecne: obecne / behu, sanceRozsirene: rozsirene / behu };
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
    const zbyva = otazky.reduce((a, q) => a + Math.max(0, UMIM_OD - (stav[q.c] ? stav[q.c][0] : 0)), 0);
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datum || '');
    if (!m) return { dni: null, zbyva, denne: 30 };
    const cil = new Date(+m[1], +m[2] - 1, +m[3], 12).getTime();
    const dni = Math.round((cil - posunDen(ts, 0)) / 864e5);
    return { dni, zbyva, denne: dni > 0 ? Math.max(10, Math.ceil(zbyva / dni)) : 30 };
  }

  function souhrn(otazky, stav, klic) {
    const nula = () => ({ nova: 0, chybna: 0, ucim: 0, umim: 0, celkem: 0 });
    const celkem = nula();
    const po = {};
    otazky.forEach(q => {
      const d = druh(stav[q.c]);
      celkem[d]++; celkem.celkem++;
      if (klic) { const k = klic(q); (po[k] || (po[k] = nula()))[d]++; po[k].celkem++; }
    });
    return { celkem, po };
  }

  // ---------- hledání ----------
  function normalizuj(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }
  function hledej(otazky, dotaz) {
    const d = String(dotaz || '').trim();
    if (!d) return otazky.slice();
    if (/^\d{1,3}$/.test(d)) return otazky.filter(q => q.c === +d);
    const slova = normalizuj(d).split(/\s+/).filter(Boolean);
    return otazky.filter(q => {
      const t = q._n || (q._n = normalizuj([q.t].concat(q.a).join(' ')));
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
  // Zápory v zadání, na kterých se v testu často chybuje („Mezi … nepatří:“, „Není pravda, že“).
  // bez „lookbehind“: Safari ho umí až od 16.4 a na starším by spadl celý soubor – hranici před slovem proto chytá první skupina
  const ZAPOR = /(^|[^\p{L}])(není pravd\p{L}*|nepravdiv\p{L}*|není|nepatří|nesmí|nesplňuje|nezaniká|nejsou|nelze|nepovažuje|neplatí|nemůže|nemohou|nevymezuje|nepřipouští|neukazuje|nezpřístupňuje|neodpovídá|neopravňuje|netýká|netýkají|nenahrazuje|neodlišuje|nestanoví|neuvádí|nepatřící)(?![\p{L}])/giu;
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

  const API = { ODDILY, KAPITOLY, SKUPINY, ZKOUSKA, DRUHY_ZO, INTERVAL_H, UMIM_OD, rng, zamichej, kapitola, skupina,
    zaznamenej, druh, splatna, vyberProcvic, vytvorTest, TYPY_TESTU, vytvorTestTypu, sadyTestu, hraniceTestu, vyhodnotTest,
    den, zapisDen, serieDni, plan, pSpravne, pripravenost, souhrn,
    normalizuj, hledej, rozdily, rozdilyUzitecne, zapory };
  g.ZBROJAK = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
