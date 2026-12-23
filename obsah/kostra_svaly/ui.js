// Kostra a svaly – 3D scéna a rozhraní. Data: data.js (KOSTRA_DATA), logika: jadro.js (KOSTRA_JADRO).
// Kreslí se jen na vyžádání (pohyb kamery, změna stavu). Klepnutí, bubliny i popisky čtou jeden pomocný
// snímek, kde má každá síť vlastní barvu (číslo) – rychlejší než paprsek proti milionu trojúhelníků.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const D = KOSTRA_DATA, J = KOSTRA_JADRO, $ = id => document.getElementById(id);
const T = (s, p) => (window.I18N && I18N.t ? I18N.t(s, p) : p ? s.replace(/\{(\w+)\}/g, (_, k) => p[k]) : s);
const el = (tag, vl, ...deti) => { const e = Object.assign(document.createElement(tag), vl || {}); e.append(...deti.filter(x => x != null)); return e; };
const lat = s => { const e = el('div', { className: 'latina', textContent: s }); e.dataset.i18n = 'ne'; return e; };
const P = Object.fromEntries(D.pojmy.map(p => [p.id, p]));
const KLIC = 'webapp_kostra_svaly';
let data; try { data = J.ocisti(JSON.parse(localStorage.getItem(KLIC))); } catch (e) { data = J.ocisti(null); }
const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(data)); } catch (e) { /* plné úložiště */ } };

/* ---------- scéna ---------- */
const scenaEl = $('scena'), platno = $('platno');
let r3;
try { r3 = new THREE.WebGLRenderer({ canvas: platno, antialias: true, alpha: true }); } catch (e) { $('nacitaniText').textContent = 'Prohlížeč neumí WebGL, 3D model se nedá zobrazit.'; $('prubeh').hidden = true; }
const scena = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(28, 1, .05, 30);
kamera.position.set(0, .95, 4.2);
const svetlo = new THREE.DirectionalLight(0xffffff, 2.1), protisvetlo = new THREE.DirectionalLight(0xbfd4ff, .8);
svetlo.position.set(-.6, .8, 1); protisvetlo.position.set(1, .3, -.4);
kamera.add(svetlo, protisvetlo, svetlo.target, protisvetlo.target); svetlo.target.position.set(0, 0, -1); protisvetlo.target.position.set(0, 0, -1);
scena.add(kamera, new THREE.HemisphereLight(0xffffff, 0x8a8078, 1.5));
const ovl = new OrbitControls(kamera, platno);
ovl.target.set(0, .87, 0); ovl.enableDamping = true; ovl.dampingFactor = .12; ovl.minDistance = .15; ovl.maxDistance = 7; ovl.zoomToCursor = true;

const mat = (drsnost, vl) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: drsnost, ...vl });
const DUCH = { transparent: true, opacity: .09, depthWrite: false };
const M = {
  kost: mat(.62), sval: mat(.5), duch: mat(.8, DUCH),
  vyber: mat(.45, { color: 0xffd9a0, emissive: 0xff8a00, emissiveIntensity: .42 }),
  cast: mat(.45, { color: 0xc8f0ff, emissive: 0x0090ff, emissiveIntensity: .6 }),
  duchKost: mat(.8, { ...DUCH, opacity: .2 }),
  dobre: mat(.45, { emissive: 0x19b34a, emissiveIntensity: .6 }), spatne: mat(.45, { emissive: 0xff1a1a, emissiveIntensity: .7 }),
};

const site = [], podlePojmu = {};      // síť: { mesh, id, pojem, popis, strana, vrstva, idMat }
const VRSTVY = { skeleton: 'kostra', 'deep muscles': 'hloubka', 'superficial muscles': 'povrch' };
/* nervy, cévy a orgány: samostatné soubory, stáhnou se až při prvním zapnutí nebo výběru */
const SOUBOR = { nervy: 'nervy', tepny: 'cevy', zily: 'cevy', organy: 'organy' }, VRSTVA_TYPU = { nerv: 'nervy', mozek: 'nervy', tepna: 'tepny', zila: 'zily', organ: 'organy' };
const BARVA_TYPU = { nerv: 0xf4c21f, mozek: 0xe0a6a0, tepna: 0xd62a22, zila: 0x2f62d0, organ: 0xc98a78 };
const BARVY = { t_plicni: 0x2f62d0, v_plicni: 0xd62a22, b_celni: 0xe08a7c, b_temenni: 0xe6bd62, b_tylni: 0x8fb572, b_spankovy: 0x77a9d6, b_insula: 0xb58ad0, b_limbic: 0xd07fae, b_callosum: 0xf0e6d2, b_hippo: 0x58c0b0, b_bazalni: 0xd98a3a, b_thalamus: 0xa06ad0, b_hypot: 0xe05a8a, b_epifyza: 0x4a90d0, b_plexus: 0xc03a5a, b_bila: 0xf2ece0, b_mozecek: 0xc79a80, b_kmen: 0xe8cfa0, b_micha: 0xf7e39a,
  o_srdce: 0xb8302c, o_plice: 0xe59a97, o_prudusky: 0xd9d2c0, o_hrtan: 0xcfdbe0, o_stitna: 0xa8323a, o_brzlik: 0xe3c08a, o_branice: 0xb45248, o_slinne: 0xe8b878, o_jazyk: 0xd8706c, o_hltan: 0xd98880, o_jicen: 0xc9786a, o_zaludek: 0xdc8f78, o_jatra: 0x8c3328, o_zlucnik: 0x5f9a3c, o_slinivka: 0xe8b04e, o_slezina: 0x7c3350, o_tenke: 0xe6a184, o_tluste: 0xc27a5a, o_ledviny: 0x96402f, o_nadledviny: 0xe2a63e, o_mocovod: 0xe6d29a, o_mechyr: 0xe3c46a, o_prostata: 0xc08a94, o_varlata: 0xe2c4b0, o_penis: 0xd59a88, o_dno: 0xb04a40 };
