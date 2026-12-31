/* hora/jadro.js – Pod jednou horou bez DOM (HORA): z katalogu webu postaví řez horou.
   Sekce = síň, stránka = komora, skupina = barva lamp, hloubka = čas (nejstarší síně jsou nahoře). Souřadnice jsou v bodech světa, y dolů. */
(function () {
'use strict';
const B = 46, V = 50, GAL = 34, SACHTA = 64, MEZERA = 46;   // rozteč komor vodorovně a svisle, výška chodby, šířka šachty, skála mezi síněmi
/** Barva lamp podle skupiny katalogu (odstín); neznámá skupina dostane odstín z názvu. */
const ODSTIN = { produktivita: 42, zdravi: 350, vareni: 22, priroda: 128, tvorba: 312, technika: 205, '3d': 184, vyvoj: 232, hry: 268, vysetrovani: 4, dokumenty: 55, formulare: 80, duchovno: 48, ostatni: 158 };
const odstin = s => (s in ODSTIN ? ODSTIN[s] : [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7));
const rng = s => { s = (s >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) | 0; let q = Math.imul(s ^ (s >>> 15), 1 | s); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; }; };
const otisk = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0; };
/** „🌦️ Počasí“ → [ikona, název] */
const rozdel = n => { const m = /^([^\p{L}\p{N}(]+)\s*(.*)$/u.exec(n); return m ? [m[1].trim(), m[2]] : ['', n]; };
/** Dny vzniku {den: 'a b c'} → {soubor: den} */
const zeDnu = V => { const D = {}; for (const d in V) for (const s of V[d].split(' ')) D['obsah/' + s + '.html'] = d; return D; };
/** Místa v síni: kupole nad chodbou, od středu ven a vzhůru. Vrací [sloupec, řada] pro n komor. */
function kupole(n) { const r = n <= 3 ? 1 : n <= 9 ? 2 : n <= 20 ? 3 : 4, s = Math.ceil(n / r * (r > 1 ? 1.16 : 1)), M = []; for (let y = 0; y < r + 1; y++) for (let x = 0; x < s; x++) { const u = Math.abs(x - (s - 1) / 2); if (y < r) M.push([x, y, u + y * 1.35 + (y === r - 1 ? u * .35 : 0)]); } return M.sort((a, b) => a[2] - b[2] || a[0] - b[0]).slice(0, n).map(q => [q[0], q[1]]); }

/** Celá hora. sekce = KATALOG_SEKCE, vznik = {soubor: den}, verze = VERZE_STRANEK, dnes = 'RRRR-MM-DD' */
function postav(sekce, vznik, verze = {}, dnes = '2026-12-30') {
  const byly = new Set(), S = [];
  for (const s of sekce) {
    const K = []; for (const p of s.polozky) { if (byly.has(p.soubor)) continue; byly.add(p.soubor); const v = verze[p.soubor], d = vznik[p.soubor] || (v && v[1]) || dnes, [i, n] = rozdel(p.nazev); K.push({ soubor: p.soubor, i, n, popis: p.popis || '', den: d, presne: !!vznik[p.soubor], zmen: v ? v[0] : 1, zmena: v && v[1] > d ? v[1] : d, stav: p.stav || 'beta', skupina: s.skupina }); }
    if (!K.length) continue; K.sort((a, b) => (a.den < b.den ? -1 : a.den > b.den ? 1 : 0)); const [i, n] = rozdel(s.nazev); S.push({ id: s.nazev, i, n, skupina: s.skupina, K, prvni: K[0].den, stred: K[K.length >> 1].den });
  }
  S.sort((a, b) => a.prvni.localeCompare(b.prvni) || a.stred.localeCompare(b.stred) || a.id.localeCompare(b.id));
  for (const s of S) { const M = kupole(s.K.length); s.sl = Math.max(...M.map(m => m[0])) + 1; s.ra = Math.max(...M.map(m => m[1])) + 1; s.w = s.sl * B + 26; s.h = s.ra * V; s.M = M; }
  /* patra: šířka roste směrem dolů, síně se střídají vlevo a vpravo od šachty */
  const P = []; let i = 0; while (i < S.length) { const kap = 1000 + P.length * 400, p = { L: [], R: [], wl: 0, wr: 0 }; while (i < S.length) { const s = S[i], w = s.w + MEZERA; if (p.L.length + p.R.length && p.wl + p.wr + w > kap) break; if (p.wl <= p.wr) { p.L.push(s); p.wl += w; } else { p.R.push(s); p.wr += w; } i++; } P.push(p); }
  let y = 0; for (const [j, p] of P.entries()) { p.i = j; const v = Math.max(...[...p.L, ...p.R].map(s => s.h)); y += v + 62; p.y = y; /* podlaha komor = strop chodby */ p.dno = y + GAL; p.vrch = y - v; let x = -SACHTA / 2 - MEZERA * .6; for (const s of p.L) { s.x1 = x; s.x0 = x - s.w; x = s.x0 - MEZERA; } p.x0 = x + MEZERA; x = SACHTA / 2 + MEZERA * .6; for (const s of p.R) { s.x0 = x; s.x1 = x + s.w; x = s.x1 + MEZERA; } p.x1 = x - MEZERA; for (const s of [...p.L, ...p.R]) { s.p = j; s.y = p.y; } y = p.dno; }
  const K = []; for (const s of S) { const o = rng(otisk(s.id)); s.K.forEach((k, j) => { const [a, b] = s.M[j]; k.s = s; k.x = s.x0 + 13 + (a + .5) * B + (o() - .5) * 7; k.y = s.y - (b + .5) * V + 3 + (b ? (o() - .5) * 7 : 0); k.r = 17 + o() * 2.4; k.sem = o(); K.push(k); }); delete s.M; }
  K.sort((a, b) => (a.den < b.den ? -1 : a.den > b.den ? 1 : 0) || a.s.p - b.s.p || a.x - b.x); K.forEach((k, j) => { k.por = j; });
  const dno = P[P.length - 1].dno, zem = P[Math.min(P.length - 1, Math.max(1, Math.round(P.length * .62)))].dno + 30;
  const M = []; for (const k of K) { const m = k.den.slice(0, 7); if (!M.length || M[M.length - 1].m !== m) M.push({ m, od: k.por, n: 0, dny: {} }); const q = M[M.length - 1]; q.n++; q.dny[k.den] = (q.dny[k.den] || 0) + 1; }
  const H = { S, P, K, M, dno, zem, vrchol: -400, srdce: { x: 0, y: dno + 250 }, sirka: Math.max(...P.map(p => Math.max(-p.x0, p.x1))) }; H.obrys = obrys(H); return H;
}
/* ---------- tvar kopce ---------- */
/** Svahy nad zemí: body [x, y] zleva přes vrchol doprava; skála je všude aspoň 70 bodů kolem síní. */
function obrys(H) {
  const R = rng(90210), krok = 26, dilky = z => { const f = []; for (let i = 0; i < 6; i++) f.push([.0042 * Math.pow(2.05, i), R() * 9, 30 * Math.pow(.6, i)]); const sum = y => f.reduce((a, [q, p, v]) => a + (Math.sin(y * q + p) + 1) * v * .5, 0);
    /* opěrné body: horní roh každého patra; mezi nimi se svah šikmo rozšiřuje, takže nevznikají schody */
    const B = [[H.vrchol, 46]]; let w = 0; for (const p of H.P) { if (p.vrch > H.zem + 200) break; w = Math.max(w + 30, (z < 0 ? -p.x0 : p.x1) + 88); B.push([p.vrch - 74, w]); } B.push([Math.max(H.zem, B[B.length - 1][0] + 1), w + 240]);
    const N = []; for (let y = H.vrchol; y <= H.zem; y += krok) { let i = 1; while (i < B.length - 1 && B[i][0] < y) i++; const [a, b] = [B[i - 1], B[i]], q = Math.min(1, (y - a[0]) / (b[0] - a[0])); N.push([z * (a[1] + (b[1] - a[1]) * q + sum(y) * Math.min(1, (y - H.vrchol) / 200)), y]); } return N; };
  const L = dilky(-1).reverse(), P = dilky(1); return [...L, ...P];
}
/** Vzdálenost okraje kopce od osy v hloubce y (z = −1 vlevo, 1 vpravo); pod zemí nekonečno. */
function svah(H, y, z) { if (y >= H.zem) return Infinity; const O = H.obrys.filter(b => (z < 0 ? b[0] <= 0 : b[0] >= 0)); let m = O[0]; for (const b of O) if (Math.abs(b[1] - y) < Math.abs(m[1] - y)) m = b; return Math.abs(m[0]); }
/** Cesta chodbami a šachtou: body, kudy trpaslík projde z (x, patro) do (x, patro). */
function cesta(H, a, b) { const y = p => H.P[p].dno - 4, B = [[a.x, y(a.p)]]; if (a.p !== b.p) B.push([0, y(a.p)], [0, y(b.p)]); B.push([b.x, y(b.p)]); return B.filter((q, i) => !i || q[0] !== B[i - 1][0] || q[1] !== B[i - 1][1]); }
const delkaCesty = C => C.reduce((s, b, i) => (i ? s + Math.hypot(b[0] - C[i - 1][0], b[1] - C[i - 1][1]) : 0), 0);
function naCeste(C, d) { for (let i = 1; i < C.length; i++) { const l = Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]); if (d <= l) { const q = l ? d / l : 0; return { x: C[i - 1][0] + (C[i][0] - C[i - 1][0]) * q, y: C[i - 1][1] + (C[i][1] - C[i - 1][1]) * q, svisle: C[i][0] === C[i - 1][0], smer: Math.sign(C[i][0] - C[i - 1][0]) || 1, konec: false }; } d -= l; } const p = C[C.length - 1]; return { x: p[0], y: p[1], svisle: false, smer: 1, konec: true }; }
/** Kolik komor je hotových ke dni (včetně). */
const keDni = (H, den) => { let a = 0, b = H.K.length; while (a < b) { const m = (a + b) >> 1; if (H.K[m].den <= den) a = m + 1; else b = m; } return a; };
/** Části síně po n komorách: šířka vytesané chodby pod ní atd. řeší kresba; tady jen které patro je už otevřené. */
const hlubina = (H, n) => { let p = -1; for (let i = 0; i < n; i++) p = Math.max(p, H.K[i].s.p); return p; };

