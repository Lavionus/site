/* Štukové šablony – 3D náhled nad společnou scénou gen3d/scena.js (vzor texturovaci_valecky/nahled.js):
   tištěné díly (s převisy v tiskové poloze) + pomocné díly (stěna, strop, lať, hotová lišta, plechový břit) poloprůhledně.
   nastav(dily, {tisk, novyPohled, uhel, navic: [{poz, idx, barva, pohyb, lista, sektor, kov, stena, lat}], animace: {typ, L}}).
   animuj(t) – poloha tažení 0…1: lineární = šablona jede po lati (posun v ose y) a lišta za ní roste,
   rotační = šablona se otáčí kolem osy z a odkrývají se výseče rozety po 15°. */
/* global THREE, G3D */
(function () {
  'use strict';
  function vytvorNahled(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.95 });
    const stav = { hrany: true, rez: false, previsy: false, pravitka: false, okoli: true };
    let dily = null, volby = {}, rozmer = 50, prvni = true, poloha = 0.5;
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);

    function polohaObjektu(obj) {
      const a = volby.animace, u = obj.userData;
      if (!a || volby.tisk) return;
      if (a.typ === 'posun') {
        const y = poloha * a.L;
        if (u.pohyb) obj.position.y = y;
        if (u.lista) { obj.scale.y = Math.max(1e-3, y); obj.visible = stav.okoli && y > 0.05; }
      } else if (a.typ === 'rotace') {
        const fi = poloha * 2 * Math.PI;
        if (u.pohyb) obj.rotation.z = fi;
        if (u.sektor !== undefined) obj.visible = stav.okoli && (u.sektor + 1) * 15 <= poloha * 360 + 1e-6;
      }
    }
    function sestav(novyPohled) {
      s.vycisti();
      if (!dily || !dily.length) { s.stin(null); s.prekresli(); return; }
      const box = new THREE.Box3(), boxModelu = new THREE.Box3();
      for (const d of dily) {
        const tridy = volby.tisk && stav.previsy ? G3D.tridyPrevisu(d.poz, d.idx, volby.uhel || 45) : null;
        const g = s.geometrie(d.poz, d.idx, { uhel: 30, barvaTroj: tridy && (t => (tridy[t] === 1 || tridy[t] === 2 ? G3D.BARVY_TRID[tridy[t]] : null)) });
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva || '#2FA58F'), roughness: 0.5, metalness: 0.04, clearcoat: 0.25, clearcoatRoughness: 0.5, clippingPlanes: rez() });
        if (tridy) {
          const c = new THREE.Color(d.barva || '#2FA58F'), C = g.getAttribute('color').array;
          for (let t = 0; t < tridy.length; t++) if (tridy[t] !== 1 && tridy[t] !== 2) for (let k = 0; k < 3; k++) { C[9 * t + 3 * k] = c.r; C[9 * t + 3 * k + 1] = c.g; C[9 * t + 3 * k + 2] = c.b; }
          mat.color.set(0xffffff); mat.vertexColors = true;
        }
        const mesh = new THREE.Mesh(g, mat); mesh.userData.vlastniMat = true; mesh.userData.zakl = true; mesh.userData.pohyb = !!d.pohyb && !volby.tisk;
        s.skupina.add(mesh); polohaObjektu(mesh);
        const vn = new THREE.Mesh(g, s.matVnitrek); vn.visible = stav.rez; vn.userData.vnitrek = true; vn.userData.model = false; vn.userData.pohyb = mesh.userData.pohyb;
        s.skupina.add(vn); polohaObjektu(vn);
        const mh = new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: s.matHrany.opacity * 0.8, clippingPlanes: rez() });
        const hr = s.hrany(d.poz, d.idx, d.idx.length > 60000 ? 60 : 35, mh); hr.visible = stav.hrany; hr.userData.hrany = true; hr.userData.vlastniMat = true; hr.userData.pohyb = mesh.userData.pohyb;
        s.skupina.add(hr); polohaObjektu(hr);
        g.computeBoundingBox(); box.union(g.boundingBox); boxModelu.union(g.boundingBox);
      }
      if (!volby.tisk) for (const d of volby.navic || []) {
        const g = s.geometrie(d.poz, d.idx, { uhel: d.lista ? 25 : 30 });
        const prusvit = d.stena || d.lat ? 0.35 : d.lista ? 0.92 : 1;
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva || '#8E979F'), roughness: d.kov ? 0.35 : 0.8, metalness: d.kov ? 0.75 : 0.02,
          transparent: prusvit < 1, opacity: prusvit, depthWrite: prusvit >= 0.9, side: d.stena ? THREE.DoubleSide : THREE.FrontSide, clippingPlanes: rez() });
        const mesh = new THREE.Mesh(g, mat);
        Object.assign(mesh.userData, { vlastniMat: true, navic: true, pohyb: !!d.pohyb, lista: !!d.lista && volby.animace && volby.animace.typ === 'posun', sektor: d.sektor });
        mesh.visible = stav.okoli; mesh.renderOrder = prusvit < 1 ? 3 : 1;
        s.skupina.add(mesh); polohaObjektu(mesh);
        if (d.lista || d.kov) {
          const mh = new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: s.matHrany.opacity * 0.45, clippingPlanes: rez() });
          const hr = s.hrany(d.poz, d.idx, 40, mh); hr.visible = stav.okoli && stav.hrany; Object.assign(hr.userData, { hrany: true, navicHrany: true, vlastniMat: true, pohyb: !!d.pohyb, lista: mesh.userData.lista, sektor: d.sektor });
          s.skupina.add(hr); polohaObjektu(hr);
        }
        if (!d.stena && !d.lista) { g.computeBoundingBox(); box.union(g.boundingBox); }
      }
      if (volby.animace && volby.animace.typ === 'posun') box.expandByPoint(new THREE.Vector3(0, volby.animace.L * 0.6, 0));
      const vel = new THREE.Vector3(); box.getSize(vel);
      const novy = Math.max(vel.x, vel.y, vel.z, 10);
      s.mrizka(box, !!volby.tisk);
      s.stin(box, !volby.tisk);
      if (stav.pravitka) s.pravitka(boxModelu);
      if (prvni || Math.abs(novy - rozmer) / rozmer > 0.3 || novyPohled) { rozmer = novy; s.pohled(volby.pohled && (prvni || novyPohled) ? volby.pohled : prvni ? 'iso' : 'ponech', box); prvni = false; }
      else { box.getCenter(s.ovl.cil); s.prekresli(); }
    }
    function nastav(d, v = {}) { dily = d; volby = v; sestav(v.novyPohled); }
    function prepni(co, h) {
      stav[co] = h;
      if (co === 'previsy' || co === 'pravitka') { sestav(false); return; }
      for (const o of s.skupina.children) {
        const u = o.userData;
        if (u.hrany) { o.visible = stav.hrany && (!u.navicHrany || stav.okoli); o.material.clippingPlanes = rez(); }
        if (u.zakl) o.material.clippingPlanes = rez();
        if (u.vnitrek) o.visible = stav.rez;
        if (u.navic) { o.visible = stav.okoli; o.material.clippingPlanes = rez(); }
        polohaObjektu(o);
        if (o.material) o.material.needsUpdate = true;
      }
      s.prekresli();
    }
    function animuj(t) {
      poloha = Math.max(0, Math.min(1, t));
      for (const o of s.skupina.children) polohaObjektu(o);
      s.prekresli();
    }
    return { nastav, pohled: jak => s.pohled(jak), prepni, animuj, png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, ovl: s.ovl, scena: s.scena, get poloha() { return poloha; } };
  }
  window.STUK_NAHLED = { vytvorNahled };
})();
