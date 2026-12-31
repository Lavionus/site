/* Půdorys a rozvody – jádro bez DOM (test: node _test/pudorys_test.js).
   Katalogy, formát projektu, graf stěn, místnosti, trasy rozvodů, značky.
   Jednotka = centimetr, osa y míří dolů. V prohlížeči window.PUDJADRO. */
(function () {
'use strict';

/* ---------- vektorová pomocná ---------- */
const V = {
  add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y }),
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y }),
  mul: (a, k) => ({ x: a.x * k, y: a.y * k }),
  dot: (a, b) => a.x * b.x + a.y * b.y,
  cross: (a, b) => a.x * b.y - a.y * b.x,
  len: a => Math.hypot(a.x, a.y),
  dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  norm: a => { const l = Math.hypot(a.x, a.y) || 1; return { x: a.x / l, y: a.y / l }; },
  perp: a => ({ x: -a.y, y: a.x }),
  lerp: (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }),
  rot: (a, uhel) => { const c = Math.cos(uhel), s = Math.sin(uhel); return { x: a.x * c - a.y * s, y: a.x * s + a.y * c }; },
};
function prusecikPrimek(p, d, q, e) {
  const c = V.cross(d, e);
  if (Math.abs(c) < 1e-9) return null;
  const t = V.cross(V.sub(q, p), e) / c;
  return V.add(p, V.mul(d, t));
}
/* Vlastní průsečík dvou úseček (ne v koncových bodech). */
function prusecikUsecek(a, b, c, d) {
  const r = V.sub(b, a), s = V.sub(d, c), den = V.cross(r, s);
  if (Math.abs(den) < 1e-9) return null;
  const t = V.cross(V.sub(c, a), s) / den, u = V.cross(V.sub(c, a), r) / den;
  const E = 1e-6;
  if (t <= E || t >= 1 - E || u <= E || u >= 1 - E) return null;
  return { t, u, p: V.add(a, V.mul(r, t)) };
}
function projekce(p, a, b) {
  const ab = V.sub(b, a), L2 = V.dot(ab, ab) || 1e-12;
  let t = V.dot(V.sub(p, a), ab) / L2;
  const tc = Math.max(0, Math.min(1, t));
  const q = V.add(a, V.mul(ab, tc));
  return { t, tc, p: q, d: V.dist(p, q) };
}
function plochaPoly(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}
function obvodPoly(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) s += V.dist(pts[i], pts[(i + 1) % pts.length]);
  return s;
}
function bodVPoly(p, pts) {
  let uvnitr = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) uvnitr = !uvnitr;
  }
  return uvnitr;
}
/* Přibližný „pól nedostupnosti“ – místo pro popisek, které leží
   uvnitř i u místnosti tvaru L. */
function stredPopisku(pts) {
  let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
  for (const p of pts) { minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); miny = Math.min(miny, p.y); maxy = Math.max(maxy, p.y); }
  let nej = null, nejD = -1;
  const N = 16;
  const vzdal = q => {
    let m = Infinity;
    for (let i = 0; i < pts.length; i++) m = Math.min(m, projekce(q, pts[i], pts[(i + 1) % pts.length]).d);
    return m;
  };
  let cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, sx = (maxx - minx) / N, sy = (maxy - miny) / N;
  for (let kolo = 0; kolo < 3; kolo++) {
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const q = { x: cx - sx * N / 2 + i * sx, y: cy - sy * N / 2 + j * sy };
      if (!bodVPoly(q, pts)) continue;
      // mírně upřednostnit střed, aby popisek neutíkal do rohu
      const d = vzdal(q) - 0.05 * V.dist(q, { x: (minx + maxx) / 2, y: (miny + maxy) / 2 });
      if (d > nejD) { nejD = d; nej = q; }
    }
    if (!nej) break;
    cx = nej.x; cy = nej.y; sx /= 4; sy /= 4;
  }
  return nej || { x: (minx + maxx) / 2, y: (miny + maxy) / 2 };
}
/* Ořez polygonu polorovinou dot(p - A, d) >= s (Sutherland–Hodgman). */
function orizni(pts, A, d, s, znam) {
  const f = p => znam * (V.dot(V.sub(p, A), d) - s);
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) out.push(V.lerp(a, b, fa / (fa - fb)));
  }
  return out;
}
const zaokr = (v, k) => Math.round(v / k) * k;
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let citacId = Date.now() % 100000;
const noveId = pfx => pfx + (++citacId).toString(36);

/* ============================================================
   Katalogy
   ============================================================ */
const TYPY_STEN = {
  obvodova:    { nazev: 'Obvodová',      tl: 44,   barva: 'zed_obv', v3: 0xd8d2c8 },
  nosna:       { nazev: 'Nosná vnitřní', tl: 25,   barva: 'zed_nos', v3: 0xe2ddd4 },
  pricka:      { nazev: 'Příčka',        tl: 12.5, barva: 'zed_pri', v3: 0xeeeae4 },
  sadrokarton: { nazev: 'Sádrokarton',   tl: 10,   barva: 'zed_sdk', v3: 0xf2f2f0 },
};
const PRESETY_TL = [7.5, 10, 11.5, 12.5, 15, 17.5, 20, 25, 30, 36.5, 40, 44, 50];

const TYPY_OTVORU = {
  dvere:   { nazev: 'Dveře',            ik: '🚪', sirka: 80,  vyska: 197, parapet: 0 },
  dvere2:  { nazev: 'Dveře dvoukřídlé', ik: '🚪', sirka: 145, vyska: 197, parapet: 0 },
  posuvne: { nazev: 'Posuvné dveře',    ik: '↔️', sirka: 90,  vyska: 197, parapet: 0 },
  okno:    { nazev: 'Okno',             ik: '🪟', sirka: 120, vyska: 150, parapet: 90 },
  balkon:  { nazev: 'Balkonové dveře',  ik: '🪟', sirka: 90,  vyska: 220, parapet: 0 },
  pruchod: { nazev: 'Průchod',          ik: '⬜', sirka: 90,  vyska: 210, parapet: 0 },
};
const SIRKY_DVERI = [60, 70, 80, 90, 100, 110, 125, 145, 160];

