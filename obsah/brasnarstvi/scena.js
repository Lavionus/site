/* brasnarstvi/scena.js – 3D náhled složeného výrobku (three r128): skutečné vrstvy kůže, nitě a obsah.
   const s = BRASNA_SCENA(prvek, {zmena}); s.nastav(r, {u, e, naplne}); s.u (0 otevřeno – 1 složeno), s.e (rozložení vrstev 0–1), s.cely(), s.png(),
   s.snimek(stav, w, h) = obrázek jednoho kroku postupu (stav z BRASNA.stavyKroku) */
/* global THREE, PLOCHY, BRASNA_RAZBA */
window.BRASNA_SCENA = function (el) {
  'use strict';
  const r3 = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), sc = new THREE.Scene(), kam = new THREE.PerspectiveCamera(28, 1, 1, 20000), sk = new THREE.Group();
  r3.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r3.domElement.style.touchAction = 'none'; el.appendChild(r3.domElement); sc.add(sk);
  sc.add(new THREE.HemisphereLight(0xffffff, 0x8d8378, 0.78)); const sv = new THREE.DirectionalLight(0xfff3e0, 0.62), sv2 = new THREE.DirectionalLight(0xdfe8ff, 0.18); sc.add(sv, sv.target, sv2, sv2.target);
  r3.shadowMap.enabled = true; r3.shadowMap.type = THREE.PCFSoftShadowMap; sv.castShadow = true; sv.shadow.mapSize.set(2048, 2048);
  let R = null, K = [], N = [], az = 0.45, el0 = 0.35, zoom = 1, posX = 0, posY = 0, stred = new THREE.Vector3(), polomer = 100, dal = 0, ceka = false; const api = { u: 1, e: 0, naplne: true };
  /* povrch kůže: jemná zrnitost a skvrny */
  const zrno = (() => {
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), h = PLOCHY.nahoda(7), D = x.createImageData(N, N), V = new Float32Array(N * N);
    for (const [m, sila] of [[4, 5], [9, 4], [22, 3]]) { const G = Array.from({ length: m * m }, () => h() * 2 - 1), s = u => u * u * (3 - 2 * u); for (let y = 0; y < N; y++) for (let q = 0; q < N; q++) { const a = q * m / N, b = y * m / N, i = Math.floor(a), j = Math.floor(b), u = s(a - i), v = s(b - j), g = (p, r) => G[((r % m) * m) + p % m]; V[y * N + q] += sila * ((g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v); } }
    for (let i = 0; i < N * N; i++) { const v = 238 + V[i] + (h() - 0.5) * 9; D.data[4 * i] = v; D.data[4 * i + 1] = v; D.data[4 * i + 2] = v; D.data[4 * i + 3] = 255; } x.putImageData(D, 0, 0);
    for (let i = 0; i < 9000; i++) { x.fillStyle = h() < 0.6 ? 'rgba(60,35,15,.10)' : 'rgba(255,255,255,.14)'; x.fillRect(h() * N, h() * N, 1 + h() * 1.6, 1); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
  })();
  const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);

  /* záběr: celý výrobek v základním pohledu mezi lištou nahoře a ovládáním dole */
  const tg = Math.tan(kam.fov * Math.PI / 360), pruh = (w, h) => (stav ? [14, 14] : h > 260 ? [56, w < 420 ? 84 : 50] : [10, 10]); let body = [], velikost = '';
  function zamer(w, h) {
    const [a, e] = pohledy[druh] || [0.4, 0.3], c = Math.cos(e), P = [c * Math.sin(a), Math.sin(e), c * Math.cos(a)], X = [Math.cos(a), 0, -Math.sin(a)], Y = [P[1] * X[2] - P[2] * X[1], P[2] * X[0] - P[0] * X[2], P[0] * X[1] - P[1] * X[0]], s = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], B = body.map(b => [s(b, X), s(b, Y), s(b, P)]), q = [0, 1, 2].map(i => { let lo = 1e9, hi = -1e9; for (const b of B) { lo = Math.min(lo, b[i]); hi = Math.max(hi, b[i]); } return (lo + hi) / 2; });
    const [n, d] = pruh(w, h), fy = tg * (h - n - d) / h * 0.96, fx = tg * w / h * 0.92; dal = 40; if (!B.length) { dal = 500; return; } for (const b of B) dal = Math.max(dal, b[2] - q[2] + Math.abs(b[1] - q[1]) / fy, b[2] - q[2] + Math.abs(b[0] - q[0]) / fx); stred.set(...[0, 1, 2].map(i => X[i] * q[0] + Y[i] * q[1] + P[i] * q[2]));
  }
  function kresli() { if (ceka) return; ceka = true; requestAnimationFrame(() => { ceka = false; vykresli(); }); }
  function vykresli(w0, h0) {
    const w = w0 || el.clientWidth, h = h0 || el.clientHeight; if (!w || !h) return; const s = r3.getSize(new THREE.Vector2()); if (s.x !== w || s.y !== h) r3.setSize(w, h, false); if (velikost !== w + 'x' + h) { velikost = w + 'x' + h; dal = 0; } if (!w0) { r3.domElement.style.width = w + 'px'; r3.domElement.style.height = h + 'px'; }
    kam.aspect = w / h; if (!dal) zamer(w, h); const d = dal / zoom, c = Math.cos(el0), P = new THREE.Vector3(c * Math.sin(az), Math.sin(el0), c * Math.cos(az));
    const vpravo = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az)), nahoru = new THREE.Vector3().crossVectors(P, vpravo), cil = stred.clone().addScaledVector(vpravo, posX).addScaledVector(nahoru, posY + (pruh(w, h)[0] - pruh(w, h)[1]) * d * tg / h);
    kam.position.copy(cil).addScaledVector(P, d); kam.near = Math.max(1, d - polomer * 4); kam.far = d + polomer * 6; kam.lookAt(cil); kam.updateProjectionMatrix();
    // světlo jde s kamerou, ať je vidět i rub
    sv.position.copy(cil).addScaledVector(P, polomer * 2.2).addScaledVector(vpravo, -polomer * 1.3).addScaledVector(nahoru, polomer * 1.8); sv.target.position.copy(cil); const q = sv.shadow.camera; q.left = q.bottom = -polomer * 1.3; q.right = q.top = polomer * 1.3; q.near = 1; q.far = polomer * 8; q.updateProjectionMatrix(); sv.shadow.bias = -0.0012; sv.shadow.normalBias = polomer / 500; sv2.position.copy(cil).addScaledVector(P, -polomer).addScaledVector(vpravo, polomer * 1.6).addScaledVector(nahoru, polomer * 0.8); sv2.target.position.copy(cil); r3.render(sc, kam);
  }

  /** Síť dílu: horní a dolní plocha rozřezaná na místech ohybu a boky. Vrcholy zůstávají v souřadnicích dílu, polohu dává poza(). */
  function sit(O, rx, ry, h0, h1, barvy, poza, prusvit) {
    const b = PLOCHY.obal(O), cisti = (V, a, z) => [a - 1, ...[...new Set(V.map(x => Math.round(x * 1000) / 1000))].filter(x => x > a + 0.02 && x < z - 0.02).sort((p, q) => p - q), z + 1], X = cisti(rx, b[0], b[2]), Y = cisti(ry, b[1], b[3]), T = [];
    for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) {
      const cely = X.length === 2 && Y.length === 2, C = PLOCHY.kusy(cely ? O : PLOCHY.prunik(O, [PLOCHY.obdelnik(X[i], Y[j], X[i + 1] - X[i], Y[j + 1] - Y[j])]));
      for (const k of C) { const o = k.obrys.map(q => new THREE.Vector2(q[0], q[1])), d = k.diry.map(r => r.map(q => new THREE.Vector2(q[0], q[1]))); if (THREE.ShapeUtils.isClockWise(o)) o.reverse(); d.forEach(r => { if (!THREE.ShapeUtils.isClockWise(r)) r.reverse(); }); const V = o.concat(...d); for (const f of THREE.ShapeUtils.triangulateShape(o, d)) for (const n of f) T.push(V[n].x, V[n].y); }
    }
    const boky = []; const rez = (a, c) => { const V = [0, 1]; for (const [S, k] of [[X, 0], [Y, 1]]) { const d = c[k] - a[k]; if (Math.abs(d) > 1e-6) for (const x of S) { const t = (x - a[k]) / d; if (t > 1e-4 && t < 1 - 1e-4) V.push(t); } } return V.sort((p, q) => p - q); };
    for (const r of O) for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length], V = rez(a, c), g = t => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; for (let k = 0; k < V.length - 1; k++) { const p = g(V[k]), q = g(V[k + 1]); boky.push(p[0], p[1], 0, q[0], q[1], 0, q[0], q[1], 1, p[0], p[1], 0, q[0], q[1], 1, p[0], p[1], 1); } }
    // trojúhelníky líce jdou opačně než rubu, aby se každá strana osvětlila zvenku
    const g = new THREE.Group(), n = T.length / 2, TR = T, TL = []; for (let i = 0; i < T.length; i += 6) TL.push(T[i], T[i + 1], T[i + 4], T[i + 5], T[i + 2], T[i + 3]);
    const plocha = (barva, h, strana) => { const T = strana > 0 ? TL : TR, G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); G.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); G.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(T).map(x => x / 130), 2)); const m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ color: barva, map: prusvit ? null : zrno, roughness: 0.72, metalness: 0, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return { G, h, strana, T }; };
    const P = [plocha(barvy[0], h1, 1), plocha(barvy[1], h0, -1)], nb = boky.length / 3, GB = new THREE.BufferGeometry(); GB.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nb * 3), 3)); const mb = new THREE.Mesh(GB, new THREE.MeshStandardMaterial({ color: barvy[2], roughness: 0.6, side: THREE.DoubleSide })); mb.castShadow = mb.receiveShadow = true; mb.frustumCulled = false; g.add(mb); sk.add(g);
    return { g, poloz(u, dh) {
      for (const p of P) { const A = p.G.attributes.position.array, B = p.G.attributes.normal.array; for (let i = 0; i < n; i++) { const x = p.T[2 * i], y = p.T[2 * i + 1], a = poza(x, y, p.h + dh, u), q = poza(x, y, p.h + dh + p.strana * 0.2, u); A[3 * i] = a[0]; A[3 * i + 1] = a[1]; A[3 * i + 2] = a[2]; const l = Math.hypot(q[0] - a[0], q[1] - a[1], q[2] - a[2]) || 1; B[3 * i] = (q[0] - a[0]) / l; B[3 * i + 1] = (q[1] - a[1]) / l; B[3 * i + 2] = (q[2] - a[2]) / l; } p.G.attributes.position.needsUpdate = p.G.attributes.normal.needsUpdate = true; }
      const A = GB.attributes.position.array; for (let i = 0; i < nb; i++) { const a = poza(boky[3 * i], boky[3 * i + 1], (boky[3 * i + 2] ? h1 : h0) + dh, u); A[3 * i] = a[0]; A[3 * i + 1] = a[1]; A[3 * i + 2] = a[2]; } GB.attributes.position.needsUpdate = true; GB.computeVertexNormals();
    }, box(b2) { const A = P[0].G.attributes.position.array, v = new THREE.Vector3(); for (let i = 0; i < n; i += 1) b2.expandByPoint(v.set(A[3 * i], A[3 * i + 1], A[3 * i + 2])); for (let i = 0; i < n; i += Math.max(1, n >> 9)) body.push([A[3 * i], A[3 * i + 1], A[3 * i + 2]]); } };
  }
  const uklid = () => { for (const g of sk.children.slice()) { sk.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } K = []; N = []; };
  const osaY = new THREE.Vector3(0, 1, 0);
  const valec = (a, b, d, barva, kov, presah) => { const v = new THREE.Vector3().subVectors(b, a), m = new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2, v.length() + (presah == null ? d * 0.5 : presah), d > 15 ? 48 : 14), new THREE.MeshStandardMaterial({ color: barva, roughness: kov ? 0.35 : 0.6, metalness: kov ? 0.55 : 0 })); m.position.copy(a).addScaledVector(v, 0.5); m.quaternion.setFromUnitVectors(osaY, v.normalize()); m.castShadow = true; return m; };
  let niti = null, tecky = null, S = [], Dvr = {}, kovani = [], stav = null;   // stav = co je vidět v kroku postupu, jinak všechno
  /** Kování z rovných drátů: pevné, nebo podle otevření výrobku. */
  function draty(k) { const U = typeof k.x.U === 'function' ? k.x.U(api.u) : k.x.U; if (k.g.children.length && (typeof k.x.U !== 'function' || k.u === api.u)) return; k.u = api.u; for (const o of k.g.children.slice()) { k.g.remove(o); o.geometry.dispose(); o.material.dispose(); } for (const [a, b, d, barva] of U) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B); if (l < 1e-3) continue; k.g.add(valec(A, B, d, barva || '#c9b27a', k.x.cast !== 'guma' && k.x.cast !== 'snura', l < d ? 0 : null)); } }
  const jeVidet = d => !stav || stav.dily.includes(d.id);
  function poloz() {
    if (!R) return; for (const k of kovani) { if (k.x.typ === 'dratky') draty(k); k.g.visible = !stav || stav.kov && (!Dvr[k.x.cast] || jeVidet(Dvr[k.x.cast])); } const G = polomer0 * 0.16, dh = d => api.e * d.vrstva * G; for (const k of K) { k.s.g.visible = jeVidet(k.d); if (k.s.g.visible) k.s.poloz(api.u, dh(k.d)); } for (const n of N) { n.s.g.visible = stav ? stav.napln : api.naplne; if (n.valec) { const c = n.valec.poza(api.u); n.s.g.position.set(c[0], c[1], c[2]); } else n.s.poloz(api.u, dh(n.d)); }
    const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), m1 = new THREE.Vector3(1, 1, 1), nula = new THREE.Matrix4().makeScale(0, 0, 0), tl = R.p[R.druh].roztec > 4.4 ? 1.1 : 0.8; let i = 0, j = 0;
    const cara = (a, b) => { const v = b.clone().sub(a), l = v.length(); if (l < 1e-6) return; Qn.setFromUnitVectors(osaY, v.divideScalar(l)); niti.setMatrixAt(i++, M.compose(a.clone().add(b).multiplyScalar(0.5), Qn, new THREE.Vector3(tl, l + tl * 0.1, tl))); };
    for (const v of S) {
      const H = []; for (const c of v.d) if (jeVidet(c.d)) for (let k = 0; k < c.b.length; k++) { const q = c.b[k], x = dh(c.d), a = new THREE.Vector3(...c.d.poza(q[0], q[1], x, api.u)), b = new THREE.Vector3(...c.d.poza(q[0], q[1], c.d.t + x, api.u)); (H[c.od + k] = H[c.od + k] || []).push(a, b); const n = b.clone().sub(a).normalize(); Qn.setFromUnitVectors(osaY, n); tecky.setMatrixAt(j++, M.compose(a.clone().add(b).multiplyScalar(0.5), Qn, new THREE.Vector3(0.95, c.d.t + 0.06, 0.95))); }
      if (stav && !stav.sevy.includes(v.id)) continue; const kr = H.map((B, k) => { const n = B[1].clone().sub(B[0]).normalize(); let lo = 1e9, hi = -1e9, A = null, Z = null; for (const b of B) { const s = b.dot(n); if (s < lo) { lo = s; A = b; } if (s > hi) { hi = s; Z = b; } } return { A: A.clone().addScaledVector(n, -tl * 0.25), Z: Z.clone().addScaledVector(n, tl * (v.kryty ? -0.8 : 0.25)), n, spolu: hi - lo < v.T[k] + 1.2 }; });
      for (let k = 0; k < v.n - (v.uzavreny ? 0 : 1); k++) { const a = kr[k], b = kr[(k + 1) % v.n]; if (!a || !b || !a.spolu || !b.spolu) continue; const ot = a.n.dot(b.n) < 0; cara(a.A, ot ? b.Z : b.A); cara(a.Z, ot ? b.A : b.Z); }
    }
    for (; i < niti.count; i++) niti.setMatrixAt(i, nula); for (; j < tecky.count; j++) tecky.setMatrixAt(j, nula); niti.instanceMatrix.needsUpdate = tecky.instanceMatrix.needsUpdate = true; kresli();
  }
  let polomer0 = 100;
  const pohledy = { opasek: [0.35, 0.55], taska: [0.55, 0.28], penezenka: [0.25, 0.42], sesit: [0.3, 0.45], klicenka: [0.4, 0.15], nuz: [0.35, 0.15], naradi: [0.35, 0.15], karty: [0.35, 0.3], telefon: [0.4, 0.18], bryle: [0.55, 0.22], hodinky: [0.55, 0.5], popruh: [0.35, 0.35], obojek: [0.45, 0.5], voditko: [0.35, 0.3], zapisnik: [0.3, 0.45], pytlik: [0.35, 0.3], vlastni: [0.35, 0.25] };
  let druh = null;
  api.nastav = r => {
    uklid(); R = r; if (druh !== r.druh) { druh = r.druh;[az, el0] = pohledy[druh]; zoom = 1; posX = posY = 0; } if (!r.dily.length) { kresli(); return; }
    const p = r.p; Dvr = {}; for (const d of r.dily) { Dvr[d.id] = d; const b = d.mat === 'A' ? p.barva : p.barvaVnitrni, s = sit(d.O, d.rx, d.ry, 0, d.t, [new THREE.Color(b), mix(b, '#e3cba6', 0.62), mix(b, '#2a1608', 0.45)], d.poza); K.push({ d, s }); }
    // monogram a zdobení leží těsně nad lícem a ohýbá se s dílem
    if (r.razba) { const d = Dvr[r.razba.dil], c = new THREE.Color(mix(d.mat === 'A' ? p.barva : p.barvaVnitrni, '#120804', 0.72)), plocha = O => { if (O.length) K.push({ d, s: sit(O, d.rx, d.ry, d.t + 0.02, d.t + 0.07, [c, c, c], d.poza, true) }); }; plocha(BRASNA_RAZBA.plochy(r).flat()); for (const L of r.razba.linka) plocha(PLOCHY.kusy(PLOCHY.rozdil(PLOCHY.odsad([L], 0.35), PLOCHY.odsad([L], -0.35))).flatMap(k => [k.obrys, ...k.diry])); }
    for (const n of r.naplne) {
      if (n.valec) { const g = new THREE.Group(), m = valec(new THREE.Vector3(0, -n.valec.L / 2, 0), new THREE.Vector3(0, n.valec.L / 2, 0), n.valec.d, n.barva); g.add(m); sk.add(g); N.push({ valec: n.valec, s: { g } }); continue; }
      const d = Dvr[n.nosic], c = new THREE.Color(n.barva); N.push({ d, s: sit([n.O], d.rx, d.ry, n.h[0], n.h[1], [c, c, mix(n.barva, '#000000', 0.2)], n.rovna || d.poza, true) });
    }
    S = r.sevy.filter(v => v.typ === 'nit').map(v => { const T = Array(v.n).fill(0); v.cleny.forEach(m => m.b.forEach((_, i) => { T[m.od + i] += Dvr[m.dil].t; })); return { id: v.id, n: v.n, uzavreny: v.uzavreny, kryty: /dno\d/.test(v.id), T, d: v.cleny.map(m => ({ d: Dvr[m.dil], b: m.b, od: m.od })) }; });
    const valc = new THREE.CylinderGeometry(0.5, 0.5, 1, 7), steh = new THREE.LatheGeometry([[0, -0.5], [0.22, -0.5], [0.46, -0.32], [0.52, 0], [0.46, 0.32], [0.22, 0.5], [0, 0.5]].map(b => new THREE.Vector2(...b)), 8), poc = S.reduce((a, v) => a + 2 * v.n, 0) + 1, poc2 = S.reduce((a, v) => a + v.d.reduce((x, c) => x + c.b.length, 0), 0) + 1;
    niti = new THREE.InstancedMesh(steh, new THREE.MeshStandardMaterial({ color: p.barvaNiti, roughness: 0.8 }), poc); niti.frustumCulled = false; niti.castShadow = true; tecky = new THREE.InstancedMesh(valc, new THREE.MeshBasicMaterial({ color: 0x1c0f06 }), poc2); tecky.frustumCulled = false; tecky.setMatrixAt(poc2 - 1, new THREE.Matrix4().makeScale(0, 0, 0)); sk.add(niti, tecky);
    const V = (x, y, z) => new THREE.Vector3(x, y, z), kov = '#c9b27a'; kovani = [];
    for (const x of r.doplnky) {
      const g = new THREE.Group(); if (x.typ === 'krouzek') { const m = new THREE.Mesh(new THREE.TorusGeometry(x.R, x.d / 2, 14, 64), new THREE.MeshStandardMaterial({ color: '#b9bcc2', metalness: 0.6, roughness: 0.32 })); m.position.set(...x.P); m.castShadow = true; g.add(m); }
      if (x.typ === 'obdelnik') { const [X, Y, Z] = x.P, a = x.w / 2 + x.d / 2; for (const [q, w] of [[V(X, Y, -a), V(X, Y, a)], [V(X, Y + x.v, -a), V(X, Y + x.v, a)], [V(X, Y, -a), V(X, Y + x.v, -a)], [V(X, Y, a), V(X, Y + x.v, a)]]) g.add(valec(q.add(V(0, 0, Z)), w.add(V(0, 0, Z)), x.d, kov, 1)); }
      if (x.typ === 'prezka') { const a = x.w / 2 + x.d * 0.8, X = x.x, Y = X - x.L; for (const [q, w] of [[V(X, -a, 0), V(X, a, 0)], [V(Y, -a, 0), V(Y, a, 0)], [V(X, -a, 0), V(Y, -a, 0)], [V(X, a, 0), V(Y, a, 0)]]) g.add(valec(q, w, x.d, kov, 1)); g.add(valec(V(X, 0, x.d * 0.9), V(Y - 1, 0, x.d * 0.9), Math.max(2, x.trn - 1.2), kov, 1)); }
      sk.add(g); const k = { g, x }; if (x.typ === 'dratky') draty(k); kovani.push(k);
    }
    polomer = polomer0 = rozsah(); poloz();
  };
  /** Záběr podle toho, co je právě vidět: díly, obsah i kování. Vrací poloměr. */
  function rozsah() {
    const b = new THREE.Box3(); body = []; dal = 0; polomer0 = 60; for (const k of K) if (jeVidet(k.d)) { k.s.poloz(api.u, 0); k.s.box(b); } if (stav ? stav.napln : api.naplne) for (const n of N) if (!n.valec) { n.s.poloz(api.u, 0); n.s.box(b); } sk.updateMatrixWorld(true); for (const k of kovani) if (!stav || stav.kov && (!Dvr[k.x.cast] || jeVidet(Dvr[k.x.cast]))) for (const o of k.x.typ === 'dratky' ? k.g.children : [k.g]) { const m = new THREE.Box3().setFromObject(o); b.union(m); for (let i = 0; i < 8; i++) body.push([i & 1 ? m.min.x : m.max.x, i & 2 ? m.min.y : m.max.y, i & 4 ? m.min.z : m.max.z]); }
    return Math.max(20, b.getSize(new THREE.Vector3()).length() / 2);
  }
  /** Obrázek kroku postupu; potom se vrátí původní pohled. */
  api.snimek = (st, w, h) => {
    if (!R || !R.dily.length) return ''; const Z = { u: api.u, e: api.e, az, el0, zoom, posX, posY, polomer, polomer0, body, dal, stred: stred.clone() }, vel = r3.getSize(new THREE.Vector2()), pr = r3.getPixelRatio();
    stav = st; api.u = st.u; api.e = 0; [az, el0] = pohledy[druh] || [0.4, 0.3]; if (st.zezadu) az += Math.PI; zoom = 1; posX = posY = 0; polomer = polomer0 = rozsah(); // nový díl se zvýrazní; když přišly všechny naráz, zůstane bez zvýraznění ten největší, na který se přidává
    const pl = i => Math.abs(PLOCHY.obsah(Dvr[i].O[0])), nejv = st.dily.length > 1 && st.nove.length === st.dily.length ? st.dily.reduce((m, i) => pl(i) > pl(m) ? i : m) : null, nove = st.dily.length > 1 ? K.filter(k => k.d.id !== nejv && st.nove.includes(k.d.id)) : []; for (const k of nove) k.s.g.traverse(o => { if (o.material && o.material.emissive) o.material.emissive.set('#5a2e08'); });
    const prekresli = ceka; ceka = true; poloz(); ceka = prekresli; r3.setPixelRatio(1); vykresli(w, h); const data = r3.domElement.toDataURL('image/png'); for (const k of nove) k.s.g.traverse(o => { if (o.material && o.material.emissive) o.material.emissive.set('#000000'); });
    stav = null; api.u = Z.u; api.e = Z.e; ({ az, el0, zoom, posX, posY, polomer, polomer0, body } = Z); stred.copy(Z.stred); r3.setPixelRatio(pr); r3.setSize(vel.x, vel.y, false); poloz(); dal = Z.dal; velikost = ''; return data;
  };
  api.poloz = poloz; api.kresli = kresli; api.cely = () => { zoom = 1; posX = posY = 0; if (druh) [az, el0] = pohledy[druh]; kresli(); }; api.png = () => { vykresli(); return r3.domElement.toDataURL('image/png'); };
  api.natoc = (a, b, z) => { az = a; el0 = b; if (z) zoom = z; kresli(); };
  const U = new Map(); let roz = 0, stredP = null; const c = r3.domElement, pos = (dx, dy) => { const k = 2 * dal * tg / zoom / Math.max(200, el.clientHeight); posX -= dx * k; posY += dy * k; };
  c.addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } U.set(e.pointerId, [e.clientX, e.clientY]); roz = 0; stredP = null; });
  c.addEventListener('pointermove', e => { const a = U.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; if (U.size === 1) { if (e.buttons === 2 || e.shiftKey) pos(dx, dy); else { az -= dx * 0.008; el0 = Math.max(-1.5, Math.min(1.5, el0 + dy * 0.008)); } } U.set(e.pointerId, [e.clientX, e.clientY]); if (U.size === 2) { const [p, q] = [...U.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (roz) { zoom = Math.max(0.3, Math.min(14, zoom * d / roz)); pos(m[0] - stredP[0], m[1] - stredP[1]); } roz = d; stredP = m; } kresli(); });
  const pryc = e => { U.delete(e.pointerId); roz = 0; }; c.addEventListener('pointerup', pryc); c.addEventListener('pointercancel', pryc);
  c.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(0.3, Math.min(14, zoom * Math.exp(-e.deltaY * 0.0012))); kresli(); }, { passive: false }); new ResizeObserver(kresli).observe(el);
  return api;
};
