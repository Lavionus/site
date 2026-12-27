/* ============================================================
   relax.js – společný základ relaxačních her (RELAX).
   Načíst před skriptem stránky; vzhled je v relax.css.

   RELAX.zvuk.start()                    – zapne zvuk (volá se samo při prvním dotyku, když je zvuk povolený)
   RELAX.zvuk.prostredi({vlny:.6,…})     – hlasitosti nahrávek přírody podle hry (0–1), přechází plynule;
                                           klíče viz NAHRAVKY; uživatel si je může v panelu přenastavit
   RELAX.zvuk.ton(nastroj, frekvence, {hlas, pan, za}) – jeden tón (misa, zvonek, kalimba, harfa, drevo, flétna)
   RELAX.zvuk.kapka/plac/sum/cvak(…)     – drobné zvuky
   RELAX.zvuk.hudba({stupnice, zaklad, hustota, nastroje} | null) – tichá skládaná hudba (hraje, jen když ji uživatel chce)
   RELAX.zvuk.vystup                     – uzel pro vlastní zvuky hry (platí na něj hlasitost, ztlumení i usínání); před spuštěním null
   await RELAX.zvuk.zkus()               – zkusí zvuk hned po otevření; false = prohlížeč čeká na dotyk
   RELAX.zvuk.pusteno(f)                 – zavolá f, až prohlížeč zvuk opravdu pustí (hned, když už hraje)
   RELAX.zvukPanel(prvek)                – posuvníky, nahrávky, časovač usínání
   RELAX.nabidka(tlacitko, panel)        – rozbalovací nabídka lišty
   RELAX.scena({scena, prodleva})        – „jen scéna“, celá obrazovka, skrývání kurzoru, displej nezhasne
   RELAX.hlaska(text, sekundy)
   RELAX.sklad(nazev)                    – {cti, zapis, smaz} nad IndexedDB (větší uložené věci)
   RELAX.ulozObrazek(canvas, jmeno)
   RELAX.krok(klic, text)                – krok ukazatele načítání (nacitani.js); bez něj jen pustí vykreslení
   RELAX.programy(gl, {jmeno: [vs, fs]}, [atributy]) – přeloží shadery najednou a počká na ně, aniž by stránka stála (kde to jde)
   ============================================================ */
(function () {
'use strict';
const KLIC = 'webapp_relax_zvuk';
const zaklad = document.currentScript ? new URL('..', document.currentScript.src).href : '';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a, b) => a + Math.random() * (b - a);
const STRANKA = (location.pathname.split('/').pop() || 'x').replace(/\.html$/, '');

/* ---------- nastavení ---------- */
const nast = { zap: true, hlas: 0.8, priroda: 0.8, hudba: 0.5, efekty: 0.8, hraje: true, pozadi: false, vrstvy: {} };
try { const u = JSON.parse(localStorage.getItem(KLIC) || 'null'); if (u && typeof u === 'object') Object.assign(nast, u); } catch { /* nevadí */ }
if (!nast.vrstvy || typeof nast.vrstvy !== 'object') nast.vrstvy = {};
let ulozCas = 0;
function uloz() { clearTimeout(ulozCas); ulozCas = setTimeout(() => { try { localStorage.setItem(KLIC, JSON.stringify(nast)); } catch { /* nevadí */ } }, 150); }

/* ==================================================================
   ZVUK
   ================================================================== */
const NAHRAVKY = {
  vlny:     ['waves', '🌊 Vlny'],            reka:  ['river', '🏞️ Potok'],
  ptaci:    ['birds', '🐦 Ptáci'],           cvrcci: ['crickets', '🦗 Cvrčci'],
  vitr:     ['wind', '🍃 Vítr'],             dest:  ['light-rain', '🌧️ Drobný déšť'],
  listi:    ['rain-on-leaves', '🌿 Déšť na listí'], ohen: ['campfire', '🔥 Ohníček'],
  hrom:     ['thunder', '⛈️ Bouřka v dálce'], zvonkohra: ['wind-chimes', '🎐 Zvonkohra ve větru'],
};
let A = null;                      // {ac, hlavni, priroda, hudba, efekty, dozvuk, …}
let cil = {};                      // co chce hra
const stopy = {};                  // klíč → {stav, zisk, zdroj}
let usneV = 0, usneCas = 0, hudbaNast = null, hudbaCas = 0, posluchaci = [];

function sumBuf(ac, sek, hnedy) {
  const n = Math.floor(ac.sampleRate * sek), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  let l = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (hnedy) { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w; }
  return b;
}
function priprav() {
  if (A) return A;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  let ac; try { ac = new AC({ latencyHint: 'balanced' }); } catch { try { ac = new AC(); } catch { return null; } }
  const G = v => { const x = ac.createGain(); x.gain.value = v; return x; };
  const hlavni = G(0), komp = ac.createDynamicsCompressor();
  komp.threshold.value = -16; komp.ratio.value = 3; komp.attack.value = 0.01; komp.release.value = 0.3;
  hlavni.connect(komp); komp.connect(ac.destination);
  const priroda = G(nast.priroda), hudba = G(0), efekty = G(nast.efekty);
  priroda.connect(hlavni); hudba.connect(hlavni); efekty.connect(hlavni);
  // dozvuk – měkká síň, výšky doznívají dřív
  const mobil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const sek = mobil ? 1.6 : 3.2, n = Math.floor(ac.sampleRate * sek), ir = ac.createBuffer(2, n, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch); let lp = 0;
    for (let i = 0; i < n; i++) { const u = i / n; lp += ((Math.random() * 2 - 1) * Math.pow(1 - u, 2.6) - lp) * (1 - 0.86 * u); d[i] = lp * Math.min(1, i / 400); }
  }
  const conv = ac.createConvolver(); conv.buffer = ir;
  const dozvuk = G(1), mokre = G(0.55); dozvuk.connect(conv); conv.connect(mokre); mokre.connect(hlavni);
  ac.addEventListener('statechange', () => { if (ac.state === 'running' && nast.zap) { const c = cekaji; cekaji = []; c.forEach(f => f()); } posluchaci.forEach(f => f()); });
  A = { ac, G, hlavni, priroda, hudba, efekty, dozvuk, bily: sumBuf(ac, 2, false), hnedy: sumBuf(ac, 3, true), hlasu: 0 };
  return A;
}
const plyn = (param, v, t) => { param.cancelScheduledValues(A.ac.currentTime); param.setTargetAtTime(v, A.ac.currentTime, t); };

