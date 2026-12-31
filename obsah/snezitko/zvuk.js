/* snezitko/zvuk.js – hrací strojek na klíček (SNEZ_ZVUK): pružina, noty hřebínku, natahování, šplouchnutí a ťuknutí o stůl.
   Pružina běží i bez zvuku (vypnutý, nebo ho prohlížeč nepustil), aby se výjev hýbal stejně. */
(function () {
'use strict';
const J = window.SNEZ, VYDRZ = 75, KROK = .01; let c = null, ven = null, hud = null, ztlum = false; const B = new Map(), zive = new Set();
const norm = (D, m) => { let s = 0; for (const x of D) s = Math.max(s, Math.abs(x)); const k = m / (s || 1); for (let i = 0; i < D.length; i++) D[i] *= k; return D; };
const VZOR = {
  dozvuk: sr => { const n = Math.floor(sr * 1.3), D = new Float32Array(n), r = J.rng(33); let a = 0, e = 0; for (let i = 0; i < n; i++) { const t = i / sr; a += (r() * 2 - 1 - a) * (.05 + .3 * Math.exp(-t * 6)); D[i] = a * Math.exp(-t * 5) * Math.min(1, t / .02); e += D[i] * D[i]; } e = 1 / Math.sqrt(e); return D.map(x => x * e); },
  /** Západka: tři rychlá cvaknutí, jak klíček přeskakuje zuby. */
  zapadka: sr => { const n = Math.floor(sr * .34), D = new Float32Array(n), r = J.rng(5); for (let j = 0; j < 6; j++) { const z = Math.floor(sr * (.01 + j * .05)); for (let i = 0; i < sr * .035 && z + i < n; i++) { const t = i / sr; D[z + i] += (r() * 2 - 1) * Math.exp(-t * 420) * .8 + Math.sin(2 * Math.PI * (2150 + j % 2 * 260) * t) * Math.exp(-t * 190) * .5 + Math.sin(2 * Math.PI * 540 * t) * Math.exp(-t * 130) * .4; } } return norm(D, .5); },
  voda: sr => { const n = Math.floor(sr * .75), D = new Float32Array(n), r = J.rng(8); let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / sr, f = 260 + 900 * Math.sin(Math.min(1, t / .55) * Math.PI) ** 2, k = 2 * Math.PI * f / sr; a += (r() * 2 - 1 - a) * k; b += (a - b) * k * .8; D[i] = (a - b) * Math.sin(Math.PI * Math.min(1, t / .75)) ** 1.5; } return norm(D, .5); },
  tuk: sr => { const n = Math.floor(sr * .3), D = new Float32Array(n), r = J.rng(4); let a = 0; for (let i = 0; i < n; i++) { const t = i / sr; a += (r() * 2 - 1 - a) * .12; D[i] = a * Math.exp(-t * 70) * 1.4 + Math.sin(2 * Math.PI * 128 * t) * Math.exp(-t * 32) + .35 * Math.sin(2 * Math.PI * 311 * t) * Math.exp(-t * 48); } return norm(D, .6); },
};
/** Tón ocelového zoubku. */
function ton(sr, f) { const T = Math.max(1, Math.min(3, 3.2 * Math.pow(300 / f, .5))), n = Math.floor(sr * T), D = new Float32Array(n); for (const [k, a, u] of [[1, 1, T / 6.5], [2.003, .08, T / 11], [6.267, .18, T / 45]]) if (f * k < sr * .45) { const w = 2 * Math.PI * f * k / sr, q = Math.exp(-1 / sr / u); let e = a; for (let i = 0; i < n; i++, e *= q) D[i] += e * Math.sin(w * i); } for (let i = 0; i < 40; i++) D[i] *= i / 40; const m = Math.floor(sr * .05); for (let i = 0; i < m; i++) D[n - 1 - i] *= i / m; return D; }
const buf = (k, f) => { let b = B.get(k); if (!b) { const D = f(c.sampleRate); b = c.createBuffer(1, D.length, c.sampleRate); b.copyToChannel(D, 0); B.set(k, b); } return b; };
function start() { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; if (!c) { c = new A(); ven = c.createGain(); hud = c.createGain(); const om = c.createDynamicsCompressor(), kv = c.createConvolver(), oz = c.createGain(); om.threshold.value = -12; om.ratio.value = 5; kv.normalize = false; kv.buffer = buf('dozvuk', VZOR.dozvuk); oz.gain.value = .3; hud.gain.value = .3; hud.connect(ven); hud.connect(oz); oz.connect(kv); kv.connect(ven); ven.connect(om); om.connect(c.destination); ven.gain.value = ztlum ? 0 : 1; } if (c.state !== 'running') c.resume().catch(() => {}); return true; }
function zahraj(b, kdy, sila, rych = 1, kam = ven) { const z = c.createBufferSource(), a = c.createGain(); z.buffer = b; z.playbackRate.value = rych; a.gain.value = sila; z.connect(a); a.connect(kam); z.start(Math.max(c.currentTime, kdy)); zive.add(z); z.onended = () => zive.delete(z); return z; }
const bezi = () => !!c && c.state === 'running', ted = () => (bezi() ? c.currentTime : performance.now() / 1000), efekt = (k, s, r) => { if (bezi()) zahraj(buf(k, VZOR[k]), c.currentTime, s, r); };

/* ---------- pružina a píseň ---------- */
let pis = null, id = '', z = 0, cas = 0, i = 0, hod = 0, zdroj = '', vz = null; const noty = new Set();
function melodie(m) { if (m === id) return; id = m; pis = m === 'nic' ? null : J.noty(m, window.HRACI, window.HRACI_MELODIE); cas = i = 0; utni(); if (!pis) z = 0; else if (c) pripravTony(); }
function pripravTony() { if (!pis || !c) return; for (const m of new Set(pis.n.map(n => n[1]))) buf('t' + m, sr => ton(sr, 440 * Math.pow(2, (m - 69) / 12))); }
function utni() { for (const n of noty) { try { n.stop(); } catch { /* dozněla */ } } noty.clear(); }
/** Přidá do pružiny (0–1), vrací nový stav. */
function natoc(o) { if (!pis) return 0; z = Math.min(1, z + o); if (!vz) { hod = ted(); zdroj = bezi() ? 'c' : 'p'; vz = setInterval(tik, 60); tik(); } return z; }
/** Strojek běží dopředu asi o 0,25 s: po setinách ubírá pružinu a zapisuje noty na přesný čas. */
function tik() {
  const q = bezi() ? 'c' : 'p'; if (q !== zdroj) { zdroj = q; hod = ted(); } const t = ted(); if (hod < t - 1) hod = t; const kam = t + (q === 'c' ? .25 : 0);
  while (hod < kam && z > 0) { const v = J.tempo(z); hod += KROK; z = Math.max(0, z - KROK / VYDRZ * v); if (z < .012) z = 0; cas += KROK * v; while (i < pis.n.length && pis.n[i][0] <= cas) { if (q === 'c') { const n = zahraj(buf('t' + pis.n[i][1], sr => ton(sr, 440 * Math.pow(2, (pis.n[i][1] - 69) / 12))), hod, .8, 1, hud); noty.add(n); } i++; } if (cas > pis.konec) { cas -= pis.konec; i = 0; } }
  if (noty.size > 80) for (const n of noty) if (!zive.has(n)) noty.delete(n); if (z <= 0) { clearInterval(vz); vz = null; }
}
function stop() { z = 0; clearInterval(vz); vz = null; utni(); }
window.SNEZ_ZVUK = { start, melodie, natoc, stop, efekt, pripravTony, pruzina: () => z, tempo: () => (z > 0 ? J.tempo(z) : 0), stav: () => (c ? c.state : 'zadny'), not: () => i, ztlum: x => { ztlum = x; if (ven) ven.gain.setTargetAtTime(x ? 0 : 1, c.currentTime, .02); }, VZOR, ton, VYDRZ };
if (document) document.addEventListener('visibilitychange', () => { if (c) document.hidden ? c.suspend() : c.resume(); });
})();
