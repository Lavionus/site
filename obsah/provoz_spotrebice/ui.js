/* Co stojí provoz spotřebiče – obsluha stránky (výpočty jsou v jadro.js → window.PROVOZ).
   Stav = jeden objekt (PROVOZ.normalizuj) uložený pod jedním klíčem; formuláře ho jen zobrazují.
   Rychlý výpočet se neukládá. Grafy jsou vlastní SVG kreslené na šířku svého obalu.           */
(function () {
'use strict';
const $ = id => document.getElementById(id);
const H = window.PROVOZ;
const KLIC = 'webapp_provoz_spotrebice';
const dosad = (s, p) => p ? s.replace(/\{(\w+)\}/g, (c, k) => (p[k] === undefined ? c : p[k])) : s;
function tvar(z, p) {                       // český tvar podle počtu, když stránka běží bez i18n.js
  if (typeof z === 'string') return z;
  const n = Math.abs(p && p.n);
  return n === 1 ? z.one : (n >= 2 && n <= 4 && Number.isInteger(n) && z.few) ? z.few : z.other;
}
const T = (s, p) => (window.I18N && I18N.t) ? I18N.t(s, p) : dosad(tvar(s, p), p);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOCALE = (window.I18N && I18N.locale) || 'cs-CZ';
const NBSP = '\u00a0';

/* ---------- formáty ---------- */
const cis = (n, d) => H.cislo(n, d, LOCALE);
// měna k zobrazení: výchozí „Kč“ se v jiném jazyce přeloží, vlastní zůstává
const menaZ = () => stav.mena === 'Kč' ? T('Kč') : stav.mena;
function kc(n, mist) {
  if (typeof n !== 'number' || !isFinite(n)) return '–';
  const t = cis(n, mist !== undefined ? mist : (Math.abs(n) < 100 ? 2 : 0)), m = menaZ();
  return /^[$£]$/.test(m) ? m + t : t + NBSP + m;
}
function kwh(n) {
  if (typeof n !== 'number' || !isFinite(n)) return '–';
  const a = Math.abs(n);
  return cis(n, a < 10 ? 2 : a < 100 ? 1 : 0) + NBSP + 'kWh';
}
const pct = (n, d) => (typeof n === 'number' && isFinite(n)) ? cis(n, d === undefined ? 1 : d) + (/^en/.test(LOCALE) ? '' : NBSP) + '%' : '–';     // anglicky bez mezery
const hodn = n => cis(n, n > 0 && n < 10 && Math.abs(n - Math.round(n)) > 1e-9 ? 2 : 0);          // 0,15 · 8 · 24
function trvani(roku) {                    // 4,25 → „4 roky a 3 měsíce“
  if (!isFinite(roku)) return '–';
  let r = Math.floor(roku), m = Math.round((roku - r) * 12);
  if (m === 12) { r++; m = 0; }
  const roky = T({ one: '{n} rok', few: '{n} roky', other: '{n} let' }, { n: r });
  const mesice = T({ one: '{n} měsíc', few: '{n} měsíce', other: '{n} měsíců' }, { n: m });
  // spojka má klíč s kontextem (a@spojka): vzor „{x} a {y}“ by ve slovníku chytal i cizí texty v DOM
  return !r ? mesice : !m ? roky : roky + ' ' + T('a', { ctx: 'spojka' }) + ' ' + mesice;
}
const kratkyMesic = (() => {
  let f = null;
  try { f = new Intl.DateTimeFormat(LOCALE, { month: 'short', timeZone: 'UTC' }); } catch (e) {}
  return m => f ? f.format(new Date(Date.UTC(2023, m, 15))).replace('.', '') : String(m + 1);
})();
const dlouhyMesic = (() => {
  let f = null;
  try { f = new Intl.DateTimeFormat(LOCALE, { month: 'long', timeZone: 'UTC' }); } catch (e) {}
  return m => f ? f.format(new Date(Date.UTC(2023, m, 15))) : String(m + 1);
})();
const bezDiakritiky = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function hlaska(text, druh) { return '<div class="hlaska ' + (druh || 'varovani') + '">' + esc(text) + '</div>'; }
function cti(id) { const v = parseFloat(String($(id).value).replace(',', '.')); return isFinite(v) ? v : 0; }
function pis(id, n) { $(id).value = (typeof n === 'number' && isFinite(n)) ? String(Math.round(n * 1e4) / 1e4) : ''; }

/* ---------- stav ---------- */
let stav = H.vychozi();
let P = H.prehled(stav);
let ulozeniSelhalo = false;
const UI = { stazeno: null };
// rychlý výpočet (neukládá se)
const RY = { prikon: 2000, jednotkaP: 'W', doba: 3, jednotkaD: 'min', denne: 3, priklad: 'konvice' };

// názvy z katalogu a místnosti se ukládají česky a překládají až při zobrazení; vlastní text zůstává
const KAT_NAZVY = new Set(H.KATALOG.map(k => k.nazev));
const jmeno = s => KAT_NAZVY.has(s.nazev) ? T(s.nazev) : (s.nazev || T('Bez názvu'));
const mistnost = s => H.MISTNOSTI.includes(s.mistnost) ? T(s.mistnost) : s.mistnost;
const nazevKat = id => T(H.kategorie(id).nazev);
function doCeska(text, seznam) {            // „Kettle“ → „Rychlovarná konvice“, když to je přeložený název ze seznamu
  const t = String(text).trim(), n = t.toLowerCase();
  for (const x of seznam) if (x.toLowerCase() === n || T(x).toLowerCase() === n) return x;
  return t;
}

function uloz() {
  try { localStorage.setItem(KLIC, JSON.stringify(stav)); ulozeniSelhalo = false; }
  catch (e) { ulozeniSelhalo = true; }
  const el = $('stavKratky');
  el.classList.toggle('zle', ulozeniSelhalo);
  el.textContent = ulozeniSelhalo ? T('Neuloženo – prohlížeč ukládání nedovolil') : '';
  el.title = ulozeniSelhalo ? T('Data zůstanou jen do zavření stránky. Uložte si zálohu do souboru (nabídka Soubor).') : '';
}
function nacti() {
  try { const u = JSON.parse(localStorage.getItem(KLIC)); if (u && typeof u === 'object') stav = H.normalizuj(u); } catch (e) {}
}

/* ---------- pole pro způsob zadání spotřeby (okno spotřebiče 'sp', starý 'st', nový 'no') ---------- */
const POPIS_ZPUSOBU = {
  prikon: 'Příkon a doba provozu', cyklus: 'Spotřeba na cyklus (pračka, myčka, nabíjení)', rocni: 'Roční spotřeba ze štítku (lednice, mrazák)',
  mereni: 'Změřeno wattmetrem', termostat: 'Příkon s termostatem – činitel využití',
};
const POZN_ZPUSOBU = {
  prikon: 'Příkon ve wattech najdete na štítku spotřebiče nebo v návodu.',
  cyklus: 'Spotřebu jednoho cyklu najdete v návodu nebo na energetickém štítku (kWh na 100 cyklů děleno stem).',
  rocni: 'Údaj kWh/annum z energetického štítku – platí pro celoroční provoz.',
  mereni: 'Zapojte spotřebič přes zásuvkový wattmetr a opište, kolik kWh naměřil a za jak dlouho.',
  termostat: 'Zadejte, jak dlouho je spotřebič zapnutý (lednice a bojler 24 hodin denně), a činitel využití – jakou část té doby bere plný příkon. Orientačně: lednice 25–40 %, bojler 10–20 %, přímotop 30–60 %, trouba a varná deska 40–60 %.',
};
function poleHtml(p) {
  const L = (id, popis, vnitrek) => '<div class="pole" id="' + p + 'Pole' + id + '"><label for="' + p + id + '">' + esc(T(popis)) + '</label>' + vnitrek + '</div>';
  const N = (id, extra) => '<input type="number" id="' + p + id + '" min="0" step="any" inputmode="decimal"' + (extra ? ' ' + extra : '') + '>';
  const vyber = (id, volby) => '<select id="' + p + id + '">' + volby.map(v => '<option value="' + v[0] + '">' + esc(T(v[1])) + '</option>').join('') + '</select>';
  return L('Zpusob', 'Jak spotřebu zadáte', vyber('Zpusob', H.ZPUSOBY.map(z => [z, POPIS_ZPUSOBU[z]]))) +
    '<p class="note" id="' + p + 'ZpusobPozn" style="margin:0 0 12px"></p>' +
    '<div class="grid3" data-sk="prikon termostat">' + L('Prikon', 'Příkon (W)', N('Prikon')) +
      L('DobaRezim', 'Dobu zadám', vyber('DobaRezim', [['den', 'v hodinách denně a dnech v týdnu'], ['tyden', 'v hodinách týdně']])) +
      L('Vyuziti', 'Činitel využití (%)', N('Vyuziti', 'max="100"')) + '</div>' +
    '<div class="grid" data-sk="prikon termostat" data-doba="den">' + L('HodDen', 'Zapnuto hodin denně', N('HodDen', 'max="24"')) + L('DniTyden', 'Dní v týdnu', N('DniTyden', 'max="7"')) + '</div>' +
    '<div class="grid" data-sk="prikon termostat" data-doba="tyden">' + L('HodTyden', 'Zapnuto hodin týdně', N('HodTyden', 'max="168"')) + '</div>' +
    '<div class="grid3" data-sk="cyklus">' + L('KwhCyklus', 'Spotřeba jednoho cyklu (kWh)', N('KwhCyklus')) + L('CykluTyden', 'Cyklů týdně', N('CykluTyden')) +
      L('HodCyklus', 'Délka cyklu (hodin)', N('HodCyklus', 'max="48"')) + '</div>' +
    '<div class="grid" data-sk="rocni">' + L('KwhRok', 'Roční spotřeba ze štítku (kWh)', N('KwhRok')) + '</div>' +
    '<div class="grid3" data-sk="mereni">' + L('MerKwh', 'Naměřeno (kWh)', N('MerKwh')) + L('MerDoba', 'Za jak dlouho', N('MerDoba')) +
      L('MerJednotka', 'Jednotka doby', vyber('MerJednotka', [['h', 'hodin'], ['d', 'dní']])) + '</div>';
}
const CISLA_POLE = ['Prikon', 'Vyuziti', 'HodDen', 'DniTyden', 'HodTyden', 'KwhCyklus', 'CykluTyden', 'HodCyklus', 'KwhRok', 'MerKwh', 'MerDoba'];
const klicPole = n => n.charAt(0).toLowerCase() + n.slice(1);
function ctiPole(p) {
  const o = { zpusob: $(p + 'Zpusob').value, dobaRezim: $(p + 'DobaRezim').value, merJednotka: $(p + 'MerJednotka').value };
  CISLA_POLE.forEach(n => { o[klicPole(n)] = cti(p + n); });
  return o;
}
function pisPole(p, s) {
  $(p + 'Zpusob').value = s.zpusob; $(p + 'DobaRezim').value = s.dobaRezim; $(p + 'MerJednotka').value = s.merJednotka;
  CISLA_POLE.forEach(n => pis(p + n, s[klicPole(n)]));
  ukazPole(p);
}
function ukazPole(p) {
  const zp = $(p + 'Zpusob').value, doba = $(p + 'DobaRezim').value;
  $(p + 'Pole').querySelectorAll('[data-sk]').forEach(el => {
    el.hidden = !el.dataset.sk.split(' ').includes(zp) || (el.dataset.doba && el.dataset.doba !== doba);
  });
  $(p + 'PoleVyuziti').hidden = zp !== 'termostat';
  $(p + 'PoleHodCyklus').hidden = p !== 'sp';              // délka cyklu slouží jen pohotovostnímu režimu
  $(p + 'ZpusobPozn').textContent = T(POZN_ZPUSOBU[zp]);
}
// krátký popis zadání do seznamu: „2 000 W × 0,15 h denně“
function popisZadani(s, v) {
  const c = [];
  const doba = () => s.dobaRezim === 'tyden' ? T('{h} h týdně', { h: hodn(s.hodTyden) })
    : s.dniTyden < 7 ? T('{h} h denně, {d} dní v týdnu', { h: hodn(s.hodDen), d: hodn(s.dniTyden) }) : T('{h} h denně', { h: hodn(s.hodDen) });
  if (s.zpusob === 'prikon') c.push(cis(s.prikon, s.prikon < 10 && s.prikon % 1 ? 1 : 0) + NBSP + 'W × ' + doba());
  else if (s.zpusob === 'termostat') c.push(cis(s.prikon, 0) + NBSP + 'W × ' + doba() + ', ' + T('využití {p}', { p: pct(s.vyuziti, s.vyuziti % 1 ? 1 : 0) }));
  else if (s.zpusob === 'cyklus') c.push(T('{k} kWh × {n} cyklů týdně', { k: cis(s.kwhCyklus, 2), n: hodn(s.cykluTyden) }));
  else if (s.zpusob === 'rocni') c.push(T('štítek {k} kWh za rok', { k: cis(s.kwhRok, 0) }));
  else c.push(T('změřeno {k} kWh za {d}', { k: cis(s.merKwh, 2), d: hodn(s.merDoba) + NBSP + (s.merJednotka === 'd' ? T('dní') : T('h')) }));
  if (v.kwhStandby > 0) c.push(T('pohotovostní režim {w} W', { w: cis(s.standbyW, s.standbyW % 1 ? 1 : 0) }));
  if (!v.celorocne) c.push(T({ one: 'sezóna {n} měsíc', few: 'sezóna {n} měsíce', other: 'sezóna {n} měsíců' }, { n: s.mesice.filter(Boolean).length }));
  if (stav.dvaTarify && s.podilNT > 0) c.push(T('{p} v NT', { p: pct(s.podilNT, 0) }));
  return c.join(' · ');
}

/* ---------- přepočet a vykreslení ---------- */
function prepocti(bezUlozeni) {
  P = H.prehled(stav);
  if (!bezUlozeni) uloz();
  kresliCenu(); kresliRychly(); kresliSeznam(); kresliSouhrn(); kresliSkupiny(); kresliMesice(); kresliSkutecnost(); kresliTipy(); kresliPorovnani(); kresliStitek();
  kresliGrafy();
}
function kresliCenu() {
  $('poleNT').hidden = !stav.dvaTarify; $('pozTarify').hidden = !stav.dvaTarify;
  $('popisCenaVT').textContent = stav.dvaTarify ? T('Cena za 1 kWh ve vysokém tarifu (VT)') : T('Cena za 1 kWh');
  $('polePoNT').hidden = !stav.dvaTarify;
  document.querySelectorAll('.lmena').forEach(e => { e.textContent = menaZ(); });
}
function cenaDoFormulare() {
  pis('cenaVT', stav.cenaVT); pis('cenaNT', stav.cenaNT); pis('ntHodin', stav.ntHodin);
  $('mena').value = menaZ(); $('dvaTarify').checked = stav.dvaTarify;
  $('skutecnost').value = stav.skutecnost ? String(stav.skutecnost) : '';
  $('razeni').value = stav.razeni;
  const po = stav.porovnani;
  pis('cenaNoveho', po.cenaNoveho); pis('hodnotaStareho', po.hodnotaStareho); pis('rust', po.rust); pis('zivotnost', po.zivotnost); pis('poPodilNT', po.podilNT);
  pisPole('st', po.stary); pisPole('no', po.novy);
}

/* ---------- rychlý výpočet ---------- */
function dlazdice(nad, cislo, pod, hlavni) {
  return '<div class="dl' + (hlavni ? ' hlavni-dl' : '') + '"><div class="nad">' + esc(nad) + '</div><div class="cislo" data-i18n="ne">' + esc(cislo) + '</div><div class="pod" data-i18n="ne">' + esc(pod || '') + '</div></div>';
}
function kresliRychly() {
  const r = H.rychly(Object.assign({ cena: stav.cenaVT }, RY));
  $('rVysledek').innerHTML =
    dlazdice(T('Jedno použití'), kc(r.pouziti), kwh(r.kwh), true) +
    dlazdice(T('Hodina provozu'), kc(r.hodina), kwh(r.kw)) +
    dlazdice(T('Za den'), kc(r.den), kwh(r.kwhDen)) +
    dlazdice(T('Za měsíc'), kc(r.mesic), kwh(r.kwhMesic)) +
    dlazdice(T('Za rok'), kc(r.rok), kwh(r.kwhRok));
  const pr = H.PRIKLADY.find(x => x.id === RY.priklad);
  $('rPozn').hidden = !(pr && pr.pozn);
  $('rPozn').textContent = pr && pr.pozn ? T(pr.pozn) : '';
  $('rVzorec').textContent = T('{kw} kW × {h} h = {kwh} na jedno použití; při ceně {c} za kWh.',
    { kw: cis(r.kw, r.kw < 0.1 ? 3 : 2), h: cis(r.hod, r.hod < 1 ? 3 : 2), kwh: kwh(r.kwh), c: kc(stav.cenaVT, 2) }) +
    (stav.dvaTarify ? ' ' + T('Počítá se cenou vysokého tarifu.') : '') +
    (r.denne < RY.denne ? ' ' + T('Víc než 24 hodin denně spotřebič běžet nemůže – počet použití je zkrácen.') : '');
  document.querySelectorAll('#rPriklady button').forEach(b => b.setAttribute('aria-pressed', b.dataset.priklad === RY.priklad));
}
function rychlyDoFormulare() {
  pis('rPrikon', RY.prikon); pis('rDoba', RY.doba); pis('rDenne', RY.denne);
  $('rJednotkaP').value = RY.jednotkaP; $('rJednotkaD').value = RY.jednotkaD;
}

/* ---------- seznam spotřebičů ---------- */
function kresliSeznam() {
  const n = stav.spotrebice.length;
  $('prazdno').hidden = n > 0; $('seznamObal').hidden = n === 0; $('vysledkyDomacnosti').hidden = n === 0; $('pozSeznam').hidden = n === 0;
  $('pocetSpotrebicu').hidden = n === 0; $('pocetSpotrebicu').textContent = n;
  // buňka: náklady a pod nimi drobně kWh
  const td = (popis, cena, k) => '<td data-popis="' + esc(popis) + '" data-i18n="ne">' + esc(kc(cena)) + '<small>' + esc(kwh(k)) + '</small></td>';
  $('tabSpotrebice').tBodies[0].innerHTML = H.serad(P.radky, stav.razeni, jmeno).map(r => {
    const s = r.s, v = r.v, m = mistnost(s);
    return '<tr data-id="' + esc(s.id) + '"' + (s.zapnuto ? '' : ' class="vyp"') + '>' +
      '<td class="c-zap"><input type="checkbox" data-akce="zap"' + (s.zapnuto ? ' checked' : '') + ' aria-label="' + esc(T('Počítat do součtů')) + '" title="' + esc(T('Počítat do součtů')) + '"></td>' +
      '<td class="c-nazev"><span class="jm" data-i18n="ne">' + esc(jmeno(s)) + '</span>' + (s.kusu > 1 ? '<span class="ks" data-i18n="ne">' + s.kusu + '×</span>' : '') +
        '<div class="pod" data-i18n="ne">' + esc((m ? m + ' · ' : '') + popisZadani(s, v) + (s.pozn ? ' · ' + s.pozn : '')) + '</div></td>' +
      td(T('Za den'), v.cena / H.ROK, v.kwh / H.ROK) + td(T('Za měsíc'), v.cena / 12, v.kwh / 12) + td(T('Za rok'), v.cena, v.kwh) +
      '<td class="c-podil"><div class="podil"><span class="pruh"><i style="width:' + (s.zapnuto ? Math.max(0, Math.min(100, r.podil * 100)).toFixed(1) : 0) + '%"></i></span><span class="pct" data-i18n="ne">' +
        (s.zapnuto ? esc(pct(r.podil * 100)) : '–') + '</span></div></td>' +
      '<td class="akce"><button data-akce="uprav" title="' + esc(T('Upravit')) + '" aria-label="' + esc(T('Upravit')) + '">✎</button>' +
        '<button data-akce="kopie" title="' + esc(T('Zkopírovat')) + '" aria-label="' + esc(T('Zkopírovat')) + '">⧉</button>' +
        '<button class="smaz" data-akce="smaz" title="' + esc(T('Smazat')) + '" aria-label="' + esc(T('Smazat')) + '">✕</button></td></tr>';
  }).join('');
  $('tabSpotrebice').tFoot.innerHTML = n ? '<tr><td class="c-zap prazdna"></td><td class="c-nazev"><span class="jm">' + esc(T('Celkem')) + '</span>' +
    (P.pocet < n ? '<div class="pod">' + esc(T('počítá se {a} z {b} spotřebičů', { a: P.pocet, b: n })) + '</div>' : '') + '</td>' +
    td(T('Za den'), P.den.cena, P.den.kwh) + td(T('Za měsíc'), P.mesic.cena, P.mesic.kwh) + td(T('Za rok'), P.cena, P.kwh) +
    '<td class="c-podil prazdna"></td><td class="akce prazdna"></td></tr>' : '';
  // nabídky „převzít ze seznamu“ v porovnání
  const volby = '<option value="">' + esc(T('– vyberte spotřebič –')) + '</option>' +
    H.serad(P.radky, 'nazev', jmeno).map(r => '<option value="' + esc(r.s.id) + '" data-i18n="ne">' + esc(jmeno(r.s) + ' – ' + kwh(r.v.kwh)) + '</option>').join('');
  ['stPrevzit', 'noPrevzit'].forEach(id => { $(id).innerHTML = volby; $(id).disabled = n === 0; });
}
function kresliSouhrn() {
  const st = P.cena > 0 ? P.cenaStandby / P.cena * 100 : 0;
  $('souhrn').innerHTML =
    dlazdice(T('Náklady za rok'), kc(P.cena), kwh(P.kwh), true) +
    dlazdice(T('Za měsíc'), kc(P.mesic.cena), kwh(P.mesic.kwh)) +
    dlazdice(T('Za den'), kc(P.den.cena), kwh(P.den.kwh)) +
    dlazdice(T('Kolik stojí pohotovostní režim'), kc(P.cenaStandby), kwh(P.kwhStandby) + ' · ' + T('{p} nákladů', { p: pct(st) })) +
    dlazdice(T('Průměrná cena'), P.kwh > 0 ? kc(P.cena / P.kwh, 2) : '–', T('za 1 kWh'));
}
function kresliSkupiny() {
  const podle = stav.skupiny, sk = H.skupiny(P, podle);
  document.querySelectorAll('[data-skupiny]').forEach(b => b.setAttribute('aria-pressed', b.dataset.skupiny === podle));
  $('thSkupina').textContent = podle === 'kat' ? T('Kategorie') : T('Místnost');
  $('tabSkupiny').tBodies[0].innerHTML = sk.map(g => {
    const nazev = podle === 'kat' ? nazevKat(g.klic) : (g.klic ? mistnost({ mistnost: g.klic }) : T('Bez místnosti'));
    return '<tr><td class="vlevo" data-i18n="ne">' + esc(nazev) + '</td><td>' + g.pocet + '</td><td data-i18n="ne">' + esc(cis(g.kwh, 0)) + '</td><td data-i18n="ne">' + esc(kc(g.cena / 12)) +
      '</td><td data-i18n="ne">' + esc(kc(g.cena)) + '</td><td><div class="podil"><span class="pruh"><i style="width:' + Math.max(0, Math.min(100, g.podil * 100)).toFixed(1) + '%"></i></span><span class="pct" data-i18n="ne">' +
      esc(pct(g.podil * 100)) + '</span></div></td></tr>';
  }).join('');
}
function kresliMesice() {
  $('tabMesice').tBodies[0].innerHTML = P.mesice.map((k, m) => '<tr><td class="vlevo" data-i18n="ne">' + esc(dlouhyMesic(m)) + '</td><td>' + H.DNY[m] + '</td><td data-i18n="ne">' + esc(cis(k, k < 100 ? 1 : 0)) +
    '</td><td data-i18n="ne">' + esc(kc(P.mesiceCena[m])) + '</td><td data-i18n="ne">' + esc(kc(P.mesiceCenaStandby[m])) + '</td></tr>').join('');
}
function kresliSkutecnost() {
  const el = $('skutecnostVysledek'), sk = P.skutecnost;
  if (!sk) { el.innerHTML = '<p class="note" style="margin:0">' + esc(T('Opište z ročního vyúčtování, kolik kWh jste opravdu spotřebovali – uvidíte, jak velkou část seznam vysvětluje a kolik ještě chybí.')) + '</p>'; return; }
  const p = sk.vysvetleno * 100;
  let h = '<div class="postup" role="img" aria-label="' + esc(T('Seznam vysvětluje {p} roční spotřeby', { p: pct(p, 0) })) + '"><div style="width:' + Math.max(0, Math.min(100, p)).toFixed(1) + '%"></div></div>' +
    '<div class="postup-popis" data-i18n="ne"><span>' + esc(T('seznam: {a}', { a: kwh(P.kwh) })) + '</span><span>' + esc(T('vyúčtování: {b}', { b: kwh(sk.zadano) })) + '</span></div>';
  if (sk.chybi > sk.zadano * 0.005)
    h += '<div class="vysl' + (p < 70 ? ' pozor' : '') + '"><p class="veta" data-i18n="ne">' + esc(T('Seznam vysvětluje {p} skutečné spotřeby. Chybí {k}, tedy asi {c} ročně.', { p: pct(p, 0), k: kwh(sk.chybi), c: kc(sk.chybiCena) })) + '</p>' +
      '<p>' + esc(p < 70 ? T('Chybí toho hodně. Obvykle se zapomíná na ohřev vody, topení a přitápění, oběhová čerpadla, sušičku, osvětlení, na spotřebiče ve sklepě, garáži a na zahradě a na drobnosti zapojené celý den.')
        : T('Zbytek bývají drobnosti: nabíječky, osvětlení, krátce používané spotřebiče a odhady doby provozu. Shodu do 10–15 % lze brát jako dobrou.')) + '</p></div>';
  else if (sk.chybi < -sk.zadano * 0.005)
    h += '<div class="vysl pozor"><p class="veta" data-i18n="ne">' + esc(T('Seznam dává o {k} víc, než kolik jste podle vyúčtování spotřebovali ({p}).', { k: kwh(-sk.chybi), p: pct(p, 0) })) + '</p>' +
      '<p>' + esc(T('Některý spotřebič běží kratší dobu nebo bere méně, než je zadáno. Začněte u těch největších – u spotřebičů s termostatem zkuste nižší činitel využití, nebo je změřte wattmetrem.')) + '</p></div>';
  else h += '<div class="vysl"><p class="veta">' + esc(T('Seznam odpovídá vyúčtování – spotřebu máte vysvětlenou celou.')) + '</p></div>';
  el.innerHTML = h;
}

/* ---------- tipy ---------- */
function kresliTipy() {
  const tipy = H.tipy(stav, P);
  const tip = (ikona, veta, mensi, akce) => '<div class="tip"><span class="ik" aria-hidden="true">' + ikona + '</span><div class="telo"><p data-i18n="ne">' + esc(veta) + '</p>' +
    (mensi ? '<p class="mensi" data-i18n="ne">' + esc(mensi) + '</p>' : '') + (akce ? '<div class="akce-tipu">' + akce + '</div>' : '') + '</div></div>';
  $('tipy').innerHTML = tipy.map(t => {
    const n = t.s ? jmeno(t.s) : '';
    if (t.typ === 'standby') {
      const kde = t.nejvic.map(x => jmeno(x.s) + ' (' + kc(x.cena) + ')').join(', ');
      return tip('🔌', T('Pohotovostní režim stojí {c} ročně ({k}), tedy {p} všech nákladů.', { c: kc(t.cena), k: kwh(t.kwh), p: pct(t.podil * 100) }) +
          (t.navratMesicu > 0 ? ' ' + T('Vypínací lišta za {l} se vrátí za {d}, pokud jí vypnete všechno.', { l: kc(t.cenaListy, 0), d: trvani(t.navratMesicu / 12) }) : ''),
        T('Nejvíc: {kde}.', { kde }),
        '<label class="vrade" for="tipLista">' + esc(T('Cena vypínací lišty')) + ' <input type="number" id="tipLista" min="0" step="any" inputmode="decimal" value="' + esc(String(stav.cenaListy)) + '"> <span data-i18n="ne">' + esc(menaZ()) + '</span></label>');
    }
    if (t.typ === 'nt') return tip('🌙', T('{n}: přesun celého provozu do nízkého tarifu ušetří {c} ročně.', { n, c: kc(t.uspora) }),
      T('Teď je v nízkém tarifu zadáno {p} provozu.', { p: pct(t.podilNT, 0) }),
      '<button data-tip-akce="nt" data-id="' + esc(t.id) + '">' + esc(T('Nastavit 100 % v nízkém tarifu')) + '</button>');
    if (t.typ === 'zrout') return tip('🔥', T('{n} dělá {p} všech nákladů – {c} ročně.', { n, p: pct(t.podil * 100, 0), c: kc(t.cena) }),
      t.uspora10 > 0 ? T('Každých 10 % kratšího provozu ušetří {c} ročně. U největšího žrouta se vyplatí mít přesná čísla – změřte ho wattmetrem.', { c: kc(t.uspora10) }) : '',
      '<button data-tip-akce="uprav" data-id="' + esc(t.id) + '">' + esc(T('Upravit zadání')) + '</button>');
    if (t.typ === 'lednice') return tip('🧊', T('{n} bere {a} ročně, dnešní úsporná kolem {b}. Rozdíl dělá {c} za rok.', { n, a: kwh(t.kwh), b: kwh(t.novaKwh), c: kc(t.uspora) }),
      T('Jestli se výměna vyplatí, spočítá záložka Starý vs. nový.'),
      '<button data-tip-akce="porovnat" data-id="' + esc(t.id) + '">' + esc(T('Spočítat návratnost nové')) + '</button>');
    if (t.typ === 'led') return tip('💡', T('{n}: LED zdroj se stejným světlem bere asi {w} W místo {p} W. Výměna ušetří {c} ročně.',
      { n, w: cis(t.prikonLed, 0), p: cis(t.s.prikon, 0), c: kc(t.uspora) }), '', '');
    return '';
  }).join('') || '<p class="note" style="margin:0">' + esc(stav.dvaTarify || P.kwhStandby > 0
    ? T('Z vašich čísel teď nic výrazného nevychází – žádný spotřebič nevyčnívá a pohotovostní režim je zanedbatelný.')
    : T('Z vašich čísel teď nic výrazného nevychází. Tipy se objeví, až zadáte příkon v pohotovostním režimu, dva tarify nebo starší spotřebiče.')) + '</p>';
}

/* ---------- starý vs. nový ---------- */
let NAV = null;
function kresliPorovnani() {
  const po = stav.porovnani, a = H.spocitej(po.stary, stav), b = H.spocitej(po.novy, stav);
  $('stVyjde').textContent = T('{k} za rok', { k: kwh(a.kwh) }); $('noVyjde').textContent = T('{k} za rok', { k: kwh(b.kwh) });
  const cena = H.cenaKwh(stav, po.podilNT);
  const N = NAV = H.navratnost({ kwhStary: a.kwh, kwhNovy: b.kwh, cena, cenaNoveho: po.cenaNoveho, hodnotaStareho: po.hodnotaStareho, rust: po.rust, zivotnost: po.zivotnost });
  const leta = T({ one: '{n} rok', few: '{n} roky', other: '{n} let' }, { n: N.zivotnost });
  let veta, dalsi = '', trida = '';
  if (N.stav === 'vrati') {
    veta = T('Nový spotřebič se zaplatí za {t} – ještě během životnosti ({z}).', { t: trvani(N.zlom), z: leta });
    dalsi = T('Za celou životnost ušetří {c} oproti tomu, kdybyste nechali starý.', { c: kc(N.rozdil) });
  } else if (N.stav === 'pozde') {
    veta = T('Nový spotřebič by se zaplatil až za {t} – po předpokládané životnosti ({z}).', { t: trvani(N.zlom), z: leta }); trida = 'pozor';
    dalsi = T('Jen kvůli úspoře elektřiny se výměna nevyplatí: za dobu životnosti vyjde o {c} dráž než nechat starý.', { c: kc(-N.rozdil) });
  } else if (N.stav === 'nikdy') {
    veta = T('Tahle výměna se nezaplatí nikdy.'); trida = 'zle';
    dalsi = T('Při klesající ceně elektřiny úspora slábne rychleji, než stačí splácet pořizovací cenu.');
  } else if (N.stav === 'stejne') {
    veta = T('Tahle výměna se nezaplatí nikdy – nový spotřebič bere stejně jako starý.'); trida = 'zle';
    dalsi = T('Úspora na elektřině je nulová, pořizovací cena {c} se nemá z čeho vrátit.', { c: kc(N.investice) });
  } else if (N.stav === 'horsi') {
    veta = T('Tahle výměna se nezaplatí nikdy – nový spotřebič bere víc než starý.'); trida = 'zle';
    dalsi = T('Provoz nového vyjde každý rok o {c} dráž.', { c: kc(-N.usporaRok) });
  } else {
    veta = T('Výměna se vyplatí hned – po odečtení hodnoty starého spotřebiče vás nový nestojí nic navíc.');
    dalsi = T('Úspora {c} ročně je od prvního dne čistý zisk.', { c: kc(N.usporaRok) });
  }
  $('poVerdikt').innerHTML = '<div class="vysl ' + trida + '"><p class="veta" data-i18n="ne">' + esc(veta) + '</p><p data-i18n="ne">' + esc(dalsi) + '</p></div>';
  $('poDlazdice').innerHTML =
    dlazdice(T('Roční úspora'), kc(N.usporaRok), kwh(N.usporaKwh) + ' · ' + T('při dnešní ceně')) +
    dlazdice(T('Výměna vás stojí'), kc(N.investice, 0), po.hodnotaStareho > 0 ? T('cena nového minus prodej starého') : T('cena nového')) +
    dlazdice(T('Prostá návratnost'), N.prosta == null ? T('nikdy') : trvani(N.prosta), T('bez růstu ceny elektřiny')) +
    dlazdice(T('Bod zlomu'), N.zlom == null ? T('nikdy') : trvani(N.zlom), T('s růstem ceny {p} ročně', { p: pct(N.rust) }), true) +
    dlazdice(T('Starý za {z}', { z: leta }), kc(N.celkemStary, 0), T('jen elektřina')) +
    dlazdice(T('Nový za {z}', { z: leta }), kc(N.celkemNovy, 0), T('pořízení a elektřina'));
  $('legZlom').hidden = !(N.zlom != null && N.zlom > 0 && N.zlom <= N.zivotnost);
  $('tabRoky').tBodies[0].innerHTML = N.roky.map(r => '<tr><td class="vlevo">' + (r.rok === 0 ? esc(T('pořízení')) : r.rok) + '</td><td data-i18n="ne">' + (r.rok ? esc(kc(r.cenaKwh, 2)) : '') +
    '</td><td data-i18n="ne">' + (r.rok ? esc(kc(r.stary)) : '') + '</td><td data-i18n="ne">' + (r.rok ? esc(kc(r.novy)) : '') + '</td><td data-i18n="ne">' + esc(kc(r.kumStary, 0)) +
    '</td><td data-i18n="ne">' + esc(kc(r.kumNovy, 0)) + '</td><td data-i18n="ne">' + esc(kc(r.kumStary - r.kumNovy, 0)) + '</td></tr>').join('');
}
function prevezmi(kam, id) {
  const r = P.radky.find(x => x.s.id === id);
  if (!r) return;
  stav.porovnani[kam] = H.normalizujSpotrebic({ id: kam, nazev: r.s.nazev, zpusob: 'rocni', kwhRok: Math.round(r.v.kwh * 100) / 100 });
  if (kam === 'stary') stav.porovnani.podilNT = r.s.podilNT;
  cenaDoFormulare(); prepocti();
}
function kresliStitek() {
  const typ = $('stiTyp').value;
  $('poleStiUzivani').hidden = typ === 'rok';
  $('popisStiUzivani').textContent = typ === 'hod1000' ? T('Hodin denně') : T('Cyklů týdně');
  $('stiVysledek').textContent = T('Vychází to na {k} za rok, tedy {c} ročně.', { k: kwh(stitekKwh()), c: kc(stitekKwh() * stav.cenaVT) });
}
const stitekKwh = () => H.zeStitku($('stiTyp').value, cti('stiHodnota'), cti('stiUzivani'));

/* ---------- grafy (SVG) ---------- */
const sirka = el => document.body.classList.contains('tisk') ? 680 : Math.max(240, Math.round(el.clientWidth));
function hezkyKrok(max, dilku) {
  if (!(max > 0)) return 1;
  const hruby = max / dilku, rad = Math.pow(10, Math.floor(Math.log10(hruby))), z = hruby / rad;
  return (z <= 1 ? 1 : z <= 2 ? 2 : z <= 5 ? 5 : 10) * rad;
}
const osaCislo = (n, krok) => cis(n, krok < 1 ? (krok < 0.1 ? 2 : 1) : 0);
const zkrat = (t, znaku) => t.length > znaku ? t.slice(0, Math.max(1, znaku - 1)).trimEnd() + '…' : t;
// vodorovný pruh se zaobleným pravým koncem
function pruhV(x, y, w, h, kulaty) {
  const r = Math.min(4, w, h / 2);
  if (w <= 0) return '';
  return kulaty ? 'M' + x + ' ' + y + 'h' + (w - r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'v' + (h - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + (-r) + ' ' + r + 'h' + (-(w - r)) + 'z'
    : 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'z';
}
// svislý sloupec se zaobleným horním koncem (y = horní hrana)
function sloupecS(x, y, w, h, kulaty) {
  const r = Math.min(4, h, w / 2);
  if (h <= 0) return '';
  return kulaty ? 'M' + x + ' ' + (y + h) + 'v' + (-(h - r)) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + (-r) + 'h' + (w - 2 * r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'v' + (h - r) + 'z'
    : 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'z';
}
const f1 = n => Math.round(n * 10) / 10;

function grafZrouti() {
  const el = $('grafZrouti');
  const penize = P.cena > 0, k = penize ? 'cena' : 'kwh';
  const zap = H.serad(P.radky.filter(r => r.s.zapnuto && r.v[k] > 0), 'naklady', jmeno);
  if (!zap.length) { el.innerHTML = '<p class="note" style="margin:0">' + esc(T('Zatím není co kreslit – spotřebiče v seznamu mají nulovou spotřebu.')) + '</p>'; return; }
  const MAXR = 10, fmt = penize ? (x => kc(x)) : kwh;
  const rad = zap.slice(0, MAXR).map(r => ({ nazev: jmeno(r.s) + (r.s.kusu > 1 ? ' (' + r.s.kusu + '×)' : ''), a: r.v[k + 'Provoz'], b: r.v[k + 'Standby'], kwh: r.v.kwh, podil: r.podil }));
  if (zap.length > MAXR) {
    const z = zap.slice(MAXR);
    rad.push({ nazev: T('Ostatní ({n})', { n: z.length }), a: z.reduce((s, r) => s + r.v[k + 'Provoz'], 0), b: z.reduce((s, r) => s + r.v[k + 'Standby'], 0),
               kwh: z.reduce((s, r) => s + r.v.kwh, 0), podil: z.reduce((s, r) => s + r.podil, 0) });
  }
  const W = sirka(el), nahore = W < 520, popisW = nahore ? 0 : Math.min(250, Math.round(W * 0.36)), hodnotaW = 84;
  const x0 = nahore ? 0 : popisW + 8, maxW = Math.max(40, W - x0 - hodnotaW), radek = nahore ? 42 : 28, tl = 14;
  const max = Math.max.apply(null, rad.map(r => r.a + r.b));
  let h = '';
  rad.forEach((r, i) => {
    const y = i * radek, yb = y + (nahore ? 20 : (radek - tl) / 2);
    const wa = r.a / max * maxW, wb = r.b / max * maxW, mez = wa > 0 && wb > 0.5 ? 2 : 0, jeB = wb > 0.5;
    const tipText = r.nazev + '\n' + T('provoz') + ': ' + fmt(r.a) + (r.b > 0 ? '\n' + T('pohotovostní režim') + ': ' + fmt(r.b) : '') + '\n' + kwh(r.kwh) + ' · ' + pct(r.podil * 100);
    h += '<g class="radek" data-tip="' + esc(tipText) + '"><rect class="zasah" x="0" y="' + y + '" width="' + W + '" height="' + radek + '"/>' +
      (nahore ? '<text x="0" y="' + (y + 13) + '">' + esc(zkrat(r.nazev, Math.floor(W / 6.6))) + '</text>'
              : '<text x="' + popisW + '" y="' + (y + radek / 2 + 4) + '" text-anchor="end">' + esc(zkrat(r.nazev, Math.floor(popisW / 6.6))) + '</text>') +
      '<path class="r1" d="' + pruhV(f1(x0), yb, f1(wa), tl, !jeB) + '"/>' +
      (jeB ? '<path class="r2" d="' + pruhV(f1(x0 + wa + mez), yb, f1(wb), tl, true) + '"/>' : '') +
      '<text class="silne" x="' + f1(x0 + wa + mez + (jeB ? wb : 0) + 6) + '" y="' + (yb + tl - 2.5) + '">' + esc(fmt(r.a + r.b)) + '</text></g>';
  });
  const vyska = rad.length * radek;
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + vyska + '" width="' + W + '" height="' + vyska + '" role="img" data-i18n="ne" aria-label="' +
    esc(T('Graf: roční náklady spotřebičů od největšího. Nejvíc {n}.', { n: rad[0].nazev })) + '">' + h + '</svg>';
}

function grafMesice() {
  const el = $('grafMesice');
  const penize = P.cena > 0, celk = penize ? P.mesiceCena : P.mesice, stb = penize ? P.mesiceCenaStandby : P.mesiceStandby;
  const fmt = penize ? (x => kc(x)) : kwh;
  const W = sirka(el), V = 230, vlevo = 50, nahore = 24, dole = 24, vpravo = 4;
  const pw = W - vlevo - vpravo, ph = V - nahore - dole, max = Math.max.apply(null, celk);
  if (!(max > 0)) { el.innerHTML = ''; return; }
  const krok = hezkyKrok(max, 4), vrch = Math.ceil(max / krok - 1e-9) * krok;
  const Y = v => nahore + ph - v / vrch * ph;
  let h = '';
  for (let t = 0; t <= vrch + krok / 2; t += krok)
    h += '<line class="' + (t === 0 ? 'osa' : 'mriz') + '" x1="' + vlevo + '" x2="' + (W - vpravo) + '" y1="' + f1(Y(t)) + '" y2="' + f1(Y(t)) + '"/>' +
      '<text x="' + (vlevo - 6) + '" y="' + f1(Y(t) + 4) + '" text-anchor="end">' + esc(osaCislo(t, krok)) + '</text>';
  h += '<text x="0" y="11">' + esc(penize ? T('{m} za měsíc', { m: menaZ() }) : T('kWh za měsíc')) + '</text>';
  const slot = pw / 12, sw = Math.min(24, slot * 0.62), iMax = celk.indexOf(max);
  for (let m = 0; m < 12; m++) {
    const x = vlevo + slot * m + (slot - sw) / 2, b = stb[m], a = celk[m] - b;
    const ha = a / vrch * ph, hb = b / vrch * ph, jeB = hb > 0.5, mez = ha > 0 && jeB ? 2 : 0;
    const tipText = dlouhyMesic(m) + '\n' + fmt(celk[m]) + (b > 0 ? '\n' + T('z toho pohotovostní režim') + ': ' + fmt(b) : '') + '\n' + kwh(P.mesice[m]);
    h += '<g class="sloupec" data-tip="' + esc(tipText) + '"><rect class="zasah" x="' + f1(vlevo + slot * m) + '" y="' + nahore + '" width="' + f1(slot) + '" height="' + (ph + dole) + '"/>' +
      '<path class="r1" d="' + sloupecS(f1(x), f1(Y(a)), f1(sw), f1(ha), !jeB) + '"/>' +
      (jeB ? '<path class="r2" d="' + sloupecS(f1(x), f1(Y(a) - mez - hb), f1(sw), f1(hb), true) + '"/>' : '') +
      (m === iMax ? '<text class="silne" x="' + f1(Math.min(W - 40, Math.max(vlevo + 30, x + sw / 2))) + '" y="' + f1(Y(celk[m]) - mez - 5) + '" text-anchor="middle">' + esc(fmt(celk[m])) + '</text>' : '') +
      '<text x="' + f1(x + sw / 2) + '" y="' + (V - 7) + '" text-anchor="middle">' + esc(slot >= 34 ? kratkyMesic(m) : String(m + 1)) + '</text></g>';
  }
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + V + '" width="' + W + '" height="' + V + '" role="img" data-i18n="ne" aria-label="' +
    esc(T('Graf: náklady po měsících. Nejdražší je {m}.', { m: dlouhyMesic(iMax) })) + '">' + h + '</svg>';
}

function grafNavratnost() {
  const el = $('grafNavratnost'), N = NAV;
  if (!N) return;
  const W = sirka(el), V = 260, vlevo = 58, nahore = 26, dole = 26, vpravo = 58;
  const pw = W - vlevo - vpravo, ph = V - nahore - dole, n = N.zivotnost;
  const max = Math.max(1e-9, N.celkemStary, N.celkemNovy, N.investice);
  const krok = hezkyKrok(max, 4), vrch = Math.ceil(max / krok - 1e-9) * krok;
  const X = r => vlevo + r / n * pw, Y = v => nahore + ph - Math.max(0, v) / vrch * ph;
  let h = '';
  for (let t = 0; t <= vrch + krok / 2; t += krok)
    h += '<line class="' + (t === 0 ? 'osa' : 'mriz') + '" x1="' + vlevo + '" x2="' + (W - vpravo) + '" y1="' + f1(Y(t)) + '" y2="' + f1(Y(t)) + '"/>' +
      '<text x="' + (vlevo - 6) + '" y="' + f1(Y(t) + 4) + '" text-anchor="end">' + esc(osaCislo(t, krok)) + '</text>';
  h += '<text x="0" y="11">' + esc(T('{m} celkem', { m: menaZ() })) + '</text>';
  const krokX = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 46))));
  for (let r = 0; r <= n; r += krokX) h += '<text x="' + f1(X(r)) + '" y="' + (V - 8) + '" text-anchor="middle">' + r + '</text>';
  h += '<text x="' + f1(X(n) + 16) + '" y="' + (V - 8) + '">' + esc(T('roky')) + '</text>';
  const cara = k => N.roky.map((r, i) => (i ? 'L' : 'M') + f1(X(r.rok)) + ' ' + f1(Y(r[k]))).join('');
  if (N.zlom != null && N.zlom > 0 && N.zlom <= n) {
    const xz = X(N.zlom), popis = T('zaplatí se za {t}', { t: trvani(N.zlom) }), pul = popis.length * 3.3;
    h += '<line class="zlom" x1="' + f1(xz) + '" x2="' + f1(xz) + '" y1="' + (nahore - 4) + '" y2="' + (nahore + ph) + '"/>' +
      '<text class="silne" x="' + f1(Math.min(W - pul, Math.max(pul, xz))) + '" y="' + (nahore - 9) + '" text-anchor="middle">' + esc(popis) + '</text>';
  }
  h += '<path class="c1" d="' + cara('kumStary') + '"/><path class="c2" d="' + cara('kumNovy') + '"/>';
  // popisky na koncích čar; když jsou konce blízko, rozestoupí se
  let y1 = Y(N.celkemStary), y2 = Y(N.celkemNovy);
  if (Math.abs(y1 - y2) < 14) { const s = (y1 + y2) / 2, d = y1 <= y2 ? -7 : 7; y1 = s + d; y2 = s - d; }
  h += '<circle class="b1" cx="' + f1(X(n)) + '" cy="' + f1(Y(N.celkemStary)) + '" r="4"/><circle class="b2" cx="' + f1(X(n)) + '" cy="' + f1(Y(N.celkemNovy)) + '" r="4"/>' +
    '<text class="silne" x="' + f1(X(n) + 8) + '" y="' + f1(y1 + 4) + '">' + esc(T('starý')) + '</text><text class="silne" x="' + f1(X(n) + 8) + '" y="' + f1(y2 + 4) + '">' + esc(T('nový')) + '</text>';
  const pas = pw / n;
  N.roky.forEach(r => {
    const tipText = (r.rok === 0 ? T('pořízení') : T('po {n}. roce', { n: r.rok })) + '\n' + T('nechat starý') + ': ' + kc(r.kumStary, 0) + '\n' + T('koupit nový') + ': ' + kc(r.kumNovy, 0);
    h += '<g class="bod" data-tip="' + esc(tipText) + '"><rect class="zasah" x="' + f1(X(r.rok) - pas / 2) + '" y="' + nahore + '" width="' + f1(pas) + '" height="' + ph + '"/>' +
      '<circle class="b1" cx="' + f1(X(r.rok)) + '" cy="' + f1(Y(r.kumStary)) + '" r="4"/><circle class="b2" cx="' + f1(X(r.rok)) + '" cy="' + f1(Y(r.kumNovy)) + '" r="4"/></g>';
  });
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + V + '" width="' + W + '" height="' + V + '" role="img" data-i18n="ne" aria-label="' +
    esc(T('Graf: součet nákladů při ponechání starého spotřebiče a při koupi nového za {z}.', { z: T({ one: '{n} rok', few: '{n} roky', other: '{n} let' }, { n }) })) + '">' + h + '</svg>';
}
function kresliGrafy() {
  const tisk = document.body.classList.contains('tisk');
  if ((stav.zalozka === 'domacnost' || tisk) && stav.spotrebice.length) { grafZrouti(); grafMesice(); }
  if (stav.zalozka === 'porovnani' || tisk) grafNavratnost();
}
// bublina s hodnotami nad značkou grafu
function bublina(e) {
  const b = $('bublina'), cil = e.target.closest && e.target.closest('[data-tip]');
  if (!cil) { b.hidden = true; return; }
  b.textContent = cil.dataset.tip; b.hidden = false;
  const r = b.getBoundingClientRect();
  b.style.left = Math.max(4, Math.min(innerWidth - r.width - 4, e.clientX + 14)) + 'px';
  b.style.top = Math.max(4, e.clientY - r.height - 12 < 4 ? e.clientY + 18 : e.clientY - r.height - 12) + 'px';
}
document.addEventListener('pointermove', bublina);
document.addEventListener('pointerdown', bublina);
document.addEventListener('scroll', () => { $('bublina').hidden = true; }, true);

/* ---------- okno spotřebiče ---------- */
const okno = $('okno');
let oknoId = null, oknoKatalog = '', oknoZapnuto = true, napAkt = -1;
function otevriOkno(s, novy) {
  oknoId = novy ? null : s.id; oknoKatalog = s.katalog; oknoZapnuto = s.zapnuto;
  $('oknoNadpis').textContent = novy ? T('Nový spotřebič') : T('Úprava spotřebiče');
  $('spUlozit').textContent = novy ? T('Přidat do seznamu') : T('Uložit');
  $('oknoChyba').innerHTML = '';
  oknoNapln(s);
  $('naseptavac').hidden = true;
  if (!okno.open) okno.showModal();
  $('spNazev').focus();
  if (novy && !s.nazev) naseptej();
}
function oknoNapln(s) {
  $('spNazev').value = jmeno(Object.assign({}, s, { nazev: s.nazev || ' ' })).trim();
  $('spMistnost').value = mistnost(s); $('spKat').value = s.kat; $('spKusu').value = s.kusu;
  pisPole('sp', s);
  pis('spStandbyW', s.standbyW); $('spStandbyRezim').value = s.standbyRezim; pis('spStandbyHod', s.standbyHod);
  s.mesice.forEach((v, m) => { $('spM' + m).checked = v; });
  $('spMimoSezonu').value = s.mimoSezonu; pis('spPodilNT', s.podilNT); $('spPozn').value = s.pozn;
  oknoStav();
}
function zOkna() {
  const o = ctiPole('sp');
  return H.normalizujSpotrebic(Object.assign(o, {
    id: oknoId || '', katalog: oknoKatalog, zapnuto: oknoZapnuto,
    nazev: doCeska($('spNazev').value, KAT_NAZVY), mistnost: doCeska($('spMistnost').value, H.MISTNOSTI), kat: $('spKat').value, kusu: cti('spKusu') || 1,
    standbyW: cti('spStandbyW'), standbyRezim: $('spStandbyRezim').value, standbyHod: cti('spStandbyHod'),
    mesice: H.DNY.map((d, m) => $('spM' + m).checked), mimoSezonu: $('spMimoSezonu').value, podilNT: cti('spPodilNT'), pozn: $('spPozn').value,
  }));
}
function oknoStav() {
  ukazPole('sp');
  const s = zOkna(), v = H.spocitej(s, stav), bezCasu = s.zpusob === 'rocni' || s.zpusob === 'mereni';
  $('spStandbyObal').querySelector('.grid3').hidden = bezCasu;
  $('poleStandbyHod').hidden = s.standbyRezim !== 'hodiny';
  $('spStandbyPozn').textContent = bezCasu ? T('Údaj ze štítku i měření wattmetrem už pohotovostní režim obsahují – zvlášť se nepočítá.')
    : s.standbyW > 0 ? T('V pohotovostním režimu {h} h denně – nikdy se nepřekrývá s provozem.', { h: cis(v.hodStandby, 1) })
    : T('Kolik spotřebič bere, když je vypnutý ovladačem, ale zůstává v zásuvce. Nevíte-li, nechte nulu.');
  const celyRok = s.mesice.every(Boolean), nicZaskrtnuto = !H.DNY.some((d, m) => $('spM' + m).checked);
  $('poleMimoSezonu').hidden = celyRok || bezCasu || !(s.standbyW > 0) || nicZaskrtnuto;
  $('polePodilNT').hidden = !stav.dvaTarify;
  $('spNahled').innerHTML = (nicZaskrtnuto ? esc(T('Není zaškrtnutý žádný měsíc – počítá se celý rok.')) + ' ' : '') +
    '<span data-i18n="ne">' + esc(T('Vychází {k} za rok', { k: kwh(v.kwh) })) + ' = <b>' + esc(kc(v.cena)) + '</b> (' + esc(T('{c} měsíčně', { c: kc(v.cena / 12) })) + ')' +
    (v.cenaStandby > 0 ? ', ' + esc(T('z toho pohotovostní režim {c}', { c: kc(v.cenaStandby) })) : '') + '</span>';
}
function ulozOkno() {
  const s = zOkna();
  if (!s.nazev.trim()) { $('oknoChyba').innerHTML = hlaska(T('Doplňte název spotřebiče – stačí pár písmen a vybrat z katalogu.'), 'chyba'); $('spNazev').focus(); return; }
  if (oknoId) { const i = stav.spotrebice.findIndex(x => x.id === oknoId); if (i >= 0) stav.spotrebice[i] = s; else stav.spotrebice.push(s); }
  else {
    if (stav.spotrebice.length >= H.MAX_SPOTREBICU) { $('oknoChyba').innerHTML = hlaska(T('Seznam je plný ({n} spotřebičů).', { n: H.MAX_SPOTREBICU }), 'chyba'); return; }
    stav.spotrebice.push(s);
  }
  okno.close();
  if (stav.zalozka !== 'domacnost') ukazZalozku('domacnost', true);
  prepocti();
}
// našeptávač z katalogu: prázdné pole = celý katalog po kategoriích, jinak shoda v názvu
function naseptej() {
  const q = bezDiakritiky($('spNazev').value.trim()), el = $('naseptavac');
  let pol = H.KATALOG.map(k => ({ k, n: T(k.nazev) }));
  if (q) pol = pol.filter(x => q.split(/\s+/).every(sl => bezDiakritiky(x.n).includes(sl) || bezDiakritiky(nazevKat(x.k.kat)).includes(sl))).slice(0, 12);
  if (!pol.length) { el.hidden = true; $('spNazev').setAttribute('aria-expanded', 'false'); return; }
  let h = '', minula = '';
  pol.forEach((x, i) => {
    if (x.k.kat !== minula) { minula = x.k.kat; h += '<div class="sk">' + esc(nazevKat(minula)) + '</div>'; }
    const v = H.spocitej(H.zKatalogu(x.k.id), stav);
    h += '<button type="button" role="option" id="nap' + i + '" data-katalog="' + x.k.id + '" data-i18n="ne"><span>' + esc(x.n) + '</span><small>≈ ' + esc(kwh(v.kwh)) + '</small></button>';
  });
  el.innerHTML = h; el.hidden = false; el.scrollTop = 0; napAkt = -1;
  $('spNazev').setAttribute('aria-expanded', 'true');
}
function zavriNaseptavac() { $('naseptavac').hidden = true; $('spNazev').setAttribute('aria-expanded', 'false'); $('spNazev').removeAttribute('aria-activedescendant'); napAkt = -1; }
function vyberZKatalogu(id) {
  const s = H.zKatalogu(id, { kusu: cti('spKusu') || 1, pozn: $('spPozn').value });
  if (!s) return;
  oknoKatalog = id;
  oknoNapln(s);
  zavriNaseptavac();
  $('oknoChyba').innerHTML = hlaska(T('Vyplněno obvyklými hodnotami z katalogu – jsou orientační, přepište je podle svého spotřebiče.'), 'info');
}
$('spNazev').addEventListener('input', () => { naseptej(); oknoStav(); });
$('spNazev').addEventListener('focus', () => { if (!$('spNazev').value.trim()) naseptej(); });
$('spNazev').addEventListener('keydown', e => {
  const el = $('naseptavac'), tl = [...el.querySelectorAll('button')];
  if (e.key === 'ArrowDown' && el.hidden) { naseptej(); e.preventDefault(); return; }
  if (el.hidden) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    napAkt = (napAkt + (e.key === 'ArrowDown' ? 1 : -1) + tl.length) % tl.length;
    tl.forEach((b, i) => b.classList.toggle('akt', i === napAkt));
    tl[napAkt].scrollIntoView({ block: 'nearest' });
    $('spNazev').setAttribute('aria-activedescendant', tl[napAkt].id);
  } else if (e.key === 'Enter' && napAkt >= 0) { e.preventDefault(); vyberZKatalogu(tl[napAkt].dataset.katalog); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zavriNaseptavac(); }
});
$('naseptavac').addEventListener('mousedown', e => e.preventDefault());            // klepnutí nesmí vzít poli kurzor
$('naseptavac').addEventListener('click', e => { const b = e.target.closest('[data-katalog]'); if (b) vyberZKatalogu(b.dataset.katalog); });
okno.addEventListener('cancel', e => { if (!$('naseptavac').hidden) { e.preventDefault(); zavriNaseptavac(); } });
okno.addEventListener('click', e => {
  if (e.target.closest('[data-okno="zrus"]')) { okno.close(); return; }
  const sez = e.target.closest('[data-sezona]');
  if (sez) {
    const m = sez.dataset.sezona === 'topna' ? H.mesiceZ([10, 11, 12, 1, 2, 3, 4]) : sez.dataset.sezona === 'leto' ? H.mesiceZ([6, 7, 8]) : new Array(12).fill(true);
    m.forEach((v, i) => { $('spM' + i).checked = v; });
    oknoStav(); return;
  }
  if (!e.target.closest('.naseptavac-obal')) zavriNaseptavac();
});
$('oknoForm').addEventListener('input', e => { if (e.target.id !== 'spNazev') oknoStav(); });
$('oknoForm').addEventListener('change', oknoStav);
$('oknoForm').addEventListener('submit', e => { e.preventDefault(); ulozOkno(); });

