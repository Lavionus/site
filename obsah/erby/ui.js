/* ============================================================
   Erbovní dílna – ui.js: ovládání stránky.
   Stav = erb (viz jadro.js) + nastavení kresby. Každá změna jde přes zmen():
   zápis do historie → normalizace → kresba, popis, kontrola, panel.
   Úložiště: webapp_erby = { prace: erb, nast: {styl, paleta, vosk, pismo, prapor, en, jenStit},
     moje: [{id, erb, cas, stitky, pozn}], figury: [definice vlastních figur], okno, cizi } – erby v úložišti
     vlastní figury jen jmenují (id = otisk), v souboru a v odkazu je definice přibalená.
   Dialogy profi verze (album, spojení rodů, vlastní figura) jsou v ui_profi.js.
   Dvě okna: album a vlastní figury se slučují (slouci), rozdělaný erb má každé okno svůj (okno = kdo psal
     naposledy, kopie v sessionStorage webapp_erby_okno). cizi = prace je nezměněný erb z odkazu.
   Odkaz na erb: #e=<base64url JSON>
   ============================================================ */
(function () {
'use strict';
const J = window.ERBY, B = window.ERBY_BLASON, BE = window.ERBY_BLASON_EN, K = window.ERBY_KRESBA, OZ = window.ERBY_OZDOBY, FIG = J.FIG;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const t = (s, p) => (window.I18N ? I18N.t(s, p) : p ? s.replace(/\{(\w+)\}/g, (c, j) => p[j] ?? c) : s);
const cestina = () => !window.I18N || I18N.jazyk === 'cs';
const kopie = o => JSON.parse(JSON.stringify(o));
/** h('button.tl', {title, onclick}, dítě…) */
function h(z, a, ...deti) { const [n, ...tr] = z.split('.'), e = document.createElement(n || 'div'); if (tr.length) e.className = tr.join(' '); for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'value' || k === 'checked' || k === 'selected') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } for (const d of deti.flat()) if (d != null && d !== false) e.append(d); return e; }
const velke = s => s.charAt(0).toLocaleUpperCase() + s.slice(1);
/** Jméno figury do rozhraní: česky z 1. pádu, jinak překlad celého řádku tvarů. */
const jmenoFigury = id => { const f = FIG[id]; if (f.def) return velke(cestina() || f.en[0] === 'charge' ? f.n[0] : f.en[0]); const k = f.n.join('|'), p = cestina() ? k : t(k); let s = velke((p === k ? f.n[0] : p).replace('^', ' ')); const v = Object.values(f.casti).find(c => c.vzdy); if (v && id === 'orlice_perizonium') s = t('Orlice s perizoniem'); return s; };
const nazevTin = x => (x === 'opacna' ? t('opačné tinktury') : t(J.TINKTURY[x].nazev));

/* ================= stav a úložiště ================= */
const KLIC = 'webapp_erby';
const nahodneId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6), OKNO = nahodneId();
/** Obsah úložiště; poškozený nebo cizí zápis je totéž co prázdný. */
const rozluste = s => { try { const z = JSON.parse(s || '{}'); return z && typeof z === 'object' && !Array.isArray(z) ? z : {}; } catch { return {}; } };
let znam = null; try { znam = localStorage.getItem(KLIC); } catch { /* prohlížeč ukládání nedovoluje */ }
let ulozene = rozluste(znam);
const vyber1 = (o, k, z) => (Object.prototype.hasOwnProperty.call(o, k) ? k : z), PISMA = { grenze: 'Švabach', imfell: 'Knižní antikva', marcellus: 'Nápisové kapitálky' };
const n0 = ulozene.nast || {}, nast = { styl: vyber1(K.STYLY, n0.styl, 'plochy'), paleta: vyber1(K.PALETY, n0.paleta, 'syte'), vosk: vyber1(K.VOSKY, n0.vosk, 'cerveny'), pismo: vyber1(PISMA, n0.pismo, 'grenze'), prapor: vyber1(K.PRAPORY, n0.prapor, 'prapor'), en: typeof n0.en === 'boolean' ? n0.en : null, jenStit: !!n0.jenStit };
const figury = new Map(); for (const d of Array.isArray(ulozene.figury) ? ulozene.figury : []) { const id = J.registruj(d); if (id) figury.set(id, FIG[id].def); }
const ctiMoje = z => { const id = new Set(); return (Array.isArray(z.moje) ? z.moje : []).filter(m => m && m.erb && typeof m.erb === 'object').map(m => { let i = ['string', 'number'].includes(typeof m.id) ? String(m.id) : nahodneId(); if (id.has(i)) i = nahodneId(); id.add(i); return { id: i, cas: +m.cas || 0, stitky: String(m.stitky || '').slice(0, 120), pozn: String(m.pozn || '').slice(0, 600), erb: J.normalizuj(m.erb) }; }); };
let moje = ctiMoje(ulozene), cizi = !!ulozene.cizi;
let erb, zpet = [], vpred = [], zal = 'stit', vrstva = 'pole.0', figura = null, plnaChyba = false;
const bezFigur = e => { if (!e.vlastni) return e; const { vlastni, ...z } = e; for (const [id, d] of Object.entries(vlastni)) figury.set(id, d); return z; };
const otisk = m => JSON.stringify(Object.assign({}, m, { erb: bezFigur(m.erb) }));
let spolecne = new Map(moje.map(m => [m.id, otisk(m)])), spolecneF = new Set(figury.keys());   // stav, který okno i úložiště naposledy měly stejný
/** Převezme z úložiště, co v albu mezitím přidalo, změnilo nebo smazalo jiné okno. Co se změnilo tady, zůstává. */
function slouci() {
  let s; try { s = localStorage.getItem(KLIC); } catch { return; } if (s === null || s === znam) return; znam = s; const z = rozluste(s);
  const tamF = new Set(); for (const d of Array.isArray(z.figury) ? z.figury : []) { const id = J.registruj(d); if (!id) continue; tamF.add(id); if (!spolecneF.has(id)) figury.set(id, FIG[id].def); }
  const tam = new Map(ctiMoje(z).map(m => [m.id, m])), tady = new Map(moje.map(m => [m.id, m]));
  moje = moje.filter(m => tam.has(m.id) || spolecne.get(m.id) !== otisk(m));
  tam.forEach((m, id) => { const ja = tady.get(id); if (!ja) { if (!spolecne.has(id)) moje.push(m); } else if (otisk(ja) === spolecne.get(id)) Object.assign(ja, m); });
  for (const id of spolecneF) if (!tamF.has(id) && ![erb, ...moje.map(m => m.erb)].some(e => e && e.vlastni && e.vlastni[id])) figury.delete(id);
  spolecne = new Map(ctiMoje(z).map(m => [m.id, otisk(m)])); spolecneF = tamF;
}
/** Vrátí, jestli se zápis povedl. Chyba se hlásí jednou, při výslovném uložení (nahlas) pokaždé. */
function uloz(nahlas) {
  try { sessionStorage.setItem(KLIC + '_okno', JSON.stringify({ okno: OKNO, erb })); } catch { /* jen pojistka pro dvě okna */ }
  try {
    slouci(); const p = bezFigur(erb), z = { prace: p, nast, moje: moje.map(x => Object.assign({}, x, { erb: bezFigur(x.erb) })), okno: OKNO }; if (cizi) z.cizi = true; if (figury.size) z.figury = [...figury.values()];
    const s = JSON.stringify(z); localStorage.setItem(KLIC, s); znam = s; spolecne = new Map(moje.map(m => [m.id, otisk(m)])); spolecneF = new Set(figury.keys()); plnaChyba = false; return true;
  } catch (e) { if (!plnaChyba || nahlas === true) Dialog.chyba(/quota/i.test(String(e && e.name)) ? t('Erb se nepodařilo uložit, úložiště prohlížeče je plné.') : t('Prohlížeč tu ukládání nedovoluje. Erb po zavření stránky zmizí, stáhněte si ho jako soubor.')); plnaChyba = true; return false; }
}
let hlasenoOkno = false;
addEventListener('storage', ev => {
  if (ev.key !== KLIC || !ev.newValue) return; slouci(); window.ERBY_PROFI.obnov();
  if (!hlasenoOkno && JSON.stringify(rozluste(ev.oldValue).prace) !== JSON.stringify(rozluste(ev.newValue).prace)) { hlasenoOkno = true; Dialog.info(t('Erbovní dílna je otevřená i v jiném okně. Album mají okna společné, rozdělaný erb má každé svůj.')); }
});
/** Rozdělaný erb, který by odkaz přepsal, se nejdřív uloží do alba. */
function odloz(novy) {
  const p = JSON.stringify(erb); if (cizi || p === JSON.stringify(novy) || p === JSON.stringify(ukazka()) || moje.some(m => JSON.stringify(m.erb) === p)) return;
  moje.push({ id: nahodneId(), cas: Date.now(), stitky: '', pozn: t('Rozdělaný erb odložený při otevření odkazu'), erb: kopie(erb) }); Dialog.info(t('Váš rozdělaný erb je odložený v albu Moje erby.'));
}
const ukazka = () => { const g = window.ERBY_GALERIE[0]; return J.normalizuj(Object.assign(B.rozbor(g.popis).erb, { stit: g.stit, nazev: '' })); };

/* ---------- odkaz ---------- */
const doOdkazu = e => { const { vlastni, ...zb } = e, kratce = JSON.parse(JSON.stringify(zb, (k, v) => (v === null || v === '' || v === 0 || (Array.isArray(v) && !v.length && k !== 'pole') || (k === 'vel' && v === 1) || (k === 'rez' && v === 'rovny') ? undefined : v))); if (vlastni) kratce.vlastni = vlastni; const b = new TextEncoder().encode(JSON.stringify(kratce)); let s = ''; b.forEach(x => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const zOdkazu = s => { try { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); return J.normalizuj(JSON.parse(new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0))))); } catch { return null; } };