/* Nahrávka má minuty; do paměti se nechá jen ~50 s výřez se zapečeným prolnutím konce do začátku,
   takže smyčka nemá šev a stopa zabere ~17 MB místo 60. */
async function nactiStopu(k) {
  const s = stopy[k]; if (s.stav) return; s.stav = 'nacita';
  try {
    const r = await fetch(zaklad + 'relaxsounds-audio/' + NAHRAVKY[k][0] + '.mp3'); if (!r.ok) throw new Error(r.status);
    const cely = await A.ac.decodeAudioData(await r.arrayBuffer());
    const sr = cely.sampleRate, prol = Math.min(3, cely.duration / 5), od = Math.min(1, cely.duration / 20);
    const delka = Math.min(k === 'hrom' ? 80 : 50, cely.duration - od - prol - 0.1);
    const n = Math.floor(delka * sr), f = Math.floor(prol * sr), o = Math.floor(od * sr);
    const buf = A.ac.createBuffer(cely.numberOfChannels, n, sr);
    for (let ch = 0; ch < cely.numberOfChannels; ch++) {
      const z = cely.getChannelData(ch), d = buf.getChannelData(ch);
      d.set(z.subarray(o, o + n));
      for (let i = 0; i < f; i++) { const u = i / f; d[i] = z[o + i] * Math.sin(u * Math.PI / 2) + z[o + n + i] * Math.cos(u * Math.PI / 2); }
    }
    s.zisk = A.G(0); s.zisk.connect(A.priroda);
    s.zdroj = A.ac.createBufferSource(); s.zdroj.buffer = buf; s.zdroj.loop = true; s.zdroj.connect(s.zisk); s.zdroj.start(0, Math.random() * delka);
    s.stav = 'hraje'; prolni();
  } catch { s.stav = 'chyba'; setTimeout(() => { if (stopy[k] && stopy[k].stav === 'chyba') stopy[k].stav = ''; }, 20000); }
}
const mojeVrstvy = () => nast.vrstvy[STRANKA] || {};
const uroven = k => { const m = mojeVrstvy()[k]; return m === undefined ? (cil[k] || 0) : m; };
function prolni() {
  if (!A || !nast.zap) return;
  for (const k in NAHRAVKY) {
    const v = uroven(k), s = stopy[k] || (stopy[k] = {});
    if (v > 0.001 && nast.priroda > 0.001 && !s.stav) nactiStopu(k);
    if (s.stav === 'hraje') {
      plyn(s.zisk.gain, v * 1.6, 1.4);
      clearTimeout(s.pryc);                    // dlouho ztichlá stopa uvolní paměť
      if (v <= 0.001) s.pryc = setTimeout(() => { try { s.zdroj.stop(); s.zdroj.disconnect(); s.zisk.disconnect(); } catch { /* už stojí */ } delete stopy[k]; }, 30000);
    }
  }
}
function prostredi(o) { cil = Object.assign({}, o); prolni(); posluchaci.forEach(f => f()); }