/* ---------- akce se seznamem ---------- */
const najdi = id => stav.spotrebice.find(s => s.id === id);
async function smaz(id) {
  const s = najdi(id);
  if (!s || !await Dialog.potvrd(T('Smazat spotřebič „{n}“?', { n: jmeno(s) }), { ok: T('Smazat') })) return;
  stav.spotrebice = stav.spotrebice.filter(x => x.id !== id);
  prepocti();
}
function kopie(id) {
  const s = najdi(id);
  if (!s) return;
  if (stav.spotrebice.length >= H.MAX_SPOTREBICU) { Dialog.chyba(T('Seznam je plný ({n} spotřebičů).', { n: H.MAX_SPOTREBICU })); return; }
  const k = H.normalizujSpotrebic(Object.assign({}, s, { id: '' }));
  stav.spotrebice.splice(stav.spotrebice.indexOf(s) + 1, 0, k);
  prepocti();
  otevriOkno(k, false);
}
function vlozUkazku() {
  const u = H.ukazka().map(s => H.normalizujSpotrebic(Object.assign({}, s, { id: '' })));
  // do prázdného seznamu i ukázková roční spotřeba z vyúčtování, ať je vidět porovnání se skutečností
  if (!stav.spotrebice.length && !stav.skutecnost) { stav.skutecnost = 6200; $('skutecnost').value = '6200'; }
  stav.spotrebice = stav.spotrebice.concat(u).slice(0, H.MAX_SPOTREBICU);
  ukazZalozku('domacnost', true);
  prepocti();
  Dialog.info(T('Vložena ukázková domácnost ({n} spotřebičů). Čísla jsou orientační – přepište je svými.', { n: u.length }));
}

