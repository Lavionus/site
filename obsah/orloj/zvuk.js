/* orloj/zvuk.js – zvony a kohout spočítané v prohlížeči (ORLOJ_ZVUK), žádné nahrávky. */
(function () {
'use strict';
let k = null, vystup = null, zivy = [];
function start() {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
  if (!k) { k = new A(); const komp = k.createDynamicsCompressor(); vystup = k.createGain(); vystup.gain.value = .55; vystup.connect(komp); komp.connect(k.destination); }
  if (k.state === 'suspended') k.resume().catch(() => {}); return true;
}
const pust = (u, od, doba) => { u.start(od); u.stop(od + doba); zivy.push(u); u.onended = () => { zivy = zivy.filter(x => x !== u); }; };
/* zvon: neharmonické složky (podtón, základ, malá tercie, kvinta, oktáva…), vyšší doznívají dřív */
function zvon(f, hlas = .5, doba = 4, za = 0) {
  if (!start()) return; const t = k.currentTime + za;
  for (const [p, a, d] of [[.5, .5, 1], [1, .8, .8], [1.19, .55, .62], [1.5, .35, .5], [2, .6, .42], [2.67, .25, .28], [3.01, .2, .22], [4.1, .14, .14], [5.4, .08, .09]]) {
    const o = k.createOscillator(), g = k.createGain(); o.frequency.value = f * p * (1 + (p * 7919 % 1 - .5) * .002); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * hlas * .3, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + doba * d); o.connect(g); g.connect(vystup); pust(o, t, doba * d + .05);
  }
}
/* kohout: měch a píšťala – pilovitý tón přes dvě rezonance, čtyři slabiky */
function kohout() {
  if (!start()) return 0; const t = k.currentTime + .05, o = k.createOscillator(), g = k.createGain(), v = k.createOscillator(), vg = k.createGain(); o.type = 'sawtooth'; v.frequency.value = 27; vg.gain.value = 22; v.connect(vg); vg.connect(o.frequency);
  g.gain.setValueAtTime(0, t); o.frequency.setValueAtTime(420, t);
  for (const [a, b, f1, f2, h] of [[0, .16, 430, 620, .5], [.24, .4, 560, 760, .6], [.48, .72, 700, 900, .8], [.8, 1.9, 940, 430, 1]]) { o.frequency.setValueAtTime(f1, t + a); if (a === .8) { o.frequency.linearRampToValueAtTime(900, t + 1.25); o.frequency.exponentialRampToValueAtTime(f2, t + b); } else o.frequency.linearRampToValueAtTime(f2, t + b); g.gain.setValueAtTime(0, t + a); g.gain.linearRampToValueAtTime(.16 * h, t + a + .03); g.gain.setValueAtTime(.16 * h, t + b - .07); g.gain.linearRampToValueAtTime(0, t + b); }
  for (const [f, q, z] of [[1150, 4, 1], [2400, 6, .55]]) { const b = k.createBiquadFilter(), zz = k.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; zz.gain.value = z * 1.8; o.connect(b); b.connect(zz); zz.connect(g); } g.connect(vystup);
  pust(o, t, 2); pust(v, t, 2); return 2;
}
function ticho() { for (const u of zivy) { try { u.stop(); } catch { /* už dozněl */ } } zivy = []; }
window.ORLOJ_ZVUK = { umiracek: () => zvon(1180, .32, 1.3), hodina: za => zvon(233, .95, 5, za), kohout, ticho, start };
})();
