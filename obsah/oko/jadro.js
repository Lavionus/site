/* Oko – jádro bez DOM (běží i v node).
 *
 * Všechno v milimetrech. Střed oka v počátku, +Z dopředu (rohovka), +Y nahoru, +X k nosu (pravé oko).
 * Rotačně souměrné části jsou popsané meridiánovým profilem: uzavřeným mnohoúhelníkem bodů [ρ, z],
 * kde ρ je vzdálenost od osy. Z téhož profilu se staví 3D model, kreslí 2D řez i počítá optika –
 * proto si všechny tři pohledy odpovídají.
 *
 * Úhel α se měří od zadního pólu: bod na kouli o poloměru r je [r·sin α, −r·cos α].
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OKO_JADRO = factory();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const DEG = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const hladky = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

/* Rozměry zdravého dospělého oka (průměrné hodnoty z učebnic anatomie a schematických očí). */
const K = {
  RS: 12,              // vnější poloměr bělimy
  ROH_R: 7.8,          // poloměr křivosti přední plochy rohovky
  ROH_Q: -0.26,        // asféričnost přední plochy (mírně zploštělá k okraji)
  ROH_RHO: 5.85,       // poloviční průměr rohovky (limbus)
  ROH_TL: 0.55,        // tloušťka rohovky uprostřed
  ROH_R2: 6.5,         // poloměr zadní plochy rohovky
  ROH_Q2: -0.1,
  KOMORA: 3.05,        // hloubka přední komory
  COCKA_R1: [10, 5.33],   // přední plocha čočky: uvolněná → plně zaostřená na blízko
  COCKA_R2: [6, 5.33],    // zadní plocha
  COCKA_TL: [3.7, 4.2],   // tloušťka
  ORA: 120,            // ora serrata (konec sítnice), stupně od zadního pólu
  N_ROH: 1.376, N_VODA: 1.336, N_SKLIVEC: 1.336,
  BRYLE_VZD: 12,       // vzdálenost brýlové čočky od rohovky
  TERC: { nazalne: 4.4, nahoru: 0.6, polomer: 0.9 },   // terč zrakového nervu (mm po sítnici od fovey)
  PRSTENEC: [12.5, -0.5, -30]   // šlachový (Zinnův) prstenec ve hrotu očnice
};

const VYCHOZI = {
  osa: 0,          // prodloužení (+) nebo zkrácení (−) oka v mm – osová krátkozrakost / dalekozrakost
  akomodace: 0,    // 0 = pohled do dálky, 1 = největší zaostření na blízko
  zornice: 4,      // průměr zornice v mm
  bombe: 0,        // vyklenutí duhovky dopředu (uzávěr komorového úhlu), 0–1
  pvd: 0           // zadní odloučení sklivce, 0–1
};

/* ---------- pomocná matematika ---------- */

/* Průhyb kuželosečky (vzdálenost plochy od tečné roviny ve vrcholu) ve výšce ρ. */
function pruhyb(rho, R, Q) {
  const c = 1 - (1 + Q) * rho * rho / (R * R);
  return rho * rho / (R * (1 + Math.sqrt(Math.max(0, c))));
}