/* ---------- soubory ---------- */
function stahni(nazev, text, mime) {
  UI.stazeno = { nazev, text };
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: mime }));
  a.href = url; a.download = nazev; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
const dnes = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); };
async function nactiJson(text) {
  let novy;
  try { novy = H.zeSouboru(JSON.parse(text)); }
  catch (e) {
    Dialog.chyba(e && e.message === 'verze' ? T('Záloha je z novější verze stránky – obnovte stránku a zkuste to znovu.') : T('Soubor se nepodařilo načíst – není to záloha z této stránky.'));
    return false;
  }
  if (stav.spotrebice.length && !await Dialog.potvrd(T('Načíst zálohu ({n} spotřebičů) a nahradit jí současný seznam ({s})?', { n: novy.spotrebice.length, s: stav.spotrebice.length }), { ok: T('Nahradit') })) return false;
  novy.zalozka = 'domacnost';
  stav = novy;
  cenaDoFormulare(); ukazZalozku('domacnost', true); prepocti();
  Dialog.info(T('Záloha načtena ({n} spotřebičů).', { n: stav.spotrebice.length }));
  return true;
}
$('souborJson').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  let text;
  try { text = await f.text(); } catch (err) { Dialog.chyba(T('Soubor se nepodařilo přečíst.')); return; }
  nactiJson(text);
});
function exportCsv() {
  if (!stav.spotrebice.length) { Dialog.info(T('Zatím není co exportovat – seznam spotřebičů je prázdný.')); return; }
  const radky = H.csvPrehled(stav, P, T, { jmeno, mistnost, kat: s => nazevKat(s.kat), zpusob: s => T(POPIS_ZPUSOBU[s.zpusob]) });
  radky[0] = radky[0].map(x => x.replace('(' + stav.mena + ')', '(' + menaZ() + ')'));
  stahni('provoz_spotrebicu_' + dnes() + '.csv', H.csvPis(radky, { carka: /^(cs|sk)/.test(LOCALE) }), 'text/csv;charset=utf-8');
}

