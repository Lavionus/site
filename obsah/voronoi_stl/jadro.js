/* ============================================================
   voronoi_stl/jadro.js – parametry, předvolby a kontroly stránky Voronoi (bez DOM, běží i v node).
   Geometrie je v pole.js; vstupVypoctu(p) převádí nastavení stránky na zadání pro VOROP.postav.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt;

  const TVARY = { vaza: 'Váza', stinidlo: 'Stínidlo', valec: 'Válec', koule: 'Koule', vejce: 'Vejce', krychle: 'Kvádr', prstenec: 'Prstenec' };
  const REZIMY = { skorepina: 'Skořepina', sit: 'Mřížka', relief: 'Reliéf' };
  const MATERIALY = { PLA: { nazev: 'PLA', hustota: 1.24 }, PETG: { nazev: 'PETG', hustota: 1.27 }, ASA: { nazev: 'ASA / ABS', hustota: 1.07 }, TPU: { nazev: 'TPU', hustota: 1.21 }, PRYSKYRICE: { nazev: 'pryskyřice', hustota: 1.15 } };

  const VYCHOZI = {
    nazev: '', zdroj: 'vaza', rezim: 'skorepina',
    tvar: { sirka: 80, vyska: 120 },
    vstup: { nahoru: 'z', jednotky: 1, vyska: 0 },
    bunka: 18, rovnomernost: 80, prechod: 0, protazeni: 1.2, seed: 1,
    sirka: 2.6, tloustka: 2.4, zaobleni: 50, profil: 'zaoblene', membrana: 0, hloubka: 1.2, obraceny: false,
    dole: 'plne', nahore: 'otevrene', pasDole: 3, pasNahore: 3, rezDole: 0, rezNahore: 0,
    tisk: { material: 'PLA', tryska: 0.4, podlozkaX: 220, podlozkaY: 220, podlozkaZ: 250, uhel: 45, jemne: false },
  };
  const VYCTY = {
    zdroj: ['soubor', ...Object.keys(TVARY)], rezim: Object.keys(REZIMY), 'vstup.nahoru': ['z', '-z', 'y', '-y', 'x', '-x'], 'vstup.jednotky': [1, 10, 25.4, 1000],
    profil: ['oble', 'zaoblene', 'hranate'], dole: ['plne', 'otevrene', 'vzor'], nahore: ['plne', 'otevrene', 'vzor'], 'tisk.material': Object.keys(MATERIALY),
  };
  const MEZE = {
    'tvar.sirka': [10, 400], 'tvar.vyska': [5, 400], 'vstup.vyska': [0, 1000],
    bunka: [2, 200], rovnomernost: [0, 100], prechod: [-100, 100], protazeni: [0.4, 3], seed: [0, 999999, true],
    sirka: [0.4, 40], tloustka: [0.4, 30], zaobleni: [0, 100], membrana: [0, 5], hloubka: [0.2, 20],
    pasDole: [0, 200], pasNahore: [0, 200], rezDole: [0, 500], rezNahore: [0, 500],
    'tisk.tryska': [0.05, 1.5], 'tisk.podlozkaX': [50, 1000], 'tisk.podlozkaY': [50, 1000], 'tisk.podlozkaZ': [50, 1000], 'tisk.uhel': [20, 80],
  };
  const normalizuj = v => G.normalizuj(v, { VYCHOZI, VYCTY, MEZE });

  // předvolby mění vzor a konce – model, rozměry a nastavení tisku zůstávají
  const sk = { rezim: 'skorepina', membrana: 0, protazeni: 1.2, prechod: 0, dole: 'plne', nahore: 'otevrene' };
  const PREDVOLBY = [
    { nazev: 'Klasické voronoi', popis: 'skořepina s kulatými okny', z: { ...sk, zaobleni: 50, rovnomernost: 80, profil: 'zaoblene' } },
    { nazev: 'Organická síť', popis: 'nepravidelná, oblá žebra', z: { ...sk, zaobleni: 80, rovnomernost: 25, profil: 'oble', protazeni: 1.4 } },
    { nazev: 'Geometrická síť', popis: 'rovná žebra, ostré rohy oken', z: { ...sk, zaobleni: 0, rovnomernost: 100, profil: 'hranate', protazeni: 1 } },
    { nazev: 'Vytahovaná okna', popis: 'méně převisů, tisk bez podpor', z: { ...sk, zaobleni: 50, rovnomernost: 80, protazeni: 2 } },
    { nazev: 'Dole hustší', popis: 'okna se směrem nahoru zvětšují', z: { ...sk, zaobleni: 50, rovnomernost: 80, prechod: 80 } },
    { nazev: 'Svítidlo s blánou', popis: 'okna zakrytá tenkou stěnou', z: { ...sk, zaobleni: 50, rovnomernost: 80, membrana: 0.8 } },
    { nazev: 'Prostorová mřížka', popis: 'tyčky i uvnitř modelu', z: { rezim: 'sit', zaobleni: 50, rovnomernost: 90, protazeni: 1.2, prechod: 0, dole: 'otevrene', nahore: 'otevrene' } },
    { nazev: 'Reliéf na povrchu', popis: 'plný model s vystouplými žebry', z: { rezim: 'relief', obraceny: false, zaobleni: 50, rovnomernost: 80, protazeni: 1, prechod: 0, dole: 'plne', nahore: 'plne' } },
    { nazev: 'Vyryté spáry', popis: 'plný model jako kamenná dlažba', z: { rezim: 'relief', obraceny: true, zaobleni: 20, rovnomernost: 60, protazeni: 1, prechod: 0, dole: 'plne', nahore: 'plne' } },
  ];

  /** Zadání pro VOROP.postav. */
  function vstupVypoctu(p) {
    const q = {};
    for (const k of ['rezim', 'bunka', 'protazeni', 'seed', 'sirka', 'tloustka', 'profil', 'membrana', 'hloubka', 'obraceny', 'dole', 'nahore', 'pasDole', 'pasNahore', 'rezDole', 'rezNahore']) q[k] = p[k];
    q.rovnomernost = p.rovnomernost / 100; q.zaobleni = p.zaobleni / 100; q.prechod = p.prechod / 100; q.jemne = p.tisk.jemne;
    return q;
  }
  /** Co určuje vstupní model (jiný klíč = nová příprava a mřížka vzdáleností). */
  const klicModelu = (p, idSouboru) => (p.zdroj === 'soubor' ? `s:${idSouboru}:${p.vstup.nahoru}:${p.vstup.jednotky}:${p.vstup.vyska}` : `t:${p.zdroj}:${p.tvar.sirka}:${p.tvar.vyska}`);
  /** Vhodná velikost buňky a žeber k nově načtenému modelu (asi 150 buněk na povrch). */
  function navrhSite(plocha) {
    const b = Math.min(60, Math.max(3, Math.sqrt(plocha / 150))), z = x => Math.round(x * 10) / 10;
    return { bunka: z(b), sirka: z(Math.max(1.2, b * 0.15)), tloustka: z(Math.max(1.2, b * 0.14)) };
  }

  /** Kontroly: p = nastavení, r = výsledek VOROP.postav (nebo null), rozmery = [x, y, z] vstupního modelu. */
  function kontroly(p, r, rozmery) {
    const H = [], pr = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole || [], oprava });
    const t = p.tisk, relief = p.rezim === 'relief', okno = p.bunka - p.sirka;
    if (p.sirka < 2 * t.tryska) pr('varovani', `Žebro ${fmt(p.sirka, 2)} mm je užší než dvě stopy trysky (${fmt(2 * t.tryska, 2)} mm) – vytiskne se křehké.`, ['sirka'], { text: `nastavit ${fmt(3 * t.tryska, 1)} mm`, pole: 'sirka', hodnota: Math.round(30 * t.tryska) / 10 });
    if (p.rezim === 'skorepina' && p.tloustka < 2 * t.tryska) pr('varovani', `Tloušťka skořepiny ${fmt(p.tloustka, 2)} mm je menší než dvě stopy trysky.`, ['tloustka'], { text: `nastavit ${fmt(3 * t.tryska, 1)} mm`, pole: 'tloustka', hodnota: Math.round(30 * t.tryska) / 10 });
    if (p.membrana > 0 && p.rezim === 'skorepina') {
      if (p.membrana < t.tryska) pr('varovani', `Blána ${fmt(p.membrana, 2)} mm je tenčí než jedna stopa trysky – slicer ji vynechá.`, ['membrana'], { text: `nastavit ${fmt(2 * t.tryska, 1)} mm`, pole: 'membrana', hodnota: 2 * t.tryska });
      if (p.membrana >= p.tloustka) pr('varovani', 'Blána je stejně silná jako žebra – vzor nebude vidět.', ['membrana']);
    }
    if (okno < p.sirka * 0.6) pr('varovani', `Žebra ${fmt(p.sirka, 1)} mm skoro zaplní buňky ${fmt(p.bunka, 1)} mm – okna zmizí nebo budou malá.`, ['bunka'], { text: `buňka ${fmt(p.sirka * 5, 0)} mm`, pole: 'bunka', hodnota: Math.round(p.sirka * 5) });
    if (!relief && okno > 35 && p.membrana === 0) pr('varovani', `Okna kolem ${fmt(okno, 0)} mm mají nahoře dlouhý převis – bez podpor se může prohnout.`, ['bunka']);
    if (p.tisk.jemne) pr('info', 'Jemná síť počítá déle a dává větší soubor; na ladění vzoru stačí běžná.', ['tisk.jemne']);
    const mx = rozmery ? Math.max(...rozmery) : Infinity;
    if (p.zdroj === 'soubor' && p.vstup.vyska === 0 && mx < 6) pr('varovani', `Model měří jen ${fmt(mx, 2)} mm – nejspíš je v palcích nebo metrech.`, ['vstup.jednotky'], { text: 'převést z palců', pole: 'vstup.jednotky', hodnota: 25.4 });
    if (!r) return H;
    const v = G.obal(r.poz), V = [v[3] - v[0], v[4] - v[1], v[5] - v[2]];
    const vejde = (V[0] <= t.podlozkaX && V[1] <= t.podlozkaY || V[1] <= t.podlozkaX && V[0] <= t.podlozkaY) && V[2] <= t.podlozkaZ;
    if (!vejde) pr('varovani', `Výsledek ${fmt(V[0], 0)} × ${fmt(V[1], 0)} × ${fmt(V[2], 0)} mm se nevejde do tiskárny (${fmt(t.podlozkaX, 0)} × ${fmt(t.podlozkaY, 0)} × ${fmt(t.podlozkaZ, 0)} mm).`, [p.zdroj === 'soubor' ? 'vstup.vyska' : 'tvar.vyska']);
    if (r.hrube) pr('varovani', `Model je na tak tenká žebra velký: krok sítě ${fmt(r.krok, 2)} mm, žebra budou hrubá nebo přerušovaná.`, ['sirka'], t.jemne ? undefined : { text: 'zapnout jemnou síť', pole: 'tisk.jemne', hodnota: true });
    if (r.rezOmezen) pr('varovani', 'Odříznutí by z modelu skoro nic nenechalo – zkrátilo se tak, aby zbyla aspoň pětina výšky.', ['rezDole']);
    if (r.kusu > 1) pr('varovani', `Výsledek se skládá z ${r.kusu} samostatných kusů – některé mohou při tisku viset ve vzduchu.`, ['bunka']);
    if (r.zahozeno) pr('info', `Zahozené drobné úlomky bez spojení se zbytkem: ${r.zahozeno}.`);
    if (r.zeslabeno) pr('info', `Stěna modelu má v průměru jen ${fmt(r.zeslabeno, 1)} mm, žebra proto nejsou silnější.`, ['tloustka']);
    if (r.list) pr('info', 'Model je jen plocha bez objemu – stěna se postavila na obě strany povrchu.', ['tloustka']);
    else if (r.otevrene) pr('info', `Vstupní model není uzavřený (otevřených hran: ${r.otevrene}). Výsledek uzavřený je, místa u děr ale zkontrolujte v náhledu.`);
    if (r.plno) pr('varovani', `Buněk je víc než ${r.bunek}, část povrchu zůstane bez vzoru – zvětšete buňku.`, ['bunka'], { text: `buňka ${fmt(p.bunka * 1.5, 0)} mm`, pole: 'bunka', hodnota: Math.round(p.bunka * 1.5) });
    return H;
  }

  /** Hmotnost, filament a čas; žebra jsou samé perimetry (plná), reliéf má uvnitř výplň 15 %. */
  function odhad(p, r) {
    const m = MATERIALY[p.tisk.material], kura = Math.min(r.objem, r.plocha * 1.2);
    const V = p.rezim === 'relief' ? kura + (r.objem - kura) * 0.15 : r.objem;
    return Object.assign(G.odhadTisku(V, m.hustota), { material: m.nazev });
  }
  const popis = p => `${p.zdroj === 'soubor' ? 'vlastní model' : TVARY[p.zdroj].toLowerCase()} · ${REZIMY[p.rezim].toLowerCase()} · buňka ${fmt(p.bunka, 1)} mm · žebro ${fmt(p.sirka, 1)} mm`;

  const API = { VYCHOZI, VYCTY, MEZE, TVARY, REZIMY, MATERIALY, PREDVOLBY, normalizuj, vstupVypoctu, klicModelu, navrhSite, kontroly, odhad, popis, fmt };
  if (uzel) module.exports = API; else window.VORO = API;
})();
