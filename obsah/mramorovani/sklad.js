/* ============================================================
   mramorovani/sklad.js – ukládání v prohlížeči: rozpracovaný papír a Moje papíry
   Malý rozpracovaný papír leží v localStorage (tak jako dřív), velký v IndexedDB vedle galerie.
   window.MRAMOR_SKLAD
   ============================================================ */
(function () {
  'use strict';
  const KLIC = 'webapp_mramorovani', ROZ = '_rozpracovany', NEJ_LS = 400e3;
  const db = () => new Promise((ok, zle) => { const r = indexedDB.open(KLIC, 1); r.onupgradeneeded = () => r.result.createObjectStore('papiry', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => zle(r.error); r.onblocked = () => zle(new Error('blocked')); });
  async function uloziste(rez, fn) { const d = await db(); try { return await new Promise((ok, zle) => { const t = d.transaction('papiry', rez); let v; t.oncomplete = () => ok(v && v.result); t.onerror = t.onabort = () => zle(t.error || (v && v.error) || new Error('abort')); try { v = fn(t.objectStore('papiry')); } catch (e) { try { t.abort(); } catch (x) { /* už skončila */ } zle(e); } }); } finally { d.close(); } }
  const plno = e => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);

  const vse = async () => (await uloziste('readonly', s => s.getAll())).filter(z => z && z.id !== ROZ && z.projekt && typeof z.projekt === 'object').map(z => { z.nazev = String(z.nazev || (typeof z.projekt.nazev === 'string' && z.projekt.nazev) || 'Můj papír'); z.cas = +z.cas || 0; if (z.sada && typeof z.sada !== 'string') delete z.sada; for (const k of ['paleta', 'kroky']) z.projekt[k] = (Array.isArray(z.projekt[k]) ? z.projekt[k] : []).filter(b => b && typeof b === 'object'); return z; });
  const zapis = z => uloziste('readwrite', s => s.put(z)), zapisVse = p => uloziste('readwrite', s => { let r; for (const z of p) r = s.put(z); return r; }), smaz = ids => uloziste('readwrite', s => { let r; for (const i of [].concat(ids)) r = s.delete(i); return r; });

  /* rozpracovaný papír: řetězec JSON {p, nast}; vrací true, když se někam uložil */
  let vIdb = false, znamy = null; const okno = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);      // znamy = co v localStorage naposled nechalo nebo četlo tohle okno
  const cteni = () => { try { return localStorage.getItem(KLIC); } catch (e) { return null; } }, velkyText = () => uloziste('readonly', s => s.get(ROZ)).then(z => (z && z.text ? JSON.parse(z.text) : null));
  /* cizi(záznam) dostane papír, který mezitím uložilo jiné okno a tenhle zápis by ho přepsal */
  async function ulozRoz(stav, cizi) {
    const text = JSON.stringify(Object.assign({}, stav, { okno })), bylo = cteni(); let jiny = null;
    if (cizi && bylo && bylo !== znamy) try { const c = JSON.parse(bylo); if (c && c.okno && c.okno !== okno && (c.p || c.velky)) jiny = c; } catch (e) { /* vadný zápis */ }
    if (jiny && jiny.velky) { try { jiny = Object.assign({ okno: jiny.okno }, await velkyText()); } catch (e) { jiny = null; } }
    try { return await zapisRoz(stav, text); } finally { znamy = cteni(); if (jiny && jiny.p) cizi(jiny); }
  }
  async function zapisRoz(stav, text) {
    let e1 = null;
    if (text.length < NEJ_LS) { try { localStorage.setItem(KLIC, text); if (vIdb) { vIdb = false; smaz(ROZ).catch(() => {}); } return true; } catch (e) { e1 = e; } }
    try { await zapis({ id: ROZ, cas: Date.now(), text }); vIdb = true; try { localStorage.setItem(KLIC, JSON.stringify({ velky: true, nast: stav.nast, okno })); } catch (e) { try { localStorage.removeItem(KLIC); } catch (x) { /* zakázané */ } } return true; } catch (e) { console.warn(e, e1); return false; }
  }
  /* hned = záznam z localStorage; velký papír (nebo žádný záznam kvůli plnému localStorage) dodá IndexedDB */
  function nactiRoz() { let d = null, ls = null; try { znamy = ls = localStorage.getItem(KLIC); d = JSON.parse(ls); } catch (e) { /* poškozený nebo zakázaný */ } return d && d.p ? { d } : { d, dal: uloziste('readonly', s => s.get(ROZ)).then(z => { if (!z || !z.text) return null; vIdb = true; return JSON.parse(z.text); }).catch(() => null) }; }
  async function misto() { try { const e = await navigator.storage.estimate(); return { pouzito: e.usage, celkem: e.quota }; } catch (e) { return null; } }

  window.MRAMOR_SKLAD = { KLIC, vse, zapis, zapisVse, smaz, plno, ulozRoz, nactiRoz, misto };
})();
