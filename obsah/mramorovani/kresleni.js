/* ============================================================
   mramorovani/kresleni.js – rozdělení obrazu na pásy a dělníci (Web Workers)
   Grafická karta se nepoužívá vůbec; bez workerů se počítá po kouscích v hlavním vlákně.
   window.MRAMOR_KRESLENI
   ============================================================ */
(function () {
  'use strict';
  const ZDE = document.currentScript.src.replace(/kresleni\.js.*$/, ''), dotaz = (document.currentScript.src.match(/\?.*$/) || [''])[0], MA = window.MRAMOR_MASKA, P = window.MRAMOR_POKRIV;
  const delnici = [], fronta = [], bezi = new Map(); let cislo = 0, scenaCislo = 0, zaloha = false, spusteno = false, zalohaJede = false;
  const pocet = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 1));

  function start() {
    if (spusteno) return; spusteno = true;
    try {
      if (window.MRAMOR_BEZ_WORKERU || typeof Worker === 'undefined') throw new Error('bez workerů');
      for (let i = 0; i < pocet; i++) {
        const w = new Worker(ZDE + 'delnik.js' + dotaz), d = { w, prace: null, ma: { scena: new Set(), snimek: new Set() } };
        w.onmessage = e => { const p = d.prace; d.prace = null; if (p) { bezi.delete(p.id); if (e.data.chyba) p.chyba(new Error(e.data.chyba)); else p.hotovo(e.data.data, e.data.ms); } rozdej(); };
        w.onerror = () => { naZalohu(); };
        delnici.push(d);
      }
    } catch (e) { naZalohu(); }
  }
  function naZalohu() {
    if (zaloha) return; zaloha = true;
    for (const d of delnici) { if (d.prace) fronta.unshift(d.prace); d.prace = null; try { d.w.terminate(); } catch (e) { /* už neběží */ } } delnici.length = 0; bezi.clear(); spustZalohu();
  }
  const spustZalohu = () => { if (!zalohaJede) { zalohaJede = true; setTimeout(krokZalohy, 0); } };
  function krokZalohy() {
    let p; while ((p = fronta.shift()) && p.zruseno()) p.hotovo(null);
    if (!p) { zalohaJede = false; return; }
    try { const t = performance.now(), v = p.sam(); p.hotovo(v, performance.now() - t); } catch (e) { p.chyba(e); }
    setTimeout(krokZalohy, 0);
  }
  /* práce = {typ: 'scena' | 'snimek' (co musí dělník napřed mít), zdroj {id, zprava()}, zprava, sam() pro běh bez dělníků, zruseno, hotovo, chyba} */
  function rozdej() {
    if (zaloha) return;
    for (const d of delnici) {
      if (d.prace) continue; let p; while ((p = fronta.shift()) && p.zruseno()) p.hotovo(null); if (!p) return;
      const ma = d.ma[p.typ]; if (!ma.has(p.zdroj.id)) { d.w.postMessage(p.zdroj.zprava()); ma.add(p.zdroj.id); if (ma.size > (p.typ === 'scena' ? 6 : 3)) ma.delete(ma.values().next().value); }
      d.prace = p; bezi.set(p.id, p); d.w.postMessage(Object.assign({ id: p.id }, p.zprava));
    }
  }
  const pust = () => (zaloha ? spustZalohu() : rozdej());

  /* scéna = neměnný projekt po daný krok */
  const scena = (projekt, doKroku) => { const s = { id: ++scenaCislo, projekt: JSON.parse(JSON.stringify(projekt)), doKroku, zprava: () => ({ typ: 'scena', id: s.id, projekt: MA.dopln(s.projekt), doKroku }) }; return s; };
  const pripravena = sc => (MA.chybi(sc.projekt).length ? MA.nacti(sc.projekt) : null);      // písmo nápisu musí být načtené dřív, než se začne počítat

  /* Vykreslí výřez po pásech. o = {x0, y0, mm, w, h, ss, rezim}, naPas(data, y, h) v libovolném pořadí.
     Vrací {slib → true/false (zrušeno), zrus()}. Pásy jdou od středu, ať je hned něco vidět. */
  function vykresli(sc, o, naPas, volby) {
    start(); volby = volby || {};
    let zrus = false, zbyva = 0, ms = 0; const pasy = [];
    const slib = new Promise((ok, spatne) => {
      const jed = () => {
        const vyskaPasu = Math.max(4, Math.min(volby.pas || Math.ceil((zaloha ? 4e4 : 1e5) / (o.w * (o.ss || 1) ** 2)), 256));
        for (let y = 0; y < o.h; y += vyskaPasu) pasy.push([y, Math.min(vyskaPasu, o.h - y)]);
        if (!volby.poradi) pasy.sort((a, b) => Math.abs(a[0] + a[1] / 2 - o.h / 2) - Math.abs(b[0] + b[1] / 2 - o.h / 2));
        zbyva = pasy.length; if (!zbyva || zrus) return ok(!zrus);
        for (const [y, h] of pasy) {
          const oo = Object.assign({}, o, { y0: o.y0 + y * (o.mmy || o.mm), h });
          fronta.push({ id: ++cislo, typ: 'scena', zdroj: sc, zprava: { typ: 'pas', scena: sc.id, o: oo }, zruseno: () => zrus,
            sam() { if (!sc.hotova) sc.hotova = MRAMOR.sestav(MA.dopln(sc.projekt), sc.doKroku); const ven = new Uint8ClampedArray(oo.w * oo.h * 4); MRAMOR_SUSENI.vykresli(sc.hotova, oo, ven); return ven; },
            hotovo: (d, t) => { if (d && !zrus) { ms += t; naPas(d, y, h); } if (--zbyva === 0) ok(!zrus && ms); }, chyba: e => { zrus = true; spatne(e); } });
        }
        pust();
      };
      const cekej = pripravena(sc); if (cekej) cekej.then(jed, e => { if (volby.bezPisma) { volby.bezPisma(e); return jed(); } zrus = true; spatne(e); }); else jed();      // náhled se ukáže i bez nápisu, výstup do souboru skončí chybou
    });
    return { slib, zrus() { zrus = true; } };
  }

  /* pokřivení hotového snímku: z viz pokriveni.js; pozaduj(projekt s kroky) → RGBA celého snímku, nebo null, když přišel novější tah */
  let snimekCislo = 0, tahCislo = 0;
  function snimek(z) {
    start(); const s = { id: ++snimekCislo, zprava: () => ({ typ: 'snimek', id: s.id, z }) }; let konec = false;
    return {
      z, konec() { konec = true; },
      pozaduj(projekt) {
        const tah = ++tahCislo, n = zaloha ? 1 : pocet, v = Math.ceil(z.h / n), ven = new Uint8ClampedArray(z.w * z.h * 4); let ops = null, zb = 0;
        return new Promise((ok, zle) => {
          const nove = []; for (let od = 0; od < z.h; od += v) { zb++; const h = Math.min(v, z.h - od);
            nove.push({ id: ++cislo, typ: 'snimek', zdroj: s, zprava: { typ: 'tah', snimek: s.id, tah, projekt, od, vyska: h }, zruseno: () => konec,
              sam() { if (!ops) ops = MRAMOR.sestav(projekt).ops; return P.pouzij(z, ops, od, h, new Uint8ClampedArray(z.w * h * 4)); },
              hotovo: d => { if (d) ven.set(d, od * z.w * 4); if (--zb === 0) ok(konec ? null : ven); }, chyba: zle }); }
          fronta.unshift(...nove); pust();
        });
      },
    };
  }

  window.MRAMOR_KRESLENI = { scena, vykresli, snimek, get zaloha() { return zaloha; }, get pocet() { return zaloha ? 1 : pocet; }, get vyrizeno() { return !fronta.length && !bezi.size; } };
})();
