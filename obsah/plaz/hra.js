/* ============================================================
   plaz/hra.js – hra Plážový sběratel: vycházka, klidný režim, sbírka, police, album a ovládání.
   Pravidla (příliv, druhy, rozmístění) jsou v PlazLogika přímo ve stránce, kresby v kresby.js, obraz v scena.js.
   ============================================================ */
(function () {
'use strict';
const L = PlazLogika, K = PlazKresby, X = PlazScena.vytvor(L), Z = RELAX.zvuk;
const $ = id => document.getElementById(id);
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* nevadí */ } } };
const KLIC = 'webapp_hra_plaz', KLIC_ZVUK = 'webapp_hra_plaz_zvuk';
const W = L.W, V = L.V, clamp = RELAX.clamp;
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

/* ---------- uložený postup ---------- */
let S = { H: 0, plaz: 'zatoka', atlas: {}, zive: {}, foto: {}, vychazky: 0, denni: null, vych: null, denik: [], police: {}, klidnych: 0, nast: null };
const NAST = { klid: false, doba: 'plyne', poc: 'polojasno' };
function nactiStav() {
  try { const s = JSON.parse(ls.get(KLIC) || 'null'); if (s && typeof s === 'object') S = Object.assign(S, s); } catch { /* nový sběratel */ }
  for (const k of ['atlas', 'zive', 'foto', 'police']) if (!S[k] || typeof S[k] !== 'object') S[k] = {};
  if (!Array.isArray(S.denik)) S.denik = [];
  S.nast = Object.assign({}, NAST, S.nast);
  if (!DOBY[S.nast.doba]) S.nast.doba = NAST.doba;
  if (!L.POCASI[S.nast.poc]) S.nast.poc = NAST.poc;
  if (!Number.isFinite(S.H) || S.H <= 0) { const d = new Date(); S.H = L.denZData(datumDnes()) * 24 + d.getHours() + d.getMinutes() / 60; }
  if (!L.PLAZ[S.plaz]) S.plaz = 'zatoka';
  S.police = L.srovnejPolici(S.police, sebrane());
}
function ulozStav() { ls.set(KLIC, JSON.stringify(S)); }
const sebrane = () => L.DRUHY.filter(d => S.atlas[d.id] && S.atlas[d.id].n > 0).map(d => d.id);
const pocetDruhu = () => sebrane().length;
function datumDnes() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const DNY = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
function datumText(den) { const d = new Date(Date.UTC(2000, 0, 1) + den * 864e5); return DNY[d.getUTCDay()] + ' ' + d.getUTCDate() + '. ' + (d.getUTCMonth() + 1) + '.'; }
const casText = H => { const h = ((H % 24) + 24) % 24; return String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor((h % 1) * 60)).padStart(2, '0'); };
const trvani = h => Math.floor(h) + ' h ' + String(Math.floor((h % 1) * 60)).padStart(2, '0') + ' min';
const metry = v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2).replace('.', ',') + ' m';
const hvezdy = n => '★'.repeat(n) + '☆'.repeat(5 - n);

/* ---------- zvuky: nástroje a nahrávky ze společného základu, racek je vlastní ---------- */
const Zvuk = {
  nalez(vz, novy) { const st = novy ? [4, 6, 8, 11] : [4, 6]; st.forEach((i, k) => Z.ton(vz >= 4 ? 'zvonek' : 'kalimba', Z.stupen('pentaDur', 60, i + (vz >= 4 ? 2 : 0)), { hlas: 0.42, za: k * 0.12 })); if (vz >= 4) Z.ton('misa', Z.stupen('pentaDur', 48, 2), { hlas: 0.3, za: 0.3 }); },
  hrab() { for (let i = 0; i < 3; i++) Z.sum({ f: 1700 + i * 320, f2: 900, q: 0.8, delka: 0.13, hlas: 0.13, za: i * 0.17 }); },
  spoust() { Z.cvak({ f: 1300, hlas: 0.3 }); Z.sum({ f: 3200, q: 1, delka: 0.07, hlas: 0.16, za: 0.03 }); },
  varuj() { Z.ton('misa', 196, { hlas: 0.4 }); Z.plac({ hlas: 0.16 }); },
  jemne() { Z.plac({ hlas: 0.14 }); Z.ton('kalimba', Z.stupen('pentaDur', 60, 5), { hlas: 0.3, za: 0.1 }); },
  krok(voda, mokro) { if (voda) Z.plac({ hlas: 0.05 }); else Z.sum({ f: mokro ? 620 : 1500, f2: mokro ? 380 : 900, q: 0.7, delka: 0.09, hlas: 0.035, utok: 0.02 }); },
  racek() {
    const ac = Z.kontext, ven = Z.vystup; if (!ac || !ven || !Z.hraje) return; const hl = 0.03 * (0.5 + Math.random() * 0.5), t0 = ac.currentTime + 0.02, k = 2 + Math.floor(Math.random() * 3), p = 0.88 + Math.random() * 0.3, pan = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); if (pan.pan) pan.pan.value = Math.random() * 1.4 - 0.7; pan.connect(ven);
    for (let i = 0; i < k; i++) { const t = t0 + i * 0.3, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(1350 * p, t); o.frequency.linearRampToValueAtTime(1900 * p, t + 0.06); o.frequency.exponentialRampToValueAtTime(1000 * p, t + 0.25); f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 3; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(hl, t + 0.05); g.gain.linearRampToValueAtTime(0, t + 0.27); o.connect(f); f.connect(g); g.connect(pan); o.start(t); o.stop(t + 0.3); if (i === k - 1) o.onended = () => pan.disconnect(); }
  },
};
const skrabe = Z.plynuly({ f: 1500, q: 0.6 });
let zvukCas = 0;
function prostrediZvuk() {
  const blizko = rezim === 'venku' ? clamp(1 - (L.vyska(pl, hrac.x, hrac.y) - hladinaTed()) / 1.5, 0, 1) : 0.45, d = PlazScena.doba(hodTed()), p = pocTed();
  Z.prostredi({ vlny: 0.32 + 0.45 * blizko + (p === 'bourka' ? 0.12 : 0), vitr: p === 'vitr' ? 0.5 : p === 'bourka' ? 0.35 : 0.1, dest: p === 'dest' ? 0.5 : 0, cvrcci: 0.22 * d.noc * (1 - blizko * 0.6), hrom: p === 'bourka' ? 0.12 : 0, ptaci: d.noc ? 0 : 0.1 * (1 - blizko) });
}

/* ---------- stav vycházky ---------- */
const DOBY = { plyne: ['🔄', 'Plyne sama', null], rano: ['🌅', 'Ráno', 6.9], den: ['☀️', 'Poledne', 11.5], zlata: ['🌇', 'Zlatá hodina', 17.9], soumrak: ['🌆', 'Soumrak', 19.1], noc: ['🌙', 'Měsíční noc', 23] };
let rezim = 'doma';          // doma | venku | konec
let V_ = null;               // běžící vycházka
let pl = null;
let hrac = { x: W / 2, y: 3, smer: Math.PI / 2, krok: 0, jde: false };
let cil = null, drzi = false, klavesy = {}, hrabani = null, castice = [], rychlost = 1, klacik = false, tah = null;
let casSim = 0, casVln = 0, kamX = W / 2, kamY = 12, posledniVarovani = 0, posledniHloubka = 0, stopaStrana = 1, hodPlyne = 9.5, klidVoda = L.KLID_HLADINA, blesk = 0;

const aktualniH = () => V_ ? V_.H : S.H;
const klidne = () => !!(V_ && V_.klid);
function hladinaTed() { return rezim === 'venku' && V_ ? (V_.klid ? klidVoda : L.hladina(V_.H)) : -0.15; }
function hodTed() {
  if (rezim === 'venku' && V_ && !V_.klid) return ((V_.H % 24) + 24) % 24;
  if (V_ && V_.klid || S.nast.klid) return DOBY[S.nast.doba][2] === null ? hodPlyne : DOBY[S.nast.doba][2];
  const d = new Date(); return clamp(d.getHours() + d.getMinutes() / 60, 6.8, 18.6);   // úvodní pohled: skutečná denní doba, ale vždy za světla
}
const pocTed = () => V_ ? (V_.klid ? S.nast.poc : V_.poc) : S.nast.klid ? S.nast.poc : L.pocasi(Math.floor(L.dalsiOdliv(S.H).H / 24));

function nastavPlaz(id, datum) { pl = L.plaz(id, datum); X.nastav(pl); }
function postavHrace() { hrac = { x: W / 2, y: 3.2, smer: Math.PI / 2, krok: 0, jde: false }; }