/* ---------- tisk ---------- */
let temaPredTiskem, otevreneDetaily = [];
addEventListener('beforeprint', () => {
  const k = document.documentElement;
  temaPredTiskem = k.getAttribute('data-theme');
  k.setAttribute('data-theme', 'light');
  document.body.classList.add('tisk');
  $('tiskHlavicka').textContent = T('Cena elektřiny {c} za kWh', { c: kc(stav.cenaVT, 2) }) +
    (stav.dvaTarify ? ' (' + T('nízký tarif {c}', { c: kc(stav.cenaNT, 2) }) + ')' : '') + ' · ' + T('vytištěno {d}', { d: new Date().toLocaleDateString(LOCALE) }) + ' · ' +
    T('orientační výpočet');
  otevreneDetaily = [...document.querySelectorAll('details:not([open])')];
  otevreneDetaily.forEach(d => { d.open = true; });
  kresliGrafy();
});
addEventListener('afterprint', () => {
  const k = document.documentElement;
  if (temaPredTiskem) k.setAttribute('data-theme', temaPredTiskem); else k.removeAttribute('data-theme');
  document.body.classList.remove('tisk');
  otevreneDetaily.forEach(d => { d.open = false; }); otevreneDetaily = [];
  kresliGrafy();
});

/* ---------- záložky, nabídky, příkazy ---------- */
function ukazZalozku(id, bezPosunu) {
  stav.zalozka = id;
  document.querySelectorAll('.zal').forEach(s => { s.hidden = s.id !== 'zal-' + id; });
  document.querySelectorAll('#zalozky [data-zal]').forEach(b => b.setAttribute('aria-selected', b.dataset.zal === id));
  $('kartaCena').hidden = id === 'napoveda';
  kresliGrafy();
  if (!bezPosunu) { scrollTo(0, 0); uloz(); }
}
$('zalozky').addEventListener('click', e => { const b = e.target.closest('[data-zal]'); if (b) ukazZalozku(b.dataset.zal); });

