/* Volná místa – kdy a jak obnovit data. Používá stránka i hlídač na úvodu (aplikace_dnes.js), obě z obsah/.
   PRACE_OBNOVA.obnov({ mam, vynutit, postup, moje }) → null (není nic nového) | { meta, radky, poprve } |
   { ceka: true } (úsporný režim dat – stáhnout až na pokyn). */
(function (koren) {
  'use strict';
  const U = koren.PRACE_ULOZISTE;
  const ZAKLAD = 'https://data.mpsv.cz/od/soubory/volna-mista/volna-mista.json';
  // Na localhostu jde zdroj přesměrovat (test: localStorage webapp_prace_zdroj = cesta k místní kopii)
  const mistni = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem('webapp_prace_zdroj');
  const ZDROJE = (mistni ? [mistni + '.gz', mistni] : [ZAKLAD + '.gz', ZAKLAD]).map(u => new URL(u, location.href).href);
  const KONTROLA_MS = 30 * 60000;   // dotaz na novou verzi (jen hlavičky) nejvýš jednou za půl hodiny

  async function verzeNaServeru() {
    for (const z of ZDROJE) {
      const h = await fetch(z, { method: 'HEAD', cache: 'no-store' });
      if (h.ok) return U.verze(h);
    }
    throw new Error('MPSV neodpovídá');
  }

  function stahni(postup, moje) {
    return new Promise((hotovo, chyba) => {
      const w = new Worker('prace/stahovani.js');
      w.onmessage = ({ data: d }) => {
        if (d.nacteno) { if (postup) postup(d.nacteno, d.celkem); return; }
        w.terminate();
        if (d.chyba) chyba(new Error(d.chyba)); else hotovo(d);
      };
      w.onerror = e => { w.terminate(); chyba(new Error(e.message || 'chyba Workeru')); };
      w.postMessage({ zdroje: ZDROJE, moje: moje || null });
    });
  }

  /* mam = verze, kterou má volající načtenou. Zámek: víc oken nestahuje totéž dvakrát – druhé si vezme hotová data. */
  function obnov({ mam, vynutit, postup, moje } = {}) {
    const prace = async () => {
      const stav = await U.cti('stav').catch(() => null);
      if (stav && stav.verze !== mam && !vynutit) {   // mezitím stáhlo jiné okno nebo hlídač
        const [meta, radky, poprve] = await Promise.all(['meta', 'mista', 'poprve'].map(k => U.cti(k)));
        if (meta && radky) return { meta, radky, poprve: poprve || {} };
      }
      if (stav && !vynutit) {
        if (Date.now() - (stav.kontrola || 0) < KONTROLA_MS) return null;
        if (await verzeNaServeru() === stav.verze) {
          await U.zapis({ stav: { verze: stav.verze, kontrola: Date.now() } });
          return null;
        }
        if (navigator.connection && navigator.connection.saveData) return { ceka: true };
      }
      return stahni(postup, moje);
    };
    return navigator.locks ? navigator.locks.request('webapp_prace_stahovani', prace) : prace();
  }

  koren.PRACE_OBNOVA = { obnov, KONTROLA_MS };
})(window);