function zacniVychazku(denni) {
  let plazId = S.plaz, datum = '', H, o, poc;
  if (denni) {
    datum = datumDnes(); plazId = 'denni';
    const den = L.denZData(datum); o = L.dalsiOdliv(den * 24 + 6); poc = L.pocasi(den, 'denni'); H = o.H - 2;
  } else { o = L.dalsiOdliv(S.H); poc = L.pocasi(Math.floor(o.H / 24)); H = Math.max(S.H, o.H - 2); }
  V_ = { plaz: plazId, datum, cyklus: o.cyklus, Lh: o.H, konec: L.konecVychazky(o.H), poc, H, body: 0, seznam: [], sebrano: [], vraceno: [], odhaleno: [], foto: 0, klid: false, bezRekordu: false, prinos: 0 };
  naPlaz();
  zapis((denni ? '📅 Denní pláž: ' : '🚶 ') + pl.nazev + ' · odliv v ' + casText(o.H) + ' (' + metry(o.vyska) + ', ' + L.typPrilivu(o.H) + ' příliv) · ' + L.POCASI[poc].ikona + ' ' + L.POCASI[poc].nazev, '');
  if (poc === 'bourka') hlas('⛈️ V noci byla bouře. Projdi přílivovou čáru, moře vyplavilo spoustu věcí!');
  else hlas('Voda opadává. Klepni, kam chceš jít, a hledej třpyt v písku.');
}
function zacniKlid() {
  S.klidnych = (S.klidnych || 0) + 1;
  const H = S.H;
  V_ = { plaz: S.plaz, datum: '', cyklus: 'klid:' + S.klidnych, Lh: H, konec: Infinity, poc: S.nast.poc, H, body: 0, seznam: [], sebrano: [], vraceno: [], odhaleno: [], foto: 0, klid: true, bezRekordu: true, prinos: 0 };
  klidVoda = L.KLID_HLADINA; naPlaz();
  zapis('🍃 Klidná procházka: ' + pl.nazev + '.', '');
  hlas('Moře nikam nespěchá. Toulej se, jak dlouho chceš – občas přinese něco nového.', 6);
}
function naPlaz() { nastavPlaz(V_.plaz, V_.datum); rozlozNalezy(); postavHrace(); ulozVychazku(); zahajRezim(); }
function rozlozNalezy() {
  V_.nalezy = L.rozmisti(pl, V_.cyklus, V_.poc); V_.tvorove = L.tvorove(pl, V_.cyklus, V_.klid ? false : L.svetlo(V_.Lh % 24).noc);
  for (let m = 0; m < (V_.prinos || 0); m++) V_.nalezy.push(L.prinos(pl, V_.cyklus, m, V_.poc));
  for (const it of V_.nalezy) { it.sebran = V_.sebrano.includes(it.i); it.vracen = V_.vraceno.includes(it.i); it.odhaleno = V_.odhaleno.includes(it.i); }
}
function ulozVychazku() {
  if (!V_) { S.vych = null; ulozStav(); return; }
  const { plaz, datum, cyklus, Lh, konec, poc, H, body, seznam, sebrano, vraceno, odhaleno, foto, klid, bezRekordu, prinos } = V_;
  S.vych = { plaz, datum, cyklus, Lh, konec, poc, H, body, seznam, sebrano, vraceno, odhaleno, foto, klid, bezRekordu, prinos, x: hrac.x, y: hrac.y };
  ulozStav();
}
function zahajRezim() {
  rezim = 'venku'; $('uvod').classList.add('skryt'); hrabani = null; cil = null; castice = []; prinosCas = 25;
  try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch { /* nic */ }
  kamX = hrac.x; kamY = hrac.y + 5;
  obnovTlacitka(); obnovHud(); prostrediZvuk();
}
/* zapnutí klidu uprostřed vycházky ji převede (už se nepočítá), vypnutí pustí odliv dál od nejnižší vody */
function nastavKlid(zap) {
  S.nast.klid = zap;
  if (V_ && rezim === 'venku') {
    if (zap && !V_.klid) { klidVoda = L.hladina(V_.H); V_.klid = true; if (!V_.bezRekordu) hlas('🍃 Klidný režim: voda už neuteče. Tahle vycházka se do rekordů nepočítá.'); V_.bezRekordu = true; }
    else if (!zap && V_.klid) {
      const o = L.dalsiOdliv(S.H); V_.Lh = o.H; V_.H = o.H; V_.konec = L.konecVychazky(o.H); V_.klid = false; V_.poc = V_.poc || 'jasno'; hlas('Čas se zase rozběhl – voda začíná stoupat.');
    }
    ulozVychazku();
  } else { ulozStav(); if (rezim === 'doma') ukazDomov(); }
  obnovTlacitka(); obnovHud(); if (kresliCas) kresliCas();
}
function ukonciVychazku(duvod) {
  if (!V_) return;
  const v = V_;
  if (!v.datum && !String(v.cyklus).startsWith('klid')) S.H = Math.max(S.H, v.H);
  S.vychazky++;
  let rek = false;
  if (!v.bezRekordu) {
    if (v.datum) { if (!S.denni || S.denni.datum !== v.datum || v.body > S.denni.body) S.denni = { datum: v.datum, body: v.body }; rek = rekDenni && rekDenni.zapis(v.body); }
    else rek = rekVych && rekVych.zapis(v.body);
  }
  V_ = null; S.vych = null; ulozStav();
  rezim = 'konec'; cil = null; hrabani = null; prepniKlacik(false);
  zapis((duvod === 'priliv' ? '🌊 Příliv zaplavil pláž' : '🏠 Odešel jsi z pláže') + ' – ' + v.seznam.length + ' nálezů' + (v.bezRekordu ? '.' : ', ' + v.body + ' b.'), v.body >= 30 && !v.bezRekordu ? 'd-vz' : '');
  $('uvodBox').innerHTML = `<h2>${duvod === 'priliv' ? '🌊 Pláž si vzalo moře' : '🏠 Zpátky doma'}</h2>
    <p>${v.seznam.length ? 'Přineseno: <b>' + v.seznam.length + '</b>' : 'Tentokrát s prázdným košíkem.'}${v.foto ? ' · <span>fotek tvorů:</span> <b>' + v.foto + '</b>' : ''}${v.bezRekordu ? '' : ' · <span>body:</span> <b>' + v.body + '</b>'}${rek ? ' · <span>🏆 nový rekord!</span>' : ''}</p>
    <div class="ulovek" id="ulovek"></div><div class="radek"><button class="tl hlavni-tl" id="uDal">Pokračovat</button><button class="tl" id="uPolice">🗄️ Police</button></div>`;
  for (const id of v.seznam.slice(0, 40)) { const c = kopie(K.druh(id, 32)); c.title = L.DRUH[id].n; $('ulovek').append(c); }
  $('uDal').onclick = ukazDomov; $('uPolice').onclick = () => { ukazDomov(); otevriKnihu('police'); };
  $('uvod').classList.remove('skryt'); obnovTlacitka(); obnovHud();
}
function ukazDomov() {
  rezim = 'doma'; nastavPlaz(S.plaz);
  const o = L.dalsiOdliv(S.H), start = Math.max(S.H, o.H - 2), sv = L.svetlo(o.H % 24), poc = L.pocasi(Math.floor(o.H / 24)), P = L.POCASI[poc], m = L.mesic(Math.floor(o.H / 24)), typ = L.typPrilivu(o.H);
  $('uvodBox').innerHTML = `<h2>${pl.def.ikona} ${esc(pl.nazev)}</h2>
    <p>${esc(pl.def.popis)}</p>
    <div class="volby"><button class="volba${S.nast.klid ? ' prvni' : ''}" id="uKlid"><b>🍃 Toulat se v klidu</b><span>Voda zůstává nízko, nic neubíhá. Do rekordů se nepočítá.</span></button>
    <button class="volba${S.nast.klid ? '' : ' prvni'}" id="uJit"><b>🚶 Vyrazit za odlivem</b><span>Máš ${trvani(L.konecVychazky(o.H) - start)}, pak pláž zaplaví příliv.</span></button></div>
    <p class="slabe">${m.ikona} <span>Nejbližší odliv:</span> <span>${datumText(Math.floor(o.H / 24))} ${casText(o.H)}</span>, <span>${typ} příliv</span> · <span>${P.ikona} ${P.nazev}</span>${sv.noc ? ' · <span>🔦 v noci</span>' : ''}</p>
    <div class="radek"><button class="tl" id="uDalsi">⏭️ Počkat na další odliv</button><button class="tl" id="uDenni">📅 Denní pláž</button></div>`;
  $('uKlid').onclick = () => { S.nast.klid = true; zacniKlid(); };
  $('uJit').onclick = () => { S.nast.klid = false; zacniVychazku(false); };
  $('uDalsi').onclick = () => { S.H = o.H + 0.5; ulozStav(); zapis('⏭️ Odliv jsi prospal. Další bude v ' + casText(L.dalsiOdliv(S.H).H) + '.', ''); ukazDomov(); };
  $('uDenni').onclick = () => { S.nast.klid = false; zacniVychazku(true); };
  $('uvod').classList.remove('skryt'); $('karticka').classList.remove('vidim'); kartaCas = 0;
  postavHrace(); kamX = W / 2; kamY = 13; obnovTlacitka(); obnovHud(); prostrediZvuk();
}