function zavriNabidky() {
  document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
  document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => {
  e.stopPropagation();
  const n = $(b.dataset.nabidka), bylo = !n.hidden;
  zavriNabidky();
  if (bylo) return;
  n.hidden = false; b.setAttribute('aria-expanded', 'true');
  const r = b.getBoundingClientRect();
  n.style.top = (r.bottom + 4) + 'px';
  n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
}));

const PRIKAZY = {
  pridat() { otevriOkno(H.novySpotrebic(), true); },
  ukazka: vlozUkazku,
  async smazVse() {
    if (!stav.spotrebice.length) { Dialog.info(T('Seznam spotřebičů je prázdný.')); return; }
    if (!await Dialog.potvrd(T('Smazat všech {n} spotřebičů ze seznamu? Cena elektřiny a porovnání starý vs. nový zůstanou.', { n: stav.spotrebice.length }), { ok: T('Smazat vše') })) return;
    stav.spotrebice = []; prepocti();
  },
  async vychozi() {
    if (!await Dialog.potvrd(T('Vrátit celou stránku do výchozího stavu? Smaže se seznam spotřebičů, ceny i porovnání.'), { ok: T('Vrátit výchozí') })) return;
    const z = stav.zalozka;
    stav = H.vychozi(); stav.zalozka = z;
    cenaDoFormulare(); prepocti();
  },
  exportJson() { stahni('provoz_spotrebicu_' + dnes() + '.json', JSON.stringify(H.doSouboru(stav), null, 2), 'application/json'); },
  importJson() { $('souborJson').click(); },
  exportCsv,
  tisk() { window.print(); },
  tiskPrehled() { ukazZalozku('domacnost', true); window.print(); },
  rychlyDoSeznamu() {
    const r = H.rychly(RY), pr = H.PRIKLADY.find(x => x.id === RY.priklad);
    const kat = pr && H.KATALOG.find(k => k.id === ({ tv: 'tv_led', pc: 'pc_herni', led: 'led_zarovka', klima: 'klimatizace' }[pr.id] || pr.id));
    const zaklad = kat ? H.zKatalogu(kat.id) : H.novySpotrebic();
    otevriOkno(H.normalizujSpotrebic(Object.assign({}, zaklad, { id: '', zpusob: 'prikon', prikon: r.kw * 1000, dobaRezim: 'den', hodDen: Math.round(r.hod * r.denne * 1000) / 1000, dniTyden: 7 })), true);
    zavriNaseptavac();
  },
  stitekStary() { stav.porovnani.stary = H.normalizujSpotrebic({ id: 'stary', zpusob: 'rocni', kwhRok: Math.round(stitekKwh() * 100) / 100 }); cenaDoFormulare(); prepocti(); Dialog.info(T('Roční spotřeba ze štítku je zapsaná u starého spotřebiče.')); },
  stitekNovy() { stav.porovnani.novy = H.normalizujSpotrebic({ id: 'novy', zpusob: 'rocni', kwhRok: Math.round(stitekKwh() * 100) / 100 }); cenaDoFormulare(); prepocti(); Dialog.info(T('Roční spotřeba ze štítku je zapsaná u nového spotřebiče.')); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-prikaz]');
  if (b && !b.disabled) { zavriNabidky(); PRIKAZY[b.dataset.prikaz](); return; }
  const a = e.target.closest('#tabSpotrebice [data-akce]');
  if (a && a.dataset.akce !== 'zap') {
    const id = a.closest('tr').dataset.id;
    if (a.dataset.akce === 'uprav') { const s = najdi(id); if (s) otevriOkno(s, false); }
    else if (a.dataset.akce === 'kopie') kopie(id);
    else if (a.dataset.akce === 'smaz') smaz(id);
    return;
  }
  const sk = e.target.closest('[data-skupiny]');
  if (sk) { stav.skupiny = sk.dataset.skupiny; uloz(); kresliSkupiny(); return; }
  const pr = e.target.closest('[data-priklad]');
  if (pr) {
    const p = H.PRIKLADY.find(x => x.id === pr.dataset.priklad);
    Object.assign(RY, { prikon: p.prikon, jednotkaP: 'W', doba: p.doba, jednotkaD: p.jednotkaD, denne: p.denne, priklad: p.id });
    rychlyDoFormulare(); kresliRychly(); return;
  }
  const ta = e.target.closest('[data-tip-akce]');
  if (ta) {
    const s = najdi(ta.dataset.id);
    if (!s) return;
    if (ta.dataset.tipAkce === 'nt') { s.podilNT = 100; prepocti(); }
    else if (ta.dataset.tipAkce === 'uprav') otevriOkno(s, false);
    else if (ta.dataset.tipAkce === 'porovnat') {
      prevezmi('stary', s.id);
      stav.porovnani.novy = H.normalizujSpotrebic({ id: 'novy', zpusob: 'rocni', kwhRok: H.NOVA_LEDNICE_KWH * s.kusu });
      cenaDoFormulare(); ukazZalozku('porovnani'); prepocti();
    }
    return;
  }
  const od = e.target.closest('a[data-otevri]');
  if (od && window.parent !== window) { e.preventDefault(); window.parent.postMessage({ otevri: od.dataset.otevri }, '*'); return; }
  if (!e.target.closest('.nabidka')) zavriNabidky();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.matches && t.matches('#tabSpotrebice [data-akce="zap"]')) {
    const s = najdi(t.closest('tr').dataset.id);
    if (s) { s.zapnuto = t.checked; prepocti(); }
  } else if (t.id === 'tipLista') { stav.cenaListy = Math.max(0, cti('tipLista')); prepocti(); }
});
let posledniSirka = innerWidth;
addEventListener('resize', () => { zavriNabidky(); if (innerWidth !== posledniSirka) { posledniSirka = innerWidth; kresliGrafy(); } });
addEventListener('keydown', e => { if (e.key === 'Escape') zavriNabidky(); });

