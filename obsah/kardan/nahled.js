/* Kardanový kloub – 3D náhled nad společnou scénou gen3d/scena.js (vychází z knofliky/nahled.js).
   nastav(dily, {tisk, novyPohled, uhel}) – díly {poz, idx, barva, mat?}; mat = matice 4×4 po sloupcích (místní → svět),
   pohni(matice) – jen nové matice dílů (animace otáčení a lomu bez stavby geometrie), řez rovinou y = 0,
   v tiskové poloze převisy barevně. Pohled se sám nemění (jen při prvním modelu a na výslovné přání – novyPohled). */
/* global THREE, G3D */
(function () {
  'use strict';
  function vytvorNahled(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.95, drzPohled: true });
    const stav = { hrany: true, rez: false, previsy: false, pravitka: false };
    let dily = null, volby = {}, prvni = true, skupiny = [];
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);

    function obal() {
      const box = new THREE.Box3();
      for (const g of skupiny) { g.updateMatrixWorld(true); box.expandByObject(g); }
      return box;
    }
    function sestav(novyPohled) {
      s.vycisti(); skupiny = [];
      if (!dily || !dily.length) { s.stin(null); s.prekresli(); return; }
      for (const d of dily) {
        const sk = new THREE.Group(); sk.matrixAutoUpdate = false;
        if (d.mat) sk.matrix.fromArray(d.mat);
        const tridy = volby.tisk && stav.previsy ? G3D.tridyPrevisu(d.poz, d.idx, volby.uhel || 45) : null;
        const g = s.geometrie(d.poz, d.idx, { uhel: 30, barvaTroj: tridy && (t => (tridy[t] === 1 || tridy[t] === 2 ? G3D.BARVY_TRID[tridy[t]] : null)) });
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva || '#4F86D9'), roughness: 0.45, metalness: d.nahled ? 0.6 : 0.05, clearcoat: 0.3, clearcoatRoughness: 0.5, clippingPlanes: rez() });
        if (tridy) {
          const c = new THREE.Color(d.barva || '#4F86D9'), C = g.getAttribute('color').array;
          for (let t = 0; t < tridy.length; t++) if (tridy[t] !== 1 && tridy[t] !== 2) for (let k = 0; k < 3; k++) { C[9 * t + 3 * k] = c.r; C[9 * t + 3 * k + 1] = c.g; C[9 * t + 3 * k + 2] = c.b; }
          mat.color.set(0xffffff); mat.vertexColors = true;
        }
        const mesh = new THREE.Mesh(g, mat); mesh.userData.vlastniMat = true; mesh.userData.zakl = true;
        sk.add(mesh);
        const vn = new THREE.Mesh(g, s.matVnitrek); vn.visible = stav.rez; vn.userData.vnitrek = true; vn.userData.model = false;
        sk.add(vn);
        const mh = new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: s.matHrany.opacity, clippingPlanes: rez() });
        const hr = s.hrany(d.poz, d.idx, 30, mh); hr.visible = stav.hrany; hr.userData.hrany = true; hr.userData.vlastniMat = true;
        sk.add(hr);
        s.skupina.add(sk); skupiny.push(sk);
      }
      podklad(novyPohled);
    }
    function podklad(novyPohled) {
      const box = obal();
      s.mrizka(box, !!volby.tisk);
      s.stin(box, !volby.tisk);
      if (stav.pravitka) s.pravitka(box);
      if (prvni || novyPohled) { s.pohled(prvni ? 'iso' : 'ponech', box); prvni = false; }
      else s.prekresli();
    }
    function nastav(d, v = {}) { dily = d; volby = v; sestav(v.novyPohled); }
    /** Nové matice dílů (stejné pořadí jako v nastav) – bez stavby geometrie. */
    function pohni(matice, podlozka) {
      matice.forEach((m, i) => { if (skupiny[i] && m) { skupiny[i].matrix.fromArray(m); if (dily[i]) dily[i].mat = m; } });
      if (podlozka) podklad(false); else s.prekresli();
    }
    function prepni(co, h) {
      stav[co] = h;
      if (co === 'previsy' || co === 'pravitka') { sestav(false); return; }
      s.skupina.traverse(o => {
        if (o.userData.hrany) { o.visible = stav.hrany; o.material.clippingPlanes = rez(); }
        if (o.userData.zakl) o.material.clippingPlanes = rez();
        if (o.userData.vnitrek) o.visible = stav.rez;
        if (o.material) o.material.needsUpdate = true;
      });
      s.prekresli();
    }
    const pohled = jak => s.pohled(jak, skupiny.length ? obal() : undefined);
    return { nastav, pohni, pohled, prepni, png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, ovl: s.ovl, scena: s.scena };
  }
  window.KARDAN_NAHLED = { vytvorNahled };
})();
