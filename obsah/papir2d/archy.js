/* papir2d/archy.js – rozložení obdélníkových obalů dílů na archy (největší volné obdélníky, „nejkratší zbytek“). Bez DOM, i v node.
   ARCHY.rozloz([{w, h, …}], {w, h, okraj, mezera, otacet: true, naddel?}) → {archy: [[{i, x, y, otoc}]], nevejde: [i]}; otoc = otočit o 90° (díl pak zabere h × w) */
(function () {
  'use strict';
  function rozloz(kusy, o) {
    const m = o.mezera == null ? 4 : o.mezera, ok = o.okraj == null ? 8 : o.okraj, W = o.w - 2 * ok + m, H = o.h - 2 * ok + m, archy = [], nevejde = [];
    const rada = kusy.map((k, i) => ({ i, w: k.w + m, h: k.h + m })).sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);
    for (const k of rada) {
      const moz = [[k.w, k.h, false]].concat(o.otacet === false ? [] : [[k.h, k.w, true]]).filter(q => q[0] <= W + 1e-6 && q[1] <= H + 1e-6); if (!moz.length) { nevejde.push(k.i); continue; }
      let nej = null;
      const zkus = a => { for (const v of a.volne) for (const [w, h, t] of moz) if (w <= v[2] + 1e-6 && h <= v[3] + 1e-6) { const s = Math.min(v[2] - w, v[3] - h) * 1000 + v[1] + v[0] * 0.01; if (!nej || s < nej.s) nej = { a, s, x: v[0], y: v[1], w, h, t }; } };
      for (const a of archy) { zkus(a); if (nej) break; }
      if (!nej) { const a = { volne: [[0, 0, W, H]], dily: [] }; archy.push(a); zkus(a); }
      const { a, x, y, w, h, t } = nej; a.dily.push({ i: k.i, x: x + ok, y: y + ok, otoc: t });
      const N = []; for (const v of a.volne) { if (x >= v[0] + v[2] - 1e-6 || x + w <= v[0] + 1e-6 || y >= v[1] + v[3] - 1e-6 || y + h <= v[1] + 1e-6) { N.push(v); continue; } if (x > v[0]) N.push([v[0], v[1], x - v[0], v[3]]); if (x + w < v[0] + v[2]) N.push([x + w, v[1], v[0] + v[2] - x - w, v[3]]); if (y > v[1]) N.push([v[0], v[1], v[2], y - v[1]]); if (y + h < v[1] + v[3]) N.push([v[0], y + h, v[2], v[1] + v[3] - y - h]); }
      a.volne = N.filter((v, i) => v[2] > 2 && v[3] > 2 && !N.some((u, j) => j !== i && v[0] >= u[0] - 1e-6 && v[1] >= u[1] - 1e-6 && v[0] + v[2] <= u[0] + u[2] + 1e-6 && v[1] + v[3] <= u[1] + u[3] + 1e-6 && (j < i || v[2] * v[3] < u[2] * u[3] - 1e-6)));
    }
    return { archy: archy.map(a => a.dily), nevejde };
  }
  const API = { rozloz };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.ARCHY = API;
})();
