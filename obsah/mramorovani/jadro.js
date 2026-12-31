/* ============================================================
   mramorovani/jadro.js – barvy na hladině bez DOM
   Prohlížeč i worker: self.MRAMOR, node: module.exports. Délky v milimetrech.

   Každý krok (kapka, hřeben, vír, stylus…) je přesné zobrazení roviny na sebe.
   Obraz vzniká pozpátku: bod papíru projde kroky od posledního k prvnímu, dokud
   nespadne do některé kapky – ta mu dá barvu. Barvy se proto nikdy nerozmažou a
   tentýž předpis dá náhled i tisk v libovolném rozlišení.

   Kapka (Lu, Jaffer, Jin, Zhao, Mao: Mathematical Marbling, IEEE CG&A 32/6, 2012):
     P' = C + (P − C)·√(1 + r²/|P − C|²)  … plochy ostatních skvrn se nemění.
   Kapka z hodu štětcem působí jen do vzdálenosti R (vana má konečnou velikost):
     |P' − C|² = r² + |P − C|²·(1 − r²/R²) pro |P − C| < R – barvy v dosahu se stlačí
     všechny stejným poměrem 1 − r²/R², za hranicí R se nic nepohne; R → ∞ dá vzorec výš.
   Hřeben = smyk rovnoběžně s tahem, vír = otočení závislé jen na vzdálenosti: obojí
   plochu zachovává přesně. Stylus = pole rychlostí bez zdrojů (proudová funkce
   ψ = y·g(r)) integrované implicitním středem, který plochu zachovává také.
   ============================================================ */