/* ---------- hledání a sbírání ---------- */
function viditelnyNalez(it, lvl) { return !it.sebran && L.hloubkaTuny(pl, it.x, it.y, lvl) <= L.BROD; }
function poziceTvora(tv, t) {
  const T = L.TVOR[tv.tvor], k = tv.tvor === 'krab' ? 0.6 : tv.tvor === 'hlavac' ? 0.45 : tv.tvor === 'sasanka' || tv.tvor === 'jezovka_ziva' || tv.tvor === 'hvezdice' ? 0 : 0.2;
  let x = tv.x + Math.sin(t * 0.3 + tv.faze) * k, y = tv.y + Math.sin(t * 0.23 + tv.faze * 2) * k * 0.6;
  if (tv.utek) { const u = Math.min(1, (t - tv.utek.t) / 0.8); x += tv.utek.dx * u; y += tv.utek.dy * u; }
  return { x, y, T };
}
function viditelnyTvor(tv, lvl, t) {
  if (tv.skryt && t < tv.skryt) return false;
  const p = poziceTvora(tv, t), hl = L.hloubkaTuny(pl, p.x, p.y, lvl);
  if (tv.misto === 'skala') return hl < 0.05;
  return hl <= (tv.misto === 'tuna' ? 0.65 : 0.4);
}
function najdiCil(x, y, dosahKlik) {
  const lvl = hladinaTed(); let nej = null, dn = Infinity;
  for (const it of V_.nalezy) {
    if (it.sebran || it.vracen || !viditelnyNalez(it, lvl)) continue;
    const lim = it.zahrabany && !it.odhaleno ? dosahKlik * 0.7 : dosahKlik, d = Math.hypot(it.x - x, it.y - y);
    if (d < lim && d < dn) { dn = d; nej = it; }
  }
  for (const tv of V_.tvorove) { if (!viditelnyTvor(tv, lvl, casSim)) continue; const p = poziceTvora(tv, casSim), d = Math.hypot(p.x - x, p.y - y); if (d < dosahKlik * 1.1 && d < dn) { dn = d; nej = tv; } }
  return nej;
}
function vDosahu() {
  const lvl = hladinaTed(); let nej = null, dn = Infinity;
  for (const it of V_.nalezy) { if (it.sebran || it.vracen || !viditelnyNalez(it, lvl)) continue; const d = Math.hypot(it.x - hrac.x, it.y - hrac.y); if (d < (it.zahrabany && !it.odhaleno ? 1.0 : 1.4) && d < dn) { dn = d; nej = it; } }
  if (!nej) for (const tv of V_.tvorove) { if (!viditelnyTvor(tv, lvl, casSim)) continue; const p = poziceTvora(tv, casSim), d = Math.hypot(p.x - hrac.x, p.y - hrac.y); if (d < 4.5 && d < dn) { dn = d; nej = tv; } }
  return nej;
}
function akce() {
  if (rezim !== 'venku' || hrabani || !$('kniha').hidden) return;
  const nej = vDosahu(); if (nej) interakce(nej);
  else { hrabani = { it: null, t: 0, x: hrac.x + Math.cos(hrac.smer) * 0.6, y: hrac.y + Math.sin(hrac.smer) * 0.6 }; Zvuk.hrab(); }
}
function interakce(e) {
  if (e.tvor) { vyfot(e); return; }
  if (e.zahrabany && !e.odhaleno) { hrabani = { it: e, t: 0, x: e.x, y: e.y }; Zvuk.hrab(); return; }
  vezmi(e);
}
function vezmi(it) {
  const d = L.DRUH[it.druh];
  if (it.zivy) {
    it.vracen = true; V_.vraceno.push(it.i); S.zive[d.id] = (S.zive[d.id] || 0) + 1;
    const txt = d.id === 'strombus' ? 'Uvnitř žije lastura královská. Opatrně ji vracíš do vody.'
      : d.id === 'kuzelovka' ? 'Živá kuželovka! Nesahej na ni – její jedová harpunka je nebezpečná i pro člověka.'
      : d.id === 'dolar' ? 'Tenhle dolar je hnědý a chlupatý – živý. Zahrabáváš ho zpátky do písku.'
      : d.id === 'jezovka' ? 'Ježovka ještě má ostny a hýbe jimi – je živá. Necháváš ji v tůňce.'
      : d.kat === 'musle' ? 'Uvnitř je živý mlž – opatrně ho vracíš do vody.' : 'Uvnitř je živý plž – opatrně ho vracíš do vody.';
    ukazKartu(d.id, null, { pozor: '🐾 Živý tvor – nesbírá se', fakt: txt });
    zapis('🐾 ' + d.n + ': živý, vrácen do moře.', ''); Zvuk.jemne(); ulozVychazku(); return;
  }
  if (it.obsazeno) {
    it.vracen = true; V_.vraceno.push(it.i); S.foto.poustevnicek = (S.foto.poustevnicek || 0) + 1;
    ukazKartu(null, 'poustevnicek', { pozor: '🦀 V ulitě bydlí poustevníček', fakt: 'Z ulity vykoukla klepeta. Necháváš mu jeho domov – poustevníčkům chybějí ulity i proto, že lidé ty prázdné sbírají.' });
    zapis('🦀 V ulitě (' + d.n + ') bydlel poustevníček.', ''); Zvuk.jemne(); ulozVychazku(); return;
  }
  it.sebran = true; V_.sebrano.push(it.i);
  const novy = !S.atlas[d.id] || !S.atlas[d.id].n, pred = pocetDruhu();
  S.atlas[d.id] = { n: ((S.atlas[d.id] && S.atlas[d.id].n) || 0) + 1, prvni: (S.atlas[d.id] && S.atlas[d.id].prvni) || aktualniH() };
  if (novy) S.police = L.srovnejPolici(S.police, sebrane());
  const b = L.hodnota(d.id) + (novy ? 5 : 0);
  V_.body += b; V_.seznam.push(d.id);
  ukazKartu(d.id, null, { novy, body: V_.bezRekordu ? 0 : b });
  Zvuk.nalez(d.vz, novy);
  zapis((novy ? '🆕 ' : '🐚 ') + d.n + ' (' + L.ZONY[it.zona].nazev + ')' + (V_.bezRekordu ? '' : ' +' + b + ' b'), novy ? 'd-nove' : d.vz >= 4 ? 'd-vz' : '');
  for (let i = 0; i < 14; i++) castice.push({ x: it.x, y: it.y, vx: (Math.random() - 0.5) * 2.4, vy: -Math.random() * 2, t: 0.8, barva: '#fff3b0' });
  const po = pocetDruhu();
  for (const p of L.PLAZE) if (pred < p.odemceni && po >= p.odemceni) { zapis('🔓 Odemkl jsi pláž ' + p.ikona + ' ' + p.nazev + '!', 'd-nove'); hlas('🔓 Nová pláž: ' + p.nazev + '. Najdeš ji nahoře pod 🏖️.', 6); }
  ulozVychazku(); obnovHud();
}
function vyfot(tv) {
  const p = poziceTvora(tv, casSim), d = Math.hypot(p.x - hrac.x, p.y - hrac.y), T = L.TVOR[tv.tvor];
  if (d > 4.5) { cil = { x: p.x, y: p.y, ent: tv }; return; }
  Zvuk.spoust(); blesk = 1; hrac.smer = Math.atan2(p.y - hrac.y, p.x - hrac.x);
  if (T.plachy && d < 1.4) { tv.skryt = casSim + (klidne() ? 10 : 25); hlas('💨 Lekl se a zmizel ve skulině. Příště foť z větší dálky.'); return; }
  const novy = !S.foto[tv.tvor];
  S.foto[tv.tvor] = (S.foto[tv.tvor] || 0) + 1; V_.foto++;
  if (novy) V_.body += 3;
  ukazKartu(null, tv.tvor, { novy, fakt: T.fakt, body: novy && !V_.bezRekordu ? 3 : 0 });
  zapis('📷 ' + T.n + (novy ? ' – první fotka!' : ''), novy ? 'd-nove' : '');
  tv.skryt = casSim + 4;   // chvíli se neukáže znovu, ať se nefotí dokola
  ulozVychazku();
}
function kopie(cv, do_) { const c = do_ || K.platno(cv.width, cv.height); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return c; }
let kartaCas = 0;
function ukazKartu(druhId, tvorId, o) {
  if (druhId) { const d = L.DRUH[druhId]; kopie(K.druh(druhId, 96), $('kIkona')); $('kNazev').textContent = d.n; $('kLat').textContent = d.lat; $('kHv').textContent = hvezdy(d.vz) + (o.body ? ' +' + o.body + ' b' : ''); $('kFakt').textContent = o.fakt || d.fakt; }
  else { const T = L.TVOR[tvorId]; kopie(K.tvor(tvorId, 96, 1), $('kIkona')); $('kNazev').textContent = T.n; $('kLat').textContent = T.lat; $('kHv').textContent = o.body ? '📷 +' + o.body + ' b' : '📷'; $('kFakt').textContent = o.fakt || T.fakt; }
  $('kNove').textContent = o.novy ? (druhId ? '🆕 Nový druh!' : '🆕 Nové pozorování!') : '';
  $('kPozor').textContent = o.pozor || (druhId && L.DRUH[druhId].chranen ? '⚖️ ' + L.DRUH[druhId].chranen : '');
  $('karticka').classList.add('vidim'); kartaCas = klidne() ? 11 : 8;
}
function zapis(txt, cls) { S.denik.unshift({ t: txt, c: cls || '' }); if (S.denik.length > 80) S.denik.length = 80; if ($('p-denik').classList.contains('on')) obnovDenik(); }
const hlas = (t, s) => RELAX.hlaska(t, s || 4.5);

/* ---------- krok hry ---------- */
let ulozCas = 0, prinosCas = 25, stopaCas = 0;
function krok(dt) {
  if (kartaCas > 0) { kartaCas -= dt; if (kartaCas <= 0) $('karticka').classList.remove('vidim'); }
  if (castice.length) { for (const c of castice) { c.t -= dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 3 * dt; } castice = castice.filter(c => c.t > 0); }
  if (V_ && V_.klid || S.nast.klid) hodPlyne = (hodPlyne + dt / 60 * (hodPlyne > 20 || hodPlyne < 5 ? 2 : 1)) % 24;   // minuta za hodinu, noc dvakrát rychleji
  if (rezim !== 'venku' || !V_) { kamX = W / 2 + Math.sin(casSim * 0.035) * 14; kamY += (14 - kamY) * Math.min(1, dt); return; }
  if (V_.klid) { klidVoda += (L.KLID_HLADINA + 0.05 * Math.sin(casSim * 0.05) - klidVoda) * Math.min(1, dt * 0.15); }
  else { V_.H += dt * rychlost / 60; if (V_.H >= V_.konec) { ukonciVychazku('priliv'); return; } }   // 1 s = 1 herní minuta
  const lvl = hladinaTed();
  // moře v klidném režimu občas něco přinese
  if (V_.klid) { prinosCas -= dt; if (prinosCas <= 0) { prinosCas = 35 + Math.random() * 30; if (V_.prinos < 400 && V_.nalezy.filter(n => !n.sebran && !n.vracen).length < 34) { const n = L.prinos(pl, V_.cyklus, V_.prinos++, V_.poc); V_.nalezy.push(n); n.novyT = casSim; Z.kapka({ hlas: 0.08 }); } } }
  if (hrabani) {
    hrabani.t += dt;
    if (Math.random() < dt * 34) castice.push({ x: hrabani.x, y: hrabani.y, vx: (Math.random() - 0.5) * 3, vy: -Math.random() * 2, t: 0.45, barva: X.T.tmava ? '#6a625e' : '#d8b878' });
    if (hrabani.t >= (hrabani.it ? 0.9 : 0.6)) {
      const it = hrabani.it; X.otisk(hrabani.x, hrabani.y, 3.4, 150); X.otisk(hrabani.x, hrabani.y, 2.2, 230); hrabani = null;
      if (it) { it.odhaleno = true; V_.odhaleno.push(it.i); vezmi(it); }
      else {   // hrabe naslepo: může trefit zahrabanou věc
        const skryte = V_.nalezy.find(n => !n.sebran && n.zahrabany && !n.odhaleno && Math.hypot(n.x - hrac.x, n.y - hrac.y) < 1.1 && viditelnyNalez(n, lvl));
        if (skryte) { skryte.odhaleno = true; V_.odhaleno.push(skryte.i); vezmi(skryte); } else hlas('Jen písek a pár zrnek korálů…', 2.5);
      }
    }
    kameraKrok(dt); return;
  }
  let vx = 0, vy = 0;
  if (klavesy.ArrowLeft || klavesy.a) vx -= 1; if (klavesy.ArrowRight || klavesy.d) vx += 1;
  if (klavesy.ArrowUp || klavesy.w) vy -= 1; if (klavesy.ArrowDown || klavesy.s) vy += 1;
  if (vx || vy) cil = null;
  else if (cil) {
    const dx = cil.x - hrac.x, dy = cil.y - hrac.y, d = Math.hypot(dx, dy), dosah = cil.ent ? (cil.ent.tvor ? 3.5 : 0.9) : 0.12;
    if (d <= dosah) { const e = cil.ent; cil = drzi && !e ? cil : null; if (e) interakce(e); }
    else { vx = dx / d; vy = dy / d; }
  }
  const hl = L.hloubkaTuny(pl, hrac.x, hrac.y, lvl), naSkale = L.typBodu(pl, hrac.x, hrac.y) === 1;
  hrac.jde = !!(vx || vy);
  if (hrac.jde) {
    const n = Math.hypot(vx, vy), v = (hl > 0.08 ? 2.2 : naSkale ? 2.8 : 4) * dt;
    vx /= n; vy /= n; hrac.smer = otoc(hrac.smer, Math.atan2(vy, vx), dt * 12); hrac.krok += dt;
    const nx = clamp(hrac.x + vx * v, 0.3, W - 0.3), ny = clamp(hrac.y + vy * v, 0.3, V - 0.2);
    if (L.muzeStat(pl, nx, ny, lvl)) { hrac.x = nx; hrac.y = ny; }
    else if (L.muzeStat(pl, nx, hrac.y, lvl)) hrac.x = nx;
    else if (L.muzeStat(pl, hrac.x, ny, lvl)) hrac.y = ny;
    else { if (casSim - posledniVarovani > 4) { hlas('🌊 Dál je moc hluboko – brodit se dá jen do 30 cm.', 3); posledniVarovani = casSim; } cil = null; }
    stopaCas -= dt; if (stopaCas <= 0) {
      stopaCas = hl > 0.08 ? 0.42 : 0.24; stopaStrana = -stopaStrana; const u = hrac.smer, voda = hl > 0.03;
      if (!voda && !naSkale) { const sxx = hrac.x - Math.sin(u) * 0.17 * stopaStrana, syy = hrac.y + Math.cos(u) * 0.17 * stopaStrana; X.otisk(sxx, syy, 0.8, 175); X.otisk(sxx + Math.cos(u) * 0.12, syy + Math.sin(u) * 0.12, 0.8, 175); }
      Zvuk.krok(voda, L.vyska(pl, hrac.x, hrac.y) < 0.6);
    }
  }
  // stoupající voda vyhání ke břehu
  if (!L.muzeStat(pl, hrac.x, hrac.y, lvl)) {
    hrac.y = Math.max(0.3, hrac.y - 3 * dt); hrac.jde = true; hrac.smer = -Math.PI / 2; hrac.krok += dt;
    if (!V_.klid && casSim - posledniVarovani > 4) { hlas('🌊 Voda ti sahá nad kotníky – ustupuješ ke břehu!', 3); Zvuk.varuj(); posledniVarovani = casSim; }
  } else if (!V_.klid && hl > 0.18 && L.stoupa(V_.H) && hl > posledniHloubka + 0.001 && casSim - posledniVarovani > 8) { hlas('⚠️ Voda stoupá – nezůstávej v mělčině dlouho.', 3); posledniVarovani = casSim; }
  posledniHloubka = hl;
  for (const tv of V_.tvorove) {   // plaší tvorové utíkají
    if (!L.TVOR[tv.tvor].plachy || tv.utek) continue;
    const p = poziceTvora(tv, casSim);
    if (hrac.jde && Math.hypot(p.x - hrac.x, p.y - hrac.y) < 1.6) { const u = Math.atan2(p.y - hrac.y, p.x - hrac.x); tv.utek = { t: casSim, dx: Math.cos(u) * 2.5, dy: Math.sin(u) * 2.5 }; }
  }
  kameraKrok(dt);
  ulozCas -= dt; if (ulozCas <= 0) { ulozCas = 5; ulozVychazku(); }
}
const otoc = (a, b, k) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * Math.min(1, k); };
function kameraKrok(dt) { if (tah) return; const vpred = hrac.jde ? 1 : 0.4; kamX += (hrac.x + Math.cos(hrac.smer) * vpred * 2 - kamX) * Math.min(1, dt * 2.2); kamY += (hrac.y + 1.4 + Math.sin(hrac.smer) * vpred * 1.5 - kamY) * Math.min(1, dt * 2.2); }

