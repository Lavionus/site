/* ============================================================
   Vrána v pasti – zvukové efekty syntetizované přes WebAudio (žádné soubory).
   VRANA.zvuk.udalost(u) přehraje zvuk k události z jádra (st.udalosti).
   Zapnutí/vypnutí se pamatuje (webapp_hra_vrana_zvuk).
   ============================================================ */
(function (V) {
  'use strict';
  const KLIC = 'webapp_hra_vrana_zvuk';
  let ctx = null, hlavni = null, zapnuto = true, sumBuf = null;
  try { zapnuto = localStorage.getItem(KLIC) !== '0'; } catch (e) { /* bez úložiště */ }

  function priprav() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    hlavni = ctx.createGain(); hlavni.gain.value = 0.32; hlavni.connect(ctx.destination);
    // jeden buffer bílého šumu pro všechny šumové zvuky
    const n = ctx.sampleRate;
    sumBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = sumBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  function ton(typ, f0, f1, delka, hlasitost, zpozdeni) {
    if (!ctx || !zapnuto) return;
    const t = ctx.currentTime + (zpozdeni || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = typ; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + delka);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(hlasitost, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + delka);
    o.connect(g); g.connect(hlavni); o.start(t); o.stop(t + delka + 0.03);
  }
  // šum přes filtr: typ 'lowpass' | 'bandpass' | 'highpass'
  function sum(delka, hlasitost, filtr, typ, zpozdeni, f1) {
    if (!ctx || !zapnuto) return;
    const t = ctx.currentTime + (zpozdeni || 0);
    const s = ctx.createBufferSource(); s.buffer = sumBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = typ || 'lowpass'; f.frequency.setValueAtTime(filtr || 1800, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + delka);
    const g = ctx.createGain();
    g.gain.setValueAtTime(hlasitost, t); g.gain.exponentialRampToValueAtTime(0.0001, t + delka);
    s.connect(f); f.connect(g); g.connect(hlavni);
    s.start(t, Math.random() * 0.5); s.stop(t + delka + 0.03);
  }

  const Z = {
    skok: () => ton('square', 220, 330, 0.09, 0.05),
    dopad: () => sum(0.06, 0.12, 400),
    vystrel: () => { sum(0.18, 0.5, 2600, 'lowpass', 0, 300); ton('square', 140, 60, 0.12, 0.12); },
    naprazdno: () => { ton('square', 1800, 1700, 0.02, 0.06); ton('square', 1200, 1100, 0.02, 0.05, 0.05); },
    zapal: () => sum(0.5, 0.08, 5000, 'highpass'),
    vybuch: () => { sum(1.1, 0.9, 900, 'lowpass', 0, 80); ton('sine', 90, 30, 0.8, 0.5); },
    sut: () => { for (let i = 0; i < 4; i++) sum(0.07, 0.12, 700 + i * 200, 'bandpass', i * 0.06); },
    zasah: () => ton('triangle', 1600, 900, 0.05, 0.06),
    sebrano: u => u.druh === 'artefakt'
      ? [0, 0.08, 0.16, 0.26].forEach((z, i) => ton('triangle', [784, 988, 1175, 1568][i], 0, 0.4, 0.12, z))
      : u.druh === 'mince' ? (ton('square', 988, 0, 0.06, 0.07), ton('square', 1319, 0, 0.18, 0.07, 0.06))
      : (ton('triangle', 523, 0, 0.08, 0.1), ton('triangle', 784, 0, 0.12, 0.1, 0.07)),
    hul: () => sum(0.12, 0.08, 1400, 'bandpass', 0, 700),
    stouch: () => sum(0.05, 0.12, 500),
    paka: () => { ton('square', 180, 120, 0.08, 0.08); sum(0.5, 0.12, 900, 'bandpass', 0.1); },
    deska: () => ton('square', 300, 200, 0.05, 0.08),
    mistnost: () => {},
    smrt: () => { [0, 0.12, 0.24].forEach((z, i) => ton('triangle', [392, 330, 262][i], 0, 0.22, 0.12, z)); sum(0.25, 0.15, 600); },
    cil: () => [0, 0.14, 0.28, 0.42, 0.62].forEach((z, i) => ton('square', [392, 523, 659, 784, 1047][i], 0, i === 4 ? 0.6 : 0.15, 0.08, z)),
    prohra: () => [0, 0.3, 0.6].forEach((z, i) => ton('triangle', [294, 262, 196][i], 0, 0.45, 0.13, z)),
    // pasti
    past: u => (PASTI_ZV[u.druh] || (() => {}))(),
    prach: () => sum(0.6, 0.05, 3000, 'highpass'),
    buch: () => { sum(0.25, 0.5, 300); ton('sine', 70, 40, 0.25, 0.35); },
    naraz: () => { sum(0.35, 0.6, 400); ton('sine', 80, 35, 0.3, 0.3); },
    // nepřátelé
    zabit: u => u.druh === 'netopyr' ? ton('square', 1400, 600, 0.12, 0.06) : (sum(0.12, 0.25, 500), ton('sine', 160, 70, 0.18, 0.2)),
    vystrelNepritele: () => { sum(0.22, 0.4, 1800, 'lowpass', 0, 200); ton('square', 110, 50, 0.15, 0.1); },
    miri: () => ton('square', 700, 0, 0.04, 0.04),
    vrceni: () => { const o = 0; ton('sawtooth', 85, 70, 0.45, 0.08, o); sum(0.45, 0.06, 300, 'bandpass'); },
    probuzeni: () => { ton('square', 2400, 3000, 0.05, 0.04); ton('square', 2600, 3200, 0.05, 0.04, 0.08); },
    // boss a mnich
    sviti: () => ton('sine', 880, 1320, 0.5, 0.03),
    vlna: u => { const f = [196, 262, 330, 392][u.ton % 4 || 0]; ton('sawtooth', f, 0, 0.6, 0.06); ton('square', f * 1.5, 0, 0.6, 0.03); },
    mech: () => { sum(0.6, 0.5, 700, 'lowpass', 0, 120); ton('sawtooth', 120, 40, 0.7, 0.12); },
    odraz: () => ton('triangle', 2400, 1600, 0.06, 0.06),
    boss_porazen: () => { [0, 0.2, 0.4, 0.7].forEach((z, i) => ton('sawtooth', [220, 208, 196, 147][i], 0, 0.9, 0.08, z)); sum(1.2, 0.3, 500, 'lowpass', 0.6, 100); },
    varovani_vitr: () => sum(0.9, 0.08, 1200, 'bandpass', 0, 2400),
    rozbeh: () => ton('sawtooth', 60, 180, 0.5, 0.05),
    dopad_bomby: () => ton('square', 180, 120, 0.08, 0.08),
    hod: () => sum(0.15, 0.1, 1600, 'bandpass'),
    zasah_bosse: () => { ton('square', 600, 200, 0.25, 0.1); sum(0.2, 0.25, 2000, 'bandpass'); },
    para: () => sum(0.6, 0.2, 5000, 'highpass'),
    uder_obra: () => { sum(0.4, 0.6, 250); ton('sine', 55, 30, 0.4, 0.4); },
    natah: () => ton('sawtooth', 200, 800, 0.5, 0.05),
    napriah: () => ton('square', 400, 600, 0.08, 0.04),
    uder: () => { sum(0.12, 0.25, 1200, 'bandpass'); ton('triangle', 700, 300, 0.1, 0.08); },
    omraceni: () => [0, 0.06, 0.12].forEach((z, i) => ton('triangle', [1200, 1500, 1800][i], 0, 0.07, 0.05, z)),
  };
  const PASTI_ZV = {
    sipy: () => { ton('triangle', 900, 300, 0.12, 0.1); sum(0.15, 0.08, 3000, 'highpass'); },
    hroty: () => { sum(0.08, 0.2, 4000, 'highpass'); ton('square', 1500, 2200, 0.06, 0.05); },
    propadlo: () => { ton('sawtooth', 120, 60, 0.35, 0.08); sum(0.3, 0.15, 500); },
    kamen: () => sum(0.4, 0.1, 2000, 'bandpass', 0, 400),
    balvan: () => { sum(1.2, 0.3, 200, 'lowpass'); ton('sine', 55, 45, 1.2, 0.25); },
    vozik: () => { for (let i = 0; i < 8; i++) sum(0.05, 0.12, 2200, 'bandpass', i * 0.1); },
    drtic: () => {},
    kyvadlo: () => sum(0.4, 0.06, 1500, 'bandpass', 0, 600),
    mriz: () => { sum(0.4, 0.2, 1800, 'bandpass'); ton('square', 220, 110, 0.3, 0.06); },
    voda: () => { sum(1.5, 0.18, 600, 'lowpass', 0, 1200); },
    plyn: () => sum(1.2, 0.12, 6000, 'highpass'),
    most: () => ton('sawtooth', 160, 110, 0.3, 0.06),
    vitr: () => sum(1.6, 0.2, 900, 'bandpass', 0, 400),
    vrtule: () => ton('sawtooth', 90, 90, 0.4, 0.03),
    kolo: () => ton('square', 140, 140, 0.25, 0.03),
    zaval: () => { sum(2.5, 0.5, 300, 'lowpass', 0, 120); ton('sine', 45, 30, 2.5, 0.3); },
  };

  V.zvuk = {
    priprav,
    get zapnuto() { return zapnuto; },
    prepni() {
      zapnuto = !zapnuto;
      try { localStorage.setItem(KLIC, zapnuto ? '1' : '0'); } catch (e) { /* bez úložiště */ }
      if (zapnuto) priprav();
      return zapnuto;
    },
    udalost(u) { if (ctx && zapnuto && Z[u.typ]) Z[u.typ](u); },
    hraj(typ) { if (ctx && zapnuto && Z[typ]) Z[typ]({}); },
  };
})(VRANA);
