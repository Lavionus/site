/* Plánovač dovolené - čistá logika bez DOM (testy: _test/vacation_planner_jadro.js).
   Plan: { id, name, icon, startDate, endDate (ISO), days: {'day-i', 'day-move-i', 'day-mode-i'}, nights: {'night-<pole>-i'},
           home, oneWay, homeMode (výchozí místo, bez cesty zpět, čím domů), routes: {klíč etapy: [km, min]},
           rates: {'€': kurz v Kč}, fuel: {l, price},
           mergedNights: {start: pocet}, geo: {dotaz: [lat, lon, popis?] | null}, costs: [{name, amount, paid}],
           packing: [{t, done}], persons }
   costs mohou mít i due (ISO, zaplatit do) a auto: 'fuel' (palivo spočítané z trasy) */
(function (root) {
  const pad = n => String(n).padStart(2, '0');

  // Datum vzdy v mistnim case - new Date('2027-07-01') by bylo UTC a jinde ve svete posunulo den
  function parseISO(s) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function toISO(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function addDays(iso, n) {
    const d = parseISO(iso);
    d.setDate(d.getDate() + n);
    return toISO(d);
  }

  // Pocet dni z a do b (round kvuli zmene letniho casu)
  function dayDiff(a, b) {
    return Math.round((parseISO(b) - parseISO(a)) / 864e5);
  }

  // Novy rozsah dovolene - texty zustanou u svych datumu, co vypadne z rozsahu, vrati se v lost (ISO datumy)
  function remapPlan(plan, start, end) {
    const shift = dayDiff(start, plan.startDate);
    const nDays = dayDiff(start, end) + 1;
    const nNights = nDays - 1;
    const lost = new Set();
    const move = (obj, re, max) => {
      const out = {};
      Object.entries(obj || {}).forEach(([k, v]) => {
        const m = k.match(re);
        if (!m) return;
        const i = +m[2] + shift;
        if (i >= 0 && i < max) out[m[1] + i] = v;
        else if (v && !/mode-$/.test(m[1])) lost.add(addDays(plan.startDate, +m[2]));
      });
      return out;
    };
    const merged = {};
    Object.entries(plan.mergedNights || {}).forEach(([k, size]) => {
      const s = Math.max(+k + shift, 0);
      const e = Math.min(+k + shift + size, nNights);
      if (e - s > 1) merged[s] = e - s;
    });
    return {
      days: move(plan.days, /^(day-(?:move-|mode-)?)(\d+)$/, nDays),
      nights: move(plan.nights, /^(night-[a-z]+-)(\d+)$/, nNights),
      mergedNights: merged,
      lost: [...lost].sort()
    };
  }

  // Skupiny noci (slouceni) jako [{start, size}]
  function nightGroups(plan) {
    const n = dayDiff(plan.startDate, plan.endDate);
    const out = [];
    for (let i = 0; i < n; i += (plan.mergedNights || {})[i] || 1) {
      out.push({ start: i, size: Math.min((plan.mergedNights || {})[i] || 1, n - i) });
    }
    return out;
  }

  // ---- Přesouvání dnů ----
  const DAY_KEYS = ['day-', 'day-move-', 'day-mode-'];
  const NIGHT_KEYS = ['name', 'street', 'city', 'price', 'paid', 'notes', 'due', 'mode'].map(k => `night-${k}-`);

  // Nové uspořádání: order[i] = původní index obsahu, který bude na pozici i
  function reorder(obj, prefixes, order) {
    const out = { ...(obj || {}) };
    prefixes.forEach(p => order.forEach((from, i) => {
      if (from === i) return;
      const v = (obj || {})[p + from];
      if (v) out[p + i] = v;
      else delete out[p + i];
    }));
    return out;
  }

  // Noc se dá prohodit jen samostatná (ne sloučená) a jen když den nějakou noc má
  function canSwapNights(plan, a, b) {
    const single = i => nightGroups(plan).some(g => g.start === i && g.size === 1);
    return a !== b && single(a) && single(b);
  }

  // Prohodí obsah dvou dnů, volitelně i s ubytováním na noc, která ten den začíná
  function swapDays(plan, a, b, withNights) {
    const n = dayDiff(plan.startDate, plan.endDate) + 1;
    const order = Array.from({ length: n }, (_, i) => (i === a ? b : i === b ? a : i));
    return { days: reorder(plan.days, DAY_KEYS, order),
             nights: withNights && canSwapNights(plan, a, b) ? reorder(plan.nights, NIGHT_KEYS, order.slice(0, -1)) : { ...(plan.nights || {}) } };
  }

  // Přesune obsah dne na jiný den, dny mezi nimi se o jeden posunou (ubytování zůstává)
  function moveDay(plan, from, to) {
    const n = dayDiff(plan.startDate, plan.endDate) + 1;
    const order = Array.from({ length: n }, (_, i) => i);
    order.splice(to, 0, ...order.splice(from, 1));
    return { days: reorder(plan.days, DAY_KEYS, order), nights: { ...(plan.nights || {}) } };
  }

  // ---- České státní svátky ----
  const HOLIDAYS = { '1-1': 'Nový rok', '5-1': 'Svátek práce', '5-8': 'Den vítězství', '7-5': 'Cyril a Metoděj', '7-6': 'Jan Hus',
                     '9-28': 'Den české státnosti', '10-28': 'Vznik Československa', '11-17': 'Den boje za svobodu',
                     '12-24': 'Štědrý den', '12-25': '1. svátek vánoční', '12-26': '2. svátek vánoční' };

  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const x = h + l - 7 * m + 114;
    return `${y}-${pad(Math.floor(x / 31))}-${pad(x % 31 + 1)}`;
  }

  function holiday(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    if (HOLIDAYS[`${m}-${d}`]) return HOLIDAYS[`${m}-${d}`];
    const diff = m === 3 || m === 4 ? dayDiff(easter(y), iso) : NaN;
    return diff === -2 ? 'Velký pátek' : diff === 1 ? 'Velikonoční pondělí' : '';
  }

  // ---- Etapy cesty ----
  // routed = trasa z OSRM (profil); ostatní se měří vzdušnou čarou a čas se neuvádí
  const MODES = {
    auto: { icon: '🚗', name: 'autem', routed: 'car', time: true },
    pesky: { icon: '🥾', name: 'pěšky', routed: 'foot', time: true },
    kolo: { icon: '🚴', name: 'na kole', routed: 'bike', time: true },
    bus: { icon: '🚌', name: 'autobusem', routed: 'car', time: false },
    vlak: { icon: '🚆', name: 'vlakem' },
    lod: { icon: '🚢', name: 'lodí' },
    letadlo: { icon: '✈️', name: 'letadlem' }
  };
  const isMode = m => Object.prototype.hasOwnProperty.call(MODES, m);

  // stops = [{pos: [lat, lon] | null, mode, field, d, name}] v pořadí cesty. Mezi stejnými místy (do 50 m) etapa není.
  // Zastávka bez vlastního způsobu dopravy ho v tentýž den přebírá od předchozí, jinak se jede autem.
  // gap = mezi místy je zastávka, kterou mapa nenašla
  function buildLegs(stops) {
    const legs = [];
    let prev = null, gap = false;
    stops.forEach(s => {
      if (!s.pos) { gap = true; return; }
      const same = prev && prev.d === s.d && isMode(prev.mode) && MODES[prev.mode].time ? prev.mode : '';
      const mode = isMode(s.mode) ? s.mode : same || 'auto';
      if (prev && distanceKm(prev.pos, s.pos) > 0.05) {
        legs.push({ from: prev, to: s, mode, own: isMode(s.mode), field: s.field, d: s.d, gap, key: legKey(mode, prev.pos, s.pos) });
        gap = false;
      } else if (!prev) gap = false;
      prev = { ...s, mode: s.mode };
    });
    return legs;
  }

  function legKey(mode, a, b) {
    return `${mode}|${a.join()}|${b.join()}`;
  }

  // Po sobě jdoucí etapy se stejným způsobem dopravy = jeden dotaz na trasu
  function legRuns(legs) {
    const runs = [];
    legs.forEach(l => {
      const last = runs[runs.length - 1];
      if (last && last.mode === l.mode && last.legs[last.legs.length - 1].to.pos.join() === l.from.pos.join()) last.legs.push(l);
      else runs.push({ mode: l.mode, legs: [l] });
    });
    return runs;
  }

  // Součty po způsobech dopravy: {auto: {km, min, missing}}
  function legTotals(legs, routes) {
    const out = {};
    legs.forEach(l => {
      const t = out[l.mode] || (out[l.mode] = { km: 0, min: 0, missing: 0 });
      const r = (routes || {})[l.key];
      if (!r) { t.missing++; return; }
      t.km += r[0];
      t.min += r[1] || 0;
    });
    return out;
  }

  // ---- Mista na mape ----
  function distanceKm([lat1, lon1], [lat2, lon2]) {
    const rad = Math.PI / 180;
    const a = Math.sin((lat2 - lat1) * rad / 2) ** 2 +
              Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lon2 - lon1) * rad / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(a));
  }

  // Ze shod vybrat tu, ktera dava smysl: prvni (nejvyznamnejsi), pokud lezi do PLAUSIBLE_KM od sousednich
  // zastavek; jinak nejblizsi (vice obci stejneho jmena - Lhota..., nebo ulice nalezena v jinem meste).
  const PLAUSIBLE_KM = 50;

  function nearestKm(c, near) {
    return Math.min(...near.map(n => distanceKm([c.lat, c.lon], n)));
  }

  function pickCandidate(cands, near) {
    if (!cands || !cands.length) return null;
    if (!near || !near.length || nearestKm(cands[0], near) <= PLAUSIBLE_KM) return cands[0];
    return cands.reduce((best, c) => (nearestKm(c, near) < nearestKm(best, near) ? c : best), cands[0]);
  }

  const normName = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  // Kolik ruznych mist (vic nez 15 km od sebe) se jmenuje stejne jako prvni shoda - 0 = jednoznacne
  function sameNameCount(cands) {
    if (!cands || cands.length < 2 || !cands[0].name) return 0;
    const same = cands.filter(c => normName(c.name) === normName(cands[0].name));
    const distinct = [];
    same.forEach(c => { if (!distinct.some(d => distanceKm([d.lat, d.lon], [c.lat, c.lon]) < 15)) distinct.push(c); });
    return distinct.length > 1 ? distinct.length : 0;
  }

  // Umisteni zastavek: nejdriv jednoznacna mista, pak vicekrat existujici nazvy (Pavlov, Lhota...)
  // podle nejblizsich sousedu na trase. queries = dotazy v poradi trasy, cands = {dotaz: shody},
  // known = {dotaz: [lat, lon]} uz umistena. Vraci {dotaz: {c: shoda, unsure, count} | null}.
  function resolvePlaces(queries, cands, known = {}) {
    const pos = { ...known };
    const out = {};
    const nearOf = q => {
      const near = [];
      queries.forEach((x, i) => {
        if (x !== q) return;
        for (let j = i - 1; j >= 0; j--) if (queries[j] !== q && pos[queries[j]]) { near.push(pos[queries[j]]); break; }
        for (let j = i + 1; j < queries.length; j++) if (queries[j] !== q && pos[queries[j]]) { near.push(pos[queries[j]]); break; }
      });
      return near;
    };
    const set = (q, c, unsure, count) => {
      out[q] = c ? { c, unsure, count } : null;
      if (c) pos[q] = [c.lat, c.lon];
    };
    const todo = [...new Set(queries)].filter(q => q in cands);
    todo.filter(q => !sameNameCount(cands[q])).forEach(q => set(q, pickCandidate(cands[q], nearOf(q)), false, 0));
    let rest = todo.filter(q => !(q in out));
    while (rest.length) {
      // Nejdriv ta, ktera uz maji souseda
      const withNear = rest.filter(q => nearOf(q).length);
      if (!withNear.length) {
        // Zadna opora: vybrat shodu, ktera je nejblize ostatnim zastavkam (Pavlov + Mikulov + Lednice lezi u sebe)
        const others = rest.length > 1 ? rest : [];
        let best = null;
        rest.forEach(q => cands[q].forEach(c => {
          const score = others.filter(r => r !== q)
            .reduce((sum, r) => sum + Math.min(...cands[r].map(o => distanceKm([c.lat, c.lon], [o.lat, o.lon]))), 0);
          if (!best || score < best.score) best = { q, c, score };
        }));
        const alone = others.length === 0;
        set(best.q, alone ? cands[best.q][0] : best.c,
            alone || best.score / (others.length - 1) > PLAUSIBLE_KM, sameNameCount(cands[best.q]));
        rest = rest.filter(q => !(q in out));
        continue;
      }
      withNear.forEach(q => {
        const near = nearOf(q);
        const count = sameNameCount(cands[q]);
        const sorted = [...cands[q]].sort((a, b) => nearestKm(a, near) - nearestKm(b, near));
        // Jiste jen, kdyz je nejblizsi shoda blizko trasy a dalsi stejne jmeno je vyrazne dal
        const d1 = nearestKm(sorted[0], near);
        const other = sorted.find(c => normName(c.name) === normName(sorted[0].name) && distanceKm([c.lat, c.lon], [sorted[0].lat, sorted[0].lon]) >= 15);
        const unsure = d1 > PLAUSIBLE_KM || (other && nearestKm(other, near) < 2 * d1 + 20);
        set(q, sorted[0], unsure, count);
      });
      rest = rest.filter(q => !(q in out));
    }
    return out;
  }

  // ---- Nazvy obci v textu (i sklonovane: "v Mikulove", "do Krumlova", "z Pisku") ----
  // Kmeny slova nazvu: cele slovo, bez koncove samohlasky (Brno -> brn), bez vkladneho e (Pisek -> pisk, Hradec -> hradc)
  function wordStems(word) {
    const w = normName(word);
    const out = [w];
    if (w.length > 3 && /[aeiouy]$/.test(w)) out.push(w.slice(0, -1));
    if (w.length > 4 && /e[kc]$/.test(w)) out.push(w.slice(0, -2) + w.slice(-1));
    // Strida souhlasek pred -e/-i: Lhotka -> Lhotce, Praha -> Praze, Polička -> Poličce
    const alt = { k: 'c', h: 'z', g: 'z' };
    out.slice(1).forEach(st => { if (alt[st.slice(-1)]) out.push(st.slice(0, -1) + alt[st.slice(-1)]); });
    return out;
  }

  // Slovo textu odpovida slovu nazvu, kdyz zacina kmenem a zbytek je kratka padova koncovka
  function stemMatch(textWord, stems) {
    let best = 0;
    stems.forEach(st => {
      const rest = textWord.length - st.length;
      if (textWord.startsWith(st) && rest <= (st.length < 5 ? 2 : 3) && st.length > best) best = st.length;
    });
    return best;
  }

  // Rejstrik obci [{name, lat, lon}] podle prvnich dvou pismen
  function indexPlaces(places) {
    const index = new Map();
    places.forEach(p => {
      const words = String(p.name || '').split(/\s+/).filter(Boolean);
      if (!words.length || normName(p.name).replace(/[^a-z]/g, '').length < 3) return;
      const entry = { name: p.name, words: words.map(wordStems), place: p };
      const key = normName(words[0]).slice(0, 2);
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(entry);
    });
    return index;
  }

  // Najde nazvy obci v textu. Nazev musi v textu zacinat velkym pismenem; delsi nazev ma prednost
  // ("Nove Mesto na Morave" pred "Nove Mesto"). Vraci [{name, text, places: [vsechny obce toho jmena]}].
  function findPlaceNames(text, index) {
    const words = [...String(text || '').matchAll(/\p{L}+/gu)].map(m => ({ raw: m[0], n: normName(m[0]) }));
    const found = [];
    for (let i = 0; i < words.length;) {
      const list = /^\p{Lu}/u.test(words[i].raw) ? index.get(words[i].n.slice(0, 2)) || [] : [];
      let best = null;
      list.forEach(e => {
        const k = e.words.length;
        if (i + k > words.length) return;
        let score = 0;
        for (let j = 0; j < k; j++) {
          const m = stemMatch(words[i + j].n, e.words[j]);
          if (!m) return;
          score += m;
        }
        if (!best || k > best.k || (k === best.k && score > best.score)) best = { k, score, e };
      });
      if (!best) { i++; continue; }
      const same = list.filter(e => normName(e.name) === normName(best.e.name)).map(e => e.place);
      found.push({ name: best.e.name, text: words.slice(i, i + best.k).map(w => w.raw).join(' '), places: same });
      i += best.k;
    }
    return found;
  }

  // Casta slova na zacatku vety - obcemi nebyvaji, nehledaji se (setri dotazy)
  const COMMON_WORDS = new Set(('rano dopoledne odpoledne vecer noc obed snidane vecere odjezd prijezd navrat cesta cestou ' +
    'pak potom dale take jeste odtud tam zpet den dnes zitra vylet prohlidka zamek hrad muzeum koupani nakup ' +
    'pondeli utery streda ctvrtek patek sobota nedele mozna kdyz pokud jedeme jdeme uvidime pozor sraz').split(' '));

  function isCommonWord(word) {
    return COMMON_WORDS.has(normName(word));
  }

  // Zacatek slova bez padove koncovky - pro hledani podle zacatku nazvu: "Brna" -> "Brn", "Valtic" -> "Valt"
  function wordPrefix(w) {
    return w.slice(0, Math.max(3, w.length <= 5 ? w.length - 1 : Math.min(w.length - 2, 6)));
  }

  // Muze slovo z textu byt zacatkem nazvu obce? (prvni slovo nazvu, i sklonovane)
  function wordFitsName(word, name) {
    return stemMatch(normName(word), wordStems(String(name).split(/\s+/)[0])) > 0;
  }

  // Regularni vyraz (Overpass) na nazvy zacinajici danymi zacatky - bez ohledu na velikost pismen a diakritiku
  const LETTER_VARIANTS = { a: 'aáä', c: 'cč', d: 'dď', e: 'eéě', i: 'ií', l: 'lľĺ', n: 'nň', o: 'oóö', r: 'rř',
                            s: 'sš', t: 'tť', u: 'uúůü', y: 'yý', z: 'zž' };
  function prefixRegex(prefixes) {
    return [...new Set(prefixes.map(normName))].map(p => [...p].map(ch => {
      if (!/[a-z]/.test(ch)) return '.';
      const v = LETTER_VARIANTS[ch] || ch;
      return '[' + v + v.toUpperCase() + ']';
    }).join('')).join('|');
  }

  // ---- Penize ----
  const CURRENCIES = [
    ['Kč', /(?<!\p{L})(?:kč|kc|czk|korun[ay]?)(?!\p{L})/giu], ['€', /€|(?<!\p{L})eur[oa]?(?!\p{L})/giu],
    ['zł', /(?<!\p{L})(?:zł|pln|zlot[yýé]ch?)(?!\p{L})/giu], ['Ft', /(?<!\p{L})(?:huf|ft)(?!\p{L})/giu],
    ['£', /£|(?<!\p{L})gbp(?!\p{L})/giu], ['CHF', /(?<!\p{L})chf(?!\p{L})/giu], ['$', /\$|(?<!\p{L})usd(?!\p{L})/giu],
    ['kr', /(?<!\p{L})(?:sek|nok|dkk|kr)(?!\p{L})/giu]];
  const NUMBER = /(?:[1-9]\d{0,2}(?:[ .,]\d{3})+(?!\d)(?:[.,]\d{1,2}(?!\d))?|\d+(?:[.,]\d+)?)/g;

  // "1 800,50" / "1.800,50" / "12.5" -> číslo; oddělovač, za kterým jsou přesně 3 číslice, dělí tisíce
  function parseNumber(t) {
    const s = String(t).trim().replace(/\s/g, '');
    const grouped = s.match(/^([1-9]\d{0,2}(?:[.,]?\d{3})*)(?:[.,](\d{1,2}))?$/);
    if (grouped && /[.,]\d{3}/.test(s)) return parseFloat(grouped[1].replace(/[.,]/g, '') + '.' + (grouped[2] || '0'));
    return parseFloat(s.replace(',', '.'));
  }

  // Zápis ceny -> { value, cur, unsure, computed }. Umí "2x 500 Kč", "1 800 Kč/noc", "4 noci po 900", "300/os", "500 + 200", "1,8 tis".
  // ctx: { nights, persons, days } pro cenu za noc / osobu / den. value NaN = žádná cena,
  // unsure = zápis není jednoznačný (rozsah, víc čísel), computed = výsledek není číslo, které je v textu.
  function parseAmount(text, ctx = {}) {
    let t = ' ' + String(text || '').replace(/[\s\u00a0\u202f]+/g, ' ').toLowerCase().trim() + ' ';
    const found = [];
    CURRENCIES.forEach(([cur, re]) => { const u = t.replace(re, ' ¤ '); if (u !== t) { found.push(cur); t = u; } });
    t = t.replace(/(\d) ?,-+/g, '$1 ').replace(/ +/g, ' ');
    const per = [];
    [['nights', /(?:\/|\b(?:za|na|per)\b) ?(?:1 |jednu )?(?:noc|night)(?![\p{L}])/u], ['persons', /(?:\/|\b(?:za|na|per)\b) ?(?:1 )?(?:os(?:oba|obu|obě)?\b\.?|person)(?![\p{L}])/u],
     ['days', /(?:\/|\b(?:za|na|per)\b) ?(?:1 )?(?:den|day)(?![\p{L}])/u]].forEach(([k, re]) => {
      if (re.test(t)) { per.push(k); t = t.replace(re, ' '); }
    });
    // "4 noci po 900", "3 osoby x 200" = násobek; "4 noci 7200" = jen poznámka
    let unitOf = '';
    const UNIT = '(?:(noc[ií]?|nights?)|(osob[ay]?|os\\.?|lidi|lidí|persons?)|(dn[íiyů]|den|days?)|ks|kusy|kusů|pokoje|lístky)';
    t = t.replace(new RegExp(`(\\d+) ?${UNIT}(?![\\p{L}])( ?(?:[x×*]|krát|po|à|a)(?= ?¤? ?\\d))?`, 'gu'), (m, n, noc, os, den, mul) => {
      if (!mul) return ' ';
      unitOf = noc ? 'nights' : os ? 'persons' : den ? 'days' : unitOf;
      return n + ' × ';
    });
    t = t.replace(/(\d) ?(?:[x*×]|krát) ?(?=¤? ?\d)/g, '$1 × ');
    let unsure = found.length > 1 || t.includes('%'), computed = false;
    let sum = 0, any = false;
    t.split('+').forEach(part => {
      let value = NaN;
      const factors = part.split('×');
      const vals = factors.map(f => {
        const nums = [...f.matchAll(NUMBER)].map(m => {
          const v = parseNumber(m[0]) * (/^ ?tis/.test(f.slice(m.index + m[0].length)) ? 1000 : 1);
          return /(^|[ ¤])[-−]$/.test(f.slice(0, m.index)) ? -v : v;
        });
        if (nums.length > 1) unsure = true;       // "900 - 1200": raději počítat vyšší
        return nums.length ? Math.max(...nums) : NaN;
      }).filter(Number.isFinite);
      if (vals.length) value = vals.reduce((a, b) => a * b, 1);
      if (vals.length > 1) computed = true;
      if (Number.isFinite(value)) {
        if (any) computed = true;
        sum += value;
        any = true;
      }
    });
    if (!any) return { value: NaN, cur: '', unsure: false, computed: false };
    per.forEach(k => {
      if (k === unitOf) return;  // "4 noci x 900/noc" už násobek má
      const n = Math.max(1, Math.floor(ctx[k]) || 1);
      if (n > 1) { sum *= n; computed = true; }
    });
    return { value: Math.round(sum * 100) / 100, cur: found[0] || '', unsure, computed: computed || /tis/.test(t) };
  }

  const parsePrice = (text, ctx) => parseAmount(text, ctx).value;

  // Rozpočet. Částka bez měny patří k jediné použité měně, jinak jsou to koruny. Víc měn se převádí na Kč podle plan.rates;
  // měny bez kurzu jsou v missing a do total se nepočítají (součty po měnách jsou v by).
  function budget(plan) {
    const persons = Math.max(1, Math.floor(plan.persons) || 1);
    const nDays = plan.startDate && plan.endDate ? dayDiff(plan.startDate, plan.endDate) + 1 : 1;
    const items = [];
    const N = plan.nights || {};
    Object.keys(N).forEach(k => {
      const m = k.match(/^night-price-(\d+)$/);
      if (!m) return;
      const i = +m[1];
      items.push({ ...parseAmount(N[k], { nights: (plan.mergedNights || {})[i] || 1, persons, days: nDays }), kind: 'acc', i, paid: !!N[`night-paid-${i}`],
                   due: N[`night-due-${i}`] || '', name: N[`night-name-${i}`] || N[`night-city-${i}`] || '' });
    });
    (plan.costs || []).forEach((c, i) => items.push({ ...parseAmount(c.amount, { nights: nDays - 1, persons, days: nDays }), kind: 'cost', i,
                                                      paid: !!c.paid, due: c.due || '', name: c.name || '' }));
    const list = items.filter(x => Number.isFinite(x.value));
    const used = [...new Set(list.map(x => x.cur).filter(Boolean))];
    const base = used.length === 1 ? used[0] : 'Kč';
    list.forEach(x => { x.cur = x.cur || base; });
    const currencies = [...new Set(list.map(x => x.cur))];
    const rates = plan.rates || {};
    const rate = cur => (cur === base ? 1 : rates[cur] > 0 ? rates[cur] : NaN);
    const missing = currencies.filter(c => !Number.isFinite(rate(c)));
    const zero = () => ({ total: 0, paid: 0, count: 0 });
    const acc = zero(), other = zero(), sum = zero(), by = {};
    list.forEach(x => {
      const c = by[x.cur] || (by[x.cur] = zero());
      c.total += x.value; c.count++; if (x.paid) c.paid += x.value;
      sum.count++;
      const v = x.value * rate(x.cur);
      if (!Number.isFinite(v)) return;
      [x.kind === 'acc' ? acc : other, sum].forEach(t => { t.total += v; if (x.paid) t.paid += v; });
      (x.kind === 'acc' ? acc : other).count++;
    });
    return {
      accommodation: acc, other, total: sum.total, paid: sum.paid, remaining: sum.total - sum.paid, count: sum.count,
      persons, perPerson: sum.total / persons, days: nDays, perDay: sum.total / nDays,
      unit: base, mixed: currencies.length > 1, currencies, missing, by, items: list,
      dues: list.filter(x => x.due && !x.paid).sort((a, b) => a.due.localeCompare(b.due))
    };
  }

  // Cena paliva: km × spotřeba na 100 km × cena za litr
  function fuelCost(km, fuel) {
    const l = Number(fuel && fuel.l), price = Number(fuel && fuel.price);
    return km > 0 && l > 0 && price > 0 ? km / 100 * l * price : NaN;
  }

  // ---- Ikony ----
  const ICON_RULES = [
    ['🏖️', /\b(mor[eiu]|plaz|pobrez|chorvat|ital|reck|spanel|egypt|bulhar|turec|ostrov|beach)/g],
    ['⛷️', /\b(lyz|sjezd|snowboard|ski)/g],
    ['🏔️', /\b(hor[ayu]?\b|alp|tatr|krkonos|sumav|dolomit|beskyd|jesenik)/g],
    ['🏕️', /\b(kemp|stan[uy]?\b|camp)/g],
    ['🥾', /\b(tur[auy]\b|turistik|trek|pesk|hike)/g],
    ['🚴', /\b(kol[aeou]\b|cykl|bike)/g],
    ['🛶', /\b(vodak|kanoe|kanoi|raft|splav|kajak)/g],
    ['🚢', /\b(plavb|trajekt|lod|cruise)/g],
    ['🏙️', /\b(mest|praha|praz|pariz|londyn|rim\b|rima|viden|vidni|berlin|barcelon|amsterd|city)/g],
    ['🏰', /\b(hrad|zam[e]?k|castle)/g],
    ['🚗', /\b(auto|road.?trip|obytn|karavan)/g],
    ['✈️', /\b(letadl|letist|odlet|prilet|flight)/g],
    ['🌴', /\b(tropi|exot|thaj|bali|karib|dominik|maledi)/g],
    ['🏞️', /\b(jezer|prirod|narodni park|lake)/g],
    ['🧖', /\b(wellnes|lazn|spa\b|termal)/g],
    ['🎢', /\b(zabavni|aquapark|disney)/g],
    ['👨‍👩‍👧', /\b(rodin|deti|babi)/g]
  ];
  const SEASON_ICONS = ['❄️', '🌷', '☀️', '🍂'];  // zima, jaro, leto, podzim
  const ICON_CHOICES = [...new Set([...ICON_RULES.map(r => r[0]), ...SEASON_ICONS,
    '🧳', '🎒', '🏝️', '🗺️', '🍷', '🎭', '⚽', '🐚', '❤️', '⭐'])];

  function autoIcon(plan) {
    const texts = obj => Object.entries(obj || {}).filter(([k]) => !/-mode-/.test(k)).map(([, v]) => v);
    const text = [plan.name, ...texts(plan.days), ...texts(plan.nights)].join(' ')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    let best = '', bestCount = 0;
    ICON_RULES.forEach(([icon, re]) => {
      const count = (text.match(re) || []).length;
      if (count > bestCount) { best = icon; bestCount = count; }
    });
    if (best) return best;
    const month = (plan.startDate ? parseISO(plan.startDate) : new Date()).getMonth();
    return SEASON_ICONS[Math.floor(((month + 1) % 12) / 3)];
  }

  // ---- Seznam veci ----
  const PACKING_BASE = ['Občanský průkaz / pas', 'Řidičák a doklady od auta', 'Kartička pojištěnce', 'Cestovní pojištění',
    'Peníze a platební karta', 'Rezervace ubytování', 'Telefon a nabíječka', 'Powerbanka', 'Léky a lékárnička',
    'Brýle / sluneční brýle', 'Oblečení na každý den', 'Spodní prádlo a ponožky', 'Bunda do deště',
    'Pohodlné boty', 'Plavky a ručník', 'Hygiena (kartáček, pasta, šampon)', 'Opalovací krém', 'Repelent',
    'Láhev na vodu', 'Svačina na cestu', 'Mapa / offline mapy v telefonu', 'Klíče od domu'];

  // ---- Data z ciziho odkazu nebo souboru - nechat jen ocekavane hodnoty spravneho typu ----
  function cleanPlan(raw) {
    const isoDate = /^\d{4}-\d{2}-\d{2}$/;
    if (!raw || !isoDate.test(raw.startDate) || !isoDate.test(raw.endDate)) throw new Error('chybí datumy');
    if (dayDiff(raw.startDate, raw.endDate) < 0 || dayDiff(raw.startDate, raw.endDate) > 366) throw new Error('špatný rozsah');
    const str = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
    const texts = (obj, re) => {
      const out = {};
      Object.entries(obj || {}).forEach(([k, v]) => { if (re.test(k) && typeof v === 'string') out[k] = v; });
      return out;
    };
    // Způsob dopravy a datum splatnosti jen v platném tvaru
    const modes = obj => {
      Object.keys(obj).forEach(k => {
        if ((/-mode-\d+$/.test(k) && !isMode(obj[k])) || (/-due-\d+$/.test(k) && !isoDate.test(obj[k]))) delete obj[k];
      });
      return obj;
    };
    const positive = v => (Number.isFinite(v) && v > 0 ? v : undefined);
    const routes = {};
    Object.entries(raw.routes || {}).slice(0, 1000).forEach(([k, v]) => {
      if (Array.isArray(v) && Number.isFinite(v[0]) && v[0] >= 0) routes[k.slice(0, 100)] = [v[0], Number.isFinite(v[1]) ? v[1] : 0];
    });
    const rates = {};
    CURRENCIES.forEach(([c]) => { if (positive((raw.rates || {})[c])) rates[c] = raw.rates[c]; });
    const merged = {};
    Object.entries(raw.mergedNights || {}).forEach(([k, v]) => {
      if (/^\d+$/.test(k) && Number.isInteger(v) && v > 1) merged[k] = v;
    });
    const geo = {};
    Object.entries(raw.geo || {}).forEach(([k, v]) => {
      if (v === null) geo[k.slice(0, 300)] = null;
      else if (Array.isArray(v) && (v.length === 2 || v.length === 3) && Number.isFinite(v[0]) && Number.isFinite(v[1])) {
        geo[k.slice(0, 300)] = typeof v[2] === 'string' ? [v[0], v[1], v[2].slice(0, 200)] : [v[0], v[1]];
      }
    });
    const list = (arr, max, fn) => (Array.isArray(arr) ? arr : []).filter(x => x && typeof x === 'object').slice(0, max).map(fn);
    return {
      id: /^p[a-z0-9]{4,20}$/.test(raw.id) ? raw.id : '',
      name: str(raw.name, 200),
      icon: ICON_CHOICES.includes(raw.icon) ? raw.icon : '',
      startDate: raw.startDate,
      endDate: raw.endDate,
      days: modes(texts(raw.days, /^day-(move-|mode-)?\d+$/)),
      nights: modes(texts(raw.nights, /^night-(name|street|city|price|paid|notes|due|mode)-\d+$/)),
      mergedNights: merged,
      geo,
      costs: list(raw.costs, 200, c => ({ name: str(c.name, 200), amount: str(c.amount, 50), paid: !!c.paid,
                                          ...(isoDate.test(c.due) ? { due: c.due } : {}), ...(c.auto === 'fuel' ? { auto: 'fuel' } : {}) })),
      packing: list(raw.packing, 500, p => ({ t: str(p.t, 200), done: !!p.done })),
      hiddenPlaces: (Array.isArray(raw.hiddenPlaces) ? raw.hiddenPlaces : []).filter(x => typeof x === 'string').slice(0, 500).map(x => x.slice(0, 100)),
      persons: Number.isInteger(raw.persons) && raw.persons > 0 && raw.persons < 100 ? raw.persons : 1,
      home: str(raw.home, 200),
      oneWay: !!raw.oneWay,
      homeMode: isMode(raw.homeMode) ? raw.homeMode : '',
      routes,
      rates,
      fuel: { l: positive(raw.fuel && raw.fuel.l), price: positive(raw.fuel && raw.fuel.price) },
      axisOffset: Number.isFinite(raw.axisOffset) ? raw.axisOffset : undefined
    };
  }

  // ---- Export do kalendare (iCalendar, RFC 5545) ----
  function icsText(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  // Radky delsi nez 75 bajtu se zalamuji (pokracovani zacina mezerou), nikdy uprostred znaku
  function icsFold(line) {
    const enc = new TextEncoder();
    const out = [];
    let cur = '', bytes = 0;
    for (const ch of line) {
      const b = enc.encode(ch).length;
      if (bytes + b > (out.length ? 74 : 75)) {
        out.push(cur);
        cur = '';
        bytes = 0;
      }
      cur += ch;
      bytes += b;
    }
    out.push(cur);
    return out.join('\r\n ');
  }

  function buildIcs(plan, now = new Date()) {
    const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const day = iso => iso.replace(/-/g, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//lavionus//Planovac dovolene//CS', 'CALSCALE:GREGORIAN'];
    // UID podle druhu a data (ne podle pořadí) - opakovaný import po doplnění dnů aktualizuje správné události
    const event = (uid, from, toExcl, summary, location, desc) => {
      lines.push('BEGIN:VEVENT', `UID:${plan.id || 'plan'}-${uid}@planovac-dovolene`, `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${day(from)}`, `DTEND;VALUE=DATE:${day(toExcl)}`, `SUMMARY:${icsText(summary)}`);
      if (location) lines.push(`LOCATION:${icsText(location)}`);
      if (desc) lines.push(`DESCRIPTION:${icsText(desc)}`);
      lines.push('TRANSP:TRANSPARENT', 'END:VEVENT');
    };
    const N = plan.nights || {}, D = plan.days || {};
    event('dovolena', plan.startDate, addDays(plan.endDate, 1), `${plan.icon || autoIcon(plan)} ${plan.name || 'Dovolená'}`);
    nightGroups(plan).forEach(({ start, size }) => {
      const f = k => (N[`night-${k}-${start}`] || '').trim();
      if (!f('name') && !f('street') && !f('city')) return;
      const desc = [f('price') && `Cena: ${f('price')}${f('paid') ? ' (zaplaceno)' : ''}`, f('notes')].filter(Boolean).join('\n');
      event(`noc-${day(addDays(plan.startDate, start))}`, addDays(plan.startDate, start), addDays(plan.startDate, start + size),
        `🌙 ${f('name') || f('city')}`, [f('street'), f('city')].filter(Boolean).join(', '), desc);
    });
    const nDays = dayDiff(plan.startDate, plan.endDate) + 1;
    for (let d = 0; d < nDays; d++) {
      const notes = (D[`day-${d}`] || '').trim(), move = (D[`day-move-${d}`] || '').trim();
      if (!notes && !move) continue;
      const iso = addDays(plan.startDate, d);
      event(`den-${day(iso)}`, iso, addDays(iso, 1), move ? `${(MODES[D[`day-mode-${d}`]] || MODES.auto).icon} Přesun: ${move}` : `📝 ${notes.split('\n')[0].slice(0, 60)}`, move, notes);
    }
    const used = {};
    budget(plan).dues.forEach(x => {
      // Podle názvu a data, ne podle pořadí v seznamu
      const key = `platba-${day(x.due)}-${normName(x.name).replace(/[^a-z0-9]+/g, '-')}`;
      used[key] = (used[key] || 0) + 1;
      event(key + (used[key] > 1 ? `-${used[key]}` : ''), x.due, addDays(x.due, 1),
        `💰 Zaplatit: ${x.name || 'dovolená'}`, '', `${x.value} ${x.cur}`);
    });
    lines.push('END:VCALENDAR');
    return lines.map(icsFold).join('\r\n') + '\r\n';
  }

  // ---- Text do schránky ----
  // Zkopírovaná dovolená = čitelný řádek + odkaz (#plan=…); bez odkazu JSON. Vrací { link } | { json } | null.
  function readClipboard(text) {
    const t = String(text || '');
    const m = t.match(/#plan=([A-Za-z0-9_-]{20,})/);
    if (m) return { link: m[1] };
    const at = t.indexOf('{'), end = t.lastIndexOf('}');
    if (at < 0 || end < at) return null;
    try {
      const json = JSON.parse(t.slice(at, end + 1));
      return json && (json.startDate || Array.isArray(json.plans)) ? { json } : null;
    } catch (err) {
      return null;
    }
  }

  const api = { readClipboard,  isCommonWord, wordFitsName, wordPrefix, prefixRegex, indexPlaces, findPlaceNames, normName, sameNameCount, resolvePlaces, distanceKm, nearestKm, PLAUSIBLE_KM, pickCandidate, parseISO, toISO, addDays, dayDiff, remapPlan, nightGroups, parsePrice, parseAmount, parseNumber, budget, fuelCost, CURRENCIES,
                swapDays, moveDay, canSwapNights, holiday, easter, MODES, isMode, buildLegs, legRuns, legTotals, legKey,
                ICON_RULES, SEASON_ICONS, ICON_CHOICES, autoIcon, PACKING_BASE, cleanPlan, buildIcs, icsFold };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VP = api;
})(this);