const soustava = id => VRSTVA_TYPU[P[id].typ];
const stazeni = {}, nactene = new Set();
const st = { vrstvy: { kostra: true, hloubka: true, povrch: true, nervy: false, tepny: false, zily: false, organy: false }, oblast: '', vybrane: [], cast: null, jen: null, okoli: true, skryte: new Set(), znacky: {}, kviz: null };
let hotovo = false;

function pridejSit(mesh, nazev, vrstva) {
  const { klic, strana } = J.rozeber(nazev), c = D.casti[klic]; if (!c) return;
  const id = site.length + 1, idMat = new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide });
  idMat.color.setRGB((id & 255) / 255, (id >> 8) / 255, 0, THREE.LinearSRGBColorSpace);
  const s = { mesh, id, pojem: c[0], popis: c[1] || '', strana, vrstva, idMat };
  site.push(s); (podlePojmu[s.pojem] ||= []).push(s);
}
const vrstvaPojmu = id => soustava(id) || (podlePojmu[id].some(s => s.vrstva === 'povrch') ? 'povrch' : podlePojmu[id][0].vrstva);

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), stahni = (soubor, prubeh) => new Promise((ano, ne) => loader.load('kostra_svaly/' + soubor + '.glb', ano, prubeh, ne));
const chybi = vrstva => SOUBOR[vrstva] && !nactene.has(SOUBOR[vrstva]);
/* vrátí true, až je soubor vrstvy ve scéně; false = nepodařilo se */
async function zajisti(vrstva) {
  if (!chybi(vrstva)) return true;
  const f = SOUBOR[vrstva]; $('nacitaniText').textContent = 'Načítám další vrstvu…'; $('prubeh').hidden = true; $('nacitani').hidden = false;
  try { await (stazeni[f] ||= pridejSoubor(f)); return true; }
  catch (e) { console.warn(e); delete stazeni[f]; Dialog.chyba('Vrstvu se nepodařilo načíst. Zkontrolujte připojení a zkuste to znovu.'); return false; }
  finally { $('nacitani').hidden = true; }
}
async function pridejSoubor(f) {
  const g = await stahni(f), seznam = []; g.scene.traverse(o => { if (o.isMesh) seznam.push(o); });
  for (const o of seznam) {
    const id = D.casti[J.rozeber(o.userData.name).klic][0], n = o.geometry.attributes.position.count, b = new Float32Array(n * 3), c = new THREE.Color(BARVY[id] ?? BARVA_TYPU[P[id].typ]);
    for (let i = 0; i < n; i++) c.toArray(b, i * 3);
    o.geometry.setAttribute('color', new THREE.BufferAttribute(b, 3)); o.geometry.computeVertexNormals(); o.visible = false; pridejSit(o, o.userData.name, soustava(id));
  }
  scena.add(g.scene); scena.updateMatrixWorld(true); nactene.add(f); mapaIds = null;
}

async function nacti() {
  await MeshoptDecoder.ready;
  const [g, dopl] = await Promise.all([
    stahni('telo', e => { if (e.total) $('prubeh').value = Math.min(1, e.loaded / e.total); }),
    fetch('kostra_svaly/doplnky.json').then(o => { if (!o.ok) throw new Error('HTTP ' + o.status); return o.json(); }),
  ]);
  const seznam = []; let kostra = null, barva = [.9, .86, .76];
  g.scene.traverse(o => { if (o.isMesh) seznam.push(o); });
  for (const o of seznam) { pridejSit(o, o.userData.name, VRSTVY[o.userData.layer]); if (o.userData.name === 'Left lunate') { kostra = o.parent; const c = o.geometry.attributes.color; barva = [c.getX(0), c.getY(0), c.getZ(0)]; } }
  for (const x of dopl) {   // kosti, které v hlavním modelu chybějí
    const geo = new THREE.BufferGeometry(), n = x.v.length / 3;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(x.v, 3)); geo.setIndex(x.f);
    geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => barva).flat(), 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, M.kost); kostra.add(m); pridejSit(m, x.nazev, 'kostra');
  }
  scena.add(g.scene); scena.updateMatrixWorld(true);
  for (const s of site) if (s.strana) {   // zdrojový model má pár stran popletených (krátký ohýbač palce) – rozhoduje poloha
    const x = new THREE.Box3().setFromObject(s.mesh).getCenter(new THREE.Vector3()).x; if (Math.abs(x) > .02) s.strana = x > 0 ? 'vlevo' : 'vpravo';
  }
  hotovo = true; $('nacitani').hidden = true;
  obnovStav();
  const h = decodeURIComponent(location.hash.slice(1)); if (P[h]) vyber(h, { priblizit: true }); else pohled('predek', false);
}

