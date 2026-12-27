/* Kamenný pán – zvuky a loutnová hudba (Web Audio). Všechno se počítá, žádné nahrávky.
   Kontext vzniká až po prvním doteku nebo klávese (pravidla prohlížečů). */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  let ctx = null, mZ = null, mH = null, mP = null, sumB = null, struny = {};
  const nast = { zvuk: true, hudba: true, hlas: 0.7 }, kdy = {};

  function start() {
    if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume(); return ctx; }
    const AC = G.AudioContext || G.webkitAudioContext; if (!AC) return null;
    try { ctx = new AC(); } catch (e) { return null; }
    const k = ctx.createDynamicsCompressor(); k.threshold.value = -16; k.ratio.value = 5; k.connect(ctx.destination);
    mZ = ctx.createGain(); mH = ctx.createGain(); mP = ctx.createGain(); for (const m of [mZ, mH, mP]) m.connect(k);
    const n = ctx.sampleRate * 2; sumB = ctx.createBuffer(1, n, ctx.sampleRate); const d = sumB.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); });
    hlasitost(); prostredi(); return ctx;
  }
  function hlasitost() { if (!ctx) return; const t = ctx.currentTime; mZ.gain.setTargetAtTime(nast.zvuk ? nast.hlas * 0.8 : 0, t, 0.05); mP.gain.setTargetAtTime(nast.zvuk ? nast.hlas * 0.5 : 0, t, 0.2); mH.gain.setTargetAtTime(nast.hudba ? nast.hlas * 0.42 : 0, t, 0.3); }

  /* ---------- stavební kameny ---------- */
  function vystup(x, vol) { const g = ctx.createGain(); g.gain.value = vol; if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, x || 0)); g.connect(p); p.connect(mZ); } else g.connect(mZ); return g; }
  function ton(f, od, d, typ, v, kam, f2, filtr) {
    const t = ctx.currentTime + od, o = ctx.createOscillator(), g = ctx.createGain(); o.type = typ; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.015, d / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    if (filtr) { const q = ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = filtr; o.connect(q); q.connect(g); } else o.connect(g); g.connect(kam); o.start(t); o.stop(t + d + 0.03);
  }
  function sum(od, d, v, kam, f, f2, typ, q) {
    const t = ctx.currentTime + od, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = sumB; b.type = typ || 'lowpass'; b.Q.value = q || 0.8; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b); b.connect(g); g.connect(kam); s.start(t, Math.random() * 1.2, d + 0.05);
  }
  function zvon(f, od, d, v, kam) { for (const [m, k, t] of [[1, 1, 1], [2.02, 0.6, 0.7], [2.76, 0.42, 0.5], [5.4, 0.25, 0.22], [0.5, 0.5, 1.2]]) ton(f * m, od, d * t, 'sine', v * k, kam); }

  const Z = {
    klik: k => ton(620, 0, 0.05, 'triangle', 0.12, k),
    polozit: k => { sum(0, 0.12, 0.5, k, 700, 160); ton(150, 0, 0.12, 'triangle', 0.4, k, 90); },
    chyba: k => { ton(190, 0, 0.13, 'triangle', 0.3, k); ton(142, 0.1, 0.18, 'triangle', 0.3, k); },
    penize: k => { for (let i = 0; i < 3; i++) { ton(2300 + i * 310, i * 0.05, 0.16, 'sine', 0.09, k); ton(3650 + i * 200, i * 0.05, 0.1, 'sine', 0.05, k); } },
    hotovo: k => { ton(392, 0, 0.35, 'triangle', 0.18, k); ton(587, 0.09, 0.45, 'triangle', 0.16, k); },
    kladivo: k => { sum(0, 0.05, 0.5, k, 2600, 900, 'bandpass', 1.5); ton(210 + Math.random() * 60, 0, 0.07, 'triangle', 0.35, k, 120); },
    dlato: k => { ton(2600 + Math.random() * 500, 0, 0.07, 'square', 0.05, k, null, 5200); sum(0, 0.05, 0.25, k, 4200, 2400, 'bandpass', 2); },
    sekera: k => { sum(0, 0.08, 0.6, k, 1300, 300); ton(120, 0, 0.09, 'triangle', 0.4, k, 80); },
    strom: k => { sum(0, 0.35, 0.18, k, 2500, 700, 'bandpass', 3); sum(0.45, 0.5, 0.55, k, 900, 120); },
    zboreni: k => { sum(0, 1.5, 0.9, k, 900, 70); ton(62, 0, 0.9, 'sine', 0.7, k, 34); for (let i = 0; i < 7; i++) sum(0.15 + Math.random() * 0.9, 0.09, 0.35, k, 1800, 400); },
    naraz: k => { ton(84, 0, 0.35, 'sine', 0.8, k, 46); sum(0, 0.18, 0.55, k, 650, 130); },
    dopad: k => { sum(0, 0.5, 0.8, k, 1500, 110); ton(70, 0, 0.4, 'sine', 0.6, k, 38); },
    katapult: k => { sum(0, 0.16, 0.3, k, 600, 200, 'bandpass', 2); ton(130, 0.1, 0.16, 'triangle', 0.5, k, 70); },
    tetiva: k => { ton(330 + Math.random() * 90, 0, 0.09, 'triangle', 0.14, k, 170); sum(0.03, 0.14, 0.1, k, 3800, 1500, 'bandpass', 1.4); },
    mec: k => { const f = 1900 + Math.random() * 900; for (const m of [1, 1.51, 2.3]) ton(f * m, 0, 0.16, 'sine', 0.06, k); sum(0, 0.05, 0.22, k, 5200, 3000, 'highpass'); },
    seka: k => { sum(0, 0.07, 0.4, k, 1500, 350); ton(140, 0, 0.07, 'triangle', 0.25, k, 90); },
    smrt: k => sum(0, 0.28, 0.16, k, 520, 230, 'bandpass', 4),
    zvon: k => { for (let i = 0; i < 6; i++) zvon(i % 2 ? 392 : 440, i * 0.42, 1.3, 0.26, k); },
    zvonek: k => zvon(784, 0, 1.4, 0.12, k),
    roh: k => { for (const [f, o, d] of [[147, 0, 0.7], [196, 0.75, 1.3]]) { ton(f, o, d, 'sawtooth', 0.3, k, null, 620); ton(f * 1.004, o, d, 'sawtooth', 0.22, k, null, 520); } },
    vyhra: k => { [294, 370, 440, 587].forEach((f, i) => { ton(f, i * 0.17, 0.5, 'sawtooth', 0.14, k, null, 1300); ton(f * 2, i * 0.17, 0.5, 'triangle', 0.08, k); }); },
    prohra: k => [294, 262, 233, 147].forEach((f, i) => ton(f, i * 0.34, 0.8, 'triangle', 0.26, k)),
    brana: k => { for (let i = 0; i < 6; i++) sum(i * 0.09, 0.07, 0.24, k, 900, 380, 'bandpass', 3); ton(95, 0.55, 0.22, 'triangle', 0.5, k, 60); },
    ohen: k => { for (let i = 0; i < 9; i++) sum(Math.random() * 0.8, 0.04, 0.3 * Math.random() + 0.08, k, 2600, 900, 'bandpass', 1.4); },
    hrom: k => { sum(0, 2.6, 0.8, k, 420, 45); sum(0.25, 1.8, 0.5, k, 240, 40); }
  };
  const ODSTUP = { mec: 0.09, seka: 0.11, tetiva: 0.05, kladivo: 0.16, dlato: 0.14, sekera: 0.25, smrt: 0.12, strom: 0.5, naraz: 0.2, penize: 0.25, ohen: 0.6, zvon: 6, roh: 4, brana: 1 };
  // x = −1…1 (vlevo/vpravo), sila 0–1 podle vzdálenosti od kamery
  function hraj(jm, x, sila) { if (!nast.zvuk || !ctx || ctx.state !== 'running' || !Z[jm]) return; const s = sila === undefined ? 1 : sila; if (s < 0.04) return; const t = ctx.currentTime; if (kdy[jm] !== undefined && t - kdy[jm] < (ODSTUP[jm] || 0.05)) return; kdy[jm] = t; Z[jm](vystup(x, s)); }

  /* ---------- prostředí: vítr, déšť, oheň, ptáci, cvrčci ---------- */
  const P = {}; let ptak = 0;
  function smycka(typ, f, q) { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = sumB; s.loop = true; b.type = typ; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(mP); s.start(0, Math.random()); return { b, g }; }
  function prostredi() { P.vitr = smycka('bandpass', 320, 0.7); P.dest = smycka('highpass', 1900, 0.4); P.reka = smycka('bandpass', 760, 0.5); P.ohen = smycka('bandpass', 420, 0.6); }
  // o = {obdobi, noc 0–1, pocasi, reka 0–1, ohen 0–1, vys 0–1 (oddálení), boj}
  function okoli(o) {
    if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime, na = (g, v) => g.gain.setTargetAtTime(v, t, 0.6), d = o.pocasi === 'dest' ? 0.16 : o.pocasi === 'bourka' ? 0.26 : 0;
    na(P.vitr.g, 0.05 + 0.1 * o.vys + (o.obdobi === 3 ? 0.06 : 0) + (o.pocasi === 'bourka' ? 0.12 : 0)); P.vitr.b.frequency.setTargetAtTime(260 + 130 * Math.sin(t * 0.37) + 60 * Math.sin(t * 0.11), t, 1); na(P.dest.g, d * (1 - o.vys * 0.4)); na(P.reka.g, 0.11 * o.reka * (1 - o.vys * 0.7)); na(P.ohen.g, 0.3 * o.ohen);
    if (o.pocasi === 'bourka' && Math.random() < 0.012) hraj('hrom', Math.random() - 0.5, 0.4 + Math.random() * 0.5);
    if (!nast.zvuk || o.boj || t < ptak) return;
    if (o.noc > 0.6) { if (o.obdobi === 1 || (o.obdobi === 2 && Math.random() < 0.4)) { const k = vystup(Math.random() * 1.4 - 0.7, 0.05), f = 3900 + Math.random() * 500; for (let i = 0; i < 4; i++) ton(f, i * 0.07, 0.045, 'sine', 0.4, k); } else if (Math.random() < 0.12) { const k = vystup(Math.random() * 1.6 - 0.8, 0.12); ton(420, 0, 0.35, 'sine', 0.4, k, 380); ton(400, 0.6, 0.8, 'sine', 0.4, k, 330); } ptak = t + 0.7 + Math.random() * 1.6; }
    else if (d === 0) {
      const k = vystup(Math.random() * 1.6 - 0.8, (o.obdobi === 3 ? 0.05 : 0.09) * (1 - o.vys * 0.6));
      if (o.obdobi === 3 || Math.random() < 0.12) { for (let i = 0; i < 2 + Math.random() * 2; i++) ton(620, i * 0.32, 0.2, 'sawtooth', 0.35, k, 480, 1500); } else { const f = 2300 + Math.random() * 1700, n = 2 + (Math.random() * 5 | 0); for (let i = 0; i < n; i++) ton(f * (1 + 0.16 * Math.sin(i * 2.1 + f)), i * (0.09 + Math.random() * 0.05), 0.08, 'sine', 0.4, k, f * (0.8 + Math.random() * 0.5)); }
      ptak = t + (o.obdobi === 0 ? 1.4 : o.obdobi === 1 ? 2.4 : 5) * (0.5 + Math.random() * 1.6);
    }
  }

  /* ---------- hudba: loutna (Karplus–Strong), v boji bubny a nízký dron ---------- */
  function struna(f) {                                      // předpočítaný zvuk struny
    const k = Math.round(f * 4); if (struny[k]) return struny[k]; const sr = ctx.sampleRate, n = Math.floor(sr * 2.6), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), N = Math.max(2, Math.round(sr / f)); let p = 0;
    for (let i = 0; i < N; i++) { const s = Math.random() * 2 - 1; p += (s - p) * 0.45; d[i] = p; } for (let i = N; i < n; i++) d[i] = (d[i - N] * 0.5 + d[i - N + (i > N ? -1 : 0)] * 0.5) * 0.9965; let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] = d[i] / m * Math.min(1, (n - i) / (sr * 0.3)); return struny[k] = b;
  }
  function brnk(f, t, v, pan) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = struna(f); g.gain.value = v; s.connect(g); if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(mH); } else g.connect(mH); s.start(t); }
  function buben(t, v, f) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.25); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42); o.connect(g); g.connect(mH); o.start(t); o.stop(t + 0.45); }
  const DOR = [0, 2, 3, 5, 7, 9, 10], stupen = (s, zakl) => zakl * Math.pow(2, (DOR[((s % 7) + 7) % 7] + 12 * Math.floor(s / 7)) / 12);
  // čtyři osmitaktové nápady v dórské stupnici; skladba je skládá podle období a občas mlčí
  const AKORDY = [[0, 0, 6, 0, 3, 6, 4, 0], [0, 2, 6, 3, 0, 6, 4, 0], [3, 0, 6, 0, 2, 6, 4, 0], [0, 6, 5, 4, 0, 6, 4, 0]];
  const MOTIVY = [[4, null, 5, 4, 3, 2], [0, 2, 4, null, 3, null], [7, 6, 4, 5, 4, 2], [2, 3, 4, 2, 0, null], [4, 4, 5, 6, 7, null], [2, null, 1, 0, 1, 2]];
  let takt = 0, dalsi = 0, veta = 0, tichoDo = 0, boj = false, plan = null;
  function hudba(vBoji, obdobi) {
    if (!ctx || ctx.state !== 'running' || !nast.hudba) return; const t = ctx.currentTime; if (vBoji !== boj) { boj = vBoji; dalsi = Math.max(dalsi, t + 0.2); takt = 0; tichoDo = 0; plan = null; } if (dalsi < t) dalsi = t + 0.1; if (t < tichoDo || dalsi > t + 0.5) return;
    if (boj) { const b = 0.26; for (let i = 0; i < 12; i++) { const s = dalsi + i * b; if ([0, 3, 6, 8, 10].includes(i)) buben(s, i === 0 ? 0.9 : 0.5, i % 6 === 0 ? 92 : 124); if (i % 6 === 0 && takt % 2 === 0) brnk(stupen(i ? 4 : 0, 73.4), s, 0.5, -0.1); if (takt % 4 >= 2 && i % 2 === 0) { const m = [0, 2, 3, 2, 4, 3][i / 2]; brnk(stupen(m + (takt % 8 > 5 ? 2 : 0), 146.8), s, 0.34, 0.2); } } dalsi += 12 * b; takt++; return; }
    if (!plan || takt % 8 === 0) { if (takt >= 24) { takt = 0; plan = null; tichoDo = t + 26 + Math.random() * 40; dalsi = tichoDo; return; } plan = { a: AKORDY[(veta + obdobi) % 4], m: [0, 1, 2, 3].map(() => Math.random() * MOTIVY.length | 0) }; veta++; }
    const b = [0.27, 0.25, 0.29, 0.34][obdobi], z = [146.8, 164.8, 146.8, 130.8][obdobi], a = plan.a[takt % 8], m = MOTIVY[plan.m[(takt % 8 / 2 | 0) % 4 === 3 ? 0 : takt % 4]];
    brnk(stupen(a, z / 2), dalsi, 0.5, -0.25); brnk(stupen(a + 4, z / 2), dalsi + b * 3, 0.32, -0.25); for (const [i, k] of [[1, 2], [2, 4], [4, 7], [5, 4]]) brnk(stupen(a + k, z), dalsi + b * i + Math.random() * 0.012, 0.17, 0.1);
    if (takt % 8 === 7) brnk(stupen(7, z), dalsi, 0.4, 0.25); else for (let i = 0; i < 6; i++) if (m[i] !== null) brnk(stupen(a % 7 > 3 ? m[i] + a - 7 + 7 : m[i] + a, z * (takt >= 16 ? 2 : 2)), dalsi + b * i + Math.random() * 0.015, 0.3, 0.25);
    dalsi += b * 6; takt++;
  }
  function nastav(o) { Object.assign(nast, o); hlasitost(); }
  H.Zvuk = { start, hraj, okoli, hudba, nastav, nast, jmena: () => Object.keys(Z), bezi: () => !!ctx && ctx.state === 'running' };
})(typeof window !== 'undefined' ? window : globalThis);