const TYPY_ROZVODU = {
  sv:      { nazev: 'Studená voda',       skup: 'voda',    barva: '#1e88e5', dash: null,            w: 2,   z: 40,  dim: 'PPR 20×2,8', aci: 5 },
  tv:      { nazev: 'Teplá voda',         skup: 'voda',    barva: '#e53935', dash: null,            w: 2,   z: 40,  dim: 'PPR 20×3,4', aci: 1 },
  cirk:    { nazev: 'Cirkulace TV',       skup: 'voda',    barva: '#ec407a', dash: [5, 3],          w: 1.6, z: 40,  dim: 'PPR 16',     aci: 221 },
  odpad:   { nazev: 'Kanalizace',         skup: 'odpad',   barva: '#8d6e63', dash: [10, 4],         w: 3.2, z: 0,   dim: 'HT DN 50',   aci: 34 },
  destova: { nazev: 'Dešťová kanalizace', skup: 'odpad',   barva: '#26a69a', dash: [10, 4],         w: 3,   z: 0,   dim: 'KG DN 125',  aci: 4 },
  elektro: { nazev: 'Elektro 230 V',      skup: 'elektro', barva: '#fb8c00', dash: [8, 3, 2, 3],    w: 1.8, z: 250, dim: 'CYKY 3×2,5', aci: 30 },
  el400:   { nazev: 'Elektro 400 V',      skup: 'elektro', barva: '#bf360c', dash: [8, 3, 2, 3, 2, 3], w: 2.2, z: 250, dim: 'CYKY 5×2,5', aci: 14 },
  slabo:   { nazev: 'Data / slaboproud',  skup: 'slabo',   barva: '#8e24aa', dash: [3, 3],          w: 1.6, z: 250, dim: 'UTP Cat6',   aci: 6 },
  plyn:    { nazev: 'Plyn',               skup: 'plyn',    barva: '#c49000', dash: [12, 3, 2, 3, 2, 3], w: 2, z: 100, dim: 'Cu 22',   aci: 2 },
  top_p:   { nazev: 'Topení – přívod',    skup: 'topeni',  barva: '#c2185b', dash: null,            w: 2,   z: 20,  dim: 'Cu 15',      aci: 240 },
  top_z:   { nazev: 'Topení – zpátečka',  skup: 'topeni',  barva: '#3949ab', dash: [6, 2],          w: 2,   z: 20,  dim: 'Cu 15',      aci: 170 },
  vzt:     { nazev: 'Vzduchotechnika',    skup: 'vzt',     barva: '#00897b', dash: [2, 2],          w: 4,   z: 250, dim: 'Ø 125',      aci: 3 },
};
const SKUPINY_ROZVODU = {
  voda: '💧 Voda', odpad: '🚽 Kanalizace', elektro: '⚡ Elektro', slabo: '📶 Slaboproud',
  plyn: '🔥 Plyn', topeni: '♨️ Topení', vzt: '🌀 Vzduchotechnika',
};

/* Prvky (značky). stena: true = při vkládání se přilepí ke stěně. */
const PRVKY = {
  zasuvka:    { nazev: 'Zásuvka 230 V',        kat: 'elektro', z: 30,  stena: true },
  zasuvka2:   { nazev: 'Dvojzásuvka',          kat: 'elektro', z: 30,  stena: true },
  zasuvkaIP:  { nazev: 'Zásuvka IP44',         kat: 'elektro', z: 110, stena: true },
  zasuvka400: { nazev: 'Zásuvka 400 V',        kat: 'elektro', z: 30,  stena: true },
  vypinac:    { nazev: 'Vypínač',              kat: 'elektro', z: 120, stena: true },
  vypinac2:   { nazev: 'Vypínač dvojitý',      kat: 'elektro', z: 120, stena: true },
  schodovy:   { nazev: 'Schodišťový vypínač',  kat: 'elektro', z: 120, stena: true },
  svetlo:     { nazev: 'Svítidlo stropní',     kat: 'elektro', z: 260, stena: false },
  svetloS:    { nazev: 'Svítidlo nástěnné',    kat: 'elektro', z: 200, stena: true },
  zaluzie:    { nazev: 'Ovladač žaluzií',      kat: 'elektro', z: 120, stena: true },
  pohyb:      { nazev: 'Pohybové čidlo',       kat: 'elektro', z: 220, stena: true },
  vyvod:      { nazev: 'Pevný vývod',          kat: 'elektro', z: 60,  stena: true },
  krabice:    { nazev: 'Odbočná krabice',      kat: 'elektro', z: 250, stena: true },
  rozvadec:   { nazev: 'Rozvaděč',             kat: 'elektro', z: 150, stena: true },
  data:       { nazev: 'Datová zásuvka',       kat: 'slabo',   z: 30,  stena: true },
  tvz:        { nazev: 'TV / SAT zásuvka',     kat: 'slabo',   z: 30,  stena: true },
  wifi:       { nazev: 'Wi-Fi vysílač',        kat: 'slabo',   z: 260, stena: false },
  zvonek:     { nazev: 'Domovní telefon',      kat: 'slabo',   z: 140, stena: true },
  termostat:  { nazev: 'Termostat',            kat: 'topeni',  z: 140, stena: true },
  hlasic:     { nazev: 'Hlásič kouře',         kat: 'slabo',   z: 260, stena: false },
  vytokSV:    { nazev: 'Výtok studené vody',   kat: 'voda',    z: 50,  stena: true },
  vytokTV:    { nazev: 'Výtok teplé vody',     kat: 'voda',    z: 50,  stena: true },
  uzaver:     { nazev: 'Uzávěr / ventil',      kat: 'voda',    z: 40,  stena: true },
  vodomer:    { nazev: 'Vodoměr',              kat: 'voda',    z: 40,  stena: true },
  odpadP:     { nazev: 'Připojení odpadu',     kat: 'odpad',   z: 50,  stena: true },
  vpust:      { nazev: 'Podlahová vpusť',      kat: 'odpad',   z: 0,   stena: false },
  stoupacka:  { nazev: 'Stoupačka',            kat: 'odpad',   z: 0,   stena: false },
  plynU:      { nazev: 'Plynový uzávěr',       kat: 'plyn',    z: 100, stena: true },
  plynomer:   { nazev: 'Plynoměr',             kat: 'plyn',    z: 100, stena: true },
  radiator:   { nazev: 'Otopné těleso',        kat: 'topeni',  z: 15,  stena: true, delka: 80 },
  kotel:      { nazev: 'Kotel',                kat: 'topeni',  z: 100, stena: true },
  zasobnik:   { nazev: 'Zásobník TV',          kat: 'topeni',  z: 100, stena: true },
  rozdelovac: { nazev: 'Rozdělovač topení',    kat: 'topeni',  z: 60,  stena: true },
  digestorV:  { nazev: 'Vývod digestoře',      kat: 'vzt',     z: 210, stena: true },
  vztJednotka: { nazev: 'Rekuperační jednotka', kat: 'vzt',    z: 180, stena: true },
  rekuperace: { nazev: 'Vyústka VZT',          kat: 'vzt',     z: 260, stena: false },
};
const KAT_PRVKU = {
  elektro: { nazev: '⚡ Elektro', barva: '#fb8c00' },
  slabo:   { nazev: '📶 Slaboproud', barva: '#8e24aa' },
  voda:    { nazev: '💧 Voda', barva: '#1e88e5' },
  odpad:   { nazev: '🚽 Odpad', barva: '#8d6e63' },
  plyn:    { nazev: '🔥 Plyn', barva: '#c49000' },
  topeni:  { nazev: '♨️ Topení', barva: '#c2185b' },
  vzt:     { nazev: '🌀 VZT', barva: '#00897b' },
};

