/* ============================================================
   Dřevěné mlýnské převody – 3D náhled nad gen3d/scena.js (three.js r128).
   const n = DPREV_NAHLED.vytvor(kontejner)
     n.nastav(model, p, o)      – model z DPREV_STAVBA.postav (null = prázdno); pohled a rozložení zůstanou
     n.rozlozeni(0–1), n.pootoc(φ), n.bez(ano, krat)  – rozložení na díly, natočení, chod
     n.ukaz({kolo, past, hridele, ram, hrany}), n.zvyrazni([jména dílů] | null), n.pohled(jméno), n.png()
   Palce, cévy a kolíky jsou InstancedMesh (jeden díl, mnoho míst). Kresba dřeva je prostorový vzor podél let dílu,
   počítaný ve shaderu z místních souřadnic – žádné textury ani UV.
   ============================================================ */
/* global THREE, G3D, DPREV_STAVBA */
(function () {
  'use strict';
  const { nas, posun } = DPREV_STAVBA.matice, PI = Math.PI;

  /** Směr let = nejdelší hlavní osa dílu (mocninná metoda nad vrcholy). */
  function smerLet(poz) {
    const n = poz.length / 3, t = [0, 0, 0], C = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) t[j] += poz[3 * i + j] / n;
    for (let i = 0; i < n; i++) { const x = poz[3 * i] - t[0], y = poz[3 * i + 1] - t[1], z = poz[3 * i + 2] - t[2]; C[0] += x * x; C[1] += x * y; C[2] += x * z; C[3] += y * y; C[4] += y * z; C[5] += z * z; }
    let v = [0.61, 0.53, 0.59];
    for (let k = 0; k < 40; k++) { const w = [C[0] * v[0] + C[1] * v[1] + C[2] * v[2], C[1] * v[0] + C[3] * v[1] + C[4] * v[2], C[2] * v[0] + C[4] * v[1] + C[5] * v[2]], l = Math.hypot(...w) || 1; v = w.map(x => x / l); }
    return { smer: v, stred: t };
  }

  function vytvor(kontejner) {
    const s = G3D.scena(kontejner, { popis: '3D náhled převodu – tažením otáčíte, kolečkem přibližujete, pravým tlačítkem posouváte', drzPohled: true, odstup: 0.8 });
    const rozdil = s.renderer.capabilities.isWebGL2;   // kresba potřebuje fwidth
    const stav = { model: null, p: null, o: null, e: 0, fi: 0, bezi: false, krat: 1, kolo: true, past: true, hridele: true, ram: true, hrany: true, zvyr: null };
    let skup = {}, dily = [], prvni = true, posledni = 0;

    function material(d, P) {
      const kov = d.druh === 'kov', m = new THREE.MeshStandardMaterial({ color: new THREE.Color(d.barva), roughness: kov ? 0.45 : 0.82, metalness: kov ? 0.55 : 0 });
      if (!kov) m.color.multiplyScalar(0.8);   // světla scény by světlé dřevo vybělila
      if (d.odstin) m.color.multiplyScalar(0.93);
      if (kov || !rozdil) return m;
      const L = smerLet(d.poz), g = /kotouc|celo/.test(d.jmeno) ? [1, 0, 0] : L.smer;   // kotouč a čela: léta v rovině desky
      const pom = Math.abs(g[2]) < 0.8 ? [0, 0, 1] : [1, 0, 0], u = [g[1] * pom[2] - g[2] * pom[1], g[2] * pom[0] - g[0] * pom[2], g[0] * pom[1] - g[1] * pom[0]], lu = Math.hypot(...u), U = u.map(x => x / lu), V = [g[1] * U[2] - g[2] * U[1], g[2] * U[0] - g[0] * U[2], g[0] * U[1] - g[1] * U[0]];
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, { uLet: { value: new THREE.Vector3(...g) }, uU: { value: new THREE.Vector3(...U) }, uV: { value: new THREE.Vector3(...V) }, uS: { value: new THREE.Vector3(...L.stred) }, uK: { value: 1 / (0.085 * P) }, uP: { value: 1 / P } });
        sh.vertexShader = 'varying vec3 vMist; varying float vKus;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vMist = position;\n#ifdef USE_INSTANCING\n vKus = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719)) * 0.013) * 437.585);\n#else\n vKus = 0.35;\n#endif');
        sh.fragmentShader = `varying vec3 vMist; varying float vKus; uniform vec3 uLet, uU, uV, uS; uniform float uK, uP;
          float hs(vec2 q) { return fract(sin(dot(q, vec2(41.3, 289.1))) * 9145.7); }
          float sum(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + vec2(1.0, 1.0)), f.x), f.y); }
          ` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          { vec3 q = vMist - uS; float l = dot(q, uLet) * uP, a = dot(q, uU), b = dot(q, uV);
            a += (0.55 + vKus * 1.3) / uP; b += (vKus - 0.5) / uP;   // dřeň mimo díl
            float r = length(vec2(a, b)) * uK + 1.4 * sum(vec2(l * 0.5 + vKus * 9.0, a * uP * 1.5)) + 0.35 * sum(vec2(l * 1.7, b * uP * 5.0));
            float w = fwidth(r), kr = fract(r), let1 = smoothstep(0.0, 0.75, kr) * (1.0 - smoothstep(0.88, 1.0, kr));
            let1 = mix(let1, 0.42, smoothstep(0.25, 0.8, w));
            float vl = sum(vec2(l * 2.0, dot(vec2(a, b), vec2(0.7, 0.72)) * uK * 7.0)); vl = mix(vl, 0.5, smoothstep(0.15, 0.6, w));
            diffuseColor.rgb *= (0.94 + 0.12 * vKus) * mix(1.06, 0.74, let1) * (0.95 + 0.1 * vl); }`);
      };
      return m;
    }

    // u velkých kol by posun o pár roztečí nebyl vidět, proto roste s počtem palců
    const maticeKusu = (d, k, e) => { const a = d.posuny ? d.posuny[k] : d.posun; e *= Math.max(1, Math.min(3.2, stav.o.N2 / 22)); if (!e) return d.kusy[k]; const T = posun(a[0] * e, a[1] * e, a[2] * e); return d.vlastniOsa ? nas(d.kusy[k], T) : nas(T, d.kusy[k]); };

    function rozmisti() {
      const M = new THREE.Matrix4();
      for (const q of dily) {
        q.d.kusy.forEach((_, k) => { M.fromArray(maticeKusu(q.d, k, stav.e)); q.sit.setMatrixAt(k, M); });
        q.sit.instanceMatrix.needsUpdate = true;
        // hrany všech kusů v jednom objektu
        const H = q.hrany0, n = H.length / 3, P = q.cary.geometry.attributes.position.array;
        q.d.kusy.forEach((_, k) => { const T = maticeKusu(q.d, k, stav.e); for (let i = 0; i < n; i++) { const x = H[3 * i], y = H[3 * i + 1], z = H[3 * i + 2], o = 3 * (k * n + i); for (let j = 0; j < 3; j++) P[o + j] = T[j] * x + T[4 + j] * y + T[8 + j] * z + T[12 + j]; } });
        q.cary.geometry.attributes.position.needsUpdate = true;
      }
    }
    function pootoc(fi) {
      stav.fi = fi; if (!stav.model) return;
      const S = stav.model.sestava(fi);
      for (const k of Object.keys(skup)) { skup[k].matrix.fromArray(S[k]); skup[k].matrixWorldNeedsUpdate = true; }
    }
    /** Obal sestavy (InstancedMesh ho sám nezná) včetně rozložení. */
    function obal(jen) {
      const b = new THREE.Box3(), S = stav.model.sestava(0), v = new THREE.Vector3(), M = new THREE.Matrix4();
      for (const { d } of dily) {
        if (jen && !jen(d)) continue;
        const o = G3D.obal(d.poz);
        d.kusy.forEach((_, k) => { M.fromArray(nas(S[d.skupina], maticeKusu(d, k, stav.e))); for (let i = 0; i < 8; i++) b.expandByPoint(v.set(o[i & 1 ? 3 : 0], o[i & 2 ? 4 : 1], o[i & 4 ? 5 : 2]).applyMatrix4(M)); });
      }
      return b;
    }
    function viditelnost() {
      const vid = { kolo: stav.kolo, past: stav.past, h2: stav.hridele, h1: stav.hridele, ram: stav.ram && !stav.zblizka };   // při pohledu na záběr by rám stál před kamerou
      for (const k of Object.keys(skup)) skup[k].visible = vid[k];
      for (const q of dily) {
        const z = stav.zvyr, je = z && z.includes(q.d.rod || q.d.jmeno);
        q.sit.material.transparent = !!z && !je; q.sit.material.opacity = z && !je ? 0.16 : 1; q.sit.material.depthWrite = !z || !!je; q.sit.material.needsUpdate = true;
        q.cary.visible = stav.hrany && (!z || je);
      }
      s.prekresli();
    }
    function nastav(model, p, o) {
      for (const q of dily) q.sit.dispose();
      s.vycisti(); dily = []; skup = {};
      const jiny = !stav.p || !p || stav.p.druh !== p.druh, pred = stav.velikost;
      stav.model = model; stav.p = p; stav.o = o;
      if (!model) { s.stin(null); s.prekresli(); return; }
      for (const k of ['kolo', 'past', 'h2', 'h1', 'ram']) { const g = new THREE.Group(); g.matrixAutoUpdate = false; skup[k] = g; s.skupina.add(g); }
      for (const d of model.dily) {
        const sit = new THREE.InstancedMesh(s.geometrie(d.poz, d.idx, { uhel: 32 }), material(d, o.p), d.kusy.length);
        sit.frustumCulled = false; sit.userData.vlastniMat = true;
        const gi = new THREE.BufferGeometry(); gi.setAttribute('position', new THREE.BufferAttribute(d.poz, 3)); gi.setIndex(new THREE.BufferAttribute(d.idx, 1));
        const eg = new THREE.EdgesGeometry(gi, 32), hrany0 = eg.attributes.position.array; gi.dispose(); eg.dispose();
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(hrany0.length * d.kusy.length), 3));
        const cary = new THREE.LineSegments(g, s.matHrany); cary.frustumCulled = false;
        skup[d.skupina].add(sit, cary); dily.push({ d, sit, cary, hrany0 });
      }
      rozmisti(); pootoc(stav.fi); viditelnost();
      const b = obal(), v = new THREE.Vector3(); b.getSize(v); s.stin(b, true); stav.velikost = v.length();
      if (prvni || jiny || Math.abs(stav.velikost / pred - 1) > 0.25) pohled(prvni || jiny ? 'iso' : 'ponech'); else s.prekresli();
      prvni = false;
    }
    function rozlozeni(e) { stav.e = Math.max(0, Math.min(1, e)); if (!stav.model) return; rozmisti(); s.stin(obal(), true); s.prekresli(); }
    /** Pohledy: iso, shora, zepredu (od pastorku), zboku, zespodu, zaber (zblízka na záběr), ponech. */
    function pohled(jak) {
      if (!stav.model) return;
      const zbl = jak === 'zaber' || (jak === 'ponech' && stav.zblizka); if (zbl !== !!stav.zblizka) { stav.zblizka = zbl; viditelnost(); }
      if (jak !== 'zaber') { const b = obal(); if (stav.o.st) { const v = new THREE.Vector3(); b.getSize(v); b.expandByScalar(0.07 * v.length()); } s.pohled(jak, b); return; }
      const o = stav.o, P = o.p, c = o.celni ? [0, stav.p.kolo.B / 2, o.R2] : [0, -(o.s + o.R1 * 0.15), o.zc], r = 1.75 * P;
      s.pohled({ azimut: o.celni ? -PI / 2 + 0.35 : -0.35, elevace: o.celni ? 0.18 : 0.42 }, new THREE.Box3(new THREE.Vector3(c[0] - r, c[1] - r, c[2] - r), new THREE.Vector3(c[0] + r, c[1] + r, c[2] + r)));
    }
    function krok(t) {
      if (!stav.bezi) return;
      requestAnimationFrame(krok);
      const dt = Math.min(0.1, (t - posledni) / 1000); posledni = t;
      if (!stav.model || !kontejner.clientWidth || dt <= 0) return;
      pootoc((stav.fi + dt * stav.p.prevod.n * 2 * PI / 60 * stav.krat) % (2 * PI * stav.o.N1));
      s.snimek();
    }
    function bez(ano, krat) {
      if (krat) stav.krat = krat;
      if (ano && !stav.bezi) { stav.bezi = true; posledni = performance.now(); requestAnimationFrame(krok); } else if (!ano) stav.bezi = false;
    }
    return {
      s, stav, nastav, rozlozeni, bez, pohled, obal,
      pootoc: fi => { pootoc(fi); s.prekresli(); },
      ukaz: z => { if ('ram' in z) stav.zblizka = false; Object.assign(stav, z); viditelnost(); },
      zvyrazni: z => { stav.zvyr = z && z.length ? z : null; viditelnost(); },
      barvy: s.barvy, png: s.png,
      get pocet() { return dily.reduce((n, q) => n + q.d.kusy.length, 0); },
    };
  }
  window.DPREV_NAHLED = { vytvor };
})();