/* ---------- čísla ---------- */
function cisla(H) {
  const D = {}, dn = {}; for (const k of H.K) { D[k.den] = (D[k.den] || 0) + 1; const w = (new Date(k.den + 'T12:00Z').getUTCDay() + 6) % 7; dn[w] = (dn[w] || 0) + 1; } const dny = Object.entries(D).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), S = H.S.slice().sort((a, b) => b.K.length - a.K.length), Z = H.K.slice().sort((a, b) => b.zmen - a.zmen), pred = Object.keys(D).sort(); let mez = [0, '', '']; for (let i = 1; i < pred.length; i++) { const d = Math.round((Date.parse(pred[i]) - Date.parse(pred[i - 1])) / 864e5); if (d > mez[0]) mez = [d, pred[i - 1], pred[i]]; }
  return { komor: H.K.length, sini: H.S.length, pater: H.P.length, dnu: dny.length, nejDen: dny[0], nejSin: S[0], nejMalaSin: S[S.length - 1], opecovane: Z.slice(0, 5), zmen: H.K.reduce((a, k) => a + k.zmen, 0), ticho: mez, prvni: H.K[0], posledni: H.K[H.K.length - 1], tydne: Array.from({ length: 7 }, (_, i) => dn[i] || 0) };
}
/** Komora pro průvodce: 'nahodna' | 'stara' (dlouho beze změny) | 'nova' | 'mazlena' (nejvíc změn); vyhne se naposledy viděným. */
function vyber(H, druh, videne = [], nahoda = Math.random) { const V = new Set(videne); let K = H.K.filter(k => !V.has(k.soubor)); if (!K.length) K = H.K.slice(); if (druh === 'stara') K = K.sort((a, b) => a.zmena.localeCompare(b.zmena) || a.por - b.por).slice(0, 24); else if (druh === 'nova') K = K.sort((a, b) => b.por - a.por).slice(0, 15); else if (druh === 'mazlena') K = K.sort((a, b) => b.zmen - a.zmen).slice(0, 24); return K[Math.floor(nahoda() * K.length)]; }

