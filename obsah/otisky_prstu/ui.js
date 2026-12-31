/* Otisky prstů – ovládání stránky: cvičení, generátor, list, výsledky. Výpočty běží ve 2–4 workerech s frontou; žádané zadání má přednost
   před tím, které se chystá dopředu. Kurz, ACE-V, slepé ověření, kartu a protokol přidává ui_profi.js. */
(function () {
  'use strict';
  const C = OTISKY_CVICENI, K = OTISKY_KRESBA, KU = OTISKY_KURZ, KA = OTISKY_KARTA, $ = id => document.getElementById(id), KLIC = 'webapp_otisky_prstu', ZAKLAD = 'otisky_prstu/';
  const UROVNE = ['', 'lehká', 'střední', 'těžká', 'poškozený prst'], NAZVY = { vzor: 'Vzor', linie: 'Linie', markanty: 'Markanty', porovnani: 'Porovnání', acev: 'Postup ACE-V', karta: 'Karta deseti otisků' }, CVICENI = Object.keys(NAZVY);
  const ZAVERY = { shoda: 'Shoda', vylouceni: 'Vyloučení', nepr: 'Neprůkazné' };
  const preloz = s => window.I18N && I18N.preloz ? I18N.preloz(s) : s;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- uložená data ---------- */
  /* Zápis jde vždy přes uprav(): načte se, co je v úložišti právě teď (mohlo to změnit druhé okno), provede se jedna změna a uloží se.
     Když se uložit nedá, zůstává práce v paměti stránky a člověk to jednou dostane napsané. */
  const uroveneCv = KU.urovne, jeCv = d => typeof d === 'string' && Object.prototype.hasOwnProperty.call(NAZVY, d);
  const cti = () => { let t; try { t = localStorage.getItem(KLIC); } catch (e) { return undefined; } try { return JSON.parse(t); } catch (e) { return null; } };
  let ulozeno = KU.normalizuj(cti()), neulozeno = false;
  function uprav(f) {
    const d = neulozeno ? undefined : cti(); if (d !== undefined) ulozeno = KU.normalizuj(d); f(ulozeno); ulozeno = KU.normalizuj(ulozeno);
    try { localStorage.setItem(KLIC, JSON.stringify(ulozeno)); neulozeno = false; } catch (e) { if (!neulozeno) { neulozeno = true; Dialog.chyba('Výsledky se nedají uložit, úložiště prohlížeče je plné nebo vypnuté. Zůstanou jen do zavření stránky.'); } }
  }

  /* ---------- workery ----------
     g = skupina úkolů jednoho zadání: {prio: 0 žádané / 1 dopředu, dilna: kde vznikl základ (má prst ve schránce), zrus} */
  let cisloZpravy = 0; const fronta = [], dilny = Array.from({ length: Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)) }, () => ({ w: null, u: null }));
  function pust() {
    for (let i = fronta.length; i--;) if (fronta[i].g.zrus) fronta.splice(i, 1)[0].zamitni(new Error('zruseno'));
    // když na práci čeká žádané zadání a dílna ještě počítá zrušené, nečeká se na ni
    if (fronta.some(u => !u.g.prio) && !dilny.some(d => !d.u)) for (const d of dilny) if (d.u && d.u.g.zrus) { const u = d.u; d.u = null; zavri(d); u.zamitni(new Error('zruseno')); }
    dilny.forEach((d, i) => {
      if (d.u) return; let k = -1; fronta.forEach((u, j) => { if (u.doma && u.g.dilna !== undefined && u.g.dilna !== i) return; if (k < 0 || (u.g.prio || 0) < (fronta[k].g.prio || 0)) k = j; }); if (k < 0) return;
      const u = d.u = fronta.splice(k, 1)[0]; if (u.zaklad) u.g.dilna = i; try { if (!d.w) zaloz(d); d.w.postMessage({ id: u.id, co: u.co, z: u.z }); } catch (e) { d.u = null; zavri(d); u.zamitni(e); setTimeout(pust); }
    });
  }
  function zavri(d) { if (d.w) { d.w.onmessage = d.w.onerror = null; d.w.terminate(); d.w = null; } }
  /* spadlou nebo vyčerpanou dílnu nahradí nová a úkol se jednou zopakuje; teprve potom se zadání vzdá */
  function selhala(d, chyba) { const u = d.u; d.u = null; zavri(d); if (u) { if (!u.podruhe && !u.g.zrus) { u.podruhe = true; fronta.unshift(u); } else u.zamitni(new Error(chyba)); } pust(); }
  function zaloz(d) {
    const w = d.w = new Worker(ZAKLAD + 'worker.js');
    w.onmessage = e => { const { id, krok, v, chyba } = e.data; if (!d.u || d.u.id !== id) return; if (krok) { if (d.u.krok) d.u.krok(krok); return; } if (chyba) { selhala(d, chyba); return; } const u = d.u; d.u = null; u.splnit(v); pust(); };
    w.onerror = e => { e.preventDefault(); selhala(d, e.message || 'worker'); };
  }
  function pocitej(co, z, o) { o = o || {}; return new Promise((splnit, zamitni) => { fronta.push({ id: ++cisloZpravy, co, z, splnit, zamitni, krok: o.krok, g: o.g || {}, doma: o.doma, zaklad: o.zaklad }); pust(); }); }
  /* celé zadání: porovnání se skládá z částí počítaných naráz; hlas(hotovo, celkem) hlásí skutečný průběh */
  function vytvor(druh, z, g, hlas) {
    g = g || {}; if (druh === 'karta') return OTISKY_PROFI.karta(z, (co, d, zaklad) => pocitej(co, d, { g, zaklad }), hlas);
    if (druh !== 'porovnani' && druh !== 'acev') return pocitej(druh, z, { g });
    return C.porSoubezne(z, (co, d, doma) => pocitej(co, d, { g, doma, zaklad: co === 'porZaklad' }), hlas).then(u => druh === 'acev' ? { ...u, druh: 'acev' } : u);
  }
  const nahodne = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % 999999 + 1; };

  /* ---------- stav ---------- */
  const S = { rezim: 'vzor', uroven: 1, seed: 1, uloha: null, vys: null, odp: null, zpet: [], znovu: [], nastroj: 'ukonceni', beh: 0 };
  let dalsi = null, ted = null;                     // dopředu připravené zadání {klic, slib, g}; skupina úkolů právě chystaného zadání
  const MODUL = {};                                 // cvičení z ui_profi.js: {prazdna, ukaz, panel, klikA, klikB, vrstva}
  const klic = (r, u, s) => r + '-' + u + '-' + s, okA = new K.Plocha($('cvA'), { klik: klikA, vrstva: vrstvaA }), okB = new K.Plocha($('cvB'), { klik: klikB, vrstva: vrstvaB });
  const prazdna = u => MODUL[u.druh] ? MODUL[u.druh].prazdna(u) : u.druh === 'markanty' ? { zn: [] } : u.druh === 'porovnani' ? { dv: u.kandidati.map(() => []), zaver: u.kandidati.map(() => null), roz: null, kand: 0 } : u.druh === 'linie' ? { C: null, D: null, pocet: '' } : { typ: null };

  function cekani(text, podil) { $('cekani').hidden = text === null; if (text !== null) { $('cekaniText').textContent = text; $('mira').style.width = Math.round(100 * (podil || 0.08)) + '%'; } }
  const cisloDalsi = (r, u) => S.kurz ? KU.vyber(r, u, ulozeno.vysledky, nahodne).s : nahodne();
  function pripravDalsi() { const k = S.rezim + '-' + S.uroven + '-'; if (!jeCv(S.rezim) || (dalsi && dalsi.klic.startsWith(k))) return; if (dalsi) dalsi.g.zrus = true; const s = cisloDalsi(S.rezim, S.uroven), g = { prio: 1 }; dalsi = { klic: k + s, seed: s, g, slib: vytvor(S.rezim, { uroven: S.uroven, seed: s }, g) }; dalsi.slib.catch(() => {}); }
  async function zadani(rezim, uroven, seed, kod) {
    const beh = ++S.beh, vice = ['porovnani', 'acev', 'karta'].includes(rezim); let pred = null; if (ted) ted.zrus = true; if (!kod && dalsi && dalsi.klic.startsWith(rezim + '-' + uroven + '-') && (seed === undefined || dalsi.seed === seed)) { pred = dalsi; dalsi = null; seed = pred.seed; pred.g.prio = 0; } if (seed === undefined) seed = cisloDalsi(rezim, uroven); const g = ted = pred ? pred.g : { prio: 0 };
    Object.assign(S, { rezim, uroven, seed, kod: kod || null, zapeceteno: null, uloha: null, vys: null, odp: null, zpet: [], znovu: [] }); prepni(); okA.nastav(null); okB.nastav(null); $('panel').innerHTML = `<p class="slabe">${vice ? 'Vzniká několik otisků najednou, trvá to pár vteřin. Další zadání už bývá hotové předem.' : 'Zadání se připravuje. První trvá pár vteřin, další už bývá hotové předem.'}</p>`;
    if (!kod && PROFI.zapecetene(rezim, uroven, seed)) { ted = null; cekani(null); adresa(); pust(); PROFI.ukazPecet(uroven, seed); return; }
    cekani(vice ? 'Vznikají prsty a stopa…' : 'Linie dorůstají…', 0.15); adresa(); pust();
    try {
      let u = await (pred ? pred.slib : vytvor(rezim, { uroven, seed }, g, (n, z) => { if (beh === S.beh) cekani(`Vznikají prsty a stopa, hotovo ${n} z ${z}`, n / z); })); if (beh !== S.beh) return; ted = null; if (kod) u = OTISKY_POSTUP.proOverovatele(u, kod);
      S.uloha = u; S.odp = prazdna(u); cekani(null); ukazUlohu(); if (!kod) setTimeout(() => { if (beh === S.beh) pripravDalsi(); }, 400);
    } catch (e) { if (beh !== S.beh || e.message === 'zruseno') return; cekani(null); $('panel').innerHTML = `<p>Zadání se nepodařilo vytvořit. Prohlížeči mohla dojít paměť.</p><div class="radek">${tl('znovuNacti', 'Zkusit znovu', ' hlavni-tl')}</div>`; Dialog.chyba('Výpočet otisku selhal'); console.error(e); }
  }
  function adresa() { const a = '#' + (S.kod ? 'overeni-' + S.kod : jeCv(S.rezim) ? klic(S.rezim, S.uroven, S.seed) : S.rezim); if (location.hash !== a) history.replaceState(null, '', a); }
  function zHashe() { const h = location.hash.slice(1), m = /^(vzor|linie|markanty|porovnani|acev|karta)-([1234])-(\d{1,6})$/.exec(h), o = /^overeni-(\w+)$/.exec(h); if (m && +m[3] && uroveneCv(m[1]).includes(+m[2])) { zadani(m[1], +m[2], +m[3]); return true; } if (o) { PROFI.overeni(o[1]); return true; } if (h === 'zaklady' || h === 'generator' || h === 'kurz' || jeCv(h)) { rezim(h); return true; } return false; }
  function rezim(r) { if (jeCv(r)) { zadani(r, ulozeno.uroven[r]); return; } S.beh++; if (ted) ted.zrus = true; cekani(null); S.rezim = r; S.uloha = null; S.kod = null; prepni(); adresa(); if (r === 'generator') generator(); else if (r === 'kurz') PROFI.kurz(); else OTISKY_VYUKA.ukaz($('clanekTelo'), (co, z) => pocitej(co, z, { g: { prio: 1 } })); }
  function prepni() {
    if (S.upr) { S.upr = 0; for (const o of [okA, okB]) Object.assign(o.uprava, { obratit: false, kontrast: 0 }); }   // úprava barev platí jen pro jedno zadání
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rezim === S.rezim)); $('tlDalsiCv').setAttribute('aria-pressed', S.rezim === 'acev' || S.rezim === 'karta'); const cl = S.rezim === 'zaklady', ku = S.rezim === 'kurz', por = S.rezim === 'porovnani' || S.rezim === 'karta', cv = jeCv(S.rezim);
    $('prac').hidden = cl || ku; $('clanek').hidden = !(cl || ku); $('clanekTelo').hidden = !cl; $('kurzTelo').hidden = !ku; dve(por); $('nadA').textContent = por || S.rezim === 'acev' ? 'Stopa' : 'Otisk'; $('nadB').textContent = S.rezim === 'karta' ? 'Karta' : 'Kontrolní otisk'; for (const [id, co] of [['cvA', $('nadA')], ['cvB', $('nadB')]]) $(id).setAttribute('aria-label', preloz(co.textContent) + '. ' + preloz('Šipky posouvají zaměřovač, mezerník klepne na místo, plus a minus mění přiblížení.')); $('kandidati').innerHTML = ''; $('tlUroven').hidden = $('tlNove').hidden = !cv || !!S.kod; $('tlUroven').innerHTML = `⭐ <span>${UROVNE[S.uroven || 1]}</span> ▾`; if (cl || ku) $('clanek').scrollTop = 0;
  }
  const dve = a => { $('okB').hidden = !a; $('scena').classList.toggle('dve', a); };
  function ukazUlohu() {
    const u = S.uloha; if (MODUL[u.druh]) MODUL[u.druh].ukaz(u); else if (u.druh === 'porovnani') { okA.nastav(u.stopa); okB.nastav(u.kandidati[0].otisk); } else okA.nastav(u.otisk);
    $('cvA').classList.toggle('miri', u.druh !== 'vzor' && !(u.druh === 'linie' && u.usecka)); $('cvB').classList.add('miri'); S.krokL = u.druh === 'linie' && !u.usecka ? 'C' : null; S.nezapocteno = false; if (u.druh === 'markanty' && !paleta(u).includes(S.nastroj)) S.nastroj = 'ukonceni'; panel(); $('panel').scrollTop = 0;
  }
  /* zpět a znovu: celé odpovědi jako text */
  function zmena(f) { S.zpet.push(JSON.stringify(S.odp)); if (S.zpet.length > 100) S.zpet.shift(); S.znovu = []; f(S.odp); obnov(); }
  function vrat(z, do_) { if (!z.length || S.vys) return; do_.push(JSON.stringify(S.odp)); const { kand, pocet } = S.odp; S.odp = JSON.parse(z.pop()); if (kand !== undefined) S.odp.kand = kand; if (pocet !== undefined) { S.odp.pocet = pocet; if (S.krokL) S.krokL = !S.odp.C ? 'C' : !S.odp.D ? 'D' : 'N'; } obnov(); }
  function obnov() { panel(); okA.kresli(); okB.kresli(); }

  /* ---------- klepnutí do obrazu ---------- */
  function klikA(x, y) {
    const u = S.uloha; if (!u || S.vys) return; if (MODUL[u.druh]) { MODUL[u.druh].klikA(x, y); return; }
    if (u.druh === 'markanty') { const r = Math.max(6, 11 / okA.z), i = S.odp.zn.findIndex(q => Math.hypot(q.x - x, q.y - y) < r); zmena(o => { if (i >= 0) o.zn.splice(i, 1); else o.zn.push({ x, y, druh: S.nastroj }); }); }
    else if (u.druh === 'linie' && S.krokL) { const b = S.krokL; S.krokL = b === 'C' ? 'D' : 'N'; if (b === 'N') { S.krokL = 'N'; return; } zmena(o => { o[b] = { x, y }; }); }
    else if (u.druh === 'porovnani') zmena(o => { o.roz = { x, y }; });
  }
  function klikB(x, y) { const u = S.uloha; if (!u) return; if (MODUL[u.druh]) { MODUL[u.druh].klikB(x, y); return; } if (S.vys) return; if (!S.odp.roz) { Dialog.info('Nejdřív klepněte na markant ve stopě.'); return; } zmena(o => { o.dv[o.kand].push({ a: o.roz, b: { x, y } }); o.roz = null; }); }

  /* ---------- kresba nad obrazem ---------- */
  function vrstvaA(x, p) {
    if (S.rezim === 'generator') { vrstvaGen(x, p); return; } const u = S.uloha; if (!u) return; if (MODUL[u.druh]) { MODUL[u.druh].vrstva(x, p, 'a'); return; } const O = u.otisk; if (S.vys) K.skody(x, O || u.stopa, p);
    if (u.druh === 'vzor' && S.vys) { O.jadra.forEach(b => b.videt && K.jadro(x, ...p(b.x, b.y), 1, '')); O.delty.forEach(b => b.videt && K.delta(x, ...p(b.x, b.y), 1, '')); }
    if (u.druh === 'linie') {
      const P = O.pocitani; if (u.usecka || S.vys) { K.usecka(x, p(P.D.x, P.D.y), p(P.C.x, P.C.y)); K.jadro(x, ...p(P.C.x, P.C.y)); K.delta(x, ...p(P.D.x, P.D.y)); }
      if (S.vys) P.pruseciky.forEach((b, i) => { const q = p(b.x, b.y); if (okA.z > 2.6) K.stitek(x, String(i + 1), q[0], q[1], K.BARVY.moje, 11); else { x.fillStyle = K.BARVY.moje; x.beginPath(); x.arc(q[0], q[1], 3.2, 0, 7); x.fill(); } });
      if (!u.usecka) { const o = S.odp; if (o.C) K.znacka(x, ...p(o.C.x, o.C.y), K.BARVY.jadro, 'J', 1, !!S.vys); if (o.D) K.znacka(x, ...p(o.D.x, o.D.y), K.BARVY.delta, 'D', 1, !!S.vys); if (o.C && o.D && !S.vys) K.usecka(x, p(o.C.x, o.C.y), p(o.D.x, o.D.y)); }
    }
    if (u.druh === 'markanty') {
      if (!S.vys) S.odp.zn.forEach((z, i) => K.znacka(x, ...p(z.x, z.y), K.BARVY.moje, (i + 1) + K.DRUHY[z.druh].znak));
      else { S.vys.nenalezene.forEach(m => K.znacka(x, ...p(m.x, m.y), K.BARVY.chybi, K.DRUHY[m.druh].znak, 1, true)); S.vys.znacky.forEach((z, i) => K.znacka(x, ...p(z.x, z.y), z.stav === 'ok' ? K.BARVY.ok : z.stav === 'falesna' || z.stav === 'vada' ? K.BARVY.spatne : K.BARVY.nahoda, (i + 1) + (z.stav === 'ok' ? ' ✓' : z.stav === 'falesna' || z.stav === 'vada' ? ' ✗' : z.spravny && z.stav !== 'navic' ? '→' + K.DRUHY[z.spravny].znak : ' ='))); }
    }
    if (u.druh === 'porovnani') { dvojice(x, p, 'a'); if (S.odp.roz) K.znacka(x, ...p(S.odp.roz.x, S.odp.roz.y), K.BARVY.moje, String(S.odp.dv[S.odp.kand].length + 1), 1, true); }
  }
  function vrstvaB(x, p) { const u = S.uloha; if (!u) return; if (MODUL[u.druh]) { MODUL[u.druh].vrstva(x, p, 'b'); return; } if (u.druh !== 'porovnani') return; if (S.vys) K.skody(x, u.kandidati[S.odp.kand].otisk, p); dvojice(x, p, 'b'); }
  function dvojice(x, p, kde) {
    const o = S.odp, i = o.kand, v = S.vys && S.vys[i], KN = S.uloha.kandidati[i]; const pouz = new Set();
    o.dv[i].forEach((d, j) => { const st = v ? v.dvojice[j].stav : null, b = !v ? K.BARVY.moje : st === 'ok' ? K.BARVY.ok : st === 'nahoda' || st === 'vada' ? K.BARVY.nahoda : K.BARVY.spatne; if (st === 'ok') pouz.add(v.dvojice[j].ida); K.znacka(x, ...p(d[kde].x, d[kde].y), b, (j + 1) + (!v ? '' : st === 'ok' ? ' ✓' : st === 'nahoda' ? ' ?' : st === 'vada' ? ' ~' : ' ✗')); });
    if (v && KN.stejny) { let n = o.dv[i].length; for (const m of S.uloha.stopa.markanty) { const q = KN.otisk.markanty[m.id]; if (!m.citelny || !q.citelny || pouz.has(m.id)) continue; n++; const b = kde === 'a' ? m : q; K.znacka(x, ...p(b.x, b.y), K.BARVY.ok, n, 1, true); } }
  }

  /* ---------- panel ---------- */
  const tl = (akce, text, t, prisk) => `<button type="button" class="tl${t || ''}" data-akce="${akce}"${prisk || ''}>${text}</button>`;
  const zpetZnovu = () => S.vys ? '' : `<div class="radek">${tl('zpet', '↶ Zpět', '', S.zpet.length ? '' : ' disabled')}${tl('znovu', '↷ Znovu', '', S.znovu.length ? '' : ' disabled')}</div>`;
  const dal = () => `<div class="radek">${tl('dalsi', 'Další zadání', ' hlavni-tl')}${tl('znovaStejne', 'Zkusit znovu')}</div>`;
  const verdikt = (trida, n, t) => `<div class="verdikt ${trida}"><b class="n">${n}</b>${t}</div>`;
  /* počítají se jen první pokusy; totéž zadání podruhé by úspěšnost nafouklo */
  function uspech() { const p = S.vys && S.nezapocteno ? '<p class="uspech">Toto zadání už jste jednou řešili, do úspěšnosti se nepočítá.</p>' : ''; return p + uspechCisla(); }
  function uspechCisla() { if (S.kurz) return PROFI.kurzPata(); const v = KU.prvni(ulozeno.vysledky).filter(q => q.d === S.rezim); return v.length ? `<p class="uspech">Úspěšnost v tomto cvičení: <b>${Math.round(v.slice(-20).reduce((a, q) => a + q.b, 0) / Math.min(20, v.length))} %</b><br><span>Započítaná zadání: ${Math.min(20, v.length)}</span></p>` : ''; }
  function panel() {
    const u = S.uloha; if (!u) return; const P = $('panel'), r = P.scrollTop, fokus = pamatujFokus(P); P.innerHTML = MODUL[u.druh] ? MODUL[u.druh].panel(u) + (S.kod ? '' : uspech()) : ({ vzor: pVzor, linie: pLinie, markanty: pMark, porovnani: pPor })[u.druh](u) + uspech(); P.scrollTop = r; if (u.druh === 'porovnani' || (u.druh === 'acev' && S.odp.faze === 'C')) $('kandidati').innerHTML = u.kandidati.map((k, i) => `<button type="button" class="tl" data-kand="${i}" aria-pressed="${S.odp.kand === i}">${'ABC'[i]}</button>`).join('');
    if (fokus) fokus(); ohlas();
  }
  /* panel se po každé změně kreslí znovu; tlačítko, na kterém stála klávesnice, ji dostane zpátky, a když zmizelo, dostane ji nadpis */
  function pamatujFokus(P) {
    const a = document.activeElement; if (!a || a === P || !P.contains(a)) return null; const d = Object.entries(a.dataset), s = a.id ? '#' + a.id : a.tagName + d.map(([k, v]) => `[data-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}="${CSS.escape(v)}"]`).join('');
    return () => { let n = d.length || a.id ? P.querySelector(s) : null; if (!n || n.disabled) { n = P.querySelector('h2'); if (n) n.tabIndex = -1; } if (n) n.focus({ preventScroll: true }); };
  }
  /* krátká zpráva pro čtečku obrazovky místo předčítání celého panelu */
  let hlaseno = ''; function ohlas() {
    const o = S.odp, v = $('panel').querySelector('.verdikt b.n'), t = S.vys && v ? v.textContent : !o ? '' : o.zn ? 'Označeno: ' + o.zn.length : o.dv ? 'Dvojice: ' + o.dv[o.kand].length : ''; if (t !== hlaseno) { hlaseno = t; $('hlas').textContent = t; }
  }
  function pVzor(u) {
    const v = S.vys, V = OTISKY_VYUKA.VZORY; let h = '<h2>Jaký vzor má tento otisk?</h2>'; if (!v) h += '<p class="slabe">Najděte místa, kde se linie rozbíhají do tří směrů. Kolik jich je a kde leží vůči středu vzoru?</p>';
    h += `<div class="volby">${u.volby.map((t, i) => `<button type="button" class="tl${v && t === u.typ ? ' hlavni-tl' : ''}" data-typ="${t}" aria-pressed="${S.odp.typ === t}"${v ? ' disabled style="opacity:1"' : ''} title="${i + 1}">${v && t === u.typ ? '✓ ' : v && S.odp.typ === t ? '✗ ' : ''}<span>${K.TYPY[t].nazev}</span></button>`).join('')}</div>`;
    if (v) { h += verdikt(v.ok ? 'dobre' : v.cast ? 'napul' : 'spatne', v.ok ? 'Správně' : v.cast ? 'Správná skupina, jiný podtyp' : 'Jiný vzor', `<span><b>${K.TYPY[u.typ].nazev}</b>: <span>${K.TYPY[u.typ].delt}</span></span><span class="slabe">${V.find(q => q[0] === u.typ)[1]}</span>${v.ok ? '' : `<span class="slabe"><span>Vaše volba:</span> <span>${K.TYPY[S.odp.typ].nazev}</span>, <span>${K.TYPY[S.odp.typ].delt}</span></span>`}`); h += (u.otisk.jadra.length ? `<p class="klic"><span><i style="border-color:${K.BARVY.jadro}"></i>jádro</span><span><i style="border-color:${K.BARVY.delta};border-radius:0"></i>delta</span></p>` : '') + klicSkod(u.otisk) + dal(); }
    return h;
  }
  function pLinie(u) {
    const v = S.vys, o = S.odp, N = u.usecka || S.krokL === 'N' || (o.C && o.D); let h = '<h2>Kolik linií leží mezi deltou a jádrem?</h2>';
    if (!v) {
      if (!u.usecka) h += `<div class="volby"><button type="button" class="tl" data-bod="C" aria-pressed="${S.krokL === 'C'}">${o.C ? '✓ ' : ''}<span>Označit jádro</span></button><button type="button" class="tl" data-bod="D" aria-pressed="${S.krokL === 'D'}">${o.D ? '✓ ' : ''}<span>Označit deltu</span></button></div><p class="slabe">${S.krokL === 'C' ? 'Klepněte na vrchol nejvnitřnějšího ohybu.' : S.krokL === 'D' ? 'Klepněte tam, kde se linie rozbíhají do tří směrů.' : 'Spočítejte linie, které úsečka protne nebo se jich dotkne.'}</p>`;
      else h += '<p class="slabe">Počítejte každou linii, kterou úsečka protne nebo se jí dotkne. Deltu a jádro nepočítejte. Obraz si přibližte.</p>';
      h += `<label class="pole"><span>Počet linií</span><input class="vstup uzky" id="pocet" type="number" inputmode="numeric" min="0" max="60" value="${esc(o.pocet)}"${N ? '' : ' disabled'}></label>${tl('vyhodnot', 'Vyhodnotit', ' hlavni-tl', N && o.pocet !== '' ? '' : ' disabled')}${u.usecka ? '' : zpetZnovu()}`;
    } else {
      const R = Math.abs(v.rozdil); h += verdikt(v.ok ? 'dobre' : R <= 3 ? 'napul' : 'spatne', R === 0 ? 'Přesně' : R === 1 ? 'O jednu linii vedle, to se uznává' : 'Rozdíl linií: ' + R, `<span>Program napočítal ${u.pocet}, zadáno bylo ${S.odp.pocet}.</span>${u.usecka ? '' : `<span class="slabe">${v.okJ ? 'Jádro je dobře umístěné.' : 'Jádro leží jinde.'}</span><span class="slabe">${v.okD ? 'Delta je dobře umístěná.' : 'Delta leží jinde.'}</span>`}`);
      h += `<p class="slabe"><span>Modré tečky ukazují započítané linie. Po přiblížení mají čísla.</span>${u.usecka ? '' : ' <span>Čárkované kroužky jsou vaše body.</span>'}</p>` + klicSkod(u.otisk) + dal();
    } return h;
  }
  const paleta = u => (u.jenZakladni ? ['ukonceni', 'vidlice'] : Object.keys(K.DRUHY).slice(0, u.uroven === 4 ? 9 : 7));
  function pMark(u) {
    const v = S.vys, o = S.odp; let h = '<h2>Označte čitelné markanty</h2>';
    if (!v) { h += `<p class="slabe"><span>${u.jenZakladni ? 'Vyberte druh a klepněte na místo v otisku. U složeného markantu stačí označit jeden jeho konec nebo vidlici.' : 'Vyberte druh a klepněte na místo v otisku. Složený markant označte jednou, doprostřed.'}</span> <span>Konce linií na okraji otisku markanty nejsou.</span>${u.uroven === 4 ? ' <span>Nejsou jimi ani konce, které vznikly u jizvy nebo vrásky.</span>' : u.uroven === 3 ? ' <span>Markant není ani krátká mezera ve slabém prášku, za kterou táž linie pokračuje.</span>' : ''}</p><div class="volby">${paleta(u).map((d, i) => `<button type="button" class="tl" data-nastroj="${d}" aria-pressed="${S.nastroj === d}">${i + 1} <span>${K.DRUHY[d].nazev}</span></button>`).join('')}</div><p>Označeno: <b>${o.zn.length}</b></p>${zpetZnovu()}${tl('vyhodnot', 'Vyhodnotit', ' hlavni-tl', o.zn.length ? '' : ' disabled')}`; }
    else {
      h += verdikt(v.body >= 75 ? 'dobre' : v.body >= 40 ? 'napul' : 'spatne', `Výsledek ${v.body} %`, `<span>Správně: ${v.spravne}. Čitelných markantů: ${v.celkem}.</span><span class="slabe">Přehlédnuté: ${v.nenalezene.length}. Špatný druh: ${v.spatnyDruh}. Značky, kde žádný markant není: ${v.falesne}.</span>${v.sporne ? `<span class="slabe">Sporná místa, která se nepočítají: ${v.sporne}.</span>` : ''}${v.uJizvy ? `<span class="slabe">Značky na koncích, které udělala jizva nebo vráska: ${v.uJizvy}.</span>` : ''}`) + klicSkod(u.otisk);
      h += `<p class="klic"><span><i style="border-color:${K.BARVY.ok}"></i>✓ <span>správně</span></span><span><i style="border-color:${K.BARVY.nahoda}"></i>→ <span>jiný druh</span>, = <span>dvakrát nebo sporné</span></span><span><i style="border-color:${K.BARVY.spatne}"></i>✗ <span>není tu markant</span></span><span><i class="car" style="border-color:${K.BARVY.chybi}"></i>přehlédnuto</span></p><p class="klic">${paleta(u.jenZakladni ? {} : u).map(d => `<span><b>${K.DRUHY[d].znak}</b> <span>${K.DRUHY[d].kratce}</span></span>`).join('')}</p>${v.nenalezene.length ? '<p class="slabe">Klepnutím na přehlédnutý markant se obraz přiblíží.</p>' : ''}`;
      h += `<div class="volby jedna">${v.nenalezene.slice(0, 12).map(m => `<button type="button" class="tl" data-nabod="${m.id}"><span>Přehlédnuto:</span> <span>${K.DRUHY[m.druh].kratce}</span></button>`).join('')}</div>` + dal();
    } return h;
  }
  /* vysvětlivka k čarám poškození, jen pro druhy, které v obraze opravdu jsou */
  function klicSkod(...O) { const j = new Set(O.flatMap(o => (o && o.skody || []).map(s => s.druh))); return j.size ? `<p class="klic">${[['jizva', '', 'jizva'], ['vraska', 'teck', 'vráska'], ['oter', 'car', 'opotřebené místo']].filter(q => j.has(q[0])).map(q => `<span><i class="cara ${q[1]}" style="border-color:${K.BARVY.skoda}"></i>${q[2]}</span>`).join('')}</p>` : ''; }
  const STAVY = {
    ok: ['dobre', 'Správný závěr'], nepodlozeno: ['napul', 'Správně, ale nepodloženě'], prilisOpatrne: ['napul', 'Příliš opatrné'], predcasna: ['spatne', 'Předčasná shoda'], predcasneVylouceni: ['napul', 'Předčasné vyloučení'], falesneVylouceni: ['spatne', 'Mylné vyloučení'], falesna: ['spatne', 'Mylné ztotožnění']
  };
  function proc(u, i, v) {
    const s = v.stav, KN = u.kandidati[i];
    if (s === 'falesna') return 'Otisk patří jinému prstu. Ve skutečném případu by takový omyl mohl odsoudit nevinného.';
    if (s === 'falesneVylouceni') return 'Je to tentýž prst. Rozdíly způsobilo natočení, protažení kůže a přítlak.';
    if (s === 'predcasna') return `Prst je tentýž, ale stopa má jen ${u.pocet} čitelných markantů. Na identifikaci jich česká praxe žádá aspoň 10.`;
    if (s === 'predcasneVylouceni') return `Prst je opravdu jiný, ale ${u.pocet} čitelných markantů na podložený závěr nestačí.`;
    if (s === 'prilisOpatrne') return KN.stejny ? `Stopa má ${u.pocet} čitelných markantů a všechny odpovídají. To na shodu stačí.` : 'Stopa je dost čitelná a markanty nesedí. Prst se dá vyloučit.';
    if (s === 'nepodlozeno') return `Správně spárované markanty: ${v.ok}. Závěr shoda je potřeba doložit aspoň deseti.`;
    return v.spravne === 'shoda' ? `Tentýž prst, správně spárované markanty: ${v.ok}.` : v.spravne === 'vylouceni' ? 'Jiný prst a stopa je dost čitelná na to, aby se to poznalo.' : KN.stejny ? `Prst je ve skutečnosti tentýž, ale ${u.pocet} čitelných markantů na identifikaci nestačí. Mohl stopu zanechat.` : `Prst je ve skutečnosti jiný, ale ${u.pocet} čitelných markantů nestačí na žádný závěr.`;
  }
  function pPor(u) {
    const V = S.vys, o = S.odp; let h = '<h2>Kdo zanechal stopu?</h2>';
    if (!V) h += `<p class="slabe">${o.roz ? `Teď klepněte na tentýž markant v kontrolním otisku ${'ABC'[o.kand]}.` : 'Klepněte na markant ve stopě a potom na odpovídající v kontrolním otisku. Správně může být jeden otisk, nebo žádný.'}</p>`;
    else h += `<p>Čitelné markanty stopy: <b>${u.pocet}</b>. <span>${u.trida === 'dost' ? 'Na identifikaci to stačí.' : u.trida === 'castecne' ? 'Podle české praxe je stopa jen částečně upotřebitelná.' : 'Podle české praxe je stopa neupotřebitelná.'}</span></p>`;
    u.kandidati.forEach((k, i) => {
      const v = V && V[i]; h += `<div class="karta${o.kand === i ? ' akt' : ''}"><div class="hl"><button type="button" class="tl" data-kand="${i}" aria-pressed="${o.kand === i}">Kontrolní otisk ${'ABC'[i]}</button><span class="slabe">Dvojice: ${o.dv[i].length}</span></div>`;
      if (!V) { h += `<div class="zavery">${Object.keys(ZAVERY).map(z => `<button type="button" class="tl" data-zaver="${z}" data-ki="${i}" aria-pressed="${o.zaver[i] === z}">${ZAVERY[z]}</button>`).join('')}</div>`; if (o.kand === i && o.dv[i].length) h += `<div class="dvojice">${o.dv[i].map((d, j) => `<button type="button" class="tl" data-smaz="${j}" title="Smazat dvojici">${j + 1} ✕</button>`).join('')}</div>`; }
      else { const q = STAVY[v.stav], sp = v.dvojice.filter(d => d.stav !== 'ok').length; h += verdikt(q[0], q[1], `<b>${k.stejny ? 'Stejný prst' : 'Jiný prst'}</b><span><span>Váš závěr:</span> <span>${ZAVERY[v.zaver]}</span>${v.spravne !== v.zaver ? `. <span>Správně měl být:</span> <span>${ZAVERY[v.spravne]}</span>` : ''}</span><span class="slabe">${proc(u, i, v)}</span>${v.dvojice.length ? `<span class="slabe">Dvojice správně: ${v.ok}, chybně: ${sp}.</span>` : ''}${k.stejny ? (u.starsi ? '<span class="slabe">Otisk je z doby před poraněním. Místo jizvy v něm proto není; takový rozdíl je vysvětlitelný.</span>' : '') : `${k.podobny ? '<span class="slabe">Otisk má schválně stejný celkový vzor, liší se až markanty.</span>' : ''}<span class="slabe">Náhodou se dá přiložit markantů: ${k.podobnost}.</span>`}`); }
      h += '</div>';
    });
    if (!V) h += zpetZnovu() + tl('vyhodnot', 'Vyhodnotit', ' hlavni-tl', o.zaver.every(Boolean) ? '' : ' disabled') + '<p class="slabe">Shoda: aspoň 10 odpovídajících markantů bez nevysvětlitelného rozdílu. Vyloučení: znaky nesedí. Neprůkazné: na závěr je stopa příliš chudá.</p>' + (u.uroven === 4 ? '<p class="slabe">Stopu zanechal poraněný prst. Otisk mohl vzniknout před zraněním, takže chybějící jizva sama o sobě nic nevylučuje.</p>' : '');
    else h += `<p class="klic"><span><i style="border-color:${K.BARVY.ok}"></i>✓ <span>tentýž markant</span></span><span><i class="car" style="border-color:${K.BARVY.ok}"></i>nespárovaný</span><span><i style="border-color:${K.BARVY.nahoda}"></i>? <span>jen náhodná podoba</span></span><span><i style="border-color:${K.BARVY.spatne}"></i>✗ <span>chybná dvojice</span></span></p>` + klicSkod(u.stopa, u.kandidati[o.kand].otisk) + dal();
    return h;
  }

  const dnes = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function zapis(u, body, x) {
    S.nezapocteno = !!S.opakovane; if (!S.opakovane) uprav(U => {
      const z = { d: u.druh, u: u.uroven, s: u.seed, b: body, t: dnes() }; if (x) z.x = x; if (U.vysledky.some(v => KU.totez(v) === KU.totez(z))) { z.o = 1; S.nezapocteno = true; } else U.pocitadlo++;
      U.vysledky.push(z); U.vysledky = U.vysledky.slice(-KU.MAX); S.lekceHotova = null; for (const l of KU.postup(U).lekce) if (l.stav.hotovo && !U.kurz.hotovo[l.id]) { U.kurz.hotovo[l.id] = dnes(); if (l.d === u.druh && l.u === u.uroven) S.lekceHotova = l.id; }
    }); S.opakovane = false;
  }
  function vyhodnot() {
    const u = S.uloha, o = S.odp; if (!u || S.vys) return; let body;
    if (u.druh === 'vzor') { if (!o.typ) return; S.vys = C.vyhodnotVzor(u, o.typ); body = S.vys.body; }
    else if (u.druh === 'linie') { const n = parseInt(o.pocet, 10); if (!(n >= 0) || (!u.usecka && !(o.C && o.D))) return; S.vys = C.vyhodnotLinie(u, { pocet: n, C: o.C, D: o.D }); body = S.vys.body; }
    else if (u.druh === 'markanty') { if (!o.zn.length) return; S.vys = C.vyhodnotMarkanty(u, o.zn); body = S.vys.body; }
    else { if (!o.zaver.every(Boolean)) return; o.roz = null; S.vys = u.kandidati.map((k, i) => C.vyhodnotZaver(u, i, o.zaver[i], o.dv[i])); body = Math.round(S.vys.reduce((a, v) => a + v.body, 0) / S.vys.length); if (S.vys.some(v => v.stav === 'falesna')) body = 0; }
    zapis(u, body, KU.podrobnosti(u, S.vys, o));
    $('cvA').classList.remove('miri'); obnov(); $('panel').scrollTop = 0;
  }
  function nove() {
    if (S.uloha && !S.vys && !S.opakovane && !S.kod && !S.zapeceteno) uprav(U => { U.preskoceno[S.rezim] = (U.preskoceno[S.rezim] || 0) + 1; }); S.opakovane = false; if (S.kurz) PROFI.kurzDal(); else zadani(S.rezim, S.uroven);
  }

  $('panel').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
    if (d.profi) { PROFI.akce(d); return; } if (d.akce === 'znovuNacti') zadani(S.rezim, S.uroven, S.seed, S.kod); else if (d.akce === 'vyhodnot') vyhodnot(); else if (d.akce === 'dalsi') nove(); else if (d.akce === 'zpet') vrat(S.zpet, S.znovu); else if (d.akce === 'znovu') vrat(S.znovu, S.zpet);
    else if (d.akce === 'znovaStejne') { S.krokA = null; S.vys = null; S.opakovane = true; S.odp = prazdna(S.uloha); S.zpet = []; S.znovu = []; S.lekceHotova = null; ukazUlohu(); }   // opakování téhož zadání se do úspěšnosti nepočítá
    else if (d.typ) { S.odp.typ = d.typ; vyhodnot(); } else if (d.bod) { S.krokL = d.bod; panel(); } else if (d.nastroj) { S.nastroj = d.nastroj; panel(); }
    else if (d.nabod) { const m = S.uloha.otisk.markanty[+d.nabod]; okA.naBod(m.x, m.y, 2.6); } else if (d.kand !== undefined) kandidat(+d.kand);
    else if (d.zaver) zmena(o => { o.zaver[+d.ki] = d.zaver; }); else if (d.smaz !== undefined) zmena(o => { o.dv[o.kand].splice(+d.smaz, 1); });
    else if (d.gen) genAkce(d.gen);
  });
  $('panel').addEventListener('input', e => { if (e.target.id === 'pocet') { S.odp.pocet = e.target.value; const t = $('panel').querySelector('[data-akce="vyhodnot"]'); if (t) t.disabled = e.target.value === ''; } else if (e.target.dataset.g) genZmena(e.target); });
  function kandidat(i) { if (MODUL[S.uloha.druh]) { MODUL[S.uloha.druh].kandidat(i); return; } S.odp.kand = i; okB.nastav(S.uloha.kandidati[i].otisk); obnov(); }
  $('kandidati').addEventListener('click', e => { const b = e.target.closest('[data-kand]'); if (b) kandidat(+b.dataset.kand); });
  document.querySelectorAll('[data-pl]').forEach(b => b.addEventListener('click', () => {
    const P = b.dataset.pl === 'A' ? okA : okB, co = b.dataset.co; if (co === 'plus') P.priblizit(1.4); else if (co === 'minus') P.priblizit(1 / 1.4); else if (co === 'vlevo' || co === 'vpravo') P.otocit((co === 'vlevo' ? -1 : 1) * Math.PI / 12); else if (co === 'cely') { P.vejit(); P.kresli(); }
    else { S.upr = ((S.upr || 0) + 1) % 4; const u = { obratit: S.upr === 1 || S.upr === 3, kontrast: S.upr >= 2 ? 0.7 : 0 }; okA.upravit(u); okB.upravit(u); Dialog.info(['Původní obraz', 'Obrácené barvy', 'Vyšší kontrast', 'Obrácené barvy a vyšší kontrast'][S.upr]); }
  }));

  /* ---------- generátor ---------- */
  const G = { typ: 'smycka_l', cislo: 11, roztec: 0.46, prostredi: 'cern', pritlak: 0, sucho: 0, smaz: 0, uhel: 0, cast: 0, jizvy: 0, vrasky: 0, oter: 0, vzacne: false, zn: true, sing: true, smery: false }; let genO = null, genCas = 0;
  const posuv = (g, n, a, b, k, t) => `<label class="pole"><span>${n}<output>${t}</output></span><input type="range" data-g="${g}" min="${a}" max="${b}" step="${k}" value="${G[g]}"></label>`;
  const hodnota = g => g === 'roztec' ? G.roztec.toFixed(2).replace('.', ',') + ' mm' : g === 'uhel' ? G.uhel + '°' : g === 'jizvy' || g === 'vrasky' ? String(G[g]) : g === 'pritlak' ? (G.pritlak > 0 ? '+' : '') + Math.round(G.pritlak * 100) + ' %' : Math.round(G[g] * 100) + ' %';
  function genPanel() {
    const O = genO, n = {}; if (O) O.markanty.forEach(m => { n[m.druh] = (n[m.druh] || 0) + 1; }); const zas = (g, t) => `<label class="zaskrt"><input type="checkbox" data-g="${g}"${G[g] ? ' checked' : ''}> ${t}</label>`;
    $('panel').innerHTML = `<h2>Umělý otisk na míru</h2><label class="pole"><span>Vzor</span><select class="vstup" data-g="typ">${C.TYPY.map(t => `<option value="${t}"${t === G.typ ? ' selected' : ''}>${K.TYPY[t].nazev}</option>`).join('')}</select></label>
<label class="pole"><span>Číslo prstu</span></label><div class="radek" style="margin-top:-8px"><input class="vstup uzky" type="number" data-g="cislo" min="1" max="999999" value="${G.cislo}" aria-label="Číslo prstu">${`<button type="button" class="tl" data-gen="jiny">Jiný prst</button><button type="button" class="tl" data-gen="obraz">Nový obtisk</button>`}</div>
<label class="pole"><span>Prostředí</span><select class="vstup" data-g="prostredi"><option value="cern"${G.prostredi === 'cern' ? ' selected' : ''}>daktyloskopická čerň na kartě</option><option value="prasek"${G.prostredi === 'prasek' ? ' selected' : ''}>tmavý prášek</option><option value="svetly"${G.prostredi === 'svetly' ? ' selected' : ''}>světlý prášek na tmavé ploše</option></select></label>
${posuv('roztec', 'Rozteč linií', 0.4, 0.54, 0.01, hodnota('roztec'))}${posuv('cast', 'Zakrytá část', 0, 1, 0.05, hodnota('cast'))}${posuv('pritlak', 'Přítlak', -1, 1, 0.1, hodnota('pritlak'))}${posuv('sucho', 'Suchá kůže', 0, 0.8, 0.05, hodnota('sucho'))}${posuv('smaz', 'Rozmazání', 0, 0.8, 0.05, hodnota('smaz'))}${posuv('uhel', 'Natočení', -180, 180, 5, hodnota('uhel'))}
<h3>Poškození prstu</h3>${posuv('jizvy', 'Jizvy', 0, 3, 1, hodnota('jizvy'))}${posuv('vrasky', 'Vrásky', 0, 4, 1, hodnota('vrasky'))}${posuv('oter', 'Opotřebení', 0, 1, 0.1, hodnota('oter'))}
${zas('vzacne', 'Vzácné markanty (trojitá vidlice, překřížení)')}<h3>Co ukázat</h3>${zas('sing', 'Ukázat jádra a delty')}${zas('zn', 'Ukázat markanty')}${zas('smery', 'Ukázat směr linií')}
${O ? `<table class="tab"><thead><tr><th>Markanty celého prstu</th><th>${O.markanty.length}</th></tr></thead><tbody>${Object.keys(K.DRUHY).filter(d => n[d]).map(d => `<tr><td>${K.DRUHY[d].znak} <span>${K.DRUHY[d].kratce}</span></td><td>${n[d]}</td></tr>`).join('')}<tr><td>Čitelné v tomto obraze</td><td>${O.markanty.filter(m => m.citelny).length}</td></tr>${O.vady ? `<tr><td>Markanty zničené poškozením</td><td>${O.znicene.length}</td></tr><tr><td>Konce linií, které nejsou markanty</td><td>${O.vady.length}</td></tr>` : ''}<tr><td>Delty</td><td>${O.delty.length}</td></tr>${O.pocitani ? `<tr><td>Linie mezi deltou a jádrem</td><td>${O.pocitani.pocet}</td></tr>` : ''}<tr><td>Průměrná rozteč linií</td><td>${(O.lam * 0.0508).toFixed(2).replace('.', ',')} mm</td></tr></tbody></table>${klicSkod(O)}` : ''}
<div class="radek"><button type="button" class="tl" data-gen="png">Uložit PNG</button><button type="button" class="tl" data-gen="json">Popis JSON</button></div><p class="slabe">Obraz nese popisek, že jde o umělý otisk. Slouží jen k výuce.</p>`;
  }
  async function generator() {
    const beh = ++S.beh; genCas++; if (!genO) okA.nastav(null); cekani('Linie dorůstají…', 0.4); genPanel(); $('cvA').classList.remove('miri'); const c = G.cast, r = 1 - 0.62 * c;
    const pos = G.jizvy || G.vrasky || G.oter, z = { predloha: { typ: G.typ, seed: G.cislo, roztec: G.roztec / 0.0508 / 1.045, slozene: 6, ...(G.vzacne ? { vzacne: 4 } : {}), ...(pos ? { skody: { jizvy: G.jizvy, vrasky: G.vrasky, oter: G.oter } } : {}) }, otisk: { seed: G.obtisk || 3, uhel: G.uhel, deform: (G.obtisk || 3) === 3 ? 0 : 3, pritlak: G.pritlak, sucho: G.sucho, smaz: G.smaz, sum: G.prostredi === 'cern' ? 0.25 : 0.55, prostredi: G.prostredi, smery: true, meritko: 2, dotyk: { x: 210 + c * 26, y: 292 - c * 20, rx: 176 * r, ry: 236 * r, u: c * 0.3 } } };
    try { if (ted) ted.zrus = true; const O = await pocitej('otisk', z, { g: ted = {} }); if (beh !== S.beh) return; const poprve = !genO || okA.O !== genO; genO = O; cekani(null); okA.nastav(O, !poprve); genPanel(); } catch (e) { if (beh !== S.beh || e.message === 'zruseno') return; cekani(null); Dialog.chyba('Výpočet otisku selhal'); console.error(e); }
  }
  let genPlan = 0;
  function genZmena(el) {
    const g = el.dataset.g; if (el.type === 'checkbox') { G[g] = el.checked; if (g === 'vzacne') generator(); else okA.kresli(); return; } if (g === 'cislo') { const n = Math.round(+el.value); if (!(n >= 1 && n <= 999999)) return; G.cislo = n; } else G[g] = el.type === 'range' ? +el.value : el.value;
    if (el.type === 'range') el.parentNode.querySelector('output').textContent = hodnota(g); clearTimeout(genPlan); genPlan = setTimeout(() => { if (S.rezim === 'generator') generator(); }, 350);
  }
  function genAkce(a) {
    if (a === 'jiny') { G.cislo = nahodne(); generator(); } else if (a === 'obraz') { G.obtisk = nahodne(); generator(); } else if (!genO) return;
    else if (a === 'png') ulozPng(genO, 'otisk-' + G.typ + '-' + G.cislo);
    else stahni(new Blob([JSON.stringify({ popis: 'Uměle vytvořený otisk, nepatří žádné osobě', typ: G.typ, cislo: G.cislo, jednotka: 'bod 500 dpi, 0,0508 mm', roztec: +genO.lam.toFixed(2), jadra: genO.jadra, delty: genO.delty, markanty: genO.markanty.map(m => ({ x: +m.x.toFixed(1), y: +m.y.toFixed(1), druh: m.druh, uhel: +(m.uhel * 180 / Math.PI).toFixed(0), citelny: m.citelny, ...(genO.znicene && genO.znicene.includes(m.id) ? { zniceny: true } : {}) })), ...(genO.vady ? { poskozeni: genO.skody.map(s => ({ druh: s.druh, body: s.body.map(b => [+b.x.toFixed(1), +b.y.toFixed(1)]) })), koncePoskozenim: genO.vady.map(v => ({ x: +v.x.toFixed(1), y: +v.y.toFixed(1), druh: v.druh, puvod: v.puvod })) } : {}) }, null, 1)], { type: 'application/json' }), 'otisk-' + G.typ + '-' + G.cislo + '.json');
  }
  function vrstvaGen(x, p) {
    const O = okA.O; if (!O) return; if (G.smery) { x.lineCap = 'round'; for (const [a, b, t] of O.smery) { const u = [p(a - 6 * Math.cos(t), b + 6 * Math.sin(t)), p(a + 6 * Math.cos(t), b - 6 * Math.sin(t))]; x.beginPath(); x.moveTo(...u[0]); x.lineTo(...u[1]); x.lineWidth = 2; x.strokeStyle = 'rgba(224,36,36,.85)'; x.stroke(); } }
    if (G.zn) { K.skody(x, O, p); (O.vady || []).forEach(v => { if (v.videt) K.obtah(x, K.BARVY.skoda, 1.6, () => { const q = p(v.x, v.y); x.moveTo(q[0] - 4, q[1] - 4); x.lineTo(q[0] + 4, q[1] + 4); x.moveTo(q[0] + 4, q[1] - 4); x.lineTo(q[0] - 4, q[1] + 4); }); }); }
    if (G.zn) O.markanty.forEach(m => { if (m.citelny) K.znacka(x, ...p(m.x, m.y), m.druh === 'ukonceni' ? K.BARVY.moje : m.druh === 'vidlice' ? K.BARVY.ok : K.BARVY.chybi, okA.z > 2.2 || m.casti.length > 1 ? K.DRUHY[m.druh].znak : '', 0.8); });
    if (G.sing) { O.jadra.forEach(b => b.videt && K.jadro(x, ...p(b.x, b.y))); O.delty.forEach(b => b.videt && K.delta(x, ...p(b.x, b.y))); }
  }

  /* ---------- soubory ---------- */
  function stahni(b, n) { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  function ulozPng(O, nazev) { const c = document.createElement('canvas'), p = 44; c.width = O.w; c.height = O.h + p; const x = c.getContext('2d'); x.drawImage(K.obraz(O), 0, 0); x.fillStyle = '#fff'; x.fillRect(0, O.h, O.w, p); x.fillStyle = '#111'; x.font = '600 20px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Uměle vytvořený otisk k výuce, nepatří žádné osobě', O.w / 2, O.h + p / 2, O.w - 16); c.toBlob(b => stahni(b, nazev + '.png')); }

  /* ---------- nabídky ---------- */
  let nab = null; function zavriNab(vratit) { if (nab) { const t = nab.tlac; nab.remove(); nab = null; t.setAttribute('aria-expanded', 'false'); if (vratit) t.focus(); } }
  function nabidka(tlac, polozky) {
    const byla = nab && nab.tlac === tlac; zavriNab(); if (byla) return; nab = document.createElement('div'); nab.className = 'nabidka'; nab.tlac = tlac; nab.setAttribute('role', 'menu'); tlac.setAttribute('aria-expanded', 'true');
    for (const q of polozky) { if (!q) { nab.append(document.createElement('hr')); continue; } const b = document.createElement('button'); b.type = 'button'; b.className = 'tl'; b.setAttribute('role', 'menuitem'); b.innerHTML = `<span>${q[0]}</span>${q[2] ? `<kbd>${q[2]}</kbd>` : ''}`; if (q[3]) b.setAttribute('aria-pressed', 'true'); if (q[4]) b.disabled = true; b.onclick = () => { zavriNab(); q[1](); }; nab.append(b); }
    document.body.append(nab); const r = tlac.getBoundingClientRect(); nab.style.top = r.bottom + 4 + 'px'; nab.style.left = Math.max(6, Math.min(r.left, innerWidth - nab.offsetWidth - 6)) + 'px'; const f = nab.querySelector('button:not(:disabled)'); if (f) f.focus();
    nab.addEventListener('keydown', e => { const p = [...nab.querySelectorAll('button:not(:disabled)')], i = p.indexOf(document.activeElement), j = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: p.length - 1 }[e.key]; if (j === undefined) return; e.preventDefault(); p[(j + p.length) % p.length].focus(); });
  }
  document.addEventListener('pointerdown', e => { if (nab && !nab.contains(e.target) && !nab.tlac.contains(e.target)) zavriNab(); });
  const POPIS_UR = {
    vzor: ['', 'Lehká: čtyři hlavní vzory', 'Střední: všech sedm vzorů', 'Těžká: všech sedm, časté jako ve skutečnosti', 'Poškozený prst: jizvy, vrásky a opotřebení'], linie: ['', 'Lehká: úsečka je nakreslená', 'Střední: jádro a deltu najdete sami', 'Těžká: totéž na stopě práškem', 'Poškozený prst: jizva nebo vráska vedle úsečky'],
    markanty: ['', 'Lehká: jen konce a vidlice', 'Střední: všech sedm druhů', 'Těžká: stopa práškem, víc markantů', 'Poškozený prst: devět druhů a jizvy'], porovnani: ['', 'Lehká: velká a čistá stopa, dva otisky', 'Střední: pootočená a protažená stopa, tři otisky', 'Těžká: malá, rozmazaná a libovolně otočená stopa', 'Poškozený prst: stopa s jizvou, otisky i starší'],
    karta: ['', 'Lehká: velká stopa, prst na kartě je', 'Střední: pootočená stopa, prst na kartě být nemusí', 'Těžká: malá a libovolně otočená stopa']
  }; POPIS_UR.acev = POPIS_UR.porovnani;
  $('tlUroven').onclick = e => nabidka(e.currentTarget, uroveneCv(S.rezim).map(u => [POPIS_UR[S.rezim][u], () => { uprav(U => { U.uroven[S.rezim] = u; }); S.kurz = false; S.opakovane = false; zadani(S.rezim, u); }, '', S.uroven === u]));
  $('tlDalsiCv').onclick = e => nabidka(e.currentTarget, [['Postup ACE-V: rozbor, porovnání, vyhodnocení, ověření', () => { S.kurz = false; S.opakovane = false; rezim('acev'); }, '', S.rezim === 'acev' && !S.kod], ['Karta deseti otisků: který prst zanechal stopu', () => { S.kurz = false; S.opakovane = false; rezim('karta'); }, '', S.rezim === 'karta'], null, [`Slepá ověření: ${ulozeno.overeni.length}`, () => PROFI.seznamOvereni()]]);
  $('tlNove').onclick = nove;
  $('tlVice').onclick = e => { const cv = jeCv(S.rezim) && !S.kod; nabidka(e.currentTarget, [
    ['Otevřít zadání podle čísla…', async () => { const t = await Dialog.zeptej('Číslo zadání, 1 až 999999', String(S.seed)); if (t === null) return; const n = parseInt(t, 10); if (!/^\s*\d+\s*$/.test(t) || !(n >= 1 && n <= 999999)) { Dialog.chyba('Číslo musí být od 1 do 999999'); return; } S.kurz = false; S.opakovane = false; zadani(S.rezim, S.uroven, n); }, '', 0, !cv],
    ['Zkopírovat odkaz na zadání', async () => { const t = location.href.split('#')[0].split('?')[0] + '#' + klic(S.rezim, S.uroven, S.seed); try { await navigator.clipboard.writeText(t); Dialog.info('Odkaz je ve schránce. Otevře totéž zadání.'); } catch (ch) { await Dialog.zeptej('Odkaz na zadání', t); } }, '', 0, !cv], null,
    ['Uložit obraz (PNG)', () => { const O = okA.O; if (O) ulozPng(O, 'otisk-' + (S.kod ? 'overeni-' + S.kod : cv ? klic(S.rezim, S.uroven, S.seed) : G.typ + '-' + G.cislo)); }, '', 0, !okA.O || S.rezim === 'zaklady' || S.rezim === 'kurz'],
    ...PROFI.doNabidky(),
    ['Cvičný list k tisku a PDF…', otevriList]]); };

  /* ---------- cvičný list ---------- */
  let strany = [], cisloListu = 0, listBeh = 0, tiskne = ''; function otevriList() { if (!$('lCislo').value) $('lCislo').value = nahodne(); $('dList').showModal(); } $('tlList').onclick = otevriList;
  $('lVytvor').onclick = async () => {
    const n = Math.round(+$('lCislo').value), u = +$('lUr').value, pocty = [['vzor', +$('lVzor').value], ['linie', +$('lLinie').value], ['markanty', +$('lMark').value], ['porovnani', +$('lPor').value]], beh = ++listBeh; if (!(n >= 1 && n <= 999999)) { Dialog.chyba('Číslo musí být od 1 do 999999'); return; }
    const celkem = pocty.reduce((a, q) => a + q[1], 0); if (!celkem) { Dialog.chyba('Vyberte aspoň jeden druh cvičení'); return; }
    $('lVytvor').disabled = $('lTisk').disabled = $('lPdf').disabled = true; $('lNahled').innerHTML = ''; let hotovo = 0; const stav = () => { $('lStav').textContent = `Hotovo ${hotovo} z ${celkem}`; }; stav();
    const rl = OTISKY.nahoda(OTISKY.smisej(n, 'vzory')), zasoba = []; const dalsiTyp = () => { if (!zasoba.length) zasoba.push(...rl.zamichej(u === 1 ? ['oblouk', 'smycka_l', 'smycka_p', 'zavit'] : C.TYPY.slice())); return zasoba.pop(); };   // na listu se vzory vystřídají
    try {
      const vse = await Promise.all(pocty.flatMap(([d, k]) => Array.from({ length: k }, (_, i) => vytvor(d, { uroven: u, seed: OTISKY.smisej(n, d + i) % 999999 + 1, typ: d === 'vzor' ? dalsiTyp() : undefined }, { prio: 1 }).then(v => { hotovo++; if (beh === listBeh) stav(); return v; })))); if (beh !== listBeh) return;
      const nove = await naObrazy(OTISKY_LIST.strany(n, vse, $('lReseni').checked, `List č. ${n}, úroveň ${u}`)); if (beh !== listBeh) { uvolni(nove); return; } uvolni(strany); strany = nove; cisloListu = n + '-' + u; doNahledu('lNahled', strany); await doTisku(strany); tiskne = 'list'; $('lStav').textContent = 'Počet stran: ' + strany.length; $('lTisk').disabled = $('lPdf').disabled = false;
    } catch (e) { $('lStav').textContent = 'List se nepodařilo vytvořit.'; console.error(e); } $('lVytvor').disabled = false;
  };
  /* Stejný tisk a PDF používá list, protokol i karta. Plátno A4 má 15 MB, proto se hned uloží jako obrázek PNG a uvolní; stránka pak drží jen adresy obrázků. */
  async function naObrazy(pl) { const v = []; for (const c of pl) { const b = await new Promise(h => c.toBlob(h)); c.width = c.height = 0; if (!b) throw new Error('Strana se nevešla do paměti'); v.push(URL.createObjectURL(b)); } return v; }
  const uvolni = s => s.forEach(a => URL.revokeObjectURL(a)), doNahledu = (kam, s) => { $(kam).innerHTML = ''; for (const a of s) { const i = new Image(); i.src = a; i.alt = kam === 'tisk' ? 'Strana k tisku' : 'Náhled strany'; $(kam).append(i); } };
  function doTisku(s) { doNahledu('tisk', s); return Promise.all([...$('tisk').children].map(i => i.decode().catch(() => {}))); }
  $('lTisk').onclick = async () => { if (tiskne !== 'list') { await doTisku(strany); tiskne = 'list'; } window.print(); };
  $('lPdf').onclick = () => ulozPdf(strany, 'otisky-cvicny-list-' + cisloListu);
  async function ulozPdf(strany, nazev) {
    if (!window.jspdf) await new Promise((a, z) => { const s = document.createElement('script'); s.src = 'lib/jspdf.umd.min.js'; s.onload = a; s.onerror = z; document.head.append(s); }).catch(() => {}); if (!window.jspdf) { Dialog.chyba('Knihovnu pro PDF se nepodařilo načíst'); return; }
    const d = new jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true }); const c = document.createElement('canvas'); for (const [i, a] of strany.entries()) { const o = new Image(); o.src = a; await o.decode(); c.width = o.naturalWidth; c.height = o.naturalHeight; c.getContext('2d').drawImage(o, 0, 0); if (i) d.addPage(); d.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297); } c.width = 0; stahni(d.output('blob'), nazev + '.pdf');
  }

  /* ---------- výsledky, nápověda ---------- */
  $('tlVysledky').onclick = () => { $('vysTelo').innerHTML = PROFI.vysledky(); $('dVys').showModal(); };
  $('vysTelo').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.otevriZad) { const [d, u, s] = b.dataset.otevriZad.split('-'); $('dVys').close(); S.opakovane = true; S.kurz = false; zadani(d, +u, +s); }
    else if (b.dataset.kod) { $('dVys').close(); PROFI.overeni(b.dataset.kod); }
    else if (b.id === 'vysCsv') stahni(new Blob([KU.csv(ulozeno.vysledky, NAZVY, UROVNE, preloz)], { type: 'text/csv;charset=utf-8' }), 'otisky-vysledky.csv');
    else if (b.id === 'vysSmaz') { $('dVys').close(); if (await Dialog.potvrd('Smazat všechny výsledky cvičení, postup kurzem i čekající ověření?')) { uprav(U => Object.assign(U, KU.normalizuj(null), { uroven: U.uroven })); if (S.uloha) panel(); if (S.rezim === 'kurz') PROFI.kurz(); Dialog.info('Výsledky smazány'); } }
  });
  $('tlNapoveda').onclick = () => $('dNap').showModal();
  document.querySelectorAll('[data-zavri]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
  $('clanek').addEventListener('click', e => { const b = e.target.closest('[data-cvic],[data-otevri],[data-profi]'); if (!b) return; if (b.dataset.profi) PROFI.akce(b.dataset); else if (b.dataset.cvic) { S.kurz = false; rezim(b.dataset.cvic); } else if (window.parent !== window) window.parent.postMessage({ otevri: 'obsah/' + b.dataset.otevri }, '*'); else location.href = b.dataset.otevri; });
  document.querySelectorAll('.lista [data-rezim]').forEach(b => { b.onclick = () => { S.opakovane = false; S.kurz = false; rezim(b.dataset.rezim); }; });

  addEventListener('keydown', e => {
    if (e.key === 'Escape') { zavriNab(true); return; } if (e.key === 'F1') { e.preventDefault(); if (!document.querySelector('dialog[open]')) $('dNap').showModal(); return; } if (document.querySelector('dialog[open]')) return;
    const pole = /INPUT|SELECT|TEXTAREA/.test(e.target.tagName); if ((e.ctrlKey || e.metaKey) && !pole && S.uloha) { const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); vrat(S.zpet, S.znovu); } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); vrat(S.znovu, S.zpet); } return; }
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat && (e.key === 'Enter' || e.key.toLowerCase() === 'n')) return; if (e.key === 'Enter' && S.uloha && (!e.target.closest('button') || e.target.id === 'pocet')) { e.preventDefault(); if (MODUL[S.uloha.druh]) { MODUL[S.uloha.druh].enter(); return; } if (S.vys) nove(); else vyhodnot(); return; } if (pole) return;
    if (e.key.toLowerCase() === 'n' && jeCv(S.rezim) && !S.kod) nove(); else if (e.target.tagName === 'CANVAS' && (e.key === '+' || e.key === '-')) (e.target.id === 'cvA' ? okA : okB).priblizit(e.key === '+' ? 1.3 : 1 / 1.3);
    else if (S.uloha && !S.vys && /^Digit[1-9]$/.test(e.code)) { const i = +e.code[5] - 1; if (S.uloha.druh === 'vzor' && S.uloha.volby[i]) { S.odp.typ = S.uloha.volby[i]; vyhodnot(); } else if (S.uloha.druh === 'markanty' && paleta(S.uloha)[i]) { S.nastroj = paleta(S.uloha)[i]; panel(); } }
  });
  /* druhé okno změnilo výsledky nebo zamklo rozbor */
  addEventListener('storage', e => { if (e.key !== KLIC && e.key !== null) return; const d = cti(); if (d === undefined || neulozeno) return; ulozeno = KU.normalizuj(d); if (S.rezim === 'kurz') PROFI.kurz(); PROFI.zmenaJinde(); });
  addEventListener('hashchange', () => { S.opakovane = false; S.kurz = false; zHashe(); });
  const PROFI = OTISKY_PROFI.pripoj({ $, S, K, C, okA, okB, MODUL, NAZVY, UROVNE, ZAVERY, STAVY, tl, verdikt, zpetZnovu, dal, klic, klicSkod, proc, zmena, obnov, panel, zapis, zadani, rezim, nove, dve, adresa, prepni, cekani, uprav, dnes, nahodne, stahni, ulozPdf, naObrazy, uvolni, doNahledu, doTisku: async p => { tiskne = ''; await doTisku(p); }, vyprazdniTisk() { if (tiskne !== 'list') $('tisk').innerHTML = ''; }, get ulozeno() { return ulozeno; } });
  window.OTISKY_UI = { S, G, okA, okB, PROFI, pocitej, dilny, get genO() { return genO; }, get ulozeno() { return ulozeno; } };
  if (!zHashe()) zadani('vzor', ulozeno.uroven.vzor);
})();