/* ================= změny ================= */
const obsahZ = cesta => cesta.split('.').reduce((o, k) => (o == null ? o : o[k]), erb);
function zmen(fce, volby) {
  volby = volby || {}; const pred = JSON.stringify(erb), e = kopie(erb); const vr = fce ? fce(e) : null; const novy = povys(J.normalizuj(vr && vr.pole ? vr : e));
  if (JSON.stringify(novy) === pred && !volby.vzdy) { kresliPanel(); return; }
  if (JSON.stringify(novy) !== pred && !volby.bezHistorie) { zpet.push(pred); if (zpet.length > 120) zpet.shift(); vpred = []; }
  if (JSON.stringify(novy) !== pred) cizi = !!volby.cizi; erb = novy; opravVyber(); uloz(); kresliVse(volby);
}
/** Erb z první verze stránky (v = 1) má figury kolem heroldské figury a na krokvi rozmístěné postaru. Když nové rozmístění vyjde stejně, přejde se na ně mlčky; jinak rozhodne uživatel v Kontrole. */
const kresbaStitu = e => K.svg(e, { id: 'x-', jenStit: true });
function povys(e) { if (e.v !== 1) return e; const n = J.normalizuj(Object.assign({}, e, { v: 2 })); return kresbaStitu(e) === kresbaStitu(n) ? n : e; }
/** Který ze dvou spojených erbů se upravuje: '' nebo 'druhy.' */
const pre = () => (vrstva.startsWith('druhy.') ? 'druhy.' : ''), ten = e => (pre() ? e.druhy : e), zmenE = (fce, v) => zmen(e => { fce(ten(e)); }, v);
const jeCelek = v => /(^|\.)celek$/.test(v), hloubka = v => (v.match(/\.pod\./g) || []).length;
function opravVyber() {
  if (pre() && !erb.druhy) vrstva = 'pole.0'; if (jeCelek(vrstva) && ten(erb).pole.length === 1) vrstva = pre() + 'pole.0'; while (!obsahZ(vrstva)) vrstva = vrstva.includes('.pod.') ? vrstva.replace(/\.pod\.(?:pole\.\d+|stredni)$/, '') : pre() + 'pole.0';
  if (figura != null && !obsahZ(vrstva).figs[figura]) figura = null;
}
/** Změna, po které se skupiny mohou přerovnat: drží vybranou figuru podle značky. */
function zmenFiguru(i, fce) { zmen(e => { const o = vrstva.split('.').reduce((a, k) => a[k], e); fce(o.figs[i], o); const id = o.figs[i]; const n = J.obsah(o, jeCelek(vrstva), { v: e.v, hl: hloubka(vrstva) }); if (id) { const k = n.figs.findIndex(g => g.id === id.id && (g.t === id.t || id.t === 'opacna') && g.misto === id.misto && g.n === id.n); figura = k >= 0 ? k : Math.min(i, n.figs.length - 1); } }); }
const zmenObsah = fce => zmen(e => { fce(vrstva.split('.').reduce((a, k) => a[k], e)); });
function krokZpet(z, kam) { if (!z.length) return; kam.push(JSON.stringify(erb)); erb = J.normalizuj(JSON.parse(z.pop())); cizi = false; opravVyber(); uloz(); kresliVse({}); }

/* ================= kresba ================= */
const fonty = {}; let kresliZnovu = 0;
function pismo(id) { if (fonty[id] && fonty[id] !== 1) return fonty[id] === 2 ? null : fonty[id]; if (!fonty[id]) { fonty[id] = 1; FONTY.opentype(id).then(f => { fonty[id] = f; kresliErb(); }, () => { fonty[id] = 2; Dialog.chyba(t('Písmo se nepodařilo načíst, heslo zůstane bez textu.')); }); } return null; }
const volbyKresby = x => Object.assign({ styl: nast.styl, paleta: nast.paleta, vosk: nast.vosk, prapor: nast.prapor, jenStit: nast.jenStit, pismo: nast.styl === 'prapor' ? null : nast.styl === 'pecet' ? (erb.nazev.trim() ? pismo('marcellus') : null) : erb.heslo && !nast.jenStit ? pismo(nast.pismo) : null }, x);
function kresliErb() { const p = $('#platno'); p.innerHTML = K.svg(erb, volbyKresby({ kliky: true, id: 'n-' })); p.querySelector('svg').setAttribute('role', 'img'); p.querySelector('svg').setAttribute('aria-label', B.blason(erb)); p.classList.toggle('papir', nast.styl === 'rytina'); zvyrazni(); }
function zvyrazni() { $$('#platno .zvyr').forEach(e => e.classList.remove('zvyr')); if (zal === 'pole' && figura != null) { const e = $(`#platno g[data-kde="${vrstva}.figs.${figura}"]`); if (e) e.classList.add('zvyr'); } }
/** Popis se vejde celý, dokud nezabere víc než třetinu okna. */
const ukazAnglicky = () => (nast.en == null ? !cestina() : nast.en);
function kresliAnglicky() { const a = ukazAnglicky(); $('#tlEn').setAttribute('aria-pressed', String(a)); $('#popisEn').hidden = !a; if (a) $('#blasonEn').textContent = BE.blason(erb); }
function vyskaPopisu() { const b = $('#blason'); b.style.height = 'auto'; b.style.height = Math.min(b.scrollHeight + 4, innerHeight * 0.26) + 'px'; }
addEventListener('resize', vyskaPopisu);
function kresliVse(volby) { kresliErb(); if (!volby || !volby.bezPopisu) { const b = $('#blason'); b.value = B.blason(erb); b.classList.remove('chyba'); $('#popisZpravy').textContent = ''; } kresliAnglicky(); vyskaPopisu(); kresliKontrolu(); kresliPanel(); if ($('#nazev') !== document.activeElement) $('#nazev').value = erb.nazev; $('#zpet').disabled = !zpet.length; $('#vpred').disabled = !vpred.length; }
function kresliKontrolu() {
  const u = $('#kontrola'), k = J.kontrola(erb); u.textContent = '';
  if (!k.some(x => x.uroven === 'chyba')) u.append(h('li', {}, '✅ ', t('Pravidlo tinktur je dodržené.')));
  const videno = new Set();
  for (const x of k) { const v = t(J.VETY_KONTROLY[x.kod], { t: nazevTin(x.t), p: nazevTin(x.p) }), co = x.co ? (x.co.fig ? jmenoFigury(x.co.fig) : x.co.her ? t(J.HEROLD[x.co.her].nazev) : t({ hlava: 'Hlava štítu', pata: 'Pata štítu', lem: 'Lem', limec: 'Turnajský límec' }[x.co.cast])) + ': ' : ''; if (videno.has(co + v)) continue; videno.add(co + v); u.append(h('li' + (x.uroven === 'chyba' ? '.ch' : '.p'), {}, h('span', { 'aria-hidden': 'true' }, x.uroven === 'chyba' ? '⚠️' : 'ℹ️'), h('button', { type: 'button', onclick: () => vyberMisto(x.kde) }, co + v))); }
  for (const x of J.drobne(erb).slice(0, 3)) u.append(h('li.p', {}, h('span', { 'aria-hidden': 'true' }, 'ℹ️'), h('button', { type: 'button', onclick: () => vyberMisto(x.kde) }, jmenoFigury(x.id) + ': ' + t('Figura vyšla moc malá, uberte počet nebo zvolte jiné místo.'))));
  if (erb.v === 1) u.append(h('li.p', {}, h('span', { 'aria-hidden': 'true' }, 'ℹ️'), h('span', {}, t('Erb je ze starší verze dílny a figury v něm stojí jinak, než říká popis.') + ' ', h('button', { type: 'button', id: 'prerovnat', onclick: () => zmen(e => { e.v = 2; }) }, t('Přerovnat figury')))));
}

/* ---------- výběr klepnutím a tažení figury ---------- */
function vyberMisto(kde) {
  const nad = /^(druhy\.)?(pokryv|prilba|klenot|ozdoba|heslo|koruna|odznak|stitonosi)/.exec(kde);
  if (nad) { if ((nad[1] || '') !== pre() && !/heslo|koruna|stitonosi/.test(nad[2])) { vrstva = (nad[1] || '') + 'pole.0'; figura = null; } zal = 'nad'; kresliPanel(); zvyrazni(); const b = $(`#obsah [data-blok="${nad[2] === 'ozdoba' ? 'prilba' : nad[2]}"]`); if (b) b.scrollIntoView({ block: 'nearest' }); return; }
  const m = /^(?:druhy\.)?(?:pole\.\d+|celek|stredni)(?:\.pod\.(?:pole\.\d+|stredni))*/.exec(kde); if (!m) { zal = 'stit'; kresliPanel(); return; }
  vrstva = m[0]; const f = /\.figs\.(\d+)/.exec(kde); figura = f ? +f[1] : null; zal = 'pole'; opravVyber(); kresliPanel(); zvyrazni();
  const b = f ? $('#obsah .blok.vybrany') : $(`#obsah [data-blok="${kde.slice(m[0].length + 1).split('.')[0]}"]`); if (b) b.scrollIntoView({ block: innerWidth > 820 ? 'nearest' : 'start' });
}
{ let tah = null; const p = $('#platno');
  p.addEventListener('pointerdown', ev => { const g = ev.target.closest('[data-kde]'); if (!g || ev.button) return; const kde = g.dataset.kde; tah = { kde, g, x: ev.clientX, y: ev.clientY, hyb: false }; if (/\.figs\.\d+$/.test(kde)) { const m = g.parentNode.getScreenCTM(), D = m.a * m.d - m.b * m.c; tah.k = (x, y) => [(m.d * x - m.c * y) / D, (m.a * y - m.b * x) / D]; /* druhý štít může být nakloněný */ try { p.setPointerCapture(ev.pointerId); } catch { /* ukazatel už skončil */ } } });
  p.addEventListener('pointermove', ev => { if (!tah || !tah.k) return; const dx = ev.clientX - tah.x, dy = ev.clientY - tah.y; if (!tah.hyb && Math.hypot(dx, dy) < 5) return; tah.hyb = true; tah.g.setAttribute('transform', `translate(${tah.k(dx, dy).join(' ')})`); });
  const konec = ev => { if (!tah) return; const q = tah; tah = null; if (ev.type === 'pointercancel') { q.g.removeAttribute('transform'); return; } if (!q.hyb) { vyberMisto(q.kde); return; } const [, vr, i] = /^(.*)\.figs\.(\d+)$/.exec(q.kde), [dx, dy] = q.k(ev.clientX - q.x, ev.clientY - q.y); vrstva = vr; figura = +i; zal = 'pole'; zmen(e => { const s = vr.split('.').reduce((a, k) => a[k], e).figs[+i]; s.dx += dx; s.dy += dy; }); };
  p.addEventListener('pointerup', konec); p.addEventListener('pointercancel', konec); }

