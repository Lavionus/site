/* papir2d/scena.js – 3D náhled skládaného papíru (three r128): tuhé plošky v rovině listu, každá s vlastní polohou podle postupu t (0–1).
   const sc = PAPIR_SCENA(prvek, {popis: 'otevření', cas: 3, smer: [x, y, z]});
   sc.nastav(kusy, {W, H, platno?, znovu?});   kusy = [{O: prstence [[x, y]…] (vnější a díry), poloha: t => [o, ex, ey] (bod počátku a obrazy os listu),
                                                barva, rub, cara: false?}];  platno = canvas s potiskem listu W × H mm (levý horní roh = 0,0; y dolů); naRub = potisk je na odvrácené straně (kreslený tak, jak ho vidí ten, kdo se dívá zezadu)
   sc.t / sc.jdi(t) / sc.hraj() / sc.cely() */
/* global THREE, PLOCHY */
window.PAPIR_SCENA = function (el, cfg) {
  'use strict'; cfg = cfg || {};
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), sc = new THREE.Scene(), kam = new THREE.PerspectiveCamera(32, 1, 1, 6000), sk = new THREE.Group();
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.domElement.style.touchAction = 'none'; el.appendChild(r.domElement); sc.add(sk);
  sc.add(new THREE.HemisphereLight(0xffffff, 0xb0b4bd, 0.72)); const sv = new THREE.DirectionalLight(0xffffff, 0.42); sv.position.set(0.5, 1.2, 0.9); sc.add(sv);
  const sv2 = new THREE.DirectionalLight(0xffffff, 0.14); sv2.position.set(-1, 0.3, 0.6); sc.add(sv2);
  const platna = [];
  let zabery = [], kusy = [], stred = new THREE.Vector3(), polomer = 100, az = cfg.az != null ? cfg.az : 0.5, el0 = cfg.el != null ? cfg.el : 0.45, zoom = 1, ceka = false, raf = 0, tex = null;
  const tr = s => (window.I18N && I18N.preloz ? I18N.preloz(s) : s);   // náhled se sám nepřekládá (data-i18n="ne")
  const ov = document.createElement('div'); ov.className = 'ov-sceny'; ov.innerHTML = `<button type="button" class="tl" title="${tr('Přehrát')}" aria-label="${tr('Přehrát')}">▶</button><input type="range" min="0" max="1000" value="1000" aria-label="${tr(cfg.popis || 'Postup')}"><span>${tr(cfg.popis || '')}</span>`;
  if (!cfg.bezPosuvniku) el.appendChild(ov);
  const pos = ov.querySelector('input'), tl = ov.querySelector('button');
  const api = { t: 1 };
  function kresli() { if (ceka) return; ceka = true; requestAnimationFrame(() => { ceka = false; vykresli(); }); }
  function vykresli() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    const s = r.getSize(new THREE.Vector2()); if (s.x !== w || s.y !== h) r.setSize(w, h, false); r.domElement.style.width = w + 'px'; r.domElement.style.height = h + 'px';
    kam.aspect = w / h; const d = polomer / Math.sin(kam.fov * Math.PI / 360) / Math.min(1, kam.aspect) * 1.04 / zoom;
    kam.position.set(stred.x + d * Math.cos(el0) * Math.sin(az), stred.y + d * Math.sin(el0), stred.z + d * Math.cos(el0) * Math.cos(az)); kam.near = Math.max(1, d - polomer * 3); kam.far = d + polomer * 4; kam.lookAt(stred); kam.updateProjectionMatrix(); r.render(sc, kam);
  }
  function polohy(t) { api.t = t; if (zabery.length) { let i = 0; while (i < zabery.length - 2 && t > zabery[i + 1].t) i++; const a = zabery[i], b = zabery[Math.min(i + 1, zabery.length - 1)], u = b.t > a.t ? Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t))) : 0; stred.lerpVectors(a.s, b.s, u); polomer = a.r + (b.r - a.r) * u; } for (const k of kusy) { const [o, a, b] = k.poloha(t), nn = new THREE.Vector3().crossVectors(new THREE.Vector3(...a), new THREE.Vector3(...b)); k.g.matrix.set(a[0], b[0], nn.x, o[0], a[1], b[1], nn.y, o[1], a[2], b[2], nn.z, o[2], 0, 0, 0, 1); k.g.matrixWorldNeedsUpdate = true; } }
  api.jdi = t => { t = Math.max(0, Math.min(1, t)); polohy(t); pos.value = Math.round(t * 1000); if (cfg.poZmene) cfg.poZmene(t); kresli(); };
  api.stuj = () => { cancelAnimationFrame(raf); raf = 0; tl.textContent = '▶'; };
  api.hraj = () => { if (raf) return api.stuj(); let p = null, od = api.t > 0.995 ? 0 : api.t; tl.textContent = '⏸'; const T = (typeof cfg.cas === 'function' ? cfg.cas() : cfg.cas || 3) * 1000; const krok = c => { if (p == null) p = c; const t = od + (c - p) / T; api.jdi(t); if (t < 1 && el.isConnected) raf = requestAnimationFrame(krok); else api.stuj(); }; raf = requestAnimationFrame(krok); };
  api.cely = () => { zoom = 1; kresli(); }; api.kresli = kresli;
  api.png = () => { vykresli(); return r.domElement.toDataURL('image/png'); };
  function uklid() { for (const g of sk.children.slice()) { sk.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } if (tex) { tex.dispose(); tex = null; } platna.splice(0).forEach(x => x.dispose()); }
  api.nastav = (K, o = {}) => {
    uklid(); const vice = (o.platna || []).map(c => { const x = new THREE.CanvasTexture(c); x.minFilter = THREE.LinearFilter; x.anisotropy = 4; platna.push(x); return x; }); if (o.platno) { tex = new THREE.CanvasTexture(o.platno); tex.anisotropy = r.capabilities.getMaxAnisotropy(); tex.minFilter = THREE.LinearMipmapLinearFilter; }
    kusy = []; const vz = o.vzorky || [0, 0.5, 1], boxy = vz.map(() => new THREE.Box3()), v = new THREE.Vector3();
    for (const k of K) {
      const g = new THREE.Group(); g.matrixAutoUpdate = false;
      for (const c of PLOCHY.kusy(k.O.map(x => (PLOCHY.obsah(x) < 0 && x === k.O[0] ? x.slice().reverse() : x)))) {
        const tv = new THREE.Shape(c.obrys.map(b => new THREE.Vector2(b[0], b[1]))); c.diry.forEach(d => tv.holes.push(new THREE.Path(d.map(b => new THREE.Vector2(b[0], b[1])))));
        const geo = new THREE.ShapeGeometry(tv), tx = k.tex != null ? vice[k.tex] : tex; if (k.uv && tx) { const q = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < q.count; i++) { const w = k.uv([q.getX(i), q.getY(i)]); u.setXY(i, w[0], 1 - w[1]); } } else if (tex) { const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, o.naRub ? 1 - p.getX(i) / o.W : p.getX(i) / o.W, 1 - p.getY(i) / o.H); }
        // u listu s osou y dolů je lícová strana ta, kde trojúhelníky běží opačně
        const lic = new THREE.MeshLambertMaterial({ color: tx ? 0xffffff : k.barva || '#ffffff', map: tx || null, side: o.naRub ? THREE.FrontSide : THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), rub = new THREE.MeshLambertMaterial({ color: k.rub || '#e9e6df', side: o.naRub ? THREE.BackSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
        g.add(new THREE.Mesh(geo, lic), new THREE.Mesh(geo, rub));
        if (k.cara !== false) for (const q of [c.obrys, ...c.diry]) g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(q.map(b => new THREE.Vector3(b[0], b[1], 0))), new THREE.LineBasicMaterial({ color: 0x555a63, transparent: true, opacity: 0.55 })));
      }
      sk.add(g); kusy.push({ g, poloha: k.poloha });
      vz.forEach((t, i) => { const [p, a, b] = k.poloha(t); for (const x of k.O[0]) boxy[i].expandByPoint(v.set(p[0] + a[0] * x[0] + b[0] * x[1], p[1] + a[1] * x[0] + b[1] * x[1], p[2] + a[2] * x[0] + b[2] * x[1])); });
    }
    // sledovat = kamera se během skládání přibližuje podle velikosti; jinak se vejde všechno najednou
    if (K.length) { if (!o.sledovat) { boxy[0] = boxy.reduce((a, b) => a.union(b)); boxy.length = 1; } zabery = boxy.map((b, i) => ({ t: vz[i], s: b.getCenter(new THREE.Vector3()), r: Math.max(10, b.getSize(v).length() / 2) })); }
    api.jdi(o.t != null ? o.t : api.t);
  };
  pos.addEventListener('input', () => { api.stuj(); api.jdi(pos.value / 1000); }); tl.addEventListener('click', api.hraj);
  const U = new Map(); let roz = 0; const c = r.domElement;
  c.addEventListener('pointerdown', e => { try { c.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } U.set(e.pointerId, [e.clientX, e.clientY]); roz = 0; });
  c.addEventListener('pointermove', e => { const a = U.get(e.pointerId); if (!a) return; if (U.size === 1) { az -= (e.clientX - a[0]) * 0.008; el0 = Math.max(-1.5, Math.min(1.5, el0 + (e.clientY - a[1]) * 0.008)); } U.set(e.pointerId, [e.clientX, e.clientY]); if (U.size === 2) { const [p, q] = [...U.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (roz) zoom = Math.max(0.3, Math.min(12, zoom * d / roz)); roz = d; } kresli(); });
  const pryc = e => { U.delete(e.pointerId); roz = 0; }; c.addEventListener('pointerup', pryc); c.addEventListener('pointercancel', pryc);
  c.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(0.3, Math.min(12, zoom * Math.exp(-e.deltaY * 0.0012))); kresli(); }, { passive: false });
  new ResizeObserver(kresli).observe(el);
  return api;
};
/** Potisk archu (prvky papir2d) na plátno pro texturu; w × h mm. Vrací Promise<canvas>. */
window.PAPIR_SCENA.potisk = async function (a, o = {}) {
  const k = (o.px || 2048) / Math.max(a.w, a.h), i = new Image(), c = document.createElement('canvas'); c.width = Math.round(a.w * k); c.height = Math.round(a.h * k);
  i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(window.PAPIR.svg(a, { papir: o.papir || '#ffffff', vrstvy: o.vrstvy || ['tisk'] })); await i.decode(); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c;
};
