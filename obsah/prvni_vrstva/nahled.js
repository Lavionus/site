/* Kalibrace první vrstvy – 3D náhled nad gen3d/scena.js.
   nastav(dily, {W, D, H, mista, srouby, barvy}) – díly leží na podložce; kolem nich deska tiskárny, obrys tiskové plochy,
   šrouby rovnání a popisky měřicích míst (sprity). Model je tenký – převýšení zvětší výšku jen v náhledu. */
/* global THREE, G3D */
(function () {
  'use strict';
  const PREVYSENI = 8;
  function vytvorNahled(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.82, drzPohled: true, popis: '3D náhled testu na podložce – tažením otáčíte, kolečkem přibližujete, pravým tlačítkem posouváte' });
    const stav = { hrany: true, pravitka: false, podlozka: true, mista: true, prevyseni: false };
    let dily = null, v = {}, prvni = true, textury = [];

    /** Sprite s textem (popisek místa / šroubu); výška v mm. */
    function popisek(text, barva, pozadi, vyska) {
      const c = document.createElement('canvas'), g = c.getContext('2d'), px = 48;
      g.font = `600 ${px}px system-ui, sans-serif`;
      const sir = Math.ceil(g.measureText(text).width) + 24;
      c.width = sir; c.height = px + 20;
      g.font = `600 ${px}px system-ui, sans-serif`;
      g.fillStyle = pozadi; const r = 14;
      g.beginPath(); g.moveTo(r, 0); g.arcTo(sir, 0, sir, c.height, r); g.arcTo(sir, c.height, 0, c.height, r); g.arcTo(0, c.height, 0, 0, r); g.arcTo(0, 0, sir, 0, r); g.fill();
      g.fillStyle = barva; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, sir / 2, c.height / 2 + 2);
      const tex = new THREE.CanvasTexture(c); textury.push(tex);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      sp.scale.set(vyska * sir / c.height, vyska, 1); sp.renderOrder = 5;
      sp.userData.vlastniMat = true; sp.userData.model = false;
      return sp;
    }

    function sestav(novyPohled) {
      for (const t of textury) t.dispose();
      textury = [];
      s.vycisti();
      if (!dily || !dily.length) { s.stin(null); s.prekresli(); return; }
      const f = stav.prevyseni ? PREVYSENI : 1, B = v.barvy || {};
      const W = v.W, D = v.D, H = v.H, okr = Math.max(8, Math.min(W, D) * 0.05);
      const modelBox = new THREE.Box3();
      for (const d of dily) {
        const g = s.geometrie(d.poz, d.idx, { uhel: 30 });
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva || '#4F86D9'), roughness: 0.5, metalness: 0.02, clearcoat: 0.2 });
        const mesh = new THREE.Mesh(g, mat); mesh.userData.vlastniMat = true; mesh.scale.z = f;
        s.skupina.add(mesh);
        const mh = new THREE.LineBasicMaterial({ color: s.matHrany ? s.matHrany.color : 0x0b1a33, transparent: true, opacity: 0.45 });
        const hr = s.hrany(d.poz, d.idx, 30, mh); hr.visible = stav.hrany; hr.userData.hrany = true; hr.userData.vlastniMat = true; hr.scale.z = f;
        s.skupina.add(hr);
        g.computeBoundingBox(); modelBox.union(g.boundingBox);
      }
      modelBox.max.z = modelBox.min.z + (modelBox.max.z - modelBox.min.z) * f;
      const celek = new THREE.Box3(new THREE.Vector3(-W / 2 - okr, -D / 2 - okr, -2), new THREE.Vector3(W / 2 + okr, D / 2 + okr, Math.max(H * f, 2)));
      if (stav.podlozka) {
        // deska tiskárny a obrys tiskové plochy
        const deska = new THREE.Mesh(new THREE.BoxGeometry(W + 2 * okr, D + 2 * okr, 2),
          new THREE.MeshStandardMaterial({ color: new THREE.Color(B.deska || '#2b2f36'), roughness: 0.85, metalness: 0.1, transparent: true, opacity: 0.82, depthWrite: false }));   // zespodu prosvítá test
        deska.position.set(0, 0, -1.005); deska.userData.vlastniMat = true; deska.userData.model = false;
        s.skupina.add(deska);
        const obr = new THREE.BufferGeometry().setFromPoints([[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2], [-W / 2, -D / 2]].map(([x, y]) => new THREE.Vector3(x, y, 0.01)));
        const cara = new THREE.Line(obr, new THREE.LineBasicMaterial({ color: new THREE.Color(B.obrys || '#6aa6fd'), transparent: true, opacity: 0.8 }));
        cara.userData.vlastniMat = true; cara.userData.model = false; s.skupina.add(cara);
        // šipka „vpředu“ u předního okraje
        const sp = popisek('▼ vpředu', B.popisText || '#fff', B.popisPozadi || 'rgba(0,0,0,.55)', Math.max(5, Math.min(W, D) * 0.035));
        sp.position.set(0, -D / 2 - okr * 0.55, 0.5); s.skupina.add(sp);
        for (const sr of v.srouby || []) {
          const k = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 1.2, 24), new THREE.MeshStandardMaterial({ color: new THREE.Color(B.sroub || '#c9ced6'), metalness: 0.6, roughness: 0.35 }));
          k.rotation.x = Math.PI / 2; k.position.set(sr.x, sr.y, 0.2); k.userData.vlastniMat = true; k.userData.model = false;
          s.skupina.add(k);
          const t = popisek(sr.id, B.popisText || '#fff', B.sroubPozadi || 'rgba(120,80,0,.8)', Math.max(4, Math.min(W, D) * 0.03));
          t.position.set(sr.x, sr.y, 4); s.skupina.add(t);
          celek.expandByPoint(new THREE.Vector3(sr.x, sr.y, 0));
        }
      }
      if (stav.mista) for (const m of v.mista || []) {
        const t = popisek(m.text || m.id, B.popisText || '#fff', m.pozadi || B.popisPozadi || 'rgba(0,0,0,.6)', Math.max(4, Math.min(W, D) * 0.032));
        t.position.set(m.x, m.y, H * f + Math.max(3, Math.min(W, D) * 0.02)); s.skupina.add(t);
      }
      s.stin(null);
      if (stav.pravitka) s.pravitka(modelBox);
      if (prvni || novyPohled) { s.pohled(prvni ? 'iso' : 'ponech', celek); prvni = false; }
      else s.prekresli();
      posledni = celek;
    }
    let posledni = null;
    function nastav(d, volby = {}) { dily = d; v = volby; sestav(volby.novyPohled); }
    function prepni(co, h) {
      stav[co] = h;
      if (co === 'hrany') { for (const o of s.skupina.children) if (o.userData.hrany) o.visible = h; s.prekresli(); return; }
      sestav(false);
    }
    const pohled = jak => s.pohled(jak, posledni || undefined);
    return { nastav, pohled, prepni, png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, ovl: s.ovl };
  }
  window.PRVV_NAHLED = { vytvorNahled, PREVYSENI };
})();
