/* mechanicke_hracky/scena.js – 3D náhled v chodu (three r128). const s = HRACKY_SCENA(prvek); s.nastav(r); s.jdi(θ); s.hraj(); s.png();
   s.presun(prvek) přestěhuje plátno do jiného pohledu, s.ukazKrok({vidno, nove} | null) krok stavby, s.obrazky(kroky, w, h) → data URL, s.snimek(θ, w, h) → plátno pro video, s.konecSnimku() */
/* global THREE, I18N */
window.HRACKY_SCENA = function (el, cfg) {
  'use strict';
  const tr = s => (window.I18N && I18N.preloz ? I18N.preloz(s) : s), r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), sc = new THREE.Scene(), kam = new THREE.PerspectiveCamera(30, 1, 5, 6000), sk = new THREE.Group();
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.domElement.style.touchAction = 'none'; r.domElement.id = 'platno3d'; el.appendChild(r.domElement); sc.add(sk);
  sk.rotation.x = -Math.PI / 2;                                   // z nahoru → y nahoru
  sc.add(new THREE.HemisphereLight(0xffffff, 0x9c948a, 0.62)); const sv = new THREE.DirectionalLight(0xfff4e2, 0.72); sv.castShadow = true; sv.shadow.mapSize.set(1024, 1024); sv.shadow.bias = -0.0006; sv.shadow.normalBias = 0.4; sc.add(sv, sv.target);
  const stul = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({ opacity: 0.2 })); stul.receiveShadow = true; sc.add(stul); stul.rotation.x = -Math.PI / 2;
  let host = el, KR = null, K = [], R = null, az = -0.42, el0 = 0.2, zoom = 1, stred = new THREE.Vector3(), polomer = 150, ceka = false, raf = 0, posl = 0;
  const api = { th: 0, ot: 24, bezi: false, rozloz: 0, skryt: false };
  const ov = document.createElement('div'); ov.className = 'ov-sceny ov-hracky';
  ov.innerHTML = `<button type="button" class="tl" id="btnHraj" title="${tr('Točit klikou (mezerník)')}" aria-label="${tr('Točit klikou (mezerník)')}">▶</button><label>${tr('klika')} <input type="range" id="posKlika" min="0" max="360" step="1" value="0"></label><label>${tr('rychlost')} <input type="range" id="posRych" min="5" max="90" value="24"></label><label>${tr('rozložit')} <input type="range" id="posRozloz" min="0" max="100" value="0"></label><button type="button" class="tl" id="btnSkryt" aria-pressed="false">${tr('Bez bočnice')}</button>`;
  el.appendChild(ov); const POMER = () => Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4.2e6 / Math.max(1, host.clientWidth * host.clientHeight))), $ = q => ov.querySelector('#' + q);
  function kresli() { if (ceka) return; ceka = true; requestAnimationFrame(() => { ceka = false; vykresli(); }); }
  function kamera(w, h, dole = 0, nah = 0) {   // dole, nah = kolik px zakrývají ovládací prvky
    kam.aspect = w / h; if (dole || nah) kam.setViewOffset(w, h, 0, (dole - nah) / 2, w, h); else kam.clearViewOffset(); const kus = Math.max(1, h / Math.max(h * 0.4, h - dole - nah) * Math.min(1, w / h)), d = kus * polomer * (1 + (KR ? 0 : api.rozloz * 0.55)) / Math.sin(kam.fov * Math.PI / 360) / Math.min(1, kam.aspect) * (KR ? 1.02 : 1.14) / zoom;
    kam.position.set(stred.x + d * Math.cos(el0) * Math.sin(-az), stred.y + d * Math.sin(el0), stred.z + d * Math.cos(el0) * Math.cos(az)); kam.near = Math.max(2, d - polomer * 4); kam.far = d + polomer * 6; kam.lookAt(stred); kam.updateProjectionMatrix();
  }
  function vykresli() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h || !R || api.export) return; const v = r.getSize(new THREE.Vector2()), pp = POMER(); if (Math.abs(r.getPixelRatio() - pp) > 0.01) r.setPixelRatio(pp); if (v.x !== w || v.y !== h) r.setSize(w, h, false); r.domElement.style.width = w + 'px'; r.domElement.style.height = h + 'px';
    const pn = KR ? host.querySelector('.krok-stavby') : ov, rz = host.parentElement && host.parentElement.querySelector('.rezimy'); kamera(w, h, pn ? pn.offsetHeight + 12 : 0, rz ? rz.offsetHeight + 10 : 0); r.render(sc, kam);
  }
  /* kam který díl odjede při rozložení (v násobcích výšky krabičky) */
  function kam3(id, x) { const h = R.ram.zN * 0.75; if (/^viko/.test(id)) return [0, 0, h]; if (/^(sloup|cepP)/.test(id)) return [0, 0, h * 1.3]; if (/^kulisa/.test(id)) return [0, -h, h * 0.9]; if (/^vodit/.test(id)) return [0, 0, h * 0.65]; if (/^kridlo/.test(id)) return [0, /P$/.test(id) ? h * 0.5 : -h * 0.5, h * 1.5]; if (/^krouzH/.test(id)) return [0, 0, h * 1.15]; if (/^bocL/.test(id)) return [-h, 0, 0]; if (/^bocP/.test(id)) return [h, 0, 0]; if (/^(klika|rukojet)/.test(id)) return [h * 1.5, 0, 0]; if (/^dno/.test(id)) return [0, 0, -h * 0.4]; if (/^(talirek|kolB)/.test(id)) return [0, 0, h * 0.3]; if (/^(fig|talir|vahadlo)/.test(id)) return [0, 0, h * 1.9]; if (/^tyc|^cepT/.test(id)) return [0, 0, h * 1.35]; if (/^tahlo/.test(id)) return [0, 0, h * 1.6]; return [0, 0, 0]; }
  const M4 = new THREE.Matrix4();
  const SEDA = new THREE.Color(0xd8d4ca);
  function polohy() {
    for (const k of K) {
      const nove = KR && KR.nove.has(k.d.id), [o, a, b, c] = k.d.pohyb(KR ? 0.55 : api.th), e = KR ? (nove ? 0.32 : 0) : api.rozloz, u = k.kam; M4.set(a[0], b[0], c[0], o[0] + u[0] * e, a[1], b[1], c[1], o[1] + u[1] * e, a[2], b[2], c[2], o[2] + u[2] * e, 0, 0, 0, 1); k.g.matrix.copy(M4); k.g.matrixWorldNeedsUpdate = true;
      k.g.visible = KR ? KR.vidno.has(k.d.id) : !(api.skryt && (k.d.id === 'bocP' || k.d.id === 'kulisa'));
      const sed = KR && !nove && KR.nove.size; if (k.sed !== sed) { k.sed = sed; k.m.material.color.set(k.d.barva); if (sed) k.m.material.color.lerp(SEDA, 0.72); }
    }
  }
  /* střed a velikost záběru: celá hračka, při kroku stavby jen to, co je vidět */
  function zaber() {
    if (!R) return; const A = R.ram;
    if (!KR) { stred.set(A.W / 2 + 5, A.vyska * 0.49 - R.p.tk, 0); polomer = Math.hypot(A.Wv + 40, A.vyska, A.Dv * 0.7) / 2; return; }
    sk.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); for (const k of K) if (k.g.visible) { if (!k.m.geometry.boundingBox) k.m.geometry.computeBoundingBox(); b.union(t.copy(k.m.geometry.boundingBox).applyMatrix4(k.m.matrixWorld)); } if (b.isEmpty()) return;
    b.getCenter(stred); polomer = b.getSize(new THREE.Vector3()).length() / 2;
  }
  api.ukazKrok = q => { KR = q ? { vidno: new Set(q.vidno), nove: new Set(q.nove) } : null; ov.hidden = !!KR; stul.visible = !KR; polohy(); zaber(); kresli(); };
  api.presun = kamP => { if (host === kamP) return; host = kamP; host.appendChild(r.domElement); host.appendChild(ov); kresli(); };
  api.konecSnimku = () => { api.export = false; r.setClearColor(0x000000, 0); r.setPixelRatio(POMER()); r.setSize(1, 1, false); polohy(); kresli(); };
  api.snimek = (th, w, h) => { if (!api.export) { api.export = true; r.setPixelRatio(1); r.setClearColor(0xf6f2ea, 1); } const v = r.getSize(new THREE.Vector2()); if (v.x !== w || v.y !== h) r.setSize(w, h, false); if (th !== null) api.th = th; polohy(); kamera(w, h); r.render(sc, kam); return r.domElement; };
  api.obrazky = (kroky, w, h) => {
    const K0 = KR, th = api.th, z0 = zoom, a0 = az, e0 = el0, V = []; zoom = 1; az = -0.6; el0 = 0.32;
    try { for (const q of kroky) { if (!q.vidno || !q.vidno.length) { V.push(''); continue; } api.ukazKrok(q); V.push(api.snimek(null, w, h).toDataURL('image/jpeg', 0.88)); } } finally { zoom = z0; az = a0; el0 = e0; KR = K0; ov.hidden = !!KR; stul.visible = !KR; api.th = th; zaber(); api.konecSnimku(); }
    return V;
  };
  api.jdi = th => { api.th = th; $('posKlika').value = String(Math.round(((th * 180 / Math.PI) % 360 + 360) % 360)); polohy(); kresli(); if (cfg.poZmene) cfg.poZmene(th); };
  function krok(c) { if (!api.bezi || !host.isConnected) { raf = 0; return; } raf = requestAnimationFrame(krok); const dt = Math.min(0.05, (c - (posl || c)) / 1000); posl = c; if (api.export || KR || (cfg.vidno && !cfg.vidno(host))) return; api.jdi(api.th + dt * api.ot / 60 * 2 * Math.PI); }
  api.hraj = (z = !api.bezi) => { api.bezi = z; posl = 0; $('btnHraj').textContent = z ? '⏸' : '▶'; if (z && !raf) raf = requestAnimationFrame(krok); };
  api.nastav = r1 => {
    const nove = !R; for (const k of K) { sk.remove(k.g); k.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } K = []; R = r1; const V2 = q => new THREE.Vector2(q[0], q[1]);
    for (const d of r1.dily) {
      const g = new THREE.Group(); g.matrixAutoUpdate = false; const t = new THREE.Shape(d.O[0].map(V2)); d.O.slice(1).forEach(q => t.holes.push(new THREE.Path(q.map(V2))));
      const geo = new THREE.ExtrudeGeometry(t, { depth: d.t, bevelEnabled: false }), m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: d.barva, roughness: 0.82, metalness: d.mat === 'drat' ? 0.5 : 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })); m.castShadow = true; m.receiveShadow = true;
      g.add(m, new THREE.LineSegments(new THREE.EdgesGeometry(geo, 32), new THREE.LineBasicMaterial({ color: 0x4a3a28, transparent: true, opacity: 0.45 }))); sk.add(g); K.push({ g, d, m, sed: null, kam: kam3(d.id) });
    }
    KR = null; ov.hidden = false; stul.visible = true; zaber(); stul.position.y = -r1.p.tk - 0.2;
    sv.position.set(stred.x - polomer * 1.1, stred.y + polomer * 2, polomer * 1.6); sv.target.position.copy(stred); const c = sv.shadow.camera; c.left = c.bottom = -polomer * 1.5; c.right = c.top = polomer * 1.5; c.near = 1; c.far = polomer * 6; c.updateProjectionMatrix();
    if (nove && r1.stanice.every(q => q.pohyb === 'houpani')) az = -1.05; polohy(); kresli();
  };
  api.zBoku = b => { az = b ? -1.05 : -0.42; kresli(); }; api.cely = () => { zoom = 1; kresli(); }; api.kresli = kresli; api.png = () => { vykresli(); return r.domElement.toDataURL('image/png'); };
  $('btnHraj').addEventListener('click', () => api.hraj()); $('posKlika').addEventListener('input', e => { api.hraj(false); api.jdi(e.target.value * Math.PI / 180); }); $('posRych').addEventListener('input', e => { api.ot = +e.target.value; }); $('posRozloz').addEventListener('input', e => { api.rozloz = e.target.value / 100; polohy(); kresli(); });
  $('btnSkryt').addEventListener('click', e => { api.skryt = !api.skryt; e.target.setAttribute('aria-pressed', String(api.skryt)); polohy(); kresli(); });
  const U = new Map(); let roz = 0; const c = r.domElement;
  c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } U.set(e.pointerId, [e.clientX, e.clientY]); roz = 0; });
  c.addEventListener('pointermove', e => { const a = U.get(e.pointerId); if (!a) return; if (U.size === 1) { az += (e.clientX - a[0]) * 0.008; el0 = Math.max(-0.15, Math.min(1.5, el0 + (e.clientY - a[1]) * 0.008)); } U.set(e.pointerId, [e.clientX, e.clientY]); if (U.size === 2) { const [p, q] = [...U.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (roz) zoom = Math.max(0.4, Math.min(8, zoom * d / roz)); roz = d; } kresli(); });
  const pryc = e => { U.delete(e.pointerId); roz = 0; }; c.addEventListener('pointerup', pryc); c.addEventListener('pointercancel', pryc);
  c.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(0.4, Math.min(8, zoom * Math.exp(-e.deltaY * 0.0012))); kresli(); }, { passive: false });
  new ResizeObserver(kresli).observe(el.parentElement || el); return api;
};
