/* ============================================================
   sochar/jadro/remesh.js – voxelový remesh, síťování SDF, Loopovo dělení, QEM zjednodušení
   (bez DOM, běží i v node; spouští se i ve workeru sochar/worker.js).
   Mřížka: body (i, j, k) v počátek + (i, j, k)·h, hodnota < 0 = uvnitř.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};

  /* ---------- síťování mřížky (surface nets s rozdělením nejednoznačných buněk) ---------- */
  const ROHY = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  // hrany buňky: 0–3 podél X (y + 2z), 4–7 podél Y (x + 2z), 8–11 podél Z (x + 2y)
  const HRANY = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  // stěny: rohy po obvodu a hrany mezi nimi (e0 = c0–c1, e1 = c1–c2, …)
  const STENY = [[[0, 2, 6, 4], [4, 10, 6, 8]], [[1, 3, 7, 5], [5, 11, 7, 9]], [[0, 1, 5, 4], [0, 9, 2, 8]],
    [[2, 3, 7, 6], [1, 11, 3, 10]], [[0, 1, 3, 2], [0, 5, 1, 4]], [[4, 5, 7, 6], [2, 7, 3, 6]]];

  /**
   * Hodnoty na mřížce → uzavřená síť. Okraj mřížky musí být venku (> 0).
   * Každá buňka má jeden vrchol na každou souvislou část povrchu (hrany se změnou znaménka spojené přes stěny;
   * nejednoznačnou „šachovnicovou“ stěnu rozhodne průměr rohů) → bez nemanifoldních hran u tenkých částí.
   */
  function sitZMrizky(m) {
    const { hod, nx, ny, nz, pocatek: o, h } = m, sy = nx, sz = nx * ny;
    const cX = nx - 1, cY = ny - 1, bun = (i, j, k) => i + cX * (j + cY * k);
    const zacatek = new Int32Array(cX * cY * (nz - 1)).fill(-1);   // index do pole vrcholů hran buňky (12 na buňku)
    const vrcholHrany = [];   // pro aktivní buňky 12 položek: index vrcholu nebo −1
    const poz = [], v = new Float64Array(8), rodic = new Int8Array(12);
    const najdi = x => { while (rodic[x] !== x) x = rodic[x] = rodic[rodic[x]]; return x; };
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let zap = 0;
      for (let r = 0; r < 8; r++) { const c = ROHY[r]; let x = hod[(i + c[0]) + (j + c[1]) * sy + (k + c[2]) * sz]; if (x === 0) x = 1e-9; v[r] = x; if (x < 0) zap++; }
      if (!zap || zap === 8) continue;
      for (let e = 0; e < 12; e++) rodic[e] = e;
      const prechod = e => (v[HRANY[e][0]] < 0) !== (v[HRANY[e][1]] < 0);
      for (const [c, e] of STENY) {
        const x = [prechod(e[0]), prechod(e[1]), prechod(e[2]), prechod(e[3])], n = x[0] + x[1] + x[2] + x[3];
        if (n === 2) { const a = x.indexOf(true), b = x.lastIndexOf(true); rodic[najdi(e[a])] = najdi(e[b]); }
        else if (n === 4) {
          const stred = (v[c[0]] + v[c[1]] + v[c[2]] + v[c[3]]) / 4;
          if ((stred < 0) === (v[c[0]] < 0)) { rodic[najdi(e[0])] = najdi(e[1]); rodic[najdi(e[2])] = najdi(e[3]); }   // c0 a c2 spojené středem → křivky kolem c1 a c3
          else { rodic[najdi(e[3])] = najdi(e[0]); rodic[najdi(e[1])] = najdi(e[2]); }
        }
      }
      const zac = vrcholHrany.length; zacatek[bun(i, j, k)] = zac;
      for (let e = 0; e < 12; e++) vrcholHrany.push(-1);
      const slozky = new Map();
      for (let e = 0; e < 12; e++) {
        if (!prechod(e)) continue;
        const kor = najdi(e), [a, b] = HRANY[e], t = v[a] / (v[a] - v[b]), A = ROHY[a], B = ROHY[b];
        let sl = slozky.get(kor); if (!sl) { sl = [0, 0, 0, 0, []]; slozky.set(kor, sl); }
        sl[0] += A[0] + (B[0] - A[0]) * t; sl[1] += A[1] + (B[1] - A[1]) * t; sl[2] += A[2] + (B[2] - A[2]) * t; sl[3]++; sl[4].push(e);
      }
      for (const sl of slozky.values()) {
        const idx = poz.length / 3;
        poz.push(o[0] + (i + sl[0] / sl[3]) * h, o[1] + (j + sl[1] / sl[3]) * h, o[2] + (k + sl[2] / sl[3]) * h);
        for (const e of sl[4]) vrcholHrany[zac + e] = idx;
      }
    }
    const tri = [], P = poz;
    const ctyruhelnik = (a, b, c, d) => {   // kratší úhlopříčka; shodné (např. na rovině souměrnosti) → středový vrchol
      const d1 = (P[a * 3] - P[c * 3]) ** 2 + (P[a * 3 + 1] - P[c * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[c * 3 + 2]) ** 2;
      const d2 = (P[b * 3] - P[d * 3]) ** 2 + (P[b * 3 + 1] - P[d * 3 + 1]) ** 2 + (P[b * 3 + 2] - P[d * 3 + 2]) ** 2;
      if (Math.abs(d1 - d2) <= 1e-7 * (d1 + d2)) {
        const m = P.length / 3;
        for (let q = 0; q < 3; q++) P.push((P[a * 3 + q] + P[b * 3 + q] + P[c * 3 + q] + P[d * 3 + q]) / 4);
        tri.push(a, b, m, b, c, m, c, d, m, d, a, m);
      } else if (d1 < d2) tri.push(a, b, c, a, c, d); else tri.push(a, b, d, b, c, d);
    };
    const kroky = [1, sy, sz], rozm = [nx, ny, nz];
    const lokalni = (a, ul, wl) => a === 0 ? ul + 2 * wl : a === 1 ? 4 + wl + 2 * ul : 8 + ul + 2 * wl;
    // hrany ve směru osy a od vrstvy 0 (jinak by tvar u spodní hrany mřížky zůstal otevřený);
    // v kolmých osách potřebuje čtyřúhelník buňky idx−1 a idx → 1 ≤ idx ≤ rozm − 2
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const p = i + j * sy + k * sz, idx = [i, j, k];
      for (let a = 0; a < 3; a++) {
        const u0 = (a + 1) % 3, w0 = (a + 2) % 3;
        if (idx[a] >= rozm[a] - 1 || idx[u0] < 1 || idx[w0] < 1) continue;
        const v0 = hod[p], v1 = hod[p + kroky[a]];
        if ((v0 < 0) === (v1 < 0)) continue;
        const u = (a + 1) % 3, w = (a + 2) % 3, ctyri = [];
        for (const [du, dw] of [[-1, -1], [0, -1], [0, 0], [-1, 0]]) {
          const q = idx.slice(); q[u] += du; q[w] += dw;
          const z = zacatek[bun(q[0], q[1], q[2])];
          ctyri.push(z < 0 ? -1 : vrcholHrany[z + lokalni(a, du === -1 ? 1 : 0, dw === -1 ? 1 : 0)]);
        }
        const [c00, c10, c11, c01] = ctyri;
        if (c00 < 0 || c10 < 0 || c11 < 0 || c01 < 0) continue;
        if (v0 < 0) ctyruhelnik(c00, c10, c11, c01); else ctyruhelnik(c00, c01, c11, c10);
      }
    }
    return SCH.zrcadlo.kompaktni(poz, tri, new Uint8Array(poz.length).fill(255), new Float32Array(poz.length / 3));
  }

  /**
   * Mřížka z SDF funkce f(x, y, z) v obalu {min, max} s krokem h (+ okraj 2 buňky).
   * volby.symX: mřížka souměrná kolem x = 0 (souměrná SDF → přesně souměrná síť).
   * volby.hrube: nejdřív hrubá mřížka (krok 4h); body v buňkách daleko od povrchu se nepočítají.
   */
  function mrizkaZSdf(f, obal, h, volby = {}) {
    const H = volby.hrube ? 4 : 1;
    const n = [0, 1, 2].map(j => { let k = Math.ceil((obal.max[j] - obal.min[j]) / h) + 5; while ((k - 1) % H) k++; return k; });
    const [nx, ny, nz] = n;
    const o = obal.min.map((v, j) => v - 2 * h - ((n[j] - 1) * h - (obal.max[j] - obal.min[j]) - 4 * h) / 2 + (volby.posun ? volby.posun[j] * h : 0));
    if (volby.symX) o[0] = -(nx - 1) * h / 2;
    const N = nx * ny * nz, hod = new Float32Array(N), sy = nx, sz = nx * ny;
    const okraj = (i, j, k) => i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1;
    const spocti = (i, j, k) => { const v = f(o[0] + i * h, o[1] + j * h, o[2] + k * h); return okraj(i, j, k) ? Math.max(h, v) : v; };
    if (H === 1) {
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) hod[i + j * sy + k * sz] = spocti(i, j, k);
      return { hod, nx, ny, nz, pocatek: o, h };
    }
    // hrubá mřížka
    const cx = (nx - 1) / H + 1, cy = (ny - 1) / H + 1, cz = (nz - 1) / H + 1, hr = new Float32Array(cx * cy * cz);
    for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) hr[i + cx * (j + cy * k)] = spocti(i * H, j * H, k * H);
    const mez = 2 * H * h * Math.sqrt(3);     // Lipschitzova rezerva 2× (přibližné SDF, šum)
    for (let K = 0; K < cz - 1; K++) for (let J = 0; J < cy - 1; J++) for (let I = 0; I < cx - 1; I++) {
      let mn = Infinity, kl = 0, zp = 0;
      for (let q = 0; q < 8; q++) { const v = hr[(I + (q & 1)) + cx * ((J + ((q >> 1) & 1)) + cy * (K + (q >> 2)))]; mn = Math.min(mn, Math.abs(v)); if (v < 0) zp++; else kl++; }
      const daleko = (!zp || !kl) && mn > mez, znak = zp ? -1 : 1;
      for (let k = K * H; k <= K * H + H; k++) for (let j = J * H; j <= J * H + H; j++) for (let i = I * H; i <= I * H + H; i++) {
        const id = i + j * sy + k * sz;
        if (hod[id] !== 0) continue;           // už spočítaný (sdílená stěna buněk)
        hod[id] = daleko ? znak * mn : spocti(i, j, k);
        if (hod[id] === 0) hod[id] = 1e-9;
      }
    }
    return { hod, nx, ny, nz, pocatek: o, h };
  }

  /** Počet bodů mřížky pro síť a krok h (pro odhad paměti). */
  function velikostMrizky(sit, h) {
    const o = sit.obal(); return [0, 1, 2].reduce((s, j) => s * (Math.ceil((o.max[j] - o.min[j]) / h) + 7), 1);
  }

  /**
   * Znaménková vzdálenost od sítě na mřížce: vzdálenost přesně v úzkém pásu kolem povrchu, znaménko z čísla
   * ovinutí podél řádků mřížky (osa X): průsečík s trojúhelníkem přičte −sign(nₓ). Uvnitř = ovinutí ≠ 0, takže
   * samoprůniky a překrývající se části se sjednotí, správně otočená dutina (+1 −1 = 0) zůstane a celá
   * obrácená síť (STL s normálami dovnitř) se nevyprázdní.
   */
  function mrizkaZeSite(sit, h, prubeh, posun) {
    const ob = sit.obal(), o = ob.min.map((v, j) => v - 3 * h + (posun ? posun[j] * h : 0));
    const nx = Math.ceil((ob.max[0] - ob.min[0]) / h) + 7, ny = Math.ceil((ob.max[1] - ob.min[1]) / h) + 7, nz = Math.ceil((ob.max[2] - ob.min[2]) / h) + 7;
    const N = nx * ny * nz, sy = nx, sz = nx * ny;
    const dist = new Float32Array(N).fill(Infinity);
    const T = sit.tri, P = sit.poz, pas = 1.6 * h, q = [0, 0, 0], w = [0, 0, 0], p = [0, 0, 0];
    const rozm = [nx, ny, nz], radky = [new Array(ny * nz), new Array(nz * nx), new Array(nx * ny)];   // průsečíky řádků podél X, Y, Z: [poloha, změna ovinutí]
    const EPS = 1.3e-5;                     // posun řádků mimo hrany a vrcholy sítě
    for (let t = 0; t < sit.nT; t++) {
      const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === b) continue;
      const A = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], B = [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], C = [P[c * 3], P[c * 3 + 1], P[c * 3 + 2]];
      // 1) vzdálenost v pásu
      const i0 = Math.max(0, Math.floor((Math.min(A[0], B[0], C[0]) - pas - o[0]) / h)), i1 = Math.min(nx - 1, Math.ceil((Math.max(A[0], B[0], C[0]) + pas - o[0]) / h));
      const j0 = Math.max(0, Math.floor((Math.min(A[1], B[1], C[1]) - pas - o[1]) / h)), j1 = Math.min(ny - 1, Math.ceil((Math.max(A[1], B[1], C[1]) + pas - o[1]) / h));
      const k0 = Math.max(0, Math.floor((Math.min(A[2], B[2], C[2]) - pas - o[2]) / h)), k1 = Math.min(nz - 1, Math.ceil((Math.max(A[2], B[2], C[2]) + pas - o[2]) / h));
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        p[0] = o[0] + i * h; p[1] = o[1] + j * h; p[2] = o[2] + k * h;
        SCH.bodTrojuhelnik(p, P, a * 3, b * 3, c * 3, q, w);
        const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), id = i + j * sy + k * sz;
        if (d < dist[id]) dist[id] = d;
      }
      // 2) průsečíky řádků rovnoběžných s osami X, Y, Z (průmět do kolmé roviny) → číslo ovinutí po řádcích
      for (let ax = 0; ax < 3; ax++) {
        const u = (ax + 1) % 3, w = (ax + 2) % 3, n = rozm;
        const nA = (B[u] - A[u]) * (C[w] - A[w]) - (B[w] - A[w]) * (C[u] - A[u]);
        if (Math.abs(nA) < 1e-18) continue;
        const ju0 = Math.max(0, Math.ceil((Math.min(A[u], B[u], C[u]) - o[u]) / h - EPS)), ju1 = Math.min(n[u] - 1, Math.floor((Math.max(A[u], B[u], C[u]) - o[u]) / h - EPS));
        const kw0 = Math.max(0, Math.ceil((Math.min(A[w], B[w], C[w]) - o[w]) / h - EPS)), kw1 = Math.min(n[w] - 1, Math.floor((Math.max(A[w], B[w], C[w]) - o[w]) / h - EPS));
        for (let k = kw0; k <= kw1; k++) for (let j = ju0; j <= ju1; j++) {
          const y = o[u] + (j + EPS) * h, z = o[w] + (k + EPS) * h;
          const l1 = ((B[u] - y) * (C[w] - z) - (B[w] - z) * (C[u] - y)) / nA, l2 = ((C[u] - y) * (A[w] - z) - (C[w] - z) * (A[u] - y)) / nA, l3 = 1 - l1 - l2;
          if (l1 < 0 || l2 < 0 || l3 < 0) continue;
          const x = l1 * A[ax] + l2 * B[ax] + l3 * C[ax], r = j + k * n[u];
          (radky[ax][r] || (radky[ax][r] = [])).push(x, nA > 0 ? -1 : 1);
        }
      }
      if (prubeh && (t & 16383) === 0) prubeh(t / sit.nT * 0.8);
    }
    // hlasování: bod je uvnitř, když to tvrdí aspoň dvě osy (díra v otevřené síti pokazí jen řádky jedním směrem)
    const hlasy = new Uint8Array(N), krok = [1, sy, sz];
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3, w = (ax + 2) % 3, n = rozm;
      for (let k = 0; k < n[w]; k++) for (let j = 0; j < n[u]; j++) {
        const r = radky[ax][j + k * n[u]]; if (!r) continue;
        const body = []; for (let m = 0; m < r.length; m += 2) body.push([r[m], r[m + 1]]); body.sort((a, b) => a[0] - b[0]);
        let ov = 0, m = 0;
        for (let i = 0; i < n[ax]; i++) {
          const x = o[ax] + i * h;
          while (m < body.length && body[m][0] < x) ov += body[m++][1];
          if (ov !== 0) hlasy[i * krok[ax] + j * krok[u] + k * krok[w]]++;
        }
      }
    }
    const hod = new Float32Array(N);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const id = i + j * sy + k * sz, d = dist[id] === Infinity ? pas : Math.max(dist[id], 1e-6);
      const okraj = i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1;
      hod[id] = hlasy[id] >= 2 && !okraj ? -d : d;
    }
    return { hod, nx, ny, nz, pocatek: o, h };
  }

  /** Přenos masky a barvy z původní sítě (nejbližší bod, barycentricky); volitelně průmět na původní povrch. */
  function prenesAtributy(nova, puvodni, bvh, promitnout, maxD) {
    const T = puvodni.tri, P = nova.poz;
    for (let i = 0; i < nova.nV; i++) {
      const z = bvh.nejblizsi([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], maxD); if (!z) continue;
      const v = [T[z.tri * 3], T[z.tri * 3 + 1], T[z.tri * 3 + 2]];
      nova.maska[i] = puvodni.maska[v[0]] * z.b[0] + puvodni.maska[v[1]] * z.b[1] + puvodni.maska[v[2]] * z.b[2];
      for (let q = 0; q < 3; q++) nova.barva[i * 3 + q] = Math.round(puvodni.barva[v[0] * 3 + q] * z.b[0] + puvodni.barva[v[1] * 3 + q] * z.b[1] + puvodni.barva[v[2] * 3 + q] * z.b[2]);
      if (promitnout) { P[i * 3] = z.bod[0]; P[i * 3 + 1] = z.bod[1]; P[i * 3 + 2] = z.bod[2]; }
    }
  }

  /** Tangenciální vyrovnání (k průměru sousedů po povrchu) + průmět na původní povrch (jen do vzdálenosti maxD). */
  function vyrovnej(s, bvhPuvodni, kol, maxD) {
    const P = s.poz, N = s.nor, nb = new Int32Array(4096), nova = new Float32Array(s.nV * 3);
    for (let it = 0; it < kol; it++) {
      for (let i = 0; i < s.nV; i++) {
        const c = s.sousede(i, nb), o = i * 3;
        if (!c) { nova[o] = P[o]; nova[o + 1] = P[o + 1]; nova[o + 2] = P[o + 2]; continue; }
        let x = 0, y = 0, z = 0;
        for (let q = 0; q < c; q++) { const o2 = nb[q] * 3; x += P[o2]; y += P[o2 + 1]; z += P[o2 + 2]; }
        x = x / c - P[o]; y = y / c - P[o + 1]; z = z / c - P[o + 2];
        const dn = x * N[o] + y * N[o + 1] + z * N[o + 2];
        nova[o] = P[o] + (x - dn * N[o]) * 0.5; nova[o + 1] = P[o + 1] + (y - dn * N[o + 1]) * 0.5; nova[o + 2] = P[o + 2] + (z - dn * N[o + 2]) * 0.5;
      }
      for (let i = 0; i < s.nV; i++) {
        const q = bvhPuvodni ? bvhPuvodni.nejblizsi([nova[i * 3], nova[i * 3 + 1], nova[i * 3 + 2]], maxD) : null;
        const p = q ? q.bod : [nova[i * 3], nova[i * 3 + 1], nova[i * 3 + 2]];
        P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2];
      }
      s.normaly();
    }
  }

  /** Voxelový remesh: rovnoměrná uzavřená síť s krokem h (mm); sjednotí samoprůniky a překrývající se části. */
  /** Síťování s opakováním: nemanifoldní výsledek (nejednoznačná buňka) → mřížka posunutá o zlomek kroku. */
  const POSUNY = [null, [0.31, 0.17, 0.23], [0.57, 0.41, 0.13], [0.11, 0.73, 0.47]];
  function situjBezpecne(vyrobMrizku, symX) {
    let s = null, nej = null, nejN = Infinity;
    for (const p of POSUNY) {
      s = sitZMrizky(vyrobMrizku(p && symX ? [0, p[1], p[2]] : p));
      const n = s.nT ? s.kontrola().nemanifold : 0;
      if (!n) return s;
      if (n < nejN) { nej = s; nejN = n; }
    }
    return opravNemanifold(nej);     // poslední záchrana: oddělit dotýkající se plochy
  }
  /** Oddělí dotýkající se plochy – se spárováním trojúhelníků kolem hran se 4+ trojúhelníky (dvě tělesa
      dotýkající se hranou), nebo bez něj (stěna dotýkající se sama sebe); vrátí lepší výsledek. */
  function opravNemanifold(nej) {
    const vada = x => { const k = x.kontrola(); return k.otevrene + k.nemanifold; };
    const a = rozdelNemanifold(nej, true); if (!vada(a)) return a;
    const b = rozdelNemanifold(nej, false);
    return vada(b) < vada(a) ? b : a;
  }

  /**
   * Nemanifoldní vrcholy (víc „vějířů“ trojúhelníků, typicky dvě plochy dotýkající se v hraně) se zdvojí:
   * každý vějíř dostane vlastní kopii vrcholu → každá hrana má právě 2 trojúhelníky (plochy se jen dotýkají).
   */
  function rozdelNemanifold(sit, parovat = true) {
    const T = sit.tri, nV = sit.nV, H = new Map();
    const klic = (a, b) => a < b ? a * nV + b : b * nV + a;
    for (let t = 0; t < sit.nT; t++) for (let q = 0; q < 3; q++) {
      const k = klic(T[t * 3 + q], T[t * 3 + (q + 1) % 3]); const l = H.get(k); if (l) l.push(t); else H.set(k, [t]);
    }
    // hrany s víc než dvěma trojúhelníky (dvě tělesa se dotýkají hranou): trojúhelníky seřadit podle úhlu kolem
    // hrany a spárovat sousední dvojice, mezi kterými je hmota (normály obou míří ven z klínu mezi nimi)
    const P = sit.poz, par = new Map();
    for (const [k, l] of H) {
      if (!parovat || l.length <= 2 || l.length % 2) continue;
      const a = Math.floor(k / nV), b = k % nV;
      const e = [P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], el = Math.hypot(...e) || 1;
      e[0] /= el; e[1] /= el; e[2] /= el;
      const x = Math.abs(e[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d0 = x[0] * e[0] + x[1] * e[1] + x[2] * e[2];
      const X = [x[0] - d0 * e[0], x[1] - d0 * e[1], x[2] - d0 * e[2]], xl = Math.hypot(...X); X[0] /= xl; X[1] /= xl; X[2] /= xl;
      const Y = [e[1] * X[2] - e[2] * X[1], e[2] * X[0] - e[0] * X[2], e[0] * X[1] - e[1] * X[0]];
      const info = l.map(t => {
        let c = T[t * 3]; for (let q = 0; q < 3; q++) { const v = T[t * 3 + q]; if (v !== a && v !== b) c = v; }
        const d = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]];
        const u = [d[0] * X[0] + d[1] * X[1] + d[2] * X[2], d[0] * Y[0] + d[1] * Y[1] + d[2] * Y[2]];
        const A = T[t * 3] * 3, B = T[t * 3 + 1] * 3, C = T[t * 3 + 2] * 3;
        const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], vx = P[C] - P[A], vy = P[C + 1] - P[A + 1], vz = P[C + 2] - P[A + 2];
        const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        return { t, uhel: Math.atan2(u[1], u[0]), n: [n[0] * X[0] + n[1] * X[1] + n[2] * X[2], n[0] * Y[0] + n[1] * Y[1] + n[2] * Y[2]] };
      }).sort((p, q) => p.uhel - q.uhel);
      const m = info.length, skore = [0, 0];
      for (let s0 = 0; s0 < 2; s0++) for (let i = s0; i < m; i += 2) {
        const p = info[i], q = info[(i + 1) % m];
        let du = q.uhel - p.uhel; if (du <= 0) du += 2 * Math.PI;
        const st = p.uhel + du / 2, sm = [Math.cos(st), Math.sin(st)];     // osa klínu mezi p a q
        if (p.n[0] * sm[0] + p.n[1] * sm[1] < 0 && q.n[0] * sm[0] + q.n[1] * sm[1] < 0) skore[s0]++;
      }
      const s0 = skore[1] > skore[0] ? 1 : 0, mp = new Map();
      for (let i = s0; i < m; i += 2) { const p = info[i].t, q = info[(i + 1) % m].t; mp.set(p, q); mp.set(q, p); }
      par.set(k, mp);
    }
    const poz = Array.from(sit.poz.subarray(0, nV * 3)), barva = Array.from(sit.barva.subarray(0, nV * 3)), maska = Array.from(sit.maska.subarray(0, nV));
    const tri = Array.from(T.subarray(0, sit.nT * 3));
    for (let v = 0; v < nV; v++) {
      const hvezda = sit.vt[v]; if (hvezda.length < 2) continue;
      // vějíře: trojúhelníky u v spojené přes hrany (v, w) sdílené právě dvěma trojúhelníky
      const komp = new Map(); let c = 0;
      for (const t0 of hvezda) {
        if (komp.has(t0)) continue;
        const fronta = [t0]; komp.set(t0, c);
        while (fronta.length) {
          const t = fronta.pop();
          for (let q = 0; q < 3; q++) {
            const w = T[t * 3 + q]; if (w === v) continue;
            const kk = klic(v, w), l = H.get(kk); if (!l) continue;
            let sousedni;
            if (l.length === 2) sousedni = l[0] === t ? l[1] : l[0];
            else { const mp = par.get(kk); sousedni = mp && mp.get(t); }      // spárovaný přes hranu se 2k trojúhelníky
            if (sousedni !== undefined && !komp.has(sousedni)) { komp.set(sousedni, c); fronta.push(sousedni); }
          }
        }
        c++;
      }
      if (c < 2) continue;
      for (let k = 1; k < c; k++) {
        const nv = poz.length / 3;
        poz.push(poz[v * 3], poz[v * 3 + 1], poz[v * 3 + 2]); barva.push(barva[v * 3], barva[v * 3 + 1], barva[v * 3 + 2]); maska.push(maska[v]);
        for (const [t, kk] of komp) if (kk === k) for (let q = 0; q < 3; q++) if (tri[t * 3 + q] === v) tri[t * 3 + q] = nv;
      }
    }
    const s = SCH.Sit.zPoli(new Float32Array(poz), new Uint32Array(tri));
    s.barva.set(barva); s.maska.set(maska);
    return s;
  }

  function remesh(sit, h, prubeh) {
    if (!sit.zivych()) return sit.kopie();
    let nova = situjBezpecne(p => mrizkaZeSite(sit, h, prubeh, p), false);
    // tenká místa, kde se stěna sama dotýká (voxel větší než tloušťka): jednou zkusit jemnější mřížku
    if (nova.nT && nova.kontrola().nemanifold) {
      const jemnejsi = situjBezpecne(p => mrizkaZeSite(sit, h * 0.7, prubeh, p), false);
      if (jemnejsi.nT && !jemnejsi.kontrola().nemanifold) { nova = jemnejsi; h *= 0.7; }
    }
    if (prubeh) prubeh(0.9);
    const bvh = new SCH.Bvh(sit);
    prenesAtributy(nova, sit, bvh, false, h * 2);
    nova.normaly();
    vyrovnej(nova, bvh, 3, h * 1.5);        // surface nets dávají nepravidelné trojúhelníky
    SCH.topologie.opravDegenerovane(nova, null);
    SCH.topologie.kompaktuj(nova, []);
    nova.normaly();
    if (prubeh) prubeh(1);
    return nova;
  }

  /* ---------- Loopovo dělení ---------- */
  function deleni(sit, hladce = true) {
    const s = sit, T = s.tri, P = s.poz, nV = s.nV, nb = new Int32Array(4096);
    const poz = [], barva = [], maska = [], hrany = new Map();
    // sudé (původní) vrcholy
    for (let i = 0; i < nV; i++) {
      let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (hladce && s.vt[i].length) {
        const n = s.sousede(i, nb), beta = n === 3 ? 3 / 16 : 3 / (8 * n);
        let sx = 0, sy = 0, sz = 0; for (let q = 0; q < n; q++) { sx += P[nb[q] * 3]; sy += P[nb[q] * 3 + 1]; sz += P[nb[q] * 3 + 2]; }
        x = x * (1 - n * beta) + sx * beta; y = y * (1 - n * beta) + sy * beta; z = z * (1 - n * beta) + sz * beta;
      }
      poz.push(x, y, z); barva.push(s.barva[i * 3], s.barva[i * 3 + 1], s.barva[i * 3 + 2]); maska.push(s.maska[i]);
    }
    const lichy = (a, b) => {
      const k = a < b ? a * nV + b : b * nV + a; let j = hrany.get(k);
      if (j !== undefined) return j;
      j = poz.length / 3; hrany.set(k, j);
      const h1 = SCH.topologie.hranaTri(s, a, b), h2 = SCH.topologie.hranaTri(s, b, a);
      for (let q = 0; q < 3; q++) {
        let v = (P[a * 3 + q] + P[b * 3 + q]) / 2;
        if (hladce && h1 && h2) v = 3 / 8 * (P[a * 3 + q] + P[b * 3 + q]) + 1 / 8 * (P[h1[1] * 3 + q] + P[h2[1] * 3 + q]);
        poz.push(v); barva.push((s.barva[a * 3 + q] + s.barva[b * 3 + q]) >> 1);
      }
      maska.push((s.maska[a] + s.maska[b]) / 2);
      return j;
    };
    const tri = [];
    for (let t = 0; t < s.nT; t++) {
      const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === b) continue;
      const ab = lichy(a, b), bc = lichy(b, c), ca = lichy(c, a);
      tri.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    return SCH.zrcadlo.kompaktni(poz, tri, barva, maska);
  }

  /* ---------- QEM zjednodušení (Garland–Heckbert) ---------- */
  function zjednodus(sit, cil, prubeh) {
    const s = sit.kopie(), T = s.tri, P = s.poz, nV = s.nV;
    const Q = new Float64Array(nV * 10), n = [0, 0, 0];
    for (let t = 0; t < s.nT; t++) {
      const a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2]; if (a === b) continue;
      s.normalaT(t, n); const d = Math.hypot(n[0], n[1], n[2]); if (d < 1e-15) continue;
      const nx = n[0] / d, ny = n[1] / d, nz = n[2] / d, w = -(nx * P[a * 3] + ny * P[a * 3 + 1] + nz * P[a * 3 + 2]), plocha = d / 2;
      const K = [nx * nx, nx * ny, nx * nz, nx * w, ny * ny, ny * nz, ny * w, nz * nz, nz * w, w * w];
      for (const v of [a, b, c]) for (let q = 0; q < 10; q++) Q[v * 10 + q] += K[q] * plocha;
    }
    const verze = new Uint32Array(nV);
    const chyba = (q, x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
    const cena = (a, b) => {
      const q = new Float64Array(10); for (let k = 0; k < 10; k++) q[k] = Q[a * 10 + k] + Q[b * 10 + k];
      // optimum: řešit 3×3 soustavu; při špatné podmíněnosti nejlepší z a, b, středu
      const A = [q[0], q[1], q[2], q[1], q[4], q[5], q[2], q[5], q[7]], r = [-q[3], -q[6], -q[8]];
      const det = A[0] * (A[4] * A[8] - A[5] * A[7]) - A[1] * (A[3] * A[8] - A[5] * A[6]) + A[2] * (A[3] * A[7] - A[4] * A[6]);
      const kand = [[P[a * 3], P[a * 3 + 1], P[a * 3 + 2]], [P[b * 3], P[b * 3 + 1], P[b * 3 + 2]], [(P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2]];
      const sk = Math.abs(A[0]) + Math.abs(A[4]) + Math.abs(A[8]);
      if (Math.abs(det) > 1e-9 * sk * sk * sk) {
        const x = (r[0] * (A[4] * A[8] - A[5] * A[7]) - A[1] * (r[1] * A[8] - A[5] * r[2]) + A[2] * (r[1] * A[7] - A[4] * r[2])) / det;
        const y = (A[0] * (r[1] * A[8] - A[5] * r[2]) - r[0] * (A[3] * A[8] - A[5] * A[6]) + A[2] * (A[3] * r[2] - r[1] * A[6])) / det;
        const z = (A[0] * (A[4] * r[2] - r[1] * A[7]) - A[1] * (A[3] * r[2] - r[1] * A[6]) + r[0] * (A[3] * A[7] - A[4] * A[6])) / det;
        // optimum daleko od hrany (téměř rovná plocha) → nepoužít
        const L = Math.hypot(kand[0][0] - kand[1][0], kand[0][1] - kand[1][1], kand[0][2] - kand[1][2]);
        if (Math.hypot(x - kand[2][0], y - kand[2][1], z - kand[2][2]) < L * 2) kand.push([x, y, z]);
      }
      let nej = Infinity, pos = null;
      for (const p of kand) { const e = chyba(q, p[0], p[1], p[2]); if (e < nej) { nej = e; pos = p; } }
      return [Math.max(0, nej), pos];
    };
    // halda (min) hran
    const halda = [];
    const nahoru = i => { const x = halda[i]; while (i > 0) { const r = (i - 1) >> 1; if (halda[r][0] <= x[0]) break; halda[i] = halda[r]; i = r; } halda[i] = x; };
    const dolu = i => { const x = halda[i], n = halda.length; for (;;) { let l = 2 * i + 1; if (l >= n) break; if (l + 1 < n && halda[l + 1][0] < halda[l][0]) l++; if (halda[l][0] >= x[0]) break; halda[i] = halda[l]; i = l; } halda[i] = x; };
    const vloz = (a, b) => { const [c, p] = cena(a, b); halda.push([c, a, b, verze[a], verze[b], p]); nahoru(halda.length - 1); };
    const vyjmi = () => { const x = halda[0], y = halda.pop(); if (halda.length) { halda[0] = y; dolu(0); } return x; };
    const videne = new Set();
    for (let t = 0; t < s.nT; t++) for (let q = 0; q < 3; q++) {
      const a = T[t * 3 + q], b = T[t * 3 + (q + 1) % 3]; if (a === b) continue;
      const k = a < b ? a * nV + b : b * nV + a; if (videne.has(k)) continue; videne.add(k); vloz(a, b);
    }
    let zive = s.zivych(); const start = zive, nb1 = new Int32Array(4096), nb2 = new Int32Array(4096);
    while (zive > cil && halda.length) {
      const [, a, b, va, vb, p] = vyjmi();
      if (va !== verze[a] || vb !== verze[b] || !s.vt[a].length || !s.vt[b].length) continue;
      const z = SCH.topologie.sluc(s, a, b, nb1, nb2, p);
      if (!z) continue;
      zive -= 2; verze[a]++; verze[b]++;
      for (let k = 0; k < 10; k++) Q[a * 10 + k] += Q[b * 10 + k];
      const c = s.sousede(a, nb1); for (let k = 0; k < c; k++) vloz(a, nb1[k]);
      if (prubeh && (zive & 4095) === 0) prubeh((start - zive) / (start - cil));
    }
    SCH.topologie.kompaktuj(s, []);
    s.normaly();
    return s;
  }

  SCH.remesh = { vyrovnej, situjBezpecne, rozdelNemanifold, opravNemanifold, sitZMrizky, mrizkaZSdf, mrizkaZeSite, velikostMrizky, remesh, prenesAtributy, deleni, zjednodus };
})();
