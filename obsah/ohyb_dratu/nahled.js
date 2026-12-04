/* Ohýbání drátu – 3D náhled nad společnou scénou gen3d/scena.js (vzor lakovaci_podpery/nahled.js) + drát jako trubka
   (animace ohýbání: drat() vymění jen drát, díly zůstanou).
   nastav(dily, {tisk, novyPohled, uhel, drat: [[x,y,z]…], d, barvaDratu}), drat(body, d, barva). */
/* global THREE, G3D */
(function () {
  'use strict';
  /** Trubka podél lomené čáry 3D (rámy přenášené podél křivky), n stran. */
  function trubka(B, r, n = 10) {
    const P = [], I = [];
    if (!B || B.length < 2) return null;
    let nn = null;
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], kr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nor = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    for (let i = 0; i < B.length; i++) {
      const t = nor(sub(B[Math.min(B.length - 1, i + 1)], B[Math.max(0, i - 1)]));
      if (!nn) { nn = Math.abs(t[2]) < 0.9 ? nor(kr(t, [0, 0, 1])) : nor(kr(t, [1, 0, 0])); }
      else { const b0 = kr(t, nn); nn = nor(kr(b0, t)); }
      const bb = kr(t, nn);
      for (let k = 0; k < n; k++) {
        const a = 2 * Math.PI * k / n, c = Math.cos(a) * r, s = Math.sin(a) * r;
        P.push(B[i][0] + nn[0] * c + bb[0] * s, B[i][1] + nn[1] * c + bb[1] * s, B[i][2] + nn[2] * c + bb[2] * s);
      }
      if (i) for (let k = 0; k < n; k++) {
        const a = (i - 1) * n + k, b = (i - 1) * n + (k + 1) % n, c = i * n + k, d = i * n + (k + 1) % n;
        I.push(a, b, d, a, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  }

  function vytvorNahled(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.95 });
    const stav = { hrany: true, rez: false, previsy: false, pravitka: false, drat: true };
    let dily = null, volby = {}, rozmer = 50, prvni = true, meshDratu = null;
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);

    function postavDrat() {
      if (meshDratu) { s.skupina.remove(meshDratu); meshDratu.geometry.dispose(); meshDratu.material.dispose(); meshDratu = null; }
      if (!volby.drat || volby.tisk) return;
      const g = trubka(volby.drat, (volby.d || 1) / 2, volby.d > 2 ? 14 : 10);
      if (!g) return;
      const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(volby.barvaDratu || '#8E979F'), roughness: 0.3, metalness: 0.75, clippingPlanes: rez() });
      meshDratu = new THREE.Mesh(g, mat); meshDratu.userData.vlastniMat = true; meshDratu.userData.drat = true; meshDratu.visible = stav.drat;
      meshDratu.renderOrder = 3;
      s.skupina.add(meshDratu);
    }
    function sestav(novyPohled) {
      s.vycisti(); meshDratu = null;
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
      postavDrat();
      if (meshDratu) { meshDratu.geometry.computeBoundingBox(); box.union(meshDratu.geometry.boundingBox); }
      const vel = new THREE.Vector3(); box.getSize(vel);
      const novy = Math.max(vel.x, vel.y, vel.z, 10);
      s.mrizka(box, !!volby.tisk);
      s.stin(box, !volby.tisk);
      if (stav.pravitka) s.pravitka(boxModelu);
      if (prvni || Math.abs(novy - rozmer) / rozmer > 0.3 || novyPohled) { rozmer = novy; s.pohled(prvni ? 'iso' : 'ponech', box); prvni = false; }
      else { box.getCenter(s.ovl.cil); s.prekresli(); }
    }
    function nastav(d, v = {}) { dily = d; volby = v; sestav(v.novyPohled); }
    /** Jen nový drát (animace) – díly se nepřestavují. */
    function drat(body, d, barva) { volby = Object.assign({}, volby, { drat: body, d, barvaDratu: barva || volby.barvaDratu }); postavDrat(); s.prekresli(); }
    function prepni(co, h) {
      stav[co] = h;
      if (co === 'previsy' || co === 'pravitka') { sestav(false); return; }
      for (const o of s.skupina.children) {
        if (o.userData.hrany) { o.visible = stav.hrany; o.material.clippingPlanes = rez(); }
        if (o.userData.zakl) o.material.clippingPlanes = rez();
        if (o.userData.vnitrek) o.visible = stav.rez;
        if (o.userData.drat) { o.visible = stav.drat; o.material.clippingPlanes = rez(); }
        if (o.material) o.material.needsUpdate = true;
      }
      s.prekresli();
    }
    return { nastav, drat, pohled: jak => s.pohled(jak), prepni, png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, ovl: s.ovl, scena: s.scena };
  }
  window.OHYB_NAHLED = { vytvorNahled, trubka };
})();
