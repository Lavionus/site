/* ============================================================
   vyuctovani_najmu/banka.js – výpis z banky v CSV bez DOM.
   dekoduj → rozeber → najdiHlavicku → pohyby → sparuj.
   Banky se nejmenují: sloupce se poznají podle názvů, a když ne,
   přiřadí je člověk. Nic se nikam neposílá a z výpisu se uloží jen
   platby, které se přiřadí nájemníkovi.
   ============================================================ */
(function (koren) {
  'use strict';
  const J = typeof module !== 'undefined' && module.exports ? require('./jadro.js') : koren.VYUCTOVANI;

  /* ---------- kódování ---------- */
  const KODOVANI = { 'utf-8': 'UTF-8', 'windows-1250': 'Windows-1250', 'iso-8859-2': 'ISO 8859-2', 'utf-16le': 'UTF-16' };
  function dekoduj(bajty, vynutit) {
    const b = bajty instanceof Uint8Array ? bajty : new Uint8Array(bajty), cti = (k, prisne) => new TextDecoder(k, { fatal: !!prisne }).decode(b).replace(/^\ufeff/, '');
    if (vynutit && KODOVANI[vynutit]) return { text: cti(vynutit), kodovani: vynutit };
    if (b[0] === 0xFF && b[1] === 0xFE) return { text: cti('utf-16le'), kodovani: 'utf-16le' };
    if (b[0] === 0xFE && b[1] === 0xFF) return { text: cti('utf-16be'), kodovani: 'utf-16le' };
    try { return { text: cti('utf-8', true), kodovani: 'utf-8' }; } catch (x) { /* není UTF-8 */ }
    // š, ť, ž leží ve Windows-1250 v pásmu 0x80–0x9F, které ISO 8859-2 pro písmena nepoužívá
    let pasmo = 0, iso = 0;
    for (const x of b) { if (x >= 0x80 && x <= 0x9F) pasmo++; else if (x === 0xB9 || x === 0xBE || x === 0xBB || x === 0xA9 || x === 0xAE) iso++; }
    const k = !pasmo && iso ? 'iso-8859-2' : 'windows-1250';
    return { text: cti(k), kodovani: k };
  }

  /* ---------- CSV ---------- */
  function rozeberS(text, odd) {
    const radky = []; let r = [], pole = '', uv = false, cislo = 1, zacatek = 1;
    const konec = () => { r.push(pole.trim()); r.cislo = zacatek; radky.push(r); r = []; pole = ''; };   // cislo = řádek v souboru, ať se dá chyba dohledat
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '\n' || c === '\r' && text[i + 1] !== '\n') cislo++;
      if (uv) { if (c === '"') { if (text[i + 1] === '"') { pole += '"'; i++; } else uv = false; } else pole += c; }
      else if (c === '"' && !pole.trim()) { uv = true; pole = ''; }
      else if (c === odd) { r.push(pole.trim()); pole = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') { i++; cislo++; } konec(); zacatek = cislo; }
      else pole += c;
    }
    if (pole || r.length) konec();
    return radky.filter(x => x.some(Boolean));
  }
  const ODDELOVACE = { ';': 'středník', ',': 'čárka', '\t': 'tabulátor', '|': 'svislítko' };
  /** Oddělovač: ten, u kterého se najde nejlepší záhlaví, jinak nejvíc sloupců ve většině řádků. */
  function rozeber(text, odd) {
    if (ODDELOVACE[odd]) return { oddelovac: odd, radky: rozeberS(text, odd) };
    let nej = null;
    for (const o of Object.keys(ODDELOVACE)) {
      const radky = rozeberS(text, o), h = najdiHlavicku(radky), poc = {};
      for (const r of radky.slice(0, 200)) if (r.length > 1) poc[r.length] = (poc[r.length] || 0) + 1;
      const [sl, kolik] = Object.entries(poc).sort((a, b) => b[1] - a[1])[0] || [1, 0], skore = (h.radek >= 0 ? 1000 * Object.keys(h.mapa).length : 0) + kolik * Math.min(12, +sl);
      if (!nej || skore > nej.skore) nej = { oddelovac: o, radky, skore };
    }
    return { oddelovac: nej.oddelovac, radky: nej.radky };
  }

  /* ---------- sloupce ---------- */
  const POLE = {
    datum: 'Datum', castka: 'Částka', prijem: 'Příchozí částka (zvlášť)', vydaj: 'Odchozí částka (zvlášť)', smer: 'Směr platby', vs: 'Variabilní symbol', ucet: 'Účet plátce',
    kodBanky: 'Kód banky plátce', nazev: 'Jméno plátce', zprava: 'Zpráva', id: 'Číslo pohybu', mena: 'Měna'
  };
  const holy = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  /* pořadí = přednost; hledá se celý název sloupce, pak začátek (hvězdička) */
  const NAZVY = {
    datum: ['datum zauctovani', 'datum zauctovani transakce', 'datum pohybu', 'datum provedeni', 'datum uskutecneni transakce', 'datum transakce', 'datum platby', 'datum', 'datum odepsani', 'datum pripsani', 'datum splatnosti', 'splatnost', 'zauctovano', 'odeslano', 'datum zpracovani', 'datum valuty', 'booking date', 'transaction date', 'date', 'datum*'],
    castka: ['castka v mene uctu', 'zauctovana castka', 'castka v czk', 'castka', 'objem', 'castka platby', 'castka pohybu', 'castka transakce', 'amount', 'objem v czk'],
    prijem: ['prijem', 'prijmy', 'pripsano', 'prichozi', 'prichozi castka', 'kredit', 'credit'], vydaj: ['vydaj', 'vydaje', 'odepsano', 'odchozi', 'odchozi castka', 'debet', 'debit'],
    smer: ['smer', 'smer platby', 'smer uhrady', 'smer transakce', 'kredit debet', 'debet kredit', 'credit debit', 'dc', 'prichozi odchozi*'],
    vs: ['vs', 'variabilni symbol', 'var symbol', 'variabilni kod', 'variabilni symbol 1', 'variabilni', 'variabilni symbol vs', 'variable symbol'],
    ucet: ['protiucet', 'cislo protiuctu', 'ucet protistrany', 'cislo uctu protistrany', 'protiucet a kod banky', 'cislo protiuctu a kod banky', 'cislo protiuctu kod banky', 'ucet platce', 'cislo uctu platce', 'cislo uctu platce prijemce', 'ucet platce prijemce', 'iban protistrany', 'iban protiuctu', 'counterparty account', 'cislo protiuctu*'],
    kodBanky: ['kod banky protiuctu', 'kod banky protistrany', 'bankovni kod protiuctu', 'kod banky platce prijemce', 'kod banky platce', 'kod banky', 'banka protiuctu', 'banka protistrany', 'bank code'],
    nazev: ['nazev protiuctu', 'nazev protistrany', 'jmeno protistrany', 'nazev uctu protistrany', 'nazev uctu platce', 'jmeno platce', 'nazev platce', 'platce prijemce', 'platce', 'protistrana', 'nazev uctu', 'jmeno', 'counterparty name'],
    zprava: ['zprava pro prijemce', 'zprava prijemci', 'popis pro prijemce', 'av pole 1', 'zprava', 'poznamka', 'popis', 'popis transakce', 'popis pohybu', 'informace k platbe', 'message', 'description'],
    id: ['id pohybu', 'id operace', 'id transakce', 'id platby', 'cislo pohybu', 'cislo transakce', 'cislo operace', 'identifikace transakce', 'identifikator transakce', 'referencni cislo', 'referencni cislo transakce', 'reference banky', 'bankovni reference', 'transaction id'],
    mena: ['mena uctu', 'mena', 'mena castky', 'currency']
  };
  function mapaSloupcu(zahlavi) {
    const h = zahlavi.map(holy), pouzite = new Set(), m = {};
    for (const [pole, nazvy] of Object.entries(NAZVY)) {
      for (const n of nazvy) {
        const i = h.findIndex((x, k) => !pouzite.has(k) && x && (n.endsWith('*') ? x.startsWith(n.slice(0, -1)) : x === n));
        if (i >= 0) { m[pole] = i; pouzite.add(i); break; }
      }
    }
    return m;
  }
  const uplna = m => m.datum != null && (m.castka != null || m.prijem != null);
  function najdiHlavicku(radky) {
    let nej = { radek: -1, mapa: {}, n: 0 };
    radky.slice(0, 60).forEach((r, i) => { if (r.length < 2) return; const m = mapaSloupcu(r), n = Object.keys(m).length; if (uplna(m) && n > nej.n) nej = { radek: i, mapa: m, n }; });
    return { radek: nej.radek, mapa: nej.mapa };
  }

  /** Soubor bez názvů sloupců: první řádek už je pohyb (datum i částka). Číslo řádku s názvy je pak -1. */
  function bezHlavicky(radky) {
    const r = radky[0] || [];
    return r.length > 2 && datumy(r).some(Boolean) && r.some(x => /[.,]\d{2}$/.test(x) && !datumy([x])[0] && castky([x])[0] != null);
  }

  /* ---------- hodnoty ---------- */
  function datumy(hodnoty) {
    // 03/04/2026: den/měsíc, ledaže sloupec sám dokáže opak
    const lom = hodnoty.map(x => /^(\d{1,2})\/(\d{1,2})\/\d{2,4}/.exec(x)).filter(Boolean), americky = lom.some(m => +m[2] > 12) && !lom.some(m => +m[1] > 12);
    const iso = (y, m, d) => { const s = (y < 100 ? 2000 + y : y) + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); return J.jeDatum(s) ? s : ''; };
    return hodnoty.map(x => {
      let m;
      if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(x)) || (m = /^(20\d\d)(\d\d)(\d\d)$/.exec(x))) return iso(+m[1], +m[2], +m[3]);
      if ((m = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4}|\d\d)(?!\d)/.exec(x))) return iso(+m[3], +m[2], +m[1]);
      if ((m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d\d)(?!\d)/.exec(x))) return americky ? iso(+m[3], +m[1], +m[2]) : iso(+m[3], +m[2], +m[1]);
      return '';
    });
  }
  /** Částky sloupce → haléře nebo null; desetinný znak se určí z celého sloupce. */
  function castky(hodnoty) {
    const cist = hodnoty.map(x => String(x || '').replace(/[\s\u00a0\u202f'’]/g, '').replace(/[−–]/g, '-').replace(/(czk|kč|kc)/i, ''));
    let carka = 0, tecka = 0;
    for (const x of cist) {
      const c = x.lastIndexOf(','), t = x.lastIndexOf('.');
      if (c >= 0 && t >= 0) { if (c > t) carka += 3; else tecka += 3; }
      else if (/,\d{1,2}-?$/.test(x)) carka++; else if (/\.\d{1,2}-?$/.test(x)) tecka++;
      else if (/,\d{3}-?$/.test(x)) tecka += .1; else if (/\.\d{3}-?$/.test(x)) carka += .1;
    }
    const des = tecka > carka ? '.' : ',';
    return cist.map(x => {
      let s = x, zn = 1;
      if (/^\(.*\)$/.test(s)) { zn = -1; s = s.slice(1, -1); }
      if (/-$/.test(s)) { zn = -1; s = s.slice(0, -1); }
      if (/^[-+]/.test(s)) { if (s[0] === '-') zn = -zn; s = s.slice(1); }
      s = s.replace(des === ',' ? /\./g : /,/g, '').replace(des, '.');
      const m = /^(\d+)(?:\.(\d*))?$/.exec(s);
      if (!m) return null;
      const d = (m[2] || '').padEnd(3, '0'); if (/[1-9]/.test(d.slice(2))) return null;       // víc než dvě desetinná místa není částka
      return zn * (+m[1] * 100 + +d.slice(0, 2)) || 0;
    });
  }
  const jenVs = s => { const d = String(s || '').replace(/\s/g, '').replace(/^\D+/, ''); return /^\d{1,10}$/.test(d) ? d.replace(/^0+/, '') : ''; };
  /** VS napsaný ve zprávě („VS: 123“, „/VS123“) – jen když je tam výslovně a jen jeden. */
  function vsZeZpravy(s) { const m = [...String(s || '').matchAll(/(?:^|[^a-z0-9])v\.?\s?s\.?\s*[:=#/.]?\s*0*(\d{1,10})(?!\d)/gi)].map(x => x[1]); return new Set(m).size === 1 ? m[0] : ''; }
  /** Účet v jednotném tvaru „předčíslí-číslo/banka“ bez úvodních nul; IBAN CZ se převede. */
  function ucetKlic(s, banka) {
    let t = String(s || '').replace(/[\s'"]/g, '').toUpperCase();
    const ib = /^CZ\d\d(\d{4})(\d{6})(\d{10})$/.exec(t);
    if (ib) return (+ib[2] ? +ib[2] + '-' : '') + ib[3].replace(/^0+/, '') + '/' + ib[1];
    if (!t.includes('/') && banka && /^\d{1,4}$/.test(String(banka).trim())) t += '/' + String(banka).trim().padStart(4, '0');
    if (/^[-\/0]*$/.test(t)) return '';                                                       // „-“ a „/“ místo účtu
    const m = /^(?:(\d{1,6})-)?(\d{1,10})\/(\d{4})$/.exec(t) || /^(\d{6})(\d{10})\/(\d{4})$/.exec(t);
    return m ? (+(m[1] || 0) ? +m[1] + '-' : '') + m[2].replace(/^0+/, '') + '/' + m[3] : t.replace(/^0+/, '');
  }

  const denKc = otisk => String(otisk || '').split('|').slice(0, 2).join('|');
  /** Řádky výpisu pod záhlavím → pohyby. Otisk je u stejného výpisu vždy stejný, dvě shodné platby téhož dne se rozliší pořadím. */
  function pohyby(radky, hl, mapa) {
    const data = radky.slice(hl + 1), sl = k => data.map(r => (mapa[k] == null ? '' : r[mapa[k]] || ''));
    const dat = datumy(sl('datum')), cas = mapa.castka != null ? castky(sl('castka')) : data.map(() => null), pri = mapa.prijem != null ? castky(sl('prijem')) : null, vyd = mapa.vydaj != null ? castky(sl('vydaj')) : null;
    const smer = sl('smer').map(holy), vs = sl('vs'), uc = sl('ucet'), kb = sl('kodBanky'), nz = sl('nazev'), zp = sl('zprava'), id = sl('id'), me = sl('mena'), pocty = {}, out = [];
    const neprazdne = id.filter(Boolean);
    if (new Set(neprazdne).size < neprazdne.length * .5) id.fill('');                       // sloupec, který se pořád opakuje, číslem pohybu není (poplatek ale mívá číslo společné s platbou)
    data.forEach((r, i) => {
      let c = cas[i];
      if (c == null && pri) { const a = pri[i], b = vyd ? vyd[i] : null; c = a ? Math.abs(a) : b ? -Math.abs(b) : a != null ? a : null; }
      if (c > 0 && /^(odch|deb|vyd|odeps|d$|dbit)/.test(smer[i])) c = -c;
      if (!dat[i] || c == null) { if (r.filter(Boolean).length > 2) out.push({ radek: hl + 1 + i, cislo: r.cislo || hl + 2 + i, chyba: !dat[i] ? 'nečitelné datum' : 'nečitelná částka', datum: dat[i], castka: c, vs: '', ucet: '', nazev: nz[i], zprava: zp[i], id: '', otisk: '' }); return; }
      if (!c) return;
      const v = jenVs(vs[i]), zeZpravy = v ? '' : vsZeZpravy(zp[i]), ucet = ucetKlic(uc[i], kb[i]), zakl = [dat[i], c, v || zeZpravy, ucet].join('|');
      pocty[zakl] = (pocty[zakl] || 0) + 1;
      out.push({ radek: hl + 1 + i, cislo: r.cislo || hl + 2 + i, datum: dat[i], castka: c, vs: v || zeZpravy, vsZpravy: !!zeZpravy, ucet, nazev: nz[i], zprava: zp[i], id: id[i], mena: me[i], otisk: zakl + '|' + pocty[zakl] });
    });
    return out;
  }

  /**
   * Komu která platba patří. projekty = všechny domy, aktivni = otevřený.
   * stav: 'vs' (VS sedí, jeden nájemník), 'dotaz' (rozhodne člověk), 'duplicita', 'odchozi', 'nic' (bez vodítka), 'chyba'
   * ucely = {klíč nájemníka: účel} tam, kde je účel jiný než nájem (platba nedoplatku z doručeného vyúčtování).
   * Číslo pohybu samo nestačí: poplatek ho může mít společný s platbou a některé banky číslují každý výpis od jedničky.
   */
  function sparuj(list, projekty, aktivni) {
    const lide = [], znam = { id: new Map(), otisk: new Map() }, rucni = [];
    for (const p of projekty) {
      for (const n of p.najmy) if (n.druh !== 'vlastnik') lide.push({ p, n, klic: p.id + '|' + n.id, vs: jenVs(n.vs), ucty: new Set([n.ucet, ...(n.ucty || [])].filter(Boolean).map(x => ucetKlic(x))) });
      for (const x of p.evidence.pohyby) { if (x.bankaId) znam.id.set(x.bankaId, [...(znam.id.get(x.bankaId) || []), { p, kc: x.otisk ? denKc(x.otisk) : '' }]); if (x.otisk) znam.otisk.set(x.otisk, { p, id: x.bankaId }); else if (!x.bankaId && J.jeDatum(x.datum)) rucni.push({ klic: p.id + '|' + x.najemId, castka: J.hal(x.castka), den: J.den(x.datum) }); }
    }
    const vObdobi = (l, d) => d >= l.p.obdobi.od && d <= l.p.obdobi.do, vNajmu = (l, d) => (!l.n.od || d >= J.pridejDny(l.n.od, -31)) && (!l.n.do || d <= J.pridejDny(l.n.do, 31));
    const cisla = new Set(list.map(r => r.id).filter(Boolean)), dluh = new Map();
    /** Kolik nájemník ještě dluží z doručeného vyúčtování (haléře). */
    const nedoplatek = l => {
      if (!J.jeDatum(l.n.doruceno) || l.n.pausal) return 0;
      if (!dluh.has(l.klic)) { const x = J.spocti(l.p).ucty.find(q => q.usek.najem === l.n), q = x && x.vysledek < 0 ? J.ucetNajmu(l.p, l.n, { usek: x.usek, nedoplatek: -x.vysledek }).polozky.find(y => y.kod === 'vyuctovani') : null; dluh.set(l.klic, q ? q.dluh : 0); }
      return dluh.get(l.klic);
    };
    const zuz = (c, fn) => { const x = c.filter(fn); return x.length ? x : c; }, videne = new Set();
    return list.map(r => {
      const o = (stav, duvod, kandidati) => ({ r, stav, duvod, komu: stav === 'vs' ? kandidati[0].klic : '', kandidati: (kandidati || []).map(k => k.klic),
        ucely: Object.fromEntries((kandidati || []).filter(k => r.castka > 0 && nedoplatek(k) === r.castka && r.datum >= k.n.doruceno).map(k => [k.klic, 'vyuctovani'])) });
      if (r.chyba) return o('chyba', r.chyba);
      const tento = r.id + '|' + denKc(r.otisk);
      if (r.id && videne.has(tento)) return o('duplicita', 'stejný pohyb je ve výpisu dvakrát');
      if (r.id) videne.add(tento);
      const zn = znam.otisk.get(r.otisk), znId = r.id && (znam.id.get(r.id) || []).find(x => !x.kc || x.kc === denKc(r.otisk)), jiz = znId ? znId.p : zn && (!r.id || !zn.id) ? zn.p : null;
      if (jiz) return o('duplicita', 'už je v evidenci' + (jiz === aktivni ? '' : ' (' + jiz.nazev + ')'));
      if (r.castka < 0) return o('odchozi', 'odchozí platba');
      if (r.mena && !/^(czk|kč|kc)$/i.test(r.mena)) return o('dotaz', 'cizí měna ' + r.mena, r.vs ? lide.filter(l => l.vs === r.vs) : []);
      if (zn && !cisla.has(zn.id)) return o('dotaz', 'stejná platba je v evidenci s jiným číslem pohybu', lide.filter(l => l.vs && l.vs === r.vs));
      if (r.vs) {
        let c = lide.filter(l => l.vs && l.vs === r.vs);
        if (!c.length) { const u = r.ucet ? lide.filter(l => l.ucty.has(r.ucet)) : []; return u.length ? o('dotaz', 'neznámý VS, účet už znáte', zuz(u, l => vObdobi(l, r.datum))) : o('nic', 'neznámý VS'); }
        if (!c.some(l => vObdobi(l, r.datum))) return o('dotaz', 'VS sedí, ale datum je mimo zúčtovací období', zuz(c, l => l.p === aktivni));
        // nedoplatek z vyúčtování minulého období chodí až v novém: částka sedí, ale může to být i nájem, rozhodne člověk
        const stare = c.filter(l => r.castka > 0 && nedoplatek(l) === r.castka && r.datum >= l.n.doruceno);
        c = c.filter(l => vObdobi(l, r.datum));
        c = zuz(c, l => vNajmu(l, r.datum));
        if (stare.length) return o('dotaz', 'částka je stejná jako nedoplatek z vyúčtování (' + [...new Set(stare.map(l => l.p.nazev))].join(', ') + ')', [...new Set([...stare, ...c])]);
        if (new Set(c.map(l => l.p)).size > 1) c = zuz(c, l => l.p === aktivni);
        if (c.length > 1) return o('dotaz', 'stejný VS má víc nájemníků', c);
        if (!vNajmu(c[0], r.datum)) return o('dotaz', 'VS sedí, ale nájem v té době netrval', c);
        // tutéž platbu mohl pronajímatel zapsat ručně, ta otisk z výpisu nemá
        const ru = rucni.filter(x => !x.pouzito && x.klic === c[0].klic && x.castka === r.castka && Math.abs(x.den - J.den(r.datum)) <= 3).sort((a, b) => Math.abs(a.den - J.den(r.datum)) - Math.abs(b.den - J.den(r.datum)))[0];
        if (ru) { ru.pouzito = true; return ru.den === J.den(r.datum) ? o('duplicita', 'už je zapsaná ručně') : o('dotaz', 'stejná částka je zapsaná ručně o pár dní jinde', c); }
        return o('vs', r.vsZpravy ? 'VS ze zprávy' : 'VS sedí', c);
      }
      const u = r.ucet ? zuz(lide.filter(l => l.ucty.has(r.ucet)), l => vObdobi(l, r.datum)) : [];
      if (u.length) return o('dotaz', 'bez VS, účet už znáte', u);
      const jm = lide.filter(l => vObdobi(l, r.datum) && l.n.jmeno && holy(l.n.jmeno).split(' ').filter(x => x.length > 3).some(x => (' ' + holy(r.nazev) + ' ' + holy(r.zprava) + ' ').includes(' ' + x + ' ')));
      if (jm.length) return o('dotaz', 'bez VS, shoduje se jméno', jm);
      return o('nic', 'bez VS');
    });
  }

  /** Zapíše rozhodnutí: [{r, komu:'projekt|nájem', ucel}] → počet; změní jen evidenci a naučené účty. */
  function zapis(vyber, projekty, zdroj) {
    let n = 0; const kde = new Set();
    for (const { r, komu, ucel } of vyber) {
      const [pid, nid] = String(komu).split('|'), p = projekty.find(x => x.id === pid), na = p && p.najmy.find(x => x.id === nid);
      if (!na || r.chyba) continue;
      p.evidence.pohyby.push(J.novyPohyb({ najemId: nid, datum: r.datum, castka: Math.abs(r.castka) / 100, vs: r.vs, ucet: r.ucet, nazev: String(r.nazev || '').slice(0, 80), zprava: String(r.zprava || '').slice(0, 140), ucel: r.castka < 0 ? 'vraceno' : ucel || 'najem', otisk: r.otisk, bankaId: String(r.id || '').slice(0, 60), zdroj: String(zdroj || '').slice(0, 80) }));
      if (r.ucet && !na.ucty.includes(r.ucet) && na.ucty.length < 12) na.ucty.push(r.ucet);
      n++; kde.add(p);
    }
    for (const p of kde) p.evidence.pohyby.sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
    return { n, projekty: [...kde] };
  }

  /** Smyšlený výpis k ukázce: platby z ukázky (nesmí se zdvojit), nové a nejasné. */
  function ukazkaVypis(p) {
    const f = d => d.split('-').reverse().join('.'), k = h => (h / 100).toFixed(2).replace('.', ','), r = [['Datum zaúčtování', 'Částka', 'Měna', 'Protiúčet', 'Kód banky', 'Název protiúčtu', 'VS', 'Zpráva pro příjemce', 'ID pohybu']];
    p.evidence.pohyby.filter(x => x.datum >= '2026-11-01' && x.zdroj === 'ukázka').forEach((x, i) => r.push([f(x.datum), k(J.hal(x.castka)), 'CZK', '1000000' + i, '0800', x.nazev, x.vs, 'Nájem', 'U' + (100 + i)]));
    const l = p.evidence.pohyby.filter(x => x.najemId === 'n1').pop();
    if (l) r.push(['30.12.2026', k(J.hal(l.castka)), 'CZK', '10000009', '0800', l.nazev, l.vs, 'Nájem leden', 'U200']);
    r.push(['18.09.2026', '5000,00', 'CZK', '2000001', '2010', 'Tomáš Příklad', '2026002', 'Splátka dluhu za červen', 'U201'], ['20.10.2026', '4000,00', 'CZK', '2000001', '2010', 'Tomáš Příklad', '', 'Další splátka', 'U202'],
      ['12.12.2026', '-3184,50', 'CZK', '3000003', '0100', 'Elektřina Vzorov', '778899', 'Společné prostory', 'U203'], ['15.12.2026', '1200,00', 'CZK', '4000004', '0300', 'Bazar Vzorov', '555', 'Prodej kola', 'U204']);
    return '\ufeff' + r.map(x => x.join(';')).join('\r\n') + '\r\n';
  }

  const api = { KODOVANI, ODDELOVACE, POLE, dekoduj, rozeber, mapaSloupcu, najdiHlavicku, bezHlavicky, uplna, datumy, castky, vsZeZpravy, ucetKlic, pohyby, sparuj, zapis, ukazkaVypis, holy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else koren.VYUCTOVANI_BANKA = api;
})(typeof window !== 'undefined' ? window : globalThis);