function start() {
  if (!nast.zap) return false;
  if (!priprav()) return false;
  if (A.ac.state !== 'running') A.ac.resume().catch(() => { /* čeká na dotyk */ });
  plyn(A.hlavni.gain, nast.hlas, 0.6); prolni(); spustHudbu();
  return true;
}
function prepni(zap) {
  nast.zap = zap === undefined ? !nast.zap : !!zap; uloz();
  if (nast.zap) start();
  else if (A) { plyn(A.hlavni.gain, 0, 0.25); clearTimeout(hudbaCas); hudbaCas = 0; const a = A; setTimeout(() => { if (!nast.zap) a.ac.suspend().catch(() => {}); }, 1500); }
  posluchaci.forEach(f => f());
  return nast.zap;
}
const hrajeZvuk = () => !!(A && nast.zap && A.ac.state === 'running');
async function zkus() { if (!nast.zap) return false; const z = navigator.getAutoplayPolicy ? navigator.getAutoplayPolicy('audiocontext') : 'allowed'; if (z !== 'allowed') return hrajeZvuk(); start(); for (let i = 0; i < 12 && !hrajeZvuk(); i++) await new Promise(ok => setTimeout(ok, 25)); return hrajeZvuk(); }
let cekaji = []; function pusteno(f) { if (hrajeZvuk()) f(); else cekaji.push(f); }

