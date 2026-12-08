/* Oko – 3D model (three.js 0.160). Staví se z profilů v jadro.js, takže odpovídá 2D řezu i optice.
 *
 * Řez: každé uzavřené těleso má ve stencil bufferu spočítáno, kde ho rovina řezu protíná, a v těch
 * místech se nakreslí „záslepka“ v barvě tkáně. Výběr klepnutím: paprsek proti sítím + rozbor řezné plochy.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const J = window.OKO_JADRO;
const DEG = Math.PI / 180;
const T = s => (window.I18N && window.I18N.t ? window.I18N.t(s) : s);

/* Vzhled částí. rez = barva řezné plochy, poradi = pořadí záslepek (pozdější překryje dřívější),
   pruhl = průhlednost povrchu, bezPovrchu = kreslí se jen na řezu, preskoc = při klepnutí se povrch přeskočí. */
const CASTI = {
  sklivec:       { barva: '#cfe6f7', rez: '#d3ebfb', poradi: 1, pruhl: 0.06, rezPruhl: 0.2, seg: 72, preskoc: true },
  predni_komora: { barva: '#bfe3ff', rez: '#b4dcfa', poradi: 2, bezPovrchu: true, rezPruhl: 0.42, seg: 72, preskoc: true },
  zadni_komora:  { barva: '#bfe3ff', rez: '#9fd0f5', poradi: 3, bezPovrchu: true, rezPruhl: 0.5, seg: 216, preskoc: true },
  belima:        { barva: '#f1ede4', rez: '#e7dfcd', poradi: 4, seg: 96, hruby: 0.36, mat: 'std' },
  cevnatka:      { barva: '#6e2c2a', rez: '#8c2f2c', poradi: 5, seg: 96, hruby: 0.8 },
  sitnice:       { barva: '#d98a62', rez: '#f2b25e', poradi: 6, seg: 144, hruby: 0.7 },
  rasnate:       { barva: '#8d5244', rez: '#b0604b', poradi: 7, seg: 216, hruby: 0.75 },
  duhovka:       { barva: '#6b4424', rez: '#5b3a22', poradi: 8, seg: 120, hruby: 0.62, mat: 'std' },
  rohovka:       { barva: '#eef7ff', rez: '#a9d8ee', poradi: 9, pruhl: 0.2, seg: 96, hruby: 0.03, lak: 1, mat: 'fyz', preskoc: 'kolmo' },
  spojivka:      { barva: '#ffffff', rez: '#f3bdb4', poradi: 10, pruhl: 0.55, seg: 96, hruby: 0.22, mat: 'std', preskoc: true },
  cocka:         { barva: '#f3ecc9', rez: '#f8eaa2', poradi: 11, pruhl: 0.42, seg: 96, hruby: 0.08, mat: 'std' },
  cocka_jadro:   { cast: 'cocka', barva: '#eedc9a', rez: '#f0d57a', poradi: 12, bezPovrchu: true, seg: 72 },
  trabekula:     { barva: '#c8b092', rez: '#d7c09c', poradi: 13, seg: 96 },
  schlemm:       { barva: '#34457c', rez: '#34457c', poradi: 14, seg: 96 },
  nerv:          { barva: '#e7d49c', rez: '#f2dea0', poradi: 22, hruby: 0.7 },
  tepna:         { cast: 'cevy_sitnice', barva: '#c8372f', rez: '#d8402f', poradi: 23 },
  zila:          { cast: 'cevy_sitnice', barva: '#4a55a8', rez: '#4a55a8', poradi: 24 },
  prstenec:      { barva: '#e3dccb', rez: '#e3dccb', poradi: 25, hruby: 0.6 },
  kladka:        { barva: '#dfe6ea', rez: '#dfe6ea', poradi: 26, hruby: 0.5 }
};
J.SVALY.forEach((s, i) => { CASTI[s.id] = { barva: '#a23a36', rez: '#b8494a', poradi: 15 + i, sval: true, hruby: 0.55, mat: 'std' }; });
/* Části schované uvnitř oka: bez řezu a s viditelnou bělimou se vůbec nekreslí (šetří grafickou kartu). */
const UVNITR = new Set(['sklivec', 'sitnice', 'cevnatka', 'cocka_jadro', 'schlemm']);
const SEG_VYBER = 36;        // hrubší sítě pro hledání části pod ukazatelem
const BARVA_SLACHY = new THREE.Color('#e2d6bd'), BARVA_SVALU = new THREE.Color('#a23a36'), BARVA_STAHU = new THREE.Color('#ea5a48');

export const BARVY_OCI = {
  hneda: { nazev: 'hnědá', zaklad: '#5a3216', svetla: '#9a6a30', stred: '#3c200d' },
  modra: { nazev: 'modrá', zaklad: '#3f6f9c', svetla: '#a9cde6', stred: '#6d93a8' },
  zelena: { nazev: 'zelená', zaklad: '#4c7449', svetla: '#b3bb6c', stred: '#8a6a2c' },
  seda: { nazev: 'šedá', zaklad: '#66747d', svetla: '#c2ccd2', stred: '#8a8d84' }
};

/* ---------- rotační těleso z profilu ---------- */

function vahaObvodu(pocet, theta) { return Math.pow(0.5 + 0.5 * Math.cos(pocet * theta), 1.5); }

function rotacni(prof, seg, opt) {
  opt = opt || {};
  const body = prof.body, alt = prof.alt, n = body.length, pocet = prof.pocet || 0;
  const hladke = !!(alt || opt.posun);
  let plocha = 0;
  for (let i = 0; i < n; i++) { const a = body[i], b = body[(i + 1) % n]; plocha += a[0] * b[1] - b[0] * a[1]; }
  const zn = plocha > 0 ? 1 : -1;
  const sn = [];                         // normála úseku i → i+1 v rovině profilu (ven z tělesa)
  for (let i = 0; i < n; i++) {
    const a = body[i], b = body[(i + 1) % n], dr = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dr, dz);
    sn.push(d < 1e-9 || (a[0] < 1e-7 && b[0] < 1e-7) ? null : [zn * dz / d, -zn * dr / d]);
  }
  const normalaBodu = (i, usek) => {
    if (body[i][0] < 1e-7) { const s = sn[usek] || sn[(i + n - 1) % n] || [0, 1]; return [0, s[1] >= 0 ? 1 : -1]; }
    const a = sn[(i + n - 1) % n], b = sn[i], vl = sn[usek];
    if (!a || !b) return vl;
    if (a[0] * b[0] + a[1] * b[1] < 0.74) return vl;          // ostrý roh – každý úsek svou normálu
    const x = a[0] + b[0], y = a[1] + b[1], d = Math.hypot(x, y);
    return [x / d, y / d];
  };
  const pos = [], nor = [], uv = [], podleTagu = {};
  const prstenec = (i, usek) => {
    const zacatek = pos.length / 3, nb = hladke ? null : normalaBodu(i, usek);
    for (let j = 0; j <= seg; j++) {
      const th = 2 * Math.PI * j / seg, c = Math.cos(th), s = Math.sin(th);
      let rho = body[i][0], z = body[i][1];
      if (alt) { const w = vahaObvodu(pocet, th); rho = alt[i][0] + (rho - alt[i][0]) * w; z = alt[i][1] + (z - alt[i][1]) * w; }
      const p = [rho * c, rho * s, z];
      if (opt.posun) opt.posun(p, i, th, rho, z);
      pos.push(p[0], p[1], p[2]);
      if (nb) nor.push(nb[0] * c, nb[0] * s, nb[1]); else nor.push(0, 0, 1);
      const u = opt.uv ? opt.uv(i, th, rho, z, j / seg) : [j / seg, i / n];
      uv.push(u[0], u[1]);
    }
    return zacatek;
  };
  const sdilene = hladke ? body.map((_, i) => prstenec(i, i)) : null;
  for (let i = 0; i < n; i++) {
    if (!sn[i]) continue;
    const i2 = (i + 1) % n;
    const a0 = hladke ? sdilene[i] : prstenec(i, i), b0 = hladke ? sdilene[i2] : prstenec(i2, i);
    const idx = podleTagu[prof.mat[i] || 0] || (podleTagu[prof.mat[i] || 0] = []);
    const osaA = body[i][0] < 1e-7 && !alt, osaB = body[i2][0] < 1e-7 && !alt;
    for (let j = 0; j < seg; j++) {
      const a = a0 + j, b = a0 + j + 1, c = b0 + j, d = b0 + j + 1;
      if (zn > 0) { if (!osaA) idx.push(a, b, c); if (!osaB) idx.push(b, d, c); }
      else { if (!osaA) idx.push(a, c, b); if (!osaB) idx.push(b, c, d); }
    }
  }
  const g = new THREE.BufferGeometry(), vse = [];
  const tagy = Object.keys(podleTagu).map(Number).sort((a, b) => a - b);
  for (const t of tagy) { g.addGroup(vse.length, podleTagu[t].length, t); for (const x of podleTagu[t]) vse.push(x); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(vse);
  if (hladke) {
    g.computeVertexNormals();
    const N = g.attributes.normal;
    body.forEach((b, i) => {
      const z0 = sdilene[i];
      if (b[0] < 1e-7 && !alt) {          // bod na ose: jedna normála pro celý prstenec
        let sz = 0; for (let j = 0; j <= seg; j++) sz += N.getZ(z0 + j);
        for (let j = 0; j <= seg; j++) N.setXYZ(z0 + j, 0, 0, sz >= 0 ? 1 : -1);
      } else {                            // šev: první a poslední vrchol prstence mají stejnou normálu
        const x = N.getX(z0) + N.getX(z0 + seg), y = N.getY(z0) + N.getY(z0 + seg), z = N.getZ(z0) + N.getZ(z0 + seg), d = Math.hypot(x, y, z) || 1;
        N.setXYZ(z0, x / d, y / d, z / d); N.setXYZ(z0 + seg, x / d, y / d, z / d);
      }
    });
  }
  g.userData.profil = prof;
  return g;
}