/* ---------- vzhled podle stavu ---------- */
/* co stojí před vnitřními vrstvami, je průsvitné: svaly vždy, lebka u všech, hrudní koš a pánev u cév a orgánů */
const KOSTI_PRED = { hlava: ['nervy', 'tepny', 'zily', 'organy'], hrudnik: ['tepny', 'zily', 'organy'], kycel: ['organy'] };
const boxyOblasti = {};
function vOblasti(s) {   // nerv nebo céva patří do každé oblasti, kterou prochází
  if (!SOUBOR[s.vrstva] || P[s.pojem].o === st.oblast) return P[s.pojem].o === st.oblast;
  const o = st.oblast, b = (boxyOblasti[o] ||= (KONCETINY.includes(o) ? ['vlevo', 'vpravo'] : [null]).map(str => ramec(q => !SOUBOR[q.vrstva] && P[q.pojem].o === o && (!str || q.strana === str))));
  s.vOblasti ||= {};
  return (s.vOblasti[o] ??= (() => {   // aspoň pár bodů sítě uvnitř kvádru oblasti
    const a = s.mesh.geometry.attributes.position, v = new THREE.Vector3(); let n = 0;
    for (let i = 0; i < a.count && n < 6; i++) { v.fromBufferAttribute(a, i).applyMatrix4(s.mesh.matrixWorld); if (b.some(x => x.containsPoint(v))) n++; }
    return n > 5;
  })());
}
function obnovStav() {
  const uvnitr = new Set(Object.keys(SOUBOR).filter(v => st.vrstvy[v])); for (const id of st.vybrane) if (soustava(id)) uvnitr.add(soustava(id));
  const { vybrane, cast, jen, znacky } = st, aktivni = vybrane.length > 0 && st.okoli && !st.kviz;
  for (const s of site) {
    const p = P[s.pojem], vybrana = vybrane.includes(s.pojem);
    let vid = st.vrstvy[s.vrstva] && (!st.oblast || vOblasti(s)) && !st.skryte.has(s.pojem);
    if (jen) vid = jen.includes(s.pojem);
    if (vybrana && !st.kviz) vid = true;
    s.mesh.visible = vid;
    const kost = s.vrstva === 'kostra', sval = !kost && !SOUBOR[s.vrstva];
    s.duch = !jen && !vybrana && !znacky[s.pojem] && (kost ? aktivni && vybrane.some(i => soustava(i) && !KONCETINY.includes(P[i].o)) || (KOSTI_PRED[p.o] || []).some(v => uvnitr.has(v)) : aktivni || sval && uvnitr.size > 0);
    s.mesh.material = znacky[s.pojem] ? M[znacky[s.pojem]] : vybrana ? (cast && s.popis === cast ? M.cast : M.vyber) : s.duch ? (kost ? M.duchKost : M.duch) : s.vrstva === 'kostra' ? M.kost : M.sval;
    s.mesh.renderOrder = s.duch ? 1 : 0;
  }
  $('spodek').hidden = !(st.skryte.size || jen || (aktivni && st.vybrane.length)) || !!st.kviz;
  document.querySelectorAll('[data-vrstva]').forEach(b => b.setAttribute('aria-pressed', st.vrstvy[b.dataset.vrstva]));
  $('popisky').setAttribute('aria-pressed', data.popisky);
  zmenaPohledu();
}

/* ---------- kreslení na vyžádání ---------- */
let ceka = 0, let3 = null, klidCas = 0, dprPohyb = 1, dprPlne = 1, pohyb = false, posledni = 0;
function pozadej() { if (!ceka && r3 && hotovo) ceka = requestAnimationFrame(kresli); }
function kresli(ted) {
  ceka = 0; let dal = false;
  if (let3) {
    const k = Math.min(1, (ted - let3.t0) / let3.ms), e = k < .5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
    ovl.target.lerpVectors(let3.c0, let3.c1, e);
    const u = let3.u0 + let3.du * e, v = let3.v0 + (let3.v1 - let3.v0) * e, d = let3.d0 * (let3.d1 / let3.d0) ** e;
    kamera.position.setFromSphericalCoords(d, v, u).add(ovl.target);
    if (k >= 1) let3 = null; dal = true;
  }
  if (ovl.update()) dal = true;
  // pomalá grafika: během pohybu nižší rozlišení, po zastavení plné
  if (dal && pohyb && ted - posledni < 400) { const dt = ted - posledni; if (dt > 34) dprPohyb = Math.max(.5, dprPohyb * .88); else if (dt < 19) dprPohyb = Math.min(dprPlne, dprPohyb * 1.04); }
  posledni = ted; pohyb = dal;
  const chci = dal ? dprPohyb : dprPlne; if (Math.abs(r3.getPixelRatio() - chci) > .04 || (!dal && r3.getPixelRatio() !== chci)) r3.setPixelRatio(chci);
  r3.render(scena, kamera);
  if (dal) pozadej();
}
function zmenaPohledu() { mapaIds = null; skryjPopisky(); clearTimeout(klidCas); klidCas = setTimeout(popisky, 220); pozadej(); }
ovl.addEventListener('change', zmenaPohledu); ovl.addEventListener('start', () => { let3 = null; });
new ResizeObserver(() => {
  const w = scenaEl.clientWidth, h = scenaEl.clientHeight; if (!w || !h || !r3) return;
  dprPlne = Math.min(2, devicePixelRatio || 1); dprPohyb = dprPlne; r3.setPixelRatio(dprPlne); r3.setSize(w, h, false);
  kamera.aspect = w / h; kamera.updateProjectionMatrix(); $('cary').setAttribute('viewBox', `0 0 ${w} ${h}`); zmenaPohledu();
}).observe(scenaEl);

/* ---------- pomocný snímek s čísly sítí ---------- */
let mapaIds = null, cil = null;
function snimekIds() {
  if (mapaIds || !hotovo) return mapaIds;
  const w = Math.max(1, Math.round(scenaEl.clientWidth / 2)), h = Math.max(1, Math.round(scenaEl.clientHeight / 2));
  if (!cil || cil.width !== w || cil.height !== h) { if (cil) cil.dispose(); cil = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
  const puv = site.map(s => [s.mesh.material, s.mesh.visible]);
  for (const s of site) { s.mesh.material = s.idMat; if (s.duch) s.mesh.visible = false; }
  r3.setRenderTarget(cil); r3.setClearColor(0, 0); r3.clear(); r3.render(scena, kamera);
  const px = new Uint8Array(w * h * 4); r3.readRenderTargetPixels(cil, 0, 0, w, h, px); r3.setRenderTarget(null);
  site.forEach((s, i) => { [s.mesh.material, s.mesh.visible] = puv[i]; });
  return (mapaIds = { w, h, px });
}
function sitV(x, y) {   // CSS px ve scéně; u okraje zkusí i blízké okolí (tenké kosti, prst na displeji)
  const m = snimekIds(); if (!m) return null;
  for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [3, 3], [-3, 3], [3, -3], [-3, -3]]) {
    const X = Math.round(x / 2) + dx, Y = m.h - 1 - Math.round(y / 2) + dy; if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) continue;
    const i = (Y * m.w + X) * 4, id = m.px[i] + (m.px[i + 1] << 8); if (id) return site[id - 1];
  }
  return null;
}

