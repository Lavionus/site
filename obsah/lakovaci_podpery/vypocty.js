/* Lakovací a sušicí podpěry – výpočty (bez DOM, spustitelné v node):
   průhyb desky na bodových podpěrách (nosník MKP, Hermitovy prvky), reakce = zatížení na hrot, optimální odsazení
   (body minimálního průhybu 0,2232·L, Airyho 0,2113·L, Besselovy 0,2203·L), doporučené rozmístění podle rozměru a hmotnosti,
   kontaktní tlak hrotu (rovnoměrný i Hertzův) a riziko otisku, stabilita proti převrhnutí, únosnost háčku.
   Vše ORIENTAČNĚ – deska se počítá jako nosník v obou směrech (bez spolupůsobení desky), materiálové hodnoty jsou typické. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const g = 9.81;
  const AKTUALIZACE = '12/2026';

  /** Desky: hustota kg/m³, E = modul pružnosti v ohybu (MPa, u masivu podél vláken), Ep = modul kolmo k povrchu (MPa, pro dotyk),
      tvrdost = tvrdost povrchu podle Brinella (N/mm²). Typické hodnoty – ověřit (stav 12/2026). */
  const DESKY = {
    mdf: { nazev: 'MDF', hustota: 750, E: 3000, Ep: 2500, tvrdost: 25 },
    dtd: { nazev: 'dřevotříska (DTD)', hustota: 650, E: 2800, Ep: 2000, tvrdost: 20 },
    preklizka: { nazev: 'překližka (bříza)', hustota: 680, E: 7000, Ep: 700, tvrdost: 30 },
    smrk: { nazev: 'masiv – smrk / borovice', hustota: 470, E: 10000, Ep: 400, tvrdost: 15 },
    dub: { nazev: 'masiv – dub / buk', hustota: 700, E: 11500, Ep: 800, tvrdost: 35 },
    hdf: { nazev: 'HDF / sololit', hustota: 900, E: 4000, Ep: 3000, tvrdost: 35 },
    pmma: { nazev: 'plexisklo (PMMA)', hustota: 1190, E: 3200, Ep: 3200, tvrdost: 180 },
    keramika: { nazev: 'keramika / dlaždice', hustota: 2200, E: 50000, Ep: 50000, tvrdost: 4000 },
    vlastni: { nazev: 'vlastní hodnoty', hustota: 0, E: 0, Ep: 0, tvrdost: 0 },
  };
  /** Body podepření nosníku se dvěma podpěrami (odsazení a od konce jako násobek délky). */
  const BODY = {
    minimum: { nazev: 'min. průhyb', a: 0.2232, popis: 'nejmenší největší průhyb (konce i střed stejně)' },
    bessel: { nazev: 'Besselovy body', a: 0.2203, popis: 'nejmenší zkrácení horní plochy' },
    airy: { nazev: 'Airyho body', a: 0.2113, popis: 'konce zůstanou rovnoběžné' },
  };

  /* ---------------- nosník MKP ---------------- */
  /** Nosník délky L (mm) s ohybovou tuhostí EI (N·mm²), rovnoměrné zatížení q (N/mm, dolů), bodové podpěry v polohách podpery (mm).
      Průhyb w kladný dolů. Hermitovy prvky (přesné pro polynomy do 3. řádu v uzlech), podpěry jsou uzly sítě.
      → {x: [], w: [], reakce: [] (N, nahoru, v pořadí podpery), wMax (největší |w|), xMax, wStred, wKonce: [w(0), w(L)]} */
  function nosnik(L, EI, q, podpery, n = 240) {
    const sup = podpery.map(x => Math.min(L, Math.max(0, x)));
    if (sup.length < 2 && !(sup.length === 1)) throw new Error('nosník potřebuje aspoň jednu podpěru');
    const xs = new Set();
    for (let i = 0; i <= n; i++) xs.add(L * i / n);
    for (const s of sup) xs.add(s);
    let x = [...xs].sort((a, b) => a - b);
    x = x.filter((v, i) => i === 0 || v - x[i - 1] > L * 1e-9);
    const N = x.length, m = 2 * N, hb = 3, W = 2 * hb + 1;
    const K = new Float64Array(m * W), f = new Float64Array(m);
    const pridej = (i, j, v) => { K[i * W + (j - i + hb)] += v; };
    for (let e = 0; e < N - 1; e++) {
      const l = x[e + 1] - x[e], k = EI / (l * l * l), d = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3];
      const ke = [[12, 6 * l, -12, 6 * l], [6 * l, 4 * l * l, -6 * l, 2 * l * l], [-12, -6 * l, 12, -6 * l], [6 * l, 2 * l * l, -6 * l, 4 * l * l]];
      const fe = [q * l / 2, q * l * l / 12, q * l / 2, -q * l * l / 12];
      for (let a = 0; a < 4; a++) { f[d[a]] += fe[a]; for (let b = 0; b < 4; b++) pridej(d[a], d[b], k * ke[a][b]); }
    }
    const Korig = K.slice(), forig = f.slice();
    const uzlyPodper = sup.map(s => { let best = 0; for (let i = 1; i < N; i++) if (Math.abs(x[i] - s) < Math.abs(x[best] - s)) best = i; return best; });
    const pevne = new Set(uzlyPodper.map(i => 2 * i));
    for (const d of pevne) {          // w = 0: řádek i sloupec na jednotkový
      for (let j = Math.max(0, d - hb); j <= Math.min(m - 1, d + hb); j++) { K[d * W + (j - d + hb)] = 0; K[j * W + (d - j + hb)] = 0; }
      K[d * W + hb] = 1; f[d] = 0;
    }
    // pásová Gaussova eliminace (matice symetrická pozitivně definitní)
    const A = K, b = f;
    for (let k = 0; k < m; k++) {
      const piv = A[k * W + hb];
      if (!(Math.abs(piv) > 1e-300)) throw new Error('nosník je labilní (málo podpěr)');
      for (let i = k + 1; i <= Math.min(m - 1, k + hb); i++) {
        const fak = A[i * W + (k - i + hb)] / piv;
        if (!fak) continue;
        for (let j = k; j <= Math.min(m - 1, k + hb); j++) A[i * W + (j - i + hb)] -= fak * A[k * W + (j - k + hb)];
        b[i] -= fak * b[k];
      }
    }
    const u = new Float64Array(m);
    for (let i = m - 1; i >= 0; i--) {
      let s = b[i];
      for (let j = i + 1; j <= Math.min(m - 1, i + hb); j++) s -= A[i * W + (j - i + hb)] * u[j];
      u[i] = s / A[i * W + hb];
    }
    const Ku = i => { let s = 0; for (let j = Math.max(0, i - hb); j <= Math.min(m - 1, i + hb); j++) s += Korig[i * W + (j - i + hb)] * u[j]; return s; };
    const reakce = uzlyPodper.map(i => forig[2 * i] - Ku(2 * i));
    // podpěry ve stejném uzlu (zdvojené) – reakci rozdělit
    const pocty = new Map(); uzlyPodper.forEach(i => pocty.set(i, (pocty.get(i) || 0) + 1));
    uzlyPodper.forEach((i, k) => { reakce[k] /= pocty.get(i); });
    const w = Array.from({ length: N }, (_, i) => u[2 * i]);
    let wMax = 0, xMax = 0;
    for (let i = 0; i < N; i++) if (Math.abs(w[i]) > Math.abs(wMax)) { wMax = w[i]; xMax = x[i]; }
    const iS = x.reduce((bi, v, i) => (Math.abs(v - L / 2) < Math.abs(x[bi] - L / 2) ? i : bi), 0);
    return { x, w, reakce, wMax, xMax, wStred: w[iS], wKonce: [w[0], w[N - 1]] };
  }

  /** Vzorce pro nosník na dvou podpěrách s převisy a (symetricky), rozpětí l = L − 2a: průhyb uprostřed a na koncích (+ dolů). */
  function vzorecDvePodpery(L, EI, q, a) {
    const l = L - 2 * a;
    return { stred: q * l * l * (5 * l * l - 24 * a * a) / (384 * EI), konec: q * a * (3 * a * a * a + 6 * a * a * l - l * l * l) / (24 * EI) };
  }

  /** Polohy n podpěr rovnoměrně od a do L − a. */
  const polohy = (L, n, a) => (n === 1 ? [L / 2] : Array.from({ length: n }, (_, i) => a + (L - 2 * a) * i / (n - 1)));

  /** Optimální odsazení krajních podpěr (podíl délky) pro n rovnoměrně rozložených podpěr – nejmenší největší průhyb.
      Nezávisí na L, EI ani q (tabulka se počítá jednou). */
  const cacheOdsazeni = new Map();
  function optimalniOdsazeni(n) {
    if (n <= 1) return 0.5;
    if (cacheOdsazeni.has(n)) return cacheOdsazeni.get(n);
    const f = a => Math.abs(nosnik(1, 1, 1, polohy(1, n, a), 200).wMax);
    let lo = 0, hi = 0.5 / Math.max(1, n - 1) + 0.02, best = lo, fb = Infinity;
    hi = Math.min(hi, 0.49);
    for (let i = 0; i <= 40; i++) { const a = lo + (hi - lo) * i / 40, v = f(a); if (v < fb) { fb = v; best = a; } }
    let a0 = Math.max(0, best - (hi - lo) / 40), a1 = Math.min(hi, best + (hi - lo) / 40);
    const zl = (Math.sqrt(5) - 1) / 2;
    for (let k = 0; k < 50; k++) {
      const c = a1 - zl * (a1 - a0), d = a0 + zl * (a1 - a0);
      if (f(c) < f(d)) a1 = d; else a0 = c;
    }
    const r = (a0 + a1) / 2;
    cacheOdsazeni.set(n, r);
    return r;
  }

  /* ---------------- deska ---------------- */
  /** Vlastnosti desky z projektu: L, B, t (mm), material → {E, Ep, tvrdost, hustota, m (kg), W (N), nazev}. */
  function deska(d) {
    const mat = DESKY[d.material] || DESKY.mdf, vl = d.material === 'vlastni';
    const hustota = vl ? d.hustota : mat.hustota, E = vl ? d.E : mat.E, Ep = vl ? Math.min(d.E, d.Ep || d.E) : mat.Ep, tvrdost = vl ? d.tvrdost : mat.tvrdost;
    const mVypoctena = hustota * d.L * d.B * d.t * 1e-9;
    const m = d.hmotnost > 0 ? d.hmotnost : mVypoctena;
    return { nazev: vl ? 'vlastní' : mat.nazev, E, Ep: Ep || E, tvrdost, hustota, mVypoctena, m, W: m * g, L: d.L, B: d.B, t: d.t };
  }

  /** Průhyb desky jako nosník ve směru x (délka L, šířka B) a y; reakce podpěry (i, j) ≈ W · rx_i/W · ry_j/W. */
  function rozborDesky(D, xs, ys) {
    const EIx = D.E * D.B * D.t ** 3 / 12, EIy = D.E * D.L * D.t ** 3 / 12;
    const bx = nosnik(D.L, EIx, D.W / D.L, xs), by = ys.length > 1 ? nosnik(D.B, EIy, D.W / D.B, ys) : { wMax: 0, x: [0, D.B], w: [0, 0], reakce: [D.W], wKonce: [0, 0], wStred: 0 };
    const F = [];
    for (let i = 0; i < xs.length; i++) for (let j = 0; j < ys.length; j++) F.push({ x: xs[i], y: ys[j], F: D.W * (bx.reakce[i] / D.W) * (by.reakce[j] / D.W) });
    const Fmax = Math.max(...F.map(q => q.F)), Fmin = Math.min(...F.map(q => q.F));
    return { bx, by, F, Fmax, Fmin, wMax: Math.abs(bx.wMax) + Math.abs(by.wMax), EIx, EIy };
  }

  /** Rozmístění podpěr pod deskou.
      r = {rezim: 'auto'|'rucne', nx, ny, ax, ay (mm, 0 = optimum), limit (mm průhybu), maxSila (N)}, patka = Ø základny podpěry (mm).
      → {nx, ny, xs, ys, body, rozbor, ax, ay, poznamky: [], uzky} */
  function rozmisteni(D, r, patka = 30) {
    const pozn = [];
    const uzky = D.B < 2 * patka + 10;
    const osy = (n, Ldelka, a) => polohy(Ldelka, n, a > 0 ? Math.min(a, Ldelka / 2) : optimalniOdsazeni(n) * Ldelka);
    let nx, ny;
    if (r.rezim === 'rucne') { nx = r.nx; ny = r.ny; }
    else {
      const EIx = D.E * D.B * D.t ** 3 / 12, EIy = D.E * D.L * D.t ** 3 / 12;
      nx = 2;
      while (nx < 12 && Math.abs(nosnik(D.L, EIx, D.W / D.L, osy(nx, D.L, 0), 160).wMax) > r.limit) nx++;
      ny = uzky ? 1 : 2;
      while (!uzky && ny < 8 && Math.abs(nosnik(D.B, EIy, D.W / D.B, osy(ny, D.B, 0), 160).wMax) > r.limit) ny++;
      for (let k = 0; k < 40; k++) {
        const a = rozborDesky(D, osy(nx, D.L, 0), osy(ny, D.B, 0));
        if (a.Fmax <= r.maxSila || nx * ny >= 64) break;
        if (uzky || D.L / nx >= D.B / ny) nx++; else ny++;
      }
      if (nx >= 12) pozn.push('Deska je velmi poddajná – ani 12 řad podpěr nesplní limit průhybu.');
    }
    if (uzky && ny === 1) pozn.push(`Díl je užší než dvě podpěry vedle sebe (${Math.round(D.B)} mm) – jedna řada; podepřete ho V podpěrami nebo ho opřete.`);
    const ax = r.rezim === 'rucne' && r.ax > 0 ? Math.min(r.ax, D.L / 2) : optimalniOdsazeni(nx) * D.L;
    const ay = ny === 1 ? D.B / 2 : r.rezim === 'rucne' && r.ay > 0 ? Math.min(r.ay, D.B / 2) : optimalniOdsazeni(ny) * D.B;
    const xs = polohy(D.L, nx, ax), ys = polohy(D.B, ny, ay);
    const rozbor = rozborDesky(D, xs, ys);
    return { nx, ny, xs, ys, ax, ay, body: rozbor.F.map(q => ({ x: q.x, y: q.y, F: q.F })), rozbor, poznamky: pozn, uzky };
  }

  /** Body libovolně (trojnožka) – průhyb přibližně přes jedinečné souřadnice x a y. */
  function rozborBodu(D, body) {
    const ux = [...new Set(body.map(b => Math.round(b.x * 1000) / 1000))].sort((a, b) => a - b);
    const uy = [...new Set(body.map(b => Math.round(b.y * 1000) / 1000))].sort((a, b) => a - b);
    const EIx = D.E * D.B * D.t ** 3 / 12, EIy = D.E * D.L * D.t ** 3 / 12;
    const bx = ux.length > 1 ? nosnik(D.L, EIx, D.W / D.L, ux) : null, by = uy.length > 1 ? nosnik(D.B, EIy, D.W / D.B, uy) : null;
    return { wMax: (bx ? Math.abs(bx.wMax) : 0) + (by ? Math.abs(by.wMax) : 0), bx, by, F: body.map(b => Object.assign({}, b, { F: D.W / body.length })), Fmax: D.W / body.length };
  }

  /* ---------------- dotyk hrotu ---------------- */
  /** Kontakt hrotu s poloměrem špičky r (mm) silou F (N). Etip, Ep = moduly (MPa), tvrdostHrotu = vtisková tvrdost plastu hrotu (≈ 2,5–3 × mez kluzu, MPa),
      tvrdost = tvrdost povrchu dílu (N/mm²). Pružný dotyk podle Hertze (koule–rovina); když tlak překročí tvrdost, plocha dotyku
      = F / tvrdost (plastický otisk). Riziko: pružný dotyk nebo stopa < 0,4 mm nízké, do 1 mm střední, jinak vysoké. → {pPlochy, a, p0, otupeni (Ø zploštění hrotu, 0 = ne), stopa (Ø), plast, riziko: 'nizke'|'stredni'|'vysoke'} */
  function kontakt(F, r, Etip, Ep, tvrdostHrotu, tvrdost) {
    const Es = 1 / ((1 - 0.35 * 0.35) / Etip + (1 - 0.3 * 0.3) / Ep);
    const a = Math.cbrt(3 * F * r / (4 * Es)), p0 = 3 * F / (2 * Math.PI * a * a);
    const pPlochy = F / (Math.PI * r * r);
    const otupeni = p0 > tvrdostHrotu ? 2 * Math.sqrt(F / (Math.PI * tvrdostHrotu)) : 0;
    const plast = p0 > tvrdost;
    const stopa = plast ? Math.max(2 * a, 2 * Math.sqrt(F / (Math.PI * tvrdost))) : 2 * a;
    const riziko = !plast || stopa < 0.4 ? 'nizke' : stopa <= 1 ? 'stredni' : 'vysoke';
    return { pPlochy, a, p0, otupeni, stopa, plast, riziko, Es };
  }

  /** Stabilita podpěry: rameno r (nejkratší vzdálenost osy od hrany základny) a výška působiště h.
      → {pomer: vodorovná síla / svislá při převrhnutí, uhel: náklon podložky při převrhnutí (°), klouze: tření μ < poměr (díl dřív sklouzne)} */
  function stabilita(r, h, mu = 0.35) {
    const pomer = r / Math.max(h, 1e-9);
    return { pomer, uhel: Math.atan(pomer) * 180 / Math.PI, klouze: mu < pomer };
  }

  /** Únosnost háčku (zakřivený nosník obdélníkového průřezu w × t, poloměr střednice R): ohyb M = F·R (vnitřní vlákno, Winkler).
      sigma = dovolené napětí (MPa). → {F (N), kg} */
  function unosnostHacku(R, w, t, sigma) {
    const c = w / 2, rn = w / Math.log((R + c) / (R - c)), e = R - rn;          // poloha neutrální osy zakřiveného prutu
    const A = w * t, ri = R - c;
    // σ_i = M·(rn − ri) / (A·e·ri) + F/A, M = F·R → F = σ / (R·(rn − ri)/(A·e·ri) + 1/A)
    const F = sigma / (R * (rn - ri) / (A * e * ri) + 1 / A);
    return { F, kg: F / g };
  }

  const API = { g, AKTUALIZACE, DESKY, BODY, nosnik, vzorecDvePodpery, polohy, optimalniOdsazeni, deska, rozborDesky, rozmisteni, rozborBodu, kontakt, stabilita, unosnostHacku };
  if (uzel) module.exports = API; else window.LAKP_VYP = API;
})();
