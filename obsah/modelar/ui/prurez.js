/* Modelář 3D – obrys průřezu z panelu Řez pohledem.
   Rovina řezu (osa, poloha, strana) je ta, kterou ukazuje řez pohledem; průřez se počítá
   z vybraných těles (bez výběru ze všech viditelných) jedním řezem.
   Výsledek: skica ležící přesně v rovině řezu (dá se vytáhnout, upravit, odečíst jako díra),
   nebo soubor SVG / DXF v milimetrech pro laser, plotr a další CAD.
   Výpočet je v jadro/prurez.js (bez DOM, testy _test/modelar_prurez.js). */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);

  /** Rovina průřezu kolmá na osu (0 X, 1 Y, 2 Z) v souřadnici h. Osy u, v jsou pravotočivé k normále;
      normála míří na odříznutou stranu (skica se vytahuje od řezu pryč z ponechané části).
      strana −1 = pohled z druhé strany (zrcadlový obrys). */
  M.rovinaOsovehoRezu = function (osa, h, strana = 1) {
    const s = strana < 0 ? -1 : 1;
    const puvod = [0, 0, 0]; puvod[osa] = h;
    const osy = osa === 2 ? [[s, 0, 0], [0, 1, 0], [0, 0, s]]
      : osa === 0 ? [[0, s, 0], [0, 0, 1], [s, 0, 0]]
        : [[-s, 0, 0], [0, 0, 1], [0, s, 0]];
    return { puvod, osy };
  };

  M.vytvorPrurez = function (S, T) {
    const okno = $('oknoRezPohledu'), info = $('rpPrurez');
    if (!okno || !info || !M.prurezSite) return;
    const tlacitka = ['rpSkica', 'rpSvg', 'rpDxf'].map($);
    let posledni = null;                    // { prurez, uzly, popisRoviny }

    const telesa = () => {
      const vyber = M.telesaKExportu(M.app.dok, M.app.vyber);
      return vyber.length ? vyber : M.telesaKExportu(M.app.dok);
    };
    function rovina() {
      const osa = 'xyz'.indexOf(okno.querySelector('input[name="rpOsa"]:checked').value);
      const h = +$('rpPoloha').value, strana = $('rpOtocit').checked ? -1 : 1;
      return { r: M.rovinaOsovehoRezu(osa, h, strana), osa, h };
    }
    function spocitej() {
      const { r, osa, h } = rovina(), uzly = telesa(), site = [];
      let ceka = false;
      for (const u of uzly) {
        const sit = T.svetovaSit(u.id);
        if (!sit || !sit.poz.length) { ceka = true; continue; }
        site.push(sit);
      }
      // všechna tělesa jedním řezem: obrys ležící celý uvnitř jiného tělesa (čep zapuštěný v desce) se vypustí;
      // síť ze scény je „polévka“ trojúhelníků, průřez si ji spojí sám
      const prurez = M.prurezSite(site.length === 1 ? site[0] : M.spojSite(site), r);
      return { prurez, uzly, ceka, popisRoviny: 'XYZ'[osa] + ' = ' + M.mm(h, 1) + ' mm' };
    }
    /** Řádek pod posuvníkem: části oddělené „ · “ (tak je přeloží i slovník jiného jazyka). */
    function popis(p) {
      const pr = p.prurez, vyb = M.telesaKExportu(M.app.dok, M.app.vyber).length;
      const casti = [vyb ? `Vybraná tělesa: ${vyb}` : 'Celý model'];
      if (!pr.obrysy.length) casti.push('rovina těleso neprotíná');
      else {
        const otvoru = pr.obrysy.reduce((n, o) => n + o.otvory.length, 0);
        casti.push(`obrysy: ${pr.obrysy.length}`);
        if (otvoru) casti.push(`otvory: ${otvoru}`);
        casti.push(`plocha ${M.mm(pr.plocha, 1)} mm²`, `obvod ${M.mm(pr.obvod, 1)} mm`);
      }
      if (pr.otevrene) casti.push(`síť není uzavřená – nespojené úseky řezu: ${pr.otevrene}`);
      if (p.ceka) casti.push('některá tělesa se ještě počítají');
      return casti.join(' · ');
    }
    let plan = 0;
    function obnov() {
      plan = 0;
      if (!okno.open) { posledni = null; return; }
      // při úpravě dílů skupiny jde řezat jen vybrané díly (celek s odečtenými dírami vznikne až zavřením)
      if (M.app.dok.uvnitr && !M.telesaKExportu(M.app.dok, M.app.vyber).length) {
        posledni = null; info.textContent = 'Upravuješ díly skupiny – vyber díl, nebo skupinu zavři (✓ Hotovo) a obrys se spočítá z celku.';
        for (const b of tlacitka) if (b) b.disabled = true;
        return;
      }
      try { posledni = spocitej(); } catch (e) { posledni = null; info.textContent = 'Průřez se nepodařilo spočítat: ' + (e && e.message || e); }
      if (posledni) info.textContent = !posledni.uzly.length ? 'Na desce není žádné viditelné těleso.' : popis(posledni);
      const lze = !!(posledni && posledni.prurez.obrysy.length);
      for (const b of tlacitka) if (b) b.disabled = !lze;
    }
    // počítá se, až když se posuvník zastaví; u velkých modelů (pomalý řez) se čeká déle, aby tažení nedrhlo
    let trvalo = 0;
    const obnovMereno = () => { const t0 = performance.now(); obnov(); trvalo = performance.now() - t0; };
    const naplanuj = () => { if (!okno.open) return; clearTimeout(plan); plan = setTimeout(obnovMereno, Math.max(150, Math.min(1200, trvalo * 4))); };
    okno.addEventListener('input', naplanuj);
    okno.addEventListener('change', naplanuj);
    M.na('dokument', e => { if (!e || !e.docasne) naplanuj(); });
    M.na('vyber', naplanuj);
    M.na('geometrie', naplanuj);

    const jmeno = pripona => M.jmenoSouboru((M.app.projekt && M.app.projekt.nazev || 'model') + ' – průřez ' + posledni.popisRoviny.replace(/\s/g, ''), pripona);
    const cerstvy = () => { if (plan) { clearTimeout(plan); } obnov(); return posledni && posledni.prurez.obrysy.length ? posledni : null; };

    if ($('rpSvg')) $('rpSvg').onclick = () => {
      const p = cerstvy(); if (!p) return;
      M.stahniSoubor(M.prurezSvg(p.prurez, { nazev: 'Průřez ' + p.popisRoviny }), jmeno('.svg'), 'image/svg+xml');
    };
    if ($('rpDxf')) $('rpDxf').onclick = () => {
      const p = cerstvy(); if (!p) return;
      M.stahniSoubor(M.prurezDxf(p.prurez), jmeno('.dxf'), 'application/dxf');
    };
    if ($('rpSkica')) $('rpSkica').onclick = () => {
      const p = cerstvy(); if (!p) return;
      let s;
      try {
        const nazev = 'Průřez ' + (p.uzly.length === 1 ? p.uzly[0].nazev : p.popisRoviny);
        s = M.skicaZPrurezu(p.prurez, p.prurez.rovina, { vyska: 2, nazev });
      } catch (e) { Dialog.chyba('Skicu z průřezu se nepodařilo vytvořit: ' + (e && e.message || e)); return; }
      const uzel = M.novaSkica(s.param, s.prepis, M.app.dok);
      // řez pohledem by novou skicu (leží na odříznuté straně) schoval – zavřít ho
      $('rpZavrit').click();
      M.zmenDokument(M.pridejUzly(M.app.dok, [uzel]), 'Skica z průřezu');
      M.nastavVyber([uzel.id]);
      Dialog.info('Skica z průřezu leží přesně v rovině řezu a je vytažená na 2 mm. Výšku změň v inspektoru, tvar tlačítkem Upravit skicu.');
    };

    /** Příkaz Průřez: otevře řez pohledem (v polovině výšky modelu) – obrys se počítá hned. */
    M.otevriPrurez = function () {
      M.otevriRezPohledu();
      obnov();
    };
    const puvOtevri = M.otevriRezPohledu;
    M.otevriRezPohledu = function () { const r = puvOtevri.apply(this, arguments); naplanuj(); return r; };
    return { obnov, spocitej };
  };
})(MDL);
