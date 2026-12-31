/* ohnostroj/jadro.js – ohňostroj bez DOM (OHNO): druhy raket, let s odporem vzduchu, choreografie na hudbu, zápis do odkazu.
   Délky jsou v metrech, časy v sekundách; představení je seznam výbuchů U = [{t setiny s, d druh, x 0–63, v 0–31, k kalibr, a, b barvy, n nápis}]. */
(function () {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports;
const G = 9.81, SIRE = 165, VMIN = 62, VMAX = 255;   // střílí se do ±165 m od středu, výbuch 62–255 m nad zemí
/** Ráže koule: mm a poloměr rozletu v metrech (střed rozmezí uváděných výrobci). */
const RAZE = [[75, 19], [100, 28], [125, 39], [150, 52], [200, 72], [250, 94], [300, 118]];
/** Barvy: pořadí je v odkazech, přidávat jen na konec. c = lineární RGB světla. */
const BARVY = [
  { id: 'cervena', n: 'Červená', l: 'stroncium', c: [1, .022, .012], h: '#ff4a3c' },
  { id: 'oranzova', n: 'Oranžová', l: 'vápník', c: [1, .2, .008], h: '#ff9030' },
  { id: 'zluta', n: 'Žlutá', l: 'sodík', c: [1, .6, .035], h: '#ffd84a' },
  { id: 'zelena', n: 'Zelená', l: 'baryum', c: [.03, 1, .06], h: '#4fe56a' },
  { id: 'modra', n: 'Modrá', l: 'měď', c: [.02, .1, 1], h: '#5a83ff' },
  { id: 'fialova', n: 'Fialová', l: 'stroncium a měď', c: [.42, .03, 1], h: '#b266ff' },
  { id: 'bila', n: 'Bílá', l: 'hořčík a hliník', c: [.95, .95, 1], h: '#ffffff' },
  { id: 'zlata', n: 'Zlatá', l: 'dřevěné uhlí a železo', c: [1, .4, .07], h: '#ffb84d' },
  { id: 'stribrna', n: 'Stříbrná', l: 'titan', c: [.72, .82, 1], h: '#dbe6ff' },
  { id: 'ruzova', n: 'Růžová', l: 'stroncium a hořčík', c: [1, .1, .3], h: '#ff7fb0' },
  { id: 'tyrkysova', n: 'Tyrkysová', l: 'baryum a měď', c: [.01, .85, .62], h: '#3fe0d0' },
];
const bi = id => BARVY.findIndex(b => b.id === id);
/* Druhy: pořadí je v odkazech. r násobek poloměru, k odpor (1/s), g tíže na hvězdy, z život, stopa [počet, krok s, dohasnutí s], p velikost, tr třpyt 0–1,
   js jiskry vlastní barvou (0) / zlatě (1) / stříbrně (2), drz = jak dlouho visí bez pádu, start = odkud (koule|zem|cara), hluk 0–1 */
const DRUHY = [
  { id: 'pivonka', n: 'Pivoňka', i: '🌸', r: 1, k: 1.9, g: 5, z: 2.1, s: [4, .03, .1], p: 2.5, tr: .1, js: 0, hluk: .7, pop: 'Koule barevných hvězd bez ohonů. Nejběžnější druh.' },
  { id: 'chryzantema', n: 'Chryzantéma', i: '🌼', r: 1.05, k: 1.6, g: 5, z: 2.5, s: [18, .035, .5], p: 2.1, tr: .2, js: 0, hluk: .8, pop: 'Koule, ve které za sebou každá hvězda nechává stopu jisker.' },
  { id: 'vrba', n: 'Smuteční vrba', i: '🌿', r: 1, k: 1.25, g: 7.5, z: 5.2, s: [26, .06, 1.1], p: 1.8, tr: .35, js: 1, hluk: .5, pop: 'Dlouho hoří a její větve klesají skoro k zemi.' },
  { id: 'kamuro', n: 'Kamuro', i: '✨', r: 1.15, k: 1.35, g: 6, z: 4.4, s: [24, .05, 1.2], p: 1.8, tr: .8, js: 1, hluk: .8, pop: 'Hustá třpytivá koruna. Jméno má podle japonského dětského účesu.' },
  { id: 'palma', n: 'Palma', i: '🌴', r: 1.15, k: 1.3, g: 9, z: 2.9, s: [26, .032, .75], p: 3.1, tr: .3, js: 1, hluk: .7, pop: 'Několik silných zlatých listů a pod nimi kmen.' },
  { id: 'prsten', n: 'Prsten', i: '⭕', r: 1, k: 1.7, g: 4, z: 2.2, s: [5, .03, .14], p: 2.7, tr: .1, js: 0, hluk: .6, pop: 'Hvězdy naskládané v kouli do jednoho kruhu.' },
  { id: 'saturn', n: 'Saturn', i: '🪐', r: 1, k: 1.8, g: 4, z: 2.4, s: [5, .03, .14], p: 2.4, tr: .1, js: 0, hluk: .7, pop: 'Koule jedné barvy s prstencem druhé.' },
  { id: 'srdce', n: 'Srdce', i: '💗', r: 1.05, k: 2.2, g: 5, z: 3, drz: .9, s: [4, .03, .12], p: 2.8, tr: .15, js: 0, hluk: .5, pop: 'Obrazec natočený k divákům. Ve skutečnosti se to daří jen někdy.' },
  { id: 'hvezda', n: 'Hvězda', i: '⭐', r: 1.05, k: 2.2, g: 5, z: 2.7, drz: .7, s: [4, .03, .12], p: 2.8, tr: .15, js: 0, hluk: .5, pop: 'Pěticípý obrys.' },
  { id: 'kriz', n: 'Kříže', i: '❇️', r: 1, k: 1.3, g: 5, z: 2.2, deti: 4, s: [14, .032, .3], p: 2.3, tr: .1, js: 0, hluk: .7, pop: 'Každá hvězda se ve vzduchu rozskočí na čtyři. Odborně crossette.' },
  { id: 'praskavka', n: 'Praskavka', i: '🎇', r: 1, k: 1.6, g: 5, z: 2.7, deti: 5, s: [6, .03, .16], p: 1.9, tr: .9, js: 1, hluk: .7, prask: 1, pop: 'Hvězdy nakonec s praskotem vybuchnou.' },
  { id: 'dvojita', n: 'Koule v kouli', i: '🔮', r: 1, k: 1.8, g: 5, z: 2.4, s: [6, .032, .16], p: 2.4, tr: .1, js: 0, hluk: .8, pop: 'Uvnitř velké koule hoří menší v jiné barvě.' },
  { id: 'promena', n: 'Proměna', i: '🎨', r: 1, k: 1.8, g: 5, z: 2.8, zm: .48, s: [6, .032, .18], p: 2.5, tr: .1, js: 0, hluk: .8, pop: 'Hvězda má dvě vrstvy, takže za letu změní barvu.' },
  { id: 'mina', n: 'Mina', i: '⛲', r: 1.5, k: 1.5, g: 9, z: 2, start: 'zem', s: [10, .03, .28], p: 2.2, tr: .2, js: 0, hluk: .5, pop: 'Vylétne rovnou ze země jako vějíř.' },
  { id: 'komety', n: 'Komety', i: '☄️', r: 2.1, k: .75, g: 9.8, z: 2.7, start: 'zem', s: [30, .03, .6], p: 3.4, tr: .3, js: 0, hluk: .35, pop: 'Pět svítících koulí s dlouhým ohonem.' },
  { id: 'dunivka', n: 'Dunivka', i: '💥', r: .55, k: 3, g: 3, z: .55, s: [3, .02, .08], p: 2.2, tr: .6, js: 2, hluk: 1, pop: 'Bílý záblesk a rána. Hodí se do finále.' },
  { id: 'vlocka', n: 'Vločka', i: '❄️', r: 1.1, k: 2.2, g: 4, z: 3, drz: .8, s: [4, .03, .14], p: 2.3, tr: .5, js: 0, hluk: .4, pop: 'Šest ramen ledového krystalu.' },
  { id: 'motyl', n: 'Motýl', i: '🦋', r: 1.1, k: 2.2, g: 5, z: 2.8, drz: .7, s: [4, .03, .12], p: 2.5, tr: .15, js: 0, hluk: .5, pop: 'Křídla jednou barvou, tělo druhou.' },
  { id: 'vodopad', n: 'Vodopád', i: '🌊', r: 1.6, k: 1.1, g: 11, z: 2.6, start: 'cara', trva: 5, s: [12, .05, .5], p: 1.9, tr: .7, js: 2, hluk: .15, pop: 'Závěs jisker zapálený na laně.' },
  { id: 'usmev', n: 'Úsměv', i: '🙂', r: 1, k: 2.2, g: 5, z: 3, drz: 1, s: [4, .03, .12], p: 2.8, tr: .1, js: 0, hluk: .4, pop: 'Pro dobrou náladu.' },
  { id: 'napis', n: 'Nápis', i: '💬', r: 1, k: 2.6, g: 3.2, z: 5.4, drz: 3.4, s: [3, .03, .12], p: 1.95, tr: .25, js: 0, hluk: .35, pop: 'Vaše slova složená z hvězd.' },
];
const di = id => DRUHY.findIndex(d => d.id === id), NAPIS = di('napis');
const MISTA = ['praha', 'hory', 'vesnice', 'more'], STYLY = ['zlaty', 'barevny', 'laska', 'mraz', 'trikolora'];
/** Skladby: pořadí je v odkazech. První je vlastní přepis skotské lidové, zbytek z hracího strojku. */
const AULD = { id: 'auld', n: 'Auld Lang Syne', a: 'skotská lidová', s: '30', t: 200, m: 8, p: 2, krat: 2, krok: 1, hlasy: [{ od: 60, ly: "c4 f4. f8 f4 a g4. f8 g4 a8 g f4. f8 a4 c d2. d4 c4. a8 a4 f g4. f8 g4 a8 g f4. d8 d4 c f2. d'4 c4. a8 a4 f g4. f8 g4 d' c4. a8 a4 c d2. d4 c4. a8 a4 f g4. f8 g4 a8 g f4. d8 d4 c f2." }], ak: 'F C7 F Bb F C7 Bb/C7 F F C7 F Bb F C7 Bb/C7 F' };
const SKLADBY = ['auld', 'radost', 'vltava', 'noc', 'narodil', 'rolnicky', 'valcik', 'kanon', 'narozeniny', 'eliska', 'menuet', 'gymnopedie', 'ukolebavka', 'scarborough', 'pes', 'nic'];
const MAXU = 240, MAXT = 18000, ZVUKY = ['vse', 'tise', 'hudba'];

const mez = (x, a, b) => Math.min(b, Math.max(a, x)), cele = (x, a, b, z) => { x = Math.round(+x); return Number.isFinite(x) ? mez(x, a, b) : z; };
const rng = s => { s = (s >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) | 0; let q = Math.imul(s ^ (s >>> 15), 1 | s); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; }; };
const xM = x => (x / 63 * 2 - 1) * SIRE, vM = v => VMIN + (VMAX - VMIN) * v / 31, xZ = m => cele((m / SIRE + 1) / 2 * 63, 0, 63, 32), vZ = m => cele((m - VMIN) / (VMAX - VMIN) * 31, 0, 31, 16);

/* ---------- let ---------- */
/** Dráha s odporem úměrným rychlosti: poloha po čase t z počátku rychlostí v0 (jedna osa), a = zrychlení. */
const draha = (v0, k, a, t) => { const e = (1 - Math.exp(-k * t)) / k; return v0 * e + a / k * (t - e); };
const rychlost = (v0, k, a, t) => { const q = Math.exp(-k * t); return v0 * q + a / k * (1 - q); };
const KV = .32;   // odpor stoupající koule
/** Výstup do výšky h: čas do vrcholu a úsťová rychlost. */
function vystup(h) { const V = T => G / (KV * KV) * (Math.exp(KV * T) - 1) - G * T / KV; let a = 0, b = 12; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (V(m) < h) a = m; else b = m; } const T = (a + b) / 2; return { T, v0: G / KV * (Math.exp(KV * T) - 1) }; }
/** Kdy se musí zapálit, aby vybuchla v čase t (s). */
const odpal = u => u.t / 100 - (DRUHY[u.d].start ? 0 : vystup(vM(u.v)).T);
const zivot = d => { const D = DRUHY[d]; return D.z * 1.15 + (D.trva || 0) + D.s[0] * D.s[1] + D.s[2] * 2.5; };
const polomer = u => RAZE[u.k][1] * DRUHY[u.d].r;

