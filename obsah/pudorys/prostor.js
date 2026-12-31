/* Půdorys a rozvody – prostorový náhled: stíny, dveře, okna, nábytek z dílů, rozvody i svisle,
   vodorovný řez, procházka v očích člověka a snímek. three.js se načte až při prvním otevření. */
(function () {
'use strict';
const U = window.PUDORYS, J = window.PUDJADRO, W = window.PUDVYPOCTY;
const { V, bod, cl, geometrie, prepocitejTrasy, bodSteny, vyskaSteny, orizni, projekce, TYPY_STEN, TYPY_ROZVODU, PRVKY, KAT_PRVKU, NABYTEK, BARVY_PODLAH } = J;
const { $, $$ } = U;
const M = 0.01;   // cm → m
let T = null, cekaSnimek = false;

function nactiThree() {
  return new Promise((ok, chyba) => {
    if (window.THREE) return ok();
    const s = document.createElement('script');
    s.src = 'lib/three.r128.min.js'; s.onload = ok; s.onerror = () => chyba(new Error('Knihovna pro 3D se nenačetla.'));
    document.head.appendChild(s);
  });
}
async function otevri() {
  $('#okno3d').showModal();
  try { await nactiThree(); if (!T) init(); } catch (e) { console.error(e); U.toast('3D náhled se nepodařilo spustit: ' + e.message, true); return; }
  T.bezi = true; T.chuze = false; $('#v3chuze').classList.remove('aktivni'); $('#chuzeDotyk').hidden = true;
  postav(); vycentruj(); napoveda(); $('#platno3d').focus(); smycka();
}
function init() {
  const THREE = window.THREE, cv = $('#platno3d');
  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xcfdce8).convertSRGBToLinear();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 400);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb4ab9c, 0.74));
  const slunce = new THREE.DirectionalLight(0xfff1dc, 0.6); slunce.castShadow = true; slunce.shadow.mapSize.set(2048, 2048); slunce.shadow.bias = -0.0004; slunce.shadow.normalBias = 0.03;
  scene.add(slunce, slunce.target);
  const protisvit = new THREE.DirectionalLight(0xdfeaff, 0.14); protisvit.position.set(-8, 9, -10); scene.add(protisvit);
  const skupina = new THREE.Group(); scene.add(skupina);
  T = { renderer, scene, camera, skupina, slunce, cil: new THREE.Vector3(), r: 20, th: -0.7, ph: 0.95, bezi: false, chuze: false, oko: new THREE.Vector3(), yaw: 0, pitch: 0, klavesy: new Set(), tex: {}, spinave: true, cas: 0, zem: null };
  const uk = new Map(); let pinch = null;
  cv.addEventListener('pointerdown', e => { cv.focus(); try { cv.setPointerCapture(e.pointerId); } catch { /* */ } uk.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, s: e.shiftKey }); });
  cv.addEventListener('pointermove', e => {
    const u = uk.get(e.pointerId); if (!u) return;
    const dx = e.clientX - u.x, dy = e.clientY - u.y;
    u.x = e.clientX; u.y = e.clientY; T.spinave = true;
    if (T.chuze) { T.yaw += dx * 0.004; T.pitch = cl(T.pitch + dy * 0.004, -1.3, 1.3); return; }
    if (uk.size === 2) {
      const [a, b] = Array.from(uk.values()), d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) T.r = cl(T.r * pinch / d, 1, 200);
      pinch = d; posun(dx / 2, dy / 2); return;
    }
    if (u.b === 2 || u.s) posun(dx, dy);
    else { T.th -= dx * 0.008; T.ph = cl(T.ph - dy * 0.008, 0.05, Math.PI / 2 - 0.002); }
  });
  const konec = e => { uk.delete(e.pointerId); if (uk.size < 2) pinch = null; };
  cv.addEventListener('pointerup', konec); cv.addEventListener('pointercancel', konec);
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); T.spinave = true; if (T.chuze) krok(-Math.sign(e.deltaY) * 0.25, 0); else T.r = cl(T.r * Math.exp(e.deltaY * 0.0012), 1, 200); }, { passive: false });
  const mapa = { w: 'vpred', arrowup: 'vpred', s: 'vzad', arrowdown: 'vzad', a: 'vlevo', d: 'vpravo', arrowleft: 'otocL', arrowright: 'otocP', q: 'otocL', e: 'otocP' };
  $('#okno3d').addEventListener('keydown', e => {
    const k = mapa[e.key.toLowerCase()];
    if (!T.chuze || !k || e.target.tagName === 'INPUT') return;
    e.preventDefault(); T.klavesy.add(k);
  });
  window.addEventListener('keyup', e => { const k = mapa[e.key.toLowerCase()]; if (k) T.klavesy.delete(k); });
  window.addEventListener('blur', () => T.klavesy.clear());
  $$('#chuzeDotyk [data-krok]').forEach(b => {
    b.addEventListener('pointerdown', e => { e.preventDefault(); T.klavesy.add(b.dataset.krok); });
    for (const u of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(u, () => T.klavesy.delete(b.dataset.krok));
  });
  ['#v3vse', '#v3pruhl', '#v3rozv', '#v3nab'].forEach(s => { $(s).onchange = postav; });
  $('#v3rez').oninput = () => { clearTimeout(T.casRez); T.casRez = setTimeout(postav, 60); popisRezu(); };
  $('#v3shora').onclick = () => { if (T.chuze) prepniChuzi(); T.th = 0; T.ph = Math.PI / 2 - 0.002; T.spinave = true; };
  $('#v3chuze').onclick = prepniChuzi;
  $('#v3foto').onclick = () => { cekaSnimek = true; T.spinave = true; };
  $('#okno3d').addEventListener('close', () => { T.bezi = false; T.klavesy.clear(); });
  popisRezu();
}
const rez = () => { const v = +$('#v3rez').value; return v >= +$('#v3rez').max ? Infinity : v; };
function popisRezu() { const v = rez(); $('#v3rezT').textContent = v === Infinity ? 'bez řezu' : J.fmtCislo(v, 0) + ' cm'; }
function napoveda() {
  $('#napoveda3d').textContent = T.chuze ? 'Chůze: W A S D nebo šipky, rozhlížení tažením. Esc zavře náhled.' : 'Tažení otáčí, pravé tlačítko nebo Shift posouvá, kolečko přibližuje.';
}
function posun(dx, dy) {
  const THREE = window.THREE, k = T.r * 0.0016;
  T.cil.addScaledVector(new THREE.Vector3(Math.cos(T.th), 0, -Math.sin(T.th)), -dx * k).addScaledVector(new THREE.Vector3(Math.sin(T.th), 0, Math.cos(T.th)), -dy * k);
}

