/* Mostní dílna – worker hledání lepšího mostu: { most, volby } → zprávy { prubeh } a nakonec { vysledek } */
importScripts('jadro.js', 'optimal.js');
onmessage = e => {
  let ted = 0;
  try { const v = MOSTY_OPTIMAL.najdi(e.data.most, e.data.volby, p => { const t = performance.now(); if (t - ted > 120) { ted = t; postMessage({ prubeh: p }); } }); delete v.zkouska; postMessage({ vysledek: v }); }
  catch (x) { postMessage({ chyba: String(x && x.message || x) }); }
};
