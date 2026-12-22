/* voronoi_stl/worker.js – výpočet voronoi sítě mimo hlavní vlákno.
   Dovnitř {id, klicModelu, poz?, q} (poz jen při změně modelu), ven {id, postup, text} | {id, r} | {id, chyba}. */
/* global importScripts, VOROP */
importScripts('pole.js');
const lib = new URL('../lib/manifold/', self.location.href).href;
self.MANIFOLD_URL = lib + 'manifold.klasicky.js';
importScripts(self.MANIFOLD_URL);
let slib = null, P = null, klic = null, pamet = {};
const jadro = () => (slib = slib || self.ManifoldModule({ locateFile: f => lib + f }).then(w => { w.setup(); return w; }));
self.onmessage = async e => {
  const { id, klicModelu, poz, q } = e.data;
  try {
    if (poz) { P = poz; klic = klicModelu; pamet = {}; }
    if (klic !== klicModelu) throw new Error('Model se do výpočtu nepředal.');
    const postup = (podil, text) => self.postMessage({ id, postup: podil, text });
    let r;
    try { r = VOROP.postav(await jadro(), P, q, { pamet, postup }); }
    catch (x) {   // pád WebAssembly bývá vázaný na přesný krok sítě → jednou zkusit s čerstvým modulem a jiným krokem
      if (!/out of bounds|unreachable/i.test(String(x && x.message))) throw x;
      slib = null; pamet = {};
      r = VOROP.postav(await jadro(), P, Object.assign({}, q, { krok: 1.13 }), { pamet, postup });
    }
    self.postMessage({ id, r }, [r.poz.buffer, r.idx.buffer]);
  } catch (x) {
    const t = String(x && x.message || x);
    pamet = {};
    if (/memory|unreachable|out of bounds/i.test(t)) slib = null;   // spadlý modul zahodit, příště nový
    self.postMessage({ id, chyba: /memory|alloc|unreachable|out of bounds|Array buffer/i.test(t) ? 'Na výpočet nestačila paměť – zapněte běžnou kvalitu sítě nebo zmenšete model.' : t });
  }
};
