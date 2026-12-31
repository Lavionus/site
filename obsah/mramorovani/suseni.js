/* ============================================================
   mramorovani/suseni.js – z hladiny na papír: barvy, přísady, zrno a otisk
   Výstup je jen funkcí místa na papíře v mm, takže náhled i tisk 600 DPI jsou týž obraz.
   Prohlížeč i worker: self.MRAMOR_SUSENI, node: module.exports.
   ============================================================ */
(function (koren, tvorba) {
  if (typeof module === 'object' && module.exports) module.exports = tvorba(require('./jadro.js'), require('./maska.js'));
  else koren.MRAMOR_SUSENI = tvorba(koren.MRAMOR, koren.MRAMOR_MASKA);
})(typeof self !== 'undefined' ? self : this, function (M, MA) {
  'use strict';
  const { TAU, has, nahoda } = M;
  const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const hladce = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

  /* ---------- zrno papíru: dlaždice 512 bodů po 0,1 mm (51,2 mm) s pyramidou zmenšenin ---------- */
  const ZN = 512, ZMM = 0.1, ZPER = ZN * ZMM;
  let zrna = null;
  function pyramida(zakl) {
    const u = [zakl]; let n = ZN;
    while (n > 8) { const a = u[u.length - 1], m = n / 2, b = new Float32Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) b[y * m + x] = (a[2 * y * n + 2 * x] + a[2 * y * n + 2 * x + 1] + a[(2 * y + 1) * n + 2 * x] + a[(2 * y + 1) * n + 2 * x + 1]) / 4; u.push(b); n = m; }
    return u;
  }
  function udelejZrna() {
    if (zrna) return zrna;
    const n = nahoda(20261230), pole = (vahy, prot) => {
      const v = new Float32Array(ZN * ZN);
      vahy.forEach(([krok, w]) => {              // oktáva hladkého šumu s mřížkou krok (bodů), periodická
        const g = ZN / krok, gy = Math.max(1, Math.round(g * prot)), R = new Float32Array(g * gy); for (let i = 0; i < R.length; i++) R[i] = n() - 0.5;
        for (let y = 0; y < ZN; y++) { const fy = y / ZN * gy, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), a = (y0 % gy) * g, b = ((y0 + 1) % gy) * g;
          for (let x = 0; x < ZN; x++) { const fx = x / krok, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % g; v[y * ZN + x] += w * ((R[a + x0] * (1 - sx) + R[a + x1] * sx) * (1 - sy) + (R[b + x0] * (1 - sx) + R[b + x1] * sx) * sy); } }
      });
      return v;
    };
    zrna = { jemne: pyramida(pole([[1, 0.55], [2, 0.5], [4, 0.45], [8, 0.3], [16, 0.15]], 1)), vlakno: pyramida(pole([[4, 0.4], [16, 0.4], [32, 0.5], [128, 0.8]], 1)), okrajX: pyramida(pole([[4, 0.35], [8, 0.8], [32, 1.2]], 1)), okrajY: pyramida(pole([[4, 0.35], [8, 0.8], [32, 1.2]], 1)) };
    return zrna;
  }
  function cteni(pyr, mm) {                      // čtečka pro danou hustotu vzorků (mm mezi vzorky)
    const l = Math.max(0, Math.log2(Math.max(1e-6, mm / ZMM))), i = Math.min(pyr.length - 1, Math.floor(l)), i2 = Math.min(pyr.length - 1, i + 1), t = l - Math.floor(l);
    const jedna = u => { const a = pyr[u], n = ZN >> u, kr = 1 / (ZMM * (1 << u)), pos = 0.5; return (x, y) => { let fx = x * kr - pos, fy = y * kr - pos; const x0 = Math.floor(fx), y0 = Math.floor(fy); fx -= x0; fy -= y0; const m = n - 1, X0 = x0 & m, X1 = (x0 + 1) & m, Y0 = (y0 & m) * n, Y1 = ((y0 + 1) & m) * n; return (a[Y0 + X0] * (1 - fx) + a[Y0 + X1] * fx) * (1 - fy) + (a[Y1 + X0] * (1 - fx) + a[Y1 + X1] * fx) * fy; }; };
    const A = jedna(i); if (t < 0.02 || i2 === i) return A; const B = jedna(i2); return (x, y) => A(x, y) * (1 - t) + B(x, y) * t;
  }

  /* dírky rozptýlené v kapce (terpentýn): kolik papíru prosvítá v místě x, y (mm uvnitř kapky) */
  function krajka(x, y, id, vel) {
    let kryto = 0;
    for (let o = 0; o < 2; o++) {
      const b = vel * (o ? 0.52 : 1.25), cx = Math.floor(x / b), cy = Math.floor(y / b);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const u = cx + i, v = cy + j, r = has(u, v, id + o * 977 + 5) ; if (r > (o ? 0.93 : 0.8)) continue;
        const dx = x - (u + 1.1 * has(u, v, id + o * 977)) * b, dy = y - (v + 1.1 * has(u, v, id + o * 977 + 1)) * b, rr = b * (o ? 0.16 + 0.34 * r : 0.14 + 0.40 * r);
        const d = Math.sqrt(dx * dx + dy * dy); if (d < rr) kryto = Math.max(kryto, hladce(rr, rr * 0.72, d));
      }
    }
    return kryto;
  }

  const syt0 = q => q.sytost;
  function priprav(sc) {
    const papir = rgb(sc.papir.barva);
    const b = sc.paleta.map(p => { const c = rgb(p.barva || sc.papir.barva), l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], lp = 0.3 * papir[0] + 0.59 * papir[1] + 0.11 * papir[2]; return { c, druh: p.prisada, sytost: Math.min(1, Math.max(0, (lp - l) / 170)) }; });
    /* inkoust na obtažený okraj: barva palety s největším kontrastem k papíru, a když žádná nestačí, tmavý nebo světlý inkoust */
    const jas = c => 0.2126 * (c[0] / 255) ** 2.2 + 0.7152 * (c[1] / 255) ** 2.2 + 0.0722 * (c[2] / 255) ** 2.2, kon = c => { const x = jas(c), y = jas(papir); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    let c = null; for (const q of b) if (q.druh !== 'cira' && (!c || kon(q.c) > kon(c))) c = q.c; if (!c || kon(c) < 7) c = jas(papir) > 0.18 ? [42, 33, 26] : [250, 244, 228];
    b.push({ c, druh: 'pero', sytost: 0.6 }); return { papir, b, pero: b.length - 1 };
  }

  /* o = {x0, y0, mm (na bod), mmy (jen když se svisle liší – dlaždice), w, h, ss, rezim}; ven = RGBA
     rezim: bez udání celý papír · 'hladina' jen barvy horní vrstvy (průhledné, bez zrna a masky) · 'pod' papír bez horní vrstvy
     · 'maska' alfa = kde horní vrstva nechytí · 'pero' jen obtažený okraj · 'bezMasky' celý papír, jako by horní vrstva masku neměla */
  function vykresli(sc, o, ven) {
    if (o.rezim === 'hladina' || o.rezim === 'maska' || o.rezim === 'pero') return vykresliDil(sc, o, ven);
    const vrstvy = []; for (let v = o.rezim === 'pod' ? sc.pod || Object.assign({}, sc, { ops: [], maska: null, papir: Object.assign({}, sc.papir, { prenos: 'zadny' }) }) : sc; v; v = v.pod) vrstvy.unshift(v);
    const masky = vrstvy.map(v => (o.rezim === 'bezMasky' && v === sc ? null : maskaSceny(v)));
    const { x0, y0, mm, w, h } = o, mmy = o.mmy || mm, ss = o.ss || 1, krokmm = mm / ss, Z = udelejZrna(), P = priprav(sc), zr = sc.papir.zrno;
    // v dlaždici se perioda zrna srovná na celé dílky, aby navazovalo
    const mx = sc.dlazdice ? Math.max(1, Math.round(sc.W / ZPER)) * ZPER / sc.W : 1, my = sc.dlazdice ? Math.max(1, Math.round(sc.H / ZPER)) * ZPER / sc.H : 1;
    const jemne = cteni(Z.jemne, krokmm), vlakno = cteni(Z.vlakno, krokmm), okX = cteni(Z.okrajX, krokmm), okY = cteni(Z.okrajY, krokmm);
    const BL = Math.max(8, Math.floor(64 / ss)), D = M.davka(BL * BL * ss * ss), T = [0, 0, 0];
    const otisky = vrstvy.map(v => (v.papir.prenos !== 'zadny' ? udelejOtisk(v) : null)), vic = vrstvy.length > 1, UR = vic ? new Float64Array(D.X.length * 3) : null;
    const okraj = 0.03 + 0.09 * zr, R = new Float32Array(BL * BL * 3), VX = D.X, VY = D.Y;
    const MX = new Float64Array(VX.length), MY = new Float64Array(VX.length), SV = new Float32Array(VX.length);
    const [pr0, pg0, pb0] = P.papir;
    for (let by = 0; by < h; by += BL) for (let bx = 0; bx < w; bx += BL) {
      const bw = Math.min(BL, w - bx), bh = Math.min(BL, h - by), nx = bw * ss, ny = bh * ss;
      R.fill(0, 0, bw * bh * 3);
      for (let vr = 0; vr < vrstvy.length; vr++) {
      const sv = vrstvy[vr], otisk = otisky[vr], maska = masky[vr], horni = vr > 0, posledni = vr === vrstvy.length - 1, zakl = horni ? 0 : 1, kryje = horni ? sv.kryti : 1; let n = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) {
        const x = x0 + (bx + (i + 0.5) / ss) * mm, y = y0 + (by + (j + 0.5) / ss) * mmy; MX[n] = x; MY[n] = y;
        let px = x + okraj * okX(x * mx, y * my), py = y + okraj * okY(x * mx, y * my); SV[n] = 0;
        if (otisk) { otisk(x, y, T); px += T[0]; py += T[1]; SV[n] = T[2]; }
        VX[n] = px; VY[n] = py;
      }
      M.sleduj(sv, D, n);
      if (maska) for (let k = 0; k < n; k++) if (maska(MX[k] + okraj * okX(MX[k] * mx, MY[k] * my), MY[k] + okraj * okY(MX[k] * mx, MY[k] * my))) { D.B[k] = -1; if (horni) SV[k] = 0; }
      if (maska && maska.pero) for (let k = 0; k < n; k++) if (maska.pero(MX[k] + okraj * okX(MX[k] * mx, MY[k] * my), MY[k] + okraj * okY(MX[k] * mx, MY[k] * my))) { D.B[k] = P.pero; D.U[k] = D.V[k] = 0; D.Q[k] = 1000; SV[k] = 0; }
      for (let k = 0; k < n; k++) {
        const x = MX[k] * mx, y = MY[k] * my, g = jemne(x, y), v = vlakno(x, y), bi = D.B[k];
        const p0 = horni ? UR[3 * k] : pr0, p1 = horni ? UR[3 * k + 1] : pg0, p2 = horni ? UR[3 * k + 2] : pb0;       // co je pod barvou
        let r = p0, gg = p1, bb = p2, syt = 0;
        if (bi >= 0) {
          const q = P.b[bi], U = D.U[k], V = D.V[k], q2 = Math.sqrt(U * U + V * V), pol = D.Q[k];
          let c = q.c, kryti = 1, f = 1;
          if (q.druh === 'cira') kryti = 0;
          else if (q.druh === 'terpentyn') {
            const lem = hladce(1, 1 - Math.min(0.35, 0.5 / pol), q2);
            kryti = 1 - 0.93 * krajka(U * pol, V * pol, D.I[k], 0.9) * hladce(0.15, 0.7, lem);
          } else if (q.druh === 'olej') {        // světlý lem, k středu tmavne
            const e = 1 - q2, lem = Math.min(0.32, 0.9 / pol + 0.05);
            f = 0.62 + 0.5 * hladce(0.05, 1, q2); const svet = hladce(0, lem * 0.5, e) * hladce(lem * 1.7, lem * 0.7, e);
            kryti = 1 - 0.52 * svet - 0.10 * hladce(0.45, 0.85, q2); if (e < lem * 0.28) f *= 0.8;
          } else if (q.druh === 'louh') {        // tygří oko: tmavý střed a paprsky
            const u = Math.atan2(V, U), id = D.I[k], nn = 34, a = (u / TAU + 0.5) * nn, ai = Math.floor(a), ta = a - ai, sm = ta * ta * (3 - 2 * ta);
            const pap = has(ai % nn, 1, id) * (1 - sm) + has((ai + 1) % nn, 1, id) * sm, jadro = 0.20 + 0.07 * has(3, 7, id) + 0.05 * (pap - 0.5);
            const oko = hladce(jadro + 0.05, jadro - 0.03, q2), zare = hladce(jadro, jadro + 0.10, q2) * hladce(1.0, 0.35, q2);
            f = 1; kryti = 1 - zare * (0.30 + 0.45 * pap) * (1 - oko); if (oko > 0) f = 1 - 0.62 * oko; if (q2 > 0.9) f *= 0.86;
          } else { const e = (1 - q2) * pol; if (e < 0.5) f = 1 - 0.05 * syt0(q) * (1 - e / 0.5); }    // barva se u okraje kapky nahrne
          if (horni && q.druh !== 'pero') kryti *= kryje;
          syt = q.sytost * kryti;
          r += (c[0] * f - r) * kryti; gg += (c[1] * f - gg) * kryti; bb += (c[2] * f - bb) * kryti;
        }
        // nános barvy: v prohlubních papíru silnější, na hřebenech vláken odřený
        const nan = Math.exp(-(g * 0.8 + v * 0.18) * zr * (0.10 * zakl + 1.05 * syt));
        r *= nan; gg *= nan; bb *= nan;
        const od = g * 1.25 + v * 0.3 - 0.52; if (od > 0 && syt > 0) { const z = Math.min(0.55, od * 1.9 * zr); r += (p0 - r) * z; gg += (p1 - gg) * z; bb += (p2 - bb) * z; }
        const s = SV[k];
        if (s > 0) { const z = s * (0.10 * zakl + 0.55 * syt); r += (p0 - r) * z; gg += (p1 - gg) * z; bb += (p2 - bb) * z; } else if (s < 0) { const z = 1 + s * (0.06 * zakl + 0.42 * syt); r *= z; gg *= z; bb *= z; }
        if (!posledni) { UR[3 * k] = r; UR[3 * k + 1] = gg; UR[3 * k + 2] = bb; continue; }
        const c3 = ((((k / nx) | 0) / ss | 0) * bw + ((k % nx) / ss | 0)) * 3;
        R[c3] += r < 0 ? 0 : r > 255 ? 255 : r; R[c3 + 1] += gg < 0 ? 0 : gg > 255 ? 255 : gg; R[c3 + 2] += bb < 0 ? 0 : bb > 255 ? 255 : bb;
      }
      }
      const d = 1 / (ss * ss);
      for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) { const a = (j * bw + i) * 3, q = ((by + j) * w + bx + i) * 4; ven[q] = R[a] * d + 0.5; ven[q + 1] = R[a + 1] * d + 0.5; ven[q + 2] = R[a + 2] * d + 0.5; ven[q + 3] = 255; }
    }
    return ven;
  }

  const maskaSceny = v => (v.maska ? v._maska || (v._maska = MA.sestav(v.maska, v.W, v.H, v.dlazdice)) : null);
  /* díly pro živé tažení a přehrávání: holá hladina horní vrstvy, nebo krytí masky */
  function vykresliDil(sc, o, ven) {
    const { x0, y0, mm, w, h } = o, mmy = o.mmy || mm, ss = o.ss || 1, D = M.davka(w * ss * ss), P = priprav(sc), n = w * ss * ss, pero = o.rezim === 'pero', maska = o.rezim === 'maska' ? maskaSceny(sc) : pero ? (maskaSceny(sc) || {}).pero : null, kr = sc.pod ? sc.kryti : 1, A = new Float32Array(w * 4);
    if (o.rezim !== 'hladina' && !maska) { ven.fill(0); return ven; }
    for (let j = 0; j < h; j++) {
      for (let a = 0, k = 0; a < ss; a++) for (let i = 0; i < w * ss; i++, k++) { D.X[k] = x0 + (i + 0.5) / ss * mm; D.Y[k] = y0 + (j + (a + 0.5) / ss) * mmy; }
      A.fill(0);
      if (maska) { for (let k = 0; k < n; k++) if (maska(D.X[k], D.Y[k])) { const q = ((k % (w * ss)) / ss | 0) * 4, c = pero ? P.b[P.pero].c : P.papir; A[q] += c[0]; A[q + 1] += c[1]; A[q + 2] += c[2]; A[q + 3]++; } }
      else { M.sleduj(sc, D, n); for (let k = 0; k < n; k++) { const bi = D.B[k]; if (bi < 0 || P.b[bi].druh === 'cira') continue; const c = P.b[bi].c, q = ((k % (w * ss)) / ss | 0) * 4; A[q] += c[0]; A[q + 1] += c[1]; A[q + 2] += c[2]; A[q + 3]++; } }
      for (let i = 0; i < w; i++) { const q = (j * w + i) * 4, a = A[4 * i + 3]; if (!a) { ven[q] = P.papir[0]; ven[q + 1] = P.papir[1]; ven[q + 2] = P.papir[2]; ven[q + 3] = 0; continue; } ven[q] = A[4 * i] / a + 0.5; ven[q + 1] = A[4 * i + 1] / a + 0.5; ven[q + 2] = A[4 * i + 2] / a + 0.5; ven[q + 3] = 255 * (maska ? 1 : kr) * a / (ss * ss) + 0.5; }
    }
    return ven;
  }

  /* otisk: papír se při pokládání posouvá sem a tam → stíny (španělská vlna), u moaré prohnuté */
  function udelejOtisk(sc) {
    const p = sc.papir, dl = sc.dlazdice, W = sc.W, H = sc.H, n = nahoda(M.zamichej(sc.seed, 77)); let c = Math.cos(p.uhel * Math.PI / 180), s = Math.sin(p.uhel * Math.PI / 180), kx = c / p.krok, ky = s / p.krok;
    const per = (d, l) => (dl ? d / Math.max(1, Math.round(d / l)) : l);
    if (dl) { kx = Math.round(kx * W) / W; ky = Math.round(ky * H) / H; if (!kx && !ky) kx = 1 / W; const d = Math.hypot(kx, ky); c = kx / d; s = ky / d; }
    const w = []; for (let i = 0; i < 3; i++) w.push(TAU / per(H, 150 / (i + 1) * (0.7 + 0.6 * n())), n() * TAU, TAU / per(W, 170 / (i + 1) * (0.7 + 0.6 * n())), n() * TAU);
    const moare = p.prenos === 'moare', a = moare ? 0.95 : 0.16, sila = p.sila;
    return (x, y, T) => {
      let f = kx * x + ky * y; for (let i = 0; i < 3; i++) f += a / (i + 1) * (Math.sin(w[4 * i] * y + w[4 * i + 1]) + Math.sin(w[4 * i + 2] * x + w[4 * i + 3])) * (moare ? 1.25 : 1);
      const q = f - Math.floor(f);                              // zub: pozvolna tmavne, pak ostrá světlá hrana
      const t = q < 0.78 ? 0.62 - 1.45 * hladce(0, 0.78, q) : -0.83 + 1.45 * hladce(0.78, 1, q);
      T[2] = t * sila * 0.95; const pos = t * sila * 0.55; T[0] = c * pos; T[1] = s * pos;
    };
  }

  return { rgb, vykresli, krajka, ZPER, udelejZrna };
});
