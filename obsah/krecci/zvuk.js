/* Hadí komando – zvuky a hudba syntetizované ve WebAudio (žádné soubory).
   Drsný zvuk v duchu her 90. let: zkreslení, hluboké výbuchy, temná pochodová hudba. */
(function (global) {
  'use strict';
  let ctx = null, hlavni = null, efekty = null, sum = null;
  let zapnuto = true, hudbaZap = true;
  try { zapnuto = localStorage.getItem('webapp_hra_krecci_zvuk') !== '0'; hudbaZap = localStorage.getItem('webapp_hra_krecci_hudba') !== '0'; } catch (e) { /* nevadí */ }
  let hudbaGain = null, hudbaTimer = null, hudbaCas = 0, hudbaKrok = 0, hudbaNalada = 0;

  function krivka(sila) {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = (1 + sila) * x / (1 + sila * Math.abs(x)); }
    return c;
  }

  function kontext() {
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      hlavni = ctx.createGain(); hlavni.gain.value = 0.5; hlavni.connect(ctx.destination);
      // efekty jdou přes mírné zkreslení – „špinavý“ zvuk starých zvukovek
      const ws = ctx.createWaveShaper(); ws.curve = krivka(6); ws.oversample = '2x';
      efekty = ctx.createGain(); efekty.gain.value = 0.8;
      efekty.connect(ws); ws.connect(hlavni);
      sum = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = sum.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function obalka(gn, t, a, d, v) {
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(v, t + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  function ton(typ, f1, f2, delka, hlasitost, zpozdeni, cil) {
    const c = kontext(); if (!c || (!zapnuto && !cil)) return;
    const t = c.currentTime + (zpozdeni || 0);
    const o = c.createOscillator(), gn = c.createGain();
    o.type = typ; o.frequency.setValueAtTime(f1, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + delka);
    obalka(gn, t, 0.004, delka, hlasitost || 0.3);
    o.connect(gn); gn.connect(cil || efekty);
    o.start(t); o.stop(t + delka + 0.05);
  }

  function hluk(delka, f1, f2, hlasitost, q, zpozdeni, typ, cil) {
    const c = kontext(); if (!c || (!zapnuto && !cil)) return;
    const t = c.currentTime + (zpozdeni || 0);
    const s = c.createBufferSource(); s.buffer = sum; s.loop = true;
    const f = c.createBiquadFilter(); f.type = typ || 'lowpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + delka);
    const gn = c.createGain(); obalka(gn, t, 0.005, delka, hlasitost || 0.5);
    s.connect(f); f.connect(gn); gn.connect(cil || efekty);
    s.start(t, Math.random() * 0.5); s.stop(t + delka + 0.05);
  }

  // ---------- hudba: temný pochod v mollu (bicí, zkreslený bas, řídká melodie) ----------
  const NALADY = [
    { tempo: 88, akordy: [[45, 48, 52], [45, 48, 52], [41, 45, 48], [43, 47, 50]], stupnice: [0, 3, 5, 7, 10] },    // a moll
    { tempo: 100, akordy: [[40, 43, 47], [41, 45, 48], [40, 43, 47], [38, 41, 45]], stupnice: [0, 1, 3, 5, 7, 8] },  // e frygicky
    { tempo: 76, akordy: [[38, 41, 45], [34, 38, 41], [36, 40, 43], [33, 37, 40]], stupnice: [0, 3, 5, 7, 10] },    // d moll, pomalu
  ];
  const mf = m => 440 * Math.pow(2, (m - 69) / 12);
  function nota(t, typ, midi, delka, hl) {
    const o = ctx.createOscillator(), g2 = ctx.createGain();
    o.type = typ; o.frequency.setValueAtTime(mf(midi), t);
    g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(hl, t + 0.01);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + delka);
    o.connect(g2); g2.connect(hudbaGain); o.start(t); o.stop(t + delka + 0.05);
  }
  function kopak(t) {
    const o = ctx.createOscillator(), g2 = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.16);
    g2.gain.setValueAtTime(0.7, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g2); g2.connect(hudbaGain); o.start(t); o.stop(t + 0.25);
  }
  function virbl(t, hl) {
    const s = ctx.createBufferSource(); s.buffer = sum;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    const g2 = ctx.createGain(); g2.gain.setValueAtTime(hl, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    s.connect(f); f.connect(g2); g2.connect(hudbaGain); s.start(t, Math.random() * 0.5); s.stop(t + 0.14);
  }
  function naplanujHudbu() {
    if (!ctx || !hudbaZap) return;
    if (typeof document !== 'undefined' && document.hidden) { hudbaCas = 0; return; }
    const n = NALADY[hudbaNalada % NALADY.length];
    const osmina = 60 / n.tempo / 2;
    if (hudbaCas < ctx.currentTime) hudbaCas = ctx.currentTime + 0.05;
    while (hudbaCas < ctx.currentTime + 0.35) {
      const takt = Math.floor(hudbaKrok / 8) % n.akordy.length, v = hudbaKrok % 8;
      const ak = n.akordy[takt];
      if (v === 0 || v === 4 || (v === 7 && takt % 2)) kopak(hudbaCas);
      if (v === 2 || v === 6) virbl(hudbaCas, 0.35);
      else if (v % 2 === 1) virbl(hudbaCas, 0.06);
      // zkreslený bas – osminový riff
      nota(hudbaCas, 'sawtooth', ak[0] - 12 + (v === 3 || v === 7 ? 7 : 0), osmina * 0.9, 0.11);
      if (v % 4 === 0 && Math.random() < 0.55) {
        const st = n.stupnice[Math.floor(Math.random() * n.stupnice.length)];
        nota(hudbaCas, 'square', ak[0] + 12 + st, osmina * 2.6, 0.035);
      }
      hudbaCas += osmina; hudbaKrok++;
    }
  }
  function spustHudbu() {
    if (!hudbaZap || !kontext()) return;
    if (!hudbaGain) {
      hudbaGain = ctx.createGain(); hudbaGain.gain.value = 0.42;
      const ws = ctx.createWaveShaper(); ws.curve = krivka(3);
      hudbaGain.connect(ws); ws.connect(hlavni);
    }
    if (!hudbaTimer) hudbaTimer = setInterval(naplanujHudbu, 110);
  }
  function zastavHudbu() { if (hudbaTimer) { clearInterval(hudbaTimer); hudbaTimer = null; } }

  const Z = {
    vybuch(r) {
      const k = Math.min(1.7, r / 40);
      hluk(0.7 + 0.6 * k, 2600 * k, 45, 0.8 + 0.2 * k);
      ton('sine', 75, 22, 0.6 * k + 0.3, 0.7);
      hluk(0.25, 5000, 800, 0.25, 1, 0, 'highpass');
    },
    vystrel() { hluk(0.4, 2200, 300, 0.35, 2); ton('square', 140, 60, 0.12, 0.2); },
    hrach() { hluk(0.32, 5000, 300, 0.85, 1); ton('square', 80, 35, 0.16, 0.45); },
    pistole() { hluk(0.12, 7000, 900, 0.7, 1); ton('square', 260, 70, 0.06, 0.3); },
    samopal() { hluk(0.07, 6500, 1200, 0.5, 1); ton('square', 180, 80, 0.04, 0.22); },
    odraz() { ton('square', 210, 140, 0.05, 0.16); },
    skok() { ton('square', 150, 230, 0.08, 0.12); },
    dopad() { hluk(0.14, 500, 80, 0.35); },
    splouchnuti() { hluk(0.7, 1500, 120, 0.5, 3); },
    au() { hluk(0.14, 700, 160, 0.3, 2); ton('sawtooth', 130, 85, 0.16, 0.13); },
    bedna() { ton('square', 260, 0, 0.05, 0.22); ton('triangle', 1700, 1150, 0.1, 0.12, 0.04); },
    past() { ton('square', 1400, 1100, 0.04, 0.22); ton('square', 1400, 1100, 0.04, 0.22, 0.3); ton('square', 1400, 1100, 0.04, 0.22, 0.6); },
    uder() { ton('triangle', 180, 60, 0.3, 0.5); hluk(0.12, 3000, 400, 0.4); },
    tah() { ton('square', 196, 0, 0.12, 0.16); ton('square', 147, 0, 0.2, 0.16, 0.13); },
    tik() { ton('square', 900, 0, 0.025, 0.08); },
    nelze() { ton('square', 110, 100, 0.18, 0.18); },
    teleport() { ton('sawtooth', 200, 1600, 0.3, 0.14); },
    cap() { ton('sawtooth', 700, 380, 0.14, 0.12); ton('sawtooth', 650, 360, 0.14, 0.12, 0.18); },
    vrtak() { hluk(0.18, 1400, 900, 0.25, 4); ton('square', 55, 50, 0.18, 0.12); },
    prkno() { ton('square', 120, 90, 0.08, 0.3); ton('triangle', 2200, 1500, 0.25, 0.08, 0.02); },
    konec() {
      for (let i = 0; i < 10; i++) hluk(0.08, 2200, 1500, 0.25, 1, i * 0.07, 'bandpass');
      [45, 52, 57].forEach(m => ton('sawtooth', 440 * Math.pow(2, (m - 69) / 12), 0, 1.4, 0.12, 0.75));
    },
    smrt() { ton('sawtooth', 180, 45, 0.8, 0.18); hluk(0.5, 400, 80, 0.2); },
    nabijeni(sila) { ton('square', 90 + sila * 260, 0, 0.04, 0.05); },
    lano() { hluk(0.16, 4000, 1200, 0.25, 4); ton('square', 900, 1200, 0.05, 0.12, 0.14); },
    lahev() { hluk(0.9, 3000, 60, 0.9); ton('sine', 60, 25, 0.9, 0.6); },
    hlaska() { /* bez pípání – drsná verze mluví jen textem */ },
    hudba: {
      zapnuto: () => hudbaZap,
      prepni() { hudbaZap = !hudbaZap; try { localStorage.setItem('webapp_hra_krecci_hudba', hudbaZap ? '1' : '0'); } catch (e) { /* nevadí */ } if (hudbaZap) spustHudbu(); else zastavHudbu(); return hudbaZap; },
      nalada(i) { hudbaNalada = i; },
      spust: spustHudbu, zastav: zastavHudbu,
    },
    prepni() { zapnuto = !zapnuto; try { localStorage.setItem('webapp_hra_krecci_zvuk', zapnuto ? '1' : '0'); } catch (e) { /* nevadí */ } if (zapnuto) kontext(); return zapnuto; },
    zapnuto() { return zapnuto; },
    odemkni() { if (zapnuto || hudbaZap) kontext(); if (hudbaZap) spustHudbu(); },
  };
  global.KRECCI_ZVUK = Z;
})(typeof window !== 'undefined' ? window : globalThis);
