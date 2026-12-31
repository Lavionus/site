/* posta_po_mori/jadro.js – výpočet plavby láhve, bez DOM (window.POSTA, v node module.exports).
   Proudy: klimatologie z volně plujících bójí NOAA (Laurindo a kol. 2017), 0,5°, průměr + roční a půlroční vlna. Vítr: NOAA NCEI Blended Winds 2006–2016, 2°.
   Víry: náhodná rychlost s pamětí (Markovův řetězec 1. řádu) o rozptylu změřeném týmiž bójemi. Vyplavení: do 10 km od břehu se střední dobou VYPLAV (Onink a kol. 2021 zkoušeli 1–100 dní).
   Mřížky mají řádky od severu a sloupce od −180°. Výsledek závisí jen na zadání a čísle láhve; stav se každý krok zaokrouhluje, aby vyšel stejně ve všech prohlížečích. */
(function (G) {
'use strict';
const RAD = Math.PI / 180, R_ZEME = 6371, DEN = 86400, KROK = .25, PAMET = 2.5, VYPLAV = 18, NEJDELE = 1826, M_NA_ST = 111194.9;
let D = null;
const mez = (x, a, b) => x < a ? a : x > b ? b : x, delka = x => ((x + 180) % 360 + 360) % 360 - 180;
/** Rychlý generátor podle čísla láhve. */
function rng(a) { a >>>= 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** buf = rozbalený more.bin, M = mista.json. */
function nacti(buf, M) {
  const c = k => { const [o, n] = M.casti[k]; return new Uint8Array(buf, o, n); }, cs = k => { const [o, n] = M.casti[k]; return new Int8Array(buf, o, n); }, T = new Float32Array(256);
  for (let i = -127; i < 128; i++) T[i + 128] = Math.sign(i) * (i / 127) ** 2 * 2.5;
  D = { proud: cs('proud'), T, vitu: c('vitu'), vitv: c('vitv'), tep: c('tep'), vitr: cs('vitr'), zem: c('zem'), more: c('more'), stat: c('stat'), M }; return D;
}
const vaha = new Float64Array(5); let vahaDen = -1;
/** Podíl roční a půlroční vlny v daném dni roku. */
function vahy(den) { const d = Math.round(((den % 365.25) + 365.25) % 365.25 * 8) / 8; if (d === vahaDen) return vaha; vahaDen = d; const w = 2 * Math.PI * d / 365.25; vaha[0] = 1; vaha[1] = Math.cos(w); vaha[2] = Math.sin(w); vaha[3] = Math.cos(2 * w); vaha[4] = Math.sin(2 * w); return vaha; }
const NP = 316 * 720;
/** Průměrný proud v m/s; o = pole, kam se zapíše [východ, sever]. */
function proud(lon, lat, den, o = [0, 0]) {
  const w = vahy(den), y = (84.75 - lat) * 2, x = (lon + 179.75) * 2; let j = Math.floor(y), i = Math.floor(x); const fy = y - j, fx = x - i; o[0] = o[1] = 0; if (j < -1 || j > 315) return o;
  const P = D.proud, T = D.T; i = (i + 720) % 720; const i2 = (i + 1) % 720;
  for (let k = 0; k < 4; k++) { const r = j + (k >> 1), s = k & 1 ? i2 : i, v = (k >> 1 ? fy : 1 - fy) * (k & 1 ? fx : 1 - fx); if (r < 0 || r > 315 || !v) continue; const q = r * 720 + s; let u = 0, z = 0; for (let n = 0; n < 5; n++) { u += w[n] * T[P[2 * n * NP + q] + 128]; z += w[n] * T[P[(2 * n + 1) * NP + q] + 128]; } o[0] += v * u; o[1] += v * z; } return o;
}
/** Průměrný vítr 10 m nad hladinou v m/s. */
function vitr(lon, lat, den, o = [0, 0]) {
  const w = vahy(den), y = (88.25 - lat) / 2, x = (lon + 180) / 2, N = 90 * 180, V = D.vitr; let j = mez(Math.floor(y), 0, 88), i = Math.floor(x); const fy = mez(y - j, 0, 1), fx = x - i; i = (i + 180) % 180; const i2 = (i + 1) % 180; o[0] = o[1] = 0;
  for (let k = 0; k < 4; k++) { const q = (j + (k >> 1)) * 180 + (k & 1 ? i2 : i), v = (k >> 1 ? fy : 1 - fy) * (k & 1 ? fx : 1 - fx) / 8; for (let n = 0; n < 3; n++) { o[0] += v * w[n] * V[2 * n * N + q]; o[1] += v * w[n] * V[(2 * n + 1) * N + q]; } } return o;
}
const b1 = (lon, lat) => mez(Math.floor(85 - lat), 0, 157) * 360 + mez(Math.floor(lon + 180), 0, 359);
const teplota = (lon, lat, den) => { const w = vahy(den), q = b1(lon, lat), N = 158 * 360, T = D.tep; return Math.max(-1.8, (T[q] - 20) / 6 + w[1] * (T[N + q] - 128) / 8 + w[2] * (T[2 * N + q] - 128) / 8); };
const bunka = (lon, lat) => mez(Math.floor((90 - lat) * 10), 0, 1799) * 3600 + ((Math.floor((lon + 180) * 10 + 1e-7) % 3600) + 3600) % 3600;
const zemB = b => D.zem[b >> 3] >> (7 - (b & 7)) & 1, jeZem = (lon, lat) => zemB(bunka(lon, lat)) === 1;
/** Je mořská buňka hned vedle pevniny (do 10 km od břehu)? */
function uBrehu(lon, lat) { const b = bunka(lon, lat), r = Math.floor(b / 3600), s = b % 3600; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const y = r + j; if (y < 0 || y > 1799) continue; if (zemB(y * 3600 + (s + i + 3600) % 3600)) return true; } return false; }
const moreCislo = (lon, lat) => D.more[mez(Math.floor((90 - lat) * 2), 0, 359) * 720 + mez(Math.floor((lon + 180) * 2), 0, 719)], statCislo = (lon, lat) => D.stat[mez(Math.floor((90 - lat) * 4), 0, 719) * 1440 + mez(Math.floor((lon + 180) * 4), 0, 1439)];
function km(a, b, c, d) { const s = Math.sin((d - b) * RAD / 2) ** 2 + Math.cos(b * RAD) * Math.cos(d * RAD) * Math.sin((c - a) * RAD / 2) ** 2; return 2 * R_ZEME * Math.asin(Math.min(1, Math.sqrt(s))); }
/** Posun o vzdálenost (km) v azimutu (stupně). */
function posun(lon, lat, az, d) { const f = lat * RAD, q = d / R_ZEME, a = az * RAD, f2 = Math.asin(Math.sin(f) * Math.cos(q) + Math.cos(f) * Math.sin(q) * Math.cos(a)); return [delka(lon + Math.atan2(Math.sin(a) * Math.sin(q) * Math.cos(f), Math.cos(q) - Math.sin(f) * Math.sin(f2)) / RAD), f2 / RAD]; }
/** Nejbližší moře k bodu (spirálou do max km), null když je daleko ve vnitrozemí. */
function naMore(lon, lat, max = 250) { if (!jeZem(lon, lat)) return [lon, lat]; for (let d = 5; d <= max; d += 5) for (let a = 0; a < 360; a += Math.max(6, 400 / d)) { const p = posun(lon, lat, a, d); if (!jeZem(...p)) return p; } return null; }
/** Bod v moři aspoň `odBrehu` km od pevniny co nejblíž zadanému (rybářská loď); v úzkých mořích vezme nejvolnější místo v okolí. */
function naLodi(lon, lat, odBrehu) {
  const m = naMore(lon, lat); if (!m || !odBrehu) return m; const volno = p => { for (let d = 12; d <= odBrehu; d += 12) for (let a = 0; a < 360; a += 30) if (jeZem(...posun(p[0], p[1], a, d))) return d - 12; return odBrehu; }; let nej = m, h = volno(m);
  for (let d = 10; d <= odBrehu * 2.2 && h < odBrehu; d += 10) for (let a = 0; a < 360; a += 20) { const p = posun(m[0], m[1], a, d); if (jeZem(...p)) continue; let cesta = true; for (let q = 10; q < d; q += 10) if (jeZem(...posun(m[0], m[1], a, q))) { cesta = false; break; } if (!cesta) continue; const v = volno(p); if (v > h) { h = v; nej = p; if (v >= odBrehu) break; } } return nej;
}
const ZATEZ = { prazdna: .03, pisek: .01 };   // jakou část rychlosti větru láhev přebírá: prázdná plave vysoko, s pískem skoro celá pod hladinou
const zaok = x => Math.round(x * 1e6) / 1e6;
/** Plavba. z: {lon, lat, den (den roku 0–365), cislo, zatez, dni}. zpet = proti proudu času. Vrací {lon[], lat[] po dnech, konec: 'breh'|'pluje', dni, km, misto}. */
function plavba(z, zpet = false, uloz = true) {
  const nah = rng(z.cislo), cas = zpet ? -1 : 1, vz = ZATEZ[z.zatez] ?? ZATEZ.pisek, dni = Math.min(z.dni || NEJDELE, NEJDELE), a = Math.exp(-KROK / PAMET), b = Math.sqrt(1 - a * a), pl = 1 - Math.exp(-KROK / VYPLAV), p = [0, 0], w = [0, 0]; let lon = zaok(z.lon), lat = zaok(z.lat), nu = 0, nv = 0, draha = 0, zas = null; const X = [lon], Y = [lat];
  const gauss = () => Math.sqrt(-2 * Math.log(1 - nah() * .999999)) * Math.cos(2 * Math.PI * nah());
  let t = 0; const n = Math.round(dni / KROK); let i = 0;
  for (i = 1; i <= n; i++) {
    const d = z.den + cas * t, q = b1(lon, lat); proud(lon, lat, d, p); vitr(lon, lat, d, w); const g1 = gauss(), g2 = gauss(), kost = nah();
    nu = zaok(nu * a + b * g1 * D.vitu[q] / 255); nv = zaok(nv * a + b * g2 * D.vitv[q] / 255); const u = cas * (p[0] + w[0] * vz) + nu, v = cas * (p[1] + w[1] * vz) + nv;
    const nl = zaok(mez(lat + v * KROK * DEN / M_NA_ST, -78, 89)), no = zaok(delka(lon + u * KROK * DEN / (M_NA_ST * Math.max(.05, Math.cos(lat * RAD)))));
    if (!jeZem(no, nl)) { draha += Math.hypot(u, v) * KROK * DEN / 1000; lon = no; lat = nl; } else { if (!jeZem(no, lat)) lon = no; else if (!jeZem(lon, nl)) lat = nl; nu = -nu; nv = -nv; }
    t += KROK; if (i % 4 === 0 && uloz) { X.push(lon); Y.push(lat); }
    if (t > 1.5 && uBrehu(lon, lat) && kost < pl) { zas = [lon, lat]; break; }
  }
  if (uloz && zas && i % 4) { X.push(lon); Y.push(lat); } return { lon: X, lat: Y, dni: Math.round(t * 4) / 4, konec: zas ? 'breh' : 'pluje', km: Math.round(draha), kde: [lon, lat], den: z.den };
}
/** Poloha v (neceločíselném) dni plavby. */
function kde(P, d) { const n = P.lon.length - 1, x = mez(d, 0, P.dni), i = Math.min(Math.floor(x), n); if (i >= n) return [P.lon[n], P.lat[n]]; const T = i + 1 >= n ? Math.max(1e-6, P.dni - i) : 1, f = mez((x - i) / T, 0, 1); let dl = P.lon[i + 1] - P.lon[i]; if (dl > 180) dl -= 360; if (dl < -180) dl += 360; return [delka(P.lon[i] + dl * f), P.lat[i] + (P.lat[i + 1] - P.lat[i]) * f]; }
/** Kde to je: stát pobřeží, nejbližší město a ostrov, moře. */
function misto(lon, lat) {
  const M = D.M; let st = 0, sd = 1e9; for (let d = 0; d <= 140 && !st; d += 14) for (let a = 0; a < 360; a += d ? Math.max(12, 500 / d) : 360) { const p = d ? posun(lon, lat, a, d) : [lon, lat], s = statCislo(...p); if (s) { st = s; sd = d; break; } }
  let m = null, md = 1e9, o = null, od = 1e9; const kod = st ? M.staty[st - 1] : ''; for (const x of M.mesta) { if (Math.abs(x[1] - lat) > 12) continue; const d = km(lon, lat, x[0], x[1]) * (kod && x[4] !== kod ? 1.6 : 1); if (d < md) { md = d; m = x; } } for (const x of M.ostrovy) { if (Math.abs(x[1] - lat) > 3) continue; const d = km(lon, lat, x[0], x[1]); if (d < od) { od = d; o = x; } }
  return { stat: kod, statKm: st ? sd : null, mesto: m, mestoKm: m ? Math.round(km(lon, lat, m[0], m[1])) : null, ostrov: od < 90 ? o : null, ostrovKm: Math.round(od), more: moreCislo(lon, lat) };
}
/** Jaké pobřeží to je (výběr obrázku nálezu). */
function pobrezi(lon, lat, den) { const t = teplota(lon, lat, den), a = Math.abs(lat); if (lat > 66 || lat < -58 || t < 1.5) return 'led'; if ((lat < -14 && lat > -29 && lon > 10 && lon < 16.5) || (lat > 17 && lat < 29 && lon > -18 && lon < -11) || (lat < -5 && lat > -30 && lon > -82 && lon < -69) || (lat > 12 && lat < 30 && lon > 34 && lon < 61)) return 'poust'; if (lat > 30 && lat < 46 && lon > -6 && lon < 42) return 'oblazky'; if (a < 11 && ((lon > -80 && lon < -34) || (lon > -12 && lon < 14) || (lon > 95 && lon < 142))) return 'mangrove'; if (a < 27 || t > 24) return 'trop'; if (a > 50 || t < 11) return 'skala'; return 'pisek'; }
/** Hejno láhví ze stejného místa; po kouscích, ať stránka nezamrzne. hotovo(podil) se volá průběžně, stop() přeruší. */
async function hejno(z, n, zpet, hotovo = () => {}, stop = () => false) { const O = []; let t = Date.now(); for (let i = 0; i < n; i++) { O.push(plavba({ ...z, cislo: (z.cislo + i * 7919) >>> 0 }, zpet)); if (Date.now() - t > 24) { hotovo(i / n); await new Promise(r => setTimeout(r)); if (stop()) return null; t = Date.now(); } } hotovo(1); return O; }
/** Kam hejno doplulo: [[kód státu, počet]…] sestupně, kolik ještě pluje, střední doba. */
function souhrn(H) { const S = new Map(), D_ = []; let pl = 0; for (const p of H) { if (p.konec === 'pluje') { pl++; continue; } D_.push(p.dni); const s = misto2(p.kde); S.set(s, (S.get(s) || 0) + 1); } D_.sort((a, b) => a - b); return { staty: [...S].sort((a, b) => b[1] - a[1]), pluje: pl, median: D_.length ? D_[D_.length >> 1] : null, n: H.length }; }
function misto2([lon, lat]) { for (let d = 0; d <= 140; d += 14) for (let a = 0; a < 360; a += d ? Math.max(20, 700 / d) : 360) { const s = statCislo(...(d ? posun(lon, lat, a, d) : [lon, lat])); if (s) return D.M.staty[s - 1]; } return ''; }
// ---------- datum a odkaz
const denRoku = d => (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 864e5, denT = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, zDne = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); if (!m) return null; const d = new Date(+m[1], m[2] - 1, +m[3], 12); return denT(d) === s ? d : null; }, plusDni = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + Math.floor(n), 12);
const doB = s => { const b = new TextEncoder().encode(s); let r = ''; for (const x of b) r += String.fromCharCode(x); return btoa(r).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, zB = s => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
/** Láhev {lon, lat, datum, cislo, zatez, text, od, komu, misto, reka, doopravdy} → řetězec do adresy. */
const doOdkazu = L => doB(JSON.stringify([1, +L.lon.toFixed(4), +L.lat.toFixed(4), L.datum, L.cislo, L.zatez === 'prazdna' ? 1 : 0, L.doopravdy ? 1 : 0, L.text || '', L.od || '', L.komu || '', L.misto || '', L.reka || '', L.kdyZ || 0]));
function zOdkazu(s) { try { return cista(((a) => a[0] === 1 && { lon: a[1], lat: a[2], datum: a[3], cislo: a[4], zatez: a[5] ? 'prazdna' : 'pisek', doopravdy: !!a[6], text: a[7], od: a[8], komu: a[9], misto: a[10], reka: a[11], kdyZ: a[12] })(JSON.parse(zB(s)))); } catch { return null; } }
/** Ověří láhev z odkazu nebo z uložených dat; nesmysl vrátí jako null. */
function cista(L) { if (!L || !Number.isFinite(L.lon) || !Number.isFinite(L.lat) || Math.abs(L.lon) > 180 || Math.abs(L.lat) > 85 || !zDne(L.datum) || !Number.isInteger(L.cislo) || L.cislo < 0 || L.cislo > 4294967295) return null; const s = (x, n) => typeof x === 'string' ? x.slice(0, n) : ''; return { lon: L.lon, lat: L.lat, datum: L.datum, cislo: L.cislo, zatez: L.zatez === 'prazdna' ? 'prazdna' : 'pisek', doopravdy: !!L.doopravdy, text: s(L.text, 900), od: s(L.od, 60), komu: s(L.komu, 60), misto: s(L.misto, 80), reka: s(L.reka, 12), kdyZ: Number.isFinite(L.kdyZ) ? L.kdyZ : 0 }; }
const API = { nacti, get data() { return D; }, rng, mez, delka, km, posun, proud, vitr, teplota, jeZem, uBrehu, naMore, naLodi, moreCislo, statCislo, plavba, kde, misto, pobrezi, hejno, souhrn, denRoku, denT, zDne, plusDni, doOdkazu, zOdkazu, cista, NEJDELE, ZATEZ, VYPLAV };
G.POSTA = API; if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