/* ---------- nástroje: násobky základního tónu, síla, doznívání (s) ---------- */
const NASTROJE = {
  misa:    { a: 0.02,  castice: [[1, 0.5, 6], [1.004, 0.4, 6.5], [2.71, 0.22, 3.6], [5.03, 0.09, 1.8], [7.9, 0.03, 0.8]], mokre: 0.8 },
  zvonek:  { a: 0.002, castice: [[1, 0.5, 2.6], [2.756, 0.26, 1.5], [5.404, 0.12, 0.7], [8.93, 0.05, 0.3]], mokre: 0.6 },
  trubice: { a: 0.004, castice: [[1, 0.42, 4.2], [2.01, 0.1, 2.4], [2.756, 0.22, 2.4], [5.404, 0.07, 1.1]], mokre: 0.75 },
  kalimba: { a: 0.002, castice: [[1, 0.65, 1.1], [2, 0.1, 0.5], [5.9, 0.1, 0.09]], mokre: 0.4 },
  harfa:   { a: 0.003, castice: [[1, 0.5, 1.9], [2, 0.24, 1.1], [3, 0.12, 0.7], [4, 0.06, 0.45], [5, 0.03, 0.3]], mokre: 0.5 },
  marimba: { a: 0.002, castice: [[1, 0.7, 0.75], [3.93, 0.16, 0.18], [9.2, 0.05, 0.06]], mokre: 0.35 },
  drevo:   { a: 0.001, castice: [[1, 0.7, 0.1], [2.42, 0.3, 0.05]], mokre: 0.3 },
  sklo:    { a: 0.004, castice: [[1, 0.5, 1.6], [2.32, 0.18, 1.1], [4.25, 0.1, 0.6]], mokre: 0.7 },
  fletna:  { a: 0.12,  castice: [[1, 0.5, 0.9], [2, 0.09, 0.6], [3, 0.03, 0.4]], mokre: 0.7 },
};
function ton(nastroj, f, o = {}) {
  if (!hrajeZvuk() || A.hlasu > 90 || !(f > 0)) return;
  const N = NASTROJE[nastroj] || NASTROJE.zvonek, ac = A.ac, t = ac.currentTime + Math.max(0, o.za || 0) + 0.004;
  const vyst = A.G((o.hlas === undefined ? 0.5 : o.hlas) * 0.5);
  let konec = vyst;
  if (ac.createStereoPanner) { konec = ac.createStereoPanner(); konec.pan.value = clamp(o.pan || 0, -1, 1); vyst.connect(konec); }
  konec.connect(o.sbernice || A.efekty);
  const m = A.G(N.mokre * (o.sbernice === A.hudba ? nast.hudba : nast.efekty)); konec.connect(m); m.connect(A.dozvuk);
  let zbyva = 0, nejdelsi = 0;
  for (const [nas, sila, dozn] of N.castice) {
    if (f * nas > ac.sampleRate * 0.45) continue;
    const os = ac.createOscillator(), g = ac.createGain(), d = dozn * (o.delka || 1) * clamp(Math.pow(440 / f, 0.35), 0.5, 1.8);
    os.frequency.value = f * nas; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(sila, t + N.a);
    g.gain.setTargetAtTime(0, t + N.a, d / 3.2);
    os.connect(g); g.connect(vyst); os.start(t); os.stop(t + N.a + d * 1.9); nejdelsi = Math.max(nejdelsi, d);
    zbyva++; A.hlasu++;
    os.onended = () => { A.hlasu--; if (--zbyva === 0) { vyst.disconnect(); konec.disconnect(); m.disconnect(); } };
  }
}
/* filtrovaný šum s obálkou – šplouchnutí, hrábě, krok, list */
function sum(o = {}) {
  if (!hrajeZvuk() || A.hlasu > 90) return;
  const ac = A.ac, t = ac.currentTime + (o.za || 0) + 0.004, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = o.hnedy ? A.hnedy : A.bily; s.loop = true; fl.type = o.typ || 'bandpass'; fl.Q.value = o.q || 0.8;
  fl.frequency.setValueAtTime(o.f || 1200, t); if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + (o.delka || 0.3));
  const u = o.utok || 0.01, d = o.delka || 0.3;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.hlas === undefined ? 0.2 : o.hlas, t + u); g.gain.setTargetAtTime(0, t + u, d / 3);
  s.connect(fl); fl.connect(g); let k = g;
  if (ac.createStereoPanner) { k = ac.createStereoPanner(); k.pan.value = clamp(o.pan || 0, -1, 1); g.connect(k); }
  k.connect(A.efekty); s.start(t, Math.random() * 1.5); s.stop(t + u + d * 2); A.hlasu++;
  s.onended = () => { A.hlasu--; k.disconnect(); };
}
function kapka(o = {}) {
  if (!hrajeZvuk() || A.hlasu > 90) return;
  const ac = A.ac, t = ac.currentTime + (o.za || 0) + 0.004, os = ac.createOscillator(), g = ac.createGain(), f = o.f || rnd(500, 1100), h = o.hlas === undefined ? 0.18 : o.hlas;
  os.frequency.setValueAtTime(f, t); os.frequency.exponentialRampToValueAtTime(f * rnd(1.7, 2.4), t + 0.07);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(h, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  os.connect(g); let k = g;
  if (ac.createStereoPanner) { k = ac.createStereoPanner(); k.pan.value = clamp(o.pan || 0, -1, 1); g.connect(k); }
  k.connect(A.efekty); const m = A.G(0.5 * nast.efekty); k.connect(m); m.connect(A.dozvuk);
  os.start(t); os.stop(t + 0.2); A.hlasu++; os.onended = () => { A.hlasu--; k.disconnect(); m.disconnect(); };
}
const plac = (o = {}) => { const h = o.hlas === undefined ? 0.2 : o.hlas; sum({ f: 900, f2: 350, q: 0.6, delka: 0.35, hlas: h, pan: o.pan }); kapka({ f: 380, hlas: h * 0.7, pan: o.pan, za: 0.04 }); kapka({ hlas: h * 0.4, pan: o.pan, za: 0.13 }); };
const cvak = (o = {}) => { ton('drevo', o.f || rnd(700, 900), { hlas: o.hlas === undefined ? 0.35 : o.hlas, pan: o.pan }); };

/* souvislý zvuk řízený hrou (hrabání písku, proud vody): vrátí {nastav(hlas 0–1, f), konec} */
function plynuly(o = {}) {
  let z = null;
  return {
    nastav(h, f, pan) {
      if (!hrajeZvuk()) return;
      if (!z) {
        if (h <= 0) return;
        const ac = A.ac, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = A.G(0), p = ac.createStereoPanner ? ac.createStereoPanner() : A.G(1);
        s.buffer = o.hnedy ? A.hnedy : A.bily; s.loop = true; fl.type = o.typ || 'bandpass'; fl.frequency.value = o.f || 2000; fl.Q.value = o.q || 0.7;
        s.connect(fl); fl.connect(g); g.connect(p); p.connect(A.efekty); s.start(); z = { s, fl, g, p };
      }
      const t = A.ac.currentTime; z.g.gain.setTargetAtTime(h, t, 0.05); if (f) z.fl.frequency.setTargetAtTime(f, t, 0.05); if (pan !== undefined && z.p.pan) z.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.05);
    },
    konec() { if (!z) return; const y = z; z = null; y.g.gain.setTargetAtTime(0, A.ac.currentTime, 0.08); setTimeout(() => { try { y.s.stop(); y.p.disconnect(); } catch { /* už stojí */ } }, 600); },
  };
}

