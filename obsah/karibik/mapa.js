/* ============================================================
   KARIBIK_MAPA – kreslení mapy Tajemství Karibiku: terén po dlaždicích
   v rozlišení displeje, živá hladina, mraky místo mlhy a stará mapa k uložení.
   Všechno se počítá kódem; „políčko" = 1 herní políčko, „res" = kolik bodů displeje zabírá.
   ============================================================ */
(function () {
'use strict';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const hl = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const platno = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const nahoda = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- společné textury (opakují se bez švu, 512 bodů) ---------- */
const N = 512, NM = N - 1;
let sum = null, lesJas = null, lesTon = null;
function pripravTextury() {
  if (sum) return;
  sum = new Float32Array(N * N);
  const r = nahoda(4711); let vaha = 1, soucet = 0;
  for (let b = 8; b <= 128; b *= 2) {          // hodnotový šum v pěti oktávách
    const m = new Float32Array(b * b); for (let i = 0; i < m.length; i++) m[i] = r();
    const k = b / N; soucet += vaha;
    for (let y = 0; y < N; y++) { const fy = y * k, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty), a = iy * b, d = ((iy + 1) % b) * b;
      for (let x = 0; x < N; x++) { const fx = x * k, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), j = (ix + 1) % b; sum[y * N + x] += vaha * lerp(lerp(m[a + ix], m[a + j], sx), lerp(m[d + ix], m[d + j], sx), sy); } }
    vaha *= 0.55;
  }
  for (let i = 0; i < sum.length; i++) sum[i] = clamp((sum[i] / soucet - 0.5) * 1.5 + 0.5, 0, 1);
  // koruny stromů shora: kupole vedle sebe, vyšší zakrývá nižší
  lesJas = new Float32Array(N * N); lesTon = new Float32Array(N * N); const z = new Float32Array(N * N).fill(-1), q = nahoda(99);
  for (let i = 0; i < 1500; i++) {
    const cx = q() * N, cy = q() * N, R = 6 + q() * 7.5, vys = q() * 6, ton = q(), f = q() * 6;
    for (let dy = -Math.ceil(R); dy <= R; dy++) for (let dx = -Math.ceil(R); dx <= R; dx++) {
      const a = Math.atan2(dy, dx), Rk = R * (0.86 + 0.14 * Math.sin(a * 5 + f)), u = Math.hypot(dx, dy) / Rk; if (u >= 1) continue;
      const v = vys + Math.sqrt(1 - u * u) * R, o = ((Math.round(cy + dy) & NM) * N) + (Math.round(cx + dx) & NM); if (v <= z[o]) continue;
      z[o] = v; lesTon[o] = ton; lesJas[o] = clamp(0.52 - (dx + dy) / Rk * 0.36 - u * u * u * 0.34 + (q() - 0.5) * 0.16, 0, 1);
    }
  }
  for (let i = 0; i < z.length; i++) if (z[i] < 0) lesJas[i] = 0.08;
}
function sm(x, y) {
  const fx = Math.floor(x), fy = Math.floor(y), tx = x - fx, ty = y - fy, x0 = fx & NM, x1 = (fx + 1) & NM, y0 = (fy & NM) * N, y1 = ((fy + 1) & NM) * N;
  return (sum[y0 + x0] * (1 - tx) + sum[y0 + x1] * tx) * (1 - ty) + (sum[y1 + x0] * (1 - tx) + sum[y1 + x1] * tx) * ty;
}

/* ---------- hladina: 20 snímků smyčky, kterou se dá vydláždit moře ---------- */
const VT = 320, VS = 20; let vlnySn = null;
function pripravVlny() {
  if (vlnySn) return; vlnySn = [];
  const M = 1024, tab = new Float32Array(M), r = nahoda(12); for (let i = 0; i < M; i++) tab[i] = Math.sin(i / M * Math.PI * 2);
  const s = []; for (let i = 0; i < 15; i++) { const f = 3 + i * 0.9, a = 0.5 + (r() - 0.5) * 2.3; s.push({ kx: Math.round(Math.cos(a) * f), ky: Math.round(Math.sin(a) * f) || 1, n: 1 + (r() * 2 | 0), p: r() * M | 0, a: 1 / Math.pow(f, 0.72) }); }
  for (let q = 0; q < VS; q++) {
    const c = platno(VT, VT), k = c.getContext('2d'), im = k.createImageData(VT, VT), d = im.data;
    for (let y = 0, o = 0; y < VT; y++) for (let x = 0; x < VT; x++, o += 4) {
      let h = 0; for (const w of s) h += w.a * tab[(((w.kx * x + w.ky * y) * M / VT + w.n * q / VS * M + w.p) | 0) & (M - 1)];
      const sv = h > 0.62; d[o] = sv ? 235 : 4; d[o + 1] = sv ? 250 : 34; d[o + 2] = sv ? 255 : 74;
      d[o + 3] = sv ? Math.min(120, (h - 0.62) * 120) : h < -0.35 ? Math.min(62, (-0.35 - h) * 56) : 0;
    }
    k.putImageData(im, 0, 0); vlnySn.push(c);
  }
}