/* ---------- vykreslení ---------- */
let cv, PX = 3, lw = 0, lh = 0;
function velikost() {
  const s = $('scena'), cw = s.clientWidth, ch = s.clientHeight; if (!cw || !ch) return;
  PX = Math.max(2, Math.round(cw / 430)); while (Math.ceil(cw / PX) * Math.ceil(ch / PX) > 190000 || Math.ceil(ch / PX) > 640) PX++;
  const w = Math.ceil(cw / PX), h = Math.ceil(ch / PX); if (w === lw && h === lh && cv.width === w) return;
  lw = w; lh = h; X.velikost(cv, lw, lh); cv.style.width = lw * PX + 'px'; cv.style.height = lh * PX + 'px';
}
const sv = { t: 0, dt: 0, lvl: 0, mokro: 0, hod: 12, poc: 'jasno', mesic: 1, svetelkuje: false, hrac: null, hx: 0, hy: 0, svetla: [], racek: () => Zvuk.racek(), vzletli: () => { for (let i = 0; i < 4; i++) Z.sum({ f: 2600, f2: 1500, q: 1.4, delka: 0.05, hlas: 0.03, za: i * 0.09 }); } };
const lampy = [{ x: 0, y: 0, vel: 1, sila: 1 }];
const VELKE = { strombus: 18, prilbice: 17, lahev: 19, kokos: 17, plovak: 16, turbanek: 15, lvi_tlapa: 16, koral: 16 };
function vykresli(dt) {
  const ctx = X.ctx, venku = rezim === 'venku' && V_, H = aktualniH(), lvl = hladinaTed();
  let mokro = lvl; if (venku && !V_.klid) for (let q = 0.25; q <= 3; q += 0.25) mokro = Math.max(mokro, L.hladina(H - q)); else mokro = Math.max(lvl, 0.12);
  sv.t = casVln; sv.dt = dt; sv.lvl = lvl; sv.mokro = mokro + 0.08; sv.hod = hodTed(); sv.poc = pocTed(); const faze = L.faze(H / 24); sv.mesic = venku && !V_.klid ? 0.5 - 0.5 * Math.cos(faze * 6.283) : 0.9; sv.svetelkuje = (sv.hod > 20 || sv.hod < 5) && (sv.mesic < 0.45 || !venku || V_.klid);
  X.kamera(kamX, kamY); sv.hrac = venku ? hrac : { x: -99, y: -99 }; sv.hx = venku ? X.sx(hrac.x) : -999; sv.hy = venku ? X.sy(hrac.y) : -999;
  if (dt > 0) X.zivotKrok(dt, sv);
  X.kresliPodlahu(sv); X.podVodou(sv); const st = X.doba.stin;
  if (venku) {
    for (const it of V_.nalezy) {
      if (it.sebran) continue; const hl = L.hloubkaTuny(pl, it.x, it.y, lvl); if (hl > L.BROD + 0.15) continue;
      const sx = X.sx(it.x), sy = X.sy(it.y); if (sx < -12 || sy < -12 || sx > lw + 12 || sy > lh + 12) continue;
      if (it.zahrabany && !it.odhaleno) { ctx.fillStyle = 'rgba(70,46,20,.2)'; ctx.fillRect(Math.round(sx) - 2, Math.round(sy) + 1, 5, 1); ctx.fillStyle = 'rgba(255,250,228,.3)'; ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 3, 1); continue; }
      const s = K.druh(it.druh, VELKE[it.druh] || 14, Math.round(it.rot / 6.283 * 8)), a = (hl > 0 ? 0.72 : 1) * (it.vracen ? 0.45 : 1);
      if (hl <= 0) X.kresliSprit(X.stinSpritu(s), it.x + 0.08, it.y + 0.1, st * a); X.kresliSprit(s, it.x, it.y, a);
      if (it.novyT && casSim - it.novyT < 6) { ctx.globalAlpha = 0.7 * (1 - (casSim - it.novyT) / 6); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(sx, sy, 8 + (casSim - it.novyT) * 3, 5 + (casSim - it.novyT) * 2, 0, 0, 6.3); ctx.stroke(); ctx.globalAlpha = 1; }
    }
    for (const tv of V_.tvorove) {
      if (!viditelnyTvor(tv, lvl, casSim)) continue; const p = poziceTvora(tv, casSim), pod = L.hloubkaTuny(pl, p.x, p.y, lvl) > 0.05;
      const vel = tv.tvor === 'hvezdice' || tv.tvor === 'chobotnice' || tv.tvor === 'zajic' ? 22 : 18, s = K.tvor(tv.tvor, vel, Math.floor(casSim * (tv.tvor === 'krab' && !tv.utek ? 3 : 5) + tv.faze) & 7, tv.tvor === 'krab' ? 0 : Math.round(tv.faze / 6.283 * 16) & 15);
      if (!pod) X.kresliSprit(X.stinSpritu(s), p.x + 0.1, p.y + 0.12, st); X.kresliSprit(s, p.x, p.y, pod ? 0.84 : 1);
    }
  }
  X.stinyPalem(sv); X.naPisku(sv);
  if (venku) {
    if (hrabani) { ctx.fillStyle = 'rgba(80,56,30,.5)'; const q = hrabani.t * 4; ctx.beginPath(); ctx.ellipse(X.sx(hrabani.x), X.sy(hrabani.y), 2 + q, 1.4 + q * 0.7, 0, 0, 6.3); ctx.fill(); }
    const s = K.zvire('sberatel', 23, hrac.jde ? Math.floor(hrac.krok * 10) & 7 : 0, X.natoc(hrac.smer)), S0 = X.slunce(sv.hod), hl = L.hloubkaTuny(pl, hrac.x, hrac.y, lvl);
    if (hl > 0.03) { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; const q = (casSim * 0.9) % 1; ctx.globalAlpha = 1 - q; ctx.beginPath(); ctx.ellipse(X.sx(hrac.x), X.sy(hrac.y), 9 + q * 7, 7 + q * 5, 0, 0, 6.3); ctx.stroke(); ctx.globalAlpha = 1; }
    X.kresliSprit(X.stinSpritu(s), hrac.x + S0[0] * 0.55 + 0.05, hrac.y + S0[1] * 0.7, st * 0.9); X.kresliSprit(s, hrac.x, hrac.y);
  }
  X.nadPiskem(sv);
  if (sv.poc === 'dest') X.dest(sv);
  sv.svetla.length = 0; if (venku) { const l = lampy[0]; l.x = hrac.x + Math.cos(hrac.smer) * 1.2; l.y = hrac.y + Math.sin(hrac.smer) * 1.2; l.sila = 0.9 + 0.04 * Math.sin(casSim * 7) + 0.03 * Math.sin(casSim * 17); sv.svetla.push(l); }
  X.osvetli(sv);
  if (venku) {   // třpyt zahrabaných věcí svítí i přes tmu
    const sila = L.POCASI[sv.poc].trpyt * (V_.klid ? 1 : Math.max(0.35, 1 - X.doba.noc * 0.7));
    for (const it of V_.nalezy) {
      if (it.sebran || it.vracen || !(it.zahrabany && !it.odhaleno) || !viditelnyNalez(it, lvl)) continue;
      const x = Math.round(X.sx(it.x)), y = Math.round(X.sy(it.y)); if (x < 0 || y < 0 || x >= lw || y >= lh) continue;
      if (X.doba.noc > 0.5 && !V_.klid && Math.hypot(it.x - hrac.x, it.y - hrac.y) > 6.5) continue;
      const g = Math.pow(Math.max(0, Math.sin(casSim * 1.7 + it.faze)), 12) * sila; if (g < 0.1) continue; const r = Math.round(1 + g * 4);
      ctx.fillStyle = 'rgba(255,255,226,' + Math.min(1, g * 1.4) + ')'; ctx.fillRect(x - r, y, r * 2 + 1, 1); ctx.fillRect(x, y - r, 1, r * 2 + 1); if (g > 0.5) { ctx.fillStyle = '#fff'; ctx.fillRect(x - 1, y - 1, 3, 3); }
    }
  }
  for (const c of castice) { ctx.fillStyle = c.barva; ctx.globalAlpha = clamp(c.t / 0.5, 0, 1); ctx.fillRect(Math.round(X.sx(c.x)), Math.round(X.sy(c.y)), 2, 2); } ctx.globalAlpha = 1;
  if (cil && !cil.ent && !drzi && venku) { const q = casSim * 2 % 1; ctx.strokeStyle = 'rgba(255,255,255,' + (0.7 * (1 - q)) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(X.sx(cil.x), X.sy(cil.y), 2 + q * 5, 1.4 + q * 3.4, 0, 0, 6.3); ctx.stroke(); }
  if (blesk > 0.02) { ctx.fillStyle = 'rgba(255,255,255,' + blesk * 0.55 + ')'; ctx.fillRect(0, 0, lw, lh); blesk *= 0.82; }
}
/* popisek u nejbližší věci */
let popText = '';
function popisek() {
  const p = $('popisek'); let nej = null, dn = 1.7;
  if (rezim === 'venku' && V_ && !hrabani && !klacik) { const lvl = hladinaTed(); for (const it of V_.nalezy) { if (it.sebran || it.vracen || (it.zahrabany && !it.odhaleno) || !viditelnyNalez(it, lvl)) continue; const d = Math.hypot(it.x - hrac.x, it.y - hrac.y); if (d < dn) { dn = d; nej = it; } } }
  if (!nej) { if (!p.hidden) p.hidden = true; return; }
  const zn = S.atlas[nej.druh] && S.atlas[nej.druh].n, t = zn ? L.DRUH[nej.druh].n : 'neznámý nález'; if (t !== popText) { popText = t; p.textContent = t; } p.hidden = false;
  p.style.transform = 'translate(' + Math.round(X.sx(nej.x) * PX) + 'px,' + Math.round(X.sy(nej.y) * PX - 44) + 'px) translateX(-50%)';
}
let hudCas = 0, prumer = 6, vynech = false;
function snimek(dt) {
  casSim += dt; casVln += dt * (RELAX.pomalu ? 0.4 : 1);
  const kniha = !$('kniha').hidden; if (!kniha || klidne()) krok(dt); else if (kartaCas > 0) krok(0);
  if (kniha) { if ($('p-police').classList.contains('on')) Police.kresli(dt); }
  // na pomalém stroji se kreslí každý druhý snímek
  vynech = prumer > 15 && !vynech; if (!vynech && !(kniha && Math.floor(casSim * 60) % 4)) { const t0 = performance.now(); vykresli(prumer > 15 ? dt * 2 : dt); prumer += (performance.now() - t0 - prumer) * 0.05; }
  popisek(); hudCas -= dt; if (hudCas <= 0) { hudCas = 0.25; obnovHud(); if ((zvukCas += 0.25) >= 1) { zvukCas = 0; prostrediZvuk(); } }
}

