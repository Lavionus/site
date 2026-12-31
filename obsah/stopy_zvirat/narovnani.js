/* ============================================================
   stopy_zvirat/narovnani.js – fotka zešikma: čtyři rohy známého obdélníku → měření a narovnání (bez DOM)

   homografie(Z, C)   matice 3×3, která vede body Z[0..3] na C[0..3]; null, když rohy netvoří konvexní čtyřúhelník
   zobraz(H, [x, y])  bod po zobrazení;  inverze(H)
   zRohu(R, a, b)     fotka [px] → rovina předmětu [mm], R = rohy po obvodu, R[0]–R[1] je strana a
   rozmer(R, a, b, A, B) → {mm, chyba}  chyba = součet vlivů posunu každého bodu o 1 px
   vyrez(zdroj, Hinv, o) → {data, w, h}  narovnaný obrázek; o = {x0, y0 (mm), w, h (px), mm (na pixel)}
   Platí jen v rovině předmětu: stopa i předmět musí ležet stejně vysoko.
   ============================================================ */
(function () {
  'use strict';
  /** Předměty se známými stranami v mm: [klíč, název, delší, kratší]. Karta podle ISO/IEC 7810 (ID-1), papír podle ISO 216. */
  const OBDELNIKY = [['r_karta', 'Platební karta, 4 rohy (i šikmo)', 85.6, 53.98], ['r_a4', 'Papír A4, 4 rohy (i šikmo)', 297, 210], ['r_a5', 'Papír A5, 4 rohy (i šikmo)', 210, 148], ['r_vlastni', 'Vlastní obdélník, 4 rohy', 100, 60]];
  function resSoustavu(M) {   // Gaussova eliminace s výběrem řádku, M = n × (n + 1)
    const n = M.length;
    for (let i = 0; i < n; i++) {
      let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
      if (Math.abs(M[p][i]) < 1e-12) return null; [M[i], M[p]] = [M[p], M[i]];
      for (let j = 0; j < n; j++) if (j !== i) { const k = M[j][i] / M[i][i]; if (k) for (let q = i; q <= n; q++) M[j][q] -= k * M[i][q]; }
    }
    return M.map((r, i) => r[n] / r[i]);
  }
  /** Smysl obíhání +1 / −1, nebo 0, když čtyřúhelník není konvexní (zkřížené nebo zvrácené rohy). */
  function konvexni(R) {
    let z = 0; for (let i = 0; i < 4; i++) { const a = R[i], b = R[(i + 1) % 4], c = R[(i + 2) % 4], s = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), d = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]); if (Math.abs(s) < 0.02 * d || !d) return 0; const q = Math.sign(s); if (z && q !== z) return 0; z = q; }
    return z;
  }
  function homografie(Z, C) {
    if (!konvexni(Z) || !konvexni(C)) return null;
    // posun a měřítko kvůli přesnosti
    const norma = B => { const x = B.reduce((a, p) => a + p[0], 0) / 4, y = B.reduce((a, p) => a + p[1], 0) / 4, k = 1 / (B.reduce((a, p) => a + Math.hypot(p[0] - x, p[1] - y), 0) / 4 || 1); return { x, y, k, B: B.map(p => [(p[0] - x) * k, (p[1] - y) * k]) }; };
    const a = norma(Z), c = norma(C), M = [];
    for (let i = 0; i < 4; i++) { const [x, y] = a.B[i], [u, v] = c.B[i]; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); }
    const h = resSoustavu(M); if (!h) return null;
    const A = [a.k, 0, -a.x * a.k, 0, a.k, -a.y * a.k, 0, 0, 1], Ci = [1 / c.k, 0, c.x, 0, 1 / c.k, c.y, 0, 0, 1];
    return nasob(nasob(Ci, [...h, 1]), A);
  }
  const nasob = (A, B) => { const V = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) V.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]); return V; };
  const zobraz = (H, [x, y]) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
  const vaha = (H, [x, y]) => H[6] * x + H[7] * y + H[8];
  function inverze(H) {
    const [a, b, c, d, e, f, g, h, i] = H, D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g); if (!D) return null;
    return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d].map(x => x / D);
  }
  const rohyMm = (a, b, z) => z > 0 ? [[0, 0], [a, 0], [a, b], [0, b]] : [[0, 0], [a, 0], [a, -b], [0, -b]];   // body obcházené proti směru: rovina se nezrcadlí
  const zRohu = (R, a, b) => { const z = konvexni(R); return z ? homografie(R, rohyMm(a, b, z)) : null; };
  function rozmer(R, a, b, A, B) {
    const mer = (R2, P, Q) => { const H = zRohu(R2, a, b); if (!H) return NaN; const s = Math.sign(vaha(H, R2[0])); if (Math.sign(vaha(H, P)) !== s || Math.sign(vaha(H, Q)) !== s) return NaN; const p = zobraz(H, P), q = zobraz(H, Q); return Math.hypot(p[0] - q[0], p[1] - q[1]); };   // bod za obzorem roviny měřit nejde
    const mm = mer(R, A, B); if (!isFinite(mm)) return null; let c = 0;
    const B0 = R.concat([A, B]);
    for (let i = 0; i < 6; i++) for (const o of [0, 1]) { const X = B0.map(p => p.slice()); X[i][o] += 1; const d = mer(X.slice(0, 4), X[4], X[5]) - mm; c += isFinite(d) ? d * d : mm * mm; }
    return { mm, chyba: Math.sqrt(c) };
  }
  /** Okno v mm kolem bodů (px na fotce) s okrajem; nejvýš 6× strana předmětu, aby se nekreslil obzor. */
  function okno(H, body, a, b, okraj = 0.25, max = 1600) {
    const s = Math.sign(vaha(H, body[0])), M = body.filter(p => Math.sign(vaha(H, p)) === s).map(p => zobraz(H, p)), m = Math.max(a, b) * 6; let x0 = Math.min(...M.map(p => p[0])), x1 = Math.max(...M.map(p => p[0])), y0 = Math.min(...M.map(p => p[1])), y1 = Math.max(...M.map(p => p[1]));
    const o = Math.max(x1 - x0, y1 - y0) * okraj; x0 = Math.max(-m, x0 - o); y0 = Math.max(-m, y0 - o); x1 = Math.min(m, x1 + o); y1 = Math.min(m, y1 + o);
    const mm = Math.max(x1 - x0, y1 - y0) / max; return { x0, y0, mm, w: Math.max(2, Math.round((x1 - x0) / mm)), h: Math.max(2, Math.round((y1 - y0) / mm)) };
  }
  function vyrez(z, Hinv, o) {
    const V = new Uint8ClampedArray(o.w * o.h * 4), S = z.data, W = z.w, H = z.h, s = Math.sign(vaha(Hinv, [o.x0 + o.w * o.mm / 2, o.y0 + o.h * o.mm / 2]));
    let k = 0;
    for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++, k += 4) {
      const X = o.x0 + (i + 0.5) * o.mm, Y = o.y0 + (j + 0.5) * o.mm, w = Hinv[6] * X + Hinv[7] * Y + Hinv[8]; V[k] = V[k + 1] = V[k + 2] = 120; V[k + 3] = 255; if (Math.sign(w) !== s) continue;
      const x = (Hinv[0] * X + Hinv[1] * Y + Hinv[2]) / w - 0.5, y = (Hinv[3] * X + Hinv[4] * Y + Hinv[5]) / w - 0.5; if (!(x > -1 && y > -1 && x < W && y < H)) continue;
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, x0 = Math.max(0, xi), y0 = Math.max(0, yi), x1 = Math.min(W - 1, xi + 1), y1 = Math.min(H - 1, yi + 1), a = (y0 * W + x0) * 4, b = (y0 * W + x1) * 4, c = (y1 * W + x0) * 4, d = (y1 * W + x1) * 4;
      for (let q = 0; q < 3; q++) V[k + q] = (S[a + q] * (1 - fx) + S[b + q] * fx) * (1 - fy) + (S[c + q] * (1 - fx) + S[d + q] * fx) * fy;
    }
    return { data: V, w: o.w, h: o.h };
  }
  const API = { OBDELNIKY, konvexni, homografie, zobraz, inverze, zRohu, rohyMm, rozmer, okno, vyrez };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.STOPY_NAROVNANI = API;
})();