/* ---------- popisky po stranách ---------- */
function skryjPopisky() { $('stitky').replaceChildren(); $('cary').replaceChildren(); $('bublina').hidden = true; }
function popisky() {
  if (!hotovo || !data.popisky || st.kviz || let3 || document.hidden) return;
  const m = snimekIds(), S = {}; if (!m) return;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = (y * m.w + x) * 4, id = m.px[i] + (m.px[i + 1] << 8); if (!id) continue;
    const s = site[id - 1], k = s.pojem + s.strana, a = (S[k] ||= { s, n: 0, x: 0, y: 0, b: [] }); a.n++; a.x += x; a.y += y; if (a.n % 7 === 1) a.b.push([x, y]);
  }
  const W = scenaEl.clientWidth, H = scenaEl.clientHeight, vys = W < 520 ? 20 : 25, max = Math.min(W < 520 ? 8 : 17, Math.floor((H - 40) / vys));
  const vnitrni = Object.keys(SOUBOR).some(v => st.vrstvy[v]), blizko = ovl.getDistance() < 1.7 || st.oblast || st.vybrane.length, kand = {};
  for (const a of Object.values(S)) {
    const id = a.s.pojem; if (vnitrni && soustava(id)) a.n = a.n * 15 + 15; if (a.n < 22 || (!P[id].zakl && !blizko) || (st.vybrane.length && !st.vybrane.includes(id))) continue;
    const cx = a.x / a.n, cy = a.y / a.n, b = a.b.reduce((p, q) => ((q[0] - cx) ** 2 + (q[1] - cy) ** 2 < (p[0] - cx) ** 2 + (p[1] - cy) ** 2 ? q : p));
    (kand[id] ||= []).push({ id, n: a.n, x: b[0] * 2, y: H - b[1] * 2 });
  }
  const vlevo = [], vpravo = [];
  for (const k of Object.values(kand).sort((a, b) => Math.max(...b.map(q => q.n)) - Math.max(...a.map(q => q.n)))) {
    const L = k.find(q => q.x < W / 2), R = k.find(q => q.x >= W / 2);
    const chciL = L && (!R || vlevo.length <= vpravo.length);
    if (chciL && vlevo.length < max) vlevo.push(L); else if (R && vpravo.length < max) vpravo.push(R); else if (L && vlevo.length < max) vlevo.push(L);
  }
  const cary = [], tl = [];
  for (const [sl, jeL] of [[vlevo, true], [vpravo, false]]) {
    sl.sort((a, b) => a.y - b.y); let y = 0; for (const q of sl) { q.ty = Math.max(q.y, y + vys, 18); y = q.ty; }
    let dno = H - 18 + vys; for (const q of [...sl].reverse()) { q.ty = Math.min(q.ty, dno - vys); dno = q.ty; }
    for (const q of sl) {
      const b = el('button', { type: 'button', textContent: P[q.id].cs, title: P[q.id].la }); b.style.top = q.ty + 'px'; b.style[jeL ? 'left' : 'right'] = '8px'; b.onclick = () => vyber(q.id); q.b = b; q.L = jeL; tl.push(b);
    }
  }
  $('stitky').replaceChildren(...tl);
  requestAnimationFrame(() => { // až po překladu názvů – kvůli šířce štítku
    if (!mapaIds) return; const NS = 'http://www.w3.org/2000/svg';
    for (const q of [...vlevo, ...vpravo]) {
      const l = document.createElementNS(NS, 'line'), k = document.createElementNS(NS, 'circle'), x = q.L ? 8 + q.b.offsetWidth : W - 8 - q.b.offsetWidth;
      for (const [a, v] of [['x1', x], ['y1', q.ty], ['x2', q.x], ['y2', q.y]]) l.setAttribute(a, v);
      k.setAttribute('cx', q.x); k.setAttribute('cy', q.y); k.setAttribute('r', 2.5); cary.push(l, k);
    }
    $('cary').replaceChildren(...cary);
  });
}

