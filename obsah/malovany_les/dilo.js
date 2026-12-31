/* Malovaný les – techniky, které obraz nepřemalují štětcem, ale složí znovu z jiného materiálu: vitráž (skla v olovu),
   mozaika (kamínky ve spárovačce) a linoryt (barevné desky a rydlem vybírané čáry). LES.DILA[technika](plocha, s, P) je generátor;
   běží až nakonec, nad hotovým obrazem. Rozklad se počítá v mapě pevné velikosti, takže náhled i tisk mají tytéž dílky. */
(function (root) {
'use strict';
const L = root.LES, { nahoda, sum2, mez, lerp, hladce, css, svetlost, michej, posunBarvu } = L, PAS = 256;

/* zmenšená předloha: barvy po složkách v polích, m = pixelů mapy na jednotku */
function predloha(plocha, s, vel) {
  const { W, H } = L.rozmery(s), m = vel / Math.max(W, H), w = Math.round(W * m), h = Math.round(H * m), c = L.novePlatno(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(plocha, 0, 0, w, h); const D = x.getImageData(0, 0, w, h).data, n = w * h, K = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0, j = 0; i < n; i++, j += 4) { K[0][i] = D[j]; K[1][i] = D[j + 1]; K[2][i] = D[j + 2]; } return { W, H, m, w, h, n, K };
}
/* směr podél hran: strukturní tenzor z jasu; kde hrana není, vládne volné vlnění */
function smery(M, s, okoli) {
  const { w, h, n, K, m } = M, l = new Float32Array(n), xx = new Float32Array(n), yy = new Float32Array(n), xy = new Float32Array(n), N = sum2(L.seedCasti(s, 'pozadi') + '|smertahu'), vln = s.malba.vlneni / 50;
  for (let i = 0; i < n; i++) l[i] = K[0][i] * .3 + K[1][i] * .59 + K[2][i] * .11;
  for (let y = 1; y < h - 1; y++) for (let q = 1; q < w - 1; q++) { const i = y * w + q, gx = l[i + 1] - l[i - 1], gy = l[i + w] - l[i - w]; xx[i] = gx * gx; yy[i] = gy * gy; xy[i] = gx * gy; }
  const hr = new Float32Array(n); for (let i = 0; i < n; i++) hr[i] = Math.sqrt(xx[i] + yy[i]);
  const R = Math.max(1, Math.round(okoli * m)); for (const a of [xx, yy, xy]) L.rozmaz(a, w, h, R);
  return { l, hr, uhel(q, y) { const i = mez(y | 0, 0, h - 1) * w + mez(q | 0, 0, w - 1), a = xx[i], b = yy[i], c = xy[i], t = Math.hypot(a - b, 2 * c) / (a + b + 9), v = mez((t - .1) * 3, 0, 1), hrana = Math.atan2(2 * c, a - b) + Math.PI, vol = 2 * (N(q / m / 230, y / m / 230) * 1.5 * vln + .2); return .5 * Math.atan2(Math.sin(hrana) * v + Math.sin(vol) * (1 - v), Math.cos(hrana) * v + Math.cos(vol) * (1 - v)); } };
}
/* kolik okraje zabere rám, pod který dílo nesahá */
const vsazeni = s => ({ pasparta: 65, ram: 47, zlaty: 47 }[s.malba.ram] || 0);
const zrnko = () => { const r = nahoda('zrno-dila'), z = new Float32Array(65536); for (let i = 0; i < 65536; i++) z[i] = r.gauss(); return z; };
/* bilineární čtení mapy */
const cti = (a, w, h, fx, fy) => { const X = mez(fx, 0, w - 1.001), Y = mez(fy, 0, h - 1.001), p = X | 0, q = Y | 0, u = X - p, v = Y - q, i = q * w + p; return (a[i] * (1 - u) + a[i + 1] * u) * (1 - v) + (a[i + w] * (1 - u) + a[i + w + 1] * u) * v; };

// ── vitráž ──────────────────────────────────────────────────
function* vitraz(plocha, s, P) {
  const M = predloha(plocha, s, 1200), { W, H, m, w, h, n, K } = M, sp = L.seedCasti(s, 'pozadi'), r = nahoda(sp + '|vitraz'), sila = s.malba.sila / 100, S = (17 + 30 * s.malba.stetec / 100) * m;
  for (const a of K) L.rozmaz(a, w, h, 2);
  yield { faze: 'technika', podil: .74 };
  // dílky jako superpixely: přilnou k obrysům kmenů a cest
  const nx = Math.max(2, Math.round(w / S)), ny = Math.max(2, Math.round(h / S)), N = nx * ny, C = new Float32Array(N * 5), lab = new Int32Array(n), dist = new Float32Array(n), vaha = 34 / S;
  for (let j = 0, i = 0; j < ny; j++) for (let g = 0; g < nx; g++, i++) { const X = mez((g + .5 + (j % 2 - .5) * .5 + r.gauss() * .3) * w / nx | 0, 0, w - 1), Y = mez((j + .5 + r.gauss() * .3) * h / ny | 0, 0, h - 1), q = Y * w + X; C.set([X, Y, K[0][q], K[1][q], K[2][q]], i * 5); }
  for (let it = 0; it < 6; it++) {
    dist.fill(1e9); const R = Math.ceil(S * 1.7);
    for (let i = 0; i < N; i++) { const o = i * 5, cx = C[o], cy = C[o + 1], a = C[o + 2], b = C[o + 3], c = C[o + 4], y1 = Math.min(h - 1, cy + R | 0), x0 = Math.max(0, cx - R | 0), x1 = Math.min(w - 1, cx + R | 0);
      for (let y = Math.max(0, cy - R | 0); y <= y1; y++) for (let q = x0, g = y * w + x0; q <= x1; q++, g++) { const dx = (q - cx) * vaha, dy = (y - cy) * vaha, d0 = K[0][g] - a, d1 = K[1][g] - b, d2 = K[2][g] - c, d = dx * dx + dy * dy + d0 * d0 * .5 + d1 * d1 + d2 * d2 * .35; if (d < dist[g]) { dist[g] = d; lab[g] = i; } } }
    const A = new Float64Array(N * 6); for (let y = 0, g = 0; y < h; y++) for (let q = 0; q < w; q++, g++) { const o = lab[g] * 6; A[o] += q; A[o + 1] += y; A[o + 2] += K[0][g]; A[o + 3] += K[1][g]; A[o + 4] += K[2][g]; A[o + 5]++; }
    for (let i = 0; i < N; i++) { const c = A[i * 6 + 5]; if (c) for (let j = 0; j < 5; j++) C[i * 5 + j] = A[i * 6 + j] / c; }
    yield { faze: 'technika', podil: .75 + it * .012 };
  }
  // souvislé kusy, střípky a příliš podobní sousedé se spojí
  const spoj = (max, prah) => {
    const ko = new Int32Array(n).fill(-1), zas = new Int32Array(n), I = []; for (let g0 = 0; g0 < n; g0++) { if (ko[g0] >= 0) continue; const id = I.length, L0 = lab[g0], z = [0, 0, 0, 0]; let v = 0; zas[v++] = g0; ko[g0] = id; while (v) { const g = zas[--v], q = g % w; z[0] += K[0][g]; z[1] += K[1][g]; z[2] += K[2][g]; z[3]++; for (const e of [q ? g - 1 : -1, q < w - 1 ? g + 1 : -1, g - w, g + w]) if (e >= 0 && e < n && ko[e] < 0 && lab[e] === L0) { ko[e] = id; zas[v++] = e; } } I.push(z); }
    const rod = I.map((_, i) => i), koren = i => { while (rod[i] !== i) i = rod[i] = rod[rod[i]]; return i; }, hrany = new Map(), roz = (a, b) => { const A = I[a], B = I[b]; return Math.sqrt((A[0] / A[3] - B[0] / B[3]) ** 2 * .5 + (A[1] / A[3] - B[1] / B[3]) ** 2 + (A[2] / A[3] - B[2] / B[3]) ** 2 * .35); };
    for (let y = 0, g = 0; y < h; y++) for (let q = 0; q < w; q++, g++) for (const e of [q < w - 1 ? g + 1 : g, y < h - 1 ? g + w : g]) if (ko[e] !== ko[g]) { const a = Math.min(ko[g], ko[e]), b = Math.max(ko[g], ko[e]), kl = a * 1048576 + b; hrany.set(kl, (hrany.get(kl) || 0) + 1); }
    const E = [...hrany].map(([kl, d]) => [Math.floor(kl / 1048576), kl % 1048576, d]), sluc = (a, b) => { rod[b] = a; for (let j = 0; j < 4; j++) I[a][j] += I[b][j]; }, mala = S * S * .3;
    for (let k = 0; k < 4; k++) { const nej = new Map(); for (const [a0, b0, d] of E) { const a = koren(a0), b = koren(b0); if (a === b) continue; for (const [p, q] of [[a, b], [b, a]]) if (I[p][3] < mala) { const v = roz(p, q) - d * .4, o = nej.get(p); if (!o || v < o[0]) nej.set(p, [v, q]); } } if (!nej.size) break; for (const [p, [, q]] of nej) { const a = koren(q), b = koren(p); if (a !== b) sluc(a, b); } }
    for (const [v, a0, b0] of E.map(([a, b]) => [roz(koren(a), koren(b)), a, b]).sort((p, q) => p[0] - q[0])) { if (v > prah) break; const a = koren(a0), b = koren(b0); if (a !== b && I[a][3] + I[b][3] < max && roz(a, b) < prah) sluc(a, b); }
    for (let g = 0; g < n; g++) lab[g] = koren(ko[g]); return I;
  };
  spoj(S * S * 4.2, 13 + 8 * s.malba.stetec / 100);
  // vyhlazení obrysů: rozhoduje většina v okolí
  for (const kr of [3, 3, 2, 2, 1, 1]) { const o2 = 2 * kr, z = lab.slice(); for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) { const g = y * w + q, a = z[g]; if (q < o2 || y < o2 || q >= w - o2 || y >= h - o2) { lab[g] = z[mez(y, o2, h - 1 - o2) * w + mez(q, o2, w - 1 - o2)]; continue; } if (z[g - o2] === a && z[g + o2] === a && z[g - o2 * w] === a && z[g + o2 * w] === a) continue; let nej = a, nc = 0; const vid = []; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j < 7) vid.push(z[g + (j * w + i) * kr]); for (const b of new Set(vid)) { let c = 0; for (const e of vid) if (e === b) c++; if (c > nc || (c === nc && b === a)) { nc = c; nej = b; } } lab[g] = nej; } }
  const I = spoj(S * S * .4, 0); yield { faze: 'technika', podil: .84 };
  // vzdálenost od nejbližší spáry (v jednotkách), lehce vyhlazená
  const d = new Float32Array(n).fill(1e4); for (let y = 0, g = 0; y < h; y++) for (let q = 0; q < w; q++, g++) if ((q < w - 1 && lab[g + 1] !== lab[g]) || (y < h - 1 && lab[g + w] !== lab[g])) { d[g] = .5; if (q < w - 1 && lab[g + 1] !== lab[g]) d[g + 1] = Math.min(d[g + 1], .5); if (y < h - 1 && lab[g + w] !== lab[g]) d[g + w] = Math.min(d[g + w], .5); }
  const u2 = Math.SQRT2; for (let y = 0, g = 0; y < h; y++) for (let q = 0; q < w; q++, g++) { let v = d[g]; if (q) v = Math.min(v, d[g - 1] + 1); if (y) { v = Math.min(v, d[g - w] + 1); if (q) v = Math.min(v, d[g - w - 1] + u2); if (q < w - 1) v = Math.min(v, d[g - w + 1] + u2); } d[g] = v; }
  for (let y = h - 1, g = n - 1; y >= 0; y--) for (let q = w - 1; q >= 0; q--, g--) { let v = d[g]; if (q < w - 1) v = Math.min(v, d[g + 1] + 1); if (y < h - 1) { v = Math.min(v, d[g + w] + 1); if (q < w - 1) v = Math.min(v, d[g + w + 1] + u2); if (q) v = Math.min(v, d[g + w - 1] + u2); } d[g] = v; }
  L.rozmaz(d, w, h, 1); for (let g = 0; g < n; g++) d[g] /= m;
  // sklo: barva dílku, trocha malby (rozmazaná předloha), šlíry a prosvítající světlo
  const skla = I.map((z, i) => { if (!z[3] ) return null; const q = nahoda(sp + '|sklo' + i), c = [0, 1, 2].map(j => z[j] / z[3]), j = (c[0] * .3 + c[1] * .59 + c[2] * .11) / 255; return { c: posunBarvu(c, q.gauss() * 7, 1.15 + .85 * sila, mez(.1 + .16 * (1 - j) + q.gauss() * .09, -.2, .5)), a: q() * 3.14, f: q() * 90 }; });
  for (const a of K) L.rozmaz(a, w, h, Math.max(2, Math.round(4 * m))); const S1 = sum2(sp + '|slir'), Z = zrnko(), pw = plocha.width, ph = plocha.height, sx = pw / W, x = plocha.getContext('2d'), vyr = L.vyrez(s), vs = vsazeni(s), hw = 2 + .028 * S / m, pl = s.malba.plasticita / 100, zr = s.malba.platno / 100, sv = P.SV, VK = 6, gw = Math.ceil(pw / VK) + 2;
  x.setTransform(1, 0, 0, 1, 0, 0);
  for (let y0 = 0; y0 < ph; y0 += PAS) {
    const vv = Math.min(PAS, ph - y0), im = x.createImageData(pw, vv), D = im.data; let sl = null, slY = -1;
    for (let y = 0, i = 0; y < vv; y++) { const Y = (y + y0 + .5) / sx, my = Y * m - .5; if (((y + y0) / VK | 0) !== slY) { slY = (y + y0) / VK | 0; sl = new Float32Array(gw); for (let q = 0; q < gw; q++) { const X = q * VK / sx, g = lab[mez(Y * m | 0, 0, h - 1) * w + mez(X * m | 0, 0, w - 1)], G = skla[g] || { a: 0, f: 0 }, a = X * Math.cos(G.a) + Y * Math.sin(G.a), b = Y * Math.cos(G.a) - X * Math.sin(G.a); sl[q] = S1.fbm(a / 16 + G.f, b / 95, 2) * .16 + S1(X / 210, Y / 210) * .12; } }
      for (let q = 0; q < pw; q++, i += 4) {
        const X = (q + .5) / sx, mx = X * m - .5, okr = (vyr ? vyr.dovnitr(X, Y) : Math.min(X, W - X, Y, H - Y) - vs) - 3.4; let v = cti(d, w, h, mx, my), t = v / hw; const to = okr / 6; if (to < t) t = to;
        if (t < 1) {      // olovo: zaoblený profil se světlem shora zleva
          const e = 1.2 * m, gx = to < v / hw ? 0 : (cti(d, w, h, mx + e, my) - cti(d, w, h, mx - e, my)) / 2.4, gy = to < v / hw ? 0 : (cti(d, w, h, mx, my + e) - cti(d, w, h, mx, my - e)) / 2.4, u = Math.max(0, t), svt = (-gx * .6 - gy * .8) * u, z = Z[(X * 1.7 & 255) * 256 + (Y * 1.7 & 255)] * 5, j = 30 + 20 * (1 - u * u) + pl * (svt > 0 ? svt * 120 : svt * 26) + z, a = mez((1 - t) * hw * sx + .1, 0, 1); D[i] = j; D[i + 1] = j * .99; D[i + 2] = j * 1.06; D[i + 3] = 255; if (a >= 1 || to < v / hw) continue;
          const G = skla[lab[mez(my + .5 | 0, 0, h - 1) * w + mez(mx + .5 | 0, 0, w - 1)]]; if (G) for (let p = 0; p < 3; p++) D[i + p] = lerp(G.c[p] * .72, D[i + p], a); continue;
        }
        const gg = mez(my + .5 | 0, 0, h - 1) * w + mez(mx + .5 | 0, 0, w - 1), G = skla[lab[gg]], k = (q / VK) | 0, f = q / VK - k, st = sl[k] * (1 - f) + sl[k + 1] * f, spina = 1 - .34 * Math.exp(-(t - 1) * hw / 3.4), dal = Math.hypot(X - sv.x, Y - sv.y) / Math.max(W, H), zare = 1.02 + .2 * Math.exp(-dal * dal * 5) + st * (.7 + .6 * zr), bub = Z[(X * 2.1 & 255) * 256 + (Y * 2.1 & 255)], b2 = bub > 1.45 ? 1 + .16 * zr : 1;
        for (let p = 0; p < 3; p++) D[i + p] = (G.c[p] * .74 + K[p][gg] * .3) * spina * zare * b2 + 4; D[i + 3] = 255;
      } }
    x.putImageData(im, 0, y0); yield { faze: 'technika', podil: .86 + .1 * (y0 + vv) / ph };
  }
}

