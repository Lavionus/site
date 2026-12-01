/* Lakovací podpěry – 3D náhled nad společnou scénou gen3d/scena.js (vzor spirograf_kolecka/nahled.js)
   + průhledné krabice (lakovaný díl, lišta) a válce (ložisko) v sestavě.
   nastav(dily, {tisk, novyPohled, uhel, boxy: [{x0,y0,z0,x1,y1,z1} | {valec, r, ri, z0, z1}], barvaDesky}). */
/* global THREE, G3D */
(function () {
  'use strict';
  function vytvorNahled(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.95 });
    const stav = { hrany: true, rez: false, previsy: false, pravitka: false, deska: true };
    let dily = null, volby = {}, rozmer = 50, prvni = true;
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);

    function pridejKrabici(b, box) {
      let g;
      if (b.valec) {
        const tvar = new THREE.Shape(); tvar.absarc(0, 0, b.r, 0, Math.PI * 2, false);
        const d = new THREE.Path(); d.absarc(0, 0, b.ri || 0.01, 0, Math.PI * 2, true); tvar.holes.push(d);
        g = new THREE.ExtrudeGeometry(tvar, { depth: b.z1 - b.z0, bevelEnabled: false, curveSegments: 40 });
        g.translate(0, 0, b.z0);
      } else {
        g = new THREE.BoxGeometry(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0);
        g.translate((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
      }
      const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(b.barva || volby.barvaDesky || '#C9B79C'), roughness: 0.6, metalness: b.valec ? 0.6 : 0,
        transparent: !b.valec, opacity: b.valec ? 1 : 0.32, depthWrite: !!b.valec, side: THREE.DoubleSide, clippingPlanes: rez() });
      const m = new THREE.Mesh(g, mat); m.userData.vlastniMat = true; m.userData.deska = true; m.visible = stav.deska; m.renderOrder = 2;
      s.skupina.add(m);
      const hr = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: 0.5 }));
      hr.userData.vlastniMat = true; hr.userData.deska = true; hr.visible = stav.deska;
      s.skupina.add(hr);
      g.computeBoundingBox(); box.union(g.boundingBox);
    }

    function sestav(novyPohled) {
      s.vycisti();
      if (!dily || !dily.length) { s.stin(null); s.prekresli(); return; }
      const box = new THREE.Box3(), boxModelu = new THREE.Box3();
      for (const d of dily) {
        const tridy = volby.tisk && stav.previsy ? G3D.tridyPrevisu(d.poz, d.idx, volby.uhel || 45) : null;
        const g = s.geometrie(d.poz, d.idx, { uhel: 30, barvaTroj: tridy && (t => (tridy[t] === 1 || tridy[t] === 2 ? G3D.BARVY_TRID[tridy[t]] : null)) });
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva || '#4F86D9'), roughness: 0.45, metalness: 0.05, clearcoat: 0.3, clearcoatRoughness: 0.5, clippingPlanes: rez() });
        if (tridy) {
          const c = new THREE.Color(d.barva || '#4F86D9'), C = g.getAttribute('color').array;
          for (let t = 0; t < tridy.length; t++) if (tridy[t] !== 1 && tridy[t] !== 2) for (let k = 0; k < 3; k++) { C[9 * t + 3 * k] = c.r; C[9 * t + 3 * k + 1] = c.g; C[9 * t + 3 * k + 2] = c.b; }
          mat.color.set(0xffffff); mat.vertexColors = true;
        }
        const mesh = new THREE.Mesh(g, mat); mesh.userData.vlastniMat = true; mesh.userData.zakl = true;
        s.skupina.add(mesh);
        const vn = new THREE.Mesh(g, s.matVnitrek); vn.visible = stav.rez; vn.userData.vnitrek = true; vn.userData.model = false;
        s.skupina.add(vn);
        const mh = new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: s.matHrany.opacity, clippingPlanes: rez() });
        const hr = s.hrany(d.poz, d.idx, 30, mh); hr.visible = stav.hrany; hr.userData.hrany = true; hr.userData.vlastniMat = true;
        s.skupina.add(hr);
        g.computeBoundingBox(); box.union(g.boundingBox); boxModelu.union(g.boundingBox);
      }
      for (const b of volby.boxy || []) pridejKrabici(b, box);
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
        if (o.userData.deska) { o.visible = stav.deska; if (o.material) o.material.clippingPlanes = rez(); }
        if (o.material) o.material.needsUpdate = true;
      }
      s.prekresli();
    }
    return { nastav, pohled: jak => s.pohled(jak), prepni, png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, ovl: s.ovl, scena: s.scena };
  }
  window.LAKP_NAHLED = { vytvorNahled };
})();
