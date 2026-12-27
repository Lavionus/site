/* Rybníček s koi – ryby: variety, kresba těla shora a chování (bez DOM, test _test/koi_test.js). */
(function (koren) {
'use strict';
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function nahoda(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(x, y, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function sum(x, y, s) { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j); return mix(mix(hash(i, j, s), hash(i + 1, j, s), u), mix(hash(i, j + 1, s), hash(i + 1, j + 1, s), u), v); }
const fbm = (x, y, s) => sum(x, y, s) * .55 + sum(x * 2.1 + 5, y * 2.1, s + 11) * .3 + sum(x * 4.3, y * 4.3 + 9, s + 23) * .15;

const BILA = [246, 242, 234], CERVENA = [214, 58, 28], CERNA = [30, 30, 36], ZLUTA = [240, 186, 62];
/* skvrny: [barva, odkud (práh šumu), jemnost]; sit = kresba šupin; kov = kovový lesk */
const DRUHY = {
  kohaku:   { nazev: 'Kohaku', pop: 'Bílý koi s červenou kresbou (hi). Jedna z nejstarších a nejuznávanějších variet.', zaklad: BILA, skvrny: [[CERVENA, .5, 1]] },
  sanke:    { nazev: 'Taišó sanke', pop: 'Bílý základ, červená kresba a přes ni drobné černé skvrny (sumi). Hlava bývá bez černé.', zaklad: BILA, skvrny: [[CERVENA, .5, 1], [CERNA, .66, 2.1, 'telo']] },
  showa:    { nazev: 'Šówa sanšoku', pop: 'Černý základ s červenou a bílou kresbou. Černá zasahuje i na hlavu.', zaklad: CERNA, skvrny: [[BILA, .49, .9], [CERVENA, .55, 1.1]] },
  tancho:   { nazev: 'Tančó', pop: 'Bílé tělo a jediná červená skvrna na hlavě. Jméno má po jeřábu mandžuském s červeným temenem.', zaklad: BILA, skvrny: [], tancho: true },
  ogon:     { nazev: 'Ógon', pop: 'Jednobarevný koi s kovovým leskem, nejčastěji zlatý nebo platinový.', zaklad: [236, 184, 72], varianty: [[236, 184, 72], [226, 228, 226], [226, 138, 58]], skvrny: [], kov: true },
  asagi:    { nazev: 'Asagi', pop: 'Modrošedý hřbet se síťkou šupin a červené boky. Stará varieta, ze které vzešly mnohé další.', zaklad: [112, 140, 168], skvrny: [], sit: 1, boky: [206, 84, 44], hlava: [206, 212, 214] },
  shusui:   { nazev: 'Šúsui', pop: 'Hladký příbuzný asagi: šupiny má jen v řadě podél hřbetu.', zaklad: [152, 180, 204], skvrny: [], boky: [214, 88, 46], hlava: [214, 220, 222], hrbet: true },
  bekko:    { nazev: 'Bekkó', pop: 'Bílý, červený nebo žlutý koi s malými černými skvrnami na těle.', zaklad: BILA, varianty: [BILA, [212, 74, 36], ZLUTA], skvrny: [[CERNA, .64, 2, 'telo']] },
  utsuri:   { nazev: 'Ucurimono', pop: 'Černý koi s kresbou jediné další barvy: bílé, červené, nebo žluté.', zaklad: CERNA, skvrny: [[BILA, .5, 1]], variantySkvrn: [BILA, [212, 74, 36], ZLUTA] },
  chagoi:   { nazev: 'Čagoi', pop: 'Hnědý, olivový až čajový. Bývá nejkrotší z hejna, roste rychle a dorůstá velké velikosti.', zaklad: [142, 112, 70], skvrny: [], sit: .55, krotky: true },
  hariwake: { nazev: 'Hariwake', pop: 'Platinově lesklé tělo se žlutou nebo oranžovou kresbou.', zaklad: [230, 232, 228], skvrny: [[[238, 164, 48], .52, 1]], kov: true },
  goshiki:  { nazev: 'Gošiki', pop: 'Jméno znamená „pět barev“: červená kresba na tmavě síťovaném základu.', zaklad: [128, 134, 148], skvrny: [[[202, 52, 30], .5, 1]], sit: .9, hlava: [198, 200, 204] },
};
const PORADI = Object.keys(DRUHY), PRVNI = ['kohaku', 'ogon', 'asagi', 'sanke', 'tancho'];

/* poloviční šířka těla podél délky (0 = tlama, 1 = konec ocasu), v násobcích délky */
const OBRYS = [[0, .018], [.025, .042], [.07, .061], [.13, .079], [.2, .094], [.31, .103], [.44, .097], [.58, .074], [.7, .048], [.79, .029], [.845, .021], [.9, .027], [.955, .034], [1, .02]];
function sirka(x) { let i = 0; while (i < OBRYS.length - 2 && OBRYS[i + 1][0] < x) i++; const [a, u] = OBRYS[i], [b, v] = OBRYS[i + 1]; const m = k => { const p = OBRYS[Math.max(0, k - 1)], q = OBRYS[Math.min(OBRYS.length - 1, k + 1)]; return (q[1] - p[1]) / (q[0] - p[0]); }, d = b - a, t = clamp((x - a) / d, 0, 1), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * u + (t3 - 2 * t2 + t) * d * m(i) + (3 * t2 - 2 * t3) * v + (t3 - t2) * d * m(i + 1); }
const TW = 384, TH = 128, POL = TH / TW / 2;           // textura: délka × šířka; POL = poloviční šířka pásu v délkách těla
function kresba(druh, seed) {
  const D = DRUHY[druh], N = nahoda(seed * 131 + 7), o = new Uint8ClampedArray(TW * TH * 4), s = seed * 17 % 9973;
  const zakl = D.varianty ? D.varianty[Math.floor(N() * D.varianty.length)] : D.zaklad, sk = D.skvrny.map(q => q.slice()), posun = N() * 50; if (D.variantySkvrn) sk[0][0] = D.variantySkvrn[Math.floor(N() * 3)];
  const tr = .03 + N() * .014, tx = .105 + N() * .02, ty = (N() - .5) * .012;
  const sirky = Float64Array.from({ length: TW }, (_, i) => sirka((i + .5) / TW)), c = [0, 0, 0], kus = (barva, m) => { for (let q = 0; q < 3; q++) c[q] = mix(c[q], barva[q], m); };
  for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
    const x = (i + .5) / TW, y = ((j + .5) / TH - .5) * 2 * POL, w = sirky[i], a = Math.abs(y), k = (j * TW + i) * 4; let r, g, b, al;
    const okr = (w - a) * TW; if (okr < -1) continue; al = clamp(okr + .5, 0, 1); const n = Math.sqrt(Math.max(0, 1 - (a / w) * (a / w)));
    c[0] = zakl[0]; c[1] = zakl[1]; c[2] = zakl[2]; const hlava = smooth((.2 - x) / .035);
    if (D.boky) kus(D.boky, smooth((a / w - .6) / .2) * (1 - smooth((x - .72) / .1)) * (.75 + .25 * sum(x * 30, y * 60, s)));
    if (D.hlava) kus(D.hlava, hlava * .85);
    for (const [barva, prah, jem, kde] of sk) { const q = fbm(x * 5.2 * jem + posun, y * 11 * jem + posun * 1.7, s + Math.round(prah * 100)); let m = smooth((q - prah) / .022); if (kde === 'telo') m *= 1 - hlava; m *= 1 - .85 * smooth((x - .84) / .05); if (barva === CERVENA) m *= smooth((x - .035) / .02); kus(barva, m); }
    if (D.tancho) kus(CERVENA, smooth((tr - Math.hypot(x - tx, (y - ty) * 1.05)) * TW / 3));
    if (x > .19 && x < .85) {                       // šupiny
      const u = x * TW / 7.2, v = y * TW / 6.4, ra = Math.floor(v), f = (u + (ra & 1) * .5) % 1, e = v - ra - .5, d = Math.hypot((f - .25) * 1.1, e), st = smooth((d - .3) / .28), sila = D.sit ? .42 * D.sit : D.hrbet ? (a < .012 ? .55 : 0) : .085; const z = 1 - st * sila + (D.sit ? (1 - st) * .12 : 0); c[0] *= z; c[1] *= z; c[2] *= z;
    }
    if (D.hrbet && a < .009 && x > .2 && x < .8) kus([52, 74, 104], .65);
    const pl = Math.exp(-Math.pow((y - (-.012)) / .02, 2)) * smooth((x - .04) / .1) * (1 - smooth((x - .7) / .12)); let sv = .4 + .66 * Math.pow(n, .8);
    if (x > .845) { const p = smooth((x - .845) / .06); sv = mix(sv, .92 + .12 * Math.sin(y * TW * 1.5), p); al *= 1 - .42 * p - .2 * smooth((x - .93) / .07); kus(D.kov || druh === 'chagoi' ? zakl : BILA, p * .5); }
    r = c[0] * sv; g = c[1] * sv; b = c[2] * sv; const les = pl * (D.kov ? 88 : 40); r += les; g += les; b += les;
    if (a < .0085 && x > .35 && x < .67) { const f = Math.sin((x - .35) / .32 * Math.PI), q = .55 * f * (1 - a / .0085); r = mix(r, zakl[0] * .72 + 28, q); g = mix(g, zakl[1] * .72 + 28, q); b = mix(b, zakl[2] * .72 + 28, q); }   // hřbetní ploutev
    const oko = Math.hypot(x - .078, a - .05); if (oko < .0088) { const q = smooth((.0088 - oko) * TW / 1.4); r = mix(r, 14, q); g = mix(g, 13, q); b = mix(b, 15, q); if (Math.hypot(x - .076, a - .052) < .0026) r = g = b = 210; }
    const noz = Math.hypot(x - .033, a - .021); if (noz < .0045) { r *= .6; g *= .6; b *= .6; } const skr = Math.abs(Math.hypot((x - .1) * .95, y) - .098); if (x > .15 && skr < .0032 && a > .03) { r *= .8; g *= .8; b *= .8; }
    o[k] = r; o[k + 1] = g; o[k + 2] = b; o[k + 3] = al * 255;
  }
  return { w: TW, h: TH, data: o, zaklad: zakl };
}
/* prsní ploutev: vějíř s paprsky, kořen vlevo uprostřed */
function ploutev(barva) {
  const n = 64, o = new Uint8ClampedArray(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = (j / n - .5) * 2, r = Math.hypot(x, y * .8), u = Math.atan2(y * .8, x), m = .95 - .22 * Math.abs(u) - .06 * Math.cos(u * 9); if (Math.abs(u) > .86 || r > m) continue; const p = .8 + .2 * Math.cos(u * 34), k = (j * n + i) * 4, a = (smooth((m - r) * 12) * (.8 - .42 * r)) * smooth((.86 - Math.abs(u)) * 14); o[k] = mix(barva[0], 250, .35) * p; o[k + 1] = mix(barva[1], 248, .35) * p; o[k + 2] = mix(barva[2], 242, .35) * p; o[k + 3] = 255 * a; }
  return { w: n, h: n, data: o };
}

/* ---------- chování ---------- */
const DILKU = 14;
class Ryba {
  constructor(d, x, y, uhel = 0) { this.d = d; this.x = x; this.y = y; this.uhel = uhel; this.v = 20; this.z = .5; this.zc = .5; this.faze = Math.random() * 9; this.toc = 0; this.bl = Math.random() * 99; this.lek = 0; this.tempo = 1; this.tempoCas = 0; this.kridla = Math.random() * 6; this.a = 1; this.patr = []; const s = this.L / (DILKU - 1); for (let i = 0; i < DILKU; i++) this.patr.push({ x: x - Math.cos(uhel) * s * i, y: y - Math.sin(uhel) * s * i }); }
  get L() { return this.d.cm * 3.9; }
}
/* svet = {w, h, dist(x, y) = vzdálenost od břehu (kladná ve vodě), krmivo: [{x, y}], prst: {x, y, klid}|null, klid: 0–1 (zima = línější), snedl(ryba, krmivo)} */
function pohni(ryby, svet, dt, t) {
  for (const r of ryby) {
    let ax = Math.cos(r.uhel), ay = Math.sin(r.uhel), cilV = 24 + 9 * Math.sin(r.bl + t * .13); const L = r.L, dl = r.d.druh === 'chagoi';
    if ((r.tempoCas -= dt) < 0) { r.tempoCas = 1.5 + Math.random() * 4; r.tempo = .45 + Math.random() * .95; if (Math.random() < .3) r.zc = .15 + Math.random() * .8; }
    cilV *= r.tempo; const bl = (sum(t * .16 + r.bl, r.bl * 3.1, 5) - .5) * 2.6; ax += -Math.sin(r.uhel) * bl; ay += Math.cos(r.uhel) * bl;
    // hejno: blízké se vyhýbají, vzdálenější drží spolu; od osmi sousedů se jejich vliv dělí, ať se velké hejno neslepí do koule
    let sou = 0, hx = 0, hy = 0; for (const q of ryby) { if (q === r) continue; const dx = q.x - r.x, dy = q.y - r.y, d2 = dx * dx + dy * dy; if (d2 > 115600) continue; const d = Math.sqrt(d2) || 1, m = (L + q.L) * .42; if (d < m) { const k = (1 - d / m) * 1.5; ax -= dx / d * k; ay -= dy / d * k; } else { sou++; hx += dx / d * .05 + Math.cos(q.uhel) * .055; hy += dy / d * .05 + Math.sin(q.uhel) * .055; } }
    const hk = Math.min(1, 8 / (sou || 1)); ax += hx * hk; ay += hy * hk;
    // krmení
    let nej = null, nd = 620; for (const k of svet.krmivo) { const d = Math.hypot(k.x - r.x, k.y - r.y); if (d < nd) { nd = d; nej = k; } }
    r.ji = !!nej; if (nej && r.lek <= 0) { const k = 3.2; ax += (nej.x - r.x) / (nd || 1) * k; ay += (nej.y - r.y) / (nd || 1) * k; cilV = clamp(nd * 1.1, 26, 135); r.zc = nd < 160 ? 0 : .25; const tl = r.L * .02; if (Math.hypot(nej.x - r.x - ax * tl, nej.y - r.y - ay * tl) < 11 + L * .03) svet.snedl(r, nej); }
    else if (svet.prst && r.lek <= 0) { const p = svet.prst, dx = p.x - r.x, dy = p.y - r.y, d = Math.hypot(dx, dy) || 1, dos = dl ? 900 : 420; if (p.klid > .7 && d < dos) { const kr = d < 80 ? -.4 : 1.3; ax += dx / d * kr + (d < 130 ? -dy / d * .9 : 0); ay += dy / d * kr + (d < 130 ? dx / d * .9 : 0); r.zc = .1; cilV = Math.max(cilV, d > 160 ? 46 : 22); } }
    if (r.lek > 0) { r.lek -= dt; cilV = 60 + 170 * smooth(r.lek); ax += r.lx * 3; ay += r.ly * 3; r.zc = .8; }
    cilV *= 1 - .5 * svet.klid; if (svet.klid > .3) r.zc = Math.max(r.zc, nej ? 0 : .5);
    // břeh: sonda před hlavou, gradient vzdálenosti
    const pred = L * .35 + r.v * .9, px = r.x + Math.cos(r.uhel) * pred, py = r.y + Math.sin(r.uhel) * pred, d0 = Math.min(svet.dist(px, py), svet.dist(r.x, r.y)), mez = 58 + L * .22;
    if (d0 < mez) { const e = 12, X = clamp(px, 1, svet.w - 1), Y = clamp(py, 1, svet.h - 1); let gx = svet.dist(X + e, Y) - svet.dist(X - e, Y), gy = svet.dist(X, Y + e) - svet.dist(X, Y - e); const g = Math.hypot(gx, gy); if (g < .5) { gx = svet.w / 2 - r.x; gy = svet.h / 2 - r.y; } const m = Math.hypot(gx, gy) || 1, k = clamp((mez - d0) / mez, 0, 1.6) * 5; ax += gx / m * k; ay += gy / m * k; }
    let du = Math.atan2(ay, ax) - r.uhel; du = ((du + Math.PI) % TAU + TAU) % TAU - Math.PI; const mt = (r.lek > 0 ? 5 : nej ? 3 : 1.5) * clamp(120 / L, .6, 1.5); r.toc += (clamp(du * 1.9, -mt, mt) - r.toc) * Math.min(1, dt * 5); r.uhel += r.toc * dt;
    r.v += (cilV - r.v) * Math.min(1, dt * (cilV > r.v ? 2.2 : .9)); r.z += (r.zc - r.z) * Math.min(1, dt * .8);
    let nx = r.x + Math.cos(r.uhel) * r.v * dt, ny = r.y + Math.sin(r.uhel) * r.v * dt; if (svet.dist(nx, ny) < 14) { const mx = svet.w / 2 - r.x, my = svet.h / 2 - r.y, m = Math.hypot(mx, my) || 1; nx = r.x + mx / m * 20 * dt; ny = r.y + my / m * 20 * dt; }
    r.x = nx; r.y = ny; r.faze += dt * (1.6 + r.v * .072) * clamp(130 / L, .7, 1.5); r.kridla += dt * (1 + 1.2 * Math.max(0, 1 - r.v / 40));
    const s = L / (DILKU - 1), p = r.patr; p[0].x = r.x; p[0].y = r.y; const p1u = r.uhel; p[1].x = r.x - Math.cos(p1u) * s; p[1].y = r.y - Math.sin(p1u) * s;
    for (let i = 2; i < DILKU; i++) { let dx = p[i].x - p[i - 1].x, dy = p[i].y - p[i - 1].y; const d = Math.hypot(dx, dy) || 1, ux = p[i - 1].x - p[i - 2].x, uy = p[i - 1].y - p[i - 2].y; dx = dx / d + ux / s * .34; dy = dy / d + uy / s * .34; const m = Math.hypot(dx, dy) || 1; p[i].x = p[i - 1].x + dx / m * s; p[i].y = p[i - 1].y + dy / m * s; }
  }
}
/* prohnutá páteř i s vlněním ocasu: [{x, y, nx, ny}] */
function pater(r, ven) {
  const p = r.patr, L = r.L, A = L * (.018 + Math.min(.05, r.v * .00055)); for (let i = 0; i < DILKU; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(DILKU - 1, i + 1)]; let nx = -(b.y - a.y), ny = b.x - a.x; const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m; const u = i / (DILKU - 1), o = A * (.12 * (1 - u) + Math.pow(u, 1.7) * 1.35) * Math.sin(r.faze - u * 4.4); const q = ven[i] || (ven[i] = {}); q.x = p[i].x + nx * o; q.y = p[i].y + ny * o; }
  for (let i = 0; i < DILKU; i++) { const a = ven[Math.max(0, i - 1)], b = ven[Math.min(DILKU - 1, i + 1)]; let nx = -(b.y - a.y), ny = b.x - a.x; const m = Math.hypot(nx, ny) || 1; ven[i].nx = nx / m; ven[i].ny = ny / m; } return ven;
}
function vylekej(ryby, x, y, dosah) { for (const r of ryby) { const dx = r.x - x, dy = r.y - y, d = Math.hypot(dx, dy) || 1; if (d < dosah + r.L * .3) { r.lek = .55 + Math.random() * .4; r.lx = dx / d; r.ly = dy / d; } } }
const vyrostla = cm => .05 * Math.max(0, 1 - cm / 82);      // cm za jedno sousto; velké ryby už skoro nerostou
koren.KOI_RYBY = { DRUHY, PORADI, PRVNI, Ryba, pohni, pater, vylekej, kresba, ploutev, sirka, vyrostla, DILKU, POL, nahoda, fbm, sum, hash, smooth, clamp, mix };
if (typeof module !== 'undefined') module.exports = koren.KOI_RYBY;
})(typeof window !== 'undefined' ? window : globalThis);
