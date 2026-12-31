/* hraci_strojek/zvuk.js – zvuk kovového hřebínku spočítaný v prohlížeči (HRACI_ZVUK), žádné nahrávky.
   Zub je jednostranně vetknutý nosník: vedle základního tónu zní složky kolem 6,27× a 17,5×, které rychle utichnou. */
(function () {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports;
const SKRINE = { drevo: 'Dřevěná skříňka', plech: 'Plechovka', stul: 'Položený na stole', nic: 'Jen strojek v ruce' };
let nahoda = 1; const rnd = () => ((nahoda = (nahoda * 16807) % 2147483647) / 2147483647) * 2 - 1;
/** Jeden tón (Float32Array), f v Hz. */
function ton(f, sr) {
  const T = Math.max(.9, Math.min(3.2, 3.4 * Math.pow(300 / f, .55))), n = Math.floor(sr * T), D = new Float32Array(n), S = [[1, 1, T / 6.5], [2.003, .07, T / 11], [6.267, .2, T / 45], [17.55, .07, T / 140]].filter(s => s[0] * f < sr * .45), w = 2 * Math.PI * f / sr; nahoda = Math.floor(f * 977) % 2147483646 + 1;
  for (const [k, a, u] of S) { const kr = w * k, q = Math.exp(-1 / (u * sr)), fz = k * 1.7; let e = a; for (let i = 0; i < n; i++) { D[i] += e * Math.sin(kr * i + (k === 1 ? 0 : fz)); e *= q; } }
  const nas = Math.floor(sr * .0012), kon = Math.floor(sr * .05), cv = Math.floor(sr * .006); for (let i = 0; i < cv; i++) D[i] += rnd() * .16 * Math.pow(1 - i / cv, 3); for (let i = 0; i < nas; i++) D[i] *= i / nas; for (let i = 0; i < kon; i++) D[n - 1 - i] *= i / kon; for (let i = 0; i < n; i++) D[i] *= .5; return D;
}
/** Odezva skříňky: krátký dozvuk s vlastními rezonancemi. */
function odezva(typ, sr) {
  const R = { drevo: [.3, [[190, .5], [410, .7], [730, .5], [1240, .3]], .3], plech: [.42, [[620, .5], [1370, .8], [2210, .8], [3480, .6]], .22], stul: [.16, [[120, .9], [260, .8], [520, .4]], .2] }[typ]; if (!R) return null;
  const n = Math.floor(sr * R[0]), D = new Float32Array(n); nahoda = 4242; for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-t * 6.9 / R[0]); let v = rnd() * R[2] * e; for (const [f, a] of R[1]) v += a * .16 * Math.sin(2 * Math.PI * f * t + f) * Math.exp(-t * (typ === 'plech' ? 14 : 28)); D[i] = v; } let s = 0; for (const x of D) s += x * x; const k = .9 / Math.sqrt(s); for (let i = 0; i < n; i++) D[i] *= k; return D;
}
function wav(L, R, sr) {
  const n = L.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b), s = (p, x) => [...x].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true);
  let spc = 0; for (let i = 0; i < n; i++) spc = Math.max(spc, Math.abs(L[i]), Math.abs(R[i])); const k = 32000 * (spc > 1e-6 ? Math.min(3, .92 / spc) : 0); for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.round(L[i] * k), true); v.setInt16(46 + i * 4, Math.round(R[i] * k), true); } return new Uint8Array(b);
}
if (uzel) { module.exports = { ton, odezva, wav, SKRINE }; return; }

let k = null, g = null, volba = { skrin: 'drevo', hlas: .8, chod: true }; const mezi = new Map();
/* cesta zvuku: tón → stereo → přímo + přes skříňku → omezovač; stejná pro živé hraní i pro WAV */
function graf(c) {
  const vstup = c.createGain(), primo = c.createGain(), pres = c.createGain(), konv = c.createConvolver(), ven = c.createGain(), om = c.createDynamicsCompressor(), G = { c, vstup, ven };
  konv.normalize = false; vstup.connect(primo); primo.connect(ven); vstup.connect(konv); konv.connect(pres); pres.connect(ven); ven.connect(om); om.threshold.value = -9; om.ratio.value = 5; om.connect(c.destination);
  G.nastav = () => { const o = odezva(volba.skrin, c.sampleRate); if (o) { const b = c.createBuffer(1, o.length, c.sampleRate); b.copyToChannel(o, 0); konv.buffer = b; } primo.gain.value = o ? .62 : .8; pres.gain.value = o ? .75 : 0; ven.gain.value = volba.hlas; }; G.nastav(); return G;
}
const buf = (c, f) => { const kl = c.sampleRate + '|' + f.toFixed(2); let b = mezi.get(kl); if (!b) { const d = ton(f, c.sampleRate); b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); mezi.set(kl, b); } return b; };
function zahraj(G, m, kdy, pan, sila = 1) { const z = G.c.createBufferSource(), a = G.c.createGain(), p = G.c.createStereoPanner ? G.c.createStereoPanner() : null; z.buffer = buf(G.c, 440 * Math.pow(2, (m - 69) / 12)); a.gain.value = .5 * sila; z.connect(a); if (p) { p.pan.value = pan; a.connect(p); p.connect(G.vstup); } else a.connect(G.vstup); z.start(kdy); return z; }
function start() { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; if (!k) { k = new A(); g = graf(k); } if (k.state === 'suspended') k.resume().catch(() => {}); return true; }
let zive = new Set();
/** Zahraje tón strojku (midi už se zněním); kdy = čas audia, bez něj hned. */
function hraj(m, kdy, pan = 0, sila = 1) { if (!start()) return; const z = zahraj(g, m, Math.max(k.currentTime, kdy || 0), pan, sila); zive.add(z); z.onended = () => zive.delete(z); }
let cvB = null;
function cvak(kdy) { if (!volba.chod || !k) return; if (!cvB) { const n = Math.floor(k.sampleRate * .012), d = new Float32Array(n); nahoda = 77; for (let i = 0; i < n; i++) d[i] = rnd() * Math.pow(1 - i / n, 5) * .035; cvB = k.createBuffer(1, n, k.sampleRate); cvB.copyToChannel(d, 0); } const z = k.createBufferSource(); z.buffer = cvB; z.connect(g.vstup); z.start(Math.max(k.currentTime, kdy || 0)); }
function ticho() { for (const z of zive) { try { z.stop(); } catch { /* už dozněl */ } } zive.clear(); }
/** Celá skladba do WAV přes OfflineAudioContext. ud = [[čas s, midi, pan]] */
async function doWav(ud) { const sr = 44100, dl = (ud.length ? ud[ud.length - 1][0] : 0) + 4, c = new OfflineAudioContext(2, Math.ceil(sr * dl), sr), G = graf(c); for (const [t, m, p] of ud) zahraj(G, m, t + .05, p); const b = await c.startRendering(); return wav(b.getChannelData(0), b.getChannelData(1), sr); }
window.HRACI_ZVUK = { SKRINE, start, hraj, cvak, ticho, doWav, cas: () => (k ? k.currentTime : 0), stav: () => (k ? k.state : 'zadny'), nastav: v => { volba = { ...volba, ...v }; if (g) g.nastav(); } };
})();