/* ---------- procházka ---------- */
function prepniChuzi() {
  T.chuze = !T.chuze; T.spinave = true;
  $('#v3chuze').classList.toggle('aktivni', T.chuze); $('#chuzeDotyk').hidden = !(T.chuze && matchMedia('(pointer: coarse)').matches);
  if (T.chuze) {
    const p = U.P(), G = geometrie(p, U.proj.aktivni);
    const m = G.mistnosti.slice().sort((a, b) => (/předsíň|chodba|zádveří/i.test(W.nazevM(b)) - /předsíň|chodba|zádveří/i.test(W.nazevM(a))) || b.plocha - a.plocha)[0];
    if (!m) { T.chuze = false; $('#v3chuze').classList.remove('aktivni'); $('#chuzeDotyk').hidden = true; U.toast('Procházka potřebuje aspoň jednu uzavřenou místnost.', true); return; }
    T.G = G; T.oko.set(m.popis.x * M, ((p.uroven || 0) + 165) * M, m.popis.y * M); T.pitch = -0.05;
    // pohled do nejdelšího volného směru
    let nej = 0; for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * Math.PI; let d = 0; while (d < 15 && volno(T.oko.x - Math.sin(a) * d, T.oko.z - Math.cos(a) * d)) d += 0.25; if (d > nej) { nej = d; T.yaw = a; } }
    if (rez() !== Infinity) { $('#v3rez').value = $('#v3rez').max; popisRezu(); postav(); }
  }
  napoveda(); $('#platno3d').focus();
}
/* Stěna zastaví, dveřmi a průchodem se projde. */
function volno(x, z) {
  const q = bod(x / M, z / M), p = U.P();
  for (const id in T.G.st) {
    const g = T.G.st[id], pr = projekce(q, g.A, g.B);
    if (pr.d > g.t / 2 + 18) continue;
    const s = V.dot(V.sub(q, g.A), g.d);
    if (!p.otvory.some(o => o.stena === id && (o.parapet || 0) < 20 && Math.abs(s - o.pos) < o.sirka / 2 - 12)) return false;
  }
  return true;
}
function krok(vpred, stranou) {
  const s = Math.sin(T.yaw), c = Math.cos(T.yaw), dx = -s * vpred + c * stranou, dz = -c * vpred - s * stranou;
  const uvnitr = !volno(T.oko.x, T.oko.z);           // kdo stojí ve zdi, smí ven
  if (uvnitr || volno(T.oko.x + dx, T.oko.z)) T.oko.x += dx;
  if (uvnitr || volno(T.oko.x, T.oko.z + dz)) T.oko.z += dz;
}

function smycka(cas) {
  if (!T || !T.bezi) return;
  const cv = T.renderer.domElement, w = cv.clientWidth, h = cv.clientHeight, pr = T.renderer.getPixelRatio();
  const dt = Math.min(0.05, ((cas || 0) - T.cas) / 1000 || 0); T.cas = cas || 0;
  if (w && h && (cv.width !== Math.floor(w * pr) || cv.height !== Math.floor(h * pr))) {
    T.renderer.setSize(w, h, false); T.camera.aspect = w / h; T.spinave = true;
  }
  if (T.chuze && T.klavesy.size) {
    const k = T.klavesy, v = 2.2 * dt;
    if (k.has('otocL')) T.yaw += 1.8 * dt; if (k.has('otocP')) T.yaw -= 1.8 * dt;
    krok((k.has('vpred') - k.has('vzad')) * v, (k.has('vpravo') - k.has('vlevo')) * v); T.spinave = true;
  }
  if (T.spinave) {
    T.spinave = false;
    const kam = T.camera; kam.fov = T.chuze ? 68 : 45; kam.updateProjectionMatrix();
    if (T.chuze) {
      kam.position.copy(T.oko);
      kam.lookAt(T.oko.x - Math.sin(T.yaw) * Math.cos(T.pitch), T.oko.y + Math.sin(T.pitch), T.oko.z - Math.cos(T.yaw) * Math.cos(T.pitch));
    } else {
      const c = T.cil;
      kam.position.set(c.x + T.r * Math.cos(T.ph) * Math.sin(T.th), c.y + T.r * Math.sin(T.ph), c.z + T.r * Math.cos(T.ph) * Math.cos(T.th));
      kam.lookAt(c);
    }
    T.renderer.render(T.scene, kam);
    if (cekaSnimek) { cekaSnimek = false; cv.toBlob(b => { if (b) U.stahni(b, U.nazevSouboru('3D') + '.png'); }, 'image/png'); }
  }
  requestAnimationFrame(smycka);
}

