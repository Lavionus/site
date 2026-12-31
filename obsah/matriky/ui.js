/* Průvodce matrikami – stránka: pohledy, uložení, dialogy, tisk. Výpočty jsou v jadro.js a denik.js. */
(function () {
'use strict';
const M = MATRIKY, D = MATRIKY_DATA, V = MATRIKY_VZORY.VZORY, S = MATRIKY_SLOVNIK, P = MATRIKY_DENIK, K = M.K;
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const obsah = $('obsah'), KLIC = 'webapp_matriky', vlastniKlic = (o, k) => !!o && Object.hasOwn(o, k);
/* úložiště může prohlížeč zakázat úplně (výjimka už při sáhnutí na localStorage); stránka pak běží jen v paměti */
const LS = { cti: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, klice: () => { try { return Object.keys(localStorage); } catch (e) { return []; } }, smaz: k => { try { localStorage.removeItem(k); return true; } catch (e) { return false; } } };
const dnes = () => { const d = new Date(); return M.isoZ({ r: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() }); };
const LETOS = +dnes().slice(0, 4);
const den = x => `${x.d}. ${x.m}. ${x.r}`, denDlouze = x => `${x.d}. ${K.MESICE_GEN[x.m - 1]} ${x.r}`;
const vyber = (volby, akt) => volby.map(([h, t]) => `<option value="${esc(h)}"${String(h) === String(akt) ? ' selected' : ''}>${esc(t)}</option>`).join('');

/* ---------- písmo ---------- */
const kurent = t => K.prevod(t).map(u => (u.d ? `<span class="dia${u.z === u.z.toUpperCase() ? ' vel' : ''}" data-d="${esc(u.d)}">${esc(u.z)}</span>` : esc(u.z))).join('');
const psane = (t, pismo) => (pismo === 'kurent' ? kurent(t) : esc(t));
const tridaPisma = p => ({ kurent: 'k', kurziva: 'kurz', latka: 'latka' }[p]);

/* ---------- nastavení ---------- */
const POHLEDY = ['kam', 'lhuty', 'rozbor', 'slovnik', 'datum', 'denik', 'stul', 'trenink', 'prameny', 'dopisy', 'vylet'];
const VYZNANI = { kat: 'katolické', ev: 'evangelické', zid: 'židovské', civ: 'bez vyznání (civilní matrika)', voj: 'vojenská matrika' };
const VYCHOZI = { pohled: 'kam', misto: ['Pelhřimov', 'Pelhřimov', 'Pelhřimov'], okres: -1, archiv: '', typ: 'N', rok: 1868, vyz: 'kat', vzor: 'n-de', usek: 0, pismo: 'auto', skryt: false, druh: '', zeme: 'cechy', lDatum: '14. 2. 1990', lTyp: 'Z', lVztah: '9', cast: 'osoby', denik: 'ukazka', export: {}, vyvod: '', gen: 4, prOtazka: '', prRok: 0, prArchiv: '', trUroven: 'casti', trJazyk: 'de', trPismo: 'auto', dopis: 'archiv', dopisUd: 'N', snimek: '' };
let nast = (() => {
  let n = {}; try { n = JSON.parse(localStorage.getItem(KLIC + '_nastaveni')) || {}; } catch (e) { n = {}; }
  const v = { ...VYCHOZI }; for (const k of Object.keys(v)) if (typeof n[k] === typeof v[k] && Array.isArray(n[k]) === Array.isArray(v[k])) v[k] = n[k];
  if (!POHLEDY.includes(v.pohled)) v.pohled = 'kam'; if (!D.TYPY[v.typ]) v.typ = 'N'; if (!vlastniKlic(VYZNANI, v.vyz)) v.vyz = 'kat'; if (!V.some(x => x.id === v.vzor)) v.vzor = 'n-de'; if (!D.PRECHOD[v.zeme]) v.zeme = 'cechy'; if (!D.LHUTY[v.lTyp]) v.lTyp = 'Z';
  if (v.archiv && !D.ARCHIVY[v.archiv]) v.archiv = ''; if (!(Number.isInteger(v.rok) && v.rok >= 1500 && v.rok <= 2100)) v.rok = 1868; if (!v.export) v.export = {}; if (!(Number.isInteger(v.gen) && v.gen >= 3 && v.gen <= 6)) v.gen = 4; if (!(Number.isInteger(v.prRok) && (v.prRok === 0 || v.prRok >= 1500 && v.prRok <= 2100))) v.prRok = 0;
  if (!(Number.isInteger(v.okres) && v.okres >= -1 && v.okres < MATRIKY_MAPA.length)) v.okres = -1; if (!Number.isInteger(v.usek) || v.usek < 0) v.usek = 0; if (!v.misto.every(x => typeof x === 'string')) v.misto = VYCHOZI.misto;
  if (v.druh && !vlastniKlic(S.DRUHY, v.druh)) v.druh = ''; if (!['auto', 'kurent', 'kurziva', 'latka'].includes(v.pismo)) v.pismo = 'auto'; if (v.prArchiv && (!D.ARCHIVY[v.prArchiv] || ['na', 'vha'].includes(v.prArchiv))) v.prArchiv = ''; if (!vlastniKlic(MATRIKY_PRAMENY.OTAZKY, v.prOtazka)) v.prOtazka = '';
  if (!['osoby', 'hledani', 'chybi', 'vyvod'].includes(v.cast)) v.cast = 'osoby'; if (!(+v.lVztah >= 0 && +v.lVztah < D.RODINA.length + D.JINI.length && /^\d+$/.test(v.lVztah))) v.lVztah = '9';
  return v;
})();
const ulozNast = () => { try { localStorage.setItem(KLIC + '_nastaveni', JSON.stringify(nast)); } catch (e) { /* nastavení není nezbytné */ } };

/* ---------- uložení deníků ---------- */
let projekt = null, ulozeny = false, zpet_ = [], znovu_ = [], chybaUlozeni = false;
const klicP = i => `${KLIC}_projekt_${i}`;
const seznamDeniku = () => { const v = [], kolik = x => (Array.isArray(x) ? x.length : 0); for (const k of LS.klice()) if (k.startsWith(KLIC + '_projekt_')) { let p = null; try { p = JSON.parse(LS.cti(k)); } catch (e) { /* poškozený se odloží při otevření */ } p = p && typeof p === 'object' ? p : {}; v.push({ id: k.slice((KLIC + '_projekt_').length), nazev: typeof p.nazev === 'string' && p.nazev || 'Deník', zmeneno: typeof p.zmeneno === 'string' ? p.zmeneno : '', osob: kolik(p.osoby), hledani: kolik(p.hledani) }); } return v.sort((a, b) => b.zmeneno.localeCompare(a.zmeneno)); };
function nactiDenik(i) {
  const s = LS.cti(klicP(i));
  if (s === null) return null;
  let j = null; try { j = JSON.parse(s); const p = P.normalizuj(j); p.id = i; return p; } catch (e) {   // klíč, pod kterým deník leží, má přednost před id uvnitř
    if (j && +j.v > P.VERZE) { setTimeout(() => Dialog.chyba(e.message + '. Zatím jsme otevřeli ukázku, uložený deník zůstal beze změny.'), 300); return null; }
    // nečitelný záznam se nikdy nemaže, jen se odloží pod jiný klíč
    try { localStorage.setItem(`${KLIC}_poskozeno_${Date.now()}`, s); localStorage.removeItem(klicP(i)); } catch (x) { /* zůstane na místě */ }
    setTimeout(() => Dialog.chyba('Uložený deník se nepodařilo přečíst. Nechali jsme ho stranou; otevřete Soubor → Automatické zálohy a vraťte poslední verzi.'), 300);
    return null;
  }
}
function otevriDenik(i) {
  const p = nactiDenik(i); projekt = p || P.ukazka(); ulozeny = !!p; nast.denik = projekt.id; zpet_ = []; znovu_ = []; ulozNast(); tlacitka();
}
function ulozDenik() {
  projekt.zmeneno = new Date().toISOString();
  try { localStorage.setItem(klicP(projekt.id), JSON.stringify(projekt)); ulozeny = true; chybaUlozeni = false; }
  catch (e) { if (!chybaUlozeni) Dialog.chyba(`${MATRIKY_STUL.jePlno(e) ? 'Deník se nevešel do úložiště prohlížeče.' : 'Prohlížeč ukládání nedovolil, deník drží jen do zavření stránky.'} Hned si ho uložte do souboru: Soubor → Uložit zálohu.`); chybaUlozeni = true; }
}
/* jediná cesta, kterou se deník mění: snímek pro Zpět, změna, uložení, překreslení */
function zmen(fce) {
  const pred = JSON.stringify(projekt); fce(projekt); const po = JSON.stringify(projekt); if (pred === po) return false;
  zpet_.push(pred); if (zpet_.length > 100) zpet_.shift(); znovu_ = []; ulozDenik(); zalohujObcas(); tlacitka(); if (nast.pohled === 'denik') kresli(); return true;
}
function krok(z, do_) { if (!z.length) return; do_.push(JSON.stringify(projekt)); projekt = P.normalizuj(JSON.parse(z.pop())); ulozDenik(); tlacitka(); prepni('denik'); }
/* pracovní stůl má vlastní Zpět a Znovu: { zpet, znovu, muze: () => [bool, bool] } */
const HISTORIE = {};
function tlacitka() { const h = HISTORIE[nast.pohled], [a, b] = h ? h.muze() : [zpet_.length, znovu_.length]; $('zpet').disabled = !a; $('znovu').disabled = !b; }
const vzad = () => { const h = HISTORIE[nast.pohled]; if (h) h.zpet(); else krok(zpet_, znovu_); }, vpred = () => { const h = HISTORIE[nast.pohled]; if (h) h.znovu(); else krok(znovu_, zpet_); };
$('zpet').onclick = vzad; $('znovu').onclick = vpred;
// druhá karta změnila stejný deník → převzít, ať ho tahle karta nepřepíše starým stavem
addEventListener('storage', e => {
  if (e.key !== klicP(projekt.id) || !e.newValue) return;
  try { const p = P.normalizuj(JSON.parse(e.newValue)); zpet_.push(JSON.stringify(projekt)); projekt = p; ulozeny = true; tlacitka(); if (nast.pohled === 'denik' && !document.querySelector('dialog.okno[open]')) kresli(); Dialog.info('Deník se změnil v jiné kartě, načetli jsme novou podobu.'); } catch (x) { /* ponecháme svůj stav */ }
});

/* automatické zálohy do IndexedDB */
let db_ = null;
const db = () => (db_ = db_ || new Promise((ok, ne) => { const r = indexedDB.open(KLIC, 1); r.onupgradeneeded = () => r.result.createObjectStore('zalohy', { keyPath: 'k', autoIncrement: true }); r.onsuccess = () => ok(r.result); r.onerror = () => ne(r.error); }).catch(e => { db_ = null; throw e; }));
const sklad = async (rezim, f) => { const d = await db(); return new Promise((ok, ne) => { const t = d.transaction('zalohy', rezim), r = f(t.objectStore('zalohy')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ne(t.error); }); };
let posledniZaloha = 0;
async function zalohuj(duvod, data) {
  const s = data || JSON.stringify(projekt);
  try { await sklad('readwrite', o => o.add({ cas: Date.now(), duvod, nazev: JSON.parse(s).nazev, data: s })); posledniZaloha = Date.now(); const k = await sklad('readonly', o => o.getAllKeys()); if (k.length > 40) await sklad('readwrite', o => { for (const x of k.slice(0, k.length - 40)) o.delete(x); }).catch(() => {}); return true; } catch (e) { return false; /* záloha navíc; hlavní uložení běží v localStorage */ }
}
function zalohujObcas() { if (Date.now() - posledniZaloha > 600000) { posledniZaloha = Date.now(); zalohuj('při práci'); } }

/* ---------- společné prvky ---------- */
const STAVY = { ok: 'otevřeno ' + D.OVERENO_DNE, cast: 'otevře se, obsah celý neověřen', ne: 'nám se neotevřelo' };
const odkaz = (url, text, stav, popis) => `<li><a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a> <span class="stav ${stav}">${STAVY[stav]}</span>${popis ? `<small>${esc(popis)}</small>` : ''}</li>`;
const prepinac = (id, volby, akt) => `<div class="prep" id="${id}" role="group">${volby.map(([h, t]) => `<button type="button" class="btn mini" data-h="${esc(h)}" aria-pressed="${String(h) === String(akt)}">${esc(t)}</button>`).join('')}</div>`;
const naPrepinac = (id, f) => { $(id).onclick = e => { const b = e.target.closest('button[data-h]'); if (!b) return; $(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); f(b.dataset.h); }; };
function stahni(nazev, text, typ) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: typ })); a.download = nazev; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const doSouboru = s => M.bezDia(s).replace(/ /g, '_').slice(0, 60) || 'denik';
function tiskni(html) { $('tisk').innerHTML = html; const t = document.title; document.title = 'Průvodce matrikami'; window.print(); document.title = t; }
async function kopiruj(t) { try { await navigator.clipboard.writeText(t); Dialog.info('Zkopírováno'); } catch (e) { Dialog.chyba('Prohlížeč nedovolil kopírování. Označte text a zkopírujte ho ručně.'); } }

