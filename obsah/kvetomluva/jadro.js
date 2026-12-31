/* kvetomluva/jadro.js – jádro květomluvy bez DOM (KVETOMLUVA), běží i v node.
   Kytice K = { k: ['ruze.c', …], komu, od, text, s: seed, b: balení, p: papír, u: stuha, n: nálada, m: melodie, d: 'RRRR-MM-DD', v: vadne }.
   Osy a míry jako ve scena.js: cm, y = 0 je úvazek, stonky dolů do −13, květy nahoře; +z míří k divákovi. */
(function () {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports, D = uzel ? require('./data.js') : window.KVETODATA, G = uzel ? require('./kvety.js') : window.KVETY3D;
const PI = Math.PI, ZLATY = 137.508 * PI / 180, MAX = 31, DELKA = { komu: 40, od: 40, text: 700 };
const VOLBY = { b: ['papir', 'stuha', 'vaza'], p: ['kraft', 'bily', 'ruzovy', 'cerny'], u: ['cervena', 'smetana', 'ruzova', 'modra', 'zlata', 'zelena'], n: ['vecer', 'rano', 'svicky', 'mesic'], m: ['', 'eliska', 'ukolebavka', 'gymnopedie', 'valcik', 'kanon', 'narozeniny'] };
const bezDia = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const otisk = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h % 2147483646 + 1; };
const dnesISO = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nova = (o = {}) => ({ k: [], komu: '', od: '', text: '', s: 1, b: 'papir', p: 'kraft', u: 'cervena', n: 'vecer', m: '', d: '', v: 0, ...o });
/** Z čehokoli udělá platnou kytici: neznámé květy a volby zahodí, texty zkrátí. */
function ocisti(o) {
  const K = nova(); if (!o || typeof o !== 'object') return K; K.k = (Array.isArray(o.k) ? o.k : []).map(x => D.najdi(x)).filter(Boolean).slice(0, MAX).map(x => x.kl);
  for (const x of ['komu', 'od', 'text']) K[x] = typeof o[x] === 'string' ? [...o[x].replace(x === 'text' ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, ' ')].slice(0, DELKA[x]).join('') : ''; for (const x in VOLBY) if (VOLBY[x].includes(o[x])) K[x] = o[x];
  const s = Math.floor(Number(o.s)); K.s = s > 0 && s < 2147483646 ? s : 1; K.v = o.v ? 1 : 0; K.d = /^\d{4}-\d\d-\d\d$/.test(o.d) && !isNaN(Date.parse(o.d)) ? o.d : ''; return K;
}

/* ---------- odkaz ---------- */
function doOdkazu(K) { const c = ocisti(K), P = []; for (const x of c.k) { const l = P[P.length - 1]; if (l && l[0] === x) l[1]++; else P.push([x, 1]); } const t = JSON.stringify([1, P.map(([x, n]) => (n > 1 ? x + '*' + n : x)).join(' '), c.komu, c.od, c.text, c.s, ['b', 'p', 'u', 'n', 'm'].map(x => VOLBY[x].indexOf(c[x])).join(''), c.d, c.v]), B = new TextEncoder().encode(t); let s = ''; for (const b of B) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function zOdkazu(t) { try { if (!t || t.length > 8000) return null; const s = atob(t.trim().replace(/-/g, '+').replace(/_/g, '/')), a = JSON.parse(new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0)))); if (!Array.isArray(a) || a[0] !== 1) return null; const k = []; for (const q of String(a[1]).split(' ')) { const [x, n = 1] = q.split('*'); for (let i = 0; i < Math.min(MAX, +n || 1); i++) k.push(x); } const v = String(a[6]), K = ocisti({ k, komu: a[2], od: a[3], text: a[4], s: a[5], ...Object.fromEntries(['b', 'p', 'u', 'n', 'm'].map((x, i) => [x, VOLBY[x][+v[i]]])), d: a[7], v: a[8] }); return K.k.length ? K : null; } catch (e) { return null; } }