/* ---------- vstupy mimo okno ---------- */
// cena, tarify, skutečnost, porovnání: přepočet hned při psaní, po opuštění pole se hodnota srovná do mezí
function zFormulare() {
  stav.cenaVT = Math.max(0, cti('cenaVT')); stav.cenaNT = Math.max(0, cti('cenaNT')); stav.ntHodin = cti('ntHodin');
  stav.mena = $('mena').value.trim() === T('Kč') ? 'Kč' : $('mena').value; stav.dvaTarify = $('dvaTarify').checked; stav.skutecnost = Math.max(0, cti('skutecnost')); stav.razeni = $('razeni').value;
  const po = stav.porovnani;
  po.cenaNoveho = cti('cenaNoveho'); po.hodnotaStareho = cti('hodnotaStareho'); po.rust = cti('rust'); po.zivotnost = cti('zivotnost'); po.podilNT = cti('poPodilNT');
  po.stary = Object.assign({}, po.stary, ctiPole('st')); po.novy = Object.assign({}, po.novy, ctiPole('no'));
  stav = H.normalizuj(stav);
}
const POLE_STAVU = ['cenaVT', 'cenaNT', 'ntHodin', 'mena', 'dvaTarify', 'skutecnost', 'razeni', 'cenaNoveho', 'hodnotaStareho', 'rust', 'zivotnost', 'poPodilNT'];
function jePoleStavu(t) { return POLE_STAVU.includes(t.id) || !!(t.closest && (t.closest('#stPole') || t.closest('#noPole'))); }
document.addEventListener('input', e => {
  const t = e.target;
  if (jePoleStavu(t)) { ukazPole('st'); ukazPole('no'); zFormulare(); prepocti(); }
  else if (['rPrikon', 'rDoba', 'rDenne', 'rJednotkaP', 'rJednotkaD'].includes(t.id)) {
    RY.prikon = cti('rPrikon'); RY.doba = cti('rDoba'); RY.denne = cti('rDenne'); RY.jednotkaP = $('rJednotkaP').value; RY.jednotkaD = $('rJednotkaD').value; RY.priklad = '';
    kresliRychly();
  } else if (['stiTyp', 'stiHodnota', 'stiUzivani'].includes(t.id)) kresliStitek();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'stPrevzit' || t.id === 'noPrevzit') { if (t.value) prevezmi(t.id === 'stPrevzit' ? 'stary' : 'novy', t.value); t.value = ''; return; }
  if (jePoleStavu(t)) { zFormulare(); cenaDoFormulare(); prepocti(); }
});