const NABYTEK = {
  postel2:  { nazev: 'Postel dvojlůžko', w: 180, h: 210, v: 50,  sk: 'bydleni' },
  postel1:  { nazev: 'Postel jednolůžko', w: 90, h: 205, v: 50,  sk: 'bydleni' },
  gauc:     { nazev: 'Pohovka',          w: 220, h: 95,  v: 80,  sk: 'bydleni' },
  kreslo:   { nazev: 'Křeslo',           w: 85,  h: 85,  v: 80,  sk: 'bydleni' },
  stul:     { nazev: 'Jídelní stůl',     w: 140, h: 85,  v: 75,  sk: 'bydleni' },
  stulK:    { nazev: 'Kulatý stůl',      w: 100, h: 100, v: 75,  sk: 'bydleni' },
  psaci:    { nazev: 'Psací stůl',       w: 140, h: 70,  v: 75,  sk: 'bydleni' },
  zidle:    { nazev: 'Židle',            w: 45,  h: 50,  v: 90,  sk: 'bydleni' },
  skrin:    { nazev: 'Skříň',            w: 120, h: 60,  v: 220, sk: 'bydleni' },
  komoda:   { nazev: 'Komoda / TV stolek', w: 160, h: 45, v: 60, sk: 'bydleni' },
  zidleK:   { nazev: 'Kancelářská židle', w: 60, h: 60,  v: 100, sk: 'bydleni' },
  postelD:  { nazev: 'Dětská postýlka',  w: 70,  h: 130, v: 90,  sk: 'bydleni' },
  gaucL:    { nazev: 'Rohová pohovka',   w: 260, h: 180, v: 80,  sk: 'bydleni' },
  konfer:   { nazev: 'Konferenční stolek', w: 100, h: 60, v: 42,  sk: 'bydleni' },
  regal:    { nazev: 'Regál / knihovna', w: 100, h: 35,  v: 200, sk: 'bydleni' },
  klavir:   { nazev: 'Pianino',          w: 150, h: 60,  v: 125, sk: 'bydleni' },
  linka:    { nazev: 'Kuchyňská linka',  w: 240, h: 60,  v: 90,  sk: 'kuchyne' },
  sporak:   { nazev: 'Sporák / varná deska', w: 60, h: 60, v: 90, sk: 'kuchyne' },
  drez:     { nazev: 'Dřez',             w: 80,  h: 60,  v: 90,  sk: 'kuchyne' },
  lednice:  { nazev: 'Lednice',          w: 60,  h: 65,  v: 185, sk: 'kuchyne' },
  mycka:    { nazev: 'Myčka',            w: 60,  h: 60,  v: 85,  sk: 'kuchyne' },
  ostruvek: { nazev: 'Kuchyňský ostrůvek', w: 180, h: 90, v: 92,  sk: 'kuchyne' },
  trouba:   { nazev: 'Vestavná trouba (vysoká skříň)', w: 60, h: 60, v: 220, sk: 'kuchyne' },
  bar:      { nazev: 'Barová židle',     w: 40,  h: 40,  v: 75,  sk: 'kuchyne' },
  wc:       { nazev: 'WC',               w: 40,  h: 65,  v: 40,  sk: 'koupelna' },
  umyvadlo: { nazev: 'Umyvadlo',         w: 60,  h: 45,  v: 85,  sk: 'koupelna' },
  vana:     { nazev: 'Vana',             w: 170, h: 75,  v: 58,  sk: 'koupelna' },
  sprcha:   { nazev: 'Sprchový kout',    w: 90,  h: 90,  v: 200, sk: 'koupelna' },
  pracka:   { nazev: 'Pračka',           w: 60,  h: 60,  v: 85,  sk: 'koupelna' },
  umyvadlo2: { nazev: 'Dvojumyvadlo',    w: 120, h: 48,  v: 85,  sk: 'koupelna' },
  bidet:    { nazev: 'Bidet',            w: 38,  h: 55,  v: 40,  sk: 'koupelna' },
  susicka:  { nazev: 'Sušička',          w: 60,  h: 60,  v: 85,  sk: 'koupelna' },
  schody:   { nazev: 'Schodiště',        w: 100, h: 280, v: 5,   sk: 'stavba' },
  schodyL:  { nazev: 'Schodiště do L',   w: 200, h: 260, v: 5,   sk: 'stavba' },
  krb:      { nazev: 'Krbová kamna',     w: 55,  h: 45,  v: 110, sk: 'stavba' },
  auto:     { nazev: 'Osobní auto',      w: 185, h: 460, v: 150, sk: 'stavba' },
  komin:    { nazev: 'Komín / šachta',   w: 45,  h: 45,  v: 300, sk: 'stavba' },
  sloup:    { nazev: 'Sloup',            w: 30,  h: 30,  v: 260, sk: 'stavba' },
};
const SKUPINY_NABYTKU = { bydleni: '🛋️ Bydlení', kuchyne: '🍳 Kuchyně', koupelna: '🛁 Koupelna', stavba: '🏗️ Konstrukce' };

const PODLAHY = ['', 'dlažba', 'laminát', 'vinyl', 'dřevo', 'koberec', 'beton', 'epoxid'];
const BARVY_PODLAH = { 'dlažba': 0xcfd3d6, 'laminát': 0xc9a27a, 'vinyl': 0xb8a58c, 'dřevo': 0xb07f4f, 'koberec': 0x9aa7b8, 'beton': 0xa8a8a8, 'epoxid': 0xbfc8c2 };

/* ============================================================
   Projekt
   ============================================================ */
function novePatro(nazev, uroven) {
  return {
    id: noveId('p'), nazev: nazev || 'Přízemí', vyska: 280, uroven: uroven || 0,
    uzly: {}, steny: [], otvory: [], mistnosti: [], koty: [], rozvody: [], prvky: [], nabytek: [], texty: [],
    skryteKoty: {}, podklad: null,
  };
}
function novyProjekt() {
  return {
    verze: 2, nazev: 'Nový projekt', autor: '', investor: '', misto: '', cislo: '', jednotky: 'cm', mrizka: 10,
    vrstvy: {
      mrizka: true, mistnosti: true, nabytek: true, popisyOtvoru: true, kotySten: true, kotyCelk: true,
      kotyVlastni: true, kotyVnitrni: true, prvky: true, texty: true, duch: true, podklad: true,
      voda: true, odpad: true, elektro: true, slabo: true, plyn: true, topeni: true, vzt: true,
    },
    patra: [novePatro('Přízemí', 0)], aktivni: 0, id: noveId('proj'), profese: 'vse', okruhy: {}, sit: {}, tepelne: {}, cenik: {},
  };
}

/* ---------- formát čísel a jednotky ---------- */
function fmtCislo(v, des) {
  let s = (Math.round(v * Math.pow(10, des)) / Math.pow(10, des)).toFixed(des);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  if (s === '-0') s = '0';
  return s.replace('.', ',');
}
function parseCislo(s) {
  if (s == null) return NaN;
  s = String(s).trim().replace(/\s/g, '').replace(',', '.');
  if (!s) return NaN;
  // jednoduché výrazy „300+45“, „2*125“
  if (/^[\d.+\-*/()]+$/.test(s)) {
    try { const v = Function('"use strict";return (' + s + ')')(); return Number.isFinite(v) ? v : NaN; } catch { return NaN; }
  }
  return NaN;
}
const fmtM2 = cm2 => fmtCislo(cm2 / 1e4, 2) + ' m²';
const fmtM = cm => fmtCislo(cm / 100, 2) + ' m';
/* ============================================================
   Graf stěn – úpravy a normalizace
   ============================================================ */
function stupen(p, id) { let n = 0; for (const w of p.steny) { if (w.a === id) n++; if (w.b === id) n++; } return n; }
function stenyUzlu(p, id) { return p.steny.filter(w => w.a === id || w.b === id); }
function stenaDle(p, id) { return p.steny.find(w => w.id === id); }

function novyUzel(p, bod) { const id = noveId('u'); p.uzly[id] = { x: bod.x, y: bod.y }; return id; }

/* Rozdělí stěnu v bodě; vrací id nového uzlu. Otvory přejdou na tu
   část, ve které leží jejich střed. */
function rozdelStenu(p, w, bod, uzelId) {
  const A = p.uzly[w.a], B = p.uzly[w.b];
  const L = V.dist(A, B);
  const m = uzelId || novyUzel(p, projekce(bod, A, B).p);
  const Lm = V.dist(A, p.uzly[m]);
  const w2 = JSON.parse(JSON.stringify(w));
  w2.id = noveId('w'); w2.a = m;
  w.b = m;
  p.steny.push(w2);
  for (const o of p.otvory) {
    if (o.stena !== w.id) continue;
    if (o.pos > Lm) { o.stena = w2.id; o.pos -= Lm; }
  }
  void L;
  return m;
}

