/* ============================================================
   voronoi_stl/pole.js – výpočet voronoi sítě přes pole vzdáleností (bez DOM: worker, stránka i node).

   Proč ne vyřezávání trojúhelníků: vyhozením trojúhelníků z povrchu zbude plášť nulové tloušťky,
   který nejde vytisknout. Tady se místo toho postaví těleso:
     1. priprav()   – otočení, měřítko, vystředění a postavení modelu na Z = 0,
     2. mrizka()    – znaménková vzdálenost d od povrchu v uzlech mřížky (uvnitř záporná); přesně jen v pásu u povrchu,
                      uvnitř/venku podle paprsků ve třech osách (snese i neuzavřený model),
     3. seminka()   – středy buněk rozmístěné rovnoměrně (na povrchu, nebo v objemu),
     4. postav()    – funkce „kladná uvnitř žebra“ → Manifold.levelSet = vždy uzavřená síť; pak zjednodušení
                      a zahození utržených ostrůvků.
   Vzdálenost bodu k rozhraní dvou buněk se počítá přesně (rovina mezi semínky), takže šířka žebra
   nezávisí na hustotě sítě vstupního modelu.
   ============================================================ */
(function () {
  'use strict';

  function nahoda(seed) {   // mulberry32
    let a = (Math.imul(seed | 0, 2654435761) ^ 0x9E3779B9) >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ---------- ukázkové tvary (polévka trojúhelníků, Z nahoru) ---------- */
  const PROFILY = {   // [poloměr 0–1, výška 0–1]
    vaza: t => 0.62 + 0.38 * Math.sin(Math.PI * (0.12 + 0.95 * t)) - 0.30 * Math.exp(-(((t - 0.86) / 0.13) ** 2)) + 0.16 * Math.max(0, (t - 0.86) / 0.14) ** 2,
    stinidlo: t => 1 - 0.45 * t,
    valec: () => 1,
  };
  function tvar(druh, sirka, vyska) {
    const R = sirka / 2, S = [], n = 128;
    const troj = (a, b, c) => S.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    const ctyr = (a, b, c, d) => { troj(a, b, c); troj(a, c, d); };
    if (druh === 'krychle') {
      const v = [[-R, -R, 0], [R, -R, 0], [R, R, 0], [-R, R, 0], [-R, -R, vyska], [R, -R, vyska], [R, R, vyska], [-R, R, vyska]];
      for (const f of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) ctyr(...f.map(i => v[i]));
      return new Float32Array(S);
    }
    if (druh === 'prstenec') {   // výška = tloušťka prstence
      const r = Math.min(vyska / 2, R * 0.48), Rs = R - r, m = 64;
      const b = (i, j) => { const u = 2 * Math.PI * i / n, w = 2 * Math.PI * j / m, q = Rs + r * Math.cos(w); return [q * Math.cos(u), q * Math.sin(u), r + r * Math.sin(w)]; };
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) ctyr(b(i, j), b(i + 1, j), b(i + 1, j + 1), b(i, j + 1));
      return new Float32Array(S);
    }
    let prof;   // [r, z] zdola nahoru
    if (druh === 'koule') prof = Array.from({ length: 65 }, (_, i) => { const f = Math.PI * i / 64; return [i % 64 ? R * Math.sin(f) : 0, vyska / 2 * (1 - Math.cos(f))]; });
    else if (druh === 'vejce') prof = Array.from({ length: 65 }, (_, i) => { const f = Math.PI * i / 64, z = (1 - Math.cos(f)) / 2; return [i % 64 ? R * Math.sin(f) * (1.17 - 0.36 * z) / 1.0118 : 0, vyska * z]; });
    else {
      const f = PROFILY[druh] || PROFILY.valec, k = druh === 'vaza' ? 80 : 1, q = Array.from({ length: k + 1 }, (_, i) => f(i / k)), mx = Math.max(...q);
      prof = [[0, 0], ...q.map((x, i) => [R * x / mx, vyska * i / k]), [0, vyska]];
    }
    const b = (i, j) => { const u = 2 * Math.PI * (i % n) / n; return [prof[j][0] * Math.cos(u), prof[j][0] * Math.sin(u), prof[j][1]]; };
    for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < n; i++) {
      if (prof[j][0] > 0) troj(b(i, j), b(i + 1, j), b(i, j + 1));
      if (prof[j + 1][0] > 0) troj(b(i + 1, j), b(i + 1, j + 1), b(i, j + 1));
    }
    return new Float32Array(S);
  }

  /* ---------- příprava modelu ---------- */
  function obal(P) {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3) for (let j = 0; j < 3; j++) { const v = P[i + j]; if (v < b[j]) b[j] = v; if (v > b[j + 3]) b[j + 3] = v; }
    return b;
  }
  /** Otočení po 90° (nahoru = osa modelu, která má mířit vzhůru), měřítko na výšku (0 = původní), střed v XY, spodek Z = 0. */
  function priprav(soup, o = {}) {
    const P = new Float32Array(soup.length), n = o.nahoru || 'z';
    let k = 0;
    for (let i = 0; i + 8 < soup.length; i += 9) {
      let platny = true;
      for (let j = 0; j < 9; j++) if (!Number.isFinite(soup[i + j])) { platny = false; break; }
      if (!platny) continue;
      for (let v = 0; v < 3; v++) {
        const x = soup[i + 3 * v], y = soup[i + 3 * v + 1], z = soup[i + 3 * v + 2];
        const q = n === 'y' ? [x, -z, y] : n === '-y' ? [x, z, -y] : n === 'x' ? [-z, y, x] : n === '-x' ? [z, y, -x] : n === '-z' ? [x, -y, -z] : [x, y, z];
        P[k++] = q[0]; P[k++] = q[1]; P[k++] = q[2];
      }
    }
    const Q = P.subarray(0, k);
    if (!k) throw new Error('Model neobsahuje žádné trojúhelníky.');
    const b = obal(Q), H = b[5] - b[2], m = o.vyska > 0 && H > 1e-9 ? o.vyska / H : 1;
    const sx = (b[0] + b[3]) / 2, sy = (b[1] + b[4]) / 2;
    for (let i = 0; i < k; i += 3) { Q[i] = (Q[i] - sx) * m; Q[i + 1] = (Q[i + 1] - sy) * m; Q[i + 2] = (Q[i + 2] - b[2]) * m; }
    return Q;
  }
  /** Plocha, objem se znaménkem a počet otevřených hran (hrana, kterou nemají právě dva trojúhelníky). */
  function rozbor(P) {
    const nT = P.length / 9, b = obal(P), tol = Math.max(1e-6, Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * 1e-6);
    const id = new Map(), V = new Int32Array(nT * 3);
    let plocha = 0, objem = 0;
    for (let i = 0; i < nT * 3; i++) {
      const k = Math.round(P[3 * i] / tol) + ',' + Math.round(P[3 * i + 1] / tol) + ',' + Math.round(P[3 * i + 2] / tol);
      let v = id.get(k); if (v === undefined) { v = id.size; id.set(k, v); } V[i] = v;
    }
    const nV = id.size, hr = new Map();
    for (let t = 0; t < nT; t++) {
      const a = 9 * t, ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      plocha += Math.hypot(nx, ny, nz) / 2; objem += (P[a] * nx + P[a + 1] * ny + P[a + 2] * nz) / 6;
      const A = V[3 * t], B = V[3 * t + 1], C = V[3 * t + 2];
      if (A === B || B === C || A === C) continue;
      for (const [p, q] of [[A, B], [B, C], [C, A]]) { const k = p < q ? p * nV + q : q * nV + p; hr.set(k, (hr.get(k) || 0) + 1); }
    }
    let otevrene = 0;
    for (const x of hr.values()) if (x & 1) otevrene++;
    return { trojuhelniku: nT, plocha, objem: Math.abs(objem), otevrene, obal: b };
  }

  /* ---------- vzdálenost bodu od trojúhelníku (Ericson) ---------- */
  function vzd2(P, a, x, y, z) {
    const ax = P[a], ay = P[a + 1], az = P[a + 2];
    const abx = P[a + 3] - ax, aby = P[a + 4] - ay, abz = P[a + 5] - az, acx = P[a + 6] - ax, acy = P[a + 7] - ay, acz = P[a + 8] - az;
    const apx = x - ax, apy = y - ay, apz = z - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    if (d1 <= 0 && d2 <= 0) return apx * apx + apy * apy + apz * apz;
    const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz;
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) return bpx * bpx + bpy * bpy + bpz * bpz;
    let v, w;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { v = d1 / (d1 - d3 || 1); w = 0; } else {
      const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz;
      const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
      if (d6 >= 0 && d5 <= d6) return cpx * cpx + cpy * cpy + cpz * cpz;
      const vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
      if (vb <= 0 && d2 >= 0 && d6 <= 0) { v = 0; w = d2 / (d2 - d6 || 1); }
      else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / ((d4 - d3) + (d5 - d6) || 1); v = 1 - w; }
      else { const s = 1 / (va + vb + vc); v = vb * s; w = vc * s; }
    }
    const qx = apx - abx * v - acx * w, qy = apy - aby * v - acy * w, qz = apz - abz * v - acz * w;
    return qx * qx + qy * qy + qz * qz;
  }

  /* ---------- mřížka vzdáleností ---------- */
  function mrizka(P, g, pas, postup) {
    const b = obal(P), okraj = 3 * g, nT = P.length / 9;
    const o = [b[0] - okraj, b[1] - okraj, b[2] - okraj];
    const n = [0, 1, 2].map(j => Math.ceil((b[j + 3] - b[j] + 2 * okraj) / g) + 1);
    const kr = [1, n[0], n[0] * n[1]], N = n[0] * n[1] * n[2];
    const D = new Float32Array(N).fill(pas * pas);
    const hodne = nT * (2 * pas / g + 1) ** 3 > 2e7, dosah = hodne ? Math.min(pas, 1.8 * g) : pas;   // hustý model: přesně jen těsně u povrchu, dál se šíří nejbližší trojúhelník
    const kdo = hodne ? new Int32Array(N).fill(-1) : null;
    for (let t = 0; t < nT; t++) {
      if (postup && (t & 16383) === 0) postup(0.6 * t / nT);
      const a = 9 * t, ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2];
      const nn = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(nn[0], nn[1], nn[2]);
      if (!(l > 1e-14)) continue;   // úsečka – pokryjí ji sousedé
      const an = nn.map(q => Math.abs(q) / l), k = an[0] >= an[1] && an[0] >= an[2] ? 0 : an[1] >= an[2] ? 1 : 2, i1 = (k + 1) % 3, i2 = (k + 2) % 3;
      const lo = [], hi = [];
      for (let j = 0; j < 3; j++) {
        lo[j] = Math.max(0, Math.ceil((Math.min(P[a + j], P[a + 3 + j], P[a + 6 + j]) - dosah - o[j]) / g));
        hi[j] = Math.min(n[j] - 1, Math.floor((Math.max(P[a + j], P[a + 3 + j], P[a + 6 + j]) + dosah - o[j]) / g));
      }
      const pul = dosah / an[k], q = [0, 0, 0];
      for (let u = lo[i1]; u <= hi[i1]; u++) for (let v = lo[i2]; v <= hi[i2]; v++) {
        q[i1] = o[i1] + u * g; q[i2] = o[i2] + v * g;
        const s = P[a + k] - (nn[i1] * (q[i1] - P[a + i1]) + nn[i2] * (q[i2] - P[a + i2])) / nn[k];   // rovina trojúhelníku v tomto sloupci
        const w0 = Math.max(lo[k], Math.ceil((s - pul - o[k]) / g)), w1 = Math.min(hi[k], Math.floor((s + pul - o[k]) / g));
        for (let w = w0, i = u * kr[i1] + v * kr[i2] + w0 * kr[k]; w <= w1; w++, i += kr[k]) {
          q[k] = o[k] + w * g;
          const d = vzd2(P, a, q[0], q[1], q[2]);
          if (d < D[i]) { D[i] = d; if (kdo) kdo[i] = a; }
        }
      }
    }
    if (hodne && pas > dosah) {   // vlna od povrchu: uzel převezme nejbližší trojúhelník sousedů
      let fr = [];
      for (let i = 0; i < N; i++) if (kdo[i] >= 0) fr.push(i);
      const sous = [];
      for (let c = -1; c <= 1; c++) for (let d = -1; d <= 1; d++) for (let e = -1; e <= 1; e++) if (c || d || e) sous.push([c, d, e, c * kr[2] + d * kr[1] + e]);
      for (let krok = 0; krok < 2 * pas / g + 2 && fr.length; krok++) {
        const dalsi = [];
        for (const i of fr) {
          const z = Math.floor(i / kr[2]), y = Math.floor((i - z * kr[2]) / kr[1]), x = i - z * kr[2] - y * kr[1], a = kdo[i];
          for (const [c, d, e, s] of sous) {
            const X = x + e, Y = y + d, Z = z + c;
            if (X < 0 || Y < 0 || Z < 0 || X >= n[0] || Y >= n[1] || Z >= n[2]) continue;
            const j = i + s;
            if (kdo[j] === a) continue;
            const q = vzd2(P, a, o[0] + X * g, o[1] + Y * g, o[2] + Z * g);
            if (q < D[j] * (1 - 1e-6)) { D[j] = q; kdo[j] = a; dalsi.push(j); }
          }
        }
        fr = dalsi;
      }
    }
    if (postup) postup(0.75);
    /* uvnitř/venku: paprsek každým sloupcem mřížky ve třech osách, hlasování; sloupec, který se „nezavřel“, nehlasuje */
    const hlas = new Int8Array(N);
    for (let k = 0; k < 3; k++) {
      const i1 = (k + 1) % 3, i2 = (k + 2) % 3, n1 = n[i1], n2 = n[i2], hlava = new Int32Array(n1 * n2).fill(-1);
      let dal = new Int32Array(1 << 16), kde = new Float32Array(1 << 16), sm = new Int8Array(1 << 16), pr = 0;
      const e1 = g * 1.234567e-3, e2 = g * 2.718281e-3;   // malé vychýlení, aby paprsek netrefil hranu
      for (let t = 0; t < nT; t++) {
        const a = 9 * t, ax = P[a + i1], ay = P[a + i2], bx = P[a + 3 + i1], by = P[a + 3 + i2], cx = P[a + 6 + i1], cy = P[a + 6 + i2];
        const S = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (Math.abs(S) < 1e-14) continue;
        const u0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - o[i1] - e1) / g)), u1 = Math.min(n1 - 1, Math.floor((Math.max(ax, bx, cx) - o[i1] - e1) / g));
        const v0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - o[i2] - e2) / g)), v1 = Math.min(n2 - 1, Math.floor((Math.max(ay, by, cy) - o[i2] - e2) / g));
        for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) {
          const x = o[i1] + u * g + e1, y = o[i2] + v * g + e2;
          const wa = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / S, wb = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / S, wc = 1 - wa - wb;
          if (wa < 0 || wb < 0 || wc < 0) continue;
          if (pr === dal.length) { const zv = A => { const B = new A.constructor(A.length * 2); B.set(A); return B; }; dal = zv(dal); kde = zv(kde); sm = zv(sm); }
          kde[pr] = wa * P[a + k] + wb * P[a + 3 + k] + wc * P[a + 6 + k]; sm[pr] = S > 0 ? 1 : -1; dal[pr] = hlava[u * n2 + v]; hlava[u * n2 + v] = pr++;
        }
      }
      for (let u = 0; u < n1; u++) for (let v = 0; v < n2; v++) {
        const L = [];
        let sum = 0;
        for (let q = hlava[u * n2 + v]; q >= 0; q = dal[q]) { L.push(q); sum += sm[q]; }
        const parita = sum !== 0;   // převrácené normály: místo součtu směrů jen sudý/lichý průchod
        if (parita && L.length % 2) continue;
        L.sort((p, q) => kde[p] - kde[q]);
        let w = 0, q = 0;
        for (let j = 0, i = u * kr[i1] + v * kr[i2]; j < n[k]; j++, i += kr[k]) {
          const s = o[k] + j * g;
          while (q < L.length && kde[L[q]] <= s) { w += parita ? 1 : sm[L[q]]; q++; }
          hlas[i] += (parita ? w % 2 : w) ? 1 : -1;
        }
      }
      if (postup) postup(0.75 + 0.08 * (k + 1));
    }
    let uvnitr = 0;
    for (let i = 0; i < N; i++) { const d = Math.sqrt(D[i]); if (hlas[i] > 0) { uvnitr++; D[i] = -d; } else D[i] = d; }
    return { o, n, g, D, pas, objem: uvnitr * g * g * g };
  }
  /** Trilineární čtení pole; mimo mřížku nejbližší okraj. */
  function cti(M, x, y, z) {
    const { o, n, g, D } = M, sx = n[0], sxy = n[0] * n[1];
    let i = (x - o[0]) / g, j = (y - o[1]) / g, k = (z - o[2]) / g;
    if (i < 0) i = 0; else if (i > n[0] - 1.0001) i = n[0] - 1.0001;
    if (j < 0) j = 0; else if (j > n[1] - 1.0001) j = n[1] - 1.0001;
    if (k < 0) k = 0; else if (k > n[2] - 1.0001) k = n[2] - 1.0001;
    const I = i | 0, J = j | 0, K = k | 0, q = I + J * sx + K * sxy;
    i -= I; j -= J; k -= K;
    const a = D[q] + (D[q + 1] - D[q]) * i, b = D[q + sx] + (D[q + sx + 1] - D[q + sx]) * i;
    const c = D[q + sxy] + (D[q + sxy + 1] - D[q + sxy]) * i, d = D[q + sxy + sx] + (D[q + sxy + sx + 1] - D[q + sxy + sx]) * i;
    const e = a + (b - a) * j, f = c + (d - c) * j;
    return e + (f - e) * k;
  }

  /* ---------- semínka ---------- */
  const MAX_SEMINEK = 6000;
  /** Prostorový rozřazovač bodů (v protaženém prostoru: z / s). */
  function kose(B, n, c) {
    const kl = (i, j, k) => (i * 73856093 ^ j * 19349663 ^ k * 83492791) | 0, m = new Map();
    for (let i = 0; i < n; i++) { const k = kl(Math.floor(B[3 * i] / c), Math.floor(B[3 * i + 1] / c), Math.floor(B[3 * i + 2] / c)); let l = m.get(k); if (!l) m.set(k, l = []); l.push(i); }
    return { m, kl, c };
  }
  /**
   * o: {bunka, rovnomernost 0–1, prechod −1…1, protazeni, seed, objemove, z0, z1}
   * Body se vracejí v protaženém prostoru (z vydělené protažením).
   */
  function seminka(P, M, o) {
    const rnd = nahoda(o.seed), s = o.protazeni || 1, a0 = o.bunka, H = Math.max(1e-6, o.z1 - o.z0), pr = o.prechod || 0;
    const vel = z => a0 * Math.pow(2, pr * 1.4 * (Math.min(1, Math.max(0, (z - o.z0) / H)) - 0.5));   // velikost buňky podle výšky
    let K = [], n;   // kandidáti v protaženém prostoru + velikost buňky
    if (o.objemove) {
      const b = [M.o[0], M.o[1], o.z0, M.o[0] + M.g * (M.n[0] - 1), M.o[1] + M.g * (M.n[1] - 1), o.z1];
      const V = (b[3] - b[0]) * (b[4] - b[1]) * H / s, chci = Math.min(400000, Math.max(20000, V / a0 ** 3 * 60));
      for (let i = 0; i < chci; i++) { const x = b[0] + rnd() * (b[3] - b[0]), y = b[1] + rnd() * (b[4] - b[1]), z = b[2] + rnd() * H; if (cti(M, x, y, z) < 0) K.push(x, y, z); }
    } else {
      const nT = P.length / 9, kum = new Float64Array(nT); let A = 0;
      for (let t = 0; t < nT; t++) {
        const a = 9 * t, ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = (P[a + 5] - P[a + 2]) / s, vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = (P[a + 8] - P[a + 2]) / s;
        A += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; kum[t] = A;
      }
      const chci = Math.min(250000, Math.max(4000, A / (a0 * a0) * 40));
      for (let i = 0; i < chci; i++) {
        const c = rnd() * A; let l = 0, h = nT - 1; while (l < h) { const m = (l + h) >> 1; if (kum[m] < c) l = m + 1; else h = m; }
        let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const a = 9 * l, q = [0, 1, 2].map(j => P[a + j] + (P[a + 3 + j] - P[a + j]) * u + (P[a + 6 + j] - P[a + j]) * v);
        if (q[2] >= o.z0 - 1e-6 && q[2] <= o.z1 + 1e-6) K.push(q[0], q[1], q[2]);
      }
    }
    n = K.length / 3;
    if (!n) return { B: new Float64Array(0), n: 0, amax: a0 };
    const A = new Float32Array(n); let amax = 0;
    for (let i = 0; i < n; i++) { A[i] = vel(K[3 * i + 2]); if (A[i] > amax) amax = A[i]; K[3 * i + 2] /= s; }
    // házení šipek: nové semínko jen dost daleko od předchozích (rozestup podle velikosti buňky)
    const hod = (hust, strop) => {
      const c = amax * 0.78, ks = kose([], 0, c), B = [], R = [];
      for (let i = 0; i < n && B.length / 3 < strop; i++) {
        const x = K[3 * i], y = K[3 * i + 1], z = K[3 * i + 2], r = A[i] * 0.78 * hust, I = Math.floor(x / c), J = Math.floor(y / c), L = Math.floor(z / c);
        let ok = true;
        for (let p = -1; p <= 1 && ok; p++) for (let q = -1; q <= 1 && ok; q++) for (let w = -1; w <= 1 && ok; w++) {
          const l = ks.m.get(ks.kl(I + p, J + q, L + w)); if (!l) continue;
          for (const j of l) { const rr = Math.min(r, R[j]); if ((B[3 * j] - x) ** 2 + (B[3 * j + 1] - y) ** 2 + (B[3 * j + 2] - z) ** 2 < rr * rr) { ok = false; break; } }
        }
        if (!ok) continue;
        const k = ks.kl(I, J, L); let l = ks.m.get(k); if (!l) ks.m.set(k, l = []); l.push(B.length / 3); B.push(x, y, z); R.push(r);
      }
      return B;
    };
    const u = Math.min(1, Math.max(0, o.rovnomernost));
    let B = hod(1, MAX_SEMINEK + 1);
    const plno = B.length / 3 > MAX_SEMINEK;
    if (plno) B.length = 3 * MAX_SEMINEK;
    if (u < 0.5) B = hod(0.15 + 1.4 * u, B.length / 3);   // stejný počet, menší nejmenší rozestup = nepravidelnější
    // Lloyd: semínko do těžiště své buňky (jen body kandidátů, tedy na povrchu / v objemu)
    const kol = u > 0.5 ? Math.round((u - 0.5) * 12) : 0, m = B.length / 3;
    for (let q = 0; q < kol; q++) {
      const c = amax * 1.1, ks = kose(B, m, c), S = new Float64Array(4 * m), nej = new Int32Array(n).fill(-1);
      for (let i = 0; i < n; i++) {
        const x = K[3 * i], y = K[3 * i + 1], z = K[3 * i + 2], I = Math.floor(x / c), J = Math.floor(y / c), L = Math.floor(z / c); let d = Infinity, b = -1;
        for (let p = -1; p <= 1; p++) for (let r = -1; r <= 1; r++) for (let w = -1; w <= 1; w++) { const l = ks.m.get(ks.kl(I + p, J + r, L + w)); if (l) for (const j of l) { const e = (B[3 * j] - x) ** 2 + (B[3 * j + 1] - y) ** 2 + (B[3 * j + 2] - z) ** 2; if (e < d) { d = e; b = j; } } }
        nej[i] = b; if (b >= 0) { const v = 1 / A[i] ** 2; S[4 * b] += x * v; S[4 * b + 1] += y * v; S[4 * b + 2] += z * v; S[4 * b + 3] += v; }
      }
      const D = new Float64Array(m).fill(Infinity), Q = B.slice();
      for (let i = 0; i < n; i++) { const b = nej[i]; if (b < 0) continue; const v = S[4 * b + 3], e = (K[3 * i] - S[4 * b] / v) ** 2 + (K[3 * i + 1] - S[4 * b + 1] / v) ** 2 + (K[3 * i + 2] - S[4 * b + 2] / v) ** 2; if (e < D[b]) { D[b] = e; Q[3 * b] = K[3 * i]; Q[3 * b + 1] = K[3 * i + 1]; Q[3 * b + 2] = K[3 * i + 2]; } }
      B = Q;
    }
    return { B: Float64Array.from(B), n: m, amax, plno };
  }

  /* ---------- stavba ---------- */
  /** Efektivní rozměry a krok sítě pro zadání q (viz jadro.js: vstupVypoctu) a rozbor modelu r. */
  function rozmery(r, q) {
    const b = r.obal, H = b[5], T = q.rezim === 'sit' ? q.sirka : q.tloustka;
    const zbyde = Math.min(H, Math.max(H * 0.2, 2 * T)), z0 = Math.min(q.rezDole, H - zbyde), z1 = Math.max(z0 + zbyde, H - q.rezNahore);   // odříznutí nechá aspoň pětinu výšky
    const detail = q.rezim === 'relief' ? Math.min(q.sirka / 3, Math.max(0.3, q.hloubka * 0.7)) : q.rezim === 'skorepina' && q.profil === 'hranate' ? Math.min(q.sirka, T) / 3 : Math.min(q.sirka, T, q.membrana > 0 && q.rezim === 'skorepina' ? Math.max(q.membrana * 1.6, 0.8) : Infinity) / 2.2;
    const V = (b[3] - b[0]) * (b[4] - b[1]) * (z1 - z0), strop = q.jemne ? 16e6 : 4.5e6;
    const chci = Math.min(detail / (q.jemne ? 1.6 : 1), Math.max((z1 - z0) / 4, detail * 0.6)) * (q.krok || 1), h = Math.max(chci, Math.cbrt(2 * V / strop));
    return { H, z0, z1, T, h, chci, hrube: h > detail * 1.35, rezOmezen: z0 < q.rezDole - 1e-6 || z1 > H - q.rezNahore + 1e-6 };
  }

  /**
   * w = manifold po setup(), P = polévka z priprav(), q = zadání, o = {postup(podil, text), pamet}.
   * pamet = objekt, ve kterém zůstane mřížka vzdáleností pro další výpočet se stejným modelem.
   */
  function postav(w, P, q, o = {}) {
    const t0 = Date.now(), hlas = o.postup || (() => {}), pam = o.pamet || {};
    const r = pam.P === P && pam.r ? pam.r : rozbor(P);
    const R = rozmery(r, q), { h, z0, z1 } = R, b = r.obal;
    let T = R.T;
    const W = q.sirka, relief = q.rezim === 'relief', sit = q.rezim === 'sit';
    const pas = (relief ? Math.max(q.hloubka, W / 2) : sit ? 1.6 * W : T) + 2.5 * h;
    let M = pam.P === P && pam.M && Math.abs(pam.M.g - h) < 1e-9 && pam.M.pas >= pas - 1e-9 ? pam.M : null;
    if (!M) { hlas(0.02, 'Počítám vzdálenosti od povrchu…'); M = mrizka(P, h, pas, p => hlas(0.02 + 0.33 * p, 'Počítám vzdálenosti od povrchu…')); }
    Object.assign(pam, { P, r, M });
    // plocha bez objemu (jen „papír“): stěna se staví na obě strany povrchu
    const list = r.otevrene > 0 && M.objem < 0.12 * r.plocha;
    const D = list ? new Float32Array(M.D.length) : null;
    if (list) { for (let i = 0; i < D.length; i++) D[i] = Math.abs(M.D[i]) - T / 2; }
    if (list && (relief || sit)) throw new Error('Model je jen plocha bez objemu – pro tento druh je potřeba uzavřené těleso. Použijte Skořepinu.');
    const F = list ? { o: M.o, n: M.n, g: M.g, D } : M;
    // dutý model s tenčí stěnou, než je zadaná tloušťka: žebro nemůže být silnější než stěna
    const stena = list ? Infinity : 2 * M.objem / Math.max(1e-9, r.plocha);
    let zeslabeno = 0;
    if (!relief && !sit && !list && stena < T * 0.95) { zeslabeno = stena; T = Math.max(0.4, stena); }

    hlas(0.36, 'Počítám rozmístění buněk…');
    const s = q.protazeni, S = seminka(P, F, { bunka: q.bunka, rovnomernost: q.rovnomernost, prechod: q.prechod, protazeni: s, seed: q.seed, objemove: sit, z0, z1 });
    if (S.n < 2) throw new Error('Do modelu se vejde jen jedna buňka – zmenšete velikost buňky nebo model zvětšete.');
    const c = S.amax * 1.5, ks = kose(S.B, S.n, c), B = S.B, is2 = 1 / (s * s), PRAZDNO = [];
    // seznam semínek z 27 košů kolem buňky mřížky (spočte se jednou)
    const okoli = new Map();
    function blizka(I, J, K) {
      const k = (I + 1000) * 4194304 + (J + 1000) * 2048 + K + 1000; let l = okoli.get(k);
      if (l === undefined) {
        l = [];
        for (let p = -1; p <= 1; p++) for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) {
          const m = ks.m.get(ks.kl(I + p, J + e, K + f));
          if (m) for (const j of m) if (Math.floor(B[3 * j] / c) === I + p && Math.floor(B[3 * j + 1] / c) === J + e && Math.floor(B[3 * j + 2] / c) === K + f) l.push(j);
        }
        l = l.length ? l : PRAZDNO; okoli.set(k, l);
      }
      return l;
    }
    const k = Math.max(1e-3, q.zaobleni * 0.13 * q.bunka), Emax = W / 2 + 6 * k + h;
    const nej = new Float64Array(8 * 5);   // nejbližší rozhraní: e, normála (jen pro mřížku)
    let pocetN = 0;
    /** Vyhlazená vzdálenost k nejbližšímu rozhraní buněk; pro mřížku navíc naplní nej[]. */
    function rozhrani(x, y, z) {
      const zz = z / s, L = blizka(Math.floor(x / c), Math.floor(y / c), Math.floor(zz / c));
      let d1 = Infinity, a = -1;
      for (let i = 0; i < L.length; i++) { const j = 3 * L[i], e = (B[j] - x) ** 2 + (B[j + 1] - y) ** 2 + (B[j + 2] - zz) ** 2; if (e < d1) { d1 = e; a = j; } }
      pocetN = 0;
      if (a < 0) return 1e3;
      let sum = 0, mn = 1e3;
      for (let i = 0; i < L.length; i++) {
        const j = 3 * L[i]; if (j === a) continue;
        const ux = B[a] - B[j], uy = B[a + 1] - B[j + 1], uz = B[a + 2] - B[j + 2];
        const d2 = (B[j] - x) ** 2 + (B[j + 1] - y) ** 2 + (B[j + 2] - zz) ** 2, gr = Math.sqrt(ux * ux + uy * uy + uz * uz * is2);
        const e = (d2 - d1) / (2 * gr);
        if (e > Emax) continue;
        if (e < mn) mn = e;
        sum += Math.exp(-e / k);
        if (sit) {   // 8 nejbližších rovin, seřazeno
          let p = Math.min(pocetN, 7); if (pocetN === 8 && nej[35] <= e) continue;
          while (p > 0 && nej[5 * (p - 1)] > e) { for (let v = 0; v < 4; v++) nej[5 * p + v] = nej[5 * (p - 1) + v]; p--; }
          nej[5 * p] = e; nej[5 * p + 1] = ux / gr; nej[5 * p + 2] = uy / gr; nej[5 * p + 3] = uz / gr / s; if (pocetN < 8) pocetN++;
        }
      }
      if (mn > Emax) return mn;
      return Math.max(0, Math.min(mn, -k * Math.log(sum)));
    }
    /** Vzdálenost k hraně, kde se potkávají tři buňky (jen režim mřížka). */
    function hrana() {
      let m = 1e3;
      for (let i = 0; i < pocetN; i++) for (let j = i + 1; j < pocetN; j++) {
        const e1 = nej[5 * i], e2 = nej[5 * j]; if (e2 > W + h) break;
        const n12 = nej[5 * i + 1] * nej[5 * j + 1] + nej[5 * i + 2] * nej[5 * j + 2] + nej[5 * i + 3] * nej[5 * j + 3], sn = 1 - n12 * n12;
        if (sn < 0.02) continue;
        const d = Math.sqrt(Math.max(0, (e1 * e1 + e2 * e2 - 2 * e1 * e2 * n12) / sn)); if (d < m) m = d;
      }
      return m;
    }

    const dole = q.dole, nahore = q.nahore, otD = dole === 'otevrene' && !relief && !sit, otN = nahore === 'otevrene' && !relief && !sit;
    // pás podél okraje: otevřený konec ho má vždy (jinak by z okraje trčely konce žeber), plné dno musí zakrýt celou desku
    const pasD = dole === 'vzor' ? 0 : Math.max(q.pasDole, dole === 'plne' ? T : W), pasN = nahore === 'vzor' ? 0 : Math.max(q.pasNahore, nahore === 'plne' ? T : W);
    const zMin = otD ? Math.max(z0, T + 1.5 * h) : -Infinity, zMax = otN ? Math.min(z1, R.H - T - 1.5 * h) : Infinity;
    const zS = Math.max(z0, T + 1.5 * h), zH = Math.min(z1, R.H - T - 1.5 * h);
    const p = q.profil === 'oble' ? 2 : q.profil === 'zaoblene' ? 4 : 0, mTW = Math.min(T, W) / 2, mem = !relief && !sit ? Math.min(q.membrana, T) : 0;
    const daleko = -2 * h;
    function f(v) {
      const x = v[0], y = v[1], z = v[2];
      const zc = z < zMin ? zMin : z > zMax ? zMax : z;
      let d = cti(F, x, y, zc);
      if (!otD && z0 - z > d) d = z0 - z;
      if (!otN && z - z1 > d) d = z - z1;
      if (d > 2 * h) return daleko;
      if (relief) {
        if (d < -q.hloubka - 2 * h) return 2 * h;
        let e = pasD && z < z0 + pasD || pasN && z > z1 - pasN ? -1 : rozhrani(x, y, z);
        if (e >= 0) { if (pasD) e = Math.min(e, z - z0 - pasD + W / 2); if (pasN) e = Math.min(e, z1 - pasN + W / 2 - z); }
        const zeb = e < 0 ? 1e3 : q.obraceny && !(pasD && z - z0 - pasD < W) && !(pasN && z1 - pasN - z < W) ? e - W / 2 : W / 2 - e;
        return Math.max(Math.min(-d, zeb), -d - q.hloubka);
      }
      if (sit) {
        const e = rozhrani(x, y, z), rr = W / 2, g1 = Math.hypot(d + rr, e), g2 = hrana();
        // hladké sjednocení tyče na povrchu a tyče uvnitř
        const kk = Math.max(0.05, q.zaobleni * W * 0.45), hh = Math.max(0, kk - Math.abs(g1 - g2)) / kk, m = Math.min(g1, g2) - hh * hh * kk / 4;
        let fv = Math.min(rr - m, -d);
        // otevřený konec mřížky lemuje tyčka po obvodu řezu (jinak by z hrany trčely konce tyček)
        if (dole === 'otevrene' && z < z0 + W + h) fv = Math.max(fv, Math.min(-d, rr - Math.hypot(cti(F, x, y, zS) + rr, z - z0 - rr)));
        if (nahore === 'otevrene' && z > z1 - W - h) fv = Math.max(fv, Math.min(-d, rr - Math.hypot(cti(F, x, y, zH) + rr, z1 - rr - z)));
        if (dole === 'plne') fv = Math.max(fv, Math.min(-d, z0 + Math.max(pasD, 0.6) - z));
        if (nahore === 'plne') fv = Math.max(fv, Math.min(-d, z - z1 + Math.max(pasN, 0.6)));
        return fv;
      }
      if (d < -T - 2 * h) return daleko;
      const t = Math.abs(d + T / 2) / (T / 2);
      let e = rozhrani(x, y, z);
      if (pasD) e = Math.min(e, Math.max(0, z - z0 - pasD + W / 2));
      if (pasN) e = Math.min(e, Math.max(0, z1 - pasN + W / 2 - z));
      const u = e / (W / 2);
      let fv = p === 0 ? Math.min((1 - t) * T / 2, (1 - u) * W / 2) : p === 2 ? (1 - Math.hypot(t, u)) * mTW : (1 - Math.sqrt(Math.sqrt(t ** 4 + u ** 4))) * mTW;
      // pás je hranatý: na stěnu plné tloušťky dosedne rovně
      if (mem > 0) fv = Math.max(fv, Math.min(d + T, -(d + T - mem)));
      return fv;
    }
    const zv = ((dole === 'vzor' || sit && dole === 'otevrene') && q.profil !== 'hranate' && !relief) ? 0.12 * (sit ? W : T) : 0;   // oblé žebro by leželo na podložce jen přímkou → spodek se kousek seřízne
    const mez = { min: [b[0] - 2 * h, b[1] - 2 * h, z0 - 2 * h], max: [b[3] + 2 * h, b[4] + 2 * h, z1 + 2 * h] };
    const bodu = 2 * (mez.max[0] - mez.min[0]) * (mez.max[1] - mez.min[1]) * (mez.max[2] - mez.min[2]) / h ** 3;
    if (list) { mez.min[0] -= T / 2; mez.min[1] -= T / 2; mez.max[0] += T / 2; mez.max[1] += T / 2; }
    // levelSet padá, když má v některém směru jen pár buněk → prázdné okolí navíc
    for (let j = 0; j < 3; j++) { const chybi = 14 * h - (mez.max[j] - mez.min[j]); if (chybi > 0) { mez.min[j] -= chybi / 2; mez.max[j] += chybi / 2; } }
    let cnt = 0;
    hlas(0.42, 'Počítám žebra…');
    const uklid = [], drz = m => { uklid.push(m); return m; };
    try {
      let m = drz(w.Manifold.levelSet(v => { if ((++cnt & 262143) === 0) hlas(0.42 + 0.4 * Math.min(1, cnt / bodu), 'Počítám žebra…'); return f(v); }, mez, h, 0));
      if (m.isEmpty()) throw new Error('Nezbyl žádný materiál – zvětšete šířku nebo tloušťku žeber.');
      hlas(0.84, 'Počítám výslednou síť…');
      m = drz(m.trimByPlane([0, 0, 1], z0 + zv)); m = drz(m.trimByPlane([0, 0, -1], -z1));
      if (m.isEmpty() || !(m.volume() > 0)) throw new Error('Nezbyl žádný materiál – zmenšete odříznutí nebo zvětšete žebra.');
      m = drz(m.simplify(h * 0.09));
      // ostrůvky: samostatné kousky menší než 1 % největšího; záporný objem = uzavřená dutina, ta zůstává
      const casti = m.decompose(); casti.forEach(drz);
      const ob = casti.map(x => x.volume()), nejv = Math.max(...ob), nech = casti.filter((_, i) => ob[i] < 0 ? -ob[i] > h ** 3 * 4 : ob[i] >= nejv * 0.01);
      const kusu = casti.filter((_, i) => ob[i] >= nejv * 0.01).length, zahozeno = ob.filter(x => x > 0.15 * W ** 3 && x < nejv * 0.01).length;
      if (nech.length !== casti.length) m = drz(w.Manifold.compose(nech));
      hlas(0.95, 'Počítám výslednou síť…');
      const g = m.getMesh(), np = g.numProp, nv = g.vertProperties.length / np, poz = new Float32Array(nv * 3);
      for (let i = 0; i < nv; i++) { poz[3 * i] = g.vertProperties[np * i]; poz[3 * i + 1] = g.vertProperties[np * i + 1]; poz[3 * i + 2] = g.vertProperties[np * i + 2] - z0 - zv; }
      return {
        poz, idx: Uint32Array.from(g.triVerts), objem: m.volume(), plocha: m.surfaceArea(), kusu, zahozeno, bunek: S.n, plno: !!S.plno,
        krok: h, hrube: R.hrube, rezOmezen: R.rezOmezen, z0, T, zeslabeno, stena, list, otevrene: r.otevrene, vstup: { trojuhelniku: r.trojuhelniku, plocha: r.plocha, objem: M.objem, obal: r.obal }, cas: Date.now() - t0,
      };
    } finally { for (const x of uklid) { try { x.delete(); } catch (e) { /* už uvolněno */ } } }
  }

  const API = { tvar, priprav, rozbor, obal, mrizka, cti, seminka, rozmery, postav, MAX_SEMINEK };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else globalThis.VOROP = API;
})();
