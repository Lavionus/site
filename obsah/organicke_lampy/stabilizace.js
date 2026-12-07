/* ============================================================
   organicke_lampy/stabilizace.js – základna pro tisk jazyků nastojato (bez DOM, běží i v node).
   Zůstaly jen dvě možnosti (rozhodnutí uživatele 7. 12. 2026 po dvou nepovedených tiscích):
     zadna  = čisté jazyky,
     plotna = jazyky + spodní plotna: tenká deska kolem pat (obal čepů + přesah), vysoká jako první vrstva tisku a s čepy
              přímo spojená – tiskne se v první vrstvě spolu s patami (větší plocha na podložce), po tisku se odloupne.
   Všechny tyčkové výztuhy (stožáry, ramena, vzpěry od podložky, vzpěry mezi jazyky, žebro) byly ODEBRÁNY jako nefunkční:
   tenké šikmé tyčky Ø 3 mm se na tiskárně s pojízdnou podložkou nevytisknou (chuchvalce, ulomené krčky). Nevracet.
   stabilizuj(w, p, sitC, dr, L, telo, capyCS, k) → {pouzita, info, S (manifold plotny)}
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const K = uzel ? require('./jadro.js') : window.ORL;
  /** Konvexní obal bodů (monotónní řetězec), proti směru hodinových ručiček. */
  function obal(B) {
    const P = B.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const q of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (const q of P.slice().reverse()) { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  }
  const MEZ_STIHLOSTI = 15;     // výška / nejmenší rozměr čepu – nad tím se jazyk při tisku rozkmitá (Plamen 26 : 1 selhal kolem Z ≈ 200 mm)

  /** Štíhlost jazyků v tiskové poloze (nastojato na čepu): pro každou patu výška nad podložkou, základna (nejmenší rozměr
      čepu D), poměr a vyložení (nejdál vodorovně od středu čepu). */
  function stihlost(p, sitC, L) {
    const zb = p.podstava.vyska - (p.podstava.zakotveni - 0.6);
    return L.paty.map((pa, i) => {
      // trasa paty i s odbočkami (větve stromu, úponky, příčky), které z ní vyrůstají
      const strom = [pa.cesta];
      for (let zm = true; zm;) { zm = false; sitC.cesty.forEach((c2, j) => { if (!strom.includes(j) && c2.rodic && strom.includes(c2.rodic.cesta)) { strom.push(j); zm = true; } }); }
      let zMax = -Infinity, vyl = 0, rTop = 3;
      for (const j of strom) for (const P of sitC.cesty[j].P) { if (P[2] > zMax) { zMax = P[2]; rTop = Math.min(sitC.cesty[j].r1 || 3, 6); } vyl = Math.max(vyl, Math.hypot(P[0] - pa.P[0], P[1] - pa.P[1])); }
      const vyska = zMax + rTop - zb, zakl = Math.max(1, Math.min(2 * pa.rp, pa.rp + pa.f));
      return { pata: i, cesta: pa.cesta, vyska, zakladna: zakl, pomer: vyska / zakl, vylozeni: vyl };
    });
  }
  /** Potřebuje díl stabilizaci? (štíhlost nad mezí, nebo velké vyložení u středně štíhlého) */
  const potrebuje = m => m.pomer > MEZ_STIHLOSTI || (m.pomer > 9 && m.vylozeni > 3 * m.zakladna);

  function stabilizuj(w, p, sitC, dr, L, telo, capyCS, k) {
    const tisk = p.tisk, CS = w.CrossSection;
    const zb = p.podstava.vyska - (p.podstava.zakotveni - 0.6);
    const metriky = stihlost(p, sitC, L), stihle = metriky.filter(potrebuje);
    const info = { zadano: tisk.stabilizace, druh: tisk.stabilizace === 'plotna' ? 'plotna' : 'zadna', metriky, stihle: stihle.map(m => m.pata), poznamky: [] };
    if (info.druh === 'zadna' || !L.paty.length) { info.druh = 'zadna'; return { pouzita: false, info }; }
    // plotna: konvexní obal kruhů kolem čepů (čep + přesah), tloušťka = první vrstva. S čepy je spojená – přesahuje 0,3 mm
    // dovnitř jejich obrysu (ne pod celý čep: ražené číslo na spodku čepu musí zůstat volné).
    const kruh = (r, n = 32) => Array.from({ length: n }, (_, i) => [r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)]);
    const body = [];
    for (const pa of L.paty) for (const q of kruh(pa.rp + tisk.plotnaPresah)) body.push([pa.P[0] + q[0], pa.P[1] + q[1]]);
    const O = obal(body);
    let deska = k(new CS([O], 'Positive'));
    deska = k(deska.subtract(k(capyCS.offset(-0.3, 'Round'))));
    const S = k(k(k(deska.extrude(tisk.plotnaTl)).translate([0, 0, zb])).asOriginal());
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const q of O) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    info.plotna = { sx: x1 - x0, sy: y1 - y0, tl: tisk.plotnaTl, plocha: deska.area(), obrys: O };
    return { pouzita: true, info, S };
  }

  const API = { stabilizuj, stihlost, potrebuje, MEZ_STIHLOSTI };
  if (uzel) module.exports = API; else window.ORL_STAB = API;
})();
