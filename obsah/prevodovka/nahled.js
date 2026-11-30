/* Převodovka – 3D náhled nad G3D.scena (jako knofliky/nahled.js, navíc otáčení dílů kolem vlastních os).
   nastav(dily, {tisk, novyPohled, uhel}) – díly {poz, idx, barva, xy, w}; díl se kreslí ve skupině posunuté do osy xy
   a natočené o w·φ (φ = úhel vstupní hřídele, otoc(φ) jen mění natočení skupin – animace bez přestavby geometrie).
   Řez rovinou y = 0, převisy v tiskové poloze, pravítka. */
/* global THREE, G3D */
(function () {
  'use strict';
  function vytvorNahled(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.95, drzPohled: true });
    const stav = { hrany: true, rez: false, previsy: false, pravitka: false };
    let dily = null, volby = {}, prvni = true, skupiny = [], fi = 0;
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);

    function sestav(novyPohled) {
      s.vycisti(); skupiny = [];
      if (!dily || !dily.length) { s.stin(null); s.prekresli(); return; }
      for (const d of dily) {
        const gr = new THREE.Group();
        gr.position.set(d.xy ? d.xy[0] : 0, d.xy ? d.xy[1] : 0, 0);
        gr.userData.w = d.w || 0;
        const tridy = volby.tisk && stav.previsy ? G3D.tridyPrevisu(d.poz, d.idx, volby.uhel || 45) : null;
        const g = s.geometrie(d.poz, d.idx, { uhel: 30, barvaTroj: tridy && (t => (tridy[t] === 1 || tridy[t] === 2 ? G3D.BARVY_TRID[tridy[t]] : null)) });
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva || '#4F86D9'), roughness: 0.45, metalness: d.druh === 'tyc' || d.druh === 'lozisko' ? 0.5 : 0.05, clearcoat: 0.3, clearcoatRoughness: 0.5, clippingPlanes: rez() });
        if (tridy) {
          const c = new THREE.Color(d.barva || '#4F86D9'), C = g.getAttribute('color').array;
          for (let t = 0; t < tridy.length; t++) if (tridy[t] !== 1 && tridy[t] !== 2) for (let k = 0; k < 3; k++) { C[9 * t + 3 * k] = c.r; C[9 * t + 3 * k + 1] = c.g; C[9 * t + 3 * k + 2] = c.b; }
          mat.color.set(0xffffff); mat.vertexColors = true;
        }
        const mesh = new THREE.Mesh(g, mat); mesh.userData.vlastniMat = true; mesh.userData.zakl = true;
        gr.add(mesh);
        const vn = new THREE.Mesh(g, s.matVnitrek); vn.visible = stav.rez; vn.userData.vnitrek = true; vn.userData.model = false;
        gr.add(vn);
        const mh = new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: s.matHrany.opacity, clippingPlanes: rez() });
        const hr = s.hrany(d.poz, d.idx, 30, mh); hr.visible = stav.hrany; hr.userData.hrany = true; hr.userData.vlastniMat = true;
        gr.add(hr);
        gr.rotation.z = gr.userData.w * fi;
        s.skupina.add(gr); skupiny.push(gr);
      }
      const box = s.obalSkupiny();
      s.mrizka(box, !!volby.tisk);
      s.stin(box, !volby.tisk);
      if (stav.pravitka) s.pravitka(box);
      if (prvni || novyPohled) { s.pohled(prvni ? 'iso' : 'ponech', box); prvni = false; } else s.prekresli();
    }
    function nastav(d, v = {}) { dily = d; volby = v; sestav(v.novyPohled); }
    function otoc(uhel) { fi = uhel; for (const g of skupiny) g.rotation.z = g.userData.w * fi; s.prekresli(); }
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
    return { nastav, otoc, pohled: jak => s.pohled(jak), prepni, png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, scena: s.scena };
  }
  window.PREVOD_NAHLED = { vytvorNahled };
})();
