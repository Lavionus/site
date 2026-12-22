/* papir2d/obrazek.js – obrázek od uživatele: načíst (soubor, schránka, přetažení), zmenšit, uložit do IndexedDB (webapp_papir2d) pod klíčem stránky.
   const O = PAPIR_OBRAZEK({klic, max: 1600, zmena: (platno|null) => …}); O.otevri(), O.nacti(soubor), O.smaz(), O.platno, O.data (JPEG/PNG data URL) */
window.PAPIR_OBRAZEK = function (cfg) {
  'use strict';
  const O = { platno: null, data: '' }, max = cfg.max || 1600;
  const db = () => new Promise((ok, ne) => { const r = indexedDB.open('webapp_papir2d', 1); r.onupgradeneeded = () => r.result.createObjectStore('obrazky'); r.onsuccess = () => ok(r.result); r.onerror = () => ne(r.error); });
  const akce = async (rezim, f) => { const d = await db(); try { return await new Promise((ok, ne) => { const r = f(d.transaction('obrazky', rezim).objectStore('obrazky')); r.onsuccess = () => ok(r.result); r.onerror = () => ne(r.error); }); } finally { d.close(); } };
  async function zUrl(url) { const i = new Image(); i.src = url; await i.decode(); const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); c.getContext('2d', { willReadFrequently: true }).drawImage(i, 0, 0, c.width, c.height); return c; }
  O.nastav = async (c, ulozit = true) => { O.platno = c; O.data = c ? c.toDataURL(cfg.png ? 'image/png' : 'image/jpeg', 0.9) : ''; cfg.zmena(c); if (ulozit) try { await akce('readwrite', s => (c ? s.put(O.data, cfg.klic) : s.delete(cfg.klic))); } catch (e) { console.warn('obrázek se neuložil', e); } };
  O.nacti = async f => { if (!f || !/^image\//.test(f.type)) { window.Dialog.chyba('Tohle není obrázek.'); return; } const u = URL.createObjectURL(f); try { await O.nastav(await zUrl(u)); } catch (e) { window.Dialog.chyba('Obrázek se nepodařilo načíst. Zkuste JPG nebo PNG.'); } finally { URL.revokeObjectURL(u); } };
  O.smaz = () => O.nastav(null);
  const vst = document.createElement('input'); vst.type = 'file'; vst.accept = 'image/*'; vst.className = 'skryty'; vst.id = 'souborObrazek'; document.body.appendChild(vst); vst.addEventListener('change', () => { if (vst.files[0]) O.nacti(vst.files[0]); vst.value = ''; });
  O.otevri = () => vst.click();
  document.addEventListener('dragover', e => { if ([...(e.dataTransfer || {}).types || []].includes('Files')) e.preventDefault(); });
  document.addEventListener('drop', e => { const f = e.dataTransfer && [...e.dataTransfer.files].find(x => /^image\//.test(x.type)); if (f) { e.preventDefault(); O.nacti(f); } });
  document.addEventListener('paste', e => { const f = e.clipboardData && [...e.clipboardData.files].find(x => /^image\//.test(x.type)); if (f) O.nacti(f); });
  O.obnov = async () => { try { const d = await akce('readonly', s => s.get(cfg.klic)); if (d && !O.platno) await O.nastav(await zUrl(d), false); } catch (e) { console.warn('obrázek nejde obnovit', e); } };
  return O;
};
