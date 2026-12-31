/* ============================================================
   Reproboxy na míru – grafy (SVG). Logaritmická osa kmitočtu, společný kříž přes všechny grafy.
   REPRO_GRAFY.kresli(prvek, {osaY: [min, max], jednotka, rady: [{b: [[f, y]…], barva, cislo, nazev, tenka}], cary: [{y, popis}], body: [{f, y, barva}], f0, f1})
   REPRO_GRAFY.hezky(min, max) – zaokrouhlené meze osy a krok
   ============================================================ */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg', OKR = { l: 40, p: 14, n: 10, d: 22 };
  const T = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000], cis = (x) => String(+x.toFixed(2)).replace('.', document.documentElement.lang === 'en' ? '.' : ',');
  const el = (n, a, r) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (r) r.appendChild(e); return e; };
  function hezky(a, b, n = 5) { const h = Math.max(1e-9, b - a), z = Math.pow(10, Math.floor(Math.log10(h / n))), k = [1, 2, 5, 10].map((q) => q * z).find((q) => h / q <= n) || 10 * z; return { min: Math.floor(a / k + 1e-9) * k, max: Math.ceil(b / k - 1e-9) * k, krok: k }; }

  function kresli(box, g) {
    const W = Math.max(220, box.clientWidth), H = Math.max(140, box.clientHeight); box.textContent = '';
    const s = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': g.nazev || '' }, box), pw = W - OKR.l - OKR.p, ph = H - OKR.n - OKR.d;
    const lf0 = Math.log(g.f0), lf = Math.log(g.f1) - lf0, X = (f) => OKR.l + (Math.log(f) - lf0) / lf * pw, [y0, y1] = g.osaY, Y = (y) => OKR.n + (y1 - y) / (y1 - y0) * ph, id = 'orez' + Math.random().toString(36).slice(2, 8);
    el('rect', { x: OKR.l, y: OKR.n, width: pw, height: ph }, el('clipPath', { id }, s));
    const m = el('g', { class: 'mrizka' }, s);
    for (let d = 1; d < 1e5; d *= 10) for (let k = 1; k < 10; k++) { const f = d * k; if (f < g.f0 * 0.999 || f > g.f1 * 1.001) continue; el('line', { x1: X(f), x2: X(f), y1: OKR.n, y2: OKR.n + ph, class: T.includes(f) ? 'hl' : '' }, m); if (T.includes(f)) { const t = el('text', { x: X(f), y: H - 7, 'text-anchor': f >= g.f1 * 0.98 ? 'end' : 'middle', class: 'popis' }, s); t.textContent = f >= 1000 ? f / 1000 + 'k' : f; } }
    for (let y = y0; y <= y1 + 1e-9; y += g.krok) { el('line', { x1: OKR.l, x2: OKR.l + pw, y1: Y(y), y2: Y(y), class: Math.abs(y) < 1e-9 && y0 < 0 ? 'hl' : '' }, m); const t = el('text', { x: OKR.l - 5, y: Y(y) + 3.5, 'text-anchor': 'end', class: 'popis' }, s); t.textContent = cis(y); }
    const v = el('g', { 'clip-path': `url(#${id})` }, s);
    for (const c of g.cary || []) { el('line', { x1: OKR.l, x2: OKR.l + pw, y1: Y(c.y), y2: Y(c.y), class: 'mez' }, v); const t = el('text', { x: OKR.l + pw - 4, y: Y(c.y) - 4, 'text-anchor': 'end', class: 'mez-popis' }, v); t.textContent = c.popis; }
    const cesta = (b) => { let d = '', nova = true; for (const [f, y] of b) { if (!isFinite(y)) { nova = true; continue; } d += (nova ? 'M' : 'L') + X(f).toFixed(1) + ' ' + Math.max(-200, Math.min(H + 200, Y(y))).toFixed(1); nova = false; } return d; };
    for (const r of g.rady) el('path', { d: cesta(r.b), fill: 'none', stroke: r.barva, 'stroke-width': r.akt ? 2.6 : 1.8, 'stroke-linejoin': 'round', 'stroke-dasharray': r.carka || 'none', class: 'krivka' }, v);
    for (const b of g.body || []) el('circle', { cx: X(b.f), cy: Y(b.y), r: 4, fill: b.barva, class: 'bod' }, v);
    // číslo návrhu přímo u křivky (rozeznání i bez barev); hledá se místo, kde jsou křivky daleko od sebe
    if (g.rady.length > 1) g.rady.forEach((r) => {
      let nej = null; for (let i = 6; i < 40; i++) { const f = g.f0 * Math.pow(g.f1 / g.f0, i / 44), y = hodnota(r.b, f); if (!isFinite(y) || y > y1 || y < y0) continue; const o = Math.min(60, ...g.rady.filter((q) => q !== r).map((q) => { const z = hodnota(q.b, f); return isFinite(z) ? Math.abs(Y(z) - Y(y)) : 60; })) - Math.abs(i - 14) * 0.25 - ((g.body || []).some((q) => Math.hypot(X(q.f) - X(f), Y(q.y) - Y(y)) < 13) ? 40 : 0); if (!nej || o > nej.o) nej = { o, f, y }; }
      if (nej) { const k = el('g', { class: 'cislo' }, s); el('circle', { cx: X(nej.f), cy: Y(nej.y), r: 7.5, stroke: r.barva }, k); const t = el('text', { x: X(nej.f), y: Y(nej.y) + 3.4, 'text-anchor': 'middle' }, k); t.textContent = r.cislo; } });
    const kriz = el('g', { class: 'kriz', visibility: 'hidden' }, s), cara = el('line', { y1: OKR.n, y2: OKR.n + ph }, kriz), terce = g.rady.map((r) => el('circle', { r: 3.5, fill: r.barva }, kriz));
    box._graf = { g, kmitocet: (px) => Math.exp(lf0 + Math.max(0, Math.min(1, (px - OKR.l) / pw)) * lf), X, W,
      ukaz(f) { if (!f) { kriz.setAttribute('visibility', 'hidden'); return; } kriz.setAttribute('visibility', 'visible'); cara.setAttribute('x1', X(f)); cara.setAttribute('x2', X(f)); g.rady.forEach((r, i) => { const y = hodnota(r.b, f), je = isFinite(y) && y >= y0 && y <= y1; terce[i].setAttribute('visibility', je ? 'inherit' : 'hidden'); if (je) { terce[i].setAttribute('cx', X(f)); terce[i].setAttribute('cy', Y(y)); } }); } };
    return s;
  }
  /** Hodnota řady na kmitočtu f (lineárně v logaritmu). */
  function hodnota(b, f) { let a = 0, c = b.length - 1; if (!b.length || f < b[0][0] * 0.999 || f > b[c][0] * 1.001) return NaN; while (c - a > 1) { const m = (a + c) >> 1; if (b[m][0] > f) c = m; else a = m; } if (a === c) return b[a][1]; const t = Math.log(f / b[a][0]) / Math.log(b[c][0] / b[a][0]); return b[a][1] + (b[c][1] - b[a][1]) * Math.max(0, Math.min(1, t)); }
  window.REPRO_GRAFY = { kresli, hezky, hodnota, cis };
})();
