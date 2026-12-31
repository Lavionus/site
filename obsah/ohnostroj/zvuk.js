/* ohnostroj/zvuk.js – zvuk ohňostroje spočítaný v prohlížeči (OHNO_ZVUK), žádné nahrávky: rány, výstřely, praskání a hudba. */
(function () {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports, O = uzel ? require('./jadro.js') : window.OHNO;
const sum = s => { const r = O.rng(s); return () => r() * 2 - 1; };
/** Rána: hluboký úder a šum, který s časem temní (vyšší tóny vzduch pohltí dřív). */
function rana(sr, v) { const n = Math.floor(sr * 1.9), D = new Float32Array(n), r = sum(11 + v); let a = 0, b = 0, f = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = Math.min(1, 2 * Math.PI * (70 + 1500 * Math.exp(-t * (13 + v * 2))) / sr); a += (r() - a) * k; b += (a - b) * k; f += (46 + 60 * Math.exp(-t * 16)) / sr; D[i] = Math.min(1, t * 900) * (b * 3.4 * Math.exp(-t * 4.2) + Math.sin(2 * Math.PI * f) * .85 * Math.exp(-t * 6.5)) * (1 + .35 * Math.sin(t * (31 + v * 7)) * Math.exp(-t * 3)); } return norm(D, .9); }
function vystrel(sr) { const n = Math.floor(sr * .5), D = new Float32Array(n), r = sum(5); let a = 0; for (let i = 0; i < n; i++) { const t = i / sr; a += (r() - a) * .035; D[i] = Math.min(1, t * 400) * (a * 3 * Math.exp(-t * 15) + Math.sin(2 * Math.PI * (62 - t * 30) * t) * Math.exp(-t * 13)); } return norm(D, .8); }
/** Praskání: rostoucí a zase řídnoucí hrst krátkých lupnutí. */
function praskot(sr) { const n = Math.floor(sr * 1.7), D = new Float32Array(n), r = O.rng(9), q = sum(3); for (let i = 0; i < 95; i++) { const z = Math.floor(sr * (.05 + 1.35 * (r() + r() + r()) / 3)), l = Math.floor(sr * (.004 + r() * .012)), a = .25 + r() * .75; for (let j = 0; j < l * 4 && z + j < n; j++) D[z + j] += q() * a * Math.exp(-j / l * 1.6); } return norm(D, .7); }
/** Syčení padajících jisker. */
function sykot(sr) { const n = Math.floor(sr * 3), D = new Float32Array(n), r = sum(21), g = O.rng(8); let a = 0, z = 1; for (let i = 0; i < n; i++) { const t = i / sr, x = r(); a += (x - a) * .25; if (g() < .002) z = .5 + g(); D[i] = (x - a) * z * Math.min(1, t * 3) * Math.pow(Math.max(0, 1 - t / 3), 1.6); } return norm(D, .5); }
function dozvuk(sr) { const n = Math.floor(sr * 2.2), D = new Float32Array(n), r = sum(33); let a = 0; for (let i = 0; i < n; i++) { const t = i / sr; a += (r() - a) * (.02 + .2 * Math.exp(-t * 4)); D[i] = a * Math.exp(-t * 3) * (t < .06 ? t / .06 : 1); } let e = 0; for (const x of D) e += x * x; e = 1 / Math.sqrt(e); return D.map(x => x * e); }
/** Tón: 0 = kovový hřebínek hracího strojku, 1 = smyčce se zvonkem. */
function ton(sr, f, druh) {
  if (!druh) { const T = Math.max(1, Math.min(3, 3.2 * Math.pow(300 / f, .5))), n = Math.floor(sr * T), D = new Float32Array(n); for (const [k, a, u] of [[1, 1, T / 6.5], [2.003, .08, T / 11], [6.267, .18, T / 45]]) if (f * k < sr * .45) for (let i = 0; i < n; i++) D[i] += a * Math.exp(-i / sr / u) * Math.sin(2 * Math.PI * f * k * i / sr); for (let i = 0; i < 40; i++) D[i] *= i / 40; const c = Math.floor(sr * .05); for (let i = 0; i < c; i++) D[n - 1 - i] *= i / c; return D.map(x => x * .5); }
  const T = 2.1, n = Math.floor(sr * T), D = new Float32Array(n); for (const roz of [.996, 1, 1.0045]) for (let h = 1; h <= 7 && f * h < sr * .4; h++) { const a = Math.pow(h, -1.55) / 3, w = 2 * Math.PI * f * h * roz / sr, p = h * roz * 9; for (let i = 0; i < n; i++) { const t = i / sr; D[i] += a * Math.sin(w * i + p) * Math.min(1, t / .09) * (t < .5 ? 1 : Math.pow(Math.max(0, 1 - (t - .5) / (T - .5)), 1.7)); } }
  for (let i = 0; i < n; i++) { const t = i / sr; D[i] += (.34 * Math.exp(-t * 3.4) * Math.sin(2 * Math.PI * f * 2 * t) + .12 * Math.exp(-t * 7) * Math.sin(2 * Math.PI * f * 5.4 * t)) * Math.min(1, t * 500); } return D.map(x => x * .34);
}
const norm = (D, m) => { let s = 0; for (const x of D) s = Math.max(s, Math.abs(x)); const k = m / (s || 1); for (let i = 0; i < D.length; i++) D[i] *= k; return D; };
/** Rozvrh zvuků celého představení: [[čas, druh, u|midi]] seřazený; zpoždění = za jak dlouho zvuk doletí k divákům. */
const ZPOZDENI = [0, .5, 1, 2];
function rozvrh(P, noty) { const Z = [], zp = ZPOZDENI[P.zpozd]; if (P.zvuk < 2) for (const u of P.u) { const d = O.DRUHY[u.d], t = u.t / 100; if (!d.start) Z.push([O.odpal(u) + zp, 'vystrel', u]); Z.push([t + zp, 'rana', u]); if (d.prask) Z.push([t + 1.35 + zp, 'praskot', u]); if (d.id === 'kamuro' || d.id === 'vodopad' || d.id === 'vrba') Z.push([t + .5 + zp, 'sykot', u]); } for (const [t, m] of noty) Z.push([t + P.hz / 100, 'nota', m]); return Z.sort((a, b) => a[0] - b[0]); }
if (uzel) { module.exports = { rana, vystrel, praskot, sykot, dozvuk, ton, rozvrh, ZPOZDENI }; return; }

let c = null, g = null, hlas = .8, ztlum = false, bez = null; const B = new Map(), zive = new Set();
const buf = (k, f) => { let b = B.get(k); if (!b) { const D = f(c.sampleRate); b = c.createBuffer(1, D.length, c.sampleRate); b.copyToChannel(D, 0); B.set(k, b); } return b; };
function start() { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; if (!c) { c = new A(); const ven = c.createGain(), om = c.createDynamicsCompressor(), rany = c.createGain(), hud = c.createGain(), kv = c.createConvolver(), oz = c.createGain(); om.threshold.value = -10; om.ratio.value = 6; om.attack.value = .002; kv.normalize = false; kv.buffer = buf('dozvuk', dozvuk); oz.gain.value = .4; rany.connect(ven); rany.connect(kv); kv.connect(oz); oz.connect(ven); const hk = c.createGain(); hk.gain.value = .22; hud.connect(hk); hk.connect(kv); hud.connect(ven); ven.connect(om); om.connect(c.destination); g = { ven, om, rany, hud }; hlasitost(); } if (c.state !== 'running') return c.resume().then(() => c.state === 'running', () => false); return true; }
function hlasitost() { if (g) g.ven.gain.value = ztlum ? 0 : hlas; }
function zahraj(b, kdy, sila, pan, rych, kam, dolni) { const z = c.createBufferSource(), a = c.createGain(); z.buffer = b; z.playbackRate.value = rych; a.gain.value = sila; let k = z; if (dolni) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dolni; k.connect(f); k = f; } k.connect(a); if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; a.connect(p); p.connect(kam); } else a.connect(kam); z.start(Math.max(c.currentTime, kdy)); zive.add(z); z.onended = () => zive.delete(z); }
/** Jeden zvuk v čase kdy (hodiny zvuku). */
function zvuk(druh, x, kdy, P) {
  if (druh === 'nota') { zahraj(buf('t' + P.nastroj + '|' + x, sr => ton(sr, 440 * Math.pow(2, (x - 69) / 12), P.nastroj)), kdy, P.nastroj ? .42 : .6, 0, 1, g.hud); return; }
  const d = O.DRUHY[x.d], pan = (x.x / 63 * 2 - 1) * .6, tise = P.zvuk === 1, v = (x.k + 2) / 8;
  if (druh === 'vystrel') zahraj(buf('vystrel', vystrel), kdy, (tise ? .05 : .16) * (.6 + v), pan, 1.2 - v * .3, g.rany, tise ? 260 : 0);
  else if (druh === 'rana') zahraj(buf('rana' + x.t % 3, sr => rana(sr, x.t % 3)), kdy, d.hluk * (.35 + v * .6) * (tise ? .13 : .62), pan, 1.42 - v * .6, g.rany, tise ? 240 : d.start ? 700 : 0);
  else zahraj(buf(druh, druh === 'praskot' ? praskot : sykot), kdy, (druh === 'praskot' ? .3 : .055) * (tise ? .3 : 1), pan, .9 + v * .2, g.rany);
}
/** Spustí zvuk představení od času od (s). Vrací false, když zvuk není k dispozici. */
function hraj(P, noty, od) { ticho(); if (!c || c.state !== 'running') return false; const Z = rozvrh(P, noty), z0 = c.currentTime + .03 - od; let i = Z.findIndex(z => z[0] >= od - .02); if (i < 0) return true; const pl = () => { while (i < Z.length && z0 + Z[i][0] < c.currentTime + 1.4) { const [t, d, x] = Z[i++]; if (z0 + t > c.currentTime - .15) zvuk(d, x, z0 + t, P); } if (i >= Z.length) { clearInterval(bez); bez = null; } }; pl(); bez = setInterval(pl, 250); return true; }
/** Volná rána mimo představení: u, za kolik sekund vybuchne. */
function jedna(u, za, P) { if (!c || c.state !== 'running' || P.zvuk === 2) return; const t = c.currentTime + za, d = O.DRUHY[u.d]; if (!d.start) zvuk('vystrel', u, c.currentTime, P); zvuk('rana', u, t, P); if (d.prask) zvuk('praskot', u, t + 1.35, P); if (d.id === 'vodopad' || d.id === 'kamuro') zvuk('sykot', u, t + .5, P); }
function ticho() { clearInterval(bez); bez = null; for (const z of zive) { try { z.stop(); } catch { /* ještě nezačal nebo dozněl */ } } zive.clear(); }
let zazn = null;
window.OHNO_ZVUK = { start, hraj, jedna, ticho, rozvrh, stav: () => (c ? c.state : 'zadny'), hlasitost: (h, z) => { hlas = h; ztlum = z; hlasitost(); }, proud: () => { if (!c) return null; if (!zazn) { zazn = c.createMediaStreamDestination(); g.om.connect(zazn); } return zazn.stream; } };
})();
