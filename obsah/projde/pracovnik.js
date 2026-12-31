/* Projde to? – výpočet mimo hlavní vlákno. Zpráva { id, druh: 'cesta' | 'nejvetsi', … } → průběh a výsledek. */
importScripts('jadro.js');
onmessage = e => {
  const u = e.data; let cas = 0; const hlas = (q, x) => { const n = Date.now(); if (n - cas > 120) { cas = n; postMessage({ id: u.id, prubeh: q, x }); } };
  try { postMessage({ id: u.id, vysledek: u.druh === 'nejvetsi' ? PROJDE.nejvetsi(u.vec, u.cesta, u.klic, hlas) : PROJDE.spocitej(u.vec, u.z, { hlas }) }); } catch (x) { postMessage({ id: u.id, chyba: String(x && x.message || x) }); }
};
