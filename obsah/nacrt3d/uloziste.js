/* Z náčrtu do 3D – IndexedDB webapp_nacrt3d: projekty {id, nazev, zmeneno, vykres, nahled, foto?}, data (vzory číslic, podklad rozdělané kresby). */
(function (N) {
  'use strict';
  const DB = 'webapp_nacrt3d';
  let db = null;
  const otevri = () => db || (db = new Promise((ok, ko) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('projekty', { keyPath: 'id' }); r.result.createObjectStore('data'); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); };
    r.onerror = () => ko(r.error);
  }).catch(e => { db = null; throw e; }));
  async function tx(sklad, rezim, f) {
    const d = await otevri();
    return new Promise((ok, ko) => { const t = d.transaction(sklad, rezim), r = f(t.objectStore(sklad)); t.oncomplete = () => ok(r && r.result); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error || new Error('zápis přerušen (plné úložiště?)')); });
  }
  N.DB = {
    projekty: async () => (await tx('projekty', 'readonly', s => s.getAll())).sort((a, b) => b.zmeneno - a.zmeneno),
    projekt: id => tx('projekty', 'readonly', s => s.get(id)),
    uloz: p => tx('projekty', 'readwrite', s => s.put(p)),
    smaz: id => tx('projekty', 'readwrite', s => s.delete(id)),
    cti: k => tx('data', 'readonly', s => s.get(k)),
    zapis: (k, v) => tx('data', 'readwrite', s => v == null ? s.delete(k) : s.put(v, k)),
  };
  // vzory ručně psaných číslic {znak: [mraky bodů]}
  N.vzory = {};
  N.vzoryNacteny = N.DB.cti('vzory').then(v => { if (v && typeof v === 'object') N.vzory = v; }).catch(() => {});
  N.ulozVzory = () => N.DB.zapis('vzory', N.vzory).catch(() => {});
})(N3D);
