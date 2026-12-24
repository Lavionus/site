/* Mahjong pasiáns – rozložení, řešitelné rozdání, nápověda (bez DOM, test _test/mahjong_test.js).
   Poloha kamene {x, y, z}: x, y v půlkách kamene (kámen zabírá 2 × 2), z = patro. Druh 0–35; shodu určuje jen druh,
   u květin (34) a ročních období (35) se obrázky liší podle varianty 0–3. */
(function (koren) {
'use strict';
const mapa = r => { const o = []; r.forEach((s, y) => [...s].forEach((c, x) => { for (let z = 0; z < (c === '.' ? 0 : +c); z++) o.push({ x: x * 2, y: y * 2, z }); })); if (o.length % 2) { const v = o.reduce((a, b) => b.z > a.z || b.z === a.z && b.y > a.y ? b : a); o.splice(o.indexOf(v), 1); } return o; };
const blok = (s, v, z, X, Y) => { const o = []; for (let y = 0; y < v; y++) for (let x = 0; x < s; x++) o.push({ x: X - s + x * 2, y: Y - v + y * 2, z }); return o; };
const ROZLOZENI = {
  zahradka: { nazev: '🌱 Zahrádka', kameny: () => mapa(['122221', '223322', '234432', '223322', '122221']) },
  zelva: { nazev: '🐢 Želva', kameny: () => [...[12, 8, 10, 12, 12, 10, 8, 12].flatMap((s, y) => blok(s, 1, 0, 14, y * 2 + 1)), { x: 0, y: 7, z: 0 }, { x: 26, y: 7, z: 0 }, { x: 28, y: 7, z: 0 }, ...blok(6, 6, 1, 14, 8), ...blok(4, 4, 2, 14, 8), ...blok(2, 2, 3, 14, 8), { x: 13, y: 7, z: 4 }] },
  pyramida: { nazev: '🔺 Pyramida', kameny: () => [...blok(10, 8, 0, 10, 8), ...blok(8, 6, 1, 10, 8), ...blok(4, 4, 2, 10, 8)] },
  motyl: { nazev: '🦋 Motýl', kameny: () => mapa(['22.....22', '2321.1232', '233212332', '.2332332.', '..13431..', '.2332332.', '2332.2332', '221...122']) },
  srdce: { nazev: '❤️ Srdce', kameny: () => mapa(['.221.122.', '233323332', '234434432', '234444432', '.2344432.', '..23432..', '...232...', '....2....']) },
  kocka: { nazev: '🐱 Kočka', kameny: () => mapa(['2.......2', '32.....23', '332222233', '231222132', '222232222', '212111212', '.2221222.', '...222...']) },
  ryba: { nazev: '🐟 Ryba', kameny: () => mapa(['...1221...2', '.12332211.3', '2334433332.', '1334443322.', '.12332211.3', '...1221...2']) },
  hrad: { nazev: '🏰 Hrad', kameny: () => mapa(['3.3.....3.3', '333.3.3.333', '33322222333', '22211111222', '22221.12222', '33321.12333']) },
  brana: { nazev: '⛩️ Brána', kameny: () => mapa(['12222222221', '..2333332..', '..3.....3..', '.232222232.', '..3.....3..', '..3.....3..', '..3.....3..', '.232...232.']) }
};
/* na výšku orientovaný displej: prohodit osy */
const otoc = K => K.map(k => ({ x: k.y, y: k.x, z: k.z })); const rozmer = K => ({ x0: Math.min(...K.map(k => k.x)), x1: Math.max(...K.map(k => k.x)) + 2, y0: Math.min(...K.map(k => k.y)), y1: Math.max(...K.map(k => k.y)) + 2, z: Math.max(...K.map(k => k.z)) + 1 });
/* kdo komu překáží */
function vazby(K) { return K.map((a, i) => { const nad = [], vlevo = [], vpravo = []; K.forEach((b, j) => { if (i === j) return; const dy = Math.abs(a.y - b.y) < 2; if (b.z === a.z + 1 && dy && Math.abs(a.x - b.x) < 2) nad.push(j); if (b.z === a.z && dy) { if (b.x === a.x - 2) vlevo.push(j); if (b.x === a.x + 2) vpravo.push(j); } }); return { nad, vlevo, vpravo }; }); }
const volny = (V, je, i) => !!je[i] && !V[i].nad.some(j => je[j]) && (!V[i].vlevo.some(j => je[j]) || !V[i].vpravo.some(j => je[j]));
const volne = (V, je) => { const o = []; for (let i = 0; i < V.length; i++) if (volny(V, je, i)) o.push(i); return o; };
/* pozpátku: kameny se z plného stolu odebírají po dvojicích a každá dvojice dostane stejný druh → vždy existuje řešení */
function rozdej(V, je, dvojice, R, pokusu = 60) {
  const zb = je.reduce((a, b) => a + (b ? 1 : 0), 0); for (let p = 0; p < pokusu; p++) { const s = je.slice(), d = dvojice.slice(), vys = new Array(V.length).fill(null), poradi = []; for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } let n = 0; while (n < zb) { const f = volne(V, s); if (f.length < 2) break; const vaha = i => (V[i].nad.length ? 1 : 1) + R() * 3 + (s.length ? .25 * zakryva(V, s, i) : 0); f.sort((a, b) => 0 * (a - b)); const vh = new Map(f.map(i => [i, vaha(i)])); f.sort((a, b) => vh.get(b) - vh.get(a)); const [a, b] = f, q = d[n / 2]; vys[a] = q[0]; vys[b] = q[1]; s[a] = s[b] = 0; poradi.push([a, b]); n += 2; } if (n === zb) return { druhy: vys, poradi }; } return null;
}
/* kolik kamenů by se odebráním uvolnilo */
function zakryva(V, s, i) { if (!V[i].pod) { V.forEach(v => { v.pod = []; }); V.forEach((v, a) => v.nad.forEach(j => V[j].pod.push(a))); } let n = 0; for (const j of V[i].pod) if (s[j]) n++; return n; }
function sada(n, R) { const d = []; for (let k = 0; k < 34; k++) d.push([[k, 0], [k, 0]], [[k, 0], [k, 0]]); for (const k of [34, 35]) { const v = [0, 1, 2, 3].sort(() => R() - .5); d.push([[k, v[0]], [k, v[1]]], [[k, v[2]], [k, v[3]]]); } if (n / 2 >= d.length) return d.slice(0, n / 2); const druhy = Array.from({ length: 36 }, (_, i) => i); for (let i = 35; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [druhy[i], druhy[j]] = [druhy[j], druhy[i]]; } const o = []; for (const k of druhy) { o.push(d[k * 2], d[k * 2 + 1]); if (o.length >= n / 2) break; } return o.slice(0, n / 2); }

class Hra {
  constructor(rozlozeni, R, naVysku) { this.rozlozeni = rozlozeni; this.naVysku = !!naVysku; let K = ROZLOZENI[rozlozeni].kameny(); if (naVysku) K = otoc(K); this.K = K; this.V = vazby(K); this.je = K.map(() => 1); this.tahy = []; const r = rozdej(this.V, this.je, sada(K.length, R), R); this.druhy = r.druhy; this.reseni = r.poradi; }
  static z(s) { try { if (!ROZLOZENI[s.rozlozeni]) return null; const h = Object.create(Hra.prototype); h.rozlozeni = s.rozlozeni; h.naVysku = !!s.naVysku; h.K = ROZLOZENI[s.rozlozeni].kameny(); if (h.naVysku) h.K = otoc(h.K); h.V = vazby(h.K); if (s.druhy.length !== h.K.length || s.je.length !== h.K.length) return null; if (!s.druhy.every(d => Array.isArray(d) && d[0] >= 0 && d[0] < 36 && d[1] >= 0 && d[1] < 4)) return null; h.druhy = s.druhy; h.je = [...s.je].map(Number); h.tahy = Array.isArray(s.tahy) ? s.tahy : []; h.reseni = []; return h; } catch { return null; } }
  uloz() { return { rozlozeni: this.rozlozeni, naVysku: this.naVysku, druhy: this.druhy, je: this.je.join(''), tahy: this.tahy }; }
  get zbyva() { return this.je.reduce((a, b) => a + b, 0); }
  volny(i) { return volny(this.V, this.je, i); }
  sedi(a, b) { return a !== b && this.druhy[a][0] === this.druhy[b][0]; }
  odeber(a, b) { if (!this.sedi(a, b) || !this.volny(a) || !this.volny(b)) return false; this.je[a] = this.je[b] = 0; this.tahy.push([a, b]); return true; }
  zpet() { const t = this.tahy.pop(); if (!t) return null; if (t.druhy) { this.druhy = t.druhy; return { zamichani: true }; } this.je[t[0]] = this.je[t[1]] = 1; return t; }
  pary() { const f = volne(this.V, this.je), o = []; for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (this.sedi(f[i], f[j])) o.push([f[i], f[j]]); return o; }
  /* zkouší dohrát: vrátí {par, jiste}; jiste = tenhle tah vede k vyklizení stolu */
  napoveda(R = Math.random, pokusu = 220) {
    const pr = this.pary(); if (!pr.length) return null; const { V, druhy } = this, zb = this.zbyva;
    for (let p = 0; p < pokusu; p++) { const s = this.je.slice(); let n = zb, prvni = null; while (n) { const f = volne(V, s), sk = new Map(); for (const i of f) { const k = druhy[i][0]; (sk.get(k) || sk.set(k, []).get(k)).push(i); } let nej = null, nv = -1; for (const g of sk.values()) { if (g.length < 2) continue; for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) { const v = (g.length === 4 ? 6 : 0) + (zakryva(V, s, g[a]) + zakryva(V, s, g[b])) * .8 + R() * (1 + p * .06); if (v > nv) { nv = v; nej = [g[a], g[b]]; } } } if (!nej) break; s[nej[0]] = s[nej[1]] = 0; n -= 2; prvni = prvni || nej; } if (!n) return { par: prvni, jiste: true }; }
    return { par: pr[Math.floor(R() * pr.length)], jiste: false };
  }
  /* zbylé kameny se promíchají tak, aby šly dohrát; null = zbytek už dohrát nejde nijak (kameny leží na sobě) */
  zamichej(R = Math.random) { const sk = new Map(); this.je.forEach((v, i) => { if (v) { const d = this.druhy[i]; (sk.get(d[0]) || sk.set(d[0], []).get(d[0])).push(d); } }); const dv = []; for (const g of sk.values()) for (let i = 0; i + 1 < g.length; i += 2) dv.push([g[i], g[i + 1]]); const r = rozdej(this.V, this.je, dv, R, 200); if (!r) return null; const st = this.druhy; this.druhy = st.map((d, i) => this.je[i] ? r.druhy[i] : d); this.tahy.push({ druhy: st }); return true; }
}
koren.MAHJONG = { Hra, ROZLOZENI, rozmer, vazby, volne, otoc };
if (typeof module !== 'undefined') module.exports = koren.MAHJONG;
})(typeof window !== 'undefined' ? window : globalThis);