/* ---------- start ---------- */
function postav() {
  $('spPole').innerHTML = poleHtml('sp'); $('stPole').innerHTML = poleHtml('st'); $('noPole').innerHTML = poleHtml('no');
  $('spKat').innerHTML = H.KATEGORIE.map(k => '<option value="' + k.id + '">' + esc(T(k.nazev)) + '</option>').join('');
  $('mistnosti').innerHTML = H.MISTNOSTI.map(m => '<option value="' + esc(T(m)) + '">').join('');
  $('spMesice').innerHTML = H.DNY.map((d, m) => '<label for="spM' + m + '" title="' + esc(dlouhyMesic(m)) + '" data-i18n="ne"><input type="checkbox" id="spM' + m + '"> ' + esc(kratkyMesic(m)) + '</label>').join('');
  $('rPriklady').innerHTML = H.PRIKLADY.map(p => '<button type="button" data-priklad="' + p.id + '" aria-pressed="false">' + esc(T(p.nazev)) + '</button>').join('');
}
postav();
nacti();
cenaDoFormulare();
rychlyDoFormulare();
ukazZalozku(stav.zalozka, true);
prepocti(true);

// pro testy (_test/provoz_spotrebice_ui.py)
window.PROVOZ_UI = {
  stav: () => stav, prehled: () => P, navratnost: () => NAV, stazeno: () => UI.stazeno, nactiJson, prikaz: n => PRIKAZY[n](), zalozka: ukazZalozku,
  rychly: () => H.rychly(Object.assign({ cena: stav.cenaVT }, RY)),
};
})();