/* Najde uzel v bodě (nebo ho vytvoří – i rozdělením stěny). */
function uzelNaBode(p, bod, tol) {
  tol = tol == null ? 0.6 : tol;
  for (const id in p.uzly) if (V.dist(p.uzly[id], bod) < tol) return id;
  for (const w of p.steny) {
    const A = p.uzly[w.a], B = p.uzly[w.b];
    const pr = projekce(bod, A, B);
    if (pr.d < tol && pr.t > 1e-4 && pr.t < 1 - 1e-4) return rozdelStenu(p, w, bod);
  }
  return novyUzel(p, bod);
}

function pridejStenu(p, b1, b2, vl) {
  if (V.dist(b1, b2) < 1) return null;
  const a = uzelNaBode(p, b1);
  const b = uzelNaBode(p, b2);
  if (a === b) return null;
  if (p.steny.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) return null;
  const w = Object.assign({ id: noveId('w'), a, b, typ: 'pricka', tl: 12.5, v: null, kota: {} }, vl || {});
  w.a = a; w.b = b;
  p.steny.push(w);
  normalizuj(p);
  return w;
}

/* Dá graf do pořádku: sloučí blízké uzly, rozdělí stěny v uzlech
   a kříženích, smaže nulové a zdvojené stěny a osiřelé objekty. */
function normalizuj(p) {
  const TOL = 0.6;
  // 1) sloučení blízkých uzlů
  const ids = Object.keys(p.uzly);
  const nahr = {};
  for (let i = 0; i < ids.length; i++) {
    if (nahr[ids[i]]) continue;
    for (let j = i + 1; j < ids.length; j++) {
      if (nahr[ids[j]]) continue;
      if (V.dist(p.uzly[ids[i]], p.uzly[ids[j]]) < TOL) nahr[ids[j]] = ids[i];
    }
  }
  if (Object.keys(nahr).length) {
    for (const w of p.steny) { if (nahr[w.a]) w.a = nahr[w.a]; if (nahr[w.b]) w.b = nahr[w.b]; }
    for (const k of p.koty) for (const kk of [k.a, k.b]) if (kk && kk.n && nahr[kk.n]) kk.n = nahr[kk.n];
    for (const id in nahr) delete p.uzly[id];
  }
  // 2) nulové a zdvojené stěny
  const videne = {};
  p.steny = p.steny.filter(w => {
    if (w.a === w.b || !p.uzly[w.a] || !p.uzly[w.b]) return false;
    if (V.dist(p.uzly[w.a], p.uzly[w.b]) < TOL) return false;
    const k = w.a < w.b ? w.a + '|' + w.b : w.b + '|' + w.a;
    if (videne[k]) {
      // otvory převést na ponechanou stěnu
      const keep = videne[k];
      for (const o of p.otvory) if (o.stena === w.id) {
        o.stena = keep.id;
        if (keep.a !== w.a) o.pos = V.dist(p.uzly[w.a], p.uzly[w.b]) - o.pos;
      }
      return false;
    }
    videne[k] = w;
    return true;
  });
  // 3) uzly ležící na stěnách
  for (let kolo = 0; kolo < 50; kolo++) {
    let zmena = false;
    for (const w of p.steny.slice()) {
      const A = p.uzly[w.a], B = p.uzly[w.b];
      for (const id in p.uzly) {
        if (id === w.a || id === w.b) continue;
        const pr = projekce(p.uzly[id], A, B);
        if (pr.d < TOL && pr.t > 1e-4 && pr.t < 1 - 1e-4) {
          if (p.steny.some(x => (x.a === w.a && x.b === id) || (x.b === w.a && x.a === id) || (x.a === id && x.b === w.b) || (x.b === id && x.a === w.b))) continue;
          rozdelStenu(p, w, p.uzly[id], id); zmena = true; break;
        }
      }
      if (zmena) break;
    }
    if (!zmena) break;
  }
  // 4) křížení
  for (let kolo = 0; kolo < 200; kolo++) {
    let zmena = false;
    outer:
    for (let i = 0; i < p.steny.length; i++) {
      const w = p.steny[i];
      for (let j = i + 1; j < p.steny.length; j++) {
        const x = p.steny[j];
        if (w.a === x.a || w.a === x.b || w.b === x.a || w.b === x.b) continue;
        const r = prusecikUsecek(p.uzly[w.a], p.uzly[w.b], p.uzly[x.a], p.uzly[x.b]);
        if (!r) continue;
        const m = rozdelStenu(p, w, r.p);
        rozdelStenu(p, x, r.p, m);
        zmena = true; break outer;
      }
    }
    if (!zmena) break;
  }
  uklid(p);
}

/* Smaže, co ztratilo oporu (uzly bez stěn, otvory bez stěny, kóty
   na smazané prvky) a otvory vrátí do mezí stěny. */
function uklid(p) {
  const pouzite = {};
  for (const w of p.steny) { pouzite[w.a] = 1; pouzite[w.b] = 1; }
  // uzel, na který odkazuje vlastní kóta, zůstane i bez stěn
  for (const id in p.uzly) if (!pouzite[id] && !p.koty.some(k => (k.a && k.a.n === id) || (k.b && k.b.n === id))) delete p.uzly[id];
  const steny = {};
  for (const w of p.steny) steny[w.id] = w;
  p.otvory = p.otvory.filter(o => {
    const w = steny[o.stena];
    if (!w) return false;
    const L = V.dist(p.uzly[w.a], p.uzly[w.b]);
    if (o.sirka > L - 2) o.sirka = Math.max(20, L - 2);
    o.pos = cl(o.pos, o.sirka / 2, L - o.sirka / 2);
    return o.sirka >= 20 && L > 22;
  });
  const otv = {}; for (const o of p.otvory) otv[o.id] = 1;
  const prv = {}; for (const e of p.prvky) prv[e.id] = 1;
  const kotvaOk = k => !k || (k.n ? !!p.uzly[k.n] : k.w ? !!steny[k.w] : k.o ? !!otv[k.o] : k.e ? !!prv[k.e] : true);
  p.koty = p.koty.filter(k => kotvaOk(k.a) && kotvaOk(k.b));
  for (const k in p.skryteKoty) if (!steny[k.split(':')[0]]) delete p.skryteKoty[k];
  p.rozvody = p.rozvody.filter(r => r.body.length >= 2);
}

/* Posun konce stěny „logicky“: posune se uzel i celá přímka stěn,
   která na něj kolmo navazuje – obdélníková místnost tak zůstane
   obdélníkem, jen se protáhne. */
function posunUzelLogicky(p, idUzlu, vek) {
  const L = V.len(vek);
  if (L < 1e-9) return;
  const v = V.mul(vek, 1 / L);
  const mnozina = new Set([idUzlu]);
  const fronta = [idUzlu];
  while (fronta.length) {
    const u = fronta.pop();
    for (const w of stenyUzlu(p, u)) {
      const d = V.norm(V.sub(p.uzly[w.b], p.uzly[w.a]));
      if (Math.abs(V.dot(d, v)) > 0.02) continue;   // jen stěny kolmé na posun
      const druhy = w.a === u ? w.b : w.a;
      if (!mnozina.has(druhy)) { mnozina.add(druhy); fronta.push(druhy); }
    }
  }
  for (const id of mnozina) { p.uzly[id].x += vek.x; p.uzly[id].y += vek.y; }
}

/* ============================================================
   Trasy rozvodů vedené stěnami
   Trasa se ukládá jako body, kterými má projít (`cesta` – prvek nebo volný
   bod), a skutečná čára (`body`) se z nich dopočítá: každý bod se napojí
   kolmo na osu nejbližší stěny a mezi napojeními se hledá nejkratší cesta
   po ose stěn (Dijkstra na grafu stěn). Posune-li se stěna nebo prvek,
   trasa se sama přepočítá a zůstane ve zdi.
   ============================================================ */
