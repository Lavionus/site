/* Sliceform – 3D náhled sestavy nad gen3d/scena.js (three r128, osa z nahoru).
   nastav(v, sit) – díly vytažené na tloušťku materiálu v rovinách plátů, barvy sad, původní model průhledně,
   postup(f) – animace skládání (0 = nic, 1 = sestaveno), vyber(id) – zvýraznění dílu, onVyber(id) – klik do scény,
   prepni(co, h) – hrany, model, řez, pravítka; dilyExport() – síť dílů pro STL/3MF (sestava). */
/* global THREE, G3D */
(function () {
  'use strict';
  const BARVY = { A: 0x4f86d9, B: 0xe08a2c, S: 0xe08a2c, R: 0x4f86d9, P: 0x3fa36b, N: 0x3fa36b, V: 0x8e6bd1 };
  const ease = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  function vytvor(kontejner) {
    const s = G3D.scena(kontejner, { odstup: 1.0, drzPohled: true, popis: '3D náhled sestavy – tažením otáčíte, kolečkem přibližujete, klik vybere plát' });
    const stav = { hrany: true, model: false, rez: false, pravitka: false };
    let kusy = [], model = null, prvni = true, box = null, vybrany = null, postupF = 1, posledniV = null;
    const api = { onVyber: null };
    const rez = () => (stav.rez ? [s.rovinaRezu] : []);

    function poradiAOffset(v) {
      const p = v.p, b = v.box, Hm = b[1][2] - b[0][2], L = Math.max(b[1][0] - b[0][0], b[1][1] - b[0][1]);
      const podle = new Map(v.platy.map(x => [x.id, x]));
      const ids = v.dily.map(d => d.id), sada = id => podle.get(v.dily.find(d => d.id === id).plat);
      const odStredu = a => { const out = []; let i = Math.floor((a.length - 1) / 2), j = i + 1; while (i >= 0 || j < a.length) { if (i >= 0) out.push(a[i--]); if (j < a.length) out.push(a[j++]); } return out; };
      const cislo = id => sada(id).cislo;
      const zSady = (...ss) => ids.filter(id => ss.includes(sada(id).sada)).sort((x, y) => cislo(x) - cislo(y) || (x < y ? -1 : 1));
      const nahoru = [0, 0, Hm * 1.15 + 20];
      if (p.druh === 'radial') {
        const P = zSady('P', 'N'), Rr = zSady('R');
        return P.map(id => ({ id, off: [0, 0, -Hm * 0.9 - 20] })).concat(Rr.map(id => { const U = sada(id).ram.U; return { id, off: [U[0] * (L * 0.75 + 20), U[1] * (L * 0.75 + 20), 0] }; }));
      }
      if (p.druh === 'vrstvy') return zSady('V').map(id => ({ id, off: [0, 0, Hm * 0.7 + 20] }));
      if (p.druh === 'pater' && p.pater.spoj === 'tyce') return zSady('A').map(id => ({ id, off: [-(sada(id).poloha - b[0][0]) - 40, 0, 0] }));
      const A = zSady('A'), B = zSady('B', 'S');
      const sk = new Map();
      for (const id of B) { const c = cislo(id); if (!sk.has(c)) sk.set(c, []); sk.get(c).push(id); }
      const Bs = odStredu([...sk.keys()].sort((x, y) => x - y)).flatMap(c => sk.get(c));
      return A.map(id => ({ id, off: nahoru })).concat(Bs.map(id => ({ id, off: nahoru })));
    }

    function tvar(K) {
      const k = K[0], sh = new THREE.Shape(k.v.map(q => new THREE.Vector2(q[0], q[1])));
      for (const d of k.d) sh.holes.push(new THREE.Path(d.map(q => new THREE.Vector2(q[0], q[1]))));
      return sh;
    }
    function maticePlatu(pl) {
      const U = new THREE.Vector3(...pl.ram.U), V = new THREE.Vector3(...pl.ram.V), N = new THREE.Vector3(...pl.ram.N);
      const O = new THREE.Vector3(...pl.ram.O);
      if (pl.zFyz !== undefined) O.z = pl.zFyz;   // vrstvy: skutečná výška stohu (n × tloušťka)
      O.addScaledVector(N, pl.slab[0]);
      return new THREE.Matrix4().makeBasis(U, V, N).setPosition(O);
    }

    function nastav(v, sit, volby = {}) {
      s.vycisti(); kusy = []; model = null; posledniV = v;
      if (!v) { s.stin(null); s.prekresli(); return; }
      const podle = new Map(v.platy.map(x => [x.id, x]));
      const poradi = poradiAOffset(v), mapaPoradi = new Map(poradi.map((x, i) => [x.id, i]));
      for (const d of v.dily) {
        const pl = podle.get(d.plat);
        const g = new THREE.ExtrudeGeometry(tvar(d.kus), { depth: pl.slab[1] - pl.slab[0], bevelEnabled: false, curveSegments: 1, steps: 1 });
        const mat = new THREE.MeshStandardMaterial({ color: BARVY[d.sada] || 0x888888, roughness: 0.75, metalness: 0, clippingPlanes: rez(), side: THREE.FrontSide });
        if (pl.sada === 'V') mat.color.offsetHSL(0, 0, (pl.cislo % 2 ? 0.06 : -0.04));
        const mesh = new THREE.Mesh(g, mat); mesh.userData.id = d.id; mesh.userData.vlastniMat = true;
        const vn = new THREE.Mesh(g, s.matVnitrek); vn.visible = stav.rez; vn.userData.vnitrek = true; vn.userData.model = false;
        const mh = new THREE.LineBasicMaterial({ color: s.matHrany.color, transparent: true, opacity: Math.min(0.55, s.matHrany.opacity + 0.15), clippingPlanes: rez() });
        const hr = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), mh); hr.visible = stav.hrany; hr.userData.hrany = true; hr.userData.vlastniMat = true;
        const sk = new THREE.Group(); sk.matrixAutoUpdate = false;
        const zakl = maticePlatu(pl);
        sk.matrix.copy(zakl);
        sk.add(mesh, vn, hr);
        s.skupina.add(sk);
        const pr = poradi[mapaPoradi.get(d.id)];
        kusy.push({ id: d.id, sk, mesh, zakl, off: pr ? pr.off : [0, 0, 0], i: mapaPoradi.has(d.id) ? mapaPoradi.get(d.id) : 0 });
      }
      // tyče, středový sloupek a kolíky (jen náhled – kupují se, neřežou)
      const valec = (r, a, b) => {
        const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A), L = d.length();
        const g = new THREE.CylinderGeometry(r, r, L, 24);
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xb9a27a, roughness: 0.55, metalness: 0.1, clippingPlanes: rez() }));
        m.userData.vlastniMat = true;
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        m.position.copy(A).add(Bv).multiplyScalar(0.5);
        s.skupina.add(m);
      };
      const Hm = v.box[1][2] - v.box[0][2];
      if (v.p.druh === 'radial' && v.p.radial.spoj === 'sloupek') valec(v.p.radial.tyc / 2, [0, 0, -8], [0, 0, Hm + 8]);
      for (const t of v.tyce || []) valec(t.d / 2, [t.od - 8, t.u, t.v], [t.do + 8, t.u, t.v]);
      for (const k of v.koliky || []) {
        const z0 = podle.get(k.od), z1 = podle.get(k.do);
        if (z0 && z1) valec(k.d / 2, [k.u, k.v, z0.zFyz + 0.5], [k.u, k.v, z1.zFyz + (z1.slab[1] - z1.slab[0]) - 0.5]);
      }
      if (sit) {
        const g = s.geometrie(sit.poz, sit.idx, { uhel: 35 });
        const mat = new THREE.MeshStandardMaterial({ color: 0x9aa6b8, transparent: true, opacity: 0.2, depthWrite: false, roughness: 0.6, clippingPlanes: rez() });
        model = new THREE.Mesh(g, mat); model.visible = stav.model; model.userData.vlastniMat = true; model.userData.model = false; model.renderOrder = 2;
        s.skupina.add(model);
      }
      box = new THREE.Box3();
      s.skupina.updateMatrixWorld(true);
      for (const k of kusy) box.expandByObject(k.mesh);
      if (box.isEmpty() && sit) box.setFromObject(model);
      s.mrizka(box, true, 0.25);
      s.stin(box, true);
      if (stav.pravitka) s.pravitka(box);
      postup(postupF, true);
      if (prvni || volby.novyPohled) { s.pohled('iso', box); prvni = false; } else s.prekresli();
      vyber(vybrany);
    }
    function postup(f, tiche) {
      postupF = Math.max(0, Math.min(1, f));
      const N = kusy.length;
      for (const k of kusy) {
        const lok = Math.max(0, Math.min(1, postupF * N - k.i)), e = ease(lok);
        k.sk.visible = postupF >= 1 || lok > 0;
        const m = k.zakl.clone(), x = 1 - e;
        m.elements[12] += k.off[0] * x; m.elements[13] += k.off[1] * x; m.elements[14] += k.off[2] * x;
        k.sk.matrix.copy(m); k.sk.matrixWorldNeedsUpdate = true;
      }
      if (!tiche) s.prekresli();
    }
    function vyber(id) {
      vybrany = id;
      for (const k of kusy) {
        const ano = id && k.id === id;
        k.mesh.material.emissive.setHex(ano ? 0xc24e00 : 0x000000);
        k.mesh.material.opacity = id && !ano ? 0.3 : 1;
        k.mesh.material.transparent = !!(id && !ano);
        k.mesh.material.depthWrite = !(id && !ano);
        k.mesh.renderOrder = ano ? 1 : 0;
        k.mesh.material.needsUpdate = true;
      }
      s.prekresli();
    }
    function prepni(co, h) {
      stav[co] = h;
      if (co === 'pravitka') { s.pravitka(h && box ? box : null); return; }
      s.skupina.traverse(o => {
        if (o.userData.hrany) o.visible = stav.hrany;
        if (o.userData.vnitrek) o.visible = stav.rez;
        if (o.material && o.userData.vlastniMat) { o.material.clippingPlanes = rez(); o.material.needsUpdate = true; }
      });
      if (model) model.visible = stav.model;
      s.prekresli();
    }
    // klik bez tažení = výběr dílu
    let dolu = null;
    s.platno.addEventListener('pointerdown', e => { dolu = [e.clientX, e.clientY]; });
    s.platno.addEventListener('pointerup', e => {
      if (!dolu || Math.hypot(e.clientX - dolu[0], e.clientY - dolu[1]) > 4) { dolu = null; return; }
      dolu = null;
      const r = s.platno.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), s.kamera);
      const zasah = ray.intersectObjects(kusy.filter(k => k.sk.visible).map(k => k.mesh), false).find(z => !stav.rez || z.point.y >= -1e-6);
      if (api.onVyber) api.onVyber(zasah ? zasah.object.userData.id : null);
    });
    /** Síť dílů v sestavené poloze (pro STL/3MF): [{nazev, jmeno, poz, idx, barva}] */
    function dilyExport() {
      return kusy.map(k => {
        const g = k.mesh.geometry.clone(); g.applyMatrix4(k.zakl);
        const P = g.attributes.position.array, mapa = new Map(), poz = [], idx = [];
        for (let i = 0; i < P.length; i += 3) {
          const kl = Math.round(P[i] * 1e4) + ',' + Math.round(P[i + 1] * 1e4) + ',' + Math.round(P[i + 2] * 1e4);
          let j = mapa.get(kl);
          if (j === undefined) { j = poz.length / 3; mapa.set(kl, j); poz.push(P[i], P[i + 1], P[i + 2]); }
          idx.push(j);
        }
        const tri = [];
        for (let t = 0; t < idx.length; t += 3) if (idx[t] !== idx[t + 1] && idx[t + 1] !== idx[t + 2] && idx[t] !== idx[t + 2]) tri.push(idx[t], idx[t + 1], idx[t + 2]);
        g.dispose();
        const c = k.mesh.material.color;
        return { nazev: k.id, jmeno: k.id, poz: new Float32Array(poz), idx: new Uint32Array(tri), barva: '#' + c.getHexString() };
      });
    }
    const pohled = jak => s.pohled(jak, box && !box.isEmpty() ? box : undefined);
    Object.assign(api, { nastav, postup, vyber, prepni, pohled, dilyExport, png: s.png, prekresli: s.prekresli, barvy: s.barvy, stav, scena: s });
    Object.defineProperty(api, 'pocet', { get: () => kusy.length });   // Object.assign by getter jen jednou vyhodnotil
    Object.defineProperty(api, 'v', { get: () => posledniV });
    return api;
  }
  window.SLF_NAHLED = { vytvor, BARVY };
})();
