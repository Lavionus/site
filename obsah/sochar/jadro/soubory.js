/* ============================================================
   sochar/jadro/soubory.js – export/import sítí (bez DOM, běží i v node).
   Dílna má osu Y nahoru; tiskové formáty mají Z nahoru → (x, y, z) ↦ (x, −z, y)
   a socha se postaví na podložku (nejnižší bod Z = 0), vystředí v X a Y.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};

  /** Pozice ve tiskových souřadnicích (Z nahoru, na podložce). */
  function tiskovePozice(sit) {
    const P = sit.poz, n = sit.nV, Q = new Float32Array(n * 3);
    const o = sit.obal(), cx = (o.min[0] + o.max[0]) / 2, cz = (o.min[2] + o.max[2]) / 2;
    for (let i = 0; i < n; i++) {
      Q[i * 3] = P[i * 3] - cx; Q[i * 3 + 1] = -(P[i * 3 + 2] - cz); Q[i * 3 + 2] = P[i * 3 + 1] - o.min[1];
    }
    return Q;
  }

  /** Binární STL (ArrayBuffer). */
  function stl(sit, nazev = 'Sochařská dílna') {
    const Q = tiskovePozice(sit), T = sit.tri, n = sit.zivych();
    const buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
    const hl = ('Sochar ' + nazev).slice(0, 79);
    for (let i = 0; i < hl.length; i++) dv.setUint8(i, hl.charCodeAt(i) & 0x7f);
    dv.setUint32(80, n, true);
    let o = 84;
    for (let t = 0; t < sit.nT; t++) {
      if (T[t * 3] === T[t * 3 + 1]) continue;      // mrtvý trojúhelník
      const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
      const ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2];
      const vx = Q[c] - Q[a], vy = Q[c + 1] - Q[a + 1], vz = Q[c + 2] - Q[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const d = Math.hypot(nx, ny, nz) || 1;
      dv.setFloat32(o, nx / d, true); dv.setFloat32(o + 4, ny / d, true); dv.setFloat32(o + 8, nz / d, true); o += 12;
      for (const p of [a, b, c]) { dv.setFloat32(o, Q[p], true); dv.setFloat32(o + 4, Q[p + 1], true); dv.setFloat32(o + 8, Q[p + 2], true); o += 12; }
      dv.setUint16(o, 0, true); o += 2;
    }
    return buf;
  }

  /** OBJ (text, osa Y nahoru jako v Blenderu, socha na podložce) s barvami vrcholů (rozšíření „v x y z r g b“). */
  /** Síť bez osiřelých vrcholů (po dynamické topologii zůstávají do kompaktování) – pro export. */
  function bezSirotku(sit) {
    const T = sit.tri, pouzity = new Uint8Array(sit.nV); let n = 0;
    for (let t = 0; t < sit.nT; t++) { const a = T[t * 3]; if (a === T[t * 3 + 1]) continue; for (let q = 0; q < 3; q++) { const v = T[t * 3 + q]; if (!pouzity[v]) { pouzity[v] = 1; n++; } } }
    if (n === sit.nV) return sit;
    const mapa = new Int32Array(sit.nV).fill(-1), poz = new Float32Array(n * 3), tri = [], barva = new Uint8Array(n * 3), maska = new Float32Array(n);
    let k = 0;
    for (let i = 0; i < sit.nV; i++) if (pouzity[i]) { mapa[i] = k; for (let q = 0; q < 3; q++) { poz[k * 3 + q] = sit.poz[i * 3 + q]; barva[k * 3 + q] = sit.barva[i * 3 + q]; } maska[k] = sit.maska[i]; k++; }
    for (let t = 0; t < sit.nT; t++) { const a = T[t * 3]; if (a === T[t * 3 + 1]) continue; tri.push(mapa[a], mapa[T[t * 3 + 1]], mapa[T[t * 3 + 2]]); }
    const s = SCH.Sit.zPoli(poz, Uint32Array.from(tri)); s.barva.set(barva); s.maska.set(maska);
    return s;
  }
  function obj(sit, barvy = false) {
    sit = bezSirotku(sit);
    const P = sit.poz, o = sit.obal(), cx = (o.min[0] + o.max[0]) / 2, cz = (o.min[2] + o.max[2]) / 2, Q = new Float32Array(sit.nV * 3);
    for (let i = 0; i < sit.nV; i++) { Q[i * 3] = P[i * 3] - cx; Q[i * 3 + 1] = P[i * 3 + 1] - o.min[1]; Q[i * 3 + 2] = P[i * 3 + 2] - cz; }
    const T = sit.tri, B = sit.barva, r = ['# Sochařská dílna (mm, osa Y nahoru)'];
    for (let i = 0; i < sit.nV; i++) {
      let l = `v ${+Q[i * 3].toFixed(4)} ${+Q[i * 3 + 1].toFixed(4)} ${+Q[i * 3 + 2].toFixed(4)}`;
      if (barvy) l += ` ${(B[i * 3] / 255).toFixed(3)} ${(B[i * 3 + 1] / 255).toFixed(3)} ${(B[i * 3 + 2] / 255).toFixed(3)}`;
      r.push(l);
    }
    for (let t = 0; t < sit.nT; t++) if (T[t * 3] !== T[t * 3 + 1]) r.push(`f ${T[t * 3] + 1} ${T[t * 3 + 1] + 1} ${T[t * 3 + 2] + 1}`);
    return r.join('\n') + '\n';
  }

  /** Načtení STL (binární i textové) → {poz, tri} se svařenými vrcholy, zpět na osu Y nahoru. */
  function nactiStl(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf);
    let body = [];
    const n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
    const zacatek = new TextDecoder().decode(u8.subarray(0, 6)).toLowerCase();
    if (n > 0 && buf.byteLength >= 84 + n * 50 && !(zacatek === 'solid ' && buf.byteLength !== 84 + n * 50)) {   // binární (i s bajty navíc na konci)
      for (let t = 0; t < n; t++) { const o = 84 + t * 50 + 12; for (let k = 0; k < 9; k++) body.push(dv.getFloat32(o + k * 4, true)); }
    } else {
      const text = new TextDecoder().decode(u8), re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g;
      let m; while ((m = re.exec(text))) body.push(+m[1], +m[2], +m[3]);
      // binární STL s hlavičkou „solid…“ (a bajty navíc), nebo s nulovým počtem v hlavičce: číst binárně podle délky
      const nb = Math.floor((buf.byteLength - 84) / 50);
      if (!body.length && nb >= 1) {
        const pocet = n > 0 ? Math.min(n, nb) : nb;
        for (let t = 0; t < pocet; t++) { const o = 84 + t * 50 + 12; for (let k = 0; k < 9; k++) body.push(dv.getFloat32(o + k * 4, true)); }
      }
    }
    return svarTrojuhelniky(body);
  }

  /** Trojúhelníková polévka (x,y,z × 3 na trojúhelník, Z nahoru) → svařená síť s Y nahoru (+ barvy na rohy). */
  function svarTrojuhelniky(body, barvyRohu = null) {
    let min = Infinity, max = -Infinity;
    for (const v of body) { if (v < min) min = v; if (v > max) max = v; }
    const tol = Math.max(1e-6, (max - min) * 1e-7), mapa = new Map(), poz = [], tri = [], barva = [];
    for (let i = 0; i < body.length; i += 3) {
      const x = body[i], y = body[i + 2], z = -body[i + 1];
      const k = Math.round(x / tol) + ',' + Math.round(y / tol) + ',' + Math.round(z / tol);
      let j = mapa.get(k);
      if (j === undefined) { j = poz.length / 3; mapa.set(k, j); poz.push(x, y, z); if (barvyRohu) barva.push(barvyRohu[i], barvyRohu[i + 1], barvyRohu[i + 2]); }
      tri.push(j);
    }
    const t2 = [];
    for (let i = 0; i < tri.length; i += 3) if (tri[i] !== tri[i + 1] && tri[i + 1] !== tri[i + 2] && tri[i] !== tri[i + 2]) t2.push(tri[i], tri[i + 1], tri[i + 2]);
    return { poz: new Float32Array(poz), tri: new Uint32Array(t2), barva: barvyRohu ? Uint8Array.from(barva) : null };
  }

  /* ---------- ZIP (pro 3MF): zápis bez komprese, čtení i s deflate ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  const utf8 = t => new TextEncoder().encode(t);
  function zip(soubory) {   // [{jmeno, data: Uint8Array}]
    const casti = [], centr = []; let off = 0;
    for (const f of soubory) {
      const jm = utf8(f.jmeno), crc = crc32(f.data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, jm.length, true);
      casti.push(new Uint8Array(h.buffer), jm, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, jm.length, true); c.setUint32(42, off, true);
      centr.push(new Uint8Array(c.buffer), jm);
      off += 30 + jm.length + f.data.length;
    }
    const velC = centr.reduce((x, y) => x + y.length, 0), k = new DataView(new ArrayBuffer(22));
    k.setUint32(0, 0x06054b50, true); k.setUint16(8, soubory.length, true); k.setUint16(10, soubory.length, true); k.setUint32(12, velC, true); k.setUint32(16, off, true);
    const vse = [...casti, ...centr, new Uint8Array(k.buffer)], out = new Uint8Array(vse.reduce((x, y) => x + y.length, 0));
    let p = 0; for (const x of vse) { out.set(x, p); p += x.length; }
    return out;
  }
  async function rozbalZip(buf) {
    const dv = new DataView(buf), u8 = new Uint8Array(buf), vys = {};
    let e = buf.byteLength - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('není to ZIP');
    let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true);
    for (let i = 0; i < n; i++) {
      const metoda = dv.getUint16(p + 10, true), vel = dv.getUint32(p + 20, true), lj = dv.getUint16(p + 28, true), lx = dv.getUint16(p + 30, true), lk = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const jm = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + lj));
      const zac = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), data = u8.slice(zac, zac + vel);
      if (metoda === 0) vys[jm] = data;
      else if (metoda === 8) vys[jm] = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      p += 46 + lj + lx + lk;
    }
    return vys;
  }

  /* ---------- 3MF ---------- */
  /** 3MF se všemi tělesy (seznam sítí), společně na podložce; barvy vrcholů jako materiál „color group“ (etapa 10). */
  function trimf(site, nazev = 'Socha') {
    site = site.map(bezSirotku);
    const vse = sloucit(site), Q = tiskovePozice(vse), hex = (B, i) => '#' + [0, 1, 2].map(q => B[i * 3 + q].toString(16).padStart(2, '0')).join('').toUpperCase();
    let obj = '', skupiny = '', id = 1, posun = 0;
    for (const s of site) {
      const v = [], t = [], barevne = SCH.barva && SCH.barva.maBarvu(s);
      // barvy vrcholů: rozšíření materials – colorgroup + p1/p2/p3 u trojúhelníku
      const barvy = new Map(), ci = new Int32Array(s.nV);
      if (barevne) { for (let i = 0; i < s.nV; i++) { const h = hex(s.barva, i); let k = barvy.get(h); if (k === undefined) { k = barvy.size; barvy.set(h, k); } ci[i] = k; } skupiny += `<m:colorgroup id="${1000 + id}">${[...barvy.keys()].map(h => `<m:color color="${h}"/>`).join('')}</m:colorgroup>`; }
      for (let i = 0; i < s.nV; i++) v.push(`<vertex x="${+Q[(posun + i) * 3].toFixed(4)}" y="${+Q[(posun + i) * 3 + 1].toFixed(4)}" z="${+Q[(posun + i) * 3 + 2].toFixed(4)}"/>`);
      for (let k = 0; k < s.nT; k++) {
        const T = s.tri, a = T[k * 3], b = T[k * 3 + 1], c = T[k * 3 + 2]; if (a === b) continue;
        t.push(barevne ? `<triangle v1="${a}" v2="${b}" v3="${c}" pid="${1000 + id}" p1="${ci[a]}" p2="${ci[b]}" p3="${ci[c]}"/>` : `<triangle v1="${a}" v2="${b}" v3="${c}"/>`);
      }
      obj += `<object id="${id}" type="model" name="${nazev} ${id}"${barevne ? ` pid="${1000 + id}" pindex="0"` : ''}><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>`;
      posun += s.nV; id++;
    }
    const polozky = site.map((_, i) => `<item objectid="${i + 1}"/>`).join('');
    const model = `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="cs-CZ" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02"><metadata name="Application">Sochařská dílna</metadata><resources>${skupiny}${obj}</resources><build>${polozky}</build></model>`;
    return zip([
      { jmeno: '[Content_Types].xml', data: utf8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>') },
      { jmeno: '_rels/.rels', data: utf8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>') },
      { jmeno: '3D/3dmodel.model', data: utf8(model) },
    ]);
  }
  const RE_X = /\bx="([^"]*)"/, RE_Y = /\by="([^"]*)"/, RE_Z = /\bz="([^"]*)"/, RE_V1 = /\bv1="([^"]*)"/, RE_V2 = /\bv2="([^"]*)"/, RE_V3 = /\bv3="([^"]*)"/;
  const atr = (a, re) => { const m = re.exec(a); return m ? m[1] : NaN; };
  /** Načtení 3MF → pole {poz, tri} (Y nahoru), transformace položek sestavení se použijí. */
  async function nacti3mf(buf) {
    const z = await rozbalZip(buf), modely = Object.keys(z).filter(k => /\.model$/i.test(k));
    if (!modely.length) throw new Error('3MF bez modelu');
    // hlavní model = 3D/3dmodel.model (podle _rels), ostatní soubory mohou nést objekty komponent (Bambu, PrusaSlicer)
    const hlavni = modely.find(k => /^\/?3D\/3dmodel\.model$/i.test(k)) || modely[0], cesta = k => '/' + k.replace(/^\//, '');
    const objekty = {};
    for (const jm of modely) {
      const xml = new TextDecoder().decode(z[jm]), reObj = /<object\b([^>]*)>([\s\S]*?)<\/object>/g; let m;
      while ((m = reObj.exec(xml))) {
        const id = (/\bid="(\d+)"/.exec(m[1]) || [])[1], v = [], t = [], komp = [];
        // atributy v libovolném pořadí (x/y/z, v1/v2/v3)
        for (const q of m[2].matchAll(/<vertex\b([^>]*)\/?>/g)) v.push(+atr(q[1], RE_X), +atr(q[1], RE_Y), +atr(q[1], RE_Z));
        for (const q of m[2].matchAll(/<triangle\b([^>]*)\/?>/g)) t.push(+atr(q[1], RE_V1), +atr(q[1], RE_V2), +atr(q[1], RE_V3));
        for (const q of m[2].matchAll(/<component\b([^>]*)\/?>/g)) {
          const a = q[1], oid = (/\bobjectid="(\d+)"/.exec(a) || [])[1], pth = (/\bp:path="([^"]+)"/.exec(a) || [])[1], tr = (/\btransform="([^"]+)"/.exec(a) || [])[1];
          komp.push({ klic: (pth || cesta(jm)) + '#' + oid, M: tr ? tr.trim().split(/\s+/).map(Number) : null });
        }
        objekty[cesta(jm) + '#' + id] = { v, t, komp };
      }
    }
    const xml = new TextDecoder().decode(z[hlavni]), vys = [];
    // jednotky modelu (výchozí mm); posuny v transformacích jsou ve stejných jednotkách
    const unit = ((/<model\b[^>]*\bunit="([^"]+)"/.exec(xml) || [])[1] || 'millimeter').toLowerCase();
    const jedn = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 }[unit] || 1;
    const nasob = (A, B) => {   // řádkové vektory: p·A pak ·B
      if (!A) return B; if (!B) return A;
      const C = new Array(12);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) C[r * 3 + c] = (r < 3 ? 0 : B[9 + c]) + A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
      return C;
    };
    const sber = (klic, M, body, hloubka) => {
      const o = objekty[klic]; if (!o || hloubka > 8) return;
      const nv = o.v.length / 3;
      for (let k = 0; k + 2 < o.t.length; k += 3) {
        if (!(o.t[k] < nv && o.t[k + 1] < nv && o.t[k + 2] < nv)) continue;      // vadný index (mimo vrcholy, NaN) → trojúhelník pryč
        for (let r = 0; r < 3; r++) {
          const i = o.t[k + r] * 3; let x = o.v[i] * jedn, y = o.v[i + 1] * jedn, zz = o.v[i + 2] * jedn;
          if (M && M.length === 12) { const X = x * M[0] + y * M[3] + zz * M[6] + M[9] * jedn, Y = x * M[1] + y * M[4] + zz * M[7] + M[10] * jedn, Z = x * M[2] + y * M[5] + zz * M[8] + M[11] * jedn; x = X; y = Y; zz = Z; }
          body.push(x, y, zz);
        }
      }
      for (const c of o.komp) sber(c.klic, nasob(c.M, M), body, hloubka + 1);
    };
    const polozky = [...xml.matchAll(/<item\b([^>]*)\/?>/g)].map(q => ({ oid: (/\bobjectid="(\d+)"/.exec(q[1]) || [])[1], tr: (/\btransform="([^"]+)"/.exec(q[1]) || [])[1] }));
    const seznam = polozky.length ? polozky : Object.keys(objekty).filter(k => k.startsWith(cesta(hlavni) + '#')).map(k => ({ oid: k.split('#')[1] }));
    for (const it of seznam) {
      const body = [];
      sber(cesta(hlavni) + '#' + it.oid, it.tr ? it.tr.trim().split(/\s+/).map(Number) : null, body, 0);
      if (body.length) vys.push(svarTrojuhelniky(body));
    }
    return vys;
  }

  /** OBJ (v, f – mnohoúhelníky se rozloží na trojúhelníky; Y nahoru jako v dílně). */
  function nactiObj(text) {
    const v = [], body = [], barvy = []; let barevne = false;
    for (const r of text.split(/\r?\n/)) {
      if (r.startsWith('v ')) {
        const c = r.trim().split(/\s+/); v.push([+c[1], +c[2], +c[3], c.length >= 7 ? [+c[4], +c[5], +c[6]] : null]);
        if (c.length >= 7) barevne = true;
      } else if (r.startsWith('f ')) {
        const idx = r.trim().split(/\s+/).slice(1).map(x => { const i = parseInt(x, 10); return i < 0 ? v.length + i : i - 1; });
        for (let k = 1; k + 1 < idx.length; k++) for (const j of [idx[0], idx[k], idx[k + 1]]) {
          const p = v[j]; if (!p) continue; body.push(p[0], -p[2], p[1]);
          const c = p[3] || [1, 1, 1]; barvy.push(...c.map(x => Math.round(Math.max(0, Math.min(1, x > 1 ? x / 255 : x)) * 255)));
        }
      }
    }
    // svarTrojuhelniky převádí Z nahoru → Y nahoru; OBJ je už Y nahoru, proto výše (x, −z, y)
    return svarTrojuhelniky(body, barevne ? barvy : null);
  }

  /** Sloučí několik sítí do jedné (bez sjednocení – části se mohou překrývat). */
  function sloucit(site) {
    let nV = 0, nT = 0; for (const s of site) { nV += s.nV; nT += s.nT; }
    const poz = new Float32Array(nV * 3), tri = new Uint32Array(nT * 3), barva = new Uint8Array(nV * 3), maska = new Float32Array(nV);
    let pv = 0, pt = 0;
    for (const s of site) {
      poz.set(s.poz.subarray(0, s.nV * 3), pv * 3); barva.set(s.barva.subarray(0, s.nV * 3), pv * 3); maska.set(s.maska.subarray(0, s.nV), pv);
      for (let i = 0; i < s.nT * 3; i++) tri[pt * 3 + i] = s.tri[i] + pv;
      pv += s.nV; pt += s.nT;
    }
    const n = SCH.Sit.zPoli(poz, tri); n.barva.set(barva); n.maska.set(maska);
    return n;
  }

  /* barvy: dílna drží sRGB bajty, glTF COLOR_0 je lineární */
  const naLin = b => { const c = b / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const zLin = v => { const c = Math.max(0, Math.min(1, v)); return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255); };

  /* ---------- PLY (binární, barva na vrchol; mm, Z nahoru jako STL) ---------- */
  function ply(sit) {
    sit = bezSirotku(sit);
    const Q = tiskovePozice(sit), T = sit.tri, B = sit.barva, nT = sit.zivych();
    const hl = utf8(`ply\nformat binary_little_endian 1.0\ncomment Sochar - Socharska dilna (mm)\nelement vertex ${sit.nV}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nelement face ${nT}\nproperty list uchar int vertex_indices\nend_header\n`);
    const buf = new ArrayBuffer(hl.length + sit.nV * 15 + nT * 13), dv = new DataView(buf);
    new Uint8Array(buf).set(hl); let o = hl.length;
    for (let i = 0; i < sit.nV; i++) {
      dv.setFloat32(o, Q[i * 3], true); dv.setFloat32(o + 4, Q[i * 3 + 1], true); dv.setFloat32(o + 8, Q[i * 3 + 2], true);
      dv.setUint8(o + 12, B[i * 3]); dv.setUint8(o + 13, B[i * 3 + 1]); dv.setUint8(o + 14, B[i * 3 + 2]); o += 15;
    }
    for (let t = 0; t < sit.nT; t++) {
      if (T[t * 3] === T[t * 3 + 1]) continue;
      dv.setUint8(o, 3); dv.setInt32(o + 1, T[t * 3], true); dv.setInt32(o + 5, T[t * 3 + 1], true); dv.setInt32(o + 9, T[t * 3 + 2], true); o += 13;
    }
    return buf;
  }

  /* ---------- GLB (glTF 2.0: metry, Y nahoru, barvy COLOR_0) ---------- */
  function glb(site, nazev = 'Socha') {
    site = site.map(bezSirotku);
    const vse = sloucit(site), o = vse.obal(), cx = (o.min[0] + o.max[0]) / 2, cz = (o.min[2] + o.max[2]) / 2, y0 = o.min[1];
    const casti = [], pohledy = [], pristupy = [], sitky = [], uzly = [];
    let delka = 0;
    const pridejData = (u8, cil) => { const zac = delka; casti.push(u8); delka += u8.length; while (delka % 4) { casti.push(new Uint8Array(1)); delka++; } pohledy.push({ buffer: 0, byteOffset: zac, byteLength: u8.length, ...(cil ? { target: cil } : {}) }); return pohledy.length - 1; };
    site.forEach((s, k) => {
      const n = s.nV, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), idx = [];
      const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < n; i++) {
        const p = [(s.poz[i * 3] - cx) / 1000, (s.poz[i * 3 + 1] - y0) / 1000, (s.poz[i * 3 + 2] - cz) / 1000];
        for (let q = 0; q < 3; q++) { P[i * 3 + q] = p[q]; N[i * 3 + q] = s.nor[i * 3 + q]; C[i * 3 + q] = naLin(s.barva[i * 3 + q]); mn[q] = Math.min(mn[q], p[q]); mx[q] = Math.max(mx[q], p[q]); }
      }
      for (let t = 0; t < s.nT; t++) if (s.tri[t * 3] !== s.tri[t * 3 + 1]) idx.push(s.tri[t * 3], s.tri[t * 3 + 1], s.tri[t * 3 + 2]);
      const I = Uint32Array.from(idx);
      const vp = pridejData(new Uint8Array(P.buffer), 34962), vn = pridejData(new Uint8Array(N.buffer), 34962), vc = pridejData(new Uint8Array(C.buffer), 34962), vi = pridejData(new Uint8Array(I.buffer), 34963);
      const a = pristupy.length;
      pristupy.push({ bufferView: vp, componentType: 5126, count: n, type: 'VEC3', min: mn, max: mx },
        { bufferView: vn, componentType: 5126, count: n, type: 'VEC3' },
        { bufferView: vc, componentType: 5126, count: n, type: 'VEC3' },     // COLOR_0 je podle glTF lineární
        { bufferView: vi, componentType: 5125, count: I.length, type: 'SCALAR' });
      sitky.push({ name: `${nazev} ${k + 1}`, primitives: [{ attributes: { POSITION: a, NORMAL: a + 1, COLOR_0: a + 2 }, indices: a + 3, material: 0 }] });
      uzly.push({ mesh: k, name: `${nazev} ${k + 1}` });
    });
    const gltf = { asset: { version: '2.0', generator: 'Sochařská dílna' }, scene: 0, scenes: [{ nodes: uzly.map((_, i) => i) }], nodes: uzly, meshes: sitky,
      materials: [{ name: 'hlína', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.8 } }],
      accessors: pristupy, bufferViews: pohledy, buffers: [{ byteLength: delka }] };
    let js = utf8(JSON.stringify(gltf)); const pad = (4 - js.length % 4) % 4;
    if (pad) { const x = new Uint8Array(js.length + pad); x.set(js); x.fill(32, js.length); js = x; }
    const celkem = 12 + 8 + js.length + 8 + delka, out = new Uint8Array(celkem), dv = new DataView(out.buffer);
    dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, celkem, true);
    dv.setUint32(12, js.length, true); dv.setUint32(16, 0x4E4F534A, true); out.set(js, 20);
    let p = 20 + js.length; dv.setUint32(p, delka, true); dv.setUint32(p + 4, 0x004E4942, true); p += 8;
    for (const c of casti) { out.set(c, p); p += c.length; }
    return out;
  }

  /* ---------- import PLY a GLB (→ {poz, tri, barva?}, osa Y nahoru, mm) ---------- */
  /** PLY (binary_little_endian i ascii; vrcholy x y z [+ red green blue], plochy list). Z nahoru jako STL. */
  function nactiPly(buf) {
    // hlavička po bajtech (latin1: 1 znak = 1 bajt → indexy jsou bajtové posuny i s diakritikou v komentářích), až 64 kB
    const u8 = new Uint8Array(buf), hlK = new TextDecoder('latin1').decode(u8.subarray(0, Math.min(u8.length, 65536)));
    const konec = hlK.indexOf('end_header'); if (!hlK.startsWith('ply') || konec < 0) throw new Error('není to PLY');
    const radky = hlK.slice(0, konec).split(/\r?\n/), format = (radky.find(r => r.startsWith('format')) || '').split(' ')[1];
    const prvky = []; let akt = null;
    for (const r of radky) {
      const c = r.trim().split(/\s+/);
      if (c[0] === 'element') prvky.push(akt = { jm: c[1], n: +c[2], vl: [] });
      else if (c[0] === 'property' && akt) akt.vl.push(c[1] === 'list' ? { list: true, nt: c[2], t: c[3], jm: c[4] } : { t: c[1], jm: c[2] });
    }
    const zac = konec + hlK.slice(konec).indexOf('\n') + 1;
    const vel = { char: 1, uchar: 1, int8: 1, uint8: 1, short: 2, ushort: 2, int16: 2, uint16: 2, int: 4, uint: 4, int32: 4, uint32: 4, float: 4, float32: 4, double: 8, float64: 8 };
    const body = [], tri = [], barvy = [];
    // barvy ve float/double jsou 0..1 (uchar 0..255)
    const vrch = prvky.find(e => e.jm === 'vertex'), red = vrch && vrch.vl.find(v => v.jm === 'red'), barvaFloat = !!red && /^(float|float32|double|float64)$/.test(red.t);
    let cti;
    if (format === 'ascii') {
      const t = new TextDecoder().decode(u8.subarray(zac)).split(/\s+/).filter(Boolean); let i = 0;
      cti = () => +t[i++];
    } else if (format === 'binary_little_endian' || format === 'binary_big_endian') {
      const dv = new DataView(buf), le = format === 'binary_little_endian'; let o = zac;
      cti = typ => { let v; switch (typ) {
        case 'char': case 'int8': v = dv.getInt8(o); break; case 'uchar': case 'uint8': v = dv.getUint8(o); break;
        case 'short': case 'int16': v = dv.getInt16(o, le); break; case 'ushort': case 'uint16': v = dv.getUint16(o, le); break;
        case 'int': case 'int32': v = dv.getInt32(o, le); break; case 'uint': case 'uint32': v = dv.getUint32(o, le); break;
        case 'float': case 'float32': v = dv.getFloat32(o, le); break; default: v = dv.getFloat64(o, le); }
        o += vel[typ] || 8; return v; };
    } else throw new Error('PLY ve formátu ' + format + ' neumím');
    for (const e of prvky) for (let k = 0; k < e.n; k++) {
      const z = {};
      for (const pr of e.vl) {
        if (pr.list) { const n = cti(pr.nt), l = []; for (let q = 0; q < n; q++) l.push(cti(pr.t)); z[pr.jm] = l; }
        else z[pr.jm] = cti(pr.t);
      }
      if (e.jm === 'vertex') { body.push([z.x, z.y, z.z]); barvy.push(z.red !== undefined ? [z.red, z.green, z.blue].map(c => barvaFloat ? Math.round(Math.max(0, Math.min(1, c)) * 255) : c) : null); }
      else if (e.jm === 'face') { const l = z.vertex_indices || z.vertex_index || []; for (let q = 1; q + 1 < l.length; q++) tri.push(l[0], l[q], l[q + 1]); }
    }
    // vadné indexy (mimo vrcholy, záporné) → trojúhelník pryč
    for (let t = tri.length - 3; t >= 0; t -= 3) if (!(tri[t] >= 0 && tri[t] < body.length && tri[t + 1] >= 0 && tri[t + 1] < body.length && tri[t + 2] >= 0 && tri[t + 2] < body.length)) tri.splice(t, 3);
    const poz = new Float32Array(body.length * 3), barva = new Uint8Array(body.length * 3).fill(255);
    body.forEach((p, i) => { poz[i * 3] = p[0]; poz[i * 3 + 1] = p[2]; poz[i * 3 + 2] = -p[1]; if (barvy[i]) barva.set(barvy[i], i * 3); });
    return { poz, tri: Uint32Array.from(tri), barva: barvy.some(Boolean) ? barva : null };
  }

  /** GLB (glTF 2.0 binární): všechny primitivy trojúhelníků, transformace uzlů, COLOR_0; metry → mm, když je model malý. */
  function nactiGlb(buf) {
    const dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('není to GLB');
    let o = 12, js = null, bin = null;
    while (o < buf.byteLength) {
      const d = dv.getUint32(o, true), typ = dv.getUint32(o + 4, true);
      if (typ === 0x4E4F534A) js = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o + 8, d)));
      else if (typ === 0x004E4942) bin = buf.slice(o + 8, o + 8 + d);
      o += 8 + d;
    }
    if (!js || !bin) throw new Error('GLB bez dat');
    const KOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, TYPY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
    const pozad = js.extensionsRequired || [];
    if (pozad.some(x => /draco|meshopt/i.test(x))) throw new Error('komprimovaný GLB (' + pozad.join(', ') + ') neumím – uložte ho bez komprese');
    const pristup = i => {
      const a = js.accessors[i];
      if (a.bufferView === undefined) throw new Error('GLB s řídkými daty (sparse) neumím');
      const v = js.bufferViews[a.bufferView], K = KOMP[a.type], T = TYPY[a.componentType], st = v.byteStride || K * T.BYTES_PER_ELEMENT;
      const out = new Float64Array(a.count * K), dv2 = new DataView(bin, (v.byteOffset || 0) + (a.byteOffset || 0));
      const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
      const norm = a.normalized ? { 5121: 255, 5123: 65535, 5120: 127, 5122: 32767 }[a.componentType] : 1;
      for (let k = 0; k < a.count; k++) for (let q = 0; q < K; q++) out[k * K + q] = dv2[get](k * st + q * T.BYTES_PER_ELEMENT, true) / norm;
      return { data: out, K };
    };
    const nasob = (A, B) => { const C = new Array(16).fill(0); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) C[c * 4 + r] += A[k * 4 + r] * B[c * 4 + k]; return C; };
    const maticeUzlu = u => {
      if (u.matrix) return u.matrix;
      const [qx, qy, qz, qw] = u.rotation || [0, 0, 0, 1], [sx, sy, sz] = u.scale || [1, 1, 1], [tx, ty, tz] = u.translation || [0, 0, 0];
      return [(1 - 2 * (qy * qy + qz * qz)) * sx, 2 * (qx * qy + qz * qw) * sx, 2 * (qx * qz - qy * qw) * sx, 0,
        2 * (qx * qy - qz * qw) * sy, (1 - 2 * (qx * qx + qz * qz)) * sy, 2 * (qy * qz + qx * qw) * sy, 0,
        2 * (qx * qz + qy * qw) * sz, 2 * (qy * qz - qx * qw) * sz, (1 - 2 * (qx * qx + qy * qy)) * sz, 0, tx, ty, tz, 1];
    };
    const poz = [], tri = [], barva = []; let barevne = false;
    const projdi = (ui, M) => {
      const u = js.nodes[ui], m = nasob(M, maticeUzlu(u));
      if (u.mesh !== undefined) for (const pr of js.meshes[u.mesh].primitives) {
        if (pr.mode !== undefined && pr.mode !== 4) continue;
        const P = pristup(pr.attributes.POSITION), zac = poz.length / 3, C = pr.attributes.COLOR_0 !== undefined ? pristup(pr.attributes.COLOR_0) : null;
        const det = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]), obrat = det < 0;   // zrcadlený uzel
        for (let k = 0; k < P.data.length / 3; k++) {
          const x = P.data[k * 3], y = P.data[k * 3 + 1], z = P.data[k * 3 + 2];
          poz.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
          if (C) { barevne = true; for (let q = 0; q < 3; q++) barva.push(zLin(C.data[k * C.K + q])); } else barva.push(255, 255, 255);
        }
        const I = pr.indices !== undefined ? pristup(pr.indices).data : Array.from({ length: P.data.length / 3 }, (_, k) => k);
        const nP = P.data.length / 3;
        for (let k = 0; k + 2 < I.length; k += 3) { if (!(I[k] < nP && I[k + 1] < nP && I[k + 2] < nP)) continue; if (obrat) tri.push(zac + I[k], zac + I[k + 2], zac + I[k + 1]); else tri.push(zac + I[k], zac + I[k + 1], zac + I[k + 2]); }
      }
      for (const c of u.children || []) projdi(c, m);
    };
    // bez scén: kořeny = uzly, které nejsou potomkem jiného (jinak by se potomci načetli dvakrát)
    const deti = new Set((js.nodes || []).flatMap(u => u.children || []));
    const scena = js.scenes && js.scenes[js.scene || 0] ? js.scenes[js.scene || 0].nodes || [] : (js.nodes || []).map((_, i) => i).filter(i => !deti.has(i));
    for (const ui of scena) projdi(ui, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    // jednotky: glTF je v metrech; malý model (< 5 jednotek) převést na mm
    let mx = 0; for (const v of poz) mx = Math.max(mx, Math.abs(v));
    const k = mx < 5 ? 1000 : 1;
    // svařit vrcholy (glTF je mívá zdvojené kvůli normálám/UV); Y nahoru zůstává
    const tol = Math.max(1e-7, mx * k * 1e-7), mapa = new Map(), P2 = [], B2 = [], ix = new Int32Array(poz.length / 3);
    for (let i = 0; i < ix.length; i++) {
      const x = poz[i * 3] * k, y = poz[i * 3 + 1] * k, z = poz[i * 3 + 2] * k, kl = Math.round(x / tol) + ',' + Math.round(y / tol) + ',' + Math.round(z / tol);
      let j = mapa.get(kl); if (j === undefined) { j = P2.length / 3; mapa.set(kl, j); P2.push(x, y, z); B2.push(barva[i * 3], barva[i * 3 + 1], barva[i * 3 + 2]); }
      ix[i] = j;
    }
    const T2 = [];
    for (let t = 0; t < tri.length; t += 3) { const a = ix[tri[t]], b = ix[tri[t + 1]], c = ix[tri[t + 2]]; if (a !== b && b !== c && a !== c) T2.push(a, b, c); }
    return { poz: new Float32Array(P2), tri: Uint32Array.from(T2), barva: barevne ? Uint8Array.from(B2) : null };
  }

  /* ---------- vlastní formát .sochar ---------- */
  const MAGIE = 'SOCHAR1\n';
  /** {telesa: [{nazev, sit, zrc?}], meta} → ArrayBuffer */
  function ulozSochar(projekt) {
    const hl = { verze: 1, meta: projekt.meta || {}, telesa: projekt.telesa.map(t => ({ nazev: t.nazev, nV: t.sit.nV, nT: t.sit.nT, zrc: t.zrc || null, viditelne: t.viditelne !== false })) };
    const json = utf8(JSON.stringify(hl)), casti = [utf8(MAGIE), new Uint8Array(new Uint32Array([json.length]).buffer), json];
    const zarovnej = () => { const d = casti.reduce((x, y) => x + y.length, 0) % 4; if (d) casti.push(new Uint8Array(4 - d)); };
    zarovnej();
    for (const t of projekt.telesa) {
      const s = t.sit;
      casti.push(new Uint8Array(s.poz.buffer, 0, s.nV * 12).slice(), new Uint8Array(s.tri.buffer, 0, s.nT * 12).slice(), s.barva.slice(0, s.nV * 3)); zarovnej();
      casti.push(new Uint8Array(s.maska.buffer, 0, s.nV * 4).slice());
    }
    const out = new Uint8Array(casti.reduce((x, y) => x + y.length, 0)); let p = 0;
    for (const c of casti) { out.set(c, p); p += c.length; }
    return out.buffer;
  }
  function nactiSochar(buf) {
    const u8 = new Uint8Array(buf);
    if (new TextDecoder().decode(u8.subarray(0, MAGIE.length)) !== MAGIE) throw new Error('není to soubor .sochar');
    const lj = new DataView(buf).getUint32(MAGIE.length, true);
    const hl = JSON.parse(new TextDecoder().decode(u8.subarray(MAGIE.length + 4, MAGIE.length + 4 + lj)));
    let p = MAGIE.length + 4 + lj; p += (4 - p % 4) % 4;
    const telesa = [];
    for (const t of hl.telesa) {
      const poz = new Float32Array(buf.slice(p, p + t.nV * 12)); p += t.nV * 12;
      const tri = new Uint32Array(buf.slice(p, p + t.nT * 12)); p += t.nT * 12;
      const barva = u8.slice(p, p + t.nV * 3); p += t.nV * 3; p += (4 - p % 4) % 4;
      const maska = new Float32Array(buf.slice(p, p + t.nV * 4)); p += t.nV * 4;
      const s = SCH.Sit.zPoli(poz, tri); s.barva.set(barva); s.maska.set(maska);
      telesa.push({ nazev: t.nazev, sit: s, zrc: t.zrc, viditelne: t.viditelne });
    }
    return { meta: hl.meta, telesa };
  }

  SCH.soubory = { bezSirotku, nactiPly, nactiGlb, ply, glb, stl, obj, nactiStl, nactiObj, nacti3mf, trimf, zip, rozbalZip, crc32, sloucit, ulozSochar, nactiSochar, svarTrojuhelniky, tiskovePozice };
})();