function napojeniNaStenu(G, bodP) {
  let nej = null;
  for (const id in G.st) {
    const g = G.st[id];
    const pr = projekce(bodP, g.A, g.B);
    if (!nej || pr.d < nej.d) nej = { id, s: pr.tc * g.len, bod: pr.p, d: pr.d };
  }
  return nej;
}
function trasaStenami(p, G, A, B) {
  const nA = napojeniNaStenu(G, A), nB = napojeniNaStenu(G, B);
  if (!nA || !nB) return [A, B];
  const soused = {};
  const hrana = (u, v, w) => { (soused[u] = soused[u] || []).push([v, w]); (soused[v] = soused[v] || []).push([u, w]); };
  const poloha = Object.assign({}, p.uzly, { TA: nA.bod, TB: nB.bod });
  for (const id in G.st) {
    const g = G.st[id], a = g.w.a, b = g.w.b;
    const vlozene = [];
    if (id === nA.id) vlozene.push(['TA', nA.s]);
    if (id === nB.id) vlozene.push(['TB', nB.s]);
    if (!vlozene.length) { hrana(a, b, g.len); continue; }
    vlozene.sort((x, y) => x[1] - y[1]);
    let pred = a, sPred = 0;
    for (const [u, sv] of vlozene) { hrana(pred, u, sv - sPred); pred = u; sPred = sv; }
    hrana(pred, b, g.len - sPred);
  }
  // Dijkstra (grafy pater jsou malé – stačí prosté hledání minima)
  const dist = { TA: 0 }, odkud = {}, hotovo = new Set();
  for (;;) {
    let u = null;
    for (const k in dist) if (!hotovo.has(k) && (u === null || dist[k] < dist[u])) u = k;
    if (u === null || u === 'TB') break;
    hotovo.add(u);
    for (const [v, w] of soused[u] || []) {
      const nd = dist[u] + w;
      if (dist[v] === undefined || nd < dist[v] - 1e-9) { dist[v] = nd; odkud[v] = u; }
    }
  }
  if (dist.TB === undefined) return [A, B];           // stěny nejsou propojené
  const uzly = [];
  for (let u = 'TB'; u !== undefined; u = odkud[u]) uzly.unshift(u);
  return [A].concat(uzly.map(u => poloha[u]), [B]);
}
function zjednodusTrasu(pts) {
  const out = [];
  for (const q of pts) {
    if (out.length && V.dist(out[out.length - 1], q) < 0.3) continue;
    if (out.length >= 2) {
      const a = out[out.length - 2], b = out[out.length - 1];
      if (Math.abs(V.cross(V.sub(b, a), V.sub(q, b))) < 1e-3 * V.dist(a, b) * V.dist(b, q) && V.dot(V.sub(b, a), V.sub(q, b)) > 0) { out[out.length - 1] = q; continue; }
    }
    out.push({ x: q.x, y: q.y });
  }
  return out;
}
function bodCesty(p, k) {
  if (k.e) { const e = p.prvky.find(x => x.id === k.e); if (e) { k.x = e.x; k.y = e.y; } }
  return { x: k.x, y: k.y };
}
function trasaZCesty(p, G, cesta) {
  const body = cesta.map(k => bodCesty(p, k));
  let out = [body[0]];
  for (let i = 0; i < body.length - 1; i++) out = out.concat(trasaStenami(p, G, body[i], body[i + 1]).slice(1));
  return zjednodusTrasu(out);
}
function prepocitejTrasy(p, G) {
  if (!Object.keys(G.st).length) return;
  for (const r of p.rozvody) if (r.auto && r.cesta && r.cesta.length >= 2) r.body = trasaZCesty(p, G, r.cesta);
}

/* ============================================================
   Geometrie patra: rohy stěn, místnosti, strany stěn
   ============================================================ */
function geometrie(p, patroIdx) {
  const G = { st: {}, inc: {}, rohy: {}, stupen: {}, mistnosti: [] };
  for (const w of p.steny) {
    const A = p.uzly[w.a], B = p.uzly[w.b];
    if (!A || !B) continue;
    const len = V.dist(A, B);
    if (len < 1e-6) continue;
    const d = V.norm(V.sub(B, A)), n = V.perp(d);
    const g = { w, A, B, d, n, len, t: w.tl, strana: {} };
    G.st[w.id] = g;
    (G.inc[w.a] = G.inc[w.a] || []).push({ g, u: d, t: w.tl, kon: 'a' });
    (G.inc[w.b] = G.inc[w.b] || []).push({ g, u: V.mul(d, -1), t: w.tl, kon: 'b' });
  }
  for (const id in G.inc) {
    const N = p.uzly[id], L = G.inc[id];
    for (const e of L) e.ang = Math.atan2(e.u.y, e.u.x);
    L.sort((a, b) => a.ang - b.ang);
    const rohy = [];
    if (L.length === 1) {
      const e = L[0], nu = V.perp(e.u);
      e.plus = V.add(N, V.mul(nu, e.t / 2));
      e.minus = V.sub(N, V.mul(nu, e.t / 2));
      rohy.push([e.minus, e.plus]);
    } else {
      for (let i = 0; i < L.length; i++) {
        const ei = L[i], ej = L[(i + 1) % L.length];
        const pi = V.add(N, V.mul(V.perp(ei.u), ei.t / 2));
        const pj = V.sub(N, V.mul(V.perp(ej.u), ej.t / 2));
        const c = prusecikPrimek(pi, ei.u, pj, ej.u);
        const lim = 4 * Math.max(ei.t, ej.t);
        const arr = (!c || V.dist(c, N) > lim) ? (V.dist(pi, pj) < 0.01 ? [pi] : [pi, pj]) : [c];
        ei.plus = arr[0];
        ej.minus = arr[arr.length - 1];
        rohy.push(arr);
      }
    }
    G.rohy[id] = rohy;
    G.stupen[id] = L.length;
  }
  for (const id in G.st) {
    const g = G.st[id];
    const ea = G.inc[g.w.a].find(e => e.g === g && e.kon === 'a');
    const eb = G.inc[g.w.b].find(e => e.g === g && e.kon === 'b');
    g.aL = ea.plus; g.aR = ea.minus; g.bL = eb.minus; g.bR = eb.plus;
    g.poly = [g.aL, g.bL, g.B, g.bR, g.aR, g.A];
  }
  // stěny (plochy grafu) – procházení s místností po levé ruce
  const navst = new Set();
  const plochy = [];
  for (const id in G.st) {
    for (const smer0 of [1, -1]) {
      const k0 = id + (smer0 > 0 ? '+' : '-');
      if (navst.has(k0)) continue;
      let g = G.st[id], s = smer0, kroky = 0, ok = true;
      const uzly = [], rohy = [], hrany = [];
      for (;;) {
        const k = g.w.id + (s > 0 ? '+' : '-');
        if (navst.has(k)) { if (k !== k0) ok = false; break; }
        navst.add(k);
        const from = s > 0 ? g.w.a : g.w.b, to = s > 0 ? g.w.b : g.w.a;
        uzly.push(p.uzly[from]);
        hrany.push({ g, strana: s > 0 ? 'L' : 'R' });
        const L = G.inc[to];
        const kk = L.findIndex(e => e.g === g && e.kon === (s > 0 ? 'b' : 'a'));
        const ni = (kk - 1 + L.length) % L.length;
        for (const r of G.rohy[to][ni]) rohy.push(r);
        const en = L[ni];
        g = en.g; s = en.kon === 'a' ? 1 : -1;
        if (++kroky > 20000) { ok = false; break; }
      }
      if (!ok) continue;
      plochy.push({ uzly, rohy, hrany, S: plochaPoly(uzly) });
    }
  }
  for (const f of plochy) {
    const vnitrni = f.S > 1 && f.uzly.length >= 3;
    const idx = vnitrni ? G.mistnosti.length : 'ven';
    for (const h of f.hrany) h.g.strana[h.strana] = idx;
    if (vnitrni) {
      const cista = Math.abs(plochaPoly(f.rohy));
      G.mistnosti.push({ uzly: f.uzly, rohy: f.rohy, hrany: f.hrany, plocha: cista, obvod: obvodPoly(f.rohy), plochaOsa: f.S });
    }
  }
  for (const id in G.st) {
    const g = G.st[id];
    g.venkovni = g.strana.L === 'ven' || g.strana.R === 'ven';
    g.kotaStrana = g.w.kota && g.w.kota.strana ? g.w.kota.strana
      : (g.strana.L === 'ven' && g.strana.R !== 'ven') ? 'L'
      : (g.strana.R === 'ven' && g.strana.L !== 'ven') ? 'R' : 'L';
  }
  // záznamy místností (názvy) → plochy; menší místnost má přednost
  const serazene = G.mistnosti.slice().sort((a, b) => a.plochaOsa - b.plochaOsa);
  for (const r of p.mistnosti) {
    const m = serazene.find(m => !m.zaznam && bodVPoly(r, m.uzly));
    if (m) m.zaznam = r;
  }
  for (const m of G.mistnosti) {
    m.popis = m.zaznam ? { x: m.zaznam.x, y: m.zaznam.y } : stredPopisku(m.rohy);
    m.klic = m.zaznam ? m.zaznam.id : 'auto:' + Math.round(m.popis.x) + ':' + Math.round(m.popis.y);
  }
  G.mistnosti.slice().sort((a, b) => (a.popis.y - b.popis.y) || (a.popis.x - b.popis.x))
    .forEach((m, i) => { m.cislo = (patroIdx + 1) + '.' + String(i + 1).padStart(2, '0'); });
  return G;
}

