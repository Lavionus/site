/* ============================================================
   Otisky prstů – rychlé jádro filtru (WebAssembly SIMD). Dělá přesně totéž co filtruj() v jadro.js, jen několikrát rychleji;
   kde WebAssembly SIMD není, počítá stránka dál v JavaScriptu a výsledek je stejný. Načítá ho jen worker.
   Sestaveno z přiloženého zdroje:
     clang --target=wasm32 -O3 -msimd128 -nostdlib -Wl,--no-entry -Wl,--strip-all -Wl,--import-memory -Wl,--global-base=1024
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(); else koren.OTISKY_FILTR = tovarna();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const KOD = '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';
  const ZASOBNIK = 1 << 17;                      // začátek paměti patří zásobníku modulu
  let pamet = null, fce = null;
  try {
    const s = atob(KOD), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i);
    pamet = new WebAssembly.Memory({ initial: 160 }); fce = new WebAssembly.Instance(new WebAssembly.Module(u), { env: { memory: pamet } }).exports.filtruj;
  } catch (e) { fce = null; }
  /* F = { w, h, idx, lix, b: [{n, zac, k, o, us, zu}] } z pripravFiltry(); vrátí funkci (zdroj, cíl, lichá) */
  function pripoj(F) {
    if (!fce) return null; const V = F.w * F.h; let kon = ZASOBNIK; const kam = n => { const a = kon; kon = (kon + n + 15) & ~15; return a; };
    const cast = [], dej = a => { const p = kam(a.byteLength); cast.push([p, a]); return p; }, tab = new Int32Array(F.b.length * 6);
    F.b.forEach((B, i) => tab.set([B.n, dej(B.zac), dej(B.k), dej(B.o), dej(B.us), dej(B.zu)], i * 6));
    const pT = dej(tab), pI = dej(F.idx), pL = dej(F.lix), pZ = kam(4 * V), pC = kam(4 * V), pO = kam(4 * V), chybi = kon - pamet.buffer.byteLength;
    try { if (chybi > 0) pamet.grow(Math.ceil(chybi / 65536)); } catch (e) { return null; }
    const M = new Uint8Array(pamet.buffer); for (const [p, a] of cast) M.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), p);
    const buf = pamet.buffer, z = new Float32Array(buf, pZ, V), c = new Float32Array(buf, pC, V), o = new Float32Array(buf, pO, V);
    return (zdroj, cil, licha) => { if (pamet.buffer !== buf) return false; z.set(zdroj); fce(F.w, F.h, pI, pL, pT, pZ, pC, licha ? pO : 0); cil.set(c); if (licha) licha.set(o); return true; };
  }
  return { pripoj, get bezi() { return !!fce; } };
});
/* zdroj v C:

#include <wasm_simd128.h>
typedef struct { int n, zac, k, o, us, zu; } Banka;
static inline double soucet(const float *k, const float *f, const int *u, int od, int po) {
  v128_t a = wasm_f64x2_splat(0), b = a; double t = 0;
  for (int i = od; i < po; i++) {
    const float *q = f + u[2 * i]; int L = u[2 * i + 1], j = 0;
    for (; j + 4 <= L; j += 4) {
      v128_t x = wasm_v128_load(q + j), y = wasm_v128_load(k + j);
      a = wasm_f64x2_add(a, wasm_f64x2_mul(wasm_f64x2_promote_low_f32x4(x), wasm_f64x2_promote_low_f32x4(y)));
      b = wasm_f64x2_add(b, wasm_f64x2_mul(wasm_f64x2_promote_low_f32x4(wasm_i64x2_shuffle(x, x, 1, 1)), wasm_f64x2_promote_low_f32x4(wasm_i64x2_shuffle(y, y, 1, 1))));
    }
    for (; j < L; j++) t += (double)q[j] * k[j];
    k += L;
  }
  a = wasm_f64x2_add(a, b); return t + (wasm_f64x2_extract_lane(a, 0) + wasm_f64x2_extract_lane(a, 1));
}
__attribute__((export_name("filtruj"))) void filtruj(int w, int h, const unsigned char *idx, const unsigned char *lix, const Banka *b, const float *z, float *cil, float *licha) {
  for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
    int p = y * w + x, l = lix[p]; if (l == 255) { cil[p] = 0; if (licha) licha[p] = 0; continue; }
    const Banka *B = b + l; int q = idx[p], n = B->n, od = ((int *)B->zu)[q], po = ((int *)B->zu)[q + 1], t0 = ((int *)B->zac)[q]; const int *u = (int *)B->us;
    const float *k = (float *)B->k + t0, *o = (float *)B->o + t0;
    if (x < n || y < n || x + n >= w || y + n >= h) {
      double s = 0, c = 0; for (int i = od; i < po; i++) for (int j = 0; j < u[2 * i + 1]; j++, k++, o++) { int r = p + u[2 * i] + j; if (r < 0 || r >= w * h) continue; int d = r % w - x; if (d > n || d < -n) continue; s += (double)*k * z[r]; c += (double)*o * z[r]; }
      cil[p] = s; if (licha) licha[p] = c;
    } else { cil[p] = soucet(k, z + p, u, od, po); if (licha) licha[p] = soucet(o, z + p, u, od, po); }
  }
}
*/
