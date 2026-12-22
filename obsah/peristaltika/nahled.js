/* Peristaltické čerpadlo – 3D náhled nad gen3d/scena.js. Oproti KNOF_NAHLED navíc:
   díly s rotor = true se točí kolem osy z (natoc(úhel)), hadička se při otáčení přepočítává (hadicka(úhel) → {poz, idx})
   a díly jdou rozložit po výšce (vybuch 0–1 × d.vybuch). nastav(dily, {tisk, novyPohled, uhel, hadicka, barvaHadicky, stoj}). */
/* global THREE, G3D */
(function () {
  'use strict';
  function vytvorNahled(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.95, drzPohled: true });
    const stav = { hrany: true, rez: false, previsy: false, pravitka: false, uhel: 0, vybuch: 0 };
    let dily = null, volby = {}, prvni = true, toc = null, had = null, kor = null, box = new THREE.Box3();
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);

    /** Přidá síť (plochy, vnitřek pro řez, hrany) do skupiny. */
    function pridej(kam, d, tridy) {
      const g = s.geometrie(d.poz, d.idx, { uhel: 30, barvaTroj: tridy && (t => (tridy[t] === 1 || tridy[t] === 2 ? G3D.BARVY_TRID[tridy[t]] : null)) });
      const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva).multiplyScalar(0.6), roughness: 0.62, metalness: d.kontext && !d.hadicka ? 0.3 : 0.02, clearcoat: 0.08, clearcoatRoughness: 0.6, clippingPlanes: rez() });
      if (tridy) {
        const c = mat.color.clone(), C = g.getAttribute('color').array;
        for (let t = 0; t < tridy.length; t++) if (tridy[t] !== 1 && tridy[t] !== 2) for (let k = 0; k < 3; k++) { C[9 * t + 3 * k] = c.r; C[9 * t + 3 * k + 1] = c.g; C[9 * t + 3 * k + 2] = c.b; }
        mat.color.set(0xffffff); mat.vertexColors = true;
      }
      if (d.kryti != null && d.kryti < 1) { mat.transparent = true; mat.opacity = d.kryti; mat.depthWrite = false; }
      const mesh = new THREE.Mesh(g, mat); mesh.userData.vlastniMat = true; mesh.userData.zakl = true;
      kam.add(mesh);
      const mv = new THREE.MeshBasicMaterial({ color: new THREE.Color(d.barva).multiplyScalar(d.barva === '#6A7380' ? 0.9 : 0.62), side: THREE.BackSide, clippingPlanes: [s.rovinaRezu] });   // plocha řezu v barvě dílu
      const vn = new THREE.Mesh(g, mv); vn.userData.vlastniMat = true; vn.visible = stav.rez; vn.userData.vnitrek = true; vn.userData.model = false;
      kam.add(vn);
      if (!d.hadicka) {
        const mh = new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: s.matHrany.opacity, clippingPlanes: rez() });
        const hr = s.hrany(d.poz, d.idx, 30, mh); hr.visible = stav.hrany; hr.userData.hrany = true; hr.userData.vlastniMat = true;
        kam.add(hr);
      }
      g.computeBoundingBox();
      return g.boundingBox;
    }
    function kresliHadicku() {
      if (!had) return;
      for (const o of [...had.children]) { had.remove(o); if (o.userData.zakl) o.geometry.dispose(); o.material.dispose(); }
      const h = volby.hadicka(stav.uhel);
      if (h) pridej(had, { poz: h.poz, idx: h.idx, barva: volby.barvaHadicky || '#DDEBF7', kontext: true, hadicka: true });
    }
    function sestav(novyPohled) {
      s.vycisti(); toc = had = null; box = new THREE.Box3();
      if (!dily || !dily.length) { s.stin(null); s.prekresli(); return; }
      kor = new THREE.Group(); s.skupina.add(kor);   // čerpadlo na nožkách se ukáže postavené vývody dolů (řez jde vždy osou ležícího)
      const stoj = !!volby.stoj && !stav.rez && !volby.tisk;
      kor.rotation.x = stoj ? Math.PI / 2 : 0;
      toc = new THREE.Group(); kor.add(toc);
      for (const d of dily) {
        const g = new THREE.Group(); g.userData.vybuch = d.vybuch || 0; g.position.z = stav.vybuch * g.userData.vybuch;
        (d.rotor && !volby.tisk ? toc : kor).add(g);
        const b = pridej(g, d, volby.tisk && stav.previsy ? G3D.tridyPrevisu(d.poz, d.idx, volby.uhel || 45) : null).clone();
        b.min.z += g.position.z; b.max.z += g.position.z; box.union(b);
      }
      toc.rotation.z = stav.uhel;
      if (volby.hadicka) { had = new THREE.Group(); kor.add(had); kresliHadicku(); }
      if (stoj) { kor.updateMatrixWorld(true); box.applyMatrix4(kor.matrixWorld); }
      s.mrizka(box, !!volby.tisk); s.stin(box, !volby.tisk);
      if (stav.pravitka) s.pravitka(box);
      if (prvni || novyPohled) { s.pohled(prvni ? 'iso' : 'ponech', box); prvni = false; } else s.prekresli();
    }
    function nastav(d, v = {}) { dily = d; volby = v; sestav(v.novyPohled); }
    function natoc(uhel) { stav.uhel = uhel; if (toc) toc.rotation.z = uhel; kresliHadicku(); s.prekresli(); }
    function vybuch(k) { stav.vybuch = k; sestav(true); }
    function prepni(co, h) {
      stav[co] = h;
      if (co === 'previsy' || co === 'pravitka') { sestav(false); return; }
      if (co === 'rez' && volby.stoj && !volby.tisk) { sestav(true); return; }
      s.skupina.traverse(o => {
        if (o.userData.hrany) { o.visible = stav.hrany; o.material.clippingPlanes = rez(); }
        if (o.userData.zakl) o.material.clippingPlanes = rez();
        if (o.userData.vnitrek) o.visible = stav.rez;
        if (o.material) o.material.needsUpdate = true;
      });
      s.prekresli();
    }
    return { nastav, natoc, vybuch, prepni, pohled: j => s.pohled(j, box.isEmpty() ? undefined : box), png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, ovl: s.ovl, scena: s.scena };
  }
  window.PERI_NAHLED = { vytvorNahled };
})();
