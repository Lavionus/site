/* posta_po_mori/denik.js – celá cesta láhve (řeka + moře) a lodní deník k ní (window.POSTA_DENIK), bez DOM.
   Zápis = {den, druh: 'udalost'|'fakt'|'ticho', n: nadpis, t: text, p: {doplnění}}; texty jsou česky a překládá je až ui.js. */
(function (G) {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports, J = uzel ? require('./jadro.js') : G.POSTA, T = uzel ? require('./texty.js') : G.POSTA_TEXTY, REKA_DEN = 60;   // km za den, asi 0,7 m/s
/** Řeka po dnech: {lon[], lat[], dni, mesta: [[den, jméno]…]}. */
function reka(id) {
  const R = T.REKY[id]; if (!R) return null; const b = R.b, D = [0]; for (let i = 1; i < b.length; i++) D.push(D[i - 1] + J.km(b[i - 1][0], b[i - 1][1], b[i][0], b[i][1])); const cel = D[D.length - 1], dni = Math.round(R.km / REKA_DEN), lon = [], lat = [];
  for (let d = 0; d <= dni; d++) { const k = cel * d / dni; let i = 1; while (i < b.length - 1 && D[i] < k) i++; const f = (k - D[i - 1]) / (D[i] - D[i - 1]); lon.push(b[i - 1][0] + (b[i][0] - b[i - 1][0]) * f); lat.push(b[i - 1][1] + (b[i][1] - b[i - 1][1]) * f); }
  return { lon, lat, dni, km: R.km, R, mesta: b.map((q, i) => [Math.round(dni * D[i] / cel * 10) / 10, q[2]]).filter(q => q[1]) };
}
/** Celá plavba láhve L (viz jadro.cista) i s úsekem po řece. */
function cesta(L) {
  const r = L.reka ? reka(L.reka) : null, dat = J.zDne(L.datum), rd = r ? r.dni : 0, z = r ? [r.lon[rd], r.lat[rd]] : [L.lon, L.lat], P = J.plavba({ lon: z[0], lat: z[1], den: J.denRoku(J.plusDni(dat, rd)), cislo: L.cislo, zatez: L.zatez });
  if (r) { P.lon = r.lon.slice(0, rd).concat(P.lon); P.lat = r.lat.slice(0, rd).concat(P.lat); P.dni += rd; P.km += r.km; } P.reka = rd; P.den = J.denRoku(dat); P.r = r; return P;
}
const v = (x, [a, b, c, d]) => x[0] >= a && x[0] <= c && x[1] >= b && x[1] <= d;
/** husty = zápis každých pár dní (láhev, která pluje doopravdy); jinak tolik zápisů, aby se daly při přehrávání přečíst. */
function sestav(P, L, husty = false) {
  const Z = [], nah = J.rng(L.cislo ^ 0x5bd1e995), n = P.lon.length - 1, M = J.data.M, rd = P.reka, mel = new Set(), blizko = (d, o) => Z.some(z => Math.abs(z.den - d) < o), pis = (den, druh, nn, t, p = {}) => Z.push({ den: Math.min(den, P.dni), druh, n: nn, t, p }), jm = x => ({ cs: x[2], en: x[3] || x[2] });
  const DEN = []; for (let i = 1; i <= n; i++) DEN[i] = J.km(P.lon[i - 1], P.lat[i - 1], P.lon[i], P.lat[i]);
  if (P.r) { pis(0, 'udalost', 'Z mostu do řeky', 'Šplouch. Pár kachen se šlo podívat a zase odplulo.'); const U = T.UREKY.slice(); for (const [d, m] of P.r.mesta.slice(0, -1)) if (d > 0) pis(d, 'udalost', { cs: m }, U.splice(Math.floor(nah() * U.length), 1)[0]); pis(rd, 'udalost', 'Konec řeky', 'Břehy se rozestoupily a voda začala být slaná. Teď už se láhve nikdo neptá, kam chce.'); }
  else pis(0, 'udalost', 'Vhozena do moře', 'Dvakrát se ponořila, pak si našla rovnováhu a začala plout.');
  // moře: kratší výlety přes hranici se nepočítají
  let cur = J.moreCislo(P.lon[rd], P.lat[rd]); const byla = new Set([cur]); let kan = 0, od = 0; if (cur && !P.r) Z[0].more = cur;
  for (let i = rd + 1; i <= n; i++) { const c = J.moreCislo(P.lon[i], P.lat[i]); if (!c || c === cur) { kan = 0; continue; } if (c !== kan) { kan = c; od = i; } if (i - od >= 4 || i === n) { cur = c; kan = 0; if (!byla.has(c)) { byla.add(c); const m = M.more[c - 1]; pis(od, 'udalost', { cs: m[0], en: m[1] }, T.NOVE_MORE[(byla.size - 2) % T.NOVE_MORE.length], { t: Math.round(J.teplota(P.lon[od], P.lat[od], P.den + od)) }); } } }
  // čáry na mapě, rychlost, teplota, výročí, návrat
  let nejD = 0, nejV = 0, zima = false, teplo = false, kruh = false, rov = false, dat = false, pol = false, km = P.r ? P.r.km : 0;
  for (let i = rd + 1; i <= n; i++) {
    const a = P.lat[i - 1], b = P.lat[i], lo = P.lon[i], dl = lo - P.lon[i - 1], te = J.teplota(lo, b, P.den + i); km += DEN[i]; if (DEN[i] > nejV) { nejV = DEN[i]; nejD = i; }
    if (!rov && a * b < 0) { rov = true; pis(i, 'udalost', 'Rovník', 'Od teď platí opačná roční období. Voda má {t} °C a den je skoro stejně dlouhý jako noc.', { t: Math.round(te) }); }
    if (!dat && Math.abs(dl) > 180) { dat = true; pis(i, 'udalost', 'Datová hranice', 'Na východ od ní je teprve včerejšek. Láhvi je to jedno.'); }
    if (!pol && Math.abs(b) > 66.56) { pol = true; pis(i, 'udalost', 'Polární kruh', 'V létě tu slunce nezapadá, v zimě nevychází. Voda má {t} °C.', { t: Math.round(te) }); }
    if (!zima && te < 4 && i > rd + 5) { zima = true; pis(i, 'udalost', 'Studená voda', 'Hladina má {t} °C. Sklo je zvenku orosené, dopis v suchu.', { t: Math.round(te) }); }
    if (!teplo && te > 28.5 && i > rd + 5) { teplo = true; pis(i, 'udalost', 'Voda jako ve vaně', '{t} °C. Láhev je poprvé v životě na dovolené.', { t: Math.round(te) }); }
    if (!kruh && i > rd + 120 && i % 4 === 0) for (let k = rd; k < i - 90; k += 3) if (J.km(P.lon[k], P.lat[k], lo, b) < 45) { kruh = true; pis(i, 'udalost', 'Tady už jednou byla', 'Skoro přesně tudy proplula před {d} dny. Moře se točí dokola a láhev s ním.', { d: i - k }); break; }
    for (const [d, nn, t] of T.VYROCI) if (i === d) pis(i, 'udalost', nn, t, { km: Math.round(km / 10) * 10 });
  }
  if (nejV > 55) pis(nejD, 'udalost', 'Nejrychlejší den', 'Za jediný den urazila {km} km. Tak rychle ji už proud neponese.', { km: Math.round(nejV) });
  // města a ostrovy v dohledu
  let posl = rd; for (let i = rd + 4; i < n - 3; i += 2) { if (i - posl < 22 || blizko(i, 3)) continue; let nej = null, nd = 1e9; for (const x of M.ostrovy) if (Math.abs(x[1] - P.lat[i]) < 1) { const d = J.km(P.lon[i], P.lat[i], x[0], x[1]); if (d < nd) { nd = d; nej = x; } } if (nd > 60) for (const x of M.mesta) if (Math.abs(x[1] - P.lat[i]) < 1) { const d = J.km(P.lon[i], P.lat[i], x[0], x[1]); if (d < nd) { nd = d; nej = x; } } if (nej && nd < 60 && !mel.has(nej)) { mel.add(nej); posl = i; pis(i, 'udalost', jm(nej), T.KOLEM[mel.size % T.KOLEM.length], { km: Math.round(nd) }); } }
  // poznatky podle místa, každý jednou
  const F = new Map(); let pf = -99; for (let i = rd + 1; i < n; i++) { if (i - pf < (P.dni > 400 ? 24 : 8) || blizko(i, 2)) continue; const x = [P.lon[i], P.lat[i]]; for (const f of T.FAKTA) { if (F.has(f.k) || (f.rychle && DEN[i] < f.rychle)) continue; if (f.kde.bod ? J.km(x[0], x[1], ...f.kde.bod) < f.kde.km : v(x, f.kde)) { F.set(f.k, 1); pis(i, 'fakt', f.n, f.t); pf = i; break; } } }
  Z.sort((a, b) => a.den - b.den);
  // dlouhá cesta: nechat jen tolik událostí, aby se daly přečíst; pak tiché zápisky do mezer
  const vaz = z => (z.druh === 'fakt' ? 3 : typeof z.n === 'object' ? 1 : 4), MAX = husty ? 1e9 : 22; while (Z.length > MAX) { let k = -1, m = 1e9; for (let i = 1; i < Z.length - 1; i++) { const q = vaz(Z[i]) * 60 + Math.min(120, Z[i + 1].den - Z[i - 1].den); if (q < m) { m = q; k = i; } } Z.splice(k, 1); }
  let pul = new Set(); const mez = husty ? 5 : Math.max(5, P.dni / 17); for (let d = rd + mez * .7; d < P.dni - 2; d += mez * (.75 + nah() * .5)) { const i = Math.round(d); if (blizko(i, mez * .45)) continue; const o = { t: J.teplota(P.lon[i], P.lat[i], P.den + i), lat: P.lat[i], brehKm: naVolno(P.lon[i], P.lat[i]) }, vhod = q => !pul.has(q) && (!T.TICHO[q].kdy || T.TICHO[q].kdy(o)); let K = T.TICHO.map((x, q) => q).filter(vhod); if (!husty && !K.length) continue; if (husty && (!K.length || pul.size > 15)) { pul = new Set([...pul].slice(-6)); K = T.TICHO.map((x, q) => q).filter(vhod); } const q = K[Math.floor(nah() * K.length)]; pul.add(q); pis(i, 'ticho', '', T.TICHO[q].t); }
  if (P.konec === 'breh') pis(P.dni, 'udalost', 'Písek pod sklem', 'Vlna ji položila na břeh a pro další už se nevrátila.'); else pis(P.dni, 'udalost', 'Pět let na moři', 'Dál už její cestu nepočítáme. Kdyby korek držel, pluje pořád.');
  return Z.sort((a, b) => a.den - b.den);
}
/** Přibližná vzdálenost k pevnině (km), nejvýš 500. */
function naVolno(lon, lat) { for (const d of [25, 60, 120, 250, 400]) for (let a = 0; a < 360; a += 30) if (J.jeZem(...J.posun(lon, lat, a, d))) return d; return 500; }
const API = { reka, cesta, sestav, naVolno }; G.POSTA_DENIK = API; if (uzel) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