/* ---------- kamera ---------- */
const UHLY = { predek: 0, vpravo: -Math.PI / 2, zezadu: Math.PI, vlevo: Math.PI / 2 };
const ramec = filtr => { const b = new THREE.Box3(); for (const s of site) if (filtr(s)) b.expandByObject(s.mesh); return b; };
function leti(b, uhel, plynule = true) {
  if (b.isEmpty()) return;
  const c1 = b.getCenter(new THREE.Vector3()), v = b.getSize(new THREE.Vector3()), tg = Math.tan(kamera.fov * Math.PI / 360);
  const okraj = 1.07, sirka = Math.max(v.x, v.z);
  const d1 = Math.min(ovl.maxDistance, Math.max(.35, Math.max(v.y / 2 / tg, sirka / 2 / tg / kamera.aspect * (data.popisky ? 1.35 : 1)) * okraj + Math.min(v.x, v.z) / 2));
  const s = new THREE.Spherical().setFromVector3(kamera.position.clone().sub(ovl.target));
  let du = (uhel ?? s.theta) - s.theta; du = Math.atan2(Math.sin(du), Math.cos(du));
  let3 = { t0: performance.now(), ms: plynule && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 650 : 1, c0: ovl.target.clone(), c1, u0: s.theta, du, v0: s.phi, v1: uhel === undefined ? s.phi : 1.5, d0: s.radius, d1 };
  pozadej();
}
/* u končetin jen pravá strana – obě naráz by byly drobné a daleko od sebe */
const KONCETINY = ['paze', 'predlokti', 'ruka', 'stehno', 'berec', 'noha'];
const ramecOblasti = o => ramec(s => !SOUBOR[s.vrstva] && (!o || P[s.pojem].o === o && (!KONCETINY.includes(o) || s.strana === 'vpravo')));
const pohled = (u, pl) => leti(st.jen ? ramec(s => s.mesh.visible) : ramecOblasti(st.oblast), UHLY[u], pl);
/* z které strany je pojem vidět: porovná střed s osou končetiny/trupu */
function priblizPojem(ids) {
  let b = ramec(s => ids.includes(s.pojem));
  if (ids.length === 1 && b.max.x - b.min.x > .28 && podlePojmu[ids[0]].some(s => s.strana)) { const l = ramec(s => ids.includes(s.pojem) && s.strana === 'vpravo'); if (!l.isEmpty() && l.min.x < -.05 && l.max.x < .03) b = l; }
  const zadni = ids.every(i => P[i].o === 'zada') || b.getCenter(new THREE.Vector3()).z < ramec(s => s.vrstva === 'kostra' && P[s.pojem].o === P[ids[0]].o).getCenter(new THREE.Vector3()).z - .012;
  const roz = b.getSize(new THREE.Vector3()).multiplyScalar(.3).addScalar(.03); b.expandByVector(roz);
  leti(b, zadni ? Math.PI : 0);
}

/* ---------- výběr ---------- */
let poradi = 0;
async function vyber(id, { priblizit = false, sit = null, okoli } = {}) {
  const ja = ++poradi; if (chybi(vrstvaPojmu(id)) && (!await zajisti(vrstvaPojmu(id)) || ja !== poradi)) return;
  st.vybrane = [id]; st.pohyb = null; st.cast = sit && sit.popis ? sit.popis : null; st.okoli = okoli ?? (priblizit || vrstvaPojmu(id) === 'hloubka' && !sit);
  history.replaceState(null, '', '#' + id);
  detail(id, sit); obnovStav(); if (priblizit) priblizPojem([id]);
}
function zrusVyber() { poradi++; Object.assign(st, { vybrane: [], cast: null, pohyb: null, jen: null, znacky: {} }); history.replaceState(null, '', location.pathname + location.search); obnovStav(); }
const tl = (iko, text, fn, vl) => { const b = el('button', { className: 'tl', type: 'button', ...vl }, iko ? iko + ' ' : null, el('span', { textContent: text })); b.onclick = fn; return b; };
const polozka = (p, fn) => { const s = el('small', { textContent: p.la }); s.dataset.i18n = 'ne'; const b = el('button', { className: 'pol', type: 'button' }, el('span', { textContent: p.cs }), s); b.onclick = fn || (() => vyber(p.id, { priblizit: true })); return b; };

/* řada odkazů na jiné pojmy; bez cíle zůstane jen text */
const cipy = (pole, text, cilId, prekladat) => el('div', { className: 'casti' }, ...pole.map(q => { const c = cilId(q), b = el(c ? 'button' : 'span', { className: c ? 'tl' : 'tlumeny', textContent: text(q) }); if (c) { b.type = 'button'; b.onclick = () => vyber(c, { priblizit: true }); } if (!prekladat) b.dataset.i18n = 'ne'; return b; }));
function detail(id, sit) {
  const p = P[id], popis = [...new Set(podlePojmu[id].map(s => s.popis).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'cs', { numeric: true })), obsah = [];
  const odst = (h, t, ne) => { const o = el('p', { textContent: t }); if (ne) o.dataset.i18n = 'ne'; obsah.push(el('h3', { textContent: h }), o); };
  obsah.push(el('h2', { textContent: p.cs }), lat(p.la));
  if (sit && (sit.popis || sit.strana)) obsah.push(el('div', { className: 'kliknuto' }, '👆 ', sit.popis ? el('b', { textContent: sit.popis }) : null, sit.popis && sit.strana ? ' ' : null, sit.strana ? el('span', { textContent: sit.strana }) : null));
  obsah.push(el('div', { className: 'tlacitka' }, tl('🔍', 'Přiblížit', () => vyber(id, { priblizit: true })), tl('◌', 'Zprůhlednit okolí', e => { st.okoli = !st.okoli; e.currentTarget.setAttribute('aria-pressed', st.okoli); obnovStav(); }, { ariaPressed: String(st.okoli) }),
    tl('👤', 'Jen toto', () => { st.jen = [id]; obnovStav(); priblizPojem([id]); }), tl('🚫', 'Skrýt', () => { st.skryte.add(id); zrusVyber(); uvod(); })));
  if (p.typ === 'sval') { odst('Co dělá', p.f); odst('Začátek', p.z); odst('Úpon', p.u); if (p.n) obsah.push(el('h3', { textContent: 'Nerv' }), cipy(p.n.split(', '), n => n, n => D.nervy[n])); }
  else if (p.typ === 'nerv') {
    if (p.m) odst('Co ovládá', p.m); if (p.c) odst('Co vnímá', p.c); if (p.x) odst('Když je poškozený', p.x);
    const sv = D.pojmy.filter(q => q.n && q.n.split(', ').some(n => D.nervy[n] === id)); if (sv.length) obsah.push(el('h3', { textContent: 'Svaly, které řídí' }), cipy(sv, q => q.cs, q => q.id, true));
  } else obsah.push(el('p', { textContent: p.p }));
  if (popis.length > 1) obsah.push(el('h3', { textContent: 'Části' }), el('div', { className: 'casti' }, ...popis.map(c => { const b = el('button', { className: 'tl', type: 'button', textContent: c, ariaPressed: String(c === st.cast) }); b.onclick = () => { st.cast = st.cast === c ? null : c; b.parentElement.querySelectorAll('button').forEach(x => { x.ariaPressed = String(x === b && !!st.cast); }); obnovStav(); }; return b; })));
  const poh = D.pohyby.filter(m => m.svaly.includes(id));
  if (poh.length) obsah.push(el('h3', { textContent: 'Pohyby' }), el('div', { className: 'casti' }, ...poh.map(m => { const b = el('button', { className: 'tl', type: 'button', textContent: m.cs }); b.onclick = () => ukazPohyb(m); return b; })));
  $('panel').replaceChildren(...obsah); $('panel').scrollTop = 0;
}
function ukazPohyb(m) {
  Object.assign(st, { vybrane: [...m.svaly], cast: null, okoli: true, jen: null, oblast: '' }); popisOblasti(); obnovStav(); priblizPojem(m.svaly);
  $('panel').replaceChildren(el('h2', { textContent: m.cs }), el('p', { className: 'tlumeny', textContent: 'Na pohybu se podílejí hlavně tyto svaly:' }), ...m.svaly.map(i => { const b = polozka(P[i]); b.append(el('span', { className: 'tlumeny', textContent: P[i].f })); return b; }));
  $('panel').scrollTop = 0;
}