/* ================= KAM PRO MATRIKU ================= */
let mista = null, okresy = null, mistaSlib = null;
function nactiMista() {
  return (mistaSlib = mistaSlib || new Promise((ok, ne) => { const s = document.createElement('script'); s.src = 'matriky/mista.js'; s.onload = () => { okresy = MATRIKY_MISTA.okresy; mista = M.rozbalMista(MATRIKY_MISTA); ok(); }; s.onerror = () => { mistaSlib = null; s.remove(); ne(new Error('mista')); }; document.head.append(s); }));
}
const mojeMisto = () => (mista && nast.misto.length === 3 ? mista.find(m => m.nazev === nast.misto[0] && m.obec === nast.misto[1] && m.okres === nast.misto[2]) : null);
const popisMista = m => (m.cast ? `${m.nazev}, část obce ${m.obec}` : m.nazev);
function kam() {
  obsah.innerHTML = `<h2>Kam pro matriku</h2><p class="uvod">Napište obec, odkud rodina pocházela, nebo klikněte na okres v mapě. Matriky mají archivy rozdělené podle krajů z let 1960 až 2000, proto se území od dnešních krajů místy liší.</p>
  <div class="dva"><div>
    <div class="mriz" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">
      <label class="pole" style="grid-column:1/-1">Obec nebo část obce<span class="naseptavac"><input class="vstup" id="obec" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="navrhy" placeholder="např. Harrachov"><ul id="navrhy" role="listbox" hidden></ul></span></label>
      <label class="pole">Zápis o<select class="vstup" id="typ">${vyber(Object.entries(D.TYPY).map(([k, v]) => [k, v[2].toLowerCase()]), nast.typ)}</select></label>
      <label class="pole">Přibližný rok<input class="vstup" id="rok" type="number" min="1500" max="${LETOS}" value="${nast.rok}"></label>
      <label class="pole">Vyznání<select class="vstup" id="vyz">${vyber(Object.entries(VYZNANI), nast.vyz)}</select></label>
    </div>
    <div class="mapa" id="mapa"></div>
    <label class="pole" style="max-width:320px;margin-top:8px">nebo vyberte okres<select class="vstup" id="okres"></select></label>
    <div style="margin-top:14px"><div class="tise" style="margin-bottom:6px">nebo rovnou archiv</div>${prepinac('archivy', Object.entries(D.ARCHIVY).map(([k, a]) => [k, a.kratce]), nast.archiv)}</div>
  </div><div class="vysledek" id="vysledek" aria-live="polite"><p class="tise">Načítám seznam obcí…</p></div></div>`;
  $('typ').onchange = e => { nast.typ = e.target.value; ulozNast(); vysledek(); };
  $('vyz').onchange = e => { nast.vyz = e.target.value; if (['zid', 'voj'].includes(nast.vyz)) nast.archiv = ''; ulozNast(); vysledek(); };   // židovské a vojenské matriky nejsou v oblastních archivech
  $('rok').oninput = e => { const r = +e.target.value; if (r >= 1500 && r <= LETOS) { nast.rok = r; ulozNast(); vysledek(); } };
  naPrepinac('archivy', h => { nast.archiv = h; nast.misto = []; nast.okres = -1; $('obec').value = ''; $('okres').value = ''; ulozNast(); mapa(); vysledek(); });
  nactiMista().then(() => { if (nast.pohled !== 'kam') return; pripravKam(); }).catch(() => { $('vysledek').innerHTML = '<div class="zprava pozor">Seznam obcí se nenačetl. Zkontrolujte připojení a obnovte stránku; archiv můžete zatím vybrat vlevo dole.</div>'; });
}
function pripravKam() {
  const m = mojeMisto(); $('obec').value = m ? m.nazev : '';
  $('okres').innerHTML = '<option value="">–</option>' + okresy.map((o, i) => [i, o[0]]).sort((a, b) => a[1].localeCompare(b[1], 'cs')).map(([i, t]) => `<option value="${i}">${esc(t)}</option>`).join('');
  $('okres').value = m ? m.okresIdx : nast.okres >= 0 ? nast.okres : '';
  $('okres').onchange = e => { if (e.target.value !== '') volbaOkresu(+e.target.value); };
  $('mapa').innerHTML = `<svg viewBox="0 0 663 383" role="img" aria-label="Mapa okresů obarvená podle příslušného archivu">${MATRIKY_MAPA.map((o, i) => `<path d="${o[0]}" data-i="${i}" data-a="${okresy[i][1]}" style="--h:${D.ARCHIVY[okresy[i][1]].odstin}"><title>${esc(okresy[i][0])} – ${esc(D.ARCHIVY[okresy[i][1]].kratce)}</title></path>`).join('')}<circle r="6" hidden></circle>${Object.values(D.ARCHIVY).filter(a => a.na.length).map(a => `<text x="${a.na[0]}" y="${a.na[1]}">${esc(a.kratce.replace(/^(SOA|MZA|ZA) (?!Praha)/, '').replace('Hradec Králové', 'Hradec Kr.'))}</text>`).join('')}</svg>`;
  $('mapa').onclick = e => { const p = e.target.closest('path'); if (p) volbaOkresu(+p.dataset.i); };
  naseptavac(); mapa(); vysledek();
}
function volbaOkresu(i) { nast.okres = i; nast.misto = []; nast.archiv = ''; $('obec').value = ''; $('okres').value = i; ulozNast(); mapa(); vysledek(); }
function volbaMista(m) { nast.misto = [m.nazev, m.obec, m.okres]; nast.okres = -1; nast.archiv = ''; $('obec').value = m.nazev; $('okres').value = m.okresIdx; ulozNast(); mapa(); vysledek(); }
function naseptavac() {
  const i = $('obec'), u = $('navrhy'); let n = [], akt = -1;
  const zavri = () => { u.hidden = true; i.setAttribute('aria-expanded', 'false'); i.removeAttribute('aria-activedescendant'); akt = -1; };
  const oznac = k => { akt = k; [...u.children].forEach((l, j) => l.setAttribute('aria-selected', String(j === k))); if (u.children[k]) { u.children[k].scrollIntoView({ block: 'nearest' }); i.setAttribute('aria-activedescendant', 'n' + k); } };
  const ukaz = () => { n = M.najdiMisto(mista, i.value, 14); if (!i.value.trim()) return zavri(); u.innerHTML = n.length ? n.map((m, k) => `<li role="option" id="n${k}" data-k="${k}" aria-selected="false"><span>${esc(m.nazev)}</span><small>${m.cast ? 'část obce ' + esc(m.obec) + ', ' : ''}okres ${esc(m.okres)}</small></li>`).join('') : '<li role="option" aria-disabled="true"><small>Takovou obec neznáme. Zkuste kratší název; zaniklé obce hledejte pod sousední vsí nebo v lexikonu ČSÚ.</small></li>'; u.hidden = false; i.setAttribute('aria-expanded', 'true'); akt = -1; };
  i.oninput = ukaz; i.onfocus = () => i.select();
  i.onkeydown = e => {
    if (e.key === 'ArrowDown' && n.length) { e.preventDefault(); if (u.hidden) ukaz(); oznac(Math.min(n.length - 1, akt + 1)); } else if (e.key === 'ArrowUp' && n.length) { e.preventDefault(); oznac(Math.max(0, akt - 1)); }
    else if (e.key === 'Enter' && !u.hidden && n.length) { e.preventDefault(); volbaMista(n[Math.max(0, akt)]); zavri(); } else if (e.key === 'Escape') zavri();
  };
  u.onmousedown = e => { e.preventDefault(); const l = e.target.closest('[data-k]'); if (l) { volbaMista(n[+l.dataset.k]); zavri(); } };
  i.onblur = () => setTimeout(zavri, 150);
}
const vybranyArchiv = () => { const m = mojeMisto(); return nast.archiv || (m ? m.archiv : nast.okres >= 0 && okresy ? okresy[nast.okres][1] : ''); };
function mapa() {
  const svg = $('mapa') && $('mapa').querySelector('svg'); if (!svg) return;
  const m = mojeMisto(), a = vybranyArchiv(), io = m ? m.okresIdx : nast.okres;
  svg.querySelectorAll('path').forEach(p => { p.classList.toggle('jine', !!a && p.dataset.a !== a); p.classList.toggle('vybrany', +p.dataset.i === io); });
  const v = svg.querySelector('path.vybrany'), c = svg.querySelector('circle'); if (v) svg.insertBefore(v, c);
  c.toggleAttribute('hidden', !m); if (m) { c.setAttribute('cx', (m.lon - 12.05) * 96.795); c.setAttribute('cy', (51.08 - m.lat) * 149.85); }
  $('archivy').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.h === M.kterySbor(a, nast.archiv ? '' : nast.vyz, nast.rok))));
}
function vysledek() {
  const v = $('vysledek'), m = mojeMisto(), uz = vybranyArchiv(); mapa();
  if (!uz && !(['zid', 'voj'].includes(nast.vyz) && nast.rok < 1950)) { v.innerHTML = '<div class="deska prazdno"><p>Napište obec nebo klikněte na okres v mapě.</p></div>'; return; }
  const ka = nast.archiv || M.kterySbor(uz, nast.vyz, nast.rok), a = D.ARCHIVY[ka], l = M.lhuta(nast.typ, { r: nast.rok }, dnes()), t = D.TYPY[nast.typ], vlastni = ['na', 'vha'].includes(ka);
  const kde = m ? `${popisMista(m)}, okres ${m.okres}` : nast.okres >= 0 ? `okres ${okresy[nast.okres][0]}` : a.uzemi;
  const poz = [];
  if (m && !vlastni) {
    if (m.puvodni) poz.push(m.zmena ? `Obec dnes patří do okresu ${m.okres}, ale matriky zůstaly u archivu původního okresu ${m.puvodni}.` : `Obec patřila do roku 2003 do okresu ${m.puvodni}. Na archivu se tím nic nemění.`);
    if (m.hranice) poz.push(`Asi ${String(m.hranice.km).replace('.', ',')} km odsud začíná území jiného archivu (${D.ARCHIVY[m.hranice.archiv].kratce}). Farnost mohla ležet za hranicí, zkuste oba.`);
  }
  if (vlastni) { if (l.uschova !== 'archiv') poz.push(`Knihy tohoto druhu má ${ka === 'na' ? 'Národní archiv' : 'Vojenský historický archiv'}, ne obecní matriční úřad. U zápisů, kterým ještě běží lhůta, se nejdřív zeptejte přímo tam.`); }
  else if (l.uschova === 'urad') poz.push(`Kniha s tímto zápisem je podle zákona ještě u matričního úřadu: do archivu odchází nejdřív ${l.letUschova} let po posledním zápisu.`);
  else if (l.uschova === 'nejiste' || l.archivOd.r > LETOS - 12) poz.push(`Kniha je na rozhraní: lhůta ${l.letUschova} let běží od posledního zápisu v knize, takže může být v archivu i ještě u matričního úřadu.`);
  if (l.pristup === 'omezeny') poz.push(`Zápis je zatím přístupný jen rodině a úřadům, všem až od roku ${l.volnyOd.r}. Podrobnosti v záložce Lhůty.`);
  const farnost = D.FARNOST.filter(f => !f[4].length || f[4].includes(ka));
  v.innerHTML = `<div class="deska" style="--h:${a.odstin}">
    <h3 class="archiv">${esc(a.nazev)}</h3><p class="tise">${esc(kde)}${!m && nast.okres < 0 ? '' : ` · ${t[2].toLowerCase()} kolem roku ${nast.rok}`}</p>
    ${poz.map(x => `<div class="zprava pozor">${esc(x)}</div>`).join('')}
    <ol class="kroky">
      <li><h4>Otevřete matriky</h4><ul class="odkazy">${odkaz(a.digi[0], a.digi[1], a.digi[2])}${(a.dalsi || []).filter(x => !farnost.some(f => f[0] === x[0])).map(x => odkaz(x[0], x[1], x[2])).join('')}${a.web[0] !== a.digi[0] ? odkaz(a.web[0], 'Web archivu', a.web[1]) : ''}</ul><p class="tise" style="margin-top:8px">${esc(a.tip)}</p></li>
      ${vlastni ? '' : `<li><h4>Zjistěte farnost</h4><p>Matriky se vedly podle farností, ne podle obcí. Digitální archivy umějí hledat i podle názvu vsi. Když to nevyjde, pomohou tyto pomůcky:</p><ul class="odkazy">${farnost.map(f => odkaz(f[0], f[1], f[3], f[2])).join('')}</ul></li>`}
      <li><h4>Co v knize čekat kolem roku ${nast.rok}</h4>${M.coCekat(nast.rok, nast.vyz).map(x => `<p>${esc(x)}</p>`).join('')}</li>
      <li><h4>Když kniha není na internetu</h4><p>${vlastni ? 'Obraťte se na badatelnu archivu. Nový rodný, oddací nebo úmrtní list ze zápisu, který leží v tomto archivu, vystaví Úřad městské části Praha 1 (§ 56 zákona o matrikách).' : `Mladší knihy má matriční úřad, adresu najdete v <a href="${esc(D.DALSI_ODKAZY[2][0])}" target="_blank" rel="noopener">seznamu matričních úřadů</a>. Starší kniha může být převzatá, ale ještě nenafocená; pak pomůže badatelna archivu.`} Odkazy na všechny archivy drží i <a href="${esc(D.DALSI_ODKAZY[0][0])}" target="_blank" rel="noopener">rozcestník Národního archivního portálu</a>.</p><p>Matriky končí? Zkuste <button class="odk" data-prejdi="prameny" data-rok="${nast.rok}" data-arch="${ka}">sčítání lidu, gruntovní knihy a další prameny</button>.</p></li>
    </ol><div class="radek" style="margin-top:14px"><button class="btn hlavni" id="kamDenik">Zapsat hledání do deníku</button></div></div>`;
  $('kamDenik').onclick = () => formHledani({ druh: nast.typ, archiv: ka, od: String(nast.rok), do: String(nast.rok), pozn: m ? popisMista(m) : '' });
}

