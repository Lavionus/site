/* ============================================================
   Reproboxy na míru – 3D náhled (three.js r128). Kreslí se jen při změně (šetří slabou grafiku).
   REPRO_NAHLED.pripoj(prvek) → {ukaz(bedna, navrh), nastav({rozlozit, rez, zezadu}), prekresli(), obrazek(), kroky(bedna, navrh, [{d, n}])} nebo null bez WebGL
   ============================================================ */
(function () {
  'use strict';
  function pripoj(box) {
    let rend; try { rend = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch (e) { return null; }
    rend.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); box.appendChild(rend.domElement); rend.domElement.style.touchAction = 'none';
    const scena = new THREE.Scene(), kam = new THREE.PerspectiveCamera(32, 1, 10, 20000), P = { az: 0.6, vy: 0.28, zoom: 1, rozlozit: 0, rez: false }; let kor = null, dosah = 600, ceka = false, data = null, stredY = 0;
    scena.add(new THREE.HemisphereLight(0xffffff, 0x5a5550, 0.75)); const sl = new THREE.DirectionalLight(0xffffff, 0.75); scena.add(sl);
    const mat = (c, o) => new THREE.MeshPhongMaterial(Object.assign({ color: c, shininess: 12, side: THREE.DoubleSide }, o));
    const BARVY = { mdf: 0xb98f62, preklizka: 0xe0c08a, dtd: 0xc4a77c, sparovka: 0xd09a58 };
    const M = { kov: mat(0x9aa0a6, { shininess: 60 }), membrana: mat(0x2b2d31, { side: THREE.DoubleSide }), guma: mat(0x17181a), trubka: mat(0x33363b, { side: THREE.DoubleSide }), kopule: mat(0xc9ccd1, { shininess: 90 }), hrana: new THREE.LineBasicMaterial({ color: 0x3a2a18, transparent: true, opacity: 0.55 }) };
    function teleso(t, W, H, D, m) {
      const sh = new THREE.Shape(t.obrys.map(([a, b]) => new THREE.Vector2(a, b)));
      for (const d of t.diry || []) { const p = new THREE.Path(); if (d.r) p.absarc(d.x, d.y, d.r, 0, Math.PI * 2, true); else { const a = d.w / 2, b = d.h / 2; p.moveTo(d.x - a, d.y - b); p.lineTo(d.x - a, d.y + b); p.lineTo(d.x + a, d.y + b); p.lineTo(d.x + a, d.y - b); p.closePath(); } sh.holes.push(p); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: t.b - t.a, bevelEnabled: false, curveSegments: 40 });
      if (t.osa === 'z') g.translate(-W / 2, -H / 2, D / 2 - t.b); else { g.rotateX(-Math.PI / 2); g.translate(-W / 2, t.a - H / 2, D / 2); }
      const o = new THREE.Mesh(g, m); o.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), M.hrana)); return o;
    }
    const otoc = (body, m, n = 48) => { const o = new THREE.Mesh(new THREE.LatheGeometry(body.map(([r, z]) => new THREE.Vector2(r, z)), n), m); o.rotation.x = Math.PI / 2; return o; };   // osa y → osa z (dopředu)
    function reproduktor(q, vys) {
      const g = new THREE.Group(), r = q.d / 2, v = q.vyrez / 2, h = q.hloubka;
      if (q.druh === 'pasiv') { g.add(otoc([[v * 0.97, 0], [v * 0.97, 5], [r, 4], [r, 0]], M.kov), otoc([[v * 0.74, 3], [v * 0.82, 9], [v * 0.92, 9], [v * 0.98, 4]], M.guma), otoc([[v * 0.74, 3], [v * 0.2, -2], [0, -2]], M.membrana), otoc([[0, 2], [v * 0.16, 1], [v * 0.16, -2]], M.kov, 24), otoc([[v * 0.96, 0], [v * 0.8, -h * 0.5], [v * 0.3, -h], [0, -h]], M.trubka)); return g; }
      if (vys) { g.add(otoc([[v * 0.5, 0], [v * 0.5, 4], [r, 4], [r, 0]], M.guma), otoc([[0, v * 0.32 + 2], [v * 0.2, v * 0.28 + 2], [v * 0.38, v * 0.12 + 2], [v * 0.45, 2]], M.kopule), otoc([[v * 0.9, 0], [v * 0.9, -h], [0, -h]], M.kov)); return g; }
      g.add(otoc([[v * 0.97, 0], [v * 0.97, 5], [r, 4], [r, 0]], M.kov), otoc([[v * 0.82, 3], [v * 0.87, 7], [v * 0.93, 7], [v * 0.98, 4]], M.guma), otoc([[v * 0.82, 3], [v * 0.27, -h * 0.34]], M.membrana), otoc([[0, -h * 0.24], [v * 0.15, -h * 0.26], [v * 0.27, -h * 0.34]], M.membrana),
        otoc([[v * 0.96, 0], [v * 0.9, -h * 0.25], [v * 0.62, -h * 0.55]], M.trubka), otoc([[0, -h * 0.55], [v * 0.62, -h * 0.55], [v * 0.62, -h], [0, -h]], M.kov)); return g;
    }
    /** jen = množina dílů k zobrazení, nove = zvýrazněné díly (obrázky postupu); bez nich se kreslí celá bedna. */
    function ukaz(B, N, jen, nove) {
      if (!jen) data = [B, N]; if (kor) { scena.remove(kor); kor.traverse((o) => o.geometry && o.geometry.dispose()); } kor = new THREE.Group(); scena.add(kor); if (!B || B.chyba) return prekresli();
      const { W, H, D } = B, dre = mat(BARVY[N.bedna.mat] || BARVY.mdf), svetle = mat(new THREE.Color(BARVY[N.bedna.mat] || BARVY.mdf).offsetHSL(0, 0, 0.07)), zvyr = mat(0x5aa0e8), je = (id) => !jen || jen.has(id), k = (jen ? 0 : P.rozlozit) * Math.max(W, H, D) * 0.45, ster = B.ster;
      const pos = (x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); kor.add(g); return g; };
      const celo = pos(0, 0, k * 1.5), zada = pos(0, 0, -k), L = pos(-k, 0, 0), R = pos(k, 0, 0), nah = pos(0, k * 0.8, 0), dol = pos(0, -k * 0.8, 0), vnitr = pos(0, 0, 0);
      for (const d of B.dily) if (je(d.id)) d.telesa.forEach((t, i) => { const p = d.telesa.length / 2; let s = vnitr; if (d.id === 'bok') s = i < p ? L : R; else if (d.id === 'dno') s = i < p ? dol : nah; else if (d.id === 'celo') s = celo; else if (d.id === 'zada') s = zada;
        if (P.rez && !jen && s === R) return; s.add(teleso(t, W, H, D, nove && nove.has(d.id) ? zvyr : d.id === 'vyztuha' || d.id === 'pricka' || d.id.startsWith('sterb') ? svetle : dre)); });
      const umisti = (q, sk, predni, o) => { o.position.set(q.x - W / 2, q.y - H / 2, predni ? D / 2 : -D / 2); if (!predni) o.rotation.y = Math.PI; sk.add(o); };
      for (const [seznam, sk, predni] of [[B.roz.celo, celo, true], [B.roz.zada, zada, false]]) for (const q of seznam) {
        if (!je(q.druh)) continue;
        if (q.druh === 'natrubek') { const g = new THREE.Group(), r = q.vyrez / 2, l = B.P.Lz; g.add(otoc([[r - N.port.stena, 2], [r, 3], [r + 4, 2], [r + 4, 0], [r, 0], [r, -l], [r - N.port.stena, -l], [r - N.port.stena, 2]], M.trubka)); umisti(q, sk, predni, g); }
        else if (q.druh === 'svorky') { const g = new THREE.Group(); g.add(otoc([[0, -12], [q.vyrez / 2 - 3, -12], [q.vyrez / 2, 0], [q.d / 2, 3], [q.d / 2, 0]], M.guma)); for (const s of [-1, 1]) { const o = otoc([[0, 8], [5, 8], [5, -12]], s < 0 ? M.kov : mat(0xb8323a), 16); o.position.x = s * 11; g.add(o); } umisti(q, sk, predni, g); }
        else { umisti(q, sk, predni, reproduktor(q, q.druh === 'vyskac')); if (N.iso && q.druh === 'bas' && je('bas2')) { const o = reproduktor(q); o.position.set(q.x - W / 2, q.y - H / 2, D / 2 + 10); o.rotation.y = Math.PI; sk.add(o); } } }
      // pásmová propust: měnič na příčce magnetem nahoru, zdvojený zdola zrcadlově
      if (je('bas')) for (const q of B.roz.pricka) { const o = reproduktor(q); o.position.set(q.x - W / 2, B.yPr + B.bedna.tl - H / 2, D / 2 - q.y); o.rotation.x = Math.PI / 2; vnitr.add(o); if (N.iso && je('bas2')) { const u = reproduktor(q); u.position.set(q.x - W / 2, B.yPr - H / 2, D / 2 - q.y); u.rotation.x = -Math.PI / 2; vnitr.add(u); } }
      dosah = Math.hypot(W, H, D) * (1 + (jen ? 0 : P.rozlozit) * 1.05); if (!jen) prekresli();
    }
    /** Obrázky postupu: pro každý krok {d: díly, n: nové} PNG; prázdné místo, kde krok obrázek nemá. */
    function kroky(B, N, seznam, w = 420, h = 320) {
      const S0 = Object.assign({}, P), v0 = rend.getSize(new THREE.Vector2()), pr = rend.getPixelRatio(), out = []; rend.setPixelRatio(1); rend.setSize(w, h, false);
      for (const k of seznam) { if (!k.d || !k.d.length) { out.push(null); continue; } const jen = new Set(k.d), celo = jen.has('celo'), zada = jen.has('zada'); Object.assign(P, { rez: false, zoom: 1.2, vy: 0.32, az: !celo || k.n.includes('celo') || (zada && !k.n.includes('zada')) ? 0.58 : Math.PI + 0.58 }); ukaz(B, N, jen, new Set(k.n)); kamera(w, h); rend.render(scena, kam); out.push(e.toDataURL('image/png')); }
      Object.assign(P, S0); rend.setPixelRatio(pr); if (v0.x) rend.setSize(v0.x, v0.y); if (data) ukaz(...data); return out;
    }
    function kresli() {
      ceka = false; const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      const v = rend.getSize(new THREE.Vector2()); if (v.x !== w || v.y !== h) rend.setSize(w, h); kamera(w, h); rend.render(scena, kam);
    }
    function kamera(w, h) {
      kam.aspect = w / h; kam.updateProjectionMatrix();
      const r = dosah / 2 / Math.sin(kam.fov * Math.PI / 360) / Math.min(1, w / h) * 1.16 / P.zoom, c = Math.cos(P.vy); kam.position.set(r * c * Math.sin(P.az), r * Math.sin(P.vy), r * c * Math.cos(P.az)); kam.lookAt(0, stredY, 0); sl.position.set(kam.position.x + r * 0.5, kam.position.y + r * 0.9, kam.position.z + r * 0.2);
    }
    const prekresli = () => { if (!ceka) { ceka = true; requestAnimationFrame(kresli); } };
    const prsty = new Map(); let roz0 = 0;
    const e = rend.domElement;
    e.addEventListener('pointerdown', (q) => { e.setPointerCapture(q.pointerId); prsty.set(q.pointerId, [q.clientX, q.clientY]); roz0 = 0; });
    e.addEventListener('pointermove', (q) => { const a = prsty.get(q.pointerId); if (!a) return; const b = [q.clientX, q.clientY]; prsty.set(q.pointerId, b);
      if (prsty.size === 1) { P.az -= (b[0] - a[0]) * 0.008; P.vy = Math.max(-1.4, Math.min(1.4, P.vy + (b[1] - a[1]) * 0.008)); } else { const [u, v] = [...prsty.values()], r = Math.hypot(u[0] - v[0], u[1] - v[1]); if (roz0) P.zoom = Math.max(0.4, Math.min(5, P.zoom * r / roz0)); roz0 = r; } prekresli(); });
    for (const n of ['pointerup', 'pointercancel']) e.addEventListener(n, (q) => { prsty.delete(q.pointerId); roz0 = 0; });
    e.addEventListener('wheel', (q) => { q.preventDefault(); P.zoom = Math.max(0.4, Math.min(5, P.zoom * Math.exp(-q.deltaY * 0.0012))); prekresli(); }, { passive: false });
    if (window.ResizeObserver) new ResizeObserver(prekresli).observe(box);
    return { ukaz, prekresli, kroky, nastav(o) { const zmena = 'rozlozit' in o || 'rez' in o; Object.assign(P, o); if (zmena && data) ukaz(...data); else prekresli(); }, P, obrazek() { kresli(); return e.toDataURL('image/png'); } };
  }
  window.REPRO_NAHLED = { pripoj };
})();
