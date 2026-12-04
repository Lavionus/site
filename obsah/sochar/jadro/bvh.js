/* ============================================================
   sochar/jadro/bvh.js – strom obalových kvádrů (AABB) nad trojúhelníky sítě.
   - paprsek(o, d) → nejbližší zásah {t, tri, bod}
   - koule(c, r) → indexy vrcholů v dosahu (do this.vysl, vrátí počet)
   - refit(trojuhelniky) → přepočet obalů jen u dotčených listů a jejich předků
   - navic: nové trojúhelníky během tahu (dynamická topologie) se procházejí lineárně;
     strom se znovu postaví (postav()), až jich je moc (Tah – během tahu i před dorovnáním souměrnosti).
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};
  const LIST = 8;   // max. trojúhelníků v listu

  class Bvh {
    constructor(sit) { this.sit = sit; this.vysl = new Int32Array(4096); this.postav(); }

    postav() {
      const s = this.sit, nT = s.nT, T = s.tri, P = s.poz;
      const maxU = 2 * nT + 2;   // nejhorší případ: list po jednom trojúhelníku
      this.min = new Float32Array(maxU * 3); this.max = new Float32Array(maxU * 3);
      this.lev = new Int32Array(maxU); this.zac = new Int32Array(maxU); this.poc = new Int32Array(maxU); this.rodic = new Int32Array(maxU);
      this.idx = new Uint32Array(nT); this.list = new Int32Array(s.kapT).fill(-1);
      this.razN = new Uint32Array(maxU); this.raz = 0;
      const C = new Float32Array(nT * 3);
      for (let t = 0; t < nT; t++) {
        this.idx[t] = t;
        const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
        for (let j = 0; j < 3; j++) C[t * 3 + j] = (P[a + j] + P[b + j] + P[c + j]) / 3;
      }
      this.nU = 0; this.navic = [];
      const zasobnik = [[0, nT, -1]];
      const koren = this._novy(-1);
      zasobnik[0].push(koren);
      while (zasobnik.length) {
        const [z, k, , u] = zasobnik.pop();
        this.zac[u] = z; this.poc[u] = k - z;
        if (k - z <= LIST) { this.lev[u] = -1; this._obalUzlu(u); for (let i = z; i < k; i++) this.list[this.idx[i]] = u; continue; }
        // dělení v polovině obalu těžišť podle nejdelší osy (rozdělení na místě)
        let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
        for (let i = z; i < k; i++) { const o = this.idx[i] * 3; for (let j = 0; j < 3; j++) { const v = C[o + j]; if (v < mn[j]) mn[j] = v; if (v > mx[j]) mx[j] = v; } }
        let osa = 0; if (mx[1] - mn[1] > mx[osa] - mn[osa]) osa = 1; if (mx[2] - mn[2] > mx[osa] - mn[osa]) osa = 2;
        const hr = (mn[osa] + mx[osa]) / 2;
        let i = z, j = k - 1;
        while (i <= j) {
          if (C[this.idx[i] * 3 + osa] < hr) i++;
          else { const x = this.idx[i]; this.idx[i] = this.idx[j]; this.idx[j] = x; j--; }
        }
        let m = i;
        if (m === z || m === k) m = (z + k) >> 1;   // všechna těžiště na jednom místě
        const l = this._novy(u), r = this._novy(u);
        this.lev[u] = l;   // pravý potomek = l + 1
        zasobnik.push([z, m, 0, l], [m, k, 0, r]);
      }
      // vnitřní uzly zdola z potomků (potomek má vždy vyšší index než rodič)
      for (let u = this.nU - 1; u >= 0; u--) if (this.lev[u] >= 0) this._obalZPotomku(u);
    }
    _novy(rodic) { const u = this.nU++; this.rodic[u] = rodic; this.lev[u] = -1; return u; }

    _obalUzlu(u) {
      const T = this.sit.tri, P = this.sit.poz, mn = this.min, mx = this.max, o = u * 3;
      mn[o] = mn[o + 1] = mn[o + 2] = Infinity; mx[o] = mx[o + 1] = mx[o + 2] = -Infinity;
      for (let i = this.zac[u], k = i + this.poc[u]; i < k; i++) {
        const t = this.idx[i] * 3;
        for (let v = 0; v < 3; v++) {
          const p = T[t + v] * 3;
          for (let j = 0; j < 3; j++) { const x = P[p + j]; if (x < mn[o + j]) mn[o + j] = x; if (x > mx[o + j]) mx[o + j] = x; }
        }
      }
    }
    _obalZPotomku(u) {
      const l = this.lev[u] * 3, r = l + 3, o = u * 3, mn = this.min, mx = this.max;
      for (let j = 0; j < 3; j++) { mn[o + j] = Math.min(mn[l + j], mn[r + j]); mx[o + j] = Math.max(mx[l + j], mx[r + j]); }
    }

    /** Přepočet obalů po posunu vrcholů dotčených trojúhelníků (pole indexů, počet n). */
    refit(tri, n) {
      if (++this.raz >= 0xffffffff) { this.razN.fill(0); this.raz = 1; }
      const r = this.raz, R = this.razN, listy = [];
      for (let k = 0; k < n; k++) { const u = this.list[tri[k]]; if (u >= 0 && R[u] !== r) { R[u] = r; listy.push(u); } }
      if (++this.raz >= 0xffffffff) { this.razN.fill(0); this.raz = 1; }
      const r2 = this.raz; let vrstva = [];
      for (const u of listy) { this._obalUzlu(u); const p = this.rodic[u]; if (p >= 0 && R[p] !== r2) { R[p] = r2; vrstva.push(p); } }
      // předky přepočítat zdola nahoru: seřadit sestupně podle indexu (potomek má vždy vyšší index než rodič)
      const predci = [];
      while (vrstva.length) {
        const dalsi = [];
        for (const u of vrstva) { predci.push(u); const p = this.rodic[u]; if (p >= 0 && R[p] !== r2) { R[p] = r2; dalsi.push(p); } }
        vrstva = dalsi;
      }
      predci.sort((a, b) => b - a);
      for (const u of predci) this._obalZPotomku(u);
    }

    /** Paprsek z bodu o ve směru d (nemusí být jednotkový). Vrátí {t, tri, bod} nebo null. */
    paprsek(o, d) {
      const T = this.sit.tri, P = this.sit.poz, mn = this.min, mx = this.max;
      // nulová složka směru → velké číslo místo ∞ (jinak 0 × ∞ = NaN a uzel by se přeskočil)
      const ix = 1 / (d[0] || 1e-30), iy = 1 / (d[1] || 1e-30), iz = 1 / (d[2] || 1e-30);
      let nejT = Infinity, nejTri = -1;
      const testTri = t => {
        const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
        const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
        const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
        const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-14) return;
        const inv = 1 / det, sx = o[0] - P[a], sy = o[1] - P[a + 1], sz = o[2] - P[a + 2];
        const u = (sx * px + sy * py + sz * pz) * inv; if (u < -1e-9 || u > 1 + 1e-9) return;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (v < -1e-9 || u + v > 1 + 1e-9) return;
        const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (tt > 1e-9 && tt < nejT) { nejT = tt; nejTri = t; }
      };
      const zas = [0];
      while (zas.length) {
        const u = zas.pop(), b = u * 3;
        let t0 = (mn[b] - o[0]) * ix, t1 = (mx[b] - o[0]) * ix; let tmin = Math.min(t0, t1), tmax = Math.max(t0, t1);
        t0 = (mn[b + 1] - o[1]) * iy; t1 = (mx[b + 1] - o[1]) * iy; tmin = Math.max(tmin, Math.min(t0, t1)); tmax = Math.min(tmax, Math.max(t0, t1));
        t0 = (mn[b + 2] - o[2]) * iz; t1 = (mx[b + 2] - o[2]) * iz; tmin = Math.max(tmin, Math.min(t0, t1)); tmax = Math.min(tmax, Math.max(t0, t1));
        if (!(tmax >= Math.max(tmin, 0)) || tmin > nejT) continue;
        if (this.lev[u] < 0) { for (let i = this.zac[u], k = i + this.poc[u]; i < k; i++) testTri(this.idx[i]); }
        else zas.push(this.lev[u], this.lev[u] + 1);
      }
      for (const t of this.navic) testTri(t);
      if (nejTri < 0) return null;
      return { t: nejT, tri: nejTri, bod: [o[0] + d[0] * nejT, o[1] + d[1] * nejT, o[2] + d[2] * nejT] };
    }

    /** Vrcholy ve vzdálenosti ≤ r od c → this.vysl[0..n), vrátí n. */
    koule(c, r) {
      const s = this.sit, T = s.tri, P = s.poz, mn = this.min, mx = this.max, r2 = r * r;
      const raz = s.razitko(), R = s._razitko;
      let n = 0, out = this.vysl;
      const testTri = t => {
        if (T[t * 3] === T[t * 3 + 1]) return;     // mrtvý trojúhelník (dynamická topologie)
        for (let v = 0; v < 3; v++) {
          const i = T[t * 3 + v]; if (R[i] === raz) continue; R[i] = raz;
          const o = i * 3, dx = P[o] - c[0], dy = P[o + 1] - c[1], dz = P[o + 2] - c[2];
          if (dx * dx + dy * dy + dz * dz <= r2) {
            if (n >= out.length) { const x = new Int32Array(out.length * 2); x.set(out); out = this.vysl = x; }
            out[n++] = i;
          }
        }
      };
      const zas = [0];
      while (zas.length) {
        const u = zas.pop(), b = u * 3;
        let d2 = 0;
        for (let j = 0; j < 3; j++) { const x = c[j]; if (x < mn[b + j]) d2 += (mn[b + j] - x) ** 2; else if (x > mx[b + j]) d2 += (x - mx[b + j]) ** 2; }
        if (d2 > r2) continue;
        if (this.lev[u] < 0) { for (let i = this.zac[u], k = i + this.poc[u]; i < k; i++) testTri(this.idx[i]); }
        else zas.push(this.lev[u], this.lev[u] + 1);
      }
      for (const t of this.navic) testTri(t);
      return n;
    }

    /** Nejbližší bod povrchu k bodu c (do vzdálenosti maxR). Vrátí {bod, tri, d, b:[w0,w1,w2]} nebo null. */
    nejblizsi(c, maxR = Infinity) {
      const T = this.sit.tri, P = this.sit.poz, mn = this.min, mx = this.max;
      let best2 = maxR * maxR, vysl = null;
      const q = [0, 0, 0], w = [0, 0, 0];
      const testTri = t => {
        if (T[t * 3] === T[t * 3 + 1]) return;
        const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, cc = T[t * 3 + 2] * 3;
        bodTrojuhelnik(c, P, a, b, cc, q, w);
        const d2 = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2;
        if (d2 < best2) { best2 = d2; vysl = { bod: q.slice(), tri: t, b: w.slice() }; }
      };
      const zas = [0];
      while (zas.length) {
        const u = zas.pop(), o = u * 3;
        let d2 = 0;
        for (let j = 0; j < 3; j++) { const x = c[j]; if (x < mn[o + j]) d2 += (mn[o + j] - x) ** 2; else if (x > mx[o + j]) d2 += (x - mx[o + j]) ** 2; }
        if (d2 >= best2) continue;
        if (this.lev[u] < 0) { for (let i = this.zac[u], k = i + this.poc[u]; i < k; i++) testTri(this.idx[i]); }
        else {
          // bližšího potomka projít dřív (víc ořezávání)
          const l = this.lev[u], r = l + 1, dl = vzdal2(c, mn, mx, l * 3), dr = vzdal2(c, mn, mx, r * 3);
          if (dl < dr) zas.push(r, l); else zas.push(l, r);
        }
      }
      for (const t of this.navic) testTri(t);
      if (vysl) vysl.d = Math.sqrt(best2);
      return vysl;
    }

    /** Kvalita: součet objemů listů (porovnává se poměrem k hodnotě po postavení – roste při velkých deformacích). */
    kvalita() {
      let s = 0; const mn = this.min, mx = this.max;
      for (let u = 0; u < this.nU; u++) if (this.lev[u] < 0) { const o = u * 3; s += (mx[o] - mn[o]) * (mx[o + 1] - mn[o + 1]) * (mx[o + 2] - mn[o + 2]); }
      return s;
    }
  }
  function vzdal2(c, mn, mx, o) {
    let d2 = 0;
    for (let j = 0; j < 3; j++) { const x = c[j]; if (x < mn[o + j]) d2 += (mn[o + j] - x) ** 2; else if (x > mx[o + j]) d2 += (x - mx[o + j]) ** 2; }
    return d2;
  }

  /** Nejbližší bod trojúhelníku (a, b, c = offsety v P) k bodu p → q, barycentrické w (Ericson, RTCD 5.1.5). */
  function bodTrojuhelnik(p, P, a, b, c, q, w) {
    const abx = P[b] - P[a], aby = P[b + 1] - P[a + 1], abz = P[b + 2] - P[a + 2];
    const acx = P[c] - P[a], acy = P[c + 1] - P[a + 1], acz = P[c + 2] - P[a + 2];
    const apx = p[0] - P[a], apy = p[1] - P[a + 1], apz = p[2] - P[a + 2];
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    const nastav = (u, v, x) => { w[0] = u; w[1] = v; w[2] = x;
      q[0] = P[a] * u + P[b] * v + P[c] * x; q[1] = P[a + 1] * u + P[b + 1] * v + P[c + 1] * x; q[2] = P[a + 2] * u + P[b + 2] * v + P[c + 2] * x; };
    if (d1 <= 0 && d2 <= 0) return nastav(1, 0, 0);
    const bpx = p[0] - P[b], bpy = p[1] - P[b + 1], bpz = p[2] - P[b + 2];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) return nastav(0, 1, 0);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return nastav(1 - v, v, 0); }
    const cpx = p[0] - P[c], cpy = p[1] - P[c + 1], cpz = p[2] - P[c + 2];
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) return nastav(0, 0, 1);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const x = d2 / (d2 - d6); return nastav(1 - x, 0, x); }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const x = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return nastav(0, 1 - x, x); }
    const den = 1 / (va + vb + vc), v = vb * den, x = vc * den;
    return nastav(1 - v - x, v, x);
  }

  SCH.bodTrojuhelnik = bodTrojuhelnik;
  SCH.Bvh = Bvh;
})();