/* ================= LHŮTY ================= */
function lhuty() {
  const vztahy = [...D.RODINA, ...D.JINI];
  obsah.innerHTML = `<h2>Kdy a komu je zápis přístupný</h2><p class="uvod">Podle zákona o matrikách ve znění od 20. listopadu 2026. Rozhodují dvě různé lhůty: jedna o tom, kde kniha leží, druhá o tom, kdo do ní smí.</p>
  <div class="dva"><div class="deska"><div class="mriz">
    <label class="pole">Zápis o<select class="vstup" id="lTyp">${vyber(Object.entries(D.TYPY).map(([k, v]) => [k, v[2].toLowerCase()]), nast.lTyp)}</select></label>
    <label class="pole">Datum nebo rok zápisu<input class="vstup" id="lDatum" value="${esc(nast.lDatum)}" placeholder="14. 2. 1990"></label>
    <label class="pole" style="grid-column:1/-1">Kdo jsem k člověku ze zápisu<select class="vstup" id="lVztah">${vyber(vztahy.map((x, i) => [i, x]), nast.lVztah)}</select></label>
  </div><div id="lVysledek" aria-live="polite" style="margin-top:14px"></div></div>
  <div><h3>Přehled</h3><div class="tabulka"><table class="cisla"><thead><tr><th>Kniha</th><th>U matričního úřadu</th><th>Přístup pro každého</th></tr></thead><tbody>
    ${Object.entries(D.LHUTY).map(([k, l]) => `<tr><td>${D.TYPY[k][2]}</td><td>${l.uschova} let od posledního zápisu</td><td>${l.pristup} let od zápisu</td></tr>`).join('')}</tbody></table></div>
    <p class="tise" style="margin-top:10px">Úmrtí je volně přístupné už po 30 letech, i když kniha leží ještě desítky let na úřadě. Totéž platí pro druhopisy a sbírky listin vedené do konce roku 1958.</p>
    <h3 style="margin-top:18px">Poplatky matričního úřadu</h3><div class="tabulka"><table><tbody>${D.POPLATKY.map(p => `<tr><td>${esc(p[0])}</td><td>${esc(p[1])}</td></tr>`).join('')}</tbody></table></div>
    <p class="tise" style="margin-top:10px">Studium matrik v archivu poplatku nepodléhá, za kopie a rešerše si archiv účtuje podle svého ceníku.</p></div></div>
  <details id="zadost"><summary>Připravit žádost matričnímu úřadu</summary><div class="dva" style="margin-top:12px"><form class="mriz" id="zForm" autocomplete="off">
    ${[['urad', 'Matriční úřad (název a adresa)', 'Městský úřad Pelhřimov'], ['jmeno', 'Vaše jméno', ''], ['naroz', 'Vaše datum narození', ''], ['adresa', 'Vaše adresa', ''], ['kontakt', 'Telefon nebo e-mail', ''], ['osoba', 'Koho se zápis týká', ''], ['misto', 'Obec události', '']].map(([k, t, p]) => `<label class="pole">${t}<input class="vstup" name="${k}" placeholder="${esc(p)}"></label>`).join('')}
    <label class="pole">Žádám o<select class="vstup" name="co"><option value="vypis">doslovný výpis z matriky</option><option value="doklad">matriční doklad (nový list)</option><option value="nahled">nahlédnutí do knihy</option></select></label></form>
    <div><div class="deska latka" id="zText" style="line-height:1.6"></div><p class="tise" style="margin-top:8px">Údaje se nikam neukládají ani neposílají. Typ zápisu, datum a vztah se berou z formuláře nahoře.</p><div class="radek"><button class="btn hlavni" id="zTisk">Vytisknout</button><button class="btn" id="zKopie">Zkopírovat text</button></div></div></div></details>`;
  const prepocti = () => {
    nast.lTyp = $('lTyp').value; nast.lDatum = $('lDatum').value.slice(0, 40); nast.lVztah = $('lVztah').value; ulozNast();
    const d = P.datum(nast.lDatum), v = $('lVysledek');
    if (!d || !['=', 'asi'].includes(d.typ) || d.r > LETOS) { v.innerHTML = '<div class="zprava pozor">Zadejte rok nebo celé datum, například 1931 nebo 14. 2. 1931.</div>'; zadost(null); return; }
    const l = M.lhuta(nast.lTyp, d.d ? d : { r: d.r }, dnes()), rod = +nast.lVztah < D.RODINA.length, kdo = vztahy[+nast.lVztah], os = +nast.lVztah === 0;
    const pristup = l.pristup === 'volny' ? ['dobra', `Zápis je přístupný každému.`, `Od zápisu uplynulo víc než ${l.letPristup} let. Nahlédnout, dostat výpis i nový matriční doklad může kdokoli, vztah dokládat nemusíte (§ 25b).`]
      : rod ? ['dobra', 'K zápisu máte přístup už teď.', `${os ? 'Jako osoba, které se zápis týká,' : `Jako ${kdo.split(',')[0]} té osoby`} máte právo nahlédnout a dostat výpis nebo doklad (§ 25). Vezměte si průkaz a doklady, které příbuzenství prokážou.`]
      : l.pristup === 'nejiste' ? ['pozor', 'Letos lhůta končí.', `Volně přístupný bude zápis ${l.letPristup} let po svém datu. Zadejte přesný den.`]
      : ['pozor', `Zatím ne, volně přístupný bude od ${den(l.volnyOd)}.`, `Mezi oprávněné příbuzné zákon počítá manžela nebo partnera, rodiče, děti, sourozence, prarodiče, vnuky a pravnuky. Dřív se k zápisu dostanete s plnou mocí od někoho z nich (podpis musí být ověřený), nebo když doložíte, že ho potřebujete k uplatnění svých práv před úřady.${nast.lTyp === 'Z' ? ' Úmrtní list dostane i ten, kdo prokáže právní zájem, žil se zemřelým ve společné domácnosti nebo mu vypravil pohřeb.' : ''}`];
    const kde = l.uschova === 'urad' ? `Kniha je u matričního úřadu, do archivu může přejít nejdřív ${den(l.archivOd)}.` : l.uschova === 'nejiste' ? 'Kniha bude nejspíš ještě u matričního úřadu; lhůta k předání archivu končí nejdřív letos.' : `Kniha může být v archivu. Předává se až ${l.letUschova} let po posledním zápisu, takže pokud se do ní psalo dlouho, bude pořád na úřadě.`;
    v.innerHTML = `<div class="zprava ${pristup[0]}"><p class="velke" style="margin-top:0">${esc(pristup[1])}</p><p>${esc(pristup[2])}</p></div><p>${esc(kde)}</p>`;
    zadost(d, l, rod ? kdo : '');
  };
  const zadost = (d, l, vztah) => {
    const f = Object.fromEntries(new FormData($('zForm')).entries()), x = (s, n) => (s && s.trim() ? esc(s.trim()) : `<span style="color:var(--text-muted)">[${n}]</span>`), t = D.TYPY[nast.lTyp];
    const co = { vypis: 'o vydání doslovného výpisu ze zápisu', doklad: `o vydání ${{ N: 'rodného', O: 'oddacího', Z: 'úmrtního' }[nast.lTyp]} listu podle zápisu`, nahled: 'o nahlédnutí do zápisu' }[f.co];
    $('zText').innerHTML = `<div class="dopis"><p>${x(f.jmeno, 'jméno')}, narozen(a) ${x(f.naroz, 'datum')}<br>${x(f.adresa, 'adresa')}<br>${x(f.kontakt, 'telefon nebo e-mail')}</p><p>${x(f.urad, 'matriční úřad')}</p><p><b>Žádost ${co}</b></p>
      <p>Žádám ${co} v matrice ${t[1]}: ${x(f.osoba, 'jméno osoby')}, datum ${t[0]}: ${d ? esc(P.datumText(nast.lDatum)) : '[datum]'}, ${x(f.misto, 'obec')}.</p>
      <p>${!d ? '' : l.pristup === 'volny' ? `Od provedení zápisu uplynulo více než ${l.letPristup} let, žádám proto podle § 25b zákona č. 301/2000 Sb., o matrikách.` : vztah ? `Žádám podle § 25 zákona č. 301/2000 Sb., o matrikách. K osobě ze zápisu mám tento vztah: ${esc(vztah)}. Příslušné doklady přikládám.` : 'Žádám podle § 25 zákona č. 301/2000 Sb., o matrikách. Důvod a oprávnění dokládám v příloze.'}</p>
      <p>Prosím o sdělení výše správního poplatku a způsobu jeho úhrady.</p><p>V ................................ dne ....................</p><p>podpis ................................</p></div>`;
  };
  for (const i of ['lTyp', 'lVztah']) $(i).onchange = prepocti; $('lDatum').oninput = prepocti; $('zForm').oninput = prepocti; $('zForm').onsubmit = e => e.preventDefault();
  $('zTisk').onclick = () => tiskni($('zText').innerHTML); $('zKopie').onclick = () => kopiruj($('zText').innerText);
  prepocti();
}

