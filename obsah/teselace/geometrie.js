/* Teselace – rovinná geometrie bez DOM a bez three.js (běží i v node, require).
   Mnohoúhelníky [[x, y]…] proti směru hodinových ručiček, izometrie [a, b, c, d, e, f] (x' = a·x + c·y + e, y' = b·x + d·y + f).
   Dláždění (všechny rozměry v mm):
   • escher(e)          – základní buňka (čtverec, rovnoběžník, šestiúhelník, trojúhelník, obdélník) a deformace hran podle symetrie
                           (posunutí T, otočení o 180° kolem středu hrany C, o 90° / 120° kolem vrcholu C4 / C3, klouzavá symetrie G);
                           uživatel kreslí jen „volné“ hrany, ostatní jsou jejich obrazy → dílky zapadnou; rozvinutí po grupě (BFS);
   • archimedes(typ, a) – 3 pravidelné + 8 archimedovských dláždění (motiv buňky, trojúhelníky dopočítané do mezer) + duální Cairo a kosočtverce;
   • penrose(typ, a, n) – drak a šipka (P2) / kosočtverce (P3) dělením Robinsonových trojúhelníků, zámky podle dvoubarevných vrcholů;
   • klobouk(a, N)      – „einstein“ hat (8 draků mřížky [3.4.6.4]) – úsek bez mezer hledaný prohledáváním mřížky draků;
   • polyformy          – pentomina / hexiamonda (výčet volných tvarů + exact cover DLX do obdélníku / rovnoběžníku);
   • voronoi            – náhodná mozaika obdélníku / kruhu (ořez polorovinami, Lloydova relaxace).
   Společné: obarvení sousedů (DSatur + 4 barvy zpětným hledáním), shluk N dílků, třídy shodnosti (otočení + posun), posun hran (miter). */
