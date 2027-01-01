/* Modelář 3D – výpočty booleanů z hlavního vlákna.
   M.spocitejSkupinu(uzel) → Promise s daty pro zobrazení. Stejné klíče se
   slučují (jeden výpočet pro více požadavků). Počítá worker; když nejde
   spustit nebo spadne, počítá se v hlavním vlákně (manifold přes import()).
   Událost 'vypocty' nese počet rozpracovaných výpočtů (stavový řádek). */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';

  /** Worker ze složky modelar. Z disku (file://) ho prohlížeč přímo nespustí, ale Blob, který si skripty načte sám přes
      importScripts, ano (Chromium i Firefox). Relativní cesty v něm vedou od modelar/, WASM se bere z base64. */
  let blobove = {};
  M.novyWorker = function (soubor) {
    if (location.protocol !== 'file:') return new Worker('modelar/' + soubor);            // vůči stránce obsah/modelar.html
    const zaklad = new URL('modelar/' + soubor, location.href).href;
    if (!blobove[soubor]) blobove[soubor] = URL.createObjectURL(new Blob([`self.MDL_ZAKLAD = ${JSON.stringify(zaklad)};
const nactiSkripty = self.importScripts.bind(self);
self.importScripts = (...s) => nactiSkripty(...s.map(x => new URL(x, self.MDL_ZAKLAD).href));
self.importScripts(self.MDL_ZAKLAD);`], { type: 'text/javascript' }));
    return new Worker(blobove[soubor]);
  };

  M.vytvorVypocty = function () {
    let worker = null, dalsiId = 0, zaloha = null, pozadavku = 0;
    const cekajici = new Map();      // id → {resolve, reject, uzel}
    const podleKlice = new Map();    // klíč → {p: Promise, chce: [funkce „je výsledek ještě potřeba?“]}
    const poslaneZdroje = new Set(); // id zdrojů, které už worker má

    /* Fronta: jádru se posílá vždy jen jeden výpočet a těsně předtím se ověří, že ho ještě někdo chce. Při rychlém Zpět,
       tažení nebo posouvání jezdce by se jinak počítal každý mezikrok až do konce a uživatel by na poslední čekal. */
    const zastarale = () => Object.assign(new Error('výpočet už není potřeba'), { zastarale: true });
    const nikdoNechce = c => !!c.potreba && !c.potreba();
    const ODKLAD = 100;
    let fronta = [], bezi = null;    // čekající id, právě počítané id
    function zarad(id) { fronta.push(id); zrusDlouhy(); dalsi(); }
    /** Rozběhlé odlehčení tvaru (až desítky sekund), které už nikdo nechce, nenechat blokovat další práci: nový worker. */
    const maTvar = u => u.druh === 'skupina' && ((!!u.sitUprava && u.sitUprava.typ === 'tvar') || u.deti.some(maTvar));
    function zrusDlouhy() {
      const c = worker && bezi !== null && cekajici.get(bezi);
      if (!c || !nikdoNechce(c) || !maTvar(c.uzel) || performance.now() - c.zacatek < 400) return;
      cekajici.delete(bezi);
      c.reject(zastarale());
      restartujWorker('zastaralé odlehčení tvaru', true);
    }
    function hotov(id) { if (bezi === id) bezi = null; }
    function dalsi() {
      while (bezi === null && fronta.length) {
        const id = fronta.shift(), c = cekajici.get(id);
        if (!c) continue;
        if (nikdoNechce(c)) { cekajici.delete(id); c.reject(zastarale()); continue; }
        bezi = id;
        if (worker) {
          c.zacatek = performance.now();
          try { c.odeslat(); } catch (e) { bezi = null; cekajici.delete(id); c.reject(e); }
          continue;
        }
        // bez workeru: po jednom, mezi výpočty pustit prohlížeč ke slovu a u rušitelných chvíli počkat, jestli
        // nepřijde další změna (výpočet v hlavním vlákně zablokuje celou stránku)
        setTimeout(() => {
          if (nikdoNechce(c)) { cekajici.delete(id); hotov(id); c.reject(zastarale()); dalsi(); return; }
          const konec = f => v => { cekajici.delete(id); f(v); hotov(id); dalsi(); };
          vHlavnimVlakne(c.uzel, c.typ, c.volby).then(konec(c.resolve), konec(c.reject));
        }, c.potreba ? ODKLAD : 0);
      }
    }
    /** Znovu zařadí všechno nedokončené (nový worker, přechod do hlavního vlákna). */
    function odZacatku() { bezi = null; fronta = [...cekajici.keys()]; dalsi(); }

    function hlasStav() { M.vysli('vypocty', podleKlice.size); }

    /** Načte obyčejný skript (funguje i z file://, na rozdíl od import()). */
    function nactiSkript(src) {
      return new Promise((resolve, reject) => {
        const el = document.createElement('script');
        el.src = src;
        el.onload = resolve;
        el.onerror = () => reject(new Error('nejde načíst ' + src));
        document.head.appendChild(el);
      });
    }

    /** Výpočet v hlavním vlákně (když worker nejde spustit). Na file:// prohlížeč nedovolí
        stáhnout .wasm, proto se vezme z base64 v manifold.wasm.js. */
    async function vHlavnimVlakne(uzel, typ = 'skupina', volby = null) {
      if (!zaloha) zaloha = (async () => {
        // knihovna si z vlastní adresy skládá cestu k .wasm (dřív import.meta.url)
        globalThis.MANIFOLD_URL = new URL('lib/manifold/manifold.klasicky.js', location.href).href;
        if (!globalThis.ManifoldModule) await nactiSkript('lib/manifold/manifold.klasicky.js');
        let nacteni;
        if (location.protocol === 'file:') {
          await nactiSkript('lib/manifold/manifold.wasm.js');
          nacteni = { wasmBinary: M.zBase64(globalThis.MANIFOLD_WASM_B64) };
          delete globalThis.MANIFOLD_WASM_B64;
        } else nacteni = { locateFile: f => new URL('lib/manifold/' + f, location.href).href };
        const w = await globalThis.ManifoldModule(nacteni);
        w.setup();
        return M.vytvorBooleany(w, 32);
      })();
      zaloha.catch(() => { zaloha = null; });          // příště zkusit znovu
      const B = await zaloha;
      try { return vypocet(B, uzel, typ, volby); }
      catch (e) {
        // pád WebAssembly v hlavním vlákně: modul zahodit, příští výpočet založí nový
        if (padWasm(e && e.message)) { zaloha = null; throw new Error(CHYBA_PAMETI); }
        throw e;
      }
    }
    function vypocet(B, uzel, typ, volby) {
      if (typ === 'luzko') return { luzko: B.luzko(uzel, volby) };
      if (typ === 'uprava') return B.upravaNaSiti(uzel, volby);
      if (typ === 'barvy') return { casti: B.vysledekPodleBarev(uzel).map(c => ({ barva: c.barva, poz: c.sit.poz, idx: c.sit.idx, objem: c.objem })) };
      const r = B.vysledekSkupiny(uzel);
      if (typ === 'sit') return { poz: r.sit.poz, idx: r.sit.idx, barvyTroj: r.barvyTroj, paleta: r.paleta, objem: r.objem, odhad: r.odhad };
      const z = M.zobrazovaciData(r.sit, 30, uzel.barevne ? r.barvyTroj : null, r.paleta);
      return Object.assign(z, { trojuhelniku: r.sit.idx.length / 3, objem: r.objem });
    }

    function prepniNaZalohu(duvod) {
      if (!worker) return;
      console.warn('Modelář: worker nejde použít (' + duvod + '), počítám v hlavním vlákně.');
      try { worker.terminate(); } catch (e) { /* už neběží */ }
      worker = null;
      odZacatku();
    }

    /** Pád WebAssembly (došla paměť, poškozený stav): modul je pak nepoužitelný pro všechny další výpočty. */
    const padWasm = t => /out of bounds|unreachable|memory|table index|unknown type|RuntimeError|Aborted|abort\(|function signature|null function|indirect call|divide by zero|integer overflow|stack overflow/i.test(String(t || ''));
    const CHYBA_PAMETI = 'výpočet se nevešel do paměti – zmenši model nebo díl (méně segmentů, závitů, trojúhelníků)';

    function zalozWorker() {
      try {
        worker = M.novyWorker('worker.js');
        worker.onmessage = e => {
          const c = cekajici.get(e.data.id);
          if (!c) return;
          if (e.data.prubeh != null) { M.vysli('prubeh', { uzel: c.uzel, podil: e.data.prubeh }); return; }
          // worker se nerozběhl (manifold nejde načíst): všechno rozdělané i další spočítá hlavní vlákno
          if (e.data.start) { prepniNaZalohu(e.data.chyba); return; }
          cekajici.delete(e.data.id);
          hotov(e.data.id);
          if (e.data.ok) { c.resolve(e.data); dalsi(); return; }
          if (padWasm(e.data.chyba)) {
            // tenhle výpočet ohlásit, worker vyměnit za čerstvý a rozdělané poslat znovu
            c.reject(new Error(CHYBA_PAMETI));
            restartujWorker(e.data.chyba);
            return;
          }
          c.reject(new Error(e.data.chyba));
          dalsi();
        };
        worker.onerror = e => { e.preventDefault(); prepniNaZalohu(e.message || 'chyba workeru'); };
      } catch (e) { worker = null; }
    }
    function restartujWorker(duvod, zamerne = false) {
      if (!zamerne) console.warn('Modelář: worker výpočtů spadl (' + duvod + '), spouštím nový.');
      try { worker.terminate(); } catch (e) { /* už neběží */ }
      poslaneZdroje.clear();                              // nový worker nemá nic
      zalozWorker();
      odZacatku();                                      // když se nový nezaloží, počítá hlavní vlákno
    }
    zalozWorker();

    /** Geometrie importovaných modelů ve skupině (i sítě přesných úprav); drží je čekající požadavek, i kdyby je
        mezitím úklid z registru zahodil. */
    function zdrojePro(uzel) {
      const out = {};
      for (const id of M.zdrojeUzlu([uzel], new Set(), true)) { const z = M.sitZdroje(id); out[id] = { poz: z.poz, idx: z.idx }; }
      return out;
    }
    /** Z nich ty, které worker ještě nemá. */
    const neposlane = (zdroje, poslane) => Object.fromEntries(Object.entries(zdroje).filter(([id]) => !poslane.has(id)));
    /** Zdroje se označí jako odeslané až po úspěšném odeslání zprávy. */
    function poslano(zdroje) { for (const id of Object.keys(zdroje)) poslaneZdroje.add(id); }

    /** Po otevření jiného projektu: zapomenout geometrie, které nepotřebuje dokument, jeho historie ani schránka
        (v hlavním vlákně i ve workerech). Importované modely zůstávají uložené v IndexedDB. */
    M.uklidZdroje = function () {
      const potreba = new Set();
      for (const z of M.historie.zaznamy) M.zdrojeUzlu(z.dok.uzly, potreba, true);
      M.zdrojeUzlu(M.app.dok.uzly, potreba, true);
      if (M.app.schranka) M.zdrojeUzlu(M.app.schranka.uzly, potreba, true);
      const pryc = [...M.zdroje.keys()].filter(k => !potreba.has(k));
      if (!pryc.length) return 0;
      for (const k of pryc) { M.zdroje.delete(k); poslaneZdroje.delete(k); occtPoslane.delete(k); }
      try { if (worker) worker.postMessage({ typ: 'zapomen', ids: pryc }); } catch (e) { /* worker už neběží */ }
      try { if (occtWorker) occtWorker.postMessage({ typ: 'zapomen', ids: pryc }); } catch (e) { /* worker už neběží */ }
      return pryc.length;
    };

    /** Odvozené sítě přesných úprav (OCCT) se hromadí s každou zkoušenou hodnotou zaoblení.
        Nad limit se zapomenou ty, které aktuální dokument nepotřebuje (při Zpět se spočítají znovu). */
    const MAX_ODVOZENYCH = 40;
    function uklidOdvozene() {
      const odvozene = [...M.zdroje].filter(([, z]) => z.odvozeny).map(([k]) => k);
      if (odvozene.length <= MAX_ODVOZENYCH) return;
      const potreba = M.app && M.app.dok ? M.zdrojeUzlu(M.app.dok.uzly, new Set(), true) : new Set();
      const pryc = odvozene.filter(k => !potreba.has(k)).slice(0, odvozene.length - MAX_ODVOZENYCH);
      if (!pryc.length) return;
      for (const k of pryc) { M.zdroje.delete(k); poslaneZdroje.delete(k); occtPoslane.delete(k); }
      try { if (worker) worker.postMessage({ typ: 'zapomen', ids: pryc }); } catch (e) { /* worker už neběží */ }
      try { if (occtWorker) occtWorker.postMessage({ typ: 'zapomen', ids: pryc }); } catch (e) { /* worker už neběží */ }
    }

    // ------------------------------------------------------------ přesné jádro (OpenCascade)
    // Načte se až při první potřebě (22 MB). Vlastní worker; z file:// s WASM rozbaleným z gzip+base64.
    let occtWorker = null, occtZaloha = null, occtStav = 'nenacteno';
    const occtCekajici = new Map();
    let occtFronta = [], occtBezi = null;      // fronta přesného jádra (jako u manifoldu)
    function occtDalsi() {
      while (occtBezi === null && occtFronta.length) {
        const id = occtFronta.shift(), c = occtCekajici.get(id);
        if (!c) continue;
        if (nikdoNechce(c)) { occtCekajici.delete(id); c.reject(zastarale()); continue; }
        spustOcctWorker();
        if (occtStav === 'nenacteno') { occtStav = 'nacita'; M.vysli('occt', 'nacita'); }
        occtBezi = id;
        if (occtWorker) {
          const zdroje = neposlane(c.zprava.zdroje, occtPoslane);
          try { occtWorker.postMessage(Object.assign({ id }, c.zprava, { zdroje })); for (const k of Object.keys(zdroje)) occtPoslane.add(k); }
          catch (e) { occtBezi = null; occtCekajici.delete(id); c.reject(e); }
          continue;
        }
        const konec = f => v => { occtCekajici.delete(id); f(v); if (occtBezi === id) occtBezi = null; occtDalsi(); };
        setTimeout(() => {
          if (nikdoNechce(c)) konec(c.reject)(zastarale());
          else occtMistni(c.zprava).then(konec(c.resolve), konec(c.reject));
        }, c.potreba ? ODKLAD : 0);
      }
    }
    const occtPoslane = new Set();

    async function occtVHlavnimVlakne() {
      if (!occtZaloha) occtZaloha = (async () => {
        globalThis.OCCT_URL = new URL('lib/occt/occt.klasicky.js', location.href).href;
        if (!globalThis.OcctWasmModule) await nactiSkript('lib/occt/occt.klasicky.js');
        const volby = { print: () => {}, printErr: () => {} };
        if (location.protocol === 'file:') {
          await nactiSkript('lib/occt/occt-wasm.wasm.gz.js');
          const gz = M.zBase64(globalThis.OCCT_WASM_GZ_B64);
          delete globalThis.OCCT_WASM_GZ_B64;
          volby.wasmBinary = await M.rozbalGzip(gz);
        } else volby.locateFile = f => new URL('lib/occt/' + f, location.href).href;
        return M.vytvorOcct(await globalThis.OcctWasmModule(volby));
      })();
      occtZaloha.catch(() => { occtZaloha = null; });
      return occtZaloha;
    }
    function occtMistni(z) {
      // spadlé jádro (WebAssembly „out of memory“ apod.) má rozbitou paměť: zahodit, příště se načte znovu
      const pad = e => { if (padWasm(String(e && e.message || e))) { occtZaloha = null; occtStav = 'nenacteno'; throw new Error(CHYBA_PAMETI); } throw e; };
      return occtVHlavnimVlakne().then(O => {
        // hlavní vlákno registr zdrojů už má (celé záznamy i s barvami) – nepřepisovat ořezanými kopiemi
        if (z.zdroje) for (const [k, v] of Object.entries(z.zdroje)) if (!M.zdroje.has(k)) M.zdroje.set(k, v);
        if (z.typ === 'sit') return O.sitUzlu(z.uzel, z.site);
        if (z.typ === 'hrany') return O.hrany(z.uzel, z.site);
        if (z.typ === 'plochy') return O.plochy(z.uzel, z.site);
        if (z.typ === 'step') return O.step(z.polozky);
        if (z.typ === 'importStep') return O.importStep(z.text);
        throw new Error('neznámý požadavek ' + z.typ);
      }).catch(pad);
    }
    function occtNaZalohu(duvod) {
      if (!occtWorker) return;
      console.warn('Modelář: worker přesného jádra nejde použít (' + duvod + '), počítám v hlavním vlákně.');
      try { occtWorker.terminate(); } catch (e) { /* už neběží */ }
      occtWorker = false;
      occtBezi = null;
      occtFronta = [...occtCekajici.keys()];
      occtDalsi();
    }
    function spustOcctWorker() {
      if (occtWorker !== null) return;
      occtWorker = false;
      try {
        occtWorker = M.novyWorker('worker_occt.js');
        occtWorker.onmessage = e => {
          const c = occtCekajici.get(e.data.id);
          if (!c) return;
          if (e.data.start) { occtNaZalohu(e.data.chyba); return; }
          occtCekajici.delete(e.data.id);
          if (occtBezi === e.data.id) occtBezi = null;
          if (e.data.ok) { c.resolve(e.data.vysledek); occtDalsi(); return; }
          if (padWasm(e.data.chyba)) {
            // přesné jádro spadlo: tenhle výpočet ohlásit, čekající dostane nový worker
            c.reject(new Error(CHYBA_PAMETI));
            try { occtWorker.terminate(); } catch (x) { /* už neběží */ }
            occtWorker = null; occtPoslane.clear();
            occtStav = 'nenacteno';                 // nový worker se bude načítat znovu (ukázat průběh)
            occtDalsi();
            return;
          }
          c.reject(new Error(e.data.chyba));
          occtDalsi();
        };
        occtWorker.onerror = e => { e.preventDefault(); occtNaZalohu(e.message || 'chyba workeru'); };
      } catch (e) { occtWorker = false; }
    }
    /** Požadavek na přesné jádro; zdroje = id importovaných modelů, které potřebuje. */
    function occt(zprava, idZdroju = [], potreba = null) {
      const zdroje = {};
      for (const id of idZdroju) if (M.zdroje.has(id)) {
        const z = M.zdroje.get(id);
        zdroje[id] = z.step ? { poz: z.poz, idx: z.idx, step: z.step, stredStep: z.stredStep } : { poz: z.poz, idx: z.idx };
      }
      const p = new Promise((resolve, reject) => {
        const id = ++dalsiId;
        occtCekajici.set(id, { resolve, reject, zprava: Object.assign({ zdroje }, zprava), potreba });
        occtFronta.push(id);
        occtDalsi();
      });
      const hotovo = () => { if (occtStav !== 'pripraveno') { occtStav = 'pripraveno'; M.vysli('occt', 'pripraveno'); } };
      // po pádu jádra (stav „nenačteno“, worker se načte znovu) ho chyba nesmí přepsat na „připraveno“
      p.then(hotovo, e => { if (occtStav !== 'nenacteno' && !e.zastarale) hotovo(); });
      return p;
    }

    /** Sítě uzlů, které OCCT samo nepostaví (skici, díly) – spočítá je manifold. */
    async function sitePro(u, site = {}, potreba = null) {
      if (u.druh === 'skupina') {
        // konvexní obal, úkos, výplň: celá skupina (bez své přesné úpravy) jako síť z manifoldu
        if (M.jenSiti(u)) {
          const bez = Object.assign({}, u, { occt: null }), klic = M.klicBooleanu(bez);
          if (!site[klic]) { const r = await pozadejSOcct(bez, 'sit', null, potreba); site[klic] = { poz: r.poz, idx: r.idx }; }
          return site;
        }
        // skořepina nebo odsazení spočítané na síti: přesné jádro dostane hotový výsledek
        const kl = u.occt && M.klicOcct(u), h = kl && M.zdroje.get(kl);
        if (h && h.naSiti) { site[kl] = { poz: h.poz, idx: h.idx }; return site; }
        for (const d of u.deti) await sitePro(d, site, potreba);
        return site;
      }
      if (M.maPrirozene(u)) {
        const klic = M.klicGeometrie(u);
        if (!site[klic]) { const r = await pozadej(u, 'sit', null, potreba); site[klic] = { poz: r.poz, idx: r.idx }; }
      }
      return site;
    }
    const zdrojeOcct = u => [...M.zdrojeUzlu([u])];

    /** Dopočítá sítě skupin s přesnou úpravou (nejhlubší první) do registru zdrojů. */
    const pripravuje = new Map();
    function pripravOcct(uzel, potreba = null) {
      const chybi = M.chybejiciOcct(uzel);
      if (!chybi.length) return Promise.resolve();
      return chybi.reduce((p, g) => p.then(() => {
        const klic = M.klicOcct(g);
        if (M.zdroje.has(klic)) return;
        if (pripravuje.has(klic)) pripravuje.get(klic).chce.push(potreba);
        else {
          const chce = [potreba], jeste = () => chce.some(f => !f || f());
          const q = sitePro(g, {}, jeste).then(site => occt({ typ: 'sit', uzel: g, site }, zdrojeOcct(g), jeste)).catch(e => {
            if (e.zastarale) throw e;
            // skořepinu a odsazení, na které přesné jádro nestačí (oblé plochy po roztažení, zaoblení tenčí než stěna,
            // velké sítě), spočítá manifold posunem stěn sítě
            if (!M.lzeNaSiti(g.occt, e)) throw e;
            return pozadej(Object.assign({}, g, { occt: null }), 'uprava', g.occt, jeste).then(r => Object.assign({ naSiti: true }, r), e2 => { throw padWasm(e2 && e2.message) ? e : e2; });
          }).then(r => {
            M.zdroje.set(klic, { poz: r.poz, idx: r.idx, objem: r.objem, odvozeny: true, ...(r.naSiti ? { naSiti: true } : {}), ...(r.ztraceno ? { ztraceno: r.ztraceno } : {}) });
            uklidOdvozene();
          });
          pripravuje.set(klic, { q, chce });
          const pryc = () => pripravuje.delete(klic);
          q.then(pryc, pryc);
        }
        return pripravuje.get(klic).q;
      }), Promise.resolve());
    }

    /** Hrany a rovinné plochy pro výběr (uzel = rámec úpravy z M.obalUpravou). */
    M.occtHrany = async uzel => occt({ typ: 'hrany', uzel, site: await sitePro(uzel) }, zdrojeOcct(uzel));
    M.occtPlochy = async uzel => occt({ typ: 'plochy', uzel, site: await sitePro(uzel) }, zdrojeOcct(uzel));
    /** Ověří úpravu přesným jádrem (vyhodí českou chybu) a uloží síť do registru. */
    M.occtOver = async uzel => { await pripravOcct(uzel); return M.zdroje.get(M.klicOcct(uzel)); };
    /** STEP z uzlů ve světových souřadnicích. Co OCCT nepostaví přesně (díly, skici),
        jde jako síť z manifoldu. */
    // STEP z trojúhelníků je obří (~5 kB na trojúhelník) a OCCT ho nad limitem odmítne – taková tělesa
    // (závity, jemné struktury, reliéf) se vynechají a zbytek se exportuje (stejná mez jako v jadro/occt.js)
    const MAX_TROJ_STEP = 12000;
    M.occtStep = async uzly => {
      const polozky = [], vynechane = [];
      for (const u of uzly) {
        await pripravOcct(u);
        const e = M.maticeUzlu(u).elements;
        const matice = [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]];
        // díly jako síť (závity, kola…); díra pro šroub jde přesně (válce, kužel)
        if (M.maPrirozene(u) && !M.presnyDil(u)) {
          const r = await pozadej(u, 'sit');
          if (r.idx.length / 3 > MAX_TROJ_STEP) { vynechane.push(u.nazev); continue; }
          polozky.push({ uzel: u, matice, sit: { poz: r.poz, idx: r.idx } });
        } else if (u.druh === 'sit' && M.zdroje.get(u.zdroj) && M.zdroje.get(u.zdroj).idx.length / 3 > MAX_TROJ_STEP && !M.zdroje.get(u.zdroj).step) {
          vynechane.push(u.nazev);
        } else polozky.push({ uzel: u, matice, site: await sitePro(u) });
      }
      const varuj = extra => {
        const t = [extra, vynechane.length ? `Vynecháno (příliš složité pro STEP – exportuj je do STL nebo 3MF): ${vynechane.join(', ')}.` : ''].filter(Boolean).join(' ');
        M.posledniStepVarovani = t;
      };
      const zadne = () => new Error(`Do STEP nejde převést nic z vybraného: ${vynechane.join(', ')} – jsou příliš složitá (závity, jemné struktury, reliéf). Exportuj je do STL nebo 3MF.`);
      if (!polozky.length) throw zadne();
      M.posledniStepVarovani = '';
      try { const text = await occt({ typ: 'step', polozky }, [...M.zdrojeUzlu(uzly)]); varuj(''); return text; }
      catch (e) {
        if (/paměti/.test(e.message)) throw e;
        // přesné sjednocení nejde (písmo, plošky): skupiny a díly jako síť z manifoldu – soubor vznikne,
        // jen ty části nebudou přesné plochy; příliš složité skupiny vynechat
        const zaloha = [];
        let sit = false;
        for (const p of polozky) {
          if (p.sit || (p.uzel.druh !== 'skupina' && !M.maPrirozene(p.uzel))) { zaloha.push(p); continue; }
          const r = await pozadejSOcct(p.uzel, 'sit');
          if (r.idx.length / 3 > MAX_TROJ_STEP) { vynechane.push(p.uzel.nazev); continue; }
          zaloha.push({ uzel: p.uzel, matice: p.matice, sit: { poz: r.poz, idx: r.idx } });
          sit = true;
        }
        if (!zaloha.length) throw zadne();
        const text = await occt({ typ: 'step', polozky: zaloha }, [...M.zdrojeUzlu(uzly)]);
        varuj(sit ? 'Některé skupiny se přesně sjednotit nepodařilo (třeba písmo vnořené do tělesa) – ve STEP jsou jako síť trojúhelníků.' : '');
        console.warn('Modelář: STEP přes síť –', e.message);
        return text;
      }
    };
    M.occtImportStep = text => occt({ typ: 'importStep', text });
    M.occtStav = () => occtStav;

    async function pozadejSOcct(uzel, typ, volby, potreba = null) {
      await pripravOcct(uzel, potreba);
      return pozadej(uzel, typ, volby, potreba);
    }

    function pozadej(uzel, typ, volby = null, potreba = null) {
      return new Promise((resolve, reject) => {
        let vse;
        try { vse = zdrojePro(uzel); } catch (e) { reject(e); return; }   // chybí geometrie modelu
        const id = ++dalsiId;
        const odeslat = () => { const zdroje = neposlane(vse, poslaneZdroje); worker.postMessage({ id, typ, uzel, zdroje, volby }); poslano(zdroje); };
        cekajici.set(id, { resolve, reject, uzel, typ, volby, odeslat, potreba });
        zarad(id);
      });
    }

    /* Dlouhé vedlejší úlohy (zjednodušení velké sítě, výkres mnoha závitů – i desítky sekund) mají vlastní worker,
       ať modelování nečeká. Po skončení nebo zrušení zanikne. */
    function zvlast(zprava, zaloha, prubeh = null) {
      let w = null, odmitni = null;
      const slib = new Promise((resolve, reject) => {
        odmitni = reject;
        // vedlejší worker nejde spustit: spočítat v hlavním vlákně
        const zde = () => { if (w) { w.terminate(); w = null; } setTimeout(() => Promise.resolve().then(zaloha).then(resolve, reject), 0); };
        if (!worker) { zde(); return; }
        try {
          w = M.novyWorker('worker.js');
          w.onmessage = e => {
            const d = e.data;
            if (d.start) { zde(); return; }                // manifold se ve vedlejším workeru nenačetl
            if (d.prubeh != null) { if (prubeh) prubeh(d.prubeh); return; }
            if (w) { w.terminate(); w = null; }
            if (d.ok) resolve(d.vysledek || d.vykres || d); else reject(new Error(padWasm(d.chyba) ? CHYBA_PAMETI : d.chyba));
          };
          w.onerror = e => { e.preventDefault(); zde(); };
          w.postMessage(Object.assign({ id: 0 }, zprava));
        } catch (e) { zde(); }
      });
      return { slib, zrus: () => { if (w) { w.terminate(); w = null; odmitni(zastarale()); } } };
    }

    /** Zjednodušení sítě (jadro/zjednoduseni.js) ve vlastním workeru; bez workeru v hlavním vlákně.
        prubeh(podil) hlásí postup. Vrací {poz, idx, puvodne, ted, chyba}. */
    M.zjednodusSitVeWorkeru = function (sit, volby = {}, prubeh = null) {
      const v = Object.assign({}, volby); delete v.prubeh;
      return zvlast({ typ: 'zjednodus', sit: { poz: sit.poz, idx: sit.idx || null }, volby: v },
        () => M.zjednodusSit(sit, Object.assign({}, v, prubeh ? { prubeh } : {})), prubeh).slib;
    };

    /** Technický výkres (jadro/vykres.js) ve vlastním workeru; nový požadavek nebo M.zrusVykres() ukončí předchozí. */
    let vykresTed = null;
    M.zrusVykres = function () { if (vykresTed) { vykresTed.zrus(); vykresTed = null; } };
    M.spocitejVykres = function (site, volby) {
      M.zrusVykres();
      const u = vykresTed = zvlast({ typ: 'vykres', site, volby }, () => M.vykres(site, volby));
      const konec = () => { if (vykresTed === u) vykresTed = null; };
      u.slib.then(konec, konec);
      return u.slib;
    };

    /** Indexovaná síť skupiny v přirozených souřadnicích (pro export). */
    M.sitSkupiny = (uzel, potreba = null) => {
      const z = predemSit.get(M.klicVypoctu(uzel));
      return z ? Promise.resolve(Object.assign({}, z, { poz: z.poz.slice(), idx: z.idx.slice() })) : pozadejSOcct(uzel, 'sit', null, potreba);
    };
    /** Totéž ve vlastním workeru (hlavní zůstane volný). Vrací {slib, zrus}; prubeh(podil) hlásí postup. */
    M.sitZvlast = function (uzel, prubeh = null) {
      let zruseno = false, uloha = null;
      const slib = pripravOcct(uzel, () => !zruseno).then(() => {
        if (zruseno) throw zastarale();
        uloha = zvlast({ typ: 'sit', uzel, zdroje: zdrojePro(uzel) }, () => pozadej(uzel, 'sit'), prubeh);
        return uloha.slib;
      });
      return { slib, zrus: () => { zruseno = true; if (uloha) uloha.zrus(); } };
    };
    /** Kolik takových výpočtů smí běžet najednou (0 = vedlejší worker nejde, počítat postupně): aspoň dvě jádra zůstanou volná. */
    M.soubeznychVypoctu = () => worker ? M.omez((navigator.hardwareConcurrency || 4) - 2, 1, (navigator.deviceMemory || 8) <= 4 ? 2 : 3) : 0;
    /** Lůžko držáku kolem předmětu {sit, urovne, obalka…} (jadro/drzak.js). */
    M.spocitejLuzko = (uzel, volby) => pozadejSOcct(uzel, 'luzko', volby).then(r => r.luzko);
    /** Barevná skupina rozdělená na uzavřená tělesa podle barev (přirozené souřadnice). */
    M.castiPodleBarev = uzel => pozadejSOcct(uzel, 'barvy').then(r => r.casti);

    /** Hotové sítě z panelu (jen dlouhé výpočty): export a další úpravy je nepočítají znovu. */
    const predemSit = new Map();
    function vlozSit(uzel, sit) {
      const klic = M.klicVypoctu(uzel);
      predemSit.delete(klic); predemSit.set(klic, sit);
      while (predemSit.size > MAX_PREDEM) predemSit.delete(predemSit.keys().next().value);
    }
    M.vlozSit = vlozSit;
    /** Výsledek, který už panel spočítal (sit z M.sitSkupiny): zobrazení ani Zpět/Znovu ho pak nepočítají znovu. */
    const predem = new Map(), MAX_PREDEM = 6;
    M.vlozVysledek = function (uzel, sit) {
      vlozSit(uzel, sit);
      const klic = M.klicVypoctu(uzel), z = M.zobrazovaciData({ poz: sit.poz, idx: sit.idx }, 30, uzel.barevne ? sit.barvyTroj : null, sit.paleta);
      predem.delete(klic);
      predem.set(klic, Object.assign(z, { trojuhelniku: sit.idx.length / 3, objem: sit.objem }));
      while (predem.size > MAX_PREDEM) predem.delete(predem.keys().next().value);
    };
    /** potreba() = false → výpočet, který ještě nezačal, se zruší (chyba se zastarale: true). */
    M.spocitejSkupinu = function (uzel, potreba = null) {
      const klic = M.klicVypoctu(uzel), uz = podleKlice.get(klic), znam = predem.get(klic);
      if (znam) { predem.delete(klic); predem.set(klic, znam); return Promise.resolve(Object.assign({}, znam)); }
      if (uz) { uz.chce.push(potreba); return uz.p; }
      pozadavku++;
      const chce = [potreba], p = pozadejSOcct(uzel, 'skupina', null, () => chce.some(f => !f || f()));
      podleKlice.set(klic, { p, chce });
      hlasStav();
      const hotovo = () => { podleKlice.delete(klic); hlasStav(); };
      p.then(hotovo, hotovo);
      return p;
    };
    M.pocitaSe = () => podleKlice.size > 0;
    return {
      maWorker: () => !!worker,
      /** Počet skutečně odeslaných výpočtů (sloučené a z mezipaměti se nepočítají). */
      pozadavku: () => pozadavku,
      /** Pro testy: chovat se jako bez workeru. */
      bezWorkeru: () => prepniNaZalohu('test'),
      bezOcctWorkeru: () => { spustOcctWorker(); occtNaZalohu('test'); },
      maOcctWorker: () => !!occtWorker,
    };
  };
})(MDL);