/* ---------- řeč ---------- */
/** Pocity ve větě v pořadí, jak zazněly. Zápor „ne“ před slovem citu pocit ruší. */
function rozpoznej(veta, jaz = 'cs') { if (jaz === 'en') { const e = ' ' + String(veta).toLowerCase().replace(/[^a-z]+/g, ' ').replace(/\b(don t|do not) (forget)/g, '$2').replace(/no thank/g, 'refuse') + ' ', V = []; for (const id in D.EN) { const m = e.match(new RegExp(` (?:${D.EN[id]})`)); if (m && !/ (not|don t|never|no) $/.test(e.slice(0, m.index + 1))) V.push([m.index, id]); } return V.sort((a, b) => a[0] - b[0]).map(x => x[1]); } const t = ' ' + bezDia(veta).replace(/[^a-z0-9]+/g, ' ').replace(/\bne dekuj/g, 'odmitam') + ' ', V = []; for (const [id, , , , koreny] of D.P) { const r = new RegExp(`(^| )(ne)?(${koreny.replace(/_/g, ' ')})`, 'g'); let m; while ((m = r.exec(t))) { const zapor = m[2] === 'ne' && id !== 'nezapomen'; if (id === 'nezapomen' && /^zapome/.test(m[3]) && m[2] !== 'ne') continue; if (!zapor) { V.push([m.index, id]); break; } } } return V.sort((a, b) => a[0] - b[0]).map(x => x[1]); }
const pocit = id => { const p = D.P.find(x => x[0] === id); return p ? { id: p[0], ikona: p[1], n: p[2], k: p[3] } : null; };
/** Návrh kytice z pocitů: hlavní pocit nese střed, další ho doplní; počet květů vždy lichý. */
function navrh(pocity, s = 1) {
  const R = G.rng(s * 131 + 7), P = pocity.map(pocit).filter(Boolean).slice(0, 5), k = [], pridej = (kl, n) => { for (let i = 0; i < n; i++) k.push(D.najdi(kl).kl); }; if (!P.length) return [];
  P.forEach((p, i) => { const kv = p.k.map(x => D.najdi(x)), hl = kv.filter(x => !x.druh.zelen), ze = kv.filter(x => x.druh.zelen), a = hl[i || P.length > 1 ? 0 : Math.floor(R() * hl.length) * 0]; if (a) pridej(a.kl, i ? (a.druh.vel > 3.4 ? 1 : 3) : a.druh.vel > 3.4 ? 3 : 5); if (hl[1] && P.length < 3) pridej(hl[1 + Math.floor(R() * (hl.length - 1))].kl, hl[1].druh.vel > 3.4 ? 1 : 2); if (ze.length && (i < 2 || !a)) pridej(ze[Math.floor(R() * ze.length)].kl, 2); });
  if (!P.some(p => p.id === 'odmitnuti')) pridej('zavoj.b', 2); const q = k.filter(x => !D.najdi(x).druh.zelen && !D.najdi(x).druh.vypln); if (q.length && q.length % 2 === 0) k.push(q[0]); return k.slice(0, MAX);
}
/** Květy po druzích s počty, v pořadí přidání. */
function skupiny(k) { const M = new Map(); for (const x of k) M.set(x, (M.get(x) || 0) + 1); return [...M].map(([kl, pocet]) => ({ pocet, ...D.najdi(kl) })); }
const pocetHlav = k => k.filter(x => { const q = D.najdi(x); return q && !q.druh.zelen && !q.druh.vypln; }).length;
/** Co kytice říká: věty podle květů a dvě spojení, která zná jen kniha. */
function reci(k) {
  const S = skupiny(k), ma = x => k.includes(x), V = S.filter(q => q.v.veta).map(q => ({ kl: q.kl, veta: q.v.veta, o: q.v.o, t: q.v.t })), videt = new Set(), ven = V.filter(v => !videt.has(v.veta) && videt.add(v.veta));
  if (ma('ruze.b') && ma('ruze.c')) ven.push({ kl: 'ruze.c+ruze.b', veta: 'Patříme k sobě.', o: ['Rose, White and Red together', 'Unity'], spoj: 1 });
  if (k.filter(x => x === 'ruze.p').length === 2 && k.filter(x => x.startsWith('ruze.') && x !== 'ruze.p' && x !== 'ruze.m').length === 1) ven.push({ kl: 'ruze.p+ruze', veta: 'Ať to zůstane mezi námi.', o: ['Rose, Full-blown, placed over two Buds', 'Secrecy'], spoj: 1 }); return ven;
}
/** Na co upozornit: klíče textů pro rozhraní. */
function varovani(k) { const S = skupiny(k), n = pocetHlav(k), V = []; if (n && n % 2 === 0 && n <= 12) V.push({ typ: 'sudy', n }); for (const q of S) { if (q.v.pozor) V.push({ typ: 'vyznam', kl: q.kl }); if (q.druh.id === 'lilie') V.push({ typ: 'kocky', kl: q.kl }); if (q.druh.id === 'chryzantema') V.push({ typ: 'hroby', kl: q.kl }); } const j = S.filter(q => q.druh.jed); if (j.length) V.push({ typ: 'jed', kly: j.map(q => q.kl) }); const z = V.findIndex(v => v.typ === 'kocky'); return V.filter((v, i) => v.typ !== 'kocky' || i === z); }
/** Kvete druh v daném měsíci? Zeleň po celý rok. */
const kvete = (kl, m) => { const q = D.najdi(kl); return !!q && (!q.druh.m.length || q.druh.m.includes(m)); };
/** Stáří: 0 = čerstvá … 1 = suchá; 6 dní drží, pak asi 10 dní vadne. */
function stari(K, dnes = dnesISO()) { if (!K.v || !K.d) return { dny: 0, uv: 0, stav: 'cerstva' }; const dny = Math.max(0, Math.round((Date.parse(dnes) - Date.parse(K.d)) / 864e5)), x = Math.max(0, Math.min(1, (dny - 6) / 10)); return { dny, uv: x * x * (3 - 2 * x), stav: x <= 0 ? 'cerstva' : x < 1 ? 'vadne' : 'sucha' }; }

