/* Modelář 3D – výpočetní worker: booleany skupin přes manifold-3d.
   Zpráva {id, typ: 'skupina', uzel, zdroje} → {id, ok, pozice, normaly, barvy,
   trojuhelniku, objem} (pole se předávají bez kopírování), při chybě
   {id, ok: false, chyba}. typ 'sit' vrátí indexovanou síť pro export
   {poz, idx, barvyTroj, paleta, objem}; typ 'barvy' vrátí {casti: [{barva, poz, idx, objem}]}
   (barevná skupina rozdělená na uzavřená tělesa podle barev). zdroje = geometrie importovaných
   modelů, které worker ještě nemá (pamatuje si je v MDL.zdroje). typ 'vykres'
   {site, volby} vrátí {vykres} (jadro/vykres.js). Mezipaměť výsledků je v jadro/booleany.js.
   Manifold je v klasické podobě (lib/manifold/manifold.klasicky.js), takže
   ho načte importScripts i v prohlížečích bez import() ve workeru.
   Z file:// ho stránka spouští přes Blob (M.novyWorker ve vypocty.js) a .wasm se bere z base64. */
/* global importScripts, MDL */
importScripts('../lib/three.0.160.0.min.js', 'spolecne.js', 'jadro/sit.js', 'jadro/tvary.js',
  'jadro/model.js', 'jadro/skica.js', 'jadro/vazby.js', 'jadro/tazeni.js', 'jadro/dily.js', 'jadro/spoje.js', 'jadro/kapsy.js', 'jadro/drzak.js', 'jadro/naSiti.js', 'jadro/tvar.js', 'jadro/booleany.js', 'jadro/vykres.js', 'jadro/zjednoduseni.js', '../lib/manifold/manifold.klasicky.js');

let B = null, chybaStartu = null;
const pripraveno = (async () => {
  const zde = self.MDL_ZAKLAD || self.location.href;             // otevřeno z disku: worker je Blob, adresu dostal od stránky
  self.MANIFOLD_URL = new URL('../lib/manifold/manifold.klasicky.js', zde).href;
  let nacteni = { locateFile: f => new URL('../lib/manifold/' + f, zde).href };
  if (self.MDL_ZAKLAD) { importScripts('../lib/manifold/manifold.wasm.js'); nacteni = { wasmBinary: MDL.zBase64(self.MANIFOLD_WASM_B64) }; delete self.MANIFOLD_WASM_B64; }
  const w = await self.ManifoldModule(nacteni);
  w.setup();
  B = MDL.vytvorBooleany(w, 64);
})().catch(e => { chybaStartu = String(e && e.message || e); });

self.onmessage = async e => {
  const { id, typ, uzel, zdroje } = e.data;
  if (typ === 'zapomen') { for (const k of e.data.ids || []) MDL.zdroje.delete(k); return; }   // odvozené sítě, které už nikdo nepotřebuje
  if (typ === 'zjednodus') {
    // zjednodušení importované sítě (QEM) – bez manifoldu, s hlášením průběhu
    try {
      const r = MDL.zjednodusSit(e.data.sit, Object.assign({}, e.data.volby, { prubeh: p => self.postMessage({ id, prubeh: p }) }));
      self.postMessage({ id, ok: true, vysledek: r }, [r.poz.buffer, r.idx.buffer]);
    } catch (err) { self.postMessage({ id, ok: false, chyba: String(err && err.message || err) }); }
    return;
  }
  if (typ === 'vykres') {
    // technický výkres ze světových sítí (u závitů trvá i sekundy, proto mimo hlavní vlákno)
    try { self.postMessage({ id, ok: true, vykres: MDL.vykres(e.data.site, e.data.volby) }); }
    catch (err) { self.postMessage({ id, ok: false, chyba: String(err && err.message || err) }); }
    return;
  }
  try {
    await pripraveno;
    // manifold se nenačetl (WASM nejde stáhnout): hlavní vlákno přepne na výpočet u sebe
    if (chybaStartu) { self.postMessage({ id, ok: false, start: true, chyba: chybaStartu }); return; }
    if (zdroje) for (const [k, z] of Object.entries(zdroje)) MDL.zdroje.set(k, z);
    // odlehčení tvaru počítá i přes deset sekund: hlásit postup
    MDL.prubehTvaru = p => self.postMessage({ id, prubeh: p });
    if (typ === 'sit') {
      const r = B.vysledekSkupiny(uzel);
      self.postMessage({ id, ok: true, poz: r.sit.poz, idx: r.sit.idx, barvyTroj: r.barvyTroj, paleta: r.paleta, objem: r.objem, odhad: r.odhad },
        [r.sit.poz.buffer, r.sit.idx.buffer, r.barvyTroj.buffer]);
      return;
    }
    if (typ === 'barvy') {
      const casti = B.vysledekPodleBarev(uzel).map(c => ({ barva: c.barva, poz: c.sit.poz, idx: c.sit.idx, objem: c.objem }));
      self.postMessage({ id, ok: true, casti }, casti.flatMap(c => [c.poz.buffer, c.idx.buffer]));
      return;
    }
    if (typ === 'uprava') {
      // skořepina nebo odsazení na síti (jadro/naSiti.js), když je nezvládlo přesné jádro
      const r = B.upravaNaSiti(uzel, e.data.volby);
      self.postMessage({ id, ok: true, poz: r.poz, idx: r.idx, objem: r.objem }, [r.poz.buffer, r.idx.buffer]);
      return;
    }
    if (typ === 'luzko') {
      // lůžko držáku podle předmětu (jadro/drzak.js)
      const l = B.luzko(uzel, e.data.volby);
      self.postMessage({ id, ok: true, luzko: l }, [l.sit.poz.buffer, l.sit.idx.buffer]);
      return;
    }
    if (typ !== 'skupina') throw new Error('neznámý požadavek ' + typ);
    const r = B.vysledekSkupiny(uzel);
    const z = MDL.zobrazovaciData(r.sit, 30, uzel.barevne ? r.barvyTroj : null, r.paleta);
    const prenos = [z.pozice.buffer, z.normaly.buffer];
    if (z.barvy) prenos.push(z.barvy.buffer);
    self.postMessage({ id, ok: true, pozice: z.pozice, normaly: z.normaly, barvy: z.barvy,
      trojuhelniku: r.sit.idx.length / 3, objem: r.objem }, prenos);
  } catch (err) {
    // pád WebAssembly (RuntimeError) poznat i podle jména – hlavní vlákno pak worker vymění
    const wasm = err && (err.name === 'RuntimeError' || (typeof WebAssembly !== 'undefined' && err instanceof WebAssembly.RuntimeError));
    self.postMessage({ id, ok: false, chyba: (wasm ? 'RuntimeError: ' : '') + String(err && err.message || err) });
  }
};
