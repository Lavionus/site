/* ============================================================
   stopy_zvirat/neuplna.js – poškozené otisky pro trénink a pro testy určování (bez DOM)

   poskod(stopa, typ, rnd) → { prvky, mira {x, y, w, h}, obal, typ, chybi, videt: {prsty, drapy, paspark} }
     stopa = výsledek STOPY_KRESBY.stopa(); typ: predek | zadek | bok | prst | drapy | rozmazana; rnd = náhoda 0–1
     Kresba se jen ořízne podél zvlněné hrany, neposouvá se ani se nezvětšuje – zbytek má pořád správné míry.
   vstup(druh, poskozena)  → zadání pro STOPY_JADRO.urci (co by člověk na takovém otisku naměřil a uviděl)
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const K = uzel ? require('./kresby.js') : window.STOPY_KRESBY;
  const TYPY = { predek: 'chybí předek', zadek: 'chybí zadek', bok: 'chybí bok', prst: 'chybí prst', drapy: 'bez drápů, tvrdá zem', rozmazana: 'rozmazaná' };
  const plocha = B => { let a = 0; for (let i = 0; i < B.length; i++) { const p = B[i], q = B[(i + 1) % B.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };

  /** Ořez mnohoúhelníku křivkou y = mez(x) (Sutherland–Hodgman s průsečíkem hledaným půlením); nech(x, y) > 0 zůstává. */
  function orez(B, nech) {
    const V = [], n = B.length;
    for (let i = 0; i < n; i++) {
      const a = B[i], b = B[(i + 1) % n], fa = nech(a[0], a[1]), fb = nech(b[0], b[1]); if (fa > 0) V.push(a);
      if (fa > 0 !== fb > 0) { let l = 0, h = 1; for (let k = 0; k < 22; k++) { const m = (l + h) / 2; if (nech(a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m) > 0 === fa > 0) l = m; else h = m; } V.push([a[0] + (b[0] - a[0]) * l, a[1] + (b[1] - a[1]) * l]); }
    }
    return V;
  }

  function poskod(st, typ, rnd) {
    const M = st.mira, ptak = st.prvky.some(p => p.typ === 'prst'), puvodni = st.prvky, plna = new Map(puvodni.map(p => [p, plocha(p.body)]));
    let L = puvodni.map(p => ({ p, body: p.body })), chybi = [];
    const f1 = rnd() * 7, f2 = rnd() * 7, vlna = (x, a) => a * (Math.sin(x * 0.9 + f1) * 0.6 + Math.sin(x * 2.3 + f2) * 0.4), k = 6 / Math.max(M.w, M.h);
    const orizni = nech => { L = L.map(q => ({ p: q.p, body: orez(q.body, nech) })).filter(q => q.body.length > 2 && plocha(q.body) > plna.get(q.p) * 0.08); };
    if (typ === 'predek') { const y0 = M.y + M.h * (0.25 + 0.2 * rnd()); orizni((x, y) => y - y0 - vlna(x * k, M.h * 0.03)); chybi = ['predek']; }
    else if (typ === 'zadek') { const y0 = M.y + M.h * (0.75 - 0.2 * rnd()); orizni((x, y) => y0 + vlna(x * k, M.h * 0.03) - y); chybi = ['zadek']; }
    else if (typ === 'bok') { const z = rnd() < 0.5 ? 1 : -1, x0 = M.x + M.w * (z > 0 ? 0.25 + 0.15 * rnd() : 0.75 - 0.15 * rnd()); orizni((x, y) => z * (x - x0) - vlna(y * k, M.w * 0.03)); chybi = ['bok']; }
    else if (typ === 'prst') {
      const T = [...new Set(puvodni.filter(p => (p.typ === 'mozol' || p.typ === 'prst' || p.typ === 'sparek' || p.merit && p.typ === 'drap') && /^[IV]+$/.test(p.prst || '')).map(p => p.prst))];
      if (T.length > 1) { const x = T[Math.floor(rnd() * T.length) % T.length]; L = L.filter(q => q.p.prst !== x && q.p.typ !== 'srst' || q.p.merit && q.p.typ === 'srst'); }
      chybi = ['prst'];
    } else if (typ === 'rozmazana') { const s = 1 + (rnd() - 0.35) * 0.2, sx = 1 + (rnd() - 0.35) * 0.2; L = L.filter(q => q.p.typ !== 'drap' || q.p.merit).map(q => ({ p: q.p, body: q.body.map(([x, y]) => [x * sx, y * s]) })); }
    if (typ === 'drapy') L = L.filter(q => q.p.typ !== 'drap' || q.p.merit);
    const prvky = L.map(q => Object.assign({}, q.p, { body: q.body })), mer = prvky.filter(p => K.merene(p, ptak)), o = K.obal(mer.length ? mer : prvky);
    // prst je vidět, když z jeho bříška zbyla aspoň polovina
    const R = {}; for (const q of L) if (/^[IV]+$/.test(q.p.prst || '') && (q.p.typ === 'mozol' || q.p.typ === 'prst' || q.p.merit && q.p.typ === 'drap')) R[q.p.prst] = plocha(q.body) > plna.get(q.p) * 0.5;
    const prsty = Object.values(R).filter(Boolean).length;
    return { druh: st.druh, noha: st.noha, strana: st.strana, typ, chybi, prvky, mira: o, obal: K.obal(prvky), videt: { prsty, drapy: prvky.some(p => p.typ === 'drap'), paspark: prvky.filter(p => p.typ === 'pasparek').length > 0 } };
  }
  const TVAR_DRUHU = d => d.tvar;
  function vstup(d, q) {
    const v = { tvar: TVAR_DRUHU(d), stav: q.typ === 'rozmazana' ? 'rozmazany' : q.typ === 'drapy' ? 'cely' : 'castecny', delka: Math.round(q.mira.h) / 10, sirka: Math.round(q.mira.w) / 10 };
    if (q.chybi.length) v.chybi = q.chybi;
    if (d.tvar !== 'kopyto') { if (q.videt.prsty && q.typ !== 'rozmazana') v.prsty = q.videt.prsty; v.drapy = q.videt.drapy ? 'ano' : 'ne'; } else if (q.videt.paspark) v.paspark = 'ano';
    for (const k of ['delka', 'sirka']) if (!(v[k] > 0)) delete v[k];
    return v;
  }
  const API = { TYPY, poskod, vstup, orez, plocha };
  if (uzel) module.exports = API; else window.STOPY_NEUPLNA = API;
})();