/* ---------- textury podlah (kreslené na plátno, 1 dlaždice = 2 × 2 m) ---------- */
function texturaPodlahy(druh) {
  if (T.tex[druh] !== undefined) return T.tex[druh];
  const THREE = window.THREE, c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d'), zakl = '#' + (BARVY_PODLAH[druh] || 0xd9d4cc).toString(16).padStart(6, '0');
  let nah = 7; const rnd = () => (nah = (nah * 16807) % 2147483647) / 2147483647;
  x.fillStyle = zakl; x.fillRect(0, 0, 512, 512);
  if (['dřevo', 'laminát', 'vinyl'].includes(druh)) {
    for (let r = 0; r < 10; r++) {
      const y = r * 51.2, od = rnd() * 512;
      for (let i = -1; i < 3; i++) { const x0 = od + i * 300 - 300; x.fillStyle = `rgba(${rnd() > 0.5 ? '255,240,215' : '60,35,10'},${0.05 + rnd() * 0.14})`; x.fillRect(x0, y, 300, 51.2); x.fillStyle = 'rgba(40,22,8,.4)'; x.fillRect(x0, y, 1.5, 51.2); }
      for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(70,40,15,${0.03 + rnd() * 0.06})`; x.fillRect(rnd() * 512, y + rnd() * 50, 60 + rnd() * 160, 1); }
      x.fillStyle = 'rgba(40,22,8,.4)'; x.fillRect(0, y, 512, 1.5);
    }
  } else if (druh === 'dlažba') {
    const n = 4, a = 512 / n;                       // 50 × 50 cm
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = `rgba(255,255,255,${rnd() * 0.18})`; x.fillRect(i * a, j * a, a, a); }
    x.fillStyle = 'rgba(90,95,100,.55)'; for (let i = 0; i < n; i++) { x.fillRect(i * a, 0, 2, 512); x.fillRect(0, i * a, 512, 2); }
  } else if (druh) for (let i = 0; i < 9000; i++) { x.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.07)'; x.fillRect(rnd() * 512, rnd() * 512, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.5, 0.5); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
  return (T.tex[druh] = t);
}

/* ---------- stavba scény ---------- */
function postav() {
  const THREE = window.THREE, sk = T.skupina, proj = U.proj;
  sk.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); });
  while (sk.children.length) sk.remove(sk.children[0]);
  const vse = $('#v3vse').checked, pruhl = $('#v3pruhl').checked, sRozv = $('#v3rozv').checked, sNab = $('#v3nab').checked;
  const mat = {};
  const material = (barva, dal) => {
    const k = barva + JSON.stringify(dal || {});
    if (mat[k]) return mat[k];
    mat[k] = new THREE.MeshStandardMaterial(Object.assign({ color: barva, roughness: 0.85, metalness: 0, transparent: !!(dal && dal.opacity < 1) }, dal || {}));
    mat[k].color.convertSRGBToLinear(); return mat[k];          // barvy jsou zapsané v sRGB, výpočet světla je lineární
  };
  let strop = Infinity;   // výška řezu nad podlahou patra
  const pridej = (mesh, stin) => { mesh.castShadow = stin !== false; mesh.receiveShadow = true; sk.add(mesh); return mesh; };
  /* Hranol nad mnohoúhelníkem mezi výškami z0 a z1 (oříznutý řezem). */
  const vysun = (pts, z0, z1, m, stin, zaklad) => {
    z1 = Math.min(z1, (zaklad || 0) + strop);
    const c = [];
    for (const q of pts) if (!c.length || V.dist(q, c[c.length - 1]) > 0.05) c.push(q);
    if (c.length > 2 && V.dist(c[0], c[c.length - 1]) < 0.05) c.pop();
    if (c.length < 3 || z1 - z0 < 0.1) return null;
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(c.map(q => new THREE.Vector2(q.x * M, -q.y * M))), { depth: (z1 - z0) * M, bevelEnabled: false });
    const mesh = new THREE.Mesh(geo, m); mesh.rotation.x = -Math.PI / 2; mesh.position.y = z0 * M;
    return pridej(mesh, stin);
  };
  /* Kvádr v místních souřadnicích tělesa (x doprava, y ode zdi, z nahoru), T0 = { x, y, rot, z }. */
  const kvadr = (T0, x0, y0, z0, x1, y1, z1, m, stin) => {
    z1 = Math.min(z1, strop); if (z1 - z0 < 0.05 || x1 - x0 < 0.01 || y1 - y0 < 0.01) return null;
    const a = (T0.rot || 0) * Math.PI / 180, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) * M, (z1 - z0) * M, (y1 - y0) * M), m);
    mesh.position.set((T0.x + cx * Math.cos(a) - cy * Math.sin(a)) * M, (T0.z + (z0 + z1) / 2) * M, (T0.y + cx * Math.sin(a) + cy * Math.cos(a)) * M);
    mesh.rotation.y = -a; return pridej(mesh, stin);
  };
  const valec = (T0, cx, cy, z0, z1, r, m, r2) => {
    z1 = Math.min(z1, strop); if (z1 - z0 < 0.05) return null;
    const a = (T0.rot || 0) * Math.PI / 180, mesh = new THREE.Mesh(new THREE.CylinderGeometry((r2 || r) * M, r * M, (z1 - z0) * M, 24), m);
    mesh.position.set((T0.x + cx * Math.cos(a) - cy * Math.sin(a)) * M, (T0.z + (z0 + z1) / 2) * M, (T0.y + cx * Math.sin(a) + cy * Math.cos(a)) * M);
    return pridej(mesh);
  };
  const trubka = (a, b, r, m) => {
    const A = new THREE.Vector3(a[0] * M, a[2] * M, a[1] * M), B = new THREE.Vector3(b[0] * M, b[2] * M, b[1] * M), L = A.distanceTo(B); if (L < 1e-3) return;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), m);
    mesh.position.copy(A).add(B).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); pridej(mesh, false);
  };
  const patra = vse ? proj.patra.map((_, i) => i) : [proj.aktivni];
  let b = [Infinity, Infinity, -Infinity, -Infinity], maxz = 0, minz = Infinity;
  const sklo = () => material(0xa9d0ee, { opacity: 0.28, roughness: 0.1, side: THREE.DoubleSide }), bila = () => material(0xf4f4f2, { roughness: 0.5 });
  for (const pi of patra) {
    const p = proj.patra[pi], G = geometrie(p, pi), z0 = p.uroven || 0;
    prepocitejTrasy(p, G);
    strop = pi === proj.aktivni || !vse ? rez() : Infinity;
    minz = Math.min(minz, z0);
    // spáru mezi podlažími vyplní obvodové zdivo, jinak by mezi patry prosvítalo
    const pod = vse && pi > 0 ? proj.patra[pi - 1] : null, spara = pod ? Math.max(0, Math.min(60, z0 - (pod.uroven || 0) - pod.vyska)) : 0, zd = z0 - spara;
    const matSteny = w => { const barva = (TYPY_STEN[w.typ] || TYPY_STEN.pricka).v3; const dal = pruhl ? { opacity: 0.28, depthWrite: false } : {}; return [material(strop === Infinity ? 0x9aa1a9 : 0x59636e, dal), material(barva, dal)]; };
    for (const id in G.st) {
      const g = G.st[id], w = g.w, H = vyskaSteny(p, w), ms = matSteny(w);
      const o0 = U.boxBodu(g.poly); b = [Math.min(b[0], o0[0]), Math.min(b[1], o0[1]), Math.max(b[2], o0[2]), Math.max(b[3], o0[3])];
      maxz = Math.max(maxz, z0 + H);
      const rot = Math.atan2(g.d.y, g.d.x) * 180 / Math.PI, kus = (a, c) => orizni(orizni(g.poly, g.A, g.d, a, 1), g.A, g.d, c, -1);
      let s = -1e9;
      for (const o of p.otvory.filter(x => x.stena === id).sort((a, c) => a.pos - c.pos)) {
        const s0 = o.pos - o.sirka / 2, s1 = o.pos + o.sirka / 2, par = o.parapet || 0, hor = par + o.vyska, S = o.strana || 1;
        vysun(kus(s, s0), zd, z0 + H, ms, !pruhl, z0);
        if (par > 0 || spara > 0) vysun(kus(s0, s1), zd, z0 + par, ms, !pruhl, z0);
        if (hor < H && hor < strop) vysun(kus(s0, s1), z0 + hor, z0 + H, ms, !pruhl, z0);
        const c = bodSteny(g, o.pos, 0), T0 = { x: c.x, y: c.y, rot, z: z0 }, L = o.sirka / 2, bi = bila();
        if (o.typ === 'okno' || o.typ === 'balkon') {
          const r = 6;
          kvadr(T0, -L, -3.5, par, -L + r, 3.5, hor, bi); kvadr(T0, L - r, -3.5, par, L, 3.5, hor, bi); kvadr(T0, -L, -3.5, par, L, 3.5, par + r, bi); kvadr(T0, -L, -3.5, hor - r, L, 3.5, hor, bi);
          const n = o.sirka > 110 ? Math.round(o.sirka / 90) : 1; for (let i = 1; i < n; i++) kvadr(T0, -L + o.sirka * i / n - 4, -3.5, par, -L + o.sirka * i / n + 4, 3.5, hor, bi);
          kvadr(T0, -L + r, -0.8, par + r, L - r, 0.8, hor - r, sklo(), false);
          if (o.typ === 'okno') kvadr(T0, -L - 3, -g.t / 2 - 3, par - 3, L + 3, g.t / 2 + 3, par, bi);
        } else if (o.typ !== 'pruchod') {
          const dr = material(0xb98d62, { roughness: 0.6 }), za = material(0xe9e4db, { roughness: 0.6 });
          for (const k of [-1, 1]) kvadr(T0, k > 0 ? L - 3 : -L, -g.t / 2 - 1, 0, k > 0 ? L : -L + 3, g.t / 2 + 1, hor, za);
          kvadr(T0, -L, -g.t / 2 - 1, hor - 3, L, g.t / 2 + 1, hor, za);
          if (o.typ === 'posuvne') { const q = bodSteny(g, o.pos + o.sirka * 0.9, S * (g.t / 2 + 4)); kvadr({ x: q.x, y: q.y, rot, z: z0 }, -L, -2, 1, L, 2, o.vyska, dr); }
          else for (const [sh, smer, sir] of W.kridlaDveri(o)) {          // křídlo pootevřené na 80°
            const Z = bodSteny(g, sh, S * g.t / 2), u = 80 * Math.PI / 180, d = V.add(V.mul(g.d, smer * Math.cos(u)), V.mul(g.n, S * Math.sin(u)));
            const T1 = { x: Z.x, y: Z.y, rot: Math.atan2(d.y, d.x) * 180 / Math.PI, z: z0 };
            kvadr(T1, 0, -2, 1, sir - 3, 2, o.vyska - 4, dr);
            const kov = material(0x9aa0a6, { metalness: 0.6, roughness: 0.4 }); kvadr(T1, sir - 18, -7, 103, sir - 8, 7, 105, kov);
          }
        }
        s = s1;
      }
      vysun(orizni(g.poly, g.A, g.d, s, 1), zd, z0 + H, ms, !pruhl, z0);
    }
    for (const id in G.inc) if (G.stupen[id] >= 3) {          // jádro styku tří a více stěn
      const nej = G.inc[id].reduce((a, c) => (c.t > a.t ? c : a)).g.w;
      vysun([].concat(...G.rohy[id]), zd, z0 + vyskaSteny(p, nej) - 0.2, matSteny(nej), !pruhl, z0);
    }
    for (const m of G.mistnosti) {
      const druh = (m.zaznam && m.zaznam.podlaha) || '';
      vysun(m.rohy, z0 - 12, z0, new THREE.MeshStandardMaterial({ map: texturaPodlahy(druh), roughness: druh === 'dlažba' ? 0.45 : 0.8 }), false);
      // strop je vidět jen zdola (při procházce), shora se do místnosti kouká
      const geo = new THREE.ShapeGeometry(new THREE.Shape(m.rohy.map(q => new THREE.Vector2(q.x * M, q.y * M))));
      const s = new THREE.Mesh(geo, material(0xfbfaf7)); s.rotation.x = Math.PI / 2; s.position.y = (z0 + p.vyska) * M; s.receiveShadow = false;
      if (strop === Infinity && !vse) sk.add(s); else geo.dispose();
    }
    if (sNab) for (const n of p.nabytek) if (/^schody/.test(n.typ) && pi > 0 && !proj.patra[pi + 1]) vyustSchodu(n, { x: n.x, y: n.y, rot: n.rot || 0, z: z0 }, { kvadr, material });
      else nabytek(n, { x: n.x, y: n.y, rot: n.rot || 0, z: z0 }, { kvadr, valec, material, vyska: p.vyska, sklo });
    if (sRozv) {
      for (const r of p.rozvody) {
        const d = TYPY_ROZVODU[r.typ]; if (!d || !proj.vrstvy[d.skup]) continue;
        const mr = material(new THREE.Color(d.barva).getHex(), { roughness: 0.5 }), tl = d.skup === 'odpad' ? 0.045 : d.skup === 'vzt' ? 0.06 : 0.011 * d.w, y = z0 + (r.z || 0);
        for (let i = 0; i < r.body.length - 1; i++) trubka([r.body[i].x, r.body[i].y, y], [r.body[i + 1].x, r.body[i + 1].y, y], tl, mr);
        if (!r.bezSvislych) for (const { i, e } of W.prvkyTrasy(p, r)) trubka([r.body[i].x, r.body[i].y, y], [r.body[i].x, r.body[i].y, z0 + (e.z || 0)], tl, mr);
      }
    }
    if (proj.vrstvy.prvky) for (const e of p.prvky) if (PRVKY[e.typ] && (sRozv || ['radiator', 'svetlo', 'svetloS'].includes(e.typ))) prvek(e, { x: e.x, y: e.y, rot: e.rot || 0, z: z0 }, { kvadr, valec, material });
  }
  if (!isFinite(b[0])) b = [0, 0, 1000, 800];
  if (!isFinite(minz)) minz = 0;
  T.rozsah = { b, maxz: maxz || 280, minz };
  const R = Math.max(b[2] - b[0], b[3] - b[1], 400) * M;
  if (T.zem) { T.scene.remove(T.zem); T.zem.geometry.dispose(); T.zem.material.dispose(); }
  T.zem = new THREE.Mesh(new THREE.CircleGeometry(R * 4, 48), new THREE.MeshStandardMaterial({ color: 0xc9d3c4, roughness: 1 }));
  T.zem.material.color.convertSRGBToLinear(); T.zem.rotation.x = -Math.PI / 2; T.zem.position.set((b[0] + b[2]) / 2 * M, (minz - 12.5) * M, (b[1] + b[3]) / 2 * M); T.zem.receiveShadow = true; T.scene.add(T.zem);
  const c = T.zem.position, S = T.slunce; S.position.set(c.x + R * 0.7, c.y + R * 1.7, c.z + R * 0.9); S.target.position.copy(c);
  const k = S.shadow.camera; k.left = k.bottom = -R; k.right = k.top = R; k.near = 0.1; k.far = R * 5; k.updateProjectionMatrix();
  T.renderer.shadowMap.needsUpdate = true; T.spinave = true;
}
function vycentruj() {
  const { b, maxz, minz } = T.rozsah;
  T.cil.set((b[0] + b[2]) / 2 * M, (minz + (maxz - minz) * 0.3) * M, (b[1] + b[3]) / 2 * M);
  T.r = Math.max(b[2] - b[0], b[3] - b[1]) * M * 1.35 + 3; T.spinave = true;
}

/* V nejvyšším patře schody nikam nepokračují – je tu vidět otvor ve stropě se zábradlím (otevřená je strana, kterou se vychází). */
function vyustSchodu(n, T0, N) {
  const w = n.w / 2, h = n.h / 2, tma = N.material(0x3a3f45), kov = N.material(0xaab0b6, { metalness: 0.6, roughness: 0.35 }), madlo = N.material(0xb98d62, { roughness: 0.65 });
  if (n.typ === 'schodyL') { const s = Math.min(w, h); N.kvadr(T0, -w, -h, 0, w, -h + s, 0.6, tma, false); N.kvadr(T0, -w, -h + s, 0, -w + s, h, 0.6, tma, false); return; }
  N.kvadr(T0, -w, -h, 0, w, h, 0.6, tma, false);
  for (const x of [-w + 2, w - 2]) {
    N.kvadr(T0, x - 2, -h, 92, x + 2, h, 96, madlo);
    for (let y = -h + 2; y <= h; y += Math.max(12, n.h / Math.round(n.h / 14))) N.kvadr(T0, x - 0.8, y - 0.8, 0, x + 0.8, y + 0.8, 92, kov);
  }
  N.kvadr(T0, -w, h - 4, 92, w, h, 96, madlo);
  for (let x = -w + 14; x < w - 4; x += 14) N.kvadr(T0, x - 0.8, h - 2.8, 0, x + 0.8, h - 1.2, 92, kov);
}

/* ---------- vybavení složené z kvádrů a válců ---------- */
function nabytek(n, T0, N) {
  const d = NABYTEK[n.typ]; if (!d) return;
  const w = n.w, h = n.h, v = n.v || d.v, x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
  const m = (barva, dal) => N.material(barva, dal), k = (a, b, c, e, f, g, mt, s) => N.kvadr(T0, a, b, c, e, f, g, mt, s), val = (a, b, c, e, r, mt, r2) => N.valec(T0, a, b, c, e, r, mt, r2);
  const drevo = m(0xb98d62, { roughness: 0.65 }), svetle = m(0xefece6, { roughness: 0.55 }), latka = m(0x7d8b99), latka2 = m(0x93a0ad), bile = m(0xfafafa, { roughness: 0.25 }), kov = m(0xaab0b6, { metalness: 0.6, roughness: 0.35 }), tmave = m(0x2b2f34, { roughness: 0.4 }), deska = m(0x6f675d, { roughness: 0.4 });
  const nohy = (z, t, mt) => { for (const a of [x0 + 2, x1 - 2 - t]) for (const b of [y0 + 2, y1 - 2 - t]) k(a, b, 0, a + t, b + t, z, mt); };
  const spotrebic = (kruh) => { k(x0, y0, 0, x1, y1, v, bile); k(x0 + 2, y1, v - 13, x1 - 2, y1 + 0.6, v - 3, m(0xd5d9dd)); if (kruh) { const s = N.valec(T0, 0, y1 + 0.5, v * 0.45 - 0.6, v * 0.45 + 0.6, w * 0.3, tmave); if (s) { s.rotation.order = 'YXZ'; s.rotation.y = -(T0.rot || 0) * Math.PI / 180; s.rotation.x = Math.PI / 2; } } else k(x0 + 6, y1, 8, x1 - 6, y1 + 0.6, v - 18, m(0xe8ebee)); };
  const skrinka = (a, b, z, vrch) => { k(a, y0, 8, b, y1 - 2, z - 4, svetle); k(a, y0, 0, b, y1 - 7, 8, m(0x555a60)); k(a, y0, z - 4, b, y1, z, vrch || deska); const c = Math.max(1, Math.round((b - a) / 60)); for (let i = 1; i < c; i++) k(a + (b - a) * i / c - 0.4, y1 - 2.2, 10, a + (b - a) * i / c + 0.4, y1 - 1.7, z - 6, m(0xa8a49c)); };
  switch (n.typ) {
    case 'postel2': case 'postel1': case 'postelD': {
      const lm = n.typ === 'postelD' ? 45 : v;
      k(x0, y0, 0, x1, y0 + 5, lm + 45, drevo); k(x0, y0 + 5, 8, x1, y1, lm - 18, drevo); k(x0 + 2, y0 + 6, lm - 18, x1 - 2, y1 - 2, lm, m(0xfbfaf6)); k(x0 + 1, y0 + h * 0.36, lm - 8, x1 - 1, y1 - 1, lm + 5, latka2);
      const c = n.typ === 'postel2' ? 2 : 1; for (let i = 0; i < c; i++) k(x0 + w * i / c + 6, y0 + 9, lm, x0 + w * (i + 1) / c - 6, y0 + 48, lm + 10, m(0xffffff));
      break;
    }
    case 'gauc': case 'kreslo': { const o = Math.min(22, w * 0.18); k(x0, y0, 6, x1, y1, 40, latka); k(x0, y0, 40, x1, y0 + 24, v, latka); k(x0, y0, 40, x0 + o, y1, 60, latka); k(x1 - o, y0, 40, x1, y1, 60, latka); const c = Math.max(1, Math.round((w - 2 * o) / 75)); for (let i = 0; i < c; i++) k(x0 + o + (w - 2 * o) * i / c + 1, y0 + 24, 40, x0 + o + (w - 2 * o) * (i + 1) / c - 1, y1 - 2, 48, latka2); break; }
    case 'gaucL': k(x0, y0, 6, x1, y0 + 95, 44, latka); k(x0, y0 + 95, 6, x0 + 95, y1, 44, latka); k(x0, y0, 44, x1, y0 + 22, v, latka); k(x0, y0 + 22, 44, x0 + 22, y1, v, latka); break;
    case 'stul': case 'psaci': case 'konfer': k(x0, y0, v - 4, x1, y1, v, drevo); nohy(v - 4, 6, drevo); if (n.typ === 'psaci') { k(-28, y0 + 10, v + 10, 28, y0 + 13, v + 45, tmave); k(-8, y0 + 8, v, 8, y0 + 20, v + 11, tmave); } break;
    case 'stulK': val(0, 0, v - 4, v, Math.min(w, h) / 2, drevo); val(0, 0, 4, v - 4, 5, kov); val(0, 0, 0, 4, Math.min(w, h) / 4, kov); break;
    case 'zidle': k(x0, y0, 42, x1, y1, 47, drevo); nohy(42, 4, drevo); k(x0, y0, 47, x1, y0 + 4, v, drevo); break;
    case 'zidleK': val(0, 0, 0, 7, w * 0.45, tmave); val(0, 0, 7, 44, 3, kov); val(0, 0, 44, 52, w * 0.42, latka); k(-w * 0.34, y0 + 4, 56, w * 0.34, y0 + 11, v, latka); break;
    case 'bar': val(0, 0, 0, 3, w * 0.45, kov); val(0, 0, 3, v - 6, 3, kov); val(0, 0, v - 6, v, w * 0.46, tmave); break;
    case 'skrin': { k(x0, y0, 0, x1, y1 - 2, v, svetle); const c = Math.max(1, Math.round(w / 55)); for (let i = 0; i < c; i++) { k(x0 + w * i / c + 0.5, y1 - 2, 6, x0 + w * (i + 1) / c - 0.5, y1, v - 2, svetle); k(x0 + w * (i + 0.86) / c, y1, 95, x0 + w * (i + 0.9) / c, y1 + 2, 125, kov); } break; }
    case 'komoda': k(x0, y0, 0, x1, y1, v, drevo); for (let i = 1; i < 3; i++) k(x0 + 2, y1, v * i / 3 - 0.5, x1 - 2, y1 + 0.4, v * i / 3 + 0.5, tmave); break;
    case 'regal': k(x0, y0, 0, x1, y0 + 1.5, v, drevo); for (let x = 0; x <= Math.max(1, Math.round(w / 50)); x++) { const q = x0 + (w - 2) * x / Math.max(1, Math.round(w / 50)); k(q, y0, 0, q + 2, y1, v, drevo); } for (let z = 0; z <= v - 2; z += (v - 2) / 6) { k(x0, y0, z, x1, y1, z + 2, drevo); if (z < v - 30) k(x0 + 4, y0 + 3, z + 2, x0 + w * (0.4 + (Math.round(z) % 5) * 0.09), y1 - 8, z + 24, m([0x8a5a44, 0x4d6a7d, 0x7b7f4a][Math.round(z / 33) % 3])); } break;
    case 'klavir': k(x0, y0, 0, x1, y1 - 25, v, tmave); k(x0, y1 - 25, 60, x1, y1, 74, tmave); k(x0 + 6, y1 - 17, 74, x1 - 6, y1 - 2, 75.5, bile); break;
    case 'linka': skrinka(x0, x1, v); k(x0, y0, 145, x1, y0 + 35, 215, svetle); break;
    case 'ostruvek': k(x0 + 4, y0 + 4, 8, x1 - 4, y1 - 4, v - 4, svetle); k(x0 + 8, y0 + 8, 0, x1 - 8, y1 - 8, 8, tmave); k(x0, y0, v - 4, x1, y1, v, deska); break;
    case 'drez': skrinka(x0, x1, v); k(-w * 0.3, y0 + 10, v, w * 0.3, y1 - 8, v + 0.6, kov); k(-1.5, y0 + 5, v, 1.5, y0 + 8, v + 28, kov); k(-1.5, y0 + 5, v + 26, 1.5, y0 + 24, v + 28, kov); break;
    case 'sporak': k(x0, y0, 0, x1, y1, v - 1, bile); k(x0 + 1, y0 + 1, v - 1, x1 - 1, y1 - 1, v, tmave); k(x0 + 5, y1, 20, x1 - 5, y1 + 0.6, v - 24, tmave); break;
    case 'trouba': k(x0, y0, 0, x1, y1 - 1, v, svetle); k(x0 + 1, y1 - 1, 85, x1 - 1, y1, 143, tmave); break;
    case 'lednice': k(x0, y0, 0, x1, y1, v, m(0xdfe3e7, { roughness: 0.35 })); k(x0 + 1, y1, v * 0.36, x1 - 1, y1 + 0.4, v * 0.36 + 1, tmave); k(x1 - 7, y1, v * 0.42, x1 - 4, y1 + 3, v * 0.72, kov); break;
    case 'mycka': spotrebic(false); break;
    case 'pracka': case 'susicka': spotrebic(true); break;
    case 'wc': case 'bidet': if (n.typ === 'wc') k(x0 + 2, y0, 0, x1 - 2, y0 + 16, 95, bile); k(-w * 0.27, y0 + 14, 0, w * 0.27, y1 - 14, v - 8, bile); { const r = Math.min(w / 2, (h - 14) / 2), s = val(0, y1 - r, v - 12, v, r, bile, r); if (s) s.scale.z = 1; } k(-w * 0.42, y0 + 14, v - 12, w * 0.42, y1 - w * 0.45, v, bile); break;
    case 'umyvadlo': case 'umyvadlo2': k(x0, y0, v - 16, x1, y1, v, bile); for (const s of n.typ === 'umyvadlo' ? [0] : [-w / 4, w / 4]) { const s2 = (n.typ === 'umyvadlo' ? w : w / 2) / 2 - 6; k(s - s2, y0 + 12, v, s + s2, y1 - 5, v + 0.4, m(0xd3dbe2)); k(s - 1.5, y0 + 4, v, s + 1.5, y0 + 7, v + 14, kov); k(s - 1.5, y0 + 4, v + 12, s + 1.5, y0 + 17, v + 14, kov); } k(x0 + 6, y0, 30, x1 - 6, y1 - 6, v - 16, svetle); break;
    case 'vana': k(x0, y0, 0, x1, y1, v - 3, bile); k(x0, y0, v - 3, x1, y0 + 7, v, bile); k(x0, y1 - 7, v - 3, x1, y1, v, bile); k(x0, y0, v - 3, x0 + 9, y1, v, bile); k(x1 - 9, y0, v - 3, x1, y1, v, bile); k(x0 + 9, y0 + 7, v - 3, x1 - 9, y1 - 7, v - 2.4, m(0xcfe0ea)); break;
    case 'sprcha': k(x0, y0, 0, x1, y1, 5, bile); k(x0, y1 - 1, 5, x1, y1, v, N.sklo(), false); k(x1 - 1, y0, 5, x1, y1 - 1, v, N.sklo(), false); k(-1.2, y0 + 1, 100, 1.2, y0 + 3, 210, kov); k(-10, y0 + 12, 207, 10, y0 + 32, 209, kov); break;
    case 'schody': { const c = Math.max(3, Math.round(N.vyska / 17.5)); for (let i = 0; i < c; i++) k(x0, y1 - h * (i + 1) / c, Math.max(0, N.vyska * (i + 1) / c - 24), x1, y1 - h * i / c, N.vyska * (i + 1) / c, drevo); break; }
    case 'schodyL': { const s = Math.min(w, h) / 2, a = Math.max(1, Math.round((h - s) / 26)), c = Math.max(1, Math.round((w - s) / 26)), kr = N.vyska / (a + c + 1); let z = 0; for (let i = 0; i < a; i++) { z += kr; k(x0, y1 - (h - s) * (i + 1) / a, Math.max(0, z - 24), x0 + s, y1 - (h - s) * i / a, z, drevo); } z += kr; k(x0, y0, z - 24, x0 + s, y0 + s, z, drevo); for (let i = 0; i < c; i++) { z += kr; k(x0 + s + (w - s) * i / c, y0, z - 24, x0 + s + (w - s) * (i + 1) / c, y0 + s, z, drevo); } break; }
    case 'komin': case 'sloup': k(x0, y0, 0, x1, y1, N.vyska, m(0xc9c3b9)); break;
    case 'krb': k(x0, y0, 0, x1, y1, v, tmave); k(x0 + 8, y1, 45, x1 - 8, y1 + 0.6, 85, m(0xe08a3c, { emissive: 0x8a3a08 })); val(0, 0, v, N.vyska, 7.5, tmave); break;
    case 'auto': k(x0, y0, 28, x1, y1, 82, m(0x5b7fa6, { roughness: 0.3, metalness: 0.3 })); k(x0 + 12, y0 + h * 0.28, 82, x1 - 12, y1 - h * 0.14, v, m(0x33404d, { roughness: 0.15 })); for (const a of [x0 + 11, x1 - 11]) for (const b of [y0 + h * 0.19, y1 - h * 0.2]) { const s = val(a, b, 22, 42, 32, tmave); if (s) { s.rotation.order = 'YXZ'; s.rotation.y = -(T0.rot || 0) * Math.PI / 180; s.rotation.z = Math.PI / 2; } } break;
    default: k(x0, y0, 0, x1, y1, v, svetle);
  }
}
function prvek(e, T0, N) {
  const m = N.material, z = e.z || 0, k = (a, b, c, d, f, g, mt) => N.kvadr(T0, a, b, c, d, f, g, mt), bile = m(0xf7f7f5, { roughness: 0.4 });
  const barva = m(new window.THREE.Color(KAT_PRVKU[PRVKY[e.typ].kat].barva).getHex(), { roughness: 0.5 });
  switch (e.typ) {
    case 'radiator': { const L = (e.delka || 80) / 2; k(-L, 3, z, L, 11, z + 60, bile); for (let x = -L + 4; x < L - 2; x += 5) k(x, 11, z + 4, x + 2.4, 11.8, z + 56, bile); break; }
    case 'svetlo': N.valec(T0, 0, 0, z - 6, z, 18, m(0xfff6dc, { emissive: 0xffe9b0, emissiveIntensity: 0.7 })); break;
    case 'svetloS': k(-6, 0, z - 9, 6, 9, z + 9, m(0xfff6dc, { emissive: 0xffe9b0, emissiveIntensity: 0.7 })); break;
    case 'rozvadec': k(-18, 0, z - 25, 18, 4, z + 25, m(0xe3e6e9)); break;
    case 'kotel': k(-22, 0, z, 22, 34, z + 75, bile); break;
    case 'zasobnik': N.valec(T0, 0, 27, z, z + 110, 25, bile); break;
    case 'rozdelovac': k(-35, 0, z, 35, 10, z + 45, bile); break;
    case 'vztJednotka': k(-30, 0, z, 30, 45, z + 60, bile); break;
    case 'stoupacka': N.valec(T0, 0, 0, 0, 280, 5.5, barva); break;
    case 'vpust': k(-6, -6, 0, 6, 6, 0.6, m(0x9aa0a6)); break;
    default: { const s = e.typ === 'zasuvka2' ? 8 : 4; k(-s, PRVKY[e.typ].stena ? 0 : -4, z - 4, s, PRVKY[e.typ].stena ? 1.6 : 4, z + 4, ['zasuvka', 'zasuvka2', 'zasuvkaIP', 'vypinac', 'vypinac2', 'schodovy', 'data', 'tvz', 'hlasic', 'wifi'].includes(e.typ) ? bile : barva); }
  }
}
window.PUDPROSTOR = { otevri, stav: () => T, volno, krok, prepniChuzi };
})();
