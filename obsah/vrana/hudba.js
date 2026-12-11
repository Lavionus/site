/* ============================================================
   Vrána v pasti – hudba (WebAudio, vlastní skladba, žádné soubory).
   Svět 1 „Sluj pašeráků“: tlumená jeskynní hudba v d moll – basová
   prodleva, kapky, tichý puls a krátký vlastní motiv, který se obměňuje.
   Plánovač dopředu (setInterval + currentTime), rozjede se až po gestu.
   Zapnutí se pamatuje (webapp_hra_vrana_hudba).
   ============================================================ */
(function (V) {
  'use strict';
  const KLIC = 'webapp_hra_vrana_hudba';
  let zapnuto = true;
  try { zapnuto = localStorage.getItem(KLIC) !== '0'; } catch (e) { /* bez úložiště */ }
  let ctx = null, sbernice = null, casovac = null, dalsi = 0, krok = 0, skladba = null;

  const f = n => 440 * Math.pow(2, (n - 69) / 12);   // MIDI → Hz
  // vlastní motiv (stupně d moll od D4 = 62): 8 taktů po 8 osminách, -1 = pauza
  const D = 62;
  const STUPNE = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15];   // d moll přirozená
  const MOTIV = [
    [0, -1, 2, -1, 3, -1, -1, -1], [4, -1, 3, 2, -1, -1, 0, -1],
    [-1, -1, 2, -1, 4, -1, 5, 4], [3, -1, -1, -1, -1, -1, -1, -1],
    [0, -1, 2, -1, 3, -1, 5, -1], [6, -1, 5, 4, -1, 3, -1, -1],
    [2, -1, 3, 2, 0, -1, -1, -1], [-1, -1, -1, -1, -1, -1, -1, -1],
  ];
  const BASY = [D - 24, D - 24, D - 24 + 3, D - 24 + 3, D - 24 + 5, D - 24 + 5, D - 24 - 2, D - 24];   // d d f f g g c d

  // klášter: pomalé varhanní akordy (a moll) a vlastní melodie, bez kapek
  const A = 57;
  const MOTIV_K = [
    [7, -1, -1, 5, 4, -1, 3, -1], [4, -1, -1, -1, 2, -1, -1, -1],
    [0, -1, 2, -1, 3, -1, 4, -1], [3, -1, -1, -1, -1, -1, -1, -1],
    [7, -1, 8, 7, 5, -1, 4, -1], [5, -1, 4, 3, 2, -1, -1, -1],
    [3, -1, 2, -1, 1, -1, 2, 0], [-1, -1, -1, -1, -1, -1, -1, -1],
  ];
  const BASY_K = [A - 12, A - 12 - 4, A - 12 - 7, A - 12 - 5, A - 12, A - 12 - 4, A - 12 + 2, A - 12 - 5];
  const AKORDY_K = [[0, 3, 7], [-4, 0, 3], [-7, -4, 0], [-5, -1, 2], [0, 3, 7], [-4, 0, 3], [2, 5, 9], [-5, -1, 2]];
  // důl: e moll, pomalé, kapky a údery krumpáče v dálce
  const E = 52;
  const MOTIV_D = [
    [0, -1, -1, 1, 2, -1, -1, -1], [4, -1, 2, -1, 1, -1, 0, -1], [-1, -1, 0, -1, 1, 2, -1, -1], [3, -1, -1, -1, 2, -1, -1, -1],
    [0, -1, 2, -1, 4, -1, -1, 5], [4, -1, 2, -1, -1, -1, 1, -1], [0, -1, -1, -1, -1, -1, -1, -1], [-1, -1, -1, -1, -1, -1, -1, -1],
  ];
  const BASY_D = [E - 12, E - 12, E - 12 + 3, E - 12 - 2, E - 12, E - 12 + 5, E - 12, E - 12];
  // vzducholoď: F dur, svižně, vzdušný motiv ve vyšší poloze
  const F0 = 65;
  const MOTIV_V = [
    [0, -1, 2, 4, 5, -1, 4, -1], [2, -1, -1, 0, -1, -1, -1, -1], [3, -1, 4, 5, 7, -1, 5, -1], [4, -1, -1, -1, -1, -1, 2, -1],
    [0, -1, 2, 4, 5, -1, 7, -1], [8, -1, 7, -1, 5, -1, 4, -1], [2, -1, 4, -1, 1, -1, 2, -1], [0, -1, -1, -1, -1, -1, -1, -1],
  ];
  const BASY_V = [F0 - 24, F0 - 24 + 5, F0 - 24 - 3, F0 - 24 + 7, F0 - 24, F0 - 24 + 5, F0 - 24 + 7, F0 - 24];
  // továrna: a moll, strojové tikání na každou osminu a ostinato
  const A2 = 57;
  const MOTIV_T = [
    [0, 0, 4, -1, 3, -1, 2, -1], [0, 0, 4, -1, 5, -1, 4, -1], [0, 0, 4, -1, 3, -1, 2, 1], [0, -1, -1, -1, 7, -1, -1, -1],
    [5, 5, 4, -1, 3, -1, 2, -1], [5, 5, 7, -1, 8, -1, 7, -1], [4, -1, 3, -1, 2, -1, 1, -1], [0, -1, -1, -1, -1, -1, -1, -1],
  ];
  const BASY_T = [A2 - 24, A2 - 24, A2 - 24 - 4, A2 - 24 - 4, A2 - 24 + 3, A2 - 24 + 3, A2 - 24 + 7, A2 - 24];
  const SKLADBY = {
    sluj: { tempo: 84, motiv: MOTIV, basy: BASY, koren: D, kapky: true },
    dul: { tempo: 72, motiv: MOTIV_D, basy: BASY_D, koren: E, kapky: true, krumpac: true },
    vzducholod: { tempo: 112, motiv: MOTIV_V, basy: BASY_V, koren: F0, dur: true },
    tovarna: { tempo: 104, motiv: MOTIV_T, basy: BASY_T, koren: A2, tikani: true },
    klaster: { tempo: 66, motiv: MOTIV_K, basy: BASY_K, koren: A, akordy: AKORDY_K, varhany: true },
  };

  function ton(typ, freq, t, delka, hl, utlum) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = typ; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(hl, t + (utlum ? 0.02 : 0.08));
    g.gain.exponentialRampToValueAtTime(0.0001, t + delka);
    o.connect(g); g.connect(sbernice); o.start(t); o.stop(t + delka + 0.05);
  }
  function kapka(t) {   // kapka vody: krátký sinus s klesající výškou
    const o = ctx.createOscillator(), g = ctx.createGain(), v = 1400 + Math.random() * 900;
    o.type = 'sine'; o.frequency.setValueAtTime(v, t); o.frequency.exponentialRampToValueAtTime(v * 0.55, t + 0.09);
    g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(sbernice); o.start(t); o.stop(t + 0.15);
  }

  function naplanuj() {
    const s = SKLADBY[skladba]; if (!s) return;
    const osmina = 60 / s.tempo / 2;
    while (dalsi < ctx.currentTime + 0.3) {
      const takt = Math.floor(krok / 8) % s.motiv.length, i = krok % 8;
      const kolo = Math.floor(krok / (8 * s.motiv.length));
      // basa: celý takt, měkký trojúhelník (varhany: pedál)
      if (i === 0) ton('triangle', f(s.basy[takt]), dalsi, osmina * 8.5, 0.16);
      // varhanní akord přes celý takt
      if (i === 0 && s.akordy) for (const a of s.akordy[takt]) ton('square', f(s.koren + a), dalsi, osmina * 8.2, 0.018);
      // puls: tlumený úder na 1 a 5 (v klášteře jen na 1)
      if (i === 0 || (i === 4 && !s.varhany)) ton('sine', 70, dalsi, 0.18, i === 0 ? 0.12 : 0.07, true);
      // motiv: v lichém kole o oktávu výš a jemněji, ve třetím jen ozvěna
      const st = s.motiv[takt][i];
      if (st >= 0 && kolo % 3 !== 2) {
        const n = s.koren + (s.dur ? [0, 2, 4, 5, 7, 9, 11, 12, 14, 16] : STUPNE)[st] + (kolo % 2 ? 12 : 0);
        ton(s.varhany ? 'sawtooth' : 'triangle', f(n), dalsi, osmina * 2.6, s.varhany ? 0.025 : kolo % 2 ? 0.05 : 0.07);
        ton('sine', f(n + 12), dalsi + osmina * 1.5, osmina * 2, 0.015);   // ozvěna v jeskyni
      }
      if (s.kapky && Math.random() < 0.12) kapka(dalsi + Math.random() * osmina);
      if (s.krumpac && i === 6 && takt % 2 === 1) ton('square', 1800, dalsi, 0.03, 0.02, true);
      if (s.tikani) ton('square', i % 2 ? 2400 : 1800, dalsi, 0.02, 0.012, true);
      dalsi += osmina; krok++;
    }
  }

  function start() {
    if (!zapnuto || !skladba) return;
    if (!V.zvuk || !V.zvuk.priprav) return;
    ctx = V.zvuk.priprav();
    if (!ctx) return;
    if (!sbernice) { sbernice = ctx.createGain(); sbernice.gain.value = 0.5; sbernice.connect(ctx.destination); }
    if (casovac) return;
    dalsi = ctx.currentTime + 0.1;
    casovac = setInterval(naplanuj, 100);
  }
  function stop() { if (casovac) { clearInterval(casovac); casovac = null; } }

  V.hudba = {
    get zapnuto() { return zapnuto; },
    // hraj('sluj') – hudba světa; null = ticho
    hraj(id) {
      if (id === skladba && casovac) return;
      stop(); skladba = SKLADBY[id] ? id : null; krok = 0;
      if (skladba) start();
    },
    prepni() {
      zapnuto = !zapnuto;
      try { localStorage.setItem(KLIC, zapnuto ? '1' : '0'); } catch (e) { /* bez úložiště */ }
      if (zapnuto) start(); else stop();
      return zapnuto;
    },
    obnov() { if (zapnuto && skladba && !casovac) start(); },   // po gestu uživatele
    zastav: stop,
    get hraje() { return !!casovac; },
  };
})(VRANA);
