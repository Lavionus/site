/* ============================================================
   Otisky prstů – karta deseti otisků: umělá osoba, stopa z jednoho jejího prstu (nebo z cizího) a co se dá o ruce a prstu doložit. Bez DOM.
   Pravděpodobnosti ukazují, jak časté jsou vzory na jednotlivých prstech. Prst neurčují; ten se určí jen porovnáním markantů.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'), require('./stopa.js'), require('./cviceni.js'));
  else koren.OTISKY_KARTA = tovarna(koren.OTISKY, koren.OTISKY_STOPA, koren.OTISKY_CVICENI);
})(typeof self !== 'undefined' ? self : this, function (J, S, C) {
  'use strict';
  const { nahoda, smisej, W } = J;
  const PRSTY = ['pravý palec', 'pravý ukazovák', 'pravý prostředník', 'pravý prsteník', 'pravý malík', 'levý palec', 'levý ukazovák', 'levý prostředník', 'levý prsteník', 'levý malík'], pravy = i => i < 5;
  /* Procenta vzorů na prstech 1–10: [muži, ženy]. U = smyčka ústící k malíku, W = závit, R = smyčka ústící k palci, A = oblouk.
     Razavi, Reed, Wohlleb: zpráva pro National Institute of Justice (NCJ 12313), tabulka 17 – 29 evropských souborů mužů a 14 žen.
     Součty ve zdroji nedávají přesně 100 (u levého prostředníku žen 111,86), proto se podíly dál normují. */
  const TAB = {
    U: [[50.96, 31.61, 74.11, 46.38, 81.36, 62.58, 38.05, 75.34, 61.20, 87.40], [58.19, 39.96, 78.58, 55.73, 86.41, 60.00, 38.52, 76.38, 58.94, 86.56]],
    W: [[47.88, 36.03, 20.65, 51.77, 17.92, 35.31, 32.95, 19.23, 37.49, 11.93], [40.85, 37.46, 16.27, 44.19, 12.44, 36.69, 35.92, 19.56, 37.26, 12.10]],
    R: [[0.46, 21.29, 2.05, 1.12, 0.22, 0.36, 18.26, 1.87, 0.32, 0.07], [0.12, 13.08, 0.49, 0.57, 0.12, 0.17, 16.16, 1.21, 1.75, 0.09]],
    A: [[1.66, 11.11, 6.86, 1.58, 0.87, 4.12, 10.73, 3.59, 2.32, 1.47], [4.51, 8.59, 9.67, 3.93, 2.83, 7.59, 9.96, 14.71, 5.65, 4.84]]
  };
  const PODIL = PRSTY.map((_, i) => { const v = {}; let s = 0; for (const k in TAB) { v[k] = (TAB[k][0][i] + TAB[k][1][i]) / 2; s += v[k]; } for (const k in v) v[k] /= s; return v; });
  /* na otisku pravé ruky leží malík vpravo, na otisku levé vlevo; smyčka doprava je proto na pravé ruce ulnární a na levé radiální */
  const trida = (typ, i) => typ === 'smycka_p' ? (pravy(i) ? 'U' : 'R') : typ === 'smycka_l' ? (pravy(i) ? 'R' : 'U') : typ === 'oblouk' || typ === 'klenuty' ? 'A' : 'W';
  /* jak se podíl vzoru rozdělí mezi deset prstů, když by každý prst zanechal stopu stejně často */
  function poPrstech(typ) { const v = PRSTY.map((_, i) => PODIL[i][trida(typ, i)]), s = v.reduce((a, b) => a + b, 0); return v.map(q => q / s); }
  const pravaRuka = typ => poPrstech(typ).slice(0, 5).reduce((a, b) => a + b, 0);
  /* primární klasifikace FBI: závity mají hodnotu podle prstu, sudé prsty do čitatele, liché do jmenovatele, k oběma se přičte jedna */
  const HODNOTY = [16, 16, 8, 8, 4, 4, 2, 2, 1, 1], jeZavit = t => t === 'zavit' || t === 'kapsa' || t === 'dvojita';
  function primarni(typy) { let c = 1, j = 1; typy.forEach((t, i) => { if (jeZavit(t)) { if (i % 2) c += HODNOTY[i]; else j += HODNOTY[i]; } }); return [c, j]; }

  function typPrstu(r, i) { let q = r(), k = 'U'; for (const t of ['U', 'W', 'R', 'A']) { q -= PODIL[i][t]; if (q < 0) { k = t; break; } } const x = r(); return k === 'W' ? (x < 0.64 ? 'zavit' : x < 0.82 ? 'kapsa' : 'dvojita') : k === 'A' ? (x < 0.56 ? 'oblouk' : 'klenuty') : (k === 'U') === pravy(i) ? 'smycka_p' : 'smycka_l'; }
  /* Rozvrh: kdo je na kartě a odkud je stopa. Všechny prsty jedné osoby mají podobnou rozteč linií, aby se nedaly vyloučit jen podle ní. */
  function plan(z) {
    const r = nahoda(smisej(z.seed, 'karta' + z.uroven)), u = z.uroven, roztec = r.mezi(8.5, 9.7), prsty = PRSTY.map((_, i) => ({ typ: typPrstu(r, i), seed: r.cele(1, 1e9), roztec: roztec * r.mezi(0.985, 1.015), slozene: 5 }));
    const K = prsty.map(() => C.kontrolni(r, { meritko: 2 })), je = u === 1 || r() < 0.78, kde = je ? r.cele(0, 9) : -1, vzor = r.cele(0, 9), cizi = { typ: prsty[vzor].typ, seed: r.cele(1, 1e9), roztec, slozene: 5 }, q = r();
    return { seed: z.seed, uroven: u, prsty, K, kde, zdroj: je ? prsty[kde] : cizi, zdrojK: je ? K[kde] : null, pasmo: u === 1 ? [15, 28] : u === 2 ? [12, 20] : q < 0.6 ? [12, 18] : q < 0.8 ? [7, 8] : [3, 5], stav: r.stav() };
  }
  function stopa(p) {
    const r = nahoda(0), u = p.uroven; r.stav(p.stav); const F = C.predloha(p.zdroj, J.pamet()), videt = p.zdrojK ? new Set(C.citelne(S.otisk(F, { ...p.zdrojK, jenPravda: true })).map(m => m.id)) : null, sm = /^smycka/.test(F.typ); let nej = null;
    for (let i = 0; i < 70; i++) {
      const s = p.pasmo[0] >= 15 ? r.mezi(80, 118) : p.pasmo[0] >= 12 ? r.mezi(62, 100) : p.pasmo[0] >= 7 ? r.mezi(46, 74) : r.mezi(34, 54), d = { x: W / 2 + r.mezi(-60, 60), y: 280 + r.mezi(-90, 90), rx: s, ry: s * r.mezi(1.05, 1.4), u: r.mezi(-0.8, 0.8) }; if (J.obrys(d.x, d.y) > 0.35) continue;
      const vo = { seed: r.cele(1, 1e9), uhel: u === 1 ? r.mezi(-12, 12) : u === 2 ? r.mezi(-40, 40) : r.mezi(-180, 180), deform: [2, 4, 5][u - 1], pritlak: r.mezi(-0.7, 0.8), sucho: [0.04, 0.14, 0.22][u - 1], sum: [0.35, 0.55, 0.75][u - 1], smaz: [0, 0.15, 0.25][u - 1], skvrny: [0, 0.3, 0.5][u - 1], prostredi: r.vyber(['prasek', 'svetly', 'prasek']), stred: true, w: 330, h: 380, dotyk: d, meritko: 2 };
      const O = S.otisk(F, { ...vo, jenPravda: true }), n = C.citelne(O).filter(m => !videt || videt.has(m.id)).length, c = (n < p.pasmo[0] ? p.pasmo[0] - n : n > p.pasmo[1] ? n - p.pasmo[1] : 0) + (u === 1 && sm && !(O.jadra[0].videt && O.delty[0].videt) ? 1.5 : 0); if (!nej || c < nej.c) { nej = { c, vo, n }; if (!c) break; }
    }
    return { stopa: S.otisk(F, nej.vo), pocet: nej.n };
  }
  const otisk = (p, i) => S.otisk(C.predloha(p.prsty[i], J.pamet()), p.K[i]);
  function slozit(p, s, otisky) { return { druh: 'karta', uroven: p.uroven, seed: p.seed, stopa: s.stopa, pocet: s.pocet, typ: p.zdroj.typ, kde: p.kde, typy: p.prsty.map(q => q.typ), otisky }; }
  const karta = z => { const p = plan(z); return slozit(p, stopa(p), p.prsty.map((_, i) => otisk(p, i))); };

  /* ---------- vyhodnocení ----------
     tip o ruce: 'p' | 'l' | 'x' (ze vzoru se nedá říct). Hodnotí se úvaha, ne náhoda: u smyčky je správně častější ruka, i kdyby stopa byla výjimka. */
  function tipSpravne(u) { const sm = /^smycka/.test(u.typ), O = u.stopa, j = O.jadra.some(b => b.videt), d = O.delty.some(b => b.videt); if (!sm || !j) return ['x']; const r = pravaRuka(u.typ) > 0.5 ? 'p' : 'l'; return d ? [r] : [r, 'x']; }
  function spravne(u) { return u.kde >= 0 ? (u.pocet >= C.MEZE.shoda ? u.kde : 'nepr') : u.pocet >= C.MEZE.castecne ? 'zadny' : 'nepr'; }
  function vyhodnot(u, odp) {        // odp = {tip, zaver: 0–9 | 'zadny' | 'nepr'}
    const sp = spravne(u), z = odp.zaver, v = { spravne: sp, tipOk: tipSpravne(u).includes(odp.tip), tipy: tipSpravne(u) };
    v.stav = z === sp ? 'ok' : typeof z === 'number' ? (z === u.kde ? 'predcasna' : 'falesna') : z === 'zadny' ? (u.kde >= 0 ? 'falesneVylouceni' : 'predcasneVylouceni') : 'prilisOpatrne';
    v.body = v.stav === 'falesna' ? 0 : Math.round({ ok: 100, prilisOpatrne: 40, predcasna: 20, predcasneVylouceni: 60, falesneVylouceni: 0 }[v.stav] * 0.85 + (v.tipOk ? 15 : 0)); return v;
  }
  return { PRSTY, TAB, PODIL, trida, poPrstech, pravaRuka, primarni, jeZavit, plan, stopa, otisk, slozit, karta, tipSpravne, spravne, vyhodnot, typPrstu };
});
