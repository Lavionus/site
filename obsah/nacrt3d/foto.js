/* Z náčrtu do 3D – fotka vyplněného listu → narovnaný list a mapa inkoustu (bez DOM, jde v node i ve workeru).
   Obraz = {data: RGBA (Uint8), w, h}. Potřebuje listy.js.
   Postup N.narovnejFotku(obr, volby):
     1. šedá zmenšená fotka → místní práh → souvislé černé části → čtyřúhelníky → čtení kódu rohové značky,
     2. rohy značek zpřesněné na plné fotce (proložení hran přímkami na poloviční jas),
     3. homografie list (mm) → fotka nejmenšími čtverci ze všech rohů; A4/A3 podle menší chyby,
     4. převzorkování na PX px/mm, vyrovnání osvětlení (papír = bílá, po barevných složkách),
     5. dorovnání zvlněného papíru podle předtištěných teček mřížky (posun v uzlech po 30 mm, ±2 mm),
     6. inkoust = tmavý v modré složce (světle modrý předtisk v ní skoro zmizí), červená zvlášť.
   Výsledek: {typ, format, H, znacky, chyba (mm), obraz: {data, w, h}, inkoust, cervena, px, zvlneni, hlaseni} nebo {chybaText, znacky}. */
var N3D = globalThis.N3D = globalThis.N3D || {};
(function (N) {
  'use strict';
  const { min, max, abs, hypot, round, floor, ceil, sqrt } = Math;
  N.FOTO_PX = 8;                                     // px na mm narovnaného listu

  // ------------------------------------------------------------ základy
  /** Šedá fotky zmenšená celočíselným průměrováním k×k. */
  function seda(o, k) {
    const w = floor(o.w / k), h = floor(o.h / k), out = new Uint8Array(w * h), d = o.data, n = k * k;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0;
      for (let j = 0; j < k; j++) { let i = ((y * k + j) * o.w + x * k) * 4; for (let q = 0; q < k; q++, i += 4) s += d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29; }
      out[y * w + x] = s / n / 256;
    }
    return { g: out, w, h };
  }
  /** Místní práh proti průměru okolí (integrální obraz) → 1 = tmavý. */
  function prahuj(S, okno, pomer) {
    const { g, w, h } = S, I = new Float64Array((w + 1) * (h + 1)), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + r; } }
    for (let y = 0; y < h; y++) {
      const y0 = max(0, y - okno), y1 = min(h, y + okno + 1);
      for (let x = 0; x < w; x++) {
        const x0 = max(0, x - okno), x1 = min(w, x + okno + 1);
        const m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
        if (g[y * w + x] < m * pomer - 3) out[y * w + x] = 1;
      }
    }
    return out;
  }
  /** Souvislé části (8 sousedů) → [{x0, y0, x1, y1, n, kraj: [[x, y]] (krajní body řádků)}]. */
  function casti(b, w, h, minPx) {
    const videl = new Uint8Array(w * h), zas = new Int32Array(w * h), out = [];
    for (let z = 0; z < w * h; z++) {
      if (!b[z] || videl[z]) continue;
      let sp = 0, n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
      const pix = [];
      zas[sp++] = z; videl[z] = 1;
      while (sp) {
        const i = zas[--sp], x = i % w, y = (i / w) | 0;
        n++; pix.push(i);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const j = Y * w + X;
          if (b[j] && !videl[j]) { videl[j] = 1; zas[sp++] = j; }
        }
      }
      if (n < minPx) continue;
      out.push({ x0, y0, x1, y1, n, pix });
    }
    return out;
  }
  N._casti = casti;

  function obalka(p) {                                 // konvexní obálka (monotónní řetězec), po směru hodin v obraze
    p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const kr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const D = [], H = [];
    for (const q of p) { while (D.length > 1 && kr(D[D.length - 2], D[D.length - 1], q) <= 0) D.pop(); D.push(q); }
    for (const q of p.reverse()) { while (H.length > 1 && kr(H[H.length - 2], H[H.length - 1], q) <= 0) H.pop(); H.push(q); }
    return D.slice(0, -1).concat(H.slice(0, -1));
  }
  const plocha = l => { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };

  /** Největší čtyřúhelník vepsaný do obálky (rohy po směru hodin). */
  function ctyruhelnik(ob) {
    if (ob.length < 4) return null;
    // zjednodušit obálku, dokud nezbudou 4 vrcholy: vždy pryč ten, který ubere nejméně plochy
    const l = ob.slice();
    while (l.length > 4) {
      let nej = Infinity, k = 0;
      for (let i = 0; i < l.length; i++) {
        const a = l[(i - 1 + l.length) % l.length], b = l[i], c = l[(i + 1) % l.length];
        const t = abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
        if (t < nej) { nej = t; k = i; }
      }
      l.splice(k, 1);
    }
    return l;
  }

  // ------------------------------------------------------------ homografie
  /** Řešení soustavy A x = b (Gauss s výběrem pivota); null při singulární. */
  function gauss(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let p = i; for (let r = i + 1; r < n; r++) if (abs(A[r][i]) > abs(A[p][i])) p = r;
      if (abs(A[p][i]) < 1e-12) return null;
      [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
      for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (!f) continue; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
    }
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
    return x;
  }
  const nas = (A, B) => { const C = new Array(9).fill(0); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) C[r * 3 + c] += A[r * 3 + k] * B[k * 3 + c]; return C; };
  /** Homografie z dvojic [[x, y], [X, Y]] (≥ 4) nejmenšími čtverci, s normalizací. */
  N.homografie = function (dvojice) {
    if (dvojice.length < 4) return null;
    const norm = k => {
      let mx = 0, my = 0; for (const d of dvojice) { mx += d[k][0]; my += d[k][1]; } mx /= dvojice.length; my /= dvojice.length;
      let s = 0; for (const d of dvojice) s += hypot(d[k][0] - mx, d[k][1] - my);
      s = s / dvojice.length || 1; return { mx, my, s };
    };
    const a = norm(0), b = norm(1), A = Array.from({ length: 8 }, () => new Array(8).fill(0)), v = new Array(8).fill(0);
    for (const [p, q] of dvojice) {
      const x = (p[0] - a.mx) / a.s, y = (p[1] - a.my) / a.s, X = (q[0] - b.mx) / b.s, Y = (q[1] - b.my) / b.s;
      for (const [r, c] of [[[x, y, 1, 0, 0, 0, -x * X, -y * X], X], [[0, 0, 0, x, y, 1, -x * Y, -y * Y], Y]]) {
        for (let i = 0; i < 8; i++) { v[i] += r[i] * c; for (let j = 0; j < 8; j++) A[i][j] += r[i] * r[j]; }
      }
    }
    const h = gauss(A, v);
    if (!h) return null;
    const H = nas(nas([b.s, 0, b.mx, 0, b.s, b.my, 0, 0, 1], [...h, 1]), [1 / a.s, 0, -a.mx / a.s, 0, 1 / a.s, -a.my / a.s, 0, 0, 1]);
    return H.map(x => x / H[8]);
  };
  const promitni = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
  N.promitni = promitni;

  // ------------------------------------------------------------ značky
  /** Bilineární jas šedého obrazu (S = {g, w, h}). */
  function jas(S, x, y) {
    x = max(0, min(S.w - 1.001, x)); y = max(0, min(S.h - 1.001, y));
    const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * S.w + i, g = S.g;
    return (g[o] * (1 - u) + g[o + 1] * u) * (1 - v) + (g[o + S.w] * (1 - u) + g[o + S.w + 1] * u) * v;
  }
  /** Přečte značku ve čtyřúhelníku → {roh, typ, rohy (v pořadí LH, PH, PD, LD značky)} nebo null. */
  function prectiZnacku(S, q) {
    const H = N.homografie([[[0, 0], q[0]], [[1, 0], q[1]], [[1, 1], q[2]], [[0, 1], q[3]]]);
    if (!H) return null;
    const v = [];
    for (let r = 0; r < 6; r++) for (let s = 0; s < 6; s++) {
      let a = 0; for (const dx of [0.35, 0.65]) for (const dy of [0.35, 0.65]) { const [x, y] = promitni(H, (s + dx) / 6, (r + dy) / 6); a += jas(S, x, y); }
      v.push(a / 4);
    }
    // bílá těsně kolem značky (tichá zóna)
    let bila = 0; for (const [x, y] of [[-0.09, 0.5], [1.09, 0.5], [0.5, -0.09], [0.5, 1.09]]) { const [X, Y] = promitni(H, x, y); bila += jas(S, X, Y); } bila /= 4;
    let cerna = 0, nk = 0;
    for (let r = 0; r < 6; r++) for (let s = 0; s < 6; s++) if (!r || !s || r === 5 || s === 5) { cerna += v[r * 6 + s]; nk++; } cerna /= nk;
    if (bila - cerna < 25) return null;
    const prah = (bila + cerna) / 2;
    let bity = 0;
    for (let r = 0; r < 6; r++) for (let s = 0; s < 6; s++) {
      const tm = v[r * 6 + s] < prah;
      if (!r || !s || r === 5 || s === 5) { if (!tm) return null; continue; }
      if (tm) bity |= 1 << (15 - ((r - 1) * 4 + s - 1));
    }
    const d = N.dekoduj(bity);
    if (!d || d.typ >= Object.keys(N.TYPY_LISTU).length) return null;
    return { roh: d.roh, typ: d.typ, chyb: d.chyb, rohy: [0, 1, 2, 3].map(i => q[(i + d.otoceni) % 4]) };
  }
  /** Zpřesní rohy čtyřúhelníku: každá hrana = přímka proložená místy s polovičním jasem. */
  function zpresni(S, q) {
    const primky = [];
    for (let k = 0; k < 4; k++) {
      const a = q[k], c = q[(k + 1) % 4], L = hypot(c[0] - a[0], c[1] - a[1]), tx = (c[0] - a[0]) / L, ty = (c[1] - a[1]) / L, nx = ty, ny = -tx;   // ven
      const R = max(2.5, L * 0.09), body = [];
      for (let i = 0; i < 24; i++) {
        const t = L * (0.1 + 0.8 * i / 23), x = a[0] + tx * t, y = a[1] + ty * t;
        const pr = []; for (let d = -R; d <= R + 1e-9; d += 0.5) pr.push(jas(S, x + nx * d, y + ny * d));
        const lo = min(...pr.slice(0, 3)), hi = max(...pr.slice(-3));
        if (hi - lo < 20) continue;
        const p = (lo + hi) / 2;
        for (let j = 1; j < pr.length; j++) if (pr[j - 1] < p && pr[j] >= p) { const d = -R + 0.5 * (j - 1 + (p - pr[j - 1]) / (pr[j] - pr[j - 1])); body.push([x + nx * d, y + ny * d]); break; }
      }
      if (body.length < 8) return null;
      let zb = body, pr = null;
      for (let kolo = 0; kolo < 3; kolo++) {
        let mx = 0, my = 0; for (const b of zb) { mx += b[0]; my += b[1]; } mx /= zb.length; my /= zb.length;
        let xx = 0, yy = 0, xy = 0; for (const b of zb) { const u = b[0] - mx, v = b[1] - my; xx += u * u; yy += v * v; xy += u * v; }
        const u = 0.5 * Math.atan2(2 * xy, xx - yy); pr = { x: mx, y: my, dx: Math.cos(u), dy: Math.sin(u) };
        const od = zb.map(b => abs((b[0] - mx) * pr.dy - (b[1] - my) * pr.dx)), lim = max(0.3, 2 * od.slice().sort((p, r) => p - r)[od.length >> 1]);
        const nove = zb.filter((b, i) => od[i] <= lim); if (nove.length < 6 || nove.length === zb.length) break; zb = nove;
      }
      primky.push(pr);
    }
    const out = [];
    for (let k = 0; k < 4; k++) {
      const p = primky[(k + 3) % 4], r = primky[k], det = p.dx * r.dy - p.dy * r.dx;
      if (abs(det) < 0.05) return null;
      const t = ((r.x - p.x) * r.dy - (r.y - p.y) * r.dx) / det, b = [p.x + p.dx * t, p.y + p.dy * t];
      if (hypot(b[0] - q[k][0], b[1] - q[k][1]) > hypot(q[k][0] - q[(k + 1) % 4][0], q[k][1] - q[(k + 1) % 4][1]) * 0.15 + 2) return null;
      out.push(b);
    }
    return out;
  }

  /** Najde rohové značky → [{roh, typ, rohy: [[x, y] × 4] v px fotky}]. */
  N.najdiZnacky = function (o) {
    const nalez = new Map();
    const plna = seda(o, 1);
    for (const cil of [1500, 2400, 900]) {
      const k = max(1, round(max(o.w, o.h) / cil)), S = k === 1 ? plna : seda(o, k);
      for (const [okno, pomer] of [[ceil(max(S.w, S.h) / 28), 0.78], [ceil(max(S.w, S.h) / 14), 0.7]]) {
        const b = prahuj(S, okno, pomer), mez = max(S.w, S.h);
        for (const c of casti(b, S.w, S.h, 80)) {
          const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1;
          if (min(bw, bh) < 14 || max(bw, bh) > mez * 0.3 || max(bw, bh) > 4 * min(bw, bh)) continue;
          // krajní body řádků stačí na obálku
          const kr = new Map(); for (const i of c.pix) { const x = i % S.w, y = (i / S.w) | 0, z = kr.get(y); if (!z) kr.set(y, [x, x]); else { if (x < z[0]) z[0] = x; if (x > z[1]) z[1] = x; } }
          const body = []; for (const [y, [a, z]] of kr) body.push([a, y], [z + 1, y], [a, y + 1], [z + 1, y + 1]);
          const ob = obalka(body), q = ctyruhelnik(ob);
          if (!q || plocha(q) < 0.86 * plocha(ob)) continue;
          const zn = prectiZnacku(S, q);
          if (!zn) continue;
          const hrube = zn.rohy.map(p => [p[0] * k - 0.5, p[1] * k - 0.5]);
          // (S má střed pixelu v celých číslech, okraj čtverce leží o půl pixelu vedle)
          const pr = zpresni(plna, hrube) || hrube, st = nalez.get(zn.roh);
          const vel = plocha(pr);
          if (!st || zn.chyb < st.chyb || (zn.chyb === st.chyb && vel > st.vel)) nalez.set(zn.roh, { roh: zn.roh, typ: zn.typ, chyb: zn.chyb, vel, rohy: pr });
        }
        if (nalez.size === 4) break;
      }
      if (nalez.size === 4) break;
    }
    // typ listu podle většiny; značky s jiným typem jsou omyl
    const v = [...nalez.values()], poc = {}; for (const z of v) poc[z.typ] = (poc[z.typ] || 0) + 1;
    const typ = +Object.keys(poc).sort((a, b) => poc[b] - poc[a])[0];
    return v.filter(z => z.typ === typ).sort((a, b) => a.roh - b.roh);
  };

  /** Umístění listu ze značek → {H (mm → px), typ, format, chyba (mm, střední)} nebo null. */
  N.polohaListu = function (znacky, format) {
    if (!znacky.length) return null;
    const typ = Object.keys(N.TYPY_LISTU).find(t => N.TYPY_LISTU[t].kod === znacky[0].typ);
    let nej = null;
    for (const f of format ? [format] : Object.keys(N.FORMATY)) {
      const rv = N.rozvrh(typ, f), dv = [];
      for (const z of znacky) {
        const m = rv.znacky[z.roh];
        [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, w], i) => dv.push([[m.x + u * m.vel, m.y + w * m.vel], z.rohy[i]]));
      }
      const H = N.homografie(dv), Hi = N.homografie(dv.map(([a, b]) => [b, a]));
      if (!H || !Hi) continue;
      let e = 0; for (const [a, b] of dv) { const p = promitni(Hi, b[0], b[1]); e += (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2; }
      e = sqrt(e / dv.length);
      if (!nej || e < nej.chyba) nej = { H, typ, format: f, chyba: e };
    }
    return nej;
  };

  // ------------------------------------------------------------ převzorkování a osvětlení
  /** Narovnaný list: posun(x, y) → [dx, dy] v mm (dorovnání zvlnění) nebo null. */
  function prevzorkuj(o, H, wmm, hmm, px, posun) {
    const w = round(wmm * px), h = round(hmm * px), out = new Uint8ClampedArray(w * h * 4), d = o.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let mx = (x + 0.5) / px, my = (y + 0.5) / px;
      if (posun) { const p = posun(mx, my); mx += p[0]; my += p[1]; }
      const q = H[6] * mx + H[7] * my + H[8], X = (H[0] * mx + H[1] * my + H[2]) / q, Y = (H[3] * mx + H[4] * my + H[5]) / q, z = (y * w + x) * 4;
      out[z + 3] = 255;
      if (X < 0 || Y < 0 || X >= o.w - 1 || Y >= o.h - 1) { out[z] = out[z + 1] = out[z + 2] = 255; continue; }
      const i = X | 0, j = Y | 0, u = X - i, v = Y - j, a = (j * o.w + i) * 4, b = a + o.w * 4;
      for (let c = 0; c < 3; c++) out[z + c] = (d[a + c] * (1 - u) + d[a + 4 + c] * u) * (1 - v) + (d[b + c] * (1 - u) + d[b + 4 + c] * u) * v + 0.5;
    }
    return { data: out, w, h };
  }
  /** Vyrovná osvětlení na místě: pozadí = 80. percentil v dlaždicích 6 mm (vyhlazený), papír → 245. */
  function vyrovnej(o, px) {
    const dl = round(6 * px), nx = ceil(o.w / dl), ny = ceil(o.h / dl), P = [0, 1, 2].map(() => new Float32Array(nx * ny)), hist = new Uint32Array(256);
    for (let c = 0; c < 3; c++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      hist.fill(0); let n = 0;
      for (let y = j * dl; y < min(o.h, (j + 1) * dl); y += 2) for (let x = i * dl; x < min(o.w, (i + 1) * dl); x += 2) { hist[o.data[(y * o.w + x) * 4 + c]]++; n++; }
      let s = 0, v = 255; for (; v > 0; v--) { s += hist[v]; if (s >= n * 0.2) break; }
      P[c][j * nx + i] = max(20, v);
    }
    for (let c = 0; c < 3; c++) {
      const Q = P[c], R = new Float32Array(Q.length);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {     // medián 3×3 (dlaždice přes značku nebo sytou kresbu)
        const v = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < nx && y < ny) v.push(Q[y * nx + x]); }
        v.sort((a, b) => a - b); R[j * nx + i] = v[v.length >> 1];
      }
      for (let y = 0; y < o.h; y++) {
        const fy = max(0, min(ny - 1, (y + 0.5) / dl - 0.5)), j = min(ny - 2, fy | 0) < 0 ? 0 : min(ny - 2, fy | 0), v = fy - j;
        for (let x = 0; x < o.w; x++) {
          const fx = max(0, min(nx - 1, (x + 0.5) / dl - 0.5)), i = max(0, min(nx - 2, fx | 0)), u = fx - i, a = j * nx + i;
          const poz = (R[a] * (1 - u) + R[a + 1] * u) * (1 - v) + (R[a + nx] * (1 - u) + R[a + nx + 1] * u) * v, z = (y * o.w + x) * 4 + c;
          o.data[z] = o.data[z] / poz * 245;
        }
      }
    }
    return o;
  }

  // ------------------------------------------------------------ zvlněný papír
  /** Místní posun předtisku (tečky mřížky po 5 mm) v uzlech po 30 mm → funkce posunu, nebo null (mřížka není vidět). */
  function zvlneni(o, rv, px) {
    const KR = 30, OK = 22, DOS = 2, nx = ceil(rv.w / KR) + 1, ny = ceil(rv.h / KR) + 1;
    // „modrost“: červená složka tmavší než modrá (černý ani červený inkoust ji nemají)
    const M = new Float32Array(o.w * o.h);
    for (let i = 0, z = 0; i < M.length; i++, z += 4) M[i] = max(0, min(110, o.data[z + 2] - o.data[z] - 8));
    const dx = new Float32Array(nx * ny), dy = new Float32Array(nx * ny), vaha = new Float32Array(nx * ny);
    const ramy = rv.ramy.filter(r => r.druh === 'pohled'), kr = 0.25, n = round(DOS / kr);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cx = i * KR, cy = j * KR, tecky = [];
      for (const r of ramy) for (let x = max(r.x0 + 5, ceil((cx - OK) / 5) * 5); x <= min(r.x1 - 5, cx + OK); x += 5) for (let y = max(r.y0 + 5, ceil((cy - OK) / 5) * 5); y <= min(r.y1 - 5, cy + OK); y += 5) tecky.push([x, y]);
      if (tecky.length < 12) continue;
      let nej = -1, bx = 0, by = 0, sum = 0, poc = 0;
      const V = new Float32Array((2 * n + 1) ** 2);
      for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) {
        let s = 0;
        for (const [x, y] of tecky) {
          const X = round((x + a * kr) * px - 0.5), Y = round((y + b * kr) * px - 0.5);
          if (X < 1 || Y < 1 || X >= o.w - 1 || Y >= o.h - 1) continue;
          const q = Y * o.w + X; s += M[q] * 2 + M[q - 1] + M[q + 1] + M[q - o.w] + M[q + o.w];
        }
        V[(b + n) * (2 * n + 1) + a + n] = s; sum += s; poc++;
        if (s > nej) { nej = s; bx = a; by = b; }
      }
      const pr = sum / poc;
      if (nej / tecky.length < 30 || nej < 2 * pr) continue;
      const g = (a, b) => abs(a) > n || abs(b) > n ? 0 : V[(b + n) * (2 * n + 1) + a + n];
      const par = (l, s, p) => { const j2 = l - 2 * s + p; return j2 < 0 ? max(-0.5, min(0.5, 0.5 * (l - p) / j2)) : 0; };
      if (abs(bx) === n || abs(by) === n) continue;           // vrchol na kraji dosahu není spolehlivý
      dx[j * nx + i] = (bx + par(g(bx - 1, by), nej, g(bx + 1, by))) * kr;
      dy[j * nx + i] = (by + par(g(bx, by - 1), nej, g(bx, by + 1))) * kr;
      vaha[j * nx + i] = 1;
    }
    const ok = vaha.reduce((a, b) => a + b, 0);
    if (ok < 6) return null;
    // uzly bez měření doplnit od sousedů (rozlévání průměrem)
    for (let kolo = 0; kolo < nx + ny && vaha.some(v => !v); kolo++) {
      const nove = [];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        if (vaha[j * nx + i]) continue;
        let sx = 0, sy = 0, m = 0;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < nx && y < ny && vaha[y * nx + x]) { sx += dx[y * nx + x]; sy += dy[y * nx + x]; m++; } }
        if (m) nove.push([j * nx + i, sx / m, sy / m]);
      }
      for (const [k, a, b] of nove) { dx[k] = a; dy[k] = b; vaha[k] = 0.5; }
    }
    let nejv = 0; for (let k = 0; k < dx.length; k++) nejv = max(nejv, hypot(dx[k], dy[k]));
    const f = (x, y) => {
      const fx = max(0, min(nx - 1.001, x / KR)), fy = max(0, min(ny - 1.001, y / KR)), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, a = j * nx + i;
      const b = D => (D[a] * (1 - u) + D[a + 1] * u) * (1 - v) + (D[a + nx] * (1 - u) + D[a + nx + 1] * u) * v;
      return [b(dx), b(dy)];
    };
    f.nejvetsi = nejv; f.uzlu = ok;
    return f;
  }

  // ------------------------------------------------------------ inkoust
  /** Mapa inkoustu uvnitř pohledů: 0 nic, 1 inkoust; cervena = míra červené 0–255.
      Práh se bere podle šumu papíru; slabé body se přidají jen u silných (hystereze). */
  N.mapaInkoustu = function (o, rv, px, citlivost = 1) {
    const n = o.w * o.h, D = new Uint8Array(n), C = new Uint8Array(n), I = new Uint8Array(n), oblast = new Uint8Array(n);
    // 0,6 mm od rámečku dovnitř – předtištěný rámeček se do kresby nepočítá
    for (const r of rv.ramy) if (r.druh === 'pohled') for (let y = round((r.y0 + 0.6) * px); y < round((r.y1 - 0.6) * px); y++) oblast.fill(1, y * o.w + round((r.x0 + 0.6) * px), y * o.w + round((r.x1 - 0.6) * px));
    const hist = new Uint32Array(256); let poc = 0;
    for (let i = 0, z = 0; i < n; i++, z += 4) {
      if (!oblast[i]) continue;
      const r = o.data[z], g = o.data[z + 1], b = o.data[z + 2];
      D[i] = max(0, 245 - b); C[i] = max(0, r - max(g, b));
      hist[D[i]]++; poc++;
    }
    // šum papíru: 90. percentil tmavosti (kresba pokrývá jen pár procent plochy)
    let s = 0, p90 = 0; for (; p90 < 255; p90++) { s += hist[p90]; if (s >= poc * 0.9) break; }
    const silny = max(62, p90 * 3 + 22) / citlivost, slaby = max(38, p90 * 2 + 12) / citlivost;
    // světle modrý předtisk rozmazaný do modré složky (popisky) – modré body musí být tmavší
    const zas = [];
    const jeModry = z => o.data[z + 2] - o.data[z] > 45 && o.data[z + 2] > 135;
    for (let i = 0; i < n; i++) if (D[i] >= silny && !jeModry(i * 4)) { I[i] = 1; zas.push(i); }
    while (zas.length) {
      const i = zas.pop();
      for (const j of [i - 1, i + 1, i - o.w, i + o.w, i - o.w - 1, i - o.w + 1, i + o.w - 1, i + o.w + 1]) if (j >= 0 && j < n && !I[j] && D[j] >= slaby && !jeModry(j * 4)) { I[j] = 1; zas.push(j); }
    }
    return { inkoust: I, cervena: C, prah: silny };
  };

  // ------------------------------------------------------------ celek
  /** volby: {format, znacky (ruční: [{roh, typ, rohy}]), px, citlivost, postup(text)} */
  function zRohu({ rohy, typ, format }) {
    const rv = N.rozvrh(typ, format), z = rv.znacky, x0 = min(...z.map(m => m.x)), y0 = min(...z.map(m => m.y)), x1 = max(...z.map(m => m.x + m.vel)), y1 = max(...z.map(m => m.y + m.vel));
    const H = N.homografie([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p, i) => [p, rohy[i]]));
    return H && { H, typ, format, chyba: 0 };
  }
  N.narovnejFotku = function (o, volby = {}) {
    const px = volby.px || N.FOTO_PX, hlaseni = [], postup = volby.postup || (() => {});
    postup('Hledám rohové značky…');
    // rohy ručně: vnější rohy čtyř značek na fotce (vlevo nahoře, vpravo nahoře, vpravo dole, vlevo dole) + typ a formát listu
    const znacky = volby.rohy ? [] : volby.znacky || N.najdiZnacky(o);
    if (!volby.rohy && znacky.length < 2) return { chybaText: znacky.length ? 'Našla se jen jedna rohová značka – na fotce musí být aspoň dvě, nejlépe všechny čtyři.' : 'Na fotce se nenašly rohové značky listu.', znacky };
    const P = volby.rohy ? zRohu(volby) : N.polohaListu(znacky, volby.format);
    if (!P) return { chybaText: 'Z nalezených značek nejde určit poloha listu.', znacky };
    if (P.chyba > 2.5) return { chybaText: 'Značky na fotce nesedí k žádnému listu (list je hodně ohnutý, nebo jde o jiný papír).', znacky };
    if (!volby.rohy && znacky.length < 4) hlaseni.push({ druh: 'varovani', text: `Vidět jsou jen ${znacky.length} rohové značky ze 4 – vzdálený okraj listu může být nepřesný.` });
    const rv = N.rozvrh(P.typ, P.format), H = P.H;
    // rozlišení fotky v místě listu
    const a = promitni(H, rv.w / 2, rv.h / 2), b = promitni(H, rv.w / 2 + 10, rv.h / 2), roz = hypot(b[0] - a[0], b[1] - a[1]) / 10;
    if (roz < 5) hlaseni.push({ druh: 'varovani', text: 'Fotka má malé rozlišení (' + roz.toFixed(1).replace('.', ',') + ' px na mm) – tenké čáry se mohou ztratit. Foťte zblízka, ať list vyplní záběr.' });
    postup('Narovnávám list…');
    let obraz = vyrovnej(prevzorkuj(o, H, rv.w, rv.h, px), px);
    const zv = volby.zvlneni === false ? null : zvlneni(obraz, rv, px);
    if (zv && zv.nejvetsi > 0.25) obraz = vyrovnej(prevzorkuj(o, H, rv.w, rv.h, px, zv), px);
    postup('Odděluji kresbu od předtisku…');
    const m = N.mapaInkoustu(obraz, rv, px, volby.citlivost || 1);
    return { typ: P.typ, format: P.format, H, znacky, chyba: P.chyba, rozliseni: roz, zvlneni: zv ? zv.nejvetsi : null, obraz, inkoust: m.inkoust, cervena: m.cervena, px, hlaseni };
  };
  N._foto = { seda, prahuj, zpresni, prevzorkuj, vyrovnej, zvlneni };

  if (typeof module !== 'undefined') module.exports = N;
})(N3D);