/* ---------- lišta a štítky ---------- */
let hudHtml = '';
function obnovHud() {
  let h = '';
  if (rezim === 'venku' && V_) {
    const lvl = hladinaTed(), cas = `<span class="chip">🕐 ${casText(hodTed())}</span>`;
    if (V_.klid) h = `${cas}<span class="chip" title="Voda nikam nespěchá, do rekordů se nepočítá">🍃 klidná procházka</span><span class="chip">🐚 ${V_.seznam.length}</span>`;
    else { const zb = V_.konec - V_.H; h = `${cas}<span class="chip" title="Výška hladiny proti střední úrovni">🌊 ${metry(lvl)} ${L.stoupa(V_.H) ? '↑' : '↓'}</span><span class="chip${zb < 0.5 ? ' varuj' : ''}" title="Za jak dlouho voda dosáhne přílivové čáry">⏳ ${trvani(Math.max(0, zb))}</span><span class="chip">🐚 ${V_.seznam.length}${V_.bezRekordu ? '' : ' · ' + V_.body + ' b'}</span>`; }
  }
  h += `<span class="chip" title="Sebrané druhy">📘 ${pocetDruhu()}/${L.DRUHY.length}</span>`;
  if (h !== hudHtml) { hudHtml = h; $('hud').innerHTML = h; }
}
function obnovTlacitka() {
  const v = rezim === 'venku'; $('bJit').hidden = v; $('bJit').style.display = v ? 'none' : ''; $('bDomu').style.display = v ? '' : 'none';
  $('bKlid').setAttribute('aria-pressed', String(V_ ? V_.klid : S.nast.klid)); for (const id of ['bAkce', 'bKlacik']) $(id).hidden = !v;
}
/* pláže */
function kresliPlaze(p) {
  const n = pocetDruhu(), venku = rezim === 'venku'; p.replaceChildren();
  for (const q of L.PLAZE) {
    const zam = n < q.odemceni, b = document.createElement('button'); b.className = 'plazPol'; b.disabled = zam || venku; b.setAttribute('aria-current', String(q.id === S.plaz));
    b.innerHTML = `<span class="ik">${zam ? '🔒' : q.ikona}</span><span><b>${q.nazev}</b><small>${zam ? 'Otevře se po ' + q.odemceni + ' druzích v atlasu.' : esc(q.popis)}</small></span>`;
    b.onclick = () => { zvolPlaz(q.id); RELAX.zavriNabidku(); }; p.append(b);
  }
  const d = document.createElement('p'); d.textContent = venku ? 'Pláž změníš, až se vrátíš domů.' : S.denni && S.denni.datum === datumDnes() ? '📅 Denní pláž: dnes ' + S.denni.body + ' b.' : '📅 Denní pláž je stejná pro všechny, každý den jiná. Dnes ještě nehraná.'; p.append(d);
}
function zvolPlaz(id) { if (rezim === 'venku' || !L.PLAZ[id] || pocetDruhu() < L.PLAZ[id].odemceni) return; S.plaz = id; ulozStav(); ukazDomov(); }
/* příliv */
function kresliPriliv(p) {
  const H = aktualniH(), den = Math.floor(H / 24), m = L.mesic(den);
  let h = `<p>${m.ikona} <b>${m.nazev}</b> · ${L.typPrilivu(den * 24 + 12)} příliv ±${L.amplituda(den * 24 + 12).toFixed(2).replace('.', ',')} m</p><canvas class="graf" id="graf"></canvas>
    <p>Moře se zvedá dvakrát za 24 h 50 min, protože ho přitahuje hlavně Měsíc. Při novu a úplňku táhne Slunce v jedné přímce s ním: přicházejí <b>jarní přílivy</b> – nejvyšší příliv a nejnižší odliv. Při čtvrtích je příliv <b>hluchý</b>.</p>
    <details><summary>Tabulka přílivu</summary><table class="tab">`;
  for (const dd of [den, den + 1]) for (const e of L.tabulka(dd)) h += `<tr><td>${datumText(dd)}</td><td>${casText(e.H)}</td><td>${e.typ === 'vrchol' ? '⬆️ příliv' : '⬇️ odliv'}</td><td>${metry(e.vyska)}</td></tr>`;
  h += '</table></details><details><summary>Měsíc v dalších dnech</summary><table class="tab">';
  for (let i = 0; i < 8; i++) { const q = L.mesic(den + i); h += `<tr><td>${datumText(den + i)}</td><td>${q.ikona} ${q.nazev}</td><td>${L.typPrilivu((den + i) * 24 + 12)}</td><td>±${L.amplituda((den + i) * 24 + 12).toFixed(2).replace('.', ',')} m</td></tr>`; }
  p.innerHTML = h + '</table></details>'; requestAnimationFrame(() => kresliGraf(H));
}
function kresliGraf(H) {
  const c = $('graf'); if (!c || !c.clientWidth) return;
  const w = c.clientWidth, hh = c.clientHeight, r = window.devicePixelRatio || 1; c.width = Math.round(w * r); c.height = Math.round(hh * r);
  const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0);
  const txt = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#888', den = Math.floor(H / 24), H0 = den * 24, H1 = H0 + 48;
  const Xx = h => (h - H0) / 48 * w, Y = v => hh / 2 - v / 1.2 * (hh / 2 - 16);
  for (let h = H0; h < H1; h += 0.25) if (L.svetlo(h % 24).den < 0.5) { g.fillStyle = 'rgba(40,60,130,.2)'; g.fillRect(Xx(h), 0, w / 192 + 0.5, hh); }
  g.fillStyle = 'rgba(232,196,106,.22)'; g.fillRect(0, Y(L.KONEC), w, Y(-1.2) - Y(L.KONEC));
  g.strokeStyle = 'rgba(128,128,128,.4)'; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.moveTo(Xx(H0 + 24), 0); g.lineTo(Xx(H0 + 24), hh); g.stroke();
  g.strokeStyle = '#2f8fd0'; g.lineWidth = 2; g.beginPath(); for (let h = H0; h <= H1; h += 0.1) { const x = Xx(h), y = Y(L.hladina(h)); h === H0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
  g.font = '10px system-ui,sans-serif'; g.fillStyle = txt; g.textAlign = 'center';
  for (const dd of [den, den + 1]) for (const e of L.tabulka(dd)) g.fillText(casText(e.H), clamp(Xx(e.H), 16, w - 16), e.typ === 'vrchol' ? Y(e.vyska) - 5 : Y(e.vyska) + 12);
  g.strokeStyle = '#e05d5d'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(Xx(H), 0); g.lineTo(Xx(H), hh); g.stroke();
}
/* čas a počasí */
let kresliCas = null;
function nabidkaCasu(p) {
  kresliCas = () => {
    p.replaceChildren(); const klid = V_ ? V_.klid : S.nast.klid, nadpis = t => { const h = document.createElement('h3'); h.textContent = t; p.append(h); }, rada = () => { const d = document.createElement('div'); d.className = 'rada'; p.append(d); return d; };
    const tl = (kam, text, zap, f) => { const b = document.createElement('button'); b.className = 'tl'; b.textContent = text; b.setAttribute('aria-pressed', String(zap)); b.onclick = () => { f(); kresliCas(); }; kam.append(b); return b; };
    if (klid) {
      nadpis('Denní doba'); const a = rada(); for (const k in DOBY) tl(a, DOBY[k][0] + ' ' + DOBY[k][1], S.nast.doba === k, () => { if (k === 'plyne') hodPlyne = hodTed(); S.nast.doba = k; ulozStav(); prostrediZvuk(); });
      nadpis('Počasí'); const b = rada(); for (const [k, t] of [['jasno', '☀️ Jasno'], ['polojasno', '⛅ Mraky'], ['vitr', '🌬️ Vánek'], ['dest', '🌦️ Přeháňka']]) tl(b, t, S.nast.poc === k, () => { S.nast.poc = k; ulozStav(); prostrediZvuk(); });
      const q = document.createElement('p'); q.textContent = 'Když den plyne sám, trvá hodina jednu minutu.'; p.append(q);
    } else {
      nadpis('Rychlost času'); const a = rada(); tl(a, 'Běžná', rychlost === 1, () => { rychlost = 1; }); tl(a, '⏩ 4× rychleji', rychlost > 1, () => { rychlost = 4; });
      const q = document.createElement('p'); q.textContent = 'Za odlivem běží herní minuta každou vteřinu. Denní dobu a počasí si vybereš v klidném režimu 🍃.'; p.append(q);
    }
  };
  kresliCas();
}

