/* Texturovací válečky – 3D náhled nad společnou scénou gen3d/scena.js (vzor ohyb_dratu/nahled.js):
   tištěné díly (s převisy v tiskové poloze) + nakupované / pomocné díly (tyč, matice, váleček na těsto) šedě.
   nastav(dily, {tisk, novyPohled, uhel, navic: [{poz, idx, barva}]}). */
/* global THREE, G3D */
(function () {
  'use strict';
  function vytvorNahled(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.95 });
    const stav = { hrany: true, rez: false, previsy: false, pravitka: false, navic: true };
    let dily = null, volby = {}, rozmer = 50, prvni = true;
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);

    function sestav(novyPohled) {
      s.vycisti();
      if (!dily || !dily.length) { s.stin(null); s.prekresli(); return; }
      const box = new THREE.Box3(), boxModelu = new THREE.Box3();
      const husta = dily.reduce((a, d) => a + d.idx.length / 3, 0) > 250000;
      for (const d of dily) {
        const tridy = volby.tisk && stav.previsy ? G3D.tridyPrevisu(d.poz, d.idx, volby.uhel || 45) : null;
        const g = s.geometrie(d.poz, d.idx, { uhel: 30, barvaTroj: tridy && (t => (tridy[t] === 1 || tridy[t] === 2 ? G3D.BARVY_TRID[tridy[t]] : null)) });
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva || '#2FA58F'), roughness: 0.5, metalness: 0.04, clearcoat: 0.25, clearcoatRoughness: 0.5, clippingPlanes: rez() });
        if (tridy) {
          const c = new THREE.Color(d.barva || '#2FA58F'), C = g.getAttribute('color').array;
          for (let t = 0; t < tridy.length; t++) if (tridy[t] !== 1 && tridy[t] !== 2) for (let k = 0; k < 3; k++) { C[9 * t + 3 * k] = c.r; C[9 * t + 3 * k + 1] = c.g; C[9 * t + 3 * k + 2] = c.b; }
          mat.color.set(0xffffff); mat.vertexColors = true;
        }
        const mesh = new THREE.Mesh(g, mat); mesh.userData.vlastniMat = true; mesh.userData.zakl = true;
        s.skupina.add(mesh);
        const vn = new THREE.Mesh(g, s.matVnitrek); vn.visible = stav.rez; vn.userData.vnitrek = true; vn.userData.model = false;
        s.skupina.add(vn);
        // hrany: na husté síti reliéfu jen ostré hrany (úhel 50°), jinak by čáry zakryly vzor
        const mh = new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: s.matHrany.opacity * 0.8, clippingPlanes: rez() });
        const hr = s.hrany(d.poz, d.idx, husta || d.idx.length > 60000 ? 60 : 35, mh); hr.visible = stav.hrany; hr.userData.hrany = true; hr.userData.vlastniMat = true;
        s.skupina.add(hr);
        g.computeBoundingBox(); box.union(g.boundingBox); boxModelu.union(g.boundingBox);
      }
      if (!volby.tisk) for (const d of volby.navic || []) {
        const g = s.geometrie(d.poz, d.idx, { uhel: 30 });
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva || '#8E979F'), roughness: 0.35, metalness: d.barva === '#8E979F' ? 0.7 : 0.05,
          transparent: true, opacity: d.barva === '#8E979F' ? 1 : 0.55, depthWrite: d.barva === '#8E979F', clippingPlanes: rez() });
        const mesh = new THREE.Mesh(g, mat); mesh.userData.vlastniMat = true; mesh.userData.navic = true; mesh.visible = stav.navic; mesh.renderOrder = 2;
        s.skupina.add(mesh);
        g.computeBoundingBox(); box.union(g.boundingBox);
      }
      const vel = new THREE.Vector3(); box.getSize(vel);
      const novy = Math.max(vel.x, vel.y, vel.z, 10);
      s.mrizka(box, !!volby.tisk);
      s.stin(box, !volby.tisk);
      if (stav.pravitka) s.pravitka(boxModelu);
      if (prvni || Math.abs(novy - rozmer) / rozmer > 0.3 || novyPohled) { rozmer = novy; s.pohled(prvni ? 'iso' : 'ponech', box); prvni = false; }
      else { box.getCenter(s.ovl.cil); s.prekresli(); }
    }
    function nastav(d, v = {}) { dily = d; volby = v; sestav(v.novyPohled); }
    function prepni(co, h) {
      stav[co] = h;
      if (co === 'previsy' || co === 'pravitka') { sestav(false); return; }
      for (const o of s.skupina.children) {
        if (o.userData.hrany) { o.visible = stav.hrany; o.material.clippingPlanes = rez(); }
        if (o.userData.zakl) o.material.clippingPlanes = rez();
        if (o.userData.vnitrek) o.visible = stav.rez;
        if (o.userData.navic) { o.visible = stav.navic; o.material.clippingPlanes = rez(); }
        if (o.material) o.material.needsUpdate = true;
      }
      s.prekresli();
    }
    return { nastav, pohled: jak => s.pohled(jak), prepni, png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, ovl: s.ovl, scena: s.scena };
  }
  window.TVAL_NAHLED = { vytvorNahled };
})();
