/* ============================================================
   Heritage/jadro.js – rodokmen bez DOM (testuje se v node).

   Osoba (tvar zálohy se od roku 2025 nemění, jen přibyla nepovinná pole):
     { id, firstName, lastName, birthSurname, gender: male|female|other,
       birthDate, birthPlace, deathDate, deathPlace, deceased,
       occupation, address, notes, sources,
       parents: [id, id], partners: [id…], marriages: { idPartnera: {date, place} },
       x, y }                                  ← ruční rozložení
   Datum je text: úplné jako 1885-03-07, neúplné tak, jak se píše
   („1885“, „3.1885“, „asi 1885“, „před 1885“, „po 1885“, „1885–1890“).
   Stejné tvary čte i Stavitel rodokmenu (rodokmen.html).
   ============================================================ */
(function (g) {
  'use strict';
  const T = s => (g.I18N && g.I18N.t ? g.I18N.t(s) : s);
  const noveId = () => (g.crypto && g.crypto.randomUUID ? g.crypto.randomUUID()
    : 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

  /* ================= DATUM ================= */
  const MESICE_NAZVY = [['led', 'jan'], ['úno', 'uno', 'feb'], ['bře', 'bre', 'mar'], ['dub', 'apr'], ['kvě', 'kve', 'may'], ['červn', 'cervn', 'červen', 'cerven', 'jun'],
    ['červenc', 'cervenc', 'jul'], ['srp', 'aug'], ['zář', 'zar', 'sep'], ['říj', 'rij', 'oct'], ['lis', 'nov'], ['pro', 'dec']];
  const dniVMesici = (r, m) => [31, (r % 4 === 0 && (r % 100 !== 0 || r % 400 === 0 || r < 1583)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  function mesicZNazvu(t) {
    if (/^(č|c)erven(ec|c)/.test(t)) return 7;      // „červenec“ začíná stejně jako „červen“
    const i = MESICE_NAZVY.findIndex(v => v.some(z => t.startsWith(z)));
    return i < 0 ? null : i + 1;
  }
  function zaklad(t) {                                // samotné datum bez předpony
    let m, d = null;
    if ((m = t.match(/^(\d{3,4})-(\d{1,2})-(\d{1,2})$/))) d = { rok: +m[1], mesic: +m[2], den: +m[3] };
    else if ((m = t.match(/^(\d{1,2})\s*[./]\s*(\d{1,2})\s*[./]\s*(\d{3,4})$/))) d = { rok: +m[3], mesic: +m[2], den: +m[1] };
    else if ((m = t.match(/^(\d{1,2})\s*[./]\s*(\d{3,4})$/))) d = { rok: +m[2], mesic: +m[1], den: null };
    else if ((m = t.match(/^(\d{3,4})-(\d{2})$/)) && +m[2] <= 12) d = { rok: +m[1], mesic: +m[2], den: null };
    else if ((m = t.match(/^(\d{3,4})$/))) d = { rok: +m[1], mesic: null, den: null };
    else if ((m = t.match(/^(?:(\d{1,2})\.?\s+)?([a-zěščřžýáíéúůóťďň]{3,})\.?\s+(\d{3,4})$/))) {
      const mes = mesicZNazvu(m[2]);
      if (mes) d = { rok: +m[3], mesic: mes, den: m[1] ? +m[1] : null };
    }
    if (!d) return null;
    if (d.mesic !== null && (d.mesic < 1 || d.mesic > 12)) return null;
    if (d.den !== null && (d.den < 1 || d.den > dniVMesici(d.rok, d.mesic))) return null;
    return d;
  }
  // → { rok, mesic, den, typ: '='|'asi'|'pred'|'po'|'mezi', rok2 } nebo null
  function parsujDatum(text) {
    if (!text) return null;
    let t = String(text).trim().toLowerCase().replace(/\s+/g, ' '), typ = '=', m;
    if (!t) return null;
    if ((m = t.match(/^(?:mezi |between |bet\.? )?(\d{3,4})\s*(?:–|—|-| a | and | až )\s*(\d{3,4})$/)) && +m[2] >= +m[1])
      return { rok: +m[1], mesic: null, den: null, typ: 'mezi', rok2: +m[2] };
    if ((m = t.match(/^(asi|kolem|okolo|cca\.?|ca\.?|kol\.|about|around|abt\.?|~)\s*(?=\S)/))) { typ = 'asi'; t = t.slice(m[0].length); }
    else if ((m = t.match(/^(před|pred|do|before|bef\.?|<)\s*(?=\S)/))) { typ = 'pred'; t = t.slice(m[0].length); }
    else if ((m = t.match(/^(po|after|aft\.?|>)\s*(?=\S)/))) { typ = 'po'; t = t.slice(m[0].length); }
    if (/\?$/.test(t)) { if (typ === '=') typ = 'asi'; t = t.replace(/\s*\?+$/, ''); }
    const d = zaklad(t);
    return d ? { ...d, typ, rok2: null } : null;
  }
  const dve = n => String(n).padStart(2, '0');
  const PREDPONY = { asi: 'asi ', pred: 'před ', po: 'po ' };
  function slozDatum(d) {
    if (!d) return '';
    if (d.typ === 'mezi') return `${d.rok}–${d.rok2}`;
    if (d.typ === '=' && d.den) return `${String(d.rok).padStart(4, '0')}-${dve(d.mesic)}-${dve(d.den)}`;
    return (PREDPONY[d.typ] || '') + (d.den ? `${d.den}.${d.mesic}.` : d.mesic ? `${d.mesic}.` : '') + d.rok;
  }
  // '' = prázdné, null = nesrozumitelné, jinak tvar k uložení
  function normalizujDatum(text) {
    if (text === null || text === undefined || !String(text).trim()) return '';
    const d = parsujDatum(text);
    return d ? slozDatum(d) : null;
  }
  const rok = h => { const d = parsujDatum(h); return d ? d.rok : null; };
  function datumHezky(h) {
    const d = parsujDatum(h);
    if (!d) return h ? String(h) : '';
    if (d.typ === 'mezi') return `${d.rok}–${d.rok2}`;
    const p = d.typ === '=' ? '' : T(PREDPONY[d.typ].trim()) + ' ';
    return p + (d.den ? `${d.den}. ${d.mesic}. ${d.rok}` : d.mesic ? `${d.mesic}/${d.rok}` : d.rok);
  }
  function rokHezky(h) {
    const d = parsujDatum(h);
    if (!d) return h ? '?' : '';
    return ({ asi: '~', pred: '<', po: '>' }[d.typ] || '') + d.rok + (d.typ === 'mezi' ? '–' + String(d.rok2).slice(-2) : '');
  }
  // krajní meze data jako číslo RRRRMMDD – neúplné datum je rozpětí, ne bod
  function meze(h) {
    const d = parsujDatum(h);
    if (!d) return null;
    const c = (r, m, den) => r * 10000 + m * 100 + den;
    let a = c(d.rok, d.mesic || 1, d.den || 1), b = c(d.rok2 || d.rok, d.mesic || 12, d.den || 31);
    if (d.typ === 'asi') { a -= 50000; b += 50000; }
    if (d.typ === 'pred') a = -Infinity;
    if (d.typ === 'po') b = Infinity;
    return { a, b };
  }
  const jisteDriv = (h1, h2) => { const p = meze(h1), q = meze(h2); return !!(p && q && p.b < q.a); };
  // věk v letech od h1 do h2; presne = obě data úplná
  function vek(h1, h2) {
    const p = parsujDatum(h1), q = parsujDatum(h2);
    if (!p || !q) return null;
    const presne = !!(p.den && q.den && p.typ === '=' && q.typ === '=');
    let let_ = q.rok - p.rok;
    if (p.mesic && q.mesic && (q.mesic < p.mesic || (q.mesic === p.mesic && p.den && q.den && q.den < p.den))) let_--;
    return { let: let_, presne };
  }
  const dnesIso = (d = new Date()) => `${d.getFullYear()}-${dve(d.getMonth() + 1)}-${dve(d.getDate())}`;
  // dny od pevného počátku (gregoriánský kalendář) – jen na rozdíly
  const cisloDne = d => Math.round(Date.UTC(2000, d.mesic - 1, d.den) / 864e5) + Math.round((Date.UTC(2000 + (d.rok - 2000), d.mesic - 1, d.den) - Date.UTC(2000, d.mesic - 1, d.den)) / 864e5);

  /* ================= OSOBY ================= */
  const TEXTY = ['firstName', 'lastName', 'birthSurname', 'birthDate', 'birthPlace', 'deathDate', 'deathPlace', 'occupation', 'address', 'notes', 'sources'];
  function prazdnaOsoba(d) {
    return Object.assign({ id: noveId(), firstName: '', lastName: '', birthSurname: '', gender: 'other', birthDate: '', birthPlace: '',
      deathDate: '', deathPlace: '', deceased: false, occupation: '', address: '', notes: '', sources: '', parents: [], partners: [], marriages: {}, x: 0, y: 0 }, d);
  }
  const jmeno = p => (p ? `${p.firstName || ''} ${p.lastName || ''}`.trim() || T('(bez jména)') : '?');
  const zemrel = p => !!(p.deathDate || p.deathPlace || p.deceased);
  const VEK_MAX = 110;
  const nejspisZije = (p, dnes) => !zemrel(p) && !(rok(p.birthDate) && rok(dnes || dnesIso()) - rok(p.birthDate) > VEK_MAX);
  function leta(p) {
    const n = rokHezky(p.birthDate), u = rokHezky(p.deathDate);
    if (n && zemrel(p)) return `${n}–${u || '?'}`;
    return n ? `* ${n}` : u ? `† ${u}` : zemrel(p) ? '†' : '';
  }

  /* Vyčistí data z cizího i starého souboru: chybějící pole, id jako text,
     dvojí id, partnerství zapsané jen u jednoho z dvojice. */
  function normalizuj(pole) {
    if (!Array.isArray(pole)) throw new Error('Neplatný formát dat');
    const videne = new Set(), vysl = [];
    for (const s of pole) {
      if (!s || typeof s !== 'object') continue;
      let z = s;
      if (s.name !== undefined && s.firstName === undefined)     // nejstarší verze stránky
        z = { ...s, firstName: s.name, lastName: s.surname, gender: s.gender === 'm' ? 'male' : s.gender === 'f' ? 'female' : 'other',
          parents: [s.fatherId, s.motherId].filter(Boolean), partners: s.spouseIds || [] };
      const p = prazdnaOsoba(z);
      p.id = z.id === undefined || z.id === null || z.id === '' ? noveId() : String(z.id);
      if (videne.has(p.id)) p.id = noveId();
      videne.add(p.id);
      for (const k of TEXTY) p[k] = p[k] === null || p[k] === undefined ? '' : String(p[k]);
      if (!['male', 'female', 'other'].includes(p.gender)) p.gender = 'other';
      p.parents = [...new Set((Array.isArray(p.parents) ? p.parents : []).filter(Boolean).map(String))];
      p.partners = [...new Set((Array.isArray(p.partners) ? p.partners : []).filter(Boolean).map(String))];
      const sv = {};
      if (p.marriages && typeof p.marriages === 'object')
        for (const [k, v] of Object.entries(p.marriages)) if (v && (v.date || v.place)) sv[k] = { date: String(v.date || ''), place: String(v.place || '') };
      p.marriages = sv; p.deceased = !!p.deceased;
      p.x = Number.isFinite(+p.x) ? +p.x : 0; p.y = Number.isFinite(+p.y) ? +p.y : 0;
      for (const k of ['levelFromBottom', 'levelFromPivot', 'subtreeWidth', 'generation', 'generationOrder', 'manuallyPositioned', 'name', 'surname', 'fatherId', 'motherId', 'spouseIds']) delete p[k];
      vysl.push(p);
    }
    const mapa = new Map(vysl.map(p => [p.id, p]));
    for (const p of vysl) for (const q of p.partners) {
      const o = mapa.get(q);
      if (o && o !== p && !o.partners.includes(p.id)) o.partners.push(p.id);
    }
    return vysl;
  }

  /* Rejstřík nad seznamem osob: hledání podle id, děti, rodiny. */
  function rejstrik(lide) {
    const mapa = new Map(lide.map(p => [p.id, p])), deti = new Map();
    for (const p of lide) for (const r of p.parents) if (mapa.has(r) && r !== p.id) { if (!deti.has(r)) deti.set(r, []); deti.get(r).push(p.id); }
    const dle = (a, b) => { const x = meze(mapa.get(a).birthDate), y = meze(mapa.get(b).birthDate); return x && y ? (x.a === y.a ? 0 : x.a - y.a) : 0; };
    for (const d of deti.values()) d.sort(dle);
    const R = {
      lide, mapa, get: id => mapa.get(id),
      rodice: id => { const p = mapa.get(id); return p ? p.parents.filter(x => x !== id && mapa.has(x)) : []; },
      deti: id => deti.get(id) || [],
      partneri: id => { const p = mapa.get(id); return p ? p.partners.filter(x => x !== id && mapa.has(x)) : []; },
      // partneři + druzí rodiče společných dětí
      partneriVse: id => [...new Set([...R.partneri(id), ...R.deti(id).flatMap(d => R.rodice(d).filter(x => x !== id))])],
      sourozenci: id => {
        const r = R.rodice(id), v = [];
        for (const x of r) for (const d of R.deti(x)) if (d !== id && !v.includes(d)) v.push(d);
        return v.sort(dle).map(d => ({ id: d, vlastni: r.length > 1 && r.every(x => mapa.get(d).parents.includes(x)), nejasne: r.length < 2 || R.rodice(d).length < 2 }));
      },
      predci: (id, i_sam) => { const s = new Set([id]), f = [id]; while (f.length) for (const r of R.rodice(f.pop())) if (!s.has(r)) { s.add(r); f.push(r); } if (!i_sam) s.delete(id); return s; },
      potomci: (id, i_sam) => { const s = new Set([id]), f = [id]; while (f.length) for (const r of R.deti(f.pop())) if (!s.has(r)) { s.add(r); f.push(r); } if (!i_sam) s.delete(id); return s; },
      svatba: (a, b) => { const p = mapa.get(a), q = mapa.get(b); return (p && p.marriages && p.marriages[b]) || (q && q.marriages && q.marriages[a]) || null; }
    };
    return R;
  }

  // otec a matka do dvou políček; nikdo se neztratí, ani když je pohlaví neznámé nebo stejné
  function sloty(R, id) {
    const r = R.rodice(id).slice(0, 2);
    let otec = r.find(x => R.get(x).gender === 'male') || null;
    let matka = r.find(x => x !== otec && R.get(x).gender === 'female') || null;
    for (const x of r) if (x !== otec && x !== matka) { if (!otec) otec = x; else if (!matka) matka = x; }
    return { otec, matka };
  }

  /* Rodina = dvojice rodičů (nebo jeden) a jejich děti; partneři bez dětí mají rodinu také. */
  const klicRodiny = ids => ids.slice().sort().join('+');
  function rodiny(R) {
    const m = new Map();
    const dej = r => { const k = klicRodiny(r); if (!m.has(k)) m.set(k, { id: k, rodice: r.slice(), deti: [] }); return m.get(k); };
    for (const p of R.lide) { const r = R.rodice(p.id).slice(0, 2); if (r.length) dej(r).deti.push(p.id); }
    for (const p of R.lide) for (const q of R.partneri(p.id)) dej([p.id, q]);
    for (const f of m.values()) { const poradi = R.deti(f.rodice[0]); f.deti.sort((a, b) => poradi.indexOf(a) - poradi.indexOf(b)); }
    return [...m.values()];
  }

  /* ================= PŘÍBUZNOST ================= */
  function predkoveSVzdalenosti(R, id) {
    const m = new Map([[id, { vzdalenost: 0, pres: null }]]), f = [id];
    while (f.length) {
      const a = f.shift();
      for (const r of R.rodice(a)) if (!m.has(r)) { m.set(r, { vzdalenost: m.get(a).vzdalenost + 1, pres: a }); f.push(r); }
    }
    return m;
  }
  const prapra = (k, z) => 'pra'.repeat(Math.max(0, k)) + z;
  const nazevPredka = (v, z) => (v === 1 ? (z ? 'matka' : 'otec') : prapra(v - 2, z ? 'babička' : 'dědeček'));
  const nazevPotomka = (v, z) => (v === 1 ? (z ? 'dcera' : 'syn') : prapra(v - 2, z ? 'vnučka' : 'vnuk'));
  const CISLOVKY = ['', 'prvního', 'druhého', 'třetího', 'čtvrtého', 'pátého', 'šestého', 'sedmého'];
  // dA, dB = kolik generací dělí A a B od společného předka
  function nazevVztahu(dA, dB, zena, sourozenectvi) {
    if (dA === 0 && dB === 0) return 'tatáž osoba';
    if (dA === 0) return nazevPredka(dB, zena);
    if (dB === 0) return nazevPotomka(dA, zena);
    if (dA === 1 && dB === 1) {
      const z = zena ? 'sestra' : 'bratr';
      return sourozenectvi === 'vlastni' ? `vlastní ${z}` : sourozenectvi === 'nevlastni' ? `nevlastní ${z}` : z;
    }
    if (dA === 1) return prapra(dB - 2, zena ? 'teta' : 'strýc');
    if (dB === 1) return prapra(dA - 2, zena ? 'neteř' : 'synovec');
    const stupen = Math.min(dA, dB) - 1, posun = Math.abs(dA - dB);
    let t = zena ? 'sestřenice' : 'bratranec';
    if (stupen >= 2) t += ` z ${CISLOVKY[stupen] || (stupen + '.')} kolena`;
    if (posun) t += ` (o ${posun} ${posun === 1 ? 'generaci' : 'generace'} ${zena ? 'posunutá' : 'posunutý'})`;
    return t;
  }
  // → { text, cesta: [id…], predci: [id…], dA, dB, pres } ; text null = žádný vztah
  function vztah(R, a, b, bezPartneru) {
    const A = R.get(a), B = R.get(b);
    if (!A || !B) return null;
    const zena = A.gender === 'female';
    if (a === b) return { text: 'tatáž osoba', cesta: [a] };
    if (R.partneri(a).includes(b)) return { text: zena ? 'manželka / partnerka' : 'manžel / partner', cesta: [a, b] };
    const pa = predkoveSVzdalenosti(R, a), pb = predkoveSVzdalenosti(R, b);
    let nej = null, spolecni = [];
    for (const [id, u] of pa) {
      const v = pb.get(id);
      if (!v) continue;
      const s = u.vzdalenost + v.vzdalenost;
      if (!nej || s < nej.s) { nej = { s, id, dA: u.vzdalenost, dB: v.vzdalenost }; spolecni = [id]; }
      else if (s === nej.s && u.vzdalenost === nej.dA) spolecni.push(id);
    }
    if (nej) {
      const ra = R.rodice(a), rb = R.rodice(b), spol = ra.filter(x => rb.includes(x)).length;
      const sour = spol >= 2 ? 'vlastni' : ra.length === 2 && rb.length === 2 ? 'nevlastni' : 'nejasne';
      const retez = (m, id) => { const c = []; for (let x = id; x; x = m.get(x).pres) c.push(x); return c; };   // předek → osoba
      return { text: nazevVztahu(nej.dA, nej.dB, zena, sour), dA: nej.dA, dB: nej.dB, predci: nej.dA && nej.dB ? spolecni : [],
        cesta: retez(pa, nej.id).reverse().concat(retez(pb, nej.id).slice(1)) };
    }
    if (bezPartneru) return { text: null, cesta: [] };
    const jeSour = t => /bratr$|sestra$/.test(t), jeRodic = t => /^(otec|matka)$/.test(t), jeDite = t => /^(syn|dcera)$/.test(t);
    let nejlepsi = null;
    const zkus = v => { if (!nejlepsi || v.cesta.length < nejlepsi.cesta.length) nejlepsi = v; };
    for (const q of R.partneri(a)) {
      const v = vztah(R, q, b, true);
      if (!v || !v.text) continue;
      zkus({ text: jeSour(v.text) ? (zena ? 'švagrová' : 'švagr') : jeDite(v.text) ? (zena ? 'snacha' : 'zeť')
        : jeRodic(v.text) ? (zena ? 'nevlastní matka' : 'nevlastní otec')
          : `${zena ? 'manželka' : 'manžel'} osoby, která je pro B ${v.text}`, cesta: [a, ...v.cesta], predci: v.predci, pres: true });
    }
    for (const q of R.partneri(b)) {
      const v = vztah(R, a, q, true);
      if (!v || !v.text) continue;
      zkus({ text: jeRodic(v.text) ? (zena ? 'tchyně' : 'tchán') : jeSour(v.text) ? (zena ? 'švagrová' : 'švagr')
        : jeDite(v.text) ? (zena ? 'nevlastní dcera' : 'nevlastní syn')
          : `${v.text} ${B.gender === 'female' ? 'manželky' : 'manžela'} osoby B`, cesta: [...v.cesta, b], predci: v.predci, pres: true });
    }
    return nejlepsi || { text: null, cesta: [] };
  }

  /* ================= VÝBĚR OSOB ================= */
  function vyber(R, koren, rozsah) {
    const vse = new Set(R.mapa.keys());
    if (!koren || !R.get(koren) || !rozsah || rozsah === 'vse') return vse;
    const s = new Set([koren]);
    if (rozsah === 'predci' || rozsah === 'oboji') for (const x of R.predci(koren)) s.add(x);
    if (rozsah === 'potomci' || rozsah === 'oboji')
      for (const x of R.potomci(koren, true)) { s.add(x); for (const q of R.partneriVse(x)) s.add(q); }
    if (rozsah === 'pokrevni') for (const x of R.predci(koren, true)) for (const y of R.potomci(x, true)) s.add(y);
    if (rozsah === 'propojeni') { const f = [koren]; while (f.length) { const x = f.pop(); for (const y of [...R.rodice(x), ...R.deti(x), ...R.partneri(x)]) if (!s.has(y)) { s.add(y); f.push(y); } } }
    return s;
  }

  /* ================= ROZLOŽENÍ STROMU =================
     Generace pod sebou; partneři tvoří jednotku vedle sebe. Pořadí jednotek
     se ladí na co nejméně křížení, vodorovné polohy metodou nejmenších čtverců
     s dodrženými rozestupy (izotonická regrese, funkce srovnej). */
  const MEZERA_P = 26, MEZERA_J = 34, MEZERA_K = 110;

  // targets t[i] = přání levého okraje, šířky w → nejbližší polohy bez překryvu
  function srovnej(t, w, vahy, mezera) {
    const S = []; let c = 0;
    for (let i = 0; i < t.length; i++) { S.push(c); c += w[i] + mezera; }
    const bl = [];
    for (let i = 0; i < t.length; i++) {
      bl.push({ s: (t[i] - S[i]) * vahy[i], v: vahy[i], n: 1 });
      while (bl.length > 1 && bl[bl.length - 2].s / bl[bl.length - 2].v > bl[bl.length - 1].s / bl[bl.length - 1].v) {
        const b = bl.pop(), a = bl[bl.length - 1]; a.s += b.s; a.v += b.v; a.n += b.n;
      }
    }
    const x = []; let i = 0;
    for (const b of bl) for (let k = 0; k < b.n; k++, i++) x.push(b.s / b.v + S[i]);
    return x;
  }

  function generace(R, ids, koren) {
    const gen = new Map([[koren, 0]]), f = [koren];
    const souseda = id => [...R.rodice(id).map(x => [x, -1]), ...R.deti(id).map(x => [x, 1]), ...R.partneriVse(id).map(x => [x, 0])].filter(s => ids.has(s[0]));
    while (f.length) { const a = f.shift(); for (const [b, d] of souseda(a)) if (!gen.has(b)) { gen.set(b, gen.get(a) + d); f.push(b); } }
    // rodič musí být výš než dítě; partneři na stejné úrovni (sňatky mezi generacemi)
    for (let k = 0, zmena = true; zmena && k < ids.size + 5; k++) {
      zmena = false;
      for (const id of ids) {
        for (const r of R.rodice(id)) if (ids.has(r) && gen.get(id) < gen.get(r) + 1) { gen.set(id, gen.get(r) + 1); zmena = true; }
        for (const q of R.partneriVse(id)) if (ids.has(q) && gen.get(id) < gen.get(q)) { gen.set(id, gen.get(q)); zmena = true; }
      }
    }
    return gen;
  }

  function komponenta(R, ids, koren, W, H) {
    const gen = generace(R, ids, koren), fam = rodiny(R).map(f => ({ ...f, rodice: f.rodice.filter(x => ids.has(x)), deti: f.deti.filter(x => ids.has(x)) })).filter(f => f.rodice.length);
    // --- jednotky
    const jednotkaOsoby = new Map(), jednotky = [];
    const muzVlevo = (a, b) => (R.get(a).gender === 'female') - (R.get(b).gender === 'female');
    for (const id of ids) {
      if (jednotkaOsoby.has(id)) continue;
      const sk = [id], sada = new Set(sk);
      const sous = x => R.partneriVse(x).filter(q => ids.has(q) && gen.get(q) === gen.get(x));
      for (let i = 0; i < sk.length; i++) for (const q of sous(sk[i])) if (!sada.has(q)) { sada.add(q); sk.push(q); }
      let rada;
      if (sk.length === 1) rada = sk;
      else if (sk.length === 2) rada = sk.sort(muzVlevo);
      else {
        const hub = sk.reduce((a, b) => (sous(b).length > sous(a).length ? b : a));
        const dle = q => { const s = R.svatba(hub, q), d = meze(s && s.date) || meze(R.get(R.deti(q).find(d2 => R.rodice(d2).includes(hub)) || '')?.birthDate) || meze(R.get(q).birthDate); return d ? d.a : 1e9; };
        const okoli = sous(hub).sort((a, b) => dle(a) - dle(b));
        rada = okoli.length === 1 ? [okoli[0], hub] : [okoli[0], hub, ...okoli.slice(1)];
        for (let i = 0; i < rada.length; i++) for (const q of sous(rada[i])) if (!rada.includes(q)) { if (i === 0) { rada.unshift(q); i = -1; break; } rada.push(q); }
        for (const q of sk) if (!rada.includes(q)) rada.push(q);
      }
      const j = { rada, g: gen.get(id), x: 0, w: rada.length * W + (rada.length - 1) * MEZERA_P, nahoru: [], dolu: [] };
      rada.forEach(q => jednotkaOsoby.set(q, j)); jednotky.push(j);
    }
    const off = (j, id) => j.rada.indexOf(id) * (W + MEZERA_P);
    const stred = id => { const j = jednotkaOsoby.get(id); return j.x + off(j, id) + W / 2; };
    // kotva rodiny = místo, odkud vede čára k dětem (relativně k jednotce)
    const kotva = f => {
      const j = jednotkaOsoby.get(f.rodice[0]);
      if (f.rodice.length < 2 || jednotkaOsoby.get(f.rodice[1]) !== j) return off(j, f.rodice[0]) + W / 2;
      const a = j.rada.indexOf(f.rodice[0]), b = j.rada.indexOf(f.rodice[1]);
      return Math.max(a, b) * (W + MEZERA_P) - MEZERA_P / 2;
    };
    for (const f of fam) if (f.deti.length) {
      f.j = jednotkaOsoby.get(f.rodice[0]); f.j.dolu.push(f);
      for (const d of f.deti) jednotkaOsoby.get(d).nahoru.push({ f, d });
    }
    // --- výchozí pořadí: otcova strana vlevo, matčina vpravo
    const patra = new Map(), hotovo = new Set();
    const zarad = j => { if (!patra.has(j.g)) patra.set(j.g, []); patra.get(j.g).push(j); };
    const navstiv = start => {
      const zas = [{ j: start, k: 0 }]; hotovo.add(start);
      while (zas.length) {
        const v = zas[zas.length - 1], j = v.j;
        if (!v.kroky) {
          const rod = m => R.rodice(m).filter(x => ids.has(x)).map(x => jednotkaOsoby.get(x));
          const pul = Math.ceil(j.rada.length / 2);
          v.kroky = [...j.rada.slice(0, pul).flatMap(rod), null, ...j.dolu.flatMap(f => f.deti.map(d => jednotkaOsoby.get(d))), ...j.rada.slice(pul).flatMap(rod)];
        }
        if (v.k >= v.kroky.length) { zas.pop(); continue; }
        const dalsi = v.kroky[v.k++];
        if (dalsi === null) zarad(j);
        else if (!hotovo.has(dalsi)) { hotovo.add(dalsi); zas.push({ j: dalsi, k: 0 }); }
      }
    };
    navstiv(jednotkaOsoby.get(koren));
    for (const j of jednotky) if (!hotovo.has(j)) navstiv(j);
    const G = [...patra.keys()].sort((a, b) => a - b);
    for (const p of patra.values()) { const celk = p.reduce((s, j) => s + j.w + MEZERA_J, 0); let x = -celk / 2; for (const j of p) { j.x = x; x += j.w + MEZERA_J; } }

    const prani = (j, kam) => {
      let s = 0, v = 0;
      if (kam !== 'deti') for (const { f, d } of j.nahoru) {
        // každé dítě chce pod rodiče; rozestupy sourozenců pak dodrží srovnej()
        s += f.j.x + kotva(f) - off(j, d) - W / 2; v++;
      }
      if (kam !== 'rodice') for (const f of j.dolu) {
        const c = f.deti.map(stred), str = (Math.min(...c) + Math.max(...c)) / 2;
        s += str - kotva(f); v++;
      }
      return v ? { x: s / v, v } : { x: j.x, v: 0.05 };
    };
    const krizeni = () => {
      let n = 0; const hr = new Map();
      for (const f of fam) if (f.deti.length) { const a = f.j.x + kotva(f); for (const d of f.deti) { if (!hr.has(f.j.g)) hr.set(f.j.g, []); hr.get(f.j.g).push([a, stred(d)]); } }
      for (const h of hr.values()) for (let i = 0; i < h.length; i++) for (let k = i + 1; k < h.length; k++) if ((h[i][0] - h[k][0]) * (h[i][1] - h[k][1]) < -1e-6) n++;
      return n;
    };
    const rozmisti = (p, kam, tridit) => {
      const t = new Map(p.map(j => [j, prani(j, kam)]));
      if (tridit) {
        for (const j of p) if (j.rada.length === 2) {      // oba mají rodiče a stojí opačně → prohodit
          const [a, b] = j.rada.map(m => j.nahoru.find(u => u.d === m));
          if (a && b && a.f.j.x + kotva(a.f) > b.f.j.x + kotva(b.f)) j.rada.reverse();
        }
        p.sort((a, b) => (t.get(a).x + a.w / 2) - (t.get(b).x + b.w / 2));
      }
      const x = srovnej(p.map(j => t.get(j).x), p.map(j => j.w), p.map(j => t.get(j).v), MEZERA_J);
      p.forEach((j, i) => { j.x = x[i]; });
    };
    const uloz = () => ({ patra: new Map([...patra].map(([k, p]) => [k, p.slice()])), stav: jednotky.map(j => [j.x, j.rada.slice()]) });
    const obnov = u => { for (const [k, p] of u.patra) patra.set(k, p); jednotky.forEach((j, i) => { [j.x] = u.stav[i]; j.rada = u.stav[i][1]; }); };
    const uhlad = n => { for (let k = 0; k < n; k++) { for (const q of (k % 2 ? G : G.slice().reverse())) rozmisti(patra.get(q), k % 4 === 0 ? 'deti' : k % 4 === 1 ? 'rodice' : 'oboji'); } };
    uhlad(8);
    let nej = krizeni(), nejStav = uloz();
    const kol = ids.size > 900 ? 3 : 14;
    for (let k = 0; k < kol && nej > 0; k++) {
      for (const q of (k % 2 ? G.slice().reverse() : G)) rozmisti(patra.get(q), k % 2 ? 'deti' : 'rodice', true);
      uhlad(2);
      const n = krizeni();
      if (n < nej) { nej = n; nejStav = uloz(); }
    }
    obnov(nejStav);
    // zkusit prohodit sousedy – dorovná to, co průměrování nevidí
    if (nej > 0 && ids.size <= 250) for (let kolo = 0, lepsi = true; lepsi && kolo < 4; kolo++) {
      lepsi = false;
      for (const q of G) { const p = patra.get(q); for (let i = 0; i + 1 < p.length; i++) {
        const a = p[i], b = p[i + 1], xa = a.x, xb = b.x;
        p[i] = b; p[i + 1] = a; b.x = xa; a.x = xa + b.w + MEZERA_J + Math.max(0, xb - xa - a.w - MEZERA_J);
        const n = krizeni();
        if (n < nej) { nej = n; lepsi = true; } else { p[i] = a; p[i + 1] = b; a.x = xa; b.x = xb; }
      } }
    }
    // sourozenci podle věku, pokud to nepřidá křížení
    const narozen = new Map(jednotky.map(j => [j, new Map(j.nahoru.map(u => [u.f, u.f.deti.indexOf(u.d)]))]));
    for (const q of G) { const p = patra.get(q); for (let kolo = 0; kolo < 6; kolo++) for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i], b = p[i + 1], f = [...narozen.get(a).keys()].find(x => narozen.get(b).has(x));
      if (!f || narozen.get(a).get(f) < narozen.get(b).get(f)) continue;
      const xa = a.x, xb = b.x; p[i] = b; p[i + 1] = a; b.x = xa; a.x = Math.max(xb, xa + b.w + MEZERA_J);
      const n = ids.size > 900 ? Infinity : krizeni();
      if (n <= nej) nej = n; else { p[i] = a; p[i + 1] = b; a.x = xa; b.x = xb; }
    } }
    uhlad(60);
    // --- svisle: mezi patry musí být místo na vodorovné čáry rodin
    const pos = new Map();
    for (const j of jednotky) j.rada.forEach((id, i) => pos.set(id, { x: j.x + i * (W + MEZERA_P), y: (j.g - G[0]) * 1000 }));
    const pr = pruhy(R, fam, pos, W, H), pocet = new Map();
    for (const f of fam) if (pr.has(f.id)) { const q = f.j.g; pocet.set(q, Math.max(pocet.get(q) || 0, pr.get(f.id).pruh + 1)); }
    let y = 0; const yp = new Map();
    G.forEach(q => { yp.set(q, y); y += H + 52 + Math.max(0, (pocet.get(q) || 1) - 1) * PRUH; });
    for (const j of jednotky) for (const id of j.rada) pos.get(id).y = yp.get(j.g);
    return { pos, krizeni: nej };
  }

  /* Vodorovné čáry rodin ve stejné mezeře mezi patry dostanou každá svůj pruh,
     aby nesplývaly. → Map(id rodiny → { pruh, y }) */
  const PRUH = 9;
  function pruhy(R, fam, pos, W, H) {
    const sk = new Map(), v = new Map();
    for (const f of fam) {
      const r = f.rodice.filter(x => pos.has(x)), d = f.deti.filter(x => pos.has(x));
      if (!r.length || !d.length) continue;
      const spodek = Math.max(...r.map(x => pos.get(x).y)) + H, k = Math.round(spodek / 24);
      const xs = d.map(x => pos.get(x).x + W / 2).concat(kotvaRodiny(r, pos, W, H).x);
      if (!sk.has(k)) sk.set(k, []);
      sk.get(k).push({ f, a: Math.min(...xs), b: Math.max(...xs), spodek, strop: Math.min(...d.map(x => pos.get(x).y)) });
    }
    for (const s of sk.values()) {
      s.sort((a, b) => a.a - b.a || a.b - b.b);
      const konce = [];
      for (const u of s) {
        let i = 0;
        if (u.b - u.a > 1) { i = konce.findIndex(k => k < u.a - 8); if (i < 0) i = konce.length; konce[i] = u.b; }
        v.set(u.f.id, { pruh: i, y: Math.min(u.spodek + 24 + i * PRUH, Math.max(u.spodek + 6, u.strop - 10)) });
      }
    }
    return v;
  }
  // odkud vedou čáry k dětem: mezi rodiči, u nesousedících vedle toho vzdálenějšího
  function kotvaRodiny(r, pos, W, H) {
    if (r.length < 2) { const p = pos.get(r[0]); return { x: p.x + W / 2, y: p.y + H, druh: 'jeden' }; }
    let [a, b] = r.map(x => pos.get(x)); if (a.x > b.x) [a, b] = [b, a];
    if (Math.abs(a.y - b.y) < H * 0.6 && b.x - a.x >= W) {
      let prekazka = false;
      const y = (a.y + b.y) / 2 + H / 2;
      for (const p of pos.values()) if (p !== a && p !== b && p.x + W > a.x + W && p.x < b.x && p.y < y && p.y + H > y) { prekazka = true; break; }
      if (!prekazka) return { x: (a.x + W + b.x) / 2, y, a, b, druh: 'vedle' };
      return { x: b.x - MEZERA_P / 2, y: Math.max(a.y, b.y) + H, a, b, druh: 'obloukem' };
    }
    return { x: (a.x + b.x) / 2 + W / 2, y: (a.y + b.y) / 2 + H / 2, a, b, druh: 'sikmo' };
  }

  function rozlozStrom(R, ids, koren, W, H) {
    const zbyva = new Set(ids), kusy = [], samotni = [];
    const poradi = [...(ids.has(koren) ? [koren] : []), ...ids];
    for (const start of poradi) {
      if (!zbyva.has(start)) continue;
      const k = new Set([start]), f = [start];
      while (f.length) { const a = f.pop(); for (const b of [...R.rodice(a), ...R.deti(a), ...R.partneri(a)]) if (ids.has(b) && !k.has(b)) { k.add(b); f.push(b); } }
      k.forEach(x => zbyva.delete(x));
      if (k.size === 1 && start !== koren) samotni.push(start); else kusy.push(k);
    }
    const hl = kusy.shift(); kusy.sort((a, b) => b.size - a.size); if (hl) kusy.unshift(hl);
    const pos = new Map(); let x0 = 0, krizeni = 0;
    for (const k of kusy) {
      // bez výchozí osoby v kusu začít u nejstaršího předka s nejvíc potomky
      const start = k.has(koren) ? koren : [...k].reduce((a, b) => (R.potomci(b).size > R.potomci(a).size ? b : a));
      const v = komponenta(R, k, start, W, H); krizeni += v.krizeni;
      const xs = [...v.pos.values()].map(p => p.x), mi = Math.min(...xs), ma = Math.max(...xs) + W;
      for (const [id, p] of v.pos) pos.set(id, { x: Math.round(p.x - mi + x0), y: Math.round(p.y) });
      x0 += ma - mi + MEZERA_K;
    }
    const sl = Math.max(1, Math.ceil(Math.sqrt(samotni.length / 2)));
    samotni.forEach((id, i) => pos.set(id, { x: x0 + (i % sl) * (W + MEZERA_P), y: Math.floor(i / sl) * (H + 24) }));
    return { pos, krizeni };
  }

  /* Motýl: výchozí osoba uprostřed, otcovi předci vlevo, matčini vpravo; pod ní partneři a potomci. */
  function rozlozMotyl(R, koren, W, H) {
    const pos = new Map(), kridla = new Map(), KX = W + 56, KY = H + 16;
    if (!R.get(koren)) return { pos, kridla };
    pos.set(koren, { x: -W / 2, y: -H / 2 });
    const vys = new Map(), videt = new Set([koren]);
    // každý předek jen jednou (u příbuzných rodičů by se jinak opakoval donekonečna)
    const strom = id => { const r = Object.values(sloty(R, id)).filter(x => x && !videt.has(x)); r.forEach(x => videt.add(x)); const u = { id, r: null }; u.r = r.map(strom); return u; };
    const spocti = u => { const v = Math.max(KY, u.r.reduce((s, x) => s + spocti(x), 0)); vys.set(u.id, v); return v; };
    const poloz = (u, strana, uroven, y) => {
      pos.set(u.id, { x: -W / 2 + strana * uroven * KX, y: y - H / 2 }); kridla.set(u.id, strana);
      let c = y - u.r.reduce((s, x) => s + vys.get(x.id), 0) / 2;
      for (const x of u.r) { poloz(x, strana, uroven + 1, c + vys.get(x.id) / 2); c += vys.get(x.id); }
    };
    const s = sloty(R, koren);
    [s.otec, s.matka].forEach(x => { if (x) videt.add(x); });
    if (s.otec) { const u = strom(s.otec); spocti(u); poloz(u, -1, 1, 0); }
    if (s.matka) { const u = strom(s.matka); spocti(u); poloz(u, 1, 1, 0); }
    const dolu = new Set([...vyber(R, koren, 'potomci')].filter(x => !kridla.has(x)));
    if (dolu.size > 1) {        // pod křídly normální strom partnerů a potomků, křídla se zvednou nad něj
      const v = rozlozStrom(R, dolu, koren, W, H).pos, k = v.get(koren);
      for (const [id, p] of v) pos.set(id, { x: p.x - k.x - W / 2, y: p.y - k.y - H / 2 });
      if (kridla.size) {
        let spodek = -Infinity; for (const id of kridla.keys()) spodek = Math.max(spodek, pos.get(id).y + H);
        const posun = spodek + H / 2 + 44;
        for (const id of kridla.keys()) pos.get(id).y -= posun;
      }
    }
    return { pos, kridla };
  }

  /* Vývod pro vějíř: pole generací, v každé 2^g míst (null = neznámý). */
  function vyvod(R, koren, max) {
    const g = [[koren]];
    while (g.length <= max) {
      const d = g[g.length - 1].flatMap(id => { if (!id) return [null, null]; const s = sloty(R, id); return [s.otec, s.matka]; });
      if (!d.some(Boolean)) break;
      g.push(d);
    }
    return g;
  }

  /* ================= KONTROLA =================
     nález: { v: 3 chyba | 2 podezřelé | 1 upozornění, osoby: [id…], text, rada, oprava?, sloucit? } */
  function maKruh(R, start) {
    const f = [...R.get(start).parents], s = new Set();
    while (f.length) { const a = f.pop(); if (a === start) return true; if (s.has(a)) continue; s.add(a); const p = R.get(a); if (p) f.push(...p.parents); }
    return false;
  }
  function kontrola(lide, dnes) {
    dnes = dnes || dnesIso();
    const R = rejstrik(lide), n = [], pary = new Set(), par = (a, b, c) => { const k = c + klicRodiny([a, b]); if (pary.has(k)) return false; pary.add(k); return true; };
    const nalez = (v, osoby, text, rada, navic) => n.push({ v, osoby, text, rada, ...navic });
    for (const p of lide) {
      const ja = p.id;
      if (p.parents.includes(ja)) nalez(3, [ja], 'Osoba je zapsaná jako svůj vlastní rodič', 'Odkaz na sebe sama odstraňte.', { oprava: { typ: 'odkazy', id: ja } });
      if (p.partners.includes(ja)) nalez(3, [ja], 'Osoba je zapsaná jako svůj vlastní partner', 'Odkaz na sebe sama odstraňte.', { oprava: { typ: 'odkazy', id: ja } });
      if ([...p.parents, ...p.partners].some(x => !R.get(x))) nalez(3, [ja], 'Vazba vede na osobu, která v rodokmenu není', 'Neplatný odkaz odstraňte, případně osobu založte znovu.', { oprava: { typ: 'odkazy', id: ja } });
      if (p.parents.length > 2) nalez(3, [ja], `Osoba má víc než dva rodiče (${p.parents.length})`, 'V úpravě osoby vyberte správného otce a matku, adopci zapište do poznámek.');
      if (!p.parents.includes(ja) && maKruh(R, ja)) nalez(3, [ja], 'Kruh v rodokmenu – osoba je svým vlastním předkem', 'Odpojte rodiče, který sem nepatří.');
      if (!p.firstName.trim() || !p.lastName.trim()) nalez(1, [ja], 'Chybí jméno nebo příjmení', 'Doplňte je, až se je podaří dohledat.');
      for (const [pole, co] of [['birthDate', 'narození'], ['deathDate', 'úmrtí']])
        if (p[pole] && !parsujDatum(p[pole])) nalez(2, [ja], `Datu ${co} nejde rozumět: „${p[pole]}“`, 'Zapište ho třeba jako 7. 3. 1885, 3/1885, asi 1885 nebo před 1885.');
      if (jisteDriv(dnes, p.birthDate)) nalez(3, [ja], 'Datum narození je v budoucnosti', 'Opravte datum narození.');
      if (jisteDriv(dnes, p.deathDate)) nalez(3, [ja], 'Datum úmrtí je v budoucnosti', 'Opravte nebo smažte datum úmrtí.');
      if (jisteDriv(p.deathDate, p.birthDate)) nalez(3, [ja], 'Úmrtí je dřív než narození', 'Zkontrolujte, jestli data nejsou prohozená.', { oprava: { typ: 'prohodData', id: ja } });
      const v = vek(p.birthDate, p.deathDate);
      if (v && v.let > VEK_MAX) nalez(2, [ja], `Dožitý věk ${v.let} let je podezřele vysoký`, 'Zkontrolujte data narození a úmrtí.');
      if (!zemrel(p) && rok(p.birthDate) && !nejspisZije(p, dnes)) nalez(1, [ja], `Narození ${rok(p.birthDate)} bez údaje o úmrtí – počítá se jako žijící`, 'Označte osobu jako zemřelou, i když datum neznáte.', { oprava: { typ: 'zemrel', id: ja } });

      for (const r of R.rodice(ja)) {
        const o = R.get(r), vr = vek(o.birthDate, p.birthDate), zena = o.gender === 'female', kdo = zena ? 'Matka' : o.gender === 'male' ? 'Otec' : 'Rodič';
        if (vr) {
          const presny = parsujDatum(o.birthDate).typ === '=' && parsujDatum(p.birthDate).typ === '=';
          if (vr.let < 0 || jisteDriv(p.birthDate, o.birthDate)) nalez(3, [ja, r], `${kdo} ${jmeno(o)} má datum narození až po dítěti`, 'Opravte data, nebo odpojte nesprávného rodiče.');
          else if (vr.let < 12 && presny) nalez(3, [ja, r], `${kdo} ${jmeno(o)} – věk při narození dítěte vychází jen ${vr.let} let`, 'Opravte data, nebo odpojte nesprávného rodiče.');
          else if (vr.let < 16 && presny) nalez(2, [ja, r], `${kdo} ${jmeno(o)} – věk při narození dítěte byl jen ${vr.let} let`, 'Není to vyloučené, ale ověřte data narození.');
          else if (vr.let > (zena ? 50 : 75)) nalez(2, [ja, r], `${kdo} ${jmeno(o)} – věk při narození dítěte byl už ${vr.let} let`, 'Ověřte data – často jde o záměnu s osobou stejného jména.');
        }
        if (o.deathDate && p.birthDate && jisteDriv(o.deathDate, p.birthDate)) {
          const u = parsujDatum(o.deathDate), na = parsujDatum(p.birthDate), mes = (na.rok - u.rok) * 12 + ((na.mesic || 1) - (u.mesic || 12));
          if (zena) nalez(3, [ja, r], `Matka ${jmeno(o)} zemřela před narozením dítěte`, 'Opravte data, nebo vyberte jinou matku.');
          else if (mes > 9) nalez(3, [ja, r], `${kdo} ${jmeno(o)} zemřel ${mes} měsíců před narozením dítěte`, 'Opravte data, nebo vyberte jiného otce.');
          else nalez(1, [ja, r], `Pohrobek – otec ${jmeno(o)} zemřel před narozením dítěte`, 'Je to možné, jen pro kontrolu.');
        }
      }
      for (const q of p.partners) {
        const o = R.get(q);
        if (!o || q === ja) continue;
        if (!o.partners.includes(ja) && par(ja, q, 'j')) nalez(2, [ja, q], `Partnerství s ${jmeno(o)} je zapsané jen u jednoho z nich`, 'Doplňte ho i druhému.', { oprava: { typ: 'partner', a: ja, b: q } });
        if (!par(ja, q, 'p')) continue;
        const vz = vztah(R, ja, q, true), pa = predkoveSVzdalenosti(R, ja), pb = predkoveSVzdalenosti(R, q);
        let nej = Infinity, dv = null;
        for (const [id, u] of pa) if (pb.has(id) && u.vzdalenost + pb.get(id).vzdalenost < nej) { nej = u.vzdalenost + pb.get(id).vzdalenost; dv = [u.vzdalenost, pb.get(id).vzdalenost]; }
        if (vz && nej <= 3) nalez(nej <= 2 ? 3 : 2, [ja, q], `Partneři jsou blízcí pokrevní příbuzní: ${jmeno(o)}`, 'Ověřte vazby; pokud to souhlasí, připište vysvětlení do poznámek.');
        else if (dv && nej <= 6) nalez(1, [ja, q], `Partneři mají společného předka (${dv[0]}. a ${dv[1]}. generace zpět): ${jmeno(o)}`, 'Dřív to bylo běžné, jen pro kontrolu.');
        if (jisteDriv(p.deathDate, o.birthDate) || jisteDriv(o.deathDate, p.birthDate)) nalez(3, [ja, q], `Partneři nežili ve stejné době: ${jmeno(o)}`, 'Opravte data, nebo partnerství zrušte.');
        else { const r1 = rok(p.birthDate), r2 = rok(o.birthDate); if (r1 && r2 && Math.abs(r1 - r2) > 35) nalez(2, [ja, q], `Mezi partnery je ${Math.abs(r1 - r2)} let rozdíl: ${jmeno(o)}`, 'Ověřte data narození.'); }
        const sv = R.svatba(ja, q);
        if (sv && sv.date) for (const [x, y] of [[p, o], [o, p]]) {
          if (jisteDriv(x.deathDate, sv.date)) nalez(3, [x.id, y.id], `Svatba s ${jmeno(y)} je až po úmrtí`, 'Opravte datum svatby nebo úmrtí.');
          const vs = vek(x.birthDate, sv.date); if (vs && vs.let < 12) nalez(2, [x.id, y.id], `Při svatbě s ${jmeno(y)} by bylo jen ${vs.let} let`, 'Ověřte datum svatby a narození.');
        }
      }
      if (p.parents.length === 2) {
        const [a, b] = p.parents.map(R.get), stejne = a && b && a.gender === b.gender && a.gender !== 'other';
        if (stejne) nalez(1, [ja, a.id, b.id], a.gender === 'male' ? 'Osoba má zapsané dva otce' : 'Osoba má zapsané dvě matky', 'Zkontrolujte pohlaví rodičů; u adopce je to v pořádku.');
        if (a && b && a !== b && !R.partneri(a.id).includes(b.id) && !R.partneri(b.id).includes(a.id) && par(a.id, b.id, 'r'))
          nalez(1, [a.id, b.id], `Rodiče ${jmeno(a)} a ${jmeno(b)} nejsou vedení jako partneři`, 'Propojte je, pokud tvořili pár.', { oprava: { typ: 'partner', a: a.id, b: b.id } });
      }
      if (!R.rodice(ja).length && !R.partneri(ja).length && !R.deti(ja).length && lide.length > 1) nalez(1, [ja], 'Osoba není s nikým propojená', 'Připojte ji k rodičům, partnerovi nebo dětem.');
    }
    // sourozenci od jedné matky příliš brzo po sobě
    for (const m of lide) if (m.gender === 'female') {
      const d = R.deti(m.id).map(R.get).map(x => ({ x, d: parsujDatum(x.birthDate) })).filter(u => u.d && u.d.den && u.d.typ === '=').sort((a, b) => cisloDne(a.d) - cisloDne(b.d));
      for (let i = 1; i < d.length; i++) { const r = cisloDne(d[i].d) - cisloDne(d[i - 1].d); if (r > 3 && r < 210) nalez(2, [d[i - 1].x.id, d[i].x.id], `Sourozenci ${jmeno(d[i - 1].x)} a ${jmeno(d[i].x)} se narodili jen ${r} dní po sobě`, 'Ověřte data narození.'); }
    }
    // dvojí záznam téže osoby
    const dle = new Map(), kl = s => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    for (const p of lide) if (p.firstName.trim() && p.lastName.trim()) { const k = kl(p.firstName) + '|' + kl(p.lastName); if (!dle.has(k)) dle.set(k, []); dle.get(k).push(p); }
    for (const s of dle.values()) for (let i = 0; i < s.length; i++) for (let k = i + 1; k < s.length; k++) {
      const a = s[i], b = s[k], ma = meze(a.birthDate), mb = meze(b.birthDate);
      const mozna = ma && mb ? ma.a <= mb.b && mb.a <= ma.b : a.parents.length && b.parents.length && a.parents.some(x => b.parents.includes(x));
      if (mozna && !R.rodice(a.id).includes(b.id) && !R.rodice(b.id).includes(a.id))
        nalez(2, [a.id, b.id], `Možná dvakrát zapsaná osoba: ${jmeno(a)}`, 'Jde-li o jednoho člověka, záznamy slučte.', { sloucit: [a.id, b.id] });
    }
    return n.sort((a, b) => b.v - a.v);
  }
  // provede bezpečnou opravu přímo v seznamu osob
  function oprav(lide, o) {
    const m = new Map(lide.map(p => [p.id, p]));
    if (o.typ === 'odkazy') { const p = m.get(o.id); if (p) for (const k of ['parents', 'partners']) p[k] = p[k].filter(x => x !== p.id && m.has(x)); }
    if (o.typ === 'partner') { const a = m.get(o.a), b = m.get(o.b); if (a && b) { if (!a.partners.includes(b.id)) a.partners.push(b.id); if (!b.partners.includes(a.id)) b.partners.push(a.id); } }
    if (o.typ === 'zemrel') { const p = m.get(o.id); if (p) p.deceased = true; }
    if (o.typ === 'prohodData') { const p = m.get(o.id); if (p) [p.birthDate, p.deathDate] = [p.deathDate, p.birthDate]; }
  }

  /* Sloučí dva záznamy: první zůstane, druhý mu předá, co chybí, a vazby se přepojí. */
  function sluc(lide, idA, idB) {
    const a = lide.find(p => p.id === idA), b = lide.find(p => p.id === idB);
    if (!a || !b || a === b) return null;
    for (const k of TEXTY) if (k !== 'notes' && k !== 'sources' && !a[k] && b[k]) a[k] = b[k];
    for (const k of ['notes', 'sources']) if (b[k] && !(a[k] || '').includes(b[k])) a[k] = a[k] ? `${a[k]}\n${b[k]}` : b[k];
    if (a.gender === 'other') a.gender = b.gender;
    a.deceased = !!(a.deceased || b.deceased);
    const sj = (x, y) => [...new Set([...(x || []), ...(y || [])])].filter(id => id !== idA && id !== idB);
    a.parents = sj(a.parents, b.parents).slice(0, 2); a.partners = sj(a.partners, b.partners);
    a.marriages = { ...(b.marriages || {}), ...(a.marriages || {}) };
    for (const p of lide) if (p !== b) {
      for (const k of ['parents', 'partners']) p[k] = [...new Set((p[k] || []).map(id => (id === idB ? idA : id)))].filter(id => id !== p.id);
      if (p.marriages && p.marriages[idB]) { p.marriages[idA] = p.marriages[idA] || p.marriages[idB]; delete p.marriages[idB]; }
    }
    return lide.filter(p => p !== b);
  }

  /* ================= STATISTIKY ================= */
  function statistika(lide, koren, dnes) {
    dnes = dnes || dnesIso();
    const R = rejstrik(lide), s = { celkem: lide.length, muzi: 0, zeny: 0, zijici: 0, zemreli: 0, generaci: 0, rodin: 0, svatby: 0 };
    const jm = { male: new Map(), female: new Map() }, pr = new Map(), mista = new Map(), pov = new Map(), desetileti = new Map(), mesice = Array(12).fill(0);
    const pricti = (m, k) => { k = (k || '').trim(); if (k) m.set(k, (m.get(k) || 0) + 1); };
    const top = (m, n = 5) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'cs')).slice(0, n);
    const vekyM = [], vekyZ = [], prvni = { male: [], female: [] };
    let nejdele = null, nejstarsi = null, nejmladsi = null, nejstarsiZaznam = null, nejvicDeti = null;
    for (const p of lide) {
      if (p.gender === 'male') s.muzi++; else if (p.gender === 'female') s.zeny++;
      const zije = nejspisZije(p, dnes); zije ? s.zijici++ : s.zemreli++;
      if (jm[p.gender]) pricti(jm[p.gender], p.firstName.split(/\s+/)[0]);
      pricti(pr, p.birthSurname || p.lastName); pricti(mista, p.birthPlace); pricti(pov, p.occupation);
      const n = parsujDatum(p.birthDate);
      if (n) {
        desetileti.set(Math.floor(n.rok / 10) * 10, (desetileti.get(Math.floor(n.rok / 10) * 10) || 0) + 1);
        if (n.mesic) mesice[n.mesic - 1]++;
        if (!nejstarsiZaznam || n.rok < nejstarsiZaznam.rok) nejstarsiZaznam = { id: p.id, rok: n.rok };
        const v = vek(p.birthDate, p.deathDate);
        if (v && v.let >= 0 && v.let <= 125) { (p.gender === 'female' ? vekyZ : vekyM).push(v.let); if (!nejdele || v.let > nejdele.let) nejdele = { id: p.id, let: v.let }; }
        if (zije) { const t = vek(p.birthDate, dnes); if (t && t.let >= 0) { const q = { id: p.id, let: t.let, poradi: meze(p.birthDate).a }; if (!nejstarsi || q.poradi < nejstarsi.poradi) nejstarsi = q; if (!nejmladsi || q.poradi > nejmladsi.poradi) nejmladsi = q; } }
      }
      const d = R.deti(p.id);
      if (d.length && (!nejvicDeti || d.length > nejvicDeti.n)) nejvicDeti = { id: p.id, n: d.length };
      const vd = d.map(x => vek(p.birthDate, R.get(x).birthDate)).filter(v => v && v.let > 10); if (vd.length && prvni[p.gender]) prvni[p.gender].push(Math.min(...vd.map(v => v.let)));
    }
    const prum = a => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null);
    // počet generací = nejdelší řetěz rodič → dítě
    const hl = new Map(), delka = id => { const z = [[id, 0]]; while (z.length) { const u = z[z.length - 1]; if (hl.has(u[0])) { z.pop(); continue; } const r = R.rodice(u[0]); if (u[1] < r.length) { const x = r[u[1]++]; if (!hl.has(x) && !z.some(w => w[0] === x)) z.push([x, 0]); } else { hl.set(u[0], 1 + Math.max(0, ...r.map(x => hl.get(x) || 0))); z.pop(); } } return hl.get(id); };
    for (const p of lide) s.generaci = Math.max(s.generaci, delka(p.id));
    const f = rodiny(R); s.rodin = f.filter(x => x.rodice.length === 2).length;
    const sDetmi = f.filter(x => x.deti.length); s.detiNaRodinu = prum(sDetmi.map(x => x.deti.length));
    s.svatby = f.filter(x => x.rodice.length === 2 && (R.svatba(...x.rodice) || {}).date).length;
    const uplnost = [];
    if (koren && R.get(koren)) { const g = vyvod(R, koren, 8); for (let i = 1; i < g.length; i++) uplnost.push({ generace: i, znamo: g[i].filter(Boolean).length, z: 2 ** i }); }
    let dek = []; if (desetileti.size) { const k = [...desetileti.keys()], a = Math.min(...k), b = Math.max(...k); const krok = b - a > 300 ? 50 : b - a > 150 ? 20 : 10; const m = new Map(); for (const [r, n] of desetileti) { const q = Math.floor(r / krok) * krok; m.set(q, (m.get(q) || 0) + n); } for (let r = Math.floor(a / krok) * krok; r <= b; r += krok) dek.push({ od: r, do: r + krok - 1, n: m.get(r) || 0 }); }
    return Object.assign(s, { vekMuzi: prum(vekyM), vekZeny: prum(vekyZ), vekVse: prum(vekyM.concat(vekyZ)), pocetVeku: vekyM.length + vekyZ.length,
      prvniMuzi: prum(prvni.male), prvniZeny: prum(prvni.female), nejdele, nejstarsi, nejmladsi, nejstarsiZaznam, nejvicDeti,
      jmenaMuzi: top(jm.male), jmenaZeny: top(jm.female), prijmeni: top(pr, 8), mista: top(mista), povolani: top(pov), narozeni: dek, mesice, uplnost,
      bezRodicu: lide.filter(p => !R.rodice(p.id).length).length, sDetmi: lide.filter(p => R.deti(p.id).length).length });
  }

  /* Výročí v následujících dnech: narozeniny žijících, kulatá výročí ostatních (po 50 letech), svatby. */
  function vyroci(lide, dnes, dni) {
    const t = parsujDatum(dnes || dnesIso()), R = rejstrik(lide), v = [], t0 = Date.UTC(t.rok, t.mesic - 1, t.den);
    const pridej = (datum, druh, osoby, jen) => {
      const d = parsujDatum(datum);
      if (!d || !d.den || d.typ !== '=') return;
      for (const r of [t.rok, t.rok + 1]) {
        const den = d.mesic === 2 && d.den === 29 && dniVMesici(r, 2) < 29 ? 28 : d.den, za = Math.round((Date.UTC(r, d.mesic - 1, den) - t0) / 864e5), n = r - d.rok;
        if (za >= 0 && za <= dni && n > 0 && jen(n)) v.push({ za, druh, let: n, osoby, den, mesic: d.mesic, rok: r });
      }
    };
    for (const p of lide) {
      const z = nejspisZije(p, dnes);
      pridej(p.birthDate, 'narozeni', [p.id], n => z || n % 50 === 0);
      pridej(p.deathDate, 'umrti', [p.id], n => n <= 10 || n % 10 === 0 && n <= 100 || n % 50 === 0);
    }
    for (const f of rodiny(R)) if (f.rodice.length === 2) { const s = R.svatba(...f.rodice), z = f.rodice.every(x => nejspisZije(R.get(x), dnes)); if (s) pridej(s.date, 'svatba', f.rodice, n => z || n % 50 === 0); }
    return v.sort((a, b) => a.za - b.za);
  }

  /* ================= GEDCOM 5.5.1 ================= */
  const GM = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  function datumDoGedcomu(h) {
    const d = parsujDatum(h);
    if (!d) return h ? `(${h})` : '';
    if (d.typ === 'mezi') return `BET ${d.rok} AND ${d.rok2}`;
    return ({ asi: 'ABT ', pred: 'BEF ', po: 'AFT ' }[d.typ] || '') + (d.den ? d.den + ' ' : '') + (d.mesic ? GM[d.mesic - 1] + ' ' : '') + d.rok;
  }
  function datumZGedcomu(text) {
    if (!text) return '';
    let t = String(text).toUpperCase().replace(/@#[^@]*@/g, ' ').replace(/\s+/g, ' ').trim(), typ = '=', m;
    if ((m = t.match(/^(?:BET|FROM) .*?(\d{3,4})(?:\/\d+)? (?:AND|TO) .*?(\d{3,4})(?:\/\d+)?$/)) && +m[2] >= +m[1]) return +m[1] === +m[2] ? 'asi ' + +m[1] : `${+m[1]}–${+m[2]}`;
    if ((m = t.match(/^(ABT|EST|CAL|INT|BEF|TO|AFT|FROM)\.? /))) { typ = { BEF: 'pred', TO: 'pred', AFT: 'po', FROM: 'po' }[m[1]] || 'asi'; t = t.slice(m[0].length).replace(/\s*\(.*$/, ''); }
    t = t.replace(/(\d{3,4})\/\d{1,2}$/, '$1');                       // 1699/00 (starý styl)
    if ((m = t.match(/^(?:(\d{1,2}) )?([A-Z]{3}) (\d{3,4})$/)) && GM.includes(m[2])) {
      const d = { rok: +m[3], mesic: GM.indexOf(m[2]) + 1, den: m[1] ? +m[1] : null, typ };
      return slozDatum(d.den && d.den > dniVMesici(d.rok, d.mesic) ? { ...d, den: null } : d);
    }
    if ((m = t.match(/^(\d{3,4})$/))) return slozDatum({ rok: +m[1], mesic: null, den: null, typ });
    const n = normalizujDatum(t.replace(/^\(|\)$/g, ''));
    if (n) return n;
    return (m = t.match(/(?:^|\D)(\d{4})(?:\D|$)/)) ? 'asi ' + +m[1] : '';
  }

  function gedcomText(lide, dnes) {
    const R = rejstrik(lide), F = rodiny(R), io = new Map(lide.map((p, i) => [p.id, `@I${i + 1}@`])), famc = new Map(), fams = new Map(), ven = [];
    F.forEach((f, i) => { f.x = `@F${i + 1}@`; f.deti.forEach(d => famc.set(d, f.x)); f.rodice.forEach(r => { if (!fams.has(r)) fams.set(r, []); fams.get(r).push(f.x); }); });
    // dlouhý text se láme: nový řádek CONT, pokračování CONC (řádek smí mít nejvýš 255 znaků)
    const pis = (u, tag, h) => {
      const r = h === undefined || h === null || h === '' ? [''] : String(h).replace(/@/g, '@@').split(/\r?\n/);
      r.forEach((c, i) => { const k = []; do { let n = 200; while (n < c.length && /\s/.test(c[n - 1] + (c[n] || ''))) n--; k.push(c.slice(0, n)); c = c.slice(n); } while (c);
        k.forEach((z, q) => ven.push(i === 0 && q === 0 ? `${u} ${tag}${z ? ' ' + z : ''}` : `${u + 1} ${q ? 'CONC' : 'CONT'}${z ? ' ' + z : ''}`)); });
    };
    const radek = (u, t) => ven.push(`${u} ${t}`);
    const udalost = (tag, d, m) => { pis(1, tag); if (d) radek(2, 'DATE ' + datumDoGedcomu(d)); if (m) pis(2, 'PLAC', m); };
    const D = dnes || new Date();
    radek(0, 'HEAD'); radek(1, 'SOUR Heritage'); radek(2, 'VERS 4.0'); radek(2, 'NAME Heritage'); radek(1, `DATE ${D.getDate()} ${GM[D.getMonth()]} ${D.getFullYear()}`);
    radek(1, 'SUBM @SUB1@'); radek(1, 'GEDC'); radek(2, 'VERS 5.5.1'); radek(2, 'FORM LINEAGE-LINKED'); radek(1, 'CHAR UTF-8');
    radek(0, '@SUB1@ SUBM'); radek(1, 'NAME Heritage');
    for (const p of lide) {
      radek(0, `${io.get(p.id)} INDI`);
      const rodne = p.birthSurname || p.lastName;               // GEDCOM vede osobu pod rodným příjmením
      pis(1, 'NAME', `${p.firstName.replace(/\//g, ' ')} /${rodne.replace(/\//g, ' ')}/`.trim());
      if (p.firstName) pis(2, 'GIVN', p.firstName); if (rodne) pis(2, 'SURN', rodne);
      if (p.birthSurname && p.lastName && p.lastName !== p.birthSurname) pis(2, '_MARNM', p.lastName);
      radek(1, 'SEX ' + ({ male: 'M', female: 'F' }[p.gender] || 'U'));
      if (p.birthDate || p.birthPlace) udalost('BIRT', p.birthDate, p.birthPlace);
      if (p.deathDate || p.deathPlace) udalost('DEAT', p.deathDate, p.deathPlace); else if (p.deceased) radek(1, 'DEAT Y');
      if (p.occupation) pis(1, 'OCCU', p.occupation);
      if (p.address) { radek(1, 'RESI'); pis(2, 'ADDR', p.address); }
      if (p.notes) pis(1, 'NOTE', p.notes);
      for (const z of p.sources.split(/\r?\n/)) if (z.trim()) pis(1, 'SOUR', z.trim());
      if (famc.has(p.id)) radek(1, 'FAMC ' + famc.get(p.id));
      for (const f of fams.get(p.id) || []) radek(1, 'FAMS ' + f);
    }
    for (const f of F) {
      radek(0, `${f.x} FAM`);
      let [a, b] = f.rodice.map(R.get); if (a.gender === 'female' && (!b || b.gender !== 'female') || b && b.gender === 'male' && a.gender !== 'male') [a, b] = [b, a];
      if (a) radek(1, 'HUSB ' + io.get(a.id)); if (b) radek(1, 'WIFE ' + io.get(b.id));
      for (const d of f.deti) radek(1, 'CHIL ' + io.get(d));
      const s = f.rodice.length === 2 && R.svatba(...f.rodice); if (s) udalost('MARR', s.date, s.place);
    }
    radek(0, 'TRLR');
    return { text: ven.join('\r\n') + '\r\n', pocetRodin: F.length };
  }

  const ANSEL = { 0xE0: 0x309, 0xE1: 0x300, 0xE2: 0x301, 0xE3: 0x302, 0xE4: 0x303, 0xE5: 0x304, 0xE6: 0x306, 0xE7: 0x307, 0xE8: 0x308, 0xE9: 0x30C, 0xEA: 0x30A, 0xED: 0x315, 0xEE: 0x30B, 0xF0: 0x327, 0xF1: 0x328, 0xF2: 0x323 };
  const ANSEL_Z = { 0xA1: 'Ł', 0xA2: 'Ø', 0xA3: 'Đ', 0xA4: 'Þ', 0xA5: 'Æ', 0xA6: 'Œ', 0xB1: 'ł', 0xB2: 'ø', 0xB3: 'đ', 0xB4: 'þ', 0xB5: 'æ', 0xB6: 'œ', 0xB8: 'ı', 0xCF: 'ß' };
  function dekodujAnsel(b) {
    let v = '', cekaji = '';
    for (const x of b) { if (ANSEL[x]) cekaji += String.fromCharCode(ANSEL[x]); else { v += (x < 128 ? String.fromCharCode(x) : ANSEL_Z[x] || '\ufffd') + cekaji; cekaji = ''; } }
    return v.normalize('NFC');
  }
  // GEDCOM ze starších programů nebývá v UTF-8
  function dekoduj(buf) {
    const b = new Uint8Array(buf), d = (k, o) => new TextDecoder(k, o).decode(b);
    if (b[0] === 0xFF && b[1] === 0xFE) return d('utf-16le'); if (b[0] === 0xFE && b[1] === 0xFF) return d('utf-16be');
    if (b[0] === 0x30 && b[1] === 0) return d('utf-16le');
    const hlava = String.fromCharCode(...b.slice(0, 3000)), ch = (hlava.match(/^\s*1\s+CHAR\s+(\S+)/m) || [])[1] || '';
    try { return d('utf-8', { fatal: true }); } catch (e) { /* není UTF-8 */ }
    return /^ANSEL/i.test(ch) ? dekodujAnsel(b) : d('windows-1250');
  }

  function rozeberGedcom(text) {
    const zaznamy = [], zas = [];
    for (const syrovy of String(text).replace(/^\ufeff/, '').split(/\r\n|\r|\n/)) {
      const m = syrovy.match(/^\s*(\d+)\s+(?:(@[^@\s]+@)\s+)?([A-Za-z0-9_]+)(?: (.*))?$/);
      if (!m) { if (zas.length && syrovy.trim()) zas[zas.length - 1].hodnota += '\n' + syrovy.trim(); continue; }   // zalomená poznámka bez CONT
      const u = +m[1], tag = m[3].toUpperCase(), h = (m[4] || '').replace(/@@/g, '@');
      zas.length = Math.min(zas.length, u);
      if ((tag === 'CONT' || tag === 'CONC') && zas.length) { zas[zas.length - 1].hodnota += (tag === 'CONT' ? '\n' : '') + h; continue; }
      const z = { xref: m[2] || null, tag, hodnota: h, deti: [] };
      if (u === 0) zaznamy.push(z); else if (zas.length) zas[zas.length - 1].deti.push(z);
      zas.push(z);
    }
    return zaznamy;
  }
  function gedcomNaOsoby(zaznamy) {
    const dej = (u, t) => (u ? u.deti.find(d => d.tag === t) : null), h = u => (u ? u.hodnota.trim() : ''), odkaz = new Map(zaznamy.filter(z => z.xref).map(z => [z.xref, z])), osoby = new Map();
    const poznamka = u => { const v = h(u); if (/^@[^@]+@$/.test(v)) { const z = odkaz.get(v); return z ? h(z) : ''; } return v; };
    const zdroj = u => { const v = h(u); if (!/^@[^@]+@$/.test(v)) return v; const z = odkaz.get(v), s = dej(u, 'PAGE'); return z ? [h(dej(z, 'AUTH')), h(dej(z, 'TITL')) || h(dej(z, 'ABBR')), h(s)].filter(Boolean).join(', ') : ''; };
    for (const z of zaznamy) if (z.tag === 'INDI' && z.xref) {
      const j = dej(z, 'NAME'), m = h(j).match(/^([^/]*)\/([^/]*)\/?(.*)$/);
      const krestni = h(dej(j, 'GIVN')) || (m ? m[1] : h(j)), rodne = h(dej(j, 'SURN')) || (m ? m[2] : ''), provdana = h(dej(j, '_MARNM')).replace(/^.*\/([^/]+)\/.*$/, '$1');
      const na = dej(z, 'BIRT') , kr = dej(z, 'CHR') || dej(z, 'BAPM'), um = dej(z, 'DEAT'), po = dej(z, 'BURI'), by = dej(z, 'RESI');
      const pozn = z.deti.filter(d => d.tag === 'NOTE').map(poznamka).filter(Boolean);
      const datum = (u, co) => { const s = h(dej(u, 'DATE')), v = datumZGedcomu(s); if (s && !v) pozn.push(`${co}: ${s}`); return v; };
      let nar = datum(na, 'Narození'); if (!nar && kr && dej(kr, 'DATE')) { nar = datum(kr, 'Křest'); if (nar && !/^(asi|před|po) |–/.test(nar)) pozn.push('Křest: ' + datumHezky(nar)); if (rok(nar)) nar = 'asi ' + rok(nar); }
      let umr = datum(um, 'Úmrtí'); if (!umr && po && dej(po, 'DATE')) { const d = datum(po, 'Pohřeb'); if (d) { pozn.push('Pohřeb: ' + datumHezky(d)); umr = 'asi ' + rok(d); } }
      osoby.set(z.xref, prazdnaOsoba({
        firstName: krestni.trim(), lastName: (provdana || rodne).trim(), birthSurname: provdana && provdana !== rodne ? rodne.trim() : '',
        gender: { F: 'female', M: 'male' }[h(dej(z, 'SEX')).toUpperCase()] || 'other',
        birthDate: nar, birthPlace: h(dej(na, 'PLAC')), deathDate: umr, deathPlace: h(dej(um, 'PLAC')), deceased: !!(um || po) && !umr,
        occupation: z.deti.filter(d => d.tag === 'OCCU').map(h).filter(Boolean).join(', '), address: (h(dej(by, 'ADDR')) || h(dej(by, 'PLAC'))).replace(/\n/g, ', '),
        notes: pozn.join('\n'), sources: z.deti.filter(d => d.tag === 'SOUR').map(zdroj).filter(Boolean).join('\n')
      }));
    }
    for (const z of zaznamy) if (z.tag === 'FAM') {
      const r = z.deti.filter(d => d.tag === 'HUSB' || d.tag === 'WIFE').map(d => osoby.get(h(d))).filter(Boolean).slice(0, 2);
      for (const d of z.deti) if (d.tag === 'CHIL') {
        const o = osoby.get(h(d)); if (!o) continue;
        if (!o.parents.length) o.parents = r.map(p => p.id);
        else if (r.length) o.notes += (o.notes ? '\n' : '') + 'Další rodiče: ' + r.map(jmeno).join(', ');   // adopce – druhá rodina
      }
      if (r.length === 2 && r[0] !== r[1]) {
        const [a, b] = r, s = dej(z, 'MARR'), sv = { date: datumZGedcomu(h(dej(s, 'DATE'))), place: h(dej(s, 'PLAC')) };
        if (!a.partners.includes(b.id)) a.partners.push(b.id); if (!b.partners.includes(a.id)) b.partners.push(a.id);
        if (sv.date || sv.place) { a.marriages[b.id] = sv; b.marriages[a.id] = { ...sv }; }
      }
    }
    return [...osoby.values()];
  }

  /* ================= ZÁLOHA A NAČTENÍ ================= */
  function zeStavitele(d) {      // záloha stránky rodokmen.html: osoby + rodiny
    const o = new Map((d.osoby || []).map(p => [p.id, prazdnaOsoba({ id: p.id, firstName: p.jmeno || '', lastName: p.prijmeni || '', birthSurname: p.rodnePrijmeni || '', gender: { m: 'male', z: 'female' }[p.pohlavi] || 'other',
      birthDate: normalizujDatum(p.narozeni) ?? p.narozeni, birthPlace: p.mistoNarozeni || '', deathDate: normalizujDatum(p.umrti) ?? p.umrti, deathPlace: p.mistoUmrti || '', occupation: p.povolani || '', address: p.bydliste || '', notes: p.poznamka || '',
      sources: (Array.isArray(p.zdroje) ? p.zdroje : []).map(z => (typeof z === 'string' ? z : Object.values(z || {}).filter(x => typeof x === 'string').join(', '))).join('\n') })]));
    for (const f of d.rodiny || []) {
      const r = (f.partneri || []).filter(x => o.has(x)).slice(0, 2);
      for (const x of f.deti || []) if (o.has(x)) o.get(x).parents = r.slice();
      if (r.length === 2) { o.get(r[0]).partners.push(r[1]); o.get(r[1]).partners.push(r[0]);
        const s = typeof f.svatba === 'string' ? { date: f.svatba, place: f.mistoSvatby || '' } : { date: (f.svatba || {}).datum || '', place: (f.svatba || {}).misto || '' };
        if (s.date || s.place) { o.get(r[0]).marriages[r[1]] = { ...s, date: normalizujDatum(s.date) || '' }; o.get(r[1]).marriages[r[0]] = { ...s, date: normalizujDatum(s.date) || '' }; } }
    }
    return [...o.values()];
  }
  // → { puvod, lide, koren, fotky } ; chyba = výjimka se srozumitelným textem
  function rozpoznej(buf) {
    const text = (typeof buf === 'string' ? buf : dekoduj(buf)).replace(/^\ufeff/, ''), t = text.trim();
    if (/^[[{]/.test(t)) {
      let d; try { d = JSON.parse(t); } catch (e) { throw new Error('Soubor JSON je poškozený'); }
      if (Array.isArray(d)) { if (d.length && !d.some(p => p && (p.firstName !== undefined || p.lastName !== undefined || p.name !== undefined))) throw new Error('V souboru nejsou osoby rodokmenu'); return { puvod: 'Heritage', lide: normalizuj(d) }; }
      if (Array.isArray(d.people)) return { puvod: 'Heritage', lide: normalizuj(d.people), koren: d.pivot || null, fotky: d.fotky || {} };
      if (Array.isArray(d.osoby)) return { puvod: 'Stavitel rodokmenu', lide: normalizuj(zeStavitele(d)), koren: d.ego || null };
      throw new Error('V souboru nejsou osoby rodokmenu');
    }
    if (/^\s*0\s+HEAD/m.test(t) || /^\s*0\s+@[^@]+@\s+INDI/m.test(t)) {
      const l = gedcomNaOsoby(rozeberGedcom(text));
      if (!l.length) throw new Error('V souboru GEDCOM nejsou žádné osoby');
      return { puvod: 'GEDCOM', lide: normalizuj(l) };
    }
    throw new Error('Soubor není záloha rodokmenu ani GEDCOM');
  }
  const zaloha = (lide, koren, fotky) => JSON.stringify({ format: 'heritage', verze: 4, ulozeno: new Date().toISOString(), pivot: koren || null, people: lide, fotky: fotky || {} }, null, 1);
  // nová id, aby šel druhý rodokmen přidat k současnému
  function precisluj(lide, fotky) {
    const n = new Map(lide.map(p => [p.id, noveId()])), pr = id => n.get(id) || id;
    return { mapa: n, fotky: Object.fromEntries(Object.entries(fotky || {}).map(([k, v]) => [pr(k), v])),
      lide: lide.map(p => ({ ...p, id: pr(p.id), parents: p.parents.map(pr), partners: p.partners.map(pr), marriages: Object.fromEntries(Object.entries(p.marriages).map(([k, v]) => [pr(k), v])) })) };
  }
  function csv(lide) {
    const R = rejstrik(lide), c = s => { s = String(s ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const hl = ['Příjmení', 'Jméno', 'Rodné příjmení', 'Pohlaví', 'Narození', 'Místo narození', 'Úmrtí', 'Místo úmrtí', 'Povolání', 'Bydliště', 'Otec', 'Matka', 'Partneři', 'Děti', 'Poznámky', 'Zdroje'].map(T);
    const r = lide.map(p => { const s = sloty(R, p.id); return [p.lastName, p.firstName, p.birthSurname, { male: 'M', female: T('Ž') }[p.gender] || '', datumHezky(p.birthDate), p.birthPlace, datumHezky(p.deathDate) || (p.deceased ? '†' : ''), p.deathPlace, p.occupation, p.address,
      s.otec ? jmeno(R.get(s.otec)) : '', s.matka ? jmeno(R.get(s.matka)) : '', R.partneri(p.id).map(x => jmeno(R.get(x))).join(', '), R.deti(p.id).map(x => jmeno(R.get(x))).join(', '), p.notes, p.sources]; });
    return '\ufeff' + [hl, ...r].map(x => x.map(c).join(';')).join('\r\n') + '\r\n';
  }

  const api = { noveId, parsujDatum, normalizujDatum, datumHezky, rokHezky, rok, meze, jisteDriv, vek, dnesIso, prazdnaOsoba, jmeno, zemrel, nejspisZije, leta, normalizuj, rejstrik, sloty, rodiny, klicRodiny,
    nazevVztahu, vztah, vyber, rozlozStrom, rozlozMotyl, vyvod, pruhy, kotvaRodiny, srovnej, kontrola, oprav, sluc, statistika, vyroci,
    datumDoGedcomu, datumZGedcomu, gedcomText, rozeberGedcom, gedcomNaOsoby, dekoduj, rozpoznej, zaloha, precisluj, csv, MEZERA_P };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.HERITAGE = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