/* ================= ROZBOR ZÁPISU ================= */
const JAZ = { la: 'latinsky', de: 'německy', cs: 'česky' }, ODSTINY = { datum: 35, vek: 35, cas: 35, jmeno: 210, povolani: 145, smrt: 0, rodina: 285, misto: 185, udalost: 60, zkratka: 320, slovo: 230 };
const NAZVY = { datum: 'datum a věk', jmeno: 'jméno', povolani: 'povolání', smrt: 'příčina smrti', rodina: 'příbuzenství', misto: 'místo', udalost: 'úřední výraz', zkratka: 'zkratka', slovo: 'drobné slovo' };
let vlastni = '';
function rozborHtml(text, rok) {
  const c = M.rozborTextu(text.slice(0, 20000), rok), druhy = [...new Set(c.filter(x => x.druh !== 'text').map(x => (x.druh === 'vek' || x.druh === 'cas' ? 'datum' : x.druh)))];
  return `<div class="deska"><div class="rozbor latka">${c.map(x => (x.druh === 'text' ? esc(x.t) : `<ruby style="--h:${ODSTINY[x.druh] ?? 210}" title="${esc([x.pozn, x.presne === false ? 'podle podobného tvaru, ověřte' : ''].filter(Boolean).join('; '))}">${esc(x.t)}<rt>${esc(x.cs)}${x.presne === false ? '?' : ''}</rt></ruby>`)).join('')}</div>
      <div class="legenda">${druhy.map(d => `<span><i style="--h:${ODSTINY[d]}"></i>${NAZVY[d]}</span>`).join('')}</div><p class="tise" style="margin-top:8px">Otazník za překladem znamená, že slovo sedí jen podle koncovky. Nezvýrazněná slova slovník nezná, často jde o příjmení a místa.</p></div>`;
}
function rozbor() {
  const v = V.find(x => x.id === nast.vzor), pismo = nast.pismo === 'auto' ? (v.jazyk === 'de' ? 'kurent' : 'kurziva') : nast.pismo, tp = tridaPisma(pismo);
  nast.usek = Math.min(Math.max(0, nast.usek | 0), v.pole.length - 1);
  obsah.innerHTML = `<h2>Rozbor zápisu</h2><p class="uvod">Devět vzorových zápisů jedné rodiny. <b>Všechny jsou smyšlené</b>, osoby ani vsi neexistují. Klikněte na kteroukoli část a uvidíte překlad a co se z ní dá vyčíst.</p>
  <div class="vyber" id="vzory"><span></span>${Object.values(JAZ).map(j => `<span class="hl">${j}</span>`).join('')}${['N', 'O', 'Z'].map(t => `<span class="hl vlevo">${D.TYPY[t][2]}</span>${['la', 'de', 'cs'].map(j => { const z = V.find(x => x.typ === t && x.jazyk === j); return `<button class="btn mini" data-v="${z.id}" aria-pressed="${z.id === v.id}">${z.rok}</button>`; }).join('')}`).join('')}</div>
  <div class="radek" style="margin-bottom:12px"><span class="tise">Písmo</span>${prepinac('pismo', [['auto', 'jako tehdy'], ['kurent', 'kurent'], ['kurziva', 'kurzíva'], ['latka', 'tiskací']], nast.pismo)}<button class="btn mini" id="skryt" aria-pressed="${nast.skryt}">Zkouším číst sám</button></div>
  <p class="tise">${esc(v.uvod)}</p>
  <div class="kniha" id="zapis"><div class="hlavicka"><span>${{ N: 'Matrika narozených', O: 'Matrika oddaných', Z: 'Matrika zemřelých' }[v.typ]}, farnost Olšové Podhájí</span><span>smyšlený vzor, ${v.rok}</span></div>
    ${v.souvisly ? `<div class="psane ${tp}" lang="${v.jazyk}">${v.pole.map((p, i) => `<button class="usek" data-u="${i}" aria-pressed="false">${psane(p[2], pismo)}</button>`).join(' ')}</div>`
      : `<div class="rubriky">${v.pole.map((p, i) => `<button class="rubrika${p[2].length > 70 ? ' siroka' : ''}" data-u="${i}" aria-pressed="false"><span class="rub">${esc(p[0])}</span><span class="psane ${tp}" lang="${v.jazyk}">${psane(p[2], pismo)}</span></button>`).join('')}</div>`}</div>
  <div class="deska vyklad" id="vyklad" aria-live="polite"></div>
  <details ${vlastni ? 'open' : ''} id="vlastniBox"><summary>Rozbor vlastního přepisu</summary><p style="margin-top:8px">Vložte, co jste ze zápisu přečetli, i s mezerami a otazníky. Známá slova se zvýrazní a přeloží, data a věk se převedou. Máte-li snímek zápisu, pohodlnější je <button class="odk" data-prejdi="stul">pracovní stůl</button>.</p>
    <div class="mriz" style="grid-template-columns:minmax(0,1fr)"><textarea class="vstup" id="vlastni" rows="5" placeholder="Die 12. 8bris 1758 obiit Rosalia, uxor Georgii Novák, inquilini, annorum 34, phthisi…">${esc(vlastni)}</textarea></div>
    <div class="radek" style="margin:8px 0"><label class="radek tise">Rok na stránce knihy <input class="vstup" id="vlRok" type="number" min="1500" max="1950" style="width:100px"></label><button class="btn mini" id="vlVzor">Vložit vzor nahoře</button><button class="btn mini" id="vlDenik">Uložit přepis do deníku</button></div>
    <div id="vlVysledek" aria-live="polite"></div></details>`;
  const ukaz = i => {
    nast.usek = i; ulozNast(); const p = v.pole[i];
    $('zapis').querySelectorAll('[data-u]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.u === i)));
    const skr = nast.skryt && $('vyklad').dataset.odkryto !== String(i);
    $('vyklad').innerHTML = `<h3>${esc(p[1] || p[0])}</h3>` + (skr ? '<button class="btn" id="odkryt">Ukázat přepis a překlad</button>' : `<dl>${p[0] && p[1] ? `<dt>rubrika</dt><dd class="latka">${esc(p[0])}</dd>` : ''}<dt>přepis</dt><dd class="latka">${esc(p[2])}</dd>${p[3] ? `<dt>překlad</dt><dd>${esc(p[3])}</dd>` : ''}${p[4] ? `<dt>co z toho plyne</dt><dd>${esc(p[4])}</dd>` : ''}</dl>`)
      + `<div class="radek" style="margin-top:12px"><button class="btn mini" id="uZpet"${i ? '' : ' disabled'}>← předchozí</button><button class="btn mini" id="uDal"${i < v.pole.length - 1 ? '' : ' disabled'}>další →</button></div>`;
    if (skr) $('odkryt').onclick = () => { $('vyklad').dataset.odkryto = i; ukaz(i); };
    $('uZpet').onclick = () => ukaz(i - 1); $('uDal').onclick = () => ukaz(i + 1);
  };
  $('vzory').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { nast.vzor = b.dataset.v; nast.usek = 0; ulozNast(); rozbor(); $('vzory').querySelector(`[data-v="${nast.vzor}"]`).focus(); } };
  $('zapis').onclick = e => { const b = e.target.closest('[data-u]'); if (b) ukaz(+b.dataset.u); };
  naPrepinac('pismo', h => { nast.pismo = h; ulozNast(); rozbor(); });
  $('skryt').onclick = () => { nast.skryt = !nast.skryt; ulozNast(); rozbor(); };
  const kresliVl = () => {
    vlastni = $('vlastni').value; const r = +$('vlRok').value || 0, o = $('vlVysledek'); if (!vlastni.trim()) { o.innerHTML = ''; return; }
    o.innerHTML = rozborHtml(vlastni, r);
  };
  $('vlastni').oninput = kresliVl; $('vlRok').oninput = kresliVl;
  $('vlVzor').onclick = () => { $('vlastni').value = v.pole.map(p => p[2]).join(v.souvisly ? ' ' : '\n'); $('vlRok').value = v.rok; kresliVl(); };
  $('vlDenik').onclick = () => { if (!vlastni.trim()) return Dialog.chyba('Nejdřív napište přepis.'); formHledani({ druh: nast.vzor[0].toUpperCase(), prepis: vlastni, vysledek: 'nalezeno', od: $('vlRok').value, do: $('vlRok').value, kdy: dnes() }); };
  if (vlastni) kresliVl(); ukaz(nast.usek);
}

/* ================= SLOVNÍČEK ================= */
let hledane = '';
function slovnik() {
  obsah.innerHTML = `<h2>Slovníček k matrikám</h2><p class="uvod">Latinsky, německy a česky. Hledat jde i podle tvaru v zápisu (rustici, Wenceslai) a s drobným překlepem.</p>
  <div class="radek"><input class="vstup" id="slHledej" type="search" placeholder="Hledat slovo, zkratku nebo jméno" aria-label="Hledat ve slovníčku" style="max-width:420px" value="${esc(hledane)}"><label class="radek tise"><input type="checkbox" id="slKur"> německy kurentem</label></div>
  <div style="margin:12px 0">${prepinac('slDruh', [['', 'vše'], ...Object.entries(S.DRUHY)], nast.druh)}</div><div id="slTvary"></div><div class="tabulka"><table class="slovnik"><thead><tr><th>Latinsky nebo zkratka</th><th>Německy nebo plné znění</th><th>Česky</th><th>Poznámka</th></tr></thead><tbody id="slTelo"></tbody></table></div><p class="tise" id="slPocet" aria-live="polite" style="margin-top:10px"></p>`;
  const kresli_ = () => {
    hledane = $('slHledej').value; const r = M.hledejSlovo(hledane, nast.druh), kur = $('slKur').checked;
    $('slTelo').innerHTML = r.map(x => `<tr><td>${esc(x.la)}</td><td>${kur && x.druh !== 'zkratka' ? `<span class="k" title="${esc(x.de)}">${kurent(x.de)}</span>` : esc(x.de)}</td><td>${esc(x.cs)}</td><td class="tise">${esc(x.pozn)}${x.ov === false ? `${x.pozn ? ' ' : ''}<span class="stav" title="Aspoň jedno slovo jsme nenašli v nezávislém slovníku">orientační</span>` : ''}</td></tr>`).join('');
    $('slPocet').textContent = r.length ? `${M.sklon(r.length, 'heslo', 'hesla', 'hesel')}. Slova bez označení mají stejný význam i ve Wikislovníku nebo v genealogických seznamech; orientační si ještě ověřte.` : 'Nic takového slovníček nemá. Zkuste jen začátek slova.';
    const j = hledane.trim().length > 2 ? M.najdiJmeno(hledane.trim()) : [];
    $('slTvary').innerHTML = j.length ? `<div class="deska" style="margin-bottom:14px">${[...new Map(j.map(x => [x.jmeno, x])).values()].slice(0, 2).map(x => { const la = x.jmeno[0].split('/')[0]; return `<h3>${esc(hledane.trim())} = ${esc(x.jmeno[1])}</h3><p class="tise">${esc([...new Set(j.filter(y => y.jmeno === x.jmeno).map(y => y.popis))].join('; '))}</p><div class="tabulka"><table><thead><tr>${M.sklonuj(la).map(p => `<th>${p[0]}</th>`).join('')}<th>německy</th></tr></thead><tbody><tr>${M.sklonuj(la).map(p => `<td><i>${esc(p[1])}</i></td>`).join('')}<td>${esc(x.jmeno[2])}</td></tr></tbody></table></div>`; }).join('')}</div>` : '';
  };
  $('slHledej').oninput = kresli_; $('slKur').onchange = kresli_; naPrepinac('slDruh', h => { nast.druh = h; ulozNast(); kresli_(); }); kresli_();
}

