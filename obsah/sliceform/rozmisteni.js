/* ============================================================
   sliceform/rozmisteni.js – rozmístění tvarových dílů na desky / archy (bez DOM).
   Rastrové „zleva shora“: díl se převede na buňky (obrys přes DDA + vnitřek
   po řádcích), obsazení se rozšíří o polovinu mezery – dva díly pak mají vždy
   aspoň „mezera“ mm mezi sebou a leží uvnitř okrajů desky. Otvory dílů
   (prstence) zůstávají volné pro menší díly. Natáčení 0/180/90° nebo i podle
   nejmenšího opsaného obdélníku. Největší díly první, první deska, kam se vejde.
   Vstup dílu: {id, smycky: [[[x,y]…]…]} v mm (osa y dolů).
   Výstup: {desky: [{dily: [{id, uhel, tx, ty, stred}]}], nezarazeno: [id], kde: {id: {deska, uhel, tx, ty}}, bunka}.
   Bod dílu (x, y) leží na desce v (x·cos − y·sin + tx, x·sin + y·cos + ty).
   V prohlížeči window.SLF_ROZ, v node require.
   ============================================================ */
(function (koren, tovarna) {
  const API = tovarna();
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else koren.SLF_ROZ = API;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const otoc = (sm, u) => { const c = Math.cos(u), s = Math.sin(u); return sm.map(q => [q[0] * c - q[1] * s, q[0] * s + q[1] * c]); };
  function plocha(smycky) {
    let a = 0;
    for (const sm of smycky) for (let i = 0, n = sm.length; i < n; i++) { const p = sm[i], q = sm[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; }
    return Math.abs(a / 2);
  }
  /** Úhel nejmenšího opsaného obdélníku (konvexní obal + otáčení po hranách). */
  function uhelObalu(smycky) {
    const b = smycky.flat().slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    if (b.length < 3) return 0;
    const cr = (o, a, c) => (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]);
    const dol = [], hor = [];
    for (const p of b) { while (dol.length >= 2 && cr(dol[dol.length - 2], dol[dol.length - 1], p) <= 0) dol.pop(); dol.push(p); }
    for (let i = b.length - 1; i >= 0; i--) { const p = b[i]; while (hor.length >= 2 && cr(hor[hor.length - 2], hor[hor.length - 1], p) <= 0) hor.pop(); hor.push(p); }
    const h = dol.slice(0, -1).concat(hor.slice(0, -1));
    let nej = 0, min = Infinity;
    for (let i = 0; i < h.length; i++) {
      const p = h[i], q = h[(i + 1) % h.length], u = -Math.atan2(q[1] - p[1], q[0] - p[0]);
      const o = otoc(h, u);
      const xs = o.map(x => x[0]), ys = o.map(x => x[1]);
      const a = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
      if (a < min - 1e-9) { min = a; nej = u; }
    }
    return nej;
  }

  /** Rastr dílu v natočení u: {w, h (buňky bez rozšíření), bx, by (posun obalu), radky: [[[a,b]…]…] rozšířené o k (řádek r ↔ y = r − k)}. */
  function rastr(smycky, u, c, k) {
    const sm = smycky.map(x => otoc(x, u));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of sm) for (const q of s) { if (q[0] < x0) x0 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[0] > x1) x1 = q[0]; if (q[1] > y1) y1 = q[1]; }
    const w = Math.max(1, Math.floor((x1 - x0) / c - 1e-9) + 1), h = Math.max(1, Math.floor((y1 - y0) / c - 1e-9) + 1);
    const m = new Uint8Array(w * h);
    const oznac = (i, j) => { if (i >= 0 && j >= 0 && i < w && j < h) m[j * w + i] = 1; };
    for (const s of sm) for (let e = 0, n = s.length; e < n; e++) {
      // DDA (Amanatides–Woo) – všechny buňky, kterými hrana prochází
      let ax = (s[e][0] - x0) / c, ay = (s[e][1] - y0) / c;
      const bx = (s[(e + 1) % n][0] - x0) / c, by = (s[(e + 1) % n][1] - y0) / c;
      let i = Math.floor(ax), j = Math.floor(ay);
      const ie = Math.floor(bx), je = Math.floor(by), dx = bx - ax, dy = by - ay;
      const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
      const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity, tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
      let tmx = dx !== 0 ? ((sx > 0 ? i + 1 : i) - ax) / dx : Infinity, tmy = dy !== 0 ? ((sy > 0 ? j + 1 : j) - ay) / dy : Infinity;
      oznac(i, j);
      for (let g = 0; g < 4 * (w + h) && !(i === ie && j === je); g++) {
        if (Math.abs(tmx - tmy) < 1e-12) { oznac(i + sx, j); oznac(i, j + sy); i += sx; j += sy; tmx += tdx; tmy += tdy; }
        else if (tmx < tmy) { if (tmx > 1) break; i += sx; tmx += tdx; }
        else { if (tmy > 1) break; j += sy; tmy += tdy; }
        oznac(i, j);
      }
      oznac(ie, je);
    }
    // vnitřek: středy buněk po řádcích (sudá–lichá)
    for (let j = 0; j < h; j++) {
      const y = y0 + (j + 0.5) * c, xs = [];
      for (const s of sm) for (let e = 0, n = s.length; e < n; e++) {
        const p = s[e], q = s[(e + 1) % n];
        if ((p[1] > y) !== (q[1] > y)) xs.push(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]));
      }
      xs.sort((a, b) => a - b);
      for (let t = 0; t + 1 < xs.length; t += 2) {
        const a = Math.ceil((xs[t] - x0) / c - 0.5), b = Math.floor((xs[t + 1] - x0) / c - 0.5);
        for (let i = a; i <= b; i++) oznac(i, j);
      }
    }
    // rozšíření o k buněk (čtverec) → řádky úseků
    const W = w + 2 * k, Hh = h + 2 * k, vod = new Uint8Array(W * h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) if (m[j * w + i]) for (let d = 0; d <= 2 * k; d++) vod[j * W + i + d] = 1;
    }
    const radky = [];
    for (let r = 0; r < Hh; r++) {
      const usek = [];
      let zac = -1;
      for (let i = 0; i < W; i++) {
        let obs = 0;
        for (let d = -k; d <= k && !obs; d++) { const j = r - k + d; if (j >= 0 && j < h && vod[j * W + i]) obs = 1; }
        if (obs && zac < 0) zac = i;
        if (!obs && zac >= 0) { usek.push([zac, i - 1]); zac = -1; }
      }
      if (zac >= 0) usek.push([zac, W - 1]);
      radky.push(usek);
    }
    return { w, h, bx: x0, by: y0, radky, k };
  }

  function novaDeska(cols, rows) {
    const R = new Int32Array(cols * rows), Q = new Int32Array(cols * rows), occ = new Uint8Array(cols * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) R[y * cols + x] = cols - x;
    return { cols, rows, R, Q, occ, dily: [], volno: cols * rows };
  }
  function prepocitejRadek(d, y) {
    const { cols, R, Q, occ } = d, o = y * cols;
    let f = 0, q = 0;
    for (let x = cols - 1; x >= 0; x--) {
      if (occ[o + x]) { q++; f = 0; } else { f++; q = 0; }
      R[o + x] = f; Q[o + x] = q;
    }
  }
  /** Volná pozice (levý horní roh nerozšířeného rastru v buňkách) nebo null. */
  function najdi(d, r) {
    const { cols, rows, R, Q } = d, k = r.k;
    for (let iy = 0; iy + r.h <= rows; iy++) {
      let ix = 0;
      while (ix + r.w <= cols) {
        let skok = 0;
        for (let rr = 0; rr < r.radky.length && !skok; rr++) {
          const y = iy - k + rr;
          if (y < 0 || y >= rows) continue;
          for (const [a, b] of r.radky[rr]) {
            let x0 = ix - k + a, x1 = ix - k + b;
            if (x0 < 0) x0 = 0; if (x1 >= cols) x1 = cols - 1;
            if (x0 > x1) continue;
            const f = R[y * cols + x0];
            if (f >= x1 - x0 + 1) continue;
            if (f === 0) skok = Q[y * cols + x0];
            else skok = x0 + f < cols ? f + Q[y * cols + x0 + f] : cols;
            if (x0 !== ix - k + a) skok = 1;   // úsek oříznutý levým okrajem – opatrně po jedné
            skok = Math.max(1, skok);
            break;
          }
        }
        if (!skok) return [ix, iy];
        ix += skok;
      }
    }
    return null;
  }
  function poloz(d, r, ix, iy) {
    const { cols, rows, occ } = d, k = r.k;
    for (let rr = 0; rr < r.radky.length; rr++) {
      const y = iy - k + rr;
      if (y < 0 || y >= rows) continue;
      for (const [a, b] of r.radky[rr]) for (let x = Math.max(0, ix - k + a); x <= Math.min(cols - 1, ix - k + b); x++) { if (!occ[y * cols + x]) d.volno--; occ[y * cols + x] = 1; }
      prepocitejRadek(d, y);
    }
  }

  /**
   * dily: [{id, smycky}], v: {w, h, okraj, mezera, otaceni: 'ne'|'180'|'vse'|'volne', bunka?}
   */
  function rozmisti(dily, v) {
    const W = v.w - 2 * v.okraj, H = v.h - 2 * v.okraj;
    const c = v.bunka || Math.min(2.5, Math.max(0.35, Math.max(v.w, v.h) / 520));
    const k = Math.ceil((Math.floor(v.mezera / c + 1e-9) + 1) / 2);
    const cols = Math.floor(W / c + 1e-9), rows = Math.floor(H / c + 1e-9);
    const desky = [], nezarazeno = [], kde = {};
    if (cols < 1 || rows < 1) return { desky, nezarazeno: dily.map(d => d.id), kde, bunka: c };
    const uhly = d => {
      const z = v.otaceni === 'ne' ? [0] : v.otaceni === '180' ? [0, Math.PI] : [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2];
      if (v.otaceni === 'volne') { const u = uhelObalu(d.smycky); for (let i = 0; i < 4; i++) z.push(u + i * Math.PI / 2); }
      return z;
    };
    const serazene = dily.map(d => ({ d, a: plocha(d.smycky) })).sort((x, y) => y.a - x.a);
    for (const { d, a } of serazene) {
      const rastry = uhly(d).map(u => ({ u, r: rastr(d.smycky, u, c, k) }));
      const vejde = rastry.filter(x => x.r.w <= cols && x.r.h <= rows);
      if (!vejde.length) { nezarazeno.push(d.id); continue; }
      let umisteno = null;
      for (let di = 0; di <= desky.length && !umisteno; di++) {
        if (di === desky.length) desky.push(novaDeska(cols, rows));
        const deska = desky[di];
        if (deska.volno * c * c < a * 0.9) continue;
        let nej = null;
        for (const x of vejde) {
          const pos = najdi(deska, x.r);
          if (!pos) continue;
          const sk = (pos[1] + x.r.h) * 1e6 + pos[0] + x.r.w * 1e-3;
          if (!nej || sk < nej.sk) nej = { sk, pos, x };
        }
        if (nej) umisteno = { di, ...nej };
        else if (di === desky.length - 1 && !deska.dily.length) { desky.pop(); break; }
      }
      if (!umisteno) { nezarazeno.push(d.id); continue; }
      const { di, pos, x } = umisteno, deska = desky[di];
      poloz(deska, x.r, pos[0], pos[1]);
      const tx = v.okraj + pos[0] * c - x.r.bx, ty = v.okraj + pos[1] * c - x.r.by;
      const u = { id: d.id, uhel: x.u, tx, ty, stred: [v.okraj + (pos[0] + x.r.w / 2) * c, v.okraj + (pos[1] + x.r.h / 2) * c] };
      deska.dily.push(u);
      kde[d.id] = { deska: di, uhel: x.u, tx, ty };
    }
    return { desky: desky.filter(x => x.dily.length).map(x => ({ dily: x.dily, vyuzitoBunek: x.cols * x.rows - x.volno })), nezarazeno, kde, bunka: c, k };
  }
  const transformuj = (m, q) => { const c = Math.cos(m.uhel), s = Math.sin(m.uhel); return [q[0] * c - q[1] * s + m.tx, q[0] * s + q[1] * c + m.ty]; };

  return { rozmisti, rastr, uhelObalu, transformuj, plocha };
});
