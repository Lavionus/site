/* Zenová zahrada – jádro písku (bez DOM, testuje se v node: _test/zen_test.js).
   Písek je výšková mapa v jednotkách buňky; hrábě do ní vtlačí profil brázd, staré stopy pod nimi zmizí. */
(function (koren) {
'use strict';
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const TAU = Math.PI * 2;

/* rýha a hřeben: k = poloha přes zub (0–1), 0,5 = dno rýhy, 0/1 = hřeben */
function brazda(k) { const r = Math.abs(k - Math.floor(k) - 0.5) * 2; return -0.5 + 1.0 * Math.pow(smooth(r), 1.25); }

class Pisek {
  constructor(w, h) {
    this.w = w; this.h = h; this.v = new Float32Array(w * h); this.maska = new Uint8Array(w * h);   // maska: 1 = stojí tu předmět
    this.zmena = null;                          // obdélník změn od posledního vyzvednutí
  }
  oznac(x0, y0, x1, y1) {
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(this.w - 1, x1); y1 = Math.min(this.h - 1, y1);
    if (x1 < x0 || y1 < y0) return;
    const z = this.zmena;
    if (!z) this.zmena = { x0, y0, x1, y1 };
    else { z.x0 = Math.min(z.x0, x0); z.y0 = Math.min(z.y0, y0); z.x1 = Math.max(z.x1, x1); z.y1 = Math.max(z.y1, y1); }
  }
  vyzvedni() { const z = this.zmena; this.zmena = null; return z; }

  /* Tah z bodu a do b. a, b = {x, y, dx, dy} se směrem jízdy (jednotkový) – řezy na obou koncích na sebe
     navazují, takže oblouk nemá mezery. n = {zuby, roztec, hloubka, typ: 'hrabe'|'prkno'} */
  tah(a, b, n) {
    const W = n.typ === 'prkno' ? n.sirka / 2 : n.zuby * n.roztec / 2, okraj = n.typ === 'prkno' ? 10 : n.roztec * 0.9, R = W + okraj;
    const kx = [a.x - a.dy * R, a.x + a.dy * R, b.x - b.dy * R, b.x + b.dy * R], ky = [a.y + a.dx * R, a.y - a.dx * R, b.y + b.dx * R, b.y - b.dx * R];
    const x0 = Math.max(0, Math.floor(Math.min(...kx)) - 1), x1 = Math.min(this.w - 1, Math.ceil(Math.max(...kx)) + 1);
    const y0 = Math.max(0, Math.floor(Math.min(...ky)) - 1), y1 = Math.min(this.h - 1, Math.ceil(Math.max(...ky)) + 1);
    if (x1 < x0 || y1 < y0) return;
    const { v, maska, w } = this, A = n.hloubka;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x; if (maska[i]) continue;
      const pa = (x - a.x) * a.dx + (y - a.y) * a.dy, pb = (b.x - x) * b.dx + (b.y - y) * b.dy;
      if (pa < -0.01 || pb < -0.01) continue;
      const t = pa / (pa + pb || 1), cx = a.x + (b.x - a.x) * t, cy = a.y + (b.y - a.y) * t;
      const nx = -(a.dy + (b.dy - a.dy) * t), ny = a.dx + (b.dx - a.dx) * t, ex = x - cx, ey = y - cy;
      const d = Math.hypot(ex, ey), u = ex * nx + ey * ny < 0 ? -d : d;
      if (d > R) continue;
      if (n.typ === 'prkno') {
        const k = 1 - smooth((d - W) / okraj); v[i] += (0 - v[i]) * 0.8 * k;
        if (d > W) v[i] = Math.max(v[i], 1.1 * Math.sin(Math.PI * (d - W) / okraj));
      } else if (d <= W) v[i] = A * brazda(u / n.roztec + n.zuby / 2);
      else { const s = (d - W) / okraj; v[i] = v[i] * smooth(s) + A * 0.5 * (1 - smooth(s)); }   // hrnutý písek na kraji
    }
    this.oznac(x0, y0, x1, y1);
  }
  /* zapíchnutí a zvednutí hrabí: malá hromádka na začátku a konci tahu */
  hromadka(p, n, smer) {
    const W = n.typ === 'prkno' ? n.sirka / 2 : n.zuby * n.roztec / 2, L = n.typ === 'prkno' ? 9 : n.roztec * 0.8, A = n.hloubka * 0.9;
    const R = Math.ceil(W + L), { v, maska, w } = this;
    for (let y = Math.max(0, Math.floor(p.y - R)); y <= Math.min(this.h - 1, p.y + R); y++) for (let x = Math.max(0, Math.floor(p.x - R)); x <= Math.min(w - 1, p.x + R); x++) {
      const i = y * w + x; if (maska[i]) continue;
      const s = ((x - p.x) * p.dx + (y - p.y) * p.dy) * smer, u = Math.abs(-(x - p.x) * p.dy + (y - p.y) * p.dx);
      if (s < 0 || s > L || u > W) continue;
      const k = Math.sin(Math.PI * s / L) * (1 - smooth((u - W + 4) / 4)); v[i] = Math.max(v[i] * (1 - k * 0.6), v[i] * (1 - k) + A * k);
    }
    this.oznac(Math.floor(p.x - R), Math.floor(p.y - R), Math.ceil(p.x + R), Math.ceil(p.y + R));
  }
  /* otisk po předmětu, který tu stál: mělká prohlubeň s okrajem */
  otisk(x, y, r) {
    const R = Math.ceil(r * 1.25), { v, w } = this;
    for (let j = Math.max(0, Math.floor(y - R)); j <= Math.min(this.h - 1, y + R); j++) for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(w - 1, x + R); i++) {
      const d = Math.hypot(i - x, j - y) / r; if (d > 1.25 || this.maska[j * w + i]) continue;
      v[j * w + i] = d < 0.9 ? -1.6 * (1 - smooth((d - 0.55) / 0.35)) : v[j * w + i] * smooth((d - 0.9) / 0.35) + 1.3 * Math.sin(Math.PI * (d - 0.9) / 0.35);
    }
    this.oznac(Math.floor(x - R), Math.floor(y - R), Math.ceil(x + R), Math.ceil(y + R));
  }
  vyrovnej(nahoda) { const { v } = this; for (let i = 0; i < v.length; i++) v[i] = nahoda ? (nahoda() - 0.5) * 0.25 : 0; this.oznac(0, 0, this.w - 1, this.h - 1); }

  /* ---------- přesná vzdálenost ke kamenům (Felzenszwalb) ---------- */
  vzdalenosti(maska = this.maska) {
    const { w, h } = this, INF = 1e12, d = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), vv = new Int32Array(n), z = new Float64Array(n + 1);
    for (let i = 0; i < d.length; i++) d[i] = maska[i] ? 0 : INF;
    const rada = (od, krok, m) => {
      for (let i = 0; i < m; i++) f[i] = d[od + i * krok];
      let k = 0; vv[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < m; q++) {
        let s; for (;;) { const p = vv[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; }
        if (s <= z[k]) { vv[k] = q; z[k] = -INF; z[k + 1] = INF; } else { k++; vv[k] = q; z[k] = s; z[k + 1] = INF; }
      }
      k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; const p = vv[k]; d[od + q * krok] = (q - p) * (q - p) + f[p]; }
    };
    for (let x = 0; x < w; x++) rada(x, w, h);
    for (let y = 0; y < h; y++) rada(y * w, 1, w);
    const o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = d[i] >= INF / 2 ? 1e6 : Math.sqrt(d[i]);
    return o;
  }

  /* ---------- vzory pro „zahradníka“: cílová výška a pořadí, v jakém se písek hrabe (0–1) ---------- */
  vzor(jmeno, n, stred) {
    const { w, h } = this, sp = n.roztec, A = n.hloubka, cil = new Float32Array(w * h), poradi = new Float32Array(w * h);
    const dist = this.vzdalenosti(), jsou = dist[0] < 1e5, kruhu = 4.5, cx = stred ? stred.x : w / 2, cy = stred ? stred.y : h / 2, rmax = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
    const Rf = sp * 5, ctv = sp * 10;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, d = dist[i]; let f, p = x / w;
      if (jmeno !== 'spirala' && jsou && (jmeno === 'krivky' || d < sp * kruhu)) { f = d / sp; if (jmeno === 'krivky') p = Math.min(1, d / (Math.min(w, h) * 0.75)); }
      else if (jmeno === 'vlny') f = (y + sp * 1.7 * Math.sin(x / (sp * 6.2))) / sp;
      else if (jmeno === 'spirala') { const r = Math.hypot(x - cx, y - cy); f = r / sp - Math.atan2(y - cy, x - cx) / TAU; p = r / rmax; }
      else if (jmeno === 'supiny') {                                   // seigaiha – vějíře přes sebe jako tašky
        let rada = Math.floor(y / (Rf * 0.5)) + 2, nej = -1;
        for (let r = rada; r >= rada - 4 && nej < 0; r--) { const sy = r * Rf * 0.5, pos = r & 1 ? Rf : 0, sx = Math.round((x - pos) / (2 * Rf)) * 2 * Rf + pos, q = Math.hypot(x - sx, y - sy); if (q <= Rf && y <= sy) nej = q; }
        f = (nej < 0 ? 0 : nej) / sp;
      } else if (jmeno === 'sachovnice') { const c = (Math.floor(x / ctv) + Math.floor(y / ctv)) & 1; f = (c ? x % ctv : y % ctv) / sp; }
      else f = y / sp;                                                 // rovné pruhy (a křivky bez kamenů)
      cil[i] = A * brazda(f); poradi[i] = p;
    }
    return { cil, poradi };
  }
  /* soustředné kruhy: kolem předmětu nebo bodu; dist = vzdálenosti ve výřezu z (celá zahrada, když z chybí) */
  kruhy(dist, od, doR, n, z) {
    const { v, maska, w, h } = this; z = z || { x0: 0, y0: 0, x1: w - 1, y1: h - 1 };
    const sp = n.roztec, A = n.hloubka, celkem = n.zuby * sp, W = z.x1 - z.x0 + 1; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = z.y0; y <= z.y1; y++) for (let x = z.x0; x <= z.x1; x++) {
      const d = dist[(y - z.y0) * W + x - z.x0], i = y * w + x; if (d < od || d >= doR || d > celkem + sp * 0.8 || maska[i]) continue;
      if (d <= celkem) v[i] = A * brazda(d / sp); else { const s = (d - celkem) / (sp * 0.8); v[i] = v[i] * smooth(s) + A * 0.5 * (1 - smooth(s)); }
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 >= 0) this.oznac(x0, y0, x1, y1);
  }

  /* výřez pro krok zpět a uložení (0,01 buňky na jednotku) */
  vyrez(z) { const W = z.x1 - z.x0 + 1, H = z.y1 - z.y0 + 1, o = new Int16Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = Math.round(this.v[(z.y0 + y) * this.w + z.x0 + x] * 100); return o; }
  vloz(z, o) { const W = z.x1 - z.x0 + 1, H = z.y1 - z.y0 + 1; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) this.v[(z.y0 + y) * this.w + z.x0 + x] = o[y * W + x] / 100; this.oznac(z.x0, z.y0, z.x1, z.y1); }
}