/* ---------- úvod a seznam ---------- */
function zdroj() {
  const z = el('p', { className: 'zdroj' }, el('span', { textContent: 'Výukový model dospělého muže, nenahrazuje lékařskou radu. Chybí v něm mízní cévy, některé drobné svaly a nervy, například brániční, podjazykový a dolní hýžďový.' }), el('br'), el('br'));
  const o = (t, h) => el('a', { textContent: t, href: h, target: '_blank', rel: 'noopener' }), i = el('span', {}, '3D: ', o('Écorché', 'https://github.com/Charleeh/ecorche'), ', ', o('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'), ' · ', o('BodyParts3D', 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/'), ', © The Database Center for Life Science, CC BY 4.0 · ', o('Z-Anatomy', 'https://www.z-anatomy.com/'), ', Gauthier Kervyn, CC BY-SA 4.0 · cranial nerves: University of Dundee, CAHID, CC BY 4.0 · brain: ', o('Brainder', 'https://brainder.org/'), ', A. M. Winkler, CC BY-SA 3.0');
  i.dataset.i18n = 'ne'; z.append(i, el('br'), el('span', { textContent: 'Úprava: doplněna jazylka, trojhranné a sezamské kosti, ledviny, bránice a svaly pánevního dna z BodyParts3D; nervy, cévy a ostatní orgány ze Z-Anatomy jsou přizpůsobené této kostře, jejich poloha je proto přibližná.' })); return z;
}
function seznam(otevrena) {
  return D.oblasti.map(o => {
    const det = el('details', { open: o.id === otevrena }), po = D.pojmy.filter(p => p.o === o.id);
    const cast = (h, typ) => { const x = po.filter(p => p.typ === typ); return x.length ? [el('h3', { textContent: h }), ...x.map(p => polozka(p))] : []; };
    det.append(el('summary', {}, el('span', { textContent: o.cs }), ' ', el('small', { textContent: po.length })), ...cast('Kosti', 'kost'), ...cast('Svaly', 'sval'), ...cast('Nervy', 'nerv'), ...cast('Mozek a mícha', 'mozek'), ...cast('Tepny', 'tepna'), ...cast('Žíly', 'zila'), ...cast('Orgány', 'organ')); return det;
  });
}
function uvod() {
  $('panel').replaceChildren(el('h2', { textContent: 'Prozkoumejte tělo' }), el('p', { className: 'tlumeny', textContent: 'Tažením otáčíte, kolečkem nebo dvěma prsty přibližujete. Klepněte na kteroukoli část a dozvíte se, k čemu slouží.' }),
    el('p', { className: 'tlumeny', textContent: 'Vrstvy nahoře vypínejte jednu po druhé, nebo svaly po jednom skrývejte a dostanete se až na kostru. Tlačítka Uvnitř přidají nervy s mozkem, tepny, žíly a orgány; svaly se přitom zprůhlední.' }), ...seznam(st.oblast), zdroj());
  $('panel').scrollTop = 0;
}

/* ---------- kvíz ---------- */
const nast = { rezim: 'najdi', typ: 'sval', oblast: '', vse: false };
function kvizUvod() {
  if (!hotovo) return; konecKvizu();
  const vyb = (popis, klic, moz) => { const s = el('select', { className: 'vstup' }, ...moz.map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = nast[klic]; s.onchange = () => { nast[klic] = s.value; stav(); }; return el('label', {}, el('span', { textContent: popis }), s); };
  const vse = el('input', { type: 'checkbox', checked: nast.vse }); vse.onchange = () => { nast.vse = vse.checked; stav(); };
  const info = el('p', { className: 'tlumeny' }), start = tl('▶', 'Začít', kvizStart, { className: 'tl hlavni-tl', id: 'kvStart' });
  const stav = () => { const n = Math.min(10, J.vyber(D, nast).length), r = data.rekordy[J.klicRekordu(nast)]; start.disabled = n < 1; info.textContent = n < 1 ? T('V tomto výběru nic není.') : r === undefined ? T('Počet otázek: {n}', { n }) : T('Počet otázek: {n}, váš rekord: {r}', { n, r }); };
  $('panel').replaceChildren(el('h2', { textContent: 'Kvíz' }), vyb('Jak hrát', 'rezim', [['najdi', 'Najít na modelu'], ['pojmenuj', 'Pojmenovat označené']]), vyb('Co zkoušet', 'typ', [['sval', 'Svaly'], ['kost', 'Kosti'], ['', 'Kosti i svaly'], ['nerv', 'Nervy'], ['mozek', 'Mozek a mícha'], ['tepna', 'Tepny'], ['zila', 'Žíly'], ['organ', 'Orgány']]),
    vyb('Oblast', 'oblast', [['', 'Celé tělo'], ...D.oblasti.map(o => [o.id, o.cs])]), el('label', { className: 'zatrh' }, vse, el('span', { textContent: 'I méně známé' })), info, start);
  stav();
}
async function kvizStart() { if (nast.typ && VRSTVA_TYPU[nast.typ] && !await zajisti(VRSTVA_TYPU[nast.typ])) return; zrusVyber(); st.skryte.clear(); st.kviz = { ...nast, ot: J.kviz(D, nast), i: 0, body: 0, hotovo: false, puvodni: { ...st.vrstvy } }; otazka(); }
function konecKvizu() { if (st.kviz) { Object.assign(st.vrstvy, st.kviz.puvodni); st.kviz = null; } st.oblast = ''; popisOblasti(); zrusVyber(); }
function otazka() {
  const k = st.kviz, q = k.ot[k.i], p = P[q.id], v = vrstvaPojmu(q.id); k.hotovo = false; st.znacky = {}; st.oblast = '';
  Object.assign(st.vrstvy, { kostra: true, hloubka: v === 'hloubka' || v === 'povrch', povrch: v === 'povrch' }); for (const s in SOUBOR) st.vrstvy[s] = s === v;
  const hlava = el('p', { className: 'tlumeny', textContent: T('Otázka {i} z {n}, správně {b}', { i: k.i + 1, n: k.ot.length, b: k.body }) }), dal = el('div', { id: 'kvDal' });
  if (k.rezim === 'najdi') {
    $('panel').replaceChildren(hlava, el('p', { textContent: 'Najděte na modelu a klepněte. Model můžete otočit.' }), el('p', { className: 'otazka', textContent: p.cs }), lat(p.la), dal);
    obnovStav(); if (k.oblast) leti(ramecOblasti(k.oblast), UHLY[k.oblast === 'zada' ? 'zezadu' : 'predek']); else pohled(p.o === 'zada' ? 'zezadu' : 'predek');
  } else {
    st.znacky[q.id] = 'cast';
    $('panel').replaceChildren(hlava, el('p', { className: 'otazka', textContent: 'Co je označené modře?' }), el('div', { className: 'moznosti' }, ...q.moznosti.map(id => { const b = el('button', { className: 'tl', type: 'button', textContent: P[id].cs }); b.dataset.id = id; b.onclick = () => odpoved(id); return b; })), dal);
    obnovStav(); priblizPojem([q.id]);
  }
}
function odpoved(id) {
  const k = st.kviz; if (!k || k.hotovo) return; const q = k.ot[k.i], ok = id === q.id; k.hotovo = true; if (ok) k.body++;
  st.znacky = { [q.id]: 'dobre' }; if (!ok) st.znacky[id] = 'spatne';
  document.querySelectorAll('.moznosti button').forEach(b => { if (b.dataset.id === q.id) b.classList.add('dobre'); else if (b.dataset.id === id) b.classList.add('spatne'); });
  const posl = k.i === k.ot.length - 1, h = el('div', { className: 'hlaska ' + (ok ? 'dobre' : 'spatne') }, el('b', { textContent: ok ? 'Správně!' : 'Vedle.' }), ' ');
  if (!ok && k.rezim === 'najdi') h.append(el('span', { textContent: T('Tohle je {co}. Správné místo svítí zeleně.', { co: T(P[id].cs) }) }));
  const b = tl('', posl ? 'Výsledek' : 'Další otázka', () => { if (posl) vysledek(); else { k.i++; otazka(); } }, { className: 'tl hlavni-tl' });
  $('kvDal').replaceChildren(h, el('p', { textContent: P[q.id].f || P[q.id].p || P[q.id].m || P[q.id].c }), b); b.focus(); obnovStav();
  if (!ok && k.rezim === 'najdi') priblizPojem([q.id]);
}
function vysledek() {
  const k = st.kviz, kl = J.klicRekordu(k), novy = k.body > (data.rekordy[kl] ?? -1), n = k.ot.length, body = k.body; if (novy) { data.rekordy[kl] = body; uloz(); }
  konecKvizu();
  $('panel').replaceChildren(el('h2', { textContent: 'Výsledek' }), el('p', { className: 'otazka', id: 'kvVysledek', textContent: `${body} / ${n}` }), novy ? el('p', { textContent: 'Nový rekord!' }) : null, el('div', { className: 'tlacitka' }, tl('🔁', 'Ještě jednou', kvizStart), tl('⚙️', 'Změnit kvíz', kvizUvod), tl('📖', 'Zpět na atlas', uvod))
  ); pohled('predek');
}

/* ---------- myš a dotyk ---------- */
let dole = null, najeti = 0;
const poloha = e => { const r = platno.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
platno.addEventListener('pointerdown', e => { dole = e.isPrimary ? [e.clientX, e.clientY, performance.now()] : null; $('bublina').hidden = true; });
platno.addEventListener('pointerup', e => {
  if (!dole || Math.hypot(e.clientX - dole[0], e.clientY - dole[1]) > 6 || performance.now() - dole[2] > 700 || !hotovo) { dole = null; return; }
  dole = null; const s = sitV(...poloha(e));
  if (st.kviz) { if (s && st.kviz.rezim === 'najdi') odpoved(s.pojem); return; }
  if (s) vyber(s.pojem, { sit: s, okoli: st.vybrane.length > 0 && st.okoli && st.vybrane.includes(s.pojem) }); else if (st.vybrane.length) { zrusVyber(); uvod(); }
});
platno.addEventListener('pointermove', e => {
  clearTimeout(najeti); $('bublina').hidden = true; if (e.pointerType !== 'mouse' || e.buttons || st.kviz || !hotovo) return;
  najeti = setTimeout(() => {
    if (let3) return; const [x, y] = poloha(e), s = sitV(x, y); platno.style.cursor = s ? 'pointer' : ''; if (!s) return;
    const p = P[s.pojem], b = $('bublina'), i = el('i', { textContent: p.la }); i.dataset.i18n = 'ne';
    b.replaceChildren(el('span', { textContent: p.cs }), s.popis ? ' – ' : '', s.popis ? el('span', { textContent: s.popis }) : '', i); b.hidden = false;
    b.style.left = Math.min(x + 14, scenaEl.clientWidth - b.offsetWidth - 6) + 'px'; b.style.top = Math.min(y + 14, scenaEl.clientHeight - b.offsetHeight - 6) + 'px';
  }, 90);
});
platno.addEventListener('pointerleave', () => { clearTimeout(najeti); $('bublina').hidden = true; });
platno.addEventListener('keydown', e => {
  const o = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.1], ArrowDown: [0, .1] }[e.key], z = { '+': .88, '-': 1.14 }[e.key]; if (!o && !z) return; e.preventDefault();
  const s = new THREE.Spherical().setFromVector3(kamera.position.clone().sub(ovl.target)); if (o) { s.theta += o[0]; s.phi = Math.min(3, Math.max(.1, s.phi + o[1])); } else s.radius = Math.min(ovl.maxDistance, Math.max(ovl.minDistance, s.radius * z));
  kamera.position.setFromSpherical(s).add(ovl.target); zmenaPohledu();
});

/* ---------- lišta ---------- */
const zavriNab = () => { document.querySelectorAll('.nabidka').forEach(n => { n.hidden = true; }); document.querySelectorAll('[data-nab]').forEach(b => b.setAttribute('aria-expanded', 'false')); };
document.querySelectorAll('[data-nab]').forEach(b => { b.onclick = () => {
  const n = $(b.dataset.nab); if (!n.hidden) return zavriNab(); zavriNab(); n.hidden = false; b.setAttribute('aria-expanded', 'true');
  const r = b.getBoundingClientRect(); n.style.top = r.bottom + 4 + 'px'; n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px'; n.querySelector('button').focus();
}; });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.nabidka,[data-nab]')) zavriNab(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') zavriNab(); });
const polNab = (text, fn) => { const b = el('button', { className: 'pol', type: 'button', textContent: text }); b.onclick = () => { zavriNab(); if (hotovo) fn(); }; return b; };
function popisOblasti() { const o = D.oblasti.find(x => x.id === st.oblast); $('oblastNazev').textContent = o ? o.cs : 'Celé tělo'; }
const ukonciKviz = () => { if (st.kviz) { konecKvizu(); uvod(); } };
$('nabOblast').replaceChildren(...[{ id: '', cs: 'Celé tělo' }, ...D.oblasti].map(o => polNab(o.cs, () => { ukonciKviz(); zrusVyber(); st.oblast = o.id; popisOblasti(); obnovStav(); pohled(o.id === 'zada' ? 'zezadu' : 'predek'); uvod(); })));
$('nabPohled').replaceChildren(polNab('Zepředu', () => pohled('predek')), polNab('Zezadu', () => pohled('zezadu')), polNab('Z pravého boku', () => pohled('vpravo')), polNab('Z levého boku', () => pohled('vlevo')));
$('nabPohyby').replaceChildren(...D.pohyby.map(m => polNab(m.cs, () => { ukonciKviz(); ukazPohyb(m); })));
for (const lista of ['vrstvy', 'soustavy']) $(lista).onclick = async e => { const b = e.target.closest('button'); if (!b || st.kviz || !hotovo || !await zajisti(b.dataset.vrstva) || st.kviz) return; st.vrstvy[b.dataset.vrstva] = !st.vrstvy[b.dataset.vrstva]; st.jen = null; obnovStav(); };
$('popisky').onclick = () => { data.popisky = !data.popisky; uloz(); obnovStav(); };
$('tlKviz').onclick = kvizUvod;
$('tlSeznam').onclick = () => { ukonciKviz(); uvod(); };
$('obnov').onclick = () => { st.skryte.clear(); st.jen = null; st.okoli = false; obnovStav(); const b = [...$('panel').querySelectorAll('.tlacitka .tl')][1]; if (b && b.ariaPressed === 'true') b.ariaPressed = 'false'; };
$('hledat').oninput = e => {
  const q = e.target.value.trim(); if (!hotovo) return; ukonciKviz(); if (!q) return uvod();
  const v = J.hledej(D, q, T).slice(0, 40); $('panel').replaceChildren(el('h2', { textContent: 'Hledání' }), ...(v.length ? v.map(p => polozka(p)) : [el('p', { className: 'tlumeny', textContent: 'Nic takového v atlasu není.' })]));
};
$('hledat').onkeydown = e => { if (e.key === 'Enter') { const b = $('panel').querySelector('.pol'); if (b && e.target.value.trim()) b.click(); } };
addEventListener('hashchange', () => { const h = decodeURIComponent(location.hash.slice(1)); if (hotovo && P[h] && st.vybrane[0] !== h) { ukonciKviz(); vyber(h, { priblizit: true }); } });

uvod();
if (r3) nacti().catch(e => { console.warn(e); $('nacitani').hidden = false; $('nacitaniText').textContent = 'Model se nepodařilo načíst. Zkontrolujte připojení a stránku obnovte.'; $('prubeh').hidden = true; });
window.KOSTRA_UI = { st, site, P, sitV, vyber, odpoved, zajisti, obnovStav, pohled, snimekIds, vrstvaPojmu, hotovo: () => hotovo && !let3 && $('nacitani').hidden, kresleni: () => ceka, data: () => data, info: () => r3.info.render };
