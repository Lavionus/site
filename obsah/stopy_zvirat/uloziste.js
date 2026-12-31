/* ============================================================
   stopy_zvirat/uloziste.js – deník nálezů v IndexedDB (záznamy i s fotkami)
   window.STOPY_ULOZISTE: vse(), pis(záznam), smaz(id), druh ('indexeddb' | 'localstorage')
   Kde IndexedDB nejde (některá soukromá okna), ukládá se do localStorage.
   ============================================================ */
(function () {
  'use strict';
  const DB = 'webapp_stopy_zvirat_db', STORE = 'nalezy', LS = 'webapp_stopy_zvirat_denik';
  const otevreni = new Promise(ok => {
    let q; try { q = indexedDB.open(DB, 1); } catch (e) { return ok(null); }
    q.onupgradeneeded = () => q.result.createObjectStore(STORE, { keyPath: 'id' });
    q.onsuccess = () => ok(q.result); q.onerror = q.onblocked = () => ok(null);
  });
  const tr = (db, rezim, f) => new Promise((ok, chyba) => { const t = db.transaction(STORE, rezim), q = f(t.objectStore(STORE)); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => chyba(t.error || new Error('Zápis selhal')); });
  const ls = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch (e) { return []; } };
  const API = {
    druh: 'indexeddb',
    async vse() { const db = await otevreni; return db ? tr(db, 'readonly', s => s.getAll()) : ls(); },
    async pis(z) { const db = await otevreni; if (db) return tr(db, 'readwrite', s => s.put(z)); localStorage.setItem(LS, JSON.stringify(ls().filter(x => x.id !== z.id).concat(z))); },
    async smaz(id) { const db = await otevreni; if (db) return tr(db, 'readwrite', s => s.delete(id)); localStorage.setItem(LS, JSON.stringify(ls().filter(x => x.id !== id))); },
  };
  otevreni.then(d => { if (!d) API.druh = 'localstorage'; });
  window.STOPY_ULOZISTE = API;
})();