/* ================= DATA A VĚK ================= */
const stavD = { text: '7. 9bris 1741', svatek: 'feria tertia post Dominicam Laetare', rokS: 1763, uDen: '3. 2. 1772', uVek: 'annorum 67', rim: 'MDCCLXXXIV', rokK: 1763 };
function datum() {
  obsah.innerHTML = `<h2>Data a věk</h2><p class="uvod">Staré zápisy datují zkratkami měsíců, svátky a věkem. Zde z nich uděláte dnešní datum.</p>
  <div class="radek" style="margin-bottom:14px"><span class="tise">Země</span>${prepinac('zeme', Object.entries(D.PRECHOD).filter(([, p]) => !p.jina).map(([k, p]) => [k, p.nazev]), nast.zeme)}<select class="vstup" id="zemeJina" aria-label="Jiná země" style="width:auto;padding:5px 8px;font-size:.8rem"><option value="">jiná země…</option>${vyber(Object.entries(D.PRECHOD).filter(([, p]) => p.jina).map(([k, p]) => [k, p.nazev]), nast.zeme)}</select></div>
  <div class="dva"><div class="deska"><h3>Datum ze zápisu</h3><label class="pole">Jak je napsané<input class="vstup" id="dText" value="${esc(stavD.text)}" placeholder="7. 9bris 1741, den 3ten Jänner 1850, XII. Martii 1690"></label><div id="dVysl" aria-live="polite"></div></div>
  <div class="deska"><h3>Datum podle svátku</h3><div class="mriz" style="grid-template-columns:minmax(0,1fr) 100px"><label class="pole">Svátek latinsky, německy nebo česky<input class="vstup" id="sText" value="${esc(stavD.svatek)}"></label><label class="pole">Rok<input class="vstup" id="sRok" type="number" min="1200" max="2100" value="${stavD.rokS}"></label></div><div id="sVysl" aria-live="polite"></div></div>
  <div class="deska"><h3>Narození podle věku</h3><div class="mriz"><label class="pole">Den úmrtí nebo sňatku<input class="vstup" id="uDen" value="${esc(stavD.uDen)}"></label><label class="pole">Věk, jak je zapsaný<input class="vstup" id="uVek" value="${esc(stavD.uVek)}" placeholder="67 let, 3 Jahre 2 Monate, v 45. roce"></label></div><div id="uVysl" aria-live="polite"></div></div>
  <div class="deska"><h3>Římské číslice</h3><label class="pole">Římsky nebo běžným číslem<input class="vstup" id="rim" value="${esc(stavD.rim)}"></label><div id="rVysl" aria-live="polite"></div></div></div>
  <h3 style="margin-top:24px">Svátky roku <input class="vstup" id="kRok" type="number" min="1200" max="2100" value="${stavD.rokK}" style="width:100px;display:inline-block" aria-label="Rok kalendáře svátků"></h3><p class="tise" id="kPozn"></p><div class="tabulka" style="max-height:460px;overflow:auto"><table class="cisla"><thead><tr><th>Den</th><th>Datum</th><th>Svátek</th><th>Latinsky a německy</th></tr></thead><tbody id="kTelo"></tbody></table></div>`;
  const chyba = t => `<div class="zprava pozor" style="margin-top:10px">${t}</div>`;
  const pr = z => D.PRECHOD[z], d3 = a => `${a[2]}. ${a[1]}. ${a[0]}`;
  const fD = () => {
    stavD.text = $('dText').value; const x = M.datumZapisu(stavD.text), o = $('dVysl'); if (!stavD.text.trim()) { o.innerHTML = ''; return; }
    if (!x) { o.innerHTML = chyba('Potřebuji den, měsíc a rok. Zkuste „7. 9bris 1741“.'); return; }
    const kal = M.kalendarPro(x.r, x.m, x.d, nast.zeme);
    if (!kal) { o.innerHTML = chyba(`Tento den v zemi ${pr(nast.zeme).nazev} vůbec nebyl: po ${d3(pr(nast.zeme).posledniJul)} následoval kvůli novému kalendáři rovnou ${d3(pr(nast.zeme).prvniGreg)}.`); return; }
    if (!K.platneDatum(x.r, x.m, x.d, kal)) { o.innerHTML = chyba(`${den(x)} v kalendáři neexistuje. Zkontrolujte čtení dne a měsíce.`); return; }
    const j = K.jdn(x.r, x.m, x.d, kal), sv = M.svatky(x.r, nast.zeme).filter(s => s.jdn === j);
    o.innerHTML = `<p class="velke">${K.DNY_CS[K.denTydne(j)]} ${denDlouze(x)}</p>${sv.length ? `<p>${esc(sv.map(s => s.cs).join('; '))}</p>` : ''}${kal === 'jul' ? `<p class="tise">Juliánský kalendář. V dnešním (gregoriánském) je to ${den(K.zJdn(j, 'greg'))}. Do rodokmenu pište datum tak, jak stojí v knize.</p>` : ''}`;
  };
  const fS = () => {
    stavD.svatek = $('sText').value; const r = +$('sRok').value, o = $('sVysl'); if (r >= 1200 && r <= 2100) stavD.rokS = r; if (!stavD.svatek.trim()) { o.innerHTML = ''; return; }
    const x = M.rozeberSvatek(stavD.svatek, stavD.rokS, nast.zeme);
    o.innerHTML = x ? `<p class="velke">${x.den} ${denDlouze(x)}</p><p>${esc(x.svatek.cs)}${x.jak === 'v den svátku' ? '' : `, ${esc(x.jak)}`}${x.svatek.pozn ? `. ${esc(x.svatek.pozn.replace(/^./, c => c.toUpperCase()))}` : ''}</p>${x.kal === 'jul' ? '<p class="tise">Podle juliánského kalendáře, který tehdy platil.</p>' : ''}` : chyba('Tento svátek nepoznávám. Zkuste jen jeho jméno, například „Martini“ nebo „Trinitatis“, anebo ho najděte v seznamu dole.');
  };
  const fU = () => {
    stavD.uDen = $('uDen').value; stavD.uVek = $('uVek').value; const x = M.datumZapisu(stavD.uDen), v = M.rozeberVek(stavD.uVek), o = $('uVysl');
    if (!x || !v) { o.innerHTML = chyba(!x ? 'Doplňte celé datum úmrtí nebo sňatku.' : 'Věku nerozumím. Zkuste „67 let“ nebo „annorum 3 mensium 2“.'); return; }
    const kal = M.kalendarPro(x.r, x.m, x.d, nast.zeme) || 'greg'; if (!K.platneDatum(x.r, x.m, x.d, kal)) { o.innerHTML = chyba(`${den(x)} v kalendáři neexistuje.`); return; }
    const n = M.narozeniZVeku(x, v, kal), od = M.datumZeme(n.odJdn, nast.zeme), do_ = M.datumZeme(n.doJdn, nast.zeme);
    o.innerHTML = `<p class="velke">${n.odJdn === n.doJdn ? `narozen(a) ${den(od)}` : `mezi ${den(od)} a ${den(do_)}`}</p><p>${esc(M.vekCesky(v))}</p><p class="tise">Platí, jen když farář znal věk přesně. U dospělých hledejte o několik let kolem, u lidí nad šedesát klidně o deset. Zaokrouhlený věk (60, 70) bývá odhad.</p>`;
  };
  const fR = () => { stavD.rim = $('rim').value; const t = stavD.rim.trim(), o = $('rVysl'); if (!t) { o.innerHTML = ''; return; } if (/^\d+$/.test(t)) { o.innerHTML = +t > 0 && +t < 4000 ? `<p class="velke">${K.rimske(+t)}</p>` : chyba('Umím čísla od 1 do 3999.'); return; } const x = K.zRimskeho(t.toUpperCase()); o.innerHTML = x ? `<p class="velke">${x.hodnota}</p>${x.nestandardni ? `<p class="tise">Obvyklý zápis je ${esc(x.kanonicky)}, staří písaři ale psali i takto.</p>` : ''}` : chyba('To není římské číslo.'); };
  const fK = () => {
    const r = +$('kRok').value; if (!(r >= 1200 && r <= 2100)) return; stavD.rokK = r;
    const p = pr(nast.zeme), rp = p.prvniGreg[0], dm = x => `${x.d}. ${x.m}.`, z = M.zakazSvateb(r, nast.zeme);
    $('kPozn').textContent = [r === rp ? `Rok přechodu na nový kalendář (${p.nazev}): po ${d3(p.posledniJul)} následoval rovnou ${d3(p.prvniGreg)}.${!p.jina && nast.zeme !== 'cechy' ? ' ' + D.PRECHOD_POZN : ''}` : r < rp ? 'Juliánský kalendář.' : 'Gregoriánský kalendář.', (p.drivVelikonoce || []).includes(r) ? 'Evangelíci slavili Velikonoce o týden dřív než katolíci.' : '',
      z.length && nast.zeme !== 'nemecko' ? `Slavné katolické svatby se nekonaly v postu (${dm(z[0].od)} až ${dm(z[0].do)}) a od adventu do Tří králů (${dm(z[1].od)} až ${dm(z[1].do)}); sňatek v těch dnech bývá tichý a má svůj důvod.` : ''].filter(Boolean).join(' ');
    $('kTelo').innerHTML = M.svatky(r, nast.zeme).map(s => `<tr><td>${K.DNY_CS[K.denTydne(s.jdn)]}</td><td>${s.d}. ${s.m}.</td><td>${esc(s.cs)}</td><td class="tise">${esc(s.la)}</td></tr>`).join('');
  };
  $('dText').oninput = fD; $('sText').oninput = fS; $('sRok').oninput = fS; $('uDen').oninput = fU; $('uVek').oninput = fU; $('rim').oninput = fR; $('kRok').oninput = fK;
  const zmenaZeme = h => { nast.zeme = h; ulozNast(); fD(); fS(); fU(); fK(); };
  naPrepinac('zeme', h => { $('zemeJina').value = ''; zmenaZeme(h); }); $('zemeJina').onchange = e => { const h = e.target.value || 'cechy'; $('zeme').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.h === h))); zmenaZeme(h); };
  fD(); fS(); fU(); fR(); fK();
}

