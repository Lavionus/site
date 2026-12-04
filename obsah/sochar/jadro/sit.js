/* ============================================================
   sochar/jadro/sit.js – trojúhelníková síť Sochařské dílny (bez DOM, běží i v node).
   Smlouva: docs/plany/Sochar_PLAN.md, kap. „Data“.
   - souřadnice v mm, osa Y nahoru (jako three.js); export do STL/3MF otáčí na Z nahoru
   - pole s rezervou kapacity (rostou po blocích), platné jsou jen první nV / nT prvky
   - vt[i] = pole trojúhelníků u vrcholu i (proměnná topologie pro dynamickou topologii)
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};

  class Sit {
    constructor(kapV = 1024, kapT = 2048) {
      this.nV = 0; this.nT = 0;
      this.kapV = 0; this.kapT = 0;
      this.poz = new Float32Array(0); this.nor = new Float32Array(0);
      this.barva = new Uint8Array(0); this.maska = new Float32Array(0);
      this.tri = new Uint32Array(0);
      this.vt = null;              // sousednosti vrchol → trojúhelníky (sestaví sousednosti())
      this.verze = 0;              // zvedá se při změně topologie (kreslení musí přebudovat index)
      this.kapVerze = 0;           // zvedá se při realokaci polí (kreslení musí navázat nové buffery)
      this.zajistiV(kapV); this.zajistiT(kapT);
    }

    zajistiV(n) {
      if (n <= this.kapV) return;
      const k = Math.max(n, Math.ceil(this.kapV * 1.5), 1024);
      const poz = new Float32Array(k * 3), nor = new Float32Array(k * 3), barva = new Uint8Array(k * 3), maska = new Float32Array(k);
      poz.set(this.poz); nor.set(this.nor); barva.set(this.barva); maska.set(this.maska);
      barva.fill(255, this.kapV * 3);
      this.poz = poz; this.nor = nor; this.barva = barva; this.maska = maska;
      this.kapV = k; this.kapVerze++;
    }
    zajistiT(n) {
      if (n <= this.kapT) return;
      const k = Math.max(n, Math.ceil(this.kapT * 1.5), 2048);
      const tri = new Uint32Array(k * 3); tri.set(this.tri);
      this.tri = tri; this.kapT = k; this.kapVerze++;
    }

    pridejV(x, y, z) {
      this.zajistiV(this.nV + 1);
      const i = this.nV++, o = i * 3;
      this.poz[o] = x; this.poz[o + 1] = y; this.poz[o + 2] = z;
      this.barva[o] = this.barva[o + 1] = this.barva[o + 2] = 255; this.maska[i] = 0;
      if (this.vt) this.vt[i] = [];
      return i;
    }
    pridejT(a, b, c) {
      this.zajistiT(this.nT + 1);
      const t = this.nT++, o = t * 3;
      this.tri[o] = a; this.tri[o + 1] = b; this.tri[o + 2] = c;
      if (this.vt) { this.vt[a].push(t); this.vt[b].push(t); this.vt[c].push(t); }
      return t;
    }

    /** Síť z hotových polí (zkopíruje). */
    static zPoli(poz, tri) {
      const s = new Sit(poz.length / 3, tri.length / 3);
      s.poz.set(poz); s.tri.set(tri);
      s.nV = poz.length / 3; s.nT = tri.length / 3;
      s.sousednosti(); s.normaly();
      return s;
    }

    /** Kopie sítě; bezSousednosti = jen pole (snímky historie – vt se dostaví až při obnově). */
    kopie(bezSousednosti = false) {
      const s = new Sit(this.nV, this.nT);
      s.poz.set(this.poz.subarray(0, this.nV * 3)); s.nor.set(this.nor.subarray(0, this.nV * 3));
      s.barva.set(this.barva.subarray(0, this.nV * 3)); s.maska.set(this.maska.subarray(0, this.nV));
      s.tri.set(this.tri.subarray(0, this.nT * 3));
      s.nV = this.nV; s.nT = this.nT;
      if (!bezSousednosti) s.sousednosti();
      return s;
    }

    sousednosti() {
      const vt = new Array(this.nV);
      for (let i = 0; i < this.nV; i++) vt[i] = [];
      const T = this.tri;
      for (let t = 0; t < this.nT; t++) {
        const a = T[t * 3]; if (a === T[t * 3 + 1]) continue;     // mrtvý trojúhelník (a, a, a) po dynamické topologii
        vt[a].push(t); vt[T[t * 3 + 1]].push(t); vt[T[t * 3 + 2]].push(t);
      }
      this.vt = vt; this.verze++;
      this._razitko = new Uint32Array(this.kapV); this._raz = 0;
      return this;
    }

    /** Nové razítko pro odstraňování duplicit (pole se přizpůsobí kapacitě). */
    razitko() {
      if (!this._razitko || this._razitko.length < this.kapV) { this._razitko = new Uint32Array(this.kapV); this._raz = 0; }
      if (++this._raz >= 0xffffffff) { this._razitko.fill(0); this._raz = 1; }
      return this._raz;
    }

    /** Sousedé vrcholu i (1-okolí) do pole out; vrátí počet. */
    sousede(i, out) {
      const r = this.razitko(), R = this._razitko, T = this.tri, l = this.vt[i];
      R[i] = r; let n = 0;
      for (let k = 0; k < l.length; k++) {
        const o = l[k] * 3;
        for (let j = 0; j < 3; j++) { const v = T[o + j]; if (R[v] !== r) { R[v] = r; if (n < out.length) out[n++] = v; } }
      }
      return n;            // nikdy víc než délka out (jinak by se četlo undefined → NaN)
    }

    /** Normála trojúhelníku (neznormovaná = 2× plocha) do out[0..2]. */
    normalaT(t, out) {
      const T = this.tri, P = this.poz, a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx;
    }

    /** Přepočet normál vrcholů – všech, nebo jen zadaných (indexy v poli, počet n). */
    normaly(seznam, n) {
      const N = this.nor, vt = this.vt, tmp = [0, 0, 0];
      const jeden = i => {
        let x = 0, y = 0, z = 0; const l = vt[i];
        for (let k = 0; k < l.length; k++) { this.normalaT(l[k], tmp); x += tmp[0]; y += tmp[1]; z += tmp[2]; }
        const d = Math.hypot(x, y, z) || 1, o = i * 3;
        N[o] = x / d; N[o + 1] = y / d; N[o + 2] = z / d;
      };
      if (seznam) { for (let k = 0; k < n; k++) jeden(seznam[k]); }
      else for (let i = 0; i < this.nV; i++) jeden(i);
    }

    obal() {
      const P = this.poz, vt = this.vt, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < this.nV; i++) {
        if (vt && !vt[i].length) continue;          // mrtvý vrchol po dynamické topologii (stará poloha)
        for (let j = 0; j < 3; j++) { const v = P[i * 3 + j]; if (v < min[j]) min[j] = v; if (v > max[j]) max[j] = v; }
      }
      if (!isFinite(min[0])) return { min: [0, 0, 0], max: [0, 0, 0] };
      return { min, max };
    }

    /** Objem (mm³, kladný u správně otočené uzavřené sítě). */
    objem() {
      const P = this.poz, T = this.tri; let s = 0;
      for (let t = 0; t < this.nT; t++) {
        if (T[t * 3] === T[t * 3 + 1]) continue;
        const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
        s += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1])
           - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c])
           + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
      }
      return s / 6;
    }

    /** Kontrola sítě: každá hrana právě ve 2 trojúhelnících s opačnou orientací, žádné degenerované. */
    kontrola() {
      const H = new Map(), T = this.tri, nV = this.nV;
      let degenerovane = 0, spatnaOrientace = 0, mrtve = 0;
      const tmp = [0, 0, 0];
      for (let t = 0; t < this.nT; t++) {
        const v = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]];
        if (v[0] === v[1] && v[1] === v[2]) { mrtve++; continue; }        // mrtvý (čeká na úklid)
        if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) { degenerovane++; continue; }
        this.normalaT(t, tmp); if (Math.hypot(tmp[0], tmp[1], tmp[2]) < 1e-12) degenerovane++;
        for (let j = 0; j < 3; j++) {
          const a = v[j], b = v[(j + 1) % 3], k = a < b ? a * nV + b : b * nV + a;
          const z = H.get(k) || [0, 0]; z[a < b ? 0 : 1]++; H.set(k, z);
        }
      }
      let otevrene = 0, nemanifold = 0;
      for (const [, z] of H) {
        const c = z[0] + z[1];
        if (c === 1) otevrene++; else if (c > 2) nemanifold++; else if (z[0] !== 1) spatnaOrientace++;
      }
      return { uzavrena: otevrene === 0 && nemanifold === 0 && spatnaOrientace === 0, otevrene, nemanifold,
               spatnaOrientace, degenerovane, mrtve, hran: H.size, objem: this.objem() };
    }

    /** Počet živých trojúhelníků (bez mrtvých po dynamické topologii). */
    zivych() { const T = this.tri; let n = 0; for (let t = 0; t < this.nT; t++) if (T[t * 3] !== T[t * 3 + 1]) n++; return n; }

    /** Délky hran: průměr a medián (pro velikost detailu). */
    delkaHran() {
      const T = this.tri, P = this.poz; let s = 0, n = 0;
      for (let t = 0; t < this.nT; t++) for (let j = 0; j < 3; j++) {
        if (T[t * 3] === T[t * 3 + 1]) break;
        const a = T[t * 3 + j] * 3, b = T[t * 3 + (j + 1) % 3] * 3;
        s += Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); n++;
      }
      return n ? s / n : 0;
    }

    posun(dx, dy, dz) {
      const P = this.poz;
      for (let i = 0; i < this.nV * 3; i += 3) { P[i] += dx; P[i + 1] += dy; P[i + 2] += dz; }
    }
  }
  SCH.Sit = Sit;

  /* ---------- svařování vrcholů podle celočíselného klíče ---------- */
  function svar(body, klice, tri) {
    const mapa = new Map(), poz = [], nove = new Int32Array(body.length / 3);
    for (let i = 0; i < nove.length; i++) {
      const k = klice[i]; let j = mapa.get(k);
      if (j === undefined) { j = poz.length / 3; mapa.set(k, j); poz.push(body[i * 3], body[i * 3 + 1], body[i * 3 + 2]); }
      nove[i] = j;
    }
    const t = [];
    for (let i = 0; i < tri.length; i += 3) {
      const a = nove[tri[i]], b = nove[tri[i + 1]], c = nove[tri[i + 2]];
      if (a !== b && b !== c && a !== c) t.push(a, b, c);
    }
    return Sit.zPoli(new Float32Array(poz), new Uint32Array(t));
  }

  /* ---------- primitiva ---------- */

  /** Ikosféra: uroven 0 = 20 trojúhelníků, každá úroveň ×4. */
  function koule(r = 25, uroven = 6) {
    const f = (1 + Math.sqrt(5)) / 2;
    let V = [[-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f], [0, -1, -f], [0, 1, -f],
             [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1]].map(v => { const d = Math.hypot(...v); return v.map(x => x / d); });
    let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
             [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    for (let u = 0; u < uroven; u++) {
      const stredy = new Map(), NF = [];
      const stred = (a, b) => {
        const k = a < b ? a * 1e7 + b : b * 1e7 + a; let i = stredy.get(k);
        if (i === undefined) {
          const m = [V[a][0] + V[b][0], V[a][1] + V[b][1], V[a][2] + V[b][2]], d = Math.hypot(...m);
          i = V.length; V.push(m.map(x => x / d)); stredy.set(k, i);
        }
        return i;
      };
      for (const [a, b, c] of F) { const ab = stred(a, b), bc = stred(b, c), ca = stred(c, a); NF.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
      F = NF;
    }
    const poz = new Float32Array(V.length * 3);
    V.forEach((v, i) => { poz[i * 3] = v[0] * r; poz[i * 3 + 1] = v[1] * r; poz[i * 3 + 2] = v[2] * r; });
    return Sit.zPoli(poz, new Uint32Array(F.flat()));
  }

  /** Krychle rozdělená na mřížku N×N na stěnu (topologicky koule), svařená. */
  function krychleSit(N) {
    const body = [], klice = [], tri = [], M = N + 1;
    const stena = (osa, znak) => {
      const zac = body.length / 3;
      const u = (osa + 1) % 3, v = (osa + 2) % 3;
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const g = [0, 0, 0]; g[osa] = znak > 0 ? N : 0; g[u] = i; g[v] = j;
        klice.push((g[0] * M + g[1]) * M + g[2]);
        body.push(g[0] / N * 2 - 1, g[1] / N * 2 - 1, g[2] / N * 2 - 1);
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const a = zac + j * M + i, b = a + 1, c = a + M, d = c + 1;
        if (znak > 0) tri.push(a, b, d, a, d, c); else tri.push(a, d, b, a, c, d);
      }
    };
    for (let o = 0; o < 3; o++) { stena(o, 1); stena(o, -1); }
    return svar(body, klice, tri);
  }

  /** Gradient SDF centrální diferencí. */
  function grad(sdf, x, y, z, h, out) {
    out[0] = sdf(x + h, y, z) - sdf(x - h, y, z);
    out[1] = sdf(x, y + h, z) - sdf(x, y - h, z);
    out[2] = sdf(x, y, z + h) - sdf(x, y, z - h);
    const d = Math.hypot(out[0], out[1], out[2]) || 1; out[0] /= d; out[1] /= d; out[2] /= d;
  }
  function promitni(sdf, P, i, h) {
    const g = [0, 0, 0];
    for (let k = 0; k < 6; k++) {
      const x = P[i], y = P[i + 1], z = P[i + 2], d = sdf(x, y, z);
      if (Math.abs(d) < 1e-5) break;
      grad(sdf, x, y, z, h, g);
      P[i] = x - g[0] * d; P[i + 1] = y - g[1] * d; P[i + 2] = z - g[2] * d;
    }
  }

  /** Síť hvězdicového tvaru daného SDF (kolem počátku): krychle → paprsek z počátku → relaxace po povrchu. */
  function zSdfHvezdy(sdf, velikost, N, relaxace = 12) {
    const s = krychleSit(N), P = s.poz;
    for (let i = 0; i < s.nV * 3; i += 3) {
      const d = Math.hypot(P[i], P[i + 1], P[i + 2]), sx = P[i] / d, sy = P[i + 1] / d, sz = P[i + 2] / d;
      let a = 0, b = velikost * 2;
      for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (sdf(sx * m, sy * m, sz * m) < 0) a = m; else b = m; }
      const m = (a + b) / 2; P[i] = sx * m; P[i + 1] = sy * m; P[i + 2] = sz * m;
    }
    relaxuj(s, sdf, relaxace, velikost * 1e-3);
    s.normaly();
    return s;
  }

  /** Tangenciální vyrovnání trojúhelníků s návratem na povrch SDF. */
  function relaxuj(s, sdf, kroku, h) {
    const P = s.poz, nb = new Int32Array(4096), g = [0, 0, 0], nova = new Float32Array(s.nV * 3);
    for (let it = 0; it < kroku; it++) {
      for (let i = 0; i < s.nV; i++) {
        const n = s.sousede(i, nb); let x = 0, y = 0, z = 0;
        for (let k = 0; k < n; k++) { const o = nb[k] * 3; x += P[o]; y += P[o + 1]; z += P[o + 2]; }
        const o = i * 3; x = x / n - P[o]; y = y / n - P[o + 1]; z = z / n - P[o + 2];
        grad(sdf, P[o], P[o + 1], P[o + 2], h, g);
        const dn = x * g[0] + y * g[1] + z * g[2];
        nova[o] = P[o] + (x - dn * g[0]) * 0.6; nova[o + 1] = P[o + 1] + (y - dn * g[1]) * 0.6; nova[o + 2] = P[o + 2] + (z - dn * g[2]) * 0.6;
      }
      P.set(nova);
      for (let i = 0; i < s.nV * 3; i += 3) promitni(sdf, P, i, h);
    }
  }

  /** Hustota mřížky na stěnu krychle podle cílové délky hrany. */
  const hustota = (velikost, hrana) => Math.max(4, Math.min(160, Math.round(velikost / hrana)));

  /** Zaoblená krychle o hraně a, zaoblení z (mm). */
  function krychle(a = 40, zaobleni = 4, hrana = 0.8) {
    return kvadr(a, a, a, zaobleni, hrana);
  }

  /** Zaoblený kvádr (deska) sx × sy × sz. */
  function kvadr(sx = 60, sy = 10, sz = 60, zaobleni = 3, hrana = 0.8) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, r = Math.min(zaobleni, hx, hy, hz) - 1e-3;
    const sdf = (x, y, z) => {
      const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
    };
    const s = krychleSit(hustota(Math.max(sx, sy, sz), hrana));
    // natáhnout krychli do poměru kvádru – rovnoměrnější hustota než paprsky z koule
    const P = s.poz;
    for (let i = 0; i < s.nV * 3; i += 3) { P[i] *= hx; P[i + 1] *= hy; P[i + 2] *= hz; }
    for (let i = 0; i < s.nV * 3; i += 3) promitni(sdf, P, i, 1e-3 * Math.max(hx, hy, hz));
    relaxuj(s, sdf, 12, 1e-3 * Math.max(hx, hy, hz));
    s.normaly();
    return s;
  }

  /** Zaoblený válec o poloměru r a výšce v (osa Y). */
  function valec(r = 20, v = 50, zaobleni = 3, hrana = 0.8) {
    const h = v / 2, z0 = Math.min(zaobleni, r, h) - 1e-3;
    const sdf = (x, y, z) => {
      const dx = Math.hypot(x, z) - r + z0, dy = Math.abs(y) - h + z0;
      return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - z0;
    };
    const s = krychleSit(hustota(Math.max(2 * r, v), hrana)), P = s.poz;
    for (let i = 0; i < s.nV * 3; i += 3) { P[i] *= r; P[i + 1] *= h; P[i + 2] *= r; }
    for (let i = 0; i < s.nV * 3; i += 3) promitni(sdf, P, i, 1e-3 * Math.max(r, h));
    relaxuj(s, sdf, 16, 1e-3 * Math.max(r, h));
    s.normaly();
    return s;
  }

  /** Torus: R = poloměr kružnice středů, r = poloměr trubky; osa Y. */
  function torus(R = 25, r = 9, hrana = 0.8) {
    const nu = Math.max(12, Math.round(2 * Math.PI * R / hrana)), nv = Math.max(8, Math.round(2 * Math.PI * r / hrana));
    const poz = new Float32Array(nu * nv * 3), tri = [];
    for (let i = 0; i < nu; i++) {
      const u = i / nu * Math.PI * 2, cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j < nv; j++) {
        const w = j / nv * Math.PI * 2, o = (i * nv + j) * 3, q = R + r * Math.cos(w);
        poz[o] = q * cu; poz[o + 1] = r * Math.sin(w); poz[o + 2] = q * su;
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = i * nv + j, b = ((i + 1) % nu) * nv + j, c = i * nv + (j + 1) % nv, d = ((i + 1) % nu) * nv + (j + 1) % nv;
      tri.push(a, c, d, a, d, b);
    }
    return Sit.zPoli(poz, new Uint32Array(tri));
  }

  /** Úroveň ikosféry podle cílové délky hrany. */
  function urovenKoule(r, hrana) {
    const u = Math.round(Math.log2(1.05 * r / hrana));   // hrana ikosaedru ≈ 1,05 r, každá úroveň ji půlí
    return Math.max(2, Math.min(8, u));
  }

  SCH.prim = {
    koule: (r = 25, hrana = 0.8) => koule(r, urovenKoule(r, hrana)),
    ikosfera: koule,
    krychle, kvadr, valec, torus,
    deska: (sx = 60, sz = 60, tl = 12, hrana = 0.8) => kvadr(sx, tl, sz, Math.min(4, tl / 2.2), hrana),
    krychleSit, zSdfHvezdy, relaxuj,
  };
  SCH.svar = svar;
})();
