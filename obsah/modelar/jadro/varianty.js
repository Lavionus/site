/* Modelář 3D – varianty projektu: pojmenované sady hodnot proměnných (průměr 20 / 25 / 32…), bez DOM, jde v node.
   Dokument: dok.varianty = [{nazev, hodnoty: {jmeno (malými): výraz}}] – proměnná, kterou varianta neuvádí,
   zůstává podle projektu. Varianta mění jen proměnné; tvary přepočítají vzorce (jadro/promenne.js). */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const MAX_VARIANT = 100;

  M.normalizujVarianty = function (pole) {
    const out = [], videna = new Set();
    for (const v of Array.isArray(pole) ? pole : []) {
      if (!v || typeof v !== 'object') continue;
      let nazev = typeof v.nazev === 'string' ? v.nazev.replace(/[\x00-\x1F\x7F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) : '';
      if (!nazev) nazev = 'Varianta ' + (out.length + 1);
      // jedinečné jméno – jdou z něj názvy souborů
      let n = nazev, k = 2;
      while (videna.has(n.toLowerCase())) n = `${nazev} (${k++})`;
      videna.add(n.toLowerCase());
      const hodnoty = {};
      for (const [j, x] of Object.entries(v.hodnoty && typeof v.hodnoty === 'object' ? v.hodnoty : {})) {
        const t = typeof x === 'number' && isFinite(x) ? String(x) : typeof x === 'string' ? x.trim().slice(0, 200) : '';
        if (t && M.jmenoPromenneOk(j)) hodnoty[j.toLowerCase()] = t;
      }
      out.push({ nazev: n, hodnoty });
      if (out.length >= MAX_VARIANT) break;
    }
    return out;
  };
  M.varianty = dok => dok.varianty || [];
  /** Dokument s novým seznamem variant (prázdný seznam pole zruší). */
  M.sVariantami = function (dok, varianty) {
    const d = Object.assign({}, dok), v = M.normalizujVarianty(varianty);
    if (v.length) d.varianty = v; else delete d.varianty;
    return d;
  };

  /** Dokument s hodnotami varianty: {dok, chyby: [text], zmenenych}. */
  M.dokVarianty = function (dok, varianta) {
    const promenne = (dok.promenne || []).map(p => {
      const v = varianta.hodnoty[p.jmeno.toLowerCase()];
      return v ? Object.assign({}, p, { vyraz: v }) : p;
    });
    const h = M.vyhodnotPromenne(promenne), chyby = Object.entries(h.chyby).map(([j, t]) => `${j}: ${t}`);
    if (chyby.length) return { dok, chyby, zmenenych: 0 };
    const r = M.dokSPromennymi(dok, promenne);
    return { dok: r.dok, zmenenych: r.zmenenych, chyby: r.chyby.map(c => `„${c.nazev}“ ${c.klic} = ${c.vyraz}`) };
  };

  /** Která varianta odpovídá současným hodnotám proměnných (index), nebo −1. */
  M.aktivniVarianta = function (dok) {
    const ted = M.hodnotyPromennych(dok);
    return M.varianty(dok).findIndex(v => {
      const prom = (dok.promenne || []).map(p => Object.assign({}, p, { vyraz: v.hodnoty[p.jmeno.toLowerCase()] || p.vyraz })), h = M.vyhodnotPromenne(prom);
      return !Object.keys(h.chyby).length && [...ted].every(([j, x]) => Math.abs(h.hodnoty.get(j) - x) < 1e-9);
    });
  };

  /** Přejmenování a smazání proměnné se promítne i do variant. */
  M.variantySPrejmenovanou = (varianty, stare, nove) => (varianty || []).map(v => {
    const h = {};
    for (const [j, x] of Object.entries(v.hodnoty)) if (j !== stare.toLowerCase() || nove) h[j === stare.toLowerCase() ? nove.toLowerCase() : j] = x;
    return Object.assign({}, v, { hodnoty: h });
  });

  /** Export všech variant. volby jako M.exportuj (format, sloucit, podleBarev),
      ids = vybraná tělesa (null = celý model); prubeh(i, n, nazev). Vrací {soubory: [{nazev, data}], chyby: [{nazev, chyba}]}. */
  M.exportujVarianty = async function (dok, varianty, ids, sitSkupiny, volby = {}, prubeh = null) {
    const soubory = [], chyby = [], zaklad = volby.nazev || 'model';
    for (let i = 0; i < varianty.length; i++) {
      const v = varianty[i];
      if (prubeh && await prubeh(i, varianty.length, v.nazev) === false) break;
      try {
        const r = M.dokVarianty(dok, v);
        if (r.chyby.length) throw new Error(r.chyby.join('; '));
        const nazev = `${zaklad} - ${v.nazev}`, e = await M.exportuj(M.telesaKExportu(r.dok, ids || undefined), sitSkupiny, Object.assign({}, volby, { nazev }));
        soubory.push({ nazev: nazev.replace(/[\\/:*?"<>|]+/g, '_').trim() + e.pripona, data: e.data });
      } catch (e) { chyby.push({ nazev: v.nazev, chyba: String(e && e.message || e) }); }
    }
    return { soubory, chyby };
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