/* Bod na stěně: s = vzdálenost od uzlu A po ose, off = kolmo (+ = strana L). */
const bodSteny = (g, s, off) => ({ x: g.A.x + g.d.x * s + g.n.x * off, y: g.A.y + g.d.y * s + g.n.y * off });

function vyskaSteny(p, w) { return w.v || p.vyska; }

/* Kotvy vlastních kót: uzel, roh stěny, hrana otvoru, prvek nebo volný bod. */
function kotvaBod(p, G, k) {
  if (!k) return null;
  if (k.n) return p.uzly[k.n] || null;
  if (k.w) { const g = G.st[k.w]; return g ? g[k.c] : null; }
  if (k.o) {
    const o = p.otvory.find(x => x.id === k.o); if (!o) return null;
    const g = G.st[o.stena]; if (!g) return null;
    const s = o.pos + (k.e ? 1 : -1) * o.sirka / 2;
    return bodSteny(g, s, (k.s === 'R' ? -1 : 1) * g.t / 2);
  }
  if (k.e) { const e = p.prvky.find(x => x.id === k.e); return e ? { x: e.x, y: e.y } : null; }
  return { x: k.x, y: k.y };
}

function oblouk(c, r, a0, a1, n) {
  const pts = [];
  n = n || Math.max(6, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 16)));
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }); }
  return pts;
}

/* ============================================================
   Značky prvků a vybavení (lokální souřadnice, stěna je na −y)
   ============================================================ */
function transformace(x, y, rot) {
  const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
  return q => ({ x: x + q.x * c - q.y * s, y: y + q.x * s + q.y * c });
}
const bod = (x, y) => ({ x, y });
function obdel(x0, y0, x1, y1) { return [bod(x0, y0), bod(x1, y0), bod(x1, y1), bod(x0, y1)]; }
function elipsa(cx, cy, rx, ry, n) {
  const pts = []; n = n || 24;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push(bod(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry)); }
  return pts;
}

