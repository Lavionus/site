/* ============================================================
   Reproboxy na míru – co s basem udělá čelo bedny a místnost (bez DOM, běží i v node).

   ohyb(g)      – hrany čela: zdroj v desce, na obvodu druhotné obrácené zdroje, dohromady −1/2 (Vanderkooy; stejný princip
                  má program The Edge). 0 dB = nekonečná stěna (poloprostor), dole −6 dB (volný prostor). Směr: přímo před bednou, z dálky.
   mistnost(M)  – kvádr s pevnými stěnami a tlumením podle doby dozvuku, součet vlastních kmitů (Kuttruff).
   Obojí je přibližné: neznají hloubku bedny, nábytek, dveře ani netěsnosti.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, R = uzel ? require('./jadro.js') : window.REPRO, PI = Math.PI;

  /* ============================================================ ohyb na hranách čela ============================================================ */
  /** g = {W, H (mm), x, y (střed měniče na čele, mm od levého dolního rohu), r (poloměr membrány, mm)} → funkce f → komplexní činitel vůči poloprostoru. */
  function ohyb(g, vz = R.vzduch()) {
    const body = [[0, 0, 1 / 3]], n = 6, L = [];                                   // píst nahrazují 1 + 6 bodů (stejná váha na plochu přibližně)
    for (let i = 0; i < n; i++) body.push([g.r * 0.72 * Math.cos(2 * PI * i / n), g.r * 0.72 * Math.sin(2 * PI * i / n), 1 / 9]);
    const uvnitr = body.filter((b) => { const x = g.x + b[0], y = g.y + b[1]; return x > 1 && x < g.W - 1 && y > 1 && y < g.H - 1; }), s = uvnitr.reduce((a, b) => a + b[2], 0) || 1;
    for (const b of uvnitr) for (let i = 0; i < 96; i++) {                          // vzdálenost k obvodu po stejných úhlech
      const u = 2 * PI * (i + 0.5) / 96, c = Math.cos(u), q = Math.sin(u), x = g.x + b[0], y = g.y + b[1], d = Math.min(c > 0 ? (g.W - x) / c : c < 0 ? -x / c : Infinity, q > 0 ? (g.H - y) / q : q < 0 ? -y / q : Infinity);
      L.push([d / 1000, b[2] / s / 96 / 2]);
    }
    return (f) => { const k = 2 * PI * f / vz.c; let a = 1, b = 0; for (const [d, w] of L) { a -= w * Math.cos(k * d); b += w * Math.sin(k * d); } return [a, b]; };
  }
  /** Kmitočet poloviny schodu: první průchod −3,01 dB odspodu. */
  function stredSchodu(K) { let p = 10; for (let f = 10; f < 5000; f *= 1.02) { if (R.db(R.K.abs(K(f))) >= -3.0103) return R.pulit((x) => R.db(R.K.abs(K(x))) + 3.0103, p, f, 40); p = f; } return NaN; }
  /** Vyrovnání schodu: police, která basy zvedne o `kolik` dB; vrátí nastavení ekvalizéru. */
  const vyrovnaniSchodu = (f, kolik = 4) => ({ typ: 'nizke', f: Math.round(f), g: kolik, q: 0.5 });

  /* ============================================================ místnost ============================================================ */
  /**
   * M = {d, s, v (m: délka, šířka, výška), t60 (s), z: [x, y, z] poloha bedny, p: [x, y, z] posluchač}.
   * Vrací f → komplexní poměr tlaku v místě posluchače k tlaku v 1 m od bedny do poloprostoru (při stejném pohybu membrány).
   */
  function mistnost(M, vz = R.vzduch(), fmax = 300) {
    const { d, s, v } = M, V = d * s * v, del = 3 * Math.log(10) / M.t60, wmax = 2 * PI * Math.max(700, fmax * 3), osa = (L, a, b) => { const o = []; for (let n = 0; n * PI * vz.c / L <= wmax; n++) o.push([Math.pow(n * PI * vz.c / L, 2), Math.cos(n * PI * a / L) * Math.cos(n * PI * b / L) * (n ? 2 : 1)]); return o; };
    const X = osa(d, M.z[0], M.p[0]), Y = osa(s, M.z[1], M.p[1]), Z = osa(v, M.z[2], M.p[2]), K = [], w2 = wmax * wmax;
    for (const [a, p] of X) for (const [b, q] of Y) { const ab = a + b, pq = p * q; if (ab > w2 || !pq) continue; for (const [c, r] of Z) { if (ab + c > w2) break; if (r) K.push(ab + c, pq * r); } }
    // p = jωρU·c²/V · Σ ψψ/(ωn² − (ω − jδ)²); vůči jωρU/(2π)
    return (f) => { const w = 2 * PI * f, re0 = del * del - w * w, im = 2 * w * del; let a = 0, b = 0; for (let i = 0; i < K.length; i += 2) { const re = K[i] + re0, q = K[i + 1] / (re * re + im * im); a += q * re; b -= q * im; } const k = 2 * PI * vz.c * vz.c / V; return [a * k, b * k]; };
  }
  /** Vlastní kmitočty místnosti do fmax. */
  const vlastni = (M, fmax, vz = R.vzduch()) => R.stojateVlny(M.d * 1000, M.s * 1000, M.v * 1000, fmax, vz);
  /** Schroederův kmitočet: pod ním rozhodují jednotlivé stojaté vlny. */
  const schroeder = (M) => 2000 * Math.sqrt(M.t60 / (M.d * M.s * M.v));
  /** Známka vyrovnanosti: směrodatná odchylka hladiny v dB mezi f0 a f1 po vyhlazení na třetinu oktávy. */
  function nerovnost(H, f0 = 30, f1 = 200, spl = null) {
    const F = R.rada(f0, f1, 60), a = F.map((f) => 2 * Math.log10(R.K.abs(H(f)))), kr = 1 / 6 / (Math.log2(f1 / f0) / 59), n = Math.round(kr);
    const h = F.map((f, i) => { let s = 0, k = 0; for (let j = Math.max(0, i - n); j <= Math.min(59, i + n); j++) { s += Math.pow(10, a[j]); k++; } return 10 * Math.log10(s / k) + (spl ? spl(f) : 0); });
    const pr = h.reduce((x, y) => x + y, 0) / h.length; return { odch: Math.sqrt(h.reduce((x, y) => x + (y - pr) * (y - pr), 0) / h.length), prumer: pr };
  }
  /** Zkusí polohy bedny podél přední stěny (x malé) a vrátí je od nejvyrovnanější. kd = 'bedna' | 'posluchac'. */
  function najdiMisto(M, kd = 'bedna', vz = R.vzduch(), spl = null) {
    const o = [], m = 0.3; if (kd === 'bedna') { const x0 = Math.min(M.z[0], M.d / 2); for (const x of [x0, x0 + 0.2, x0 + 0.4, x0 + 0.7]) for (let y = m, kr = Math.max(0.2, M.s / 30); y <= M.s - m + 1e-9; y += kr) o.push({ z: [x, y, M.z[2]], p: M.p }); }
    else { const kr = Math.max(0.2, Math.sqrt(M.d * M.s / 160)); for (let x = Math.max(M.z[0] + 1, M.d * 0.3); x <= M.d - m + 1e-9; x += kr) for (let y = m; y <= M.s - m + 1e-9; y += kr) o.push({ z: M.z, p: [x, y, M.p[2]] }); }
    return o.filter((q) => q.z[0] <= M.d - m && Math.hypot(q.z[0] - q.p[0], q.z[1] - q.p[1]) >= 1).map((q) => Object.assign(q, nerovnost(mistnost(Object.assign({}, M, q), vz, 200), 30, 200, spl))).sort((a, b) => a.odch - b.odch);
  }

  const API = { ohyb, stredSchodu, vyrovnaniSchodu, mistnost, vlastni, schroeder, nerovnost, najdiMisto };
  if (uzel) module.exports = API; else window.REPRO_PROSTOR = API;
})();