/* ================= DENÍK ================= */
let filtrOsoba = '', filtrVysl = '';
function denik() {
  const p = projekt, os = P.podleId(p), ch = P.chybi(p, LETOS), ko = P.kontroly(p), exp = vlastniKlic(nast.export, p.id) && nast.export[p.id] > 0 && nast.export[p.id] < 8e15 ? nast.export[p.id] : 0, stary = ulozeny && p.osoby.length + p.hledani.length > 8 && (!exp || Date.now() - exp > 30 * 864e5 && p.zmeneno > new Date(exp).toISOString());
  obsah.innerHTML = `<h2>${esc(p.nazev)}</h2><p class="uvod">${p.id === 'ukazka' ? 'Ukázkový deník smyšlené rodiny. Vyzkoušejte si v něm cokoli. <button class="btn mini hlavni" data-akce="novy">Založit vlastní</button>' : `${M.sklon(p.osoby.length, 'osoba', 'osoby', 'osob')}, ${M.sklon(p.hledani.length, 'hledání', 'hledání', 'hledání')}. ${exp ? `Záloha do souboru ${new Date(exp).toLocaleDateString('cs-CZ')}.` : 'Zatím bez zálohy v souboru.'}`}</p>
  ${stary ? '<div class="zprava pozor">Deník je uložený jen v tomto prohlížeči. Po větší práci si ho uložte i do souboru. <button class="btn mini" data-akce="json">Uložit zálohu</button></div>' : ''}
  <div class="radek" style="justify-content:space-between;margin-bottom:14px">${prepinac('castD', [['osoby', `Osoby (${p.osoby.length})`], ['hledani', `Prohledané knihy (${p.hledani.length})`], ['chybi', `Co ještě chybí (${ch.length})`], ['vyvod', 'Vývod předků']], nast.cast)}<div class="radek"><button class="btn" id="plusOsoba">+ osoba</button><button class="btn hlavni" id="plusHledani">+ hledání</button></div></div><div id="cast"></div>`;
  if (filtrOsoba && !os.has(filtrOsoba)) filtrOsoba = '';   // filtr z jiného deníku by schoval všechno
  naPrepinac('castD', h => { nast.cast = h; ulozNast(); castDeniku(); });
  $('plusOsoba').onclick = () => formOsoba(null); $('plusHledani').onclick = () => formHledani({ kdy: dnes() });
  const castDeniku = () => {
    const c = $('cast');
    if (nast.cast === 'hledani') {
      const s = p.hledani.filter(h => (!filtrOsoba || h.osoba === filtrOsoba) && (!filtrVysl || h.vysledek === filtrVysl)).sort((a, b) => (a.vysledek === 'planovano' ? 0 : 1) - (b.vysledek === 'planovano' ? 0 : 1) || b.kdy.localeCompare(a.kdy));
      c.innerHTML = `<div class="radek" style="margin-bottom:10px"><select class="vstup" id="fOs" aria-label="Osoba" style="width:auto;max-width:100%"><option value="">všechny osoby</option>${vyber(osobyVolby(p), filtrOsoba)}</select><select class="vstup" id="fVy" aria-label="Výsledek" style="width:auto"><option value="">každý výsledek</option>${vyber(Object.entries(P.VYSLEDKY), filtrVysl)}</select></div>
        ${s.length ? `<ul class="nalez">${s.map(h => `<li><div class="txt2"><b>${esc(P.DRUHY[h.druh])}${h.od ? ` ${esc([...new Set([h.od, h.do].filter(Boolean))].join('–'))}` : ''}</b>${h.osoba ? `, ${esc(P.jmeno(os.get(h.osoba)))}` : ''} <span class="stav ${{ nalezeno: 'ok', castecne: 'cast', nenalezeno: 'ne', necitelne: 'cast' }[h.vysledek] || ''}">${P.VYSLEDKY[h.vysledek]}</span><small>${esc(P.citace(h))}</small>${h.prepis ? `<small class="latka">„${esc(h.prepis.slice(0, 260))}${h.prepis.length > 260 ? '…' : ''}“</small>` : ''}${h.pozn ? `<small>${esc(h.pozn)}</small>` : ''}</div><div class="akce"><button class="btn mini" data-citace="${esc(h.id)}">Citace</button><button class="btn mini" data-hledani="${esc(h.id)}">Upravit</button></div></li>`).join('')}</ul>` : '<div class="deska prazdno"><p>Žádné hledání. Zapisujte i neúspěšná – za rok budete vědět, které knihy už nemusíte otevírat.</p></div>'}`;
      $('fOs').onchange = e => { filtrOsoba = e.target.value; castDeniku(); }; $('fVy').onchange = e => { filtrVysl = e.target.value; castDeniku(); };
    } else if (nast.cast === 'vyvod') DALSI.vyvod(c);
    else if (nast.cast === 'chybi') {
      c.innerHTML = `${ko.length ? `<div class="zprava pozor"><b>Zkontrolujte údaje:</b> ${ko.map(k => `${esc(P.jmeno(os.get(k.osoba)))}: ${esc(k.text)}`).join('; ')}.</div>` : ''}
        ${ch.length ? `<p class="tise"><button class="odk" data-prejdi="vylet">Připravit výlet do archivu</button> Seřazeno od toho, co půjde najít nejsnáz. Roky, které jste už marně prošli, jsou odečtené.</p><ul class="nalez">${ch.map((x, i) => `<li><div class="txt2"><b>${esc(P.jmeno(os.get(x.osoba)))}</b>: ${esc(x.nazev)}${x.planovano ? ' <span class="stav">v plánu</span>' : ''}<small>${x.zbyva.length ? `${esc(P.DRUHY[x.druh])}, roky ${P.rozsahy(x.zbyva)}. ` : ''}${esc(x.proc)}</small></div><div class="akce">${x.zbyva.length && !x.planovano ? `<button class="btn mini" data-naplanuj="${i}">Naplánovat</button>` : ''}<button class="btn mini" data-osoba="${esc(x.osoba)}">Osoba</button></div></li>`).join('')}</ul>` : `<div class="deska prazdno"><p>${p.osoby.length ? 'U všech osob máte všechno. Přidejte další generaci.' : 'Přidejte první osobu a tady se ukáže, co o ní zbývá najít.'}</p></div>`}`;
      c.querySelectorAll('[data-naplanuj]').forEach(b => { b.onclick = () => { const x = ch[+b.dataset.naplanuj]; formHledani({ osoba: x.osoba, druh: x.druh, od: String(x.zbyva[0][0]), do: String(x.zbyva[0][1]), pozn: x.nazev }); }; });
    } else c.innerHTML = p.osoby.length ? `<div class="karty">${p.osoby.slice().sort((a, b) => a.prijmeni.localeCompare(b.prijmeni, 'cs') || a.jmeno.localeCompare(b.jmeno, 'cs')).map(o => { const n = p.hledani.filter(h => h.osoba === o.id).length, k = ko.filter(x => x.osoba === o.id); return `<button class="osoba" data-osoba="${esc(o.id)}"><b>${esc(P.jmeno(o))}${o.rodne ? `, roz. ${esc(o.rodne)}` : ''}</b><span>${esc([P.leta(o), o.povolani, o.narMisto || o.bydliste].filter(Boolean).join(', ') || 'zatím bez údajů')}</span>${o.otec || o.matka ? `<span>rodiče: ${esc([os.get(o.otec), os.get(o.matka)].filter(Boolean).map(P.jmeno).join(' a '))}</span>` : ''}${n ? `<span>${M.sklon(n, 'hledání', 'hledání', 'hledání')}</span>` : ''}${k.length ? `<span class="chyba">${esc(k.map(x => x.text).join('; '))}</span>` : ''}</button>`; }).join('')}</div>` : '<div class="deska prazdno"><p>Deník je prázdný. Začněte sebou nebo nejstarším předkem, kterého znáte.</p></div>';
  };
  castDeniku();
  $('cast').addEventListener('click', e => { const b = e.target.closest('[data-osoba],[data-hledani],[data-citace]'); if (!b) return; if (b.dataset.citace) kopiruj(P.citace(p.hledani.find(h => h.id === b.dataset.citace))); else if (b.dataset.hledani) formHledani(p.hledani.find(h => h.id === b.dataset.hledani), true); else formOsoba(b.dataset.osoba); });
}
const osobyVolby = p => p.osoby.map(o => [o.id, `${P.jmeno(o)} ${P.leta(o)}`.trim()]).sort((a, b) => a[1].localeCompare(b[1], 'cs'));

/* okno s formulářem; vrátí <dialog>, při zavření se smaže */
function okno(html, potom) {
  const d = document.createElement('dialog'); d.className = 'okno'; d.innerHTML = html; document.body.append(d); d.addEventListener('close', () => { d.remove(); if (potom) potom(); });
  d.addEventListener('click', e => { if (e.target.closest('[data-zavri]')) d.close(); }); d.showModal(); return d;
}
const F = (n, t, v, x) => `<label class="pole"${x && x.siroke ? ' style="grid-column:1/-1"' : ''}>${t}<input class="vstup" name="${n}" value="${esc(v)}" ${x && x.atr || ''}></label>`;
/* zavření s neuloženými změnami se nejdřív zeptá */
function hlidej(d, form) {
  const obraz = () => JSON.stringify([...new FormData(form).entries()]), puvodni = obraz(); let smim = false;
  const zkus = async () => { if (smim || obraz() === puvodni || await Dialog.potvrd('Zahodit neuložené změny?')) { smim = true; d.close(); } };
  d.addEventListener('cancel', e => { if (!smim && obraz() !== puvodni) { e.preventDefault(); zkus(); } });
  form.querySelector('[data-zrusit]').onclick = zkus; return () => { smim = true; };
}
/* vych = předvyplněná nová osoba, dite = { id, role } komu se po uložení zapíše jako rodič */
function formOsoba(oid, vych, dite) {
  const p = projekt, o = oid ? p.osoby.find(x => x.id === oid) : P.novaOsoba(vych || {}); if (!o) return;
  const jini = p.osoby.filter(x => x.id !== o.id), rod = (pl, akt) => vyber([['', '–'], ...jini.filter(x => x.pohlavi !== pl || x.id === akt).map(x => [x.id, `${P.jmeno(x)} ${P.leta(x)}`.trim()]).sort((a, b) => a[1].localeCompare(b[1], 'cs')), ['+', '+ přidat novou osobu']], akt);
  const sn = p.snatky.filter(s => s.a === o.id || s.b === o.id);
  const d = okno(`<form method="dialog"><h2>${oid ? esc(P.jmeno(o)) : 'Nová osoba'}</h2><div class="mriz">${F('jmeno', 'Jméno', o.jmeno)}${F('prijmeni', 'Příjmení', o.prijmeni)}${F('rodne', 'Rodné příjmení', o.rodne)}<label class="pole">Pohlaví<select class="vstup" name="pohlavi">${vyber([['', '–'], ['m', 'muž'], ['z', 'žena']], o.pohlavi)}</select></label>
    ${F('nar', 'Narození', o.nar, { atr: 'placeholder="7. 11. 1741, asi 1705"' })}${F('narMisto', 'Místo narození', o.narMisto)}${F('krest', 'Křest', o.krest)}${F('um', 'Úmrtí', o.um, { atr: 'placeholder="před 1838"' })}${F('umMisto', 'Místo úmrtí', o.umMisto)}${F('pohreb', 'Pohřeb', o.pohreb)}${F('povolani', 'Povolání', o.povolani)}${F('bydliste', 'Bydliště', o.bydliste)}
    <label class="pole">Otec<select class="vstup" name="otec">${rod('z', o.otec)}</select></label><label class="pole">Matka<select class="vstup" name="matka">${rod('m', o.matka)}</select></label></div>
    <div><h3 style="margin:0 0 8px">Sňatky</h3><div id="snatky" style="display:flex;flex-direction:column;gap:8px"></div><button type="button" class="btn mini" id="plusSn" style="margin-top:8px"${jini.length ? '' : ' disabled title="Nejdřív přidejte druhou osobu"'}>+ sňatek</button></div>
    <label class="pole">Poznámka<textarea class="vstup" name="pozn" rows="3">${esc(o.pozn)}</textarea></label><p class="tise" id="oChyba" role="alert"></p>
    <div class="pata"><button class="btn hlavni" value="ok">Uložit</button><button type="button" class="btn" data-zrusit>Zrušit</button><span class="mezera"></span>${oid ? '<button type="button" class="btn zrus" id="oSmaz">Smazat</button>' : ''}</div></form>`);
  const f = d.querySelector('form');
  const snRadek = s => { const x = document.createElement('div'); x.className = 'mriz sn'; x.dataset.id = s.id; x.innerHTML = `<label class="pole">S kým<select class="vstup" name="sn_kdo">${vyber(jini.map(y => [y.id, P.jmeno(y)]), s.a === o.id ? s.b : s.a)}</select></label>${F('sn_datum', 'Datum', s.datum)}${F('sn_misto', 'Místo', s.misto)}<button type="button" class="btn mini zrus" style="align-self:end;justify-self:start">Odebrat</button>`; x.querySelector('button').onclick = () => x.remove(); d.querySelector('#snatky').append(x); };
  sn.forEach(snRadek); d.querySelector('#plusSn').onclick = () => snRadek(P.novySnatek({ a: o.id, b: jini[0].id }));
  const pust = hlidej(d, f);
  f.addEventListener('input', () => { d.querySelector('#oChyba').textContent = ''; delete f.dataset.pres; });
  f.onsubmit = e => {
    e.preventDefault(); const x = Object.fromEntries(new FormData(f).entries()), spatne = ['nar', 'krest', 'um', 'pohreb'].filter(k => x[k].trim() && !P.datum(x[k]));
    if (!x.jmeno.trim() && !x.prijmeni.trim()) { d.querySelector('#oChyba').textContent = 'Vyplňte aspoň jméno nebo příjmení.'; return; }
    if (spatne.length && f.dataset.pres !== '1') { d.querySelector('#oChyba').textContent = `Datu „${x[spatne[0]]}“ nerozumím. Pište třeba 7. 11. 1741, asi 1705, před 1838. Dalším klepnutím na Uložit ho necháte tak, jak je.`; f.dataset.pres = '1'; return; }
    if (['otec', 'matka'].some(k => x[k] && x[k] !== '+' && MATRIKY_VYVOD.jePredek(p, o.id, x[k]))) { d.querySelector('#oChyba').textContent = 'Rodičem nemůže být vlastní potomek. Zkontrolujte pole Otec a Matka.'; return; }
    const nova = []; let cil = null;
    pust(); d.close();   // zavřít dřív: hlášení se jinak ukáže uvnitř okna a zmizí s ním
    zmen(q => {
      cil = q.osoby.find(y => y.id === o.id); if (!cil) { cil = P.novaOsoba({ id: o.id }); q.osoby.push(cil); }
      for (const k of ['jmeno', 'prijmeni', 'rodne', 'pohlavi', 'narMisto', 'umMisto', 'povolani', 'bydliste', 'pozn']) cil[k] = x[k].trim(); for (const k of ['nar', 'krest', 'um', 'pohreb']) cil[k] = P.datum(x[k]) ? P.datumText(x[k]) : x[k].trim();
      for (const [r, pl] of [['otec', 'm'], ['matka', 'z']]) { if (x[r] === '+') { const n = P.novaOsoba({ pohlavi: pl, prijmeni: r === 'otec' ? cil.rodne || cil.prijmeni : '' }); q.osoby.push(n); nova.push(n.id); cil[r] = n.id; } else cil[r] = x[r]; }
      if (dite) { const y = q.osoby.find(z => z.id === dite.id); if (y) y[dite.role] = cil.id; }
      const rady = [...d.querySelectorAll('.sn')].map(s => ({ id: s.dataset.id, kdo: s.querySelector('[name=sn_kdo]').value, datum: s.querySelector('[name=sn_datum]').value.trim(), misto: s.querySelector('[name=sn_misto]').value.trim() }));
      q.snatky = q.snatky.filter(s => s.a !== o.id && s.b !== o.id || rady.some(r => r.id === s.id));
      for (const r of rady) { let s = q.snatky.find(y => y.id === r.id); if (!s) { s = P.novySnatek({ id: r.id }); q.snatky.push(s); } s.a = o.id; s.b = r.kdo; s.datum = P.datumText(r.datum); s.misto = r.misto; }
    });
    if (nova.length) formOsoba(nova[0]);
  };
  if (oid) d.querySelector('#oSmaz').onclick = async () => { const n = p.hledani.filter(h => h.osoba === oid).length; if (!await Dialog.potvrd(`Smazat osobu ${P.jmeno(o)}?${n ? ` ${M.sklon(n, 'hledání', 'hledání', 'hledání')} v deníku zůstane, jen bez jména.` : ''}`)) return; pust(); d.close(); zmen(q => { q.osoby = q.osoby.filter(y => y.id !== oid); q.osoby.forEach(y => { if (y.otec === oid) y.otec = ''; if (y.matka === oid) y.matka = ''; }); q.snatky = q.snatky.filter(s => s.a !== oid && s.b !== oid); q.hledani.forEach(h => { if (h.osoba === oid) h.osoba = ''; }); }); };
}
function formHledani(vychozi, uprava) {
  const h = uprava ? vychozi : P.noveHledani(vychozi || {}), archivy = [['', '–'], ...Object.entries(D.ARCHIVY).map(([k, a]) => [k, a.nazev])]; if (h.archiv && !D.ARCHIVY[h.archiv]) archivy.push([h.archiv, h.archiv]);
  const d = okno(`<form method="dialog"><h2>${uprava ? 'Upravit hledání' : 'Nové hledání'}</h2><p class="tise">Zapíše se do deníku „${esc(projekt.nazev)}“.</p><div class="mriz">
    <label class="pole">Koho hledám<select class="vstup" name="osoba">${vyber([['', '–'], ...osobyVolby(projekt)], h.osoba)}</select></label><label class="pole">Co prohlížím<select class="vstup" name="druh">${vyber(Object.entries(P.DRUHY), h.druh)}</select></label><label class="pole">Výsledek<select class="vstup" name="vysledek">${vyber(Object.entries(P.VYSLEDKY), h.vysledek)}</select></label>
    <label class="pole">Archiv<select class="vstup" name="archiv">${vyber(archivy, h.archiv)}</select></label>${F('farnost', 'Farnost nebo původce', h.farnost, { atr: 'placeholder="Farní úřad …"' })}${F('kniha', 'Signatura nebo číslo knihy', h.kniha)}
    ${F('od', 'Prohlédnuto od roku', h.od, { atr: 'inputmode="numeric" maxlength="4"' })}${F('do', 'do roku', h.do, { atr: 'inputmode="numeric" maxlength="4"' })}${F('strana', 'Strana nebo folio', h.strana, { atr: 'placeholder="112 nebo 93r"' })}${F('snimek', 'Číslo snímku', h.snimek)}${F('kdy', 'Datum pátrání', h.kdy, { atr: 'type="date"' })}${F('url', 'Odkaz na snímek', h.url, { siroke: 1, atr: 'placeholder="https://…" inputmode="url"' })}</div>
    <label class="pole">Přepis zápisu<textarea class="vstup latka" name="prepis" rows="4">${esc(h.prepis)}</textarea></label><label class="pole">Poznámka<textarea class="vstup" name="pozn" rows="2">${esc(h.pozn)}</textarea></label>
    <div><span class="tise">Citace</span><p class="latka" id="cit" style="margin-top:2px"></p></div><p class="tise" id="hChyba" role="alert"></p>
    <div class="pata"><button class="btn hlavni" value="ok">Uložit</button><button type="button" class="btn" data-zrusit>Zrušit</button><span class="mezera"></span>${uprava ? '<button type="button" class="btn zrus" id="hSmaz">Smazat</button>' : ''}</div></form>`);
  const f = d.querySelector('form'), hodnoty = () => Object.fromEntries(Object.entries(Object.fromEntries(new FormData(f).entries())).map(([k, v]) => [k, v.trim()])), cit = () => { d.querySelector('#cit').textContent = P.citace(P.noveHledani(hodnoty())) || 'Vyplňte archiv, farnost a knihu.'; };
  f.oninput = cit; cit(); const pust = hlidej(d, f);
  f.onsubmit = e => {
    e.preventDefault(); const x = hodnoty(), zle = t => { d.querySelector('#hChyba').textContent = t; };
    if ((x.od && !/^\d{4}$/.test(x.od)) || (x.do && !/^\d{4}$/.test(x.do))) return zle('Roky pište čtyřmi číslicemi.'); if (x.od && x.do && +x.do < +x.od) return zle('Druhý rok je menší než první.'); if (x.url && !/^https?:\/\/\S+$/i.test(x.url)) return zle('Odkaz musí začínat http:// nebo https://.');
    pust(); d.close(); zmen(q => { let y = q.hledani.find(z => z.id === h.id); if (!y) { y = P.noveHledani({ id: h.id }); q.hledani.push(y); } Object.assign(y, x); });
    if (nast.pohled !== 'denik' && !chybaUlozeni) Dialog.info(`Uloženo do deníku „${projekt.nazev}“`);
  };
  if (uprava) d.querySelector('#hSmaz').onclick = async () => { if (!await Dialog.potvrd('Smazat toto hledání?')) return; pust(); d.close(); zmen(q => { q.hledani = q.hledani.filter(z => z.id !== h.id); }); };
}

