/* Malovaný les – výtvarná technika: hotový podklad se znovu „přemaluje“ tahy štětce, které sledují tvary v obraze.
   Kde je klid (obloha, zem), jdou tahy široké; u větví a stébel tenké a vedené podél hrany. Tah končí, jakmile by přejel
   do jiné barvy. Zároveň se skládá výška nánosu (jeden bajt na pixel), z níž pak malba.js počítá světlo na barvě.
   LES.premaluj(plocha, s, detail) je generátor jako LES.maluj a vrací výškovou mapu (Uint8Array o velikosti plochy) nebo null. */
(function (root) {
'use strict';
const L = root.LES, { nahoda, sum2, mez, hladce, css } = L;
/* r = poloměry štětců v jednotkách od nejširšího; delka = délka tahu v násobcích r; stetin na jednotku šířky; kryti; jas/barva = kolísání; nanos = plastičnost barvy */
const TECHNIKY = {
  olej: { r: [15, 8, 4.2, 2.1], delka: 5.2, stetin: 1.05, kryti: .86, jas: .085, barva: 7, prah: 19, nanos: 1 },
  impasto: { r: [19, 11, 6.2, 3.3], delka: 3.6, stetin: .85, kryti: .96, jas: .12, barva: 11, prah: 27, nanos: 1.35 },
  akvarel: { r: [26, 14, 7, 3], delka: 3.2, stetin: 0, kryti: .4, jas: .05, barva: 6, prah: 22, nanos: 0 },
  pastel: { r: [9, 5.5, 3.2, 1.9], delka: 6.5, stetin: 1.3, kryti: .74, jas: .13, barva: 12, prah: 22, nanos: .8 },
  body: { r: [5.4, 4.2, 3.2, 2.2], delka: 0, stetin: 0, kryti: .93, jas: .12, barva: 26, prah: 20, nanos: .7 }
};

function rozmaz(a, w, h, r) {     // dvojí průměrování ve čtverci = přibližně Gauss
  const b = new Float32Array(a.length), n = 2 * r + 1;
  for (let k = 0; k < 2; k++) {
    for (let y = 0; y < h; y++) { let z = 0; const o = y * w; for (let i = -r; i <= r; i++) z += a[o + mez(i, 0, w - 1)]; for (let x = 0; x < w; x++) { b[o + x] = z / n; z += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let z = 0; for (let i = -r; i <= r; i++) z += b[mez(i, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = z / n; z += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}

function* premaluj(plocha, s, detail) {
  const T = TECHNIKY[s.malba.technika]; if (!T || !s.malba.sila) return null;
  const { W, H } = L.rozmery(s), sila = s.malba.sila / 100, sx = plocha.width / W, x = plocha.getContext('2d');
  // předloha pro vzorkování barev: vždy stejně velká, aby náhled a export dostaly tytéž tahy
  const mm = 1500 / Math.max(W, H), mw = Math.round(W * mm), mh = Math.round(H * mm), pm = L.novePlatno(mw, mh), px = pm.getContext('2d', { willReadFrequently: true });
  px.imageSmoothingQuality = 'high'; px.drawImage(plocha, 0, 0, mw, mh); const D = px.getImageData(0, 0, mw, mh).data;
  // směr a síla hran v poloviční velikosti
  const w = mw >> 1, h = mh >> 1, l = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let q = 0; q < w; q++, i++) { let z = 0; for (const o of [0, 4, mw * 4, mw * 4 + 4]) { const j = (y * 2 * mw + q * 2) * 4 + o; z += D[j] * .3 + D[j + 1] * .59 + D[j + 2] * .11; } l[i] = z / 4; }
  const xx = new Float32Array(w * h), yy = new Float32Array(w * h), xy = new Float32Array(w * h), hr = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let q = 1; q < w - 1; q++) { const i = y * w + q, gx = l[i + 1] - l[i - 1], gy = l[i + w] - l[i - w]; xx[i] = gx * gx; yy[i] = gy * gy; xy[i] = gx * gy; hr[i] = Math.min(70, Math.hypot(gx, gy)); }
  const sir = [T.r[0], T.r[1], T.r[2]].map(r => Math.max(1, Math.round(r * mm / 4 * 1.1)));
  const klid = sir.map(r => rozmaz(Float32Array.from(hr), w, h, r));     // neklid v okolí štětce dané šířky
  rozmaz(xx, w, h, 2); rozmaz(yy, w, h, 2); rozmaz(xy, w, h, 2);
  yield { faze: 'technika', podil: .72 };

  const r = nahoda(L.seedCasti(s, 'pozadi') + '|technika'), N = sum2(L.seedCasti(s, 'pozadi') + '|smertahu'), stet = .6 + .8 * s.malba.stetec / 100;
  const bod = (X, Y) => (mez(Y * mm | 0, 0, mh - 1) * mw + mez(X * mm | 0, 0, mw - 1)) * 4;
  const pul = (X, Y) => mez(Y * mm / 2 | 0, 0, h - 1) * w + mez(X * mm / 2 | 0, 0, w - 1);
  function smer(X, Y) {
    const i = pul(X, Y), a = xx[i], b = yy[i], c = xy[i], d = Math.hypot(a - b, 2 * c), t = d / (a + b + 9);    // t = jak jasný směr tu je
    const hrana = .5 * Math.atan2(2 * c, a - b) + Math.PI / 2, volny = s.malba.technika === 'pastel' ? .95 + .35 * N(X / 300, Y / 300) : N(X / 170, Y / 170) * 2.4 + .3;
    const v = mez((t - .16) * 3.2, 0, 1), cx = Math.cos(2 * hrana) * v + Math.cos(2 * volny) * (1 - v), sy = Math.sin(2 * hrana) * v + Math.sin(2 * volny) * (1 - v);
    return .5 * Math.atan2(sy, cx);
  }
  // štětec píše rovnou do pixelů (barva i výška nánosu najednou) – proti čarám na plátně mnohonásobně rychlejší
  const pw = plocha.width, ph = plocha.height, obr = x.getImageData(0, 0, pw, ph), relief = s.malba.plasticita > 0 && T.nanos > 0, V = relief ? new Uint8Array(pw * ph).fill(96) : null, st = stetce(obr.data, V, pw, ph, T);
  const ukazat = pw * ph < 4e6, prah = T.prah * (.55 + .8 * sila), hran = [4.2, 7.5, 13].map(q => q * (.5 + sila) * (s.malba.technika === 'impasto' ? 1.35 : 1));
  const kryti = T.kryti * (.55 + .45 * sila), det = Math.max(.45, detail || 1), cary = new Float64Array(64); let praci = 0;
  for (let vr = 0; vr < 4; vr++) {
    const R = T.r[vr] * stet, roz = R * (T.delka ? (vr === 3 ? 1.2 : 1) : .92) / Math.sqrt(det), nx = Math.ceil(W / roz), ny = Math.ceil(H / roz), n = nx * ny;
    const nsd = (a, b) => b ? nsd(b, a % b) : a, kr = nsd(7919, n) === 1 ? 7919 : nsd(7927, n) === 1 ? 7927 : 1; let i = Math.floor(r() * n);
    for (let c = 0; c < n; c++) {      // body mřížky v promíchaném pořadí, ať tahy neleží v řadách
      i = (i + kr) % n; const X = ((i % nx) + r()) * roz, Y = (Math.floor(i / nx) + r()) * roz, nah = r(); if (X > W || Y > H) continue;
      const p = pul(X, Y);
      // nejširší štětec, který tu nic nerozmaže
      let vhodna = 3; for (let q = 0; q < 3; q++) if (klid[q][p] < hran[q]) { vhodna = q; break; }
      if (vr < vhodna || vr > vhodna + 1 || (vr === vhodna + 1 && nah > .3)) continue;
      const o = bod(X, Y), c0 = D[o], c1 = D[o + 1], c2 = D[o + 2], jas = 1 + r.gauss() * T.jas * 2, B = T.barva * sila, b0 = c0 * jas + r.gauss() * B, b1 = c1 * jas + r.gauss() * B * .7, b2 = c2 * jas + r.gauss() * B;
      if (++praci % 2500 === 0) { if (ukazat) x.putImageData(obr, 0, 0); yield { faze: 'technika', podil: .72 + .17 * (vr + c / n) / 4, snimek: ukazat }; }
      if (!T.delka) { const q = R * r.mezi(.42, .72); st.tecka(X * sx, Y * sx, q * 1.12 * sx, q * sx, r() * 3, b0, b1, b2, kryti); continue; }     // pointilismus
      // dráha: od bodu na obě strany po hraně, dokud barva drží
      const K = R * .85, max = Math.max(2, Math.round(T.delka * r.mezi(.45, 1.15) / .85 / 2)), a0 = smer(X, Y), meze = prah + vr * 3; let od = 32, po = 32; cary[32] = X * sx; cary[33] = Y * sx;
      for (const z of [1, -1]) {
        let qx = X, qy = Y, a = z > 0 ? a0 : a0 + Math.PI;
        for (let j = 0; j < Math.min(7, max); j++) {
          let b = smer(qx, qy); if (Math.cos(b - a) < 0) b += Math.PI; a = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * .8; qx += Math.cos(a) * K; qy += Math.sin(a) * K;
          const g = bod(qx, qy); if (Math.abs(D[g] - c0) * .5 + Math.abs(D[g + 1] - c1) * .8 + Math.abs(D[g + 2] - c2) * .4 > meze) break;
          if (z > 0) { po += 2; cary[po] = qx * sx; cary[po + 1] = qy * sx; } else { od -= 2; cary[od] = qx * sx; cary[od + 1] = qy * sx; }
        }
      }
      if (po === od) { const k = R * .6; od = 32; po = 34; cary[32] = (X - Math.cos(a0) * k) * sx; cary[33] = (Y - Math.sin(a0) * k) * sx; cary[34] = (X + Math.cos(a0) * k) * sx; cary[35] = (Y + Math.sin(a0) * k) * sx; }
      st.tah(cary, od, po, R * (T.stetin ? r.mezi(.95, 1.5) : r.mezi(1.1, 1.9)) * sx / 2, b0, b1, b2, kryti * (.86 + .14 * r()), r() * 64 | 0, 84 - vr * 5 + 40 * r());
    }
  }
  x.setTransform(1, 0, 0, 1, 0, 0); x.putImageData(obr, 0, 0); x.setTransform(sx, 0, 0, sx, 0, 0); x.lineCap = 'butt'; x.globalAlpha = 1;
  return V;
}

/* Štětec nad polem pixelů. tah: lomená dráha [x, y…] v pixelech, poloviční šířka hw; napříč tahem leží štětiny (hřeben světlosti,
   výšky a nestejných konců), k okrajům a na konci tahu se barva vyhrnuje. Úseky na sebe navazují osami úhlů, nic se nemaluje dvakrát. */
const HREBEN = 64;
function hrebeny(T) {
  const r = nahoda('stetiny' + T.stetin), b = new Float32Array(64 * (HREBEN + 1)), z = new Float32Array(64 * (HREBEN + 1)), k = new Float32Array(64 * (HREBEN + 1));
  const rada = (o, po, hrub, jem) => { const A = Array.from({ length: hrub + 2 }, () => r.gauss()), B = Array.from({ length: jem + 2 }, () => r.gauss()); for (let i = 0; i <= HREBEN; i++) { const f = (n, C) => { const u = i / (HREBEN + 1) * n, j = u | 0; return C[j] + (C[j + 1] - C[j]) * (u - j); }; po[o + i] = f(hrub, A) * .55 + f(jem, B) * .6; } };
  for (let j = 0; j < 64; j++) { const o = j * (HREBEN + 1), n = Math.round(12 * T.stetin) + 4; rada(o, b, 5, n * 2); rada(o, z, 4, n); rada(o, k, 4, n); for (let i = 0; i <= HREBEN; i++) { z[o + i] = mez(.5 + z[o + i] * .5, 0, 1.3); k[o + i] = mez(.55 + k[o + i] * .6, 0, 1.6); b[o + i] = mez(b[o + i], -1.6, 1.6); } }
  return { b, z, k };
}
function stetce(D, V, w, h, T) {
  const { b: HB, z: HZ, k: HK } = hrebeny(T), jas = T.jas * 1.25, nx = new Float64Array(32), ny = new Float64Array(32), vod = !T.stetin, vh = 40 * T.nanos;
  function tah(C, od, po, hw, c0, c1, c2, kry, hreb, vyska) {
    const n = (po - od) / 2, HO = hreb * (HREBEN + 1), uz = Math.min(1, hw * 2), hr = Math.max(.5, hw), hp = hr + .5; kry *= uz;
    let cel = 0; for (let j = 0; j < n; j++) cel += Math.hypot(C[od + j * 2 + 2] - C[od + j * 2], C[od + j * 2 + 3] - C[od + j * 2 + 1]); if (!(cel > 0)) return;
    for (let j = 0; j <= n; j++) { const a = od + Math.max(0, j - 1) * 2, b = od + Math.min(n, j + 1) * 2, dx = C[b] - C[a], dy = C[b + 1] - C[a + 1], d = Math.hypot(dx, dy) || 1; nx[j] = -dy / d; ny[j] = dx / d; }
    const kap = vod ? hr : Math.min(hr * 1.1, cel * .3), kon = hr * .55; let S0 = 0;
    for (let j = 0; j < n; j++) {
      const p = od + j * 2, ax = C[p], ay = C[p + 1], bx = C[p + 2], by = C[p + 3], d = Math.hypot(bx - ax, by - ay); if (d < 1e-6) continue; const tx = (bx - ax) / d, ty = (by - ay) / d;
      const x0 = ax + nx[j] * hp, y0 = ay + ny[j] * hp, x1 = bx + nx[j + 1] * hp, y1 = by + ny[j + 1] * hp, x2 = bx - nx[j + 1] * hp, y2 = by - ny[j + 1] * hp, x3 = ax - nx[j] * hp, y3 = ay - ny[j] * hp;
      const ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2, y3) - .5)), yb = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2, y3) - .5) - 1);
      for (let y = ya; y <= yb; y++) {
        const yc = y + .5; let lo = 1e9, hi = -1e9, q;
        if ((y0 <= yc) !== (y1 <= yc)) { q = x0 + (x1 - x0) * (yc - y0) / (y1 - y0); if (q < lo) lo = q; if (q > hi) hi = q; }
        if ((y1 <= yc) !== (y2 <= yc)) { q = x1 + (x2 - x1) * (yc - y1) / (y2 - y1); if (q < lo) lo = q; if (q > hi) hi = q; }
        if ((y2 <= yc) !== (y3 <= yc)) { q = x2 + (x3 - x2) * (yc - y2) / (y3 - y2); if (q < lo) lo = q; if (q > hi) hi = q; }
        if ((y3 <= yc) !== (y0 <= yc)) { q = x3 + (x0 - x3) * (yc - y3) / (y0 - y3); if (q < lo) lo = q; if (q > hi) hi = q; }
        const xa = Math.max(0, Math.ceil(lo - .5)), xb = Math.min(w - 1, Math.ceil(hi - .5) - 1); if (xb < xa) continue;
        const ry = yc - ay; let i = y * w + xa, rx = xa + .5 - ax;
        for (let X = xa; X <= xb; X++, i++, rx++) {
          const t = (ry * tx - rx * ty) / hr, at = t < 0 ? -t : t, sl = S0 + rx * tx + ry * ty; let al = (1 - at) * hr + .5; if (al <= 0) continue; if (al > 1) al = 1;
          const g = HO + (at >= 1 ? (t < 0 ? 0 : HREBEN) : ((t * .5 + .5) * HREBEN) | 0); let e0, e1;
          if (vod) e0 = e1 = at < 1 ? (1 - Math.sqrt(1 - at * at)) * kap : kap; else { e0 = HZ[g] * kap; e1 = HK[g] * kap; }
          const k0 = sl - e0 + .5, k1 = cel - e1 - sl + .5; if (k0 <= 0 || k1 <= 0) continue; if (k0 < 1) al *= k0; if (k1 < 1) al *= k1;
          const hb = HB[g], f = 1 + hb * jas; let a = al * kry; if (!vod) a *= 1 - .3 * sl / cel * (hb > 0 ? hb : -hb);
          const m = i * 4; D[m] += (c0 * f - D[m]) * a; D[m + 1] += (c1 * f - D[m + 1]) * a; D[m + 2] += (c2 * f - D[m + 2]) * a;
          if (V) { let vy = vyska + hb * vh; if (at > .74) vy += (at - .74) * 130; if (k1 < kon) vy += (1 - k1 / kon) * 62; V[i] += (vy - V[i]) * al * .86; }
        }
      }
      S0 += d;
    }
  }
  function tecka(X, Y, a, b, u, c0, c1, c2, kry) {
    const uz = Math.min(1, a * b * 3); a = Math.max(.6, a); b = Math.max(.6, b); const cu = Math.cos(u), su = Math.sin(u), ya = Math.max(0, Math.floor(Y - a)), yb = Math.min(h - 1, Math.ceil(Y + a)), xa = Math.max(0, Math.floor(X - a)), xb = Math.min(w - 1, Math.ceil(X + a)); kry *= uz;
    for (let y = ya; y <= yb; y++) for (let q = xa, i = y * w + xa; q <= xb; q++, i++) {
      const dx = q + .5 - X, dy = y + .5 - Y, p = (dx * cu + dy * su) / a, o = (dy * cu - dx * su) / b, d = Math.sqrt(p * p + o * o); let al = (1 - d) * b + .5; if (al <= 0) continue; if (al > 1) al = 1;
      const m = i * 4, k = al * kry; D[m] += (c0 - D[m]) * k; D[m + 1] += (c1 - D[m + 1]) * k; D[m + 2] += (c2 - D[m + 2]) * k; if (V) V[i] += (70 + 90 * (1 - d * d) - V[i]) * al * .9;
    }
  }
  return { tah, tecka };
}

