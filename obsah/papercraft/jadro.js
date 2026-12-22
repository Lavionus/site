/* ============================================================
   papercraft/jadro.js – jádro rozkladače papírových modelů (bez DOM).
   Parsování OBJ(+MTL)/STL, sjednocení orientace stěn, zjednodušení (QEM),
   rozvinutí do roviny s kontrolou překryvů, ruční úpravy (rozpojit / spojit
   hranu, strana chlopně), chlopně, čísla spojů, rozmístění dílů na stránky
   (natočení, ruční umístění), postup lepení a odhad papíru. Druhý pokus
   o rozložení na archy dělá společné papir2d/archy.js (ARCHY).
   V prohlížeči window.PAPERCRAFT, v node require('./jadro.js').

   Souřadnice střihu: milimetry, osa y dolů (jako SVG/PDF). Stěna je na
   střihu vždy vidět zvenku (proti směru hodinových ručiček) → potištěná
   strana = vnějšek modelu, model se po slepení nezrcadlí.
   ============================================================ */
(function (koren, tovarna) {
  const API = tovarna(typeof module !== 'undefined' && module.exports ? require('../papir2d/archy.js') : koren.ARCHY);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else koren.PAPERCRAFT = API;
})(typeof self !== 'undefined' ? self : this, function (ARCHY) {
  'use strict';

  /* ---------------- vektorové utility ---------------- */
  const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const vlen = a => Math.hypot(a[0], a[1], a[2]);
  const vnorm = a => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const dist3 = (a, b) => vlen(vsub(a, b));
  const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const cr2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const EK = (i, j) => i < j ? i + '_' + j : j + '_' + i;
  const plocha3 = (a, b, c) => vlen(vcross(vsub(b, a), vsub(c, a))) / 2;
  const plocha2 = p => Math.abs(cr2(p[0], p[1], p[2])) / 2;

  /* ---------------- parsery ---------------- */
  function parseOBJ(text) {
    const verts = [], tris = [], vbar = [], triMat = [], materialy = [], matIdx = new Map();
    let akt = -1, mtllib = null, maVBar = false;
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (t.startsWith('v ')) {
        const p = t.split(/\s+/);
        verts.push([+p[1], +p[2], +p[3]]);
        if (p.length >= 7) { vbar.push([+p[4], +p[5], +p[6]]); maVBar = true; } else vbar.push(null);
      } else if (t.startsWith('f ')) {
        const p = t.split(/\s+/).slice(1);
        const idx = p.map(s => { const i = parseInt(s.split('/')[0], 10); return i < 0 ? verts.length + i : i - 1; });
        for (let k = 1; k + 1 < idx.length; k++) {
          const tri = [idx[0], idx[k], idx[k + 1]];
          if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) { tris.push(tri); triMat.push(akt); }
        }
      } else if (/^usemtl\s/.test(t)) {
        const n = t.slice(6).trim();
        if (!matIdx.has(n)) { matIdx.set(n, materialy.length); materialy.push(n); }
        akt = matIdx.get(n);
      } else if (/^mtllib\s/.test(t)) mtllib = t.slice(6).trim();
    }
    const r = { verts, tris };
    if (materialy.length) { r.materialy = materialy; r.triMat = triMat; }
    if (mtllib) r.mtllib = mtllib;
    if (maVBar) {
      const mx = Math.max(1, ...vbar.filter(Boolean).flat());
      const k = mx > 1.001 ? 1 / 255 : 1;
      r.barvy = tris.map(t => {
        const s = [0, 0, 0];
        for (const v of t) { const c = vbar[v] || [0.8 / k, 0.8 / k, 0.8 / k]; s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; }
        return s.map(x => Math.max(0, Math.min(1, x * k / 3)));
      });
    }
    return r;
  }
  // MTL: jen difuzní barva Kd materiálů
  function parseMTL(text) {
    const out = {}; let akt = null;
    for (const line of text.split(/\r?\n/)) {
      const t = line.trim();
      if (/^newmtl\s/.test(t)) akt = t.slice(6).trim();
      else if (akt && /^Kd\s/.test(t)) {
        const p = t.split(/\s+/);
        out[akt] = [+p[1], +p[2], +p[3]].map(x => Math.max(0, Math.min(1, isFinite(x) ? x : 1)));
      }
    }
    return out;
  }
  // barvy stěn podle materiálů; vrací počet obarvených stěn
  function pouzijMTL(raw, mtl) {
    if (!raw.triMat || !raw.materialy) return 0;
    let n = 0;
    raw.barvy = raw.triMat.map(m => {
      const c = m >= 0 ? mtl[raw.materialy[m]] : null;
      if (c) n++;
      return c ? c.slice() : [1, 1, 1];
    });
    return n;
  }
  function weld(rawTris) {
    const map = new Map(), verts = [], tris = [];
    const key = p => p.map(v => Math.round(v * 1e4)).join(',');
    for (const t of rawTris) {
      const ids = t.map(p => { const k = key(p); let i = map.get(k); if (i === undefined) { i = verts.length; map.set(k, i); verts.push(p); } return i; });
      if (ids[0] !== ids[1] && ids[1] !== ids[2] && ids[0] !== ids[2]) tris.push(ids);
    }
    return { verts, tris };
  }
  function parseSTLBinary(dv, n) {
    const raw = []; let o = 84;
    for (let i = 0; i < n; i++) {
      o += 12; const t = [];
      for (let k = 0; k < 3; k++) { t.push([dv.getFloat32(o, true), dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true)]); o += 12; }
      o += 2; raw.push(t);
    }
    return weld(raw);
  }
  function parseSTLAscii(text) {
    const raw = []; const re = /vertex\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/g;
    let m; const pts = [];
    while ((m = re.exec(text))) {
      pts.push([+m[1], +m[2], +m[3]]);
      if (pts.length === 3) { raw.push([pts[0], pts[1], pts[2]]); pts.length = 0; }
    }
    return weld(raw);
  }
  function parseSTL(buf) {
    if (buf.byteLength >= 84) {
      const dv = new DataView(buf);
      const n = dv.getUint32(80, true);
      if (84 + n * 50 === buf.byteLength) return parseSTLBinary(dv, n);
    }
    return parseSTLAscii(new TextDecoder().decode(buf));
  }

  /* ---------------- ukázkové modely ---------------- */
  const SAMPLES = {
    krychle() {
      const v = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
      const t = [[0, 3, 2], [0, 2, 1], [4, 5, 6], [4, 6, 7], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5], [0, 1, 5], [0, 5, 4], [3, 7, 6], [3, 6, 2]];
      return { verts: v, tris: t };
    },
    jehlan() {
      const v = [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1], [0, 1.6, 0]];
      const t = [[0, 1, 2], [0, 2, 3], [0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0]];
      return { verts: v, tris: t };
    },
    domek() {
      const v = [[-1, 0, -.7], [1, 0, -.7], [1, 0, .7], [-1, 0, .7], [-1, 1, -.7], [1, 1, -.7], [1, 1, .7], [-1, 1, .7], [-1, 1.5, 0], [1, 1.5, 0]];
      const t = [[0, 1, 2], [0, 2, 3], [0, 4, 5], [0, 5, 1], [3, 2, 6], [3, 6, 7], [1, 5, 6], [1, 6, 2],
        [0, 3, 7], [0, 7, 8], [0, 8, 4], [5, 9, 6], [4, 8, 9], [4, 9, 5], [7, 6, 9], [7, 9, 8]];
      // střecha červená, stěny světlé, podlaha šedá – ukázka barev stěn
      const b = t.map(tr => {
        const y = (v[tr[0]][1] + v[tr[1]][1] + v[tr[2]][1]) / 3;
        return y > 1.05 ? [0.78, 0.25, 0.2] : y < 0.01 ? [0.6, 0.6, 0.6] : [0.96, 0.9, 0.75];
      });
      return { verts: v, tris: t, barvy: b };
    },
    diamant() {
      const n = 8, v = [], t = [];
      for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n; v.push([Math.cos(a), 0, Math.sin(a)]); }
      v.push([0, .6, 0]); v.push([0, -1.3, 0]);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; t.push([i, n, j]); t.push([i, j, n + 1]); }
      return { verts: v, tris: t };
    },
    dvacetisten() {
      const p = (1 + Math.sqrt(5)) / 2;
      const v = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]];
      const t = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      return { verts: v, tris: t };
    },
    koule() {
      let { verts: v, tris: t } = SAMPLES.dvacetisten();
      v = v.map(a => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; });
      for (let s = 0; s < 2; s++) {
        const mid = new Map(), nt = [];
        const gm = (a, b) => {
          const k = Math.min(a, b) + '_' + Math.max(a, b);
          if (!mid.has(k)) {
            const p = [(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2];
            const l = Math.hypot(p[0], p[1], p[2]);
            mid.set(k, v.length); v.push([p[0] / l, p[1] / l, p[2] / l]);
          }
          return mid.get(k);
        };
        for (const [a, b, c] of t) {
          const ab = gm(a, b), bc = gm(b, c), ca = gm(c, a);
          nt.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
        }
        t = nt;
      }
      return { verts: v, tris: t };
    },
    torus() {
      const N = 18, M = 10, R = 1, r = 0.45, v = [], t = [];
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
        const a = i * 2 * Math.PI / N, b = j * 2 * Math.PI / M;
        v.push([(R + r * Math.cos(b)) * Math.cos(a), r * Math.sin(b), (R + r * Math.cos(b)) * Math.sin(a)]);
      }
      const idx = (i, j) => ((i + N) % N) * M + ((j + M) % M);
      for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
        t.push([idx(i, j), idx(i + 1, j), idx(i + 1, j + 1)]);
        t.push([idx(i, j), idx(i + 1, j + 1), idx(i, j + 1)]);
      }
      return { verts: v, tris: t };
    },
  };

  /* ---------------- sjednocení orientace stěn ---------------- */
  // Sousední stěny musí mít společnou hranu navinutou opačně. Uzavřené části
  // se natočí normálami ven (kladný objem). Vrací počet otočených stěn.
  function orientuj(verts, tris) {
    const hrany = new Map();
    tris.forEach((t, fi) => { for (let e = 0; e < 3; e++) { const k = EK(t[e], t[(e + 1) % 3]); (hrany.get(k) || hrany.set(k, []).get(k)).push(fi); } });
    const stav = new Int8Array(tris.length);   // 0 = nenavštíveno, 1 = ponechat, -1 = otočit
    const smer = (t, i, j) => { for (let e = 0; e < 3; e++) if (t[e] === i && t[(e + 1) % 3] === j) return 1; return -1; };
    let otoceno = 0;
    for (let s = 0; s < tris.length; s++) {
      if (stav[s]) continue;
      stav[s] = 1; const komp = [s], fronta = [s]; let uzavrena = true;
      while (fronta.length) {
        const fi = fronta.pop(); const t = tris[fi];
        const tt = stav[fi] < 0 ? [t[0], t[2], t[1]] : t;
        for (let e = 0; e < 3; e++) {
          const i = tt[e], j = tt[(e + 1) % 3], lst = hrany.get(EK(i, j));
          if (lst.length === 1) uzavrena = false;
          if (lst.length !== 2) continue;
          const g = lst[0] === fi ? lst[1] : lst[0];
          if (stav[g]) continue;
          // soused má mít hranu j→i
          stav[g] = smer(tris[g], j, i) === 1 ? 1 : -1;
          komp.push(g); fronta.push(g);
        }
      }
      let obj = 0;
      for (const fi of komp) {
        const t = tris[fi], tt = stav[fi] < 0 ? [t[0], t[2], t[1]] : t;
        obj += vdot(verts[tt[0]], vcross(verts[tt[1]], verts[tt[2]]));
      }
      const otocCelou = uzavrena && obj < 0;
      for (const fi of komp) {
        const otoc = (stav[fi] < 0) !== otocCelou;
        if (otoc) { const t = tris[fi]; const x = t[1]; t[1] = t[2]; t[2] = x; otoceno++; }
      }
    }
    return otoceno;
  }

  /* ---------------- zjednodušení sítě (QEM edge collapse) ---------------- */
  function solveQ(Q) {
    const a = Q[0], b = Q[1], c = Q[2], d = Q[4], e = Q[5], f = Q[7];
    const det = a * (d * f - e * e) - b * (b * f - e * c) + c * (b * e - d * c);
    if (Math.abs(det) < 1e-12) return null;
    const rx = -Q[3], ry = -Q[6], rz = -Q[8];
    return [
      (rx * (d * f - e * e) - b * (ry * f - e * rz) + c * (ry * e - d * rz)) / det,
      (a * (ry * f - e * rz) - rx * (b * f - e * c) + c * (b * rz - ry * c)) / det,
      (a * (d * rz - ry * e) - b * (b * rz - ry * c) + rx * (b * e - d * c)) / det,
    ];
  }
  function simplifyMesh(vertsIn, trisIn, ratio, barvyIn) {
    const verts = vertsIn.map(v => v.slice());
    const tris = trisIn.map(t => t.slice());
    const target = Math.max(4, Math.round(trisIn.length * ratio));
    let alive = tris.length, guard = 0;

    while (alive > target && guard++ < 60) {
      const nv = verts.length;
      const vFaces = Array.from({ length: nv }, () => []);
      tris.forEach((t, i) => { if (t) for (const v of t) vFaces[v].push(i); });
      const edges = new Map();
      tris.forEach(t => {
        if (!t) return; for (let e = 0; e < 3; e++) {
          const k = EK(t[e], t[(e + 1) % 3]);
          const r = edges.get(k);
          if (r) r.n++; else edges.set(k, { a: Math.min(t[e], t[(e + 1) % 3]), b: Math.max(t[e], t[(e + 1) % 3]), n: 1 });
        }
      });
      const boundary = new Uint8Array(nv);
      for (const r of edges.values()) if (r.n === 1) { boundary[r.a] = 1; boundary[r.b] = 1; }

      const Q = Array.from({ length: nv }, () => new Float64Array(10));
      tris.forEach(t => {
        if (!t) return;
        const n = vcross(vsub(verts[t[1]], verts[t[0]]), vsub(verts[t[2]], verts[t[0]]));
        const a2 = vlen(n); if (a2 < 1e-12) return;
        const p = [n[0] / a2, n[1] / a2, n[2] / a2, 0]; p[3] = -vdot(p, verts[t[0]]);
        const w = a2 / 2, q = [];
        for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) q.push(p[i] * p[j] * w);
        for (const v of t) { const Qv = Q[v]; for (let k = 0; k < 10; k++) Qv[k] += q[k]; }
      });
      const qCost = (Qs, v) => Qs[0] * v[0] * v[0] + 2 * Qs[1] * v[0] * v[1] + 2 * Qs[2] * v[0] * v[2] + 2 * Qs[3] * v[0]
        + Qs[4] * v[1] * v[1] + 2 * Qs[5] * v[1] * v[2] + 2 * Qs[6] * v[1]
        + Qs[7] * v[2] * v[2] + 2 * Qs[8] * v[2] + Qs[9];
      const neigh = v => {
        const s = new Set();
        for (const fi of vFaces[v]) { const t = tris[fi]; if (t) for (const u of t) if (u !== v) s.add(u); }
        return s;
      };
      const cands = [];
      for (const r of edges.values()) {
        if (r.n > 2) continue;
        if (boundary[r.a] && boundary[r.b]) continue;
        const Qs = new Float64Array(10);
        for (let k = 0; k < 10; k++) Qs[k] = Q[r.a][k] + Q[r.b][k];
        let pos;
        if (boundary[r.a]) pos = verts[r.a].slice();
        else if (boundary[r.b]) pos = verts[r.b].slice();
        else {
          pos = solveQ(Qs);
          const mid = [(verts[r.a][0] + verts[r.b][0]) / 2, (verts[r.a][1] + verts[r.b][1]) / 2, (verts[r.a][2] + verts[r.b][2]) / 2];
          if (!pos || dist3(pos, mid) > 3 * dist3(verts[r.a], verts[r.b]) + 1e-9) {
            pos = [verts[r.a], verts[r.b], mid].map(p => p.slice())
              .reduce((x, y) => qCost(Qs, y) < qCost(Qs, x) ? y : x);
          }
        }
        cands.push({ a: r.a, b: r.b, pos, cost: qCost(Qs, pos) });
      }
      cands.sort((x, y) => x.cost - y.cost);

      const locked = new Uint8Array(nv);
      let collapsed = 0;
      for (const c of cands) {
        if (alive <= target) break;
        if (locked[c.a] || locked[c.b]) continue;
        const na = neigh(c.a), nb = neigh(c.b);
        let common = 0; for (const u of na) if (nb.has(u)) common++;
        if (common !== edges.get(EK(c.a, c.b)).n) continue;
        let flip = false;
        for (const v of [c.a, c.b]) {
          for (const fi of vFaces[v]) {
            const t = tris[fi]; if (!t) continue;
            if (t.includes(c.a) && t.includes(c.b)) continue;
            const p = t.map(u => (u === c.a || u === c.b) ? c.pos : verts[u]);
            const n0 = vcross(vsub(verts[t[1]], verts[t[0]]), vsub(verts[t[2]], verts[t[0]]));
            const n1 = vcross(vsub(p[1], p[0]), vsub(p[2], p[0]));
            if (vdot(n0, n1) <= 1e-12) { flip = true; break; }
          }
          if (flip) break;
        }
        if (flip) continue;
        verts[c.a] = c.pos;
        for (const fi of vFaces[c.b]) {
          const t = tris[fi]; if (!t) continue;
          if (t.includes(c.a)) { tris[fi] = null; alive--; }
          else {
            for (let k = 0; k < 3; k++) if (t[k] === c.b) t[k] = c.a;
            vFaces[c.a].push(fi);
          }
        }
        collapsed++;
        locked[c.a] = 1; locked[c.b] = 1;
        for (const u of na) locked[u] = 1;
        for (const u of nb) locked[u] = 1;
      }
      if (!collapsed) break;
    }

    const map = new Map(), nverts = [], ntris = [], nbarvy = barvyIn ? [] : null;
    tris.forEach((t, fi) => {
      if (!t || t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) return;
      ntris.push(t.map(v => {
        if (!map.has(v)) { map.set(v, nverts.length); nverts.push(verts[v]); }
        return map.get(v);
      }));
      if (nbarvy) nbarvy.push(barvyIn[fi]);
    });
    const r = { verts: nverts, tris: ntris };
    if (nbarvy) r.barvy = nbarvy;
    return r;
  }

  /* ---------------- příprava sítě ---------------- */
  function prepMesh(verts, tris, name, barvy) {
    const lo = [1 / 0, 1 / 0, 1 / 0], hi = [-1 / 0, -1 / 0, -1 / 0];
    for (const v of verts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); }
    const size = vsub(hi, lo);
    return {
      verts, tris, name, barvy: barvy || null,
      center: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2],
      size, maxDim: Math.max(size[0], size[1], size[2]) || 1,
      radius: vlen(size) / 2 || 1,
    };
  }
  // načtený model: kopie, sjednocená orientace (bez zásahu do pořadí stěn a vrcholů)
  function normalizujModel(raw) {
    const r = { verts: raw.verts.map(v => v.slice(0, 3)), tris: raw.tris.map(t => t.slice()) };
    if (raw.barvy) r.barvy = raw.barvy.map(c => c.slice());
    if (raw.name) r.name = raw.name;
    r.otoceno = orientuj(r.verts, r.tris);
    return r;
  }

  /* ---------------- papír ---------------- */
  const FORMATY = { A3: [297, 420], A4: [210, 297], A5: [148, 210], Letter: [215.9, 279.4], Legal: [215.9, 355.6] };
  function papir(p) {
    p = p || {};
    const f = FORMATY[p.format] || FORMATY.A4;
    const nasirku = p.orient === 'L';
    const w = nasirku ? f[1] : f[0], h = nasirku ? f[0] : f[1];
    const okraj = Math.max(0, Math.min(40, p.okraj == null ? 10 : +p.okraj));
    return { format: FORMATY[p.format] ? p.format : 'A4', orient: nasirku ? 'L' : 'P', w, h, okraj, availW: w - 2 * okraj, availH: h - 2 * okraj };
  }
  // tloušťka papíru z gramáže (běžné kancelářské a kreslicí papíry ~1,25 µm na 1 g/m²)
  const tloustka = g => Math.round(g * 1.25) / 1000;
  function doporuceniPapiru(gramaz, velikost) {
    const dop = velikost < 50 ? [120, 160] : velikost <= 150 ? [160, 200] : [200, 250];
    const rady = [];
    let hodnoceni;
    if (gramaz < 120) hodnoceni = 'tenký papír – jen na zkoušku a malé modely, ohyby se snadno pomačkají';
    else if (gramaz <= 180) hodnoceni = 'běžný papír na papírové modely';
    else if (gramaz <= 250) hodnoceni = 'pevný papír – ohyby předem prorýhuj';
    else hodnoceni = 'karton – rýhování nutné, krátké hrany se lámou nepřesně';
    if (gramaz > 180) rady.push('rýhovat');
    if (gramaz < dop[0]) rady.push('silnější');
    if (gramaz > dop[1] + 50 && velikost < 80) rady.push('tenčí');
    return { tloustka: tloustka(gramaz), doporuceno: dop, hodnoceni, rady, rychovat: gramaz > 180 };
  }

  /* ---------------- 2D geometrie ---------------- */
  function placeThird(p3, q3, r3, p2, q2, opp2) {
    const L = dist2(p2, q2) || 1e-9;
    const ux = (q2[0] - p2[0]) / L, uy = (q2[1] - p2[1]) / L;
    const dpr = dist3(p3, r3), dqr = dist3(q3, r3);
    const x = (dpr * dpr - dqr * dqr + L * L) / (2 * L);
    const y = Math.sqrt(Math.max(0, dpr * dpr - x * x));
    const nx = -uy, ny = ux;
    const c1 = [p2[0] + ux * x + nx * y, p2[1] + uy * x + ny * y];
    const c2 = [p2[0] + ux * x - nx * y, p2[1] + uy * x - ny * y];
    if (!opp2) return c2;   // y < 0 → stěna proti směru hodinových ručiček na papíře (osa y dolů)
    const sOpp = cr2(p2, q2, opp2);
    return (cr2(p2, q2, c1) * sOpp <= 0) ? c1 : c2;
  }
  function segInt(p, q, r, s) {
    const d1 = cr2(r, s, p), d2 = cr2(r, s, q), d3 = cr2(p, q, r), d4 = cr2(p, q, s);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }
  function pointInTri(p, t) {
    const a = cr2(t[0], t[1], p), b = cr2(t[1], t[2], p), c = cr2(t[2], t[0], p);
    return (a > 0 && b > 0 && c > 0) || (a < 0 && b < 0 && c < 0);
  }
  function shrinkTri(t, k) {
    const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
    return t.map(p => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]);
  }
  function triBBox(t) {
    return [Math.min(t[0][0], t[1][0], t[2][0]), Math.min(t[0][1], t[1][1], t[2][1]),
      Math.max(t[0][0], t[1][0], t[2][0]), Math.max(t[0][1], t[1][1], t[2][1])];
  }
  const bbKolize = (a, b) => !(a[0] > b[2] || a[2] < b[0] || a[1] > b[3] || a[3] < b[1]);
  function trisOverlap(a, b) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
      if (segInt(a[i], a[(i + 1) % 3], b[j], b[(j + 1) % 3])) return true;
    return pointInTri(a[0], b) || pointInTri(b[0], a);
  }
  function makeHeap() {
    const a = [];
    return {
      push(w, x) {
        a.push([w, x]); let i = a.length - 1;
        while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
      },
      pop() {
        const top = a[0], last = a.pop();
        if (a.length) {
          a[0] = last; let i = 0;
          for (; ;) {
            const l = 2 * i + 1, r = l + 1; let s = i;
            if (l < a.length && a[l][0] < a[s][0]) s = l;
            if (r < a.length && a[r][0] < a[s][0]) s = r;
            if (s === i) break;[a[i], a[s]] = [a[s], a[i]]; i = s;
          }
        }
        return top[1];
      },
      get size() { return a.length; },
    };
  }
  function obal(body) {   // konvexní obal (monotónní řetězec)
    const p = body.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (p.length < 3) return p;
    const lo = [], hi = [];
    for (const q of p) { while (lo.length >= 2 && cr2(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length >= 2 && cr2(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
    lo.pop(); hi.pop();
    return lo.concat(hi);
  }
  const otoc = (p, u) => { const c = Math.cos(u * Math.PI / 180), s = Math.sin(u * Math.PI / 180); return [c * p[0] - s * p[1], s * p[0] + c * p[1]]; };
  function bboxBodu(body) {
    let x0 = 1 / 0, y0 = 1 / 0, x1 = -1 / 0, y1 = -1 / 0;
    for (const p of body) { if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1]; }
    return [x0, y0, x1, y1];
  }
  // natočení s nejmenším obdélníkem kolem dílu (delší strana vodorovně)
  function nejlepsiUhel(hull) {
    if (hull.length < 3) return 0;
    const uhly = new Set();
    if (hull.length <= 160) {
      for (let i = 0; i < hull.length; i++) {
        const a = hull[i], b = hull[(i + 1) % hull.length];
        let u = -Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
        u = ((u % 90) + 90) % 90; uhly.add(Math.round(u * 100) / 100);
      }
    } else for (let u = 0; u < 90; u += 1) uhly.add(u);
    let best = 0, bestA = 1 / 0;
    for (const u of uhly) {
      const bb = bboxBodu(hull.map(p => otoc(p, u)));
      const A = (bb[2] - bb[0]) * (bb[3] - bb[1]);
      if (A < bestA - 1e-6) { bestA = A; best = u; }
    }
    const bb = bboxBodu(hull.map(p => otoc(p, best)));
    if (bb[3] - bb[1] > bb[2] - bb[0]) best += 90;   // delší strana vodorovně
    return best % 360;
  }

  /* ---------------- topologie a rozvinutí ---------------- */
  function topologie(mesh, f) {
    const V = mesh.verts.map(v => [v[0] * f, v[1] * f, v[2] * f]);
    const T = mesh.tris;
    const edgeMap = new Map();
    T.forEach((t, fi) => {
      for (let e = 0; e < 3; e++) {
        const k = EK(t[e], t[(e + 1) % 3]);
        if (!edgeMap.has(k)) edgeMap.set(k, []);
        edgeMap.get(k).push({ f: fi, i: t[e], j: t[(e + 1) % 3] });
      }
    });
    const normals = T.map(t => vnorm(vcross(vsub(V[t[1]], V[t[0]]), vsub(V[t[2]], V[t[0]]))));
    const cents3 = T.map(t => [(V[t[0]][0] + V[t[1]][0] + V[t[2]][0]) / 3, (V[t[0]][1] + V[t[1]][1] + V[t[2]][1]) / 3, (V[t[0]][2] + V[t[1]][2] + V[t[2]][2]) / 3]);
    const dihed = new Map();
    for (const [k, list] of edgeMap)
      dihed.set(k, list.length === 2
        ? Math.acos(Math.max(-1, Math.min(1, vdot(normals[list[0].f], normals[list[1].f]))))
        : Math.PI);
    return { V, T, edgeMap, normals, cents3, dihed };
  }

  // Automatické rozvinutí: prioritní růst dílů přes nejplošší hrany s kontrolou
  // překryvů a velikosti stránky. Vrací stav, na který se pak aplikují ruční úpravy.
  function rozvin(mesh, opt) {
    const f = opt.velikost / mesh.maxDim;
    const topo = topologie(mesh, f);
    const { V, T, edgeMap, dihed } = topo;
    const pairAngs = [...edgeMap.values()].filter(l => l.length === 2)
      .map(l => dihed.get(EK(l[0].i, l[0].j))).sort((a, b) => a - b);
    const curved = pairAngs.length > 0 && pairAngs[pairAngs.length >> 1] < 0.52;
    const capH = curved ? 55 : Infinity;
    const P = papir(opt.papir);
    const rez = 2 * ((opt.chlopne ? opt.chlopenH : 0) + 3);
    const limW = Math.max(20, P.availW - rez), limH = Math.max(20, P.availH - rez);

    const pts2 = new Array(T.length).fill(null);
    const ostrov = new Int32Array(T.length).fill(-1);
    const rodic = new Array(T.length).fill(null);
    let dalsiId = 0;

    for (let seed = 0; seed < T.length; seed++) {
      if (pts2[seed]) continue;
      const id = dalsiId++;
      const shrunk = [], bboxes = [];
      let ib = null;
      const heap = makeHeap();
      heap.push(0, { f: seed, via: null });
      while (heap.size) {
        const { f: fi, via } = heap.pop();
        if (pts2[fi]) continue;
        const t = T[fi]; let p2;
        if (!via) {
          const L = dist3(V[t[0]], V[t[1]]);
          const a = [0, 0], b = [L, 0];
          p2 = [a, b, placeThird(V[t[0]], V[t[1]], V[t[2]], a, b, null)];
        } else {
          const r = t.find(v => v !== via.p && v !== via.q);
          const r2 = placeThird(V[via.p], V[via.q], V[r], via.p2, via.q2, via.opp2);
          p2 = t.map(v => v === via.p ? via.p2 : (v === via.q ? via.q2 : r2));
        }
        const rawBB = triBBox(p2);
        if (via) {
          const s = shrinkTri(p2, 0.995), bb = triBBox(s);
          let hit = false;
          for (let k = 0; k < shrunk.length && !hit; k++) {
            if (!bbKolize(bb, bboxes[k])) continue;
            hit = trisOverlap(s, shrunk[k]);
          }
          if (!hit && ib) {
            const w = Math.max(ib[2], rawBB[2]) - Math.min(ib[0], rawBB[0]);
            const h = Math.max(ib[3], rawBB[3]) - Math.min(ib[1], rawBB[1]);
            // díl se musí vejít na stránku; oblé modely rostou do pásů
            const vejde = w <= limW && h <= limH;
            if (!vejde || (Math.min(w, h) > capH && dihed.get(EK(via.p, via.q)) > 0.01)) hit = true;
          }
          if (hit) continue;
        }
        ib = ib ? [Math.min(ib[0], rawBB[0]), Math.min(ib[1], rawBB[1]), Math.max(ib[2], rawBB[2]), Math.max(ib[3], rawBB[3])] : rawBB.slice();
        pts2[fi] = p2; ostrov[fi] = id;
        rodic[fi] = via ? { f: via.from, e: EK(via.p, via.q) } : null;
        shrunk.push(shrinkTri(p2, 0.995)); bboxes.push(triBBox(shrunk[shrunk.length - 1]));
        for (let e = 0; e < 3; e++) {
          const i = t[e], j = t[(e + 1) % 3];
          for (const nb of edgeMap.get(EK(i, j))) {
            if (nb.f === fi || pts2[nb.f]) continue;
            const oppIdx = t.findIndex(v => v !== i && v !== j);
            const p = p2[e], q = p2[(e + 1) % 3];
            const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
            let w = 2 * dihed.get(EK(i, j));
            if (curved && ib) {
              const cx = (ib[0] + ib[2]) / 2, cy = (ib[1] + ib[3]) / 2;
              const horiz = (ib[2] - ib[0]) >= (ib[3] - ib[1]);
              const off = horiz ? Math.abs(my - cy) : Math.abs(mx - cx);
              const along = horiz ? Math.abs(mx - cx) : Math.abs(my - cy);
              w += off / 12 + along / 150;
            } else w += Math.abs(my) / 25 + Math.abs(mx) / 150;
            heap.push(w, { f: nb.f, via: { p: i, q: j, p2: p, q2: q, opp2: p2[oppIdx], from: fi } });
          }
        }
      }
    }
    return Object.assign(topo, { f, pts2, ostrov, rodic, dalsiId, sterbiny: new Set(), curved });
  }
  function klonujStav(st) {
    return Object.assign({}, st, {
      pts2: st.pts2.map(p => p && p.map(q => q.slice())),
      ostrov: Int32Array.from(st.ostrov),
      rodic: st.rodic.map(r => r && { f: r.f, e: r.e }),
      sterbiny: new Set(st.sterbiny),
    });
  }
  const bodHrany = (st, fi, v) => st.pts2[fi][st.T[fi].indexOf(v)];
  function souhlasi(st, e) {   // obě stěny hrany leží na střihu u sebe
    const l = st.edgeMap.get(e);
    if (!l || l.length !== 2) return false;
    const [r1, r2] = l;
    if (st.ostrov[r1.f] !== st.ostrov[r2.f]) return false;
    const a1 = bodHrany(st, r1.f, r1.i), b1 = bodHrany(st, r1.f, r1.j);
    const a2 = bodHrany(st, r2.f, r1.i), b2 = bodHrany(st, r2.f, r1.j);
    return dist2(a1, a2) < 0.05 && dist2(b1, b2) < 0.05;
  }
  // typ hrany: 'ohyb' (uvnitř dílu), 'spoj' (dvě stěny v různých místech střihu), 'okraj' (1 stěna / ne-manifold)
  function typHrany(st, e) {
    const l = st.edgeMap.get(e);
    if (!l) return null;
    if (l.length !== 2) return 'okraj';
    return (souhlasi(st, e) && !st.sterbiny.has(e)) ? 'ohyb' : 'spoj';
  }

  // ✂ rozpojit hranu: ohyb → spoj (díl se rozdělí, nebo vznikne zářez)
  function upravRez(st, e) {
    const l = st.edgeMap.get(e);
    if (!l || l.length !== 2) return { ok: false, duvod: 'okraj' };
    if (typHrany(st, e) !== 'ohyb') return { ok: false, duvod: 'uz-spoj' };
    const [r1, r2] = l;
    let dite = -1;
    if (st.rodic[r1.f] && st.rodic[r1.f].e === e && st.rodic[r1.f].f === r2.f) dite = r1.f;
    else if (st.rodic[r2.f] && st.rodic[r2.f].e === e && st.rodic[r2.f].f === r1.f) dite = r2.f;
    if (dite < 0) { st.sterbiny.add(e); return { ok: true, zarez: true }; }
    // podstrom dítěte se stane novým dílem
    const id = st.ostrov[dite], deti = new Map();
    st.ostrov.forEach((o, fi) => { if (o === id && st.rodic[fi]) { const p = st.rodic[fi].f; (deti.get(p) || deti.set(p, []).get(p)).push(fi); } });
    const nove = st.dalsiId++, fronta = [dite];
    while (fronta.length) { const fi = fronta.pop(); st.ostrov[fi] = nove; for (const c of deti.get(fi) || []) fronta.push(c); }
    st.rodic[dite] = null;
    // zářezy, které rozdělením přestaly být uvnitř jednoho dílu, zrušit
    for (const z of [...st.sterbiny]) { const q = st.edgeMap.get(z); if (st.ostrov[q[0].f] !== st.ostrov[q[1].f]) st.sterbiny.delete(z); }
    return { ok: true };
  }
  // 🔗 spojit hranu: spoj → ohyb (druhý díl se přiloží, pokud se nepřekryje)
  function upravSpoj(st, e) {
    const l = st.edgeMap.get(e);
    if (!l || l.length !== 2) return { ok: false, duvod: 'okraj' };
    if (st.sterbiny.has(e)) {
      if (!souhlasi(st, e)) return { ok: false, duvod: 'sam-se-sebou' };
      st.sterbiny.delete(e); return { ok: true };
    }
    const [r1, r2] = l;
    const A = st.ostrov[r1.f], B = st.ostrov[r2.f];
    if (A === B) return { ok: false, duvod: souhlasi(st, e) ? 'uz-ohyb' : 'sam-se-sebou' };
    // přiložit menší díl k většímu
    const pocet = id => { let n = 0; for (const o of st.ostrov) if (o === id) n++; return n; };
    let fA = r1.f, fB = r2.f, idA = A, idB = B;
    if (pocet(B) > pocet(A)) { fA = r2.f; fB = r1.f; idA = B; idB = A; }
    const i = r1.i, j = r1.j;
    const a1 = bodHrany(st, fA, i), b1 = bodHrany(st, fA, j), a2 = bodHrany(st, fB, i), b2 = bodHrany(st, fB, j);
    const u = Math.atan2(b1[1] - a1[1], b1[0] - a1[0]) - Math.atan2(b2[1] - a2[1], b2[0] - a2[0]);
    const c = Math.cos(u), s = Math.sin(u);
    const tr = p => { const x = p[0] - a2[0], y = p[1] - a2[1]; return [a1[0] + c * x - s * y, a1[1] + s * x + c * y]; };
    const tretiA = st.pts2[fA][st.T[fA].findIndex(v => v !== i && v !== j)];
    const tretiB = tr(st.pts2[fB][st.T[fB].findIndex(v => v !== i && v !== j)]);
    if (cr2(a1, b1, tretiA) * cr2(a1, b1, tretiB) > 0) return { ok: false, duvod: 'orientace' };
    const facesA = [], facesB = [];
    st.ostrov.forEach((o, fi) => { if (o === idA) facesA.push(fi); else if (o === idB) facesB.push(fi); });
    const novaB = new Map(facesB.map(fi => [fi, st.pts2[fi].map(tr)]));
    const sA = facesA.map(fi => { const t = shrinkTri(st.pts2[fi], 0.995); return [t, triBBox(t)]; });
    for (const fi of facesB) {
      const t = shrinkTri(novaB.get(fi), 0.995), bb = triBBox(t);
      for (const [q, qb] of sA) if (bbKolize(bb, qb) && trisOverlap(t, q)) return { ok: false, duvod: 'prekryv' };
    }
    // přepojit strom B tak, aby kořenem byla fB, a zavěsit ho na fA
    const cesta = [fB];
    while (st.rodic[cesta[cesta.length - 1]]) cesta.push(st.rodic[cesta[cesta.length - 1]].f);
    const stare = cesta.map(x => st.rodic[x]);
    for (let k = 1; k < cesta.length; k++) st.rodic[cesta[k]] = { f: cesta[k - 1], e: stare[k - 1].e };
    st.rodic[fB] = { f: fA, e };
    for (const fi of facesB) { st.pts2[fi] = novaB.get(fi); st.ostrov[fi] = idA; }
    return { ok: true };
  }

  /* ---------------- chlopně ---------------- */
  // obrys chlopně nad hranou a→b, směr n (jednotkový, ven z dílu); obal = lichoběžník pro kontrolu kolizí
  function tvarChlopne(a, b, n, h, opt) {
    const L = dist2(a, b) || 1e-9;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    const hh = Math.min(h, L * 0.45);
    const uhel = Math.max(20, Math.min(85, opt.chlopenUhel || 45)) * Math.PI / 180;
    const ins = Math.min(hh / Math.tan(uhel), L * 0.45);
    const P = (s, v) => [a[0] + ux * s + n[0] * v, a[1] + uy * s + n[1] * v];
    const p1 = P(ins, hh), p2 = P(L - ins, hh);
    const obalP = [a, p1, p2, b];
    let poly = obalP;
    const tvar = opt.chlopenTvar || 'lichobeznik';
    if (tvar === 'zaoblena') {
      // zaoblené horní rohy (kvadratická Bézierova křivka v rohu)
      const r = Math.min(hh * 0.7, (L - 2 * ins) / 2, Math.hypot(ins, hh) * 0.6);
      const k = 6, out = [a];
      const roh = (pred, roh, za) => {
        const d1 = dist2(pred, roh), d2 = dist2(roh, za);
        const s = [roh[0] + (pred[0] - roh[0]) * Math.min(1, r / d1), roh[1] + (pred[1] - roh[1]) * Math.min(1, r / d1)];
        const e = [roh[0] + (za[0] - roh[0]) * Math.min(1, r / d2), roh[1] + (za[1] - roh[1]) * Math.min(1, r / d2)];
        for (let i = 0; i <= k; i++) {
          const t = i / k, m = 1 - t;
          out.push([m * m * s[0] + 2 * m * t * roh[0] + t * t * e[0], m * m * s[1] + 2 * m * t * roh[1] + t * t * e[1]]);
        }
      };
      roh(a, p1, p2); roh(p1, p2, b); out.push(b);
      poly = out;
    } else if (tvar === 'zubata') {
      // zubatý horní okraj – zuby po ~3 mm, hodí se na oblé spoje
      const delka = L - 2 * ins, nz = Math.max(1, Math.round(delka / 3));
      const out = [a, p1];
      for (let i = 0; i < nz; i++) {
        const s0 = ins + delka * i / nz, s1 = ins + delka * (i + 1) / nz;
        out.push(P(s0 + (s1 - s0) * 0.25, hh * 0.45), P(s0 + (s1 - s0) * 0.75, hh * 0.45), P(s1, hh));
      }
      out[out.length - 1] = p2; out.push(b);
      poly = out;
    }
    return { poly, obal: obalP };
  }

  /* ---------------- sestavení střihu ---------------- */
  // Hlavní funkce: rozvinutí + ruční úpravy + kreslicí prvky dílů.
  // upravy = { ops: [{op:'rez'|'spoj', e:'i_j'}], chlopne: {e: 0|1|-1} }
  function sestav(mesh, opt, upravy, zaklad) {
    opt = vychozi(opt);
    const st = zaklad ? klonujStav(zaklad) : rozvin(mesh, opt);
    const hlaseni = [];
    for (const op of (upravy && upravy.ops) || []) {
      const r = op.op === 'rez' ? upravRez(st, op.e) : op.op === 'spoj' ? upravSpoj(st, op.e) : { ok: false, duvod: 'nezname' };
      if (!r.ok) hlaseni.push({ op: op.op, e: op.e, duvod: r.duvod });
    }
    return kresba(mesh, st, opt, (upravy && upravy.chlopne) || {}, hlaseni);
  }
  function vychozi(o) {
    o = Object.assign({
      velikost: 80, chlopne: true, chlopenH: 7, chlopenTvar: 'lichobeznik', chlopenUhel: 45, chlopenStrana: 'auto',
      cisla: true, cile: true, cislaChlopni: true, poradi: true, prahPlochy: 0.5, uhlyOhybu: false, ohybCary: 'plne', otacet: true, vypln: 'zadna',
      papir: { format: 'A4', orient: 'P', okraj: 10 },
    }, o || {});
    o.papir = papir(o.papir);
    return o;
  }

  function kresba(mesh, st, opt, chlopneRucne, hlaseni) {
    const { T, edgeMap, normals, cents3, dihed, V } = st;
    // díly očíslované podle nejmenší stěny (= pořadí semínek automatu)
    const mapa = new Map();
    st.ostrov.forEach((o, fi) => { if (!mapa.has(o)) mapa.set(o, []); mapa.get(o).push(fi); });
    const ids = [...mapa.keys()].sort((a, b) => mapa.get(a)[0] - mapa.get(b)[0]);
    const indexId = new Map(ids.map((id, i) => [id, i]));
    const faceIsl = new Int32Array(T.length);
    st.ostrov.forEach((o, fi) => { faceIsl[fi] = indexId.get(o); });
    const islands = ids.map((id, i) => ({
      idx: i, klic: mapa.get(id)[0], faces: mapa.get(id),
      draw: { plochy: [], cuts: [], folds: [], tabs: [], labels: [], uhly: [], pts: [] },
      occ: [], occBB: [],
    }));
    for (const isl of islands) for (const fi of isl.faces) {
      const s = shrinkTri(st.pts2[fi], 0.995); isl.occ.push(s); isl.occBB.push(triBBox(s));
      isl.draw.plochy.push({ f: fi, pts: st.pts2[fi] });
      isl.draw.pts.push(...st.pts2[fi]);
    }
    const pos2 = rec => [bodHrany(st, rec.f, rec.i), bodHrany(st, rec.f, rec.j)];
    const cent2 = fi => { const p = st.pts2[fi]; return [(p[0][0] + p[1][0] + p[2][0]) / 3, (p[0][1] + p[1][1] + p[2][1]) / 3]; };
    const ven = (rec) => {   // jednotková normála hrany směrem od stěny
      const [a, b] = pos2(rec), c = cent2(rec.f);
      const L = dist2(a, b) || 1e-9;
      let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
      if ((c[0] - a[0]) * nx + (c[1] - a[1]) * ny > 0) { nx = -nx; ny = -ny; }
      return [nx, ny];
    };
    const tabTris = o => [[o[0], o[1], o[2]], [o[0], o[2], o[3]]];
    const tabFree = (isl, obalP) => {
      for (const tr of tabTris(obalP)) {
        const s = shrinkTri(tr, 0.97), bb = triBBox(s);
        for (let k = 0; k < isl.occ.length; k++) if (bbKolize(bb, isl.occBB[k]) && trisOverlap(s, isl.occ[k])) return false;
      }
      return true;
    };
    let edgeNum = 0;
    const joins = [], hrany = new Map();
    const prah = Math.max(0, +opt.prahPlochy || 0) * Math.PI / 180;
    let kolizeChlopni = 0;

    for (const [e, list] of edgeMap) {
      if (list.length === 2) {
        const [r1, r2] = list;
        const i1 = faceIsl[r1.f], i2 = faceIsl[r2.f];
        const [a1, b1] = pos2(r1), [a2, b2] = pos2(r2);
        if (typHrany(st, e) === 'ohyb') {
          const ang = dihed.get(e);
          const convex = vdot(normals[r1.f], vsub(cents3[r2.f], cents3[r1.f])) < 0;
          const typ = convex ? 'hora' : 'udoli';
          hrany.set(e, { typ: 'ohyb', ostrov: i1, uhel: ang * 180 / Math.PI, druh: typ, ploche: ang <= prah });
          if (ang <= prah) continue;
          islands[i1].draw.folds.push({ a: a1, b: b1, type: typ, e, uhel: ang * 180 / Math.PI });
          if (opt.uhlyOhybu) {
            const c = cent2(r1.f), mx = (a1[0] + b1[0]) / 2, my = (a1[1] + b1[1]) / 2, d = Math.hypot(c[0] - mx, c[1] - my) || 1;
            const fs = Math.min(1.8, Math.max(1.1, dist2(a1, b1) * 0.25));
            islands[i1].draw.uhly.push({ x: mx + (c[0] - mx) / d * fs * 0.8, y: my + (c[1] - my) / d * fs * 0.8, text: Math.round(ang * 180 / Math.PI) + '°', fs, typ });
          }
          continue;
        }
        edgeNum++;
        const recs = [r1, r2], isls = [i1, i2];
        // výběr strany chlopně
        let poradi;
        const rucne = Object.prototype.hasOwnProperty.call(chlopneRucne, e) ? chlopneRucne[e] : null;
        if (rucne === 0 || rucne === 1) poradi = [rucne];
        else if (opt.chlopenStrana === 'stridat') poradi = edgeNum % 2 ? [0, 1] : [1, 0];
        else if (opt.chlopenStrana === 'mensi' || opt.chlopenStrana === 'vetsi') {
          const m = islands[i1].faces.length <= islands[i2].faces.length ? 0 : 1;
          poradi = opt.chlopenStrana === 'mensi' ? [m, 1 - m] : [1 - m, m];
        } else poradi = [0, 1];
        let chosen = null;
        const L = dist2(a1, b1);
        if (opt.chlopne && rucne !== -1 && L >= 1.5) {
          outer: for (const h of [opt.chlopenH, opt.chlopenH * 0.5]) {
            for (const s of poradi) {
              const [a, b] = pos2(recs[s]);
              const t = tvarChlopne(a, b, ven(recs[s]), h, opt);
              if (tabFree(islands[isls[s]], t.obal)) { chosen = { s, t }; break outer; }
            }
          }
          if (!chosen && (rucne === 0 || rucne === 1)) {   // ručně zvolená strana i za cenu kolize
            const [a, b] = pos2(recs[rucne]);
            chosen = { s: rucne, t: tvarChlopne(a, b, ven(recs[rucne]), opt.chlopenH * 0.5, opt), kolize: true };
            kolizeChlopni++;
          }
          if (chosen) {
            const isl = islands[isls[chosen.s]];
            for (const tr of tabTris(chosen.t.obal)) { const s = shrinkTri(tr, 0.97); isl.occ.push(s); isl.occBB.push(triBBox(s)); }
          }
        }
        const join = {
          num: edgeNum, e, vi: r1.i, vj: r1.j, tab: chosen ? chosen.s : -1, rucne,
          delka: L, sides: [{ isl: i1, f: r1.f, a: a1, b: b1 }, { isl: i2, f: r2.f, a: a2, b: b2 }],
        };
        joins.push(join);
        hrany.set(e, { typ: 'spoj', spoj: edgeNum, ostrovy: [i1, i2] });
        for (let s = 0; s < 2; s++) {
          const rec = recs[s], isl = islands[isls[s]], [a, b] = pos2(rec), c = cent2(rec.f);
          if (chosen && chosen.s === s) {
            isl.draw.tabs.push({ poly: chosen.t.poly, join: edgeNum, e, kolize: !!chosen.kolize });
            isl.draw.folds.push({ a, b, type: 'hora', e, chlopen: true });
            isl.draw.pts.push(...chosen.t.poly);
          } else {
            isl.draw.cuts.push({ a, b, e, join: edgeNum });
          }
          if (opt.cisla) {
            const Ls = dist2(a, b);
            const fsz = Math.min(2.4, Math.max(1.3, Ls * 0.4));
            const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
            const d = Math.hypot(c[0] - mx, c[1] - my) || 1;
            const off = fsz * 0.9;
            const lx = mx + (c[0] - mx) / d * off, ly = my + (c[1] - my) / d * off;
            const cil = isls[1 - s];
            const cilTxt = (opt.cile && cil !== isl.idx) ? '→' + (cil + 1) : '';
            const lb = { x: lx, y: ly, cil: cilTxt, fs: fsz, join: edgeNum };
            if (opt.cislaChlopni && chosen && chosen.s === s) {   // číslo na chlopeň (po slepení zmizí), když se tam vejde
              const o = chosen.t.obal, zub = opt.chlopenTvar === 'zubata', n = ven(rec);
              const hh = Math.abs((o[1][0] - a[0]) * n[0] + (o[1][1] - a[1]) * n[1]) * (zub ? 0.45 : 1);
              const L0 = dist2(a, b), L1 = dist2(o[1], o[2]), delka = String(edgeMap.size).length + cilTxt.length;   // číslo se ještě přečísluje – počítat s nejdelším
              const plna = zub ? hh / 0.45 : hh;   // výška lichoběžníku (zuby začínají ve 45 %)
              for (let f2 = 2.4; f2 >= 1.2; f2 -= 0.1) {
                const v = Math.max(hh * 0.45, f2 * 0.45), horni = v + f2 * 0.4;
                if (horni > hh || 0.6 * delka * f2 > L0 + (L1 - L0) * horni / plna) continue;
                Object.assign(lb, { x: mx + n[0] * v, y: my + n[1] * v, fs: f2, osa: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI });
                break;
              }
            }
            isl.draw.labels.push(lb);
          }
        }
      } else {
        hrany.set(e, { typ: 'okraj' });
        for (const rec of list) {
          const [a, b] = pos2(rec);
          islands[faceIsl[rec.f]].draw.cuts.push({ a, b, e });
        }
      }
    }

    // čísla spojů podle pořadí lepení: 1, 2, 3… se lepí za sebou
    const kroky = buildGuide({ islands, joins }), nova = new Map();
    for (const k of kroky) for (const c of k.nums.concat(k.intra)) if (!nova.has(c)) nova.set(c, nova.size + 1);
    for (const j of joins) j.num = nova.get(j.num);
    joins.sort((a, b) => a.num - b.num);
    for (const h of hrany.values()) if (h.typ === 'spoj') h.spoj = nova.get(h.spoj);
    for (const isl of islands) {
      for (const t of isl.draw.tabs) t.join = nova.get(t.join);
      for (const c of isl.draw.cuts) if (c.join != null) c.join = nova.get(c.join);
      for (const l of isl.draw.labels) { l.join = nova.get(l.join); l.text = l.join + l.cil; }
    }
    kroky.forEach((k, i) => { islands[k.isl].krok = i + 1; });

    // obal, natočení a meze dílů
    let plocha3D = 0, plocha2D = 0;
    T.forEach((t, fi) => { plocha3D += plocha3(V[t[0]], V[t[1]], V[t[2]]); plocha2D += plocha2(st.pts2[fi]); });
    for (const isl of islands) {
      isl.hull = obal(isl.draw.pts);
      isl.autoU = opt.otacet ? nejlepsiUhel(isl.hull) : 0;
      delete isl.occ; delete isl.occBB;
    }
    let delkaRezu = 0, ohybu = 0;
    for (const isl of islands) {
      for (const c of isl.draw.cuts) delkaRezu += dist2(c.a, c.b);
      for (const t of isl.draw.tabs) for (let k = 0; k + 1 < t.poly.length; k++) delkaRezu += dist2(t.poly[k], t.poly[k + 1]);
      ohybu += isl.draw.folds.length;
    }
    return {
      islands, joins, hrany, faceIsl, strom: st.rodic, pts2: st.pts2, V, T, normals, hlaseni,
      kroky: kroky.map(k => Object.assign(k, { nums: k.nums.map(c => nova.get(c)).sort((a, b) => a - b), intra: k.intra.map(c => nova.get(c)).sort((a, b) => a - b) })),
      opt, name: mesh.name, sizeMM: opt.velikost, barvy: mesh.barvy || null,
      stats: {
        tris: T.length, islands: islands.length, cutEdges: edgeNum, plocha3D, plocha2D,
        delkaRezu, ohybu, kolizeChlopni,
      },
    };
  }

  /* ---------------- rozmístění na stránky ---------------- */
  const MEZERA = 4, POPISEK = 4;   // mm mezi díly, pruh na „díl N“ nad dílem
  // rotovaný obdélník dílu (s pruhem na popisek)
  function obdelnik(isl, u) {
    const bb = bboxBodu(isl.hull.map(p => otoc(p, u)));
    return { bb, w: bb[2] - bb[0], h: bb[3] - bb[1] + POPISEK };
  }
  // umístění = { [klic dílu]: { s: strana, x, y, u } } – p' = R(u)·p + (x, y)
  function rozmisti(vysl, umisteni) {
    const P = vysl.opt.papir, M = P.okraj;
    umisteni = umisteni || {};
    const pages = [];
    const nova = () => { const p = { placed: [], obsazeno: [] }; pages.push(p); return p; };
    const oversized = [];
    // ruční umístění
    const auto = [];
    for (const isl of vysl.islands) {
      const r = umisteni[isl.klic];
      if (r && r.s >= 0 && isFinite(r.x) && isFinite(r.y)) {
        while (pages.length <= r.s) nova();
        const u = isFinite(r.u) ? r.u : isl.autoU;
        const o = obdelnik(isl, u);
        pages[r.s].placed.push({ isl, tx: r.x, ty: r.y, u, rucne: true });
        pages[r.s].obsazeno.push([r.x + o.bb[0], r.y + o.bb[1] - POPISEK, r.x + o.bb[2], r.y + o.bb[3]]);
      } else auto.push(isl);
    }
    // automatika: od nejvyšších, levý horní roh na kandidátních bodech
    const polozky = auto.map(isl => {
      let u = isl.autoU, o = obdelnik(isl, u);
      if (o.w > P.availW + 1e-6 || o.h > P.availH + 1e-6) {
        for (const u2 of [u + 90, 0, 90]) {   // natočení s nejmenším obdélníkem se nevejde → zkusit jiná
          const o2 = obdelnik(isl, u2);
          if (o2.w <= P.availW + 1e-6 && o2.h <= P.availH + 1e-6) { u = u2 % 360; o = o2; break; }
        }
      }
      return { isl, u, o };
    }).sort((a, b) => b.o.h - a.o.h || b.o.w - a.o.w || a.isl.idx - b.isl.idx);
    const vejde = (str, x, y, w, h) => {
      if (x + w > M + P.availW + 1e-6 || y + h > M + P.availH + 1e-6) return false;
      for (const r of str.obsazeno) if (!(x + w + MEZERA <= r[0] + 1e-9 || r[2] + MEZERA <= x + 1e-9 || y + h + MEZERA <= r[1] + 1e-9 || r[3] + MEZERA <= y + 1e-9)) return false;
      return true;
    };
    const najdiMisto = (str, w, h) => {
      const kand = [[M, M]];
      for (const r of str.obsazeno) kand.push([r[2] + MEZERA, r[1]], [r[0], r[3] + MEZERA], [M, r[3] + MEZERA], [r[2] + MEZERA, M]);
      kand.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
      for (const [x, y] of kand) if (x >= M - 1e-9 && y >= M - 1e-9 && vejde(str, x, y, w, h)) return [x, y];
      return null;
    };
    for (const { isl, u, o } of polozky) {
      const velky = o.w > P.availW + 1e-6 || o.h > P.availH + 1e-6;
      if (velky) oversized.push(isl.idx);
      let str = null, misto = null;
      if (!velky) for (const p of pages) { misto = najdiMisto(p, o.w, o.h); if (misto) { str = p; break; } }
      if (!str) { str = nova(); misto = [M, M]; }
      const [x, y] = misto;
      str.placed.push({ isl, tx: x - o.bb[0], ty: y + POPISEK - o.bb[1], u });
      str.obsazeno.push([x, y, x + o.w, y + o.h]);
    }
    if (!pages.length) nova();
    // druhý pokus: společné rozložení (ARCHY) s díly naležato i nastojato – použije se, jen když ušetří arch
    if (ARCHY && auto.length === vysl.islands.length && !oversized.length && pages.length > 1) {
      for (const lez of [false, true]) {
        const pol = auto.map(isl => {
          const v = [isl.autoU, isl.autoU + 90].map(u => ({ isl, u: u % 360, o: obdelnik(isl, u) })).filter(q => q.o.w <= P.availW + 1e-6 && q.o.h <= P.availH + 1e-6);
          return vysl.opt.otacet && v.length > 1 && (v[0].o.w >= v[0].o.h) !== lez ? v[1] : v[0];
        });
        if (pol.some(q => !q)) continue;
        const r = ARCHY.rozloz(pol.map(q => ({ w: q.o.w, h: q.o.h })), { w: P.w, h: P.h, okraj: M, mezera: MEZERA, otacet: false });
        if (r.nevejde.length || r.archy.length >= pages.length) continue;
        pages.length = 0;
        for (const a of r.archy) pages.push({ placed: a.map(d => { const q = pol[d.i]; return { isl: q.isl, tx: d.x - q.o.bb[0], ty: d.y + POPISEK - q.o.bb[1], u: q.u }; }) });
      }
    }
    for (const p of pages) { p.placed.sort((a, b) => a.isl.idx - b.isl.idx); delete p.obsazeno; }
    pages.oversized = oversized.sort((a, b) => a - b);
    pages.papir = P;
    return pages;
  }
  // transformace dílu na stránku
  function transformace(pl) {
    const c = Math.cos(pl.u * Math.PI / 180), s = Math.sin(pl.u * Math.PI / 180);
    return p => [c * p[0] - s * p[1] + pl.tx, s * p[0] + c * p[1] + pl.ty];
  }
  // poloha popisku „díl N“ (nad dílem, vlevo)
  function popisekDilu(pl) {
    const bb = bboxBodu(pl.isl.hull.map(transformace(pl)));
    return { x: bb[0], y: bb[1] - 1, bb };
  }

  /* ---------------- postup slepování ---------------- */
  function buildGuide(unf) {
    const n = unf.islands.length;
    const intra = Array.from({ length: n }, () => []);
    const between = new Map();
    for (const j of unf.joins) {
      const A = j.sides[0].isl, B = j.sides[1].isl;
      if (A === B) intra[A].push(j.num);
      else {
        const k = Math.min(A, B) + '_' + Math.max(A, B);
        if (!between.has(k)) between.set(k, { a: Math.min(A, B), b: Math.max(A, B), nums: [] });
        between.get(k).nums.push(j.num);
      }
    }
    const adj = Array.from({ length: n }, () => []);
    for (const r of between.values()) {
      adj[r.a].push({ to: r.b, nums: r.nums });
      adj[r.b].push({ to: r.a, nums: r.nums });
    }
    const done = new Uint8Array(n), steps = [];
    let remaining = n;
    while (remaining > 0) {
      let seed = -1;
      for (let i = 0; i < n; i++)
        if (!done[i] && (seed < 0 || unf.islands[i].faces.length > unf.islands[seed].faces.length)) seed = i;
      done[seed] = 1; remaining--;
      steps.push({ isl: seed, attach: null, nums: [], intra: intra[seed].sort((a, b) => a - b) });
      for (; ;) {
        let best = -1, bestNums = null, bestFrom = -1;
        for (let i = 0; i < n; i++) {
          if (done[i]) continue;
          let nums = [], from = -1;
          for (const e of adj[i]) if (done[e.to]) { nums = nums.concat(e.nums); if (from < 0) from = e.to; }
          if (nums.length && (best < 0 || nums.length > bestNums.length)) { best = i; bestNums = nums; bestFrom = from; }
        }
        if (best < 0) break;
        done[best] = 1; remaining--;
        steps.push({ isl: best, attach: bestFrom, nums: bestNums.sort((a, b) => a - b), intra: intra[best].sort((a, b) => a - b) });
      }
    }
    return steps;
  }

  /* ---------------- 3D složení (animace rozložení) ---------------- */
  // Vrací pro každou stěnu tři 3D body při míře složení s (1 = model, 0 = rozloženo).
  function slozeni(vysl, s) {
    const { V, T, strom, normals } = vysl;
    const n = T.length, M = new Array(n).fill(null);
    const ident = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    const mul = (A, B) => {   // 3×4 matice (afinní)
      const r = new Array(12);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) r[i * 4 + j] = A[i * 4] * B[j] + A[i * 4 + 1] * B[4 + j] + A[i * 4 + 2] * B[8 + j];
        r[i * 4 + 3] = A[i * 4] * B[3] + A[i * 4 + 1] * B[7] + A[i * 4 + 2] * B[11] + A[i * 4 + 3];
      }
      return r;
    };
    const rot = (p, u, ang) => {   // rotace kolem přímky p + t·u
      const c = Math.cos(ang), si = Math.sin(ang), t = 1 - c, [x, y, z] = u;
      const R = [t * x * x + c, t * x * y - si * z, t * x * z + si * y, 0,
        t * x * y + si * z, t * y * y + c, t * y * z - si * x, 0,
        t * x * z - si * y, t * y * z + si * x, t * z * z + c, 0];
      R[3] = p[0] - (R[0] * p[0] + R[1] * p[1] + R[2] * p[2]);
      R[7] = p[1] - (R[4] * p[0] + R[5] * p[1] + R[6] * p[2]);
      R[11] = p[2] - (R[8] * p[0] + R[9] * p[1] + R[10] * p[2]);
      return R;
    };
    const spocti = fi => {
      if (M[fi]) return M[fi];
      const zas = [];
      let x = fi;
      while (x != null && !M[x]) { zas.push(x); x = strom[x] ? strom[x].f : null; }
      for (let k = zas.length - 1; k >= 0; k--) {
        const g = zas[k], r = strom[g];
        if (!r) { M[g] = ident; continue; }
        const [i, j] = r.e.split('_').map(Number);
        const u = vnorm(vsub(V[j], V[i]));
        const nc = normals[g], np = normals[r.f];
        const phi = Math.atan2(vdot(u, vcross(nc, np)), vdot(nc, np));
        M[g] = mul(M[r.f], rot(V[i], u, phi * (1 - s)));
      }
      return M[fi];
    };
    const ap = (A, p) => [A[0] * p[0] + A[1] * p[1] + A[2] * p[2] + A[3], A[4] * p[0] + A[5] * p[1] + A[6] * p[2] + A[7], A[8] * p[0] + A[9] * p[1] + A[10] * p[2] + A[11]];
    return T.map((t, fi) => { const A = s >= 1 ? ident : spocti(fi); return t.map(v => ap(A, V[v])); });
  }

  /* ---------------- projekt (JSON) ---------------- */
  const PROJEKT_FORMAT = 'papercraft-projekt';
  function ulozProjekt(p) {
    const m = p.model;
    return {
      format: PROJEKT_FORMAT, verze: 1, ulozeno: p.ulozeno || null,
      model: { name: m.name || 'model', verts: m.verts.map(v => v.map(x => +x.toPrecision(9))), tris: m.tris, barvy: m.barvy ? m.barvy.map(c => c.map(x => +x.toFixed(4))) : null },
      zdroj: p.zdroj || null,
      nastaveni: p.nastaveni || {},
      upravy: { ops: (p.upravy && p.upravy.ops) || [], chlopne: (p.upravy && p.upravy.chlopne) || {}, umisteni: (p.upravy && p.upravy.umisteni) || {} },
    };
  }
  function nactiProjekt(o) {
    if (typeof o === 'string') o = JSON.parse(o);
    if (!o || o.format !== PROJEKT_FORMAT || !o.model) throw new Error('není to projekt papírového modelu');
    const m = o.model;
    if (!Array.isArray(m.verts) || !Array.isArray(m.tris) || !m.tris.length) throw new Error('projekt neobsahuje model');
    const nv = m.verts.length;
    for (const t of m.tris) if (!Array.isArray(t) || t.length !== 3 || t.some(i => !(i >= 0 && i < nv) || i !== (i | 0))) throw new Error('vadná stěna v projektu');
    const u = o.upravy || {};
    const ops = Array.isArray(u.ops) ? u.ops.filter(x => x && (x.op === 'rez' || x.op === 'spoj') && typeof x.e === 'string') : [];
    return {
      model: { name: m.name || 'model', verts: m.verts.map(v => [+v[0], +v[1], +v[2]]), tris: m.tris.map(t => t.slice()), barvy: Array.isArray(m.barvy) && m.barvy.length === m.tris.length ? m.barvy : null },
      zdroj: o.zdroj || null,
      nastaveni: o.nastaveni && typeof o.nastaveni === 'object' ? o.nastaveni : {},
      upravy: { ops, chlopne: u.chlopne && typeof u.chlopne === 'object' ? u.chlopne : {}, umisteni: u.umisteni && typeof u.umisteni === 'object' ? u.umisteni : {} },
    };
  }

  const islColor = i => `hsl(${(i * 67) % 360},60%,45%)`;
  const islHue = i => (i * 67) % 360;

  return {
    // utility
    EK, dist2, dist3, cr2, plocha2, plocha3, otoc, bboxBodu, obal, trisOverlap, shrinkTri, triBBox,
    // modely
    parseOBJ, parseMTL, pouzijMTL, parseSTL, weld, SAMPLES, orientuj, normalizujModel, simplifyMesh, prepMesh,
    // papír
    FORMATY, papir, tloustka, doporuceniPapiru,
    // rozklad
    vychozi, rozvin, klonujStav, typHrany, upravRez, upravSpoj, tvarChlopne, sestav, rozmisti, transformace,
    popisekDilu, buildGuide, slozeni, islColor, islHue, POPISEK, MEZERA, ulozProjekt, nactiProjekt,
  };
});
