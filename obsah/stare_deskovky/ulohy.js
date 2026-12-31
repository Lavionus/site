/* Staré deskové hry – úlohy: úplné prohledání (všechny tahy, všechny obrany, žádné zkratky), kontrola odpovědi a nejdelší obrana.
   Data jsou v ulohy_data.js, vyrábí a ověřuje je _test/stare_deskovky_ulohy_tvorba.js. */
(function (g) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const M = uzel ? require('./mlyn.js') : g.STARE_MLYN, V = uzel ? require('./vrhcaby.js') : g.STARE_VRHCABY, T = uzel ? require('./tafl.js') : g.STARE_TAFL, J = uzel ? require('./jadro.js') : g.STARE_JADRO, Z = uzel ? require('./zaver.js') : g.STARE_ZAVER;

  // ---------- mlýn a hnefatafl: vyhraj (nebo vezmi kámen) do n tahů ----------
  const G = hra => hra === 'mlyn' ? M : T, bez = s => Object.assign({}, s, { hist: [], bez: 0 });
  const po = (hra, s, u) => G(hra).proved(bez(s), u);
  const splneno = (s, u, b, cil) => cil === 'bere' ? u.ber >= 0 : !!b.vysledek && b.vysledek.vitez === s.naTahu;
  /* vede tah u z pozice s k cíli nejpozději n-tým vlastním tahem, ať se soupeř brání jakkoli? */
  function vede(hra, s, u, n, cil) {
    const b = po(hra, s, u); if (splneno(s, u, b, cil)) return true;
    if (b.vysledek || n <= 1) return false;
    for (const r of zostra(hra, b)) { const c = po(hra, b, r); if (c.vysledek || !jde(hra, c, n - 1, cil)) return false; }
    return true;
  }
  function jde(hra, s, n, cil) {
    const t = zostra(hra, s);
    for (const u of t) if (splneno(s, u, po(hra, s, u), cil)) return true;
    if (n > 1) for (const u of t) if (vede(hra, s, u, n, cil)) return true;
    return false;
  }
  /* braní dopředu, ať se vyvrácení najde dřív; na výsledek to vliv nemá */
  const zostra = (hra, s) => { const t = G(hra).tahy(s); return hra === 'mlyn' ? t.sort((a, b) => (b.ber >= 0) - (a.ber >= 0)) : t; };
  const reseni = (hra, s, n, cil) => G(hra).tahy(s).filter(u => vede(hra, s, u, n, cil));
  /* nejdelší odpor: soupeřův tah, po kterém to trvá nejdéle; při shodě ten, po kterém je správných pokračování nejmíň. n = kolik tahů řešiteli ještě zbývá */
  function obrana(hra, b, n, cil) {
    let nej = null;
    for (const r of G(hra).tahy(b)) { const c = po(hra, b, r); if (c.vysledek && c.vysledek.vitez !== 1 - b.naTahu) return r; let k = 1; while (k <= n && !jde(hra, c, k, cil)) k++; const m = k <= n ? reseni(hra, c, k, cil).length : 0, v = k * 1000 - m; if (!nej || v > nej.v) nej = { v, r }; }
    return nej && nej.r;
  }
  /* Kontrola tahu řešitele: { ok, hotovo, odpoved } */
  function zkontroluj(hra, s, u, n, cil) {
    const b = po(hra, s, u); if (splneno(s, u, b, cil)) return { ok: true, hotovo: true };
    if (vede(hra, s, u, n, cil)) return { ok: true, hotovo: false, odpoved: obrana(hra, b, n - 1, cil) };
    if (b.vysledek) return { ok: false };
    // proč to nejde: soupeřův tah, po kterém už cíl v daném počtu tahů není
    for (const r of G(hra).tahy(b)) { const c = po(hra, b, r); if (c.vysledek || n <= 1 || !jde(hra, c, n - 1, cil)) return { ok: false, vyvraceni: r }; }
    return { ok: false };
  }

  // ---------- vrhcáby: přesně spočítané koncovky a rány ----------
  /* všechny tahy hodu se šancí na výhru (bez krychle), když oba vyvádějí a už se nepotkají */
  function koncovka(s) {
    const h = s.naTahu, b = Z.kod(s.p, 1 - h);
    return V.tahy(s.p, h, ...s.kostky).map(t => { const a = Z.kod(t.p, h); return { kroky: t.kroky, k: V.klicPozice(t.p), v: a ? 1 - Z.oboustranne(b, a)[0] : 1 }; }).sort((x, y) => y.v - x.v);
  }
  /* kolik z 36 hodů soupeře vyhodí aspoň jeden můj kámen (tahy() slučuje stejné výsledné pozice, vyhozený kámen ale zůstane na baru, takže se neztratí) */
  function rany(p, h) { let n = 0; const j = 1 - h, bar = p[h * 26 + 25]; for (const [a, b, w] of V.HODY) if (V.tahy(p, j, a, b).some(t => t.p[h * 26 + 25] > bar)) n += w; return n; }
  const kryti = s => V.tahy(s.p, s.naTahu, ...s.kostky).map(t => ({ kroky: t.kroky, k: V.klicPozice(t.p), v: rany(t.p, s.naTahu) })).sort((x, y) => x.v - y.v);
  /* rozhodnutí o krychli: { nd, dt, dp, zdvojit, prijme, v } úplným výpočtem */
  function krychle(s) { const h = s.naTahu, q = Z.krychle(Z.kod(s.p, h), Z.kod(s.p, 1 - h), s.krychle.vlastnik === h), poz = Math.min(q.dt, q.dp); return Object.assign({}, q, { zdvojit: poz > q.nd, prijme: q.dt <= q.dp }); }
  const TOLERANCE = 1e-9;
  /* hodnocení tahu ve vrhcábech: { ok, hodnoty: všechny různé tahy od nejlepšího, ja } */
  function zkontrolujVrh(typ, s, p) { const R = typ === 'kryti' ? kryti(s) : koncovka(s), k = V.klicPozice(p), ja = R.find(x => x.k === k); return { ok: Math.abs(ja.v - R[0].v) <= TOLERANCE, R: R.slice(0, 6), ja, poradi: R.filter(x => Math.abs(x.v - ja.v) > TOLERANCE && (typ === 'kryti' ? x.v < ja.v : x.v > ja.v)).length + 1 }; }

  const API = { vede, jde, reseni, obrana, zkontroluj, koncovka, kryti, rany, krychle, zkontrolujVrh, po };
  if (uzel) module.exports = API;
  g.STARE_ULOHY = API;
})(typeof self !== 'undefined' ? self : globalThis);
