/* ============================================================
   karetky/obrazek.js – z obrázku nebo fotky dvoubarevný motiv pro dvojvazbu a kepr (bez DOM, jde require v node)

   Jeden bod motivu = jedna karetka na šířku × dva řádky na délku (barvu jde měnit jen po dvou otočkách). Body nejsou čtvercové,
   proto se počet řádků počítá ze skutečné šířky karetky a hustoty útku, aby kruh zůstal kruhem.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));

  /** RGBA → jas 0–255 (průhledné místo = bílá). Bílá kresba na průhledném pozadí by tak zmizela, proto se u ní bere tvar: krytí = tmavá. */
  function jas(rgba, w, h) {
    const V = new Float32Array(w * h); let lo = 255, hi = 0, al = 255, ah = 0;
    for (let i = 0; i < V.length; i++) { const A = rgba[i * 4 + 3], a = A / 255, v = V[i] = (0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2]) * a + 255 * (1 - a); if (v < lo) lo = v; if (v > hi) hi = v; if (A < al) al = A; if (A > ah) ah = A; }
    if (hi - lo < 16 && ah - al > 64) for (let i = 0; i < V.length; i++) V[i] = 255 - rgba[i * 4 + 3]; return V;
  }
  /** Otočí o čtvrt otáčky po směru hodin. */
  function otoc({ d, w, h }) { const V = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) V[x * h + h - 1 - y] = d[y * w + x]; return { d: V, w: h, h: w }; }
  function vyrez({ d, w }, x0, y0, sw, sh) { const V = new Float32Array(sw * sh); for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) V[y * sw + x] = d[(y + y0) * w + x + x0]; return { d: V, w: sw, h: sh }; }
  /** Zmenšení na mřížku sl × rd průměrem plochy (i při zvětšení hladce přes hranice bodů). */
  function zmensi({ d, w, h }, sl, rd) {
    const V = new Float32Array(sl * rd), osa = (n, m) => [...Array(n)].map((_, i) => { const a = i * m / n, b = (i + 1) * m / n, R = []; for (let k = Math.floor(a); k < Math.min(m, Math.ceil(b - 1e-9)); k++) R.push([k, Math.min(b, k + 1) - Math.max(a, k)]); return R; }), X = osa(sl, w), Y = osa(rd, h);
    for (let y = 0; y < rd; y++) for (let x = 0; x < sl; x++) { let s = 0, v = 0; for (const [j, b] of Y[y]) for (const [i, a] of X[x]) { s += d[j * w + i] * a * b; v += a * b; } V[y * sl + x] = s / v; }
    return { d: V, w: sl, h: rd };
  }
  /** Otsuův práh: rozdělí jasy na dvě co nejodlišnější skupiny. */
  function prah(d) {
    const H = new Float64Array(256); for (const v of d) H[cl(Math.round(v), 0, 255)]++; let s = 0, n = d.length; H.forEach((k, i) => { s += k * i; });
    let w = 0, a = 0, nej = -1, od = 127, po = 127; for (let i = 0; i < 255; i++) { w += H[i]; a += H[i] * i; if (!w || w === n) continue; const m1 = a / w, m2 = (s - a) / (n - w), r = w * (n - w) * (m1 - m2) ** 2; if (r > nej * (1 + 1e-9)) { nej = r; od = po = i; } else if (Math.abs(r - nej) <= nej * 1e-9) po = i; }
    return (od + po) / 2 + 0.5;
  }
  /** Ořízne okraj jedné barvy; vrací {x, y, w, h}, nebo celý obrázek. */
  function obsah({ d, w, h }, p) {
    const rohy = [d[0], d[w - 1], d[(h - 1) * w], d[h * w - 1]].filter(v => v < p).length, poz = rohy >= 2, je = v => (v < p) !== poz; let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (je(d[y * w + x])) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? { x: 0, y: 0, w, h } : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  /** Odstraní osamělé body (všech 4 sousedů má jinou barvu). */
  function vycisti(B, w, h) { const V = B.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = B[y * w + x], S = [x > 0 && B[y * w + x - 1], x < w - 1 && B[y * w + x + 1], y > 0 && B[(y - 1) * w + x], y < h - 1 && B[(y + 1) * w + x]].filter(v => v === 0 || v === 1); if (S.length && S.every(v => v !== q)) V[y * w + x] = 1 - q; } return V; }
  /** Tečkování s přenosem chyby (Floyd–Steinberg): stíny fotky jako hustota bodů kolem prahu p. */
  function teckuj(d, w, h, p) { const E = Float32Array.from(d), V = new Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, t = E[i] < p, e = E[i] - (t ? 0 : 255); V[i] = t ? 1 : 0; for (const [a, b, k] of [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]]) if (x + a >= 0 && x + a < w && y + b < h) E[(y + b) * w + x + a] += e * k / 16; } return V; }

  /**
   * Obrázek {d: jas, w, h} → motiv. o = {karet: vzorových karetek, kraj: prázdných karetek po stranách, karta: mm na karetku, utku: útků na cm,
   *   smer: 'podel' (obraz leží podél pásu, začátek vlevo, karetka 1 nahoře) | 'napric' (konec tkaní nahoře), prah: 0–255 nebo null = sám,
   *   opacne, orez, cisti, tecky, mezera: řádků podkladu za motivem, roztah: délka × (1 = poměr stran zachovaný), maxRadku}
   * Vrací {b: řádky motivu (první útek první), sl, rd: bodů po délce a po šířce, prah, B: body obrazu tak, jak se na něj kouká, radku, mm: [délka, šířka], zkraceno, prazdny: není v něm co tkát}.
   */
  function naMotiv(O, o) {
    const podel = o.smer !== 'napric', p0 = o.prah == null ? prah(O.d) : o.prah; let I = O; if (o.orez) { const r = obsah(O, p0); I = vyrez(O, r.x, r.y, r.w, r.h); }
    const kr = Math.max(0, Math.min(o.kraj || 0, Math.floor((o.karet - 1) / 2))), S = Math.max(1, o.karet - 2 * kr), dvojice = 20 / o.utku, max = Math.max(1, Math.floor(((o.maxRadku || 600) - (o.mezera || 0) - 3) / 2));   // mm na dva řádky
    const pomer = podel ? I.w / I.h : I.h / I.w, chce = Math.max(1, Math.round(S * o.karta * pomer * (o.roztah || 1) / dvojice)), D = Math.min(max, chce);
    const M = podel ? zmensi(I, D, S) : zmensi(I, S, D), p = p0; let B = o.tecky ? teckuj(M.d, M.w, M.h, p) : Array.from(M.d, v => (v < p ? 1 : 0)); if (o.opacne) B = B.map(v => 1 - v); if (o.cisti && !o.tecky) B = vycisti(B, M.w, M.h);
    const b = [], okr = '0'.repeat(kr), nul = '0'.repeat(o.karet), rada = f => { const r = okr + [...Array(S)].map((_, i) => f(i)).join('') + okr; b.push(r, r); };
    if (podel) for (let x = 0; x < D; x++) rada(c => B[c * D + x]); else for (let y = D - 1; y >= 0; y--) rada(c => B[y * S + c]);
    const vz = b.length; for (let i = 0; i < Math.ceil((o.mezera || 0) / 2) * 2; i++) b.push(nul); while (b.length % 4) b.push(nul);
    return { b, B, sl: M.w, rd: M.h, prah: p, radku: b.length, mm: [vz / o.utku * 10, S * o.karta], zkraceno: chce > max, prazdny: !O.d.some(v => Math.abs(v - O.d[0]) > 8) || new Set(b.join('')).size < 2 };
  }
  const API = { jas, otoc, vyrez, zmensi, prah, obsah, vycisti, teckuj, naMotiv };
  if (uzel) module.exports = API; else window.KARETKY_OBRAZEK = API;
})();
