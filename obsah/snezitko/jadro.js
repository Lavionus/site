/* snezitko/jadro.js – nastavení sněžítka, odkaz a pohyb vloček ve vodě (SNEZ), bez DOM, i v node.
   Pořadí v seznamech SCENY, PADANI, PODSTAVCE, MISTNOSTI, MELODIE a FIGURKY je zapsané v odkazech – přidávat jen na konec. */
(function () {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports, SC = uzel ? require('./sceny.js') : window.SNEZ_SCENY;
const SCENY = ['ves', 'chata', 'majak', 'hrad', 'hora', 'vlacek', 'lavicka', 'strom'], FIGURKY = ['nic', 'snehulak', 'kocka', 'pes', 'liska', 'jelen', 'trpaslik', 'darek', 'srdce', 'dite'];
/** Co v kouli padá: rychlost klesání (poloměrů za s), kolébání, velikost. */
const PADANI = [
  { id: 'snih', n: 'Sníh', i: '❄️', pad: .21, kol: .05, vel: 1 }, { id: 'zlato', n: 'Zlatý prach', i: '✨', pad: .12, kol: .05, vel: .75 }, { id: 'hvezdy', n: 'Hvězdičky', i: '⭐', pad: .15, kol: .1, vel: 1.5, k: .55 },
  { id: 'platky', n: 'Okvětní lístky', i: '🌸', pad: .13, kol: .2, vel: 1.75, k: .45 }, { id: 'listi', n: 'Podzimní listí', i: '🍂', pad: .17, kol: .26, vel: 2, k: .4 }, { id: 'svetlusky', n: 'Světlušky', i: '🌟', pad: 0, kol: 0, vel: 1.9, k: .07 },
];
const PODSTAVCE = [{ id: 'orech', n: 'Ořech' }, { id: 'dub', n: 'Dub' }, { id: 'bila', n: 'Bílý' }, { id: 'cerna', n: 'Černý' }, { id: 'modra', n: 'Modrý' }, { id: 'cervena', n: 'Červený' }];
const MISTNOSTI = [{ id: 'okno', n: 'U okna' }, { id: 'krb', n: 'U krbu' }, { id: 'stromek', n: 'U stromečku' }, { id: 'knihy', n: 'V knihovně' }, { id: 'rano', n: 'Ráno v kuchyni' }, { id: 'dilna', n: 'V hračkářské dílně' }];
const SVETLA = [{ n: 'Den', i: '☀️' }, { n: 'Soumrak', i: '🌆' }, { n: 'Noc', i: '🌙' }], MNOZSTVI = [900, 1700, 2800];
const MELODIE = ['nic', 'noc', 'narodil', 'rolnicky', 'valcik', 'ukolebavka', 'vltava', 'gymnopedie', 'eliska', 'kanon', 'radost', 'narozeniny', 'hvezdicka', 'pes', 'janek', 'menuet', 'scarborough'];
const MEZE = { t: 26, z: 240, o: 40, c: 40 }, mez = (x, a, b) => x < a ? a : x > b ? b : x;
const vychozi = () => ({ s: 0, v: 0, m: 1, p: 0, k: 0, d: 1, h: 1, f: [1, 0, 0], t: '', z: '', o: '', c: '' });
function cista(q) {
  if (!q || typeof q !== 'object') return null; const i = (x, n) => Number.isInteger(x) && x >= 0 && x < n ? x : 0, s = (x, n) => typeof x === 'string' ? [...x.replace(/[\u0000-\u0009\u000b-\u001f]/g, '')].slice(0, n).join('') : '';
  return { s: i(q.s, SCENY.length), v: i(q.v, PADANI.length), m: i(q.m, 3), p: i(q.p, PODSTAVCE.length), k: i(q.k, MISTNOSTI.length), d: i(q.d, 3), h: i(q.h, MELODIE.length), f: [0, 1, 2].map(j => i(Array.isArray(q.f) ? q.f[j] : 0, FIGURKY.length)), t: s(q.t, MEZE.t).replace(/\n/g, ' '), z: s(q.z, MEZE.z), o: s(q.o, MEZE.o).replace(/\n/g, ' '), c: s(q.c, MEZE.c).replace(/\n/g, ' ') };
}
const doB = s => { const b = new TextEncoder().encode(s); let r = ''; for (const x of b) r += String.fromCharCode(x); return btoa(r).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, zB = s => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
const doOdkazu = P => doB(JSON.stringify([1, [P.s, P.v, P.m, P.p, P.k, P.d, P.h, ...P.f], P.t, P.z, P.o, P.c]));
function zOdkazu(s) { try { const a = JSON.parse(zB(s)); if (a[0] !== 1 || !Array.isArray(a[1])) return null; const [S, v, m, p, k, d, h, ...f] = a[1]; return cista({ s: S, v, m, p, k, d, h, f, t: a[2], z: a[3], o: a[4], c: a[5] }); } catch { return null; } }
function rng(a) { a >>>= 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- vločky ve vodě ----------
   Vše v souřadnicích koule. Voda má vlastní otáčení W, které se skla drží se zpožděním: po rychlém otočení ještě krouží. K tomu vířivost T, která po zatřesení odeznívá. */
const R_SKLA = .955, VODA = 1.25, VIR = 2.7;
class Vlocky {
  constructor(n, druh, mapa, sem = 5) {
    this.d = PADANI[druh]; this.n = n = Math.max(8, Math.round(n * (this.d.k || 1))); this.M = mapa; this.P = new Float32Array(n * 3); this.V = new Float32Array(n * 3); this.stav = new Uint8Array(n); this.vel = new Float32Array(n); this.faz = new Float32Array(n); this.prah = new Float32Array(n); this.W = [0, 0, 0]; this.om = [0, 0, 0]; this.T = 0; this.cas = 0; this.kryt = 1; this.lezi = 0; const r = this.r = rng(sem);
    for (let i = 0; i < n; i++) { this.vel[i] = .65 + r() * .7; this.faz[i] = r() * 6.283; this.prah[i] = .16 + r() * .5; const a = r() * 6.283, q = Math.sqrt(r()) * .82, x = Math.cos(a) * q, z = Math.sin(a) * q; let y = this.vyska(x, z); if (!this.d.pad) y = Math.max(y, SC.ZEM) + .05 + r() * .7; const m = Math.hypot(x, y, z), k = m > R_SKLA ? R_SKLA / m : 1; this.P.set([x * k, y * k, z * k], i * 3); this.stav[i] = this.d.pad ? 1 : 0; }
  }
  vyska(x, z) { const { H, N } = this.M, i = mez(Math.floor((x + 1) / 2 * N), 0, N - 1), j = mez(Math.floor((z + 1) / 2 * N), 0, N - 1); return H[j * N + i]; }
  /** Zatřesení silou s (asi 0–1,5). */
  zatres(s) { this.T = Math.min(1.7, this.T + s); }
  /** g = směr dolů, om = otáčení koule (rad/s), obojí v souřadnicích koule; dt nejvýš 0,05 s. */
  krok(dt, g, om) {
    const { P, V, stav, vel, faz, prah, n } = this, W = this.W, k = 1 - Math.exp(-dt / VODA), zm = Math.hypot(om[0] - this.om[0], om[1] - this.om[1], om[2] - this.om[2]); this.om = om.slice(); this.T = Math.min(1.7, this.T + Math.max(0, zm - .25) * .05) * Math.exp(-dt / VIR); for (let j = 0; j < 3; j++) W[j] += (om[j] - W[j]) * k;
    const wx = W[0] - om[0], wy = W[1] - om[1], wz = W[2] - om[2], T = this.T, t = this.cas += dt, pad = this.d.pad, kol = this.d.kol, rel = 1 - Math.exp(-dt * 6), nahoru = g[1] < -.55; let lezi = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 3; let x = P[a], y = P[a + 1], z = P[a + 2]; const l = Math.hypot(x, y, z) || 1e-6, ux = wy * z - wz * y, uy = wz * x - wx * z, uz = wx * y - wy * x;
      if (stav[i]) { const tah = Math.hypot(ux, uy, uz) * .8 + T, opora = stav[i] === 1 ? nahoru : (x * g[0] + y * g[1] + z * g[2]) / l > .72; if (opora && tah < prah[i]) { if (stav[i] === 1) lezi++; continue; } stav[i] = 0; V[a] = V[a + 1] = V[a + 2] = 0; }
      const f = faz[i], s = Math.max(0, 1 - Math.pow(l / R_SKLA, 6)), p = pad * vel[i], q = T * (.45 + .55 * s);
      let vx = ux * (.55 + .45 * s) + g[0] * p, vy = uy * (.55 + .45 * s) + g[1] * p, vz = uz * (.55 + .45 * s) + g[2] * p;
      if (q > .004) { vx += q * (Math.sin(y * 5.1 + t * 2.3 + f * .3) + .7 * Math.sin(z * 8.3 - t * 3.1 + f)) * .8; vy += q * (Math.sin(z * 4.7 - t * 2.7 + f * .3) + .7 * Math.sin(x * 7.9 + t * 2.9 + f * 1.7)) * .8; vz += q * (Math.sin(x * 5.3 + t * 2.1 + f * .3) + .7 * Math.sin(y * 8.9 - t * 3.3 + f * 2.3)) * .8; }
      if (kol) { vx += kol * Math.sin(t * 1.7 * vel[i] + f) * vel[i]; vz += kol * Math.cos(t * 1.4 * vel[i] + f * 2) * vel[i]; }
      if (!pad) { vx += .07 * Math.sin(t * .5 + f * 3) + .05 * Math.sin(t * 1.1 + f); vy += .05 * Math.sin(t * .63 + f * 5) + (y < SC.ZEM + .1 ? .06 : 0) - (y > .45 ? .06 : 0); vz += .07 * Math.cos(t * .57 + f * 2); }
      vx = V[a] += (vx - V[a]) * rel; vy = V[a + 1] += (vy - V[a + 1]) * rel; vz = V[a + 2] += (vz - V[a + 2]) * rel; const sx = x, sz = z; x += vx * dt; y += vy * dt; z += vz * dt; const m = Math.hypot(x, y, z);
      if (m > R_SKLA) { const c = R_SKLA / m, nx = x / m, ny = y / m, nz = z / m, vn = vx * nx + vy * ny + vz * nz; x *= c; y *= c; z *= c; if (vn > 0) { V[a] -= vn * nx; V[a + 1] -= vn * ny; V[a + 2] -= vn * nz; } if (pad && nx * g[0] + ny * g[1] + nz * g[2] > .8 && T < prah[i] * .5 && y > SC.ZEM) stav[i] = 2; }
      const h = this.vyska(x, z); if (y < h) { if (h - y > .07 && this.vyska(sx, sz) < y + .03) { x = sx; z = sz; V[a] *= -.3; V[a + 2] *= -.3; } else { y = h + .001; if (V[a + 1] < 0) V[a + 1] = 0; if (pad && nahoru && T + Math.hypot(ux, uy, uz) * .8 < prah[i] * .8) { stav[i] = 1; const o = Math.hypot(x, y, z); if (o > R_SKLA) { x *= R_SKLA / o; y *= R_SKLA / o; z *= R_SKLA / o; } } } }
      P[a] = x; P[a + 1] = y; P[a + 2] = z;
    }
    this.lezi = lezi / n; const cil = lezi / n; this.kryt += (cil - this.kryt) * (1 - Math.exp(-dt / (cil > this.kryt ? 1.1 : .35)));
  }
}
/* ---------- hrací strojek ---------- */
/** Noty v dobách „pružiny“: [[t, midi]…] v sekundách při plném natažení. */
function noty(id, HR, ME) { const m = ME.find(q => q.id === id); if (!m) return null; const s = HR.sloz(m), v = s.t / 60 * HR.TPD, zn = HR.strojek(s.s).zneni; return { n: s.d.map(([a, b]) => [a / v, b + zn]), konec: s.k / v + .8 }; }
/** Rychlost strojku podle zbytku pružiny (0–1): dlouho drží, pak se táhne a zastaví. */
const tempo = z => z <= 0 ? 0 : Math.min(1, .28 + 1.5 * Math.pow(z, .7));
const API = { SCENY, FIGURKY, PADANI, PODSTAVCE, MISTNOSTI, SVETLA, MNOZSTVI, MELODIE, MEZE, R_SKLA, vychozi, cista, doOdkazu, zOdkazu, rng, mez, Vlocky, noty, tempo };
if (uzel) module.exports = API; else window.SNEZ = API;
})();
