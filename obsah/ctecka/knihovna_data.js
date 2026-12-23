/* Čtečka knih – data knihovny bez UI (window.KNIH_DATA): IndexedDB, uložení převedené knihy, pokrok,
   série, knihy z webu (moje_knihy/seznam.json v kořeni webu, generuje tools/vlastni_knihy.py), záloha celé knihovny do ZIP, čtenářský deník.
   IndexedDB webapp_ctecka_knih: „meta“ = údaje o knize (+ obalkaBlob), „obsah“ = {id, md: {soubor: text}, obrazky: {jméno: Blob}}.
   localStorage: webapp_ctecka_knih (nastavení knihovny), webapp_ctecka_knih_<id> (+ _poznamky) = stav čtečky,
   webapp_ctecka_rychlost = moje rychlost čtení společná pro všechny knihy (píše ctecka.js). */
(function (koren) {
  'use strict';
  const J = koren.KRONIKY_JADRO, P = koren.CTECKA_PREVOD;
  const KLIC = 'webapp_ctecka_knih', klicKnihy = id => KLIC + '_' + id;
  const WEB = '../moje_knihy/';   // složka v kořeni webu – co se do ní nakopíruje, to po nahrání nabídne čtečka
  const cti = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } };

  /* ---------- IndexedDB ---------- */
  let dbSlib = null;
  const db = () => dbSlib || (dbSlib = new Promise((ok, ko) => {
    const r = indexedDB.open('webapp_ctecka_knih', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('obsah', { keyPath: 'id' }); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  }));
  const tx = async (store, rezim, fn) => {
    const d = await db();
    return new Promise((ok, ko) => {
      const t = d.transaction(store, rezim), r = fn(t.objectStore(store));
      t.oncomplete = () => ok(r && r.result);
      t.onerror = t.onabort = () => ko(t.error);
    });
  };
  const vsechnyMeta = () => tx('meta', 'readonly', s => s.getAll());
  const metaKnihy = id => tx('meta', 'readonly', s => s.get(id));
  const obsahKnihy = id => tx('obsah', 'readonly', s => s.get(id));
  const ulozMeta = m => tx('meta', 'readwrite', s => s.put(m));
  const ulozObsah = o => tx('obsah', 'readwrite', s => s.put(o));
  async function smazKnihu(id) {
    await tx('meta', 'readwrite', s => s.delete(id));
    await tx('obsah', 'readwrite', s => s.delete(id));
    [klicKnihy(id), klicKnihy(id) + '_poznamky'].forEach(k => localStorage.removeItem(k));
  }
  const noveId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const slug = t => J.normalizuj(String(t || '')).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const slovMd = md => J.rozeber(md).reduce((s, b) => s + J.slov(b.text), 0);

  // Jména souborů kapitol podle názvu (ne pořadí) – pozice čtení a záložky přežijí vložení kapitoly v nové verzi knihy.
  function kapitolySeJmeny(kapitoly) {
    const pouzite = new Set(), md = {};
    const seznam = kapitoly.map(c => {
      const zaklad = slug(c.nazev) || 'kapitola';
      let s = zaklad, n = 2;
      while (pouzite.has(s)) s = zaklad + '-' + n++;
      pouzite.add(s);
      md[s + '.md'] = c.md;
      return { soubor: s + '.md', nazev: c.nazev, slov: slovMd(c.md) };
    });
    return { seznam, md };
  }

  // kniha z převodníku (P.nactiSoubor / knihaZWebu) → uložená kniha; puvodni = aktualizace existující (id, pokrok, úpravy zůstanou)
  async function ulozKnihu(k, puvodni = null, navic = {}) {
    const { seznam, md } = kapitolySeJmeny(k.kapitoly);
    const odhad = !k.serie && (P.serieZNazvu(k.nazev) || P.serieZNazvu(String(k.soubor || '').replace(/\.[a-z0-9]+$/i, '')));
    const p = puvodni || {};
    const rucne = p.rucne || {};   // co uživatel upravil ručně, aktualizace z webu nepřepíše
    const meta = {
      ...p,
      id: p.id || noveId(),
      nazev: rucne.nazev ? p.nazev : (k.nazev || '').trim() || 'Bez názvu',
      autor: rucne.autor ? p.autor : (k.autor || '').trim(),
      serie: rucne.serie ? p.serie : (k.serie || (odhad && odhad.serie) || ''),
      dil: rucne.serie ? p.dil : (k.serie ? k.dil : odhad ? odhad.dil : null),
      prevod: P.VERZE,   // starší verzi převodu nabídne knihovna převést znovu
      format: k.format, soubor: k.soubor, velikost: k.velikost,
      pridano: p.pridano || Date.now(), otevreno: p.otevreno || 0,
      kapitoly: seznam, slov: seznam.reduce((s, c) => s + c.slov, 0),
      ...(rucne.obalka ? {} : { obalka: k.obalka || null, obalkaBlob: k.obalka ? k.obrazky[k.obalka] : null }),
      ...navic,
    };
    await ulozObsah({ id: meta.id, md, obrazky: k.obrazky || {} });
    await ulozMeta(meta);
    return meta;
  }

  /* ---------- nový převod téže knihy: pozice, záložky a poznámky se najdou podle textu ---------- */
  // Text se porovnává jen po písmenech (bez mezer, číslic a znamének): jiné rozdělení na kapitoly a odstavce,
  // spojené verše ani čísla poznámek nevadí. Kniha = jeden dlouhý řetězec písmen, místo = pořadí písmene v něm.
  const PISMENO = /\p{L}/u;
  function retezecKnihy(kapitoly, md) {
    const useky = [];   // {soubor, blok, od (pořadí prvního písmene), text, slov (slova před odstavcem v kapitole)}
    let pis = '';
    for (const c of kapitoly) {
      let slov = 0;
      J.rozeber(md[c.soubor] || '').forEach((b, blok) => {
        useky.push({ soubor: c.soubor, blok, od: pis.length, text: b.text, slov });
        for (const z of J.normalizuj(b.text)) if (PISMENO.test(z)) pis += z;
        slov += J.slov(b.text);
      });
    }
    return { useky, pis };
  }
  const pismenDo = (text, znak) => { let n = 0; for (const z of text.slice(0, znak)) if (PISMENO.test(z)) n++; return n; };
  // pořadí písmene → {úsek, znak}; konec = pozice za písmenem (konec zvýraznění)
  function mistoPismene(r, n, konec = false) {
    let lo = 0, hi = r.useky.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (r.useky[m].od <= n) lo = m; else hi = m - 1; }
    const u = r.useky[lo];
    let zbyva = n - u.od, i = 0;
    for (const z of u.text) { if (PISMENO.test(z) && zbyva-- === 0) return { u, znak: konec ? i + z.length : i }; i += z.length; }
    return { u, znak: 0 };
  }
  function hledejMisto(stary, novy, od) {
    const cekam = od / Math.max(1, stary.pis.length) * novy.pis.length;
    for (const n of [80, 40, 20, 12]) {
      const kus = stary.pis.slice(od, od + n);
      if (kus.length < Math.min(n, 12)) continue;
      let nej = -1;
      for (let p = novy.pis.indexOf(kus); p >= 0; p = novy.pis.indexOf(kus, p + 1)) if (nej < 0 || Math.abs(p - cekam) < Math.abs(nej - cekam)) nej = p;
      if (nej >= 0) return nej;
    }
    return -1;
  }
  // stare, nove = {kapitoly, md} → počet záložek a zvýraznění, které se v novém textu nenašly (zůstanou v seznamu)
  function prenesCteni(id, stare, nove) {
    const s = stavKnihy(id), d = cti(klicKnihy(id) + '_poznamky');
    const A = retezecKnihy(stare.kapitoly, stare.md), B = retezecKnihy(nove.kapitoly, nove.md);
    const usek = new Map(A.useky.map(u => [u.soubor + '|' + u.blok, u]));
    if (!A.pis || !B.pis) return 0;
    const najdi = (soubor, blok, znak) => { const u = usek.get(soubor + '|' + blok); return u ? { u, n: hledejMisto(A, B, Math.min(A.pis.length - 1, u.od + pismenDo(u.text, znak))) } : { n: -1 }; };
    const priblizne = u => mistoPismene(B, Math.round((u ? u.od : 0) / A.pis.length * (B.pis.length - 1))).u;
    let ztraceno = 0;
    const p = s.pozice && s.pozice.kniha;
    if (p) {
      const kap = stare.kapitoly.findIndex(c => c.soubor === p.soubor), posledni = nove.kapitoly[nove.kapitoly.length - 1];
      const doctena = kap === stare.kapitoly.length - 1 && (p.slov || 0) >= stare.kapitoly[kap].slov;
      if (doctena) s.pozice.kniha = { soubor: posledni.soubor, blok: Math.max(0, B.useky.filter(u => u.soubor === posledni.soubor).length - 1), slov: posledni.slov };
      else if (kap >= 0) {
        const m = najdi(p.soubor, p.blok, 0), u = m.n >= 0 ? mistoPismene(B, m.n).u : priblizne(m.u);
        s.pozice.kniha = { soubor: u.soubor, blok: u.blok, slov: u.slov };
      }
      // přečtené kapitoly: stejně pojmenované zůstanou, přejmenované a sloučené podle toho, kde čtenář je
      const prec = (s.precteno && s.precteno.kniha) || {}, kde = nove.kapitoly.findIndex(c => c.soubor === s.pozice.kniha.soubor), znam = new Set(stare.kapitoly.map(c => c.soubor));
      s.precteno = { ...s.precteno, kniha: Object.fromEntries(nove.kapitoly.filter((c, i) => znam.has(c.soubor) ? prec[c.soubor] : i < kde || doctena).map(c => [c.soubor, true])) };
    }
    const zv = z => {
      const m = najdi(z.soubor, z.blok, z.od || 0);
      const pismen = pismenDo(z.text || '', Infinity);
      if (m.n < 0 || !pismen) { ztraceno++; const u = priblizne(m.u); return { ...z, soubor: u.soubor, blok: u.blok }; }
      const a = mistoPismene(B, m.n), b = mistoPismene(B, m.n + pismen - 1, true), konec = b.u === a.u ? b.znak : a.u.text.length;
      // koncové znaménko patřilo k výběru („…konec.“)
      const ocas = (z.text.match(/[^\p{L}\p{N}\s]+$/u) || [''])[0], do_ = ocas && a.u.text.startsWith(ocas, konec) ? konec + ocas.length : konec;
      return { ...z, soubor: a.u.soubor, blok: a.u.blok, od: a.znak, do: do_, text: a.u.text.slice(a.znak, do_) };
    };
    const zal = z => {
      const m = najdi(z.soubor, z.blok, z.od || 0), mu = m.n >= 0 ? mistoPismene(B, m.n) : null, w = mu && J.slovoKolem(mu.u.text, mu.znak);
      if (!w) { ztraceno++; const u = priblizne(m.u); return { ...z, soubor: u.soubor, blok: u.blok }; }
      const t = mu.u.text, v = J.vetaKolem(t, w.od);
      return { ...z, soubor: mu.u.soubor, blok: mu.u.blok, od: w.od, do: w.do, slovo: t.slice(w.od, w.do), veta: t.slice(v.od, v.do), vOd: w.od - v.od };
    };
    if (d.zvyrazneni) d.zvyrazneni = d.zvyrazneni.map(zv);
    if (d.zalozky) d.zalozky = d.zalozky.map(zal);
    const moje = ztraceno;
    (d.cizi || []).forEach(c => { c.zvyrazneni = (c.zvyrazneni || []).map(zv); c.zalozky = (c.zalozky || []).map(zal); });
    try {
      if (Object.keys(s).length) localStorage.setItem(klicKnihy(id), JSON.stringify(s));
      if (Object.keys(d).length) localStorage.setItem(klicKnihy(id) + '_poznamky', JSON.stringify(d));
    } catch (e) { /* plné úložiště */ }
    return moje;
  }
  // kniha m převedená znovu z téhož souboru (k z P.nactiSoubor / knihaZWebu) → {meta, ztraceno}
  async function prevedZnovu(m, k, navic = {}) {
    const stary = await obsahKnihy(m.id), stare = { kapitoly: m.kapitoly, md: (stary && stary.md) || {} };
    const { kapitoly, ...rucne } = m.rucne || {};   // ruční úpravy kapitol nový převod nahrazuje
    const nova = await ulozKnihu(k, { ...m, rucne }, navic), { md } = kapitolySeJmeny(k.kapitoly);
    return { meta: nova, ztraceno: prenesCteni(m.id, stare, { kapitoly: nova.kapitoly, md }) };
  }
  const staryPrevod = m => (m.prevod || 1) < P.VERZE;

  /* ---------- rychlost čtení ---------- */
  const KLIC_RYCHLOST = 'webapp_ctecka_rychlost';
  // společná rychlost ze Statistik čtení, jinak nastavení té knihy nebo naposledy čtené, jinak 220 slov za minutu
  function rychlost(m) {
    const z = id => id && (stavKnihy(id).nast || {}).wpm;
    return cti(KLIC_RYCHLOST).wpm || z(m && m.id) || z(cti(KLIC).posledni) || 220;
  }

  /* ---------- pokrok a stav ---------- */
  const stavKnihy = id => cti(klicKnihy(id));
  function pokrok(m, s = stavKnihy(m.id)) {
    const p = s.pozice && s.pozice.kniha;
    if (!p || !m.slov) return 0;
    const c = m.kapitoly.findIndex(k => k.soubor === p.soubor);
    if (c < 0) return 0;
    return Math.min(1, (m.kapitoly.slice(0, c).reduce((a, k) => a + k.slov, 0) + (p.slov || 0)) / m.slov);
  }
  // ruční označení (m.docteno true/false) má přednost; bez něj je dočtená kniha přečtená do konce
  const docteno = (m, p = pokrok(m)) => m.docteno === true || (m.docteno !== false && p >= 0.999);
  const kapitolaNaPozici = m => { const p = (stavKnihy(m.id).pozice || {}).kniha; const c = p && m.kapitoly.find(k => k.soubor === p.soubor); return c ? c.nazev : ''; };

  /* ---------- knihy z webu (autorovy rukopisy) ---------- */
  // seznam.json generuje tools/vlastni_knihy.py; null = web nedostupný (offline)
  async function seznamWeb(limitMs = 6000) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), limitMs);
    try {
      const r = await fetch(WEB + 'seznam.json?t=' + Date.now(), { signal: ac.signal, cache: 'no-cache' });
      if (!r.ok) return r.status === 404 ? [] : null;
      return (await r.json()).knihy || [];
    } catch (e) { return null; } finally { clearTimeout(t); }
  }
  const jmenoSouboru = f => f.split('/').pop().replace(/\.md$/i, '').replace(/^\d+[_\s.-]*/, '').replace(/[_-]+/g, ' ').trim();
  async function knihaZWebu(pol) {
    const nacti = async (f, typ) => {
      const r = await fetch(WEB + f.split('/').map(encodeURIComponent).join('/') + '?h=' + pol.otisk);
      if (!r.ok) throw new Error(`Soubor ${f} na webu chybí (HTTP ${r.status}).`);
      return typ === 'blob' ? r.blob() : P.dekoduj(new Uint8Array(await r.arrayBuffer()));
    };
    // EPUB, MOBI, TXT: stáhnout jako soubor a převést stejně jako soubor ze zařízení
    if (pol.format) {
      const f = pol.soubory[0], k = await P.nactiSoubor(new File([await nacti(f, 'blob')], f.split('/').pop()));
      return { ...k, nazev: k.nazev || pol.nazev, autor: k.autor || pol.autor || '', soubor: pol.id, velikost: k.velikost };
    }
    const texty = await Promise.all(pol.soubory.map(f => nacti(f)));
    const obr = {};
    await Promise.all([...(pol.obrazky || []), ...(pol.obalka ? [pol.obalka] : [])].map(async f => {
      try { const b = await nacti(f, 'blob'); obr[f.split('/').pop()] = new Blob([b], { type: P.typObrazku(f) || b.type }); } catch (e) { /* chybějící obrázek knihu nezastaví */ }
    }));
    // každý soubor = kapitola; bez vlastního nadpisu dostane jméno souboru
    const casti = texty.map((t, i) => {
      t = t.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
      if (pol.soubory.length > 1) t = t.replace(/^---\n[\s\S]*?\n---\n/, '');
      if (pol.soubory.length > 1 && !/^\s*#\s/.test(t)) t = '# ' + jmenoSouboru(pol.soubory[i]) + '\n\n' + t;
      return t;
    });
    const k = P.zMarkdownu(casti.join('\n\n'), pol.soubory[0], obr);
    const obalka = pol.obalka && obr[pol.obalka.split('/').pop()] ? pol.obalka.split('/').pop() : null;
    if (obalka) k.obrazky[obalka] = obr[obalka];
    return { ...k, nazev: pol.nazev || k.nazev, autor: pol.autor || k.autor, serie: pol.serie || '', dil: pol.dil || null,
      obalka, format: 'web', soubor: pol.id, velikost: pol.slov || 0 };
  }
  const webInfo = pol => ({ id: pol.id, otisk: pol.otisk, nazev: pol.nazev });
  const pridejZWebu = async pol => ulozKnihu(await knihaZWebu(pol), null, { web: webInfo(pol) });
  // Položka webu pro napojenou knihu: podle id (= jméno souboru), po přejmenování souboru podle názvu knihy
  // (jen když ta položka ještě není napojená jinam).
  function polozkaWebu(m, seznam, knihy) {
    const pol = seznam.find(x => x.id === m.web.id);
    if (pol) return pol;
    const napojene = new Set(knihy.filter(x => x.web).map(x => x.web.id));
    const nazev = m.web.nazev || m.nazev;
    const kandidati = seznam.filter(x => !napojene.has(x.id) && x.nazev === nazev);
    return kandidati.length === 1 ? kandidati[0] : null;
  }
  // napojené knihy, které se na webu změnily, stáhnout znovu → [názvy aktualizovaných]
  // m.web.chybi = na webu už není (kniha zůstává, jen se neaktualizuje); m.zmenaWeb = rozdíl proti minulé verzi
  async function aktualizujZWebu(knihy, seznam, vsechny = knihy) {
    if (!seznam) seznam = await seznamWeb();
    if (!seznam) return [];
    const hotovo = [];
    for (const m of knihy) {
      if (!m.web) continue;
      const pol = polozkaWebu(m, seznam, vsechny);
      if (!pol) {
        if (!m.web.chybi) { m.web = { ...m.web, chybi: Date.now() }; await ulozMeta(m); }
        continue;
      }
      if (pol.otisk === m.web.otisk && staryPrevod(m)) {   // text stejný, jen lepší převod: potichu, bez značky „nová verze“
        try { Object.assign(m, (await prevedZnovu(m, await knihaZWebu(pol), { web: webInfo(pol) })).meta); } catch (e) { /* zkusí se příště */ }
        continue;
      }
      if (pol.otisk === m.web.otisk && pol.id === m.web.id && !m.web.chybi) continue;
      if (pol.otisk === m.web.otisk) { m.web = webInfo(pol); await ulozMeta(m); continue; }   // jen přejmenovaný soubor
      try {
        const pred = { slov: m.slov, kapitol: m.kapitoly.length, soubory: m.kapitoly.map(c => c.soubor) };
        const nova = await ulozKnihu(await knihaZWebu(pol), m, { web: webInfo(pol), aktualizovano: Date.now() });
        nova.zmenaWeb = { slov: nova.slov - pred.slov, kapitol: nova.kapitoly.length - pred.kapitol };
        preklopPrejmenovane(m.id, pred.soubory, nova.kapitoly.map(c => c.soubor));
        await ulozMeta(nova);
        Object.assign(m, nova);
        hotovo.push(m.nazev);
      } catch (e) { /* zkusí se příště */ }
    }
    return hotovo;
  }
  // kniha z webu změněná od posledního otevření (značka „nová verze“ na kartě)
  const novaVerze = m => !!(m.web && m.aktualizovano && m.aktualizovano > (m.otevreno || 0));

  /* ---------- záloha celé knihovny (ZIP bez komprese) ---------- */
  // ZIP se skládá z Blobů: v paměti je vždy jen jeden soubor (kvůli CRC), ne celá knihovna –
  // stovky knih s obrázky by na iPadu jinak shodily kartu.
  let CRC;
  function crc32(u8, c = -1) {
    if (!CRC) {
      CRC = new Int32Array(256);
      for (let n = 0; n < 256; n++) { let x = n; for (let k = 0; k < 8; k++) x = x & 1 ? 0xEDB88320 ^ (x >>> 1) : x >>> 1; CRC[n] = x; }
    }
    for (let i = 0; i < u8.length; i++) c = (c >>> 8) ^ CRC[(c ^ u8[i]) & 255];
    return c;
  }
  // polozky: [{name, data: string | Uint8Array | Blob}] → Blob (ZIP, metoda „uloženo“, jména v UTF-8)
  async function zipBlob(polozky) {
    if (polozky.length > 65535) throw new Error('Záloha by měla přes 65 535 souborů – to formát ZIP bez rozšíření neunese.');
    const u16 = n => [n & 255, n >> 8 & 255], u32 = n => [n & 255, n >> 8 & 255, n >> 16 & 255, n >>> 24 & 255];
    const enc = new TextEncoder(), casti = [], adresar = [];
    let off = 0;
    for (const f of polozky) {
      const jm = enc.encode(f.name);
      const d = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const bajty = d instanceof Blob ? new Uint8Array(await d.arrayBuffer()) : d;
      const crc = (crc32(bajty) ^ -1) >>> 0, n = bajty.length;
      const lh = new Uint8Array([80, 75, 3, 4, 20, 0, 0, 8, 0, 0, 0, 0, 0, 0, ...u32(crc), ...u32(n), ...u32(n), ...u16(jm.length), 0, 0]);
      casti.push(lh, jm, d instanceof Blob ? d : bajty);
      adresar.push(new Uint8Array([80, 75, 1, 2, 20, 0, 20, 0, 0, 8, 0, 0, 0, 0, 0, 0, ...u32(crc), ...u32(n), ...u32(n), ...u16(jm.length),
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(off)]), jm);
      off += lh.length + jm.length + n;
      if (off > 0xFFFFFFFF) throw new Error('Záloha je větší než 4 GB – zálohujte po částech (odeberte nejdřív velké knihy).');
    }
    const velAdr = adresar.reduce((s, a) => s + a.length, 0);
    const konec = new Uint8Array([80, 75, 5, 6, 0, 0, 0, 0, ...u16(polozky.length), ...u16(polozky.length), ...u32(velAdr), ...u32(off), 0, 0]);
    return new Blob([...casti, ...adresar, konec], { type: 'application/zip' });
  }
  async function zaloha(prubeh = () => {}) {
    const knihy = await vsechnyMeta(), soubory = [], stavy = {};
    for (const [i, m] of knihy.entries()) {
      prubeh(i, knihy.length, m.nazev);
      const o = await obsahKnihy(m.id) || { md: {}, obrazky: {} };
      soubory.push({ name: `knihy/${m.id}/text.json`, data: JSON.stringify(o.md) });
      for (const [jm, b] of Object.entries(o.obrazky || {})) soubory.push({ name: `knihy/${m.id}/obrazky/${jm}`, data: b });
      if (m.obalkaBlob) soubory.push({ name: `knihy/${m.id}/obalka`, data: m.obalkaBlob });
      stavy[m.id] = { stav: localStorage.getItem(klicKnihy(m.id)), poznamky: localStorage.getItem(klicKnihy(m.id) + '_poznamky') };
    }
    const metaBez = knihy.map(({ obalkaBlob, ...m }) => ({ ...m, obalkaTyp: obalkaBlob ? obalkaBlob.type : null }));
    soubory.unshift({ name: 'knihovna.json', data: JSON.stringify({ format: 'ctecka-knih-zaloha', verze: 1, cas: Date.now(), nast: cti(KLIC), rychlost: cti(KLIC_RYCHLOST), knihy: metaBez, stavy }) });
    prubeh(knihy.length - 1, knihy.length, 'skládám ZIP…');
    return zipBlob(soubory);
  }
  // 1. krok: přečíst zálohu a zjistit, kolik knih už v knihovně je (ZIP se čte po kouscích ze souboru)
  async function prectiZalohu(soubor) {
    const zip = await P.ctiZipBlob(soubor);
    const f = zip.get('knihovna.json');
    const data = f && JSON.parse(new TextDecoder().decode(await f()));
    if (!data || data.format !== 'ctecka-knih-zaloha') throw new Error('Soubor není záloha Čtečky knih.');
    const mam = new Set((await vsechnyMeta()).map(m => m.id));
    return { zip, data, existujici: data.knihy.filter(m => mam.has(m.id)).length };
  }
  // 2. krok: obnovit; prepsat = existující knihy nahradit (jinak přeskočit)
  async function obnovZalohu({ zip, data }, prepsat, prubeh = () => {}) {
    const mam = new Set((await vsechnyMeta()).map(m => m.id));
    let n = 0;
    const vadne = [];
    for (const [i, m] of data.knihy.entries()) {
      prubeh(i, data.knihy.length, m.nazev);
      if (mam.has(m.id) && !prepsat) continue;
      const text = zip.get(`knihy/${m.id}/text.json`);
      if (!text) { vadne.push(m.nazev); continue; }   // poškozená / neúplná záloha: ostatní knihy obnovit
      const md = JSON.parse(new TextDecoder().decode(await text()));
      const obrazky = {}, predpona = `knihy/${m.id}/obrazky/`;
      for (const [jm, f] of zip) if (jm.startsWith(predpona)) obrazky[jm.slice(predpona.length)] = new Blob([await f()], { type: P.typObrazku(jm) || '' });
      const ob = zip.get(`knihy/${m.id}/obalka`);
      const { obalkaTyp, ...meta } = m;
      meta.obalkaBlob = ob ? new Blob([await ob()], { type: obalkaTyp || 'image/jpeg' }) : null;
      await ulozObsah({ id: m.id, md, obrazky });
      await ulozMeta(meta);
      const s = data.stavy[m.id] || {};
      try {
        if (s.stav) localStorage.setItem(klicKnihy(m.id), s.stav);
        if (s.poznamky) localStorage.setItem(klicKnihy(m.id) + '_poznamky', s.poznamky);
      } catch (e) { /* plné úložiště – kniha je obnovená i bez pokroku */ }
      n++;
    }
    try { if (data.rychlost && data.rychlost.wpm && !cti(KLIC_RYCHLOST).wpm) localStorage.setItem(KLIC_RYCHLOST, JSON.stringify(data.rychlost)); } catch (e) { /* plné úložiště */ }
    return { n, vadne };
  }

  /* ---------- úprava kapitol: pozice, záložky a poznámky jdou s textem ---------- */
  // mapa: {starý soubor: {soubor, bloky, slov, smazana?}} – kam se kapitola přesunula (spojení: posun o bloky/slova
  // předchozí kapitoly), u smazané začátek následující zachované kapitoly. Záložky a poznámky ve smazané kapitole zmizí.
  function preklopKapitoly(id, mapa) {
    const s = stavKnihy(id), d = cti(klicKnihy(id) + '_poznamky');
    const p = s.pozice && s.pozice.kniha, c = p && mapa[p.soubor];
    if (c) s.pozice.kniha = c.smazana ? { soubor: c.soubor, blok: c.bloky, slov: c.slov } : { soubor: c.soubor, blok: p.blok + c.bloky, slov: (p.slov || 0) + c.slov };
    if (s.precteno && s.precteno.kniha) for (const f of Object.keys(s.precteno.kniha)) if (mapa[f]) delete s.precteno.kniha[f];
    const preklop = seznam => (seznam || []).filter(x => !(mapa[x.soubor] && mapa[x.soubor].smazana)).map(x => {
      const m = mapa[x.soubor];
      return m ? { ...x, soubor: m.soubor, blok: x.blok + m.bloky } : x;
    });
    const pocet = () => (d.zvyrazneni || []).length + (d.zalozky || []).length, pred = pocet();
    d.zvyrazneni = preklop(d.zvyrazneni); d.zalozky = preklop(d.zalozky);
    const smazano = pred - pocet();
    (d.cizi || []).forEach(c => { c.zvyrazneni = preklop(c.zvyrazneni); c.zalozky = preklop(c.zalozky); });
    try {
      localStorage.setItem(klicKnihy(id), JSON.stringify(s));
      if (Object.keys(d).length) localStorage.setItem(klicKnihy(id) + '_poznamky', JSON.stringify(d));
    } catch (e) { /* plné úložiště */ }
    return smazano;
  }
  // Autor na webu přejmenoval nadpis kapitoly → jiné jméno souboru. Kapitola, která zmizela, a nová na stejném
  // místě (pořadí) jsou tatáž kapitola: pozice, záložky a poznámky přejdou na ni (jinak by čtenář skočil na začátek knihy).
  function preklopPrejmenovane(id, stare, nove) {
    const s = new Set(stare), n = new Set(nove), mapa = {};
    stare.forEach((f, i) => { if (!n.has(f) && nove[i] && !s.has(nove[i])) mapa[f] = { soubor: nove[i], bloky: 0, slov: 0 }; });
    if (Object.keys(mapa).length) preklopKapitoly(id, mapa);
    return mapa;
  }
  // kolik vlastních záložek a poznámek leží v daných kapitolách (varování před smazáním)
  function poznamkyVKapitolach(id, soubory) {
    const d = cti(klicKnihy(id) + '_poznamky'), set = new Set(soubory);
    return [...(d.zvyrazneni || []), ...(d.zalozky || [])].filter(x => set.has(x.soubor)).length;
  }

  /* ---------- odhad, kdy knihu dočtu ---------- */
  // průměrný čas čtení za den (s) za posledních 14 dní napříč knihovnou – ze stavů čtečky (dny: {YYYY-MM-DD: s})
  function tempoCteni(knihy, ted = Date.now()) {
    let s = 0;
    for (const m of knihy) for (const [den, v] of Object.entries(stavKnihy(m.id).dny || {})) {
      const stari = (ted - new Date(den + 'T12:00')) / 864e5;
      if (stari >= -1 && stari < 14) s += v;
    }
    return s / 14;
  }
  // → počet dní do dočtení (1 = dnes/zítra) nebo null, když tempo neznám (méně než 5 min denně)
  function dniDoKonce(m, podil, tempo) {
    if (!tempo || tempo < 300 || podil >= 0.999) return null;
    return Math.max(1, Math.ceil(m.slov * (1 - podil) / rychlost(m) * 60 / tempo));
  }

  /* ---------- čtenářský deník ---------- */
  const rokData = t => t ? new Date(t).getFullYear() : null;
  // statistiky roku: dočtené knihy, slova, čas čtení (ze stavů čtečky po dnech), dočtené po měsících
  function denik(knihy, rok) {
    const doctene = knihy.filter(m => rokData(m.dokonceno) === rok).sort((a, b) => b.dokonceno - a.dokonceno);
    let cas = 0;
    const casMesice = Array(12).fill(0), knihMesice = Array(12).fill(0);
    for (const m of knihy) {
      for (const [den, s] of Object.entries(stavKnihy(m.id).dny || {})) {
        if (+den.slice(0, 4) !== rok) continue;
        cas += s; casMesice[+den.slice(5, 7) - 1] += s;
      }
    }
    doctene.forEach(m => knihMesice[new Date(m.dokonceno).getMonth()]++);
    const roky = [...new Set([new Date().getFullYear(), ...knihy.map(m => rokData(m.dokonceno)).filter(Boolean)])].sort((a, b) => b - a);
    return { doctene, slov: doctene.reduce((s, m) => s + m.slov, 0), cas, casMesice, knihMesice, roky };
  }

  koren.KNIH_DATA = {
    KLIC, klicKnihy, WEB, cti, vsechnyMeta, metaKnihy, obsahKnihy, ulozMeta, ulozObsah, smazKnihu, ulozKnihu, kapitolySeJmeny,
    slovMd, stavKnihy, pokrok, docteno, kapitolaNaPozici, seznamWeb, knihaZWebu, pridejZWebu, aktualizujZWebu, polozkaWebu, novaVerze,
    prenesCteni, prevedZnovu, staryPrevod, rychlost, KLIC_RYCHLOST,
    zaloha, zipBlob, prectiZalohu, obnovZalohu, preklopKapitoly, preklopPrejmenovane, poznamkyVKapitolach, tempoCteni, dniDoKonce, denik, slug,
  };
})(window);