(function () {
  'use strict';
  const TAU = 2 * Math.PI, rad = s => s * Math.PI / 180, S3 = Math.sqrt(3), PHI = (1 + Math.sqrt(5)) / 2;

  /* ---------------- mnohoúhelníky ---------------- */
  function plocha(P) { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a[0] * b[1] - a[1] * b[0]; } return s / 2; }
  const ccw = P => (plocha(P) < 0 ? P.slice().reverse() : P);
  function teziste(P) {
    let A = 0, x = 0, y = 0;
    for (let i = 0, n = P.length; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], k = a[0] * b[1] - a[1] * b[0];
      A += k; x += (a[0] + b[0]) * k; y += (a[1] + b[1]) * k;
    }
    if (Math.abs(A) < 1e-12) { let sx = 0, sy = 0; for (const p of P) { sx += p[0]; sy += p[1]; } return [sx / P.length, sy / P.length]; }
    return [x / (3 * A), y / (3 * A)];
  }
  function vBode(p, P) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[i], b = P[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function obal(P) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of P) { if (p[0] < b[0]) b[0] = p[0]; if (p[1] < b[1]) b[1] = p[1]; if (p[0] > b[2]) b[2] = p[0]; if (p[1] > b[3]) b[3] = p[1]; }
    return b;
  }
  function dUsecky(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    let t = l > 0 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  function dOkraje(p, P) { let m = Infinity; for (let i = 0; i < P.length; i++) m = Math.min(m, dUsecky(p, P[i], P[(i + 1) % P.length])); return m; }
  /** Protínají se úsečky ab a cd (vlastním průsečíkem, ne koncem)? */
  function protinaji(a, b, c, d) {
    const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d), e = 1e-12;
    return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
  }
  /** Jednoduchý mnohoúhelník (hrany se nekříží)? Mřížka pro rychlost. */
  function jednoduchy(P) {
    const n = P.length;
    if (n < 3) return false;
    const b = obal(P), vel = Math.max(b[2] - b[0], b[3] - b[1]) / Math.max(4, Math.sqrt(n)) || 1, M = new Map();
    const bunky = (a, c) => { const out = []; for (let i = Math.floor(Math.min(a[0], c[0]) / vel); i <= Math.floor(Math.max(a[0], c[0]) / vel); i++) for (let j = Math.floor(Math.min(a[1], c[1]) / vel); j <= Math.floor(Math.max(a[1], c[1]) / vel); j++) out.push(i + ',' + j); return out; };
    for (let i = 0; i < n; i++) for (const k of bunky(P[i], P[(i + 1) % n])) { if (!M.has(k)) M.set(k, []); M.get(k).push(i); }
    for (const L of M.values()) for (let x = 0; x < L.length; x++) for (let y = x + 1; y < L.length; y++) {
      const i = L[x], j = L[y];
      if (Math.abs(i - j) <= 1 || Math.abs(i - j) === n - 1) continue;
      if (protinaji(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) return false;
    }
    return true;
  }
  /** Odstraní opakované a přímé (kolineární) vrcholy. */
  function procisti(P, eps = 1e-9) {
    let Q = P.filter((p, i) => Math.hypot(p[0] - P[(i + 1) % P.length][0], p[1] - P[(i + 1) % P.length][1]) > eps);
    let zmena = true;
    while (zmena && Q.length > 3) {
      zmena = false;
      for (let i = 0; i < Q.length; i++) {
        const a = Q[(i + Q.length - 1) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length];
        const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) * Math.hypot(c[0] - b[0], c[1] - b[1]);
        const dot = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
        if (Math.abs(cr) <= 1e-9 * l && dot > 0) { Q.splice(i, 1); zmena = true; break; }
      }
    }
    return Q;
  }
  /** Posun hran dovnitř o d (miter, vrcholy 1:1). Vrací null, když se některá hrana převrátí nebo kříží (posun je na tvar moc velký). */
  function posunMiter(P, d, kontrola = true) {
    const n = P.length, Q = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n];
      let e1x = b[0] - a[0], e1y = b[1] - a[1], e2x = c[0] - b[0], e2y = c[1] - b[1];
      const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
      e1x /= l1; e1y /= l1; e2x /= l2; e2y /= l2;
      const n1x = -e1y, n1y = e1x, n2x = -e2y, n2y = e2x;   // levé normály = dovnitř (CCW)
      let mx = n1x + n2x, my = n1y + n2y;
      const ml = Math.hypot(mx, my);
      if (ml < 1e-9) { Q[i] = [b[0] + n1x * d, b[1] + n1y * d]; continue; }   // hrana se vrací (hrot 0°)
      mx /= ml; my /= ml;
      const cos = Math.max(0.12, mx * n1x + my * n1y);
      Q[i] = [b[0] + mx * d / cos, b[1] + my * d / cos];
    }
    if (!kontrola) return Q;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], qa = Q[i], qb = Q[(i + 1) % n];
      if ((b[0] - a[0]) * (qb[0] - qa[0]) + (b[1] - a[1]) * (qb[1] - qa[1]) <= 0) return null;
    }
    if (!jednoduchy(Q) || plocha(Q) <= 0) return null;
    return Q;
  }
  /** Bod uvnitř co nejdál od okraje (a od vyloučených kruhů [x, y, r]) – hrubá mřížka + zjemnění. */
  function vnitrniBod(P, vylouc = []) {
    const b = obal(P), c = teziste(P);
    const skore = q => { if (!vBode(q, P)) return -Infinity; let s = dOkraje(q, P); for (const [x, y, r] of vylouc) s = Math.min(s, Math.hypot(q[0] - x, q[1] - y) - r); return s; };
    let best = c, bs = skore(c);
    const N = 18;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const q = [b[0] + (b[2] - b[0]) * i / N, b[1] + (b[3] - b[1]) * j / N], s = skore(q);
      if (s > bs) { bs = s; best = q; }
    }
    let krok = Math.max(b[2] - b[0], b[3] - b[1]) / N;
    for (let k = 0; k < 24; k++) {
      let zlepseno = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
        const q = [best[0] + dx * krok, best[1] + dy * krok], s = skore(q);
        if (s > bs) { bs = s; best = q; zlepseno = true; }
      }
      if (!zlepseno) krok /= 2;
    }
    return { bod: best, r: bs };
  }

  /* ---------------- izometrie ---------------- */
  const I0 = [1, 0, 0, 1, 0, 0];
  const iso = {
    posun: (x, y) => [1, 0, 0, 1, x, y],
    rot: (u, cx = 0, cy = 0) => { const c = Math.cos(u), s = Math.sin(u); return [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]; },
    nasob: (M, N) => [M[0] * N[0] + M[2] * N[1], M[1] * N[0] + M[3] * N[1], M[0] * N[2] + M[2] * N[3], M[1] * N[2] + M[3] * N[3],
      M[0] * N[4] + M[2] * N[5] + M[4], M[1] * N[4] + M[3] * N[5] + M[5]],
    inv: M => {
      const det = M[0] * M[3] - M[1] * M[2], a = M[3] / det, b = -M[1] / det, c = -M[2] / det, d = M[0] / det;
      return [a, b, c, d, -(a * M[4] + c * M[5]), -(b * M[4] + d * M[5])];
    },
    det: M => M[0] * M[3] - M[1] * M[2],
    bod: (M, p) => [M[0] * p[0] + M[2] * p[1] + M[4], M[1] * p[0] + M[3] * p[1] + M[5]],
  };
  const apl = (M, P) => P.map(p => iso.bod(M, p));

  /* ---------------- křivky ---------------- */
  /** Hermitovská křivka uzly B (otevřená), n vzorků na úsek; konce zachované. Uzel [x, y] = hladký (Catmull-Rom),
      [x, y, 0] = ostrý roh (nulová tečna), [x, y, tx, ty] = hladký s vlastní tečnou (táhlo Bézierova uzlu). */
  function tecnaUzlu(B, i) {
    const q = B[i], m = B.length;
    if (q.length === 3) return [0, 0];
    if (q.length >= 4) return [q[2], q[3]];
    const a = i > 0 ? B[i - 1] : [2 * B[0][0] - B[1][0], 2 * B[0][1] - B[1][1]];
    const b = i < m - 1 ? B[i + 1] : [2 * B[m - 1][0] - B[m - 2][0], 2 * B[m - 1][1] - B[m - 2][1]];
    return [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2];
  }
  function spline(B, n = 8) {
    if (B.length < 3 && !B.some(q => q.length > 2)) return B.map(p => [p[0], p[1]]);
    const out = [[B[0][0], B[0][1]]], m = B.length;
    for (let i = 0; i < m - 1; i++) {
      const p1 = B[i], p2 = B[i + 1], m1 = tecnaUzlu(B, i), m2 = tecnaUzlu(B, i + 1);
      for (let k = 1; k <= n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
        out.push([0, 1].map(j => h00 * p1[j] + h10 * m1[j] + h01 * p2[j] + h11 * m2[j]));
      }
    }
    out[out.length - 1] = [B[m - 1][0], B[m - 1][1]];
    return out;
  }
  /** Douglas–Peucker: zjednodušení lomené čáry s tolerancí tol (konce zůstanou). */
  function zjednodusLomenou(P, tol) {
    if (!(tol > 0) || P.length < 3) return P;
    const drz = new Uint8Array(P.length); drz[0] = drz[P.length - 1] = 1;
    const zas = [[0, P.length - 1]];
    while (zas.length) {
      const [a, b] = zas.pop(); let mx = -1, ix = -1;
      for (let i = a + 1; i < b; i++) { const d = dUsecky(P[i], P[a], P[b]); if (d > mx) { mx = d; ix = i; } }
      if (mx > tol) { drz[ix] = 1; zas.push([a, ix], [ix, b]); }
    }
    return P.filter((_, i) => drz[i]);
  }
  /** Normované body hrany [u, w] (u podél, w kolmo doleva = dovnitř dílku) → body od va do vb. */
  const naHranu = (va, vb, B) => { const dx = vb[0] - va[0], dy = vb[1] - va[1]; return B.map(([u, w]) => [va[0] + u * dx - w * dy, va[1] + u * dy + w * dx]); };

  /* ---------------- Escherovská teselace ---------------- */
  /** Typy základní buňky: vrcholy V(e), hrany [{volna: k} | {C: k} | {obraz: i, S}], kde hrana j = S(hrana i) (obráceně u přímé izometrie). */
  const ESCHER_TYPY = {
    ctverec: { nazev: 'Čtverec – posunutí', sym: 'TTTT', popis: 'protější hrany posunutím (translace)', krivek: 2, pomer: false, uhel: false },
    rovnobeznik: { nazev: 'Rovnoběžník – posunutí', sym: 'TTTT', popis: 'protější hrany posunutím, šikmá mřížka', krivek: 2, pomer: true, uhel: true },
    ctverec_c4: { nazev: 'Čtverec – rotace 90° kolem vrcholu', sym: 'C4C4C4C4', popis: 'sousední hrany otočením o 90° kolem společného vrcholu', krivek: 2, pomer: false, uhel: false },
    ctyruhelnik_c: { nazev: 'Rovnoběžník – rotace 180° kolem středů hran', sym: 'CCCC', popis: 'každá hrana středově souměrná (otočení o 180° kolem jejího středu)', krivek: 4, pomer: true, uhel: true, pulky: true },
    sestiuhelnik: { nazev: 'Šestiúhelník – posunutí', sym: 'TTTTTT', popis: 'protější hrany posunutím', krivek: 3, pomer: false, uhel: false },
    sestiuhelnik_c3: { nazev: 'Šestiúhelník – rotace 120° kolem vrcholu', sym: 'C3C3C3C3C3C3', popis: 'sousední hrany otočením o 120° kolem společného vrcholu', krivek: 3, pomer: false, uhel: false },
    trojuhelnik_c: { nazev: 'Trojúhelník – rotace 180° kolem středů hran', sym: 'CCC', popis: 'každá hrana středově souměrná', krivek: 3, pomer: false, uhel: false, pulky: true },
    obdelnik_g: { nazev: 'Obdélník – klouzavá symetrie', sym: 'TGTG', popis: 'svislé hrany posunutím, vodorovné klouzavou souměrností (dílky střídavě zrcadlené)', krivek: 2, pomer: true, uhel: false },
  };
  function escherZaklad(e) {
    const a = e.a, typ = ESCHER_TYPY[e.mrizka] ? e.mrizka : 'ctverec';
    let V, H;
    const R = (uhel, v) => iso.rot(rad(uhel), v[0], v[1]);
    if (typ === 'ctverec' || typ === 'rovnobeznik' || typ === 'ctyruhelnik_c') {
      const b = (typ === 'ctverec' ? 1 : e.pomer) * a, al = rad(typ === 'ctverec' ? 90 : e.uhel);
      const u = [a, 0], v = [b * Math.cos(al), b * Math.sin(al)];
      V = [[0, 0], u, [u[0] + v[0], u[1] + v[1]], v];
      H = typ === 'ctyruhelnik_c' ? [{ C: 0 }, { C: 1 }, { C: 2 }, { C: 3 }]
        : [{ volna: 0 }, { obraz: 3, S: iso.posun(u[0], u[1]) }, { obraz: 0, S: iso.posun(v[0], v[1]) }, { volna: 1 }];
    } else if (typ === 'ctverec_c4') {
      V = [[0, 0], [a, 0], [a, a], [0, a]];
      H = [{ volna: 0 }, { obraz: 0, S: R(-90, V[1]) }, { volna: 1 }, { obraz: 2, S: R(-90, V[3]) }];
    } else if (typ === 'sestiuhelnik' || typ === 'sestiuhelnik_c3') {
      V = Array.from({ length: 6 }, (_, k) => [a * Math.cos(rad(60 * k)), a * Math.sin(rad(60 * k))]);
      if (typ === 'sestiuhelnik') {
        H = [{ volna: 0 }, { volna: 1 }, { volna: 2 }];
        for (let k = 0; k < 3; k++) H.push({ obraz: k, S: iso.posun(-V[k][0] - V[k + 1][0], -V[k][1] - V[k + 1][1]) });
      } else H = [{ volna: 0 }, { obraz: 0, S: R(-120, V[1]) }, { volna: 1 }, { obraz: 2, S: R(-120, V[3]) }, { volna: 2 }, { obraz: 4, S: R(-120, V[5]) }];
    } else if (typ === 'trojuhelnik_c') {
      V = [[0, 0], [a, 0], [a / 2, a * S3 / 2]];
      H = [{ C: 0 }, { C: 1 }, { C: 2 }];
    } else {   // obdelnik_g
      const w = a, h = a * e.pomer;
      V = [[0, 0], [w, 0], [w, h], [0, h]];
      H = [{ volna: 0 }, { obraz: 3, S: iso.posun(w, 0) }, { obraz: 0, S: [-1, 0, 0, 1, w, h] }, { volna: 1 }];
    }
    const n = V.length, def = ESCHER_TYPY[typ], krivky = e.krivky || [];
    const jemnost = Math.max(2, Math.min(24, Math.round(e.jemnost || 8)));
    const hrany = new Array(n), sousede = new Array(n);
    // volné a C hrany
    for (let i = 0; i < n; i++) {
      const h = H[i], va = V[i], vb = V[(i + 1) % n];
      const tol = e.hladke ? (e.zjednodusit || 0) : 0;
      if (h.volna !== undefined) {
        const B = [[0, 0]].concat(krivky[h.volna] || [], [[1, 0]]);
        hrany[i] = zjednodusLomenou(naHranu(va, vb, e.hladke ? spline(B, jemnost) : B), tol);
      } else if (h.C !== undefined) {
        // půlka hrany (do středu) a její obraz otočený o 180° – zjednodušení jen půlky, aby souměrnost platila přesně
        const pul = (krivky[h.C] || []).filter(q => q[0] > 0 && q[0] < 0.5);
        const zrc = q => (q.length === 3 ? [1 - q[0], -q[1], 0] : q.length >= 4 ? [1 - q[0], -q[1], q[2], q[3]] : [1 - q[0], -q[1]]);
        const B = [[0, 0]].concat(pul, [[0.5, 0]], pul.slice().reverse().map(zrc), [[1, 0]]);
        const S = e.hladke ? spline(B, jemnost) : B, iM = e.hladke ? (pul.length + 1) * jemnost : pul.length + 1;
        const M = [(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2], pulL = zjednodusLomenou(naHranu(va, vb, S.slice(0, iM + 1)), tol);
        pulL[pulL.length - 1] = M;
        hrany[i] = pulL.concat(pulL.slice(0, -1).reverse().map(q => [2 * M[0] - q[0], 2 * M[1] - q[1]]));
        sousede[i] = iso.rot(Math.PI, M[0], M[1]);
      }
    }
    // obrazy
    for (let j = 0; j < n; j++) {
      const h = H[j];
      if (h.obraz === undefined) continue;
      const i = h.obraz, S = h.S, prima = iso.det(S) > 0;
      const obr = apl(S, hrany[i]);
      hrany[j] = prima ? obr.reverse() : obr;
      hrany[j][0] = V[j].slice(); hrany[j][hrany[j].length - 1] = V[(j + 1) % n].slice();
      sousede[j] = S; sousede[i] = iso.inv(S);
    }
    const poly = [];
    for (let i = 0; i < n; i++) for (let k = 0; k < hrany[i].length - 1; k++) poly.push(hrany[i][k]);
    const pary = H.map((h, j) => (h.obraz !== undefined ? { i: h.obraz, j, S: h.S } : null)).filter(Boolean);
    return { typ, def, V, H, hrany, sousede, poly, pary, plochaBunky: plocha(V), plochaDilku: plocha(poly) };
  }
  /** Rozvinutí dílku po grupě symetrií (BFS) do obdélníku [x0, y0, x1, y1]. Dílky {poly, M, zrcadlo}. */
  function escherDlazdeni(z, ob, max = 4000) {
    const c0 = teziste(z.poly), b0 = obal(z.poly), r0 = Math.hypot(b0[2] - b0[0], b0[3] - b0[1]);
    const out = [], videno = new Set(), fronta = [I0];
    const klic = M => { const c = iso.bod(M, c0); return Math.round(c[0] * 1e4) + ',' + Math.round(c[1] * 1e4); };
    videno.add(klic(I0));
    while (fronta.length && out.length < max) {
      const M = fronta.shift(), c = iso.bod(M, c0);
      if (c[0] < ob[0] - r0 || c[0] > ob[2] + r0 || c[1] < ob[1] - r0 || c[1] > ob[3] + r0) continue;
      const P = apl(M, z.poly), zr = iso.det(M) < 0;
      const b = obal(P);
      if (b[2] >= ob[0] && b[0] <= ob[2] && b[3] >= ob[1] && b[1] <= ob[3]) out.push({ poly: zr ? P.reverse() : P, M, zrcadlo: zr, trida: zr ? 'B' : 'A' });
      for (const N of z.sousede) {
        const M2 = iso.nasob(M, N), k = klic(M2);
        if (!videno.has(k)) { videno.add(k); fronta.push(M2); }
      }
    }
    return out;
  }

  /* ---------------- pravidelné a archimedovská dláždění ---------------- */
  const ngon = (n, c, a0, a = 1) => { const R = a / (2 * Math.sin(Math.PI / n)); return Array.from({ length: n }, (_, k) => [c[0] + R * Math.cos(rad(a0 + 360 * k / n)), c[1] + R * Math.sin(rad(a0 + 360 * k / n))]); };
  const ARCH_DEF = (() => {
    const L1 = 2 + S3, L2 = 3 + S3, L3 = 1 + S3, L4 = 1 + Math.SQRT2, L5 = Math.sqrt(2 + S3);
    return {
      '3.3.3.3.3.3': { nazev: 'Trojúhelníky (3⁶)', pravidelne: true, m: [[1, 0], [0.5, S3 / 2]], P: () => [[[0, 0], [1, 0], [0.5, S3 / 2]], [[1, 0], [1.5, S3 / 2], [0.5, S3 / 2]]] },
      '4.4.4.4': { nazev: 'Čtverce (4⁴)', pravidelne: true, m: [[1, 0], [0, 1]], P: () => [ngon(4, [0.5, 0.5], 45)] },
      '6.6.6': { nazev: 'Šestiúhelníky (6³)', pravidelne: true, m: [[1.5, S3 / 2], [0, S3]], P: () => [ngon(6, [0, 0], 0)] },
      '3.3.3.4.4': { nazev: 'Pruhy čtverců a trojúhelníků (3³.4²)', m: [[1, 0], [0.5, 1 + S3 / 2]], P: () => [[[0, 0], [1, 0], [1, 1], [0, 1]]], troj: true },
      '3.3.4.3.4': { nazev: 'Natočené čtverce (3².4.3.4)', m: [[L5, 0], [0, L5]], P: () => [ngon(4, [0, 0], 60), ngon(4, [L5 / 2, L5 / 2], 30)], troj: true },
      '3.4.6.4': { nazev: 'Šestiúhelníky se čtverci (3.4.6.4)', m: [[L3, 0], [L3 / 2, L3 * S3 / 2]], P: () => [ngon(6, [0, 0], 30), ngon(4, [L3 / 2, 0], 45), ngon(4, [L3 / 4, L3 * S3 / 4], 105), ngon(4, [-L3 / 4, L3 * S3 / 4], 165)], troj: true },
      '3.6.3.6': { nazev: 'Trihexagonální (3.6.3.6)', m: [[2, 0], [1, S3]], P: () => [ngon(6, [0, 0], 0)], troj: true },
      '3.12.12': { nazev: 'Dvanáctiúhelníky s trojúhelníky (3.12.12)', m: [[L1, 0], [L1 / 2, L1 * S3 / 2]], P: () => [ngon(12, [0, 0], 15)], troj: true },
      '4.6.12': { nazev: 'Dvanáctiúhelníky, šestiúhelníky a čtverce (4.6.12)', m: [[L2, 0], [L2 / 2, L2 * S3 / 2]],
        P: () => [ngon(12, [0, 0], 15), ngon(4, [L2 / 2, 0], 45), ngon(4, [L2 / 4, L2 * S3 / 4], 105), ngon(4, [-L2 / 4, L2 * S3 / 4], 165), ngon(6, [L2 / 2, L2 / (2 * S3)], 0), ngon(6, [L2, L2 / S3], 0)] },
      '4.8.8': { nazev: 'Osmiúhelníky se čtverci (4.8.8)', m: [[L4, 0], [0, L4]], P: () => [ngon(8, [0, 0], 22.5), ngon(4, [L4 / 2, L4 / 2], 0)] },
      '3.3.3.3.6': { nazev: 'Šestiúhelníky v trojúhelnících (3⁴.6, chirální)', m: [[2.5, S3 / 2], [0.5, 1.5 * S3]], P: () => [ngon(6, [0, 0], 0)], troj: true },
      cairo: { nazev: 'Káhirská pětiúhelníková (Cairo)', dual: '3.3.4.3.4' },
      kosoctverce: { nazev: 'Kosočtverce – „krychle“ (duál 3.6.3.6)', dual: '3.6.3.6' },
    };
  })();
  const NAZVY_MNOHOUHELNIKU = { 3: 'Trojúhelník', 4: 'Čtverec', 5: 'Pětiúhelník', 6: 'Šestiúhelník', 8: 'Osmiúhelník', 12: 'Dvanáctiúhelník' };
  const motivy = {};
  /** Motiv jedné buňky mřížky (hrana 1): mnohoúhelníky s těžištěm v základní buňce; trojúhelníky do mezer dopočítané. */
  function motiv(typ) {
    if (motivy[typ]) return motivy[typ];
    const d = ARCH_DEF[typ], [m1, m2] = d.m, det = m1[0] * m2[1] - m1[1] * m2[0];
    const souradnice = p => [(p[0] * m2[1] - p[1] * m2[0]) / det, (m1[0] * p[1] - m1[1] * p[0]) / det];
    let polys = [];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (const P of d.P()) polys.push(P.map(q => [q[0] + i * m1[0] + j * m2[0], q[1] + i * m1[1] + j * m2[1]]));
    if (d.troj) {
      const kl = P => { const c = teziste(P); return Math.round(c[0] * 1e6) + ',' + Math.round(c[1] * 1e6); };
      const zname = new Set(polys.map(kl));
      const vevnitr = q => polys.some(P => vBode(q, P) && dOkraje(q, P) > 1e-6);
      for (let pruchod = 0; pruchod < 3; pruchod++) {
        const nove = [];
        for (const P of polys) for (let k = 0; k < P.length; k++) {
          const a = P[k], b = P[(k + 1) % P.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
          const c = [mx + (b[1] - a[1]) * S3 / 2, my - (b[0] - a[0]) * S3 / 2], T = [b, a, c], t = teziste(T);
          const [u, v] = souradnice(t);
          if (Math.abs(u) > 2.2 || Math.abs(v) > 2.2) continue;
          const k2 = kl(T);
          if (zname.has(k2)) continue;
          const zk = [t, c, [(t[0] + a[0]) / 2, (t[1] + a[1]) / 2], [(t[0] + b[0]) / 2, (t[1] + b[1]) / 2], [(t[0] + c[0]) / 2, (t[1] + c[1]) / 2]];
          if (zk.some(vevnitr)) continue;
          zname.add(k2); nove.push(T);
        }
        if (!nove.length) break;
        polys = polys.concat(nove);
      }
    }
    const M = [];
    for (const P of polys) {
      const [u, v] = souradnice(teziste(P));
      if (u >= -1e-7 && u < 1 - 1e-7 && v >= -1e-7 && v < 1 - 1e-7) M.push(P);
    }
    const r = { m: d.m, polys: M, det: Math.abs(det) };
    motivy[typ] = r;
    return r;
  }
  /** Dláždění motivem mřížky (hrana a) v obdélníku ob. */
  function mrizkoveDlazdeni(mot, a, ob) {
    const [m1, m2] = mot.m, out = [], det = m1[0] * m2[1] - m1[1] * m2[0];
    const souradnice = p => [(p[0] * m2[1] - p[1] * m2[0]) / det, (m1[0] * p[1] - m1[1] * p[0]) / det];
    const rohy = [[ob[0], ob[1]], [ob[2], ob[1]], [ob[2], ob[3]], [ob[0], ob[3]]].map(p => souradnice([p[0] / a, p[1] / a]));
    const u0 = Math.floor(Math.min(...rohy.map(r => r[0]))) - 2, u1 = Math.ceil(Math.max(...rohy.map(r => r[0]))) + 2;
    const v0 = Math.floor(Math.min(...rohy.map(r => r[1]))) - 2, v1 = Math.ceil(Math.max(...rohy.map(r => r[1]))) + 2;
    for (let i = u0; i <= u1; i++) for (let j = v0; j <= v1; j++) mot.polys.forEach((P, k) => {
      const Q = P.map(q => [(q[0] + i * m1[0] + j * m2[0]) * a, (q[1] + i * m1[1] + j * m2[1]) * a]), b = obal(Q);
      if (b[2] >= ob[0] && b[0] <= ob[2] && b[3] >= ob[1] && b[1] <= ob[3]) out.push({ poly: Q, trida: NAZVY_MNOHOUHELNIKU[Q.length] || Q.length + 'úhelník', mi: i, mj: j, mk: k });
    });
    return out;
  }
  /** Duální (Lavesovo) dláždění: kolem každého vnitřního vrcholu mnohoúhelník ze středů sousedních dílků. */
  function dualni(dily, ob) {
    const V = new Map(), kl = p => Math.round(p[0] * 1e5) + ',' + Math.round(p[1] * 1e5);
    for (const d of dily) {
      const c = teziste(d.poly);
      d.poly.forEach((p, i) => {
        const k = kl(p);
        if (!V.has(k)) V.set(k, { p, st: [], uhel: 0 });
        const n = d.poly.length, a = d.poly[(i + n - 1) % n], b = d.poly[(i + 1) % n];
        let u = Math.atan2(a[1] - p[1], a[0] - p[0]) - Math.atan2(b[1] - p[1], b[0] - p[0]);
        while (u < 0) u += TAU; while (u >= TAU) u -= TAU;
        const v = V.get(k); v.st.push(c); v.uhel += u;
      });
    }
    const out = [];
    for (const v of V.values()) {
      if (Math.abs(v.uhel - TAU) > 1e-6) continue;
      const P = v.st.slice().sort((x, y) => Math.atan2(x[1] - v.p[1], x[0] - v.p[0]) - Math.atan2(y[1] - v.p[1], y[0] - v.p[0]));
      const b = obal(P);
      if (b[2] >= ob[0] && b[0] <= ob[2] && b[3] >= ob[1] && b[1] <= ob[3]) out.push({ poly: P, trida: P.length === 5 ? 'Pětiúhelník' : P.length === 4 ? 'Kosočtverec' : P.length + 'úhelník' });
    }
    return out;
  }
  function archimedes(typ, a, ob) {
    const d = ARCH_DEF[typ] || ARCH_DEF['4.8.8'];
    if (d.dual) {
      const zak = ARCH_DEF[d.dual], mot = motiv(d.dual), kz = a / (typ === 'cairo' ? 0.5 + 1 / (2 * S3) : 2 / S3);   // delší hrana duálu = a
      const s = Math.max(ob[2] - ob[0], ob[3] - ob[1]) * 0.15 + 3 * kz * Math.hypot(...zak.m[0]);
      const zdroj = mrizkoveDlazdeni(mot, kz, [ob[0] - s, ob[1] - s, ob[2] + s, ob[3] + s]);
      return dualni(zdroj, ob);
    }
    return mrizkoveDlazdeni(motiv(typ), a, ob);
  }

  /* ---------------- Penrose ---------------- */
  const NAZ_PEN = { kite: ['Drak', 'Šipka'], rhomb: ['Tenký kosočtverec', 'Tlustý kosočtverec'] };
  /** Robinsonovy trojúhelníky [barva, A, B, C] po n děleních; P2 (drak a šipka) nebo P3 (kosočtverce). Strana dílku = a. */
  function penroseTrojuhelniky(typ, a, n, start) {
    const add = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], g = 1 / PHI;
    let T = [];
    if (typ === 'kite') {   // slunce z 5 draků, nebo hvězda z 5 šipek (hroty ve středu)
      for (let k = 0; k < 5; k++) {
        const t = TAU * k / 5;
        if (start === 'hvezda') {
          const A = [Math.cos(t), Math.sin(t)];
          for (const s of [1, -1]) T.push([1, A, [PHI * Math.cos(t + s * Math.PI / 5), PHI * Math.sin(t + s * Math.PI / 5)], [0, 0]]);
        } else {
          const C = [PHI * Math.cos(t), PHI * Math.sin(t)];
          for (const s of [1, -1]) T.push([0, [0, 0], [PHI * Math.cos(t + s * Math.PI / 5), PHI * Math.sin(t + s * Math.PI / 5)], C]);
        }
      }
      for (let i = 0; i < n; i++) {
        const N = [];
        for (const [c, A, B, C] of T) {
          if (c === 0) { const AC = add(A, C, g), BA = add(B, A, g); N.push([0, B, C, AC], [0, B, BA, AC], [1, BA, AC, A]); }
          else { const CB = add(C, B, g); N.push([0, C, CB, A], [1, CB, A, B]); }
        }
        T = N;
      }
    } else {
      for (let i = 0; i < 10; i++) {
        let B = [Math.cos((2 * i - 1) * Math.PI / 10), Math.sin((2 * i - 1) * Math.PI / 10)], C = [Math.cos((2 * i + 1) * Math.PI / 10), Math.sin((2 * i + 1) * Math.PI / 10)];
        if (i % 2 === 0) [B, C] = [C, B];
        T.push([0, [0, 0], B, C]);
      }
      for (let i = 0; i < n; i++) {
        const N = [];
        for (const [c, A, B, C] of T) {
          if (c === 0) { const P = add(A, B, g); N.push([0, C, P, B], [1, P, C, A]); }
          else { const Q = add(B, A, g), R = add(B, C, g); N.push([1, R, C, A], [1, Q, R, B], [0, R, Q, A]); }
        }
        T = N;
      }
    }
    // měřítko: strana dílku = a
    const s0 = Math.hypot(T[0][1][0] - T[0][2][0], T[0][1][1] - T[0][2][1]);
    let k;
    if (typ === 'kite') { const L = T.map(t => Math.hypot(t[1][0] - t[2][0], t[1][1] - t[2][1])); k = a / Math.max(...L); }   // dlouhá hrana draka = a
    else k = a / s0;
    return T.map(([c, A, B, C]) => [c, [A[0] * k, A[1] * k], [B[0] * k, B[1] * k], [C[0] * k, C[1] * k]]);
  }
  /** Profil zámku hrany: hrbol (kladné w = doleva) v místě u0, šířka sw, výška h (zlomek délky hrany). */
  function profilZamku(u0, sw, h, n = 14) {
    const B = [[0, 0]];
    for (let i = 0; i <= n; i++) { const t = -1 + 2 * i / n, u = u0 + t * sw; B.push([u, h * 0.5 * (1 + Math.cos(Math.PI * t))]); }
    B.push([1, 0]);
    return B;
  }
  /** Penroseovo dláždění: dílky (spojené páry trojúhelníků) se zámky na hranách podle dvoubarevných vrcholů. */
  function penrose(typ, a, n, ob, zamek = 0.12, start = 'slunce') {
    const T = penroseTrojuhelniky(typ, a, n, start), kl = p => Math.round(p[0] * 1e4) + ',' + Math.round(p[1] * 1e4);
    const pary = new Map();
    for (const t of T) {
      const k = typ === 'kite' ? t[0] + '|' + kl(t[1]) + '|' + kl(t[3]) : [kl(t[2]), kl(t[3])].sort().join('|') + '|' + t[0];
      if (!pary.has(k)) pary.set(k, []);
      pary.get(k).push(t);
    }
    // vrchol → barva (α = 0, β = 1); hrany: typ a směr α→β
    const out = [];
    for (const L of pary.values()) {
      if (L.length !== 2) continue;
      const [t, u] = L, c = t[0];
      let V, barvy, typy;   // vrcholy dílku, barvy vrcholů, typ hrany i→i+1 (1 / 2)
      if (typ === 'kite') {
        // drak: A = hrot α, B = bok β, C = hlava α; šipka: A = vnitřní β, B = bok α, C = hrot β. Dlouhá hrana = typ 1, krátká = typ 2.
        V = [t[1], t[2], t[3], u[2]];
        barvy = c === 0 ? [0, 1, 0, 1] : [1, 0, 1, 0];
        typy = c === 0 ? [1, 2, 2, 1] : [2, 1, 1, 2];
      } else {
        // kosočtverec: A, B, A', C; hrany AB (typ 1), BA', A'C, CA; typ 2 = AC. Typ 2 směr A→C; typ 1 modrý A→B, červený B→A.
        V = [t[1], t[2], u[1], t[3]];
        const ab = t[2], ac = t[3];
        void ab; void ac;
        barvy = null; typy = [1, 1, 2, 2];
        // vrchol dílku → role: A (index 0, 2), B (1), C (3)
        V.role = ['A', 'B', 'A', 'C'];
      }
      if (plocha(V) < 0) {
        V.reverse(); if (barvy) barvy.reverse();
        const r = V.role; if (r) V.role = r.slice().reverse();
        typy = [typy[2], typy[1], typy[0], typy[3]];   // hrany po obrácení: (3→2),(2→1),(1→0),(0→3)
      }
      // zámky
      const P = [];
      for (let i = 0; i < 4; i++) {
        const va = V[i], vb = V[(i + 1) % 4], ty = typy[i];
        let vpred;   // hrana směřuje α→β (P2), u P3 typ 2: A→C, typ 1: (modrý A→B, červený B→A)
        if (typ === 'kite') vpred = barvy[i] === 0 && barvy[(i + 1) % 4] === 1;
        else {
          const ra = V.role[i], rb = V.role[(i + 1) % 4];
          if (ty === 2) vpred = ra === 'A';
          else vpred = c === 1 ? ra === 'A' : ra === 'B';
        }
        let B;
        if (zamek > 0) {
          const zakl = profilZamku(ty === 1 ? 0.36 : 0.4, ty === 1 ? 0.13 : 0.12, (ty === 1 ? 1 : -1) * zamek);
          B = vpred ? zakl : zakl.slice().reverse().map(([u2, w]) => [1 - u2, -w]);
          if (typ === 'kite' && ty === 2) B = B.map(([u2, w]) => [u2, w * PHI]);   // krátká hrana – zámek úměrně vyšší
        } else B = [[0, 0], [1, 0]];
        const pts = naHranu(va, vb, B);
        for (let k = 0; k < pts.length - 1; k++) P.push(pts[k]);
      }
      const b = obal(P);
      // vrcholy pro zdobné oblouky (přecházejí přes středy hran do sousedů): P2 vrcholy barvy α, P3 vrcholy A
      const obl = [0, 1, 2, 3].filter(i => (typ === 'kite' ? barvy[i] === 0 : V.role[i] === 'A'));
      if (b[2] >= ob[0] && b[0] <= ob[2] && b[3] >= ob[1] && b[1] <= ob[3]) out.push({ poly: P, trida: NAZ_PEN[typ][c], typPen: c, V: V.map(q => q.slice()), obl });
    }
    return out;
  }

  /* ---------------- hat (einstein) ---------------- */
  const HR3 = S3 / 2, hp = (x, y) => [x + 0.5 * y, HR3 * y];
  const HAT = [hp(0, 0), hp(-1, -1), hp(0, -2), hp(2, -2), hp(2, -1), hp(4, -2), hp(5, -1), hp(4, 0), hp(3, 0), hp(2, 2), hp(0, 3), hp(0, 2), hp(-1, 2)];
  const HAT_A = [3, S3], HAT_B = [0, 2 * S3];   // mřížka středů šestiúhelníků (strana 2) – 6 draků v každém
  function drakId(c) {   // těžiště draka → [i, j, k]
    const det = HAT_A[0] * HAT_B[1] - HAT_A[1] * HAT_B[0];
    const u = (c[0] * HAT_B[1] - c[1] * HAT_B[0]) / det, v = (HAT_A[0] * c[1] - HAT_A[1] * c[0]) / det;
    let best = null, bd = Infinity;
    for (const i of [Math.floor(u), Math.floor(u) + 1]) for (const j of [Math.floor(v), Math.floor(v) + 1]) {
      const sx = i * HAT_A[0] + j * HAT_B[0], sy = i * HAT_A[1] + j * HAT_B[1], dd = Math.hypot(c[0] - sx, c[1] - sy);
      if (dd < bd) { bd = dd; best = [i, j, sx, sy]; }
    }
    let ang = Math.atan2(c[1] - best[3], c[0] - best[2]) * 180 / Math.PI - 60;
    ang = ((ang % 360) + 360) % 360;
    return [best[0], best[1], Math.round(ang / 60) % 6];
  }
  function drak(i, j, k) {
    const C = [i * HAT_A[0] + j * HAT_B[0], i * HAT_A[1] + j * HAT_B[1]], p = (r, u) => [C[0] + r * Math.cos(rad(u)), C[1] + r * Math.sin(rad(u))];
    return [C, p(S3, 30 + 60 * k), p(2, 60 + 60 * k), p(S3, 90 + 60 * k)];
  }
  let hatOrient = null;
  /** 12 orientací (6 otočení × zrcadlo): draky (relativně k (0, 0, k)) a obrys. */
  function orientaceKlobouku() {
    if (hatOrient) return hatOrient;
    const zakl = [];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (let k = 0; k < 6; k++) { const D = drak(i, j, k), c = teziste(D); if (vBode(c, HAT)) zakl.push(c); }
    hatOrient = [];
    for (let z = 0; z < 2; z++) for (let r = 0; r < 6; r++) {
      let M = iso.rot(rad(60 * r));
      if (z) M = iso.nasob(M, [1, 0, 0, -1, 0, 0]);
      const dr = zakl.map(c => drakId(iso.bod(M, c)));
      let obr = apl(M, HAT);
      if (z) obr = obr.reverse();
      hatOrient.push({ M, z, draky: dr, obrys: obr });
    }
    return hatOrient;
  }
  /** Úsek dláždění kloboukem: prohledávání do hloubky – pokrýt draky v kruhu kolem středu, N dílků nejblíž středu. */
  const pametKlobouku = new Map();
  function klobouk(a, N, ob, mezUzlu = 60000) {
    const kp = a + '|' + N;
    if (pametKlobouku.has(kp)) return pametKlobouku.get(kp);
    const vysl = kloboukHledej(a, N, mezUzlu);
    if (pametKlobouku.size > 20) pametKlobouku.clear();
    pametKlobouku.set(kp, vysl);
    return vysl;
  }
  function kloboukHledej(a, N, mezUzlu) {
    const O = orientaceKlobouku(), R = Math.sqrt(N * 8 * S3 / Math.PI) * 1.08 + 1;   // plocha draka = √3 (strana šestiúhelníku 2)
    const cil = [];
    for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) for (let k = 0; k < 6; k++) {
      const D = drak(i, j, k), c = teziste(D), r = Math.hypot(c[0], c[1]);
      if (r <= R) cil.push({ id: i + ',' + j + ',' + k, r, i, j, k });
    }
    cil.sort((x, y) => x.r - y.r || x.id.localeCompare(y.id));
    const kryte = new Map(), polozene = [];
    let uzlu = 0, nejlepsi = [];
    // umístění pokrývající drak t: [{o, di, dj, ids}] bez překryvu s položenými
    const moznosti = t => {
      const out = [];
      for (let o = 0; o < O.length; o++) for (const d of O[o].draky) {
        if (d[2] !== t.k) continue;
        const di = t.i - d[0], dj = t.j - d[1], ids = O[o].draky.map(q => (q[0] + di) + ',' + (q[1] + dj) + ',' + q[2]);
        if (!ids.some(x => kryte.has(x))) out.push({ o, di, dj, ids });
      }
      return out;
    };
    // hledání do hloubky s heuristikou nejmenšího počtu možností (MRV) mezi nejbližšími nepokrytými draky
    function rek() {
      if (++uzlu > mezUzlu) return false;
      let vyber = null, mozn = null, videno = 0;
      for (const x of cil) {
        if (kryte.has(x.id)) continue;
        const m = moznosti(x);
        if (!m.length) return false;
        if (!mozn || m.length < mozn.length) { vyber = x; mozn = m; }
        if (++videno >= 10 || m.length === 1) break;
      }
      if (!vyber) return true;
      // nezrcadlené orientace napřed (v nekonečném dláždění je zrcadlový jen asi každý 7. klobouk)
      mozn.sort((a, b) => (a.o >= 6) - (b.o >= 6));
      for (const q of mozn) {
        for (const x of q.ids) kryte.set(x, polozene.length);
        polozene.push({ o: q.o, di: q.di, dj: q.dj });
        if (polozene.length > nejlepsi.length) nejlepsi = polozene.slice();
        if (rek()) return true;
        polozene.pop();
        for (const x of q.ids) kryte.delete(x);
        if (uzlu > mezUzlu) return false;
      }
      return false;
    }
    const hotovo = rek();
    const s = a / 1;   // krátká hrana klobouku = 1 jednotka = a mm
    const dily = (hotovo ? polozene : nejlepsi).map(q => {
      const ori = O[q.o], tx = q.di * HAT_A[0] + q.dj * HAT_B[0], ty = q.di * HAT_A[1] + q.dj * HAT_B[1];
      const P = ori.obrys.map(p => [(p[0] + tx) * s, (p[1] + ty) * s]);
      return { poly: P, trida: ori.z ? 'Klobouk zrcadlový' : 'Klobouk', zrcadlo: !!ori.z, ori: q.o };
    });
    return { dily, hotovo, uzlu };
  }

  /* ---------------- polyformy (pentomina, hexiamonda) ---------------- */
  /** Normalizace množiny buněk (čtverce [x, y]). */
  const normCtverce = C => { const mx = Math.min(...C.map(c => c[0])), my = Math.min(...C.map(c => c[1])); return C.map(c => [c[0] - mx, c[1] - my]).sort((p, q) => p[0] - q[0] || p[1] - q[1]); };
  const klicC = C => C.map(c => c.join(',')).join(';');
  function orientaceCtvercu(C) {
    const out = new Map();
    let X = C;
    for (let z = 0; z < 2; z++) {
      for (let r = 0; r < 4; r++) { X = X.map(([x, y]) => [-y, x]); const n = normCtverce(X); out.set(klicC(n), n); }
      X = X.map(([x, y]) => [-x, y]);
    }
    return [...out.values()];
  }
  /** Volné polyomina velikosti n (výčet růstem + kanonická forma). */
  function polyomina(n) {
    let sada = new Map([[klicC([[0, 0]]), [[0, 0]]]]);
    for (let k = 1; k < n; k++) {
      const dalsi = new Map();
      for (const C of sada.values()) {
        const S = new Set(C.map(c => c.join(',')));
        for (const [x, y] of C) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const q = [x + dx, y + dy];
          if (S.has(q.join(','))) continue;
          const D = C.concat([q]), kan = orientaceCtvercu(D).map(klicC).sort()[0];
          if (!dalsi.has(kan)) dalsi.set(kan, normCtverce(D));
        }
      }
      sada = dalsi;
    }
    return [...sada.values()];
  }
  const PENTO_TVARY = {
    F: [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]], I: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], L: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 0]],
    N: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3]], P: [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]], T: [[0, 2], [1, 2], [2, 2], [1, 1], [1, 0]],
    U: [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]], V: [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]], W: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2]],
    X: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], Y: [[0, 1], [1, 0], [1, 1], [1, 2], [1, 3]], Z: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]],
  };
  let pentoKlice = null;
  function jmenoPentomina(C) {
    if (!pentoKlice) { pentoKlice = new Map(); for (const [jm, T] of Object.entries(PENTO_TVARY)) pentoKlice.set(orientaceCtvercu(T).map(klicC).sort()[0], jm); }
    return pentoKlice.get(orientaceCtvercu(C).map(klicC).sort()[0]) || '?';
  }
  /* trojúhelníková mřížka: buňka [i, j, s] (s = 0 nahoru, 1 dolů), bod P(i, j) = (i + j/2, j·√3/2) */
  const tp = (i, j) => [i + j / 2, j * HR3];
  const trojVrcholy = ([i, j, s]) => (s === 0 ? [tp(i, j), tp(i + 1, j), tp(i, j + 1)] : [tp(i + 1, j), tp(i + 1, j + 1), tp(i, j + 1)]);
  function trojZTeziste(c) {
    const v = c[1] / HR3, u = c[0] - v / 2, i = Math.floor(u + 1e-9), j = Math.floor(v + 1e-9);
    return [i, j, (u - i) + (v - j) > 1 ? 1 : 0];
  }
  const normTroj = C => {
    const mj = Math.min(...C.map(c => c[1])), mi = Math.min(...C.filter(c => c[1] === mj).map(c => c[0]));
    // posun o mřížkový vektor tak, aby nejnižší levá buňka byla (0, 0)
    return C.map(([i, j, s]) => [i - mi, j - mj, s]).sort((p, q) => p[1] - q[1] || p[0] - q[0] || p[2] - q[2]);
  };
  function orientaceTroj(C) {
    const out = new Map();
    for (let z = 0; z < 2; z++) for (let r = 0; r < 6; r++) {
      let M = iso.rot(rad(60 * r));
      if (z) M = iso.nasob(M, [1, 0, 0, -1, 0, 0]);
      const D = normTroj(C.map(c => trojZTeziste(iso.bod(M, teziste(trojVrcholy(c))))));
      out.set(klicC(D), D);
    }
    return [...out.values()];
  }
  function polyiamonda(n) {
    let sada = new Map([[klicC([[0, 0, 0]]), [[0, 0, 0]]]]);
    for (let k = 1; k < n; k++) {
      const dalsi = new Map();
      for (const C of sada.values()) {
        const S = new Set(C.map(c => c.join(',')));
        for (const [i, j, s] of C) {
          const sous = s === 0 ? [[i, j, 1], [i - 1, j, 1], [i, j - 1, 1]] : [[i, j, 0], [i + 1, j, 0], [i, j + 1, 0]];
          for (const q of sous) {
            if (S.has(q.join(','))) continue;
            const D = C.concat([q]), kan = orientaceTroj(D).map(klicC).sort()[0];
            if (!dalsi.has(kan)) dalsi.set(kan, normTroj(D));
          }
        }
      }
      sada = dalsi;
    }
    return [...sada.values()];
  }
  /** Algorithm X (tance odkazů) – první řešení; primární sloupce = buňky oblasti + kusy. */
  function exactCover(sloupcu, radky, mez = 3e6) {
    const N = sloupcu, L = [], R = [], U = [], D = [], C = [], S = new Array(N + 1).fill(0), RI = [];
    for (let i = 0; i <= N; i++) { L[i] = i - 1; R[i] = i + 1; U[i] = i; D[i] = i; C[i] = i; RI[i] = -1; }
    L[0] = N; R[N] = 0;
    radky.forEach((r, ri) => {
      let prvni = -1;
      for (const c of r) {
        const x = L.length; C[x] = c + 1; RI[x] = ri;
        U[x] = U[c + 1]; D[x] = c + 1; D[U[c + 1]] = x; U[c + 1] = x; S[c + 1]++;
        if (prvni < 0) { prvni = x; L[x] = x; R[x] = x; } else { L[x] = L[prvni]; R[x] = prvni; R[L[prvni]] = x; L[prvni] = x; }
      }
    });
    const zakryj = c => { L[R[c]] = L[c]; R[L[c]] = R[c]; for (let i = D[c]; i !== c; i = D[i]) for (let j = R[i]; j !== i; j = R[j]) { U[D[j]] = U[j]; D[U[j]] = D[j]; S[C[j]]--; } };
    const odkryj = c => { for (let i = U[c]; i !== c; i = U[i]) for (let j = L[i]; j !== i; j = L[j]) { S[C[j]]++; U[D[j]] = j; D[U[j]] = j; } L[R[c]] = c; R[L[c]] = c; };
    const res = [];
    let kroku = 0;
    function hledej() {
      if (R[0] === 0) return true;
      if (++kroku > mez) return false;
      let c = R[0];
      for (let j = R[0]; j !== 0; j = R[j]) if (S[j] < S[c]) c = j;
      if (S[c] === 0) return false;
      zakryj(c);
      for (let r = D[c]; r !== c; r = D[r]) {
        res.push(RI[r]);
        for (let j = R[r]; j !== r; j = R[j]) zakryj(C[j]);
        if (hledej()) return true;
        for (let j = L[r]; j !== r; j = L[j]) odkryj(C[j]);
        res.pop();
        if (kroku > mez) break;
      }
      odkryj(c);
      return false;
    }
    return hledej() ? res : null;
  }
  /** Obrys sjednocení sousedních mnohoúhelníků (sdílené hrany se vyruší) – jedna smyčka (jednoduše souvislé). */
  function obrysSjednoceni(polys) {
    const kl = p => Math.round(p[0] * 1e6) + ',' + Math.round(p[1] * 1e6), E = new Map(), body = new Map();
    for (const P0 of polys) {
      const P = ccw(P0);
      for (let i = 0; i < P.length; i++) {
        const a = kl(P[i]), b = kl(P[(i + 1) % P.length]);
        body.set(a, P[i]); body.set(b, P[(i + 1) % P.length]);
        if (E.has(b + '>' + a)) E.delete(b + '>' + a); else E.set(a + '>' + b, [a, b]);
      }
    }
    const dal = new Map();
    for (const [a, b] of E.values()) dal.set(a, b);
    if (!dal.size) return [];
    const start = dal.keys().next().value, out = [];
    let k = start, kroku = 0;
    do { out.push(body.get(k)); k = dal.get(k); } while (k !== start && k !== undefined && ++kroku < 100000);
    return procisti(out);
  }
  const OBDELNIKY_PENTO = { '6x10': [6, 10], '5x12': [5, 12], '4x15': [4, 15], '3x20': [3, 20] };
  const OBLASTI_HEXI = { '6x6': [6, 6], '4x9': [4, 9] };   // 3 × 12 nemá řešení (ověřeno úplným prohledáním)
  const reseni = {};
  /** Pentomina do obdélníku w × h buněk (strana bunka mm) – dílky {poly, trida (písmeno)}. */
  function pentomina(rozmer, bunka) {
    const [w, h] = OBDELNIKY_PENTO[rozmer] || OBDELNIKY_PENTO['6x10'];
    const kl = 'p' + w + 'x' + h;
    if (!reseni[kl]) {
      const kusy = polyomina(5), radky = [], info = [];
      kusy.forEach((C, ki) => {
        const orient = orientaceCtvercu(C);
        for (const O of orient) for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
          const B = O.map(([a, b]) => [a + x, b + y]);
          if (B.some(([a, b]) => a >= w || b >= h)) continue;
          // symetrie: X jen v jedné čtvrtině (odstraní otočená řešení)
          radky.push([ki].concat(B.map(([a, b]) => 12 + a * h + b))); info.push({ ki, B });
        }
      });
      const r = exactCover(12 + w * h, radky);
      reseni[kl] = r ? r.map(i => ({ jm: jmenoPentomina(kusy[info[i].ki]), B: info[i].B })) : null;
    }
    const res = reseni[kl];
    if (!res) return { dily: [], oblast: null, chyba: 'řešení nenalezeno' };
    const dily = res.map(({ jm, B }) => ({ poly: obrysSjednoceni(B.map(([a, b]) => [[a * bunka, b * bunka], [(a + 1) * bunka, b * bunka], [(a + 1) * bunka, (b + 1) * bunka], [a * bunka, (b + 1) * bunka]])), trida: 'Pentomino ' + jm, jmeno: jm }));
    const oblast = [[0, 0], [w * bunka, 0], [w * bunka, h * bunka], [0, h * bunka]];
    return { dily, oblast };
  }
  /** 12 hexiamond do rovnoběžníku w × h (kosočtverečných buněk, každá = 2 trojúhelníky). */
  function hexiamonda(rozmer, bunka) {
    const [w, h] = OBLASTI_HEXI[rozmer] || OBLASTI_HEXI['6x6'];
    const kl = 'h' + w + 'x' + h;
    if (!reseni[kl]) {
      const kusy = polyiamonda(6), radky = [], info = [], idx = (i, j, s) => 12 + (j * w + i) * 2 + s;
      kusy.forEach((C, ki) => {
        for (const O of orientaceTroj(C)) for (let x = -h; x < w + h; x++) for (let y = 0; y < h; y++) {
          const B = O.map(([i, j, s]) => [i + x, j + y, s]);
          if (B.some(([i, j]) => i < 0 || i >= w || j < 0 || j >= h)) continue;
          radky.push([ki].concat(B.map(([i, j, s]) => idx(i, j, s)))); info.push({ ki, B });
        }
      });
      const r = exactCover(12 + w * h * 2, radky, 4e6);
      reseni[kl] = r ? r.map(i => ({ ki: info[i].ki, B: info[i].B })) : null;
    }
    const res = reseni[kl];
    if (!res) return { dily: [], oblast: null, chyba: 'řešení nenalezeno' };
    const dily = res.map(({ ki, B }) => ({ poly: obrysSjednoceni(B.map(c => trojVrcholy(c).map(p => [p[0] * bunka, p[1] * bunka]))), trida: 'Hexiamond ' + (ki + 1), jmeno: String(ki + 1) }));
    const oblast = [tp(0, 0), tp(w, 0), tp(w, h), tp(0, h)].map(p => [p[0] * bunka, p[1] * bunka]);
    return { dily, oblast };
  }

  /* ---------------- Voroného mozaika ---------------- */
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  /** Ořez konvexního mnohoúhelníku polorovinou n·x ≤ c; hrany z řezu dostanou značku sous. */
  function orezPolorovinou(P, nx, ny, c, sous) {
    const out = [], n = P.length;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
      if (da <= 0) out.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        q.sous = da < 0 ? sous : a.sous;   // značka hrany začínající v q
        out.push(q);
      }
    }
    for (let i = 0; i < out.length; i++) if (out[i].sous === undefined) out[i].sous = -1;
    return out;
  }
  function voronoi(v) {
    const W = v.sirka, H = v.vyska, kruh = v.oblast === 'kruh', N = Math.max(2, Math.round(v.pocet)), r = rng(v.seed * 7919 + 17);
    const segs = Math.max(48, Math.min(160, Math.round(Math.PI * W / 3)));
    const oblast = kruh ? Array.from({ length: segs }, (_, k) => [W / 2 + W / 2 * Math.cos(TAU * k / segs), W / 2 + W / 2 * Math.sin(TAU * k / segs)]) : [[0, 0], [W, 0], [W, H], [0, H]];
    const Hh = kruh ? W : H, vBodeOb = q => (kruh ? Math.hypot(q[0] - W / 2, q[1] - W / 2) < W / 2 * 0.92 : q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < Hh);
    let S = [];
    let pokus = 0;
    while (S.length < N && pokus++ < 10000) { const q = [r() * W, r() * Hh]; if (vBodeOb(q)) S.push(q); }
    const bunky = () => S.map((s, i) => {
      let P = oblast.map(p => { const q = p.slice(); q.sous = -1; return q; });
      for (let j = 0; j < S.length && P.length; j++) {
        if (j === i) continue;
        const t = S[j], nx = t[0] - s[0], ny = t[1] - s[1], c = (nx * (t[0] + s[0]) + ny * (t[1] + s[1])) / 2;
        P = orezPolorovinou(P, nx, ny, c, j);
      }
      return P;
    });
    let C = bunky();
    for (let it = 0; it < (v.relaxace || 0); it++) { S = C.map((P, i) => (P.length >= 3 ? teziste(P) : S[i])); C = bunky(); }
    // sjednocení blízkých vrcholů (krátké hrany u okraje kruhu a mezi Voroného vrcholy) – shodně ve všech buňkách,
    // aby šly obrysy posunout o polovinu vůle; oblast = obrys sjednocení buněk
    const prah = Math.min(0.6, 0.03 * Math.sqrt(Math.abs(plocha(oblast)) / N)), body = [];
    for (const P of C) for (const q of P) body.push(q);
    const rodic = body.map((_, i) => i), koren = i => { while (rodic[i] !== i) i = rodic[i] = rodic[rodic[i]]; return i; };
    const mrz = new Map(), kl = q => Math.floor(q[0] / prah) + ',' + Math.floor(q[1] / prah);
    body.forEach((q, i) => { const k = kl(q); if (!mrz.has(k)) mrz.set(k, []); mrz.get(k).push(i); });
    body.forEach((q, i) => {
      const [x, y] = kl(q).split(',').map(Number);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of mrz.get((x + dx) + ',' + (y + dy)) || []) if (j > i && Math.hypot(q[0] - body[j][0], q[1] - body[j][1]) < prah) rodic[koren(j)] = koren(i);
    });
    const sk = new Map();
    body.forEach((q, i) => { const r = koren(i); if (!sk.has(r)) sk.set(r, [0, 0, 0]); const s = sk.get(r); s[0] += q[0]; s[1] += q[1]; s[2]++; });
    let bi = 0;
    const dily = C.map((P, i) => {
      const Q = P.map(() => { const s = sk.get(koren(bi++)); return [s[0] / s[2], s[1] / s[2]]; });
      return { poly: procisti(Q, 1e-9), trida: 'Dílek ' + (i + 1), jmeno: String(i + 1) };
    }).filter(d => d.poly.length >= 3 && plocha(d.poly) > 1e-6);
    const ob2 = obrysSjednoceni(dily.map(d => d.poly));
    return { dily, oblast: ob2.length >= 3 ? ob2 : oblast };
  }

  /* ---------------- kalibrační dvojice ---------------- */
  const KNOFLIK = [[0.36, 0], [0.4, 0.09], [0.31, 0.2], [0.38, 0.29], [0.5, 0.31], [0.62, 0.29], [0.69, 0.2], [0.6, 0.09], [0.64, 0]];
  function kalibracniDvojice(s) {
    const B = spline([[0, 0]].concat(KNOFLIK, [[1, 0]]), 6);
    const hr = naHranu([s, 0], [s, s], B.map(([u, w]) => [u, -w]));   // zámek doprava (do B)
    const A = [[0, 0], [s, 0]].concat(hr.slice(1, -1), [[s, s], [0, s]]);
    const Bp = [[s, 0], [2 * s, 0], [2 * s, s], [s, s]].concat(hr.slice(1, -1).reverse());
    return [procisti(A), procisti(Bp)];
  }

  /* ---------------- sousednost, obarvení, shluk, třídy ---------------- */
  /** Sousedé = dílky se společnou hranou kladné délky (úsečky se překrývají). */
  function sousednost(dily, tol = 1e-5) {
    const n = dily.length, adj = Array.from({ length: n }, () => new Set()), vel = 2, M = new Map();
    let delka = 0, pocet = 0;
    for (const d of dily) for (let i = 0; i < d.poly.length; i++) { const a = d.poly[i], b = d.poly[(i + 1) % d.poly.length]; delka += Math.hypot(b[0] - a[0], b[1] - a[1]); pocet++; }
    const bunka = Math.max(0.5, vel * delka / Math.max(1, pocet));
    dily.forEach((d, di) => {
      const P = d.poly;
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length];
        for (let x = Math.floor(Math.min(a[0], b[0]) / bunka); x <= Math.floor(Math.max(a[0], b[0]) / bunka); x++)
          for (let y = Math.floor(Math.min(a[1], b[1]) / bunka); y <= Math.floor(Math.max(a[1], b[1]) / bunka); y++) {
            const k = x + ',' + y;
            if (!M.has(k)) M.set(k, []);
            M.get(k).push([di, a, b]);
          }
      }
    });
    const prekryv = (a, b, c, d) => {   // úsečky ab a cd kolineární a překrývají se
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
      if (l < tol) return false;
      const ux = dx / l, uy = dy / l, vzd = q => Math.abs((q[0] - a[0]) * uy - (q[1] - a[1]) * ux);
      if (vzd(c) > tol || vzd(d) > tol) return false;
      const t1 = (c[0] - a[0]) * ux + (c[1] - a[1]) * uy, t2 = (d[0] - a[0]) * ux + (d[1] - a[1]) * uy;
      return Math.min(l, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2)) > tol * 10;
    };
    for (const L of M.values()) {
      for (const [di, a, b] of L) for (const [dj, c, d] of L) {
        if (dj <= di || adj[di].has(dj)) continue;
        if (prekryv(a, b, c, d)) { adj[di].add(dj); adj[dj].add(di); }
      }
    }
    return adj.map(s => [...s]);
  }
  /** Obarvení grafu: DSatur, pak pokus o 4 barvy zpětným hledáním (planární graf). Vrací pole barev (0…). */
  function obarvi(adj, max = 4) {
    const n = adj.length, b = new Array(n).fill(-1);
    for (let k = 0; k < n; k++) {
      let best = -1, bs = -1, bd = -1;
      for (let i = 0; i < n; i++) {
        if (b[i] >= 0) continue;
        const sat = new Set(adj[i].map(j => b[j]).filter(x => x >= 0)).size;
        if (sat > bs || (sat === bs && adj[i].length > bd)) { best = i; bs = sat; bd = adj[i].length; }
      }
      const pouz = new Set(adj[best].map(j => b[j]));
      let c = 0; while (pouz.has(c)) c++;
      b[best] = c;
    }
    if (Math.max(-1, ...b) + 1 <= max || n > 400) return b;
    const c = new Array(n).fill(-1), poradi = [...Array(n).keys()].sort((x, y) => adj[y].length - adj[x].length);
    let kroku = 0;
    const zkus = k => {
      if (k === n) return true;
      if (++kroku > 200000) return false;
      const i = poradi[k];
      for (let x = 0; x < max; x++) if (!adj[i].some(j => c[j] === x)) { c[i] = x; if (zkus(k + 1)) return true; c[i] = -1; }
      return false;
    };
    return zkus(0) ? c : b;
  }
  /** N dílků nejblíž středu (metrika max(|x|/n, |y|/m) – obdélníkový shluk). */
  function shluk(dily, n, m, stred) {
    const s = stred || [0, 0], N = n * m;
    const sk = dily.map((d, i) => { const c = teziste(d.poly), dx = c[0] - s[0], dy = c[1] - s[1]; return { i, k: Math.max(Math.abs(dx) / n, Math.abs(dy) / m) + 1e-6 * Math.hypot(dx, dy) }; });
    sk.sort((x, y) => x.k - y.k);
    if (N <= 2 || sk.length <= N) return sk.slice(0, N).map(x => dily[x.i]);
    // růst po sousedech od středového dílku (souvislý shluk), pak zaplnit díry
    const kand = sk.slice(0, Math.min(sk.length, 3 * N + 24)), adj = sousednost(kand.map(x => dily[x.i]));
    const vyb = new Set([0]), hrana = new Set(adj[0]);
    while (vyb.size < N && hrana.size) {
      let best = -1; for (const j of hrana) if (best < 0 || kand[j].k < kand[best].k) best = j;
      hrana.delete(best); vyb.add(best);
      for (const j of adj[best]) if (!vyb.has(j)) hrana.add(j);
    }
    for (let it = 0; it < 8; it++) {
      const dira = [...Array(kand.length).keys()].find(i => !vyb.has(i) && adj[i].length >= 3 && adj[i].every(j => vyb.has(j)));
      if (dira === undefined) break;
      vyb.add(dira);
      let nej = -1;
      for (const i of vyb) if (i !== 0 && i !== dira && adj[i].some(j => !vyb.has(j)) && (nej < 0 || kand[i].k > kand[nej].k)) nej = i;
      if (nej >= 0 && vyb.size > N) vyb.delete(nej);
    }
    return [...vyb].sort((a, b) => kand[a].k - kand[b].k).map(i => dily[kand[i].i]);
  }
  /** Kanonický tvar (otočení + posun): podpis z délek hran a úhlů, nejmenší rotace; M zobrazí P0 na dílek. */
  function kanon(P) {
    const n = P.length, L = [], U = [];
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n];
      L.push(Math.hypot(b[0] - a[0], b[1] - a[1]));
      let u = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
      while (u <= -Math.PI) u += TAU; while (u > Math.PI) u -= TAU;
      U.push(u);
    }
    const q = i => Math.round(L[i] * 1e3) * 100000 + Math.round(U[i] * 1e4);
    const Q = L.map((_, i) => q(i));
    let best = 0;
    for (let s = 1; s < n; s++) {
      for (let k = 0; k < n; k++) { const x = Q[(s + k) % n], y = Q[(best + k) % n]; if (x !== y) { if (x < y) best = s; break; } }
    }
    const v0 = P[best], v1 = P[(best + 1) % n], th = Math.atan2(v1[1] - v0[1], v1[0] - v0[0]);
    const M = iso.nasob(iso.posun(v0[0], v0[1]), iso.rot(th)), Mi = iso.inv(M);
    const P0 = [];
    for (let k = 0; k < n; k++) P0.push(iso.bod(Mi, P[(best + k) % n]));
    const podpis = n + ':' + Q.slice(best).concat(Q.slice(0, best)).join(',');
    return { P0, M, podpis };
  }

  /* ---------------- escherizace: hrany dílku podle siluety motivu (nejmenší čtverce) ---------------- */
  /** Převzorkování uzavřeného mnohoúhelníku na n bodů rovnoměrně po obvodu. */
  function prevzorkuj(P, n) {
    const L = [0];
    for (let i = 0; i < P.length; i++) L.push(L[i] + Math.hypot(P[(i + 1) % P.length][0] - P[i][0], P[(i + 1) % P.length][1] - P[i][1]));
    const C = L[P.length], out = [];
    let k = 0;
    for (let j = 0; j < n; j++) {
      const s = C * j / n;
      while (L[k + 1] < s) k++;
      const a = P[k], b = P[(k + 1) % P.length], t = (s - L[k]) / Math.max(1e-12, L[k + 1] - L[k]);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    return out;
  }
  /** Výrazy bodů obrysu jako afinní funkce neznámých bodů volných křivek: {c: [x, y], t: [[proměnná, a, b, c, d]…]}. */
  function vyrazyObrysu(z, K) {
    const n = z.V.length, kon = p => ({ c: [p[0], p[1]], t: [] });
    const vyraz = (H, i) => {
      const h = H[i], va = z.V[i], vb = z.V[(i + 1) % n];
      if (h.volna !== undefined) return Array.from({ length: K }, (_, j) => ({ c: [0, 0], t: [[h.volna * K + j, 1, 0, 0, 1]] }));
      if (h.C !== undefined) {
        const M = [(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2], pul = Array.from({ length: K }, (_, j) => ({ c: [0, 0], t: [[h.C * K + j, 1, 0, 0, 1]] }));
        return pul.concat([kon(M)], pul.slice().reverse().map(e => ({ c: [2 * M[0], 2 * M[1]], t: [[e.t[0][0], -1, 0, 0, -1]] })));
      }
      const S = h.S, zdroj = vyraz(H, h.obraz);
      const obr = zdroj.map(e => ({
        c: [S[0] * e.c[0] + S[2] * e.c[1] + S[4], S[1] * e.c[0] + S[3] * e.c[1] + S[5]],
        t: e.t.map(([v, a, b, c, d]) => [v, S[0] * a + S[2] * c, S[0] * b + S[2] * d, S[1] * a + S[3] * c, S[1] * b + S[3] * d]),
      }));
      return iso.det(S) > 0 ? obr.reverse() : obr;
    };
    const out = [];
    for (let i = 0; i < n; i++) { out.push(Object.assign(kon(z.V[i]), { vrchol: true })); out.push(...vyraz(z.H, i)); }
    return out;
  }
  /** Choleského rozklad (in place, dolní trojúhelník) a řešení. */
  function cholesky(A, n) {
    for (let j = 0; j < n; j++) {
      let s = A[j * n + j];
      for (let k = 0; k < j; k++) s -= A[j * n + k] * A[j * n + k];
      A[j * n + j] = Math.sqrt(Math.max(s, 1e-12));
      for (let i = j + 1; i < n; i++) { let t = A[i * n + j]; for (let k = 0; k < j; k++) t -= A[i * n + k] * A[j * n + k]; A[i * n + j] = t / A[j * n + j]; }
    }
    return A;
  }
  function choleskyRes(L, n, b) {
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k]; y[i] = s / L[i * n + i]; }
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * y[k]; y[i] = s / L[i * n + i]; }
    return y;
  }
  /** Escherizace: najde body volných křivek, aby obrys dílku co nejvíc připomínal siluetu (mnohoúhelník CCW).
      Symetrie mřížky platí přesně (závislé hrany jsou obrazy). volby: {K, hladkost, kroku (úhlů), zrcadlit, uhly: [rad]} →
      {krivky (normované [u, w]), skore, uhel, zrc, posun, cil (silueta v souřadnicích buňky), body (obrys)}. */
  function escherizuj(e, silueta, volby = {}) {
    const K = volby.K || 7, lam = volby.hladkost === undefined ? 0.6 : volby.hladkost;
    const z = escherZaklad(Object.assign({}, e, { krivky: [], hladke: false }));
    const nc = z.def.krivek, E = vyrazyObrysu(z, K), M = E.length, nv = 2 * K * nc + 2;
    // normální matice: data (bod − τ − cíl) + hladkost (druhé diference obrysu)
    const N = new Float64Array(nv * nv);
    const radek = (terms, sx) => {   // řádek pro složku x (sx=0) / y (1) jako mapa proměnná → koef.
      const r = new Map();
      for (const [v, a, b, c, d] of terms) {
        const ix = 2 * v, iy = 2 * v + 1;
        if (sx === 0) { r.set(ix, (r.get(ix) || 0) + a); r.set(iy, (r.get(iy) || 0) + b); } else { r.set(ix, (r.get(ix) || 0) + c); r.set(iy, (r.get(iy) || 0) + d); }
      }
      return r;
    };
    const pridej = (r, vaha) => { const e2 = [...r]; for (const [i, a] of e2) for (const [j, b] of e2) N[i * nv + j] += vaha * a * b; };
    const datRadky = [];
    for (let j = 0; j < M; j++) for (const s of [0, 1]) {
      const r = radek(E[j].t, s); r.set(nv - 2 + s, -1);
      datRadky.push({ r, c: E[j].c[s], j, s });
      pridej(r, 1);
    }
    const dif = [];
    const plochaB = Math.abs(z.plochaBunky), meritkoH = Math.sqrt(plochaB) / M;   // hladkost v jednotkách délky
    for (let j = 0; j < M; j++) for (const s of [0, 1]) {
      const a = E[(j + M - 1) % M], b = E[j], c = E[(j + 1) % M], r = new Map();
      for (const [x, k] of [[a, 1], [b, -2], [c, 1]]) for (const [v, q] of radek(x.t, s)) r.set(v, (r.get(v) || 0) + k * q);
      const cc = a.c[s] - 2 * b.c[s] + c.c[s];
      dif.push({ r, c: cc });
      pridej(r, lam);
    }
    for (let i = 0; i < nv; i++) N[i * nv + i] += 1e-9;
    const L = cholesky(N, nv);
    // cíl: silueta převzorkovaná na M bodů, plocha = plocha buňky
    let T0 = prevzorkuj(ccw(silueta), M);
    const s0 = Math.sqrt(plochaB / Math.abs(plocha(T0))), c0 = teziste(T0);
    T0 = T0.map(p => [(p[0] - c0[0]) * s0, (p[1] - c0[1]) * s0]);
    const uhly = volby.uhly || Array.from({ length: volby.kroku || 36 }, (_, i) => 2 * Math.PI * i / (volby.kroku || 36));
    let best = null;
    const rhs = new Float64Array(nv);
    for (const zrc of volby.zrcadlit ? [false, true] : [false]) {
      const Tz = zrc ? T0.map(p => [-p[0], p[1]]).reverse() : T0;
      for (const th of uhly) {
        const c = Math.cos(th), sn = Math.sin(th), Tr = Tz.map(p => [c * p[0] - sn * p[1], sn * p[0] + c * p[1]]);
        for (let sh = 0; sh < M; sh++) {
          rhs.fill(0);
          let konst = 0;
          for (const d of datRadky) { const t = Tr[(d.j + sh) % M][d.s] - d.c; konst += t * t; for (const [i, a] of d.r) rhs[i] += a * t; }
          for (const d of dif) { const t = -d.c; konst += lam * t * t; for (const [i, a] of d.r) rhs[i] += lam * a * t; }
          const x = choleskyRes(L, nv, rhs);
          let rx = 0; for (let i = 0; i < nv; i++) rx += rhs[i] * x[i];
          const E2 = konst - rx;
          if (!best || E2 < best.E2) best = { E2, x, th, zrc, sh, Tr };
        }
      }
    }
    // body obrysu a převod na normované [u, w]
    const bod = (ex, x) => { const p = [ex.c[0], ex.c[1]]; for (const [v, a, b, c, d] of ex.t) { p[0] += a * x[2 * v] + b * x[2 * v + 1]; p[1] += c * x[2 * v] + d * x[2 * v + 1]; } return p; };
    const body = E.map(ex => bod(ex, best.x));
    const krivky = [];
    for (let k = 0; k < nc; k++) {
      const i = z.H.findIndex(h => h.volna === k || h.C === k), va = z.V[i], vb = z.V[(i + 1) % z.V.length];
      const dx = vb[0] - va[0], dy = vb[1] - va[1], l2 = dx * dx + dy * dy;
      krivky.push(Array.from({ length: K }, (_, j) => {
        const P = [best.x[2 * (k * K + j)], best.x[2 * (k * K + j) + 1]];
        const u = ((P[0] - va[0]) * dx + (P[1] - va[1]) * dy) / l2, w = ((P[0] - va[0]) * -dy + (P[1] - va[1]) * dx) / l2;
        return [Math.round(u * 1e4) / 1e4, Math.round(w * 1e4) / 1e4];
      }));
    }
    const tau = [best.x[nv - 2], best.x[nv - 1]];
    const cil = best.Tr.map(p => [p[0] + tau[0], p[1] + tau[1]]);
    // cíl posunutý tak, že bod j obrysu odpovídá cil[(j + sh) % M]
    const cilP = body.map((_, j) => cil[(j + best.sh) % M]);
    return { krivky, skore: Math.sqrt(best.E2 / M) / Math.sqrt(plochaB), uhel: best.th, zrc: best.zrc, posun: tau, meritko: s0, stred: c0, cil: cilP, body, z };
  }
  /** Escherizace s hledáním tvaru buňky (poměr, úhel) a hladkosti; vrací nejlepší výsledek bez samoprotnutí. */
  function escherizujNejlepe(e, silueta, volby = {}) {
    const def = ESCHER_TYPY[e.mrizka] || ESCHER_TYPY.ctverec;
    const pomery = def.pomer ? (volby.pomery || [0.55, 0.7, 0.85, 1, 1.2, 1.45]) : [e.pomer || 1];
    const uhly = def.uhel ? (volby.uhlyBunky || [60, 70, 80, 90, 100, 110, 120]) : [e.uhel || 90];
    const hladkosti = volby.hladkosti || [volby.hladkost === undefined ? 0.15 : volby.hladkost, 0.3, 0.6, 1.5];
    let best = null;
    for (const pomer of pomery) for (const uhel of uhly) for (const hl of hladkosti) {
      const e2 = Object.assign({}, e, { pomer, uhel });
      const r = escherizuj(e2, silueta, Object.assign({}, volby, { hladkost: hl }));
      const z = escherZaklad(Object.assign({}, e2, { krivky: r.krivky, hladke: true, jemnost: 6 }));
      if (!jednoduchy(z.poly)) continue;
      r.pomer = pomer; r.uhelBunky = uhel; r.hladkost = hl;
      if (!best || r.skore < best.skore) best = r;
      break;   // nejmenší hladkost, která dá jednoduchý obrys
    }
    return best;
  }
  /** Vtáhne kresbu dovnitř obrysu P: body blíž než odstup se posouvají k vnitřnímu bodu (zachová tvar kresby). */
  function vtahniKresbu(kresba, P, odstup) {
    const c = vnitrniBod(P).bod;
    const posun = (q, extra = 0) => {
      let x = q.slice();
      for (let i = 0; i < 40 && !(vBode(x, P) && dOkraje(x, P) >= odstup + extra); i++) x = [x[0] + (c[0] - x[0]) * 0.08, x[1] + (c[1] - x[1]) * 0.08];
      return x;
    };
    return kresba.map(k => (k.b ? Object.assign({}, k, { b: spline(k.z ? k.b.concat([k.b[0]]) : k.b, 3).map(q => posun(q)) }, k.z ? { z: false } : {})
      : (() => { const q = posun([k.x, k.y], k.r); return { x: q[0], y: q[1], r: k.r }; })()));
  }
  /** Souřadnice středních hodnot (mean value coordinates) bodu p vůči mnohoúhelníku P. */
  function mvc(p, P) {
    const n = P.length, w = new Float64Array(n), d = [], r = [];
    for (let i = 0; i < n; i++) { const v = [P[i][0] - p[0], P[i][1] - p[1]]; d.push(v); r.push(Math.hypot(v[0], v[1])); }
    for (let i = 0; i < n; i++) if (r[i] < 1e-12) { w[i] = 1; return w; }
    const tan = [];
    for (let i = 0; i < n; i++) {
      const a = d[i], b = d[(i + 1) % n], cr = a[0] * b[1] - a[1] * b[0], dt = a[0] * b[0] + a[1] * b[1];
      tan.push(Math.tan(Math.atan2(cr, dt) / 2));
    }
    let s = 0;
    for (let i = 0; i < n; i++) { w[i] = (tan[(i + n - 1) % n] + tan[i]) / r[i]; s += w[i]; }
    for (let i = 0; i < n; i++) w[i] /= s;
    return w;
  }
  /** Přenese body z mnohoúhelníku A na mnohoúhelník B (stejný počet bodů, odpovídající si) – deformace kresby motivu. */
  function prenes(body, A, B) {
    return body.map(p => { const w = mvc(p, A); let x = 0, y = 0; for (let i = 0; i < w.length; i++) { x += w[i] * B[i][0]; y += w[i] * B[i][1]; } return [x, y]; });
  }

  const API = {
    TAU, PHI, S3, rad, I0, iso, apl,
    plocha, ccw, teziste, vBode, obal, dUsecky, dOkraje, protinaji, jednoduchy, procisti, posunMiter, vnitrniBod,
    spline, naHranu, zjednodusLomenou, tecnaUzlu,
    ESCHER_TYPY, escherZaklad, escherDlazdeni,
    ARCH_DEF, NAZVY_MNOHOUHELNIKU, motiv, mrizkoveDlazdeni, dualni, archimedes, ngon,
    penroseTrojuhelniky, penrose, profilZamku, NAZ_PEN,
    HAT, orientaceKlobouku, klobouk, drak, drakId,
    polyomina, polyiamonda, orientaceCtvercu, orientaceTroj, jmenoPentomina, exactCover, obrysSjednoceni, pentomina, hexiamonda,
    OBDELNIKY_PENTO, OBLASTI_HEXI, trojVrcholy,
    rng, voronoi, orezPolorovinou, KNOFLIK, kalibracniDvojice,
    sousednost, obarvi, shluk, kanon,
    prevzorkuj, vyrazyObrysu, escherizuj, escherizujNejlepe, mvc, prenes, vtahniKresbu,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.TESEL_GEOM = API;
})();