/* ---------- výška, sklon a mýtiny jednoho souostroví ---------- */
const Q = 4, KUS = 6;                          // mřížka výšky na políčko, políček na dlaždici
const VODA = [[0, [150, 228, 208]], [0.10, [98, 208, 202]], [0.42, [44, 160, 186]], [1.1, [20, 112, 162]], [2.3, [12, 76, 130]], [4.5, [8, 50, 98]]];
const lutVody = (() => { const l = new Float32Array(451 * 3); for (let i = 0; i <= 450; i++) { const d = i / 100; let k = 1; while (k < VODA.length - 1 && d > VODA[k][0]) k++; const c = mix(VODA[k - 1][1], VODA[k][1], clamp((d - VODA[k - 1][0]) / (VODA[k][0] - VODA[k - 1][0]), 0, 1)); l.set(c, i * 3); } return l; })();
let K, svet, W, H, TH, gw, gh, vys, gx, gy, myt, dlazdice = new Map(), zaklad = null, resNyni = 0;

function priprav(k, s) {
  pripravTextury(); pripravVlny(); K = k; svet = s; W = K.W; H = K.H; TH = K.TH; dlazdice.clear(); resNyni = 0;
  gw = W * Q + 1; gh = H * Q + 1; vys = new Float32Array(gw * gh); gx = new Float32Array(gw * gh); gy = new Float32Array(gw * gh); myt = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) vys[j * gw + i] = svet.pole(i / Q, j / Q);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const o = j * gw + i; gx[o] = (vys[o + (i < gw - 1 ? 1 : 0)] - vys[o - (i > 0 ? 1 : 0)]) * Q / 2; gy[o] = (vys[o + (j < gh - 1 ? gw : 0)] - vys[o - (j > 0 ? gw : 0)]) * Q / 2; }
  // kolem palem a staveb zůstává mýtina, aby byly vidět a daly se spočítat
  svet.obj.forEach((o, i) => { if (!o || o === 'vrak' || o === 'sopka') return; const cx = (i % W + 0.5) * Q, cy = (((i / W) | 0) + 0.5) * Q; for (let y = Math.max(0, cy - 4 | 0); y <= Math.min(gh - 1, cy + 4); y++) for (let x = Math.max(0, cx - 4 | 0); x <= Math.min(gw - 1, cx + 4); x++) { const v = 1 - hl(1.7, 3.6, Math.hypot(x - cx, y - cy)); if (v > myt[y * gw + x]) myt[y * gw + x] = v; } });
  zaklad = vykresli(0, 0, W, H, 10, true).voda; mlhaPriprav();
}
function kresliPixely(x0, y0, w, h, res, spojit) {
  const pw = Math.round(w * res), ph = Math.round(h * res), voda = new ImageData(pw, ph), sous = new ImageData(pw, ph), pena = [0, 1, 2].map(() => new ImageData(pw, ph)), dv = voda.data, ds = sous.data; let jeSous = false, jePena = false;
  for (let py = 0, o = 0; py < ph; py++) { const wy = y0 + (py + 0.5) / res, fy = clamp(wy * Q, 0, gh - 1.001), iy = fy | 0, ty = fy - iy;
    for (let px = 0; px < pw; px++, o += 4) {
      const wx = x0 + (px + 0.5) / res, fx = clamp(wx * Q, 0, gw - 1.001), ix = fx | 0, tx = fx - ix, i = iy * gw + ix, a = (1 - tx) * (1 - ty), b = tx * (1 - ty), c = (1 - tx) * ty, e = tx * ty;
      const v = vys[i] * a + vys[i + 1] * b + vys[i + gw] * c + vys[i + gw + 1] * e, nx = wx * 48, ny = wy * 48, n1 = sm(nx * 0.62, ny * 0.62), n2 = sm(nx * 1.9 + 100, ny * 1.9 + 40), odch = Math.abs(v - TH);
      const d = TH - v - (n2 - 0.5) * 0.17 * Math.max(0, 1 - odch / 0.4), sklon = (gx[i] * a + gx[i + 1] * b + gx[i + gw] * c + gx[i + gw + 1] * e) + (gy[i] * a + gy[i + 1] * b + gy[i + gw] * c + gy[i + gw + 1] * e);
      let R = 0, G = 0, B = 0;
      if (d > -0.03) {                         // moře
        const dd = Math.max(0, d), hd = clamp(dd + (n1 - 0.5) * 1.1 * Math.min(1, dd * 1.3), 0, 4.49), l = (hd * 100 | 0) * 3; R = lutVody[l]; G = lutVody[l + 1]; B = lutVody[l + 2];
        if (dd < 1.5) {
          const tr = hl(0.55, 0.66, n1) * hl(0.10, 0.28, dd) * (1 - hl(0.8, 1.5, dd)) * 0.55, n3 = sm(nx * 3.1 + 200, ny * 3.1 + 9), kor = hl(0.63, 0.72, n3) * hl(0.14, 0.26, dd) * (1 - hl(0.32, 0.62, dd)) * 0.5;
          R = lerp(R, 30, tr); G = lerp(G, 104, tr); B = lerp(B, 104, tr); R = lerp(R, 158, kor * 0.7); G = lerp(G, 132, kor * 0.7); B = lerp(B, 118, kor * 0.7);
          const kau = 1 - Math.abs(2 * sm(nx * 2.4 + n2 * 14, ny * 2.4 + 77) - 1), sit = Math.pow(kau, 9) * 0.34 * (1 - hl(0.25, 1.0, dd)), vlnka = Math.sin(wx * 26 + wy * 13 + n2 * 9) * 0.028 * (1 - hl(0.05, 0.35, dd)); const m = 1 + sit + vlnka; R *= m; G *= m; B *= m;
          if (dd < 0.5) { const f2x = clamp((wx - 0.2) * Q, 0, gw - 1.001), f2y = clamp((wy - 0.2) * Q, 0, gh - 1.001), qx = f2x | 0, qy = f2y | 0, lx = f2x - qx, ly = f2y - qy, qi = qy * gw + qx, v2 = (vys[qi] * (1 - lx) + vys[qi + 1] * lx) * (1 - ly) + (vys[qi + gw] * (1 - lx) + vys[qi + gw + 1] * lx) * ly, st = hl(0.12, 0.42, v2 - TH) * 0.38; R *= 1 - st; G *= 1 - st * 0.9; B *= 1 - st * 0.75; }
        }
        const g = 1 + (sum[((py + (y0 * res | 0)) * 3 & NM) * N + ((px + (x0 * res | 0)) * 3 & NM)] - 0.5) * 0.05; R *= g; G *= g; B *= g;
        // tři pásy pěny od moře k břehu, potrhané šumem
        const tr2 = hl(0.36, 0.56, sm(nx * 2.8 + 31, ny * 2.8 + 150)), p1 = Math.max(0, 1 - Math.abs(d - 0.022) / 0.034), p2 = Math.max(0, 1 - Math.abs(d - 0.13) / 0.032) * tr2, p3 = Math.max(0, 1 - Math.abs(d - 0.27) / 0.036) * tr2 * 0.75;
        if (p1 + p2 + p3 > 0.02) { jePena = true; pena[0].data[o + 3] = 235 * p1; pena[1].data[o + 3] = 200 * p2; pena[2].data[o + 3] = 170 * p3; for (const q of pena) q.data[o] = q.data[o + 1] = q.data[o + 2] = 255; }
      }
      const alfa = hl(0.010, -0.010, d);
      if (alfa > 0) {                          // souš
        jeSous = true; const u = -d, m = myt[i] * a + myt[i + 1] * b + myt[i + gw] * c + myt[i + gw + 1] * e, nu = u + (n2 - 0.5) * 0.20, zr = sum[(((ny * 5.3) | 0) & NM) * N + (((nx * 5.3) | 0) & NM)] - 0.5;
        let r = 240, g = 222, bb = 174; const mokry = 1 - hl(0.02, 0.075, u); r = lerp(r, 196, mokry); g = lerp(g, 172, mokry); bb = lerp(bb, 126, mokry); let j = 1 + zr * 0.10 + Math.sin(wx * 17 + wy * 24 + n2 * 10) * 0.018;
        const tr = hl(0.19, 0.30, nu); if (tr > 0) { const t2 = hl(0.35, 0.7, n1); r = lerp(r, lerp(128, 98, t2), tr); g = lerp(g, lerp(172, 150, t2), tr); bb = lerp(bb, lerp(84, 66, t2), tr); j += zr * 0.16 * tr; }
        const sk = hl(0.70, 0.79, u + (n2 - 0.5) * 0.10), les = hl(0.30, 0.345, nu - m * 0.6) * (1 - sk), ls = hl(0.27, 0.33, nu - m * 0.55) * (1 - les) * (1 - sk); j *= 1 - ls * 0.30;
        if (les > 0) { const lo = (((ny * 1.02) | 0) & NM) * N + (((nx * 1.02) | 0) & NM), t = lesTon[lo], jl = 0.50 + 0.78 * lesJas[lo]; r = lerp(r, lerp(46, 112, t * t) * jl, les); g = lerp(g, lerp(104, 156, t) * jl, les); bb = lerp(bb, lerp(52, 58, t) * jl, les); }
        if (sk > 0) { const s1 = sm(nx * 2.2, ny * 2.2), s2 = sm(nx * 2.2 + 3, ny * 2.2 + 3), js = clamp(1 + (s1 - s2) * 3.4 - Math.pow(1 - Math.abs(2 * n2 - 1), 12) * 0.35, 0.55, 1.4); r = lerp(r, 152 * js, sk); g = lerp(g, 138 * js, sk); bb = lerp(bb, 118 * js, sk); }
        j *= 1 + clamp(sklon * 0.42, -0.30, 0.26); r *= j; g *= j; bb *= j;
        if (spojit) { R = lerp(R, r, alfa); G = lerp(G, g, alfa); B = lerp(B, bb, alfa); } else { ds[o] = r; ds[o + 1] = g; ds[o + 2] = bb; ds[o + 3] = 255 * alfa; }
      }
      dv[o] = R; dv[o + 1] = G; dv[o + 2] = B; dv[o + 3] = 255;
    }
  }
  return { voda, sous: jeSous ? sous : null, pena: jePena ? pena : null };
}
function vykresli(x0, y0, w, h, res, spojit) {
  const p = kresliPixely(x0, y0, w, h, res, spojit), na = z => { if (!z) return null; const c = platno(z.width, z.height); c.getContext('2d').putImageData(z, 0, 0); return c; };
  return { voda: na(p.voda), sous: spojit ? null : na(p.sous), pena: spojit || !p.pena ? null : p.pena.map(na) };
}

