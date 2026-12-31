/* ============================================================
   mramorovani/pokriveni.js – živé tažení a přehrávání: hotový snímek se pokřiví týmž zobrazením,
   jaké pak spočítá přesný výsledek (jen o něco méně ostře). Prohlížeč, worker i node.
   snímek z = {Z: RGBA, w, h, x0, y0, mm, W, H, cele: snímek je celá dlaždice, pal: [[r, g, b, a]], pruhledne}
   self.MRAMOR_POKRIV
   ============================================================ */
(function (koren, tvorba) {
  if (typeof module === 'object' && module.exports) module.exports = tvorba(require('./jadro.js'));
  else koren.MRAMOR_POKRIV = tvorba(koren.MRAMOR);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  function vzorek(z, X, Y, V, o) {               // bilineárně, včetně krytí
    const { Z, w, h, mm } = z; let fx = (X - z.x0) / mm - 0.5, fy = (Y - z.y0) / mm - 0.5; if (z.cele) { fx -= w * Math.floor(fx / w); fy -= h * Math.floor(fy / h); }
    fx = fx < 0 ? 0 : fx > w - 1.001 ? w - 1.001 : fx; fy = fy < 0 ? 0 : fy > h - 1.001 ? h - 1.001 : fy;
    const ax = fx | 0, ay = fy | 0, tx = fx - ax, ty = fy - ay, a = (ay * w + ax) * 4, b = a + w * 4, k0 = (1 - tx) * (1 - ty), k1 = tx * (1 - ty), k2 = (1 - tx) * ty, k3 = tx * ty;
    V[o] = Z[a] * k0 + Z[a + 4] * k1 + Z[b] * k2 + Z[b + 4] * k3; V[o + 1] = Z[a + 1] * k0 + Z[a + 5] * k1 + Z[b + 1] * k2 + Z[b + 5] * k3; V[o + 2] = Z[a + 2] * k0 + Z[a + 6] * k1 + Z[b + 2] * k2 + Z[b + 6] * k3; V[o + 3] = Z[a + 3] * k0 + Z[a + 7] * k1 + Z[b + 3] * k2 + Z[b + 7] * k3;
  }
  const plna = (z, b, V, o) => { const q = z.pal[b] || z.pal[0]; V[o] = q[0]; V[o + 1] = q[1]; V[o + 2] = q[2]; V[o + 3] = q[3]; };

  /* celé operace na výchozí snímek, řádky od–do; ven = RGBA jen těch řádků */
  function pouzij(z, ops, od, vyska, ven) {
    const { w, x0, y0, mm } = z, B = 32, D = M.davka(w * B), sc = { ops };
    for (let r = 0; r < vyska; r += B) {
      const m = Math.min(B, vyska - r); let n = 0; for (let j = 0; j < m; j++) for (let k = 0; k < w; k++, n++) { D.X[n] = x0 + (k + 0.5) * mm; D.Y[n] = y0 + (od + r + j + 0.5) * mm; }
      M.sleduj(sc, D, n);
      for (let i = 0, o = r * w * 4; i < n; i++, o += 4) { if (D.B[i] >= 0) plna(z, D.B[i], ven, o); else if (z.pruhledne && Math.abs(D.X[i] - x0 - (i % w + 0.5) * mm) + Math.abs(D.Y[i] - y0 - (od + r + (i / w | 0) + 0.5) * mm) < 0.2 * mm) ven[o + 3] = 0; else vzorek(z, D.X[i], D.Y[i], ven, o); }
    }
    return ven;
  }

  /* jehla: tah přibývá po kouscích. Skládá se jen mapa posunů (obraz se nerozmaže) a jen v okolí hrotu. */
  function Jehla(z, ven) {
    const { w, h, x0, y0, mm } = z, n = w * h, U = new Float32Array(n), V = new Float32Array(n), B = new Int16Array(n).fill(-1);
    return {
      /* okraj = {x, y, X, Y} v mm; vrací obdélník bodů, který se změnil, nebo null */
      pridej(ops, okraj) {
        let i0 = 0, j0 = 0, i1 = w, j1 = h;
        if (!z.cele || (okraj.x > 0 && okraj.y > 0 && okraj.X < z.W && okraj.Y < z.H)) { i0 = Math.max(0, Math.floor((okraj.x - x0) / mm) - 1); j0 = Math.max(0, Math.floor((okraj.y - y0) / mm) - 1); i1 = Math.min(w, Math.ceil((okraj.X - x0) / mm) + 1); j1 = Math.min(h, Math.ceil((okraj.Y - y0) / mm) + 1); }
        const a = i1 - i0, b = j1 - j0; if (a <= 0 || b <= 0) return null; const m = a * b, D = M.davka(m), nU = new Float32Array(m), nV = new Float32Array(m), nB = new Int16Array(m); let i = 0;
        for (let j = j0; j < j1; j++) for (let k = i0; k < i1; k++, i++) { D.X[i] = x0 + (k + 0.5) * mm; D.Y[i] = y0 + (j + 0.5) * mm; }
        M.sleduj({ ops }, D, m); i = 0;
        for (let j = j0; j < j1; j++) for (let k = i0; k < i1; k++, i++) {
          const st = j * w + k; if (D.B[i] >= 0) { nB[i] = D.B[i]; continue; } const dx = D.X[i] - x0 - (k + 0.5) * mm, dy = D.Y[i] - y0 - (j + 0.5) * mm; if (Math.abs(dx) + Math.abs(dy) < 1e-9) { nU[i] = U[st]; nV[i] = V[st]; nB[i] = B[st]; continue; }
          let fx = k + dx / mm, fy = j + dy / mm; if (z.cele) { fx -= w * Math.floor(fx / w); fy -= h * Math.floor(fy / h); } fx = fx < 0 ? 0 : fx > w - 1.001 ? w - 1.001 : fx; fy = fy < 0 ? 0 : fy > h - 1.001 ? h - 1.001 : fy;
          const ax = fx | 0, ay = fy | 0, tx = fx - ax, ty = fy - ay, p = ay * w + ax, q = p + w, bl = (ty > 0.5 ? q : p) + (tx > 0.5 ? 1 : 0); nB[i] = B[bl]; if (nB[i] >= 0) continue; let u, v;
          if (B[p] >= 0 || B[p + 1] >= 0 || B[q] >= 0 || B[q + 1] >= 0) { u = U[bl]; v = V[bl]; } else { const k0 = (1 - tx) * (1 - ty), k1 = tx * (1 - ty), k2 = (1 - tx) * ty, k3 = tx * ty; u = U[p] * k0 + U[p + 1] * k1 + U[q] * k2 + U[q + 1] * k3; v = V[p] * k0 + V[p + 1] * k1 + V[q] * k2 + V[q + 1] * k3; }
          nU[i] = dx + u; nV[i] = dy + v;
        }
        i = 0; for (let j = j0; j < j1; j++) for (let k = i0; k < i1; k++, i++) { const st = j * w + k, o = 4 * st; U[st] = nU[i]; V[st] = nV[i]; B[st] = nB[i]; if (nB[i] >= 0) plna(z, nB[i], ven, o); else if (z.pruhledne && Math.abs(nU[i]) + Math.abs(nV[i]) < 0.2 * mm) ven[o + 3] = 0; else vzorek(z, x0 + (k + 0.5) * mm + nU[i], y0 + (j + 0.5) * mm + nV[i], ven, o); }
        return [i0, j0, a, b];
      },
    };
  }
  return { vzorek, pouzij, Jehla };
});
