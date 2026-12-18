/* ============================================================
   hledani.js – společné hledání v katalogu (rozcestník, paleta Ctrl+K,
   úvodní stránka) a „podobné stránky“.

   Hledá se po slovech v libovolném pořadí (všechna musí sedět) v názvu,
   tazích, popisu, sekci a skupině. Bez diakritiky, s ořezem českých
   koncovek (krabičku → krabičk…), s tolerancí jednoho překlepu a se
   synonymy. Výsledky se řadí podle síly shody: název > tag > popis >
   sekce > skupina.

   Použití:
     const ix = Hledani.index(polozky, p => ({ nazev, tagy, popis, sekce, skupina }));
     Hledani.hledej(ix, 'krabicka pant', { bonus: p => … })  → [{ p, skore }]
     Hledani.podobne(ix, p, 8)                               → [{ p, skore }]
     Hledani.typy(p, { sekce, skupina })                     → ['3d', 'tisk'] (typ výstupu, viz TYPY)
   Jádro je bez DOM (testuje se v node: _test/hledani_test.js).
   ============================================================ */
(function (globalni) {
  'use strict';

  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const slova = s => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

  // slova, která v dotazu nic neříkají (zahodí se, pokud zbude něco jiného)
  const VYPLN = new Set(['a', 'i', 'na', 'do', 'pro', 's', 'se', 'v', 've', 'z', 'ze', 'k', 'ke', 'o', 'u',
    'od', 'po', 'za', 'pod', 'nad', 'pri', 'jak', 'co', 'nebo', 'the', 'of', 'for', 'and', 'to', 'in', 'an']);

  // české koncovky (po odstranění diakritiky), delší dřív
  const KONCOVKY = ['ovani', 'ovat', 'ich', 'ach', 'ech', 'ych', 'ami', 'emi', 'ymi', 'imi', 'ove', 'ova',
    'ovy', 'ovi', 'em', 'ou', 'um', 'am', 'ym', 'ho', 'mu', 'a', 'e', 'i', 'o', 'u', 'y'];
  function kmen(w) {
    if (w.length < 5 || /\d/.test(w)) return w;
    for (const k of KONCOVKY) if (w.endsWith(k) && w.length - k.length >= 4) return w.slice(0, -k.length);
    return w;
  }

  /* Synonyma: skupiny slov, které se při hledání zastupují (slabší shodou).
     Píše se s diakritikou, porovnává se bez ní a přes kmen. */
  const SYNONYMA = [
    ['krabice', 'krabička', 'box', 'pouzdro', 'obal', 'kontejner', 'schránka'],
    ['tisk', 'tisknout', 'vytisknout', 'tiskopis', 'print', 'pdf'],
    ['stl', '3d', 'model', 'tiskárna'],
    ['kalkulačka', 'kalkulátor', 'výpočet', 'spočítat', 'kalkulace', 'počítání', 'calculator'],
    ['převod', 'převodník', 'konverze', 'konvertor', 'převést', 'přepočet', 'converter'],
    ['hra', 'hry', 'game', 'hrát', 'zábava'],
    ['hlavolam', 'hádanka', 'puzzle', 'rébus', 'luštění'],
    ['mapa', 'mapy', 'map', 'navigace'],
    ['hudba', 'music', 'zvuk', 'audio', 'píseň', 'melodie'],
    ['obrázek', 'foto', 'fotka', 'fotografie', 'image', 'obraz', 'snímek'],
    ['video', 'film', 'klip'],
    ['recept', 'vaření', 'jídlo', 'kuchyně', 'pečení'],
    ['peníze', 'finance', 'rozpočet', 'účet', 'platba', 'mzda'],
    ['generátor', 'šablona', 'předloha', 'vzor', 'template'],
    ['čas', 'hodiny', 'časovač', 'stopky', 'odpočet', 'timer'],
    ['počasí', 'předpověď', 'weather'],
    ['písmo', 'font', 'typografie'],
    ['kalendář', 'plánovač', 'rozvrh', 'diář', 'termín'],
    ['poznámky', 'zápisník', 'deník', 'notes'],
    ['auto', 'vozidlo', 'automobil', 'car'],
    ['zahrada', 'rostliny', 'květiny', 'záhon'],
    ['zdraví', 'lékař', 'nemoc', 'léky'],
    ['kniha', 'knihy', 'čtení', 'čtečka', 'ebook', 'epub'],
    ['šifra', 'kryptografie', 'kódování', 'šifrování', 'cipher'],
    ['vesmír', 'hvězdy', 'astronomie', 'planety', 'obloha'],
    ['elektro', 'elektronika', 'obvod', 'elektřina'],
    ['dřevo', 'truhlařina', 'tesařina'],
    ['dům', 'byt', 'stavba', 'půdorys', 'bydlení'],
    ['ai', 'umělá', 'chatgpt', 'llm', 'prompt'],
  ];
  const SYN = new Map();   // kmen slova → [kmeny ostatních slov skupiny]
  SYNONYMA.forEach(sk => {
    const km = [...new Set(sk.map(w => kmen(norm(w))))];
    km.forEach(k => SYN.set(k, [...new Set([...(SYN.get(k) || []), ...km.filter(x => x !== k)])]));
  });

  // váhy polí; pole, která index nemá, se přeskočí
  const POLE = [['nazev', 10], ['tagy', 6], ['popis', 4], ['sekce', 3], ['skupina', 2]];

  /* ---------- index ---------- */
  function index(polozky, pole) {
    const zaznamy = polozky.map(p => {
      const f = pole(p);
      const z = { p, nazev: norm(f.nazev), pole: {} };
      POLE.forEach(([jm]) => {
        const hodnota = Array.isArray(f[jm]) ? f[jm].join(' ') : f[jm];
        z.pole[jm] = [...new Set(slova(hodnota))];
      });
      return z;
    });
    // tokeny celého katalogu → kde se vyskytují (jednou na pole a položku)
    const tokeny = new Map();
    zaznamy.forEach((z, i) => POLE.forEach(([jm, vaha]) => z.pole[jm].forEach(t => {
      let s = tokeny.get(t);
      if (!s) tokeny.set(t, s = []);
      s.push(i, vaha);
    })));
    return { zaznamy, tokeny, podlePolozky: new Map(zaznamy.map((z, i) => [z.p, i])), idf: null };
  }

  /* ---------- shoda jednoho slova dotazu s tokenem (0 = nic, 1 = přesně) ---------- */
  // Damerau-Levenshtein s ořezem: vrací vzdálenost, nebo max+1, je-li větší než max
  function vzdalenost(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let pred2 = null, pred = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const rad = [i];
      let minRad = i;
      for (let j = 1; j <= b.length; j++) {
        const c = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(pred[j] + 1, rad[j - 1] + 1, pred[j - 1] + c);
        if (pred2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pred2[j - 2] + 1);
        rad.push(v);
        if (v < minRad) minRad = v;
      }
      if (minRad > max) return max + 1;
      pred2 = pred;
      pred = rad;
    }
    return pred[b.length];
  }

  function shoda(q, t) {
    if (t === q) return 1;
    if (t.startsWith(q)) return q.length === 1 ? 0.5 : 0.8;
    const kq = kmen(q);
    if (kq.length >= 4 && (kmen(t) === kq || t.startsWith(kq))) return 0.7;
    if (q.length >= 3 && t.includes(q)) return 0.4;
    // překlep: celé slovo, nebo začátek tokenu stejné délky (rozepsané slovo)
    if (q.length >= 4 && !/\d/.test(q)) {
      const max = q.length >= 8 ? 2 : 1;
      if (vzdalenost(q, t, max) <= max) return 0.45;
      if (t.length > q.length && vzdalenost(q, t.slice(0, q.length), max) <= max) return 0.35;
    }
    return 0;
  }

  // nejlepší skóre slova dotazu pro každou položku (Float32Array podle pořadí záznamů)
  function skoreSlova(ix, q) {
    const vysl = new Float32Array(ix.zaznamy.length);
    const alt = SYN.get(kmen(q)) || [];
    ix.tokeny.forEach((vyskyt, t) => {
      let m = shoda(q, t);
      for (const a of alt) {
        if (m >= 0.85) break;
        const s = (t === a || (a.length >= 3 && t.startsWith(a)) || (kmen(t) === a)) ? 0.6 : 0;
        if (s > m) m = s;
      }
      if (!m) return;
      for (let i = 0; i < vyskyt.length; i += 2) {
        const v = m * vyskyt[i + 1];
        if (v > vysl[vyskyt[i]]) vysl[vyskyt[i]] = v;
      }
    });
    return vysl;
  }

  /* ---------- hledání ---------- */
  function rozdelDotaz(dotaz) {
    const vse = slova(dotaz);
    const vyznamna = vse.filter(w => !VYPLN.has(w));
    return vyznamna.length ? vyznamna : vse;
  }

  // vrací [{ p, skore }] seřazené od nejlepší shody; prázdný dotaz = []
  function hledej(ix, dotaz, moznosti = {}) {
    const q = rozdelDotaz(dotaz);
    if (!q.length) return [];
    const celek = norm(dotaz).trim();
    let soucet = null;
    for (const w of q) {
      const s = skoreSlova(ix, w);
      if (!soucet) soucet = s;
      else for (let i = 0; i < s.length; i++) soucet[i] = s[i] && soucet[i] ? soucet[i] + s[i] : 0;
    }
    const vysl = [];
    ix.zaznamy.forEach((z, i) => {
      if (!soucet[i]) return;
      let skore = soucet[i];
      // celý dotaz souvisle v názvu (a na jeho začátku) = nejlepší
      const nazev = z.nazev.replace(/^[^\p{L}\p{N}]+/u, '');
      if (celek.length >= 2 && nazev.includes(celek)) skore += nazev.startsWith(celek) ? 6 : 4;
      if (moznosti.bonus) skore += moznosti.bonus(z.p) || 0;
      vysl.push({ p: z.p, skore });
    });
    vysl.sort((a, b) => b.skore - a.skore || a.p.nazev.localeCompare(b.p.nazev, 'cs'));
    return vysl;
  }

  /* ---------- podobné stránky ----------
     Kosinová podobnost kmenů slov (tagy, název, popis) vážených vzácností
     v katalogu + bonus za stejnou sekci a skupinu. Slabé shody se nevracejí
     (PRAH_PODOBNOSTI) – seznam tak může být kratší než `kolik`. */
  const PODOBNOST_POLE = [['tagy', 1], ['nazev', 1.2], ['popis', 0.6]];
  function pripravPodobnost(ix) {
    if (ix.idf) return;
    const df = new Map();
    ix.zaznamy.forEach(z => {
      const km = new Map();
      PODOBNOST_POLE.forEach(([jm, v]) => z.pole[jm].forEach(t => {
        if (VYPLN.has(t) || t.length < 2) return;
        const k = kmen(t);
        if ((km.get(k) || 0) < v) km.set(k, v);
      }));
      z.kmeny = km;
      km.forEach((_, k) => df.set(k, (df.get(k) || 0) + 1));
    });
    const n = ix.zaznamy.length;
    ix.idf = new Map([...df].map(([k, d]) => [k, d > n * 0.15 ? 0 : Math.log(n / d)]));
    // délka vektoru stránky – stránka s desítkami slov se jinak „podobá“ všemu
    ix.zaznamy.forEach(z => {
      let s = 0;
      z.kmeny.forEach((v, k) => { const w = ix.idf.get(k) * v; s += w * w; });
      z.norma = Math.sqrt(s) || 1;
    });
  }

  // Pod tímhle skóre (kosinová podobnost 0–1 + bonus za sekci) už bývá shoda náhodná:
  // změřeno nad katalogem 12/2026 – medián 6. nejpodobnější stránky je 0,125, čtvrtina jich nedosáhne 0,10.
  const PRAH_PODOBNOSTI = 0.1;
  function podobne(ix, p, kolik = 8, moznosti = {}) {
    const i0 = ix.podlePolozky.get(p);
    if (i0 === undefined) return [];
    pripravPodobnost(ix);
    const z0 = ix.zaznamy[i0];
    const sekce0 = z0.pole.sekce.join(' '), skupina0 = z0.pole.skupina.join(' ');
    const vysl = [];
    const kmeny0 = [...z0.kmeny];
    ix.zaznamy.forEach((z, i) => {
      if (i === i0 || (moznosti.vynech && moznosti.vynech(z.p))) return;
      let s = 0, shod = 0;
      for (const [k0, v0] of kmeny0) {
        const idf0 = ix.idf.get(k0);
        if (!idf0) continue;
        const v = z.kmeny.get(k0);
        if (v) { s += idf0 * idf0 * v0 * v; shod++; continue; }
        // kmen je začátkem druhého (navrhn… × navrhnet…, cep × cepov jen od 4 písmen)
        let nej = 0;
        if (k0.length >= 4) z.kmeny.forEach((v2, k) => {
          if (k.length >= 4 && (k.startsWith(k0) || k0.startsWith(k))) {
            const w = 0.8 * idf0 * (ix.idf.get(k) || 0) * v0 * v2;
            if (w > nej) nej = w;
          }
        });
        s += nej;
        if (nej) shod++;
      }
      if (!s) return;
      s /= z0.norma * z.norma;   // kosinová podobnost 0–1
      const tazSekce = z.pole.sekce.join(' ') === sekce0;
      const tazSkupina = z.pole.skupina.join(' ') === skupina0;
      // jediné společné slovo mimo vlastní kategorii bývá náhoda (čtečka QR kódů × čtečka knih)
      if (shod < 2 && !tazSekce && !tazSkupina) return;
      if (tazSekce) s += 0.06;
      else if (tazSkupina) s += 0.02;
      vysl.push({ p: z.p, skore: s, shod });
    });
    vysl.sort((a, b) => b.skore - a.skore);
    // slabé shody na konci seznamu jsou vata – raději tři dobré než šest s náhodnými
    const prah = moznosti.prah === undefined ? PRAH_PODOBNOSTI : moznosti.prah;
    const nej = vysl.length ? vysl[0].skore : 0;
    return vysl.filter(v => v.skore >= prah).slice(0, kolik);
  }

  /* ---------- typ výstupu ----------
     Průřezové třídění napříč kategoriemi: „co mi stránka dá“ (model k tisku,
     PDF, kalkulačku, hru…). Typ se odvozuje z toho, co už v katalogu je
     (tagy, název, popis, sekce, skupina), takže nová stránka se zařadí sama.
     Když pravidla nesedí, rozhoduje pole `typ` v apps.js – jedno id nebo pole
     id (prázdné pole = žádný typ). Stránka může mít víc typů i žádný.
     Porovnává se bez diakritiky; tag musí sedět celý („3d tisk“ není „tisk“). */
  const TYPY = [
    { id: '3d', label: '🧊 3D model (STL)',
      tagy: ['stl', '3mf', '3d tisk', 'step', 'obj'] },
    { id: 'tisk', label: '🖨️ K tisku (PDF)', skupiny: ['formulare'],
      tagy: ['pdf', 'pdf 1:1', 'tisk', 'tiskopis', 'sablona', 'sablony', 'k tisku', 'formular', 'a4', 'vytisknout', 'omalovanky', 'stitky'] },
    { id: 'rez', label: '✂️ Vektory (SVG, DXF)',
      tagy: ['dxf', 'svg', 'laser', 'plotr', 'cnc', 'rezny plan'] },
    { id: 'kalk', label: '🧮 Kalkulačky a převody',
      tagy: ['kalkulacka', 'kalkulace', 'vypocet', 'vypocty', 'prevod', 'prevodnik'],
      nazev: /kalkula|vypocet|prevodnik|prepocet/, sekce: /kalkulack|vypocty/,
      popis: /^(spocita|scita|prepocita|vypocita|dopocita|kolik )|kalkula|prepocet|vypocet/ },
    { id: 'denik', label: '📓 Deníky a evidence', mimo: ['hry'],
      tagy: ['denik', 'evidence', 'zaznamy', 'tracker'],
      nazev: /denik|evidence|tracker|kniha (jizd|urazu)/, popis: /^(eviduje|zaznamenava|sleduje|zapisuje)|evidence/ },
    { id: 'mapa', label: '🗺️ Mapy', mimo: ['hry'],
      tagy: ['mapa', 'mapy', 'leaflet', 'gpx'], sekce: /mapy/ },
    { id: 'vyuka', label: '🎓 Výuka a testy',
      tagy: ['prednaska', 'vyuka', 'kviz', 'skoleni', 'testy'], nazev: /prednaska|kviz|vyuka|trenink/ },
    { id: 'hra', label: '🎮 Hry', skupiny: ['hry'], tagy: ['hra'] },
  ];
  // p = položka katalogu, kde = { sekce: název sekce, skupina: id skupiny }
  function typy(p, kde = {}) {
    if (p.typ !== undefined) return [].concat(p.typ).filter(id => TYPY.some(T => T.id === id));
    const tagy = new Set((p.tagy || []).map(norm));
    const nazev = norm(p.nazev), popis = norm(p.popis), sekce = norm(kde.sekce), skupina = kde.skupina;
    return TYPY.filter(T => !(T.mimo && T.mimo.includes(skupina)) && (
      T.tagy.some(x => tagy.has(x)) || (T.skupiny && T.skupiny.includes(skupina)) ||
      (T.nazev && T.nazev.test(nazev)) || (T.sekce && T.sekce.test(sekce)) || (T.popis && T.popis.test(popis))
    )).map(T => T.id);
  }

  const Hledani = { norm, slova, kmen, shoda, vzdalenost, index, hledej, podobne, rozdelDotaz, TYPY, typy };
  globalni.Hledani = Hledani;
  if (typeof module !== 'undefined' && module.exports) module.exports = Hledani;
})(typeof window !== 'undefined' ? window : globalThis);
