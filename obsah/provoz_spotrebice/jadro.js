/* Co stojí provoz spotřebiče – výpočetní jádro (bez DOM, běží i v node: _test/provoz_spotrebice_test.js).

   Zásady výpočtu:
     - rok = 365 dní; měsíční průběh podle skutečného počtu dní v měsíci (únor 28), „za měsíc“ = 1/12 roku;
     - způsob zadání určuje spotřebu za jeden den, kdy se spotřebič používá (sezóna = zaškrtnuté měsíce);
     - pohotovostní režim se nikdy nepřekrývá s provozem (nejvýš 24 h − hodiny provozu); u údaje ze štítku
       a u měření wattmetrem se nepočítá – je už v zadaném čísle;
     - mimo sezónu spotřebič buď zůstává v zásuvce (pohotovostní režim 24 h denně), nebo je odpojený (nic);
     - nic se nezaokrouhluje – zaokrouhluje až zobrazení; prázdné a neplatné vstupy se berou jako 0.

   Stav (ukládá se pod jedním klíčem, exportuje a importuje):
     { format:'provoz_spotrebice', verze:1, mena, cenaVT, cenaNT, dvaTarify, ntHodin, skutecnost, cenaListy,
       razeni, skupiny, zalozka, spotrebice:[…], porovnani:{ stary, novy, cenaNoveho, hodnotaStareho, rust, zivotnost, podilNT } }
   Spotřebič: { id, nazev, katalog, mistnost, kat, kusu, zapnuto, zpusob, … pole podle způsobu …,
                standbyW, standbyRezim:'zbytek'|'hodiny', standbyHod, mesice:[12×bool], mimoSezonu:'standby'|'odpojeno', podilNT, pozn }
     zpusob 'prikon'    – prikon (W) × doba: dobaRezim 'den' (hodDen × dniTyden) | 'tyden' (hodTyden)
            'termostat' – jako příkon, navíc vyuziti (%) = jakou část zapnuté doby spotřebič skutečně bere plný příkon
            'cyklus'    – kwhCyklus × cykluTyden (hodCyklus = délka cyklu, jen kvůli pohotovostnímu režimu)
            'rocni'     – kwhRok ze štítku (celoroční provoz; kratší sezóna ho úměrně zkrátí)
            'mereni'    – merKwh za merDoba (merJednotka 'h' | 'd') z wattmetru                                  */
