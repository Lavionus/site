/* ============================================================
   stopy_zvirat/chuze.js – pohyb nohou podle stopní dráhy (bez DOM)

   Dráha z jadro.js říká, KDE stopy leží. Tady se k ní přidá, KDY na ně která noha došlápne:
   trup jede rovnoměrně, délka cyklu v čase = 1, došlap k-té stopy končetiny nastane v čase k + fáze.
   Noha, která stojí, leží přesně na svém otisku; mezi otisky se přenáší vzduchem.

   plan(druh, typ, o) → { draha, dopady: [{i (index stopy v draha.stopy), konc, od, do}] podle času, konec, S, trup, rezim, nohy }
   stav(plan, t)      → { nohy: {LP: {s, t, uhel, zem, zdvih, i}}, hotove: počet dopadů do času t, ramena, panev }

   Pořadí nohou: krok čtvernožců = levá zadní, levá přední, pravá zadní, pravá přední; klus = úhlopříčné páry;
   cval a skoky = nejdřív přední nohy, pak zadní dopadnou k nim nebo před ně.
   Zdroje: Hildebrand, The Quadrupedal Gaits of Vertebrates (BioScience 1989, 10.2307/1311182); Robilliard a kol., Gait characterisation and classification in horses (JEB 2007, 10.1242/jeb.02611).
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const J = uzel ? require('./jadro.js') : window.STOPY_JADRO;

  const krok = { rezim: 'krok', f: { LP: 0, PP: 0.5, LZ: 0.75, PZ: 1.25 }, stoj: 0.62, tempo: 1.3 };
  const klus = { rezim: 'klus', f: { LP: 0, PP: 0.5, LZ: 0.5, PZ: 1 }, stoj: 0.44, tempo: 0.8 };
  const par = { rezim: 'skok', f: { LP: 0, PP: 0.05, LZ: 0.42, PZ: 0.47 }, stoj: 0.28, tempo: 0.7 };
  /** Fáze došlapu (díl cyklu) první stopy každé končetiny. */
  const CHODY = {
    chuze: krok, chuze_pes: krok, chuze_medved: Object.assign({}, krok, { stoj: 0.66, tempo: 1.6 }), chuze_jezevec: krok, chuze_jezek: krok, dvojice: krok, krecek: krok, krtek: krok, bobr: krok, nutrie: krok, ondatra: krok,
    // mýval klade zadní nohu vedle protější přední: strana se skoro pohybuje najednou
    chuze_myval: { rezim: 'krok', f: { LP: 0, PP: 0.5, PZ: 0.4, LZ: 0.9 }, stoj: 0.62, tempo: 1.3 },
    carovani: klus, klus, mys_chuze: Object.assign({}, klus, { tempo: 0.5 }), hrabos: Object.assign({}, klus, { tempo: 0.45 }),
    cval: { rezim: 'cval', f: { LP: 0, PP: 0.12, LZ: 0.5, PZ: 0.62 }, stoj: 0.26, tempo: 0.7 }, cval_kopyt: { rezim: 'cval', f: { LP: 0, PP: 0.12, LZ: 0.5, PZ: 0.62 }, stoj: 0.24, tempo: 0.7 },
    skok_cval: { rezim: 'skok', f: { LP: 0, PP: 0.09, LZ: 0.44, PZ: 0.52 }, stoj: 0.26, tempo: 0.7 }, skok_vydra: { rezim: 'skok', f: { LP: 0, PP: 0.12, LZ: 0.42, PZ: 0.54 }, stoj: 0.28, tempo: 0.8 },
    skok2: par, veverka: Object.assign({}, par, { f: { LP: 0, PP: 0.03, LZ: 0.44, PZ: 0.46 } }), mys_skok: Object.assign({}, par, { f: { LP: 0, PP: 0.03, LZ: 0.44, PZ: 0.46 }, tempo: 0.5 }),
    zajic: { rezim: 'skok', f: { PP: 0, LP: 0.12, LZ: 0.46, PZ: 0.48 }, stoj: 0.26, tempo: 0.7 }, zajic_utek: { rezim: 'skok', f: { PP: 0, LP: 0.12, LZ: 0.44, PZ: 0.48 }, stoj: 0.2, tempo: 0.55 },
    ptak_chuze: { rezim: 'krok', f: { LP: 0, PP: 0.5 }, stoj: 0.6, tempo: 1.1 }, ptak_kratce: { rezim: 'krok', f: { LP: 0, PP: 0.5 }, stoj: 0.62, tempo: 0.6 }, kachna: { rezim: 'krok', f: { LP: 0, PP: 0.5 }, stoj: 0.64, tempo: 0.8 },
    ptak_skok: { rezim: 'skok', f: { LP: 0, PP: 0.04 }, stoj: 0.35, tempo: 0.6 },
  };
  const NOHY = { LP: 'levá přední', PP: 'pravá přední', LZ: 'levá zadní', PZ: 'pravá zadní' };
  const REZIM = {
    krok: 'Krok: nohy se zvedají jedna po druhé, na zemi jsou vždy aspoň dvě.', klus: 'Klus: společně došlapuje levá přední s pravou zadní a pravá přední s levou zadní.',
    cval: 'Cval: nejdřív dopadnou přední nohy, zadní se přenesou až před ně.', skok: 'Skok: přední nohy dopadnou skoro naráz, pak k nim nebo před ně zadní.',
    dva: 'Dvě nohy se střídají.', spolu: 'Obě nohy odskakují a dopadají spolu.',
  };

  function plan(d, typ, o = {}) {
    const dr = J.draha(d, typ, { cyklu: o.cyklu || 3 }), C = CHODY[dr.typ], V = [], nohy = [];
    for (const k of Object.keys(C.f)) {
      const M = dr.stopy.map((q, i) => [q, i]).filter(([q]) => q.konc === k).sort((a, b) => a[0].s - b[0].s); if (!M.length) continue;
      nohy.push(k); M.forEach(([, i], n) => V.push({ i, konc: k, od: n + C.f[k], do: n + C.f[k] + C.stoj }));
    }
    V.sort((a, b) => a.od - b.od || a.i - b.i);
    const posledni = Math.max(...V.map(q => q.do)), S = dr.S, stred = L => L.reduce((a, b) => a + b, 0) / L.length;
    // ramena stojí nad přední nohou uprostřed jejího stoje, pánev nad zadní (rychlost trupu = S za cyklus)
    const opora = p => { const M = V.filter(q => q.konc[1] === p); return M.length ? stred(M.map(q => dr.stopy[q.i].s - S * (q.od + C.stoj / 2))) : null; };
    const ram = opora('P'), pan = opora('Z');
    return { draha: dr, dopady: V, od: -0.6, konec: posledni + 0.4, S, chod: C, nohy, ramena: ram, panev: pan, trup: pan == null ? 0 : ram - pan, rezim: nohy.length > 2 ? C.rezim : C.rezim === 'skok' ? 'spolu' : 'dva' };
  }
  const plynule = u => u * u * (3 - 2 * u);
  function stav(p, t) {
    const N = {}; let hotove = 0; for (const q of p.dopady) if (q.od <= t + 1e-9) hotove++;
    for (const k of p.nohy) {
      const M = p.dopady.filter(q => q.konc === k), j = M.findIndex(q => t < q.od - 1e-9), st = i => p.draha.stopy[M[i].i];
      const b = j < 0 ? M.length - 1 : j - 1;   // poslední došlap
      if (b >= 0 && t <= M[b].do + 1e-9) { const q = st(b); N[k] = { s: q.s, t: q.t, uhel: q.uhel, zem: true, zdvih: 0, i: M[b].i }; continue; }
      const A = b >= 0 ? st(b) : Object.assign({}, st(0), { s: st(0).s - p.S }), Z = j < 0 ? Object.assign({}, st(M.length - 1), { s: st(M.length - 1).s + p.S }) : st(j), od = b >= 0 ? M[b].do : M[0].od - 1 + p.chod.stoj, doo = j < 0 ? M[b].od + 1 : M[j].od;
      const u = Math.max(0, Math.min(1, (t - od) / (doo - od))), w = plynule(u);
      N[k] = { s: A.s + (Z.s - A.s) * w, t: A.t + (Z.t - A.t) * w, uhel: A.uhel + (Z.uhel - A.uhel) * w, zem: false, zdvih: Math.sin(Math.PI * u), i: null };
    }
    return { nohy: N, hotove, ramena: p.ramena + p.S * t, panev: p.panev == null ? null : p.panev + p.S * t };
  }
  const API = { plan, stav, CHODY, NOHY, REZIM };
  if (uzel) module.exports = API; else window.STOPY_CHUZE = API;
})();
