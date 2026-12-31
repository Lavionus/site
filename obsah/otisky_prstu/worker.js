/* Otisky prstů – výpočty mimo hlavní vlákno. Zpráva {id, co, z} → {id, krok} (průběh) a {id, v} nebo {id, chyba}. */
'use strict';
importScripts('filtr.js', 'jadro.js', 'poskozeni.js', 'stopa.js', 'cviceni.js', 'karta.js');
self.onmessage = e => {
  const { id, co, z } = e.data;
  try {
    let v;
    if (co === 'otisk') { const F = OTISKY_CVICENI.predloha(z.predloha); v = OTISKY_STOPA.otisk(F, z.otisk); v.vsech = F.markanty.length; v.zaklad = F.zaklad; }
    else if (co === 'porStopa' || co === 'porPokus' || co === 'porZaklad') v = co === 'porPokus' ? OTISKY_CVICENI.porPokus(z.k, z.n) : OTISKY_CVICENI[co](z);
    else if (co === 'kartaStopa') v = OTISKY_KARTA.stopa(z); else if (co === 'kartaOtisk') v = OTISKY_KARTA.otisk(z.p, z.i);
    else if (co === 'ukazka') v = OTISKY_CVICENI.ukazka(z.druh);
    else v = OTISKY_CVICENI.zadani[co]({ ...z, krok: krok => self.postMessage({ id, krok }) });
    const buf = new Set(), sber = O => { if (O && O.data && O.data.buffer) buf.add(O.data.buffer); };
    if (v) { sber(v); sber(v.otisk); sber(v.stopa); (v.kandidati || []).forEach(k => sber(k.otisk)); }
    self.postMessage({ id, v }, [...buf]);
  } catch (ch) { self.postMessage({ id, chyba: String(ch && ch.stack || ch) }); }
};