// ── mozaika ─────────────────────────────────────────────────
function* mozaika(plocha, s, P) {
  const M = predloha(plocha, s, 960), { W, H, m, w, h, n, K } = M, sp = L.seedCasti(s, 'pozadi'), r = nahoda(sp + '|mozaika'), sila = s.malba.sila / 100, a = 8.5 + 13 * s.malba.stetec / 100, A = a * m, Sm = smery(M, s, a * .55);
  const nx = Math.round(W / a), ny = Math.round(H / a), N = nx * ny, cx = new Float32Array(N), cy = new Float32Array(N), u = new Float32Array(N), vel = new Float32Array(N), lab = new Int32Array(n), dist = new Float32Array(n);
  for (let j = 0, i = 0; j < ny; j++) for (let g = 0; g < nx; g++, i++) { cx[i] = (g + .5 + r.gauss() * .35) * w / nx; cy[i] = (j + .5 + r.gauss() * .35) * h / ny; }
  // hrany jsou tabu: kamínky se od nich odsunou, a tak obrys sleduje spára
  const mez0 = 30, hrana = Sm.hr; let suma = null;
  for (let it = 0; it < 9; it++) {
    dist.fill(1e9); lab.fill(-1); const R = A * 1.35;
    for (let i = 0; i < N; i++) { const t = u[i] = Sm.uhel(cx[i], cy[i]), co = Math.cos(t), si = Math.sin(t), x0 = Math.max(0, cx[i] - R | 0), x1 = Math.min(w - 1, cx[i] + R | 0), y1 = Math.min(h - 1, cy[i] + R | 0);
      for (let y = Math.max(0, cy[i] - R | 0); y <= y1; y++) for (let q = x0, g = y * w + x0; q <= x1; q++, g++) { const dx = q - cx[i], dy = y - cy[i], p = Math.abs(dx * co + dy * si), o = Math.abs(dy * co - dx * si), v = (p > o ? p : o) + (p + o) * .02; if (v < dist[g]) { dist[g] = v; lab[g] = i; } } }
    suma = new Float64Array(N * 6); for (let y = 0, g = 0; y < h; y++) for (let q = 0; q < w; q++, g++) { const i = lab[g]; if (i < 0) continue; const o = i * 6, v = it < 8 && hrana[g] > mez0 ? .04 : 1; suma[o] += q * v; suma[o + 1] += y * v; suma[o + 2] += v; suma[o + 3] += K[0][g] * v; suma[o + 4] += K[1][g] * v; suma[o + 5] += K[2][g] * v; }
    if (it < 8) for (let i = 0; i < N; i++) { const v = suma[i * 6 + 2]; if (v > .5) { cx[i] = suma[i * 6] / v; cy[i] = suma[i * 6 + 1] / v; } }
    yield { faze: 'technika', podil: .74 + it * .012 };
  }
  for (let i = 0; i < N; i++) vel[i] = mez(Math.sqrt(suma[i * 6 + 2]) / A, .55, 1.12);
  // spárovačka
  const x = plocha.getContext('2d'), sx = plocha.width / W, spara = michej(P.kura[1], [70, 64, 60], .7), pl = s.malba.plasticita / 100, zr = s.malba.platno / 100; x.setTransform(sx, 0, 0, sx, 0, 0); x.globalAlpha = 1; x.fillStyle = css(spara); x.fillRect(0, 0, W, H);
  { const q = nahoda(sp + '|spara'); for (let i = 0; i < W * H / 130 * zr * 2; i++) { x.globalAlpha = .4; x.fillStyle = css(svetlost(spara, q.gauss() * .5)); x.fillRect(q() * W, q() * H, q.mezi(.5, 1.7), q.mezi(.5, 1.7)); } }
  const Lx = -.6, Ly = -.8, por = Array.from({ length: N }, (_, i) => i); for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [por[i], por[j]] = [por[j], por[i]]; }
  const cesta = b => { x.beginPath(); x.moveTo(b[0], b[1]); x.lineTo(b[2], b[3]); x.lineTo(b[4], b[5]); x.lineTo(b[6], b[7]); x.closePath(); };
  for (let k = 0; k < N; k++) {
    const i = por[k], o = i * 6, v = suma[o + 2]; if (v < 2) continue; const q = nahoda(sp + '|kamen' + i), X = cx[i] / m, Y = cy[i] / m, t = u[i] + q.gauss() * .07, hs = a * vel[i] * .455, co = Math.cos(t), si = Math.sin(t), po = 1 + q.gauss() * .1, b = [];
    for (const [p, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const e = p * hs * po * (1 + q.gauss() * .09), f = z * hs / po * (1 + q.gauss() * .09); b.push(X + e * co - f * si, Y + e * si + f * co); }
    const c = posunBarvu([suma[o + 3] / v, suma[o + 4] / v, suma[o + 5] / v], q.gauss() * 9 * sila, 1.06 + .4 * sila, q.gauss() * (.05 + .12 * sila) + .04);
    if (pl) { x.globalAlpha = .42 * pl; x.fillStyle = 'rgb(14,10,10)'; cesta(b.map((e, j) => e + (j % 2 ? 1.5 : 1.1) * a / 14)); x.fill(); }
    x.globalAlpha = 1; x.fillStyle = css(c); cesta(b); x.fill();
    { const f = q.mezi(-.5, .5); x.globalAlpha = .35; x.fillStyle = css(svetlost(c, q.gauss() * .22)); x.beginPath(); x.moveTo(b[0], b[1]); x.lineTo(lerp(b[2], b[4], .5 + f), lerp(b[3], b[5], .5 + f)); x.lineTo(b[6], b[7]); x.fill(); }      // lom kamene
    if (pl) for (let j = 0; j < 4; j++) { const p = j * 2, e = (p + 2) % 8, dx = b[e] - b[p], dy = b[e + 1] - b[p + 1], dl = Math.hypot(dx, dy) || 1, li = dy / dl * Lx - dx / dl * Ly; x.globalAlpha = mez(Math.abs(li) * .85, 0, 1) * pl; x.strokeStyle = css(svetlost(c, li > 0 ? .55 : -.5)); x.lineWidth = a * .085; x.beginPath(); x.moveTo(b[p] - dy / dl * a * .05, b[p + 1] + dx / dl * a * .05); x.lineTo(b[e] - dy / dl * a * .05, b[e + 1] + dx / dl * a * .05); x.stroke(); }
    if (q() < .09) { x.globalAlpha = .4 * (.4 + pl); x.fillStyle = 'rgb(255,252,240)'; x.beginPath(); x.ellipse(X - hs * .3, Y - hs * .35, hs * .34, hs * .16, t, 0, 7); x.fill(); }      // odlesk smaltu
    if (k % 900 === 899) yield { faze: 'technika', podil: .85 + .1 * k / N, snimek: plocha.width * plocha.height < 4e6 };
  }
  x.globalAlpha = 1;
}

