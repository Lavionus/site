/* Kamenný pán – ukládání: hry v IndexedDB (automatická + 5 pozic + stav před útokem), nastavení a postup kampaní v localStorage. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DB = 'webapp_hra_hrad', KLIC = 'webapp_hra_hrad';
  const POZICE = ['auto', 'p1', 'p2', 'p3', 'p4', 'p5', 'predutokem'];

  function otevri() {
    return new Promise((ok, chyba) => {
      if (!G.indexedDB) return chyba(new Error('Prohlížeč neumí ukládat hry.'));
      const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('hry'); r.onsuccess = () => ok(r.result); r.onerror = () => chyba(new Error('Prohlížeč nedovolil uložit hru.'));
    });
  }
  async function op(rezim, fn) {
    const db = await otevri();
    return new Promise((ok, chyba) => { const t = db.transaction('hry', rezim), r = fn(t.objectStore('hry')); t.oncomplete = () => { db.close(); ok(r && r.result); }; t.onerror = t.onabort = () => { db.close(); chyba(new Error('Hru se nepodařilo uložit, nejspíš došlo místo.')); }; });
  }
  function popis(W) { const S = W.S; return { nazev: S.nazev, den: S.den, rok: S.rok, obdobi: S.obdobi, lidi: S.lide.length, ukol: S.kampan ? S.kampan.id : null, mapa: S.mapa, obtiznost: S.obtiznost, konec: !!S.konec, kdy: Date.now() }; }
  const uloz = (kam, W) => { const z = { ...popis(W), data: H.Hra.uloz(W) }; return op('readwrite', s => s.put(z, kam)); };
  const nacti = async kam => { const z = await op('readonly', s => s.get(kam)); return z ? H.Hra.nacti(z.data) : null; };
  const smaz = kam => op('readwrite', s => s.delete(kam));
  async function seznam() { const v = {}; try { const db = await otevri(); await new Promise((ok, chyba) => { const t = db.transaction('hry', 'readonly'), s = t.objectStore('hry'); for (const p of POZICE) { const r = s.get(p); r.onsuccess = () => { if (r.result) { const { data, ...z } = r.result; v[p] = z; } }; } t.oncomplete = () => { db.close(); ok(); }; t.onerror = () => { db.close(); chyba(t.error); }; }); } catch (e) { v.chyba = e.message; } return v; }

  function cti() { try { return JSON.parse(localStorage.getItem(KLIC)) || {}; } catch (e) { return {}; } }
  function zapis(o) { try { localStorage.setItem(KLIC, JSON.stringify({ ...cti(), ...o })); } catch (e) { /* bez úložiště hra běží dál, jen si nic nepamatuje */ } }

  function doSouboru(W) {
    const S = W.S, b = new Blob([JSON.stringify({ hra: 'Kamenný pán', verze: H.DATA.VERZE, stav: JSON.parse(H.Hra.uloz(W)) })], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = `hrad-${(S.nazev || 'hra').normalize('NFD').replace(/[^\w ]/g, '').trim().replace(/ +/g, '-').toLowerCase() || 'hra'}-den-${Math.floor(S.den) + 1}.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function zeSouboru(f) { let o; try { o = JSON.parse(await f.text()); } catch (e) { throw new Error('Soubor nejde přečíst, není to uložená hra.'); } return H.Hra.nacti(o && o.stav ? o.stav : o); }

  H.Ulozeni = { POZICE, uloz, nacti, smaz, seznam, cti, zapis, doSouboru, zeSouboru };
})(typeof window !== 'undefined' ? window : globalThis);