/* Vyhlazení ruky: hrábě jedou za prstem se zpožděním a natáčejí se plynule. Vrací úseky pro Pisek.tah. */
class Ruka {
  constructor(x, y, o) { this.o = Object.assign({ mekkost: 0.35, krok: 4, otaceni: 0.3 }, o); this.x = this.px = x; this.y = this.py = y; this.dx = 0; this.dy = 0; this.posl = null; this.start = { x, y }; }
  posun(cx, cy) {
    const o = this.o, ven = [];
    if (o.rovne) {                                                      // rovný tah: směr po 15°
      const vx = cx - this.start.x, vy = cy - this.start.y, L = Math.hypot(vx, vy); if (L < 24 && !this.uhel) return ven;
      if (!this.uhel) { const u = Math.round(Math.atan2(vy, vx) / (Math.PI / 12)) * Math.PI / 12; this.uhel = { x: Math.cos(u), y: Math.sin(u) }; }
      const l = vx * this.uhel.x + vy * this.uhel.y; cx = this.start.x + this.uhel.x * l; cy = this.start.y + this.uhel.y * l;
    }
    this.x += (cx - this.x) * o.mekkost; this.y += (cy - this.y) * o.mekkost;
    let vx = this.x - this.px, vy = this.y - this.py, L = Math.hypot(vx, vy);
    while (L >= o.krok) {
      const ux = vx / L, uy = vy / L, bx = this.px + ux * o.krok, by = this.py + uy * o.krok;
      if (!this.posl) { this.dx = ux; this.dy = uy; this.posl = { x: this.px, y: this.py, dx: ux, dy: uy }; ven.zacatek = this.posl; }
      let nx = this.dx + (ux - this.dx) * o.otaceni, ny = this.dy + (uy - this.dy) * o.otaceni; const m = Math.hypot(nx, ny);
      if (m > 0.15) { nx /= m; ny /= m; } else { nx = ux; ny = uy; }
      if (nx * this.dx + ny * this.dy < -0.2) { this.posl = { x: this.px, y: this.py, dx: nx, dy: ny }; }   // obrat – nový řez
      this.dx = nx; this.dy = ny; const b = { x: bx, y: by, dx: nx, dy: ny };
      ven.push([this.posl, b]); this.posl = b; this.px = bx; this.py = by; vx = this.x - bx; vy = this.y - by; L = Math.hypot(vx, vy);
    }
    return ven;
  }
}
koren.ZEN_PISEK = { Pisek, Ruka, brazda, smooth };
if (typeof module !== 'undefined') module.exports = koren.ZEN_PISEK;
})(typeof window !== 'undefined' ? window : globalThis);
