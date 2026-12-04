/* ============================================================
   sochar/jadro/zrcadlo.js – zrcadlení Sochařské dílny (bez DOM, běží i v node).
   Rámec symetrie: střed o + tři ortonormální osy (lokální osy těla, výchozí = svět).
   - transformace(): afinní zobrazení p' = M (p − o) + o pro živou symetrii (zrcadlení podle os × radiálně N×)
   - symetrizuj(): řez rovinou, zrcadlová kopie, sešití švu → přesně souměrná uzavřená síť
   - nesoumernost(): odchylka každého vrcholu od zrcadlového obrazu povrchu (mm, se znaménkem)
   - srovnejSoumernost(), zrcadliAtribut() (maska, barva), prevrat()
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};
  const OSY = ['x', 'y', 'z'];

  const nasob = (A, B) => { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; };
  const JEDNOTKOVA = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  function zrcadloMatice(a) { return [1 - 2 * a[0] * a[0], -2 * a[0] * a[1], -2 * a[0] * a[2], -2 * a[1] * a[0], 1 - 2 * a[1] * a[1], -2 * a[1] * a[2], -2 * a[2] * a[0], -2 * a[2] * a[1], 1 - 2 * a[2] * a[2]]; }
  function rotaceMatice(a, u) {
    const c = Math.cos(u), s = Math.sin(u), t = 1 - c, [x, y, z] = a;
    return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
  }

  class Zrcadlo {
    constructor(o = {}) {
      this.stred = [0, 0, 0];
      this.osy = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      this.aktivni = { x: true, y: false, z: false };
      this.radialne = 0;        // 0/1 = vypnuto, N ≥ 2 = N kopií kolem osy radOsa
      this.radOsa = 1;
      Object.assign(this, o);
    }
    zapnuto() { return this.aktivni.x || this.aktivni.y || this.aktivni.z || this.radialne > 1; }

    /** Seznam afinních zobrazení {M (3×3 po řádcích), znak (det: −1 = zrcadlí)}; první je identita. */
    transformace() {
      let mapy = [{ M: JEDNOTKOVA, znak: 1 }];
      OSY.forEach((k, i) => {
        if (!this.aktivni[k]) return;
        const Z = zrcadloMatice(this.osy[i]);
        mapy = mapy.concat(mapy.map(m => ({ M: nasob(Z, m.M), znak: -m.znak })));
      });
      if (this.radialne > 1) {
        const vse = [];
        for (let k = 0; k < this.radialne; k++) {
          const R = rotaceMatice(this.osy[this.radOsa], k / this.radialne * Math.PI * 2);
          for (const m of mapy) vse.push({ M: nasob(R, m.M), znak: m.znak });
        }
        mapy = vse;
      }
      // shodné mapy jen jednou (např. zrcadlo X·Z = otočení o 180° při radiálně sudém N) – jinak dvojnásobná síla
      const videne = new Set();
      return mapy.filter(m => { const k = m.M.map(v => Math.round(v * 1e6)).join(); if (videne.has(k)) return false; videne.add(k); return true; });
    }
    /** Zobrazí bod p mapou m. */
    bod(p, m) {
      const o = this.stred, x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2], M = m.M;
      return [M[0] * x + M[1] * y + M[2] * z + o[0], M[3] * x + M[4] * y + M[5] * z + o[1], M[6] * x + M[7] * y + M[8] * z + o[2]];
    }
    /** Inverze: bod / vektor z obrazu mapy m zpět do výchozího rámce (M je ortogonální → Mᵀ). */
    zpet(p, m) { const o = this.stred, M = m.M, x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2]; return [M[0] * x + M[3] * y + M[6] * z + o[0], M[1] * x + M[4] * y + M[7] * z + o[1], M[2] * x + M[5] * y + M[8] * z + o[2]]; }
    vektorZpet(v, m) { const M = m.M; return [M[0] * v[0] + M[3] * v[1] + M[6] * v[2], M[1] * v[0] + M[4] * v[1] + M[7] * v[2], M[2] * v[0] + M[5] * v[1] + M[8] * v[2]]; }
    /** Zobrazí vektor (normálu, posun) mapou m. */
    vektor(v, m) { const M = m.M; return [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]]; }
    /** Zrcadlový obraz bodu podle jedné osy rámce (index 0..2). */
    zrcadli(p, osa) {
      const a = this.osy[osa], o = this.stred, d = 2 * ((p[0] - o[0]) * a[0] + (p[1] - o[1]) * a[1] + (p[2] - o[2]) * a[2]);
      return [p[0] - d * a[0], p[1] - d * a[1], p[2] - d * a[2]];
    }
    /** Znaménková vzdálenost od roviny osy. */
    strana(p, osa) { const a = this.osy[osa], o = this.stred; return (p[0] - o[0]) * a[0] + (p[1] - o[1]) * a[1] + (p[2] - o[2]) * a[2]; }
  }

  /* ---------- Symetrizovat: řez rovinou, kopie, sešití ---------- */
  /**
   * @param zdroj +1 = zachovat kladnou stranu osy (+X → −X), −1 = zápornou
   * @param prichyt vrcholy blíž rovině než prichyt × průměrná hrana se posunou na rovinu (bez úzkých trojúhelníků)
   * Vrátí novou síť (SCH.Sit) – stará zůstane beze změny.
   */
  function symetrizuj(sit, zrc, osa = 0, zdroj = 1, prichyt = 0.2) {
    const P = sit.poz, T = sit.tri, nV = sit.nV, a = zrc.osy[osa], o = zrc.stred;
    const hrana = sit.delkaHran(), eps = hrana * prichyt;
    // vzdálenosti (ve směru zdroje) a přichycení
    const s = new Float64Array(nV), poz = [], barva = [], maska = [];
    const nove = new Int32Array(nV).fill(-1);
    const naRovine = [];   // index nové sítě → true
    for (let i = 0; i < nV; i++) {
      let d = ((P[i * 3] - o[0]) * a[0] + (P[i * 3 + 1] - o[1]) * a[1] + (P[i * 3 + 2] - o[2]) * a[2]) * zdroj;
      if (Math.abs(d) < eps) d = 0;
      s[i] = d;
    }
    const pridej = (x, y, z, b, m, rovina) => {
      const j = poz.length / 3; poz.push(x, y, z); barva.push(b[0], b[1], b[2]); maska.push(m); naRovine.push(rovina); return j;
    };
    const vrchol = i => {
      if (nove[i] >= 0) return nove[i];
      let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      if (s[i] === 0) {   // přesně na rovinu
        const d = (x - o[0]) * a[0] + (y - o[1]) * a[1] + (z - o[2]) * a[2];
        x -= d * a[0]; y -= d * a[1]; z -= d * a[2];
      }
      return nove[i] = pridej(x, y, z, [sit.barva[i * 3], sit.barva[i * 3 + 1], sit.barva[i * 3 + 2]], sit.maska[i], s[i] === 0);
    };
    const pruseciky = new Map();
    const prusecik = (i, j) => {
      const k = i < j ? i * nV + j : j * nV + i;
      let r = pruseciky.get(k); if (r !== undefined) return r;
      const t = s[i] / (s[i] - s[j]);
      let x = P[i * 3] + (P[j * 3] - P[i * 3]) * t, y = P[i * 3 + 1] + (P[j * 3 + 1] - P[i * 3 + 1]) * t, z = P[i * 3 + 2] + (P[j * 3 + 2] - P[i * 3 + 2]) * t;
      const d = (x - o[0]) * a[0] + (y - o[1]) * a[1] + (z - o[2]) * a[2]; x -= d * a[0]; y -= d * a[1]; z -= d * a[2];
      const b = [0, 1, 2].map(q => Math.round(sit.barva[i * 3 + q] + (sit.barva[j * 3 + q] - sit.barva[i * 3 + q]) * t));
      r = pridej(x, y, z, b, sit.maska[i] + (sit.maska[j] - sit.maska[i]) * t, true);
      pruseciky.set(k, r); return r;
    };
    const tri = [];
    for (let t = 0; t < sit.nT; t++) {
      const v = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], d = v.map(i => s[i]);
      if (d[0] <= 0 && d[1] <= 0 && d[2] <= 0) continue;   // celý na zahozené straně nebo v rovině
      const poly = [];
      for (let k = 0; k < 3; k++) {
        const i = v[k], j = v[(k + 1) % 3], di = d[k], dj = d[(k + 1) % 3];
        if (di >= 0) poly.push(vrchol(i));
        if ((di > 0 && dj < 0) || (di < 0 && dj > 0)) poly.push(prusecik(i, j));
      }
      for (let k = 1; k + 1 < poly.length; k++) {
        const A = poly[0], B = poly[k], C = poly[k + 1];
        if (A !== B && B !== C && A !== C && !(naRovine[A] && naRovine[B] && naRovine[C])) tri.push(A, B, C);
      }
    }
    // zrcadlová kopie: vrcholy mimo rovinu se zdvojí, trojúhelníky s obráceným pořadím
    const n0 = poz.length / 3, zrc2 = new Int32Array(n0);
    for (let j = 0; j < n0; j++) {
      if (naRovine[j]) { zrc2[j] = j; continue; }
      const p = zrc.zrcadli([poz[j * 3], poz[j * 3 + 1], poz[j * 3 + 2]], osa);
      zrc2[j] = pridej(p[0], p[1], p[2], [barva[j * 3], barva[j * 3 + 1], barva[j * 3 + 2]], maska[j], false);
    }
    const nT0 = tri.length / 3;
    for (let t = 0; t < nT0; t++) tri.push(zrc2[tri[t * 3]], zrc2[tri[t * 3 + 2]], zrc2[tri[t * 3 + 1]]);
    return kompaktni(poz, tri, barva, maska);
  }

  /** Síť z polí bez nepoužitých vrcholů (vrcholy, které nenese žádný trojúhelník). */
  function kompaktni(poz, tri, barva, maska) {
    const n = poz.length / 3, mapa = new Int32Array(n).fill(-1); let m = 0;
    for (const v of tri) if (mapa[v] < 0) mapa[v] = -2;
    for (let i = 0; i < n; i++) if (mapa[i] === -2) mapa[i] = m++;
    const P = new Float32Array(m * 3), B = new Uint8Array(m * 3), M = new Float32Array(m);
    for (let i = 0; i < n; i++) {
      const j = mapa[i]; if (j < 0) continue;
      P[j * 3] = poz[i * 3]; P[j * 3 + 1] = poz[i * 3 + 1]; P[j * 3 + 2] = poz[i * 3 + 2];
      B[j * 3] = barva[i * 3]; B[j * 3 + 1] = barva[i * 3 + 1]; B[j * 3 + 2] = barva[i * 3 + 2]; M[j] = maska[i];
    }
    const nova = SCH.Sit.zPoli(P, Uint32Array.from(tri, v => mapa[v]));
    nova.barva.set(B); nova.maska.set(M);
    return nova;
  }

  /* ---------- nesouměrnost ---------- */
  /** Pro každý vrchol: znaménková vzdálenost jeho zrcadlového obrazu od povrchu (mm). Kladná = druhá strana je tu „menší“. */
  function nesoumernost(sit, bvh, zrc, osa = 0, maxR = Infinity) {
    const P = sit.poz, d = new Float32Array(sit.nV), n = [0, 0, 0];
    for (let i = 0; i < sit.nV; i++) {
      if (sit.vt && !sit.vt[i].length) continue;      // mrtvý vrchol (stará poloha) – nepočítat, nafoukl by stupnici
      const m = zrc.zrcadli([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], osa), z = bvh.nejblizsi(m, maxR);
      if (!z) { d[i] = NaN; continue; }
      sit.normalaT(z.tri, n);
      const zn = (m[0] - z.bod[0]) * n[0] + (m[1] - z.bod[1]) * n[1] + (m[2] - z.bod[2]) * n[2];
      d[i] = zn >= 0 ? z.d : -z.d;
    }
    return d;
  }

  /** Nesouměrnost jen pro zadané vrcholy (iterovatelné) → Map(vrchol → hodnota). */
  function nesoumernostVrcholu(sit, bvh, zrc, osa, vrcholy) {
    const P = sit.poz, n = [0, 0, 0], vys = new Map();
    for (const i of vrcholy) {
      if (sit.vt && !sit.vt[i].length) { vys.set(i, 0); continue; }
      const m = zrc.zrcadli([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], osa), z = bvh.nejblizsi(m);
      if (!z) { vys.set(i, NaN); continue; }
      sit.normalaT(z.tri, n);
      const zn = (m[0] - z.bod[0]) * n[0] + (m[1] - z.bod[1]) * n[1] + (m[2] - z.bod[2]) * n[2];
      vys.set(i, zn >= 0 ? z.d : -z.d);
    }
    return vys;
  }

  /**
   * Srovná nesouměrnost: každý vrchol se posune k zrcadlovému obrazu protější strany.
   * sila 0..1 (1 = až do poloviny – obě strany se potkají), maska chrání zamaskovaná místa.
   * Vrátí pole dotčených vrcholů. Nová místa počítá z původního stavu (Jacobi).
   */
  function srovnejSoumernost(sit, bvh, zrc, osa = 0, sila = 1, maska = true) {
    const P = sit.poz, nV = sit.nV, cil = new Float32Array(nV * 3), dotcene = [];
    for (let i = 0; i < nV; i++) {
      const w = sila * 0.5 * (maska ? 1 - sit.maska[i] : 1);
      cil[i * 3] = P[i * 3]; cil[i * 3 + 1] = P[i * 3 + 1]; cil[i * 3 + 2] = P[i * 3 + 2];
      if (w <= 0 || (sit.vt && !sit.vt[i].length)) continue;      // mrtvé vrcholy (dynamická topologie) ne
      const m = zrc.zrcadli([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], osa), z = bvh.nejblizsi(m);
      if (!z) continue;
      const q = zrc.zrcadli(z.bod, osa);
      cil[i * 3] += (q[0] - P[i * 3]) * w; cil[i * 3 + 1] += (q[1] - P[i * 3 + 1]) * w; cil[i * 3 + 2] += (q[2] - P[i * 3 + 2]) * w;
      dotcene.push(i);
    }
    for (const i of dotcene) { P[i * 3] = cil[i * 3]; P[i * 3 + 1] = cil[i * 3 + 1]; P[i * 3 + 2] = cil[i * 3 + 2]; }
    return dotcene;
  }

  /**
   * Srovnání souměrnosti jen pro zadané vrcholy (po tahu s dynamickou topologií): polovina cesty k obrazu.
   * vaha(i) 0..1 = podíl posunu (výchozí 1), maxOdchylka = větší rozdíl stran se nesrovnává (záměrná nesouměrnost).
   */
  function srovnejSoumernostVrcholu(sit, bvh, zrc, osa, vrcholy, vaha = null, maxOdchylka = Infinity) {
    const P = sit.poz, cil = [];
    for (const i of vrcholy) {
      const w = vaha ? vaha(i) : 1; if (!(w > 0)) continue;
      const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], z = bvh.nejblizsi(zrc.zrcadli(p, osa)); if (!z) continue;
      const q = zrc.zrcadli(z.bod, osa), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      if (d > maxOdchylka) continue;
      const f = 0.5 * w * (maxOdchylka < Infinity ? 1 - d / maxOdchylka : 1);     // plynule k nule u meze → bez schodu
      if (f <= 0) continue;
      cil.push([i, p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]);
    }
    for (const [i, x, y, z] of cil) { P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; }
    return cil.length;
  }

  /** Zrcadlí masku nebo barvu ze zdrojové strany na protější (barycentricky z nejbližšího trojúhelníku). */
  function zrcadliAtribut(sit, bvh, zrc, osa, druh, zdroj = 1) {
    const P = sit.poz, T = sit.tri, A = druh === 'maska' ? sit.maska : sit.barva, k = druh === 'maska' ? 1 : 3;
    const nove = [], dotcene = [];
    for (let i = 0; i < sit.nV; i++) {
      if (sit.vt && !sit.vt[i].length) continue;
      const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
      if (zrc.strana(p, osa) * zdroj >= 0) continue;
      const z = bvh.nejblizsi(zrc.zrcadli(p, osa)); if (!z) continue;
      const v = [T[z.tri * 3], T[z.tri * 3 + 1], T[z.tri * 3 + 2]], hod = [];
      for (let q = 0; q < k; q++) hod.push(A[v[0] * k + q] * z.b[0] + A[v[1] * k + q] * z.b[1] + A[v[2] * k + q] * z.b[2]);
      nove.push([i, hod]); dotcene.push(i);
    }
    for (const [i, hod] of nove) for (let q = 0; q < k; q++) A[i * k + q] = k === 3 ? Math.round(hod[q]) : hod[q];
    return dotcene;
  }

  /** Převrátí sochu podle roviny osy (pořadí vrcholů trojúhelníků se obrátí, normály míří dál ven). */
  function prevrat(sit, zrc, osa = 0) {
    const P = sit.poz, T = sit.tri;
    for (let i = 0; i < sit.nV; i++) { const p = zrc.zrcadli([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], osa); P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2]; }
    for (let t = 0; t < sit.nT; t++) { const x = T[t * 3 + 1]; T[t * 3 + 1] = T[t * 3 + 2]; T[t * 3 + 2] = x; }
    sit.sousednosti(); sit.normaly();
  }

  /** Nejmenší úhel trojúhelníků ve stupních (kontrola kvality švu). */
  function nejmensiUhel(sit) {
    const P = sit.poz, T = sit.tri; let min = 180;
    for (let t = 0; t < sit.nT; t++) {
      const v = [T[t * 3] * 3, T[t * 3 + 1] * 3, T[t * 3 + 2] * 3];
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3];
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
        const cos = (ux * wx + uy * wy + uz * wz) / (Math.hypot(ux, uy, uz) * Math.hypot(wx, wy, wz) || 1);
        min = Math.min(min, Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI);
      }
    }
    return min;
  }

  /* ---------- hledání roviny souměrnosti (importované modely) ---------- */
  /** Vlastní vektory symetrické matice 3×3 (Jacobi) → sloupce [v0, v1, v2]. */
  function vlastniVektory(A) {
    const a = A.map(r => r.slice()), V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let it = 0; it < 30; it++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-12) continue;
      const th = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]), c = Math.cos(th), sn = Math.sin(th);
      for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - sn * y; a[k][q] = sn * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - sn * y; a[q][k] = sn * x + c * y; }
      for (let k = 0; k < 3; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - sn * y; V[k][q] = sn * x + c * y; }
    }
    return [0, 1, 2].map(j => [V[0][j], V[1][j], V[2][j]]);
  }
  /**
   * Najde rovinu zrcadlové souměrnosti sítě. Vrátí {stred, normala, osy (rámec s osou X = normála),
   * odchylka (mm, průměr), relativni (odchylka / velikost)}.
   */
  function najdiRovinu(sit, bvh) {
    const P = sit.poz, krok = Math.max(1, Math.floor(sit.nV / 700)), vz = [];
    for (let i = 0; i < sit.nV; i += krok) if (sit.vt[i].length) vz.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
    if (vz.length < 4) return null;
    const c = [0, 1, 2].map(j => vz.reduce((x, p) => x + p[j], 0) / vz.length);
    const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const p of vz) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += (p[i] - c[i]) * (p[j] - c[j]);
    const o = sit.obal(), vel = Math.hypot(o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]), maxR = vel * 0.15;
    const skore = (st, n) => {
      let s = 0;
      for (const p of vz) {
        const d = 2 * ((p[0] - st[0]) * n[0] + (p[1] - st[1]) * n[1] + (p[2] - st[2]) * n[2]);
        const z = bvh.nejblizsi([p[0] - d * n[0], p[1] - d * n[1], p[2] - d * n[2]], maxR);
        s += z ? z.d : maxR;
      }
      return s / vz.length;
    };
    const norm = v => { const d = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / d, v[1] / d, v[2] / d]; };
    const stredObalu = [0, 1, 2].map(j => (o.min[j] + o.max[j]) / 2);
    let nej = null;
    for (const n of [...vlastniVektory(C), [1, 0, 0], [0, 1, 0], [0, 0, 1]]) for (const st of [c, stredObalu]) {
      const sk = skore(st, n); if (!nej || sk < nej.sk) nej = { sk, n: norm(n), st: st.slice() };
    }
    // zpřesnění: natočení normály kolem dvou kolmých os a posun roviny
    for (const krokU of [6, 3, 1.5, 0.7, 0.3]) {
      const u = krokU * Math.PI / 180, ds = vel * krokU / 300;
      for (let opak = 0; opak < 6; opak++) {
        let lepsi = false;
        const a = norm(Math.abs(nej.n[1]) < 0.9 ? [nej.n[2], 0, -nej.n[0]] : [0, nej.n[2], -nej.n[1]]);
        const b = [nej.n[1] * a[2] - nej.n[2] * a[1], nej.n[2] * a[0] - nej.n[0] * a[2], nej.n[0] * a[1] - nej.n[1] * a[0]];
        const kand = [];
        for (const os of [a, b]) for (const z of [-1, 1]) { const R = rotaceMatice(os, z * u); kand.push({ n: norm([R[0] * nej.n[0] + R[1] * nej.n[1] + R[2] * nej.n[2], R[3] * nej.n[0] + R[4] * nej.n[1] + R[5] * nej.n[2], R[6] * nej.n[0] + R[7] * nej.n[1] + R[8] * nej.n[2]]), st: nej.st }); }
        for (const z of [-1, 1]) kand.push({ n: nej.n, st: nej.st.map((x, j) => x + z * ds * nej.n[j]) });
        for (const k of kand) { const sk = skore(k.st, k.n); if (sk < nej.sk - 1e-9) { nej = { sk, n: k.n, st: k.st }; lepsi = true; } }
        if (!lepsi) break;
      }
    }
    // rámec: osa X = normála roviny, osa Y co nejblíž svislé
    let n = nej.n; if (n[0] < 0) n = n.map(x => -x);
    const y0 = Math.abs(n[1]) < 0.95 ? [0, 1, 0] : [0, 0, 1], d = y0[0] * n[0] + y0[1] * n[1] + y0[2] * n[2];
    const ay = norm([y0[0] - d * n[0], y0[1] - d * n[1], y0[2] - d * n[2]]), az = [n[1] * ay[2] - n[2] * ay[1], n[2] * ay[0] - n[0] * ay[2], n[0] * ay[1] - n[1] * ay[0]];
    return { stred: nej.st, normala: n, osy: [n, ay, az], odchylka: nej.sk, relativni: nej.sk / vel };
  }

  SCH.Zrcadlo = Zrcadlo;
  SCH.zrcadlo = { srovnejSoumernostVrcholu, nesoumernostVrcholu, najdiRovinu, kompaktni, symetrizuj, nesoumernost, srovnejSoumernost, zrcadliAtribut, prevrat, nejmensiUhel, rotaceMatice };
})();
