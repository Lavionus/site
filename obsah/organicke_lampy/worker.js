/* Organické lampy – stavba modelu ve Web Workeru: hlavní vlákno (psaní do formuláře, otáčení náhledu) se při stavbě
   velkých modelů nezasekne; průběh se hlásí po fázích, zrušení = worker.terminate() v ui.js.
   Zpráva {id, p, volby} → {id, prubeh: [text, podíl]}… → {id, model} | {id, chyba} | {id, chybaJadra, chyba} (manifold nejde). Funkce v datech (rFn u tvaru
   tam a zpět) se přes postMessage přenést nedají – síť cest si hlavní vlákno spočítá samo (ORL.cesty je deterministická). */
'use strict';
self.window = self;
importScripts('../gen3d/zaklad.js', 'jadro.js', 'stabilizace.js', 'stavba.js');
let slibW = null;
function manifold() {
  if (slibW) return slibW;
  slibW = (async () => {
    const zaklad = new URL('../lib/manifold/', location.href).href;
    self.MANIFOLD_URL = zaklad + 'manifold.klasicky.js';
    importScripts(self.MANIFOLD_URL);
    let volby;
    if (location.protocol === 'file:') {
      importScripts(zaklad + 'manifold.wasm.js');
      const s = atob(self.MANIFOLD_WASM_B64), bin = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) bin[i] = s.charCodeAt(i);
      delete self.MANIFOLD_WASM_B64;
      volby = { wasmBinary: bin };
    } else volby = { locateFile: f => zaklad + f };
    const w = await self.ManifoldModule(volby);
    w.setup();
    return w;
  })();
  return slibW;
}
/** Odstraní funkce (nejdou klonovat) a sbírá buffery typovaných polí k přenosu bez kopírování. */
function cisti(o, buf, vid = new Set()) {
  if (!o || typeof o !== 'object' || vid.has(o)) return;
  vid.add(o);
  if (ArrayBuffer.isView(o)) { if (!buf.includes(o.buffer)) buf.push(o.buffer); return; }
  for (const k of Object.keys(o)) { if (typeof o[k] === 'function') delete o[k]; else cisti(o[k], buf, vid); }
}
self.onmessage = async e => {
  const { id, p, volby } = e.data;
  let w;
  try { w = await manifold(); } catch (err) {
    // jádro se ve workeru nenačetlo (paměť, síť…) – hlavní vlákno postaví model samo
    self.postMessage({ id, chybaJadra: true, chyba: String(err && err.message || err) });
    return;
  }
  try {
    const model = self.ORL_STAVBA.postav(w, p, Object.assign({}, volby, { prubeh: (text, podil) => self.postMessage({ id, prubeh: [text, podil] }) }));
    model.o.sit = null; model.o.dr = null;
    const buf = [];
    cisti(model, buf);
    self.postMessage({ id, model }, buf);
  } catch (err) {
    self.postMessage({ id, chyba: String(err && err.message || err) });
  }
};
self.postMessage({ pripraven: true });
