/* ============================================================
   Otisky prstů – kurz: lekce, postup podle úspěšnosti, co se plete a výběr dalšího zadání. Bez DOM, čistý výpočet nad uloženými výsledky.
   Úspěšnost se počítá jen z prvních pokusů: totéž číslo zadání podruhé nic nepřidá, protože už se ukázalo řešení.
   Výsledek: {d: cvičení, u: úroveň, s: číslo, b: body, t: den, x: podrobnosti}; starší záznamy bez x se počítají také, jen nic neřeknou o chybách.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./cviceni.js'), require('./postup.js'));
  else koren.OTISKY_KURZ = tovarna(koren.OTISKY_CVICENI, koren.OTISKY_POSTUP);
})(typeof self !== 'undefined' ? self : this, function (C, PO) {
  'use strict';
  const HRANICE = 80;
  /* n = kolik zadání po sobě musí mít průměr aspoň HRANICE */
  const LEKCE = [
    { id: 'vzor1', d: 'vzor', u: 1, n: 6, blok: 0 }, { id: 'linie1', d: 'linie', u: 1, n: 5, blok: 0 }, { id: 'markanty1', d: 'markanty', u: 1, n: 4, blok: 0 }, { id: 'porovnani1', d: 'porovnani', u: 1, n: 3, blok: 0 },
    { id: 'vzor2', d: 'vzor', u: 2, n: 8, blok: 1 }, { id: 'linie2', d: 'linie', u: 2, n: 5, blok: 1 }, { id: 'markanty2', d: 'markanty', u: 2, n: 4, blok: 1 }, { id: 'porovnani2', d: 'porovnani', u: 2, n: 4, blok: 1 },
    { id: 'karta1', d: 'karta', u: 1, n: 3, blok: 1 }, { id: 'acev1', d: 'acev', u: 1, n: 2, blok: 1 },
    { id: 'markanty3', d: 'markanty', u: 3, n: 4, blok: 2 }, { id: 'markanty4', d: 'markanty', u: 4, n: 4, blok: 2 }, { id: 'porovnani3', d: 'porovnani', u: 3, n: 5, blok: 2 }, { id: 'porovnani4', d: 'porovnani', u: 4, n: 4, blok: 2 }, { id: 'karta2', d: 'karta', u: 2, n: 3, blok: 2 }, { id: 'acev3', d: 'acev', u: 3, n: 3, blok: 2 }
  ];

  /* Jen první pokus o každé zadání. Porovnání a ACE-V mají pod týmž číslem tytéž otisky, proto se počítají jako jedno zadání;
     o: 1 nese opakovaný pokus, aby se nestal prvním, až první vypadne z paměti. */
  const totez = v => (v.d === 'acev' ? 'porovnani' : v.d) + '-' + v.u + '-' + v.s;
  function prvni(V) { const b = new Set(); return V.filter(v => { const k = totez(v); if (v.o || b.has(k)) return false; b.add(k); return true; }); }
  const prumer = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  /* mylné ztotožnění cizího prstu; u starších záznamů bez podrobností ho prozradí nula bodů v porovnání */
  const omyl = v => (v.d === 'porovnani' || v.d === 'acev' || v.d === 'karta') && (v.x && v.x.z ? v.x.z.some(q => q[2] === 'falesna') : v.b === 0);
  function stavLekce(l, V, hotovo) {
    const q = V.filter(v => v.d === l.d && v.u === l.u), okno = q.slice(-l.n), s = { pocet: q.length, okno: okno.length, potreba: l.n, prumer: Math.round(prumer(okno.map(v => v.b))), omyl: okno.some(omyl), hotovo: !!(hotovo && hotovo[l.id]) };
    for (let i = l.n; i <= q.length && !s.hotovo; i++) { const w = q.slice(i - l.n, i); if (prumer(w.map(v => v.b)) >= HRANICE && !w.some(omyl)) s.hotovo = true; }
    s.tezke = !s.hotovo && q.length >= l.n && s.prumer < 45; return s;
  }
  /* celý kurz: stav všech lekcí a ta, která je na řadě. ulozeno.kurz.hotovo drží splněné, i když staré výsledky vypadnou z paměti. */
  function postup(ulozeno) {
    const V = prvni(ulozeno.vysledky), h = ulozeno.kurz && ulozeno.kurz.hotovo, lekce = LEKCE.map(l => ({ ...l, stav: stavLekce(l, V, h) })), i = lekce.findIndex(l => !l.stav.hotovo); return { lekce, ted: i, hotovych: lekce.filter(l => l.stav.hotovo).length };
  }

  /* ---------- co se plete ---------- */
  const pricti = (o, k, n) => { o[k] = (o[k] || 0) + (n || 1); };
  function rozbor(vysledky) {
    const V = prvni(vysledky).filter(v => v.x), z = d => V.filter(v => v.d === d).slice(-80), R = { vzor: null, linie: null, markanty: null, zavery: null };
    const A = z('vzor'); if (A.length) { const typy = {}, plete = {}; for (const v of A) { const t = typy[v.x.t] = typy[v.x.t] || [0, 0]; t[1]++; if (v.x.t === v.x.o) t[0]++; else pricti(plete, v.x.t + '>' + v.x.o); } R.vzor = { n: A.length, typy, plete: serad(plete) }; }
    const L = z('linie'); if (L.length) R.linie = { n: L.length, posun: prumer(L.map(v => Math.max(-9, Math.min(9, v.x.r)))), presne: L.filter(v => Math.abs(v.x.r) <= 1).length, jadro: L.filter(v => v.x.j === 0).length, delta: L.filter(v => v.x.k === 0).length, sam: L.filter(v => v.x.j !== undefined).length };
    const M = z('markanty'); if (M.length) { const druhy = {}, plete = {}; let falesne = 0, jizvy = 0; for (const v of M) { for (const [d, q] of Object.entries(v.x.n)) { const t = druhy[d] = druhy[d] || [0, 0]; t[0] += q[0]; t[1] += q[1]; } for (const [k, n] of Object.entries(v.x.z || {})) pricti(plete, k, n); falesne += v.x.f || 0; jizvy += v.x.v || 0; } R.markanty = { n: M.length, druhy, plete: serad(plete), falesne, jizvy }; }
    const P = V.filter(v => v.d === 'porovnani' || v.d === 'acev' || v.d === 'karta').slice(-80); if (P.length) { const s = {}; let cizi = 0, vlastni = 0; for (const v of P) for (const [st, , co] of v.x.z) { if (st) vlastni++; else cizi++; pricti(s, co); } R.zavery = { n: P.length, stavy: s, cizi, vlastni }; }
    return R;
  }
  const serad = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => [...k.split('>'), n]);

  /* ---------- další zadání ----------
     Zhruba v polovině případů se číslo vybere tak, aby zadání mířilo na to, co se pletlo; zbytek je náhoda, ať se správná odpověď nedá uhodnout z výběru.
     Hledá se podle C.nahled, který z čísla řekne typ vzoru a povahu porovnání bez výpočtu otisku. */
  function vyber(d, u, vysledky, nahodne, r) {
    r = r || Math.random; const V = prvni(vysledky).filter(v => v.d === d && v.x).slice(-40); let chci = null;
    if (r() < 0.55) {
      if (d === 'vzor') { const w = {}; for (const v of V) if (v.x.t !== v.x.o) { pricti(w, v.x.t); pricti(w, v.x.o, 0.5); } const t = los(w, r); if (t) chci = q => q.typ === t; }
      else if (d === 'porovnani') { const w = {}; for (const v of V) for (const [, , s] of v.x.z) if (s !== 'ok') pricti(w, { falesna: 'cizi', predcasneVylouceni: 'malo', predcasna: 'malo', prilisOpatrne: 'dost', falesneVylouceni: 'dost', nepodlozeno: 'dost' }[s]); const t = los(w, r); if (t) chci = q => t === 'cizi' ? !q.mate : t === 'malo' ? q.pasmo[0] < 10 : q.mate && q.pasmo[0] >= 10; }
    }
    const byla = new Set(vysledky.map(totez)), bylo = s => byla.has(totez({ d, u, s })); let s = nahodne();
    for (let i = 0; i < 300; i++) { if (!bylo(s) && (!chci || chci(C.nahled(d, u, s)))) return { s, cilene: !!chci }; s = nahodne(); } return { s, cilene: false };
  }
  function los(w, r) { const e = Object.entries(w); let q = r() * e.reduce((a, b) => a + b[1], 0); for (const [k, n] of e) { q -= n; if (q < 0) return k; } return null; }

  /* podrobnosti jednoho vyhodnocení do výsledku (co nejkratší, výsledky leží v localStorage) */
  function podrobnosti(u, vys, odp) {
    if (u.druh === 'vzor') return { t: u.typ, o: odp.typ };
    if (u.druh === 'linie') return { r: vys.rozdil, ...(u.usecka ? {} : { j: vys.okJ ? 1 : 0, k: vys.okD ? 1 : 0 }) };
    if (u.druh === 'markanty') { const n = {}, z = {}; for (const m of u.otisk.markanty) if (m.citelny) { const t = n[m.druh] = n[m.druh] || [0, 0]; t[1]++; if (!vys.nenalezene.includes(m)) t[0]++; } for (const q of vys.znacky) if ((q.stav === 'druh' || q.stav === 'cast') && q.spravny) pricti(z, q.spravny + '>' + q.druh); return { n, z, f: vys.falesne, v: vys.uJizvy }; }
    if (u.druh === 'porovnani') return { z: vys.map(v => [v.stejny ? 1 : 0, v.zaver, v.stav]) };
    return null;
  }

  /* výsledky pro učitele jako tabulka; nejsou v ní žádné osobní údaje */
  function csv(vysledky, nazvy, urovne, preloz) { const p = preloz || (s => s); return '\ufeff' + [['Den', 'Cvičení', 'Úroveň', 'Číslo zadání', 'Body'].map(p)].concat(vysledky.map(v => [v.t, p(nazvy[v.d]), p(urovne[v.u]), v.s, v.b])).map(r => r.map(q => '"' + String(q).replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""') + '"').join(';')).join('\r\n') + '\r\n'; }

  /* ---------- uložená data ----------
     Co přijde z úložiště, může být poškozené, z jiné verze nebo cizí. Projde jen to, co má správný tvar; ostatní se zahodí, aby stránka nespadla
     a aby se nic neověřeného nedostalo do HTML. */
  const MAX = 600, DRUHY_CV = ['vzor', 'linie', 'markanty', 'porovnani', 'acev', 'karta'], DRUHY_MA = ['ukonceni', 'vidlice', 'ocko', 'hacek', 'mustek', 'carka', 'bod', 'trojita', 'krizeni'];
  const ZAVERY = ['shoda', 'vylouceni', 'nepr'], STAVY = ['ok', 'nepodlozeno', 'prilisOpatrne', 'predcasna', 'predcasneVylouceni', 'falesneVylouceni', 'falesna'];
  const urovne = d => d === 'karta' ? [1, 2, 3] : [1, 2, 3, 4], cele = (n, a, b) => Number.isInteger(n) && n >= a && n <= b, den = t => typeof t === 'string' && /^\d{4}-\d\d-\d\d$/.test(t) ? t : null, pole = q => Array.isArray(q) ? q.filter(p => p && typeof p === 'object') : [], obj = q => q && typeof q === 'object' && !Array.isArray(q) ? q : {}, ma = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  function podrobnostiOk(d, x) {
    if (!x || typeof x !== 'object') return null; const n = (v, a, b) => cele(v, a, b) ? v : null;
    if (d === 'vzor') return C.TYPY.includes(x.t) && C.TYPY.includes(x.o) ? { t: x.t, o: x.o } : null;
    if (d === 'linie') return n(x.r, -999, 9999) === null ? null : { r: x.r, ...(cele(x.j, 0, 1) && cele(x.k, 0, 1) ? { j: x.j, k: x.k } : {}) };
    if (d === 'markanty') { const N = {}, z = {}; for (const [k, q] of Object.entries(obj(x.n))) if (DRUHY_MA.includes(k) && Array.isArray(q) && cele(q[0], 0, 999) && cele(q[1], 0, 999)) N[k] = [q[0], q[1]]; for (const [k, q] of Object.entries(obj(x.z))) if (k.split('>').length === 2 && k.split('>').every(p => DRUHY_MA.includes(p)) && cele(q, 1, 999)) z[k] = q; return { n: N, z, f: n(x.f, 0, 9999) || 0, v: n(x.v, 0, 9999) || 0 }; }
    if (!Array.isArray(x.z) || !x.z.length || x.z.length > 3 || !x.z.every(q => Array.isArray(q) && cele(q[0], 0, 1) && (ZAVERY.includes(q[1]) || q[1] === 'zadny') && STAVY.includes(q[2]))) return null;
    const v = { z: x.z.map(q => q.slice(0, 3)) }; for (const k of ['t', 'd', 'h']) if (cele(x[k], 0, 9999)) v[k] = x[k]; if (Array.isArray(x.j) && x.j.length === 2 && x.j.every(q => cele(q, 0, 9999))) v.j = x.j.slice(); return v;
  }
  function normalizuj(d) {
    d = obj(d); const vysledky = pole(d.vysledky).filter(v => DRUHY_CV.includes(v.d) && urovne(v.d).includes(v.u) && cele(v.s, 1, 999999) && Number.isFinite(v.b) && v.b >= 0 && v.b <= 100).slice(-MAX).map(v => { const x = podrobnostiOk(v.d, v.x), z = { d: v.d, u: v.u, s: v.s, b: Math.round(v.b), t: den(v.t) || '' }; if (x) z.x = x; if (v.o) z.o = 1; return z; });
    const uroven = {}, U = obj(d.uroven); for (const k of DRUHY_CV) uroven[k] = ma(U, k) && urovne(k).includes(U[k]) ? U[k] : 1;
    const hotovo = {}, H = obj(obj(d.kurz).hotovo); for (const l of LEKCE) if (ma(H, l.id) && H[l.id]) hotovo[l.id] = den(H[l.id]) || '2026-12-30';
    const preskoceno = {}, S = obj(d.preskoceno); for (const k of DRUHY_CV) if (ma(S, k) && cele(S[k], 1, 1e9)) preskoceno[k] = S[k];
    const overeni = pole(d.overeni).map(PO.pecetOk).filter(Boolean).slice(-20);
    const overeno = pole(d.overeno).filter(v => urovne('acev').includes(v.u) && cele(v.s, 1, 999999) && (v.kdo === 'jiny' || v.kdo === 'sam') && cele(v.z, 1, 3) && cele(v.shod, 0, v.z)).slice(-60).map(v => ({ u: v.u, s: v.s, t: den(v.t) || '', kdo: v.kdo, shod: v.shod, z: v.z }));
    const rozbory = pole(d.rozbory).map(PO.rozborOk).filter(Boolean).slice(-20);
    return { vysledky, uroven, kurz: { hotovo }, preskoceno, overeni, overeno, rozbory, pocitadlo: cele(d.pocitadlo, 0, 1e9) ? Math.max(d.pocitadlo, prvni(vysledky).length) : vysledky.length };
  }
  return { normalizuj, totez, urovne, MAX, LEKCE, HRANICE, prvni, omyl, stavLekce, postup, rozbor, vyber, podrobnosti, csv };
});