function uvnitrMnohouhelniku(x, y, body, alt, w) {
  let c = false;
  const n = body.length;
  const bod = i => alt ? [alt[i][0] + (body[i][0] - alt[i][0]) * w, alt[i][1] + (body[i][1] - alt[i][1]) * w] : body[i];
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = bod(i), b = bod(j);
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

/* ---------- trubice podél křivky (nerv, cévy, bříško šikmého svalu) ---------- */

function trubice(krivka, polomerFn, useku, hran, barvaFn) {
  const pts = krivka.getSpacedPoints(useku), fr = krivka.computeFrenetFrames(useku, false);
  const pos = [], idx = [], col = [];
  for (let i = 0; i <= useku; i++) {
    const r = polomerFn(i / useku), c = barvaFn ? barvaFn(i / useku) : null;
    for (let j = 0; j < hran; j++) {
      const u = 2 * Math.PI * j / hran, cu = Math.cos(u) * r, su = Math.sin(u) * r;
      pos.push(pts[i].x + fr.normals[i].x * cu + fr.binormals[i].x * su,
               pts[i].y + fr.normals[i].y * cu + fr.binormals[i].y * su,
               pts[i].z + fr.normals[i].z * cu + fr.binormals[i].z * su);
      if (c) col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < useku; i++) for (let j = 0; j < hran; j++) {
    const a = i * hran + j, b = i * hran + (j + 1) % hran, c = a + hran, d = b + hran;
    idx.push(a, c, b, b, c, d);
  }
  const s0 = pos.length / 3; pos.push(pts[0].x, pts[0].y, pts[0].z);
  const s1 = s0 + 1; pos.push(pts[useku].x, pts[useku].y, pts[useku].z);
  if (barvaFn) { const a = barvaFn(0), b = barvaFn(1); col.push(a.r, a.g, a.b, b.r, b.g, b.b); }
  for (let j = 0; j < hran; j++) {
    idx.push(s0, j, (j + 1) % hran);
    idx.push(s1, useku * hran + (j + 1) % hran, useku * hran + j);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (barvaFn) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return orientujVen(g);
}

/* Zajistí, že stěny míří ven (kladný objem) – jinak by záslepky řezu počítaly obráceně. */
function orientujVen(g) {
  const p = g.attributes.position, ix = g.index.array;
  let v = 0;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, q = p.array;
    v += q[a] * (q[b + 1] * q[c + 2] - q[b + 2] * q[c + 1]) - q[a + 1] * (q[b] * q[c + 2] - q[b + 2] * q[c]) + q[a + 2] * (q[b] * q[c + 1] - q[b + 1] * q[c]);
  }
  if (v < 0) { for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  g.userData.objem = Math.abs(v) / 6;
  return g;
}

/* ---------- síť okohybného svalu ---------- */

function sitSvalu(def, pohled, stah) {
  const upon = J.otocPohledem(def.upon, pohled[0], pohled[1]);
  const d = J.drahaSvalu(upon, def.zacatek, { zdvih: def.zdvih, pocet: 46 });
  const sirka = J.tabulka(def.sirka), tl = J.tabulka(def.tloustka), M = 16, R = J.K.RS;
  const pos = [], col = [], idx = [], n = d.body.length, c = new THREE.Color();
  // stažený sval je kratší a tlustší
  const nadm = def.slacha ? 1 : Math.pow(THREE.MathUtils.clamp(def.delka0 / d.delka, 0.7, 1.5), 1.1);
  for (let i = 0; i < n; i++) {
    const b = d.body[i], u = b.s / d.delka, w = sirka(u);
    const bris = def.slacha ? 0 : J.hladky((u - 0.05) / 0.1) * J.hladky((0.97 - u) / 0.08);
    const t = tl(u) * (1 + (nadm - 1) * bris);
    c.copy(BARVA_SLACHY).lerp(BARVA_SVALU, bris);
    if (stah > 0) c.lerp(BARVA_STAHU, stah * bris);
    for (let j = 0; j < M; j++) {
      const f = 2 * Math.PI * j / M, lat = w * Math.cos(f), h = t + t * Math.sin(f);
      const pokles = b.naOku * (R - Math.sqrt(Math.max(1, R * R - lat * lat)));
      pos.push(b.p[0] + b.bok[0] * lat + b.ven[0] * (h - pokles), b.p[1] + b.bok[1] * lat + b.ven[1] * (h - pokles), b.p[2] + b.bok[2] * lat + b.ven[2] * (h - pokles));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < M; j++) {
    const a = i * M + j, b = i * M + (j + 1) % M, cc = a + M, dd = b + M;
    idx.push(a, cc, b, b, cc, dd);
  }
  const stred = (i) => { const b = d.body[i], t = tl(b.s / d.delka); return [b.p[0] + b.ven[0] * t, b.p[1] + b.ven[1] * t, b.p[2] + b.ven[2] * t]; };
  const s0 = pos.length / 3; pos.push(...stred(0)); col.push(BARVA_SLACHY.r, BARVA_SLACHY.g, BARVA_SLACHY.b);
  const s1 = s0 + 1; pos.push(...stred(n - 1)); col.push(BARVA_SLACHY.r, BARVA_SLACHY.g, BARVA_SLACHY.b);
  for (let j = 0; j < M; j++) { idx.push(s0, j, (j + 1) % M); idx.push(s1, (n - 1) * M + (j + 1) % M, (n - 1) * M + j); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  orientujVen(g);
  g.userData.draha = d;
  return g;
}

/* ---------- textury ---------- */

function nahoda(seminko) { let s = seminko >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

function texturaDuhovky(barva) {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), r = nahoda(7), B = BARVY_OCI[barva] || BARVY_OCI.hneda;
  // v = 0 u zornice, v = 1 u kořene; plátno má y dolů → kořen nahoře
  const g = x.createLinearGradient(0, H, 0, 0);
  g.addColorStop(0, B.stred); g.addColorStop(0.2, B.stred); g.addColorStop(0.42, B.zaklad); g.addColorStop(0.9, B.zaklad); g.addColorStop(1, '#1d1a18');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // paprsčitá vlákna
  for (let i = 0; i < 900; i++) {
    const u = r() * W, v0 = r() * 0.5, v1 = v0 + 0.25 + r() * 0.6, sv = r();
    x.strokeStyle = sv > 0.45 ? B.svetla : '#000';
    x.globalAlpha = sv > 0.45 ? 0.1 + r() * 0.28 : 0.08 + r() * 0.16;
    x.lineWidth = 0.6 + r() * 2.2;
    x.beginPath(); x.moveTo(u, H - v0 * H);
    x.bezierCurveTo(u + (r() - 0.5) * 9, H - (v0 + (v1 - v0) * 0.33) * H, u + (r() - 0.5) * 9, H - (v0 + (v1 - v0) * 0.66) * H, u + (r() - 0.5) * 6, H - Math.min(1, v1) * H);
    x.stroke();
  }
  // límec (collarette) – zvlněný světlejší prstenec
  x.globalAlpha = 0.5; x.strokeStyle = B.svetla; x.lineWidth = 5; x.beginPath();
  for (let u = 0; u <= W; u += 8) { const v = 0.3 + 0.035 * Math.sin(u * 0.06) + 0.02 * Math.sin(u * 0.17 + 1); u ? x.lineTo(u, H - v * H) : x.moveTo(u, H - v * H); }
  x.stroke();
  // krypty a stahové rýhy
  for (let i = 0; i < 60; i++) {
    x.globalAlpha = 0.22 + r() * 0.2; x.fillStyle = '#120c08';
    x.beginPath(); x.ellipse(r() * W, H - (0.3 + r() * 0.22) * H, 4 + r() * 7, 6 + r() * 12, 0, 0, 7); x.fill();
  }
  x.strokeStyle = '#000'; x.lineWidth = 2;
  for (const v of [0.62, 0.74, 0.84]) { x.globalAlpha = 0.12; x.beginPath(); for (let u = 0; u <= W; u += 16) { const y = H - (v + 0.012 * Math.sin(u * 0.03 + v * 40)) * H; u ? x.lineTo(u, y) : x.moveTo(u, y); } x.stroke(); }
  // tmavý lem zornice
  x.globalAlpha = 0.9; x.fillStyle = '#1a0f08'; x.fillRect(0, H - 0.035 * H, W, 0.035 * H);
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/* Spojivka: průsvitná blána s jemnými cévkami; zarudnuti 0–1, krvaceni 0–1 (krev pod spojivkou). */
function texturaSpojivky(zarudnuti, krvaceni, blana) {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), r = nahoda(21);
  x.clearRect(0, 0, W, H);
  // u = obvod, v: 0 = vzadu, 1 = u limbu (y dolů → limbus dole)
  x.fillStyle = `rgba(255,${Math.round(236 - 90 * zarudnuti)},${Math.round(230 - 100 * zarudnuti)},${0.1 + 0.42 * zarudnuti})`;
  x.fillRect(0, 0, W, H);
  const pocet = Math.round(46 + 190 * zarudnuti);
  x.lineCap = 'round';
  for (let i = 0; i < pocet; i++) {
    let u = r() * W, y = 0;
    const tl = (0.7 + r() * 1.5) * (1 + 1.6 * zarudnuti), delka = (0.45 + r() * 0.5) * H;
    x.strokeStyle = `rgba(${178 + Math.round(40 * r())},${28 + Math.round(30 * r())},${30 + Math.round(22 * r())},${0.45 + 0.4 * zarudnuti})`;
    const vetev = (u0, y0, w, zbyva, hl) => {
      let uu = u0, yy = y0;
      x.lineWidth = w; x.beginPath(); x.moveTo(uu, yy);
      const kroku = 6 + Math.floor(r() * 5);
      for (let k = 0; k < kroku; k++) {
        uu += (r() - 0.5) * 20; yy += zbyva / kroku; x.lineTo(uu, yy);
        if (hl < 2 && r() < 0.22) { x.stroke(); vetev(uu, yy, w * 0.62, (zbyva - zbyva * (k + 1) / kroku) * 0.8 + 12, hl + 1); x.lineWidth = w; x.beginPath(); x.moveTo(uu, yy); }
      }
      x.stroke();
    };
    vetev(u, y, tl, delka, 0);
  }
  if (krvaceni > 0) {
    // sytě červená skvrna s ostrým okrajem, typicky ve výseči od limbu dozadu
    const cx = W * 0.42, cy = H * 0.52, rx = W * (0.05 + 0.16 * krvaceni), ry = H * (0.25 + 0.3 * krvaceni);
    const g = x.createRadialGradient(cx, cy, 2, cx, cy, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(150,8,12,0.97)'); g.addColorStop(0.7, 'rgba(176,14,18,0.95)'); g.addColorStop(1, 'rgba(176,14,18,0)');
    x.save(); x.translate(cx, cy); x.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry)); x.translate(-cx, -cy);
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, Math.max(rx, ry), 0, 7); x.fill(); x.restore();
  }
  if (blana > 0) {
    // pterygium: trojúhelníková masitá blána rostoucí od nosu přes limbus na rohovku (u = 0 je nazálně)
    for (const u0 of [0, W]) {
      const g = x.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(238,170,160,0.2)'); g.addColorStop(1, 'rgba(240,186,176,0.95)');
      x.fillStyle = g; x.beginPath(); x.moveTo(u0 - W * 0.07, 0); x.lineTo(u0 + W * 0.07, 0); x.lineTo(u0 + W * 0.025, H); x.lineTo(u0 - W * 0.025, H); x.fill();
      x.strokeStyle = 'rgba(190,40,40,0.8)'; x.lineWidth = 2;
      for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(u0 + i * W * 0.018, 0); x.lineTo(u0 + i * W * 0.006, H); x.stroke(); }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

/* Jednoduché „studio“ pro odlesky na rohovce a bělimě. */
function prostredi(renderer) {
  const sc = new THREE.Scene();
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.MeshBasicMaterial({ color: '#30363f', side: THREE.BackSide })));
  const panel = (x, y, z, w, h, sila) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(sila, sila, sila), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m);
  };
  panel(-18, 26, 24, 22, 16, 9); panel(26, 12, 20, 12, 18, 4); panel(0, -30, 10, 40, 20, 1.2); panel(-30, 0, -20, 16, 30, 2.2); panel(0, 40, -5, 30, 30, 2.5);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(sc, 0.03).texture;
  pm.dispose();
  sc.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return t;
}

/* ---------- model ---------- */

export const POHLEDY = {
  vychozi: { misto: [-44, 22, 70], cil: [3, -1, -5] },
  zepredu: { misto: [0, 0, 70], cil: [0, 0, 4] },
  zboku: { misto: [-92, 4, -4], cil: [2, 0, -6] },
  shora: { misto: [2, 96, -7], cil: [2, 0, -8] },
  zezadu: { misto: [34, 16, -92], cil: [4, 0, -8] },
  rez: { misto: [-10, 64, 46], cil: [1.5, -2, 0.5] },
  predni: { misto: [-9, 24, 31], cil: [-1, 0, 9.4] },
  uhel: { misto: [-9.5, 11, 15.5], cil: [-5.6, 0, 9.2] },
  dno: { misto: [0, 0, 44], cil: [1.5, 0, -8] },
  svaly: { misto: [-70, 50, 22], cil: [5, 0, -12] }
};

export class Model {
  constructor(kontejner, volby) {
    volby = volby || {};
    this.el = kontejner;
    this.naVyber = volby.naVyber || (() => {});
    this.naNajeti = volby.naNajeti || (() => {});
    this.nazev = volby.nazev || (id => id);
    this.stav = Object.assign({ osa: 0, akomodace: 0, zornice: 4, bombe: 0, pvd: 0, kuzel: 0, odchlipeni: 0, zakal: 0,
      zarudnuti: 0, krvaceni: 0, blana: 0, barvaOci: 'hneda', pohled: [0, 0] }, volby.stav || {});
    this.rezStav = { rezim: 'zadny', posun: 0, otoceni: 0 };
    this.skryte = new Set();
    this.vybrana = null;
    this.popiskyZap = true;
    this.dily = {};          // klíč sítě → { mesh, cast, masky: [[m, m], [m, m]], zaslepky: [m, m], def }
    this._kresli = true;
    this._tweeny = [];

    const r = this.renderer = new THREE.WebGLRenderer({ antialias: (window.devicePixelRatio || 1) < 1.5, alpha: true, stencil: true, powerPreference: 'high-performance' });
    this._kvalita = 1; this._kvalitaPohyb = 1; this._pomale = 0; this._rychle = 0; this._posledni = 0;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.localClippingEnabled = true;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.setClearColor(0x000000, 0);
    r.domElement.className = 'oko-platno';
    kontejner.appendChild(r.domElement);

    this.scena = new THREE.Scene();
    this.scena.environment = prostredi(r);
    this.kamera = new THREE.PerspectiveCamera(30, 1, 1, 600);
    this.kamera.position.set(...POHLEDY.vychozi.misto);
    this.scena.add(new THREE.HemisphereLight('#ffffff', '#8a7f78', 0.9));
    const s1 = new THREE.DirectionalLight('#fff6ea', 1.5); s1.position.set(-30, 50, 60); this.scena.add(s1);
    const celovka = new THREE.DirectionalLight('#ffffff', 0.9); celovka.position.set(0, 0, 1);
    this.kamera.add(celovka); this.scena.add(this.kamera);

    this.ovladani = new OrbitControls(this.kamera, r.domElement);
    this.ovladani.enableDamping = true; this.ovladani.dampingFactor = 0.12;
    this.ovladani.minDistance = 9; this.ovladani.maxDistance = 240; this.ovladani.rotateSpeed = 0.8;
    this.ovladani.target.set(...POHLEDY.vychozi.cil);
    this.ovladani.addEventListener('change', () => { this._kresli = true; this._popiskyStare = true; });

    this.oko = new THREE.Group(); this.scena.add(this.oko);            // otáčí se se směrem pohledu
    this.okoli = new THREE.Group(); this.scena.add(this.okoli);        // svaly, nerv, kladka – pevné v očnici
    this.rezSkupina = new THREE.Group(); this.scena.add(this.rezSkupina);

    this.roviny = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), new THREE.Plane(new THREE.Vector3(1, 0, 0), 0)];
    this.rovinyOpak = [new THREE.Plane(), new THREE.Plane()];
    this.aktivniRoviny = [];
    this.geomZaslepky = new THREE.PlaneGeometry(130, 130);

    this.vrstvaPopisku = document.createElement('div'); this.vrstvaPopisku.className = 'oko-popisky';
    this.vrstvaPopisku.innerHTML = '<svg class="oko-popisky-cary"></svg>';
    kontejner.appendChild(this.vrstvaPopisku);
    this.bublina = document.createElement('div'); this.bublina.className = 'oko-bublina'; this.bublina.hidden = true;
    kontejner.appendChild(this.bublina);

    this._paprsek = new THREE.Raycaster();
    this.matVyber = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this._stavDily();
    this.prestav();
    this.rez();
    this._udalosti();
    this.velikost();
    this._ro = new ResizeObserver(() => this.velikost());
    this._ro.observe(kontejner);
    this._smycka = this._smycka.bind(this);
    this._bezi = true;
    requestAnimationFrame(this._smycka);
  }

  /* ----- materiály a díly ----- */

  _material(klic, def) {
    // bez řezu stačí přední stěny (tělesa jsou uzavřená); oboustranně se kreslí až při řezu – viz rez()
    const spol = { color: def.barva, side: THREE.FrontSide, clippingPlanes: this.aktivniRoviny, clipIntersection: false };
    const hruby = def.hruby == null ? 0.6 : def.hruby;
    const m = def.mat === 'fyz' ? new THREE.MeshPhysicalMaterial(Object.assign({ roughness: hruby, metalness: 0, clearcoat: def.lak || 0, clearcoatRoughness: 0.08 }, spol))
      : def.mat === 'std' ? new THREE.MeshStandardMaterial(Object.assign({ roughness: hruby, metalness: 0 }, spol))
      : new THREE.MeshLambertMaterial(spol);
    // matné materiály nedostávají světlo z okolí (odlesky) – trochu vlastního svitu je drží stejně jasné jako dřív
    if (m.isMeshLambertMaterial) { m.emissive.copy(m.color).multiplyScalar(0.2); m.userData.svit = m.emissive.clone(); }
    if (def.pruhl != null) { m.transparent = true; m.opacity = def.pruhl; m.depthWrite = false; }
    if (def.sval) { m.vertexColors = true; m.color.set('#ffffff'); }       // barvu nesou vrcholy (šlacha světlá, bříško červené)
    return m;
  }

  _pridejDil(klic, skupina) {
    const def = CASTI[klic], cast = def.cast || klic;
    let mat = this._material(klic, def);
    if (klic === 'duhovka') {
      const zad = this._material(klic, { barva: '#2a1a12', hruby: 0.8 }), okraj = this._material(klic, { barva: '#1c120c', hruby: 0.8 });
      mat = [mat, zad, okraj];
    } else if (klic === 'sitnice') {
      mat = [this._material(klic, { barva: '#b56a52', hruby: 0.8 }), mat];
    } else if (klic === 'spojivka') {
      mat.alphaTest = 0; mat.envMapIntensity = 1.6;
    } else if (klic === 'rohovka') {
      // čirá rohovka: žádná vlastní barva, jen odlesky přičtené k tomu, co je za ní
      mat.color.set('#05080b'); mat.opacity = 1; mat.blending = THREE.AdditiveBlending; mat.envMapIntensity = 1.5; mat.side = THREE.FrontSide;
    }
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.userData.klic = klic; mesh.userData.cast = cast;
    // bělima se kreslí první: co je za ní schované, zahodí grafická karta už testem hloubky
    mesh.renderOrder = def.pruhl != null ? 200 + def.poradi : klic === 'belima' ? -5 : 0;
    if (def.bezPovrchu) mesh.material.visible = false;
    skupina.add(mesh);
    // masky a záslepky pro obě roviny řezu
    const masky = [], zaslepky = [];
    for (let i = 0; i < 2; i++) {
      const zaklad = { colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc,
        clippingPlanes: [this.roviny[i]], transparent: true };
      const zadni = new THREE.MeshBasicMaterial(Object.assign({ side: THREE.BackSide, stencilFail: THREE.IncrementWrapStencilOp,
        stencilZFail: THREE.IncrementWrapStencilOp, stencilZPass: THREE.IncrementWrapStencilOp }, zaklad));
      const predni = new THREE.MeshBasicMaterial(Object.assign({ side: THREE.FrontSide, stencilFail: THREE.DecrementWrapStencilOp,
        stencilZFail: THREE.DecrementWrapStencilOp, stencilZPass: THREE.DecrementWrapStencilOp }, zaklad));
      const m0 = new THREE.Mesh(mesh.geometry, zadni), m1 = new THREE.Mesh(mesh.geometry, predni);
      const ro = 10 + def.poradi * 3 + i;
      m0.renderOrder = ro; m1.renderOrder = ro + 0.1;
      m0.visible = m1.visible = false;
      skupina.add(m0, m1); masky.push([m0, m1]);
      const zm = new THREE.MeshStandardMaterial({ color: def.rez, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, transparent: true,
        opacity: def.rezPruhl == null ? 1 : def.rezPruhl, depthWrite: def.rezPruhl == null,
        stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
        stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
        clippingPlanes: [], envMapIntensity: 0.25 });
      const z = new THREE.Mesh(this.geomZaslepky, zm);
      z.renderOrder = ro + 0.2; z.visible = false;
      z.onAfterRender = rr => rr.clearStencil();
      this.rezSkupina.add(z); zaslepky.push(z);
    }
    // Řez procházející osou oka: řezná plocha rotačního tělesa je přímo jeho profil – nakreslí se jako hotová
    // plocha a maskování přes stencil (čtyři průchody tělesem navíc) odpadá. Viz _stavRezy().
    const matRezu = new THREE.MeshLambertMaterial({ color: def.rez, side: THREE.DoubleSide, transparent: def.rezPruhl != null,
      opacity: def.rezPruhl == null ? 1 : def.rezPruhl, depthWrite: def.rezPruhl == null });
    matRezu.emissive.copy(matRezu.color).multiplyScalar(0.14); matRezu.userData.svit = matRezu.emissive.clone();
    const rezy = [0, 1].map(() => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), matRezu);
      m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = def.rezPruhl != null ? 100 + def.poradi : 0;
      this.rezSkupina.add(m);
      return m;
    });
    this.dily[klic] = { mesh, cast, masky, zaslepky, def, klic, vyber: null, rezy, matRezu, opt: null };
    return this.dily[klic];
  }

  _stavDily() {
    for (const k of ['sklivec', 'predni_komora', 'zadni_komora', 'belima', 'cevnatka', 'sitnice', 'rasnate', 'duhovka', 'rohovka',
      'spojivka', 'cocka', 'cocka_jadro', 'trabekula', 'schlemm']) this._pridejDil(k, this.oko);
    for (const s of J.SVALY) this._pridejDil(s.id, this.okoli);
    for (const k of ['nerv', 'tepna', 'zila', 'prstenec', 'kladka']) this._pridejDil(k, this.okoli);
    // bříško horního šikmého svalu (od prstence ke kladce) – patří ke stejné části
    CASTI.horni_sikmy_brisko = Object.assign({}, CASTI.horni_sikmy, { cast: 'horni_sikmy', poradi: 21 });
    this._pridejDil('horni_sikmy_brisko', this.okoli);
    // závěsný aparát – vlákna
    this.zaves = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#efe9d8', transparent: true, opacity: 0.55,
      clippingPlanes: this.aktivniRoviny }));
    this.zaves.userData.cast = 'zaves';
    this.oko.add(this.zaves);
    // zornice – neviditelný terč pro klepnutí
    this.zorniceTerc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
    this.zorniceTerc.userData.cast = 'zornice';
    this.oko.add(this.zorniceTerc);
    // tma za čočkou: bez řezu je vnitřek oka temný, proto je zornice černá
    this.tma = new THREE.Mesh(new THREE.CircleGeometry(5.6, 48), new THREE.MeshBasicMaterial({ color: '#050505' }));
    this.oko.add(this.tma);
    // plovoucí zákalky ve sklivci
    const zg = new THREE.BufferGeometry(), zp = [], rn = nahoda(5);
    for (let i = 0; i < 60; i++) { const a = rn() * 6.28, rr = rn() * 5, z = -6 + rn() * 9; zp.push(Math.cos(a) * rr, Math.sin(a) * rr, z); }
    zg.setAttribute('position', new THREE.Float32BufferAttribute(zp, 3));
    this.zakalky = new THREE.Points(zg, new THREE.PointsMaterial({ color: '#4a4036', size: 0.5, transparent: true, opacity: 0.75, clippingPlanes: this.aktivniRoviny }));
    this.zakalky.visible = false;
    this.oko.add(this.zakalky);
    this.dily.duhovka.mesh.material[0].map = texturaDuhovky(this.stav.barvaOci);
    this.dily.duhovka.mesh.material[0].color.set('#ffffff');
    this.dily.spojivka.mesh.material.map = texturaSpojivky(0, 0, 0);
    this.dily.spojivka.mesh.material.opacity = 1;
    // pevné díly očnice
    const pr = new THREE.TorusGeometry(3.5, 0.55, 10, 40);
    pr.lookAt(new THREE.Vector3(-0.35, 0, 1)); pr.translate(...J.K.PRSTENEC);
    this._geom('prstenec', orientujVen(pr));
    const kl = new THREE.TorusGeometry(1.15, 0.38, 10, 28);
    kl.lookAt(new THREE.Vector3(1, -0.2, 0.75)); kl.translate(J.KLADKA[0], J.KLADKA[1], J.KLADKA[2]);
    this._geom('kladka', orientujVen(kl));
  }

  _geom(klic, g) {
    const d = this.dily[klic];
    d.mesh.geometry.dispose();
    d.mesh.geometry = g;
    for (const dv of d.masky) for (const m of dv) m.geometry = g;
  }

  /* ----- stavba tvarů ze stavu ----- */

  nastav(zmena) {
    const pred = Object.assign({}, this.stav);
    Object.assign(this.stav, zmena);
    const s = this.stav, z = k => pred[k] !== s[k];
    if (z('barvaOci')) { const m = this.dily.duhovka.mesh.material[0]; m.map.dispose(); m.map = texturaDuhovky(s.barvaOci); m.needsUpdate = true; }
    if (z('zarudnuti') || z('krvaceni') || z('blana')) { const m = this.dily.spojivka.mesh.material; m.map.dispose(); m.map = texturaSpojivky(s.zarudnuti, s.krvaceni, s.blana); m.needsUpdate = true; }
    const tvar = ['osa', 'akomodace', 'zornice', 'bombe', 'pvd', 'kuzel', 'odchlipeni'].some(z);
    const pohled = pred.pohled[0] !== s.pohled[0] || pred.pohled[1] !== s.pohled[1];
    if (tvar) this.prestav(z('osa') || pohled);
    else if (pohled) this._stavOkoli();
    if (z('zakal')) this._zakal();
    this.zakalky.visible = s.pvd > 0.05 && !this.skryte.has('sklivec') && !(this.aktivniRoviny.length === 0 && !this.skryte.has('belima'));
    this._kresli = true; this._popiskyStare = true;
  }

  prestav(okoli) {
    const s = this.stav, P = { osa: s.osa, akomodace: s.akomodace, zornice: s.zornice, bombe: s.bombe, pvd: s.pvd };
    const { profily: pr, odvozene: o, zavesy } = J.profily(P);
    this.o = o; this.profily = pr; this._prestaveno = true;
    const k = o.k;
    for (const klic of Object.keys(pr)) {
      if (!this.dily[klic]) continue;
      const def = CASTI[klic], opt = {};
      if (klic === 'rohovka' && s.kuzel > 0) opt.posun = (p, i) => { p[2] += J.kuzelRohovky(p[0], p[1], s.kuzel) * (pr.rohovka.mat[i] ? 0.78 : 1); };
      if (klic === 'predni_komora' && s.kuzel > 0) opt.posun = (p, i) => { if (i <= 26) p[2] += J.kuzelRohovky(p[0], p[1], s.kuzel) * 0.78; };
      if (klic === 'sitnice') {
        // vnitřní povrch nese kresbu očního pozadí: střed textury = fovea, +u k nosu, +v nahoru
        opt.uv = (i, th, rho, z) => {
          const al = Math.atan2(rho, -(z < 0 ? z / k : z)) / DEG, rr = mapaPozadi(al);
          return [0.5 + 0.5 * rr * Math.cos(th), 0.5 + 0.5 * rr * Math.sin(th)];
        };
        if (s.odchlipeni > 0) opt.posun = (p, i, th, rho, z) => {
          const al = Math.atan2(rho, -(z < 0 ? z / k : z)) / DEG, h = J.odchlipeni(al, th, s.odchlipeni);
          if (h > 0) { const d = Math.hypot(p[0], p[1], p[2]) || 1, f = 1 - h / d; p[0] *= f; p[1] *= f; p[2] *= f; }
        };
      }
      if (klic === 'duhovka') {
        const nP = 27;                                             // přední plocha: bod 0 = kořen … 26 = okraj zornice
        opt.uv = (i, th, rho, z, u) => [u, i < nP ? 1 - i / (nP - 1) : 0];
      }
      if (klic === 'spojivka') {
        const b = pr.spojivka.body, n2 = b.length / 2;
        opt.uv = (i, th, rho, z, u) => [u, i < n2 ? i / (n2 - 1) : 1 - (i - n2) / (n2 - 1)];
      }
      this._geom(klic, rotacni(pr[klic], def.seg || 96, opt));
      this.dily[klic].opt = opt;
      if (!def.bezPovrchu) {
        const d = this.dily[klic];
        if (!d.vyber) { d.vyber = new THREE.Mesh(new THREE.BufferGeometry(), this.matVyber); d.vyber.visible = false; d.vyber.userData = d.mesh.userData; this.oko.add(d.vyber); }
        d.vyber.geometry.dispose();
        d.vyber.geometry = rotacni(pr[klic], SEG_VYBER, opt);
      }
    }
    // závěsný aparát: vlákna mezi řasnatými výběžky a čočkou
    const zp = [], rn = nahoda(3);
    for (let i = 0; i < 72; i++) for (let v = 0; v < zavesy.length; v++) for (let q = 0; q < 2; q++) {
      const th = 2 * Math.PI * (i + 0.5 + (rn() - 0.5) * 0.7) / 72, th2 = th + (rn() - 0.5) * 0.03, a = zavesy[v][0], b = zavesy[v][1];
      zp.push(a[0] * Math.cos(th), a[0] * Math.sin(th), a[1], b[0] * Math.cos(th2), b[0] * Math.sin(th2), b[1]);
    }
    this.zaves.geometry.dispose();
    this.zaves.geometry = new THREE.BufferGeometry();
    this.zaves.geometry.setAttribute('position', new THREE.Float32BufferAttribute(zp, 3));
    this.zorniceTerc.scale.setScalar(o.rp);
    this.zorniceTerc.position.set(0, 0, J.cockaPlochy(o).predni(o.rp) + 0.25);
    this.tma.position.set(0, 0, o.cockaZad - 0.35);
    if (okoli !== false) this._stavOkoli();
    if (this.aktivniRoviny.length) this._stavRezy();
    this._kresli = true; this._popiskyStare = true;
  }

  _stavOkoli() {
    const s = this.stav, pohled = s.pohled;
    this._prestaveno = true;
    this.oko.quaternion.setFromEuler(new THREE.Euler(-pohled[1] * DEG, pohled[0] * DEG, 0, 'YXZ'));
    this.aktivita = {};
    for (const def of J.SVALY) {
      if (def.delka0 == null) def.delka0 = J.drahaSvalu(def.upon, def.zacatek, { zdvih: def.zdvih, pocet: 46 }).delka;
      const d = J.drahaSvalu(J.otocPohledem(def.upon, pohled[0], pohled[1]), def.zacatek, { zdvih: def.zdvih, pocet: 46 });
      const stah = THREE.MathUtils.clamp((def.delka0 - d.delka) / 5, -1, 1);
      this.aktivita[def.id] = stah;
      this._geom(def.id, sitSvalu(def, pohled, Math.max(0, stah)));
    }
    // bříško horního šikmého svalu: rovně od šlachového prstence ke kladce
    const hs = J.SVALY.find(x => x.id === 'horni_sikmy'), b = hs.brisko, pol = J.tabulka(b.polomer), st = Math.max(0, this.aktivita.horni_sikmy);
    const kr = new THREE.CatmullRomCurve3([new THREE.Vector3(...b.od), new THREE.Vector3((b.od[0] + b.k[0]) / 2 + 1.2, (b.od[1] + b.k[1]) / 2 + 0.8, (b.od[2] + b.k[2]) / 2),
      new THREE.Vector3(...b.k)]);
    const cc = new THREE.Color();
    this._geom('horni_sikmy_brisko', trubice(kr, u => pol(u) * (1 + 0.18 * st * Math.sin(Math.PI * u)), 30, 14,
      u => cc.copy(BARVA_SLACHY).lerp(BARVA_SVALU, J.hladky((u - 0.06) / 0.1) * J.hladky((0.9 - u) / 0.12)).lerp(BARVA_STAHU, st * 0.8 * J.hladky((u - 0.06) / 0.1) * J.hladky((0.9 - u) / 0.12)).clone()));
    // zrakový nerv a středové cévy sítnice
    const n = J.drahaNervu({ osa: s.osa }, pohled), body = n.body.map(p => new THREE.Vector3(...p));
    const kn = new THREE.CatmullRomCurve3(body, false, 'centripetal');
    const polN = J.tabulka(n.polomery.map((r, i) => [i / (n.polomery.length - 1), r]));
    // parametr křivky ≠ pořadí řídicích bodů; poloměr určíme podle vzdálenosti od středu oka
    const rVne = J.K.RS + 0.3, kOsy = (J.K.RS + s.osa) / J.K.RS, zpet = this.oko.quaternion.clone().invert(), polPodleMista = u => {
      // vzdálenost od středu v souřadnicích nenataženého oka (protažení zadní poloviny se odečte)
      const p = kn.getPointAt(u).applyQuaternion(zpet); if (p.z < 0) p.z /= kOsy;
      const d = p.length();
      return d < rVne ? 0.87 + 0.2 * J.hladky((d - (rVne - 0.6)) / 0.6) : 1.07 + 0.83 * J.hladky((d - rVne) / 2.6);
    };
    this._geom('nerv', trubice(kn, polPodleMista, 70, 20));
    this.nervKrivka = kn;
    const ceva = (odsaz, r) => {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const u = 0.012 + 0.42 * i / 12, p = kn.getPointAt(u), t = kn.getTangentAt(u);
        const bok = new THREE.Vector3(1, 0, 0).cross(t).normalize();
        p.addScaledVector(bok, odsaz);
        if (i > 9) p.y -= (i - 9) * 0.75;                          // cévy vstupují do nervu zespodu asi 1 cm za okem
        pts.push(p);
      }
      return trubice(new THREE.CatmullRomCurve3(pts), () => r, 40, 8);
    };
    this._geom('tepna', ceva(0.2, 0.13)); this._geom('zila', ceva(-0.2, 0.16));
    if (this.aktivniRoviny.length) { this._stavRezy(); this._viditelnost(); }
    this._kresli = true; this._popiskyStare = true;
  }

  _zakal() {
    const z = this.stav.zakal, m = this.dily.cocka.mesh.material, cela = !this.aktivniRoviny.length;
    m.opacity = THREE.MathUtils.lerp(cela ? 0.1 : 0.42, 0.97, Math.pow(z, cela ? 0.6 : 1));
    m.color.set('#f3ecc9').lerp(new THREE.Color('#cfc3a6'), z);
    m.roughness = THREE.MathUtils.lerp(0.08, 0.7, z);
    for (const [klic, a, b] of [['cocka', '#f8eaa2', '#d9cfb6'], ['cocka_jadro', '#f0d57a', '#b08a4c']]) {
      const d = this.dily[klic];
      for (const zs of d.zaslepky) zs.material.color.set(a).lerp(new THREE.Color(b), z);
      d.matRezu.color.set(a).lerp(new THREE.Color(b), z);
      d.matRezu.userData.svit.copy(d.matRezu.color).multiplyScalar(0.14);
      if (this.vybrana !== 'cocka') d.matRezu.emissive.copy(d.matRezu.userData.svit);
    }
  }

  /* Kresba očního pozadí na vnitřní povrch sítnice. */
  texturaSitnice(platno) {
    const m = this.dily.sitnice.mesh.material[1];
    if (m.map) m.map.dispose();
    const t = new THREE.CanvasTexture(platno);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    m.map = t; m.color.set('#ffffff'); m.userData.svit = new THREE.Color(0.2, 0.085, 0.05); if (this.vybrana !== 'sitnice') m.emissive.copy(m.userData.svit); m.needsUpdate = true;
    this._kresli = true;
  }

  /* ----- řez ----- */

  rez(rezim, posun, otoceni) {
    const rs = this.rezStav;
    if (rezim != null) rs.rezim = rezim;
    if (posun != null) rs.posun = posun;
    if (otoceni != null) rs.otoceni = otoceni;
    const a = rs.otoceni * DEG, c = Math.cos(a), s = Math.sin(a), [p1, p2] = this.roviny;
    let pocet = 0;
    if (rs.rezim === 'osovy') { p1.normal.set(s, -c, 0); p1.constant = rs.posun; pocet = 1; }          // 0° = vodorovný řez, pryč je horní půlka
    else if (rs.rezim === 'pricny') { p1.normal.set(0, 0, -1); p1.constant = rs.posun; pocet = 1; }   // pryč je vše před rovinou
    else if (rs.rezim === 'ctvrt') { p1.normal.set(s, -c, 0); p1.constant = 0; p2.normal.set(c, s, 0); p2.constant = 0; pocet = 2; }
    this.rovinyOpak[0].normal.copy(p1.normal).negate(); this.rovinyOpak[0].constant = -p1.constant;
    this.rovinyOpak[1].normal.copy(p2.normal).negate(); this.rovinyOpak[1].constant = -p2.constant;
    const zmenaPoctu = this.aktivniRoviny.length !== pocet;
    this.aktivniRoviny.length = 0;
    for (let i = 0; i < pocet; i++) this.aktivniRoviny.push(this.roviny[i]);
    const prunik = pocet === 2, strana = pocet ? THREE.DoubleSide : THREE.FrontSide;
    for (const k in this.dily) if (k !== 'rohovka') for (const m of [].concat(this.dily[k].mesh.material)) if (m.side !== strana) { m.side = strana; m.needsUpdate = true; }
    const nastavMat = m => { if (Array.isArray(m)) m.forEach(nastavMat); else if (m.clippingPlanes === this.aktivniRoviny) { m.clipIntersection = prunik; if (zmenaPoctu) m.needsUpdate = true; } };
    this.scena.traverse(o => { if (o.material) nastavMat(o.material); });
    for (const k in this.dily) {
      const d = this.dily[k];
      for (let i = 0; i < 2; i++) {
        const z = d.zaslepky[i], rov = this.roviny[i];
        // rovina záslepky: střed nejblíž počátku, otočená podle normály
        rov.coplanarPoint(z.position);
        z.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), rov.normal);
        const cp = prunik ? [this.rovinyOpak[1 - i]] : [];
        if (z.material.clippingPlanes.length !== cp.length) z.material.needsUpdate = true;
        z.material.clippingPlanes = cp;
      }
    }
    this.tma.visible = pocet === 0;
    this._zakal();
    this._stavRezy();
    this._viditelnost();
    this._kresli = true; this._popiskyStare = true;
  }

  _viditelnost() {
    const pocet = this.aktivniRoviny.length, zakryte = pocet === 0 && !this.skryte.has('belima'), osovy = this._osovyRez();
    for (const k in this.dily) {
      const d = this.dily[k], vid = !this.skryte.has(d.cast);
      d.mesh.visible = vid && !(zakryte && UVNITR.has(k));
      const profil = !!d.mesh.geometry.userData.profil, hotove = osovy && profil;
      for (const m of d.rezy) m.visible = vid && hotove;
      for (let i = 0; i < 2; i++) {
        // maskování jen tam, kde hotová plocha nejde (řez mimo osu, svaly, nerv) a kde rovina těleso opravdu protíná
        let zap = vid && i < pocet && !hotove;
        if (zap && !profil) {
          const g = d.mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
          zap = Math.abs(this.roviny[i].distanceToPoint(g.boundingSphere.center)) <= g.boundingSphere.radius;
        }
        d.masky[i][0].visible = d.masky[i][1].visible = zap;
        d.zaslepky[i].visible = zap;
      }
    }
    this.zaves.visible = !this.skryte.has('zaves') && !zakryte;
    this.zakalky.visible = this.stav.pvd > 0.05 && !this.skryte.has('sklivec') && !zakryte;
    this._kresli = true; this._popiskyStare = true;
  }

  /* Prochází řez osou oka? (Pak jdou řezné plochy rotačních těles postavit přímo z profilů.) */
  _osovyRez() {
    const rs = this.rezStav, p = this.stav.pohled;
    return (rs.rezim === 'ctvrt' || (rs.rezim === 'osovy' && Math.abs(rs.posun) < 1e-6)) && p[0] === 0 && p[1] === 0;
  }

  /* Hotové řezné plochy: profil tělesa v polorovině dané azimutem, natočený do roviny řezu. */
  _stavRezy() {
    if (!this._osovyRez()) return;
    const a = this.rezStav.otoceni * DEG, [p1, p2] = this.roviny;
    // půlený řez: obě poloviny roviny; výřez čtvrtiny: po jedné polorovině na každé z obou rovin
    const sady = this.rezStav.rezim === 'ctvrt' ? [[a + Math.PI, p1], [a + Math.PI / 2, p2]] : [[a, p1], [a + Math.PI, p1]];
    for (const k in this.dily) {
      const d = this.dily[k], prof = d.mesh.geometry.userData.profil;
      if (!prof) continue;
      sady.forEach(([th, rov], i) => {
        const m = d.rezy[i], c = Math.cos(th), s = Math.sin(th), w = prof.alt ? vahaObvodu(prof.pocet, th) : 1;
        const obrys = [], pos = [];
        for (let j = 0; j < prof.body.length; j++) {
          let rho = prof.body[j][0], z = prof.body[j][1];
          if (prof.alt) { rho = prof.alt[j][0] + (rho - prof.alt[j][0]) * w; z = prof.alt[j][1] + (z - prof.alt[j][1]) * w; }
          if (d.opt && d.opt.posun) { const b = [rho * c, rho * s, z]; d.opt.posun(b, j, th, rho, z); rho = b[0] * c + b[1] * s; z = b[2]; }
          obrys.push(new THREE.Vector2(rho, z)); pos.push(rho, z, 0);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, q) => q % 3 === 2 ? 1 : 0), 3));
        g.setIndex(THREE.ShapeUtils.triangulateShape(obrys, []).flat());
        m.geometry.dispose(); m.geometry = g;
        // místní x = směr od osy, místní y = osa oka; plochy těles s vyšším pořadím leží o chlup blíž k divákovi,
        // aby se překrývající se tkáně (kořen duhovky v řasnatém tělese) nepraly o hloubku
        m.matrix.makeBasis(new THREE.Vector3(c, s, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(s, -c, 0));
        m.matrix.setPosition(rov.normal.clone().multiplyScalar(-0.003 * d.def.poradi));
        m.matrixWorldNeedsUpdate = true;
      });
    }
  }

  viditelna(cast, ano) {
    if (ano === undefined) return !this.skryte.has(cast);
    if (ano) this.skryte.delete(cast); else this.skryte.add(cast);
    this._viditelnost();
    return ano;
  }
  ukazVse() { this.skryte.clear(); this._viditelnost(); }
  jenom(casti) {
    const chci = new Set(casti);
    this.skryte.clear();
    for (const c of this.seznamCasti()) if (!chci.has(c)) this.skryte.add(c);
    this._viditelnost();
  }
  seznamCasti() {
    const s = new Set(['zaves']);
    for (const k in this.dily) s.add(this.dily[k].cast);
    return [...s];
  }

  /* ----- výběr ----- */

  vyber(cast, volby) {
    this.vybrana = cast;
    const zvyrazni = (m, ano) => {
      if (Array.isArray(m)) return m.forEach(x => zvyrazni(x, ano));
      if (m.emissive) { if (ano) m.emissive.set('#2f6fd0'); else if (m.userData.svit) m.emissive.copy(m.userData.svit); else m.emissive.set('#000000'); m.emissiveIntensity = ano ? 0.55 : 1; }
    };
    const hlavni = cast === 'zluta_skvrna' || cast === 'terc' ? 'sitnice' : cast === 'zornice' ? null : cast;
    for (const k in this.dily) {
      const d = this.dily[k], ano = d.cast === hlavni && cast !== 'zluta_skvrna' && cast !== 'terc';
      zvyrazni(d.mesh.material, ano);
      for (const z of d.zaslepky) { z.material.emissive.set(ano ? '#2f6fd0' : '#000000'); z.material.emissiveIntensity = ano ? 0.5 : 0; }
      if (ano) d.matRezu.emissive.set('#2f6fd0'); else d.matRezu.emissive.copy(d.matRezu.userData.svit);
      d.matRezu.emissiveIntensity = ano ? 0.5 : 1;
    }
    this.zaves.material.color.set(cast === 'zaves' ? '#6aa6fd' : '#efe9d8');
    this.zaves.material.opacity = cast === 'zaves' ? 1 : 0.55;
    if (cast && volby && volby.zamer) this.zamer(cast);
    this._kresli = true; this._popiskyStare = true;
  }

  /* Seznam zásahů pod bodem obrazovky, od nejbližšího: [{ cast, vzdalenost, rez, preskoc }]. */
  zasahy(x, y) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    const ray = this._paprsek; ray.setFromCamera(ndc, this.kamera);
    ray.params.Line = { threshold: 0.12 };
    const vys = [], roviny = this.aktivniRoviny, prunik = roviny.length === 2;
    const orezan = p => {
      if (!roviny.length) return false;
      const a = roviny[0].distanceToPoint(p) < 0;
      return prunik ? a && roviny[1].distanceToPoint(p) < 0 : a;
    };
    // povrchy
    const cile = [];
    for (const k in this.dily) { const d = this.dily[k]; if (d.mesh.visible && !d.def.bezPovrchu) cile.push(d.vyber || d.mesh); }
    if (this.zaves.visible) cile.push(this.zaves);
    if (!this.skryte.has('duhovka')) cile.push(this.zorniceTerc);
    const smer = ray.ray.direction;
    for (const h of ray.intersectObjects(cile, false)) {
      if (orezan(h.point)) continue;
      let cast = h.object.userData.cast, preskoc = false;
      const def = CASTI[h.object.userData.klic];
      if (def && def.preskoc === true) preskoc = true;
      else if (def && def.preskoc === 'kolmo' && h.face) {
        const nw = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        preskoc = Math.abs(nw.dot(smer)) > 0.42;                       // rohovku lze chytit jen „z profilu“
      }
      if (cast === 'sitnice') {
        // vnitřní povrch sítnice = stěna obrácená ke středu oka
        const nw = h.face.normal.clone().transformDirection(h.object.matrixWorld);
        cast = this._castSitnice(h.point, nw.dot(h.point.clone().sub(this.oko.position)) < 0);
      }
      vys.push({ cast, vzdalenost: h.distance, bod: h.point, preskoc });
    }
    // řezné plochy
    for (let i = 0; i < roviny.length; i++) {
      const bod = ray.ray.intersectPlane(roviny[i], new THREE.Vector3());
      if (!bod) continue;
      if (prunik && roviny[1 - i].distanceToPoint(bod) > 0) continue;
      const cast = this._castNaRezu(bod);
      if (cast) vys.push({ cast, vzdalenost: bod.distanceTo(ray.ray.origin), bod, rez: true, preskoc: false });
    }
    vys.sort((a, b) => a.vzdalenost - b.vzdalenost);
    // sousední zásahy téže části (přední a zadní stěna) sloučit
    return vys.filter((z, i) => i === 0 || vys[i - 1].cast !== z.cast);
  }

  _castSitnice(bodSvet, vnitrni) {
    const p = this.oko.worldToLocal(bodSvet.clone()), k = this.o.k;
    if (p.z < 0) p.z /= k;
    const d = p.clone().normalize();
    const t = J.smerTerce();
    if (Math.acos(THREE.MathUtils.clamp(d.x * t[0] + d.y * t[1] + d.z * t[2], -1, 1)) * 10.8 < J.K.TERC.polomer * 1.15) return 'terc';
    if (vnitrni && Math.acos(THREE.MathUtils.clamp(-d.z, -1, 1)) * 10.8 < 2.75) return 'zluta_skvrna';
    return 'sitnice';
  }

  /* Která část leží v bodě řezné roviny (bod ve světových souřadnicích). */
  _castNaRezu(bodSvet) {
    const serazene = Object.values(this.dily).filter(d => d.mesh.visible).sort((a, b) => b.def.poradi - a.def.poradi);
    const lok = this.oko.worldToLocal(bodSvet.clone()), rho = Math.hypot(lok.x, lok.y), th = Math.atan2(lok.y, lok.x);
    const ray = new THREE.Raycaster(bodSvet, new THREE.Vector3(0.31, 0.52, 0.795).normalize());
    for (const d of serazene) {
      const prof = d.mesh.geometry.userData.profil;
      if (prof) {
        if (uvnitrMnohouhelniku(rho, lok.z, prof.body, prof.alt, prof.alt ? vahaObvodu(prof.pocet, th) : 1)) return d.cast;
      } else {
        const g = d.mesh.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        if (g.boundingSphere.distanceToPoint(bodSvet) > 0) continue;
        const puv = d.mesh.material.side; d.mesh.material.side = THREE.DoubleSide;
        const pocet = ray.intersectObject(d.mesh, false).length;
        d.mesh.material.side = puv;
        if (pocet % 2 === 1) return d.cast;
      }
    }
    return null;
  }

  _udalosti() {
    const el = this.renderer.domElement;
    let dole = null, posledni = null;
    el.addEventListener('pointerdown', e => { dole = { x: e.clientX, y: e.clientY, t: performance.now() }; this.bublina.hidden = true; });
    el.addEventListener('pointerup', e => {
      if (!dole) return;
      const posun = Math.hypot(e.clientX - dole.x, e.clientY - dole.y);
      dole = null;
      if (posun > 6) return;
      const z = this.zasahy(e.clientX, e.clientY);
      if (!z.length) { posledni = null; this.naVyber(null); return; }
      let i = z.findIndex(h => !h.preskoc);
      if (i < 0) i = 0;
      // opakované klepnutí na stejné místo jde o vrstvu hlouběji
      if (posledni && Math.hypot(e.clientX - posledni.x, e.clientY - posledni.y) < 8) {
        const j = z.findIndex(h => h.cast === posledni.cast);
        if (j >= 0 && z[i].cast === this.vybrana || (j >= 0 && posledni.cast === this.vybrana)) i = (j + 1) % z.length;
      }
      posledni = { x: e.clientX, y: e.clientY, cast: z[i].cast };
      this.naVyber(z[i].cast, { hloubka: z.length, poradi: i });
    });
    // Název části pod ukazatelem se hledá, až když myš na chvilku postojí – hledání během pohybu by brzdilo.
    let casovac = 0, kde = null;
    el.addEventListener('pointermove', e => {
      clearTimeout(casovac);
      if (e.pointerType !== 'mouse' || e.buttons) { this.bublina.hidden = true; return; }
      if (kde && Math.hypot(e.clientX - kde[0], e.clientY - kde[1]) > 14) { this.bublina.hidden = true; kde = null; }
      const x = e.clientX, y = e.clientY;
      casovac = setTimeout(() => najeti({ clientX: x, clientY: y }), 90);
    });
    const najeti = e => {
      if (this._tweeny.length) return;
      kde = [e.clientX, e.clientY];
      const z = this.zasahy(e.clientX, e.clientY), h = z.find(q => !q.preskoc) || z[0];
      const r = this.el.getBoundingClientRect();
      if (h) {
        this.bublina.textContent = this.nazev(h.cast);
        this.bublina.style.left = (e.clientX - r.left + 14) + 'px'; this.bublina.style.top = (e.clientY - r.top + 14) + 'px';
        this.bublina.hidden = false; el.style.cursor = 'pointer';
      } else { this.bublina.hidden = true; el.style.cursor = ''; }
      this.naNajeti(h ? h.cast : null);
    };
    el.addEventListener('pointerleave', () => { clearTimeout(casovac); this.bublina.hidden = true; });
    el.addEventListener('pointerdown', () => clearTimeout(casovac));
    this.vrstvaPopisku.addEventListener('click', e => {
      const p = e.target.closest('[data-cast]');
      if (p) this.naVyber(p.dataset.cast, {});
    });
  }

  /* ----- kamera ----- */

  pohled(nazev, hned) {
    const p = typeof nazev === 'string' ? POHLEDY[nazev] : nazev;
    if (!p) return;
    // na výšku (mobil) odstoupit dál, ať se oko vejde
    const pomer = this.kamera.aspect, dal = pomer < 1 ? 1 / Math.max(0.5, pomer) : 1;
    const cil = new THREE.Vector3(...p.cil), misto = new THREE.Vector3(...p.misto).sub(cil).multiplyScalar(dal).add(cil);
    if (hned) { this.kamera.position.copy(misto); this.ovladani.target.copy(cil); this.ovladani.update(); this._kresli = true; return; }
    const m0 = this.kamera.position.clone(), c0 = this.ovladani.target.clone(), t0 = performance.now(), trvani = 650;
    // otáčet se kolem cíle po kouli, ne rovně skrz oko
    const s0 = new THREE.Spherical().setFromVector3(m0.clone().sub(c0)), s1 = new THREE.Spherical().setFromVector3(misto.clone().sub(cil));
    let dth = s1.theta - s0.theta; dth = Math.atan2(Math.sin(dth), Math.cos(dth));
    this._tweeny = this._tweeny.filter(t => t.druh !== 'kamera');
    this._tweeny.push({ druh: 'kamera', krok: ted => {
      const u = Math.min(1, (ted - t0) / trvani), e = u * u * (3 - 2 * u);
      const c = c0.clone().lerp(cil, e);
      const sf = new THREE.Spherical(THREE.MathUtils.lerp(s0.radius, s1.radius, e), THREE.MathUtils.lerp(s0.phi, s1.phi, e), s0.theta + dth * e);
      this.kamera.position.setFromSpherical(sf).add(c); this.ovladani.target.copy(c);
      return u < 1;
    } });
  }

  /* Natočí kameru na danou část (ponechá vzdálenost rozumnou). */
  zamer(cast) {
    const k = this._kotvy().find(q => q.cast === cast && q.svet);
    if (!k) return;
    const cil = k.svet.clone().multiplyScalar(0.55), smer = k.normala ? k.normala.clone() : k.svet.clone().normalize();
    if (k.typ === 'rez') return;                                    // v řezu je část vidět, kamerou nehýbat
    const vzd = THREE.MathUtils.clamp(this.kamera.position.distanceTo(this.ovladani.target), 45, 110);
    const misto = cil.clone().addScaledVector(smer.normalize(), vzd);
    if (Math.abs(smer.y) > 0.95) misto.z += 8;
    this.pohled({ misto: misto.toArray(), cil: cil.toArray() });
  }

  /* Plynulá změna hodnot stavu (např. zornice, akomodace). */
  animuj(cil, trvani) {
    const od = {}, t0 = performance.now();
    cil = Object.fromEntries(Object.entries(cil).filter(([k, v]) => v != null && this.stav[k] != null));
    for (const k in cil) od[k] = Array.isArray(cil[k]) ? this.stav[k].slice() : this.stav[k];
    this._tweeny = this._tweeny.filter(t => t.druh !== 'stav');
    this._tweeny.push({ druh: 'stav', krok: ted => {
      const u = Math.min(1, (ted - t0) / (trvani || 600)), e = u * u * (3 - 2 * u), z = {};
      for (const k in cil) z[k] = Array.isArray(cil[k]) ? cil[k].map((v, i) => od[k][i] + (v - od[k][i]) * e) : od[k] + (cil[k] - od[k]) * e;
      this.nastav(z);
      return u < 1;
    } });
  }

  /* ----- popisky ----- */

  _kotvy() {
    const o = this.o, k = o.k, v = [], M = this.oko.matrixWorld, rs = this.rezStav;
    const pl = J.cockaPlochy(o);
    const povrch = (cast, p, n, prio) => v.push({ cast, typ: 'povrch', lok: new THREE.Vector3(...p), n: new THREE.Vector3(...n).normalize(), prio, vOku: true });
    const koule = (al, fi, r) => { const s = J.smerNaKouli(al, fi); return [s[0] * r, s[1] * r, s[2] * r * (s[2] < 0 ? k : 1)]; };
    povrch('rohovka', [-3.1, 2.3, J.predniRohovka(Math.hypot(3.1, 2.3))], [-0.4, 0.3, 0.86], 1);
    povrch('duhovka', [2.9, -1.9, pl.predni(3.4) + 0.5], [0, 0, 1], 1);
    povrch('zornice', [0, 0, o.cockaPred + 0.1], [0, 0, 1], 1);
    povrch('belima', koule(104, 218, 12), J.smerNaKouli(104, 218), 1);
    povrch('spojivka', koule(139, 148, 12.1), J.smerNaKouli(139, 148), 3);
    // svaly: střed úseku na oku
    for (const s of J.SVALY) {
      const d = this.dily[s.id].mesh.geometry.userData.draha;
      if (!d) continue;
      const b = d.body[Math.max(1, Math.round(d.body.length * (s.slacha ? 0.2 : 0.34)))];
      v.push({ cast: s.id, typ: 'povrch', svet: new THREE.Vector3(b.p[0] + b.ven[0] * 1.6, b.p[1] + b.ven[1] * 1.6, b.p[2] + b.ven[2] * 1.6),
        normala: new THREE.Vector3(...b.ven), prio: 2, volna: s.id === 'dolni_sikmy' });
    }
    if (this.nervKrivka) v.push({ cast: 'nerv', typ: 'volna', svet: this.nervKrivka.getPointAt(0.55), prio: 1 });
    v.push({ cast: 'kladka', typ: 'volna', svet: new THREE.Vector3(...J.KLADKA), prio: 4 });
    v.push({ cast: 'prstenec', typ: 'volna', svet: new THREE.Vector3(...J.K.PRSTENEC), prio: 4 });
    // kotvy na řezné ploše (jen když rovina prochází osou oka)
    const osovy = (rs.rezim === 'osovy' && Math.abs(rs.posun) < 0.6) || rs.rezim === 'ctvrt';
    if (osovy) {
      const a = rs.otoceni * DEG, e = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);   // směr v rovině řezu kolmý na osu, + = k nosu
      const rez = (cast, rho, z, strana, prio) => {
        if (rs.rezim === 'ctvrt' && strana > 0) return;                // u výřezu je vidět jen polovina vodorovné plochy
        v.push({ cast, typ: 'rez', lok: e.clone().multiplyScalar(rho * strana).add(new THREE.Vector3(0, 0, z)), prio, vOku: true });
      };
      const naAl = (rFn, al, d) => { const b = J.naKouli(rFn(al) + (d || 0), al, k); return b; };
      rez('rohovka', 0.3, o.vrchol - 0.27, 1, 1);
      rez('predni_komora', 1.2, (o.vrchol2 + o.cockaPred) / 2, -1, 1);
      rez('cocka', 0.4, (o.cockaPred + o.cockaZad) / 2, 1, 1);
      rez('duhovka', (o.rp + 5.8) / 2, pl.predni(Math.min(o.rovnik, (o.rp + 5.8) / 2)) + 0.35, 1, 1);
      rez('zadni_komora', 5.2, 8.72, -1, 3);
      rez('rasnate', 6.25, 8.45, -1, 1);
      rez('zaves', 5.3, 8.15, 1, 2);
      rez('sklivec', 3, -2.5 * k, -1, 1);
      { const b = naAl(al => (J.rCevnatkaIn(al) + J.rSitniceIn(al)) / 2, 62); rez('sitnice', b[0], b[1], -1, 1); }
      { const b = naAl(al => (J.rBelimaIn(al) + J.rCevnatkaIn(al)) / 2, 44); rez('cevnatka', b[0], b[1], -1, 1); }
      { const b = naAl(al => (12 + J.rBelimaIn(al)) / 2, 84); rez('belima', b[0], b[1], 1, 2); }
      rez('trabekula', 5.62, 9.36, -1, 5);
      v.push({ cast: 'zluta_skvrna', typ: 'bod', lok: new THREE.Vector3(0, 0, o.sitniceZ), prio: 1, vOku: true });
      const t = J.drahaNervu({ osa: this.stav.osa }).terc;
      v.push({ cast: 'terc', typ: 'bod', lok: new THREE.Vector3(...t), prio: 1, vOku: true });
    } else if (rs.rezim === 'pricny') {
      v.push({ cast: 'zluta_skvrna', typ: 'bod', lok: new THREE.Vector3(0, 0, o.sitniceZ), prio: 1, vOku: true });
      v.push({ cast: 'terc', typ: 'bod', lok: new THREE.Vector3(...J.drahaNervu({ osa: this.stav.osa }).terc), prio: 1, vOku: true });
    }
    for (const q of v) {
      if (q.lok) { q.svet = q.lok.clone().applyMatrix4(M); if (q.n) q.normala = q.n.clone().transformDirection(M); }
    }
    return v;
  }

  _popisky() {
    this._popiskyStare = false;
    const vrstva = this.vrstvaPopisku, svg = vrstva.firstChild;
    const W = this.el.clientWidth, H = this.el.clientHeight;
    if (!this.popiskyZap || W < 10) { vrstva.querySelectorAll('.oko-popisek').forEach(n => n.remove()); svg.innerHTML = ''; return; }
    const kam = this.kamera, roviny = this.aktivniRoviny, prunik = roviny.length === 2, pozice = kam.position;
    const orezan = p => { if (!roviny.length) return false; const a = roviny[0].distanceToPoint(p) < -0.01; return prunik ? a && roviny[1].distanceToPoint(p) < -0.01 : a; };
    const vzd = pozice.distanceTo(this.ovladani.target);
    // je bod schovaný za oční koulí? (průsečík paprsku z kamery s koulí, který není odříznutý řezem)
    const zakrytoOkem = bod => {
      const d = bod.clone().sub(pozice), delka = d.length(); d.divideScalar(delka);
      const b = pozice.dot(d), c = pozice.lengthSq() - 11.7 * 11.7, D = b * b - c;
      if (D <= 0) return false;
      const t = -b - Math.sqrt(D);
      if (t < 0 || t > delka - 0.8) return false;
      if (!orezan(pozice.clone().addScaledVector(d, t))) return true;
      const t2 = -b + Math.sqrt(D);
      return t2 < delka - 0.8 && !orezan(pozice.clone().addScaledVector(d, t2));
    };
    const vid = [];
    for (const q of this._kotvy()) {
      const cast = q.cast, hl = cast === 'zluta_skvrna' || cast === 'terc' ? 'sitnice' : cast === 'zornice' ? 'duhovka' : cast;
      if (this.skryte.has(hl)) continue;
      if (q.prio >= 5 && vzd > 34) continue;
      if (q.typ === 'rez') {
        if (roviny[0].distanceToPoint(pozice) > -1) continue;            // na řez se díváme z odříznuté strany
      } else if (q.typ === 'bod') {
        if (orezan(q.svet)) continue;
        // fovea a terč jsou uvnitř oka – vidět jsou jen otvorem po řezu
        const kOku = q.svet.clone().sub(pozice).normalize(), stred = this.oko.position.clone().sub(q.svet).normalize();
        if (kOku.dot(stred) > -0.2) continue;
        if (!roviny.length) continue;
      } else {
        if (orezan(q.svet)) continue;
        if (q.typ === 'povrch' && !q.volna && q.normala.dot(pozice.clone().sub(q.svet).normalize()) < 0.12) continue;
        if (zakrytoOkem(q.svet)) continue;
      }
      const s = q.svet.clone().project(kam);
      if (s.z > 1 || Math.abs(s.x) > 0.98 || Math.abs(s.y) > 0.98) continue;
      vid.push({ cast, prio: q.prio, x: (s.x + 1) / 2 * W, y: (1 - s.y) / 2 * H });
    }
    // jedna kotva na část (nejvyšší priorita), pak rozdělit vlevo/vpravo a rozestoupit
    const podle = new Map();
    for (const q of vid) if (!podle.has(q.cast) || podle.get(q.cast).prio > q.prio) podle.set(q.cast, q);
    let seznam = [...podle.values()].sort((a, b) => a.prio - b.prio);
    const roztec = 23, naSloupec = Math.max(2, Math.floor((H - 30) / roztec));
    const stredX = W / 2;
    let leve = seznam.filter(q => q.x < stredX), prave = seznam.filter(q => q.x >= stredX);
    // vyrovnat sloupce, když je jeden přeplněný
    while (leve.length > naSloupec && prave.length < naSloupec) prave.push(leve.splice(leve.reduce((m, q, i, a) => q.x > a[m].x ? i : m, 0), 1)[0]);
    while (prave.length > naSloupec && leve.length < naSloupec) leve.push(prave.splice(prave.reduce((m, q, i, a) => q.x < a[m].x ? i : m, 0), 1)[0]);
    leve = leve.slice(0, naSloupec); prave = prave.slice(0, naSloupec);
    const rozloz = (sl, rezerva) => {
      sl.sort((a, b) => a.y - b.y);
      sl.forEach(q => { q.ly = q.y; });
      for (let it = 0; it < 8; it++) {
        for (let i = 1; i < sl.length; i++) if (sl[i].ly - sl[i - 1].ly < roztec) { const d = (roztec - (sl[i].ly - sl[i - 1].ly)) / 2; sl[i - 1].ly -= d; sl[i].ly += d; }
        if (sl.length) { const dole = sl[sl.length - 1].ly - (H - 16 - rezerva), nahore = 16 - sl[0].ly; if (dole > 0) sl.forEach(q => { q.ly -= dole; }); else if (nahore > 0) sl.forEach(q => { q.ly += nahore; }); }
      }
    };
    rozloz(leve, 0); rozloz(prave, this.rezerva || 0);       // vpravo dole může být kolečko směru pohledu
    const stare = new Map([...vrstva.querySelectorAll('.oko-popisek')].map(n => [n.dataset.cast, n]));
    let cary = '';
    const kresli = (q, vlevo) => {
      let n = stare.get(q.cast);
      if (!n) { n = document.createElement('button'); n.type = 'button'; n.className = 'oko-popisek'; n.dataset.cast = q.cast; vrstva.appendChild(n); }
      stare.delete(q.cast);
      const txt = this.nazev(q.cast);
      if (n.textContent !== txt) { n.textContent = txt; n._sirka = null; }
      n.classList.toggle('vlevo', vlevo); n.classList.toggle('vybrany', q.cast === this.vybrana);
      n.style.top = Math.round(q.ly) + 'px';
      n.style.left = vlevo ? '6px' : ''; n.style.right = vlevo ? '' : '6px';
      if (n._sirka == null || n._sirkaW !== W) { n._sirka = n.offsetWidth; n._sirkaW = W; }
      const sirka = n._sirka, lx = vlevo ? 6 + sirka + 3 : W - 6 - sirka - 3;
      const koleno = vlevo ? Math.min(lx + 14, q.x) : Math.max(lx - 14, q.x);
      cary += `<polyline points="${lx},${q.ly} ${koleno},${q.ly} ${q.x.toFixed(1)},${q.y.toFixed(1)}"${q.cast === this.vybrana ? ' class="vybrana"' : ''}/><circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="2.4"${q.cast === this.vybrana ? ' class="vybrana"' : ''}/>`;
    };
    leve.forEach(q => kresli(q, true)); prave.forEach(q => kresli(q, false));
    stare.forEach(n => n.remove());
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = cary;
  }

  popisky(ano) { this.popiskyZap = ano; this._popiskyStare = true; this._kresli = true; }

  /* ----- běh ----- */

  velikost() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (w < 2 || h < 2) return;
    if (this._spi) { this._spi = false; requestAnimationFrame(this._smycka); }
    this.renderer.setPixelRatio(Math.max(0.6, Math.min(window.devicePixelRatio || 1, 2) * this._kvalita));
    this.renderer.setSize(w, h);
    this.kamera.aspect = w / h; this.kamera.updateProjectionMatrix();
    this._kresli = true; this._popiskyStare = true;
  }

  _smycka(ted) {
    if (!this._bezi) return;
    if (this.el.clientWidth < 2 || document.hidden) { this._spi = true; return; }   // skrytá scéna: smyčku probudí velikost()
    requestAnimationFrame(this._smycka);
    if (this._tweeny.length) { this._tweeny = this._tweeny.filter(t => t.krok(ted)); this._kresli = true; this._popiskyStare = true; }
    this.ovladani.update();
    if (this._kresli) {
      this._kresli = false;
      // Hlídání plynulosti: když grafická karta při pohybu nestíhá (pod ~35 snímků/s), kreslí se během pohybu
      // v nižším rozlišení; jakmile se model zastaví, dokreslí se jeden snímek v plné kvalitě.
      // (snímky, ve kterých se přestavovala geometrie nebo běžela animace stavu, se nepočítají – tam brzdí výpočet, ne karta)
      const dt = ted - this._posledni, meritelne = !this._prestaveno && !this._tweeny.length; this._posledni = ted; this._prestaveno = false;
      if (dt < 200 && meritelne) {
        if (this._kvalita !== this._kvalitaPohyb) this._nastavKvalitu(this._kvalitaPohyb);
        if (dt > 28) { this._pomale++; this._rychle = 0; } else { this._pomale = Math.max(0, this._pomale - 1); if (dt < 20) this._rychle++; else this._rychle = 0; }
        if (this._pomale >= 5 && this._kvalitaPohyb > 0.45) { this._kvalitaPohyb = Math.max(0.45, this._kvalitaPohyb * 0.75); this._pomale = 0; this._nastavKvalitu(this._kvalitaPohyb); }
        else if (this._rychle > 240 && this._kvalitaPohyb < 1) { this._kvalitaPohyb = Math.min(1, this._kvalitaPohyb * 1.2); this._rychle = 0; this._nastavKvalitu(this._kvalitaPohyb); }
      }
      this.renderer.render(this.scena, this.kamera);
      this.snimku = (this.snimku || 0) + 1;
    } else if (this._kvalita < 1 && ted - this._posledni > 300) {
      this._nastavKvalitu(1);
      this.renderer.render(this.scena, this.kamera);
    }
    if (this._popiskyStare) this._popisky();
  }

  _nastavKvalitu(k) {
    if (k === this._kvalita) return;
    this._kvalita = k;
    this.renderer.setPixelRatio(Math.max(0.6, Math.min(window.devicePixelRatio || 1, 2) * k));
    this.renderer.setSize(this.el.clientWidth, this.el.clientHeight);
  }

  zrus() {
    this._bezi = false; this._ro.disconnect(); this.ovladani.dispose(); this.renderer.dispose();
  }
}

/* Zobrazení úhlu od fovey (stupně ve středu oka) do poloměru v textuře 0–1: u zadního pólu jemnější. */
export function mapaPozadi(alfaDeg) { return Math.pow(Math.min(1, alfaDeg / J.K.ORA), 0.6); }