function tvaryPrvku(e) {
  const T = [];   // {pts, z, f, s, w}  f/s: 'b' = barva kategorie
  const c = (pts, st) => T.push(Object.assign({ pts, z: true, s: 'b', w: 1.3 }, st));
  const l = (pts, st) => T.push(Object.assign({ pts, z: false, s: 'b', w: 1.3 }, st));
  const t = (x, y, txt, vel) => T.push({ text: txt, x, y, vel: vel || 9 });
  const pulkruh = (cy, r, plna) => c(oblouk(bod(0, cy), r, 0, Math.PI, 12), plna ? { f: 'b' } : {});
  switch (e.typ) {
    case 'zasuvka': l([bod(0, 0), bod(0, 5)]); pulkruh(5, 7); break;
    case 'zasuvka2': l([bod(0, 0), bod(0, 5)]); pulkruh(5, 7); l(oblouk(bod(0, 5), 10, 0, Math.PI, 12)); break;
    case 'zasuvkaIP': l([bod(0, 0), bod(0, 5)]); pulkruh(5, 7, true); break;
    case 'zasuvka400':
      l([bod(0, 0), bod(0, 5)]); pulkruh(5, 7);
      for (const a of [Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75]) l([bod(Math.cos(a) * 7, 5 + Math.sin(a) * 7), bod(Math.cos(a) * 11, 5 + Math.sin(a) * 11)]);
      break;
    case 'vypinac': case 'vypinac2': case 'schodovy':
      l([bod(0, 0), bod(0, 5.5)]); c(elipsa(0, 9, 3.5, 3.5, 12));
      l([bod(2.5, 11.5), bod(9, 18), bod(12, 15)]);
      if (e.typ === 'vypinac2') l([bod(-2.5, 11.5), bod(-9, 18), bod(-12, 15)]);
      if (e.typ === 'schodovy') l([bod(-2.5, 6.5), bod(-9, 0), bod(-12, 3)]);
      break;
    case 'svetlo': c(elipsa(0, 0, 10, 10, 20)); l([bod(-7, -7), bod(7, 7)]); l([bod(-7, 7), bod(7, -7)]); break;
    case 'svetloS': c(oblouk(bod(0, 0), 10, 0, Math.PI, 12)); l([bod(-7, 0), bod(5, 8.5)]); l([bod(7, 0), bod(-5, 8.5)]); break;
    case 'krabice': l([bod(0, 0), bod(0, 3)]); c(elipsa(0, 7, 4, 4, 12), { f: 'b' }); break;
    case 'rozvadec': c(obdel(-20, 0, 20, 12)); c([bod(-20, 12), bod(20, 0), bod(20, 12)], { f: 'b' }); break;
    case 'data': l([bod(0, 0), bod(0, 4)]); c([bod(-7, 4), bod(7, 4), bod(0, 16)]); t(0, 10.5, 'D', 5.5); break;
    case 'tvz': l([bod(0, 0), bod(0, 3)]); c(elipsa(0, 11, 8, 8, 16)); t(0, 13.5, 'TV', 6.5); break;
    case 'wifi': c(elipsa(0, 0, 2.5, 2.5, 10), { f: 'b' }); for (const r of [6, 10]) l(oblouk(bod(0, 2), r, -Math.PI * 0.8, -Math.PI * 0.2, 8)); break;
    case 'zvonek': c(obdel(-6, 0, 6, 16)); c(elipsa(0, 11, 2.5, 2.5, 10), { f: 'b' }); l([bod(-3, 4), bod(3, 4)]); break;
    case 'termostat': l([bod(0, 0), bod(0, 3)]); c(elipsa(0, 10, 7, 7, 16)); t(0, 13.2, 'T', 9); break;
    case 'zaluzie': c(obdel(-6, 1, 6, 15)); for (const y of [5, 8, 11]) l([bod(-4, y), bod(4, y)], { w: 0.9 }); break;
    case 'pohyb': l([bod(0, 0), bod(0, 3)]); c([bod(0, 3), bod(-9, 16), bod(9, 16)]); c(elipsa(0, 11, 2, 2, 8), { f: 'b' }); break;
    case 'vyvod': l([bod(0, 0), bod(0, 14)], { w: 1.8 }); c([bod(-4, 10), bod(4, 10), bod(0, 17)], { f: 'b' }); break;
    case 'rozdelovac': c(obdel(-35, 0, 35, 12)); for (let x = -28; x <= 28; x += 8) l([bod(x, 2), bod(x, 10)], { w: 1 }); break;
    case 'digestorV': l([bod(0, 0), bod(0, 4)]); c(elipsa(0, 11, 7, 7, 16)); l([bod(-5, 16), bod(5, 6)]); break;
    case 'vztJednotka': c(obdel(-30, 0, 30, 45)); l([bod(-30, 0), bod(30, 45)]); l([bod(-30, 45), bod(30, 0)]); break;
    case 'hlasic': c(elipsa(0, 0, 9, 9, 16)); t(0, 3.2, 'S', 9); break;
    case 'vytokSV': case 'vytokTV': l([bod(0, 0), bod(0, 5)], { w: 2 }); c(elipsa(0, 9, 4.5, 4.5, 12), { f: 'b' }); break;
    case 'uzaver': c([bod(-8, 4), bod(-8, 14), bod(8, 4), bod(8, 14)], { f: 'b', w: 1 }); break;
    case 'vodomer': l([bod(0, 0), bod(0, 3)]); c(elipsa(0, 11, 8, 8, 16)); t(0, 14.5, 'V', 9); break;
    case 'odpadP': l([bod(0, 0), bod(0, 4)], { w: 2.4 }); c(elipsa(0, 10, 6, 6, 14), { w: 2 }); break;
    case 'vpust': c(obdel(-10, -10, 10, 10)); l([bod(-10, -10), bod(10, 10)]); l([bod(-10, 10), bod(10, -10)]); break;
    case 'stoupacka': c(elipsa(0, 0, 11, 11, 20), { w: 2 }); c(elipsa(0, 0, 6, 6, 14), { f: 'b' }); break;
    case 'plynU': c([bod(-8, 4), bod(-8, 14), bod(8, 4), bod(8, 14)], { f: 'b', w: 1 }); break;
    case 'plynomer': c(obdel(-15, 0, 15, 20)); t(0, 14, 'G', 11); break;
    case 'radiator': {
      const L = e.delka || 80;
      c(obdel(-L / 2, 2, L / 2, 12));
      for (let x = -L / 2 + 6; x < L / 2 - 2; x += 6) l([bod(x, 2), bod(x, 12)], { w: 0.8 });
      break;
    }
    case 'kotel': c(obdel(-22, 0, 22, 40)); t(0, 26, 'K', 16); break;
    case 'zasobnik': c(elipsa(0, 27, 25, 25, 28)); t(0, 32, 'TV', 13); break;
    case 'rekuperace': c(obdel(-10, -10, 10, 10)); c(elipsa(0, 0, 6, 6, 14)); l([bod(-10, -10), bod(10, 10)]); break;
    default: c(elipsa(0, 0, 8, 8, 12));
  }
  return T;
}

