/* Kamenný pán – mapa ze semínka. Neukládá se, vždy se vytvoří znovu stejně (semínko + typ).
   Výšky jsou ve vrcholech mřížky (N+1)², povrch v buňkách. Hladina řeky = 0. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const N = H.DATA.N, V = N + 1;
  const { fbm, sum2, hash2 } = H.N;
  const TRAVA = 0, SKALA = 1, RUDA = 2, VODA = 3, CESTA = 4, MOST = 5;

  const TYPY = {
    ostrozna: { nazev: 'Ostrožna nad řekou', popis: 'Tři strany hlídá sráz, útočí se hlavně od šíje. Na dopravu a studnu je to drahé místo.' },
    kopec:    { nazev: 'Kopec', popis: 'Mírný svah ze všech stran. Dobrý výhled, brání se dokola.' },
    rovina:   { nazev: 'Rovina u brodu', popis: 'Snadná stavba a úrodná půda, ale žádná přirozená ochrana. Pomůže příkop.' }
  };

  const hladce = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function vytvor(seminko, typ) {
    const s = seminko | 0, R = { rng: (s ^ 0x5bd1e995) | 0 };
    const r = () => H.N.dalsi(R);
    const C = N / 2, stred = { x: C, z: C };
    const v = new Float32Array(V * V);
    // směr šíje (odkud vede hlavní cesta)
    const th = (Math.floor(r() * 8) * 45 + (r() - 0.5) * 20) * Math.PI / 180;
    const ux = Math.cos(th), uz = Math.sin(th);          // u = ke špici ostrožny / k řece
    const vlna = 2 + r() * 2.5, faze = r() * 6.28;
    const nos = 13, pul = 12.5;                          // rozměr náhorní plošiny

    // vzdálenost od osy řeky pro jednotlivé typy
    function reka(x, z) {
      const dx = x - C, dz = z - C, u = dx * ux + dz * uz, w = -dx * uz + dz * ux;
      if (typ === 'ostrozna') {
        const w2 = w + Math.sin(u * 0.09 + faze) * 1.4;
        // podkova okolo špice: vpředu oblouk, po stranách se řeka rozbíhá od šíje
        if (u > 0) return Math.hypot(u * 0.95, w2) - 25;
        const bok = Math.abs(w2) - (25 + Math.pow(-u, 1.35) * 0.16);
        return w > 0 ? bok : Math.max(bok, 0) + 8 + -u * 0.25;   // druhá strana přítok nemá, jen údolí
      }
      const d = typ === 'kopec' ? 34 : 25;
      return u - d - Math.sin(w * 0.07 + faze) * vlna * 1.4;
    }

    for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
      const dx = i - C, dz = j - C, u = dx * ux + dz * uz, w = -dx * uz + dz * ux, d = Math.hypot(dx, dz);
      const sum = fbm(i * 0.035, j * 0.035, s, 4), jemny = fbm(i * 0.13, j * 0.13, s + 91, 3) - 0.5;
      let h = 1.1 + (sum - 0.42) * 3.2;
      if (h < 0.55) h = 0.55 + (h - 0.55) * 0.15;
      if (typ === 'ostrozna') {
        const okraj = (fbm(i * 0.11, j * 0.11, s + 7, 2) - 0.5) * 4;
        // sražená plošina; na šíji (u < 0) pokračuje a pozvolna klesá do kraje
        const dw = Math.max(0, Math.abs(w) - pul - okraj * 0.5 + (u < -14 ? (u + 14) * 0.35 : 0));
        const du = Math.max(0, u - nos - okraj * 0.4);
        const m = 1 - hladce(0, u < -20 ? 13 : 4.4, Math.hypot(dw, du));
        const vyska = 5.6 - hladce(-14, -44, u) * 3.9;
        h = h + (vyska + (sum - 0.5) * 0.9 - h) * m;
      } else if (typ === 'kopec') {
        const m = 1 - hladce(8, 31, d + (fbm(i * 0.06, j * 0.06, s + 7, 2) - 0.5) * 9);
        h += 5.2 * m;
      } else {
        const m = 1 - hladce(12, 24, d);
        h = h + (1.35 + (sum - 0.5) * 0.5 - h) * Math.max(m, 0.55);
      }
      h += jemny * 0.5 * (d < 17 ? 0.25 : 1);
      // koryto
      const q = Math.abs(reka(i, j)), sirka = typ === 'rovina' ? 3.6 : 3.1;
      const k = 1 - hladce(sirka * 0.55, sirka + 3.6, q);
      if (k > 0) h = h + (-0.95 - h) * k;
      // kraj mapy zvednout do kopců (jen vzhled), řeku nechat
      const kr = Math.max(Math.abs(dx), Math.abs(dz));
      if (kr > 47 && q > 6) h += hladce(47, 58, kr) * (0.8 + sum * 1.6);
      v[j * V + i] = h;
    }

    const T = { N, V, v, seminko: s, typ, stred, ux, uz };
    T.povrch = new Uint8Array(N * N);
    T.vyska = new Float32Array(N * N);
    T.sklon = new Float32Array(N * N);
    prepocti(T);
    for (let c = 0; c < N * N; c++) if (T.vyska[c] < -0.05) T.povrch[c] = VODA;

    // skalní výchozy: v prudkém svahu a tři zaručené (dva kamenné, jeden s rudou)
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const c = z * N + x;
      if (T.povrch[c] === TRAVA && T.sklon[c] > 0.8) T.povrch[c] = SKALA;
    }
    const mista = [];
    const vychoz = (min, max, polomer, druh) => {
      const o = Math.ceil(polomer) + 2;
      let nej = null, nejs = -1e9;
      for (let p = 0; p < 400; p++) {
        const a = r() * 6.283, d = min + r() * (max - min), x = Math.round(C + Math.cos(a) * d), z = Math.round(C + Math.sin(a) * d);
        if (x < 8 || z < 8 || x > N - 9 || z > N - 9) continue;
        let zle = 0, sk = 0;
        for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
          const c = (z + j) * N + x + i;
          if (T.povrch[c] === VODA) zle += 3;
          if (T.sklon[c] > 0.6) zle++;
          sk += T.sklon[c];
        }
        // dostupnost ze šíje: na ostrožně nejdřív strana cesty
        const u = (x - C) * ux + (z - C) * uz;
        const daleko = mista.reduce((m, q) => Math.min(m, Math.hypot(q.x - x, q.z - z)), 40);
        const sc = -zle * 3 + Math.min(daleko, 24) * 0.8 - d * 0.35 - (typ === 'ostrozna' ? Math.max(0, u + 6) * 1.2 : 0) + r();
        if (sc > nejs) { nejs = sc; nej = { x, z }; }
      }
      if (!nej) return;
      mista.push({ ...nej, druh });
      for (let j = -o; j <= o; j++) for (let i = -o; i <= o; i++) {
        const x = nej.x + i, z = nej.z + j, d = Math.hypot(i, j) + (sum2(x * 0.6, z * 0.6, s + 33) - 0.5) * 3;
        if (d > polomer || x < 1 || z < 1 || x > N - 2 || z > N - 2) continue;
        const c = z * N + x;
        if (T.povrch[c] !== VODA) T.povrch[c] = druh;
        const zd = (1 - d / polomer) * 0.5 * hash2(x, z, s);
        v[z * V + x] += zd;
      }
    };
    vychoz(19, 27, 3.6, SKALA);
    vychoz(24, 38, 3.8, SKALA);
    vychoz(28, 42, 3.0, RUDA);
    prepocti(T);
    T.mista = mista;

    /* cesty: od dvou krajů mapy do středu, přes řeku mostem */
    const kraj = [];
    const kandidat = (a) => {
      const x = Math.max(1, Math.min(N - 2, Math.round(C + Math.cos(a) * 200))), z = Math.max(1, Math.min(N - 2, Math.round(C + Math.sin(a) * 200)));
      let nej = null;
      for (let o = -26; o <= 26; o++) {
        const xx = (x <= 1 || x >= N - 2) ? x : Math.max(2, Math.min(N - 3, x + o)), zz = (x <= 1 || x >= N - 2) ? Math.max(2, Math.min(N - 3, z + o)) : z;
        const c = zz * N + xx;
        if (T.povrch[c] === VODA || T.sklon[c] > 0.6) continue;
        const sc = Math.abs(o) + T.sklon[c] * 20;
        if (!nej || sc < nej.sc) nej = { x: xx, z: zz, sc };
      }
      return nej;
    };
    const smery = typ === 'ostrozna' ? [th + Math.PI, th + Math.PI * 0.62, th - 0.5] : [th + Math.PI, th + Math.PI * 0.5, th - Math.PI * 0.5, th];
    for (const a of smery) { const k = kandidat(a); if (k && !kraj.some(q => Math.hypot(q.x - k.x, q.z - k.z) < 14)) kraj.push({ x: k.x, z: k.z }); }
    T.vstupy = kraj;
    T.cesty = [];
    for (const k of kraj) {
      const p = najdiCestu(T, k, stred);
      if (!p) continue;
      T.cesty.push(p);
      for (const c of p) {
        if (T.povrch[c] === VODA || T.povrch[c] === MOST) T.povrch[c] = MOST;
        else T.povrch[c] = CESTA;
      }
    }
    T.vstupy = T.vstupy.filter((k, i) => T.povrch[k.z * N + k.x] === CESTA || i === 0);
    // rozšířit mosty na dvě buňky, ať se dá projet
    for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) {
      const c = z * N + x;
      if (T.povrch[c] !== MOST) continue;
      for (const d of [1, N]) if (T.povrch[c + d] === VODA) T.povrch[c + d] = 9;
    }
    for (let c = 0; c < N * N; c++) if (T.povrch[c] === 9) T.povrch[c] = MOST;

    /* stromy */
    T.stromy = []; T.stromBunky = new Int16Array(N * N).fill(-1);
    for (let z = 1; z < N - 1; z++) for (let x = 1; x < N - 1; x++) {
      const c = z * N + x, p = T.povrch[c];
      if (p !== TRAVA || T.vyska[c] < 0.12 || T.sklon[c] > 1.1) continue;
      const d = Math.hypot(x - C, z - C);
      let hust = hladce(0.50, 0.64, fbm(x * 0.055, z * 0.055, s + 400, 3)) * 0.8;
      if (d < 16) hust *= hladce(9, 16, d) * 0.6;
      if (Math.max(Math.abs(x - C), Math.abs(z - C)) > 50) hust = Math.max(hust, 0.5);
      hust = Math.max(hust, 0.012);
      let uCesty = false;
      for (const o of [-1, 1, -N, N]) if (T.povrch[c + o] >= CESTA) uCesty = true;
      if (uCesty) hust *= 0.15;
      if (hash2(x, z, s + 5) < hust) {
        T.stromBunky[c] = T.stromy.length;
        const vys = T.vyska[c], jehl = fbm(x * 0.04, z * 0.04, s + 800, 2) + (vys - 2) * 0.05 > 0.52;
        T.stromy.push({ x: x + 0.2 + hash2(x, z, s + 6) * 0.6, z: z + 0.2 + hash2(x, z, s + 7) * 0.6, c, jehl, r: 0.8 + hash2(x, z, s + 8) * 0.5 });
      }
    }
    return T;
  }

  function prepocti(T) {
    const { v, vyska, sklon } = T;
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const a = v[z * V + x], b = v[z * V + x + 1], c = v[(z + 1) * V + x], d = v[(z + 1) * V + x + 1];
      vyska[z * N + x] = (a + b + c + d) / 4;
      sklon[z * N + x] = Math.max(a, b, c, d) - Math.min(a, b, c, d);
    }
  }

  // výška terénu v libovolném bodě
  function vyskaV(T, x, z) {
    x = Math.max(0, Math.min(N - 0.001, x)); z = Math.max(0, Math.min(N - 0.001, z));
    const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, v = T.v;
    const a = v[j * V + i], b = v[j * V + i + 1], c = v[(j + 1) * V + i], d = v[(j + 1) * V + i + 1];
    // stejné rozdělení čtverce na trojúhelníky jako síť terénu ve scéně
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  // nejlevnější trasa cesty (Dijkstra po 8 směrech, sklon a voda jsou drahé)
  function najdiCestu(T, od, kam) {
    const cena = new Float32Array(N * N).fill(1e9), zpet = new Int32Array(N * N).fill(-1);
    const cil = Math.floor(kam.z) * N + Math.floor(kam.x), start = od.z * N + od.x;
    const h = new H.Halda(); cena[start] = 0; h.vloz(start, 0);
    while (h.n) {
      const c = h.vyber(); if (c === cil) break;
      const x = c % N, z = (c / N) | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        if (!i && !j) continue;
        const nx = x + i, nz = z + j; if (nx < 1 || nz < 1 || nx > N - 2 || nz > N - 2) continue;
        const d = nz * N + nx, p = T.povrch[d];
        const voda = p === VODA;
        // šikmo jen tam, kde projde i chodec: obě vedlejší buňky musí být schůdné
        if (i && j) { const a = z * N + nx, b = nz * N + x, zle = q => T.povrch[q] === VODA || (T.sklon[q] > 1.0 && T.povrch[q] < CESTA); if (voda || T.povrch[c] === VODA || zle(a) || zle(b)) continue; }
        const kr = (i && j ? 1.414 : 1) * (p >= CESTA ? 0.35 : 1 + Math.pow(T.sklon[d] * 2.6, 3) + (voda ? 9 : 0) + (p === SKALA || p === RUDA ? 2.5 : 0) + hash2(nx, nz, 3) * 0.5);
        const q = cena[c] + kr;
        if (q < cena[d]) { cena[d] = q; zpet[d] = c; h.vloz(d, q); }
      }
    }
    if (zpet[cil] < 0) return null;
    const p = []; for (let c = cil; c >= 0; c = zpet[c]) p.push(c);
    return p.reverse();
  }

  /* binární halda s čísly (sdílí ji hledání cest) */
  H.Halda = class {
    constructor() { this.k = []; this.p = []; this.n = 0; }
    nuluj() { this.n = 0; }
    vloz(k, p) {
      const K = this.k, P = this.p; let i = this.n++;
      while (i > 0) { const o = (i - 1) >> 1; if (P[o] <= p) break; K[i] = K[o]; P[i] = P[o]; i = o; }
      K[i] = k; P[i] = p;
    }
    vyber() {
      const K = this.k, P = this.p, v = K[0], n = --this.n;
      if (n > 0) {
        const k = K[n], p = P[n]; let i = 0;
        for (;;) {
          let d = 2 * i + 1; if (d >= n) break;
          if (d + 1 < n && P[d + 1] < P[d]) d++;
          if (P[d] >= p) break;
          K[i] = K[d]; P[i] = P[d]; i = d;
        }
        K[i] = k; P[i] = p;
      }
      return v;
    }
  };

  H.Teren = { vytvor, vyskaV, TYPY, TRAVA, SKALA, RUDA, VODA, CESTA, MOST };
})(typeof window !== 'undefined' ? window : globalThis);