(function (koren, tvorba) {
  if (typeof module === 'object' && module.exports) module.exports = tvorba();
  else koren.MRAMOR = tvorba();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PI = Math.PI, TAU = 2 * PI;
  const mez = (x, a, b) => (x < a ? a : x > b ? b : x);
  const cislo = (x, nahrada) => (Number.isFinite(+x) ? +x : nahrada);

  /* ---------- náhoda ---------- */
  function nahoda(seed) {                       // mulberry32
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const zamichej = (a, b) => { let h = Math.imul((a | 0) ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul((b | 0) + 0x7F4A7C15, 0xC2B2AE35); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); return (h ^ (h >>> 13)) >>> 0; };
  function gauss(n) { let u = 0; while (u < 1e-9) u = n(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * n()); }
  /* rychlá hašovací funkce mřížky → 0…1 */
  function has(ix, iy, s) { let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  /* sinus z tabulky (chyba < 2·10⁻⁷): smyk po jakékoli funkci plochu zachová a zpět i vpřed jde táž funkce */
  const NS = 4096, ST = new Float64Array(NS + 2); for (let i = 0; i < NS + 2; i++) ST[i] = Math.sin(i / NS * TAU);
  function sinus(x) { let p = x * (NS / TAU); p -= Math.floor(p / NS) * NS; const i = p | 0; return ST[i] + (ST[i + 1] - ST[i]) * (p - i); }

  /* ---------- vzorce jednotlivých kroků (pro testy a obrysy) ---------- */
  function kapkaVpred(dx, dy, r, R) {           // posun bodu, vektor od středu kapky
    const d2 = dx * dx + dy * dy, r2 = r * r;
    if (R !== Infinity && d2 >= R * R) return 1;
    const k = R === Infinity ? 1 : 1 - r2 / (R * R);
    return d2 === 0 ? 0 : Math.sqrt((r2 + d2 * k) / d2);
  }
  function kapkaZpet(dx, dy, r, R) {            // −1 = bod leží v kapce
    const d2 = dx * dx + dy * dy, r2 = r * r;
    if (d2 < r2) return -1;
    if (R === Infinity) return Math.sqrt(1 - r2 / d2);
    if (d2 >= R * R) return 1;
    return Math.sqrt((d2 - r2) / (d2 * (1 - r2 / (R * R))));
  }

  /* ============================================================
     Kroky: továrna → objekt { zpet(D), vpred(P) }
     D = dávka bodů {X,Y,A (aktivní indexy), n, B (barva), U,V (místo v kapce), Q (poloměr), I (číslo kapky)}
     ============================================================ */

  /* profil hřebenu: odpověď barvy v mezeře mezi hroty, f = −1…1 (hroty na krajích), 0…1 */
  function profilHrebenu(typ, ostrost) {
    if (typ === 'brazda') {                     // řídké hroty tažené daleko: úzká brázda, jinde klid
      const L = 0.006, l = mez(0.75 - 0.6 * ostrost, 0.08, 0.75), h = Math.log((l * l + L * L) / (L * L));
      const g = d => Math.log((l * l + d * d) / (L * L + d * d)) / h;
      const u0 = g(0) + 2 * g(2) + 2 * g(4), u1 = 2 * g(1) + 2 * g(3) + g(5);
      return f => { const d = 1 - Math.abs(f); return (g(d) + g(2 - d) + g(2 + d) + g(4 - d) + g(4 + d) - u1) / (u0 - u1); };
    }
    if (typ === 'jaffer') {                     // α·λ/(d+λ) z článku, srovnané na 0…1
      const l = mez(0.6 - 0.5 * ostrost, 0.05, 0.6), a = l / (1 + l);
      return f => (l / (1 - Math.abs(f) + l) - a) / (1 - a);
    }
    const p = 2 + 5 * ostrost, q = 1 / (2 + 1.5 * ostrost);     // jazyky: oblé čelo, zúžení do vlasu u hrotu
    return f => 1 - Math.pow(Math.max(0, 1 - Math.pow(Math.abs(f), p)), q);
  }

  /* vlastní hřeben: T přes jednu periodu z mezer mezi hroty (mm); první hrot leží v 0. Mezi hroty stejný profil jako
     u pravidelného hřebenu; v mezeře užší, než je nejširší, strhnou hroty i střed (čím blíž jsou, tím víc).
     zbytek > 0 = lišta se neopakuje: za krajními hroty posun doznívá a dál se nepohne nic. */
  function vlastniHreben(T, N, per, o, pr, n) {
    const g = o.mezery, m = g.length, sir = Math.max(...g), l = 0.3 * sir, strh = d => l / (d / 2 + l), v0 = strh(sir), hr = [], sila = [], jednou = o.zbytek > 0, k = jednou ? m + 1 : m; let s = 0, prum = 0;
    for (let i = 0; i < k; i++) { const vedle = Math.min(g[i % m] || sir, g[(i + m - 1) % m]); hr.push(s + (n() - 0.5) * o.nerovnost * 0.35 * vedle); sila.push(1 + (n() - 0.5) * o.nerovnost * 0.5); s += g[i % m]; }
    if (!jednou) { hr.push(hr[0] + per); sila.push(sila[0]); }
    for (let i = 0, h = 0; i <= N; i++) {
      let x = i / N * per; if (x < hr[0]) x += per; else if (x >= hr[0] + per) x -= per; if (x < hr[h]) h = 0; while (h < hr.length - 1 && x >= hr[h + 1]) h++;
      if (jednou && h === m) { const a = x - hr[m], b = hr[0] + per - x; T[i] = a < sir / 2 ? pr(1 - 2 * a / sir) * sila[m] : b < sir / 2 ? pr(1 - 2 * b / sir) * sila[0] : 0; }
      else { const d = hr[h + 1] - hr[h], w = (x - hr[h]) / d, dno = Math.max(0, (strh(g[h]) - v0) / (1 - v0)); T[i] = (dno + (1 - dno) * pr(2 * w - 1)) * (sila[h] + (sila[h + 1] - sila[h]) * w); }
      prum += T[i];
    }
    T[N] = T[0]; prum = jednou ? 0 : prum / (N + 1); for (let i = 0; i <= N; i++) T[i] = (T[i] - prum) * o.tah;
  }

  /* smyk podél směru M; K(n) z tabulky přes několik hrotů, dráha s(t) = vlna + nepravidelnost ruky */
  function opHreben(o) {
    const c = Math.cos(o.uhel), s = Math.sin(o.uhel), tah = o.tah, vl = o.mezery && o.mezery.length ? o.mezery : null, m = o.hrotu, per = vl ? vl.reduce((a, b) => a + b, 0) + (o.zbytek || 0) : m * o.roztec;
    const naHrot = mez(Math.ceil(o.roztec / 0.02), 256, 2048), N = vl ? mez(Math.ceil(per / 0.02), 1024, 65536) : Math.min(65536, naHrot * m), T = new Float32Array(N + 1);
    const pr = profilHrebenu(o.profil, o.ostrost), n = nahoda(o.seed);
    const hrana = [], sila = [];
    if (vl) vlastniHreben(T, N, per, o, pr, n);
    else {
    for (let i = 0; i < m; i++) { hrana.push(i + (n() - 0.5) * o.nerovnost * 0.35); sila.push(1 + (n() - 0.5) * o.nerovnost * 0.5); }
    hrana.push(hrana[0] + m); sila.push(sila[0]);
    let prum = 0;
    for (let i = 0, h = 0; i <= N; i++) {
      let x = i / N * m; if (x < hrana[0]) x += m; else if (x >= hrana[m]) x -= m;
      if (h && x < hrana[h]) h = 0;
      while (h < m - 1 && x >= hrana[h + 1]) h++;
      const w = (x - hrana[h]) / (hrana[h + 1] - hrana[h]);
      T[i] = pr(2 * w - 1) * (sila[h] + (sila[h + 1] - sila[h]) * w); prum += T[i];
    }
    T[N] = T[0]; prum /= N + 1;
    for (let i = 0; i <= N; i++) T[i] = (T[i] - prum) * tah;      // průměrný posun 0: arch neodplave
    }
    const nk = N / per, faze = o.faze, vlny = o.vlny.length / 3, V = Float64Array.from(o.vlny);
    const draha = t => { let y = 0; for (let j = 0; j < vlny; j++) y += V[3 * j] * sinus(V[3 * j + 1] * t + V[3 * j + 2]); return y; };
    const K = d => { let p = (d - faze) * nk; p -= Math.floor(p / N) * N; const i = p | 0; return T[i] + (T[i + 1] - T[i]) * (p - i); };
    return {
      typ: 'hreben',
      zpet(D) {
        const { X, Y, A } = D, nn = D.n;
        for (let a = 0; a < nn; a++) {
          const i = A[a], x = X[i], y = Y[i];
          const t1 = x * c + y * s, d = -x * s + y * c;
          let n0 = d;
          if (vlny) n0 -= draha(t1);
          let p = (n0 - faze) * nk; p -= Math.floor(p / N) * N; const q = p | 0, k = T[q] + (T[q + 1] - T[q]) * (p - q);
          const t0 = t1 - k, e = vlny ? n0 + draha(t0) : d;
          X[i] = t0 * c - e * s; Y[i] = t0 * s + e * c;
        }
      },
      vpred(P) { const t0 = P[0] * c + P[1] * s, e = -P[0] * s + P[1] * c, n0 = e - draha(t0), t1 = t0 + K(n0), d = n0 + draha(t1); P[0] = t1 * c - d * s; P[1] = t1 * s + d * c; },
    };
  }

  /* obdélník, ve kterém leží živé body dávky: kroky s malým dosahem podle něj přeskočí dávky, na které nesahají */
  function ramec(D) { const { X, Y, A } = D; let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (let k = 0, n = D.n; k < n; k++) { const x = X[A[k]], y = Y[A[k]]; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; } return [a, b, c, d]; }

  /* otočení kolem středu, úhel jen podle vzdálenosti (tabulka) */
  function opVir(o) {
    const N = 2048, T = new Float32Array(N + 2), R = o.dosah, R2 = R * R, { x: cx, y: cy, W, H, dlazdice } = o;
    for (let i = 0; i <= N; i++) T[i] = o.uhel(i / N * R);
    T[N] = T[N + 1] = 0;
    function toc(P, zn) {
      let dx = P[0] - cx, dy = P[1] - cy;
      if (dlazdice) { dx -= W * Math.round(dx / W); dy -= H * Math.round(dy / H); }
      const d2 = dx * dx + dy * dy; if (d2 >= R2) return;
      const p = Math.sqrt(d2) / R * N, i = p | 0, u = zn * (T[i] + (T[i + 1] - T[i]) * (p - i)), c = Math.cos(u) - 1, s = Math.sin(u);
      P[0] += dx * c - dy * s; P[1] += dx * s + dy * c;
    }
    const P = [0, 0];
    return {
      typ: 'vir',
      zpet(D) { const { X, Y, A } = D; if (!dlazdice) { const r = ramec(D); if (r[0] > cx + R || r[1] < cx - R || r[2] > cy + R || r[3] < cy - R) return; } for (let a = 0; a < D.n; a++) { const i = A[a]; P[0] = X[i]; P[1] = Y[i]; toc(P, -1); X[i] = P[0]; Y[i] = P[1]; } },
      vpred(Q) { toc(Q, 1); },
    };
  }

  /* několik smyků po sinusovkách = proud, foukání, chvění vody */
  function opVlneni(o) {
    const F = Float64Array.from(o.vlny), n = F.length / 4;       // [osa, amplituda, k, fáze]
    return {
      typ: 'vlneni',
      zpet(D) {
        const { X, Y, A } = D, nn = D.n;
        for (let j = n - 1; j >= 0; j--) {
          const am = F[4 * j + 1], k = F[4 * j + 2], f = F[4 * j + 3], Z = F[4 * j] ? Y : X, V = F[4 * j] ? X : Y;
          for (let a = 0; a < nn; a++) { const i = A[a]; Z[i] -= am * sinus(k * V[i] + f); }
        }
      },
      vpred(P) { for (let j = 0; j < n; j++) { const os = F[4 * j] ? 1 : 0; P[os] += F[4 * j + 1] * sinus(F[4 * j + 2] * P[1 - os] + F[4 * j + 3]); } },
    };
  }

  /* stylus: hrot jede po čáře, tekutina kolem něj proudí po ψ = y·e^(−r/L)·(1 − r²/R²)² */
  function opStylus(o) {
    const { body, L, W, H, dlazdice } = o, R = 4.2 * L, R2 = R * R, kroky = [];
    for (let i = 1; i < body.length; i++) {
      const [x0, y0] = body[i - 1], [x1, y1] = body[i], d = Math.hypot(x1 - x0, y1 - y0); if (d < 1e-6) continue;
      const n = Math.ceil(d / (0.5 * L));
      for (let k = 0; k < n; k++) kroky.push(x0 + (x1 - x0) * (k + 0.5) / n, y0 + (y1 - y0) * (k + 0.5) / n, (x1 - x0) / d, (y1 - y0) / d, d / n);
    }
    const S = Float64Array.from(kroky), pocet = S.length / 5, BL = 8, bloky = [];
    for (let b = 0; b < pocet; b += BL) {
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (let k = b; k < Math.min(pocet, b + BL); k++) { a0 = Math.min(a0, S[5 * k]); a1 = Math.max(a1, S[5 * k]); b0 = Math.min(b0, S[5 * k + 1]); b1 = Math.max(b1, S[5 * k + 1]); }
      bloky.push([a0 - R, a1 + R, b0 - R, b1 + R]);
    }
    const cely = bloky.reduce((v, b) => [Math.min(v[0], b[0]), Math.max(v[1], b[1]), Math.min(v[2], b[2]), Math.max(v[3], b[3])], [1e9, -1e9, 1e9, -1e9]);
    const R4 = 4 / R2, L1 = 1 / L, TOL = 2e-5 * L;
    /* bod (x, y) projde kroky k0 → k1 (dopředu zn = 1, pozpátku zn = −1); implicitní střed prostou iterací,
       první odhad = posun z předchozího kroku */
    const V = new Float64Array(2);
    function projed(x, y, k0, k1, zn) {
      let ex = 0, ey = 0;
      for (let k = k0; zn > 0 ? k <= k1 : k >= k1; k += zn) {
        const q = 5 * k; let dx = x - S[q], dy = y - S[q + 1];
        if (dlazdice) { dx -= W * Math.round(dx / W); dy -= H * Math.round(dy / H); }
        if (dx * dx + dy * dy >= R2) { ex = ey = 0; continue; }
        const c = S[q + 2], s = S[q + 3], h = zn * S[q + 4];
        for (let j = 0; j < 12; j++) {
          const X = dx + 0.5 * ex, Y = dy + 0.5 * ey, r2 = X * X + Y * Y; let nx = 0, ny = 0;
          if (r2 < R2) {
            const r = Math.sqrt(r2), w = 1 - r2 / R2, e = Math.exp(-r * L1) * w, g = e * w;
            if (r > 1e-9) { const a = X * c + Y * s, b = Y * c - X * s, hr = -e * (w * L1 + R4 * r) / r, ua = h * (g + b * b * hr), ub = -h * a * b * hr; nx = ua * c - ub * s; ny = ua * s + ub * c; } else { nx = h * c; ny = h * s; }
          }
          const z = Math.abs(nx - ex) + Math.abs(ny - ey); ex = nx; ey = ny; if (z < TOL) break;
        }
        x += ex; y += ey;
      }
      V[0] = x; V[1] = y;
    }
    return {
      typ: 'stylus', pocet,
      zpet(D) {
        const { X, Y, A } = D, nn = D.n, r = dlazdice ? null : ramec(D);
        if (r && (r[0] > cely[1] || r[1] < cely[0] || r[2] > cely[3] || r[3] < cely[2])) return;
        for (let b = bloky.length - 1; b >= 0; b--) {
          const a0 = bloky[b][0], a1 = bloky[b][1], b0 = bloky[b][2], b1 = bloky[b][3], mx = (a0 + a1) / 2, my = (b0 + b1) / 2, kon = Math.min(pocet, (b + 1) * BL) - 1, zac = b * BL;
          if (r && (r[0] > a1 || r[1] < a0 || r[2] > b1 || r[3] < b0)) continue;      // celá dávka leží mimo dosah hrotu
          for (let a = 0; a < nn; a++) {
            const i = A[a]; let x = X[i], y = Y[i];
            if (dlazdice) { x -= W * Math.round((x - mx) / W); y -= H * Math.round((y - my) / H); }
            if (x < a0 || x > a1 || y < b0 || y > b1) continue;
            projed(x, y, kon, zac, -1); X[i] += V[0] - x; Y[i] += V[1] - y;
            if (r) { const u = X[i], v = Y[i]; if (u < r[0]) r[0] = u; if (u > r[1]) r[1] = u; if (v < r[2]) r[2] = v; if (v > r[3]) r[3] = v; }
          }
        }
      },
      vpred(Q) { if (pocet) { projed(Q[0], Q[1], 0, pocet - 1, 1); Q[0] = V[0]; Q[1] = V[1]; } },
    };
  }

  /* jednotlivé kapky z ruky: na archu přesný vzorec s neomezeným dosahem, v dlaždici dosah do půlky */
  function opKapky(o) {
    const K = o.kapky, n = K.length, { W, H, dlazdice } = o, Rm = dlazdice ? Math.min(W, H) / 2 : Infinity;
    const C = new Float64Array(n * 4), B = new Uint8Array(n);
    K.forEach((k, i) => { C[4 * i] = k.x; C[4 * i + 1] = k.y; C[4 * i + 2] = Math.min(k.r, Rm * 0.9); C[4 * i + 3] = k.fi || 0; B[i] = k.b; });
    return {
      typ: 'kapky', C, B, pocet: n,
      zpet(D) {
        const { X, Y, A } = D;
        for (let j = n - 1; j >= 0; j--) {
          const cx = C[4 * j], cy = C[4 * j + 1], r = C[4 * j + 2], r2 = r * r, R2 = Rm * Rm, kk = dlazdice ? 1 / (1 - r2 / R2) : 1; let m = 0;
          for (let a = 0, nn = D.n; a < nn; a++) {
            const i = A[a]; let dx = X[i] - cx, dy = Y[i] - cy;
            if (dlazdice) { dx -= W * Math.round(dx / W); dy -= H * Math.round(dy / H); }
            const d2 = dx * dx + dy * dy;
            if (d2 < r2) { D.B[i] = B[j]; D.U[i] = dx / r; D.V[i] = dy / r; D.Q[i] = r; D.I[i] = o.cislo + j; continue; }
            A[m++] = i;
            if (d2 < R2) { const z = Math.sqrt((1 - r2 / d2) * kk) - 1; X[i] += dx * z; Y[i] += dy * z; }
          }
          D.n = m; if (!m) return;
        }
      },
      vpred(P, od) {
        for (let j = od || 0; j < n; j++) {
          let dx = P[0] - C[4 * j], dy = P[1] - C[4 * j + 1];
          if (dlazdice) { dx -= W * Math.round(dx / W); dy -= H * Math.round(dy / H); }
          const z = kapkaVpred(dx, dy, C[4 * j + 2], Rm) - 1; P[0] += dx * z; P[1] += dy * z;
        }
      },
    };
  }

  /* podklad: jedna barva po celé hladině; co bylo dřív, je pod ní */
  function opPodklad(b, cislo) {
    return { typ: 'podklad', zpet(D) { for (let a = 0; a < D.n; a++) { const i = D.A[a]; D.B[i] = b; D.U[i] = D.V[i] = 0; D.Q[i] = 1000; D.I[i] = cislo; } D.n = 0; }, vpred() {} };
  }

  /* hod štětcem: mnoho kapek s omezeným dosahem, hledají se přes mřížku (periodickou přes vanu) */
  const DOSAH = 3;
  function opHod(o) {
    const K = o.kapky, n = K.length, { W, H } = o;
    // kapka = elipsa: r, protažení e, směr fi → matice M do soustavy, kde je kruhem o poloměru 1
    const C = new Float64Array(n * 9), B = new Uint8Array(n);      // cx cy a b c d(M/r) ia ib id… viz níž
    let rMax = 0, sumR2 = 0;
    K.forEach((k, i) => {
      const c = Math.cos(k.fi), s = Math.sin(k.fi), e = k.e, p = 1 / (k.r * e), q = e / k.r;   // osy: r·e a r/e → plocha πr²
      // symetrická matice S = R·diag(p,q)·Rᵀ
      C[9 * i] = k.x; C[9 * i + 1] = k.y; C[9 * i + 2] = c * c * p + s * s * q; C[9 * i + 3] = c * s * (p - q); C[9 * i + 4] = s * s * p + c * c * q;
      C[9 * i + 5] = k.r; C[9 * i + 6] = k.r * e * DOSAH; B[i] = k.b;
      rMax = Math.max(rMax, k.r * e); sumR2 += k.r * k.r;
    });
    const typ = Math.sqrt(sumR2 / Math.max(1, n)), bunka = mez(typ * 1.6, 0.8, 40);
    const gx = Math.max(1, Math.round(W / bunka)), gy = Math.max(1, Math.round(H / bunka)), bx = W / gx, by = H / gy;
    const seznam = Array.from({ length: gx * gy }, () => []);
    for (let i = n - 1; i >= 0; i--) {           // sestupně podle času
      const x = C[9 * i], y = C[9 * i + 1], R = C[9 * i + 6], R2 = R * R;
      const i0 = Math.floor((x - R) / bx), i1 = Math.floor((x + R) / bx), j0 = Math.floor((y - R) / by), j1 = Math.floor((y + R) / by);
      const plnX = i1 - i0 + 1 >= gx, plnY = j1 - j0 + 1 >= gy;
      for (let j = plnY ? 0 : j0; j <= (plnY ? gy - 1 : j1); j++) for (let ii = plnX ? 0 : i0; ii <= (plnX ? gx - 1 : i1); ii++) {
        if (!plnX && !plnY) { const ddx = Math.max(ii * bx - x, 0, x - (ii + 1) * bx), ddy = Math.max(j * by - y, 0, y - (j + 1) * by); if (ddx * ddx + ddy * ddy > R2) continue; }
        seznam[((j % gy) + gy) % gy * gx + ((ii % gx) + gx) % gx].push(i);
      }
    }
    const zac = new Int32Array(gx * gy + 1); let cel = 0; seznam.forEach((z, i) => { zac[i] = cel; cel += z.length; }); zac[gx * gy] = cel;
    const S = new Int32Array(cel); seznam.forEach((z, i) => S.set(z, zac[i])); seznam.length = 0;
    // údaje kapek přímo v seznamu buňky, střed už posunutý na nejbližší kopii vany
    const L = new Float64Array(cel * 5);
    for (let b = 0; b < gx * gy; b++) { const mx = (b % gx + 0.5) * bx, my = ((b / gx | 0) + 0.5) * by; for (let k = zac[b]; k < zac[b + 1]; k++) { const q = 9 * S[k]; L[5 * k] = C[q] + W * Math.round((mx - C[q]) / W); L[5 * k + 1] = C[q + 1] + H * Math.round((my - C[q + 1]) / H); L[5 * k + 2] = C[q + 2]; L[5 * k + 3] = C[q + 3]; L[5 * k + 4] = C[q + 4]; } }
    const kk = 1 / (1 - 1 / (DOSAH * DOSAH)), D2 = DOSAH * DOSAH;
    return {
      typ: 'hod', C, B, pocet: n, prumernySeznam: cel / (gx * gy),
      zpet(D) {
        const { X, Y, A } = D, nn = D.n; let m = 0;
        for (let a = 0; a < nn; a++) {
          const i = A[a]; let ox = W * Math.floor(X[i] / W), oy = H * Math.floor(Y[i] / H), x = X[i] - ox, y = Y[i] - oy;      // ox, oy: kolikátá kopie vany
          let ci = Math.min(gx - 1, x / bx | 0), cj = Math.min(gy - 1, y / by | 0), b = cj * gx + ci, k = zac[b], kon = zac[b + 1], zasah = false;
          while (k < kon) {
            const q = 5 * k++, dx = x - L[q], dy = y - L[q + 1], b2 = L[q + 3], u = L[q + 2] * dx + b2 * dy, v = b2 * dx + L[q + 4] * dy, d2 = u * u + v * v;
            if (d2 >= D2) continue;
            const j = S[k - 1];
            if (d2 < 1) { D.B[i] = B[j]; D.U[i] = u; D.V[i] = v; D.Q[i] = C[9 * j + 5]; D.I[i] = o.cislo + j; zasah = true; break; }
            const z = Math.sqrt((1 - 1 / d2) * kk) - 1;            // v soustavě elipsy jde o násobek, v mm stejný
            x += dx * z; y += dy * z;
            if (x < 0) { x += W; ox -= W; } else if (x >= W) { x -= W; ox += W; } if (y < 0) { y += H; oy -= H; } else if (y >= H) { y -= H; oy += H; }
            const ni = Math.min(gx - 1, x / bx | 0), nj = Math.min(gy - 1, y / by | 0);
            if (ni !== ci || nj !== cj) {        // jiná buňka: pokračovat v jejím seznamu od starších kapek
              ci = ni; cj = nj; b = cj * gx + ci; let lo = zac[b], hi = zac[b + 1]; kon = hi;
              while (lo < hi) { const md = (lo + hi) >> 1; if (S[md] >= j) lo = md + 1; else hi = md; } k = lo;
            }
          }
          if (!zasah) { X[i] = x + ox; Y[i] = y + oy; A[m++] = i; }
        }
        D.n = m;
      },
      vpred(P, od) {
        for (let j = od || 0; j < n; j++) {
          const q = 9 * j; let dx = P[0] - C[q], dy = P[1] - C[q + 1]; dx -= W * Math.round(dx / W); dy -= H * Math.round(dy / H);
          const u = C[q + 2] * dx + C[q + 3] * dy, v = C[q + 3] * dx + C[q + 4] * dy, d2 = u * u + v * v; if (d2 >= D2 || d2 === 0) continue;
          const z = Math.sqrt((1 + d2 / kk) / d2) - 1; P[0] += dx * z; P[1] += dy * z;
        }
      },
    };
  }

  /* ============================================================
     Rozbalení kroků projektu na elementární operace
     ============================================================ */
  function kapkyHodu(k, W, H, seed) {
    const n = nahoda(seed), r = mez(cislo(k.r, 4), 0.1, 80), roz = mez(cislo(k.rozptyl, 0.45), 0, 1.2), pr = mez(cislo(k.protazeni, 0.25), 0, 1.5);
    const strR2 = r * r * Math.exp(2 * roz * roz), obl = k.oblast, plocha = obl ? PI * obl.r * obl.r : W * H;
    let N = Math.round(mez(cislo(k.pokryti, 0.5), 0, 8) * plocha / (PI * strR2)); N = mez(N, obl ? 1 : 0, 26000);
    const ven = [], rov = mez(cislo(k.rovnomernost, 0.6), 0, 1), smer = cislo(k.smer, 30) * PI / 180;
    const kap = (x, y) => ven.push({ x: x - W * Math.floor(x / W), y: y - H * Math.floor(y / H), r: Math.min(r * Math.exp(roz * mez(gauss(n), -2.6, 2.2)), Math.min(W, H) / (3.7 * DOSAH)), e: Math.min(1.8, Math.exp(Math.abs(gauss(n)) * pr * 0.5)), fi: smer + gauss(n) * 0.7, b: k.b | 0 });
    if (obl) { for (let i = 0; i < N; i++) { const q = Math.sqrt(n()) * obl.r, u = n() * TAU; kap(obl.x + q * Math.cos(u), obl.y + q * Math.sin(u)); } return ven; }
    if (!N) return ven;
    const sl = Math.max(1, Math.round(Math.sqrt(N * W / H))), ra = Math.ceil(N / sl), bun = Array.from({ length: sl * ra }, (_, i) => i);
    for (let i = bun.length - 1; i > 0; i--) { const j = n() * (i + 1) | 0; [bun[i], bun[j]] = [bun[j], bun[i]]; }
    const f = 1 + (1 - rov) * 5;
    for (let i = 0; i < N; i++) { const b = bun[i]; kap(((b % sl) + 0.5 + (n() - 0.5) * f) * W / sl, ((b / sl | 0) + 0.5 + (n() - 0.5) * f) * H / ra); }
    return ven;
  }

  function nepravidelnost(n, sila, delka, dlazdice) {               // pomalé vychýlení dráhy ruky
    const v = []; if (!(sila > 0)) return v;
    for (let i = 0; i < 2; i++) {
      let lam = (90 + 130 * n()) / (1 + i * 0.9);
      if (dlazdice) lam = delka / Math.max(1, Math.round(delka / lam));
      v.push(sila * (0.6 + 0.6 * n()) / (1 + i), TAU / lam, n() * TAU);
    }
    return v;
  }

  function rozbalHreben(k, W, H, dl, seed, ops) {
    let uhel = cislo(k.uhel, 0), roztec = Math.max(0.8, cislo(k.roztec, 10));
    if (dl) uhel = Math.round(uhel / 90) * 90;
    const svisly = Math.abs(Math.round(uhel / 90)) % 2 === 1, kolmo = dl ? (svisly ? W : H) : Math.max(W, H), podel = svisly ? H : W;
    let hrotu = 23, vl = null, zbytek = 0;
    if (k.mezery && k.mezery.length) {          // vlastní hřeben: mezery v mm, volitelně jen jedna lišta (jednou)
      vl = k.mezery.slice(); let c = vl.reduce((a, b) => a + b, 0); const nej = Math.max(...vl);
      if (dl) { const q = k.jednou ? (c + nej > kolmo ? kolmo / (c + nej) : 1) : kolmo / Math.max(1, Math.round(kolmo / c)) / c; vl = vl.map(x => x * q); c *= q; if (k.jednou) zbytek = kolmo - c; }
      else if (k.jednou) zbytek = 3 * Math.max(W, H) + 2 * nej;
      roztec = c / vl.length; hrotu = vl.length;
    } else if (dl) { hrotu = Math.max(1, Math.round(kolmo / roztec)); roztec = kolmo / hrotu; }
    const n = nahoda(seed), rad = uhel * PI / 180;
    const vlna = k.vlna && +k.vlna.a ? { a: +k.vlna.a, l: Math.max(8, cislo(k.vlna.l, 80)), f: cislo(k.vlna.f, 0) * PI / 180 } : null;
    if (vlna && dl) vlna.l = podel / Math.max(1, Math.round(podel / vlna.l));
    const jit = nepravidelnost(n, cislo(k.ruka, 0.3) * Math.min(3, roztec * 0.35), podel, dl);
    const zakl = { uhel: rad, roztec, hrotu, profil: k.profil || 'jazyky', ostrost: mez(cislo(k.ostrost, 0.3), 0, 1), nerovnost: mez(cislo(k.ruka, 0.3), 0, 1) };
    if (vl) { zakl.mezery = vl; zakl.zbytek = zbytek; }
    const f0 = vl ? cislo(k.kde, 0) : cislo(k.faze, 0.5) * roztec, tah = cislo(k.tah, 10);
    const pridej = (fz, th, zn, sd) => ops.push(opHreben(Object.assign({}, zakl, { faze: fz, tah: th, seed: sd, vlny: (vlna ? [vlna.a * zn, TAU / vlna.l, vlna.f] : []).concat(jit) })));
    if (k.rady === 2) {                         // dvě řady zubů proti sobě: střídavě po malých dílech = současný tah
      const D = 4; for (let i = 0; i < D; i++) { pridej(f0, tah / D, 1, seed + 1); pridej(f0 + roztec / 2, tah / D, -1, seed + 2); }
    } else if (k.zpet) {                        // tam a zpět, druhý průchod půlí první
      pridej(f0, tah, 1, seed + 1); pridej(f0 + roztec / 2, -tah, 1, seed + 2);
    } else pridej(f0, tah, 1, seed + 1);
  }

  function uhelViru(k, dosah) {
    const ot = cislo(k.otacky, 1) * TAU, R = Math.max(1, cislo(k.r, 25)), utlum = q => { const w = 1 - q * q; return w > 0 ? w * w : 0; };
    if (k.profil === 'kotouc') return d => ot * (d < R * 0.75 ? 1 : utlum(mez((d - R * 0.75) / (dosah - R * 0.75), 0, 1)) ** 1.3);     // střed se točí celý, stříhá se prstenec
    const j = R * 0.16;                          // spirála: nejvíc u středu, 1/d
    return d => ot * (R * 0.42 / (Math.hypot(d, j) + R * 0.26)) * utlum(d / dosah);
  }

  function rozbalVlneni(k, W, H, dl, seed, ops) {
    const n = nahoda(seed), sila = cislo(k.sila, 6), vel = Math.max(6, cislo(k.velikost, 90)), okt = mez(Math.round(cislo(k.zmeny, 3)), 1, 6), v = [];
    let a = sila, l = vel;
    for (let i = 0; i < okt; i++) {
      for (let os = 0; os < 2; os++) for (let j = 0; j < 2; j++) {
        let lam = l * (0.75 + 0.6 * n()); const p2 = os ? H : W;      // svislý posun závisí na x → vlna musí vyjít na šířku
        if (dl) lam = p2 / Math.max(1, Math.round(p2 / lam));
        v.push(os ? 0 : 1, a * (0.5 + 0.7 * n()) * (n() < 0.5 ? -1 : 1), TAU / lam, n() * TAU);
      }
      l *= 0.47; a *= 0.36;
    }
    ops.push(opVlneni({ vlny: v }));
  }

  /* krok 'prstence' = střídavé kapky barvy a čiré vody do téhož místa (suminagaši) */
  function kapkyPrstencu(k, seed) {
    const n = nahoda(seed), ven = [], N = mez(Math.round(cislo(k.pocet, 12)), 1, 80), r = Math.max(0.3, cislo(k.r, 5));
    for (let i = 0; i < N; i++) for (const [b, f] of [[k.b | 0, 1], [k.b2 | 0, cislo(k.pomer, 1)]]) {
      const x = k.x + gauss(n) * r * 0.10, y = k.y + gauss(n) * r * 0.10; ven.push({ x, y, r: r * Math.sqrt(f) * (0.8 + 0.4 * n()), b });
    }
    return ven;
  }

  /* dlouhý tah pramínkem → díly, z nichž každý se vejde do kapek jednoho kroku; co je nad nejvíc dílů, se vrátí v zbytek */
  const NEJ_LINKA = 1500;
  function rozdelLinku(body, r, nejDilu) {
    const nej = (NEJ_LINKA - 20) * 0.9 * Math.max(0.12, r / 1.75), ven = [[body[0]]]; let s = 0;
    for (let i = 1; i < body.length; i++) {
      let [x, y] = body[i - 1]; const [x1, y1] = body[i];
      for (;;) {
        const d = Math.hypot(x1 - x, y1 - y), dil = ven[ven.length - 1], zb = nej - s;
        if (d <= zb && dil.length < 1999) { dil.push([x1, y1]); s += d; break; }
        if (ven.length >= nejDilu) return { dily: ven, zbytek: true };
        const f = Math.min(1, zb / d); x += (x1 - x) * f; y += (y1 - y) * f; const q = [Math.round(x * 100) / 100, Math.round(y * 100) / 100]; dil.push(q); ven.push([q]); s = 0; if (f === 1) break;
      }
    }
    return { dily: ven, zbytek: false };
  }

  /* krok 'linka' = pramínek barvy podél čáry: husté kapky, které na sebe navazují (šířka pruhu ≈ 2r) */
  function kapkyLinky(k) {
    const a = Math.max(0.12, cislo(k.r, 1) / 1.75), krok = a * 0.9, ven = [], b = k.body; let zb = 0;
    if (b.length === 1) return [{ x: b[0][0], y: b[0][1], r: cislo(k.r, 1), b: k.b }];
    for (let i = 1; i < b.length; i++) { const dx = b[i][0] - b[i - 1][0], dy = b[i][1] - b[i - 1][1], d = Math.hypot(dx, dy); let s = zb; for (; s <= d && ven.length < NEJ_LINKA; s += krok) ven.push({ x: b[i - 1][0] + dx * (d ? s / d : 0), y: b[i - 1][1] + dy * (d ? s / d : 0), r: a, b: k.b }); zb = s - d; }
    return ven;
  }

  const VYCHOZI = {
    format: 'mramorovani', verze: 1, nazev: '', sirka: 210, vyska: 297, seed: 1, dlazdice: false,
    papir: { barva: '#efe6d2', zrno: 0.5, prenos: 'zadny', sila: 0.5, uhel: 35, krok: 11 },
    paleta: [{ nazev: 'čirá', barva: '', prisada: 'cira' }], kroky: [],
  };

  const NEJ_MEZER = 60, NEJ_VRSTEV = 3;
  /* maska = kde na papíře barva nechytí (nápis, tvar); obrat = chytí jen tam. Obrysy počítá maska.js. */
  const TVARY = ['', 'obdelnik', 'stitek', 'oval', 'srdce', 'hvezda', 'list', 'vlastni'];
  function opravMasku(m, W, H) {
    if (!m || typeof m !== 'object') return null; const num = (x, a, b, n) => mez(cislo(x, n), a, b);
    const o = { tvar: TVARY.includes(m.tvar) ? m.tvar : '', text: typeof m.text === 'string' ? m.text.replace(/\r/g, '').split('\n').slice(0, 5).map(r => r.slice(0, 60)).join('\n') : '', obrat: !!m.obrat, x: num(m.x, -500, 1500, W / 2), y: num(m.y, -500, 1500, H / 2), sirka: num(m.sirka, 3, 1200, W * 0.5), vyska: num(m.vyska, 3, 1200, H * 0.25), uhel: num(m.uhel, -180, 180, 0), pismo: typeof m.pismo === 'string' && /^[a-z0-9_-]{1,30}$/.test(m.pismo) ? m.pismo : 'marcellus', velikost: num(m.velikost, 2, 400, Math.min(W, H) / 8), radky: num(m.radky, 0.8, 3, 1.6) };
    if (m.obtah) o.obtah = true;
    if (o.tvar === 'vlastni') { let zb = 6000; o.body = (Array.isArray(m.body) ? m.body : []).slice(0, 400).map(r => (Array.isArray(r) ? r : []).filter(b => Array.isArray(b) && Number.isFinite(+b[0]) && Number.isFinite(+b[1])).slice(0, Math.max(0, zb)).map(b => [mez(+b[0], -2, 2), mez(+b[1], -2, 2)])).filter(r => { zb -= r.length; return r.length > 2; }); if (!o.body.length) { o.tvar = ''; delete o.body; } }
    return o.tvar || o.text.trim() ? o : null;
  }
  const TYPY = ['podklad', 'kapka', 'hod', 'prstence', 'linka', 'hreben', 'stylus', 'vir', 'vlneni', 'otisk'];
  /* srovná data z cizího souboru, vyhodí nesmysly */
  function oprav(p) {
    p = p && typeof p === 'object' ? p : {};
    const v = JSON.parse(JSON.stringify(VYCHOZI)), hex = (h, n) => (/^#[0-9a-f]{6}$/i.test(h) ? h.toLowerCase() : n);
    const o = { format: 'mramorovani', verze: 1, nazev: String(p.nazev || '').slice(0, 80), recept: String(p.recept || '').slice(0, 40), seed: (cislo(p.seed, 1) >>> 0) % 1000000, dlazdice: !!p.dlazdice, sirka: mez(cislo(p.sirka, 210), 20, 1000), vyska: mez(cislo(p.vyska, 297), 20, 1000) };
    const pp = p.papir || {};
    o.papir = { barva: hex(pp.barva, v.papir.barva), zrno: mez(cislo(pp.zrno, 0.5), 0, 1), prenos: ['zadny', 'spanelska', 'moare'].includes(pp.prenos) ? pp.prenos : 'zadny', sila: mez(cislo(pp.sila, 0.5), 0, 1), uhel: mez(cislo(pp.uhel, 35), -180, 180), krok: mez(cislo(pp.krok, 11), 3, 60) };
    o.paleta = (Array.isArray(p.paleta) ? p.paleta : []).slice(0, 24).map(b => ({ nazev: String((b && b.nazev) || '').slice(0, 40), barva: hex(b && b.barva, '#888888'), prisada: ['', 'cira', 'terpentyn', 'olej', 'louh'].includes(b && b.prisada) ? b.prisada : '' }));
    if (!o.paleta.length) o.paleta = [{ nazev: 'čirá', barva: '#ffffff', prisada: 'cira' }];
    const nb = o.paleta.length - 1, num = (x, a, b, n) => mez(cislo(x, n), a, b), sour = (k, z) => { z.x = num(k.x, -2000, 3000, o.sirka / 2); z.y = num(k.y, -2000, 3000, o.vyska / 2); };
    const papirKroku = (z, k) => { z.prenos = ['zadny', 'spanelska', 'moare'].includes(k.prenos) ? k.prenos : 'zadny'; z.sila = num(k.sila, 0, 1, 0.5); z.uhel = num(k.uhel, -180, 180, 35); z.krok = num(k.krok, 3, 60, 11); };
    const ma = opravMasku(p.maska, o.sirka, o.vyska); if (ma) o.maska = ma; let otisku = 0;
    o.kroky = (Array.isArray(p.kroky) ? p.kroky : []).filter(k => k && TYPY.includes(k.t) && (k.t !== 'otisk' || ++otisku < NEJ_VRSTEV)).slice(0, 1500).map(k => {
      const z = { t: k.t }; if (k.skryty) z.skryty = true; if (k.popis) z.popis = String(k.popis).slice(0, 300); if (k.seed !== undefined) z.seed = cislo(k.seed, 0) >>> 0;
      if (k.t === 'podklad') z.b = num(k.b, 0, nb, 0) | 0;
      else if (k.t === 'kapka') { sour(k, z); z.r = num(k.r, 0.2, 200, 6); z.b = num(k.b, 0, nb, 0) | 0; }
      else if (k.t === 'hod') { Object.assign(z, { b: num(k.b, 0, nb, 0) | 0, r: num(k.r, 0.15, 60, 4), rozptyl: num(k.rozptyl, 0, 1.2, 0.45), pokryti: num(k.pokryti, 0, 8, 0.5), rovnomernost: num(k.rovnomernost, 0, 1, 0.6), protazeni: num(k.protazeni, 0, 1.5, 0.25), smer: num(k.smer, -360, 360, 30) }); if (k.oblast) { z.oblast = { r: num(k.oblast.r, 1, 500, 20) }; sour(k.oblast, z.oblast); } }
      else if (k.t === 'prstence') { sour(k, z); Object.assign(z, { r: num(k.r, 0.3, 60, 5), pocet: num(k.pocet, 1, 80, 12) | 0, b: num(k.b, 0, nb, 0) | 0, b2: num(k.b2, 0, nb, 0) | 0, pomer: num(k.pomer, 0.05, 8, 1) }); }
      else if (k.t === 'hreben') { Object.assign(z, { uhel: num(k.uhel, -360, 360, 0), roztec: num(k.roztec, 0.8, 300, 10), tah: num(k.tah, -3000, 3000, 10), faze: num(k.faze, -5, 5, 0.5), profil: ['jazyky', 'brazda', 'jaffer'].includes(k.profil) ? k.profil : 'jazyky', ostrost: num(k.ostrost, 0, 1, 0.3), ruka: num(k.ruka, 0, 1, 0.3), rady: +k.rady === 2 ? 2 : 1, zpet: !!k.zpet }); if (k.vlna && +k.vlna.a) z.vlna = { a: num(k.vlna.a, -200, 200, 0), l: num(k.vlna.l, 8, 1000, 80), f: num(k.vlna.f, -720, 720, 0) }; const g = (Array.isArray(k.mezery) ? k.mezery : []).slice(0, NEJ_MEZER).map(Number).filter(Number.isFinite).map(x => mez(x, 0.8, 300)); if (g.length) { z.mezery = g; z.kde = num(k.kde, -1500, 1500, 0); if (k.jednou) z.jednou = true; } }
      else if (k.t === 'stylus' || k.t === 'linka') { if (k.t === 'linka') z.b = num(k.b, 0, nb, 0) | 0; z.r = num(k.r, k.t === 'linka' ? 0.2 : 0.5, 20, 3); z.body = (Array.isArray(k.body) ? k.body : []).filter(b => Array.isArray(b) && Number.isFinite(+b[0]) && Number.isFinite(+b[1])).slice(0, 2000).map(b => [mez(+b[0], -2000, 3000), mez(+b[1], -2000, 3000)]); }
      else if (k.t === 'vir') { sour(k, z); Object.assign(z, { r: num(k.r, 2, 300, 25), otacky: num(k.otacky, -12, 12, 1), profil: k.profil === 'kotouc' ? 'kotouc' : 'spirala' }); }
      else if (k.t === 'vlneni') Object.assign(z, { sila: num(k.sila, 0, 80, 6), velikost: num(k.velikost, 6, 1000, 90), zmeny: num(k.zmeny, 1, 6, 3) | 0 });
      else if (k.t === 'otisk') { z.kryti = num(k.kryti, 0.2, 1, 0.92); papirKroku(z, k); const m = opravMasku(k.maska, o.sirka, o.vyska); if (m) z.maska = m; }
      return z;
    });
    return o;
  }

  /* projekt → scéna; doKroku = počítat jen prvních N kroků (přehrávání, historie).
     Krok 'otisk' uzavře vrstvu: papír se sejme, uschne a položí na novou hladinu. Scéna je horní vrstva,
     pod = scéna pod ní; nastavení otisku (maska, vlny) má spodní vrstva z kroku, horní z projektu. */
  function sestav(p, doKroku) {
    const N = doKroku === undefined ? p.kroky.length : Math.min(doKroku, p.kroky.length); let od = 0, pod = null, kryti = 1, cis = 1, dalsi = null;
    for (let i = 0; i < p.kroky.length; i++) { const k = p.kroky[i]; if (k.t !== 'otisk' || k.skryty) continue; if (i >= N) { dalsi = k; break; } const v = vrstva(p, od, i, cis); cis = v.cis; Object.assign(v, { papir: Object.assign({}, p.papir, { prenos: k.prenos, sila: k.sila, uhel: k.uhel, krok: k.krok }), maska: k.maska || null, pod, kryti }); pod = v; kryti = k.kryti; od = i + 1; }
    const v = vrstva(p, od, N, cis); return Object.assign(v, { papir: dalsi ? Object.assign({}, p.papir, { prenos: dalsi.prenos, sila: dalsi.sila, uhel: dalsi.uhel, krok: dalsi.krok }) : p.papir, maska: (dalsi ? dalsi.maska : p.maska) || null, pod, kryti });
  }
  function vrstva(p, od, N, cis) {
    const W = p.sirka, H = p.vyska, dl = !!p.dlazdice, ops = [], spolecne = { W, H, dlazdice: dl };
    for (let i = od; i < N; i++) {
      const k = p.kroky[i]; if (k.skryty || k.t === 'otisk') continue;
      const seed = zamichej(p.seed, k.seed !== undefined ? k.seed : 1000 + i * 7);
      let o = null;
      if (k.t === 'podklad') { o = opPodklad(k.b, cis); cis++; }
      else if (k.t === 'kapka') { const sk = [k]; while (i + 1 < N && p.kroky[i + 1].t === 'kapka') { i++; if (!p.kroky[i].skryty) sk.push(p.kroky[i]); } o = opKapky(Object.assign({ kapky: sk, cislo: cis }, spolecne)); }
      else if (k.t === 'prstence') o = opKapky(Object.assign({ kapky: podil(kapkyPrstencu(k, seed), k), cislo: cis }, spolecne));
      else if (k.t === 'linka') { if (k.body.length) o = opKapky(Object.assign({ kapky: podil(kapkyLinky(k), k), cislo: cis }, spolecne)); }
      else if (k.t === 'hod') { const s = podil(kapkyHodu(k, W, H, seed), k); if (s.length) o = opHod(Object.assign({ kapky: s, cislo: cis }, spolecne)); }
      else if (k.t === 'hreben') rozbalHreben(k, W, H, dl, seed, ops);
      else if (k.t === 'vlneni') rozbalVlneni(k, W, H, dl, seed, ops);
      else if (k.t === 'stylus') { if (k.body.length > 1) o = opStylus(Object.assign({ body: k.body, L: dl ? Math.min(k.r, Math.min(W, H) / 12) : k.r }, spolecne)); }
      else if (k.t === 'vir') { const dosah = Math.min(k.profil === 'kotouc' ? k.r * 1.7 : k.r * 2.4, dl ? Math.min(W, H) / 2 : Infinity); o = opVir(Object.assign({ x: k.x, y: k.y, dosah, uhel: uhelViru(k, dosah) }, spolecne)); }
      if (o) { if (o.pocet && o.C) cis += o.pocet; ops.push(o); }
    }
    return { W, H, dlazdice: dl, ops, cis, paleta: p.paleta, papir: p.papir, seed: p.seed };
  }

  /* rozpracovaný krok (t = 0…1) pro přehrávání vzniku */
  function castKroku(k, t) {
    const z = Object.assign({}, k);
    if (k.t === 'kapka') z.r = k.r * Math.sqrt(Math.max(0.0004, t));
    else if (k.t === 'hod' || k.t === 'prstence' || k.t === 'linka') z.podil = t;
    else if (k.t === 'hreben') z.tah = k.tah * t;
    else if (k.t === 'vir') z.otacky = k.otacky * t;
    else if (k.t === 'vlneni') z.sila = k.sila * t;
    else if (k.t === 'stylus') {
      const d = [0]; for (let i = 1; i < k.body.length; i++) d.push(d[i - 1] + Math.hypot(k.body[i][0] - k.body[i - 1][0], k.body[i][1] - k.body[i - 1][1]));
      const c = d[d.length - 1] * t, b = [k.body[0]]; for (let i = 1; i < k.body.length; i++) { if (d[i] <= c) { b.push(k.body[i]); continue; } const q = (c - d[i - 1]) / (d[i] - d[i - 1] || 1); b.push([k.body[i - 1][0] + (k.body[i][0] - k.body[i - 1][0]) * q, k.body[i - 1][1] + (k.body[i][1] - k.body[i - 1][1]) * q]); break; } z.body = b;
    }
    return z;
  }
  const podil = (s, k) => (k.podil === undefined ? s : s.slice(0, Math.max(1, Math.round(s.length * k.podil))));

  /* ---------- dávka bodů ---------- */
  function davka(n) { return { X: new Float64Array(n), Y: new Float64Array(n), A: new Int32Array(n), n: 0, B: new Int16Array(n), U: new Float32Array(n), V: new Float32Array(n), Q: new Float32Array(n), I: new Int32Array(n) }; }
  /* body v X,Y (0…pocet) → barva B (−1 = holý papír) a místo v kapce */
  function sleduj(sc, D, pocet) {
    for (let i = 0; i < pocet; i++) { D.A[i] = i; D.B[i] = -1; }
    D.n = pocet;
    for (let o = sc.ops.length - 1; o >= 0 && D.n; o--) sc.ops[o].zpet(D);
  }
  function vpred(sc, P, odOp, odKapky) {        // bod před krokem → po všech krocích
    for (let o = odOp || 0; o < sc.ops.length; o++) sc.ops[o].vpred(P, o === odOp ? odKapky : 0);
    return P;
  }

  return { PI, TAU, mez, nahoda, zamichej, gauss, has, kapkaVpred, kapkaZpet, profilHrebenu, opHreben, opVir, opVlneni, opStylus, opKapky, opHod, DOSAH, kapkyHodu, kapkyPrstencu, kapkyLinky, uhelViru, VYCHOZI, TYPY, TVARY, NEJ_MEZER, NEJ_VRSTEV, opravMasku, rozdelLinku, castKroku, oprav, sestav, davka, sleduj, vpred };
});