/* ---------- reliéf k vytištění ---------- */
/** Výškové pole řezu horou: [sloupců+1 × řad+1] v mm. o = {sirka mm, bodu} */
function relief(H, o = {}) {
  const sir = o.sirka || 180, nx = o.bodu || 260, x0 = -H.sirka - 250, x1 = H.sirka + 250, y0 = H.vrchol - 70, y1 = H.dno + 90, m = sir / (x1 - x0), ny = Math.round(nx * (y1 - y0) / (x1 - x0)), Z = new Float32Array((nx + 1) * (ny + 1)), DESKA = 2, SKALA = 6.4, SIN = 4, KOM = 2.8;
  const svL = [], svR = []; for (let j = 0; j <= ny; j++) { const y = y0 + (y1 - y0) * j / ny; svL.push(y < H.vrchol ? -1 : svah(H, y, -1)); svR.push(y < H.vrchol ? -1 : svah(H, y, 1)); }
  for (let j = 0; j <= ny; j++) { const y = y0 + (y1 - y0) * j / ny; for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, s = x < 0 ? svL[j] : svR[j], uv = s - Math.abs(x); Z[j * (nx + 1) + i] = uv <= 0 ? DESKA : Math.min(SKALA, DESKA + 1.6 + uv * m * 1.1); } }
  const jam = (cx, cy, rx, ry, h, obdel) => { const a = Math.max(0, Math.floor((cx - rx - x0) / (x1 - x0) * nx)), b = Math.min(nx, Math.ceil((cx + rx - x0) / (x1 - x0) * nx)), c = Math.max(0, Math.floor((cy - ry - y0) / (y1 - y0) * ny)), d = Math.min(ny, Math.ceil((cy + ry - y0) / (y1 - y0) * ny)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const x = x0 + (x1 - x0) * i / nx, y = y0 + (y1 - y0) * j / ny; if (obdel ? Math.abs(x - cx) <= rx && Math.abs(y - cy) <= ry : ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) { const q = j * (nx + 1) + i; Z[q] = Math.min(Z[q], h); } } };
  jam(0, (H.P[0].vrch + H.dno) / 2, SACHTA / 2, (H.dno - H.P[0].vrch) / 2, SIN, true); for (const p of H.P) jam((p.x0 + p.x1) / 2, (p.y + p.dno) / 2, (p.x1 - p.x0) / 2, GAL / 2, SIN, true);
  for (const k of H.K) jam(k.x, k.y, B * .62, V * .62, SIN); for (const k of H.K) jam(k.x, k.y, 13, 14, KOM); return { Z, nx, ny, dx: sir / nx, dy: sir / nx, sir, vys: ny * sir / nx };
}
/** Uzavřená síť z výškového pole: pole trojúhelníků (9 čísel). Leží zády na podložce. */
function sit(r) {
  const { Z, nx, ny, dx, dy } = r, T = new Float32Array((nx * ny * 2 + (nx + ny) * 2 * 3) * 9); let n = 0; const v = (i, j) => [i * dx, (ny - j) * dy, Z[j * (nx + 1) + i]], tr = (a, b, c) => { T.set(a, n); T.set(b, n + 3); T.set(c, n + 6); n += 9; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1); tr(a, d, c); tr(a, c, b); }
  const O = []; for (let i = 0; i < nx; i++) O.push([i, 0]); for (let j = 0; j < ny; j++) O.push([nx, j]); for (let i = nx; i > 0; i--) O.push([i, ny]); for (let j = ny; j > 0; j--) O.push([0, j]); const s = [nx * dx / 2, ny * dy / 2, 0];
  O.forEach(([i, j], q) => { const [k, l] = O[(q + 1) % O.length], a = v(i, j), b = v(k, l), a0 = [a[0], a[1], 0], b0 = [b[0], b[1], 0]; tr(a, b, b0); tr(a, b0, a0); tr(a0, b0, s); }); return T.subarray(0, n);
}
function stl(T, nazev = 'hora') { const n = T.length / 9, b = new ArrayBuffer(84 + n * 50), d = new DataView(b); [...nazev].forEach((c, i) => d.setUint8(i, c.charCodeAt(0) & 127)); d.setUint32(80, n, true); let p = 84; for (let i = 0; i < n; i++) { const t = T.subarray(i * 9, i * 9 + 9), u = [t[3] - t[0], t[4] - t[1], t[5] - t[2]], w = [t[6] - t[0], t[7] - t[1], t[8] - t[2]], N = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...N) || 1; for (const x of N) { d.setFloat32(p, x / l, true); p += 4; } for (const x of t) { d.setFloat32(p, x, true); p += 4; } p += 2; } return b; }

const API = { B, V, GAL, SACHTA, ODSTIN, odstin, rng, otisk, rozdel, zeDnu, kupole, postav, svah, cesta, delkaCesty, naCeste, keDni, hlubina, cisla, vyber, relief, sit, stl };
if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.HORA = API;
})();