function tvaryNabytku(n) {
  const T = [];
  const w = n.w, h = n.h, x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2;
  const c = (pts, st) => T.push(Object.assign({ pts, z: true }, st));
  const l = (pts, st) => T.push(Object.assign({ pts, z: false }, st));
  const t = (x, y, txt, vel) => T.push({ text: txt, x, y, vel });
  const zakl = () => c(obdel(x0, y0, x1, y1), { f: 'pruhl', hlavni: true });
  switch (n.typ) {
    case 'postel2': case 'postel1': {
      zakl();
      const pol = n.typ === 'postel2' ? 2 : 1, pw = (w - 12 - (pol - 1) * 6) / pol;
      for (let i = 0; i < pol; i++) c(obdel(x0 + 6 + i * (pw + 6), y0 + 6, x0 + 6 + i * (pw + 6) + pw, y0 + 32), { r: 1 });
      l([bod(x0, y0 + 45), bod(x1, y0 + 45)]);
      l([bod(x0, y0 + 45), bod(x0 + Math.min(40, w * 0.3), y0 + 75)]);
      break;
    }
    case 'gauc': case 'kreslo':
      zakl();
      c(obdel(x0, y0, x1, y0 + 22));
      c(obdel(x0, y0 + 22, x0 + 16, y1)); c(obdel(x1 - 16, y0 + 22, x1, y1));
      if (n.typ === 'gauc') for (let i = 1; i < 3; i++) l([bod(x0 + 16 + (w - 32) * i / 3, y0 + 22), bod(x0 + 16 + (w - 32) * i / 3, y1)]);
      break;
    case 'stul': case 'psaci': zakl(); if (n.typ === 'stul') l(obdel(x0 + 4, y0 + 4, x1 - 4, y1 - 4).concat([bod(x0 + 4, y0 + 4)]), { d: [3, 3] }); break;
    case 'stulK': c(elipsa(0, 0, w / 2, h / 2, 32), { f: 'pruhl', hlavni: true }); break;
    case 'zidle': zakl(); c(obdel(x0, y0, x1, y0 + 8)); break;
    case 'skrin': zakl(); l([bod(x0, y0 + h * 0.5), bod(x1, y0 + h * 0.5)], { d: [4, 3] }); l([bod(x0, y1), bod(x1, y0)]); break;
    case 'komoda': zakl(); l([bod(x0 + 4, y1 - 4), bod(x1 - 4, y1 - 4)]); break;
    case 'linka': zakl(); l([bod(x0, y1 - 4), bod(x1, y1 - 4)]); for (let x = x0 + 60; x < x1 - 5; x += 60) l([bod(x, y0), bod(x, y1 - 4)], { d: [3, 3] }); break;
    case 'sporak': zakl(); for (const [cx, cy, r] of [[-w / 4, -h / 4, 9], [w / 4, -h / 4, 7], [-w / 4, h / 4, 7], [w / 4, h / 4, 9]]) c(elipsa(cx, cy, r, r, 14)); break;
    case 'drez': zakl(); c(obdel(x0 + 8, y0 + 12, x1 - 8, y1 - 8), { r: 1 }); c(elipsa(0, (y0 + y1) / 2 + 2, 2.5, 2.5, 10)); l([bod(0, y0 + 3), bod(0, y0 + 12)]); break;
    case 'lednice': zakl(); l([bod(x0, y1 - 6), bod(x1, y1 - 6)]); t(0, 6, 'LED', 12); break;
    case 'mycka': zakl(); t(0, 5, 'MM', 12); break;
    case 'wc':
      c(obdel(x0, y0, x1, y0 + 18), { f: 'pruhl', hlavni: true });
      c(elipsa(0, y0 + 18 + (h - 18) / 2, w / 2 - 2, (h - 18) / 2, 24), { f: 'pruhl' });
      break;
    case 'umyvadlo': c(obdel(x0, y0, x1, y1), { f: 'pruhl', hlavni: true, d: [3, 2] }); c(elipsa(0, 2, w / 2 - 6, h / 2 - 7, 24)); c(elipsa(0, y0 + 6, 2.5, 2.5, 10)); break;
    case 'vana': zakl(); c(obdel(x0 + 6, y0 + 6, x1 - 6, y1 - 6)); c(elipsa(x0 + 20, 0, 3, 3, 10)); break;
    case 'sprcha': zakl(); l([bod(x0, y0), bod(x1, y1)], { d: [3, 3] }); l([bod(x0, y1), bod(x1, y0)], { d: [3, 3] }); c(elipsa(0, 0, 4, 4, 12)); break;
    case 'pracka': zakl(); c(elipsa(0, 4, w * 0.3, w * 0.3, 24)); break;
    case 'schody': {
      zakl();
      const nst = Math.max(2, Math.round(h / 28));
      for (let i = 1; i < nst; i++) l([bod(x0, y0 + h * i / nst), bod(x1, y0 + h * i / nst)], { w: 0.8 });
      l([bod(0, y1 - 8), bod(0, y0 + 10)], { w: 1.2 });
      c([bod(-6, y0 + 22), bod(0, y0 + 10), bod(6, y0 + 22)], { f: 's' });
      c(elipsa(0, y1 - 8, 3, 3, 10), { f: 's' });
      break;
    }
    case 'zidleK': c(elipsa(0, 0, w / 2, h / 2, 20), { f: 'pruhl', hlavni: true }); c(oblouk(bod(0, 0), w / 2, Math.PI * 1.15, Math.PI * 1.85, 10)); break;
    case 'postelD': zakl(); c(obdel(x0 + 5, y0 + 5, x1 - 5, y0 + 27), { r: 1 }); break;
    case 'gaucL': c([bod(x0, y0), bod(x1, y0), bod(x1, y0 + 95), bod(x0 + 95, y0 + 95), bod(x0 + 95, y1), bod(x0, y1)], { f: 'pruhl', hlavni: true });
      l([bod(x1, y0 + 22), bod(x0 + 22, y0 + 22), bod(x0 + 22, y1)]); l([bod(x0 + 95, y0 + 22), bod(x0 + 95, y0 + 95), bod(x0 + 22, y0 + 95)]); break;
    case 'konfer': zakl(); break;
    case 'regal': zakl(); for (let x = x0 + 33; x < x1 - 5; x += 33) l([bod(x, y0), bod(x, y1)]); break;
    case 'klavir': zakl(); l([bod(x0 + 8, y1 - 16), bod(x1 - 8, y1 - 16)]); for (let x = x0 + 14; x < x1 - 8; x += 8) l([bod(x, y1 - 16), bod(x, y1 - 2)], { w: 0.5 }); break;
    case 'ostruvek': zakl(); l(obdel(x0 + 6, y0 + 6, x1 - 6, y1 - 6).concat([bod(x0 + 6, y0 + 6)])); break;
    case 'trouba': zakl(); l([bod(x0, y1 - 5), bod(x1, y1 - 5)]); t(0, 6, 'TR', 12); break;
    case 'bar': c(elipsa(0, 0, w / 2, h / 2, 18), { f: 'pruhl', hlavni: true }); break;
    case 'umyvadlo2': c(obdel(x0, y0, x1, y1), { f: 'pruhl', hlavni: true, d: [3, 2] }); for (const s of [-1, 1]) { c(elipsa(s * w / 4, 2, w / 4 - 6, h / 2 - 7, 20)); c(elipsa(s * w / 4, y0 + 6, 2.5, 2.5, 10)); } break;
    case 'bidet': c(elipsa(0, 0, w / 2, h / 2, 24), { f: 'pruhl', hlavni: true }); c(elipsa(0, 3, w / 2 - 6, h / 2 - 9, 20)); break;
    case 'susicka': zakl(); c(elipsa(0, 4, w * 0.3, w * 0.3, 24)); t(0, 9, 'S', 14); break;
    case 'schodyL': {
      const s = Math.min(w, h) / 2;
      c([bod(x0, y0), bod(x1, y0), bod(x1, y0 + s), bod(x0 + s, y0 + s), bod(x0 + s, y1), bod(x0, y1)], { f: 'pruhl', hlavni: true });
      for (let y = y0 + s; y < y1 - 5; y += 28) l([bod(x0, y), bod(x0 + s, y)], { w: 0.8 });
      for (let x = x0 + s; x < x1 - 5; x += 28) l([bod(x, y0), bod(x, y0 + s)], { w: 0.8 });
      l([bod(x0, y0), bod(x0 + s, y0 + s)], { w: 0.8 });
      l([bod(x0 + s / 2, y1 - 8), bod(x0 + s / 2, y0 + s / 2), bod(x1 - 10, y0 + s / 2)], { w: 1.2 });
      c([bod(x1 - 22, y0 + s / 2 - 6), bod(x1 - 10, y0 + s / 2), bod(x1 - 22, y0 + s / 2 + 6)], { f: 's' });
      break;
    }
    case 'krb': zakl(); c(obdel(x0 + 8, y0 + 12, x1 - 8, y1 - 5)); l([bod(-6, y1 - 9), bod(0, y0 + 16), bod(6, y1 - 9)]); break;
    case 'auto': c([bod(x0 + 14, y0), bod(x1 - 14, y0), bod(x1, y0 + 30), bod(x1, y1 - 20), bod(x1 - 14, y1), bod(x0 + 14, y1), bod(x0, y1 - 20), bod(x0, y0 + 30)], { f: 'pruhl', hlavni: true });
      c([bod(x0 + 16, y0 + h * 0.32), bod(x1 - 16, y0 + h * 0.32), bod(x1 - 24, y0 + h * 0.44), bod(x0 + 24, y0 + h * 0.44)]); c([bod(x0 + 24, y1 - h * 0.24), bod(x1 - 24, y1 - h * 0.24), bod(x1 - 18, y1 - h * 0.15), bod(x0 + 18, y1 - h * 0.15)]); break;
    case 'komin': zakl(); c(obdel(x0 + 7, y0 + 7, x1 - 7, y1 - 7)); l([bod(x0 + 7, y1 - 7), bod(x1 - 7, y0 + 7)]); break;
    case 'sloup': c(obdel(x0, y0, x1, y1), { f: 'zed_nos', hlavni: true }); l([bod(x0, y1), bod(x1, y0)]); break;
    default: zakl();
  }
  return T;
}


const api = {
  V, prusecikPrimek, prusecikUsecek, projekce, plochaPoly, obvodPoly, bodVPoly, stredPopisku, orizni, zaokr, cl, esc, citacId, noveId, TYPY_STEN, PRESETY_TL, TYPY_OTVORU, SIRKY_DVERI, TYPY_ROZVODU, SKUPINY_ROZVODU, PRVKY, KAT_PRVKU, NABYTEK, SKUPINY_NABYTKU, PODLAHY, BARVY_PODLAH, novePatro, novyProjekt, fmtCislo, parseCislo, fmtM2, fmtM, stupen, stenyUzlu, stenaDle, novyUzel, rozdelStenu, uzelNaBode, pridejStenu, normalizuj, uklid, posunUzelLogicky, napojeniNaStenu, trasaStenami, zjednodusTrasu, bodCesty, trasaZCesty, prepocitejTrasy, geometrie, bodSteny, vyskaSteny, kotvaBod, oblouk, transformace, bod, obdel, elipsa, tvaryPrvku, tvaryNabytku,
};
if (typeof module !== 'undefined') module.exports = api;
else window.PUDJADRO = api;
})();
