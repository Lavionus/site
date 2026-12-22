/* papir2d/pismo.js – obrysy textu v mm přes opentype (v node se font předá hotový).
   PAPIR_PISMO.obrys(font, text, vyska) → {znaky: [{z, O}], sirka}: O = prstence s osou y dolů, účaří v y = 0, výška verzálky = vyska; x od 0
   PAPIR_PISMO.nacti(id) → Promise<font> (fonty/fonty.js + lib/opentype.min.js) */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, Q = uzel ? require('./plochy.js') : window.PLOCHY;
  function kontury(cesta) {
    const V = []; let r = null, x = 0, y = 0;
    for (const c of cesta.commands) {
      if (c.type === 'M') { r = [[c.x, c.y]]; V.push(r); } else if (c.type === 'L') r.push([c.x, c.y]);
      else if (c.type === 'Q') for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; r.push([u * u * x + 2 * u * t * c.x1 + t * t * c.x, u * u * y + 2 * u * t * c.y1 + t * t * c.y]); }
      else if (c.type === 'C') for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t; r.push([u * u * u * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x, u * u * u * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y]); }
      if (c.type !== 'Z') { x = c.x; y = c.y; }
    }
    return V.filter(q => q.length > 2);
  }
  const verzalka = f => { const g = f.charToGlyph('H').getBoundingBox(); return (g.y2 || f.ascender * 0.7) / f.unitsPerEm; };
  function obrys(f, text, vyska, prostrk = 0) {
    const vel = vyska / verzalka(f), znaky = []; let x = 0;
    const Z = Array.from(text), G = Z.map(z => f.charToGlyph(z));
    G.forEach((g, i) => { const O = kontury(g.getPath(x, 0, vel)); if (O.length) znaky.push({ z: Z[i], O: Q.kusy(O).flatMap(k => [k.obrys, ...k.diry]) }); x += g.advanceWidth / f.unitsPerEm * vel + prostrk; if (G[i + 1]) x += f.getKerningValue(g, G[i + 1]) / f.unitsPerEm * vel; });
    return { znaky, sirka: x - prostrk };
  }
  /* global FONTY */
  const API = { obrys, verzalka, kontury };
  if (uzel) { module.exports = API; return; }
  const mam = {};
  API.nacti = id => mam[id] || (mam[id] = (async () => { if (!window.opentype) await window.G3D.nactiSkript('lib/opentype.min.js'); return FONTY.opentype(id); })().catch(e => { delete mam[id]; throw e; }));
  window.PAPIR_PISMO = API;
})();