// ── linoryt ─────────────────────────────────────────────────
function* linoryt(plocha, s, P) {
  const M = predloha(plocha, s, 1300), { W, H, m, w, h, n, K } = M, sp = L.seedCasti(s, 'pozadi'), r = nahoda(sp + '|linoryt'), sila = s.malba.sila / 100, hrub = .65 + .9 * s.malba.stetec / 100, Sm = smery(M, s, 5);
  for (const a of K) { L.rozmaz(a, w, h, Math.max(1, Math.round(2.1 * hrub * m))); }
  const t = new Float32Array(n), hist = new Float64Array(256); for (let i = 0; i < n; i++) { t[i] = K[0][i] * .3 + K[1][i] * .59 + K[2][i] * .11; hist[t[i] | 0]++; }
  let a0 = 0, a1 = 255; { let z = 0; for (let i = 0; i < 256; i++) { z += hist[i]; if (z < n * .02) a0 = i; if (z < n * .97) a1 = i; } } for (let i = 0; i < n; i++) t[i] = mez((t[i] - a0) / Math.max(30, a1 - a0), 0, 1);
  // čtyři barevné desky: shluky barev mimo nejtmavší místa
  const vz = []; for (let i = 0; i < 5000; i++) { const g = Math.floor(r() * n); if (t[g] > .24) vz.push([K[0][g], K[1][g], K[2][g]]); } if (vz.length < 8) vz.push(...P.nebe.slice(0, 4), ...P.zeme.slice(0, 4)); const D2 = (a, b) => (a[0] - b[0]) ** 2 * .5 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 * .45;
  let des = [vz[0]]; while (des.length < 5) { let b = -1, k = vz[0]; for (const v of vz) { const d = Math.min(...des.map(q => D2(v, q))) * (.6 + .4 * r()); if (d > b) { b = d; k = v; } } des.push(k); }
  for (let it = 0; it < 12; it++) { const z = des.map(() => [0, 0, 0, 0]); for (const v of vz) { let j = 0, b = 1e9; des.forEach((q, i) => { const d = D2(v, q); if (d < b) { b = d; j = i; } }); z[j][0] += v[0]; z[j][1] += v[1]; z[j][2] += v[2]; z[j][3]++; } des = des.map((q, i) => z[i][3] ? z[i].slice(0, 3).map(v => v / z[i][3]) : q); }
  { let b = 0, k = null; for (const v of vz) { const d = Math.min(...des.map(q => D2(v, q))), sy = Math.max(...v) - Math.min(...v), c = d * (.4 + sy / 160); if (c > b) { b = c; k = v; } } if (k) des.push(k); }      // šestá deska na výrazný detail
  const papir = [246, 239, 224], inkousty = des.map(c => michej(posunBarvu(c, 0, 1.12 + .35 * sila, .05), papir, .06)), klic = svetlost(posunBarvu(P.kura[0], 0, .8, 0), -.35);
  yield { faze: 'technika', podil: .78 };
  // rydlo: čočkovité zářezy vedené podél tvarů; červená = v tmavé desce, zelená = v barevných
  const pw = plocha.width, ph = plocha.height, sx = pw / W, G = L.novePlatno(pw, ph), g = G.getContext('2d', { willReadFrequently: true }), prah = .34 + .16 * sila, N = sum2(sp + '|rydlo'); g.fillStyle = '#000'; g.fillRect(0, 0, pw, ph); g.setTransform(sx, 0, 0, sx, 0, 0); g.globalCompositeOperation = 'lighter';
  const zarez = (X, Y, dl, si) => { const b = []; let a = Sm.uhel(X * m, Y * m), x0 = X - Math.cos(a) * dl / 2, y0 = Y - Math.sin(a) * dl / 2; for (let j = 0; j < 6; j++) { b.push([x0, y0, a]); let c = Sm.uhel(x0 * m, y0 * m); if (Math.cos(c - a) < 0) c += Math.PI; a += Math.atan2(Math.sin(c - a), Math.cos(c - a)) * .7; x0 += Math.cos(a) * dl / 5; y0 += Math.sin(a) * dl / 5; } g.beginPath(); b.forEach(([p, q, c], j) => { const v = Math.sin(Math.PI * Math.pow(j / 5, .7)) * si / 2; g[j ? 'lineTo' : 'moveTo'](p - Math.sin(c) * v, q + Math.cos(c) * v); }); for (let j = 5; j >= 0; j--) { const [p, q, c] = b[j], v = Math.sin(Math.PI * Math.pow(j / 5, .7)) * si / 2; g.lineTo(p + Math.sin(c) * v, q - Math.cos(c) * v); } g.fill(); };
  const roz = 5.4 * hrub, qx = Math.ceil(W / roz), qy = Math.ceil(H / roz); let prace = 0;
  for (let j = 0; j < qy; j++) for (let i = 0; i < qx; i++) {
    const X = (i + r()) * roz, Y = (j + r()) * roz, e = r(), f = r(), c = cti(t, w, h, X * m, Y * m);
    if (c < prah + .05) { const v = hladce(prah * .3, prah, c); if (e < .16 + v * .8 && v > .02) { g.fillStyle = '#f00'; zarez(X, Y, hrub * (13 + 20 * f), hrub * (.9 + 3 * v)); } }
    else if (e < .05 + .3 * Math.max(0, N(X / 120, Y / 120))) { g.fillStyle = '#0f0'; zarez(X, Y, hrub * (10 + 26 * f), hrub * (1 + 2 * f * (c))); }
    if (++prace % 6000 === 0) yield { faze: 'technika', podil: .79 + .08 * j / qy };
  }
  const x = plocha.getContext('2d'), Z = zrnko(), hz = .55 + 1.6 * s.malba.platno / 100, vyr = L.vyrez(s), lem = s.malba.ram === 'platno' ? 34 : vsazeni(s); x.setTransform(1, 0, 0, 1, 0, 0);
  const okraj = sum2(sp + '|okraj');
  for (let y0 = 0; y0 < ph; y0 += PAS) {
    const vv = Math.min(PAS, ph - y0), im = x.createImageData(pw, vv), D = im.data, R = g.getImageData(0, y0, pw, vv).data;
    for (let y = 0, i = 0; y < vv; y++) { const Y = (y + y0 + .5) / sx, my = Y * m - .5; for (let q = 0; q < pw; q++, i += 4) {
      const X = (q + .5) / sx, mx = X * m - .5, zr = Z[(X * 1.9 & 255) * 256 + (Y * 1.9 & 255)], z2 = Z[(X * .7 + 90 & 255) * 256 + (Y * .7 & 255)], bp = 1 - .012 * zr; let c0 = papir[0] * bp, c1 = papir[1] * bp, c2 = papir[2] * bp; D[i + 3] = 255;
      const kr = vyr ? 9 : Math.min(X, W - X, Y, H - Y) - lem + okraj(X / 30, Y / 30) * 1.3;
      if (kr > 0 || !lem) {
        const ox = mx - 1.5 * m, oy = my + 1.1 * m, a = cti(K[0], w, h, ox, oy), b = cti(K[1], w, h, ox, oy), c = cti(K[2], w, h, ox, oy); let j1 = 0, j2 = 0, d1 = 1e9, d2 = 1e9; for (let j = 0; j < des.length; j++) { const e = des[j], d = (a - e[0]) * (a - e[0]) * .5 + (b - e[1]) * (b - e[1]) + (c - e[2]) * (c - e[2]) * .45; if (d < d1) { d2 = d1; j2 = j1; d1 = d; j1 = j; } else if (d < d2) { d2 = d; j2 = j; } }
        const f = mez(.5 + (Math.sqrt(d2) - Math.sqrt(d1)) * .28, .5, 1), I1 = inkousty[j1], I2 = inkousty[j2], bar = (1 - R[i + 1] / 255) * (zr * hz > 1.5 ? .35 : 1) * (.95 + .03 * z2); c0 += (I1[0] * f + I2[0] * (1 - f) - c0) * bar; c1 += (I1[1] * f + I2[1] * (1 - f) - c1) * bar; c2 += (I1[2] * f + I2[2] * (1 - f) - c2) * bar;
        const k = mez((prah - cti(t, w, h, mx, my)) * 40 + .5, 0, 1) * (1 - R[i] / 255) * (z2 * hz > 1.9 ? .45 : .97); c0 += (klic[0] - c0) * k; c1 += (klic[1] - c1) * k; c2 += (klic[2] - c2) * k;
      }
      D[i] = c0; D[i + 1] = c1; D[i + 2] = c2;
    } }
    x.putImageData(im, 0, y0); yield { faze: 'technika', podil: .88 + .1 * (y0 + vv) / ph };
  }
}

L.DILA = { vitraz, mozaika, linoryt };
})(typeof self !== 'undefined' ? self : globalThis);
