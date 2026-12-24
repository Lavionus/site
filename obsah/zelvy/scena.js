/* ============================================================
   zelvy/scena.js – obraz noční pláže v pixel artu.

   Svět hry (256×192, nahoře moře, dole silnice) se vejde celý; co na obrazovce zbude,
   zaplní obloha a skály po stranách. Kreslí se do malého plátna, prohlížeč ho zvětší bez rozmazání.

   Pevné vrstvy (obloha, písek s lampami) se počítají jen při změně, moře každý snímek po bodech:
   hloubka → vlny → měsíční cesta → příboj → světélkující plankton (pole „bio“, které zvířata a ruka rozvíří).

   const X = ZelvyScena.vytvor(ZelvyLogika);
   X.nastav(sirka, vyska, dpr, spodek)  → rozměry; X.noc(stav); X.kresli(o); X.sx/sy; X.svet(px, py)
   ============================================================ */
(function () {
'use strict';
const K = window.ZelvyKresby, PI = Math.PI, hyp = Math.hypot, sin = Math.sin, cos = Math.cos, floor = Math.floor, round = Math.round, exp = Math.exp;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const platno = K.platno, sum = K.sum, fbm = K.fbm, h2 = K.h2, BAYER = K.BAYER;
const rgb = (r, g, b) => (255 << 24 | clamp(b, 0, 255) << 16 | clamp(g, 0, 255) << 8 | clamp(r, 0, 255)) >>> 0;
const OKRAJ = 72, NAD = 13;       // místo na tlačítka po straně; kolik oblohy nad světem vždy zůstane

/* bezešvá dlaždice šumu 256×256 (0–255); protažená vodorovně jako vlnky */
function dlazdice(px, py, seed) {
  const T = new Uint8Array(65536), g = (i, j) => h2(((i % px) + px) % px + seed * 57, ((j % py) + py) % py + seed * 131);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const X = x / 256 * px, Y = y / 256 * py, i = floor(X), j = floor(Y), fx = X - i, fy = Y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    T[y * 256 + x] = 255 * ((g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v);
  }
  return T;
}
const VLN1 = dlazdice(14, 48, 1), VLN2 = dlazdice(26, 80, 2), JEMNY = dlazdice(128, 128, 3), KRAJKA = (() => {
  // krajka pěny: hrany buněk
  const T = new Uint8Array(65536), n = 26, b = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) b.push([i + 0.1 + 0.8 * h2(i, j + 7), j + 0.1 + 0.8 * h2(i + 31, j)]);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const X = x / 256 * n, Y = y / 256 * n, i = floor(X), j = floor(Y); let d1 = 9, d2 = 9;
    for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const s = b[((j + q + n) % n) * n + (i + p + n) % n], ddx = s[0] - ((i + p + n) % n) + i + p - X, ddy = s[1] - ((j + q + n) % n) + j + q - Y, d = ddx * ddx + ddy * ddy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    T[y * 256 + x] = 255 * clamp(1 - (Math.sqrt(d2) - Math.sqrt(d1)) * 2.6, 0, 1);
  }
  return T;
})();

const GAUSS = new Float32Array(256).map((_, i) => exp(-((i / 128) ** 2) * 0.9));

/* souhvězdí Želvy: obrys, který se během noci rozsvěcí za zachráněná mláďata (−1…1) */
const SOUHVEZDI = [[0.98, -0.1], [0.72, -0.3], [0.5, -0.12], [0.36, -0.5], [0.02, -0.64], [-0.34, -0.52], [-0.58, -0.16], [-0.86, -0.02], [-0.6, 0.16], [-0.74, 0.62], [-0.46, 0.74], [-0.3, 0.34], [0.04, 0.4], [0.2, 0.8], [0.5, 0.86], [0.44, 0.3], [0.7, 0.12], [0.02, -0.12]];
const SPOJE = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15], [15, 16], [16, 0], [2, 17], [17, 6], [17, 12], [17, 4]];

