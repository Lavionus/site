/* ============================================================
   sliceform/modely.js – modely pro Sliceform generátor (bez DOM):
   vestavěné ukázky jako implicitní plochy (vzdálenostní funkce, hladké
   sjednocení primitiv – žádné cizí modely), síťování „surface nets“
   (uzavřená síť), načtení STL/OBJ (parsery z papercraft/jadro.js),
   otočení, měřítko a vystředění modelu (osa z nahoru, spodek z = 0).
   V prohlížeči window.SLF_MODELY, v node require.
   ============================================================ */
(function (koren, tovarna) {
  // parsery STL/OBJ: v node hned, v prohlížeči až při načtení souboru (worker je má, stránka si je dotáhne)
  const uzel = typeof module !== 'undefined' && module.exports;
  const API = tovarna(() => (uzel ? require('../papercraft/jadro.js') : koren.PAPERCRAFT));
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else koren.SLF_MODELY = API;
})(typeof self !== 'undefined' ? self : this, function (parsery) {
  'use strict';

  /* ---------- vzdálenostní funkce primitiv ---------- */
  const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
  const koule = (x, y, z, cx, cy, cz, r) => len3(x - cx, y - cy, z - cz) - r;
  /** Elipsoid (přibližná vzdálenost, Quilez). */
  function elipsoid(x, y, z, cx, cy, cz, rx, ry, rz) {
    const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
    const k0 = len3(px, py, pz), k1 = len3(px / rx, py / ry, pz / rz);
    return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  }
  /** Kapsle s proměnným poloměrem (úsečka a→b, poloměry ra → rb). */
  function kapsle(x, y, z, a, b, ra, rb) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
    let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return len3(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
  }
  /** Hladké sjednocení (polynomiální smooth-min). */
  function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  const sminVse = (d, k) => d.reduce((a, b) => smin(a, b, k));

  /* ---------- ukázky (osa z nahoru, předek k −y) ---------- */
  const UKAZKY = {
    koule: {
      nazev: 'Koule', n: 64, box: [[-1, -1, -1], [1, 1, 1]],
      f: (x, y, z) => len3(x, y, z) - 1,
    },
    torus: {
      nazev: 'Torus (kobliha)', n: 72, box: [[-1.45, -1.45, -0.45], [1.45, 1.45, 0.45]],
      f: (x, y, z) => len3(Math.hypot(x, y) - 1, 0, z) - 0.42,
    },
    busta: {
      nazev: 'Busta (hlava s rameny)', n: 80, box: [[-0.95, -0.62, 0.15], [0.95, 0.55, 2.12]],
      f(x, y, z) {
        const d = sminVse([
          elipsoid(x, y, z, 0, 0.02, 1.58, 0.36, 0.43, 0.5),                       // hlava
          elipsoid(x, y, z, 0, -0.13, 1.3, 0.24, 0.26, 0.22),                       // brada a čelist
          kapsle(x, y, z, [0, -0.39, 1.62], [0, -0.47, 1.47], 0.05, 0.075),           // nos
          elipsoid(x, y, z, -0.355, 0.04, 1.56, 0.06, 0.1, 0.14),                   // uši
          elipsoid(x, y, z, 0.355, 0.04, 1.56, 0.06, 0.1, 0.14),
          kapsle(x, y, z, [0, 0.03, 0.95], [0, 0.02, 1.3], 0.18, 0.16),              // krk
          elipsoid(x, y, z, 0, 0.06, 0.62, 0.86, 0.4, 0.42),                        // ramena a hruď
        ], 0.09);
        return Math.max(d, 0.25 - z);   // rovný spodek
      },
    },
    zvire: {
      nazev: 'Dinosaurus (brontosaurus)', n: 96, box: [[-2.15, -0.62, -0.02], [1.95, 0.62, 2.45]],
      f(x, y, z) {
        const nohy = [[0.52, 0.27], [0.52, -0.27], [-0.5, 0.27], [-0.5, -0.27]].map(([nx, ny]) => kapsle(x, y, z, [nx, ny, 0.9], [nx, ny, 0.05], 0.17, 0.15));
        const d = sminVse([
          elipsoid(x, y, z, 0, 0, 0.95, 0.95, 0.46, 0.5),                           // tělo
          ...nohy,
          kapsle(x, y, z, [0.7, 0, 1.12], [1.18, 0, 1.68], 0.24, 0.15),             // krk
          kapsle(x, y, z, [1.18, 0, 1.68], [1.42, 0, 2.12], 0.15, 0.12),
          elipsoid(x, y, z, 1.58, 0, 2.18, 0.27, 0.14, 0.14),                       // hlava
          kapsle(x, y, z, [-0.75, 0, 0.95], [-1.4, 0, 0.66], 0.26, 0.15),          // ocas
          kapsle(x, y, z, [-1.4, 0, 0.66], [-2.0, 0, 0.5], 0.15, 0.05),
        ], 0.12);
        return Math.max(d, -z);   // chodidla na podložce
      },
    },
    vaza: {
      nazev: 'Váza (amfora)', n: 64, box: [[-0.75, -0.75, 0], [0.75, 0.75, 2]],
      f(x, y, z) {
        const t = Math.min(Math.max(z, 0), 2);
        const r = 0.24 + 0.38 * Math.exp(-(((t - 0.62) / 0.42) ** 2)) + 0.07 * Math.exp(-(((t - 1.82) / 0.16) ** 2)) + 0.05 * (1 - t / 2);
        return Math.max((Math.hypot(x, y) - r) * 0.85, -z, z - 1.98);
      },
    },
    srdce: {
      nazev: 'Srdce', n: 72, box: [[-1.25, -0.75, -1.15], [1.25, 0.75, 1.3]],
      f(x, y, z) {
        // klasická algebraická plocha srdce (x² + 9/4·y² + z² − 1)³ − x²z³ − 9/80·y²z³, třetí odmocnina pro rovnoměrnější síťování
        const a = x * x + 2.25 * y * y + z * z - 1;
        return Math.cbrt(a * a * a - x * x * z * z * z - 0.1125 * y * y * z * z * z);
      },
    },
  };

  /* ---------- síťování: surface nets ---------- */
  /** f(x,y,z) < 0 uvnitř; box [[min],[max]]; n = počet buněk podél nejdelší strany. Vrací {poz, idx} (uzavřená, normály ven). */
  function sitZFunkce(f, box, n = 64) {
    const lo = box[0], hi = box[1];
    const rozm = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], h = Math.max(...rozm) / n;
    const o = [lo[0] - 2 * h, lo[1] - 2 * h, lo[2] - 2 * h];
    const nx = Math.ceil(rozm[0] / h) + 4, ny = Math.ceil(rozm[1] / h) + 4, nz = Math.ceil(rozm[2] / h) + 4;
    const sx = nx + 1, sxy = (nx + 1) * (ny + 1);
    const val = new Float64Array((nx + 1) * (ny + 1) * (nz + 1));
    for (let k = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      let v = f(o[0] + i * h, o[1] + j * h, o[2] + k * h);
      if (Math.abs(v) < 1e-9) v = 1e-9;
      if (i === 0 || j === 0 || k === 0 || i === nx || j === ny || k === nz) v = Math.abs(v) + h;   // okraj mřížky vždy venku
      val[i + j * sx + k * sxy] = v;
    }
    const bunka = new Int32Array(nx * ny * nz).fill(-1), poz = [];
    const RO = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
    const HR = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const v8 = new Float64Array(8);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      let neg = 0;
      for (let c = 0; c < 8; c++) { v8[c] = val[(i + RO[c][0]) + (j + RO[c][1]) * sx + (k + RO[c][2]) * sxy]; if (v8[c] < 0) neg++; }
      if (neg === 0 || neg === 8) continue;
      let px = 0, py = 0, pz = 0, m = 0;
      for (const [a, b] of HR) {
        if ((v8[a] < 0) === (v8[b] < 0)) continue;
        const t = v8[a] / (v8[a] - v8[b]);
        px += RO[a][0] + (RO[b][0] - RO[a][0]) * t; py += RO[a][1] + (RO[b][1] - RO[a][1]) * t; pz += RO[a][2] + (RO[b][2] - RO[a][2]) * t; m++;
      }
      bunka[i + j * nx + k * nx * ny] = poz.length / 3;
      poz.push(o[0] + (i + px / m) * h, o[1] + (j + py / m) * h, o[2] + (k + pz / m) * h);
    }
    const idx = [];
    const B = (i, j, k) => bunka[i + j * nx + k * nx * ny];
    const ctyr = (a, b, c, d, ven) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (!ven) { const x = b; b = d; d = x; }
      // kratší úhlopříčka
      const d1 = (poz[3 * a] - poz[3 * c]) ** 2 + (poz[3 * a + 1] - poz[3 * c + 1]) ** 2 + (poz[3 * a + 2] - poz[3 * c + 2]) ** 2;
      const d2 = (poz[3 * b] - poz[3 * d]) ** 2 + (poz[3 * b + 1] - poz[3 * d + 1]) ** 2 + (poz[3 * b + 2] - poz[3 * d + 2]) ** 2;
      if (d1 <= d2) idx.push(a, b, c, a, c, d); else idx.push(a, b, d, b, c, d);
    };
    for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = val[i + j * sx + k * sxy], b = val[i + 1 + j * sx + k * sxy];
      if ((a < 0) !== (b < 0)) ctyr(B(i, j - 1, k - 1), B(i, j, k - 1), B(i, j, k), B(i, j - 1, k), a < 0);
    }
    for (let k = 1; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) {
      const a = val[i + j * sx + k * sxy], b = val[i + (j + 1) * sx + k * sxy];
      if ((a < 0) !== (b < 0)) ctyr(B(i - 1, j, k - 1), B(i - 1, j, k), B(i, j, k), B(i, j, k - 1), a < 0);
    }
    for (let k = 0; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
      const a = val[i + j * sx + k * sxy], b = val[i + j * sx + (k + 1) * sxy];
      if ((a < 0) !== (b < 0)) ctyr(B(i - 1, j - 1, k), B(i, j - 1, k), B(i, j, k), B(i - 1, j, k), a < 0);
    }
    return { poz: new Float32Array(poz), idx: new Uint32Array(idx) };
  }
  /** Síť ukázky; rozlišení n je u každé ukázky ověřené testem (uzavřená síť bez nemanifoldních hran). */
  function ukazka(jmeno, n) {
    const u = UKAZKY[jmeno] || UKAZKY.koule;
    const sit = sitZFunkce(u.f, u.box, n || u.n || 64);
    sit.nazev = u.nazev;
    return sit;
  }

  /* ---------- soubory ---------- */
  /** Načte STL (ArrayBuffer) nebo OBJ (text / ArrayBuffer) → {poz, idx, otoceno}. */
  function nactiSoubor(data, jmeno) {
    const PC = parsery();
    if (!PC) throw new Error('Chybí parsery STL/OBJ (papercraft/jadro.js).');
    const obj = /\.obj$/i.test(jmeno || '');
    const raw = obj ? PC.parseOBJ(typeof data === 'string' ? data : new TextDecoder().decode(data)) : PC.parseSTL(data instanceof ArrayBuffer ? data : data.buffer);
    if (!raw.tris.length) throw new Error('V souboru nejsou žádné trojúhelníky.');
    const otoceno = PC.orientuj(raw.verts, raw.tris);
    const poz = new Float32Array(raw.verts.length * 3), idx = new Uint32Array(raw.tris.length * 3);
    raw.verts.forEach((v, i) => { poz[3 * i] = v[0]; poz[3 * i + 1] = v[1]; poz[3 * i + 2] = v[2]; });
    raw.tris.forEach((t, i) => { idx[3 * i] = t[0]; idx[3 * i + 1] = t[1]; idx[3 * i + 2] = t[2]; });
    return { poz, idx, otoceno, nazev: (jmeno || 'model').replace(/\.[^.]+$/, '') };
  }
  /** Těsnost sítě: hrany s jiným počtem stěn než 2. */
  function rozborSite(sit) {
    const I = sit.idx, nV = sit.poz.length / 3, h = new Map();
    for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = I[t + e], b = I[t + (e + 1) % 3], k = a < b ? a * nV + b : b * nV + a;
      h.set(k, (h.get(k) || 0) + 1);
    }
    let okraj = 0, nemanif = 0;
    for (const c of h.values()) { if (c === 1) okraj++; else if (c > 2) nemanif++; }
    return { trojuhelniku: I.length / 3, vrcholu: nV, okrajovychHran: okraj, nemanifoldHran: nemanif, uzavrena: okraj === 0 && nemanif === 0 };
  }

  /* ---------- příprava: otočení, měřítko, vystředění ---------- */
  /** Otočí (stupně, pořadí X → Y → Z), zvětší na cílovou velikost (největší rozměr nebo výška z) a posadí: x, y na střed, spodek z = 0. */
  function priprav(sit, volby) {
    const rx = (volby.rotX || 0) * Math.PI / 180, ry = (volby.rotY || 0) * Math.PI / 180, rz = (volby.rotZ || 0) * Math.PI / 180;
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const P = sit.poz, n = P.length / 3, Q = new Float32Array(P.length);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const T = new Float64Array(P.length);
    for (let i = 0; i < n; i++) {
      let x = P[3 * i], y = P[3 * i + 1], z = P[3 * i + 2], t;
      t = y * cx - z * sx; z = y * sx + z * cx; y = t;          // X
      t = x * cy + z * sy; z = -x * sy + z * cy; x = t;         // Y
      t = x * cz - y * sz; y = x * sz + y * cz; x = t;          // Z
      T[3 * i] = x; T[3 * i + 1] = y; T[3 * i + 2] = z;
      if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z;
      if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z;
    }
    const roz = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
    const ref = volby.rozmer === 'vyska' ? roz[2] : volby.rozmer === 'sirka' ? roz[0] : Math.max(...roz);
    const k = ref > 0 ? (volby.velikost || 100) / ref : 1;
    const mx = (lo[0] + hi[0]) / 2, my = (lo[1] + hi[1]) / 2;
    for (let i = 0; i < n; i++) { Q[3 * i] = (T[3 * i] - mx) * k; Q[3 * i + 1] = (T[3 * i + 1] - my) * k; Q[3 * i + 2] = (T[3 * i + 2] - lo[2]) * k; }
    const box = [[-roz[0] * k / 2, -roz[1] * k / 2, 0], [roz[0] * k / 2, roz[1] * k / 2, roz[2] * k]];
    return { poz: Q, idx: sit.idx, box, meritko: k, nazev: sit.nazev };
  }
  function objem(sit) {
    const P = sit.poz, I = sit.idx; let v = 0;
    for (let t = 0; t < I.length; t += 3) {
      const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
      v += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
    }
    return v / 6;
  }

  return { UKAZKY, ukazka, sitZFunkce, nactiSoubor, rozborSite, priprav, objem, smin, elipsoid, kapsle, koule };
});
