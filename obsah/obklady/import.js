/* Kladečský plán – převzetí místnosti z Půdorysu a rozvodů (obsah/pudorys/). Data Půdorysu se jen čtou.
   Půdorys počítá v centimetrech s osou y dolů, tady jsou milimetry a y nahoru. Bez DOM; J = PUDJADRO, W = PUDVYPOCTY. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const O = uzel ? require('./jadro.js') : window.OBKLADY, MI = uzel ? require('./mistnost.js') : window.OBKLADY_MISTNOST;
  const r1 = v => Math.round(v * 10) / 10;
  // poloměr díry v obkladu [mm]; orientační – skutečný rozměr záleží na výrobku
  const KULATE = { zasuvka: 34, zasuvkaIP: 34, vypinac: 34, vypinac2: 34, schodovy: 34, zaluzie: 34, data: 34, tvz: 34, termostat: 34, vytokSV: 15, vytokTV: 15, uzaver: 15, odpadP: 27, plynU: 15 };
  const DRUH = { odpadP: 'odpad', vytokSV: 'prostup', vytokTV: 'prostup', uzaver: 'prostup', plynU: 'prostup' };

  function mistnosti(proj, J, W) {
    const V = [];
    (proj.patra || []).forEach((p, pi) => {
      const G = J.geometrie(p, pi);
      for (const m of G.mistnosti.slice().sort((a, b) => a.cislo.localeCompare(b.cislo))) {
        const S = W.stranyMistnosti(m);
        V.push({ pi, G, m, klic: pi + '/' + m.klic, patro: p.nazev, cislo: m.cislo, nazev: W.nazevM(m), plocha: m.plocha / 1e4, steny: S.map((s, i) => { const F = W.pohledSteny(proj, pi, G, s); return { i, s, F, pismeno: s.pismeno, delka: r1(s.len * 10), vyska: r1(F.H * 10), otvoru: F.otvory.length, prvku: F.prvky.filter(q => KULATE[q.e.typ] || q.e.typ === 'zasuvka2').length }; }) });
      }
    });
    return V;
  }
  /** mi = položka z mistnosti(); volby: {steny:[indexy], podlaha, vyska (mm), prvky, vany} → plochy bez určeného materiálu */
  function plochy(mi, volby, J) {
    const V = [];
    for (const i of volby.steny) {
      const { F, s } = mi.steny[i], w = r1(s.len * 10), h = Math.min(volby.vyska, r1(F.H * 10));
      const otvory = [];
      for (const x of F.otvory) otvory.push(O.novyOtvor(x.o.typ === 'okno' ? 'okno' : 'dvere', { x: r1(x.x0 * 10), y: r1(x.z0 * 10), w: r1((x.x1 - x.x0) * 10), h: r1((x.z1 - x.z0) * 10) }));
      if (volby.vany) for (const n of F.nabytek) if (n.n.typ === 'vana') otvory.push(O.novyOtvor('vana', { x: r1(n.x0 * 10), y: 0, w: r1((n.x1 - n.x0) * 10), h: r1(n.z1 * 10) }));
      if (volby.prvky) for (const q of F.prvky) {
        if (q.e.typ === 'zasuvka2') for (const d of [-35.5, 35.5]) otvory.push(O.novyOtvor('krabice', { x: r1(q.x * 10 + d), y: r1(q.z * 10) }));
        else if (KULATE[q.e.typ] && !otvory.some(o => o.druh === 'vana' && q.x * 10 > o.x && q.x * 10 < o.x + o.w && q.z * 10 + KULATE[q.e.typ] <= o.y + o.h)) otvory.push(O.novyOtvor(DRUH[q.e.typ] || 'krabice', { x: r1(q.x * 10), y: r1(q.z * 10), r: KULATE[q.e.typ] }));
      }
      V.push(O.novaPlocha({ nazev: `${mi.nazev} – stěna ${mi.steny[i].pismeno}`, typ: 'stena', body: O.obdelnik(w, h), otvory: otvory.filter(o => (o.tvar === 'kruh' ? o.y - o.r : o.y) < h) }));
    }
    if (volby.podlaha) {
      const B = mi.m.rohy.map(q => [q.x * 10, -q.y * 10]), b = O.box(B), body = [];
      for (const q of B) { const z = [r1(q[0] - b[0]), r1(q[1] - b[1])], l = body[body.length - 1]; if (!l || Math.hypot(l[0] - z[0], l[1] - z[1]) > 0.5) body.push(z); }
      if (body.length > 1 && Math.hypot(body[0][0] - body[body.length - 1][0], body[0][1] - body[body.length - 1][1]) < 0.5) body.pop();
      // body na rovné hraně jen překážejí při úpravách tvaru
      const cisty = body.filter((q, i) => { const a = body[(i + body.length - 1) % body.length], c = body[(i + 1) % body.length]; return Math.abs((q[0] - a[0]) * (c[1] - a[1]) - (q[1] - a[1]) * (c[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1) > 0.5; });
      const otvory = [];
      if (volby.prvky) for (const e of volby.prvkyPodlahy || []) if (J.bodVPoly(e, mi.m.rohy)) { const x = r1(e.x * 10 - b[0]), y = r1(-e.y * 10 - b[1]); if (e.typ === 'vpust') otvory.push(O.novyOtvor('vpust', { x: x - 75, y: y - 75 })); else if (e.typ === 'stoupacka') otvory.push(O.novyOtvor('prostup', { x, y, r: 55 })); }
      const pod = O.novaPlocha({ nazev: `${mi.nazev} – podlaha`, typ: 'podlaha', body: cisty.length > 2 ? cisty : body, otvory, okraj: 5 }), E = MI.hrany(pod);
      // u které hrany podlahy stěna stojí, je z půdorysu jisté – nehádat podle délek
      const naPodlahu = q => [q.x * 10 - b[0], -q.y * 10 - b[1]], blizko = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]) < 25;
      volby.steny.forEach((i, k) => { const s = mi.steny[i].s, A = naPodlahu(s.A), B = naPodlahu(s.B), e = E.find(q => blizko(q.A, A) && blizko(q.B, B)); if (e) V[k].hrana = e.i; });
      V.push(pod);
    }
    return V;
  }
  const API = { mistnosti, plochy };
  if (uzel) module.exports = API; else window.OBKLADY_IMPORT = API;
})();
