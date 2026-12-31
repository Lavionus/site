/* Patchwork – úsporný plán řezání a řezání ze zbytků (bez DOM). Délky v mm.
   Položky mají stejný tvar jako v PATCH.rozlozLatku:
     {id, n, a, b, pevne?, wh?}  obdélník (a = delší); pevne = delší strana po délce látky; wh = [šířka, výška], neotáčet
     {id, n, sab, uhly?, obrat?}  tvar podle šablony; uhly = dovolená natočení v radiánech, obrat = smí se pokládat i vzhůru nohama
     {id, h, celkem, spoj}  pruh přes celou šířku, {id, panel: [w, h], n}  kus přes celou šířku
   Řeže se vždy celým řezem: napřed pruhy přes šířku látky, z nich sloupce a ze sloupců díly. */
(function () {
  'use strict';
  const E = 1e-6;
  const obal = P => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of P) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; };
  const nah0 = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  /** Polohy, ve kterých jde položku položit do obdélníku: [[šířka, výška]…]. */
  const polohy = q => (q.wh ? [q.wh] : q.pevne ? [[q.b, q.a]] : Math.abs(q.a - q.b) < E ? [[q.a, q.b]] : [[q.a, q.b], [q.b, q.a]]);

  /** Vyplní volné obdélníky V nejvýš n kusy položky q. Zapisuje skupiny {q, x, y, w, h, sl, ra, n, list, kde}; vrací, kolik kusů zbylo.
      nejm = nejmenší rozměr, který ještě někdo potřebuje; užší zbytky se nesledují. */
  function napln(V, q, n, G, P, nejm = 5) {
    while (n > 0) {
      let nej = null;
      for (let i = 0; i < V.length; i++) {
        const f = V[i]; for (const [w, h] of P) {
          if (w > f.w + E || h > f.h + E) continue; const ra = Math.floor((f.h + E) / h), sl = Math.min(Math.floor((f.w + E) / w), Math.ceil(n / ra)), zb = f.h - ra * h, c = zb / f.h + 0.15 * Math.max(0, f.w - sl * w) / f.w + 1e-6 * f.w * f.h;
          if (!nej || c < nej.c) nej = { c, i, w, h, ra, sl };
        }
      }
      if (!nej) break;
      const { i, w, h, ra, sl } = nej, f = V[i], k = Math.min(n, ra * sl), plnych = Math.floor(k / ra), zbyt = k - plnych * ra; V.splice(i, 1); G.push({ q, x: f.x, y: f.y, w, h, ra, n: k, list: f.list, pruh: f.pruh }); n -= k;
      const X = f.x + sl * w, dej = (x, y, a, b) => { if (a > nejm && b > nejm) V.push({ x, y, w: a, h: b, list: f.list, pruh: f.pruh }); };
      dej(X, f.y, f.x + f.w - X, f.h); if (plnych) dej(f.x, f.y + ra * h, plnych * w, f.h - ra * h); if (zbyt) dej(f.x + plnych * w, f.y + zbyt * h, w, f.h - zbyt * h);
    }
    return n;
  }
  const rozbal = g => { const R = []; for (let j = 0; j < g.n; j++) { const x = g.x + Math.floor(j / g.ra) * g.w, y = g.y + (j % g.ra) * g.h; R.push(Object.assign({ id: g.q.id, x, y, w: g.w, h: g.h }, g.tvar ? { b: g.tvar.map(([a, b]) => [a + x, b + y]) } : {})); } return R; };

  /** Úsporný plán jedné látky. vPruhu = skládání šablon do pruhu z jádra. Vrací totéž co rozlozLatku, nebo null, když se něco nevejde. */
  function usporne(polozky, o, vPruhu) {
    const W = o.w, LI = o.list || 0, sab = new Map(); if (!polozky.length) return null;
    for (const q of polozky) if (q.sab) { const s = vPruhu(q.sab, W, q.n, LI, q); if (!s) return null; sab.set(q.id, s); } else if (!q.celkem && !q.panel && !polohy(q).some(([w, h]) => w <= W + E && (!LI || h <= LI + E))) return null;
    const vyskaQ = q => (q.panel ? q.panel[1] : q.celkem ? q.h : q.sab ? sab.get(q.id).h : Math.min(...polohy(q).filter(([w, h]) => w <= W + E && (!LI || h <= LI + E)).map(p => p[1])));
    const nejm = Math.max(5, Math.min(...polozky.map(q => (q.panel || q.celkem ? Infinity : q.sab ? Math.min(sab.get(q.id).h, sab.get(q.id).sir(1)) : Math.min(q.a, q.b)))) - 1);
    function pokus(P, nah, mira) {
      const V = [], G = [], pruhy = [], uz = [], pasy = {};
      const pruh = h => { let l = 0; if (LI) { while (l < uz.length && uz[l] + h > LI + E) l++; } if (l === uz.length) uz.push(0); const p = { list: l, y: uz[l], h, i: pruhy.length }; uz[l] += h; pruhy.push(p); return p; };
      for (const q of P) {
        if (q.celkem) { let zb = q.celkem, k = 0; if (q.h > (LI || Infinity) + E || W - q.spoj < 20) return null; while (zb > E && k < 2000) { const p = pruh(q.h), u = Math.min(W, zb + (k ? q.spoj : 0)); G.push({ q, x: 0, y: p.y, w: u, h: q.h, ra: 1, n: 1, list: p.list, pruh: p.i }); if (W - u > 5) V.push({ x: u, y: p.y, w: W - u, h: q.h, list: p.list, pruh: p.i }); zb -= k ? W - q.spoj : W; k++; } if (zb > E) return null; pasy[q.id] = k; continue; }
        if (q.panel) { if (q.panel[0] > W + E || (LI && q.panel[1] > LI + E)) return null; for (let i = 0; i < q.n; i++) { const p = pruh(q.panel[1]); G.push({ q, x: 0, y: p.y, w: q.panel[0], h: q.panel[1], ra: 1, n: 1, list: p.list, pruh: p.i }); if (W - q.panel[0] > 5) V.push({ x: q.panel[0], y: p.y, w: W - q.panel[0], h: q.panel[1], list: p.list, pruh: p.i }); } continue; }
        if (q.sab) {
          const s = sab.get(q.id); let zb = q.n;
          while (zb > 0) {
            let i = -1; V.forEach((f, j) => { if (f.h >= s.h - E && s.sir(1) <= f.w + E && (i < 0 || f.h < V[i].h - E || (f.h < V[i].h + E && f.w < V[i].w))) i = j; });
            if (i < 0) { const p = pruh(s.h); V.push({ x: 0, y: p.y, w: W, h: s.h, list: p.list, pruh: p.i }); i = V.length - 1; }
            const f = V.splice(i, 1)[0]; let k = 0; while (k < zb && s.sir(k + 1) <= f.w + E) k++;
            for (let j = 0; j < k; j++) { const T = s.tvary[j % 2], ob = obal(T); G.push({ q, x: f.x + s.x(j), y: f.y, w: ob[2], h: s.h, ra: 1, n: 1, list: f.list, pruh: f.pruh, tvar: T }); } zb -= k;
            const u = s.sir(k); if (f.w - u > 5) V.push({ x: f.x + u, y: f.y, w: f.w - u, h: f.h, list: f.list, pruh: f.pruh }); if (f.h - s.h > 5) V.push({ x: f.x, y: f.y + s.h, w: u, h: f.h - s.h, list: f.list, pruh: f.pruh });
          }
          continue;
        }
        const PO = polohy(q).filter(([w, h]) => w <= W + E && (!LI || h <= LI + E)); let zb = napln(V, q, q.n, G, PO, nejm);
        while (zb > 0) { // nový pruh: poloha, při které je cena za kus nejmenší (při zkoušení občas ta druhá)
          const c = PO.map(p => Math.ceil(zb / Math.floor((W + E) / p[0])) * p[1]); let i = c.length > 1 && c[1] < c[0] - E ? 1 : 0; if (c.length > 1 && nah() < mira) i = 1 - i;
          const p = pruh(PO[i][1]); V.push({ x: 0, y: p.y, w: W, h: p.h, list: p.list, pruh: p.i }); zb = napln(V, q, zb, G, PO, nejm);
        }
      }
      return { G, pruhy, uz, pasy, vyska: LI ? uz.length * LI : (uz[0] || 0), skore: LI ? (uz.length - 1) * LI + uz[uz.length - 1] : uz[0] };
    }
    const kus = polozky.reduce((a, q) => a + (q.n || 1), 0), kolik = polozky.length < 2 ? 3 : Math.round(Math.max(kus > 20000 ? 3 : 12, Math.min(80, 40000 / (kus + 200)))), klic = q => vyskaQ(q) + (q.panel ? 1e6 : 0); let nej = null; const nah = nah0(20261230);
    for (let i = 0; i < kolik; i++) {
      const m = i % 4 === 0 ? 0.05 : i % 4 === 1 ? 0.2 : i % 4 === 2 ? 0.5 : 1, K = new Map(polozky.map(q => [q, klic(q) * (i ? 1 + m * (nah() - 0.5) : 1)])), P = polozky.slice().sort((a, b) => K.get(b) - K.get(a) || a.id - b.id), r = pokus(P, nah, i ? 0.25 : 0); if (r && (!nej || r.skore < nej.skore - E)) nej = r;
    }
    if (!nej) return null;
    // pruhy seřadit: velké kusy, pak podle výšky; stejné vedle sebe
    const poradi = nej.pruhy.map((p, i) => i), y0 = nej.pruhy.map(p => p.y); if (!LI) { poradi.sort((a, b) => nej.pruhy[b].h - nej.pruhy[a].h || a - b); let y = 0; for (const i of poradi) { nej.pruhy[i].y = y; y += nej.pruhy[i].h; } }
    const kusy = nej.pruhy.map(() => []); for (const g of nej.G) { g.y += nej.pruhy[g.pruh].y - y0[g.pruh]; kusy[g.pruh].push(...rozbal(g)); }
    return { pruhy: poradi.map(i => ({ list: nej.pruhy[i].list, x: 0, y: nej.pruhy[i].y, w: W, h: nej.pruhy[i].h, plno: W, kusy: kusy[i] })).filter(p => p.kusy.length), vyska: nej.vyska, listu: nej.uz.length, nevejde: [], pasy: nej.pasy };
  }

  /** Nařeže ze zbytků [{w, h, n}] co nejvíc dílů. Vrací {listy: [{w, h, kusy}] jen použité, dano: {id: kusů}, vse: vešlo se všechno?}.
      Počítá se jen to, co má na některém zbytku své místo. */
  function zeZbytku(polozky, zbytky, vPruhu) {
    const L = []; for (const z of zbytky || []) for (let i = 0; i < Math.min(z.n || 1, 200) && L.length < 400; i++) L.push({ w: z.w, h: z.h });
    const P0 = polozky.filter(q => !q.celkem && !q.panel && q.n > 0); if (!L.length || !P0.length) return { listy: [], dano: {}, vse: !P0.length };
    const tvar = new Map(); for (const q of P0) if (q.sab) {   // šablona se pokládá jako obdélník kolem ní, nastojato i naležato
      const s = vPruhu(q.sab, Infinity, 1, 0, q); if (!s) { tvar.set(q.id, []); continue; } const T = s.tvary[0], o = obal(T); tvar.set(q.id, [[o[2], o[3], T]].concat(q.pevny ? [] : [[o[3], o[2], T.map(([x, y]) => [o[3] - y, x])]]));
    }
    const plochaQ = q => (q.sab ? (tvar.get(q.id)[0] || [0, 0]).slice(0, 2).reduce((a, b) => a * b, 1) : q.a * q.b), delsi = q => (q.sab ? Math.max(...(tvar.get(q.id)[0] || [0, 0]).slice(0, 2)) : q.a), nah = nah0(77); let nej = null;
    for (let i = 0; i < 60; i++) {
      const K = new Map(P0.map(q => [q, (i % 2 ? plochaQ(q) : delsi(q)) * (i > 1 ? 1 + (i % 3 ? 0.4 : 1.2) * (nah() - 0.5) : 1)])), P = P0.slice().sort((a, b) => K.get(b) - K.get(a) || a.id - b.id), V = L.map((l, j) => ({ x: 0, y: 0, w: l.w, h: l.h, list: j, pruh: 0 })), G = [], dano = {}; let pl = 0, zbylo = 0;
      for (const q of P) { const T = q.sab ? tvar.get(q.id) : null, od = G.length, zb = napln(V, q, q.n, G, T ? T : polohy(q)); if (T) for (let j = od; j < G.length; j++) { const g = G[j]; g.tvar = (T.find(t => t[0] === g.w && t[1] === g.h) || T[0])[2]; } dano[q.id] = q.n - zb; pl += (q.n - zb) * plochaQ(q); zbylo += zb; }
      if (!nej || pl > nej.pl + E) nej = { pl, G, dano, zbylo }; if (!zbylo) break;
    }
    const kusy = L.map(() => []); for (const g of nej.G) kusy[g.list].push(...rozbal(g));
    return { listy: L.map((l, i) => ({ w: l.w, h: l.h, kusy: kusy[i] })).filter(l => l.kusy.length), dano: nej.dano, vse: !nej.zbylo };
  }
  const API = { usporne, zeZbytku, polohy }; if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.PATCH_REZANI = API;
})();