(function (root) {
'use strict';

const VERZE = 1;
const FORMAT = 'provoz_spotrebice';
const ROK = 365;
const DNY = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const ZPUSOBY = ['prikon', 'cyklus', 'rocni', 'mereni', 'termostat'];
const MAX_SPOTREBICU = 300;
// ORIENTAČNÍ výchozí hodnoty (stav k 12/2026) – uživatel je přepíše podle svého vyúčtování
const VYCHOZI_CENA_VT = 6.5;      // celková cena za kWh včetně distribuce a daní
const VYCHOZI_CENA_NT = 4.5;
const VYCHOZI_CENA_LISTY = 300;   // vypínací zásuvková lišta
const NOVA_LEDNICE_KWH = 130;     // dnešní úsporná lednice s mrazákem, kWh za rok
const LED_POMER = 0.15;           // LED zdroj bere asi 15 % příkonu žárovky se stejným světlem

/* ---------- pomůcky ---------- */
const mezi = (x, a, b) => Math.min(b, Math.max(a, x));
function num(x, d) {
  if (typeof x === 'number') return isFinite(x) ? x : (d === undefined ? 0 : d);
  const n = parseFloat(String(x == null ? '' : x).replace(/\s/g, '').replace(',', '.'));
  return isFinite(n) ? n : (d === undefined ? 0 : d);
}
const nez = (x, max, d) => mezi(num(x, d), 0, max === undefined ? 1e9 : max);      // nezáporné číslo
const text = (x, max) => String(x == null ? '' : x).slice(0, max || 80);
const soucet = pole => pole.reduce((a, b) => a + b, 0);
let citac = 0;
function noveId() { citac++; return 's' + Date.now().toString(36) + citac.toString(36) + Math.floor(Math.random() * 1296).toString(36); }

// číslo podle jazyka stránky; neplatná hodnota = pomlčka (na obrazovce nikdy NaN)
function cislo(n, mist, locale) {
  if (typeof n !== 'number' || !isFinite(n)) return '–';
  const d = mist || 0;
  if (Math.abs(n) < 0.5 * Math.pow(10, -d)) n = 0;                                // žádné „−0“
  return n.toLocaleString(locale || 'cs-CZ', { minimumFractionDigits: d, maximumFractionDigits: d });
}

/* ---------- kategorie a katalog typických spotřebičů ----------
   Hodnoty jsou ORIENTAČNÍ (obvyklý příkon a užívání) – slouží jako výchozí bod, uživatel je přepíše
   podle štítku nebo měření. m = obvyklá místnost, mes = měsíce používání (1–12), presun = provoz jde
   posunout do nízkého tarifu.                                                                         */
const KATEGORIE = [
  { id: 'kuchyn', nazev: 'Kuchyň a vaření', m: 'Kuchyň' },
  { id: 'chlazeni', nazev: 'Chlazení a mražení', m: 'Kuchyň' },
  { id: 'prani', nazev: 'Praní, úklid a péče', m: 'Koupelna' },
  { id: 'topeni', nazev: 'Topení, chlazení a teplá voda', m: '' },
  { id: 'elektronika', nazev: 'Elektronika', m: 'Obývák' },
  { id: 'osvetleni', nazev: 'Osvětlení', m: '' },
  { id: 'dilna', nazev: 'Dílna', m: 'Dílna' },
  { id: 'zahrada', nazev: 'Zahrada a bazén', m: 'Zahrada' },
  { id: 'emobilita', nazev: 'Elektromobilita', m: 'Garáž' },
  { id: 'jine', nazev: 'Ostatní', m: '' },
];
const MISTNOSTI = ['Kuchyň', 'Obývák', 'Ložnice', 'Dětský pokoj', 'Pracovna', 'Koupelna', 'Chodba', 'Sklep', 'Dílna', 'Garáž', 'Zahrada', 'Technická místnost'];
const TOPNA = [10, 11, 12, 1, 2, 3, 4], LETO = [6, 7, 8], ZAHRADNI = [4, 5, 6, 7, 8, 9, 10], BAZEN = [5, 6, 7, 8, 9];
const P = (id, nazev, kat, prikon, hodDen, dalsi) => Object.assign({ id, nazev, kat, zpusob: 'prikon', prikon, hodDen }, dalsi);
const PT = (id, nazev, kat, prikon, hodTyden, dalsi) => Object.assign({ id, nazev, kat, zpusob: 'prikon', prikon, dobaRezim: 'tyden', hodTyden }, dalsi);
const TS = (id, nazev, kat, prikon, hodDen, vyuziti, dalsi) => Object.assign({ id, nazev, kat, zpusob: 'termostat', prikon, hodDen, vyuziti }, dalsi);
const C = (id, nazev, kat, kwhCyklus, cykluTyden, hodCyklus, dalsi) => Object.assign({ id, nazev, kat, zpusob: 'cyklus', kwhCyklus, cykluTyden, hodCyklus }, dalsi);
const R = (id, nazev, kat, kwhRok, dalsi) => Object.assign({ id, nazev, kat, zpusob: 'rocni', kwhRok }, dalsi);
const KATALOG = [
  // kuchyň a vaření
  P('konvice', 'Rychlovarná konvice', 'kuchyn', 2000, 0.15),
  TS('indukce', 'Indukční varná deska (jedna plotýnka)', 'kuchyn', 2000, 1, 50),
  TS('sklokeramika', 'Sklokeramická varná deska (jedna plotýnka)', 'kuchyn', 1800, 1, 60),
  TS('trouba', 'Elektrická trouba', 'kuchyn', 2200, 1, 50, { dniTyden: 3 }),
  P('mikrovlnka', 'Mikrovlnná trouba', 'kuchyn', 1200, 0.15, { standbyW: 2 }),
  C('mycka', 'Myčka nádobí', 'kuchyn', 0.9, 5, 3, { standbyW: 0.5, presun: true }),
  P('digestor', 'Digestoř', 'kuchyn', 100, 0.75),
  P('kavovar', 'Kávovar na espresso', 'kuchyn', 1300, 0.1, { standbyW: 1 }),
  P('topinkovac', 'Topinkovač', 'kuchyn', 900, 0.05),
  TS('fritovaci_hrnec', 'Horkovzdušná fritéza', 'kuchyn', 1500, 0.5, 60, { dniTyden: 3 }),
  P('mixer', 'Kuchyňský robot nebo mixér', 'kuchyn', 600, 0.05),
  C('pekarna', 'Domácí pekárna', 'kuchyn', 0.35, 2, 3),
  // chlazení a mražení
  R('lednice_nova', 'Lednice s mrazákem – nová úsporná', 'chlazeni', 130),
  R('lednice_stara', 'Lednice s mrazákem – stará (15 a více let)', 'chlazeni', 350),
  R('lednice_mala', 'Malá lednice nebo minibar', 'chlazeni', 100),
  R('mrazak_novy', 'Mrazák – nový', 'chlazeni', 200, { m: 'Sklep' }),
  R('mrazak_stary', 'Mrazák – starý (15 a více let)', 'chlazeni', 400, { m: 'Sklep' }),
  R('vinoteka', 'Vinotéka', 'chlazeni', 140),
  // praní, úklid a péče
  C('pracka', 'Pračka', 'prani', 0.6, 4, 2.5, { standbyW: 0.5, presun: true }),
  C('susicka_tc', 'Sušička s tepelným čerpadlem', 'prani', 1.6, 3, 2.5, { standbyW: 0.5, presun: true }),
  C('susicka_kond', 'Sušička kondenzační (starší)', 'prani', 4, 3, 2, { standbyW: 0.5, presun: true }),
  TS('zehlicka', 'Žehlička', 'prani', 2200, 1, 50, { dniTyden: 1 }),
  PT('vysavac', 'Vysavač', 'prani', 800, 1, { m: 'Chodba' }),
  P('vysavac_robot', 'Robotický vysavač (nabíjení)', 'prani', 30, 2, { standbyW: 3, m: 'Chodba' }),
  P('fen', 'Fén na vlasy', 'prani', 1800, 0.1),
  P('rucnikovy_zebrik', 'Elektrický žebřík na ručníky', 'prani', 400, 3),
  // topení, chlazení a teplá voda
  TS('bojler', 'Elektrický bojler', 'topeni', 2000, 24, 12, { m: 'Koupelna', presun: true }),
  P('prutokovy_ohrivac', 'Průtokový ohřívač vody', 'topeni', 3500, 0.1, { m: 'Koupelna' }),
  TS('primotop', 'Přímotop nebo konvektor', 'topeni', 2000, 10, 50, { mes: TOPNA }),
  TS('olejovy_radiator', 'Olejový radiátor', 'topeni', 2000, 8, 50, { mes: TOPNA }),
  P('teplovzdusny_ventilator', 'Teplovzdušný ventilátor', 'topeni', 2000, 0.25, { mes: TOPNA, m: 'Koupelna' }),
  TS('podlahove_topeni', 'Podlahové topení (elektrická rohož)', 'topeni', 600, 6, 50, { mes: TOPNA, m: 'Koupelna' }),
  TS('tepelne_cerpadlo', 'Tepelné čerpadlo (vytápění domu)', 'topeni', 2500, 24, 30, { mes: TOPNA, m: 'Technická místnost' }),
  P('obehove_cerpadlo', 'Oběhové čerpadlo topení', 'topeni', 25, 24, { mes: TOPNA, m: 'Technická místnost' }),
  P('plynovy_kotel', 'Plynový kotel (elektronika a čerpadlo)', 'topeni', 60, 8, { standbyW: 5, m: 'Technická místnost' }),
  TS('klimatizace', 'Klimatizace (split) – chlazení', 'topeni', 900, 6, 60, { mes: LETO, standbyW: 2 }),
  TS('klimatizace_mobilni', 'Mobilní klimatizace', 'topeni', 1000, 5, 80, { mes: LETO }),
  P('ventilator', 'Stojanový ventilátor', 'topeni', 50, 6, { mes: LETO }),
  TS('odvlhcovac', 'Odvlhčovač vzduchu', 'topeni', 300, 8, 60, { m: 'Sklep' }),
  P('cisticka_vzduchu', 'Čistička vzduchu', 'topeni', 30, 12, { m: 'Ložnice' }),
  // elektronika
  P('tv_led', 'Televize LED 55"', 'elektronika', 90, 4, { standbyW: 0.5 }),
  P('tv_oled', 'Televize OLED 65"', 'elektronika', 130, 4, { standbyW: 0.5 }),
  P('settopbox', 'Set-top box nebo satelitní přijímač', 'elektronika', 10, 4, { standbyW: 5 }),
  P('soundbar', 'Soundbar nebo AV receiver', 'elektronika', 40, 4, { standbyW: 2 }),
  P('konzole', 'Herní konzole', 'elektronika', 150, 2, { standbyW: 2 }),
  P('pc_kancelar', 'Stolní počítač (kancelářský)', 'elektronika', 80, 6, { standbyW: 2, m: 'Pracovna' }),
  P('pc_herni', 'Herní počítač (při hře)', 'elektronika', 380, 3, { standbyW: 3, m: 'Pracovna' }),
  P('monitor', 'Monitor 27"', 'elektronika', 30, 6, { standbyW: 0.5, m: 'Pracovna' }),
  P('notebook', 'Notebook', 'elektronika', 40, 6, { standbyW: 1, m: 'Pracovna' }),
  P('router', 'Wi-Fi router', 'elektronika', 10, 24, { m: 'Chodba' }),
  P('nas', 'Síťové úložiště (NAS)', 'elektronika', 25, 24, { m: 'Pracovna' }),
  P('tiskarna', 'Tiskárna', 'elektronika', 20, 0.2, { standbyW: 3, m: 'Pracovna' }),
  P('nabijecka_telefonu', 'Nabíječka telefonu', 'elektronika', 12, 2, { standbyW: 0.1, m: 'Ložnice' }),
  P('chytry_reproduktor', 'Chytrý reproduktor', 'elektronika', 3, 24),
  P('kamera', 'Bezpečnostní kamera', 'elektronika', 5, 24, { m: 'Chodba' }),
  // osvětlení
  P('led_zarovka', 'LED žárovka', 'osvetleni', 9, 5),
  P('zarovka_klasicka', 'Klasická žárovka 60 W', 'osvetleni', 60, 5),
  P('zarovka_halogen', 'Halogenová žárovka', 'osvetleni', 42, 5),
  P('zarivka', 'Zářivková trubice 36 W', 'osvetleni', 36, 5),
  P('led_pasek', 'LED pásek (5 m)', 'osvetleni', 25, 4, { standbyW: 0.5 }),
  P('vanocni_osvetleni', 'Vánoční osvětlení (LED řetěz)', 'osvetleni', 10, 8, { mes: [12, 1] }),
  P('venkovni_reflektor', 'Venkovní LED reflektor s čidlem', 'osvetleni', 30, 0.5, { standbyW: 0.5, m: 'Zahrada' }),
  // dílna
  PT('vrtacka', 'Vrtačka', 'dilna', 750, 0.5),
  TS('kompresor', 'Kompresor', 'dilna', 1500, 1, 50, { dobaRezim: 'tyden', hodTyden: 1 }),
  TS('svarecka', 'Svářečka (invertor)', 'dilna', 4000, 1, 40, { dobaRezim: 'tyden', hodTyden: 0.5 }),
  PT('pila', 'Okružní nebo pokosová pila', 'dilna', 1500, 0.5),
  TS('tiskarna_3d', '3D tiskárna', 'dilna', 300, 1, 45, { dobaRezim: 'tyden', hodTyden: 10 }),
  PT('nabijecka_naradi', 'Nabíječka aku nářadí', 'dilna', 60, 2, { standbyW: 1 }),
  // zahrada a bazén
  PT('sekacka', 'Elektrická sekačka', 'zahrada', 1600, 1, { mes: ZAHRADNI }),
  P('sekacka_robot', 'Robotická sekačka', 'zahrada', 30, 8, { mes: ZAHRADNI }),
  P('vodarna', 'Domácí vodárna nebo čerpadlo', 'zahrada', 800, 0.5, { m: 'Sklep' }),
  P('bazen_filtrace', 'Bazénová filtrace', 'zahrada', 450, 8, { mes: BAZEN }),
  TS('bazen_cerpadlo', 'Tepelné čerpadlo k bazénu', 'zahrada', 1200, 10, 60, { mes: BAZEN }),
  P('jezirko', 'Jezírkové čerpadlo', 'zahrada', 40, 24, { mes: ZAHRADNI }),
  PT('vysokotlaky_cistic', 'Vysokotlaký čistič', 'zahrada', 1800, 0.5, { mes: ZAHRADNI }),
  // elektromobilita
  C('elektrokolo', 'Nabíjení elektrokola', 'emobilita', 0.6, 3, 4, { presun: true }),
  C('kolobezka', 'Nabíjení elektrokoloběžky', 'emobilita', 0.45, 4, 5, { presun: true }),
  C('elektromobil', 'Nabíjení elektromobilu (asi 100 km na nabití)', 'emobilita', 20, 2.5, 6, { presun: true }),
  C('plugin_hybrid', 'Nabíjení plug-in hybridu', 'emobilita', 10, 4, 4, { presun: true }),
  // ostatní
  P('akvarium', 'Akvárium (topení, filtr, světlo)', 'jine', 50, 24, { m: 'Obývák' }),
  P('garazova_vrata', 'Pohon garážových vrat', 'jine', 200, 0.02, { standbyW: 4, m: 'Garáž' }),
];
const katalogPodle = {};
KATALOG.forEach(k => { katalogPodle[k.id] = k; });
const kategorie = id => KATEGORIE.find(k => k.id === id) || KATEGORIE[KATEGORIE.length - 1];

function mesiceZ(seznam) {                 // [12, 1] → pole dvanácti true/false
  const m = new Array(12).fill(false);
  (seznam || []).forEach(x => { if (x >= 1 && x <= 12) m[x - 1] = true; });
  return m;
}
// spotřebič předvyplněný podle položky katalogu
function zKatalogu(id, extra) {
  const k = katalogPodle[id];
  if (!k) return null;
  const o = { katalog: k.id, nazev: k.nazev, kat: k.kat, mistnost: k.m !== undefined ? k.m : kategorie(k.kat).m };
  ['zpusob', 'prikon', 'hodDen', 'dniTyden', 'dobaRezim', 'hodTyden', 'vyuziti', 'kwhCyklus', 'cykluTyden', 'hodCyklus', 'kwhRok', 'standbyW']
    .forEach(p => { if (k[p] !== undefined) o[p] = k[p]; });
  if (k.mes) o.mesice = mesiceZ(k.mes);
  return normalizujSpotrebic(Object.assign(o, extra));
}

/* ---------- stav ---------- */
function novySpotrebic(extra) {
  return normalizujSpotrebic(Object.assign({ nazev: '' }, extra));
}
function normalizujSpotrebic(o) {
  o = o && typeof o === 'object' ? o : {};
  const zpusob = ZPUSOBY.includes(o.zpusob) ? o.zpusob : 'prikon';
  let mesice = Array.isArray(o.mesice) && o.mesice.length === 12 ? o.mesice.map(Boolean) : new Array(12).fill(true);
  if (!mesice.some(Boolean)) mesice = new Array(12).fill(true);            // „žádný měsíc“ nedává smysl
  return {
    id: text(o.id, 40) || noveId(),
    nazev: text(o.nazev, 80),
    katalog: katalogPodle[o.katalog] ? o.katalog : '',
    mistnost: text(o.mistnost, 40).trim(),
    kat: KATEGORIE.some(k => k.id === o.kat) ? o.kat : 'jine',
    kusu: Math.max(1, Math.round(nez(o.kusu, 999, 1))) || 1,
    zapnuto: o.zapnuto !== false,
    zpusob,
    prikon: nez(o.prikon, 1e6),
    dobaRezim: o.dobaRezim === 'tyden' ? 'tyden' : 'den',
    hodDen: nez(o.hodDen, 24, zpusob === 'termostat' ? 24 : 1),
    dniTyden: nez(o.dniTyden, 7, 7),
    hodTyden: nez(o.hodTyden, 168, 7),
    vyuziti: nez(o.vyuziti, 100, 50),
    kwhCyklus: nez(o.kwhCyklus, 1e5),
    cykluTyden: nez(o.cykluTyden, 500),
    hodCyklus: nez(o.hodCyklus, 48, 2),
    kwhRok: nez(o.kwhRok, 1e7),
    merKwh: nez(o.merKwh, 1e6),
    merDoba: nez(o.merDoba, 1e5, 24),
    merJednotka: o.merJednotka === 'd' ? 'd' : 'h',
    standbyW: nez(o.standbyW, 1e4),
    standbyRezim: o.standbyRezim === 'hodiny' ? 'hodiny' : 'zbytek',
    standbyHod: nez(o.standbyHod, 24),
    mesice,
    mimoSezonu: o.mimoSezonu === 'odpojeno' ? 'odpojeno' : 'standby',
    podilNT: nez(o.podilNT, 100),
    pozn: text(o.pozn, 200),
  };
}
function vychoziPorovnani() {
  return { stary: { nazev: '', zpusob: 'rocni', kwhRok: 350 }, novy: { nazev: '', zpusob: 'rocni', kwhRok: NOVA_LEDNICE_KWH },
           cenaNoveho: 12000, hodnotaStareho: 0, rust: 3, zivotnost: 12, podilNT: 0 };
}
function vychozi() {
  return normalizuj({});
}
function normalizuj(o) {
  o = o && typeof o === 'object' ? o : {};
  const vp = vychoziPorovnani(), p = o.porovnani && typeof o.porovnani === 'object' ? o.porovnani : {};
  const videne = new Set();
  const spotrebice = (Array.isArray(o.spotrebice) ? o.spotrebice : []).slice(0, MAX_SPOTREBICU).map(normalizujSpotrebic);
  spotrebice.forEach(s => { while (videne.has(s.id)) s.id = noveId(); videne.add(s.id); });
  return {
    format: FORMAT, verze: VERZE,
    mena: text(o.mena === undefined ? 'Kč' : o.mena, 6).trim() || 'Kč',
    cenaVT: nez(o.cenaVT, 1e6, VYCHOZI_CENA_VT),
    cenaNT: nez(o.cenaNT, 1e6, VYCHOZI_CENA_NT),
    dvaTarify: !!o.dvaTarify,
    ntHodin: nez(o.ntHodin, 24, 8),
    skutecnost: nez(o.skutecnost, 1e8),
    cenaListy: nez(o.cenaListy, 1e6, VYCHOZI_CENA_LISTY),
    razeni: ['naklady', 'nazev', 'mistnost', 'zadani'].includes(o.razeni) ? o.razeni : 'naklady',
    skupiny: o.skupiny === 'kat' ? 'kat' : 'mistnost',
    zalozka: ['rychly', 'domacnost', 'porovnani', 'napoveda'].includes(o.zalozka) ? o.zalozka : 'rychly',
    spotrebice,
    porovnani: {
      stary: normalizujSpotrebic(Object.assign({ id: 'stary' }, vp.stary, p.stary, { id: 'stary' })),
      novy: normalizujSpotrebic(Object.assign({ id: 'novy' }, vp.novy, p.novy, { id: 'novy' })),
      cenaNoveho: nez(p.cenaNoveho, 1e9, vp.cenaNoveho),
      hodnotaStareho: nez(p.hodnotaStareho, 1e9, vp.hodnotaStareho),
      rust: mezi(num(p.rust, vp.rust), -20, 50),
      zivotnost: mezi(Math.round(num(p.zivotnost, vp.zivotnost)), 1, 50),
      podilNT: nez(p.podilNT, 100),
    },
  };
}
// soubor JSON: totéž co uložený stav; cizí soubor odmítne
function doSouboru(stav) { return normalizuj(stav); }
function zeSouboru(obj) {
  if (!obj || typeof obj !== 'object' || obj.format !== FORMAT || !Array.isArray(obj.spotrebice)) throw new Error('format');
  if (num(obj.verze, 0) > VERZE) throw new Error('verze');
  return normalizuj(obj);
}

/* ---------- výpočet jednoho spotřebiče ---------- */
// průměrná doba zapnutí za den používání (h)
function hodinyDenne(s) {
  return s.dobaRezim === 'tyden' ? Math.min(168, s.hodTyden) / 7 : Math.min(24, s.hodDen) * Math.min(7, s.dniTyden) / 7;
}
// spotřeba za den v sezóně na jeden kus: kWh a hodiny provozu na plný příkon (null = doba není známá)
function provozDen(s) {
  switch (s.zpusob) {
    case 'prikon': { const h = hodinyDenne(s); return { kwh: s.prikon / 1000 * h, hod: h }; }
    case 'termostat': { const h = hodinyDenne(s) * s.vyuziti / 100; return { kwh: s.prikon / 1000 * h, hod: h }; }
    case 'cyklus': return { kwh: s.kwhCyklus * s.cykluTyden / 7, hod: Math.min(24, s.hodCyklus * s.cykluTyden / 7) };
    case 'rocni': return { kwh: s.kwhRok / ROK, hod: null };
    case 'mereni': { const dni = s.merJednotka === 'd' ? s.merDoba : s.merDoba / 24; return { kwh: dni > 0 ? s.merKwh / dni : 0, hod: null }; }
  }
  return { kwh: 0, hod: null };
}
function ceny(stav) {
  const vt = nez(stav && stav.cenaVT), dva = !!(stav && stav.dvaTarify);
  const nt = dva ? nez(stav.cenaNT) : vt, ntHodin = dva ? nez(stav.ntHodin, 24, 8) : 0;
  return { vt, nt, dva, ntHodin };
}
// cena za kWh při daném podílu provozu v nízkém tarifu (%)
function cenaKwh(stav, podilNT) {
  const c = ceny(stav), p = c.dva ? mezi(num(podilNT), 0, 100) / 100 : 0;
  return c.vt * (1 - p) + c.nt * p;
}
function spocitej(s, stav) {
  s = normalizujSpotrebic(s);
  const c = ceny(stav), d = provozDen(s), ks = s.kusu;
  const hodProvoz = d.hod, pocitatStandby = hodProvoz != null && s.standbyW > 0;
  const volno = pocitatStandby ? Math.max(0, 24 - hodProvoz) : 0;
  const hodStandby = pocitatStandby ? (s.standbyRezim === 'hodiny' ? Math.min(s.standbyHod, volno) : volno) : 0;
  const kwhDenProvoz = d.kwh * ks;
  const kwhDenStandby = s.standbyW / 1000 * hodStandby * ks;
  const kwhDenMimo = pocitatStandby && s.mimoSezonu !== 'odpojeno' ? s.standbyW / 1000 * 24 * ks : 0;
  const cProvoz = cenaKwh(stav, s.podilNT), cStandby = cenaKwh(stav, c.ntHodin / 24 * 100);
  const mesiceProvoz = [], mesiceStandby = [], mesice = [], mesiceCena = [], mesiceCenaStandby = [];
  let dniSezona = 0;
  for (let m = 0; m < 12; m++) {
    const v = s.mesice[m];
    if (v) dniSezona += DNY[m];
    mesiceProvoz.push(v ? kwhDenProvoz * DNY[m] : 0);
    mesiceStandby.push((v ? kwhDenStandby : kwhDenMimo) * DNY[m]);
    mesice.push(mesiceProvoz[m] + mesiceStandby[m]);
    mesiceCenaStandby.push(mesiceStandby[m] * cStandby);
    mesiceCena.push(mesiceProvoz[m] * cProvoz + mesiceCenaStandby[m]);
  }
  const kwhProvoz = soucet(mesiceProvoz), kwhStandby = soucet(mesiceStandby);
  const cenaProvoz = kwhProvoz * cProvoz, cenaStandby = kwhStandby * cStandby;
  return { hodProvoz, hodStandby, kwhDenProvoz, kwhDenStandby, kwhDenMimo, dniSezona, celorocne: dniSezona === ROK,
           mesiceProvoz, mesiceStandby, mesice, mesiceCena, mesiceCenaStandby,
           kwhProvoz, kwhStandby, kwh: kwhProvoz + kwhStandby,
           cenaProvoz, cenaStandby, cena: cenaProvoz + cenaStandby,
           cenaKwhProvoz: cProvoz, cenaKwhStandby: cStandby };
}

/* ---------- přehled domácnosti ---------- */
function prehled(stav) {
  const radky = stav.spotrebice.map((s, poradi) => ({ s, v: spocitej(s, stav), poradi, podil: 0 }));
  const zap = radky.filter(r => r.s.zapnuto);
  const P = { radky, pocet: zap.length, kwh: 0, cena: 0, kwhProvoz: 0, kwhStandby: 0, cenaProvoz: 0, cenaStandby: 0,
              mesice: new Array(12).fill(0), mesiceCena: new Array(12).fill(0), mesiceStandby: new Array(12).fill(0),
              mesiceCenaStandby: new Array(12).fill(0) };
  zap.forEach(r => {
    ['kwh', 'cena', 'kwhProvoz', 'kwhStandby', 'cenaProvoz', 'cenaStandby'].forEach(k => { P[k] += r.v[k]; });
    for (let m = 0; m < 12; m++) { P.mesice[m] += r.v.mesice[m]; P.mesiceCena[m] += r.v.mesiceCena[m]; P.mesiceStandby[m] += r.v.mesiceStandby[m]; P.mesiceCenaStandby[m] += r.v.mesiceCenaStandby[m]; }
  });
  // podíl na celku: podle nákladů, při nulové ceně podle kWh
  const klic = P.cena > 0 ? 'cena' : 'kwh', celek = P[klic];
  zap.forEach(r => { r.podil = celek > 0 ? r.v[klic] / celek : 0; });
  P.den = { kwh: P.kwh / ROK, cena: P.cena / ROK };
  P.mesic = { kwh: P.kwh / 12, cena: P.cena / 12 };
  const sk = nez(stav.skutecnost, 1e8);
  P.skutecnost = sk > 0 ? { zadano: sk, vysvetleno: P.kwh / sk, chybi: sk - P.kwh, chybiCena: (sk - P.kwh) * (P.kwh > 0 ? P.cena / P.kwh : ceny(stav).vt) } : null;
  return P;
}
// součty po místnostech ('mistnost') nebo kategoriích ('kat'); prázdná místnost = klíč ''
function skupiny(P, podle) {
  const mapa = new Map();
  P.radky.filter(r => r.s.zapnuto).forEach(r => {
    const k = podle === 'kat' ? r.s.kat : r.s.mistnost;
    if (!mapa.has(k)) mapa.set(k, { klic: k, pocet: 0, kwh: 0, cena: 0, podil: 0 });
    const g = mapa.get(k);
    g.pocet += r.s.kusu; g.kwh += r.v.kwh; g.cena += r.v.cena; g.podil += r.podil;
  });
  return [...mapa.values()].sort((a, b) => b.cena - a.cena || b.kwh - a.kwh || String(a.klic).localeCompare(String(b.klic), 'cs'));
}
// řazení řádků přehledu; jmeno(s) = zobrazené jméno (kvůli překladu názvů z katalogu)
function serad(radky, podle, jmeno) {
  const j = jmeno || (s => s.nazev), por = (a, b) => j(a.s).localeCompare(j(b.s), 'cs');
  const r = radky.slice();
  if (podle === 'nazev') r.sort((a, b) => por(a, b) || a.poradi - b.poradi);
  else if (podle === 'mistnost') r.sort((a, b) => a.s.mistnost.localeCompare(b.s.mistnost, 'cs') || b.v.cena - a.v.cena || a.poradi - b.poradi);
  else if (podle === 'zadani') r.sort((a, b) => a.poradi - b.poradi);
  else r.sort((a, b) => b.v.cena - a.v.cena || b.v.kwh - a.v.kwh || a.poradi - b.poradi);
  return r;
}

/* ---------- tipy podle dat ----------
   Vrací jen to, co z čísel opravdu vychází; texty skládá rozhraní.                                    */
function tipy(stav, P) {
  P = P || prehled(stav);
  const c = ceny(stav), out = [], zap = P.radky.filter(r => r.s.zapnuto);
  // 1) pohotovostní režim celé domácnosti
  if (P.kwhStandby >= 10 && P.cenaStandby > 0) {
    const nejvic = zap.filter(r => r.v.cenaStandby > 0).sort((a, b) => b.v.cenaStandby - a.v.cenaStandby).slice(0, 3)
      .map(r => ({ id: r.s.id, s: r.s, cena: r.v.cenaStandby, kwh: r.v.kwhStandby }));
    const lista = nez(stav.cenaListy, 1e6, VYCHOZI_CENA_LISTY);
    out.push({ typ: 'standby', kwh: P.kwhStandby, cena: P.cenaStandby, podil: P.cena > 0 ? P.cenaStandby / P.cena : 0, nejvic,
               cenaListy: lista, navratMesicu: lista > 0 ? lista / (P.cenaStandby / 12) : 0 });
  }
  // 2) přesun do nízkého tarifu
  if (c.dva && c.nt < c.vt) {
    zap.map(r => {
      const k = katalogPodle[r.s.katalog];
      const jde = r.s.zpusob === 'cyklus' || (k && k.presun);
      const uspora = jde ? r.v.kwhProvoz * (1 - r.s.podilNT / 100) * (c.vt - c.nt) : 0;
      return { typ: 'nt', id: r.s.id, s: r.s, uspora, podilNT: r.s.podilNT };
    }).filter(t => t.uspora > 0 && t.uspora >= P.cena * 0.005).sort((a, b) => b.uspora - a.uspora).slice(0, 3).forEach(t => out.push(t));
  }
  // 3) největší žrout
  if (zap.length >= 3 && P.cena > 0) {
    const top = zap.slice().sort((a, b) => b.v.cena - a.v.cena)[0];
    if (top.podil >= 0.3) out.push({ typ: 'zrout', id: top.s.id, s: top.s, podil: top.podil, cena: top.v.cena, uspora10: top.v.cenaProvoz * 0.1 });
  }
  // 4) stará lednice nebo mrazák
  zap.forEach(r => {
    const naKus = r.v.kwh / r.s.kusu;
    if (r.s.kat === 'chlazeni' && naKus >= 250 && r.v.celorocne)
      out.push({ typ: 'lednice', id: r.s.id, s: r.s, kwh: naKus, novaKwh: NOVA_LEDNICE_KWH, uspora: (naKus - NOVA_LEDNICE_KWH) * r.s.kusu * r.v.cenaKwhProvoz });
  });
  // 5) žárovky, které jdou vyměnit za LED (jen položky převzaté z katalogu – u vlastních názvů to stránka nepozná)
  zap.forEach(r => {
    if ((r.s.katalog === 'zarovka_klasicka' || r.s.katalog === 'zarovka_halogen') && r.s.zpusob === 'prikon' && r.v.cenaProvoz > 0)
      out.push({ typ: 'led', id: r.s.id, s: r.s, prikonLed: r.s.prikon * LED_POMER, uspora: r.v.cenaProvoz * (1 - LED_POMER), kwh: r.v.kwhProvoz * (1 - LED_POMER) });
  });
  return out;
}

/* ---------- rychlý výpočet ---------- */
// příkon × doba × cena; „denne“ = kolikrát za den
function rychly(v) {
  v = v || {};
  const kw = nez(v.prikon, 1e7) * (v.jednotkaP === 'kW' ? 1 : 0.001);
  const hod = Math.min(24, nez(v.doba, 1e5) * (v.jednotkaD === 'h' ? 1 : 1 / 60));
  const denne = Math.min(nez(v.denne, 1000, 1), hod > 0 ? 24 / hod : 1000);       // za den nejde provozovat víc než 24 h
  const cena = nez(v.cena, 1e6);
  const kwh = kw * hod, kwhDen = kwh * denne;
  return { kw, hod, denne, kwh, pouziti: kwh * cena, hodina: kw * cena, kwhDen, den: kwhDen * cena,
           kwhMesic: kwhDen * ROK / 12, mesic: kwhDen * ROK / 12 * cena, kwhRok: kwhDen * ROK, rok: kwhDen * ROK * cena };
}
const PRIKLADY = [
  { id: 'konvice', nazev: 'Konvice – litr vody', prikon: 2000, doba: 3, jednotkaD: 'min', denne: 3 },
  { id: 'trouba', nazev: 'Trouba hodinu', prikon: 1000, doba: 60, jednotkaD: 'min', denne: 1,
    pozn: 'Trouba má příkon kolem 2 200 W, ale termostat topení spíná – průměr za hodinu pečení bývá kolem 1 000 W.' },
  { id: 'primotop', nazev: 'Přímotop přes noc', prikon: 2000, doba: 8, jednotkaD: 'h', denne: 1,
    pozn: 'Počítá se plný příkon po celou dobu. S termostatem v zateplené místnosti topí přímotop jen část času a vyjde to levněji.' },
  { id: 'fen', nazev: 'Fén 10 minut', prikon: 1800, doba: 10, jednotkaD: 'min', denne: 1 },
  { id: 'mikrovlnka', nazev: 'Mikrovlnka 5 minut', prikon: 1200, doba: 5, jednotkaD: 'min', denne: 2 },
  { id: 'vysavac', nazev: 'Vysávání půl hodiny', prikon: 800, doba: 30, jednotkaD: 'min', denne: 1 },
  { id: 'tv', nazev: 'Televize večer', prikon: 90, doba: 4, jednotkaD: 'h', denne: 1 },
  { id: 'pc', nazev: 'Herní počítač 3 hodiny', prikon: 380, doba: 3, jednotkaD: 'h', denne: 1 },
  { id: 'led', nazev: 'LED žárovka večer', prikon: 9, doba: 5, jednotkaD: 'h', denne: 1 },
  { id: 'klima', nazev: 'Klimatizace odpoledne', prikon: 900, doba: 6, jednotkaD: 'h', denne: 1,
    pozn: 'Kompresor klimatizace neběží nepřetržitě – po vychlazení místnosti bere méně, skutečnost bývá nižší.' },
];

/* ---------- energetický štítek ---------- */
// přepočet údaje ze štítku na rok: 'rok' = kWh/annum, 'cykly100' = kWh na 100 cyklů (užívání = cyklů týdně),
// 'hod1000' = kWh na 1000 hodin (užívání = hodin denně)
function zeStitku(typ, hodnota, uzivani) {
  const h = nez(hodnota, 1e7), u = nez(uzivani, 1e4);
  if (typ === 'cykly100') return h / 100 * u * ROK / 7;
  if (typ === 'hod1000') return h / 1000 * Math.min(24, u) * ROK;
  return h;
}

/* ---------- starý vs. nový spotřebič ---------- */
// v: { kwhStary, kwhNovy, cena (za kWh dnes), cenaNoveho, hodnotaStareho, rust (% ročně), zivotnost (roky) }
function navratnost(v) {
  v = v || {};
  const kwhStary = nez(v.kwhStary, 1e8), kwhNovy = nez(v.kwhNovy, 1e8), cena = nez(v.cena, 1e6);
  const investice = nez(v.cenaNoveho) - nez(v.hodnotaStareho);
  const rust = mezi(num(v.rust), -20, 50) / 100, zivotnost = mezi(Math.round(num(v.zivotnost, 10)), 1, 50);
  const usporaKwh = kwhStary - kwhNovy, usporaRok = usporaKwh * cena;
  const roky = [{ rok: 0, cenaKwh: cena, stary: 0, novy: 0, kumStary: 0, kumNovy: investice }];
  let kumS = 0, kumN = investice;
  for (let k = 1; k <= zivotnost; k++) {
    const ck = cena * Math.pow(1 + rust, k - 1);
    kumS += kwhStary * ck; kumN += kwhNovy * ck;
    roky.push({ rok: k, cenaKwh: ck, stary: kwhStary * ck, novy: kwhNovy * ck, kumStary: kumS, kumNovy: kumN });
  }
  // bod zlomu: kdy součet úspor dorovná investici (úspory během roku přibývají rovnoměrně)
  let zlom = null;
  if (investice <= 0) zlom = usporaRok >= 0 ? 0 : null;
  else if (usporaRok > 0) {
    let nasporeno = 0;
    for (let k = 1; k <= 200; k++) {
      const s = usporaRok * Math.pow(1 + rust, k - 1);
      if (nasporeno + s >= investice) { zlom = (k - 1) + (investice - nasporeno) / s; break; }
      nasporeno += s;
      if (s < 1e-12) break;
    }
  }
  const prosta = investice <= 0 ? (usporaRok >= 0 ? 0 : null) : usporaRok > 0 ? investice / usporaRok : null;
  let stav;
  if (usporaRok <= 0 && investice > 0) stav = usporaRok === 0 ? 'stejne' : 'horsi';
  else if (usporaRok < 0) stav = 'horsi';
  else if (investice <= 0) stav = 'hned';
  else if (zlom == null) stav = 'nikdy';
  else stav = zlom <= zivotnost ? 'vrati' : 'pozde';
  return { kwhStary, kwhNovy, cena, investice, rust: rust * 100, zivotnost, usporaKwh, usporaRok, prosta, zlom, stav, roky,
           celkemStary: kumS, celkemNovy: kumN, rozdil: kumS - kumN };
}

/* ---------- CSV ---------- */
// pole polí → text; středník, uvozovky jen kde je třeba, čísla s desetinnou čárkou (carka !== false)
function csvPis(radky, volby) {
  const v = volby || {}, sep = v.sep || ';';
  const bunka = x => {
    if (typeof x === 'number') { if (!isFinite(x)) return ''; const t = String(Math.round(x * 1e4) / 1e4); return v.carka === false ? t : t.replace('.', ','); }
    const t = String(x == null ? '' : x);
    return /["\r\n]/.test(t) || t.includes(sep) || /^\s|\s$/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };
  return (v.bom === false ? '' : '\ufeff') + radky.map(r => r.map(bunka).join(sep)).join('\r\n') + '\r\n';
}
// tabulka přehledu pro export; t = překlad hlaviček, jmeno(s) = zobrazené jméno, popis = { zpusob(s), mistnost(s), kat(s) }
function csvPrehled(stav, P, t, popis) {
  t = t || (x => x); popis = popis || {};
  const jm = popis.jmeno || (s => s.nazev), mist = popis.mistnost || (s => s.mistnost), kat = popis.kat || (s => kategorie(s.kat).nazev);
  const zp = popis.zpusob || (s => s.zpusob), mena = stav.mena;
  const out = [[t('Spotřebič'), t('Místnost'), t('Kategorie'), t('Kusů'), t('Způsob zadání'), t('Počítá se'),
    t('Provoz kWh/rok'), t('Pohotovostní režim kWh/rok'), t('Celkem kWh/rok'), t('Podíl v NT %'),
    t('Za den') + ' (' + mena + ')', t('Za měsíc') + ' (' + mena + ')', t('Za rok') + ' (' + mena + ')',
    t('Z toho pohotovostní režim') + ' (' + mena + ')', t('Podíl na nákladech %'), t('Poznámka')]];
  serad(P.radky, stav.razeni, jm).forEach(r => out.push([jm(r.s), mist(r.s), kat(r.s), r.s.kusu, zp(r.s), r.s.zapnuto ? t('ano') : t('ne'),
    r.v.kwhProvoz, r.v.kwhStandby, r.v.kwh, ceny(stav).dva ? r.s.podilNT : '', r.v.cena / ROK, r.v.cena / 12, r.v.cena, r.v.cenaStandby,
    r.s.zapnuto ? r.podil * 100 : '', r.s.pozn]));
  out.push([t('Celkem'), '', '', '', '', '', P.kwhProvoz, P.kwhStandby, P.kwh, '', P.den.cena, P.mesic.cena, P.cena, P.cenaStandby, P.pocet ? 100 : '', '']);
  return out;
}

/* ---------- ukázková domácnost ---------- */
function ukazka() {
  const u = [
    ['lednice_stara', {}], ['mrazak_novy', {}], ['pracka', {}], ['mycka', {}], ['trouba', {}], ['indukce', {}],
    ['konvice', {}], ['mikrovlnka', {}], ['bojler', {}], ['tv_led', { mistnost: 'Obývák' }], ['settopbox', {}], ['konzole', {}],
    ['notebook', {}], ['monitor', {}], ['router', {}], ['led_zarovka', { kusu: 12, hodDen: 3, mistnost: 'Obývák' }],
    ['zarovka_halogen', { kusu: 4, hodDen: 2, mistnost: 'Koupelna' }], ['vysavac', {}], ['primotop', { mistnost: 'Koupelna', hodDen: 3 }],
    ['vanocni_osvetleni', { mistnost: 'Obývák' }],
  ];
  return u.map(x => zKatalogu(x[0], x[1]));
}

const PROVOZ = { VERZE, FORMAT, ROK, DNY, ZPUSOBY, KATEGORIE, MISTNOSTI, KATALOG, PRIKLADY, MAX_SPOTREBICU,
  VYCHOZI_CENA_VT, VYCHOZI_CENA_NT, VYCHOZI_CENA_LISTY, NOVA_LEDNICE_KWH, LED_POMER,
  num, cislo, kategorie, mesiceZ, zKatalogu, novySpotrebic, normalizujSpotrebic, vychozi, vychoziPorovnani, normalizuj, doSouboru, zeSouboru,
  hodinyDenne, provozDen, ceny, cenaKwh, spocitej, prehled, skupiny, serad, tipy, rychly, zeStitku, navratnost, csvPis, csvPrehled, ukazka, noveId };
if (typeof module !== 'undefined' && module.exports) module.exports = PROVOZ;
else root.PROVOZ = PROVOZ;
})(typeof window !== 'undefined' ? window : globalThis);