/* Monotónní kubická interpolace tabulky [[x, y], …] (Fritsch–Carlson) – nepřekmitává. */
function tabulka(body) {
  const n = body.length, xs = body.map(b => b[0]), ys = body.map(b => b[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return function (x) {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] +
           (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

/* Hladká křivka řídicími body (Catmull–Rom), `naUsek` bodů na každý úsek; vrací i poslední bod. */
function krivka(body, naUsek) {
  const v = [], n = body.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = body[Math.max(0, i - 1)], p1 = body[i], p2 = body[i + 1], p3 = body[Math.min(n - 1, i + 2)];
    for (let j = 0; j < naUsek; j++) {
      const t = j / naUsek, t2 = t * t, t3 = t2 * t;
      v.push(p1.map((_, k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  v.push(body[n - 1].slice());
  return v;
}

function puleni(f, a, b, kroku) {
  let fa = f(a);
  for (let i = 0; i < (kroku || 50); i++) {
    const m = (a + b) / 2, fm = f(m);
    if ((fa < 0) === (fm < 0)) { a = m; fa = fm; } else b = m;
  }
  return (a + b) / 2;
}

const V = {
  plus: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  minus: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  krat: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  skalar: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  vektor: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  delka: a => Math.hypot(a[0], a[1], a[2]),
  jednotkovy: a => { const d = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / d, a[1] / d, a[2] / d]; }
};

/* ---------- tloušťky stěn podle úhlu α (ve stupních od zadního pólu) ---------- */

const Z_L = Math.sqrt(K.RS * K.RS - K.ROH_RHO * K.ROH_RHO);          // rovina limbu
const ALFA_L = 180 - Math.atan2(K.ROH_RHO, Z_L) / DEG;               // limbus na kouli bělimy
const VRCHOL = Z_L + pruhyb(K.ROH_RHO, K.ROH_R, K.ROH_Q);            // vrchol rohovky
const VRCHOL2 = VRCHOL - K.ROH_TL;                                   // vrchol zadní plochy rohovky
const COCKA_ZAD = VRCHOL2 - K.KOMORA - K.COCKA_TL[0];                // zadní pól čočky (při zaostřování se nehýbe)
const zadniRohovka = rho => VRCHOL2 - pruhyb(rho, K.ROH_R2, K.ROH_Q2);
const predniRohovka = rho => VRCHOL - pruhyb(rho, K.ROH_R, K.ROH_Q);

/* Komorový úhel: Schwalbeho linie S, sklerální ostruha SP, dno úhlu A, kořen duhovky B. */
const S_RHO = 5.45, SP_RHO = 5.75;
const BOD_S = [S_RHO, zadniRohovka(S_RHO)];
const BOD_SP = [SP_RHO, zadniRohovka(SP_RHO)];
const ALFA_SP = 180 - Math.atan2(BOD_SP[0], BOD_SP[1]) / DEG;
const BOD_A = [5.87, 8.96], BOD_B = [5.79, 8.66];

const tlBelimy = tabulka([[0, 1.0], [30, 0.85], [60, 0.62], [90, 0.5], [115, 0.42], [130, 0.5], [140, 0.62],
  [144, 0.8], [ALFA_SP, K.RS - Math.hypot(BOD_SP[0], BOD_SP[1])]]);
const tlCevnatky = tabulka([[0, 0.32], [40, 0.3], [90, 0.24], [K.ORA, 0.2]]);
const tlSitnice = tabulka([[0, 0.2], [2.6, 0.42], [8, 0.42], [25, 0.38], [60, 0.3], [100, 0.2], [K.ORA, 0.16]]);

const rBelimaIn = a => K.RS - tlBelimy(a);
const rCevnatkaIn = a => rBelimaIn(a) - tlCevnatky(a);
const rSitniceIn = a => rCevnatkaIn(a) - tlSitnice(a);

/* ---------- odvozené rozměry pro dané parametry ---------- */

function odvozene(P) {
  P = Object.assign({}, VYCHOZI, P || {});
  const a = clamp(P.akomodace, 0, 1);
  const k = (K.RS + P.osa) / K.RS;                       // protažení zadní poloviny oka
  const R1 = lerp(K.COCKA_R1[0], K.COCKA_R1[1], a);
  const R2 = lerp(K.COCKA_R2[0], K.COCKA_R2[1], a);
  const tl = lerp(K.COCKA_TL[0], K.COCKA_TL[1], a);
  const cockaPred = COCKA_ZAD + tl;
  const rovnik = puleni(r => pruhyb(r, R1, 0) + pruhyb(r, R2, 0) - tl, 0.5, Math.min(R1, R2) * 0.999);
  const zRovnik = cockaPred - pruhyb(rovnik, R1, 0);
  const rp = clamp(P.zornice, 1.2, 8.5) / 2;
  return {
    P, a, k, R1, R2, tl, cockaPred, cockaZad: COCKA_ZAD, rovnik, zRovnik, rp,
    vrchol: VRCHOL, vrchol2: VRCHOL2, zLimbus: Z_L, alfaLimbus: ALFA_L,
    sitniceZ: -k * rSitniceIn(0),                        // vnitřní povrch sítnice na ose (fovea)
    receptoryZ: -k * (rSitniceIn(0) + 0.8 * tlSitnice(0))   // vrstva světločivných buněk
  };
}

/* Bod na „kouli“ o poloměru r v úhlu α; zadní polovina se násobí protažením k. */
function naKouli(r, alfaDeg, k) {
  const a = alfaDeg * DEG, z = -r * Math.cos(a);
  return [r * Math.sin(a), z < 0 ? z * k : z];
}

/* Společná mřížka úhlů: sousední vrstvy (bělima – cévnatka – sítnice – sklivec) mají společnou hranici
   vzorkovanou ve stejných bodech, takže na sebe sítě přesně navazují. U zadního pólu hustší (fovea). */
const MRIZ = [0, 0.5, 1, 1.5, 2, 2.6, 3.4, 4.5, 6, 8];
for (let a = 10; a <= 152; a += 2) MRIZ.push(a);

function uhly(a0, a1) {
  const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
  const v = [lo].concat(MRIZ.filter(a => a > lo + 0.05 && a < hi - 0.05), [hi]);
  return a0 <= a1 ? v : v.reverse();
}

function oblouk(rFn, a0, a1, k) {
  return uhly(a0, a1).map(a => naKouli(rFn(a), a, k));
}

/* Odsazení otevřené lomené čáry o d doleva od směru postupu. */
function odsad(body, d) {
  return body.map((b, i) => {
    const a = body[Math.max(0, i - 1)], c = body[Math.min(body.length - 1, i + 1)];
    const dx = c[0] - a[0], dy = c[1] - a[1], dl = Math.hypot(dx, dy) || 1;
    return [b[0] - dy / dl * d, b[1] + dx / dl * d];
  });
}

/* z na lomené čáře v daném ρ (čára musí být v ρ monotónní). */
function zNaCare(body, rho) {
  for (let i = 0; i < body.length - 1; i++) {
    const a = body[i], b = body[i + 1];
    if ((a[0] - rho) * (b[0] - rho) <= 0 && a[0] !== b[0]) return lerp(a[1], b[1], (rho - a[0]) / (b[0] - a[0]));
  }
  return body[body.length - 1][1];
}

/* Přední a zadní plocha čočky jako z(ρ). */
function cockaPlochy(o) {
  return {
    predni: rho => o.cockaPred - pruhyb(Math.min(rho, o.rovnik), o.R1, 0),
    zadni: rho => o.cockaZad + pruhyb(Math.min(rho, o.rovnik), o.R2, 0)
  };
}

/* Obrys čočky: přední oblouk, zaoblený rovník, zadní oblouk. Vrací otevřenou lomenou čáru od předního
   pólu k zadnímu (oba na ose). `meritko` zmenší čočku kolem jejího středu (jádro čočky). */
function obrysCocky(o, meritko) {
  const pl = cockaPlochy(o), v = [], n = 22, okraj = 0.9;
  for (let i = 0; i <= n; i++) { const r = o.rovnik * okraj * i / n; v.push([r, pl.predni(r)]); }
  // zaoblení rovníku: kvadratická Bézierova křivka s řídicím bodem v ostrém rohu
  const p0 = v[v.length - 1], p2 = [o.rovnik * okraj, pl.zadni(o.rovnik * okraj)], p1 = [o.rovnik * 1.035, o.zRovnik];
  for (let i = 1; i < 8; i++) {
    const t = i / 8, u = 1 - t;
    v.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]);
  }
  for (let i = n; i >= 0; i--) { const r = o.rovnik * okraj * i / n; v.push([r, pl.zadni(r)]); }
  if (meritko && meritko !== 1) {
    const zs = (o.cockaPred + o.cockaZad) / 2 - 0.15;
    return v.map(b => [b[0] * meritko, zs + (b[1] - zs) * meritko]);
  }
  return v;
}

/* Duhovka: zadní plocha od kořene k okraji zornice (leží na čočce), přední plocha zpět. */
function obrysDuhovky(o) {
  const pl = cockaPlochy(o), rp = o.rp, rk = 5.84, n = 26, r0 = rp + 0.14;
  const zKoren = BOD_B[1] + 0.02;
  const zOkraj = Math.max(pl.predni(rp) + 0.05, zKoren - 0.25);
  const zahusteni = 1 + 0.35 * hladky((rp - 1.5) / 2.5);            // při rozšířené zornici se tkáň nahrne
  const tl = s => (0.3 + 0.27 * Math.exp(-Math.pow((s - 0.28) / 0.22, 2)) - 0.04 * s) * zahusteni;
  const zadni = [], predni = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n, rho = lerp(r0, rk, s);
    let z = lerp(zOkraj, zKoren, Math.pow(s, 1.25));
    if (rho < o.rovnik) z = Math.max(z, pl.predni(rho) + 0.04);
    z += o.P.bombe * 0.62 * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 1.2) * (0.35 + 0.65 * s);
    let zp = z + tl(s);
    if (rho > 4) zp = Math.min(zp, zadniRohovka(Math.min(rho, SP_RHO)) - 0.06 - 0.25 * (1 - o.P.bombe) * (1 - s));
    zp = Math.min(zp, BOD_A[1] - 0.04 + (rk - rho) * lerp(0.45, 0.92, o.P.bombe));   // u kořene zůstává komorový úhel otevřený
    zadni.push([rho, Math.min(z, zp - 0.12)]);
    predni.push([rho, zp]);
  }
  // zaoblený okraj zornice
  const okraj = [], z0 = zadni[0][1], z1 = predni[0][1], st = (z0 + z1) / 2, pol = (z1 - z0) / 2;
  for (let i = 1; i < 6; i++) { const u = -Math.PI / 2 + Math.PI * i / 6; okraj.push([r0 - 0.14 * Math.cos(u), st + pol * Math.sin(u)]); }
  return { zadni, predni, okraj, stred: st, pol, r0 };
}

/* Vnitřní obrys řasnatého tělesa: hřeben výběžku a údolí mezi výběžky (stejný počet bodů). */
function obrysRasnateho(o) {
  const a = o.a, posun = (b, w) => [b[0] - 0.3 * a * w, b[1] + 0.05 * a * w];
  const pp = (alfa, h) => {
    const w = naKouli(rBelimaIn(alfa), alfa, 1), s = Math.sin(alfa * DEG), c = Math.cos(alfa * DEG);
    return [w[0] - s * h, w[1] + c * h];
  };
  const PP0 = pp(137, 0.38);
  const hreben = [BOD_SP, BOD_A, BOD_B, posun([5.68, 8.34], 0.45), posun([5.60, 8.02], 1),
    posun([5.74, 7.76], 1), posun([6.20, 7.66], 0.7), posun([6.85, 7.82], 0.3), PP0];
  const udoli = [BOD_SP, BOD_A, BOD_B, posun([5.86, 8.42], 0.45), posun([6.02, 8.22], 1),
    posun([6.25, 8.06], 1), posun([6.62, 7.98], 0.7), posun([7.05, 7.99], 0.3), PP0];
  const plana = [];
  for (let i = 1; i <= 8; i++) { const al = lerp(137, K.ORA, i / 8); plana.push(pp(al, lerp(0.38, 0.36, i / 8))); }
  return {
    hreben: krivka(hreben, 5).concat(plana), udoli: krivka(udoli, 5).concat(plana),
    hrot: posun([5.60, 8.02], 1), hrotUdoli: posun([6.02, 8.22], 1), zaHrotem: posun([5.74, 7.76], 1)
  };
}

/* ---------- profily všech rotačních částí ----------
 * Každý profil: { body: [[ρ, z]…] (uzavřený, poslední bod se spojí s prvním), mat: [tag úseku i → i+1],
 *                 alt?: druhý obrys pro střídání po obvodu, pocet?: kolikrát se po obvodu vystřídá }.
 */
function profily(P) {
  const o = odvozene(P), k = o.k, pr = {};
  const novy = () => ({ body: [], mat: [] });
  const pridej = (p, body, tag) => { for (const b of body) { p.body.push([Math.max(0, b[0]), b[1]]); p.mat.push(tag || 0); } };

  // rohovka: přední plocha (vrchol → limbus), šev s bělimou, zadní plocha (→ osa)
  const rohPred = [], rohZad = [];
  for (let i = 0; i <= 30; i++) { const r = K.ROH_RHO * i / 30; rohPred.push([r, predniRohovka(r)]); }
  for (let i = 0; i <= 26; i++) { const r = S_RHO * (1 - i / 26); rohZad.push([r, zadniRohovka(r)]); }
  pr.rohovka = novy();
  pridej(pr.rohovka, rohPred, 0); pridej(pr.rohovka, rohZad, 1);

  // bělima: vnější koule (zadní pól → limbus), šev, trámčina (S → ostruha), vnitřní stěna zpět k pólu
  const belVne = oblouk(() => K.RS, 0, ALFA_L, k);
  const belIn = oblouk(rBelimaIn, ALFA_SP, 0, k);
  pr.belima = novy();
  pridej(pr.belima, belVne, 0); pridej(pr.belima, [BOD_S], 1); pridej(pr.belima, belIn, 1);

  // trámčina (trabekulární síťovina) – tenký pás na vnitřní straně limbu; Schlemmův kanál těsně za ní
  const smer = V.jednotkovy([BOD_SP[0] - BOD_S[0], BOD_SP[1] - BOD_S[1], 0]), kolmo = [-smer[1], smer[0]];   // do bělimy
  const naTM = (t, h) => [lerp(BOD_S[0] + 0.05, BOD_SP[0] - 0.04, t) + kolmo[0] * h, zadniRohovka(lerp(BOD_S[0] + 0.05, BOD_SP[0] - 0.04, t)) + kolmo[1] * h];
  pr.trabekula = novy();
  pridej(pr.trabekula, [0, 0.25, 0.5, 0.75, 1].map(t => naTM(t, 0.01)), 0);
  pridej(pr.trabekula, [1, 0.75, 0.5, 0.25, 0].map(t => naTM(t, 0.11)), 0);
  pr.schlemm = novy();
  const sch = naTM(0.55, 0.2);
  for (let i = 0; i < 12; i++) {
    const u = 2 * Math.PI * i / 12, da = 0.17 * Math.cos(u), db = 0.055 * Math.sin(u);
    pridej(pr.schlemm, [[sch[0] + smer[0] * da + kolmo[0] * db, sch[1] + smer[1] * da + kolmo[1] * db]], 0);
  }

  // cévnatka a sítnice: od zadního pólu k ora serrata
  pr.cevnatka = novy();
  pridej(pr.cevnatka, oblouk(rBelimaIn, 0, K.ORA, k), 0);
  pridej(pr.cevnatka, oblouk(rCevnatkaIn, K.ORA, 0, k), 1);
  pr.sitnice = novy();
  const uVne = uhly(0, K.ORA), uIn = uhly(K.ORA, 0);
  pridej(pr.sitnice, uVne.map(al => naKouli(rCevnatkaIn(al), al, k)), 0);
  pridej(pr.sitnice, uIn.map(al => naKouli(rSitniceIn(al), al, k)), 1);
  // zoubkovaný okraj (ora serrata): druhý obrys končí o kousek dřív
  const zubAl = al => al > K.ORA - 6 ? K.ORA - 6 + (al - (K.ORA - 6)) * 0.45 : al;
  pr.sitnice.alt = uVne.map(a0 => { const al = zubAl(a0); return naKouli(rCevnatkaIn(al), al, k); })
    .concat(uIn.map(a0 => { const al = zubAl(a0); return naKouli(rSitniceIn(al), al, k); }));
  pr.sitnice.pocet = 36;

  // řasnaté těleso: vnější stěna podél bělimy (ora → ostruha), vnitřní obrys s výběžky zpět
  const ras = obrysRasnateho(o);
  const rasVne = oblouk(rBelimaIn, K.ORA, ALFA_SP, 1);
  pr.rasnate = novy();
  pridej(pr.rasnate, rasVne, 0); pridej(pr.rasnate, ras.hreben.slice(1), 1);
  pr.rasnate.alt = rasVne.concat(ras.udoli.slice(1));
  pr.rasnate.pocet = 72;

  // duhovka
  const du = obrysDuhovky(o);
  pr.duhovka = novy();
  pridej(pr.duhovka, du.predni.slice().reverse(), 0);       // kořen → okraj zornice po přední ploše
  pridej(pr.duhovka, du.okraj.slice().reverse(), 2);
  pridej(pr.duhovka, du.zadni, 1);                          // okraj → kořen po zadní ploše

  // čočka a její jádro
  pr.cocka = novy(); pridej(pr.cocka, obrysCocky(o), 0);
  pr.cocka_jadro = novy(); pridej(pr.cocka_jadro, obrysCocky(o, 0.58), 0);

  // přední komora: zadní plocha rohovky, trámčina, dno úhlu, přední plocha duhovky, čočka v zornici
  const m = 0.025, obC = obrysCocky(o), iRov = obC.findIndex((b, i) => i > 0 && b[0] < obC[i - 1][0]) - 1;
  const cPred = obC.slice(0, iRov + 1), cZad = obC.slice(iRov).reverse();      // obě od osy k rovníku
  pr.predni_komora = novy();
  const pk = [];
  for (let i = 0; i <= 26; i++) { const r = S_RHO * i / 26; pk.push([r, zadniRohovka(r) - m]); }
  pk.push([BOD_SP[0] - 0.02, BOD_SP[1] - m], [BOD_A[0] - 0.05, BOD_A[1]]);
  const iK = du.predni.length - 1, rKor = du.predni[iK][0] - 0.03;
  pk.push([rKor, zNaCare(du.predni, rKor) + m]);
  for (let i = iK - 1; i >= 0; i--) pk.push([du.predni[i][0], du.predni[i][1] + m]);
  for (let i = 1; i <= 3; i++) { const u = Math.PI / 2 * (1 - i / 3); pk.push([du.r0 - (0.14 + m) * Math.cos(u), du.stred + (du.pol + m) * Math.sin(u)]); }
  const rz = o.rp - m;
  pk.push([rz, zNaCare(cPred, rz) + m]);
  for (let i = cPred.length - 1; i >= 0; i--) if (cPred[i][0] < rz - 0.05) pk.push([cPred[i][0], cPred[i][1] + m]);
  pridej(pr.predni_komora, pk, 0);

  // zadní komora: zadní plocha duhovky, řasnaté výběžky (po obvodu se střídá hřeben a údolí), závěs, čočka
  const zadKom = obrys => {
    const zk = [];
    for (let i = 1; i < du.zadni.length - 1; i++) zk.push([du.zadni[i][0], du.zadni[i][1] - m]);
    zk.push([rKor, zNaCare(du.zadni, rKor) - m]);
    for (let i = 11; i <= 20; i++) zk.push([obrys[i][0] - 0.05, obrys[i][1]]);
    zk.push([o.rovnik + 0.05, o.zRovnik + 0.1]);
    const r1 = du.zadni[1][0];
    for (let i = cPred.length - 1; i >= 0; i--) if (cPred[i][0] > r1 + 0.05 && cPred[i][0] < o.rovnik) zk.push([cPred[i][0], cPred[i][1] + m]);
    zk.push([r1, zNaCare(cPred, r1) + m]);
    return zk;
  };
  pr.zadni_komora = novy();
  pridej(pr.zadni_komora, zadKom(ras.hreben), 0);
  pr.zadni_komora.alt = zadKom(ras.udoli);
  pr.zadni_komora.pocet = 72;

  // sklivec: zadní plocha čočky, zadní vlákna závěsu, řasnaté těleso, sítnice
  pr.sklivec = novy();
  const sk = [];
  for (const b of cZad) if (b[0] < o.rovnik * 0.9) sk.push([b[0], b[1] - 0.06]);
  sk.push([o.rovnik + 0.1, o.zRovnik - 0.25], [ras.zaHrotem[0] - 0.08, ras.zaHrotem[1] - 0.16]);
  const zaH = ras.hreben.slice(26);                         // od bodu za hrotem výběžku po ora serrata
  for (const b of odsad(zaH, -0.06).slice(1, -1)) sk.push(b);
  for (const al of uhly(K.ORA, 0)) {
    // zadní odloučení sklivce: gel se smrští dopředu, vzadu po něm zůstane tekutina
    const odl = o.P.pvd * 3.4 * hladky((96 - al) / 70) * (0.75 + 0.25 * Math.cos(al * DEG * 3));
    sk.push(naKouli(rSitniceIn(al) - (al < K.ORA ? 0.03 : 0.07) - odl, al, k));
  }
  pridej(pr.sklivec, sk, 0);

  // spojivka (oční část): tenká blána na bělimě od limbu dozadu
  pr.spojivka = novy();
  const tlSpoj = al => 0.012 + 0.12 * hladky((ALFA_L - 0.2 - al) / 2.5);
  pridej(pr.spojivka, oblouk(al => K.RS + tlSpoj(al), 128, ALFA_L - 0.2, 1), 0);
  pridej(pr.spojivka, oblouk(() => K.RS + 0.008, ALFA_L - 0.2, 128, 1), 1);

  return { profily: pr, odvozene: o, zavesy: zavesy(o, ras) };
}

/* Vlákna závěsného aparátu (zonuly) v rovině řezu: [[ρ, z] na řasnatém tělese, [ρ, z] na čočce]. */
function zavesy(o, ras) {
  const pl = cockaPlochy(o), re = o.rovnik;
  return [
    [[ras.hrotUdoli[0] + 0.25, ras.hrotUdoli[1] - 0.1], [re * 0.86, pl.predni(re * 0.86)]],
    [[ras.hrotUdoli[0] + 0.05, ras.hrotUdoli[1] + 0.02], [re * 0.93, pl.predni(re * 0.93)]],
    [[ras.hrot[0] + 0.22, ras.hrot[1] - 0.02], [re * 1.02, o.zRovnik]],
    [[ras.zaHrotem[0] + 0.35, ras.zaHrotem[1] + 0.12], [re * 0.93, pl.zadni(re * 0.93)]],
    [[ras.zaHrotem[0] + 0.9, ras.zaHrotem[1] + 0.2], [re * 0.84, pl.zadni(re * 0.84)]]
  ];
}

/* ---------- nesouměrné změny tvaru ---------- */

/* Keratokonus: vyklenutí a ztenčení rohovky pod středem. Vrací posun přední plochy ve směru osy (mm)
   v místě [x, y] rohovky při síle k (0–1). */
function kuzelRohovky(x, y, k) {
  const dx = x + 0.4, dy = y + 1.3, r2 = dx * dx + dy * dy;
  return k * 0.75 * Math.exp(-r2 / (2 * 1.35 * 1.35));
}

/* Odchlípení sítnice: výška odstupu sítnice od stěny (mm) v místě daném úhlem α (stupně od zadního pólu)
   a azimutem φ (rad, 0 = nazálně, π/2 = nahoře) při rozsahu k (0–1). Začíná nahoře temporálně. */
function odchlipeni(alfaDeg, fi, k) {
  if (k <= 0) return 0;
  let d = fi - 125 * DEG;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const sirka = (35 + 75 * k) * DEG;
  const vObvodu = hladky(1 - Math.abs(d) / sirka);
  const dosah = lerp(70, 6, k);                          // jak blízko k zadnímu pólu odchlípení sahá
  const vAlfa = hladky((alfaDeg - dosah) / 30) * hladky((K.ORA + 2 - alfaDeg) / 14);
  const vlny = 1 + 0.18 * Math.sin(fi * 9 + alfaDeg * 0.21) + 0.12 * Math.sin(fi * 17 - alfaDeg * 0.13);
  return (1.2 + 3.6 * k) * vObvodu * vAlfa * vlny;
}

/* ---------- okohybné svaly ---------- */

function smerNaKouli(alfaDeg, fiDeg) {
  const a = alfaDeg * DEG, f = fiDeg * DEG;
  return [Math.sin(a) * Math.cos(f), Math.sin(a) * Math.sin(f), -Math.cos(a)];
}
const odLimbu = mm => ALFA_L - mm / K.RS / DEG;
const PR = K.PRSTENEC;

/* upon = směr úponu na oku; zacatek = pevný konec v očnici; sirka/tloustka = [[podíl délky, mm]…]
   (poloviční rozměry, 0 = úpon); zdvih = [od, do, mm] – odsazení od oka podle vzdálenosti od úponu (mm). */
const SVALY = [
  { id: 'vnitrni_primy', upon: smerNaKouli(odLimbu(5.5), 0), zacatek: [PR[0] + 3, PR[1], PR[2]],
    sirka: [[0, 5.1], [0.15, 4.7], [0.5, 4.1], [0.85, 2.4], [1, 1.3]], tloustka: [[0, 0.2], [0.1, 0.34], [0.45, 1.7], [0.85, 1.1], [1, 0.55]] },
  { id: 'zevni_primy', upon: smerNaKouli(odLimbu(6.9), 180), zacatek: [PR[0] - 3, PR[1], PR[2]],
    sirka: [[0, 4.6], [0.15, 4.4], [0.5, 3.8], [0.85, 2.3], [1, 1.3]], tloustka: [[0, 0.2], [0.14, 0.32], [0.5, 1.5], [0.85, 1.0], [1, 0.55]] },
  { id: 'horni_primy', upon: smerNaKouli(odLimbu(7.7), 90), zacatek: [PR[0], PR[1] + 3.4, PR[2]], zdvih: [1.5, 3.6, 0.62],
    sirka: [[0, 5.3], [0.15, 4.7], [0.5, 3.9], [0.85, 2.3], [1, 1.3]], tloustka: [[0, 0.2], [0.12, 0.3], [0.5, 1.4], [0.85, 1.0], [1, 0.55]] },
  { id: 'dolni_primy', upon: smerNaKouli(odLimbu(6.5), 270), zacatek: [PR[0], PR[1] - 3.4, PR[2]],
    sirka: [[0, 4.9], [0.15, 4.5], [0.5, 3.9], [0.85, 2.3], [1, 1.3]], tloustka: [[0, 0.2], [0.12, 0.32], [0.5, 1.5], [0.85, 1.0], [1, 0.55]] },
  // horní šikmý: šlacha od kladky k úponu za rovníkem; bříško od prstence ke kladce je zvláštní rovný úsek
  { id: 'horni_sikmy', upon: smerNaKouli(76, 112), zacatek: [14.6, 12.2, 7.4], slacha: true,
    sirka: [[0, 5.2], [0.25, 3.2], [0.6, 1.3], [1, 0.75]], tloustka: [[0, 0.16], [0.5, 0.26], [1, 0.5]],
    brisko: { od: [PR[0] + 2.2, PR[1] + 3.2, PR[2]], k: [14.6, 12.2, 7.4],
      polomer: [[0, 0.7], [0.12, 1.5], [0.55, 1.9], [0.86, 0.9], [1, 0.6]] } },
  { id: 'dolni_sikmy', upon: smerNaKouli(63, 204), zacatek: [10.4, -13.6, 6.4], zdvih: [3.5, 8.5, 1.7],
    sirka: [[0, 4.6], [0.3, 4.2], [0.7, 3.4], [1, 2.0]], tloustka: [[0, 0.3], [0.12, 0.8], [0.6, 1.0], [1, 0.7]] }
];
const KLADKA = [14.6, 12.2, 7.4];

/* Dráha svalu po povrchu oka: od úponu po hlavní kružnici k bodu, kde se sval od oka odlepí, a pak rovně
   k začátku. Vrací { body: [{ p, tecna, ven, bok, s, naOku }], delka }. `ven` míří od středu oka (směr
   tloušťky), `bok` je kolmý na rovinu dráhy (směr šířky). */
function drahaSvalu(upon, zacatek, opt) {
  opt = opt || {};
  const Rz = (opt.polomer || K.RS) + (opt.vule == null ? 0.04 : opt.vule), n = opt.pocet || 44, zdvih = opt.zdvih;
  const u = V.jednotkovy(upon), dO = V.delka(zacatek), o = V.krat(zacatek, 1 / dO);
  let bok = V.vektor(u, o);
  const sn = V.delka(bok);
  bok = sn < 1e-6 ? V.jednotkovy(V.vektor(u, [0, 1, 0])) : V.krat(bok, 1 / sn);
  const gama = Math.atan2(sn, V.skalar(u, o));              // úhel úpon – střed – začátek
  const e2 = V.vektor(bok, u);                              // v rovině dráhy, kolmo na úpon směrem k začátku
  const naUhlu = th => V.plus(V.krat(u, Math.cos(th)), V.krat(e2, Math.sin(th)));
  const zd = d => zdvih ? zdvih[2] * hladky((d - zdvih[0]) / (zdvih[1] - zdvih[0])) : 0;
  // úhel, kde se sval odlepí: tečna z bodu začátku ke kouli (se zdvihem na konci obalu)
  let thT = gama - Math.acos(clamp(Rz / dO, -1, 1));
  if (zdvih) thT = gama - Math.acos(clamp((Rz + zd(Math.max(0, thT) * Rz)) / dO, -1, 1));
  thT = Math.max(0, thT);
  const rT = Rz + zd(thT * Rz), pT = V.krat(naUhlu(thT), rT);
  const delkaObal = thT * (Rz + rT) / 2, delkaRovna = V.delka(V.minus(zacatek, pT));
  const celkem = delkaObal + delkaRovna;
  const nObal = thT > 0 ? Math.max(2, Math.round(n * delkaObal / celkem)) : 0, nRov = n - nObal;
  const body = [];
  for (let i = 0; i < nObal; i++) {
    const th = thT * i / nObal, r = Rz + zd(th * Rz), ven = naUhlu(th);
    const tecna = V.plus(V.krat(u, -Math.sin(th)), V.krat(e2, Math.cos(th)));
    body.push({ p: V.krat(ven, r), tecna, ven, bok, s: th * (Rz + r) / 2, naOku: 1 });
  }
  const tecnaR = V.jednotkovy(V.minus(zacatek, pT));
  const venR = V.jednotkovy(V.vektor(tecnaR, bok));
  for (let i = 0; i <= nRov; i++) {
    const t = i / nRov;
    body.push({ p: V.plus(pT, V.krat(V.minus(zacatek, pT), t)), tecna: tecnaR, ven: venR, bok,
      s: delkaObal + delkaRovna * t, naOku: i === 0 && thT > 0 ? 1 : Math.max(0, 1 - t * 6) * (thT > 0 ? 1 : 0) });
  }
  return { body, delka: celkem, delkaObal };
}

/* Otočení vektoru podle směru pohledu: vodorovne > 0 = k nosu (addukce), svisle > 0 = nahoru; stupně. */
function otocPohledem(v, vodorovne, svisle) {
  const a = vodorovne * DEG, b = svisle * DEG;
  // nejdřív zvednutí kolem osy X, pak stočení kolem osy Y
  const y1 = v[1] * Math.cos(b) + v[2] * Math.sin(b), z1 = -v[1] * Math.sin(b) + v[2] * Math.cos(b);
  return [v[0] * Math.cos(a) + z1 * Math.sin(a), y1, -v[0] * Math.sin(a) + z1 * Math.cos(a)];
}

/* Směr k terči zrakového nervu (jednotkový vektor ze středu oka). */
function smerTerce() {
  const r = rSitniceIn(15) + 0.3;
  const ax = K.TERC.nazalne / r, ay = K.TERC.nahoru / r, d = Math.hypot(ax, ay);
  return [Math.sin(d) * ax / d, Math.sin(d) * ay / d, -Math.cos(d)];
}

/* Řídicí body zrakového nervu: od terče stěnou oka ven a esovitě ke šlachovému prstenci. */
function drahaNervu(P, pohled) {
  const o = odvozene(P), t = smerTerce(), k = o.k;
  const proz = (r) => { const b = V.krat(t, r); b[2] *= k; return pohled ? otocPohledem(b, pohled[0], pohled[1]) : b; };
  const rIn = rSitniceIn(24) - 0.03;
  const ven = proz(K.RS + 0.3), dal = proz(K.RS + 3.2);
  const konec = PR, pred = [PR[0] - 0.6, PR[1], PR[2] + 5];
  const stred = V.plus(V.krat(V.plus(dal, pred), 0.5), [-2.6, -1.6, 0.5]);    // průvěs – nerv je delší než vzdálenost
  return {
    body: [proz(rIn), proz(rIn + 0.75), ven, dal, stred, pred, konec],
    // poloměr podle pořadí řídicích bodů: v oční stěně úzký, za okem ho obalí myelin a pochvy
    polomery: [0.88, 0.86, 1.05, 1.85, 1.9, 1.9, 1.75],
    terc: proz(rIn + 0.04)
  };
}

/* ---------- optika ----------
 * Soustava = seznam ploch zleva (zvenku) doprava; x se měří od vrcholu rohovky směrem do oka.
 * Plocha: { x, R, Q, n } – lomivá kuželosečka s indexem lomu n za plochou;
 *         { x, D }       – tenká čočka ve vzduchu (brýle, kontaktní čočka);
 * `clona` = { x, r } zornice, `sitnice` = x světločivné vrstvy.
 */
let KALIBRACE = null;

function soustava(P, volby) {
  volby = volby || {};
  const kal = volby.kalibrace || KALIBRACE || kalibruj();
  const o = odvozene(P), s = [];
  if (volby.bryle) s.push({ x: -K.BRYLE_VZD, D: volby.bryle, nazev: 'bryle' });
  if (volby.kontaktni) s.push({ x: -0.02, D: volby.kontaktni, nazev: 'kontaktni' });
  const R = volby.rohovkaR || K.ROH_R;
  s.push({ x: 0, R, Q: K.ROH_Q, n: K.N_ROH, nazev: 'rohovka' });
  s.push({ x: K.ROH_TL, R: K.ROH_R2 * R / K.ROH_R, Q: K.ROH_Q2, n: K.N_VODA, nazev: 'rohovka2' });
  const nC = volby.nCocky || kal.nCocky;
  if (volby.cocka === 'umela') {
    // umělá nitrooční čočka v pouzdře původní čočky: tenká čočka ponořená v komorové vodě, nezaostřuje
    s.push({ x: o.vrchol - o.cockaZad - 2.0, D: volby.iol == null ? 21 : volby.iol, nProstredi: K.N_VODA, nazev: 'iol' });
  } else if (volby.cocka !== 'zadna') {
    s.push({ x: o.vrchol - o.cockaPred, R: o.R1, Q: kal.qCocky, n: nC, nazev: 'cocka' });
    s.push({ x: o.vrchol - o.cockaZad, R: -o.R2, Q: kal.qCocky, n: K.N_SKLIVEC, nazev: 'cocka2' });
  }
  return {
    plochy: s, sitnice: o.vrchol - o.receptoryZ,
    clona: { x: o.vrchol - o.cockaPred - 0.05, r: o.rp }, odvozene: o
  };
}

/* Paraxiální průchod: vrátí výšku a sklon paprsku v rovině x = kde. */
function paraxialne(so, y, u, xStart, kde) {
  let x = xStart, n = 1;
  for (const p of so.plochy) {
    if (p.x < xStart) continue;
    y += u * (p.x - x); x = p.x;
    if (p.D != null) u -= y * p.D / 1000 / (p.nProstredi || 1);
    else { u = (n * u - y * (p.n - n) / p.R) / p.n; n = p.n; }
  }
  y += u * (kde - x);
  return { y, u, n };
}

/* Refrakce oka v dioptriích v rovině první plochy soustavy: vergence světla, které se zaostří přesně na
   sítnici. 0 = oko vidí ostře do dálky, záporná = krátkozrakost, kladná = dalekozrakost. */
function refrakce(so) {
  const x0 = so.plochy[0].x;
  const h = L => paraxialne(so, 1, -L / 1000, x0, so.sitnice).y;
  const h0 = h(0), h1 = h(1);
  return -h0 / (h1 - h0);
}

/* Celková optická mohutnost soustavy (D). */
function mohutnost(so) {
  const v = paraxialne(so, 1, 0, so.plochy[0].x, so.plochy[so.plochy.length - 1].x);
  return -v.u * v.n * 1000;
}

/* Přesný průchod paprsku (Snellův zákon na kuželosečkách). Paprsek: bod [x, y] a směr [dx, dy].
   Vrací { body: [[x, y]…], zacloneno, konec: [x, y] na sítnici nebo kde skončil }. */
function sleduj(so, x, y, dx, dy, volby) {
  volby = volby || {};
  const body = [[x, y]], d0 = Math.hypot(dx, dy);
  dx /= d0; dy /= d0;
  let n = 1, zacloneno = false, clonaHotova = false;
  const kClone = () => {
    if (clonaHotova || !so.clona || volby.bezClony) return true;
    const t = (so.clona.x - x) / dx;
    if (t < 0) return true;
    clonaHotova = true;
    const yc = y + dy * t;
    if (Math.abs(yc) > so.clona.r) { body.push([so.clona.x, yc]); zacloneno = true; return false; }
    return true;
  };
  for (const p of so.plochy) {
    if (p.x < x - 1e-9) continue;
    if (so.clona && p.x > so.clona.x && !kClone()) return { body, zacloneno, konec: body[body.length - 1] };
    if (p.D != null) {
      const t = (p.x - x) / dx;
      x += dx * t; y += dy * t; body.push([x, y]);
      const u = dy / dx - y * p.D / 1000 / (p.nProstredi || 1), d = Math.hypot(1, u);
      dx = 1 / d; dy = u / d;
      continue;
    }
    // průsečík s kuželosečkou y² + (1+Q)X² − 2RX = 0, X = x − p.x
    const X0 = x - p.x, q = 1 + p.Q;
    const A = dy * dy + q * dx * dx, B = 2 * (y * dy + q * X0 * dx - p.R * dx), C = y * y + q * X0 * X0 - 2 * p.R * X0;
    const D = B * B - 4 * A * C;
    if (D < 0) return { body, zacloneno: true, konec: body[body.length - 1], mimo: true };
    const t = p.R > 0 ? (-B - Math.sqrt(D)) / (2 * A) : (-B + Math.sqrt(D)) / (2 * A);
    x += dx * t; y += dy * t; body.push([x, y]);
    let nx = 2 * q * (x - p.x) - 2 * p.R, ny = 2 * y;
    const dn = Math.hypot(nx, ny); nx /= dn; ny /= dn;
    if (nx * dx + ny * dy > 0) { nx = -nx; ny = -ny; }
    const cosi = -(nx * dx + ny * dy), eta = n / p.n, kk = 1 - eta * eta * (1 - cosi * cosi);
    if (kk < 0) return { body, zacloneno: true, konec: [x, y], mimo: true };
    dx = eta * dx + (eta * cosi - Math.sqrt(kk)) * nx; dy = eta * dy + (eta * cosi - Math.sqrt(kk)) * ny;
    n = p.n;
  }
  if (!kClone()) return { body, zacloneno, konec: body[body.length - 1] };
  const kam = volby.az != null ? volby.az : so.sitnice, t = (kam - x) / dx;
  const konec = [x + dx * t, y + dy * t];
  body.push(konec);
  // místo, kde paprsek protne osu (ohnisko tohoto paprsku)
  const osa = Math.abs(dy) > 1e-12 ? x - y * dx / dy : Infinity;
  return { body, zacloneno, konec, osa, smer: [dx, dy] };
}

/* Najde index lomu čočky, při kterém výchozí oko vidí ostře do dálky, a asféričnost čočky, která zruší
   otvorovou vadu (aby se okrajové paprsky sešly ve stejném bodě jako středové – jako ve skutečném oku). */
function kalibruj() {
  const kal = { nCocky: 1.42, qCocky: 0 };
  kal.nCocky = puleni(n => refrakce(soustava({}, { kalibrace: { nCocky: n, qCocky: 0 } })), 1.36, 1.5);
  const cil = soustava({}, { kalibrace: kal }).sitnice;
  const vada = q => sleduj(soustava({}, { kalibrace: { nCocky: kal.nCocky, qCocky: q } }), -5, 1.6, 1, 0, { bezClony: true }).osa - cil;
  if ((vada(-12) < 0) !== (vada(3) < 0)) kal.qCocky = puleni(vada, -12, 3);
  KALIBRACE = kal;
  return kal;
}

/* Prodloužení oka (mm), při kterém má oko danou refrakci v dioptriích (osová vada). */
function osaProRefrakci(D, P) {
  return puleni(os => refrakce(soustava(Object.assign({}, P, { osa: os, akomodace: 0 }))) - D, -5, 9);
}

/* Síla umělé nitrooční čočky (D), se kterou oko dané délky uvidí ostře do dálky. */
function iolPro(P, cil) {
  return puleni(D => refrakce(soustava(P, { cocka: 'umela', iol: D })) - (cil || 0), 0, 45);
}

/* Poloměr rohovky, při kterém má oko danou refrakci (vada lomivosti rohovky). */
function rohovkaProRefrakci(D, P) {
  return puleni(R => D - refrakce(soustava(Object.assign({}, P, { akomodace: 0 }), { rohovkaR: R })), 6.2, 9.8);
}

/* O kolik dioptrií oko zaostří při dané akomodaci (0–1). */
function akomodaceD(P, volby) {
  const p0 = Object.assign({}, P, { akomodace: 0 });
  return refrakce(soustava(p0, volby)) - refrakce(soustava(Object.assign({}, P), volby));
}

/* Akomodace (0–1) potřebná k dosažení daného zaostření v dioptriích; nad možnosti oka vrátí 1. */
function akomodaceProD(D, P) {
  if (D <= 0) return 0;
  const f = a => akomodaceD(Object.assign({}, P, { akomodace: a })) - D;
  if (f(1) < 0) return 1;
  return puleni(f, 0, 1, 30);
}

/* Průměrná akomodační šíře podle věku (Hofstetter): kolik dioptrií oko ještě zvládne přidat. */
function sireAkomodace(vek) { return clamp(18.5 - 0.3 * vek, 0.5, 16); }

/* Síla brýlí, které vyrovnají refrakci K (D v rovině rohovky), ve vzdálenosti d mm před okem. */
function brylePro(K0, d) { d = d == null ? K.BRYLE_VZD : d; return K0 / (1 + d / 1000 * K0); }

/* Orientační zraková ostrost (desetinná, 1,0 = „6/6“) při rozostření o daný počet dioptrií. */
function ostrostPriRozostreni(D) { return 1 / (1 + Math.pow(1.6 * Math.abs(D), 1.9)); }

/* Úhlová velikost rozptylového kroužku (úhlové minuty) pro zornici p mm a rozostření D dioptrií. */
function rozptyl(p, D) { return 3.438 * p * Math.abs(D); }

/* Nitrooční tlak (mmHg) z Goldmannovy rovnice: tvorba vody F (µl/min), snadnost odtoku C (µl/min/mmHg),
   tlak v episklerálních žilách Pv, uveosklerální odtok U (µl/min). */
function nitroocniTlak(F, C, Pv, U) { return (F - (U || 0)) / C + (Pv == null ? 9 : Pv); }

return {
  K, VYCHOZI, DEG, V, lerp, clamp, hladky, pruhyb, tabulka, krivka, puleni,
  odvozene, profily, naKouli, uhly, oblouk, odsad, zNaCare, cockaPlochy, obrysCocky, obrysDuhovky, obrysRasnateho,
  tlBelimy, tlCevnatky, tlSitnice, rBelimaIn, rCevnatkaIn, rSitniceIn, zadniRohovka, predniRohovka,
  BODY: { S: BOD_S, SP: BOD_SP, A: BOD_A, B: BOD_B, ALFA_SP, ALFA_L, Z_L, VRCHOL, VRCHOL2 },
  kuzelRohovky, odchlipeni,
  SVALY, KLADKA, smerNaKouli, drahaSvalu, otocPohledem, smerTerce, drahaNervu,
  soustava, paraxialne, refrakce, mohutnost, sleduj, kalibruj, osaProRefrakci, rohovkaProRefrakci, iolPro,
  akomodaceD, akomodaceProD, sireAkomodace, brylePro, ostrostPriRozostreni, rozptyl, nitroocniTlak
};
});
