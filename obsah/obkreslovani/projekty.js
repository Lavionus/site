/* Obkreslování kamerou – úložiště v IndexedDB: rozpracovaná předloha a pojmenované projekty.
   Databáze 'webapp_obkreslovani': store 'predlohy' (klíč 'posledni' = Blob, 'kroky' = postup kreslení), store 'projekty' (keyPath id). */
(function () {
  'use strict';
  let spojeni = null;

  function db() {
    if (spojeni) return spojeni;
    spojeni = new Promise((ok, chyba) => {
      const r = indexedDB.open('webapp_obkreslovani', 2);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('predlohy')) d.createObjectStore('predlohy');
        if (!d.objectStoreNames.contains('projekty')) d.createObjectStore('projekty', { keyPath: 'id' });
      };
      let zablokovano = false;
      r.onsuccess = () => {
        const d = r.result;
        if (zablokovano) { d.close(); return; }   // pozdě otevřené spojení po zablokování nepoužít
        d.onversionchange = () => { d.close(); spojeni = null; };   // jiná záložka chce novější verzi
        ok(d);
      };
      r.onerror = () => { spojeni = null; chyba(r.error); };
      r.onblocked = () => { zablokovano = true; spojeni = null; chyba(new Error('Databázi drží otevřenou jiná záložka.')); };
    });
    return spojeni;
  }

  async function operace(store, rezim, fn) {
    const d = await db();
    return new Promise((ok, chyba) => {
      const tx = d.transaction(store, rezim), r = fn(tx.objectStore(store));
      tx.oncomplete = () => ok(r && r.result);
      tx.onerror = () => chyba(tx.error);
      tx.onabort = () => chyba(tx.error || new Error('Zápis se nepovedl (plné úložiště?)'));
    });
  }

  const Projekty = {
    /** Rozpracovaná předloha (přežije obnovení stránky). */
    async posledni() { try { return await operace('predlohy', 'readonly', s => s.get('posledni')); } catch (e) { return null; } },
    async ulozPosledni(blob) { try { await operace('predlohy', 'readwrite', s => s.put(blob, 'posledni')); } catch (e) { /* plné úložiště – nevadí */ } },
    async smazPosledni() { try { await operace('predlohy', 'readwrite', s => s.delete('posledni')); } catch (e) { /* nic */ } },

    /** Postup kreslení po krocích k rozpracované předloze: { nazev, i, w, h, seznam: [{ nazev, svg }] } nebo null. */
    async kroky() { try { return await operace('predlohy', 'readonly', s => s.get('kroky')); } catch (e) { return null; } },
    async ulozKroky(k) { try { await operace('predlohy', 'readwrite', s => k ? s.put(k, 'kroky') : s.delete('kroky')); } catch (e) { /* nic */ } },

    async seznam() {
      const vse = await operace('projekty', 'readonly', s => s.getAll());
      return (vse || []).sort((a, b) => (b.upraveno || 0) - (a.upraveno || 0));
    },
    nacti: id => operace('projekty', 'readonly', s => s.get(id)),
    uloz: p => operace('projekty', 'readwrite', s => s.put(p)),
    smaz: id => operace('projekty', 'readwrite', s => s.delete(id)),
    noveId: () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),

    /** Blob → data URL (pro export do souboru). */
    naDataUrl: blob => new Promise((ok, chyba) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => chyba(r.error); r.readAsDataURL(blob); }),
    /** Data URL → Blob (pro import). */
    zDataUrl(url) {
      const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(url || '');
      if (!m) throw new Error('Soubor neobsahuje obrázek.');
      const data = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
      const pole = new Uint8Array(data.length);
      for (let i = 0; i < data.length; i++) pole[i] = data.charCodeAt(i);
      return new Blob([pole], { type: m[1] || 'application/octet-stream' });
    },
    /** Uloží Blob jako soubor. */
    stahni(blob, nazev) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = nazev;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    },
    /** Bezpečné jméno souboru z názvu. */
    jmenoSouboru(nazev, pripona) {
      const z = String(nazev || 'obkreslovani').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
      return (z || 'obkreslovani') + pripona;
    }
  };
  window.ObkresProjekty = Projekty;
})();
