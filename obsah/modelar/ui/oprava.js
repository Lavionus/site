/* Modelář 3D – oprava sítě importovaného modelu (STL, OBJ, 3MF, GLB).
   Model s dírami, obrácenými nebo zdvojenými stěnami se zobrazí, ale ve skupině s dírami ho manifold
   nespočítá a slicer ho může vytisknout špatně. Oprava (jadro/oprava.js) síť svaří, sjednotí orientaci,
   zacelí díry a vyhodí smetí; uzel dostane nový zdroj, velikost ani poloha ve scéně se nezmění.
   Nabízí se hned po importu neuzavřeného modelu, tlačítkem v inspektoru a příkazem v paletě (Ctrl+K). */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const MAX_KONTROLA = 500000;          // nad tolik trojúhelníků se uzavřenost sama nezjišťuje (zdržela by)

  M.vytvorOpravu = function () {
    if (!M.opravSit) return;

    /** Co oprava udělala: části oddělené „; “ (tak je přeloží i slovník jiného jazyka). */
    function popis(zp, nazev) {
      const c = [`Oprava sítě „${nazev}“`], n = x => (x || 0).toLocaleString('cs');
      if (zp.zaceleno > 0) c.push(`zacelené díry: ${n(zp.zaceleno)}`);
      if (zp.pridanoTroj > 0) c.push(`přidané trojúhelníky: ${n(zp.pridanoTroj)}`);
      if (zp.svareno > 0) c.push(`sloučené vrcholy: ${n(zp.svareno)}`);
      const vadnych = (zp.degenerovanych || 0) + (zp.zdvojenych || 0) + (zp.neplatnych || 0);
      if (vadnych > 0) c.push(`vyřazené vadné trojúhelníky: ${n(vadnych)}`);
      if (zp.otoceno > 0) c.push(`přetočené trojúhelníky: ${n(zp.otoceno)}`);
      if (zp.smeti > 0) c.push(`zahozené útržky bez objemu: ${n(zp.smeti)}`);
      if (zp.vodotesna) c.push('síť je teď uzavřená');
      else {
        c.push('síť stále není uzavřená');
        if (zp.otevrenychHran > 0) c.push(`otevřené hrany: ${n(zp.otevrenychHran)}`);
        if (zp.nemanifoldnichHran > 0) c.push(`hrany se třemi a více stěnami: ${n(zp.nemanifoldnichHran)}`);
        if (zp.rozpornychHran > 0) c.push(`hrany s rozpornou orientací: ${n(zp.rozpornychHran)}`);
      }
      return c.join('; ') + '.';
    }
    const pamet = new Map();            // id zdroje → true / false (uzavřená)

    /** Je síť zdroje uzavřená? true / false, u obřích sítí null (neznámo – zjistí až oprava). */
    M.zdrojJeUzavreny = function (zdrojId) {
      const z = M.zdroje.get(zdrojId);
      if (!z) return null;
      if (pamet.has(zdrojId)) return pamet.get(zdrojId);
      if (z.idx.length / 3 > MAX_KONTROLA) return null;
      let v;
      try { v = !!M.zkontrolujSit({ poz: z.poz, idx: z.idx }).vodotesna; } catch (e) { v = false; }
      if (pamet.size > 200) pamet.clear();
      pamet.set(zdrojId, v);
      return v;
    };

    /** Opraví síť importovaného modelu (uzel id). tise = bez hlášky, když není co opravovat.
        Vrací zprávu opravy, nebo null (nejde / beze změny). */
    M.opravSitUzlu = async function (id = M.app.vyber[0], tise = false) {
      const u = M.najdiUzel(M.app.dok, id);
      if (!u || u.druh !== 'sit') { Dialog.chyba('Opravit jde jen importovaný model (STL, OBJ, 3MF, GLB).'); return null; }
      if (u.zamceno) { Dialog.info('Těleso je zamčené – nejdřív ho odemkni.'); return null; }
      const z = M.zdroje.get(u.zdroj);
      if (!z) return null;
      if (z.step) { Dialog.info('Model ze STEP je přesné těleso – síť se neopravuje.'); return null; }
      const dok0 = M.app.dok;
      M.cekej('oprava', 'Opravuji síť…', 0, 0);
      await M.dejVykreslit();
      let r;
      try { r = M.opravSit({ poz: z.poz, idx: z.idx }, { prubeh: p => M.cekej('oprava', 'Opravuji síť…', p, 0) }); }
      catch (e) { console.error(e); Dialog.chyba('Síť se nepodařilo opravit: ' + (e && e.message || e)); return null; }
      finally { M.hotovoCekani('oprava'); }
      if (M.app.dok !== dok0) { Dialog.info('Model se mezitím změnil – oprava zahozena, zkus to znovu.'); return null; }
      const zp = r.zprava;
      const beze = zp.trojPo === zp.trojPred && zp.vrcholuPo === z.poz.length / 3 && !zp.otoceno && !zp.zaceleno && !zp.pridanoTroj
        && !zp.degenerovanych && !zp.zdvojenych && !zp.neplatnych && !zp.smeti && !zp.rozstepeno;
      if (beze) {
        pamet.set(u.zdroj, !!zp.vodotesna);
        if (!tise) Dialog.info(zp.vodotesna ? `Síť tělesa „${u.nazev}“ je v pořádku – uzavřená, není co opravovat.` : popis(zp, u.nazev));
        return null;
      }
      if (!r.sit.idx.length) { Dialog.chyba('Po opravě ze sítě nic nezbylo – model nejspíš není těleso (jen plochy bez objemu).'); return null; }
      // nová síť vycentrovaná v 0 (jako každý zdroj); uzel se posune o odchylku středu, velikost ve scéně zůstane
      const sit = r.sit, ob = M.obalkaSite(sit);
      const c0 = [0, 1, 2].map(i => (ob.min[i] + ob.max[i]) / 2);
      for (let i = 0; i < sit.poz.length; i += 3) for (let k = 0; k < 3; k++) sit.poz[i + k] -= c0[k];
      const zaklad = [0, 1, 2].map(i => Math.max(0.01, ob.max[i] - ob.min[i]));
      // barvy ze souboru: každý trojúhelník si nese barvu původního, záplaty převládající barvu
      let extra = null;
      if (z.barvyTroj && z.paleta && z.paleta.length > 1 && r.puvod) {
        const cetnost = new Uint32Array(z.paleta.length);
        for (let i = 0; i < z.barvyTroj.length; i++) cetnost[z.barvyTroj[i]]++;
        let nej = 0;
        for (let i = 1; i < cetnost.length; i++) if (cetnost[i] > cetnost[nej]) nej = i;
        const barvyTroj = new Uint16Array(r.puvod.length);
        for (let i = 0; i < r.puvod.length; i++) barvyTroj[i] = r.puvod[i] >= 0 ? z.barvyTroj[r.puvod[i]] : nej;
        extra = { barvyTroj, paleta: z.paleta };
      }
      const novyZdroj = M.pridejZdroj({ poz: sit.poz, idx: sit.idx }, z.nazev, z.format, extra);
      pamet.set(novyZdroj, !!zp.vodotesna);
      const poloha = new THREE.Vector3(...c0).applyMatrix4(M.maticeUzlu(u)).toArray().map(x => Math.round(x * 1e6) / 1e6);
      const rozmer = zaklad.map((x, i) => x * u.rozmer[i] / u.zaklad[i]);
      M.zmenDokument(M.upravUzly(M.app.dok, [u.id], { zdroj: novyZdroj, zaklad, rozmer, poloha }), 'Opravit síť');
      Dialog.info(popis(zp, u.nazev));
      return zp;
    };

    /** Po importu: neuzavřené modely nabídnout k opravě (jeden dotaz na všechny). */
    M.nabidniOpravu = async function (uzly) {
      const spatne = uzly.filter(u => u.druh === 'sit' && M.zdrojJeUzavreny(u.zdroj) === false && !(M.zdroje.get(u.zdroj) || {}).step);
      if (!spatne.length) return false;
      const jmena = spatne.slice(0, 3).map(u => '„' + u.nazev + '“').join(', ') + (spatne.length > 3 ? ' …' : '');
      const ano = await Dialog.potvrd(`Neuzavřená síť: ${jmena}. Model má díry, obrácené nebo zdvojené stěny – zobrazí se, ale ve skupině s dírami nemusí jít spočítat a slicer ho může vytisknout špatně. Opravit síť teď?`);
      if (!ano) return false;
      for (const u of spatne) await M.opravSitUzlu(u.id, true);
      return true;
    };
  };
})(MDL);