/* ---------- kreslení země a hladiny; ox, oy = levý horní roh světa v bodech displeje ---------- */
function kresliZem(ctx, cw, ch, ox, oy, res, t, sila, videno, hust) {
  if (res !== resNyni) { dlazdice.clear(); resNyni = res; }
  const kus = KUS * res, x0 = Math.max(0, Math.floor(-ox / kus)), x1 = Math.min(Math.ceil(W / KUS) - 1, Math.floor((cw - ox) / kus)), y0 = Math.max(0, Math.floor(-oy / kus)), y1 = Math.min(Math.ceil(H / KUS) - 1, Math.floor((ch - oy) / kus));
  const chybi = [], mam = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = dlazdice.get(y * 100 + x); if (d) { d.kdy = t; mam.push([d, ox + x * kus, oy + y * kus]); ctx.drawImage(d.voda, ox + x * kus, oy + y * kus); continue; }
    let vid = !videno; if (videno) for (let j = Math.max(0, y * KUS - 1); j < Math.min(H, y * KUS + KUS + 1) && !vid; j++) for (let i = Math.max(0, x * KUS - 1); i < Math.min(W, x * KUS + KUS + 1); i++) if (videno[j * W + i]) { vid = true; break; }
    if (!vid) continue;
    ctx.drawImage(zaklad, x * KUS * 10, y * KUS * 10, KUS * 10, KUS * 10, ox + x * kus, oy + y * kus, kus, kus); chybi.push([Math.hypot(ox + (x + 0.5) * kus - cw / 2, oy + (y + 0.5) * kus - ch / 2), x, y]);
  }
  // živá hladina: dva po sobě jdoucí snímky smyčky se prolínají
  const f = (t * 3.4) % VS, i0 = f | 0, pr = f - i0, mer = hust > 1.4 ? 2 : 1, VX = VT * mer, px = ((ox % VX) + VX) % VX - VX, py = ((oy % VX) + VX) % VX - VX, sil = 0.62 + 0.38 * sila;
  for (const [sn, al] of [[vlnySn[i0], (1 - pr) * sil], [vlnySn[(i0 + 1) % VS], pr * sil]]) { if (al < 0.02) continue; ctx.globalAlpha = al; for (let y = py; y < ch; y += VX) for (let x = px; x < cw; x += VX) mer === 1 ? ctx.drawImage(sn, x, y) : ctx.drawImage(sn, x, y, VX, VX); }
  // příboj běží od moře ke břehu, pak souš
  for (const [d, x, y] of mam) {
    if (d.pena) { const fz = t * 1.05, vl = q => Math.max(0, Math.sin(fz - q)); ctx.globalAlpha = Math.min(1, 0.85 * Math.pow(vl(0), 1.5) * (1 + sila)); ctx.drawImage(d.pena[2], x, y); ctx.globalAlpha = Math.min(1, 0.95 * Math.pow(vl(0.9), 1.3)); ctx.drawImage(d.pena[1], x, y); ctx.globalAlpha = 0.42 + 0.5 * vl(1.8); ctx.drawImage(d.pena[0], x, y); }
    ctx.globalAlpha = 1; if (d.sous) ctx.drawImage(d.sous, x, y);
  }
  ctx.globalAlpha = 1;
  if (chybi.length) {                          // chybějící dlaždice od středu, nejvýš 9 ms na snímek
    chybi.sort((a, b) => a[0] - b[0]); const kon = performance.now() + 9;
    for (const [, x, y] of chybi) { const d = vykresli(x * KUS, y * KUS, KUS, KUS, res, false); d.kdy = t; dlazdice.set(y * 100 + x, d); if (performance.now() > kon) break; }
    const strop = Math.max(60, 1.6e8 / (kus * kus * 4 * 3)); if (dlazdice.size > strop) { const nej = [...dlazdice].sort((a, b) => a[1].kdy - b[1].kdy)[0]; dlazdice.delete(nej[0]); }
  }
  return chybi.length;
}

