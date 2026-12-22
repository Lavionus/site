/* Svěrky a upínky – stavba dílů přes manifold-3d (bez DOM, běží i v node). Volá ji jadro.js: SVRK.postav(w, p, volby).
   Každý díl se staví rovnou v tiskové poloze (spodek z = 0, bez podpor). Do sestavy ho převádí umisteni(p, o, s) –
   s = 0 otevřeno … 1 sevřeno; čistě maticemi, takže posuvník v náhledu díly znovu nestaví a test jimi hlídá průniky.
   Světové osy sestavy: x doprava, z nahoru, y od pozorovatele.
   Vodorovné díry (p.diry): kapka = strop 45°, kruh = přesnější, ale strop převisá. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  const RAD = Math.PI / 180, S3 = Math.sqrt(3), S2 = Math.SQRT2;
  const segmenty = r => Math.max(24, Math.min(128, Math.ceil(2 * Math.PI * r / 0.8 / 4) * 4));

  /* ---------------- 2D ---------------- */
  /** Kruh opsaný (nejužší místo = r) – na díry. */
  function kruh(r, cx = 0, cy = 0, n = segmenty(r)) {
    const ro = r / Math.cos(Math.PI / n);
    return Array.from({ length: n }, (_, i) => { const a = (i + 0.5) * 2 * Math.PI / n; return [cx + ro * Math.cos(a), cy + ro * Math.sin(a)]; });
  }
  /** Kruh vepsaný (nikde nepřesáhne r) – na hřídele a excentr. */
  const kruhV = (r, cx = 0, cy = 0, n = segmenty(r)) => Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const oblouk = (cx, cy, r, a0, a1, n) => { n = n || Math.max(4, Math.ceil(Math.abs(a1 - a0) * RAD * r / 0.8)); return Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * RAD; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }); };
  /** Mnohoúhelník z vrcholů [x, y, r] se zaoblením r v každém vrcholu (vypuklém i vydutém). */
  function zaobli(V) {
    const out = [], n = V.length;
    for (let i = 0; i < n; i++) {
      const [x, y, r0 = 0] = V[i], a = V[(i + n - 1) % n], b = V[(i + 1) % n];
      const u = [a[0] - x, a[1] - y], v = [b[0] - x, b[1] - y], lu = Math.hypot(...u), lv = Math.hypot(...v);
      const cs = (u[0] * v[0] + u[1] * v[1]) / (lu * lv), al = Math.acos(Math.max(-1, Math.min(1, cs)));
      const r = Math.min(r0, 0.98 * Math.min(lu / (a[2] ? 2 : 1), lv / (b[2] ? 2 : 1)) * Math.tan(al / 2));
      if (!(r > 0.05)) { out.push([x, y]); continue; }
      const d = r / Math.tan(al / 2), A = [x + u[0] / lu * d, y + u[1] / lu * d], B = [x + v[0] / lv * d, y + v[1] / lv * d];
      const s = [u[0] / lu + v[0] / lv, u[1] / lu + v[1] / lv], ls = Math.hypot(...s), C = [x + s[0] / ls * r / Math.sin(al / 2), y + s[1] / ls * r / Math.sin(al / 2)];
      let a0 = Math.atan2(A[1] - C[1], A[0] - C[0]), a1 = Math.atan2(B[1] - C[1], B[0] - C[0]);
      while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI;
      const m = Math.max(3, Math.ceil(Math.abs(a1 - a0) * r / 0.8));
      for (let j = 0; j <= m; j++) { const t = a0 + (a1 - a0) * j / m; out.push([C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)]); }
    }
    return cisti(out);
  }
  const cisti = P => P.filter((q, i) => { const r = P[(i + 1) % P.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-3; });
  const obsah = P => { let A = 0; for (let i = 0; i < P.length; i++) { const q = P[i], r = P[(i + 1) % P.length]; A += q[0] * r[1] - q[1] * r[0]; } return A / 2; };
  /** Odsazení mnohoúhelníku (proti směru hodin) dovnitř o c – vrcholy zůstanou stejné, jen se posunou po osách rohů. */
  function dovnitr(P, c) {
    if (!c) return P;
    const n = P.length, N = P.map((q, i) => { const r = P[(i + 1) % n], dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy); return [-dy / l, dx / l]; });
    return P.map((q, i) => { const a = N[(i + n - 1) % n], b = N[i], k = c / Math.max(0.1, 1 + a[0] * b[0] + a[1] * b[1]); return [q[0] + (a[0] + b[0]) * k, q[1] + (a[1] + b[1]) * k]; });
  }

  /* ---------------- matice (po sloupcích, jako manifold.transform) ---------------- */
  /** Řádky otočení [[…3],[…3],[…3]] a posun → 16 čísel. */
  const mat = (R, t = [0, 0, 0]) => [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, t[0], t[1], t[2], 1];
  const JEDN = mat([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
  function nasob(A, B) {
    const C = new Array(16).fill(0);
    for (let s = 0; s < 4; s++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) C[4 * s + r] += A[4 * k + r] * B[4 * s + k];
    return C;
  }
  const posun = (x, y, z) => mat([[1, 0, 0], [0, 1, 0], [0, 0, 1]], [x, y, z]);
  const rotZ = a => { const c = Math.cos(a * RAD), s = Math.sin(a * RAD); return mat([[c, -s, 0], [s, c, 0], [0, 0, 1]]); };
  const rotY = a => { const c = Math.cos(a * RAD), s = Math.sin(a * RAD); return mat([[c, 0, s], [0, 1, 0], [-s, 0, c]]); };
  /** Rám ležící na podložce → postavený: (x, y, z) → (x, T/2 − z, y). */
  const postavit = (T, dx = 0, dz = 0) => mat([[1, 0, 0], [0, 0, -1], [0, 1, 0]], [dx, T / 2, dz]);
  function preved(d, M) {
    const Q = d.poz, P = new Float32Array(Q.length);
    for (let i = 0; i < P.length; i += 3) for (let r = 0; r < 3; r++) P[i + r] = M[r] * Q[i] + M[4 + r] * Q[i + 1] + M[8 + r] * Q[i + 2] + M[12 + r];
    return Object.assign({}, d, { poz: P });
  }

  /* ---------------- 3D nástroje ---------------- */
  function nastroje(w, kk) {
    const { Manifold: M, CrossSection: CS } = w;
    const N = {
      M, CS, kk, w,
      cs: polys => kk(new CS(polys, 'Positive')),
      cs2: poly => kk(new CS([obsah(poly) < 0 ? poly.slice().reverse() : poly], 'Positive')),
      vysun: (c, z0, z1) => kk(kk((Array.isArray(c) ? N.cs2(c) : c).extrude(z1 - z0)).translate([0, 0, z0])),
      /** Mnohoúhelník (x, z) vysunutý podél y / mnohoúhelník (y, z) podél x. */
      vysunY: (poly, y0, y1) => kk(N.vysun(poly, 0, y1 - y0).transform(mat([[1, 0, 0], [0, 0, -1], [0, 1, 0]], [0, y1, 0]))),
      vysunX: (poly, x0, x1) => kk(N.vysun(poly, 0, x1 - x0).transform(mat([[0, 0, 1], [1, 0, 0], [0, 1, 0]], [x0, 0, 0]))),
      valec: (r, z0, z1, x = 0, y = 0) => N.vysun(kruh(r, x, y), z0, z1),
      spoj: a => { a = a.filter(Boolean); return a.length === 1 ? a[0] : kk(M.union(a)); },
      rozdil: (a, b) => { b = b.filter(Boolean); return b.length ? kk(M.difference([a, ...b])) : a; },
      prunik: (a, b) => kk(M.intersection([a, b])),
      tr: (m, T) => kk(m.transform(T)),
      /** Těleso z prstenců [[z, odsazení dovnitř]…] téhož obrysu: sražené hrany přesně 45°, drážky po obvodu. */
      vrstvy: (P, R) => {
        P = cisti(P); if (obsah(P) < 0) P = P.slice().reverse();
        const n = P.length, V = [], T = [], obr = R.map(([, c]) => dovnitr(P, c));
        R.forEach(([z], i) => { for (const q of obr[i]) V.push(q[0], q[1], z); });
        for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < n; j++) {
          const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n;
          T.push(a, b, d, a, d, c);
        }
        const dole = w.triangulate([obr[0]]), nah = w.triangulate([obr[R.length - 1]]), o = (R.length - 1) * n;
        for (const [a, b, c] of dole) T.push(a, c, b);
        for (const [a, b, c] of nah) T.push(o + a, o + b, o + c);
        const mesh = new w.Mesh({ numProp: 3, vertProperties: new Float32Array(V), triVerts: new Uint32Array(T) });
        const m = kk(new M(mesh));
        if (m.status() !== 'NoError' || m.volume() <= 0) throw new Error('obrys dílu se kříží – zkontrolujte rozměry');
        return m;
      },
      /** Deska z obrysu výšky z0…z1 se sražením dole cB a nahoře cT. */
      deska: (P, z0, z1, cB, cT) => {
        const R = []; cB = Math.min(cB, (z1 - z0) / 3); cT = Math.min(cT, (z1 - z0) / 3);
        P = cisti(P); if (obsah(P) < 0) P = P.slice().reverse();
        const lze = c => { const Q = dovnitr(P, c), m = P.length; return P.every((q, i) => { const e = P[(i + 1) % m], a = Q[i], b = Q[(i + 1) % m]; return (e[0] - q[0]) * (b[0] - a[0]) + (e[1] - q[1]) * (b[1] - a[1]) >= 0; }); };
        for (let i = 0; i < 12 && !lze(Math.max(cB, cT)); i++) { cB *= 0.85; cT *= 0.85; }   // sražení nesmí být větší než zaoblení rohu
        if (cB > 0.05) R.push([z0, cB], [z0 + cB, 0]); else R.push([z0, 0]);
        if (cT > 0.05) R.push([z1 - cT, 0], [z1, cT]); else R.push([z1, 0]);
        return N.vrstvy(P, R);
      },
      /** Obrys vodorovné díry kolem (cx, cz) se špičkou ve směru uhel (° od +y druhé osy). */
      dira: (r, cx, cz, kapka, uhel = 0) => { const c = Math.cos(uhel * RAD), s = Math.sin(uhel * RAD); return G.obrysDiry(r, segmenty(r), kapka).map(([x, y]) => [cx + x * c - y * s, cz + x * s + y * c]); },
      /** Kapsa na šestihran s vodorovnou osou: boky svislé, dole V, nahoře otevřená do výšky zt. */
      kapsaV: (sirka, cx, cz, zt) => [[cx - sirka / 2, cz - sirka / (2 * S3)], [cx, cz - sirka / S3], [cx + sirka / 2, cz - sirka / (2 * S3)], [cx + sirka / 2, zt], [cx - sirka / 2, zt]],
      sestihran: (s, uhel = 0) => Array.from({ length: 6 }, (_, i) => { const a = (30 + 60 * i + uhel) * RAD; return [s / S3 * Math.cos(a), s / S3 * Math.sin(a)]; }),
      rotacni: (prof, n) => kk(N.cs2(prof).revolve(n)),
      /** Pravý lichoběžníkový závit od z = 0 do L; hřeben je při z = 0 ve směru +x. sir = šířka vrcholu, bok = délka boku podél osy. */
      zavit: (R, h, P, L, sir, bok, dily = 24, n = 2 * dily) => {
        const b = Array.from({ length: n }, (_, i) => {
          const t = i / n, u = Math.min(t, 1 - t) * P, r = u <= sir / 2 ? R : u >= sir / 2 + bok ? R - h : R - h * (u - sir / 2) / bok;
          return [r * Math.cos(2 * Math.PI * t), r * Math.sin(2 * Math.PI * t)];
        });
        return kk(N.cs([b]).extrude(L, Math.max(1, Math.ceil(L / P * dily)), 360 * L / P));
      },
    };
    return N;
  }

  /** Text (písmo pantografu) jako průřez tahů se středem v (cx, cy). */
  function textCS(N, s, h, cx, cy) {
    const t = PISMO().text(s, h), rr = Math.max(0.42, h * 0.085), c = [];
    for (const l of t.cary) for (let i = 1; i < l.length; i++) {
      const q = [l[i - 1], l[i]].map(([u, v]) => N.cs([kruh(rr, cx + u - t.sirka / 2, cy + v - h / 2, 12)]));
      c.push(N.kk(N.CS.hull(q)));
    }
    return c.length ? N.kk(N.CS.union(c)) : null;
  }

  /* ---------------- síť ---------------- */
  function sit(kk, m0, jmeno, nazev, barva, tol = 1e-3) {
    const m = kk(m0.simplify(tol)), st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
    const casti = m.decompose(), teles = casti.filter(c => c.volume() > 1e-6).length;
    for (const c of casti) c.delete();
    const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
    const mapa = new Map(), novy = new Int32Array(vp.length / np), poz0 = [];
    for (let i = 0, v = 0; i < vp.length; i += np, v++) {
      const kl = vp[i] + ',' + vp[i + 1] + ',' + vp[i + 2];
      let j = mapa.get(kl);
      if (j === undefined) { j = poz0.length / 3; mapa.set(kl, j); poz0.push(vp[i], vp[i + 1], vp[i + 2]); }
      novy[v] = j;
    }
    const idx = [];
    for (let q = 0; q < tv.length; q += 3) { const a = novy[tv[q]], b = novy[tv[q + 1]], c = novy[tv[q + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
    let poz = new Float32Array(poz0), ix = new Uint32Array(idx);
    if (!KRAB.kontrolaSite(poz, ix).uzavrena) {
      poz = new Float32Array(vp.length / np * 3);
      for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
      ix = new Uint32Array(tv);
    }
    return { jmeno, nazev, poz, idx: ix, objem: m.volume(), plocha: m.surfaceArea(), barva, otocit: false, teles, ks: 1 };
  }

  /* ================= C svěrka ================= */
  function obrysRamu(h, xe, vyska, hs, r, A, ro, c) {
    const r2 = Math.max(2, c + 0.5);
    // hřbet x ∈ [−h, 0], spodní rameno y ∈ [−h, 0], horní rameno y ∈ [A, A + hs]
    return zaobli([[-h, -h, ro], [xe, -h, 5], [xe, 0, r2], [0, 0, r], [0, A, r], [xe, A, r2], [xe, A + hs, 5], [-h, A + hs, ro]]);
  }
  /** Průřez šroubu ležícího na plošce: kruh r, zdola doplněný klínem 45° a uříznutý ve výšce −f pod osou. */
  function rezNalezato(N, r, f) {
    const w = r * Math.SQRT1_2, c = N.cs([kruhV(r, 0, 0, 48)]);
    const klin = N.cs2([[-w, -w], [w, -w], [0, -r * S2]].reverse());
    const pas = N.cs2([[-3 * r, -f], [3 * r, -f], [3 * r, 3 * r], [-3 * r, 3 * r]]);
    return N.kk(N.CS.intersection([N.kk(N.CS.union([c, klin])), pas]));
  }
  function dilyC(N, K, p, o) {
    const c = p.c, D = [], kapka = p.diry !== 'kruh', B = K.BARVY, f = K.fmt;
    let ram = N.deska(obrysRamu(o.h, o.xe, 0, o.hs, o.r, o.A, Math.min(o.h * 0.6, 14), c.srazeni), 0, o.T, c.srazeni, c.srazeni);
    if (o.K) {
      ram = N.rozdil(ram, [N.vysunY(N.dira(o.dz / 2, o.L, o.za, kapka), o.A - 1, o.A + o.hs + 1), N.vysunY(N.kapsaV(o.sn, o.L, o.za, o.T + 1), o.A + o.w1, o.A + o.w1 + o.mn)]);
      D.push([ram, 'ram', 'Rám', B.ram, `rozevření ${f(o.G, 1)}, vyložení ${f(o.L, 1)} mm`]);
      // hlavice: laločnatá, kapsa na hlavu nahoru
      const n = 5, R1 = o.Dhl / 2, a = R1 * 0.07, m = 100, P = Array.from({ length: m }, (_, i) => { const t = 2 * Math.PI * i / m, r = R1 - a + a * Math.cos(n * t); return [r * Math.cos(t), r * Math.sin(t)]; });
      let hl = N.deska(P, 0, o.Hhl, 1, 1.4);
      hl = N.rozdil(hl, [N.valec(o.dz / 2, -1, o.Hhl + 1), N.vysun(N.sestihran(o.sn), o.kb, o.Hhl + 1)]);
      D.push([hl, 'hlavice', 'Hlavice šroubu', B.hlavice, `kapsa na hlavu ${o.K.nazev}`]);
    } else {
      const sirV = o.P / 2 - Math.tan(o.bok * RAD) * o.hz, bokD = Math.tan(o.bok * RAD) * o.hz, v = p.vule.zavit;
      o.sirV = sirV;
      // závit v rámu: chody zvětšené o vůli do stran i podél osy; začátek o jedno stoupání pod ramenem
      const L = o.hs + 2 * o.P, tyc = N.tr(N.zavit(o.Rv, o.hz, o.P, L, sirV + v, bokD), mat([[0, 1, 0], [0, 0, 1], [1, 0, 0]], [o.L, o.A - o.P, o.za]));
      const rez = [tyc];
      if (kapka) {   // strop kapky 45° nad celým závitem
        const w2 = o.Rv * Math.SQRT1_2;
        rez.push(N.vysunY([[o.L, o.za], [o.L + w2, o.za + w2], [o.L, o.za + o.Rv * S2], [o.L - w2, o.za + w2]], o.A - 1, o.A + o.hs + 1));
      }
      ram = N.rozdil(ram, rez);
      D.push([ram, 'ram', 'Rám', B.ram, `závit Ø ${f(o.D, 1)} × ${f(o.P, 1)} mm`]);
      // šroub naležato: osa podél x, spodek uříznutý na plošku
      const naX = m => N.tr(m, mat([[0, 0, 1], [1, 0, 0], [0, 1, 0]]));   // (a, b, c) → (c, a, b)
      const kusX = (r, x0, x1) => naX(N.vysun(rezNalezato(N, r, o.f), x0, x1));
      const zv = N.prunik(N.zavit(o.R, o.hz, o.P, o.Lz, sirV, bokD, 18), N.rotacni([[0, 0], [o.Rk, 0], [o.R + 0.4, o.hz + 0.4], [o.R + 0.4, o.Lz], [0, o.Lz]], 48));
      const zavX = N.prunik(N.tr(naX(zv), posun(o.xz, 0, 0)), N.vysun([[-9, -99], [999, -99], [999, 99], [-9, 99]], -o.f, 99));
      const xk = o.xz + o.Lz;
      const kridlo = N.deska(zaobli([[xk, -c.kridlo / 2, 6], [xk + o.kridloL, -c.kridlo / 2, 6], [xk + o.kridloL, c.kridlo / 2, 6], [xk, c.kridlo / 2, 6]]), -o.f, -o.f + o.Hk, 1, 1.4);
      const sr = N.spoj([kusX(o.Rk, 0, o.hb), kusX(o.rnk, o.hb - 0.01, o.xz + 0.01), kusX(o.Rk, o.xz, xk + o.kridloL - 1), zavX, kridlo]);
      D.push([N.tr(sr, posun(0, 0, o.f)), 'sroub', 'Šroub s křídlem', B.sroub, `délka ${f(o.Ls, 0)} mm, závit Ø ${f(o.D, 1)}`]);
    }
    D.push([dilPatka(N, o.pat, kapka), 'patka', 'Otočná patka', B.patka, `${f(o.pat.W, 0)} × ${f(o.pat.W, 0)} mm`]);
    return D;
  }
  /** Patka na boku: x šířka, y od dosedací plochy k rámu, z směr nasouvání (otevřená nahoru). */
  function dilPatka(N, q, kapka) {
    const W = q.W, za = W / 2, c = Math.min(4, W / 6), ry = 5;
    const P = zaobli([[-W / 2 + c, 0], [W / 2 - c, 0], [W / 2, c], [W / 2, W, ry], [-W / 2, W, ry], [-W / 2, c]]);
    const telo = N.tr(N.deska(P, 0, q.H, 0.8, 0.8), mat([[1, 0, 0], [0, 0, -1], [0, 1, 0]], [0, q.H, 0]));   // y = H − z′
    const stadion = r => { const o = oblouk(0, za, r / Math.cos(Math.PI / 32), 180, 360, 16); return o.concat([[r, W + 1], [-r, W + 1]]); };
    return N.rozdil(telo, [N.vysunY(stadion(q.cb), q.dno, q.dno + q.hc), N.vysunY(stadion(q.cn), q.dno + 1, q.H + 1),
      N.vysunX(N.dira(q.dPoj / 2, q.dno + q.hc / 2, za + q.zPoj, kapka), -W, W)]);
  }
  /** Otočení šroubu kolem osy, aby chody zapadly do závitu rámu; g = výška patky nad pevnou čelistí. */
  const fazeSroubu = (o, g) => -90 + 360 * (g + o.pat.dno + o.xz - o.A) / o.P;

  /* ================= Excentr ================= */
  function obrysExc(o, c) {
    const yd = o.vp - o.hc, yh = o.vp + o.hc, r = Math.min(o.r, Math.max(0.5, yd / 2 - 0.5)), ro = Math.min(o.h * 0.6, 12);
    const V = zaobli([[-o.h, -o.h, ro], [o.xe, -o.h, 5], [o.xe, 0, Math.max(2, c + 0.5)], [0, 0, r], [0, yd, r], [o.L, yd], [o.L, yh], [-o.h, yh, ro]]);
    const i = V.findIndex(q => Math.abs(q[0] - o.L) < 1e-6 && Math.abs(q[1] - yd) < 1e-6);   // svislou hranu u čepu nahradí půlkruh
    return V.slice(0, i).concat(oblouk(o.L, o.vp, o.hc, -90, 90, segmenty(o.hc) / 2), V.slice(i + 2));
  }
  function vybraniExc(N, o) {
    const a0 = o.uhelPaky(o.uMax) - 2, a1 = o.uhelPaky(0) + 2, F = 400;
    const vys = [[o.L, o.vp]].concat(oblouk(o.L, o.vp, F, a0, a1, 40));
    const paka = N.kk(N.cs2(vys).offset(o.wl / 2 + 1, 'Round', 2, 48));
    return N.kk(N.CS.union([paka, N.cs([kruh(o.rp, o.L, o.vp)])]));
  }
  const spojeExc = o => [[-o.h / 2, o.vp], [-o.h / 2, -o.h / 2 + Math.min(2, o.h * 0.05)]];
  function dilyExcentr(N, K, p, o) {
    const B = K.BARVY, f = K.fmt, c = p.excentr, P = obrysExc(o, c.srazeni), D = [];
    const vyb = vybraniExc(N, o), pulka = zrc => {
      const m = zrc ? q => [-q[0], q[1]] : q => q, obr = zrc ? P.map(m).reverse() : P;
      const cv = zrc ? N.kk(vyb.mirror([1, 0])) : vyb;
      const diry = [N.valec(o.dz / 2, -1, o.th + 1, ...m([o.L, o.vp]))].concat(spojeExc(o).map(q => N.valec(o.dSpoj / 2, -1, o.th + 1, ...m(q))));
      return N.rozdil(N.deska(obr, 0, o.th, c.srazeni, 0), [N.vysun(cv, o.w, o.th + 1), ...diry]);
    };
    D.push([pulka(true), 'pulka1', 'Přední půlka těla', B.pulka1, `tloušťka ${f(o.th, 1)} mm`]);
    D.push([pulka(false), 'pulka2', 'Zadní půlka těla', B.pulka2, `tloušťka ${f(o.th, 1)} mm`]);
    const ac = (90 - o.fs - o.ts) * RAD, C = [o.e * Math.cos(ac), o.e * Math.sin(ac)], rw = o.wl / 2;
    const st = oblouk(o.Ll - rw, 0, rw, -90, 90, 16).concat([[0, rw], [0, -rw]]);
    let cs = N.kk(N.CS.union([N.cs([kruhV(o.R, C[0], C[1], 128)]), N.cs2(st)]));
    // vyplnit kouty mezi excentrem a pákou jen na straně páky (pracovní kružnice zůstane přesná)
    const kout = N.kk(N.kk(cs.offset(6, 'Round', 2, 48)).offset(-6, 'Round', 2, 48));
    const okno = N.cs2([[o.R * 0.75, -99], [o.Ll + 9, -99], [o.Ll + 9, 99], [o.R * 0.75, 99]]);
    cs = N.kk(N.kk(N.CS.union([cs, N.kk(N.CS.intersection([kout, okno]))])).simplify(0.005));
    const obr = cs.toPolygons().sort((a, b) => Math.abs(obsah(b)) - Math.abs(obsah(a)))[0].map(q => [q[0], q[1]]);
    D.push([N.rozdil(N.deska(obr, 0, o.Tc, Math.min(1, c.srazeni), Math.min(1, c.srazeni)), [N.valec(o.dz / 2, -1, o.Tc + 1)]), 'paka', 'Páka s excentrem', B.paka, `R ${f(o.R, 1)}, výstřednost ${f(o.e, 1)} mm`]);
    return D;
  }

  /* ================= Klín ================= */
  function dilyKlin(N, K, p, o) {
    const B = K.BARVY, f = K.fmt, c = p.klin, D = [], r = o.rv, zh = o.hk / 2;
    const P = zaobli([[-o.ha, -o.h, 6], [o.D + o.ha, -o.h, 6], [o.D + o.ha, o.hu, 3], [o.D, o.hu, Math.max(1.2, c.srazeni + 0.4)], [o.D, 0], ...oblouk(o.D - r, 0, r, 0, -180, 12).slice(1, -1), [o.D - 2 * r, 0], [2 * r, 0], ...oblouk(r, 0, r, 0, -180, 12).slice(1, -1), [0, 0], [0, o.hu, Math.max(1.2, c.srazeni + 0.4)], [-o.ha, o.hu, 3]]);
    const telo = N.rozdil(N.deska(P, 0, o.T, c.srazeni, c.srazeni), [N.vysun([[o.D - 1, zh - o.gv - 1], [o.D + o.gv, zh], [o.D - 1, zh + o.gv + 1]], -1, o.T + 1)]);
    D.push([telo, 'telo', 'Tělo s dorazy', B.telo, `mezi dorazy ${f(o.D, 1)} mm`]);
    const plan = [[0, 0], [o.Lk, 0], [o.Lk, o.tlusty], [0, o.t0]], zak = () => N.deska(zaobli(plan.map(q => [...q, 1])), 0, o.hk, 0.8, 0.8);
    /** Hranol podél šikmé plochy (m = kolmo ven z klínu). */
    const sikmo = (tri, x0, x1) => N.tr(N.vysunX(tri, x0, x1), nasob(posun(0, o.t0, zh), rotZ(o.al)));
    const meze = N.vysun([[1, -20], [o.Lk - 1, -20], [o.Lk - 1, o.tlusty + 20], [1, o.tlusty + 20]], -1, o.hk + 1);
    const j = o.jaz, peroZad = N.vysunX([[1, zh - j - 1], [1, zh + j + 1], [-j, zh]], 1, o.Lk - 1);
    const A = N.rozdil(N.spoj([zak(), peroZad]), [sikmo([[1, -o.gv - 1], [1, o.gv + 1], [-o.gv, 0]], -30, o.Lk + 60)]);
    D.push([N.tr(A, posun(0, j, 0)), 'klinA', 'Klín u dorazu', B.klinA, `úhel ${f(o.al, 1)}°, drážka`]);
    const Bk = N.spoj([zak(), N.prunik(sikmo([[-1, -j - 1], [j, 0], [-1, j + 1]], -30, o.Lk + 60), meze)]);
    D.push([Bk, 'klinB', 'Klín k zatloukání', B.klinB, `úhel ${f(o.al, 1)}°, pero`]);
    return D;
  }

  /* ================= Rohy ================= */
  function dilBotka(N, p, o, b) {
    const F = 600, n1 = [-b.sh, b.ch], d1 = [b.ch, b.sh], n2 = [-b.sh, -b.ch], d2 = [b.ch, -b.sh], K0 = [b.k, 0], R = b.Rr, H = o.H, c = 0.8;
    const T1 = [K0[0] + R * n1[0], R * n1[1]], T2 = [K0[0] + R * n2[0], R * n2[1]], a1 = 90 + b.w / 2;
    const S = [[T1[0] + F * d1[0], T1[1] + F * d1[1]]].concat(oblouk(b.k, 0, R, a1, 360 - a1, Math.max(6, Math.ceil((360 - 2 * a1) * RAD * R / 0.8))), [[T2[0] + F * d2[0], T2[1] + F * d2[1]]]);
    const telo = N.vrstvy(S, [[0, c], [c, 0], [o.z1, 0], [o.z1, b.dg], [o.z2, b.dg], [o.z2 + b.dg, 0], [H - c, 0], [H, c]]);
    const obd = (d, n) => [[-F, -p.rohy.osazeni], [b.Ln, -p.rohy.osazeni], [b.Ln, b.tw + 5], [-F, b.tw + 5]].map(([s, m]) => [s * d[0] + m * n[0], s * d[1] + m * n[1]]);
    const pud = N.kk(N.CS.union([N.cs2(obd(d1, n1)), N.cs2(obd(d2, n2))]));
    const m = N.prunik(telo, N.vysun(pud, -1, H + 1));
    return N.rozdil(m, [N.vysun([[0, 0], [2 * F * d2[0], 2 * F * d2[1]], [2 * F * d1[0], 2 * F * d1[1]]], o.zb, H + 1), b.rl > 0.05 ? N.valec(b.rl, -1, H + 1) : null]);
  }
  function dilyRohy(N, K, p, o) {
    const B = K.BARVY, f = K.fmt;
    if (o.druh === 'uhelnik') {
      const L = o.L, S = o.S, P = zaobli([[0, 0], [L, 0, 3], [L, S, 6], [S, S, 8], [S, L, 6], [0, L, 3]]);
      const m = N.rozdil(N.deska(P, 0, o.T, 1, 1), [N.valec(o.r, -1, o.T + 1), N.valec(o.d / 2, -1, o.T + 1, o.xo, S / 2), N.valec(o.d / 2, -1, o.T + 1, S / 2, o.xo)]);
      return [[m, 'uhelnik', 'Úhelník 90°', B.uhelnik, `ramena ${f(L, 0)} mm, otvory Ø ${f(o.d, 0)} mm`]];
    }
    return o.sada.map((s, i) => [dilBotka(N, p, o, s.b), 'botka' + (i + 1), `Rohová botka ${f(s.w, 1)}°`, i ? B.botka2 : B.botka, `drážka ${f(o.vd, 0)} mm na popruh`, s.ks]);
  }

  /* ================= Čelisti ================= */
  function dilCelist(N, p, o, druha) {
    const c = p.celisti, H = o.H, t = o.t, Ht = H + o.tl, kapka = p.diry !== 'kruh', ds = c.profil === 'schod' ? c.schodH : 0;
    // profil (y, z): záda y = 0, líc y = t; lem přes horní hranu svěráku
    const prof = [[0, 0], [t, 0]];
    if (ds) prof.push([t, H - c.schodV], [t - ds, H - c.schodV]);
    prof.push([t - ds, Ht]);
    if (o.tl) prof.push([-o.lz, Ht], [-o.lz, H], [0, H]); else prof.push([0, H]);
    const Wp = o.W / 2, telo = N.tr(N.deska(prof, 0, o.W, 1, 1), mat([[0, 0, 1], [1, 0, 0], [0, 1, 0]], [-Wp, 0, 0]));
    const rez = [], tg = Math.tan(c.uhelV / 2 * RAD), svis = P => rez.push(N.vysun(P, -1, Ht + 1)), vod = P => rez.push(N.vysunX(P, -Wp - 1, Wp + 1)), zc = H / 2;
    if (c.profil === 'v_svisle') svis([[0, t - o.hl], [(o.hl + 1) * tg, t + 1], [-(o.hl + 1) * tg, t + 1]]);
    if (c.profil === 'v_vodorovne') vod([[t - o.hl, zc], [t + 1, zc - (o.hl + 1) * tg], [t + 1, zc + (o.hl + 1) * tg]]);
    if (c.profil === 'luzko_svisle') svis(kruh(c.prumer / 2, 0, t + o.gap / 2));
    if (c.profil === 'luzko_vodorovne') {
      vod(N.dira(c.prumer / 2, t + o.gap / 2, zc, kapka, 180));   // tiskne se horní hranou dolů → špička kapky míří k dolní hraně
    }
    if (c.profil === 'vroubky') {
      const q = c.roztec, n = Math.floor((H - 4) / q), h = q / 2 - 0.2;
      for (let i = 0; i < n; i++) { const z = H / 2 + (i - (n - 1) / 2) * q; vod([[t - h, z], [t + 1, z - h - 1], [t + 1, z + h + 1]]); }
    }
    if (c.profil === 'vlastni' && o.body) {
      // lůžko = obrys + vůle, protažený směrem ven, aby se čelist dala odtáhnout i od tvaru s podřezem
      const zn = druha ? -1 : 1, b0 = N.kk(N.cs2(o.body.map(q => [zn * q[0], zn * q[1]])).offset(c.vuleObrysu, 'Round', 2, 32)), casti = [b0];
      for (const pl of b0.toPolygons()) for (let i = 0; i < pl.length; i++) {
        const a = pl[i], b = pl[(i + 1) % pl.length]; if (Math.abs(a[0] - b[0]) < 1e-4) continue;
        casti.push(N.cs2([[a[0], a[1]], [b[0], b[1]], [b[0], b[1] + 200], [a[0], a[1] + 200]]));
      }
      rez.push(N.vysun(N.kk(N.kk(N.CS.union(casti)).translate([0, t + o.gap / 2])), -1, Ht + 1));
    }
    if (o.mag) for (const [x, z] of o.mag.mista) rez.push(N.vysunY(N.dira(o.mag.d / 2, x, z, kapka, o.naBok ? -90 : 180), -1, o.mag.h));
    const m = N.rozdil(telo, rez);
    return N.tr(m, o.naBok ? mat([[0, 1, 0], [0, 0, 1], [1, 0, 0]], [0, 0, Wp]) : mat([[1, 0, 0], [0, -1, 0], [0, 0, -1]], [0, 0, Ht]));
  }
  /** Tisková poloha čelisti → vlastní soustava (záda y = 0, líc y = t, z nahoru). */
  const celistZTisku = o => (o.naBok ? mat([[0, 0, 1], [1, 0, 0], [0, 1, 0]], [-o.W / 2, 0, 0]) : mat([[1, 0, 0], [0, -1, 0], [0, 0, -1]], [0, 0, o.H + o.tl]));

  /* ================= Upínka ================= */
  function dilyUpinka(N, K, p, o) {
    const B = K.BARVY, f = K.fmt, D = [], W = o.W, H = o.H;
    // rameno vzhůru nohama: horní plocha na podložce
    const P = zaobli([[0, -W / 2, 5], [o.L, -W / 2, 5], [o.L, W / 2, 5], [0, W / 2, 5]]);
    const nos = N.prunik(N.vysunY([[-1, H - 1], [o.wn + o.hn + 1, H - 1], [o.wn, H + o.hn], [-1, H + o.hn]], -W, W), N.vysun(P, 0, H + o.hn + 1));
    const r = o.dz / 2, drazka = oblouk(o.x1, 0, r / Math.cos(Math.PI / 32), -90, 90, 16).concat(oblouk(o.x0, 0, r / Math.cos(Math.PI / 32), 90, 270, 16));
    const rez = [N.vysun(o.x1 - o.x0 > 0.1 ? drazka : kruh(r, o.a, 0), -1, H + o.hn + 1)];
    if (!o.stupne) rez.push(N.vysun(N.sestihran(o.sn, 0).map(q => [q[0] + o.xo, q[1]]), H - o.mn, H + 5), N.valec((o.K.d + p.vule.dira) / 2, -1, H + 1, o.xo, 0));
    D.push([N.rozdil(N.spoj([N.deska(P, 0, H, 1.2, 0), nos]), rez), 'rameno', 'Rameno', B.rameno, `drážka na šroub ${f(o.dz, 1)} mm`]);
    if (o.stupne) {
      const u = p.upinka, S = [[0, 0], [o.delkaOpery, 0]];
      for (let i = u.stupnu; i >= 1; i--) S.push([i * u.hloubka, u.prvni + (i - 1) * u.stupen], [(i - 1) * u.hloubka, u.prvni + (i - 1) * u.stupen]);
      const m = N.tr(N.deska(cisti(S), 0, W, 0.8, 0.8), mat([[1, 0, 0], [0, 0, -1], [0, 1, 0]], [0, W / 2, 0]));
      D.push([m, 'opera', 'Stupňovitá opěra', B.opera, `${u.stupnu} stupňů po ${f(u.stupen, 1)} mm`]);
    }
    const q = o.ks, L = q.L, h = q.hlV, a = q.krB / 2, b = q.hlB / 2;
    const T = [[-b, 0], [b, 0], [b, h], [a, h], [a, h + q.krV], [-a, h + q.krV], [-a, h], [-b, h]];
    const rn = q.dn / 2, krk = oblouk(0, L / 2, rn / Math.cos(Math.PI / 24), 180, 360, 12).concat([[rn, L + 1], [-rn, L + 1]]);
    D.push([N.rozdil(N.deska(q.krV > 0.05 ? T : [[-b, 0], [b, 0], [b, h], [-b, h]], 0, L, 0.6, 0.6), [N.vysunY(N.kapsaV(q.sn, 0, L / 2, L + 1), -1, q.kn), N.vysunY(krk, q.kn - 1, h + q.krV + 1)]), 'kamen', 'Kámen do drážky', B.kamen, `do drážky ${f(p.upinka.drazkaA, 1)} / ${f(p.upinka.drazkaB, 1)} mm`]);
    return D;
  }

  /* ================= okolí (jen náhled): kov, dílec, svěrák, stůl ================= */
  function okoli(N, K, p, o) {
    const B = K.BARVY, E = [], add = (m, jmeno, nazev, barva, kryti) => E.push([m, jmeno, nazev, barva, kryti]);
    const kvadr = (x0, y0, z0, x1, y1, z1) => N.vysun([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1);
    const sroub = (k, L) => N.spoj([N.vysun(kruhV(k.d / 2), 0, L + 0.01), N.vysun(N.sestihran(k.s), L, L + k.k)]);   // dřík od z = 0, hlava nahoře
    const matice = k => N.rozdil(N.vysun(N.sestihran(k.s), 0, k.m), [N.valec(k.d / 2, -1, k.m + 1)]);
    if (p.druh === 'c') {
      const t = Math.min(p.dilec.tloustka, o.G);
      add(kvadr(Math.max(o.L - 24, Math.min(o.r + 1, o.L - 2)), -o.T / 2 - 14, 0, o.L + 40, o.T / 2 + 14, t), 'dilec', 'Svíraný dílec', B.dilec, 0.55);
      if (o.K) {
        add(sroub(o.K, o.Lb || 200), 'k_sroub', 'Šroub', B.kov); add(matice(o.K), 'k_matice', 'Matice v rámu', B.kov);
        add(matice(o.K), 'k_kontra', 'Matice pod hlavicí', B.kov); add(matice(o.K), 'k_patka', 'Matice v patce', B.kov);
      }
      add(N.vysunX(kruhV(0.87, 0, 0, 12), -o.pat.W / 2, o.pat.W / 2), 'k_pojistka', 'Pojistka z filamentu', B.popruh);
    }
    if (p.druh === 'excentr') {
      add(kvadr(o.r + 1, -o.T / 2 - 14, 0, o.L + o.R + 14, o.T / 2 + 14, o.t), 'dilec', 'Svíraný dílec', B.dilec, 0.55);
      const cep = (k, L) => N.spoj([N.vysun(kruhV(k.d / 2), -0.01, o.T + k.m + 2), N.vysun(N.sestihran(k.s), -k.k, 0), N.vysun(N.sestihran(k.s), o.T, o.T + k.m)]);
      add(cep(o.K), 'k_cep', 'Čep páky', B.kov); add(cep({ d: 5, s: 8, m: 4, k: 3.5 }), 'k_spoj1', 'Spojovací šroub', B.kov); add(cep({ d: 5, s: 8, m: 4, k: 3.5 }), 'k_spoj2', 'Spojovací šroub', B.kov);
    }
    if (p.druh === 'klin') add(kvadr(0, -o.T / 2 - 20, 0, o.t, o.T / 2 + 20, Math.min(o.hu, o.hk) - 2), 'dilec', 'Svíraný dílec', B.dilec, 0.75);
    if (p.druh === 'rohy') {
      const c = p.rohy;
      if (o.druh === 'uhelnik') {
        add(N.vysun([[-c.listaS, -c.listaS], [o.L + 30, -c.listaS], [o.L + 30, 0], [-c.listaS, 0]], 0, o.T + 15), 'dilec1', 'Deska 1', B.dilec, 0.75);
        add(N.vysun([[-c.listaS, 0], [0, 0], [0, o.L + 30], [-c.listaS, o.L + 30]], 0, o.T + 15), 'dilec2', 'Deska 2', B.dilec, 0.75);
      } else {
        const vn = dovnitr(o.V, c.listaS), lze = obsah(vn) > 0 && c.listaS * 2 < o.minStrana;
        const r = N.vysun(o.V, o.zb, o.zb + c.listaV);
        add(lze ? N.rozdil(r, [N.vysun(vn, 0, 200)]) : r, 'dilec', 'Rám', B.dilec);
        const ost = d => N.kk(N.CS.hull(o.uhly.map((u, i) => {
          const b = o.sada.find(x => Math.abs(x.w - u.w) < 0.01).b, s = u.smer * RAD;
          return N.cs([kruh(b.Rr - b.dg + d, o.V[i][0] + b.k * Math.cos(s), o.V[i][1] + b.k * Math.sin(s), 128)]);
        })));
        add(N.rozdil(N.vysun(ost(1.3), o.z1 + 0.5, o.z2 - 0.5), [N.vysun(ost(0.06), 0, 200)]), 'k_popruh', 'Popruh', B.popruh);
      }
    }
    if (p.druh === 'celisti') {
      const c = p.celisti, D = p.dilec.tloustka, H = o.H, hl = Math.max(20, o.lz + 4);
      for (const i of [1, 2]) add(kvadr(-o.W / 2 - 6, -hl, -12, o.W / 2 + 6, 0, H), 'k_sverak' + i, 'Čelist svěráku', B.okoli, 0.35);
      let d;
      if (c.profil === 'v_svisle') d = N.vysun(kruhV(D / 2), 4, H + 30);
      else if (c.profil === 'v_vodorovne') d = N.vysunX(kruhV(D / 2, 0, H / 2), -o.W / 2 - 15, o.W / 2 + 15);
      else if (c.profil === 'luzko_svisle') d = N.vysun(kruhV(c.prumer / 2), 4, H + 30);
      else if (c.profil === 'luzko_vodorovne') d = N.vysunX(kruhV(c.prumer / 2, 0, H / 2), -o.W / 2 - 15, o.W / 2 + 15);
      else if (c.profil === 'vlastni' && o.body) d = N.vysun(o.body, 4, H + 20);
      else if (c.profil === 'schod') d = kvadr(-o.W * 0.35, -D / 2, H - c.schodV, o.W * 0.35, D / 2, H + 12);
      else d = kvadr(-o.W * 0.35, -D / 2, 5, o.W * 0.35, D / 2, H + 20);
      add(d, 'dilec', 'Svíraný dílec', B.dilec);
    }
    if (p.druh === 'upinka') {
      const u = p.upinka, k = o.K, sir = o.W / 2 + 22, x0 = -45, x1 = o.L + (o.stupne ? Math.max(10, o.delkaOpery - o.j * u.hloubka + 12) : 20), zd = -u.drazkaH - u.drazkaC, z0 = zd - 6, A = u.drazkaA / 2, Bb = u.drazkaB / 2;
      add(N.rozdil(kvadr(x0, -sir, z0, x1, sir, 0), [kvadr(o.a - A, -sir - 1, -u.drazkaH - 0.01, o.a + A, sir + 1, 1), kvadr(o.a - Bb, -sir - 1, zd, o.a + Bb, sir + 1, -u.drazkaH)]), 'k_stul', 'Stůl s drážkou', B.okoli, 0.35);
      add(kvadr(x0 + 5, -o.W / 2 - 10, 0, Math.max(3, o.wn * 0.7), o.W / 2 + 10, o.t), 'dilec', 'Upínaný dílec', B.dilec, 0.75);
      const otoc = m => N.tr(m, mat([[1, 0, 0], [0, -1, 0], [0, 0, -1]]));   // hlavou dolů, dřík od z = 0 dolů → posun
      add(N.spoj([N.vysun(kruhV(k.d / 2), -0.01, o.Lb || 200), N.vysun(N.sestihran(k.s), -k.k, 0)]), 'k_sroub', 'Upínací šroub', B.kov);
      add(N.rozdil(N.spoj([N.vysun(kruhV(k.d * 1.25), 0, o.podl), N.vysun(N.sestihran(k.s), o.podl - 0.01, o.podl + k.m)]), [N.valec(k.d / 2 + 0.5, -1, 40)]), 'k_matice', 'Podložka a matice', B.kov);
      if (!o.stupne) { add(otoc(sroub(k, o.Lop || 150)), 'k_opera', 'Šroub opěry', B.kov); add(matice(k), 'k_opMat', 'Matice opěry', B.kov); }
    }
    return E;
  }

  /* ================= umístění v sestavě ================= */
  /** Poloha dílů při sevření s (0 otevřeno … 1 sevřeno): [{jmeno, M}]; volby.t = jiná tloušťka dílce, volby.u = přímo úhel excentru. */
  function umisteni(p, o, s, volby = {}) {
    const U = [], dej = (jmeno, M) => U.push({ jmeno, M });
    if (p.druh === 'c') {
      const td = volby.t !== undefined ? volby.t : Math.min(p.dilec.tloustka, o.G), g = o.G + (td - o.G) * s, q = o.pat, spi = g + q.dno;
      dej('ram', postavit(o.T)); dej('dilec', JEDN);
      dej('patka', mat([[1, 0, 0], [0, 0, -1], [0, 1, 0]], [o.L, q.W / 2, g]));
      dej('k_pojistka', posun(o.L, -q.zPoj, g + q.dno + q.hc / 2));
      if (o.K) {
        const hl = spi + (o.Lb || 200), M30 = rotZ(0);
        dej('hlavice', posun(o.L, 0, hl - o.kb)); dej('k_sroub', nasob(posun(o.L, 0, spi), M30));
        dej('k_matice', posun(o.L, 0, o.A + o.w1 + o.mn - o.K.m)); dej('k_kontra', posun(o.L, 0, hl - o.kb - o.K.m)); dej('k_patka', posun(o.L, 0, spi));
      } else dej('sroub', nasob(posun(o.L, 0, spi), nasob(rotZ(fazeSroubu(o, g)), mat([[0, 1, 0], [0, 0, 1], [1, 0, 0]], [0, -o.f, 0]))));
    }
    if (p.druh === 'excentr') {
      const u = volby.u !== undefined ? volby.u : o.ts * s, fi = o.uhelPaky(u);
      dej('pulka1', mat([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [0, -o.T / 2, 0])); dej('pulka2', mat([[1, 0, 0], [0, 0, -1], [0, 1, 0]], [0, o.T / 2, 0]));
      dej('paka', nasob(posun(o.L, 0, o.vp), nasob(postavit(o.Tc), rotZ(fi)))); dej('dilec', JEDN);
      const osa = (x, z) => mat([[1, 0, 0], [0, 0, 1], [0, -1, 0]], [x, -o.T / 2, z]);
      dej('k_cep', osa(o.L, o.vp)); spojeExc(o).forEach(([x, z], i) => dej('k_spoj' + (i + 1), osa(x, z)));
    }
    if (p.druh === 'klin') {
      const x = volby.x !== undefined ? volby.x : -o.Lk / 2 * (1 - s);
      dej('telo', postavit(o.T)); dej('dilec', JEDN);
      dej('klinA', nasob(mat([[0, -1, 0], [1, 0, 0], [0, 0, 1]], [o.D, -o.Lk / 2, 0]), posun(0, -o.jaz, 0)));
      dej('klinB', mat([[0, 1, 0], [-1, 0, 0], [0, 0, 1]], [o.D - o.S(x), x + o.Lk / 2, 0]));
    }
    if (p.druh === 'rohy') {
      const ven = 20 * (1 - s);
      if (o.druh === 'uhelnik') { dej('uhelnik', posun(ven, ven, 0)); dej('dilec1', JEDN); dej('dilec2', JEDN); }
      else {
        dej('dilec', JEDN);
        o.uhly.forEach((q, i) => {
          const n = o.sada.findIndex(x => Math.abs(x.w - q.w) < 0.01) + 1, a = q.smer * RAD;
          dej('botka' + n, nasob(posun(o.V[i][0] - ven * Math.cos(a), o.V[i][1] - ven * Math.sin(a), 0), rotZ(q.smer)));
        });
        if (s > 0.98) dej('k_popruh', JEDN);
      }
    }
    if (p.druh === 'celisti') {
      const g = o.gapSv / 2, Z = celistZTisku(o), ot = 20 * (1 - s), M2 = nasob(posun(0, g + ot + o.t, 0), rotZ(180));
      dej('celist1', nasob(posun(0, -g - o.t, 0), Z)); dej('celist2', nasob(M2, Z)); dej('dilec', JEDN);
      dej('k_sverak1', posun(0, -g - o.t, 0)); dej('k_sverak2', M2);
    }
    if (p.druh === 'upinka') {
      const zv = 10 * (1 - s), sk = nasob(posun(0, 0, o.t + zv), rotY(-o.sklon)), ram = nasob(sk, mat([[1, 0, 0], [0, -1, 0], [0, 0, -1]], [0, 0, o.hn + o.H]));
      dej('k_stul', JEDN); dej('dilec', JEDN); dej('rameno', ram);
      if (o.stupne) dej('opera', posun(o.xs, 0, 0));
      dej('kamen', mat([[1, 0, 0], [0, 0, -1], [0, 1, 0]], [o.a, o.ks.L / 2, -p.upinka.drazkaH - o.ks.hlV]));
      dej('k_sroub', posun(o.a, 0, o.zHlava));
      dej('k_matice', nasob(posun(0, 0, zv * 0.6), nasob(sk, posun(o.a / Math.cos(o.sklon * RAD) + (o.hn + o.H) * Math.tan(o.sklon * RAD), 0, o.hn + o.H))));
      if (!o.stupne) { dej('k_opera', posun(o.xo, 0, zv + o.K.k + (o.Lop || 150))); dej('k_opMat', posun(o.xo, 0, zv + o.hop + o.mn - o.K.m)); }
    }
    return U;
  }
  /** Díly a okolí hotového modelu v poloze s. kontext = i dílec, kov, svěrák. */
  function sestava(p, model, s, kontext = true, volby) {
    const out = [];
    for (const { jmeno, M } of umisteni(p, model.o, s, volby)) {
      const d = model.dily.find(x => x.jmeno === jmeno) || (kontext && model.okoli.find(x => x.jmeno === jmeno));
      if (d) out.push(preved(d, M));
    }
    return out;
  }

  /* ================= kalibrace ================= */
  function kalibrace(N, K, p, o, kk) {
    const vys = [], kapka = p.diry !== 'kruh', kv = K.kov(p), f = K.fmt;
    const pridej = (m, r, jm, nazev, barva, pozn) => vys.push(Object.assign(sit(kk, m, jm, nazev, barva, r.id === 'zavit' ? 0.02 : 1e-3), { rada: r.id, pozn }));
    const cisla = (n, x, y, z) => { const c = Array.from({ length: n }, (_, i) => textCS(N, String(i + 1), 4, x(i), y)).filter(Boolean); return N.vysun(N.kk(N.CS.union(c)), z - 0.6, z + 1); };
    const obd = (x0, y0, x1, y1) => zaobli([[x0, y0, 2], [x1, y0, 2], [x1, y1, 2], [x0, y1, 2]]);
    for (const r of K.kalibrace(p)) {
      const n = r.hodnoty.length, max = Math.max(...r.hodnoty), pozn = `vůle ${r.hodnoty.map(x => f(x, 2)).join(' / ')} mm`;
      if (r.id === 'matice') {
        const a = kv.s + max + 4, za = (kv.s + max) / S3 + 2, T = za + kv.s * 0.25, wy = kv.m + max + 5;
        const rez = r.hodnoty.map((v, i) => { const x = (i + 0.5) * a; return N.vysunY(N.kapsaV(kv.s + v, x, za, T + 1), 2.5, 2.5 + kv.m + v); });
        pridej(N.rozdil(N.deska(obd(0, -7, n * a, wy), 0, T, 0.4, 0.4), rez.concat(cisla(n, i => (i + 0.5) * a, -3.2, T))), r, 'kal_matice', 'Kalibrace – kapsy na matici', K.BARVY.kalibrace, pozn);
      }
      if (r.id === 'dira') {
        const a = kv.d + max + 5;
        const rez = r.hodnoty.map((v, i) => N.valec((kv.d + v) / 2, -1, 9, (i + 0.5) * a, a / 2));
        pridej(N.rozdil(N.deska(obd(0, -7, n * a, a), 0, 8, 0.4, 0.4), rez.concat(cisla(n, i => (i + 0.5) * a, -3, 8))), r, 'kal_dira', 'Kalibrace – otvory na šroub', K.BARVY.kalibrace2, pozn);
      }
      if (r.id === 'magnet') {
        const c = p.celisti, d = c.magnetD + max, a = d + 6, T = d * S2 + 6, hy = c.magnetV + 3;
        const rez = r.hodnoty.map((v, i) => N.vysunY(N.dira((c.magnetD + v) / 2, (i + 0.5) * a, d / 2 + 3, kapka), -1, c.magnetV + 0.3));
        pridej(N.rozdil(N.deska(obd(0, 0, n * a, hy + 6), 0, T, 0.4, 0.4), rez.concat(cisla(n, i => (i + 0.5) * a, hy + 2.6, T))), r, 'kal_magnet', 'Kalibrace – kapsy na magnet', K.BARVY.kalibrace, pozn);
      }
      if (r.id === 'zavit') {
        const Rm = o.R + max / 2, a = 2 * Rm + 5, za = Rm + 2.4, T = za + Rm * (kapka ? S2 : 1) + 1.6, L = 14, bokD = Math.tan(o.bok * RAD) * o.hz, sirV = o.P / 2 - bokD;
        const rez = [];
        r.hodnoty.forEach((v, i) => {
          const x = (i + 0.5) * a, Rv = o.R + v / 2, w = Rv * Math.SQRT1_2;
          rez.push(N.tr(N.zavit(Rv, o.hz, o.P, L + 2 * o.P, sirV + v, bokD), mat([[0, 1, 0], [0, 0, 1], [1, 0, 0]], [x, -o.P, za])));
          if (kapka) rez.push(N.vysunY([[x, za], [x + w, za + w], [x, za + Rv * S2], [x - w, za + w]], -1, L + o.P));
        });
        pridej(N.rozdil(N.deska(obd(0, 0, n * a, L + o.P + 8), 0, T, 0.4, 0.4), rez.concat(cisla(n, i => (i + 0.5) * a, L + o.P + 4, T))), r, 'kal_zavit', 'Kalibrace – závity', K.BARVY.kalibrace, pozn);
        // zkušební kus šroubu
        const naX = m => N.tr(m, mat([[0, 0, 1], [1, 0, 0], [0, 1, 0]])), Ls = 30;
        const zv = N.prunik(N.zavit(o.R, o.hz, o.P, Ls, sirV, bokD, 18), N.rotacni([[0, 0], [o.Rk, 0], [o.R + 0.4, o.hz + 0.4], [o.R + 0.4, Ls], [0, Ls]], 48));
        const plo = N.vysun([[-1, -99], [99, -99], [99, 99], [-1, 99]], -o.f, 99);
        const kr = N.deska(zaobli([[Ls, -14, 4], [Ls + 14, -14, 4], [Ls + 14, 14, 4], [Ls, 14, 4]]), -o.f, -o.f + o.Hk, 0.8, 1);
        const m = N.spoj([N.prunik(naX(zv), plo), naX(N.vysun(rezNalezato(N, o.Rk, o.f), 0, Ls + 13)), kr]);
        pridej(N.tr(m, posun(0, 0, o.f)), r, 'kal_sroub', 'Kalibrace – zkušební šroub', K.BARVY.kalibrace2, `závit Ø ${f(o.D, 1)} mm`);
      }
    }
    return vys;
  }

  /* ================= sestavení ================= */
  const DILY = { c: dilyC, excentr: dilyExcentr, klin: dilyKlin, rohy: dilyRohy, celisti: null, upinka: dilyUpinka };
  /** volby.kalibrace = i vzorky, volby.pohledy = průměty dílů pro výkres, volby.bezOkoli = jen tištěné díly.
      → {dily, okoli, kalibrace, pohledy, o, cas} */
  function postav(w, p, volby = {}, K) {
    const t0 = Date.now(), smaz = [], kk = x => { smaz.push(x); return x; }, N = nastroje(w, kk);
    try {
      const o = K.odvozene(p), pohledy = [];
      if (p.druh === 'celisti' && p.celisti.profil === 'vlastni' && !o.body) throw new Error('obrys čelisti nejde přečíst');
      const seznam = p.druh === 'celisti' ? [1, 2].map(i => [dilCelist(N, p, o, i === 2), 'celist' + i, `Čelist ${i}`, K.BARVY['celist' + i], K.NAZVY.profil[o.profil]]) : DILY[p.druh](N, K, p, o);
      const dily = seznam.map(([m, jmeno, nazev, barva, pozn, ks]) => {
        const d = Object.assign(sit(kk, m, jmeno, nazev, barva, p.druh === 'c' && !o.K ? 0.02 : 1e-3), { pozn: pozn || '', ks: ks || 1 }), b = G.obal(d.poz);
        if (Math.abs(b[2]) > 1e-3) throw new Error(`${nazev}: díl neleží na podložce`);
        if (volby.pohledy) {
          const polys = x => kk(kk(x.project()).simplify(0.01)).toPolygons().map(pl => pl.map(q => [q[0], q[1]]));
          pohledy.push({ jmeno, nazev, ks: d.ks, shora: polys(m), zepredu: polys(N.tr(m, mat([[1, 0, 0], [0, 0, 1], [0, -1, 0]]))), obal: b });
        }
        return d;
      });
      const ok = volby.bezOkoli ? [] : okoli(N, K, p, o).map(([m, jmeno, nazev, barva, kryti]) => Object.assign(sit(kk, m, jmeno, nazev, barva), { kontext: true, kryti }));
      const kal = volby.kalibrace ? kalibrace(N, K, p, o, kk) : [];
      return { dily, okoli: ok, kalibrace: kal, pohledy, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }
  /** Díly rozepsané na kusy (botky n×) pro rozložení na podložku. */
  const kusy = model => model.dily.flatMap(d => Array.from({ length: d.ks }, (_, i) => (d.ks > 1 ? Object.assign({}, d, { nazev: `${d.nazev} ${i + 1}` }) : d)));

  /** Kontroly hotového modelu: těsná síť, jedno těleso, převisy v tiskové poloze. */
  function kontrolyModelu(p, model) {
    const H = [], f = (x, d) => G.fmt(x, d);
    for (const d of model.dily.concat(model.kalibrace || [])) {
      if (!KRAB.kontrolaSite(d.poz, d.idx).uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená – slicer by si s ní nemusel poradit.` });
      if (d.teles > 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: díl se rozpadl na ${d.teles} kusy.` });
      const r = G.rozborTisku(d, Math.max(45, p.tisk.uhel));
      const zav = p.druh === 'c' && p.c.sroub === 'tisk';   // u závitu jsou to proužky do 0,4 mm na bocích chodů
      if (r.previs > (zav ? 4 : 2) || r.most > (zav ? 10 : 3)) H.push({ uroven: p.diry === 'kruh' ? 'info' : 'varovani', pole: [], text: `${d.nazev}: v tisku převisá ${f(r.previs + r.most, 0)} mm² – podívejte se v tiskové poloze (P).` });
    }
    return H;
  }

  const API = { postav, sestava, umisteni, kusy, kontrolyModelu, preved, mat, nasob, posun, rotZ, zaobli, dovnitr, obsah, spojeExc };
  if (uzel) module.exports = API; else window.SVRK_STAVBA = API;
})();