/* ---------- tichá hudba: pomalé akordy + řídká melodie krokem po stupnici ---------- */
const STUPNICE = {
  zen:    [0, 1, 5, 7, 8],        // in-sen / hirajoši – japonská zahrada
  pentaDur: [0, 2, 4, 7, 9], pentaMol: [0, 3, 5, 7, 10],
  lydicka: [0, 2, 4, 6, 7, 9, 11], dorska: [0, 2, 3, 5, 7, 9, 10], akordova: [0, 4, 7, 11, 14],
};
const midi = m => 440 * Math.pow(2, (m - 69) / 12);
function stupen(stupnice, zakladM, i) { const s = STUPNICE[stupnice] || STUPNICE.pentaDur, n = s.length; return midi(zakladM + s[((i % n) + n) % n] + 12 * Math.floor(i / n)); }
let mel = 5, takt = 0;
function hudba(o) { hudbaNast = o ? Object.assign({ stupnice: 'pentaDur', zaklad: 57, hustota: 1, nastroje: ['harfa', 'kalimba'] }, o) : null; spustHudbu(); }
function spustHudbu() {
  if (!A) return;
  const chci = !!(hudbaNast && nast.zap && nast.hraje);
  plyn(A.hudba.gain, chci ? nast.hudba : 0, 1.2);
  if (chci && !hudbaCas) hudbaCas = setTimeout(hrajHudbu, 600);
  if (!chci) { clearTimeout(hudbaCas); hudbaCas = 0; }
}
function pad(freq, delka) {
  if (A.hlasu > 70) return;
  const ac = A.ac, t = ac.currentTime + 0.05, g = A.G(0), fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 620; fl.Q.value = 0.3;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.055, t + delka * 0.4); g.gain.linearRampToValueAtTime(0, t + delka * 1.25);
  fl.connect(g); g.connect(A.hudba); const m = A.G(0.7 * nast.hudba); g.connect(m); m.connect(A.dozvuk); let z = 0;
  freq.forEach(f => [-3, 4].forEach(c => { const os = ac.createOscillator(); os.type = 'triangle'; os.frequency.value = f; os.detune.value = c + rnd(-1, 1); os.connect(fl); os.start(t); os.stop(t + delka * 1.3); z++; A.hlasu++; os.onended = () => { A.hlasu--; if (--z === 0) { g.disconnect(); m.disconnect(); } }; }));
}
function hrajHudbu() {
  hudbaCas = 0; if (!A || !hudbaNast || !nast.zap || !nast.hraje) return;
  const H = hudbaNast;
  if (A.ac.state === 'running') {
    if (takt % 6 === 0) { const k = [0, 3, 1, 2][Math.floor(takt / 6) % 4]; pad([stupen(H.stupnice, H.zaklad - 12, k), stupen(H.stupnice, H.zaklad - 12, k + 2), stupen(H.stupnice, H.zaklad, k + 1)], 13); }
    if (Math.random() < 0.72) {
      const n = Math.random() < 0.25 ? 3 : Math.random() < 0.4 ? 2 : 1, na = H.nastroje[Math.floor(Math.random() * H.nastroje.length)], pan = rnd(-0.6, 0.6);
      for (let i = 0; i < n; i++) { mel = clamp(mel + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)], 1, 11); ton(na, stupen(H.stupnice, H.zaklad, mel), { hlas: rnd(0.16, 0.32), pan, za: i * rnd(0.28, 0.5), sbernice: A.hudba }); }
    }
    takt++;
  }
  hudbaCas = setTimeout(hrajHudbu, rnd(1500, 3400) / (H.hustota || 1));
}

