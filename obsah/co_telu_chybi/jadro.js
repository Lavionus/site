/* Co telu chybí? – jádro bez DOM (test: _test/co_telu_chybi_test.js). */
(function (g) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const D = node ? require('./data.js') : g.ChybiData, P = node ? require('./potize.js') : g.ChybiPotize, J = node ? require('./potraviny.js') : g.ChybiPotraviny;
  const potiz = id => P.find(p => p.id === id), zivina = id => D.ZIVINY.find(z => z.id === id);
  const bezDia = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  /* Hledání v potížích: všechna slova musí být v názvu, synonymech nebo popisu. tr = překlad (aby šlo hledat i anglicky). */
  function hledej(dotaz, tr) {
    const t = tr || (x => x), slova = bezDia(dotaz).split(/\s+/).filter(Boolean);
    if (!slova.length) return [];
    // bez koncovky (padají → pada) najde i jiný tvar
    const kmen = s => s.length > 4 ? s.slice(0, Math.max(4, s.length - 2)) : s;
    return P.map(p => {
      const naz = bezDia(t(p.nazev) + ' ' + p.nazev), dal = bezDia(p.slova + ' ' + t(p.slova)), pop = bezDia(t(p.kratce));
      let b = 0;
      for (const s of slova) { const k = kmen(s), x = naz.includes(k) ? 3 : dal.includes(k) ? 2 : pop.includes(k) ? 1 : 0; if (!x) return [p, 0]; b += x; }
      return [p, b];
    }).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  }

  /* Kterých potíží se živina týká: [{ potiz, sila, proc }] od nejsilnější. */
  const potizeZiviny = id => P.flatMap(p => p.chybi.filter(c => c[0] === id).map(c => ({ potiz: p, sila: c[1], proc: c[2] }))).sort((a, b) => b.sila - a.sila);

  /* Průnik vybraných potíží a okolností. Body: síla souvislosti (3, 2, 0,5, mýtus 0) krát běžnost nedostatku,
     okolnosti přidávají 1–3 body jen živinám, na které ukazuje aspoň jedna potíž, nebo když potíže vybrané nejsou.
     Není to pravděpodobnost, jen pořadí, na co se zeptat dřív. */
  const VAHA = [0, 0.5, 2, 3], BEZNOST = { 3: 1, 2: 0.85, 1: 0.5 };
  function prunik(potize, rizika) {
    const pv = (potize || []).map(potiz).filter(Boolean), rv = (rizika || []).map(id => D.RIZIKA.find(r => r.id === id)).filter(Boolean);
    return D.ZIVINY.map(z => {
      const pr = pv.map(p => ({ potiz: p, sila: (p.chybi.find(c => c[0] === z.id) || [0, 0])[1] })).filter(x => x.sila > 0);
      const ri = rv.filter(r => r.z[z.id]);
      let body = pr.reduce((s, x) => s + VAHA[x.sila], 0) * BEZNOST[z.cast];
      if (body || !pv.length) body += ri.reduce((s, r) => s + r.z[z.id], 0);
      return { zivina: z, potize: pr, rizika: ri, body, shoda: body >= 6 ? 3 : body >= 3 ? 2 : 1 };
    }).filter(x => x.body > 0).sort((a, b) => b.body - a.body || b.potize.length - a.potize.length);
  }

  /* Testy, které se u vybraných potíží opakují nejčastěji. */
  function testy(potize) {
    const n = {};
    (potize || []).map(potiz).filter(Boolean).forEach(p => p.testy.forEach(t => { n[t] = (n[t] || 0) + 1; }));
    return D.TESTY.filter(t => n[t.id]).map(t => ({ test: t, pocet: n[t.id] })).sort((a, b) => b.pocet - a.pocet);
  }

  const pohl = p => p === 'm' ? 0 : 1;
  /* Kolik procent denní dávky dodá porce (pro Ω3 a bílkoviny stejně jako pro vitaminy). */
  const procent = (jidlo, id, p) => { const z = zivina(id), v = jidlo[2][id]; return v ? v / z.dop[pohl(p)] * 100 : 0; };
  const zdrojeZiviny = (id, p, n) => J.map(j => ({ jidlo: j, pct: procent(j, id, p) })).filter(x => x.pct >= 4).sort((a, b) => b.pct - a.pct).slice(0, n || 10);
  // do stromu jen to, co se v Česku běžně jí
  const bezneZdroje = (id, p) => zdrojeZiviny(id, p, 12).filter(x => !/ústřice|slávky/i.test(x.jidlo[0])).slice(0, 3);
  const maJidla = id => J.some(j => j[2][id]);
  /* Potraviny, které z vybraných živin pokryjí nejvíc najednou (každá živina se počítá nejvýš do 100 %).
     bez = vynechat živočišné: 'maso' | 'zivocisne'. */
  const MASO = /játra|maso|panenka|prsa|losos|makrela|sleď|sardinky|pstruh|treska|tuňák|slávky|ústřice/i, MLEKO = /vejce|mléko|jogurt|eidam|parmazán|ementál|cottage/i;
  function jidla(ids, p, bez, n) {
    const z = ids.filter(maJidla);
    return J.filter(j => !(bez && MASO.test(j[0])) && !(bez === 'zivocisne' && MLEKO.test(j[0])))
      .map(j => { const c = z.map(id => ({ id, pct: procent(j, id, p) })).filter(x => x.pct >= 8).sort((a, b) => b.pct - a.pct); return { jidlo: j, casti: c, body: c.reduce((s, x) => s + Math.min(100, x.pct), 0) }; })
      .filter(x => x.body).sort((a, b) => b.body - a.body).slice(0, n || 12);
  }

  const api = { potiz, zivina, hledej, potizeZiviny, prunik, testy, procent, zdrojeZiviny, bezneZdroje, maJidla, jidla, bezDia };
  if (node) module.exports = api;
  g.ChybiJadro = api;
})(typeof window !== 'undefined' ? window : globalThis);