/* ---------- mlha: moře kupovitých mraků při pohledu shora se stínem na hladině ----------
   Mraky se jednou nakupí z kopulí (velké, na nich střední, na nich drobné) a nasvítí od severozápadu.
   Odkrývání jen ubírá výšku, takže okraj zůstává poskládaný z celých kup. */
const MP = 18, OKR = 5; let mw, mhh, mlhaSvet, stinSvet, zavoj = null, kupy = null, svit = null, vsude = null, odkr, mlhaVy = null, mlhaKdy = -9, mlhaPos = [0, 0, 0];
function rozmaz(a, w, h, r) {                  // klouzavý průměr oběma směry; pokrývka se opakuje, takže i průměr jde přes okraj
  const b = new Float32Array(a.length), n = 2 * r + 1, c = new Float32Array(a.length);
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let i = -r; i <= r; i++) s += a[o + (i + w) % w]; for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + (x + r + 1) % w] - a[o + (x - r + w) % w]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[((i + h) % h) * w + x]; for (let y = 0; y < h; y++) { c[y * w + x] = s / n; s += b[((y + r + 1) % h) * w + x] - b[((y - r + h) % h) * w + x]; } }
  return c;
}
const barvaMraku = (d, p, s) => { if (s < 0.5) { s *= 2; d[p] = lerp(146, 208, s); d[p + 1] = lerp(166, 221, s); d[p + 2] = lerp(200, 238, s); } else { s = s * 2 - 1; d[p] = lerp(208, 255, s); d[p + 1] = lerp(221, 253, s); d[p + 2] = lerp(238, 250, s); } };
function mlhaPriprav() {
  mw = (W + 2 * OKR) * MP; mhh = (H + 2 * OKR) * MP; odkr = new Float32Array(W * H).fill(-1); mlhaKdy = -9;
  if (kupy) return;
  mlhaSvet = platno(mw, mhh); stinSvet = platno(mw, mhh);
  const r = nahoda(90210), v = new Float32Array(mw * mhh), kup = (cx, cy, R, zak, vys) => {
    const m = Math.ceil(R * 1.2), sx = r() * N | 0, sy = r() * N | 0; cx |= 0; cy |= 0;
    for (let q = -m; q <= m; q++) { const o = ((cy + q + mhh) % mhh) * mw; for (let p = -m; p <= m; p++) { const d = Math.hypot(p, q * 1.08) / R * (0.80 + 0.42 * sum[((q * 3 + sy) & NM) * N + ((p * 3 + sx) & NM)]); if (d >= 1) continue; const z = zak + vys * R * Math.sqrt(1 - d * d), i = o + (cx + p + mw) % mw; if (z > v[i]) v[i] = z; } }
  }, vyska = (x, y) => v[(y | 0) * mw + (x | 0)];
  const S = mw * mhh;
  for (let i = 0, n = S / 5200; i < n; i++) { const R = 46 + 62 * r() * r(), x = r() * mw, y = r() * mhh; kup(x, y, R, 10 * r(), 0.55); }
  for (let i = 0, n = S / 1300; i < n; i++) { const R = 17 + 22 * r(), x = r() * mw, y = r() * mhh; kup(x, y, R, vyska(x, y) - R * 0.22, 0.60); }
  for (let i = 0, n = S / 230; i < n; i++) { const R = 6 + 9 * r(), x = r() * mw, y = r() * mhh; kup(x, y, R, vyska(x, y) - R * 0.25, 0.62); }
  const hl1 = rozmaz(rozmaz(v, mw, mhh, 1), mw, mhh, 1), sir = rozmaz(rozmaz(v, mw, mhh, 16), mw, mhh, 16), str = rozmaz(v, mw, mhh, 5); kupy = new Float32Array(S); svit = new Float32Array(S);
  for (let y = 0; y < mhh; y++) for (let x = 0; x < mw; x++) {
    const i = y * mw + x, l = hl1[y * mw + (x - 2 + mw) % mw], p = hl1[y * mw + (x + 2) % mw], n = hl1[((y - 2 + mhh) % mhh) * mw + x], d = hl1[((y + 2) % mhh) * mw + x], gx = (p - l) / 4, gy = (d - n) / 4, q = 1 / Math.sqrt(gx * gx + gy * gy + 1);
    const sv = (gx * 0.50 + gy * 0.58 + 0.80) * q, dut = clamp((hl1[i] - sir[i]) / 34, -1, 1), dut2 = clamp((hl1[i] - str[i]) / 9, -1, 1); kupy[i] = clamp(0.5 + (hl1[i] - sir[i]) / 44, 0, 1); svit[i] = clamp(0.26 + 0.54 * sv + 0.34 * dut + 0.14 * dut2 + 0.05 * (Math.sin(x / mw * 12.566 + 2 * Math.sin(y / mhh * 6.283)) + Math.sin(y / mhh * 18.85 + 2 * Math.sin(x / mw * 6.283))), 0, 1);
  }
  vsude = platno(mw, mhh); const cv = vsude.getContext('2d'), ci = cv.createImageData(mw, mhh); for (let i = 0, p = 0; i < S; i++, p += 4) { barvaMraku(ci.data, p, svit[i]); ci.data[p + 3] = 255; } cv.putImageData(ci, 0, 0);   // souvislá pokrývka za okrajem mapy
  zavoj = platno(N, N); const k = zavoj.getContext('2d'), im = k.createImageData(N, N), d = im.data;   // řídký závoj, který přes kupy pluje
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) { const a = sm(x + 60 * sum[(y & NM) * N + ((x + 90) & NM)], y * 2), z = hl(0.52, 0.86, a); d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = 120 * z; } k.putImageData(im, 0, 0);
}
/* cil[i]: 1 = zahalené, 0 = vidím, 0,18 = už prozkoumané, ale teď mimo dohled */
function mlhaKrok(cil, dt, hned) {
  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let i = 0; i < odkr.length; i++) { const r = cil[i] - odkr[i]; if (odkr[i] < 0 || hned) { if (r) odkr[i] = cil[i]; else continue; } else if (Math.abs(r) < 0.004) { if (!r) continue; odkr[i] = cil[i]; } else odkr[i] += r * (1 - Math.exp(-dt / 0.38)); const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return;
  const cel = x1 - x0 > W - 3; if (cel) { x0 = -OKR; x1 = W + OKR - 1; y0 = -OKR; y1 = H + OKR - 1; } else { x0 -= 2; x1 += 2; y0 -= 2; y1 += 2; }
  const pol = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 1 : x === 0 || y === 0 || x === W - 1 || y === H - 1 ? Math.max(0.55, odkr[y * W + x]) : odkr[y * W + x], bx = x0 - 1, by = y0 - 1, bw = x1 - x0 + 4, bh = y1 - y0 + 4, hu = new Float32Array(bw * bh), hz = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { let s = 0, z = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const v = pol(bx + x + p, by + y + q), w = (p ? 0.27 : 0.46) * (q ? 0.27 : 0.46); s += w * hl(0.25, 1, v); z += w * Math.min(0.18, v); } hu[y * bw + x] = s; hz[y * bw + x] = z / 0.18; }
  const pw = (x1 - x0 + 1) * MP, ph = (y1 - y0 + 1) * MP, A = new Float32Array(pw * ph), im = new ImageData(pw, ph), st = new ImageData(pw, ph), d = im.data, s2 = st.data, X0 = (x0 + OKR) * MP, Y0 = (y0 + OKR) * MP;
  for (let y = 0, o = 0; y < ph; y++) { const fy = y0 + (y + 0.5) / MP - 0.5 - by, iy = Math.floor(fy), ty = fy - iy, K0 = (Y0 + y) * mw + X0;
    for (let x = 0; x < pw; x++, o++) { const fx = x0 + (x + 0.5) / MP - 0.5 - bx, ix = Math.floor(fx), tx = fx - ix, i = iy * bw + ix, m = (hu[i] * (1 - tx) + hu[i + 1] * tx) * (1 - ty) + (hu[i + bw] * (1 - tx) + hu[i + bw + 1] * tx) * ty;
      A[o] = m > 0.995 ? 2 : m < 0.02 ? 0 : clamp((m * 2.1 - 1.5 + kupy[K0 + x] * 1.15) * 3.4 * Math.min(1, m * 5), 0, 2); const ven = Math.max(-(X0 + x) / MP + OKR, (X0 + x) / MP - OKR - W, -(Y0 + y) / MP + OKR, (Y0 + y) / MP - OKR - H) + 0.35; if (ven > 0) A[o] = Math.max(A[o], Math.min(2, ven * 5));
      const z = (hz[i] * (1 - tx) + hz[i + 1] * tx) * (1 - ty) + (hz[i + bw] * (1 - tx) + hz[i + bw + 1] * tx) * ty; s2[o * 4 + 3] = 255 * z; } }
  for (let y = 0, o = 0; y < ph; y++) for (let x = 0; x < pw; x++, o++) {
    const a = Math.min(1, A[o]), haz = s2[o * 4 + 3] / 255 * 0.13, q = A[Math.max(0, y - 4) * pw + Math.max(0, x - 4)], L = clamp((A[o] - q) * 0.30, -0.35, 0.30), s = clamp(svit[(Y0 + y) * mw + X0 + x] + L, 0, 1), p = o * 4;
    barvaMraku(d, p, s); d[p + 3] = 255 * Math.max(a * a * (3 - 2 * a), haz);
    s2[p] = 6; s2[p + 1] = 26; s2[p + 2] = 52; s2[p + 3] = 165 * a;
  }
  mlhaSvet.getContext('2d').putImageData(im, X0, Y0); stinSvet.getContext('2d').putImageData(st, X0, Y0); mlhaKdy = -9;
}
function kresliMlhu(ctx, cw, ch, ox, oy, res, t, cil, dt, hned) {
  mlhaKrok(cil, dt, hned); const R = 72, w = cw + 2 * R, h = ch + 2 * R;
  if (!mlhaVy || mlhaVy.width !== w || mlhaVy.height !== h) { mlhaVy = platno(w, h); mlhaKdy = -9; }
  if (t - mlhaKdy > 0.30 || t < mlhaKdy || Math.abs(ox - mlhaPos[0]) > R - 4 || Math.abs(oy - mlhaPos[1]) > R - 4 || res !== mlhaPos[2]) {   // závoj pluje zvolna, stačí tři překreslení za sekundu
    mlhaKdy = t; mlhaPos = [ox, oy, res]; const k = mlhaVy.getContext('2d'), X = ox + R - OKR * res, Y = oy + R - OKR * res, sw = (W + 2 * OKR) * res, sh = (H + 2 * OKR) * res;
    k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, w, h); k.imageSmoothingQuality = 'medium'; 
    for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { if ((!p && !q) || X + p * sw >= w || X + (p + 1) * sw <= 0 || Y + q * sh >= h || Y + (q + 1) * sh <= 0) continue; k.drawImage(vsude, X + p * sw, Y + q * sh, sw, sh); }   // za okrajem mapy pokrývka pokračuje
    k.drawImage(mlhaSvet, X, Y, sw, sh);
    k.globalCompositeOperation = 'source-atop'; const D = Math.round(N * res / 30), px = Math.round(((ox + R + t * res * 0.16) % D + D) % D) - D, py = Math.round(((oy + R + t * res * 0.07) % D + D) % D) - D; for (let y = py; y < h; y += D) for (let x = px; x < w; x += D) k.drawImage(zavoj, x, y, D, D);
    k.globalCompositeOperation = 'destination-over'; k.globalAlpha = 0.62; k.drawImage(stinSvet, X + res * 0.34, Y + res * 0.46, sw, sh); k.globalAlpha = 1;
  }
  ctx.drawImage(mlhaVy, ox - mlhaPos[0] - R, oy - mlhaPos[1] - R);
}

