/* Vrhcáby – přesné výpočty koncovek, kde už se kameny nepotkají a oba hráči jen vyvádějí z domácí čtvrtiny. Bez DOM.
   jednostranne: pro každé rozestavení pravděpodobnosti, na kolikátý hod budou kameny venku (hraje se na nejmenší průměrný počet hodů).
   oboustranne: malé koncovky úplně, se všemi hody a tahy obou hráčů, bez krychle i s krychlí (hra na body).
   Rozestavení jednoho hráče = počty na polích 1–6, čtyři bity na pole. */
(function (g) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const HODY = []; for (let a = 1; a <= 6; a++) for (let b = 1; b <= a; b++) HODY.push([a, b, a === b ? 1 : 2]);
  const na = (c, i) => c >> 4 * (i - 1) & 15, jedna = i => 1 << 4 * (i - 1);
  const pocet = c => { let n = 0; for (let i = 0; i < 24; i += 4) n += c >> i & 15; return n; };
  /* rozestavení hráče z desky vrhcáb, −1 = ještě není celý doma */
  function kod(p, hrac) {
    const o = hrac * 26; let c = 0;
    for (let i = 7; i <= 25; i++) if (p[o + i]) return -1;
    for (let i = 1; i <= 6; i++) c |= p[o + i] << 4 * (i - 1);
    return c;
  }
  /* výsledky jednoho posunu o d; všichni jsou doma, soupeř nepřekáží */
  function posun(c, d, od, ven) {
    let nejvyssi = 6; while (nejvyssi && !na(c, nejvyssi)) nejvyssi--;
    for (let z = od; z >= 1; z--) if (na(c, z) && (z >= d || z === nejvyssi)) ven.push([c - jedna(z) + (z > d ? jedna(z - d) : 0), z]);
  }
  const pametTahu = new Map();
  /* všechna výsledná rozestavení po hodech v pořadí HODY */
  function tahy(c) {
    let r = pametTahu.get(c); if (r) return r;
    r = HODY.map(([a, b]) => {
      const ven = new Set(), A = [], B = [];
      if (a === b) {
        const jdi = (q, n, od) => { if (!n || !q) { ven.add(q); return; } const v = []; posun(q, a, od, v); if (!v.length) { if (od < 6) return; ven.add(q); return; } for (const [x, z] of v) jdi(x, n - 1, z); };
        jdi(c, 4, 6);
      } else for (const [d, e] of [[a, b], [b, a]]) { A.length = 0; posun(c, d, 6, A); for (const [x] of A) { if (!x) { ven.add(0); continue; } B.length = 0; posun(x, e, 6, B); for (const [y] of B) ven.add(y); } }
      return Int32Array.from(ven);
    });
    pametTahu.set(c, r); return r;
  }
  const rozdel = new Map([[0, { r: [1], e: 0 }]]);
  /* r[k] = pravděpodobnost, že poslední kámen opustí desku právě k-tým hodem, e = průměrný počet hodů */
  function jednostranne(c) {
    let x = rozdel.get(c); if (x) return x;
    const r = [0]; let e = 1; const T = tahy(c);
    for (let i = 0; i < 21; i++) {
      let nej = null; for (const y of T[i]) { const q = jednostranne(y); if (!nej || q.e < nej.e) nej = q; }
      const w = HODY[i][2] / 36; e += w * nej.e; for (let k = 0; k < nej.r.length; k++) r[k + 1] = (r[k + 1] || 0) + w * nej.r[k];
    }
    if (pocet(c) > 9) pametTahu.delete(c);           // velké seznamy se už znovu nevyužijí
    x = { r, e }; rozdel.set(c, x); return x;
  }
  /* šance hráče s rozestavením a, který hází, proti b – každý hraje jen na svou nejrychlejší cestu ven */
  function sance(a, b) {
    const A = jednostranne(a).r, B = jednostranne(b).r; let v = 0, zbyva = 1;
    for (let k = 1; k < A.length; k++) { v += A[k] * zbyva; zbyva -= B[k] || 0; }
    return v;
  }

  // ---------- závod, kde ještě nejsou všichni doma ----------
  /* Každý hráč se odehraje zvlášť: náhodné hody (pořád stejné semínko, takže tatáž pozice dá vždy totéž), kameny se vedou domů co nejúsporněji
     a od chvíle, kdy jsou doma, se bere přesné rozdělení. → { r: na kolikátý hod je venku všechno, prvni: na kolikátý první kámen } */
  const POKUSU = 360, pametCesty = new Map();
  function cesta(p, hrac) {
    const o = hrac * 26, zac = p.slice(o, o + 26), kl = String.fromCharCode.apply(null, zac.map(x => x + 40)); let x = pametCesty.get(kl); if (x) return x;
    const c0 = kod(p, hrac), r = [], prvni = [], w = 1 / POKUSU; let sem = 20261230;
    const kost = () => { sem = sem + 0x6D2B79F5 | 0; let t = Math.imul(sem ^ sem >>> 15, 1 | sem); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return 1 + Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * 6); };
    const pridej = (v, k, q) => { while (v.length <= k) v.push(0); v[k] += q; };
    const jestePrvni = !zac[0];
    if (c0 >= 0 && !jestePrvni) x = { r: jednostranne(c0).r, prvni: [1] };
    else {
      for (let i = 0; i < POKUSU; i++) {
        let v = Array.from(zac), k = 0;
        for (;;) {
          let venku = 0; for (let j = 7; j < 26; j++) venku += v[j];
          if (!venku) break;
          const a = i < 36 && !k ? i % 6 + 1 : kost(), b = i < 36 && !k ? (i / 6 | 0) + 1 : kost(); k++;
          for (const d of a === b ? [a, a, a, a] : a > b ? [a, b] : [b, a]) krokDomu(v, d);
        }
        let c = 0; for (let j = 1; j <= 6; j++) c |= v[j] << 4 * (j - 1);
        const D = jednostranne(c).r; for (let j = 0; j < D.length; j++) if (D[j]) pridej(r, k + j, D[j] * w);
        if (v[0]) pridej(prvni, k, w); else { const q = bezPrvniho(c); pridej(prvni, k + 1, w * (1 - q)); pridej(prvni, k + 2, w * q); }
      }
      x = { r, prvni: jestePrvni ? prvni : [1] };
    }
    if (pametCesty.size > 4000) pametCesty.clear();
    pametCesty.set(kl, x); return x;
  }
  /* jeden posun: nejdřív dovnitř přes čáru co nejúsporněji, jinak posunout nejzadnější kámen */
  function krokDomu(v, d) {
    let nej = -1, n = -1e9, nejv = 25, venku = 0; while (nejv && !v[nejv]) nejv--; for (let j = 7; j < 26; j++) venku += v[j];
    for (let z = nejv; z >= 1; z--) {
      if (!v[z]) continue; const kam = z - d; if (kam <= 0 && (venku || kam < 0 && z !== nejv)) continue;
      const s = kam <= 0 ? 50 : z > 6 ? kam <= 6 ? 30 - (6 - kam) * 2 + (v[kam] ? 0 : 1) : Math.floor((z - 1) / 6) > Math.floor((kam - 1) / 6) ? 12 : z * .2 : kam > 3 && !v[kam] ? 2 : -10 - kam * -.1;
      if (s > n) { n = s; nej = z; }
    }
    if (nej < 0) return; v[nej]--; v[Math.max(0, nej - d)]++;
  }
  /* pravděpodobnost, že z domácí čtvrtiny prvním hodem nic neodejde */
  function bezPrvniho(c) { const n = pocet(c); let q = 0; tahy(c).forEach((T, i) => { let nic = true; for (const y of T) if (pocet(y) < n) nic = false; if (nic) q += HODY[i][2] / 36; }); return q; }
  /* { v, g, m } pro hráče, který hází; kameny se už nepotkají */
  function zavod(p, hrac) {
    const A = cesta(p, hrac), B = cesta(p, 1 - hrac); let v = 0, g = 0, m = 0, zb = 1;
    for (let k = 1; k < A.r.length; k++) { v += A.r[k] * zb; g += A.r[k] * zp1(B.prvni, k - 1); zb -= B.r[k] || 0; }
    for (let k = 1; k < B.r.length; k++) m += B.r[k] * zp1(A.prvni, k);
    return { v, g: Math.min(g, v), m: Math.min(m, 1 - v) };
  }
  const zp1 = (r, k) => { let s = 1; for (let i = 0; i <= k && i < r.length; i++) s -= r[i]; return s < 1e-9 ? 0 : s; };

  // ---------- oboustranně, úplně ----------
  const pod = new Map();                              // kolik rozestavení je z daného dosažitelných (velikost úlohy)
  function dosazitelne(c) { if (pod.has(c)) return pod.get(c); const v = new Set([c]), f = [c]; while (f.length && v.size < 3000) { const x = f.pop(); for (const T of tahy(x)) for (const y of T) if (!v.has(y)) { v.add(y); f.push(y); } } pod.set(c, v.size); return v.size; }
  const jdeUplne = (a, b, mez = 400000) => pocet(a) <= 8 && pocet(b) <= 8 && dosazitelne(a) * dosazitelne(b) <= mez;
  let P2 = new Map();
  /* [šance bez krychle, krychle uprostřed, krychle moje, krychle soupeřova] pro hráče a, který hází; body na krychli 1, soupeř už něco vyvedl */
  function oboustranne(a, b) {
    const k = a * 16777216 + b; let x = P2.get(k); if (x) return x;
    if (P2.size > 1500000) P2 = new Map();
    const T = tahy(a); let p = 0, u = 0, m = 0, s = 0;
    for (let i = 0; i < 21; i++) {
      let np = -9, nu = -9, nm = -9, ns = -9;
      for (const y of T[i]) {
        if (!y) { np = nu = nm = ns = 1; break; }
        const q = oboustranne(b, y);
        if (1 - q[0] > np) np = 1 - q[0]; if (-q[1] > nu) nu = -q[1]; if (-q[3] > nm) nm = -q[3]; if (-q[2] > ns) ns = -q[2];
      }
      const w = HODY[i][2] / 36; p += w * np; u += w * nu; m += w * nm; s += w * ns;
    }
    const zdvoj = Math.min(1, 2 * s);                 // po přijatém zdvojení drží krychli soupeř
    x = [p, Math.max(u, zdvoj), Math.max(m, zdvoj), s, u, m]; P2.set(k, x); return x;
  }
  /* rozhodnutí o krychli: { v, nd, dt, dp } na krychli 1; vlastni = drží ji hráč, který hází */
  function krychle(a, b, vlastni) { const q = oboustranne(a, b); return { v: q[0], nd: vlastni ? q[5] : q[4], dt: 2 * q[3], dp: 1 }; }

  const API = { kod, pocet, tahy, jednostranne, sance, zavod, cesta, jdeUplne, oboustranne, krychle };
  if (uzel) module.exports = API;
  g.STARE_ZAVER = API;
})(typeof self !== 'undefined' ? self : globalThis);
