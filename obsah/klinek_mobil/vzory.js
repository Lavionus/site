/* Klínek pod mobil – vzory odlehčení profilu (bez DOM, bez manifoldu; běží i v node).
   bunky(vzor, oblast, volby) → pole konvexních mnohoúhelníků [[x, z]…] (celé buňky mřížky / voronoi), které stavba
   zmenší o půl žebra, ořízne oblastí a zaoblí. Kruhy vrací přímo otvory (jen celé uvnitř oblasti).
   oblast = {polys: [[x, z]…] (obrysy, sudý–lichý), box: [x0, z0, x1, z1], plocha}; volby = {bunka, zebro, seed, relaxace, natoceni}.
   strecha45(poly) → otvor se stříškou 45° (tisk spodkem dolů bez podpor). */
(function () {
  'use strict';
  /** Seedovaný generátor (mulberry32). */
  function nahoda(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  /** Bod v oblasti (sudý–lichý přes všechny obrysy). */
  function uvnitr(polys, x, z) {
    let c = false;
    for (const b of polys) for (let i = 0, j = b.length - 1; i < b.length; j = i++) {
      const [xi, zi] = b[i], [xj, zj] = b[j];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
    }
    return c;
  }
  /** Ořez konvexního mnohoúhelníku polorovinou a·x + b·z ≤ c. */
  function orez(poly, a, b, c) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c;
      if (dp <= 0) out.push(p);
      if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) { const t = dp / (dp - dq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    }
    return out;
  }
  const otoc = (b, th, cx, cz) => { const c = Math.cos(th), s = Math.sin(th); return b.map(([x, z]) => [cx + (x - cx) * c - (z - cz) * s, cz + (x - cx) * s + (z - cz) * c]); };

  /** Pravidelná mřížka: generátor buněk v natočeném rámu kolem středu oblasti. */
  function mrizka(oblast, natoceni, gen) {
    const [x0, z0, x1, z1] = oblast.box, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, R = Math.hypot(x1 - x0, z1 - z0) / 2 + 1;
    const out = [];
    for (const b of gen(cx, cz, R)) {
      const q = otoc(b, natoceni, cx, cz);
      // jen buňky, jejichž obálka zasahuje do obálky oblasti
      const xs = q.map(t => t[0]), zs = q.map(t => t[1]);
      if (Math.max(...xs) > x0 - 1 && Math.min(...xs) < x1 + 1 && Math.max(...zs) > z0 - 1 && Math.min(...zs) < z1 + 1) out.push(q);
    }
    return out;
  }
  function sestiuhelniky(oblast, v) {
    const a = v.bunka, rc = a / Math.sqrt(3), dz = 1.5 * rc;
    return mrizka(oblast, v.natoceni, (cx, cz, R) => {
      const out = [], nz = Math.ceil(R / dz) + 1, nx = Math.ceil(R / a) + 1;
      for (let j = -nz; j <= nz; j++) for (let i = -nx; i <= nx; i++) {
        const x = cx + i * a + (j & 1 ? a / 2 : 0), z = cz + j * dz;
        out.push(Array.from({ length: 6 }, (_, k) => { const f = Math.PI / 2 + k * Math.PI / 3; return [x + rc * Math.cos(f), z + rc * Math.sin(f)]; }));
      }
      return out;
    });
  }
  function kosoctverce(oblast, v) {
    const w = v.bunka * 1.15, h = v.bunka * 1.6;
    return mrizka(oblast, v.natoceni, (cx, cz, R) => {
      const out = [], nx = Math.ceil(R / w) + 1, nz = Math.ceil(R / h) + 1;
      for (let j = -nz; j <= nz; j++) for (let i = -nx; i <= nx; i++) for (const [ox, oz] of [[0, 0], [w / 2, h / 2]]) {
        const x = cx + i * w + ox, z = cz + j * h + oz;
        out.push([[x, z - h / 2], [x + w / 2, z], [x, z + h / 2], [x - w / 2, z]]);
      }
      return out;
    });
  }
  function trojuhelniky(oblast, v) {
    const a = v.bunka * 1.5, h = a * Math.sqrt(3) / 2;
    return mrizka(oblast, v.natoceni, (cx, cz, R) => {
      const out = [], nx = Math.ceil(R / a) + 2, nz = Math.ceil(R / h) + 1;
      for (let j = -nz; j <= nz; j++) for (let i = -nx; i <= nx; i++) {
        const x = cx + i * a + (j & 1 ? a / 2 : 0), z = cz + j * h;
        out.push([[x, z], [x + a, z], [x + a / 2, z + h]]);
        out.push([[x + a / 2, z + h], [x + a, z], [x + 1.5 * a, z + h]]);
      }
      return out;
    });
  }
  function sterbiny(oblast, v) {
    const a = v.bunka * 0.8;
    return mrizka(oblast, v.natoceni, (cx, cz, R) => {
      const out = [], n = Math.ceil(R / a) + 1;
      for (let i = -n; i <= n; i++) { const x = cx + i * a - a / 2; out.push([[x, cz - R], [x + a, cz - R], [x + a, cz + R], [x, cz + R]]); }
      return out;
    });
  }
  /** Kruhy v šestiúhelníkové mřížce – vrací rovnou otvory (střed a poloměr), jen celé uvnitř oblasti zmenšené o r. */
  function kruhy(oblast, v, vnitrni) {
    const a = v.bunka, r = Math.max(0.8, (a - v.zebro) / 2), dz = a * Math.sqrt(3) / 2;
    const st = mrizka(oblast, v.natoceni, (cx, cz, R) => {
      const out = [], nz = Math.ceil(R / dz) + 1, nx = Math.ceil(R / a) + 1;
      for (let j = -nz; j <= nz; j++) for (let i = -nx; i <= nx; i++) out.push([[cx + i * a + (j & 1 ? a / 2 : 0), cz + j * dz]]);
      return out;
    });
    return st.map(b => b[0]).filter(([x, z]) => uvnitr(vnitrni || oblast.polys, x, z)).map(([x, z]) => ({ x, z, r }));
  }
  /** Voronoi: body rovnoměrně v oblasti (Lloydova relaxace), buňky = průniky polorovin. */
  function voronoi(oblast, v) {
    const rnd = nahoda(v.seed * 2654435761 + 17);
    const [x0, z0, x1, z1] = oblast.box, W = x1 - x0, H = z1 - z0;
    const n = Math.max(1, Math.round(oblast.plocha / (v.bunka * v.bunka * 0.866)));
    const body = [];
    for (let pokus = 0; body.length < n && pokus < n * 400; pokus++) {
      const x = x0 + rnd() * W, z = z0 + rnd() * H;
      if (uvnitr(oblast.polys, x, z)) body.push([x, z]);
    }
    if (!body.length) return [];
    // Lloydova relaxace na mřížce vzorků
    const krok = Math.max(0.35, v.bunka / 7), vz = [];
    for (let z = z0 + krok / 2; z < z1; z += krok) for (let x = x0 + krok / 2; x < x1; x += krok) if (uvnitr(oblast.polys, x, z)) vz.push([x, z]);
    for (let it = 0; it < v.relaxace && vz.length; it++) {
      const sx = new Float64Array(body.length), sz = new Float64Array(body.length), sn = new Float64Array(body.length);
      for (const [x, z] of vz) {
        let nej = 0, d = Infinity;
        for (let i = 0; i < body.length; i++) { const dd = (body[i][0] - x) ** 2 + (body[i][1] - z) ** 2; if (dd < d) { d = dd; nej = i; } }
        sx[nej] += x; sz[nej] += z; sn[nej]++;
      }
      for (let i = 0; i < body.length; i++) if (sn[i]) body[i] = [sx[i] / sn[i], sz[i] / sn[i]];
    }
    const rozsah = [[x0 - W, z0 - H], [x1 + W, z0 - H], [x1 + W, z1 + H], [x0 - W, z1 + H]];
    const dosah = (4 * v.bunka) ** 2;
    return body.map(([px, pz], i) => {
      let c = rozsah;
      for (let j = 0; j < body.length && c.length; j++) {
        if (j === i) continue;
        const [qx, qz] = body[j];
        if ((qx - px) ** 2 + (qz - pz) ** 2 > dosah) continue;
        c = orez(c, qx - px, qz - pz, (qx * qx + qz * qz - px * px - pz * pz) / 2);
      }
      return c;
    }).filter(c => c.length >= 3);
  }
  function bunky(vzor, oblast, v) {
    if (vzor === 'sestiuhelniky') return sestiuhelniky(oblast, v);
    if (vzor === 'kosoctverce') return kosoctverce(oblast, v);
    if (vzor === 'trojuhelniky') return trojuhelniky(oblast, v);
    if (vzor === 'sterbiny') return sterbiny(oblast, v);
    if (vzor === 'voronoi') return voronoi(oblast, v);
    return [];
  }

  /** Stříška 45° nad otvorem: největší „stan“ se sklony ±45°, který se vejde pod horní obrys otvoru. → mnohoúhelník stanu. */
  function strecha45(poly) {
    const xs = poly.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    if (x1 - x0 < 1e-6) return null;
    const N = 64, horni = [];
    for (let i = 0; i <= N; i++) {
      const x = x0 + (x1 - x0) * (0.002 + 0.996 * i / N);
      let z = -Infinity;
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length];
        if ((a[0] <= x && b[0] >= x) || (b[0] <= x && a[0] >= x)) {
          const zz = Math.abs(b[0] - a[0]) < 1e-9 ? Math.max(a[1], b[1]) : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
          if (zz > z) z = zz;
        }
      }
      if (Number.isFinite(z)) horni.push([x, z]);
    }
    if (!horni.length) return null;
    let nej = null;
    for (const [xa] of horni) {
      const A = Math.min(...horni.map(([x, z]) => z + Math.abs(x - xa)));
      if (!nej || A > nej[1]) nej = [xa, A];
    }
    const [xa, A] = nej, D = (x1 - x0) + 10;
    return [[xa - D, A - D], [xa + D, A - D], [xa, A]];
  }

  const API = { bunky, kruhy, voronoi, strecha45, uvnitr, nahoda, orez };
  if (typeof module !== 'undefined') module.exports = API; else window.KLIN_VZORY = API;
})();