/* ---------- kniha sbírky ---------- */
let zpetFokus = null;
function otevriKnihu(z) {
  if ($('kniha').hidden) { zpetFokus = document.activeElement; $('kniha').hidden = false; drzi = false; klavesy = {}; }
  prepni(z); const b = document.querySelector('.zalozky button.on'); if (b) b.focus({ preventScroll: true });
}
function zavriKnihu() { if ($('kniha').hidden) return; $('kniha').hidden = true; ulozStav(); if (zpetFokus && zpetFokus.focus) zpetFokus.focus({ preventScroll: true }); }
const OBNOV = { police: () => Police.otevri(), atlas: obnovAtlas, tunky: obnovTunky, album: () => Album.kresli(), denik: obnovDenik };
function prepni(z) {
  document.querySelectorAll('.zalozky button[data-z]').forEach(b => { b.classList.toggle('on', b.dataset.z === z); });
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('on', p.id === 'p-' + z)); if (OBNOV[z]) OBNOV[z]();
}
let filtrAtlasu = 'vse', vybranyDruh = null;
function obnovAtlas() {
  const e = $('p-atlas'), n = pocetDruhu();
  e.innerHTML = `<div>Sebráno <b>${n}</b> z ${L.DRUHY.length} druhů</div><div class="postup"><i style="width:${n / L.DRUHY.length * 100}%"></i></div>
    <div class="filtry"><button class="tl" aria-pressed="${filtrAtlasu === 'vse'}" data-f="vse">Vše</button>${Object.entries(L.KATEGORIE).map(([k, v]) => `<button class="tl" aria-pressed="${filtrAtlasu === k}" data-f="${k}">${v}</button>`).join('')}</div>
    <div class="dvoj"><div class="atlas" id="atlasMriz"></div><div class="detail" id="detail"></div></div>`;
  const m = $('atlasMriz');
  for (const d of L.DRUHY) {
    if (filtrAtlasu !== 'vse' && d.kat !== filtrAtlasu) continue; const a = S.atlas[d.id], zn = a && a.n, b = document.createElement('button'); b.className = 'druh' + (zn ? '' : ' nezn') + (vybranyDruh === d.id ? ' vyb' : ''); b.append(kopie(K.druh(d.id, 48)));
    const zony = Object.keys(d.zony).map(z => L.ZONY[z].nazev).join(', ');
    b.insertAdjacentHTML('beforeend', `<b>${zn ? esc(d.n) : '???'}</b><div class="hv">${hvezdy(d.vz)}</div><div class="poc">${zn ? '×' + a.n : S.zive[d.id] ? 'viděn živý' : esc(zony)}</div>`);
    b.onclick = () => { vybranyDruh = d.id; ukazDetail(d.id); m.querySelectorAll('.druh').forEach(x => x.classList.remove('vyb')); b.classList.add('vyb'); if (innerWidth < 760) $('detail').scrollIntoView({ block: 'nearest' }); };
    m.append(b);
  }
  e.querySelectorAll('[data-f]').forEach(b => { b.onclick = () => { filtrAtlasu = b.dataset.f; obnovAtlas(); }; });
  if (vybranyDruh) ukazDetail(vybranyDruh); else $('detail').innerHTML = '<p class="slabe">Vyber druh a dozvíš se, kde ho hledat.</p>';
}
function ukazDetail(id) {
  const d = L.DRUH[id], a = S.atlas[id], zn = (a && a.n) || S.zive[id], e = $('detail'); if (!e) return;
  const zony = Object.entries(d.zony).sort((x, y) => y[1] - x[1]).map(([z]) => L.ZONY[z].nazev).join(', '), kde = L.PLAZE.filter(p => (p.bonus[id] || 1) > 1).map(p => p.nazev).join(', ');
  const radky = [`<div>Kde: ${zony}</div>`]; if (kde) radky.push(`<div>Nejčastěji: ${kde}</div>`); if (d.bourka > 1) radky.push('<div>Víc po bouři</div>'); if (a && a.n) radky.push(`<div>Sebráno: ${a.n}×</div>`); if (S.zive[id]) radky.push(`<div>Živých vráceno: ${S.zive[id]}</div>`);
  e.className = 'detail on' + (zn ? '' : ' nezn'); e.replaceChildren(kopie(K.druh(id, 96)));
  e.insertAdjacentHTML('beforeend', zn ? `<b>${esc(d.n)}</b><i>${esc(d.lat)}</i><div class="hv">${hvezdy(d.vz)}</div><p>${esc(d.fakt)}</p>${d.chranen ? '<p>⚖️ ' + esc(d.chranen) + '</p>' : ''}<div class="slabe">${radky.join('')}</div>` : `<b>???</b><i>${L.KATEGORIE[d.kat]}</i><div class="hv">${hvezdy(d.vz)}</div><div class="slabe">${radky.join('')}</div>`);
}
function obnovTunky() {
  const e = $('p-tunky'), n = L.TVOROVE.filter(t => S.foto[t.id]).length;
  e.innerHTML = `<div>Vyfoceno <b>${n}</b> z ${L.TVOROVE.length} tvorů</div><div class="postup"><i style="width:${n / L.TVOROVE.length * 100}%"></i></div><p class="slabe">Živé tvory jen pozoruj a foť. Klepni na tvora a sběratel dojde na dosah foťáku.</p><div class="dvoj"><div class="atlas" id="tunkyMriz"></div><div class="detail" id="detailT"><p class="slabe">Vyber tvora, kterého už máš vyfoceného.</p></div></div>`;
  for (const t of L.TVOROVE) {
    const zn = S.foto[t.id], b = document.createElement('button'); b.className = 'druh' + (zn ? '' : ' nezn'); b.append(kopie(K.tvor(t.id, 48, 1)));
    const kde = t.misto.map(x => x === 'tuna' ? 'tůňky' : x === 'skala' ? 'skály' : L.ZONY[x].nazev).join(', ');
    b.insertAdjacentHTML('beforeend', `<b>${zn ? esc(t.n) : '???'}</b><div class="poc">${zn ? '📷 ×' + zn : esc(kde)}${!zn && t.noc > t.den ? ' <span>v noci</span>' : ''}</div>`);
    if (zn) b.onclick = () => { const d = $('detailT'); d.classList.add('on'); d.replaceChildren(kopie(K.tvor(t.id, 96, 1))); d.insertAdjacentHTML('beforeend', `<b>${esc(t.n)}</b><i>${esc(t.lat)}</i><p>${esc(t.fakt)}</p>`); };
    $('tunkyMriz').append(b);
  }
}
function obnovDenik() { $('p-denik').innerHTML = S.denik.map(z => `<div class="${z.c}">${esc(z.t)}</div>`).join('') || '<span class="slabe">Zatím prázdný.</span>'; }