function vytvor(L) {
  const W = L.W, H = L.H, HOR = L.HORIZONT, DUNA = L.DUNA;
  let cv, ctx, lw = 0, lh = 0, PX = 2, kx = 2, ky = 2, ox = 0, oy = 0, hy = 0;
  let nebe, nebeRano, zem, zemStara, litC, stopy, stG, vodaC, vodaG, vodaI, vodaD, VH = 0, zaplata, zapG, maska, maskaR = 0;
  let vyskaP, albP, wet, edge, hreb, bio, bw = 0, bh = 0, hvezdicky = [], stebla = [], stav = null, prechod = 1, kolik = 16;
  let mracno = null, mesicB = [0, 0, 0], jasPred = 1, pametNoc = '';
  const radA = {};        // hodnoty pro celé řádky vody
  const sx = x => ox + x * kx, sy = y => oy + y * ky;
  const svet = (px, py) => [(px / PX - ox) / kx, (py / PX - oy) / ky];

  /* ---------- rozměry ---------- */
  function rozvrh(cw, ch, spodek) {
    const sir = clamp(cw / ch / 1.4, 1, 1.25), vys = clamp(ch / cw / 0.8, 1, 1.55);
    const vejdi = (a, b) => { let ux = a / W, uy = b / (H + NAD); if (ux > uy * sir) ux = uy * sir; if (uy > ux * vys) uy = ux * vys; return { ux, uy, p: ux * uy }; };
    const A = vejdi(cw - 2 * OKRAJ, ch), B = vejdi(cw, ch - spodek), bok = A.p >= B.p, r = bok ? A : B;
    r.bok = bok; r.x = (cw - W * r.ux) / 2; r.y = ch - (bok ? 0 : spodek) - H * r.uy; return r;
  }
  function nastav(platnoEl, cw, ch, dpr, spodek) {
    cv = platnoEl; ctx = cv.getContext('2d'); dpr = dpr || 1;
    const r = rozvrh(cw, ch, spodek); let n = Math.max(1, Math.ceil(1.3 * dpr)); while (cw * ch / (n / dpr) ** 2 > 236000) n++;
    PX = n / dpr; lw = Math.ceil(cw / PX); lh = Math.ceil(ch / PX); kx = r.ux / PX; ky = r.uy / PX; ox = r.x / PX; oy = r.y / PX; hy = round(sy(HOR));
    cv.width = lw; cv.height = lh; cv.style.width = lw * PX + 'px'; cv.style.height = lh * PX + 'px'; ctx.imageSmoothingEnabled = false;
    zem = platno(lw, lh); zemStara = platno(lw, lh); litC = platno(lw, lh); stopy = platno(lw, lh); stG = stopy.getContext('2d');
    maska = null; kolik = clamp(round((kx + ky) / 2 * 9.6), 13, 28); pametNoc = '';
    r.PX = PX; r.lw = lw; r.lh = lh; r.dpr = dpr; pripravZem(); if (stav) noc(stav); return r;
  }

  /* ---------- písek, duna, silnice: výšky a barvy (bez světla) ---------- */
  function pripravZem() {
    const hR = lh - hy; vyskaP = new Float32Array(lw * hR); albP = new Uint8Array(lw * hR * 3);
  }
  function kresliAlbedo(c) {
    const hR = lh - hy, seed = c.seed % 997;
    const vegB = [[62, 92, 58], [86, 120, 66], [46, 72, 52]];
    for (let j = 0; j < hR; j++) for (let i = 0; i < lw; i++) {
      const wx = (i - ox) / kx, wy = (j + hy - oy) / ky, q = j * lw + i, p = q * 3;
      const n1 = fbm(wx * 0.055 + seed, wy * 0.09), n2 = sum(wx * 0.9 + seed, wy * 0.9);
      const yD = DUNA - 3 + sin(wx * 0.09) * 1.5 + sin(wx * 0.23 + 1);
      let h = n1 * 5 + n2 * 0.5 + 0.35 * sin(wy * 1.7 + n1 * 11 + sin(wx * 0.06) * 2) * ss(70, 90, wy), r = 222, g = 200, b = 160;
      const z = sum(wx * 3.1, wy * 3.1 + seed); if (z > 0.86) { r += 22; g += 22; b += 22; } else if (z < 0.13) { r -= 34; g -= 36; b -= 34; }
      const od = n1 * 24 - 12; r += od; g += od; b += od;
      // přílivová čára: řasy, větvičky
      const yc = 78 + 3.5 * sin(wx * 0.07 + seed) + 2 * sin(wx * 0.19); if (Math.abs(wy - yc) < 2 && sum(wx * 0.8 + 5, wy * 1.2 + seed) > 0.66) { r = 104; g = 84; b = 54; h += 0.6; }
      // skály za okrajem světa: přirozená zátoka
      const ven = Math.max(-wx, wx - W), sk = ven > -4 ? ss(1, 10, ven + 9 * (fbm(wx * 0.11 + 9, wy * 0.11 + seed) - 0.42)) : 0;
      if (sk > 0.38 && wy < DUNA + 6) {        // balvany: vypouklé buňky, mezi nimi stín, nahoře mech
        const X = wx / 9 + 40, Y = wy / 7, a = floor(X), e = floor(Y); let d1 = 9, d2 = 9, id = 0, ny = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const cx2 = a + u + 0.15 + 0.7 * h2(a + u, e + v + seed), cy2 = e + v + 0.15 + 0.7 * h2(e + v + 57, a + u), d = hyp(X - cx2, Y - cy2); if (d < d1) { d2 = d1; d1 = d; id = h2(a + u + 9, e + v); ny = Y - cy2; } else if (d < d2) d2 = d; }
        const spara = d2 - d1, t = 0.8 + 0.3 * id + 0.12 * (n2 - 0.5); h = 4 + 9 * Math.sqrt(Math.max(0, 1 - d1 * d1 * 0.9)) + n2 * 0.8; r = 132 * t; g = 128 * t; b = 136 * t; if (ny < -0.12 + 0.3 * (n1 - 0.5) && id > 0.35) { r = 92 * t; g = 122 * t; b = 78 * t; } if (spara < 0.13) { r = 46; g = 46; b = 58; }
      }
      if (wy > yD) {                     // duna porostlá trávou a pak silnice
        const t = ss(yD, yD + 8, wy); r = lerp(r, 176, t); g = lerp(g, 160, t); b = lerp(b, 118, t); h += ss(yD, yD + 5, wy) * 3 - ss(yD + 5, 177, wy) * 6;
        if (sum(wx * 0.7 + 40, wy * 0.8) > 0.6) { const m = vegB[floor(h2(i >> 1, j >> 1) * 3)]; r = m[0]; g = m[1]; b = m[2]; h += 1.2; }
        if (wy > 176.6) { r = g = 104; b = 112; h = 0; if (wy > 178) { const s = 62 + 10 * sum(wx * 2, wy * 2); r = s; g = s; b = s + 8; if (wy > 184.4 && wy < 186 && ((wx % 11) + 11) % 11 < 5.5) { r = 196; g = 184; b = 128; } } if (wy > 191) { r = g = 118; b = 124; } }
        if (wy > 193) { const m = vegB[floor(sum(wx * 0.6, wy * 0.7) * 2.99)]; const t2 = 0.75 + 0.5 * n2; r = m[0] * t2; g = m[1] * t2; b = m[2] * t2; h = n2 * 4 + fbm(wx * 0.3, wy * 0.4) * 8; }
      }
      vyskaP[q] = h; albP[p] = clamp(r, 0, 255); albP[p + 1] = clamp(g, 0, 255); albP[p + 2] = clamp(b, 0, 255);
    }
  }
  // síla světla lampy v bodě světa (0–1,5)
  function sviti(l, x, y) {
    if (l.stinena) { const d = hyp(x - l.x, (y - (l.typ === 'ulice' ? 178 : l.y + 4)) * 1.3); return 0.75 / (1 + (d / 9) ** 3); }
    if (l.typ === 'hotel') { const dx = Math.max(0, Math.abs(x - l.x) - 24), d = hyp(dx, (y - 170) * 1.15); return 1.7 / (1 + (d / 17) ** 2.1); }
    const d = hyp(x - l.x, (y - (l.typ === 'bar' ? l.y : 172)) * 1.15); return (l.typ === 'bar' ? 1.35 : 1.45) / (1 + (d / 14) ** 2.2);
  }
  const barvaLampy = l => l.stinena ? [1.25, 0.5, 0.12] : l.typ === 'bar' ? [1.25, 0.66, 0.5] : [1.3, 0.86, 0.42];

  /* ---------- písek se světlem měsíce a lamp ---------- */
  function osvetliZem() {
    const c = stav.cfg, hR = lh - hy, x = zem.getContext('2d'), im = x.createImageData(lw, hR), D = new Uint32Array(im.data.buffer), xl = litC.getContext('2d'), il = xl.createImageData(lw, hR), E = new Uint32Array(il.data.buffer);
    const jas = c.mesic * (c.boure ? 0.35 : 1 - 0.4 * c.dest), am = [lerp(0.32, 0.36, jas), lerp(0.38, 0.43, jas), lerp(0.62, 0.7, jas)], smer = clamp((c.mesicX - W / 2) / 90, -1, 1), dx = smer > 0.33 ? 1 : smer < -0.33 ? -1 : 0;
    const sv = stav.lampy.filter(l => l.zap).map(l => ({ l, b: barvaLampy(l) }));
    // světlo lamp počítáme po blocích 4×4, je hladké
    const bx = Math.ceil(lw / 4) + 1, by = Math.ceil(hR / 4) + 1, LR = new Float32Array(bx * by), LG = new Float32Array(bx * by), LB = new Float32Array(bx * by);
    for (let j = 0; j < by; j++) for (let i = 0; i < bx; i++) { const wx = (i * 4 - ox) / kx, wy = (j * 4 + hy - oy) / ky; let r = 0, g = 0, b = 0; for (const s of sv) { const v = sviti(s.l, wx, wy); r += v * s.b[0]; g += v * s.b[1]; b += v * s.b[2]; } LR[j * bx + i] = r; LG[j * bx + i] = g; LB[j * bx + i] = b; }
    for (let j = 0; j < hR; j++) {
      const wy = (j + hy - oy) / ky, y4 = j / 4, j4 = y4 | 0, fy = y4 - j4;
      for (let i = 0; i < lw; i++) {
        const q = j * lw + i, p = q * 3, hh = vyskaP[q], up = j > 0 ? vyskaP[clamp(q - lw + dx, 0, vyskaP.length - 1)] : hh, dol = j < hR - 1 ? vyskaP[q + lw] : hh;
        const st = clamp((hh - up) * 0.55 + (dol - hh) * -0.2, -0.75, 0.85), x4 = i / 4, i4 = x4 | 0, fx = x4 - i4, a = j4 * bx + i4;
        const lr = (LR[a] * (1 - fx) + LR[a + 1] * fx) * (1 - fy) + (LR[a + bx] * (1 - fx) + LR[a + bx + 1] * fx) * fy, lg = (LG[a] * (1 - fx) + LG[a + 1] * fx) * (1 - fy) + (LG[a + bx] * (1 - fx) + LG[a + bx + 1] * fx) * fy, lb = (LB[a] * (1 - fx) + LB[a + 1] * fx) * (1 - fy) + (LB[a + bx] * (1 - fx) + LB[a + bx + 1] * fx) * fy;
        const wx = (i - ox) / kx, pruh = exp(-(((wx - c.mesicX) / 95) ** 2)), mm = jas * (0.17 + 0.14 * pruh) * (1 + st * 1.5), ls = 1 - st * 0.7, d = BAYER[(j & 3) * 4 + (i & 3)] * 7, tma = wy > 176 ? 0.86 : 1;
        let r = albP[p] * ((am[0] + st * 0.1) * tma + mm * 0.86 + lr * ls), g = albP[p + 1] * ((am[1] + st * 0.12) * tma + mm + lg * ls), b = albP[p + 2] * ((am[2] + st * 0.14) * tma + mm * 1.35 + lb * ls);
        const vrch = Math.max(r, g, b); if (vrch > 235) { const k = (235 + (vrch - 235) * 0.12) / vrch; r *= k; g *= k; b *= k; }
        D[q] = rgb(round((r + d) / 8) * 8, round((g + d) / 8) * 8, round((b + d) / 8) * 8);
        const m = 0.86 + st * 0.6; E[q] = rgb(albP[p] * m, albP[p + 1] * m, albP[p + 2] * m);
      }
    }
    x.clearRect(0, 0, lw, lh); x.putImageData(im, 0, hy); xl.clearRect(0, 0, lw, lh); xl.putImageData(il, 0, hy);
    kresliStavby(x);
  }

  /* ---------- stavby, palmy, drobnosti na písku ---------- */
  function palma(x, px, py, v, smer, jas, seed) {
    const T = ['#4a3a30', '#6b5442', '#2f2430'], n = round(v); let tx = px, ty = py;
    for (let i = 0; i <= n; i++) { const t = i / n, xx = px + smer * v * 0.42 * t * t, w = Math.max(1, round(lerp(v * 0.11, v * 0.055, t))); tx = round(xx); ty = round(py - i); x.fillStyle = T[2]; x.fillRect(tx - (w >> 1) - 1, ty, w + 2, 1); x.fillStyle = i % 4 === 0 ? T[2] : T[0]; x.fillRect(tx - (w >> 1), ty, w, 1); x.fillStyle = T[1]; x.fillRect(tx - (w >> 1) + (smer > 0 ? 0 : w - 1), ty, 1, 1); }
    const listy = 9, R = v * 0.62;
    for (let l = 0; l < listy; l++) {
      const a = -PI * (0.02 + 0.96 * l / (listy - 1)) + (h2(l, seed) - 0.5) * 0.25, dl = R * (0.8 + 0.3 * h2(l + 9, seed)), sv = l % 2;
      for (let s = 0; s <= dl; s++) {
        const t = s / dl, cx = tx + cos(a) * s * 1.05, cy = ty + sin(a) * s * 0.75 + t * t * dl * 0.62, sir = (1 - Math.abs(t - 0.42) * 1.25) * v * 0.14;
        x.fillStyle = sv ? '#2c4a4a' : '#223a44'; x.fillRect(round(cx), round(cy), 1, Math.max(1, round(sir * (0.7 + 0.6 * h2(s, l + seed)))));
        if (s % 2 === 0) { x.fillStyle = jas > 0.4 ? '#7fa0a6' : '#4b6b74'; x.fillRect(round(cx), round(cy), 1, 1); }
      }
    }
    x.fillStyle = '#3a2c28'; x.fillRect(tx - 2, ty + 1, 2, 2); x.fillRect(tx + 1, ty + 1, 2, 2);
  }
  function kresliStavby(x) {
    const c = stav.cfg, r = L.rng(c.seed ^ 0xabc), k = (kx + ky) / 2, jas = c.mesic, R = (a, b, w, h, b2) => { x.fillStyle = b2; x.fillRect(round(a), round(b), Math.max(1, round(w)), Math.max(1, round(h))); };
    // mušle, kamínky, naplavené dřevo, mořská tráva na písku
    for (let i = 0; i < 26; i++) { const a = sx(4 + r() * (W - 8)), b = sy(80 + r() * 78), t = r(); R(a, b + 1, 2, 1, 'rgba(16,18,50,.4)'); R(a, b, 2, 1, t < 0.4 ? '#c9cbe0' : t < 0.7 ? '#a996b8' : '#8c93b4'); if (t > 0.8) R(a, b - 1, 1, 1, '#dfe2f0'); }
    for (let i = 0; i < 2; i++) { const a = sx(26 + r() * 200), b = sy(84 + r() * 60), d = 13 * k, h = Math.max(2, 1.7 * k), s = r() < 0.5 ? -1 : 1; for (let q = 0; q < d; q++) { const yy = b + s * q * 0.16; R(a + q, yy, 1, h, '#5a5468'); R(a + q, yy, 1, 1, '#a7a6c2'); R(a + q, yy + h, 1, 1, 'rgba(14,16,46,.55)'); } R(a + d * 0.6, b + s * d * 0.1 - 2.6 * k, 1.2 * k, 2.6 * k, '#6d6780'); }
    // palmy: na duně a hustěji po stranách
    const obs = stav.lampy.map(l => l.x), palmy = [];
    for (let i = 0; i < 3; i++) { let a = 0; for (let q = 0; q < 30; q++) { a = 10 + r() * 236; if (obs.every(o => Math.abs(o - a) > 24)) break; } obs.push(a); palmy.push([a, 172, 17 + r() * 6, r() < 0.5 ? -1 : 1]); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const v = 8 + i * 9 + r() * 4; if (v * kx < ox + 20) palmy.push([s < 0 ? -v : W + v, 168 - i * 5 + r() * 16, 24 + r() * 14, -s]); }
    palmy.sort((a, b) => a[1] - b[1]);
    for (const p of palmy) palma(x, sx(p[0]), sy(p[1]), p[2] * k, p[3], jas, floor(p[0] * 7));
    for (const l of stav.lampy) {
      const X = round(sx(l.x)), sv = l.zap && !l.stinena;
      if (l.typ === 'ulice') { const y0 = round(sy(163)), y1 = round(sy(186)); R(X - 1, y0, 2, y1 - y0, '#1f2436'); R(X - 1, y0, 1, y1 - y0, '#59607e'); R(X - 2, y1 - 1, 5, 2, '#1f2436'); R(X - 3 * k / 1.5, y0 - 1, 4 * k, 2, '#1f2436'); if (l.stinena) R(X - 3 * k / 1.5, y0 - 2, 4 * k, 3, '#1a1e2e'); }
      else if (l.typ === 'hotel') hotel(x, l, sv, R, k);
      else bar(x, l, sv, R, k);
    }
  }
  function hotel(x, l, sv, R, k) {
    const x0 = sx(l.x) - 27 * kx, s = 54 * kx, y0 = sy(170), v = lh - y0;
    R(x0 - 2, y0 - 1, s + 4, 2, sv ? '#e9b469' : '#4c5070'); R(x0, y0 + 1, s, v, sv ? '#a06a4c' : '#3d3f5e'); R(x0, y0 + 1, s, 2, sv ? '#6f4438' : '#2b2d48');
    const sl = 7, rad = Math.ceil((lh - y0) / (6.4 * ky));
    for (let q = 0; q < rad; q++) { const yy = y0 + 4 + q * 6.4 * ky; R(x0, yy + 4.2 * ky, s, 1, sv ? '#7c4c3c' : '#30324e'); for (let i = 0; i < sl; i++) { const on = l.zap && !l.stinena ? (i * 7 + q * 3 + round(l.x)) % 5 !== 0 : (i + q * 3) % 9 === 4, xx = x0 + 3 * kx + i * 7 * kx; R(xx, yy, 4 * kx, 3.6 * ky, '#191b30'); R(xx + 1, yy + 1, 4 * kx - 2, 3.6 * ky - 2, on ? (l.stinena ? '#b8743a' : sv ? '#ffdf94' : '#8d7650') : '#2a2d4a'); if (on && sv) { R(xx + 1, yy + 1, 1, 3.6 * ky - 2, '#c98a4e'); if (h2(i, q + round(l.x)) > 0.8) R(xx + 2 * kx, yy + 1.4 * ky, 1.2 * k, 2 * ky, '#6b3f38'); } } }
    // terasa: slunečníky a zábradlí
    for (let i = 0; i < 4; i++) { const xx = x0 + (8 + i * 12.6) * kx; R(xx, y0 - 5 * ky, 1, 5 * ky, '#2a2c44'); for (let q = 0; q < 3; q++) R(xx - (1 + q) * 1.3 * kx, y0 - (6.2 - q) * ky, (2 + 2 * q) * 1.3 * kx, ky, i % 2 ? (sv ? '#e2705a' : '#5a4a6c') : (sv ? '#f0dcb4' : '#7a80a2')); }
    for (let i = 0; i <= s; i += 3) R(x0 + i, y0 - 2 * ky, 1, 2 * ky, sv ? '#c99258' : '#50557a'); R(x0, y0 - 2 * ky, s, 1, sv ? '#f3cb84' : '#6b719a');
  }
  function bar(x, l, sv, R, k) {
    const X = sx(l.x), Y = sy(l.y + 1), w = 9 * kx;
    R(X - w + 2, Y - 8 * ky, 2, 8 * ky, '#4a3a34'); R(X + w - 4, Y - 8 * ky, 2, 8 * ky, '#4a3a34'); R(X - w + 4, Y - 6 * ky, 2 * w - 8, 5 * ky, sv ? '#7c4a34' : '#2b2a44');
    for (let i = 0; i < 6; i++) R(X - w + 6 + i * (2 * w - 14) / 6, Y - 5.4 * ky, 1.2 * k, 1.8 * ky, sv ? ['#ffcf6a', '#8fd6c0', '#e8806a'][i % 3] : '#4c5074');
    R(X - w + 2, Y - 2.6 * ky, 2 * w - 4, 2.8 * ky, sv ? '#a8703f' : '#474262'); R(X - w + 2, Y - 2.6 * ky, 2 * w - 4, 1, sv ? '#ecb878' : '#686a92');
    for (let i = 0; i < 5; i++) { const s = w * (0.45 + i * 0.17), y = Y - (12.6 - i) * ky; R(X - s, y, 2 * s, ky + 1, sv ? ['#c79a55', '#a87c42'][i & 1] : ['#5c5c80', '#4a4a6e'][i & 1]); }
    for (let i = 0; i < 2 * w * 1.13; i += 2) R(X - w * 1.13 + i, Y - 7.7 * ky, 1, 1 + 2 * h2(i, 3), sv ? '#8d6634' : '#40406280');
  }

  /* ---------- obloha ---------- */
  let mesicPoz = { x: 0, y: 0, r: 6 };
  function kresliNebe(c) {
    nebe = platno(lw, Math.max(4, hy)); nebeRano = platno(lw, Math.max(4, hy)); const g = nebe.getContext('2d'), im = g.createImageData(lw, nebe.height), D = new Uint32Array(im.data.buffer), n = nebe.height, jas = c.mesic, zak = c.boure ? 0.95 : c.dest > 0 ? 0.35 + 0.4 * c.dest : 0;
    const R = clamp(round(Math.min(n * 0.15, lw * 0.028)), 5, 15); mesicPoz = { x: clamp(round(sx(c.mesicX)), R + 4, lw - R - 4), y: round(Math.max(R + 3, n - Math.max(n * 0.56, R + 9))), r: R };
    const vrch = [10, 13, 40], str = [26, 36, 88], dol = [62, 98, 156], mk = 90 / Math.max(lw, 320), sklon = c.seed % 2 ? 1 : -1;
    for (let y = 0; y < n; y++) {
      const t = y / n, a = t < 0.55 ? t / 0.55 : 1, b = t < 0.55 ? 0 : (t - 0.55) / 0.45;
      for (let x = 0; x < lw; x++) {
        const dm = hyp(x - mesicPoz.x, y - mesicPoz.y) / (R * 6), zare = jas * 0.55 * exp(-dm * dm * 1.2) + jas * 0.12;
        let r = lerp(lerp(vrch[0], str[0], a), dol[0], b * b), gg = lerp(lerp(vrch[1], str[1], a), dol[1], b * b), bb = lerp(lerp(vrch[2], str[2], a), dol[2], b * b);
        // Mléčná dráha: šikmý pás s tmavou trhlinou, za úplňku skoro zmizí
        const u = x - lw * 0.5, v = y - n * 0.45, s = Math.min(1, 150 / Math.max(90, n)), pr = (v * 0.86 * s - sklon * u * 0.34 * Math.min(1, n / 130)) / (0.27 * Math.min(n, 150)) + (fbm(x * mk * 0.5 + 3, y * mk) - 0.5) * 1.5, pas = exp(-pr * pr) * (1 - 0.68 * jas) * (1 - zak);
        const mlh = fbm(x * mk * 1.3, y * mk * 1.8 + 5), trh = ss(0.46, 0.62, fbm(x * mk * 1.1 + 20, y * mk * 1.7)) * exp(-((pr + 0.12) ** 2) * 6), m = pas * (0.35 + 1.1 * mlh) * (1 - 0.72 * trh);
        r += m * 92 + zare * 46; gg += m * 84 + zare * 62; bb += m * 112 + zare * 92;
        if (zak) { const o = fbm(x * mk * 0.8, y * mk * 2.2) * zak; r = lerp(r, 38 + 30 * o + 40 * zare, zak * 0.8); gg = lerp(gg, 46 + 34 * o + 48 * zare, zak * 0.8); bb = lerp(bb, 78 + 44 * o + 56 * zare, zak * 0.8); }
        const d = BAYER[(y & 3) * 4 + (x & 3)] * 8; r = round((r + d) / 8) * 8; gg = round((gg + d) / 8) * 8; bb = round((bb + d) / 8) * 8;
        // hvězdy: v pásu Mléčné dráhy hustěji
        const hv = h2(x + 991, y + c.seed % 313), p = (0.0036 + m * 0.03) * (1 - 0.55 * jas) * (1 - zak) * (1 - b * 0.75);
        if (hv < p) { const q = h2(x, y + 77), w = q > 0.82 ? 250 : q > 0.45 ? 178 : 122, bar = h2(x + 5, y); r = Math.max(r, w * (bar < 0.2 ? 0.76 : 1)); gg = Math.max(gg, w * 0.94); bb = Math.max(bb, w * (bar > 0.8 ? 0.78 : 1.02)); }
        D[y * lw + x] = rgb(r, gg, bb);
      }
    }
    g.putImageData(im, 0, 0);
    hvezdicky = []; for (let i = 0; i < 46; i++) { const y = h2(i, 5 + c.seed % 91) * n * 0.82, x = h2(i + 60, c.seed % 97) * lw; if (hyp(x - mesicPoz.x, y - mesicPoz.y) > R * 2 && h2(i, 9) < (1 - 0.5 * jas) * (1 - zak)) hvezdicky.push({ x: round(x), y: round(y), f: h2(i, 1) * 6, s: 0.7 + h2(i, 2) * 2, v: h2(i, 3) > 0.72, b: ['#ffffff', '#cfe0ff', '#ffe9c8'][floor(h2(i, 4) * 3)] }); }
    // měsíc s osvětlenou částí a moři
    if (zak < 0.9) {
      const q = mesicPoz; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
        const d = hyp(x, y); if (d > R + 0.2) continue; const ter = (1 - 2 * jas) * Math.sqrt(Math.max(0, R * R - y * y)), sv = x * sklon > ter ? 1 : 0, kr = fbm(x * 3.4 / R + 4, y * 3.4 / R + 2);
        if (sv && jas > 0.03) { const t = 1 - 0.32 * ss(0.5, 0.64, kr) - 0.18 * ss(0.75, 1, d / R); g.fillStyle = `rgba(${round(255 * t)},${round(249 * t)},${round(226 * t)},${1 - zak * 0.6})`; } else g.fillStyle = 'rgba(70,88,140,.3)';
        g.fillRect(q.x + x, q.y + y, 1, 1);
      }
    }
    // obzor: světlý proužek (ten vede mláďata k moři), ostrůvek a plachetnice
    g.fillStyle = zak ? 'rgba(120,150,190,.35)' : 'rgba(150,196,232,.5)'; g.fillRect(0, n - 1, lw, 1); g.fillStyle = zak ? 'rgba(110,140,180,.2)' : 'rgba(126,172,218,.3)'; g.fillRect(0, n - 2, lw, 1);
    const ix = lw * (c.mesicX > W / 2 ? 0.2 : 0.8), iw = lw * 0.085; g.fillStyle = '#152046'; for (let x = -iw; x < iw; x++) { const v = Math.max(0, (1 - (x / iw) ** 2) * (3 + 4 * sum(x * 0.13 + 7, 2)) * (0.7 + R / 24)); g.fillRect(round(ix + x), round(n - v), 1, Math.ceil(v)); }
    // svítání
    const a = nebeRano.getContext('2d'), ia = a.createImageData(lw, n), F = new Uint32Array(ia.data.buffer);
    for (let y = 0; y < n; y++) { const t = y / n; for (let x = 0; x < lw; x++) { const d = BAYER[(y & 3) * 4 + (x & 3)] * 9, o = fbm(x * mk * 0.9, y * mk * 3.2), z = ss(0.5, 0.68, o) * 34 * (0.3 + t), r = lerp(66, 255, t ** 1.5) + z, gg = lerp(82, 188, t ** 1.7) + z * 0.4, b = lerp(148, 146, t); F[y * lw + x] = rgb(round((r + d) / 9) * 9, round((gg + d) / 9) * 9, round((b + d) / 9) * 9); } }
    a.putImageData(ia, 0, 0);
    // táhnoucí mraky
    mracno = null; if (c.dest > 0 || c.mraky) {
      const mw = 512, mh = Math.max(8, floor(n * 0.9)); mracno = platno(mw, mh); const q = mracno.getContext('2d'), iq = q.createImageData(mw, mh), G = new Uint32Array(iq.data.buffer), hust = c.boure ? 0.4 : c.dest > 0 ? 0.52 - 0.1 * c.dest : 0.56;
      const kruh = (x, y, w) => { const p = x / mw * w, a = sum(p, y), b = sum(p + w, y), v = ss(0.75, 1, x / mw); return lerp(b, a, v); };   // vodorovně bezešvé: konec dlaždice se prolne se začátkem
      for (let y = 0; y < mh; y++) { const okraj = ss(0.62, 1, y / mh) * 0.22; for (let x = 0; x < mw; x++) { const v = kruh(x, y * 0.05, 6) * 0.55 + kruh(x, y * 0.11 + 30, 14) * 0.3 + kruh(x, y * 0.24 + 60, 34) * 0.15 + BAYER[(y & 3) * 4 + (x & 3)] * 0.05, h = v - hust - okraj; if (h > 0) { const s = h > 0.12 ? 1 : 0.76, k = c.boure ? 0.72 : 1; G[y * mw + x] = ((h > 0.05 ? 225 : 150) << 24 | round(98 * s * k) << 16 | round(66 * s * k) << 8 | round(54 * s * k)) >>> 0; } } }
      q.putImageData(iq, 0, 0);
    }
  }

  /* ---------- nová noc ---------- */
  function noc(s) {
    stav = s; const c = s.cfg; if (!lw) return;
    const klic = [c.seed, c.cislo, c.mesic, c.dest, c.boure, lw, lh, c.klid].join('|');
    if (klic !== pametNoc) { pametNoc = klic; kresliAlbedo(c); kresliNebe(c); }
    stG.clearRect(0, 0, lw, lh); prechod = 1; osvetliZem();
    VH = Math.min(lh - hy, Math.ceil((c.breh0 + c.priliv + 1.2 + 17 - HOR) * ky)); vodaC = platno(lw, VH); vodaG = vodaC.getContext('2d'); vodaI = vodaG.createImageData(lw, VH); vodaD = new Uint32Array(vodaI.data.buffer);
    wet = new Float32Array(lw).fill(-1); edge = new Float32Array(lw); hreb = new Float32Array(lw * 3); bw = (lw >> 1) + 1; bh = (VH >> 1) + 1; bio = new Float32Array(bw * bh);
    radA.su = new Float32Array(VH); radA.sv = new Float32Array(VH); radA.mw = new Float32Array(VH);
    for (let y = 0; y < VH; y++) { const t = y / VH; radA.su[y] = lerp(3, 1, Math.min(1, t * 2.2)); radA.sv[y] = 64 * Math.log(1 + y * 0.12); radA.mw[y] = 1 / (mesicPoz.r * 0.55 + y * 0.3); }
    const jas = c.mesic * (c.boure ? 0.3 : 1 - 0.45 * c.dest); PALETA(jas, c);
    stebla = []; for (let i = 0; i < lw * 0.3; i++) { const x = h2(i, 3 + c.seed % 71) * lw, wx = (x - ox) / kx; if (stav.lampy.some(l => l.typ === 'hotel' && Math.abs(l.x - wx) < 29)) continue; const y = sy(DUNA - 2 + sin(wx * 0.09) * 1.5 + sin(wx * 0.23 + 1)) + h2(i, 8) * 5 * ky, bar = svetloLamp(wx, DUNA - 4); stebla.push({ x: round(x), y: round(y), v: round((2.5 + 4.5 * h2(i, 6)) * ky), f: x * 0.03 + h2(i, 7), k: h2(i, 4) > 0.8, b: bar > 0.55 ? ['#8c7a3e', '#c4a45a'] : bar > 0.25 ? ['#4f5f4c', '#87835a'] : ['#2f4a58', '#527284'] }); }
    stebla.sort((a, b) => a.y - b.y);
  }
  const svetloLamp = (x, y) => { let v = 0; for (const l of stav.lampy) if (l.zap) v += sviti(l, x, y); return v; };
  let pal = new Uint32Array(1), palM = [];
  function PALETA(jas, c) {
    // odstíny vody: řádek = vzdálenost od obzoru (0–15), sloupec = výška vlnky (0–15)
    pal = new Uint32Array(256); const ob = c.dest || c.boure ? [54, 82, 124] : [66, 104, 164], st = [18, 36, 84], br = [28, 84, 118];
    for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const t = i / 15, a = t < 0.35 ? t / 0.35 : 1, b = t < 0.35 ? 0 : (t - 0.35) / 0.65, v = (j - 7.5) / 7.5, z = (1 + 0.5 * jas) * (0.92 + v * 0.36); pal[i * 16 + j] = rgb(round(lerp(lerp(ob[0], st[0], a), br[0], b) * z / 6) * 6, round(lerp(lerp(ob[1], st[1], a), br[1], b) * z / 6) * 6, round(lerp(lerp(ob[2], st[2], a), br[2], b) * z / 6) * 6); }
    const m = 0.35 + 0.65 * jas; palM = [rgb(120 * m + 20, 156 * m + 30, 206 * m + 40), rgb(196 * m, 216 * m, 238 * m + 10), rgb(255 * m, 250 * m, 226 * m)]; jasPred = jas;
    mesicB = [0.62 + 0.38 * jas, 0.7 + 0.3 * jas, 0.86 + 0.14 * jas];
  }
  function zmenaLamp() { zemStara.getContext('2d').clearRect(0, 0, lw, lh); zemStara.getContext('2d').drawImage(zem, 0, 0); osvetliZem(); prechod = 0; }

  /* ---------- moře ---------- */
  function rozvir(x, y, sila, r) {      // rozvíří plankton v bodě světa
    if (!bio) return; const cx = sx(x) / 2, cy = (sy(y) - hy) / 2, R = r || 2; for (let j = floor(cy - R); j <= cy + R; j++) for (let i = floor(cx - R); i <= cx + R; i++) if (i >= 0 && j >= 0 && i < bw && j < bh) { const q = 1 - hyp(i - cx, j - cy) / (R + 0.6); if (q > 0) bio[j * bw + i] = Math.min(1.5, bio[j * bw + i] + sila * q); }
  }
  function kresliVodu(t, dt, breh) {
    const c = stav.cfg, D = vodaD, mx = mesicPoz.x, bou = c.boure ? 1.6 : 1 + c.dest * 0.3, ut = exp(-dt * 0.85);
    for (let i = 0; i < bio.length; i++) if (bio[i] > 0.004) bio[i] *= ut; else bio[i] = 0;
    const e0 = sy(breh + 1) - hy;
    for (let x = 0; x < lw; x++) {
      const e = e0 + ky * (1.0 * sin(x * 0.034 + t * 0.7) + 0.7 * sin(x * 0.081 - t * 0.5) + 1.3 * (sum(x * 0.045, t * 0.32) - 0.5)); edge[x] = e; wet[x] = Math.max(e, wet[x] < 0 ? e + 6 * ky : wet[x] - dt * 1.5 * ky);
      for (let b = 0; b < 3; b++) { const f = ((b / 3 + t * 0.075 * bou + 0.05 * sum(x * 0.02 + b * 9, 3 + b)) % 1), q = 1 - f; hreb[b * lw + x] = q * q * 40 * ky * 0.5 + 2 + 2.2 * (sum(x * 0.05 + b * 31, t * 0.25) - 0.5) * ky; }
    }
    const t1 = floor(t * 7 * bou), t2 = floor(t * 11 * bou), t3 = t * 5, noc3 = 1 - 0.55 * c.mesic, bl = stav.blesk > 0 ? 40 : 0;
    for (let y = 0; y < VH; y++) {
      const su = radA.su[y], v1 = (floor(radA.sv[y] + t3) & 255) << 8, v2 = (floor(radA.sv[y] * 1.7 + t3 * 1.6 + 40) & 255) << 8, mw = radA.mw[y], r0 = y * lw, by = (y >> 1) * bw, kr = ((y * 2 + (t * 3 | 0)) & 255) << 8, jr = (y & 255) << 8;
      const siMe = jasPred * (y < 2 ? 1 : 0.94);
      for (let x = 0; x < lw; x++) {
        const d = edge[x] - y;
        if (d <= 0) {                                  // mokrý písek: zrcadlo oblohy
          const w = wet[x] - y; if (w <= 0) { D[r0 + x] = 0; continue; }
          const s = Math.min(1, w / (4 * ky)), dm = Math.abs((x - mx) * mw * 0.8), od = dm < 1.9 ? GAUSS[dm * 128 | 0] * siMe : 0, j = JEMNY[jr | (x & 255)];
          if (d > -1) { D[r0 + x] = (150 << 24 | 70 << 16 | 34 << 8 | 20) >>> 0; continue; }
          const l = od * 1.5 * s + (j > 200 ? 0.1 : 0); D[r0 + x] = ((60 + 110 * s + 70 * od * s) << 24 | Math.min(255, 96 + 170 * l) << 16 | Math.min(255, 62 + 180 * l) << 8 | Math.min(255, 40 + 185 * l)) >>> 0; continue;
        }
        const U = (x * su) | 0, n = VLN1[v1 | ((U + t1) & 255)] + VLN2[v2 | ((U * 2 - t2) & 255)], hl = y / (y + d);
        let barva = pal[(Math.min(15, (hl * 16) | 0) << 4) | Math.min(15, n >> 5)];
        // měsíční cesta
        const dm = (x - mx) * mw; if (dm > -1.9 && dm < 1.9 && siMe > 0.02) { const gl = GAUSS[(dm < 0 ? -dm : dm) * 128 | 0] * siMe; const p = n * 0.5 + JEMNY[jr | ((x + t1) & 255)] * 0.35 + gl * 165; if (p > 268) barva = palM[2]; else if (p > 238) barva = palM[1]; else if (p > 208) barva = palM[0]; }
        // příboj: tři vlny jdou ke břehu, hřeben svítí
        let svit = bio[by + (x >> 1)], pena = 0;
        if (d < 24 * ky) for (let b = 0; b < 3; b++) {
          const q = d - hreb[b * lw + x], bliz = 1 - hreb[b * lw + x] / (22 * ky); if (bliz <= 0 || q < -2 || q > 7) continue;
          const kj = KRAJKA[kr | ((x * 3 + b * 60) & 255)] / 255; if (q >= 0 && q < 1.4 + bliz * 1.8) { if (kj + bliz * 0.75 > 0.72) pena = Math.max(pena, 0.5 + bliz * 0.5); svit += bliz * 0.42 * noc3; } else if (q > 0 && kj > 0.55 + q * 0.06) { pena = Math.max(pena, 0.3 * bliz); svit += 0.12 * bliz * noc3; } else if (q < 0) barva = pal[Math.min(15, (hl * 16) | 0) << 4 | 2];
        }
        if (d < 2) pena = 1; else if (d < 5.5 * ky) { const kj = KRAJKA[((y * 3) & 255) << 8 | ((x * 3 + (t * 2 | 0)) & 255)]; if (kj > 120 + d * 13 / ky * 2) pena = Math.max(pena, 0.75 - d * 0.03); }
        let r = barva & 255, g = barva >> 8 & 255, b = barva >> 16 & 255;
        if (pena > 0) { const p = pena; r += (222 * mesicB[0] - r) * p; g += (234 * mesicB[1] - g) * p; b += (250 * mesicB[2] - b) * p; }
        if (svit > 0.02) { const jis = JEMNY[((y * 5 + (t * 9 | 0)) & 255) << 8 | ((x * 7) & 255)], s = Math.min(1.1, svit) * (jis > 226 ? 1.9 : jis > 150 ? 0.8 : 0.42); r += 20 * s; g += 118 * s; b += 128 * s; }
        if (bl) { r += bl; g += bl; b += bl; }
        D[r0 + x] = (255 << 24 | (b > 255 ? 255 : b) << 16 | (g > 255 ? 255 : g) << 8 | (r > 255 ? 255 : r)) >>> 0;
      }
    }
    vodaG.putImageData(vodaI, 0, 0); ctx.drawImage(vodaC, 0, hy);
  }

  /* ---------- baterka ---------- */
  function kresliBaterku(x, y, r, bile, sila) {
    const R = round(r * (kx + ky) / 2); if (!maska || maskaR !== R) {
      maskaR = R; maska = platno(2 * R, 2 * R); const g = maska.getContext('2d'), im = g.createImageData(2 * R, 2 * R); for (let j = 0; j < 2 * R; j++) for (let i = 0; i < 2 * R; i++) { const d = hyp(i - R + 0.5, j - R + 0.5) / R + BAYER[(j & 3) * 4 + (i & 3)] * 0.09, v = d >= 1 ? 0 : d < 0.45 ? 1 : 1 - (d - 0.45) / 0.55; im.data[(j * 2 * R + i) * 4 + 3] = round(v * 6) / 6 * 255; } g.putImageData(im, 0, 0);
      zaplata = platno(2 * R, 2 * R); zapG = zaplata.getContext('2d');
    }
    const X = round(sx(x)) - R, Y = round(sy(y)) - R, g = zapG; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, 2 * R, 2 * R); g.fillStyle = '#2c5a72'; g.fillRect(0, 0, 2 * R, 2 * R); g.drawImage(litC, -X, -Y); g.globalCompositeOperation = 'multiply'; g.fillStyle = bile ? '#e6d8b4' : '#e0382a'; g.fillRect(0, 0, 2 * R, 2 * R);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(maska, 0, 0); if (Y < hy) g.clearRect(0, 0, 2 * R, hy - Y);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = sila; ctx.drawImage(zaplata, X, Y); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- stopy: otisk ploutví ---------- */
  function stopa(x, y, smer, strana, velka) {
    const px = sx(x), py = sy(y), n = velka || 1, bx = -sin(smer) * strana, by = cos(smer) * strana;
    for (let i = 0; i < 2 + n * 2; i++) { const q = (1.4 + i * 0.75) * (velka ? 1.15 : 1), X = round(px + bx * q - cos(smer) * i * 0.55), Y = round(py + by * q - sin(smer) * i * 0.55); stG.fillStyle = 'rgba(18,20,58,.42)'; stG.fillRect(X, Y, velka ? 2 : 1, velka ? 2 : 1); stG.fillStyle = 'rgba(206,214,255,.3)'; stG.fillRect(X, Y + (velka ? 2 : 1), 1, 1); }
  }
  function zahladStopy(kolikA) { stG.globalCompositeOperation = 'destination-out'; stG.fillStyle = `rgba(0,0,0,${kolikA})`; stG.fillRect(0, 0, lw, lh); stG.globalCompositeOperation = 'source-over'; }

  /* ---------- souhvězdí ---------- */
  function mistoSouhvezdi() {
    const n = hy, r = clamp(Math.min(n * 0.36, lw * 0.13), 14, 52), vlevo = mesicPoz.x > lw / 2;
    return { x: round(lw * (vlevo ? (lw > 380 ? 0.27 : 0.3) : (lw > 380 ? 0.73 : 0.7))), y: round(n > 150 ? n * 0.34 : Math.max(r * 0.95 + 2, n * 0.46)), r };
  }
  const hvezda = i => { const m = mistoSouhvezdi(), s = SOUHVEZDI[i]; return [round(m.x + s[0] * m.r * 1.25), round(m.y + s[1] * m.r)]; };

  /* ---------- pomůcky pro hru ---------- */
  function dej(c, x, y, stin) {      // kresba na místo ve světě (středem), případně se stínem od měsíce
    const X = round(sx(x) - c.width / 2), Y = round(sy(y) - c.height / 2);
    if (stin) {                       // stín jako oválek, měsíc svítí od moře
      const a = c.width * stin * 0.62, b = Math.max(1.5, a * 0.5), sm = clamp((x - stav.cfg.mesicX) / 60, -1, 1) * a * 0.18, px = sx(x) + sm, py = sy(y) + c.height * 0.13; ctx.fillStyle = 'rgba(12,14,46,.36)';
      for (let j = -floor(b); j <= b; j++) { const w = round(a * Math.sqrt(1 - (j / (b + 0.5)) ** 2)); ctx.fillRect(round(px - w), round(py + j), 2 * w, 1); }
    }
    ctx.drawImage(c, X, Y);
  }

  return {
    nastav, noc, zmenaLamp, sx, sy, svet, sviti, svetloLamp, rozvir, stopa, zahladStopy, dej, hvezda, mistoSouhvezdi, kresliVodu, kresliBaterku, barvaLampy, SOUHVEZDI, SPOJE,
    get ctx() { return ctx; }, get lw() { return lw; }, get lh() { return lh; }, get hy() { return hy; }, get PX() { return PX; }, get kx() { return kx; }, get ky() { return ky; }, get vel() { return kolik; }, get mesic() { return mesicPoz; }, get platno() { return cv; }, get hvezdicky() { return hvezdicky; }, get stebla() { return stebla; }, get mracno() { return mracno; },
    vrstvy() { return { nebe, nebeRano, zem, zemStara, stopy, stG, litC }; }, prechod(dt) { if (prechod < 1) prechod = Math.min(1, prechod + dt * 1.6); return prechod; },
    hrana: x => edge ? (hy + edge[clamp(round(sx(x)), 0, lw - 1)] - oy) / ky : 60,
  };
}
window.ZelvyScena = { vytvor, SOUHVEZDI, SPOJE };
})();