/* ---------- mapka do rohu: země a mraky dohromady ---------- */
function mapka(c) { const k = c.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(zaklad, 0, 0, c.width, c.height); const m = platno(c.width, c.height), q = m.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(mlhaSvet, OKR * MP, OKR * MP, W * MP, H * MP, 0, 0, c.width, c.height); q.globalCompositeOperation = 'source-atop'; q.fillStyle = 'rgba(236,241,247,.62)'; q.fillRect(0, 0, c.width, c.height); k.drawImage(m, 0, 0); }

/* ---------- stará mapa výpravy k uložení ---------- */
function staraMapa(stav, texty) {
  const M = 27, ok = 70, w = W * M + 2 * ok, h = H * M + 2 * ok + 60, p = platno(w, h), c = p.getContext('2d'), im = c.createImageData(w, h), d = im.data, vid = stav.konec ? () => 1 : (x, y) => { let s = 0; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const xx = Math.floor(x - 0.5) + i, yy = Math.floor(y - 0.5) + j, v = xx >= 0 && yy >= 0 && xx < W && yy < H ? stav.videno[yy * W + xx] : 0; s += v * (i ? x - 0.5 - Math.floor(x - 0.5) : 1 - (x - 0.5 - Math.floor(x - 0.5))) * (j ? y - 0.5 - Math.floor(y - 0.5) : 1 - (y - 0.5 - Math.floor(y - 0.5))); } return s; };
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
    const n = sm(x * 0.34, y * 0.34), n2 = sm(x * 2.4 + 50, y * 2.4), kr = Math.min(x, y, w - x, h - y), spal = 1 - hl(4, 60, kr + (n2 - 0.5) * 46), sk = Math.pow(1 - Math.abs(2 * sm(x * 0.7 + 9, y * 0.7 + 300) - 1), 14) * 0.10;
    let r = 236, g = 214, b = 168, j = 1 - 0.16 * (n - 0.4) - 0.05 * (n2 - 0.5) - sk - spal * 0.55; const wx = (x - ok) / M, wy = (y - ok) / M;
    if (wx > 0 && wy > 0 && wx < W && wy < H) {
      const fx = clamp(wx * Q, 0, gw - 1.001), fy = clamp(wy * Q, 0, gh - 1.001), ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, i = iy * gw + ix, v = (vys[i] * (1 - tx) + vys[i + 1] * tx) * (1 - ty) + (vys[i + gw] * (1 - tx) + vys[i + gw + 1] * tx) * ty - TH + (n2 - 0.5) * 0.10, zn = hl(0.35, 0.6, vid(wx, wy));
      if (zn > 0) {
        if (v > 0) { r = lerp(r, 214, 0.7 * zn); g = lerp(g, 178, 0.7 * zn); b = lerp(b, 112, 0.7 * zn); if (v > 0.32) j -= 0.10 * zn * (0.5 + n2); if (v > 0.75) j -= 0.12 * zn; }
        else { r = lerp(r, 196, 0.35 * zn); g = lerp(g, 204, 0.35 * zn); b = lerp(b, 176, 0.35 * zn); if (v > -0.55 && y % 7 < 1) j -= 0.22 * zn * (1 + v / 0.55); }
        const br = Math.max(0, 1 - Math.abs(v) / 0.035) * zn; r = lerp(r, 78, br * 0.85); g = lerp(g, 48, br * 0.85); b = lerp(b, 24, br * 0.85);
      } else if ((x + y) % 24 < 1) j -= 0.03;
    }
    d[o] = r * j; d[o + 1] = g * j; d[o + 2] = b * j; d[o + 3] = 255;
  }
  c.putImageData(im, 0, 0); const X = v => ok + (v + 0.5) * M, Ink = '#5a3416'; c.strokeStyle = c.fillStyle = Ink; c.lineCap = c.lineJoin = 'round'; c.textAlign = 'center';
  c.lineWidth = 2; c.strokeRect(ok - 8, ok - 8, W * M + 16, H * M + 16); c.lineWidth = 1; c.strokeRect(ok - 13, ok - 13, W * M + 26, H * M + 26);
  const znam = i => stav.konec || stav.videno[i];
  svet.obj.forEach((o, i) => { if (!o || !znam(i)) return; const x = X(i % W), y = X((i / W) | 0), s = M * 0.42; c.lineWidth = 1.6; c.beginPath();
    if (o === 'palma') { c.moveTo(x, y + s); c.quadraticCurveTo(x + 3, y, x + 1, y - s * 0.4); for (const a of [-2.7, -2, -1.1, -0.4, 0.3, 2.9]) { c.moveTo(x + 1, y - s * 0.4); c.quadraticCurveTo(x + 1 + Math.cos(a) * s * 0.6, y - s * 0.75 + Math.sin(a) * s * 0.4, x + 1 + Math.cos(a) * s, y - s * 0.25 + Math.sin(a) * s * 0.35); } c.stroke(); }
    else if (o === 'sopka') { c.moveTo(x - s * 1.6, y + s); c.lineTo(x - s * 0.4, y - s); c.lineTo(x + s * 0.4, y - s); c.lineTo(x + s * 1.6, y + s); c.moveTo(x, y - s * 1.2); c.bezierCurveTo(x - 8, y - s * 1.8, x + 10, y - s * 2.1, x + 2, y - s * 2.8); c.stroke(); }
    else if (o === 'cerna') { c.moveTo(x - s, y + s * 0.7); c.lineTo(x - s * 0.5, y - s * 0.7); c.lineTo(x + s * 0.4, y - s * 0.8); c.lineTo(x + s, y + s * 0.7); c.closePath(); c.fill(); }
    else if (o === 'vrak') { c.moveTo(x - s, y); c.quadraticCurveTo(x, y + s, x + s, y); c.moveTo(x, y + s * 0.3); c.lineTo(x + s * 0.5, y - s * 1.1); c.stroke(); }
    else if (o === 'chyse') { c.moveTo(x - s, y); c.lineTo(x, y - s); c.lineTo(x + s, y); c.moveTo(x - s * 0.7, y); c.lineTo(x - s * 0.7, y + s * 0.8); c.lineTo(x + s * 0.7, y + s * 0.8); c.lineTo(x + s * 0.7, y); c.stroke(); }
    else if (o === 'pristav') { c.moveTo(x - 5, y + s); c.lineTo(x - 3, y - s); c.lineTo(x + 3, y - s); c.lineTo(x + 5, y + s); c.closePath(); c.fill(); for (const a of [0.3, -0.3, Math.PI - 0.3, Math.PI + 0.3]) { c.moveTo(x + Math.cos(a) * 7, y - s * 1.25 + Math.sin(a) * 7); c.lineTo(x + Math.cos(a) * 15, y - s * 1.25 + Math.sin(a) * 15); } c.stroke(); }
    else if (o === 'pramen') { c.arc(x, y, s * 0.5, 0, 7); c.stroke(); } else if (o === 'lebka') { c.arc(x, y - 2, s * 0.6, 0, 7); c.stroke(); c.beginPath(); c.arc(x - 3, y - 2, 1.8, 0, 7); c.arc(x + 3, y - 2, 1.8, 0, 7); c.fill(); } });
  if (stav.trasa && stav.trasa.length > 1) { c.save(); c.strokeStyle = '#a5271c'; c.lineWidth = 2.4; c.setLineDash([9, 7]); c.beginPath(); stav.trasa.forEach((i, k) => c[k ? 'lineTo' : 'moveTo'](X(i % W), X((i / W) | 0))); c.stroke(); c.restore(); }
  if (stav.poklad || stav.konec) { const x = X(svet.poklad.x), y = X(svet.poklad.y); c.save(); c.strokeStyle = '#a5271c'; c.lineWidth = 5; c.beginPath(); c.moveTo(x - 10, y - 10); c.lineTo(x + 10, y + 10); c.moveTo(x + 10, y - 10); c.lineTo(x - 10, y + 10); c.stroke(); c.restore(); }
  c.font = 'italic 17px Georgia, serif'; for (const id of stav.znameOstrovy) { const o = svet.ostrovy[id]; if (o.velikost < 3) continue; let dno = 0; for (const i of o.dlazdice) dno = Math.max(dno, (i / W) | 0); c.lineWidth = 4; c.strokeStyle = 'rgba(236,214,168,.85)'; c.strokeText(o.nazev, X(o.cx - 0.5), X(dno) + 34); c.fillText(o.nazev, X(o.cx - 0.5), X(dno) + 34); }
  // růžice
  { const x = w - ok - 74, y = h - ok - 60 - 74, R = 50; c.save(); c.translate(x, y); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, l = i % 4 === 0 ? R : i % 2 === 0 ? R * 0.68 : R * 0.42; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.sin(a) * l, -Math.cos(a) * l); c.lineTo(Math.sin(a + s * 0.39) * l * 0.26, -Math.cos(a + s * 0.39) * l * 0.26); c.closePath(); c.fillStyle = s > 0 ? Ink : '#ecd6a8'; c.strokeStyle = Ink; c.lineWidth = 1; c.fill(); c.stroke(); } } c.fillStyle = Ink; c.font = '600 18px Georgia, serif'; c.fillText(texty.sever, 0, -R - 8); c.restore(); }
  c.fillStyle = Ink; c.font = '600 34px Georgia, serif'; c.fillText(texty.nadpis, w / 2, h - 56); c.font = 'italic 18px Georgia, serif'; c.fillText(texty.podpis, w / 2, h - 30);
  return p;
}

/* totéž, co si priprav() udělá samo, ale po částech – při startu se mezi nimi kreslí ukazatel načítání */
const predem = { vlny() { pripravTextury(); pripravVlny(); }, mraky(k) { W = k.W; H = k.H; mlhaPriprav(); } };
window.KARIBIK_MAPA = { priprav, predem, kresliZem, kresliMlhu, mapka, staraMapa, platno, nahoda, hl, lerp, clamp, mix, sm, get dlazdic() { return dlazdice.size; } };
})();