/* ---------- usínání a skrytá záložka ---------- */
function usni(min) {
  clearInterval(usneCas); usneV = min ? Date.now() + min * 60000 : 0; if (!min) { if (A) plyn(A.hlavni.gain, nast.hlas, 0.5); return; }
  start();
  usneCas = setInterval(() => {
    const zb = (usneV - Date.now()) / 1000;
    if (zb <= 0) { clearInterval(usneCas); usneV = 0; prepni(false); }
    else if (zb < 60 && A) plyn(A.hlavni.gain, nast.hlas * zb / 60, 2);
  }, 2000);
}
document.addEventListener('visibilitychange', () => {
  if (!A || !nast.zap || nast.pozadi || usneV) return;
  if (document.hidden) { plyn(A.hlavni.gain, 0, 0.2); setTimeout(() => { if (document.hidden && !usneV && !nast.pozadi) A.ac.suspend().catch(() => {}); }, 900); }
  else start();
});
/* první dotyk zapne zvuk (prohlížeč ho dřív nepustí). U prstu se za dotyk počítá až jeho zvednutí, proto i pointerup, touchend a click. */
['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(ev => addEventListener(ev, () => { if (nast.zap && (!A || A.ac.state !== 'running' && A.ac.state !== 'closed')) start(); }, { capture: true, passive: true }));

/* ==================================================================
   OVLÁDÁNÍ
   ================================================================== */
const el = (tag, o, ...deti) => { const e = document.createElement(tag); for (const k in o || {}) k === 'text' ? e.textContent = o[k] : k.startsWith('on') ? e[k] = o[k] : k in e && k !== 'list' ? e[k] = o[k] : e.setAttribute(k, o[k]); e.append(...deti); return e; };

let otevrena = null;
function zavriNabidku(zpet) { if (!otevrena) return; const o = otevrena; otevrena = null; o.panel.hidden = true; o.tl.setAttribute('aria-expanded', 'false'); if (zpet) o.tl.focus(); }
function umisti() {
  if (!otevrena) return;
  const { tl, panel } = otevrena, r = tl.getBoundingClientRect(), dole = innerHeight - r.bottom - 34, nahore = r.top - 12;
  const nahoru = dole < 220 && nahore > dole;
  panel.style.maxHeight = Math.max(120, nahoru ? nahore : dole) + 'px';
  panel.style.left = clamp(r.left, 8, Math.max(8, innerWidth - panel.offsetWidth - 8)) + 'px';
  panel.style.top = (nahoru ? Math.max(6, r.top - 6 - panel.offsetHeight) : r.bottom + 6) + 'px';
}
function nabidka(tl, panel, o = {}) {
  panel.classList.add('rx-nabidka'); panel.hidden = true; tl.setAttribute('aria-haspopup', 'true'); tl.setAttribute('aria-expanded', 'false');
  tl.addEventListener('click', () => {
    const byla = otevrena && otevrena.panel === panel; zavriNabidku(); if (byla) return;
    if (o.pred) o.pred(panel);
    panel.hidden = false; otevrena = { tl, panel }; tl.setAttribute('aria-expanded', 'true'); umisti();
  });
  if (o.zavriPoVolbe) panel.addEventListener('click', e => { if (e.target.closest('button')) zavriNabidku(); });
}
document.addEventListener('pointerdown', e => { if (otevrena && !otevrena.panel.contains(e.target) && !otevrena.tl.contains(e.target)) zavriNabidku(); }, true);
addEventListener('keydown', e => { if (e.key === 'Escape' && otevrena) { e.stopImmediatePropagation(); zavriNabidku(true); } }, true);
addEventListener('resize', umisti);

function tahlo(popis, hodnota, zmena) {
  const i = el('input', { type: 'range', min: 0, max: 1, step: 0.01, 'aria-label': popis }); i.value = hodnota; i.oninput = () => zmena(+i.value);
  return el('div', { className: 'rx-tah' }, el('span', { text: popis }), i);
}
function zvukPanel(p) {
  const kresli = () => {
    p.replaceChildren();
    const b = el('button', { className: 'tl', text: nast.zap ? '🔊 Zvuk je zapnutý' : '🔇 Zvuk je vypnutý', onclick: () => prepni() }); b.setAttribute('aria-pressed', String(nast.zap));
    p.append(b, el('h3', { text: 'Hlasitost' }),
      tahlo('Celkem', nast.hlas, v => { nast.hlas = v; uloz(); if (A && nast.zap) plyn(A.hlavni.gain, v, 0.05); }),
      tahlo('Příroda', nast.priroda, v => { nast.priroda = v; uloz(); if (A) { plyn(A.priroda.gain, v, 0.05); prolni(); } }),
      tahlo('Zvuky hry', nast.efekty, v => { nast.efekty = v; uloz(); if (A) plyn(A.efekty.gain, v, 0.05); }));
    if (hudbaNast) {
      p.append(tahlo('Hudba', nast.hudba, v => { nast.hudba = v; uloz(); spustHudbu(); }));
      const h = el('input', { type: 'checkbox' }); h.checked = nast.hraje; h.onchange = () => { nast.hraje = h.checked; uloz(); if (nast.hraje) start(); spustHudbu(); };
      p.append(el('label', { className: 'rx-volba' }, h, el('span', { text: 'Tichá hudba – skládá se sama' })));
    }
    p.append(el('h3', { text: 'Příroda kolem' }));
    for (const k in NAHRAVKY) p.append(tahlo(NAHRAVKY[k][1], uroven(k), v => { (nast.vrstvy[STRANKA] = nast.vrstvy[STRANKA] || {})[k] = v; uloz(); start(); prolni(); zpet.disabled = false; }));
    const zpet = el('button', { className: 'tl', text: '↺ Jak zní hra sama', onclick: () => { delete nast.vrstvy[STRANKA]; uloz(); prolni(); kresli(); umisti(); } }); zpet.disabled = !nast.vrstvy[STRANKA];
    p.append(zpet, el('h3', { text: 'Usínání' }));
    const s = el('select', { 'aria-label': 'Ztlumit a vypnout zvuk' }); [[0, 'zvuk nevypínat'], [10, 'vypnout za 10 min'], [20, 'vypnout za 20 min'], [30, 'vypnout za 30 min'], [60, 'vypnout za hodinu']].forEach(([m, t]) => s.append(el('option', { value: m, text: t })));
    s.onchange = () => usni(+s.value);
    const zb = usneV ? Math.ceil((usneV - Date.now()) / 60000) : 0; if (zb) s.value = String([10, 20, 30, 60].find(m => m >= zb) || 60);
    const pz = el('input', { type: 'checkbox' }); pz.checked = nast.pozadi; pz.onchange = () => { nast.pozadi = pz.checked; uloz(); };
    p.append(s, el('label', { className: 'rx-volba' }, pz, el('span', { text: 'Hrát i v zavřené záložce na pozadí' })),
      el('p', { text: 'Nahrávky se stahují, až když jsou potřeba (jedna má 1–4 MB).' })); if (window.OBRAZ) OBRAZ.panel(p);
  };
  kresli(); posluchaci.push(() => { if (p.hidden) return; const f = document.activeElement; if (f && p.contains(f) && f.type === 'range') return; kresli(); });
  return kresli;
}
/* hotové tlačítko 🔊 v liště: rozbalí panel zvuku */
function zvukTlacitko(tl) {
  const p = el('div', { id: 'rxZvuk' }); document.body.append(p); const kresli = zvukPanel(p);
  nabidka(tl, p, { pred: kresli }); const stav = () => { const ceka = nast.zap && !hrajeZvuk(); tl.textContent = nast.zap ? '🔊' : '🔇'; tl.classList.toggle('rx-ceka', ceka); tl.title = ceka ? 'Zvuk začne prvním klepnutím do hry' : 'Zvuk, hudba a usínání (M vypne a zapne)'; tl.setAttribute('aria-label', 'Zvuk'); }; stav(); posluchaci.push(stav);
}

/* ---------- scéna ---------- */
let hlEl = null, hlCas = 0, scenaEl = null;
function hlaska(text, sek = 3.5) {
  if (!hlEl) { hlEl = el('div', { className: 'rx-hlaska', role: 'status' }); (scenaEl || document.body).append(hlEl); }
  hlEl.textContent = text; void hlEl.offsetWidth; hlEl.classList.add('videt'); clearTimeout(hlCas); hlCas = setTimeout(() => hlEl.classList.remove('videt'), sek * 1000);
}
let zamek = null;
async function drzDisplej(chci) {
  try { if (chci && !zamek && navigator.wakeLock && !document.hidden) { zamek = await navigator.wakeLock.request('screen'); zamek.addEventListener('release', () => { zamek = null; }); } else if (!chci && zamek) { zamek.release(); zamek = null; } } catch { /* nejde, nevadí */ }
}
const vCele = () => document.fullscreenElement || document.webkitFullscreenElement || null;
function scena(o) {
  scenaEl = o.scena; const B = document.body; let cas = 0;
  const jen = zap => { B.classList.toggle('rx-jen', zap); zavriNabidku(); drzDisplej(zap); dispatchEvent(new Event('resize')); if (zap) probud(); else B.classList.remove('rx-necinny'); };
  const probud = () => { B.classList.remove('rx-necinny'); clearTimeout(cas); if (B.classList.contains('rx-jen')) cas = setTimeout(() => B.classList.add('rx-necinny'), (o.prodleva || 4) * 1000); };
  const cela = () => {
    if (vCele()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    const c = document.documentElement, f = c.requestFullscreen || c.webkitRequestFullscreen; jen(true);
    if (f) try { const p = f.call(c); if (p && p.catch) p.catch(() => { /* rám ji nepovolil – zůstane aspoň jen scéna */ }); } catch { /* totéž */ }
  };
  const zpet = () => { if (vCele()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); jen(false); };
  scenaEl.append(el('button', { className: 'rx-ousko', text: '☰ Ovládání', title: 'Vrátit ovládání (Esc)', onclick: zpet }));
  ['pointermove', 'pointerdown', 'keydown'].forEach(ev => addEventListener(ev, probud, { passive: true }));
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => { if (!vCele() && B.classList.contains('rx-jen')) jen(false); }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && B.classList.contains('rx-jen')) drzDisplej(true); });
  if (o.tlacitko) { o.tlacitko.onclick = cela; o.tlacitko.title = 'Jen scéna přes celou obrazovku (F)'; o.tlacitko.setAttribute('aria-label', 'Celá obrazovka'); }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
    const k = e.key.toLowerCase();
    if (k === 'f') cela(); else if (k === 'm') prepni(); else if (k === 'escape' && B.classList.contains('rx-jen')) zpet();
  });
  return { jen, cela, zpet };
}