/* ---------- akce deníku ---------- */
const AKCE = {
  async novy() { const n = await Dialog.zeptej('Název deníku, třeba příjmení rodiny:', ''); if (n === null) return; projekt = P.novyProjekt(n.trim() || 'Můj rodokmen'); zpet_ = []; znovu_ = []; nast.denik = projekt.id; nast.cast = 'osoby'; ulozDenik(); ulozNast(); tlacitka(); prepni('denik'); },
  deniky() {
    const s = seznamDeniku(), d = okno(`<div class="telo"><h2>Moje deníky</h2>${s.length ? `<ul class="nalez">${s.map(x => `<li><div class="txt2"><b>${esc(x.nazev)}</b>${x.id === projekt.id ? ' <span class="stav ok">otevřený</span>' : ''}<small>${M.sklon(x.osob, 'osoba', 'osoby', 'osob')}, ${M.sklon(x.hledani, 'hledání', 'hledání', 'hledání')}</small></div><div class="akce"><button class="btn mini" data-otevri="${esc(x.id)}">Otevřít</button></div></li>`).join('')}</ul>` : '<p>Zatím tu není žádný vlastní deník.</p>'}<div class="pata"><button class="btn" data-otevri="ukazka">Otevřít ukázku</button><button class="btn" data-zavri>Zavřít</button></div></div>`);
    d.addEventListener('click', e => { const b = e.target.closest('[data-otevri]'); if (b) { otevriDenik(b.dataset.otevri); d.close(); prepni('denik'); } });
  },
  async prejmenuj() { const n = await Dialog.zeptej('Nový název deníku:', projekt.nazev); if (n !== null && n.trim()) { zmen(p => { p.nazev = n.trim().slice(0, 120); }); prepni('denik'); } },
  async smaz() { if (!ulozeny) return Dialog.info('Ukázka není uložená, není co mazat.'); if (!await Dialog.potvrd(`Smazat deník „${projekt.nazev}“ z tohoto prohlížeče? Poslední podoba zůstane v automatických zálohách.`)) return; if (!await zalohuj('před smazáním') && !await Dialog.potvrd('Zálohu se nepodařilo uložit, smazaný deník už nepůjde vrátit. Smazat ho přesto?')) return; LS.smaz(klicP(projekt.id)); const s = seznamDeniku(); otevriDenik(s.length ? s[0].id : 'ukazka'); prepni('denik'); Dialog.info('Deník smazán.'); },
  json() { stahni(`matriky_${doSouboru(projekt.nazev)}_${dnes()}.json`, JSON.stringify(projekt, null, 1), 'application/json'); nast.export = { ...nast.export, [projekt.id]: Date.now() }; ulozNast(); if (nast.pohled === 'denik') kresli(); },
  gedcom() { if (!projekt.osoby.length) return Dialog.chyba('V deníku zatím nejsou osoby.'); stahni(`${doSouboru(projekt.nazev)}.ged`, P.gedcom(projekt, dnes()), 'text/plain'); Dialog.info('Soubor načtete ve stránce Heritage přes Soubor → Načíst, nebo v jiném rodokmenovém programu.'); },
  csvh() { stahni(`hledani_${doSouboru(projekt.nazev)}.csv`, P.csvHledani(projekt), 'text/csv'); }, csvo() { stahni(`osoby_${doSouboru(projekt.nazev)}.csv`, P.csvOsoby(projekt), 'text/csv'); },
  tisk() {
    const p = projekt, os = P.podleId(p), ch = P.chybi(p, LETOS);
    tiskni(`<h1>${esc(p.nazev)}</h1><p>Deník pátrání v matrikách, stav k ${den(M.naDen(dnes()))}</p><h2>Osoby</h2><table><thead><tr><th>Jméno</th><th>Narození</th><th>Úmrtí</th><th>Povolání, bydliště</th><th>Rodiče</th></tr></thead><tbody>${p.osoby.map(o => `<tr><td>${esc(P.jmeno(o))}${o.rodne ? `, roz. ${esc(o.rodne)}` : ''}</td><td>${esc([P.datumText(o.nar) || (o.krest && 'křest ' + P.datumText(o.krest)), o.narMisto].filter(Boolean).join(', '))}</td><td>${esc([P.datumText(o.um) || (o.pohreb && 'pohřeb ' + P.datumText(o.pohreb)), o.umMisto].filter(Boolean).join(', '))}</td><td>${esc([o.povolani, o.bydliste].filter(Boolean).join(', '))}</td><td>${esc([os.get(o.otec), os.get(o.matka)].filter(Boolean).map(P.jmeno).join(', '))}</td></tr>`).join('')}</tbody></table>
      ${p.snatky.length ? `<h2>Sňatky</h2><ul>${p.snatky.map(s => `<li>${esc(P.jmeno(os.get(s.a)))} a ${esc(P.jmeno(os.get(s.b)))}: ${esc([P.datumText(s.datum), s.misto].filter(Boolean).join(', ') || 'datum neznámé')}</li>`).join('')}</ul>` : ''}
      ${p.hledani.length ? `<h2>Prohledané knihy</h2><table><thead><tr><th>Kdy</th><th>Osoba</th><th>Pramen</th><th>Výsledek</th></tr></thead><tbody>${p.hledani.map(h => `<tr><td>${esc(h.kdy ? den(M.naDen(h.kdy) || { d: '', m: '', r: h.kdy }) : '')}</td><td>${esc(P.jmeno(os.get(h.osoba)))}</td><td>${esc(P.citace(h))}${h.prepis ? `<br><i>${esc(h.prepis)}</i>` : ''}${h.pozn ? `<br>${esc(h.pozn)}` : ''}</td><td>${P.VYSLEDKY[h.vysledek]}</td></tr>`).join('')}</tbody></table>` : ''}
      ${ch.length ? `<h2>Co ještě chybí</h2><ul>${ch.map(x => `<li>☐ ${esc(P.jmeno(os.get(x.osoba)))}: ${esc(x.nazev)}${x.zbyva.length ? ` (${esc(P.DRUHY[x.druh])}, ${P.rozsahy(x.zbyva)})` : ''}</li>`).join('')}</ul>` : ''}`);
  },
  import() { $('soubor').value = ''; $('soubor').click(); },
  async heritage() {
    let l = null; try { l = JSON.parse(localStorage.getItem('heritage_people_data')); } catch (e) { /* níže */ } if (l && !Array.isArray(l)) l = l.people;
    if (!Array.isArray(l) || !l.length) return Dialog.chyba('Ve stránce Heritage v tomto prohlížeči není žádný rodokmen.');
    const p = P.zHeritage(l); if (!await Dialog.potvrd(`Založit nový deník z ${l.length} osob ve stránce Heritage? Rodokmen v Heritage se nezmění.`)) return;
    projekt = p; zpet_ = []; znovu_ = []; nast.denik = p.id; nast.cast = 'chybi'; ulozDenik(); ulozNast(); tlacitka(); prepni('denik');
  },
  async zalohy() {
    let z = []; try { z = (await sklad('readonly', o => o.getAll())).reverse(); } catch (e) { return Dialog.chyba('Prohlížeč zálohy nedovolil otevřít (například v anonymním okně).'); }
    const posk = LS.klice().filter(k => k.startsWith(KLIC + '_poskozeno_'));
    const d = okno(`<div class="telo"><h2>Automatické zálohy</h2><p class="tise">Ukládají se při práci nejvýš jednou za deset minut, před smazáním a před načtením souboru. Drží se posledních 40. Obnovení založí vedle nový deník, nic nepřepíše. Zůstávají v prohlížeči i po smazání deníku, i s údaji žijících lidí; nepotřebné tu smažte.</p>${z.length ? `<ul class="nalez">${z.map(x => `<li><div class="txt2"><b>${esc(x.nazev)}</b><small>${new Date(x.cas).toLocaleString('cs-CZ')}, ${esc(x.duvod)}</small></div><div class="akce"><button class="btn mini" data-obnov="${x.k}">Obnovit</button><button class="btn mini zrus" data-smazz="${x.k}" aria-label="Smazat zálohu ${esc(x.nazev)}">Smazat</button></div></li>`).join('')}</ul>` : '<p>Zatím žádná záloha.</p>'}${posk.length ? `<p>Odložená nečitelná data: ${posk.map(k => `<button class="btn mini" data-posk="${esc(k)}">stáhnout</button>`).join(' ')}</p>` : ''}<div class="pata">${z.length || posk.length ? '<button class="btn zrus" data-smazvse>Smazat všechny zálohy</button>' : ''}<button class="btn" data-zavri>Zavřít</button></div></div>`);
    d.addEventListener('click', async e => {
      const s1 = e.target.closest('[data-smazz]'), vse = e.target.closest('[data-smazvse]');
      if (s1 || vse) {
        if (!await Dialog.potvrd(vse ? 'Smazat všechny automatické zálohy i odložená nečitelná data? Vrátit to nepůjde. Uložené deníky zůstanou.' : 'Smazat tuto zálohu? Vrátit to nepůjde.')) return;
        try { await sklad('readwrite', o => (vse ? o.clear() : o.delete(+s1.dataset.smazz))); if (vse) for (const k of posk) LS.smaz(k); } catch (x) { return Dialog.chyba('Zálohu se nepodařilo smazat.'); }
        d.close(); return AKCE.zalohy();
      }
      const b = e.target.closest('[data-obnov]'), q = e.target.closest('[data-posk]'); if (q) stahni('matriky_poskozeno.txt', LS.cti(q.dataset.posk) || '', 'text/plain'); if (!b) return;
      try { const x = P.normalizuj(JSON.parse(z.find(y => y.k === +b.dataset.obnov).data)); x.id = P.id('p'); x.nazev += ' (obnoveno)'; projekt = x; zpet_ = []; znovu_ = []; nast.denik = x.id; ulozDenik(); ulozNast(); tlacitka(); d.close(); prepni('denik'); } catch (x) { Dialog.chyba('Zálohu se nepodařilo přečíst.'); }
    });
  },
};
$('soubor').onchange = async e => {
  const s = e.target.files[0]; if (!s) return; let p;
  try { if (s.size > 2e7) throw new Error('Soubor je příliš velký.'); let j; try { j = JSON.parse((await s.text()).replace(/^\ufeff/, '')); } catch (x) { throw new Error('Soubor není platný JSON.'); } if (j && j.format !== 'matriky-denik') throw new Error('Soubor není záloha deníku pátrání.'); p = P.normalizuj(j); } catch (x) { return Dialog.chyba(x.message); } finally { e.target.value = ''; }
  const stejny = LS.cti(klicP(p.id)) !== null || p.id === projekt.id && ulozeny;
  const pocty = `${M.sklon(p.osoby.length, 'osoba', 'osoby', 'osob')}, ${M.sklon(p.hledani.length, 'hledání', 'hledání', 'hledání')}`;
  const d = okno(`<div class="telo"><h2>Načíst deník „${esc(p.nazev)}“</h2><p>${pocty}. ${stejny ? 'Tento deník už v prohlížeči máte. Současná podoba se před přepsáním uloží do automatických záloh.' : ''}</p><div class="pata"><button class="btn hlavni" data-j="${stejny ? 'prepis' : 'novy'}">${stejny ? 'Nahradit uložený' : 'Přidat jako další deník'}</button>${stejny ? '<button class="btn" data-j="kopie">Přidat jako kopii</button>' : ''}<button class="btn" data-j="spoj">Doplnit do otevřeného</button><button class="btn" data-zavri>Zrušit</button></div></div>`);
  d.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-j]'); if (!b) return; d.close();
    if (b.dataset.j === 'spoj') { await zalohuj('před doplněním ze souboru'); const r = P.pridejDo(projekt, p); zmen(q => { q.osoby = r.projekt.osoby; q.snatky = r.projekt.snatky; q.hledani = r.projekt.hledani; }); prepni('denik'); Dialog.info(r.pocet ? `Přidáno: ${r.pocet}` : 'Všechno ze souboru už v deníku je.'); return; }
    if (b.dataset.j === 'prepis') { const st = p.id === projekt.id ? JSON.stringify(projekt) : LS.cti(klicP(p.id)); if (st && !await zalohuj('před načtením souboru', st) && !await Dialog.potvrd('Zálohu současné podoby se nepodařilo uložit. Přepsat ji přesto?')) return; }
    if (b.dataset.j === 'kopie') { p.id = P.id('p'); p.nazev += ' (kopie)'; }
    projekt = p; zpet_ = []; znovu_ = []; nast.denik = p.id; ulozDenik(); ulozNast(); tlacitka(); prepni('denik'); Dialog.info('Deník načten.');
  });
};

