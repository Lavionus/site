/* Sliceform – výpočet ve workeru (velké modely nezdrží stránku).
   Zprávy: {typ: 'model', id, zdroj, data?, jmeno?} → {typ: 'model', id, info} (ukázka nebo načtený STL/OBJ),
           {typ: 'vypocet', id, p} → {typ: 'vysledek', id, v, sit} / {typ: 'chyba', id, text}. */
/* global SLF, SLF_MODELY */
importScripts('../lib/clipper.min.js', '../papercraft/jadro.js', 'geometrie.js', 'modely.js', 'rozmisteni.js', 'jadro.js');
let zaklad = null, klicModelu = '', pripraveny = null, klicPripravy = '';
self.onmessage = e => {
  const z = e.data;
  try {
    if (z.typ === 'model') {
      const t0 = Date.now();
      zaklad = z.zdroj === 'soubor' ? SLF_MODELY.nactiSoubor(z.data, z.jmeno) : SLF_MODELY.ukazka(z.zdroj);
      klicModelu = z.zdroj + ':' + (z.jmeno || '') + ':' + Date.now(); klicPripravy = '';
      const info = SLF_MODELY.rozborSite(zaklad);
      self.postMessage({ typ: 'model', id: z.id, info: Object.assign(info, { nazev: zaklad.nazev, otoceno: zaklad.otoceno || 0, ms: Date.now() - t0 }) });
      return;
    }
    if (z.typ === 'vypocet') {
      if (!zaklad) throw new Error('Model není načtený.');
      const m = z.p.model, kl = klicModelu + JSON.stringify([m.velikost, m.rozmer, m.rotX, m.rotY, m.rotZ]);
      const nova = kl !== klicPripravy;
      if (nova) { pripraveny = SLF_MODELY.priprav(zaklad, m); klicPripravy = kl; }
      const v = SLF.vypocet(pripraveny, z.p);
      self.postMessage({ typ: 'vysledek', id: z.id, v, sit: nova ? { poz: pripraveny.poz, idx: pripraveny.idx, box: pripraveny.box, objem: SLF_MODELY.objem(pripraveny) } : null });
    }
  } catch (err) {
    self.postMessage({ typ: 'chyba', id: z.id, text: String(err && err.message || err) });
  }
};