/* ================= stavebnice panelu ================= */
let citId = 0; const MINI = {};
const vzorek = (x, styl) => { const k = x + (styl || ''); if (MINI[k]) return MINI[k].replace(/§/g, 'v' + (++citId) + '-'); const pal = K.PALETY.syte, ryt = styl === 'rytina', plny = !ryt && pal[x]; MINI[k] = `<svg viewBox="0 0 60 60" aria-hidden="true"><defs>${plny ? '' : K.vzorky('§', pal, ryt)}</defs><rect width="60" height="60" fill="${ryt && x === 'stribrna' ? '#fff' : plny || `url(#§${x})`}"/></svg>`; return vzorek(x, styl); };
const OPAC = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1A9 9 0 0 1 10 19Z" fill="currentColor"/><circle cx="10" cy="10" r="8.4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>', JAKO = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7.5H16M4 12.5H16" stroke="currentColor" stroke-width="2.4"/></svg>';
/** Řada tinktur. volby: jako = první volba „jako výchozí“, opacna */
function tinktury(klic, vybrana, cb, volby) {
  volby = volby || {}; const r = h('div.tiny', { role: 'group', 'aria-label': volby.popis || t('Tinktura') });
  if (volby.jako) r.append(h('button.tin.jako', { type: 'button', 'data-f': klic + '-0', 'aria-pressed': String(vybrana == null), title: volby.jako, 'aria-label': volby.jako, html: JAKO, onclick: () => cb(null) }));
  for (const x of J.TIN) r.append(h('button.tin', { type: 'button', 'data-f': klic + '-' + x, 'data-tin': x, 'aria-pressed': String(vybrana === x), title: nazevTin(x), 'aria-label': nazevTin(x), html: vzorek(x), onclick: () => cb(x) }));
  if (volby.opacna) r.append(h('button.tin.opac', { type: 'button', 'data-f': klic + '-opacna', 'aria-pressed': String(vybrana === 'opacna'), title: nazevTin('opacna'), 'aria-label': nazevTin('opacna'), html: OPAC, onclick: () => cb('opacna') }));
  return r;
}
const radek = (popis, ...d) => h('div.radek', {}, popis ? h('span.popis', {}, popis) : null, ...d);
const vyberPole = (klic, moznosti, hodnota, cb, popis) => { const s = h('select.vstup', { 'data-f': klic, 'aria-label': popis, onchange: () => cb(s.value) }, moznosti.map(([v, n]) => h('option', { value: v, selected: v === hodnota }, n))); s.value = hodnota; return s; };
const zatrzitko = (klic, text, ano, cb) => { const i = h('input', { type: 'checkbox', 'data-f': klic, checked: ano, onchange: () => cb(i.checked) }); return h('label', {}, i, text); };
const cislo = (klic, hod, max, cb, popis) => { const i = h('input.vstup', { type: 'number', min: 1, max, value: hod, 'data-f': klic, 'aria-label': popis, onchange: () => cb(Math.max(1, Math.min(max, Math.round(+i.value) || 1))) }); return i; };
const miniErb = e => K.svg(Object.assign({}, e, { prilba: 'zadna', heslo: '', nazev: '' }), { styl: 'plochy', id: 'm' + (++citId) + '-' }).replace('<svg ', '<svg aria-hidden="true" ');
const dlazdice = (klic, vybrana, nazev, obrazek, cb) => h('button.dlazdice', { type: 'button', 'data-f': klic, 'aria-pressed': String(vybrana), onclick: cb }, h('span', { html: obrazek }), nazev);
const rezVyber = (klic, hod, seznam, cb) => vyberPole(klic, seznam.map(r => [r, r === 'oblouk' ? t('Oblouková (návrší)') : t(J.REZY[r].nazev)]), hod, cb, t('Tvar řezu'));

function kresliPanel() {
  const a = document.activeElement, f = a && a.dataset && a.dataset.f, sc = $('#panel').scrollTop; const o = $('#obsah'); o.textContent = '';
  $$('.zalozky button').forEach(b => { const v = b.dataset.zal === zal; b.setAttribute('aria-selected', String(v)); b.tabIndex = v ? 0 : -1; }); o.setAttribute('aria-labelledby', { stit: 'zalStit', pole: 'zalPole', nad: 'zalNad' }[zal]);
  if (erb.druhy) o.append(h('section', {}, h('div.vrstvy', { role: 'group', 'aria-label': t('Upravovaný erb') }, [['', t('První erb')], ['druhy.', t('Druhý erb')]].map(([k, n]) => h('button.btn.mini', { type: 'button', 'data-f': 'erb-' + k, 'data-erb': k || '1', 'aria-pressed': String(pre() === k), onclick: () => { vrstva = k + 'pole.0'; figura = null; kresliPanel(); zvyrazni(); } }, n, k && erb.druhy.nazev ? ': ' + erb.druhy.nazev : '')))));
  o.append(...{ stit: panelStit, pole: panelPole, nad: panelNad }[zal]().filter(Boolean)); $('#panel').scrollTop = sc;
  if (f) { const e = [...o.querySelectorAll('[data-f]')].find(x => x.dataset.f === f); if (e) e.focus({ preventScroll: true }); }
}

/* ---------- záložka Štít ---------- */
function panelStit() {
  const E = ten(erb);
  const tvary = h('div.dlazdice-mrizka', {}), deleni = h('div.dlazdice-mrizka', {});
  for (const [id, s] of Object.entries(OZ.STITY)) tvary.append(dlazdice('tvar-' + id, E.stit === id, t(s.nazev), `<svg viewBox="-12 -12 424 524" aria-hidden="true"><path d="${s.d}" fill="none" stroke="currentColor" stroke-width="20" stroke-linejoin="round"/></svg>`, () => zmenE(e => { e.stit = id; })));
  const barvy = i => E.pole[i] ? E.pole[i].vyp.a : ['modra', 'zlata', 'zlata', 'modra'][i];
  for (const [id, d] of Object.entries(J.DELENI)) { const p = Array.from({ length: d.n }, (_, i) => ({ vyp: { vz: 'plna', a: barvy(i) } })); if (d.n > 1 && new Set(p.map(x => x.vyp.a)).size < 2) p.forEach((x, i) => { x.vyp.a = [barvy(0), J.KOVY.includes(barvy(0)) ? 'cervena' : 'zlata', J.KOVY.includes(barvy(0)) ? 'cervena' : 'zlata', barvy(0)][i]; }); if (/2$/.test(id)) p[2].vyp.a = p[0].vyp.a; deleni.append(dlazdice('del-' + id, E.deleni === id, t(d.nazev), miniErb({ stit: E.stit, deleni: id, rez: E.rez, pole: p }), () => zmenDeleni(id, p))); }
  return [
    h('section', {}, h('h3', {}, t('Tvar štítu')), tvary, h('p.tlumeny', {}, `${t(OZ.STITY[E.stit].nazev)} – ${t(OZ.STITY[E.stit].doba)}`)),
    h('section', {}, h('h3', {}, t('Dělení štítu')), deleni, E.pole.length > 1 ? radek(t('Tvar řezu'), rezVyber('rez', E.rez, Object.keys(J.REZY), v => zmenE(e => { e.rez = v; }))) : null),
    h('section', {}, h('h3', {}, t('Pole')), ...E.pole.map((p, i) => radek(nazevVrstvy(pre() + 'pole.' + i), p.pod ? h('span.tlumeny', {}, t('dál dělené')) : tinktury('p' + i, p.vyp.a, x => zmenE(e => { e.pole[i].vyp.a = x; if (e.pole[i].vyp.b === x) e.pole[i].vyp.b = p.vyp.a; }))))),
    h('section', {}, radek('', zatrzitko('stredni', t('Střední štítek'), !!E.stredni, v => { zmenE(e => { e.stredni = v ? { vyp: { vz: 'plna', a: J.KOVY.includes(E.pole[0].vyp.a) ? 'cervena' : 'zlata' } } : null; }); if (v) { vrstva = pre() + 'stredni'; figura = null; } }))),
    h('section', {}, h('h3', {}, t('Spojení dvou rodů')), erb.druhy ? radek('', h('button.btn.mini', { type: 'button', 'data-f': 'prohodit', onclick: () => { vrstva = 'pole.0'; figura = null; zmen(e => { const d = e.druhy, n = Object.assign({}, d, { v: e.v, vlastni: e.vlastni }); for (const k of ['koruna', 'stitonosi', 'heslo']) if (e[k]) n[k] = e[k]; const a = kopie(e); for (const k of ['druhy', 'koruna', 'stitonosi', 'vlastni', 'heslo', 'v']) delete a[k]; n.druhy = a; return n; }); } }, '⇄ ' + t('Prohodit štíty')), h('button.btn.mini', { type: 'button', id: 'rozpojit', 'data-f': 'rozpojit', onclick: () => { vrstva = 'pole.0'; figura = null; zmen(e => { delete e.druhy; }); } }, '🗑️ ' + t('Odebrat druhý erb'))) : radek('', h('button.btn.mini', { type: 'button', id: 'spojit', 'data-f': 'spojit', onclick: () => window.ERBY_PROFI.spojit() }, '💍 ' + t('Spojit s druhým erbem…')))),
  ];
}
function zmenDeleni(id, nahrada) {
  const stare = ten(erb).pole.length; zmenE(e => { const p = e.pole.slice(0, J.DELENI[id].n); while (p.length < J.DELENI[id].n) p.push(J.obsah(kopie(nahrada[p.length]))); if (stare === 1 && p.length > 1 && !J.prosty(p[0])) { /* náplň nedělených štítů patří přes celý štít */ const { vyp, poset, ...zb } = p[0]; e.celek = J.obsah(zb, true, { v: erb.v }); p[0] = J.obsah({ vyp, poset }, false, { v: erb.v }); } if (p.length === 1 && stare > 1 && J.prosty(p[0])) { const c = e.celek; p[0] = Object.assign({}, c, { vyp: p[0].vyp, poset: null }); } p.forEach((x, i) => { if (i && p.every(y => J.prosty(y)) && new Set(p.map(y => y.vyp.a)).size === 1) x.vyp.a = nahrada[i].vyp.a; }); e.deleni = id; e.pole = p; });
}
const NAZVY_POLI = { deleny: ['horní', 'dolní'], kosmo: ['horní', 'dolní'], sikmo: ['horní', 'dolní'], polceny: ['pravé', 'levé'], ctvrceny: ['1. pravé horní', '2. levé horní', '3. pravé dolní', '4. levé dolní'], kosmo_ctvrceny: ['horní', 'pravé', 'levé', 'dolní'], deleny2: ['horní', 'prostřední', 'dolní'], polceny2: ['pravé', 'prostřední', 'levé'], del_dole: ['horní', 'pravé dolní', 'levé dolní'], del_nahore: ['pravé horní', 'levé horní', 'dolní'], pol_vlevo: ['pravé', 'levé horní', 'levé dolní'] };
/** Jméno vrstvy v řadě tlačítek; pole uvnitř dál děleného pole se jmenují podle svého dělení. */
function nazevVrstvy(v) { if (jeCelek(v)) return t('přes celý štít'); if (/stredni$/.test(v)) return t('střední štítek'); const [, rod, i] = /^(.*?)\.?pole\.(\d+)$/.exec(v), d = rod === '' || rod === 'druhy' ? ten(erb) : obsahZ(rod); return d.pole.length === 1 ? t('celý štít') : t(NAZVY_POLI[d.deleni][+i]); }
/** Řady tlačítek: štít a pod ním vždy obsah dál děleného pole, ve kterém se zrovna pracuje. */
function radyVrstev() {
  const E = ten(erb), p = pre(), v = [[...E.pole.map((_, i) => p + 'pole.' + i), ...(E.pole.length > 1 ? [p + 'celek'] : []), ...(E.stredni ? [p + 'stredni'] : [])]];
  const c = vrstva.split('.pod.'); let kde = c[0]; for (let i = 0; i < c.length; i++) { if (i) kde += '.pod.' + c[i]; const o = obsahZ(kde); if (o && o.pod) v.push([kde, ...o.pod.pole.map((_, j) => `${kde}.pod.pole.${j}`), ...(o.pod.stredni ? [kde + '.pod.stredni'] : [])]); }
  return v;
}
const tlVrstvy = (x, jm) => h('button.btn.mini', { type: 'button', 'data-f': 'vr-' + x + (jm ? '-c' : ''), 'data-vrstva': jm ? null : x, 'aria-pressed': String(x === vrstva || !jm && vrstva.startsWith(x + '.pod.')), onclick: () => { vrstva = x; figura = null; kresliPanel(); zvyrazni(); } }, jm || nazevVrstvy(x));

/* ---------- záložka Pole a figury ---------- */
const MISTA_N = { stred: 'uprostřed', na: 'na heroldské figuře', pres: 'přes heroldskou figuru', kolem: 'kolem', nahore: 'nahoře', dole: 'dole', vpravo: 'vpravo (vidíte vlevo)', vlevo: 'vlevo (vidíte vpravo)' };
const ROZM_N = { '': 'obvyklé', vedle: 'vedle sebe', pod: 'pod sebou', kosmo: 'kosmo', sikmo: 'šikmo', kruh: 'do kruhu', kriz: 'zkřížené' };
const POL_N = { '': 'vzpřímeně', kosmo: 'kosmo', sikmo: 'šikmo', lezici: 'vodorovně', dolu: 'hlavou dolů' };
function panelPole() {
  const E = ten(erb), o = obsahZ(vrstva), celek = jeCelek(vrstva), v = [], [vr, ...hloub] = radyVrstev(), hl = hloubka(vrstva);
  if (vr.length > 1 || hloub.length) v.push(h('section', {}, h('h3', {}, t('Co upravujete')), vr.length > 1 ? h('div.vrstvy', {}, vr.map(x => tlVrstvy(x))) : null, hloub.map(([cele, ...z]) => h('div.vrstvy.uvnitr', { role: 'group', 'aria-label': t('Uvnitř pole') + ': ' + nazevVrstvy(cele) }, h('span.popis', { 'aria-hidden': 'true' }, '↳'), z.map(x => tlVrstvy(x)), tlVrstvy(cele, t('přes ně'))))));
  if (!celek) { const y = o.vyp; v.push(h('section', { 'data-blok': 'vyp' }, h('h3', {}, t('Tinktura pole')), h('div.blok', {},
    vyberPole('vz', [...Object.entries(J.VYPLNE).map(([k, x]) => [k, t(x.nazev)]), ...(hl < J.MAX_HLOUBKA ? [['pod', t('Dál dělené na pole')]] : [])], o.pod ? 'pod' : y.vz, x => zmenObsah(q => { if (x === 'pod') { q.pod = { deleni: 'polceny', rez: 'rovny', pole: [{ vyp: q.vyp, poset: q.poset }, { vyp: { vz: 'plna', a: protiTin(q.vyp.a) } }] }; return; } delete q.pod; q.vyp = Object.assign({}, q.vyp, { vz: x }); if (x !== 'plna' && !q.vyp.b) q.vyp.b = J.KOVY.includes(q.vyp.a) ? 'cervena' : 'stribrna'; }), t('Vzor pole')),
    ...(o.pod ? deleniPole(o.pod) : [tinktury('va', y.a, x => zmenObsah(q => { if (q.vyp.b === x) q.vyp.b = q.vyp.a; q.vyp.a = x; })), y.b ? tinktury('vb', y.b, x => zmenObsah(q => { if (q.vyp.a === x) q.vyp.a = q.vyp.b; q.vyp.b = x; }), { popis: t('Druhá tinktura') }) : null,
    y.n ? radek(t('Počet řezů'), cislo('vn', y.n, 9, x => zmenObsah(q => { q.vyp.n = x; }), t('Počet řezů')), rezVyber('vr', y.rez, Object.keys(J.REZY), x => zmenObsah(q => { q.vyp.rez = x; }))) : null,
    y.vz === 'plna' ? radek('', zatrzitko('poset', t('Posetí drobnými figurami'), !!o.poset, x => zmenObsah(q => { q.poset = x ? { id: 'lilie', t: protiTin(y.a) } : null; }))) : null,
    o.poset ? h('div.figura-hl', {}, tlFigura(o.poset.id, { t: o.poset.t }, id => zmenObsah(q => { q.poset.id = id; }), 'posf'), tinktury('post', o.poset.t, x => zmenObsah(q => { q.poset.t = x; }))) : null])))); }
  // figury
  const figs = h('section', { 'data-blok': 'figs' }, h('h3', {}, t('Figury'), h('button.btn.mini', { type: 'button', id: 'pridejFiguru', 'data-f': 'pridej', disabled: o.figs.length >= 8, onclick: () => otevriVyber(id => { zmen(e => { const q = vrstva.split('.').reduce((a, k) => a[k], e), pod = celek ? null : o.vyp.a; const g = { id, t: protiTin(pod || E.pole[0].vyp.a), misto: !q.figs.length ? (q.her ? 'na' : 'stred') : q.her && !q.figs.some(x => x.misto === 'kolem') ? 'kolem' : 'nahore' }; if (g.misto === 'na') g.t = protiTin(q.her.t); for (const c of ['b']) if (FIG[id].casti[c] && FIG[id].casti[c].co === 'zbroj') g[c] = [g.t, pod].includes('cervena') ? null : 'cervena'; q.figs.push(g); }); figura = obsahZ(vrstva).figs.length - 1; const i = obsahZ(vrstva).figs.findIndex(g => g.id === id); if (i >= 0) figura = i; kresliPanel(); zvyrazni(); }) }, '+ ' + t('Přidat figuru'))));
  if (!o.figs.length) figs.append(h('p.tlumeny', {}, celek ? t('Figura přes celý štít překryje všechna pole.') : t('Pole je zatím bez figury.')));
  o.figs.forEach((g, i) => figs.append(kartaFigury(g, i, o, celek))); v.push(figs);
  // heroldská figura
  const her = o.her, d = her && J.HEROLD[her.typ];
  v.push(h('section', { 'data-blok': 'her' }, h('h3', {}, t('Heroldská figura')), h('div.blok', {},
    vyberPole('her', [['', t('žádná')], ...Object.entries(J.HEROLD).map(([k, x]) => [k, t(x.nazev)])], her ? her.typ : '', x => zmenObsah(q => { q.her = x ? Object.assign({ t: protiTin(celek ? E.pole[0].vyp.a : o.vyp.a) }, q.her, { typ: x }) : null; }), t('Heroldská figura')),
    her ? tinktury('hert', her.t, x => zmenObsah(q => { q.her.t = x; })) : null,
    her && (d.max > 1 || d.rez.length || d.mod.length) ? radek('', d.max > 1 ? h('label', {}, t('Počet'), cislo('hern', her.n, d.max, x => zmenObsah(q => { q.her.n = x; }), t('Počet'))) : null, d.rez.length ? rezVyber('herr', her.rez, ['rovny', ...d.rez], x => zmenObsah(q => { q.her.rez = x; })) : null, d.mod.length && (her.n === 1 || her.typ === 'krokev') ? vyberPole('herm', [['', t('základní tvar')], ...d.mod.map(m => [m, t(J.MODY[m])])], her.mod, x => zmenObsah(q => { q.her.mod = x; }), t('Obměna')) : null) : null)));
  // hlava, pata, lem
  for (const [k, n] of [['hlava', 'Hlava štítu'], ['pata', 'Pata štítu']]) { const x = o[k]; v.push(h('section', { 'data-blok': k }, h('div.blok', {}, radek('', zatrzitko(k, t(n), !!x, a => zmenObsah(q => { q[k] = a ? { t: k === 'pata' ? (o.vyp.a === 'zelena' ? 'stribrna' : 'zelena') : protiTin(o.vyp.a) } : null; }))), x ? tinktury(k + 't', x.t, a => zmenObsah(q => { q[k].t = a; })) : null, x ? radek('', rezVyber(k + 'r', x.rez, [...Object.keys(J.REZY), ...(k === 'pata' ? ['oblouk'] : [])], a => zmenObsah(q => { q[k].rez = a; })), h('button.btn.mini', { type: 'button', 'data-f': k + 'f', onclick: () => (x.fig ? zmenObsah(q => { q[k].fig = null; }) : otevriVyber(id => zmenObsah(q => { q[k].fig = { id, t: protiTin(x.t), n: 3 }; }))) }, x.fig ? t('Odebrat figuru') : '+ ' + t('Figura'))) : null, x && x.fig ? h('div.figura-hl', {}, tlFigura(x.fig.id, x.fig, id => zmenObsah(q => { q[k].fig.id = id; q[k].fig.b = q[k].fig.c = null; }), k + 'ff'), cislo(k + 'fn', x.fig.n, 12, a => zmenObsah(q => { q[k].fig.n = a; }), t('Počet')), tinktury(k + 'ft', x.fig.t, a => zmenObsah(q => { q[k].fig.t = a; }))) : null))); }
  v.push(h('section', { 'data-blok': 'lem' }, h('div.blok', {}, radek('', zatrzitko('lem', t('Lem'), !!o.lem, a => zmenObsah(q => { q.lem = a ? { t: protiTin(o.vyp.a) } : null; }))), o.lem ? tinktury('lemt', o.lem.t, a => zmenObsah(q => { q.lem.t = a; })) : null)));
  v.push(h('section', { 'data-blok': 'limec' }, h('div.blok', {}, radek('', zatrzitko('limec', t('Turnajský límec'), !!o.limec, a => zmenObsah(q => { q.limec = a ? { t: protiTin(o.vyp.a), n: 3 } : null; })), o.limec ? vyberPole('limn', [['3', t('3 laloky')], ['4', t('4 laloky')], ['5', t('5 laloků')]], String(o.limec.n), a => zmenObsah(q => { q.limec.n = +a; }), t('Počet laloků')) : null), o.limec ? tinktury('limt', o.limec.t, a => zmenObsah(q => { q.limec.t = a; })) : null)));
  return v;
}
/** Dělení uvnitř pole. */
function deleniPole(p) {
  return [radek(t('Dělení'), vyberPole('pd', Object.entries(J.DELENI).filter(d => d[1].n > 1).map(([k, x]) => [k, t(x.nazev)]), p.deleni, x => zmenObsah(q => { const n = J.DELENI[x].n, r = q.pod.pole; while (r.length < n) r.push({ vyp: { vz: 'plna', a: r[r.length - 2] ? r[r.length - 2].vyp.a : protiTin(r[0].vyp.a) } }); r.length = n; q.pod.deleni = x; }), t('Dělení')), rezVyber('pr', p.rez, Object.keys(J.REZY), x => zmenObsah(q => { q.pod.rez = x; }))),
    radek('', zatrzitko('ps', t('Střední štítek'), !!p.stredni, x => { zmenObsah(q => { q.pod.stredni = x ? { vyp: { vz: 'plna', a: protiTin(q.pod.pole[0].vyp.a) } } : null; }); if (x) { vrstva += '.pod.stredni'; figura = null; kresliPanel(); } })), h('p.tlumeny', {}, t('Jednotlivá pole vyberete v řadě nahoře nebo klepnutím do erbu.'))];
}
const protiTin = x => (J.KOVY.includes(x) || x === 'hermelin' ? 'cervena' : 'zlata');
function tlFigura(id, tin, cb, klic, filtr) { return h('button.obrazek', { type: 'button', 'data-f': klic, title: t('Vyměnit figuru'), 'aria-label': t('Vyměnit figuru'), html: K.miniatura(id, { tin: tin && tin.t !== 'opacna' ? tin : null, id: 'f' + (++citId) + '-' }), onclick: () => otevriVyber(cb, filtr) }); }
function kartaFigury(g, i, o, celek) {
  const f = FIG[g.id], otevrena = figura === i, k = 'g' + i + '-', zm = fce => zmenFiguru(i, fce), nazev = (g.n > 1 ? g.n + '× ' : '') + jmenoFigury(g.id);
  const b = h('div.blok' + (otevrena ? '.vybrany' : ''), { 'data-figura': i }, h('div.figura-hl', {}, tlFigura(g.id, g, id => zm(q => { q.id = id; q.b = q.c = null; if (FIG[id].casti.b && FIG[id].casti.b.co === 'zbroj' && ![q.t, o.vyp.a].includes('cervena')) q.b = 'cervena'; }), k + 'ob'), h('button.jm', { type: 'button', 'data-f': k + 'jm', 'aria-expanded': String(otevrena), onclick: () => { figura = otevrena ? null : i; kresliPanel(); zvyrazni(); } }, nazev), h('button.btn.mini', { type: 'button', 'data-f': k + 'x', title: t('Odebrat figuru'), 'aria-label': t('Odebrat figuru'), onclick: () => { figura = null; zmenObsah(q => { q.figs.splice(i, 1); }); } }, '🗑️')));
  if (!otevrena) return b;
  b.append(tinktury(k + 't', g.t, x => zm(q => { q.t = x; }), { opacna: celek ? !!J.dveTinktury(ten(erb)) : !!o.pod && !!J.dveTinktury(o.pod) }));
  for (const c of Object.keys(f.casti)) { const p = f.casti[c], vych = J.vychoziCast(f, c, g.t); b.append(radek(velke(t(p.co)), tinktury(k + c, g[c], x => zm(q => { q[c] = x; }), { popis: t(p.co), jako: p.vych ? t('obvyklá tinktura: {t}', { t: nazevTin(vych) }) : t('jako celá figura') }))); }
  const mista = (o.her ? ['na', 'pres', 'kolem', ...J.HEROLD[o.her.typ].mista].filter(m => m !== 'na' || !/^bok/.test(o.her.typ)) : ['stred', 'kolem', 'nahore', 'dole', 'vpravo', 'vlevo']).filter(m => m === g.misto || m !== 'stred' || !o.figs.some(q => q.misto === 'stred')).filter(m => m === g.misto || m !== 'kolem' || o.her || o.figs.some(q => q !== g && q.misto === 'stred'));
  const roz = ['', ...(g.misto === 'na' ? [] : g.n === 2 ? ['pod', 'kosmo', 'sikmo', ...(g.misto === 'kolem' ? [] : ['kriz'])] : g.n > 2 ? ['vedle', 'pod', 'kosmo', 'sikmo', 'kruh'] : [])].filter(r => { const q = J.rozmisteni(Object.assign({}, g, { rozm: r })); return r === '' || q === r; });
  b.append(radek('', h('label', {}, t('Počet'), cislo(k + 'n', g.n, f.mnoz ? 6 : 12, x => zm(q => { q.n = x; q.rozm = ''; }), t('Počet'))), vyberPole(k + 'm', mista.map(m => [m, t(MISTA_N[m])]), g.misto, x => zm(q => { q.misto = x; q.dx = q.dy = 0; }), t('Umístění')), roz.length > 1 ? vyberPole(k + 'r', roz.map(r => [r, t(ROZM_N[r])]), roz.includes(g.rozm) ? g.rozm : '', x => zm(q => { q.rozm = x; }), t('Rozmístění')) : null));
  b.append(radek('', g.rozm === 'kriz' ? null : vyberPole(k + 'p', Object.entries(POL_N).map(([x, n]) => [x, t(n)]), g.pol, x => zm(q => { q.pol = x; }), t('Poloha')), zatrzitko(k + 'z', t('Obrátit doleva'), !!g.zrc, x => zm(q => { q.zrc = x ? 1 : 0; })), J.muzeRust(g.id) || g.rost ? zatrzitko(k + 'ro', t('Rostoucí (jen horní část)'), !!g.rost, x => zm(q => { q.rost = x ? 1 : 0; })) : null));
  const vel = h('input', { type: 'range', min: 40, max: 140, step: 5, value: Math.round(g.vel * 100), 'data-f': k + 'v', 'aria-label': t('Velikost'), onchange: () => zm(q => { q.vel = +vel.value / 100; }) });
  b.append(radek(t('Velikost'), vel, g.dx || g.dy ? h('button.btn.mini', { type: 'button', 'data-f': k + 's', onclick: () => zm(q => { q.dx = q.dy = 0; }) }, t('Srovnat polohu')) : null));
  return b;
}

/* ---------- záložka Nad štítem ---------- */
function panelNad() {
  const E = ten(erb), v = [], P = Object.entries(OZ.PRILBY), je = E.prilba !== 'zadna';
  v.push(h('section', { 'data-blok': 'prilba' }, h('h3', {}, t('Přilba')), h('div.blok', {}, radek('', vyberPole('prilba', P.map(([k, x]) => [k, t(x.nazev)]), E.prilba, x => zmenE(e => { if (e.prilba === 'zadna' && x !== 'zadna' && !e.ozdoba) { e.ozdoba = 'tocenice'; const tt = [E.pole[0].vyp.a, ...E.pole.flatMap(p => p.figs.map(g => g.t)), ...E.pole.map(p => p.vyp.a)]; e.pokryv = { a: tt.find(q => J.BARVY.includes(q)) || 'modra', b: tt.find(q => J.KOVY.includes(q)) || 'stribrna' }; } e.prilba = x; }), t('Přilba')),
    je ? vyberPole('ozdoba', [['', t('bez točenice')], ['tocenice', t('Točenice')], ['korunka', t('Korunka')]], E.ozdoba, x => zmenE(e => { e.ozdoba = x; }), t('Točenice nebo korunka')) : null), je ? null : h('p.tlumeny', {}, t('S přilbou se odemknou přikryvadla a klenot. Obecní znaky přilbu nemívají.')))));
  if (je) {
    v.push(h('section', { 'data-blok': 'pokryv' }, h('h3', {}, t('Přikryvadla')), h('div.blok', {}, radek(t('Zvenku'), tinktury('pa', E.pokryv.a, x => zmenE(e => { e.pokryv.a = x; }))), radek(t('Zevnitř'), tinktury('pb', E.pokryv.b, x => zmenE(e => { e.pokryv.b = x; }))))));
    const k = E.klenot || { doplnek: 'zadny', fig: null, da: E.pokryv.a, db: E.pokryv.b }, zk = fce => zmenE(e => { const q = kopie(k); fce(q); e.klenot = q; }), g = k.fig, f = g && FIG[g.id];
    const vz = [...E.pole, E.celek].flatMap(o => o.figs).find(x => x.n === 1);
    v.push(h('section', { 'data-blok': 'klenot' }, h('h3', {}, t('Klenot')), h('div.blok', {},
      radek(t('Doplněk'), vyberPole('kd', Object.entries(OZ.DOPLNKY).map(([x, n]) => [x, x === 'zadny' ? t('žádný') : t(n.nazev)]), k.doplnek, x => zk(q => { q.doplnek = x; }), t('Doplněk'))),
      k.doplnek !== 'zadny' ? tinktury('kda', k.da, x => zk(q => { q.da = x; })) : null, k.doplnek !== 'zadny' ? tinktury('kdb', k.db, x => zk(q => { q.db = x; }), { popis: t('Druhá tinktura') }) : null,
      g ? h('div.figura-hl', {}, tlFigura(g.id, g, id => zk(q => { q.fig = { id, t: q.fig.t, rost: J.muzeRust(id) ? q.fig.rost : 0 }; }), 'kf'), h('span.jm', {}, jmenoFigury(g.id)), h('button.btn.mini', { type: 'button', 'data-f': 'kx', title: t('Odebrat figuru'), 'aria-label': t('Odebrat figuru'), onclick: () => zk(q => { q.fig = null; }) }, '🗑️')) : radek('', h('button.btn.mini', { type: 'button', id: 'klenotFigura', 'data-f': 'kp', onclick: () => otevriVyber(id => zk(q => { q.fig = { id, t: E.pokryv.b }; })) }, '+ ' + t('Figura')), vz ? h('button.btn.mini', { type: 'button', id: 'klenotJako', 'data-f': 'kj', onclick: () => zk(q => { q.fig = Object.assign({}, vz, { t: vz.t === 'opacna' ? E.pokryv.b : vz.t, misto: 'stred', vel: 1, dx: 0, dy: 0 }); }) }, t('Jako ve štítě')) : null),
      g ? tinktury('kt', g.t, x => zk(q => { q.fig.t = x; })) : null, ...(g ? Object.keys(f.casti).map(c => radek(velke(t(f.casti[c].co)), tinktury('k' + c, g[c], x => zk(q => { q.fig[c] = x; }), { popis: t(f.casti[c].co), jako: f.casti[c].vych ? t('obvyklá tinktura: {t}', { t: nazevTin(J.vychoziCast(f, c, g.t)) }) : t('jako celá figura') }))) : []),
      g ? radek('', zatrzitko('kz', t('Obrátit doleva'), !!g.zrc, x => zk(q => { q.fig.zrc = x ? 1 : 0; })), J.muzeRust(g.id) || g.rost ? zatrzitko('kr', t('Rostoucí (jen horní část)'), !!g.rost, x => zk(q => { q.fig.rost = x ? 1 : 0; })) : null) : null)));
  }
  v.push(...panelVyzdoba());
  const he = h('input.vstup', { id: 'heslo', maxlength: 60, value: erb.heslo, 'data-f': 'heslo', style: 'width:100%;box-sizing:border-box', 'aria-label': t('Heslo'), placeholder: t('Třeba: Slovo platí'), onchange: () => zmen(e => { e.heslo = he.value.replace(/[\u0022„“”]/g, ''); }) });
  v.push(h('section', { 'data-blok': 'heslo' }, h('h3', {}, t('Heslo na stuze')), h('div.blok', {}, he, nast.styl === 'pecet' ? h('p.tlumeny', {}, t('Na pečeti se místo hesla píše po obvodu název erbu.')) : null)));
  return v;
}

/** Figura mimo štít: obrázek na výměnu a tinktury celku i částí. */
function figuraMimo(klic, f, filtr, zapis) {
  const F = FIG[f.id], zm = fce => zapis(q => fce(q));
  return [h('div.figura-hl', {}, tlFigura(f.id, f, id => zm(q => { q.id = id; delete q.b; delete q.c; }), klic + 'f', filtr), h('span.jm', {}, jmenoFigury(f.id))), tinktury(klic + 't', f.t, x => zm(q => { q.t = x; })), ...Object.keys(F.casti).map(c => radek(velke(t(F.casti[c].co)), tinktury(klic + c, f[c] || null, x => zm(q => { q[c] = x; }), { popis: t(F.casti[c].co), jako: F.casti[c].vych ? t('obvyklá tinktura: {t}', { t: nazevTin(J.vychoziCast(F, c, f.t)) }) : t('jako celá figura') })))];
}
/** Koruna, řádový odznak a štítonoši. */
function panelVyzdoba() {
  const v = [], dva = !!erb.druhy, helm = dva && (erb.prilba !== 'zadna' || erb.druhy.prilba !== 'zadna'), O = erb.odznak, N = erb.stitonosi, jm = o => Object.entries(o).map(([k, x]) => [k, t(x.nazev)]);
  v.push(h('section', { 'data-blok': 'koruna' }, h('h3', {}, t('Koruna na štítě')), h('div.blok', {}, helm ? h('p.tlumeny', {}, t('Nad dvěma štíty s přilbami koruna není.')) : vyberPole('koruna', [['', t('žádná')], ...jm(OZ.KORUNY)], erb.koruna ? erb.koruna.typ : '', x => zmen(e => { e.koruna = x ? { typ: x } : null; }), t('Koruna na štítě')), erb.koruna ? h('p.tlumeny', {}, t('Koruny jsou obecné kresby. Které hodnosti která patřila, se podle země a doby lišilo.')) : null)));
  v.push(h('section', { 'data-blok': 'odznak' }, h('h3', {}, t('Řádový odznak')), h('div.blok', {}, dva ? h('p.tlumeny', {}, t('U dvou štítů vedle sebe dílna odznak nekreslí.')) : vyberPole('odznak', [['', t('žádný')], ...jm(OZ.ODZNAKY)], O ? O.typ : '', x => zmen(e => { e.odznak = x ? { typ: x } : null; }), t('Řádový odznak')),
    ...(O ? [O.t ? radek(O.typ === 'retez' ? t('Řetěz') : t('Stuha'), tinktury('odt', O.t, x => zmen(e => { e.odznak.t = x; }))) : null, ...figuraMimo('od', O.fig, x => (O.typ === 'zkrizene' ? J.ZKRIZIT.includes(x.id) : O.typ === 'kriz' ? J.ZA_STIT.includes(x.id) : ['krize', 'nebe', 'vlastni'].includes(x.sk)), f => zmen(e => { f(e.odznak.fig); })), h('p.tlumeny', {}, t('Odznak je obecný, nepředstavuje žádný skutečný řád.'))] : []))));
  const nos = x => J.STITONOSI.includes(x.id) || x.sk === 'vlastni', jeden = (k, n) => h('div.blok', { 'data-stitonos': k }, radek('', zatrzitko('sn' + k, n, !!(N && N[k]), a => zmen(e => { const s = e.stitonosi || (e.stitonosi = { p: null, l: null, puda: null }); s[k] = a ? kopie(s[k === 'p' ? 'l' : 'p'] || { id: 'lev', t: 'zlata' }) : null; if (!s.p && !s.l) e.stitonosi = null; }))), ...(N && N[k] ? figuraMimo('sn' + k, N[k], nos, f => zmen(e => { f(e.stitonosi[k]); })) : []));
  v.push(h('section', { 'data-blok': 'stitonosi' }, h('h3', {}, t('Štítonoši')), h('div.dvojblok', {}, jeden('p', t('Pravý (vidíte vlevo)')), jeden('l', t('Levý (vidíte vpravo)')), N ? h('div.blok', {}, radek(t('Stojí na'), vyberPole('puda', [['', t('ničem')], ...jm(OZ.PUDY)], N.puda ? N.puda.typ : '', x => zmen(e => { e.stitonosi.puda = x ? { typ: x } : null; }), t('Stojí na'))), N.puda ? tinktury('pudat', N.puda.t, x => zmen(e => { e.stitonosi.puda.t = x; })) : null) : null)));
  return v;
}

/* ================= výběr figury ================= */
const SKUPINY = { vse: 'Vše', zver: 'Zvířata', baje: 'Bájní tvorové', ptaci: 'Ptáci', voda: 'Z vody', rostliny: 'Rostliny', nebe: 'Nebe a tvary', krize: 'Kříže', stavby: 'Stavby', zbrane: 'Zbraně', naradi: 'Nářadí a věci', odznaky: 'Odznaky', vlastni: 'Vlastní' };
let vyberCb = null, vyberFiltr = null, vyberSk = 'vse', pozor = null;
const bezHacku = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function otevriVyber(cb, filtr) { vyberCb = cb; vyberFiltr = filtr || null; if (vyberFiltr && vyberSk !== 'vse' && !Object.values(FIG).some(f => f.sk === vyberSk && vyberFiltr(f))) vyberSk = 'vse'; $('#tlVlastni').hidden = !!vyberFiltr && !vyberFiltr({ sk: 'vlastni', id: '' }); $('#hledat').value = ''; kresliVyber(); $('#dlgFigury').showModal(); if (matchMedia('(pointer:fine)').matches) $('#hledat').focus(); }
function kresliVyber() {
  const s = $('#skupiny'), hodi = f => !vyberFiltr || vyberFiltr(f); s.textContent = ''; for (const [k, n] of Object.entries(SKUPINY)) if (k === 'vse' || Object.values(FIG).some(f => f.sk === k && hodi(f))) s.append(h('button.btn.mini', { type: 'button', 'data-skupina': k, 'aria-pressed': String(vyberSk === k), onclick: () => { vyberSk = k; kresliVyber(); } }, t(n)));
  const q = bezHacku($('#hledat').value.trim()), m = $('#vyberFigur'); m.textContent = ''; if (pozor) pozor.disconnect();
  pozor = new IntersectionObserver(z => z.forEach(x => { if (x.isIntersecting) { pozor.unobserve(x.target); x.target.querySelector('.ob').innerHTML = K.miniatura(x.target.dataset.id, { id: 'w' + (++citId) + '-' }); } }), { root: $('#dlgFigury .okno-telo'), rootMargin: '200px' });
  let n = 0; for (const [id, f] of Object.entries(FIG)) { if (!hodi(f) || f.def && !figury.has(id)) continue; const j = jmenoFigury(id); if (q ? !bezHacku(j + ' ' + f.n.join(' ') + ' ' + t(SKUPINY[f.sk])).includes(q) : vyberSk !== 'vse' && f.sk !== vyberSk) continue; n++; const b = h('button.dlazdice', { type: 'button', 'data-id': id, onclick: () => { $('#dlgFigury').close(); const cb = vyberCb; vyberCb = null; if (cb) cb(id); } }, h('span.ob', {}), j); if (f.def) m.append(h('div.vlastni-figura', {}, b, h('button.btn.mini', { type: 'button', title: t('Smazat vlastní figuru'), 'aria-label': t('Smazat vlastní figuru') + ': ' + j, onclick: () => window.ERBY_PROFI.smazFiguru(id) }, '🗑️'))); else m.append(b); pozor.observe(b); }
  if (!n) m.append(h('p.tlumeny', { style: 'grid-column:1/-1' }, t('Takovou figuru dílna nemá.')));
}
$('#hledat').addEventListener('input', kresliVyber);

/* ================= galerie, moje erby ================= */
const pismoHned = () => (fonty[nast.pismo] && typeof fonty[nast.pismo] === 'object' ? fonty[nast.pismo] : null), pismoPredem = async () => { if (!pismoHned()) try { fonty[nast.pismo] = await FONTY.opentype(nast.pismo); } catch { /* obrázky budou bez textu hesla */ } };
const obrazekErbu = e => K.svg(e, { styl: 'plochy', paleta: nast.paleta, pismo: pismoHned(), id: 'q' + (++citId) + '-' }).replace('<svg ', '<svg aria-hidden="true" ');
let galHotova = false;
$('#tlGalerie').addEventListener('click', async () => { if (!galHotova) { await pismoPredem(); if (galHotova) return; galHotova = true; for (const g of window.ERBY_GALERIE) { const e = J.normalizuj(Object.assign(B.rozbor(g.popis).erb, { stit: g.stit, nazev: g.nazev })); $('#galerie').append(h('button.karta', { type: 'button', onclick: () => { $('#dlgGalerie').close(); vrstva = 'pole.0'; figura = null; zmen(() => Object.assign(kopie(e), { nazev: t(g.nazev) })); } }, h('span', { html: obrazekErbu(e), style: 'width:100%' }), h('span.jm', {}, t(g.nazev)))); } } $('#dlgGalerie').showModal(); });
$('#tlNahoda').addEventListener('click', () => { vrstva = 'pole.0'; figura = null; const s = Math.random().toString(36).slice(2, 10); zmen(e => J.nahodny(s, { klenot: Math.random() < 0.6 })); });
async function ulozMoje() { let n = erb.nazev.trim(); if (!n) { n = await Dialog.zeptej(t('Jak se erb jmenuje?'), ''); if (n == null) return; n = n.trim() || t('Erb bez názvu'); zmen(e => { e.nazev = n; }); } const s = moje.find(m => m.erb.nazev === erb.nazev); if (s) { s.erb = kopie(erb); s.cas = Date.now(); } else moje.push({ id: nahodneId(), cas: Date.now(), stitky: '', pozn: '', erb: kopie(erb) }); if (uloz(true)) Dialog.info(t('Uloženo mezi moje erby.')); }

/* ================= výstup ================= */
const jmenoSouboru = () => (bezHacku(erb.nazev).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'erb').slice(0, 60);
function stahni(blob, jmeno) { const u = URL.createObjectURL(blob), a = h('a', { href: u, download: jmeno }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); }
/** SVG → plátno dané šířky (delší strana max). */
function naPlatno(svg, max, pozadi) { return new Promise((ok, ne) => { const r = K.rozmer(svg), k = max / Math.max(r.w, r.h), w = Math.round(r.w * k), v = Math.round(r.h * k), i = new Image(); const s = svg.replace(/^<svg ([^>]*?)>/, (c, a) => `<svg ${a.replace(/ (width|height)=\S+/g, '')} width="${w}" height="${v}">`), u = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })); i.onload = () => { const c = h('canvas', { width: w, height: v }), x = c.getContext('2d'); if (pozadi) { x.fillStyle = pozadi; x.fillRect(0, 0, w, v); } x.drawImage(i, 0, 0, w, v); URL.revokeObjectURL(u); ok(c); }; i.onerror = () => { URL.revokeObjectURL(u); ne(new Error('svg')); }; i.src = u; }); }
const naBlob = c => new Promise((ok, ne) => c.toBlob(b => (b ? ok(b) : ne(new Error('png'))), 'image/png'));
/** Písma pro výstup musí být načtená, jinak by heslo chybělo. */
async function cekejPisma() { const id = nast.styl === 'pecet' ? (erb.nazev.trim() ? 'marcellus' : null) : erb.heslo && !nast.jenStit ? nast.pismo : null; if (id && (!fonty[id] || fonty[id] === 1)) try { fonty[id] = await FONTY.opentype(id); } catch { /* hlásí už pismo() */ } }
const svgVen = x => K.svg(erb, volbyKresby(Object.assign({ id: 'e-' }, x)));
function radkyTextu(x, text, max) { const v = []; let r = ''; for (const s of text.split(' ')) { const z = r ? r + ' ' + s : s; if (r && x.measureText(z).width > max) { v.push(r); r = s; } else r = z; } if (r) v.push(r); return v; }
/** List A4 na plátno (300 dpi): název, erb, popis. */
async function listA4() {
  const W = 2480, H = 3508, c = h('canvas', { width: W, height: H }), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#111'; x.textAlign = 'center';
  let y = 260; if (erb.nazev) { let v = 120; do { x.font = `${v}px Georgia, "Times New Roman", serif`; v -= 6; } while (x.measureText(erb.nazev).width > W - 400 && v > 40); x.fillText(erb.nazev, W / 2, y); y += 90; }
  x.font = '52px Georgia, "Times New Roman", serif'; let r = radkyTextu(x, B.blason(erb), W - 520); if (ukazAnglicky()) r = [...r, '', ...radkyTextu(x, BE.blason(erb), W - 520)]; if (r.length > 14) { x.font = '40px Georgia, "Times New Roman", serif'; r = radkyTextu(x, B.blason(erb), W - 400); if (ukazAnglicky()) r = [...r, '', ...radkyTextu(x, BE.blason(erb), W - 400)]; }
  const rv = parseInt(x.font, 10) * 1.46, dole = H - 200 - r.length * rv, e = await naPlatno(svgVen(), 2300), k = Math.min((W - 360) / e.width, (dole - y - 110) / e.height); x.drawImage(e, (W - e.width * k) / 2, y + (dole - y - 110 - e.height * k) / 2, e.width * k, e.height * k);
  r.forEach((s, i) => x.fillText(s, W / 2, dole + i * rv)); return c;
}
let jsPdfNacteno = null;
const jsPdf = () => jsPdfNacteno || (jsPdfNacteno = new Promise((ok, ne) => { const s = h('script', { src: 'lib/jspdf.umd.min.js' }); s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => { jsPdfNacteno = null; ne(new Error('jspdf')); }; document.head.append(s); }));
function pripravTisk() { const T = $('#tisk'); T.textContent = ''; if (erb.nazev) T.append(h('h1', {}, erb.nazev)); T.append(h('div', { html: svgVen({ id: 't-' }) }), h('p', { lang: 'cs' }, B.blason(erb))); if (ukazAnglicky()) T.append(h('p', { lang: 'en' }, BE.blason(erb))); }
addEventListener('beforeprint', () => { if (!window.ERBY_PROFI.tiskneAlbum) pripravTisk(); });
const AKCE = {
  async novy() { if (!await Dialog.potvrd(t('Začít s prázdným štítem? Současný erb zůstane v kroku zpět.'))) return; const st = erb.stit; vrstva = 'pole.0'; figura = null; zal = 'stit'; zmen(() => J.normalizuj({ stit: st, pole: [{ vyp: { vz: 'plna', a: 'modra' } }] })); },
  uloz: ulozMoje, moje() { window.ERBY_PROFI.album(); }, spojit() { window.ERBY_PROFI.spojit(); }, vlastni() { window.ERBY_PROFI.vlastni(null); },
  jsonVen() { stahni(new Blob([JSON.stringify({ format: 'erbovni-dilna', verze: 1, erb, popis: B.blason(erb), popisEn: BE.blason(erb) }, null, 1)], { type: 'application/json' }), jmenoSouboru() + '.json'); }, jsonDo() { $('#souborJson').click(); },
  async odkaz() { const u = location.href.split('#')[0] + '#e=' + doOdkazu(erb), dl = u.length > 6000; try { await navigator.clipboard.writeText(u); Dialog.info(dl ? t('Odkaz je ve schránce. Kvůli vlastní figuře má {n} znaků a některé aplikace ho zkrátí, jistější je poslat soubor erbu.', { n: u.length }) : t('Odkaz je ve schránce.')); } catch { await Dialog.zeptej(t('Odkaz na erb:'), u); } },
  svg() { stahni(new Blob([svgVen({ sirka: 1000 })], { type: 'image/svg+xml' }), jmenoSouboru() + '.svg'); },
  async png() { stahni(await naBlob(await naPlatno(svgVen(), 2400)), jmenoSouboru() + '.png'); }, async pngBile() { stahni(await naBlob(await naPlatno(svgVen(), 2400, '#fff')), jmenoSouboru() + '_bile.png'); },
  async pdf() { const [P, c] = await Promise.all([jsPdf(), listA4()]), d = new P({ unit: 'mm', format: 'a4', compress: true }); d.setProperties({ title: erb.nazev || 'Erb' }); d.addImage(c.toDataURL('image/jpeg', 0.93), 'JPEG', 0, 0, 210, 297); stahni(d.output('blob'), jmenoSouboru() + '.pdf'); },
  tisk() { pripravTisk(); print(); },
  razitko() { stahni(new Blob([K.razitko(erb, { mm: 30 })], { type: 'image/svg+xml' }), jmenoSouboru() + '_razitko.svg'); Dialog.info(t('V Razítkách soubor nahrajte jako vlastní SVG.')); }, razitkoSraf() { stahni(new Blob([K.razitko(erb, { mm: 40, sraf: true })], { type: 'image/svg+xml' }), jmenoSouboru() + '_razitko_srafy.svg'); Dialog.info(t('V Razítkách soubor nahrajte jako vlastní SVG.')); },
  async schranka() { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': naPlatno(svgVen(), 1600).then(naBlob) })]); Dialog.info(t('Obrázek je ve schránce, na listině stiskněte Ctrl+V.')); } catch { Dialog.chyba(t('Prohlížeč obrázek do schránky nepustil. Uložte ho jako PNG a vložte ze souboru.')); } },
  async pecet() { stahni(await naBlob(await naPlatno(K.podkladPeceti(erb), 900, '#fff')), jmenoSouboru() + '_pecet.png'); Dialog.info(t('V Pergamenu ho vyberte jako obrázek do pečeti.')); },
};
async function proved(a) { zavriNabidky(); try { await cekejPisma(); await AKCE[a](); } catch (e) { console.error(e); Dialog.chyba(t('Nepovedlo se, zkuste to prosím znovu.')); } }
$('#souborJson').addEventListener('change', async ev => { const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; try { if (f.size > 2e7) throw 0; const d = JSON.parse(await f.text()), e = d.erb || d; if (d && Array.isArray(d.erby)) { window.ERBY_PROFI.nactiAlbum(d); return; } if (!e || !Array.isArray(e.pole)) throw 0; vrstva = 'pole.0'; figura = null; zmen(() => J.normalizuj(e)); Dialog.info(t('Erb je načtený.')); } catch { Dialog.chyba(t('Tohle není soubor z Erbovní dílny.')); } });

/* ================= popis: psaní a rozbor ================= */
let casPopisu = 0, rozebrano = '';
/** Co popis neříká (velikost, posun), převezmi ze starého erbu, pokud figura zůstala. */
function prenes(novy, stary) {
  novy.nazev = stary.nazev; novy.stit = stary.stit; if (novy.druhy && stary.druhy) { novy.druhy.nazev = stary.druhy.nazev; novy.druhy.stit = stary.druhy.stit; }
  const pary = (a, b) => { if (!a || !b) return; for (const g of a.figs) { const s = b.figs.find(x => x.id === g.id && x.misto === g.misto && x.n === g.n); if (s) { g.vel = s.vel; g.dx = s.dx; g.dy = s.dy; } } if (a.pod && b.pod) { a.pod.pole.forEach((p, i) => pary(p, b.pod.pole[i])); pary(a.pod.stredni, b.pod.stredni); } };
  for (const [a, b] of [[novy, stary], [novy.druhy, stary.druhy]]) if (a && b) { a.pole.forEach((p, i) => pary(p, b.pole[i])); pary(a.celek, b.celek); pary(a.stredni, b.stredni); } return novy;
}
function rozeberPopis(nasilim) {
  const b = $('#blason'), r = B.rozbor(b.value); rozebrano = b.value; const z = $('#popisZpravy'), vyplnit = v => t(v.v, v.p); z.textContent = ''; b.classList.toggle('chyba', !!r.chyby.length);
  if (r.prazdne) return; for (const c of r.chyby) z.append(h('li.ch', {}, '✏️ ', h('button', { type: 'button', onclick: () => { b.focus(); b.setSelectionRange(c.od, c.od + c.slovo.length); } }, h('span', { 'data-i18n': 'ne' }, c.slovo), ': ' + vyplnit(c.co)))); for (const p of r.pozn) z.append(h('li.p', {}, 'ℹ️ ', h('span', {}, vyplnit(p))));
  if (r.chyby.length && !nasilim) { z.append(h('li', {}, h('button', { type: 'button', id: 'nakresliPresto', onclick: () => rozeberPopis(true) }, t('Nakreslit to, čemu dílna rozumí')))); return; }
  zmen(() => prenes(kopie(r.erb), erb), { bezPopisu: true });
}
$('#blason').addEventListener('input', () => { vyskaPopisu(); clearTimeout(casPopisu); casPopisu = setTimeout(() => rozeberPopis(false), 450); });
$('#blason').addEventListener('blur', () => { clearTimeout(casPopisu); const b = $('#blason'); if (b.value.trim() === B.blason(erb)) return; if (b.value.trim() && b.value !== rozebrano) rozeberPopis(false); /* jinak by se tlačítka hlášek vyměnila pod myší */ if (!b.classList.contains('chyba')) b.value = B.blason(erb); });
$('#tlEn').addEventListener('click', () => { nast.en = !ukazAnglicky(); uloz(); kresliAnglicky(); });
$('#kopirujEn').addEventListener('click', async () => { try { await navigator.clipboard.writeText(BE.blason(erb)); Dialog.info(t('Popis je ve schránce.')); } catch { getSelection().selectAllChildren($('#blasonEn')); Dialog.chyba(t('Zkopírujte označený popis klávesami Ctrl+C.')); } });
$('#kopirujPopis').addEventListener('click', async () => { try { await navigator.clipboard.writeText(B.blason(erb)); Dialog.info(t('Popis je ve schránce.')); } catch { $('#blason').select(); Dialog.chyba(t('Zkopírujte označený popis klávesami Ctrl+C.')); } });

/* ================= lišta, nabídky, klávesy ================= */
function zavriNabidky() { $$('.nabidka').forEach(n => { n.hidden = true; }); $$('[data-nabidka]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
function kresliStyl() {
  const n = $('#nabStyl'); n.textContent = ''; const volba = (skup, klic, seznam) => { n.append(h('span.titulek', {}, skup)); for (const [k, x] of Object.entries(seznam)) n.append(h('button.tl.prep', { type: 'button', role: 'menuitemradio', 'data-volba': klic + ':' + k, 'aria-checked': String(nast[klic] === k), onclick: () => { nast[klic] = k; uloz(); kresliStyl(); kresliErb(); kresliPanel(); } }, t(x.nazev || x))); };
  volba(t('Styl kresby'), 'styl', K.STYLY); if (nast.styl === 'plochy') volba(t('Odstíny'), 'paleta', K.PALETY); if (nast.styl === 'prapor') { volba(t('Tvar praporu'), 'prapor', K.PRAPORY); volba(t('Odstíny'), 'paleta', K.PALETY); n.append(h('p.tlumeny', { style: 'padding:4px 10px;margin:0;max-width:260px' }, erb.druhy ? t('Dva spojené erby jsou na praporu vedle sebe v polceném listu.') : t('Na prapor patří jen náplň štítu.'))); } else if (nast.styl === 'pecet') volba(t('Vosk'), 'vosk', K.VOSKY); else { volba(t('Písmo hesla'), 'pismo', PISMA); n.append(h('hr'), h('button.tl.prep', { type: 'button', role: 'menuitemcheckbox', 'data-volba': 'jenStit', 'aria-checked': String(nast.jenStit), onclick: () => { nast.jenStit = !nast.jenStit; uloz(); kresliStyl(); kresliErb(); } }, t('Zobrazit jen štít'))); }
}
$$('[data-nabidka]').forEach(b => { b.setAttribute('aria-expanded', 'false'); b.addEventListener('click', () => { const n = $('#' + b.dataset.nabidka), byla = !n.hidden; zavriNabidky(); if (byla) return; if (n.id === 'nabStyl') kresliStyl(); n.hidden = false; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(); n.style.top = r.bottom + 4 + 'px'; n.style.left = Math.max(8, Math.min(r.left, innerWidth - n.offsetWidth - 8)) + 'px'; const p = n.querySelector('.tl'); if (p) p.focus({ preventScroll: true }); }); });
document.addEventListener('pointerdown', ev => { if (!ev.target.closest('.nabidka,[data-nabidka]')) zavriNabidky(); });
$$('.nabidka [data-akce]').forEach(b => b.addEventListener('click', () => proved(b.dataset.akce)));
$$('.nabidka').forEach(n => n.addEventListener('keydown', ev => { if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return; ev.preventDefault(); const p = [...n.querySelectorAll('.tl')], i = p.indexOf(document.activeElement); p[(i + (ev.key === 'ArrowDown' ? 1 : p.length - 1)) % p.length].focus(); }));
$$('.zalozky button').forEach((b, i, v) => { b.addEventListener('click', () => { zal = b.dataset.zal; kresliPanel(); zvyrazni(); }); b.addEventListener('keydown', ev => { const s = { ArrowRight: 1, ArrowLeft: -1 }[ev.key]; if (s) { const q = v[(i + s + v.length) % v.length]; q.click(); q.focus(); } }); });
$('#zpet').addEventListener('click', () => krokZpet(zpet, vpred)); $('#vpred').addEventListener('click', () => krokZpet(vpred, zpet));
$('#nazev').addEventListener('change', () => zmen(e => { e.nazev = $('#nazev').value; }, { bezPopisu: true }));
$('#tlNapoveda').addEventListener('click', () => { const s = $('#srafovani'); if (!s.children.length) for (const x of J.TIN) s.append(h('div', {}, h('span', { html: vzorek(x, 'rytina'), style: 'display:flex' }), velke(nazevTin(x)))); $('#dlgNapoveda').showModal(); });
$$('[data-zavri]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close())); $$('dialog.okno').forEach(d => d.addEventListener('click', ev => { if (ev.target === d) d.close(); }));
addEventListener('keydown', ev => {
  if (ev.key === 'Escape') { const n = $$('.nabidka').find(x => !x.hidden); zavriNabidky(); if (n) $(`[data-nabidka="${n.id}"]`).focus(); }
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey || document.querySelector('dialog[open]')) return;
  const k = ev.key.toLowerCase(), pise = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && !['checkbox', 'range'].includes(document.activeElement.type);
  if (k === 's') { ev.preventDefault(); if (document.activeElement.blur) document.activeElement.blur(); proved('uloz'); } else if (pise) return; else if (k === 'z' && !ev.shiftKey) { ev.preventDefault(); krokZpet(zpet, vpred); } else if (k === 'y' || k === 'z') { ev.preventDefault(); krokZpet(vpred, zpet); }
});

/* ================= start ================= */
function zeHashe() { const m = /[#&]e=([\w-]+)/.exec(location.hash); if (!m) return null; const e = zOdkazu(m[1]); if (!e) Dialog.chyba(t('Odkaz na erb je poškozený.')); history.replaceState(null, '', location.pathname + location.search); return e; }
/** Když úložiště naposledy přepsalo jiné okno, vrátí se po obnovení stránky erb tohoto okna. */
function zOkna() { try { const o = JSON.parse(sessionStorage.getItem(KLIC + '_okno')); return o && ulozene.okno && o.okno !== ulozene.okno && o.erb && Array.isArray(o.erb.pole) ? o.erb : null; } catch { return null; } }
{ const o = zeHashe(), moj = zOkna(), p = moj || ulozene.prace; if (moj) cizi = false; erb = p && typeof p === 'object' ? povys(J.normalizuj(p)) : ukazka(); if (o) { const n = povys(o); odloz(n); zpet.push(JSON.stringify(erb)); erb = n; cizi = true; uloz(); } }
addEventListener('hashchange', () => { const o = zeHashe(); if (o) { odloz(povys(o)); zmen(() => o, { cizi: true }); } });
kresliVse({});
window.ERBY_UI = { get erb() { return erb; }, get nast() { return nast; }, get moje() { return moje; }, set moje(m) { moje = m; }, get figury() { return figury; }, get vrstva() { return vrstva; }, zmen, slouci, nahodneId, listA4, naPlatno, svgVen, doOdkazu, zOdkazu, pripravTisk, ukazAnglicky,
  h, t, $, $$, kopie, povys, uloz, stahni, jmenoSouboru, bezHacku, obrazekErbu, pismoPredem, jmenoFigury, vyberPole, zatrzitko, radek, tinktury, prvniPole() { vrstva = 'pole.0'; figura = null; }, vyberHotov(id) { const cb = vyberCb; vyberCb = null; if ($('#dlgFigury').open) $('#dlgFigury').close(); if (cb) cb(id); return !!cb; }, vyberCeka: () => $('#dlgFigury').open && !!vyberCb, vyberPusti: f => !vyberFiltr || vyberFiltr(f), kresliVyber };
})();