/* pixelové dokončení vodových a suchých technik: rozpití okrajů, zrnění pigmentu, papír */
function* papir(plocha, s) {
  const te = s.malba.technika; if (te !== 'akvarel' && te !== 'pastel') return;
  const x = plocha.getContext('2d'), w = plocha.width, h = plocha.height, { W } = L.rozmery(s), sx = w / W, sila = s.malba.sila / 100, S = sum2(L.seedCasti(s, 'pozadi') + '|papir');
  x.setTransform(1, 0, 0, 1, 0, 0);
  // zrno papíru: dlaždice, ať se šum nepočítá pro každý bod
  const G = 256, zr = new Float32Array(G * G), kop = q => Math.min(q, G - q) / G; { const r = nahoda('zrno'); for (let i = 0; i < G * G; i++) zr[i] = r.gauss(); rozmazDlazdici(zr, G, 1); } let mx = 0; for (const q of zr) mx = Math.max(mx, Math.abs(q)); for (let i = 0; i < zr.length; i++) zr[i] /= mx;
  const gk = 1 / Math.max(.55, sx * .62), PAS = 256;
  if (te === 'akvarel') {
    const zdroj = x.getImageData(0, 0, w, h), D = zdroj.data, rr = Math.max(2, Math.round(3.2 * sx)), VK = 12, gw = Math.ceil(w / VK) + 2, gh = Math.ceil(h / VK) + 2, vx = new Float32Array(gw * gh), vy = new Float32Array(gw * gh), sv = new Float32Array(gw * gh);
    for (let j = 0, i = 0; j < gh; j++) for (let g = 0; g < gw; g++, i++) { const X = g * VK / sx, Y = j * VK / sx; vx[i] = (S(X / 34, Y / 34) * 3.4 + S(X / 9, Y / 9 + 50) * 1.3) * sx * sila; vy[i] = (S(X / 34 + 80, Y / 34) * 3.4 + S(X / 9 + 80, Y / 9) * 1.3) * sx * sila; sv[i] = S.fbm(X / 150, Y / 150 + 20, 3); }
    const { H } = L.rozmery(s);
    for (let y0 = 0; y0 < h; y0 += PAS) {
      const vv = Math.min(PAS, h - y0), out = x.createImageData(w, vv), O = out.data;
      for (let y = 0, i = 0; y < vv; y++) for (let q = 0; q < w; q++, i += 4) {
        const Y = y + y0, gx = q / VK, gy = Y / VK, a = gx | 0, b = gy | 0, u = gx - a, t = gy - b, k = b * gw + a, bi = P => (P[k] * (1 - u) + P[k + 1] * u) * (1 - t) + (P[k + gw] * (1 - u) + P[k + gw + 1] * u) * t;
        const X2 = mez(q + bi(vx) | 0, 0, w - 1), Y2 = mez(Y + bi(vy) | 0, 0, h - 1), j = (Y2 * w + X2) * 4, l0 = D[j] * .3 + D[j + 1] * .59 + D[j + 2] * .11;
        let ok = 0; for (const [m, n] of [[rr, 0], [-rr, 0], [0, rr], [0, -rr]]) { const z = (mez(Y2 + n, 0, h - 1) * w + mez(X2 + m, 0, w - 1)) * 4; ok += D[z] * .3 + D[z + 1] * .59 + D[z + 2] * .11; }
        const okraj = mez((ok / 4 - l0) / 60, 0, 1), g = zr[((Y * gk) & 255) * G + ((q * gk) & 255)], sve = bi(sv);
        // hustota pigmentu; k okraji listu barva vyznívá do papíru
        const kr = Math.min(q, w - q, Y, h - Y) / sx, lem = hladce(16, 40, kr + sve * 26), hust = (.86 + okraj * .3 + g * .13 + sve * .22) * lem;
        const pp = 250 + g * 5; O[i] = pp - (252 - D[j]) * hust; O[i + 1] = pp - 2 - (250 - D[j + 1]) * hust; O[i + 2] = pp - 8 - (243 - D[j + 2]) * hust; O[i + 3] = 255;
      }
      x.putImageData(out, 0, y0); yield { faze: 'dokonceni', podil: .9 };
    }
  } else {
    const pod = [58, 52, 60];
    for (let y0 = 0; y0 < h; y0 += PAS) {
      const vv = Math.min(PAS, h - y0), im = x.getImageData(0, y0, w, vv), D = im.data;
      for (let y = 0, i = 0; y < vv; y++) for (let q = 0; q < w; q++, i += 4) { const g = zr[(((y + y0) * gk) & 255) * G + ((q * gk) & 255)], m = hladce(.12, .62, g) * .72 * sila, sv = 1 + Math.max(0, -g) * .22; D[i] = D[i] * sv * (1 - m) + pod[0] * m; D[i + 1] = D[i + 1] * sv * (1 - m) + pod[1] * m; D[i + 2] = D[i + 2] * sv * (1 - m) + pod[2] * m; }
      x.putImageData(im, 0, y0); yield { faze: 'dokonceni', podil: .9 };
    }
  }
}
function rozmazDlazdici(a, G, r) { const b = Float32Array.from(a); for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let z = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) z += b[((y + j + G) % G) * G + (x + i + G) % G]; a[y * G + x] = z; } }

Object.assign(L, { premaluj, papir, rozmaz, TECHNIKY_P: TECHNIKY });
})(typeof self !== 'undefined' ? self : globalThis);
