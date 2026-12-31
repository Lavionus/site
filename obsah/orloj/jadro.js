/* ============================================================
   orloj/jadro.js – výpočty Staroměstského orloje (ORLOJ), bez DOM.

   Číselník je stereografický průmět oblohy ze severního pólu na rovinu rovníku. Bod s deklinací δ a hodinovým
   úhlem H leží ve vzdálenosti tg(45° + δ/2) od středu (rovník = 1), H = 0 (jih, poledne) je nahoře a roste
   ve směru hodin. Obratník Raka je proto vnější kružnice, obratník Kozoroha vnitřní.

   Dva režimy chodu:
     'stroj' – jako skutečný orloj: ručka se otáčí rovnoměrně podle SEČ, zvířetník podle středního hvězdného času,
               Slunce je v průsečíku ručky s ekliptikou, Měsíc obíhá rovnoměrně
     'nebe'  – skutečné polohy Slunce a Měsíce nad Prahou (Meeus, zkrácené řady; Slunce ~0,01°, Měsíc ~0,2°)
   Test: node _test/orloj_test.js
   ============================================================ */
(function (koren) {
'use strict';
const RAD = Math.PI / 180, DEN = 86400000;
const SIRKA = 50.087, DELKA = 14.4207, OBZOR_SKUTECNY = -0.833;
const sin = x => Math.sin(x * RAD), cos = x => Math.cos(x * RAD), tan = x => Math.tan(x * RAD);
const atan2 = (y, x) => Math.atan2(y, x) / RAD, asin = x => Math.asin(Math.max(-1, Math.min(1, x))) / RAD, acos = x => Math.acos(Math.max(-1, Math.min(1, x))) / RAD;
const n360 = x => ((x % 360) + 360) % 360, n180 = x => n360(x + 180) - 180, n24 = x => ((x % 24) + 24) % 24;

/* ---------- občanský čas v Praze (včetně historického letního času) ---------- */
const format = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Prague', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
function utc(r, m, d, h = 0, min = 0, s = 0) { const x = new Date(0); x.setUTCFullYear(r, m - 1, d); x.setUTCHours(h, min, s, 0); return x.getTime(); }
function praha(ms) {
  const c = {}; for (const p of format.formatToParts(ms)) if (p.type !== 'literal') c[p.type] = +p.value;
  const posun = (utc(c.year, c.month, c.day, c.hour, c.minute, c.second) - Math.floor(ms / 1000) * 1000) / 60000;   // minuty; před rokem 1891 místní čas +57:44
  return { r: c.year, m: c.month, d: c.day, h: c.hour, min: c.minute, s: c.second, posun };
}
function zPrahy(r, m, d, h = 0, min = 0, s = 0) {
  const cil = utc(r, m, d, h, min, s); let ms = cil - 3600000;
  for (let i = 0; i < 3; i++) ms = cil - praha(ms).posun * 60000;
  return ms;
}
const denTydne = p => new Date(utc(p.r, p.m, p.d)).getUTCDay();
const prestupny = r => (r % 4 === 0 && r % 100 !== 0) || r % 400 === 0;
const denRoku = p => Math.round((utc(p.r, p.m, p.d) - utc(p.r, 1, 1)) / DEN);     // 0 = 1. leden

/* ---------- nebe ---------- */
const jd = ms => ms / DEN + 2440587.5;
const stoleti = ms => (jd(ms) + 69 / 86400 - 2451545) / 36525;
const sklon = T => 23.4392911 - 0.0130042 * T;
const stredniSlunce = T => n360(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
const stredniElongace = T => n360(297.8501921 + 445267.1114034 * T - 0.0018819 * T * T);
function slunce(T) {
  const M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T;
  const C = (1.914602 - 0.004817 * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  return n360(stredniSlunce(T) + C - 0.00569 - 0.00478 * sin(125.04 - 1934.136 * T));
}
/* hlavní členy délky Měsíce: [D, M, M', F, 1e-6 °] */
const MESIC = [[0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],[0,1,0,0,-185116],[0,0,0,2,-114332],[2,0,-2,0,58793],[2,-1,-1,0,57066],[2,0,1,0,53322],[2,-1,0,0,45758],
  [0,1,-1,0,-40923],[1,0,0,0,-34720],[0,1,1,0,-30383],[2,0,0,-2,15327],[0,0,1,2,-12528],[0,0,1,-2,10980],[4,0,-1,0,10675],[0,0,3,0,10034],[4,0,-2,0,8548],[2,1,-1,0,-7888],[2,1,0,0,-6766],[1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036]];
function mesic(T) {
  const L = 218.3164477 + 481267.88123421 * T, D = stredniElongace(T), M = 357.5291092 + 35999.0502909 * T, m = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
  let s = 0; for (const [d, a, b, f, k] of MESIC) s += k * sin(d * D + a * M + b * m + f * F);
  return n360(L + s / 1e6 - 0.00478 * sin(125.04 - 1934.136 * T));
}
const hvezdnyCas = ms => n360(280.46061837 + 360.98564736629 * (jd(ms) - 2451545) + DELKA);   // místní, ve stupních

/* bod ekliptiky */
const rektascenze = (lam, e) => n360(atan2(sin(lam) * cos(e), cos(lam)));
const deklinace = (lam, e) => asin(sin(lam) * sin(e));
const delkaZRa = (ra, e) => n360(atan2(sin(ra), cos(ra) * cos(e)));               // ekliptikální délka bodu ekliptiky s danou rektascenzí

/* ---------- průmět ---------- */
const polomer = dekl => tan(45 + dekl / 2);
const bod = (H, dekl) => { const r = polomer(dekl); return [r * sin(H), -r * cos(H)]; };
/* kružnice výšky h nad obzorem: střed (nahoru kladně) a poloměr; h = −90…90, sirka > 0 */
const kruhVysky = (h, sirka) => ({ stred: cos(sirka) / (sin(h) - sin(sirka)), r: cos(h) / Math.abs(sin(h) - sin(sirka)) });
const vyska = (H, dekl, sirka) => asin(sin(sirka) * sin(dekl) + cos(sirka) * cos(dekl) * cos(H));
/* hodinový úhel západu (0…180) */
const zapad = (dekl, sirka, h = 0) => acos((sin(h) - sin(sirka) * sin(dekl)) / (cos(sirka) * cos(dekl)));
/* průmět bodu s ekliptikální délkou a šířkou při hvězdném čase 0 */
function bodZverokruhu(lam, beta, e) {
  const x = cos(beta) * cos(lam), y = cos(beta) * sin(lam) * cos(e) - sin(beta) * sin(e), z = cos(beta) * sin(lam) * sin(e) + sin(beta) * cos(e);
  return bod(-atan2(y, x), asin(z));
}

/* ---------- co orloj ukazuje ---------- */
const ZNAMENI = ['Beran', 'Býk', 'Blíženci', 'Rak', 'Lev', 'Panna', 'Váhy', 'Štír', 'Střelec', 'Kozoroh', 'Vodnář', 'Ryby'];
const PLANETY = ['Saturn', 'Jupiter', 'Mars', 'Slunce', 'Venuše', 'Merkur', 'Měsíc'];      // chaldejské pořadí
const VLADCE_DNE = [3, 6, 2, 5, 1, 4, 0];                                                  // neděle … sobota
const FAZE = ['Nov', 'Dorůstající srpek', 'První čtvrt', 'Dorůstající Měsíc', 'Úplněk', 'Couvající Měsíc', 'Poslední čtvrt', 'Ubývající srpek'];
const SYNODICKY = 29.530589;
const jmenoFaze = el => FAZE[Math.floor(n360(el + 22.5) / 45)];

function stav(ms, volby = {}) {
  const sirka = volby.sirka ?? SIRKA, chod = volby.chod || 'stroj', T = stoleti(ms), e = sklon(T), p = praha(ms);
  const sec = n24((ms % DEN) / 3600000 + 1);                                               // SEČ v hodinách
  let Hs, LST, Hm, lamS, lamM, el;
  if (chod === 'nebe') {
    LST = hvezdnyCas(ms); lamS = slunce(T); lamM = mesic(T); el = n360(lamM - lamS);
    Hs = n360(LST - rektascenze(lamS, e)); Hm = n360(LST - rektascenze(lamM, e));
  } else {
    const L = stredniSlunce(T); el = stredniElongace(T);
    Hs = n360((sec - 12) * 15); LST = n360(Hs + L); Hm = n360(Hs - el);
    lamS = delkaZRa(L, e); lamM = delkaZRa(L + el, e);
  }
  return { ms, praha: p, sec, chod, sirka, e, Hs, LST, Hm, lamS, lamM, el, ...odecti({ Hs, LST, Hm, lamS, lamM, el, e, sirka, tyden: denTydne(p) }) };
}
/* odečet z poloh ruček – totéž, co by člověk vyčetl z číselníku */
function odecti({ Hs, LST, Hm, lamS, lamM, el, e, sirka, tyden }) {
  const dS = deklinace(lamS, e), dM = deklinace(lamM, e), H0 = zapad(dS, sirka), vS = vyska(Hs, dS, sirka), vM = vyska(Hm, dM, sirka), h = n180(Hs);
  const cesky = n24((Hs - H0) / 15), den = vS >= 0;
  let planetni = null;
  if (den && H0 > 0) { const k = Math.min(11, Math.max(0, Math.floor((h + H0) / (2 * H0) * 12))); planetni = { hodina: k + 1, planeta: PLANETY[(VLADCE_DNE[tyden] + k) % 7], delka: H0 / 180 * 24 / 12 * 60 }; }
  const pas = den ? 'den' : vS > -18 ? (h < 0 ? 'svitani' : 'soumrak') : 'noc';
  return {
    dS, dM, H0, vyskaS: vS, vyskaM: vM, rimsky: n24(Hs / 15 + 12), cesky, hvezdny: LST / 15, planetni, pas,
    vychodCiselnik: 12 - H0 / 15, zapadCiselnik: 12 + H0 / 15,
    znameniS: Math.floor(lamS / 30) % 12, stupenS: Math.floor(lamS % 30), znameniM: Math.floor(lamM / 30) % 12, stupenM: Math.floor(lamM % 30),
    faze: jmenoFaze(el), osvetleni: (1 - cos(el)) / 2, stari: el / 360 * SYNODICKY, dorusta: el < 180
  };
}
/* skutečný východ, poledne a západ Slunce pro pražský den (ms UTC, nebo null) */
function sluncePraha(ms, sirka = SIRKA) {
  const p = praha(ms), poledne = zPrahy(p.r, p.m, p.d, 12);
  const najdi = strana => {
    let t = poledne;
    for (let i = 0; i < 6; i++) {
      const T = stoleti(t), e = sklon(T), l = slunce(T), d = deklinace(l, e), k = (sin(OBZOR_SKUTECNY) - sin(sirka) * sin(d)) / (cos(sirka) * cos(d));
      if (strana && Math.abs(k) > 1) return null;
      t += n180((strana ? strana * acos(k) : 0) - n180(hvezdnyCas(t) - rektascenze(l, e))) / 360 * DEN;
    }
    return t;
  };
  return { vychod: najdi(-1), poledne: najdi(0), zapad: najdi(1) };
}
/* nejbližší okamžik (dopředu), kdy je na pražských hodinách celá hodina */
const dalsiHodina = ms => Math.floor(ms / 3600000) * 3600000 + 3600000;

/* ---------- stroj: společný pastorek a tři kola ---------- */
const KOLA = { zverokruh: 365, slunce: 366, mesic: 379 };
const SKUTECNY_ROK = 365.24219;
/* zvířetník se za 365 dní otočí 366×; Měsíc 366/379 otáčky za den → „měsíc“ mezi novy 379/13 dne */
const chybaStroje = () => ({ mesicStroje: KOLA.mesic / (KOLA.mesic - KOLA.slunce), mesicSkutecny: SYNODICKY, rokStroje: KOLA.zverokruh / (KOLA.slunce - KOLA.zverokruh), rokSkutecny: SKUTECNY_ROK });

/* posun času tažením: sluneční ručka o dH stupňů, zvířetník o dL stupňů (rok), kalendář o dny */
const posunRuckou = (ms, dH) => ms + dH / 360 * DEN;
const posunZverokruhem = (ms, dL) => ms + Math.round(dL / 360.98564736629 * 366.2422) * DEN;

const cas = (h, vteriny) => { const c = Math.floor(n24(h) * (vteriny ? 3600 : 60) + 1e-6), d = x => String(x).padStart(2, '0'); return vteriny ? `${Math.floor(c / 3600)}:${d(Math.floor(c / 60) % 60)}:${d(c % 60)}` : `${Math.floor(c / 60) % 24}:${d(c % 60)}`; };

/* ---------- kvíz ---------- */
const OTAZKY = ['sec', 'cesky', 'znameni', 'faze', 'pas'];
const PASY = { den: 'Den – Slunce je nad obzorem', svitani: 'Svítání (Aurora)', soumrak: 'Soumrak (Crepusculum)', noc: 'Noc' };
function otazka(druh, s, nahoda = Math.random) {
  const ruzne = (sprav, dalsi) => { const o = [sprav]; for (let i = 0; o.length < 4 && i < 400; i++) { const x = dalsi(); if (!o.includes(x)) o.push(x); } for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(nahoda() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return { druh, moznosti: o, spravne: o.indexOf(sprav) }; };
  const jine = (pole, i) => () => pole[(i + 1 + Math.floor(nahoda() * (pole.length - 1))) % pole.length];
  if (druh === 'sec') { const h = Math.round(s.rimsky * 2) / 2 % 24; return ruzne(cas(h), () => cas(h + [12, 1, -1, 2, -2, 6, -6, 13, 11][Math.floor(nahoda() * 9)])); }
  if (druh === 'cesky') { const h = Math.floor(s.cesky) || 24; return ruzne(h, () => { const x = n24(h + [1, -1, 2, -2, 12, 3, -3, 6][Math.floor(nahoda() * 8)]); return x || 24; }); }
  if (druh === 'znameni') return ruzne(ZNAMENI[s.znameniS], jine(ZNAMENI, s.znameniS));
  if (druh === 'faze') { const f = ['Nov', 'První čtvrt', 'Úplněk', 'Poslední čtvrt'], i = Math.floor(n360(s.el + 45) / 90); return ruzne(f[i], jine(f, i)); }
  return ruzne(PASY[s.pas], jine(Object.values(PASY), Object.keys(PASY).indexOf(s.pas)));
}
/* okamžik vhodný pro otázku: jednoznačný (daleko od hranice znamení, fáze, obzoru, půlhodiny i české hodiny) */
function okamzikKvizu(druh, nahoda = Math.random) {
  for (let i = 0; i < 2000; i++) {
    const ms = zPrahy(2020 + Math.floor(nahoda() * 12), 1, 1) + Math.floor(nahoda() * 365 * 48) * 1800000, s = stav(ms), st = s.lamS % 30, f = n360(s.el + 45) % 90, c = s.cesky % 1;
    if (druh === 'znameni' && (st < 5 || st > 25)) continue;
    if (druh === 'faze' && Math.abs(f - 45) > 12) continue;
    if (druh === 'cesky' && (c < .25 || c > .75)) continue;
    if (druh === 'pas' && (Math.abs(s.vyskaS) < 4 || Math.abs(s.vyskaS + 18) < 4 || (s.pas === 'den' && nahoda() < .6))) continue;
    return ms;
  }
  return zPrahy(2024, 6, 1, 12);
}

const api = { RAD, DEN, SIRKA, DELKA, n360, n180, n24, praha, zPrahy, denTydne, prestupny, denRoku, stoleti, sklon, slunce, mesic, hvezdnyCas, rektascenze, deklinace, delkaZRa, polomer, bod, kruhVysky, vyska, zapad, bodZverokruhu,
  ZNAMENI, PLANETY, FAZE, PASY, OTAZKY, KOLA, stav, odecti, sluncePraha, dalsiHodina, chybaStroje, posunRuckou, posunZverokruhem, cas, otazka, okamzikKvizu };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else koren.ORLOJ = api;
})(typeof window !== 'undefined' ? window : globalThis);
