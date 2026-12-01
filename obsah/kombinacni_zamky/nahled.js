/* Kombinační zámky – 3D náhled nad společnou scénou gen3d/scena.js.
   tisk(dily, {uhel})                     – díly na podložce (převisy barevně, když je zapnuté)
   sestava(instance, {rozlozena})         – díly sestavy ve skupinách: kotouče se otáčí kolem osy z, pohyblivý díl se posouvá / otáčí
   poloha(uhly[], t, theta)               – natočení kotoučů (°), zdvih pohyblivého dílu (mm) a jeho otočení kolem osy (°)
   zvyrazni(ano), kotoucPod(x, y)         – zelené kotouče při správné kombinaci; který kotouč je pod bodem (clientX, clientY) → k | −1
   Řez rovinou x = 0 (osou přes výstupky), ponechá x ≤ 0. */
/* global THREE, G3D */
(function () {
  'use strict';
  function vytvorNahled(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.95 });
    s.rovinaRezu.normal.set(-1, 0, 0); s.rovinaRezu.constant = 0;
    const stav = { hrany: true, rez: false, previsy: false, pravitka: false };
    let rezim = null, data = null, volby = {}, rozmer = 50, prvni = true;
    const skupinyKot = new Map();   // k → [Group]
    let zavora = [], meshKot = [], zvyr = false;
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);
    const ZELENA = new THREE.Color('#3BAA5C');

    function mesh(poz, idx, barva, tridy) {
      const g = s.geometrie(poz, idx, { uhel: 30, barvaTroj: tridy && (t => (tridy[t] === 1 || tridy[t] === 2 ? G3D.BARVY_TRID[tridy[t]] : null)) });
      const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(barva || '#4F86D9'), roughness: 0.45, metalness: 0.05, clearcoat: 0.3, clearcoatRoughness: 0.5, clippingPlanes: rez(), emissive: 0x000000 });
      if (tridy) {
        const c = new THREE.Color(barva || '#4F86D9'), C = g.getAttribute('color').array;
        for (let t = 0; t < tridy.length; t++) if (tridy[t] !== 1 && tridy[t] !== 2) for (let k = 0; k < 3; k++) { C[9 * t + 3 * k] = c.r; C[9 * t + 3 * k + 1] = c.g; C[9 * t + 3 * k + 2] = c.b; }
        mat.color.set(0xffffff); mat.vertexColors = true;
      }
      const skup = new THREE.Group();
      const m = new THREE.Mesh(g, mat); m.userData.vlastniMat = true; m.userData.zakl = true; skup.add(m);
      const vn = new THREE.Mesh(g, s.matVnitrek); vn.visible = stav.rez; vn.userData.vnitrek = true; vn.userData.model = false; skup.add(vn);
      const mh = new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: s.matHrany.opacity, clippingPlanes: rez() });
      const hr = s.hrany(poz, idx, 30, mh); hr.visible = stav.hrany; hr.userData.hrany = true; hr.userData.vlastniMat = true; skup.add(hr);
      return { skup, m };
    }
    function dokonci(novyPohled) {
      s.skupina.updateMatrixWorld(true);
      const box = s.obalSkupiny();
      if (box.isEmpty()) { s.prekresli(); return; }
      const vel = new THREE.Vector3(); box.getSize(vel);
      const novy = Math.max(vel.x, vel.y, vel.z, 10);
      s.mrizka(box, rezim === 'tisk');
      s.stin(box, rezim !== 'tisk');
      if (stav.pravitka) s.pravitka(box);
      if (prvni || Math.abs(novy - rozmer) / rozmer > 0.3 || novyPohled) { rozmer = novy; s.pohled(prvni ? 'iso' : 'ponech', box); prvni = false; }
      else s.prekresli();
    }
    function sestav(novyPohled) {
      s.vycisti(); skupinyKot.clear(); zavora = []; meshKot = [];
      if (!data || !data.length) { s.stin(null); s.prekresli(); return; }
      if (rezim === 'tisk') {
        for (const d of data) {
          const tridy = stav.previsy ? G3D.tridyPrevisu(d.poz, d.idx, volby.uhel || 45) : null;
          s.skupina.add(mesh(d.poz, d.idx, d.barva, tridy).skup);
        }
      } else {
        for (const d of data) {
          const { skup, m } = mesh(d.poz, d.idx, d.barva, null);
          const obal = new THREE.Group(); obal.add(skup);
          if (volby.rozlozena) obal.position.set(d.rozlozit[0], d.rozlozit[1], d.rozlozit[2]);
          if (d.role === 'kotouc') { (skupinyKot.get(d.k) || skupinyKot.set(d.k, []).get(d.k)).push(skup); m.userData.k = d.k; m.userData.barva = new THREE.Color(d.barva); meshKot.push(m); }
          if (d.role === 'zavora') zavora.push(skup);
          s.skupina.add(obal);
        }
        zvyrazni(zvyr);
      }
      dokonci(novyPohled);
    }
    function tisk(d, v = {}) { rezim = 'tisk'; data = d; volby = v; sestav(v.novyPohled); }
    function sestava(d, v = {}) { rezim = 'sestava'; data = d; volby = v; sestav(v.novyPohled); if (v.uhly) poloha(v.uhly, v.t || 0, v.theta || 0); }
    function poloha(uhly, t, theta) {
      for (const [k, l] of skupinyKot) for (const g of l) g.rotation.z = (uhly[k] || 0) * Math.PI / 180;
      for (const g of zavora) { g.position.z = t || 0; g.rotation.z = (theta || 0) * Math.PI / 180; }
      s.prekresli();
    }
    function zvyrazni(ano) {
      zvyr = !!ano;
      for (const m of meshKot) {
        m.material.emissive.copy(zvyr ? ZELENA : new THREE.Color(0)); m.material.emissiveIntensity = zvyr ? 0.35 : 0;
        m.material.color.copy(zvyr ? m.userData.barva.clone().lerp(ZELENA, 0.55) : m.userData.barva);
      }
      s.prekresli();
    }
    const ray = new THREE.Raycaster(), bod = new THREE.Vector2();
    function kotoucPod(x, y) {
      if (rezim !== 'sestava' || !meshKot.length) return -1;
      const r = s.platno.getBoundingClientRect();
      bod.set((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1);
      s.skupina.updateMatrixWorld(true);
      ray.setFromCamera(bod, s.kamera);
      const vse = ray.intersectObjects(s.skupina.children, true).filter(h => h.object.isMesh && h.object.userData.zakl);
      if (!vse.length) return -1;
      const h = vse[0].object.userData.k;
      return h === undefined ? -1 : h;
    }
    function prepni(co, h) {
      stav[co] = h;
      if (co === 'previsy' || co === 'pravitka') { const u = []; if (rezim === 'sestava') for (const [k, l] of skupinyKot) u[k] = l[0].rotation.z * 180 / Math.PI;
        const z = zavora[0] ? [zavora[0].position.z, zavora[0].rotation.z * 180 / Math.PI] : [0, 0];
        sestav(false); if (rezim === 'sestava') poloha(u, z[0], z[1]); return; }
      s.skupina.traverse(o => {
        if (o.userData.hrany) { o.visible = stav.hrany; o.material.clippingPlanes = rez(); }
        if (o.userData.zakl) o.material.clippingPlanes = rez();
        if (o.userData.vnitrek) o.visible = stav.rez;
        if (o.material) o.material.needsUpdate = true;
      });
      s.prekresli();
    }
    return { tisk, sestava, poloha, zvyrazni, kotoucPod, pohled: jak => s.pohled(jak), prepni, png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, ovl: s.ovl, scena: s.scena, platno: s.platno, kamera: s.kamera, get rezim() { return rezim; } };
  }
  window.KZ_NAHLED = { vytvorNahled };
})();
