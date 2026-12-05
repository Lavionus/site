/* Organické lampy – 3D náhled nad společnou scénou gen3d/scena.js.
   nastav(dily, {tisk, uhel, svetla, svit, jas, novyPohled}) – díly {poz, idx, barva}; v tiskové poloze volitelně převisy barevně;
   svit = rozsvícená lampa: svítící pás podél drážky, měkká záře (aditivně), bodová světla na tělo a stůl, ztlumená scéna.
   stitky = [{P, txt, druh: 'jazyk' | 'pata' | 'hrdlo' | 'spoj'}] – čísla jazyků a otvorů (přepínač „cisla“, nebo stitkyVzdy
   pro obrázky do návodu); popisky přes model (bez hloubkového testu), rozstrčené od sebe, s vodicí čárou ke kotvě. */
/* global THREE, G3D */
(function () {
  'use strict';
  function vytvor(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 0.92 });
    const stav = { hrany: true, rez: false, previsy: true, pravitka: false, cisla: false };
    const skStitky = new THREE.Group(); skStitky.renderOrder = 30; s.scena.add(skStitky);
    let dily = null, volby = {}, rozmer = 50, prvni = true;
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);
    // světla scény (kvůli ztlumení při rozsvícení)
    const svetlaSceny = [];
    s.scena.traverse(o => { if (o.isLight) svetlaSceny.push({ o, i: o.intensity }); });
    let bodova = [];
    const stul = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.92, metalness: 0 }));
    stul.visible = false; s.scena.add(stul);

    function geom(d) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(d.poz instanceof Float32Array ? d.poz : new Float32Array(d.poz), 3));
      g.setIndex(new THREE.BufferAttribute(d.idx, 1));
      return g;
    }
    /** Uvolní a znovu postaví štítky čísel (vlastní skupina mimo s.skupina – nepočítá se do obalu modelu). */
    function stitky() {
      for (const o of [...skStitky.children]) { skStitky.remove(o); if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }
      const seznam = (stav.cisla || volby.stitkyVzdy) && dily && dily.length ? (volby.stitky || []) : [];
      if (!seznam.length) return;
      const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
      const text = css('--text') || '#222', pozadi = css('--bg-panel') || '#fff', akcent = css('--accent') || '#2f6fd6', tlumena = css('--text-muted') || '#777';
      const h = Math.min(14, Math.max(5, rozmer * 0.045));
      // rozstrčit štítky, které by se překrývaly (ve 3D, o 1,35 výšky), kotva zůstane – vodicí čára
      const poz = seznam.map(q => new THREE.Vector3(q.P[0], q.P[1], q.P[2]));
      const min = h * 1.35;
      for (let it = 0; it < 40; it++) {
        let pohyb = false;
        for (let i = 0; i < poz.length; i++) for (let j = i + 1; j < poz.length; j++) {
          const d = new THREE.Vector3().subVectors(poz[j], poz[i]), l = d.length();
          if (l >= min) continue;
          if (l < 1e-6) d.set(1, 0.3, 0); d.normalize().multiplyScalar((min - l) / 2 + 0.01);
          poz[i].sub(d); poz[j].add(d); pohyb = true;
        }
        if (!pohyb) break;
      }
      const cary = [];
      seznam.forEach((q, i) => {
        const c = document.createElement('canvas'), x = c.getContext('2d'), px = 56;
        x.font = `700 ${px}px system-ui, sans-serif`;
        const w = Math.max(px + 16, Math.ceil(x.measureText(q.txt).width) + 30);
        c.width = w; c.height = px + 16;
        const r2 = c.height / 2, ram = q.druh === 'spoj' ? tlumena : akcent;
        x.beginPath(); x.moveTo(r2, 2); x.lineTo(w - r2, 2); x.arc(w - r2, r2, r2 - 2, -Math.PI / 2, Math.PI / 2); x.lineTo(r2, c.height - 2); x.arc(r2, r2, r2 - 2, Math.PI / 2, 3 * Math.PI / 2); x.closePath();
        x.fillStyle = pozadi; x.globalAlpha = 0.9; x.fill(); x.globalAlpha = 1;
        x.lineWidth = 5; x.strokeStyle = ram; if (q.druh === 'hrdlo') x.setLineDash([9, 6]); x.stroke(); x.setLineDash([]);
        x.font = `700 ${px}px system-ui, sans-serif`; x.fillStyle = text; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(q.txt, w / 2, c.height / 2 + 3);
        const tex = new THREE.CanvasTexture(c); tex.minFilter = THREE.LinearFilter;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
        sp.scale.set(h * c.width / c.height, h, 1); sp.position.copy(poz[i]); sp.renderOrder = 31;
        sp.userData.stitek = q.txt; sp.userData.druh = q.druh;
        skStitky.add(sp);
        if (poz[i].distanceTo(new THREE.Vector3(q.P[0], q.P[1], q.P[2])) > h * 0.3) cary.push(new THREE.Vector3(q.P[0], q.P[1], q.P[2]), poz[i]);
      });
      if (cary.length) {
        const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(cary), new THREE.LineBasicMaterial({ color: new THREE.Color(akcent), depthTest: false, transparent: true, opacity: 0.8 }));
        l.renderOrder = 30; skStitky.add(l);
      }
    }
    function sestav(novyPohled) {
      s.pravitka(null);   // pravítka uvolní i textury popisků (s.vycisti je jen odpojí – únik paměti GPU při každé přestavbě)
      s.vycisti();
      for (const b of bodova) { s.scena.remove(b); }
      bodova = [];
      const svit = !!(volby.svit && volby.svetla && !volby.tisk);
      for (const x of svetlaSceny) x.o.intensity = x.i * (svit ? 0.22 : 1);
      if (!dily || !dily.length) { stitky(); s.stin(null); stul.visible = false; s.prekresli(); return; }
      const box = new THREE.Box3();
      for (const d of dily) {
        const tridy = volby.tisk && stav.previsy ? G3D.tridyPrevisu(d.poz, d.idx, volby.uhel || 45) : null;
        // kostra stabilizace (d.troj = 1) modře – jiná barva než převisy (žlutá/červená) i díl
        const kostra = d.troj || null, barvaKostry = [0.29, 0.56, 0.85];
        const g = s.geometrie(d.poz, d.idx, { uhel: 32, barvaTroj: (tridy || kostra) && (t => (tridy && (tridy[t] === 1 || tridy[t] === 2) ? G3D.BARVY_TRID[tridy[t]] : kostra && kostra[t] ? barvaKostry : null)) });
        const mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.barva || '#e9e8e3'), roughness: svit ? 0.62 : 0.5, metalness: 0.02, clearcoat: svit ? 0.05 : 0.25, clearcoatRoughness: 0.6, clippingPlanes: rez() });
        if (tridy || kostra) {
          const c = new THREE.Color(d.barva || '#e9e8e3'), C = g.getAttribute('color').array, nT = d.idx.length / 3;
          for (let t = 0; t < nT; t++) if (!(tridy && (tridy[t] === 1 || tridy[t] === 2)) && !(kostra && kostra[t])) for (let k = 0; k < 3; k++) { C[9 * t + 3 * k] = c.r; C[9 * t + 3 * k + 1] = c.g; C[9 * t + 3 * k + 2] = c.b; }
          mat.color.set(0xffffff); mat.vertexColors = true;
        }
        const mesh = new THREE.Mesh(g, mat); mesh.userData.vlastniMat = true; mesh.userData.zakl = true;
        s.skupina.add(mesh);
        const vn = new THREE.Mesh(g, s.matVnitrek); vn.visible = stav.rez; vn.userData.vnitrek = true; vn.userData.model = false;
        s.skupina.add(vn);
        const mh = new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: svit ? s.matHrany.opacity * 0.35 : s.matHrany.opacity, clippingPlanes: rez() });
        const hr = s.hrany(d.poz, d.idx, 32, mh); hr.visible = stav.hrany; hr.userData.hrany = true; hr.userData.vlastniMat = true;
        s.skupina.add(hr);
        g.computeBoundingBox(); box.union(g.boundingBox);
      }
      if (svit) {
        const sv = volby.svetla, barva = new THREE.Color(sv.barva[0], sv.barva[1], sv.barva[2]), jas = (volby.jas ?? 100) / 100;
        const bila = barva.clone().lerp(new THREE.Color(1, 1, 1), 0.55);
        if (sv.pas.idx.length) {
          const m = new THREE.Mesh(geom(sv.pas), new THREE.MeshBasicMaterial({ color: bila, clippingPlanes: rez() }));
          m.userData.vlastniMat = true; m.userData.model = false; m.userData.zakl = true; s.skupina.add(m);   // zakl: řez se přepne i na pás
        }
        if (sv.halo.idx.length) {
          const m = new THREE.Mesh(geom(sv.halo), new THREE.MeshBasicMaterial({ color: barva, transparent: true, opacity: 0.26 * (0.5 + 0.5 * jas), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: rez() }));
          m.userData.vlastniMat = true; m.userData.model = false; m.userData.zakl = true; m.renderOrder = 2; s.skupina.add(m);
        }
        const n = Math.max(1, sv.body.length);
        for (const b of sv.body) {
          const l = new THREE.PointLight(barva, 2.2 * jas / Math.sqrt(n), Math.max(160, rozmer * 1.6), 1.4);
          l.position.set(b.P[0] + b.U[0] * 10, b.P[1] + b.U[1] * 10, b.P[2] + b.U[2] * 10);
          s.scena.add(l); bodova.push(l);
        }
        const vel = new THREE.Vector3(); box.getSize(vel);
        const rr = Math.max(vel.x, vel.y) * 1.6 + 60;
        stul.scale.set(rr, rr, 1); stul.position.set((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.min.z - 0.05); stul.visible = true;
      } else stul.visible = false;
      const vel = new THREE.Vector3(); box.getSize(vel);
      const novy = Math.max(vel.x, vel.y, vel.z, 10);
      s.mrizka(box, !!volby.tisk);
      s.stin(box, !volby.tisk && !svit);
      if (stav.pravitka) s.pravitka(box);
      // přepočet modelu pohled nemění (úhel, posun i přiblížení zůstanou, jak je uživatel nastavil – přání 4. 12.);
      // nový pohled jen při prvním zobrazení a při přepnutí režimu (Sestava/Díly/Tisk/Kalibrace) nebo předvolby
      rozmer = novy;   // dosah světel podle velikosti modelu
      stitky();
      if (prvni || novyPohled) { s.pohled(prvni ? 'iso' : 'ponech', box); prvni = false; }
      else s.prekresli();
    }
    function nastav(d, v = {}) { dily = d; volby = v; sestav(v.novyPohled); }
    function prepni(co, h) {
      stav[co] = h;
      if (co === 'previsy' || co === 'pravitka') { sestav(false); return; }
      if (co === 'cisla') { stitky(); s.prekresli(); return; }
      for (const o of s.skupina.children) {
        if (o.userData.hrany) { o.visible = stav.hrany; o.material.clippingPlanes = rez(); }
        if (o.userData.zakl) o.material.clippingPlanes = rez();
        if (o.userData.vnitrek) o.visible = stav.rez;
        if (o.material) o.material.needsUpdate = true;
      }
      s.prekresli();
    }
    // změna tématu: barvy scény i štítků
    const barvy = (...a) => { s.barvy(...a); if (skStitky.children.length) { stitky(); s.prekresli(); } };
    return { nastav, prepni, pohled: j => s.pohled(j), png: s.png, prekresli: s.prekresli, barvy, stav, scena: s, stitky: () => skStitky.children.filter(o => o.isSprite).map(o => ({ txt: o.userData.stitek, druh: o.userData.druh, P: o.position.toArray() })) };
  }
  window.ORL_NAHLED = { vytvor };
})();
