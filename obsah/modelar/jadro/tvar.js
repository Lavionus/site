/* Modelář 3D – odlehčení dílu zvenku (bez DOM, jde ve workeru i v node): z hrubého kusu ubere materiál, který skoro nic
   nenese, a nechá ladný tvar. Uzel skupiny: sitUprava = { typ: 'tvar', tuhost (% původní, pod kterou se neubírá),
   okraj (mm materiálu kolem otvorů a pod ponechanými plochami), smer: 'vse' | 'boky', plochy: [{stred, normala}] (stěny, které mají zůstat) }.
   Postup:
     1. M.stenyOtvoru – stěny otvorů ze sítě (jde i pro importované STL): bod těsně nad stěnou je v některé rovině obklíčený dokola.
     2. Otvory a ponechané plochy jsou místa, kde se díl drží: jedno se zatíží silou ve třech osách (a krutem), ostatní drží.
        Napětí se počítá konečnými prvky na hrubé mřížce (krychličky s podílem materiálu, sdružené gradienty).
     3. Hranice tvaru (hladina pole fi, mm, uvnitř kladná) se posouvá dovnitř tam, kde je materiál líný, a ven tam, kde nese moc.
        Ubírá se jen z povrchu, takže nevznikají uzavřené dutiny. Končí se na nejlehčím tvaru, který drží zadanou tuhost.
     4. Výsledek = těleso ∩ {hladké pole}: ponechané stěny a otvory zůstanou přesné, nové plochy jsou plynulé (kubický B-spline)
        a do stěny kolem otvorů přecházejí obloukem.
   Tuhost je odhad pro síly mezi otvory; skutečné zatížení program nezná. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const { sqrt, abs, min, max, floor, ceil, round, hypot, cbrt, PI } = Math;
  const omez = (x, a, b) => x < a ? a : x > b ? b : x;
  const E_MIN = 1e-4;                       // podíl tuhosti prvku, pod kterým se prvek vynechá
  const VEDLEJSI = 0.25;                    // u známého zatížení: jaký díl původní tuhosti musí zbýt pro síly odjinud
  const PRUCHODU = 18, HRUBE = 2200, JEMNE = 9000;         // počet prvků: na hrubé mřížce se tvar najde, na jemné doladí

  // ------------------------------------------------------------ paprsky
  /** Mřížka trojúhelníků pro rychlý dotaz „zasáhne paprsek síť?“. */
  function vytvorPaprsky(p, k, t) {
    const nt = t.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < t.length; i++) for (let c = 0; c < 3; c++) { const x = p[t[i] * k + c]; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; }
    const V = [0, 1, 2].reduce((a, c) => a * max(hi[c] - lo[c], 1e-3), 1), h = cbrt(V / omez(nt * 2, 64, 60000));
    const n = [0, 1, 2].map(c => omez(ceil((hi[c] - lo[c]) / h), 1, 128)), d = [0, 1, 2].map(c => (hi[c] - lo[c]) / n[c] * (1 + 1e-9) || 1), bunky = new Map();
    const kam = (x, c) => omez(floor((x - lo[c]) / d[c]), 0, n[c] - 1);
    for (let f = 0; f < nt; f++) {
      const a = t[f * 3] * k, b = t[f * 3 + 1] * k, e = t[f * 3 + 2] * k, r = [0, 1, 2].map(c => [kam(min(p[a + c], p[b + c], p[e + c]) - 1e-6, c), kam(max(p[a + c], p[b + c], p[e + c]) + 1e-6, c)]);
      for (let z = r[2][0]; z <= r[2][1]; z++) for (let y = r[1][0]; y <= r[1][1]; y++) for (let x = r[0][0]; x <= r[0][1]; x++) {
        const q = (z * n[1] + y) * n[0] + x, s = bunky.get(q);
        if (s) s.push(f); else bunky.set(q, [f]);
      }
    }
    return function zasah(ox, oy, oz, dx, dy, dz) {
      const o = [ox, oy, oz], v = [dx, dy, dz], i = [0, 0, 0], tn = [0, 0, 0], dt = [0, 0, 0], s = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        i[c] = floor((o[c] - lo[c]) / d[c]);
        if (i[c] < 0 || i[c] >= n[c]) { if (o[c] < lo[c] - 1e-9 || o[c] > hi[c] + 1e-9) return false; i[c] = omez(i[c], 0, n[c] - 1); }
        s[c] = v[c] > 0 ? 1 : -1;
        dt[c] = abs(v[c]) > 1e-12 ? d[c] / abs(v[c]) : Infinity;
        tn[c] = abs(v[c]) > 1e-12 ? (lo[c] + (i[c] + (v[c] > 0 ? 1 : 0)) * d[c] - o[c]) / v[c] : Infinity;
      }
      for (;;) {
        const b = bunky.get((i[2] * n[1] + i[1]) * n[0] + i[0]);
        if (b) for (const f of b) {
          const A = t[f * 3] * k, B = t[f * 3 + 1] * k, C = t[f * 3 + 2] * k;
          const e1x = p[B] - p[A], e1y = p[B + 1] - p[A + 1], e1z = p[B + 2] - p[A + 2], e2x = p[C] - p[A], e2y = p[C + 1] - p[A + 1], e2z = p[C + 2] - p[A + 2];
          const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
          if (abs(det) < 1e-14) continue;
          const sx = ox - p[A], sy = oy - p[A + 1], sz = oz - p[A + 2], u = (sx * hx + sy * hy + sz * hz) / det;
          if (u < -1e-7 || u > 1 + 1e-7) continue;
          const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (dx * qx + dy * qy + dz * qz) / det;
          if (w < -1e-7 || u + w > 1 + 1e-7) continue;
          if ((e2x * qx + e2y * qy + e2z * qz) / det > 1e-9) return true;
        }
        const c = tn[0] <= tn[1] && tn[0] <= tn[2] ? 0 : tn[1] <= tn[2] ? 1 : 2;
        i[c] += s[c];
        if (i[c] < 0 || i[c] >= n[c] || tn[c] === Infinity) return false;
        tn[c] += dt[c];
      }
    };
  }

  // ------------------------------------------------------------ otvory
  /** Stěny otvorů (i dno slepých, zahloubení, kapsy): {otvory: [{troj: [f], obsah, stred}], jeOtvor: Uint8Array}. Žlábek otevřený
      do strany ani kout L otvorem není. R = M.rovinnePlochySite(p, t, k). */
  M.stenyOtvoru = function (p, k, t, R) {
    const nt = t.length / 3, jeOtvor = new Uint8Array(nt), zasah = vytvorPaprsky(p, k, t), KOLEM = 20;
    const osy = [[0, 0, 1], [1, 0, 0], [0, 1, 0]], bylo = new Map();
    const obkliceny = (x, y, z, a) => {
      const u = abs(a[2]) < 0.9 ? [a[1], -a[0], 0] : [0, a[2], -a[1]], l = hypot(...u);
      u[0] /= l; u[1] /= l; u[2] /= l;
      const v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
      for (let i = 0; i < KOLEM; i++) {
        // (napřed kolmo na sebe – otevřenou stranu to najde hned)
        const q = 2 * PI * ((i * 7) % KOLEM + 0.37) / KOLEM, c = Math.cos(q), s = Math.sin(q);
        if (!zasah(x, y, z, u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s)) return false;
      }
      return true;
    };
    // osy otvorů: směry hran na plochách (válec i hranol mají hrany podél osy)
    const pocty = new Map();
    for (const pl of R.plochy) {
      if (pl.obsah < 1e-3) continue;
      let L = 0, s = null;
      for (const f of pl.troj) for (let j = 0; j < 3; j++) {
        const a = t[f * 3 + j] * k, b = t[f * 3 + (j + 1) % 3] * k, d = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], l = hypot(...d);
        if (l > L) { L = l; s = d.map(x => x / l); }
      }
      for (const f of pl.troj) for (let j = 0; j < 3; j++) {
        const a = t[f * 3 + j] * k, b = t[f * 3 + (j + 1) % 3] * k, d = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], l = hypot(...d);
        if (l < 0.35 * L) continue;
        const i = d.findIndex(x => abs(x) > 1e-3 * l), z = d[i] < 0 ? -1 : 1, kl = d.map(x => round(x / l * z * 200)).join();
        const o = pocty.get(kl); if (o) o.n += l; else pocty.set(kl, { n: l, d: d.map(x => x / l * z) });
      }
    }
    const vsechny = [...pocty.values()], malo = 0.004 * vsechny.reduce((a, o) => a + o.n, 0);      // (nahodilé směry u oblých sítí ne)
    for (const { d } of vsechny.filter(o => o.n > malo).sort((a, b) => b.n - a.n).slice(0, 24)) if (osy.every(o => abs(o[0] * d[0] + o[1] * d[1] + o[2] * d[2]) < 0.9995)) osy.push(d);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += k) for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], p[i + c]); hi[c] = max(hi[c], p[i + c]); }
    const eps = 2e-4 * hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    let posledni = 0;
    const zkus = f => {
      const n = R.plochy[R.ktera[f]].n, a = t[f * 3] * k, b = t[f * 3 + 1] * k, c = t[f * 3 + 2] * k;
      const x = (p[a] + p[b] + p[c]) / 3 + n[0] * eps, y = (p[a + 1] + p[b + 1] + p[c + 1]) / 3 + n[1] * eps, z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3 + n[2] * eps;
      for (let i = 0; i < osy.length; i++) {
        const o = (posledni + i) % osy.length;
        if (obkliceny(x, y, z, osy[o])) { posledni = o; return true; }
      }
      return false;
    };
    // rovinná plocha patří k otvoru celá, nebo vůbec; stačí třetina – stěna obklopená jen dole (nahoře štěrbinou otevřená) má zůstat
    for (const pl of R.plochy) {
      let S = 0, O = 0;
      // (z hustě dělené roviny stačí vzorek)
      const po = max(1, floor(pl.troj.length / 40));
      for (let i = 0; i < pl.troj.length; i += po) { const f = pl.troj[i], a = t[f * 3] * k, b = t[f * 3 + 1] * k, c = t[f * 3 + 2] * k;
        const o = hypot((p[b + 1] - p[a + 1]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c + 1] - p[a + 1]), (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]), (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[a]));
        S += o; if (zkus(f)) O += o; }
      const v = O > 0.3 * S ? 1 : 0;
      for (const f of pl.troj) jeOtvor[f] = v;
    }
    const otvory = [], videno = new Uint8Array(nt);
    for (let f0 = 0; f0 < nt; f0++) {
      if (!jeOtvor[f0] || videno[f0]) continue;
      const q = [f0], troj = [];
      videno[f0] = 1;
      while (q.length) {
        const f = q.pop(); troj.push(f);
        for (let j = 0; j < 3; j++) { const g = R.hrany.get(t[f * 3 + (j + 1) % 3] * R.nv + t[f * 3 + j]); if (g !== undefined && jeOtvor[g] && !videno[g]) { videno[g] = 1; q.push(g); } }
      }
      otvory.push(misto(p, k, t, troj));
    }
    return { otvory: otvory.filter(o => o.obsah > 1e-3), jeOtvor };
  };
  /** Skupina trojúhelníků s obsahem, těžištěm a obálkou. */
  function misto(p, k, t, troj) {
    let S = 0; const c = [0, 0, 0], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const f of troj) {
      const q = [0, 1, 2].map(j => [0, 1, 2].map(i => p[t[f * 3 + j] * k + i])), u = q[1].map((x, i) => x - q[0][i]), v = q[2].map((x, i) => x - q[0][i]);
      const o = hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
      S += o;
      for (let i = 0; i < 3; i++) { c[i] += o * (q[0][i] + q[1][i] + q[2][i]) / 3; lo[i] = min(lo[i], q[0][i], q[1][i], q[2][i]); hi[i] = max(hi[i], q[0][i], q[1][i], q[2][i]); }
    }
    return { troj, obsah: S, stred: c.map(x => S > 0 ? x / S : x), min: lo, max: hi };
  }

  // ------------------------------------------------------------ pružnost
  const NU = 0.33, LAM = NU / ((1 + NU) * (1 - 2 * NU)), GS = 1 / (2 * (1 + NU));
  /** Gradienty tvarových funkcí v bodě q (−1…1) kvádru h: 8 rohů, za nimi 3 ohybové tvary 1 − ξ². */
  function gradienty(h, q) {
    const g = [];
    for (let i = 0; i < 8; i++) {
      const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1], a = s.map((x, c) => 1 + x * q[c]);
      g.push([s[0] * a[1] * a[2] / 4 / h[0], s[1] * a[0] * a[2] / 4 / h[1], s[2] * a[0] * a[1] / 4 / h[2]]);
    }
    for (let c = 0; c < 3; c++) { const v = [0, 0, 0]; v[c] = -4 * q[c] / h[c]; g.push(v); }
    return g;
  }
  /** Kvádrový prvek (8 uzlů, E = 1, ν = 0,33) s ohybovými tvary navíc (Wilson): obyčejný se v ohybu tenké desky zasekne a průhyb
      vyjde až o polovinu menší. {K: 24 × 24 po řádcích, A: 9 × 24 – vnitřní neznámé z posunů rohů}. */
  function prvekKvadr(h) {
    const P = new Float64Array(33 * 33), g = 1 / sqrt(3), J = h[0] * h[1] * h[2] / 8;
    for (const a of [-g, g]) for (const b of [-g, g]) for (const e of [-g, g]) {
      const dN = gradienty(h, [a, b, e]);
      for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) {
        const A = dN[i], B = dN[j], s = GS * (A[0] * B[0] + A[1] * B[1] + A[2] * B[2]);
        for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) P[(i * 3 + r) * 33 + j * 3 + q] += J * (LAM * A[r] * B[q] + GS * A[q] * B[r] + (r === q ? s : 0));
      }
    }
    // vnitřních 9 neznámých se vyloučí (Gauss–Jordan odspodu): zbude matice rohů a předpis, jak z rohů dopočítat vnitřek
    for (let m = 32; m >= 24; m--) {
      const d = P[m * 33 + m];
      for (let j = 0; j < 33; j++) P[m * 33 + j] /= d;
      for (let i = 0; i < 33; i++) { if (i === m) continue; const f = P[i * 33 + m]; if (f) for (let j = 0; j < 33; j++) P[i * 33 + j] -= f * P[m * 33 + j]; }
    }
    const K = new Float64Array(576), A = new Float64Array(216);
    for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) K[i * 24 + j] = (P[i * 33 + j] + P[j * 33 + i]) / 2;
    for (let i = 0; i < 9; i++) for (let j = 0; j < 24; j++) A[i * 24 + j] = -P[(24 + i) * 33 + j];
    return { K, A };
  }
  const maticePrvku = h => prvekKvadr(h).K;
  /** Napětí v bodě q prvku z posunů rohů: matice 6 × 24 (xx, yy, zz, yz, zx, xy; v jednotkách síla / plocha, na E nezávisí). */
  function maticeNapeti(h, A, q) {
    const g = gradienty(h, q), S = new Float64Array(144);
    const pricti = (sl, r, v, w) => {                  // posun složky r s gradientem v, krát w do sloupce sl
      for (let c = 0; c < 3; c++) S[c * 24 + sl] += w * (LAM * v[r] + (c === r ? 2 * GS * v[r] : 0));
      for (let c = 0; c < 3; c++) { const a = (c + 1) % 3, b = (c + 2) % 3; if (r === a) S[(3 + c) * 24 + sl] += w * GS * v[b]; if (r === b) S[(3 + c) * 24 + sl] += w * GS * v[a]; }
    };
    for (let i = 0; i < 8; i++) for (let r = 0; r < 3; r++) pricti(i * 3 + r, r, g[i], 1);
    for (let i = 0; i < 3; i++) for (let r = 0; r < 3; r++) for (let sl = 0; sl < 24; sl++) { const w = A[(i * 3 + r) * 24 + sl]; if (w) pricti(sl, r, g[8 + i], w); }
    return S;
  }

  /** Soustava prvků na mřížce n (rozteč h): prvky[e] = číslo buňky, x[e] = podíl materiálu. Zatěžovací stavy si drží posuny
      z minula (další výpočet od nich začíná). */
  function vytvorPruznost(n, h, prvky) {
    const { K, A: vnitrni } = prvekKvadr(h), ne = prvky.length, mx = n[0] + 1, my = n[1] + 1, cislo = new Int32Array(mx * my * (n[2] + 1)).fill(-1), uzly = new Int32Array(ne * 8);
    let nu = 0;
    const kde = [];
    for (let e = 0; e < ne; e++) {
      const q = prvky[e], i = q % n[0], j = floor(q / n[0]) % n[1], l = floor(q / n[0] / n[1]);
      for (let a = 0; a < 8; a++) {
        const v = ((l + (a >> 2)) * my + j + (a >> 1 & 1)) * mx + i + (a & 1);
        if (cislo[v] < 0) { cislo[v] = nu++; kde.push(i + (a & 1), j + (a >> 1 & 1), l + (a >> 2)); }
        uzly[e * 8 + a] = cislo[v];
      }
    }
    const N = nu * 3, r = new Float64Array(N), z = new Float64Array(N), d = new Float64Array(N), Ad = new Float64Array(N), diag = new Float64Array(N), v = new Float64Array(24);
    /* Kvádr je souměrný podle tří rovin, takže po Walshově transformaci přes osm rohů (jen součty) se matice 24 × 24 rozpadne
       na osm bloků 3 × 3 – násobení je asi pětkrát rychlejší než s plnou maticí. */
    const Q = new Float64Array(72), W = (a, b) => { let c = a & b, s = 1; while (c) { if (c & 1) s = -s; c >>= 1; } return s; };
    for (let g = 0; g < 8; g++) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const sa = g ^ (1 << a), sb = g ^ (1 << b);
      let q = 0;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) q += W(sa, i) * K[(i * 3 + a) * 24 + j * 3 + b] * W(sb, j);
      Q[g * 9 + a * 3 + b] = q / 64;
    }
    const T = new Float64Array(24);
    function walsh(X) {
      for (let c = 0; c < 3; c++) {
        const a0 = X[c] + X[c + 3], a1 = X[c] - X[c + 3], a2 = X[c + 6] + X[c + 9], a3 = X[c + 6] - X[c + 9], a4 = X[c + 12] + X[c + 15], a5 = X[c + 12] - X[c + 15], a6 = X[c + 18] + X[c + 21], a7 = X[c + 18] - X[c + 21];
        const b0 = a0 + a2, b1 = a1 + a3, b2 = a0 - a2, b3 = a1 - a3, b4 = a4 + a6, b5 = a5 + a7, b6 = a4 - a6, b7 = a5 - a7;
        X[c] = b0 + b4; X[c + 3] = b1 + b5; X[c + 6] = b2 + b6; X[c + 9] = b3 + b7; X[c + 12] = b0 - b4; X[c + 15] = b1 - b5; X[c + 18] = b2 - b6; X[c + 21] = b3 - b7;
      }
    }
    /** T = K · v (v se přitom přepíše). */
    function krat() {
      walsh(v);
      for (let g = 0; g < 8; g++) {
        const a = (g ^ 1) * 3, b = (g ^ 2) * 3 + 1, c = (g ^ 4) * 3 + 2, m = g * 9, x = v[a], y = v[b], w = v[c];
        T[a] = Q[m] * x + Q[m + 1] * y + Q[m + 2] * w; T[b] = Q[m + 3] * x + Q[m + 4] * y + Q[m + 5] * w; T[c] = Q[m + 6] * x + Q[m + 7] * y + Q[m + 8] * w;
      }
      walsh(T);
    }
    function nasob(x, u, out, volny) {
      out.fill(0);
      for (let e = 0; e < ne; e++) {
        const w = x[e];
        if (w < E_MIN) continue;
        const o = e * 8;
        for (let a = 0, b = 0; a < 8; a++, b += 3) { const q = uzly[o + a] * 3; v[b] = u[q]; v[b + 1] = u[q + 1]; v[b + 2] = u[q + 2]; }
        krat();
        for (let a = 0, b = 0; a < 8; a++, b += 3) { const q = uzly[o + a] * 3; out[q] += w * T[b]; out[q + 1] += w * T[b + 1]; out[q + 2] += w * T[b + 2]; }
      }
      for (let i = 0, q = 0; i < nu; i++, q += 3) if (!volny[i]) out[q] = out[q + 1] = out[q + 2] = 0;
    }
    /* Hrubá soustava: díl rozdělený na několik desítek bloků, každý se hýbe jako tuhé těleso (3 posuny + 3 natočení). Průhyb celého
       dílu vyřeší naráz, sdružené gradienty pak dolaďují jen místní rozdíly – kroků je několikrát míň. */
    const strana = max(2, cbrt(nu / 36)), nb = [0, 1, 2].map(c => max(1, round(mx0(c) / strana))), blok = new Int32Array(nu), cisloB = new Map();
    function mx0(c) { return n[c] + 1; }
    // (bloky se číslují podél nejdelší osy, sousedé pak mají blízká čísla a matice je pásová)
    const poradiOs = [0, 1, 2].sort((a, b) => nb[a] - nb[b]);
    for (let i = 0; i < nu; i++) blok[i] = poradiOs.reduceRight((q, c) => q * nb[c] + min(nb[c] - 1, floor(kde[i * 3 + c] * nb[c] / mx0(c))), 0);
    for (const q of Array.from(new Set(blok)).sort((a, b) => a - b)) cisloB.set(q, cisloB.size);
    for (let i = 0; i < nu; i++) blok[i] = cisloB.get(blok[i]);
    const nB = cisloB.size, M6 = nB * 6, rel = new Float64Array(N), stredB = new Float64Array(nB * 3), pocB = new Float64Array(nB), mer = max(...h) * strana;
    for (let i = 0; i < nu; i++) { pocB[blok[i]]++; for (let c = 0; c < 3; c++) stredB[blok[i] * 3 + c] += kde[i * 3 + c] * h[c]; }
    for (let i = 0; i < nu; i++) for (let c = 0; c < 3; c++) rel[i * 3 + c] = (kde[i * 3 + c] * h[c] - stredB[blok[i] * 3 + c] / pocB[blok[i]]) / mer;
    /** Pohyb uzlu i při tuhém pohybu m svého bloku (0–2 posun, 3–5 natočení) do pole out od místa o. */
    const tuhy = (i, m, out, o) => {
      out[o] = out[o + 1] = out[o + 2] = 0;
      if (m < 3) out[o + m] = 1; else { const a = m - 3, b = (a + 1) % 3, c = (a + 2) % 3; out[o + b] = -rel[i * 3 + c]; out[o + c] = rel[i * 3 + b]; }
    };
    const pom3 = [0, 0, 0];
    /* Příspěvek prvku do hrubé soustavy závisí jen na mřížce a uchycení, ne na tvaru: spočítá se jednou a pak se jen váží podílem
       materiálu. Prvky bez uchyceného uzlu mají příspěvek společný všem stavům. */
    const spolecne = new Array(ne), vlastni = new Map();
    function prispevek(e, volny) {
      const o = e * 8, bl = [], jde = i => !volny || volny[i];
      let uvnitr = true;
      for (let a = 0; a < 8; a++) { const i = uzly[o + a]; if (!jde(i) || blok[i] !== blok[uzly[o]]) uvnitr = false; if (jde(i) && !bl.includes(blok[i])) bl.push(blok[i]); }
      if (uvnitr || !bl.length) return null;              // prvek celý uvnitř jednoho volného bloku se tuhým pohybem nedeformuje
      bl.sort((a, b) => a - b);
      const m6 = bl.length * 6, C = new Float64Array(m6 * m6);
      bl.forEach((b, bi) => { for (let m = 0; m < 6; m++) {
        for (let a = 0; a < 8; a++) { const i = uzly[o + a]; if (blok[i] === b && jde(i)) tuhy(i, m, v, a * 3); else v[a * 3] = v[a * 3 + 1] = v[a * 3 + 2] = 0; }
        krat();
        for (let a = 0; a < 8; a++) {
          const i = uzly[o + a];
          if (!jde(i)) continue;
          const r0 = bl.indexOf(blok[i]) * 6;
          for (let q = 0; q < 6; q++) { tuhy(i, q, pom3, 0); C[(r0 + q) * m6 + bi * 6 + m] += pom3[0] * T[a * 3] + pom3[1] * T[a * 3 + 1] + pom3[2] * T[a * 3 + 2]; }
        }
      } });
      return { bl, C };
    }
    /** Rozložená (Choleského) matice hrubé soustavy pro podíly x a volné uzly (pole volny se po prvním použití nesmí měnit). */
    function hruba(x, volny) {
      const A = new Float64Array(M6 * M6);
      let jine = vlastni.get(volny);
      if (!jine) {
        vlastni.set(volny, jine = new Map());
        for (let e = 0; e < ne; e++) for (let a = 0; a < 8; a++) if (!volny[uzly[e * 8 + a]]) { jine.set(e, undefined); break; }
      }
      for (let e = 0; e < ne; e++) {
        if (x[e] < E_MIN) continue;
        let c;
        if (jine.has(e)) { c = jine.get(e); if (c === undefined) jine.set(e, c = prispevek(e, volny)); }
        else { c = spolecne[e]; if (c === undefined) c = spolecne[e] = prispevek(e, null); }
        if (!c) continue;
        const { bl, C } = c, w = x[e], m6 = bl.length * 6;
        for (let i = 0; i < bl.length; i++) for (let j = 0; j <= i; j++) for (let q = 0; q < 6; q++) {
          const cil = (bl[i] * 6 + q) * M6 + bl[j] * 6, z0 = (i * 6 + q) * m6 + j * 6;
          for (let m = 0; m < 6; m++) A[cil + m] += w * C[z0 + m];
        }
      }
      // Cholesky po řádcích; vlevo od prvního nenulového sloupce řádku nuly zůstanou, tak se přeskočí
      const prvni = new Int32Array(M6);
      for (let i = 0; i < M6; i++) {
        const a = i * M6;
        let p = 0;
        while (p < i && A[a + p] === 0) p++;
        prvni[i] = p;
        for (let j = p; j < i; j++) {
          const b = j * M6, g = A[b + j];
          if (!g) { A[a + j] = 0; continue; }
          let q = A[a + j];
          for (let y = max(p, prvni[j]); y < j; y++) q -= A[a + y] * A[b + y];
          A[a + j] = q / g;
        }
        const d0 = A[a + i];
        let s = d0;
        for (let q = p; q < i; q++) s -= A[a + q] * A[a + q];
        // blok bez materiálu nebo s volnou osou: pohyb se vynechá
        A[a + i] = s > 1e-7 * d0 && s > 1e-14 ? sqrt(s) : 0;
      }
      return { A, prvni };
    }
    const y6 = new Float64Array(M6);
    /** z = (úhlopříčka + hrubá soustava)⁻¹ · r */
    function predpodmin({ A, prvni }, volny) {
      y6.fill(0);
      for (let i = 0; i < nu; i++) {
        if (!volny[i]) { z[i * 3] = z[i * 3 + 1] = z[i * 3 + 2] = 0; continue; }
        const b = blok[i] * 6, q = i * 3, a = r[q], c = r[q + 1], e = r[q + 2], x = rel[q], y = rel[q + 1], w = rel[q + 2];
        y6[b] += a; y6[b + 1] += c; y6[b + 2] += e; y6[b + 3] += y * e - w * c; y6[b + 4] += w * a - x * e; y6[b + 5] += x * c - y * a;
        z[q] = diag[q] > 0 ? a / diag[q] : 0; z[q + 1] = diag[q + 1] > 0 ? c / diag[q + 1] : 0; z[q + 2] = diag[q + 2] > 0 ? e / diag[q + 2] : 0;
      }
      for (let i = 0; i < M6; i++) { let s = y6[i]; const o = i * M6; for (let j = prvni[i]; j < i; j++) s -= A[o + j] * y6[j]; y6[i] = A[o + i] ? s / A[o + i] : 0; }
      for (let i = M6 - 1; i >= 0; i--) { const o = i * M6, g = A[o + i]; if (!g) { y6[i] = 0; continue; } const s = y6[i] /= g; for (let j = prvni[i]; j < i; j++) y6[j] -= A[o + j] * s; }
      for (let i = 0; i < nu; i++) {
        if (!volny[i] || !(diag[i * 3] > 0)) continue;
        const b = blok[i] * 6, q = i * 3, x = rel[q], y = rel[q + 1], w = rel[q + 2], p = y6[b + 3], g = y6[b + 4], e = y6[b + 5];
        z[q] += y6[b] + g * w - e * y; z[q + 1] += y6[b + 1] + e * x - p * w; z[q + 2] += y6[b + 2] + p * y - g * x;
      }
    }
    let napetiB = null;
    return {
      uzly, kde, nu, hruba,
      /** Vyřeší stav {f, volny, u} pro podíly x; hr = hruba(x, volny). Vrací poddajnost f·u. */
      res(x, stav, tol, maxIt, hr) {
        const { f, volny, u } = stav;
        diag.fill(0);
        for (let e = 0; e < ne; e++) if (x[e] >= E_MIN) for (let a = 0; a < 24; a++) diag[uzly[e * 8 + (a / 3 | 0)] * 3 + a % 3] += x[e] * K[a * 25];
        for (let i = 0; i < N; i++) if (!volny[i / 3 | 0] || diag[i] === 0) u[i] = 0;
        nasob(x, u, r, volny);
        let rz = 0;
        for (let i = 0; i < N; i++) {
          const b = volny[i / 3 | 0] && diag[i] > 0 ? f[i] : 0;
          r[i] = b - r[i];
        }
        predpodmin(hr, volny);
        for (let i = 0; i < N; i++) { d[i] = z[i]; rz += r[i] * z[i]; }
        let it = 0, prace = Infinity;
        for (; it < maxIt && (it < 2 || rz > tol * tol * prace) && rz > 0; it++) {
          nasob(x, d, Ad, volny);
          let dAd = 0;
          for (let i = 0; i < N; i++) dAd += d[i] * Ad[i];
          if (!(dAd > 0)) break;
          const a = rz / dAd;
          let nove = 0;
          for (let i = 0; i < N; i++) { u[i] += a * d[i]; r[i] -= a * Ad[i]; }
          predpodmin(hr, volny);
          prace = 0;
          for (let i = 0; i < N; i++) { nove += r[i] * z[i]; prace += f[i] * u[i]; }
          const b = nove / rz; rz = nove;
          for (let i = 0; i < N; i++) d[i] = z[i] + b * d[i];
        }
        stav.kroku = it;
        let C = 0;
        for (let i = 0; i < N; i++) C += f[i] * u[i];
        return C;
      },
      /** Přičte k out hustotu energie plného materiálu (krát vaha). */
      energie(x, stav, vaha, out) {
        const { u } = stav, V = h[0] * h[1] * h[2];
        for (let e = 0; e < ne; e++) {
          if (x[e] < E_MIN) continue;
          for (let a = 0; a < 8; a++) { const q = uzly[e * 8 + a] * 3; v[a * 3] = u[q]; v[a * 3 + 1] = u[q + 1]; v[a * 3 + 2] = u[q + 2]; }
          krat();
          let s = 0;
          for (let a = 0; a < 8; a++) { const q = uzly[e * 8 + a] * 3; s += T[a * 3] * u[q] + T[a * 3 + 1] * u[q + 1] + T[a * 3 + 2] * u[q + 2]; }
          out[e] += vaha * s / V;
        }
      },
      /** Největší napětí v materiálu prvku (krát vaha), do vm podle Misese a do mezi mezi vrstvami tisku (tah v ose z a smyk):
          zapíše se větší z dosavadní a nové hodnoty. Plný prvek se měří až u stěn, částečný blíž středu, hrube[e] jen ve středu. */
      napeti(x, stav, vaha, vm, mezi, hrube = null) {
        if (!napetiB) napetiB = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(q => maticeNapeti(h, vnitrni, q));
        const { u } = stav, s0 = new Float64Array(6), s = new Float64Array(6);
        for (let e = 0; e < ne; e++) {
          if (x[e] < 0.3) continue;
          for (let a = 0; a < 8; a++) { const q = uzly[e * 8 + a] * 3; v[a * 3] = u[q]; v[a * 3 + 1] = u[q + 1]; v[a * 3 + 2] = u[q + 2]; }
          const kraj = hrube && hrube[e] ? 0 : omez(2 * x[e] - 1, 0, 1);
          for (let b = 0; b < (kraj > 0 ? 7 : 1); b++) {
            const B = napetiB[b], k = b ? kraj : 0;
            for (let i = 0; i < 6; i++) { let q = 0; for (let j = 0, o = i * 24; j < 24; j++) q += B[o + j] * v[j]; if (!b) s0[i] = s[i] = q; else s[i] = s0[i] + k * (q - s0[i]); }
            const m = vaha * sqrt(max(0, ((s[0] - s[1]) ** 2 + (s[1] - s[2]) ** 2 + (s[2] - s[0]) ** 2) / 2 + 3 * (s[3] * s[3] + s[4] * s[4] + s[5] * s[5])));
            const t = vaha * sqrt(max(0, s[2]) ** 2 + 3 * (s[3] * s[3] + s[4] * s[4]));
            if (m > vm[e]) vm[e] = m;
            if (t > mezi[e]) mezi[e] = t;
          }
        }
      },
    };
  }
  M.vytvorPruznost = vytvorPruznost;
  M.maticePrvku = maticePrvku;

  // ------------------------------------------------------------ pole tvaru
  /** Vzdálenost od hladiny 0 pole F na mřížce n s roztečí h (znaménko zůstane), oříznutá na ±pas. */
  function srovnejVzdalenost(F, n, h, pas) {
    const [nx, ny, nz] = n, N = nx * ny * nz, out = new Float64Array(N).fill(pas), kr = [1, nx, nx * ny], pevne = new Uint8Array(N);
    const na = [0, 0, 0];
    for (let q = 0; q < N; q++) {
      const v = F[q];
      na[0] = q % nx; na[1] = floor(q / nx) % ny; na[2] = floor(q / nx / ny);
      let s = 0;
      for (let c = 0; c < 3; c++) {
        let nej = Infinity;
        for (const z of [-1, 1]) {
          const i = na[c] + z;
          if (i < 0 || i >= n[c]) continue;
          const g = F[q + z * kr[c]];
          if ((g > 0) !== (v > 0)) nej = min(nej, h[c] * abs(v) / max(1e-12, abs(v) + abs(g)));
        }
        if (nej < Infinity) s += 1 / max(1e-12, nej * nej);
      }
      if (s > 0) { out[q] = min(pas, 1 / sqrt(s)); pevne[q] = 1; }
    }
    for (let kolo = 0; kolo < 2; kolo++) for (let sm = 0; sm < 8; sm++) {
      const [ax, ay, az] = [sm & 1, sm >> 1 & 1, sm >> 2];
      for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
        const i = ax ? nx - 1 - a : a, j = ay ? ny - 1 - b : b, l = az ? nz - 1 - c : c, q = (l * ny + j) * nx + i;
        if (pevne[q]) continue;
        const ux = min(i > 0 ? out[q - 1] : pas, i < nx - 1 ? out[q + 1] : pas), uy = min(j > 0 ? out[q - nx] : pas, j < ny - 1 ? out[q + nx] : pas), uz = min(l > 0 ? out[q - nx * ny] : pas, l < nz - 1 ? out[q + nx * ny] : pas);
        const s = [[ux, h[0]], [uy, h[1]], [uz, h[2]]].sort((x, y) => x[0] - y[0]);
        let t = s[0][0] + s[0][1];
        for (let m = 2; m <= 3 && t > s[m - 1][0]; m++) {
          let A = 0, B = 0, C = -1;
          for (let y = 0; y < m; y++) { const w = 1 / (s[y][1] * s[y][1]); A += w; B += w * s[y][0]; C += w * s[y][0] * s[y][0]; }
          const D = B * B - A * C;
          if (D < 0) break;
          t = (B + sqrt(D)) / A;
        }
        if (t < out[q]) out[q] = t;
      }
    }
    for (let q = 0; q < N; q++) if (F[q] <= 0) out[q] = -out[q];
    return out;
  }
  /** Hladké pole z hodnot ve středech buněk: kubický B-spline (spojitá křivost), o = střed první buňky. */
  function spline(F, n, h, o) {
    const w = (t, W) => { const u = 1 - t; W[0] = u * u * u / 6; W[1] = (3 * t * t * t - 6 * t * t + 4) / 6; W[2] = (3 * u * u * u - 6 * u * u + 4) / 6; W[3] = t * t * t / 6; };
    const W = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], I = [0, 1, 2].map(() => [0, 0, 0, 0]);
    return (x, y, z) => {
      const b = [x, y, z];
      for (let c = 0; c < 3; c++) {
        if (n[c] === 1) { W[c][0] = 1; W[c][1] = W[c][2] = W[c][3] = 0; I[c][0] = I[c][1] = I[c][2] = I[c][3] = 0; continue; }
        const a = (b[c] - o[c]) / h[c], i = floor(a);
        w(a - i, W[c]);
        for (let m = 0; m < 4; m++) I[c][m] = omez(i - 1 + m, 0, n[c] - 1);
      }
      let s = 0;
      for (let l = 0; l < 4; l++) { if (!W[2][l]) continue; for (let j = 0; j < 4; j++) {
        const q = (I[2][l] * n[1] + I[1][j]) * n[0], v = W[2][l] * W[1][j];
        s += v * (W[0][0] * F[q + I[0][0]] + W[0][1] * F[q + I[0][1]] + W[0][2] * F[q + I[0][2]] + W[0][3] * F[q + I[0][3]]);
      } }
      return s;
    };
  }
  /** Větší z obou, přechod zaoblený v šířce k (kout mezi stěnou otvoru a ramenem). */
  const hladkeMax = (a, b, k) => { const t = max(k - abs(a - b), 0) / k; return max(a, b) + t * t * k / 4; };

  // ------------------------------------------------------------ hledání tvaru
  /** Odlehčený tvar tělesa se sítí {p, k, t} (svařená, v mm). u = normalizovaná úprava 'tvar'. Vrací {f(x, y, z) (kladné = nechat),
      krok (vhodná jemnost), rovinny (f nezávisí na z), min, max, odhad: {tuhost, mist, otvoru, podil}}. */
  M.najdiTvar = function (p, k, t, u, prubeh = null) {
    const R = M.rovinnePlochySite(p, t, k), { otvory, jeOtvor } = M.stenyOtvoru(p, k, t, R), boky = u.smer === 'boky';
    const mista = otvory.slice();
    /** Číslo místa (otvor, nebo plocha přidaná mezi místa), na kterém leží označený bod; −1 = v tělese už není. */
    const cisloMista = h => {
      const v = M.plochaTvaru(p, t, k, R, h);
      if (!v) return -1;
      const i = mista.findIndex(m => m.troj.includes(v[0]));
      return i >= 0 ? i : jeOtvor[v[0]] ? -1 : mista.push(misto(p, k, t, v)) - 1;            // (stěna otvoru zůstává i bez označení)
    };
    const nalezeno = u.plochy.filter(h => cisloMista(h) >= 0).length;
    let zat = null;
    if (u.zatizeni) {
      const drzi = new Set(u.zatizeni.drzi.map(cisloMista)), nej = max(...u.zatizeni.sily.map(q => q.kg));
      // (počítá se na 1 kg největší síly; velikost se do výsledku násobí až v panelu)
      const sily = u.zatizeni.sily.map(q => ({ i: cisloMista(q), f: q.smer.map(x => x * 9.81 * q.kg / nej) }));
      if (drzi.has(-1) || sily.some(q => q.i < 0)) throw new Error('místo zatížení se v tělese nenašlo – otevři odlehčení a označ ho znovu');
      if (sily.some(q => drzi.has(q.i))) throw new Error('jedno místo nemůže držet a zároveň být zatížené – označ jiné');
      zat = { drzi, sily };
    }
    if (u.plochy.length && !nalezeno) throw new Error('ponechaná plocha se v tělese nenašla – otevři odlehčení a vyber plochy znovu');
    if (!mista.length) throw new Error('díl nemá žádný otvor, podle kterého by se dalo ubírat – klikni na plochy, které mají zůstat');
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += k) for (let c = 0; c < 3; c++) { if (p[i + c] < lo[c]) lo[c] = p[i + c]; if (p[i + c] > hi[c]) hi[c] = p[i + c]; }
    const L = hi.map((x, c) => x - lo[c]);
    let V6 = 0;
    for (let f = 0; f < t.length; f += 3) { const a = t[f] * k, b = t[f + 1] * k, c = t[f + 2] * k; V6 += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); }
    const D = { p, k, t, u, mista, zat, otvoru: otvory.length, lo, hi, L, objem: V6 / 6, boky, tisk: u.smer === 'tisk' };
    if (mista.length === 1) return uroven(D, HRUBE, null, 0, null);
    const a = uroven(D, HRUBE, null, 44, q => prubeh && prubeh(0.4 * q));
    return uroven(D, JEMNE, a.surove, 16, q => prubeh && prubeh(0.4 + 0.6 * q), true);
  };
  /** Hledání na jedné mřížce (asi maxPrvku prvků); zacatek = pole z hrubší mřížky, null = celé těleso. */
  function uroven(D, maxPrvku, zacatek, kroku, prubeh, posledni = false) {
    const { p, k, t, u, mista, lo, hi, L, boky, tisk, zat, objem } = D;
    // výpočetní mřížka: podle objemu materiálu, přes nejtenčí rozměr aspoň tři vrstvy; střed ve středu dílu (souměrný díl vyjde souměrně)
    const h0 = cbrt(objem / maxPrvku), napln = objem / (L[0] * L[1] * L[2]), n0 = L.map(x => max(3, round(x / h0)));
    // tenký díl (tři vrstvy napevno): ostatní směry zhrubnou, ať prvků není víc
    const moc = n0[0] * n0[1] * n0[2] * napln / maxPrvku, volne = [0, 1, 2].filter(c => n0[c] > 3);
    if (moc > 1.15 && volne.length) for (const c of volne) n0[c] = max(3, round(n0[c] * Math.pow(moc, -1 / volne.length)));
    const h = L.map((x, c) => x / n0[c]), PAD = 2, n = n0.map(x => x + 2 * PAD), o = lo.map((x, c) => x - PAD * h[c]);
    const [nx, ny, nz] = n, N = nx * ny * nz, hs = cbrt(h[0] * h[1] * h[2]), hm = min(...h), stred = (c, i) => o[c] + (i + 0.5) * h[c];
    // vzdálenost od otvorů a ponechaných ploch
    const tM = Uint32Array.from(mista.flatMap(m => m.troj.flatMap(f => [t[f * 3], t[f * 3 + 1], t[f * 3 + 2]])));
    const PAS = 3 * max(...h), jemne = max(min(hs / 2, u.okraj / 3), cbrt(L.reduce((a, x) => a * (x + 4 * hs), 1) / 1.5e6));
    const kraj = h.map(x => PAD * x), lo2 = lo.map((x, c) => x - kraj[c]), hi2 = hi.map((x, c) => x + kraj[c]);
    const psi = M.vzdalenostniPole(p, k, t, lo2, hi2, max(hs / 2, jemne), PAS), dM = M.vzdalenostniPole(p, k, tM, lo2, hi2, jemne, u.okraj + 2 * hs, true);
    // podíl materiálu v buňkách, plný tvar
    const S = new Float64Array(N), PSI = new Float64Array(N), BETA = new Float64Array(N);
    for (let l = 0, q = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) {
      const x = stred(0, i), y = stred(1, j), z = stred(2, l);
      PSI[q] = psi(x, y, z); BETA[q] = u.okraj - dM(x, y, z);
      if (PSI[q] > 0.9 * hypot(...h)) { S[q] = 1; continue; }
      let s = 0;
      for (let a = 0; a < 27; a++) s += psi(x + (a % 3 - 1) * h[0] / 3, y + (floor(a / 3) % 3 - 1) * h[1] / 3, z + (floor(a / 9) - 1) * h[2] / 3) > 0 ? 1 : 0;
      S[q] = s / 27;
    }
    // návrhová mřížka: u ubírání jen z boků jeden sloupec = jedna buňka
    const nd = boky ? [nx, ny, 1] : n, ND = nd[0] * nd[1] * nd[2], kam = q => boky ? q % ND : q;
    const psiN = new Float64Array(ND).fill(-PAS), beta = new Float64Array(ND).fill(-1e9), sN = new Float64Array(ND);
    for (let q = 0; q < N; q++) { const d = kam(q); psiN[d] = max(psiN[d], PSI[q]); beta[d] = max(beta[d], BETA[q]); sN[d] += S[q]; }
    const Vb = h[0] * h[1] * h[2], prvky = [], poradi = new Int32Array(N).fill(-1);
    for (let q = 0; q < N; q++) if (S[q] > 0.12) { poradi[q] = prvky.length; prvky.push(q); }
    const ne = prvky.length, V0 = prvky.reduce((a, q) => a + S[q], 0);
    const podil = F => { const x = new Float64Array(ne); for (let e = 0; e < ne; e++) { const q = prvky[e], d = kam(q); x[e] = S[q] * omez(0.5 + max(F[d], beta[d]) / hs, 0, 1); } return x; };
    const soucet = x => { let s = 0; for (let e = 0; e < ne; e++) s += x[e]; return s; };
    const bezPodper = tisk ? vytvorTisk(n, h, psiN, beta, 1.2 * hs, PAS, PAD) : null;
    let F = new Float64Array(ND);
    const strop = 1.2 * hs, orez = G => { for (let d = 0; d < ND; d++) G[d] = min(G[d], psiN[d] + strop); return G; };
    for (let l = 0, d = 0; l < nd[2]; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, d++) F[d] = zacatek ? min(omez(zacatek(stred(0, i), stred(1, j), stred(2, l)), -PAS, PAS), psiN[d] + strop) : psiN[d] + strop;
    let over = null, namahani = null;
    const odhad = { tuhost: 100, mist: mista.length, otvoru: D.otvoru, podil: 1 };

    if (mista.length === 1) for (let d = 0; d < ND; d++) F[d] = -PAS;      // jediné místo: není co spojovat, zůstane stěna kolem něj
    else {
      const E = vytvorPruznost(n, h, prvky), stavy = zatizeni(E, mista, p, k, t, h, o, zat, VEDLEJSI / (u.tuhost / 100));
      const osy = soumernosti(nd, sN, beta).filter(c => !tisk || c < 2);
      const plne = podil(F);
      for (let e = 0; e < ne; e++) plne[e] = S[prvky[e]];
      // stavy se stejným uchycením sdílejí hrubou soustavu
      const vyres = (x, tol, maxIt) => { const H = new Map(); return stavy.map(s => { if (!H.has(s.volny)) H.set(s.volny, E.hruba(x, s.volny)); return E.res(x, s, tol, maxIt, H.get(s.volny)); }); };
      vyres(plne, 3e-3, 600).forEach((C, i) => { stavy[i].C0 = stavy[i].C = C; });
      const cil = u.tuhost / 100;
      /** Zbylá tuhost podle nejoslabenějšího stavu (vedlejší stavy s váhou pod 1 smí oslabit víc). */
      const mira = q => min(...q.map(s => s.C > 0 ? s.C0 / s.C / s.vaha : 0));
      const hlavni = stavy.filter(s => s.vaha === 1);
      // špička namáhání mimo místa, kde se síla zavádí (tam ji určuje otvor, ne tvar): odmocnina z hustoty energie
      const uZateze = new Uint8Array(ne), pom = new Float64Array(ne);
      for (let e = 0; e < ne; e++) uZateze[e] = max(...[0, 1, 2, 3, 4, 5, 6, 7].map(a => E.zatizene[E.uzly[e * 8 + a]]));
      const spicky = x => hlavni.map(s => {
        pom.fill(0); E.energie(x, s, 1, pom);
        const v = [];
        for (let e = 0; e < ne; e++) if (x[e] > 0.6 && !uZateze[e]) v.push(pom[e]);
        v.sort((a, b) => b - a);
        return v.length ? sqrt(v[min(v.length - 1, floor(0.003 * V0))]) : 0;
      });
      const spicky0 = spicky(plne), plneNamahani = posledni ? mapaNamahani(E, hlavni, plne, null, uZateze, V0, zat) : null;
      let nej = null, V = V0, klid = 0;
      const vlna = new Float64Array(ND), suma = new Float64Array(ND), en = new Float64Array(ne);
      let stare = null, nutne = null;
      for (let krok = 0; krok < kroku; krok++) {
        const x = krok || zacatek ? podil(F) : plne;
        if (x !== plne) vyres(x, 1e-2, 200).forEach((C, i) => { stavy[i].C = C; });
        const tuhost = mira(stavy), objemTed = soucet(x);
        if (prubeh) prubeh(krok / kroku);
        if (tuhost >= cil - 0.004 && (!nej || objemTed < nej.V)) nej = { F: F.slice(), V: objemTed };
        const rez = tuhost - cil;
        if (abs(rez) < 0.015 && nej) { if (++klid >= 4) break; }
        // hustota energie: každý směr zatížení váží stejně, ten nejvíc oslabený víc
        en.fill(0);
        for (const s of stavy) E.energie(x, s, Math.pow(s.C * s.vaha / s.C0, 3) / s.C, en);
        vlna.fill(0); suma.fill(0);
        for (let e = 0; e < ne; e++) { const d = kam(prvky[e]); vlna[d] += x[e] * en[e]; suma[d] += x[e]; }
        let A = rozprostri(vlna, suma, nd);
        if (tisk) ({ A, nutne } = bezPodper.citlivost(A, F));
        soumerne(A, nd, osy);
        if (stare) for (let d = 0; d < ND; d++) A[d] = 0.5 * (A[d] + stare[d]);
        stare = A;
        V = objemTed * (1 - omez(rez * (rez < 0 ? 0.7 : 0.35), -0.05, 0.045));
        const posun = 0.8 * hm + 0.2 * hs, G = new Float64Array(ND);
        const krokem = lam => { for (let d = 0; d < ND; d++) G[d] = min(F[d] + posun * omez(0.7 * Math.log2(max(A[d], 1e-30) / lam), nutne && nutne[d] ? 0 : -1, 1), psiN[d] + strop); if (tisk) G.set(bezPodper.ocisti(G)); return soucet(podil(G)); };
        let a = -80, b = 80;
        for (let i = 0; i < (tisk ? 20 : 34); i++) { const m = (a + b) / 2; if (krokem(Math.pow(2, m)) > V) a = m; else b = m; }
        krokem(Math.pow(2, (a + b) / 2));
        F = orez(srovnejVzdalenost(vyhlad(G, nd, 0.35), nd, h, PAS));
        if (tisk) { bezPodper.podepri(F); F = bezPodper.ocisti(F); }
        soumerne(F, nd, osy);
      }
      if (nej) F = nej.F;
      if (posledni) namahani = x => {
        const m = mapaNamahani(E, hlavni, x, plneNamahani, uZateze, V0, zat);
        odhad.mapa = { n, o, h, vm: doMrizky(m.vm, prvky, n), mezi: doMrizky(m.mezi, prvky, n) };
        if (zat) odhad.pevnost = { puvodni: plneNamahani.spicka, ted: m.spicka, pruhyb0: plneNamahani.pruhyb, pruhyb: m.pruhyb };
      };
      over = G => { const x = podil(G); vyres(x, 5e-3, 300).forEach((C, i) => { stavy[i].C = C; }); return { x, tuhost: min(mira(hlavni), 1.7 * mira(stavy)), hlavni: mira(hlavni), spicka: () => max(...spicky(x).map((v, i) => spicky0[i] > 0 ? v / spicky0[i] : 1)) }; };
    }
    for (let d = 0; d < ND; d++) F[d] = max(F[d], min(beta[d], psiN[d] + strop));
    if (tisk) { bezPodper.podepri(F); F = bezPodper.ocisti(F); }
    const surove = spline(F, nd, h, [0, 1, 2].map(c => stred(c, 0)));
    if (mista.length > 1 && posledni) {
      // vyhlazení: několik průchodů průměrem srovná vlnky po hledání, posun hladiny vrátí objem, takže tuhost zůstane
      const F0 = F, cil = soucet(podil(F0)), dorovnej = G => { let a = -hs, b = hs; const P = new Float64Array(ND); for (let i = 0; i < 24; i++) { const m = (a + b) / 2; for (let d = 0; d < ND; d++) P[d] = G[d] + m; if (soucet(podil(P)) < cil) a = m; else b = m; } return P; };
      const uhlad = pruchodu => {
        let G = F0;
        for (let i = 0; i < pruchodu; i++) G = vyhlad(G, nd, 0.7);
        G = dorovnej(G);
        for (let d = 0; d < ND; d++) G[d] = max(G[d], min(beta[d], psiN[d] + strop));
        // úzké škvíry a vruby zacelit (nafouknout a zase stáhnout): vydutá místa mají poloměr aspoň hs
        G = srovnejVzdalenost(vyhlad(G, nd, 0.4), nd, h, PAS);
        for (let d = 0; d < ND; d++) G[d] += hs;
        G = srovnejVzdalenost(G, nd, h, PAS);
        for (let d = 0; d < ND; d++) G[d] -= hs;
        G = vyhlad(vyhlad(G, nd, 0.5), nd, 0.5);
        // převisy, které vyhlazení zase udělalo, pryč (jemné srovnání mezi tím nenechá schody po vrstvách)
        if (tisk) { bezPodper.podepri(G); for (let i = 0; i < 6; i++) G = vyhlad(bezPodper.ocisti(G, 1), nd, 0.5); }
        return G;
      };
      // tuhost hotového tvaru: tenká ramena by se dlouhým hlazením rozpustila, proto se hladí jen tak dlouho, dokud to tvar snese;
      // co ještě chybí, dožene se nafouknutím povrchu o zlomek milimetru
      const chci = u.tuhost / 100;
      let Z = null, v = null;
      for (const pruchodu of [PRUCHODU, 6, 2]) {
        const G = uhlad(pruchodu), x = over(G);
        if (!v || x.tuhost > v.tuhost + 0.01) { Z = G; v = x; }
        if (v.tuhost > 0.95 * chci) break;
      }
      const posunute = q => { const P = Z.map(x => x + q); return tisk ? vyhlad(bezPodper.ocisti(P, 1), nd, 0.5) : P; };
      let a = 0, b = 0;
      for (let q = 0.12 * hs; v.tuhost < chci && b < 2.5 * hs; q *= 2) { a = b; b = a + q; v = over(posunute(b)); }
      for (let i = 0; b > a && i < 3; i++) { const m = (a + b) / 2, x = over(posunute(m)); if (x.tuhost < chci) a = m; else { b = m; v = x; } }
      F = b > 0 ? posunute(b) : Z;
      v = over(F);                                    // (naposledy se mohl počítat jiný tvar)
      odhad.tuhost = min(100, v.hlavni * 100); odhad.namahani = v.spicka() * 100;
      namahani(v.x);
    }
    const pole = spline(F, nd, h, [0, 1, 2].map(c => stred(c, 0))), prechod = 0.4 * hs;       // (stěna otvorů už v poli je, tady se jen zpřesní)
    let okoli = dM;
    if (boky) {                                         // u svislých boků: nejbližší otvor v celém sloupci
      const q = [0, 1].map(c => ceil((hi2[c] - lo2[c]) / jemne) + 1), D = new Float64Array(q[0] * q[1]).fill(Infinity), kz = max(2, ceil(L[2] / jemne));
      for (let j = 0; j < q[1]; j++) for (let i = 0; i < q[0]; i++) for (let l = 0; l <= kz; l++) D[j * q[0] + i] = min(D[j * q[0] + i], dM(lo2[0] + i * jemne, lo2[1] + j * jemne, lo[2] + L[2] * l / kz));
      okoli = (x, y) => { const a = omez((x - lo2[0]) / jemne, 0, q[0] - 1.001), b = omez((y - lo2[1]) / jemne, 0, q[1] - 1.001), i = floor(a), j = floor(b), s = a - i, v = b - j, z = j * q[0] + i;
        return (1 - v) * ((1 - s) * D[z] + s * D[z + 1]) + v * ((1 - s) * D[z + q[0]] + s * D[z + q[0] + 1]); };
    }
    return { surove, f: (x, y, z) => hladkeMax(pole(x, y, z), u.okraj - okoli(x, y, z), prechod), krok: min(hs / 2, u.okraj / 3), rovinny: boky, min: lo, max: hi, odhad, mista };
  }

  /** Trojúhelníky ponechané plochy (rovinná stěna i s plynule navazujícími – celý válec), nebo null. Díl se mohl trochu
      změnit (odsazení stěn), proto stačí stěna poblíž, nejdál desetina úhlopříčky dílu. */
  M.plochaTvaru = function (p, t, k, R, h) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += k) for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], p[i + c]); hi[c] = max(hi[c], p[i + c]); }
    let nej = -1, d0 = max(2, 0.1 * hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])) ** 2;
    R.plochy.forEach((q, i) => {
      if (q.obsah < 1e-4 || q.n[0] * h.normala[0] + q.n[1] * h.normala[1] + q.n[2] * h.normala[2] < 0.985) return;
      let d = Infinity;
      for (const f of q.troj) d = min(d, M.vzdalenostTrojuhelniku2(h.stred[0], h.stred[1], h.stred[2], p, t[f * 3] * k, t[f * 3 + 1] * k, t[f * 3 + 2] * k));
      if (d < d0 - 1e-9) { d0 = d; nej = i; }
    });
    if (nej < 0) return null;
    // (proužky zaoblené hrany jsou proti rovné stěně úzké – přes ně se výběr nerozlije na sousední stěny)
    const S0 = R.plochy[nej].obsah, vyb = new Set([nej]), q = [nej], out = [];
    while (q.length) {
      const a = R.plochy[q.pop()];
      for (const f of a.troj) {
        out.push(f);
        for (let j = 0; j < 3; j++) {
          const g = R.hrany.get(t[f * 3 + (j + 1) % 3] * R.nv + t[f * 3 + j]);
          if (g === undefined || vyb.has(R.ktera[g])) continue;
          const b = R.plochy[R.ktera[g]];
          if (b.obsah > S0 / 6 && b.obsah < S0 * 6 && a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2] > 0.9) { vyb.add(R.ktera[g]); q.push(R.ktera[g]); }
        }
      }
    }
    return out;
  };

  /** Zatěžovací stavy: místa (nejvýš čtyři skupiny blízkých) se střídavě zatíží silou ve třech osách, ostatní drží; u dvou míst i krut,
      u čtyř a více i všechna proti jednomu (díl se nesmí rozpadnout). */
  function zatizeni(E, mista, p, k, t, h, o, zat, vedlejsi) {
    const nuz = E.nu, patri = new Int32Array(nuz).fill(-1), dal = new Float64Array(nuz).fill(Infinity), H = max(...h);
    mista.forEach((m, i) => {
      for (let v = 0; v < nuz; v++) {
        const b = [0, 1, 2].map(c => o[c] + E.kde[v * 3 + c] * h[c]);
        if (b.some((x, c) => x < m.min[c] - 0.8 * H || x > m.max[c] + 0.8 * H)) continue;
        let d = Infinity;
        for (const f of m.troj) { d = min(d, M.vzdalenostTrojuhelniku2(b[0], b[1], b[2], p, t[f * 3] * k, t[f * 3 + 1] * k, t[f * 3 + 2] * k)); if (d < 1e-6) break; }
        d = sqrt(d);
        if (d < 0.8 * H && d < dal[v]) { dal[v] = d; patri[v] = i; }
      }
    });
    // zatížené místo, na které nevyšel žádný uzel (malý otvor na hrubé mřížce), dostane nejbližší
    if (zat) for (const i of new Set([...zat.drzi, ...zat.sily.map(q => q.i)])) {
      if (patri.includes(i)) continue;
      let nej = -1, d0 = Infinity;
      for (let v = 0; v < nuz; v++) { const d = hypot(...[0, 1, 2].map(c => o[c] + E.kde[v * 3 + c] * h[c] - mista[i].stred[c])); if (d < d0 && patri[v] < 0) { d0 = d; nej = v; } }
      if (nej >= 0) patri[nej] = i;
    }
    // skupiny míst: nejvzdálenější jako jádra, zbytek k nejbližšímu
    const ma = mista.map((m, i) => patri.includes(i)), zive = mista.map((m, i) => i).filter(i => ma[i]), vzd = (a, b) => hypot(...mista[a].stred.map((x, c) => x - mista[b].stred[c]));
    if (zive.length < 2) throw new Error('otvory jsou na výpočet moc malé nebo moc blízko u sebe – klikni na další plochu, která má zůstat');
    const jadra = [zive.reduce((a, i) => mista[i].obsah > mista[a].obsah + 1e-6 ? i : a, zive[0])];
    while (jadra.length < min(4, zive.length)) jadra.push(zive.filter(i => !jadra.includes(i)).reduce((a, i) => a < 0 || min(...jadra.map(j => vzd(i, j))) > min(...jadra.map(j => vzd(a, j))) + 1e-9 ? i : a, -1));
    const skup = new Map(zive.map(i => [i, jadra.indexOf(i) >= 0 ? jadra.indexOf(i) : jadra.reduce((a, j, q) => vzd(i, j) < vzd(i, jadra[a]) ? q : a, 0)]));
    E.zatizene = Uint8Array.from(patri, v => v >= 0 ? 1 : 0);
    // díl může mít víc samostatných kusů: zatížit jde jen ten, který v daném stavu něco drží
    const kus = new Int32Array(nuz).map((_, v) => v), koren = v => { while (kus[v] !== v) v = kus[v] = kus[kus[v]]; return v; };
    for (let e = 0; e < E.uzly.length; e += 8) for (let a = 1; a < 8; a++) kus[koren(E.uzly[e + a])] = koren(E.uzly[e]);
    const stavy = [];
    const pridej = (tlaci, drzi, krut, vaha = 1) => {
      const volny = new Uint8Array(nuz).fill(1), drzeno = new Set(), zat = [];
      for (let v = 0; v < nuz; v++) if (patri[v] >= 0 && drzi(patri[v])) { volny[v] = 0; drzeno.add(koren(v)); }
      for (let v = 0; v < nuz; v++) if (patri[v] >= 0 && tlaci(patri[v]) && drzeno.has(koren(v))) zat.push(v);
      if (!zat.length) return;
      const novy = () => { const st = { f: new Float64Array(nuz * 3), volny, u: new Float64Array(nuz * 3), vaha }; stavy.push(st); return st; };
      for (let c = 0; c < 3; c++) { const st = novy(); for (const v of zat) st.f[v * 3 + c] = 1 / zat.length; }
      if (!krut) return;
      const [A, B] = zive.map(i => mista[i].stred), a = B.map((x, c) => x - A[c]), l = hypot(...a) || 1, st = novy();
      const c = [0, 1, 2].map(i => zat.reduce((q, v) => q + o[i] + E.kde[v * 3 + i] * h[i], 0) / zat.length);
      for (const v of zat) { const r = [0, 1, 2].map(i => o[i] + E.kde[v * 3 + i] * h[i] - c[i]); for (let i = 0; i < 3; i++) st.f[v * 3 + i] = (a[(i + 1) % 3] * r[(i + 2) % 3] - a[(i + 2) % 3] * r[(i + 1) % 3]) / l / H / zat.length; }
    };
    /** V každém samostatném kusu drží jen největší místo (ze vhodných), všechna ostatní se tlačí naráz – každé s ním musí zůstat spojené. */
    const protiNejvetsimu = (vhodne, vaha) => {
      const nejvetsi = new Map(), lepsi = (a, b) => vhodne(a) !== vhodne(b) ? vhodne(a) : mista[a].obsah > mista[b].obsah + 1e-6 || (abs(mista[a].obsah - mista[b].obsah) <= 1e-6 && a < b);
      for (let v = 0; v < nuz; v++) if (patri[v] >= 0) { const k0 = koren(v), i = nejvetsi.get(k0); if (i === undefined || lepsi(patri[v], i)) nejvetsi.set(k0, patri[v]); }
      const drzi = new Set(nejvetsi.values());
      pridej(i => !drzi.has(i), i => drzi.has(i), false, vaha);
    };
    if (zat) {
      // známé zatížení: každá síla zvlášť a pak všechny naráz; k tomu s malou vahou síly do všech míst, ať nic neodpadne
      const volny = new Uint8Array(nuz).fill(1), drzeno = new Set(), cele = new Float64Array(nuz * 3);
      for (let v = 0; v < nuz; v++) if (patri[v] >= 0 && zat.drzi.has(patri[v])) { volny[v] = 0; drzeno.add(koren(v)); }
      const nova = (f, sila) => stavy.push({ f, volny, u: new Float64Array(nuz * 3), vaha: 1, sila });
      zat.sily.forEach((q, j) => {
        const uz = [], f = new Float64Array(nuz * 3);
        for (let v = 0; v < nuz; v++) if (patri[v] === q.i) uz.push(v);
        if (!uz.length || uz.some(v => !drzeno.has(koren(v)))) throw new Error('síla tlačí na kus, který nic nedrží – označ i místo, kde je přišroubovaný');
        for (const v of uz) for (let c = 0; c < 3; c++) { f[v * 3 + c] = q.f[c] / uz.length; cele[v * 3 + c] += q.f[c] / uz.length; }
        nova(f, j);
      });
      if (zat.sily.length > 1 && cele.some(x => abs(x) > 1e-9)) nova(cele, -1);
      protiNejvetsimu(i => zat.drzi.has(i), vedlejsi);
      return stavy;
    }
    if (zive.length === 2) pridej(i => i === jadra[0], i => i === jadra[1], true);
    else for (let q = 0; q < jadra.length; q++) pridej(i => skup.get(i) === q, i => skup.get(i) !== q, false);
    // Čtyři místa a víc: dvě blízké díry by se opřely jedna o druhou a spojka ke zbytku dílu by „nic nenesla“. Proto ještě v každém
    // kusu drží jen největší místo a všechna ostatní se tlačí naráz – každé s ním musí zůstat spojené.
    if (zive.length > 3) protiNejvetsimu(() => true, 1);
    if (!stavy.length) throw new Error('každý kus dílu se drží jen za jedno místo – klikni na další plochu, která má zůstat');
    return stavy;
  }

  /** Namáhání prvků ve stavech: {vm, mezi} (největší přes stavy), spicka {vm, mezi}, pruhyb (mm · MPa, pro E = 1, největší v místě síly).
      Známé zatížení v MPa na 1 kg největší síly; jinak poměrně, 1 = špička původního dílu (plne) v témže stavu. */
  function mapaNamahani(E, stavy, x, plne, uZateze, V0, zat) {
    const ne = x.length, vm = new Float64Array(ne), mezi = new Float64Array(ne), poradi = floor(0.001 * V0);
    const spicka = a => { const v = []; for (let e = 0; e < ne; e++) if (x[e] > 0.5) v.push(a[e]); v.sort((c, d) => d - c); return v.length ? v[min(v.length - 1, poradi)] : 0; };
    if (zat) {
      let pruhyb = 0;
      for (const s of stavy) {
        E.napeti(x, s, 1, vm, mezi, uZateze);
        if (s.sila >= 0) { let C = 0; for (let i = 0; i < s.f.length; i++) C += s.f[i] * s.u[i]; pruhyb = max(pruhyb, C / hypot(...zat.sily[s.sila].f)); }
      }
      return { vm, mezi, spicka: { vm: spicka(vm), mezi: spicka(mezi) }, pruhyb };
    }
    const meritka = plne ? plne.meritka : stavy.map(s => { const a = new Float64Array(ne); E.napeti(x, s, 1, a, new Float64Array(ne), uZateze); return 1 / max(1e-12, spicka(a)); });
    stavy.forEach((s, i) => E.napeti(x, s, meritka[i], vm, mezi, uZateze));
    return { vm, mezi, meritka };
  }
  /** Hodnoty prvků na celé mřížce; buňky bez hodnoty dostanou průměr sousedů (povrch výsledku může ležet i těsně vedle prvků). */
  function doMrizky(a, prvky, n) {
    const [nx, ny, nz] = n, N = nx * ny * nz;
    let F = new Float32Array(N), ma = new Uint8Array(N);
    prvky.forEach((q, e) => { if (a[e] > 0) { F[q] = a[e]; ma[q] = 1; } });
    for (let kolo = 0; kolo < 2; kolo++) {
      const G = F.slice(), m2 = ma.slice();
      for (let q = 0; q < N; q++) {
        if (ma[q]) continue;
        const i = q % nx, j = floor(q / nx) % ny, l = floor(q / nx / ny);
        let s = 0, c = 0;
        for (let z = max(0, l - 1); z <= min(nz - 1, l + 1); z++) for (let y = max(0, j - 1); y <= min(ny - 1, j + 1); y++) for (let x = max(0, i - 1); x <= min(nx - 1, i + 1); x++) { const g = (z * ny + y) * nx + x; if (ma[g]) { s += F[g]; c++; } }
        if (c) { G[q] = s / c; m2[q] = 1; }
      }
      F = G; ma = m2;
    }
    return F;
  }
  /** Hodnota z mapy námahání (odhad.mapa, pole 'vm' nebo 'mezi') v bodě – lineárně mezi středy buněk. */
  M.namahaniVBode = function (mapa, co, x, y, z) {
    const { n, o, h } = mapa, F = mapa[co], b = [x, y, z];
    if (mapa.osy) { const c = b.slice(); for (let i = 0; i < 3; i++) b[i] = mapa.osy[i][0] * c[0] + mapa.osy[i][1] * c[1] + mapa.osy[i][2] * c[2]; }
    const i = [0, 0, 0], f = [0, 0, 0];
    for (let c = 0; c < 3; c++) { const q = omez((b[c] - o[c]) / h[c] - 0.5, 0, n[c] - 1.0001); i[c] = floor(q); f[c] = q - i[c]; }
    let s = 0;
    for (let a = 0; a < 8; a++) s += F[((i[2] + (a >> 2)) * n[1] + i[1] + (a >> 1 & 1)) * n[0] + i[0] + (a & 1)] * (a & 1 ? f[0] : 1 - f[0]) * (a & 2 ? f[1] : 1 - f[1]) * (a & 4 ? f[2] : 1 - f[2]);
    return s;
  };

  // ------------------------------------------------------------ tisk bez podpěr
  /* Díl se tiskne zdola (+z). Buňka nad buňkou z původního dílu potřebuje pod sebou materiál do 45°; co visí nad prázdnem už
     v původním dílu (strop otvoru, jeho vlastní převis), se nechává být. Povinná místa (stěny otvorů) se ořezat nesmí, proto se
     materiál, o který se vespod opřou, předem najde a drží se jako povinný taky. */
  function vytvorTisk(n, h, psiN, beta, strop, PAS, PAD) {
    const [nx, ny, nz] = n, vr = nx * ny, N = vr * nz, podpera = new Float64Array(N).fill(-PAS);
    // dosah podpory v násobcích výšky vrstvy: při hledání přísně pod 45°, při konečném hlazení smí hladká plocha o pár stupňů přes
    const kruhy = [0.92, 1.06].map(dosah => { const kruh = []; for (const r of h[2] > 1.5 * min(h[0], h[1]) ? [dosah / 2, dosah] : [dosah]) for (let a = 0; a < 8; a++) {
      const x = r * h[2] * Math.cos(a * PI / 4) / h[0], y = r * h[2] * Math.sin(a * PI / 4) / h[1], i = floor(x + 1e-9), j = floor(y + 1e-9), s = x - i, t = y - j;
      kruh.push([[i, j, (1 - s) * (1 - t)], [i + 1, j, s * (1 - t)], [i, j + 1, (1 - s) * t], [i + 1, j + 1, s * t]].filter(q => q[2] > 1e-6));
    } return kruh; });
    const sousede = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].filter(([a, b]) => hypot(a * h[0], b * h[1]) < 1.12 * h[2]);
    return {
      /** Pole bez převisů: každá vrstva jen tam, kde ji vrstva pod ní podepře. */
      ocisti(G, volne = 0) {
        const P = new Float64Array(N), kruh = kruhy[volne];
        for (let l = PAD; l < nz; l++) for (let j = 0, d = l * vr; j < ny; j++) for (let i = 0; i < nx; i++, d++) {
          const mez = psiN[d] + strop, g = min(G[d], mez), m = min(max(beta[d], podpera[d]), mez);
          if (l === PAD || psiN[d - vr] <= 0 || g <= m) { P[d] = max(g, m); continue; }
          let s = P[d - vr];
          for (let q = 0; q < kruh.length && s < g; q++) {
            let v = 0;
            for (const [a, b, w] of kruh[q]) v += w * P[(l - 1) * vr + omez(j + b, 0, ny - 1) * nx + omez(i + a, 0, nx - 1)];
            if (v > s) s = v;
          }
          P[d] = max(m, min(g, s));
        }
        for (let l = 0; l < PAD; l++) P.copyWithin(l * vr, PAD * vr, (PAD + 1) * vr);       // (pod deskou: ať se spodní hrana nezakulatí)
        return P;
      },
      /** Užitečnost materiálu i s tím, že na něm při tisku něco stojí: buňka předá svou té pod sebou, která ji podepře nejlevněji.
          Vrací {A, nutne (buňky pod povinnými místy)}. */
      citlivost(A0, F) {
        const A = A0.slice(), nutne = new Uint8Array(N), nej = A.reduce((a, x) => max(a, x), 1e-30) * 1e3;
        for (let d = 0; d < N; d++) if (beta[d] > 0 && psiN[d] > 0) nutne[d] = 1;
        for (let l = nz - 1; l > PAD; l--) for (let kolo = 0; kolo < 2; kolo++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
          const d = (l * ny + j) * nx + i, pod = d - vr;
          if (!(psiN[d] > 0) || psiN[pod] <= 0 || (nutne[d] ? 0 : 1) !== kolo || !(nutne[d] || F[d] > 0)) continue;
          const kol = c => nutne[c] ? nej : A[c], chci = nutne[d] ? nej : 0.95 * A[d];
          let c0 = pod, v0 = kol(pod) * 1.05;
          if (kol(pod) < chci) for (const [a, b] of sousede) { const c = pod + b * nx + a; if (psiN[c] > 0 && kol(c) > v0) { v0 = kol(c); c0 = c; } }
          if (nutne[d]) nutne[c0] = 1; else if (A[c0] < chci) A[c0] = chci;
        }
        return { A, nutne };
      },
      /** Kde povinná místa v poli F visí ve vzduchu, dostanou pod sebe stěnu až k materiálu nebo na desku (drží se pak jako povinný taky). */
      podepri(F) {
        podpera.fill(-PAS);
        const P = this.ocisti(F), hs = cbrt(h[0] * h[1] * h[2]), B = new Float64Array(N).fill(-0.5), plno = c => P[c] > 0.2 * hs;
        let pridano = 0;
        for (let l = nz - 1; l > PAD; l--) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
          const d = (l * ny + j) * nx + i, pod = d - vr;
          if (!(psiN[d] > 0) || psiN[pod] <= 0 || !(B[d] > 0 || beta[d] > 0.2 * hs) || plno(pod) || sousede.some(([a, b]) => plno(pod + b * nx + a))) continue;
          B[pod] = 0.5; pridano++;
        }
        if (!pridano) return;
        const V = srovnejVzdalenost(vyhlad(B, n, 0.4), n, h, PAS);
        for (let d = 0; d < N; d++) podpera[d] = V[d] + 0.3 * hs;
      },
    };
  }

  /** Vážený průměr hodnot (součty a váhy po buňkách) v okolí dvou buněk; kam materiál nedosáhne, je 0. */
  function rozprostri(soucty, vahy, n) {
    const [nx, ny, nz] = n, r = 2, out = new Float64Array(soucty.length), w = [];
    for (let c = nz > 1 ? -r : 0; c <= (nz > 1 ? r : 0); c++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const v = r + 0.5 - hypot(a, b, c); if (v > 0) w.push([a, b, c, v]); }
    for (let l = 0, q = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) {
      let s = 0, m = 0;
      for (const [a, b, c, v] of w) {
        const x = i + a, y = j + b, z = l + c;
        if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
        const g = (z * ny + y) * nx + x;
        s += v * soucty[g]; m += v * vahy[g];
      }
      out[q] = m > 1e-9 ? s / m : 0;
    }
    return out;
  }
  function vyhlad(F, n, c) {
    const [nx, ny, nz] = n, out = new Float64Array(F.length), rovne = nz === 1;
    for (let l = 0, q = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) {
      let s = F[i > 0 ? q - 1 : q] + F[i < nx - 1 ? q + 1 : q] + F[j > 0 ? q - nx : q] + F[j < ny - 1 ? q + nx : q];
      if (!rovne) s += F[l > 0 ? q - nx * ny : q] + F[l < nz - 1 ? q + nx * ny : q];
      out[q] = (1 - c) * F[q] + c * s / (rovne ? 4 : 6);
    }
    return out;
  }
  const zrcadlo = (q, n, c) => { const v = [q % n[0], floor(q / n[0]) % n[1], floor(q / n[0] / n[1])]; v[c] = n[c] - 1 - v[c]; return (v[2] * n[1] + v[1]) * n[0] + v[0]; };
  /** Osy, podle kterých je díl i s otvory souměrný (výsledek pak bude taky). */
  function soumernosti(n, ...pole) {
    return [0, 1, 2].filter(c => n[c] > 1 && pole.every(A => {
      let d = 0, s = 0;
      for (let q = 0; q < A.length; q++) { const a = max(A[q], -10), b = max(A[zrcadlo(q, n, c)], -10); d += abs(a - b); s += abs(a) + abs(b); }
      return d < 0.01 * s;
    }));
  }
  function soumerne(A, n, osy) {
    for (const c of osy) for (let q = 0; q < A.length; q++) { const g = zrcadlo(q, n, c); if (g > q) A[q] = A[g] = (A[q] + A[g]) / 2; }
  }

  // ------------------------------------------------------------ výsledné těleso
  /** Obrysy {f > 0} v rovině (pochodující čtverce, doladěné na hladinu); kladné obrysy proti směru hodin. */
  function obrysy(f, lo, hi, krok) {
    const n = [0, 1].map(c => ceil((hi[c] - lo[c]) / krok) + 1), H = new Float64Array(n[0] * n[1]), X = i => lo[0] + i * krok, Y = j => lo[1] + j * krok;
    for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) H[j * n[0] + i] = i === 0 || j === 0 || i === n[0] - 1 || j === n[1] - 1 ? -1 : f(X(i), Y(j), 0) || -1e-9;
    const dalsi = new Map(), body = new Map();
    const hrana = (i, j, svisla) => {
      const kl = (j * n[0] + i) * 2 + svisla;
      if (!body.has(kl)) {
        let a = 0, b = 1, fa = H[j * n[0] + i], fb = H[svisla ? (j + 1) * n[0] + i : j * n[0] + i + 1], s = 0.5;
        for (let q = 0; q < 6; q++) { s = omez(fa / (fa - fb), 0.02, 0.98) * (b - a) + a; const v = f(X(i + (svisla ? 0 : s)), Y(j + (svisla ? s : 0)), 0); if ((v > 0) === (fa > 0)) { a = s; fa = v; } else { b = s; fb = v; } }
        body.set(kl, [X(i + (svisla ? 0 : s)), Y(j + (svisla ? s : 0))]);
      }
      return kl;
    };
    for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
      const v = [H[j * n[0] + i], H[j * n[0] + i + 1], H[(j + 1) * n[0] + i + 1], H[(j + 1) * n[0] + i]].map(x => x > 0), e = [() => hrana(i, j, 0), () => hrana(i + 1, j, 1), () => hrana(i, j + 1, 0), () => hrana(i, j, 1)];
      // materiál vlevo: z hrany, kde se uvnitř mění na venku, na hranu, kde se venku mění na uvnitř
      const ven = [], dov = [];
      for (let q = 0; q < 4; q++) { if (v[q] && !v[(q + 1) % 4]) ven.push(q); if (!v[q] && v[(q + 1) % 4]) dov.push(q); }
      for (const a of ven) { const b = ven.length === 1 ? dov[0] : (a + 3) % 4; dalsi.set(e[a](), e[b]()); }
    }
    const out = [];
    while (dalsi.size) {
      const [zac] = dalsi.keys(), o = [];
      for (let q = zac; dalsi.has(q);) { o.push(body.get(q)); const g = dalsi.get(q); dalsi.delete(q); q = g; }
      if (o.length > 2) out.push(o);
    }
    return out;
  }

  /** Kusy dílu, které se nedotýkají zbytku a není na nich žádné místo (otvor, ponechaná plocha): zůstanou beze změny.
      Vrací {zbytek, kusy: [Manifold]}, nebo null, když takové nejsou. */
  function samostatne(w, m, s, sv, mista) {
    const casti = m.decompose(); casti.forEach(s);
    const plne = casti.map((c, i) => i).filter(i => casti[i].volume() > 0);
    if (plne.length < 2) return null;
    const { p, k, t } = sv, ob = casti.map(c => c.boundingBox()), klic = (x, y, z) => `${round(x * 1e3)},${round(y * 1e3)},${round(z * 1e3)}`, ci = new Map();
    casti.forEach((c, i) => { const q = c.getMesh(), n = q.numProp; for (let v = 0; v < q.vertProperties.length; v += n) ci.set(klic(q.vertProperties[v], q.vertProperties[v + 1], q.vertProperties[v + 2]), i); });
    // dutina patří k nejmenšímu kusu, ve kterém leží
    const V = i => abs(casti[i].volume()), uvnitr = (a, b) => [0, 1, 2].every(c => a.min[c] >= b.min[c] - 1e-4 && a.max[c] <= b.max[c] + 1e-4);
    const majitel = casti.map((c, i) => casti[i].volume() > 0 ? i : plne.filter(j => uvnitr(ob[i], ob[j])).sort((a, b) => V(a) - V(b))[0]);
    const drzene = new Set();
    for (const mi of mista) for (const f of mi.troj) for (let j = 0; j < 3; j++) { const v = t[f * 3 + j] * k, i = ci.get(klic(p[v], p[v + 1], p[v + 2])); if (i !== undefined) drzene.add(majitel[i]); }
    const kusy = casti.filter((c, i) => !drzene.has(majitel[i])), zbyle = casti.filter((c, i) => drzene.has(majitel[i]));
    return kusy.length && zbyle.length ? { zbytek: s(w.Manifold.compose(zbyle)), kusy } : null;
  }

  /** Otočení, po kterém daný směr dílu míří nahoru (řádky matice). */
  const OTOCENI = { 'x+': [[0, 1, 0], [0, 0, 1], [1, 0, 0]], 'x-': [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], 'y+': [[0, 0, 1], [1, 0, 0], [0, 1, 0]], 'y-': [[1, 0, 0], [0, 0, 1], [0, -1, 0]], 'z-': [[1, 0, 0], [0, -1, 0], [0, 0, -1]] };
  /** Plocha (mm²) nově vzniklých stěn (původní id), které při tisku zdola visí víc než o uhel od svislice. */
  function novePrevisy(m, id, uhel) {
    const q = m.getMesh(), np = q.numProp, p = q.vertProperties, t = q.triVerts, mez = -Math.sin(uhel * PI / 180);
    let S = 0;
    for (let r = 0; r < q.runOriginalID.length; r++) {
      if (q.runOriginalID[r] !== id) continue;
      for (let i = q.runIndex[r]; i < q.runIndex[r + 1]; i += 3) {
        const a = t[i] * np, b = t[i + 1] * np, c = t[i + 2] * np, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = hypot(x, y, z);
        if (l > 1e-12 && z / l < mez) S += l / 2;
      }
    }
    return S;
  }

  /** Odlehčí Manifold m (zůstane volajícímu). s = sklad objektů. Vrací {m, ubrane (původní id nových stěn), odhad}. */
  M.odlehciTvar = function (w, m, s, u, sv, prubeh = null) {
    const O = u.nahoru && OTOCENI[u.nahoru];
    if (O) {
      // díl leží při tisku jinak: počítá se natočený tak, aby šel zdola nahoru podél z, a výsledek se vrátí zpátky
      const kam = b => O.map(r => r[0] * b[0] + r[1] * b[1] + r[2] * b[2]), T = O[0].map((_, c) => O.map(r => r[c])), mat = A => [0, 1, 2].flatMap(c => [A[0][c], A[1][c], A[2][c], 0]).concat(0, 0, 0, 1);
      const q = new Float64Array(sv.p.length / sv.k * 3), bod = x => Object.assign({}, x, { stred: kam(x.stred), normala: kam(x.normala) }, x.smer ? { smer: kam(x.smer) } : {});
      for (let i = 0, j = 0; i < sv.p.length; i += sv.k, j += 3) { const b = kam([sv.p[i], sv.p[i + 1], sv.p[i + 2]]); q[j] = b[0]; q[j + 1] = b[1]; q[j + 2] = b[2]; }
      const u2 = Object.assign({}, u, { nahoru: undefined, plochy: u.plochy.map(bod) }, u.zatizeni ? { zatizeni: { drzi: u.zatizeni.drzi.map(bod), sily: u.zatizeni.sily.map(bod) } } : {});
      const r = M.odlehciTvar(w, s(m.transform(mat(O))), s, u2, { p: q, k: 3, t: sv.t }, prubeh);
      if (r.odhad.mapa) r.odhad.mapa.osy = O;
      return { m: s(r.m.transform(mat(T))), ubrane: r.ubrane, odhad: r.odhad };
    }
    const T = M.najdiTvar(sv.p, sv.k, sv.t, u, prubeh), V0 = m.volume(), sami = samostatne(w, m, s, sv, T.mista);
    if (sami) m = sami.zbytek;
    const rozsah = max(...T.max.map((x, c) => x - T.min[c]));
    const odch = omez(rozsah / 8000, 0.004, 0.03);
    let nechat;
    if (T.rovinny) {
      const kr = max(T.krok / 2, rozsah / 600), o = obrysy(T.f, T.min.map(x => x - 4 * kr), T.max.map(x => x + 4 * kr), kr);
      if (!o.length) throw new Error('z tělesa by nic nezbylo – přidej materiál kolem otvorů');
      nechat = s(s(s(s(new w.CrossSection(o, 'Positive')).simplify(odch)).extrude(T.max[2] - T.min[2] + 2)).translate([0, 0, T.min[2] - 1]));
    } else {
      const V = T.max.reduce((a, x, c) => a * (x - T.min[c] + 4 * T.krok), 1), kr = max(T.krok, cbrt(V / 5e5));
      nechat = s(M.plochaPole(w, s, q => T.f(q[0], q[1], q[2]), T.min.map(x => x - 2 * kr), T.max.map(x => x + 2 * kr), kr).simplify(odch));
    }
    const N = s(nechat.asOriginal());
    let out = s(m.intersect(N));
    // oddělené odštěpky u povrchu pryč; nová uzavřená dutina by se nevytiskla ani nevyčistila, proto se vyplní (dutiny
    // původního dílu – záporný objem – zůstanou)
    const casti = out.decompose(), puvodni = m.decompose(); casti.forEach(s); puvodni.forEach(s);
    const V0k = puvodni.map(c => c.volume()).filter(x => x > 0), kusu0 = V0k.length, minV = min(...V0k);
    const V = max(0, ...casti.map(c => c.volume())), stare = puvodni.map(c => c.volume()).filter(x => x < 0);
    const zustane = casti.filter(c => c.volume() > 0 ? c.volume() > 0.02 * V || (kusu0 > 1 && c.volume() > 0.05 * minV) : stare.some(x => abs(x - c.volume()) < 1e-3 * abs(x)));
    if (zustane.length && zustane.length < casti.length) out = s(w.Manifold.compose(zustane));
    if (out.isEmpty() || out.volume() < 1e-6) throw new Error('z tělesa by nic nezbylo – přidej materiál kolem otvorů');
    if (sami) out = s(w.Manifold.compose([out, ...sami.kusy]));
    const pocet = x => { const c = x.decompose(), n = c.filter(q => q.volume() > 0).length; c.forEach(q => q.delete()); return n; };
    return { m: out, ubrane: N.originalID(), odhad: Object.assign(T.odhad, { podil: out.volume() / V0, previsy: novePrevisy(out, N.originalID(), 52), kusu: pocet(out), kusuPred: puvodni.filter(c => c.volume() > 0).length + (sami ? sami.kusy.filter(c => c.volume() > 0).length : 0) }) };
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
