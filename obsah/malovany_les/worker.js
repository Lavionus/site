/* Malovaný les – malování mimo stránku. Zpráva { typ:'maluj', id, stav, delsi, detail, prubeh } → průběh a hotový ImageBitmap,
   s blob:'image/png' rovnou hotový soubor, s tisk: plán (LES.tiskPlan) pole souborů po dílech. snimky = nejkratší odstup mezisnímků v ms.
   Novější 'maluj' nebo 'zrus' rozdělanou práci opustí. */
importScripts('jadro.js', 'malba.js', 'zivot.js', 'trava.js', 'prvky.js', 'technika.js', 'dilo.js', 'dalsi.js', 'tisk.js');
let platne = 0;
const tik = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
onmessage = async e => {
  const m = e.data; platne = m.id;
  if (m.typ !== 'maluj') return;
  try {
    if (m.stav.malba.podpis) { await LES.pismoPodpisu('../fonty/MarckScript-Regular.ttf'); if (platne !== m.id) return; }
    const [w, h] = m.tisk ? [m.tisk.w, m.tisk.h] : LES.pixely(m.stav, m.delsi), c = new OffscreenCanvas(w, h), odstup = m.snimky ?? 220;
    let cas = performance.now(), snim = cas, podil = 0;
    const veci = [];      // kde co v obraze stojí, pro ruční rozmisťování
    for (const u of LES.maluj(c, m.stav, { detail: m.detail, film: m.snimky === 0, veci })) {
      podil = u.podil || podil;
      const ted = performance.now();
      if (m.prubeh && u.snimek && w * h < 4e6 && ted - snim > odstup) { const b = await createImageBitmap(c); snim = ted; if (platne !== m.id) return; postMessage({ typ: 'snimek', id: m.id, bitmapa: b, faze: u.faze }, [b]); }
      if (ted - cas > 40) { if (m.prubeh) postMessage({ typ: 'prubeh', id: m.id, podil, faze: u.faze }); await tik(); if (platne !== m.id) return; cas = performance.now(); }
    }
    if (m.tisk) {
      const bloby = []; for (const k of m.tisk.kusy) { const d = LES.vyrizni(c, k, h, m.tisk.b), b = await d.convertToBlob({ type: m.blob, quality: m.kvalita }); if (platne !== m.id) return; bloby.push(new Blob([LES.sDpi(new Uint8Array(await b.arrayBuffer()), m.tisk.dpi)], { type: b.type })); }
      return postMessage({ typ: 'hotovo', id: m.id, bloby, w, h });
    }
    if (m.blob) { const blob = await c.convertToBlob({ type: m.blob, quality: m.kvalita }); return postMessage({ typ: 'hotovo', id: m.id, blob, w, h }); }
    const b = c.transferToImageBitmap(); postMessage({ typ: 'hotovo', id: m.id, bitmapa: b, w, h, veci }, [b]);
  } catch (x) { postMessage({ typ: 'chyba', id: m.id, zprava: String(x && x.message || x) }); }
};