/* plátno, které drží velikost scény a hustotu bodů displeje */
function platno(cv, zmena, maxDpr = 2) {
  const f = () => { const r = cv.parentElement.getBoundingClientRect(), dpr = window.OBRAZ ? OBRAZ.dpr(maxDpr) : Math.min(devicePixelRatio || 1, maxDpr), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height)); if (cv.width === Math.round(w * dpr) && cv.height === Math.round(h * dpr)) return; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); zmena(w, h, dpr); };
  if (window.ResizeObserver) new ResizeObserver(f).observe(cv.parentElement); addEventListener('resize', f); if (window.OBRAZ) OBRAZ.zmena(f); f(); return f;
}
/* smyčka: volá krok(dt, t) – dt nejvýš 0,05 s, skrytá záložka stojí */
function smycka(krok) { let p = 0; const f = c => { requestAnimationFrame(f); const t = c / 1000, dt = Math.min(0.05, p ? t - p : 0.016); p = t; if (document.hidden) return; krok(dt, t); if (snimku < 2 && ++snimku === 2 && window.NACITANI) NACITANI.hotovo(); }; requestAnimationFrame(f); }
let snimku = 0;

/* ---------- načítání ---------- */
const krokNacteni = (k, t) => window.NACITANI ? NACITANI.krok(k, t) : new Promise(ok => setTimeout(ok, 0));
function zacniProgram(g, v, f, atributy = []) { const p = g.createProgram(), sh = [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]].map(([t, z]) => { const x = g.createShader(t); g.shaderSource(x, z); g.compileShader(x); g.attachShader(p, x); return x; }); atributy.forEach((a, i) => g.bindAttribLocation(p, i, a)); g.linkProgram(p); return { p, sh }; }
function dokonciProgram(g, o) { if (!g.getProgramParameter(o.p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(o.sh.map(x => g.getShaderInfoLog(x)).join(' ') + g.getProgramInfoLog(o.p)); const u = {}, n = g.getProgramParameter(o.p, g.ACTIVE_UNIFORMS) || 0; for (let i = 0; i < n; i++) { const k = g.getActiveUniform(o.p, i).name.replace('[0]', ''); u[k] = g.getUniformLocation(o.p, k); } o.sh.forEach(x => g.deleteShader(x)); return { p: o.p, u }; }
/* všechny naráz: ovladač je překládá vedle sebe; kde umí hlásit konec, čeká se bez zablokování stránky */
async function programy(g, zdroje, atributy) { const ext = g.getExtension('KHR_parallel_shader_compile'), z = Object.entries(zdroje).map(([k, [v, f]]) => [k, zacniProgram(g, v, f, atributy)]), P = {}; for (const [k, o] of z) { if (ext) { const do_ = performance.now() + 15000; while (!g.isContextLost() && performance.now() < do_ && !g.getProgramParameter(o.p, ext.COMPLETION_STATUS_KHR)) await new Promise(ok => setTimeout(ok, 12)); } P[k] = dokonciProgram(g, o); } return P; }
const programyHned = (g, zdroje, atributy) => Object.fromEntries(Object.entries(zdroje).map(([k, [v, f]]) => [k, zacniProgram(g, v, f, atributy)]).map(([k, o]) => [k, dokonciProgram(g, o)]));

/* ---------- úložiště ---------- */
function sklad(nazev) {
  const otevri = () => new Promise((ok, ne) => { const r = indexedDB.open('webapp_relax', 1); r.onupgradeneeded = () => r.result.createObjectStore('data'); r.onsuccess = () => ok(r.result); r.onerror = () => ne(r.error); });
  let db = null;
  const akce = async (rezim, f) => { db = db || otevri(); const d = await db; return new Promise((ok, ne) => { const t = d.transaction('data', rezim), r = f(t.objectStore('data')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => ne(t.error); }); };
  return {
    cti: k => akce('readonly', s => s.get(nazev + '/' + k)).catch(() => undefined),
    zapis: (k, v) => akce('readwrite', s => s.put(v, nazev + '/' + k)).then(() => true, () => false),
    smaz: k => akce('readwrite', s => s.delete(nazev + '/' + k)).then(() => true, () => false),
  };
}
function ulozObrazek(cv, jmeno) { cv.toBlob(b => { if (!b) { hlaska('Obrázek se nepodařilo vytvořit.'); return; } const a = el('a', { href: URL.createObjectURL(b), download: jmeno + '.png' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); hlaska('Obrázek je uložený ve stažených souborech.'); }, 'image/png'); }
/* náhoda se semínkem – stejná výsadba po načtení */
function nahoda(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

window.RELAX = {
  zvuk: { start, prepni, zkus, pusteno, prostredi, hudba, ton, sum, kapka, plac, cvak, plynuly, usni, stupen, midi, STUPNICE, NAHRAVKY, NASTROJE, get zapnuto() { return nast.zap; }, get hraje() { return hrajeZvuk(); }, get kontext() { return A && A.ac; }, get vystup() { return A && A.efekty; }, stav: () => ({ nast, cil, stopy: Object.fromEntries(Object.entries(stopy).map(([k, s]) => [k, s.stav || ''])), hlasu: A ? A.hlasu : 0, ac: A ? A.ac.state : null }) },
  krok: krokNacteni, programy, programyHned, zvukPanel, zvukTlacitko, nabidka, zavriNabidku, scena, hlaska, platno, smycka, sklad, ulozObrazek, nahoda, el, clamp, rnd,
  pomalu: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches),
};
})();