/* ---------- vazba ---------- */
const vyskaKv = new Map(), tvary = new Map();
function tvar(kl) { if (!tvary.has(kl)) { const q = D.najdi(kl); tvary.set(kl, G.vytvor(q.tvar, q.v.barvy)); } return tvary.get(kl); }
const vyska = kl => { if (!vyskaKv.has(kl)) vyskaKv.set(kl, tvar(kl).h); return vyskaKv.get(kl); };
/** Rozmístí hlavy na kulovém vrchlíku (relaxace) a natáhne stonky do spirály v úvazku. */
function svaz(k, seed = 1) {
  const R = G.rng(seed * 97 + 11), Q = k.map(kl => ({ kl, q: D.najdi(kl) })).filter(x => x.q), jenZel = Q.every(x => x.q.druh.zelen), hl = Q.filter(x => jenZel || !x.q.druh.zelen), ze = jenZel ? [] : Q.filter(x => x.q.druh.zelen);
  for (const h of hl) { h.vy = !!h.q.druh.vypln && !jenZel; h.m = .94 + .12 * R(); h.r = h.q.druh.vel * h.m * (h.q.v.ot < 1 ? .55 : 1); h.v = R(); }
  const A = hl.reduce((a, h) => a + h.r * h.r * (h.vy ? .45 : 1), 0), Rd = Math.max(2.2, Math.sqrt(A * 1.22)), Rs = Math.max(4.5, Rd / 1.12), poradi = [...hl].sort((a, b) => (a.vy - b.vy) || (b.r * (.55 + b.v * .9) - a.r * (.55 + a.v * .9))), f0 = R() * 6.28;
  poradi.forEach((h, i) => { const ro = Rd * Math.sqrt((i + .15) / poradi.length) * .9, f = f0 + i * ZLATY; h.x = hl.length === 1 ? 0 : ro * Math.cos(f); h.z = hl.length === 1 ? 0 : ro * Math.sin(f); });
  for (let it = 0; it < 420; it++) { const tah = it < 330 ? .012 : 0; for (const h of hl) { h.x -= h.x * tah; h.z -= h.z * tah; } for (let i = 0; i < hl.length; i++) for (let j = i + 1; j < hl.length; j++) { const a = hl[i], b = hl[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3, c = (a.r + b.r) * (a.vy && b.vy ? .8 : a.vy || b.vy ? .58 : .86); if (d < c) { const p = (c - d) / d * .5; a.x -= dx * p; a.z -= dz * p; b.x += dx * p; b.z += dz * p; } } }
  { let sx = 0, sz = 0, w = 0; for (const h of hl) { sx += h.x * h.r; sz += h.z * h.r; w += h.r; } for (const h of hl) { h.x -= sx / (w || 1); h.z -= sz / (w || 1); } }
  const Cy = 13.6 - .5 * Rs, thMax = Math.max(.3, ...hl.map(h => Math.hypot(h.x, h.z) / Rs)), zkr = Math.min(1, 1.28 / thMax), hlavy = [];
  const osaZ = (th, f) => { const s = Math.sin(th), n = [s * Math.cos(f), Math.cos(th) + .22, s * Math.sin(f)], l = Math.hypot(...n); return n.map(x => x / l); };
  for (const h of hl) { const ro = Math.hypot(h.x, h.z), th = ro / Rs * zkr, f = ro > 1e-6 ? Math.atan2(h.z, h.x) : PI / 2, vys = vyska(h.kl), osa = osaZ(th, f), rs = Rs / zkr ** .0 + (h.vy ? 1.4 : (h.v - .5) * 1.3), sn = jenZel ? vys * .55 : vys > 5.8 ? vys * .5 : Math.min(1.6, vys * .35), p = [Math.sin(th) * Math.cos(f) * rs, Cy + Math.cos(th) * rs, Math.sin(th) * Math.sin(f) * rs].map((x, i) => x - osa[i] * sn);
    const n = Math.hypot(osa[0], osa[2]) > .03 ? [-osa[0], -osa[2]] : [0, -1], svisly = ['maceska', 'fialka'].includes(h.q.druh.id); hlavy.push({ kl: h.kl, p, osa, ot: svisly ? Math.atan2(n[0], n[1]) + (R() - .5) * .3 : R() * 6.28, zp: Math.min(1, .15 + .55 * th + .3 * R()), s: R() * 6, m: h.m, r: h.r, zel: jenZel, vy: h.vy }); }
  /* zeleň: z každého kusu tři snítky po obvodu */
  const poc = ze.length * 3, okraj = thMax * zkr; ze.forEach((z, i) => { for (let j = 0; j < 3; j++) { const n = i + j * ze.length, f = f0 + 1 + n / poc * 2 * PI + (R() - .5) * .25, vys = vyska(z.kl), th = Math.min(1.42, okraj + .16 + .12 * R() - (n % 4 === 3 ? .3 : 0)), osa = osaZ(th * .62, f), rs = Rs + 2.2 + 1.5 * R(), m = .86 + .16 * R(), p = [Math.sin(th) * Math.cos(f) * rs, Cy + Math.cos(th) * rs, Math.sin(th) * Math.sin(f) * rs].map((x, q) => x - osa[q] * vys * m * .78); hlavy.push({ kl: z.kl, p, osa, ot: Math.atan2(osa[0], osa[2]), zp: .1, s: R() * 6, m, r: z.q.druh.vel, zel: true }); } });
  const rk = Math.min(17, Math.max(4.6, ...hlavy.filter(h => !h.zel || jenZel).map(h => Math.hypot(h.p[0], h.p[2]) + h.r * .62)));
  /* patky zeleně se drží uvnitř kornoutu (stejný tvar jako papír ve scena.js) */
  for (const h of hlavy) if (h.zel) { h.p[1] = Math.max(4.5, h.p[1]); const q = Math.hypot(h.p[0], h.p[2]), so = Math.hypot(h.osa[0], h.osa[2]); let pr = 0; for (const s of [0, 2, 4, 6]) { const y = h.p[1] + h.osa[1] * s; if (y < 11.5) pr = Math.max(pr, q + so * s + 1.7 - (1.75 + (rk * .92 - 1.75) * Math.pow(y / 14, .82))); } if (pr > 0 && q > 0) { const k = Math.max(.12, 1 - pr / q); h.p[0] *= k; h.p[2] *= k; } }
  const vrch = Math.max(...hlavy.map(h => h.p[1] + h.osa[1] * vyska(h.kl) * h.m), 14);
  return { hlavy, stonky: stonky(hlavy, seed), rk, vrch, uvaz: 1.6 * Math.min(1, Math.sqrt(hlavy.length / 12)) + .3 };
}
const SILNE = { slunecnice: .3, lilie: .24, hyacint: .3, ruze: .2, pivonka: .22, chryzantema: .2, tulipan: .22, narcis: .2, kosatec: .24 };
function stonky(hlavy, seed) {
  const B = new G.Stavba(seed + 40), R = G.rng(seed * 31 + 3), N = hlavy.length; hlavy.forEach((h, i) => {
    const id = h.kl.split('.')[0], r = SILNE[id] || (h.zel || h.vy ? .09 : .13), f = Math.atan2(h.p[2], h.p[0]), q = (.1 + 1.5 * Math.sqrt((i + .5) / N)) * Math.min(1, Math.sqrt(N / 12)), T = [q * Math.cos(f + .5), 0, q * Math.sin(f + .5)], K = [-Math.cos(f + .2) * (1 + 1.5 * q / 1.6), -12.6 - 1.4 * R(), -Math.sin(f + .2) * (1 + 1.5 * q / 1.6)], P = h.p, L = Math.hypot(P[0] - T[0], P[1], P[2] - T[2]), sm = [K[0] - T[0], K[1], K[2] - T[2]].map(x => x / 13), a = P.map((x, j) => x - h.osa[j] * L * .36), b = T.map((x, j) => x - sm[j] * L * .3), V = [];
    for (let j = 0; j <= 9; j++) { const t = j / 9, u = 1 - t; V.push([0, 1, 2].map(x => u * u * u * P[x] + 3 * u * u * t * a[x] + 3 * u * t * t * b[x] + t * t * t * T[x])); } V.push(T.map((x, j) => (x + K[j]) / 2), K); const c = h.zel && !['ctyrlistek', 'psenice', 'bazalka', 'kapradi'].includes(id) ? G.hex('#6b5636') : G.mix(G.Z.stonek, G.Z.list, R() * .7); B.trubka(V, r, s => G.mix(c, c.map(x => x * .62), s), 6, r * 1.1);
    if (!h.zel && !h.vy) for (let j = 0; j < 2; j++) { const l = new G.Stavba(seed + i * 3 + j), o = V[2 + j * 2], fi = f + (j ? 1.9 : -1.2) + R(); l.listek({ L: 3.6 + 1.6 * R(), W: .75 + .35 * R(), r0: 0, prof: 'kapka', u: [42, 16, 34], up: [42, 16, 34], c: .35, cp: .35, delP: 1, vln: .05, barva: (s, t) => G.mix(G.Z.list, G.mix(G.Z.list, [.4, .55, .25], .5), 1 - G.sm(0, .12, Math.abs(t))), ns: 6, nt: 4 }); B.vloz(l, o, [Math.cos(fi) * .25, 1, Math.sin(fi) * .25], -fi, 1); }
  }); return G.zStavby(B);
}

/* ---------- objednávka ---------- */
/** Seznam pro květinářství: řádky {n, varianta, pocet, lat, m, jed}. */
const objednavka = k => skupiny(k).map(q => ({ kl: q.kl, n: q.druh.n, varianta: q.v.n, pocet: q.pocet, lat: q.druh.lat, m: q.druh.m, jed: !!q.druh.jed }));
const API = { MAX, DELKA, VOLBY, nova, ocisti, doOdkazu, zOdkazu, rozpoznej, pocit, navrh, skupiny, pocetHlav, reci, varovani, kvete, stari, svaz, tvar, vyska, otisk, dnesISO, objednavka, bezDia };
if (uzel) module.exports = API; else window.KVETOMLUVA = API;
})();
