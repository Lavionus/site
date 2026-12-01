/* ============================================================
   neon_napisy/nahled.js – 3D náhled nad gen3d/scena.js: díly (převisy, řez, hrany) + pásek v drážce
   (volitelně „rozsvícený“ s měkkou září), kritická místa ohybu červeně, souběžné tahy oranžově.
   nastav(dily, {tisk, uhel, pasky, svit, barva, rmin, znacky}) ; prepni('hrany'|'rez'|'previsy'|'pravitka'|'pasek'|'svit'|'znacky', h)
   ============================================================ */
/* global THREE, G3D */
(function () {
  'use strict';
  function vytvorNahled(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.95, drzPohled: true, pohledy: { nahled: [-Math.PI / 2, 0.95] } });
    const stav = { hrany: true, rez: false, previsy: false, pravitka: false, pasek: true, svit: true, znacky: true };
    let dily = null, volby = {}, prvni = true;
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);

    /** Pásek: obdélníkový průřez šířka × výška podél trasy, barvy vrcholů (záře / kritická místa). */
    function geometriePasku(pk, barva, rmin, svit) {
      const b = pk.body, n = b.length, w = pk.sirka / 2, z0 = pk.z0 + 0.05, z1 = pk.z1;
      if (n < 2) return null;
      const poz = [], bar = [], idx = [];
      const c = new THREE.Color(barva), cervena = new THREE.Color(0xff2a2a), bila = new THREE.Color(svit ? barva : 0xf2f2ee);
      const hrana = svit ? c.clone().lerp(new THREE.Color(0xffffff), 0.55) : bila;
      const nb = [];
      for (let i = 0; i < n; i++) {
        const a = b[pk.uzavrena ? (i - 1 + n) % n : Math.max(0, i - 1)], d = b[pk.uzavrena ? (i + 1) % n : Math.min(n - 1, i + 1)];
        let tx = d[0] - a[0], ty = d[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        nb.push([-ty, tx]);
      }
      const m = pk.uzavrena ? n + 1 : n;
      for (let k = 0; k < m; k++) {
        const i = k % n, [x, y] = b[i], [nx, ny] = nb[i];
        const krit = pk.R && pk.R[i] < rmin * 0.97;
        const cTop = krit ? cervena : svit ? hrana : bila, cBok = krit ? cervena : svit ? c : bila;
        // 0 levý dole, 1 levý nahoře, 2 pravý nahoře, 3 pravý dole
        poz.push(x + nx * w, y + ny * w, z0, x + nx * w, y + ny * w, z1, x - nx * w, y - ny * w, z1, x - nx * w, y - ny * w, z0);
        for (const cc of [cBok, cTop, cTop, cBok]) bar.push(cc.r, cc.g, cc.b);
      }
      for (let k = 0; k < m - 1; k++) {
        const a = 4 * k, d = 4 * (k + 1);
        idx.push(a + 1, d + 1, d + 2, a + 1, d + 2, a + 2);   // horní plocha
        idx.push(a, d, d + 1, a, d + 1, a + 1);               // levý bok
        idx.push(a + 2, d + 2, d + 3, a + 2, d + 3, a + 3);   // pravý bok
      }
      if (!pk.uzavrena) {
        const e = 4 * (m - 1);
        idx.push(0, 1, 2, 0, 2, 3, e, e + 2, e + 1, e, e + 3, e + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(bar, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }
    /** Záře: široký průsvitný pás nad páskem (svítící hrana). */
    function geometrieZare(pk, sirka) {
      const b = pk.body, n = b.length, z = pk.z1 + 0.3, poz = [], idx = [], alfa = [];
      if (n < 2) return null;
      const m = pk.uzavrena ? n + 1 : n;
      for (let k = 0; k < m; k++) {
        const i = k % n, a = b[pk.uzavrena ? (i - 1 + n) % n : Math.max(0, i - 1)], d = b[pk.uzavrena ? (i + 1) % n : Math.min(n - 1, i + 1)];
        let tx = d[0] - a[0], ty = d[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        const [x, y] = b[i];
        poz.push(x - ty * sirka, y + tx * sirka, z, x, y, z + 0.1, x + ty * sirka, y - tx * sirka, z);
      }
      for (let k = 0; k < m - 1; k++) { const a = 3 * k, d = 3 * (k + 1); idx.push(a, d, d + 1, a, d + 1, a + 1, a + 1, d + 1, d + 2, a + 1, d + 2, a + 2); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
      // průhlednost přes barvu vrcholů: střed jasný, okraje do ztracena (MeshBasic s vertexColors + přechod)
      const C = [];
      for (let k = 0; k < m; k++) C.push(0, 0, 0, 1, 1, 1, 0, 0, 0);
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.setIndex(idx);
      void alfa;
      return g;
    }

    function sestav(novyPohled) {
      s.vycisti();
      if (!dily || !dily.length) { s.stin(null); s.prekresli(); return; }
      const box = new THREE.Box3();
      for (const d of dily) {
        const tridy = volby.tisk && stav.previsy ? G3D.tridyPrevisu(d.poz, d.idx, volby.uhel || 45) : null;
        const g = s.geometrie(d.poz, d.idx, { uhel: 30, barvaTroj: tridy && (t => (tridy[t] === 1 || tridy[t] === 2 ? G3D.BARVY_TRID[tridy[t]] : null)) });
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva || '#e9edf2'), roughness: 0.55, metalness: 0.02, clearcoat: 0.15, clearcoatRoughness: 0.6, clippingPlanes: rez() });
        if (tridy) {
          const c = new THREE.Color(d.barva || '#e9edf2'), C = g.getAttribute('color').array;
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
        g.computeBoundingBox(); box.union(g.boundingBox);
      }
      // pásek, záře a značky jen v montážní poloze
      if (!volby.tisk && volby.pasky && stav.pasek) {
        const svit = stav.svit;
        for (const pk of volby.pasky) {
          const g = geometriePasku(pk, volby.barva || '#ff2e88', volby.rmin || 0, svit);
          if (!g) continue;
          const mat = svit ? new THREE.MeshBasicMaterial({ vertexColors: true, clippingPlanes: rez() })
            : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0, clippingPlanes: rez() });
          const m = new THREE.Mesh(g, mat); m.userData.vlastniMat = true; m.userData.zakl = true; m.userData.model = false;
          s.skupina.add(m);
          if (svit) {
            const gz = geometrieZare(pk, pk.sirka * 1.6);
            const mz = new THREE.MeshBasicMaterial({ color: new THREE.Color(volby.barva || '#ff2e88'), vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: rez() });
            const z = new THREE.Mesh(gz, mz); z.userData.vlastniMat = true; z.userData.model = false; z.userData.zare = true;
            s.skupina.add(z);
          }
        }
      }
      if (!volby.tisk && volby.znacky && stav.znacky) {
        const zt = (volby.pasky && volby.pasky[0] ? volby.pasky[0].z1 : 10) + 2;
        const pridej = (x, y, r, barva) => {
          const g = new THREE.TorusGeometry(r, Math.max(0.35, r * 0.12), 8, 32);
          const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: barva, transparent: true, opacity: 0.9 }));
          m.position.set(x, y, zt); m.renderOrder = 5; m.userData.vlastniMat = true; m.userData.model = false;
          s.skupina.add(m);
        };
        for (const k of volby.znacky.kriticke || []) pridej(k.x, k.y, 4, 0xff2a2a);
        for (const k of volby.znacky.blizko || []) pridej(k.x, k.y, 3, 0xff9800);
      }
      const vel = new THREE.Vector3(); box.getSize(vel);
      s.mrizka(box, !!volby.tisk);
      s.stin(box, !volby.tisk);
      if (stav.pravitka) s.pravitka(box);
      if (prvni || novyPohled) { s.pohled(prvni ? (volby.tisk ? 'iso' : 'nahled') : 'ponech', box); prvni = false; }
      else s.prekresli();
    }
    function nastav(d, v = {}) { dily = d; volby = v; sestav(v.novyPohled); }
    function prepni(co, h) {
      stav[co] = h;
      if (co !== 'hrany' && co !== 'rez') { sestav(false); return; }
      for (const o of s.skupina.children) {
        if (o.userData.hrany) { o.visible = stav.hrany; o.material.clippingPlanes = rez(); }
        if (o.userData.zakl || o.userData.zare) o.material.clippingPlanes = rez();
        if (o.userData.vnitrek) o.visible = stav.rez;
        if (o.material) o.material.needsUpdate = true;
      }
      s.prekresli();
    }
    return { nastav, pohled: jak => s.pohled(jak), prepni, png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, scena: s.scena, s };
  }
  window.NEON_NAHLED = { vytvorNahled };
})();