/* ---------- nápověda ---------- */
$('napoveda').onclick = () => okno(`<div class="telo"><h2>Jak na to</h2>
  <p><b>1. Kam jít.</b> Najděte obec, stránka ukáže archiv a odkaz na jeho matriky. Farnost si potvrďte v uvedených pomůckách.</p>
  <p><b>2. Od známého k neznámému.</b> Zápis o narození dá jména rodičů. Sňatek rodičů hledejte zpátky od prvního dítěte, dá věk snoubenců a často i jejich rodiče. Tak pokračujte generaci po generaci.</p>
  <p><b>3. Čtení.</b> V záložce Zápisy si prohlédněte vzory a vložte vlastní přepis. Celou stránku kurentu cvičí <a href="kurent.html">Čtení kurentu</a>.</p>
  <p><b>4. Deník.</b> Zapisujte i knihy, kde nic nebylo. Data pište volně: 7. 11. 1741, asi 1705, před 1838, 1704–1705. Rodokmen nakreslí <a href="Heritage.html">Heritage</a>, kam deník pošlete souborem GEDCOM; stará místa na mapě najdete ve stránce <a href="stare_mapy.html">Staré mapy</a>.</p>
  <p><b>5. Nástroje.</b> Pracovní stůl drží snímek zápisu a přepis vedle sebe, snímek neopustí váš prohlížeč. Trénink čtení zkouší písmo na smyšlených zápisech. Další prameny poradí, kam dál než do matrik. Žádosti a dopisy připraví text k tisku a Výlet do archivu seznam, co si objednat a vzít s sebou.</p>
  <h2 style="margin-top:8px">Odkud údaje jsou</h2><p class="tise">Odkazy na archivy jsme otevřeli ${D.OVERENO_DNE}. Štítek u každého říká, co se podařilo. Území archivů platí pro sbírky matrik, jednotlivá farnost mohla ležet i za hranicí okresu.</p>
  <ul class="odkazy">${D.ZDROJE.map(z => `<li>${z[1] ? `<a href="${esc(z[1])}" target="_blank" rel="noopener">${esc(z[0])}</a>` : esc(z[0])}<small>${esc(z[2])}</small></li>`).join('')}</ul>
  <h2 style="margin-top:8px">Další místa</h2><ul class="odkazy">${D.DALSI_ODKAZY.map(o => odkaz(o[0], o[1], o[3], o[2])).join('')}</ul>
  <details><summary>Dějiny matrik v kostce</summary><table style="margin-top:8px"><tbody>${D.HISTORIE.map(h => `<tr><td style="white-space:nowrap">${esc(h[0])}</td><td>${esc(h[1])}</td></tr>`).join('')}</tbody></table></details>
  <div class="pata"><button class="btn hlavni" data-zavri>Zavřít</button></div></div>`);

/* ---------- přepínání, nabídky, klávesy ---------- */
/* další nástroje jsou ve vlastních souborech; dostanou jen tuhle sadu funkcí */
const KIT = { $, esc, obsah, KLIC, LETOS, dnes, den, vyber, kurent, psane, tridaPisma, prepinac, naPrepinac, odkaz, okno, hlidej, F, stahni, doSouboru, tiskni, kopiruj, rozborHtml, formOsoba, formHledani, osobyVolby, zmen, prepni, kresli, tlacitka, ulozNast, HISTORIE, get projekt() { return projekt; }, get nast() { return nast; } };
const DALSI = Object.assign({}, ...(window.MATRIKY_NASTROJE || []).map(f => f(KIT)));
Object.assign(AKCE, DALSI.akce);
const KRESLI = { kam, lhuty, rozbor, slovnik, datum, denik, stul: DALSI.stul, trenink: DALSI.trenink, prameny: DALSI.prameny, dopisy: DALSI.dopisy, vylet: DALSI.vylet };
function kresli() { KRESLI[nast.pohled](); const n = $('nastroje'); n.toggleAttribute('data-aktivni', !!document.querySelector(`#nabNastroje [data-pohled="${nast.pohled}"]`)); tlacitka(); document.querySelectorAll('[data-pohled]').forEach(b => { if (b.dataset.pohled === nast.pohled) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); }
function prepni(p) { const jiny = p !== nast.pohled; nast.pohled = p; ulozNast(); kresli(); if (jiny) scrollTo(0, 0); }
$('pohledy').onclick = e => { const b = e.target.closest('[data-pohled]'); if (b) prepni(b.dataset.pohled); };
$('nabNastroje').onclick = e => { const b = e.target.closest('[data-pohled]'); if (b) { zavriNabidky(); prepni(b.dataset.pohled); $('obsah').focus({ preventScroll: true }); } };
const zavriNabidky = () => { document.querySelectorAll('.nabidka').forEach(n => { n.hidden = true; }); document.querySelectorAll('[data-nabidka]').forEach(b => b.setAttribute('aria-expanded', 'false')); };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-nabidka]'), a = e.target.closest('[data-akce]');
  if (b) { const n = $(b.dataset.nabidka), byla = !n.hidden; zavriNabidky(); if (!byla) { n.hidden = false; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(); n.style.top = Math.min(r.bottom + 4, innerHeight - 120) + 'px'; n.style.left = Math.max(8, Math.min(r.left, innerWidth - n.offsetWidth - 8)) + 'px'; n.style.maxHeight = innerHeight - r.bottom - 14 + 'px'; const prvni = n.querySelector('.tl'); if (prvni && e.detail === 0) prvni.focus(); } return; }
  if (a) { zavriNabidky(); AKCE[a.dataset.akce](); return; }
  const j = e.target.closest('[data-prejdi]'); if (j) { if (j.dataset.rok) nast.prRok = +j.dataset.rok; if (j.dataset.arch) nast.prArchiv = ['na', 'vha'].includes(j.dataset.arch) ? '' : j.dataset.arch; prepni(j.dataset.prejdi); return; }
  if (!e.target.closest('.nabidka')) zavriNabidky();
});
addEventListener('scroll', () => zavriNabidky(), { passive: true }); addEventListener('resize', zavriNabidky);
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (POHLEDY.includes(h) && h !== nast.pohled && !document.querySelector('dialog[open]')) prepni(h); });
addEventListener('keydown', e => {
  if (e.key === 'Escape') zavriNabidky();
  if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); vzad(); } else if (k === 'y' || k === 'z' && e.shiftKey) { e.preventDefault(); vpred(); }
});

const kotva = location.hash.slice(1); if (POHLEDY.includes(kotva)) nast.pohled = kotva;
otevriDenik(nast.denik); kresli();
window.MATRIKY_UI = { get projekt() { return projekt; }, get nast() { return nast; }, zalohuj };
})();
