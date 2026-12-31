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
  /** Matice tuhosti kvádrového prvku (8 uzlů, E = 1, ν = 0,33), po řádcích 24 × 24. */
  function maticePrvku(h) {
    const nu = 0.33, lam = nu / ((1 + nu) * (1 - 2 * nu)), G = 1 / (2 * (1 + nu));
    const K = new Float64Array(576), g = 1 / sqrt(3), J = h[0] * h[1] * h[2] / 8;
    for (const a of [-g, g]) for (const b of [-g, g]) for (const e of [-g, g]) {
      const dN = [];
      for (let i = 0; i < 8; i++) {
        const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
        dN.push([s[0] * (1 + s[1] * b) * (1 + s[2] * e) / 4 / h[0], s[1] * (1 + s[0] * a) * (1 + s[2] * e) / 4 / h[1], s[2] * (1 + s[0] * a) * (1 + s[1] * b) / 4 / h[2]]);
      }
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
        const A = dN[i], B = dN[j], s = G * (A[0] * B[0] + A[1] * B[1] + A[2] * B[2]);
        for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) K[(i * 3 + r) * 24 + j * 3 + q] += J * (lam * A[r] * B[q] + G * A[q] * B[r] + (r === q ? s : 0));
      }
    }
    return K;
  }

  /** Soustava prvků na mřížce n (rozteč h): prvky[e] = číslo buňky, x[e] = podíl materiálu. Zatěžovací stavy si drží posuny
      z minula (další výpočet od nich začíná). */
  function vytvorPruznost(n, h, prvky) {
    const K = maticePrvku(h), ne = prvky.length, mx = n[0] + 1, my = n[1] + 1, cislo = new Int32Array(mx * my * (n[2] + 1)).fill(-1), uzly = new Int32Array(ne * 8);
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
    for (let i = 0; i < nu; i++) { const b = [0, 1, 2].map(c => min(nb[c] - 1, floor(kde[i * 3 + c] * nb[c] / mx0(c)))), q = (b[2] * nb[1] + b[1]) * nb[0] + b[0]; if (!cisloB.has(q)) cisloB.set(q, cisloB.size); blok[i] = cisloB.get(q); }
    const nB = cisloB.size, M6 = nB * 6, rel = new Float64Array(N), stredB = new Float64Array(nB * 3), pocB = new Float64Array(nB), mer = max(...h) * strana;
    for (let i = 0; i < nu; i++) { pocB[blok[i]]++; for (let c = 0; c < 3; c++) stredB[blok[i] * 3 + c] += kde[i * 3 + c] * h[c]; }
    for (let i = 0; i < nu; i++) for (let c = 0; c < 3; c++) rel[i * 3 + c] = (kde[i * 3 + c] * h[c] - stredB[blok[i] * 3 + c] / pocB[blok[i]]) / mer;
    /** Pohyb uzlu i při tuhém pohybu m svého bloku (0–2 posun, 3–5 natočení) do pole out od místa o. */
    const tuhy = (i, m, out, o) => {
      out[o] = out[o + 1] = out[o + 2] = 0;
      if (m < 3) out[o + m] = 1; else { const a = m - 3, b = (a + 1) % 3, c = (a + 2) % 3; out[o + b] = -rel[i * 3 + c]; out[o + c] = rel[i * 3 + b]; }
    };
    const pom3 = [0, 0, 0];
    /** Rozložená (Choleského) matice hrubé soustavy pro podíly x a volné uzly. */
    function hruba(x, volny) {
      const A = new Float64Array(M6 * M6);
      for (let e = 0; e < ne; e++) {
        if (x[e] < E_MIN) continue;
        const o = e * 8, bl = [];
        // prvek celý uvnitř jednoho volného bloku se tuhým pohybem nedeformuje, nic nepřidá
        const b0 = blok[uzly[o]];
        let uvnitr = true;
        for (let a = 0; a < 8 && uvnitr; a++) uvnitr = blok[uzly[o + a]] === b0 && volny[uzly[o + a]] === 1;
        if (uvnitr) continue;
        for (let a = 0; a < 8; a++) if (volny[uzly[o + a]] && !bl.includes(blok[uzly[o + a]])) bl.push(blok[uzly[o + a]]);
        for (const b of bl) for (let m = 0; m < 6; m++) {
          for (let a = 0; a < 8; a++) { const i = uzly[o + a]; if (blok[i] === b && volny[i]) tuhy(i, m, v, a * 3); else v[a * 3] = v[a * 3 + 1] = v[a * 3 + 2] = 0; }
          krat();
          for (let a = 0; a < 8; a++) {
            const i = uzly[o + a];
            if (!volny[i] || blok[i] < b) continue;
            for (let q = 0; q < 6; q++) { tuhy(i, q, pom3, 0); A[(blok[i] * 6 + q) * M6 + b * 6 + m] += x[e] * (pom3[0] * T[a * 3] + pom3[1] * T[a * 3 + 1] + pom3[2] * T[a * 3 + 2]); }
          }
        }
      }
      for (let j = 0; j < M6; j++) {
        const d0 = A[j * M6 + j];
        let s = d0;
        for (let q = 0; q < j; q++) s -= A[j * M6 + q] * A[j * M6 + q];
        // blok bez materiálu nebo s volnou osou: pohyb se vynechá
        const g = s > 1e-7 * d0 && s > 1e-14 ? sqrt(s) : 0;
        A[j * M6 + j] = g;
        for (let i = j + 1; i < M6; i++) {
          if (!g) { A[i * M6 + j] = 0; continue; }
          let q = A[i * M6 + j];
          const a = i * M6, b = j * M6;
          for (let y = 0; y < j; y++) q -= A[a + y] * A[b + y];
          A[a + j] = q / g;
        }
      }
      return A;
    }
    const y6 = new Float64Array(M6);
    /** z = (úhlopříčka + hrubá soustava)⁻¹ · r */
    function predpodmin(A, volny) {
      y6.fill(0);
      for (let i = 0; i < nu; i++) {
        if (!volny[i]) { z[i * 3] = z[i * 3 + 1] = z[i * 3 + 2] = 0; continue; }
        const b = blok[i] * 6, q = i * 3, a = r[q], c = r[q + 1], e = r[q + 2], x = rel[q], y = rel[q + 1], w = rel[q + 2];
        y6[b] += a; y6[b + 1] += c; y6[b + 2] += e; y6[b + 3] += y * e - w * c; y6[b + 4] += w * a - x * e; y6[b + 5] += x * c - y * a;
        z[q] = diag[q] > 0 ? a / diag[q] : 0; z[q + 1] = diag[q + 1] > 0 ? c / diag[q + 1] : 0; z[q + 2] = diag[q + 2] > 0 ? e / diag[q + 2] : 0;
      }
      for (let i = 0; i < M6; i++) { let s = y6[i]; const o = i * M6; for (let j = 0; j < i; j++) s -= A[o + j] * y6[j]; y6[i] = A[o + i] ? s / A[o + i] : 0; }
      for (let i = M6 - 1; i >= 0; i--) { const o = i * M6, g = A[o + i]; if (!g) { y6[i] = 0; continue; } const s = y6[i] /= g; for (let j = 0; j < i; j++) y6[j] -= A[o + j] * s; }
      for (let i = 0; i < nu; i++) {
        if (!volny[i] || !(diag[i * 3] > 0)) continue;
        const b = blok[i] * 6, q = i * 3, x = rel[q], y = rel[q + 1], w = rel[q + 2], p = y6[b + 3], g = y6[b + 4], e = y6[b + 5];
        z[q] += y6[b] + g * w - e * y; z[q + 1] += y6[b + 1] + e * x - p * w; z[q + 2] += y6[b + 2] + p * y - g * x;
      }
    }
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
    let nalezeno = 0;
    for (const h of u.plochy) {
      const v = M.plochaTvaru(p, t, k, R, h);
      if (!v) continue;
      nalezeno++;
      if (!jeOtvor[v[0]]) mista.push(misto(p, k, t, v));            // (stěna otvoru zůstává i bez označení)
    }
    if (u.plochy.length && !nalezeno) throw new Error('ponechaná plocha se v tělese nenašla – otevři odlehčení a vyber plochy znovu');
    if (!mista.length) throw new Error('díl nemá žádný otvor, podle kterého by se dalo ubírat – klikni na plochy, které mají zůstat');
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += k) for (let c = 0; c < 3; c++) { if (p[i + c] < lo[c]) lo[c] = p[i + c]; if (p[i + c] > hi[c]) hi[c] = p[i + c]; }
    const L = hi.map((x, c) => x - lo[c]);
    let V6 = 0;
    for (let f = 0; f < t.length; f += 3) { const a = t[f] * k, b = t[f + 1] * k, c = t[f + 2] * k; V6 += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]); }
    const D = { p, k, t, u, mista, otvoru: otvory.length, lo, hi, L, objem: V6 / 6, boky };
    if (mista.length === 1) return uroven(D, HRUBE, null, 0, null);
    const a = uroven(D, HRUBE, null, 44, q => prubeh && prubeh(0.4 * q));
    return uroven(D, JEMNE, a.surove, 16, q => prubeh && prubeh(0.4 + 0.6 * q), true);
  };
  /** Hledání na jedné mřížce (asi maxPrvku prvků); zacatek = pole z hrubší mřížky, null = celé těleso. */
  function uroven(D, maxPrvku, zacatek, kroku, prubeh, posledni = false) {
    const { p, k, t, u, mista, lo, hi, L, boky, objem } = D;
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
    let F = new Float64Array(ND);
    const strop = 1.2 * hs, orez = G => { for (let d = 0; d < ND; d++) G[d] = min(G[d], psiN[d] + strop); return G; };
    for (let l = 0, d = 0; l < nd[2]; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, d++) F[d] = zacatek ? min(omez(zacatek(stred(0, i), stred(1, j), stred(2, l)), -PAS, PAS), psiN[d] + strop) : psiN[d] + strop;
    let over = null;
    const odhad = { tuhost: 100, mist: mista.length, otvoru: D.otvoru, podil: 1 };

    if (mista.length === 1) for (let d = 0; d < ND; d++) F[d] = -PAS;      // jediné místo: není co spojovat, zůstane stěna kolem něj
    else {
      const E = vytvorPruznost(n, h, prvky), stavy = zatizeni(E, mista, p, k, t, h, o, prvky);
      const osy = soumernosti(nd, sN, beta);
      const plne = podil(F);
      for (let e = 0; e < ne; e++) plne[e] = S[prvky[e]];
      // stavy se stejným uchycením sdílejí hrubou soustavu
      const vyres = (x, tol, maxIt) => { const H = new Map(); return stavy.map(s => { if (!H.has(s.volny)) H.set(s.volny, E.hruba(x, s.volny)); return E.res(x, s, tol, maxIt, H.get(s.volny)); }); };
      vyres(plne, 3e-3, 600).forEach((C, i) => { stavy[i].C0 = stavy[i].C = C; });
      const cil = u.tuhost / 100;
      // špička namáhání mimo místa, kde se síla zavádí (tam ji určuje otvor, ne tvar): odmocnina z hustoty energie
      const uZateze = new Uint8Array(ne), pom = new Float64Array(ne);
      for (let e = 0; e < ne; e++) uZateze[e] = max(...[0, 1, 2, 3, 4, 5, 6, 7].map(a => E.zatizene[E.uzly[e * 8 + a]]));
      const spicky = x => stavy.map(s => {
        pom.fill(0); E.energie(x, s, 1, pom);
        const v = [];
        for (let e = 0; e < ne; e++) if (x[e] > 0.6 && !uZateze[e]) v.push(pom[e]);
        v.sort((a, b) => b - a);
        return v.length ? sqrt(v[min(v.length - 1, floor(0.003 * V0))]) : 0;
      });
      const spicky0 = spicky(plne);
      let nej = null, V = V0, klid = 0;
      const vlna = new Float64Array(ND), suma = new Float64Array(ND), en = new Float64Array(ne);
      let stare = null;
      for (let krok = 0; krok < kroku; krok++) {
        const x = krok || zacatek ? podil(F) : plne;
        if (x !== plne) vyres(x, 1e-2, 200).forEach((C, i) => { stavy[i].C = C; });
        const tuhost = min(...stavy.map(s => s.C > 0 ? s.C0 / s.C : 0)), objemTed = soucet(x);
        if (prubeh) prubeh(krok / kroku);
        if (tuhost >= cil - 0.004 && (!nej || objemTed < nej.V)) nej = { F: F.slice(), V: objemTed };
        const rez = tuhost - cil;
        if (abs(rez) < 0.015 && nej) { if (++klid >= 4) break; }
        // hustota energie: každý směr zatížení váží stejně, ten nejvíc oslabený víc
        en.fill(0);
        for (const s of stavy) E.energie(x, s, Math.pow(s.C / s.C0, 3) / s.C, en);
        vlna.fill(0); suma.fill(0);
        for (let e = 0; e < ne; e++) { const d = kam(prvky[e]); vlna[d] += x[e] * en[e]; suma[d] += x[e]; }
        let A = rozprostri(vlna, suma, nd);
        soumerne(A, nd, osy);
        if (stare) for (let d = 0; d < ND; d++) A[d] = 0.5 * (A[d] + stare[d]);
        stare = A;
        V = objemTed * (1 - omez(rez * (rez < 0 ? 0.7 : 0.35), -0.05, 0.045));
        const posun = 0.8 * hm + 0.2 * hs, G = new Float64Array(ND);
        const krokem = lam => { for (let d = 0; d < ND; d++) G[d] = min(F[d] + posun * omez(0.7 * Math.log2(max(A[d], 1e-30) / lam), -1, 1), psiN[d] + strop); return soucet(podil(G)); };
        let a = -80, b = 80;
        for (let i = 0; i < 34; i++) { const m = (a + b) / 2; if (krokem(Math.pow(2, m)) > V) a = m; else b = m; }
        krokem(Math.pow(2, (a + b) / 2));
        F = orez(srovnejVzdalenost(vyhlad(G, nd, 0.35), nd, h, PAS));
        soumerne(F, nd, osy);
      }
      if (nej) F = nej.F;
      over = G => { const x = podil(G); vyres(x, 5e-3, 300).forEach((C, i) => { stavy[i].C = C; }); return { x, tuhost: min(...stavy.map(s => s.C > 0 ? s.C0 / s.C : 0)), spicka: () => max(...spicky(x).map((v, i) => spicky0[i] > 0 ? v / spicky0[i] : 1)) }; };
    }
    for (let d = 0; d < ND; d++) F[d] = max(F[d], min(beta[d], psiN[d] + strop));
    const surove = spline(F, nd, h, [0, 1, 2].map(c => stred(c, 0)));
    if (mista.length > 1) {
      // vyhlazení: několik průchodů průměrem srovná vlnky po hledání, posun hladiny vrátí objem, takže tuhost zůstane
      const cil = soucet(podil(F)), dorovnej = G => { let a = -hs, b = hs; const P = new Float64Array(ND); for (let i = 0; i < 24; i++) { const m = (a + b) / 2; for (let d = 0; d < ND; d++) P[d] = G[d] + m; if (soucet(podil(P)) < cil) a = m; else b = m; } return P; };
      let G = F;
      for (let i = 0; i < PRUCHODU; i++) G = vyhlad(G, nd, 0.7);
      F = dorovnej(G);
      for (let d = 0; d < ND; d++) F[d] = max(F[d], min(beta[d], psiN[d] + strop));
      // úzké škvíry a vruby zacelit (nafouknout a zase stáhnout): vydutá místa mají poloměr aspoň hs
      F = srovnejVzdalenost(vyhlad(F, nd, 0.4), nd, h, PAS);
      for (let d = 0; d < ND; d++) F[d] += hs;
      F = srovnejVzdalenost(F, nd, h, PAS);
      for (let d = 0; d < ND; d++) F[d] -= hs;
      F = vyhlad(vyhlad(F, nd, 0.5), nd, 0.5);
      // tuhost hotového tvaru; vyhlazením se mohla trochu změnit – chybí-li, povrch se o kousek nafoukne
      if (posledni) {
        const chci = u.tuhost / 100, posunute = q => F.map(x => x + q);
        let v = over(F), a = 0, b = 0;
        for (let q = 0.12 * hs; v.tuhost < chci && b < 2.5 * hs; q *= 2) { a = b; b = a + q; v = over(posunute(b)); }
        for (let i = 0; b > a && i < 3; i++) { const m = (a + b) / 2, x = over(posunute(m)); if (x.tuhost < chci) a = m; else { b = m; v = x; } }
        if (b > 0) { F = posunute(b); v = over(F); }          // (naposledy se mohl počítat jiný posun)
        odhad.tuhost = min(100, v.tuhost * 100); odhad.namahani = v.spicka() * 100;
      }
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
  function zatizeni(E, mista, p, k, t, h, o, prvky) {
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
    const pridej = (tlaci, drzi, krut) => {
      const volny = new Uint8Array(nuz).fill(1), drzeno = new Set(), zat = [];
      for (let v = 0; v < nuz; v++) if (patri[v] >= 0 && drzi(patri[v])) { volny[v] = 0; drzeno.add(koren(v)); }
      for (let v = 0; v < nuz; v++) if (patri[v] >= 0 && tlaci(patri[v]) && drzeno.has(koren(v))) zat.push(v);
      if (!zat.length) return;
      const novy = () => { const st = { f: new Float64Array(nuz * 3), volny, u: new Float64Array(nuz * 3) }; stavy.push(st); return st; };
      for (let c = 0; c < 3; c++) { const st = novy(); for (const v of zat) st.f[v * 3 + c] = 1 / zat.length; }
      if (!krut) return;
      const [A, B] = zive.map(i => mista[i].stred), a = B.map((x, c) => x - A[c]), l = hypot(...a) || 1, st = novy();
      const c = [0, 1, 2].map(i => zat.reduce((q, v) => q + o[i] + E.kde[v * 3 + i] * h[i], 0) / zat.length);
      for (const v of zat) { const r = [0, 1, 2].map(i => o[i] + E.kde[v * 3 + i] * h[i] - c[i]); for (let i = 0; i < 3; i++) st.f[v * 3 + i] = (a[(i + 1) % 3] * r[(i + 2) % 3] - a[(i + 2) % 3] * r[(i + 1) % 3]) / l / H / zat.length; }
    };
    if (zive.length === 2) pridej(i => i === jadra[0], i => i === jadra[1], true);
    else for (let q = 0; q < jadra.length; q++) pridej(i => skup.get(i) === q, i => skup.get(i) !== q, false);
    // Čtyři místa a víc: dvě blízké díry by se opřely jedna o druhou a spojka ke zbytku dílu by „nic nenesla“. Proto ještě v každém
    // kusu drží jen největší místo a všechna ostatní se tlačí naráz – každé s ním musí zůstat spojené.
    if (zive.length > 3) {
      const nejvetsi = new Map();
      for (let v = 0; v < nuz; v++) if (patri[v] >= 0) { const k0 = koren(v), i = nejvetsi.get(k0); if (i === undefined || mista[patri[v]].obsah > mista[i].obsah + 1e-6 || (abs(mista[patri[v]].obsah - mista[i].obsah) <= 1e-6 && patri[v] < i)) nejvetsi.set(k0, patri[v]); }
      const drzi = new Set(nejvetsi.values());
      pridej(i => !drzi.has(i), i => drzi.has(i), false);
    }
    if (!stavy.length) throw new Error('každý kus dílu se drží jen za jedno místo – klikni na další plochu, která má zůstat');
    return stavy;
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

  /** Odlehčí Manifold m (zůstane volajícímu). s = sklad objektů. Vrací {m, ubrane (původní id nových stěn), odhad}. */
  M.odlehciTvar = function (w, m, s, u, sv, prubeh = null) {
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
    return { m: out, ubrane: N.originalID(), odhad: Object.assign(T.odhad, { podil: out.volume() / V0, kusu: pocet(out), kusuPred: puvodni.filter(c => c.volume() > 0).length + (sami ? sami.kusy.filter(c => c.volume() > 0).length : 0) }) };
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
