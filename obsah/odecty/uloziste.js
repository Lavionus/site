/* ============================================================
   odecty/uloziste.js – fotky měřidel v IndexedDB (localStorage
   má 5 MB na celý web). Databáze webapp_odecty, store „fotky“,
   klíč = ID fotky, hodnota = Blob JPEG. V záznamu odečtu je jen ID.
   window.ODECTY_FOTKY: uloz(id, blob), nacti(id), smaz(id), klice(), vymaz(),
   zmensi(soubor) → Blob, naDataUrl(blob), zDataUrl(url) → Blob
   ============================================================ */
(function () {
  'use strict';
  const DB = 'webapp_odecty', STORE = 'fotky';
  let db = null;
  const otevreni = new Promise(ok => {
    let req;
    try { req = indexedDB.open(DB, 1); } catch (e) { return ok(null); }
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => { db = req.result; ok(db); };
    req.onerror = () => ok(null);
    req.onblocked = () => ok(null);
  });
  function tx(rezim, fn) {
    return otevreni.then(d => {
      if (!d) throw new Error('IndexedDB není dostupná');
      return new Promise((ok, chyba) => {
        const t = d.transaction(STORE, rezim);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = () => ok(req && req.result);
        t.onerror = t.onabort = () => chyba(t.error || new Error('Zápis do IndexedDB selhal'));
      });
    });
  }
  /* Zmenšení na max. 1280 px delší strany, JPEG ~0,82 */
  async function zmensi(soubor, max) {
    max = max || 1280;
    let zdroj;
    try { zdroj = await createImageBitmap(soubor, { imageOrientation: 'from-image' }); }
    catch (e) {
      zdroj = await new Promise((ok, chyba) => {
        const img = new Image();
        img.onload = () => ok(img); img.onerror = () => chyba(new Error('Obrázek nejde načíst'));
        img.src = URL.createObjectURL(soubor);
      });
    }
    const w = zdroj.width || zdroj.naturalWidth, h = zdroj.height || zdroj.naturalHeight;
    const k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(zdroj, 0, 0, c.width, c.height);
    if (zdroj.close) zdroj.close();
    return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
  }
  function naDataUrl(blob) {
    return new Promise((ok, chyba) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = chyba; r.readAsDataURL(blob); });
  }
  function zDataUrl(url) {
    const [hl, b64] = String(url).split(',');
    const typ = (/data:([^;]+)/.exec(hl) || [])[1] || 'image/jpeg';
    const bin = atob(b64 || '');
    const pole = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) pole[i] = bin.charCodeAt(i);
    return new Blob([pole], { type: typ });
  }
  window.ODECTY_FOTKY = {
    dostupne: () => otevreni.then(d => !!d),
    uloz: (id, blob) => tx('readwrite', s => s.put(blob, id)),
    nacti: id => tx('readonly', s => s.get(id)),
    smaz: id => tx('readwrite', s => s.delete(id)),
    klice: () => tx('readonly', s => s.getAllKeys()),
    vymaz: () => tx('readwrite', s => s.clear()),
    zmensi, naDataUrl, zDataUrl,
  };
})();
