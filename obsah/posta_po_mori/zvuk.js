/* posta_po_mori/zvuk.js – zvuky spočítané v prohlížeči (window.POSTA_ZVUK): moře v pozadí, korek, sklo, šplouchnutí a tichý tón u zápisu. */
(function () {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports, J = uzel ? require('./jadro.js') : window.POSTA;
const sum = s => { const r = J.rng(s); return () => r() * 2 - 1; }, norm = (D, m) => { let s = 0; for (const x of D) s = Math.max(s, Math.abs(x)); const k = m / (s || 1); for (let i = 0; i < D.length; i++) D[i] *= k; return D; };
/** Vlny: šum, který se s každou vlnou zvedne a otevře; konec plynule navazuje na začátek. */
function vlny(sr, s, T = 26) {
  const n = Math.floor(sr * T), pre = Math.floor(sr * 2), D = new Float32Array(n), r = sum(s), P = [[7, .9], [9, .2], [10, 2.1]]; let a = 0, b = 0, c = 0, e = 0;
  for (let i = -pre; i < n + pre; i++) { if ((i & 31) === 0) { const t = i / sr; e = 0; for (const [k, f] of P) e += Math.max(0, Math.sin(2 * Math.PI * k * t / (T * 3) * 1.5 + f + s)) ** 3; } const x = r(), u = Math.min(1, .16 + e * .42); a += (x - a) * (.03 + .19 * u); b += (a - b) * .35; c += (b - c) * .004; const y = (b - c) * u; if (i >= 0 && i < n) D[i] += y * Math.min(1, i / pre); else if (i >= n) D[i - n] += y * (1 - (i - n) / pre); }
  return norm(D, .6);
}
function korek(sr) { const n = Math.floor(sr * .5), D = new Float32Array(n), r = sum(4); let f = 0, a = 0; for (let i = 0; i < n; i++) { const t = i / sr, skrip = t < .26 ? (Math.sin(2 * Math.PI * (340 + 260 * t) * t) > .55 ? 1 : 0) * r() * .22 * Math.sin(Math.PI * t / .26) : 0, q = t - .27; let y = skrip; if (q > 0) { f += (190 + 420 * Math.min(1, q * 22)) / sr; a += (r() - a) * .3; y += (Math.sin(2 * Math.PI * f) * Math.exp(-q * 34) + a * Math.exp(-q * 90)) * .9; } D[i] = y; } return norm(D, .6); }
function sklo(sr) { const n = Math.floor(sr * 1.1), D = new Float32Array(n); for (const [f, a, u] of [[1960, 1, .16], [3720, .5, .1], [5230, .3, .06], [940, .25, .09]]) for (let i = 0; i < n; i++) { const t = i / sr; D[i] += a * Math.exp(-t / u) * Math.sin(2 * Math.PI * f * t); } return norm(D, .35); }
function splouch(sr) { const n = Math.floor(sr * 1.6), D = new Float32Array(n), r = sum(17), g = J.rng(6); let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = .05 + .32 * Math.exp(-t * 7); a += (r() - a) * k; b += (a - b) * .02; D[i] = (a - b) * Math.min(1, t * 260) * (Math.exp(-t * 9) + .22 * Math.exp(-t * 2.6)); } for (let j = 0; j < 9; j++) { const z = Math.floor(sr * (.08 + g() * .75)), f0 = 380 + g() * 700, l = Math.floor(sr * .09), s = .08 + g() * .16; for (let i = 0; i < l && z + i < n; i++) { const t = i / sr; D[z + i] += s * Math.sin(2 * Math.PI * (f0 + 3400 * t) * t) * Math.exp(-t * 45) * Math.min(1, t * 900); } } return norm(D, .8); }
/** Zvonek na bójce, výška podle zápisu. */
function ton(sr, f) { const n = Math.floor(sr * 3), D = new Float32Array(n); for (const [k, a, u] of [[1, 1, .85], [2.01, .3, .45], [3.03, .1, .2], [.5, .25, 1]]) for (let i = 0; i < n; i++) { const t = i / sr; D[i] += a * Math.exp(-t / u) * Math.sin(2 * Math.PI * f * k * t) * Math.min(1, t * 120); } const c = Math.floor(sr * .2); for (let i = 0; i < c; i++) D[n - 1 - i] *= i / c; return norm(D, .5); }
if (uzel) { module.exports = { vlny, korek, sklo, splouch, ton }; return; }
let c = null, ven = null, more = null, ztlum = false; const B = new Map(), F = { korek, sklo, splouch }, STUP = [0, 3, 5, 7, 10, 12, 15];
const buf = (k, f) => { let b = B.get(k); if (!b) { const D = f(c.sampleRate); b = c.createBuffer(1, D.length, c.sampleRate); b.copyToChannel(D, 0); B.set(k, b); } return b; };
function zahraj(b, sila, rych = 1, za = 0) { const z = c.createBufferSource(), g = c.createGain(); z.buffer = b; z.playbackRate.value = rych; g.gain.value = sila; z.connect(g); g.connect(ven); z.start(c.currentTime + za); }
const bezi = () => c && c.state === 'running';
async function start() { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; try { if (!c) { c = new A(); ven = c.createGain(); ven.gain.value = ztlum ? 0 : .8; ven.connect(c.destination); } if (c.state !== 'running') await c.resume(); return bezi(); } catch { return false; } }
/** Moře v pozadí, síla 0–1 (přechod plynule). */
function hladina(s) { if (!bezi()) return; if (!more) { if (!s) return; const g = c.createGain(); g.gain.value = 0; g.connect(ven); for (const [i, p] of [[1, -.7], [2, .7]]) { const z = c.createBufferSource(); z.buffer = buf('v' + i, sr => vlny(sr, i, i === 1 ? 26 : 22)); z.loop = true; if (c.createStereoPanner) { const q = c.createStereoPanner(); q.pan.value = p; z.connect(q); q.connect(g); } else z.connect(g); z.start(); } more = g; } more.gain.setTargetAtTime(s * .55, c.currentTime, 1.2); }
window.POSTA_ZVUK = { start, hladina, jeden: (k, sila = .7, za = 0) => { if (bezi()) zahraj(buf(k, F[k]), sila, 1, za); }, zvonek: i => { if (bezi()) zahraj(buf('ton', sr => ton(sr, 392)), .13, Math.pow(2, STUP[i % STUP.length] / 12)); }, ticho: z => { ztlum = z; if (ven) ven.gain.setTargetAtTime(z ? 0 : .8, c.currentTime, .08); }, spi: z => { if (c) (z ? c.suspend() : c.resume()).catch(() => {}); }, stav: () => (c ? c.state : 'zadny') };
})();
