/* nocni_vlak/jadro.js – výpočty nočního vlaku bez DOM (VLAK): hvězda k roku narození, noční čas, dopisy, trať, scénář. */
(function () {
'use strict';
const rng = s => { s = (s >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) | 0; let q = Math.imul(s ^ (s >>> 15), 1 | s); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; }; };
const mez = (x, a, b) => Math.max(a, Math.min(b, x)), hlad = (a, b, x) => { x = mez((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
/* ---------- hvězdy viditelné z našich šířek: [jméno, souhvězdí v 2. pádě, světelných let] ---------- */
const HVEZDY = [['Sirius', 'Velkého psa', 8.6], ['Procyon', 'Malého psa', 11.5], ['Altair', 'Orla', 16.7], ['Vega', 'Lyry', 25], ['Pollux', 'Blíženců', 33.7], ['Denebola', 'Lva', 36.2], ['Arcturus', 'Pastýře', 36.7], ['Capella', 'Vozky', 42.9], ['Errai', 'Cefea', 45], ['Rasalhague', 'Hadonoše', 46.7], ['Alderamin', 'Cefea', 48.8], ['Castor', 'Blíženců', 51], ['Caph', 'Kasiopeji', 54], ['Aldebaran', 'Býka', 65], ['Hamal', 'Berana', 66], ['Alphecca', 'Severní koruny', 75], ['Merak', 'Velké medvědice', 79], ['Mizar', 'Velké medvědice', 83], ['Algol', 'Persea', 93], ['Alpheratz', 'Andromedy', 97]];
/** Hvězda, jejíž dnešní světlo vyletělo nejblíž roku narození. rozdil > 0 = tehdy už bylo člověku tolik let. */
function hvezda(rok, letos) { rok = Math.round(+rok); if (!(rok >= letos - 115 && rok <= letos)) return null; const vek = letos - rok; let n = HVEZDY[0]; for (const h of HVEZDY) if (Math.abs(h[2] - vek) < Math.abs(n[2] - vek)) n = h; const vyletelo = Math.round(letos - n[2]); return { jmeno: n[0], souhvezdi: n[1], ly: n[2], vyletelo, rozdil: vyletelo - rok }; }
/* ---------- čas ---------- */
const hodiny = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
/** Barvy oblohy podle minuty po půlnoci: [nahoře, uprostřed, u obzoru, jak vidět hvězdy 0–1, odstín krajiny]. */
const NEBE = [[-110, [15, 22, 54], [38, 48, 92], [96, 78, 112], .55, [150, 152, 178]], [-60, [8, 13, 36], [20, 30, 66], [44, 54, 94], .9, [118, 128, 166]], [60, [5, 8, 26], [12, 20, 50], [26, 38, 74], 1, [100, 112, 152]], [200, [6, 10, 30], [15, 24, 58], [32, 44, 84], 1, [104, 116, 156]], [270, [14, 24, 58], [40, 54, 104], [92, 88, 128], .7, [134, 142, 178]], [312, [44, 66, 120], [118, 116, 164], [226, 156, 150], .2, [196, 186, 200]], [345, [92, 128, 178], [188, 178, 196], [255, 204, 160], 0, [255, 240, 226]]];
function nebe(m) { let i = 1; while (i < NEBE.length - 1 && NEBE[i][0] < m) i++; const a = NEBE[i - 1], b = NEBE[i], q = mez((m - a[0]) / (b[0] - a[0]), 0, 1), s = (x, y) => (Array.isArray(x) ? x.map((v, j) => Math.round(v + (y[j] - v) * q)) : x + (y - x) * q); return { h: s(a[1], b[1]), s: s(a[2], b[2]), d: s(a[3], b[3]), hvezdy: s(a[4], b[4]), odstin: s(a[5], b[5]) }; }
/** Fáze měsíce 0–1 (0 nov, .25 první čtvrť, .5 úplněk) ze střední délky lunace; přesnost asi půl dne. */
const mesic = d => { const f = ((d.getTime() / 864e5 - 10962.7597) / 29.530588853) % 1; return (f + 1) % 1; };
/* ---------- dopisy ---------- */
const denT = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Den doručení: 'mesic' | 'pul' | 'rok' | 'RRRR-MM-DD'; konec měsíce se nepřeteče (31. 1. + měsíc = 28./29. 2.). */
function doruceni(kdy, dnes = new Date()) { if (/^\d{4}-\d\d-\d\d$/.test(kdy)) { const d = new Date(kdy + 'T12:00'); return denT(d) === kdy && kdy > denT(dnes) ? kdy : null; } const m = { mesic: 1, pul: 6, rok: 12 }[kdy]; if (!m) return null; const d = new Date(dnes.getFullYear(), dnes.getMonth() + m, 1, 12), p = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(dnes.getDate(), p)); return denT(d); }
const dorucene = (D, dnes = denT(new Date())) => D.filter(x => x.kdy <= dnes);
/* ---------- scénář ---------- */
/** Vybere cestující na dnešní noc: stálí + `kolik` z ostatních, nejdřív ti, které člověk ještě nepotkal. Hvězdářka jede až po půlnoci, tedy poslední z nich. */
function trasa(SC, potkani = [], kolik = 3, nah = Math.random) { const V = SC.filter(s => s.vyber).map(s => [potkani.includes(s.id) ? 1 : 0, nah(), s.id]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, kolik).map(v => [v[2] === 'hvezdarka' ? 2 : nah(), v[2]]).sort((a, b) => a[0] - b[0]).map(v => v[1]), i = SC.findIndex(s => s.vyber); const O = []; SC.forEach((s, j) => { if (j === i) O.push(...V); if (!s.vyber) O.push(s.id); }); return O; }
/** Rozdělí noc mezi půl dvanáctou a druhou ranní mezi vybrané cestující. */
function plan(SC, ids) { const n = ids.filter(i => SC.find(s => s.id === i).vyber).length, d = 164 / Math.max(1, n); let k = 0; return ids.map(i => { const s = SC.find(q => q.id === i); if (!s.vyber) return s; const a = -50 + d * k++; return { ...s, cas: [Math.round(a), Math.round(a + d - Math.max(5, d * .16))] }; }); }
/** Dosadí {jmeno} atd. */
const dosad = (s, p) => s.replace(/\{(\w+)\}/g, (c, k) => (p[k] != null ? p[k] : c));
/** Rozvine řádky scény podle voleb (pole indexů) na lineární seznam – pro test a zápis z jízdy. */
function rozvin(radky, volby = []) { const O = []; let i = 0; for (const r of radky) if (r && r.v) { const k = volby[i++] || 0; O.push('V ' + r.v[k][0], ...r.v[k].slice(1)); } else O.push(r); return O; }
/** Jak dlouho nechat řádek na očích při samočinném čtení [s]. */
const cteni = s => mez(1.6 + s.length * .062, 2.6, 13);
/* ---------- jízda ---------- */
const KOLEJNICE = 25, PODVOZKY = [0, 2.5, 14.5, 17];   // m; nápravy jednoho vozu nad stykem
/** Styky, které kola přejela mezi polohami a a b [m]: časy 0–1 v tomto úseku a síla. */
function klapnuti(a, b) { const O = []; if (b <= a) return O; for (const [i, n] of PODVOZKY.entries()) for (let k = Math.floor((a - n) / KOLEJNICE) + 1; k * KOLEJNICE + n <= b; k++) O.push([(k * KOLEJNICE + n - a) / (b - a), i % 2 ? .7 : 1]); return O.sort((x, y) => x[0] - y[0]); }
/** Dráha potřebná k zastavení z rychlosti v [m/s] při brzdění a; a rychlost, se kterou se má jet, když do cíle zbývá d. */
const brzdna = (v, a = .9) => v * v / 2 / a, rychlostK = (d, vm, a = .9) => Math.min(vm, Math.sqrt(Math.max(0, 2 * a * d)));
/** Věci podél trati v úseku [a, b) m: opakovatelné z polohy, hustota na 100 m. Vrací [poloha, náhoda, náhoda2]. */
function podel(a, b, rozestup, semeno) { const O = []; for (let i = Math.floor(a / rozestup); i <= Math.ceil(b / rozestup); i++) { const r = rng((i * 73856093) ^ (semeno * 19349663)); r(); const x = (i + (r() - .5) * .8) * rozestup; if (x >= a && x < b) O.push([x, r(), r()]); } return O; }
const API = { rng, mez, hlad, HVEZDY, hvezda, hodiny, nebe, mesic, denT, doruceni, dorucene, dosad, trasa, plan, rozvin, cteni, KOLEJNICE, klapnuti, brzdna, rychlostK, podel };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.VLAK = API;
})();