/* ---------- tvary: jen počáteční rychlosti (jednotková koule → násobí se poloměrem) ---------- */
const N = 11;   // čísel na hvězdu: vx vy vz | dx dy dz ts | život výběr semínko zrod
function tvar(druh, seme, body) {
  const d = DRUHY[druh], R = rng(seme * 7919 + druh * 131 + 1), H = [];
  const pis = (v, o = {}) => H.push(v[0], v[1], v[2], ...(o.d || [0, 0, 0]), o.ts || 0, d.z * (o.z || 1) * (.86 + R() * .26), o.b || 0, R(), o.zr || 0);
  const koule = (n, r, o = {}) => { const f = Math.PI * (3 - Math.sqrt(5)), po = R() * 6.28; for (let i = 0; i < n; i++) { const y = 1 - (i + .5) / n * 2, q = Math.sqrt(1 - y * y), u = i * f + po, s = r * (1 + (R() - .5) * (o.roz || .09)); pis([Math.cos(u) * q * s, y * s, Math.sin(u) * q * s], o); } };
  const cara = (B, krok, o) => { for (let i = 0; i + 1 < B.length; i++) { const [a, b] = [B[i], B[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / krok)); for (let j = 0; j < n; j++) pis([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n, (R() - .5) * .05], o); } };
  const krivka = (f, n, o) => { const B = []; for (let i = 0; i <= 400; i++) B.push(f(i / 400)); let l = 0; const L = [0]; for (let i = 1; i < B.length; i++) L.push(l += Math.hypot(B[i][0] - B[i - 1][0], B[i][1] - B[i - 1][1])); let j = 0; for (let i = 0; i < n; i++) { const c = l * i / n; while (L[j + 1] < c) j++; const q = (c - L[j]) / (L[j + 1] - L[j] || 1); pis([B[j][0] + (B[j + 1][0] - B[j][0]) * q, B[j][1] + (B[j + 1][1] - B[j][1]) * q, (R() - .5) * .05], o); } };
  switch (d.id) {
    case 'pivonka': koule(190, 1); break;
    case 'chryzantema': koule(130, 1, { roz: .05 }); break;
    case 'vrba': koule(84, 1, { roz: .25 }); break;
    case 'kamuro': koule(150, 1, { roz: .3 }); break;
    case 'palma': for (let i = 0; i < 11; i++) { const u = i / 11 * 6.283 + R() * .3, y = .34 + R() * .5, q = Math.sqrt(1 - y * y * .7); for (let j = 0; j < 3; j++) pis([Math.cos(u) * q * (1 - j * .03), y * (1 - j * .03), Math.sin(u) * q * (1 - j * .03)], { z: 1 - j * .1 }); } for (let i = 0; i < 26; i++) { const u = R() * 6.283, q = R() * .34; pis([Math.cos(u) * q, (R() - .4) * .4, Math.sin(u) * q], { b: 1, z: .62 }); } break;
    case 'prsten': for (let i = 0; i < 64; i++) { const u = i / 64 * 6.283; pis([Math.cos(u), Math.sin(u), 0]); } for (let i = 0; i < 26; i++) { const u = i / 26 * 6.283; pis([Math.cos(u) * .42, Math.sin(u) * .42, 0], { b: 1 }); } break;
    case 'saturn': koule(110, .55); for (let i = 0; i < 84; i++) { const u = i / 84 * 6.283, q = 1.12 + (i % 2) * .07; pis([Math.cos(u) * q, 0, Math.sin(u) * q], { b: 1 }); } break;
    case 'srdce': { const f = q => { const u = q * 6.2832, s = Math.sin(u); return [16 * s * s * s / 16.5, (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u) + 2.4) / 16.5]; }; krivka(f, 92); krivka(q => f(q).map(x => x * .62), 48, { b: 1 }); break; }
    case 'hvezda': { const B = []; for (let i = 0; i <= 10; i++) { const u = i / 10 * 6.2832 + Math.PI / 2, r = i % 2 ? .42 : 1.05; B.push([Math.cos(u) * r, Math.sin(u) * r]); } cara(B, .075); koule(22, .22, { b: 1 }); break; }
    case 'kriz': { const f = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < 20; i++) { const y = 1 - (i + .5) / 10, q = Math.sqrt(Math.max(0, 1 - y * y)), u = i * f, po = R() * 1.57, ts = .72 + R() * .12; for (let j = 0; j < 4; j++) { const w = po + j * Math.PI / 2; pis([Math.cos(u) * q * .95, y * .95, Math.sin(u) * q * .95], { ts, d: [Math.cos(w) * .5, Math.sin(w) * .5, 0], b: 1 }); } } break; }
    case 'praskavka': { const f = Math.PI * (3 - Math.sqrt(5)); for (let i = 0; i < 74; i++) { const y = 1 - (i + .5) / 37, q = Math.sqrt(Math.max(0, 1 - y * y)), u = i * f, ts = 1.35 + R() * 1.05, s = .9 + R() * .2, h = []; for (let j = 0; j < 5; j++) { const a = R() * 6.283, b = R() * 2 - 1, r = .22 * Math.sqrt(1 - b * b); h.push([Math.cos(a) * r, b * .22, Math.sin(a) * r]); } for (const x of h) { pis([Math.cos(u) * q * s, y * s, Math.sin(u) * q * s], { ts, d: x, b: 1 }); H[H.length - 4] = ts + .34; } } break; }
    case 'dvojita': koule(150, 1); koule(80, .48, { b: 1 }); break;
    case 'promena': koule(180, 1); break;
    case 'mina': for (let i = 0; i < 90; i++) { const u = R() * 6.283, q = Math.pow(R(), .7) * .42, s = .5 + R() * .62; pis([Math.cos(u) * q * s, s, Math.sin(u) * q * s * .5], { b: i % 3 ? 0 : 1 }); } break;
    case 'komety': for (let i = 0; i < 5; i++) { const u = (i - 2) * .27; pis([Math.sin(u) * 1.02, Math.cos(u) * 1.02, 0], { b: i % 2 }); } break;
    case 'dunivka': koule(70, 1, { roz: .8 }); break;
    case 'vlocka': for (let i = 0; i < 6; i++) { const u = i * Math.PI / 3 + Math.PI / 2, c = Math.cos(u), s = Math.sin(u); for (let j = 1; j <= 11; j++) pis([c * j / 11, s * j / 11, 0], { b: j > 8 ? 1 : 0 }); for (const [r, l] of [[.42, .24], [.68, .3]]) for (const z of [-1, 1]) for (let j = 1; j <= 4; j++) { const w = u + z * Math.PI / 3; pis([c * r + Math.cos(w) * l * j / 4, s * r + Math.sin(w) * l * j / 4, 0], { b: 1 }); } } break;
    case 'motyl': { const kr = (q, z) => { const u = q * Math.PI, dolni = q > .5, r = .2 + (dolni ? .72 : 1.02) * Math.pow(Math.abs(Math.sin(2 * u)), .8); return [z * Math.sin(u) * r * 1.2, Math.cos(u) * r]; }; for (const z of [-1, 1]) { krivka(q => kr(q, z), 62); krivka(q => kr(q, z).map(x => x * .55), 22, { b: 1 }); } for (let i = 0; i < 9; i++) pis([0, .34 - i * .09, 0], { b: 1 }); for (const z of [-1, 1]) for (let i = 1; i < 6; i++) pis([z * i * .055, .36 + i * .075, 0], { b: 1 }); break; }
    case 'vodopad': for (let i = 0; i < 620; i++) pis([(R() - .5) * .16, -R() * .12, (R() - .5) * .1], { d: [R() * 2 - 1, 0, 0], zr: R() * d.trva, b: R() < .25 ? 1 : 0 }); break;
    case 'usmev': for (let i = 0; i < 62; i++) { const u = i / 62 * 6.2832; pis([Math.cos(u), Math.sin(u), 0]); } for (const z of [-1, 1]) for (let i = 0; i < 9; i++) { const u = i / 9 * 6.283; pis([z * .36 + Math.cos(u) * .08, .3 + Math.sin(u) * .13, 0], { b: 1 }); } for (let i = 0; i <= 22; i++) { const u = Math.PI * (1.17 + .66 * i / 22); pis([Math.cos(u) * .62, Math.sin(u) * .62, 0], { b: 1 }); } break;
    case 'napis': for (const [x, y, z] of body || []) pis([x, y, 0], { b: z || 0 }); break;
  }
  return new Float32Array(H);
}
/** Vybere z masky písma (w×h, 1 = uvnitř) rovnoměrně rozložené body; vrací [x, y] vycentrované, šířka 2 → −1..1. */
function zMasky(w, h, je, kolik) {
  let pl = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (je(x, y)) { pl++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (!pl) return []; const krok = Math.max(1, Math.sqrt(pl / kolik * 1.155)), rad = krok * .866, B = [], sx = (x0 + x1) / 2, sy = (y0 + y1) / 2, m = Math.max(1, x1 - x0) / 2; let r = 0;
  for (let y = y0 + rad * .4; y <= y1; y += rad, r++) for (let x = x0 + (r % 2 ? krok / 2 : 0); x <= x1; x += krok) if (je(Math.round(x), Math.round(y))) B.push([(x - sx) / m, (sy - y) / m]);
  return B;
}
/** Rozdělí dlouhý nápis na nejvýš dva řádky co nejblíž středu. */
function radky(s) { s = s.trim(); if (s.includes('|')) return s.split('|').map(x => x.trim()).filter(Boolean).slice(0, 2); if (s.length < 13) return [s]; let nej = -1; for (let i = 0; i < s.length; i++) if (s[i] === ' ' && (nej < 0 || Math.abs(i - s.length / 2) < Math.abs(nej - s.length / 2))) nej = i; return nej < 0 ? [s] : [s.slice(0, nej), s.slice(nej + 1)]; }

/* ---------- hudba ---------- */
/** Noty skladby v sekundách: {n:[[t, midi]], takt, doba, konec}; bez hudby vrátí pravidelný tep. */
function noty(id, HR, ME) {
  if (id === 'nic' || !HR) { const n = []; for (let i = 0; i < 60; i++) n.push([i * .55, 60 + (i % 4 ? 0 : 12)]); return { n: [], tep: n, takt: 2.2, doba: .55, konec: 33, pred: 0 }; }
  const m = id === 'auld' ? AULD : ME.find(q => q.id === id), s = HR.sloz(m), v = s.t / 60 * HR.TPD, zn = HR.strojek(s.s).zneni, n = s.d.map(([a, b]) => [a / v, b + zn]);
  return { n, tep: n, takt: s.m * HR.TPD / v, doba: HR.TPD / v, konec: n[n.length - 1][0], pred: (s.p || 0) * HR.TPD / v };
}
const VAHY = {
  zlaty: { d: { kamuro: 4, vrba: 4, palma: 3, chryzantema: 3, praskavka: 2, dvojita: 1 }, b: [['zlata', 'stribrna'], ['zlata', 'bila'], ['zlata', 'cervena'], ['stribrna', 'zlata']], zem: ['komety', 'mina'], fin: ['kamuro', 'vrba', 'kamuro'], nap: ['zlata', 'bila'] },
  barevny: { d: { pivonka: 4, chryzantema: 3, dvojita: 3, promena: 3, saturn: 2, prsten: 2, kriz: 2, palma: 1, praskavka: 2 }, b: [['cervena', 'zelena'], ['modra', 'zluta'], ['fialova', 'zelena'], ['tyrkysova', 'ruzova'], ['oranzova', 'modra'], ['zelena', 'fialova'], ['ruzova', 'zluta']], zem: ['mina', 'komety'], fin: ['chryzantema', 'dvojita', 'kamuro'], nap: ['zluta', 'bila'] },
  laska: { d: { srdce: 3, pivonka: 4, vrba: 2, promena: 2, dvojita: 2, prsten: 1, motyl: 1 }, b: [['cervena', 'ruzova'], ['ruzova', 'bila'], ['fialova', 'ruzova'], ['cervena', 'zlata'], ['ruzova', 'fialova']], zem: ['mina', 'komety'], fin: ['srdce', 'vrba', 'pivonka'], nap: ['ruzova', 'bila'] },
  mraz: { d: { vlocka: 3, kamuro: 2, chryzantema: 3, dvojita: 2, vrba: 2, prsten: 1, pivonka: 2 }, b: [['bila', 'modra'], ['stribrna', 'tyrkysova'], ['modra', 'bila'], ['tyrkysova', 'bila'], ['stribrna', 'modra']], zem: ['komety', 'mina'], fin: ['kamuro', 'vlocka', 'chryzantema'], nap: ['bila', 'tyrkysova'] },
  trikolora: { d: { pivonka: 3, chryzantema: 3, dvojita: 3, promena: 2, saturn: 2, hvezda: 2, kriz: 1, vrba: 1 }, b: [['bila', 'cervena'], ['modra', 'bila'], ['cervena', 'bila'], ['cervena', 'modra'], ['modra', 'stribrna']], zem: ['mina', 'komety'], fin: ['chryzantema', 'dvojita', 'kamuro'], nap: ['bila', 'cervena'] },
};
/** Sestaví představení na skladbu: P = {s styl, n nápisy, t texty}, q = noty(). Vrací {u: výbuchy, hz: začátek hudby v setinách}. */
function sestav(P, q) {
  const V = VAHY[STYLY[P.styl]] || VAHY.zlaty, R = rng(P.seed + 17), U = [], hz = 420, z = hz / 100, texty = P.texty.map((x, i) => i).filter(i => P.texty[i].trim()), kon = q.konec, takt = q.takt;
  const vyber = o => { const k = Object.keys(o); let s = k.reduce((a, x) => a + o[x], 0) * R(); for (const x of k) if ((s -= o[x]) < 0) return x; return k[0]; };
  const dej = (t, d, x, v, k, b, n) => { if (t < 0 || U.length >= MAXU - 8) return; U.push({ t: Math.round(t * 100), d: di(d), x: xZ(x), v: vZ(v), k, a: bi(b[0]), b: bi(b[1]), ...(n != null ? { n } : {}) }); };
  /* nápisy: poslední po závěrečném akordu, ostatní rovnoměrně v průběhu a vždy na začátku taktu */
  const naT = Math.max(1, Math.floor(kon / takt)), okna = [], posl = texty.length - 1;
  texty.forEach((i, j) => { const t = j === posl ? z + kon + 1.1 : z + q.pred + Math.round(naT * (j + 1) / (texty.length + .4)) * takt; okna.push([t - .3, t + 4.6]); dej(t, 'napis', 0, 175, 4, V.nap, i); });
  /* před nápisem jen krátké druhy, ať ho dlouho hořící koruny nepřekryjí */ const pred = t => okna.some(([a]) => t <= a && t > a - 3.2), kratky = (d, t) => (pred(t) && ['kamuro', 'vrba', 'chryzantema', 'vlocka', 'srdce'].includes(d) ? 'pivonka' : d);
  const volno = t => !okna.some(([a, b]) => t > a && t < b), rozbeh = [];
  const pocT = Math.ceil((kon - q.pred) / takt) + 1; let druhA = vyber(V.d), barA = V.b[0], strana = R() < .5 ? -1 : 1;
  for (let i = 0; i < pocT; i++) {
    const t0 = q.pred + i * takt, p = t0 / kon; if (t0 > kon + .05) break; const fin = p > .8, sila = fin ? 1 : .28 + .5 * Math.min(1, p / .62) * (.75 + .25 * Math.sin(i * 1.9));
    if (i % 2 === 0) { druhA = vyber(V.d); barA = V.b[Math.floor(R() * V.b.length)]; strana = -strana; }
    /* chvíle, kdy v taktu zazní tón: na nich vybuchují rakety */
    const od = t0 - .02, D = [...new Set(q.tep.filter(x => x[0] >= od && x[0] < od + takt).map(x => Math.round(x[0] * 100) / 100))]; if (!D.length) continue;
    const kolik = mez(Math.round(sila * takt * (fin ? 2.1 : 1.25)), 1, D.length), vyb = [D[0]]; for (let j = 1; j < kolik; j++) { const c = D[0] + takt * j / kolik, n = D.reduce((a, b) => (Math.abs(b - c) < Math.abs(a - c) ? b : a)); if (vyb.every(x => Math.abs(x - n) > .22)) vyb.push(n); }
    vyb.sort((a, b) => a - b).forEach((n, j) => {
      const t = z + n, hlavni = j === 0; if (!volno(t)) { if (hlavni && i % 2 === 0) { dej(t, 'komety', -140, 100, 3, V.nap); dej(t, 'komety', 140, 100, 3, V.nap); } return; }
      const druh = kratky(fin ? V.fin[Math.floor(R() * V.fin.length)] : hlavni ? druhA : vyber(V.d), t), bar = fin || !hlavni ? V.b[Math.floor(R() * V.b.length)] : barA;
      if (fin && hlavni) { for (const s of [-1, 1]) dej(t, druh, s * (75 + R() * 55), 165 + R() * 60, 4 + (R() < .5 ? 1 : 0), bar); if (i % 2) dej(t, V.zem[1], 0, 100, 3, bar); }
      else if (hlavni && i % 4 === 0 && i) { const m = V.zem[Math.floor(i / 4) % 2]; for (const x of m === 'mina' ? [-120, -45, 45, 120] : [-100, 100]) dej(t, m, x, 100, 3, bar); dej(t, druh, 0, 200 + R() * 30, 5, bar); }
      else if (hlavni && i % 4 === 2) for (const s of [-1, 1]) dej(t, druh, s * (60 + R() * 35), 150 + R() * 45, 3 + (sila > .6 ? 1 : 0), bar);
      else dej(t, druh, strana * (hlavni ? 25 + R() * 60 : (j % 2 ? -1 : 1) * (30 + R() * 105)), 115 + R() * 115 * (.5 + sila / 2), mez(Math.round(2 + sila * 2.4 + R() * 1.3), 2, 5), bar);
      if (fin && !hlavni && R() < .5) dej(t + .12, 'pivonka', (R() - .5) * 280, 110 + R() * 90, 3, V.b[Math.floor(R() * V.b.length)]);
    });
    rozbeh.push(t0);
  }
  /* závěr: vodopád pod nápisem a koruna po něm */
  dej(z + kon + 1, 'vodopad', 0, 82, 4, [P.styl === 0 ? 'zlata' : 'stribrna', 'bila']);
  const po = z + kon + (texty.length ? 5.9 : 1.2); for (let j = 0; j < 7; j++) dej(po + j * .17, V.fin[j % 3], (j - 3) * 42, 150 + (3 - Math.abs(j - 3)) * 24, 4 + (j === 3 ? 1 : 0), V.b[j % V.b.length]);
  dej(po + 1.6, 'kamuro', 0, 215, 6, [V.nap[0] === 'ruzova' ? 'zlata' : V.nap[0], 'bila']);
  U.sort((a, b) => a.t - b.t); return { u: U, hz };
}
/** Délka představení v sekundách (dohoření poslední rány). */
const delka = P => Math.max(4, ...P.u.map(u => u.t / 100 + zivot(u.d) * .8));

/* ---------- představení: čištění a odkaz ---------- */
const TX = 32;
const novy = (o = {}) => ocisti({ komu: '', od: '', texty: ['Šťastný nový rok'], misto: 0, hudba: 0, nastroj: 0, zvuk: 0, zpozd: 0, vitr: 2, styl: 0, seed: 1, cas: 0, hz: 420, u: [], ...o });
const slovo = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
function ocisti(o) {
  o = o && typeof o === 'object' ? o : {}; const texty = (Array.isArray(o.texty) ? o.texty : []).slice(0, 4).map(x => slovo(x, TX)); if (!texty.length) texty.push('');
  const P = { komu: slovo(o.komu, 40), od: slovo(o.od, 40), texty, misto: cele(o.misto, 0, MISTA.length - 1, 0), hudba: cele(o.hudba, 0, SKLADBY.length - 1, 0), nastroj: cele(o.nastroj, 0, 1, 0), zvuk: cele(o.zvuk, 0, 2, 0), zpozd: cele(o.zpozd, 0, 3, 0), vitr: cele(o.vitr, 0, 6, 3), styl: cele(o.styl, 0, STYLY.length - 1, 0), seed: cele(o.seed, 0, 65535, 1), cas: cele(o.cas, 0, 4294967295, 0), hz: cele(o.hz, 0, 3000, 420), u: [] };
  for (const u of (Array.isArray(o.u) ? o.u : []).slice(0, MAXU)) { if (!u || !DRUHY[u.d]) continue; const q = { t: cele(u.t, 0, MAXT, 0), d: u.d, x: cele(u.x, 0, 63, 32), v: cele(u.v, 0, 31, 16), k: cele(u.k, 0, 6, 3), a: cele(u.a, 0, BARVY.length - 1, 7), b: cele(u.b, 0, BARVY.length - 1, 6) }; if (u.d === NAPIS) q.n = cele(u.n, 0, texty.length - 1, 0); P.u.push(q); }
  P.u.sort((a, b) => a.t - b.t); return P;
}
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** Představení → krátký text do adresy: bitový zápis, asi 5 bajtů na ránu. */
function doOdkazu(P) {
  P = ocisti(P); const B = []; const w = (x, n) => { for (let i = n - 1; i >= 0; i--) B.push(Math.floor(x / 2 ** i) % 2); }, text = (s, n) => { const e = new TextEncoder().encode(s); w(e.length, n); for (const x of e) w(x, 8); };
  w(1, 4); w(P.misto, 4); w(P.hudba, 6); w(P.nastroj, 2); w(P.zvuk, 2); w(P.zpozd, 2); w(P.vitr, 3); w(P.styl, 4); w(P.seed, 16); w(P.hz, 12); w(P.cas ? 1 : 0, 1); if (P.cas) w(P.cas, 32);
  text(P.komu, 8); text(P.od, 8); w(P.texty.length, 3); for (const x of P.texty) text(x, 8); w(P.u.length, 8); let p = 0;
  for (const u of P.u) { const dt = u.t - p; p = u.t; if (dt < 64) { w(0, 1); w(dt, 6); } else { w(1, 1); w(dt, 15); } w(u.d, 5); w(u.x, 6); w(u.v, 5); w(u.k, 3); w(u.a, 4); w(u.b, 4); if (u.d === NAPIS) w(u.n, 2); }
  while (B.length % 6) B.push(0); let s = ''; for (let i = 0; i < B.length; i += 6) s += ABC[B[i] * 32 + B[i + 1] * 16 + B[i + 2] * 8 + B[i + 3] * 4 + B[i + 4] * 2 + B[i + 5]]; return s;
}
function zOdkazu(s) {
  try {
    const B = []; for (const c of s) { const i = ABC.indexOf(c); if (i < 0) return null; for (let j = 5; j >= 0; j--) B.push(i >> j & 1); } let p = 0;
    const r = n => { if (p + n > B.length) throw new Error('konec'); let x = 0; for (let i = 0; i < n; i++) x = x * 2 + B[p++]; return x; }, text = n => { const l = r(n), e = new Uint8Array(l); for (let i = 0; i < l; i++) e[i] = r(8); return new TextDecoder().decode(e); };
    if (r(4) !== 1) return null; const o = { misto: r(4), hudba: r(6), nastroj: r(2), zvuk: r(2), zpozd: r(2), vitr: r(3), styl: r(4), seed: r(16), hz: r(12) }; o.cas = r(1) ? r(32) : 0; o.komu = text(8); o.od = text(8); o.texty = []; const nt = r(3); for (let i = 0; i < nt; i++) o.texty.push(text(8)); const n = r(8); o.u = []; let t = 0;
    for (let i = 0; i < n; i++) { t += r(1) ? r(15) : r(6); const u = { t, d: r(5), x: r(6), v: r(5), k: r(3), a: r(4), b: r(4) }; if (u.d === NAPIS) u.n = r(2); o.u.push(u); } return ocisti(o);
  } catch { return null; }
}
/* Čas otevření = minuty místního času od 1. 1. 2026: „půlnoc“ tak nastane každému podle jeho hodin. */
const casZ = (r, m, d, h, mi) => Math.round((Date.UTC(r, m - 1, d, h, mi) - Date.UTC(2026, 0, 1)) / 60000);
const casDo = c => { const d = new Date(Date.UTC(2026, 0, 1) + c * 60000); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()); };
/** Nejbližší Nový rok (půlnoc) po daném datu. */
const novyRok = d => casZ(d.getFullYear() + 1, 1, 1, 0, 0);
/** Zbývající čas do okamžiku: {d, h, m, s, celkem s}. */
const zbyva = (c, ted) => { const s = Math.ceil((casDo(c) - ted) / 1000); return { celkem: s, d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: ((s % 60) + 60) % 60 }; };

const API = { G, KV, N, SIRE, VMIN, VMAX, RAZE, BARVY, DRUHY, NAPIS, MISTA, STYLY, SKLADBY, AULD, ZVUKY, MAXU, MAXT, TX, bi, di, mez, rng, xM, vM, xZ, vZ, draha, rychlost, vystup, odpal, zivot, polomer, tvar, zMasky, radky, noty, sestav, delka, novy, ocisti, doOdkazu, zOdkazu, casZ, casDo, novyRok, zbyva };
if (uzel) module.exports = API; else window.OHNO = API;
})();