/* ---------- police: skříňka z naplaveného dřeva, nálezy se přetahují ---------- */
const Police = (function () {
  let p = null, c = null, sl = 12, rad = 5, B = 40, VY = 46, HORA = 34, OKR = 8, pozadi = null, vyber = null, kurzor = 0, drzim = null, mx = 0, my = 0, mer = 2, dirty = true, posun = false;
  const kde = m => { const r = Math.floor(m / 12), s = m % 12; return sl === 12 ? [s, r] : [s % 6, r * 2 + (s >= 6 ? 1 : 0)]; };
  const misto = (s, r) => sl === 12 ? r * 12 + s : (r >> 1) * 12 + s + (r & 1 ? 6 : 0);
  const stred = m => { const [s, r] = kde(m); return [OKR + s * B + B / 2, HORA + r * VY + VY / 2 - 2]; };
  const naMiste = m => sebrane().find(id => S.police[id] === m) || null;
  function drevo(g, x, y, w, h, r0, g0, b0, sem) { const id = g.getImageData(x, y, w, h), d = id.data; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = 0.8 + 0.3 * K.sum((i + sem) * 0.05, j * 0.55 + sem) + 0.16 * K.sum(i * 0.3 + sem, j * 2.2) + K.BAYER[(j & 3) * 4 + (i & 3)] * 0.04 - (K.bunky(i * 0.035 + sem, j * 0.12) < 0.1 ? 0.2 : 0), q = Math.round(v * 16) / 16, o = (j * w + i) * 4; d[o] = r0 * q; d[o + 1] = g0 * q; d[o + 2] = b0 * q; d[o + 3] = 255; } g.putImageData(id, x, y); }
  function kresliPozadi() {
    const w = p.width, h = p.height; pozadi = K.platno(w, h); const g = pozadi.getContext('2d', { willReadFrequently: true });
    drevo(g, 0, 0, w, h, 104, 74, 52, 3); g.fillStyle = 'rgba(24,10,8,.34)'; g.fillRect(OKR - 2, 5, w - 2 * OKR + 4, h - 10);
    for (let x = OKR; x < w - OKR; x += 26) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, 6, 1, h - 12); g.fillStyle = 'rgba(255,220,170,.05)'; g.fillRect(x + 1, 6, 1, h - 12); }
    const zare = g.createLinearGradient(0, 0, w * 0.7, h); zare.addColorStop(0, 'rgba(255,206,130,.32)'); zare.addColorStop(0.5, 'rgba(255,190,120,.07)'); zare.addColorStop(1, 'rgba(10,10,40,.26)'); g.fillStyle = zare; g.fillRect(OKR - 2, 5, w - 2 * OKR + 4, h - 10);
    for (let r = -1; r < rad; r++) { const y = HORA + (r + 1) * VY - 7; g.fillStyle = 'rgba(0,0,0,.36)'; g.fillRect(OKR, y + 6, w - 2 * OKR, 5); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(OKR, y + 11, w - 2 * OKR, 4); drevo(g, 4, y, w - 8, 6, 178, 134, 92, r * 9 + 20); g.fillStyle = 'rgba(255,238,200,.5)'; g.fillRect(4, y, w - 8, 1); g.fillStyle = 'rgba(40,20,10,.55)'; g.fillRect(4, y + 5, w - 8, 1); }
    // nahoře sklenice s pískem z odemčených pláží, vpravo svíčka
    const zem = HORA - 7; L.odemcene(pocetDruhu()).forEach((id, i) => { const P = L.PLAZ[id].pisek, x = OKR + 6 + i * 20; g.fillStyle = 'rgba(210,236,240,.35)'; g.fillRect(x, zem - 17, 13, 17); for (let j = 0; j < 10; j++) for (let q = 0; q < 11; q++) { const v = 0.82 + 0.3 * K.h2(q + i * 9, j); g.fillStyle = 'rgb(' + (P[0] * v | 0) + ',' + (P[1] * v | 0) + ',' + (P[2] * v | 0) + ')'; if (j > 1 || (q + j) % 3) g.fillRect(x + 1 + q, zem - 11 + j, 1, 1); } g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(x + 2, zem - 15, 1, 11); g.fillStyle = '#a87848'; g.fillRect(x + 1, zem - 20, 11, 4); g.fillStyle = '#c89a64'; g.fillRect(x + 1, zem - 20, 11, 1); });
    const sx = w - OKR - 16; g.fillStyle = '#efe4cc'; g.fillRect(sx, zem - 13, 7, 13); g.fillStyle = '#cbb994'; g.fillRect(sx + 5, zem - 13, 2, 13); g.fillStyle = '#6a4a30'; g.fillRect(sx - 3, zem - 2, 13, 2);
  }
  function rozmer() {
    const obal = $('p-police'), av = obal.clientWidth - 32, vys = obal.clientHeight - 150; sl = av < 700 ? 6 : 12; rad = sl === 12 ? 5 : 10; mer = av > 1500 ? 3 : 2;
    B = clamp(Math.floor((av / mer - 2 * OKR) / sl), 26, 48); if (sl === 12) B = Math.max(30, Math.min(B, Math.floor((vys / mer - HORA - 4) / rad) - 5)); VY = B + 5;
    const w = sl * B + 2 * OKR, h = HORA + rad * VY + 4; if (p.width !== w || p.height !== h || !pozadi) { p.width = w; p.height = h; c = p.getContext('2d'); kresliPozadi(); } p.style.width = w * mer + 'px'; p.style.height = h * mer + 'px'; dirty = true;
  }
  function info(id) {
    const e = $('polInfo'); if (!e) return; const n = pocetDruhu();
    if (id) { const d = L.DRUH[id], a = S.atlas[id]; e.innerHTML = `<b>${esc(d.n)}</b> <i>${esc(d.lat)}</i> <span class="hv">${hvezdy(d.vz)}</span> <span class="slabe">×${a.n}</span><br><span class="slabe">${esc(d.fakt)}</span>`; }
    else e.innerHTML = n ? '<span class="slabe">Přetáhni nález, kam patří. Klepnutím si ho prohlédneš.</span>' : '<span class="slabe">Police je zatím prázdná. První mušle najdeš v mokrém písku.</span>';
  }
  function otevri() {
    const e = $('p-police'); if (!p) {
      e.innerHTML = '<div class="policeObal"><canvas id="polPlatno" tabindex="0" aria-label="Police s nálezy. Šipkami vybíráš, Enterem zvedneš a položíš."></canvas><div class="polInfo" id="polInfo"></div><div class="radek" id="polRadit"><span class="slabe">Srovnat podle:</span><button class="tl" data-r="druhy">druhu</button><button class="tl" data-r="barvy">barvy</button><button class="tl" data-r="vzacnost">vzácnosti</button></div></div>';
      p = $('polPlatno'); vstup(); e.querySelectorAll('[data-r]').forEach(b => { b.onclick = () => { S.police = L.usporadejPolici(sebrane(), b.dataset.r, odstin); ulozStav(); dirty = true; Z.cvak({ hlas: 0.2 }); }; });
    }
    S.police = L.srovnejPolici(S.police, sebrane()); pozadi = null; vyber = null; drzim = null; info(null); rozmer(); kresli(0);
  }
  const odstiny = {}; function odstin(id) {   // pořadí podle barvy: průměrný odstín kresby
    if (odstiny[id] !== undefined) return odstiny[id]; const q = K.druh(id, 32), d = q.getContext('2d').getImageData(0, 0, 32, 32).data; let r = 0, g = 0, b = 0, n = 1; for (let i = 0; i < d.length; i += 4) if (d[i + 3] && d[i] + d[i + 1] + d[i + 2] > 90) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } r /= n; g /= n; b /= n;
    const a = Math.max(r, g, b), i = Math.min(r, g, b), s = (a - i) / (a + 1); let h = a === i ? 0 : a === r ? ((g - b) / (a - i) + 6) % 6 : a === g ? (b - r) / (a - i) + 2 : (r - g) / (a - i) + 4; return (odstiny[id] = s < 0.14 ? 10 - a / 100 : h);
  }
  function mistoNa(x, y) { const s = Math.floor((x - OKR) / B), r = Math.floor((y - HORA) / VY); return s < 0 || r < 0 || s >= sl || r >= rad ? -1 : misto(s, r); }
  function poloz(m) { if (m >= 0 && drzim) { const jiny = naMiste(m), puv = S.police[drzim]; if (jiny && jiny !== drzim) S.police[jiny] = puv; S.police[drzim] = m; Z.cvak({ f: 500, hlas: 0.25 }); Z.ton('marimba', Z.stupen('pentaDur', 60, m % 10), { hlas: 0.18 }); ulozStav(); } drzim = null; p.classList.remove('drzi'); dirty = true; }
  function vstup() {
    const bod = e => { const r = p.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * p.width, (e.clientY - r.top) / r.height * p.height]; };
    p.addEventListener('pointerdown', e => { [mx, my] = bod(e); const m = mistoNa(mx, my), id = m >= 0 ? naMiste(m) : null; posun = false; if (id) { drzim = id; vyber = id; kurzor = m; info(id); p.classList.add('drzi'); try { p.setPointerCapture(e.pointerId); } catch { /* syntetická událost */ } e.preventDefault(); } else { vyber = null; info(null); } dirty = true; });
    p.addEventListener('pointermove', e => { [mx, my] = bod(e); if (drzim) { posun = true; dirty = true; } else if (e.pointerType === 'mouse') { const m = mistoNa(mx, my), id = m >= 0 ? naMiste(m) : null; if (id !== vyber) { vyber = id; info(id); dirty = true; } } });
    p.addEventListener('pointerup', () => { if (!drzim) return; if (posun) poloz(mistoNa(mx, my)); else { drzim = null; p.classList.remove('drzi'); dirty = true; } }); p.addEventListener('pointercancel', () => { drzim = null; p.classList.remove('drzi'); dirty = true; });
    p.addEventListener('keydown', e => {
      const [s, r] = kde(kurzor), D = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (D) { kurzor = misto((s + D[0] + sl) % sl, (r + D[1] + rad) % rad); if (drzim) { [mx, my] = stred(kurzor); posun = true; } else { vyber = naMiste(kurzor); info(vyber); } }
      else if (e.key === 'Enter' || e.key === ' ') { if (drzim) poloz(kurzor); else { const id = naMiste(kurzor); if (id) { drzim = id; [mx, my] = stred(kurzor); posun = true; } } } else return;
      e.preventDefault(); e.stopPropagation(); dirty = true;
    });
  }
  let t = 0;
  function kresli(dt) {
    t += dt; if (!p || !c || !pozadi) return; c.drawImage(pozadi, 0, 0); const vel = B - 4;
    const zem = HORA - 7, sx = p.width - OKR - 13, f = Math.floor(t * 7) % 4; c.fillStyle = 'rgba(255,190,90,.10)'; for (const r of [26, 18, 11]) { c.beginPath(); c.arc(sx, zem - 17, r + (f & 1), 0, 6.3); c.fill(); } c.fillStyle = '#ff9a30'; c.fillRect(sx - 1, zem - 18 - (f & 1), 3, 5 + (f & 1)); c.fillStyle = '#fff2b0'; c.fillRect(sx, zem - 16, 1, 3);
    if (document.activeElement === p || drzim) { const m = drzim ? mistoNa(mx, my) : kurzor; if (m >= 0) { const [x, y] = stred(m); c.fillStyle = 'rgba(255,226,150,.16)'; c.fillRect(x - B / 2 + 1, y - B / 2 - 1, B - 2, B - 1); } }
    for (const id of sebrane()) { if (id === drzim && posun) continue; const [x, y] = stred(S.police[id]), s = K.druh(id, vel), z = id === vyber ? 2 : 0; c.fillStyle = 'rgba(16,6,10,.4)'; c.beginPath(); c.ellipse(x, y + vel / 2 - 1, vel * 0.36 - z, 3, 0, 0, 6.3); c.fill(); c.drawImage(s, Math.round(x - vel / 2), Math.round(y - vel / 2 - z)); }
    if (drzim && posun) { const s = K.druh(drzim, vel); c.globalAlpha = 0.35; c.drawImage(X.stinSpritu(s), Math.round(mx - vel / 2 + 4), Math.round(my - vel / 2 + 6)); c.globalAlpha = 1; c.drawImage(s, Math.round(mx - vel / 2), Math.round(my - vel / 2 - 3)); }
  }
  return { otevri, kresli, rozmer: () => { if (p && $('p-police').classList.contains('on') && !$('kniha').hidden) { pozadi = null; rozmer(); } }, stred: id => { const [x, y] = stred(S.police[id]), r = p.getBoundingClientRect(); return [r.left + x * mer, r.top + y * mer]; }, mistoBod: m => { const [x, y] = stred(m), r = p.getBoundingClientRect(); return [r.left + x * mer, r.top + y * mer]; } };
})();

/* ---------- pohlednice ---------- */
const Album = (function () {
  const sk = RELAX.sklad('plaz'); let fotky = null; const MAX = 40;
  const nacti = async () => { if (!fotky) { const f = await sk.cti('pohledy'); fotky = Array.isArray(f) ? f : []; } return fotky; };
  const kdy = h => h < 5.4 || h > 19.7 ? 'v noci' : h < 8 ? 'ráno' : h < 16.5 ? 've dne' : h < 18.7 ? 've zlaté hodině' : 'za soumraku';
  async function vyfot() {
    if (!cv.width) return; await nacti(); let w = lw, h = Math.round(lw / 1.5); if (h > lh) { h = lh; w = Math.min(lw, Math.round(lh * 1.5)); } const p = K.platno(w, h), stredX = rezim === 'venku' ? X.sx(hrac.x) : lw / 2, stredY = rezim === 'venku' ? X.sy(hrac.y) : lh / 2;
    p.getContext('2d').drawImage(cv, clamp(Math.round(stredX - w / 2), 0, lw - w), clamp(Math.round(stredY - h / 2), 0, lh - h), w, h, 0, 0, w, h);
    fotky.unshift({ img: p.toDataURL('image/png'), plaz: pl.nazev, kdy: kdy(hodTed()), den: datumDnes() }); if (fotky.length > MAX) fotky.length = MAX; const ok = await sk.zapis('pohledy', fotky); blesk = 0.8; Zvuk.spoust(); hlas(ok ? '📸 Pohlednice je v albu 🖼️.' : 'Pohlednici se nepodařilo uložit.', 2.5);
  }
  function stahni(f) { const i = new Image(); i.onload = () => { const n = Math.max(1, Math.round(1500 / i.width)), w = i.width * n, h = i.height * n, o = 48, p = K.platno(w + 2 * o, h + o + 120), c = p.getContext('2d'); c.fillStyle = '#fdfaf0'; c.fillRect(0, 0, p.width, p.height); c.imageSmoothingEnabled = false; c.drawImage(i, o, o, w, h); c.fillStyle = '#4a3e2a'; c.font = '600 38px Georgia,serif'; c.fillText(f.plaz, o, h + o + 58); c.textAlign = 'right'; c.font = '32px Georgia,serif'; c.fillText(f.den.split('-').reverse().map(Number).join('. '), o + w, h + o + 58); RELAX.ulozObrazek(p, 'pohlednice-z-plaze'); }; i.src = f.img; }
  async function kresli() {
    const e = $('p-album'); await nacti(); e.innerHTML = fotky.length ? '<div class="album"></div>' : '<p class="slabe">Album je prázdné. Tlačítkem 📸 na pláži vyfotíš, co právě vidíš.</p>'; const a = e.firstChild;
    fotky.forEach((f, i) => { const d = document.createElement('div'); d.className = 'pohled'; d.innerHTML = `<img alt="Pohlednice" src="${esc(f.img)}"><div><span><b>${esc(f.plaz)}</b><br>${esc(f.kdy)}</span><button title="Stáhnout obrázek" aria-label="Stáhnout obrázek">⬇️</button><button title="Vyhodit" aria-label="Vyhodit">🗑️</button></div>`; const [b1, b2] = d.querySelectorAll('button'); b1.onclick = () => stahni(f); b2.onclick = async () => { if (typeof Dialog !== 'undefined' && !await Dialog.potvrd('Vyhodit tuhle pohlednici?')) return; fotky.splice(i, 1); sk.zapis('pohledy', fotky); kresli(); }; a.append(d); });
  }
  return { vyfot, kresli, pocet: async () => (await nacti()).length };
})();

/* ---------- vstup ---------- */
let rekVych = null, rekDenni = null;
function naSvet(e) { const r = cv.getBoundingClientRect(); return X.svet((e.clientX - r.left) / PX, (e.clientY - r.top) / PX); }
function prepniKlacik(zap) { klacik = zap === undefined ? !klacik : zap; $('bKlacik').setAttribute('aria-pressed', String(klacik)); $('scena').classList.toggle('klacik', klacik); tah = null; if (klacik) { cil = null; hlas('✏️ Kresli do písku. Vlny kresbu zase smyjí.', 3); } }
async function start() {
  const nac = window.NACITANI || { plan() {}, hotovo() {} }; nac.plan({ plaz: 450 }); await RELAX.krok('plaz', 'Čekám, až voda ustoupí z pláže…');
  cv = $('platno'); nactiStav();
  if (typeof Rekord !== 'undefined') {   // const v rekord.js není ve window
    rekVych = Rekord.sleduj('webapp_hra_plaz_vychazka', { popisek: 'Nejlepší vycházka', format: v => v + ' b' }).prvek($('rekordVych'));
    rekDenni = Rekord.sleduj('webapp_hra_plaz_denni', { popisek: 'Nejlepší denní pláž', format: v => v + ' b' }).prvek($('rekordDenni'));
  }
  if (ls.get(KLIC_ZVUK) === '0') { Z.prepni(false); ls.set(KLIC_ZVUK, 'prevedeno'); }   // dřív vypnutý zvuk hry zůstane vypnutý
  velikost();
  if (S.vych && S.vych.nalezy === undefined && L.plaz(S.vych.plaz, S.vych.datum)) {
    V_ = Object.assign({ klid: false, bezRekordu: false, prinos: 0 }, S.vych); if (V_.klid) V_.konec = Infinity;
    for (const k of ['seznam', 'sebrano', 'vraceno', 'odhaleno']) if (!Array.isArray(V_[k])) V_[k] = [];
    hrac = { x: S.vych.x, y: S.vych.y, smer: Math.PI / 2, krok: 0, jde: false }; nastavPlaz(V_.plaz, V_.datum); rozlozNalezy(); zahajRezim(); hlas('Pokračuješ ve vycházce.');
  } else ukazDomov();
  cv.addEventListener('pointerdown', e => {
    if (rezim !== 'venku' || hrabani) return; const p = naSvet(e); try { cv.setPointerCapture(e.pointerId); } catch { /* syntetická událost */ }
    if (klacik) { tah = p; X.ryj(p.x, p.y, p.x, p.y); return; }
    const ent = najdiCil(p.x, p.y, e.pointerType === 'touch' ? 1.4 : 0.9);
    cil = ent ? { x: ent.tvor ? poziceTvora(ent, casSim).x : ent.x, y: ent.tvor ? poziceTvora(ent, casSim).y : ent.y, ent } : { x: clamp(p.x, 0.3, W - 0.3), y: clamp(p.y, 0.3, V - 0.2) };
    if (ent && ent.tvor && Math.hypot(cil.x - hrac.x, cil.y - hrac.y) <= 4.5) { vyfot(ent); cil = null; }
    else if (ent && !ent.tvor && Math.hypot(ent.x - hrac.x, ent.y - hrac.y) <= 0.9) { interakce(ent); cil = null; }
    drzi = !ent;
  });
  cv.addEventListener('pointermove', e => {
    if (tah) { const p = naSvet(e), d = Math.hypot(p.x - tah.x, p.y - tah.y); if (d > 0.06) { X.ryj(tah.x, tah.y, p.x, p.y); skrabe.nastav(Math.min(0.09, 0.02 + d * 0.12), 1200 + d * 900); tah = p; } return; }
    if (drzi && cil && !cil.ent && rezim === 'venku') { const p = naSvet(e); cil = { x: clamp(p.x, 0.3, W - 0.3), y: clamp(p.y, 0.3, V - 0.2) }; }
  });
  const pust = () => { drzi = false; if (tah) { tah = null; skrabe.konec(); } };
  cv.addEventListener('pointerup', pust); cv.addEventListener('pointercancel', pust);
  $('bAkce').onclick = e => { e.stopPropagation(); akce(); e.currentTarget.blur(); };
  $('bFoto').onclick = e => { Album.vyfot(); e.currentTarget.blur(); };
  $('bKlacik').onclick = e => { prepniKlacik(); e.currentTarget.blur(); };
  $('karticka').onclick = () => { $('karticka').classList.remove('vidim'); kartaCas = 0; };
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target && e.target.closest && e.target.closest('input,select,textarea,.rx-nabidka')) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (!$('kniha').hidden) { if (key === 'Escape') { e.stopImmediatePropagation(); zavriKnihu(); } return; }
    const naTl = e.target.closest && e.target.closest('button');
    if (rezim === 'venku' && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key) && !(naTl && key === ' ')) e.preventDefault();
    if (((key === ' ' && !naTl) || key === 'e') && !e.repeat) akce(); else if (key === 'k' && !e.repeat && rezim === 'venku') prepniKlacik(); else if (key === 'p' && !e.repeat) Album.vyfot(); else if (key === 'Escape' && klacik) prepniKlacik(false);
    klavesy[key] = true;
  }, true);
  document.addEventListener('keyup', e => { klavesy[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });
  addEventListener('blur', () => { klavesy = {}; pust(); });
  addEventListener('pagehide', () => { if (V_) ulozVychazku(); });
  $('bJit').onclick = () => { if (rezim === 'konec') ukazDomov(); if (S.nast.klid) zacniKlid(); else zacniVychazku(false); };
  $('bDomu').onclick = () => ukonciVychazku('domu');
  $('bKlid').onclick = () => nastavKlid(!(V_ ? V_.klid : S.nast.klid));
  document.querySelectorAll('[data-z]').forEach(b => { b.onclick = () => otevriKnihu(b.dataset.z); }); $('bZavrit').onclick = zavriKnihu;
  RELAX.nabidka($('bPlaze'), $('nabPlaze'), { pred: kresliPlaze }); RELAX.nabidka($('bPriliv'), $('nabPriliv'), { pred: kresliPriliv }); RELAX.nabidka($('bNastroje'), $('nabCas'), { pred: nabidkaCasu }); RELAX.nabidka($('bPomoc'), $('nabPomoc'));
  RELAX.zvukTlacitko($('bZvuk')); RELAX.scena({ scena: $('scena'), tlacitko: $('bCela') });
  Z.hudba({ stupnice: 'pentaDur', zaklad: 57, hustota: 0.75, nastroje: ['kalimba', 'marimba', 'harfa'] });
  const zmena = () => { velikost(); Police.rozmer(); }; addEventListener('resize', zmena); if (window.ResizeObserver) new ResizeObserver(() => requestAnimationFrame(zmena)).observe($('scena'));
  if (!S.denik.length) zapis('🐚 Nový sběratel dorazil na ostrov.', '');
  RELAX.smycka(snimek);

  // testovací rozhraní pro harness (bez prohlížečových kliků)
  const T = window.PLAZ_TEST = {
    stav: () => ({ rezim, plaz: pl && pl.id, H: aktualniH(), hladina: hladinaTed(), hod: hodTed(), hrac: { x: hrac.x, y: hrac.y }, vych: V_ ? { body: V_.body, klid: V_.klid, bezRekordu: V_.bezRekordu, nalezu: V_.seznam.length, zbyva: V_.konec - V_.H, nalezy: V_.nalezy.length, tvoru: V_.tvorove.length, prinos: V_.prinos } : null, druhu: pocetDruhu(), foto: Object.keys(S.foto).length, cil: !!cil, hrabe: !!hrabani, klacik, ms: +prumer.toFixed(2), PX, lw, lh }),
    jdi: denni => { zacniVychazku(!!denni); return T.stav(); },
    klid: () => { S.nast.klid = true; zacniKlid(); return T.stav(); },
    cas: h => { if (V_) V_.H = h; else S.H = h; return T.stav(); },
    doba: (d, poc) => { if (typeof d === 'number') { S.nast.doba = 'plyne'; hodPlyne = d; } else S.nast.doba = d; if (poc) S.nast.poc = poc; },
    krok: s => { for (let i = 0; i < s * 20; i++) { casSim += 0.05; casVln += 0.05; krok(0.05); } return T.stav(); },
    odhalVse: () => { if (V_) for (const it of V_.nalezy) if (!it.odhaleno) { it.odhaleno = true; V_.odhaleno.push(it.i); } },
    seberVse: () => { if (!V_) return 0; const lvl = hladinaTed(); let n = 0; for (const it of V_.nalezy) if (!it.sebran && !it.vracen && viditelnyNalez(it, lvl)) { it.odhaleno = true; vezmi(it); n++; } return n; },
    teleport: (x, y) => { hrac.x = x; hrac.y = y; kamX = x; kamY = y + 1.4; cil = null; },
    jdiK: (x, y) => { cil = { x, y }; },
    akce: () => akce(),
    kniha: z => z ? otevriKnihu(z) : zavriKnihu(),
    karta: (id, o) => ukazKartu(id, null, o || {}), bezKarty: () => { kartaCas = 0; $('karticka').classList.remove('vidim'); },
    vse: () => { for (const d of L.DRUHY) if (!S.atlas[d.id]) S.atlas[d.id] = { n: 1 + d.id.length % 3, prvni: S.H }; S.police = L.srovnejPolici(S.police, sebrane()); ulozStav(); },
    nalezy: () => { const lvl = hladinaTed(); return V_ ? V_.nalezy.filter(it => viditelnyNalez(it, lvl) && !it.vracen).map(it => ({ i: it.i, druh: it.druh, x: it.x, y: it.y, zahrabany: it.zahrabany && !it.odhaleno, zivy: it.zivy, obsazeno: it.obsazeno })) : []; },
    obrazovka: (x, y) => { const r = cv.getBoundingClientRect(); return [r.left + X.sx(x) * PX, r.top + X.sy(y) * PX]; },
    police: () => Object.assign({}, S.police), polBod: m => Police.mistoBod(m), otisk: (x, y) => X.T.ryti[Math.round((y + X.NAD) * X.PPM) * X.T.TW + Math.round(x * X.PPM)], breh: x => X.brehY(x, hladinaTed(), 20), scena: X, album: () => Album.pocet(),
    mereni: n => { const a = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); vykresli(0.016); casVln += 0.016; a.push(performance.now() - t0); } a.sort((x, y) => x - y); return { median: +a[n >> 1].toFixed(2), p95: +a[Math.floor(n * 0.95)].toFixed(2) }; },
    // zajímavý rozehraný stav: skalní mys při odlivu za dne, pár nálezů ve sbírce
    rozehraj: () => {
      if (V_) ukonciVychazku('domu');
      for (const id of ['srdcovka', 'donax', 'venuse', 'tellina', 'olivka', 'kokos', 'koral', 'sklo_zelene']) if (!S.atlas[id]) S.atlas[id] = { n: 1 + (id.length % 3), prvni: S.H };
      S.foto.krab = S.foto.krab || 1; S.plaz = 'mys';
      let o = L.dalsiOdliv(S.H); while (L.svetlo(o.H % 24).den < 1 || L.amplituda(o.H) < 0.7) o = L.dalsiOdliv(o.H + 1);
      S.H = o.H - 2; ulozStav();
      zacniVychazku(false); V_.H = o.H - 0.3;
      const sk = pl.skaly[0]; T.teleport(sk.cx, Math.max(3, sk.cy - sk.ry - 1.2));
      const lvl = hladinaTed(), bl = V_.nalezy.filter(it => viditelnyNalez(it, lvl) && !it.zivy && !it.obsazeno).sort((a, b) => Math.hypot(a.x - hrac.x, a.y - hrac.y) - Math.hypot(b.x - hrac.x, b.y - hrac.y));
      for (const it of bl.slice(0, 3)) { it.odhaleno = true; vezmi(it); }
      return T.stav();
    },
  };
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
